// 2600 Ways to Feel Nostalgic — shell: title, join, hub, settings, pause, game over. GPL-3.0-or-later.
import { Gfx, mix, playerGap, FOE_GAP } from './gfx.js';
import { input, deviceLabel } from './input.js';
import { audio } from './audio.js';
import { THEMES, PLAYER_KEYS } from './themes.js';
import { DIFFICULTIES } from './game.js';
import { GAMES, ARCHIVED, ALL_GAMES } from './games/index.js';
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
const settings = Object.assign({ theme: 0, diff: 2, glow: true, sound: true, music: true, volume: 0.5, crt: true, screensaver: true, modes: {} }, save.settings || {});
if (!settings.modes) settings.modes = {};
const best = save.best || {};
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ settings, best })); } catch {}
}
const pal = () => THEMES[settings.theme % THEMES.length];
audio.enabled = settings.sound; // sound effects
audio.musicOn = settings.music;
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
  coop: { name: 'Co-op', line: 'Everyone on one team: shared score and lives.', short: 'One team: shared score and lives.' },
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
// One short sentence for the mode picker (def.versusShort and a variant's short, else the full rules).
function modeShort(def, m) { const v = variantOf(def, m); return (v ? v.short : m === 'versus' ? def.versusShort : MODE_INFO[m].short) || modeLine(def, m); }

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

// Drag control: a game that declares `touchDrag` is played by dragging (the player's own buckets,
// paddle...) when the only person playing uses the touchscreen. The on-screen stick and buttons go away.
const dragPlay = () => scene === Play && !!game && !!currentDef && !!currentDef.touchDrag
  && humans().length === 1 && (humans()[0].device === 'touch' || input.touchUsed()); // also a controller player who touches the screen
function touchesLogical() {
  return input.touch.points.filter((t) => !(t.y < 0.12 && (t.x < 0.12 || t.x > 0.88)))
    .map((t) => ({ id: t.id, x: (t.x * window.innerWidth - ox) / scale, y: (t.y * window.innerHeight - oy) / scale }));
}

// B on a gamepad, which has no Esc key: on the title and an empty join screen it steps back like Esc.
const padBackP = () => Object.keys(input.devices).some((id) => id.startsWith('gp') && input.devices[id] && input.devices[id].bp);

// ---------- scenes ----------
let scene = null;
let sceneT = 0;
function go(s) { scene = s; sceneT = 0; if (s.enter) s.enter(); }

const Title = {
  update() {
    const a = input.any();
    if (a.escP || (padBackP() && CAN_QUIT())) { askQuit(); return; }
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
    g.text('2600', W / 2, 70, { size: 72, color: p.title || p.purple, align: 'center', bold: true });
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
    g.text('H: controls' + (CAN_QUIT() ? '   ·   Esc / B: quit' : ''), 8, H - 14, { size: 8, color: p.dim });
    g.text('v' + VERSION + '  ·  GPL-3.0', W - 8, H - 14, { size: 8, color: p.dim, align: 'right' });
  },
};

const Join = {
  enter() { this.cool = 0.2; },
  update(dt) {
    this.cool -= dt;
    for (const id of input.joinPresses((o) => slots.some((s) => s.device === o))) {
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
    const ja = input.any();
    // Esc steps back: where the app can close itself (desktop, Android) it asks to quit, keeping the
    // players if you keep playing; a web page first clears the players, then goes to the title.
    if (ja.escP) {
      if (CAN_QUIT()) askQuit();
      else if (slots.length) { audio.play('back'); slots = []; this.cool = 0.2; }
      else { audio.play('back'); go(Title); }
      return;
    }
    if (ja.backP) {
      if (CAN_QUIT()) { askQuit(); return; }
      audio.play('back'); slots = []; go(Title); return;
    }
    for (const id of Object.keys(input.devices)) {
      const s = input.devices[id];
      if (s && s.bp) {
        const i = slots.findIndex((x) => x.device === id);
        const alone = i >= 0 && humans().length === 1;
        // B steps back like Esc: the last person's B (or a gamepad's B with nobody joined) asks to quit
        // where the app can close; otherwise B leaves, and with nobody joined goes to the title.
        if (CAN_QUIT() && (alone || (i < 0 && !slots.length && id.startsWith('gp')))) { askQuit(); return; }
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
    if (!tch) g.text(CAN_QUIT() ? 'Esc / B: quit' : slots.length ? 'Esc: clear the players' : 'Esc / B: back to the title', W - 8, H - 14, { size: 8, color: p.dim, align: 'right' });
    if (input.steamInput) g.text('Steam Input is on: Steam handles the controllers (change their buttons in Steam).', W / 2, 280, { size: 9, color: p.cyan, align: 'center' });
    if (slots.length) {
      const pulse = Math.floor(sceneT * 2) % 2 === 0;
      const nb = cpuCount(), nh = slots.length - nb;
      g.text(nh + (nh === 1 ? ' player' : ' players') + (nb ? ' + ' + nb + ' computer' + (nb > 1 ? 's' : '') : '') + ' ready', W / 2, tch ? 262 : 296, { size: 12, color: p.green, align: 'center', bold: true });
      if (tch) drawButton(p, W / 2 - PLAY_BTN.w / 2, PLAY_BTN.y, PLAY_BTN.w, PLAY_BTN.h, 'PLAY  \u25B6');
      else if (pulse) g.text('P1: press A again (or Start) to continue', W / 2, 316, { size: 10, color: p.yellow, align: 'center' });
    }
  },
};

// The game list's live preview (also the touch play button), in screen pixels: a 640x338 game
// scene (below the HUD) at 218 px wide.
const PREVIEW = { x: 404, y: 58, w: 218, h: Math.round(218 * (360 - 22) / 640) };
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
// Grid rows: four rows of 62 px; with more than 20 games they squeeze to fit five rows above the hint line.
const ROW_H = () => (Math.ceil(Hub.list().length / COLS) > 4 ? 56 : 62);
const Hub = {
  sel: 0,
  row: 1, // 0 = header buttons (OPTIONS, Quit), 1 = grid
  setSel: 0,
  archive: false, // true while the list shows the archived games
  list() { return this.archive ? ARCHIVED : GAMES; },
  // Switch between the main list and the archive (the selection starts at the first game).
  openArchive(on) { this.archive = on && ARCHIVED.length > 0; this.sel = 0; this.row = 1; this.pv = null; audio.play(on ? 'select' : 'back'); },
  picker: null, // { def, modes, sel } while choosing co-op / versus / turns
  enter() { this.picker = null; series = null; }, // back in the game list: a new match starts at round 1
  choose(def) {
    this.tapped = null;
    const modes = gameModes(def);
    if (inPlay(def).length < 2 || modes.length < 2) { startGame(def, 'coop'); return; }
    if (def.pickFirst && modes.includes(def.pickFirst)) modes.unshift(...modes.splice(modes.indexOf(def.pickFirst), 1)); // e.g. Maze Dash's race first
    const last = settings.modes[def.id];
    this.picker = { def, modes, sel: Math.max(0, modes.indexOf(last)) };
  },
  updatePicker(a, taps) {
    const pk = this.picker, n = pk.modes.length, cells = this.pickCells();
    let t = -1;
    if (cells) {
      if (a.upP) { pk.sel = pk.sel >= 2 ? pk.sel - 2 : (n - 1 - ((n - 1 - pk.sel) % 2)); audio.play('blip'); } // top row wraps to the bottom
      if (a.downP) { pk.sel = pk.sel + 2 < n ? pk.sel + 2 : pk.sel % 2; audio.play('blip'); }
      if (a.leftP || a.rightP) { pk.sel = pk.sel % 2 ? pk.sel - 1 : Math.min(n - 1, pk.sel + 1); audio.play('blip'); }
      for (const tp of taps) { const i = cells.findIndex((c) => tp.x > c.x && tp.x < c.x + c.w && tp.y > c.y && tp.y < c.y + c.h); if (i >= 0) t = i; }
    } else {
      if (a.upP) { pk.sel = (pk.sel + n - 1) % n; audio.play('blip'); }
      if (a.downP) { pk.sel = (pk.sel + 1) % n; audio.play('blip'); }
      t = tappedItem(taps, this.pickY(), this.pickH(), n);
    }
    if (t >= 0) pk.sel = t;
    if (a.ap || a.startP || t >= 0) {
      audio.play('select');
      settings.modes[pk.def.id] = pk.modes[pk.sel];
      persist();
      this.picker = null;
      startGame(pk.def, pk.modes[pk.sel]);
      return;
    }
    if (a.bp || a.backP || a.escP) { audio.play('back'); this.picker = null; }
  },
  // The header's buttons (the same boxes draw() uses): OPTIONS, and Quit in the apps that can close.
  headButtons() {
    const q = CAN_QUIT(), ow = 64, ox = W - 8 - (q ? 58 : 0) - ow, aw = 64;
    const arch = ARCHIVED.length ? [{ x: ox - 6 - aw, y: 10, w: aw, h: 20, id: 'archive' }] : [];
    return [...arch, { x: ox, y: 10, w: ow, h: 20, id: 'options' }, ...(q ? [{ x: W - 60, y: 10, w: 52, h: 20, id: 'quit' }] : [])];
  },
  optIdx() { return this.headButtons().findIndex((b) => b.id === 'options'); },
  playBtn() { return PREVIEW; },
  // The live preview: the selected game playing itself, silently, in the info panel. Computer
  // players drive it; the people-only games get a wandering demo player instead.
  // hold: the object that keeps the demo (the game list, or the options screen's theme preview)
  stepPreview(def = this.list()[this.sel], hold = this) {
    let v = hold.pv;
    if (!v || v.def !== def || v.theme !== settings.theme || v.game.over || v.game.t > 45) {
      const P = pal();
      const players = [0, 1].map((i) => ({ slot: i, device: 'demo', bot: true, colorKey: PLAYER_KEYS[i], color: P[PLAYER_KEYS[i]], input: input.get('none') }));
      const game = new def.Game({ players, mode: 'coop', diff: DIFFICULTIES[2], pal: P, seed: (Math.random() * 1e9) >>> 0 });
      game.sfx = () => {};
      v = hold.pv = { def, game, theme: settings.theme, brains: players.map((q, i) => makeBot(def, 3, 77 + i * 7919)), demo: [{}, {}] };
    }
    const gm = v.game;
    gm.players.forEach((q, i) => {
      if (def.bot) { q.input = v.brains[i].think(gm, q); return; }
      const d = v.demo[i];
      if (!(d.t > gm.t)) { d.t = gm.t + 0.5 + Math.random(); d.x = Math.random() < 0.6 ? 1 : Math.round(Math.random() * 2 - 1); d.y = Math.round(Math.random() * 2 - 1); } // both mostly head right, so screen-flip games don't bounce between rooms
      const a = Math.random() < 0.08;
      q.input = { x: d.x, y: d.y, a, ap: a, b: false, bp: false, left: d.x < 0, right: d.x > 0, up: d.y < 0, down: d.y > 0, leftP: false, rightP: false, upP: false, downP: false, start: false, startP: false };
    });
    gm.step(1 / 60);
  },
  drawPreview(p, R = PREVIEW, hold = this, def = this.list()[this.sel]) {
    const v = hold.pv;
    g.rect(R.x, R.y, R.w, R.h, p.bg);
    if (v && v.def === def) {
      const s = R.w / W;
      g.save();
      g.clip(R.x, R.y, R.w, R.h);
      g.translate(R.x, R.y - TOP * s);
      g.scale(s);
      v.game.draw(g);
      v.game.drawParticles(g);
      g.restore();
      g.noGlow(); g.alpha(1);
    }
    g.frame(R.x, R.y, R.w, R.h, p.line);
    if (hold === this && input.touchUsed()) {
      g.alpha(0.55); g.circle(R.x + R.w / 2, R.y + R.h / 2, 18, p.bg); g.alpha(1);
      g.poly([R.x + R.w / 2 - 6, R.y + R.h / 2 - 10, R.x + R.w / 2 + 10, R.y + R.h / 2, R.x + R.w / 2 - 6, R.y + R.h / 2 + 10], p.fg);
    }
  },
  pickY() { return this.picker.modes.length > 3 ? 132 : 150; },
  pickH() { return this.picker.modes.length > 3 ? 34 : 40; },
  // With more than four modes the picker is two columns of boxes, row by row (left/right and up/down move).
  pickCells() {
    const n = this.picker.modes.length;
    if (n <= 4) return null;
    const cw = 250, ch = 44, gap = 8, x0 = W / 2 - cw - gap / 2, y0 = 122;
    return this.picker.modes.map((m, i) => ({ x: x0 + (i % 2) * (cw + gap), y: y0 + Math.floor(i / 2) * (ch + gap), w: cw, h: ch }));
  },
  drawPicker(p) {
    const pk = this.picker;
    g.alpha(0.96); fillScreen(p.bg); g.alpha(1);
    g.text(pk.def.title, W / 2, pk.modes.length > 3 ? 70 : 84, { size: 20, color: p.yellow, align: 'center', bold: true });
    g.text('How do you want to play?  (' + inPlay(pk.def).length + ' players)', W / 2, pk.modes.length > 3 ? 100 : 114, { size: 11, color: p.dim, align: 'center' });
    const cells = this.pickCells();
    if (cells) {
      pk.modes.forEach((m, i) => {
        const c = cells[i], on = i === pk.sel;
        g.rect(c.x, c.y, c.w, c.h, p.bg2);
        g.frame(c.x, c.y, c.w, c.h, on ? p.yellow : p.line, on ? 2 : 1);
        const ix = pk.def.pickIcon ? 66 : 10; // a picture of the mode on the left, when the game draws one
        if (pk.def.pickIcon) pk.def.pickIcon(g, m, c.x + 5, c.y + 5, 54, c.h - 10, p, sceneT);
        g.text(modeName(pk.def, m).replace('Versus: ', ''), c.x + ix, c.y + 9, { size: 12, color: on ? p.yellow : p.fg, bold: true });
        g.text(m === 'coop' ? 'TEAM' : m === 'turns' ? 'TURNS' : 'VERSUS', c.x + c.w - 6, c.y + 5, { size: 8, color: m === 'coop' ? p.green : p.cyan, align: 'right', bold: true });
        g.text(modeShort(pk.def, m), c.x + ix, c.y + 28, { size: 8, color: on ? p.fg : p.dim });
      });
      g.text('Arrows: choose   ·   A: play   ·   B: back', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
      return;
    }
    pk.modes.forEach((m, i) => {
      const lh = this.pickH(), on = i === pk.sel, y = this.pickY() + i * lh;
      g.rect(W / 2 - 260, y - 5, 520, lh - 4, on ? p.bg2 : p.bg);
      if (on) g.frame(W / 2 - 260, y - 5, 520, lh - 4, p.yellow, 2);
      g.text(modeName(pk.def, m), W / 2, y, { size: lh < 40 ? 12 : 13, color: on ? p.yellow : p.fg, align: 'center', bold: true });
      g.text(modeShort(pk.def, m), W / 2, y + (lh < 40 ? 14 : 16), { size: 8, color: p.dim, align: 'center' });
    });
    g.text('Up/down: choose   ·   A: play   ·   B: back', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
  },
  update() {
    const a = input.any();
    const taps = tapsLogical();
    this.stepPreview();
    if (this.picker) { this.updatePicker(a, taps); return; }
    const onGames = this.row === 1; // one press moves one step: up from the games stops on OPTIONS
    // Esc: back to the players (Esc there clears them, then asks to quit); in the archive, back to the main list
    if (a.escP) { if (this.archive) { this.openArchive(false); return; } audio.play('back'); go(Join); return; }
    const hb = this.headButtons();
    const GL = this.list();
    for (const t of taps) {
      const b = hb.find((r) => t.x > r.x - 2 && t.x < r.x + r.w + 2 && t.y < r.y + r.h + 4);
      if (b && b.id === 'quit') { askQuit(); return; }
      if (b && b.id === 'archive') { this.openArchive(!this.archive); return; }
      if (b) { this.row = 0; this.setSel = hb.indexOf(b); Opts.open(Hub); return; }
    }
    if (this.row === 1) {
      const c = this.sel % COLS, r = Math.floor(this.sel / COLS);
      if (a.leftP) { this.sel = r * COLS + ((c + COLS - 1) % COLS); audio.play('blip'); }
      if (a.rightP) { this.sel = r * COLS + ((c + 1) % COLS); audio.play('blip'); }
      if (a.downP) { this.sel = Math.min(GL.length - 1, this.sel + COLS); audio.play('blip'); }
      if (a.upP) {
        if (r === 0) { this.row = 0; this.setSel = this.optIdx(); }
        else this.sel -= COLS;
        audio.play('blip');
      }
      this.sel = Math.min(this.sel, GL.length - 1);
      if (a.ap) { audio.play('select'); this.choose(GL[this.sel]); return; }
      if (a.bp || a.backP) { if (this.archive) { this.openArchive(false); return; } audio.play('back'); go(Join); }
    }
    // Touch: tap a game to select it, tap it again (or PLAY under the info panel) to play.
    for (const t of taps) {
      const c = Math.floor((t.x - 10) / 76), r = Math.floor((t.y - 52) / ROW_H()), i = r * COLS + c;
      if (c >= 0 && c < COLS && r >= 0 && t.x <= 390 && i < GL.length) {
        if (i === this.sel && this.row === 1 && this.tapped === i) { audio.play('select'); this.choose(GL[i]); return; }
        this.sel = i; this.row = 1; this.tapped = i; audio.play('blip'); continue;
      }
      const b = this.playBtn();
      if (t.x > b.x && t.x < b.x + b.w && t.y > b.y - 4 && t.y < b.y + b.h + 4) { audio.play('select'); this.choose(GL[this.sel]); return; }
    }
    if (this.row !== 1 && !onGames) {
      // The header: OPTIONS, then (in the apps) Quit to its right.
      const n = hb.length;
      if (this.setSel >= n) this.setSel = n - 1;
      if (a.leftP) { this.setSel = (this.setSel + n - 1) % n; audio.play('blip'); }
      if (a.rightP) { this.setSel = (this.setSel + 1) % n; audio.play('blip'); }
      if (a.downP || a.bp) { this.row = 1; audio.play('blip'); }
      if (a.ap || a.startP) {
        if (hb[this.setSel].id === 'quit') { askQuit(); return; }
        if (hb[this.setSel].id === 'archive') { this.openArchive(!this.archive); return; }
        Opts.open(Hub); return;
      }
    }
    if (a.startP && this.row === 1) { audio.play('select'); this.choose(GL[this.sel]); }
  },
  draw() {
    const p = pal();
    g.clear();
    // header: the title, who plays and how hard, OPTIONS (every setting) and, in the apps, Quit
    const hx = input.touchUsed() ? 36 : 10; // room for the touch back button
    g.text('2600', hx, 11, { size: 18, color: p.title || p.purple, bold: true });
    g.text('WAYS TO FEEL NOSTALGIC', hx + 54, 16, { size: 11, color: p.fg, bold: true });
    const hb = this.headButtons();
    hb.forEach((r, i) => {
      const on = this.row === 0 && this.setSel === i;
      g.rect(r.x, r.y, r.w, r.h, on ? p.purple : p.bg2);
      g.frame(r.x, r.y, r.w, r.h, on ? p.purple : p.line, 1);
      g.text(r.id === 'quit' ? 'Quit \u2715' : r.id === 'archive' ? (this.archive ? '\u2190 GAMES' : 'ARCHIVE') : 'OPTIONS', r.x + r.w / 2, r.y + 6, { size: 9, color: on ? p.bg : r.id === 'quit' ? p.red : p.fg, align: 'center', bold: true });
    });
    g.text(playSummary(), hb[0].x - 10, 16, { size: 9, color: p.dim, align: 'right' });
    // grid (in the archive, a line above it says what the archive is)
    if (this.archive) g.text('ARCHIVED GAMES: older games that are no longer updated, still here to play', 10, 38, { size: 9, color: p.dim });
    const gx = 10, gy = 52, cw = 72, ch = ROW_H() - 4, gap = 4, iy = ch > 54 ? 22 : 19, tty = ch > 54 ? 44 : 40;
    this.list().forEach((gm, i) => {
      const c = i % COLS, r = Math.floor(i / COLS);
      const bx = gx + c * (cw + gap), by = gy + r * (ch + gap);
      const on = this.row === 1 && this.sel === i;
      g.rect(bx, by, cw, ch, p.bg2);
      if (on) { g.glow(p.yellow, 10); g.frame(bx, by, cw, ch, p.yellow, 2); g.noGlow(); }
      else g.frame(bx, by, cw, ch, p.line, 1);
      g.sprite(gm.icon, bx + cw / 2, by + iy, 3, iconMap(p, i));
      // a title too wide for the card goes on two lines (split at the last space that fits), never cut short
      const tcol = on ? p.yellow : p.fg, words = gm.title.split(' ');
      let cut = words.length;
      while (cut > 1 && g.textWidth(words.slice(0, cut).join(' '), 8) > cw - 6) cut--;
      if (cut === words.length) g.text(gm.title, bx + cw / 2, by + tty, { size: 8, color: tcol, align: 'center' });
      else {
        const y1 = by + Math.min(tty - 5, ch - 18);
        g.text(words.slice(0, cut).join(' '), bx + cw / 2, y1, { size: 8, color: tcol, align: 'center' });
        g.text(words.slice(cut).join(' '), bx + cw / 2, y1 + 9, { size: 8, color: tcol, align: 'center' });
      }
    });
    // info panel
    const gm = this.list()[this.sel];
    const px = 396, py = 52, pw = 234, ph = 284;
    g.rect(px, py, pw, ph, p.bg2);
    g.frame(px, py, pw, ph, p.line);
    this.drawPreview(p);
    g.text(gm.title, px + pw / 2, py + 127, { size: 14, color: p.yellow, align: 'center', bold: true });
    g.text(gm.genre, px + pw / 2, py + 144, { size: 9, color: p.dim, align: 'center' });
    // Pick the largest text size at which the description and controls fit above the best score;
    // if even the smallest doesn't, leave the controls out (the pause menu shows them too).
    const tw = pw - 20, top = py + 158, room = ph - 158 - 53;
    let fit = null;
    for (const [bs, bl, cs, cl, ctl] of [[9, 11, 8, 10, 1], [8, 10, 8, 10, 1], [8, 9, 8, 9, 1], [9, 11, 0, 0, 0], [8, 10, 0, 0, 0], [8, 9, 0, 0, 0]]) {
      const b = wrapLines(gm.blurb, tw, bs), c = ctl ? wrapLines(gm.controls, tw, cs) : [];
      fit = { b, c, bs, bl, cs, cl };
      if (b.length * bl + (ctl ? 15 + c.length * cl : 0) <= room) break;
    }
    let ty = top;
    for (const l of fit.b) { if (ty + fit.bl > top + room) break; g.text(l, px + 10, ty, { size: fit.bs, color: p.fg }); ty += fit.bl; }
    if (fit.c.length) {
      ty += 4;
      g.text('CONTROLS', px + 10, ty, { size: 8, color: p.dim, bold: true });
      ty += 11;
      for (const l of fit.c) { g.text(l, px + 10, ty, { size: fit.cs, color: p.fg }); ty += fit.cl; }
    }
    const nv = (gm.variants || []).filter((v) => !v.title).length;
    const own = (gm.variants || []).filter((v) => v.title).map((v) => v.title);
    g.text('MODES: ' + [...gameModes(gm).filter((m) => !m.startsWith('versus:')).map((m) => MODE_INFO[m].name + (m === 'versus' && nv ? ' (' + (nv + 1) + ' kinds)' : '')), ...own].join('  ·  '), px + 10, py + ph - 30, { size: 8, color: p.cyan, bold: true });
    g.text(gm.bot ? 'COMPUTER PLAYERS: yes' : 'COMPUTER PLAYERS: none, people only', px + 10, py + ph - 43, { size: 8, color: gm.bot || !cpuCount() ? p.dim : p.orange, bold: true });
    const bk = best[gm.id + ':' + settings.diff] || 0;
    g.text('BEST (' + DIFFICULTIES[settings.diff].name + '): ' + bk, px + 10, py + ph - 16, { size: 9, color: p.green, bold: true });
    // footer
    drawToast(p);
    if (input.touchUsed()) {
      g.text('Tap a game to choose it, then tap it again or tap its picture to play  ·  OPTIONS: all settings', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
    } else if (this.archive) g.text('Arrows / stick: choose  ·  A: play  ·  B / Esc: back to all games', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
    else g.text('Arrows / stick: choose  ·  A: play  ·  Up: options  ·  B: players  ·  H: controls  ·  Esc: players', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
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
  Play.paused = false; // a new game never starts paused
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
    else if (a.bp || a.backP || a.escP) { audio.play('back'); go(Hub); }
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
    g.text('B: main menu', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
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
      const n = pauseItems().length;
      if (any.upP) this.pauseSel = (this.pauseSel + n - 1) % n;
      if (any.downP) this.pauseSel = (this.pauseSel + 1) % n;
      const t = tappedItem(taps, PAUSE_Y, PAUSE_LH, n);
      const toGames = pauseItems().indexOf('Main menu');
      if (any.backP && this.pauseSel === toGames) { audio.play('select'); this.paused = false; go(Hub); return; }
      if (any.backP) { this.pauseSel = toGames; audio.play('blip'); return; }
      if (any.ap || t >= 0) {
        if (t >= 0) this.pauseSel = t;
        const it = pauseItems()[this.pauseSel];
        audio.play('select');
        this.paused = false;
        // Restart goes back to the choice of mode for the same game (straight into it when there's no choice)
        if (it === 'Restart') { Hub.archive = ARCHIVED.includes(currentDef); Hub.sel = Hub.list().indexOf(currentDef); Hub.row = 1; go(Hub); Hub.choose(currentDef); return; }
        if (it === 'Options') { this.paused = true; Opts.open(Play); }
        if (it === 'Main menu') go(Hub);
        if (it === 'Quit the game') { this.paused = true; askQuit(); }
        return;
      }
      if (any.startP || any.escP || any.bp) { this.paused = false; }
      return;
    }
    if (any.startP || any.escP) { this.paused = true; this.pauseSel = 0; audio.play('back'); return; }
    // Touch back button: pause with "Main menu" selected; tap it again to leave.
    if (any.backP) { this.paused = true; this.pauseSel = pauseItems().indexOf('Main menu'); audio.play('back'); return; }
    // refresh player input references
    const bot = window.__w2600 && window.__w2600.bot; // test/capture hook
    // The on-screen stick and buttons play for the person who joined by touch, or else for the first
    // person (who may have joined with a controller and then touched the screen).
    const tSlot = input.touchUsed() ? (slots.findIndex((s) => s.device === 'touch') + 1 || slots.findIndex((s) => !s.bot) + 1) - 1 : -1;
    game.players.forEach((p, i) => {
      p.input = (bot && bot(i, game, p)) || (brains[p.slot] ? brains[p.slot].think(game, p) : input.get(slots[p.slot].device));
      if (p.slot === tSlot && slots[p.slot].device !== 'touch') p.input = mergeInput(p.input, input.get('touch'));
    });
    // the touch player's fingers, in game coordinates, for games played by dragging
    game.touches = dragPlay() ? touchesLogical() : null;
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
    if (padB) { g.rect(0, H, W, padB, p.bg2); g.rect(0, H, W, 1, p.line); } // floor strip in the frame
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
      g.alpha(0.8); fillScreen(p.bg); g.alpha(1);
      g.text('PAUSED', W / 2, 88, { size: 24, color: p.fg, align: 'center', bold: true });
      pauseItems().forEach((s, i) => {
        const on = i === this.pauseSel;
        g.text((on ? '> ' : '  ') + s, W / 2, PAUSE_Y + i * PAUSE_LH, { size: 14, color: on ? p.yellow : p.dim, align: 'center', bold: on });
      });
      wrapText(currentDef.controls, 60, 250, W - 120, 9, p.dim, 13, 'center');
      if (isVersus(match.mode)) wrapText(modeName(currentDef, match.mode).toUpperCase().replace('VERSUS: ', 'VERSUS, ') + ': ' + modeLine(currentDef, match.mode), 60, 300, W - 120, 9, p.cyan, 13, 'center');
      if (match.mode === 'turns') g.text("TAKE TURNS: P" + (match.turn + 1) + "'s game", W / 2, 300, { size: 9, color: p.cyan, align: 'center' });
    }
  },
};

// HUD text row: centred in the strip, which reaches up into the frame on taller screens.
const hudY = () => 5 - padT / 2;
// HUD figures never take a player's colour (red LIVES read as "player 2's"): plain text colour, and cyan for
// the level where this theme's cyan can't be mistaken for a player (Rose Pine's cyan is its green).
const hudInfo = (p) => (playerGap(p, p.cyan) >= FOE_GAP ? p.cyan : p.fg);
function drawHud(p) {
  g.alpha(0.9);
  g.rect(0, -padT, W, TOP - 2 + padT, p.bg2);
  g.alpha(1);
  g.rect(0, TOP - 2, W, 1, p.line);
  g.text(currentDef.title.toUpperCase(), 8, hudY(), { size: 10, color: p.title || p.purple, bold: true });
  if (game.versus) { drawVersusHud(p); return; }
  if (match.mode === 'turns') {
    const col = p[PLAYER_KEYS[match.turn]];
    g.text('P' + (match.turn + 1), 160, hudY(), { size: 10, color: col, bold: true });
  }
  g.text('SCORE ' + game.score, 200, hudY(), { size: 10, color: p.fg, bold: true });
  let x = 320;
  if (game.showLives) {
    g.text(game.livesLabel + ' ' + Math.max(0, game.lives), x, hudY(), { size: 10, color: p.fg, bold: true });
    x += 90;
  }
  if (game.levelLabel) g.text(game.levelLabel + ' ' + game.level + (game.lastLevel ? '/' + game.lastLevel : ''), x, hudY(), { size: 10, color: hudInfo(p), bold: true });
  if (game.extra) g.text(game.extra, W - 8, hudY(), { size: 10, color: p.fg, align: 'right', bold: true });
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
    g.text(label, x, hudY(), { size: per < 80 ? 9 : 10, color: q.out ? p.dim : q.color, bold: true });
  });
  if (game.extra) g.text(game.extra, W - 8, hudY(), { size: 10, color: p.fg, align: 'right', bold: true });
}

// Rounds of a versus or take-turns match: "Next round" on the winner screen starts a fresh game (scores back to
// zero) with the same game, mode and players, and the winner screen counts the rounds each player has won.
// Leaving to the game list ends the series.
let series = null; // { key, round, wins: { playerIndex: n } }
function countRound(result) {
  const key = currentDef.id + '|' + match.mode + '|' + inPlay().map((s) => s.device).join(',');
  if (!series || series.key !== key) series = { key, round: 0, wins: {} };
  series.round++;
  const won = result.rows.filter((r) => r.win);
  if (won.length === 1) series.wins[won[0].p.i] = (series.wins[won[0].p.i] || 0) + 1; // a draw counts for nobody
}
const Over = {
  enter() {
    this.sel = 0; // "Next round" / "Play again" is chosen first
    this.isBest = false;
    this.result = null;
    if (isVersus(match.mode) && game.versus) this.result = game.standings();
    else if (match.mode === 'turns') {
      match.results.push({ slot: match.turn, score: game.score, level: game.level });
      this.isBest = !slots[match.turn].bot && recordBest(game.score);
      if (match.results.length < inPlay().length) { match.turn++; this.next = true; go(Turn); return; }
      this.result = turnsResult();
    } else this.isBest = recordBest(game.score);
    if (this.result) countRound(this.result);
  },
  items() { return [this.result ? 'Next round' : 'Play again', 'Main menu']; },
  menuY() { return this.result ? 286 : 220; },
  update() {
    const a = input.any();
    const taps = tapsLogical();
    if (sceneT < 0.5) return;
    if (a.upP || a.downP) this.sel = 1 - this.sel;
    const t = tappedItem(taps, this.menuY(), 24, 2);
    if (t >= 0) this.sel = t;
    if (a.ap || a.startP || t >= 0) { audio.play('select'); if (this.sel === 0) startGame(currentDef, match.mode); else go(Hub); }
    if (a.bp || a.backP || a.escP) { audio.play('back'); go(Hub); }
  },
  draw() {
    const p = pal();
    g.clear();
    game.draw(g);
    g.alpha(this.result ? 0.92 : 0.82); fillScreen(p.bg); g.alpha(1);
    if (this.result) {
      const r = this.result;
      g.glow(r.color, 12);
      g.text(r.title, W / 2, 60, { size: 28, color: r.color, align: 'center', bold: true });
      g.noGlow();
      g.text(currentDef.title + '  ·  ' + modeName(currentDef, match.mode) + (series ? '  ·  Round ' + series.round : ''), W / 2, 98, { size: 12, color: p.dim, align: 'center' });
      const most = series ? Math.max(...Object.values(series.wins), 0) : 0;
      if (series) g.text('ROUNDS WON', W / 2 + 190, 114, { size: 8, color: p.dim, align: 'center', bold: true });
      r.rows.forEach((row, i) => {
        const y = 128 + i * 24;
        if (series) { const n = series.wins[row.p.i] || 0; g.text(String(n), W / 2 + 190, y, { size: 13, color: n && n === most ? p.yellow : p.fg, align: 'center', bold: true }); }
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
    this.items().forEach((s, i) => {
      const on = i === this.sel;
      g.text((on ? '> ' : '  ') + s, W / 2, this.menuY() + i * 24, { size: 14, color: on ? p.yellow : p.dim, align: 'center', bold: on });
    });
  },
};

// ---------- options ----------
// Every setting on one screen, in four groups (PLAY, PICTURE, SOUND, MORE). Opened from the game list's
// OPTIONS button (up from the top games) and from the pause menu; there the players, computer players and
// difficulty stay locked until the game ends. Every change is saved at once; B or Esc goes back.
const DIFF_HELP = [
  'Slow, with nine lives and a helping hand. For young players and first tries.',
  'A little slower, six lives and some help.',
  'The games as they are meant to be played.',
  'Faster, more enemies and three lives.',
  'Fastest, most enemies, two lives and no help. For high scores.',
];
// (the desktop app's window has no fullscreen element: there a window as big as the screen counts)
const isFullscreen = () => !!document.fullscreenElement
  || (!!DESKTOP && Math.abs(window.innerWidth - screen.width) < 2 && Math.abs(window.innerHeight - screen.height) < 2);
const onOff = (b) => (b ? 'On' : 'Off');
// The games the theme preview cycles through: a mix of looks (maze, river, space, road, jungle, bricks...).
const DEMO_GAMES = ['maze-dash', 'fuel-river', 'descent-wave', 'night-drive', 'vine-runners', 'four-walls', 'jungle-strike', 'floe-builder']
  .map((id) => GAMES.find((d) => d.id === id)).filter(Boolean);
const OPT = { x: 14, y: 34, w: 354, top: 40, gh: 13, rh: 16, vx: 290 }; // list panel; vx = centre of the value column
const Opts = {
  sel: 1, from: null, demoI: 0, demoT: 0, pv: null,
  // Add to Steam comes first (and chosen) until the options have been seen once or it has been used; then it is last.
  steamFirst() { return settings.steamFirst !== false && !!DESKTOP && DESKTOP.info.steam.canAdd && !DESKTOP.info.steam.launched; },
  open(from) {
    this.from = from;
    if (this.steamFirst()) this.sel = 0;
    else if (!this.items()[this.sel] || !this.items()[this.sel].label) this.sel = 1;
    tapsLogical();
    go(this);
  },
  close() {
    audio.play('back');
    if (this.steamFirst()) settings.steamFirst = false;
    persist();
    if (this.from === Play) { Play.paused = true; Play.pauseSel = pauseItems().indexOf('Options'); go(Play); }
    else { Hub.row = 0; Hub.setSel = Hub.optIdx(); go(Hub); }
  },
  // The lines: { group } headings, and settings with a value to change (change(d)) or an action to open (act).
  items() {
    const lock = this.from === Play ? 'Locked while a game is on. Finish it or go to the main menu to change this.' : null;
    const steam = DESKTOP && DESKTOP.info.steam.canAdd && !DESKTOP.info.steam.launched;
    const vol = Math.round(settings.volume * 10);
    const steamIt = steam ? [{ label: 'Add to Steam', act: () => { settings.steamFirst = false; persist(); addToSteam(); },
      help: 'Puts the game in your Steam library, with artwork, so Steam Input handles the controllers. Quit Steam first.' }] : [];
    const first = this.steamFirst();
    return [
      ...(first ? steamIt : []),
      { group: 'PLAY' },
      { label: 'Players', value: humans().length + (humans().length === 1 ? ' person' : ' people'), lock, act: () => go(Join),
        help: 'Who is playing. Opens the join screen: people join with A (or a tap) and leave with B.' },
      { label: 'Computer players', value: String(cpuCount()), lock,
        change: (d) => { if (d > 0) { if (!addBot()) while (removeBot()); } else if (!removeBot()) while (addBot()); },
        help: 'Computer players join the people: team-mates in co-op, rivals in versus. They play at the difficulty below. Up to four players in all.' },
      { label: 'Difficulty', value: DIFFICULTIES[settings.diff].name, lock,
        change: (d) => { settings.diff = (settings.diff + d + DIFFICULTIES.length) % DIFFICULTIES.length; },
        help: DIFF_HELP[settings.diff] + ' Each difficulty keeps its own best scores.' },
      { group: 'PICTURE' },
      { label: 'Theme', value: pal().name, swatch: true,
        change: (d) => { settings.theme = (settings.theme + d + THEMES.length) % THEMES.length; },
        help: 'The colours of every game and menu. The screen changes as you go, so try them all.' },
      { label: 'Glow', value: onOff(settings.glow), change: () => { settings.glow = !settings.glow; },
        help: 'A soft glow round bright things, like an old picture tube. Turn it off on slow computers.' },
      { label: 'Fullscreen', value: onOff(isFullscreen()), change: () => toggleFullscreen(),
        help: DESKTOP ? 'Fill the whole screen. F11 also switches it.' : 'Fill the whole screen. Esc leaves fullscreen.' },
      { group: 'SOUND' },
      { label: 'Volume', value: vol + ' of 10', bars: vol,
        change: (d) => { settings.volume = clamp(vol + d, 0, 10) / 10; audio.setVolume(settings.volume); },
        help: 'How loud the sound effects and the music are.' },
      { label: 'Sound effects', value: onOff(settings.sound), change: () => { settings.sound = audio.enabled = !settings.sound; },
        help: 'The beeps, blasts and jingles of the games and menus.' },
      { label: 'Music', value: onOff(settings.music), change: () => { settings.music = audio.musicOn = !settings.music; },
        help: 'The tunes: one for the menus and one for each game.' },
      { group: 'MORE' },
      { label: 'Screensaver', value: onOff(settings.screensaver), change: () => { settings.screensaver = !settings.screensaver; idleT = 0; },
        help: 'After 10 minutes without a press, even in a game, the computer plays the games for you, quietly. Any button brings you back; a game waits, paused.' },
      { label: 'Test the screensaver', act: () => Attract.start(), help: 'Shows the screensaver now, even when it is off. Any button brings you back here.' },
      { label: 'Controls and help', act: () => openHelp(), help: 'Every player\'s keys, the controllers and the touch controls. H or F1 opens it too.' },
      ...(first ? [] : steamIt),
    ];
  },
  rowY(i) { // top of line i
    const its = this.items();
    let y = OPT.top;
    for (let k = 0; k <= i; k++) {
      if (its[k].group && k) y += 4; // a little space above each group's heading but the first
      if (k < i) y += its[k].group ? OPT.gh : OPT.rh;
    }
    return y;
  },
  move(d) {
    const its = this.items();
    do this.sel = (this.sel + d + its.length) % its.length; while (its[this.sel].group);
    audio.play('blip');
  },
  use(it, d) {
    if (it.lock) { audio.play('back'); return; }
    if (it.change) { it.change(d); audio.play('select'); persist(); return; }
    if (it.act && d > 0) { audio.play('select'); it.act(); }
  },
  // The theme line shows the games themselves in the chosen colours: a different game every few seconds.
  demoDef() { return DEMO_GAMES[this.demoI % DEMO_GAMES.length]; },
  update(dt) {
    const a = input.any(), taps = tapsLogical();
    const its = this.items();
    if (this.sel >= its.length || its[this.sel].group) this.move(1);
    if ((its[this.sel] || {}).swatch) {
      if ((this.demoT += dt) > 6) { this.demoT = 0; this.demoI++; }
      Hub.stepPreview(this.demoDef(), this);
    }
    if (a.escP || a.bp || a.backP) { this.close(); return; }
    if (a.upP) this.move(-1);
    if (a.downP) this.move(1);
    const it = this.items()[this.sel];
    if (it.change && (a.leftP || a.rightP)) this.use(it, a.leftP ? -1 : 1);
    else if (a.ap || a.startP) { this.use(it, 1); return; }
    // Touch: tap a line to choose it and change it; on the value, the left half steps back, the right half on.
    for (const t of taps) {
      if (t.x < OPT.x || t.x > OPT.x + OPT.w) continue;
      const i = its.findIndex((r, k) => !r.group && t.y >= this.rowY(k) - 2 && t.y < this.rowY(k) + OPT.rh - 2);
      if (i < 0) continue;
      this.sel = i;
      this.use(its[i], its[i].change && t.x > OPT.vx - 64 && t.x < OPT.vx ? -1 : 1);
      return;
    }
  },
  draw() {
    const p = pal();
    g.clear();
    const hx = input.touchUsed() ? 36 : 10;
    g.text('2600', hx, 11, { size: 18, color: p.title || p.purple, bold: true });
    g.text('WAYS TO FEEL NOSTALGIC', hx + 54, 16, { size: 11, color: p.dim, bold: true });
    g.text('OPTIONS', W - 12, 10, { size: 18, color: p.yellow, align: 'right', bold: true });
    if (this.from === Play && currentDef) g.text('Game paused: ' + currentDef.title, W - 112, 16, { size: 9, color: p.dim, align: 'right' });
    // the list
    const its = this.items();
    const ph = this.rowY(its.length - 1) + OPT.rh + 6 - OPT.y;
    g.rect(OPT.x, OPT.y, OPT.w, ph, p.bg2);
    g.frame(OPT.x, OPT.y, OPT.w, ph, p.line);
    its.forEach((it, i) => {
      const y = this.rowY(i);
      if (it.group) { g.text(it.group, OPT.x + 10, y + 2, { size: 8, color: p.cyan, bold: true }); return; }
      const on = i === this.sel;
      if (on) { g.rect(OPT.x + 4, y - 1, OPT.w - 8, OPT.rh - 1, p.bg); g.frame(OPT.x + 4, y - 1, OPT.w - 8, OPT.rh - 1, p.yellow, 1); }
      const c = it.lock ? p.dim : on ? p.yellow : p.fg;
      g.text((on ? '> ' : '  ') + it.label, OPT.x + 8, y + 2, { size: 10, color: c, bold: on });
      if (it.bars !== undefined) {
        for (let k = 0; k < 10; k++) g.rect(OPT.vx - 49 + k * 10, y + 2, 8, 9, k < it.bars ? p.green : p.line);
      } else if (it.value !== undefined) {
        g.text(it.value, OPT.vx, y + 2, { size: 10, color: c, align: 'center', bold: on });
      }
      if (it.change && !it.lock) {
        g.text('◄', OPT.vx - 62, y + 2, { size: 9, color: on ? p.yellow : p.dim, align: 'center' });
        g.text('►', OPT.vx + 62, y + 2, { size: 9, color: on ? p.yellow : p.dim, align: 'center' });
      } else if (it.act && !it.lock) g.text(it.value === undefined ? 'open ›' : '›', it.value === undefined ? OPT.vx + 62 : OPT.vx + 62, y + 2, { size: 9, color: on ? p.yellow : p.cyan, align: it.value === undefined ? 'right' : 'center', bold: true });
    });
    // what the chosen line does
    const it = its[this.sel] || {};
    const bx = 382, bw = W - 14 - bx;
    let by = OPT.y;
    const lines = it.help ? wrapLines(it.help, bw - 20, 9) : [];
    const bh = 34 + lines.length * 12 + (it.swatch ? Math.round((bw - 20) * (H - TOP) / W) + 36 : 0) + (it.lock ? 30 : 0);
    g.rect(bx, by, bw, bh, p.bg2);
    g.frame(bx, by, bw, bh, p.line);
    g.text(it.label || '', bx + 10, by + 10, { size: 12, color: p.yellow, bold: true });
    lines.forEach((l, k) => g.text(l, bx + 10, by + 30 + k * 12, { size: 9, color: p.fg }));
    let yy = by + 34 + lines.length * 12;
    if (it.swatch) {
      const R = { x: bx + 10, y: yy, w: bw - 20, h: Math.round((bw - 20) * (H - TOP) / W) };
      Hub.drawPreview(p, R, this, this.demoDef());
      yy += R.h + 6;
      ['blue', 'red', 'green', 'yellow', 'purple', 'cyan', 'orange', 'pink'].forEach((k, n) => {
        g.rect(bx + 10 + n * 27, yy, 23, 12, p[k]);
        g.frame(bx + 10 + n * 27, yy, 23, 12, p.line, 1);
      });
      g.text((settings.theme % THEMES.length + 1) + ' of ' + THEMES.length + '  \u00b7  ' + this.demoDef().title, bx + 10, yy + 17, { size: 8, color: p.dim });
      yy += 30;
    }
    if (it.lock) wrapText(it.lock, bx + 10, yy, bw - 20, 9, p.orange, 12);
    // a reminder of how it works
    const ty = by + bh + 10;
    const tip = wrapLines(input.touchUsed() ? 'Tap a line to change it; tap the left of a value to step back. The arrow at the top left goes back.'
      : 'Up and down choose a line, left and right change it, A opens the lines marked ›.', bw - 20, 9);
    g.rect(bx, ty, bw, 30 + tip.length * 12, p.bg2);
    g.frame(bx, ty, bw, 30 + tip.length * 12, p.line);
    g.text('SAVED AS YOU GO', bx + 10, ty + 10, { size: 8, color: p.cyan, bold: true });
    tip.forEach((l, k) => g.text(l, bx + 10, ty + 24 + k * 12, { size: 9, color: p.fg }));
    drawToast(p);
    g.text(input.touchUsed() ? 'Tap a line to change it  ·  top-left arrow: back'
      : 'Up/down: choose  ·  Left/right: change  ·  A: open  ·  B or Esc: back  ·  H: controls', W / 2, H - 16, { size: 9, color: p.dim, align: 'center' });
  },
};

// ---------- screensaver ----------
// After IDLE_SECS with no key, controller, touch or mouse on any screen (menus, a paused game, or a game
// left running with nobody playing), computer players play the games at half volume: a different game every ROUND seconds, 2-4
// players, co-op or a versus rule set (never take turns). The people-only adventure games get wandering
// demo players and a shorter round. Any input brings back the screen that was left, as it was; that
// press does nothing else. A game that was left, paused or running, is kept whole and comes back paused with Resume selected. It keeps no screen awake: the device's own screensaver still takes over.
const IDLE_SECS = 600, ROUND = 30, ROUND_PEOPLE_ONLY = 10;
let idleT = 0, pointerMoved = false;
window.addEventListener('mousemove', () => { pointerMoved = true; }, { passive: true });
window.addEventListener('mousedown', () => { pointerMoved = true; }, { passive: true });
window.addEventListener('wheel', () => { pointerMoved = true; }, { passive: true });
// Did anyone touch anything since the last tick?
function inputActivity() {
  const used = input.anyKey || pointerMoved || input.touch.points.length > 0 || input.touch.taps.length > 0
    || Object.values(input.devices).some((d) => d && (d.x || d.y || d.a || d.b || d.start || d.esc || d.back));
  pointerMoved = false;
  return used;
}

const Attract = {
  saved: null, order: [], t: 0, len: ROUND, demo: [], armed: false,
  start() {
    this.armed = false; // input wakes it only after everything is let go (the Test press is still down)
    this.saved = { scene, sceneT, slots, game, currentDef, match, brains };
    this.order = [];
    this.last = null;
    audio.duck(0.5);
    scene = this;
    this.next();
  },
  // A different game each round: every game once (in a shuffled order) before any comes back.
  next() {
    if (!this.order.length) {
      this.order = GAMES.filter((d) => d !== this.last);
      for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
    }
    const def = this.order.pop();
    this.last = def;
    const n = 2 + Math.floor(Math.random() * 3);
    const vs = gameModes(def).filter((m) => m !== 'coop' && m !== 'turns');
    const mode = vs.length && Math.random() < 0.5 ? vs[Math.floor(Math.random() * vs.length)] : 'coop';
    slots = Array.from({ length: n }, (_, i) => ({ device: 'cpu' + (i + 1), bot: true }));
    currentDef = def;
    match = { mode, turn: 0, results: [] };
    newGame();
    this.demo = game.players.map(() => ({}));
    this.t = 0;
    this.len = def.bot ? ROUND : ROUND_PEOPLE_ONLY;
    sceneT = 0;
  },
  wake() {
    const s = this.saved;
    ({ slots, game, currentDef, match, brains } = s);
    scene = s.scene; sceneT = s.sceneT;
    if (scene === Play) { Play.paused = true; Play.pauseSel = 0; } // back on the pause menu, Resume selected
    this.saved = null;
    audio.duck(1);
    input.takeTaps();
    idleT = 0;
  },
  update(dt) {
    this.t += dt;
    if (this.t >= this.len || (game.over && game.overT <= 0)) { this.next(); return; }
    game.players.forEach((q, i) => {
      if (currentDef.bot) { q.input = brains[q.slot].think(game, q); return; }
      // people-only games: a wandering demo player, mostly heading right (as in the game list's preview)
      const d = this.demo[i];
      if (!(d.t > game.t)) { d.t = game.t + 0.5 + Math.random(); d.x = Math.random() < 0.6 ? 1 : Math.round(Math.random() * 2 - 1); d.y = Math.round(Math.random() * 2 - 1); }
      const a = Math.random() < 0.08;
      q.input = { x: d.x, y: d.y, a, ap: a, b: false, bp: false, left: d.x < 0, right: d.x > 0, up: d.y < 0, down: d.y > 0, leftP: false, rightP: false, upP: false, downP: false, start: false, startP: false };
    });
    game.touches = null;
    game.step(dt);
  },
  draw() {
    const p = pal(), paused = Play.paused;
    Play.paused = false; // the left game may be paused; the screensaver's own game never is
    Play.draw();
    Play.paused = paused;
    if (this.t < 0.4) { g.alpha(1 - this.t / 0.4); fillScreen(p.bg); g.alpha(1); }
    const label = currentDef.title + '  ·  ' + modeName(currentDef, match.mode) + '  ·  press any button';
    const w = g.textWidth(label, 9, true) + 20;
    g.alpha(0.75); g.rect(W / 2 - w / 2, H - 22, w, 16, p.bg); g.alpha(1);
    g.text(label, W / 2, H - 18, { size: 9, color: Math.floor(sceneT * 1.5) % 2 ? p.dim : p.fg, align: 'center', bold: true });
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
  return y + lh; // where the next line goes
}

const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % H, s: 1 + (i % 3) }));
function drawStars(p) {
  for (const s of stars) {
    const y = (s.y + sceneT * 8 * s.s) % H;
    g.rect(s.x, y, s.s, s.s, s.s === 3 ? p.fg : p.dim);
  }
}

// The desktop app (Tauri) exposes a small bridge; in a browser this is undefined.
const DESKTOP = typeof window !== 'undefined' ? window.w2600Desktop : undefined;

let toast = null; // { text, t } short message in the game list and on the options screen
function drawToast(p) {
  if (!toast || !(toast.t > 0)) return;
  toast.t -= 1 / 60;
  const lines = wrapLines(toast.text, W - 60, 10);
  const h = lines.length * 13 + 10, ty = H - 24 - h;
  g.rect(20, ty, W - 40, h, p.bg2);
  g.frame(20, ty, W - 40, h, toast.ok === false ? p.red : toast.ok ? p.green : p.yellow);
  lines.forEach((l, i) => g.text(l, W / 2, ty + 6 + i * 13, { size: 10, color: p.fg, align: 'center' }));
}
// "2 players + 1 computer  ·  Normal": who plays and how hard, beside the game list's OPTIONS button.
function playSummary() {
  const nh = humans().length, nb = cpuCount();
  return nh + (nh === 1 ? ' player' : ' players') + (nb ? ' + ' + nb + ' computer' + (nb > 1 ? 's' : '') : '') + '  ·  ' + DIFFICULTIES[settings.diff].name;
}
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

// Quitting. The desktop app and the Android app can close themselves: Esc or B on the title or on the
// join screen, the game list's Quit button and the pause menu's "Quit the game" ask first. A web page
// can't close its tab, so there Esc just goes back a screen.
// The Android app (Capacitor) closes through its own small native plugin (android/app/src/main/java/io/github/farrooss/w2600/MainActivity.java).
const ANDROID = typeof window !== 'undefined' && !!window.Capacitor && typeof window.Capacitor.getPlatform === 'function'
  && window.Capacitor.getPlatform() === 'android' && typeof window.Capacitor.nativePromise === 'function';
const CAN_QUIT = () => !!(DESKTOP && DESKTOP.quit) || ANDROID;
// Android's back gesture (MainActivity sends 'w2600back') is Esc: it steps back a screen, pauses a
// game, and from the title or Who is playing? asks "Quit 2600 Ways?".
if (ANDROID) window.addEventListener('w2600back', () => input.pressEsc());
function quitApp() {
  if (DESKTOP && DESKTOP.quit) DESKTOP.quit();
  else if (ANDROID) Promise.resolve(window.Capacitor.nativePromise('W2600', 'quit', {})).catch(() => {});
}
function pauseItems() { return ['Resume', 'Restart', 'Options', 'Main menu', ...(CAN_QUIT() ? ['Quit the game'] : [])]; }
const PAUSE_Y = 132, PAUSE_LH = 22;
function askQuit() {
  if (!CAN_QUIT()) return;
  audio.play('back');
  Quit.open = true; Quit.sel = 0; Quit.t = 0;
}
const Quit = {
  open: false, sel: 0, t: 0,
  update() {
    const a = input.any(), taps = tapsLogical();
    this.t += 1 / 60;
    if (a.upP || a.downP) { this.sel = 1 - this.sel; audio.play('blip'); }
    const t = tappedItem(taps, 176, 26, 2);
    if (t >= 0) this.sel = t;
    if (this.t > 0.15 && (a.ap || a.startP || t >= 0)) {
      if (this.sel === 0) { audio.play('select'); persist(); this.open = false; quitApp(); }
      else { audio.play('back'); this.open = false; }
      return;
    }
    if (a.escP || a.bp || a.backP) { audio.play('back'); this.open = false; }
  },
  draw(p) {
    g.alpha(0.75); fillScreen(p.bg); g.alpha(1);
    g.rect(W / 2 - 150, 120, 300, 130, p.bg2);
    g.frame(W / 2 - 150, 120, 300, 130, p.purple, 2);
    g.text('Quit 2600 Ways?', W / 2, 138, { size: 18, color: p.fg, align: 'center', bold: true });
    ['Quit', 'Keep playing'].forEach((s, i) => {
      const on = i === this.sel;
      g.text((on ? '> ' : '  ') + s, W / 2, 176 + i * 26, { size: 14, color: on ? p.yellow : p.dim, align: 'center', bold: on });
    });
    g.text('A / Enter: choose   ·   Esc or B: keep playing', W / 2, 232, { size: 9, color: p.dim, align: 'center' });
  },
};

// Controls help: every player's keys, gamepads, touch and the keys that work everywhere. Opened from
// the options screen (Controls and help) or with H / F1 on the title, join, game-list and options screens.
let helpKey = false;
function openHelp() { audio.play('select'); Help.open = true; Help.t = 0; tapsLogical(); }
// A drawn keyboard for the help screen: [label, code, width in key units]; null = a gap. Rows run
// left to right over the main block, the arrow keys and the numpad.
const KB_ROWS = [
  [['Esc', 'Escape'], null, ['F1', 'F1'], ['F2'], ['F3'], ['F4'], null, ['F5'], ['F6'], ['F7'], ['F8'], null, ['F9'], ['F10'], ['F11', 'F11'], ['F12']],
  [['`'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0'], ['-'], ['='], ['⌫', '', 2], null, ['Ins'], ['Hm'], ['PU'], null, ['Num'], ['/'], ['*'], ['-']],
  [['Tab', '', 1.5], ['Q'], ['W', 'KeyW'], ['E'], ['R'], ['T'], ['Y'], ['U', 'KeyU'], ['I', 'KeyI'], ['O', 'KeyO'], ['P'], ['['], [']'], ['\\', '', 1.5], null, ['Del'], ['End'], ['PD'], null, ['7'], ['8', 'Numpad8'], ['9'], ['+']],
  [['Caps', '', 1.75], ['A', 'KeyA'], ['S', 'KeyS'], ['D', 'KeyD'], ['F', 'KeyF'], ['G', 'KeyG'], ['H', 'KeyH'], ['J', 'KeyJ'], ['K', 'KeyK'], ['L', 'KeyL'], [';'], ["'"], ['Enter', 'Enter', 2.25], null, ['', '', 3], null, ['4', 'Numpad4'], ['5', 'Numpad5'], ['6', 'Numpad6']],
  [['Shift', '', 2.25], ['Z', 'KeyZ'], ['X', 'KeyX'], ['C'], ['V'], ['B'], ['N'], ['M'], [','], ['.', 'Period'], ['/', 'Slash'], ['Shift', 'ShiftRight', 2.75], null, ['', '', 1], ['↑', 'ArrowUp'], ['', '', 1], null, ['1'], ['2', 'Numpad2'], ['3'], ['↵', 'NumpadEnter']],
  [['Ctrl', '', 1.5], ['', '', 1.25], ['Alt', '', 1.25], ['Space', 'Space', 6.25], ['Alt', '', 1.25], ['', '', 1.25], ['Ctrl', '', 1.5], null, ['←', 'ArrowLeft'], ['↓', 'ArrowDown'], ['→', 'ArrowRight'], null, ['0', 'Numpad0', 2], ['.', 'NumpadDecimal']],
];
// code -> [player index, role]: role '' = move, 'A' or 'B'; player -1 = a key for everyone.
const KB_ROLE = {
  KeyW: [0, ''], KeyA: [0, ''], KeyS: [0, ''], KeyD: [0, ''], KeyF: [0, 'A'], Space: [0, 'A'], KeyG: [0, 'B'],
  ArrowUp: [1, ''], ArrowLeft: [1, ''], ArrowDown: [1, ''], ArrowRight: [1, ''], Enter: [1, 'A'], Period: [1, 'A'], ShiftRight: [1, 'B'], Slash: [1, 'B'],
  KeyI: [2, ''], KeyJ: [2, ''], KeyK: [2, ''], KeyL: [2, ''], KeyU: [2, 'A'], KeyO: [2, 'B'],
  Numpad8: [3, ''], Numpad4: [3, ''], Numpad5: [3, ''], Numpad6: [3, ''], Numpad2: [3, ''], Numpad0: [3, 'A'], NumpadDecimal: [3, 'B'], NumpadEnter: [3, 'B'],
  KeyZ: [-2, 'A'], KeyX: [-2, 'B'], Escape: [-1, ''], KeyH: [-1, ''], F1: [-1, ''], F11: [-1, ''],
};
// Move keys' directions, drawn as a little direction pad on the key.
const KB_DIR = {
  KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right',
  ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right',
  KeyI: 'up', KeyJ: 'left', KeyK: 'down', KeyL: 'right',
  Numpad8: 'up', Numpad4: 'left', Numpad5: 'down', Numpad6: 'right', Numpad2: 'down',
};
// A round gamepad face button (A or B) made of whole pixel rows, the letter in the key's colour.
function padButton(cx, cy, r, letter, fill, ink) {
  for (let j = -r; j < r; j++) {
    const hw = Math.round(Math.sqrt(r * r - (j + 0.5) * (j + 0.5)));
    g.rect(Math.round(cx) - hw, Math.round(cy) + j, hw * 2, 1, fill);
  }
  g.text(letter, Math.round(cx), Math.round(cy) + 0.5, { size: 8, color: ink, align: 'center', base: 'middle', bold: true });
}
// A direction pad (a plus of 3x3 cells) with the key's own direction lit; dir null lights every arm.
function dirPad(cx, cy, c, dir, col) {
  const x = Math.round(cx - c * 1.5), y = Math.round(cy - c * 1.5);
  const arms = { up: [1, 0], left: [0, 1], right: [2, 1], down: [1, 2] };
  g.alpha(0.35);
  g.rect(x + c, y, c, c * 3, col); g.rect(x, y + c, c * 3, c, col);
  g.alpha(1);
  for (const [d, [i, j]] of Object.entries(arms)) if (!dir || d === dir) g.rect(x + i * c, y + j * c, c, c, col);
}
function drawKeyboard(p, x0, y0, u) {
  KB_ROWS.forEach((row, r) => {
    let x = x0;
    const h = r === 0 ? u * 0.75 : u, y = y0 + (r === 0 ? 0 : u * 0.75 + 4 + (r - 1) * (u + 2));
    for (const k of row) {
      if (!k) { x += u * 0.5; continue; }
      const [label, code, kw = 1] = k, w = kw * u - 2, kh = h - 2;
      const role = code && KB_ROLE[code];
      const col = role ? (role[0] >= 0 ? p[PLAYER_KEYS[role[0]]] : role[0] === -1 ? p.purple : p.dim) : null;
      if (label || code) {
        g.rect(x, y, w, kh, col || p.bg2);
        if (!col) g.frame(x, y, w, kh, p.line);
        const btn = role && role[1], dir = KB_DIR[code], arrow = /^Arrow/.test(code || '');
        const ink = col ? p.bg : p.dim, cx = x + w / 2;
        if (arrow) { dirPad(cx, y + kh / 2, 4, dir, ink); }
        else if (btn || dir) {
          // wide keys: name on the left, button or pad on the right; 1-wide keys: name above it
          const side = kw > 1.4, sx = side ? x + w - 9 : cx, sy = side ? y + kh / 2 : y + kh - 6.5;
          g.text(label, side ? x + (w - 14) / 2 : cx, side ? y + kh / 2 : y + 5, { size: 8, color: ink, align: 'center', base: 'middle', bold: !!col });
          if (btn) padButton(sx, sy, 5, btn, p.bg, col);
          else dirPad(sx, sy, 3, dir, ink);
        } else g.text(label, cx, y + kh / 2, { size: 8, color: ink, align: 'center', base: 'middle', bold: !!col });
      }
      x += kw * u;
    }
  });
}
const Help = {
  open: false, t: 0,
  update(hEdge) {
    const a = input.any();
    this.t += 1 / 60;
    const tapped = tapsLogical().length > 0;
    if (this.t > 0.2 && (a.ap || a.bp || a.startP || a.escP || a.backP || tapped || hEdge)) { audio.play('back'); this.open = false; }
  },
  draw(p) {
    fillScreen(p.bg);
    g.text('CONTROLS', W / 2, 8, { size: 16, color: p.yellow, align: 'center', bold: true });
    g.text('Up to four players share one keyboard: each colour is one player. A and B are marked on the keys.', W / 2, 28, { size: 9, color: p.dim, align: 'center' });
    const u = 22.5;
    drawKeyboard(p, (W - 23 * u) / 2, 42, u);
    let y = 42 + u * 0.75 + 4 + 5 * (u + 2) + 6;
    const legend = [
      ['P1', 'W A S D', 'F or Space', 'G'],
      ['P2', 'arrow keys', 'Enter or .', 'right Shift or /'],
      ['P3', 'I J K L', 'U', 'O'],
      ['P4', 'numpad 8 4 5 6', 'numpad 0', 'numpad . or Enter'],
    ];
    legend.forEach((l, i) => {
      const yy = y + i * 13, col = p[PLAYER_KEYS[i]];
      g.text(l[0], 24, yy, { size: 9, color: col, bold: true });
      g.text('move', 56, yy, { size: 9, color: p.dim }); g.text(l[1], 86, yy, { size: 9, color: p.fg });
      padButton(224, yy + 5, 5, 'A', p.dim, p.bg); g.text(l[2], 234, yy, { size: 9, color: p.fg });
      padButton(364, yy + 5, 5, 'B', p.dim, p.bg); g.text(l[3], 374, yy, { size: 9, color: p.fg });
    });
    y += 4 * 13 + 6;
    const lines = [
      ['Alone?', 'Any of these keys work, and Z = A, X = B (grey keys).'],
      ['Esc', 'Pause a game (Esc again resumes). Game list: back to the players; there Esc ' + (CAN_QUIT() ? 'asks to quit.' : 'clears the players, then goes to the title.')],
      ['F11  H', 'F11: fullscreen.  H or F1: this screen (purple keys).'],
      ['Gamepad', 'Stick or D-pad: move. Bottom button: A. Right button: B. Start: pause. Up to four.'],
      ['Touch', 'Menus: tap. In a game: left half = stick, lower right = A, upper right = B; a button or key press hides them. Fuse Catch on your own: drag your buckets.'],
    ];
    for (const [k, t] of lines) {
      g.text(k, 24, y, { size: 9, color: p.yellow, bold: true });
      y = wrapText(t, 80, y, 540, 9, p.fg, 11, 'left') + 2;
    }
    if (Math.floor(this.t * 2) % 2 === 0) g.text('Press any button or tap to close', W / 2, H - 14, { size: 9, color: p.yellow, align: 'center', bold: true });
  },
};

// Two controller states as one: either may move, a button is down if it is down on either.
function mergeInput(a, b) {
  const o = { ...a };
  for (const k of Object.keys(b)) if (typeof b[k] === 'boolean') o[k] = !!(a[k] || b[k]);
  o.x = a.x || b.x; o.y = a.y || b.y;
  return o;
}

function drawTouch(p) {
  if (!input.touchUsed() || scene === Title || scene === Attract) return;
  // Back button, top left (in game: opens the pause menu on "Main menu").
  {
    const y = scene === Play ? 38 : 14;
    g.alpha(0.35);
    g.circle(18, y, 12, input.touch.back ? p.yellow : p.fg);
    g.alpha(1);
    g.poly([12, y, 20, y - 6, 20, y + 6], p.bg);
  }
  if (scene !== Play) return;
  g.text('II', W - 24, 30, { size: 14, color: p.dim, bold: true });
  if (dragPlay()) return; // played by dragging: no stick or buttons
  const t = input.touch;
  g.alpha(0.25);
  if (t.active) {
    const lx = (v) => (v * window.innerWidth - ox) / scale, ly = (v) => (v * window.innerHeight - oy) / scale;
    g.ring(lx(t.sx), ly(t.sy), 30, p.fg, 2);
    g.circle(lx(t.x), ly(t.y), 12, p.fg);
  } else g.ring(90, 290, 30, p.fg, 2);
  g.circle(560, 300, 24, t.a ? p.green : p.fg);
  g.circle(590, 210, 18, t.b ? p.red : p.fg);
  g.alpha(1);
  g.text('A', 560, 300, { size: 12, color: p.bg, align: 'center', base: 'middle', bold: true });
  g.text('B', 590, 210, { size: 10, color: p.bg, align: 'center', base: 'middle', bold: true });
}

// ---------- main loop ----------
let scale = 1, ox = 0, oy = 0, dpr = 1;
// The frame round the 640×360 picture on screens a little taller than 16:9 (see resize()).
// Games still play on 640×360: the HUD reaches up into the top rows and a floor strip fills the
// bottom ones; menus and overlays just cover them in the theme's background.
const MAX_EXTRA = 40;
let padT = 0, padB = 0;
// Cover the whole visible picture, frame rows included (overlays and fades).
function fillScreen(c) { g.rect(0, -padT, W, H + padT + padB, c); }
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  // Screens taller than 16:9 (16:10: Steam Deck 1280×800 is exactly 2× 640×400) get up to
  // MAX_EXTRA more rows instead of bars, half above and half below the 640×360 picture.
  const extra = clamp(Math.round((W * h) / w - H), 0, MAX_EXTRA);
  padT = Math.floor(extra / 2);
  padB = extra - padT;
  scale = Math.min(w / W, h / (H + extra));
  ox = (w - W * scale) / 2;
  oy = (h - (H + extra) * scale) / 2 + padT * scale; // (ox, oy) stays the 640×360 picture's corner
}
window.addEventListener('resize', resize);
resize();
input.init(canvas);
['keydown', 'pointerdown', 'touchstart'].forEach((e) => window.addEventListener(e, () => audio.unlock(), { passive: true }));
// Start the sound at once where that is allowed (the Android and desktop apps), so the title music
// plays without a press first; a browser keeps it waiting until the first key or touch. A gamepad
// button also tries again (it isn't a key press to the browser).
audio.unlock();

const STEP = 1 / 60;
let acc = 0, last = performance.now();
function tick(dt) {
  // A lone keyboard player may use every key, except on the join screen where keys mean new players.
  const hs = humans();
  const solo = scene !== Join && scene !== Title && hs.length === 1 && /^k\d$/.test(hs[0].device) ? hs[0].device : null;
  input.touch.pad = scene === Play && !Play.paused && !!game && !game.over && !dragPlay();
  input.poll(solo);
  if (!audio.running && Object.keys(input.devices).some((id) => id.startsWith('gp') && input.devices[id] && (input.devices[id].ap || input.devices[id].startP))) audio.unlock();
  // music: a lively loop on the title and join screens, a calmer one in the game list, each game's own tune in play
  // (the options screen keeps the music of the screen it was opened from)
  const ms = scene === Opts ? Opts.from : scene;
  audio.music(ms === Title || ms === Join ? 'title' : ms === Hub ? 'menu'
    : (ms === Play || ms === Turn || ms === Attract) && currentDef && !(game && game.over) ? 'game:' + ((game && game.musicName) || currentDef.id) : null,
    (ms === Play || ms === Attract) && game ? game.musicRate || 1 : 1);
  // screensaver: any input wakes it (and does nothing else); any idle screen starts it, a game in play too
  const active = inputActivity();
  if (scene === Attract) {
    if (active && Attract.armed) { Attract.wake(); input.anyKey = false; return; }
    if (!active) Attract.armed = true;
    sceneT += dt; Attract.update(dt); input.anyKey = false; return;
  }
  if (active || !settings.screensaver || Quit.open || Help.open) idleT = 0;
  else if ((idleT += dt) >= IDLE_SECS) { Attract.start(); input.anyKey = false; return; }
  if (Quit.open) { Quit.update(); input.anyKey = false; return; }
  const hk = input.pressedKey('KeyH') || input.pressedKey('F1'), hEdge = hk && !helpKey;
  helpKey = hk;
  if (Help.open) { Help.update(hEdge); input.anyKey = false; return; }
  if (hEdge && (scene === Title || scene === Join || scene === Hub || scene === Opts)) { openHelp(); return; }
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
  g.clip(0, -padT, W, H + padT + padB);
  fillScreen(p.bg);
  scene.draw();
  drawTouch(p);
  if (Help.open) Help.draw(p);
  if (Quit.open) Quit.draw(p);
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
  games: ALL_GAMES.map((d) => d.id),
  archived: ARCHIVED.map((d) => d.id),
  hubArchive(on) { Hub.openArchive(on); },
  get hubList() { return Hub.list().map((d) => d.id); },
  start(id, devices = ['k1'], mode = 'coop') {
    slots = devices.map((d) => ({ device: d, ...(/^cpu/.test(d) ? { bot: true } : {}) }));
    startGame(ALL_GAMES.find((d) => d.id === id), mode);
  },
  get match() { return match; },
  get slots() { return slots; },
  modes: Object.fromEntries(ALL_GAMES.map((d) => [d.id, gameModes(d)])),
  bots: ALL_GAMES.filter((d) => d.bot).map((d) => d.id), // games with computer players
  pick(id) { Hub.archive = ARCHIVED.some((d) => d.id === id); Hub.sel = Hub.list().findIndex((d) => d.id === id); Hub.row = 1; Hub.choose(Hub.list()[Hub.sel]); },
  get picker() { return Hub.picker ? { sel: Hub.picker.sel, mode: Hub.picker.modes[Hub.picker.sel] } : null; },
  step(frames = 60) { for (let i = 0; i < frames; i++) tick(STEP); render(); },
  get game() { return game; },
  get scene() { return scene === Attract ? 'screensaver' : scene === Play ? (Play.paused ? 'paused' : 'play') : scene === Over ? 'over' : scene === Turn ? 'turn' : scene === Hub ? (Hub.picker ? 'picker' : 'hub') : scene === Join ? 'join' : scene === Opts ? 'options' : 'title'; },
  hub() { if (!slots.length) slots = [{ device: 'k1' }]; go(Hub); },
  hubSel(i) { Hub.sel = i; Hub.row = 1; },
  get hubFocus() { return Hub.row === 1 ? 'game' : Hub.headButtons()[Hub.setSel].id; },
  options() { if (!slots.length) slots = [{ device: 'k1' }]; Opts.open(scene === Play ? Play : Hub); },
  optSel(label) { Opts.sel = Opts.items().findIndex((it) => it.label && it.label.startsWith(label)); }, // select an options line
  get opt() { const it = Opts.items()[Opts.sel]; return scene === Opts ? { label: it.label, value: it.value, locked: !!it.lock, from: Opts.from === Play ? 'paused' : 'hub' } : null; },
  get series() { return series ? { round: series.round, wins: { ...series.wins } } : null; },
  get overItems() { return Over.items(); },
  get settings() { return JSON.parse(JSON.stringify(settings)); },
  get optLabels() { return Opts.items().filter((it) => it.label).map((it) => it.label); },
  get optDemo() { return Opts.pv ? Opts.pv.def.id + ':' + Opts.pv.theme : null; },
  get quitOpen() { return Quit.open; },
  get touchUsed() { return input.touchUsed(); },
  get helpOpen() { return Help.open; },
  get music() { return audio.playing; },
  setTheme(i) { settings.theme = i; },
  idle(sec) { idleT += sec; }, // fast-forward the screensaver's idle timer
  get attract() { return scene === Attract ? { id: currentDef.id, mode: match.mode, players: game.n, t: Attract.t, len: Attract.len, volume: audio.duckLevel } : null; },
  get volumeFactor() { return audio.duckLevel; },
  attractNext() { if (scene === Attract) Attract.next(); },
  set screensaver(on) { settings.screensaver = on; },
  setDiff(i) { settings.diff = i; },
  get tooSmall() { const a = [...g.tooSmall]; g.tooSmall.clear(); return a; }, // texts drawn under TEXT_MIN since last read
  bot: null, // (playerIndex, game, player) => input state, for screenshots and GIFs
  manual: false, // true stops the real-time loop so captures can step frames exactly
};
