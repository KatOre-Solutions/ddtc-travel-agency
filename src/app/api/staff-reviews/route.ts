import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { deleteReview, listReviews, reviewStoreKind, setReviewStatus } from '@/lib/review-store';
import { fail, readStaffRequest } from '@/lib/staff-guard';
export const runtime = 'nodejs';
const changeSchema = z.object({ reference: z.string().regex(/^[0-9A-F]{8,32}$/), status: z.enum(['approved', 'hidden', 'deleted']) });
export async function POST(request: Request) {
  const body = await readStaffRequest(request);
  if (body instanceof NextResponse) return body;
  if (!reviewStoreKind()) return fail('Review storage is not connected yet.', 503);
  try {
    if (body.reference !== undefined) {
      const change = changeSchema.safeParse(body);
      if (!change.success) return fail('That change could not be read. Please try again.', 400);
      const { reference, status } = change.data;
      const result = status === 'deleted' ? await deleteReview(reference) : await setReviewStatus(reference, status);
      if (result === 'missing') return fail('That review no longer exists.', 404);
      if (result === 'no-permission') return fail('This customer did not give permission to publish.', 409);
      revalidatePath('/'); revalidatePath('/reviews');
    }
    return NextResponse.json({ reviews: await listReviews() });
  } catch (error) { console.error('Review storage failed.', error); return fail('Reviews could not be reached. Please try again.', 502); }
}
