import { NextResponse } from 'next/server';
import { clientIp, createLimiter, foreignOrigin, readJson } from '@/lib/request-guard';
import { reviewMessage, reviewSubmissionSchema } from '@/lib/review-request';
import { reviewStoreKind, saveReview } from '@/lib/review-store';
import { readReviewToken } from '@/lib/review-token';
export const runtime = 'nodejs';
const submissions = createLimiter(5);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const emailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.ENQUIRY_FROM_EMAIL && process.env.ENQUIRY_TO_EMAIL);
async function emailReview(text: string): Promise<boolean> {
  try {
    const result = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ from: process.env.ENQUIRY_FROM_EMAIL, to: [process.env.ENQUIRY_TO_EMAIL], subject: 'DDTC website trip review', text }) });
    return result.ok && !!(await result.json()).id;
  } catch { return false; }
}
export async function POST(request: Request) {
  if (foreignOrigin(request)) return fail('Please submit your review from the DDTC website.', 403);
  const ip = clientIp(request);
  if (submissions.blocked(ip)) return fail('Please wait a few minutes before trying again, or send your review on WhatsApp.', 429);
  submissions.record(ip);
  const raw = await readJson(request);
  if (!raw) return fail('Your review could not be read. Please check it and try again.', 400);
  const invitation = typeof raw.token === 'string' ? readReviewToken(raw.token) : null;
  if (!invitation) return fail('This review link is no longer valid. Please ask DDTC for a new one.', 410);
  const parsed = reviewSubmissionSchema.safeParse(raw);
  if (!parsed.success) return fail('Please check your name, rating and review.', 400);
  const { trip, reference } = invitation;
  const canStore = !!reviewStoreKind();
  if (!canStore && !emailEnabled()) return fail('Online reviews are not configured yet. Please send your review on WhatsApp.', 503);
  let saved = false;
  if (canStore) {
    const { name, rating, review, publish } = parsed.data;
    try {
      if (await saveReview({ reference, name, trip, rating, review, publish }) === 'duplicate') return fail('A review has already been sent with this link. Thank you.', 409);
      saved = true;
    } catch (error) { console.error('A review could not be saved.', error); }
  }
  // When the review is saved the email is only a notification, so its failure is not the customer's problem.
  const emailed = emailEnabled() && await emailReview(reviewMessage(parsed.data, trip, reference));
  return saved || emailed ? NextResponse.json({ sent: true }) : fail('We couldn’t deliver your review. Please send it on WhatsApp.', 502);
}
