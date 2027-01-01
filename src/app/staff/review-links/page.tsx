import { redirect } from 'next/navigation';
import { PageIntro } from '@/components/page-intro';
import { ReviewLinkForm } from '@/components/review-link-form';
import { experiences, isPastTrip, tripDates } from '@/lib/experiences';
import { metadata } from '@/lib/site';
import { staffSignedIn } from '@/lib/staff-session';
export const generateMetadata = () => metadata('Review Links · DDTC Team', 'Create customer review links for the DDTC team.', '/staff/review-links', true);
export default async function ReviewLinks() {
  if (!await staffSignedIn()) redirect('/staff');
  const trips = experiences.filter((trip) => isPastTrip(trip)).sort((a, b) => b.end.localeCompare(a.end)).slice(0, 3).map((trip) => `${trip.title} · ${tripDates(trip)}`);
  return <><PageIntro title="Ask for a review."><p>Create a personal link for a customer who has travelled with you.</p></PageIntro><div className="container review-request"><ReviewLinkForm trips={trips}/></div></>;
}
