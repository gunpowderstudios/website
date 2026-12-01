#!/usr/bin/env python3
"""Old WordPress addresses -> new pages.

Writes a tiny forwarding page for each old address (Google treats an instant
meta refresh as a permanent redirect). To add one: add a line to PAGES, then run
    python3 launch/redirects.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://www.gunpowderstudios.co.uk"

NAMES = {
    "/": "Gunpowder Studios",
    "/7moons/": "7 Moons",
    "/7moons/#storytokens": "7 Moons Story Tokens",
    "/apps/": "Apps",
    "/bag-of-dungeon/": "Bag of Dungeon",
    "/bag-of-dungeon-2/": "Bag of Dungeon 2",
    "/bag-of-dungeon-legends/": "Bag of Dungeon Legends",
    "/bodfigures/": "Bag of Dungeon Miniatures",
    "/book-of-dungeon/": "Book of Dungeon",
    "/cheese/": "Who Stole My Cheese?",
    "/contact-us/": "Contact Us",
    "/kastles-card-game/": "Kastles Card Game",
    "/privacy-policy/": "Privacy and Cookies",
    "/rabbito/": "Rabbito",
    "/shop/": "Shop",
    "/wholesale-board-games/": "Wholesale",
}

PAGES = {
    # old shop product pages
    "product/7-moons-deluxe-fantasy-board-game": "/7moons/",
    "product/bag-of-dungeon-a-mini-fantasy-adventure-game-in-a-bag": "/bag-of-dungeon/",
    "product/bag-of-dungeon-2-the-cursed-forest": "/bag-of-dungeon-2/",
    "product/bag-of-dungeon-legends-pack": "/bag-of-dungeon-legends/",
    "product/legends-2": "/bag-of-dungeon-legends/",
    "product/bag-of-dungeon-legends-2-relics-digital-stl-files-for-3d-printing-4-characters-trantor": "/bodfigures/",
    "product/book-of-dungeon": "/book-of-dungeon/",
    "product/book-of-dungeon-spanish-edition": "/book-of-dungeon/",
    "product/kastles-card-game": "/kastles-card-game/",
    "product/rabbito-a-wooden-bunny-board-game-for-pushy-rabbits-for-2-4-players-ages-5-and-up": "/rabbito/",
    "product/who-stole-my-cheese": "/cheese/",
    # old shop lists and account pages
    "brand/gunpowder-studios": "/shop/",
    "brand/gunpowder-studios/bag-of-dungeon": "/bag-of-dungeon/",
    "product-category/wholesale": "/wholesale-board-games/",
    "basket": "/shop/",
    "my-account": "/shop/",
    # short addresses and story tokens
    "kastles": "/kastles-card-game/",
    "bod3d": "/apps/",
    "storytokens": "/7moons/#storytokens",
    "category/7-moons-story-tokens": "/7moons/#storytokens",
    "the-first-chronicle-secrets-of-the-ancients": "/7moons/#storytokens",
    "the-second-chronicle-the-darkness": "/7moons/#storytokens",
    "the-third-chronicle-might-of-the-shadow-army": "/7moons/#storytokens",
    "the-fourth-chronicle-a-cure-for-the-king": "/7moons/#storytokens",
    # retired pages (privacy-policy is a real page again)
    "cookies-policy": "/privacy-policy/",
    "gunpowder-studios-ltd-board-games-product-safety-compliance": "/contact-us/",
    # the Wasted Wizard blog
    "the-wasted-wizard": "/",
    "articles": "/",
    "a-beginners-guide-to-fantasy-board-gaming": "/",
    "a-legendary-giveaway-the-full-bag-of-dungeon-set": "/",
    "bag-of-dungeon-2-relics-a-4-in-1-adventure-pack-for-true-dungeon-crawlers": "/",
    "bag-of-dungeon-digital-minis-now-available-to-3d-print-at-home": "/",
    "bag-of-dungeon-expansions-new-characters-missions-and-endless-adventures": "/",
    "bag-of-dungeon-how-we-designed-the-board-game": "/",
    "bag-of-dungeon-legends-2-relics-includes-a-hidden-solo-dungeon-adventure": "/",
    "bag-of-dungeon-official-miniatures-now-available": "/",
    "book-of-dungeon-spanish-edition-now-live-edicion-en-espanol-ya-disponible": "/",
    "create-your-own-adventures": "/",
    "free-story-tokens-for-7-moons-the-board-game-expand-your-game-play": "/",
    "what-are-the-best-gifts-for-boys-and-girls-this-christmas-is-board-gaming-still-a-contender-for-the-screen-generation": "/",
}

PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url={to}">
<link rel="canonical" href="{canonical}">
<title>{name}</title>
<script>location.replace('{to}');</script>
</head>
<body><p>Moving to <a href="{to}">{name}</a>…</p></body>
</html>
"""

for old, to in PAGES.items():
    f = ROOT / old / "index.html"
    if f.exists() and 'http-equiv="refresh"' not in f.read_text(encoding="utf-8"):
        raise SystemExit(f"Stopped: {old}/ is a real page, not a forwarding page")
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(PAGE.format(to=to, canonical=SITE + to.split("#")[0], name=NAMES[to]), encoding="utf-8")
print(len(PAGES), "forwarding pages written")
