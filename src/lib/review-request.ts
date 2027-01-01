import { z } from 'zod';

export const reviewLinkSchema = z.object({
  name: z.string().trim().min(2, 'Please enter the customer’s name.').max(60),
  trip: z.string().trim().min(2, 'Please enter the trip they took.').max(120),
});
export type ReviewRequest = z.infer<typeof reviewLinkSchema>;

export const reviewSubmissionSchema = z.object({
  name: z.string().trim().min(2, 'Please enter the name to show with your review.').max(60),
  rating: z.coerce.number({ error: 'Please choose a rating.' }).int('Please choose a rating.').min(1, 'Please choose a rating.').max(5),
  review: z.string().trim().min(20, 'Please write at least 20 characters about your trip.').max(2000),
  publish: z.boolean().default(false),
  website: z.string().max(0).default(''),
});
export type ReviewSubmission = z.infer<typeof reviewSubmissionSchema>;

// The reference identifies the link, so each link can save only one review.
export function reviewMessage(data: ReviewSubmission, trip: string, reference: string) {
  return ['Hello DDTC, here is my trip review.', `Name: ${data.name}`, `Trip: ${trip}`, `Rating: ${data.rating} out of 5`,
    `May be published on the DDTC website: ${data.publish ? 'Yes' : 'No'}`, `Review: ${data.review}`, `Reference: ${reference}`].join('\n');
}
export function invitationMessage(name: string, trip: string, link: string) {
  return `Hello ${name}, thank you for travelling with DDTC (${trip}). We would love to hear about your experience. You can write a short review here: ${link}`;
}
/** Converts a local or international number to the digits WhatsApp expects. Local numbers are South African. */
export function whatsappNumber(value: string): string | null {
  const compact = value.replace(/[\s()-]/g, '');
  if (!/^\+?\d+$/.test(compact)) return null;
  let digits = compact.replace(/^\+/, '').replace(/^00/, '');
  if (/^0\d{9}$/.test(digits)) digits = `27${digits.slice(1)}`;
  return /^[1-9]\d{8,14}$/.test(digits) ? digits : null;
}
