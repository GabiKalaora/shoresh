---
doc_type: runbook
title: SHORESH Waitlist Backend Setup
description: Private Cloudflare Pages D1 waitlist and producer inquiry setup, double opt-in API contracts, review isolation, and data retention procedures.
tags:
  - cloudflare-pages
  - d1
  - waitlist
  - resend
  - double-opt-in
---

# SHORESH Waitlist Backend Setup

## Scope and Review Isolation

This backend captures email-first customer interest and producer inquiries. It does not place orders, collect payment, send SMS, or send scheduled/bulk availability notifications. Only explicit email confirmation activates an interest. All database access is private through Pages Functions; there is no public lead, count, export, or administration endpoint.

The integrated review branch is `review-waitlist`; backend development was isolated on `review-waitlist-api`. The static build includes `waitlist-model.js`, and Pages Functions are attached from the repository root. Share the Cloudflare **review branch** deployment before any merge. Main and production remain unchanged.

Preview capture defaults to disabled: absent `CAPTURE_ENABLED`, `false`, or any value other than the literal string `true` disables capture. A disabled preview can still show the interest UI but must truthfully explain that it cannot save or send requests. Do not bind a production database or production email credentials to a review deployment. Preview deployments must never inherit production capture settings implicitly.

## Exact Bindings and Secrets

Configure Preview and Production independently in the Cloudflare Pages project settings. The deployment operator must provision separate databases and apply `migrations/0001_waitlist.sql` before enabling capture. No credentials belong in `config.js`, the browser, source control, static build files, or public configuration.

| Name | Type | Preview | Production |
| --- | --- | --- | --- |
| `WAITLIST_DB` | Private D1 binding | Separate review database, only when review capture is intentionally tested | Production waitlist database |
| `CAPTURE_ENABLED` | Server environment variable | `false` by default; explicitly `true` only for approved isolated capture testing | Explicitly `true` only after setup and end-to-end acceptance |
| `WAITLIST_PUBLIC_ORIGIN` | Server environment variable | Exact HTTPS origin of the shareable review branch alias | Exact HTTPS public storefront origin |
| `TURNSTILE_SITE_KEY` | Server environment variable, intentionally public through status API | Review widget key for the review hostname | Production widget key |
| `TURNSTILE_SECRET_KEY` | Server secret | Review widget verification secret | Production widget verification secret |
| `WAITLIST_RATE_LIMIT_SECRET` | Server secret | Independent randomly generated secret, at least 32 characters | Independent randomly generated secret, at least 32 characters |
| `RESEND_API_KEY` | Server secret | Separate restricted sending key for review tests | Restricted production sending key |
| `WAITLIST_FROM_EMAIL` | Server environment variable | Bare sender email on a Resend-verified domain | Bare sender email on a Resend-verified domain |

`WAITLIST_PUBLIC_ORIGIN` must be an origin only, without credentials, paths, query, or fragment. HTTPS is required except `http://localhost` and `http://127.0.0.1` for local development. A deployment hash URL different from the configured branch alias reports disabled and refuses capture; use the configured alias when sharing. All POSTs require matching request and `Origin` origins; when supplied, `Sec-Fetch-Site` must be `same-origin`.

The sender domain must be verified in Resend, with its required DNS records and sending permissions. The backend cannot verify provider account/domain setup in advance: correctly shaped configuration enables status, but a provider rejection produces honest `confirmationSent: false`, not a claimed delivery. Provider acceptance means accepted for sending, not guaranteed inbox delivery.

The browser must obtain the public site key from `GET /api/waitlist`, create the Turnstile widget with **`action: 'waitlist'`**, and submit a fresh token for each attempt. Server verification requires `success: true`, the exact configured origin hostname, and action `waitlist`. Reusing a challenge token is not a supported retry. The hidden honeypot `website` must be empty. Missing anti-abuse configuration fails closed; there is no development bypass.

## Local Tests and Operator Setup

Tests require Node 22.13 or newer for built-in `node:sqlite` (tested with Node 25). They use Node's test runner, mocked fetch, and a D1-shaped mock backed by in-memory SQLite executing the real schema and bound SQL. They never call Cloudflare or send email and use only fictional addresses.

```sh
node --test tests/waitlist.test.mjs
npm test
sqlite3 :memory: '.read migrations/0001_waitlist.sql' 'PRAGMA foreign_key_check;' 'PRAGMA integrity_check;'
```

After review approval, the deployment operator can apply the schema to an already provisioned database using Wrangler or the D1 console. These commands are instructions only, not actions performed by this change:

```sh
npx wrangler d1 migrations apply <review-database-name> --remote
npx wrangler d1 migrations apply <production-database-name> --remote
```

For local Pages integration, use an isolated local D1 database, local-only server bindings/secrets, a locally valid Turnstile setup, and `wrangler pages dev dist`; apply migrations locally first. The repository's static development server alone cannot execute Pages Functions. Do not put secrets in the public frontend config. The separate UI/config workstream owns Wrangler/build configuration and deployments. A configured local origin must include the actual port.

## Shared Model

`waitlist-model.js` exports browser-safe functions without Node-specific APIs:

- `WAITLIST_PRIVACY_VERSION`: `2026-12-21`.
- `normalizeAttribution(input = {})`: object or `URLSearchParams` to a new object with only `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, and `utm_term`. String values are trimmed, control characters removed, and bounded to 120 characters each; empty/nonstring values and unrelated keys are discarded. Do not pass addresses, phone numbers, or other personal data as UTMs.
- `normalizeInterest(input)`: validates and returns only normalized business fields and allowlisted attribution, without honeypot or challenge tokens. Throws `Error('invalid_input')` or `Error('consent_required')`. Allowed box IDs come exclusively from currently published `group: 'boxes'` products in `catalog-data.js`, not browser-provided catalogs.

Email is trimmed/lowercased, ASCII address syntax is checked, the local part is bounded to 64 characters, and the full input to 254. Area is required for both kinds and bounded to 120 characters. Producers require business name (120), accept optional multiline note (1000), and must use `boxId: 'any'`. Customers require only email and area plus explicit consent/language; omitted box defaults to `any`. Customer business name/note are discarded. Language must be `he` or `en`. Consent must be boolean `true` with exactly the current privacy version. The UI should preselect the published box when opened from a box card.

## Public API

| Method and Route | Contract |
| --- | --- |
| `GET /api/waitlist` | `{enabled: false}` when disabled, missing/invalid bindings/configuration, wrong request origin, or inaccessible/unmigrated lead table. Otherwise `{enabled: true, turnstileSiteKey}`. No leads, counts, sender details, or secrets. No mutation. |
| `POST /api/waitlist` | Same-origin `application/json`, maximum 8192 UTF-8 bytes, JSON object as below. Save pending and request a confirmation email. Success HTTP 202: `{ok: true, confirmationSent: true}`. Saved but email failed HTTP 202: `{ok: true, confirmationSent: false, error: 'email_unavailable'}`. UI must show a delivery-delay message and permit a later retry with a fresh challenge. |
| `GET /api/waitlist/confirm` | Self-contained accessible bilingual confirmation form; no database reads/writes. Email token comes from URL fragment `#<token>` and is removed from the address bar by the page script. No auto-submission. |
| `POST /api/waitlist/confirm` | Same-origin `application/x-www-form-urlencoded` with one `token` field, maximum 1024 bytes. Valid unexpired confirmation token activates that interest and consumes every outstanding confirmation token for it, transactionally. HTTP 200 bilingual HTML; errors are JSON. Full capture configuration is required. |
| `GET /api/waitlist/unsubscribe` | Same nonmutating form behavior, for opt-out. |
| `POST /api/waitlist/unsubscribe` | Same origin/form limits. Valid unsubscribe token sets this interest to unsubscribed, invalidates all outstanding confirmation tokens, and is idempotent while token remains valid. HTTP 200 bilingual HTML; errors are JSON. Works even when capture, Turnstile, or email settings are disabled/missing; private D1 and configured origin are still required. |

```json
{
  "kind": "customer",
  "email": "reader@example.invalid",
  "area": "Test area",
  "boxId": "friday-box",
  "consent": true,
  "privacyVersion": "2026-12-21",
  "language": "en",
  "attribution": { "utm_source": "share", "utm_campaign": "review" },
  "website": "",
  "turnstileToken": "fresh-widget-token"
}
```

For producer inquiries use `kind: 'producer'`, `boxId: 'any'`, required `businessName`, and optional `note`. No phone number is captured. Unknown JSON fields are not stored.

| Error | HTTP Status | Meaning |
| --- | --- | --- |
| `capture_unavailable` | 503 | Explicit capture enablement or required configuration/binding is absent or invalid |
| `invalid_input` | 400, 403, 405, 413, 415 | Invalid fields/JSON/token format, origin, method, body size, or content type |
| `consent_required` | 400 | Missing explicit consent or wrong privacy version |
| `verification_failed` | 400 | Honeypot/challenge/IP verification failure or invalid/expired action token |
| `rate_limited` | 429 | Hourly cap reached; includes `Retry-After` seconds until next UTC hour |
| `storage_unavailable` | 503 | D1 read/write failure; no provider call after failed storage |
| `email_unavailable` | 202 with `ok: true` | Pending row genuinely saved, but provider acceptance could not be verified |

Error responses otherwise use `{ok: false, error}`. No response reveals whether an email already exists or the current subscription state. Unsupported methods return `Allow: GET, POST`. API responses are `no-store`, `no-referrer`, `nosniff`, and `noindex`; action forms use `strict-origin` so native POSTs retain their origin without disclosing paths or tokens. Forms also have restrictive CSP and cannot be framed. Only explicit POST changes confirmation/subscription state, including for email scanners. Action forms provide manual code entry if JavaScript is unavailable.

## Data, Deduplication, and Abuse Limits

`waitlist_interests` privately stores kind, normalized email, area, box, business name/note, language, five allowlisted UTMs, consent timestamp/version, creation time, and pending/confirmed/unsubscribed state with state timestamps. A durable unique constraint on `(kind, email, box_id)` deduplicates identical interests. Different boxes/kinds are distinct interests, but email rate limits span them. The first accepted details/attribution/consent record is retained on retries; arbitrary unverified retries cannot overwrite an existing lead. Confirmation emails describe those retained details. There is no public update/delete interface.

Every accepted attempt creates independent cryptographically random 256-bit confirmation and unsubscribe tokens; only SHA-256 hashes are stored. Confirmation expires after 24 hours; unsubscribe tokens expire after 180 days. Tokens are carried only in email URL fragments, not HTTP URL queries, preventing normal request-URL access logs from receiving them. Do not enable body logging or provider request logging. Application code never logs inputs, IPs, addresses, tokens, provider errors, or SQL diagnostics. Platform/provider logging and provider-side retention must be configured separately by the operator.

Pending saves remain pending if sending fails. Retrying generates fresh tokens and sends again within abuse caps; failure is not a permanent deduplication failure. Provider timeout is ambiguous: it may have accepted the email, so old tokens remain valid until expiry/confirmation/opt-out rather than invalidating a possibly delivered message. A confirmed interest is not downgraded by another submission. An unsubscribed interest stays unsubscribed until a fresh explicit confirmation POST. Opt-out applies to the selected interest, not every box/kind for the address.

Fixed D1-enforced hourly caps are 10 submission attempts per trusted `CF-Connecting-IP`, 3 verified attempts per normalized email across all kinds/boxes, and 100 verified attempts globally. Counters use atomic upserts and hourly windows. IP/email keys are HMAC-SHA-256 with the server secret and hour, never raw IP/email. Expired counters are pruned during requests. Verification is called only after the IP cap passes; email/global caps apply after verified challenges. These limits are deliberately conservative for review/initial launch, not a complete defense against distributed abuse. Configure additional Cloudflare traffic protections and revisit quotas before a larger launch. Confirmation/unsubscribe use unguessable proof tokens and same-origin POST, not a second Turnstile challenge or IP cap.

## Retention and Deletion

Before enabling production capture, assign an owner and implement a private scheduled or operational retention job. No cron or cleanup service is included here. Recommended initial policy: delete unconfirmed interests after 7 days, confirmed interests after 180 days since confirmation, unsubscribed interests after 30 days since opt-out, expired tokens promptly, and expired rate counters within 48 hours even if the site is idle. Confirm these durations with the business/privacy owner before launch. Expired tokens cannot be used even if cleanup has not run.

The following SQLite/D1 statements illustrate the private cleanup job; `unixepoch()` is UTC seconds. Foreign-key cascade removes all tokens when a lead is deleted.

```sql
DELETE FROM waitlist_tokens WHERE expires_at <= unixepoch();
DELETE FROM waitlist_rate_limits WHERE expires_at <= unixepoch();
DELETE FROM waitlist_interests
WHERE (state = 'pending' AND created_at < unixepoch() - 7 * 86400)
   OR (state = 'confirmed' AND confirmed_at < unixepoch() - 180 * 86400)
   OR (state = 'unsubscribed' AND unsubscribed_at < unixepoch() - 30 * 86400);
```

For a verified person's deletion request, the authorized operator must delete all matching normalized email interests through private, **parameterized** D1 access: `DELETE FROM waitlist_interests WHERE email = ?`. Also address D1 backups/log retention and Resend delivery records under the agreed provider policy. Never paste real addresses/tokens into source, tickets, shell history, or public endpoints. An expired unsubscribe link requires private operator assistance; publish a real privacy/contact channel in the UI before launch.

Any future availability/producer follow-up sender must select only currently confirmed interests, check opt-out at sending time, include a fresh valid unsubscribe link, honor the exact requested purpose, and implement delivery/retry auditing without PII logs. SMS, scheduled bulk notifications, campaigns, administrative dashboards, and automated retention require further work and are not implemented.
