# Install guide

2600 Ways runs on **Windows, macOS, Linux, Android** and in any modern **web browser**. One small
download (about 5 MB on most systems) holds **all 20 games**. No account, and no internet needed once
it's installed.

Get every file from the [**Releases page**](https://github.com/Farrooss/2600-ways/releases/latest).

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

> **x64 or arm64?** Almost every Windows and Linux PC is **x64**. Choose **arm64** only for a
> Raspberry Pi, a Snapdragon laptop running Linux, or other ARM boards.

---

## Windows

**Installer (recommended)**

1. Download **`2600-ways-windows-x64-setup.exe`**.
2. Open it. If Windows shows **"Windows protected your PC"**, click **More info → Run anyway**.
   The game isn't signed with a paid certificate. It's safe.
3. Follow the installer. It adds a **2600 Ways** shortcut to the Start menu and the desktop.

The game needs **Microsoft Edge WebView2**, which Windows 11 and an up-to-date Windows 10 already
have. If it's missing, the installer downloads it (internet needed once).

**MSI package:** **`2600-ways-windows-x64.msi`** installs the same game, for PCs managed with MSI files.

**Portable (no install)**

Download **`2600-ways-windows-x64-portable.exe`** and double-click it. It changes nothing on your PC,
so you can carry it on a USB stick. Best scores are saved on the PC you play on. It needs WebView2
already on the PC: if it doesn't start, run the installer once, or get WebView2 from Microsoft's website.

**Uninstall:** Settings → Apps → Installed apps → *2600 Ways* → Uninstall.

**Windows on ARM** (Snapdragon laptops): the x64 version runs through Windows' built-in emulation.

---

## macOS

1. Download **`2600-ways-macos-universal.dmg`**. It works on Apple silicon (M1 and newer) and Intel Macs.
2. Open the DMG and drag **2600 Ways** into **Applications**.
3. The first time, macOS says it **cannot verify the developer**, because the game isn't notarised
   by Apple. To allow it:
   - Click **Done** (or **OK**).
   - In **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to
     *"2600 Ways" was blocked*. Enter your password.
   - On macOS 14 and older you can instead **right-click** (or Control-click) the app → **Open** → **Open**.
4. After that it opens normally.

If macOS says the app **"is damaged and can't be opened"**, run this in **Terminal**, then open it again:

```sh
xattr -dr com.apple.quarantine "/Applications/2600 Ways.app"
```

**Uninstall:** drag *2600 Ways* from Applications to the Bin.

---

## Linux

Every package adds **2600 Ways** to your app menu. They're small (about 3 MB) because they use your
system's WebKitGTK; your package manager installs it, and the GStreamer sound plugins, if missing.

### Debian, Ubuntu, Linux Mint, Pop!_OS

Download **`2600-ways-linux-x64.deb`** and double-click it to open your software centre, or run:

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

One file that runs on almost any distribution, with nothing to install.

1. Download **`2600-ways-linux-x64.AppImage`**.
2. Make it executable: right-click → **Properties → Permissions → Allow executing file as program**,
   or run `chmod +x 2600-ways-linux-x64.AppImage`.
3. Double-click it.

If nothing happens, install FUSE:

```sh
sudo apt install libfuse2t64   # Ubuntu 24.04 and newer (on 22.04: libfuse2)
sudo dnf install fuse-libs     # Fedora
sudo pacman -S fuse2           # Arch
```

On **NixOS**, run `appimage-run 2600-ways-linux-x64.AppImage`.

A plain **`.tar.gz`** holds just the `2600-ways` program: unpack it anywhere and run it. It needs
WebKitGTK 4.1 and the GStreamer base and good plugins (for example
`webkit2gtk-4.1 gst-plugins-base gst-plugins-good` on Arch, or
`libwebkit2gtk-4.1-0 gstreamer1.0-plugins-good` on Ubuntu).

### Steam Deck

1. Hold the power button and choose **Switch to Desktop**.
2. In the browser, type **is.gd/2600ways**. This downloads the newest
   **2600-ways-linux-x64.AppImage**. (Press **Steam + X** for the on-screen keyboard.) Or go to
   **github.com/Farrooss/2600-ways** and tap the AppImage link in the download table.
3. In Dolphin (the file manager), move the file to a folder you'll keep, such as `~/Games`. Then
   right-click it → **Properties → Permissions →** tick **Is executable**.
4. Double-click it to start the game, then [add it to Steam](#add-to-steam).
5. Go back to **Gaming Mode**. **2600 Ways to Feel Nostalgic** is in your library under
   **Non-Steam**, with its own artwork. It starts fullscreen.

The Deck's controls are player 1; up to three more controllers can join. Steam handles them all
(see [Steam Input](controls.md#steam-input)).

### Raspberry Pi and other ARM Linux

Use the **arm64** files: `2600-ways-linux-arm64.deb` (Raspberry Pi OS and other Debian-based systems),
`2600-ways-linux-arm64.rpm` (Fedora and others) or `2600-ways-linux-arm64.AppImage`. You need a 64-bit
system and a Raspberry Pi 4 or 5. If it stutters, turn **Glow** off in the settings.

---

## Add to Steam

Through Steam, **Steam Input handles every controller**, and the game gets the Steam overlay, Big
Picture and artwork in your library. Works with the Windows, macOS and Linux versions.

**The easy way (built in)**

1. **Quit Steam completely**: **Steam → Exit** (on a Steam Deck in Desktop mode, right-click the Steam
   icon in the taskbar → **Exit Steam**). Steam overwrites its game list when it closes.
2. Start **2600 Ways**. In the game list, press **up** to reach **OPTIONS**, press **A**, choose
   **Add to Steam** and press **A**. A message confirms it.
3. Start Steam. The game is in your library, under **Non-Steam** if you filter by type.

It's added for every Steam account on the computer. If you move the game file later (for example the
AppImage), choose **Add to Steam** again to update the shortcut, with no duplicates.

From a terminal, run the game with `--add-to-steam`, for example
`./2600-ways-linux-x64.AppImage --add-to-steam`.

**The manual way**

In Steam: **Games → Add a Non-Steam Game to My Library… → Browse…**, pick the game
(the AppImage, `2600 Ways.exe`, or `2600 Ways.app`), then **Add Selected Programs**.
This way has no artwork.

**Good to know**

- Launch options (the game's **Properties** in Steam): `--windowed` always starts in a window,
  `--fullscreen` always starts fullscreen. By default it starts fullscreen on the Steam Deck and in
  Big Picture, and in a window otherwise.
- With the **Flatpak** version of Steam, keep the AppImage in your home folder so Steam can reach it.
- **Add to Steam** isn't in the Android or browser versions.

---

## Android

1. On your phone or tablet, download **`2600-ways-android.apk`** from the Releases page.
2. Open it. When Android asks to let your browser or file manager **install unknown apps**, allow it.
   You can switch it off afterwards.
3. If **Google Play Protect** warns about an unknown app, tap **More details → Install anyway**.
4. Open **2600 Ways** from your home screen. It always plays in landscape.

**Touch controls:** the touchscreen is one player; others can join with Bluetooth or USB
controllers. See the [controls guide](controls.md#touch).

**Updating:** install the new APK over the old one. If Android says *"App not installed"* or
*"conflicts with an existing package"*, uninstall the old version first. This clears your best
scores on that device.

---

## Web browser

Works in up-to-date **Chrome, Edge, Firefox, Safari, Opera and Brave**, Chromebooks included.

1. Download **`2600-ways.html`**, one file with the whole game.
2. Double-click it. It opens in your browser and plays offline.

Copy it to any computer, USB stick or shared drive. Each browser keeps its own best scores and settings.

**`2600-ways-web.zip`** is the same game as separate files, for putting on your own website.

---

## Checking your download (optional)

Each release has **`SHA256SUMS.txt`**, with a fingerprint for every file. To check one, run:

```sh
sha256sum 2600-ways-linux-x64.AppImage              # Linux
shasum -a 256 2600-ways-macos-universal.dmg         # macOS
Get-FileHash .\2600-ways-windows-x64-setup.exe      # Windows PowerShell
```

The result should match that file's line in `SHA256SUMS.txt`.

---

## Updating

The game never updates itself or goes online. Download the new version from the Releases page and
install it the same way. Best scores and settings are kept, except on Android when you have to
uninstall first.

Something not working? See the [FAQ](faq.md), or [report a problem](https://github.com/Farrooss/2600-ways/issues/new/choose).

[← Back to the main page](../README.md)
