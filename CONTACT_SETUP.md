---
doc_type: architecture
title: SHORESH Direct Contact Setup
description: Fail-closed Cloudflare Pages contact API using Turnstile and Resend, with owner setup, acceptance semantics, privacy limits, and mock verification.
tags:
  - contact
  - email
  - cloudflare
  - turnstile
  - resend
---

# Direct Contact Setup

The [Pages Function](functions/api/contact.js) serves `/api/contact`. It imports the existing [contact model](contact-model.js), [public store configuration](config.js), and [localized subjects](translations.js). The recipient is exclusively `storeConfig.contactEmail`, currently the owner-approved public address `shoreshconnections@gmail.com`. Client recipient, sender, subject, HTML, and other extra fields are ignored. Without the separate workflow flag it remains email-only. Enabled [private joining management](ADMIN_WORKFLOW.md) records verified producer requests; customer inquiries are never stored there. No waitlist, subscription, marketing, or automatic confirmation email is included.

The main contact dialog uses the capability GET, creates a Turnstile widget with action `contact`, obtains a fresh token for each submission/retry, and sends the JSON contract below. An unconfigured service offers an email-draft fallback instead of pretending to send. Accepted means accepted for sending, never guaranteed inbox delivery.

## Owner Setup

### Review Before Main

Branch preview builds include `/contact-review/`, a bilingual review page using the same customer/producer dialogs as the storefront. It checks the real capability GET and distinguishes configuration readiness from verified inbox delivery. The page sends nothing automatically; selecting **Send message** on a configured form sends a real email. Presentation builds, including main, omit the owner studio and are noindex. Main does not include the dedicated review page.

For the `review-direct-email` branch, review at `https://review-direct-email.shoresh-israel.pages.dev/contact-review/`. Before live preview testing, configure the private **Preview** bindings below, allow this exact hostname in Turnstile, and set `CONTACT_PUBLIC_ORIGIN` to `https://review-direct-email.shoresh-israel.pages.dev`. Keep Production unchanged until review approval. Do not copy production credentials into previews by default or share credentials in messages.

Until configured, review validation and the email-app fallback only; do not claim that website email delivery is operational. Complete one owner-authorized sending test, check provider acceptance/delivery, and confirm inbox or spam receipt before approval. Mock browser/provider tests do not establish real delivery.

For a local source preview, run `CF_PAGES_BRANCH=review-direct-email npm run dev` and open `http://localhost:5173/contact-review/`. The static source server disables the email API. For Pages runtime checks, build with the same branch variable and run `npx wrangler pages dev dist`; do not supply real sending credentials without approval.

The owner-authorized preview acceptance test passed on 2026-12-24: a real store/producer inquiry passed Turnstile, returned HTTP 202 with `accepted: true`, and the owner confirmed receipt in the Inbox at `shoreshconnections@gmail.com`. The preview uses the owner-only Resend test sender and the `fetch_redirect_error` compatibility flag. Production was unchanged during that test; this does not establish production acceptance or commercial fulfillment. Rotate the chat-shared provider key before broader use.

### Approved Main Deployment

The owner approved promoting the full fictional storefront and example checkout, together with direct joining-request emails, to `https://shoresh-israel.pages.dev/`. Configure Production independently with this exact origin, a production Turnstile widget restricted to `shoresh-israel.pages.dev`, private sending bindings and the `fetch_redirect_error` flag. Preview retains its existing origin and widget. The storefront remains a concept demo: no orders, payments, stock reservations or delivery bookings are created. The Resend onboarding sender supports owner-only testing; a verified business sender and key rotation remain required before broader use.

Production acceptance passed on 2026-12-24: the main-site joining-request test passed its separate Turnstile widget and returned HTTP 202. The owner confirmed that the email arrived in the project Inbox as a new conversation with a distinct store-name/reference subject. The full demo remains noindex and omits the owner studio and dedicated review page. Preview settings remain separate and unchanged.

### Service Configuration

Provider calls deliberately use `redirect: "error"` to prevent credentials from following redirects. For a Workers compatibility date before `2026-12-22`, enable the `fetch_redirect_error` compatibility flag in the approved environment; otherwise provider requests fail before reaching Turnstile or Resend. Configure Preview first, and apply the same requirement to Production only after approval. A fresh deployment is required after changing compatibility settings.

1. Create a Resend account and a send-capable API key. Prefer a key restricted to the verified sender domain. Verify a business sender/domain in Resend and use a bare address from it in `CONTACT_FROM_EMAIL`.
2. For initial owner-only testing, `onboarding@resend.dev` is allowed **only if the Resend account is registered with `shoreshconnections@gmail.com`**, because the fixed recipient must be the account's registered owner. If that is not the account address, a verified business sender is required. The API validates syntax, not domain ownership or this provider restriction; Resend must accept the sender/recipient. Never change the recipient based on visitor input.
3. Create a Cloudflare Turnstile widget allowing `shoresh-israel.pages.dev`. Add an exact approved preview alias only when the owner approves preview email testing. The frontend sets widget action `contact` automatically. Do not allow arbitrary preview hosts or use production secrets on previews by default.
4. In Cloudflare Pages project settings, configure the five bindings below independently for **Production** and **Preview**. Store provider credentials server-side, not in `config.js`, browser code, committed files, or chat. Only the Turnstile site key is returned publicly by the capability endpoint.
5. Keep `CONTACT_ENABLED` unset or `false` until sender, widget, privacy notice, UI error handling, and owner approval are ready. Set it to the exact string `true` and create a fresh deployment after changing bindings. A prior deployment does not activate merely because settings changed.
6. After activation, the owner must explicitly authorize a real test using a fresh production token. Check HTTP 202 and the Resend dashboard's acceptance/delivery status, then have the owner confirm inbox or spam receipt. This implementation and its mock tests do not perform that test, deploy, create resources, or send email.

| Binding | Value / validation |
| --- | --- |
| `CONTACT_ENABLED` | Exact string `true` to enable; anything else disables. |
| `RESEND_API_KEY` | Resend key beginning `re_`, followed by 16-128 ASCII letters, digits, `_`, or `-`. Private. |
| `CONTACT_FROM_EMAIL` | Bare address accepted by the shared `emailLink` validator, at most 254 characters. No display name, whitespace, or header controls. Private server binding. Sender is `SHORESH <address>`. |
| `CONTACT_TURNSTILE_SITE_KEY` | Widget site key, 20-128 ASCII letters, digits, `_`, or `-`. Public only when enabled. |
| `CONTACT_TURNSTILE_SECRET_KEY` | Matching widget secret, 20-128 ASCII letters, digits, `_`, or `-`. Private. |
| `CONTACT_PUBLIC_ORIGIN` (optional) | Exact canonical HTTPS origin, with no trailing slash, credentials, path, query, or fragment. Defaults to `storeConfig.publicOrigin`, currently `https://shoresh-israel.pages.dev`. A malformed explicit value disables instead of falling back. |

The five required names above are server environment/secret bindings; the enable flag and site key are not confidential credentials. Configuration syntax alone cannot verify that provider keys are valid or paired: actual verification and sending enforce that. No provider credentials or configuration addresses are exposed in API diagnostics.

Preview bindings are separate from Production. Leave Preview disabled unless approved. An approved Preview needs its own sender/key configuration and widget allowance, plus `CONTACT_PUBLIC_ORIGIN` set to the exact preview alias. Merely copying Production bindings to a random preview URL will not work: the request URL origin must match the configured origin. Do not use wildcard preview origins. A local static server alone does not execute Pages Functions; use a Pages Functions-compatible runtime for integration, without real credentials unless the owner explicitly approves sending.

For an approved preview investigation only, `CONTACT_DEBUG=true` emits sanitized `contact_verification` console events and an `X-Contact-Verification` header on verification failures: provider status, success, action/hostname match booleans, standard error codes, or a generic transport failure. It exposes no keys, tokens, IPs or contact fields, changes no API JSON payloads, and does not activate on the canonical `storeConfig.publicOrigin`. Remove this optional binding after investigation.

## API Contract

All responses are JSON with `Cache-Control: no-store`. There are no CORS grants. GET is public and has no token requirement; its request URL must be on the configured origin. If `Origin` or `Sec-Fetch-Site` is present on GET it must also be compatible with same-origin access.

| Request | Response |
| --- | --- |
| `GET /api/contact`, disabled, invalid bindings, or wrong hostname/origin | HTTP 200, exactly `{"enabled":false}`. No diagnostic values. |
| `GET /api/contact`, fully configured on the allowed origin | HTTP 200, exactly `{"enabled":true,"turnstileSiteKey":"public-widget-site-key"}`. |
| Valid `POST /api/contact`, Turnstile verified and Resend 2xx with UUID delivery ID | HTTP 202, exactly `{"ok":true,"accepted":true}`. No delivery ID or provider response is exposed. |

POST requires `Origin` equal to the configured exact origin. If present, `Sec-Fetch-Site` must be `same-origin` (not `same-site`, `none`, or `cross-site`). Content type must be `application/json`, optionally with UTF-8 charset; compressed request bodies are not accepted. Both declared and actual streamed body sizes are bounded to **16 KiB**, measured in bytes, not characters.

```json
{
  "audience": "customer",
  "name": "Example Visitor",
  "email": "visitor@example.invalid",
  "message": "A question about delivery.",
  "language": "en",
  "website": "",
  "turnstileToken": "fresh-token-from-widget"
}
```

Use `audience: "producer"` for structured joining requests. Required fields are business name (120 characters), location (120), product-category IDs (`productTypes`, at least one), contact person's name (80), reply email (254) and business description in `message` (2000). `phone` is optional (32 characters, 7-15 digits with ordinary phone formatting). Product choices are the eight featured market categories plus `other`; unknown or duplicate IDs are rejected, and choices are normalized to canonical category order for stable retries. Language must be `he` or `en`. Required fields cannot be blank; fields are trimmed and message CRLF is normalized to LF. Header/control characters are rejected; message permits tab and line breaks. Customer requests retain the original name/email/message contract and do not forward producer-only details. `website` must be exactly the empty string. Token must be a nonblank string of at most 2048 characters with no whitespace/control characters. Turnstile enforces freshness/single use; never reuse a token after any submission attempt.

The owner approved the structured joining form, inline opening and compact pilot section for main on 2026-12-24. The form, validator, structured email formatter and generated pages are integrated at `https://shoresh-israel.pages.dev/#grow-with-us`. Existing keys, origins and contact bindings are unchanged. The same shared formatter includes business name, location, selected product labels, contact person, reply email, optional phone and description in website emails and joining drafts. The notice explicitly says this is a discussion request, not automatic approval, account creation, an order or a payment. No additional real test email is required for UI/mock promotion validation.

Joining actions expand a native details panel at their existing page location. One shared form panel moves into the selected location, so validation, draft generation and website sending use the same controls without duplicate IDs or a joining modal. Customer inquiries retain the modal dialog. Closing an inline request invalidates its security session while retaining draft fields for reopening. The pilot copy assigns delivery and collection, cold-chain handling and customer service to the SHORESH owner; operating services remain inactive in the demo and remaining details need agreement.

Server verification calls Turnstile with the secret and token, and requires provider success `true`, action exactly `contact`, and hostname exactly equal to the configured origin's hostname. Failed verification never calls Resend. Resend receives only the fixed sender and recipient, visitor email as `reply_to`, a server-generated localized subject, and a **plain-text** body. Joining bodies include all validated business details; customer bodies remain unchanged. There is no HTML body, so submitted markup remains text. No visitor-supplied subject, recipient, sender, BCC, or marketing opt-in is forwarded.

Direct store/producer joining requests use `Request to join SHORESH | <store name> | #<reference>` or `בקשת הצטרפות לשורש | <שם החנות> | #<reference>`. Business name is required. The reference is a 20-character hexadecimal suffix of the delivery identity, distinguishing different owners or messages even if store names match. Identical normalized same-day retries retain the same subject and provider payload. Joining drafts include the business name in their subject and the same structured details, but are sent by the visitor's own email app and do not create a server reference. Customer subjects and drafts remain unchanged. Distinct subjects help mail clients separate unrelated requests; the mailbox ultimately controls conversation grouping.

## Errors And Retries

Errors have only `{"ok":false,"error":"code"}`. No raw provider body, stack, field contents, email addresses, or secret values are returned.

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `capture_unavailable` | 503 | Disabled/malformed configuration, request URL on an unconfigured origin, or inability to prepare internal anti-abuse/idempotency hashes. No email sent. |
| `invalid_contact` | 400 | Malformed JSON/UTF-8, missing or invalid fields/token, unsupported language, blank fields, controls, or model limit exceeded. |
| `invalid_contact` | 403 | Missing or mismatched POST `Origin`, or disallowed `Sec-Fetch-Site`. |
| `invalid_contact` | 405 | Method other than GET/POST; `Allow: GET, POST`. |
| `invalid_contact` | 413 | Declared or streamed body exceeds 16 KiB, or malformed Content-Length. |
| `invalid_contact` | 415 | Missing/unsupported content type or request content encoding. |
| `verification_failed` | 403 | Nonempty honeypot, failed/unavailable/timed-out Turnstile, malformed verification result, wrong action, or wrong hostname. |
| `rate_limited` | 429 | Isolate-local IP limit or map capacity reached; `Retry-After` provides remaining window seconds. |
| `delivery_failed` | 502 | Resend explicitly rejected the HTTP request. No acceptance may be claimed. |
| `delivery_unknown` | 504 | Resend timeout, transport/body-read failure, or a successful HTTP response without valid acceptance evidence. The provider might already have accepted the message; do not claim sent or definitely unsent. |

Turnstile calls time out after 5 seconds; Resend calls and response reading time out after 8 seconds, using abort signals and no automatic application retries. Provider redirects are rejected. Retry only through a new explicit submission with a fresh token. The Resend `Idempotency-Key` is SHA-256 of the normalized contact object, selected language, and current UTC date, with a `contact/` prefix for customer inquiries or `contact-join/` for the new joining-email payload. The separate joining namespace avoids reusing retained keys for the previous fixed-subject payload. Token and IP are excluded. Equivalent normalized retries on the same UTC day share a key; a changed message/language or UTC date gets a new key. Resend's idempotency retention applies (currently 24 hours); this is not permanent deduplication and a retry across UTC midnight can send again. Do not promise exactly-once delivery. Default email-only behavior stores no delivery record. Enabled private joining management stores request and notification metadata as described in [ADMIN_WORKFLOW.md](ADMIN_WORKFLOW.md).

## Abuse And Privacy

Turnstile is the primary anti-abuse check. The best-effort in-memory limiter allows **5 POST attempts per 10-minute window per Cloudflare client IP per isolate**, before body parsing/verification. It stores only salted SHA-256 IP keys, counts, and expiration timestamps, not raw IP addresses or messages. Entries expire and are pruned on later attempts. The map never exceeds **1000 keys**; new keys are refused at capacity until entries expire. Missing/malformed `CF-Connecting-IP` bypasses this secondary limiter; Cloudflare supplies that trusted header in the deployed runtime. GET is not counted.

This is **not global enforcement**. Isolate restarts reset limits, different isolates have different maps, shared IPs share a window, and distributed clients can exceed the local cap. Add owner-approved Cloudflare edge rate limiting/WAF protections for stronger enforcement; no global limit, durable rate storage, or guaranteed spam prevention is claimed.

The application does not log PII. Default email-only behavior does not persist messages, IPs, email addresses or delivery records. When enabled, private joining management stores verified producer details, notification status and owner handling history in D1; it stores no raw IP, CAPTCHA token or GitHub token, and no customer inquiries. Submitted data necessarily goes to Resend and the owner's mailbox; Turnstile processes verification data and the widget processes visitor/browser data. Provider/platform logs and retention still exist. The owner approved private handling with the public privacy notice and manual deletion controls. Use the approved public contact from `storeConfig.contactEmail` for privacy requests. Do not submit unnecessary sensitive personal information.

## Mock Verification

Run `node --test tests/contact-api.test.mjs` for the backend mock suite or `npm test` for the repository suite. Tests use Node's built-in runner and mocked fetch only, including fake provider acceptance, failure, and aborts; no actual emails, tokens, databases, cloud resources, screenshots, deployment, or inbox inference are involved.
