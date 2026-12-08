# AeroDrift setup and deployment status

Last updated: 2026-12-05

This is the single checklist for what is running, what is blocked, and what still needs an owner action.

## 1. Current state

| Item | State |
| --- | --- |
| App | Next.js 16, production build, running with `npm run start` on port 3000 |
| Public hostname | `aeroteam.publicvm.com` |
| DNS A record | `212.88.98.232` — confirmed |
| Public IP | `212.88.98.232` — ISP egress, shared carrier-grade NAT |
| LAN IP | `192.168.100.21` |
| Router gateway | `192.168.100.1` |
| HTTPS proxy | Caddy 2.11.9 running locally; no public certificate |
| Windows Firewall | Inbound rules for `caddy.exe` exist |
| Router port forwarding | **Not possible** — ISP carrier-grade NAT |
| HTTPS certificate | **Not obtainable** on this connection |
| Stripe mode | `STRIPE_MODE=test`; live payments require production-only opt-in |
| Stripe test secret | Configured; test Checkout API verified |
| Stripe test webhook secret | Legacy `STRIPE_WEBHOOK_SECRET` is present; confirm it is a test-mode endpoint secret |
| Stripe live account | Live checkout remains disabled until account, key, webhook, and production checks pass |
| Resend email | Working to the account owner's address |
| Database | PostgreSQL schema and baseline migration are prepared; create/configure Neon and apply migrations before production use. Existing SQLite file and migrations are retained; no data transfer has occurred. |
| Build, typecheck, lint | Pass |

Public test at the time of writing:

```text
http://aeroteam.publicvm.com  -> timeout
https://aeroteam.publicvm.com -> timeout
http://127.0.0.1:3000         -> 200
```

## 2. What has been done

### Product and booking

- Renamed the product to AeroDrift.
- Added legal identity, nationality/residence, contact, passport/screening, travel preference, and billing-address fields.
- Saved-traveler records support passport, nationality, residence, KTN, seat/bag preferences, and loyalty details.
- Duffel ancillaries are live:
  - Seat maps per traveler.
  - Duplicate seat designator prevention across travelers.
  - Seat preference matching (`window`, `aisle`, `extra-legroom`).
  - Bag quantities up to the fare maximum.
  - Multi-traveler checkout, one to twelve travelers.
- Flight search uses Duffel for the requested route. The old hardcoded origin fallback was removed.
- Fare/seat/checkout POSTs are cache-busted; API responses use `Cache-Control: no-store`.
- Passenger and payment dialogs close via X, backdrop, and Escape.

### Password reset and email

- Reset tokens are 30-minute, single-use, and SHA-256 hashed.
- `/Forgot-password` and `/Reset-password` are implemented.
- Resend delivery is configured with `EMAIL_PROVIDER=resend`.
- A real reset email to `hibaanak@gmail.com` returned `emailDelivered: true`.
- Current sender is `AeroDrift <onboarding@resend.dev>`. This only delivers to the Resend account owner's address.

### Stripe

- Hosted Stripe Checkout is implemented:
  - Server prices the Duffel offer plus selected seats/bags.
  - Pending payment snapshots are stored in `CheckoutPayment`.
  - Success page calls `/api/stripe/complete`.
  - Webhook calls the same idempotent completion path.
  - Duffel order is created only after Stripe confirms payment.
- Test/live mode switching is implemented in `lib/stripe.ts`:
  - `STRIPE_MODE=test` or `live`.
  - Test mode uses `STRIPE_SECRET_KEY_TEST` and `STRIPE_WEBHOOK_SECRET_TEST`.
  - Live mode uses `STRIPE_SECRET_KEY_LIVE` and `STRIPE_WEBHOOK_SECRET_LIVE`.
  - An unset mode always defaults to test; live mode never activates implicitly from a key.
  - Key prefixes are checked against the selected mode. Live mode requires production, `STRIPE_LIVE_PAYMENTS_ENABLED=true`, `STRIPE_IDENTITY_LIVE_ENABLED=true`, and a live webhook signing secret.
  - Every live-mode traveler must pass Stripe Identity passport verification, with passport number, names, date of birth, expiry, and issuing country matched against the booking before payment. Test mode deliberately bypasses Identity.
  - Before creating live checkout, the app verifies that the Stripe account can accept card payments.
  - Paid sessions must match the expected mode, amount, currency, and booking reference.
  - Apple Pay selections use Stripe-hosted Checkout and are limited to eligible Apple devices and Wallet cards.
- Live restricted key currently authenticates, but the live account is not activated:
  - `acct_…ougFjgfI`
  - `details_submitted=false`
  - `charges_enabled=false`
  - `payouts_enabled=false`
  - `card_payments=inactive`

### Hosting

- Domain A record points to the ISP egress; there is no inbound path to this PC.
- Caddy is installed and running locally, but cannot obtain a certificate through CGNAT.
- `Caddyfile` proxies `aeroteam.publicvm.com` to `127.0.0.1:3000`.
- Production app is running on port 3000.
- `NEXTAUTH_URL=https://aeroteam.publicvm.com` is set.
- Windows Firewall has inbound rules for `caddy.exe`.

## 3. What still needs to be done

### 3.1 Public access — TCP forwarding is not possible

Traceroute from this PC:

```text
1  192.168.100.1
2  10.111.0.1
3  10.120.84.199
5  10.120.84.161
```

The first ISP hops are private RFC1918 addresses, and there is no global IPv6 address. `212.88.98.232` is the ISP's shared carrier-grade NAT egress, not a dedicated address on the router. A port-forward rule on `192.168.100.1` cannot expose this PC because inbound connections are terminated by the ISP's NAT.

Do not spend more time on TCP 80/443 forwarding. Choose one of these instead.

#### Option A — VPS (recommended for production)

1. Create a small VPS with a public IPv4 (Hetzner, DigitalOcean, etc.).
2. Deploy the app and Caddy on the VPS.
3. Point the `aeroteam.publicvm.com` A record at the VPS IP in the publicvm control panel.
4. Move `prisma/dev.db` or migrate to a hosted database.
5. Caddy obtains the certificate normally.

This removes the home network, CGNAT, and uptime dependency.

#### Option B — Cloudflare Tunnel with a domain you control

1. Use a domain whose DNS zone you control. `publicvm.com` belongs to dnsexit, so `aeroteam.publicvm.com` cannot be used for a Cloudflare Tunnel.
2. Move its nameservers to Cloudflare.
3. Create a named tunnel from this PC to the app on `http://localhost:3000`.
4. Add a public hostname in the tunnel and a CNAME in Cloudflare.

No inbound ports or public IP are needed.

#### Option C — Quick tunnel for testing only

- `cloudflared tunnel --url http://localhost:3000` gives a random `trycloudflare.com` URL.
- Tailscale Funnel gives a `*.ts.net` URL.
- ngrok gives a random URL; custom domains are paid.

These are useful for Stripe webhook tests and demos, but they are not a branded production URL.

#### Current quick tunnel (temporary)

```text
App:     https://goes-author-duncan-chambers.trycloudflare.com
Webhook: https://goes-author-duncan-chambers.trycloudflare.com/api/stripe/webhook
```

`NEXTAUTH_URL` currently points at this tunnel. The URL changes whenever `cloudflared` restarts; update `.env.local`, restart the app, and update the Stripe webhook endpoint when that happens. `cloudflared` must stay running. This is a testing URL, not the branded domain.

#### Option D — Ask the ISP for a public IP

Request a static public IPv4 or CGNAT removal on a business plan. This is the only way to make direct A-record hosting work from this connection. Availability and cost vary.

#### Local workaround

For Stripe webhooks, no public URL is required:

```powershell
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

The local Caddy process is not useful until a public path exists; it can be stopped.

### 3.2 Stripe test checkout

1. Open Stripe Dashboard, switch to **Test mode**.
2. Go to **Developers → API keys** and copy the **Secret key**.
3. Add it to `.env.local`:

```env
STRIPE_SECRET_KEY_TEST=sk_test_...
```

4. Restart the production server.
5. Install and authenticate the Stripe CLI:

```powershell
winget install Stripe.StripeCLI
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

6. Copy the printed signing secret into `.env.local`:

```env
STRIPE_WEBHOOK_SECRET_TEST=whsec_...
```

7. Restart the app again.
8. Run a checkout with card `4242 4242 4242 4242`, any future expiry, any CVC.

The webhook is optional for the happy path because the success page completes the order. It is required for travelers who close the browser after paying and for delayed payment methods.

#### Apple Pay

Apple Pay is available through the existing Stripe-hosted Checkout session. Selecting Apple Pay routes to Stripe rather than creating an unpaid Duffel test order. Stripe only displays the wallet when the device, browser, card, account, and currency are eligible. Hosted Checkout requires no Apple Pay domain registration; that is needed for Elements or embedded Checkout.

### 3.3 Stripe live checkout

Live checkout is deliberately blocked by default. Do not enable it until the credentials exposed in chat have been rotated and each checklist item below is confirmed.

1. Open Stripe Dashboard in **Live mode**.
2. Complete **Activate your account**: business details, bank account, tax ID, and identity verification.
3. Enable **Card** payments (and Apple Pay in Stripe payment-method settings if it is disabled) and confirm the API reports:

```text
details_submitted=true
charges_enabled=true
payouts_enabled=true
card_payments=active
```

4. Create a live webhook endpoint:

```text
https://aeroteam.publicvm.com/api/stripe/webhook
```

Subscribe to:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`

5. Add the live signing secret and a live-mode secret key to the production environment:

```env
STRIPE_MODE=live
STRIPE_LIVE_PAYMENTS_ENABLED=true
STRIPE_IDENTITY_LIVE_ENABLED=false
STRIPE_SECRET_KEY_LIVE=sk_live_...
STRIPE_WEBHOOK_SECRET_LIVE=whsec_...
```

Use a `sk_live_` or `rk_live_` key. The key must permit account reads so the app can check `charges_enabled` and the `card_payments` capability before opening Checkout, and must have the required Stripe Identity permissions. Enable Stripe Identity for the live account and complete a verification test before changing `STRIPE_IDENTITY_LIVE_ENABLED=true`; otherwise live checkout stays blocked. Live keys and webhook secrets are never taken from the test or legacy generic variables.

6. Deploy with `NODE_ENV=production` and a correct `NEXTAUTH_URL`, then restart the app. Live mode will remain blocked in development, if either live opt-in is missing, if the webhook secret is absent, or if Stripe account card payments are not active.
7. Verify webhook delivery and perform any live payment test only when you explicitly intend to accept a real charge. A test-mode card will not work against live Stripe.

Do not enable `STRIPE_LIVE_PAYMENTS_ENABLED=true` as a substitute for account activation or a verified live webhook.

### 3.4 Google OAuth

In Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client, add the exact callback URI for the host used in the browser. In production, it must match `NEXTAUTH_URL` exactly:

- Authorized redirect URI: `${NEXTAUTH_URL}/api/auth/callback/google`

For the current quick-tunnel URL, that is:

```text
https://goes-author-duncan-chambers.trycloudflare.com/api/auth/callback/google
```

If you run `npm run dev` directly on this PC and use Google sign-in locally, also add:

```text
http://localhost:3000/api/auth/callback/google
http://127.0.0.1:3000/api/auth/callback/google
```

Add the URI matching the exact address you open in the browser. In development, `NEXTAUTH_URL` is ignored and the callback uses the request host. When the quick-tunnel hostname changes, add its new callback URI in Google Cloud Console. In production, update `NEXTAUTH_URL` and the authorized redirect URI together. Do not paste the OAuth client secret into chat or source control.

For LAN testing, Google rejects redirect URIs that use a private network IP address such as `192.168.100.21`; use an HTTPS tunnel and register its callback URI instead.

Email/password sign-in is unaffected.

### 3.5 Resend sender domain

`onboarding@resend.dev` is a test sender that only delivers to the Resend account owner. Before real users receive reset emails:

1. Add and verify a domain you own in Resend.
2. Set:

```env
RESET_EMAIL_FROM="AeroDrift <no-reply@your-verified-domain>"
```

You cannot verify `publicvm.com` because you do not control its DNS zone.

### 3.6 Run at startup

Right now `npm run start` and Caddy run in terminal windows. Closing the terminal or rebooting stops the site.

For a reliable deployment, run both as Windows services or scheduled tasks:

- App: `npm run start` in `C:\Users\hibaa\OneDrive\Desktop\swift-travel`
- Caddy: `caddy run --config Caddyfile` with the installed Caddy binary

Use NSSM or Task Scheduler with “Run whether user is logged on or not.”

### 3.7 Security

- Stripe, Resend, Duffel, PayPal, and Google credentials were exposed in chat. Rotate every exposed secret before using live payments.
- `.env.local` is covered by `.env*` in `.gitignore`.
- Production account data uses hosted PostgreSQL. Never use a local `file:` database URL on Netlify.
- Password reset does not revoke existing JWT sessions.

## 4. Commands

```powershell
# Production build and start
npm run build
npm run start

# Caddy (current install path)
& "C:\Users\hibaa\AppData\Local\Microsoft\WinGet\Packages\CaddyServer.Caddy_Microsoft.Winget.Source_8wekyb3d8bbwe\caddy.exe" run --config "C:\Users\hibaa\OneDrive\Desktop\swift-travel\Caddyfile"

# Local checks
curl.exe -s -o NUL -w "%{http_code}`n" http://127.0.0.1:3000/
curl.exe -k -s -o NUL -w "%{http_code}`n" https://aeroteam.publicvm.com/
```

## 5. Environment template

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST-pooler/DB?sslmode=require&pgbouncer=true
DIRECT_URL=postgresql://USER:PASSWORD@HOST/DB?sslmode=require
# Production target.
NEXTAUTH_URL=https://aerodrift-test.netlify.app
NEXTAUTH_SECRET=...
DUFFEL_ACCESS_TOKEN=...
PAYPAL_CLIENT_ID=...
PAYPAL_CLIENT_SECRET=...
PAYPAL_ENVIRONMENT=sandbox
PAYPAL_MERCHANT_ID=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...

STRIPE_MODE=test
STRIPE_LIVE_PAYMENTS_ENABLED=false
STRIPE_IDENTITY_LIVE_ENABLED=false
STRIPE_SECRET_KEY_TEST=
STRIPE_WEBHOOK_SECRET_TEST=
STRIPE_SECRET_KEY_LIVE=
STRIPE_WEBHOOK_SECRET_LIVE=

EMAIL_PROVIDER=resend
RESEND_API_KEY=
RESET_EMAIL_FROM="AeroDrift <onboarding@resend.dev>"
EMAIL_REPLY_TO=
```

Do not commit `.env.local` or `prisma/dev.db`.

## 6. Alternatives

### Public access alternatives

Details and setup steps are in section 3.1.

- **VPS (recommended)**: public IPv4, Caddy, point `aeroteam.publicvm.com` at the VPS. Keeps the domain and removes CGNAT.
- **Cloudflare Tunnel**: free and no inbound ports. Requires a domain in a Cloudflare zone; the current `publicvm.com` subdomain cannot be used.
- **VPS reverse tunnel**: keep the app on this PC, run Caddy on a VPS, and connect them with an SSH reverse tunnel or frp. The domain points at the VPS.
- **Quick tunnels**: Cloudflare Quick Tunnel, Tailscale Funnel, or ngrok. Random or provider-owned URLs; suitable for testing.
- **ISP public IP**: request a static public IPv4 or CGNAT removal. Slow and not guaranteed.

### Hosting alternatives

- **Netlify**: not yet connected to a live Neon database. Set `DATABASE_URL` to Neon's pooled URL and `DIRECT_URL` to its direct URL; both must be available to Builds and Functions. The production build command should apply migrations before building. Keep Deploy Previews on a separate database branch.
- The previous SQLite migration history is retained in `prisma/migrations-sqlite-archive/`; the PostgreSQL baseline does not import rows from the local SQLite database.
- **Current Windows PC + Caddy**: not viable for direct inbound hosting on this CGNAT connection. Use a tunnel or a VPS instead.

### Payment alternatives

- **Hosted Checkout (current)**: least PCI scope; redirects to Stripe.
- **Stripe Elements / Payment Element**: embedded card form; requires a publishable key and a server-side PaymentIntent. More UI work, but no redirect.
- **No webhook**: checkout still completes via the success page, but paid-without-booking is possible. Not recommended for production.

### Email alternatives

- **Resend (current)** or **SendGrid**: both are supported by `lib/email.ts`.
- For production, a verified sender domain is required with either provider.

## 7. Known limitations

- Live Stripe checkout is deliberately blocked until production opt-in, a live key and webhook, and active account card capability are all verified.
- Stripe test Checkout API is verified; completing a real booking still requires a valid Duffel offer and signed-in traveler.
- Webhooks return 503 until the mode-matching signing secret is configured.
- Other payment methods still create Duffel test-mode orders; they do not charge a card.
- Resend currently only delivers to the account owner's address.
- The app and Caddy are not installed as services yet.
- Direct inbound hosting is not possible on this CGNAT connection; a VPS or tunnel is required.
- The local Caddy process is running but cannot obtain a public certificate.
