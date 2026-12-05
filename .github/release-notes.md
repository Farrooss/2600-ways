## 2600 Ways to Feel Nostalgic — v{{VERSION}}

Twenty arcade games for 1 to 4 players: co-op in all of them, head-to-head in 15 (with split screen
in the two driving games), and **computer players** in 16. Pick the file for your system below. Not sure which one? See the
[install guide](https://github.com/{{REPO}}/blob/main/docs/install.md).

### What's new in v0.4.1

**Music in every game.** Each of the 20 games now has its own original tune in the mood of its genre:
a jungle groove, slow mysterious tunes for the castle quests, a march for the tanks, a night-time synth
drive, disco for the paddle and puck games and more. It plays a little quieter than the menu music so
the sound effects stay clear. **Maze Dash** gets a fast cops-and-robbers chase tune. **Sound → no music**
in the settings row turns it off.

**Easier on the Steam Deck.** The install guide's Steam Deck steps now say exactly where to download from
and how to open the on-screen keyboard.

### Also new since v0.3.0 (v0.4.0)

**Split screen for the driving games.** Apex Grand Prix and Night Drive have a new **Split screen**
mode for 2 to 4 players: the screen splits into a view for each player (top and bottom for two, a corner
each for three or four), and everyone races in the **same race**, seeing the same cars from their own
car. Apex: first to the flag wins, each with their own clock. Night Drive: three days on one road; miss
the day's quota and you're out. Computer players get a view too.

**See a game before you play it.** The game list now plays the selected game by itself in the
details panel, so you can see what it's like before you pick it.

**Menu music.** The title, join screen and game list have their own (original) chiptune tunes. The
**Sound** setting now cycles *on*, *no music* and *off*.

**Quitting and Esc make sense now.** Esc no longer starts the selected game. In the desktop app, press
**Esc** in the game list and then **Enter** to quit (or use **Quit ✕** at the top right of the game
list, or **Quit the game** in the pause menu). Esc pauses a game and Esc again resumes; in menus it goes
back a screen.

**Controls at a glance.** A new **Controls ?** item in the settings row (or **H**) shows every player's
keys plus the gamepad and touch basics.

**Easier on phones and tablets.** Menus are now simply tapped: tap to start, tap a card to join or add a
computer, tap **PLAY**, tap a game and tap it again (or its preview) to play. The on-screen stick and
buttons appear only in a game.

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
