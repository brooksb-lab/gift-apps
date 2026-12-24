# Marsh Light: start here

Mom's app: wildlife and bird photography in Florida. As of Thu Dec 24 2026. Update this file whenever something here changes.

The repo rules in `../CLAUDE.md` and the reference in `../README.md` apply too. The sister app is Chains, Dad's, in `../disc-golf/`.

## Goal
- Finished and on Mom's iPhone by Christmas morning, Dec 25 2026.
- No Tuesday freeze. Brooks dropped it: work can continue up to Christmas morning. Latest direction: finish everything in both apps today, Dec 20.
- A useful tool that is also fun and premium to touch, and that builds a record of what she does so later versions can suggest better outings.

## Who it's for
Mom. She photographs birds and wildlife around home (Bellaggio, Lake Worth) and across Florida. She uses it outdoors, in bright sun, often with weak signal. Nothing should need explaining.

## Decisions (Brooks's, don't reopen)
- Web app on the iPhone Home Screen. No App Store, no TestFlight, no push. No accounts.
- One repo (`brooksb-lab/gift-apps`, public), one shared `base/`, one folder per app, one GitHub Pages deploy. Keep it that way.
- Google Maps replaced the drawn map from v1. Home is Bellaggio, not West Palm Beach.
- Backup comes out of the tab bar and is tucked away. Goals takes its place.
- Goals are Pokemon Go style: a season or a trip, with badges for photos of birds, animals and other subjects. Everything must be original.
- The mini game follows Angry Birds gameplay, but for bird photography. That is Golden Hour. It replaced an earlier bird quiz.
- Bird identification lives in the Birds tab and runs on her phone.
- More save types: restaurants, points inside a wetland, nests (including abandoned buildings), sea turtles, launches, trains, anything interesting in Florida.
- Add a place by name through Google Places, then show bird data for it.
- Design: much more premium, less template. Premium motion and interaction throughout.
- The photo mark ("I got the photo") stands in for real photos in badges. Photo storage needs Firebase's paid plan.
- Newsfeed (Brooks asked Dec 20): best sources with working free feeds, recent and relevant only, in this app's style. Headlines, one line, the source's own picture and a link. Never the article text, and no working around sites that block automated readers.
- Second design push (Brooks asked Dec 20): more striking and cutting edge, less generic, premium motion everywhere, better icons, and the mini games in 2.5D or 3D. The UI stays utilitarian: no look or motion may slow a task or hurt reading in the sun.
- Add and edit forms must be smarter, clean and minimal. No walls of chips: the place type is one row, filled in from the name picked.
- Mark: a heron in silhouette in front of a low sun, the whole bird inside the sun's circle (Brooks's rule). Wordmark in Apple's New York (`ui-serif`, Source Serif 4 as the web fallback) with the sun as the dot on the i. Brooks dropped Gloock Dec 20: too hard to read. All serif text uses the same stack, weight 600.

Choices Claude made, open to change: news sources and placement; hunting and court stories left out of the news; iNaturalist alongside eBird; 332-species list from Palm Beach County; backup code of three words plus four digits.

## Motion mockup build (Dec 24, v33 to v35). This overrides older notes below
Brooks approved the motion mockup and said to build it.
- Palette: eggplant (`--pri`) and lagoon (`--accent`), gold only for golden hour. Light and dark follow the phone. Opening: the heron drinks and a flock crosses, drawn at 12 a second.
- The bar on the map is `base/wx.js` and `base/wx.css`, shared: 5 AM to 9 PM, drag for any hour, arrows for the day before or after, tap the day name for a strip of days (7 back, 15 ahead), Now to come back. Data is Open-Meteo, kept an hour under `ml:wx`. The second line never wraps. The sky color follows the day's real sun (`sky.js`). Rain on the map is a grid of 42 forecast points for that day, weighed by its odds (`ml:wx:g:<date>`, kept two hours). Turn it off under map options (`ml:rain`).
- The + closes and opens like a shutter, then the menu comes up.
- Tabs: Map, Subjects, Calendar, Gear. Subjects keeps the id `birds` in the code (`sightings.js`). Its filters are All, Birds, Wildlife, Scenic and Launches. Goals sit inside All: `#goals` is drawn by `goals.js`, and `MLSight.show('all', '#goals')` opens them. The Backup cloud is at the top of Subjects.
- Scenic times are worked out from the sun at each place. Launches are the real list.
- Gear (`gear.js`): packing list for the next outing, one record per thing in the `gear` collection, so Backup and files carry it. `_list` marks that she has started her own list. Gear links are Amazon searches, no affiliate tags and no picks.
- Nearby cards (v35): the ten closest places to home along the bottom of the map, thumbs from the same photo as the card. Cards row, place photos, the small satellite map and the title bar are `base/cards.js` and `base/cards.css`.
- Photo headers (v35): each Florida spot shows a bird or animal from `SHOTS` in `data.js`, with its iNaturalist credit. Out-of-state spots and places added by name use a Google Places photo with its author and "Google Maps" (needs signal; Google doesn't allow storing them). Nests and points in the wild are never looked up. The painted sky stays as the fallback.

## Live now (Dec 20)
Link: https://brooksb-lab.github.io/gift-apps/marsh-light/
Tabs: Map, Birds, +, Calendar, Goals.
- **Native look (Dec 20, v26 Marsh / v31 Chains):** Brooks approved the proposal page (`brand-preview/proposal/`). Paper palette, a floating glass tab capsule with a sliding lens and icons that fill when on, the + as its own circle, glass map buttons and header line. Light and dark follow the phone (`prefers-color-scheme`): tokens in the theme.css `native look` block, dark map styles via `darkStyles` in `B.createMap`, `B.dark()`/`B.onDark()` in `base/dock.js`. Chat editing and the 3D games are paused by Brooks; don't build them unless he asks again.
- **New chrome (Dec 20, v25):** a sky across the top of the map that follows the real sun at home (drag it to see the light at any hour, tap for today's light; in-season pins glow in golden light; messages and Undo show there). A full-width bar at the bottom with water bars under the tab and an iris + button, that turns into the + menu (Add a place, Plan an outing, Identify a bird, Log a sighting) or a card's main buttons. Spot cards open on a heron-in-the-sun scene and drag between half and full. Fine-line icon set in `sky.js`. Forms are one field first, then quiet rows (`B.findForm`, `B.placeForm` in `../base/dock.js`); the sighting form has the shutter for "I got the photo". Map options (near home, Florida, country, in season, satellite) sit behind the layers button.
- **Map:** 52 built-in spots, season colors, pin groups that zoom in, searchable spot list with kind filters, and the sky on top with the next golden light.
- **Spot card:** a painted sky that follows the real time of day, best months, photo tip, today's weather and rain chance, NOAA tides at 15 coastal spots, recent eBird reports with photos, iNaturalist sightings nearby, her own sightings, directions, Plan an outing, Set photo goals.
- **Add a place:** name search, "I'm here now" or drop a pin. Kinds: wildlife spot, point in the wild, nest, sea turtles, launch viewing, trains, restaurant, something else (anything interesting in Florida).
- **Birds tab:** Identify a bird, log a bird, an animal or something else with "I got the photo" (saves that hour's weather), life list with photos, arriving and leaving birds by month.
- **Field news:** a photo strip on the Birds tab, See all opens the feed: search, Florida, Birds, Launches and Photography filters, a source picker and sort. Up to 40 stories, mostly from the last 45 days. This week's Florida story leads. Headlines stay readable offline; pictures need signal.
  - Florida: WLRN, WUSF and WGCU public radio environment desks (wildlife stories only), Everglades National Park.
  - Birds: Audubon (national and Florida, not other states), BirdWatching, American Birding Association (has the weekly Rare Bird Alert).
  - Photography: PetaPixel, Photography Life, Fstoppers, DPReview (wildlife and long lens stories only).
  - No usable feed on Dec 20: All About Birds (Cornell), Audubon Florida, FWC, Tropical Audubon, Audubon Everglades (nothing since 2022), ABC Birds.
- **Bird ID:** offline after one visit to the Birds tab with signal (about 7 MB). In a test on 200 local photos the first guess was right 153 times, and the bird was in the top three 171 times. Birds only.
- **Goals** (`goals.js`): four seasons with 12 targets each, three weekly challenges, trip lists, 32 badges. The cloud button there opens Backup: private code, file export and import, build version.
- **Calendar:** first light and golden hour card, outings, festivals through May 2027, 16-day forecast, Cape launches.
- **Golden Hour** game, from Play on the map.
- Refresh every 6 hours (about 5 am, 11 am, 5 pm, 11 pm Florida time): eBird, launches and news. Launches load again when she comes back after 2 hours.

Old sightings have no `kind` or `shot` and must keep working: no `kind` means bird, no `shot` means no photo.

Firestore refuses any collection or overlong field that `../firestore.rules` doesn't list, and that breaks backup. Change the rules and deploy them before shipping a new collection: `firebase deploy --only firestore:rules --project parentos-517905`.

Tested Dec 20 in Safari's engine at 375 px: logging all three kinds, season and badge progress, badge moments, trip create, edit, reload, remove and undo, old data, export and import, a backup round trip to a second device, offline restart, reduced motion, the live map and eBird cards.

## Plan through Dec 25
| Day | Work |
|---|---|
| Sun Dec 20 | Done: eBird, Goals, the design pass, newsfeed, audit fixes (clock area, opening animation, Something else, map names, Goals birds), rules, live and offline checks, phone setup notes. |
| Next, in this order (Brooks said go Dec 20) | 1. Done: new mark, icon and wordmark. 2. Done (v25): the new chrome, icons and smarter forms from the UI mockup. 3. One motion system across every screen. 4. Golden Hour in 3D: same pull-back-the-camera shot, levels and stars. The current game stays until the 3D one passes on a real iPhone. |
| Mon Dec 21, Tue Dec 22 | Finish the list above by Monday night. Reinstall the Home Screen icon once, after the new icon is live, then check the clock area from the Home Screen first (below). Read the news each morning after the 5 am refresh and drop any source or word that brings in the wrong stories. Brooks tests about 20 minutes on a real iPhone, game speed included. Tuesday is for what that finds. |
| Wed Dec 23 | Brooks travels and the Mac goes too, so work can continue. Before leaving: open the app with signal, including the Birds tab, then try airplane mode. |
| Thu Dec 24 | Fix what the phone test found. Full test again. |
| Fri Dec 25, morning | Small fixes only. Put the app on Mom's phone. |

If it runs long, cut in this order: photos inside badges, live train schedules, eBird outside Florida.

## Open and untested
**Never tested on a real iPhone** (needs Brooks)
- The top of the screen from the Home Screen: white clock with no fade behind it (check it reads over light pages), no gap above the tab bar or at the bottom. iOS reads that setting when the icon is added, so remove an old icon and add it again. Removing it erases that copy's data, so turn on backup or send a file first.
- Camera and photo picker, pinch, location, share sheet, Home Screen install, backup sync on a phone.

**Known gaps from the review, not built**
- "You are here" dot and a Near me sort.
- "Best bet this week" card.
- Apple Maps choice for directions. It opens Google Maps today.
- Text size that follows the phone's setting.
- Drop a pin for an exact spot tied to a parent place. Points in the wild exist but stand alone.

**After Christmas:** photos at places (Firebase paid plan), stronger photo ID through a server, drive times instead of straight miles, parking coordinates, outdoor contrast mode, festivals past May 2027, turtle walks as events, nest check-in log.

**Unconfirmed:** eBird's exact attribution and caching terms. Their terms page refused automated reading. The app credits eBird and links the terms; use is personal and non-commercial.

## Christmas setup on her phone
1. Open the link in Safari, Share, Add to Home Screen. Do this before adding anything: Safari and the Home Screen app keep separate storage.
2. Open it from the Home Screen with signal. Open Subjects once so Bird ID downloads.
3. Subjects, cloud button, turn on backup, and save the code in 1Password. Never put a code in the repo.
4. On Brooks's phone use a clean copy with no test data, then type her code inside the app. Joining uploads whatever is already on that device.

## Keys and secrets (names only)
Never put a value in the repo, in chat or in this file. Never ask Brooks to paste one.
- `MAPS_KEY`: Actions secret. Google project ParentOS, restricted by website. Places API (New) is on.
- `FIREBASE_CONFIG`: Actions secret, for cloud backup.
- `EBIRD_KEY`: Actions secret. Used only by `scripts/fetch-ebird.mjs` in the deploy, never in client code.

## Files
`data.js` spots and festivals, `app.js` map, list, cards, calendar, menu, `sightings.js` Birds tab and logging, `birdid.js` and `birdid/` Bird ID, `birds.js` species and months, `animals.js` animals, `goals.js` Goals, `splash.js` opening animation, `light.js` sun and skies, `sky.js` the sky header, icons, iris and water bars, `../base/dock.js` and `../base/dock.css` the bar, cards and forms (shared with Chains), `launches.js`, `../base/news.js` (news list, shared) with sources and filters in `../scripts/fetch-news.mjs`, `game.js` Golden Hour, `theme.css` the look, `sw.js` offline list.
- Storage prefix `ml:`, cache prefix `marsh-light-`. Collections: `places`, `plans`, `sightings`, `goals`, `gear`. Earned badges are in `ml:badges` on the phone and are worked out again from her sightings.
- Every deploy: bump the cache version in `sw.js`. New files go in its `SHELL` list.
- `launches.json`, `ebird.json` and `news.json` are made by the deploy and never committed.

## Review and plan docs
- Review, Dec 17, both apps, 24 bugs and a change list: https://claude.ai/artifact/PjmSRsGWmJEwCnKDwvX3C4. It is a Claude Doc, private to Brooks; read it with the Claude Docs connector. Most of it is done. What's left is above, and its schedule is out of date.
- The plan has no separate doc. The table above is the plan.
- Original v1 prototype: https://claude.ai/artifact/WKRCURC6ZbjQpbzujGfA51
- Prototype folder on the Mac: `~/Desktop/Files/Practice/Lab/Personal/Digital/Prototypes/Christmas Gifts/Marsh Light`

## Liquid Glass (Dec 20)
Brooks asked for real Liquid Glass. Safari cannot refract what is behind (no displacement in backdrop-filter), so `base/dock.css` builds it from light: rims, inner edge glow, a sheen that follows the tab lens, a clearer saturated blur. Press and slide on the tab bar: the lens lifts and follows the finger (`scrub()` in `base/dock.js`). The menu swells out of the + corner. No tilt tracking: on iPhone it needs a motion-permission prompt.

## First open: setup and tour (Dec 20)
- `base/intro.js` draws both; the pages and tour stops live in `runSetup()` and `startTour()` in `app.js`. Styles are at the end of `base/dock.css`.
- Setup runs once, in the Home Screen app only (a Safari tab on an iPhone gets the Home Screen tip instead, since the two keep separate data). It's skipped, and marked seen, if there's already saved data. The flag is `ml:intro`.
- Setup never resets anything. The backup page only turns backup on when tapped.
- Replay: Backup sheet, under Help: "Show me around" (tour) and "Run setup again".
- If a tour stop's element is renamed or removed, the stop is dropped silently. Keep the selectors in `startTour()` in step with `index.html`.

## AI console (Dec 24)
Ask button on every tab: on the map it sits above the nearby cards on the left, on the other tabs it is the round button at the top right, beside the title. Hidden while a card or form is open. `ai.js` here (what it sees and the checks on each proposal), `../base/ai.js` and `../base/ai.css` (the chat, Save, undo and redo, history), `../base/ai-tools.js` (the only tools allowed, shared with the relay in `../worker/`). See the AI console section of `../README.md`. Nothing saves without Save or a typed yes. Add a tool in `ai-tools.js` and a handler in `ai.js` together; `check.mjs` fails otherwise. Needs Brooks's key in the relay before questions work; undo, redo and history work without it.

## Share plan (Dec 24)
Brooks asked for this: parents send friends a plan, a Google Maps location plus a light, clear PDF, through the share sheet into iMessage. Friend access may come later.
- An outing card has a Share plan row (in `openPlan()`). One tap opens the share sheet with a one-page PDF and a message: the day, time and place, then a Google Maps link.
- The PDF is made in `../base/share.js` while the card is open (iOS opens the share sheet only straight from a tap). It is drawn on a canvas in the app's light colors and fonts, read from the top-level `:root` rules of `theme.css`, so it follows any new palette and stays light in dark mode. Half-letter page: icon and app name, day and time, place, note, weather card (forecast, the planned hour, sun, plus an app line), Open the map and Directions buttons that are real links in the PDF.
- Plans have an optional `time` (`time`, HH:MM). Old plans without it still work.
- With no file sharing (some desktop browsers), the PDF downloads and the message is copied.

## Dec 17 ideas (built Dec 24, PR "Dec 17 ideas")
- **Nest log:** `nests.js`. On her own nests (kind `nest`), "Log a visit" saves the day, the stage (building, eggs or sitting, chicks, big young, fledged, empty), how many and a note. Visits live on the place record as `visits`, so backup and Send to Brooks carry them with no new collection. The card works out when to go back from typical incubation and fledging times per bird (osprey, eagle, owls, hawks, stork, herons), says it's a rough guess when the bird isn't set, and offers "Plan the next visit". The latest visit sets the place's Active or Empty.
- **Rain alert:** `../base/rain.js`. The window is three hours from the outing's time, or daylight with no time. When rain or storms are likely in that window within 7 days, a pill shows on the map and a line on the outing; new rain also gets a toast. No push: it looks on open, on return and every 30 minutes. Seen and hidden alerts are in `ml:rain`.
- **Weather Service warnings:** for outings up to 3 days out, the rain alert also checks the National Weather Service's active alerts at the spot (api.weather.gov, free, no key, US only, kept 15 minutes in `nws:`). Flood, storm, wind, fog, tropical and rip current warnings make the pill and a "Weather warning" line, with the warning's name and end time only.
- Styles are in `../base/extras.css`.
