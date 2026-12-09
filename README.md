# AeroDrift

AeroDrift is a Next.js flight-search and booking app with Google sign-in, saved travelers, booking history, and account preferences.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:


## Flight search setup

Flight search uses the Duffel API. Copy `.env.example` to `.env.local`, then add a Duffel test token from your Duffel dashboard:

```env
DUFFEL_ACCESS_TOKEN=your_duffel_token
```

Every search uses the departure airport chosen in the form, or the airport detected from the traveler's location. There is no server-side origin fallback; if no departure airport resolves, the search asks the traveler to choose one. Results use the actual IATA route returned by Duffel, not a display label. Keep `.env.local` private and restart the development server after changing it.

The departure date accepts today in the traveler's local timezone and any valid future date; past dates are rejected. If Duffel returns no fare for the selected date and time preference, AeroDrift checks the following seven dates and displays actual available departure dates and times as suggestions. Selecting a suggestion runs a fresh search for that date with any departure time. Nearby-date checks can issue up to seven additional Duffel offer requests. Each returned fare is marked available based on Duffel returning a current offer; the offer may expire or sell before booking. Duffel's search API does not return explicit sold-out flight records, so an empty result is shown as no fares available rather than claiming a specific flight is sold out.

Airport suggestions come from Duffel's place API and are filtered by a matching city's IATA country code to avoid unrelated same-name airports. Destination cards load travel summaries from Wikivoyage (with Wikipedia fallback) and freely licensed photos from Wikimedia Commons when cards approach the viewport. Photo credits and license links are shown on each card; unavailable photos fall back to the local placeholder. Flight results include stop counts, maximum-fare and stop filters, and sorting by provider recommendation, price, or duration.

## Itinerary planner and API

Visit `/itineraries` to browse trip inspiration, search for a city or country, preview its scenery, and see trip details update as you fill in the form. Choose a trip length from 1–14 days; the end date updates from the selected start date. After booking a flight, use “Plan your itinerary” to open the planner with the booked departure date and destination country prefilled. Each trip day can include up to two searchable Foursquare locations with user-selected local visit times (up to 14 scheduled locations per trip). Foursquare search results reflect its index and are not guaranteed to include every landmark or business; opening hours and travel times are not verified. Groq runs once when the user submits the completed form. The authenticated itinerary API uses Groq's Chat Completions API with the `llama-3.3-70b-versatile` model to create a dated activity schedule and Foursquare Places API to return separate live venue suggestions. Destination search uses Photon with OpenStreetMap data; scenery previews use Wikimedia Commons images with source and license attribution. Foursquare place details are not sent to the LLM or stored with saved plans; only Foursquare place IDs and chosen times are stored, and place details are fetched live when the plan is generated or opened. Responses identify Foursquare as the required visual attribution.

Put your keys after the equals signs in `.env.local` (replace the sample text below). Create a Groq API key in the [Groq Console](https://console.groq.com/keys); `GROQ_ITINERARY_MODEL` defaults to `llama-3.3-70b-versatile` and uses JSON-object output validated by the server before saving. Create a Foursquare service API key in the [developer console](https://foursquare.com/developers/signup); the itinerary backend uses the [Places Search endpoint](https://docs.foursquare.com/fsq-developers-places/reference/place-search.md) with API version `2025-06-17`. These keys are server-only. `GOOGLE_MAPS_API_KEY` remains optional for the app's unrelated GPS reverse-geocoding endpoint; itinerary venue searches use Foursquare only. Signed-in users can generate up to five plans in a rolling 24-hour period; plans are saved to their account.

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_ITINERARY_MODEL=llama-3.3-70b-versatile
FOURSQUARE_API_KEY=your_foursquare_api_key_here
```

- `POST /api/itineraries` — generate and save a plan. JSON body: `destination`, `startDate`, `endDate` (`YYYY-MM-DD`), optional `partySize` (1–12), `pace` (`relaxed`, `balanced`, `packed`), `budgetLevel` (`budget`, `moderate`, `comfortable`, `luxury`), up to eight `interests`, and optional `plannedVisits` entries (`dayNumber`, destination-local `time` as `HH:MM`, `fsqPlaceId`; up to 14 total and two per day).
- `GET /api/itinerary-destinations?q=...` — search city and country suggestions and retrieve an attributed scenery preview.
- `GET /api/itinerary-places?destination=...&q=...` — authenticated, uncached Foursquare place search scoped to the chosen destination.
- `GET /api/itineraries` — list the signed-in user's saved plans.
- `GET /api/itineraries/:id` — retrieve a saved plan and current Places suggestions.
- `DELETE /api/itineraries/:id` — delete one of the signed-in user's plans.

Trips are limited to 14 days. Provider and configuration failures are returned explicitly; Groq authentication and rate/usage-limit failures are reported without saving an incomplete plan. When Foursquare Places is unavailable, the generated plan is still saved and the response includes a warning. Foursquare permits no caching of non-ID place attributes for Pay as You Go and Sandbox accounts; the backend fetches suggestions on demand and does not persist them. The current Foursquare starter tier includes 500 Places Pro calls per month; see [Foursquare's usage guidelines](https://docs.foursquare.com/fsq-developers-places/reference/usage-guidelines.md) and account limits before production rollout. Deleting a plan clears its content immediately; a content-free generation marker is retained for up to 24 hours to enforce the per-account limit.

## Authentication setup

The app supports two sign-in methods: email/password and Google. Passwords are hashed with Node's `scrypt`, and accounts are keyed by a unique email. `/Login` checks whether the email exists and routes unknown emails to `/Signup`; `/Signup` creates the email/password account.

`NEXTAUTH_SECRET` is required. Google is optional — email/password works without the Google credentials. To enable Google, add these values to `.env.local` and restart the development server:

```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
NEXTAUTH_SECRET=your_long_random_secret
```

In Google Cloud Console, add these authorized redirect URIs to the OAuth web client:

```text
http://localhost:3000/api/auth/callback/google
http://127.0.0.1:3000/api/auth/callback/google
```

Add the URI matching the exact address used to open the app (`localhost` or `127.0.0.1`). For tunnel testing, add that tunnel's HTTPS callback URI too. Do not set `NEXTAUTH_URL` for local development; the app derives the callback origin from the request host. For production, set `NEXTAUTH_URL` to the public HTTPS origin and add its `/api/auth/callback/google` URI in Google Cloud Console.

The app uses JWT sessions for authentication and stores the app-owned traveler profile in PostgreSQL through Prisma. Both sign-in methods resolve to the same account by email; the profile setup screen stores phone, home country, favorite destinations, and travel styles in the database.

Email/password accounts can reset a password through a one-time token. Google still verifies its own email addresses; the Google identity is only required when signing in with Google.

## Account area

Sign-in and account creation are separate routes, with email/password and Google available:

- `/Login` — sign in with email and password, or Google. Unknown emails are routed to sign-up. If an existing Google account has no password, email/password sign-in routes to a one-time email verification link to add one without creating a duplicate account.
- `/Signup` — create an email/password account, or continue with Google.
- `/Account` — overview with the next booking and recent records.
- `/Account/travelers` — saved travelers used to autofill bookings.
- `/Account/bookings` — booking history and ticket documents.
- `/Account/preferences` — home country, phone, favorite destinations, travel styles, and PIN-protected billing settings.

Saved travelers store the title, legal given and family names, gender, date of birth, nationality, country of residence, email, phone, passport number, passport expiry, issuing country, an optional Known Traveler Number, seat and baggage preferences, and an optional frequent-flyer program and membership number. Card numbers, bank details, and payment credentials are never stored. New Stripe checkout snapshots are encrypted at rest; new booking records do not copy checkout billing addresses. A saved billing address is encrypted and accessible only after PIN verification. Older records created before this protection may still contain unencrypted billing data. Each account can keep up to five travelers, with one marked as the default for the booking form.

When a signed-in traveler completes passenger details, the form offers the saved records, autofills the default traveler, and stores edits back to the account. Guests get the same autofill from `localStorage` under `aerodrift.saved-travelers` on that device, and must opt in before passport details are written to that storage. Bookings are written to the database after a successful Duffel order when the traveler is signed in.

## Flight departure reminders

The notification bell lets signed-in users enable browser web push on each device. A booking reminder is sent once on the flight's departure date, up to three hours before takeoff (or at local midnight for flights departing before 03:00). The displayed flight times and stored schedule come from Duffel's refreshed offer/order. Reminders require a schedule timestamp with an explicit UTC offset or a provider-supplied IANA departure timezone; ambiguous timezone-free schedules are not sent rather than guessed.

Generate a VAPID keypair with `npx web-push generate-vapid-keys`. Keep the private key server-side, set the public key for the browser, and configure a contact URI and a long random cron secret:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key
WEB_PUSH_CONTACT=mailto:admin@yourdomain.com
CRON_SECRET=your_long_random_cron_secret
```

The `/api/cron/flight-reminders` endpoint is bearer-token protected. `vercel.json` schedules it every five minutes; use a Vercel plan that supports that interval or configure an equivalent scheduler to call the route with `Authorization: Bearer <CRON_SECRET>`. Apply the database migration and redeploy after setting these variables. Push delivery requires HTTPS and user permission, and cannot be tested end-to-end until valid VAPID credentials and a scheduler are configured.

## PWA, desktop, and mobile apps

The web app is PWA-installable from supported browsers when served on HTTPS (localhost also works for local testing). The `/download` page explains the PC-first install flow. The PWA uses the existing push service worker and does not cache authenticated, booking, or payment responses for offline use.

The Windows desktop client is an Electron wrapper around the hosted app at `https://aerodrift-test.netlify.app`; it contains no provider credentials or database data. Build a Windows NSIS installer with `npm run desktop:dist`. Builds require a valid Windows code-signing certificate issued to AeroDrift Travels Co.; set `CSC_LINK` to the private PFX file and `CSC_KEY_PASSWORD` in the local shell or a protected CI secret store. Never commit or share the certificate or password. The build fails rather than silently producing an unsigned installer. The packaged app checks GitHub Releases at launch and every six hours, downloads updates, and prompts to restart to install them. To publish an update, set `GH_TOKEN` in the local shell with release write access and run `npm run desktop:publish`; never store the token in source control. Auto-updates become available after the first GitHub release. Google sign-in opens the system browser and returns to the EXE using a short-lived, single-use sign-in code; the app registers the `aerodrift://` protocol for that handoff. In Google Cloud Console, allow the web callback URI `https://aerodrift-test.netlify.app/api/auth/callback/google`, and set the deployed `NEXTAUTH_URL` to `https://aerodrift-test.netlify.app`. Apply database migrations before enabling desktop sign-in.

## Seats, baggage, and payment

Paid seats are read from Duffel seat maps for every traveler. The checkout recommends the cheapest matching window or aisle seat (or a front-cabin seat for extra legroom) per traveler, prevents the same seat from being assigned twice, and sends each selected service ID with the order. Baggage services are shown when the fare publishes them; test fares currently return none, so the UI explains that extra bags are not sold online. Bag quantities can be increased up to the fare's maximum.

Duffel order totals include all selected seats and bags. The booking stores every passenger name, each seat, bag quantities, and the payment provider.

Stripe uses hosted Stripe Checkout. The server prices the offer and selected services before creating the session, stores a pending payment with the booking snapshot, and creates the Duffel order only after Stripe confirms the payment. Choose a mode and add matching keys:

```env
# Test mode — use with Stripe test cards
STRIPE_MODE=test
STRIPE_SECRET_KEY_TEST=sk_test_...
STRIPE_WEBHOOK_SECRET_TEST=whsec_...

# Live mode
STRIPE_MODE=live
STRIPE_LIVE_PAYMENTS_ENABLED=true
STRIPE_IDENTITY_LIVE_ENABLED=true
STRIPE_SECRET_KEY_LIVE=sk_live_...
STRIPE_WEBHOOK_SECRET_LIVE=whsec_...
```

Test mode never falls back to a live key. Use the mode-specific secret keys; the legacy `STRIPE_WEBHOOK_SECRET` is only accepted as a test webhook secret.

For local webhook testing, run `stripe listen --forward-to localhost:3000/api/stripe/webhook` and copy the printed signing secret into `STRIPE_WEBHOOK_SECRET_TEST`. The success page also completes the order directly, so local testing works without the Stripe CLI; the webhook is the backup that completes orders when the traveler closes the browser after paying. A live account must have charges enabled and card payments active before Checkout can create a session. Live Stripe checkout is additionally blocked unless `STRIPE_IDENTITY_LIVE_ENABLED=true`; every traveler must complete a Stripe-hosted passport check, and the verified document number, name, date of birth, expiry, and issuing country must match the booking before payment. Test mode intentionally bypasses Identity. Enable Stripe Identity and grant the server key its required Identity permissions before setting the live Identity flag; do not enable live payments until account onboarding, webhooks, and verification are ready.

Before checkout, passenger contact and passport fields, passport expiry, billing details, and the current Duffel offer/service references are validated on the server. The live identity flow uses Stripe Identity document verification (no selfie check), fails closed if Stripe omits any field needed for a match, and stores the pending checkout encrypted. Test mode can use fake details without completing identity verification.

PayPal uses the sandbox redirect flow. Flutterwave, Paystack, Razorpay, PayU, Klarna, GrabPay, Checkout.com, and Apple Pay still create the airline order in Duffel test mode using a balance payment — no card is charged. Those providers need their own credentials and confirmation webhooks before production.

## Password reset and email

`/Forgot-password` emails a one-time token that expires after 30 minutes to reset an existing password or add one to a Google-created account. `/Reset-password` confirms the new password, updates the same user record, consumes the token, and signs the user in automatically, keeping saved travelers and bookings attached. Configure Resend or SendGrid to deliver the link:

```env
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_...
# or
SENDGRID_API_KEY=SG...
RESET_EMAIL_FROM="AeroDrift <no-reply@yourdomain.com>"
EMAIL_REPLY_TO=
```

With no provider configured, development returns the link to the page and logs it, but production only logs a delivery failure. Resetting a password does not revoke existing JWT sessions.

For the first database setup, apply the committed PostgreSQL migrations:

```bash
npx prisma generate
npm run db:deploy
```

Use `npx prisma migrate dev --name <change>` only when you change `prisma/schema.prisma`. To check the database connection and schema state, run `npm run db:status`; it should report that the database schema is up to date.

## Database deployment

Account profiles, saved travelers, bookings, password-reset tokens, and itineraries use PostgreSQL. Local development and Netlify must connect to a PostgreSQL database; the existing SQLite file and archived migrations are retained but are no longer used by the app.

Create a PostgreSQL database in Neon and configure these Netlify environment variables for the Production context:

- `DATABASE_URL`: Neon pooled connection string for application requests.
- `DIRECT_URL`: Neon direct (unpooled) connection string for Prisma migrations.

Both URLs contain credentials and must be server-side secrets available to **Builds** and **Functions**. Do not use a `file:` URL. To apply migrations on a production deploy, set the Netlify production build command to `npm run db:deploy && npm run build`. Configure a separate Neon branch/database for Deploy Previews; do not run production migrations against preview databases. Update local `.env.local` with a Neon development branch before running the app locally.

The existing SQLite migration history is archived at `prisma/migrations-sqlite-archive/` for reference. A new PostgreSQL database is initialized by the PostgreSQL baseline migration. This does not automatically copy rows from the local SQLite database or any earlier deployment; export and migrate existing user data separately before relying on it.

Do not commit `.env.local`, database URLs, or database files.

### Vercel deployment

In the Vercel project settings, open **Environment Variables** and add these for the required environments:

```env
DUFFEL_ACCESS_TOKEN=your_duffel_token
STRIPE_MODE=live
STRIPE_LIVE_PAYMENTS_ENABLED=true
STRIPE_IDENTITY_LIVE_ENABLED=false
STRIPE_SECRET_KEY_LIVE=sk_live_...
STRIPE_WEBHOOK_SECRET_LIVE=whsec_...
RESEND_API_KEY=re_...
RESET_EMAIL_FROM="AeroDrift <no-reply@yourdomain.com>"
GOOGLE_MAPS_API_KEY=
GROQ_API_KEY=
GROQ_ITINERARY_MODEL=llama-3.3-70b-versatile
FOURSQUARE_API_KEY=
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
WEB_PUSH_CONTACT=mailto:admin@yourdomain.com
CRON_SECRET=
```

Use `STRIPE_MODE=test` with `STRIPE_SECRET_KEY_TEST` and `STRIPE_WEBHOOK_SECRET_TEST` for Preview deployments, then `STRIPE_MODE=live` with the live keys for Production. Keep `STRIPE_IDENTITY_LIVE_ENABLED=false` until Stripe Identity is enabled and tested for the live account; live checkout remains blocked while false. Register the production `/api/stripe/webhook` endpoint in Stripe and use its signing secret. Redeploy after changing variables. Keep secret values server-side; only `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is intentionally exposed to browsers, and no other secret should use the `NEXT_PUBLIC_` prefix.
You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
