import { NextResponse } from 'next/server';
import { requestOrigin } from '@/lib/request-guard';
import { reviewLinkSchema } from '@/lib/review-request';
import { createReviewToken } from '@/lib/review-token';
import { siteUrl } from '@/lib/site';
import { fail, readStaffRequest } from '@/lib/staff-guard';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  const body = await readStaffRequest(request);
  if (body instanceof NextResponse) return body;
  const parsed = reviewLinkSchema.safeParse(body);
  if (!parsed.success) return fail('Please check the customer’s name and trip.', 400);
  // Local links open the local site; production links always use the confirmed domain.
  const origin = process.env.NODE_ENV === 'production' ? siteUrl : requestOrigin(request);
  return NextResponse.json({ link: `${origin}/review/${createReviewToken(parsed.data)}` });
}
