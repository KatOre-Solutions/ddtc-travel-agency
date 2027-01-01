import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { ReviewRequest } from './review-request';

// Links carry their own encrypted details, so the site needs no customer database
// and a link cannot be read, edited or forged without REVIEW_LINK_SECRET.
export const reviewLinkDays = 60;
const payloadSchema = z.object({ name: z.string(), trip: z.string(), expires: z.number(), reference: z.string() });
export type ReviewToken = z.infer<typeof payloadSchema>;

function encryptionKey(): Buffer | null {
  const secret = process.env.REVIEW_LINK_SECRET || '';
  return secret.length >= 32 ? createHash('sha256').update(secret).digest() : null;
}
export const reviewLinksEnabled = () => !!encryptionKey();
export const reviewStaffEnabled = () => reviewLinksEnabled() && (process.env.REVIEW_STAFF_PASSCODE || '').length >= 12;

export function createReviewToken({ name, trip }: ReviewRequest, now = Date.now()): string {
  const key = encryptionKey();
  if (!key) throw new Error('REVIEW_LINK_SECRET must contain at least 32 characters.');
  const payload: ReviewToken = { name, trip, expires: now + reviewLinkDays * 86400000, reference: randomBytes(6).toString('hex').toUpperCase() };
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}
export function readReviewToken(token: string, now = Date.now()): ReviewToken | null {
  const key = encryptionKey();
  if (!key || token.length > 1500 || !/^[\w-]+$/.test(token)) return null;
  try {
    const data = Buffer.from(token, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    const payload = payloadSchema.parse(JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')));
    return payload.expires > now ? payload : null;
  } catch { return null; }
}
export function staffPasscodeMatches(value: unknown): boolean {
  if (!reviewStaffEnabled() || typeof value !== 'string') return false;
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(value), digest(process.env.REVIEW_STAFF_PASSCODE!));
}
