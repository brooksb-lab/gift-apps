# gift-apps: rules for Claude

Read `README.md` first.

- Deadline: both apps on Mom's and Dad's phones by Dec 25 2026.
- No build step. Plain HTML, CSS and JS, loaded as scripts. Keep it that way.
- Shared code goes in `base/`. App look goes in `<app>/theme.css`; app logic and data in `<app>/`. Don't put app-specific logic in `base/`.
- The Maps key never goes in the repo or in chat. It reaches the site only through the `MAPS_KEY` Actions secret.
- All apps share the origin `brooksb-lab.github.io`, so every localStorage key and cache name is prefixed per app (`ml:`, `marsh-light-`; `dg:`, `disc-golf-`).
- Run `node scripts/check.mjs` before pushing. Test at phone width (375 px).
- Never drop a user's saved data. Storage format changes need a migration in `base/store.js`.
- Both apps draw behind the iPhone clock (`black-translucent`). The fade is `body::after` in `base/base.css`; anything pinned to the top must clear `--top`.
- The opening animations draw on a canvas: player in `base/splash.js`, scene in `<app>/splash.js`. Don't go back to animated SVG there, Safari cuts moving shapes at the SVG's edge. A tap skips, Reduce Motion shows the finished picture.
- The mark is `<app>/icons/icon.svg`. The PNGs are made from it with `rsvg-convert`; `icon-mask.png` is the same at 80% for Android.
- One side inset: `--in` in `base/base.css` (18px on pages, 20px in sheets). Titles, labels, cards, captions and the first card of a sideways row all start on it, so don't add 2px nudges. Sideways rows use `margin:0 calc(var(--in)*-1);padding:0 var(--in)` to run edge to edge, and `align-items:flex-start` so short captions don't drop a card.
