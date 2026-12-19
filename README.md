# My-Portfolio

My portfolio.

## Server environment

The server-side `/api/class-pricing` route should receive the existing pricing service through a server-only Vercel variable:

```text
CLASS_PRICING_SOURCE_URL
```

This variable must not use the `VITE_` prefix. As an alternative, the route can query the shared database with `SUPABASE_URL` and either `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY`.

## Nigeria video packages

The campaign URL is `/ng`, which opens `/hire/video-packages-ng`. The international offers keep their existing USD route. No ads are started by this integration.

- Vercel Preview requires the configured server-only `PAYSTACK_TEST_API_KEY` and uses Paystack test mode. The exact deployment URL receives callbacks. Existing signed test references stay valid.
- On Vercel Production, live checkout requires the server-only `PAYSTACK_LIVE_API_KEY` and runs on `www.qingthecreator.xyz` only. One payment buys the selected fixed package; this is not a subscription.
- Paystack stores the payment and SKU/quantity details. The site checks the signed order reference, paid amount and package, currency, provider environment and successful status before showing payment details or WhatsApp. The browser does not contain the secret. There is no database, automated message, or automated fulfillment for these packages.
- Operations: obtain the customer's reference from their WhatsApp message, look up that exact transaction in the **live** Paystack dashboard, and match success, amount and package before scheduling work. Mark it fulfilled in your order log using the reference, so repeat messages do not duplicate service. Screenshots and WhatsApp messages by themselves do not establish payment. If a payment is confirmed but the customer misses the callback, the live Paystack dashboard still retains the transaction for manual reconciliation.

Paystack can add a separately disclosed processing fee at checkout. Confirmation accepts either the exact package price or a provider-verified amount whose requested amount is exactly the package price and whose difference exactly equals the Paystack fee. The customer receipt separates package price and total paid. No merchant-level fee setting changes are needed.

## Qutline editor

`/edit` replaces the public workflow storefront (`/workflow` redirects). Legacy workflow order verification, fulfillment and checkout integrations remain intact. The editorial presets are browser implementations, not customer access to Qing's private workflow files. Style preview, subtitle editing and the session's artwork tray are local. Auto-captioning downloads a speech model and processes audio locally. Customer footage goes to the private worker only once Paystack verifies a paid order. Use an SRT/VTT if the speech model cannot load.

Optional illustration generation is off unless both `QUTLINE_OPENAI_API_KEY` and `QUTLINE_ART_INVITE` (a private invite at least 24 characters long) are set server-side, with the existing `DATABASE_URL` and the `migrations/qutline-artwork.sql` migration applied. Confirm provider spend before enabling. The endpoint sends only the user's illustration brief and style guidance to the image provider, caps the beta at four attempts per UTC day, and doesn't retain footage or generated image files. Returned images are visible and downloadable only in the current browser session; save them before closing the tab.

### Pay-per-video and private delivery

Production price is **₦30,000 per video** (3,000,000 kobo). Preview uses a configured test price and the test Paystack key. A single paid order authorizes only the original clip fingerprint and one finished export. The customer can retry a failed render without paying again, or re-download the same deliverables for 24 hours. There are no user profiles; a private email link retrieves the video and any artwork from the paid edit. Do not add PII or order capabilities to analytics.

Deployment is intentionally disabled by default:
1. Apply `migrations/qutline-paid-edits.sql` in separately scoped test and production databases. Provide the render worker a limited database role restricted to the new table, not the portfolio's existing admin credential.
2. Deploy `server/qutline/Dockerfile` with root context on a sandbox-capable worker. Give it writable private storage (`QUTLINE_JOB_DIR`) and an exact comma-separated `QUTLINE_ALLOWED_ORIGINS` list. Configure `QUTLINE_WORKER_MODE=test` in staging; live uses `live` and requires `QUTLINE_DELIVERY_SECRET` plus a dedicated `QUTLINE_RESEND_KEY`. Use a verified sender with click tracking disabled for private links. Test worker runtime, memory and storage before committing to a hosting plan. The worker defaults to Chromium's sandbox enabled.
3. Configure Vercel `QUTLINE_RENDER_ORIGIN` with the matching environment's HTTPS worker origin; set `QUTLINE_TEST_PRICE_MINOR` only in Preview. Test the full paid order in Paystack test mode. Only set `QUTLINE_LIVE_CHECKOUT=1` in production once staging passes and operator approves hosting. No paid services or payment keys are newly provisioned by this change.

### Sample-first storefront

Standard ₦30,000 orders bind one of the actual sample looks to the order server-side. Changing fonts/colours, requesting bespoke illustrations, or moving text outside the sample treatment is a separate quote, never a free checkout override. The renderer uses that look's type roles, entrances and asset lanes on the customer's material rather than copying a previous client's footage, logos, or product screenshots.

Preview reel links belong in `QUTLINE_PREVIEW_REELS` scoped to the protected `qutline-edit-studio` branch and returned only there; do not include these private links in source or alter their Drive permissions. `QUTLINE_PUBLIC_REELS` is a separate allowlist of cleared public video URLs. Live orders cannot start without a watchable selected public sample. Previewed reference edits are real creative examples, not a claim that the current automated renderer can reproduce every bespoke visual or sound design detail.
