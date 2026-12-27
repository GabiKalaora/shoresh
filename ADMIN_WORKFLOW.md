---
doc_type: architecture
title: Private Joining Request Workspace
description: Owner-only joining-request workflow using private D1 records, server-verified GitHub access and explicit catalog publication.
tags:
  - admin
  - joining
  - privacy
  - cloudflare
  - operations
---

# Private Joining Workspace

The owner approved this workflow for main. The public storefront remains the approved fictional demo, with orders and payments inactive. Existing email keys, origins and Turnstile settings are unchanged. Management is available at https://shoresh-israel.pages.dev/manage/ when the production bindings below are enabled.

## Scope

- New request -> introduction -> pilot fit -> approved business -> products to publish.
- Human-driven transitions, private notes, versioned updates, history, filtering and pagination.
- Declined and withdrawn requests can reopen as new requests.
- Approved businesses can associate existing public catalog product IDs for planning. This does not claim ownership of fictional offers or create a supplier account.
- Products to publish means preparation, not automatic publication. There is no order, payment, delivery or customer-account management.
- Permanent deletion removes the private request and its history, not provider/mailbox copies or future resubmissions.

## Owner Access

`manage/index.html` is a static shell with no applicant data. `functions/api/admin/requests.js` verifies every request server-side with GitHub: the account must be `GabiKalaora` and must have write permission on `GabiKalaora/shoresh`.

Use a fine-grained GitHub personal access token restricted to this repository, with the existing studio's Contents read/write permission. Existing classic PATs and GitHub CLI OAuth tokens also require the same server-verified owner identity and repository permission. This is token-based access, not a new OAuth application or a producer login. The management token stays only in tab memory and is sent in an Authorization header to the same-origin private API; that server verifies it with GitHub. It is never put in URLs, browser storage, public config or logs. The catalog studio sends its separately entered token directly to GitHub.

Unauthorized and cross-origin calls receive no private records. Responses are `no-store`, with no CORS grants. Closing, refreshing or disconnecting clears the client session. Authentication errors clear private client data. A conflict requires refresh instead of automatically retrying a stale write.

## Bindings

| Binding | Purpose |
|---------|---------|
| `ADMIN_WORKFLOW_ENABLED` | Exact string `true` enables private request capture and owner API access. Unset/false keeps existing email-only behavior. |
| `JOINING_DB` | Private Cloudflare D1 binding; apply `migrations/0001_joining_workflow.sql` first. Do not store applicant data in GitHub. |
| `ADMIN_PUBLIC_ORIGIN` | Exact HTTPS origin for the owner API. Falls back to `CONTACT_PUBLIC_ORIGIN`, then the public store origin. It can be separate without changing the email origin. |
| `ADMIN_WORKFLOW_BUILD` | Exact string `true` includes `/manage/` and `/admin/`. Production permits explicit owner catalog saves; non-main previews block all catalog writes. |

Production uses the dedicated `shoresh-joining` D1 database with `migrations/0001_joining_workflow.sql`. The earlier `shoresh-joining-review` database remains separate. Bind only the production database as `JOINING_DB` in Production, and set the two enablement flags there. Preview configuration and existing Resend/Turnstile secrets remain unchanged. A fresh deployment is required after adding bindings.

## Owner Catalog

The [business/profile and private-draft workflow](BUSINESS_PUBLISHING.md) extends approved requests in Production. Its separate workflow/publication flags and migration are required. Ordinary local/preview environments remain non-publishing; the restricted e2e target uses its own database and branch.

The public catalog tab is read-only. In Production it links to the owner product editor at https://shoresh-israel.pages.dev/admin/. The editor checks the GitHub owner and writes products/photos to the public repository only after an explicit save or publish action. Product drafts are public source data even when omitted from the storefront; never place applicant details or private notes there.

Catalog changes trigger a normal main deployment. Request-stage changes do not create products, publish businesses or send approval emails. Existing products can be associated privately for planning; real business profiles and their public product relationships still require verified content and a deliberate publishing workflow. Non-main preview builds disable catalog saves and publication in both the UI and GitHub client.

## Request And Email Lifecycle

When enabled, only validated producer requests that pass Turnstile are recorded. Customer inquiries never enter this database. Capture occurs before Resend; a database failure refuses the producer submission before email sending. The sender, recipient, joining subjects, email bodies and provider idempotency keys remain unchanged.

The full existing joining hash identifies the private record. Equivalent same-day retries retain one record and its current workflow status; changes or another UTC date create a separate case. This is not business-level deduplication.

Notification metadata is `pending`, `accepted`, `failed` or `unknown`. A failed email can leave a durable new request visible to the owner. `accepted` means the provider accepted sending, not inbox delivery. If metadata updating fails after acceptance, the already stored request remains pending; the API does not misreport acceptance or resend automatically.

Email-app drafts do not pass through the server and do not create a private record. There is no mailbox import or migration of earlier emailed requests. The public privacy copy explains opt-in private storage and the joining form shows an additional notice when the capability is enabled.

## Local Review

Requires Node 22.13+ with `node:sqlite`, or a newer Node release. From this worktree:

```bash
CF_PAGES_BRANCH=review-admin-workflow ADMIN_WORKFLOW_BUILD=true npm run build
node scripts/serve-admin-review.mjs
```

Open `http://127.0.0.1:5186/manage/`. The loopback-only development server uses the same owner API handler with local SQLite queries equivalent to D1. It explicitly normalizes its development origin without loosening the production HTTPS checks. Local records live in ignored `.wrangler/admin-review.sqlite`, not the cloud database or public repository. No applicant fixtures are automatically inserted.

The local contact endpoint is disabled and sends no real email. Owner login still requires a real owner GitHub token; automated UI checks mock only synthetic records and do not test live owner credentials. The public catalog is available without logging in. The catalog studio is read-only in this build: both UI controls and `GitHubCatalog.saveProduct` block draft saves/publication to main.

## Validation

```bash
node --test tests/admin-workflow.test.mjs
npm test
npx playwright install chromium
npm run test:admin-ui
```

Tests use synthetic tokens/provider responses and isolated SQLite databases. They cover authorization, SQL transactions, pagination, version conflicts, deletion, verified capture, notification failures, legacy email isolation and build exclusion. Playwright tests cover both languages at desktop/mobile sizes, stage changes, product planning, preserved conflict drafts, stale responses after disconnect/reconnect, authentication cleanup and catalog publication guards. They send no real emails and do not access cloud records.

For production acceptance, verify owner login, unauthenticated rejection, private request updates/deletion, matching contact origin/widget and privacy notices. Real email tests require separate approval; mock provider tests and temporary synthetic D1 records do not send mail. Review closed cases regularly and delete unnecessary records; no automatic retention period has been selected. Cloud backups/provider retention are separate from deleting a case. Never place applicant details, notes or private database exports in the public catalog, repository, build output or logs.
