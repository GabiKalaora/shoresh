---
doc_type: meta
title: SHORESH Concept Demo
description: Bilingual fictional marketplace demo with private joining management, owner catalog editing and unchanged email credentials.
tags:
  - shoresh
  - demo
  - joining-form
  - pilot
---

# שורש / SHORESH

The main site is the approved **farm-owner concept presentation**, with fictional maker profiles, product names and demo prices. Start with [PRESENTATION_GUIDE.md](PRESENTATION_GUIDE.md). It demonstrates shopping and an example checkout, but creates no order or payment. Separately enabled owner management is available at **/manage/**, with the product editor at **/admin/**; neither is producer self-service.

Customer and farm-owner contact use the public email in **config.js**. Customer inquiries open a message dialog; joining requests expand in place on the main site. Main uses direct website sending through the private contact API when Resend and Turnstile are configured, with an email-draft fallback when unavailable. Enabled [private joining management](ADMIN_WORKFLOW.md) also records verified joining requests in D1 for owner handling; customer inquiries remain email-only. There is no producer signup. See [CONTACT_SETUP.md](CONTACT_SETUP.md) for email activation and [CONTACT_REVIEW.md](CONTACT_REVIEW.md) for the earlier delivery examples.

## Joining Requests

Approved requests extend into [private business profiles, product drafts and bilingual previews](BUSINESS_PUBLISHING.md). Production publication is a separate confirmed operation; local and ordinary preview publication remains disabled. The isolated e2e target is configured separately. Existing credentials are unchanged, and the e2e test product is not imported into main.

The approved main site includes an expandable **Request to join SHORESH** (**הגשת בקשת הצטרפות לשורש**) form for shops, farms and producers, opening and closing where the action is selected without a modal overlay. Required fields are business name, location, at least one product category, contact person's name, email and a short business description; phone is optional. Product choices use the eight featured market categories plus Other. A request is not automatic approval, account creation, an order or a payment.

The homepage shows three brief benefits and a visible owner-responsibility summary. Detailed pilot information is collapsed under **Pilot details and responsibilities**, separate from the joining-form dropdown. The SHORESH owner will be responsible for delivery and collection, cold-chain handling and customer service. Preparation, packing and operating details remain to agree; operational services are not active in this demo. There are no agreed commissions, prices, coverage or service-level commitments.

The owner approved promotion of the structured form, inline opening and compact pilot section to main on 2026-12-24. Shared validation, structured email formatting, API and generated pages are integrated. The existing email connection and keys are unchanged. Catalog, images and demo checkout are unchanged. See the walkthrough in [English](PRESENTATION_GUIDE.md) or [Hebrew](PRESENTATION_GUIDE_HE.md), [pilot markup](index.html#grow-with-us) and [review checklist](contact-review.html). The built `/contact-review/` page is included only in branch preview builds.

Public storefront: **https://shoresh-israel.pages.dev/**. Owner management: **https://shoresh-israel.pages.dev/manage/**. Cloudflare Pages is connected to GabiKalaora/shoresh and automatically builds the main branch. Owner management is explicitly enabled without turning off presentation mode. Legacy GitHub Pages links redirect to this branded address; localhost previews remain local.

The market now has independent category pages and one shared cart. Examples: [Cheese](https://shoresh-israel.pages.dev/categories/cheese/), [Baskets & Boxes](https://shoresh-israel.pages.dev/categories/baskets-boxes/), [All products](https://shoresh-israel.pages.dev/shop/) and [Cart](https://shoresh-israel.pages.dev/cart/). Category pages include all published products in their category, with product-type and maker filters and search. The homepage focuses on category navigation and the Friday Box; product cards are shown on category pages and the all-products page.

Add products from multiple categories, adjust quantities and choose one city/date for the cart. The cart is saved in the visitor’s browser, with current prices calculated from the catalog. A Friday-only product restricts a mixed cart to common Friday dates; removing it restores ordinary weekday choices. Example checkout displays a simulated summary; real checkout remains inactive. No order is submitted by this presentation.

Category and cart HTML is rebuilt into the ignored **generated/** directory during sync/build, then copied into **dist/**. Public product source remains **content/products.json** and public business profiles use **content/businesses.json**. Private business/product drafts stay in D1 until explicit publication. Details are in [COMMERCE_FEATURES.md](COMMERCE_FEATURES.md) and [BUSINESS_PUBLISHING.md](BUSINESS_PUBLISHING.md).

A fast, bilingual concept market for produce boxes, cheeses, breads, honey, olive oil, wines and pickles, with a dedicated Friday Box. The presentation uses fictional makers and offers while keeping Israel as the intended future region. The storefront has no framework/runtime dependencies; the optional direct-contact API is separate and needs private service configuration.

## Preview

Run **npm run dev** and open http://localhost:5173. Run **npm test** for scheduling and checkout checks. Run **npm run build** to create the deployable **dist/** folder. The build also syncs the Hebrew fallback HTML from translations.js and the regional settings. You can also serve the root folder with any ordinary static HTTP server; opening index.html directly as a file does not support JavaScript modules.

Hebrew is the default. The English switch remembers the choice on the same browser. The 28-product catalog has fictional names, pack contents, prices and licensed illustrative photographs. All maker identities are invented, not directory references or confirmed suppliers; see [PRODUCER_RESEARCH.md](PRODUCER_RESEARCH.md). The cart can review an example order with a fictional delivery fee, but no order is collected and no payment is made.

## Change the business settings

The owner studio is omitted from this public presentation. Product data lives in **content/products.json**. Edit **config.js** for presentation settings, language, contact details and planning dates. Edit **market.js** for fictional maker profiles and proposed city routes. Edit **translations.js** for general English and Hebrew page text. Run **npm run sync-copy** to update the Hebrew fallback and catalog; the build and local preview do this automatically. The owner-studio instructions below describe an undeployed prototype, not farm self-service.

Standard products offer proposed delivery dates Sunday–Friday, with two preparation days excluding Saturday. City route days and **deliveryPausedDates** restrict the date list. The Friday Box alone retains the Wednesday 20:00 cutoff in Asia/Jerusalem, rolling to the next Friday after cutoff, including across daylight-saving changes. Dates refresh on the open page; changing products clears an incompatible selected date. This schedule is informational and uses the visitor’s device clock. A future order service must enforce actual dates, inventory and cutoffs.

## Connect payment later

1. Create a business account and a hosted checkout link with a provider available to your business. PayPal or a suitable business Bit setup may be practical in Israel. Verify current Stripe country eligibility before choosing it.
2. Connect checkout that handles the selected product, quantity, city and delivery date, calculates delivery/tax, collects name, phone and full address, and sends order confirmation. The current presentation does not forward quantity, city or date to hosted payment links. A fixed-price link alone does not implement this flow.
3. Enter each public checkout URL and provider in the product’s extra fields in the owner studio. Never add private API keys to product data or static website files.
4. Agree actual contents, quantities, final prices, delivery coverage, food details, supplier relationships and cancellation terms. Keep sampleMode true until the complete checkout flow has been implemented and verified. The three small provider buttons are preview-only visual placeholders.
5. Test each provider using its test mode before sharing the live purchase link. Manage weekly order cutoffs and delivery dates with provider settings and your merchant order list. A previously copied checkout URL can bypass this page; the static page is not the authority on payment or inventory.

Payment-processing fees are separate from free website hosting. No subscriptions are created by this site.

## Free public hosting

**Recommended for the actual shop: Cloudflare Pages.** Its free plan provides a public HTTPS address ending in pages.dev. Create a Pages project, connect the GitHub repository, use build command **npm run build** and output directory **dist**, or upload the contents of dist through Pages Direct Upload. No paid domain is required. Creating the hosting account and accepting its terms are owner steps.

For the branded address and automatic product updates, use a **Git-integrated Pages project** connected to **GabiKalaora/shoresh**, with production branch **main**, build command **npm run build**, and output directory **dist**. Cloudflare then rebuilds the site when the owner studio commits a product. Direct Upload by itself does not automatically follow GitHub commits. The included _headers file applies browser response headers to the Cloudflare deployment, including protections for the owner studio.

**GitHub Pages: preview only.** GitHub says Pages is not intended or allowed as free hosting for an online business, e-commerce site, or a site primarily facilitating commercial transactions. See [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). The included manual GitHub Pages workflow is for this inactive design preview. Use Cloudflare Pages for the production purchasing site rather than assuming an external payment link removes GitHub’s restriction.

The inactive preview deploys automatically when the main branch changes, including when the owner studio saves a product. GitHub Pages must be configured to use GitHub Actions. The “Publish design preview” workflow can also be run manually. It refuses to deploy when sample mode is off. Static assets use relative paths, so the preview works under a repository URL.

## Before advertising the purchase link

Replace sample packages and prices with real offers and photos; connect checkout; add a public business contact and accurate consumer terms; verify mobile and keyboard use; publish the live purchasing site to a suitable host. Add an absolute social-preview image URL and canonical URL once the public address is known.

## Nationwide collection

Regional supplier research and onboarding are organized under [customer-relations](customer-relations/README.md): [Hebrew market report](customer-relations/MARKET_RESEARCH_JUDEAN_GUSH_HE.md), [all candidate profiles in PDF](customer-relations/SHORESH_MARKET_ONBOARDING_HE.pdf), and [filterable lead data](customer-relations/MARKET_LEADS_JUDEAN_GUSH.csv). These are research candidates, not approved suppliers or storefront records.

The delivery regions are planning examples covering Jerusalem and the Judean Hills, Central Israel, the Sharon, the North, and the South. Confirm towns, arrival times, and fees before opening orders. Fictional example offers include honey (₪39), olive oil (₪59), and red wine (₪85); these are not supplier quotes. All products and payments remain in presentation mode. Wine is presented for adults aged 18 and above.

## Owner Studio

When owner management is enabled, **/admin/** is the owner's product editor and **/manage/** handles private joining requests. The editor checks the GabiKalaora GitHub identity and repository access; GitHub enforces every write permission. Production catalog saves are explicit owner actions. Preview catalog saves are blocked. This is not producer self-service; see [ADMIN_WORKFLOW.md](ADMIN_WORKFLOW.md).

Create a **fine-grained personal access token** in [GitHub settings](https://github.com/settings/personal-access-tokens/new). Choose GabiKalaora as resource owner, select only the **shoresh** repository, and grant **Contents: read and write**. Paste it into the studio. The token stays in memory in that browser tab and is sent only in an Authorization header to api.github.com. It is never stored in GitHub files or browser storage. Refreshing or closing the tab disconnects it. Do not paste a token into chat or share it with customers.

Select an existing product to edit it, or choose **Add product**. Upload a JPEG, PNG, or WebP image; the studio resizes it to a maximum edge of 1400 pixels and converts it to WebP. Add the Hebrew name, optional English translation, description, price, category, local maker reference and standard or Friday-only delivery schedule. Extra fields include image labels, sizes, accessibility descriptions and an optional hosted payment link.

**Save as draft** keeps the product off the storefront. **Publish product** or **Update published product** saves the catalog and photo to GitHub in one commit and triggers an automatic site build. A save preserves unrelated product changes and refuses to overwrite another computer’s edits to the same product. Publishing does not turn on checkout while sample mode remains true.

Drafts are excluded from the deployed site and published catalog. This repository is public, so draft source data and uploaded photos can still be read on GitHub. Do not use product fields for confidential information. Protect the GitHub account and keep repository write access restricted to trusted owners.

The studio uses GitHub’s API directly; no paid CMS, database, or authentication server is required. Its repository and branch are configured in **admin/settings.json**. The public address is configured in **config.js**. Product images and HTML fallback copy come from the same catalog, so future products need no HTML or JavaScript edits.
