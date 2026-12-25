# gift-apps: rules for Claude

Read `README.md` first.

- Deadline: both apps on Mom's and Dad's phones by Dec 25 2026.
- No build step. Plain HTML, CSS and JS, loaded as scripts. Keep it that way.
- Shared code goes in `base/`. App look goes in `<app>/theme.css`; app logic and data in `<app>/`. Don't put app-specific logic in `base/`.
- The Maps key never goes in the repo or in chat. It reaches the site only through the `MAPS_KEY` Actions secret.
- All apps share the origin `brooks-gifts.vercel.app` (Vercel; the old GitHub Pages address redirects there), so every localStorage key and cache name is prefixed per app (`ml:`, `marsh-light-`; `dg:`, `disc-golf-`).
- Run `node scripts/check.mjs` before pushing. Test at phone width (375 px).
- Never drop a user's saved data. Storage format changes need a migration in `base/store.js`.
- Both apps draw behind the iPhone clock (`black-translucent`). No fade or blur behind the clock (Brooks had it removed Dec 24). Anything pinned to the top must clear `--top`; use `--head`. Anything pinned to the bottom subtracts `--vgap`, the strip iOS sometimes leaves off a Home Screen app (measured in `base/dock.js`).
- The opening animations draw on a canvas: player in `base/splash.js`, scene in `<app>/splash.js`. Don't go back to animated SVG there, Safari cuts moving shapes at the SVG's edge. A tap skips, Reduce Motion shows the finished picture.
- The mark is `<app>/icons/icon.svg`. The PNGs are made from it with `rsvg-convert`; `icon-mask.png` is the same at 80% for Android.
- Spacing lives in one place, `base/grid.css`, linked last in both apps. Theme files set color, type and corners, not margins. Steps of 4: 4, 8, 12, 16, 24, 32. One side margin, `--m` (16px), for the map bar, buttons, cards, tab bar, pages and sheets, so don't add 2px nudges. Tuned on an iPhone 17 Pro Max from the Home Screen (440 x 956, `--top` 62, `--bot` 34); same numbers on every size. From 760px wide it is the same column, centered. Sideways rows use `margin:0 calc(var(--in)*-1);padding:0 var(--in)` and `align-items:flex-start`.
