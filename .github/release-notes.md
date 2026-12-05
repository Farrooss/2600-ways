## 2600 Ways to Feel Nostalgic — v{{VERSION}}

Twenty arcade games for 1 to 4 players: co-op in all of them, head-to-head in 13, and now with
**computer players** in 16. Pick the file for your system below. Not sure which one? See the
[install guide](https://github.com/{{REPO}}/blob/main/docs/install.md).

### What's new for players

**Computer players.** No one around to play with? Add computer players and play with them or against
them.

- On *Who is playing?*, press **right** to add a computer player and **left** to take one away (on a
  touchscreen, tap an empty card). The game list has a **Computer** setting that does the same. Up to
  four players in all, people and computers together.
- They play in every mode: as **team-mates** in co-op, as **rivals** in versus (one person against one
  computer is a real match), and in **take turns**, where a computer's turn starts by itself so you
  can watch it.
- They follow the **difficulty**: slow and clumsy on Story, about as good as a fair player on Normal,
  quick and sharp on Arcade (but they still slip up now and then).
- 16 games have them. The four adventure games (Vine Runners, Keep of Keys, Keep of Keys II and Shaft
  Rescue) are for people only; computers you added sit those out, and the game list tells you so.
- Read more in the [guide](https://github.com/{{REPO}}/blob/main/docs/guide.md#computer-players).

**Three new kinds of maze race.** Maze Dash's versus mode now has four choices: the plain **Maze
race**, **Lights out** (the maze is dark and flashes into view every few seconds), **Blockers** (drop
a wall behind you to block the rival on your tail) and **Catch** (corner the runaway sparks before the
exit opens).

**Your scores carry over.** Best scores are kept. Computer players' turns never set a best score.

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
- **Teach a game to play itself.** A game gets computer players by adding one function, `bot(g, p, m)`,
  that returns the buttons it wants; `src/bots.js` makes it react like a person and sets its skill
  from the difficulty. See "Computer players" in dev/BUILDING.md.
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
