# 2600 Ways to Feel Nostalgic — notes for Claude

Read README.md and docs/PROGRESS.md (state, open items, next steps; keep it current) first. A 20-game arcade collection, vanilla JS + Canvas 2D, no runtime dependencies.

- Never use the names, characters, art, sounds or level layouts of real existing games, and
  never mention the old console brand. Every game is an original take on a genre.
- Each game is one file in `src/games/`, extends `Game` from `src/game.js`, and must work for
  1–4 players in co-op at all five difficulties. Colours come only from the theme palette
  (`this.pal`), never hard-coded hex.
- Logical screen is 640x360; the HUD takes the top 22 px (`TOP`).
- Dev: `npm run serve` (source, ES modules). Build: `npm run build` → `dist/`.
- Test before pushing: start a server on :8123 and run
  `NODE_PATH=$(npm root -g) node tests/smoke.mjs`, `tests/mechanics.mjs` and `tests/flow.mjs`
  (in cloud sessions Playwright is preinstalled globally; don't install another copy).
- CI (`.github/workflows/build.yml`) builds web, Linux AppImage, Windows portable exe, macOS dmg
  and an Android debug APK. Tag `v*` to make a release.
