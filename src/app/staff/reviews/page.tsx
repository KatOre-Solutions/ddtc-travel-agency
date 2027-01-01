import { redirect } from 'next/navigation';
import { PageIntro } from '@/components/page-intro';
import { ReviewApproval } from '@/components/review-approval';
import { listReviews, reviewStoreKind } from '@/lib/review-store';
import { metadata } from '@/lib/site';
import { staffSignedIn } from '@/lib/staff-session';
export const generateMetadata = () => metadata('Approve Reviews · DDTC Team', 'Approve customer reviews for the DDTC website.', '/staff/reviews', true);
export default async function StaffReviews() {
  // Customer reviews must never reach a visitor who has not signed in.
  if (!await staffSignedIn()) redirect('/staff');
  const kind = reviewStoreKind();
  const reviews = kind && await listReviews().catch((error) => { console.error('Review storage failed.', error); return null; });
  return <><PageIntro title="Approve reviews."><p>Choose which customer reviews appear on the website.</p></PageIntro><div className="container review-request">
    {kind === 'local' && <div className="notice"><h2>Test storage</h2><p>Firebase is not connected. Reviews are saved on this computer only.</p></div>}
    {kind ? <ReviewApproval initial={reviews}/> : <div className="notice"><h2>Review storage is not connected</h2><p>Set the Firebase values listed in .env.example on the server, then restart it.</p></div>}
  </div></>;
}
