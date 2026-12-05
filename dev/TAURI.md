# Desktop app (Tauri)

The desktop app is a [Tauri 2](https://tauri.app) shell around the same web build. It replaced
Electron after v0.5.0 (prototype on branch `size-check`, merged 2026-12-06) because the downloads
became far smaller.

- `src-tauri/src/main.rs` opens the window and gives the page the `window.w2600Desktop` bridge
  (info, addToSteam, toggleFullscreen, quit; F11 fullscreen; `--add-to-steam`, `--fullscreen`,
  `--windowed`).
- `src-tauri/src/steam.rs` is Add to Steam (writes Steam's `shortcuts.vdf` and copies the artwork).
  The artwork comes from the `steam/` resource folder, or from a copy built into the program for
  packages without one (portable .exe, .tar.gz). Tests: `cargo test --manifest-path src-tauri/Cargo.toml`
  (run `npm run build` first, Tauri needs `dist/`).
- Run: `npm run desktop`. Needs Rust; on Linux also `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev`
  (Debian/Ubuntu) or `webkit2gtk-4.1` (Arch).

## Web engines

Tauri uses the system web view instead of shipping a browser:

- **Windows:** Microsoft Edge WebView2 (part of Windows 11 and up-to-date Windows 10). The NSIS
  installer downloads it if it's missing (`webviewInstallMode: downloadBootstrapper`); the portable
  .exe needs it already installed.
- **macOS:** WebKit (WKWebView).
- **Linux:** WebKitGTK 4.1. Sound goes through GStreamer, so the deb/rpm/pacman packages depend on the
  GStreamer base and good plugins.

Rendering and gamepad support follow those engines, so the games need playtests on each.

## Linux packages

- **AppImage** bundles WebKitGTK and GStreamer (`bundleMediaFramework: true`; without it the bundled
  GStreamer 1.20 from Ubuntu 22.04 looks for plugins in Ubuntu's folder, finds no audio sink on Arch or
  SteamOS, and the games are silent). Built on ubuntu-22.04 so it runs on older systems too.
- **deb, rpm, pacman, tar.gz** use the system's WebKitGTK. Tauri has no pacman target, so CI repacks
  the .deb's files with `makepkg` in an `archlinux` container (x64 only). The .tar.gz holds just the
  binary.
- **arm64** builds run on GitHub's `ubuntu-22.04-arm` runner (free for public repos).

## Package sizes (first Tauri build vs v0.5.0 with Electron)

| Package | Electron (v0.5.0) | Tauri |
|---|---:|---:|
| macOS dmg | 214 MB | 4.2 MB |
| Linux AppImage | 121 MB | 88 MB (with GStreamer) |
| Linux deb / rpm | 98 / 87 MB | 2.6 MB |
| Linux tar.gz | 116 MB | 1.6 MB |
| Windows setup | 116 MB | 2.2 MB |
| Windows portable | 107 MB | 3.3 MB |

The Build workflow's `sizes` job compares every package with the latest release on each run.

## Tested so far

- Linux x64 (Omarchy/Arch): AppImage and tar.gz start; the AppImage's audio errors are gone with
  GStreamer bundled.
- A Steam Machine with SteamOS: Desktop Mode and through Steam with a Steam Controller (worked well);
  the first AppImage was silent; with GStreamer bundled the owner confirmed sound works (2026-12-06).
- Not yet on real machines: Windows, macOS, arm64 Linux, SteamOS Game Mode, the pacman package.
- Saved settings and best scores live in the web view's storage, which is in a different place than
  Electron's, so players upgrading from v0.5.0 or older start with default settings and no best scores.
  Say so in the next release notes.

## Idea: a slim SteamOS-only AppImage

See dev/PROGRESS.md "Tauri prototype".
