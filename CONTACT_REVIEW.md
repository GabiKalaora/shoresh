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

This document records the contact review based on commit `0405549`, not the waitlist review. The contact design has been approved for main. The earlier two-example preview remains on `review-contact`; production uses direct sending when configured, with an email-draft fallback. See [CONTACT_SETUP.md](CONTACT_SETUP.md) for activation requirements. The hero, category grid, Friday Box, product dialogs and cart retain the accepted design.

## Changes

| Area | Accepted version | Contact review |
| --- | --- | --- |
| Customer contact | No visible public email | Compact contact section with a customer message dialog |
| Farm-owner contact | Product presentation action | Partnership message dialog with optional farm/business details |
| Navigation | No contact destination | Compact desktop contact link plus footer and mobile-menu access; delivery questions point to contact |
| Public email | Empty configuration | Owner-approved temporary email in `storeConfig.contactEmail` |
| Phone | None | Display-only example number, clearly labeled and never linked to calling or WhatsApp |
| Data collection | None | Form values stay in browser memory; the email draft uses the visitor's mail application and the site-send demo sends nothing |
| Signup | None | No waitlist, subscription, consent modal, capture API or email provider |

The email is displayed as selectable text, so visitors can copy it even if they do not have a default email application. Customer and producer actions open a small dialog with name, reply email and message fields; producer inquiries have an optional farm/business field. The dialog preserves edits while switching examples and supports Escape, keyboard focus and mobile screens. Clicking an action does not send a message. No response-time, supplier, stock or delivery promise is added.

## Two Delivery Examples

- `?contact_delivery=draft#contact`: prepare an email draft, then explicitly open it in the visitor's email application. The recipient and subject are prefilled; a copy-message fallback is available. Nothing is sent until the visitor sends it in their mail application.
- `?contact_delivery=demo#contact`: demonstrate an on-site send with a short loading state and a clearly labeled example confirmation. No request is sent to a server and no personal details are saved or emailed. Use fictional details for this example.

These modes can be switched inside the review dialog. The second review example does not send messages. Main hides the example selector and uses the Resend/Turnstile API after private configuration; without configuration it offers an email-draft fallback rather than claiming delivery. No contact flow subscribes visitors to marketing.

## Professional References

- [Ofaimme contact page](https://ofaimme.com/%d7%a6%d7%a8%d7%95-%d7%a7%d7%a9%d7%a8/) places visible contact details next to its contact form and repeats contact access in the footer.
- [Daylesford contact page](https://www.daylesford.com/help/contact-us) separates customer care from buying/supplier inquiries.

SHORESH uses those structural patterns without copying their visual design or adding a form that requires an unconfigured delivery service.

## Replace the Temporary Email

Change only `contactEmail` in [config.js](config.js), then build and deploy. The build regenerates the displayed address and Hebrew fallback links; the browser updates email subjects for the selected language. Do not put mail passwords or provider API keys in this public configuration.

## Review and Validation

Run `CF_PAGES_BRANCH=review-contact npm run build` and `npm test`, then use `node scripts/serve.mjs --port 5176` for local review. Non-main builds are marked noindex. The dialogs and delivery examples must work in Hebrew and English. Without JavaScript the existing direct email links remain available. Validate draft URLs and copy fallback without opening or sending real email.
