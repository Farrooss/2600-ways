// Steam integration for the desktop app: detect a Steam launch, and add the game to the Steam
// library as a non-Steam game (with artwork). Plain Node, no Electron APIs, so it can be tested
// on its own. GPL-3.0-or-later.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const APP_NAME = '2600 Ways to Feel Nostalgic';

// ---------- launched by Steam? ----------

function launchedBySteam(env = process.env) {
  return !!(env.SteamGameId || env.SteamAppId || env.SteamEnv === '1' || env.SteamClientLaunch === '1');
}

// Steam Deck gaming mode / Big Picture: start fullscreen.
function wantsFullscreen(env = process.env, argv = process.argv) {
  if (argv.includes('--fullscreen')) return true;
  if (argv.includes('--windowed')) return false;
  if (!launchedBySteam(env)) return false;
  return env.SteamDeck === '1' || env.SteamTenfoot === '1' || !!env.GAMESCOPE_WAYLAND_DISPLAY || env.XDG_CURRENT_DESKTOP === 'gamescope';
}

// ---------- finding Steam ----------

function steamRoots(platform = process.platform, home = os.homedir()) {
  const c = [];
  if (platform === 'win32') {
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/SteamPath\s+REG_SZ\s+(.+)/);
      if (m) c.push(m[1].trim().replace(/\//g, '\\'));
    } catch { /* no registry entry */ }
    c.push('C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam');
  } else if (platform === 'darwin') {
    c.push(path.join(home, 'Library', 'Application Support', 'Steam'));
  } else {
    c.push(
      path.join(home, '.local', 'share', 'Steam'),
      path.join(home, '.steam', 'steam'),
      path.join(home, '.steam', 'root'),
      path.join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),
      path.join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam'),
    );
  }
  // De-duplicate symlinked folders (~/.steam/steam usually points at ~/.local/share/Steam).
  const seen = new Set(), out = [];
  for (const r of c) {
    let real;
    try { real = fs.realpathSync(r); } catch { continue; }
    if (seen.has(real) || !fs.existsSync(path.join(real, 'userdata'))) continue;
    seen.add(real);
    out.push(real);
  }
  return out;
}

// Steam account folders: userdata/<numeric id>/ (skip 0 and anonymous).
function steamUsers(root) {
  const dir = path.join(root, 'userdata');
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return []; }
  return names.filter((n) => /^\d+$/.test(n) && n !== '0').map((n) => path.join(dir, n));
}

function steamRunning(platform = process.platform) {
  try {
    if (platform === 'win32') {
      const out = execFileSync('tasklist', ['/FI', 'IMAGENAME eq steam.exe', '/NH'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return /steam\.exe/i.test(out);
    }
    if (platform === 'darwin') {
      execFileSync('pgrep', ['-x', 'steam_osx'], { stdio: 'ignore' });
      return true;
    }
    for (const pid of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(pid)) continue;
      let comm = '';
      try { comm = fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim(); } catch { continue; }
      if (comm === 'steam' || comm === 'steamwebhelper') return true;
    }
  } catch { /* pgrep exits 1 when nothing matches */ }
  return false;
}

// ---------- binary VDF (shortcuts.vdf) ----------
// Types: 0x00 nested map, 0x01 string, 0x02 int32, 0x03 float32, 0x07 uint64, 0x08 end of map.

function readVdf(buf) {
  let i = 0;
  const str = () => { const e = buf.indexOf(0, i); const s = buf.toString('utf8', i, e); i = e + 1; return s; };
  const map = () => {
    const obj = {};
    for (;;) {
      if (i >= buf.length) return obj;
      const t = buf[i++];
      if (t === 0x08) return obj;
      const k = str();
      if (t === 0x00) obj[k] = map();
      else if (t === 0x01) obj[k] = str();
      else if (t === 0x02) { obj[k] = { int32: buf.readUInt32LE(i) }; i += 4; }
      else if (t === 0x03) { obj[k] = { float32: buf.readFloatLE(i) }; i += 4; }
      else if (t === 0x07) { obj[k] = { uint64: buf.readBigUInt64LE(i) }; i += 8; }
      else throw new Error('Unknown VDF type ' + t + ' at ' + (i - 1));
    }
  };
  return map();
}

function writeVdf(obj) {
  const parts = [];
  const s = (x) => parts.push(Buffer.from(x + '\0', 'utf8'));
  const map = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') { parts.push(Buffer.from([0x01])); s(k); s(v); }
      else if (v && typeof v.int32 === 'number') { parts.push(Buffer.from([0x02])); s(k); const b = Buffer.alloc(4); b.writeUInt32LE(v.int32 >>> 0); parts.push(b); }
      else if (v && typeof v.float32 === 'number') { parts.push(Buffer.from([0x03])); s(k); const b = Buffer.alloc(4); b.writeFloatLE(v.float32); parts.push(b); }
      else if (v && typeof v.uint64 === 'bigint') { parts.push(Buffer.from([0x07])); s(k); const b = Buffer.alloc(8); b.writeBigUInt64LE(v.uint64); parts.push(b); }
      else if (v && typeof v === 'object') { parts.push(Buffer.from([0x00])); s(k); map(v); parts.push(Buffer.from([0x08])); }
    }
  };
  map(obj);
  parts.push(Buffer.from([0x08]));
  return Buffer.concat(parts);
}

// ---------- ids ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(str) {
  let c = 0xffffffff;
  for (const b of Buffer.from(str, 'utf8')) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// The id Steam gives a non-Steam shortcut; the artwork files in config/grid are named after it.
function shortcutAppId(exe, name) { return (crc32(exe + name) | 0x80000000) >>> 0; }

const quote = (p) => (p.startsWith('"') ? p : `"${p}"`);
const unquote = (p) => String(p || '').replace(/^"|"$/g, '');
const field = (entry, name) => {
  const k = Object.keys(entry).find((x) => x.toLowerCase() === name.toLowerCase());
  return k === undefined ? undefined : entry[k];
};

// ---------- the game's own executable ----------

// The file Steam should start. AppImages and the Windows portable exe run from a temporary
// folder, so use the file the player actually has.
function gameExecutable(env = process.env, execPath = process.execPath) {
  return env.APPIMAGE || env.PORTABLE_EXECUTABLE_FILE || execPath;
}

// ---------- add to Steam ----------

/**
 * Adds (or updates) the game in every Steam account found on this computer.
 * opts: { exe, startDir?, launchOptions?, art?: { capsule, wide, hero, logo, icon } (png paths),
 *         force?: write even if Steam is running, roots?, platform? }
 * Returns { status, accounts, appid, message }.
 *  status: 'added' | 'updated' | 'already' | 'no-steam' | 'steam-running' | 'error'
 */
function addToSteam(opts) {
  const platform = opts.platform || process.platform;
  const exe = opts.exe;
  const startDir = opts.startDir || path.dirname(exe);
  const roots = opts.roots || steamRoots(platform);
  const users = roots.flatMap(steamUsers);
  if (!users.length) {
    return { status: 'no-steam', accounts: 0, message: 'Steam was not found on this computer. Install Steam and sign in once, then try again.' };
  }
  if (!opts.force && steamRunning(platform)) {
    return { status: 'steam-running', accounts: 0, message: 'Steam is running. Quit Steam completely (Steam menu → Exit), then try again.' };
  }
  const appid = shortcutAppId(quote(exe), APP_NAME);
  let added = 0, updated = 0, already = 0;
  try {
    for (const user of users) {
      const cfg = path.join(user, 'config');
      fs.mkdirSync(cfg, { recursive: true });
      const file = path.join(cfg, 'shortcuts.vdf');
      let data = { shortcuts: {} };
      if (fs.existsSync(file)) {
        const buf = fs.readFileSync(file);
        if (buf.length) data = readVdf(buf);
        if (!data.shortcuts) data.shortcuts = {};
        fs.copyFileSync(file, file + '.bak-2600ways');
      }
      const list = data.shortcuts;
      // Find our earlier entry: same name, or same program.
      let key = Object.keys(list).find((k) => {
        const e = list[k];
        return field(e, 'AppName') === APP_NAME || unquote(field(e, 'Exe')) === exe;
      });
      const grid = path.join(cfg, 'grid');
      fs.mkdirSync(grid, { recursive: true });
      const id = key !== undefined && field(list[key], 'appid') ? field(list[key], 'appid').int32 >>> 0 : appid;
      // Artwork: copied into Steam's own folder, so it survives even if the game file moves.
      const art = opts.art || {};
      const copy = (src, name) => { if (src && fs.existsSync(src)) { fs.copyFileSync(src, path.join(grid, name)); return path.join(grid, name); } return ''; };
      copy(art.capsule, `${id}p.png`);
      copy(art.wide, `${id}.png`);
      copy(art.hero, `${id}_hero.png`);
      copy(art.logo, `${id}_logo.png`);
      const icon = copy(art.icon, `${id}_icon.png`);
      const entry = {
        appid: { int32: id },
        AppName: APP_NAME,
        Exe: quote(exe),
        StartDir: quote(startDir),
        icon,
        ShortcutPath: '',
        LaunchOptions: opts.launchOptions || '',
        IsHidden: { int32: 0 },
        AllowDesktopConfig: { int32: 1 },
        AllowOverlay: { int32: 1 },
        OpenVR: { int32: 0 },
        Devkit: { int32: 0 },
        DevkitGameID: '',
        DevkitOverrideAppID: { int32: 0 },
        LastPlayTime: { int32: 0 },
        FlatpakAppID: '',
        tags: { 0: 'Arcade', 1: 'Local Co-op' },
      };
      if (key === undefined) {
        const n = Object.keys(list).map(Number).filter((x) => !isNaN(x));
        key = String(n.length ? Math.max(...n) + 1 : 0);
        list[key] = entry;
        added++;
      } else {
        const old = list[key];
        const same = unquote(field(old, 'Exe')) === exe && unquote(field(old, 'StartDir')) === startDir;
        // Keep the player's own changes (launch options, play time, hidden...) and refresh the rest.
        for (const k of Object.keys(old)) if (['exe', 'startdir', 'icon', 'appname', 'appid'].includes(k.toLowerCase())) delete old[k];
        list[key] = { ...entry, ...old, appid: entry.appid, AppName: APP_NAME, Exe: entry.Exe, StartDir: entry.StartDir, icon: entry.icon };
        if (same) already++; else updated++;
      }
      fs.writeFileSync(file, writeVdf(data));
    }
  } catch (e) {
    return { status: 'error', accounts: 0, message: 'Could not update Steam: ' + e.message };
  }
  const accounts = added + updated + already;
  const who = accounts === 1 ? '1 Steam account' : `${accounts} Steam accounts`;
  if (added) return { status: 'added', accounts, appid, message: `Added to ${who}. Start Steam and look under Library → Non-Steam.` };
  if (updated) return { status: 'updated', accounts, appid, message: `Updated the Steam shortcut in ${who}. Start Steam to play.` };
  return { status: 'already', accounts, appid, message: `Already in your Steam library (${who}). Artwork refreshed.` };
}

module.exports = { APP_NAME, launchedBySteam, wantsFullscreen, steamRoots, steamUsers, steamRunning, readVdf, writeVdf, crc32, shortcutAppId, gameExecutable, addToSteam };
