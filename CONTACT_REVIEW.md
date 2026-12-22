---
doc_type: architecture
title: SHORESH Contact Review
description: Minimal customer and farm-owner email contact review preserving the accepted storefront, with professional references and replacement instructions.
tags:
  - contact
  - email
  - review
  - storefront
---

# Contact Review

This version starts from accepted main commit `0405549`, not the waitlist review. The hero, category grid, Friday Box, product dialogs and cart remain the accepted design. Main and the public production site are not changed by preparing this review.

## Changes

| Area | Accepted version | Contact review |
| --- | --- | --- |
| Customer contact | No visible public email | Compact contact section with a customer inquiry email action |
| Farm-owner contact | Product presentation action | Direct partnership inquiry email with a distinct subject |
| Navigation | No contact destination | Compact desktop contact link plus footer and mobile-menu access; delivery questions point to contact |
| Public email | Empty configuration | Owner-approved temporary email in `storeConfig.contactEmail` |
| Phone | None | Display-only example number, clearly labeled and never linked to calling or WhatsApp |
| Data collection | None | Still none: links open the visitor's email application |
| Signup | None | No waitlist, subscription, consent modal, capture API or email provider |

The email is displayed as selectable text, so visitors can copy it even if they do not have a default email application. Customer and producer inquiries go to the same inbox with different Hebrew/English subjects. Clicking a link does not itself send an email; the visitor sends it in their mail application. No response-time, supplier, stock or delivery promise is added.

## Professional References

- [Ofaimme contact page](https://ofaimme.com/%d7%a6%d7%a8%d7%95-%d7%a7%d7%a9%d7%a8/) places visible contact details next to its contact form and repeats contact access in the footer.
- [Daylesford contact page](https://www.daylesford.com/help/contact-us) separates customer care from buying/supplier inquiries.

SHORESH uses those structural patterns without copying their visual design or adding a form that requires an unconfigured delivery service.

## Replace the Temporary Email

Change only `contactEmail` in [config.js](config.js), then build and deploy. The build regenerates the displayed address and Hebrew fallback links; the browser updates email subjects for the selected language. Do not put mail passwords or provider API keys in this public configuration.

## Review and Validation

Run `CF_PAGES_BRANCH=review-contact npm run build` and `npm test`, then use `node scripts/serve.mjs --port 5176` for local review. Non-main builds are marked noindex. Email actions must work in Hebrew and English, and be present in generated HTML without JavaScript. Do not send test email during browser validation.
