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
node tests/flow.mjs       # real key presses through title → join → hub → mode picker → game → pause
node tests/modes.mjs      # every game's modes; every versus game ends with 2/3/4 players; take-turns flow; touch back
```

## Screenshots and GIFs (docs/media)

```sh
npm run build && (cd dist && python3 -m http.server 8123 &)
node tools/capture.mjs            # all games + menus, themes grid, menu.gif, highlights.gif
node tools/capture.mjs fuel-river # one game only
node tools/banner.mjs             # banner.png and social-preview.png from the game stills
node tools/howto.mjs              # how-to-play step GIFs (docs/media/howto), versus clips, mode screens
node tools/howto.mjs fuel-river   # one game's steps;  `versus` = versus clips;  `screens` = mode/touch stills
python3 tools/gen_game_docs.py    # regenerate docs/games/*.md from the steps in tools/howto.json
```

`tools/howto.mjs` holds every game's how-to steps (caption, setup, bot) and writes the captions to
`tools/howto.json`. `tools/gen_game_docs.py` builds each game page (how to play, rules, controls,
modes) from that file plus its VERSUS/TURNS tables: keep those in step with the games' `versus`/`turns`
metadata. Hand-written rule bullets live in the generator, so edit them there, not in docs/games.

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
tests/                  Playwright smoke, mechanics, menu-flow and modes tests
tools/                  screenshot/GIF capture, how-to clips, banner, game-page generator
docs/                   player documentation (install, guide, controls, FAQ, one page per game)
dev/                    maintainer notes (this folder)
```

To add a game, add a file to `src/games/` that exports `{ id, title, genre, blurb, controls, icon, Game }`,
register it in `src/games/index.js`, add a bot in `tools/capture.mjs`, how-to steps in `tools/howto.mjs`,
and its entry in `tools/gen_game_docs.py`, then generate `docs/games/<id>.md`.

## Game modes

- **Co-op** (every game): one team score, one pool of lives.
- **Versus** (`versus: '<rules>'` in the game def): `this.versus` is true; each player has own `score`
  and `lives` (`Infinity` = always respawn). `this.add(pts, p)` credits the player. The game ends by
  `versusEnd` ('last' = last one standing; 'score' = last one standing and ahead) or by calling `end()`.
  Override `standings()`/`vsLabel(p)` for custom results/HUD.
- **Versus rule sets** (`variants: [{ id, name, line }]`, plus optional `versusName` for the standard
  one): each becomes its own picker choice, mode `'versus:<id>'`; the game reads `this.variant`. Maze
  Dash has `dark`, `blockers` and `catch`. Add them to VARIANTS in `tools/gen_game_docs.py` and a clip
  `<id>-<variant>` in `tools/howto.mjs` VERSUS; tests/modes.mjs runs every rule set.
- **Take turns** (`turns: true`): the shell runs a normal one-player game per player in turn
  (`match.turn`, `match.results`) and shows the Turn scene in between. No game code needed.
