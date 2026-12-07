# WIKI.CONNECT

A small local desktop-style browser for Fandom game wikis. Python + aiohttp backend, vanilla JS frontend, no build step.

## Run

Double-click `start.bat` (Windows), or:

```bash
pip install aiohttp
python server.py
```

Then open <http://127.0.0.1:8765>.

## Features

- Search any added Fandom wiki and read articles in a clean terminal-inspired reader.
- Article images are proxied through the local server, so Fandom's CDN hotlink protection no longer breaks covers/infoboxes.
- Add games from a curated list or by typing any wiki subdomain (for example `zelda` or `zelda.fandom.com`).
- Recent articles are stored locally in the browser.
- The **RECENT** section can be collapsed with the `[-]` toggle; only that list hides, and the choice is remembered.
- The **RESULTS** list is height-capped and becomes more compact on narrow windows, while staying scrollable.
- 23 themes with an in-picker search box, grouped into **Default Themes** and **Game Themes** and persisted in `localStorage`:
  - Default: Terminal (default dark), Paper (light), Nebula, Xbox, Claude (light), Synthwave, Neon Grid, Matrix, Nord, Aurora, Ember
  - Game: Barotrauma, Minecraft, Cyberpunk 2077, Elden Ring, Halo, The Legend of Zelda, Grand Theft Auto, Valorant, Baldur's Gate 3, Starfield, Warframe, Pokemon (light)
- Themes marked **A** in the picker are animated; searching `animated` lists them all. Stars, bubbles, embers, and Matrix glyph rain are rendered on a lightweight canvas particle layer. Animations are disabled automatically for `prefers-reduced-motion`.
- The theme picker searches by theme name, mode (`dark`/`light`), group, and game aliases (for example `gta`, `bg3`, `hyrule`).
- Responsive layout: the ads rail hides on smaller screens and the results/sidebar stays usable on mobile.
- `Ctrl/Cmd + K` or `/` focuses the search box.

## Files

- `server.py` – aiohttp server, wiki API proxy, image proxy, game list persistence.
- `games.json` – the games shown in the top bar.
- `static/app.js` – UI, theme picker, sanitizer, search/page logic.
- `static/style.css` – theme tokens and layout.
- `static/pixel.js` – theme-aware canvas logo/empty state.
- `start.bat` – Windows launcher.

## Notes

- The image proxy only accepts Fandom/Wikia hosts, to avoid becoming an open relay.
- Article HTML is sanitized in the browser (scripts, iframes, event handlers, and dangerous attributes are removed).
- If a wiki page has no cover image in its infobox, there is nothing to display; the missing-image placeholder will show the alt text instead.
