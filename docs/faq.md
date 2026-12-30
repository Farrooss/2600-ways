# FAQ

- [About the game](#about-the-game)
- [Installing](#installing)
- [Controls and controllers](#controls-and-controllers)
- [Playing](#playing)
- [Sound, picture and speed](#sound-picture-and-speed)
- [Scores and settings](#scores-and-settings)
- [Problems](#problems)

Questions about one game are answered on that game's page: see [the games](games/README.md).

---

## About the game

**What is 2600 Ways to Feel Nostalgic?**
A collection of 25 arcade-style games, from shooters and racers to maze chases, falling bricks and air hockey. All of
them are rebuilt from scratch for **1 to 4 players**, with five difficulty levels. Every game can be
played in **co-op**, and 23 of them also **competitively**: 15 in **versus** (everyone at once),
15 by **taking turns** (nine games offer both) and the two driving games in
**split screen** (a view for each player).

**Is it free?**
Yes. It's free software under the GPL-3.0 licence. There are no ads, no purchases and no accounts.

**Does it need the internet?**
No. Once it's installed (or the HTML file is downloaded) it runs completely offline. It never connects
anywhere and collects no data.

**Can I play online with friends?**
Not at the moment. All multiplayer is **local**: everyone plays on the same screen.

**Can we play against each other?**
Yes, in 23 games. With two or more players, picking one of them asks how you want to play: **Co-op**,
**Versus** (Iron Yard, Four Walls, Maze Dash, Rink Rally, Descent Wave, Drift Field, Brick Rain, Squid Dive, Pothole Party, Leaf Leapers, Lawn Loop, Jelly Jumble, Lantern Bay, Bubble Patrol, Sundown Slide, High Five Garden) or **Take turns**
(Firefly Hedge, Fuse Catch, Floe Builder, Crossing Rush, Volt Maze, Hive Breaker, Brick Rain, Squid Dive, Pothole Party, Leaf Leapers, Lawn Loop, Jelly Jumble, Lantern Bay, Bubble Patrol, Sundown Slide, High Five Garden) or **Split screen**
(Apex Grand Prix, Night Drive). See
[Game modes](guide.md#game-modes). The game list shows each game's modes.

**What's the difference between versus and take turns?**
In **versus** everyone plays at the same time, each with their own score and lives. In **take turns**
each player plays a full one-player game, one after another, and the highest score wins. Take turns is
used where sharing the screen wouldn't be fair.

**How do I change the mode?**
Pick the game again from the list: the mode question comes up each time (your last choice is
pre-selected). Playing alone is always co-op. Maze Dash has five kinds of versus game to choose from:
the standard maze race, **Hunters**, **Lights out**, **Blockers** and **Catch**.

**Can I play alone?**
Of course. Every game works with one player. With one player, enemy counts are lower and the lives
fit a single player.

**Is it suitable for children?**
There's no blood, no bad language and nothing scary, just cartoon explosions. **Story** difficulty
is slow and forgiving, made for younger or new players.

**Are these the original games?**
No. Every game is an original take on a classic arcade *genre*. All the art, sound and levels are new.

---

## Installing

**Do I download each game separately?**
No. One download holds all 25 games, about 5 MB on most systems. Install it once and every game is
in the game list.

**Which file do I download?**
See the table at the top of the [install guide](install.md). Short version: Windows → `setup.exe`,
Mac → `.dmg`, Ubuntu/Mint → `.deb`, Fedora → `.rpm`, Arch → `.pacman`, anything else on Linux →
`.AppImage`, Android → `.apk`, any browser → `.html`.

**Windows says "Windows protected your PC".**
Click **More info → Run anyway**. The game isn't signed with a paid certificate, so Windows doesn't
recognise the publisher yet.

**macOS says it can't verify the developer, or that the app is damaged.**
See the [macOS section](install.md#macos) of the install guide. In short: **System Settings → Privacy &
Security → Open Anyway**. If the app is reported as *damaged*, run
`xattr -dr com.apple.quarantine "/Applications/2600 Ways.app"` in Terminal.

**The Linux AppImage doesn't start.**
Make sure it's executable (`chmod +x`), and install FUSE (`libfuse2t64` on Ubuntu 24.04+, `libfuse2` on
older Ubuntu, `fuse2` on Arch). Start it from a terminal to see any error message.

**Android blocks the install.**
Allow your browser or file manager to *install unknown apps* when asked. If Play Protect warns you,
choose **More details → Install anyway**.

**Android says "App not installed" when I update.**
Uninstall the old version first, then install the new APK. This clears the best scores on that device.

**Is there an iPhone or iPad version?**
Not at the moment.

**Is it on Steam, Flathub or the Play Store?**
Not as a store page, but you can put it in your own Steam library in one step: choose **Add to Steam**
in the game's **Options** (quit Steam first). See [Add to Steam](install.md#add-to-steam).

**"Add to Steam" says Steam is running.**
Steam must be fully closed: **Steam → Exit** (on a Steam Deck in Desktop mode, right-click the Steam
icon in the taskbar → **Exit Steam**). Closing the window isn't enough. Then choose **Add to Steam** again.

**"Add to Steam" says Steam wasn't found.**
Install Steam and sign in at least once, then try again. With the Flatpak or Snap version of Steam,
use the [manual way](install.md#add-to-steam).

**I added it to Steam, but it isn't in my library.**
Steam was probably still running and overwrote the list when it closed. Quit Steam, choose
**Add to Steam** again, then start Steam.

---

## Controls and controllers

**How do four people play on one computer?**
Each player uses a different keyboard zone (WASD, arrows, IJKL, numpad) or a gamepad. Mix and match as
you like. See the [controls guide](controls.md).

**My controller isn't detected.**
Press a button on it while the game window is focused. In a browser, click the page first. Make sure it
works in other games or in your system's controller settings. Wired controllers are the most reliable.

**Does it use Steam Input?**
Yes, when you start it from Steam. Steam then handles every controller, and you can remap buttons in
Steam's controller settings for the game. See [Steam Input](controls.md#steam-input).

**When I start it from Steam, my controller joins twice.**
That shouldn't happen: the game uses only Steam's controllers when they're present. If it does,
please [report it](https://github.com/Farrooss/2600-ways/issues/new/choose), naming your
controller and system. As a workaround, turn off Steam Input for the game (Properties → Controller).

**The buttons on my controller are mixed up.**
The game uses button *positions*: the **bottom** face button is always A, and the other three are B.
On a Steam Deck or with Steam Input, choose the **Gamepad** controller template.

**Some keys don't work when several people play on one keyboard.**
That's keyboard *ghosting*: many keyboards can't register lots of keys pressed at the same time. Give
someone a gamepad, or spread players across two keyboards: zones work on any connected keyboard.

**I'm playing alone; which keys do I use?**
Any of them. A solo keyboard player can move with WASD, arrows, IJKL or the numpad, use Space, Z or F
for **A**, and X or G for **B**.

**How do I quit?**
In the desktop and Android apps, Esc steps back one screen at a time: from the game list to *Who is
playing?*, then it asks *Quit 2600 Ways?*: press **Enter**. On a controller, **B** does the same, and **A** confirms. (Or pick **Quit ✕** at the top right
of the game list, or **Quit the game** in the pause menu.) In a browser, close the tab. In the Android app the back gesture works like Esc.

**How do I get back to the game list?**
Pause (**Esc**, **Start** or the **top-right corner** on touch) and choose **Main menu**. On a
touchscreen you can also tap the **back button** (◀) in the **top-left corner**, then tap it again.

**How do I add or remove players without restarting?**
In the game list, press **B** (or choose **Players** in the **Options**) to go back to the join screen.

**Can two people share the touchscreen?**
No. The touchscreen is one player. Others can join with Bluetooth or USB controllers.

---

## Playing

**Which game should we start with?**
Good first games for a group: **Fuse Catch**, **Four Walls**, **Rink Rally** and **Night Drive**. They
are easy to understand and everyone is busy at once. For something to master, try **Firefly Hedge**.

**We keep losing. Is it too hard?**
Try **Easy** or **Story** for **Difficulty** in the **Options**. They slow everything down, add lives and turn on
assists. With more players there are also more enemies, so a group may prefer one level lower.

**Can I play alone against the computer, or with it?**
Yes, in all 25 games of the main list. On *Who is playing?* press **right** to add a computer player (or
use the **Computer** setting in the game list). Computers play as your team-mates in co-op and as rivals
in versus and take turns, and they get better as you raise the difficulty. See
[Computer players](guide.md#computer-players).

**Why don't the computer players join Vine Runners?**
The two adventure games (Vine Runners and Shaft Rescue, both in the archive) are about exploring and rescues, so they have
no computer players. Any you have added sit those games out.

**What happens when I die?**
You come back after a moment, blinking and safe for two seconds, as long as the team has lives left.
When the team runs out, players who die are out for the rest of the game. See
[Lives and respawning](guide.md#lives-and-respawning).

**Do the games end?**
Most games go on with harder waves, levels or days until the team runs out of lives, so play for the
best score. **Night Drive** has an ending: get through all five days.

**Why does player 1's colour sometimes look different?**
Player colours come from the theme: P1 is always that theme's blue, P2 red, P3 green, P4 yellow.

---

## Sound, picture and speed

**There's no sound.**
Check in the **Options** that **Volume** isn't at zero, that **Sound effects** and **Music** are **on**, and that your device isn't muted. Browsers only
allow sound after the first key press or click, so press a key on the title screen.

**How do I play fullscreen?**
Press **F11** in the desktop app, or choose **Fullscreen** in the **Options**.

**Games started playing by themselves.**
That's the screensaver: after 10 minutes without a press, the computer plays the games at half volume.
Press any button, touch the screen or move the mouse to come back to where you were. A game you
left, paused or still running, waits for you on its pause menu: choose **Resume** to carry on. Turn **Screensaver** off in the
**Options** if you don't want it.

**Why are there bars at the edges of the screen?**
The game keeps its picture's shape so nothing is cut off. Widescreen (16:9) and 16:10 screens, like the
Steam Deck, are filled edge to edge; on screens with another shape, the rest is filled with a dark border.

**The game is slow or stutters.**
Turn **Glow** off in the **Options**. That helps a lot on older laptops and on Raspberry Pi. Closing
other browser tabs helps too.

**Is there a light mode?**
Yes: choose **Snow**, **Paper Comic** or **Desert Day**.

**Is it colour-blind friendly?**
Players are told apart mainly by colour. Each theme uses different shades, so if two players look
alike, try another theme until the four player colours are easy for you to tell apart.

---

## Scores and settings

**Where are my best scores?**
In the info panel next to each game in the game list. There's one best score per game per difficulty. Co-op games and take-turns games count; versus games
don't.

**Where is my data saved?**
On your device, in the app's own storage (or the browser's, for the web version). Nothing leaves your
device.

**How do I reset my scores?**
- **Desktop:** quit the game and delete its data folder, `io.github.farrooss.w2600`: on Windows in
  `%LOCALAPPDATA%`, on macOS in `~/Library/WebKit`, on Linux in `~/.local/share`.
- **Android:** Settings → Apps → 2600 Ways → Storage → **Clear storage**.
- **Browser:** clear the site data for the page.

**Do my scores move to another computer?**
No, scores stay on the device where they were set.

---

## Problems

**The screen is black or the game doesn't start.**
- **Browser:** make sure it's up to date. Very old browsers can't run the game.
- **Linux:** start the app from a terminal to see the error. On very old distributions, use the
  AppImage or the browser version.
- **Everywhere:** try the browser version (`2600-ways.html`). If that works, tell us which download
  didn't.

**A game got stuck or behaved strangely.**
Pause and choose **Restart** (or **Main menu**). Then please [report it](https://github.com/Farrooss/2600-ways/issues/new/choose):
which game, which difficulty, how many players, and what happened.

**Where do I report a bug or suggest an idea?**
On the [Issues page](https://github.com/Farrooss/2600-ways/issues/new/choose). There are short forms for
bugs and for game feedback.

**Which version do I have?**
It's shown in the bottom-right corner of the title screen.

[← Back to the main page](../README.md) · [Install guide](install.md) · [How to play](guide.md) · [Controls](controls.md)
