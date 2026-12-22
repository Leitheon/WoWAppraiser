# Coinpurse

Paste your bags, get their auction house value. For World of Warcraft: Forever, US and EU.

A static site: no server, no build step, no keys. The visitor's browser reads prices from
[Umbral Market](https://umbralmarket.com/forever/developers), a free feed of Blizzard's auction data.

## Publish on GitHub Pages

1. Put these files at the top level of a public repository (`index.html` must not be inside a folder).
2. In the repository: Settings, Pages, Source "Deploy from a branch", branch `main`, folder `/ (root)`, Save.
3. After a minute or two it is live at `https://<user>.github.io/<repository>/`.

## Good to know

- Each browser keeps a house's prices for an hour, as Umbral Market asks.
- Keep the visible "Data by Umbral Market" link and the item links. Do not resell the data. That is the price of using it.
- Never put a Blizzard client secret in this repository. Everything here is public.
- Share links hold the list itself after the `#`, so they always show current prices.
- Vendor prices come only from the addon in `addon/`. If you change it, rebuild `CoinpurseExport.zip`.
- If the game calls the addon out of date, run `/dump select(4, GetBuildInfo())` and update `## Interface:` in the .toc file.

## Work on it

Browsers block modules opened straight from disk, so serve the folder: `python -m http.server`, then http://localhost:8000.
`npm test` runs the logic tests (Node 20 or newer).
