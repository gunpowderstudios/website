# Gunpowder Studios retail basket — test preview

- Open `https://www.gunpowderstudios.co.uk/shop/basket/` to preview the shop.
- Not linked from the public navigation; noindex; this is not an access-control boundary.
- All basket state stays in the visitor's browser. No Box Packer dependency.
- Catalogue prices are indicative RRPs from the existing wholesale site; confirm stock, book fulfilment, prices, VAT and UK delivery before launch.

## Stripe test-mode connection

1. Create a **separate** Cloudflare Worker connected to this repository, with this directory as the Wrangler project, and deploy only the test version.
2. In Cloudflare's Worker secrets, set `STRIPE_SECRET_KEY` to a Stripe **test** key with Checkout Session creation permissions. Do not commit credentials.
3. Set `CHECKOUT_ENABLED=yes` in the Worker settings. UK retail delivery is £3.99 per order, free at a merchandise subtotal of £50 or more; `shop/basket/delivery.mjs` defines the common policy. Test mode is enforced by the key prefix.
4. Set `CHECKOUT_ENDPOINT` in `shop/basket/basket.mjs` to the deployed Worker's HTTPS URL ending in `/checkout`; bump the HTML module version when deploying.
5. Test several quantities, cancellation, successful test payment and invalid SKU/quantity. Stripe computes totals using the server-side catalogue, not prices sent by the client.
6. Add rate limiting at the Worker endpoint before making it publicly usable. Restrict CORS to the production website.
7. To launch real retail payments, first agree final stock/availability, VAT and delivery rules. Add verified Stripe webhook handling and durable, idempotent order records/fulfilment (independent of Box Packer), then use a reviewed live checkout implementation. Do not simply remove the test-mode guard. Link the shop and basket from the public site only once checkout is ready.
8. PayPal integration can be added separately later.

No real payments are currently enabled and no checkout credentials are stored here.
