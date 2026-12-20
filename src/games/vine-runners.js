// Vine Runners — race through jungle screens for treasure, swinging over pits. GPL-3.0-or-later.
import { Game } from '../game.js';
import { clamp, rng } from '../util.js';
import { mix } from '../gfx.js';

const GY = 250; // ground surface
const SCREENS = 24;
// Runner, 7x10 pixels: H hat, F skin, e eye, X body (player colour), D boots. Rows 0-3 are the head.
const HEAD = ['..HHH..', 'HHHHHHH', '..FFe..', '..FFF..'];
const RUNNER = [...HEAD, '.XXXXX.', 'X.XXX.X', 'F.XXX.F', '..X.X..', '..X.X..', '.DD.DD.'];
// run cycle (stride, passing, other stride) and a jump pose with the arms up and the legs tucked
const RUN = [
  [...HEAD, '.XXXXXF', 'FXXXX..', '..XXX..', '.X..X..', 'X....X.', 'D.....D'],
  [...HEAD, '.XXXXX.', '..XXXF.', '..XXX..', '...XX..', '..X.X..', '..DD...'],
  [...HEAD, 'FXXXXX.', '..XXXXF', '..XXX..', '..X..X.', '.X...X.', '.D....D'],
];
const JUMP = ['..HHH..', 'HHHHHHH', '..FFe..', 'F.FFF.F', 'XXXXXXX', '..XXX..', '..XXX..', '.XX.XX.', '.D...D.', '.......'];
// hanging from the vine: arms up past the hat, hands at the top row
const HANG = ['.F...F.', '.XHHHX.', 'HHHHHHH', '.XFFeX.', '.XFFFX.', '.XXXXX.', '..XXX..', '..X.X..', '..X.X..', '..D.D..'];
// outline offsets (logical px) for the dark rim drawn behind each runner
const RIM = [-2, 0, 2, 0, 0, -2, 0, 2];
// gap between runners where they come in at a screen edge: a runner is 21 px wide, so four of them
// stand side by side without covering each other (and the fourth stays clear of a treasure at 540)
const GAP = 20;
// space between runners hanging on the same vine (a hanging runner is 30 px tall)
const VINE_STEP = 28;

class VineRunners extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'SCREEN';
    this.jungle = 0;
    this.newJungle();
  }
  // A run of 24 screens. Picking up every treasure takes you on to a new jungle with a shorter clock,
  // quicker logs and snappier crocodiles; the run ends when a clock runs out.
  newJungle() {
    this.jungle++;
    this.pace = 1 + 0.12 * (this.jungle - 1);
    this.world = [];
    const wr = rng(this.r.int(1, 1e9));
    for (let i = 0; i < SCREENS; i++) {
      const kind = i === 0 ? 'start' : wr.pick(['logs', 'pit', 'croc', 'pit', 'fire', 'snake', 'logs2', 'croc']);
      const treasure = i !== 0 && wr() < 0.45 ? { x: kind === 'pit' || kind === 'croc' ? 540 : 470, got: false, kind: wr.pick(['bar', 'gem', 'ring']) } : null;
      this.world.push({ kind, treasure, seed: wr.int(1, 1e6) });
    }
    if (!this.world.some((w) => w.treasure)) this.world[3].treasure = { x: 540, got: false, kind: 'gem' };
    this.total = this.world.filter((w) => w.treasure).length;
    this.got = 0;
    this.time = (this.diff.assist ? 360 : 240) / Math.sqrt(this.diff.speed) * Math.max(0.6, 1 - 0.1 * (this.jungle - 1));
    this.screen = 0;
    this.enter(0, 1);
    this.players.forEach((p) => { if (!p.out) { p.dead = false; this.spawn(p); } });
    if (this.jungle > 1) { this.say('JUNGLE ' + this.jungle + '  ·  A NEW RUN, A SHORTER CLOCK', 2.2); this.sfx('power'); }
  }
  // where runner i stands when coming in at the current screen's edge
  entryAt(i) { return this.entryX + i * GAP * this.entryDir; }
  spawn(p) {
    p.x = this.entryAt(p.i); p.y = GY; p.vx = 0; p.vy = 0; p.ground = true; p.vine = false; p.stun = 0; p.face = this.entryDir;
  }
  enter(idx, dir) {
    this.screen = idx;
    this.level = idx + 1;
    this.settle = 1.2; // edges stay shut for a moment after a room change, so rooms can't flicker
    this.entryDir = dir;
    this.entryX = dir > 0 ? 20 : 620;
    const w = this.world[idx];
    const sr = rng(w.seed);
    this.logs = [];
    if (w.kind === 'logs' || w.kind === 'logs2') {
      const k = w.kind === 'logs2' ? 3 : sr.int(1, 2);
      for (let i = 0; i < k; i++) this.logs.push({ x: 300 + i * 60, roll: w.kind === 'logs2' || sr() < 0.6 });
    }
    this.vine = w.kind === 'pit' ? { px: 320, py: 40, L: 165, A: 0.85, w: 2.2 } : null;
    this.crocs = w.kind === 'croc' ? [262, 320, 378].map((x, i) => ({ x, phase: i * 0.7 })) : [];
    this.scenery(w);
    // the snake lies somewhere on open ground, picked from the screen's own seed so it stays put when
    // the screen is visited again: clear of where runners come in at either edge (they need a run-up
    // to jump it) and well clear of the treasure (at 470), so the treasure can be picked up safely
    const snakeX = w.kind === 'snake' ? sr.int(140, w.treasure ? 400 : 500) : 0;
    this.hazard = w.kind === 'fire' ? { x: 320, w: 18, kind: 'fire' } : w.kind === 'snake' ? { x: snakeX, w: 22, kind: 'snake' } : null;
  }
  // Background decoration for a screen (drawn only; separate random stream so rules don't change).
  scenery(w) {
    const sr = rng(w.seed ^ 0x5bd1e995);
    const pit = w.kind === 'pit' ? [215, 425] : w.kind === 'croc' ? [205, 435] : null;
    const free = (x, r) => !pit || x + r < pit[0] || x - r > pit[1];
    const sc = { back: [], trunks: [], lianas: [], ferns: [], flies: [] };
    for (let x = sr.int(0, 40); x < 660; x += sr.int(38, 70)) sc.back.push({ x, w: sr.int(5, 9) });
    for (let x = sr.int(20, 60); x < 640; x += sr.int(80, 120)) {
      const tw = sr.int(10, 16);
      if (free(x, tw)) sc.trunks.push({ x, w: tw });
    }
    for (let i = 0; i < 7; i++) sc.lianas.push({ x: sr.int(10, 630), len: sr.int(18, 60), ph: sr() * 6 });
    for (let x = sr.int(0, 30); x < 640; x += sr.int(30, 70)) if (free(x, 10)) sc.ferns.push({ x, s: sr.range(0.7, 1.2) });
    for (let i = 0; i < 6; i++) sc.flies.push({ x: sr.int(20, 620), y: sr.int(90, 220), ph: sr() * 6 });
    this.sc = sc;
  }
  pitRange() {
    const k = this.world[this.screen].kind;
    if (k === 'pit') return [235, 405];
    if (k === 'croc') return [225, 415];
    return null;
  }
  // the point d px down the vine from where it hangs (the tip by default), and its velocity
  vineTip(d = this.vine.L) {
    const v = this.vine;
    const th = v.A * Math.sin(this.t * v.w);
    const dth = v.A * v.w * Math.cos(this.t * v.w);
    return { x: v.px + Math.sin(th) * d, y: v.py + Math.cos(th) * d, vx: Math.cos(th) * d * dth, vy: -Math.sin(th) * d * dth };
  }
  // Several runners can hold the vine at once: the first to grab it hangs at the tip, the others
  // one above the other further up (VINE_STEP apart), so no runner covers another. When the
  // lowest lets go, the ones above slide down a place.
  vineRiders() { return this.players.filter((q) => q.vine && !q.dead).sort((a, b) => a.vineAt - b.vineAt || a.i - b.i); }
  crocOpen(c) { return Math.sin(this.t * 1.6 * this.diff.speed * this.pace + c.phase * 3) > 0.25; }
  update(dt) {
    if (this.over) return;
    this.time -= dt;
    if (this.time <= 0) { this.time = 0; this.end(this.jungle > 1); return; } // a finished jungle counts as a win
    const m = Math.floor(this.time / 60), sec = Math.floor(this.time % 60);
    this.extra = `TREASURE ${this.got}/${this.total}   ${m}:${String(sec).padStart(2, '0')}`;
    const pit = this.pitRange();
    for (const L of this.logs) if (L.roll) { L.x -= 55 * this.diff.speed * this.pace * dt; if (L.x < -10) L.x = 650; }
    let flip = 0;
    if (this.settle > 0) this.settle -= dt;
    for (const p of this.players) {
      if (p.dead) continue;
      const inp = p.input;
      if (p.stun > 0) p.stun -= dt;
      if (p.vine) {
        const want = this.vine.L - this.vineRiders().indexOf(p) * VINE_STEP;
        p.vineD = p.vineD > want ? Math.max(want, p.vineD - 160 * dt) : Math.min(want, p.vineD + 160 * dt);
        const t = this.vineTip(p.vineD);
        p.x = t.x; p.y = t.y + 16;
        if (inp.ap || inp.downP) {
          p.vine = false; p.vx = t.vx * 0.9; p.vy = Math.min(t.vy, -80); p.ground = false; p.grabCool = 0.4;
          this.sfx('jump');
        }
        continue;
      }
      if (p.ground) {
        p.vx = p.stun > 0 ? 0 : inp.x * 125;
        if (inp.x) p.face = Math.sign(inp.x);
        if ((inp.ap || inp.upP) && p.stun <= 0) { p.vy = -310; p.ground = false; this.sfx('jump'); }
      } else {
        p.vx += inp.x * 120 * dt;
        p.vx = clamp(p.vx, -170, 170);
      }
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.grabCool > 0) p.grabCool -= dt;
      // grab the vine
      if (this.vine && !p.ground && !(p.grabCool > 0)) {
        const t = this.vineTip();
        if (Math.hypot(t.x - p.x, t.y - (p.y - 16)) < 20) {
          p.vine = true; p.vineAt = this.t; p.vineD = this.vine.L - this.vineRiders().indexOf(p) * VINE_STEP;
          this.sfx('pick'); continue;
        }
      }
      // landing
      if (p.y >= GY) {
        const overPit = pit && p.x > pit[0] && p.x < pit[1];
        let safe = !overPit;
        if (overPit && this.crocs.length) {
          for (const c of this.crocs) if (Math.abs(p.x - c.x) < 13) { safe = true; if (this.crocOpen(c)) { safe = false; } }
        }
        if (safe) { p.y = GY; p.vy = 0; p.ground = true; }
        else if (p.y > GY + 14) {
          // a runner still blinking from a respawn can't lose a life, but mustn't sink out of view
          // either: it climbs back out at the screen's entry edge
          this.sfx('splash');
          if (!this.kill(p)) this.spawn(p);
          continue;
        }
      } else if (p.ground && pit && p.x > pit[0] && p.x < pit[1]) p.ground = false;
      // standing on an opening croc
      if (p.ground && this.crocs.length && pit && p.x > pit[0] && p.x < pit[1]) {
        const c = this.crocs.find((c) => Math.abs(p.x - c.x) < 13);
        if (!c || this.crocOpen(c)) { p.ground = false; }
      }
      // hazards
      if (this.hazard && Math.abs(p.x - this.hazard.x) < this.hazard.w / 2 + 4 && p.y > GY - 10) { this.kill(p); continue; }
      for (const L of this.logs) {
        if (Math.abs(p.x - L.x) < 12 && p.y > GY - 12 && p.stun <= 0) {
          p.stun = 0.7; p.vx = 0; this.score = Math.max(0, this.score - 100); this.sfx('hit', 0.6);
        }
      }
      // treasure
      const tr = this.world[this.screen].treasure;
      if (tr && !tr.got && Math.abs(p.x - tr.x) < 14 && p.y > GY - 20) {
        tr.got = true; this.got++; this.add(tr.kind === 'gem' ? 5000 : tr.kind === 'ring' ? 3000 : 2000);
        this.sfx('coin'); this.burst(tr.x, GY - 8, this.pal.yellow, 20);
        if (this.got === this.total) { this.add(Math.floor(this.time) * 50); this.newJungle(); return; }
      }
      // both edges stay shut just after a room change
      const minX = this.settle > 0 ? 8 : -Infinity, maxX = this.settle > 0 ? 632 : Infinity;
      if (p.x < minX || p.x > maxX) { p.x = clamp(p.x, minX, maxX); p.vx = 0; }
      if (p.x > 636) flip = 1;
      if (p.x < 4) flip = -1;
    }
    if (flip) {
      this.enter((this.screen + flip + SCREENS) % SCREENS, flip);
      for (const p of this.players) if (!p.dead) { p.x = this.entryAt(p.i); p.y = Math.min(p.y, GY); p.vine = false; if (p.y >= GY) p.ground = true; }
    }
  }
  // Derived colours, worked out once per palette. Hazards keep clear of every player colour in every
  // theme (some themes repeat colours: Rose Pine cyan == green, orange == yellow).
  colors(P) {
    if (this._cp === P) return this._c;
    this._cp = P;
    this._maps = new Map();
    const wood = mix(P.orange, P.bg2, 0.5);
    // olive-brown crocs: a plain dimmed green reads as the green player in Rose Pine
    const croc = mix(mix(P.green, P.orange, 0.4), P.bg, 0.5);
    this._c = {
      backTrunk: mix(P.line, P.bg, 0.75), trunk: mix(P.line, P.bg, 0.45), backLeaf: mix(P.green, P.bg, 0.8),
      leaf: mix(P.green, P.bg, 0.6), leafHi: mix(P.green, P.bg, 0.42), liana: mix(P.green, P.bg, 0.62),
      bark: mix(P.line, P.bg, 0.75), fern: mix(P.green, P.bg2, 0.6), fly: mix(P.yellow, P.green, 0.4),
      grass: mix(P.green, P.bg2, 0.45), dirt: mix(P.orange, P.bg2, 0.55), dirtDot: mix(P.orange, P.bg2, 0.75),
      tar: mix(P.purple, P.bg, 0.75), tarHi: mix(P.purple, P.bg, 0.5),
      water: mix(P.blue, P.bg, 0.6), waterHi: mix(P.blue, P.fg, 0.35), reed: mix(P.green, P.bg, 0.5),
      croc, crocDark: mix(croc, P.bg, 0.45), mouth: mix(P.red, P.bg, 0.55),
      vine: mix(mix(P.green, P.orange, 0.45), P.bg, 0.2), vineLeaf: mix(P.green, P.bg, 0.35),
      flame: mix(P.red, P.bg2, 0.5), ember: mix(P.orange, P.bg2, 0.45),
      wood, woodDark: mix(P.orange, P.bg2, 0.75),
      snake: mix(P.purple, P.pink, 0.3), snakeDark: mix(P.purple, P.bg, 0.5),
      // dark rim round each runner so the small figures pop off the trunks and ferns
      rim: P.mode === 'dark' ? P.bg : mix(P.fg, P.bg, 0.15),
      core: P.mode === 'dark' ? P.fg : mix(P.orange, P.bg, 0.55),
    };
    this.rimMap = { X: this._c.rim, F: this._c.rim, H: this._c.rim, D: this._c.rim, e: this._c.rim };
    return this._c;
  }
  // colour map for a player's sprite (cached per colour)
  runnerMap(P, color) {
    let m = this._maps.get(color);
    if (!m) { m = { X: color, F: mix(color, P.fg, 0.5), H: mix(color, P.fg, 0.3), D: mix(color, P.bg, 0.45), e: P.bg }; this._maps.set(color, m); }
    return m;
  }
  draw(g) {
    const P = this.pal, C = this.colors(P), sc = this.sc, t = this.t;
    // far trees and canopy
    for (const b of sc.back) g.rect(b.x, 40, b.w, GY - 40, C.backTrunk);
    for (let x = -10; x < 660; x += 22) g.circle(x, 74 + ((x * 7) % 9), 15, C.backLeaf);
    // near trunks with roots and bark lines
    for (const k of sc.trunks) {
      const x = k.x - k.w / 2;
      g.rect(x, 40, k.w, GY - 40, C.trunk);
      g.poly([x - 7, GY, x, GY - 16, x + k.w, GY - 16, x + k.w + 7, GY], C.trunk);
      for (let y = 70 + (k.x % 23); y < GY - 20; y += 34) g.rect(x + 3, y, 2, 10, C.bark);
    }
    // canopy: a dark leafy band with lighter clumps
    g.rect(0, 22, 640, 26, C.leaf);
    for (let x = 0; x < 640; x += 16) g.circle(x + 8, 48 + ((x / 16) % 3) * 2, 10, C.leaf);
    for (let x = 4; x < 640; x += 23) g.circle(x + ((x * 13) % 11), 36 + ((x * 7) % 13), 2 + ((x * 5) % 4), C.leafHi);
    // short hanging lianas (scenery, too high to grab)
    for (const l of sc.lianas) {
      const sw = Math.sin(t * 1.3 + l.ph) * 2;
      g.line(l.x, 50, l.x + sw, 50 + l.len, C.liana, 1.5);
      g.rect(l.x + sw - 2, 48 + l.len, 4, 3, C.leafHi);
    }
    // fireflies
    for (const f of sc.flies) {
      const a = Math.sin(t * 3 + f.ph);
      if (a < 0) continue;
      g.alpha(a);
      g.rect(f.x + Math.sin(t * 0.7 + f.ph) * 12, f.y + Math.cos(t * 0.9 + f.ph) * 6, 2, 2, C.fly);
    }
    g.alpha(1);
    // ground: grass edge, dirt with pebbles, rock layer below
    g.rect(0, GY, 640, 14, C.dirt);
    for (let x = 6; x < 640; x += 19) g.rect(x, GY + 5 + (x % 3) * 2, 3, 2, C.dirtDot);
    g.rect(0, GY, 640, 3, C.grass);
    g.rect(0, GY + 14, 640, 96, P.bg2);
    for (let x = 0; x < 640; x += 40) g.rect(x + 10, GY + 40, 20, 6, P.line);
    for (let x = 30; x < 640; x += 40) g.rect(x + 4, GY + 66, 14, 5, P.line);
    // ferns at the foot of the trees
    for (const f of sc.ferns) {
      const h = 10 * f.s;
      g.poly([f.x - 8 * f.s, GY, f.x - 2, GY - h, f.x, GY], C.fern);
      g.poly([f.x, GY, f.x + 2, GY - h * 1.2, f.x + 8 * f.s, GY], C.fern);
    }
    const pit = this.pitRange();
    const w = this.world[this.screen];
    if (pit) {
      const pw = pit[1] - pit[0];
      if (w.kind === 'croc') {
        g.rect(pit[0], GY, pw, 30, C.water);
        for (let x = pit[0]; x < pit[1] - 8; x += 12) g.rect(x + ((t * 20) % 12) * 0.6, GY + 5 + ((x / 12) % 2) * 6, 6, 1, C.waterHi);
        // reeds at the banks
        for (const rx of [pit[0] + 3, pit[0] + 8, pit[1] - 5, pit[1] - 10]) g.line(rx, GY + 4, rx + Math.sin(t * 2 + rx) * 1.5, GY - 9, C.reed, 1.5);
      } else {
        // a sunken hole with bubbling tar at the bottom
        g.rect(pit[0], GY, pw, 8, P.bg);
        g.rect(pit[0], GY + 8, pw, 22, C.tar);
        g.rect(pit[0], GY + 8, pw, 2, C.tarHi);
        for (let i = 0; i < 5; i++) {
          const ph = (t * 0.6 + i * 0.37) % 1;
          g.ring(pit[0] + 20 + i * ((pw - 40) / 4), GY + 12 - ph * 2, 1 + ph * 3, C.tarHi, 1);
        }
      }
      g.rect(pit[0] - 2, GY, 2, 30, P.line);
      g.rect(pit[1], GY, 2, 30, P.line);
    }
    for (const c of this.crocs) {
      const open = this.crocOpen(c), x = c.x;
      // lower jaw / back at water level, head pointing right
      g.rect(x - 14, GY - 2, 28, 7, C.croc);
      g.rect(x - 14, GY + 3, 28, 2, C.crocDark);
      for (let k = 0; k < 3; k++) g.rect(x - 12 + k * 6, GY - 4, 3, 2, C.crocDark);
      if (open) {
        g.poly([x - 6, GY - 2, x + 14, GY - 2, x + 14, GY - 4], C.mouth);
        g.poly([x - 10, GY - 2, x - 4, GY - 12, x + 14, GY - 18, x + 14, GY - 14, x - 2, GY - 4], C.croc);
        for (let k = 0; k < 3; k++) {
          g.poly([x + 2 + k * 4, GY - 6 - k * 1.5, x + 4 + k * 4, GY - 3 - k * 1.5, x + 5 + k * 4, GY - 7 - k * 1.5], P.fg);
          g.poly([x + 2 + k * 4, GY - 2, x + 3.5 + k * 4, GY - 5, x + 5 + k * 4, GY - 2], P.fg);
        }
        g.rect(x - 6, GY - 13, 4, 3, C.croc);
        g.rect(x - 5, GY - 12, 2, 2, P.fg);
      } else {
        g.rect(x - 8, GY - 5, 5, 3, C.croc);
        g.rect(x - 7, GY - 5, 2, 2, P.fg);
        g.rect(x + 11, GY - 3, 2, 1, C.crocDark);
      }
    }
    if (this.vine) {
      const v = this.vine, tip = this.vineTip();
      g.line(v.px, v.py, tip.x, tip.y, C.vine, 3);
      for (let i = 1; i < 8; i++) {
        const k = i / 8, lx = v.px + (tip.x - v.px) * k, ly = v.py + (tip.y - v.py) * k, s = i % 2 ? 1 : -1;
        g.poly([lx, ly, lx + s * 6, ly - 2, lx + s * 4, ly + 3], C.vineLeaf);
      }
      g.circle(tip.x, tip.y, 3, C.vine);
    }
    if (this.hazard) {
      const h = this.hazard;
      if (h.kind === 'fire') {
        // crossed logs under a flickering fire
        g.poly([h.x - 11, GY, h.x - 9, GY - 4, h.x + 11, GY - 1, h.x + 10, GY + 2], C.wood);
        g.poly([h.x + 11, GY, h.x + 9, GY - 4, h.x - 11, GY - 1, h.x - 10, GY + 2], C.woodDark);
        g.glow(P.orange, 12);
        for (let i = 0; i < 4; i++) {
          const fx = h.x - 8 + i * 5.3, fh = 16 + Math.sin(t * 14 + i * 1.7) * 5 + (i === 1 || i === 2 ? 7 : 0);
          g.poly([fx - 4, GY - 2, fx + Math.sin(t * 9 + i) * 2, GY - 2 - fh, fx + 4, GY - 2], i % 2 ? C.flame : C.ember);
        }
        g.noGlow();
        g.poly([h.x - 4, GY - 2, h.x + Math.sin(t * 11) * 1.5, GY - 13 - Math.sin(t * 13) * 3, h.x + 4, GY - 2], C.core);
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.9 + i / 3) % 1;
          g.alpha(1 - ph);
          g.rect(h.x - 4 + i * 4 + Math.sin(t * 5 + i) * 3, GY - 16 - ph * 24, 2, 2, C.flame);
        }
        g.alpha(1);
      } else {
        // coiled snake with a swaying head and flicking tongue
        const x = h.x, sway = Math.sin(t * 6) * 2;
        g.rect(x - 11, GY - 5, 22, 5, C.snake);
        g.rect(x - 8, GY - 9, 14, 4, C.snake);
        for (let k = 0; k < 4; k++) g.rect(x - 9 + k * 5, GY - 4, 2, 2, C.snakeDark);
        g.rect(x - 5, GY - 8, 2, 2, C.snakeDark);
        g.rect(x + 5 + sway, GY - 15, 4, 8, C.snake);
        g.rect(x + 5 + sway, GY - 16, 7, 4, C.snake);
        g.rect(x + 9 + sway, GY - 15, 1, 1, P.fg);
        if (Math.floor(t * 5) % 3 === 0) g.rect(x + 12 + sway, GY - 14, 3, 1, P.pink);
      }
    }
    for (const L of this.logs) {
      const a = -L.x / 7;
      g.circle(L.x, GY - 7, 7, C.woodDark);
      g.circle(L.x, GY - 7, 5.5, C.wood);
      g.ring(L.x, GY - 7, 3, C.woodDark, 1);
      g.line(L.x, GY - 7, L.x + Math.cos(a) * 5, GY - 7 + Math.sin(a) * 5, C.woodDark, 1);
    }
    const tr = w.treasure;
    if (tr && !tr.got) {
      const by = GY - Math.abs(Math.sin(t * 2.5)) * 2;
      g.glow(P.yellow, 10);
      if (tr.kind === 'bar') {
        g.poly([tr.x - 8, by, tr.x - 6, by - 8, tr.x + 6, by - 8, tr.x + 8, by], P.yellow);
        g.noGlow();
        g.rect(tr.x - 5, by - 7, 8, 2, P.fg);
      } else if (tr.kind === 'gem') {
        g.poly([tr.x, by - 16, tr.x + 7, by - 8, tr.x, by, tr.x - 7, by - 8], P.cyan);
        g.noGlow();
        g.poly([tr.x, by - 16, tr.x + 7, by - 8, tr.x, by - 8], P.fg);
      } else {
        g.ring(tr.x, by - 8, 6, P.yellow, 3);
        g.noGlow();
        g.rect(tr.x - 2, by - 17, 4, 3, P.cyan);
      }
      // twinkle
      const tw = (t * 1.5) % 1;
      if (tw < 0.3) {
        const s = 4 * Math.sin((tw / 0.3) * Math.PI);
        g.line(tr.x + 6 - s, by - 14, tr.x + 6 + s, by - 14, P.fg, 1);
        g.line(tr.x + 6, by - 14 - s, tr.x + 6, by - 14 + s, P.fg, 1);
      }
    }
    // every runner's dark rim first, then the runners: where runners stand close together (or jump
    // through each other) one's rim never cuts into another, so all four stay in sight
    const shown = this.players.filter((p) => !this.hidden(p)).map((p) => {
      const moving = p.ground && Math.abs(p.vx) > 1;
      const spr = p.vine ? HANG : !p.ground ? JUMP : moving ? RUN[Math.floor(this.t * 10) % RUN.length] : RUNNER;
      return { p, spr, y: p.y - (p.vine ? 2 : 15), o: { flip: p.face < 0 } };
    });
    for (const { p, spr, y, o } of shown) for (let k = 0; k < 4; k++) g.sprite(spr, p.x + RIM[k * 2], y + RIM[k * 2 + 1], 3, this.rimMap, o);
    for (const { p, spr, y, o } of shown) {
      g.glow(p.color, 6);
      g.sprite(spr, p.x, y, 3, this.runnerMap(P, p.color), o);
      g.noGlow();
    }
    // mini map of treasure screens
    g.rect(320 - SCREENS * 5 - 3, 341, SCREENS * 10 + 4, 14, P.bg);
    for (let i = 0; i < SCREENS; i++) {
      const x = 320 - SCREENS * 5 + i * 10;
      const tt = this.world[i].treasure;
      g.rect(x, 344, 8, 8, i === this.screen ? P.fg : tt && !tt.got ? P.yellow : P.line);
    }
  }
}

export default {
  id: 'vine-runners',
  title: 'Vine Runners',
  genre: 'Jungle platformer',
  blurb: 'Run through 24 jungle screens before the clock runs out and pick up every treasure to go on to a new jungle. Swing over tar pits on vines and hop across crocodile heads, but only while their jaws are shut.',
  controls: 'Left/right: run.  A or up: jump.  Jump into a vine to grab it; A or down lets go.  The bar at the bottom shows treasure screens.',
  icon: ['XXXXXXXX', '...o....', '...o....', '....o...', '....o.y.', '.....yyy', '........', 'XX....XX'],
  Game: VineRunners,
};
