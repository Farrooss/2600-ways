// Lantern Bay — a night fishing trip in three parts: steer a glowing lantern down past the fish, hook
// everything on the way back up, and catch it all again in a basket when it flies out of the water.
// GPL-3.0-or-later.
//
// Depths are world pixels below the surface (0); `cam` is the depth at the top of the field, so a thing
// at depth d is drawn at TOP + d - cam. Above water the camera rests at BAY. p.x and p.y are always
// where the player is on the screen: a lantern under water, a tub with a basket in the air toss.
// Phases: cast, dive, reel, leap, toss, tally, pick. Fish swum past on the way down are still there on
// the way up, and more come out for the light.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { TOP, clamp } from '../util.js';
import { Bot } from '../bots.js';

// zone, size in px, coins, big ones; swim: speed, bob (px), bobs per second (radians)
const ZH = 900, SEA_Y = 292, BASKET = { w: 46, y: -58 };
const FISH = {
  sprat: { name: 'Glimmer', zone: 0, w: 22, h: 10, coins: 1, swim: [42, 3, 2] },
  stripy: { name: 'Stripy', zone: 0, w: 30, h: 22, coins: 2, swim: [34, 5, 1.6] },
  puff: { name: 'Puffer', zone: 0, w: 34, h: 26, coins: 3, swim: [15, 9, 1.2] },
  kite: { name: 'Kite fish', zone: 0, w: 32, h: 34, coins: 3, swim: [30, 24, 1.5] },
  curl: { name: 'Sea horse', zone: 1, w: 24, h: 38, coins: 4, swim: [9, 26, 1.8] },
  ribbon: { name: 'Ribbon eel', zone: 1, w: 50, h: 18, coins: 5, swim: [74, 13, 2.6] },
  grouper: { name: 'Grandpa', zone: 1, w: 74, h: 46, coins: 20, big: true, swim: [13, 5, 0.9] },
  sword: { name: 'Sailfin', zone: 2, w: 58, h: 28, coins: 7, dart: 1.3, swim: [96, 4, 1.2] },
  moon: { name: 'Moonfish', zone: 2, w: 34, h: 50, coins: 8, swim: [13, 14, 0.9] },
  manta: { name: 'Cloak ray', zone: 2, w: 86, h: 40, coins: 30, big: true, swim: [36, 16, 1.1] },
  angler: { name: 'Lampfish', zone: 3, w: 42, h: 36, coins: 10, swim: [11, 6, 1.4] },
  blob: { name: 'Droopy', zone: 3, w: 42, h: 30, coins: 12, swim: [7, 18, 0.7] },
  xray: { name: 'X-ray fish', zone: 3, w: 38, h: 20, coins: 9, dart: 2.4, swim: [84, 6, 1.5] },
  king: { name: 'Old King', zone: 3, w: 90, h: 50, coins: 50, big: true, swim: [20, 8, 0.8] },
};
const FINDS = {
  boot: { name: 'Old boot', w: 26, h: 26, coins: 1 }, teapot: { name: 'Teapot', w: 36, h: 26, coins: 5 },
  bottle: { name: 'Message', w: 36, h: 16, coins: 6 }, ring: { name: 'Rubber ring', w: 32, h: 32, coins: 4 },
  chest: { name: 'Treasure', w: 36, h: 28, coins: 25 },
};
const KINDS = Object.keys(FISH), JUNK = ['boot', 'teapot', 'bottle', 'ring'], ALL = KINDS.length + 6; // the log: fish, finds and the whale
const BAY = TOP - SEA_Y, TUB = 332, RIM = TUB + BASKET.y; // the camera above water, the tubs' waterline, the height of a basket
// trip by trip: how deep the line goes, how long the way down and the way up take
const LINE = [900, 1450, 2000, 2550, 3050, 3450], DOWN = [8.5, 11, 12.5, 13.5, 14, 14.5], UP = [9, 11, 12, 13, 13.5, 14];
const GROW = 1.35; // how much more each trip after the sixth asks for
const TUNE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3, 10 / 3]; // the rising notes of a streak
const CARDS = { line: ['LONG LINE', 4], bump: ['+1 HEART', 3], net: ['BIG NET', 3], magnet: ['MAGNET', 3], dash: ['FAST DASH', 3], bright: ['BRIGHTER', 3], star: ['LUCKY STAR', 3] };
const TEAM = ['line', 'bump', 'star']; // these help everybody, the rest only who picks them
const CLOCKS = ['shaveT', 'sq', 'wob', 'cd', 'ncd', 'net', 'dizzy', 'runT']; // seconds left, counted down every step
const CX = [165, 320, 475], CY = 118, PICK = 6;

class LanternBay extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'TRIP';
    this.log = new Set(); this.fx = []; this.news = [];
    if (this.versus) { this.lastLevel = 3; this.showLives = false; for (const p of this.players) p.lives = Infinity; }
    else this.lives = this.most = Math.round(this.diff.lives / 2); // a missed goal costs one, and trips are long
    for (const p of this.players) Object.assign(p, { up: { line: 0, bump: 0, net: 0, magnet: 0, dash: 0, bright: 0, star: 0 }, x: this.spread(p.i, 190, 450), y: 200, vx: 0, vy: 0, catch: [], hop: 0, vh: 0, on: -1, idle: 0, pile: [] });
    this.rushAt = this.versus ? 3 : this.r.int(3, 5); // one golden shoal is certain, more are luck
    this.newTrip(1);
  }
  team(id) { return this.players.reduce((n, p) => n + p.up[id], 0); }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score; }
  standings() { return this.resultFrom([...this.players].sort((a, b) => b.score - a.score), (p) => p.score, (p) => p.score + ' coins'); }

  // ---------- a trip ----------
  newTrip(level) {
    this.level = level;
    const k = Math.min(level, 6) - 1;
    this.line = Math.min(3900, LINE[this.versus ? Math.min(5, k * 2) : k] + 170 * this.team('line'));
    const full = LINE[this.versus ? Math.min(5, k * 2) : k], v = Math.sqrt(this.diff.speed);
    this.pace = (full / DOWN[k]) * v; this.pull = (full / UP[k]) * (0.6 + 0.4 * v); this.upTime = UP[k];
    this.goal = this.next || this.makeGoal(level); this.next = null;
    this.haul = 0; this.fresh = []; this.rush = false; this.flash = 0; this.stop = 0; this.fight = null; this.slow = 1; this.whale = null; this.deep = 0;
    this.hearts = this.versus ? 0 : 3 + Math.floor(this.n / 2) + (this.diff.assist ? 2 : 0) + this.team('bump');
    for (const p of this.players) Object.assign(p, { catch: [], haul: 0, dizzy: 0, wob: 0, inv: 0, dash: 0, cd: 0, net: 0, ncd: 0, run: 0, runT: 0, sq: 0, on: -1, f: 0, hearts: 3 + p.up.bump, x0: p.x, y0: p.y, tgt: null });
    // who starts where; in versus the places are dealt out anew for every trip, so no seat is the lucky one
    this.turnOf = [...this.players];
    if (this.versus) for (let k = this.n - 1; k > 0; k--) { const j = this.r.int(0, k); [this.turnOf[k], this.turnOf[j]] = [this.turnOf[j], this.turnOf[k]]; }
    this.turnOf.forEach((p, k) => { p.lane = k; });
    this.stock();
    this.cam = BAY; // (the shell may draw before the first step)
    this.go('cast');
  }
  go(phase) { this.phase = phase; this.pt = 0; }
  // Friendly targets: coins, a few of one kind of fish, or big ones. They take turns for as long as the round goes on.
  makeGoal(level) {
    if (this.versus) return null;
    const r = this.r, k = Math.min(level, 6) - 1, deep = LINE[k], D = this.diff, more = (D.name === 'Story' ? 0 : Math.max(0, level - 6));
    if (level === 5 || (level > 6 && level % 4 === 0)) {
      const id = level > 6 && r() < 0.4 ? 'king' : deep > 2.4 * ZH && r() < 0.5 ? 'manta' : 'grouper';
      return { id, n: Math.max(1, [1, 2, 3, 3][this.n - 1] + Math.floor(more * [1, 1, 1.4, 2][this.n - 1]) - (D.assist ? 1 : 0)) };
    }
    if (level === 2 || level === 4 || (more ? level === 7 : level > 6 && level % 4 === 3)) {
      const ok = KINDS.filter((id) => !FISH[id].big && id !== 'sprat' && id !== this.lastKind && (FISH[id].zone + 0.2) * ZH < deep * 0.62);
      this.lastKind = r.pick(ok);
      return { id: this.lastKind, n: Math.round((Math.min(level, 4) + more * 5) * (1 + 0.7 * (this.n - 1))) + (D.density > 1.2 ? 1 : 0) - (D.assist && level > 2 ? 1 : 0) };
    }
    // after the sixth trip the target runs ahead of what the line can carry, so a round comes to its end (never on Story)
    const base = [45, 0, 125, 0, 0, 400][k] * GROW ** more;
    return { id: 'coin', n: Math.round(base * (1 + 0.5 * (this.n - 1)) * ({ Story: 0.4, Easy: 0.7, Hard: 1.25, Arcade: 1.4 }[D.name] || 1) / 5) * 5 };
  }
  // How much of the goal is done, counting what still hangs on the lines.
  have() {
    const G = this.goal;
    if (!G) return 0;
    if (G.id === 'coin') return this.haul + (this.phase === 'toss' ? this.items.reduce((a, q) => a + (q.st ? 0 : q.v), 0) : this.phase === 'tally' ? 0 : this.players.reduce((a, p) => a + p.catch.reduce((b, c) => b + c.v, 0), 0));
    return this.phase === 'toss' || this.phase === 'tally' ? G.got || 0 : this.players.reduce((a, p) => a + p.catch.filter((c) => c.id === G.id).length, 0);
  }
  kindAt(d) {
    const z = Math.min(3, Math.floor(d / ZH)), f = d / ZH - z, G = this.goal;
    let sum = 0;
    const w = KINDS.map((id) => { const F = FISH[id], k = F.zone - z; const v = F.big ? 0 : (k === 0 ? 3 : k === -1 ? 1.1 : k === 1 && f > 0.55 ? 1 : 0) * (G && G.id === id ? 2 : 1); sum += v; return v; });
    let q = this.r() * sum;
    for (let i = 0; i < w.length; i++) if ((q -= w[i]) < 0) return KINDS[i];
    return 'stripy';
  }
  addFish(id, x, d, o = {}) {
    const F = FISH[id] || FINDS[id], S = F.swim || [0, 4, 1.3], r = this.r, lucky = !F.big && F.swim && r() < (0.03 + 0.035 * this.team('star')) / (1 + 0.25 * (this.n - 1));
    const f = { id, x, d, d0: d, w: F.w, h: F.h, big: !!F.big, find: !F.swim, dir: r.sign(), sp: S[0] * r.range(0.85, 1.15) * (0.75 + 0.25 * this.diff.speed), bob: S[1], rate: S[2], dart: F.dart || 0, ph: r() * 6.28, seed: r.int(0, 9), gold: lucky, v: F.coins * (lucky ? 3 : 1), f: 0, by: [0, 0, 0, 0], ...o };
    this.fish.push(f);
    return f;
  }
  // A few small fish swimming in formation.
  school(id, x, d, n, shape = 0, gold = false) {
    const dir = this.r.sign(), ph = this.r() * 6, F = FISH[id], sx = F.w + 8, sy = F.h + 6;
    for (let k = 0; k < n; k++) {
      const j = k - (n - 1) / 2, dx = shape === 1 ? j * sx : -Math.abs(j) * sx * 0.8 * dir, dy = shape === 1 ? Math.sin(k * 0.9) * 22 : j * sy * 1.3;
      this.addFish(id, clamp(x + dx, 60, 580), d + dy, { dir, ph, sp: F.swim[0] * 0.8, gold, v: F.coins * (gold ? 3 : 1) });
    }
  }
  stock() {
    const r = this.r, L = this.line, D = this.diff, t = this.level, dens = 0.72 + 0.28 * D.density;
    this.fish = []; this.haz = []; this.pearls = [];
    // big ones first, spread over the lower half; the first trip has one near the bottom
    const nb = t === 1 ? 1 : 2 + (this.n > 2 ? 1 : 0) + (this.goal && FISH[this.goal.id]?.big ? this.goal.n - 1 : 0);
    for (let k = 0; k < nb; k++) {
      const d = t === 1 ? L - 130 : L * (0.35 + (0.6 * (k + r() * 0.5)) / nb), z = d / ZH;
      const id = k < this.goal?.n && FISH[this.goal.id]?.big ? this.goal.id : z > 3 && t > 4 ? 'king' : z > 1.9 ? 'manta' : 'grouper';
      if (d < 330) continue;
      this.addFish(id, r.range(170, 470), d);
    }
    // the fish to dodge: one every few steps down, never two rows the same
    let last = 320;
    for (let d = 190; d < L + 60;) {
      const id = this.kindAt(d);
      let x = r.range(80, 560);
      if (Math.abs(x - last) < 90) x = 80 + ((x - 80 + 240) % 480);
      last = x;
      if (this.fish.some((f) => f.big && Math.abs(f.d - d) < 55 && Math.abs(f.x - x) < 95)) x = 80 + ((x - 80 + 240) % 480);
      if (id === 'sprat') { this.school('sprat', x, d, r.int(3, 4)); d += 20; } else this.addFish(id, x, d);
      d += r.range(46, 74) / dens / (this.n > 2 ? 1.12 : 1);
    }
    // finds: silly things that never cost a heart
    this.addFish('chest', r.range(120, 520), t === 1 ? L - 40 : L * r.range(0.55, 0.98), { dead: t > 1 && r() > 0.3 + 0.15 * this.team('star') });
    for (let k = 0; k < 1 + (t > 1 ? 1 : 0) + Math.min(2, this.team('star')); k++) this.addFish(r.pick(JUNK), r.range(100, 540), r.range(260, L - 80));
    this.fish = this.fish.filter((f) => !f.dead);
    // spiky things from the second trip on
    if (t > 1 || D.density > 1.2) for (let d = 420; d < L - 40; d += r.range(330, 620) / D.density / (1 + 0.06 * Math.min(8, t))) this.haz.push({ jelly: d > ZH * 0.8 && r() < 0.6, x: r.range(90, 550), d, d0: d, ph: r() * 6 });
    // strings of pearls to steer along
    for (let d = 60, x = 320; d < L - 60; d += r.range(150, 260) / (this.n > 2 ? 1.7 : this.n > 1 ? 1.25 : 1)) {
      x = this.n > 1 || d > 100 ? clamp(x + r.range(90, 260) * r.sign(), 90, 550) : 320;
      const a = r() * 6; for (let k = 0; k < 4; k++) this.pearls.push({ x: x + Math.sin(a + k * 0.8) * 16, d: d + k * 21 });
    }
    if (t === 3 || (t > 3 && r() < 0.35)) this.whale = { x: r.range(200, 440), d: Math.min(L - 300, r.range(1.5, 2.6) * ZH), dir: r.sign() };
  }
  // At the turn: the light calls more fish out along the whole way up.
  lure() {
    const r = this.r, from = this.cam - 20, G = this.goal;
    this.fish = this.fish.filter((f) => !f.gone && f.d < this.cam + 400);
    for (let d = from; d > 95;) {
      const id = this.kindAt(d), x = r.range(80, 560);
      if (id === 'sprat') this.school(id, x, d, 3); else this.addFish(id, x, d);
      d -= r.range(66, 104) / (1 + 0.25 * (this.n - 1));
    }
    // the first few dart in from the sides, so there is something to grab at once
    for (let k = 0; k < 3 + this.n; k++) { const dir = k % 2 ? 1 : -1, d = this.cam + r.range(20, 210); this.addFish(this.kindAt(d), dir > 0 ? r.range(-60, -10) : r.range(650, 700), d, { dir: -dir, dart: 0, sp: r.range(60, 90) }); }
    // one big shoal somewhere on the way
    if (from > 420) { const d = from * r.range(0.4, 0.75), id = r.pick(KINDS.filter((k) => !FISH[k].big && Math.abs(FISH[k].zone - d / ZH + 0.5) <= 1 && FISH[k].w < 45)) || 'stripy'; this.fish = this.fish.filter((f) => f.big || f.find || Math.abs(f.d - d) > 60); this.rush = this.level > 1 && (this.level === this.rushAt || r() < 0.07); this.school(id, 320, d, 7, 1, this.rush); this.rushD = d; }
    // what the goal asks for is always there to find
    // (big ones: as many as a dive cut short has left out)
    if (G && G.id !== 'coin' && from > 200) for (let k = 0, n = FISH[G.id].big ? Math.max(1, G.n + 1 - this.fish.filter((f) => f.id === G.id && f.d < from + 270).length) : G.n + 1; k < n; k++) this.addFish(G.id, r.range(100, 540), 180 + ((from - 180) * (k + r())) / (G.n + 1), { gold: false });
    for (const f of this.fish) if (!f.find) { f.dir = -f.dir; f.wow = 0.6; }
  }

  // ---------- the step ----------
  update(dt) {
    if (this.over) return;
    warmStep();
    for (const q of this.fx) { q.t += dt; if (q.vy != null) { q.y += q.vy * dt; if (q.g) q.vy += q.g * dt; } }
    this.fx = this.fx.filter((q) => q.t < q.life);
    if (this.news.length && (this.news[0].t += dt) > (this.news.length > 1 ? 0.8 : 1.4)) this.news.shift();
    if (this.cry && (this.cry.t += dt) > this.cry.life) this.cry = null;
    if (this.flash > 0) this.flash -= dt * 1.6;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.pt += dt;
    for (const p of this.players) {
      for (const k of CLOCKS) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
      const i = p.input; if (i.x || i.y || i.a || i.b || i.ap || i.bp) p.idle = 0; else p.idle += dt;
      if (p.dash > 0) p.dash = Math.max(0, p.dash - dt * 4);
      if (!(p.runT > 0)) p.run = 0;
    }
    this[this.phase](dt);
  }
  say(s, t = 1.2) { this.cry = { s, t: 0, life: t }; } // (the shell's own banner would cover the middle of the water)
  text(s, x, y, color, size = 11) {
    const w = s.length * size * 0.31 + 4; // (half its width: a text stays inside the picture)
    if (this.fx.length < 40) this.fx.push({ kind: 'text', s, x: clamp(x, w, 640 - w), y: Math.max(TOP + 28, y), vy: -30, t: 0, life: 0.8, color, size });
  }
  gain(p, v) { this.haul += v; p.haul += v; this.add(v, p); }

  // the lanterns drop from the boat while the camera follows them under water
  cast(dt) {
    const f = clamp(this.pt / 0.95, 0, 1), e = f * f * (3 - 2 * f);
    this.cam = BAY + (-70 - BAY) * e;
    for (const p of this.players) {
      const x1 = this.spread(p.lane, 170, 470), y1 = 150 + (p.lane % 2) * 26;
      p.x = p.x0 + (x1 - p.x0) * e; p.y = p.y0 + (y1 - p.y0) * e + Math.sin(f * Math.PI) * 60;
      const wl = TOP - this.cam;
      if (!p.wet && p.y > wl) { p.wet = true; this.fx.push({ kind: 'splash', x: p.x, y: wl, t: 0, life: 0.5, s: 1 }); if (!p.i) this.sfx('splash'); }
    }
    this.musicRate = 1;
    if (f >= 1) { this.go('dive'); for (const p of this.players) { p.wet = false; p.vx = 0; p.vy = 0; } if (this.level < 3) this.say('DODGE THE FISH!', 1.1); }
  }
  // Nobody at the stick for a while: the lantern nods off. It neither hooks nor costs the team a heart, and nobody
  // waits for it. Any button wakes it.
  naps(p) { return p.idle > (this.phase === 'reel' ? 5 : 7); }
  // Steering a lantern: shared by the way down, the way up and the prize screen.
  steer(p, dt, y0, y1) {
    const i = p.input, m = Math.hypot(i.x || 0, i.y || 0), k = m > 1 ? 1 / m : 1, sp = 195 * (1 + 0.06 * p.up.dash) * (p.dizzy > 0 ? 0.25 : 1);
    const ix = (i.x || 0) * k, iy = (i.y || 0) * k;
    if (i.ap && !(p.cd > 0) && !(p.dizzy > 0)) {
      const l = m > 0.3 ? 1 / m : 0; p.dx = l ? i.x * l : 0; p.dy = l ? i.y * l : this.phase === 'dive' ? 1 : -1;
      p.dash = 1; p.cd = 0.85 - 0.13 * p.up.dash; this.sfx('laser', 0.6);
    }
    if (p.dash > 0.15) { const v = 440 + 45 * p.up.dash; p.vx = p.dx * v; p.vy = p.dy * v; }
    else { const e = Math.min(1, dt * 11); p.vx += (ix * sp - p.vx) * e; p.vy += (iy * sp - p.vy) * e; }
    p.x = clamp(p.x + p.vx * dt, 48, 592); p.y = clamp(p.y + p.vy * dt, y0, y1);
  }
  sy(d) { return TOP + d - this.cam; }
  swim(dt) {
    for (const f of this.fish) {
      if (f.gone || f.fighting) continue;
      const v = f.dart ? f.sp * (0.25 + 1.5 * Math.max(0, Math.sin(this.t * f.dart + f.ph))) : f.sp;
      f.vx = f.dir * v * (f.wow > 0 ? 2.2 : 1); f.x += f.vx * dt;
      if (f.wow > 0) f.wow -= dt;
      const lim = 46 + f.w / 2;
      if (f.x < lim && f.dir < 0) f.dir = 1; else if (f.x > 640 - lim && f.dir > 0) f.dir = -1;
      f.d = f.d0 + Math.sin(this.t * f.rate + f.ph) * f.bob;
    }
    for (const h of this.haz) h.d = h.d0 + Math.sin(this.t * (h.jelly ? 1.5 : 0.8) + h.ph) * (h.jelly ? 26 : 5);
    const w = this.whale; if (w) { w.x += w.dir * (w.awake ? 60 : 14) * dt; }
  }
  touch(p, f, k, pad) { const a = (f.x - p.x) / (f.w * k + pad), b = (this.sy(f.d) - p.y) / (f.h * k + pad); return a * a + b * b < 1; }
  // pearls, spiky things and the whale: the same both ways
  meet(p, dt) {
    const pull = 20 + 14 * p.up.magnet;
    for (const q of this.pearls) {
      if (q.got) continue;
      const dx = q.x - p.x, dy = this.sy(q.d) - p.y, m = Math.hypot(dx, dy);
      if (m < pull + 16 && !(p.dizzy > 0)) { q.x -= dx * dt * 9; q.d -= dy * dt * 9; }
      if (m < 19) { q.got = true; p.beads = this.t - (p.beadT ?? -9) < 1.2 ? p.beads + 1 : 0; p.beadT = this.t; this.gain(p, 1); this.sfx('blip', TUNE[Math.min(9, p.beads)]); this.burst(p.x, p.y - 8, this.pal.yellow, 3, 60); }
    }
    for (const h of this.haz) {
      if (p.inv > 0 || p.dizzy > 0 || Math.hypot(h.x - p.x, this.sy(h.d) - p.y) > 23) continue;
      p.dizzy = 0.7; p.inv = 1.7; p.run = 0; p.dash = 0; h.zap = this.t; this.sfx('hit'); this.shake = 0.1;
      p.vx = Math.sign(p.x - h.x || 1) * 120;
      const c = p.catch[p.catch.length - 1];
      if (c && this.phase === 'reel' && !this.diff.assist && !FISH[c.id]?.big) { p.catch.pop(); this.fx.push({ kind: 'fish', id: c.id, x: p.x, y: p.y + 30, vy: -60, g: 420, t: 0, life: 1.2 }); }
    }
    const w = this.whale;
    if (w && !w.awake && Math.abs(w.x - p.x) < 100 && Math.abs(this.sy(w.d) - p.y) < 42) {
      w.awake = true; this.sfx('power'); this.say('YOU WOKE THE WHALE!', 1.2); this.note('whale', p);
      for (let k = 0; k < 12; k++) this.pearls.push({ x: w.x + w.dir * 40 + Math.cos(k * 0.52) * (50 + (k % 3) * 18), d: w.d + (this.phase === 'dive' ? 130 : -130) + Math.sin(k * 0.52) * 46 });
    }
  }
  // the first of its kind ever caught in this game goes into the fish log
  note(id, p) {
    if (this.log.has(id)) return;
    this.log.add(id); this.fresh.push(id);
    if (id !== 'whale' && this.news.length < 3) this.news.push({ id, t: 0 });
    this.gain(p, 3); this.sfx('coin');
  }
  hang(p, f, v = f.v) { p.catch.push({ id: f.id, v, gold: f.gold }); p.sq = 0.15; p.popT = this.t; this.note(f.id, p); }

  dive(dt) {
    const v = this.pace * clamp(0.45 + this.pt * 0.7, 0, 1);
    this.cam += v * dt; this.vcam = v;
    this.musicRate = 1 + 0.1 * clamp(this.cam / 3000, 0, 1);
    this.swim(dt);
    for (const p of this.turnOf) {
      this.steer(p, dt, TOP + 34, 300);
      if (this.naps(p)) continue;
      this.meet(p, dt);
      const shy = (this.diff.assist ? 16 : 0) + 11 * p.up.bright;
      for (const f of this.fish) {
        const y = this.sy(f.d);
        if (f.gone || y < TOP - 40 || y > 400) continue;
        if (shy && !f.big && !f.find && Math.hypot(f.x - p.x, y - p.y) < 46 + shy) f.x += Math.sign(f.x - p.x || 1) * (60 + 3 * shy) * dt;
        if (!this.touch(p, f, 0.36, 9)) {
          // so close! A fish that slips past right beside a lantern pays a little
          if (!f.find && !(p.inv > 0) && f.shave !== p) { if (this.touch(p, f, 0.42, 25)) f.shave = p; }
          else if (f.shave === p && y < p.y - f.h * 0.4 - 12) { f.shave = null; if (!(p.shaveT > 0)) this.shave(p, f, y); }
          continue;
        }
        if (f.find) { f.gone = true; this.hang(p, f); this.sfx('coin'); this.burst(f.x, y, this.pal.yellow, 10, 90); }
        else if (!(p.inv > 0)) this.bump(p, f);
        if (this.phase !== 'dive') return;
      }
    }
    const at = this.cam + 130;
    if (this.record && !this.deeper && at > this.record) { this.deeper = true; this.add(10); this.haul += 10; this.say('DEEPER THAN EVER! +10', 1.2); this.sfx('extra'); this.burst(320, this.sy(this.record), this.pal.yellow, 24, 200); }
    this.extra = 'DEPTH ' + Math.max(0, Math.round((this.cam + 130) / 10)) + 'm';
    if (this.cam + 130 >= this.line) this.turn();
  }
  shave(p, f, y) {
    p.shaveT = 0.45; p.brave = this.t - (p.braveT ?? -9) < 4 ? p.brave + 1 : 1; p.braveT = this.t;
    const v = Math.min(5, p.brave); this.gain(p, v); this.sfx('hop', TUNE[Math.min(9, p.brave)]);
    this.text((v > 1 ? 'CLOSE x' + p.brave : 'CLOSE!') + ' +' + v, p.x, p.y - 30, this.pal.yellow, 12);
    f.wow = 0.5;
  }
  // A fish on the way down hugs the lantern: it comes along early, but costs a heart.
  bump(p, f) {
    p.inv = 1.3; p.wob = 0.5; p.beads = 0; p.dash = 0; this.sfx('hit', 0.8); this.shake = 0.12;
    this.fx.push({ kind: 'heart', x: p.x, y: p.y - 20, vy: -70, g: 160, t: 0, life: 0.8 });
    if (this.versus) { p.dizzy = 0.5; if (p.hearts > 0) p.hearts--; f.dir = Math.sign(f.x - p.x) || 1; f.wow = 0.6; return; }
    if (f.big) { p.vx = Math.sign(p.x - f.x || 1) * 260; p.vy = -120; } else { f.gone = true; this.hang(p, f); }
    this.hearts--;
    if (this.hearts <= 0) this.turn();
  }
  turn() {
    this.deep = this.cam; this.deeper = false;
    if (this.cam + 130 > (this.record || 0)) this.record = this.cam + 130;
    this.shake = 0.15;
    this.go('reel');
    this.stop = 0.45; this.flash = 1; this.vcam = 0; this.sfx('power');
    this.say(this.level === 1 ? 'NOW GRAB THEM ALL!' : 'REEL UP!', 1.1);
    for (const p of this.players) { p.inv = 0; p.dizzy = 0; p.cd = 0; const h = this.versus ? p.hearts : 0; if (h) { this.gain(p, 3 * h); this.text('+' + 3 * h, p.x, p.y - 24, p.color, 14); } }
    if (this.hearts > 0) { const b = 3 * this.hearts; this.haul += b; this.add(b); this.text('+' + b, 60, 60, this.pal.yellow, 14); }
    this.lure();
  }
  reel(dt) {
    const v = Math.max(55, Math.min(this.pull, this.deep / (this.upTime * 0.72))); // (a short dive comes up slowly)
    // the line slows down while somebody is pulling at a big one
    this.slow += ((this.fight ? 0.4 : 1) - this.slow) * Math.min(1, dt * 5);
    const step = v * this.slow * clamp(this.pt * 1.6, 0, 1) * dt;
    this.cam -= step; this.vcam = -step / dt;
    this.musicRate = 1.25;
    this.swim(dt);
    for (const p of this.turnOf) {
      this.steer(p, dt, TOP + 78, 318); // (never at the very top: there must be time to see what comes)
      // right after the turn the lanterns sink to the bottom of the picture: the fish now come from above
      if (this.pt < 0.9 && Math.abs(p.input.y || 0) < 0.3) p.y += (245 + (p.lane % 2) * 20 - p.y) * dt * 3;
      if (this.naps(p)) continue;
      this.meet(p, dt);
      if (p.input.bp && !(p.ncd > 0) && !(p.dizzy > 0)) { p.net = 0.3; p.ncd = 1.3; p.netN = 0; this.sfx('jump'); }
      if (p.dizzy > 0) continue;
      const near = 58 + 30 * p.up.magnet, tug = 34 + 55 * p.up.magnet, reach = this.reach(p) * (1 - p.net / 0.3);
      for (const f of this.fish) {
        if (f.gone || f.big) continue;
        const dy = this.sy(f.d) - p.y, dx = f.x - p.x, m = Math.hypot(dx, dy);
        if (m > 170) continue;
        if (m < near + f.w * 0.4 && m > 1) { f.x -= (dx / m) * tug * dt; f.d0 -= (dy / m) * tug * dt; }
        if (this.touch(p, f, 0.46, 13 + 3 * p.up.bright)) this.hook(p, f);
        else if (p.net > 0 && m < reach + f.w * 0.35) { this.hook(p, f); p.netN++; if (p.netN === 3) this.text('SCOOP!', p.x, p.y - 40, p.color, 13); }
      }
    }
    this.wrestle(dt, step);
    const c = this.players.reduce((a, p) => a + p.catch.length, 0);
    this.extra = 'FISH ' + c;
    if (this.cam <= -20) this.surface();
  }
  reach(p) { return 48 + 15 * p.up.net; }
  hook(p, f) {
    f.gone = true; p.run++; p.runT = 1.5;
    const y = this.sy(f.d);
    this.hang(p, f);
    this.sfx(f.find ? 'coin' : 'pick', TUNE[Math.min(9, p.run - 1)]);
    this.burst(f.x, y, f.gold ? this.pal.yellow : p.color, f.gold ? 14 : 6, 90);
    if (f.gold) {
      this.sfx('extra');
      if (this.rush && Math.abs(f.d - this.rushD) < 120) { this.rush = false; this.goldT = this.t; this.say('GOLD RUSH!', 1.2); }
      else if (!(this.t - this.goldT < 1.5)) { this.goldT = this.t; this.text('GOLDEN!', f.x, y - 14, this.pal.yellow, 13); }
    }
    if (p.run % 5 === 0) { const b = Math.min(15, p.run); this.gain(p, b); this.text(p.run + ' IN A ROW! +' + b, p.x, p.y - 34, this.pal.yellow, 12); }
    this.check();
  }
  // the moment the goal is reached
  check() {
    const G = this.goal;
    if (!G || G.met || this.have() < G.n) return;
    G.met = true; this.sfx('win'); this.say('GOAL!', 1); this.goalT = this.t;
    for (let k = 0; k < 3; k++) this.fx.push({ kind: 'burst', x: 250 + k * 70, y: 50, t: -k * 0.12, life: 0.6, seed: k });
  }
  // Big fish pull back. One lantern needs about a second of contact, two together half of that.
  wrestle(dt, step) {
    this.fight = null;
    for (const f of this.fish) {
      if (!f.big || f.gone) continue;
      const y = this.sy(f.d);
      if (y < TOP - 30 || y > 390) { f.fighting = false; continue; }
      const on = this.players.filter((p) => !(p.dizzy > 0) && !this.naps(p) && this.touch(p, f, 0.5, f.fighting && f.by[p.i] > 0 ? 28 : 16)); // (whoever has hold of it does not slip off at once)
      if (on.length) {
        if (!f.fighting) { f.fighting = true; f.a = this.r() * 6; this.sfx('warn'); }
        f.lost = 0; this.fight = f;
        f.f += (dt / (f.id === 'king' ? 1.5 : 1.15)) * (on.length > 1 ? 2.2 : 1) * (1 + 0.25 * Math.max(...on.map((p) => p.up.bright)));
        for (const p of on) f.by[p.i] += dt;
        if (Math.floor(f.f * 9) !== f.tock) { f.tock = Math.floor(f.f * 9); this.sfx('bounce', 0.8 + f.f); }
      } else if (f.fighting) { f.lost += dt; f.f = Math.max(0, f.f - dt * 0.15); this.fight = f; if (f.lost > 1.6) { f.fighting = false; f.d0 = f.d; this.fight = null; } }
      if (f.fighting) { // it stays in the picture and tugs to and fro
        f.d -= step; f.d += (clamp(y, 125, 290) - y) * dt * 2.5; f.d0 = f.d;
        const a = this.t * 2.3 + f.a; f.vx = Math.cos(a) * 62; f.x = clamp(f.x + f.vx * dt, 90, 550); f.dir = f.vx < 0 ? -1 : 1;
        if (f.f >= 1) this.land(f);
      }
    }
  }
  land(f) {
    f.gone = true; f.fighting = false; this.fight = null;
    const y = this.sy(f.d), on = [...this.players].sort((a, b) => f.by[b.i] - f.by[a.i]).filter((p, k) => !k || f.by[p.i] > 0.15);
    if (this.versus) for (const p of on) this.hang(p, f, Math.ceil(f.v / on.length)); // shared between all who held on
    else this.hang(on[0], f);
    if (on.length > 1 && !this.versus) { this.haul += 10; this.add(10); this.text('TEAMWORK! +10', f.x, y - 46, this.pal.yellow, 13); }
    this.stop = 0.12; this.shake = 0.18; this.sfx('power'); this.sfx('boom');
    this.fx.push({ kind: 'burst', x: f.x, y, t: 0, life: 0.6, seed: 3 });
    this.text(FISH[f.id].name.toUpperCase() + '!', f.x, y - 26, this.pal.yellow, 18);
    this.check();
  }

  surface() {
    const G = this.goal;
    if (G && G.id !== 'coin') G.got = Math.max(this.have(), G.met ? G.n : 0); // (one may have slipped off since)
    this.go('leap'); this.leapFrom = this.cam; this.musicRate = 1.4; this.fight = null;
    for (const f of this.fish) f.fighting = false;
    this.sfx('jump');
  }
  // side by side, in the order they are in
  fan(e) { [...this.players].sort((a, b) => a.x - b.x).forEach((p, k) => { if (this.n > 1) p.x += (this.spread(k, 110, 530) - p.x) * Math.min(1, e); }); }
  // out of the water: the camera comes up to the bay
  leap(dt) {
    const f = clamp(this.pt / 0.7, 0, 1), e = f * f * (3 - 2 * f);
    this.cam = this.leapFrom + (BAY - this.leapFrom) * e;
    this.swim(dt);
    this.fan(dt * 2.5);
    for (const p of this.players) { p.y += (SEA_Y + 20 - p.y) * Math.min(1, dt * 7); p.vx *= 0.9; }
    if (f < 1) return;
    this.go('toss');
    this.items = [];
    const most = this.n === 1 ? 30 : Math.floor(40 / this.n);
    for (const p of this.players) {
      const list = p.catch.sort((a, b) => a.v - b.v);
      if (!list.length) list.push({ id: 'boot', v: 1 }); // nobody comes home with nothing
      while (list.length > most) { const c = list.shift(); this.gain(p, c.v); }
      const m = list.length, win = Math.min(4.2, 0.25 + 0.3 * m), iv = win / m;
      // each catch comes down round its own basket, so four players have room beside each other
      const rank = this.players.filter((q) => q.x < p.x || (q.x === p.x && q.i < p.i)).length, mid = this.spread(rank, 110, 530), w = this.n > 1 ? 60 + 190 / this.n : 600;
      const a = Math.max(50, mid - w), b = Math.min(590, mid + w);
      let lx = clamp(p.x, a, b); p.home = mid;
      list.forEach((c, j) => {
        lx += this.r.range(0.25, 1) * this.r.sign() * Math.min(170, 50 + iv * 220);
        if (lx < a) lx = Math.min(b, 2 * a - lx); if (lx > b) lx = Math.max(a, 2 * b - lx);
        const F = FISH[c.id] || FINDS[c.id], T = this.r.range(1.75, 2);
        this.items.push({ ...c, p, w: F.w, big: !!F.big, at: 0.3 + j * iv + (F.big ? 0.35 : 0), T, lx, sx: clamp(lx + this.r.range(-90, 90), 40, 600), rot: this.r() * 6, vr: this.r.range(3, 6) * this.r.sign() * (F.big ? 0.4 : 1), st: 0 });
      });
      p.catch = []; p.vx = 0; p.hop = 0; p.vh = 0; p.run = 0; p.rise = 1; p.pile = []; p.on = -1; p.tgt = null;
      this.fx.push({ kind: 'splash', x: p.x, y: SEA_Y + 14, t: 0, life: 0.5, s: 2 });
    }
    this.quiet = 0;
    this.sfx('splash');
    if (this.level === 1) this.say('CATCH!', 0.9);
  }
  // Everything flies out of the water. In a basket it pays its coins a second time.
  toss(dt) {
    for (const p of this.players) {
      if (p.rise > 0) p.rise = Math.max(0, p.rise - dt * 3);
      p.vx += (clamp(p.input.x || 0, -1, 1) * 290 - p.vx) * Math.min(1, dt * 12);
      p.x = clamp(p.x + p.vx * dt, 34, 606);
      if (p.input.ap) p.tapT = this.t;
      if (p.input.ap && p.hop <= 0) { p.vh = 250; p.hop = 0.01; this.sfx('hop'); }
      if (p.hop > 0) { p.vh -= 820 * dt; p.hop += p.vh * dt; if (p.hop <= 0) { p.hop = 0; p.sq = 0.1; } }
      p.y = TUB - 34 - p.hop + p.rise * 70;
    }
    let live = 0;
    for (const q of this.items) {
      if (q.st === 2) continue;
      live++;
      if (q.st === 0) {
        if (this.pt < q.at) continue;
        q.st = 1; q.x = q.sx; q.y = SEA_Y + 8; q.vx = (q.lx - q.sx) / q.T; q.vy = (RIM - q.y - 220 * q.T * q.T) / q.T;
        this.gain(q.p, q.v); this.sfx('hop'); this.fx.push({ kind: 'splash', x: q.x, y: SEA_Y + 10, t: 0, life: 0.4, s: q.big ? 2 : 1 });
        this.check();
      }
      const y0 = q.y;
      q.vy += 440 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      if (q.vy < 0) continue;
      let who = null, bd = 1e9;
      for (const p of this.players) { const rim = RIM - p.hop, d = Math.abs(q.x - p.x); if (y0 <= rim + 12 && q.y >= rim - 5 && d < 27 + q.w * 0.28 && d < bd) { bd = d; who = p; } }
      if (who) this.basket(who, q);
      else if (q.y > TUB + 2) { q.st = 2; this.fx.push({ kind: 'splash', x: q.x, y: TUB + 6, t: 0, life: 0.45, s: q.big ? 2 : 1 }); this.sfx('splash'); if (q.big) this.wave(q.x); }
    }
    this.extra = 'COINS ' + this.haul;
    if (live) this.quiet = 0; else if ((this.quiet += dt) > 0.4) this.count();
  }
  basket(p, q) {
    q.st = 2; p.run++; p.runT = 9; p.sq = q.big ? 0.3 : 0.16;
    const hop = p.hop > 4 ? 1 : 0, v = q.v + hop;
    this.gain(p, v);
    this.sfx('pick', TUNE[Math.min(9, p.run - 1)]);
    this.text('+' + v, p.x + this.r.range(-8, 8), RIM - 16 - p.hop, q.big || q.v > 20 ? this.pal.yellow : p.color, q.big ? 18 : 13);
    if (q.big || this.fx.filter((o) => o.kind === 'burst').length < 5) this.fx.push({ kind: 'burst', x: p.x, y: RIM - 10 - p.hop, t: 0, life: 0.6, seed: p.run });
    p.pile.push(q.id); if (p.pile.length > 4) p.pile.shift();
    if (p.run % 5 === 0) this.text(p.run + ' IN A ROW!', p.x, RIM - 44 - p.hop, this.pal.yellow, 13);
    if (q.big) { this.sfx('win'); this.shake = 0.15; this.wave(p.x, p); }
    this.check();
  }
  // a big one comes down: every other tub is bounced into the air
  wave(x, but) {
    for (const p of this.players) if (p !== but && p.hop <= 0) { p.vh = clamp(260 - Math.abs(p.x - x) * 0.35, 90, 230); p.hop = 0.01; }
    this.sfx('bounce', 0.7);
  }

  // the trip is over: did it make the goal?
  count() {
    this.go('tally'); this.musicRate = 1;
    const G = this.goal;
    this.extra = '';
    if (!G) { this.good = true; this.sfx('win'); }
    else if (G.met) { this.good = true; this.add(10 * this.level); this.sfx('win'); if (this.lives < this.most && this.have() >= G.n * 2) { this.lives++; this.back = true; this.sfx('extra'); } else this.back = false; }
    else { this.good = false; this.back = false; this.sfx('lose'); this.lost = this.lives <= 0; if (this.lives > 0) this.lives--; }
  }
  tally(dt) {
    this.fan(dt * 3);
    for (const p of this.players) { p.hop = this.good ? Math.abs(Math.sin(this.t * 6 + p.i * 0.9)) * 14 : 0; p.y = TUB - 34 - p.hop; p.vx = 0; }
    // (a fresh press only: hands that were still hopping a moment ago do not skip the result)
    const skip = this.pt > 1.4 && this.players.some((p) => !p.bot && p.input.ap && this.t - (p.tapT ?? -9) > 0.8);
    for (const p of this.players) if (p.input.ap) p.tapT = this.t;
    if (this.pt < (this.fresh.length ? 2.8 : 2.2) && !skip) return;
    if (this.lost) { this.end(false); return; }
    if (this.versus && this.level >= this.lastLevel) { this.end(true); return; }
    this.go('pick'); this.musicRate = 0.95;
    this.next = this.makeGoal(this.level + 1);
    const pool = Object.keys(CARDS).filter((id) => !(this.versus && (id === 'line' || id === 'star')) && this.room(id));
    for (const id in CARDS) if (pool.length < 3 && !pool.includes(id)) pool.push(id); // (after some twenty trips nearly all are taken)
    this.cards = []; while (this.cards.length < 3) { const id = this.r.pick(pool); if (!this.cards.includes(id)) this.cards.push(id); }
    for (const p of this.players) { p.hop = 0; p.on = -1; p.f = 0; p.done = false; p.x0 = p.x; p.y0 = p.y; p.cd = 0; }
    this.shut = 0;
  }
  // Everybody steers onto one of three prizes at the same time.
  pick(dt) {
    let left = 0;
    for (const p of this.players) {
      if (this.pt < 0.4) { const e = Math.min(1, dt * 9); p.x += (this.spread(p.i, 205, 435) - p.x) * e; p.y += (222 - p.y) * e; p.vx = p.vy = 0; continue; }
      if (p.done) { const [ox, oy] = SEAT[p.i]; p.x += (CX[p.on] + ox - p.x) * dt * 8; p.y += (CY + oy - p.y) * dt * 8; p.vx = p.vy = 0; continue; }
      this.steer(p, dt, TOP + 30, 250);
      let on = -1;
      for (let k = 0; k < 3; k++) if (Math.hypot(CX[k] - p.x, (CY - p.y) * 0.9) < 50) on = k;
      if (on !== p.on) { p.on = on; p.f = 0; if (on >= 0) this.sfx('blip', 1 + on * 0.2); }
      if (on >= 0 && (p.f += dt / 0.55) >= 1) this.take(p, on);
      if (!p.done && !this.naps(p)) left++;
    }
    if (this.pt > (left ? PICK : 0.5) && this.players.some((p) => !p.done)) { for (const p of this.players) if (!p.done) this.take(p, CX.reduce((b, x, k) => (Math.abs(x - p.x) < Math.abs(CX[b] - p.x) ? k : b), 0)); left = 0; }
    if (this.pt > 0.5 && !left && (this.shut += dt) > 0.55) this.newTrip(this.level + 1);
  }
  // Is there more of a prize to have, for anybody or for one player? Several may take the last of a team prize together.
  room(id, p) {
    const max = CARDS[id][1];
    if (TEAM.includes(id) && !this.versus) return this.team(id) < max + (p ? this.n - 1 : 0);
    return p ? p.up[id] < max : this.players.some((q) => q.up[id] < max);
  }
  take(p, k) {
    const id = this.cards[k];
    p.done = true; p.on = k; p.sq = 0.15;
    if (this.room(id, p)) p.up[id]++; else { this.add(10, p); this.text('+10', CX[k], CY - 44, this.pal.yellow, 14); }
    this.sfx('extra'); this.burst(CX[k], CY, p.color, 14, 110);
  }

  // ---------- drawing ----------
  draw(g) {
    const P = this.pal, C = colours(P), t = this.t, bay = this.phase === 'toss' || this.phase === 'tally' || this.phase === 'pick';
    if (bay) this.drawAbove(g, P, C, t); else this.drawUnder(g, P, C, t);
    for (const q of this.fx) {
      const k = q.t / q.life;
      if (k < 0) continue;
      if (q.kind === 'splash') drawSplash(g, P, q.x, q.y, k, q.s);
      else if (q.kind === 'burst') drawBurst(g, P, q.x, q.y, k, q.seed);
      else if (q.kind === 'fish') drawFish(g, P, q.id, q.x, q.y, t, { rot: q.t * 7, s: 0.8 });
      else if (q.kind === 'heart') { g.alpha(1 - k * k); drawIcon(g, P, 'hearts', q.x + Math.sin(q.t * 9) * 3, q.y, 1.1); g.alpha(1); }
      else { g.alpha(Math.min(1, (1 - k) * 2.5)); bold(g, C, q.s, q.x, q.y, q.size, C.dark ? mix(q.color, C.white, 0.35) : mix(q.color, C.white, 0.6)); g.alpha(1); }
    }
    if (this.phase !== 'tally' && this.phase !== 'pick') this.drawGoal(g, P, C, 320, 27);
    if (this.cry && this.phase !== 'tally') { const q = this.cry, z = 21 + 13 * Math.max(0, 1 - q.t * 6); g.alpha(Math.min(1, (q.life - q.t) * 4)); bold(g, C, q.s, 320, 72 - z / 2, z, C.map.ui.e, 2); g.alpha(1); }
    if (this.news.length && this.phase !== 'tally' && this.phase !== 'pick') { // beside the goal, out of the fish's way
      const q = this.news[0], F = FISH[q.id] || FINDS[q.id], pop = Math.min(1, q.t * 7), x = 492, y = 27;
      g.alpha(0.78); g.rect(x, y, 116, 26, C.black); g.alpha(1); g.frame(x, y, 116, 26, C.map.ui.e, 1);
      drawRays(g, P, x + 21, y + 13, t, 25 * pop); drawFish(g, P, q.id, x + 21, y + 13, t, { s: pop * Math.min(1, 34 / F.w, 24 / F.h) });
      g.text('NEW!', x + 44, y + 2, { size: 10, color: C.map.ui.e, bold: true }); g.text(F.name, x + 44, y + 13, { size: 10, color: C.white, bold: true });
    }
  }
  drawGoal(g, P, C, x, y) {
    const G = this.goal;
    if (!G) return;
    const have = this.have(), num = have + '/' + G.n, s = G.met && this.t - this.goalT < 0.5 ? 1 + Math.sin((this.t - this.goalT) * 6.28) * 0.15 : 1, w = 104 * s;
    g.alpha(0.78); g.rect(x - w / 2, y, w, 26, C.black); g.alpha(1);
    g.frame(x - w / 2, y, w, 26, G.met ? C.map.ui.e : mix(C.black, C.white, 0.35), G.met ? 2 : 1);
    drawIcon(g, P, G.id, x - w / 2 + 16, y + 13, G.id === 'coin' ? 0.8 : 0.58);
    g.text(num, x + 14, y + (num.length > 8 ? 5 : 4), { size: num.length > 8 ? 10 : 12, color: G.met ? C.map.ui.e : C.white, align: 'center', bold: true });
    g.rect(x - w / 2 + 32, y + 19, w - 38, 4, mix(C.black, C.white, 0.25)); g.rect(x - w / 2 + 32, y + 19, (w - 38) * clamp(have / G.n, 0, 1), 4, G.met ? C.map.ui.e : C.map.jelly.w);
  }
  drawUnder(g, P, C, t) {
    const top = TOP, wl = this.sy(0), down = this.phase === 'cast' || this.phase === 'dive', G = this.goal;
    drawSea(g, P, this.cam, t);
    // the way down is dim and close; at the turn the light comes on
    if (this.phase === 'dive') { g.alpha((C.dark ? 0.12 : 0.05) + 0.22 * clamp(this.cam / 3000, 0, 1)); g.rect(0, top, 640, 338, C.black); g.alpha(1); }
    if (this.flash > 0) { g.alpha(clamp(this.flash, 0, 1) * 0.55); g.rect(0, top, 640, 338, C.white); for (const p of this.players) g.circle(p.x, p.y, (1 - this.flash) * 260 + 20, C.white); g.alpha(1); }
    const w = this.whale; if (w && Math.abs(this.sy(w.d) - 190) < 260) drawWhale(g, P, w.x, this.sy(w.d), t, w.dir < 0, w.awake);
    if (wl > top - 30) drawBoat(g, P, 320, wl, t, this.players, { pull: down ? 0 : 1 });
    for (const q of this.pearls) if (!q.got) { const y = this.sy(q.d); if (y > top - 6 && y < 366) { const s = 5 + Math.sin(t * 5 + q.d) * 0.6; g.circle(q.x, y, s + 1.5, C.black); g.circle(q.x, y, s, C.map.ui.e); g.rect(q.x - 2.5, y - 2.5, 2, 2, C.white); } }
    if (this.phase === 'dive' && this.record && !this.deeper) { const y = this.sy(this.record); if (y > 90 && y < 370) { for (let x = 40; x < 600; x += 22) { g.rect(x - 1, y - 2, 14, 5, C.black); g.rect(x, y - 1, 12, 3, C.map.ui.e); } drawIcon(g, P, 'star', 56, y - 16, 0.7); } }
    for (const h of this.haz) { const y = this.sy(h.d); if (y > top - 30 && y < 390) (h.jelly ? drawJelly : drawUrchin)(g, P, h.x, y, t, h.ph); }
    for (const f of this.fish) {
      const y = this.sy(f.d), edge = f.gold ? 40 : f.h / 2 + 9;
      if (f.gone || y < top - edge || y > 360 + edge) continue;
      const wild = f.fighting, x = f.x + (wild ? Math.sin(t * 40) * 1.5 : 0);
      if (f.gold) { const q = Math.max(f.w, f.h) * 0.62; g.alpha(0.2 + 0.08 * Math.sin(t * 6)); g.circle(x, y, q, C.map.ui.y); g.alpha(0.8); g.ring(x, y, q + Math.sin(t * 6) * 2, C.map.ui.e, 2); g.alpha(1); }
      drawFish(g, P, f.id, x, y, wild ? t * 3 : t, { flip: f.dir < 0 && !f.find, rot: f.find ? Math.sin(t * 1.3 + f.ph) * 0.14 : 0, seed: f.seed, s: f.id === 'puff' && down ? 1 + 0.16 * Math.max(0, Math.sin(t * 2 + f.ph)) : 1 });
      if (f.gold) for (let k = 0; k < 3; k++) { const a = t * 3 + k * 2.1, sx = x + Math.cos(a) * f.w * 0.6, sy = y + Math.sin(a) * f.h * 0.7; g.rect(sx - 3, sy - 1, 6, 2, C.white); g.rect(sx - 1, sy - 3, 2, 6, C.white); }
      if (f.wow > 0 && f.w > 24) bold(g, C, '!', x, y - f.h / 2 - 18, 14, C.map.ui.e);
      // an arrow over the fish that the goal asks for
      if (G && G.id === f.id && !G.met) { const ay = y - f.h / 2 - 13 + Math.sin(t * 6) * 2; g.poly([x - 7, ay - 1, x + 7, ay - 1, x, ay + 8], C.black); g.poly([x - 4.5, ay, x + 4.5, ay, x, ay + 5.5], C.map.ui.e); }
      if (f.big && !down && f.f > 0.01) drawHold(g, P, x, y, f.w * 0.62 + 6, f.f, this.players.filter((p) => f.by[p.i] > 0).map((p) => p.color), t);
    }
    const most = this.n === 1 ? 9 : [0, 0, 7, 5, 4][this.n];
    for (const p of this.players) if (!p.out) {
      const [rx, ry] = rodTip(p.i, 320, wl), k = clamp((top - ry) / 300, 0, 1);
      drawLine(g, P, p, rx + (p.x * 0.6 + rx * 0.4 - rx) * k, Math.max(top, ry), p.x, p.y - 15, t);
    }
    for (const p of this.players) if (!this.naps(p)) drawHalo(g, P, p, p.x, p.y, t, (down ? 0.85 : 1.15) + 0.24 * p.up.bright + (p.sq > 0 ? p.sq * 2 : 0) + Math.max(0, this.flash) * 0.6);
    for (const p of this.players) drawCatch(g, P, p.catch, p.x, p.y, t, p.vx, most, p.popT ? clamp(1 - (t - p.popT) * 5, 0, 1) : 0); // (all of them behind every lantern)
    for (const p of this.players) if (!p.out) {
      const wob = p.wob > 0 ? Math.sin(t * 50) * 3 : 0, nap = this.naps(p);
      if (p.up.magnet && this.phase === 'reel' && !nap) { const R = 58 + 30 * p.up.magnet; for (let k = 0; k < 2; k++) { const f = (t * 0.9 + k / 2) % 1; g.alpha(0.5 * f); g.ring(p.x, p.y, R - (R - 22) * f, p.color, 2); } g.alpha(1); }
      if (nap) { drawNap(g, P, p, p.x, p.y, t); continue; }
      if (p.net > 0) drawNet(g, P, p, p.x, p.y, 1 - p.net / 0.3, this.reach(p));
      if (this.hidden(p) && !(p.dizzy > 0)) continue;
      drawLantern(g, P, p, p.x + wob, p.y, t, { vx: p.vx, vy: p.vy, dizzy: p.dizzy, dash: p.dash, glow: 0 });
      if (this.phase === 'reel' && !(p.ncd > 0)) { g.circle(p.x + 17, p.y - 12, 3.5, C.black); g.circle(p.x + 17, p.y - 12, 2.5, C.white); } // the net is ready
    }
    if (this.phase === 'dive') {
      if (this.versus) for (const p of this.players) { const x = 10 + p.i * 62; g.alpha(0.7); g.rect(x - 4, 26, 58, 18, C.black); g.alpha(1); g.rect(x - 4, 42, 58, 3, p.color); for (let k = 0; k < p.hearts; k++) drawIcon(g, P, 'hearts', x + 5 + k * (p.hearts > 3 ? 10 : 15), 34, 0.6); }
      else { const low = this.hearts === 1 && Math.sin(t * 9) > 0; for (let k = 0; k < this.hearts; k++) drawIcon(g, P, 'hearts', 18 + k * Math.min(21, 230 / this.hearts), 37, low ? 1.1 : 0.9); }
      // how far down the line goes
      const y0 = 62, h = 262, x = 626, L = this.line, d = clamp(this.cam + p0(this), 0, L);
      g.rect(x - 4, y0 - 2, 9, h + 4, C.black);
      for (let z = 0; z < 4; z++) { const a = z * ZH / L, b = Math.min(1, (z + 1) * ZH / L); if (a < 1) g.rect(x - 2, y0 + a * h, 5, (b - a) * h - 1, mix(waterAt(P, z * ZH + 450).water, colours(P, z).glow, 0.35)); }
      const my = y0 + (d / L) * h; g.poly([x - 14, my - 6, x - 14, my + 6, x - 4, my], C.black); g.poly([x - 12, my - 3.5, x - 12, my + 3.5, x - 6, my], C.map.ui.e);
    }
  }
  drawAbove(g, P, C, t) {
    drawBay(g, P, t);
    const pick = this.phase === 'pick';
    drawBoat(g, P, 320, SEA_Y, t, pick ? this.players : []);
    drawWaves(g, P, 300, t, 0);
    if (!pick) {
      const big = this.items.reduce((a, q) => a + (q.st === 1 ? 1 : 0), 0) > 14;
      for (const p of this.players) drawTub(g, P, p, p.x, TUB + p.rise * 70, t, { hop: p.hop, sq: p.sq, pile: p.pile, dir: Math.abs(p.vx) > 40 ? Math.sign(p.vx) : 0 });
      for (const q of this.items) if (q.st === 1) {
        if (q.gold) { g.alpha(0.3); g.circle(q.x, q.y, q.w * 0.7, C.map.ui.e); g.alpha(1); }
        if (this.versus) g.ring(q.x, q.y, q.w * 0.55 + 4, q.p.color, 2);
        drawFish(g, P, q.id, q.x, q.y, t, { rot: q.rot || 0.001, lite: big });
      }
    }
    drawWaves(g, P, 336, t, 1);
    if (this.phase === 'tally') this.drawTally(g, P, C, t);
    if (!pick) return;
    this.cards.forEach((id, k) => {
      const who = this.players.filter((p) => p.on === k), gone = this.shut > 0.2 ? clamp((this.shut - 0.2) / 0.3, 0, 1) : 0, f = Math.max(0, ...who.map((p) => (p.done ? 1 : p.f)));
      const wake = clamp(this.pt * 4 - k * 0.5, 0, 1);
      if (gone >= 1 || wake <= 0) return;
      drawBubbleCard(g, P, id, CX[k], CY + (1 - wake) * 60, t, { cols: who.map((p) => p.color), f, pop: gone });
      if (gone) return;
      const s = CARDS[id][0], w = s.length * 6.4 + 10;
      g.alpha(0.75); g.rect(CX[k] - w / 2, CY - 64, w, 15, C.black); g.alpha(1); g.text(s, CX[k], CY - 61, { size: 10, color: C.white, align: 'center', bold: true });
    });
    const left = clamp(1 - this.pt / PICK, 0, 1); g.rect(320 - 62, 186, 124, 5, C.black); g.rect(320 - 61, 187, 122 * left, 3, C.map.ui.e);
    for (const p of this.players) { const [rx, ry] = rodTip(p.i, 320, SEA_Y); drawLine(g, P, p, rx, ry, p.x, p.y - 15, t); }
    for (const p of this.players) drawLantern(g, P, p, p.x, p.y, t, { vx: p.vx, vy: p.vy, dash: p.dash, glow: 1 + 0.24 * p.up.bright });
    if (this.next) this.drawNext(g, P, C, this.next);
  }
  // what the next trip will ask for
  drawNext(g, P, C, G) {
    g.alpha(0.78); g.rect(526, 27, 106, 26, C.black); g.alpha(1);
    g.text('NEXT', 532, 35, { size: 11, color: C.white, bold: true });
    drawIcon(g, P, G.id, 580, 40, G.id === 'coin' ? 0.8 : 0.58); g.text(String(G.n), 612, 34, { size: 13, color: C.map.ui.e, align: 'center', bold: true });
  }
  drawTally(g, P, C, t) {
    const k = clamp(this.pt * 5, 0, 1), y = 50 - (1 - k) * 60, x = 320, G = this.goal, h = this.fresh.length ? 150 : 104;
    g.alpha(0.86); g.rect(x - 150, y, 300, h, C.black); g.alpha(1); g.frame(x - 150, y, 300, h, this.good ? C.map.ui.e : mix(C.black, C.white, 0.4), 2);
    if (this.versus) {
      g.text('TRIP ' + this.level + ' OF ' + this.lastLevel, x, y + 9, { size: 12, color: C.white, align: 'center', bold: true });
      const m = Math.max(1, ...this.players.map((p) => p.haul));
      this.players.forEach((p, i) => { const yy = y + 29 + i * 17, f = clamp(this.pt * 1.3 - 0.2, 0, 1); g.rect(x - 134, yy, 210 * f * p.haul / m + 2, 12, p.color); g.text('+' + Math.round(p.haul * f), x + 138, yy, { size: 12, color: mix(p.color, C.white, 0.3), align: 'right', bold: true }); });
      if (this.fresh.length) this.drawFresh(g, P, C, x, y + 118);
      return;
    }
    if (this.good) drawRays(g, P, x - 100, y + 52, t, 44);
    const s = this.good ? 1.25 + 0.1 * Math.sin(t * 7) : 1.1; drawIcon(g, P, G.id, x - 100, y + 52, G.id === 'coin' ? s * 1.3 : s);
    const f = clamp(this.pt * 1.6 - 0.2, 0, 1), have = Math.round(this.have() * f);
    g.text(this.good ? 'TRIP ' + this.level + ' DONE!' : this.lost ? 'GOOD NIGHT!' : this.have() > G.n * 0.6 ? 'SO CLOSE!' : 'NEXT TIME!', x + 40, y + 14, { size: 16, color: this.good ? C.map.ui.e : C.white, align: 'center', bold: true });
    g.text(have + ' / ' + G.n, x + 40, y + 38, { size: 18, color: C.white, align: 'center', bold: true });
    g.rect(x - 50, y + 64, 180, 8, mix(C.black, C.white, 0.25)); g.rect(x - 50, y + 64, 180 * clamp(have / G.n, 0, 1), 8, this.good ? C.map.ui.e : C.map.jelly.w);
    if (this.good) g.text('+' + 10 * this.level + (this.back ? '   LIFE BACK!' : ''), x + 40, y + 80, { size: 12, color: C.map.ui.e, align: 'center', bold: true });
    else g.text(this.lost ? 'NO LIVES LEFT' : '-1 LIFE', x + 40, y + 80, { size: 12, color: C.map.ui.k, align: 'center', bold: true });
    if (this.fresh.length) this.drawFresh(g, P, C, x, y + 118);
  }
  // new kinds caught on this trip, and how full the fish log is
  drawFresh(g, P, C, x, y) {
    const l = this.fresh.filter((id) => id !== 'whale'), n = Math.min(7, l.length);
    g.rect(x - 140, y - 16, 280, 1, mix(C.black, C.white, 0.3));
    g.text('NEW', x - 138, y - 9, { size: 10, color: C.map.ui.e, bold: true }); g.text(this.log.size + '/' + ALL, x - 138, y + 6, { size: 12, color: C.white, bold: true });
    for (let k = 0; k < n; k++) { const a = clamp(this.pt * 5 - 1 - k * 0.6, 0, 1); if (a > 0) drawIcon(g, P, l[l.length - n + k], x - 82 + k * 34, y + 6, 0.72 * (a < 1 ? a * 1.2 : 1)); }
  }
}
// outlined words
const bold = (g, C, s, x, y, size, color, o = 1) => { for (const [a, b] of [[-o, o], [o, o], [o, -o], [-o, -o]]) g.text(s, x + a, y + b, { size, color: C.black, align: 'center', bold: true }); g.text(s, x, y, { size, color, align: 'center', bold: true }); };
// how deep the lanterns are below the top of the picture, for the gauge
const p0 = (g) => g.players.reduce((a, p) => a + p.y - TOP, 0) / g.n;
const SEAT = [[-37, 30], [37, 30], [-13, 45], [13, 45]]; // where lanterns settle round a prize

// ---------- computer players ----------

const def = {
  id: 'lantern-bay',
  title: 'Lantern Bay',
  genre: 'Deep-sea fishing',
  blurb: 'Lower your lantern into the night bay and dodge the fish. When the line runs out, everything turns round: hook all the fish you can on the way up, then catch them again as they fly out of the water.',
  controls: 'Stick/arrows: steer.  A: dash under water, hop in the air toss.  B: swing your net on the way up.  Hold on to a big fish, best with a friend, until the ring is full.',
  versus: 'Three trips, everyone fishes for themselves. Pearls, close shaves, hearts you keep, fish you hook and fish you catch in your basket all pay coins, and a flying fish belongs to whoever catches it. Most coins wins.',
  versusShort: 'Bring home the biggest catch in three trips.',
  versusName: 'Big catch',
  turns: true,
  icon: ['...XX...', '..XXXX..', '.XX..XX.', '.X.oo.X.', '.X.oo.X.', '.XX..XX.', '..XXXX..', '....X...'],
  bot(g, p, m, s) {
    return (PLAY[g.phase] || (() => ({})))(g, p, m, s);
  },
  Game: LanternBay,
};
// Bots. Each seat has its own lane and height, so they spread out; a target under way is kept until it is
// gone or something clearly better turns up, which keeps them from dithering.
const go = (d, k = 24, dead = 5) => (Math.abs(d) < dead ? 0 : clamp(d / k, -1, 1));
const PLAY = {
  // Way down: weigh a dozen columns by what will cross them before the lantern gets there.
  dive(g, p, m, s) {
    const look = 0.5 + 0.85 * s, v = Math.max(60, g.vcam || 60), home = g.spread(p.lane, 130, 510), hy = 118 + (p.lane % 2) * 34 + 16 * Math.sin(g.t * 0.5 + p.i * 2);
    const things = [];
    for (const f of g.fish) if (!f.gone && !f.find) { const t = (g.sy(f.d) - p.y) / v; if (t > -0.25 && t < look && (f.seed * 37 + p.i * 13) % 100 < 45 + 60 * s) things.push([f.x + (f.vx || 0) * Math.max(0, t), f.w * 0.36 + 16 + 10 * s, t]); }
    for (const h of g.haz) { const t = (g.sy(h.d) - p.y) / v; if (t > -0.25 && t < look) things.push([h.x, 28 + 8 * s, t]); }
    const cost = (x) => {
      let c = Math.abs(x - p.x) * 0.07 + Math.abs(x - home) * (g.n > 1 ? 0.1 : 0.05);
      for (const [fx, r, t] of things) { const gap = Math.abs(fx - x) - r; if (gap < 0) c += 90 * (1 - 0.6 * Math.max(0, t) / look); const a = Math.min(p.x, x), b = Math.max(p.x, x); if (fx > a && fx < b && t < 0.3) c += 25; }
      for (const q of g.pearls) if (!q.got) { const t = (g.sy(q.d) - p.y) / v; if (t > 0 && t < 1.5 && Math.abs(q.x - x) < 20) c -= 11; }
      for (const q of g.players) if (q !== p && Math.abs((q.want ?? q.x) - x) < 56) c += 34;
      return c;
    };
    let best = m.x ?? p.x, bc = cost(best) - 9;
    for (let x = 64; x <= 576; x += 32) { const c = cost(x); if (c < bc) { bc = c; best = x; } }
    m.x = best; p.want = best;
    const dx = best - p.x + Bot.miss(m, 14), near = things.some(([fx, r, t]) => t < 0.35 && Math.abs(fx - p.x) < r - 4);
    return { x: go(dx, 26, 7), y: go(hy - p.y, 40, 8), a: near && Math.abs(dx) > 40 && m.rnd() < 0.5 * s };
  },
  // Way up: the most coins for the least way, leaving what others are after.
  reel(g, p, m, s) {
    const v = Math.max(0, -(g.vcam || 0)), sp = 185, lane = g.spread(p.lane, 130, 510);
    const plan = (f) => { let t = Math.hypot(f.x - p.x, g.sy(f.d) - p.y) / sp, x, y; for (let k = 0; k < 2; k++) { x = f.x + (f.vx || 0) * t; y = g.sy(f.d) + (f.fighting ? 0 : v * t); t = Math.hypot(x - p.x, y - p.y) / sp; } return [x, y, t]; };
    const worth = (f) => {
      if (f.gone) return null;
      const y0 = g.sy(f.d);
      if (y0 < TOP - (f.big ? 10 : 30) || y0 > 335) return null;
      const [x, y, t] = plan(f);
      if (y > 326 || y < TOP + 70 && !f.big) return null;
      let w = (1.6 + (f.v || 2) ** 0.6) / (t + 0.35) * (1 - Math.min(0.45, Math.abs(x - lane) / 900));
      if (g.goal && g.goal.id === f.id && !g.goal.met) w *= 1.8;
      const help = f.fighting && g.players.filter((q) => q !== p && f.by[q.i] > 0).length;
      if (help) w *= help > 1 && !(f.by[p.i] > 0) ? 0.25 : 1.6;
      if (f.big && g.players.filter((q) => q !== p && q.tgt === f).length > 1) w *= 0.2;
      for (const q of g.players) if (q !== p && !f.big) { if (q.tgt === f && !(q.x === p.x)) w *= 0.25; else if (!q.bot && Math.hypot(q.x - f.x, q.y - y0) < 80) w *= 0.4; else if (Math.hypot(q.x - x, q.y - y) < 45) w *= 0.5; }
      for (const h of g.haz) if (Math.hypot(h.x - x, g.sy(h.d) + v * t - y) < 40) w *= 0.3;
      return [w, x, y, t];
    };
    let cur = p.tgt && worth(p.tgt), best = p.tgt, bw = cur ? cur[0] * 1.7 : 0;
    if (!cur) { best = null; m.off = Bot.miss(m, 26); }
    for (const f of g.fish) { if (f === p.tgt) continue; const w = worth(f); if (w && w[0] > bw) { bw = w[0]; best = f; cur = w; } }
    p.tgt = best;
    const out = { x: go(lane - p.x, 60, 30), y: go(215 + (p.lane % 2) * 40 - p.y, 50, 20) };
    if (best) {
      let [, x, y, t] = cur;
      if (best.big) { const k = g.players.filter((q) => q !== p && best.by[q.i] > 0 && q.i < p.i).length ? 1 : -1; x += k * 26; y += 14; } else x += m.off || 0;
      out.x = go(x - p.x, 20, 4); out.y = go(y - p.y, 20, 4);
      out.a = !best.big && t > 0.45 && t < 1.1 && m.rnd() < 0.16 * s;
    }
    // round spiky things
    for (const h of g.haz) { const dx = p.x - h.x, dy = p.y - g.sy(h.d) - v * 0.2, d = Math.hypot(dx, dy); if (d < 36 + 26 * s && !(p.inv > 0)) { out.x = clamp(out.x * 0.4 + (Math.abs(dx) < 6 ? (p.x < 320 ? 1 : -1) : Math.sign(dx)) * 0.9, -1, 1); out.a = false; } }
    if (!(p.ncd > 0)) { const r = g.reach(p); let n = 0; for (const f of g.fish) if (!f.gone && !f.big && Math.hypot(f.x - p.x, g.sy(f.d) - p.y) < r + f.w * 0.2) n++; out.b = n > 1 ? m.rnd() < 0.3 + 0.7 * s : n === 1 && m.rnd() < 0.06; }
    return out;
  },
  // Air toss: stand under the next thing nobody nearer is after.
  toss(g, p, m, s) {
    const eta = (q) => { const c = q.y - (RIM - p.hop), d = q.vy * q.vy - 880 * c; return d < 0 ? 0 : (-q.vy + Math.sqrt(d)) / 440; };
    let best = null, bw = 0;
    for (const q of g.items) {
      if (q.st !== 1) continue;
      const t = eta(q), lx = q.x + q.vx * t, dx = Math.abs(lx - p.x);
      if (t < 0.03 || dx > 285 * t + 26) continue;
      let w = (2 + q.v ** 0.5) / (t + 0.4) - dx * 0.004 ;
      for (const o of g.players) if (o !== p) { if (o.tgt === q && o.bot) w *= 0.15; else if (Math.abs(lx - o.x) + 24 < dx) w *= 0.4; else if (Math.abs((o.tgt && o.lx != null ? o.lx : o.x) - lx) < 58) w *= 0.25; }
      w *= (1 - Math.min(0.5, Math.abs(lx - p.home) / 500)) * (q === p.tgt ? 2 : 1); // (no dithering between two)
      if (w > bw) { bw = w; best = q; m.t = t; m.lx = p.lx = lx; }
    }
    if (best !== p.tgt) m.off = Bot.miss(m, 44);
    p.tgt = best;
    if (!best) return { x: go(p.home - p.x, 50, 26) };
    return { x: go(m.lx + (m.off || 0) - p.x, 34, 12), a: m.t > 0.16 && m.t < 0.3 && Math.abs(m.lx - p.x) < 24 && m.rnd() < 0.25 * s };
  },
  pick(g, p, m) {
    if (m.trip !== g.level) { m.trip = g.level; m.card = Math.floor(m.rnd() * 3); if (p.up[g.cards[m.card]] >= CARDS[g.cards[m.card]][1]) m.card = (m.card + 1) % 3; m.wait = 0.5 + m.rnd() * 1.1; }
    if (g.pt < m.wait || p.done) return {};
    const [ox, oy] = SEAT[p.i], dx = CX[m.card] + ox * 0.8 - p.x, dy = CY + oy * 0.8 - p.y;
    return { x: go(dx, 26, 4), y: Math.abs(dx) > 90 ? 0 : go(dy, 26, 4) };
  },
};
LanternBay.bot = def.bot; // (the how-to clips drive players with it)

// ---------- the art ----------
// Every function takes (g, P, ...): the Gfx and the theme palette. Nothing here is random or remembered but colours and packed sprites.

// ---------- sprites: rows of the first frame, then the rows that differ in the second ----------
const SPR = {
  sprat: [['f.....a....', 'ff.ahhhhaa.', 'fffaaaaaada', 'ff.ccccccc.', 'f.....c....'], { 0: '......a....', 1: 'f..ahhhhaa.', 3: 'f..ccccccc.', 4: '......c....' }],
  stripy: [['......fffff....', '......fffff....', 'ff...ssaaasaa..', 'ff..assaaasaaa.', 'fffaassaaasawwa', 'fffaassaaasawda', 'fffaassffasaaaa', 'ff..assaaasaaa.', 'ff...ssbbbsbb..', '.......fff.....', '.......fff.....'], { 2: '.....ssaaasaa..', 3: '.ff.assaaasaaa.', 4: '.ffaassaaasawwa', 5: '.ffaassaaasawda', 6: '.ffaassaaasaaaa', 7: '.ff.assffasaaa.', 8: '.....ssbbbsbb..' }],
  puff: [['........fff......', '........aaa......', '......aaassaa....', '....aassaaaaaaa..', 'ff..aaaaaaawwwa..', 'ff.aaaaasaawddaa.', 'fffaasaaaaawddaa.', 'fffaasccccccccaa.', 'ff.aaccfffcckkckd', 'ff..cccfffccccckk', '....ccccccccccc..', '......ccccccc....', '........ccc......'], { 4: '....aaaaaaawwwa..', 7: 'fffaascfffccccaa.', 9: '....ccccccccccckk' }],
  kite: [['..ffff..........', '...fffff........', '.....fffff......', '.....fffff......', '......saaass....', '.....ssaaassa...', 'ff...ssaaawwa...', 'ff..assaaawdaa..', 'ffffassaaassaaoo', 'ff..assaaassaa..', 'ff...ssaaassa...', '.....ssaaassa...', '......saaass....', '.....fffff......', '.....fffff......', '...fffff........', '..ffff..........'], { 0: '...ffff.........', 1: '....fffff.......', 6: '.....ssaaawwa...', 10: '.....ssaaassa...', 15: '....fffff.......', 16: '...ffff.........' }],
  curl: [['....f.f.....', '....f.f.....', '...aaaaaa...', '...aawwaa.a.', '...aawdaaaa.', '...aaaaaa.a.', '....aaaa....', '.ffaaaacc...', '.ffaaaabb...', '.ffaaaacc...', '...aaaabb...', '...aaaacc...', '....aaaa....', '.....aaa....', '.....aa.....', '....aa..a...', '....aa..a...', '....aaaaa...', '............'], { 7: '...aaaacc...' }],
  ribbon: [['.........................', '.........fffffff.........', '.........asaasaafffaaaaa.', '......fffaaaaaaasaaaawwaa', '...fffasaccccccaaaaaawdaa', 'aaaasaaaaa.....cccaaaaaaa', '...aaacccc........aaccccc', '...cccc..................', '.........................'], { 1: '.........................', 2: '...fffffff.........aaaaa.', 3: 'aaaasaasaafff..fffaaawwaa', 4: '...aaaaaaasaaffasaaaawdaa', 5: '...ccccccaaaasaaaaaaaaaaa', 6: '.........cccaaacccaaccccc', 7: '............cccc.........' }],
  grouper: [['.............fff...fff...............', '.............fff...fff...............', '..........fffffffffffff..............', '..........ffffffffaaaaf..............', '..........ffaaaaaaaaaaaaaaaa.........', '..........ahhhhhhhhhhhhaammmmmm......', 'ffff....ahhhhhaaaaaaaaaammaaaaaa.....', 'ffff...aaaaaaaaaaaaaaaaaaawwwwwaa....', 'ffff..aaaaaaaaasssaaaaaaaawwdddaaa...', 'fffffaaaaaaaaaasssaaaaaaaawwdwdaaaa..', 'fffffaaaasssaaaaaaaaaaaaaawwdddaaaa..', 'fffffaaaasssaaaaaaassaaaaawwdddaaaa..', 'fffffaaaaaaaaaaaaacsscccccccaaaaaaa..', 'fffffaaaaaaaaaacccccccccccmmmmmmmma..', 'fffffaaaaaaassffffffccccmmmmmmmmmmkkk', 'ffff..aaaaaaccffffffccccmmmmdddkkkkkk', 'ffff...aaaaaccffffffcccmmmmmccddddd..', '........aaaaccffffffcccmmmddcckkkkkk.', '..........aacccccccccccmmmcccckkkkkk.', '............acccccccccccddcc.........', '............ffffffcccc....fffff......', '............ffffff........fffff......', '............ffffff...................'], { 6: '........ahhhhhaaaaaaaaaammaaaaaa.....', 14: 'fffffaaaaaaassccccccccccmmmmmmmmmmkkk', 15: 'ffff..aaaaaacffffffcccccmmmmdddkkkkkk', 16: '.......aaaaacffffffccccmmmmmccddddd..', 17: '........aaaacffffffccccmmmddcckkkkkk.', 18: '..........aacffffffccccmmmcccckkkkkk.' }],
  sword: [['......fff...fff..............', '......fffffffff..............', '......fffffffff..............', 'ff....fffffffffff............', 'ff....fffffffffff............', 'ff....ffffaaaaaaf............', '.fff..aaaaaaaaaaaaaa.........', '.fffaaaabbaabbaaawwasssssssss', '.fffaaaabbaabbaaawdaaa.......', '.fff.cccccccccccccccc........', 'ff......cccccccccc...........', 'ff..........bbb..............', 'ff..........bbb..............', '.............................'], { 0: '.......fff...fff.............', 1: '.......fffffffff.............', 2: '.......fffffffff.............', 3: '.......ffffffffff............', 4: 'ff.....ffffffffff............', 5: 'ff.....fffaaaaaaf............', 11: 'ff.........bbb...............', 12: '...........bbb...............' }],
  moon: [['...fff...........', '...fff...........', '...fff...........', '...ffff..........', '...ffff..........', '...ffff..........', '...fffaaaaaaa....', '.....aaaaaaaaa...', '.fffaasssaaaaaa..', '.ffaaasssaawwwaa.', '.ffaaaaaaaawddaa.', '.ffaaaaaaaawddaa.', '.faaaaaffaaaaaakk', '.ffaassffaakkaakd', '.ffbbssffaaaaaakk', '.ffbbaaaaaaaaaaa.', '.fffbaaaassaaaa..', '.....bbbbbbbbb...', '...fffbbbbbbb....', '...ffff..........', '...ffff..........', '...ffff..........', '...fff...........', '...fff...........', '...fff...........'], { 0: '.....fff.........', 1: '.....fff.........', 2: '.....fff.........', 3: '....ffff.........', 4: '....ffff.........', 5: '....ffff.........', 6: '....ffaaaaaaa....', 12: '.faaaaaaaaaaaaakk', 15: '.ffbbaaffaaaaaaa.', 18: '....ffbbbbbbb....', 19: '....ffff.........', 20: '....ffff.........', 21: '....ffff.........', 22: '.....fff.........', 23: '.....fff.........', 24: '.....fff.........' }],
  manta: [['................aa.......aa................', 'aaaa............aa.......aa............aaaa', 'aaaa............aa.......aa............aaaa', 'aaaaaaaa.....aaaaaaaaaaaaaaaaa.....aaaaaaaa', 'aaaaaaaaaaaaaawwwwaaaaaaawwwwaaaaaaaaaaaaaa', '...aaaaaaaaaaawddwaaaaaaawddwaaaaaaaaaaa...', '...aaaaaaaaaaawddwaaaaaaawddwaaaaaaaaaaa...', '...aacccccaaaawddwaaaaaaawddwaaaacccccaa...', '...aacccccaaaaaaaaaaaaaaaaaaaaaaacccccaa...', '.......aaccckkkcccdcccccdccckkkcccaa.......', '.......aaccccccccccdddddccccccccccaa.......', '.......aaaaaacccccccccccccccccaaaaaa.......', '.............cccbbcccccccbbccc.............', '.............aaaacccccccccaaaa.............', '.............aaaaaaaaaaaaaaaaa.............', '..................aaaaaaa..................', '.....................a.....................', '.....................a.....................', '.....................a.....................', '.....................a.....................'], { 1: '................aa.......aa................', 2: '................aa.......aa................', 3: '.............aaaaaaaaaaaaaaaaa.............', 4: '.............awwwwaaaaaaawwwwa.............', 5: '.......aaaaaaawddwaaaaaaawddwaaaaaaa.......', 7: '...aaaaaaaaaaawddwaaaaaaawddwaaaaaaaaaaa...', 8: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 9: 'aaaaaaaaaccckkkcccdcccccdccckkkcccaaaaaaaaa', 10: 'aaaaaccccccccccccccdddddccccccccccccccaaaaa', 11: '...aacccccaaacccccccccccccccccaaacccccaa...', 12: '.......aaaaaacccbbcccccccbbcccaaaaaa.......', 18: '...........................................', 19: '...........................................' }],
  angler: [['.....................', '.............fffff...', '............f....yyy.', '......ffff..f....ywy.', '......ffff..f....yyy.', '......faaaaaaaa......', '......aaaaaawwww.....', 'ff...aaaaaaawwdda....', 'ff..aaaaaaaawwddaa...', 'ffffaaaaaaaaaaaaaa.dd', 'fffaaaaaaaaaadwdwdwdd', 'fffaaafffaaaadwdwdwdd', 'ffffaafffaaaadddddddd', 'ffffaafffaaaaddwdwddd', 'ff...bbbbbbbbddwdwdd.', 'ff....bbbbbbaaaaaaa..', '.......bbbbbbbb......', '.....................'], { 2: '............f........', 3: '......ffff..f....yyy.', 4: '......ffff..f....ywy.', 5: '......faaaaaaaa..yyy.', 7: '.....aaaaaaawwdda....', 13: 'ffffaaaaaaaaaddwdwddd', 15: '......bbbbbbaaaaaaa..' }],
  blob: [['.....................', '.........aaaaaa......', '.......ahhhhhaaaa....', '......aahhhhhaaaaa...', '.....aaaabbbaaaabbb..', '.....aaaawwwaaaawww..', '....aaaaawddaaaaddwa.', '....aaaaawddacccddwa.', 'fff.fffaaaaaacccaaaa.', 'fff.fffaaaaaacccaaaa.', 'ffffaaaaaaaaacccaaaa.', 'ffffaaaaaaadddddddaa.', 'ffffabbbbbdbbbbbbbda.', '....abbbbbbbbbbbbbba.', '.....................'], { 8: '....aaaaaaaaacccaaaa.', 10: 'fffffffaaaaaacccaaaa.' }],
  xray: [['........fff........', 'f......aaaaaaa.....', 'ff...aaaaaaaassa...', 'fff.aasasasassddd..', 'fffaaasasasassdwda.', 'ffssssssssssssddda.', 'fffaaasasasasssssa.', 'ff..aasasasaasdad..', 'f.....aaaaaaaaa....', '...................'], { 1: '.......aaaaaaa.....', 2: 'f....aaaaaaaassa...', 3: 'ff..aasasasassddd..', 7: 'f...aasasasaasdad..', 8: '......aaaaaaaaa....' }],
  king: [['.............................................', '................................o............', '............................o...o...o........', '............................o...o...o........', '............................ooooooooo........', '................fffff.fffff.oeookooeo........', 'fff.......fffff.fffff.fffff.ooooooooo........', 'fff.......fffff.fffffaaaaff...aaaaaa.........', 'fff.......fffffahhhhhhhhhhhhhammmmmmma.......', 'fffff.....fffhhhhhhhhaaaaaaaaaaaaaaaaaa......', 'fffff.....faaaaaaaaaaaaaaaaaaaawwwwwwaaa.....', 'fffff.....aaaaaaaaaaaaaaaaaaaaawwwdddaaaa....', 'fffff..aaaaaabbbbbbbbbaaaaaaaaawwwdwdaaaa....', 'fffffffaaaaaaaaaaaaaaaaaaaaaaaawwwdddaaaaa...', 'fffffffaaaggaaggaaggaaggaaaaaaawwwdddaaaaa...', 'fffffffaaaggaaggaaggaaggaaaaaaaaaaaaaaaaaa...', 'fffffffaaaaaaaaaaaaaaaaaaaaaaaakkkaaddddddd..', 'fffffffaaaaabbbbbacccfffffffcccccmmmmmmmmmm..', 'fffff..aaaaaaaaaaacccfffffffcccccmmmmmsmmmm..', 'fffff......aaacccccccfffffffccccmmmsmmsmm....', 'fffff........acccccccfffffffccccmmmsmmsmm....', 'fffff........ffccccccccccccccccccmmsmmm......', 'fff..........fffff...ccccfff.....mmmmmm......', 'fff..........fffff.....fffff.......mmm.......', 'fff..........fffff.....fffff.................'], { 6: '..........fffff.fffff.fffff.ooooooooo........', 9: 'fff.......fffhhhhhhhhaaaaaaaaaaaaaaaaaa......', 17: 'fffffffaaaaabbbbbacccccccccccccccmmmmmmmmmm..', 18: 'fffff..aaaaaaaaaaaccfffffffccccccmmmmmsmmmm..', 19: 'fffff......aaaccccccfffffffcccccmmmsmmsmm....', 20: 'fffff........accccccfffffffcccccmmmsmmsmm....', 21: 'fff..........ffcccccfffffffccccccmmsmmm......', 24: '.............................................' }],
  boot: [['..bbbbbb.....', '..bbbbbb.....', '..ahaaaa.....', '..ahaaww.....', '..ahaaaa.....', '..ahaaww.....', '..ahaaaa.....', '..ahaaaww....', '..aaaaaaaada.', '..aaaaaaaaaaa', '..aaaaaaaaaaa', '..ccccccccccc', '..cccc.cccccc']],
  teapot: [['........oo........', '........oo........', '......aaaaaa......', '.....aaaaaaaa.....', '.....bbbbbbbb..aaa', 'aaaaaawaaaaaaaaaa.', 'a...aawaaakaaaaaa.', 'a..aaawaakokaaaa..', 'a..aaawaaakaaaaa..', 'aaaaaaaaaaaaaaa...', '....aaaaaaaaaa....', '.....aaaaaaaa.....', '......bbbbbb......']],
  bottle: [['..................', '.aaaaaaaaaaa......', 'aahhhhhhhhaaaa....', 'aaawwwkwwwaaaaaaoo', 'aaawbbkbbwaaaaaaoo', 'aaawwwkwwwaaaa....', '.aaaaaaaaaaa......', '..................']],
  chest: [['..aooaaaaaaaaooa..', '.aaooaaaaaaaaooaa.', '.aaooaaaaaaaaooaa.', '.aaooaaaaaaaaooaa.', '.aaooaeaeaaeaooaa.', '.aaeeeeeekeeeeeaa.', '.eeeeeceeeeeceeee.', 'dddddddddddddddddd', 'aaaooaaaeeeaaooaaa', 'aaaooaaaedeaaooaaa', 'aaaoobbbeeeaaooaaa', 'aaaooaaaaabbbooaaa', 'aaaooaaaaaaaaooaaa', 'bbbbbbbbbbbbbbbbbb']],
  ring: [['......wwww......', '....aawwwwaa....', '..aaaawwwwaaaa..', '..aaaaawwaaaaa..', '.aaaaaawwaaaaaa.', '.aaaaa....aaaaa.', 'wwwaa......aawww', 'wwwww......wwwww', 'wwwww......wwwww', 'wwwaa......aawww', '.aaaaa....aaaaa.', '.aaaaaawwaaaaaa.', '..aaaaawwaaaaa..', '..aaaawwwwaaaa..', '....aawwwwaa....', '......wwww......']],
  whale: [['......................................................', '.........aaaa.........................................', 'aaaa.....aaaa.........................................', 'aaaa.....aaaa.........................................', 'aaaa.....aaaa...............hhhhhhhhhhhaaa............', 'aaaaaaaaaaa..............hhhhhhhaaaaaaaaaaaaa.........', '..aaaaaaaaa............aaaaaaaaaaaaaaaaaaaaaaaa.......', '..aaaaaaaaa......aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.....', '.....aaaaa.......aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa....', '.....aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa...', '.....aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaadaaaaadaaaa..', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaadddddaaaaa..', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaakkkaaaaaaa.', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaadaaaa..', '............aaaaaaaaaaaaaaaaaaaaacccccccccccccccdddd..', '............aaaaaaaaaaaabbbbbbbbacccccccccccccccccaa..', '.................aaaaaaabbbbbbbbccccccccccccccccccc...', '.................aaaaaaabbbbbbbbccccbccbccbccbccbc....', '.....................aaabbbbbbccccccbccbccbccbccb.....', '.......................abbbbbbccccccbccbccbccbc.......', '.........................bbbccccccccbccbccbcc.........', '............................ccccccccbccbcc............', '......................................................'], { 1: '......................................................', 2: '......................................................', 3: '.........aaaa.........................................', 5: 'aaaa.....aaaa............hhhhhhhaaaaaaaaaaaaa.........', 6: 'aaaa.....aaaa..........aaaaaaaaaaaaaaaaaaaaaaaa.......', 7: 'aaaaaaaaaaa......aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.....', 8: '..aaaaaaaaa......aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa....', 9: '..aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa...', 20: '.......................acbbbccccccccbccbccbccbc.......', 21: '.........................cccccccccccbccbccbcc.........' }],
  cap: [['........kk......', '.......kkkk.....', '.....kkkkkkee...', '....kkkeekkeek..', 'wwwwkkkeekkeekk.', 'wwwwkkkeekkeekk.', 'wwww.kkeekkeekk.', 'wwwwkkkeekkeekkk', '...wwwwwwwwwwwww', '...wwwwwwwwwwwww', '................']],
  urchin: [['.....a.....', '..aaaaaaa..', '.ahhaaaaaa.', '.adaaaaada.', '.hwddaddwa.', 'aawddaddwaa', '.awddaddwa.', '.aaaaaaaaa.', '.aaadddaaa.', '..aaaaaaa..', '.....a.....']],
  jelly: [['.................', '......aaaaa......', '....aaaaaaaaa....', '...ahhhaaaaaaa...', '..aahhhhaaaaaaa..', '.aaddhhaaaaaddaa.', '.aaawddaaaddwaaa.', 'aaaawwdaaadwwaaaa', 'aaaaaaaaaaaaaaaaa', 'aaaaaaadddaaaaaaa', '..a.a.a.a.a.a.a..'], { 0: '.......aaa.......', 1: '.....aaaaaaa.....', 5: '..addhhaaaaadda..', 6: '..aawddaaaddwaa..', 7: '.aaawwdaaadwwaaa.', 8: '.aaaaaaaaaaaaaaa.', 9: '.aaaaaadddaaaaaa.', 10: '...a.a.a.a.a.a...' }],
  lamp: [['....mmm....', '...m...m...', '...mmmmm...', '..aaaaaaa..', '.maaaaaaam.', '.alwwwwwla.', 'aalllllllaa', 'aalllllllaa', 'aalllllllaa', '.allllllla.', '.allllllla.', '.aaaaaaaaa.', '..aaaaaaa..', '...mmmmm...', '...........'], { 6: 'aadllllldaa', 7: 'aaldllldlaa', 8: 'aadllllldaa', 9: '.alldddlla.', 10: '.alldddlla.' }],
  hook: [['....w..', '....m..', '....m..', 'mm..m..', 'm...m..', '.mmm...']],
  starfish: [['.....aaa.....', '.....aaa.....', '.....aha.....', 'aaaaaahaaaaaa', 'aaaahhhhhaaaa', 'aaaaaahaaaaaa', '..aaaahaaaa..', '..aaaaaaaaa..', '.aaaa...aaaa.', '.aaaa...aaaa.', '.aa.......aa.', '.............']],
  man0: [['.....ww.....', '...aaaaaa...', '...aaaaaa...', '..bbbbbbbb..', '...ssssss...', '...ssdssd...', '...ssdssds..', '...ssssss...', '..awabbawaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaa.s', '..aaabbaaa..', '..aaabbaaa..'], { 4: '...ssssss.s.', 5: '...ssdssdaa.', 6: '...ssdssdaa.', 7: '...ssssssaa.', 8: '..awabbawaa.', 9: '.aaaabbaaa..', 10: '.aaaabbaaa..', 11: '.aaaabbaaa..', 12: '.aaaabbaaa..' }],
  man1: [['....aaaaa...', '....aaaaa...', '...aaaaaaa..', '.bbbbbbbbbb.', '.bbssssss...', '...ssdssd...', '...ssdssds..', '...ssssss...', '..awabbawaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaa.s', '..aaabbaaa..', '..aaabbaaa..'], { 4: '.bbssssss.s.', 5: '...ssdssdaa.', 6: '...ssdssdaa.', 7: '...ssssssaa.', 8: '..awabbawaa.', 9: '.aaaabbaaa..', 10: '.aaaabbaaa..', 11: '.aaaabbaaa..', 12: '.aaaabbaaa..' }],
  man2: [['............', '...awwaaa...', '...aaaaaa...', '...bbbbbbbbb', '...ssssss...', '...ssdssd...', '...ssdssds..', '...ssssss...', '..awabbawaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaa.s', '..aaabbaaa..', '..aaabbaaa..'], { 4: '...ssssss.s.', 5: '...ssdssdaa.', 6: '...ssdssdaa.', 7: '...ssssssaa.', 8: '..awabbawaa.', 9: '.aaaabbaaa..', 10: '.aaaabbaaa..', 11: '.aaaabbaaa..', 12: '.aaaabbaaa..' }],
  man3: [['....aaaa....', '....aaaa....', '....bbbb....', 'aaaaaaaaaaaa', '...ssssss...', '...ssdssd...', '...ssdssds..', '...wsssss...', '..awabbawaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaaaa', '.aaaabbaaa.s', '..aaabbaaa..', '..aaabbaaa..'], { 4: '...ssssss.s.', 5: '...ssdssdaa.', 6: '...ssdssdaa.', 7: '...wsssssaa.', 8: '..awabbawaa.', 9: '.aaaabbaaa..', 10: '.aaaabbaaa..', 11: '.aaaabbaaa..', 12: '.aaaabbaaa..' }],
  basket: [['llllllllllllllllllllllll', 'aaaaaaaaaaaaaaaaaaaaaaaa', '.nnnnnnnnnnnnnnnnnnnnnn.', '.nneeenneeenneeenneeenn.', '.nnnnnnnnnnnnnnnnnnnnnn.', '.nnnnnnnnnnnnnnnnnnnnnn.', '.nnnnneeenneeenneeennee.', '..nnnnnnnnnnnnnnnnnnnn..', '..bbbbbbbbbbbbbbbbbbbb..']],
  fan: [['......hhhhh......', '....aaaabaaaa....', '...aabaabaabaa...', '..aaabaabaabaaa..', '.aaaabaabaabaaaa.', '.abaabaabaabaaba.', 'aabaabaabaabaabaa', 'aabaabaabaabaabaa', 'aabaabaabaabaabaa', 'aabaabaabaabaabaa', '....aaaaaaaaa....', '......aaaaa......', '......aaaaa......', '......aaaaa......', '......aaaaa......']],
  tubes: [['.....hddh.....', '.....aaab.....', '.....aaab.....', '.....aaab.....', '.....aaab.hddh', '.....aaab.aaab', '.....aaab.aaab', 'hddh.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab', 'aaab.aaab.aaab']],
  brain: [['........aa........', '.....ahhhhhaa.....', '...aaaaaaaaaaaa...', '..aaaaaaaabbbaaa..', '.aaabbbbaaaaaaaaa.', '.aaaaaaaaaaaaaaaa.', 'aaaaaaaaaaabbbbaaa', 'aaabbbbbaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaa']],
  shroom: [['...hhhhhhhh....', '...hhhhhhww....', '.hhhwwhhhhhhh..', '.hhhhhhhhhhhh..', 'hhhhhhhhhhhhhh.', '.aaaaaaaaaaaa..', '......aa.......', '......aa.......', '......aa.......', '......aa..hhhhh', '......aa..hhhhh', '......aa....a..', '......aa....a..', '......aa....a..']],
  crystal: [['...............', '.....aaa.......', '.....aaa.......', '....aaaabb.....', '....ahaabb.....', '....ahaabb..aa.', '.aa.ahaabb..aa.', '.aa.ahaabb.aabb', 'aaaaahaabb.aabb', 'aaaaahaabb.aabb', 'aaaaaaaabb.aabb', 'aaaaaaaabb.aabb', 'aaaaaaaabb.aabb', 'aaaaaaaabb.aabb']],
  reef: [['........................................', '.....................aa.................', '.....................aa.................', '............aa.......aa.................', '............aa.......aa.................', '............aa.......aa..aa.............', '............aa..aaa..aa..aa.............', '............aa..aaa..aa..aa....aaaa.....', '............aaaaaaa..aa..aa..abbbbbba...', '............aaaaaaaaaaa..aa.aabbbbbbaa..', '................aaaaaaaaaaa.aaaaaaaaaa..', '........aaaaaaaaaaa...aaaa..aaaaaaaaaa..', '.....aaaaaaaaaaaaaa.........aaaaaaaaaa..', '....bbbbbbaaaaaaaaaa.........aaaaaaaa...', '...abbbbbbaaaaaaaaaaa.....aaaaaaaaa.....', '..aaaaaaaaaaaaaaaaaaaa.aaaaaaaaaaaaaa...', '.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']],
  wreck: [['..................aa..........................', '..................aa..........................', '..................aa..........................', '..................aa.............aa...........', '............aaaaaaaaaaaaaa.......aa...........', '..............aaaaaaaaaa......aaaaaaaa........', '..............aaaaaaaaaa......aaaaaaaa........', '..............aaaaaaaaaa......aaaaaaaa........', '..............aaaaaaaaaa......aaaaaaaa........', '..................aa.............aa...aaaaaa..', '..................aa.............aa...aaaaaa..', 'aaaaaaaaa.........aa.............aa...aaaaaa..', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..', '...aaaaaaaabbaabbaaaaaaaaaaaaaabbaaabbaaaaaa..', '...aaaaaaaabbaabbaaaa.....aaaaabbaaabbaaaaaa..', '.....aaaaaaaaaaaaaaaa.....aaaaaaaaaaaaaaaa....', '.....aaaaaaaaaaaaaaaa.....aaaaaaaaaaaaaaaa....', '.....aaaaaaaaaaaaaaaa.....aaaaaaaaaaaaaaaa....', '.....aaaaaaaaaaaaaaaaa..aaaaaaaaaaaaaaaaaa....', '........aaaaaaaaaaaaaa..aaaaaaaaaaaaaaa.......', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.......', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.......', '........aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.......']],
  iLine: [['....................', '.nnn........nnn.....', '.nnn........nnn.....', '.nnnwwwwwwwwnnn..oo.', '.nnnssssssssnnn..oo.', '.nnnwwwwwwwwnnn..oo.', '.nnnssssssssnnnssoo.', '.nnnwwwwwwwwnnnssoo.', '.nnnssssssssnnn.....', '.nnnwwwwwwwwnnn.....', '.nnnsswwwsssnnn.....', '.nnn..ooo...nnn.....', '.nnn..ooo...nnn.....', '......ooo...........', '...ooooooooo........', '...ooooooooo........', '....ooooooo.........', '.....ooooo..........', '......ooo...........', '.......o............']],
  iBump: [['....................', '....................', '...kkkkkk..kkkkkk...', '..kkkkkkkkkkkkkkkk..', '.kkkwwkkkkkkkkkkkkk.', '.kkwwwwkkkkkkkkkkkk.', '.kkkwwkkwwwwkkkkkkk.', '.kkkkkkkwccwkkkkkkk.', '.kkkkkkkwccwkkkkkkk.', '.kkkkwwwwccwwwwkkkk.', '..kkkwccccccccwkkk..', '...kkwccccccccwkk...', '....kwwwwccwwwwk....', '.....kkkwccwkkk.....', '......kkwccwkk......', '.......kwwwwk.......', '.......kkkkkk.......', '........kkkk........', '.........kk.........', '....................']],
  iNet: [['..........oooo......', '........oooooooo....', '.......ooowwswooo...', '......oowswwswwsoo..', '.....oosswsswsswsoo.', '.....oowwswwswwswoo.', '....ooswwswwswwswwoo', '....oowsswsswsswssoo', '....oowsswsswsswssoo', '.....oowwswwswwswoo.', '.....oowwswwswwswoo.', '......ooswsswsswoo..', '......nooowwswooo...', '.....nnnoooooooo....', '....nnn...oooo......', '...nnn..............', '..nnn...............', '.nnn................', 'nnn.................', 'nn..................']],
  iMagnet: [['........cccc........', '.....cccccccccc.....', '....hhhhcccccccc....', '...cccccccccccccc...', '..ccccccc..ccccccc..', '..cccccc....cccccc..', '..ccccc......ccccc..', '..ccccc......ccccc..', '..ccccc......ccccc..', '..ccccc......ccccc..', '..ccccc......ccccc..', '..ccccc...e..ccccc..', '..ccccc..e...ccccc..', '..wwwww...e..wwwww..', '..wwwww..e...wwwww..', '..wwwww......wwwww..', '..wwwww..e...wwwww..', '..........e.........', '....e..........e....', '...e.e........e.e...']],
  iDash: [['....................', '....................', 'ssss..cccc..oooo....', 'ssss..cccc..oooo....', '.ssss..cccc..oooo...', '.ssss..cccc..oooo...', '..ssss..cccc..oooo..', '..ssss..cccc..oooo..', '...ssss..cccc..oooo.', '...ssss..cccc..oooo.', '...ssss..cccc..oooo.', '...ssss..cccc..oooo.', '..ssss..cccc..oooo..', '..ssss..cccc..oooo..', '.ssss..cccc..oooo...', '.ssss..cccc..oooo...', 'ssss..cccc..oooo....', 'ssss..cccc..oooo....', '....................', '....................']],
  iBright: [['....................', '....................', '..e.....nnnn.....e..', '...e...nnnnnn...e...', '....e..nnnnnn..e....', '......oooooooo......', '......oeeeeeeo......', '......oewwwweo......', '......oewwwweo......', 'eeee..oewwwweo..eeee', 'eeee..oewwwweo..eeee', '......oeeeeeeo......', '......oeeeeeeo......', '......oooooooo......', '.......nnnnnn.......', '....e..nnnnnn..e....', '...e............e...', '..e..............e..', '.........ee.........', '.........ee.........']],
  iStar: [['....................', '.........ee.........', '.........ee.........', '.........we.........', '........ewee........', '........ewee........', '.......eeweee.......', '..eeeeeeeeeeeeeeee..', '.eeeeeeeeeeeeeeeeee.', '..eeeeddeeeeddeeee..', '...eeeddeeeeddeee...', '....eeddeeeeddee....', '.....keeeeeeeek.....', '.....eedeeeedee.....', '.....eeeddddeee.....', '.....eeeeeeeeee.....', '....eeeee..eeeee....', '....eeee....eeee....', '....ee........ee....', '....................']],
  gCoin: [['....eeee....', '..eeeeeeee..', '.eeeeeeeoee.', '.eeeeeeeeoe.', 'eeeeeeeeenee', 'eeewnnnnnnee', 'eeennnnnnnee', 'eeeeeeeeenee', '.eoeeeeeooe.', '.eeooeoooee.', '..eeeeeeee..', '....eeee....']],
  gBump: [['.kkk.kkk.', 'kwwkkkkkk', 'kkkkkkkkk', 'kkkkkkkkk', '.kkkkkkk.', '..kkkkk..', '...kkk...', '....k....']],
};
for (const k in SPR) { const [a, d] = SPR[k]; SPR[k] = [a, d ? a.map((r, i) => d[i] || r) : a]; }

const UPGRADES = { line: 'iLine', bump: 'iBump', net: 'iNet', magnet: 'iMagnet', dash: 'iDash', bright: 'iBright', star: 'iStar' };
const GOALS = { coin: 'gCoin', hearts: 'gBump' };

// ---------- colours ----------
const colCache = new WeakMap(), waterCache = new WeakMap();
function colours(P, zone = 0) {
  let m = colCache.get(P);
  if (!m) colCache.set(P, (m = []));
  return m[zone] || (m[zone] = makeColours(P, zone, m));
}
function makeColours(P, zone, m) {
  const dark = P.mode === 'dark';
  const white = dark ? mix(P.fg, '#ffffff', 0.75) : mix(P.bg, '#ffffff', 0.8), black = dark ? mix(P.bg, '#000000', 0.6) : mix(P.fg, '#000000', 0.3);
  const base = P.water || mix(P.bg, P.cyan, 0.14), land = P.land || mix(P.green, P.bg, 0.5);
  const water = (dark
    ? [mix(mix(base, mix(P.cyan, P.blue, 0.4), 0.33), black, 0.08), mix(mix(base, P.green, 0.13), mix(P.cyan, P.blue, 0.25), 0.17), mix(base, P.blue, 0.2), mix(mix(P.bg, '#000000', 0.45), P.purple, 0.12)]
    : [mix(base, white, 0.42), mix(mix(base, P.green, 0.2), white, 0.25), mix(mix(base, P.blue, 0.14), P.fg, 0.04), mix(mix(base, P.purple, 0.3), P.fg, 0.1)])[zone];
  const rockTint = [mix(P.orange, P.pink, 0.45), P.green, P.blue, P.purple][zone];
  const rock = mix(mix(water, rockTint, dark ? 0.2 : 0.22), black, dark ? 0.34 : 0.2), soft = (c, k = 0.42) => mix(c, water, k);
  const F = foe(P, ['purple', 'pink']);
  const c = {
    P, dark, white, black, water, foe: F,
    gold: mix(P.orange, P.yellow, 0.5), wood: mix(P.orange, black, dark ? 0.55 : 0.4), wood2: mix(P.orange, black, dark ? 0.72 : 0.6),
    rock, rockHi: mix(rock, rockTint, dark ? 0.24 : 0.2), far: mix(water, dark ? black : rock, dark ? 0.3 : 0.24), far2: mix(water, rockTint, dark ? 0.15 : 0.18), ray: dark ? mix(P.cyan, white, 0.5) : white,
    kelp: mix(mix(land, P.orange, 0.16), water, dark ? 0.42 : 0.3), kelp2: mix(mix(land, P.green, 0.1), water, 0.65),
    glow: [mix(P.cyan, white, 0.4), mix(P.green, white, 0.4), mix(P.cyan, white, 0.3), mix(P.cyan, P.pink, 0.35)][zone],
    // plants and stones on the walls, washed toward the water so the fish stand out
    decor: [
      { a: soft(P.pink), b: soft(mix(P.pink, black, 0.4)), h: soft(mix(P.pink, white, 0.4)), d: black, w: white },
      { a: soft(P.orange), b: soft(mix(P.orange, black, 0.4)), h: soft(mix(P.orange, white, 0.4)), d: black, w: white },
      { a: soft(P.cyan), b: soft(mix(P.cyan, black, 0.4)), h: soft(mix(P.cyan, white, 0.4)), d: black, w: white },
    ],
    // the night above the water (on light themes, an early morning)
    sky: [], hill: mix(P.bg, black, dark ? 0.35 : 0.42), hill2: mix(P.bg, dark ? P.blue : P.dim, dark ? 0.16 : 0.45), moon: mix(P.orange, white, 0.82), tower: mix(P.pink, P.orange, 0.5),
    wave: [mix(base, P.cyan, dark ? 0.2 : 0.12), mix(mix(base, P.cyan, dark ? 0.1 : 0.2), black, dark ? 0.12 : 0.05)], foam: mix(mix(base, P.cyan, 0.35), white, dark ? 0.35 : 0.8),
  };
  for (let k = 0; k < 10; k++) c.sky.push(dark ? mix(mix(P.bg, black, 0.35), mix(base, P.purple, 0.42), (k / 9) ** 1.6) : mix(mix(P.bg, P.cyan, 0.28), mix(P.bg, mix(P.orange, P.pink, 0.4), 0.42), k / 9));
  if (m[0]) c.map = m[0].map; else c.map = makeMaps(P, c, F);
  return c;
}
// Colours of every sprite. Fish keep to orange, cream, brown, silver, teal and soft pink: never a plain player colour, never the hazard colour.
function makeMaps(P, C, F) {
  const w = C.white, d = C.black, dk = (c, k) => mix(c, d, k), lt = (c, k) => mix(c, w, k), o = P.orange, cy = P.cyan, pk = mix(P.pink, P.orange, 0.35), peach = lt(mix(o, P.pink, 0.3), 0.5);
  const slate = mix(mix(P.purple, P.cyan, 0.45), mix(P.blue, P.orange, 0.5), 0.45); // a grey that belongs to every theme
  const base = { outline: d, w, d, k: lt(P.pink, 0.15), e: lt(C.gold, 0.45), o, m: w, y: lt(o, 0.65), n: dk(o, 0.45), s: lt(slate, 0.35), h: w };
  const q = (e) => ({ ...base, ...e }), silver = lt(slate, 0.72), teal = dk(cy, 0.3);
  return {
    sprat: q({ a: silver, c: w, f: lt(cy, 0.35), h: lt(cy, 0.5) }),
    stripy: q({ a: o, b: dk(o, 0.25), s: w, f: dk(o, 0.35) }),
    puff: q({ a: lt(o, 0.45), c: w, s: dk(o, 0.4), f: o }),
    kite: q({ a: w, s: dk(C.wood2, 0.4), f: lt(P.pink, 0.3) }),
    curl: q({ a: lt(pk, 0.42), b: dk(pk, 0.15), c: lt(pk, 0.85), f: dk(mix(P.pink, P.purple, 0.4), 0.1) }),
    ribbon: q({ a: teal, c: lt(cy, 0.6), f: o, s: w }),
    grouper: q({ a: dk(o, 0.42), h: dk(o, 0.18), c: lt(o, 0.55), f: dk(o, 0.6), s: dk(o, 0.65), k: lt(pk, 0.25) }),
    sword: q({ a: dk(mix(cy, slate, 0.5), 0.35), b: dk(mix(cy, slate, 0.5), 0.6), c: w, f: lt(o, 0.1), s: lt(slate, 0.5) }),
    moon: q({ a: lt(slate, 0.62), b: lt(slate, 0.35), s: lt(slate, 0.3), f: lt(slate, 0.2), k: pk }),
    manta: q({ a: dk(mix(slate, cy, 0.25), 0.5), b: lt(slate, 0.3), c: w, k: lt(P.pink, 0.35) }),
    angler: q({ a: dk(mix(P.pink, o, 0.6), 0.5), b: dk(mix(P.pink, o, 0.6), 0.65), f: lt(mix(P.pink, o, 0.6), 0.1) }),
    blob: q({ a: peach, b: dk(peach, 0.25), h: lt(peach, 0.55), c: pk, f: dk(peach, 0.15) }),
    xray: q({ a: mix(C.water, cy, 0.4), f: lt(cy, 0.2), s: w }),
    king: q({ a: dk(cy, 0.52), b: dk(cy, 0.68), h: dk(cy, 0.25), c: lt(cy, 0.55), f: lt(o, 0.12), g: lt(cy, 0.7), o: C.gold }),
    boot: q({ a: C.wood, b: dk(C.wood, 0.4), c: lt(o, 0.5), h: lt(C.wood, 0.25) }), teapot: q({ a: lt(cy, 0.55), b: dk(cy, 0.1) }), bottle: q({ a: mix(cy, P.green, 0.35), b: dk(o, 0.4), h: w }),
    ring: q({ a: mix(P.pink, o, 0.5) }), chest: q({ a: C.wood, b: dk(C.wood, 0.4), e: lt(C.gold, 0.25), o: lt(slate, 0.2), c: cy }),
    whale: { a: mix(C.water, slate, 0.45), h: mix(C.water, slate, 0.7), b: mix(mix(C.water, slate, 0.45), d, 0.25), c: mix(C.water, w, 0.4), d, k: mix(C.water, P.pink, 0.5), outline: mix(C.water, d, 0.55) },
    cap: { k: mix(P.pink, C.water, 0.25), e: mix(w, C.water, 0.2), w: mix(w, C.water, 0.1), outline: mix(C.water, d, 0.55) },
    urchin: q({ a: dk(F, 0.35), h: F }), jelly: q({ a: F, h: lt(F, 0.5) }), hook: q({ m: lt(P.dim, 0.6) }),
    ui: q({ c: mix(P.pink, P.red, 0.5), k: mix(P.pink, P.red, 0.35), s: lt(P.dim, 0.4), e: lt(C.gold, 0.2), n: C.wood }),
  };
}
// The water's colour at a depth, blended between zones in small steps and remembered.
function waterAt(P, depth) {
  let m = waterCache.get(P);
  if (!m) waterCache.set(P, (m = []));
  const k = clamp(Math.round((depth / ZH - 0.5) * 16), 0, 48);
  if (!m[k]) { const z = Math.min(2, k >> 4), f = k / 16 - z, a = colours(P, z), b = colours(P, z + 1), e = f * f * (3 - 2 * f); m[k] = { water: mix(a.water, b.water, e), rock: mix(a.rock, b.rock, e), rockHi: mix(a.rockHi, b.rockHi, e), far: mix(a.far, b.far, e), far2: mix(a.far2, b.far2, e) }; }
  return m[k];
}
const zoneOf = (depth) => clamp(Math.floor(depth / ZH), 0, 3);
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };

// ---------- sprite painter ----------
// Like g.pix (same rows, same colour map), but it lays big blocks first and details over them, which takes
// about a third of the rectangles and leaves no seams when a sprite is turned. sx, sy squash it.
const packs = new WeakMap();
function pack(rows) {
  let k = packs.get(rows);
  if (k) return k;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length)), at = (i, j) => { const c = rows[j] && rows[j][i]; return c && c !== '.' ? c : null; };
  const n = {}; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(i, j); if (c) n[c] = (n[c] || 0) + 1; }
  const order = Object.keys(n).sort((a, b) => n[b] - n[a]);
  // few rectangles that cover every cell that needs it and touch only cells that may be painted: always the one that covers most
  const W = w + 2, H = h + 2;
  const cover = (need, may) => {
    const left = new Uint8Array(W * H), sum = new Uint16Array((W + 1) * (H + 1)), all = [], out = [];
    let todo = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (need(i - 1, j - 1)) { left[j * W + i] = 1; todo++; }
    for (let a = 0; a < H; a++) {
      const free = new Uint8Array(W).fill(1);
      for (let b = a; b < H; b++) {
        let any = false;
        for (let i = 0; i < W; i++) { if (free[i] && !may(i - 1, b - 1)) free[i] = 0; any = any || free[i]; }
        if (!any) break;
        for (let i = 0; i < W; i++) if (free[i]) { const from = i; while (i < W && free[i]) i++; all.push([from, a, i, b + 1]); }
      }
    }
    while (todo > 0) {
      for (let j = 0; j < H; j++) for (let i = 0, r = 0; i < W; i++) { r += left[j * W + i]; sum[(j + 1) * (W + 1) + i + 1] = sum[j * (W + 1) + i + 1] + r; }
      let best = null, bv = 0;
      for (const q of all) { const v = sum[q[3] * (W + 1) + q[2]] - sum[q[1] * (W + 1) + q[2]] - sum[q[3] * (W + 1) + q[0]] + sum[q[1] * (W + 1) + q[0]]; if (v > bv) { bv = v; best = q; } }
      for (let j = best[1]; j < best[3]; j++) for (let i = best[0]; i < best[2]; i++) left[j * W + i] = 0;
      todo -= bv; out.push([best[0] - 1, best[1] - 1, best[2] - best[0], best[3] - best[1]]);
    }
    return out;
  };
  const near = (i, j) => !!(at(i, j) || at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)), rim = (i, j) => near(i, j) && !at(i, j);
  k = { w, h, edge: cover(rim, near), layers: order.map((ch, l) => [ch, cover((i, j) => at(i, j) === ch, (i, j) => { const c = at(i, j); return !!c && order.indexOf(c) >= l; }), l > 2 && ch !== 'w' && ch !== 'd']) };
  packs.set(rows, k);
  return k;
}
function stamp(g, rows, x, y, px, map, { flip = false, foot = false, sx = 1, sy = 1, lite = false, rough = false } = {}) {
  const k = pack(rows), c = g.ctx, pw = px * sx, ph = px * sy, ox = x - (k.w * pw) / 2, oy = foot ? y - k.h * ph : y - (k.h * ph) / 2;
  if (map.outline) { c.fillStyle = map.outline; for (const [i, j, w, h] of k.edge) c.fillRect(ox + (flip ? k.w - i - w : i) * pw, oy + j * ph, w * pw, h * ph); }
  let l = 0;
  for (const [ch, list, fine] of k.layers) { const col = map[ch]; if (!col || (lite && fine) || (rough && l++ > 1 && ch !== 'w')) continue; c.fillStyle = col; for (const [i, j, w, h] of list) c.fillRect(ox + (flip ? k.w - i - w : i) * pw, oy + j * ph, w * pw, h * ph); }
}

// A turned sprite costs dozens of slanted rectangles, and an air toss turns twenty and more of them: each is painted once
// onto its own little canvas, FINE dots a cell, and then copied (Bubble Patrol does the same for its critters).
// Colour maps are kept objects (see colours), so a sprite is painted once per theme.
let baked = new WeakMap();
const FINE = 4;
function turned(g, rows, px, map) {
  const k = pack(rows);
  let m = baked.get(map);
  if (!m) baked.set(map, (m = new Map()));
  let cv = m.get(rows);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = (k.w + 4) * FINE; cv.height = (k.h + 4) * FINE;
    stamp({ ctx: cv.getContext('2d') }, rows, cv.width / 2, cv.height / 2, FINE, map);
    cv.oncontextrestored = () => { baked = new WeakMap(); }; // (a phone may drop pictures while the app sleeps: paint them again)
    m.set(rows, cv);
  }
  const w = (k.w + 4) * px, h = (k.h + 4) * px;
  g.ctx.drawImage(cv, -w / 2, -h / 2, w, h);
}

// Packs one sprite per call, so that none is packed in the middle of a trip and no frame has to pack them all.
let warmAt = 0;
const warmList = Object.values(SPR).flat();
const warmStep = () => { if (warmAt < warmList.length) pack(warmList[warmAt++]); };

// ---------- fish, finds and hazards ----------
function drawFish(g, P, id, x, y, t, { flip = false, rot = 0, s = 1, seed = 0, lite = false, rough = false } = {}) {
  const f = FISH[id], C = colours(P), px = 2 * s, spr = SPR[id][Math.floor(t * (f && f.big ? 3 : 5) + seed) & 1], o = { flip, lite, rough };
  if (id === 'angler' && !rot) { g.alpha(0.16 + 0.05 * Math.sin(t * 4 + seed)); g.circle(x + (flip ? -16 : 16) * s, y - 11 * s, 17 * s, C.map.angler.y); g.alpha(1); }
  if (id === 'king' && !rot) { g.alpha(0.09 + 0.03 * Math.sin(t * 2)); g.circle(x, y, 52 * s, C.map.king.g); g.alpha(1); }
  if (rot) { g.save(); g.translate(x, y); g.rotate(rot); if (flip || typeof document === 'undefined') stamp(g, spr, 0, 0, px, C.map[id], o); else turned(g, spr, px, C.map[id]); g.restore(); } else stamp(g, spr, x, y, px, C.map[id], o);
}
function drawWhale(g, P, x, y, t, flip = false, awake = false) {
  const C = colours(P), d = flip ? -1 : 1, b = Math.sin(t * 1.1) * 3;
  stamp(g, SPR.whale[Math.floor(t * 0.8) & 1], x, y + b, 4, C.map.whale, { flip });
  stamp(g, SPR.cap[0], x + d * 48, y - 52 + b, 4, C.map.cap, { flip: !flip });
  if (!awake) for (let k = 0; k < 3; k++) { const u = (t * 0.35 + k / 3) % 1; g.alpha(Math.min(1, (1 - u) * 1.6) * 0.8); g.text('z', x + d * (112 + u * 16 + Math.sin(u * 6) * 4), y - 6 - u * 44, { size: 12 + u * 9, color: C.white, align: 'center', bold: true }); }
  g.alpha(1);
}
function drawUrchin(g, P, x, y, t, seed = 0) {
  const C = colours(P), M = C.map.urchin, tip = mixTip(C);
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5 + Math.sin(t * 1.2 + seed) * 0.12, r = (k & 1 ? 15 : 19) + Math.sin(t * 5 + k * 2 + seed) * 1.2, c = Math.cos(a), s = Math.sin(a);
    g.line(x + c * 7, y + s * 7, x + c * (r + 1), y + s * (r + 1), C.black, 4.5); g.line(x + c * 7, y + s * 7, x + c * r, y + s * r, C.foe, 2.5); g.rect(x + c * r - 1.5, y + s * r - 1.5, 3, 3, tip);
  }
  stamp(g, SPR.urchin[0], x, y, 2, M);
}
const mixTip = (C) => C.map.jelly.h;
function drawJelly(g, P, x, y, t, seed = 0) {
  const C = colours(P), M = C.map.jelly, f = Math.floor(t * 2.5 + seed) & 1, y0 = y - 4;
  for (let k = 0; k < 5; k++) { // tentacles in steps, the tips crackle
    const tx = x - 13 + k * 6.5, len = k & 1 ? 3 : 2;
    for (let j = 0; j < len; j++) { const ox = Math.round(Math.sin(t * 4 + seed + k * 1.3 + j * 0.9) * (1 + j * 0.8)); g.rect(tx + ox - 2.5, y0 + 6 + j * 8, 5, 9, C.black); g.rect(tx + ox - 1.5, y0 + 6 + j * 8, 3, 8.5, j === len - 1 ? M.h : C.foe); }
  }
  stamp(g, SPR.jelly[f], x, y0 - 3, 2, M);
  const z = Math.floor(t * 9 + seed) % 6; // a little bolt now and then
  if (z < 4) { const bx = x + [-20, 16, -17, 20][z], by = y0 + [2, 12, 16, -4][z]; const b = [bx + 2, by - 7, bx - 4, by + 1, bx, by + 1, bx - 2, by + 8, bx + 5, by - 1, bx + 1, by - 1]; g.poly(b, C.black, true, 3); g.poly(b, C.map.ui.e); }
}

// ---------- players ----------
const lampMaps = new WeakMap();
function lampMap(P, color) {
  let m = lampMaps.get(P);
  if (!m) lampMaps.set(P, (m = {}));
  if (!m[color]) { const C = colours(P); m[color] = { outline: C.black, a: color, b: mix(color, C.black, 0.4), l: mix(color, C.white, 0.72), w: C.white, m: mix(P.dim, C.white, 0.5), d: C.black, s: mix(P.orange, C.white, 0.62), line: mix(color, C.white, 0.35), n: C.wood, e: C.gold }; }
  return m[color];
}
function drawHalo(g, P, p, x, y, t, glow) {
  const C = colours(P), M = lampMap(P, p.color), pulse = 1 + Math.sin(t * 3 + p.i * 1.7) * 0.05;
  if (C.dark) { g.alpha(0.13); g.circle(x, y, 34 * glow * pulse, M.a); g.alpha(0.2); g.circle(x, y, 24 * glow * pulse, M.a); } else { g.alpha(0.4); g.circle(x, y, 29 * glow * pulse, C.white); g.alpha(0.28); g.circle(x, y, 23 * glow * pulse, M.a); }
  g.alpha(1);
}
function drawLantern(g, P, p, x, y, t, { vx = 0, vy = 0, dizzy = 0, dash = 0, glow = 1 } = {}) {
  const C = colours(P), M = lampMap(P, p.color);
  if (dash > 0) { // three fading copies of the light and a few streaks behind it
    const v = Math.hypot(vx, vy) || 1, dx = vx / v, dy = vy / v;
    for (let k = 3; k > 0; k--) { g.alpha(0.42 * dash * (1 - k * 0.22)); g.circle(x - dx * k * 13, y - dy * k * 13, 13 - k * 2, M.a); }
    for (let k = -1; k < 2; k++) g.line(x - dx * 18 - dy * k * 9, y - dy * 18 + dx * k * 9, x - dx * (46 - Math.abs(k) * 12) - dy * k * 9, y - dy * (46 - Math.abs(k) * 12) + dx * k * 9, M.l, 2);
  }
  if (glow) drawHalo(g, P, p, x, y, t, glow);
  const tilt = dizzy > 0 ? Math.sin(t * 22) * 0.45 : clamp(vx / 500, -0.35, 0.35) + Math.sin(t * 2.4 + p.i) * 0.05;
  g.save(); g.translate(x, y - 15); g.rotate(tilt);
  stamp(g, SPR.hook[0], 0, 34, 2, C.map.hook);
  stamp(g, SPR.lamp[dizzy > 0 ? 1 : 0], 0, 15, 2, M);
  if (!(dizzy > 0)) { // the eyes look where it is going, and blink
    const ex = clamp(vx / 90, -1, 1), ey = clamp(vy / 90, -1, 1), shut = (t * 0.7 + p.i * 0.37) % 2.6 < 0.09;
    for (const k of [-1, 1]) if (shut) g.rect(k * 3.5 - 2, 15, 4, 1.5, C.black); else { g.rect(k * 3.5 - 1.5 + ex, 12 + ey, 3, 5, C.black); g.rect(k * 3.5 - 0.5 + ex, 12.5 + ey, 1.2, 1.5, C.white); }
    g.rect(-2, 20 + ey * 0.5, 4, 1.5, C.black);
  }
  g.restore();
  if (dizzy > 0) for (let k = 0; k < 3; k++) { const a = t * 7 + k * 2.09, sx = x + Math.cos(a) * 17, sy = y - 19 + Math.sin(a) * 5; g.rect(sx - 3, sy - 1, 6, 2, C.map.ui.e); g.rect(sx - 1, sy - 3, 2, 6, C.map.ui.e); }
}
function drawLine(g, P, p, x0, y0, x1, y1, t) {
  const M = lampMap(P, p.color), c = g.ctx, n = 9;
  for (const [col, lw] of [[M.outline, 3], [M.line, 1.4]]) {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0);
    for (let k = 1; k <= n; k++) { const f = k / n; c.lineTo(x0 + (x1 - x0) * f * f + Math.sin(t * 2 + f * 5 + p.i) * 4 * Math.sin(f * Math.PI), y0 + (y1 - y0) * f); }
    c.stroke();
  }
}
// The catch: hooked by the mouth one below the other, tails swinging. Big ones hang at the end.
function drawCatch(g, P, ids, x, y, t, vx = 0, max = 5, pop = 0) {
  if (!ids.length) return;
  const C = colours(P), n = ids.length, from = Math.max(0, n - max), swing = clamp(-vx / 240, -0.7, 0.7);
  let yy = y + 26, px = x, py = y + 20;
  for (let i = from; i < n; i++) {
    const id = ids[i].id, k = i - from + 1; if (yy > 366) break; // (below the picture)
    const f = FISH[id] || FINDS[id], big = f.big, len = (big ? 0.62 : 0.8) * Math.min(f.w, 60), step = big ? 32 : 17;
    const hx = x + swing * k * 7 + Math.sin(t * 3.2 - k * 0.55) * (1 + k * 1.1);
    g.line(px, py, hx, yy, C.white, 1); px = hx; py = yy;
    const side = k & 1 ? 1 : -1, tall = f.h > f.w * 1.1 || FINDS[id], a = tall ? side * 0.3 : -Math.PI / 2 + side * (0.75 + Math.sin(t * 4 + k) * 0.12);
    drawFish(g, P, id, hx - (tall ? -side * 7 : Math.cos(a) * len * 0.42), yy - (tall ? -6 : Math.sin(a) * len * 0.42), t, { rot: a || 0.001, s: big ? 0.62 : 0.8, seed: k, lite: true });
    yy += step;
  }
  const z = 11 + Math.round(pop * 6), w = z * 0.62 * String(n).length + 9; g.rect(x + 15, y + 6 - pop * 3, w, z + 4, C.black); g.text(String(n), x + 15 + w / 2, y + 8 - pop * 3, { size: z, color: pop > 0.3 ? C.map.ui.e : C.white, align: 'center', bold: true });
}
function drawNet(g, P, p, x, y, k, r = 46) {
  const M = lampMap(P, p.color), rr = r * Math.min(1, 0.45 + k * 1.4), a = k > 0.6 ? (1 - k) / 0.4 : 1;
  g.alpha(0.16 * a); g.circle(x, y, rr, M.l); g.alpha(0.6 * a);
  for (let j = -3; j <= 3; j++) { const o = (j / 3.6) * rr, h = Math.sqrt(rr * rr - o * o), q = 0.707; g.line(x + (o - h) * q, y + (o + h) * q, x + (o + h) * q, y + (o - h) * q, M.l, 1.2); g.line(x + (-o - h) * q, y + (o - h) * q, x + (-o + h) * q, y + (o + h) * q, M.l, 1.2); }
  g.alpha(a); g.ring(x, y, rr, M.outline, 5); g.ring(x, y, rr, M.a, 3);
  g.alpha(1);
}
function drawHold(g, P, x, y, r, f, cols, t) {
  const C = colours(P), n = 16;
  for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + (k / n) * Math.PI * 2, on = k / n < f, rr = r + (on ? Math.sin(t * 18 + k) * 1.5 : 0), px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.72, s = on ? 6 : 4; g.rect(px - s / 2 - 1, py - s / 2 - 1, s + 2, s + 2, C.black); g.rect(px - s / 2, py - s / 2, s, s, on ? cols[k % cols.length] : C.white); }
}

// ---------- under water ----------
function drawSea(g, P, cam, t) {
  const y = (w) => TOP + w - cam, C0 = colours(P);
  for (let k = Math.floor(cam / 28); k * 28 < cam + 338; k++) if (k >= 0) { const a = Math.max(TOP, y(k * 28)), b = Math.min(360, y(k * 28 + 28)); if (b > a) g.rect(0, a, 640, b - a + 0.5, waterAt(P, k * 28 + 14).water); }
  const mid = cam + 170, z = mid / ZH;
  // sunken light: broad shafts in the reef, thin and faint further down
  const li = clamp(1.7 - z, 0, 1);
  if (li > 0) for (let k = 0; k < 5; k++) { const x = 40 + k * 135 + Math.sin(t * 0.35 + k * 2) * 18, w = 20 + (k * 13) % 24; g.alpha((C0.dark ? 0.09 : 0.26) * li); g.poly([x, TOP, x + w, TOP, x + w * 2.4 - 80, 360, x - 90, 360], C0.ray); }
  g.alpha(1);
  drawFar(g, P, cam, t);
  // specks: bubbles higher up, glowing plankton in the dark
  for (let k = 0; k < 18; k++) {
    const h = hash(k, 77), sp = 0.55 + (h & 7) * 0.05, yy = TOP + ((((h >>> 8) % 400) - cam * sp - t * (4 + (h & 7))) % 350 + 350) % 350 - 6, d = cam + yy - TOP;
    if (d < 6) continue;
    const xx = ((h >>> 4) % 640) + Math.sin(t * 0.8 + k) * 6, C = colours(P, zoneOf(d)), s = 2 + (h % 3 === 0 ? 1 : 0);
    if (d > ZH * 2.6 && k % 3 === 0) { g.alpha(0.2 + 0.12 * Math.sin(t * 2 + k)); g.circle(xx + 1.5, yy + 1.5, 7, C.glow); }
    g.alpha(d > ZH * 2.6 ? 0.9 : 0.45); g.rect(xx, yy, s, s, C.glow);
  }
  g.alpha(1);
  drawWalls(g, P, cam, t);
  if (y(0) > TOP - 12) { // the surface itself
    if (y(0) > TOP) drawSky(g, P, y(0), t);
    drawWaves(g, P, y(0), t, 0, 14);
  }
}
// Far shapes at a third of the speed. Each belongs to the zone it is in when it crosses the middle of the screen.
function drawFar(g, P, cam, t) {
  const S = 0.35, GAP = 74, off = cam * S;
  for (let k = Math.floor((off - 120) / GAP); k * GAP - off < 440; k++) {
    const h = hash(k, 5), fy = k * GAP, y = TOP + fy - off, depth = (fy - 168) / S + 168, zf = depth / ZH;
    if (depth < 60 || zf > 4.4) continue;
    const z = zoneOf(depth), W = waterAt(P, depth), x = 90 + (h % 460), side = h & 1 ? 1 : -1;
    if (z === 0) { if (k & 1) stamp(g, SPR.reef[0], x, y + 20, 5, { a: W.far, b: W.far2 }, { flip: side < 0 }); }
    else if (z === 1) { /* kelp: below */ }
    else if (z === 2) { if (k % 4 === 0) stamp(g, SPR.wreck[0], x, y, 5, { a: W.far, b: W.far2 }, { flip: side < 0 }); else if (k % 4 === 2) for (let j = 0; j < 6; j++) { const fx = ((x + t * 9 * side + j * 26) % 700 + 700) % 700 - 30, yy = y + ((j * 7) % 19); g.rect(fx, yy, 12, 5, W.far); g.rect(fx - side * 5 + (side < 0 ? 5 : 0), yy - 1, 5, 7, W.far); } }
    else { const n = 3 + (h % 3); for (let j = 0; j < n; j++) { const hh = 30 + ((h >>> (j * 3)) % 60), xx = x + j * 21; g.poly([xx, y + 90, xx + 4, y + 90 - hh, xx + 11, y + 80 - hh, xx + 18, y + 90], j & 1 ? W.far : W.far2); } }
  }
  // the kelp forest: tall ribbons that sway, thick in zone 1 and thinning out at both ends
  const K = 1 - Math.abs((cam + 170) / ZH - 1.5) / 0.85;
  if (K > 0) {
    const C = colours(P, 1);
    for (let k = 0; k < 7; k++) {
      const h = hash(k, 31), near = k % 3 === 0, x0 = 70 + k * 80 + (h % 24), sp = near ? 0.75 : 0.45, c = near ? C.kelp : C.kelp2, w = near ? 7 : 5, L = 50;
      if (k >= K * 12) continue;
      g.alpha(Math.min(1, K * 12 - k)); // strands fade in one by one
      const o = (cam * sp + h) % (L * 2);
      for (let j = -1; j < 9; j++) {
        const yy = TOP + j * L - o;
        if (yy + L < TOP || yy > 360) continue;
        const sway = Math.sin(t * 0.9 + yy * 0.012 + k) * 9, xx = x0 + sway, ii = j & 1 ? 1 : -1;
        g.rect(xx, yy, w, L + 0.5, c);
        if (near) { g.rect(ii > 0 ? xx + w : xx - 15, yy + 6, 15, 5, c); g.rect(ii > 0 ? xx + w + 5 : xx - 21, yy + 3, 16, 5, c); } else if (j & 1) g.rect(k & 1 ? xx + w : xx - 11, yy + 8, 11, 5, c);
      }
    }
    g.alpha(1);
  }
}
const WALL_ROW = 18, wallPts = [];
const wallW = (row, side) => { const a = Math.sin(row * 0.31 + side * 2.4) + Math.sin(row * 0.13 + side * 5), h = hash(row, side); return 20 + Math.round((a * 5 + (h % 9)) / 4) * 4; }; // 8 to 40 px
function drawWalls(g, P, cam, t) {
  const r0 = Math.max(0, Math.floor(cam / WALL_ROW) - 1), r1 = Math.ceil((cam + 340) / WALL_ROW), W = waterAt(P, cam + 170), Y = (r) => Math.max(TOP, TOP + r * WALL_ROW - cam);
  for (const s of [0, 1]) {
    for (const lip of [0, 4]) { // a lighter edge, then the rock
      let n = 0;
      wallPts[n++] = s ? 640 : 0; wallPts[n++] = Y(r0);
      for (let r = r0; r < r1; r++) { const w = wallW(r, s) - lip, x = s ? 640 - w : w; wallPts[n++] = x; wallPts[n++] = Y(r); wallPts[n++] = x; wallPts[n++] = Y(r + 1); }
      wallPts[n++] = s ? 640 : 0; wallPts[n++] = Y(r1); wallPts.length = n;
      g.poly(wallPts, lip ? W.rock : W.rockHi);
    }
    for (let r = r0; r < r1; r++) if (hash(r, s + 9) % 3 === 0) { const w = wallW(r, s), y = TOP + r * WALL_ROW - cam + 7; if (y > TOP) g.rect(s ? 640 - w / 2 : w / 2 - 7, y, 8, 4, W.rockHi); }
  }
  // something growing on a ledge every few rows
  for (let r = r0 - (r0 % 4); r * WALL_ROW < cam + 380; r += 4) for (const s of [0, 1]) {
    if (r < 3) continue;
    const h = hash(r, s + 40), rr = r + s * 2 + (h % 2), y = TOP + rr * WALL_ROW - cam + 2, z = zoneOf(rr * WALL_ROW), C = colours(P, z), w = wallW(rr, s), x = s ? 640 - w + 3 : w - 3, m = C.decor[(h >>> 4) % 3], k = (h >>> 8) % 4, flip = !s;
    if (y < TOP - 4 || y > 400) continue;
    if (z === 0) { if (k === 3) stamp(g, SPR.starfish[0], x, y - 6, 2, m); else stamp(g, SPR[['fan', 'tubes', 'brain'][k]][0], x, y, 2, m, { foot: true, flip }); }
    else if (z === 1) { if (k < 3) for (let j = 0; j < 3; j++) for (let q = 0; q < 3; q++) g.rect(x - 9 + j * 7 + Math.sin(t * 1.6 + q * 0.8 + j + r) * q * 1.6, y - 10 - q * 10 - j * 3, 4, 10.5, j & 1 ? C.kelp : C.rockHi); else stamp(g, SPR.brain[0], x, y, 2, m, { foot: true }); }
    else if (z === 2) { if (k < 2) stamp(g, SPR[k ? 'tubes' : 'fan'][0], x, y, 2, m, { foot: true, flip }); else if (k === 2) stamp(g, SPR.starfish[0], x, y - 6, 2, m); }
    else { const c = SPR[k & 1 ? 'crystal' : 'shroom'][0], q = C.decor[k < 2 ? 2 : 0]; g.alpha(0.17 + 0.05 * Math.sin(t * 1.7 + r)); g.circle(x, y - 16, 27, q.h); g.alpha(1); stamp(g, c, x, y, 2, q, { foot: true, flip }); }
  }
}

// ---------- above the water ----------
function drawSky(g, P, horizon, t) {
  const C = colours(P), H = SEA_Y - TOP, up = horizon - SEA_Y, y = (v) => v + up; // everything hangs from the horizon
  const bh = H / 10;
  for (let k = 0; k < 10; k++) { const a = Math.max(TOP, y(TOP + k * bh)), b = Math.min(360, y(TOP + (k + 1) * bh)); if (k === 0 && y(TOP) > TOP) g.rect(0, TOP, 640, y(TOP) - TOP + 1, C.sky[0]); if (b > a) g.rect(0, a, 640, b - a + 0.5, C.sky[k]); }
  for (let k = 0; k < 34; k++) { const h = hash(k, 3), sy = y(TOP + 6 + ((h >>> 9) % 170)), tw = Math.sin(t * 1.5 + k * 1.9); if (sy < TOP) continue; g.alpha(C.dark ? 0.55 + 0.4 * tw : 0.4 + 0.25 * tw); g.rect(h % 640, sy, k % 7 === 0 ? 3 : 2, k % 7 === 0 ? 3 : 2, C.white); }
  const mx = 118, my = y(84);
  if (my > TOP - 50) { g.alpha(C.dark ? 0.1 : 0.3); g.circle(mx, my, 48, C.moon); g.circle(mx, my, 37, C.moon); g.alpha(1); g.circle(mx, my, 27, C.moon); const cr = mix(C.moon, C.sky[4], 0.28); g.circle(mx - 9, my - 7, 5, cr); g.circle(mx + 8, my + 6, 7, cr); g.circle(mx - 7, my + 12, 3, cr); }
  g.alpha(C.dark ? 0.16 : 0.5); // long flat clouds
  for (let k = 0; k < 4; k++) { const x = ((k * 197 + t * (3 + k)) % 780) - 90, cy = y(66 + ((k * 47) % 110)); if (cy < TOP) continue; g.rect(x, cy, 96, 7, C.white); g.rect(x + 18, cy - 6, 48, 6, C.white); g.rect(x - 16, cy + 7, 84, 5, C.white); }
  g.alpha(1);
  // far hills, then the headland with its lighthouse
  for (let k = 0; k < 9; k++) { const w = 74 + (hash(k, 8) % 40), hh = 14 + (hash(k, 9) % 22); g.rect(k * 74 - 20, y(SEA_Y - hh), w, hh, C.hill2); g.rect(k * 74 - 6, y(SEA_Y - hh - 6), w - 30, 7, C.hill2); }
  const lx = 548, ly = y(SEA_Y - 40), a = Math.sin(t * 0.55), v = Math.abs(a), reach = 640 * Math.sign(a), sp = 20 + 34 * (1 - v);
  g.alpha((C.dark ? 0.2 : 0.38) * v); g.poly([lx, ly - 74, lx - reach, ly - 74 - sp, lx - reach, ly - 74 + sp], C.map.ui.y); g.alpha((C.dark ? 0.2 : 0.38) * v); g.poly([lx, ly - 74, lx + reach, ly - 74 - sp, lx + reach, ly - 74 + sp], C.map.ui.y); g.alpha(1);
  g.poly([470, y(SEA_Y), 492, y(SEA_Y - 18), 512, y(SEA_Y - 22), 522, y(SEA_Y - 40), 592, y(SEA_Y - 42), 612, y(SEA_Y - 56), 640, y(SEA_Y - 60), 640, y(SEA_Y)], C.hill);
  for (let k = 0; k < 5; k++) { const w = 26 - k * 2.4; g.rect(lx - w / 2 - 2, ly - 12 - k * 12, w + 4, 12.5, C.black); g.rect(lx - w / 2, ly - 12 - k * 12, w, 12.5, k & 1 ? C.tower : C.white); }
  g.rect(lx - 13, ly - 64, 26, 4, C.black); g.rect(lx - 9, ly - 82, 18, 18, C.black); g.rect(lx - 7, ly - 80, 14, 16, C.map.ui.y); g.rect(lx - 2, ly - 80, 4, 16, C.white); g.poly([lx - 12, ly - 82, lx + 12, ly - 82, lx, ly - 93], C.tower); g.rect(lx - 3, ly - 12, 6, 12, C.black);
  g.alpha(0.3 + 0.35 * Math.abs(a)); g.circle(lx, ly - 73, 15, C.map.ui.y); g.alpha(1);
  g.rect(604, ly - 24, 26, 12, C.black); g.poly([600, ly - 23, 634, ly - 23, 617, ly - 34], C.black); g.rect(609, ly - 20, 6, 6, C.map.ui.y); g.rect(619, ly - 20, 6, 6, C.map.ui.y); // the keeper's cottage
}
function drawBay(g, P, t) {
  const C = colours(P);
  drawSky(g, P, SEA_Y, t);
  g.rect(0, SEA_Y, 640, 68, mix2(C));
}
const mix2 = (C) => C.wave[0];
const wavePts = [];
// A band of pixel-stepped water from y down. layer 0 is behind the tubs, 1 in front. h: height (default to the bottom).
function drawWaves(g, P, y, t, layer = 0, h = 360) {
  const C = colours(P), c = C.wave[layer], sp = layer ? 26 : -15, L = layer ? 64 : 48, amp = layer ? 5 : 3, S = 8, top = (x) => y + Math.round((Math.sin(((x + t * sp) / L) * Math.PI * 2) * amp + Math.sin(x * 0.021 + t) * 2) / 2) * 2;
  let n = 0;
  for (let x = 0; x < 640; x += S) { const v = top(x); wavePts[n++] = x; wavePts[n++] = v; wavePts[n++] = x + S; wavePts[n++] = v; }
  const b = Math.min(360, y + h); wavePts[n++] = 640; wavePts[n++] = b; wavePts[n++] = 0; wavePts[n++] = b; wavePts.length = n;
  if (b > y - 8) { if (h < 100) g.alpha(0.6); g.poly(wavePts, c); g.alpha(1); }
  if (!layer && h > 100) { for (let k = 0; k < 9; k++) { const w = 46 - k * 3 + Math.sin(t * 2 + k * 2) * 11; g.alpha(0.6 - k * 0.04); g.rect(118 - w / 2 + Math.sin(t * 1.3 + k) * 6, y - 3 + k * 5, w, 2.5, C.moon); } g.alpha(1); } // the moon on the water
  for (let x = 0; x < 640; x += S * 2) { const v = top(x); if (v <= top(x - S) && v < y + 1 && v > TOP) g.rect(x, v, S * 2, 2, C.foam); }
}
const rodTip = (i, x, y) => [x + [-104, 104, -52, 52][i], y - [58, 58, 74, 74][i]];
// The night boat: up to four fishers, their rods, a cabin lamp on the mast.
function drawBoat(g, P, x, y, t, players, { pull = 0 } = {}) {
  const C = colours(P), M = C.map, b = Math.round(Math.sin(t * 1.6) * 2), yy = y + b, X = Math.round(x);
  g.rect(X - 2, yy - 84, 4, 70, C.wood2); // mast, flag, lamp
  g.alpha(0.2); g.circle(X, yy - 78, 17, M.ui.y); g.alpha(1); g.rect(X - 5, yy - 85, 10, 13, C.black); g.rect(X - 3, yy - 83, 6, 9, M.ui.y); g.rect(X - 1, yy - 81, 2, 5, C.white);
  const fl = Math.round(Math.sin(t * 5) * 1.5); g.rect(X + 2, yy - 98, 10, 9, C.tower); g.rect(X + 12, yy - 97 + fl, 8, 7, C.tower); g.rect(X - 1, yy - 100, 3, 16, C.wood2);
  for (const p of players) {
    const i = p.i, L = lampMap(P, p.color), s = [-1, 1, -1, 1][i], fx = X + [-70, 70, -30, 30][i], [tx, ty] = rodTip(i, X, yy), hx = fx + s * 11, hy = yy - 22;
    const mx = (hx + tx) / 2 - s * 4, my = (hy + ty) / 2 - 10 - pull * 6;
    for (const [c, w] of [[C.black, 4], [L.line, 2]]) { const c2 = g.ctx; c2.strokeStyle = c; c2.lineWidth = w; c2.beginPath(); c2.moveTo(hx, hy); c2.quadraticCurveTo(mx, my, tx, ty + pull * 5); c2.stroke(); }
    stamp(g, SPR['man' + i][Math.floor(t * (pull ? 7 : 1.2) + i * 0.6) & 1], fx, yy - 10 + (Math.floor(t * 2 + i * 0.7) & 1 ? 0 : 1), 2, L, { flip: s < 0, foot: true });
  }
  g.poly([X - 104, yy - 18, X + 104, yy - 18, X + 86, yy + 12, X - 86, yy + 12], C.black);
  g.poly([X - 99, yy - 14, X + 99, yy - 14, X + 84, yy + 10, X - 84, yy + 10], C.wood);
  g.rect(X - 102, yy - 17, 204, 5, M.ui.y); g.rect(X - 94, yy - 6, 188, 2, C.wood2); g.rect(X - 90, yy + 1, 180, 2, C.wood2);
  g.rect(X - 96, yy - 12, 192, 4, C.tower);
  for (let k = -2; k <= 2; k++) if (k) { g.circle(X + k * 36, yy - 1, 5, C.black); g.circle(X + k * 36, yy - 1, 3, C.map.ui.y); }
}
// an unattended lantern: dim, eyes shut, snoring bubbles
function drawNap(g, P, p, x, y, t) {
  const C = colours(P), M = lampMap(P, p.color);
  g.save(); g.translate(x, y - 15); g.rotate(Math.sin(t * 1.3) * 0.12);
  stamp(g, SPR.hook[0], 0, 34, 2, C.map.hook); stamp(g, SPR.lamp[0], 0, 15, 2, M);
  for (const k of [-1, 1]) g.rect(k * 3.5 - 2, 15, 4, 1.5, C.black);
  g.rect(-1.5, 19, 3, 3, C.black);
  g.restore();
  for (let k = 0; k < 2; k++) { const f = (t * 0.5 + k / 2) % 1; g.alpha(1 - f); bold(g, C, 'Z', x + 14 + f * 12, y - 24 - f * 22, 10 + 5 * f, C.white); } g.alpha(1);
}
function drawTub(g, P, p, x, y, t, { hop = 0, sq = 0, dir = 0, pile = [] } = {}) {
  const C = colours(P), M = lampMap(P, p.color), yy = y - hop + Math.round(Math.sin(t * 2.2 + p.i * 1.4) * 1.5), X = Math.round(x);
  if (hop > 2) { g.alpha(0.35); g.rect(X - 20, y + 2, 40, 3, C.black); g.alpha(1); }
  const lean = dir * 2;
  g.rect(X - 14 + lean, yy - 45, 5, 22, C.black); g.rect(X + 9 + lean, yy - 45, 5, 22, C.black); g.rect(X - 13 + lean, yy - 45, 3, 22, M.a); g.rect(X + 10 + lean, yy - 45, 3, 22, M.a); // arms up
  stamp(g, SPR['man' + p.i][0], X + lean, yy - 6, 2, M, { flip: dir < 0, foot: true });
  // what was caught sticks out of the basket, higher and higher
  for (let k = pile.length - 1; k >= 0; k--) { const id = pile[k], F = FISH[id] || FINDS[id], row = Math.floor(k / 3); drawFish(g, P, id, X + lean * (1.5 + row) + ((k % 3) - 1) * 13 + (row & 1) * 4, yy - 64 - row * 13 + Math.sin(t * 9 + k * 2) * 1.2, t, { rot: -1.57 + ((k % 3) - 1) * 0.35 + Math.sin(t * 7 + k) * 0.12, s: Math.min(0.9, 40 / Math.max(F.w, F.h)), rough: true }); }
  stamp(g, SPR.basket[0], X + lean * 1.5, yy - 41, 2, M, { foot: true, sx: 1 + sq * 0.6, sy: 1 - sq });
  g.rect(X - 27, yy - 15, 54, 17, C.black); g.rect(X - 24, yy + 2, 48, 5, C.black); // the tub
  g.rect(X - 25, yy - 13, 50, 14, C.wood); g.rect(X - 22, yy + 1, 44, 4, C.wood2); g.rect(X - 25, yy - 13, 50, 3, C.map.ui.y); g.rect(X - 25, yy - 7, 50, 5, M.a); g.rect(X - 25, yy - 7, 50, 1.5, M.l);
  for (let k = -2; k <= 2; k++) g.rect(X + k * 10 - 0.5, yy - 10, 1.5, 11, C.wood2);
}
function drawSplash(g, P, x, y, k, s = 1) {
  const C = colours(P), n = s > 1 ? 14 : 9;
  g.alpha(Math.min(1, (1 - k) * 2));
  const hh = Math.sin(k * Math.PI) * 26 * s; g.rect(x - 5 * s, y - hh, 10 * s, hh, C.foam); g.rect(x - 2 * s, y - hh * 1.35, 4 * s, hh, C.white);
  for (let i = 0; i < n; i++) { const a = -Math.PI * (0.12 + (0.76 * i) / (n - 1)), v = (30 + (hash(i, 6) % 24)) * s, q = 4 + (i % 3); g.rect(x + Math.cos(a) * v * k * 1.1 - q / 2, y + Math.sin(a) * v * k * 2.2 + 62 * s * k * k - q / 2, q, q, i & 1 ? C.white : C.foam); }
  g.ring(x, y + 2, 1 + 24 * s * k, C.foam, 2);
  g.alpha(1);
}
function drawBurst(g, P, x, y, k, seed = 0) {
  const C = colours(P), cols = [C.map.ui.k, P.orange, P.cyan, C.white, C.gold];
  g.alpha(Math.min(1, (1 - k) * 2.2));
  for (let i = 0; i < 16; i++) { const h = hash(i, seed), a = (i / 16) * 6.283 + (h % 9) * 0.05, v = 26 + (h >>> 5) % 34, e = 1 - (1 - k) ** 2, w = 3 + (h & 3), f = Math.abs(Math.sin(k * 14 + i)); g.rect(x + Math.cos(a) * v * e - w / 2, y + Math.sin(a) * v * e + 34 * k * k - 2, w, 1.5 + 4 * f, cols[i % 5]); }
  g.alpha(1);
}
function drawRays(g, P, x, y, t, r = 60) {
  const C = colours(P);
  for (let k = 0; k < 8; k++) { const a = t * 0.6 + (k * Math.PI) / 4; g.alpha(k & 1 ? 0.2 : 0.34); g.poly([x, y, x + Math.cos(a - 0.17) * r, y + Math.sin(a - 0.17) * r, x + Math.cos(a + 0.17) * r, y + Math.sin(a + 0.17) * r], C.map.ui.e); }
  g.alpha(1);
}

// ---------- icons ----------
function drawIcon(g, P, id, x, y, s = 1) {
  if (FISH[id] || FINDS[id]) { const f = FISH[id] || FINDS[id]; drawFish(g, P, id, x, y, 0, { s: s * Math.min(1, 40 / Math.max(f.w, f.h)), rot: 0.001 }); return; }
  stamp(g, SPR[UPGRADES[id] || GOALS[id]][0], x, y, 2 * s, colours(P).map.ui);
}
function drawBubbleCard(g, P, id, x, y, t, { cols = [], f = 0, pop = 0 } = {}) {
  const C = colours(P), yy = y + Math.sin(t * 2 + x) * 3, r = 31 * (1 + pop * 0.5);
  g.alpha(1 - pop);
  g.circle(x, yy, r + 2, C.black); g.circle(x, yy, r, mix3(C)); g.ring(x, yy, r - 2, C.white, 2);
  g.rect(x - 19, yy - 21, 8, 4, C.white); g.rect(x - 22, yy - 17, 4, 6, C.white);
  drawIcon(g, P, id, x, yy + 1, 1);
  cols.forEach((c, k) => { g.ring(x, yy, r + 5 + k * 4, C.black, 4.5); g.ring(x, yy, r + 5 + k * 4, c, 3); });
  if (f > 0) for (let k = 0; k < 20; k++) if (k / 20 < f) { const a = -Math.PI / 2 + (k / 20) * Math.PI * 2; g.rect(x + Math.cos(a) * (r - 2) - 2, yy + Math.sin(a) * (r - 2) - 2, 4, 4, C.map.ui.e); }
  g.alpha(1);
}
const cardFill = new WeakMap();
const mix3 = (C) => { let c = cardFill.get(C); if (!c) cardFill.set(C, (c = C.dark ? mix(C.water, C.black, 0.45) : mix(C.water, C.white, 0.55))); return c; };

export default def;
