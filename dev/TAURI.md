# Tauri prototype (branch `size-check`)

A trial of replacing Electron with [Tauri 2](https://tauri.app) for the desktop app, to see how much
smaller the downloads get. Not released; `main` still uses Electron.

- `src-tauri/` is the desktop shell. `src/main.rs` opens the window and gives the page the same
  `window.w2600Desktop` bridge the Electron preload did (info, addToSteam, toggleFullscreen, quit;
  F11 fullscreen; `--add-to-steam`, `--fullscreen`, `--windowed`). `src/steam.rs` is a Rust port of
  `electron/steam.js` with unit tests (`cargo test --manifest-path src-tauri/Cargo.toml`).
- `electron/steam.js` stays only because `tests/steam.cjs` tests it; `electron/main.js` and
  `preload.js` are gone, and so are the `electron` / `electron-builder` packages.
- Run: `npm run desktop` (needs Rust; on Linux also `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev`).
- CI (`build.yml`, also runs on pushes to `size-check`): the `desktop` job builds with
  `tauri build`; the `sizes` job compares every package with the latest release and writes a table
  to the run summary.

Differences from the Electron packages:
- Uses the system web view: WebView2 on Windows (built into 10/11; the installer fetches it if
  missing), WebKit on macOS and WebKitGTK on Linux. Rendering and gamepad support follow those
  engines, so the games need a playtest on each, especially gamepads in WebKitGTK and on the Steam Deck.
- No pacman package and no Linux arm64 builds yet (Tauri has no pacman target; arm64 needs an arm runner).
  The Linux `.tar.gz` holds just the binary, which needs WebKitGTK 4.1 installed.
- New: a Windows `.msi`.
