# Graphics plan

A review of every visual in the game (all 20 games, menus, HUD, icons, store art and the website),
done on 2026-12-10 from the screenshots in `docs/media/`, the live site and the source. Nothing here
is built yet: this is a plan, to be done in the phases below when the owner asks.

All the usual rules still hold: colours only from the theme palette (`this.pal` / `P`), enemies via
`foe()` and checked with `playerGap` against `FOE_GAP` in all 9 themes, player colours visible on every
background, never the old console brand or real games' names or art, text size 8 at the smallest.
Check every change in a dark theme (Tokyo Night) and the light one (Latte).

## What's already good (keep it)

- One logical screen (640x360), one palette system, nine themes that all work.
- Clear player colours and the `foe()` guard against look-alike enemies.
- The hub, title screen and how-to GIFs read well; the art direction is consistent across games.

## Findings, worst first

1. **The font changes per computer.** `FONT` in `src/gfx.js` (and `--mono` in `site/style.css`) is a
   system monospace stack, so the game looks different on Windows, Mac, Linux, Steam Deck and Android,
   and text widths move.
2. **Mixed pixel looks.** Chunky `Gfx.sprite` pixels sit beside smooth, rotated or anti-aliased shapes
   (cars in `iron-yard.js` and `apex-gp.js` rotate freely), and `resize()` in `src/main.js` scales
   by any fraction, so pixel sizes are uneven on many window sizes.
3. **All enemies are one colour.** `foe()` returns one colour per call, so most games' enemies are
   one flat shade; types are hard to tell apart.
4. **The HUD uses player colours.** In `drawHud()` (`src/main.js`) LIVES is red (= player 2's colour)
   and `game.extra` is yellow (= player 4's colour). That reads as "this belongs to a player".
5. **Empty backgrounds** in some games: Jungle Strike, Shaft Rescue, the lower band of Vine Runners,
   Volt Maze, Rink Rally and Skyguard look bare next to the others.
6. **Small player sprites** in Hive Breaker, Drift Field and Jungle Strike: hard to follow on a TV or
   Steam Deck.
7. **Text under size 8** (breaks the lessons-learned rule):
   `src/games/fuel-river.js:224` size 6 "FUEL", `src/main.js:370` size 7 mode tag,
   `src/main.js:1207` size 6 join role, `src/games/four-walls.js:588` size 7.
   Hub cards cut titles at 12 characters (`src/main.js:461`), so "Apex Grand Prix" shows "Apex Grand P…".
8. **Glow** is `shadowBlur` (`src/gfx.js`): soft and blurry next to crisp pixels, only in dark
   themes, and costly on weak devices.
9. **Logo and icons** are plain text; the 32x32 icon (`src-tauri/icons/32x32.png`) can't be read at
   that size; the Steam capsule (`assets/steam/capsule.png`) uses tiny screenshots.
10. **Website**: `image-rendering: pixelated` is applied to screenshots that are already smooth
    (`site/style.css`, e.g. `.shot img`), which makes them jagged; hero GIFs are 480x270, below the
    game's own 640x360.

Already in `dev/PROGRESS.md`, not repeated here: the 4K DPR cap, the Maze Dash 1280x720 dark layer,
Steam Deck mode.

## Action plan

### Phase 1: quick wins
Status (2026-12-10, branch `graphics-phase-1`, merged to main 2027-01-02): the HUD and text-size items are built; the hub
puts a title that doesn't fit on two lines. The website item is still open: it overlaps the website work
on its own branch, and the 640x360 hero clips need a browser run of `tools/howto.mjs` to record.
The level label stays cyan only where `playerGap(cyan) >= FOE_GAP` (not Nord, Rose Pine, Everforest: `fg` there).
- HUD: neutral colours for LIVES and the extra field (`p.fg` / `p.cyan`, or small icons), never a
  player colour. Edit `drawHud()` and `drawVersusHud()`.
- Raise every text to size 8 or more (list in finding 7); give hub cards a short title or a two-line
  label instead of truncating; add a smoke-test check that fails on text under size 8.
- Website: keep `pixelated` only on true pixel art; serve the hero clips at 640x360 (mp4/webm
  where the page allows, GIF as fallback).

### Phase 2: one look everywhere
- Bundle one open-licence (OFL) pixel/monospace font with the game, the single-file build and the
  site; load it before the first frame.
- One pixel grid: draw the 640x360 picture to an offscreen canvas, then scale it up by whole numbers
  where the window allows (`imageSmoothingEnabled = false`), snapping positions to whole pixels.
  Replace free rotation of sprites with 8 or 16 pre-rotated frames (Iron Yard, Apex Grand Prix).
- Enemy shades: let `foe()` (or a helper beside it) give 2–3 shades made with `mix()` / `shade()`,
  each still checked against `FOE_GAP` in all 9 themes, so enemy types differ.
- Glow: cache it (draw once to an offscreen sprite) or swap it for a 1-pixel outline, and give light
  themes an equivalent.

### Phase 3: per game
- Fill the bare backgrounds (finding 5) with simple palette-only detail that never hides a player
  colour: Jungle Strike, Shaft Rescue, Vine Runners, Volt Maze, Rink Rally, Skyguard.
- Bigger player ships in Hive Breaker and Drift Field, clearer player in Jungle Strike.
- Small life touches (idle frames, hit flashes, dust) where a game feels static.
- Re-make media afterwards: `tools/capture.mjs`, `tools/howto.mjs`, `tools/banner.mjs`.

### Phase 4: brand art
- A pixel-art wordmark for the title screen, site and store.
- An icon drawn for small sizes (16, 32, 48) rather than scaled down.
- A new Steam capsule with the wordmark and one or two big, clear game scenes.

### Phase 5: optional
- A "Classic TV" option (scanlines, slight curve), off by default.
- A full pass on the Latte (light) theme, which got less checking.

### Suggested order
Phase 1 → font and pixel grid from Phase 2 → enemy shades and glow → Phase 3 → Phase 4 → Phase 5.
Update `dev/PROGRESS.md` as each phase lands, and log bug fixes in `dev/fixed-bugs.md`.
