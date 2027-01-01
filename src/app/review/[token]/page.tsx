import Link from 'next/link';
import { PageIntro } from '@/components/page-intro';
import { ReviewForm } from '@/components/review-form';
import { reviewLinkUsed, reviewStoreKind } from '@/lib/review-store';
import { readReviewToken } from '@/lib/review-token';
import { metadata } from '@/lib/site';
export const generateMetadata = () => metadata('Share Your Review', 'Tell DDTC Travel Agency about your trip.', '/review', true);
export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = readReviewToken(token);
  if (!invitation) return <><PageIntro title="This link has ended."><p>The review link has expired or is incomplete. DDTC can send you a new one.</p></PageIntro><div className="container review-request"><Link className="button" href="/contact">Contact DDTC</Link></div></>;
  const canStore = !!reviewStoreKind();
  const alreadySent = canStore && await reviewLinkUsed(invitation.reference).catch(() => false);
  if (alreadySent) return <><PageIntro title="Thank you."><p>This link has already been used to send a review.</p></PageIntro><div className="container review-request"><Link className="button" href="/reviews">Read Traveller Reviews</Link></div></>;
  const onlineEnabled = canStore || !!(process.env.RESEND_API_KEY && process.env.ENQUIRY_FROM_EMAIL && process.env.ENQUIRY_TO_EMAIL);
  return <><PageIntro title="How was your trip?"><p>Thank you for travelling with DDTC, {invitation.name}.</p></PageIntro><div className="container review-request"><ReviewForm token={token} name={invitation.name} trip={invitation.trip} reference={invitation.reference} onlineEnabled={onlineEnabled}/></div></>;
}
