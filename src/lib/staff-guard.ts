import { NextResponse } from 'next/server';
import { foreignOrigin, readJson } from './request-guard';
import { reviewStaffEnabled } from './review-token';
import { requestHasStaffSession } from './staff-session';

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
/** Returns the request body for signed-in staff, or the response to send back. */
export async function readStaffRequest(request: Request): Promise<Record<string, unknown> | NextResponse> {
  if (foreignOrigin(request)) return fail('Please use this page from the DDTC website.', 403);
  if (!reviewStaffEnabled()) return fail('Staff pages are not configured yet.', 503);
  if (!requestHasStaffSession(request)) return fail('You have been signed out. Refresh this page to sign in again.', 401);
  return await readJson(request) ?? fail('The details could not be read. Please try again.', 400);
}
