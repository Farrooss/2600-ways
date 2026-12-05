// 2600 Ways to Feel Nostalgic — shell: title, join, hub, settings, pause, game over. GPL-3.0-or-later.
import { Gfx, mix } from './gfx.js';
import { input, deviceLabel } from './input.js';
import { audio } from './audio.js';
import { THEMES, PLAYER_KEYS } from './themes.js';
import { DIFFICULTIES } from './game.js';
import { GAMES } from './games/index.js';
import { makeBot } from './bots.js';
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
const settings = Object.assign({ theme: 0, diff: 2, glow: true, sound: true, volume: 0.5, crt: true, modes: {} }, save.settings || {});
if (!settings.modes) settings.modes = {};
const best = save.best || {};
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ settings, best })); } catch {}
}
const pal = () => THEMES[settings.theme % THEMES.length];
audio.enabled = settings.sound;
audio.setVolume(settings.volume);

// ---------- players ----------
let slots = []; // {device, bot?}: people first, then computer players
const humans = () => slots.filter((s) => !s.bot);
const cpuCount = () => slots.length - humans().length;
// Computer players: add or remove one (the list stays people first, then computers).
function addBot() {
  if (slots.length >= 4 || !humans().length) return false;
  let k = 1; while (slots.some((s) => s.device === 'cpu' + k)) k++;
  slots.push({ device: 'cpu' + k, bot: true });
  return true;
}
function removeBot() {
  for (let i = slots.length - 1; i >= 0; i--) if (slots[i].bot) { slots.splice(i, 1); return true; }
  return false;
}
function addHuman(id) {
  const at = slots.findIndex((s) => s.bot);
  if (slots.length >= 4) { if (at < 0) return false; removeBot(); }
  const i = slots.findIndex((s) => s.bot);
  slots.splice(i < 0 ? slots.length : i, 0, { device: id });
  return true;
}
// Games without a bot (the adventure games) are played by the people only; computer players sit out.
const inPlay = (def = currentDef) => (def && !def.bot && humans().length ? humans() : slots);
const slotLabel = (s) => (s.bot ? 'Computer' : deviceLabel(s.device));
function playerList(only = null) {
  return inPlay().map((s, i) => {
    const key = PLAYER_KEYS[i];
    return { slot: i, device: s.device, bot: !!s.bot, colorKey: key, color: pal()[key], input: s.bot ? input.get('none') : input.get(s.device) };
  }).filter((p) => only === null || p.slot === only);
}

// Modes a game offers besides co-op: 'versus' (at the same time) or 'turns' (one game each, best score wins).
const MODE_INFO = {
  coop: { name: 'Co-op', line: 'Everyone on one team: shared score and lives.' },
  versus: { name: 'Versus', line: '' },
  turns: { name: 'Take turns', line: 'Each player plays a full game in turn. Highest score wins.' },
};
// A game can add extra versus rule sets: def.variants = [{ id, name, line, title? }] become modes 'versus:<id>'
// (title, if given, replaces "Versus: <name>" in menus). The rule set 'split' is split screen (Game.split).
function gameModes(def) {
  return ['coop', ...(def.versus ? ['versus'] : []), ...(def.variants || []).map((v) => 'versus:' + v.id), ...(def.turns ? ['turns'] : [])];
}
const isVersus = (m) => m === 'versus' || m.startsWith('versus:');
const variantOf = (def, m) => (def.variants || []).find((v) => 'versus:' + v.id === m);
function modeName(def, m) {
  const v = variantOf(def, m);
  if (v) return v.title || 'Versus: ' + v.name;
  if (m === 'versus' && def.versusName) return 'Versus: ' + def.versusName;
  return MODE_INFO[m].name;
}
function modeLine(def, m) { const v = variantOf(def, m); return v ? v.line : m === 'versus' ? def.versus : MODE_INFO[m].line; }

// Logical screen position of a touch (fractions of the canvas) and the taps since last frame.
function tapsLogical() {
  return input.takeTaps().map((t) => ({ x: (t.x * window.innerWidth - ox) / scale, y: (t.y * window.innerHeight - oy) / scale }));
}
// Index of the tapped menu line, for menus drawn as centred lines starting at y0, lh apart.
function tappedItem(taps, y0, lh, n) {
  for (const t of taps) {
    if (t.x < W / 2 - 160 || t.x > W / 2 + 160) continue;
    const i = Math.floor((t.y - y0 + 6) / lh);
    if (i >= 0 && i < n) return i;
  }
  return -1;
}

// ---------- scenes ----------
let scene = null;
let sceneT = 0;
function go(s) { scene = s; sceneT = 0; if (s.enter) s.enter(); }

const Title = {
  update() {
    const a = input.any();
    const j = input.joinPresses();
    const tapped = tapsLogical().length > 0;
    if (j.length || a.startP || input.anyKey && a.ap || tapped) {
      audio.unlock();
      audio.play('select');
      if (!slots.length && (j.length || tapped)) slots.push({ device: tapped ? 'touch' : j[0] });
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
    g.text('20 arcade classics for 1-4 players: co-op, versus and take turns', W / 2, 184, { size: 11, color: p.dim, align: 'center' });
    // little parade of icons
    const n = GAMES.length;
    for (let i = 0; i < n; i++) {
      const x = 40 + i * 29.5, y = 232 + Math.sin(sceneT * 2 + i * 0.6) * 5;
      g.sprite(GAMES[i].icon, x, y, 2.5, iconMap(p, i));
    }
    if (Math.floor(sceneT * 2) % 2 === 0)
      g.text(input.touchUsed() ? 'TAP TO START' : 'PRESS  SPACE / ENTER / A  OR TAP  TO START', W / 2, 290, { size: 12, color: p.yellow, align: 'center', bold: true });
    g.text('v' + VERSION + '  ·  GPL-3.0', W - 8, H - 14, { size: 8, color: p.dim, align: 'right' });
  },
};

const Join = {
  enter() { this.cool = 0.2; },
  update(dt) {
    this.cool -= dt;
    for (const id of input.joinPresses()) {
      if (this.cool > 0) break;
      if (!slots.some((s) => s.device === id) && addHuman(id)) audio.play('pick', 1 + slots.length * 0.15);
    }
    // a person who has joined adds a computer player with right, removes one with left
    for (const s of humans()) {
      const d = input.devices[s.device];
      if (!d) continue;
      if (d.rightP && addBot()) audio.play('pick', 1 + slots.length * 0.15);
      if (d.leftP && removeBot()) audio.play('back');
    }
    // touch: tap an empty card to join (or, once joined, to add a computer player); tap a computer's
    // card to remove it and your own to leave; PLAY goes on to the games
    for (const t of tapsLogical()) {
      if (slots.length && Math.abs(t.x - W / 2) < PLAY_BTN.w / 2 && t.y > PLAY_BTN.y - 4 && t.y < PLAY_BTN.y + PLAY_BTN.h + 4) { audio.play('select'); go(Hub); return; }
      const i = Math.floor((t.x - 28) / 150);
      if (i < 0 || i > 3 || t.y < 82 || t.y > 232 || (t.x - 28) % 150 > 134) continue;
      const touchIn = slots.some((s) => s.device === 'touch');
      if (!slots[i]) { if (touchIn ? addBot() : addHuman('touch')) audio.play('pick'); }
      else if (slots[i].bot || slots[i].device === 'touch') { slots.splice(i, 1); if (!humans().length) slots = []; audio.play('back'); }
    }
    if (input.any().backP) { audio.play('back'); slots = []; go(Title); return; }
    for (const id of Object.keys(input.devices)) {
      const s = input.devices[id];
      if (s && s.bp) {
        const i = slots.findIndex((x) => x.device === id);
        if (i >= 0) { slots.splice(i, 1); if (!humans().length) slots = []; audio.play('back'); }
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
    const tch = input.touchUsed();
    g.text(tch ? 'Tap an empty card to join.  Others join with A on their keys or controller.' : 'Press A on your controller or keys to join.  B leaves.  1 to 4 players.', W / 2, 52, { size: 10, color: p.dim, align: 'center' });
    g.text(tch ? (humans().length ? 'Tap an empty card to add a computer player, tap a computer to remove it.' : 'Then you can add computer players.')
      : humans().length ? 'Right: add a computer player  ·  Left: remove one' : 'Join first, then you can add computer players.', W / 2, 66, { size: 9, color: p.cyan, align: 'center' });
    for (let i = 0; i < 4; i++) {
      const x = 28 + i * 150, y = 82, w = 134, h = 150;
      const s = slots[i];
      const col = p[PLAYER_KEYS[i]];
      g.rect(x, y, w, h, p.bg2);
      g.frame(x, y, w, h, s ? col : p.line, s ? 2 : 1);
      g.text('P' + (i + 1), x + w / 2, y + 12, { size: 16, color: s ? col : p.dim, align: 'center', bold: true });
      if (s) {
        g.sprite(s.bot ? CPU_SPRITE : PLAYER_SPRITE, x + w / 2, y + 74, 4, { X: col, o: p.fg });
        g.text(slotLabel(s), x + w / 2, y + 120, { size: 9, color: s.bot ? p.cyan : p.fg, align: 'center' });
        if (s.bot) g.text(DIFFICULTIES[settings.diff].name + ' skill', x + w / 2, y + 134, { size: 8, color: p.dim, align: 'center' });
      } else {
        if (Math.floor(sceneT * 1.5 + i * 0.5) % 2 === 0)
          g.text(!tch ? 'press A' : slots.some((s) => s.device === 'touch') ? 'tap: computer' : 'tap to join', x + w / 2, y + 70, { size: 11, color: p.dim, align: 'center' });
      }
    }
    if (!tch) g.text('Keyboard zones:  WASD+F/G   ·   Arrows+Enter/Shift   ·   IJKL+U/O   ·   Numpad 8456+0/.   ·   or up to 4 gamepads', W / 2, 250, { size: 9, color: p.dim, align: 'center' });
    if (!tch) g.text('Playing alone on a keyboard?  Any arrows/WASD work, Space or Z = A, X = B.', W / 2, 266, { size: 9, color: p.dim, align: 'center' });
    if (input.steamInput) g.text('Steam Input is on: Steam handles the controllers (change their buttons in Steam).', W / 2, 280, { size: 9, color: p.cyan, align: 'center' });
    if (slots.length) {
      const pulse = Math.floor(sceneT * 2) % 2 === 0;
      const nb = cpuCount(), nh = slots.length - nb;
      g.text(nh + (nh === 1 ? ' player' : ' players') + (nb ? ' + ' + nb + ' computer' + (nb > 1 ? 's' : '') : '') + ' ready', W / 2, tch ? 262 : 296, { size: 12, color: p.green, align: 'center', bold: true });
      if (tch) drawButton(p, W / 2 - PLAY_BTN.w / 2, PLAY_BTN.y, PLAY_BTN.w, PLAY_BTN.h, 'PLAY  \u25B6');
      else if (pulse) g.text('P1: press A again (or Esc / Start) to continue', W / 2, 316, { size: 10, color: p.yellow, align: 'center' });
    }
  },
};

// The touch PLAY button on the join screen, and a drawn button for touch menus.
const PLAY_BTN = { w: 180, h: 34, y: 286 };
function drawButton(p, x, y, w, h, label) {
  g.rect(x, y, w, h, p.green);
  g.text(label, x + w / 2, y + h / 2, { size: 14, color: p.bg, align: 'center', base: 'middle', bold: true });
}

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
  picker: null, // { def, modes, sel } while choosing co-op / versus / turns
  enter() { this.picker = null; },
  choose(def) {
    this.tapped = null;
    const modes = gameModes(def);
    if (inPlay(def).length < 2 || modes.length < 2) { startGame(def, 'coop'); return; }
    const last = settings.modes[def.id];
    this.picker = { def, modes, sel: Math.max(0, modes.indexOf(last)) };
  },
  updatePicker(a, taps) {
    const pk = this.picker;
    if (a.upP) { pk.sel = (pk.sel + pk.modes.length - 1) % pk.modes.length; audio.play('blip'); }
    if (a.downP) { pk.sel = (pk.sel + 1) % pk.modes.length; audio.play('blip'); }
    const t = tappedItem(taps, this.pickY(), this.pickH(), pk.modes.length);
    if (t >= 0) pk.sel = t;
    if (a.ap || a.startP || t >= 0) {
      audio.play('select');
      settings.modes[pk.def.id] = pk.modes[pk.sel];
      persist();
      this.picker = null;
      startGame(pk.def, pk.modes[pk.sel]);
      return;
    }
    if (a.bp || a.backP) { audio.play('back'); this.picker = null; }
  },
  // Screen boxes of the settings row (the same sizes draw() uses).
  settingsBoxes() {
    let x = 10;
    return this.settingsItems().map((it) => { const w = g.textWidth(it.label, 9) + 14, r = { x, w }; x += w + 5; return r; });
  },
  playBtn() { return { x: 396, y: 302, w: 234, h: 30 }; },
  pickY() { return this.picker.modes.length > 3 ? 132 : 150; },
  pickH() { return this.picker.modes.length > 3 ? 34 : 40; },
  drawPicker(p) {
    const pk = this.picker;
    g.alpha(0.96); g.rect(0, 0, W, H, p.bg); g.alpha(1);
    g.text(pk.def.title, W / 2, pk.modes.length > 3 ? 70 : 84, { size: 20, color: p.yellow, align: 'center', bold: true });
    g.text('How do you want to play?  (' + inPlay(pk.def).length + ' players)', W / 2, pk.modes.length > 3 ? 100 : 114, { size: 11, color: p.dim, align: 'center' });
    pk.modes.forEach((m, i) => {
      const lh = this.pickH(), on = i === pk.sel, y = this.pickY() + i * lh;
      g.rect(W / 2 - 260, y - 5, 520, lh - 4, on ? p.bg2 : p.bg);
      if (on) g.frame(W / 2 - 260, y - 5, 520, lh - 4, p.yellow, 2);
      g.text(modeName(pk.def, m), W / 2, y, { size: lh < 40 ? 12 : 13, color: on ? p.yellow : p.fg, align: 'center', bold: true });
      g.text(modeLine(pk.def, m), W / 2, y + (lh < 40 ? 14 : 16), { size: 8, color: p.dim, align: 'center' });
    });
    g.text('Up/down: choose   ·   A: play   ·   B: back', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
  },
  settingsItems() {
    return [
      { label: 'Players: ' + humans().length, act: () => go(Join) },
      { label: 'Computer: ' + cpuCount(), act: () => { if (!addBot()) while (removeBot()); } },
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
    const taps = tapsLogical();
    if (this.picker) { this.updatePicker(a, taps); return; }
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
      if (a.ap) { audio.play('select'); this.choose(GAMES[this.sel]); return; }
      if (a.bp || a.backP) { audio.play('back'); go(Join); }
    }
    // Touch: tap a game to select it, tap it again (or PLAY under the info panel) to play; tap a setting.
    for (const t of taps) {
      const c = Math.floor((t.x - 10) / 76), r = Math.floor((t.y - 52) / 62), i = r * COLS + c;
      if (c >= 0 && c < COLS && r >= 0 && t.x <= 390 && i < GAMES.length) {
        if (i === this.sel && this.row === 1 && this.tapped === i) { audio.play('select'); this.choose(GAMES[i]); return; }
        this.sel = i; this.row = 1; this.tapped = i; audio.play('blip'); continue;
      }
      const b = this.playBtn();
      if (t.x > b.x && t.x < b.x + b.w && t.y > b.y - 4 && t.y < b.y + b.h + 4) { audio.play('select'); this.choose(GAMES[this.sel]); return; }
      const hit = this.settingsBoxes().findIndex((r) => t.x > r.x && t.x < r.x + r.w && t.y > 24 && t.y < 48);
      if (hit >= 0) { const it = this.settingsItems()[hit]; this.row = 1; it.act(1); audio.play('select'); persist(); return; }
    }
    if (this.row !== 1) {
      const items = this.settingsItems();
      if (a.leftP) { this.setSel = (this.setSel + items.length - 1) % items.length; audio.play('blip'); }
      if (a.rightP) { this.setSel = (this.setSel + 1) % items.length; audio.play('blip'); }
      if (a.downP || a.bp) { this.row = 1; audio.play('blip'); }
      if (a.ap) { items[this.setSel].act(1); audio.play('select'); persist(); }
    }
    if (a.startP && this.row === 1) { audio.play('select'); this.choose(GAMES[this.sel]); }
  },
  draw() {
    const p = pal();
    g.clear();
    // header
    const hx = input.touchUsed() ? 36 : 10; // room for the touch back button
    g.text('2600', hx, 6, { size: 14, color: p.purple, bold: true });
    g.text('WAYS TO FEEL NOSTALGIC', hx + 42, 9, { size: 10, color: p.fg, bold: true });
    // settings row
    const items = this.settingsItems();
    const y = 28;
    this.settingsBoxes().forEach((r, i) => {
      const on = this.row === 0 && this.setSel === i;
      g.rect(r.x, y, r.w, 16, on ? p.purple : p.bg2);
      g.text(items[i].label, r.x + 7, y + 4, { size: 9, color: on ? p.bg : p.fg });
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
    const tw = pw - 20, room = ph - 84 - 53;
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
    const nv = (gm.variants || []).filter((v) => !v.title).length;
    const own = (gm.variants || []).filter((v) => v.title).map((v) => v.title);
    g.text('MODES: ' + [...gameModes(gm).filter((m) => !m.startsWith('versus:')).map((m) => MODE_INFO[m].name + (m === 'versus' && nv ? ' (' + (nv + 1) + ' kinds)' : '')), ...own].join('  ·  '), px + 10, py + ph - 30, { size: 8, color: p.cyan, bold: true });
    g.text(gm.bot ? 'COMPUTER PLAYERS: yes' : 'COMPUTER PLAYERS: none, people only', px + 10, py + ph - 43, { size: 8, color: gm.bot || !cpuCount() ? p.dim : p.orange, bold: true });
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
    if (input.touchUsed()) {
      const b = this.playBtn();
      drawButton(p, b.x, b.y, b.w, b.h, 'PLAY  \u25B6');
      g.text('Tap a game to choose it (tap again, or PLAY, to start)  ·  tap a setting to change it', 10, H - 16, { size: 9, color: p.dim });
    } else g.text('Arrows / stick: choose   ·   A: play   ·   Up from the top row: settings   ·   B: players', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
    if (this.picker) this.drawPicker(p);
  },
};

let game = null;
let currentDef = null;
// The current match: mode, and for 'turns' whose turn it is and the scores so far.
let match = { mode: 'coop', turn: 0, results: [] };
function startGame(def, mode = match.mode) {
  currentDef = def;
  if (mode !== 'coop' && inPlay(def).length < 2) mode = 'coop';
  match = { mode, turn: 0, results: [] };
  if (mode === 'turns') { go(Turn); return; }
  newGame();
  go(Play);
}
let brains = {}; // slot -> computer player driver
function newGame() {
  const players = match.mode === 'turns' ? playerList(match.turn) : playerList();
  brains = {};
  for (const p of players) if (p.bot) brains[p.slot] = makeBot(currentDef, settings.diff, (Date.now() + p.slot * 7919) >>> 0);
  game = new currentDef.Game({ players, mode: match.mode, diff: DIFFICULTIES[settings.diff], pal: pal(), seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
}
function recordBest(score) {
  const k = currentDef.id + ':' + settings.diff;
  if (score > (best[k] || 0)) { best[k] = score; persist(); return true; }
  return false;
}

// Between turns: shows whose turn is next and the scores so far.
const Turn = {
  update() {
    const a = input.any();
    const taps = tapsLogical();
    if (sceneT < 0.4) return;
    const cpu = slots[match.turn] && slots[match.turn].bot;
    if ((cpu && sceneT > 1.6) || a.ap || a.startP || taps.some((t) => t.y > 60)) { audio.play('select'); newGame(); go(Play); }
    else if (a.bp || a.backP) { audio.play('back'); go(Hub); }
  },
  draw() {
    const p = pal(), i = match.turn, col = p[PLAYER_KEYS[i]];
    g.clear();
    drawStars(p);
    g.text(currentDef.title.toUpperCase() + '  ·  TAKE TURNS', W / 2, 40, { size: 12, color: p.dim, align: 'center', bold: true });
    g.glow(col, 12);
    g.text('P' + (i + 1) + "'S TURN", W / 2, 80, { size: 30, color: col, align: 'center', bold: true });
    g.noGlow();
    g.text(slotLabel(slots[i]), W / 2, 122, { size: 10, color: p.dim, align: 'center' });
    inPlay().forEach((s, j) => {
      const r = match.results.find((x) => x.slot === j);
      const c = p[PLAYER_KEYS[j]];
      g.text('P' + (j + 1), W / 2 - 90, 160 + j * 22, { size: 12, color: c, bold: true });
      g.text(r ? r.score + ' pts' : j === i ? 'up now' : 'waiting', W / 2 + 90, 160 + j * 22, { size: 12, color: r ? p.fg : p.dim, align: 'right', bold: !!r });
    });
    if (slots[i].bot) g.text('The computer plays this turn. Watch, or press A to start it now.', W / 2, 270, { size: 12, color: p.cyan, align: 'center', bold: true });
    else if (Math.floor(sceneT * 2) % 2 === 0) g.text('Hand over the controls, then press A to start', W / 2, 270, { size: 12, color: p.yellow, align: 'center', bold: true });
    g.text('B: back to the games', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
  },
};

const Play = {
  paused: false,
  pauseSel: 0,
  update(dt) {
    const any = input.any();
    const taps = tapsLogical();
    if (game.over && game.overT <= 0) { go(Over); return; }
    if (this.paused) {
      if (any.upP) this.pauseSel = (this.pauseSel + 2) % 3;
      if (any.downP) this.pauseSel = (this.pauseSel + 1) % 3;
      const t = tappedItem(taps, 150, 24, 3);
      if (any.backP && this.pauseSel === 2) { audio.play('select'); this.paused = false; go(Hub); return; }
      if (any.backP) { this.pauseSel = 2; audio.play('blip'); return; }
      if (any.ap || t >= 0) {
        if (t >= 0) this.pauseSel = t;
        audio.play('select');
        this.paused = false;
        if (this.pauseSel === 1) { newGame(); this.paused = false; }
        if (this.pauseSel === 2) go(Hub);
        return;
      }
      if (any.startP || any.bp) { this.paused = false; }
      return;
    }
    if (any.startP) { this.paused = true; this.pauseSel = 0; audio.play('back'); return; }
    // Touch back button: pause with "Back to the games" selected; tap it again to leave.
    if (any.backP) { this.paused = true; this.pauseSel = 2; audio.play('back'); return; }
    // refresh player input references
    const bot = window.__w2600 && window.__w2600.bot; // test/capture hook
    game.players.forEach((p, i) => { p.input = (bot && bot(i, game, p)) || (brains[p.slot] ? brains[p.slot].think(game, p) : input.get(slots[p.slot].device)); });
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
      if (isVersus(match.mode)) wrapText(modeName(currentDef, match.mode).toUpperCase().replace('VERSUS: ', 'VERSUS, ') + ': ' + modeLine(currentDef, match.mode), 60, 300, W - 120, 9, p.cyan, 13, 'center');
      if (match.mode === 'turns') g.text("TAKE TURNS: P" + (match.turn + 1) + "'s game", W / 2, 300, { size: 9, color: p.cyan, align: 'center' });
    }
  },
};

function drawHud(p) {
  g.alpha(0.9);
  g.rect(0, 0, W, TOP - 2, p.bg2);
  g.alpha(1);
  g.rect(0, TOP - 2, W, 1, p.line);
  g.text(currentDef.title.toUpperCase(), 8, 5, { size: 10, color: p.purple, bold: true });
  if (game.versus) { drawVersusHud(p); return; }
  if (match.mode === 'turns') {
    const col = p[PLAYER_KEYS[match.turn]];
    g.text('P' + (match.turn + 1), 160, 5, { size: 10, color: col, bold: true });
  }
  g.text('SCORE ' + game.score, 200, 5, { size: 10, color: p.fg, bold: true });
  let x = 320;
  if (game.showLives) {
    g.text(game.livesLabel + ' ' + Math.max(0, game.lives), x, 5, { size: 10, color: p.red, bold: true });
    x += 90;
  }
  if (game.levelLabel) g.text(game.levelLabel + ' ' + game.level, x, 5, { size: 10, color: p.cyan, bold: true });
  if (game.extra) g.text(game.extra, W - 8, 5, { size: 10, color: p.yellow, align: 'right', bold: true });
}

// Versus: one coloured score (and lives) per player instead of the team score.
function drawVersusHud(p) {
  const x0 = 16 + g.textWidth(currentDef.title.toUpperCase(), 10, true);
  const ew = game.extra ? g.textWidth(game.extra, 10, true) + 16 : 0;
  const per = Math.min(96, (W - 8 - ew - x0) / game.n);
  game.players.forEach((q, i) => {
    const x = x0 + i * per;
    const lives = game.showLives && q.lives !== Infinity ? ' ' + (q.out ? 'OUT' : '\u2665' + Math.max(0, q.lives)) : '';
    const label = (game.vsLabel ? game.vsLabel(q) : 'P' + (i + 1) + ' ' + q.score) + lives;
    g.text(label, x, 5, { size: per < 80 ? 9 : 10, color: q.out ? p.dim : q.color, bold: true });
  });
  if (game.extra) g.text(game.extra, W - 8, 5, { size: 10, color: p.yellow, align: 'right', bold: true });
}

const Over = {
  enter() {
    this.sel = 0;
    this.isBest = false;
    this.result = null;
    if (isVersus(match.mode) && game.versus) this.result = game.standings();
    else if (match.mode === 'turns') {
      match.results.push({ slot: match.turn, score: game.score, level: game.level });
      this.isBest = !slots[match.turn].bot && recordBest(game.score);
      if (match.results.length < inPlay().length) { match.turn++; this.next = true; go(Turn); return; }
      this.result = turnsResult();
    } else this.isBest = recordBest(game.score);
  },
  menuY() { return this.result ? 286 : 220; },
  update() {
    const a = input.any();
    const taps = tapsLogical();
    if (sceneT < 0.5) return;
    if (a.upP || a.downP) this.sel = 1 - this.sel;
    const t = tappedItem(taps, this.menuY(), 24, 2);
    if (t >= 0) this.sel = t;
    if (a.ap || a.startP || t >= 0) { audio.play('select'); if (this.sel === 0) startGame(currentDef, match.mode); else go(Hub); }
    if (a.bp || a.backP) { audio.play('back'); go(Hub); }
  },
  draw() {
    const p = pal();
    g.clear();
    game.draw(g);
    g.alpha(this.result ? 0.92 : 0.82); g.rect(0, 0, W, H, p.bg); g.alpha(1);
    if (this.result) {
      const r = this.result;
      g.glow(r.color, 12);
      g.text(r.title, W / 2, 60, { size: 28, color: r.color, align: 'center', bold: true });
      g.noGlow();
      g.text(currentDef.title + '  ·  ' + modeName(currentDef, match.mode), W / 2, 98, { size: 12, color: p.dim, align: 'center' });
      r.rows.forEach((row, i) => {
        const y = 128 + i * 24;
        g.text((i + 1) + '.', W / 2 - 130, y, { size: 13, color: p.dim, bold: true });
        g.text('P' + (row.p.i + 1) + (slots[row.p.i] && slots[row.p.i].bot ? ' (CPU)' : ''), W / 2 - 100, y, { size: 13, color: row.p.color, bold: true });
        g.text(row.text, W / 2 + 130, y, { size: 13, color: row.win ? p.yellow : p.fg, align: 'right', bold: row.win });
      });
      if (this.isBest) g.text('NEW BEST!', W / 2, 252, { size: 11, color: p.yellow, align: 'center', bold: true });
    } else {
      g.text(game.won ? 'YOU MADE IT' : 'GAME OVER', W / 2, 90, { size: 28, color: game.won ? p.green : p.red, align: 'center', bold: true });
      g.text(currentDef.title, W / 2, 128, { size: 12, color: p.dim, align: 'center' });
      g.text('SCORE ' + game.score, W / 2, 156, { size: 18, color: p.fg, align: 'center', bold: true });
      if (this.isBest) g.text('NEW BEST!', W / 2, 182, { size: 12, color: p.yellow, align: 'center', bold: true });
    }
    ['Play again', 'Back to the games'].forEach((s, i) => {
      const on = i === this.sel;
      g.text((on ? '> ' : '  ') + s, W / 2, this.menuY() + i * 24, { size: 14, color: on ? p.yellow : p.dim, align: 'center', bold: on });
    });
  },
};

function turnsResult() {
  const rows = [...match.results].sort((a, b) => b.score - a.score);
  const top = rows[0].score, winners = rows.filter((r) => r.score === top);
  const P = pal(), who = (r) => ({ i: r.slot, color: P[PLAYER_KEYS[r.slot]] });
  return {
    title: winners.length > 1 ? 'DRAW' : 'P' + (winners[0].slot + 1) + ' WINS',
    color: winners.length > 1 ? P.fg : P[PLAYER_KEYS[winners[0].slot]],
    rows: rows.map((r) => ({ p: who(r), text: r.score + ' pts', win: r.score === top })),
  };
}

// ---------- helpers ----------
const CPU_SPRITE = ['..XXXX..', '.XXXXXX.', 'XXoXXoXX', 'XXXXXXXX', 'XoXoXoXX', '.XXXXXX.', '..X..X..', '.XX..XX.'];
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
  if (!input.touchUsed() || scene === Title) return;
  // Back button, top left (in game: opens the pause menu on "Back to the games").
  {
    const y = scene === Play ? 38 : 14;
    g.alpha(0.35);
    g.circle(18, y, 12, input.touch.back ? p.yellow : p.fg);
    g.alpha(1);
    g.poly([12, y, 20, y - 6, 20, y + 6], p.bg);
  }
  if (scene !== Play) return;
  g.text('II', W - 24, 30, { size: 14, color: p.dim, bold: true });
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
  const hs = humans();
  const solo = scene !== Join && scene !== Title && hs.length === 1 && /^k\d$/.test(hs[0].device) ? hs[0].device : null;
  input.touch.pad = scene === Play && !Play.paused && !!game && !game.over;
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
  start(id, devices = ['k1'], mode = 'coop') {
    slots = devices.map((d) => ({ device: d, ...(/^cpu/.test(d) ? { bot: true } : {}) }));
    startGame(GAMES.find((d) => d.id === id), mode);
  },
  get match() { return match; },
  get slots() { return slots; },
  modes: Object.fromEntries(GAMES.map((d) => [d.id, gameModes(d)])),
  bots: GAMES.filter((d) => d.bot).map((d) => d.id), // games with computer players
  pick(id) { Hub.sel = GAMES.findIndex((d) => d.id === id); Hub.row = 1; Hub.choose(GAMES[Hub.sel]); },
  step(frames = 60) { for (let i = 0; i < frames; i++) tick(STEP); render(); },
  get game() { return game; },
  get scene() { return scene === Play ? (Play.paused ? 'paused' : 'play') : scene === Over ? 'over' : scene === Turn ? 'turn' : scene === Hub ? (Hub.picker ? 'picker' : 'hub') : scene === Join ? 'join' : 'title'; },
  hub() { if (!slots.length) slots = [{ device: 'k1' }]; go(Hub); },
  setTheme(i) { settings.theme = i; },
  setDiff(i) { settings.diff = i; },
  bot: null, // (playerIndex, game, player) => input state, for screenshots and GIFs
  manual: false, // true stops the real-time loop so captures can step frames exactly
};
