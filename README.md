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

`/edit` replaces the public workflow storefront (`/workflow` redirects). Legacy workflow order verification, fulfillment and checkout integrations remain intact. The editorial presets are browser implementations, not customer access to Qing's private workflow files. Footage, subtitle editing, the session's artwork tray and video rendering are local. Auto-captioning downloads a speech model and processes the audio locally. Use an SRT/VTT if the speech model cannot load.

Optional illustration generation is off unless both `QUTLINE_OPENAI_API_KEY` and `QUTLINE_ART_INVITE` (a private invite at least 24 characters long) are set server-side, with the existing `DATABASE_URL` and the `migrations/qutline-artwork.sql` migration applied. Confirm provider spend before enabling. The endpoint sends only the user's illustration brief and style guidance to the image provider, caps the beta at four attempts per UTC day, and doesn't retain footage or generated image files. Returned images are visible and downloadable only in the current browser session; save them before closing the tab.
