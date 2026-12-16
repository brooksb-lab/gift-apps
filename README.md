# gift-apps

Christmas 2026 web apps for Brooks's parents, added to the iPhone Home Screen. One shared base, styled per app. Each app is its own site with its own icon, Home Screen name, storage and offline cache. No App Store, no TestFlight, no push.

| App | For | Folder | Live |
|---|---|---|---|
| Marsh Light | Mom: wildlife and bird photography spots | `marsh-light/` | https://brooksb-lab.github.io/gift-apps/marsh-light/ |
| Disc golf (name TBD) | Dad | `disc-golf/` | not started, waiting on his courses |

## Layout
- `base/`: shared code. `core.js` (sheet, tabs, toast, dates, share/import files), `store.js` (saved on the phone, export/import, cloud sync hook), `gmap.js` (Google Maps with HTML pins), `weather.js` (forecast + sunrise/sunset), `sw-core.js` (offline), `base.css` (layout, themed by CSS variables).
- `<app>/`: `index.html`, `theme.css` (colors and fonts), `data.js`, `app.js`, `sw.js`, `manifest.webmanifest`, `icons/`.
- `scripts/check.mjs`: data checks, run on every deploy. `scripts/write-config.mjs`: writes `config.js` with the Maps key. `scripts/dev.sh`: local preview.

## Google Maps key
- Never in the repo. `config.js` is gitignored.
- Deploy: the GitHub Actions secret `MAPS_KEY` is written into `config.js` at build time.
- Key lives in Google Cloud project "ParentOS". Its website restrictions must include `http://localhost:8080/*` (dev) and `https://brooksb-lab.github.io/*` (live).
- With no key, or no signal, the map shows a card pointing to the list. Everything else works.

## Saving and sending
- Everything Mom adds is saved on her phone (localStorage, asked to persist). Home Screen apps keep their own storage, separate from Safari, so she should add the app to the Home Screen before adding places.
- Deletes are kept as markers so imports and sync never bring a removed item back. Newest edit wins.
- "Send to Brooks" (+ menu, list, calendar) makes one `.json` file through the iPhone share sheet.
- "Bring in a Marsh Light file" on any copy merges a file in. Brooks uses this on his copy.
- Later, Firebase: write an adapter with `push(col, records)` and `subscribe(col, cb)` and call `store.connect(adapter)`. It uploads everything on the phone first, then listens. See `base/store.js`.

## Weather
Open-Meteo, free, no key. Forecast up to 15 days out, cached 3 hours. Sunrise, sunset and golden hour are worked out on the phone for any date, in the spot's own time zone.

## Run locally
```bash
scripts/dev.sh
```
Then open http://localhost:8080/marsh-light/. With a key: `MAPS_KEY=... scripts/dev.sh`.

## Deploy
Push to `main`. The Pages workflow checks the data, writes `config.js` from the secret, and publishes `index.html`, `base/` and the app folders.

## Install on a phone
Open the live link in Safari, Share, Add to Home Screen.
