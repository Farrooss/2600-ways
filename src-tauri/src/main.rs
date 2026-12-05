// Desktop wrapper (macOS, Windows, Linux), built with Tauri. GPL-3.0-or-later.
//
// Command line:
//   --add-to-steam   add the game to the Steam library (with artwork), print the result and quit
//   --fullscreen     start fullscreen (automatic when Steam starts it on a Steam Deck or in Big Picture)
//   --windowed       start in a window
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod steam;

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const PACKAGED: bool = !cfg!(debug_assertions);

fn platform() -> &'static str {
    match std::env::consts::OS {
        "windows" => "win32",
        "macos" => "darwin",
        o => o,
    }
}

fn art(app: &tauri::AppHandle) -> steam::Art {
    let dir = app.path().resource_dir().map(|d| d.join("steam")).unwrap_or_default();
    steam::Art { dir }
}

fn add(app: &tauri::AppHandle) -> steam::AddResult {
    if !PACKAGED {
        return steam::AddResult { status: "error", accounts: 0, message: "Add to Steam works in the installed game, not in a development build.".into() };
    }
    steam::add_to_steam(&steam::game_executable(), &art(app), None, false)
}

#[tauri::command]
fn add_to_steam(app: tauri::AppHandle) -> steam::AddResult {
    add(&app)
}

#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) {
    let on = window.is_fullscreen().unwrap_or(false);
    let _ = window.set_fullscreen(!on);
}

#[tauri::command]
fn quit(app: tauri::AppHandle) {
    app.exit(0);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![add_to_steam, toggle_fullscreen, quit])
        .setup(move |app| {
            if args.iter().any(|a| a == "--add-to-steam") {
                let r = add(app.handle());
                println!("{}", r.message);
                std::process::exit(if matches!(r.status, "added" | "updated" | "already") { 0 } else { 1 });
            }
            // The same small bridge the Electron preload gave the game page (window.w2600Desktop).
            let info = format!(
                r#"{{"platform":"{}","steam":{{"launched":{},"canAdd":{}}}}}"#,
                platform(),
                steam::launched_by_steam(),
                PACKAGED
            );
            let bridge = format!(
                r#"(() => {{
  const call = (c) => window.__TAURI_INTERNALS__.invoke(c);
  window.w2600Desktop = Object.freeze({{
    info: {info},
    addToSteam: () => call('add_to_steam'),
    toggleFullscreen: () => call('toggle_fullscreen'),
    quit: () => call('quit'),
  }});
  // F11 toggles fullscreen on every platform.
  addEventListener('keydown', (e) => {{ if (e.key === 'F11') {{ e.preventDefault(); call('toggle_fullscreen'); }} }}, true);
}})();"#
            );
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("2600 Ways to Feel Nostalgic")
                .inner_size(1280.0, 720.0)
                .min_inner_size(640.0, 360.0)
                .background_color(tauri::window::Color(0x1a, 0x1b, 0x26, 0xff))
                .fullscreen(steam::wants_fullscreen(&args))
                .initialization_script(&bridge)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running 2600 Ways");
}
