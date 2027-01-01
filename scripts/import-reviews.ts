// Copies the original customer reviews from src/lib/reviews.ts into review storage.
// Usage: npm run reviews:import. Safe to run again: it never duplicates or restores a review.
import { loadEnvConfig } from '@next/env';
import { importOriginalReviews, reviewStoreKind } from '../src/lib/review-store';

async function main() {
  loadEnvConfig(process.cwd(), true, { info() {}, error: console.error });
  const kind = reviewStoreKind();
  if (!kind) throw new Error('Review storage is not connected. See .env.example.');
  console.log(kind === 'firebase' ? `Importing into Firebase project ${process.env.FIREBASE_PROJECT_ID}.` : 'Importing into the local test file.');
  for (const { name, result } of await importOriginalReviews()) console.log(`${result === 'saved' ? 'Added' : 'Skipped (already added or deleted)'}: ${name}`);
}
main().then(() => process.exit(0), (error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
