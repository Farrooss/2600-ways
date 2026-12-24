// Leaf Leapers — tree frogs that never stop bouncing climb a giant beanstalk, leaf by leaf, ahead of a
// greedy caterpillar that eats the stalk from below. GPL-3.0-or-later.
//
// Heights are measured upward from the foot of the stalk (p.a, leaf.a); `base` is the height at the
// bottom of the screen. Every row of leaves keeps one sound leaf within a comfortable jump of the
// one below it, so there is always a way up.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { clamp, wrap } from '../util.js';

const VIEW = 338, FOOT = 360;
const G = 620, JUMP = 335, SPRING = 590, RUN = 178; // pull of the ground, bounce, mushroom bounce, sideways speed
const LEAFW = 54;
const RAISE = 1.25; // seconds a dandelion takes to bring a frog back

// shortest way round from x to y (the sides of the screen join up)
const side = (d) => { d = wrap(d + 320, 640) - 320; return d; };

const FROG_UP = ['..e....e..', '.eweeeewe.', '.edeeeede.', '.eeeeeeee.', '..eeeeee..', '..ehhhhe..', '..ehhhhe..', '.eeehheee.', '.ee....ee.', 'ee......ee', 'e........e'];
const FROG_DOWN = ['..e....e..', '.eweeeewe.', '.edeeeede.', 'eeeeeeeeee', 'eehhhhhhee', 'e.ehhhhe.e', 'eeeeeeeeee', 'eee....eee'];
const WASP_A = ['..w..w...', '.www.ww..', '..wwww...', '.ffyffyf.', 'fffyffyfw', 'ffdyffyfd', '.ffyffyf.', '...d..d..'];
const WASP_B = ['.........', '.........', 'wwwwwww..', '.ffyffyf.', 'fffyffyfw', 'ffdyffyfd', '.ffyffyf.', '...d..d..'];
const SHROOM = ['...rrrr...', '.rrwrrwrr.', 'rrrrrrrrrr', 'rwrrwrrrwr', '...eeee...', '...eeee...'];

class LeafLeapers extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'STALK';
    if (this.versus) { this.rounds = 3; this.lastLevel = 3; this.showLives = false; for (const p of this.players) p.lives = Infinity; }
    this.nextLife = 200;
    this.newStalk(1);
  }
  add(pts, p) {
    super.add(pts, p);
    if (this.versus) return;
    while (this.score >= this.nextLife) { this.nextLife += 200 + 50 * this.level; this.lives = Math.min(9, this.lives + 1); this.sfx('extra'); this.say('EXTRA LIFE', 1); }
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + (p.score === 1 ? ' pt' : ' pts'); }

  newStalk(level) {
    this.level = level;
    const r = this.r;
    this.height = Math.min(4600, (this.versus ? 2000 : 1700) + 380 * (level - 1));
    this.leaves = [];
    this.drops = [];
    this.wasps = [];
    this.puffs = [];
    const hard = this.diff.density, prog = Math.min(1, (level - 1) / 6);
    // the ground: one wide leaf across the foot, and a cloud at the top
    this.leaves.push({ x: 320, a: 14, w: 660, kind: 'ground' });
    let a = 14, px = 320, row = 0;
    while (a < this.height - 96) {
      row++;
      const up = a / this.height;
      a += r.range(40, 48 + 14 * Math.min(1, up * 0.7 + prog * 0.6));
      // the sure way up: a sound leaf an easy jump from the last one
      let x = px + (px < 320 ? 60 : -60);
      for (let t = 0; t < 12; t++) { const c = wrap(px + r.range(35, 135) * r.sign(), 640); if (c >= 40 && c <= 600) { x = c; break; } }
      const main = { x, a, w: LEAFW, kind: 'leaf' };
      const odds = up * 0.5 + prog * 0.5;
      if (row > 6 && r() < (0.1 + 0.2 * odds) * hard) { main.kind = 'glide'; main.x0 = x; main.amp = Math.min(60, x - 34, 606 - x); main.ph = r() * 6.28; main.sp = r.range(0.7, 1.1) * Math.sqrt(this.diff.speed); }
      this.leaves.push(main);
      px = x;
      const more = (this.n > 2 ? 2 : 1) + (r() < 0.45 ? 1 : 0);
      for (let k = 0; k < more; k++) {
        for (let t = 0; t < 8; t++) {
          const lx = r.range(34, 606), la = a + r.range(-12, 12);
          if (this.leaves.slice(-6).some((l) => Math.abs(l.a - la) < 26 && Math.abs(l.x - lx) < LEAFW + 30 + (l.amp || 0))) continue;
          const dry = row > 3 && r() < (0.16 + 0.34 * odds) * hard;
          this.leaves.push({ x: lx, a: la, w: dry ? 46 : LEAFW, kind: dry ? 'dry' : 'leaf' });
          break;
        }
      }
      // a mushroom to spring from, now and then
      if (row > 2 && r() < 0.13) { const l = this.leaves[this.leaves.length - 1]; if (l.kind === 'leaf') l.shroom = true; }
      // dew drops: a little arc over a leaf
      if (r() < 0.55) {
        const l = this.leaves[this.leaves.length - 1 - r.int(0, Math.min(1, more))], n = r.int(1, 3);
        for (let k = 0; k < n; k++) this.drops.push({ x: wrap(l.x + (k - (n - 1) / 2) * 17, 640), a: l.a + 34 + (n === 3 && k === 1 ? 9 : 0), ph: r() * 6 });
      }
      // a wasp patrols between two rows, never over the first screen of the first stalk
      if (a > (level === 1 ? (this.diff.assist ? 900 : 480) : 340) && r() < (0.075 + 0.07 * odds) * hard && !this.wasps.some((w) => a - w.a < 130)) this.wasps.push({ x: r.range(120, 520), a: a + 26, amp: r.range(60, 150), ph: r() * 6.28, sp: r.range(0.5, 0.9) * this.diff.speed });
      if (row > 8 && r() < 0.025) this.puffs.push({ x: r.range(80, 560), a: a + 40 });
    }
    this.leaves.push({ x: 320, a: this.height, w: 420, kind: 'cloud' });
    // a short way to the cloud
    this.leaves.push({ x: clamp(px + (px < 320 ? 60 : -60), 60, 580), a: this.height - 46, w: LEAFW, kind: 'leaf' });
    this.leaves.sort((p, q) => p.a - q.a);
    this.base = 0;
    this.creep = 0;
    this.raceT = null;
    this.placeNo = 0;
    this.clock = 0;
    this.players.forEach((p) => {
      p.done = false; p.lift = 0; p.dizzy = 0; p.ride = 0; p.hb = 0; p.vx = 0;
      if (p.out) return;
      p.dead = false; p.inv = 1;
      p.x = this.spread(p.i, 200, 440); p.a = 20; p.vy = JUMP; p.last = 14; p.best = 0; p.sq = 0;
      p.y = this.sy(p.a);
    });
    this.say(this.versus ? level === this.rounds ? 'LAST RACE — DOUBLE POINTS!' : 'RACE ' + level + ' OF ' + this.rounds : 'STALK ' + level + ' — UP TO THE CLOUD!', 1.7);
  }
  sy(a) { return FOOT - (a - this.base); }
  leafX(l, t = this.t) { return l.kind === 'glide' ? l.x0 + Math.sin(t * l.sp + l.ph) * l.amp : l.x; }
  waspX(w, t = this.t) { return w.x + Math.sin(t * w.sp + w.ph) * w.amp; }
  active(q) { return !q.dead && !q.out && !q.done && !(q.lift > 0); }

  // Back in play: a dandelion seed floats the frog up to a sound leaf in the middle of the screen.
  spawn(p) {
    const want = this.base + (this.versus ? 75 : 130); // in a race, a fall costs some height too
    let best = null, bv = 1e9;
    for (const l of this.leaves) {
      if (l.kind === 'dry' || l.kind === 'ground' && this.base > 5 || l.a < this.base + 60 || l.a > this.base + 260) continue;
      const crowd = this.players.filter((q) => q !== p && !q.dead && Math.abs(side(q.x - l.x)) < 40 && Math.abs((q.lift > 0 ? q.goal - 46 : q.a) - l.a) < 60).length;
      const v = Math.abs(l.a - want) + crowd * 90 + (l.kind === 'glide' ? 40 : 0);
      if (v < bv) { bv = v; best = l; }
    }
    p.x = best ? clamp(this.leafX(best), 30, 610) : 320;
    p.goal = (best ? best.a : want) + 46;
    p.a = this.base - 10; p.lift = RAISE; p.vy = 0; p.vx = 0; p.dizzy = 0; p.ride = 0; p.last = best ? best.a : want;
    p.inv = RAISE + 1.6;
  }
  update(dt) {
    if (this.over) return;
    this.clock += dt;
    for (const l of this.leaves) if (l.gone > 0) { l.gone -= dt; }
    for (const p of this.players) if (!p.dead && !p.out && !p.done) this.move(p, dt);
    // frogs on the cloud hop to their own place and wait there
    for (const p of this.players) if (p.done) { p.x += (this.spread(p.i, 230, 410) - p.x) * Math.min(1, dt * 4); p.vy = Math.sin(this.t * 6 + p.i * 1.4) * 60; p.a = this.height + Math.abs(Math.sin(this.t * 3 + p.i * 0.7)) * 9; }
    this.heads();
    this.view(dt);
    for (const p of this.players) {
      p.y = this.sy(p.a);
      if (this.active(p) && p.a < this.base - 6) this.fell(p);
    }
    // the count toward the cloud
    const act = this.players.filter((q) => this.active(q)), top = act.length ? Math.max(...act.map((q) => q.a)) : this.base;
    if (this.raceT != null) this.raceT -= dt;
    this.extra = this.raceT != null ? 'HURRY UP! ' + Math.max(0, Math.ceil(this.raceT)) : 'TO THE CLOUD ' + Math.max(0, Math.ceil((this.height - top) / 10));
    const left = this.players.filter((q) => !q.out && !q.done);
    if (this.players.some((q) => q.done) && (!left.length || this.raceT <= 0)) this.nextStalk();
    else if (this.versus && this.clock > 120) this.nextStalk();
  }
  nextStalk() {
    if (this.versus) { if (this.level >= this.rounds) { this.end(true); return; } this.sfx('win'); this.newStalk(this.level + 1); return; }
    const nd = this.players.filter((q) => q.done).length;
    this.add(15 * this.level + 5 * nd);
    if (nd === this.n && this.n > 1) this.say('ALL TOGETHER!', 1);
    this.sfx('win');
    this.newStalk(this.level + 1);
  }
  move(p, dt) {
    if (p.hb > 0) p.hb -= dt;
    if (p.sq > 0) p.sq -= dt;
    if (p.lift > 0) {
      p.lift -= dt;
      p.a += (p.goal - p.a) * Math.min(1, dt * 3.4);
      if (p.lift <= 0) p.vy = 40;
      return;
    }
    const want = p.dizzy > 0.35 ? 0 : clamp(p.input.x || 0, -1, 1) * RUN;
    p.vx += (want - p.vx) * Math.min(1, dt * 10);
    p.x = wrap(p.x + p.vx * dt, 640);
    if (p.vx > 20) p.face = 1; else if (p.vx < -20) p.face = -1;
    if (p.dizzy > 0) p.dizzy -= dt;
    if (p.ride > 0) { p.ride -= dt; p.vy = 270; p.a += p.vy * dt; if (p.ride <= 0) p.vy = 200; this.grab(p); return; }
    const was = p.a;
    p.vy = Math.max(-420, p.vy - G * dt);
    p.a += p.vy * dt;
    this.grab(p);
    // landing: only on the way down, and a few pixels past an edge still count
    if (p.vy < 0 && !(p.dizzy > 0.35)) for (const l of this.leaves) {
      if (l.gone > 0 || was < l.a - 1 || p.a > l.a) continue;
      const lx = this.leafX(l), wide = l.kind === 'ground';
      if (!wide && Math.abs(side(p.x - lx)) > l.w / 2 + 6) continue;
      p.a = l.a; p.last = l.a; p.sq = 0.12; l.dip = this.t;
      if (l.kind === 'cloud') { this.arrive(p); return; }
      const on = l.shroom && Math.abs(side(p.x - lx)) < 15;
      p.vy = on ? SPRING : JUMP;
      if (on) { this.sfx('jump'); l.pop = this.t; this.burst(p.x, this.sy(l.a), this.pal.red, 8, 70); } else if (!p.bot) this.sfx('hop');
      if (l.kind === 'dry') { l.gone = this.diff.assist ? 2.5 : 4; for (let k = 0; k < 7; k++) this.particles.push({ x: lx + (this.r() - 0.5) * 40, y: this.sy(l.a), vx: (this.r() - 0.5) * 60, vy: 20 + this.r() * 60, life: 0.7, color: this.colours().dry }); }
      // height climbed is worth points, once
      const best = Math.floor(l.a / 90);
      if (!this.versus && best > (p.best || 0)) { this.add(best - p.best, p); p.best = best; }
      break;
    }
    // wasps: bounce off the top, get knocked down from anywhere else
    for (const w of this.wasps) {
      if (w.hit) continue;
      const dx = Math.abs(side(p.x - this.waspX(w))), dy = p.a + 8 - w.a;
      if (dx > 17 || dy < -10 || dy > 17) continue;
      if (p.vy < 0 && dy > 3) {
        w.hit = true; p.vy = JUMP * 1.15; this.sfx('smallboom'); if (!this.versus) this.add(5, p);
        this.burst(this.waspX(w), this.sy(w.a), this.colours().foe, 12, 100);
      } else if (!(p.inv > 0) && !(p.dizzy > 0)) { p.dizzy = 0.8; p.vy = Math.min(p.vy, -60); p.inv = 1.4; this.sfx('hit'); this.shake = 0.12; }
    }
  }
  grab(p) {
    const y = p.a + 8;
    for (const d of this.drops) if (!d.got && Math.abs(d.a - y) < 15 && Math.abs(side(d.x - p.x)) < 15) { d.got = true; if (!this.versus) this.add(1, p); this.sfx('pick', 1.5); }
    for (const f of this.puffs) if (!f.got && Math.abs(f.a - y) < 18 && Math.abs(side(f.x - p.x)) < 18) { f.got = true; p.ride = 1.7; p.dizzy = 0; this.sfx('power'); this.say('P' + (p.i + 1) + ' CATCHES A DANDELION!', 1); }
  }
  // Frogs bounce off each other's heads: the one on top is flung high. In versus the one below is pushed down.
  heads() {
    for (const p of this.players) for (const q of this.players) {
      if (p === q || !this.active(p) || !this.active(q) || p.hb > 0 || p.dizzy > 0 || p.ride > 0) continue;
      const dy = p.a - q.a;
      if (p.vy - q.vy > -60 || p.vy > 0 || dy < 7 || dy > 19 || Math.abs(side(p.x - q.x)) > 13) continue;
      p.vy = 440; p.hb = 0.8; p.sq = 0.12; q.sq = 0.15;
      if (this.versus) q.vy = Math.min(q.vy, -90);
      this.sfx('jump');
      if (!this.versus) { this.add(2, p); this.say('LEAPFROG!', 0.7); }
    }
  }
  arrive(p) {
    p.done = true; p.vy = 0; p.vx = 0;
    if (this.versus) {
      const pts = ([3, 2, 1][this.placeNo++] || 0) * (this.level === this.rounds ? 2 : 1);
      this.add(pts, p); this.say('P' + (p.i + 1) + ' +' + pts, 0.9);
      if (this.raceT == null) this.raceT = 10;
    } else { this.add(10, p); if (this.raceT == null) this.raceT = 12; }
    this.sfx('coin');
    this.burst(p.x, this.sy(this.height), p.color, 16, 90);
  }
  fell(p) {
    // the picture was pulled up from under this frog by a team-mate: a free ride back
    if (!this.versus && this.players.some((q) => q !== p && this.active(q)) && p.last < this.base - 4) {
      this.spawn(p); this.sfx('splash'); this.say('P' + (p.i + 1) + ' FLOATS BACK UP', 0.9);
      return;
    }
    this.chomp = { x: p.x, t: 0.5 };
    p.y = 350;
    this.kill(p, { force: true });
  }
  view(dt) {
    if (this.chomp && (this.chomp.t -= dt) <= 0) this.chomp = null;
    const act = this.players.filter((q) => this.active(q));
    // the caterpillar eats its way up: slow, a bit faster on each stalk
    if (this.clock > 3) this.creep = Math.max(this.creep, this.base) + (this.diff.assist ? 7 : 15) * this.diff.speed * (1 + 0.1 * Math.min(8, this.level - 1)) * dt;
    let want = Math.max(this.base, this.creep);
    if (act.length) {
      const lead = Math.max(...act.map((q) => q.a)), low = Math.min(...act.map((q) => q.a));
      const solo = lead - 190, team = Math.max(lead - 275, Math.min(solo, low - 70));
      want = Math.max(want, act.length > 1 ? team : solo);
    } else if (this.players.some((q) => q.done)) want = Math.max(want, this.height - 200);
    want = Math.min(want, this.height - 200);
    this.base += Math.max(0, want - this.base) * Math.min(1, dt * 5);
  }

  // ---------- drawing ----------
  colours() {
    const P = this.pal, key = this.level;
    if (this.C && this.C.P === P && this.C.key === key) return this.C;
    const dark = P.mode === 'dark', land = P.land || P.green, white = dark ? mix(P.fg, '#ffffff', 0.6) : mix(P.bg, '#ffffff', 0.75), black = dark ? mix(P.bg, '#000000', 0.55) : mix(P.fg, '#000000', 0.3);
    // each stalk has its own sky
    const tint = [P.cyan, P.pink, P.orange, P.purple, P.blue][(key - 1) % 5];
    this.C = {
      P, key, dark, white, black, foe: foe(P, ['purple', 'pink']),
      low: mix(P.bg, land, dark ? 0.26 : 0.35), high: mix(P.bg, tint, dark ? 0.32 : 0.32),
      leaf: mix(land, P.green, 0.5), leafHi: mix(mix(land, P.green, 0.6), '#ffffff', 0.45), leafLo: mix(mix(land, P.green, 0.4), '#000000', 0.35),
      stalk: mix(P.bg, mix(land, P.green, dark ? 0 : 0.3), dark ? 0.72 : 0.7), stalk2: mix(P.bg, mix(land, P.green, dark ? 0 : 0.3), dark ? 0.46 : 0.48),
      dry: mix(P.orange, '#000000', dark ? 0.35 : 0.2), dryHi: mix(P.orange, P.yellow, 0.45), cloud: mix(white, tint, 0.08), cloudLo: mix(white, tint, 0.3), puffy: mix(P.bg, white, dark ? 0.1 : 0.45),
    };
    return this.C;
  }
  draw(g) {
    const P = this.pal, C = this.colours(), top = this.TOP;
    // the sky in bands, greener near the ground, tinted higher up
    for (let k = 0; k < 13; k++) { const h = clamp((this.base + (12 - k) * 26) / this.height, 0, 1); g.rect(0, top + k * 26, 640, 26.5, mix(C.low, C.high, h)); }
    // far clouds
    for (let k = 0; k < 7; k++) { const y = wrap(k * 71 + this.base * 0.25, 430) - 30, x = wrap(k * 211 + this.t * (3 + k % 3), 720) - 40; g.rect(x - 34, y, 68, 10, C.puffy); g.rect(x - 20, y - 8, 36, 10, C.puffy); g.rect(x - 44, y + 5, 88, 6, C.puffy); }
    this.drawStalk(g, C);
    for (const l of this.leaves) { const y = this.sy(l.a); if (y > top - 20 && y < 400) this.drawLeaf(g, l, y, C); }
    for (const d of this.drops) if (!d.got) { const y = this.sy(d.a) + Math.sin(this.t * 3 + d.ph) * 1.5; if (y > top && y < 370) { g.rect(d.x - 1, y - 5, 2, 2, P.cyan); g.rect(d.x - 2.5, y - 3, 5, 6, P.cyan); g.rect(d.x - 1.5, y - 2, 1.5, 2, C.white); } }
    for (const f of this.puffs) if (!f.got) { const y = this.sy(f.a) + Math.sin(this.t * 2 + f.x) * 3; if (y > top && y < 380) this.drawDandelion(g, f.x, y + 14, C); }
    for (const w of this.wasps) if (!w.hit) { const y = this.sy(w.a) + Math.sin(this.t * 5 + w.ph) * 2; if (y > top - 10 && y < 370) g.pix(Math.floor(this.t * 20) % 2 ? WASP_A : WASP_B, this.waspX(w), y, 2.3, { f: C.foe, y: C.white, w: mix(C.white, P.cyan, 0.3), d: C.black, outline: C.black }, { flip: Math.cos(this.t * w.sp + w.ph) < 0 }); }
    for (const p of this.players) {
      if (p.out || (p.dead) || (this.hidden(p) && !(p.lift > 0))) continue;
      if (p.lift > 0 || p.ride > 0) this.drawDandelion(g, p.x, this.sy(p.a) - 6, C);
      this.drawFrog(g, p, C);
      for (const o of [-640, 640]) if (Math.abs(p.x + o - 320) < 340) { const x = p.x; p.x += o; this.drawFrog(g, p, C); p.x = x; }
    }
    this.drawCaterpillar(g, C);
    // how far up the stalk everyone is
    const gt = 44, gh = 270, at = (a) => gt + gh * (1 - clamp(a / this.height, 0, 1));
    g.alpha(0.75); g.rect(5, gt - 14, 22, gh + 22, C.black); g.alpha(1);
    g.rect(15, gt, 2, gh, C.leafHi); g.rect(9, gt - 8, 14, 5, C.cloud); g.rect(12, gt - 11, 8, 4, C.cloud);
    g.rect(11, at(this.base), 10, 3, C.foe);
    for (const p of this.players) if (!p.out) g.rect(9 + (p.i % 2) * 8, at(p.done ? this.height : p.a) - 2, 6, 4, p.color);
  }
  drawStalk(g, C) {
    for (let k = -1; k < 30; k++) {
      const a = Math.floor(this.base / 12) * 12 + k * 12, y = this.sy(a);
      if (a > this.height + 10 || a < 0) continue;
      const s = a * 0.019, x1 = 320 + Math.sin(s) * 30, x2 = 320 - Math.sin(s) * 30, front = Math.cos(s) > 0;
      g.rect((front ? x2 : x1) - 10, y - 12, 20, 12.5, C.stalk2);
      g.rect((front ? x1 : x2) - 11, y - 12, 22, 12.5, C.stalk);
      g.rect((front ? x1 : x2) - 7, y - 12, 3, 12.5, C.stalk2);
      if (a % 96 === 0) { const d = (a / 96) % 2 ? 1 : -1, bx = 320 + d * 26; g.rect(bx, y, d * 26, 3, C.stalk2); g.rect(bx + d * 26, y - 5, d * 5, 6, C.stalk2); }
    }
  }
  drawLeaf(g, l, y, C) {
    const P = this.pal;
    if (l.kind === 'ground') { g.rect(0, y, 640, 50, C.leafLo); g.rect(0, y, 640, 4, C.leaf); for (let x = 4; x < 640; x += 13) g.rect(x, y - 3 - (x % 3), 2, 5, C.leafHi); return; }
    if (l.kind === 'cloud') {
      g.rect(116, y + 3, 408, 22, C.cloud); g.rect(130, y + 25, 380, 8, C.cloudLo); g.rect(104, y + 9, 432, 12, C.cloud);
      for (let k = 0; k < 9; k++) g.circle(140 + k * 45, y + 8, 12 + (k % 3) * 3, C.cloud);
      g.text('CLOUD GARDEN', 320, y + 12, { size: 11, color: C.black, align: 'center', bold: true });
      for (let k = 0; k < 6; k++) { const x = 150 + k * 68; g.rect(x, y - 12, 2, 9, C.leaf); g.circle(x + 1, y - 13, 4, [P.pink, P.yellow, P.orange][k % 3]); g.circle(x + 1, y - 13, 1.6, C.white); }
      return;
    }
    if (l.gone > 0) { if (l.gone < 0.5 && Math.floor(this.t * 12) % 2) return; if (l.gone >= 0.5) return; }
    const x = this.leafX(l), hw = l.w / 2, dip = l.dip && this.t - l.dip < 0.25 ? Math.sin((this.t - l.dip) * 12.5) * 4 : 0, yy = y + dip;
    const dry = l.kind === 'dry', c = dry ? C.dry : C.leaf, hi = dry ? C.dryHi : C.leafHi, lo = dry ? mix(C.dry, '#000000', 0.35) : C.leafLo;
    g.rect(x - hw, yy + 1, l.w, 3, c); g.rect(x - hw + 4, yy, l.w - 8, 6, c); g.rect(x - hw + 10, yy + 5, l.w - 20, 3, lo);
    g.rect(x - hw + 5, yy, l.w - 10, 1.5, hi);
    for (let k = -2; k <= 2; k++) g.rect(x + k * 9 - 1, yy + 2, 2, 3, lo);
    if (dry) { g.rect(x - 12, yy, 3, 4, C.low); g.rect(x + 7, yy + 3, 4, 5, C.low); }
    if (l.kind === 'glide') { // two ladybird wings hum under a gliding leaf
      const w = Math.floor(this.t * 16) % 2 ? 7 : 3; g.rect(x - 8, yy + 8, 16, 5, P.orange); g.rect(x - 3, yy + 8, 1.5, 5, C.black); g.rect(x + 2, yy + 9, 2, 2, C.black); g.rect(x - 10 - w, yy + 8, w, 2, C.white); g.rect(x + 10, yy + 8, w, 2, C.white);
    }
    if (l.shroom) { const s = l.pop && this.t - l.pop < 0.2 ? 0.6 : 1; g.pix(SHROOM, x, yy + 1, 2.4 * (s < 1 ? 0.8 : 1), { r: P.orange, w: C.white, e: C.cloudLo, outline: C.black }, { foot: true }); }
  }
  drawDandelion(g, x, y, C) {
    const s = Math.sin(this.t * 3) * 2;
    g.line(x, y, x + s, y - 22, C.white, 1);
    for (let k = 0; k < 9; k++) { const a = -Math.PI + (k * Math.PI) / 8; g.line(x + s, y - 22, x + s + Math.cos(a) * 12, y - 22 + Math.sin(a) * 11, C.white, 1); g.rect(x + s + Math.cos(a) * 12 - 1, y - 22 + Math.sin(a) * 11 - 1, 2.5, 2.5, C.white); }
  }
  drawFrog(g, p, C) {
    const up = p.vy > 40 && !(p.sq > 0), x = p.x, y = this.sy(p.a) + 1;
    const map = { e: p.color, h: mix(p.color, C.white, 0.55), w: C.white, d: C.black, outline: C.black };
    if (p.dizzy > 0) { g.save(); g.translate(x, y - 9); g.rotate(p.dizzy * 9); g.pix(FROG_UP, 0, 0, 2, map); g.restore(); for (let k = 0; k < 3; k++) { const a = this.t * 7 + k * 2.1; g.rect(x + Math.cos(a) * 13 - 1.5, y - 24 + Math.sin(a) * 4, 3, 3, this.pal.yellow); } return; }
    g.pix(up ? FROG_UP : FROG_DOWN, x, y, 2, map, { foot: true });
  }
  // The caterpillar: its back rolls along the bottom of the picture and its head turns to the lowest frog.
  drawCaterpillar(g, C) {
    const act = this.players.filter((q) => this.active(q));
    const low = act.length ? act.reduce((a, b) => (b.a < a.a ? b : a)) : null, want = this.chomp ? this.chomp.x : low ? low.x : 320;
    this.hx = (this.hx ?? 320) + (want - (this.hx ?? 320)) * (this.chomp ? 0.5 : 0.03);
    if (this.base < 6) return;
    const c = C.foe, lo = mix(c, C.black, 0.35), x = this.hx;
    for (let k = 0; k < 24; k++) { const bx = k * 28, by = 357 + Math.sin(this.t * 4 - k * 0.7) * 3; g.circle(bx, by, 15, k % 2 ? c : lo); g.rect(bx - 2, by - 12, 4, 3, C.white); }
    const up = this.chomp ? Math.sin((0.5 - this.chomp.t) * 6.28) * 14 : 0, y = 344 - up + Math.sin(this.t * 4) * 2;
    g.circle(x, y, 19, C.black); g.circle(x, y, 17, c);
    for (const s of [-1, 1]) { g.line(x + s * 7, y - 15, x + s * 12, y - 26, C.black, 2); g.circle(x + s * 12, y - 27, 3, this.pal.yellow); g.circle(x + s * 7, y - 5, 5, C.white); g.circle(x + s * 7, y - 7, 2.4, C.black); }
    const m = this.chomp || Math.floor(this.t * 3) % 2; g.rect(x - 7, y + 5, 14, m ? 8 : 3, C.black); if (m) { g.rect(x - 5, y + 5, 3, 3, C.white); g.rect(x + 2, y + 5, 3, 3, C.white); }
  }
}

// ---------- computer players ----------

const def = {
  id: 'leaf-leapers',
  title: 'Leaf Leapers',
  genre: 'Bounce climber',
  blurb: 'Your tree frog never stops bouncing. Steer it from leaf to leaf up a giant beanstalk to the cloud garden, ahead of a greedy caterpillar. Bounce off a team-mate\'s head to fly even higher.',
  controls: 'Stick/arrows left and right: steer while you bounce.  Go off one side and you come back on the other.  Land on wasps and team-mates from above.  Mushrooms spring you high.',
  versus: 'A race up three beanstalks. First on the cloud scores 3, second 2, third 1, and the last race counts double. Land on a rival\'s head to push them down.',
  versusShort: 'A race up three beanstalks.',
  versusName: 'Stalk race',
  turns: true,
  icon: ['.XX..XX.', 'XoX..XoX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', 'X.XXXX.X', 'XX....XX', '.X....X.'],
  // Bot: on every look, work out which leaves it can still reach on the way down and pick the best of them
  // (high, sound, near, nobody else on it, no wasp in the way), then steer to where that leaf will be.
  bot(g, p, m, s) {
    if (p.lift > 0 || p.done) return {};
    if (p.ride > 0) return { x: clamp(side(320 - p.x) / 60, -1, 1) * 0.5 };
    // seconds until it comes down through height a, or -1
    const fall = (a) => { const d = p.vy * p.vy + 2 * G * (p.a - a); return d < 0 ? -1 : (p.vy + Math.sqrt(d)) / G; };
    const rising = p.vy > 0;
    if (rising !== m.rising) { m.rising = rising; m.pick = null; m.off = (m.rnd() - 0.5) * 34 * (1 - s); m.sloppy = m.rnd() < (1 - s) * 0.3; }
    const mates = g.players.filter((q) => q !== p && g.active(q));
    const judge = (l) => {
      if (l.gone > 0.3 || l.a < g.base + 4 || l.a > p.a + 100) return null;
      const t = fall(l.a);
      if (t < 0.03) return null;
      const lx = l.kind === 'ground' ? p.x : g.leafX(l, g.t + t), dx = side(lx - p.x), need = Math.max(0, Math.abs(dx) - l.w / 2 + 4);
      if (need > RUN * Math.max(0, t - 0.08) * 0.92) return null;
      let v = l.a + (l.shroom ? 90 : 0) + (l.kind === 'cloud' ? 200 : 0) - Math.abs(dx) * 0.12 - (l.kind === 'dry' ? 14 : 0) - (l.kind === 'glide' ? 8 : 0);
      for (const q of mates) if (q.tgt === l && (q.i < p.i || !q.bot)) v -= 60;
      for (const w of g.wasps) if (!w.hit && w.a > Math.min(p.a, l.a) - 6 && w.a < Math.max(p.a, l.a) + 90 && Math.abs(side(g.waspX(w, g.t + t * 0.6) - lx)) < 34) v -= 40 * (0.4 + s);
      return { l, v, dx, t };
    };
    let best = m.pick ? judge(m.pick) : null;
    if (!best || g.t > (m.until || 0)) {
      best = null;
      const all = [];
      for (const l of g.leaves) { const j = judge(l); if (j) all.push(j); }
      all.sort((a, b) => b.v - a.v);
      best = all[m.sloppy && all.length > 1 ? 1 : 0] || null;
      m.pick = best && best.l; m.until = g.t + 0.35;
    }
    p.tgt = m.pick;
    if (!best) { // nothing in reach: drift to the nearest leaf below
      let n = null, bd = 1e9;
      for (const l of g.leaves) if (l.a < p.a && l.a > g.base && !(l.gone > 0)) { const d = Math.abs(side(g.leafX(l) - p.x)) + (p.a - l.a) * 0.3; if (d < bd) { bd = d; n = l; } }
      return n ? { x: Math.sign(side(g.leafX(n) - p.x)) } : {};
    }
    // two on one leaf land side by side
    const twin = mates.find((q) => q.tgt === best.l), w = best.l.w / 2 - 4, aim = best.dx + clamp((m.off || 0) + (twin ? (p.i > twin.i ? 16 : -16) : 0), -w, w), glide = p.vx * 0.09;
    const need = aim - glide;
    if (Math.abs(need) < 5) return { x: 0 };
    return { x: clamp(need / 22, -1, 1) };
  },
  Game: LeafLeapers,
};
LeafLeapers.bot = def.bot; // (the how-to clips drive players with it)
export default def;
