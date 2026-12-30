# Progress and handoff

Read this first when you pick the project up. Update it at the end of every work session.

## Pushed, not merged (owner's rule, 2026-12-08)

The owner said: keep track of all pushes, but don't merge to main until they say so. Every session that
pushes adds its branch and commits here, and removes a line only once the owner has had it merged.

| Branch | Commit | What | Pushed |
| --- | --- | --- | --- |
| `slide-maze` | (see branch) | 2026-12-22 (owner's request): new game **Squid Dive** (slide-until-rock maze, 1–4 co-op, trench race, take turns, computer players, swipe on touch), the 21st game. Second pass the same day at the owner's request: made very easy and relaxed (slow net, shorter trenches, urchins only from trench 2, hint arrow, the net sweeps a squid along to the team, longer bubbles; jellyfish, eels and currents removed); then pearls store net holds (50 pearls or an anchor = 1 hold, up to 3, used by itself when the net comes close, slowing it to a quarter speed for 5 s near the top down to 2 s by the grotto; the net starts at once; from Normal up it is faster; 5% faster each trench; pearls 1 point, shells 5, extra life every 400 points). Also an **archive**: ARCHIVE button in the game list header (src/games/index.js ARCHIVED_IDS) for older games the owner no longer wants in the main list (owner's rule: when games exceed 20, the ones they like least go there). Shaft Rescue was chosen as the weakest and archived; guide pages list archived games last, marked archived, the net lowers faster the deeper the team is, and a time-attack tune plays while the net is on screen and pearls sit only where a jet can reach; the owner plans to swap out one older game later. Game page, how-to clips (made headless) and docs on the branch. Temporary `.github/workflows/branch-test.yml` runs the browser tests on this branch: remove it before merging. Test page: a private Claude artifact | 2026-12-22 Later pass: net 5% faster again, holds and the pearl count start again each trench, a pearl on every reachable square. Final pass: net 10% faster, hurries while well off screen and slows back before it shows, gauge bottom reads GOAL, a hold takes 100 pearls on Normal (50/75/120/150 on the others). Art pass: nautilus shells, slightly rounded rock corners, scenery (coral, sea life, fossils) in thick rock and on the side walls. Last pass: one anchor a trench in the first four, then two; net holds last half as long. |
| `three-new-games` | (see branch) | 2026-12-24 (owner's request, after Squid Dive went down well with their kids on a Retroid Pocket G2): three new games with ideas from popular mobile games, made original: **Pothole Party** (swallow and grow; overlapping team-mates join into one bigger hole), **Leaf Leapers** (bounce climber up a beanstalk, a caterpillar below) and **Lawn Loop** (loop out and back to claim lawn, moles cut open tracks). Stick only, 1-4 co-op, a versus mode, take turns, computer players. **Skyguard, Fuel River and Vine Runners** moved to the archive (shortest games in the simulations; no computer players and one fixed run), so the main list stays at 20. `Gfx.pix` draws packed pixel sprites. Balanced with simulated players only (idle, novice, average, four players, every difficulty); needs a playtest by people. Temporary `.github/workflows/branch-test.yml` tests the branch and makes the guide pictures: remove it before merging. The banner, trailer and highlight reel still show the old line-up. `guide-spacing` also edits tools/howto.mjs, tools/capture.mjs, tools/gen_game_docs.py and the archived Fuel River, so expect small conflicts there. Same branch, 2026-12-24, second set (owner's request for four more): **Jelly Jumble** (drop and merge in one shared bowl), **Lantern Bay** (fishing in three parts: dodge down, hook up, catch in the air), **Bubble Patrol** (auto-aiming bubble blaster, waves, upgrade cards, muddy giants) and **Sundown Slide** (hold to dive, let go to fly, ahead of the sunset). Each has 1-4 co-op, a versus mode, take turns and computer players. Nothing more was archived, so the main list is now 24 games plus 4 in the archive. Page texts are in tools/gen_game_docs.py; the script skips the step-by-step part for a game that has no captions in tools/howto.json yet, so film the clips and run it again. Needs a playtest by people | 2026-12-24 |
| `high-five-garden` | (see branch) | 2026-12-30 (owner's request, "Retro style. 2 sticks for 2 hands", like a two-hand motion game): new game **High Five Garden**, based on `three-new-games` (needs its Gfx.pix, archive and tools; merge that one first or together). Left stick = left glove, right stick = right glove; every device got two "hands" in src/input.js (dev/BUILDING.md "Two hands"). 1-4 co-op, versus, take turns, computer players. Main list is now 25 games; nothing archived for it, the owner picks. Balanced with simulated players only. `.github/workflows/branch-test.yml` now tests this branch: remove it before merging. Banner, trailer and highlight reel not re-made. Needs a playtest by people, above all on a Retroid Pocket G2 | 2026-12-30 |
| `graphics-phase-1` | 096a75a, 984a962 | dev/GRAPHICS-PLAN.md phase 1: HUD lives and extra field in neutral colours, no text under size 8, two-line hub titles; controls screen with gamepad-style A/B buttons and direction pads. Not on main in any form; conflicts with main now, needs a rebase. Owner said keep it (2026-12-18) | 2026-12-10 |
| (merged) | | 2026-12-19 (owner's request): `night-drive-fair-crashes` (Night Drive: crash only when the cars touch on screen; test `drive-fair-crash`) merged to main, not released. Tests: smoke, mechanics, flow, modes pass; bots only fails the known Four Walls check | |
| (merged) | | 2026-12-18 (owner's request): `fdroid` (android/ is now a committed plain Gradle project that F-Droid can build from source: Capacitor core from Maven Central, no Node step, no permissions; fastlane store text and pictures; recipe dev/fdroid/io.github.farrooss.w2600.yml; check workflow fdroid-check.yml) merged to main and released as v0.7.1. Still open: the owner sends the fdroiddata merge request from their GitLab account | |
| (merged) | | 2026-12-15 (owner's request): `theme-overhaul` (nine new themes, old Tokyo Night kept as the 10th; land, water, wall and title colours) and `claude/hive-breaker-calm-bots` merged to main with all media re-made in the new themes, released as v0.7.0 | |
| (merged) | | 2026-12-10 (owner's request): `claude/eloquent-franklin-nlnywk` (website download button: Android tablets get the APK; detection by User-Agent Client Hints first, the link by the button names the guessed system) fast-forwarded into main, not released (website only; the site deploys from main) | |
| (merged) | | 2026-12-09 (owner's request): `ccr-68924d86-44w7fr` (screensaver in a game nobody plays; Jungle Strike aim assist, prisoners or supply caches, players seen by the enemies' camera) merged to main and released as v0.6.10. The owner skipped 0.6.9 | |

`ccr-c2ac651c-2h17mp` and `size-check` also have commits that aren't on main, but they come from before
main's history was rewritten (no common ancestor). Their work (v0.4.x, Tauri) was released long ago, so
they aren't listed.

## Theme overhaul (owner's request, 2026-12-15)

The owner found the old themes washed out and too alike, then turned down a recolour (`theme-colours`, not merged:
"like a colored glass in front of the screen"). The overhaul gives each theme its own background, text colour and
scene colours: Arcade Night (default), Synthwave, Amber Terminal, Deep Sea, Royal Blue, Desert Day, Paper Comic,
Phosphor, Snow, and the old Tokyo Night as the 10th (the owner asked to keep it). Themes may set `land`, `water`,
`wall` and `title`; Fuel River, Maze Dash, the logo and the HUD use them, other games still mix with the background.
Saved settings are an index, so a saved Tokyo Night (0) now opens Arcade Night. All media were re-made in a real
browser by a temporary workflow on the `media-refresh` branch (not merged), since this cloud session can't install
Playwright's browser; the banner, trailer overlays and theme grid now use Arcade Night's colours.

## Hive Breaker: calmer computer players, jet flies backwards (owner's request, 2026-12-14, laptop)

The owner found the computer players crazy and too close to the hive, and the back-and-forth turning
unnatural. Their choices (asked with concept images, https://claude.ai/artifact/DxZFvbB9MNKiQaA8Y86Z6H):
keep the original jet but let it **fly backwards** instead of turning (it always faces the hive, shots
always go right; a turret pod and a backward-firing tail gun were drawn and turned down), and the
**cannon never hurts team-mates** (they had mistaken a team-mate's cannon for an enemy firing from the left).
After the owner asked a fourth time not to go close, **shot cells give energy too** (1 per 2 cells;
chewing stays 1 per cell), so the bot never touches the hive: it shoots from one of two spots (near, or by
the grey zone, switching when the mine settles near it), keeps a gap from the mine, spreads team-mates
over rows, and opens the core's row before calling the cannon. This rule change also applies to people:
check it in a playtest. Details and numbers in dev/fixed-bugs.md. Game page, guide and controls updated; media
re-made. Before/after clips: https://claude.ai/artifact/YFX6iUDS9gqKhKUszWCiYh. Needs a playtest by hand.

## State (2026-12-09)

- **v0.6.10 (2026-12-09, owner's request; 0.6.9 skipped at the owner's word):** the screensaver also starts in a
  running game nobody plays (10 idle minutes; the game comes back paused). Jungle Strike: near-miss aim assist
  (`assist()`: within ASSIST_RANGE a shot that would miss by under ASSIST_MISS px is pulled onto the target,
  beyond it bends ASSIST_FAR of the way once); each cage is a prisoner (+1 grenade, runs off south) or a supply
  cache (+2 grenades, may hold a power-up); players drawn upright like the enemies (back / side / front by aim,
  the owner's pick D of four mockups), no ring. New release-notes rule: one sentence per patched game.

- **Options screen (2026-12-09, owner's request; branch `ccr-0a21dc80-9o5ta3`, merged to main 2026-12-09, released in v0.6.8):**
  the owner asked for all settings in one place "appropriate for the era" and picked option A of three
  mockups (claude.ai design canvas "2600 Ways — settings in one place: options"; B was a pop-up over the
  game list, C a switch panel). The game list's settings row is gone: the header has an OPTIONS button
  (up from the top games, or tap it) beside "N players + N computers · Difficulty", and Quit ✕ to its right
  in the apps. `Opts` in src/main.js is one screen in four groups (PLAY: players, computer players,
  difficulty; PICTURE: theme, glow, fullscreen; SOUND: volume, sound effects, music; MORE: screensaver,
  test it, controls and help, Add to Steam), with a help box for the chosen line. The pause menu has
  Options too (players/computers/difficulty locked there). New: a volume control (`settings.volume`
  existed with no control) and separate effects/music switches (`audio.musicOn` no longer depends on
  `audio.enabled`). Test hooks: `options()`, `optSel(label)`, `opt`, `settings`; `hubFocus` is
  game/options/quit. tests/flow.mjs has an Options block. docs/guide.md has an Options section with
  docs/media/options.png (tools/capture.mjs menus). Released in v0.6.8 (2026-12-09).
  Then, at the owner's request: Add to Steam is the first line (and chosen) the first time the options are
  opened in the desktop app, and the last line after that (`settings.steamFirst`, cleared when the options
  close or Add to Steam is used); the pause menu's Restart goes back to the mode picker of the same game
  (`Hub.choose`; straight into the game when there's no choice; in take turns this restarts the whole round,
  not just the current turn); the Theme line's help box plays the games in the chosen colours, a different
  one every 6 s (`DEMO_GAMES`, using the game list's preview code with a `hold` object). Also `startGame`
  now clears `Play.paused`.
  Then, also asked for by the owner: the mode picker shows one short sentence per mode (`short` on a variant,
  `versusShort` on a game, `MODE_INFO[m].short`; the full rules stay in the pause menu), and with more than
  four modes (only Maze Dash) it is two columns of boxes moved round with all four directions, each with a
  small animated scene of the mode from the game's `pickIcon(g, mode, x, y, w, h, P, t)` (Maze Dash draws a short
  corridor with its own runners, hunter, sparks, gem and exit, by calling the game's draw methods on a stand-in object).
  Then, owner's request: after a versus or take-turns game the winner screen offers **Next round** first (was
  "Play again"): same game, mode and players, scores from zero. `series` in main.js counts rounds and rounds won
  (a draw counts for nobody); the winner screen shows "Round N" and a ROUNDS WON column (only there, never in
  play, as the owner asked). Going back to the game list ends the series. Test hooks `series`, `overItems`. Maze Dash lists the Maze
  race first and chooses it the first time (`pickFirst: 'versus'`; the last mode used is still remembered).

- **Owner's reports, later 2026-12-09 (branch `claude/night-drive-game-bugs-zezofc`, released in v0.6.7):** see
  dev/fixed-bugs.md. Gamepads: Steam's virtual pads recognised by name on WebKitGTK, plus `TwinFilter`
  (one controller seen twice can't join twice). Untested on the owner's Steam machine: needs a playtest
  there with a Steam controller + a Bluetooth pad. Night Drive: cars at night are dark with tail lights
  and a plate in the player's colour; light theme nights are dark; co-op is a five-day trip that can be won
  (`lastLevel` hook, HUD DAY 1/5). Maze Dash: Lights out has its own creepy tune (`musicName` hook),
  Blockers walls look like maze walls (they still blink before they go). Media re-captured for both games.

- **Playtest fixes, 8 games (2026-12-09, owner's request; branch `claude/nostalgic-game-bugs-fixes-q9acqc`, released in v0.6.7):**
  - Vine Runners: four runners could look like one (all on the vine tip, start/entry spots 14 px apart for
    21 px runners). Several can hang on the vine 28 px apart (`vineRiders`), `entryAt(i)` spaces entries,
    outlines drawn before bodies, a blinking respawn can't sink through a pit. Test `vine-four`.
  - Firefly Hedge: Maze Dash's `wants`/`playerTurn` cornering; movers keep one on-screen speed in all
    directions (tiles are 16x21). Test `hedge-corner`.
  - Fuse Catch: buckets per player = min(3, stock) (was the stock shared between players, so 2 buckets with
    team-mates or on Arcade, also after Play again); +1 bucket per wave cleared (stock up to 9); the bot
    dives for a last-moment save when it predicts a person won't reach a bomb (chance by difficulty).
    Tests `fuse-buckets`, `fuse-rescue`; bots.mjs hand-off test rewritten.
  - Floe Builder: smoother bots, team-mates don't hop in step (preview), points stop scaling after level 5
    (`PTS_CAP`), ice speed stops rising after level 8 (`SPEED_CAP`), water drifts a swimmer with its row's ice.
    Test `floe-caps`.
  - Jungle Strike: auto-scroll (`SCROLL_FAST`/`SCROLL_SLOW` by on-screen threat), heavy gunners with bullet
    rings, spreads on harder difficulties, crates G (gun 0–3), A (armor 0–3), rare 1UP; tougher enemies drop
    more; a drifting crate every 25–40 s; a life lost costs a gun level. New bot. Test `jungle-strike`.
  - Apex Grand Prix: camera keeps the lead car at or left of mid-screen at full speed; bridges taper in and
    out over 200 px (collision follows). Test `apex-camera-taper`.
  - Night Drive: runs of roadside posts outside the kerb (reflectors only at night/fog). Test `drive-posts`.
  - Volt Maze: room goals (clear the room; a power cell every second room), ROOM CLEARED banner and bonus on
    the last robot, per-player scores in the top strip. Test `volt-maze-goals`.
  - Media for those games re-captured. Released in v0.6.7; next version 0.6.8.

## State (2026-12-08)

- **Website SEO (2026-12-09, owner's request; branch ccr-baa1ecae-skagwx, merged to main 2026-12-09):** canonical links, unique
  titles and descriptions, JSON-LD, noindex on previews, sitemap lastmod. See dev/WEBSITE.md. The worker now also serves
  tomotiki.app/robots.txt; the owner still needs to make the apex redirect rule skip /robots.txt, and to add the
  sitemap to Google Search Console / Bing Webmaster Tools.

- **Official website (2026-12-08, owner's request):** https://tomotiki.app/2600-ways/, built from docs/ by
  tools/site.py: browser play page, guides, downloads, full keyboard and gamepad pictures
  (docs/media/keyboard.svg, gamepad.svg), and a *Join the crew* page for playtesters and contributors (new
  Playtest report issue form, `playtest` label, CONTRIBUTING.md). Pixel art in site/art/, made by subagents;
  generators in tools/site-art/. Hosting and deploy: dev/WEBSITE.md (Cloudflare Worker; the tomotiki.app
  redirect rule excludes /2600-ways; site.yml deploys on docs/site pushes and releases with the CLOUDFLARE_*
  secrets). Keep PLAYTESTS in tools/site.py in step with the open playtest items below. Website changes never go in
  release notes (owner's rule, 2026-12-08).

- **Website review fixes (2026-12-08, owner's request; merged to main and live 2026-12-08 after the owner checked a preview):**
  short home page (9.4 → 3.9 screens on desktop, 25.7 → 6.7 on a phone) with six "Start here" picks; new
  Download page (cards moved off the home page; the hero button fetches the file for your system); game
  clips are MP4s that play in view on phones (2.7 MB instead of 10.4 MB of GIFs); a 50 s trailer with the
  game's own sound (tools/trailer.mjs → docs/media/trailer.mp4); a Press page with fact sheet, screenshots,
  logos and a zip. Branch previews on Cloudflare (dev/WEBSITE.md). Still open from the owner's review
  (claude-memories reviews/2600-ways-website-review-2026-12-08.md): proof people play it, a way to follow
  updates, play page keyboard focus, a press contact address, a domain of its own.

- **Maze Dash co-op without hunters or darkness (2026-12-08, owner's request, released in v0.6.6):** co-op is a
  friendly run in every maze: no hunters, no lights out. Hunters live only in the versus `hunters` rule
  set and darkness only in `dark` (Lights out). Docs, co-op media and `maze-hunters` test updated.

- **v0.6.5** (2026-12-08, owner's request): the Maze Dash playtest fixes and guide, and the screensaver.

- **Screensaver (2026-12-08, owner's request):**
  after 10 idle minutes on a menu or a paused game, computer players play the games at half volume, a
  different game every 30 s (10 s for the people-only adventure games), 2–4 players, co-op or versus,
  never take turns. Any input returns to the screen that was left; a paused game is kept and comes back
  paused (Resume carries on). Settings row: **Screensaver: on/off** (on by default) and **Test it**.
  No wake lock, at the owner's request: the device's own screensaver works as usual. See dev/BUILDING.md
  "Screensaver"; tests/screensaver.mjs (in CI). Release notes not written yet (next version 0.6.5).
  tests/bots.mjs's "beats an idle player" check failed once each on Rink Rally and Four Walls during
  this work and passed on re-runs (random; the code it tests wasn't touched).

- **Maze Dash playtest fixes (2026-12-08, owner's request):**
  hunters no longer chase: each walks a fixed hand rule (`hand` 'r'/'l', alternating; `hunterDir`) and
  keeps out of the start column and off the exit (`hunterOpen`). A hunter's touch costs no life and
  doesn't send you back: it stuns the player in place (`p.stun`, circling stars) for 1.5 s, then the
  player speeds back up to full over 3.5 s (`STUN_STILL`, `STUN_SLOW`); the hunter carries on.
  Co-op hunters started at maze 3 (since removed, see above). Versus: the plain Maze race is a friendly race
  without hunters; only the new `hunters` rule set (shown second) has them.
  Player turns: a held diagonal takes either way at each centre, turning off the current line first;
  pushing into a one-way bend takes the bend (`wants`, `playerTurn`); leftover distance carries round
  the turn, so cornering never stops. tests/mechanics.mjs `maze-hunters`, `maze-corner`.

- **v0.6.4** (2026-12-07, owner's request): the Four Walls specials below.

- **Four Walls specials (2026-12-07, owner's request):** the fortress
  is a hollow keep (`HOLLOW` empty rings round the gem, walls 3–5 bricks thick). Brick kinds (`k.kind`):
  crystal (blows up its 3×3 block, chains), multi (splits the ball, into three on fortresses 1–2), drop
  (a power-up falls toward the breaker's wall: balls, gun, laser, wide, fire, life; `ITEMS`, `TIMES`,
  `powerUps()`, `catchItem()`). Fortresses 1–2 have many specials, later ones fewer (`odds` in `newLevel`).
  Dotted aim guide for every ball, with the bounce off the paddle it will reach (`drawGuide`). Bots fetch
  power-ups. Bot runs (Normal, 5 min): fortresses 1–2 in ~10–40 s, later ones 30–100 s, no game over.

- **v0.6.3** (2026-12-07, owner's request): everything in the next items (playtest fixes, G2 fixes, touch).

- **After v0.6.2, on main (owner's playtest fixes, 2026-12-07, pushed straight to main at their request):**
  Four Walls: ball ~30% slower (`speed()`, paddle top speed 1.3×), fortress wider than tall (`BX`/`BY`)
  and raised when alone, two players on left/right, co-op loses a life only with the last ball in play,
  a life per fortress and every 2,500 points, gem opens under a third of the bricks (`FEW`, `bare()`) and
  brings the rest down, bot aims at bricks, ball no longer trapped on the gem. Bot playtests (Normal,
  8 min, 10 runs per player count): 9–10/10 clear three fortresses (was 0/10; Easy 2p clears two).
  Floe Builder: holding up/down keeps hopping, no halo, end-of-level tally (blocks, then degrees) with
  lives at each 1,000. Brick Rain: no ring round falling bricks unless a computer plays. Vine Runners:
  snake placed per screen. Next version stays 0.6.x.
- **G2 fixes (same day, on main):** A did nothing on a fresh start (the web view lacked keyboard focus
  until a d-pad press; MainActivity now `requestFocus()`es it), the title music waited for a touch
  (`setMediaPlaybackRequiresUserGesture(false)` + `audio.unlock()` at load), music 1.8× louder
  (`MUSIC_BOOST`, compressor on the output), and up from the top games ran on to Quit in one press
  (now stops on the settings row). Android parts need checking on the G2 with the CI APK.
- **Touch controls (same day, on main):** the on-screen stick/buttons also drive the first person when
  nobody joined by touch (`mergeInput` in Play), any key or controller press hides them until the next
  touch (`otherUsed` in input.js). A HIDE/PAD button was tried and removed at the owner's request
  (pressing a real button already hides them).

- **v0.6.2** (2026-12-07, owner's request): the Iron Yard tank AI, Fuse Catch hand-offs/touch drag/rules/tune,
  Android full screen with fixed landscape, quitting from *Who is playing?* (Android can quit; its back
  gesture works like Esc). Merged from `claude/game-aspect-ratio-support-bvtqnt` and
  `claude/2600-bomb-handoff-touch-yj7y74`.

- **v0.6.1** (2026-12-06, owner's request): the graphics pass, the colour check, the Maze Dash warm-up maze
  and open exit, and the forgiving Floe Builder (see the next two sections). Versions stay on 0.6.x patch
  numbers: never go to 0.7 without the owner's permission.

- **v0.6.0** (2026-12-06): first Tauri release, plus gamepad B steps back like Esc, the d-pad reaches
  Quit ✕ (last stop of the settings row, or up from it), Four Walls co-op starts with one ball and adds
  one about every 15 s (`ramp`, `gap`), Brick Rain versus junk rows (`attack`, `raise`, `junkTarget`).

- **Repo is public since 2026-12-06** (so is.gd/2600ways and the README download links work for everyone,
  and GitHub's arm64 runners are free).
- **Desktop app is Tauri since 2026-12-06** (merged from `size-check`; dev/TAURI.md), released in v0.6.0.
  Saved settings/best scores start fresh after upgrading from v0.5.0 (the web view storage moved).

- v0.5.0 released 2026-12-05 (Brick Rain, Firefly Hedge with part two, Esc steps back, animation pass). v0.3.0 released 2026-12-05 (computer players, Maze Dash race kinds). v0.4.0 prepared (see below):
  split screen, touch menus, Esc/quit, game preview, menu music, controls help. All 20 games play with 1–4 players in co-op at five
  difficulties; 13 also have a competitive mode (versus or take turns); 16 have computer players.
- **Packages** (Build workflow): Windows installer, MSI + portable exe; macOS universal dmg + zip (ad-hoc signed);
  Linux deb, rpm, pacman, AppImage, tar.gz (x64, plus arm64 for deb/rpm/AppImage/tar.gz); Android APK;
  single-file HTML and a web zip. Files get stable names, so the README's `releases/latest/download/…` links work.
- **Releases:** push a `v*` tag, or Actions → Build → Run workflow with a version. See dev/RELEASING.md.
- **Player docs:** README.md (front page), docs/install.md, docs/guide.md, docs/controls.md, docs/faq.md,
  docs/games/ (one page per game). Screenshots/GIFs in docs/media, made by tools/capture.mjs + tools/banner.mjs.
- **Issue forms** for bugs and game feedback in .github/ISSUE_TEMPLATE.
- Tests pass: smoke (every game, 1 and 4 players), mechanics, menu flow.
- Fixed this session: player 1's blue was invisible on the blue water in Fuel River, Floe Builder and
  Crossing Rush (water is now darker); the pause screen's controls hint ran off the screen (now wrapped);
  long game descriptions overlapped the CONTROLS heading in the game list (now sized to fit).

## Android full screen (owner's request, 2026-12-07, v0.6.2)

- On a Retroid Pocket G2 (1920×1080, 16:9) the status bar showed and the game had black bars at the
  sides (the bar made the view shorter than 16:9). The APK now hides the status and navigation bars
  (`android-src/MainActivity.java`, copied in by the Build workflow; swipe from an edge shows them
  briefly) and `capacitor.config.json` stops Capacitor padding for them (`SystemBars`).
- Landscape is now fixed (`screenOrientation="landscape"`, no sensor rotation). The old `sed` that was
  meant to set `sensorLandscape` never matched the generated manifest, so earlier APKs weren't locked
  at all; a `grep` now fails the build if the patch doesn't apply.
- Not built locally (no Android SDK in the cloud session): check the CI APK on the G2.
- **Quitting** (owner's request, same day): B in the game list → *Who is playing?* → B again asks
  "Quit 2600 Ways?" (it used to clear the players first, and Android couldn't quit at all). The
  Android app now quits like the desktop app, through a small native plugin `W2600.quit` in
  `android-src/MainActivity.java` (`ANDROID`/`quitApp()` in src/main.js). On the join screen, Esc, the
  touch back button and the last person's B ask to quit and keep the players if you keep playing; B
  from one of several people still makes that player leave. Browsers keep the old steps (no quitting a
  tab). tests/flow.mjs covers desktop, gamepad and a mocked Android app.
- Android's back gesture now goes to the page as the `w2600back` event (`OnBackPressedCallback` in
  MainActivity) and counts as one Esc press (`input.pressEsc()`): back a screen, pause a game, and from
  the menus "Quit 2600 Ways?". It used to close the app straight away.
- Still open from the aspect-ratio plan: no pixel-density cap (sharper on 1080p handhelds), and
  screens that aren't 16:9 (phones, Steam Deck, 4:3 handhelds).
- Lessons from the whole project are collected in dev/lessons-learned.md (not for release notes).

## Iron Yard tank AI (owner's request, 2026-12-07, v0.6.2)

- Owner: the tank computers "continuously hug the wall and rarely fire at players". Measured headlessly
  (12 seeds, 90 s, one computer player): enemy tanks spent ~50% of their time against walls and fired
  ~8 shells a minute; they drove straight at the nearest player and turned at random when blocked.
- Both sides now path on a shared 20 px grid (`navGrid`/`navStep`, squares kept 14 px clear of walls,
  steering two squares ahead). Enemy tanks hold a firing distance in sight, back off when close, react
  0.5–1.3 s after first spotting a player, aim with an error that grows on easy difficulties and lead
  moving targets; reload is `(4.6 − 0.12·squad, min 3.2) / √density + up to 1.2 s`.
- The computer player turns proportionally (no more swinging past its aim, which is why it rarely fired),
  keeps a firing distance and dodges shells that will pass within 15 px in the next 0.7 s (chance =
  skill), by driving forward or back out of the line.
- Result (same harness): enemies ~8% of the time near walls, 18–47 shells/min. One computer on Normal:
  lasts ~76 s (was 84), 33 kills (was 21), score 21k (was 11k); Arcade ~46 s (was 70), Story stays 90 s.
  Duels: ~23 shells/min per computer (was 11–18). Needs a playtest with people, mainly Normal and Arcade.
- Owner's request the same day: **every enemy tank destroyed gives the team one extra life** (co-op;
  duels already have endless lives). With it, one computer player on any difficulty never runs out in a
  10-minute run: it kills ~4 tanks per death, so lives pile up. The owner then chose **a life every 3
  kills, capped at 9 lives** (`KILLS_PER_LIFE`, `MAX_LIVES`; Story starts at 9, so there it only refills).
  With 3 kills the computer player still never ran out in 10 minutes, so the owner moved it to **a life
  every 5 kills** (cap stays 9). Harness, one computer, 10 minutes: Normal ends after ~6 min, Arcade
  after ~3.3 min, Story usually lasts the full 10.
- Owner: enemy tanks in sight "just turn to aim and don't move around". Now an enemy that can see a
  player sometimes (45% right after a shot, 5% per look otherwise) drives to an open spot 110–200 px off
  to the player's side (`maneuver`, 0.8–2 s, along the path grid), then turns to aim again. In-sight
  time spent moving went from ~40% to ~55%.
- Owner: "no overlapping tanks". Tanks are now solid to each other (`TANK_GAP` 20 px centre to centre):
  a move may not bring two tanks closer (moving apart is allowed), `separate()` pushes any overlap apart,
  `unstick()` spawns clear of other tanks (stepping sideways when a column is full) and big squads fill
  columns of 9. Harness: tanks were overlapping ~6% of the time, now never (closest 20.0 px). Side
  effect: enemies block each other, so one computer player now lasts much longer (10-minute runs:
  Normal ~590 s, was ~372; Arcade ~576 s, was ~198). Retune if playtests feel too easy.
- Owner chose **real friendly fire** for enemies: enemy shells hit enemy tanks (their own only after a
  bounce). An enemy holds fire while an ally is near its line of fire (`allyInLine`, checked 60–100% of
  the time by difficulty) and half the time repositions; accidents still happen. Friendly kills give no
  points but count for the squad and the 5-kills life.
- Owner: enemy pathfinding "horrible, even spinning in place"; "let them explore around to find human
  players". Enemies no longer know where players are: they see players within 260–320 px (by difficulty)
  with a clear line, hear player shots within 220 px, and share the last sighting (`intel`). Some tanks
  (`listens`, 35–80% by difficulty) head for fresh sightings; the rest explore squares the squad hasn't
  passed lately (`visit`, `waypoint`). Steering drives and turns at once (turns on the spot only past
  ~70°), `navStep` aims for the farthest point along the path it can drive to straight (`clearRun`), aim
  error is re-picked only after a shot, and a tank making no progress for 1.2 s backs out and re-routes.
  Harness (2 s windows): "turned 180°+ while moving under 30 px" went from 18–26% to 2–3%; a squad finds
  an idle player in ~3 s (Arcade) to ~7 s (Story). Enemy reload base 4.6 → 3.6 s.
- Balance after all of this: one computer player now gains lives faster than it loses them (it kills 7–8
  tanks per death) and lasts 10 minutes on every difficulty; reload speed barely changes that. The bot
  dodges better than most people, so playtest before retuning (options: more kills per life, faster reload).
- tests/bots.mjs etc. were not run (no local server allowed in that session); a headless sweep over every
  difficulty, mode and 1–4 players found no errors.

## Fuse Catch: hand-offs and touch drag (owner's request, 2026-12-06, v0.6.2)

- The owner found the computer team-mate "too perfect". Its bot now leaves bombs falling near a person
  (within `HANDOFF` = 60 px of their buckets and reachable in time) to them and steps out from under them.
  A handed-off bomb stays theirs while they stay near it (no last-moment rescue); the bot takes it back
  only if they go off after another one. Players now have `p.bot`. Test: tests/bots.mjs (idle person: 0 near bombs taken).
- Touch with one person (computers allowed): drag the buckets (`touchDrag: true`, `game.touches`, see
  dev/BUILDING.md "Drag control on touch"). A finger up to 40 px off the buckets grabs them; they keep the
  offset, never jump to the finger; no stick or A/B is drawn. Docs: controls.md Touch, the game page, help screen.
- Untested on a real phone; the hand-off distance wants a playtest with people.
- Then (owner's request, after comparing with the classic genre's rules): bomb speed and drop rate stop
  rising after wave 8 (`TOP_WAVE`; waves still get longer), a lost bucket comes back every 1,000 points up
  to the starting stock (`bonus()`, sound `extra`, "+1 BUCKET"), and after a miss the wave you drop back
  to is half as long (`startWave(w, true)`). Test: tests/mechanics.mjs `fuse-rules`.
- Its own hand-written tune (`'game:fuse-catch'` in src/audio.js: a cheeky E-minor villain caper with a
  ticking fuse), which speeds up each wave via `game.musicRate` (up to 1.28x; `audio.music(name, rate)`
  works for any game). The owner asked for "appropriate tunes"; it is original, like every other tune.
- Docs media (GIFs) were not re-captured: the look is unchanged except the new banner.

## Graphics pass and colour check (2026-12-06, v0.6.1)

- Picked up the unfinished pass from commit `b9b8caf`, re-applied it and finished all 20 games (10 agents,
  two games each, then a lead review of 9-theme contact sheets). Every game looks better while keeping the style.
- **Colour check:** players are blue, red, green, yellow. `src/gfx.js` now has `colorDist()` (Lab distance),
  `playerGap(P, c)`, `FOE_GAP` (24) and `foe(P, prefer)`, which returns the first preferred palette colour
  that clears FOE_GAP from every player colour in the current theme. All enemies, enemy cars, robots and
  hazards use it (or a per-theme pick checked with playerGap), and most also got a shape no player has
  (hollow enemy tanks, boxy traffic, striped hazard walls, dark machine strikers). Nord is the tightest theme
  (gaps of 24–25, because its pink == purple sits near its red).
- **Rose Pine blue** changed from `#31748f` to `#3e8fb0` (Rose Pine Moon's pine): the old one was too dark
  for the blue player on dark scenes.
- **Hive Breaker:** the spinning enemy was a pinwheel with four hooked arms that could read as a hateful
  symbol. It is now a saw disc; the mine is a round sea mine. Never draw hooked four-arm crosses.
- Docs media re-captured with tools/capture.mjs, howto.mjs and banner.mjs.
- Leftovers fixed the same day: Fuel River spreads players over both channels when the river splits;
  Night Drive split screen draws each player's day bar in screen space under their label and lowers the
  sun; Brick Rain's row-clear flash is a white bar with grey edges on Latte. The Maze Dash bot test no
  longer flakes now that co-op maze 1 is easy (20 of 20 runs scored).

## Maze Dash warm-up and Floe Builder made forgiving (owner's request, 2026-12-06, v0.6.1)

- The owner calls Maze Dash by the real cartridge's name; it stays out of code and docs.
- Maze Dash co-op maze 1: no hunters, braid 1 (no dead ends) and 45% of the inner walls knocked through.
  The exit is now a gap in the outer wall in the corridor colour, with bright arrows sliding out (was green).
- Floe Builder: a landing up to `EDGE` (8 px) past a floe's edge pulls you onto it (`catchFloe`). Falling in
  or walking off starts a `SWIM` (1 s) swim: left/right to reach a floe, else you sink (`fallIn`, `p.swim`).
  The team gets 3 more lives at the start and one more every `LIFE_EVERY` (1,000) points. The bot swims to
  the nearest floe edge.

## Tauri desktop app (prototype 2026-12-05 on `size-check`, merged to main 2026-12-06, not released)

- Replaces Electron with Tauri 2 (details in dev/TAURI.md). CI builds it and a `sizes` job
  compares every package with the latest release. Tauri sizes: AppImage 88.1 MB (was 77.5 MB before
  8c0956d), deb/rpm 2.6 MB, tar.gz 1.6 MB, dmg 4.2 MB, Windows setup 2.2 MB. v0.5.0 Electron: AppImage
  121 MB, dmg 214 MB, Windows setup 116 MB.
- **Sound fix (8c0956d):** `bundleMediaFramework` must be `true`. Without it the AppImage's bundled
  WebKitGTK/GStreamer 1.20 (Ubuntu 22.04) looks for plugins in Ubuntu's folder, finds no audio sink on
  Arch/SteamOS and the games are silent. System GStreamer plugins don't load into the bundled 1.20.
- Tested: starts on Omarchy (AppImage and tar.gz); on a Steam Machine with a Steam Controller in Desktop
  Mode and through Steam (gamepad works well). **Sound confirmed working** by the owner on the Steam Machine
  with the GStreamer AppImage (8c0956d, 2026-12-06). Still to check: Game Mode, Windows/macOS web views.
- **Idea: slim SteamOS-only AppImage (3–4 MB)** using libraries SteamOS already has. First check on SteamOS:
  `pacman -Q qt6-base qt6-webengine qt6-webchannel webkit2gtk-4.1`. If webkit2gtk-4.1 is there, a slim
  Tauri AppImage is simplest; if only qt6-webengine, a small C++ Qt shell (Chromium engine, same
  `w2600Desktop` bridge, C++ port of steam.rs) built against SteamOS's Qt version; neither = no slim
  build. Name it `2600-ways-steamos-x64.AppImage`; is.gd/2600ways must stay on the full AppImage.
  Risk: Valve can change system libraries in any update, so add a start-up check with a kdialog message.
- is.gd/2600size (can't be deleted) pointed to a temporary copy that has been removed; it now 404s.
- 2026-12-06: arm64 Linux builds (ubuntu-22.04-arm runner) and a pacman package (the .deb repacked with
  makepkg in an Arch container) restored every v0.5.0 download; new: arm64 .rpm and Windows .msi.
  Linux packages depend on GStreamer base + good plugins. Add to Steam uses artwork built into the program
  when there's no resource folder (portable .exe, .tar.gz). electron/ and tests/steam.cjs removed; the Rust
  tests cover Add to Steam. macOS bundle ad-hoc signed (`signingIdentity: "-"`).

## v0.4.0 work (2026-12-05): exit, preview, music, controls help

- **Esc:** the keyboard's Esc is its own input now (`esc`/`escP` in src/input.js), no longer Start, so it
  never starts a game. Menus: back a screen (picker, join→title, over/turn→hub). Game: pause/resume.
  Desktop app (`CAN_QUIT()`, bridge `w2600Desktop.quit` → `app.quit()`): Esc on the title or game list
  opens "Quit 2600 Ways?" (Enter quits), plus a Quit ✕ button in the hub header and "Quit the game" in
  the pause menu. In a browser, Esc in the game list goes back to the join screen. tests/flow.mjs covers
  both (desktop bridge mocked).
- **Preview:** the hub's info panel runs the selected game silently with two Hard computer players
  (`Hub.stepPreview/drawPreview`; people-only games get a wandering demo input). Restarts after 45 s or
  game over. On touch the preview is the play button.
- **Menu music** (src/audio.js `audio.music(name)`, called every tick): two original loops written as
  note strings, 'title' (title + join) and 'menu' (hub), on their own gain bus with fades. Sound setting
  cycles on / no music / off (`settings.music`). Untested by ear in the cloud session: needs a listen.
- **Game music** (released in v0.4.1): src/music.js has a STYLES entry per game id
  (tempo, key, scale, 4-bar chord progression, bass/arp/drum patterns, lead density and wave). `gameTrack(id)`
  composes an 8-bar loop with a seeded motif (same tune every time); audio.js plays it as `'game:<id>'`
  at gain 0.2 (menus 0.32) during Play and Turn, off on game over. All tunes are original, in the genre's
  mood; never copy a real game's tune. tests/flow.mjs checks each game switches to its own track
  (`__w2600.music`). A new game needs a STYLES entry or it plays silently. Needs a listen too.
- **Controls help** (`Help`, H/F1 or the settings row's "Controls ?"): a drawn keyboard with each
  player's keys in their colour. The settings row shrinks its text when it would overflow.
- tools/capture.mjs `menus` re-makes only the menu pictures (now incl. controls-help.png).

## Brick Rain, one Firefly Hedge, Esc steps back (released in v0.5.0, 2026-12-05)

- **Esc** (src/main.js): game list → *Who is playing?* → Esc clears the players → Esc asks
  "Quit 2600 Ways?" (desktop) or goes to the title (browser). Title Esc still asks to quit. tests/flow.mjs covers it.
- **Firefly Hedge I and II are one game** (`firefly-hedge`): gardens 1–3 are part one (garden A); clearing
  garden 3 plays story act 1 with "PART TWO · THE GARDEN FIGHTS BACK" (`interlude.part2`), then part two's
  rules apply (`get variant2()` = level > `PART1`), gardens B C D E rotate, and a story scene follows every
  second part-two garden. firefly-hedge-2.js and its docs/media are gone.
- **Brick Rain** (`src/games/brick-rain.js`, slot 14): falling blocks with the seven four-square shapes.
  Co-op: one `Well` of 10 + 6 per extra player columns; every player has their own falling brick above
  their lane (arrow), ringed in their colour with a landing outline; falling bricks block each other (a
  brick resting on a team-mate's falling brick doesn't lock). Rescues (well wiped on top-out): Story 2,
  Easy 1, else none. Versus: a 10-wide well each, side by side (own drawing, not `split`), top-out = out,
  `versusEnd = 'score'`. Also take turns. Gravity follows the usual level curve / `diff.speed`; 10 rows a level.
- Brick Rain bot (`brickBot`): tries every turn and column, scores the stack (height, holes, rows with
  holes, bumpiness, rows cleared). Co-op: works its lane ±2 columns, plans around team-mates' planned
  landing spots *and* their fall paths (without that they filled each other's gaps and stacked towers),
  re-plans only while near the top or when a sideways step was blocked. Normal, 6 runs each:
  solo never topped out in 3 min (~95 rows); 2 bots 47–180 s; 4 bots 36–88 s.
- The owner found the computers far too fast to follow, so `brickBot` acts on only one look in four
  (quarter speed). Normal, 3 min: solo ~25 rows; 2 bots last the full 3 min; 3 bots 115–180 s; 4 bots 78–135 s. Co-op is hard by nature
  (one gap blocks a 28-wide row): **needs a playtest with people**, may want slower co-op gravity.
- **Versus junk rows (v0.6.0):** clearing 2/3/4 rows sends 1/2/4 grey junk rows (cell `'G'`, one gap,
  same gap per batch) to the living opponent with the highest score. They wait in `p.incoming` (meter left
  of the well) and rise when the target's brick locks; the target's own clears cancel them first. Balanced
  by bots only: 2 computers still finish (~7 min on Normal).

## Firefly Hedge I and II replace Keep of Keys I and II (2026-12-05, after v0.4.2)

- `src/games/firefly-hedge.js` (class `HedgeGame`, `hedgeBot`, the four `GARDENS`) and
  `firefly-hedge-2.js` (variant 2). Original maze-chase games: fireflies, spiders, a web, dew,
  moonflowers, a beetle; the gardens are original 39x15 layouts (left half + mirror), checked for no
  dead ends and every dew reachable. Grid positions are `gx/gy` (tiles); `x/y` are pixels (synced).
- II amplifies what sets a genre sequel apart: a new garden every time (B C D E rotate; E wraps top to
  bottom via `V` columns), thorn gates `g`/`h` that take turns every 4 s (`gateT`), spiders that pick a
  new temperament on every outing and spin sticky webs (half speed; moonlight melts them), a beetle that
  flees and drops 50-point seeds, an original three-act story (`interlude`) after every second garden,
  and slightly faster fireflies. Gates are only shortcuts: every dew is reachable with all gates shut.
- Both have bots and take turns. Only Vine Runners and Shaft Rescue are left without bots.
- (Later the same day merged into one game; see the section above.)
- Never name or copy a real game's characters, mazes, names or tunes (see .claude/CLAUDE.md).

## Animation pass (2026-12-05, after v0.4.2)

- Vine Runners: after a room change both edges stay shut for 1.2 s (`settle`), so the team can't be
  dragged back and forth between rooms (the preview flipped ~24 times in its first 10 s). Runners have a
  3-frame run cycle and a jump pose. The preview's demo players (people-only games) both mostly head right.
- Walking figures no longer slide: Volt Maze (players, robots), Jungle Strike (commandos, soldiers), Floe
  Builder (run + jump), Crossing Rush (hop), Fuse Catch (bomber bobs), Shaft Rescue (miner waves), Keep of
  Keys I/II (dragon second frame `DRAGON2`); Iron Yard treads roll (`t.tread`). All docs media re-captured.
- On the laptop (no global Playwright): `NODE_PATH=/usr/lib/node_modules/@playwright/cli/node_modules` and
  a `-r` preload that makes `chromium.launch` use `/usr/bin/chromium` runs the tests and tools.

## Touch menus (2026-12-05, after v0.3.0)

- The user found touch on the menus confusing (tap or joystick?). Menus are now tap-only: `input.touch.pad`
  turns the stick and A/B zones on only while a game is played (set in main.js `tick`). Title: a tap
  starts with touch as P1. Join: tap an empty card to join / add a computer, tap a computer or your own
  card to remove it, green PLAY button; ◀ back to the title. Hub: tap a game to select, again (or the
  PLAY button under the info panel) to play; settings row tappable. tests/modes.mjs taps through it.

## Split screen in the driving games (added 2026-12-05, after v0.3.0)

- The user asked for an extra split-screen mode for up to 4 players in the driving game, and then
  clarified: **one race, the same cars, seen from each player's car**. Both driving games have it
  (mode `versus:split`, shown as "Split screen"). Generic support in `src/game.js` (`split`,
  `splitViews`, `inView`, `drawSplitFrame`), `scale()` in gfx.js, mode title in main.js.
- Apex Grand Prix: one 18000-unit race; a camera and a clock per car; checkpoints add 12 s (+6 on
  Story/Easy); first to the flag wins, then finish order, then distance for those out of time. Rivals
  are see-through (cars don't collide).
- Night Drive: one shared road; bends are fixed along the road (`curveAt(d)`), traffic is shared
  (`this.cars`, by distance) and topped up out of everyone's sight; rivals are drawn as cars in their
  colour (lit at night) and running into one slows you. Three days; under the quota at day's end = out;
  highest score wins. Passing is a little easier than solo co-op because cars passed by one player are
  passed again by the others. Balanced by bots only: needs a playtest with people.
- Night Drive traffic no longer uses pink (it looked like P2's red).
- Docs: guide "Split screen", game pages, README (📺 mark), FAQ, controls. Clips:
  docs/media/versus/apex-gp-split.gif, night-drive-split.gif. tests/modes.mjs covers it.

## Computer players (added 2026-12-05, v0.3.0)

- `src/bots.js`: driver `makeBot(def, diff, seed)` (reaction time 0.3 s on Story to 0.06 s on Arcade,
  random hesitations, `tap`/`holdDir` for press-per-action games) and helpers (`Bot.to/near/turn/miss/bfs`).
  Skill per difficulty `BOT_SKILL = [0.3, 0.48, 0.66, 0.82, 0.95]`.
- Each of 18 games has `bot(g, p, m)` in its def. The two adventure games (vine-runners,
  shaft-rescue) have none: `inPlay()` in main.js leaves computer slots out of them, and
  the info panel says "COMPUTER PLAYERS: none, people only".
- Shell: slots `{device:'cpuN', bot:true}` after the people. Join screen right/left (or tap cards) adds/
  removes; hub setting "Computer: N". A computer's take-turns turn starts after 1.6 s and never records a
  best score. Standings mark "(CPU)".
- tests/bots.mjs (in CI): every bot beats an idle player over 75 s on Normal; a person + 3 computers at
  every difficulty; 2 computers finish every versus mode; take-turns flow; adventures leave them out.
- Bot quality (90 s, Normal, 1 bot): all reach level/wave 2+ except Four Walls and Rink Rally (games
  without levels). Weakest: Maze Dash versus (hunters catch them often), Four Walls with 3–4 balls.
- Found while testing: **Four Walls co-op with 4 players ended in ~15 s even with nobody playing** (four
  balls served at once). Fixed in v0.6.0: co-op starts with one ball, one more joins every 15 s /
  density (up to one per player), a lost ball sets that back, new balls wait 1.5 s and start at 75%
  speed. Normal, 4 players: idle ~50 s, 4 computers ~100 s.
- Scratch tools used for tuning (not in the repo): an eval script (bot vs idle per game) and a per-frame
  tracer; tests/bots.mjs covers the essentials.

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
- **Touch:** back button top-left (opens pause with "Main menu" selected; again leaves); all
  menus tappable; tap a game once to select, twice to play. Corner taps are latched in src/input.js.
- **Docs:** every docs/games page has "How to play, step by step" (3–5 GIF steps from tools/howto.mjs)
  and a Modes section; guide.md has "Game modes"; controls/faq/install/README cover modes and touch back.
- Fixed: Keep of Keys II magpie could re-steal an item the instant it was tagged.
- Tests: tests/modes.mjs added (also in CI).

## Steam (added 2026-12-05, v0.1.0)

- `src/gamepads.js`: when Steam Virtual Gamepads (28de:11ff) are present, only those are used, so a
  controller doesn't join twice under Steam Input (Chromium still sees the physical devices on Linux).
  All gamepad slots are scanned (Steam's pads are often at index 4+); pad ids are `gp<index>`.
- Add to Steam (`src-tauri/src/steam.rs` since 2026-12-06; was `electron/steam.js`) writes `userdata/<id>/config/shortcuts.vdf` (binary VDF) for every
  Steam account and copies artwork from `assets/steam/` into `config/grid/`. Refuses while Steam runs
  (Steam would overwrite the file). Settings-row item "Add to Steam" (desktop only, hidden when launched by
  Steam) and `--add-to-steam` CLI. Fullscreen automatically on Steam Deck / gamescope / Big Picture.
- Tested: unit tests (tests/gamepads.mjs, Rust tests in steam.rs), and on 2026-12-05 on a real Steam
  Machine (SteamOS) with a Steam Controller: Add to Steam and Steam Input work. Not yet tried on a Steam Deck.

## Not done yet

- **F-Droid (2026-12-18):** v0.7.1 is ready for F-Droid. **On hold until 2027-06-06 (owner's choice):** F-Droid's inclusion policy asks for 6 months of public, maintained history and the repo went public 2026-12-06. The recipe's `commit:` is now the full hash, as fdroiddata requires (no tags). At send time, update the recipe to the latest release. Left: the owner forks gitlab.com/fdroid/fdroiddata, adds `metadata/io.github.farrooss.w2600.yml` (copy of dev/fdroid/), commits "New App: io.github.farrooss.w2600" and opens the merge request. For later releases: `npm version x.y.z` (sets versionCode = major*1000000 + minor*1000 + patch), add `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`, then `git push --follow-tags`; F-Droid picks up `v*` tags by itself once listed. F-Droid signs with its own key, so a GitHub APK must be uninstalled first.

- **Owner's to-do, website search setup (2026-12-09, owner will do it later):** in Cloudflare, make the apex
  redirect rule skip `/robots.txt` (exact expression in dev/WEBSITE.md); merge `ccr-baa1ecae-skagwx`; add the site
  to Google Search Console and Bing Webmaster Tools and submit https://tomotiki.app/2600-ways/sitemap.xml.
- Steam Deck short link: https://is.gd/2600ways (made 2026-12-05) redirects to
  `releases/latest/download/2600-ways-linux-x64.AppImage`; used in docs/install.md. is.gd links can't be
  edited or deleted, so keep that asset name. Works for everyone since the repo went public (2026-12-06).
- **Android signing key: done 2026-12-09.** The three `ANDROID_*` secrets are set; the key is a PKCS12
  keystore (alias `2600ways`, RSA 4096, valid to 2054, SHA-256 6C:EC:09:29:…:4B:BE:8B) kept only on the owner's
  laptop in `~/.local/share/2600-ways-signing/` (back it up: losing it means players must uninstall again).
  Build run 48160650787 signed the APK with it. Next release notes: Android players uninstall one last
  time (debug key → own key); after that, updates install over the old version.
- macOS build is ad-hoc signed only (Gatekeeper warns on first open). Windows build is unsigned (SmartScreen warns).
- Tauri builds not yet tried on real machines: Windows, macOS, arm64 Linux, the pacman package, SteamOS
  Game Mode (dev/TAURI.md "Tested so far"). Done: the AppImage with bundled GStreamer has sound on SteamOS
  (owner checked on a Steam Machine, 2026-12-06).
- **Social preview and topics: done 2026-12-09.** docs/media/social-preview.png is the repo's social preview;
  topics: arcade, retro, game, games, local-multiplayer, coop, atari-2600, tauri, javascript, linux, steam-deck, gamepad.
- Difficulty is tuned only by automated bots. It still needs real playtests, with 1 and with 4 players.
- Graphics pass and colour check: done 2026-12-06 (see "Graphics pass and colour check" above).
  Only people can say if the new art is better; playtest it.
- **Four Walls bot test fails in CI** (owner's request 2026-12-07: fix it): tests/bots.mjs reported
  "FAIL four-walls: computer 240 pts in 75s, idle 300 pts in 21s" (Build run 47801630415, commit eede0ca,
  before the Iron Yard work). The idle player out-scores the computer, so either the bot plays badly or
  idle play earns points; find out which and fix it.
- **Brick Rain outline** (owner's request 2026-12-07): "remove line around falling blocks in games
  without computer players co-op". The falling brick is ringed in its player's colour
  (`src/games/brick-rain.js`, "falling bricks: … ringed in its player's colour"); drop that line in those games.
- **Screen sizes, 4K and a Steam Deck mode** (owner asked 2026-12-07; suggested, not started). How it works
  now: everything draws on a 640×360 picture (`W`/`H` in `src/util.js`), scaled to fit with bars
  (`resize()` in `src/main.js`), sharpness capped at devicePixelRatio 2. Steps:
  - Desktop window: no size in `src-tauri/tauri.conf.json`, so Tauri's 4:3 default opens with bars. Set a
    1280×720 start size and a 640×360 minimum (below that the size-8 text gets unreadable).
  - Maze Dash lights-out layer is a fixed 1280×720 canvas (`src/games/maze-dash.js`), soft at 4K; size it to
    the real canvas.
  - Glow (`shadowBlur` in `src/gfx.js`) is costly at 4K; check frame rate there on a weak GPU.
  - **Steam Deck mode**, switched on automatically with the same detection as `wants_fullscreen()` in
    `src-tauri/src/steam.rs` (pass a flag to the page): smallest text at least size 10, glow off by default,
    optional 40 fps drawing (game logic stays 60), Deck-style button hints and no keyboard hints.
  - 16:10 screens: see "16:10 frame" below (phase 1 done; phase 2, real 640×400 playfields, open).

## 16:10 frame (owner's request, 2026-12-09, phase 1)

- Screens taller than 16:9 get up to 40 more rows instead of bars (`MAX_EXTRA`, `padT`/`padB` in
  `resize()`, src/main.js); the Steam Deck's 1280×800 is exactly 2× 640×400. Taller screens (4:3) still
  get bars for the rest. `(ox, oy)` stays the 640×360 picture's corner, so taps and games are unchanged.
- Games still play on 640×360. Half the extra rows sit above: the HUD strip (`drawHud`, same for every
  game) reaches up into them with its text centred (`hudY()`); half below: a `bg2` floor strip. Menus and
  overlays fill the frame with the theme background (`fillScreen`).
- The touch stick is now drawn where the finger is (it used screen fractions × 640/360, off with bars).
- Phase 2, open: let games opt in, one at a time, to a real 640×400 playfield (a flag on the def, `H`
  per game instead of fixed 334/338/350 coordinates, bots and tests checked at both heights).

## Ideas for next steps

- Playtest each game on Story and Arcade, then adjust speeds and quotas.
- Online play is out of scope for now (local only).
- Versus modes are balanced only by bots; playtest them with real people (especially Four Walls and Maze Dash).
- Playtest the computer players against people at each difficulty; Story bots may still be too good in
  some games (Apex GP, Hive Breaker) and too weak in others (Maze Dash).
