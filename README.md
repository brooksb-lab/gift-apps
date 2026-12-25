# gift-apps

Christmas 2026 web apps for Brooks's parents, added to the iPhone Home Screen. One shared base, styled per app. Each app is its own site with its own icon, Home Screen name, storage and offline cache. No App Store, no TestFlight, no push.

| App | For | Folder | Live |
|---|---|---|---|
| Marsh Light | Mom: wildlife and bird photography spots | `marsh-light/` | https://brooksb-lab.github.io/gift-apps/marsh-light/ |
| Chains | Dad: disc golf courses near home, wind for the day he plays | `disc-golf/` | https://brooksb-lab.github.io/gift-apps/disc-golf/ |

## Layout
- `base/`: shared code. `core.js` (sheet, tabs, toast, dates, share/import files), `store.js` (saved on the phone, export/import, cloud sync hook), `gmap.js` (Google Maps with HTML pins), `weather.js` (forecast + sunrise/sunset), `news.js` (news list), `sw-core.js` (offline), `base.css` (layout, themed by CSS variables).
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
- "Send to Brooks" (cloud button on Goals or Career, and the list) makes one `.json` file through the iPhone share sheet.
- "Bring in a Marsh Light file" on any copy merges a file in. Brooks uses this on his copy.
- Cloud backup (`base/cloud.js`): Firebase Firestore in the ParentOS Google Cloud project (`parentos-517905`, database `(default)` in nam5, web app `gift-apps`). No accounts. Turning on backup makes a private code like `heron-maple-cove-4729`; data lives at `spaces/<app>-<code>/<collection>/<id>`. Any device with the code (a link with `?k=CODE`, or typed once) sees and edits the same data, so a new phone, the car and Brooks's phone all match. What's on the phone uploads first, then changes sync both ways, newest edit wins.
- Rules are in `firestore.rules` (deploy: `firebase deploy --only firestore:rules`). Nothing can list spaces, so the code is the key. The Firebase web config reaches the site only through the `FIREBASE_CONFIG` Actions secret; with no config the backup section stays hidden.
- Notes: every place, course, disc, bird and Gear item card has a Notes box (`B.notes` in `base/cards.js`). It saves as they type into the `notes` collection (disc notes stay on the disc's own `note`), so the file export and cloud backup carry it. The cloud copy needs the `notes` rule in `firestore.rules` deployed.
- Brooks's copy: open the app with the parent's link. Use a clean copy (no test data), because joining uploads what's already on that device.

## Add a place by name
The name field in Marsh Light's "Add a place" and Chains' "Add a course" searches Google Places API (New) as she types, closest to home first (`base/places.js`). Picking a result fills in the name, town, address and exact spot; restaurants also keep the phone and website. It runs through the Maps JavaScript library with the same `MAPS_KEY`, so if the key has API restrictions, "Places API (New)" must be on its list. Each search plus pick is one billed session. With no key or no signal the field is plain text and "I'm here now" or "Set on map" still work.

## Marsh Light place kinds
A saved place has a `kind`: wildlife spot (default, and every place saved before kinds), point in the wild, nest (whose, where: tree, platform, abandoned building, ground; active or empty), sea turtles (months preset March to October), launch viewing, trains, restaurant. Kinds show as emoji pins and filter chips in the list. Old places need no migration: no `kind` reads as a wildlife spot.

## Cape launches
`scripts/fetch-news.mjs <app>` reads public RSS and Atom feeds in every deploy and writes `<app>/news.json` (not committed). Sources, filters and limits are at the top of the script. A source that can't be reached keeps its stories from the live list. No keys. The feed page (`B.news.view` in `base/news.js`) has search, topic filters, a source picker and sort (newest, oldest, by source). Marsh Light's Launches topic is Spaceflight Now, Florida pads only.

`scripts/fetch-launches.mjs` reads upcoming launches from Cape Canaveral and Kennedy (The Space Devs Launch Library 2, free, no key) in every deploy and writes `marsh-light/launches.json` (not committed). If the API can't be reached, it keeps the live list. Launches show on the Marsh Light calendar, on her launch-viewing places, and in a card with public viewing spots and "Plan to watch".

## Marsh Light goals and eBird
- Goals (`marsh-light/goals.js`): 12 photo targets per season, three weekly challenges, trip lists and 32 badges, all worked out from her sightings. A sighting has a `kind` (bird, animal, other; none means bird) and `shot` when she got the photo. `check.mjs` fails if a season target isn't in `birds.js` or `animals.js`.
- eBird: `scripts/fetch-ebird.mjs` uses the `EBIRD_KEY` Actions secret in every deploy to write `marsh-light/ebird.json` (not committed): hotspots near her spots and what was reported there lately. The key never reaches the site. If eBird can't be reached, it keeps the live list.
- `scripts/make-animals.mjs` and `scripts/fill-photos.mjs` are run by hand to rebuild the animal list and find openly licensed photos.

## Chains courses
44 courses within about two hours' drive of home (Bellaggio, Lake Worth), from UDisc listings in Dec 2026: holes, tee sets and lengths, baskets, restrooms, rating, and a link to UDisc hole maps. Drive times are rough estimates from road miles, without traffic. Courses within an hour have a written note; the farther ones show facts only. Left out: Keiser University, Beachside Rehab and Riverview Nine (not open to the public), Virginia Key (listed as unavailable), and everything past about two hours (Melbourne, Sebring, Key Largo, Fort Myers, Punta Gorda). To add one, add an entry to `disc-golf/data.js`; `check.mjs` fails on a drive time over 130 minutes.

## Chains tournaments
`scripts/fetch-events.mjs` reads PDGA's Florida event search for the next 200 days, drops leagues, and keeps events within 15 miles of a course in the app. The event counts as at a course only when the course's name is in the event name; otherwise the app shows the city and the closest course. It runs in every deploy and writes `disc-golf/events.json` (not committed). The deploy also runs every 6 hours (about 5 am, 11 am, 5 pm and 11 pm Florida time) so the lists stay current. If PDGA can't be reached, it keeps the list that's live. GitHub turns off scheduled runs after 60 days with no commits; a push or a manual run turns them back on.

## Dad's PDGA profile
`scripts/fetch-player.mjs` reads his public PDGA page (number from the `PDGA_NUMBER` repo variable) in every deploy and writes `disc-golf/player.json` (not committed): current rating and its date, membership, career events and wins, and events he's signed up for. Career shows the rating; an event he's signed up for on PDGA counts as I'm playing. If the page can't be read, the live file is kept.

## Weather
Chains leads with wind: speed, direction, gusts, the calmest two hours of daylight, and the best day this week near home.
While a place or course card is open, the weather bar shows that place (its name on the bar) and goes back to home when the card closes (`B.wx.focus` in `base/wx.js`). A tap on the bar opens the full weather card (`B.wxSheet`): now, the next 24 hours with sunrise and sunset, 10 days, and tiles for feels like, wind, rain, UV, humidity, pressure, visibility, clouds, sun and moon. Marsh Light puts light, a birding read and tides first; Chains puts wind for throwing and course conditions first.
Open-Meteo, free, no key. Forecast up to 15 days out, cached 3 hours. Sunrise, sunset and golden hour are worked out on the phone for any date, in the spot's own time zone.

## AI console (Ask)
An Ask button (bottom left) opens a small chat in both apps. Mom or Dad types, or uses the keyboard's mic, and it proposes changes to their own data: sightings, places, outings, notes (Marsh Light); discs, rounds, places, notes (Chains). It can also plan with the weather, light and wind the app already has.
- What it sees: the screen it was opened from (tab, and the open card's title and text), today's forecast and light near home, the place or course list, their recent entries, and its own change history. Built in `context()` in `<app>/ai.js`.
- What it may do: only the tools in `base/ai-tools.js`. No deletes, no settings, no backup. The phone checks every proposal again in `build()` in `<app>/ai.js`, shows a before and after, and saves nothing until they tap Save or type yes. Built-in spots and courses can't be changed.
- Undo and redo: every saved change goes in a history kept on that phone (`ml:ai:v1`, `dg:ai:v1`), with Undo per change in the history view (clock button), and by typing "undo", "undo 3", "redo" or "history". These work with no signal and with no relay. The history is not in the cloud backup.
- The relay: `worker/`, a Cloudflare Worker that holds the Anthropic key as the secret `ANTHROPIC_API_KEY`. The key is never in the repo, the apps or chat. It answers only the two apps' origins, sends only the fixed tools, counts its own spend and stops for the month at `CAP_USD` ($10), and allows 60 asks per phone per day. The model is `MODEL` in `worker/wrangler.toml`. Set a monthly spend limit on the key's workspace in the Anthropic Console too; that is the hard stop.
- Photos and links: the camera button sends one photo (shrunk to 1280 px JPEG on the phone) with the message, and a link in the message turns on the server-side web fetch tool for that ask, so it can add gear (Marsh Light, `add_gear`) or a disc (Chains) from a picture or a listing. A change to `base/ai-tools.js` or `worker/` reaches the relay only after `cd worker && npx wrangler deploy`.
- Setup, once, on the Mac: `cd worker && ./setup.sh`. It signs in to Cloudflare, makes the usage store, asks for the key in the terminal, deploys, and sets the GitHub Actions variable `AI_RELAY` so the next deploy writes the relay's address into `config.js`. With no `AI_RELAY`, the console still opens and undo, redo and history work; questions get a line saying it isn't switched on yet.
- Tests: `cd worker && npm install && npm test` (the relay, offline, with a fake API). `scripts/check.mjs` checks that every tool has a handler and no tool deletes.

## Run locally
```bash
scripts/dev.sh
```
Then open http://localhost:8080/marsh-light/ or http://localhost:8080/disc-golf/. With a key: `MAPS_KEY=... scripts/dev.sh`.

## Deploy
Push to `main`. The Pages workflow checks the data, writes `config.js` from the secret, and publishes `index.html`, `base/` and the app folders.

## Install on a phone
Open the live link in Safari, Share, Add to Home Screen. Do it before adding anything: Safari and the Home Screen app keep separate storage. Then open it from the Home Screen with signal (in Marsh Light, visit the Birds tab once), tap the cloud button on Goals or Career, and turn on backup. Save the code in 1Password.

## Bird ID (Marsh Light)
`marsh-light/birdid.js` identifies birds on the phone, with no key and no server. `marsh-light/birdid/` holds Google's iNaturalist bird model (google-coral/test_data, Apache 2.0) and the TensorFlow Lite web engine (@tensorflow/tfjs-tflite 0.0.1-alpha.10, Apache 2.0). Guesses are weighed by `birds.js`. If `birds.js` is refreshed, rerun `scripts/make-bird-labels.mjs`. If any file in `birdid/` changes, bump `marsh-light-birdid-1` in both `birdid.js` and `sw.js`, or phones keep the old copy.

## Brand preview
`brand-preview/` is a page for Brooks to judge the proposed marks and opening animations on a phone: https://brooksb-lab.github.io/gift-apps/brand-preview/. It is separate from both apps. After the marks are in the apps, ask Brooks about removing it.
`brand-preview/ui/` is the same idea for the UI chrome of both apps: working mockups with sample data that play themselves. https://brooksb-lab.github.io/gift-apps/brand-preview/ui/
