// Steam integration for the desktop app: detect a Steam launch, and add the game to the Steam
// library as a non-Steam game (with artwork). GPL-3.0-or-later.
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

pub const APP_NAME: &str = "2600 Ways to Feel Nostalgic";

// ---------- launched by Steam? ----------

fn env(k: &str) -> String {
    std::env::var(k).unwrap_or_default()
}

pub fn launched_by_steam() -> bool {
    !env("SteamGameId").is_empty() || !env("SteamAppId").is_empty() || env("SteamEnv") == "1" || env("SteamClientLaunch") == "1"
}

// Steam Deck gaming mode / Big Picture: start fullscreen.
pub fn wants_fullscreen(args: &[String]) -> bool {
    if args.iter().any(|a| a == "--fullscreen") {
        return true;
    }
    if args.iter().any(|a| a == "--windowed") || !launched_by_steam() {
        return false;
    }
    env("SteamDeck") == "1" || env("SteamTenfoot") == "1" || !env("GAMESCOPE_WAYLAND_DISPLAY").is_empty() || env("XDG_CURRENT_DESKTOP") == "gamescope"
}

// ---------- finding Steam ----------

fn home() -> PathBuf {
    PathBuf::from(if cfg!(windows) { env("USERPROFILE") } else { env("HOME") })
}

pub fn steam_roots() -> Vec<PathBuf> {
    let mut c: Vec<PathBuf> = Vec::new();
    let h = home();
    if cfg!(windows) {
        if let Ok(out) = std::process::Command::new("reg").args(["query", r"HKCU\Software\Valve\Steam", "/v", "SteamPath"]).output() {
            let s = String::from_utf8_lossy(&out.stdout);
            if let Some(i) = s.find("REG_SZ") {
                c.push(PathBuf::from(s[i + 6..].lines().next().unwrap_or("").trim().replace('/', "\\")));
            }
        }
        c.push(r"C:\Program Files (x86)\Steam".into());
        c.push(r"C:\Program Files\Steam".into());
    } else if cfg!(target_os = "macos") {
        c.push(h.join("Library/Application Support/Steam"));
    } else {
        for p in [".local/share/Steam", ".steam/steam", ".steam/root", ".var/app/com.valvesoftware.Steam/.local/share/Steam", "snap/steam/common/.local/share/Steam"] {
            c.push(h.join(p));
        }
    }
    let mut seen = HashSet::new();
    c.into_iter()
        .filter_map(|r| fs::canonicalize(r).ok())
        .filter(|r| r.join("userdata").exists() && seen.insert(r.clone()))
        .collect()
}

// Steam account folders: userdata/<numeric id>/ (skip 0).
fn steam_users(root: &Path) -> Vec<PathBuf> {
    let Ok(rd) = fs::read_dir(root.join("userdata")) else { return vec![] };
    let mut v: Vec<PathBuf> = rd
        .flatten()
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_string();
            !n.is_empty() && n != "0" && n.bytes().all(|b| b.is_ascii_digit())
        })
        .map(|e| e.path())
        .collect();
    v.sort();
    v
}

fn steam_running() -> bool {
    if cfg!(windows) {
        return std::process::Command::new("tasklist")
            .args(["/FI", "IMAGENAME eq steam.exe", "/NH"])
            .output()
            .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("steam.exe"))
            .unwrap_or(false);
    }
    if cfg!(target_os = "macos") {
        return std::process::Command::new("pgrep").args(["-x", "steam_osx"]).status().map(|s| s.success()).unwrap_or(false);
    }
    let Ok(rd) = fs::read_dir("/proc") else { return false };
    rd.flatten().any(|e| {
        let comm = fs::read_to_string(e.path().join("comm")).unwrap_or_default();
        matches!(comm.trim(), "steam" | "steamwebhelper")
    })
}

// ---------- binary VDF (shortcuts.vdf) ----------
// Types: 0x00 nested map, 0x01 string, 0x02 int32, 0x03 float32, 0x07 uint64, 0x08 end of map.

#[derive(Clone, Debug, PartialEq)]
pub enum Vdf {
    Map(Vec<(String, Vdf)>),
    Str(String),
    Int(u32),
    Float(f32),
    U64(u64),
}

impl Vdf {
    fn get(&self, name: &str) -> Option<&Vdf> {
        match self {
            Vdf::Map(m) => m.iter().find(|(k, _)| k.eq_ignore_ascii_case(name)).map(|(_, v)| v),
            _ => None,
        }
    }
    fn str_of(&self, name: &str) -> String {
        match self.get(name) {
            Some(Vdf::Str(s)) => s.clone(),
            _ => String::new(),
        }
    }
}

pub fn read_vdf(buf: &[u8]) -> Result<Vdf, String> {
    fn s(buf: &[u8], i: &mut usize) -> Result<String, String> {
        let e = buf[*i..].iter().position(|&b| b == 0).ok_or("unterminated string")? + *i;
        let r = String::from_utf8_lossy(&buf[*i..e]).to_string();
        *i = e + 1;
        Ok(r)
    }
    fn n<const N: usize>(buf: &[u8], i: &mut usize) -> Result<[u8; N], String> {
        let b = buf.get(*i..*i + N).ok_or("truncated")?.try_into().unwrap();
        *i += N;
        Ok(b)
    }
    fn map(buf: &[u8], i: &mut usize) -> Result<Vdf, String> {
        let mut m = Vec::new();
        while *i < buf.len() {
            let t = buf[*i];
            *i += 1;
            if t == 0x08 {
                break;
            }
            let k = s(buf, i)?;
            let v = match t {
                0x00 => map(buf, i)?,
                0x01 => Vdf::Str(s(buf, i)?),
                0x02 => Vdf::Int(u32::from_le_bytes(n(buf, i)?)),
                0x03 => Vdf::Float(f32::from_le_bytes(n(buf, i)?)),
                0x07 => Vdf::U64(u64::from_le_bytes(n(buf, i)?)),
                _ => return Err(format!("Unknown VDF type {t} at {}", *i - 1)),
            };
            m.push((k, v));
        }
        Ok(Vdf::Map(m))
    }
    map(buf, &mut 0)
}

pub fn write_vdf(v: &Vdf) -> Vec<u8> {
    fn s(o: &mut Vec<u8>, x: &str) {
        o.extend_from_slice(x.as_bytes());
        o.push(0);
    }
    fn map(o: &mut Vec<u8>, m: &[(String, Vdf)]) {
        for (k, v) in m {
            match v {
                Vdf::Str(x) => { o.push(1); s(o, k); s(o, x); }
                Vdf::Int(x) => { o.push(2); s(o, k); o.extend_from_slice(&x.to_le_bytes()); }
                Vdf::Float(x) => { o.push(3); s(o, k); o.extend_from_slice(&x.to_le_bytes()); }
                Vdf::U64(x) => { o.push(7); s(o, k); o.extend_from_slice(&x.to_le_bytes()); }
                Vdf::Map(x) => { o.push(0); s(o, k); map(o, x); o.push(8); }
            }
        }
    }
    let mut o = Vec::new();
    if let Vdf::Map(m) = v {
        map(&mut o, m);
    }
    o.push(8);
    o
}

// ---------- ids ----------

pub fn crc32(s: &str) -> u32 {
    let mut c = 0xffff_ffffu32;
    for &b in s.as_bytes() {
        c ^= b as u32;
        for _ in 0..8 {
            c = if c & 1 != 0 { 0xedb8_8320 ^ (c >> 1) } else { c >> 1 };
        }
    }
    !c
}

// The id Steam gives a non-Steam shortcut; the artwork files in config/grid are named after it.
pub fn shortcut_app_id(exe: &str, name: &str) -> u32 {
    crc32(&format!("{exe}{name}")) | 0x8000_0000
}

fn quote(p: &str) -> String {
    if p.starts_with('"') { p.to_string() } else { format!("\"{p}\"") }
}
fn unquote(p: &str) -> &str {
    p.trim_start_matches('"').trim_end_matches('"')
}

// ---------- the game's own executable ----------

// The file Steam should start. An AppImage runs from a temporary folder, so use the file the
// player actually has.
pub fn game_executable() -> String {
    let a = env("APPIMAGE");
    if !a.is_empty() {
        return a;
    }
    std::env::current_exe().map(|p| p.to_string_lossy().to_string()).unwrap_or_default()
}

// ---------- add to Steam ----------

#[derive(serde::Serialize, Debug)]
pub struct AddResult {
    pub status: &'static str, // added | updated | already | no-steam | steam-running | error
    pub accounts: u32,
    pub message: String,
}

// Steam artwork built into the program, for packages without a resource folder.
fn embedded_art(name: &str) -> Option<&'static [u8]> {
    Some(match name {
        "capsule.png" => include_bytes!("../../assets/steam/capsule.png"),
        "wide.png" => include_bytes!("../../assets/steam/wide.png"),
        "hero.png" => include_bytes!("../../assets/steam/hero.png"),
        "logo.png" => include_bytes!("../../assets/steam/logo.png"),
        "icon.png" => include_bytes!("../../assets/steam/icon.png"),
        _ => return None,
    })
}

pub struct Art {
    pub dir: PathBuf, // holds capsule.png, wide.png, hero.png, logo.png, icon.png
}

pub fn add_to_steam(exe: &str, art: &Art, roots: Option<Vec<PathBuf>>, force: bool) -> AddResult {
    let r = |status, message: String| AddResult { status, accounts: 0, message };
    let start_dir = Path::new(exe).parent().map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
    let users: Vec<PathBuf> = roots.unwrap_or_else(steam_roots).iter().flat_map(|x| steam_users(x)).collect();
    if users.is_empty() {
        return r("no-steam", "Steam was not found on this computer. Install Steam and sign in once, then try again.".into());
    }
    if !force && steam_running() {
        return r("steam-running", "Steam is running. Quit Steam completely (Steam menu → Exit), then try again.".into());
    }
    let appid = shortcut_app_id(&quote(exe), APP_NAME);
    let (mut added, mut updated, mut already) = (0u32, 0u32, 0u32);
    let res: Result<(), String> = (|| {
        for user in &users {
            let cfg = user.join("config");
            fs::create_dir_all(&cfg).map_err(|e| e.to_string())?;
            let file = cfg.join("shortcuts.vdf");
            let mut data = Vdf::Map(vec![("shortcuts".into(), Vdf::Map(vec![]))]);
            if file.exists() {
                let buf = fs::read(&file).map_err(|e| e.to_string())?;
                if !buf.is_empty() {
                    data = read_vdf(&buf)?;
                }
                fs::copy(&file, cfg.join("shortcuts.vdf.bak-2600ways")).map_err(|e| e.to_string())?;
            }
            let Vdf::Map(top) = &mut data else { unreachable!() };
            if !top.iter().any(|(k, _)| k.eq_ignore_ascii_case("shortcuts")) {
                top.push(("shortcuts".into(), Vdf::Map(vec![])));
            }
            let list = top.iter_mut().find(|(k, _)| k.eq_ignore_ascii_case("shortcuts")).map(|(_, v)| v).unwrap();
            let Vdf::Map(list) = list else { return Err("shortcuts.vdf has an unexpected layout".into()) };
            // Find our earlier entry: same name, or same program.
            let idx = list.iter().position(|(_, e)| e.str_of("AppName") == APP_NAME || unquote(&e.str_of("Exe")) == exe);
            let id = match idx.and_then(|i| list[i].1.get("appid")) {
                Some(Vdf::Int(x)) if *x != 0 => *x,
                _ => appid,
            };
            // Artwork: copied into Steam's own folder, so it survives even if the game file moves.
            let grid = cfg.join("grid");
            fs::create_dir_all(&grid).map_err(|e| e.to_string())?;
            let copy = |src: &str, name: String| -> String {
                let from = art.dir.join(src);
                let to = grid.join(name);
                // The portable .exe and the .tar.gz carry no resource folder: fall back to the built-in copy.
                let ok = if from.exists() { fs::copy(&from, &to).is_ok() } else { embedded_art(src).is_some_and(|b| fs::write(&to, b).is_ok()) };
                if ok { to.to_string_lossy().to_string() } else { String::new() }
            };
            copy("capsule.png", format!("{id}p.png"));
            copy("wide.png", format!("{id}.png"));
            copy("hero.png", format!("{id}_hero.png"));
            copy("logo.png", format!("{id}_logo.png"));
            let icon = copy("icon.png", format!("{id}_icon.png"));
            let st = |x: &str| Vdf::Str(x.to_string());
            let entry: Vec<(String, Vdf)> = vec![
                ("appid".into(), Vdf::Int(id)),
                ("AppName".into(), st(APP_NAME)),
                ("Exe".into(), st(&quote(exe))),
                ("StartDir".into(), st(&quote(&start_dir))),
                ("icon".into(), st(&icon)),
                ("ShortcutPath".into(), st("")),
                ("LaunchOptions".into(), st("")),
                ("IsHidden".into(), Vdf::Int(0)),
                ("AllowDesktopConfig".into(), Vdf::Int(1)),
                ("AllowOverlay".into(), Vdf::Int(1)),
                ("OpenVR".into(), Vdf::Int(0)),
                ("Devkit".into(), Vdf::Int(0)),
                ("DevkitGameID".into(), st("")),
                ("DevkitOverrideAppID".into(), Vdf::Int(0)),
                ("LastPlayTime".into(), Vdf::Int(0)),
                ("FlatpakAppID".into(), st("")),
                ("tags".into(), Vdf::Map(vec![("0".into(), st("Arcade")), ("1".into(), st("Local Co-op"))])),
            ];
            match idx {
                None => {
                    let next = list.iter().filter_map(|(k, _)| k.parse::<u64>().ok()).max().map(|m| m + 1).unwrap_or(0);
                    list.push((next.to_string(), Vdf::Map(entry)));
                    added += 1;
                }
                Some(i) => {
                    let Vdf::Map(old) = &list[i].1 else { return Err("bad shortcut entry".into()) };
                    let same = unquote(&list[i].1.str_of("Exe")) == exe && unquote(&list[i].1.str_of("StartDir")) == start_dir;
                    // Keep the player's own changes (launch options, play time, hidden...) and refresh the rest.
                    const OURS: [&str; 5] = ["exe", "startdir", "icon", "appname", "appid"];
                    let kept: Vec<(String, Vdf)> = old.iter().filter(|(k, _)| !OURS.contains(&k.to_lowercase().as_str())).cloned().collect();
                    let mut merged: Vec<(String, Vdf)> = entry.into_iter().filter(|(k, _)| OURS.contains(&k.to_lowercase().as_str()) || !kept.iter().any(|(o, _)| o == k)).collect();
                    merged.extend(kept);
                    list[i].1 = Vdf::Map(merged);
                    if same { already += 1 } else { updated += 1 }
                }
            }
            fs::write(&file, write_vdf(&data)).map_err(|e| e.to_string())?;
        }
        Ok(())
    })();
    if let Err(e) = res {
        return r("error", format!("Could not update Steam: {e}"));
    }
    let accounts = added + updated + already;
    let who = if accounts == 1 { "1 Steam account".to_string() } else { format!("{accounts} Steam accounts") };
    let (status, message) = if added > 0 {
        ("added", format!("Added to {who}. Start Steam and look under Library → Non-Steam."))
    } else if updated > 0 {
        ("updated", format!("Updated the Steam shortcut in {who}. Start Steam to play."))
    } else {
        ("already", format!("Already in your Steam library ({who}). Artwork refreshed."))
    };
    AddResult { status, accounts, message }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crc_check_value() {
        assert_eq!(crc32("123456789"), 0xcbf4_3926);
    }

    #[test]
    fn add_keeps_other_games_and_is_idempotent() {
        let home = std::env::temp_dir().join(format!("stm-{}", std::process::id()));
        let root = home.join(".local/share/Steam");
        let cfg = root.join("userdata/12345/config");
        fs::create_dir_all(&cfg).unwrap();
        fs::create_dir_all(root.join("userdata/0")).unwrap();
        let s = |x: &str| Vdf::Str(x.into());
        let other = Vdf::Map(vec![
            ("appid".into(), Vdf::Int(0x8abc_def0)),
            ("AppName".into(), s("Other Game")),
            ("Exe".into(), s("\"/usr/bin/other\"")),
            ("LaunchOptions".into(), s("-foo")),
            ("tags".into(), Vdf::Map(vec![("0".into(), s("Favorites"))])),
        ]);
        let existing = Vdf::Map(vec![("shortcuts".into(), Vdf::Map(vec![("0".into(), other)]))]);
        fs::write(cfg.join("shortcuts.vdf"), write_vdf(&existing)).unwrap();
        assert_eq!(read_vdf(&fs::read(cfg.join("shortcuts.vdf")).unwrap()).unwrap(), existing);

        let art = Art { dir: PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../assets/steam") };
        let exe = home.join("Games/2600-ways.AppImage").to_string_lossy().to_string();
        let r = add_to_steam(&exe, &art, Some(vec![root.clone()]), true);
        assert_eq!(r.status, "added", "{r:?}");
        let after = read_vdf(&fs::read(cfg.join("shortcuts.vdf")).unwrap()).unwrap();
        let list = after.get("shortcuts").unwrap();
        assert_eq!(list.get("0").unwrap().str_of("LaunchOptions"), "-foo");
        let mine = list.get("1").unwrap();
        assert_eq!(mine.str_of("Exe"), format!("\"{exe}\""));
        let Some(Vdf::Int(id)) = mine.get("appid") else { panic!() };
        assert_eq!(*id, shortcut_app_id(&format!("\"{exe}\""), APP_NAME));
        assert!(cfg.join(format!("grid/{id}p.png")).exists());
        assert_eq!(add_to_steam(&exe, &art, Some(vec![root.clone()]), true).status, "already");
        // No resource folder (portable .exe, .tar.gz): the built-in artwork is used.
        fs::remove_dir_all(cfg.join("grid")).unwrap();
        let none = Art { dir: home.join("no-such-folder") };
        assert_eq!(add_to_steam(&exe, &none, Some(vec![root.clone()]), true).status, "already");
        assert!(cfg.join(format!("grid/{id}p.png")).exists());
        assert!(cfg.join(format!("grid/{id}_icon.png")).exists());
        assert!(cfg.join("shortcuts.vdf.bak-2600ways").exists());

        // The player sets launch options, then the AppImage moves: updated, same id, options kept.
        let mut d = read_vdf(&fs::read(cfg.join("shortcuts.vdf")).unwrap()).unwrap();
        if let Vdf::Map(top) = &mut d {
            if let Vdf::Map(list) = &mut top[0].1 {
                if let Vdf::Map(e) = &mut list[1].1 {
                    for (k, v) in e.iter_mut() {
                        if k == "LaunchOptions" { *v = Vdf::Str("--windowed".into()); }
                    }
                }
            }
        }
        fs::write(cfg.join("shortcuts.vdf"), write_vdf(&d)).unwrap();
        let moved = format!("{exe}2");
        let r = add_to_steam(&moved, &art, Some(vec![root.clone()]), true);
        assert_eq!(r.status, "updated", "{r:?}");
        let d2 = read_vdf(&fs::read(cfg.join("shortcuts.vdf")).unwrap()).unwrap();
        let list = d2.get("shortcuts").unwrap();
        let mine = list.get("1").unwrap();
        assert!(list.get("2").is_none(), "no duplicate entry");
        assert_eq!(mine.str_of("LaunchOptions"), "--windowed");
        assert_eq!(mine.str_of("Exe"), format!("\"{moved}\""));
        assert!(matches!(mine.get("appid"), Some(Vdf::Int(x)) if x == id));

        // No Steam at all.
        assert_eq!(add_to_steam(&exe, &art, Some(vec![]), true).status, "no-steam");

        // A second account with no shortcuts.vdf yet: both accounts get the game.
        fs::create_dir_all(root.join("userdata/999")).unwrap();
        assert_eq!(add_to_steam(&exe, &art, Some(vec![root.clone()]), true).accounts, 2);
        fs::remove_dir_all(home).ok();
    }
}
