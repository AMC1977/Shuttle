# Space Shuttle explorer

An interactive 3D Space Shuttle Discovery for a four-year-old. Rules and the
brief: `CLAUDE.md` and `docs/space-shuttle-spec.md`.

```
npm install --legacy-peer-deps
npm run build          # writes the site into public/
npx serve public       # or any static server
npm test               # Playwright suite (uses a preinstalled Playwright)
npm test -- --quick    # main paths at phone size
node patch.mjs         # check every page edit still matches once
```

- `src/index.html`: the page (HTML, CSS and the core script).
- `src/extra1.js`: parts and card words, layout search, labels.
- `build.mjs`, `patch.mjs`, `build-model.mjs`: the build.
- `media/`: files committed to the repo. Add the launch film as
  `media/launch.mp4` and the page plays it after Start; without it the page
  goes straight to the welcome sign.

3D model: NASA 3D Resources (https://github.com/nasa/NASA-3D-Resources),
Space Shuttle (D), External tank, Solid Rocket Booster and Canadarm, put
together and slimmed at build time.
