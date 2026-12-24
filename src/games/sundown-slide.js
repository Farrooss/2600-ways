// Sundown Slide — balls of fluff roll down smooth hills and soar off the tops, racing the sunset from island
// to island: hold A on the way down, let go on the way up. GPL-3.0-or-later.
//
// World and picture: p.wx, p.wy is where a glider's foot is in the world (y grows downward), p.x, p.y the middle
// of it on the screen. An island is a row of ground heights, one every GRID px, plus the things that stand on it.
// Everyone obeys the same simple physics (body()); whoever falls behind lives a little faster (p.ts) and gets a
// push from the wind, so that the pack fits one picture and every arc still has its true shape.
import { Game } from '../game.js';
import { mix, shade, foe } from '../gfx.js';
import { clamp, lerp, rng } from '../util.js';

const GRAV = 300, HEAVY = 4.5;       // pull of the ground, and how many times heavier a diver is
const DRAG = 0.00028, ROLL = 6;     // air and grass
const SLOW = 130, FAST = 600;       // nobody rolls slower than SLOW; past FAST the air gets thick
const KEEP = 0.55, KICK = 1.1;      // speed kept at the clumsiest landing, and the push of a perfect slide
const GRID = 6, MID = 262, SEA = 332, FLOOR = 366; // ground sample, middle of the hills, water, bottom of the picture
const GAP = 520, NAP = 2.4, FEVER = 6, CARRY = 1.1;
const LIGHT = 42;                    // seconds of light in a full sun
const SHOW = 4.6;
const COIN = 1, CLOUD = 2, BALLOON = 3, RING = 4, FLOWER = 5, PUDDLE = 6, STONE = 7;
// The islands, each with its own way to play. hills: length, height, how uneven, big and small in turn; g: pull while
// gliding; min: slowest roll; flowers, puddles, stones: how many; toy: what hangs in the air there most of the time.
const LANDS = [
  { hills: [340, 35, 0.05, 0], g: 1, min: SLOW, flowers: 2, puddles: 1, stones: 0, toy: BALLOON }, // meadow: plain and kind
  { hills: [345, 39, 0.14, 0], g: 1, min: SLOW, flowers: 6, puddles: 1, stones: 0, toy: CLOUD }, // sweets: a trampoline on every other hill
  { hills: [380, 44, 0.16, 0], g: 1, min: SLOW, flowers: 2, puddles: 2, stones: 1, toy: BALLOON, many: 6 }, // mushrooms: long strings of balloons
  { hills: [345, 40, 0.12, 0.28], g: 1, min: 215, flowers: 2, puddles: 0, stones: 3, toy: CLOUD }, // snow: slippery, everybody is quick
  { hills: [430, 50, 0.2, 0], g: 1, min: SLOW, flowers: 2, puddles: 3, stones: 2, toy: RING }, // autumn: big hills and gusts of wind
  { hills: [360, 40, 0.2, 0.12], g: 0.62, min: SLOW, flowers: 3, puddles: 1, stones: 2, toy: CLOUD }, // lavender: light as a feather
];
const PRIZES = [
  ['coins', 45, 'COIN NOSE'], ['perf', 16, 'SILKY SLIDER'], ['flips', 9, 'FLIP STAR'], ['clouds', 3.5, 'CLOUD HUGGER'], ['pops', 3, 'BALLOON POPPER'],
  ['wet', 2.5, 'PUDDLE FAN'], ['bonks', 1.2, 'ROCK KISSER'], ['birds', 1.5, 'BIRD BUDDY'], ['skips', 1, 'WATER SKIPPER'], ['air', 24, 'KING OF THE SKY'], ['rings', 3, 'WIND WHISTLER'], ['boings', 3.5, 'BOUNCY BOTTOM'],
];

// One step of a glider: fall, and where the ground is in the way, follow it. T = the land (ground(x), slope(x)).
// Sets p.ev = 1 after a clumsy landing, 3 after a fair one, 2 after a perfect one (or a slide rolled to the bottom
// and let go there).
function body(p, dt, dive, T, tol) {
  let v = Math.hypot(p.vx, p.vy);
  const k = 1 - (DRAG * v + (v > FAST ? (v - FAST) * 0.006 : 0)) * dt;
  const F = p.land || LANDS[0], min = F.min;
  p.vx *= k; p.vy = p.vy * k + GRAV * (dive ? HEAVY : F.g) * dt;
  // high up the air is thin and pulls back down, so nobody leaves the picture
  if (p.air && p.wy < 60 && p.vy < 0) p.vy += (60 - p.wy) * 4 * dt;
  p.wx += p.vx * dt; p.wy += p.vy * dt; p.ev = 0;
  const y = T.ground(p.wx);
  if (y != null && (p.wy >= y || (!p.air && dive && p.wy > y - 3))) {
    const s = T.slope(p.wx), c = 1 / Math.sqrt(1 + s * s);
    let d = p.vx * c + p.vy * s * c;
    v = Math.hypot(p.vx, p.vy);
    if (p.air) {
      p.off = Math.acos(clamp(d / (v || 1), -1, 1));
      d = Math.max(d, v * KEEP);
      if (p.at > 0.2) p.ev = !dive || s < 0.1 || p.off > tol + 0.35 ? 1 : p.off < tol ? 2 : 3;
      if (p.ev === 3) d = Math.max(d, v * 0.8);
    } else d -= ROLL * dt;
    if (d < min) d = Math.max(min * 0.75, d + (min - d) * Math.min(1, dt * 6));
    // rolled the whole slope and let go near the bottom: just as good as a landing
    if (p.ev > 1) p.roll = -1e9;
    else if (dive && s > 0.05) p.roll += d * s * c * dt;
    else if (!dive && p.was && p.roll > 25) { if (s < 0.25 && !(p.up > (p.late || 0.2))) p.ev = 2; p.roll = 0; }
    if (p.up > 0.6) p.roll = 0;
    // let go a little late, already on the way up: the slope gives back what being heavy there has cost
    if (!dive || s > 0) { if (!dive && p.was && p.up > 0 && p.up < p.late) d = Math.max(d, Math.sqrt(Math.max(0, p.vb * p.vb - 2 * GRAV * F.g * (p.yb - y)))); p.up = 0; p.vb = d; p.yb = y; } else p.up += dt;
    if (p.ev === 2) d = Math.max(d, Math.min(640, d * KICK));
    p.vx = c * d; p.vy = s * c * d; p.wy = y; p.air = false; p.at = 0; p.s = s;
  } else { p.air = true; p.at += dt; p.roll = 0; p.up = 0; p.vb = 0; }
  p.was = dive;
}
const copy = (p, q) => { q.wx = p.wx; q.wy = p.wy; q.vx = p.vx; q.vy = p.vy; q.air = p.air; q.at = p.at; q.roll = 0; q.was = false; q.ev = 0; q.s = 0; q.off = 0; q.up = 0; q.land = p.land; return q; };
const TRY = {};
// Would a dive that starts here end on a slope that leads down? Returns the slope it lands on, or null.
function diveTo(p, T, tol, ahead = 0) {
  const q = copy(p, TRY);
  for (let i = 0; i < ahead; i++) { body(q, 1 / 30, false, T, tol); if (!q.air) return null; }
  for (let i = 0; i < 60 && q.air; i++) body(q, 1 / 30, true, T, tol);
  return q.air || q.off > tol ? null : q.s;
}

class Island {
  constructor(k, x0, r, o) {
    this.k = k; this.x0 = x0; this.look = (k - 1) % 6; this.last = !!o.last;
    this.land = LANDS[this.look];
    const [L, A, vary, pair] = this.land.hills, hard = Math.min(0.1, 0.02 * Math.max(0, k - 6));
    // tops and bottoms in turn: [x, y]; the first slope is long and kind, because gliders land on it
    const pts = [[0, 232], [46, 226], [270, 302]]; this.half = o.hills >> 1;
    let x = 270;
    for (let i = 0; i < o.hills; i++) {
      const m = pair ? (i % 2 ? 1 - pair : 1 + pair) : 1, u = () => 1 + (r() * 2 - 1) * (vary + hard), big = i === o.hills - 1;
      // half way stands a giant, with a slope to match behind it
      const giant = i === this.half, up = giant ? 62 : Math.min(58, A * m * u()), down = giant ? 50 : Math.min(48, A * m * u());
      x += (L / 2) * (giant ? 1.25 : m * u()); pts.push([x, MID - up]);
      if (big) break;
      x += (L / 2) * (giant ? 1.5 : m * u()); pts.push([x, MID + down]);
    }
    // the last hill is the highest, flat on top, and the nest stands there
    pts[pts.length - 1][1] = MID - 66; x = pts[pts.length - 1][0] += 40;
    const flat = o.last ? 420 : 130;
    this.nest = x + (o.last ? 170 : 62); pts.push([x + flat, MID - 66]); x += flat;
    this.top = x;
    if (!o.last) { x += 270; pts.push([x, 306]); this.ramp = x0 + x; x += 150; }
    this.nest += x0; this.x1 = x0 + x;
    const n = Math.ceil(x / GRID) + 3, h = (this.h = new Float32Array(n + 1));
    for (let i = 0, j = 0; i <= n; i++) {
      const X = i * GRID;
      while (j < pts.length - 2 && X > pts[j + 1][0]) j++;
      const [a, ya] = pts[j], [b, yb] = pts[j + 1];
      h[i] = X <= b || o.last ? lerp(ya, yb, 0.5 - Math.cos(clamp((X - a) / (b - a), 0, 1) * Math.PI) / 2) : 306 - 64 * Math.pow((X - b) / 150, 1.9);
    }
    this.n = n; this.pts = pts;
    this.fn = (X) => this.ground(X);
    this.things = [];
    this.work = this.fill(r, o);
  }
  // Trying out an island takes a while, so it is done in small bites, long before anyone gets there.
  grow(bites = 1e9) {
    while (this.work && bites-- > 0) if (this.work.next().done) { this.work = null; this.things.sort((a, b) => a.x - b.x); }
  }
  ground(x) {
    if (x < this.x0 || x > this.x1) return null;
    const q = (x - this.x0) / GRID, i = clamp(Math.floor(q), 1, this.n - 2), u = q - i, h = this.h, a = h[i - 1], b = h[i], c = h[i + 1], d = h[i + 2];
    return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  }
  slope(x) {
    if (x < this.x0 || x > this.x1) return 0;
    const q = (x - this.x0) / GRID, i = clamp(Math.floor(q), 1, this.n - 2), h = this.h, a = h[i + 1] - h[i - 1];
    return (a + (h[i + 2] - h[i] - a) * (q - i)) / (2 * GRID);
  }
  put(k, x, y, i = 0) { const t = { k, x, y, i, at: -9, by: 0, gone: false }; this.things.push(t); return t; }
  // Coins and toys lie along the flight of a good glider, who tries the island first.
  *fill(r, o) {
    const p = copy({ wx: this.x0 + 60, wy: this.ground(this.x0 + 60), vx: 230, vy: 0, air: false, at: 0, land: this.land }, {}), arcs = [];
    let run = null, dive = false, w = 0;
    for (let i = 0; i < 4200 && p.wx < this.nest - 60; i++) {
      if (i % 30 === 29) yield;
      if (i % 4 === 0) dive = p.air ? (diveTo(p, this, 0.4) ?? 0) > 0.15 : this.slope(p.wx) > 0.04;
      body(p, 1 / 60, dive, this, 0.4);
      const v = Math.hypot(p.vx, p.vy); if (v > 430) { p.vx *= 0.992; p.vy *= 0.992; } // a good glider, not a perfect one
      if (!run || run.air !== p.air) { if (run && run.p.length > 4) arcs.push(run); run = { air: p.air, p: [] }; }
      if (p.wx > w) { w = p.wx + 23 * Math.min(1, p.vx / v + 0.15); run.p.push([p.wx, p.wy]); }
    }
    const at = (x) => (x - this.x0) / (this.nest - this.x0), k = this.k, F = this.land, fair = (x) => x > this.x0 + 330 && x < this.nest - 130;
    let sky = 0, coins = 0, other = 0;
    arcs.forEach((a, j) => {
      const m = a.p.length;
      if (!a.air) { // rolling: a few coins just before the bottom, where it's worth holding on
        if (j % 3 !== 1) for (const [x, y] of a.p) if (this.slope(x) > 0.12 && fair(x) && coins++ < 130) this.put(COIN, x, y - 13);
        return;
      }
      const top = a.p.reduce((b, q) => (q[1] < b[1] ? q : b)), from = Math.floor(m * 0.12), to = Math.ceil(m * 0.86);
      if (j % 2 === 0 || m > 12) for (let q = from; q < to; q++) { const [x, y] = a.p[q]; if (!fair(x) || coins++ > 130) continue; this.put(COIN, x, y - 14); if (o.n > 2 && q % 2) this.put(COIN, x, y - 40); }
      if (m < 7 || !fair(top[0])) return;
      sky++;
      // two out of three times the toy of the island, else one of the others
      let toy = F.toy; if (sky % 3 === 0) { other++; toy = F.toy === CLOUD ? (other % 2 ? BALLOON : RING) : F.toy === BALLOON ? (other % 2 ? CLOUD : k > 1 ? RING : CLOUD) : other % 2 ? CLOUD : BALLOON; }
      if (toy === CLOUD) this.put(CLOUD, top[0] + 30 + r() * 40, Math.max(-20, top[1] - 24 - r() * 24), 0);
      else if (toy === RING) this.put(RING, top[0] + 20, top[1] - 12);
      else for (let q = 0, n = F.many || r.int(2, 3); q < n; q++) this.put(BALLOON, top[0] - 24 + q * 27, top[1] - 30 - (q % 2) * 15 + (q > 2 ? (q - 2) * (q - 2) * 3 : 0), r.int(0, 3));
    });
    // on the ground: flowers on the way up, puddles at the bottom, sleepy rocks on the tops
    const hills = this.pts.slice(3, -3).map(([x, y], i) => ({ x: this.x0 + x, y, top: i % 2 === 0 })).filter((q) => fair(q.x));
    const pick = (top, n, from, set) => { const l = hills.filter((q) => q.top === top && !q.used && at(q.x) > from); for (let i = 0; i < n && l.length; i++) { const a = (i + 0.3 + r() * 0.4) / n, q = l[Math.min(l.length - 1, Math.floor(a * l.length))]; if (q.used) continue; q.used = true; set(q); } };
    const d = o.density, more = Math.min(2, (k / 6) | 0);
    // a flower flings everyone, with coins on the way; the very first one stands where even the shyest rolls into it at once
    const flower = (q) => { const X = q.x - 46, y = this.ground(X); q.used = true; this.put(FLOWER, X, y); for (let j = 0; j < 6; j++) { const u = 0.2 + j * 0.16; this.put(COIN, X + 275 * u, y - 13 - 330 * u + 150 * F.g * u * u); } };
    if (k === 1) flower(hills[2]);
    pick(true, F.flowers, k === 1 ? 0.45 : 0.1, flower);
    if (k > 1) pick(false, Math.round((F.puddles + (F.puddles && more)) * d), k === 2 ? 0.25 : 0.1, (q) => this.put(PUDDLE, q.x + 14, this.ground(q.x + 14)));
    if (k > 2) pick(true, Math.min(5, Math.round((F.stones + more) * d)), k === 3 ? 0.3 : 0.15, (q) => this.put(STONE, q.x + 4, this.ground(q.x + 4)));
    // and in every valley where nothing else lies, a few coins for those who only roll
    for (const q of hills) if (!q.top && !q.used && !this.things.some((c) => c.k === COIN && Math.abs(c.x - q.x) < 50)) for (let j = -1; j < 2; j++) this.put(COIN, q.x + 8 + j * 22, this.ground(q.x + 8 + j * 22) - 13);
    // over the sea: an arc of coins with a ring at the top
    if (!o.last) for (let i = 0; i < 13; i++) { const u = i / 12, x = this.x1 + 70 + u * (GAP + 10), y = 66 + (2 * u - 1) ** 2 * 84; if (i !== 6) this.put(COIN, x, y); else this.put(RING, x, y); }
  }
}

class SundownSlide extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'ISLAND';
    if (this.versus) { this.rounds = this.lastLevel = 4; this.showLives = false; for (const p of this.players) p.lives = Infinity; }
    this.tol = this.diff.assist ? 0.52 : 0.42;
    this.full = LIGHT / this.diff.speed; this.sun = this.full; this.gift = 0; // seconds of light
    this.hard = this.diff.speed < 0.7 ? 0 : 1; // on Story the days never get shorter
    this.dawn = this.full * (0.7 - 0.25 * this.hard);
    this.nap = 0; this.meter = 0; this.fever = 0; this.slow = 1; this.slowT = 0; this.prizes = null;
    this.nextLife = 300 * this.crowd; this.pops = []; this.finish = 0; this.lead = null;
    this.isles = []; this.order = [...this.players];
    this.addIsle(1, 0); this.isles[0].grow(); this.addIsle(2, this.isles[0].x1 + GAP);
    const seats = this.players.map((p) => [this.r(), p.i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
    for (const p of this.players) {
      p.wx = 66 + seats.indexOf(p.i) * 34; p.wy = this.ground(p.wx); p.vx = 170; p.vy = 0; p.air = false; p.at = 0; p.roll = 0; p.was = false; p.s = 0; p.off = 0;
      p.ts = 1; p.tail = 0; p.draft = 0; p.bird = 0; p.flip = 0; p.spins = 0; p.bonk = 0; p.streak = 0; p.fever = 0; p.meter = 0; p.gust = -2; p.late = this.diff.assist ? 0.42 : 0.3; p.up = 0; p.vb = 0; p.yb = 0; p.star = 9; p.stars = 1; p.dust = 9; p.row = 0; p.rowT = 0;
      p.ang = 0; p.tilt = 0; p.home = 0; p.done = false; p.held = false; p.edge = 0; p.trail = new Float32Array(32); p.trailN = 0; p.stat = {}; p.all = {}; p.prize = '';
      for (const [k] of PRIZES) p.stat[k] = p.all[k] = 0;
    }
    this.zoom = this.n > 1 ? 0.84 : 0.94; this.camX = -70; this.camV = 170; this.camY = FLOOR - 360 / this.zoom; this.camW = 0; this.pace = 170;
    this.view(1 / 60, true);
    this.say(this.versus ? 'RACE TO BED!' : 'CHASE THE SUN!', 1.6);
  }
  add(pts, p) {
    super.add(pts, p);
    if (this.versus || this.over) return;
    while (this.score >= this.nextLife) { this.nextLife += (300 + 150 * this.level) * this.crowd; this.lives = Math.max(this.lives, Math.min(9, this.lives + 1)); this.sfx('extra'); this.say('EXTRA DAY', 1); }
  }
  // The words stand under the gauges: in the middle of the picture they would hide the ones in the air.
  say(text, t = 2) { this.word = { text, t }; }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score; }
  addIsle(k, x0) {
    const last = this.versus && k === this.rounds;
    const hills = this.versus ? 15 : 18 + Math.min(4, k);
    this.isles.push(new Island(k, x0, rng(Math.floor(this.r() * 1e9) + 1), { hills, last, n: this.n, density: this.diff.density }));
  }
  isle(x) { for (const q of this.isles) if (x >= q.x0 - GAP && x <= q.x1) return q; return this.isles[this.isles.length - 1]; }
  ground(x) { for (const q of this.isles) if (x >= q.x0 && x <= q.x1) return q.ground(x); return null; }
  slope(x) { for (const q of this.isles) if (x >= q.x0 && x <= q.x1) return q.slope(x); return 0; }
  pop(p, text, color) { if (this.pops.length < 14) this.pops.push({ x: p.x, y: p.y - 20, t: 0.9, text, color: color || p.color }); }

  // ---------- play ----------
  update(dt) {
    const real = dt;
    if (this.slowT > 0) this.slowT -= dt;
    this.slow += ((this.slowT > 0 ? 0.6 : 1) - this.slow) * Math.min(1, dt * 7);
    dt *= this.slow;
    const act = this.players.filter((q) => !q.dead && !q.out);
    this.lead = act.reduce((a, b) => (!a || !!a.bird > !!b.bird || (!!a.bird === !!b.bird && b.wx > a.wx) ? b : a), null);
    if (!this.over) this.light(dt);
    for (const p of act) this.move(p, dt);
    for (const p of act) if (!p.bird) this.touch(p);
    this.isleRound();
    for (const q of this.isles) if (q.work) q.grow(this.lead && this.lead.wx > q.x0 - 1800 ? 1e9 : 1);
    this.view(dt); // (the camera slows down with the world)
    for (const q of this.pops) { q.t -= real; q.y -= 26 * real; }
    if (this.pops.length && this.pops[0].t <= 0) this.pops.shift();
    if (this.prizes) {
      const was = SHOW - this.prizes; this.prizes -= real;
      for (const p of this.players) if (was < p.i * 0.22 && SHOW - this.prizes >= p.i * 0.22) this.sfx('pick', 1 + 0.12 * p.i); // one after the other, up the scale
      if (this.prizes <= 0) this.prizes = null;
    }
    if (this.word && (this.word.t -= real) <= 0) this.word = null;
    this.musicRate = this.fever > 0 ? 1.18 : !this.versus && this.sun < this.full * 0.18 && !this.nap ? 1.1 : 1;
  }
  // The sun sinks on a clock. At dark everyone curls up for a moment, and a new day costs one life.
  light(dt) {
    if (this.fever > 0) this.fever -= dt;
    if (this.versus) { this.finishRace(dt); return; }
    if (this.nap > 0) {
      this.nap -= dt;
      this.sun = this.dawn * clamp((1.3 - this.nap) / 1.1, 0, 1);
      if (this.nap <= 0) {
        this.nap = 0; this.sun = this.dawn; this.say('GOOD MORNING!', 1.1); this.sfx('extra');
        for (const p of this.players) { p.vx = Math.max(p.vx, 200); if (!p.air) { p.air = true; p.at = 0; p.vy = -110; } }
      }
      return;
    }
    if (this.gift > 0) { const d = Math.min(this.gift, dt * 22); this.gift -= d; this.sun = Math.min(this.full, this.sun + d); }
    // between the nest and the next island the sun waits, and it never sets on a pack that is nearly there or in a rainbow
    const L = this.lead, q = L && this.isle(L.wx);
    if (!q || L.wx < q.x0 + 200 || L.wx > q.nest - 60) return;
    if (this.sun > 0.6 || (L.wx < q.nest - 420 && !(this.fever > 0))) this.sun -= dt * (1 + 0.05 * (q.k - 1) * this.hard);
    const s = Math.ceil(this.sun);
    if (s <= 5 && s !== this.tick) { this.tick = s; if (s > 0) this.sfx('tick'); }
    if (this.sun > 0) return;
    this.sun = 0; this.nap = NAP; this.fever = 0;
    for (const p of this.players) { p.streak = 0; p.fever = 0; p.flip = 0; }
    if (this.lives > 0) { this.lives--; this.sfx('warn'); this.say('GOOD NIGHT...', 1.2); } else { this.nap = 9; this.end(false); }
  }
  move(p, dt) {
    if (p.star < 1) p.star += dt / 0.6;
    if (p.dust < 1) p.dust += dt / 0.35;
    if (p.bonk > 0) p.bonk -= dt;
    if (p.rowT > 0 && (p.rowT -= dt) <= 0) p.row = 0;
    if (p.fever > 0) p.fever -= dt;
    if (p.bird > 0) { this.carried(p, dt); return; }
    if (this.nap > 0 || p.done) { if (this.settle(p, dt)) return; } else p.rest = false;
    const i = p.input, dive = !!(i.a || (i.y || 0) > 0.7), hop = !!i.b && !p.held;
    p.held = !!i.b; p.dive = dive;
    // the pack keeps together: whoever is behind lives a little faster and is pushed by the wind
    const L = this.lead, gap = L && L !== p && this.n > 1 ? L.wx - p.wx : 0;
    let ahead = 0, part = 0;
    if (this.n > 1) for (const q of this.players) if (q !== p && !q.out && !q.dead && !q.bird) {
      if (q.wx > p.wx) ahead++;
      // two on one spot drift apart
      if (Math.abs(q.wx - p.wx) < 50 && Math.abs(q.wy - p.wy) < 44) part += q.wx < p.wx || (q.wx === p.wx && q.i > p.i) ? 0.4 : -0.4;
    }
    p.tail += (clamp((gap - 30 - 78 * ahead) / 330, 0, 1) - p.tail) * Math.min(1, dt * 2.5);
    // far behind for a moment: a gust that lasts, and may well carry them past the others
    if (p.gust > -9) p.gust -= dt;
    if (p.tail > 0.62 && p.gust < -1.5 && !L.done) { p.gust = this.versus ? 1 + clamp((Math.max(...this.players.map((q) => q.score)) - p.score) / 9, 0, 7) : 1.8; if (!(p.whee > this.t)) { p.whee = this.t + 12; this.pop(p, 'WHEEE!'); this.sfx('laser', 0.8); } }
    const gust = p.gust > 0 && !p.done;
    let ts = gust ? (this.versus ? 1.55 : 1.4) : 1 + 0.5 * p.tail;
    if (L === p && this.n > 1) { let far = 0; for (const q of this.players) if (!q.out && !q.dead && !q.done) far = Math.max(far, p.wx - q.wx); ts = this.versus ? 1 - 0.28 * clamp((far - 110) / 200, 0, 1) : 1 - 0.2 * clamp((far - 240) / 260, 0, 1); }
    p.ts += (ts + clamp(part, -0.4, 0.4) - p.ts) * Math.min(1, dt * 4);
    dt *= p.ts; p.land = this.isle(p.wx).land;
    let v = Math.hypot(p.vx, p.vy), k = 1;
    const push = Math.max(p.tail * 420, p.fever > 0 ? 400 : 0, gust ? 430 : 0);
    if (v < push) k += ((push - v) / v) * Math.min(1, (gust ? 3 : 1.7) * dt);
    // right behind a friend in the air there's less wind
    let near = 0;
    if (p.air) for (const q of this.players) if (q !== p && q.air && q.wx - p.wx > 26 && q.wx - p.wx < 130 && Math.abs(q.wy - p.wy) < 46) near = 1;
    p.draft += (near - p.draft) * Math.min(1, dt * 5);
    k += 0.16 * p.draft * dt + clamp(i.x || 0, -1, 1) * 0.22 * dt;
    p.vx *= k; p.vy *= p.air && p.vy > 0 ? 1 : k;
    // B: a somersault in the air, a little hop on the ground
    if (hop && !p.air) { p.air = true; p.at = 0; p.vy = Math.min(p.vy, 0) - 165; this.sfx('hop'); }
    else if (hop && p.at > 0.06 && !(p.flip > 0)) { p.flip = 1e-6; this.sfx('hop'); }
    if (p.flip > 0) {
      p.flip += dt / 0.5;
      if (p.flip >= 1) { p.flip = 0; p.spins++; p.stat.flips++; const pts = Math.min(6, 2 * p.spins); if (!this.versus) this.add(pts, p); else this.add(1, p); this.pop(p, p.spins > 1 ? 'FLIP x' + p.spins : 'FLIP!'); this.sfx('pick', 1 + 0.15 * p.spins); }
    }
    const tol = this.tol + (p.all.perf * 3 + p.stat.perf < 4 ? 0.14 : 0); // (the first few stars come easy)
    let ev = 0, met = false; // (met: a hilltop can be touched and left again within one step)
    for (let q = 0; q < 2; q++) {
      const was = p.wx, air = p.air, hang = p.at;
      body(p, dt / 2, dive && !p.wet, this, tol);
      if (p.ev) { ev = p.ev; if (air) p.hang = hang; }
      if (!p.air) met = true;
      this.cross(p, was);
    }
    if (!met) p.stat.air += dt;
    else if (p.flip > 0 || p.spins) {
      if (p.flip > 0 && p.flip < (this.diff.assist ? 0.5 : 0.75)) { p.bonk = 0.5; p.vx *= 0.75; p.vy *= 0.75; ev = 0; p.streak = 0; if (!p.bot) this.sfx('hit', 0.8); }
      p.flip = 0; p.spins = 0;
    }
    if (ev === 2) this.perfect(p);
    else if (ev === 3) { p.dust = 0; this.fill(p, 0.12); if (!this.versus) this.add(1, p); this.sfx('blip', 1.1); }
    else if (ev === 1) { p.dust = 0; if (p.off > 0.62 && p.s < 0) p.streak = 0; if (!p.bot && p.hang > 0.5) this.sfx('bounce', 0.6); }
    this.look(p, dt);
  }
  // Bedtime: sink to the ground and stay there (at the end of a race, side by side at the nest). False over the sea.
  settle(p, dt) {
    const y = this.ground(p.wx + p.vx * 0.3);
    if (y == null || this.ground(p.wx) == null) return false;
    const to = p.done ? this.isles[this.isles.length - 1].nest + 44 + p.bed * 34 : p.wx;
    p.dive = false; p.flip = 0; p.spins = 0; p.roll = 0; p.was = false; p.tail *= 0.9; p.draft *= 0.9;
    p.vx += (clamp((to - p.wx) * 3, -200, 260) - p.vx) * Math.min(1, dt * (p.air ? 2 : 4));
    p.wx += p.vx * dt;
    const g = this.ground(p.wx) ?? y;
    if (p.air) { p.vy = Math.min(520, p.vy + GRAV * 3 * dt); p.wy += p.vy * dt; p.at += dt; if (p.wy >= g) { p.air = false; p.at = 0; p.dust = 0; } }
    if (!p.air) { p.wy = g; p.s = this.slope(p.wx); p.vy = p.vx * p.s; p.rest = Math.abs(p.vx) < 30; }
    this.look(p, dt);
    return true;
  }
  // The angle of the body, eased, and the trail for the rainbow.
  look(p, dt) {
    const v = Math.hypot(p.vx, p.vy);
    p.tilt += ((p.air && p.at > 0.05 ? 0 : Math.atan(p.s)) - p.tilt) * Math.min(1, dt * 16);
    p.turn = (p.turn || 0) + (v / 11) * dt;
    const want = Math.atan2(p.vy, p.vx) * (p.dive ? 1 : 0.5);
    p.ang += (want - p.ang) * Math.min(1, dt * 12);
    p.trailN += dt;
    if (p.trailN > 0.028) { p.trailN = 0; p.trail.copyWithin(2, 0, 30); p.trail[0] = p.wx; p.trail[1] = p.wy - 11; }
  }
  // Over the lip of the ramp everybody flies far enough; and the sea throws back whoever falls short, like a flat stone.
  cross(p, was) {
    for (const q of this.isles) if (!q.last && was <= q.x1 && p.wx > q.x1) {
      const v = Math.hypot(p.vx, p.vy);
      if (!p.air || p.wy > q.ground(q.x1) - 26) { p.vx = clamp(v * 0.72, 300, 410); p.vy = -clamp(300 + (v - 280) * 0.3, 315, 385) - this.r() * 24; this.sfx('jump'); p.dust = 0; }
      else { p.vx = Math.max(p.vx, 300); p.vy = Math.min(p.vy, -200); }
      p.air = true; p.at = 0.21; p.roll = 0;
      if (this.soared !== q.k) { this.soared = q.k; this.slowT = this.n > 1 ? 1 : 1.4; this.sfx('power'); this.givePrizes(); }
    }
    if (this.ground(p.wx) != null) { if (!p.air) p.wet = false; return; }
    const n = this.isles.find((q) => q.x0 > p.wx), y = n ? n.ground(n.x0 + 24) - 22 : 200, left = n ? n.x0 + 24 - p.wx : 200;
    if (p.wy > SEA - 4 || (left < 90 && p.wy > y + 10 && p.vy > 0)) {
      if (p.wy > SEA - 4) { p.wy = SEA - 4; p.stat.skips++; this.sfx('splash'); this.spray(p, this.C ? this.C.white : p.color); }
      p.at = 0.21; p.wet = true; // (no diving until it is on land)
      p.vx = clamp(p.vx, 240, 420);
      let t = left / p.vx; if (t > 1.1) t /= Math.ceil(t / 1.1); if (t < 0.55) { t = 0.55; p.vx = left / t; }
      // the last skip clears the shore, the ones before it come back to the water
      p.vy = p.vx * t >= left - 2 ? (y - p.wy - 0.5 * GRAV * t * t) / t : -0.5 * GRAV * t;
    }
  }
  spray(p, color) { for (let k = 0; k < 9; k++) this.particles.push({ x: p.x + (this.r() - 0.5) * 16, y: p.y + 6, vx: (this.r() - 0.5) * 130, vy: -50 - this.r() * 120, life: 0.45, color }); }
  perfect(p) {
    p.streak++; p.star = 0; p.stars = Math.min(3, p.streak); p.dust = 0; p.stat.perf++;
    if (!this.versus) { this.add(1 + Math.min(4, p.streak), p); this.sun = Math.min(this.full, this.sun + 0.5 / this.crowd); }
    this.sfx('pick', 0.9 + 0.13 * Math.min(6, p.streak));
    this.fill(p, [0.24, 0.34, 0.43][p.stars - 1]);
  }
  // Three perfect slides in a row fill the rainbow; in co-op everyone fills it and everyone gets it.
  fill(p, amount) {
    const M = this.versus ? p : this;
    if (M.fever > 0) { this.glow(p, Math.min(FEVER, M.fever + 2 * amount)); return; }
    M.meter += amount / (this.versus ? 1.35 : [1, 2.1, 3.2, 4.3][this.n - 1]);
    if (M.meter > 0.995) { M.meter = 0; this.glow(p, FEVER); this.sfx('power'); this.leap(p); this.say(this.versus ? 'P' + (p.i + 1) + ' RAINBOW!' : 'RAINBOW TIME!', 0.9); }
  }
  // The rainbow begins with a jump of joy, for everyone it belongs to.
  leap(p) {
    for (const q of this.versus ? [p] : this.players) {
      if (q.bird || q.dead || q.out || this.nap > 0 || this.ground(q.wx) == null) continue;
      q.vy = Math.min(q.vy, -240); q.vx = Math.max(q.vx, 280); q.air = true; q.at = 0.1; q.roll = 0;
      for (const c of ['red', 'orange', 'yellow', 'green', 'cyan', 'purple']) this.burst(q.x, q.y, this.pal[c], 3, 150);
    }
  }
  glow(p, t) { if (this.versus) p.fever = t; else { this.fever = t; for (const q of this.players) q.fever = t; } }

  // What hangs in the air gives points, or in a race a bit of rainbow.
  toy(p, pts) { if (this.versus) this.fill(p, 0.1); else this.add(pts, p); }
  touch(p) {
    const cy = p.wy - 11, x = p.wx, bit = 1 << p.i, hot = p.fever > 0;
    for (const q of this.isles) {
      if (x < q.x0 - 60 || x > q.x1 + GAP + 60) continue;
      const T = q.things;
      let a = 0, b = T.length; // first thing that isn't far behind
      while (a < b) { const m = (a + b) >> 1; if (T[m].x < x - 50) a = m + 1; else b = m; }
      for (; a < T.length && T[a].x < x + 50; a++) {
        const t = T[a], dx = t.x - x, dy = t.y - cy;
        if (t.gone || t.by & bit) continue;
        if (t.k === COIN) {
          if (dx * dx + dy * dy > (hot || p.gust > 0 ? 1500 : 520)) continue;
          t.gone = true; p.stat.coins++; p.row++; p.rowT = 0.8;
          if (!this.versus) this.add(hot ? 2 : 1, p); else if (p.stat.coins % 8 === 0) this.add(1, p); // (a race is won at the nests)
          if (!this.versus) this.sun = Math.min(this.full, this.sun + 0.06 / this.crowd);
          if (!(this.coinT > this.t)) { this.coinT = this.t + 0.045; this.sfx('blip', 1.2 + 0.07 * Math.min(12, p.row)); }
          this.particles.push({ x: p.x + dx * this.zoom, y: p.y + dy * this.zoom, vx: 0, vy: -60, life: 0.3, color: this.pal.yellow });
        } else if (t.k === CLOUD) {
          if (Math.abs(dx) > 44 || Math.abs(dy) > 26) continue;
          t.by |= bit; t.at = this.t; p.stat.clouds++; this.toy(p, 3); this.pop(p, 'CLOUD!'); this.sfx('bounce', 1.6);
          if (p.vy > -60) p.vy = -60;
        } else if (t.k === BALLOON) {
          if (dx * dx + dy * dy > 640) continue;
          t.gone = true; t.at = this.t; p.stat.pops++; this.toy(p, 2); this.sfx('smallboom'); if (p.vy > -70) p.vy = -70;
        } else if (t.k === RING) {
          if (Math.abs(dx) > 14 || Math.abs(dy) > 38) continue;
          t.by |= bit; t.at = this.t; p.stat.rings++; this.toy(p, 3); this.sfx('laser', 1.3); p.vx = Math.min(560, p.vx * 1.14 + 20); this.pop(p, 'WHOOSH!');
        } else if (t.k === FLOWER) {
          if (Math.abs(dx) > 20 || p.wy < t.y - 26) continue;
          t.by |= bit; t.at = this.t; p.stat.boings++; if (!this.versus) this.add(1, p); this.sfx('jump');
          p.vx = Math.max(p.vx, 250); p.vy = -330; p.air = true; p.at = 0.1; p.roll = 0; this.burst(p.x, p.y + 8, this.pal.pink, 8, 80);
        } else if (t.k === PUDDLE) {
          if (Math.abs(dx) > 25 || p.wy < t.y - 7) continue;
          t.by |= bit; t.at = this.t; p.stat.wet++; this.sfx('splash'); this.spray(p, this.pal.cyan);
          const k = hot ? 1 : 0.72; p.vx *= k; p.vy *= k;
        } else if (t.k === STONE) {
          if (Math.abs(dx) > 19 || p.wy < t.y - 19) continue;
          t.by |= bit; t.at = this.t;
          if (hot) { t.gone = true; if (!this.versus) this.add(3, p); this.sfx('smallboom'); this.burst(p.x + 12, p.y, this.C ? this.C.foe : this.pal.purple, 14, 130); continue; }
          p.stat.bonks++; p.bonk = 0.7; p.streak = 0; p.flip = 0; p.vx *= 0.45; p.vy *= 0.45; this.sfx('hit'); this.pop(p, 'BONK!');
        }
      }
    }
  }
  // A friendly bird brings back whoever drops off the left edge, and sets them down in front: for a moment they lead.
  carried(p, dt) {
    p.bird -= dt; p.dive = false; p.flip = 0; p.spins = 0;
    const L = this.lead && this.lead !== p ? this.lead : null, u = clamp(1 - p.bird / CARRY, 0, 1), e = u * u * (3 - 2 * u);
    const end = this.isles[this.isles.length - 1], to = L ? L.wx + (this.versus ? 90 : 36) + 14 * p.i : this.camX + 200, gx = Math.min(to, this.versus && L && L.wx < end.nest && end.last ? end.nest - 40 : 1e9) - this.camX, g = this.ground(this.camX + gx), gy = Math.min((g ?? 240) - 100, 170);
    p.wx = this.camX + lerp(p.bx, gx, e); p.wy = lerp(p.by, gy, e) - Math.sin(u * Math.PI) * 30;
    p.vx = clamp(L ? L.vx : 260, 240, 420); p.vy = -40; p.air = true; p.at = 0.3; p.tail = 0; p.ts = 1;
    this.look(p, dt); p.tilt = 0; p.ang = 0;
    if (p.bird <= 0) { p.bird = 0; p.inv = 0.6; p.gust = this.versus ? 1 : 3; }
  }
  fetch(p) { p.bird = CARRY; p.edge = 0; p.bx = Math.max(-30, p.wx - this.camX); p.by = clamp(p.wy, 40, 300); p.stat.birds++; p.streak = 0; this.sfx('jump'); }
  spawn(p) { p.wx = this.camX - 20; p.wy = 160; this.fetch(p); }

  // Nests, new islands, the end of a race.
  isleRound() {
    this.order.sort((a, b) => b.wx - a.wx); // (two in the same moment: the one in front was first)
    for (const q of this.isles) for (const p of this.order) {
      if (p.wx < q.nest || p.home >= q.k || p.bird) continue;
      p.home = q.k; this.burst(p.x, p.y, this.pal.yellow, 12, 100);
      const rank = this.players.filter((o) => o.home >= q.k).length - 1;
      if (this.versus) {
        const pts = ([40, 25, 15, 10][rank] || 0) * (q.last ? 2 : 1);
        this.add(pts, p); this.pop(p, '+' + pts); this.sfx('coin');
        if (q.last) { p.done = true; p.bed = rank; if (!this.finish) this.finish = 9; }
      } else {
        this.add(rank ? 3 : 5 + 5 * q.k, p); this.sfx('coin');
        if (!rank) { this.gift = lerp(36, Math.max(5, 22 - 3 * q.k), this.hard) / this.diff.speed; this.pop(p, 'MORE SUN!', this.pal.yellow); }
        if (rank === this.n - 1 && this.n > 1 && this.lead.wx < q.x1 + 200) { this.add(5); this.say('ALL TOGETHER!', 1); }
      }
    }
    const L = this.lead, q = L && this.isles.find((o) => o.k === this.level + 1);
    if (q && L.wx > q.x0 + 30) {
      this.level = q.k; this.sfx('win');
      this.say(q.last ? 'LAST ISLAND — DOUBLE POINTS!' : 'ISLAND ' + q.k, 1.4);
      if (!q.last) this.addIsle(q.k + 1, q.x1 + GAP);
    }
    if (this.isles[0].x1 + GAP + 100 < this.camX) this.isles.shift();
  }
  // Everybody gets a silly prize for what they did most of, compared with what is usual.
  bestPrizes(key) {
    const free = new Set(PRIZES), all = this.players.map((p) => ({ p, l: PRIZES.map((z) => [p[key][z[0]] / z[1], z]).sort((a, b) => b[0] - a[0]) }));
    all.sort((a, b) => b.l[0][0] - a.l[0][0]);
    for (const { p, l } of all) { const z = l.find((o) => free.has(o[1])); free.delete(z[1]); p.prize = z[1][2]; }
  }
  givePrizes() {
    this.bestPrizes('stat');
    for (const p of this.players) for (const [k] of PRIZES) { p.all[k] += p.stat[k] / 3; p.stat[k] = 0; }
    this.prizes = SHOW + 0.4; // (while everyone is over the sea and there's time to look)
  }
  finishRace(dt) {
    if (this.finish > 0 && !this.over) { this.finish -= dt; if (this.finish <= 0 || this.players.every((p) => p.done && p.rest) || (this.players.every((p) => p.done) && this.finish < 6)) this.end(true); }
    if (this.t > 220 && !this.over) this.end(true);
    this.sun = this.full * clamp(1 - this.ways(this.lead) * 0.85, 0, 1);
  }
  // how far along the whole race someone is, 0 to 1
  ways(p) { const q = p && this.isle(p.wx); return q ? clamp((q.k - 1 + clamp((p.wx - q.x0) / (q.nest - q.x0), 0, 1)) / this.rounds, 0, 1) : 0; }
  standings() {
    for (const p of this.players) for (const [k] of PRIZES) { p.all[k] += p.stat[k] / 3; p.stat[k] = 0; }
    this.bestPrizes('all');
    const rows = [...this.players].sort((a, b) => b.score - a.score);
    return this.resultFrom(rows, (p) => p.score, (p) => p.score + '  ' + p.prize); // (a row holds about 20 letters)
  }

  // The camera is a soft spring on the pack: it weighs the ones in front more, looks ahead, and zooms out for high flyers.
  view(dt, cut) {
    const act = this.players.filter((q) => !q.dead && !q.out), L = this.lead || act[0];
    if (!act.length) return;
    this.flat = clamp((this.flat || 0) + (this.nap > 0 ? dt : -dt), 0, 1); // at night all count the same
    let w = 0, x = 0, v = 0, top = 230, low = 1e9;
    for (const p of act) {
      if (!p.bird) { const k = lerp(Math.exp((p.wx - L.wx) / 170), 1, this.flat); w += k; x += p.wx * k; v += p.vx * p.ts * k; low = Math.min(low, p.wx); }
      top = Math.min(top, p.wy);
    }
    if (w) { x /= w; v /= w; } else { x = L.wx; v = L.vx; }
    this.pace += (v - this.pace) * Math.min(1, dt * (this.nap > 0 ? 6 : 1.1));
    const spread = L.wx - Math.min(low, L.wx), base = (this.n > 1 ? 0.86 : 0.96) - clamp((this.pace - 230) / 1500, 0, 0.14);
    const zw = clamp(Math.min(base, 360 / (FLOOR - (top - 58)), 640 / Math.max(1, spread * 1.12 + 330)), 0.7, 1);
    // out quickly, in again slowly: no pumping at every hop
    this.zoomV = (this.zoomV || 0) + (clamp((zw - this.zoom) * (zw < this.zoom ? 2.6 : 0.7), -0.5, 0.16) - (this.zoomV || 0)) * Math.min(1, dt * 5);
    if (cut) this.zoom = zw; else this.zoom = clamp(this.zoom + this.zoomV * dt, 0.7, 1);
    const vw = 640 / this.zoom, end = this.isles[this.isles.length - 1];
    let want = x + this.pace * 0.22 - vw * (this.n > 1 ? 0.6 : 0.37);
    if (end.last) want = Math.min(want, end.nest + 200 - vw);
    if (cut) { this.camX = want; this.camV = this.pace; }
    const err = want - this.camX, K = 1.7 * (1 + 0.6 * Math.min(1, (err / 260) ** 2)); // a soft spring that already moves at the pace of the pack
    const was = this.camX, oldY = this.camY, oz = this.zoom;
    this.camV += clamp(K * K * err + 2 * K * ((end.last && want > end.nest + 190 - vw ? 0 : this.pace) - this.camV), -480, 480) * dt;
    this.camX += this.camV * dt;
    const wy = Math.min(FLOOR - 360 / this.zoom, top - 58 - 22 / this.zoom);
    this.camY += (wy - this.camY) * (cut ? 1 : Math.min(1, dt * 7));
    const sx = (this.camX - was) * oz, sy = (this.camY - oldY) * oz; // sparks stay where they are in the world
    for (const q of this.particles) { q.x -= sx; q.y -= sy; }
    for (const q of this.pops) { q.x -= sx * 0.5; }
    for (const p of this.players) {
      p.x = (p.wx + Math.sin(p.tilt) * 11 - this.camX) * this.zoom; p.y = (p.wy - Math.cos(p.tilt) * 11 - this.camY) * this.zoom;
      if (!cut && !p.bird && !p.done && this.n > 1 && !p.dead && !p.out && p !== L && !(this.nap > 0 && this.nap < 1.3)) {
        p.edge = p.x < 18 ? p.edge + dt : 0; // half out of the picture for a while is as good as gone
        if (p.x < -8 || p.edge > 0.7) this.fetch(p);
      }
    }
  }

  // ---------- drawing ----------
  draw(g) {
    const P = this.pal, z = this.zoom, t = this.t, cx = this.camX, cy = this.camY, s = clamp(this.sun / this.full, 0, 1);
    const X = (x) => (x - cx) * z, Y = (y) => (y - cy) * z, xr = cx + 640 / z;
    const seen = this.isles.filter((q) => q.x1 > cx - 20 && q.x0 < xr + 20), here = this.isle(cx + 320 / z), C = (this.C = colours(P, here.look)), hot = clamp(Math.max(this.fever, ...this.players.map((p) => (this.versus ? p.fever * 0.5 : 0))) * 1.5, 0, 1);
    drawSky(g, C, s, t, hot);
    drawFar(g, C, cx, s);
    const mid = here.x0 - GAP / 2 - (cx + 320 / z); // half way over the sea the far hills change
    if (mid > -120 && here.k > 1) { g.alpha(clamp((mid + 120) / 240, 0, 1)); drawFar(g, colours(P, (here.k - 2) % 6), cx, s); g.alpha(1); }
    drawSea(g, C, cx, cy, z, t, s, SEA);
    for (const q of seen) {
      const D = colours(P, q.look);
      if (q.nest > cx - 100 && q.nest < xr + 100) drawNest(g, D, X(q.nest), Y(q.ground(q.nest)), t, s, z);
      drawHills(g, D, q.fn, cx, cy, z, t, s, q.nest);
      if (q.ramp && q.x1 > cx - 40 && q.ramp < xr) drawRamp(g, D, q.fn, q.x1 - 130, q.x1, cx, cy, z, t, s);
    }
    if (!this.versus) drawNight(g, C, t, s, clamp((0.5 - s) * 1.6, 0, 1));
    const list = [];
    for (const q of this.isles) if (q.x0 < xr + 50 && q.x1 + GAP + 60 > cx) for (const o of q.things) if (o.x > cx - 50 && o.x < xr + 50 && !(o.gone && t - o.at > 0.4)) list.push(o);
    const hit = (o, d) => clamp((t - o.at) / d, 0, 1) % 1;
    for (const o of list) {
      const x = X(o.x), y = Y(o.y);
      if (o.k === PUDDLE) drawPuddle(g, C, x, y, t, s, Math.atan(this.slope(o.x)), z, hit(o, 0.4));
      else if (o.k === STONE && !o.gone) drawRock(g, C, x, y, t, z, hit(o, 0.7));
      else if (o.k === FLOWER) drawFlower(g, C, x, y, t, z, hit(o, 0.4));
      else if (o.k === CLOUD) drawCloud(g, C, x, y, t, s, z, hit(o, 0.35));
      else if (o.k === RING) drawRing(g, C, x, y, t, 'back', z, hit(o, 0.4));
      else if (o.k === BALLOON) { const h = hit(o, 0.25); if (!o.gone || h) drawBalloon(g, C, x, y, t, o.i, z, h); }
    }
    for (const o of list) if (o.k === COIN && !o.gone) drawCoin(g, C, X(o.x), Y(o.y), t, z, hot > 0 && !this.versus);
    for (const p of this.players) if (p.fever > 0 && !p.out && !p.dead && !p.bird) {
      const T = p.trail, B = RAIN; B[0] = p.x; B[1] = p.y;
      for (let k = 0; k < 15; k++) { B[k * 2 + 2] = X(T[k * 2]); B[k * 2 + 3] = Y(T[k * 2 + 1]); }
      drawRainbow(g, C, B, 16, z);
    }
    for (const p of [...this.players].reverse()) if (!p.out && !p.dead) this.drawGlider(g, C, p, s);
    for (const o of list) if (o.k === RING) drawRing(g, C, X(o.x), Y(o.y), t, 'front', z, hit(o, 0.4));
    for (const p of this.players) if (!p.out && !p.dead) {
      if (p.dust < 1) drawDust(g, C, p.x, p.y + 9 * z, p.dust, s, z);
      if (p.star < 1) drawStar(g, C, p.x, p.y, p.star, p.stars, z);
      if (!p.bot && !p.bird) this.hint(g, C, p);
    }
    const tag = (text, x, y, c, size = 10) => { const w = g.textWidth(text, size, true) / 2 + 4; x = clamp(x, w + 2, 638 - w); g.rect(x - w, y - 2, w * 2, size + 5, C.black); g.text(text, x, y, { size, color: C.dark ? c : mix(c, C.white, 0.35), align: 'center', bold: true }); };
    for (const q of this.pops) if (q.t > 0 && q.x > 0 && q.x < 640) tag(q.text, q.x, clamp(q.y, this.word && Math.abs(q.x - 320) < 140 ? 80 : 46, 330), q.color);
    if (this.versus) this.drawRace(g, C); else { drawSunGauge(g, C, 246, 27, s, t); drawFeverGauge(g, C, 524, 27, this.fever > 0 ? this.fever / FEVER : this.meter, this.fever > 0, t); }
    if (this.prizes) for (const p of this.players) { // the prizes pop up along the bottom edge while the team soars
      const on = SHOW - this.prizes - p.i * 0.22, k = clamp(Math.min(on / 0.3, this.prizes / 0.25), 0, 1); if (k <= 0) continue;
      const w = g.textWidth(p.prize, 11, true) / 2, x = 334 + (p.i - (this.n - 1) / 2) * 157, y = 341 + 46 * (1 - k) - 9 * Math.sin(Math.PI * k) * (on < 1 ? 1 : 0);
      if (on < 0.7) for (let q = 0; q < 8; q++) { const a = q * 0.785 + on, d = 16 + on * 50; g.rect(x - w - 22 + Math.cos(a) * d - 2, y - 2 + Math.sin(a) * d * 0.6 - 2, 4, 4, C.rainbow[q % 6]); }
      tag(p.prize, x + 4, y - 4, p.color, 11); drawCreature(g, C, { x: x - w - 20, y: y - 2, i: p.i, color: p.color, pose: 'wave', t, s, z: 1.2 });
    }
    if (this.word) tag(this.word.text, 320, 54, P.yellow, 14);
    this.extra = this.versus ? '' : this.fever > 0 ? 'RAINBOW!' : 'NEST ' + Math.round(100 * clamp((this.lead ? this.lead.wx - here.x0 : 0) / (here.nest - here.x0), 0, 1)) + '%';
  }
  drawGlider(g, C, p, s) {
    const z = this.zoom, t = this.t, air = p.air && p.at > 0.07, v = Math.hypot(p.vx, p.vy);
    if (this.hidden(p) && !p.bird) return;
    if (p.bird) drawBird(g, C, p.x, p.y - 27 * z, t + p.i, z);
    if ((p.tail > 0.35 || p.draft > 0.5 || p.gust > 0) && !p.bird && !p.done) drawWind(g, C, p.x, p.y, t + p.i * 0.3, Math.max(p.tail, p.draft * 0.7, p.gust > 0 ? 1 : 0), z);
    let pose = 'ride', ang = p.tilt;
    if (p.bird) { pose = 'glide'; ang = 0; }
    else if (p.done && p.rest) pose = 'wave';
    else if (this.nap > 0 && !air) pose = p.rest ? 'sleep' : 'ride';
    else if (p.bonk > 0) pose = 'bonk';
    else if (p.flip > 0) { pose = 'flip'; ang = p.flip * TAU; }
    else if (air) { pose = p.dive ? 'dive' : 'glide'; ang = p.ang; }
    else if (p.dive || v > 380) { pose = 'ball'; ang = p.turn; }
    drawCreature(g, C, { x: p.x, y: p.y, i: p.i, color: p.color, pose, vx: p.vx, vy: p.vy, ang, t: t + p.i * 0.4, s, z });
  }
  // Until someone has the knack, a small label says what the button should do right now.
  hint(g, C, p) {
    if (this.nap || p.done || this.t > 150) return;
    const good = p.all.perf * 3 + p.stat.perf, box = (text, c) => {
      const w = g.textWidth(text, 11, true) / 2 + 5, y = p.y + 20;
      g.rect(p.x - w, y - 3, w * 2, 17, C.black); g.rect(p.x - w + 1.5, y - 1.5, w * 2 - 3, 14, c); g.text(text, p.x, y, { size: 11, color: C.black, align: 'center', bold: true });
    };
    if (good >= 4 || this.t > 60) { if (!p.stat.flips && !p.all.flips && p.air && p.at > 0.3 && (this.ground(p.wx) ?? SEA) - p.wy > 60 && !p.flip) box('TRY B', C.white); return; }
    if (!(p.hintT > this.t)) { p.hintT = this.t + 0.12; const s = this.slope(p.wx + p.vx * 0.22), up = p.air && (this.ground(p.wx) ?? SEA) - p.wy > 16; p.say = up ? ((diveTo(p, this, this.tol, 7) ?? 0) > 0.12 || (p.dive && (diveTo(p, this, this.tol) ?? 0) > 0.12) ? 1 : 0) : s > 0.08 ? 1 : 0; }
    if (p.say) box('HOLD A', this.pal.yellow); else if (p.dive) box('LET GO', C.white);
  }
  // The race so far: four islands with a nest at the end, and everyone's dot.
  drawRace(g, C) {
    const x = 200, w = 240, y = 34;
    g.alpha(0.75); g.rect(x - 8, y - 9, w + 26, 21, C.black); g.alpha(1);
    for (let k = 0; k < this.rounds; k++) g.rect(x + (k * w) / this.rounds + 1, y, w / this.rounds - 2, 3, k === this.rounds - 1 ? this.pal.yellow : this.pal.dim);
    g.circle(x + w + 9, y + 1, 5, C.moon); g.circle(x + w + 11, y - 1, 4, C.black);
    for (const p of [...this.players].reverse()) { const a = x + w * this.ways(p); const b = y + 1.5 + (p.i - (this.n - 1) / 2) * 4; g.circle(a, b, 4.6, C.black); g.circle(a, b, 3.4, p.color); }
  }
}
const RAIN = new Float32Array(32);

// ---------- the pictures ----------
// Plain drawing functions, colours only from the palette. drawHills, drawSea and drawRamp take world numbers
// (screen x = (wx - camX) * zoom); everything else takes screen x, y and a size z. s = sunlight, 1 afternoon .. 0 night.

const TAU = Math.PI * 2;
const hash = (n) => { n = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };

// ---------- colours ----------
const SETS = new WeakMap();
function colours(P, island = 0) {
  let all = SETS.get(P);
  if (!all) SETS.set(P, (all = []));
  const k = ((island % 6) + 6) % 6;
  if (all[k]) return all[k];
  const dark = P.mode === 'dark', land = P.land || P.green, W = '#ffffff', K = '#000000';
  const white = dark ? mix(P.fg, W, 0.6) : mix(P.bg, W, 0.8), black = dark ? mix(P.bg, K, 0.6) : mix(P.fg, K, 0.3);
  const on = (c, t) => mix(P.bg, c, t), leaf = mix(land, P.green, 0.4), brown = mix(P.orange, K, 0.55), d = dark;
  // ground, second stripe, deep, cap, bright edge, two prop colours, prop trunk
  const G = [
    [on(leaf, d ? 0.62 : 0.6), on(leaf, d ? 0.48 : 0.76), on(mix(leaf, brown, 0.6), d ? 0.42 : 0.72), mix(leaf, P.yellow, d ? 0.12 : 0.18), mix(mix(leaf, P.yellow, 0.4), W, d ? 0.25 : 0.4), leaf, P.pink, brown],
    [on(P.pink, d ? 0.44 : 0.4), on(mix(P.pink, white, 0.55), d ? 0.6 : 0.24), on(mix(P.pink, P.purple, 0.5), d ? 0.36 : 0.5), mix(white, P.pink, 0.14), white, P.cyan, P.pink, mix(white, P.orange, 0.3)],
    [on(mix(P.cyan, leaf, 0.5), d ? 0.34 : 0.46), on(mix(P.cyan, leaf, 0.5), d ? 0.24 : 0.6), on(P.purple, d ? 0.24 : 0.42), mix(on(leaf, 0.8), P.cyan, 0.3), mix(mix(leaf, P.cyan, 0.5), W, 0.35), P.orange, foe(P, ['purple', 'pink']), mix(white, P.orange, 0.2)],
    [on(mix(P.cyan, white, 0.35), d ? 0.44 : 0.4), on(mix(P.blue, white, 0.35), d ? 0.42 : 0.42), on(P.blue, d ? 0.34 : 0.45), mix(white, P.cyan, 0.08), W, mix(leaf, P.blue, 0.35), P.orange, brown],
    [on(P.orange, d ? 0.46 : 0.5), on(mix(P.orange, P.red, 0.45), d ? 0.4 : 0.5), on(brown, d ? 0.7 : 0.7), mix(P.orange, P.yellow, 0.3), mix(mix(P.orange, P.yellow, 0.6), W, 0.3), P.orange, mix(P.orange, P.red, 0.6), brown],
    [on(P.purple, d ? 0.36 : 0.36), on(P.purple, d ? 0.5 : 0.5), on(mix(P.blue, P.purple, 0.4), d ? 0.3 : 0.55), mix(on(P.purple, 0.75), P.pink, 0.2), mix(mix(P.purple, P.pink, 0.3), W, 0.5), P.purple, mix(P.purple, W, 0.4), on(leaf, 0.7)],
  ][k];
  const N = mix(P.blue, P.purple, 0.45);
  const night = dark ? mix(P.bg, shade(N, 0.4), 0.55) : shade(mix(N, P.bg, 0.12), 0.5);
  // the sky from the top down to the horizon
  const day = dark ? [on(mix(P.blue, P.cyan, 0.45), 0.4), on(mix(P.cyan, P.blue, 0.25), 0.5), on(mix(P.cyan, white, 0.45), 0.6), on(mix(mix(P.yellow, P.orange, 0.35), white, 0.35), 0.78)]
    : [on(P.cyan, 0.5), on(mix(P.cyan, white, 0.5), 0.45), on(mix(white, P.yellow, 0.25), 0.6), on(mix(P.orange, P.yellow, 0.6), 0.4)];
  const dusk = dark ? [on(mix(P.purple, P.blue, 0.4), 0.3), on(P.purple, 0.46), on(mix(P.pink, P.red, 0.3), 0.62), on(P.orange, 0.85)]
    : [on(mix(P.purple, P.blue, 0.4), 0.5), on(mix(P.purple, P.pink, 0.5), 0.5), on(mix(P.pink, P.orange, 0.6), 0.55), on(mix(P.orange, P.yellow, 0.5), 0.75)];
  const dim = dark ? [mix(P.bg, K, 0.35), on(N, 0.12), on(N, 0.22), on(mix(N, P.pink, 0.3), 0.34)]
    : [night, mix(night, N, 0.3), mix(night, mix(N, P.bg, 0.3), 0.5), mix(night, mix(P.pink, P.bg, 0.4), 0.55)];
  const C = {
    P, k, dark, white, black, G, night, sky: [dim, dusk, day], lights: [], maps: new Map(),
    sun: dark ? mix(P.yellow, P.orange, 0.1) : mix(P.yellow, white, 0.22), sunLow: mix(P.orange, P.red, 0.35), moon: mix(white, P.yellow, 0.25),
    rainbow: [P.red, P.orange, P.yellow, P.green, P.cyan, P.purple], cheek: mix(P.pink, white, 0.25),
    face: mix(white, P.orange, 0.16), foe: foe(P, ['purple', 'pink']), brown, leaf,
  };
  return (all[k] = C);
}
// Everything that the light changes: sky bands, hills, clouds, props, the outline of the creatures.
function light(C, s) {
  const q = Math.round(clamp(s, 0, 1) * 20);
  if (C.lights[q]) return C.lights[q];
  const P = C.P, v = q / 20, [ni, du, da] = C.sky, W = '#ffffff';
  const stop = (j) => (v > 0.4 ? mix(du[j], da[j], (v - 0.4) / 0.6) : mix(ni[j], du[j], v / 0.4));
  const st = [0, 1, 2, 3].map(stop), bands = [];
  for (let k = 0; k < 14; k++) { const f = (k / 13) * 3, j = Math.min(2, Math.floor(f)); bands.push(mix(st[j], st[j + 1], f - j)); }
  const warm = clamp(1 - Math.abs(v - 0.35) / 0.35, 0, 1) * 0.2, cold = clamp((0.55 - v) / 0.55, 0, 1) * (C.dark ? 0.52 : 0.5);
  const lit = (c, m = 1) => mix(mix(c, P.orange, warm * m), C.night, cold * m);
  const [a, b, deep, cap, edge, p1, p2, trunk] = C.G, hz = mix(bands[8], bands[12], 0.45);
  const L = {
    v, bands, lit, a: lit(a), b: lit(b), deep: lit(deep), deep2: lit(mix(deep, C.black, 0.3)), cap: lit(cap), capLo: lit(mix(cap, a, 0.55)), edge: lit(edge, 0.55),
    far1: mix(hz, lit(a), 0.32), far2: mix(hz, lit(b), 0.62), cloud: mix(mix(C.white, hz, 0.12), C.night, cold * 0.9), cloudLo: mix(mix(C.white, hz, 0.5), C.night, cold * 0.9),
    puff: mix(bands[4], C.white, C.dark ? 0.16 : 0.45), sun: mix(C.sunLow, C.sun, clamp((v - 0.15) / 0.5, 0, 1)),
    sea: mix(mix(P.water || mix(P.bg, P.blue, 0.4), P.cyan, C.dark ? 0.34 : 0.15), hz, 0.1 + warm), stars: clamp((0.5 - v) / 0.4, 0, 1), lamps: clamp((0.75 - v) / 0.35, 0.15, 1),
    // creatures keep a dark outline, and get a pale one on the dark nights of a light theme
    outline: !C.dark && v < 0.3 ? mix(C.white, C.night, 0.15) : C.black,
  };
  L.seaHi = mix(L.sea, C.white, 0.45); L.seaLo = mix(L.sea, C.night, 0.35);
  if (cold) { L.sea = mix(L.sea, C.night, cold * 0.8); L.seaLo = mix(L.seaLo, C.night, cold * 0.8); }
  // scenery is a little faded into the hill behind it, so it never looks like something to touch
  const far = (c, t = 0.22) => lit(mix(c, a, t));
  L.map = { b: far(p1), h: far(mix(p1, W, 0.35)), s: far(mix(p1, C.black, 0.35)), q: far(p2), Q: far(mix(p2, W, 0.4)), z: far(mix(p2, C.black, 0.35)), t: far(trunk, 0.1), T: far(mix(trunk, C.black, 0.3), 0.1), w: far(C.white, 0.12), k: far(C.black, 0.2), y: mix(P.yellow, lit(P.yellow), 0.5), o: far(P.orange, 0.1), g: far(C.leaf, 0.1), G: far(mix(C.leaf, C.black, 0.35), 0.1) };
  return (C.lights[q] = L);
}

// ---------- sprites ----------
const paste = (w, h, ...parts) => {
  const m = Array.from({ length: h }, () => new Array(w).fill('.'));
  for (const [rows, x, y] of parts) rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && m[y + j] && x + i >= 0 && x + i < w) m[y + j][x + i] = ch; }));
  return m.map((r) => r.join(''));
};
// A lit round shape: h where the light falls, s in the shade, b between.
const blob = (w, h, hi = 'h', mid = 'b', lo = 's') => Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => {
  const x = ((i + 0.5) / w) * 2 - 1, y = ((j + 0.5) / h) * 2 - 1, r = x * x + y * y, l = x * 0.45 + y * 0.8;
  return r > 1.02 ? '.' : l < -0.42 ? hi : l > 0.4 ? lo : mid;
}).join(''));

// The creature: a round ball of fluff with a cream face. b body, h light, s shade, m inside of ears and flaps,
// f face, e eye, n nose, k cheek, c and w the scarf.
const RIDE = ['...bbbbb...', '.bbhhhbbbb.', '.bhhbbbbbb.', 'bbhbbfffffb', 'bbbbfefffef', 'bbbbfefffef', 'bbbbkffnffk', 'bccccfffffc', '.cwwcccccc.', '.sbbbbbbbs.', '...ss.ss...'];
const BALL = ['...bbbbb...', '.bbhhhbbbb.', '.bhhbbbbfb.', 'bhhbbbffeff', 'bhbbbbffeff', 'bbbbbbkfffn', 'bbbccccffeb', 'cbccwwcccfb', '.ccwbbbbcc.', '.ssbbbbbss.', '...sssss...'];
const DIVE = ['....bbbbbb...', '..bbhhhbbbbb.', '.bbhhbbbffff.', 'bbbbbbbfeefff', 'bbbbbbbffeefn', '.bbbbckffffk.', '..scwwccccc..', '....sssbbb...'];
const GLIDE = ['b.................b', 'bbb...bbbbbbb...bbb', 'bmmbbbhhhbbbbbbbmmb', '.bmmmbhhbbfffffbmb.', '.bmmmbbbbfefffefmb.', '..bmmmbbbfefffefm..', '...bmmbbbkffnffkb..', '....bmcccccffccb...', '.....scwwccccss....', '......bb.ss.bb.....'];
const BONK = ['...bbbbb...', '.bbhhhbbbb.', '.bhhbbbbbb.', 'bbffffffffb', 'bfefffffefb', 'bffefffeffb', 'bfefffffefb', 'bkfffnfffkb', '.cwwcccccc.', '.sbbbbbbbs.', '...ss.ss...'];
const SLEEP = ['....bbbbb....', '..bbhhhbbbb..', '.bbhhbbbbbbb.', '.bhhbbbbbbbb.', 'bbhbbbfffffbb', 'bbbbbfffffffb', 'bmbbbfeeffeef', 'bmmbbkfffnffk', 'cwwccccfffccc', '.sssssssssss.'];
const WAVE = ['...bbbbb...', '.bbhhhbbbb.', '.bhhbbbbbb.', 'bbfffffffbb', 'bffefffeffb', 'bffefffeffb', 'bkffnnnffkb', '.cwwfnfccc.', '.bbccccccb.', '.bbffffbbs.', '..bb...bb..'];
const ARM1 = ['..ff', '..bb', '.bb.', 'bb..'], ARM2 = ['ff.', 'bb.', 'bb.', 'bb.'];
const apart = (rows) => rows.map((r) => r.slice(0, 7) + '...' + r.slice(7)); // long ears for the poses that face you
// ears for each seat: round, pointed, long and floppy, a curl
const EARS = [
  { up: ['.bb...bb.', 'bmmb.bmmb', 'bmmb.bmmb', '.bb...bb.'], back: ['.bb.', 'bmmb', 'bmmb', '.bb.'] },
  { up: ['b......b.', 'bb....bb.', 'bmb..bmb.', 'bmmb.bmmb'], back: ['bb...', 'bmbb.', '.bmmb', '..bbb'] },
  { up: ['..bbb.....bbb..', '.sbbbb...bbbbs.', 'sbbmbs....sbmbs', 'sbmmbs.....sbms', 'sbmmbs......ss.', 'sbbmbs.........', '.sbbs..........', '..ss...........'], back: ['.bbbb..', 'bbmmmbb', '..bbbbb'] },
  { up: ['...bbb...', '..b...b..', '..b.b.b..', '...bb.b..', '.....b...', '....b....'], back: ['.bb..', 'b..b.', '.b.b.', '...b.'] },
];
const POSES = EARS.map((e, i) => {
  // the long ears hang in front of the body, the others stand behind it
  const lop = i === 2, S = (body, x, y, ears, ex, ey, ...more) => paste(23, 21, [ears, ex, ey], [body, x, y], ...more);
  const top = (body, x, y, ...m) => (lop ? paste(23, 21, [body, x, y], body === RIDE ? [e.up, x - 2, y - 1] : [apart(e.up), x - 4, y - 1], ...m) : S(body, x, y, e.up, x + 1, y - (i === 3 ? 5 : 3), ...m));
  return {
    ride: top(RIDE, 6, 5), bonk: top(BONK, 6, 5), glide: lop ? paste(23, 21, [GLIDE, 2, 5], [e.up, 5, 3]) : S(GLIDE, 2, 5, e.up, 8, i === 3 ? 1 : 2),
    ball: S(BALL, 6, 5, e.back, 5, 3), dive: S(DIVE, 5, 6, e.back, i === 2 ? 1 : 4, 4), sleep: S(SLEEP, 5, 6, e.back, 6, i === 2 ? 5 : 4),
    wave: [top(WAVE, 6, 5, [ARM1, 16, 9]), top(WAVE, 6, 5, [ARM2, 17, 9])],
  };
});
// Like g.pix, but with no hairlines when a sprite turns, breathes or sits between two pixels: the whole shape is
// laid down first in its commonest colour, a little oversize, and the other colours go on top.
const packs = new WeakMap();
function pack(rows) {
  const w = rows[0].length, h = rows.length, at = (i, j) => (rows[j] && rows[j][i] && rows[j][i] !== '.' ? rows[j][i] : ''), k = { w, h, edge: [], body: [], runs: [], base: '' }, n = {};
  for (const ch of rows.join('')) if (ch !== '.') n[ch] = (n[ch] || 0) + 1;
  k.base = Object.keys(n).reduce((a, b) => (n[b] > n[a] ? b : a));
  const scan = (list, test) => { for (let j = -1; j <= h; j++) for (let i = -1; i <= w;) { const v = test(i, j); let q = 1; while (i + q <= w && test(i + q, j) === v) q++; if (v) list.push([i, j, q, v]); i += q; } };
  scan(k.edge, (i, j) => !at(i, j) && !!(at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)));
  scan(k.body, (i, j) => !!at(i, j)); scan(k.runs, (i, j) => (at(i, j) === k.base ? '' : at(i, j)));
  packs.set(rows, k); return k;
}
function stamp(g, rows, x, y, px, m, foot = false, flip = false) {
  const k = packs.get(rows) || pack(rows), c = g.ctx, w = k.w, ox = x - (w * px) / 2, oy = foot ? y - k.h * px : y - (k.h * px) / 2, e = 0.45;
  if (m.outline) { c.fillStyle = m.outline; for (const [i, j, n] of k.edge) c.fillRect(ox + (flip ? w - i - n : i) * px - e / 2, oy + j * px - e / 2, n * px + e, px + e); }
  let last = k.base; c.fillStyle = m[last];
  for (const [i, j, n] of k.body) c.fillRect(ox + (flip ? w - i - n : i) * px - e / 2, oy + j * px - e / 2, n * px + e, px + e);
  for (const [i, j, n, ch] of k.runs) { if (ch !== last) { c.fillStyle = m[ch]; last = ch; } c.fillRect(ox + (flip ? w - i - n : i) * px, oy + j * px, n * px + e / 2, px + e / 2); }
}
const ZED = ['wwww', '..w.', '.w..', 'wwww'];
const STAR = ['....y....', '....y....', '...yyy...', 'yyyywyyyy', '.yywwwyy.', '..yywyy..', '..yyyyy..', '.yyy.yyy.', '.y.....y.'];
const BIRD = [
  ['..ww..............', '..wwww............', '...wwwww..........', '....wwwwww..www...', 'g....wwwwwwwwwww..', 'ggwwwwwwwwwwwwdwoo', '.ggwwwwwwwwwwwwko.', '...gwwwwwwwwwww...', '.....gggwwwww.....', '........o..o......'],
  ['..................', '..................', '............www...', 'g....wwwwwwwwwww..', 'ggwwwwwwwwwwwwdwoo', '.ggggggwwwwwwwwko.', '..gwwwggwwwwwww...', '..wwwwwggwwww.....', '.wwwww..o..o......', '.www..............'],
];
const ROCK = [['.....sssss....', '...sshhhsss...', '..shhhsssssss.', '.shhssssssssd.', '.shssssssssddd', 'sssseessseesdd', 'sssssssssssddd', 'ssssssmmsssddd', 'sddsssssssdddd', '.dddddddddddd.'],
  ['.....sssss....', '...sshhhsss...', '..shhhsssssss.', '.shhesssssesd.', '.shsweeseewddd', 'ssssweseewssdd', 'ssssssssssdddd', 'sssssmmmmssddd', 'sddssmsssmdddd', '.dddddddddddd.']];
const PETAL = ['....pp...pp....', '...pppp.pppp...', '.ppppyyyyypppp.', 'pppyyyoooyyyppp', 'pppyyoooooyyppp', '.ppppyyyyypppp.', '..PPPPPPPPPPP..'];
// scenery, two or three kinds for each island (letters: see L.map)
const trunk = (n, w = 2) => Array.from({ length: n }, () => 't'.repeat(w - 1) + 'T');
const PROPS = [
  [paste(16, 24, [trunk(11, 3), 7, 13], [blob(16, 15), 0, 0], [['Q..', '...', '...'], 4, 5], [['q'], 11, 4], [['q'], 6, 9], [['q'], 12, 9]), paste(15, 8, [blob(9, 8), 0, 1], [blob(8, 6), 7, 2], [['q'], 3, 3], [['q'], 10, 4], [['q'], 6, 5]), ['.q.....w.', 'qyq...wyw', '.q..q..w.', '.g.qyq.g.', '.g..q..g.', '.gg.g.gg.', '..g.g.g..']],
  [paste(11, 23, [Array(13).fill('w'), 5, 10], [['..QQQQQQQ..', '.QqqqqqqqQ.', 'QqqwwwwwqqQ', 'QqwqqqqqwqQ', 'QqwqwwwqwqQ', 'QqwqwqwqwqQ', 'QqwqwqqqwqQ', 'QqwqwwwwqqQ', 'QqqwqqqqqqQ', '.QqqqqqqqQ.', '..QQQQQQQ..'], 0, 0]), paste(16, 8, [blob(8, 7, 'h', 'b', 's'), 0, 1], [blob(9, 8, 'Q', 'q', 'z'), 7, 0], [['w'], 2, 3], [['w'], 5, 5], [['w'], 10, 2], [['w'], 13, 4]), ['.wwqq..', 'wwqqqw.', 'qq..www', 'qw...qq', 'ww...qq', '.....ww', '.....qw', '.....qq', '.....ww', '.....wq', '.....qq', '.....ww', '.....qw']],
  [paste(17, 17, [['.tttT', '.tttT', '.tttT', '.ttTT', 'tttTT', 'tttTT', 'ttttT'], 6, 10], [['.....bbbbbbb.....', '...bhhhbbbbbbb...', '..bhhwwbbbbwbbb..', '.bhhbwwbbbbbbbbs.', '.bhbbbbbbwwbbbbs.', 'bbbbbbbbbwwbbbbss', 'bbwbbbbbbbbbbwbss', 'bbbbbbwbbbbbbbbss', 'sssssssssssssssss', '.TT.TT.TT.TT.TT..'], 0, 0]), ['...qqqq......', '..qQqwqq.....', '.qQqqqqqz.bb.', '.zzzzzzzzbhbb', '....tT..bbbwb', '....tT..ssssb', '....tT....tT.', '....tT....tT.'], ['g......g..g', 'gg..g.gg.gg', '.gg.g.g.gg.', 'g.gggggg..g', '.gggGGggg..', '..gGGGGg...']],
  [['.......w.......', '......www......', '.....wwwbb.....', '.....wbbbs.....', '....wwwwbbs....', '...wwwbbbbss...', '....bbbbbs.....', '...wwwwbbbs....', '..wwwwbbbbbs...', '.wwwbbbbbbbss..', '...bbbbbbbs....', '..wwwwwbbbbs...', '.wwwwbbbbbbbs..', 'wwwbbbbbbbbbbss', '.sssssssssssss.', '......tT.......', '......tT.......', '......tT.......'], ['...qqqq....', '..kkkkkk...', '..wwwwww...', '.wwkwwkww..', '.wwwwoooo..', '..wwwwww...', '.qqqqqqqq..', 'wwwwwwqww..', 'wwwkwwqwww.', 'wwwwwwwwww.', 'wwwkwwwwww.', '.wwwwwwww..'], ['..........', '...wwww...', '.wwwwwwww.', 'wwwwwwwwww']],
  [paste(16, 24, [trunk(11, 3), 7, 13], [blob(16, 15), 0, 0], [['q'], 4, 7], [['q'], 10, 3], [['qq'], 9, 8], [['q'], 5, 11], [['h'], 11, 11], [['tt', '.t'], 5, 13]), ['.....gg....', '....gg.....', '..hohooho..', '.hoobooboo.', 'hoobooobooo', 'hoobooobooo', 'ooobooobooz', '.oobooobozz', '..zzzzzzz..'], paste(12, 7, [blob(12, 8, 'Q', 'q', 'z'), 0, 0], [['b'], 3, 3], [['h'], 7, 2], [['b'], 8, 5])],
  [['.Q...q...Q..', 'QbQ.QbQ.QbQ.', 'qbq.bbQ.bbq.', 'QbbqbbbqbbQ.', 'bbq.bbQ.bbq.', '.bs.qbs.bs..', '.t...t..t..t', '.tt..t..t.tt', '..t.tt.tt.t.', '..tt.t.t.tt.', '...ttttttt..'], ['..kkk...', '.kyyyk..', '.kywyk..', '.kyyyk..', '..kkk...', '...k....', '...k....', '...k....', '...k....', '...k....', '...k....', '...k....', '..kkk...'], ['...........', '..Q..q..Q..', '.bbQ.bQ.bQ.', '.qb.bb.bbq.', '..t..t..t..', '..tt.t.tt..']],
];
const PROP_PX = 2.2;

// ---------- sky ----------
const starPath = (c, part, t) => { c.beginPath(); for (let k = part; k < 45; k += 3) { const b = k % 5 === 0 ? 2 : 1.4; c.rect(hash(k * 7 + 1) * 640, 26 + hash(k * 13 + 5) * 170, b, b); } c.fill(); };
function drawSky(g, C, s, t, fever = 0) {
  const L = light(C, s), c = g.ctx, P = C.P;
  for (let k = 0; k < 14; k++) g.rect(0, 22 + k * 18, 640, k === 13 ? 104 : 18.5, L.bands[k]);
  if (L.stars > 0) {
    c.fillStyle = C.white;
    for (let k = 0; k < 3; k++) { g.alpha(L.stars * (0.6 + 0.4 * Math.sin(t * 1.6 + k * 2.1))); starPath(c, k, t); }
    // the moon, a crescent with a sleepy eye, climbs as the sun goes down
    const mx = 128, my = 150 - 78 * L.stars;
    g.alpha(L.stars * 0.14); g.circle(mx, my, 34, C.moon); g.alpha(L.stars);
    c.fillStyle = C.moon; c.beginPath(); c.arc(mx, my, 20, 0.335, 4.772); c.arc(mx + 9, my - 6, 16, 4.203, 0.904, true); c.closePath(); c.fill();
    g.rect(mx - 14, my + 3, 5, 1.6, C.night); g.rect(mx - 9, my + 10, 4, 1.6, C.night);
    g.alpha(1);
  }
  if (fever > 0) rays(g, C, t, fever);
  // the sun: big, low, with bands of haze across it; its eyes grow heavy
  const sx = 452, sy = lerp(292, 92, Math.pow(clamp(s, 0, 1), 0.75)), R = 38;
  if (s > 0.02) {
    g.alpha(C.dark ? 0.13 : 0.22); g.circle(sx, sy, R + 44, L.sun); g.circle(sx, sy, R + 24, L.sun); g.circle(sx, sy, R + 9, L.sun); g.alpha(1);
    g.circle(sx, sy, R, L.sun);
    const ink = mix(L.sun, C.black, 0.62), nod = s < 0.45 ? 0 : s < 0.7 ? 1 : 2, blink = t % 4 < 0.14;
    for (const e of [-1, 1]) {
      if (nod === 0 || blink) g.rect(sx + e * 13 - 4, sy - 2, 8, 2, ink);
      else { g.rect(sx + e * 13 - 2.5, sy - 8 + (nod === 1 ? 4 : 0), 5, nod === 1 ? 5 : 9, ink); if (nod === 1) g.rect(sx + e * 13 - 4, sy - 4, 8, 2, ink); }
    }
    g.alpha(0.5); g.rect(sx - 25, sy + 5, 8, 4, C.sunLow); g.rect(sx + 17, sy + 5, 8, 4, C.sunLow); g.alpha(1);
    if (nod) { g.rect(sx - 5, sy + 7, 10, 2, ink); g.rect(sx - 7, sy + 5, 2, 2, ink); g.rect(sx + 5, sy + 5, 2, 2, ink); } else g.circle(sx, sy + 9, 2.5 + Math.sin(t * 2), ink);
    for (let k = 0; k < 4; k++) { const y = sy + 14 + k * 6.5, w = Math.sqrt(Math.max(0, R * R - (y - sy) * (y - sy))); g.rect(sx - w - 1, y, w * 2 + 2, 1.2 + k * 0.8, L.bands[clamp(Math.floor((y - 22) / 18), 0, 13)]); }
  }
  // thin far clouds
  c.fillStyle = L.puff; c.beginPath();
  for (let k = 0; k < 5; k++) { const x = ((k * 171 + t * (2 + (k % 3))) % 760) - 60, y = 46 + ((k * 47) % 120), w = 46 + (k % 3) * 22; c.rect(x, y, w, 5); c.rect(x + 12, y - 4, w - 30, 4); c.rect(x - 14, y + 5, w + 8, 3); }
  c.fill();
}
// Rays that turn slowly behind the hills while the fever lasts.
function rays(g, C, t, k) {
  const c = g.ctx, n = 10;
  for (let q = 0; q < 2; q++) {
    g.alpha(k * (C.dark ? 0.15 : 0.3)); c.fillStyle = mix(C.rainbow[(Math.floor(t * 3) + q * 3) % 6], C.white, C.dark ? 0 : 0.6); c.beginPath();
    for (let j = q; j < n; j += 2) { const a = (j / n) * TAU + t * 0.25; c.moveTo(452, 175); c.lineTo(452 + Math.cos(a) * 640, 175 + Math.sin(a) * 640); c.lineTo(452 + Math.cos(a + 0.34) * 640, 175 + Math.sin(a + 0.34) * 640); }
    c.fill();
  }
  g.alpha(1);
}
// Two far ranges. Their shapes tell the island: round trees, lollipops, toadstools, firs, bare hills with stooks, cypresses.
function drawFar(g, C, camX, s) {
  const L = light(C, s), c = g.ctx;
  for (let q = 0; q < 2; q++) {
    const off = camX * (q ? 0.28 : 0.12), base = q ? 268 : 236, amp = q ? 26 : 34, at = (x) => base - Math.sin(x * (q ? 0.0091 : 0.0067) + q * 2) * amp - Math.sin(x * 0.0173 + q) * amp * 0.35;
    c.fillStyle = q ? L.far2 : L.far1; c.beginPath(); c.moveTo(0, 360);
    for (let x = 0; x <= 640; x += 16) c.lineTo(x, at(x + off));
    c.lineTo(640, 360); c.closePath(); c.fill();
    const gap = q ? 74 : 52, z = q ? 1 : 0.65; c.beginPath();
    for (let n = Math.floor(off / gap) - 1; n < (off + 640) / gap + 1; n++) {
      const r = hash(n * 31 + q * 977 + C.k), wx = n * gap + r * gap * 0.6, x = wx - off, y = at(wx) + 3, h = (22 + r * 16) * z;
      if (r > 0.86) continue;
      if (C.k === 0 || C.k === 4) { c.rect(x - 2 * z, y - h, 4 * z, h); c.moveTo(x + 11 * z, y - h); c.arc(x, y - h, 11 * z, 0, TAU); }
      else if (C.k === 1) { c.rect(x - 1.5 * z, y - h * 1.3, 3 * z, h * 1.3); c.moveTo(x + 9 * z, y - h * 1.3); c.arc(x, y - h * 1.3, 9 * z, 0, TAU); }
      else if (C.k === 2) { c.rect(x - 4 * z, y - h, 8 * z, h); c.moveTo(x - 17 * z, y - h); c.arc(x, y - h, 17 * z, Math.PI, 0); c.closePath(); }
      else if (C.k === 3) { c.moveTo(x - 12 * z, y); c.lineTo(x, y - h * 1.5); c.lineTo(x + 12 * z, y); c.closePath(); }
      else { c.moveTo(x - 6 * z, y); c.lineTo(x - 4 * z, y - h); c.lineTo(x, y - h * 1.7); c.lineTo(x + 4 * z, y - h); c.lineTo(x + 6 * z, y); c.closePath(); }
    }
    c.fill();
  }
}

// ---------- sea, hills, ramp ----------
function drawSea(g, C, camX, camY, zoom, t, s, seaY) {
  const L = light(C, s), c = g.ctx, y = (seaY - camY) * zoom;
  if (y > 360) return;
  g.rect(0, y, 640, 360 - y, L.sea); g.rect(0, y + 34 * zoom, 640, 360, L.seaLo);
  // wave crests in two rows, then the sun's path of light
  for (let q = 0; q < 2; q++) {
    const gap = (q ? 46 : 32) * zoom, off = (camX * zoom * (q ? 1 : 0.7) + t * (q ? 14 : 8)) % gap; c.fillStyle = q ? L.sea : L.seaHi; c.beginPath();
    for (let x = -off; x < 640; x += gap) { const yy = y + (q ? 34 * zoom : 0) + Math.sin(t * 2 + x * 0.03) * 1.5; if (q) { c.rect(x, yy - 3, gap * 0.55, 3.5); c.rect(x + 5, yy - 5, gap * 0.28, 2); } else { c.rect(x, yy, gap * 0.6, 2); c.rect(x + gap * 0.6, yy + 2, gap * 0.4, 2); } }
    c.fill();
  }
  c.fillStyle = L.sun; g.alpha(s > 0.05 ? 0.75 : 0.2); c.beginPath();
  for (let k = 0; k < 9; k++) { const w = 58 - k * 4 + Math.sin(t * 3 + k * 1.7) * 14; c.rect(452 - w / 2 + Math.sin(t * 1.3 + k) * 5, y + 5 + k * 7, w, 2); }
  c.fill(); g.alpha(1);
}
const STEP = 10, HX = new Float32Array(160), HY = new Float32Array(160), CUT = new Uint8Array(160);
let HN = 0;
// Sample the ground once per picture: screen points, CUT = a new piece starts here (after a gap).
function sample(f, camX, camY, zoom) {
  HN = 0;
  let last = null, lx = 0;
  const put = (x, y, cut) => { if (HN < 160) { HX[HN] = (x - camX) * zoom; HY[HN] = (y - camY) * zoom; CUT[HN++] = cut; } };
  const edge = (a, b) => { for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (f(m) == null) b = m; else a = m; } return a; }; // a is ground, b is not
  for (let x = Math.floor(camX / STEP) * STEP - STEP; x <= camX + 640 / zoom + STEP; x += STEP) {
    const y = f(x);
    if (y != null) { if (last == null && HN + lx !== 0) { const e = edge(x, x - STEP); put(e, f(e), 1); put(x, y, 0); } else put(x, y, HN === 0 ? 1 : 0); }
    else if (last != null) { const e = edge(x - STEP, x); put(e, f(e), 0); }
    last = y; lx = 1;
  }
}
// The ground from `d` px under its edge down to the bottom of the picture.
function ground(c, d) {
  c.beginPath();
  for (let k = 0; k < HN; k++) {
    if (CUT[k]) { if (k) c.lineTo(HX[k - 1], 362); c.moveTo(HX[k], 362); }
    c.lineTo(HX[k], HY[k] + d);
  }
  if (HN) c.lineTo(HX[HN - 1], 362);
  c.fill();
}
function edgeLine(c, d) { c.beginPath(); for (let k = 0; k < HN; k++) CUT[k] ? c.moveTo(HX[k], HY[k] + d) : c.lineTo(HX[k], HY[k] + d); c.stroke(); }
function drawHills(g, C, f, camX, camY, zoom, t, s, nest = -1e9) {
  const L = light(C, s), c = g.ctx, z = zoom, k = C.k, X = (x) => (x - camX) * z, Y = (y) => (y - camY) * z, xr = camX + 640 / z;
  sample(f, camX, camY, z);
  // scenery stands behind the edge
  for (let n = Math.floor((camX - 80) / 96); n * 96 < xr + 40; n++) {
    const r = hash(n * 17 + k * 401), x = n * 96 + r * 80, y = f(x);
    if (r > 0.88 || Math.abs(x - nest) < 74 || y == null || f(x - 24) == null || f(x + 24) == null) continue;
    const v = hash(n * 5 + 3), kind = v < 0.4 ? 0 : v < 0.68 ? 1 : 2;
    const drop = Math.max(Math.abs(f(x - 4) - y), Math.abs(f(x + 4) - y)) * (kind ? 1.6 : 1);
    stamp(g, PROPS[k][kind], X(x), Y(y + 2 + drop), PROP_PX * z, L.map, true, (v * 10) % 1 > 0.5);
  }
  c.fillStyle = L.a; ground(c, 0);
  // the pattern: each island has its own, and all of them lean along the slope
  c.fillStyle = L.b;
  if (k === 0 || k === 1 || k === 5) { // stripes: mown grass, candy, ploughed rows
    const gap = k === 5 ? 34 : k ? 60 : 84, w = k === 5 ? 15 : gap / 2, lean = k === 1 ? 46 : k ? -10 : 22, deep = k === 0 ? 64 : k === 1 ? 150 : 96;
    c.beginPath();
    for (let n = Math.floor((camX - 60) / gap); n * gap < xr + 60; n++) {
      const x = n * gap, y0 = f(x), y1 = f(x + w / 2), y2 = f(x + w), b0 = f(x - lean) ?? y0, b2 = f(x + w - lean) ?? y2;
      if (y0 == null || y2 == null || y1 == null || f(x - lean) == null || f(x + w - lean) == null) continue;
      c.moveTo(X(x), Y(y0)); c.lineTo(X(x + w / 2), Y(y1)); c.lineTo(X(x + w), Y(y2)); c.lineTo(X(x + w - lean), Y(b2 + deep)); c.lineTo(X(x - lean), Y(b0 + deep)); c.closePath();
    }
    c.fill();
  } else if (k === 2) { // big spots
    c.beginPath();
    for (let n = Math.floor(camX / 34) - 1; n * 34 < xr + 34; n++) { const x = n * 34, y = f(x); if (y == null || f(x - 14) == null || f(x + 14) == null) continue; const yy = Y(y + (n & 1 ? 26 : 47)), r = (n & 1 ? 9 : 6) * z; c.moveTo(X(x) + r, yy); c.arc(X(x), yy, r, 0, TAU); }
    c.fill();
  } else { // zigzag: ice, or a knitted autumn pattern
    const gap = k === 3 ? 48 : 36, h = k === 3 ? 22 : 16;
    for (let row = 0; row < (k === 3 ? 1 : 2); row++) {
      c.beginPath();
      for (let n = Math.floor(camX / gap) - 1; n * gap < xr + gap; n++) { const x = n * gap, a = f(x), m = f(x + gap / 2), b = f(x + gap), d = 22 + row * 30; if (a == null || b == null || m == null) continue; c.moveTo(X(x), Y(a + d)); c.lineTo(X(x + gap / 2), Y(m + d + h)); c.lineTo(X(x + gap), Y(b + d)); c.lineTo(X(x + gap), Y(b + d + 11)); c.lineTo(X(x + gap / 2), Y(m + d + h + 11)); c.lineTo(X(x), Y(a + d + 11)); c.closePath(); }
      c.fill();
    }
  }
  // deeper layers, like a cake
  const d1 = [64, 92, 68, 70, 86, 80][k];
  c.fillStyle = L.deep; ground(c, d1 * z);
  c.fillStyle = L.deep2; ground(c, (d1 + 46) * z);
  c.strokeStyle = L.b; c.lineWidth = 3 * z; edgeLine(c, (d1 + 16) * z);
  // pebbles, sprinkles, sparkles
  c.fillStyle = k === 1 || k === 3 ? L.cap : L.a; c.beginPath();
  for (let n = Math.floor(camX / 29); n * 29 < xr; n++) { const x = n * 29 + 8, y = f(x), r = hash(n * 3 + 11); if (y == null) continue; const w = (k === 1 ? 7 : 4) * z; c.rect(X(x), Y(y + d1 + 26 + r * 60), w, (k === 1 ? 2.5 : 3) * z); }
  c.fill();
  // the cap, with a scalloped lower edge
  const cap = [7, 11, 7, 14, 7, 7][k], wave = [5, 8, 6, 8, 5, 5][k];
  c.fillStyle = L.capLo; c.beginPath(); lip(c, cap + 3, wave, camX, z); c.fill();
  c.fillStyle = L.cap; c.beginPath(); lip(c, cap, wave, camX, z); c.fill();
  // cliffs over the sea: the turf hangs over, a lit or a shaded side
  for (let j = 0; j < HN; j++) {
    const left = CUT[j] && HX[j] > 0, right = j === HN - 1 ? HX[j] < 630 : CUT[j + 1];
    if (!left && !right) continue;
    const a = HX[j], b = HY[j], d = (left ? -1 : 1) * z;
    // it widens toward the water in steps of rock, so that it doesn't look sawn off
    for (let q = 0; q < 4; q++) { const w = [5, 11, 18, 30][q], y = b + [36, 58, 76, 94][q] * z, x = d > 0 ? a - 1 : a - w * z; g.rect(x, y, w * z + 1, 360 - y, q & 1 ? L.deep2 : L.deep); g.rect(x, y, w * z + 1, 2.5 * z, L.b); }
    g.rect(left ? a : a - 7 * z, b + 8 * z, 7 * z, 360, left ? L.b : L.deep2); g.rect(left ? a + 7 * z : a - 11 * z, b + 34 * z, 4 * z, 18 * z, left ? L.b : L.deep2);
    g.rect(a - 4 * z, b, 8 * z, (cap + 8) * z, L.cap); g.rect(a - (left ? 3 : 1) * z, b + (cap + 7) * z, 4 * z, 5 * z, L.cap); g.rect(a - 4 * z, b - 1, 8 * z, 2.5, L.edge);
  }
  c.strokeStyle = L.edge; c.lineWidth = 2.5; c.lineJoin = 'round'; edgeLine(c, 1);
  // tufts of grass (or icing beads, snow lumps, fallen leaves) along the edge
  c.fillStyle = k === 4 ? L.map.q : k === 5 ? L.map.Q : L.edge; c.beginPath();
  for (let n = Math.floor(camX / 22); n * 22 < xr; n++) {
    const r = hash(n * 7 + 77), x = n * 22 + r * 14, y = f(x); if (y == null || r < 0.25) continue;
    if (n % 14 === 0) { c.fill(); c.beginPath(); }
    const a = X(x), b = Y(y), w = Math.sin(t * 2 + n) * 0.8 * z;
    if (k === 1 || k === 3) c.rect(a, b - 3 * z, (6 + r * 6) * z, 4 * z);
    else if (k === 4) { c.rect(a, b - 3 * z, 5 * z, 3 * z); c.rect(a + 2 * z, b - 5 * z, 3 * z, 3 * z); }
    else { c.rect(a + w, b - 7 * z, 2 * z, 8 * z); c.rect(a - 4 * z, b - 4 * z, 2 * z, 5 * z); c.rect(a + 4 * z, b - 5 * z, 2 * z, 6 * z); }
  }
  c.fill();
}
function lip(c, d, wave, camX, z) {
  let from = 0;
  for (let k = 0; k <= HN; k++) if (k === HN || (CUT[k] && k)) {
    for (let j = from; j < k; j++) j === from ? c.moveTo(HX[j], HY[j]) : c.lineTo(HX[j], HY[j]);
    for (let j = k - 1; j >= from; j--) { const n = Math.round((HX[j] / z + camX) / STEP); c.lineTo(HX[j], HY[j] + (d + wave * [0, 0.75, 1, 0.75][((n % 4) + 4) % 4]) * z); }
    c.closePath(); from = k;
  }
}
// The launch ramp: planks laid along the ground, running arrows, two flags at the lip.
function drawRamp(g, C, f, x0, x1, camX, camY, zoom, t, s) {
  const L = light(C, s), c = g.ctx, X = (x) => (x - camX) * zoom, Y = (y) => (y - camY) * zoom, n = 10, P = C.P, wood = L.lit(mix(C.brown, P.orange, 0.45), 0.6);
  if (X(x1) < -40 || X(x0) > 680) return;
  const strip = (a, b, d, h) => { c.beginPath(); for (let k = 0; k <= n; k++) { const x = lerp(a, b, k / n); c.lineTo(X(x), Y((f(x) ?? f(x1 - 1)) + d)); } for (let k = n; k >= 0; k--) { const x = lerp(a, b, k / n); c.lineTo(X(x), Y((f(x) ?? f(x1 - 1)) + d + h)); } c.closePath(); c.fill(); };
  const e = x1 - 0.5;
  c.fillStyle = C.black; strip(x0 - 2, e, -3, 17); c.fillStyle = wood; strip(x0, e - 2, -1, 13); c.fillStyle = mix(wood, C.white, 0.4); strip(x0, e - 2, -1, 3);
  for (let k = 0; k < 4; k++) {
    const q = (k / 4 + t * 0.9) % 1, x = lerp(x0 + 8, e - 14, q), y = f(x), y2 = f(x + 7); if (y == null || y2 == null) continue;
    g.alpha(Math.min(1, q * 5, (1 - q) * 5)); c.fillStyle = P.yellow; c.beginPath(); c.moveTo(X(x), Y(y + 3)); c.lineTo(X(x + 5), Y(y + 3)); c.lineTo(X(x + 10), Y(y2 + 6.5)); c.lineTo(X(x + 5), Y(y + 11)); c.lineTo(X(x), Y(y + 11)); c.lineTo(X(x + 5), Y(y2 + 6.5)); c.fill();
  }
  g.alpha(1);
  for (const [x, col] of [[x0 + 4, P.orange], [e - 5, P.pink]]) {
    const a = X(x), b = Y(f(x) - 2), h = 34 * zoom, w = Math.sin(t * 7 + x) * 2;
    g.rect(a - 1.5, b - h, 3, h, C.black); g.rect(a - 0.5, b - h, 1.5, h, C.white);
    g.poly([a + 1, b - h - 1, a + 19 * zoom, b - h + 6 * zoom + w, a + 1, b - h + 14 * zoom], C.black); g.poly([a + 2, b - h + 1, a + 16 * zoom, b - h + 6 * zoom + w, a + 2, b - h + 12 * zoom], col);
  }
}
// The night comes in from the left: three soft steps with a scalloped edge and a few early stars.
function drawNight(g, C, t, s, k) {
  if (k <= 0) return;
  const c = g.ctx, w = k * 700;
  c.fillStyle = C.night;
  for (let q = 0; q < 3; q++) {
    g.alpha((C.dark ? 0.27 : 0.2) * clamp(0.2 + s * 3, 0, 1)); c.beginPath(); c.moveTo(0, 22);
    for (let j = 0; j <= 17; j++) c.lineTo(Math.max(0, w - q * 34 + Math.sin(j * 1.05 + t * 0.8 + q * 1.7) * 9), 22 + j * 20);
    c.lineTo(0, 362); c.closePath(); c.fill();
  }
  c.fillStyle = C.white; g.alpha(0.7); c.beginPath();
  for (let j = 0; j < 14; j++) { const x = hash(j * 9 + 2) * 640; if (x < w - 80) { const y = 60 + hash(j * 5 + 8) * 160, b = 1.5 + Math.sin(t * 3 + j) * 0.7; c.rect(x - b, y - 0.5, b * 2, 1); c.rect(x - 0.5, y - b, 1, b * 2); } }
  c.fill(); g.alpha(1);
}

// ---------- the creature ----------
function furMap(C, color, outline) {
  const key = color + outline;
  let m = C.maps.get(key);
  if (!m) C.maps.set(key, (m = { b: color, h: mix(color, C.white, 0.45), s: mix(color, C.black, 0.3), m: mix(color, C.white, 0.62), f: C.face, e: C.black, n: mix(C.cheek, C.black, 0.25), k: C.cheek, c: mix(color, C.black, 0.42), w: C.white, outline }));
  return m;
}
function drawCreature(g, C, p) {
  const { x, y, color, i = 0, pose = 'ride', t = 0, vx = 0, vy = 0, ang = 0, s = 1, z = 1 } = p, L = light(C, s), m = furMap(C, color, L.outline), S = POSES[i % 4], px = 2 * z, P = C.P;
  const still = pose === 'sleep' || pose === 'wave';
  if (!still) drawScarf(g, C, x, y, vx, vy, t + i * 1.7, z, m, pose);
  if (pose === 'sleep') {
    const br = 1 + Math.sin(t * 2 + i) * 0.035;
    g.ctx.save(); g.ctx.translate(x, y + 9 * z); g.ctx.scale(2 - br, br); stamp(g, S.sleep, 0, -10 * z, px, m); g.ctx.restore();
    for (let k = 0; k < 2; k++) { const q = (t * 0.45 + k * 0.5 + i * 0.23) % 1; g.alpha(Math.sin(q * Math.PI)); stamp(g, ZED, x + (10 + q * 10 + Math.sin(q * 6) * 2) * z, y - (12 + q * 20) * z, (1.2 + q * 0.9) * z, { w: C.white, outline: C.black }); }
    g.alpha(1); return;
  }
  if (pose === 'wave') { const hop = Math.abs(Math.sin(t * 5 + i)) * 4 * z; stamp(g, S.wave[Math.floor(t * 4 + i * 0.5) % 2], x, y - hop, px, m); return; }
  g.save(); g.translate(x, y);
  if (pose === 'dive') { // two streaks and a stretch
    g.rotate(ang); g.alpha(0.6); g.rect((-34 - Math.sin(t * 30) * 4) * z, -7 * z, 18 * z, 2, C.white); g.rect((-30 + Math.sin(t * 26) * 4) * z, 6 * z, 14 * z, 2, C.white); g.alpha(1);
    g.ctx.scale(1.08, 0.94); stamp(g, S.dive, 0, 0, px, m);
  } else if (pose === 'flip') {
    g.alpha(0.65); g.ctx.strokeStyle = C.white; g.ctx.lineWidth = 2; g.ctx.beginPath(); g.ctx.arc(0, 0, 19 * z, ang - 2.2, ang - 0.6); g.ctx.stroke(); g.alpha(1);
    g.rotate(ang); stamp(g, S.glide, 0, 0, px, m);
  } else if (pose === 'ball') { g.rotate(Math.round((ang / TAU) * 16) * (TAU / 16)); stamp(g, S.ball, 0, 0, px, m); }
  else if (pose === 'glide') { g.rotate(ang + Math.sin(t * 5 + i) * 0.05); stamp(g, S.glide, 0, 0, px, m); }
  else if (pose === 'bonk') { g.rotate(ang + Math.sin(t * 14) * 0.2); stamp(g, S.bonk, 0, 0, px, m); }
  else { g.rotate(ang); stamp(g, S.ride, 0, 0, px, m); }
  g.restore();
  if (pose === 'bonk') for (let k = 0; k < 3; k++) { const a = t * 7 + k * 2.1; g.rect(x + Math.cos(a) * 15 * z - 2.5, y - 18 * z + Math.sin(a) * 4 - 2.5, 5, 5, C.black); g.rect(x + Math.cos(a) * 15 * z - 1.5, y - 18 * z + Math.sin(a) * 4 - 1.5, 3, 3, P.yellow); }
}
// The scarf streams out behind: longer and straighter the faster it goes, drooping when slow.
function drawScarf(g, C, x, y, vx, vy, t, z, m, pose) {
  const v = Math.hypot(vx, vy), f = clamp(v / 320, 0, 1), n = 8, len = (15 + 27 * f) * z, a = v > 20 ? Math.atan2(vy, vx) : 0, dx = -Math.cos(a), dy = -Math.sin(a), step = len / n, w = 4.5 * z, c = g.ctx;
  const bx = x + dx * 7 * z, by = y + dy * 7 * z + 3 * z;
  const px = (k) => bx + dx * step * k + -dy * Math.sin(t * (7 + 9 * f) - k * 0.8) * k * 0.55 * z, py = (k) => by + dy * step * k + Math.sin(t * (7 + 9 * f) - k * 0.8) * k * (0.35 + 0.35 * f) * z + (1 - f) * k * 1.4 * z;
  c.fillStyle = m.outline; c.beginPath(); for (let k = 0; k <= n; k++) c.rect(px(k) - step / 2 - 1.5, py(k) - w / 2 - 1.5, step + 3.5, w + 3); c.fill();
  c.fillStyle = m.b; c.beginPath(); for (let k = 0; k <= n; k++) if (k % 3 !== 2) c.rect(px(k) - step / 2, py(k) - w / 2, step + 0.6, w); c.fill();
  c.fillStyle = C.white; c.beginPath(); for (let k = 2; k <= n; k += 3) c.rect(px(k) - step / 2, py(k) - w / 2, step + 0.6, w); c.fill();
}

// ---------- things ----------
function drawCoin(g, C, x, y, t, z = 1, fever = false) {
  const q = Math.abs(Math.cos(t * 3.1 + x * 0.01)), w = Math.max(1.5, 5 * q) * z, h = 6 * z, c = g.ctx, P = C.P, col = fever ? C.rainbow[Math.floor(t * 8 + x * 0.05) % 6] : P.yellow;
  c.fillStyle = C.black; c.beginPath(); c.rect(x - w - 1.5, y - h + 2, w * 2 + 3, h * 2 - 4); c.rect(x - w + 0.5, y - h - 1, w * 2 - 1, h * 2 + 2); c.fill();
  c.fillStyle = col; c.beginPath(); c.rect(x - w, y - h + 2, w * 2, h * 2 - 4); c.rect(x - w * 0.6, y - h, w * 1.2, h * 2); c.fill();
  if (q > 0.35) { g.rect(x - w * 0.35, y - h * 0.45, w * 0.7, h * 0.9, mix(col, P.orange, 0.55)); g.rect(x - w * 0.7, y - h + 2, 1.5, h, C.white); }
}
// A cloud to touch: it puffs flat and swells back when hit.
function drawCloud(g, C, x, y, t, s, z = 1, hit = 0) {
  const L = light(C, s), c = g.ctx, k = hit > 0 ? Math.sin(hit * Math.PI) : 0, w = (1 + k * 0.25) * z, h = (1 - k * 0.3) * z; y += Math.sin(t * 1.2 + x * 0.01) * 2;
  const R = (a, b, ww, hh) => c.rect(x + a * w, y + b * h, ww * w, hh * h);
  c.fillStyle = mix(L.cloudLo, C.night, 0.35); c.beginPath(); R(-36, -4, 72, 15); R(-30, -9, 60, 22); R(-19, -16, 34, 10); R(-13, -19, 20, 6); R(10, -12, 16, 8); c.fill();
  c.fillStyle = L.cloudLo; c.beginPath(); R(-34, -2, 68, 11); R(-28, -7, 56, 18); c.fill();
  c.fillStyle = L.cloud; c.beginPath(); R(-34, -2, 64, 6); R(-28, -7, 52, 12); R(-17, -14, 30, 10); R(-11, -17, 16, 6); R(12, -10, 12, 6); c.fill();
  // a drowsy little face
  const e = L.cloudLo === L.cloud ? C.black : mix(L.cloudLo, C.black, 0.5);
  if (hit > 0) { g.rect(x - 8 * z, y - 5 * h, 3 * z, 4 * z, e); g.rect(x + 5 * z, y - 5 * h, 3 * z, 4 * z, e); } else { g.rect(x - 10 * z, y - 2 * z, 5 * z, 1.6, e); g.rect(x + 4 * z, y - 2 * z, 5 * z, 1.6, e); }
  g.rect(x - 2 * z, y + 2 * z, 3 * z, 2, e);
}
function drawBalloon(g, C, x, y, t, i = 0, z = 1, pop = 0) {
  const P = C.P, col = [P.pink, P.orange, P.cyan, P.purple][i % 4], c = g.ctx; y += Math.sin(t * 2 + i) * 3;
  if (pop > 0) { g.alpha(1 - pop); c.fillStyle = col; c.beginPath(); for (let k = 0; k < 9; k++) { const a = k * 0.7, r = (8 + pop * 20) * z; c.rect(x + Math.cos(a) * r - 2, y + Math.sin(a) * r - 2, 4, 4); } c.fill(); g.alpha(1); return; }
  const w = Math.sin(t * 2.4 + i) * 2;
  g.line(x, y + 12 * z, x + w, y + 27 * z, C.black, 1.5);
  c.fillStyle = C.black; c.beginPath(); c.ellipse(x, y, 11 * z, 13 * z, 0, 0, TAU); c.fill(); g.poly([x - 4 * z, y + 16 * z, x, y + 10 * z, x + 4 * z, y + 16 * z], C.black);
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, 9 * z, 11 * z, 0, 0, TAU); c.fill();
  g.rect(x - 5 * z, y - 6 * z, 3 * z, 5 * z, C.white); g.rect(x - 2 * z, y + 12 * z, 4 * z, 2 * z, col);
}
// A ring of wind seen edge on: draw 'back', then the creatures, then 'front'.
function drawRing(g, C, x, y, t, part, z = 1, hit = 0) {
  const c = g.ctx, back = part === 'back', r = (1 + Math.sin(hit * Math.PI) * 0.35) * z, a0 = back ? Math.PI / 2 : -Math.PI / 2, P = C.P, col = mix(P.cyan, C.white, 0.25);
  const arc = (w, q, lw) => { c.strokeStyle = q; c.lineWidth = lw; c.beginPath(); c.ellipse(x, y, w * r, 27 * r, 0.12, a0, a0 + Math.PI); c.stroke(); };
  arc(11, C.black, 8 * z); arc(11, back ? mix(col, C.black, 0.4) : col, 5 * z); if (!back) arc(10, C.white, 1.5);
  if (!back) { c.strokeStyle = C.white; c.lineWidth = 2; g.alpha(0.7); c.beginPath(); for (let k = 0; k < 3; k++) { const q = (t * 1.6 + k / 3) % 1, xx = x - 22 * z + q * 34 * z, yy = y + (k - 1) * 13 * z; c.moveTo(xx, yy); c.lineTo(xx + 12 * z, yy); } c.stroke(); g.alpha(1); }
}
// Bouncy flower: foot on the ground, the stem is a spring.
function drawFlower(g, C, x, y, t, z = 1, hit = 0) {
  y += 3 * z;
  const P = C.P, k = hit > 0 ? Math.sin(hit * Math.PI * 3) * (1 - hit) : Math.sin(t * 2.5) * 0.06, h = (17 - k * 11) * z;
  for (let q = 0; q < 4; q++) { const yy = y - (h / 4) * (q + 0.5); g.rect(x - (q % 2 ? 5 : 7) * z, yy - 2.5 * z, (q % 2 ? 10 : 14) * z, 4.5 * z, C.black); g.rect(x - (q % 2 ? 4 : 6) * z, yy - 1.5 * z, (q % 2 ? 8 : 12) * z, 2.5 * z, C.leaf); }
  stamp(g, PETAL, x, y - h - 4 * z, 2.3 * z, C.petal || (C.petal = { p: P.pink, P: mix(P.pink, C.black, 0.35), y: mix(P.pink, C.white, 0.7), o: P.orange, outline: C.black }));
}
function drawPuddle(g, C, x, y, t, s, ang = 0, z = 1, hit = 0) {
  const L = light(C, s), c = g.ctx, col = mix(C.P.cyan, C.night, 0.25);
  g.save(); g.translate(x, y); g.rotate(ang);
  c.fillStyle = C.black; c.beginPath(); c.ellipse(0, -1 * z, 31 * z, 13 * z, 0, 0, Math.PI); c.fill();
  c.fillStyle = col; c.beginPath(); c.ellipse(0, -1 * z, 28.5 * z, 10.5 * z, 0, 0, Math.PI); c.fill();
  c.fillStyle = mix(col, C.white, 0.55); c.beginPath(); for (let k = 0; k < 7; k++) c.rect((-28 + k * 8) * z, (-2 + Math.sin(t * 4 + k * 1.4)) * z, 8.4 * z, 2.6 * z); c.fill();
  g.rect(-14 * z + Math.sin(t * 2) * 3, 3.5 * z, 9 * z, 1.6, C.white); g.rect(5 * z - Math.sin(t * 2) * 3, 5.5 * z, 6 * z, 1.4, mix(col, C.white, 0.6));
  if (hit > 0) { g.alpha(1 - hit); c.fillStyle = mix(col, C.white, 0.4); c.beginPath(); for (let k = -3; k <= 3; k++) { const up = Math.sin(hit * Math.PI) * (26 - Math.abs(k) * 5) * z; c.rect(k * (6 + hit * 8) * z - 2, -up - 3, 4, 6); } c.fill(); g.alpha(1); }
  g.restore();
}
function drawRock(g, C, x, y, t, z = 1, hit = 0) {
  const stone = C.foe, m = C.rock || (C.rock = { s: stone, h: mix(stone, C.white, 0.4), d: mix(stone, C.black, 0.4), e: C.black, m: C.black, w: C.white, outline: C.black });
  const sh = hit > 0 ? Math.sin(hit * 40) * 2 * (1 - hit) : 0;
  stamp(g, ROCK[hit > 0 ? 1 : 0], x + sh, y + 2 * z, 2.4 * z, m, true);
  if (!hit) { const q = (t * 0.5 + x * 0.001) % 1; g.alpha(Math.sin(q * Math.PI)); stamp(g, ZED, x + (12 + q * 8) * z, y - (28 + q * 14) * z, (1.2 + q * 0.7) * z, { w: C.white, outline: C.black }); g.alpha(1); }
}
// The end of the island: a broad old tree with a nest in its hollow, a door light and strings of lanterns.
function drawNest(g, C, x, y, t, s, z = 1) {
  const L = light(C, s), c = g.ctx, P = C.P, bark = L.lit(mix(C.brown, P.orange, 0.2), 0.5), barkHi = L.lit(mix(C.brown, P.orange, 0.55), 0.5), lf = L.lit(mix(C.leaf, C.black, 0.12), 0.6), lfHi = L.lit(mix(C.leaf, P.yellow, 0.4), 0.6), lfLo = L.lit(mix(C.leaf, C.black, 0.45), 0.6);
  c.save(); c.translate(x, y); c.scale(z, z);
  const trunk = (o) => { c.beginPath(); c.moveTo(-38 - o, 34); c.lineTo(-34 - o, 4); c.lineTo(-23 - o, -10); c.lineTo(-20 - o, -88); c.lineTo(20 + o, -88); c.lineTo(23 + o, -10); c.lineTo(36 + o, 4); c.lineTo(40 + o, 34); c.closePath(); c.fill(); };
  c.fillStyle = C.black; trunk(2.5); c.fillStyle = bark; trunk(0);
  c.fillStyle = barkHi; c.beginPath(); for (const [a, b, h] of [[-15, -86, 26], [-17, -30, 22], [14, -84, 18], [15, -34, 26], [-24, -5, 6]]) c.rect(a, b, 3, h); c.fill();
  const crown = (o, dy, col, list) => { c.fillStyle = col; c.beginPath(); for (const [a, b, r] of list) { c.moveTo(a + r + o, b + dy); c.arc(a, b + dy, r + o, 0, TAU); } c.fill(); };
  const B = [[-42, -96, 25], [40, -98, 26], [-22, -122, 27], [22, -124, 28], [0, -100, 30]];
  crown(2.5, 0, C.black, B); crown(0, 0, lfLo, B); crown(-4, -4, lf, B); crown(-7, -7, mix(lf, lfHi, 0.4), B); crown(-13, -10, mix(lf, lfHi, 0.75), [B[2], B[3], B[0]].map(([a, b, r]) => [a, b, r])); 
  // the hollow, warm inside, and the woven nest on its sill
  const glow = mix(P.yellow, P.orange, 0.35);
  g.alpha(0.1 + 0.1 * L.lamps); g.circle(0, -46, 34 + Math.sin(t * 2) * 2, glow); g.circle(0, -46, 25, glow); g.alpha(1);
  g.circle(0, -48, 17, C.black); g.circle(0, -47, 14.5, mix(glow, C.brown, 0.65 - 0.5 * L.lamps));
  c.fillStyle = C.black; c.beginPath(); c.ellipse(0, -33, 27, 10, 0, 0, TAU); c.fill();
  c.fillStyle = L.lit(mix(P.orange, P.yellow, 0.4), 0.35); c.beginPath(); c.ellipse(0, -33, 25, 8, 0, 0, TAU); c.fill();
  c.strokeStyle = bark; c.lineWidth = 1.5; c.beginPath(); for (let k = -4; k <= 4; k++) { c.moveTo(k * 5 - 3, -39); c.lineTo(k * 5 + 3, -27); c.moveTo(k * 5 + 3, -39); c.lineTo(k * 5 - 3, -27); } c.stroke();
  g.rect(-19, -41, 38, 4, C.white);
  // lanterns
  const lamps = [P.pink, P.orange, P.cyan, P.yellow, P.purple];
  c.strokeStyle = C.black; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-62, -88); c.quadraticCurveTo(0, -56, 62, -90); c.stroke();
  for (let k = 0; k < 5; k++) { const a = -48 + k * 24, u = (a + 62) / 124, yy = -88 * (1 - u) * (1 - u) + -56 * 2 * u * (1 - u) + -90 * u * u, sw = Math.sin(t * 1.8 + k) * 1.5; if (k === 2) continue;
    g.alpha(0.3 * L.lamps); g.circle(a + sw, yy + 9, 13, lamps[k]); g.alpha(1); g.rect(a + sw - 5.5, yy + 1, 11, 14, C.black); g.rect(a + sw - 4, yy + 3, 8, 10, lamps[k]); g.rect(a + sw - 2, yy + 5, 4, 6, mix(lamps[k], C.white, 0.35 + 0.5 * L.lamps)); }
  c.restore();
}
function drawBird(g, C, x, y, t, z = 1) {
  const m = C.bird || (C.bird = { w: C.white, g: mix(C.white, C.P.dim, 0.5), o: C.P.orange, d: C.black, k: C.cheek, outline: C.black });
  stamp(g, BIRD[Math.floor(t * 7) % 2], x, y + Math.sin(t * 7) * 1.5, 2.3 * z, m);
}

// ---------- effects ----------
function drawRainbow(g, C, pts, n, z = 1) {
  const c = g.ctx; c.lineWidth = 3.2 * z; c.lineJoin = 'round';
  for (let q = 0; q < 6; q++) {
    c.strokeStyle = C.rainbow[q]; c.beginPath();
    for (let k = 0; k < n; k++) { const w = 1 - (k / n) * 0.55, yy = pts[k * 2 + 1] + (q - 2.5) * 3 * z * w; k ? c.lineTo(pts[k * 2], yy) : c.moveTo(pts[0], yy); }
    c.stroke();
  }
}
function drawDust(g, C, x, y, k, s, z = 1) {
  const L = light(C, s), c = g.ctx; g.alpha(1 - k * k); c.fillStyle = mix(L.edge, C.white, 0.5); c.beginPath();
  for (let q = 0; q < 6; q++) { const r = (6 - q * 0.6) * (1 - k * 0.6) * z, a = x - (8 + q * 9 * (0.4 + k)) * z, b = y - (Math.sin(k * 2.4) * (4 + (q % 3) * 7)) * z; c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); }
  c.fill(); g.alpha(1);
}
// The star of a perfect slide: pops up, spins once, with a ring of sparks. n = how many in a row (1 to 3 stars).
function drawStar(g, C, x, y, k, n = 1, z = 1) {
  const m = C.star || (C.star = { y: C.P.yellow, w: C.white, outline: C.black }), c = g.ctx, pop = k < 0.3 ? 0.4 + (k / 0.3) * 0.9 : 1.3 - Math.min(1, (k - 0.3) / 0.2) * 0.3;
  g.alpha(k > 0.75 ? (1 - k) * 4 : 1);
  for (let q = 0; q < n; q++) { const a = (q - (n - 1) / 2) * 20 * z, b = y - (14 + 18 * Math.sqrt(k)) * z - (n === 3 && q === 1 ? 7 * z : 0); g.save(); g.translate(x + a, b); g.rotate((1 - pop) * 0.8 + Math.sin(k * 12 + q) * 0.12); stamp(g, STAR, 0, 0, 2 * pop * z, m); g.restore(); }
  c.fillStyle = C.white; c.beginPath(); for (let q = 0; q < 8; q++) { const a = q * 0.785 + 0.4, r = (12 + k * 26) * z, b = 3.5 * (1 - k); c.rect(x + Math.cos(a) * r - b / 2, y + Math.sin(a) * r * 0.7 - b / 2, b, b); } c.fill();
  g.alpha(1);
}
// Lines of wind that push from behind, for the tailwind and for flying in a friend's wake.
function drawWind(g, C, x, y, t, k, z = 1) {
  const c = g.ctx; c.strokeStyle = C.white; c.lineWidth = 2; c.lineCap = 'round'; g.alpha(0.3 + 0.5 * k); c.beginPath();
  for (let q = 0; q < 3; q++) { const u = (t * 1.8 + q * 0.37) % 1, a = x - (62 - u * 34) * z, b = y + (q - 1) * 10 * z, l = (12 + 16 * k) * z; c.moveTo(a, b); c.lineTo(a + l, b); if (q !== 1) c.arc(a + l, b + (q ? 4 : -4) * z, 4 * z, q ? -Math.PI / 2 : Math.PI / 2, q ? Math.PI * 0.6 : -Math.PI * 0.6, q === 0); }
  c.stroke(); c.lineCap = 'butt'; g.alpha(1);
}

// ---------- gauges ----------
function drawSunGauge(g, C, x, y, s, t) {
  const P = C.P, w = 128, L = light(C, s), k = clamp(s, 0, 1), sx = x + 20 + (w - 12) * k, low = k < 0.25 && Math.floor(t * 4) % 2, c = g.ctx;
  g.rect(x + 8, y + 3, w + 8, 10, C.black); g.rect(x + 10, y + 5, w + 4, 6, mix(C.night, C.white, 0.12)); g.rect(x + 10, y + 5, (w - 12) * k + 10, 6, low ? P.red : mix(P.orange, P.yellow, k)); g.rect(x + 10, y + 5, (w - 12) * k + 10, 1.5, C.white);
  g.circle(x + 2, y + 8, 8, C.black); g.circle(x + 2, y + 8, 6.2, C.moon); g.circle(x + 5, y + 6, 5, C.night);
  c.fillStyle = C.black; c.beginPath(); for (let q = 0; q < 8; q++) { const a = q * 0.785 + t * 0.4; c.rect(sx + Math.cos(a) * 9.5 - 2.5, y + 8 + Math.sin(a) * 9.5 - 2.5, 5, 5); } c.fill();
  c.fillStyle = P.orange; c.beginPath(); for (let q = 0; q < 8; q++) { const a = q * 0.785 + t * 0.4; c.rect(sx + Math.cos(a) * 9 - 1.5, y + 8 + Math.sin(a) * 9 - 1.5, 3, 3); } c.fill();
  g.circle(sx, y + 8, 8.5, C.black); g.circle(sx, y + 8, 7, C.P.yellow); const e = k < 0.45 ? 1.5 : 3; g.rect(sx - 4, y + 6, 2, e, C.black); g.rect(sx + 2, y + 6, 2, e, C.black); g.rect(sx - 2, y + 11, 4, 1.5, C.black);
}
function drawFeverGauge(g, C, x, y, k, on, t) {
  const w = 80, n = 6; k = clamp(k, 0, 1);
  g.rect(x, y + 3, w + 8, 10, C.black); g.rect(x + 2, y + 5, w + 4, 6, mix(C.night, C.white, 0.12));
  for (let q = 0; q < n; q++) { const a = (w + 4) * (q / n), b = Math.min((w + 4) / n, (w + 4) * k - a); if (b > 0) g.rect(x + 2 + a, y + 5, b, 6, C.rainbow[on ? (q + Math.floor(t * 10)) % 6 : q]); }
  if (k > 0) g.rect(x + 2, y + 5, (w + 4) * k, 1.5, C.white);
  g.save(); g.translate(x + w + 13, y + 8); const b = on ? 1.15 + Math.sin(t * 12) * 0.15 : 1; g.rotate(on ? Math.sin(t * 6) * 0.3 : 0);
  stamp(g, STAR, 0, 0, 1.9 * b, on || k >= 1 ? C.star || (C.star = { y: C.P.yellow, w: C.white, outline: C.black }) : C.star0 || (C.star0 = { y: mix(C.P.dim, C.white, 0.2), w: mix(C.P.dim, C.white, 0.5), outline: C.black })); g.restore();
}

// ---------- computer players ----------

const def = {
  id: 'sundown-slide',
  title: 'Sundown Slide',
  genre: 'Hill glider',
  blurb: 'Balls of fluff roll down smooth hills and soar off the tops, racing the sunset from island to island. Get heavy on the way down, let go on the way up, and perfect slides in a row paint a rainbow for everyone.',
  controls: 'Hold A on the way down to dive, let go on the way up to fly.  B: somersault in the air, hop on the ground.  Stick: a gentle nudge.  Reach the nest before night falls.',
  versus: 'A race over four islands to the last nest. First to each nest scores 40, then 25, 15 and 10, and the last nest counts double. A somersault is worth 1, so are 8 coins. Whoever is behind gets the wind, or a ride on the bird to the very front.',
  versusShort: 'A race over four islands to bed.',
  versusName: 'Race to bed',
  turns: true,
  icon: ['....XX..', '...XooX.', 'XX.XooX.', '.XX.XX..', '........', '..XX....', 'XXXXXX.X', 'XXXXXXXX'],
  // Bot: rolls heavy down every slope and lets go near the bottom; in the air it asks, on every look, whether a dive
  // from here would end on a slope that leads down. Low skill misjudges where the hill is and is late to let go.
  // At any time each of them likes to dive at another moment (they take turns), so they fall out of step.
  bot(g, p, m, s) {
    if (p.bird || p.done || g.nap > 0) return {};
    if (m.air !== p.air) { m.air = p.air; m.miss = (m.rnd() - 0.5) * 150 * (1 - s); m.late = m.rnd() * (1 - s) * 0.3; m.lazy = m.rnd() < (1 - s) * 0.45; m.n = (m.n || 0) + 1; const mood = (p.i + (m.n >> 1)) % 4; m.taste = 0.12 + 0.07 * mood + m.rnd() * 0.08; m.wait = mood % 2 ? 0.05 * m.rnd() : 0; m.open = 0; m.trick = m.rnd() < 0.2 + 0.35 * s; }
    let a = false, b = false, x = 0;
    if (!p.air) {
      const sl = g.slope(p.wx + m.miss * 0.25);
      a = sl > 0.06 - m.late && !m.lazy || (m.lazy && sl > 0.3);
      // a hop over a sleepy rock or a puddle
      const v = p.vx, q = g.isle(p.wx).things.find((o) => (o.k === STONE || o.k === PUDDLE) && !(o.by & (1 << p.i)) && o.x > p.wx + v * 0.1 && o.x < p.wx + v * 0.24 + 14);
      if (q && !(p.fever > 0) && m.saw !== q) { m.saw = q; b = m.rnd() < s * (q.k === STONE ? 0.9 : 0.5); if (b) a = false; }
    } else {
      const q = copy(p, m.q || (m.q = {}));
      q.wx += m.miss;
      const ok = p.at > 0.12 && (diveTo(q, g, g.tol) ?? 0) > m.taste;
      if (ok && !m.open) m.open = g.t;
      a = (ok && g.t - m.open >= m.wait) || (p.dive && m.open > 0);
      if (m.lazy) a = g.slope(p.wx) > 0.1;
      // a somersault where there is time for one
      if (!a && m.trick && p.at > 0.12 && !(p.flip > 0)) { const gr = g.ground(p.wx + p.vx * 0.6) ?? SEA; if (p.wy + p.vy * 0.6 + 54 < gr - 24) { b = true; m.trick = m.rnd() < 0.4 * s; } }
    }
    // never right on top of a friend for long
    for (const o of g.players) if (o !== p && !o.bird && Math.abs(o.wx - p.wx) < 34 && Math.abs(o.wy - p.wy) < 40) x = o.wx === p.wx ? (p.i > o.i ? 1 : -1) : p.wx > o.wx ? 1 : -1;
    return { x, a, b };
  },
  Game: SundownSlide,
};
SundownSlide.bot = def.bot; // (the how-to clips drive players with it)
export default def;
