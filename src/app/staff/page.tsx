import { redirect } from 'next/navigation';
import { PageIntro } from '@/components/page-intro';
import { StaffSignIn } from '@/components/staff-sign-in';
import { reviewStaffEnabled } from '@/lib/review-token';
import { metadata } from '@/lib/site';
import { staffSignedIn } from '@/lib/staff-session';
export const generateMetadata = () => metadata('DDTC Staff', 'Sign in for the DDTC team.', '/staff', true);
export default async function Staff() {
  if (await staffSignedIn()) redirect('/staff/review-links');
  return <><PageIntro title="DDTC staff."><p>Sign in to ask customers for reviews and approve them.</p></PageIntro><div className="container review-request">{reviewStaffEnabled() ? <StaffSignIn/> : <div className="notice"><h2>Staff pages are not set up</h2><p>Set REVIEW_LINK_SECRET (32 characters or more) and REVIEW_STAFF_PASSCODE (12 or more) on the server, then restart it.</p></div>}</div></>;
}
