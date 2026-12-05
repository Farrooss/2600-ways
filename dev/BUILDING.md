# Building and developing (maintainers)

Players don't need any of this. Everything here is done automatically by the **Build** workflow.

## Setup

```sh
npm ci                  # set ELECTRON_SKIP_BINARY_DOWNLOAD=1 if you only need the web build
npm run serve           # play the source at http://localhost:8123/ (ES modules, no build step)
npm run build           # dist/: index.html + game.js, 2600-ways.html (single file), sw.js, icons
npm run desktop         # run the desktop app (Electron)
npm run dist:desktop    # package for the current OS into release/
npm run android         # Android project (npx cap add android first; needs JDK 21 and the Android SDK)
```

Node 24 is required by Capacitor 9.

## Tests

Serve the build on port 8123 and run the Playwright tests:

```sh
npm run build && (cd dist && python3 -m http.server 8123 &)
node tests/smoke.mjs      # every game with 1 and 4 players, random input, no errors
node tests/mechanics.mjs  # targeted rule checks
node tests/flow.mjs       # real key presses through title → join → hub → game → pause
```

## Screenshots and GIFs (docs/media)

```sh
npm run build && (cd dist && python3 -m http.server 8123 &)
node tools/capture.mjs            # all games + menus, themes grid, menu.gif, highlights.gif
node tools/capture.mjs fuel-river # one game only
node tools/banner.mjs             # banner.png and social-preview.png from the game stills
```

Needs Playwright, ffmpeg and ImageMagick. The capture script drives players with simple bots via the
`window.__w2600.bot` hook and steps frames exactly with `window.__w2600.manual = true`.
Upload `docs/media/social-preview.png` in the repository's Settings → General → Social preview.

## Packages

`package.json` → `build` configures electron-builder:

| OS | Targets |
|---|---|
| Linux | AppImage, deb, tar.gz (x64 + arm64), rpm, pacman (x64) |
| Windows | NSIS installer, portable exe (x64) |
| macOS | universal dmg + zip, ad-hoc signed (not notarised) |

The workflow renames the files to stable names (`2600-ways-<os>-<arch>.<ext>`), so the README's
`releases/latest/download/...` links keep working across versions.

## Code layout

```
index.html, css/        page shell
src/main.js             title, join, hub, pause, game over, HUD, main loop, test hooks
src/input.js            keyboard zones, gamepads, touch
src/audio.js            synthesized sound effects
src/themes.js           colour themes (every game colour comes from here)
src/game.js             base class: team lives, respawns, difficulty presets, particles
src/games/*.js          one file per game, listed in src/games/index.js
scripts/build.mjs       bundles into dist/
electron/               desktop wrapper
tests/                  Playwright smoke, mechanics and menu-flow tests
tools/                  screenshot/GIF capture and banner rendering
docs/                   player documentation (install, guide, controls, FAQ, one page per game)
dev/                    maintainer notes (this folder)
```

To add a game, add a file to `src/games/` that exports `{ id, title, genre, blurb, controls, icon, Game }`,
register it in `src/games/index.js`, add `docs/games/<id>.md` and a bot in `tools/capture.mjs`.
