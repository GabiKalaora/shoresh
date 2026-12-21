# SHORESH design comparison — 20 December 2026

The current site includes independent category pages, a main Baskets & Boxes category and a shared multi-product cart. Product-type filters and delivery selection for the whole cart are described in [COMMERCE_FEATURES.md](COMMERCE_FEATURES.md). The earlier comparison previews remain available.

The live site has since expanded into the farm-owner presentation market: 25 products, category and maker filters, quantity/city/date selection, and a separate Friday Box. The original comparison previews remain saved. Research and product assumptions are recorded in [PRODUCER_RESEARCH.md](PRODUCER_RESEARCH.md). The expanded delivery rules have 25 passing unit checks; browser review covers filters, language switching, Friday-only dates, keyboard focus and five responsive widths. All ordering remains inactive.

- [Before: original design with functional fixes](https://before-review.shoresh-israel.pages.dev/)
- [After: accepted readability improvements](https://after-review.shoresh-israel.pages.dev/)
- [Production storefront](https://shoresh-israel.pages.dev/) now uses the accepted After design.

The owner accepted the After version, and its visual changes have been merged into `main`. The comparison branch `review-after` and both preview links remain available. The original source is preserved by the Git tag `before-site-review-2026-12-20`. Its exact deployment is https://20e62159.shoresh-israel.pages.dev/. Comparison previews are marked noindex; the production storefront remains indexable. Both previews share the same products; their owner studios, once authenticated, manage the real main catalog.

## Dynamic dates

The page calculates the next Wednesday cutoff at 20:00 and its Friday delivery in `Asia/Jerusalem`. It recalculates on load, every 30 seconds, and when the tab becomes visible. A browser test using the New York timezone advanced across Wednesday 23 December at 20:00 Israel time: the delivery changed from Friday 25 December to Friday 1 January, and the open order dialog showed a warning. Daylight-saving boundaries are covered by unit tests. Dates use the visitor’s device clock; actual order enforcement and holiday exceptions need a future checkout/order service.

## Corrections shared by both designs

- Fixed browser-native fetch invocation that prevented GitHub owner login.
- Kept keyboard focus inside order and policy dialogs.
- Corrected navigation-hover and owner-studio text contrast.
- Added a labeled screen-reader region for the delivery announcement.
- Linked product-save feedback to the saved commit’s deployment checks, where Cloudflare Pages reports publication status.

## After design

- A rounded, two-part schedule panel makes Friday delivery and Wednesday cutoff more visible; it stacks on phones.
- Larger prices, product descriptions, supporting copy, and links improve readability.
- Larger links and language control make touch navigation easier.
- Two-column pantry cards at tablet widths avoid squeezing three cards into narrow columns.
- The schedule states that nationwide shipping is planned. The order summary says “Example product price” because delivery fees have not been configured.
- Existing gentle typography, cream/green palette, rounded cards, and optimized photographs remain. No new runtime libraries were added.

## Validation

All 20 unit tests and the static build pass. Isolated Chrome checks cover widths 1440, 1024, 768, 390, and 320 pixels, with Hebrew and English at desktop and phone widths. Checks include images, horizontal overflow, JavaScript errors, navigation, FAQ, dialogs, keyboard focus, price selection, inactive checkout, date rollover, and owner login/photo optimization with mocked read-only GitHub responses. Automated WCAG checks reported no violations in the inspected storefront and owner screens after the fixes. This is not a complete accessibility certification or a Safari/Firefox device audit. Browser reports and screenshots are in the ignored local directory `output/site-review/`.

## Recommended next work

1. Finalize products, contents, quantities, actual photos, and prices. The deli photograph currently shows French toast rather than the cheese/bread/olives described.
2. Define supported towns, delivery charges, Friday windows, holidays, and weeks when orders are paused.
3. Connect hosted checkout with verified address/phone collection, stock limits, order confirmation, and authoritative cutoff enforcement. Payment buttons remain inactive as requested.
4. Add real business contact details and product-specific ingredients, allergens, storage, kosher information, and cancellation terms.
5. Add a cart and quantities if customers should combine honey, oil, wine, and boxes in one purchase.
6. Add a dedicated social-sharing image and Hebrew-first search/share descriptions, plus an optional custom domain.
7. Consider a simpler authenticated owner sign-in if repeatedly pasting a GitHub token becomes inconvenient.
