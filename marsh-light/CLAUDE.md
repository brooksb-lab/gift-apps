# Marsh Light: start here

Mom's app: wildlife and bird photography in Florida. As of Sun Dec 20 2026. Update this file whenever something here changes.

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

Choices Claude made, open to change: iNaturalist alongside eBird; 332-species list from Palm Beach County; backup code of three words plus four digits.

## Live now (commit e507454)
Link: https://brooksb-lab.github.io/gift-apps/marsh-light/
- **Map:** 52 built-in spots, season colors, pin groups that zoom in, spot list with kind filters.
- **Spot card:** best months, photo tip, today's weather and rain chance, NOAA tides at 15 coastal spots, recent eBird reports, iNaturalist sightings nearby, her own sightings, directions, Plan an outing.
- **Add a place:** name search, "I'm here now" or drop a pin. Kinds: wildlife spot, point in the wild, nest, sea turtles, launch viewing, trains, restaurant.
- **Birds tab:** Identify a bird, log a sighting (saves that hour's weather), life list, arriving and leaving birds by month.
- **Bird ID:** offline after one visit to the Birds tab with signal (about 7 MB). In a test on 200 local photos the first guess was right 153 times, and the bird was in the top three 171 times. Birds only.
- **Calendar:** outings (add, edit, remove), festivals through May 2027, 16-day forecast, Cape launches.
- **Golden Hour** game, from Play on the map.
- **Backup tab:** cloud backup by private code, file export and import, build version.
- Daily refresh about 5 am Florida time: eBird and launches.

## Built on Brooks's Mac, not live or committed yet (Dec 20)
If `goals.js` is missing from your checkout, this work has not been pushed. Don't rebuild it: ask Brooks, or work on the Mac.
- **Goals tab** (`goals.js`): four seasons with 12 targets each, three weekly challenges, trip lists, 32 badges, badge moments. Cloud button there opens Backup.
- **Sightings** gain Bird / Animal / Something else and "I got the photo". 53 animals in `animals.js`. Old sightings have neither field and must keep working: no `kind` means bird, no `shot` means no photo.
- **Light** (`light.js`): first light and golden hour card on the calendar, a pill on the map, a sky band on spot cards.
- **Design pass:** new motion, photo cards, bird photos with open licences, new + menu, splash. First screenshots look right. Interaction is still to be tested.
- `firestore.rules` adds the `goals` collection. **Deploy the rules before this goes live**, or cloud backup fails: `firebase deploy --only firestore:rules --project parentos-517905`.

## Plan through Dec 25
| Day | Work |
|---|---|
| Sun Dec 20 | Finish and test Goals and the design pass, deploy rules, push, check live, test offline. Write phone setup notes. |
| Mon Dec 21, Tue Dec 22 | Overflow and polish. Brooks tests about 20 minutes on a real iPhone. |
| Wed Dec 23 | Brooks travels and the Mac goes too, so work can continue. Before leaving: open the app with signal, including the Birds tab, then try airplane mode. |
| Thu Dec 24 | Fix what the phone test found. Full test again. |
| Fri Dec 25, morning | Small fixes only. Put the app on Mom's phone. |

If it runs long, cut in this order: photos inside badges, live train schedules, eBird outside Florida.

## Open and untested
**Test before calling it done**
- Goals end to end: log a bird, an animal and something else; photo mark; season, week and trip progress; badge moments; create, edit and remove a trip; old data; export and import.
- `scripts/check.mjs` should fail if a season target isn't in `birds.js` or `animals.js`. Not written yet.
- The map fix for opening on the whole world, and the eBird cards, on the live site.
- Offline restart with the new build.

**Never tested on a real iPhone** (needs Brooks)
- Camera and photo picker, pinch, location, share sheet, Home Screen install, backup sync on a phone.

**Known gaps from the review, not built**
- "You are here" dot, Near me sort and a search box in the spot list.
- "Best bet this week" card.
- Apple Maps choice for directions. It opens Google Maps today.
- Text size that follows the phone's setting.
- Drop a pin for an exact spot tied to a parent place. Points in the wild exist but stand alone.

**After Christmas:** photos at places (Firebase paid plan), stronger photo ID through a server, drive times instead of straight miles, parking coordinates, outdoor contrast mode, festivals past May 2027, turtle walks as events, nest check-in log.

**Unconfirmed:** eBird's exact attribution and caching terms. Their terms page refused automated reading. The app credits eBird and links the terms; use is personal and non-commercial.

## Christmas setup on her phone
1. Open the link in Safari, Share, Add to Home Screen. Do this before adding anything: Safari and the Home Screen app keep separate storage.
2. Open it from the Home Screen with signal. Open the Birds tab once so Bird ID downloads.
3. Open Backup, turn it on, and save the code in 1Password. Never put a code in the repo.
4. On Brooks's phone use a clean copy with no test data, then type her code inside the app. Joining uploads whatever is already on that device.

## Keys and secrets (names only)
Never put a value in the repo, in chat or in this file. Never ask Brooks to paste one.
- `MAPS_KEY`: Actions secret. Google project ParentOS, restricted by website. Places API (New) is on.
- `FIREBASE_CONFIG`: Actions secret, for cloud backup.
- `EBIRD_KEY`: Actions secret. Used only by `scripts/fetch-ebird.mjs` in the deploy, never in client code.

## Files
`data.js` spots and festivals, `app.js` map, list, cards, calendar, menu, `sightings.js` Birds tab and logging, `birdid.js` and `birdid/` Bird ID, `birds.js` species and months, `launches.js`, `game.js` Golden Hour, `theme.css` the look, `sw.js` offline list.
- Storage prefix `ml:`, cache prefix `marsh-light-`. Collections: `places`, `plans`, `sightings`, and `goals` (new).
- Every deploy: bump the cache version in `sw.js`. New files go in its `SHELL` list.
- `launches.json` and `ebird.json` are made by the deploy and never committed.

## Review and plan docs
- Review, Dec 17, both apps, 24 bugs and a change list: https://claude.ai/artifact/PjmSRsGWmJEwCnKDwvX3C4. It is a Claude Doc, private to Brooks; read it with the Claude Docs connector. Most of it is done. What's left is above, and its schedule is out of date.
- The plan has no separate doc. The table above is the plan.
- Original v1 prototype: https://claude.ai/artifact/WKRCURC6ZbjQpbzujGfA51
- Prototype folder on the Mac: `~/Desktop/Files/Practice/Lab/Personal/Digital/Prototypes/Christmas Gifts/Marsh Light`
