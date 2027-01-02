# Fixed bugs

A log of bugs found in playtests and how they were fixed: what the player saw, the cause, and the fix.
Newest first. Add an entry for every bug fix.

## 2026-12-22 — Players and enemies on top of each other (branch `guide-spacing`)

### Computer players piled up and moved as one in most games
- **Seen:** the owner: in the guide's pictures and GIFs players overlap for a long time or move in step.
- **Cause:** every computer player ran the same logic on the same target (nearest gem, lowest bomb, middle of the road),
  so they ended up in the same spot doing the same thing. Some capture scripts also gave every player the same input.
- **Fix:** computer players share out targets, lanes and rows, and ease apart when they get close (`Game.makeRoom`,
  the `Bot` helpers); soldiers, robots, spiders, sparks and tanks keep apart too. The capture tools film real computer
  players and pick a run where nobody overlaps. `tests/spacing.mjs` guards it.

## 2026-12-14 — Hive Breaker computer players (laptop session)

### The Hive Breaker computer players flew like crazy and crowded the hive
- **Seen:** the owner: "the computer players play like crazy", then "the bot moves too close to the core",
  then "TOO CLOSE to the hive, and the going back and forth changing direction is not natural". They also
  took a team-mate's cannon for "something firing at the player from the left".
- **Cause:** the bot steered at full stick toward a point 2 px wide, so it overshot on every look (4–13
  direction changes a second, worse on harder difficulties), and every change of left/right turned the jet
  round; it picked a new target cell every look, dropped a dodge after one look, chewed deep into the shield
  (touching the core bounces you), and called the cannon before the core's row was open. The cannon bolt
  killed team-mates in its row on Normal and harder.
- **Fix:** the jet always faces the hive and flies backwards to the left (its engine idles while it backs off),
  so shots always go right. The cannon bolt never hurts team-mates on any difficulty. Energy no longer needs
  contact: every second cell shot away gives 1 energy (chewing still gives 1 per cell), so the bot never touches
  the hive. It waits at one of two spots (90 px in front of the shield, or just right of the grey zone) and
  glides to the other when the mine settles near its own; it keeps a gap from the mine by drifting along its
  firing line with a side chosen once, breaks away only if the mine gets very close, holds a swirl dodge until
  the swirl has gone by, spreads team-mates over rows, eases into place (stick in proportion to the distance,
  plus the hive's drift), and calls the cannon once the core's row is open, leading the hive's drift when it
  shoots the cells blocking that row. Measured over 45 s with two bots (Story/Normal/Arcade): never closer than
  80 px to a shield cell (was 2–8 px, and within 30 px a fifth of the time), 0.6–1.3 reversals a second
  (was 3.7–13), 5–6 hives broken (was 3–4), almost no deaths. Media re-made; tools/capture.mjs films Hive
  Breaker with its real computer players (`REAL`), and how-to step 1 starts near the hive so it shows chewing.
  tests/bots.mjs: Hive Breaker passes; Rink Rally and Four Walls each failed once at random (known flaky, untouched).

## 2026-12-10 — website download button on Android tablets (branch `claude/eloquent-franklin-nlnywk`)

### The home page offered the Linux ARM download on Android tablets
- **Seen:** on an Android tablet the big download button on the home page said "Download for ARM Linux" (or SteamOS)
  instead of Android.
- **Cause:** Chrome, Samsung Internet and Firefox show tablets the desktop site, whose user agent says
  "X11; Linux x86_64" with no "Android" in it; site.js then went by the platform ("Linux aarch64"), which it read
  as an ARM Linux board, and a 1280x800 touchscreen even passed for the Steam Deck.
- **Fix:** detection rebuilt on best practice: User-Agent Client Hints first (platform, CPU architecture,
  form factor), the user agent string as fallback, and the link next to the button names the guessed system
  ("not on Android? all downloads") so a wrong guess is one tap from the right file. A platform hint of Android,
  a Tablet form factor, or a Linux touchscreen on an ARM chip counts as Android; the Steam Deck check needs an
  x86 chip. A first attempt read the chip from the platform hint, which Chrome gives as just "Linux" there, so
  it would only have worked in Firefox; the CPU now comes from the architecture hint or navigator.platform.
  Checked with a Playwright script faking 18 systems (tablets in Chrome and Firefox, hints refused, phone,
  Raspberry Pi, Steam Deck, Linux, Windows on x86 and ARM, Mac, iPad, Chromebook) and on the built site.
  A Raspberry Pi with a touchscreen now gets Android too (rare; the link next to the button fixes it).

## 2026-12-09 (night) — website stuck on the previous release (branch `claude/docs-16x10`)

### The website didn't move to v0.6.8 after the release
- **Seen:** after v0.6.8 was published, no Website run followed; the site's downloads and Play page stayed on v0.6.7.
- **Cause:** the Build workflow publishes the release with its own `GITHUB_TOKEN`, and GitHub never starts other
  workflows from events made with that token, so site.yml's `release: published` trigger can't fire for our releases.
- **Fix:** the release job ends with `gh workflow run site.yml --ref main` (the job has `actions: write`);
  workflow_dispatch is the one event that token may start. Docs also brought in step with the 16:10 frame.

## 2026-12-09 (evening) — 16:10 frame (branch `claude/16x10-frame`)

### Touch stick drawn away from the finger on screens that aren't 16:9
- **Seen:** (found while adding the 16:10 frame) with bars at the sides or top, the on-screen stick ring
  and knob were drawn off from where the finger was.
- **Cause:** `drawTouch` placed them at the finger's screen fraction × 640/360, ignoring the bars.
- **Fix:** they are mapped through the same `ox`/`oy`/`scale` as taps (src/main.js).

## 2026-12-09 (later) — owner's reports (branch `claude/night-drive-game-bugs-zezofc`)

### Gamepads: one 8BitDo pad joined as two players (Steam machine, desktop app)
- **Seen:** with a Steam controller and an 8BitDo pad over Bluetooth, pressing A on the 8BitDo joined two
  players at once (P2 and P3), and both were then driven by the 8BitDo.
- **Cause:** under Steam every controller is seen twice: as itself and as Steam's virtual pad. We keep only
  Steam's virtual pads, recognised by vendor 28de / product 11ff in `Gamepad.id`. The desktop app on Linux
  uses WebKitGTK, whose `Gamepad.id` is only the device name, and there Steam's virtual pads are called
  "Microsoft X-Box 360 pad 0", "... pad 1". So Steam Input wasn't recognised and the 8BitDo was read both as
  itself and as Steam's copy. (The Steam controller itself showed only once: Steam holds it.)
- **Fix:** `isSteamVirtual` also matches the name "Microsoft X-Box 360 pad <n>" when no vendor is given (a
  real wired pad has no number). As a last guard for any platform, `TwinFilter` in src/gamepads.js:
  a join press that comes within 3 polls after another pad's press is held back until the two pads are
  known to be two people, and two pads whose presses keep coinciding are one controller, so the copy is
  hidden. Tests in tests/gamepads.mjs.

### Night Drive: players' cars fully lit at night
- **Seen:** at night the road cars showed only red tail lights, but the players' cars were still fully drawn
  in bright colour.
- **Cause:** `drawPlayerCar` had no night look.
- **Fix:** at night and in fog a player's car (and a split-screen rival) is a faint body with glowing red
  tail lights like every other car; only its number plate glows in the player's colour, so each person can
  find their own car.

### Night Drive: the light theme's night wasn't dark
- **Seen:** on the light theme (Latte) the night was pale grey.
- **Cause:** night colours came from the theme's background colours, which are light on a light theme.
- **Fix:** night sky, ground, hills and road use `nb`/`nb2`: the theme's background on dark themes, its text
  colour darkened (`shade` in gfx.js) on a light theme.

### Night Drive: no total number of days
- **Seen:** the HUD said DAY 1 with no total.
- **Cause:** co-op was endless (play until a quota was missed).
- **Fix:** co-op is a five-day trip; meeting the last day's quota wins. The HUD shows DAY 1/5 (split screen
  DAY 1/3) through the new `lastLevel` hook. Test `drive-trip`.

### Maze Dash (asked for): creepy tune in Lights out, Blockers walls look like the maze
- Lights out plays its own original tune (`game:maze-dash-dark` in audio.js: slow drone, music-box line,
  heartbeat) through the new `musicName` hook.
- A dropped wall in Blockers was a block in the player's colour that blinked before going; it is now drawn
  exactly like the maze's walls (the wall drawing treats blocks as walls), so nobody can tell it from a real one.
  At the owner's request it still blinks in its last 2 seconds, as before.

## 2026-12-09 — owner's playtest (branch `claude/nostalgic-game-bugs-fixes-q9acqc`)

### Vine Runners: 4 players not all visible on one screen
- **Seen:** with 4 players, not all runners showed on the screen at once.
- **Cause:** every runner on the vine was drawn on the exact vine tip, so up to 4 runners overlapped as one.
  Start and screen-entry spots were 14 px apart for 21 px wide runners, so they bunched up. Each runner's
  dark outline was drawn over the runner before it.
- **Fix:** several runners can hang on the vine at once, 28 px apart along it (`vineRiders`, `vineTip(d)`);
  they slide down as the one below lets go. `entryAt(i)` spaces start and entry spots 20 px apart. Outlines
  are drawn before all bodies. Test `vine-four` in tests/mechanics.mjs.
- **Also fixed:** a runner still blinking after a respawn could fall into a pit and sink out of view; it now
  climbs back out at the screen's entry edge.

### Firefly Hedge: movement felt diagonal, not as smooth as Maze Dash
- **Seen:** fireflies seemed to move along the paths in a diagonal way; cornering was not as smooth as in Maze Dash.
- **Cause:** input was reduced to one buffered direction (`p.want`), so a held diagonal used one axis only
  and a push into a one-way bend did nothing. Squares are 16x21 px and speed was counted in squares, so
  movers went about 30% faster on screen up/down than left/right, changing speed at every corner.
- **Fix:** Maze Dash's `wants()`/`playerTurn()` ported: a held diagonal takes either way at each centre,
  a push into a bend takes the bend, leftover distance carries round the turn. `stepMover` charges vertical
  moves TY/TX, so every mover has one on-screen speed in all directions. Test `hedge-corner`.

### Fuse Catch: only 2 buckets per player (seen after Play again)
- **Seen:** sometimes a new game (e.g. after Play again) started with 2 buckets per player instead of 3.
- **Cause:** nothing carried over between games. Buckets were `ceil(lives / players)`: one shared stock split
  between all players, so with team-mates or on Arcade each player got 2, and a single miss could drop to 2.
- **Fix:** `stack() = clamp(lives, 1, 3)`: 3 buckets each while the stock is 3 or more, fewer only below 3.
  Clearing a wave adds a bucket to the stock (`waveLife()`, up to 9). Test `fuse-buckets`.

### Fuse Catch: every missed bomb was the person's fault
- **Seen:** in co-op with a computer team-mate, the bombs that reached the floor were always the person's.
- **Cause:** the bot handed every bomb near a person to them and kept away, even when the person couldn't reach it.
- **Fix:** the bot predicts whether the person will get there; if not, it waits beside the bomb and dives in
  for a last-moment save (chance, reaction and aim by difficulty). Test `fuse-rescue`; the hand-off test in
  tests/bots.mjs now checks catches and bucket overlap.

### Floe Builder: jerky computer players
- **Cause:** the bot steered at a fixed speed with a 4 px dead zone, re-rolled its aim on the floe every look,
  and re-picked its target floe on the shore every look.
- **Fix:** steering in proportion to distance with a wider dead zone once stopped, one aim spot per landing,
  a kept target on the shore, and walking back along a floe well before the screen edge. Direction
  reversals per minute roughly halved.

### Floe Builder: game list preview showed both characters jumping together
- **Cause:** two identical bots on the same state made the same decision in the same frame.
- **Fix:** each bot waits its own short time (0.14–0.26 s) after a team-mate takes off, plus a tiny random
  wait per hop for players after the first.

### Floe Builder: extra lives too generous later on
- **Cause:** points per block, per counted block and per degree kept growing with the level, and so did the ice speed.
- **Fix:** `PTS_CAP = 5` (points stop scaling after level 5), `SPEED_CAP = 8` (ice speed stays at level 8's).
  Test `floe-caps`.

### Floe Builder: a fallen player sat still in the water
- **Fix:** a swimmer is carried at the row's ice speed and direction, plus their own paddling.

### Jungle Strike: players could ignore enemies by running ahead
- **Cause:** the view followed the players.
- **Fix:** the screen scrolls up on its own, fast with few enemies on screen and slow with many
  (`SCROLL_FAST`, `SCROLL_SLOW`, `THREAT_FULL`); players are kept on screen. Also new: a touch of bullet hell
  (heavy gunners firing rings, spreads on harder difficulties), gun/armor/1UP crates dropped more by tougher
  enemies plus a rare drifting crate, and a rewritten bot. Test `jungle-strike`.
- **Also fixed:** the player death burst appeared at an unset position; it now shows where the player was.

### Apex Grand Prix: couldn't see what's coming at full speed
- **Cause:** the camera kept the lead car at a fixed x = 420 of 640.
- **Fix:** the lead car sits at mid-screen when slow, moving back to about 38% from the left at full speed.

### Apex Grand Prix: sharp corner into bridges
- **Fix:** the road narrows into and widens out of each bridge over 200 px; collision follows the drawn
  rail, and a car that crashed on a rail is put back a little further in. Test `apex-camera-taper`.

### Volt Maze: no score per player, no sign a room was cleared
- **Fix:** per-player scores in the top strip, a "ROOM CLEARED" banner and bonus paid when the last robot
  goes (it used to be paid silently on exit), room goals (clear the room; a power cell every second room).
  Points go to the player who earned them. Test `volt-maze-goals`.

### Night Drive: roadside posts (request, not a bug)
- Runs of posts along both sides, outside the kerb; reflectors only at night and in fog. Test `drive-posts`.

### HUD: lives in player 2's colour (graphics plan phase 1, 2026-12-10)
- **Seen:** LIVES was red and the extra field (fuel, timers) yellow, the colours of players 2 and 4, so they read as belonging to a player.
- **Fix:** `drawHud()` / `drawVersusHud()` draw them in `p.fg`; the level label uses cyan only where it can't be mistaken for a player (`hudInfo()`).

### Text under size 8 and a cut-off hub title (graphics plan phase 1, 2026-12-10)
- **Seen:** Fuel River's FUEL depot label (6), Jungle Strike's 1UP crate (6), Four Walls' power-up marks (7), the mode-picker TEAM/VERSUS tags (7) and the help keyboard (6) were below the size-8 floor; the hub showed "Apex Grand P…".
- **Fix:** all raised to 8 (the fuel depot and 1UP crate drawn wider to fit); hub cards wrap a title that doesn't fit onto two lines. `Gfx.text` records anything under `TEXT_MIN` and tests/smoke.mjs fails on it (games, game list, mode picker, help).

