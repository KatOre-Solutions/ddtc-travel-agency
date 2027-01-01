# DDTC Travel Agency

A local, responsive marketing and enquiry website built with Next.js App Router, TypeScript, Tailwind CSS, locally hosted fonts, Lucide icons and Zod-validated trip content. No production deployment has been made.

## Run locally

Use Node 22 or later.

```powershell
npm install
npm run dev
```

Open http://127.0.0.1:3000. Five named customer reviews with confirmed five-star ratings and publication permission appear on the reviews page and in the homepage's two-row review marquee.

```powershell
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm start
```

Browser tests expect the local server on port 3000 and installed Microsoft Edge. Test delivery uses mocks and never sends a real message. Build and tests need subprocess permission in restricted Windows environments.

## Pages and structure

- `src/app`: homepage, about, services, catalogue, twelve trip pages, reviews, contact, privacy, booking information, photo credits, error/404 pages, robots and sitemap.
- `src/lib/experiences.ts`: typed trip records and runtime validation. Each trip’s source posters and verification questions remain attached to its record.
- `src/components`: shared navigation, footer, photo, experience card, filters, package selector and enquiry form.
- `src/components/ui`: shadcn-compatible primitives and the supplied review marquee adaptation. The `@` alias maps to `src`, so `@/components/ui` resolves here. `components.json` records these aliases and the existing Tailwind 4 stylesheet; no new project or Tailwind setup is needed. Card primitives use the standard `clsx`/`tailwind-merge` helper in `src/lib/utils.ts`.
- `src/app/globals.css`: approved DDTC tokens and responsive composition.
- `events/`: immutable original content references. They are not served as production graphics.
- `docs/POSTER-EXTRACTION.md`: the full extraction from all twelve source posters.
- `docs/CLIENT-CONFIRMATIONS.md`: remaining content and publication questions.
- `ASSET-ATTRIBUTIONS.md` and `/photo-credits`: sources, authors and licenses for real destination imagery.

## Add or edit an experience

Edit `src/lib/experiences.ts`. Add a record with a unique readable ID, dates, category, description, package options, inclusions/exclusions, activities, SEO and verification notes. Preserve missing information as null or an explicit note; never infer hotel nights from a date range. Use separate records for distinct departures. Update the source filenames.

Each option has an ID, transport, advertised price, deposit and optional departure date. Cape Town’s road and flight packages deliberately remain separate. Unknown availability stays “Confirm with DDTC”. Past departures are archived by the catalogue’s date filter, without inferring booking status.

Refresh content documentation with:

```powershell
npx tsx scripts/export-content.ts
```

Then run tests and build. Static pages need rebuilding when content or dates change.

## Replace photography or branding

Place legally reusable images in `public/images`, update the trip’s image and accurate destination alt text, and update `public/image-credits.json` plus `ASSET-ATTRIBUTIONS.md`. Images are optimized by Next.js. Do not use poster graphics or claim stock photography shows actual DDTC customers. Do not remove attribution required by Creative Commons licenses.

The client-selected official logo is preserved in `brand-source/DDTC-primary-client-original.png`. `public/brand/` contains the full primary PNG, contour-traced SVG family and transparent PNG exports. The header uses the horizontal white/gold adaptation on desktop and the exact outlined DDTC wordmark on mobile; the footer uses the full white/gold logo. See `docs/LOGO-ASSETS.md` for source fidelity, variant usage and professional artwork limitations. These are raster-derived web vectors, not claimed to be original professional vector masters.

## Original testimonials

The five reviews collected before the review form existed are stored in Firestore as approved reviews and managed at `/staff/reviews` like any other. `src/lib/reviews.ts` holds the copies used to import them (`npm run reviews:import`) and to show reviews when storage is not connected; editing it does not change reviews already in Firestore. The import skips reviews that exist or that staff deleted, so it is safe to run again. Names, permission and ratings were confirmed on 6 November 2026; original submissions are in `docs/REVIEW-SOURCES.md`. Keep each reviewer's meaning and voice.

The homepage marquee shows excerpts with opposing rows, pause/resume and hover/touch pause; reduced-motion preferences show a static list, and repeat groups are hidden from screen readers. If Firestore cannot be reached, the live site keeps its last good pages. If that happens during a build, reviews are left out until the next refresh, within about five minutes.

## Ask customers for a review

Staff follow the Staff link in the site footer and sign in once with the team passcode; the session lasts 12 hours. On "Ask for a review" they enter a customer's name and trip, and get a personal link with ready-made WhatsApp and email messages. Staff send the message themselves; the site sends nothing to customers. The link opens `/review/<token>`, where the customer gives a rating, a review and optional publication permission. Links expire after 60 days.

Set `REVIEW_LINK_SECRET` (32+ characters) and `REVIEW_STAFF_PASSCODE` (12+) in `.env.local` or hosting; without them the feature is off. Changing the secret ends every link already sent.

Submitted reviews are saved in the Firestore `reviews` collection as pending, one per link. Staff approve or hide them on "Approve reviews" (`/staff/reviews`). Delete asks for confirmation, then erases the review and keeps only its link reference, so a used link stays used. Approved reviews appear on the homepage and reviews page after the original five, newest first. A review without the customer's publication permission can never be approved. If Resend is configured, DDTC also gets each review by email. If storage and email are both unavailable, the customer is offered WhatsApp.

To connect Firebase, create a project with a Firestore database in production mode (locked rules; only this server reads it), generate a service account key, and copy `project_id`, `client_email` and `private_key` into `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY`. Never commit the key file. Without Firebase, `REVIEW_LOCAL_STORE=.data/reviews.json` saves reviews to a local file in development only.

## Enquiry delivery

With no email credentials, the form validates the visitor’s details and prepares a correctly encoded WhatsApp message. The visitor must review and send it themselves; the site never claims it was sent. Direct telephone, email and WhatsApp contact links also work.

For server email, copy `.env.example` to `.env.local` and configure `RESEND_API_KEY`, `ENQUIRY_FROM_EMAIL` (a verified sender) and `ENQUIRY_TO_EMAIL`. Restart the server. The endpoint validates again, rejects foreign origins, limits payloads, checks a honeypot and applies a basic process-local rate limit. It reports success only after Resend returns an accepted message ID. Provider acceptance is not a promise of inbox placement. No delivery credentials are exposed to the browser, and the site does not persist enquiry data.

For a public/serverless deployment, add a shared rate limiter and provider abuse controls: the included in-memory limiter is local to one process. Verify delivery using an agreed test recipient after credentials are configured. Live delivery has not been tested without credentials.

## Prepare for deployment

The confirmed production domain is `https://www.ddtctravels.co.za`. The project is compatible with Vercel’s Next.js build. Use `npm run build` and configure email variables only if enabling email delivery. The canonical URL defaults to the confirmed domain; set `NEXT_PUBLIC_SITE_URL` to that same origin in hosting. Production indexing now defaults to enabled. Remove any old `ALLOW_INDEXING=false` production setting or set it to true, then rebuild. Vercel preview/development builds remain noindexed, and noncanonical hosts receive an `X-Robots-Tag: noindex, nofollow` response header. For other staging platforms set `ALLOW_INDEXING=false`. Request approval before production deployment.

The sitemap lists 19 canonical public pages, including all twelve trips and their destination images; legal drafts and query variants are excluded. Legal drafts retain noindex metadata but remain crawlable so crawlers can read that directive. The apex domain redirects to the confirmed www domain, preserving paths and query strings. Public pages include branded titles, descriptions, canonical URLs and Open Graph/Twitter large-image previews; trips use their own destination image and breadcrumb structured data. Business/website structured data uses supplied facts and logo assets without aggregate ratings or partnership claims. See `docs/SEO.md` for the audit, checks and Search Console follow-up.

## Reference documentation

Crawler files are served at `/robots.txt` and `/llms.txt`. Next.js generates the robots file from `src/app/robots.ts`; the LLM overview is generated from the existing business and trip records by `src/app/llms.txt/route.ts`.

[Next.js metadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata), [Next.js images](https://nextjs.org/docs/app/getting-started/images), [Resend send-email API](https://resend.com/docs/api-reference/emails/send-email).
