# gift-apps

Christmas 2026 web apps for Brooks's parents, added to the iPhone Home Screen. One shared base, styled per app. Each app is its own site with its own icon, Home Screen name, storage and offline cache. No App Store, no TestFlight, no push.

| App | For | Folder | Live |
|---|---|---|---|
| Marsh Light | Mom: wildlife and bird photography spots | `marsh-light/` | https://brooksb-lab.github.io/gift-apps/marsh-light/ |
| Chains | Dad: disc golf courses near home, wind for the day he plays | `disc-golf/` | https://brooksb-lab.github.io/gift-apps/disc-golf/ |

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

## Chains courses
44 courses within about two hours' drive of home (Bellaggio, Lake Worth), from UDisc listings in Dec 2026: holes, tee sets and lengths, baskets, restrooms, rating, and a link to UDisc hole maps. Drive times are rough estimates from road miles, without traffic. Courses within an hour have a written note; the farther ones show facts only. Left out: Keiser University, Beachside Rehab and Riverview Nine (not open to the public), Virginia Key (listed as unavailable), and everything past about two hours (Melbourne, Sebring, Key Largo, Fort Myers, Punta Gorda). To add one, add an entry to `disc-golf/data.js`; `check.mjs` fails on a drive time over 130 minutes.

## Chains tournaments
`scripts/fetch-events.mjs` reads PDGA's Florida event search for the next 200 days, drops leagues, and keeps events within 15 miles of a course in the app. The event counts as at a course only when the course's name is in the event name; otherwise the app shows the city and the closest course. It runs in every deploy and writes `disc-golf/events.json` (not committed). The deploy also runs every day at about 5 am Florida time so the list stays current. If PDGA can't be reached, it keeps the list that's live. GitHub turns off scheduled runs after 60 days with no commits; a push or a manual run turns them back on.

## Weather
Chains leads with wind: speed, direction, gusts, the calmest two hours of daylight, and the best day this week near home.
Open-Meteo, free, no key. Forecast up to 15 days out, cached 3 hours. Sunrise, sunset and golden hour are worked out on the phone for any date, in the spot's own time zone.

## Run locally
```bash
scripts/dev.sh
```
Then open http://localhost:8080/marsh-light/ or http://localhost:8080/disc-golf/. With a key: `MAPS_KEY=... scripts/dev.sh`.

## Deploy
Push to `main`. The Pages workflow checks the data, writes `config.js` from the secret, and publishes `index.html`, `base/` and the app folders.

## Install on a phone
Open the live link in Safari, Share, Add to Home Screen.
