# FAQ

- [About the game](#about-the-game)
- [Installing](#installing)
- [Controls and controllers](#controls-and-controllers)
- [Playing](#playing)
- [Sound, picture and speed](#sound-picture-and-speed)
- [Scores and settings](#scores-and-settings)
- [Problems](#problems)

For questions about one game, see that game's page in [the games](games/README.md).

---

## About the game

**What is 2600 Ways to Feel Nostalgic?**
20 arcade-style games, from shooters and racers to maze chases, falling bricks and air hockey, rebuilt
from scratch for **1 to 4 players**, with five difficulty levels. Every game has **co-op**, and 17
also have competitive modes.

**Are these the original games?**
No. Each is an original take on a classic arcade *genre*, with all-new art, sound and levels.

**Is it free?**
Yes. It's free software under the GPL-3.0 licence, with no ads, purchases or accounts.

**Does it need the internet?**
No. Once installed (or the HTML file downloaded) it runs offline. It never connects anywhere and
collects no data.

**Can I play online with friends?**
Not yet. All multiplayer is **local**, on one screen.

**Can we play against each other?**
Yes, in 17 games. With two or more players, picking one asks how to play: **Co-op**,
**Versus** (Iron Yard, Four Walls, Maze Dash, Rink Rally, Descent Wave, Drift Field, Brick Rain),
**Take turns** (Firefly Hedge, Fuel River, Skyguard, Fuse Catch, Floe Builder, Crossing Rush, Volt Maze,
Hive Breaker, Brick Rain) or **Split screen** (Apex Grand Prix, Night Drive). Brick Rain has both
versus and take turns. The game list shows each game's modes. See [Game modes](guide.md#game-modes).

**What's the difference between versus and take turns?**
In **versus** everyone plays at once, each with their own score and lives. In **take turns** each
player plays a full one-player game in turn, and the highest score wins.

**How do I change the mode?**
Pick the game again: the mode question comes up each time, with your last choice selected. Playing
alone is always co-op. Maze Dash has five versus games: the standard maze race, **Hunters**,
**Lights out**, **Blockers** and **Catch**.

**Is it suitable for children?**
Yes: no blood, bad language or scary content, just cartoon explosions. **Story** difficulty is slow
and forgiving, made for younger or new players.

---

## Installing

**Which file do I download?**
One download holds all 20 games (about 5 MB on most systems). See the table in the
[install guide](install.md). In short: Windows → `setup.exe`, Mac → `.dmg`, Ubuntu/Mint → `.deb`,
Fedora → `.rpm`, Arch → `.pacman`, other Linux → `.AppImage`, Android → `.apk`, any browser → `.html`.

**Windows says "Windows protected your PC".**
Click **More info → Run anyway**. The game isn't signed with a paid certificate.

**macOS says it can't verify the developer, or that the app is damaged.**
Go to **System Settings → Privacy & Security → Open Anyway**. If it says *damaged*, run
`xattr -dr com.apple.quarantine "/Applications/2600 Ways.app"` in Terminal. See the
[macOS section](install.md#macos).

**The Linux AppImage doesn't start.**
Make it executable (`chmod +x`) and install FUSE (`libfuse2t64` on Ubuntu 24.04+, `libfuse2` on older
Ubuntu, `fuse2` on Arch). Start it from a terminal to see any error.

**Android blocks the install.**
Allow your browser or file manager to *install unknown apps* when asked. If Play Protect warns you,
choose **More details → Install anyway**.

**Android says "App not installed" when I update.**
Uninstall the old version first, then install the new APK. This clears the best scores on that device.

**Is there an iPhone or iPad version?**
Not yet.

**Is it on Steam, Flathub or the Play Store?**
No store pages, but you can add it to your own Steam library: quit Steam, then choose **Add to Steam**
in the game's **Options**. See [Add to Steam](install.md#add-to-steam).

**"Add to Steam" says Steam is running, or the game isn't in my library afterwards.**
Steam must be fully closed, or it overwrites the list when it closes. Closing the window isn't enough:
choose **Steam → Exit** (on a Steam Deck in Desktop mode, right-click the Steam icon in the taskbar →
**Exit Steam**). Then choose **Add to Steam** again and start Steam.

**"Add to Steam" says Steam wasn't found.**
Install Steam and sign in at least once, then try again. With the Flatpak or Snap version of Steam,
use the [manual way](install.md#add-to-steam).

---

## Controls and controllers

**How do four people play on one computer?**
Each player uses a keyboard zone (WASD, arrows, IJKL, numpad) or a gamepad, in any mix. See the
[controls guide](controls.md).

**I'm playing alone; which keys do I use?**
Any of them: move with WASD, arrows, IJKL or the numpad, press Space, Z or F for **A**, and X or G for **B**.

**Some keys don't work when several people play on one keyboard.**
That's keyboard *ghosting*: many keyboards can't register lots of keys at once. Give someone a
gamepad, or use two keyboards: zones work on any connected keyboard.

**My controller isn't detected.**
Press a button on it while the game window is focused (in a browser, click the page first). Check
that it works in other games or your system's controller settings. Wired controllers are the most reliable.

**Does it use Steam Input?**
Yes, when started from Steam. Steam then handles every controller, and you can remap buttons in
Steam's controller settings for the game. See [Steam Input](controls.md#steam-input).

**When I start it from Steam, my controller joins twice.**
Please [report it](https://github.com/Farrooss/2600-ways/issues/new/choose)
with your controller and system. Meanwhile, turn off Steam Input for the game (Properties → Controller).

**The buttons on my controller are mixed up.**
The game uses button *positions*: the **bottom** face button is always A, the other three are B.
On a Steam Deck or with Steam Input, choose the **Gamepad** controller template.

**Can two people share the touchscreen?**
No. The touchscreen is one player. Others can join with Bluetooth or USB controllers.

**How do I get back to the game list?**
Pause (**Esc**, **Start** or the **top-right corner** on touch) and choose **Main menu**. On a
touchscreen you can also tap the **back button** (◀) in the **top-left corner** twice.

**How do I add or remove players without restarting?**
In the game list, press **B** (or choose **Players** in the **Options**) to return to the join screen.

**How do I quit?**
In the desktop and Android apps, press Esc (or **B** on a controller) to step back one screen at a
time: from the game list to *Who is playing?*, then to *Quit 2600 Ways?*, where **Enter** (or **A**) confirms.
You can also pick **Quit ✕** at the top right of the game list, or **Quit the game** in the pause menu.
On Android the back gesture works like Esc. In a browser, close the tab.

---

## Playing

**Which game should we start with?**
For a group, **Fuse Catch**, **Four Walls**, **Rink Rally** or **Night Drive**: easy, and everyone
plays at once. For something to master, try **Firefly Hedge**.

**We keep losing. Is it too hard?**
Set **Difficulty** to **Easy** or **Story** in the **Options**. They slow everything down, add lives
and turn on assists. More players also means more enemies, so a group may want one level lower.

**Can I play alone, or with computer players?**
Every game works with one player, with fewer enemies and lives that fit one player. In eighteen of
the twenty games you can also add computer players: on *Who is playing?* press **right** (or use the
**Computer** setting in the game list). They play as team-mates in co-op and as rivals in versus and
take turns, and get better at higher difficulty. See [Computer players](guide.md#computer-players).

**Why don't the computer players join Vine Runners?**
The two adventure games (Vine Runners and Shaft Rescue) are about exploring and rescues, so they have
no computer players. Any you've added sit those games out.

**What happens when I die?**
You come back after a moment, blinking and safe for two seconds, while the team has lives left.
Once the team runs out, players who die are out for the rest of the game. See
[Lives and respawning](guide.md#lives-and-respawning).

**Do the games end?**
Most go on with harder waves, levels or days until the team runs out of lives, so play for the best
score. **Vine Runners** has an ending: find all the treasure before the clock runs out.

**Why does player 1's colour sometimes look different?**
Player colours come from the theme: P1 is always that theme's blue, P2 red, P3 green, P4 yellow.

---

## Sound, picture and speed

**There's no sound.**
In the **Options**, check that **Volume** isn't at zero and **Sound effects** and **Music** are **on**,
and that your device isn't muted. Browsers only allow sound after the first key press or click, so
press a key on the title screen.

**How do I play fullscreen?**
Press **F11** in the desktop app, or choose **Fullscreen** in the **Options**.

**Games started playing by themselves.**
That's the screensaver: after 10 minutes without a press, the computer plays the games at half volume.
Press any button, touch the screen or move the mouse to return. A game you left waits on its pause
menu: choose **Resume**. Turn **Screensaver** off in the **Options** if you don't want it.

**Why are there bars at the edges of the screen?**
The game keeps its picture's shape so nothing is cut off. 16:9 and 16:10 screens, like the Steam Deck,
are filled edge to edge; other shapes get a dark border.

**The game is slow or stutters.**
Turn **Glow** off in the **Options**, especially on older laptops and Raspberry Pi. Closing other
browser tabs helps too.

**Is there a light mode?**
Yes: choose the **Latte** theme.

**Is it colour-blind friendly?**
Players are told apart mainly by colour. If two look alike, try another theme: each uses different shades.

---

## Scores and settings

**Where are my best scores?**
In the info panel next to each game in the game list: one best score per game per difficulty. Co-op
and take-turns games count; versus games don't.

**Where is my data saved?**
On your device, in the app's own storage (or the browser's, for the web version). Nothing leaves your
device, so scores don't move to another computer.

**How do I reset my scores?**
- **Desktop:** quit the game and delete its data folder, `io.github.farrooss.w2600`: on Windows in
  `%LOCALAPPDATA%`, on macOS in `~/Library/WebKit`, on Linux in `~/.local/share`.
- **Android:** Settings → Apps → 2600 Ways → Storage → **Clear storage**.
- **Browser:** clear the site data for the page.

---

## Problems

**The screen is black or the game doesn't start.**
- **Browser:** update it. Very old browsers can't run the game.
- **Linux:** start the app from a terminal to see the error. On very old distributions, use the
  AppImage or the browser version.
- **Everywhere:** try the browser version (`2600-ways.html`). If that works, tell us which download
  didn't.

**A game got stuck or behaved strangely.**
Pause and choose **Restart** (or **Main menu**). Then please [report it](https://github.com/Farrooss/2600-ways/issues/new/choose):
which game, difficulty, how many players, and what happened.

**Where do I report a bug or suggest an idea?**
On the [Issues page](https://github.com/Farrooss/2600-ways/issues/new/choose), which has short forms
for bugs and game feedback.

**Which version do I have?**
It's in the bottom-right corner of the title screen.

[← Back to the main page](../README.md) · [Install guide](install.md) · [How to play](guide.md) · [Controls](controls.md)
