// High Five Garden — two gloves per player, one for each hand, slap flowers with faces out of the air.
// GPL-3.0-or-later.
//
// The left stick is the left glove and the right stick the right one (see "two hands" in dev/BUILDING.md).
// A glove nobody steers for a while flies along beside the other one, so the game also works with a single
// stick; A then spreads the two gloves apart. The team shares one bar of sunshine: flowers that get away and
// burrs take some, slapped flowers give some back, and the game ends when it is gone. Every garden runs on a
// clock and ends in a flower party, where nothing can go wrong.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { clamp } from '../util.js';

const FAST = 450, GRIP = 17; // a glove's top speed (px/s) and how quickly it gets there
const HAND = 15; // a glove's reach
const ALONE = 4; // seconds until a glove nobody steers joins the other one
const GAP = 46, WIDE = 150; // how far apart the pair flies, and with A held
const PARTY = 8;
const L = 22, B = 338; // top and bottom of the sky the gloves can reach

// what flies: points, radius, palette
const KINDS = {
  daisy: { pts: 1, r: 19 }, poppy: { pts: 2, r: 19 }, whirl: { pts: 2, r: 18 }, star: { pts: 3, r: 18 },
  puff: { pts: 2, r: 19 }, seed: { pts: 1, r: 9 },
  bloom: { pts: 15, r: 34 }, snail: { pts: 3, r: 19 }, cloud: { pts: 3, r: 20 }, burr: { pts: 0, r: 13 },
};

// ---------- sprites ----------
const GLOVE = [ // the left hand seen from behind, thumb inward (the right one is its mirror image)
  '...ll.ll.......', 'll.gg.gg.ll....', 'gg.gg.gg.gg....', 'gg.gg.gg.gg....', 'gg.gg.gg.gg.ll.', 'ggggggggggg.gg.',
  'gghhghhgggg.gg.', 'gghhhhhggggggg.', 'gghhhhhgggggg..', 'ggghhhgggggg...', '.gggghggggg....', '..gggggggg.....', '.cccccccccc....', '.cdcdcdcdcd....'];
const FIST = [
  '...............', '...............', '.ll.ll.ll......', 'lgglgglggll....', 'gggggggggggll..', 'ggggggggggggg..',
  'gghhghhgggggg..', 'gghhhhhggggg...', 'gghhhhhggggg...', 'ggghhhgggggg...', '.gggghggggg....', '..gggggggg.....', '.cccccccccc....', '.cdcdcdcdcd....'];
const SNAIL = [
  '.....sssss......', '...sssssssss....', '..sswwwwwwsss.b.b', '..swwssssswss.b.b', '.sswssswwswsswbwb', '.sswsswsswwssdbdb', '.sswsswwsswssbbbb', '.ssswssssswssbbbb',
  '..sswwwwwwssbbbb.', '...sssssssbbbbb..', 'bbbbbbbbbbbbbb...', '.bbbbbbbbbbbb....'];
const CLOUD = [
  '......wwww.......', '....wwwwwwww.....', '..wwwwwwwwwwwww..', '.wwwwdwwwwdwwwww.', 'wwwwwdwwwwdwwwwww', 'wwwwwwwddwwwwwwww', '.wwwwwwwwwwwwwww.', '..1..2..3..4..5..', '.1..2..3..4..5...', '.1..2..3..4..5...'];

// Flowers are painted by a small formula on a coarse grid, so that they can spin and stay blocky:
// p petal, q a petal's light side, c the face, e its rim.
const STEPS = 6; // pictures from one petal to the next
const FLOWER = {
  daisy: { n: 8, at: (x, y, a, d) => petals(x, y, a, 8, 5.7, 2.3), core: 4.4 },
  poppy: { n: 4, at: (x, y, a, d) => petals(x, y, a, 4, 4.7, 3.5), core: 4.2 },
  star: { n: 5, at: (x, y, a, d) => d < 5.6 + 2.6 * Math.cos(5 * a), core: 4 },
  whirl: { n: 4, at: (x, y, a, d) => d < 8.2 && ((((a + d * 0.09) / (Math.PI / 2)) % 1) + 1) % 1 < 0.62, core: 3.9 },
  puff: { n: 10, at: (x, y, a, d) => petals(x, y, a, 10, 7, 1.35) || (d < 6.4 && Math.cos(10 * a) > 0.86), core: 4 },
  burr: { n: 8, at: (x, y, a, d) => d < 5.4 + 2.9 * Math.abs(Math.cos(4 * a)) ** 3, core: 0 },
  bloom: { n: 6, at: (x, y, a, d) => petals(x, y, a, 6, 5.4, 3), core: 4.6 },
};
function petals(x, y, a, n, far, r) {
  const k = Math.round((a / (2 * Math.PI)) * n) * ((2 * Math.PI) / n), d = Math.hypot(x, y);
  return Math.hypot(d * Math.cos(a - k) - far, d * Math.sin(a - k)) < r;
}
const painted = {};
function flower(kind, step) {
  const id = kind + step;
  if (painted[id]) return painted[id];
  const F = FLOWER[kind], turn = (step / STEPS) * ((2 * Math.PI) / F.n), rows = [];
  for (let j = 0; j < 18; j++) {
    let s = '';
    for (let i = 0; i < 18; i++) {
      const x = i - 8.5, y = j - 8.5, d = Math.hypot(x, y);
      s += d < F.core - 0.9 ? 'c' : d < F.core ? 'e' : F.at(x, y, Math.atan2(y, x) - turn, d) ? (x + y < -3.5 ? 'q' : 'p') : '.';
    }
    rows.push(s);
  }
  return (painted[id] = rows);
}

// ---------- colours ----------
const looks = new WeakMap();
function colours(P) {
  let C = looks.get(P);
  if (C) return C;
  const dark = P.mode === 'dark', W = '#ffffff', K = '#000000';
  const white = dark ? mix(P.fg, W, 0.75) : mix(P.bg, W, 0.85), black = dark ? mix(P.bg, K, 0.6) : mix(P.fg, K, 0.35);
  const lt = (c, k) => mix(c, white, k), lo = (c, k) => mix(c, black, k), cream = mix(lt(P.orange, 0.72), P.yellow, 0.12), bad = foe(P, ['purple', 'fg']);
  const f = (p, c) => ({ p, q: lt(p, 0.42), c, e: lo(c, 0.22), outline: black });
  C = {
    P, dark, white, black, cream, lt, lo,
    map: {
      daisy: f(dark ? lt(P.cyan, 0.72) : white, P.orange), poppy: f(P.pink, cream), star: f(mix(P.cyan, P.green, 0.12), lt(P.orange, 0.55)),
      whirl: f(P.orange, lt(P.cyan, 0.5)), puff: f(dark ? white : lo(white, 0.14), lt(mix(P.green, P.cyan, 0.5), 0.45)),
      bloom: f(mix(P.pink, P.orange, 0.45), cream), burr: { p: lo(bad, 0.7), q: lo(bad, 0.42), c: bad, e: bad, outline: dark ? lt(bad, 0.3) : black },
      snail: { s: lt(P.pink, 0.1), w: lt(P.pink, 0.75), b: cream, d: black, outline: black },
      cloud: { w: white, d: black, 1: P.red, 2: P.orange, 3: P.yellow, 4: P.green, 5: P.blue, outline: black },
      sad: f(mix(P.dim, black, 0.2), P.dim),
    },
    glove: {}, party: [P.pink, P.orange, P.yellow, P.green, P.cyan, P.purple],
  };
  looks.set(P, C);
  return C;
}
const gloveMap = (C, col) => C.glove[col] || (C.glove[col] = { g: col, l: mix(col, C.white, 0.5), h: mix(col, C.white, 0.72), c: C.white, d: mix(C.white, col, 0.55), outline: C.black });

// Sprites are painted once onto a small canvas and copied from there; without a page (tests under node) they
// are drawn cell by cell.
let baked = new WeakMap();
function stamp(g, rows, x, y, px, map, flip = false) {
  if (typeof document === 'undefined') { g.pix(rows, x, y, px, map, { flip }); return; }
  let m = baked.get(map);
  if (!m) baked.set(map, (m = new Map()));
  let s = m.get(rows);
  const w = Math.max(...rows.map((r) => r.length)) + 2, h = rows.length + 2;
  if (!s) {
    s = document.createElement('canvas'); s.width = w * 2; s.height = h;
    s.oncontextrestored = () => { baked = new WeakMap(); }; // (a phone may drop pictures while the app sleeps)
    const q = Object.create(g); q.ctx = s.getContext('2d');
    q.pix(rows, w / 2, h / 2, 1, map); q.pix(rows, w * 1.5, h / 2, 1, map, { flip: true });
    m.set(rows, s);
  }
  const c = g.ctx;
  c.imageSmoothingEnabled = false;
  c.drawImage(s, flip ? w : 0, 0, w, h, x - (w * px) / 2, y - (h * px) / 2, w * px, h * px);
  c.imageSmoothingEnabled = true;
}

// ---------- the game ----------
const asleep = (h) => h.idle > ALONE && !h.off; // nobody is playing with it: flowers fly past
class HighFiveGarden extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'GARDEN';
    this.showLives = false;
    this.sun = 1; // the bar of sunshine
    this.shown = 1;
    this.things = []; this.fx = []; this.notes = []; this.rings = [];
    this.flash = 0; this.slow = 0; this.rain = 0; this.high5 = 0; this.pops = 0;
    this.easy = this.diff.assist ? 1 : 0;
    // what a flower that gets away and a burr cost, by difficulty (four lives on Normal: a burr takes a fifth)
    this.cost = { miss: 0.18 / this.diff.lives, burr: 0.8 / this.diff.lives };
    this.share = 1 + 0.3 * (this.n - 1); // more hands: each flower weighs less
    if (this.versus) { this.lastLevel = 3; for (const p of this.players) p.lives = Infinity; }
    for (const p of this.players) {
      p.hands = [0, 1].map((k) => ({ k, p, x: 0, y: 0, vx: 0, vy: 0, idle: 0, off: false, calm: 0, ouch: 0, hit: 0, tail: [], finger: null }));
      p.combo = 0; p.comboT = 0; p.popped = 0; p.best = 0; p.ready = 0; p.fives = 0; p.boost = 0;
      this.home(p);
    }
    this.newGarden(1);
  }
  home(p) {
    const w = 640 / this.n, x = w * (p.i + 0.5), d = Math.min(90, w * 0.26);
    p.hands[0].x = x - d; p.hands[1].x = x + d;
    for (const h of p.hands) { h.y = 210; h.vx = h.vy = 0; h.tail = []; }
    p.x = x; p.y = 210;
  }
  spawn(p) { this.home(p); }

  newGarden(level) {
    this.level = level;
    this.phase = 'ready';
    this.pt = 0; // seconds into the phase
    this.wait = level === 1 ? 2.6 : 1.5;
    this.length = this.versus ? 20 : level === 1 ? 24 : 28;
    this.time = this.length;
    this.next = 0;
    this.lastX = 320;
    this.sum = { pops: 0, best: 0, fives: 0, score: this.score };
    for (const p of this.players) p.popped = 0;
    // every garden brings something new; from the sixth on they mix a twist in
    this.twist = level < 6 ? null : ['tiny', 'giant', 'breeze', 'topsy'][(level + Math.floor(this.r() * 2)) % 4];
    if (level === 4) this.twist = 'breeze';
    this.size = this.twist === 'tiny' ? 0.78 : this.twist === 'giant' ? 1.35 : 1;
    this.rise = 1 + (this.easy ? 0.05 : 0.12) * (level - 1) + (this.easy ? 0.01 : 0.035) * this.n * Math.max(0, level - 4) ** 2; // later gardens forgive less
    this.pace = this.diff.speed * (1 + 0.06 * Math.min(level - 1, 12)) * (this.twist === 'giant' ? 0.85 : 1);
    // when the special ones come, in seconds on the clock
    const T = this.length, r = this.r;
    this.plan = [{ at: T * r.range(0.5, 0.6), kind: 'cloud' }];
    if (level > 1) this.plan.push({ at: T * r.range(0.25, 0.4), kind: 'snail' });
    if (level > 2 || this.versus) this.plan.push({ at: T * r.range(0.72, 0.8), kind: 'bloom' });
    if (level > 4) this.plan.push({ at: T * r.range(0.3, 0.36), kind: 'bloom' });
    if (level > 1) this.say('GARDEN ' + level + (this.twist ? ': ' + { tiny: 'LITTLE ONES', giant: 'GIANTS', breeze: 'A BREEZE', topsy: 'UPSIDE DOWN' }[this.twist] : ''), 1.4);
  }
  get party() { return this.phase === 'party'; }
  get musicRate() { return this.phase === 'party' ? 1.35 : this.phase === 'play' && this.time < 6 ? 1.12 : 1; }

  // ---- flowers ----
  // way: 'toss' (up from below and down again), 'cross' (from one side to the other), 'sink' (down from above)
  launch(kind, way, x, o = {}) {
    const r = this.r, K = KINDS[kind], z = kind === 'burr' || kind === 'bloom' || kind === 'seed' ? 1 : this.size, v = this.pace * (o.v || 1);
    const q = { kind, r: K.r * z, z, x, y: 0, vx: 0, vy: 0, g: 0, a: r() * 6, spin: r.range(0.8, 2.2) * r.sign(), age: 0, seen: false, blink: r() * 4, free: this.party || !!o.free, sway: this.twist === 'breeze' ? 60 : 0 };
    if (way === 'toss') {
      const up = o.h ?? r.range(170, 275);
      q.g = 125 * v * v; q.y = B + 24 + q.r; q.vy = -Math.sqrt(2 * q.g * (up + q.r + 24));
      q.vx = o.vx ?? clamp((320 - x) * r.range(0, 0.22), -45, 45);
    } else if (way === 'cross') {
      const s = x < 320 ? 1 : -1;
      q.x = s > 0 ? -q.r - 8 : 648 + q.r; q.y = o.y ?? r.range(70, 250); q.vx = s * 105 * v; q.sway += 26;
    } else { q.y = L - q.r - 8; q.vy = 72 * v; q.sway += 24; }
    if (o.lag) { q.lag = o.lag; }
    this.things.push(q);
    return q;
  }
  // a place to come from that isn't where the last one came from
  spot() {
    let x = 320;
    for (let k = 0; k < 8; k++) { x = this.r.range(50, 590); if (Math.abs(x - this.lastX) > 90) break; }
    return (this.lastX = x);
  }
  pickKind() {
    const v = this.level, u = this.r();
    if (v > 2 && u < 0.12) return 'puff';
    if (v > 1 && u < 0.28) return 'star';
    return u < 0.55 ? 'daisy' : u < 0.8 ? 'poppy' : 'whirl';
  }
  // the next thing or little group of things; returns how many came
  volley() {
    const r = this.r, u = r(), kind = this.pickKind(), party = this.party || this.rain > 0, topsy = this.twist === 'topsy';
    const way = topsy ? 'sink' : u < 0.72 || this.level === 1 ? 'toss' : u < 0.88 ? 'cross' : 'sink';
    const w = r();
    if (party) { // garlands: rows, arches and pairs that one sweep can clear
      const x = this.spot(), n = 4 + r.int(0, 1), dir = x < 320 ? 1 : -1;
      if (w < 0.4) { const h = r.range(150, 250); for (let k = 0; k < n; k++) this.launch(kind, 'toss', clamp(x + dir * k * 46, 30, 610), { h: h + Math.sin((k / (n - 1)) * 3.14) * 30, vx: 0, free: true }); }
      else if (w < 0.7) { const y = r.range(80, 230); for (let k = 0; k < n; k++) this.launch(kind, 'cross', x, { y: y + (k % 2) * 26, v: 1.3, lag: k * 0.33, free: true }); }
      else for (const s of [-1, 1]) for (let k = 0; k < 2; k++) this.launch(kind, 'toss', 320 + s * (90 + k * 50 + (x % 90)), { h: 200 + k * 34, vx: 0, free: true });
      return n;
    }
    if (w < 0.3) { // a pair, one for each hand
      const d = r.range(95, 235), h = r.range(180, 265), y = r.range(80, 230);
      for (const s of [-1, 1]) this.launch(kind, way, 320 + s * d, way === 'cross' ? { y } : { h, vx: 0 });
      return 2;
    }
    if (w < 0.3 + Math.min(0.2, 0.05 * this.level) && way !== 'cross') { // three in a row
      const x = clamp(this.spot(), 100, 540), h = r.range(180, 250), vx = clamp((320 - x) * 0.1, -20, 20);
      for (const k of [-1, 0, 1]) this.launch(kind, way, x + k * 47, { h: h - Math.abs(k) * 18, vx });
      return 3;
    }
    this.launch(kind, way, this.spot());
    return 1;
  }
  burrTime() {
    if (this.level < 2) return;
    this.burrT = (this.burrT ?? 2.5) - this.dt;
    if (this.burrT > 0) return;
    this.burrT = this.r.range(3.4, 5.4) / (this.diff.density * (1 + 0.09 * (this.level - 2)));
    if (this.things.filter((q) => q.kind === 'burr').length < 1 + Math.min(3, Math.floor(this.level / 2))) this.launch('burr', this.r() < 0.6 ? 'toss' : 'cross', this.spot(), { v: 0.85 });
  }

  // ---- slaps ----
  slap(q, h) {
    const p = h.p, K = KINDS[q.kind];
    if (q.kind === 'burr') {
      q.gone = true; h.ouch = 0.9; h.vx = -h.vx * 0.5; h.vy = -h.vy * 0.5; this.flash = 0.45; this.shake = 0.18; this.drop(p); this.sfx('hit', 0.7);
      this.burst(q.x, q.y, colours(this.pal).map.burr.c, 10, 150);
      if (this.versus) { const lose = Math.min(p.score, 10); p.score -= lose; this.score -= lose; this.note(q.x, q.y - 16, lose ? '-' + lose : 'OUCH', 'red'); }
      else { this.sun -= this.cost.burr * (this.n > 1 ? 0.75 : 1); this.note(q.x, q.y - 16, 'OUCH', 'red'); }
      return;
    }
    if (q.kind === 'bloom' && !q.done) { // wants two different gloves at (nearly) the same time
      if (q.first && q.first !== h && this.t - q.firstT < 0.7) { q.done = true; this.boom(q, [q.first.p, p]); return; }
      if (q.first !== h || this.t - q.firstT > 0.5) { if (q.first !== h) this.sfx('bounce', 0.8); q.first = h; }
      q.firstT = this.t;
      return;
    }
    q.gone = true;
    h.hit = 0.16;
    const C = this.link(p), bonus = C > 2 ? (this.versus ? Math.min(5, C - 2) : Math.min(50, 5 * (C - 1))) : 0, twice = (this.twist === 'tiny' ? 2 : 1) * (this.versus && this.party && this.level === 3 ? 2 : 1);
    const pts = (K.pts + bonus) * twice;
    this.add(pts, p);
    this.pops++; this.sum.pops++; p.popped++;
    if (!this.party) this.sun = Math.min(1, this.sun + (0.007 + 0.002 * Math.min(8, C)) * (this.easy ? 1.4 : 1) / this.share);
    if (bonus) { this.cheer = this.note(q.x, q.y - 20, 'x' + C + '  +' + pts, 'yellow', 12 + Math.min(8, C * 0.5), this.cheer); }
    else this.note(q.x, q.y - 18, '+' + pts, 'white');
    this.sfx('pop', 0.85 + Math.min(16, C) * 0.05);
    this.fx.push({ kind: q.kind, x: q.x, y: q.y, vx: h.vx * 0.25, vy: h.vy * 0.25 - 40, t: 0, z: q.z, a: q.a });
    if (q.kind === 'puff') for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.62; this.things.push({ kind: 'seed', r: KINDS.seed.r, z: 1, x: q.x + Math.cos(a) * 20, y: q.y + Math.sin(a) * 20, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, g: 46, a: 0, spin: 0, age: 0, seen: true, blink: 0, free: true, sway: 20, young: 0.22 }); }
    if (q.kind === 'snail') { this.slow = 5; this.say('SLOW SNAIL', 1); this.sfx('power'); this.ring(q.x, q.y, 'purple', 260); }
    if (q.kind === 'cloud') { this.rain = 5; this.next = 0.2; this.say('FLOWER SHOWER', 1); this.sfx('power'); this.ring(q.x, q.y, 'cyan', 260); }
  }
  // a combo: slaps that follow one another quickly (the whole team's together in co-op)
  link(p) {
    const w = this.versus ? p : this;
    w.combo = (w.comboT > 0 ? w.combo || 0 : 0) + 1;
    w.comboT = (0.85 + 0.35 * this.easy) / (this.versus ? 1 : 1 + 0.9 * (this.n - 1)) * (this.party ? 1.15 : 1);
    if (w.combo > this.sum.best) this.sum.best = w.combo;
    p.best = Math.max(p.best, w.combo);
    return w.combo;
  }
  drop(p) { const w = this.versus ? p : this; w.combo = 0; w.comboT = 0; }
  // the big bloom bursts and takes every flower on screen with it
  boom(q, who) {
    q.gone = true;
    for (const p of new Set(who)) this.add(who[0] === who[1] ? KINDS.bloom.pts : Math.ceil(KINDS.bloom.pts / 2), p);
    this.note(q.x, q.y - 30, 'BIG BLOOM +' + KINDS.bloom.pts, 'yellow', 16);
    this.sun = Math.min(1, this.sun + 0.15); this.shake = 0.2;
    this.sfx('boom'); this.sfx('win'); this.ring(q.x, q.y, 'orange', 700);
    for (let k = 0; k < 6; k++) this.fx.push({ kind: 'bloom', x: q.x, y: q.y, vx: Math.cos(k * 1.05) * 210, vy: Math.sin(k * 1.05) * 170 - 40, t: 0, z: 1.2, a: k });
    this.wave = { x: q.x, y: q.y, r: 30, by: who };
  }
  // two gloves meet palm to palm: your own clap, or a high five with somebody else
  clap(h, o) {
    const x = (h.x + o.x) / 2, y = (h.y + o.y) / 2, five = h.p !== o.p;
    h.hit = o.hit = 0.2;
    if (five) {
      h.p.ready = o.p.ready = 7; this.high5++; this.sum.fives++; h.p.fives++; o.p.fives++;
      if (!this.versus) { this.add(5, h.p); this.add(5, o.p); this.sun = Math.min(1, this.sun + 0.08); }
      this.note(x, y - 24, this.versus ? 'HIGH FIVE!' : 'HIGH FIVE! +10', 'yellow', 13); this.sfx('coin'); this.ring(x, y, 'yellow', 70);
    } else { h.p.clapT = 1.2; this.sfx('smallboom'); this.ring(x, y, 'fg', 46); }
    for (const q of this.things) if (!q.gone && !q.lag && q.kind !== 'burr' && q.kind !== 'bloom' && Math.hypot(q.x - x, q.y - y) < (five ? 78 : 50)) this.slap(q, Math.hypot(q.x - h.x, q.y - h.y) < Math.hypot(q.x - o.x, q.y - o.y) ? h : o);
  }
  note(x, y, text, col, size = 10, old = null) {
    if (old && old.t > 0) old.t = Math.min(old.t, 0.12);
    const n = { x: clamp(x, 60, 580), y: Math.max(L + 14, y), text, col, size, t: 0.75 };
    this.notes.push(n);
    return n;
  }
  ring(x, y, col, max) { this.rings.push({ x, y, col, max, t: 0 }); }

  // ---- gloves ----
  steer(p, dt) {
    const I = p.input || {}, hs = p.hands, one = I.one || I.rx === undefined;
    const want = [[I.lx ?? I.x ?? 0, I.ly ?? I.y ?? 0], [I.rx || 0, I.ry || 0]];
    let fingers = null;
    if (this.touches && p === this.players.find((q) => !q.bot)) {
      fingers = this.touches;
      for (const h of hs) if (h.finger != null && !fingers.some((f) => f.id === h.finger)) h.finger = null;
      for (const f of fingers) if (!hs.some((h) => h.finger === f.id)) { const o = hs.filter((h) => h.finger == null).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0]; if (o) o.finger = f.id; }
    }
    for (const h of hs) {
      const f = fingers && h.finger != null ? fingers.find((q) => q.id === h.finger) : null, [ix, iy] = want[h.k], on = f || ix || iy;
      if (on) { h.idle = 0; h.off = false; } else h.idle += dt;
      h.want = f ? [f.x, f.y - 14] : null; h.ix = ix; h.iy = iy;
    }
    // a glove nobody steers flies along beside the other one
    for (const h of hs) { const o = hs[1 - h.k]; if (!h.off && h.idle > (one && h.k ? 0 : ALONE) && o.idle < 0.3 && !o.off) h.off = true; }
    const gap = I.a ? WIDE : GAP;
    for (const h of hs) if (!h.off) this.push(p, h, dt);
    for (const h of hs) if (h.off) { const o = hs[1 - h.k]; this.chase(h, clamp(o.x + (h.k ? gap : -gap) + o.vx / 12, 14, 626), o.y + o.vy / 12, dt, FAST * 1.4, 12); }
    // the pair spreads evenly: the leading glove gives way at the edge of the picture
    for (const h of hs) {
      const px = h.x, py = h.y;
      if (!(h.ouch > 0)) { h.x = clamp(h.x + h.vx * dt, 14, 626); h.y = clamp(h.y + h.vy * dt, L + 14, B - 8); } else { h.ouch -= dt; h.x = clamp(h.x + h.vx * dt * 0.4, 14, 626); h.y = clamp(h.y + h.vy * dt * 0.4, L + 14, B - 8); }
      if (h.hit > 0) h.hit -= dt;
      const v = Math.hypot(h.x - px, h.y - py) / dt;
      h.calm = v < 40 ? h.calm + dt : 0; // a glove held still is safe from burrs
      h.px = px; h.py = py;
      h.tail.push([h.x, h.y]); if (h.tail.length > 14) h.tail.shift();
    }
    const lead = hs[0].idle <= hs[1].idle ? hs[0] : hs[1];
    p.x = lead.x; p.y = lead.y;
  }
  push(p, h, dt) {
    if (h.want) { this.chase(h, h.want[0], h.want[1], dt, 1300, 16); return; }
    let ix = h.ix, iy = h.iy;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    // a helping hand: a glove already on its way toward a flower bends a little more toward it
    if (len > 0.3 && !p.bot) {
      let best = null, bd = 90;
      for (const q of this.things) {
        if (q.kind === 'burr' || q.lag) continue;
        const dx = q.x - h.x, dy = q.y - h.y, d = Math.hypot(dx, dy);
        if (d < bd && d > 1 && (dx * ix + dy * iy) / d / Math.min(1, len) > 0.72) { bd = d; best = [dx / d, dy / d]; }
      }
      if (best) { const k = 0.3 + 0.3 * this.easy, m = Math.min(1, len); ix = ix * (1 - k) + best[0] * m * k; iy = iy * (1 - k) + best[1] * m * k; }
    }
    const k = 1 - Math.exp(-GRIP * dt);
    h.vx += (ix * FAST - h.vx) * k; h.vy += (iy * FAST - h.vy) * k;
  }
  chase(h, x, y, dt, fast, k) {
    const dx = (x - h.x) * k, dy = (y - h.y) * k, d = Math.hypot(dx, dy), m = d > fast ? fast / d : 1;
    h.vx = dx * m; h.vy = dy * m;
  }

  update(dt) {
    this.dt = dt;
    const C = this.phase;
    this.pt += dt;
    for (const p of this.players) { this.steer(p, dt); p.ready = Math.max(0, p.ready - dt); p.clapT = Math.max(0, (p.clapT || 0) - dt); }
    for (const w of this.versus ? this.players : [this]) if (w.comboT > 0) w.comboT -= dt;
    if (this.versus) { // whoever is well behind gets bigger gloves until they have caught up
      const top = Math.max(...this.players.map((p) => p.score));
      for (const p of this.players) p.boost += ((top > 25 && p.score < top * 0.8 ? 1 : 0) - p.boost) * Math.min(1, dt * 2);
    }
    if (this.flash > 0) this.flash -= dt;
    this.shown += (this.sun - this.shown) * Math.min(1, dt * 7);
    for (const f of this.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 260 * dt; }
    this.fx = this.fx.filter((f) => f.t < 0.55);
    for (const n of this.notes) { n.t -= dt; n.y -= 26 * dt; }
    this.notes = this.notes.filter((n) => n.t > 0);
    for (const q of this.rings) q.t += dt * 2.2;
    this.rings = this.rings.filter((q) => q.t < 1);
    if (this.over) return;

    const go = C === 'play' || C === 'party';
    if (go) {
      const was = Math.ceil(this.time);
      this.time = Math.max(0, this.time - dt);
      if (Math.ceil(this.time) !== was && this.time < 3 && this.time > 0) this.sfx('tick');
      if (this.rain > 0) this.rain -= dt;
      this.next -= dt * (this.things.length ? 1 : 2.5); // an empty sky doesn't stay empty
      if (this.next <= 0 && this.time > (this.party ? 1.6 : 1)) {
        const n = this.volley(), base = this.party ? 0.62 : this.rain > 0 ? 0.95 : 0.62 + 0.42 * n;
        // more hands, more flowers; a little brisker from garden to garden
        this.next = base / ((this.party ? 0.75 + 0.25 * this.diff.density : this.diff.density) * (1 + 0.08 * Math.min(12, this.level - 1)) * (1 + 0.5 * (this.n - 1)) * (this.party ? 1 : Math.min(1, 0.75 + this.pt * 0.02)));
      }
      if (C === 'play') {
        this.burrTime();
        for (const q of this.plan) if (!q.used && this.time <= q.at) { q.used = true; const x = this.spot(); this.launch(q.kind, q.kind === 'bloom' ? 'toss' : this.r() < 0.5 ? 'cross' : 'toss', q.kind === 'bloom' ? clamp(x, 170, 470) : x, { v: q.kind === 'bloom' ? 0.72 : 0.85, h: q.kind === 'bloom' ? 215 : 240, free: true }); }
      }
    }
    this.fly(dt * (this.slow > 0 ? 0.45 : 1));
    if (this.slow > 0) this.slow -= dt;
    this.touch();
    if (this.wave) {
      this.wave.r += 620 * dt;
      for (const q of this.things) if (!q.gone && !q.lag && q.kind !== 'bloom' && Math.hypot(q.x - this.wave.x, q.y - this.wave.y) < this.wave.r) { if (q.kind === 'burr') { q.gone = true; this.burst(q.x, q.y, this.pal.dim, 6); } else { const p = this.wave.by[this.pops % this.wave.by.length]; this.slap(q, p.hands[0]); } }
      if (this.wave.r > 700) this.wave = null;
    }
    this.things = this.things.filter((q) => !q.gone);
    this.extra = go ? 'TIME ' + Math.ceil(this.time) : '';
    if (!this.versus && this.sun <= 0) { this.sun = 0; this.end(false); return; }

    if (C === 'ready' && this.pt > this.wait) { this.phase = 'play'; this.pt = 0; this.next = 0; this.sfx('select'); }
    else if (C === 'play' && this.time <= 0) { // let the last ones go, then the party
      for (const q of this.things) { q.gone = true; this.fx.push({ kind: q.kind, x: q.x, y: q.y, vx: 0, vy: -30, t: 0.2, z: q.z, a: q.a }); }
      this.things = []; this.slow = this.rain = 0; this.phase = 'cheer'; this.pt = 0; this.banner = null; this.sfx('win');
    } else if (C === 'cheer' && this.pt > 1.5) { this.phase = 'party'; this.pt = 0; this.time = PARTY; this.next = 0; }
    else if (this.phase === 'party' && this.time <= 0 && (!this.things.length || this.pt > PARTY + 1.2)) {
      for (const q of this.things) this.fx.push({ kind: q.kind, x: q.x, y: q.y, vx: 0, vy: -30, t: 0.2, z: q.z, a: q.a });
      this.things = []; this.drop(this); this.players.forEach((p) => this.drop(p));
      this.phase = 'tally'; this.pt = 0; this.sfx('extra');
      if (this.versus && this.level >= this.lastLevel) this.end(true);
    } else if (C === 'tally' && this.pt > 2.6) { this.sun = Math.min(1, this.sun + (this.easy ? 0.4 : 0.25)); this.newGarden(this.level + 1); }
  }
  fly(dt) {
    for (const q of this.things) {
      if (q.lag > 0) { q.lag -= dt; continue; }
      q.age += dt; q.a += q.spin * dt; q.vy += q.g * dt;
      if (q.young > 0) q.young -= dt;
      const s = q.sway * Math.cos(q.age * 2.4 + q.blink);
      if (q.g) q.x += (q.vx + s) * dt; else if (q.vx) { q.x += q.vx * dt; q.y += s * dt; } else q.x += s * dt;
      q.y += q.vy * dt;
      q.x = q.vx && !q.g ? q.x : clamp(q.x, q.r, 640 - q.r);
      if (!q.seen && q.y > L && q.y < B && q.x > 0 && q.x < 640) q.seen = true;
      if (q.seen && ((q.vy > 0 && q.y > B + 26 + q.r) || q.x < -q.r - 14 || q.x > 654 + q.r)) {
        q.gone = true;
        if (q.free || q.kind === 'burr' || this.versus || this.phase !== 'play') continue;
        this.sun -= (this.cost.miss * (this.level === 1 ? 0.6 : this.rise)) / this.share;
        this.fx.push({ kind: q.kind, sad: true, x: clamp(q.x, 16, 624), y: B - 14, vx: 0, vy: -70, t: 0, z: q.z * 0.6, a: 0 });
        this.sfx('bounce', 0.45);
      }
    }
  }
  touch() {
    const all = this.players.flatMap((p) => p.hands);
    for (const q of this.things) {
      if (q.gone || q.lag > 0 || q.young > 0) continue;
      const bad = q.kind === 'burr', reach = q.r + (bad ? 8 : HAND + 4 * this.easy);
      let who = null, wd = 1e9; // the nearest glove gets it
      for (const h of all) {
        if (h.ouch > 0 || asleep(h) || (bad && (h.calm > 0.12 || (h.off && h.p.hands[1 - h.k].calm > 0.12)))) continue;
        // the whole stretch the glove swept since the last step counts
        const dx = h.x - h.px, dy = h.y - h.py, dd = dx * dx + dy * dy, u = dd ? clamp(((q.x - h.px) * dx + (q.y - h.py) * dy) / dd, 0, 1) : 0;
        const d = Math.hypot(q.x - h.px - dx * u, q.y - h.py - dy * u) - (bad ? 0 : h.p.boost * 9);
        if (d < reach) { if (q.kind === 'bloom') { this.slap(q, h); if (q.gone) break; } else if (d < wd) { wd = d; who = h; } }
      }
      if (who) this.slap(q, who);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 24 || a.off || b.off || a.ouch > 0 || b.ouch > 0) continue;
      const near = Math.hypot(a.vx - b.vx, a.vy - b.vy);
      if (a.p === b.p ? !(a.p.clapT > 0) && near > 260 : !(a.p.ready > 0) && !(b.p.ready > 0) && near > 90) this.clap(a, b);
    }
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score; }

  // ---------- drawing ----------
  draw(g) {
    const P = this.pal, C = colours(P);
    backdrop(g, C, (this.level - 1) % SCENES.length);
    if (this.slow > 0) { g.alpha(0.16 * Math.min(1, this.slow)); g.rect(0, L, 640, 338, P.purple); g.alpha(1); }
    if (this.party || this.phase === 'cheer' || this.rain > 0) this.drawFrame(g, C);
    for (const q of this.things) if (!(q.lag > 0)) this.drawThing(g, C, q);
    for (const q of this.rings) { const n = 20, r = 10 + q.max * q.t; g.alpha(1 - q.t); for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; g.rect(q.x + Math.cos(a) * r - 3, q.y + Math.sin(a) * r - 3, 6, 6, P[q.col]); } g.alpha(1); }
    for (const p of this.players) this.drawTail(g, C, p);
    for (const p of this.players) this.drawHands(g, C, p);
    for (const f of this.fx) this.drawPop(g, C, f);
    for (const n of this.notes) { g.alpha(Math.min(1, n.t * 4)); label(g, C, n.text, n.x, n.y, n.size, P[n.col] || C.white); }
    g.alpha(1);
    if (this.flash > 0) { g.alpha(this.flash * 0.7); for (const [x, y, w, h] of [[0, L, 640, 12], [0, 348, 640, 12], [0, L, 12, 338], [628, L, 12, 338]]) g.rect(x, y, w, h, P.red); g.alpha(1); }
    if (!this.versus) this.drawSun(g, C);
    if (this.phase === 'ready' && this.level === 1) this.drawHello(g, C);
    if (this.phase === 'cheer') bigWords(g, C, 'FLOWER PARTY!', 320, 150, this.pt);
    if (this.phase === 'tally') this.drawTally(g, C);
  }
  drawFrame(g, C) {
    const s = Math.floor(this.t * 6), c = C.party;
    for (let i = 0; i < 40; i++) { g.rect(i * 16, L, 16, 5, c[(i + s) % 6]); g.rect(i * 16, 355, 16, 5, c[(i + 60 - (s % 6)) % 6]); }
    for (let i = 0; i < 21; i++) { g.rect(0, L + i * 16, 5, 16, c[(66 - i + s) % 6]); g.rect(635, L + i * 16, 5, 16, c[(i + s) % 6]); }
  }
  drawThing(g, C, q) {
    const { x, y } = q;
    if (q.kind === 'seed') { const b = Math.sin(q.age * 7) * 2; g.rect(x - 1, y - 2, 2, 9, C.black); for (const [i, j] of [[-6, -6], [-2, -9], [2, -6], [-4, -3], [0, -4]]) { g.rect(x + i - 1 + b, y + j - 1, 6, 6, C.black); } for (const [i, j] of [[-6, -6], [-2, -9], [2, -6], [-4, -3], [0, -4]]) g.rect(x + i + b, y + j, 4, 4, C.white); return; }
    if (q.kind === 'snail' || q.kind === 'cloud') { // the lucky ones wear a ring of lights
      const c = q.kind === 'snail' ? C.P.pink : C.P.cyan;
      for (let k = 0; k < 8; k++) { const a = k * 0.785 + this.t * 2; g.rect(x + Math.cos(a) * 31 - 2.5, y + Math.sin(a) * 31 - 2.5, 5, 5, C.black); g.rect(x + Math.cos(a) * 31 - 1.5, y + Math.sin(a) * 31 - 1.5, 3, 3, (k + Math.floor(this.t * 6)) % 2 ? c : C.white); }
      stamp(g, q.kind === 'snail' ? SNAIL : CLOUD, x, y, 2.4, C.map[q.kind], q.kind === 'snail' && q.vx < 0);
      return;
    }
    const F = FLOWER[q.kind], step = ((2 * Math.PI) / F.n) / STEPS, k = ((Math.floor(q.a / step) % STEPS) + STEPS) % STEPS, px = q.kind === 'bloom' ? 4 : 2.5 * q.z;
    stamp(g, flower(q.kind, k), x, y, px, C.map[q.kind]);
    const e = this.eyesOn(q);
    face(g, C, x, y, px, q.kind === 'burr' ? 'grim' : q.kind === 'bloom' && q.first ? 'oh' : e.d < 80 ? 'oh' : 'smile', e, (this.t + q.blink) % 4 < 0.13);
    if (q.kind === 'bloom') { // two hands, please: a small glove on either side, filled in once it has been slapped
      const wait = q.first && this.t - q.firstT < 0.7, b = Math.sin(this.t * 7) * 4;
      for (const s of [0, 1]) { const m = wait && s === q.first.k ? gloveMap(C, q.first.p.color) : C.ghost || (C.ghost = { g: C.lo(C.white, 0.18), l: C.white, h: C.white, c: C.white, d: C.lo(C.white, 0.3), outline: C.black }); stamp(g, GLOVE, x + (s ? 1 : -1) * (54 + b), y, 1.2, m, !!s); }
    }
  }
  // flowers look at the nearest glove
  eyesOn(q) {
    let d = 1e9, x = 0, y = 0;
    for (const p of this.players) for (const h of p.hands) { const e = Math.hypot(h.x - q.x, h.y - q.y); if (e < d) { d = e; x = h.x - q.x; y = h.y - q.y; } }
    return { d, x: x / (d || 1), y: y / (d || 1) };
  }
  drawTail(g, C, p) {
    const col = mix(p.color, C.white, 0.35);
    for (const h of p.hands) {
      const T = h.tail, n = T.length;
      for (let k = 0; k < n - 2; k += 2) { const s = 2 + (k / n) * 10, [x, y] = T[k]; if (Math.hypot(x - h.x, y - h.y) < 10) continue; g.alpha(0.2 + (0.6 * k) / n); g.rect(Math.round(x - s / 2), Math.round(y - s / 2), s, s, k % 4 ? col : p.color); }
    }
    g.alpha(1);
  }
  drawHands(g, C, p) {
    const M = gloveMap(C, p.color);
    for (const h of p.hands) {
      const hurt = h.ouch > 0, x = h.x + (hurt ? Math.sin(this.t * 60) * 2.5 : 0), y = h.y + (h.idle > 0.4 ? Math.sin(this.t * 3 + h.k * 1.5 + p.i) * 2 : 0);
      if (asleep(h)) { g.alpha(0.5); if (h.k && !this.over) label(g, C, 'z', x + 18, y - 22 - ((this.t * 9) % 12), 11, C.white); } else if (hurt && Math.floor(this.t * 14) % 2) g.alpha(0.45);
      stamp(g, h.hit > 0 || hurt ? FIST : GLOVE, x + (h.k ? -1 : 1), y, (h.hit > 0 ? 2.35 : 2) * (1 + 0.4 * p.boost), M, !!h.k);
      g.alpha(1);
    }
  }
  drawPop(g, C, f) {
    const u = f.t / 0.55, m = f.sad ? C.map.sad : C.map[f.kind === 'seed' ? 'puff' : f.kind], F = FLOWER[f.kind] || FLOWER.daisy;
    if (f.sad) { g.alpha(1 - u); stamp(g, flower(FLOWER[f.kind] ? f.kind : 'daisy', 0), f.x, f.y, 1.4, m); g.alpha(1); return; }
    g.alpha(Math.min(1, 2 - 2 * u));
    const s = (f.kind === 'bloom' ? 9 : 6) * (1 - u * 0.4) * f.z, r = 10 + 46 * u, pc = m.p || m.s || C.white;
    for (let k = 0; k < Math.min(8, F.n); k++) { const a = f.a + (k / Math.min(8, F.n)) * 6.283 + u; const x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r; g.rect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2, C.black); g.rect(x - s / 2, y - s / 2, s, s, k % 2 ? m.q || pc : pc); }
    if (FLOWER[f.kind]) { const z = 9 * (1 - u); g.rect(f.x - z / 2 - 1, f.y - z / 2 - 1, z + 2, z + 2, C.black); g.rect(f.x - z / 2, f.y - z / 2, z, z, m.c); }
    g.alpha(1);
  }
  drawSun(g, C) {
    const P = this.pal, x = 150, w = 340, y = 344, v = clamp(this.shown, 0, 1), low = v < 0.28, c = low ? P.red : P.yellow, on = !low || Math.floor(this.t * 5) % 2;
    g.rect(x - 4, y - 3, w + 8, 14, C.black); g.rect(x - 2, y - 1, w + 4, 10, C.lo(C.white, 0.55)); g.rect(x, y, w, 8, C.black);
    if (on) { g.rect(x, y, Math.round((w * v) / 4) * 4, 8, c); g.rect(x, y, Math.round((w * v) / 4) * 4, 2, mix(c, C.white, 0.5)); }
    const s = Math.floor(this.t * 2) % 2; // the little sun at its end
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + s * 0.39; g.rect(x - 14 + Math.cos(a) * 10 - 2, y + 4 + Math.sin(a) * 10 - 2, 4, 4, c); }
    g.rect(x - 21, y - 3, 14, 14, C.black); g.rect(x - 20, y - 2, 12, 12, c); g.rect(x - 17, y + 1, 2, 3, C.black); g.rect(x - 13, y + 1, 2, 3, C.black); g.rect(x - 17, y + (low ? 7 : 6), 6, 2, C.black);
  }
  // before the first garden: which hand is which, with a stick drawn under each glove
  drawHello(g, C) {
    const P = this.pal, k = Math.min(1, this.pt * 4) * Math.min(1, (this.wait - this.pt) * 4);
    g.alpha(clamp(k, 0, 1));
    for (const p of this.players) {
      p.hands.forEach((h) => {
        const y = h.y + 40, dx = Math.sin(this.t * 5) * 5 * (h.k ? -1 : 1), dy = Math.cos(this.t * 5) * 4;
        g.rect(h.x - 13, y - 5, 26, 20, C.black); g.rect(h.x - 11, y - 3, 22, 16, C.lo(C.white, 0.5)); g.rect(h.x - 5 + dx, y + dy * 0.6, 10, 10, p.color); g.rect(h.x - 5 + dx, y + dy * 0.6, 10, 3, mix(p.color, C.white, 0.5));
        label(g, C, h.k ? 'RIGHT' : 'LEFT', h.x, y + 20, 9, C.white);
      });
      if (this.n > 1) label(g, C, 'P' + (p.i + 1), p.hands[0].x + (p.hands[1].x - p.hands[0].x) / 2, p.hands[0].y - 34, 12, p.color);
    }
    label(g, C, 'ONE STICK FOR EACH HAND', 320, 84, 16, P.yellow);
    label(g, C, 'High five the flowers!', 320, 106, 11, C.white);
    g.alpha(1);
  }
  drawTally(g, C) {
    const P = this.pal, S = this.sum, k = clamp(this.pt * 5, 0, 1), rows = [['FLOWERS', S.pops], ['BEST COMBO', 'x' + S.best]];
    if (this.n > 1) rows.push(['HIGH FIVES', S.fives]);
    const h = 74 + rows.length * 18 + (this.n > 1 ? 20 : 0), x = 200, y = 170 - (h / 2) * k;
    g.alpha(0.92); g.rect(x - 4, y - 4, 248, h * k + 8, C.black); g.rect(x, y, 240, h * k, P.bg2); g.alpha(1);
    if (k < 1) return;
    g.text('GARDEN ' + this.level + ' DONE', 320, y + 12, { size: 16, color: P.yellow, align: 'center', bold: true });
    rows.forEach(([a, b], i) => { if (this.pt < 0.3 + i * 0.25) return; g.text(a, x + 24, y + 42 + i * 18, { size: 11, color: P.fg }); g.text(String(b), x + 216, y + 42 + i * 18, { size: 11, color: P.fg, align: 'right', bold: true }); });
    if (this.n > 1) this.players.forEach((p, i) => g.text('P' + (i + 1) + ' ' + p.popped, x + 240 * ((i + 0.5) / this.n), y + 46 + rows.length * 18, { size: 11, color: p.color, align: 'center', bold: true }));
    if (this.pt > 0.9) g.text('+' + (this.score - S.score) + ' points', 320, y + h - 18, { size: 11, color: P.cyan, align: 'center', bold: true });
  }
}

// ---------- drawing helpers ----------
function label(g, C, s, x, y, size, col) {
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) g.text(s, x + i, y + j, { size, color: C.black, align: 'center', bold: true });
  g.text(s, x, y, { size, color: col, align: 'center', bold: true });
}
function bigWords(g, C, s, x, y, t) {
  const w = 30, x0 = x - ((s.length - 1) * w) / 2;
  [...s].forEach((ch, i) => { const u = clamp(t * 4 - i * 0.12, 0, 1), up = Math.sin(t * 9 - i * 0.6) * 5; if (u > 0) label(g, C, ch, x0 + i * w, y + up + (1 - u) * 60, 34, C.party[i % 6]); });
}
function face(g, C, x, y, px, mood, e, shut) {
  const u = px / 2, ex = Math.round(e.x * 1.2) * u, ey = Math.round(e.y * 1.2) * u;
  for (const s of [-1, 1]) {
    const cx = x + s * 3.6 * u;
    if (shut) { g.rect(cx - 2.5 * u, y - u, 5 * u, 1.6 * u, C.black); continue; }
    g.rect(cx - 3 * u, y - 5 * u, 6 * u, 7 * u, C.white); g.rect(cx - 1.4 * u + ex, y - 2.6 * u + ey, 3 * u, 3.4 * u, C.black);
    if (mood === 'grim') { g.rect(cx - 3 * u, y - 5.5 * u, 6 * u, 1.6 * u, C.black); g.rect(cx - (s > 0 ? 3 : 0) * u, y - 4 * u, 3 * u, 1.4 * u, C.black); }
  }
  if (mood === 'grim') g.rect(x - 3 * u, y + 5 * u, 6 * u, 1.6 * u, C.white);
  else if (mood === 'oh') g.rect(x - 1.6 * u, y + 3.4 * u, 3.4 * u, 3.4 * u, C.black);
  else { g.rect(x - 2.6 * u, y + 4.6 * u, 5.2 * u, 1.5 * u, C.black); g.rect(x - 3.8 * u, y + 3.4 * u, 1.5 * u, 1.5 * u, C.black); g.rect(x + 2.4 * u, y + 3.4 * u, 1.5 * u, 1.5 * u, C.black); }
}

// ---------- the gardens ----------
// Painted once in big blocks. The middle stays plain, so that flowers and gloves stand out against it.
const SCENES = [meadow, glasshouse, pond, woods, moonlight];
let paintedScene = [];
function backdrop(g, C, k) {
  if (typeof document === 'undefined') { SCENES[k](brush(g), C); return; }
  let s = paintedScene.find((q) => q.k === k && q.C === C);
  if (!s) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360;
    const q = Object.create(g); q.ctx = cv.getContext('2d');
    SCENES[k](brush(q), C);
    s = { k, C, cv }; cv.oncontextrestored = () => { paintedScene = []; };
    paintedScene = [s, ...paintedScene.slice(0, 2)];
  }
  g.ctx.imageSmoothingEnabled = false; g.ctx.drawImage(s.cv, 0, 0); g.ctx.imageSmoothingEnabled = true;
}
function brush(g) {
  const b = {
    r: (x, y, w, h, c) => g.rect(x, y, w, h, c),
    // a disc of blocks
    d: (x, y, r, c, s = 4) => { for (let j = -r; j < r; j += s) { const w = Math.round(Math.sqrt(Math.max(0, r * r - (j + s / 2) ** 2)) / s) * s; if (w) g.rect(x - w, y + j, w * 2, s, c); } },
    hill: (y, amp, len, off, c, s = 8) => { for (let x = 0; x < 640; x += s) { const t = Math.round((y + Math.sin((x + off) / len) * amp + Math.sin((x + off) / (len * 0.37)) * amp * 0.3) / 4) * 4; g.rect(x, t, s, 360 - t, c); } },
    cloud: (x, y, z, c) => { b.d(x, y, 16 * z, c); b.d(x + 22 * z, y - 8 * z, 20 * z, c); b.d(x + 46 * z, y, 16 * z, c); g.rect(x - 16 * z, y, 78 * z, 16 * z, c); },
    // a big rounded leaf made of blocks, leaning out from (x, y)
    leaf: (x, y, a, len, w, c, c2) => { for (let k = 0; k <= len; k += 4) { const u = k / len, t = w * Math.sin(Math.min(1, u * 1.05 + 0.08) * Math.PI) ** 0.7; const px = Math.round((x + Math.cos(a) * k) / 4) * 4, py = Math.round((y + Math.sin(a) * k) / 4) * 4, s = Math.max(4, Math.round(t / 4) * 4); g.rect(px - s / 2, py - s / 2, s, s, c); } for (let k = 6; k < len * 0.8; k += 4) g.rect(Math.round((x + Math.cos(a) * k) / 4) * 4, Math.round((y + Math.sin(a) * k) / 4) * 4, 4, 4, c2); },
  };
  return b;
}
const skyOf = (C, tint, k) => mix(C.P.bg, tint, C.dark ? k : k * 0.9);
function meadow(b, C) {
  const P = C.P, sky = skyOf(C, P.cyan, 0.2), lite = mix(sky, C.dark ? P.cyan : C.white, C.dark ? 0.12 : 0.4), land = P.land || P.green;
  b.r(0, 22, 640, 338, sky); for (let k = 0; k < 5; k++) b.r(0, 150 + k * 26, 640, 26, mix(sky, lite, (k + 1) / 5));
  b.d(548, 92, 32, mix(sky, P.yellow, 0.42)); b.d(548, 92, 24, mix(sky, P.yellow, 0.65));
  const c = mix(sky, C.white, C.dark ? 0.2 : 0.6); b.cloud(48, 92, 1, c); b.cloud(420, 66, 0.75, c); b.cloud(220, 124, 0.75, mix(sky, c, 0.6));
  b.hill(268, 16, 88, 40, mix(sky, land, 0.5)); b.hill(300, 12, 60, 210, mix(sky, land, 0.8));
  const g1 = mix(land, C.black, 0.12); b.hill(326, 6, 40, 0, g1);
  for (let i = 0; i < 26; i++) { const x = (i * 149) % 632, y = 334 + ((i * 7) % 14); b.r(x, y, 4, 8, mix(g1, P.green, 0.45)); b.r(x + 4, y - 4, 4, 12, mix(g1, P.green, 0.45)); }
  for (const s of [0, 1]) for (let i = 0; i < 3; i++) b.leaf(s ? 640 : 0, 350 - i * 26, s ? -2.5 + i * 0.25 : -0.65 - i * 0.25, 66 - i * 8, 28, mix(land, i % 2 ? P.cyan : P.green, 0.28), mix(land, C.black, 0.25));
}
function glasshouse(b, C) {
  const P = C.P, sky = skyOf(C, P.green, 0.12), bar = mix(sky, C.white, C.dark ? 0.16 : 0.5), land = P.land || P.green;
  b.r(0, 22, 640, 338, sky);
  for (let x = 0; x < 640; x += 80) b.r(x + 38, 22, 4, 280, bar);
  for (let y = 90; y < 300; y += 68) b.r(0, y, 640, 4, bar);
  for (let i = 0; i < 9; i++) { const x = (i * 211) % 600, y = 40 + ((i * 97) % 220); for (let k = 0; k < 5; k++) b.r(x + k * 4, y + 16 - k * 4, 4, 4, mix(sky, C.white, C.dark ? 0.1 : 0.7)); }
  const wood = mix(P.orange, C.black, C.dark ? 0.62 : 0.35); b.r(0, 316, 640, 8, mix(wood, C.white, 0.2)); b.r(0, 324, 640, 36, wood);
  for (let i = 0; i < 16; i++) if (i < 4 || i > 11) { const x = 14 + i * 40, pot = mix(P.red, P.orange, 0.5), pc = mix(pot, C.black, C.dark ? 0.4 : 0.1); b.r(x - 2, 296, 24, 6, pc); b.r(x, 302, 20, 14, mix(pc, C.black, 0.2)); const lf = mix(land, P.green, 0.35); b.r(x + 8, 272, 4, 24, lf); b.d(x + 4, 280, 8, lf); b.d(x + 18, 272, 8, mix(lf, C.white, 0.12)); if (i % 2) b.d(x + 10, 264, 8, mix([P.pink, P.orange, P.purple][i % 3], sky, 0.35)); }
  for (const s of [0, 1]) for (let i = 0; i < 4; i++) { const x = s ? 640 - i * 30 : i * 30; for (let k = 0; k < 5 - i; k++) b.d(x, 30 + k * 18, 12, mix(land, k % 2 ? P.green : C.black, 0.25)); }
}
function pond(b, C) {
  const P = C.P, sky = skyOf(C, P.blue, 0.14), wat = mix(P.water || P.blue, C.dark ? P.cyan : C.white, C.dark ? 0.16 : 0.1), land = P.land || P.green;
  b.r(0, 22, 640, 338, sky);
  const c = mix(sky, C.white, C.dark ? 0.14 : 0.55); b.cloud(90, 70, 0.75, c); b.cloud(500, 104, 1, c);
  b.hill(238, 10, 70, 0, mix(sky, land, 0.55)); b.r(0, 256, 640, 104, wat);
  for (let i = 0; i < 40; i++) { const y = 262 + ((i * 37) % 92); b.r((i * 173) % 630, y, 16 + (i % 3) * 8, 4, mix(wat, C.white, 0.12 + (i % 3) * 0.05)); }
  for (const [x, y, r] of [[120, 330, 26], [196, 306, 16], [470, 320, 22], [540, 292, 16], [330, 344, 16]]) { const lf = mix(land, P.green, 0.4); for (let j = -r / 2; j < r / 2; j += 4) { const w = Math.round(Math.sqrt(1 - ((j + 2) / (r / 2)) ** 2) * r / 4) * 4; b.r(x - w, y + j, w * 2, 4, lf); } b.r(x, y - 4, r, 4, wat); }
  b.d(202, 296, 8, mix(P.pink, sky, 0.3)); b.d(476, 308, 8, mix(P.pink, sky, 0.3));
  for (const s of [0, 1]) for (let i = 0; i < 6; i++) { const x = s ? 632 - i * 14 : 4 + i * 14, h = 150 - ((i * 53) % 70); b.r(x, 360 - h, 4, h, mix(land, P.green, 0.2 + (i % 2) * 0.3)); if (i % 2 === 0) b.r(x - 4, 346 - h, 12, 30, mix(P.orange, C.black, 0.5)); }
}
function woods(b, C) {
  const P = C.P, sky = skyOf(C, P.green, C.dark ? 0.16 : 0.22), land = P.land || P.green, bark = mix(mix(P.orange, C.black, 0.6), sky, 0.25);
  b.r(0, 22, 640, 338, sky);
  for (let i = 0; i < 9; i++) { const x = 30 + i * 72, w = 12 + (i % 3) * 6; b.r(x, 22, w, 290, mix(sky, bark, 0.3)); }
  b.d(320, 180, 120, mix(sky, C.dark ? P.green : C.white, C.dark ? 0.06 : 0.25), 8);
  for (const x of [0, 590]) { b.r(x, 22, 50, 330, bark); for (let k = 0; k < 12; k++) b.r(x + ((k * 17) % 40), 40 + k * 26, 4, 14, mix(bark, C.black, 0.35)); }
  for (let i = 0; i < 17; i++) b.d(i * 40, 26 + ((i * 29) % 16), i < 3 || i > 13 ? 32 : 20, mix(mix(sky, land, 0.75), i % 2 ? P.green : C.black, 0.18));
  b.hill(318, 8, 52, 90, mix(land, C.black, 0.25));
  for (const [x, z, k] of [[78, 1.5, 0], [122, 1, 1], [528, 1.25, 1], [570, 1.75, 0], [492, 0.75, 0]]) { const cap = mix([P.pink, P.purple][k], sky, 0.25), y = 330; b.r(x - 6 * z, y - 26 * z, 12 * z, 30 * z, mix(C.white, sky, 0.35)); for (let j = 0; j < 5; j++) b.r(x - (10 + j * 3.4) * z, y - (44 - j * 4) * z, (20 + j * 6.8) * z, 4 * z + 1, cap); b.r(x - 10 * z, y - 36 * z, 6 * z, 4 * z, mix(C.white, cap, 0.3)); b.r(x + 6 * z, y - 32 * z, 6 * z, 4 * z, mix(C.white, cap, 0.3)); }
}
function moonlight(b, C) {
  const P = C.P, sky = C.dark ? mix(P.bg, C.black, 0.25) : mix(P.bg, P.purple, 0.3), land = P.land || P.green;
  b.r(0, 22, 640, 338, sky); for (let k = 0; k < 4; k++) b.r(0, 200 + k * 26, 640, 30, mix(sky, P.purple, 0.05 * (k + 1)));
  for (let i = 0; i < 60; i++) { const s = i % 5 ? 2 : 4; b.r((i * 149) % 636, 30 + ((i * 83) % 200), s, s, mix(sky, C.white, 0.3 + (i % 4) * 0.14)); }
  b.d(112, 92, 36, mix(sky, C.white, 0.72)); b.d(128, 84, 28, sky);
  b.hill(276, 18, 76, 130, mix(sky, land, 0.3)); b.hill(314, 10, 48, 20, mix(land, C.black, 0.45));
  for (let i = 0; i < 9; i++) { const x = 20 + i * 75, y = 40 + Math.sin(((i % 4) / 4) * 3.14) * 16; b.r(x, 22, 2, y - 22, mix(sky, C.white, 0.3)); const c = mix([P.orange, P.pink, P.cyan][i % 3], sky, 0.35); b.d(x + 1, y + 6, 8, c); b.r(x - 5, y - 4, 12, 3, mix(c, C.black, 0.4)); }
  for (const s of [0, 1]) for (let i = 0; i < 4; i++) b.leaf(s ? 640 : 0, 354 - i * 30, s ? -2.6 + i * 0.22 : -0.55 - i * 0.22, 84 - i * 10, 32, mix(mix(land, P.cyan, 0.2), sky, 0.25), mix(sky, P.cyan, 0.45));
}

const def = {
  id: 'high-five-garden',
  title: 'High Five Garden',
  genre: 'Two-hand flower slapper',
  blurb: 'Two gloves, one for each hand. High five the flying flowers before they get away, but not the prickly burrs.',
  controls: 'Left stick: left hand. Right stick: right hand. Keyboard: WASD and arrows. Touch: a finger per hand. One stick only: A spreads your hands.',
  versus: 'Three gardens, one sky: whoever slaps a flower gets its points, and a burr costs 10. The last flower party counts double.',
  versusShort: 'Three gardens, most points wins.',
  versusName: 'Flower rush',
  turns: true,
  twoHands: true,
  touchDrag: true,
  icon: ['..X.X...', 'X.X.X.X.', 'X.X.X.X.', 'XXXXXXX.', 'XXoXoXXX', 'XXoooXXX', '.XXoXXX.', '..XXXX..'],
  // Bot: each glove picks the flower that is worth the most for the way it has to go, meets it where it will be,
  // and leaves alone what another glove is after. Clumsy ones mind one hand at a time, like people do.
  bot(g, p, m, s) {
    const out = [0, 0, 0, 0], go = g.phase === 'play' || g.phase === 'party', both = s > 0.58;
    if (!m.h) m.h = [{}, {}];
    if (!(g.t < m.swap)) { m.focus = m.focus ? 0 : 1; m.swap = g.t + 0.5 + m.rnd() * (1.6 - s); }
    const people = g.players.filter((q) => !q.bot && q !== p);
    m.first = 1 - (m.first || 0); // (which hand chooses first)
    for (const h of [p.hands[m.first], p.hands[1 - m.first]]) {
      const M = m.h[h.k], o = p.hands[1 - h.k];
      const w = 640 / g.n, hx = w * (p.i + 0.5) + (h.k ? 1 : -1) * Math.min(90, w * 0.27), hy = 205 + 26 * Math.sin(g.t * 0.9 + p.i * 2 + h.k);
      let tx = hx, ty = hy, eager = 0.45;
      if (go && (both || m.focus === h.k)) {
        let best = null, bv = 0.15;
        for (const q of g.things) {
          if (q.kind === 'burr' || q.gone || q.lag > 0.15 || q.y < 30) continue;
          // where to meet it
          let t = 0.1, x = q.x, y = q.y; const slow = g.slow > 0 ? 0.45 : 1;
          for (let k = 0; k < 4; k++) { const u = t * slow; x = q.x + q.vx * u; y = q.y + q.vy * u + 0.5 * q.g * u * u; t = Math.max(0.03, (Math.hypot(x - h.x, y - h.y) - 18) / (FAST * 0.85)) + 0.03; }
          if (y > B - 4 || x < 6 || x > 634 || t > 1.5) continue;
          let v = (KINDS[q.kind].pts + 2.5) / (0.35 + t);
          if (q.kind === 'bloom') v *= 1.4;
          else if (q.by && q.by !== h && g.t < q.till) v *= q.by.p === p ? 0.05 : g.versus ? 1 : 0.12;
          if ((h.k ? x - o.x : o.x - x) < -30 && q.kind !== 'bloom') v *= 0.4; // arms don't cross
          v *= 1 - (g.versus ? 0.3 : 0.6) * clamp((Math.abs(x - hx) - w * 0.4) / 260, 0, 1); // everyone has a patch of their own
          if (q.kind !== 'bloom') for (const a of g.players) if (a !== p) for (const b of a.hands) { const e = Math.hypot(b.x - x, b.y - y); if (e < 60 && e < Math.hypot(x - h.x, y - h.y)) v *= g.versus ? 0.7 : 0.35; }
          if (!g.versus) for (const a of people) for (const b of a.hands) if (Math.hypot(b.x - x, b.y - y) < 120) v *= 0.3;
          for (const b of g.things) if (b.kind === 'burr' && Math.hypot(b.x - x, b.y - y) < 46) v *= 1 - 0.8 * s;
          if (M.q === q) v *= 1.5;
          v *= 1 + (m.rnd() - 0.5) * (1 - s);
          if (v > bv) { bv = v; best = [q, x, y]; }
        }
        M.q = best && best[0];
        if (best) {
          if (best[0].kind !== 'bloom') { best[0].by = h; best[0].till = g.t + 0.4; }
          if (M.at !== best[0]) { M.at = best[0]; M.ex = (m.rnd() - 0.5) * 46 * (1 - s); M.ey = (m.rnd() - 0.5) * 46 * (1 - s); }
          tx = best[1] + M.ex + (best[0].kind === 'bloom' ? (h.k ? 24 : -24) : 0); ty = best[2] + M.ey; eager = 0.62 + 0.4 * s;
        }
      }
      let dx = tx - h.x, dy = ty - h.y; const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 26) * eager;
      dx = d < 5 ? 0 : (dx / d) * k; dy = d < 5 ? 0 : (dy / d) * k;
      // round burrs and, out of courtesy, round other people's gloves
      for (const q of g.things) if (q.kind === 'burr') { const ex = h.x - q.x - q.vx * 0.1, ey = h.y - q.y - q.vy * 0.1, e = Math.hypot(ex, ey) || 1, far = 30 + 38 * s; if (e < far) { if (m.rnd() < 0.25 + 0.75 * s) { const f = 1.7 * (1 - e / far) + 0.3; dx += (ex / e) * f; dy += (ey / e) * f; } } }
      for (const q of g.players) for (const b of q.hands) if (b !== h) { const ex = h.x - b.x, ey = h.y - b.y, e = Math.hypot(ex, ey) || 1; if (e < 56 && !(M.q && M.q.kind === 'bloom')) { const f = 1.5 * (1 - e / 56); dx += (ex / e) * f; dy += (ey / e) * f; } }
      // steady hands
      M.x = (M.x || 0) * 0.35 + dx * 0.65; M.y = (M.y || 0) * 0.35 + dy * 0.65;
      const len = Math.hypot(M.x, M.y), c = len > 1 ? 1 / len : len > 0.12 ? 1 : 0;
      out[h.k * 2] = M.x * c; out[h.k * 2 + 1] = M.y * c;
    }
    return { x: out[0], y: out[1], hands: out };
  },
  Game: HighFiveGarden,
};
HighFiveGarden.bot = def.bot; // (the how-to clips drive players with it)
export default def;
