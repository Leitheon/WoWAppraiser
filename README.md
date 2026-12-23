# WoW Forever Appraiser

Enter items and amounts, get a rough auction house value. For World of Warcraft: Forever, US and EU.

Three pages: Appraise (value a list), Top sellers (highest volume items with 24h, 7, 14 and 30 day price
changes) and Price changes (biggest movers over the same periods).

A static site: no server, no build step, no keys. The visitor's browser reads prices from
[Umbral Market](https://umbralmarket.com/forever/developers), a free feed of Blizzard's auction data.

## Publish on GitHub Pages

1. Put these files at the top level of a public repository (`index.html` must not be inside a folder).
2. In the repository: Settings, Pages, Source "Deploy from a branch", branch `main`, folder `/ (root)`, Save.
3. After a minute or two it is live at `https://leitheon.github.io/WoWAppraiser/`.

## Good to know

- Sold per day is TradeSkillMaster's regional average per auction house. Blizzard publishes listings, not sales.
- Vendor deals lists auctions whose lowest price is at or below what a vendor pays. Vendor prices come from
  [wow-forever-kb](https://github.com/gBlaku/wow-forever-kb), an open export of the Forever client's item tables, read once a day per browser.
  Items that client still hides have a Classic price instead. They are marked unconfirmed and off by default.
- "Up to % above vendor price" also shows near misses: with 1%, an item a vendor buys for 3g still shows at 3g 1c.
- The search bar works from every page and covers everything listed in the chosen auction house, including "of the Bear" gear.
- Click any column header to sort. Top sellers sorts within the top 50 to 500 for the chosen rank, so odd one-off items stay out.
- Categories come from Blizzard's item class numbers (`js/categories.js`). Raw fish counts as food, for example.
- 24h compares with the same hour yesterday. 7, 14 and 30 days compare the latest price with that day's average.
- Gear with random endings ("of the Bear") is left out of the two trend pages: the feed has no whole-house history for it.
- Each browser keeps a house's prices for an hour, as Umbral Market asks.
- Item names open Wowhead. Prices open the item on Umbral Market.
- Keep the visible "Data by Umbral Market" link. Do not resell the data. That is the price of using it.
- Never put a Blizzard client secret in this repository. Everything here is public.
- Share links hold the list itself after the `#`, so they always show current prices.

## Work on it

Browsers block modules opened straight from disk, so serve the folder: `python -m http.server`, then http://localhost:8000.
`npm test` runs the logic tests (Node 20 or newer).
