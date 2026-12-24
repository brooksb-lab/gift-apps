# Chains: start here

Dad's app: disc golf. The folder is `disc-golf/`, the app is called Chains. As of Thu Dec 24 2026. Update this file whenever something here changes.

The repo rules in `../CLAUDE.md` and the reference in `../README.md` apply too. The sister app is Marsh Light, Mom's, in `../marsh-light/`.

## Goal
- Finished and on Dad's iPhone by Christmas morning, Dec 25 2026.
- No Tuesday freeze. Brooks dropped it: work can continue up to Christmas morning. Latest direction: finish everything in both apps today, Dec 20.
- A useful tool that is also fun and premium to touch, and that builds a record of his play so later versions can suggest better rounds.

## Who it's for
Dad. He plays near home (Bellaggio, Lake Worth), plays with friends, enters tournaments and is a PDGA member. He drives a Tesla. He uses it outdoors, in sun, one-handed between throws.

## Decisions (Brooks's, don't reopen)
- Web app on the iPhone Home Screen. No App Store, no TestFlight, no push. No accounts.
- One repo (`brooksb-lab/gift-apps`, public), one shared `base/`, one folder per app, one GitHub Pages deploy. Keep it that way.
- Courses out to about two hours from home, since he may want to explore.
- Tournaments must be easy to find, with game-style tracking.
- Backup comes out of the tab bar and is tucked away.
- Discs: a library with a link out to buy on Infinite Discs. No payment in the app.
- Send a course to his Tesla.
- A themed mini game.
- Add a course by name through Google Places.
- Design: much more premium, less template. Premium motion and interaction throughout.
- Newsfeed (Brooks asked Dec 20): best sources with working free feeds, recent and relevant only, in this app's style. Headlines, one line, the source's own picture and a link. Never the article text, and no working around sites that block automated readers.
- Dad doesn't keep score in UDisc, so there is no import to build.
- Second design push (Brooks asked Dec 20): more striking and cutting edge, less generic, premium motion everywhere, better icons, and the mini games in 2.5D or 3D. The UI stays utilitarian: no look or motion may slow a task or hurt reading in the sun.
- Add and edit forms must be smarter, clean and minimal. No walls of chips: the place type is one row, filled in from the name picked.
- Mark: a correctly shaped basket (wide band, chains falling in to the pole, straight-sided cage slightly wider than the band) with an orange disc in the chains. Wordmark drawn for the app, the disc is the crossbar of the A.

Choices Claude made, open to change:
- News sources, and News as the third button on the Events tab. Sale and shipping posts are left out.
- The name Chains. It is easy to change.
- No copying of UDisc pages: no public feed and their terms don't allow it. Pars are learned from what Dad enters at each course. Course cards link to UDisc.
- Career levels, titles, XP and the 18 badges.
- Tee Off, nine holes with his own discs' flight numbers in live wind. Brooks left Dad's game open ("should be something idk what").

## Motion mockup build (Dec 24, v37 to v40). This overrides older notes below
Brooks approved the motion mockup and said to build it.
- Palette Altgeld: Illini blue, brick and cream. Light and dark follow the phone. Opening: the throw, the drop into the chains, then the disc comes at the screen, drawn at 12 a second.
- The bar on the map is `base/wx.js` and `base/wx.css`, shared: 5 AM to 9 PM, drag for any hour, arrows for the day before or after, tap the day name for a strip of days (7 back, 15 ahead), Now to come back. Data is Open-Meteo, kept an hour under `dg:wx`. The second line never wraps. The Chains board adds flip digits for wind, a compass and an arrow for each two hours. Tap it at the current time for the calmest hours. Moving wind on the map can be turned off under map options (`dg:wind`).
- The drive-time ruler moved out of the board into the "Within 30 min" pill at the bottom left of the map.
- Nearby cards (v40): the ten closest courses by drive time along the bottom of the map. They follow the drive time and favorites filters. Cards row, place photos, the small satellite map and the title bar are `base/cards.js` and `base/cards.css`.
- Satellite header (v40): each course card opens on a satellite view of the course. It's one ordinary Google map moved from card to card, because Static Maps isn't switched on for the key. The drawn fairway stays as the fallback. "Full map" opens the big map there in satellite.
- Not built: keeping score over the course from above. There are no real tee and basket positions to draw it from.

## Live now (Dec 20)
Link: https://brooksb-lab.github.io/gift-apps/disc-golf/
Tabs: Courses, Events, +, Career, Bag.
- **New chrome (Dec 20, v28):** a dark scoreboard on top with flip-digit wind near home, the calmest hours and a drive-time ruler (10 min to 2 hrs, the far end is everything) that zooms the map and draws the reach circle. A floating bottom bar that changes with the task: tabs, the + menu, a card's main buttons, or − score + Next while scoring. Cards drag between half and full. One custom icon set in `board.js`. Forms are one field first, then quiet rows (`B.findForm`, `B.placeForm` in `../base/dock.js`). Map options (favorites, tournaments, satellite) sit behind the layers button.
- **Courses:** 44 courses, longest drive 124 minutes. Map with pin groups and a pill for the calmest two hours, searchable list by drive time, favorites, add a course by name.
- **Your places:** restaurants, disc shops, places to stay and anything else, from + then Add a place. Shown on the map, in the list, and on the card of any course within 12 miles. They are saved in the `courses` collection with a `kind`, so backup rules didn't change. A record with a `kind` is never a course: keep it out of rounds, scoring and stats.
- **Course card:** a drawn fairway, holes, tees, lengths, baskets, rating, wind today with gusts and the calmest two hours, Send to Tesla, directions, UDisc link.
- **Scorecard:** start from Keep score in the + menu or a course card. Hole by hole, up to 3 friends with him, pars remembered per course, 9 or 18 at 9-hole courses, Par, Birdie and Bogey buttons, Finish asks about empty holes, birdie, ace and personal best moments. The screen stays on while it's open, and an unfinished round shows as Back to your round on the map. Drop this round, under the holes, removes it, with Undo.
- **Events:** Florida tournaments from PDGA and Disc Golf Scene, filters by drive time, "I'm playing", countdown, map pins. Calendar and the week's wind are behind the second button.
- **News:** third button on the Events tab, with Tour and PDGA, Watch and Discs filters. Up to 40 stories, from the last 45 to 60 days. This week's tour story leads. Headlines stay readable offline; pictures need signal.
  - Tour and PDGA: PDGA, Disc Golf Pro Tour.
  - Watch: JomezPro, Disc Golf Pro Tour and Gatekeeper Media on YouTube (no Shorts by name).
  - Discs: Innova, Dynamic Discs, Infinite Discs.
  - No usable feed on Dec 20: Ultiworld Disc Golf (blocks automated readers), UDisc, Discraft, Latitude 64, Disc Golf United.
- **Career:** level and XP, stats, 18 badges, tournament results found by his PDGA number or logged by hand, best per course, record against friends. Cloud button opens Backup.
- **Bag:** discs by type, flight numbers and drawn flight paths, in the bag or on the shelf, Lost it, Infinite Discs links.
  - Infinite Discs (Dec 24): every bag row has a cart button straight to the disc's page; the disc sheet says which page it opens. `shopFor()` in `app.js` matches brand and mold loosely (case, spaces, short brand names like Lat 64, a plastic typed into the name). Not in `discs.js`: the brand's page on Infinite Discs if it's in `BRAND_PAGE` (each checked), else a web search of the store. Infinite Discs has no search page a link can open, and a plastic page that doesn't exist for that mold is a 404, so links go to the mold page and the sheet names his plastic to pick there. No affiliate tag.
- **Tee Off** game with putting practice, from Play on the map.
- Refresh every 6 hours (about 5 am, 11 am, 5 pm, 11 pm Florida time): tournaments, his results, his PDGA rating and news. The app looks again when he comes back after 2 hours.

Tested Dec 20 in Safari's engine at 375 px: a full round with a friend from + to Finish, the way back to an open round, course search, every tab, offline restart, reduced motion, the live map and events.

## Plan through Dec 25
| Day | Work |
|---|---|
| Sun Dec 20 | Done: the design pass, newsfeed, audit fixes (clock area, opening animation, saved places, map names), scoring leftovers, live and offline checks, phone setup notes. |
| Next, in this order (Brooks said go Dec 20) | 1. Done: new mark, icon and wordmark. 2. Done in both apps (Chains v28, Marsh Light v25): the new chrome, icons and smarter forms from the UI mockup. 3. One motion system across every screen. 4. Tee Off and putting in 3D: same nine holes, his discs, flight numbers and real wind. The current game stays until the 3D one passes on a real iPhone. |
| Mon Dec 21, Tue Dec 22 | Finish the list above by Monday night. Reinstall the Home Screen icon once, after the new icon is live, then check the clock area from the Home Screen first (below). Read the news each morning after the 5 am refresh and drop any source or word that brings in the wrong stories. Brooks tests about 20 minutes on a real iPhone, game speed included. Tuesday is for what that finds. |
| Wed Dec 23 | Brooks travels and the Mac goes too, so work can continue. Before leaving: open the app with signal, then try airplane mode. |
| Thu Dec 24 | Fix what the phone test found. Full test again. |
| Fri Dec 25, morning | Small fixes only. Put the app on Dad's phone. |

If it runs long, the finest design touches go first.

## Open and untested
**Never tested on a real iPhone** (needs Brooks)
- The top of the screen from the Home Screen: white clock with no fade behind it (check it reads over light pages), no gap above the tab bar or at the bottom. iOS reads that setting when the icon is added, so remove an old icon and add it again. Removing it erases that copy's data, so turn on backup or send a file first.
- The screen staying on during a round (needs a recent iOS), share sheet and Send to Tesla with the Tesla app, the Tesla browser, flick strength in the game, location, Home Screen install, backup sync on a phone.

**Known gaps from the review, not built**
- "You are here" dot.
- Text size that follows the phone's setting.

**After Christmas:** outdoor contrast mode, discs carried per round, more South Florida events as they get posted.

**Limits to respect**
- PDGA player pages block automated reading. Don't work around it. His rating is a link to PDGA; event ratings come from results.
- Disc Golf Scene allows slow automated reading. Once a day, no more.
- Drive times are estimates without traffic.

## Christmas setup on his phone
1. Open the link in Safari, Share, Add to Home Screen. Do this before adding anything: Safari and the Home Screen app keep separate storage.
2. Open it from the Home Screen with signal.
3. Career, cloud button, turn on backup, and save the code in 1Password. Never put a code in the repo.
4. On Brooks's phone use a clean copy with no test data, then type his code inside the app. Joining uploads whatever is already on that device.

## Keys and secrets (names only)
Never put a value in the repo, in chat or in this file. Never ask Brooks to paste one.
- `MAPS_KEY`: Actions secret. Google project ParentOS, restricted by website. Places API (New) is on.
- `FIREBASE_CONFIG`: Actions secret, for cloud backup.
- `PDGA_NUMBER`: Actions variable, not a secret, kept out of the code. Used by `scripts/fetch-results.mjs`.

## Files
`data.js` courses, `discs.js` disc library, `app.js` everything else on screen, `splash.js` opening animation, `board.js` scoreboard, ruler, icons and flying disc, `../base/dock.js` and `../base/dock.css` the bar, cards and forms (shared with Marsh Light), `tee.js` Tee Off, `game.js` putting, `../base/news.js` (news list, shared) with sources and filters in `../scripts/fetch-news.mjs`, `theme.css` the look, `sw.js` offline list.
- Storage prefix `dg:`, cache prefix `disc-golf-`. Collections: `favs`, `courses`, `rounds`, `discs`.
- Every deploy: bump the cache version in `sw.js`. New files go in its `SHELL` list.
- `events.json`, `results.json`, `player.json` and `news.json` are made by the deploy and never committed.
- One tournament, one row: a PDGA result and his own logged result for the same event (same id, or same day and mostly the same name) merge in Career, PDGA's numbers first. Signed up on PDGA counts as I'm playing.

## Review and plan docs
- Review, Dec 17, both apps, 24 bugs and a change list: https://claude.ai/artifact/PjmSRsGWmJEwCnKDwvX3C4. It is a Claude Doc, private to Brooks; read it with the Claude Docs connector. Most of it is done. What's left is above, and its schedule is out of date.
- The plan has no separate doc. The table above is the plan.
- Prototype folder on the Mac: `~/Desktop/Files/Practice/Lab/Personal/Digital/Prototypes/Christmas Gifts/Disc Golf`

- **Native look (Dec 20, v26 Marsh / v31 Chains):** Brooks approved the proposal page (`brand-preview/proposal/`). Paper palette, a floating glass tab capsule with a sliding lens and icons that fill when on, the + as its own circle, glass map buttons and header line. Light and dark follow the phone (`prefers-color-scheme`): tokens in the theme.css `native look` block, dark map styles via `darkStyles` in `B.createMap`, `B.dark()`/`B.onDark()` in `base/dock.js`. Chat editing and the 3D games are paused by Brooks; don't build them unless he asks again.

## Liquid Glass (Dec 20)
Brooks asked for real Liquid Glass. Safari cannot refract what is behind (no displacement in backdrop-filter), so `base/dock.css` builds it from light: rims, inner edge glow, a sheen that follows the tab lens, a clearer saturated blur. Press and slide on the tab bar: the lens lifts and follows the finger (`scrub()` in `base/dock.js`). The menu swells out of the + corner. No tilt tracking: on iPhone it needs a motion-permission prompt.

## First open: setup and tour (Dec 20)
- `base/intro.js` draws both; the pages and tour stops live in `runSetup()` and `startTour()` in `app.js`. Styles are at the end of `base/dock.css`.
- Setup runs once, in the Home Screen app only (a Safari tab on an iPhone gets the Home Screen tip instead, since the two keep separate data). It's skipped, and marked seen, if there's already saved data. The flag is `dg:intro`.
- Setup never resets anything. The backup page only turns backup on when tapped.
- Replay: Backup sheet, under Help: "Show me around" (tour) and "Run setup again".
- If a tour stop's element is renamed or removed, the stop is dropped silently. Keep the selectors in `startTour()` in step with `index.html`.

## AI console (Dec 24)
Ask button on every tab: on the map it sits above the nearby cards on the left, on the other tabs it is the round button at the top right, beside the title. Hidden while a card or form is open. `ai.js` here (what it sees and the checks on each proposal), `../base/ai.js` and `../base/ai.css` (the chat, Save, undo and redo, history), `../base/ai-tools.js` (the only tools allowed, shared with the relay in `../worker/`). See the AI console section of `../README.md`. Nothing saves without Save or a typed yes. Add a tool in `ai-tools.js` and a handler in `ai.js` together; `check.mjs` fails otherwise. Needs Brooks's key in the relay before questions work; undo, redo and history work without it.

## Share plan (Dec 24)
Brooks asked for this: parents send friends a plan, a Google Maps location plus a light, clear PDF, through the share sheet into iMessage. Friend access may come later.
- A round card (upcoming, not yet scored) has a Share plan row (in `openRound()`). One tap opens the share sheet with a one-page PDF and a message: the day, time and place, then a Google Maps link.
- The PDF is made in `../base/share.js` while the card is open (iOS opens the share sheet only straight from a tap). It is drawn on a canvas in the app's light colors and fonts, read from the top-level `:root` rules of `theme.css`, so it follows any new palette and stays light in dark mode. Half-letter page: icon and app name, day and time, place, note, weather card (forecast, the planned hour, sun, plus an app line), Open the map and Directions buttons that are real links in the PDF.
- Plans have an optional `tee time` (`time`, HH:MM). Old plans without it still work.
- With no file sharing (some desktop browsers), the PDF downloads and the message is copied.

## Dec 17 ideas (built Dec 24, PR "Dec 17 ideas")
- **MA60 filter:** the MA60 button at the end of the drive-time row on Tournaments shows only events with someone signed up in MA60 (PDGA amateur 60+). `scripts/fetch-divisions.mjs` reads PDGA event pages in each deploy (10 s apart, at most 15 a run, events within 3 hours, soon ones re-read daily, later ones weekly) and writes `divisions.json`, never committed. PDGA only lists a division once someone registers, so the filter says "signed up", not "offered". The event card lists every division signed up so far.
- **Wet courses:** rain in the last 48 hours at every course, one Open-Meteo request (kept 3 hours in `dg:wetwx`). About 1 inch reads "Likely soggy", 0.4 "May be wet". Dad's own "Floods or stays muddy" mark (`dg:muddy`, on this phone only) halves those. Shown on the course card and in the list.
- **Home courses first:** the Keep score picker puts the course he's standing on first, then his starred courses, then distance. Events at a starred course say "Your course".
- **Group scoring:** up to 6 on a card (`MAXP`), friends he's played with as one-tap chips, "+ Add a player" mid-round (they start on that hole and only owe holes from there), "leads" on the card, winner toast and ties (T2) at the end, standings and "Share the scores" on the round.
- **Rain alert:** `../base/rain.js`. For rounds and tournaments he's playing, the window is three hours from the tee time, or daylight with no time. When rain is likely in that window within 7 days, a pill shows on the map and a line on the round; new rain also gets a toast. No push: it looks on open, on return and every 30 minutes. Seen and hidden alerts are in `dg:rain`.
- **Weather Service warnings:** for plans up to 3 days out, the rain alert also checks the National Weather Service's active alerts at the spot (api.weather.gov, free, no key, US only, kept 15 minutes in `nws:`). Flood, storm, wind, fog, tropical and rip current warnings make the pill and a "Weather warning" line, with the warning's name and end time only.
- Styles for all of this are in `../base/extras.css`.
