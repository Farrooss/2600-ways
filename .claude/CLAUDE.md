# 2600 Ways to Feel Nostalgic — notes for Claude

A 20-game arcade collection, vanilla JS + Canvas 2D, no runtime dependencies. Read first:
`dev/PROGRESS.md` (state, open items, next steps; keep it current), `dev/BUILDING.md`, `dev/RELEASING.md`.
Log every bug fix (seen, cause, fix) in `dev/fixed-bugs.md`.
For graphics work, follow `dev/GRAPHICS-PLAN.md` (review findings and a phased plan, not built yet).

- The repo's front page (README.md) and `docs/` are for **players**, not developers: no build or
  code instructions there. Developer material goes in `dev/` (and this file).
- Never use the names, characters, art, sounds or level layouts of real existing games, and
  never mention the old console brand. Every game is an original take on a genre.
- Each game is one file in `src/games/`, extends `Game` from `src/game.js`, and must work for
  1–4 players in co-op at all five difficulties. Games whose genre had competitive local play declare
  `versus: '<rules>'` (simultaneous, see dev/BUILDING.md "Game modes"; extra rule sets via `variants`) or `turns: true` (one game each);
  the driving games also have split screen (`variants` id `split`, see dev/BUILDING.md "Game modes");
  keep `tools/gen_game_docs.py` VERSUS/TURNS/SPLIT and tests/modes.mjs in step. Colours come only from the theme palette
  (`this.pal`), never hard-coded hex. Every player colour (blue, red, green, yellow) must stay
  visible on the game's backgrounds in every theme.
  Enemies, enemy vehicles and hazards must never look like a player: take their colour from
  `foe(P, [...])` in `src/gfx.js` (or check it with `playerGap` against `FOE_GAP`) in all 9 themes.
- Give every game a computer player (`bot(g, p, m)` in its def, see dev/BUILDING.md "Computer players")
  unless its genre can't sensibly have one (the adventure games don't); tests/bots.mjs lists those.
- Gamepads go through `src/gamepads.js` (Steam Input: use only Steam's virtual pads when present).
  The desktop app is Tauri (`src-tauri/`, see dev/TAURI.md); Add to Steam lives in `src-tauri/src/steam.rs`.
  Keep tests/gamepads.mjs and the Rust tests (`cargo test --manifest-path src-tauri/Cargo.toml`) passing.
- The main menu always shows exactly 20 games; extra games go to the archive, the least tested, played and
  worked-on first (order and steps: dev/BUILDING.md "Archive"). Owner's rule, 2027-01-02.
- Logical screen is 640x360; the HUD takes the top 22 px (`TOP`).
- Dev: `npm run serve` (source, ES modules). Build: `npm run build` → `dist/`.
- Test before pushing: serve `dist/` on :8123 and run
  `NODE_PATH=$(npm root -g) node tests/smoke.mjs`, `tests/mechanics.mjs`, `tests/flow.mjs`, `tests/modes.mjs`, `tests/bots.mjs`, `tests/spacing.mjs` and `tests/screensaver.mjs`
  (in cloud sessions Playwright is preinstalled globally; don't install another copy).
- When a game's rules, controls or scoring change, update its page in `docs/games/` (and
  `docs/controls.md` if buttons change). Game pages are generated: edit `tools/gen_game_docs.py`
  (and steps in `tools/howto.mjs`), then run it. Re-make media with `tools/capture.mjs`,
  `tools/howto.mjs` and `tools/banner.mjs` (see dev/BUILDING.md). Every game page keeps a step-by-step
  how-to with a GIF per step.
- CI (`.github/workflows/build.yml`) builds every package; a release is made by tag `v*` or by
  running the workflow with a version (see dev/RELEASING.md).
- Release notes (`.github/release-notes.md`) describe changes in general terms, per game at most
  ("Maze Dash: smoother turning and fairer enemies"). No numbers, timings or mechanics: never write
  things like "5-second stun" or how an enemy's path works. Owner's rule, 2026-12-08.
  Never mention website changes (tomotiki.app/2600-ways, `site/`, `tools/site.py`) in release notes. Owner's rule, 2026-12-08.
  App-wide changes (menus, options, controls, screens) come first in release notes, then the changes for
  specific games. Owner's rule, 2026-12-09.
  Each patched game gets exactly one sentence in the release notes: `**Game Name:** one sentence.`, all of
  that game's changes in that sentence. Owner's rule, 2026-12-09.
