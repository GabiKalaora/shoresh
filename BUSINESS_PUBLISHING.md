---
doc_type: architecture
title: Business Profiles And Private Product Drafts
description: Owner workflow from approved joining requests to private fictional profiles, bilingual product previews and explicit public catalog publication.
tags:
  - admin
  - business
  - catalog
  - publishing
  - privacy
  - operations
---

# Business And Product Workflow

The owner approved this workflow for main after real publication testing in an isolated review branch. All examples and new public business profiles remain explicitly fictional. The production email connection and existing credentials remain unchanged; test-branch businesses and products are not imported into main.

Production workspace: https://shoresh-israel.pages.dev/manage/. Select an approved request, create/open its private business profile, save a product draft, preview both languages, then explicitly confirm publication. The steps below describe the private/public boundary and recovery requirements.

## Owner Steps

1. Select an approved request, or a request in Products to publish, in `/manage/`.
2. Use **Create/open business profile**. One private business is linked to that request; its stable `business-...` identity is separate from the original eight fictional maker IDs.
3. Edit the public-facing name, location, type and story in Hebrew and English. Saving stores the profile in private D1/SQLite, not GitHub. Contact names, reply emails, phone numbers and request messages are not copied to the public profile.
4. Add a private product draft. Set bilingual content, price, category/type, delivery schedule, representative image and image descriptions. Existing licensed catalog images are available; new photo uploads and payments are outside this iteration.
5. Preview the current edits in Hebrew and English without publishing. Missing translations, image descriptions, price or rights confirmation remain visible blockers. Editing a profile or product does not automatically approve or publish it.
6. On an explicitly enabled production deployment or restricted e2e test target, save the current versions, then confirm publication separately. Ordinary preview/local deployments block publication. GitHub acceptance means a commit, not a completed storefront deployment. See the [Hebrew end-to-end runbook](PUBLICATION_E2E_HE.md).

Published profile changes can be explicitly republished with an unchanged product. Published product IDs remain stable, preserving cart references.

## Private And Public Data

`migrations/0002_business_drafts.sql` adds private `businesses` and `business_drafts` tables to the existing joining database. Edits are versioned; stale saves return a conflict and preserve the client draft until refresh. In-flight or uncertain publication locks related edits and deletion.

`content/businesses.json` is the allowlisted public profile source. The build generates `business-data.js`, combines those profiles with the original eight maker personas, and renders the same bilingual producer and category/product views. Existing maker/product IDs and all photo credits are preserved. A published product referencing an unknown producer refuses the build.

Product drafts here are genuinely private. They are not the legacy editor's public-GitHub records with `published: false`. Publishing transfers only approved public profile fields and a normalized public product to `content/businesses.json` and `content/products.json`. Private request IDs, contact details, notes, rights metadata and publication tracking do not enter either file.

Deleting a request cascades its private profile and drafts, except while a publication is in flight or uncertain. It does not unpublish earlier public GitHub content or remove mailbox/provider copies.

## Access And Enablement

The new APIs retain the existing fixed-owner GitHub verification, exact-origin checks, bounded JSON bodies, `no-store` responses and no CORS grants. Tokens remain in tab memory and Authorization headers, never URLs, browser storage or logs.

| Binding | Meaning |
|---------|---------|
| `ADMIN_WORKFLOW_ENABLED` | Existing owner management enablement. |
| `JOINING_DB` | Existing private database, with migration 0002 applied before enabling the feature. |
| `BUSINESS_WORKFLOW_ENABLED` | Exact `true` enables business and private draft APIs. |
| `BUSINESS_PUBLISH_ENABLED` | Exact `true` enables explicit publishing on production or the separately configured restricted e2e target. |
| `BUSINESS_PUBLISH_BRANCH` | Defaults to `main`; a test override must match `e2e-business-...` and its exact `https://<branch>.shoresh-israel.pages.dev` origin. Never accepted from client input. |
| `ADMIN_WORKFLOW_BUILD` | Existing management build switch, unchanged. |

Production uses the existing `JOINING_DB` binding to `shoresh-joining`. Apply migration 0002 before setting `BUSINESS_WORKFLOW_ENABLED=true` and `BUSINESS_PUBLISH_ENABLED=true`. The production publication target is `main` (default or explicit `BUSINESS_PUBLISH_BRANCH=main`), never the e2e branch. Keep Preview's test database and target separate. A fresh deployment is required after adding bindings. No existing Resend/Turnstile key or origin is changed.

## Publication Safety

Publication requires the still-approved parent request, current business/draft versions, complete bilingual content, valid licensed imagery and explicit owner confirmation. One atomic GitHub commit updates both public files, preserving unrelated catalog/profile entries and refusing changed target records. The selected ref update uses `force: false`; the frozen payload includes the branch to prevent cross-target recovery.

The private draft is reserved with a frozen public payload before GitHub changes. The candidate commit hash is stored in D1 before the public ref is advanced. Known failures before advancing the ref can release the reservation. A ref timeout or a private metadata failure after public acceptance is marked uncertain; it is not blindly retried.

**Resolve publication** is read-only against GitHub. It marks publication only when the frozen public records match, or the saved candidate commit is proven to be on main. It never repeats GitHub writes. An unproven or abandoned attempt remains locked and needs verified manual recovery; do not clear its state while a request may still be running. This limitation favors avoiding duplicate or stale public publication over automatic recovery.

## Local Review

From the development worktree, with Node 22.13+:

```bash
npm ci
CF_PAGES_BRANCH=review-business-publishing ADMIN_WORKFLOW_BUILD=true npm run build
node scripts/seed-business-review.mjs
PORT=5188 node scripts/serve-admin-review.mjs
```

Open `http://127.0.0.1:5188/manage/`. The explicit seed command inserts only a labeled fictional approved request into ignored local SQLite. Owner login still verifies the owner's GitHub token. The local contact endpoint and all publication writes are disabled; neither emails nor real GitHub publication are used in browser tests.

The local review remains isolated from production `/manage/` and `/admin/`. Local rows live only in `.wrangler/admin-review.sqlite`; never commit that database or private exports. Local publication stays disabled even though production publication is explicitly enabled.

## Validation

```bash
npm test
npx playwright install chromium
npm run test:admin-ui
```

Native tests use isolated SQLite and synthetic GitHub responses for approval, private editing, version guards, public-field allowlisting, atomic publication, target conflicts and uncertain-result recovery. Storefront tests build a temporary fictional profile/product together and preserve existing IDs. Playwright tests exercise both languages and desktop/mobile widths, private saves/previews, failed-save retention, disabled preview publication, explicit mocked confirmation, and session cleanup.

No live provider key, real email, customer data, production database or real GitHub mutation is needed by these tests.

The separate [real publication E2E run](PUBLICATION_E2E_HE.md) passed on the isolated review branch, including a real GitHub commit, private D1 state, successful Pages deployment, bilingual catalog rendering and browser-cart verification. It did not modify main or Production. The runbook records exact operator steps, commands, evidence, and safe pre-publication restart handling.
