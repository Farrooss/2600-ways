// Vine Runners — race through jungle screens for treasure, swinging over pits. GPL-3.0-or-later.
import { Game } from '../game.js';
import { clamp, rng } from '../util.js';

const GY = 250; // ground surface
const SCREENS = 24;
const RUNNER = [
  '.XX.',
  '.XX.',
  'XXXX',
  'XXXX',
  '.XX.',
  '.XX.',
  'X..X',
];
// run cycle (legs apart, passing, stride) and a jump pose with the legs tucked up
const BODY = RUNNER.slice(0, 5);
const RUN = [RUNNER, [...BODY, '.XX.', '.XX.'], [...BODY, 'XX..', 'X...']];
const JUMP = [...BODY, 'X..X', '....'];

class VineRunners extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'SCREEN';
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
    this.time = (this.diff.assist ? 360 : 240) / Math.sqrt(this.diff.speed);
    this.screen = 0;
    this.enter(0, 1);
    this.players.forEach((p) => this.spawn(p));
  }
  spawn(p) {
    p.x = this.entryX + p.i * 14 * this.entryDir; p.y = GY; p.vx = 0; p.vy = 0; p.ground = true; p.vine = false; p.stun = 0; p.face = this.entryDir;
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
    this.hazard = w.kind === 'fire' ? { x: 320, w: 18, kind: 'fire' } : w.kind === 'snake' ? { x: 340, w: 22, kind: 'snake' } : null;
  }
  pitRange() {
    const k = this.world[this.screen].kind;
    if (k === 'pit') return [235, 405];
    if (k === 'croc') return [225, 415];
    return null;
  }
  vineTip() {
    const v = this.vine;
    const th = v.A * Math.sin(this.t * v.w);
    const dth = v.A * v.w * Math.cos(this.t * v.w);
    return { x: v.px + Math.sin(th) * v.L, y: v.py + Math.cos(th) * v.L, vx: Math.cos(th) * v.L * dth, vy: -Math.sin(th) * v.L * dth };
  }
  crocOpen(c) { return Math.sin(this.t * 1.6 * this.diff.speed + c.phase * 3) > 0.25; }
  update(dt) {
    if (this.over) return;
    this.time -= dt;
    if (this.time <= 0) { this.time = 0; this.end(this.got === this.total); return; }
    const m = Math.floor(this.time / 60), sec = Math.floor(this.time % 60);
    this.extra = `TREASURE ${this.got}/${this.total}   ${m}:${String(sec).padStart(2, '0')}`;
    const pit = this.pitRange();
    for (const L of this.logs) if (L.roll) { L.x -= 55 * this.diff.speed * dt; if (L.x < -10) L.x = 650; }
    let flip = 0;
    if (this.settle > 0) this.settle -= dt;
    for (const p of this.players) {
      if (p.dead) continue;
      const inp = p.input;
      if (p.stun > 0) p.stun -= dt;
      if (p.vine) {
        const t = this.vineTip();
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
        if (Math.hypot(t.x - p.x, t.y - (p.y - 16)) < 20) { p.vine = true; this.sfx('pick'); continue; }
      }
      // landing
      if (p.y >= GY) {
        const overPit = pit && p.x > pit[0] && p.x < pit[1];
        let safe = !overPit;
        if (overPit && this.crocs.length) {
          for (const c of this.crocs) if (Math.abs(p.x - c.x) < 13) { safe = true; if (this.crocOpen(c)) { safe = false; } }
        }
        if (safe) { p.y = GY; p.vy = 0; p.ground = true; }
        else if (p.y > GY + 14) { this.sfx('splash'); this.kill(p); continue; }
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
        if (this.got === this.total) { this.add(Math.floor(this.time) * 50); this.end(true); return; }
      }
      // both edges stay shut just after a room change
      const minX = this.settle > 0 ? 8 : -Infinity, maxX = this.settle > 0 ? 632 : Infinity;
      if (p.x < minX || p.x > maxX) { p.x = clamp(p.x, minX, maxX); p.vx = 0; }
      if (p.x > 636) flip = 1;
      if (p.x < 4) flip = -1;
    }
    if (flip) {
      this.enter((this.screen + flip + SCREENS) % SCREENS, flip);
      for (const p of this.players) if (!p.dead) { p.x = this.entryX + p.i * 14 * flip; p.y = Math.min(p.y, GY); p.vine = false; if (p.y >= GY) p.ground = true; }
    }
  }
  draw(g) {
    const P = this.pal;
    // canopy and trunks
    g.rect(0, 22, 640, 30, P.green);
    for (let x = 0; x < 640; x += 16) g.circle(x + 8, 52, 9, P.green);
    for (let i = 0; i < 7; i++) g.rect(30 + i * 96, 52, 10, GY - 52, P.line);
    // ground
    g.rect(0, GY, 640, 14, P.yellow);
    g.rect(0, GY + 14, 640, 96, P.bg2);
    for (let x = 0; x < 640; x += 40) g.rect(x + 10, GY + 40, 20, 6, P.line);
    const pit = this.pitRange();
    const w = this.world[this.screen];
    if (pit) {
      const water = w.kind === 'croc';
      g.rect(pit[0], GY, pit[1] - pit[0], 30, water ? P.blue : P.bg);
      if (water) for (let x = pit[0]; x < pit[1]; x += 12) g.rect(x + ((this.t * 20) % 12), GY + 4, 6, 2, P.cyan);
    }
    for (const c of this.crocs) {
      const open = this.crocOpen(c);
      g.rect(c.x - 14, GY - 2, 28, 8, P.green);
      if (open) { g.poly([c.x - 14, GY - 2, c.x + 14, GY - 2, c.x + 14, GY - 16], P.green); g.rect(c.x - 6, GY - 12, 2, 2, P.fg); }
      else g.rect(c.x - 8, GY - 4, 2, 2, P.fg);
    }
    if (this.vine) {
      const t = this.vineTip();
      g.line(this.vine.px, this.vine.py, t.x, t.y, P.green, 2);
    }
    if (this.hazard) {
      const h = this.hazard;
      if (h.kind === 'fire') {
        g.glow(P.orange, 12);
        for (let i = 0; i < 3; i++) g.poly([h.x - 9 + i * 6, GY, h.x - 6 + i * 6, GY - 14 - Math.sin(this.t * 14 + i) * 4, h.x - 3 + i * 6, GY], i === 1 ? P.yellow : P.orange);
        g.noGlow();
      } else {
        g.rect(h.x - 11, GY - 5, 22, 5, P.red);
        g.rect(h.x + 6 + Math.sin(this.t * 6) * 2, GY - 12, 5, 8, P.red);
      }
    }
    for (const L of this.logs) {
      g.circle(L.x, GY - 7, 7, P.orange);
      g.ring(L.x, GY - 7, 3, P.bg2, 1);
    }
    const tr = w.treasure;
    if (tr && !tr.got) {
      g.glow(P.yellow, 10);
      if (tr.kind === 'bar') g.rect(tr.x - 8, GY - 8, 16, 8, P.yellow);
      else if (tr.kind === 'gem') g.poly([tr.x, GY - 16, tr.x + 7, GY - 8, tr.x, GY, tr.x - 7, GY - 8], P.cyan);
      else g.ring(tr.x, GY - 8, 6, P.yellow, 3);
      g.noGlow();
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      g.glow(p.color, 6);
      const moving = p.ground && Math.abs(p.vx) > 1;
      const spr = p.vine || !p.ground ? JUMP : moving ? RUN[Math.floor(this.t * 10) % RUN.length] : RUNNER;
      g.sprite(spr, p.x, p.y - 11, 3, { X: p.color }, { flip: p.face < 0 });
    }
    g.noGlow();
    // mini map of treasure screens
    for (let i = 0; i < SCREENS; i++) {
      const x = 320 - SCREENS * 5 + i * 10;
      const t = this.world[i].treasure;
      g.rect(x, 344, 8, 8, i === this.screen ? P.fg : t && !t.got ? P.yellow : P.line);
    }
  }
}

export default {
  id: 'vine-runners',
  title: 'Vine Runners',
  genre: 'Jungle platformer',
  blurb: 'Run through 24 jungle screens before the clock runs out and pick up every treasure. Swing over tar pits on vines and hop across crocodile heads, but only while their jaws are shut.',
  controls: 'Left/right: run.  A or up: jump.  Jump into a vine to grab it; A or down lets go.  The bar at the bottom shows treasure screens.',
  icon: ['XXXXXXXX', '...o....', '...o....', '....o...', '....o.y.', '.....yyy', '........', 'XX....XX'],
  Game: VineRunners,
};
