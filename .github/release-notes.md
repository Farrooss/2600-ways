## 2600 Ways to Feel Nostalgic — v{{VERSION}}

Twenty arcade games for 1 to 4 players: **co-op in all of them, and now head-to-head in 13**.
Pick the file for your system below. Not sure which one? See the
[install guide](https://github.com/{{REPO}}/blob/main/docs/install.md).

### What's new for players

**Play against each other.** With two or more players, games that were made for rivalry now ask how
you want to play. Your choice is remembered for each game.

- **Versus**, everyone at once:
  - **Iron Yard:** a two-minute tank duel; most hits wins, and 10 hits ends it early.
  - **Four Walls:** every wall has 5 shields and more balls join over time; last wall standing wins.
  - **Maze Dash:** five maze races; 3, 2 and 1 points for the first three out.
  - **Rink Rally:** left team against right team, first to 7 goals. With three players the machine
    joins the short side.
  - **Descent Wave** and **Drift Field:** score battles with your own lives. In Drift Field your shots
    hit rivals too.
- **Take turns**, one full game each, highest score wins: Fuel River, Skyguard, Fuse Catch, Floe
  Builder, Crossing Rush, Volt Maze, Hive Breaker.
- The other seven games stay pure co-op.

**Learn any game in a minute.** Every game's page now has *How to play, step by step*, with a short
animation for each step, and a section on its modes. Start at the
[game list](https://github.com/{{REPO}}/blob/main/docs/games/README.md) or the
[guide's game modes](https://github.com/{{REPO}}/blob/main/docs/guide.md#game-modes).

**Better on phones and tablets.** There's a **back button** (◀) in the top-left corner during a game:
tap it once for the pause menu, twice to go back to the game list. Every menu can now be tapped. Tap a
game once to select it and again to play.

**Fixed:** in Keep of Keys II the magpie could grab an item straight back the moment you tagged it.

**Your scores carry over.** Best scores are kept. Co-op games and take-turns games set new bests;
versus games don't, since there the score is about beating each other.

**Updating on Android:** if Android says *App not installed*, uninstall the old version first. (Sorry:
this clears your best scores on the phone. It will stop being needed once the app is signed with a
fixed key.)

### Downloads

| System | Download |
|---|---|
| **Windows 10/11** | `2600-ways-windows-x64-setup.exe` (installer) or `2600-ways-windows-x64-portable.exe` (no install) |
| **macOS 12+** (Apple silicon and Intel) | `2600-ways-macos-universal.dmg` |
| **Ubuntu, Debian, Mint, Pop!_OS** | `2600-ways-linux-x64.deb` (`arm64` for Raspberry Pi and other ARM boards) |
| **Fedora, openSUSE, Nobara** | `2600-ways-linux-x64.rpm` |
| **Arch, Manjaro, EndeavourOS, Omarchy** | `2600-ways-linux-x64.pacman` |
| **Any Linux, Steam Deck** | `2600-ways-linux-x64.AppImage` |
| **Android 8+** | `2600-ways-android.apk` |
| **Any browser** | `2600-ways.html` (one file, works offline) |

**Steam:** on Windows, macOS or Linux (Steam Deck too), choose **Add to Steam** in the game's settings row
(with Steam closed) and the game shows up in your library with artwork. Steam Input then handles every controller.

### For tinkerers

- **It's all readable.** Plain JavaScript and Canvas, no engine, no runtime dependencies, GPL-3.0.
  Each game is one file in `src/games/`. A game becomes competitive by adding `versus: '<rules>'`
  (and optionally overriding `standings()` and `vsLabel()`) or just `turns: true`; see "Game modes" in
  [dev/BUILDING.md](https://github.com/{{REPO}}/blob/main/dev/BUILDING.md).
- **The browser build is one file.** Save `2600-ways.html`, open it in a text editor, and change
  speeds, colours or rules. `2600-ways-web.zip` is the same game as a tiny static site
  (`index.html` + `game.js`, works offline) to put on any web host.
- **Scriptable.** `window.__w2600` exposes test hooks (start a game with chosen players and mode, drive
  players with bots, step frames by hand). The repo's Playwright tests and the tools that record the
  how-to animations use them.
- **Steam from the command line:** `2600-ways --add-to-steam` (with Steam closed) writes the shortcut
  and artwork for every Steam account on the machine.
- **Build it yourself:** `npm ci && npm run build` makes `dist/`; `npm run serve` runs straight from
  the source. The Build workflow makes every package here; fork it and run it to get your own.
- Bugs and game ideas: use the issue forms in the repository.

Every file is listed in `SHA256SUMS.txt` if you want to check your download.
