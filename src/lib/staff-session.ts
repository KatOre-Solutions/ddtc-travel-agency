import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { reviewStaffEnabled } from './review-token';

export const staffCookie = 'ddtc-staff';
export const staffSessionSeconds = 12 * 60 * 60;
// The signature includes the passcode, so changing it signs everyone out.
const sign = (expires: string) => createHmac('sha256', `${process.env.REVIEW_LINK_SECRET}:${process.env.REVIEW_STAFF_PASSCODE}`).update(`staff:${expires}`).digest();

export function createStaffSession(now = Date.now()): string {
  const expires = String(now + staffSessionSeconds * 1000);
  return `${expires}.${sign(expires).toString('base64url')}`;
}
export function validStaffSession(value: string | undefined, now = Date.now()): boolean {
  const [expires, signature] = value?.split('.') ?? [];
  if (!reviewStaffEnabled() || !/^\d{13}$/.test(expires ?? '') || !signature) return false;
  const given = Buffer.from(signature, 'base64url');
  const expected = sign(expires);
  return given.length === expected.length && timingSafeEqual(given, expected) && Number(expires) > now;
}
/** For route handlers, which receive the request directly. */
export function requestHasStaffSession(request: Request): boolean {
  const cookie = request.headers.get('cookie')?.split(/;\s*/).find((item) => item.startsWith(`${staffCookie}=`));
  return validStaffSession(cookie?.slice(staffCookie.length + 1));
}
/** For pages and layouts. */
export async function staffSignedIn(): Promise<boolean> { return validStaffSession((await cookies()).get(staffCookie)?.value); }
