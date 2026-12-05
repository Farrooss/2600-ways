# Progress and handoff

Read this first when you pick the project up. Update it at the end of every work session.

## State (2026-12-05)

- v0.2.0 released 2026-12-05 (competitive modes, how-to docs, touch back). All 20 games play with 1–4 players in co-op at five
  difficulties; 13 also have a competitive mode (versus or take turns).
- **Packages** (Build workflow): Windows installer + portable exe; macOS universal dmg + zip (ad-hoc signed);
  Linux deb, rpm, pacman, AppImage, tar.gz (x64, plus arm64 for deb/AppImage/tar.gz); Android APK;
  single-file HTML and a web zip. Files get stable names, so the README's `releases/latest/download/…` links work.
- **Releases:** push a `v*` tag, or Actions → Build → Run workflow with a version. See dev/RELEASING.md.
- **Player docs:** README.md (front page), docs/install.md, docs/guide.md, docs/controls.md, docs/faq.md,
  docs/games/ (one page per game). Screenshots/GIFs in docs/media, made by tools/capture.mjs + tools/banner.mjs.
- **Issue forms** for bugs and game feedback in .github/ISSUE_TEMPLATE.
- Tests pass: smoke (every game, 1 and 4 players), mechanics, menu flow.
- Fixed this session: player 1's blue was invisible on the blue water in Fuel River, Floe Builder and
  Crossing Rush (water is now darker); the pause screen's controls hint ran off the screen (now wrapped);
  long game descriptions overlapped the CONTROLS heading in the game list (now sized to fit).

## Maze Dash versus rule sets (added 2026-12-05, after v0.2.0)

- Maze Dash offers four versus choices: Maze race (standard), Lights out (dark from maze 1, the maze
  flashes into view every 5 s), Blockers (A drops a wall behind you, 3 per maze, 8 s each) and Catch
  (no hunters; catch runaway sparks for 1 point each; the exit unlocks when all are caught). Inspired by
  the variant menus of the old maze-race cartridges, with original rules and names.
- Shell support is generic (`variants` on a game def → `'versus:<id>'` modes); the picker compacts
  itself for more than three choices. Balanced by bots only.

## Competitive modes, how-to docs, touch back (added 2026-12-05, v0.2.0)

- **Modes:** with 2+ players, games that had competitive play in the arcade era ask *Co-op / Versus /
  Take turns* (choice remembered per game). Versus: Iron Yard (tank duel), Four Walls (last wall
  standing), Maze Dash (5-maze race), Rink Rally (left vs right teams), Descent Wave and Drift Field
  (score battles; Drift Field has friendly fire). Take turns: Fuel River, Skyguard, Fuse Catch, Floe
  Builder, Crossing Rush, Volt Maze, Hive Breaker. The other seven are co-op only. See dev/BUILDING.md
  "Game modes". Best scores record only for co-op and turn games.
- **Touch:** back button top-left (opens pause with "Back to the games" selected; again leaves); all
  menus tappable; tap a game once to select, twice to play. Corner taps are latched in src/input.js.
- **Docs:** every docs/games page has "How to play, step by step" (3–5 GIF steps from tools/howto.mjs)
  and a Modes section; guide.md has "Game modes"; controls/faq/install/README cover modes and touch back.
- Fixed: Keep of Keys II magpie could re-steal an item the instant it was tagged.
- Tests: tests/modes.mjs added (also in CI).

## Steam (added 2026-12-05, v0.1.0)

- `src/gamepads.js`: when Steam Virtual Gamepads (28de:11ff) are present, only those are used, so a
  controller doesn't join twice under Steam Input (Chromium still sees the physical devices on Linux).
  All gamepad slots are scanned (Steam's pads are often at index 4+); pad ids are `gp<index>`.
- `electron/steam.js`: Add to Steam writes `userdata/<id>/config/shortcuts.vdf` (binary VDF) for every
  Steam account and copies artwork from `assets/steam/` into `config/grid/`. Refuses while Steam runs
  (Steam would overwrite the file). Settings-row item "Add to Steam" (desktop only, hidden when launched by
  Steam) and `--add-to-steam` CLI. Fullscreen automatically on Steam Deck / gamescope / Big Picture.
- Tested: unit tests (tests/gamepads.mjs, tests/steam.cjs), the packaged Linux app under xvfb (CLI and
  menu item with a fake Steam folder). Not tested with a real Steam client or Steam Deck: check that the
  shortcut, artwork and Steam Input work on real hardware.

## Not done yet

- **Android signing key** isn't set, so the APK is debug-signed and updates need an uninstall. Add the
  three `ANDROID_*` secrets (dev/RELEASING.md).
- macOS build is ad-hoc signed only (Gatekeeper warns on first open). Windows build is unsigned (SmartScreen warns).
- The new package targets (deb/rpm/pacman/arm64/nsis/universal dmg) only had a local Linux test build
  (AppImage, deb, tar.gz built fine). Check the first CI run.
- Social preview image: upload docs/media/social-preview.png in Settings → General → Social preview.
- Difficulty is tuned only by automated bots. It still needs real playtests, with 1 and with 4 players.

## Ideas for next steps

- Playtest each game on Story and Arcade, then adjust speeds and quotas.
- Show a gamepad button map on the join screen.
- Flathub / AUR packages once the repo is public.
- Online play is out of scope for now (local only).
- Versus modes are balanced only by bots; playtest them with real people (especially Four Walls and Maze Dash).
