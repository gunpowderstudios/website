# Gunpowder Studios retail basket — test preview

- Open `https://www.gunpowderstudios.co.uk/shop/basket/` to preview the shop.
- Not linked from the public navigation; noindex; this is not an access-control boundary.
- All basket state stays in the visitor's browser. No Box Packer dependency.
- Current retail catalogue prices approved for now. Initial UK warehouse inventory is configured privately in the Worker from the count dated 30 Nov 2026 (supplied 14 Dec). Games are checked against the approved stock snapshot before Stripe checkout. The 7 Moons and Legends 1 warehouse counts are combined variant pools; confirm variant availability before launch. FlexPrep stock is excluded. Both books are print-on-demand and do not have a stock cap; a 20-per-product basket cap remains a checkout safety limit for every SKU. Sandbox orders do not deduct stock. Confirm book fulfilment and VAT before launch. UK delivery is £3.99 per order, free from £50.

## Stripe test-mode connection

1. Create a **separate** Cloudflare Worker connected to this repository, with this directory as the Wrangler project, and deploy only the test version.
2. In Cloudflare's Worker secrets, set `STRIPE_SECRET_KEY` to a Stripe **test** key with Checkout Session creation permissions. Do not commit credentials.
3. Set encrypted `RETAIL_STOCK_JSON` to a private JSON object with `asOf` (YYYY-MM-DD) and `counts` (nonnegative integer per game SKU: bod, bod2, legends, legends2, 7moons, rabbito, cheese, kastles). Do not commit actual stock counts; maintain them in the Worker. Set `CHECKOUT_ENABLED=yes` in the Worker settings. UK retail delivery is £3.99 per order, free at a merchandise subtotal of £50 or more; `shop/basket/delivery.mjs` defines the common policy. Test mode is enforced by the key prefix.
4. Set `CHECKOUT_ENDPOINT` in `shop/basket/basket.mjs` to the deployed Worker's HTTPS URL ending in `/checkout`; bump the HTML module version when deploying.
5. Test several quantities, cancellation, successful test payment and invalid SKU/quantity. Stripe computes totals using the server-side catalogue, not prices sent by the client.
6. Add rate limiting at the Worker endpoint before making it publicly usable. Restrict CORS to the production website.
7. To launch real retail payments, first confirm fulfilment availability and VAT handling. Add verified Stripe webhook handling, stock reservation/release and deduction with durable, idempotent order records/fulfilment (independent of Box Packer), then use a reviewed live checkout implementation. Do not simply remove the test-mode guard. Link the shop and basket from the public site only once checkout is ready.
8. PayPal integration can be added separately later.

No real payments are currently enabled and no checkout credentials are stored here.

## UK inclusive VAT — sandbox only

`shop/basket/vat.mjs` is shared by the browser and the Worker. Games are 20% VAT inclusive. Both Book of Dungeon editions are provisionally zero-rated for this test; confirm their specific classification with the accountant before launch (HMRC distinguishes books from game boards and certain activity products). Mandatory delivery is apportioned by gross merchandise value between the applicable VAT groups; each VAT component is rounded to the nearest penny. No VAT is added to the advertised prices. The Worker calculates and saves GBP VAT values in Checkout Session and PaymentIntent metadata and displays included VAT in the basket and Stripe submit message. Stripe Tax is not enabled, and Stripe's native tax reports or receipts are NOT the VAT accounting records for this implementation; verified order records and VAT invoices/receipts must use the server-side calculation before going live. No live payments or test stock deductions.

## Verified retail order confirmation — sandbox

Every new Checkout Session and PaymentIntent gets an immutable checkout-time SKU/quantity/unit price snapshot, a unique `GS-T-` order reference, channel marker, and GBP VAT metadata. Stripe is the initial durable order record and private order-management dashboard; use only completed, paid retail test sessions, not abandoned sessions, as orders. The return route receives Stripe's session ID, verifies it server-side using the test key, checks the paid status, channel, GBP totals and VAT, and exposes only the non-personal order summary. The browser clears the basket only once after a verified payment from the same tab and only if its contents haven't changed. Checkout currency is explicitly GBP for the UK-only preview. No customer addresses or emails are returned by the status endpoint. The confirmation is not a VAT invoice.

The Stripe key must permit Checkout Session retrieval as well as creation. Before launch, implement signature-verified webhook delivery, durable and idempotent order processing even if the customer closes the page, confirmation email and internal order notifications, refund reconciliation, rate limiting and atomic stock reservation/deduction. Confirmation emails and stock changes are not yet enabled. Stripe's persisted session/PaymentIntent is the initial order record; it is not a separate fulfilment database. Complete an actual sandbox card payment and confirm the order status route with the test key before proceeding. No real charges or dispatches.
