# Install guide

2600 Ways runs on **Windows, macOS, Linux, Android** and in any modern **web browser**. Each download
holds **all 20 games** in one small file (about 5 MB on most systems): there's nothing else to install, no account to create, and no internet needed once
it's on your device.

All downloads are on the [**Releases page**](https://github.com/Farrooss/2600-ways/releases/latest).
Pick your system below.

| I have… | Download | Jump to |
|---|---|---|
| Windows 10 or 11 | `2600-ways-windows-x64-setup.exe` | [Windows](#windows) |
| A Mac (macOS 12 Monterey or newer, Apple silicon or Intel) | `2600-ways-macos-universal.dmg` | [macOS](#macos) |
| Ubuntu, Debian, Linux Mint, Pop!_OS, elementary, Zorin | `2600-ways-linux-x64.deb` | [Debian and Ubuntu family](#debian-ubuntu-linux-mint-pop_os) |
| Fedora, Nobara, openSUSE, RHEL-style | `2600-ways-linux-x64.rpm` | [Fedora and openSUSE family](#fedora-nobara-opensuse) |
| Arch, Manjaro, EndeavourOS, CachyOS, Omarchy | `2600-ways-linux-x64.pacman` | [Arch family](#arch-manjaro-endeavouros-omarchy) |
| Any other Linux, or no admin rights | `2600-ways-linux-x64.AppImage` | [AppImage](#any-linux-appimage) |
| Steam Deck | `2600-ways-linux-x64.AppImage` | [Steam Deck](#steam-deck) |
| …and I want it in my Steam library | any desktop version | [Add to Steam](#add-to-steam) |
| Raspberry Pi 4/5 or other 64-bit ARM Linux | `2600-ways-linux-arm64.deb` or `…-arm64.AppImage` | [ARM Linux](#raspberry-pi-and-other-arm-linux) |
| Android phone or tablet (Android 8 or newer) | `2600-ways-android.apk` | [Android](#android) |
| Anything with a browser (Chromebook, school PC…) | `2600-ways.html` | [Browser](#web-browser) |

> **Not sure if your PC is x64 or arm64?** Almost every Windows and Linux PC is **x64**. Choose
> **arm64** only for a Raspberry Pi, a Snapdragon laptop running Linux, or other ARM boards.

---

## Windows

**Installer (recommended)**

1. Download **`2600-ways-windows-x64-setup.exe`**.
2. Open it. If Windows shows **"Windows protected your PC"**, click **More info → Run anyway**.
   This appears because the game is not signed with a paid certificate. It's safe to continue.
3. Follow the installer. It adds a **2600 Ways** shortcut to the Start menu and the desktop.

The game uses **Microsoft Edge WebView2** to draw its screen. It's already part of Windows 11 and of
an up-to-date Windows 10. If your PC doesn't have it, the installer downloads it for you (this needs an
internet connection once).

**MSI package:** **`2600-ways-windows-x64.msi`** installs the same game, for people who manage PCs with
MSI files.

**Portable (no install)**

Download **`2600-ways-windows-x64-portable.exe`** and double-click it. It runs straight away and changes
nothing on your PC. Put it on a USB stick to take your game anywhere.
Your best scores are still saved on the PC you play on. The portable version needs WebView2 to be on the
PC already (see above); if it doesn't start, use the installer once, or get WebView2 from Microsoft's
website.

**Uninstall:** Settings → Apps → Installed apps → *2600 Ways* → Uninstall.

**Windows on ARM** (Snapdragon laptops): the x64 version runs fine through Windows' built-in emulation.

---

## macOS

1. Download **`2600-ways-macos-universal.dmg`**. It works on both Apple silicon (M1 and newer) and
   Intel Macs.
2. Open the DMG and drag **2600 Ways** into **Applications**.
3. The first time you open it, macOS says it **cannot verify the developer**, because the game is not
   notarised by Apple. To allow it:
   - Click **Done** (or **OK**) on the message.
   - Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** next to
     *"2600 Ways" was blocked*. Confirm with your password.
   - On macOS 14 and older you can also **right-click** (or Control-click) the app → **Open** → **Open**.
4. From then on it opens normally.

If macOS says the app **"is damaged and can't be opened"**, open **Terminal** and run:

```sh
xattr -dr com.apple.quarantine "/Applications/2600 Ways.app"
```

Then open it again.

**Uninstall:** drag *2600 Ways* from Applications to the Bin.

---

## Linux

Choose the package for your distribution. All of them add **2600 Ways** to your app menu, with an icon.
The packages are small (about 3 MB) because they use your system's own WebKitGTK web engine; your
package manager installs it, and the GStreamer sound plugins, if they're missing.

### Debian, Ubuntu, Linux Mint, Pop!_OS

Download **`2600-ways-linux-x64.deb`**. Double-click it to open it in your software centre, or run:

```sh
sudo apt install ./2600-ways-linux-x64.deb
```

Uninstall: `sudo apt remove 2600-ways`

### Fedora, Nobara, openSUSE

Download **`2600-ways-linux-x64.rpm`**, then:

```sh
sudo dnf install ./2600-ways-linux-x64.rpm      # Fedora, Nobara
sudo zypper install ./2600-ways-linux-x64.rpm   # openSUSE
```

Uninstall: `sudo dnf remove 2600-ways` (or `sudo zypper remove 2600-ways`).

### Arch, Manjaro, EndeavourOS, Omarchy

Download **`2600-ways-linux-x64.pacman`**, then:

```sh
sudo pacman -U ./2600-ways-linux-x64.pacman
```

Uninstall: `sudo pacman -R 2600-ways`

### Any Linux: AppImage

The AppImage is a single file that runs on almost any distribution, without installing anything.

1. Download **`2600-ways-linux-x64.AppImage`**.
2. Make it runnable: right-click → **Properties → Permissions → Allow executing file as program**, or run
   `chmod +x 2600-ways-linux-x64.AppImage`.
3. Double-click it.

If nothing happens, your system may be missing FUSE, which AppImages need:

```sh
sudo apt install libfuse2t64   # Ubuntu 24.04 and newer (on 22.04: libfuse2)
sudo dnf install fuse-libs     # Fedora
sudo pacman -S fuse2           # Arch
```

On **NixOS**, run it with `appimage-run 2600-ways-linux-x64.AppImage`.

There's also a plain **`.tar.gz`** that holds just the `2600-ways` program: unpack it anywhere and run
it. Unlike the AppImage, it needs WebKitGTK 4.1 and the GStreamer base and good plugins from your
distribution (for example `webkit2gtk-4.1 gst-plugins-base gst-plugins-good` on Arch, or
`libwebkit2gtk-4.1-0 gstreamer1.0-plugins-good` on Ubuntu).

### Steam Deck

1. Hold the power button and choose **Switch to Desktop**.
2. Open the browser and type **is.gd/2600ways**. The download of
   **2600-ways-linux-x64.AppImage** starts straight away and always gets the newest version. (No
   keyboard? Press **Steam + X** for the on-screen keyboard.) Or go to
   **github.com/Farrooss/2600-ways** and tap the AppImage link in the download table.
3. In Dolphin (the file manager), right-click the file → **Properties → Permissions →** tick
   **Is executable**. Tip: move it to a folder you'll keep, such as `~/Games`, first.
4. Double-click it to start the game, then add it to Steam. See [Add to Steam](#add-to-steam) below.
5. Go back to **Gaming Mode**. **2600 Ways to Feel Nostalgic** is in your library under
   **Non-Steam**, with its own artwork. It starts fullscreen.

The Deck's built-in controls are player 1, and up to three more controllers can join. Steam handles
all of them (see [Steam Input](controls.md#steam-input)).

### Raspberry Pi and other ARM Linux

Use the **arm64** files: `2600-ways-linux-arm64.deb` (Raspberry Pi OS and other Debian-based systems),
`2600-ways-linux-arm64.rpm` (Fedora and others) or `2600-ways-linux-arm64.AppImage`. You need a 64-bit
system and a Raspberry Pi 4 or 5. If it stutters, turn **Glow** off in the settings.

---

## Add to Steam

Playing through Steam lets **Steam handle every controller** (Steam Input), shows the Steam overlay,
works in Big Picture mode and on the Steam Deck, and puts the game in your library with proper
artwork. This works with the Windows, macOS and Linux versions.

**The easy way (built in)**

1. **Quit Steam completely**: in Steam, choose **Steam → Exit** (on the Steam Deck in Desktop mode,
   right-click the Steam icon in the taskbar → **Exit Steam**). Steam overwrites its game list when
   it closes, so it must be closed while the game is added.
2. Start **2600 Ways**, go to the game list, press **up** to reach **OPTIONS**, press **A**, choose
   **Add to Steam** and press **A**. A message confirms it.
3. Start Steam again. The game is in your library, under **Non-Steam** if you filter by type.

It's added to every Steam account on the computer. If you move the game file later (for example the
AppImage), choose **Add to Steam** again and the shortcut is updated: no duplicates.

You can also do it from a terminal: run the game with `--add-to-steam`, for example
`./2600-ways-linux-x64.AppImage --add-to-steam`.

**The manual way**

In Steam: **Games → Add a Non-Steam Game to My Library… → Browse…**, pick the game
(the AppImage, `2600 Ways.exe`, or `2600 Ways.app`), then **Add Selected Programs**.
This works too, just without the artwork.

**Good to know**

- In Steam, the game's **Properties** let you add launch options: `--windowed` always starts in a
  window, `--fullscreen` always starts fullscreen. By default it starts fullscreen on the Steam Deck
  and in Big Picture, and in a window otherwise.
- Using the **Flatpak** version of Steam? Keep the AppImage in your home folder so Flatpak Steam can
  reach it.
- **Add to Steam** isn't in the Android or browser versions.

---

## Android

1. On your phone or tablet, download **`2600-ways-android.apk`** from the Releases page.
2. Open the downloaded file. Android asks for permission to **install unknown apps** from your
   browser or file manager: allow it. You can switch it off again afterwards.
3. If **Google Play Protect** warns about an unknown app, tap **More details → Install anyway**.
   The game is safe; it just doesn't come from the Play Store.
4. Open **2600 Ways** from your home screen. It always plays in landscape.

**Touch controls:** drag on the left half of the screen to move. Tap the lower right for **A**,
the upper right for **B**, the top-right corner to pause, and the top-left corner (◀) to go back. Menus
can be tapped. One person plays on the touchscreen.
More players can join with Bluetooth or USB controllers. See the [controls guide](controls.md#touch).

**Updating:** install the new APK over the old one. If Android says *"App not installed"* or
*"conflicts with an existing package"*, uninstall the old version first. Note that this also clears
your best scores on that device.

---

## Web browser

Works in up-to-date **Chrome, Edge, Firefox, Safari, Opera and Brave**, including Chromebooks.

1. Download **`2600-ways.html`**. It's one file with the whole game inside.
2. Double-click it. It opens in your browser and plays offline.

You can copy that one file to any computer, USB stick or shared drive. Each browser remembers its
own best scores and settings.

There's also **`2600-ways-web.zip`**, the same game split into separate files, for putting it on a
website of your own.

---

## Checking your download (optional)

Every release includes **`SHA256SUMS.txt`**, listing a fingerprint for each file. To check one:

```sh
sha256sum 2600-ways-linux-x64.AppImage              # Linux
shasum -a 256 2600-ways-macos-universal.dmg         # macOS
Get-FileHash .\2600-ways-windows-x64-setup.exe      # Windows PowerShell
```

The result should match the line for that file in `SHA256SUMS.txt`.

---

## Updating

The game doesn't update itself and never goes online. To update, download the new version from the
Releases page and install it the same way. Your best scores and settings are kept, except on Android
when you have to uninstall first (see above).

Something not working? See the [FAQ](faq.md), or [report a problem](https://github.com/Farrooss/2600-ways/issues/new/choose).

[← Back to the main page](../README.md)
