# Lessons learned making retro arcade games

What building this 20-game collection taught us, for the next game or the next project. The
details and dates are in dev/PROGRESS.md; this file keeps the lessons.

## Design

- **Make an original take on a genre, never a copy.** No real game's names, characters, art, tunes,
  maze or level layouts. Players will call a game by the cartridge it reminds them of; that name still
  stays out of code and docs. Original layouts take more work (check every maze for dead ends and
  that every pickup is reachable), but they're safer and they become the game's own.
- **A sequel amplifies what made the original fun**: new places every round, rules that change while
  you play (gates that take turns, enemies with moods), a short story between rounds. If it doesn't
  feel different enough, merge it into the first game as "part two" instead of shipping two games.
- **Shapes matter as much as colours.** Give enemies a shape no player has (hollow tanks, boxy
  traffic, striped hazards). Check every drawn symbol for unintended meanings: a spinning four-armed
  hook read as a hateful symbol and had to become a saw disc.
- **Forgiving beats strict.** Landing a little past an edge counts (a few pixels of grace), falling
  in gives a second to swim back, the first maze has no enemies and no dead ends, and extra lives come
  with points. People quit when a game feels unfair, rarely when it is too easy.
- **Co-op multiplies difficulty.** Four players at once is not four times the fun of one: four balls
  served together ended Four Walls in 15 seconds with nobody touching anything; one gap blocks a
  28-wide row in Brick Rain. Start co-op gently and ramp up (one ball, another every 15 s).
- **Competitive modes come from the genre.** Only games whose genre had local versus play get one
  (simultaneous versus, take turns, split screen). Several rule sets per game, inspired by the old
  variant menus but with original rules, give a lot of replay for little code.
- **Rewards can break balance.** "A life per kill" made a good computer player immortal. Tune rewards
  by measuring (every 3 kills, then every 5, capped at 9), not by feel.

## Colour and graphics

- **Every colour comes from the theme palette**, never hard-coded, so all 9 themes work.
- **Player colours must stay visible on every background in every theme**: blue on blue water was
  invisible until the water got darker. Enemies must never look like a player: pick their colour by
  measured colour distance from all player colours (`foe()`, Lab distance, minimum gap), per theme.
  Pink traffic looked like the red player.
- **Look at contact sheets** (every game in every theme side by side) to review art; one screenshot
  hides theme problems.
- **Nothing should slide.** Walking figures need even a two- or three-frame cycle; rolling treads,
  hops and bobs make a huge difference for little code.
- **Glow (canvas shadow blur) is expensive** at high resolutions; keep a setting to turn it off.

## Screen and devices

- **A small fixed logical screen** (640x360, scaled) keeps every game simple and fair, but the shell
  has to scale it well: limiting the pixel density makes 1080p handhelds blurry, and anything that
  takes screen space (an Android status bar) turns 16:9 into "slightly less than 16:9", which shows as
  black bars on the sides.
- **Android apps need explicit full screen**: hide the status and navigation bars in the activity,
  re-hide them when the window gets focus back, draw beside a notch, and stop the web wrapper
  (Capacitor) from padding the view for the bars. Lock the orientation to one landscape, not "sensor".
- **Verify build-time patches.** A `sed` that adds the landscape lock to the generated Android manifest
  silently matched nothing for several releases; follow every such patch with a `grep` that fails the
  build if it didn't apply.
- **Small text gets unreadable fast**: size 8 at 640x360 is the floor; handhelds want 10+.

## Input

- **Menus on touch are tap-only.** Mixing a joystick and taps on menus confused people; the
  on-screen stick and buttons appear only during play. Latch quick taps until the next frame so none
  are missed.
- **Esc (and gamepad B) always step back one screen**, never start anything; quitting asks first.
  Every button must be reachable with a d-pad alone.
- **Steam Input duplicates controllers**: when Steam's virtual pads exist, use only those. Scan every
  gamepad slot; Steam's pads often sit at index 4 or higher.

## Computer players

- **Write the bot to play well, then make it worse** with a skill value per difficulty: reaction
  delay, hesitation, aiming error. A bad bot can't be made good by tuning.
- **Too-perfect bots feel wrong**: computers placing bricks at full speed were impossible to follow
  and were slowed to a quarter. Bots that turn instantly swing past their aim; turn proportionally.
- **Bots in a team must plan around each other** (team-mates' landing spots and paths), or they
  undo each other's work.
- **Enemy AI that knows where players are feels like cheating; AI that wanders feels dumb.** What
  worked: limited sight and hearing, shared sightings, some enemies hunting and some exploring,
  pathing on a coarse grid with clearance from walls, backing out when stuck, solid units that don't
  overlap, and friendly fire they try to avoid.
- **Measure behaviour headlessly** before and after a change (time spent against walls, shots per
  minute, how long a bot survives, turns on the spot), over many seeds. Numbers caught problems that
  watching one game hid.
- **Bot-only balance is a starting point.** Bots dodge better than people and play differently;
  every difficulty and versus mode still needs a playtest with real people.

## Sound

- **Synthesize everything**: original tunes composed from a style per game (tempo, key, chords,
  patterns, a seeded motif) give every game its own music in a few kilobytes and never copy anyone.
- **Test sound on the real target**: the Linux AppImage was silent on SteamOS until it bundled its
  own GStreamer plugins. Cloud sessions can't listen; someone has to.

## Testing and tooling

- **Test hooks in the page** (start any game with any players, step frames exactly, drive players
  by bot) make smoke tests, rule tests, menu-flow tests and screenshots possible without flakiness.
- **Every game at 1 and 4 players at every difficulty** in a smoke test catches most crashes; a
  "computer beats an idle player" test catches broken bots and broken scoring.
- **Generate the docs media** (screenshots, step-by-step GIFs, banner) from scripts, so a graphics
  change can re-make all of it in one run.
- **Keep generated docs generated**: edit the generator, never the output.

## Packaging and release

- **The web build is the product; wrappers stay thin.** Tauri instead of Electron cut downloads from
  100–200 MB to 2–4 MB (88 MB for the AppImage with its own GStreamer).
- **Stable download file names** keep "latest release" links and short links working forever (short
  links can't be edited, so the asset name can't change).
- **Moving the desktop wrapper moves saved data** (web view storage); warn players.
- **Release notes say only what's new**, one paragraph per line (GitHub shows every line break).
- **Unsigned builds warn** (macOS Gatekeeper, Windows SmartScreen) and a debug-signed Android APK
  can't update in place; set up signing keys early.

## Working with the owner

- Keep one progress file current (state, open items, what's untested) so any session can pick up.
- Record what was measured and what still needs a person (a listen, a playtest, a real device).
- Players' docs and developers' notes live apart: players never see build instructions.
