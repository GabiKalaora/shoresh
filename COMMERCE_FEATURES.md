# Category pages and shared cart

The owner requested a main baskets/boxes category, separate pages for every category, and the ability to combine products in one order.

The presentation collection has 28 fictional products, including an illustrative picnic basket. All maker identities, names, prices and contents are examples, not real supplier offers. Baskets & Boxes has harvest, deli, picnic and Friday product types.

- Main category entrances are normal links to static pages, including **categories/cheese/** and **categories/baskets-boxes/**. Every category has its own title, URL, navigation and product list. The homepage focuses on category navigation and the Friday Box; product cards are on category pages.
- Product-type filters are defined in **market.js**. Cheese has fresh, matured and selection types. The optional **subcategory** field survives catalog saves and can be chosen in the owner studio. Future products automatically appear after the next build.
- Product cards add directly to the cart. The product-detail dialog supports quantities before adding. The header links to **cart/** and shows the number of units.
- The cart persists through category navigation and refresh. Local storage is preferred, with session storage as a fallback. It stores product IDs, quantities, city and delivery-date choices; prices are always recomputed from the current published catalog. Unknown products and invalid quantities are removed when restoring a cart.
- Quantities are limited to 1–20 per product. Totals are calculated in integer cents. Removal and an empty-cart state are supported. Customer data and cart contents are not written to GitHub.
- Delivery is selected for the whole cart. Standard items use the planned Sunday–Friday schedule. A mixed cart uses the intersection of standard dates and Friday-only dates. A selected date is cleared if it becomes invalid, including at the Wednesday cutoff. Saturday is excluded.
- Payment remains inactive. Presentation mode can show a client-side example order with a fictional delivery fee, but creates no order or charge. A future real checkout must submit all line items, quantities and delivery details as one order, and verify prices, stock and scheduling server-side.

The build generates category and cart HTML from the same published catalog as the homepage. Relative base URLs support the Cloudflare root and the GitHub Pages repository path. The cart page is marked noindex. Product prices, photographs, delivery routes and named producer relationships remain presentation examples.

Validation includes 32 unit tests, isolated Chrome navigation/cart checks, Hebrew and English, five responsive widths, and automated accessibility checks on the category and cart views. Browser artifacts are saved under **output/cart-review/**. The previous version is preserved by **before-category-pages-cart** and https://0cbe5f58.shoresh-israel.pages.dev/.
