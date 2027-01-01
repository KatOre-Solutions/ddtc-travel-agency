import { PageIntro } from '@/components/page-intro';
import { EnquiryCTA } from '@/components/enquiry-cta';
import { StaggerTestimonials } from '@/components/ui/stagger-testimonials';
import { getPublishedReviews } from '@/lib/review-store';
import { metadata } from '@/lib/site';

export const generateMetadata = () => metadata('Traveller Reviews', 'Read reviews from travellers who have explored Mpumalanga, Botswana, Cape Town and more with DDTC Travel Agency.', '/reviews');

// Approving a review refreshes this page at once; this is a fallback.
export const revalidate = 300;
export default async function Reviews() {
  const publishedReviews = await getPublishedReviews();
  return <>
    <PageIntro title="Reviews from our travellers."><p>Their experiences with DDTC, in their own words.</p></PageIntro>
    <div className="container"><p className="small muted review-edit-note">Reviews are lightly edited for spelling, punctuation and clarity.</p></div>
    <StaggerTestimonials reviews={publishedReviews}/>
    <EnquiryCTA/>
  </>;
}
