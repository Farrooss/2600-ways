// 2600 Ways to Feel Nostalgic — shell: title, join, hub, settings, pause, game over. GPL-3.0-or-later.
import { Gfx, mix } from './gfx.js';
import { input, deviceLabel } from './input.js';
import { audio } from './audio.js';
import { THEMES, PLAYER_KEYS } from './themes.js';
import { DIFFICULTIES } from './game.js';
import { GAMES } from './games/index.js';
import { W, H, TOP, clamp } from './util.js';

const VERSION = window.W2600_BUILD || 'dev';
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const g = new Gfx(ctx);

// ---------- persistent settings ----------
const STORE = 'w2600.v1';
const save = (() => {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
})();
const settings = Object.assign({ theme: 0, diff: 2, glow: true, sound: true, volume: 0.5, crt: true }, save.settings || {});
const best = save.best || {};
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ settings, best })); } catch {}
}
const pal = () => THEMES[settings.theme % THEMES.length];
audio.enabled = settings.sound;
audio.setVolume(settings.volume);

// ---------- players ----------
let slots = []; // {device}
function playerList() {
  return slots.map((s, i) => {
    const key = PLAYER_KEYS[i];
    return { device: s.device, colorKey: key, color: pal()[key], input: input.get(s.device) };
  });
}

// ---------- scenes ----------
let scene = null;
let sceneT = 0;
function go(s) { scene = s; sceneT = 0; if (s.enter) s.enter(); }

const Title = {
  update() {
    const a = input.any();
    const j = input.joinPresses();
    if (j.length || a.startP || input.anyKey && a.ap) {
      audio.unlock();
      audio.play('select');
      if (j.length && !slots.length) slots.push({ device: j[0] });
      go(Join);
    }
  },
  draw() {
    const p = pal();
    g.clear();
    drawStars(p);
    g.glow(p.purple, 14);
    g.text('2600', W / 2, 70, { size: 72, color: p.purple, align: 'center', bold: true });
    g.noGlow();
    g.text('WAYS TO FEEL NOSTALGIC', W / 2, 152, { size: 20, color: p.fg, align: 'center', bold: true });
    g.text('20 arcade classics, reimagined for 1-4 players in co-op', W / 2, 184, { size: 11, color: p.dim, align: 'center' });
    // little parade of icons
    const n = GAMES.length;
    for (let i = 0; i < n; i++) {
      const x = 40 + i * 29.5, y = 232 + Math.sin(sceneT * 2 + i * 0.6) * 5;
      g.sprite(GAMES[i].icon, x, y, 2.5, iconMap(p, i));
    }
    if (Math.floor(sceneT * 2) % 2 === 0)
      g.text('PRESS  SPACE / ENTER / A  TO START', W / 2, 290, { size: 12, color: p.yellow, align: 'center', bold: true });
    g.text('v' + VERSION + '  ·  GPL-3.0', W - 8, H - 14, { size: 8, color: p.dim, align: 'right' });
  },
};

const Join = {
  enter() { this.cool = 0.2; },
  update(dt) {
    this.cool -= dt;
    for (const id of input.joinPresses()) {
      if (this.cool > 0) break;
      if (!slots.some((s) => s.device === id) && slots.length < 4) {
        slots.push({ device: id });
        audio.play('pick', 1 + slots.length * 0.15);
      }
    }
    for (const id of Object.keys(input.devices)) {
      const s = input.devices[id];
      if (s && s.bp) {
        const i = slots.findIndex((x) => x.device === id);
        if (i >= 0) { slots.splice(i, 1); audio.play('back'); }
        else if (!slots.length) { audio.play('back'); go(Title); return; }
      }
    }
    const a = input.any();
    if (slots.length && (a.startP || continuePressed())) { audio.play('select'); go(Hub); }
  },
  draw() {
    const p = pal();
    g.clear();
    g.text('WHO IS PLAYING?', W / 2, 26, { size: 20, color: p.fg, align: 'center', bold: true });
    g.text('Press A on your controller or keys to join.  B leaves.  1 to 4 players, all in co-op.', W / 2, 56, { size: 10, color: p.dim, align: 'center' });
    for (let i = 0; i < 4; i++) {
      const x = 28 + i * 150, y = 82, w = 134, h = 150;
      const s = slots[i];
      const col = p[PLAYER_KEYS[i]];
      g.rect(x, y, w, h, p.bg2);
      g.frame(x, y, w, h, s ? col : p.line, s ? 2 : 1);
      g.text('P' + (i + 1), x + w / 2, y + 12, { size: 16, color: s ? col : p.dim, align: 'center', bold: true });
      if (s) {
        g.sprite(PLAYER_SPRITE, x + w / 2, y + 74, 4, { X: col, o: p.fg });
        g.text(deviceLabel(s.device), x + w / 2, y + 120, { size: 9, color: p.fg, align: 'center' });
      } else {
        if (Math.floor(sceneT * 1.5 + i * 0.5) % 2 === 0)
          g.text('press A', x + w / 2, y + 70, { size: 11, color: p.dim, align: 'center' });
      }
    }
    g.text('Keyboard zones:  WASD+F/G   ·   Arrows+Enter/Shift   ·   IJKL+U/O   ·   Numpad 8456+0/.   ·   or up to 4 gamepads', W / 2, 250, { size: 9, color: p.dim, align: 'center' });
    g.text('Playing alone on a keyboard?  Any arrows/WASD work, Space or Z = A, X = B.', W / 2, 266, { size: 9, color: p.dim, align: 'center' });
    if (input.steamInput) g.text('Steam Input is on: Steam handles the controllers (change their buttons in Steam).', W / 2, 280, { size: 9, color: p.cyan, align: 'center' });
    if (slots.length) {
      const pulse = Math.floor(sceneT * 2) % 2 === 0;
      g.text(slots.length + (slots.length === 1 ? ' player' : ' players') + ' ready', W / 2, 296, { size: 12, color: p.green, align: 'center', bold: true });
      if (pulse) g.text('P1: press A again (or Esc / Start) to continue', W / 2, 316, { size: 10, color: p.yellow, align: 'center' });
    }
  },
};

// P1 pressing A again after joining continues.
function continuePressed() {
  const s = slots[0] && input.devices[slots[0].device];
  return !!(s && s.ap && sceneT > 0.3 && Join.lastJoin !== sceneT);
}

const COLS = 5;
const Hub = {
  sel: 0,
  row: 1, // 0 = settings row, 1 = grid
  setSel: 0,
  enter() {},
  settingsItems() {
    return [
      { label: 'Players: ' + slots.length, act: () => go(Join) },
      { label: 'Difficulty: ' + DIFFICULTIES[settings.diff].name, act: (d) => { settings.diff = (settings.diff + d + DIFFICULTIES.length) % DIFFICULTIES.length; } },
      { label: 'Theme: ' + pal().name, act: (d) => { settings.theme = (settings.theme + d + THEMES.length) % THEMES.length; } },
      { label: 'Glow: ' + (settings.glow ? 'on' : 'off'), act: () => { settings.glow = !settings.glow; } },
      { label: 'Sound: ' + (settings.sound ? 'on' : 'off'), act: () => { settings.sound = !settings.sound; audio.enabled = settings.sound; } },
      { label: 'Fullscreen', act: () => toggleFullscreen() },
      ...(DESKTOP && DESKTOP.info.steam.canAdd && !DESKTOP.info.steam.launched ? [{ label: 'Add to Steam', act: () => addToSteam() }] : []),
    ];
  },
  update() {
    const a = input.any();
    if (this.row === 1) {
      const c = this.sel % COLS, r = Math.floor(this.sel / COLS);
      if (a.leftP) { this.sel = r * COLS + ((c + COLS - 1) % COLS); audio.play('blip'); }
      if (a.rightP) { this.sel = r * COLS + ((c + 1) % COLS); audio.play('blip'); }
      if (a.downP) { this.sel = Math.min(GAMES.length - 1, this.sel + COLS); audio.play('blip'); }
      if (a.upP) {
        if (r === 0) { this.row = 0; this.setSel = Math.min(this.setSel, 5); }
        else this.sel -= COLS;
        audio.play('blip');
      }
      this.sel = Math.min(this.sel, GAMES.length - 1);
      if (a.ap) { audio.play('select'); startGame(GAMES[this.sel]); }
      if (a.bp) { audio.play('back'); go(Join); }
    } else {
      const items = this.settingsItems();
      if (a.leftP) { this.setSel = (this.setSel + items.length - 1) % items.length; audio.play('blip'); }
      if (a.rightP) { this.setSel = (this.setSel + 1) % items.length; audio.play('blip'); }
      if (a.downP || a.bp) { this.row = 1; audio.play('blip'); }
      if (a.ap) { items[this.setSel].act(1); audio.play('select'); persist(); }
    }
    if (a.startP && this.row === 1) { audio.play('select'); startGame(GAMES[this.sel]); }
  },
  draw() {
    const p = pal();
    g.clear();
    // header
    g.text('2600', 10, 6, { size: 14, color: p.purple, bold: true });
    g.text('WAYS TO FEEL NOSTALGIC', 52, 9, { size: 10, color: p.fg, bold: true });
    // settings row
    const items = this.settingsItems();
    let x = 10;
    const y = 28;
    items.forEach((it, i) => {
      const w = g.textWidth(it.label, 9) + 14;
      const on = this.row === 0 && this.setSel === i;
      g.rect(x, y, w, 16, on ? p.purple : p.bg2);
      g.text(it.label, x + 7, y + 4, { size: 9, color: on ? p.bg : p.fg });
      x += w + 5;
    });
    // grid
    const gx = 10, gy = 52, cw = 72, ch = 58, gap = 4;
    GAMES.forEach((gm, i) => {
      const c = i % COLS, r = Math.floor(i / COLS);
      const bx = gx + c * (cw + gap), by = gy + r * (ch + gap);
      const on = this.row === 1 && this.sel === i;
      g.rect(bx, by, cw, ch, p.bg2);
      if (on) { g.glow(p.yellow, 10); g.frame(bx, by, cw, ch, p.yellow, 2); g.noGlow(); }
      else g.frame(bx, by, cw, ch, p.line, 1);
      g.sprite(gm.icon, bx + cw / 2, by + 22, 3, iconMap(p, i));
      g.text(gm.title.length > 13 ? gm.title.slice(0, 12) + '…' : gm.title, bx + cw / 2, by + 44, { size: 8, color: on ? p.yellow : p.fg, align: 'center' });
    });
    // info panel
    const gm = GAMES[this.sel];
    const px = 396, py = 52, pw = 234, ph = 244;
    g.rect(px, py, pw, ph, p.bg2);
    g.frame(px, py, pw, ph, p.line);
    g.sprite(gm.icon, px + pw / 2, py + 26, 4, iconMap(p, this.sel));
    g.text(gm.title, px + pw / 2, py + 50, { size: 14, color: p.yellow, align: 'center', bold: true });
    g.text(gm.genre, px + pw / 2, py + 67, { size: 9, color: p.dim, align: 'center' });
    // Pick the largest text size at which the description and controls fit above the best score.
    const tw = pw - 20, room = ph - 84 - 26;
    let fit = null;
    for (const [bs, bl, cs, cl] of [[10, 13, 9, 12], [9, 12, 9, 11], [9, 11, 8, 10], [8, 10, 8, 10]]) {
      const b = wrapLines(gm.blurb, tw, bs), c = wrapLines(gm.controls, tw, cs);
      fit = { b, c, bs, bl, cs, cl };
      if (b.length * bl + 14 + c.length * cl <= room) break;
    }
    let ty = py + 84;
    for (const l of fit.b) { g.text(l, px + 10, ty, { size: fit.bs, color: p.fg }); ty += fit.bl; }
    ty += 4;
    g.text('CONTROLS', px + 10, ty, { size: 8, color: p.dim, bold: true });
    ty += 11;
    for (const l of fit.c) { g.text(l, px + 10, ty, { size: fit.cs, color: p.fg }); ty += fit.cl; }
    const bk = best[gm.id + ':' + settings.diff] || 0;
    g.text('BEST (' + DIFFICULTIES[settings.diff].name + '): ' + bk, px + 10, py + ph - 16, { size: 9, color: p.green, bold: true });
    // footer
    if (toast && toast.t > 0) {
      toast.t -= 1 / 60;
      const lines = wrapLines(toast.text, W - 60, 10);
      const h = lines.length * 13 + 10, ty = H - 24 - h;
      g.rect(20, ty, W - 40, h, p.bg2);
      g.frame(20, ty, W - 40, h, toast.ok === false ? p.red : toast.ok ? p.green : p.yellow);
      lines.forEach((l, i) => g.text(l, W / 2, ty + 6 + i * 13, { size: 10, color: p.fg, align: 'center' }));
    }
    g.text('Arrows / stick: choose   ·   A: play   ·   Up from the top row: settings   ·   B: players', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
  },
};

let game = null;
let currentDef = null;
function startGame(def) {
  currentDef = def;
  const players = playerList();
  game = new def.Game({ players, diff: DIFFICULTIES[settings.diff], pal: pal(), seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  go(Play);
}

const Play = {
  paused: false,
  pauseSel: 0,
  update(dt) {
    const any = input.any();
    if (game.over && game.overT <= 0) { go(Over); return; }
    if (this.paused) {
      if (any.upP) this.pauseSel = (this.pauseSel + 2) % 3;
      if (any.downP) this.pauseSel = (this.pauseSel + 1) % 3;
      if (any.ap) {
        audio.play('select');
        this.paused = false;
        if (this.pauseSel === 1) startGame(currentDef);
        if (this.pauseSel === 2) go(Hub);
      }
      if (any.startP || any.bp) { this.paused = false; }
      return;
    }
    if (any.startP) { this.paused = true; this.pauseSel = 0; audio.play('back'); return; }
    // refresh player input references
    const bot = window.__w2600 && window.__w2600.bot; // test/capture hook
    game.players.forEach((p, i) => { p.input = (bot && bot(i, game, p)) || input.get(slots[i].device); });
    game.step(dt);
  },
  draw() {
    const p = pal();
    g.clear();
    g.save();
    if (game.shake > 0) g.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    game.draw(g);
    game.drawParticles(g);
    g.restore();
    g.noGlow();
    drawHud(p);
    if (game.banner && !this.paused) {
      const s = game.banner.text;
      const w = g.textWidth(s, 16, true) + 30;
      g.alpha(0.85);
      g.rect(W / 2 - w / 2, 150, w, 32, p.bg);
      g.alpha(1);
      g.frame(W / 2 - w / 2, 150, w, 32, p.yellow);
      g.text(s, W / 2, 158, { size: 16, color: p.yellow, align: 'center', bold: true });
    }
    if (this.paused) {
      g.alpha(0.8); g.rect(0, 0, W, H, p.bg); g.alpha(1);
      g.text('PAUSED', W / 2, 100, { size: 24, color: p.fg, align: 'center', bold: true });
      ['Resume', 'Restart', 'Back to the games'].forEach((s, i) => {
        const on = i === this.pauseSel;
        g.text((on ? '> ' : '  ') + s, W / 2, 150 + i * 24, { size: 14, color: on ? p.yellow : p.dim, align: 'center', bold: on });
      });
      wrapText(currentDef.controls, 60, 250, W - 120, 9, p.dim, 13, 'center');
    }
  },
};

function drawHud(p) {
  g.alpha(0.9);
  g.rect(0, 0, W, TOP - 2, p.bg2);
  g.alpha(1);
  g.rect(0, TOP - 2, W, 1, p.line);
  g.text(currentDef.title.toUpperCase(), 8, 5, { size: 10, color: p.purple, bold: true });
  g.text('SCORE ' + game.score, 200, 5, { size: 10, color: p.fg, bold: true });
  let x = 320;
  if (game.showLives) {
    g.text(game.livesLabel + ' ' + Math.max(0, game.lives), x, 5, { size: 10, color: p.red, bold: true });
    x += 90;
  }
  if (game.levelLabel) g.text(game.levelLabel + ' ' + game.level, x, 5, { size: 10, color: p.cyan, bold: true });
  if (game.extra) g.text(game.extra, W - 8, 5, { size: 10, color: p.yellow, align: 'right', bold: true });
  if (input.touchUsed()) {
    g.text('II', W - 24, 30, { size: 14, color: p.dim, bold: true });
  }
}

const Over = {
  enter() {
    const k = currentDef.id + ':' + settings.diff;
    this.isBest = game.score > (best[k] || 0);
    if (this.isBest) { best[k] = game.score; persist(); }
    this.sel = 0;
  },
  update() {
    const a = input.any();
    if (sceneT < 0.5) return;
    if (a.upP || a.downP) this.sel = 1 - this.sel;
    if (a.ap || a.startP) { audio.play('select'); if (this.sel === 0) startGame(currentDef); else go(Hub); }
    if (a.bp) { audio.play('back'); go(Hub); }
  },
  draw() {
    const p = pal();
    g.clear();
    game.draw(g);
    g.alpha(0.82); g.rect(0, 0, W, H, p.bg); g.alpha(1);
    g.text(game.won ? 'YOU MADE IT' : 'GAME OVER', W / 2, 90, { size: 28, color: game.won ? p.green : p.red, align: 'center', bold: true });
    g.text(currentDef.title, W / 2, 128, { size: 12, color: p.dim, align: 'center' });
    g.text('SCORE ' + game.score, W / 2, 156, { size: 18, color: p.fg, align: 'center', bold: true });
    if (this.isBest) g.text('NEW BEST!', W / 2, 182, { size: 12, color: p.yellow, align: 'center', bold: true });
    ['Play again', 'Back to the games'].forEach((s, i) => {
      const on = i === this.sel;
      g.text((on ? '> ' : '  ') + s, W / 2, 220 + i * 24, { size: 14, color: on ? p.yellow : p.dim, align: 'center', bold: on });
    });
  },
};

// ---------- helpers ----------
const PLAYER_SPRITE = [
  '..XXXX..',
  '.XXXXXX.',
  'XXoXXoXX',
  'XXXXXXXX',
  '.XXXXXX.',
  '..X..X..',
  '.XX..XX.',
];

function iconMap(p, i) {
  const keys = ['blue', 'red', 'green', 'yellow', 'purple', 'cyan', 'orange', 'pink'];
  return { X: p[keys[i % keys.length]], o: p.fg, r: p.red, y: p.yellow, g: p.green, b: p.blue, c: p.cyan, d: p.dim };
}

function wrapLines(s, w, size) {
  const out = [];
  let line = '';
  for (const wd of s.split(' ')) {
    const t = line ? line + ' ' + wd : wd;
    if (g.textWidth(t, size) > w && line) { out.push(line); line = wd; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function wrapText(s, x, y, w, size, color, lh, align = 'left') {
  const draw = (t, yy) => g.text(t, align === 'center' ? x + w / 2 : x, yy, { size, color, align });
  const words = s.split(' ');
  let line = '';
  for (const wd of words) {
    const t = line ? line + ' ' + wd : wd;
    if (g.textWidth(t, size) > w && line) {
      draw(line, y);
      y += lh;
      line = wd;
    } else line = t;
  }
  if (line) draw(line, y);
}

const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % H, s: 1 + (i % 3) }));
function drawStars(p) {
  for (const s of stars) {
    const y = (s.y + sceneT * 8 * s.s) % H;
    g.rect(s.x, y, s.s, s.s, s.s === 3 ? p.fg : p.dim);
  }
}

// The desktop app (Electron) exposes a small bridge; in a browser this is undefined.
const DESKTOP = typeof window !== 'undefined' ? window.w2600Desktop : undefined;

let toast = null; // { text, t } short message in the game list
function addToSteam() {
  toast = { text: 'Adding to Steam…', t: 30 };
  DESKTOP.addToSteam().then((r) => {
    toast = { text: r.message, t: 8, ok: ['added', 'updated', 'already'].includes(r.status) };
    audio.play(toast.ok ? 'win' : 'back');
  }, (e) => { toast = { text: 'Could not add to Steam: ' + e.message, t: 8 }; });
}

function toggleFullscreen() {
  if (DESKTOP && DESKTOP.toggleFullscreen) { DESKTOP.toggleFullscreen(); return; }
  const el = document.documentElement;
  if (!document.fullscreenElement) el.requestFullscreen && el.requestFullscreen().catch(() => {});
  else document.exitFullscreen && document.exitFullscreen();
}

function drawTouch(p) {
  if (!input.touchUsed() || scene !== Play) return;
  const t = input.touch;
  g.alpha(0.25);
  if (t.active) {
    g.ring(t.sx * W, t.sy * H, 30, p.fg, 2);
    g.circle(t.x * W, t.y * H, 12, p.fg);
  } else g.ring(90, 290, 30, p.fg, 2);
  g.circle(560, 300, 24, t.a ? p.green : p.fg);
  g.circle(590, 210, 18, t.b ? p.red : p.fg);
  g.alpha(1);
  g.text('A', 560, 300, { size: 12, color: p.bg, align: 'center', base: 'middle', bold: true });
  g.text('B', 590, 210, { size: 10, color: p.bg, align: 'center', base: 'middle', bold: true });
}

// ---------- main loop ----------
let scale = 1, ox = 0, oy = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  scale = Math.min(w / W, h / H);
  ox = (w - W * scale) / 2;
  oy = (h - H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();
input.init(canvas);
['keydown', 'pointerdown', 'touchstart'].forEach((e) => window.addEventListener(e, () => audio.unlock(), { passive: true }));

const STEP = 1 / 60;
let acc = 0, last = performance.now();
function tick(dt) {
  // A lone keyboard player may use every key, except on the join screen where keys mean new players.
  const solo = scene !== Join && scene !== Title && slots.length === 1 && /^k\d$/.test(slots[0].device) ? slots[0].device : null;
  input.poll(solo);
  sceneT += dt;
  scene.update(dt);
  input.anyKey = false;
}
function render() {
  const p = pal();
  g.setPalette(p, settings.glow);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = mix(p.bg, '#000000', 0.35);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);
  ctx.save();
  g.clip(0, 0, W, H);
  scene.draw();
  drawTouch(p);
  ctx.restore();
  g.noGlow();
}
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  if (window.__w2600 && window.__w2600.manual) acc = 0;
  while (acc >= STEP) { tick(STEP); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}
go(Title);
requestAnimationFrame(frame);

// Offline support for the installed web version (the build adds sw.js; skipped elsewhere).
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.W2600_BUILD) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Hooks for automated tests.
window.__w2600 = {
  games: GAMES.map((d) => d.id),
  start(id, devices = ['k1']) {
    slots = devices.map((d) => ({ device: d }));
    startGame(GAMES.find((d) => d.id === id));
  },
  step(frames = 60) { for (let i = 0; i < frames; i++) tick(STEP); render(); },
  get game() { return game; },
  get scene() { return scene === Play ? 'play' : scene === Over ? 'over' : scene === Hub ? 'hub' : scene === Join ? 'join' : 'title'; },
  hub() { if (!slots.length) slots = [{ device: 'k1' }]; go(Hub); },
  setTheme(i) { settings.theme = i; },
  setDiff(i) { settings.diff = i; },
  bot: null, // (playerIndex, game, player) => input state, for screenshots and GIFs
  manual: false, // true stops the real-time loop so captures can step frames exactly
};
