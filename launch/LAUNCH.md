# Launch checklist

Nothing here happens without Tim's explicit permission. The WordPress site stays live until then.

## Before launch day
- [x] Coming Soon pictures copied into this repository
- [x] Check no packaging, listing or distributor document points to the old product safety page address
- [x] Check story and miniature wording against the WordPress export, and add the pictures
- [x] Save any pictures you still need from the WordPress Media Library
- [ ] Optional: check the Google Search Console top pages against the redirects
- [x] Move DNS into Tim's own Cloudflare account and check website and email still work
- [x] Keep a WordPress backup (Dom)

## Launch day, in this order
1. Done 30 Nov 2026: `python3 launch/prepare_launch.py --go`, checked, published.
2. Done 30 Nov 2026: GitHub > Settings > Pages custom domain `www.gunpowderstudios.co.uk`.
3. Cloudflare: point the apex and `www` records to GitHub Pages, DNS only (grey).
   Do not touch any email record (MX, SPF, DKIM, DMARC).
4. When GitHub shows the certificate is ready, turn on Enforce HTTPS.
5. Turn the Cloudflare proxy on (orange). Needed for Amazon country detection and redirects.
   SSL mode: Full or Full (strict), never Flexible.
6. Forward the old addresses (below). Test every shop button, email, and the old addresses.
7. Submit `https://www.gunpowderstudios.co.uk/sitemap.xml` in Google Search Console.

## Old addresses
Same address on the new site: `/`, `/bag-of-dungeon/`, `/book-of-dungeon/`, `/bag-of-dungeon-2/`,
`/bag-of-dungeon-legends/`, `/bodfigures/`, `/7moons/`,
`/kastles-card-game/`, `/rabbito/`, `/cheese/`, `/coming-soon/`, `/preppergeddon/`, `/about-us/`, `/contact-us/`, `/shop/`, `/wholesale-board-games/`, `/apps/`.

Everything else is retired. Old addresses are forwarded by small pages in this repository
(list and script: `launch/redirects.py`; `404.html` catches other old shop addresses). Nothing
to set up in Cloudflare.

| Old address | Redirect to |
|---|---|
| `/the-wasted-wizard/` and its articles | `/` |
| `/bod3d/` | `/apps/` |
| `/product/...` and `/brand/...` | The matching game page |
| `/basket/`, `/my-account/` | `/shop/` |
| `/category/7-moons-story-tokens/` | `/7moons/#storytokens` |
| `/storytokens/` and the four `/the-...-chronicle-.../` pages | `/7moons/#storytokens` |
| `/cookies-policy/` | `/privacy-policy/` (new privacy page added 1 Dec 2026 with the ChatGPT Ads tracking) |
| `/gunpowder-studios-ltd-board-games-product-safety-compliance/` | `/contact-us/` (retired: Tim's decision, 28 Nov 2026) |

Any other old address shows the "page not found" page.
