# Chains: start here

Dad's app: disc golf. The folder is `disc-golf/`, the app is called Chains. As of Sun Dec 20 2026. Update this file whenever something here changes.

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

Choices Claude made, open to change:
- The name Chains. It is easy to change.
- No copying of UDisc pages: no public feed and their terms don't allow it. Pars are learned from what Dad enters at each course. Course cards link to UDisc.
- Career levels, titles, XP and the 18 badges.
- Tee Off, nine holes with his own discs' flight numbers in live wind. Brooks left Dad's game open ("should be something idk what").

## Live now (commit e507454)
Link: https://brooksb-lab.github.io/gift-apps/disc-golf/
Tabs: Courses, Events, +, Career, Bag.
- **Courses:** 44 courses, longest drive 124 minutes. Map with pin groups, list by drive time, favorites, add a course by name.
- **Course card:** holes, tees, lengths, baskets, rating, wind today with gusts and the calmest two hours, Send to Tesla, directions, UDisc link.
- **Scorecard:** hole by hole, up to 3 friends with him, pars remembered per course, 9 or 18 at 9-hole courses, Par, Birdie and Bogey buttons, Finish asks about empty holes, birdie, ace and personal best moments.
- **Events:** Florida tournaments from PDGA and Disc Golf Scene, filters by drive time, "I'm playing", countdown, map pins. Calendar and the week's wind are behind the second button.
- **Career:** level and XP, stats, 18 badges, tournament results found by his PDGA number or logged by hand, best per course, record against friends. Cloud button opens Backup.
- **Bag:** discs by type, flight numbers and drawn flight paths, in the bag or on the shelf, Lost it, Infinite Discs links.
- **Tee Off** game with putting practice, from Play on the map.
- Daily refresh about 5 am Florida time: tournaments and his results.

## Built on Brooks's Mac, not live or committed yet (Dec 20)
If the + menu in your checkout has no "Keep score", this work has not been pushed. Don't rebuild it: ask Brooks, or work on the Mac.
- **Design pass:** a drawn fairway on each course card, wind pill on the map, new + menu with Keep score, splash, new motion in `base/`. First screenshots look right. Interaction is still to be tested.
- It ships together with Marsh Light's Goals work, because both use the same `base/` changes. The new Firestore rules must be deployed first: `firebase deploy --only firestore:rules --project parentos-517905`.

## Plan through Dec 25
| Day | Work |
|---|---|
| Sun Dec 20 | Finish and test the design pass, push, check live, test offline. Write phone setup notes. |
| Mon Dec 21, Tue Dec 22 | Overflow and polish. Brooks tests about 20 minutes on a real iPhone. |
| Wed Dec 23 | Brooks travels and the Mac goes too, so work can continue. Before leaving: open the app with signal, then try airplane mode. |
| Thu Dec 24 | Fix what the phone test found. Full test again. |
| Fri Dec 25, morning | Small fixes only. Put the app on Dad's phone. |

If it runs long, the finest design touches go first.

## Open and untested
**Test before calling it done**
- Every screen and gesture after the design pass, at 375 px.
- The map fix for opening on the whole world, on the live site.
- Offline restart with the new build.

**Never tested on a real iPhone** (needs Brooks)
- Share sheet and Send to Tesla with the Tesla app, the Tesla browser, flick strength in the game, location, Home Screen install, backup sync on a phone.

**Known gaps from the review, not built**
- Keep the screen awake while scoring.
- A "round in progress" chip to get back to a round.
- "You are here" dot, and a search box in the course list.
- Text size that follows the phone's setting.

**Open question for Brooks:** does Dad already keep score in UDisc? If so, an import of his exported rounds is the first job after Christmas.

**After Christmas:** UDisc round import, outdoor contrast mode, discs carried per round, more South Florida events as they get posted.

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
`data.js` courses, `discs.js` disc library, `app.js` everything else on screen, `tee.js` Tee Off, `game.js` putting, `theme.css` the look, `sw.js` offline list.
- Storage prefix `dg:`, cache prefix `disc-golf-`. Collections: `favs`, `courses`, `rounds`, `discs`.
- Every deploy: bump the cache version in `sw.js`. New files go in its `SHELL` list.
- `events.json` and `results.json` are made by the deploy and never committed.

## Review and plan docs
- Review, Dec 17, both apps, 24 bugs and a change list: https://claude.ai/artifact/PjmSRsGWmJEwCnKDwvX3C4. It is a Claude Doc, private to Brooks; read it with the Claude Docs connector. Most of it is done. What's left is above, and its schedule is out of date.
- The plan has no separate doc. The table above is the plan.
- Prototype folder on the Mac: `~/Desktop/Files/Practice/Lab/Personal/Digital/Prototypes/Christmas Gifts/Disc Golf`
