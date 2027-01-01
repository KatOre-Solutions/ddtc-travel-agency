import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type CollectionReference } from 'firebase-admin/firestore';
import { z } from 'zod';
import { customerReviews, originalReviewsDate, publishedReviews, type CustomerReview } from './reviews';

const storedReviewSchema = z.object({
  reference: z.string(), name: z.string(), trip: z.string(), rating: z.number().int().min(1).max(5), review: z.string(),
  publish: z.boolean(), status: z.enum(['pending', 'approved', 'hidden']), submittedAt: z.string(),
  // Only on the reviews DDTC collected before the review form existed: their place on the site and chosen excerpt.
  position: z.number().optional(), excerpt: z.string().optional(),
});
export type StoredReview = z.infer<typeof storedReviewSchema>;
// What remains after deletion: nothing about the customer, only proof that the link was used.
const deletedReviewSchema = z.strictObject({ reference: z.string(), deletedAt: z.string() });
type DeletedReview = z.infer<typeof deletedReviewSchema>;
export type ReviewStatus = 'approved' | 'hidden';
type StatusResult = 'updated' | 'missing' | 'no-permission';
type Store = {
  save(review: StoredReview): Promise<'saved' | 'duplicate'>;
  used(reference: string): Promise<boolean>;
  list(status?: ReviewStatus): Promise<StoredReview[]>;
  setStatus(reference: string, status: ReviewStatus): Promise<StatusResult>;
  remove(reference: string): Promise<'deleted' | 'missing'>;
};
const newestFirst = (a: StoredReview, b: StoredReview) => b.submittedAt.localeCompare(a.submittedAt) || (a.position ?? 0) - (b.position ?? 0);
const siteOrder = (a: StoredReview, b: StoredReview) => (a.position ?? Infinity) === (b.position ?? Infinity) ? newestFirst(a, b) : (a.position ?? Infinity) - (b.position ?? Infinity);
// A customer's choice not to publish is enforced here, not only in the staff page.
const mayApply = (review: StoredReview, status: ReviewStatus) => status !== 'approved' || review.publish;

function firestoreStore(reviews: CollectionReference): Store {
  const parse = (data: unknown) => storedReviewSchema.safeParse(data).data ?? null;
  return {
    save: (review) => reviews.firestore.runTransaction(async (transaction) => {
      const document = reviews.doc(review.reference);
      if ((await transaction.get(document)).exists) return 'duplicate' as const;
      transaction.create(document, review);
      return 'saved' as const;
    }),
    used: async (reference) => (await reviews.doc(reference).get()).exists,
    async list(status) {
      const query = status ? reviews.where('status', '==', status) : reviews.orderBy('submittedAt', 'desc');
      return (await query.limit(200).get()).docs.map((item) => parse(item.data())).filter((item) => item !== null).sort(newestFirst);
    },
    setStatus: (reference, status) => reviews.firestore.runTransaction(async (transaction) => {
      const document = reviews.doc(reference);
      const review = parse((await transaction.get(document)).data());
      if (!review) return 'missing' as const;
      if (!mayApply(review, status)) return 'no-permission' as const;
      transaction.update(document, { status });
      return 'updated' as const;
    }),
    remove: (reference) => reviews.firestore.runTransaction(async (transaction) => {
      const document = reviews.doc(reference);
      if (!parse((await transaction.get(document)).data())) return 'missing' as const;
      // Without merge, set replaces the whole document, so no review content is kept.
      transaction.set(document, { reference, deletedAt: new Date().toISOString() } satisfies DeletedReview);
      return 'deleted' as const;
    }),
  };
}
/** A JSON file for trying the feature on one computer. Never used in production. */
function fileStore(path: string): Store {
  const isReview = (item: StoredReview | DeletedReview): item is StoredReview => 'status' in item;
  async function read(): Promise<(StoredReview | DeletedReview)[]> {
    try { return z.array(z.union([storedReviewSchema, deletedReviewSchema])).parse(JSON.parse(await readFile(/*turbopackIgnore: true*/ path, 'utf8'))); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
  }
  async function write(items: (StoredReview | DeletedReview)[]) { await mkdir(dirname(path), { recursive: true }); await writeFile(/*turbopackIgnore: true*/ path, JSON.stringify(items, null, 2)); }
  return {
    async save(review) {
      const items = await read();
      if (items.some((item) => item.reference === review.reference)) return 'duplicate';
      await write([...items, review]); return 'saved';
    },
    used: async (reference) => (await read()).some((item) => item.reference === reference),
    list: async (status) => (await read()).filter(isReview).filter((item) => !status || item.status === status).sort(newestFirst),
    async setStatus(reference, status) {
      const items = await read();
      const review = items.filter(isReview).find((item) => item.reference === reference);
      if (!review) return 'missing';
      if (!mayApply(review, status)) return 'no-permission';
      review.status = status; await write(items); return 'updated';
    },
    async remove(reference) {
      const items = await read();
      if (!items.filter(isReview).some((item) => item.reference === reference)) return 'missing';
      await write(items.map((item) => item.reference === reference ? { reference, deletedAt: new Date().toISOString() } : item)); return 'deleted';
    },
  };
}
export function reviewStoreKind(): 'firebase' | 'local' | null {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) return 'firebase';
  return process.env.REVIEW_LOCAL_STORE && process.env.NODE_ENV !== 'production' ? 'local' : null;
}
function store(): Store {
  const kind = reviewStoreKind();
  if (!kind) throw new Error('Review storage is not configured.');
  if (kind === 'local') return fileStore(process.env.REVIEW_LOCAL_STORE!);
  const app = getApps()[0] ?? initializeApp({ credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    // Hosting dashboards often keep the key's line breaks as the characters \n.
    privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
  }) });
  return firestoreStore(getFirestore(app).collection('reviews'));
}
/** Firestore retries for a long time by default; a visitor should not wait for that. */
async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Review storage did not respond.')), 10000); });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
export const saveReview = async (review: Omit<StoredReview, 'status' | 'submittedAt'>) => withTimeout(store().save({ ...review, status: 'pending', submittedAt: new Date().toISOString() }));
export const reviewLinkUsed = async (reference: string) => withTimeout(store().used(reference));
export const deleteReview = async (reference: string) => withTimeout(store().remove(reference));
export const listReviews = async () => withTimeout(store().list());
export const setReviewStatus = async (reference: string, status: ReviewStatus) => withTimeout(store().setStatus(reference, status));

export function toCustomerReview({ reference, name, trip, rating, review, excerpt: chosen }: StoredReview): CustomerReview {
  const flat = review.replace(/\s+/g, ' ').trim();
  const excerpt = chosen ?? (flat.length > 170 ? `${flat.slice(0, 170).replace(/\s+\S*$/, '')}…` : flat);
  return { id: `review-${reference}`, name, trip, rating: rating as CustomerReview['rating'], publicationApproved: true, paragraphs: [...new Set(review.split(/\n+/).map((line) => line.trim()).filter(Boolean))], excerpt };
}
/** Copies the original reviews into storage. Existing and deleted ones are left alone, so it is safe to run again. */
export async function importOriginalReviews(): Promise<{ name: string; result: 'saved' | 'duplicate' }[]> {
  const results = [];
  for (const [position, { id, name, trip, rating, paragraphs, excerpt, publicationApproved }] of customerReviews.entries()) {
    if (!publicationApproved || rating === null) continue;
    const reference = createHash('sha256').update(`original:${id}`).digest('hex').slice(0, 12).toUpperCase();
    const result = await withTimeout(store().save({ reference, name, trip, rating, review: paragraphs.join('\n\n'), publish: true, status: 'approved', submittedAt: originalReviewsDate, position, excerpt }));
    results.push({ name, result });
  }
  return results;
}
/** Every approved review: the originals in their set order, then newer ones, newest first. */
export async function getPublishedReviews(): Promise<CustomerReview[]> {
  if (!reviewStoreKind()) return publishedReviews;
  try { return (await withTimeout(store().list('approved'))).filter((review) => review.publish).sort(siteOrder).map(toCustomerReview); }
  catch (error) {
    // On the live site, failing here makes Next keep serving the last good page. Never fall back to
    // the copies in the code: that could show a review staff have hidden or deleted.
    if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') throw error;
    console.error('Approved reviews could not be loaded.', error); return [];
  }
}
