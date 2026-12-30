# Building and developing (maintainers)

Players don't need any of this. Everything here is done automatically by the **Build** workflow.

## Setup

```sh
npm ci
npm run serve           # play the source at http://localhost:8123/ (ES modules, no build step)
npm run build           # dist/: index.html + game.js, 2600-ways.html (single file), sw.js, icons
npm run desktop         # run the desktop app (Tauri; needs Rust, see dev/TAURI.md)
npm run dist:desktop    # package for the current OS into src-tauri/target/release/bundle/
npm run android         # Android debug APK from android/ (needs JDK 21 and the Android SDK, no Node step)
```

The Android app lives in `android/`, a plain Gradle project that F-Droid can build from source. It
uses Capacitor's Android library from Maven Central (`com.capacitorjs:core`), and its `copyWeb` task
packs the game's own files (index.html, src/, css/, icons/) into the app, so no Node or bundler runs
for Android. It is fixed landscape (`screenOrientation="landscape"`) and full screen: `MainActivity.java`
hides the status and navigation bars (a swipe from an edge shows them briefly) and draws beside a
notch, and `assets/capacitor.config.json` sets `SystemBars` to `hidden` with `insetsHandling: "disable"`
(otherwise Capacitor pads the web view away from the bars). The app asks for no permissions.

Release with `npm version 1.2.3` and push the commit and its tag (`git push --follow-tags`).
`npm version` also runs `scripts/sync-version.mjs`, which writes the Android version into
`android/app/build.gradle`; F-Droid reads it from the tagged commit. Add a short
`fastlane/metadata/android/en-US/changelogs/<versionCode>.txt` before tagging (versionCode is
major × 1000000 + minor × 1000 + patch). The app's store text and pictures are in `fastlane/`.

## Tests

Serve the build on port 8123 and run the Playwright tests:

```sh
npm run build && (cd dist && python3 -m http.server 8123 &)
node tests/smoke.mjs      # every game with 1 and 4 players, random input, no errors
node tests/mechanics.mjs  # targeted rule checks
node tests/flow.mjs       # real key presses through title → join → hub → mode picker → game → pause
node tests/modes.mjs      # every game's modes; every versus game ends with 2/3/4 players; take-turns flow; touch back
node tests/bots.mjs       # computer players: beat idle, join co-op/versus/turns, sit out the adventures
node tests/screensaver.mjs # idle screensaver: start, rounds, half volume, wake, game kept (running or paused), Test button
node tests/gamepads.mjs   # gamepad mapping and Steam Input (no browser needed)
cargo test --manifest-path src-tauri/Cargo.toml   # Add to Steam (Rust), after npm run build
```

## Screenshots and GIFs (docs/media)

```sh
npm run build && (cd dist && python3 -m http.server 8123 &)
node tools/capture.mjs            # all games + menus, themes grid, menu.gif, highlights.gif
node tools/capture.mjs fuel-river # one game only
node tools/banner.mjs             # banner.png and social-preview.png from the game stills
node tools/trailer.mjs            # trailer.mp4 + trailer-poster.jpg: 1080p, computer players, the game's own sound (SHOTS = the cut)
node tools/howto.mjs              # how-to-play step GIFs (docs/media/howto), versus clips, mode screens
node tools/howto.mjs fuel-river   # one game's steps;  `versus` = versus clips;  `screens` = mode/touch stills
node tools/howto.mjs coop         # co-op clips + stills (docs/media/coop, games listed in COOP; Maze Dash so far)
python3 tools/gen_game_docs.py    # regenerate docs/games/*.md from the steps in tools/howto.json
# A clip with `still: true` (VERSUS, COOP) also writes a .png beside its .gif; a game page shows the
# screenshot next to the clip when it exists. COOP_DETAIL in gen_game_docs.py adds co-op rules per game.
```

`tools/howto.mjs` holds every game's how-to steps (caption, setup, bot) and writes the captions to
`tools/howto.json`. `tools/gen_game_docs.py` builds each game page (how to play, rules, controls,
modes) from that file plus its VERSUS/TURNS tables: keep those in step with the games' `versus`/`turns`
metadata. Hand-written rule bullets live in the generator, so edit them there, not in docs/games.

Needs Playwright, ffmpeg and ImageMagick. The capture script drives players with simple bots via the
`window.__w2600.bot` hook and steps frames exactly with `window.__w2600.manual = true`.
Upload `docs/media/social-preview.png` in the repository's Settings → General → Social preview.

## Packages

The desktop app is built with Tauri (`src-tauri/tauri.conf.json`, details in dev/TAURI.md) by the
`desktop` job of the Build workflow:

| OS | Targets |
|---|---|
| Linux | AppImage, deb, rpm, tar.gz (x64 on ubuntu-22.04, arm64 on ubuntu-22.04-arm), pacman (x64, the .deb repacked with makepkg) |
| Windows | NSIS installer, MSI, portable exe (x64) |
| macOS | universal dmg + zip, ad-hoc signed (not notarised) |

The workflow renames the files to stable names (`2600-ways-<os>-<arch>.<ext>`), so the README's
`releases/latest/download/...` links keep working across versions.

## Code layout

```
index.html, css/        page shell
src/main.js             title, join, hub, pause, game over, HUD, main loop, test hooks
src/input.js            keyboard zones, gamepads, touch
src/audio.js            synthesized sound effects and the music player (menu loops)
src/music.js            per-game music: a style per game id, composed into a loop on first play
src/themes.js           colour themes (every game colour comes from here)
src/game.js             base class: team lives, respawns, difficulty presets, particles
src/games/*.js          one file per game, listed in src/games/index.js
scripts/build.mjs       bundles into dist/
src-tauri/              desktop app (Tauri): window, desktop bridge, Add to Steam (steam.rs)
tests/                  Playwright smoke, mechanics, menu-flow and modes tests
tools/                  screenshot/GIF capture, how-to clips, banner, game-page generator
docs/                   player documentation (install, guide, controls, FAQ, one page per game)
dev/                    maintainer notes (this folder)
```

Game hooks used by main.js besides the basics: `levelLabel` + `level` (HUD "DAY 2"), `lastLevel` (adds
"/5" when a game has a set length), `musicRate` (tempo factor) and `musicName` (play `game:<name>` from
audio.js's TRACKS instead of the game's own tune; Maze Dash's Lights out uses `maze-dash-dark`).

Gamepads (`src/gamepads.js`): under Steam only Steam's virtual pads are used. The desktop app on Linux
(WebKitGTK) shows ids as bare names, where Steam's virtual pads are "Microsoft X-Box 360 pad N", so
`isSteamVirtual` also matches that name. `TwinFilter` (used by input.js) is the last guard: two pads whose
buttons go down together are one controller seen twice; the copy can't join and is hidden.

**Archive:** `ARCHIVED_IDS` in `src/games/index.js` moves a game out of the main list (and the title screen
and screensaver) into the ARCHIVE screen of the game list, where it still plays. Add the same id to
`ARCHIVED` in `tools/gen_game_docs.py` so its page comes last and says it is archived.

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
- **Split screen** (the rule set id `split`, e.g. `variants: [{ id: 'split', name, title: 'Split screen', line }]`;
  `title` names the mode on its own instead of "Versus: …"): `this.split` is true. It is one race in one
  world, drawn once per player: `splitViews()` gives the views (2 players top/bottom, 3–4 in a 2x2 grid,
  each a full scene at scale 0.5), `inView(g, v, fn, ox)` clips and scales, `drawSplitFrame()` adds
  frames, player tags, a per-view note and (3 players) a standings corner. Particles are drawn inside the
  views (`drawParticles(g, true)`), not by the shell. Apex Grand Prix (camera per car, own clock, finish
  order) and Night Drive (shared road, traffic and bends by distance; `viewOf(p)` builds each car's view)
  use it. Add the game to SPLIT in `tools/gen_game_docs.py`, a `<id>-split` clip in `tools/howto.mjs`
  and to SPLIT in tests/modes.mjs.
- **Take turns** (`turns: true`): the shell runs a normal one-player game per player in turn
  (`match.turn`, `match.results`) and shows the Turn scene in between. No game code needed.

## Screensaver

`Attract` in src/main.js. `tick()` counts idle time (`idleT`) on every screen, a game in play included
(owner's wish, 2026-12-09: it must start when a game is running but nobody is playing); any key, controller input, touch or mouse
(`inputActivity()`) resets it. At `IDLE_SECS` (600) `Attract.start()` saves the shell's globals
(`scene`, `slots`, `game`, `currentDef`, `match`, `brains`), ducks the audio to half (`audio.duck`, which
leaves the volume setting alone) and plays a shuffled round of games: 2–4 computer players, co-op or a
random versus rule set (never take turns), `ROUND` s each, `ROUND_PEOPLE_ONLY` s for games without a bot
(wandering demo players like the game list's preview). No best scores are recorded. Any input after
everything has been let go (`armed`, so the options screen's **Test the screensaver** press doesn't wake it) restores the
globals; a game, paused or running when it started, comes back paused with Resume selected. It holds no wake lock, on purpose: the
device's own screensaver and sleep stay in charge. Setting: `settings.screensaver` (on by default).
Test hooks: `__w2600.idle(sec)`, `.attract`, `.attractNext()`, `.volumeFactor`, `.hubSetting(label)`.

## Drag control on touch

A game can be played by dragging instead of the on-screen stick: declare `touchDrag: true` in its
definition. When the only person playing uses the touchscreen (computers may join), the shell turns the
stick and A/B zones off and sets `game.touches` each frame to the fingers on the screen, in game
coordinates (`[{ id, x, y }]`, the corner buttons left out; `null` otherwise). The game does the rest:
Fuse Catch's `dragTo(p)` grabs the buckets with a finger that lands within `GRAB` px of them and keeps
the finger's offset, so they slide with it and never jump to it. tests/modes.mjs drags with CDP touch events.

## Two hands

Every device state also has two "hands": `lx/ly` and `rx/ry` (round dead zone, length at most 1), next to `x/y`. High Five
Garden is the first game to use them. On a pad they are the two sticks; the D-pad stands in for the left one and the four
face buttons for the right one (`handStick`, `rightAxes` in `src/gamepads.js`). One person at the keyboard has WASD and the
arrows, IJKL or numpad; with more people P1 borrows IJKL and P2 the numpad while those zones are free. `one: true` says that a
device has nothing for a second hand. `twoHands: true` in a game's definition turns the right half of the touchscreen into a
second stick when `touchDrag` doesn't apply. A bot returns `hands: [lx, ly, rx, ry]`; the test hook `w.bot` may return
`lx..ry` or leave them out (then `x/y` is the left hand and the right one follows).

## Computer players

A game gets computer players by adding `bot(g, p, m)` to its definition (next to `Game:`). It is
called for each computer player every time that player "looks" and returns the buttons it wants:
`{ x, y, a, b }` with x/y from -1 to 1. `g` is the running game, `p` the bot's player, `m` the bot's
own memory (write anything there; `m.skill` is 0.3 on Story up to 0.95 on Arcade, `m.rnd()` its random
numbers). Return `tap: true` for games that act once per press (a hop, a shot): the driver then presses
once per look and lets go in between; add `holdDir: true` to keep steering while the buttons are up.

`src/bots.js` holds the driver (`makeBot`) and helpers (`Bot.to`, `Bot.near`, `Bot.turn`, `Bot.miss`,
`Bot.bfs`). The driver makes the bot human-like: it looks every 0.3–0.06 s depending on difficulty,
sometimes hesitates, and aims worse on lower difficulties (`Bot.miss`). Write the bot to play well and
let the skill value and the driver make it worse.

The shell treats a slot `{ device: 'cpuN', bot: true }` as a computer player. People come first in
`slots`, computers after. Join screen: right adds one, left removes one, tap an empty or computer card;
the hub has a "Computer" setting. Games without `bot` (the four adventure games) are played by the
people only (`inPlay()` in main.js). Test hook: a device name starting with `cpu` in
`__w2600.start(id, devices, mode)` makes a computer player.

Each game player has `p.bot` (true for a computer), so a bot can tell people from computers. In co-op
a bot should leave people something to do: Fuse Catch's bot hands off bombs falling near a person
(`HANDOFF`) and steps out from under them, waits beside the bomb, and dives in for a last-moment save
only when it predicts the person won't reach it (more often on harder difficulties).

Check a new bot with `tests/bots.mjs` (it must beat an idle player on Normal); trying it out by hand at
several difficulties is still the best test.
