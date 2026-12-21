---
doc_type: architecture
title: SHORESH Waitlist Review
description: Before and after comparison of the email-first customer interest and producer pilot review, including preview limits and production setup.
tags:
  - review
  - waitlist
  - email
  - attribution
  - producer-pilot
---

# Waitlist Review

This review is based on main commit `0405549` and lives on `review-waitlist`. It must not be merged until the design and behavior are approved. The current public site remains at https://shoresh-israel.pages.dev/.

## Before and After

| Area | Current main | Review version |
| --- | --- | --- |
| Friday Box | Explore a sample product; no demand capture | Primary availability-interest action with the Friday Box preselected; contents remain available separately |
| General interest | No customer capture path | Bilingual email and delivery-area form; optional preferred box |
| Cart | Disabled checkout and payment-brand buttons | Availability-interest action carrying the preferred box and selected city; no payment-brand placeholders |
| Producers | Product-presentation button | Separate producer-pilot inquiry with business name, location and optional description |
| Attribution | None | Selected box plus allowlisted campaign parameters; no personal details in browser attribution storage |
| Consent | No waitlist consent flow | Unchecked explicit purpose-specific consent and privacy explanation |
| Persistence | No private capture service | Prepared private Cloudflare D1 API, durable deduplication and pending/confirmed/unsubscribed states |
| Email | No integration | Resend confirmation integration and explicit email double opt-in; requires private setup |
| Review safety | Normal presentation site | Visible review banner, noindex pages and explicit disconnected-service/sample states |

## Review Instructions

Open the review homepage, try the Friday Box interest action and the producer-pilot action, and switch Hebrew/English. Customer fields are email and area, with an optional box selection; the producer form additionally requires a business name. Consent is never prechecked.

The shared preview intentionally has no private database, anti-abuse keys or sending credentials. Its submit button is disabled. The sample-confirmation button demonstrates the next step and explicitly says that nothing was saved or emailed. Use fictional details only. Do not interpret a sample confirmation as a joined waitlist.

Local UI review: run `npm run build` and `node scripts/serve.mjs --port 5174`. The static server truthfully reports capture as disabled. It does not execute Pages Functions.

Backend tests use fictional inputs, mocked provider requests and a private in-memory SQLite adapter. Browser integration checks mock the status, challenge and submission endpoints; they never send email. These are not a substitute for a configured Cloudflare/Resend acceptance test.

## Attribution

Example campaign URL: `/?box=friday-box&utm_source=instagram&utm_medium=social&utm_campaign=friday_launch`.

Only `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_term` are retained. A new explicit campaign replaces previous campaign fields; internal navigation carries them through session storage. Contact details, consent and form values are not persisted by the frontend. The private API records the first accepted interest and its attribution, preserving it on retries.

This supports counts by box, delivery area and source once private capture is configured. It does not implement analytics pageviews, conversion-rate reporting, a public dashboard or an export endpoint.

## Production Activation

See [WAITLIST_SETUP.md](WAITLIST_SETUP.md) for exact bindings, secrets, sender verification, migration, confirmation, unsubscribe and retention procedures. Keep preview and production databases/credentials separate.

Before activation, provide a verified email sender, real business/privacy contact, approved consent text and retention ownership. Configure and test D1, Turnstile and Resend on the exact intended origin. Set `CAPTURE_ENABLED=true` only after an end-to-end acceptance check; the absence of configuration disables capture. Remove the review banner by setting `storeConfig.interest.reviewMode=false` only after approval.

## Not Included

SMS and automated WhatsApp messages, scheduled/bulk launch notifications, producer follow-up automation, analytics dashboards and automated data retention are not implemented. Neither is checkout, payment, stock reservation or delivery fulfillment.

Storage temperatures, allergen/kosher badges and exact box weights/counts remain unchanged because verified supplier information is not available. No unverified cold-chain, certification, supplier or value claim has been added. Existing pricing and product examples remain illustrative.
