import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POST as submitReview } from '../src/app/api/review/route';
import { POST as staffReviews } from '../src/app/api/staff-reviews/route';
import { createStaffSession, staffCookie } from '../src/lib/staff-session';
import { createReviewToken, readReviewToken } from '../src/lib/review-token';
import { deleteReview, getPublishedReviews, importOriginalReviews, listReviews, reviewLinkUsed, reviewStoreKind, setReviewStatus, toCustomerReview } from '../src/lib/review-store';
import { publishedReviews, type CustomerReview } from '../src/lib/reviews';

const folder = mkdtempSync(join(tmpdir(), 'ddtc-reviews-'));
after(() => rmSync(folder, { recursive: true }));
for (const name of ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'RESEND_API_KEY']) delete process.env[name];
process.env.REVIEW_LOCAL_STORE = join(folder, 'reviews.json');
process.env.REVIEW_LINK_SECRET = 'test-only-secret-that-is-long-enough-to-use';
process.env.REVIEW_STAFF_PASSCODE = 'test-only-passcode';
let sequence = 0;
const request = (path: string, body: unknown, cookie = '') => new Request(`http://127.0.0.1:3000${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `store-${sequence++}`, cookie }, body: JSON.stringify(body) });
const review = { name: 'Test T', rating: 4, review: 'A wonderful day out with a caring team.' };
const submit = (publish: boolean, token = createReviewToken({ name: 'Test Traveller', trip: 'Durban' })) => submitReview(request('/api/review', { ...review, publish, token }));

test('the original reviews import once, look the same and stay deleted', async () => {
  assert.deepEqual((await importOriginalReviews()).map((item) => item.result), Array(5).fill('saved'));
  const view = (items: CustomerReview[]) => items.map(({ name, trip, rating, paragraphs, excerpt }) => ({ name, trip, rating, paragraphs, excerpt }));
  assert.deepEqual(view(await getPublishedReviews()), view(publishedReviews));
  const mrs = (await listReviews()).find((item) => item.name === 'Mrs Van Wyk')!;
  assert.match(mrs.reference, /^[0-9A-F]{12}$/);
  await deleteReview(mrs.reference);
  assert.deepEqual((await importOriginalReviews()).map((item) => item.result), Array(5).fill('duplicate'));
  assert.deepEqual((await getPublishedReviews()).map((item) => item.name), publishedReviews.map((item) => item.name).filter((name) => name !== 'Mrs Van Wyk'));
  rmSync(process.env.REVIEW_LOCAL_STORE!);
  await importOriginalReviews();
});
test('a submitted review waits for approval and each link saves only one', async () => {
  const token = createReviewToken({ name: 'Test Traveller', trip: 'Durban' });
  assert.equal((await submit(true, token)).status, 200);
  assert.equal((await submit(true, token)).status, 409);
  const [stored] = await listReviews();
  assert.deepEqual([stored.status, stored.trip, stored.rating], ['pending', 'Durban', 4]);
  assert.equal((await getPublishedReviews()).length, publishedReviews.length);
});
test('approved reviews are published, hidden ones are withdrawn, and permission cannot be bypassed', async () => {
  const [shared] = await listReviews();
  assert.equal(await setReviewStatus(shared.reference, 'approved'), 'updated');
  assert.equal((await getPublishedReviews()).at(-1)?.name, 'Test T');
  assert.equal(await setReviewStatus(shared.reference, 'hidden'), 'updated');
  assert.equal((await getPublishedReviews()).length, publishedReviews.length);
  assert.equal((await submit(false)).status, 200);
  const personal = (await listReviews()).find((item) => !item.publish)!;
  const response = await staffReviews(request('/api/staff-reviews', { reference: personal.reference, status: 'approved' }, `${staffCookie}=${createStaffSession()}`));
  assert.equal(response.status, 409);
  assert.equal((await getPublishedReviews()).length, publishedReviews.length);
  assert.equal(await setReviewStatus('FFFFFFFFFFFF', 'approved'), 'missing');
});
test('the staff list needs a session and local storage is never used in production', async () => {
  assert.equal((await staffReviews(request('/api/staff-reviews', {}))).status, 401);
  const response = await staffReviews(request('/api/staff-reviews', {}, `${staffCookie}=${createStaffSession()}`));
  assert.equal((await response.json()).reviews.length, publishedReviews.length + 2);
  const env = process.env as Record<string, string | undefined>; const saved = env.NODE_ENV;
  env.NODE_ENV = 'production';
  try { assert.equal(reviewStoreKind(), null); } finally { if (saved === undefined) delete env.NODE_ENV; else env.NODE_ENV = saved; }
});
test('deleting erases the review, unpublishes it and keeps the link used', async () => {
  const cookie = `${staffCookie}=${createStaffSession()}`;
  const token = createReviewToken({ name: 'Test Traveller', trip: 'Durban' });
  const { reference } = readReviewToken(token)!;
  assert.equal((await submitReview(request('/api/review', { ...review, name: 'Erase Me', publish: true, token }))).status, 200);
  await setReviewStatus(reference, 'approved');
  assert.ok((await getPublishedReviews()).some((item) => item.name === 'Erase Me'));
  const before = (await listReviews()).length;
  assert.equal((await staffReviews(request('/api/staff-reviews', { reference, status: 'deleted' }))).status, 401);
  assert.equal(await deleteReview(reference), 'deleted');
  assert.equal((await listReviews()).length, before - 1);
  assert.ok(!(await getPublishedReviews()).some((item) => item.name === 'Erase Me'));
  assert.ok(!readFileSync(process.env.REVIEW_LOCAL_STORE!, 'utf8').includes('Erase Me'));
  assert.equal(await reviewLinkUsed(reference), true);
  assert.equal((await submit(true, token)).status, 409);
  assert.equal(await setReviewStatus(reference, 'approved'), 'missing');
  assert.equal((await staffReviews(request('/api/staff-reviews', { reference, status: 'deleted' }, cookie))).status, 404);
});
test('long reviews get a short excerpt and keep their paragraphs', () => {
  const converted = toCustomerReview({ reference: 'AB', name: 'T', trip: 'Durban', rating: 5, review: `First part.\n\n${'word '.repeat(80)}`, publish: true, status: 'approved', submittedAt: '' });
  assert.equal(converted.paragraphs.length, 2);
  assert.ok(converted.excerpt.length <= 171 && converted.excerpt.endsWith('word…'));
});
