# 2600 Ways to Feel Nostalgic

Twenty arcade-era games, rebuilt from scratch for **1 to 4 players in co-op**, with five
difficulty levels and switchable colour themes. It runs in a browser, as a desktop app
(Linux, Windows, macOS) and on Android.

All games, art and sounds are original. Every sound is synthesized at runtime, and nothing
is downloaded while you play.

## Play

- **Browser:** open `dist/index.html` after `npm run build`, or download `2600-ways.html`
  (one self-contained file) from the latest build.
- **Desktop / Android:** download from the latest run of the **Build** workflow
  (Actions → Build → Artifacts), or from a release once one is tagged.
- **Develop:** `npm run serve`, then open http://localhost:8123/ (it loads the source directly).

## Controls

Up to four players share one keyboard, or use gamepads (any mix).

| Player | Move | A | B |
|---|---|---|---|
| Keyboard zone 1 | W A S D | F or Space | G |
| Keyboard zone 2 | Arrows | Enter or `.` | Right Shift or `/` |
| Keyboard zone 3 | I J K L | U | O |
| Keyboard zone 4 | Numpad 8 4 5 6 | Numpad 0 | Numpad `.` |
| Gamepad | Stick or D-pad | A / bottom button | B / X / Y |
| Touch | Left half: drag to steer | Tap lower right | Tap upper right |

On the join screen, each player presses **A** on their keys or pad. A single keyboard player
can use any arrow or WASD key, with Space or Z for A and X for B. **Esc** or **Start** pauses.
F11 (desktop) or the Fullscreen button goes fullscreen.

## The games

| # | Game | Kind | Co-op twist |
|---|---|---|---|
| 1 | Vine Runners | Jungle platformer | Flip-screen together, shared timer |
| 2 | Keep of Keys | Castle quest I | One item per player, so hand keys around |
| 3 | Fuel River | River shooter | One shared fuel tank; the squad votes on speed |
| 4 | Descent Wave | Fixed shooter | Four cannons, shared bunkers |
| 5 | Skyguard | Missile defence | Bases lend ammo to each other |
| 6 | Drift Field | Vector space shooter | Shared lives |
| 7 | Iron Yard | Tank arena | Platoon against enemy squads |
| 8 | Fuse Catch | Reflex catcher | More players, more buckets |
| 9 | Four Walls | Paddle and bricks | One paddle per side of the arena |
| 10 | Shaft Rescue | Cave flyer | Camera follows the deepest player |
| 11 | Maze Dash | Maze race | Everybody must reach the exit |
| 12 | Floe Builder | Arctic hopper | One shared igloo |
| 13 | Jungle Strike | Run-and-gun | Freed prisoners hand out grenades |
| 14 | Keep of Keys II | Castle quest II | Three nested keeps, dark halls, a thieving magpie |
| 15 | Apex Grand Prix | Overhead racer | The team finishes with its last car |
| 16 | Night Drive | Endurance racer | Convoy with a shared overtaking quota |
| 17 | Crossing Rush | Lane crosser | Fill five docks together |
| 18 | Volt Maze | Maze shooter | Robots and a grinning chaser |
| 19 | Rink Rally | Air hockey | Your team against the machine |
| 20 | Hive Breaker | Shield-chewing shooter | Anyone can call the cannon |

## Difficulty

Story, Easy, Normal, Hard and Arcade change speed, enemy numbers, team lives and enemy aim.
Story and Easy also turn on assists, such as wider paddles, a bigger light radius and more time.
Enemy counts also grow with the number of players.

## Build

```sh
npm ci                  # set ELECTRON_SKIP_BINARY_DOWNLOAD=1 if you only need the web build
npm run build           # dist/: index.html + game.js, and 2600-ways.html as a single file
npm run desktop         # run the desktop app
npm run dist:desktop    # package for the current OS into release/
npm run android         # needs Android Studio: npx cap add android first, then open android/
npm test                # smoke + mechanics tests (needs Playwright and a server on :8123)
```

The **Build** workflow does all of this on GitHub for every push to `main`.

## Code layout

```
index.html, css/        page shell
src/main.js             title, join, hub, pause, game over, main loop
src/input.js            keyboard zones, gamepads, touch
src/audio.js            synthesized sound effects
src/themes.js           colour themes (every game colour comes from here)
src/game.js             base class: team lives, respawns, difficulty, particles
src/games/*.js          one file per game, listed in src/games/index.js
scripts/build.mjs       bundles into dist/
electron/               desktop wrapper
tests/                  Playwright smoke, mechanics and menu-flow tests
```

To add a game, add a file to `src/games/` that exports `{ id, title, genre, blurb, controls,
icon, Game }` and register it in `src/games/index.js`.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
