import { NextResponse } from 'next/server';
import { clientIp, createLimiter, foreignOrigin, readJson } from '@/lib/request-guard';
import { reviewStaffEnabled, staffPasscodeMatches } from '@/lib/review-token';
import { fail } from '@/lib/staff-guard';
import { createStaffSession, staffCookie, staffSessionSeconds } from '@/lib/staff-session';
export const runtime = 'nodejs';
const failures = createLimiter(5);
const options = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
export async function POST(request: Request) {
  if (foreignOrigin(request)) return fail('Please sign in from the DDTC website.', 403);
  if (!reviewStaffEnabled()) return fail('Staff pages are not configured yet.', 503);
  const ip = clientIp(request);
  if (failures.blocked(ip)) return fail('Too many incorrect passcodes. Please wait ten minutes and try again.', 429);
  const body = await readJson(request);
  if (!staffPasscodeMatches(body?.passcode)) { failures.record(ip); return fail('That passcode is not correct.', 401); }
  const response = NextResponse.json({ signedIn: true });
  response.cookies.set(staffCookie, createStaffSession(), { ...options, maxAge: staffSessionSeconds });
  return response;
}
export async function DELETE(request: Request) {
  if (foreignOrigin(request)) return fail('Please sign out from the DDTC website.', 403);
  const response = NextResponse.json({ signedIn: false });
  response.cookies.set(staffCookie, '', { ...options, maxAge: 0 });
  return response;
}
