// Squid Dive — jet down a reef trench, sliding until a rock stops you, ahead of the fishing net. GPL-3.0-or-later.
//
// Movement is the one rule: press a direction and your squid jets that way until it hits rock. Every
// trench is made fresh from a random walk of jets that always leads to the grotto at the bottom, and
// the whole trench is checked before play: from every place you can stop, the grotto can still be
// reached (no dead traps). It is meant to be relaxed: squids pass through each other, a stung squid
// waits in a bubble for a team-mate, and a squid the net reaches is swept along to the team.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { mix, foe } from '../gfx.js';

const TS = 16, MW = 23, OX = (640 - MW * TS) / 2, OY = 22;
const VIS = (360 - OY) / TS; // rows on screen
const JET = 17; // tiles per second
const DIRS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const BACK = { l: 'r', r: 'l', u: 'd', d: 'u' };
const SIDE = { l: ['u', 'd'], r: ['u', 'd'], u: ['l', 'r'], d: ['l', 'r'] };
// An urchin's spines come out for SPINE_OUT seconds every cycle, after SPINE_WARN seconds of warning.
const SPINE_OUT = 0.8, SPINE_WARN = 0.6;

// ---------- trench making ----------

// One jet from (x, y) going d: the tiles passed, where it stops, whether it reaches the grotto.
function jet(T, cur, len, x, y, d) {
  const path = [];
  let steps = 0;
  for (;;) {
    const [dx, dy] = DIRS[d];
    const nx = x + dx, ny = y + dy;
    if (ny >= len && nx > 0 && nx < MW - 1) { path.push([nx, ny]); return { path, x: nx, y: ny, goal: true }; }
    if (ny < 0 || nx < 0 || nx >= MW || T[ny][nx]) return { path, x, y, goal: false };
    x = nx; y = ny; path.push([x, y]);
    const c = cur.get(y * MW + x);
    if (c) d = c;
    if (++steps > 600) return { path, x, y, goal: false, loop: true };
  }
}

function makeTrench(r, len, level, versus) {
  for (let attempt = 0; attempt < 80; attempt++) { globalThis.__att = (globalThis.__att||0)+1;
    const t = tryTrench(r, len, level, versus);
    if (t) return t;
  }
  return plainTrench(len);
}

// A fallback that can't fail: a zigzag of full-width shelves.
function plainTrench(len) {
  const MH = len + 6, T = [];
  for (let y = 0; y < MH; y++) T.push(new Uint8Array(MW).fill(1));
  for (let y = 1; y <= 3; y++) for (let x = 1; x < MW - 1; x++) T[y][x] = 0;
  const nodes = [];
  let x = 1;
  for (let y = 4; y < len; y++) {
    T[y][x] = 0;
    if (y % 4 === 3) { for (let k = 1; k < MW - 1; k++) T[y][k] = 0; nodes.push({ x: 1, y }, { x: MW - 2, y }); x = x === 1 ? MW - 2 : 1; T[y + 1] && (T[y + 1][x] = 0); }
  }
  for (let y = len; y < len + 4; y++) for (let k = 1; k < MW - 1; k++) T[y][k] = 0;
  return { T, cur: new Map(), len, nodes, segs: [], pockets: [] };
}

function tryTrench(r, len, level, versus) {
  const MH = len + 6, T = [];
  for (let y = 0; y < MH; y++) T.push(new Uint8Array(MW).fill(1));
  // the start chamber (rows 1-3) and the grotto (rows len..len+3)
  for (let y = 1; y <= 3; y++) for (let x = 1; x < MW - 1; x++) T[y][x] = 0;
  for (let y = len; y < len + 4; y++) for (let x = 1; x < MW - 1; x++) T[y][x] = 0;
  const cur = new Map(), prot = new Set(), segs = [], nodes = [];
  const key = (x, y) => y * MW + x;
  const startX = r() < 0.5 ? 1 : MW - 2;
  let x = startX, y = 3, last = 'd', first = true, ups = 0;
  nodes.push({ x, y });
  for (let guard = 0; guard < 400; guard++) {
    // last stretch: straight down into the grotto
    if (y >= len - 7 && last !== 'd') {
      let ok = true;
      for (let k = y + 1; k < len; k++) if (prot.has(key(x, k))) ok = false;
      if (ok) { for (let k = y + 1; k < len; k++) T[k][x] = 0; segs.push({ x, y, d: 'd', n: len - y, final: true }); break; }
    }
    let opts;
    if (first) opts = ['d'];
    else if (last === 'd' || last === 'u') opts = r() < 0.5 ? ['l', 'r'] : ['r', 'l'];
    else opts = ups < 1 + level && y > 12 && y < len - 12 && r() < 0.16 ? ['u', 'd'] : ['d'];
    let done = false;
    for (const d of opts) {
      const [dx, dy] = DIRS[d];
      let max;
      if (d === 'l') max = x - 1; else if (d === 'r') max = MW - 2 - x;
      else if (d === 'd') max = Math.min(6, len - 1 - y); else max = Math.min(3, y - 6);
      const min = d === 'u' ? 2 : 2;
      if (max < min) continue;
      for (let tries = 0; tries < 6 && !done; tries++) {
        const L = d === 'l' || d === 'r' ? r.int(Math.min(max, 3), max) : r.int(min, max);
        let ok = true;
        for (let k = 1; k <= L; k++) {
          const tx = x + dx * k, ty = y + dy * k;
          if (tx < 1 || tx > MW - 2 || ty < 4 || ty >= len || prot.has(key(tx, ty)) || cur.has(key(tx, ty))) { ok = false; break; }
        }
        const cx = x + dx * (L + 1), cy = y + dy * (L + 1);
        if (ok && cy < len && cy >= 0 && !T[cy][cx] && !(cx === 0 || cx === MW - 1)) ok = false; // the cap must be rock
        if (ok && cy >= len) ok = false;
        if (!ok) continue;
        // carve, and keep the rock that stops the jet
        for (let k = 1; k <= L; k++) T[y + dy * k][x + dx * k] = 0;
        prot.add(key(cx, cy));
        segs.push({ x, y, d, n: L });
        if (d === 'u') ups++;
        x += dx * L; y += dy * L; last = d; first = false;
        nodes.push({ x, y, from: d });
        done = true;
      }
      if (done) break;
    }
    if (!done) return null;
  }
  if (y < len - 8) return null;
  // side routes: short random walks of jets off the main path (some come back to it, some are
  // dead ends worth a look), and a few small caves, so most stops offer a real choice
  const mainNodes = nodes.slice();
  const walk = (x, y, last, count) => {
    for (let c = 0; c < count; c++) {
      let moved = false;
      const opts = 'lrud'.split('').filter((d) => d !== BACK[last] && d !== last).sort(() => r() - 0.5);
      for (const d of opts) {
        const [dx, dy] = DIRS[d];
        const max = d === 'l' ? x - 1 : d === 'r' ? MW - 2 - x : d === 'd' ? Math.min(6, len - 2 - y) : Math.min(4, y - 5);
        if (max < 2) continue;
        const L = r.int(2, max);
        let ok = true;
        for (let k = 1; k <= L; k++) { const tx = x + dx * k, ty = y + dy * k; if (tx < 1 || tx > MW - 2 || ty < 5 || ty >= len - 1 || prot.has(key(tx, ty)) || cur.has(key(tx, ty))) { ok = false; break; } }
        const cx = x + dx * (L + 1), cy = y + dy * (L + 1);
        if (ok && cy < len && T[cy][cx] === 0 && cx > 0 && cx < MW - 1) ok = false;
        if (!ok) continue;
        for (let k = 1; k <= L; k++) T[y + dy * k][x + dx * k] = 0;
        prot.add(key(cx, cy));
        segs.push({ x, y, d, n: L, side: true });
        x += dx * L; y += dy * L; last = d; moved = true;
        nodes.push({ x, y, side: true });
        break;
      }
      if (!moved) return;
    }
  };
  for (let k = 0; k < Math.round(len / 9); k++) {
    const n = mainNodes[r.int(1, mainNodes.length - 1)];
    if (n.y > 6 && n.y < len - 4) walk(n.x, n.y, n.from || 'd', r.int(2, 4));
  }
  for (let k = 0; k < Math.round(len / 28); k++) {
    const n = mainNodes[r.int(2, mainNodes.length - 2)], w = r.int(3, 5), h = r.int(2, 3);
    const x0 = Math.max(1, Math.min(MW - 1 - w, n.x - r.int(0, w - 1))), y0 = Math.max(6, Math.min(len - 2 - h, n.y - r.int(0, h - 1)));
    let ok = true;
    for (let yy = y0; yy < y0 + h; yy++) for (let xx = x0; xx < x0 + w; xx++) if (prot.has(key(xx, yy)) || cur.has(key(xx, yy))) ok = false;
    if (!ok) continue;
    for (let yy = y0; yy < y0 + h; yy++) for (let xx = x0; xx < x0 + w; xx++) { T[yy][xx] = 0; }
    segs.push({ cave: true, x0, y0, w, h });
  }
  // pockets: short dead-end bays off the path, where shells hide
  const pockets = [];
  for (const n of nodes) {
    if (n.y < 6 || n.y > len - 3 || n.current || r() > 0.42) continue;
    for (const d of r() < 0.5 ? ['l', 'r', 'u', 'd'] : ['d', 'u', 'r', 'l']) {
      const [dx, dy] = DIRS[d], L = r.int(1, 3);
      let ok = true;
      for (let k = 1; k <= L + 1; k++) {
        const tx = n.x + dx * k, ty = n.y + dy * k;
        if (tx < 1 || tx > MW - 2 || ty < 5 || ty >= len - 1 || T[ty][tx] === 0 || (k <= L && prot.has(key(tx, ty)))) { ok = false; break; }
        // keep a pocket from touching other corridors from the side
        for (const s of SIDE[d]) { const ax = tx + DIRS[s][0], ay = ty + DIRS[s][1]; if (k <= L && T[ay] && T[ay][ax] === 0) ok = false; }
      }
      if (!ok) continue;
      for (let k = 1; k <= L; k++) T[n.y + dy * k][n.x + dx * k] = 0;
      pockets.push({ x: n.x + dx * L, y: n.y + dy * L });
      break;
    }
  }
  const tr = { T, cur, len, nodes: nodes.filter((n) => !n.current), segs, pockets, startX };
  if (!checkTrench(tr)) return null;
  const sg = stopGraph(tr);
  tr.stops = new Set(sg.seen.keys());
  tr.reach = sg.crossed;
  return tr;
}

// Every place reachable from the start chamber must still lead to the grotto, and no jet may loop.
function stopGraph(tr) {
  const { T, cur, len } = tr, seen = new Map(), q = [];
  const add = (x, y) => { const k = y * MW + x; if (!seen.has(k)) { seen.set(k, { x, y, out: {} }); q.push(k); } };
  for (let x = 1; x < MW - 1; x++) add(x, 2);
  let bad = false;
  const crossed = new Set(); // every square some jet passes over or stops on
  for (let i = 0; i < q.length; i++) {
    const n = seen.get(q[i]);
    for (const d of 'lrud') {
      const j = jet(T, cur, len, n.x, n.y, d);
      if (j.loop) bad = true;
      if (!j.path.length) continue;
      for (const [tx, ty] of j.path) crossed.add(ty * MW + tx);
      if (j.goal) { n.out[d] = 'goal'; continue; }
      n.out[d] = j.y * MW + j.x;
      add(j.x, j.y);
    }
  }
  for (const k of seen.keys()) crossed.add(k);
  return { seen, bad, crossed };
}
function checkTrench(tr) {
  const { seen, bad } = stopGraph(tr);
  if (bad) return false;
  // reverse reachability from the goal
  const good = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const [k, n] of seen) {
      if (good.has(k)) continue;
      if (Object.values(n.out).some((o) => o === 'goal' || good.has(o))) { good.add(k); grew = true; }
    }
  }
  return good.size === seen.size;
}

// ---------- scenery: coral, sea life and fossils in the rock (looks only, no effect on play) ----------

const CORNER = 4; // how round the rock's corners are, in pixels
function hash2(a, b) { let h = (a * 73856093) ^ (b * 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
const ART = {
  staghorn(g, c, x, y, h, dir, seed) {
    const branch = (bx, by, a, len, depth) => {
      const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
      g.line(bx, by, ex, ey, c, depth > 1 ? 2.5 : 1.8);
      if (depth > 0) { branch(ex, ey, a - 0.45 - (seed % 3) * 0.05, len * 0.72, depth - 1); branch(ex, ey, a + 0.4, len * 0.68, depth - 1); } else g.circle(ex, ey, 1.3, c);
    };
    branch(x, y, -Math.PI / 2 + dir * 0.25, h * 0.4, 3);
  },
  fan(g, c, x, y, r, bg) {
    const c2 = g.ctx;
    c2.fillStyle = mix(c, bg, 0.35); c2.beginPath(); c2.moveTo(x, y); c2.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9); c2.closePath(); c2.fill();
    for (let k = 0; k <= 6; k++) { const a = Math.PI * (1.1 + (0.8 * k) / 6); g.line(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, c, 1); }
    for (const f of [0.45, 0.75]) { c2.strokeStyle = c; c2.lineWidth = 1; c2.beginPath(); c2.arc(x, y, r * f, Math.PI * 1.1, Math.PI * 1.9); c2.stroke(); }
  },
  tubes(g, c, x, y, n, hi) { for (let k = 0; k < n; k++) { const h = 6 + ((k * 5) % 7), tx = x + k * 4; g.rect(tx, y - h, 3, h, c); g.rect(tx - 0.5, y - h - 1, 4, 2, hi); } },
  sponge(g, c, x, y, lo) { for (let k = 0; k < 3; k++) { g.rect(x - 5 + k * 4, y - 4 - (k % 2) * 3, 3, 7 + (k % 2) * 3, c); g.rect(x - 4.5 + k * 4, y - 4 - (k % 2) * 3, 2, 1, lo); } },
  anemone(g, c, x, y, t, hi, lo) {
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.32, w = Math.sin(t * 2 + k) * 0.15; g.line(x, y, x + Math.cos(a + w) * 7, y + Math.sin(a + w) * 7, c, 1.6); g.circle(x + Math.cos(a + w) * 7, y + Math.sin(a + w) * 7, 1.1, hi); }
    g.rect(x - 3, y - 1, 6, 3, lo);
  },
  starfish(g, c, x, y, r, rot) { const pts = []; for (let k = 0; k < 10; k++) { const a = rot + (k * Math.PI) / 5, rr = k % 2 ? r * 0.42 : r; pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.poly(pts, c); },
  crab(g, c, x, y, t) {
    const wave = Math.sin(t * 3 + x) > 0.6 ? -2 : 0, c2 = g.ctx;
    c2.fillStyle = c; c2.beginPath(); c2.ellipse(x, y, 5, 3, 0, 0, Math.PI * 2); c2.fill();
    for (const s of [-1, 1]) { const w = s > 0 ? wave : 0; g.line(x + s * 4, y - 1, x + s * 7, y - 4 + w, c, 1.4); g.circle(x + s * 7.5, y - 4.5 + w, 1.6, c); for (let k = 0; k < 3; k++) g.line(x + s * (1 + k * 1.5), y + 2, x + s * (3 + k * 1.5), y + 4, c, 1); }
    g.rect(x - 2, y - 4, 1, 2, c); g.rect(x + 1, y - 4, 1, 2, c);
  },
  ammonite(g, c, x, y, r) {
    const c2 = g.ctx; c2.strokeStyle = c; c2.lineWidth = 1;
    c2.beginPath(); for (let a = 0; a < Math.PI * 4; a += 0.2) { const rr = r * Math.exp(0.18 * (a - Math.PI * 4)), px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; a === 0 ? c2.moveTo(px, py) : c2.lineTo(px, py); } c2.stroke();
    for (let k = 0; k < 10; k++) { const a = k * 0.63, r1 = r * Math.exp(0.18 * (a - Math.PI * 2)); g.line(x + Math.cos(a) * r1, y + Math.sin(a) * r1, x + Math.cos(a) * r, y + Math.sin(a) * r, c, 1); }
  },
  fishBones(g, c, x, y, s, flip) {
    const d = flip ? -1 : 1;
    g.line(x - 7 * s * d, y, x + 6 * s * d, y, c, 1);
    for (let k = -2; k <= 2; k++) { const bx = x + k * 2.5 * s * d; g.line(bx, y, bx - 1.5 * s * d, y - 4 * s, c, 1); g.line(bx, y, bx - 1.5 * s * d, y + 4 * s, c, 1); }
    g.poly([x + 6 * s * d, y - 3 * s, x + 10 * s * d, y, x + 6 * s * d, y + 3 * s], c, true, 1);
    g.poly([x - 7 * s * d, y, x - 10 * s * d, y - 3 * s, x - 10 * s * d, y + 3 * s], c, true, 1);
  },
  seaGlass(g, cols, x, y, h) { for (let k = 0; k < 3; k++) g.rect(x - 5 + k * 4, y + ((h >> k) & 3) - 1, 3, 2, cols[(h >>> (k * 3)) % cols.length]); },
  bottle(g, c, x, y) { const c2 = g.ctx; g.alpha(0.8); c2.save(); c2.translate(x, y); c2.rotate(-0.5); c2.fillStyle = c; c2.fillRect(-5, -2.5, 8, 5); c2.fillRect(3, -1.2, 3, 2.4); c2.restore(); g.alpha(1); },
};
// one piece of scenery for every 6 x 6 block of the trench, on a spot with solid rock two tiles
// all round it, so it never touches a tunnel; the kinds take turns so they spread out evenly
function makeScenery(game) {
  const out = [], BS = 6, RR = 2;
  for (let by = 0; by < game.MH; by += BS) for (let bx = 0; bx < MW; bx += BS) {
    const h = hash2(hash2(bx + 101, by + 7), 13);
    let spot = null;
    for (let k = 0; k < BS * BS && !spot; k++) {
      const i = k === 0 ? (BS * BS + BS) >> 1 : (h + k * 7) % (BS * BS), x = bx + (i % BS), y = by + Math.floor(i / BS);
      let solid = x >= RR && x < MW - RR && y >= RR && y < game.len - RR;
      for (let dy = -RR; dy <= RR && solid; dy++) for (let dx = -RR; dx <= RR; dx++) if (!game.rock(x + dx, y + dy)) { solid = false; break; }
      if (solid) spot = [x, y];
    }
    if (spot) out.push({ x: spot[0], y: spot[1], h, kind: ((bx / BS) * 7 + (by / BS) * 5 + (h % 2)) % 12 });
  }
  return out;
}

// ---------- the game ----------

class SquidDive extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'TRENCH';
    if (this.versus) {
      this.rounds = 3;
      this.lastLevel = 3;
      this.showLives = false;
      for (const p of this.players) p.lives = Infinity;
    }
    this.newTrench(1);
  }
  // Pearls 1 point, shells 5. In co-op every 400 points brings the team an extra life.
  add(pts, p) {
    super.add(pts, p);
    if (this.versus) return;
    this.nextLife ??= 400;
    while (this.score >= this.nextLife) { this.nextLife += 400; this.lives++; this.sfx('extra'); this.say('400 POINTS! EXTRA LIFE', 1.2); }
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + (p.score === 1 ? ' pt' : ' pts'); }

  newTrench(level) {
    this.level = level;
    const len = Math.min(110, (this.versus ? 50 : 40) + 8 * (level - 1));
    const tr = makeTrench(this.r, len, level, this.versus);
    Object.assign(this, { T: tr.T, cur: tr.cur, len, nodes: tr.nodes, segs: tr.segs, MH: tr.T.length });
    this.graph = null; // the bots' map of stops, made on first use
    this.scenery = makeScenery(this);
    this.reach = tr.reach;
    // the net waits a moment, then sweeps down after the team
    this.netY = -2.5;
    this.netWait = 0; // the net starts lowering at once
    this.anchorT = 0;
    this.rush = false; this.musicName = null; this.musicRate = 1;
    // pearls charge net holds: every 100 pearls the team picks up (on Normal) (and every anchor) store one
    // hold, up to 3; a stored hold slows the net by itself when it comes close to the team.
    // Holds and the pearl count start again from nothing in every trench.
    this.holds = 0; this.charge = 0;
    if (level === 1) this.netSeen = false;
    this.cam = -1;
    this.place = 0;
    this.raceT = null;
    this.raceClock = 0;
    // pearls along the path, shells in the bays, an anchor (slows the net) now and then
    this.pearls = new Set();
    // a pearl on every square a jet can cross (outside the start chamber and the grotto)
    if (!this.versus && tr.reach) { for (const k of tr.reach) { const y = Math.floor(k / MW); if (y > 3 && y < len) this.pearls.add(k); } }
    else if (!this.versus) for (const s of tr.segs) if (s.cave) { for (let yy = s.y0; yy < s.y0 + s.h; yy++) for (let xx = s.x0; xx < s.x0 + s.w; xx++) if (!this.cur.has(yy * MW + xx)) this.pearls.add(yy * MW + xx); }
    else for (let k = 1; k <= s.n; k++) {
      const x = s.x + DIRS[s.d][0] * k, y = s.y + DIRS[s.d][1] * k;
      if (y > 3 && y < len && !this.cur.has(y * MW + x)) this.pearls.add(y * MW + x);
    }
    // only on squares some jet really crosses, so every pearl can be reached
    if (tr.reach) for (const k of [...this.pearls]) if (!tr.reach.has(k)) this.pearls.delete(k);
    this.shells = tr.pockets.filter((q) => !this.versus && (!tr.reach || tr.reach.has(q.y * MW + q.x)) && this.r() < 0.7).map((q) => ({ x: q.x, y: q.y }));
    this.anchors = [];
    // one anchor in each of the first four trenches, then two, spread along the trench
    const nAnchors = this.versus ? 0 : level <= 4 ? 1 : 2, span = (len - 18) / Math.max(1, nAnchors);
    for (let a = 0; a < nAnchors; a++) {
      const y0 = Math.floor(12 + span * a), y1 = Math.floor(12 + span * (a + 1));
      const c = [...this.pearls].filter((k) => Math.floor(k / MW) >= y0 && Math.floor(k / MW) < y1);
      if (c.length) { const k = c[this.r.int(0, c.length - 1)]; this.pearls.delete(k); this.anchors.push({ x: k % MW, y: Math.floor(k / MW) }); }
    }
    for (const sh of this.shells) this.pearls.delete(sh.y * MW + sh.x);
    // urchins in the shafts push their spines out on a slow beat; none in the first trench on Story
    // and Easy, so the first dive there is just about learning to jet
    const dens = this.diff.density * (1 + 0.1 * Math.min(6, level - 1)) * (this.versus ? 0.8 : 1);
    this.spikes = [];
    if (level > 1 || !this.diff.assist) for (const s of tr.segs) {
      if (s.cave || s.d === 'l' || s.d === 'r') continue;
      if (s.n < 3 || s.y < 8 || s.y + s.n >= len - 1 || this.r() > 0.2 * dens) continue;
      const k = this.r.int(1, s.n - 1), x = s.x, y = s.y + DIRS[s.d][1] * k;
      if ((tr.stops && tr.stops.has(y * MW + x)) || this.spikes.some((q) => Math.abs(q.x - x) + Math.abs(q.y - y) < 4)) continue;
      this.spikes.push({ kind: 'urchin', x, y, ph: this.r() * 3, cyc: 3.4 / Math.sqrt(this.diff.speed) });
      this.pearls.delete(y * MW + x);
    }
    this.pearlsTotal = this.pearls.size;
    for (const p of this.players) {
      p.done = false; p.bubble = 0;
      if (p.out) continue;
      p.dead = false; p.inv = 1;
      this.startAt(p);
    }
    this.cam = -1;
    this.say(this.versus ? 'RACE ' + level + ' OF ' + this.rounds : 'TRENCH ' + level + ' — DIVE!', 1.6);
  }
  // start places in the chamber, spread across it
  startAt(p) {
    p.x = Math.round(this.spread(p.i, 4, MW - 5)); p.y = 2;
    this.stop(p);
  }
  stop(p) { p.path = null; p.k = 0; p.moving = false; p.queue = null; }

  // Respawn: on a stop of the path near the team, well ahead of the net.
  spawn(p) {
    this.stop(p);
    p.bubble = 0;
    const mates = this.players.filter((q) => q !== p && this.active(q));
    const min = this.netY + 6;
    let target = mates.length ? Math.max(min, Math.min(...mates.map((q) => q.y))) : this.netY + 8;
    const cand = this.nodes.filter((n) => n.y >= min && n.y < this.len);
    if (!cand.length) { p.x = Math.floor(MW / 2); p.y = this.len + 1; this.finish(p); return; }
    let best = cand[0];
    for (const n of cand) if (Math.abs(n.y - target) < Math.abs(best.y - target)) best = n;
    p.x = best.x; p.y = best.y;
  }
  active(q) { return !q.dead && !q.out && !q.done && !(q.bubble > 0); }
  rock(x, y) { return y < 0 || x < 0 || x >= MW || y >= this.MH || (y < this.len && this.T[y][x] === 1); }
  jetFrom(x, y, d) { return jet(this.T, this.cur, this.len, x, y, d); }

  // Which way a player's controls point (keys, stick or a swipe), or null.
  dirOf(i) {
    const ax = Math.abs(i.x || 0), ay = Math.abs(i.y || 0);
    if (Math.max(ax, ay) < 0.5) return null;
    return ax > ay ? (i.x < 0 ? 'l' : 'r') : (i.y < 0 ? 'u' : 'd');
  }
  pressed(i) { return i.leftP ? 'l' : i.rightP ? 'r' : i.upP ? 'u' : i.downP ? 'd' : null; }
  // Touch: one person on a touchscreen swipes. A swipe of 14 px picks a way; keep the finger down to swipe again.
  readSwipe() {
    const tp = this.touches && this.touches[0], h = this.players.find((q) => !q.bot);
    if (!tp || !h) { this.sw = null; return; }
    if (!this.sw || this.sw.id !== tp.id) { this.sw = { id: tp.id, x: tp.x, y: tp.y }; return; }
    const dx = tp.x - this.sw.x, dy = tp.y - this.sw.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
    h.queue = { d: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'l' : 'r') : (dy < 0 ? 'u' : 'd'), t: 0.35 };
    this.sw.x = tp.x; this.sw.y = tp.y;
  }

  update(dt) {
    if (this.over) return;
    this.readSwipe();
    this.raceClock += dt;
    // the net
    const act = this.players.filter((q) => this.active(q));
    if (this.netWait > 0) this.netWait -= dt;
    else {
      // it lowers faster the deeper the team gets: twice its starting speed by the grotto
      // Story and Easy stay gentle; from Normal up the net presses harder
      const base = (this.diff.assist ? 0.5 : 0.75) * 1.05 * 1.1;
      let v = base * this.diff.speed * 1.05 ** Math.min(40, this.level - 1) * (1 + this.depthFrac());
      // never far behind: while the net is well above the screen it hurries to catch up, then
      // drops back to its own speed a few rows before it comes into view
      const far = this.cam - this.netY - this.catchMargin();
      if (far > 0) v *= Math.min(this.diff.assist ? 2.5 : 4, 1 + far * 0.25);
      // a net hold doesn't stop the net: it slows it to a quarter of its speed
      if (this.anchorT > 0) { this.anchorT -= dt; v *= 0.25; }
      this.netY = Math.min(this.len - 1, this.netY + v * dt);
    }
    if (!this.versus && act.length) {
      const gap = Math.min(...act.map((q) => q.y)) - this.netY;
      // while the net is on screen the music turns into a fast time-attack tune, faster the deeper you are
      if (this.netY > this.cam - 0.3 && this.netWait <= 0) this.rush = true;
      else if (this.netY < this.cam - 2.5) this.rush = false;
      this.musicName = this.rush ? 'squid-dive-rush' : null;
      this.musicRate = this.rush ? 1 + 0.15 * this.depthFrac() : 1;
      if (!this.netSeen && this.netY > this.cam - 0.5 && this.netWait <= 0) { this.netSeen = true; this.say('THE NET! PEARLS AND ANCHORS SLOW IT DOWN', 2.2); }
      if (this.holds > 0 && this.anchorT <= 0 && this.netWait <= 0 && gap < 5) { this.holds--; this.anchorT = this.holdTime(); this.sfx('power'); this.say('NET SLOWED!', 0.9); }
    }
    this.extra = this.anchorT > 0 ? 'NET SLOWED ' + Math.ceil(this.anchorT) : this.raceT != null ? 'TIME ' + Math.max(0, Math.ceil(this.raceT)) : (this.versus ? '' : 'NET HOLDS ' + this.holds + '   NEXT ' + this.charge + '/' + this.chargeNeed());
    for (const p of this.players) {
      if (p.dead || p.out || p.done) continue;
      if (p.bubble > 0) { this.bubbleStep(p, dt); continue; }
      this.move(p, dt);
      if (p.done || p.dead) continue;
      if (p.y < this.netY + 0.55) { this.caught(p); continue; }
      if (!(p.inv > 0) && this.hazardAt(p.x, p.y, this.t)) this.hurt(p);
    }
    // rescue: touch a team-mate's bubble to free them
    for (const p of this.players) if (p.bubble > 0 && !p.dead) {
      const by = p.y - this.bubbleRise(p);
      const saver = this.players.find((q) => q !== p && this.active(q) && Math.abs(q.x - p.x) < 0.8 && Math.abs(q.y - by) < 0.8);
      if (saver) {
        p.bubble = 0; p.inv = 1.5; p.x = Math.round(p.x); p.y = Math.round(by); if (this.rock(p.x, p.y)) p.y = Math.round(p.y + 1);
        this.stop(p); this.add(5, saver); this.sfx('extra'); this.say('P' + (saver.i + 1) + ' SAVED P' + (p.i + 1) + '!', 1);
        this.burst(this.sx(p.x), this.sy(p.y), p.color, 14, 80);
      }
    }
    this.updateCam(dt);
    if (this.versus) this.versusFlow(dt);
    else {
      const left = this.players.filter((q) => !q.out && !q.done);
      if (!left.length && this.players.some((q) => q.done)) {
        const nd = this.players.filter((q) => q.done).length;
        this.add(20 * this.level + 5 * nd + (this.pearls.size === 0 ? 50 : 0));
        if (this.pearls.size === 0) this.say('EVERY PEARL! +50', 1.4);
        this.sfx('win');
        this.newTrench(this.level + 1);
      }
    }
  }
  versusFlow(dt) {
    const left = this.players.filter((q) => !q.out && !q.done);
    if (this.raceT != null) this.raceT -= dt;
    if (!left.length || (this.raceT != null && this.raceT <= 0) || this.raceClock > 150) {
      if (this.level >= this.rounds) { this.end(true); return; }
      this.sfx('win');
      this.newTrench(this.level + 1);
    }
  }
  finish(p) {
    p.done = true; this.stop(p);
    if (this.versus) {
      const pts = [3, 2, 1][this.place++] || 0;
      this.add(pts, p);
      this.say('P' + (p.i + 1) + ' +' + pts, 0.8);
      if (this.raceT == null) this.raceT = 15;
    } else this.add(10, p);
    this.sfx('coin');
  }
  // One frame of a player: start a jet when stopped, run along the jet's tiles when moving.
  move(p, dt) {
    const i = p.input;
    const pr = this.pressed(i);
    if (pr) p.queue = { d: pr, t: 0.3 };
    if (p.queue) { p.queue.t -= dt; if (p.queue.t <= 0) p.queue = null; }
    if (!p.moving) {
      p.still = (p.still || 0) + dt;
      const d = (p.queue && p.queue.d) || this.dirOf(i);
      if (d) {
        p.queue = null;
        const j = this.jetFrom(Math.round(p.x), Math.round(p.y), d);
        if (j.path.length) { p.path = j.path; p.k = 0; p.moving = true; p.dir = d; p.wall = null; p.still = 0; p.hint = null; this.sfx('hop'); }
        else { p.dir = d; p.bump = 0.12; }
      }
    }
    if (p.bump > 0) p.bump -= dt;
    if (!p.moving) return;
    let left = JET * dt;
    while (left > 0 && p.moving) {
      const [tx, ty] = p.path[p.k];
      const ddx = tx - p.x, ddy = ty - p.y, dd = Math.abs(ddx) + Math.abs(ddy);
      if (dd <= left) {
        p.x = tx; p.y = ty; left -= dd;
        p.dir = ddx > 0 ? 'r' : ddx < 0 ? 'l' : ddy > 0 ? 'd' : ddy < 0 ? 'u' : p.dir;
        this.enter(p, tx, ty);
        if (p.done) return;
        p.k++;
        if (p.k >= p.path.length) { p.moving = false; p.path = null; p.wall = p.dir; this.sfx('bounce', 0.8 + 0.1 * p.i); }
      } else {
        p.x += Math.sign(ddx) * left; p.y += Math.sign(ddy) * left; left = 0;
      }
      // a hazard met halfway along a jet stops it right there
      if (!(p.inv > 0) && this.hazardAt(p.x, p.y, this.t)) return;
    }
  }
  // A hint for a person who has sat still for a while: an arrow toward the jet that leads to the
  // grotto in the fewest jets. Sooner on the easy difficulties, never on Arcade.
  hintDelay() { return this.versus ? Infinity : [1.5, 2, 3, 5, Infinity][Math.round((this.diff.speed - 0.65) / 0.175)] ?? 3; }
  hintFor(p) {
    if (p.bot || p.moving || p.done || p.dead || p.bubble > 0 || !((p.still || 0) > this.hintDelay())) return null;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (!p.hint || p.hint.x !== x || p.hint.y !== y) { const r = plan(this, x, y, (j) => j.goal); p.hint = { x, y, d: r && r.first }; }
    return p.hint.d;
  }
  // pearls for one net hold: 100 on Normal, fewer on Story and Easy, more on Hard and Arcade
  chargeNeed() { return { Story: 50, Easy: 75, Normal: 100, Hard: 120, Arcade: 150 }[this.diff.name] ?? 100; }
  // how many rows above the screen the net stops hurrying: further on the gentle levels
  catchMargin() { return this.diff.assist ? 8 : this.diff.speed > 1 ? 3 : 5; }
  // How far down the trench the team is (0 at the top, 1 at the grotto), by its hindmost diver.
  depthFrac() {
    const act = this.players.filter((q) => this.active(q));
    const y = act.length ? Math.min(...act.map((q) => q.y)) : this.netY;
    return Math.max(0, Math.min(1, y / this.len));
  }
  // A hold slows the net for 5 seconds near the top, down to 2 seconds by the grotto.
  holdTime() { return (5 - 3 * this.depthFrac()) / 2; }
  gainHold(msg) {
    if (this.holds >= 3) { this.add(5); this.say(msg.split('!')[0] + '! +5', 0.8); this.sfx('pick'); return; }
    this.holds++; this.sfx('power'); this.say(msg, 1.1);
  }
  enter(p, x, y) {
    const k = y * MW + x;
    if (this.pearls.delete(k)) { this.add(1, p); this.sfx('pick', 1.6); if (++this.charge >= this.chargeNeed()) { this.charge = 0; this.gainHold('PEARLS! +1 NET HOLD'); } }
    for (const sh of this.shells) if (!sh.got && sh.x === x && sh.y === y) { sh.got = true; this.add(5, p); this.sfx('coin'); this.burst(this.sx(x), this.sy(y), mix('#f4e2c4', this.pal.fg, 0.2), 14, 70); }
    for (const an of this.anchors) if (!an.got && an.x === x && an.y === y) { an.got = true; this.add(2, p); this.gainHold('ANCHOR! +1 NET HOLD'); }
    if (y >= this.len) { p.y = Math.min(y, this.len + 1); this.finish(p); }
  }
  // Is there a hazard at tile position (x, y) at time t?
  hazardAt(x, y, t) {
    for (const u of this.spikes) if (this.spinesOut(u, t) && Math.abs(u.x - x) < 0.6 && Math.abs(u.y - y) < 0.6) return true;
    return false;
  }
  spinePhase(u, t) { return ((t + u.ph) % u.cyc) / u.cyc; } // 0..1
  spinesOut(u, t) { const out = SPINE_OUT / u.cyc; return this.spinePhase(u, t) > 1 - out; }
  // Stung by an urchin: with a team-mate still diving you float off in a bubble and can
  // be saved; alone (or in versus) it costs a life.
  hurt(p) {
    if (!this.versus && this.players.some((q) => q !== p && this.active(q))) {
      p.bubble = this.bubbleTime(); p.bubbleAt = p.y; this.stop(p);
      this.sfx('hit'); this.shake = 0.15; this.say('P' + (p.i + 1) + ' IN A BUBBLE — SWIM TO THEM!', 1.2);
      return;
    }
    this.kill(p, { force: true });
  }
  // The net reaches a squid: in co-op, while a team-mate is still well ahead of the net, it is swept
  // along to them and loses nothing; otherwise it costs a life.
  caught(p) {
    this.sfx('splash');
    const ahead = this.players.some((q) => q !== p && this.active(q) && q.y >= this.netY + 6);
    if (!this.versus && ahead) {
      this.burst(this.sx(p.x), this.sy(p.y), p.color, 10, 60);
      this.spawn(p); p.inv = 2;
      this.say('P' + (p.i + 1) + ' SWEPT ALONG TO THE TEAM', 1);
      return;
    }
    this.kill(p, { force: true });
  }
  // a bubble floats up slowly, toward the net
  bubbleTime() { return this.diff.assist ? 14 : 10; }
  bubbleRise(p) { return Math.min(2.5, (this.bubbleTime() - p.bubble) * 0.15); }
  bubbleStep(p, dt) {
    p.bubble -= dt;
    if (p.y - this.bubbleRise(p) < this.netY + 0.6 || p.bubble <= 0) { p.bubble = 0; p.y -= 0; this.kill(p, { force: true }); }
  }
  updateCam(dt) {
    const who = this.players.filter((q) => !q.dead && !q.out && !q.done).map((q) => q.y - (q.bubble > 0 ? this.bubbleRise(q) : 0));
    let want;
    if (!who.length) want = this.players.some((q) => q.done) && this.players.every((q) => q.done || q.out || q.dead) ? this.len + 5 - VIS : this.cam;
    else {
      const a = Math.min(...who), b = Math.max(...who);
      want = Math.max(a - 5, b - (VIS - 5));
      want = Math.min(want, a - 2);
    }
    want = Math.max(want, this.netY - 2.5, -1);
    want = Math.min(want, this.MH - VIS);
    if (this.cam < -0.5 && want <= -0.5) { this.cam = want; return; }
    this.cam += (want - this.cam) * Math.min(1, dt * 4);
  }
  sx(x) { return OX + x * TS + 8; }
  sy(y) { return OY + (y - this.cam) * TS + 8; }

  // ---------- drawing ----------
  colours() {
    const P = this.pal;
    if (this.C && this.C.P === P) return this.C;
    const dark = P.mode === 'dark';
    const water = P.water ? mix(P.water, P.bg, dark ? 0.35 : 0.2) : mix(P.bg, P.cyan, dark ? 0.12 : 0.18);
    const rockBase = P.land || mix(P.green, P.bg, 0.5);
    this.C = {
      P, water, deep: mix(water, P.bg, 0.5),
      rock: mix(rockBase, P.bg, dark ? 0.55 : 0.25), rim: mix(rockBase, P.fg, dark ? 0.15 : 0.05), speck: mix(rockBase, P.bg, dark ? 0.3 : 0.45),
      coral: [P.pink, P.orange, P.cyan].map((c) => mix(mix(c, rockBase, 0.5), P.bg, dark ? 0.45 : 0.2)),
      foe: foe(P), net: mix(P.fg, P.bg, 0.25), cur: mix(P.cyan, water, 0.35),
    };
    return this.C;
  }
  draw(g) {
    const P = this.pal, C = this.colours();
    g.rect(0, OY, 640, 338, C.deep);
    g.save();
    g.clip(OX, OY, MW * TS, 338);
    g.rect(OX, OY, MW * TS, 338, C.water);
    // light shafts from above
    g.alpha(0.07);
    for (let k = 0; k < 4; k++) { const x = OX + 40 + k * 90 + Math.sin(this.t * 0.4 + k) * 12; g.poly([x, OY, x + 26, OY, x + 70, OY + 338, x + 30, OY + 338], P.fg); }
    g.alpha(1);
    const y0 = Math.floor(this.cam), y1 = Math.min(this.MH - 1, Math.ceil(this.cam + VIS) + 1);
    this.drawRock(g, C, y0, y1);
    this.drawScenery(g, C, y0, y1);
    // grotto: a glowing floor and a sign
    const gy = OY + (this.len - this.cam) * TS;
    if (gy < 360) {
      g.alpha(0.25); g.rect(OX + TS, gy, (MW - 2) * TS, 4 * TS, P.cyan); g.alpha(1);
      g.text('GROTTO', 320, gy + 20, { size: 12, color: P.fg, align: 'center', bold: true });
    }
    // pearls, shells, anchors
    for (const k of this.pearls) {
      const x = k % MW, y = Math.floor(k / MW);
      if (y < y0 - 1 || y > y1) continue;
      g.circle(this.sx(x), this.sy(y), 2, P.fg);
    }
    for (const sh of this.shells) if (!sh.got) this.drawShell(g, this.sx(sh.x), this.sy(sh.y));
    for (const an of this.anchors) if (!an.got) this.drawAnchor(g, this.sx(an.x), this.sy(an.y) + Math.sin(this.t * 3) * 1.5, P.cyan);
    for (const u of this.spikes) this.drawUrchin(g, u, C);
    for (const p of this.players) {
      if (p.out || (p.dead && !(p.bubble > 0)) || (this.hidden(p) && !(p.bubble > 0))) continue;
      if (p.done) { this.drawSquid(g, p, OX + (3 + p.i * 5) * TS + 8, gy + 3 * TS, 'u'); continue; }
      // squids pass through each other; ones resting on the same square fan out a little so all show
      const same = p.moving ? [p] : this.players.filter((q) => !q.moving && !q.dead && !q.done && !q.out && !(q.bubble > 0) && Math.round(q.x) === Math.round(p.x) && Math.round(q.y) === Math.round(p.y));
      const o = same.length > 1 ? [[-4, -3], [4, 3], [4, -3], [-4, 3]][same.indexOf(p)] : [0, 0];
      if (p.bubble > 0) this.drawBubble(g, p, this.sx(p.x), this.sy(p.y - this.bubbleRise(p)));
      else { this.drawSquid(g, p, this.sx(p.x) + o[0], this.sy(p.y) + o[1]); const h = this.hintFor(p); if (h) this.drawHint(g, p, h); }
    }
    this.drawNet(g, C);
    g.restore();
    this.drawSides(g, C);
    // anyone off the bottom of the screen: an arrow in their colour
    for (const p of this.players) {
      if (p.dead || p.out || p.done) continue;
      const y = this.sy(p.y);
      if (y > 360) g.poly([this.sx(p.x) - 6, 348, this.sx(p.x) + 6, 348, this.sx(p.x), 357], p.color);
    }
  }
  // Three chevrons in the squid's colour sliding out the way the hint points.
  drawHint(g, p, d) {
    const [dx, dy] = DIRS[d], px = -dy, py = dx, x0 = this.sx(p.x), y0 = this.sy(p.y);
    for (let k = 0; k < 3; k++) {
      const o = 12 + k * 7 + ((this.t * 14) % 7), cx = x0 + dx * o, cy = y0 + dy * o;
      g.alpha(0.85 - k * 0.25);
      g.line(cx - dx * 3 + px * 4, cy - dy * 3 + py * 4, cx, cy, p.color, 2);
      g.line(cx - dx * 3 - px * 4, cy - dy * 3 - py * 4, cx, cy, p.color, 2);
    }
    g.alpha(1);
  }
  // A shell: a nautilus seen from the side, cream with brown tiger stripes and a soft glow,
  // with no outline, sized to sit inside one tunnel square.
  drawShell(g, x, y) {
    const P = this.pal, c2 = g.ctx, cream = mix('#f4e2c4', P.fg, 0.2), stripe = mix('#b5652a', P.bg, 0.15), dark = mix('#5a3418', P.bg, 0.2);
    y += Math.sin(this.t * 3 + x) * 1;
    g.glow(cream, 6);
    c2.fillStyle = cream; c2.beginPath(); c2.arc(x - 1, y, 6, 0, Math.PI * 2); c2.fill();
    c2.beginPath(); c2.ellipse(x + 3.5, y + 0.5, 3, 5.5, 0.2, 0, Math.PI * 2); c2.fill();
    g.noGlow();
    c2.save(); c2.beginPath(); c2.arc(x - 1, y, 6, 0, Math.PI * 2); c2.clip();
    c2.strokeStyle = stripe; c2.lineWidth = 1.4;
    for (let k = 0; k < 5; k++) { const a = Math.PI * (0.65 + k * 0.32); c2.beginPath(); c2.moveTo(x - 1 + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5); c2.quadraticCurveTo(x - 1 + Math.cos(a + 0.3) * 5, y + Math.sin(a + 0.3) * 5, x - 1 + Math.cos(a + 0.55) * 7, y + Math.sin(a + 0.55) * 7); c2.stroke(); }
    c2.restore();
    c2.fillStyle = dark; c2.beginPath(); c2.ellipse(x + 4, y + 1, 1.6, 3.6, 0.2, 0, Math.PI * 2); c2.fill();
    c2.fillStyle = stripe; c2.beginPath(); c2.arc(x - 1.5, y - 0.5, 1.8, 0, Math.PI * 2); c2.fill();
    if ((this.t * 0.8 + x * 0.05) % 2 < 0.3) { g.line(x - 3, y - 6, x - 3, y - 2, P.fg, 1); g.line(x - 5, y - 4, x - 1, y - 4, P.fg, 1); }
  }
  drawAnchor(g, x, y, c) {
    g.ring(x, y - 5, 2, c, 1.5);
    g.line(x, y - 3, x, y + 5, c, 2);
    g.line(x - 4, y - 1, x + 4, y - 1, c, 1.5);
    g.line(x - 5, y + 2, x, y + 6, c, 2); g.line(x + 5, y + 2, x, y + 6, c, 2);
  }
  drawUrchin(g, u, C) {
    const x = this.sx(u.x), y = this.sy(u.y), ph = this.spinePhase(u, this.t), out = SPINE_OUT / u.cyc, warn = SPINE_WARN / u.cyc;
    const s = ph > 1 - out ? 7.5 : ph > 1 - out - warn ? 3 + 2 * Math.sin(this.t * 40) * 0.5 + 1.5 : 2.5;
    for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 + 0.2; g.line(x, y, x + Math.cos(a) * (3 + s), y + Math.sin(a) * (3 + s), C.foe, 1.5); }
    g.circle(x, y, 4, mix(C.foe, this.pal.bg, 0.35));
    g.rect(x - 1, y - 1, 2, 2, this.pal.fg);
  }
  // A squid: a pointed mantle, two eyes and tentacles that trail behind a jet and grip the rock it stops on.
  drawSquid(g, p, x, y, faceOverride) {
    const P = this.pal, c = p.color, hi = mix(c, P.fg, 0.5), d = faceOverride || (p.moving ? p.dir : p.wall) || 'd';
    // the mantle points the way the squid moves (or, once stopped, away from the rock it holds)
    const point = p.moving ? d : BACK[d];
    const [fx, fy] = DIRS[point], px = -fy, py = fx;
    const bump = p.bump > 0 ? 2 : 0;
    const bx = x - DIRS[d][0] * bump, by = y - DIRS[d][1] * bump;
    g.glow(c, 8);
    g.poly([bx + fx * 8, by + fy * 8, bx + px * 5 - fx * 2, by + py * 5 - fy * 2, bx - px * 5 - fx * 2, by - py * 5 - fy * 2], c);
    g.noGlow();
    g.circle(bx - fx * 1, by - fy * 1, 4.5, c);
    g.circle(bx + fx * 3 + px * 1.5, by + fy * 3 + py * 1.5, 1.4, hi);
    // tentacles
    const wav = p.moving ? 0 : Math.sin(this.t * 6 + p.i) * 1.2;
    for (const k of [-3, -1, 1, 3]) {
      const tl = p.moving ? 7 : 5;
      const ex = bx - fx * (4 + tl) + px * (k * (p.moving ? 0.6 : 1.3)) + py * wav, ey = by - fy * (4 + tl) + py * (k * (p.moving ? 0.6 : 1.3)) - px * wav;
      g.line(bx - fx * 4 + px * k * 0.6, by - fy * 4 + py * k * 0.6, ex, ey, c, 1.5);
    }
    // eyes
    for (const s of [-1, 1]) { g.rect(bx - fx * 1 + px * s * 2 - 1, by - fy * 1 + py * s * 2 - 1, 2.5, 2.5, P.fg); g.rect(bx - fx * 1 + px * s * 2 - 0.5 + fx, by - fy * 1 + py * s * 2 - 0.5 + fy, 1.2, 1.2, P.bg); }
    // ink puffs behind a jet
    if (p.moving && Math.floor(this.t * 30) % 3 === 0) this.particles.push({ x: bx - fx * 10, y: by - fy * 10, vx: -fx * 20 + (this.r() - 0.5) * 20, vy: -fy * 20 + (this.r() - 0.5) * 20, life: 0.25, color: mix(P.bg, P.fg, 0.2) });
  }
  drawBubble(g, p, x, y) {
    const P = this.pal, left = p.bubble;
    this.drawSquid(g, { ...p, moving: false, wall: 'd', bump: 0 }, x, y);
    g.ring(x, y, 11 + Math.sin(this.t * 4) * 1, mix(P.fg, P.cyan, 0.4), 1.5);
    g.circle(x - 5, y - 5, 2, P.fg);
    if (left < 3 && Math.floor(this.t * 6) % 2) g.ring(x, y, 13, p.color, 1);
    g.text(String(Math.ceil(left)), x, y - 24, { size: 9, color: p.color, align: 'center', bold: true });
  }
  drawNet(g, C) {
    const P = this.pal, y = OY + (this.netY - this.cam) * TS;
    if (y < OY - 4) return;
    g.alpha(0.55); g.rect(OX, OY, MW * TS, Math.max(0, y - OY), mix(P.bg, C.water, 0.4)); g.alpha(1);
    const top = Math.max(OY - 40, y - 48), sway = Math.sin(this.t * 1.5) * 2;
    for (let k = 0; k <= MW * TS; k += 12) g.line(OX + k + sway, top, OX + k - sway, y, C.net, 1);
    for (let yy = y; yy > top; yy -= 10) g.line(OX, yy, OX + MW * TS, yy, C.net, 1);
    // floats along the bottom edge
    g.line(OX, y, OX + MW * TS, y, C.net, 2);
    for (let k = 8; k < MW * TS; k += 32) g.circle(OX + k + sway, y + 1, 3, this.anchorT > 0 ? P.cyan : P.red);
  }
  // The rock: solid tiles with a rim where they meet water, and slightly rounded corners,
  // both outside corners of rock and inside corners of a tunnel.
  drawRock(g, C, y0, y1) {
    const c2 = g.ctx, R = CORNER, rock = (x, y) => this.rock(x, y), open = (x, y) => !this.rock(x, y) && y >= 0;
    const SX = (x) => OX + x * TS, SY = (y) => OY + (y - this.cam) * TS, ya = Math.max(0, y0 - 1);
    for (let y = ya; y <= y1; y++) for (let x = 0; x < MW; x++) if (rock(x, y)) {
      g.rect(SX(x) - 0.5, SY(y) - 0.5, TS + 1, TS + 1, C.rock);
      const h = (x * 73856093) ^ (y * 19349663);
      if ((h & 7) === 0) g.rect(SX(x) + 4 + (h >> 4 & 7), SY(y) + 5 + (h >> 8 & 5), 2, 2, C.speck);
    }
    c2.strokeStyle = C.rim; c2.lineWidth = 2; c2.lineCap = 'round';
    for (let y = ya; y <= y1; y++) for (let x = 0; x < MW; x++) {
      if (!rock(x, y)) continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (!open(x + dx, y + dy)) continue;
        // each end of this edge that turns a corner stops where the corner's curve starts
        const horiz = dy !== 0;
        const endA = horiz ? open(x - 1, y) || rock(x - 1, y + dy) : open(x, y - 1) || rock(x + dx, y - 1);
        const endB = horiz ? open(x + 1, y) || rock(x + 1, y + dy) : open(x, y + 1) || rock(x + dx, y + 1);
        const a = endA ? R : 0, b = TS - (endB ? R : 0);
        c2.beginPath();
        if (horiz) { const yy = SY(y) + (dy > 0 ? TS : 0); c2.moveTo(SX(x) + a, yy); c2.lineTo(SX(x) + b, yy); }
        else { const xx = SX(x) + (dx > 0 ? TS : 0); c2.moveTo(xx, SY(y) + a); c2.lineTo(xx, SY(y) + b); }
        c2.stroke();
      }
    }
    const curve = (px, py, cx, cy, fill) => {
      const ox = px - cx * R, oy = py - cy * R, aH = cy > 0 ? Math.PI / 2 : -Math.PI / 2, aV = cx > 0 ? 0 : Math.PI;
      let d = aV - aH; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI;
      c2.fillStyle = fill; c2.beginPath(); c2.moveTo(px, py); c2.lineTo(ox, py); c2.arc(ox, oy, R, aH, aV, d < 0); c2.closePath(); c2.fill();
      c2.beginPath(); c2.arc(ox, oy, R, aH, aV, d < 0); c2.stroke();
    };
    for (let y = ya; y <= y1; y++) for (let x = 0; x < MW; x++) for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = SX(x) + (cx > 0 ? TS : 0), py = SY(y) + (cy > 0 ? TS : 0);
      if (rock(x, y) && open(x + cx, y) && open(x, y + cy)) curve(px, py, cx, cy, C.water);
      else if (open(x, y) && rock(x + cx, y) && rock(x, y + cy) && rock(x + cx, y + cy)) curve(px, py, cx, cy, C.rock);
    }
    c2.lineCap = 'butt';
  }
  // Coral, sea life and fossils set in the thick rock between tunnels.
  drawScenery(g, C, y0, y1) {
    const P = this.pal, S = this.sceneCols();
    for (const d of this.scenery || []) {
      if (d.y < y0 - 2 || d.y > y1 + 2) continue;
      const px = OX + d.x * TS + 8, py = OY + (d.y - this.cam) * TS + 8;
      g.save(); g.translate(px, py); g.scale(1.9); g.translate(-px, -py);
      this.drawPiece(g, d.kind, d.h, px, py + 2, S, d.y);
      g.restore();
    }
  }
  // The colours scenery uses, made from the theme: soft coral colours and a fossil tint.
  sceneCols() {
    const P = this.pal, C = this.colours();
    if (this.SC && this.SC.P === P) return this.SC;
    const dark = P.mode === 'dark';
    this.SC = {
      P, dark,
      coral: [P.pink, P.orange, P.purple, P.cyan, P.yellow].map((c) => mix(mix(c, C.rock, 0.25), P.bg, dark ? 0.3 : 0.1)),
      fossil: mix(C.rock, P.fg, dark ? 0.32 : 0.28), crab: mix(P.red, C.rock, 0.3), glass: mix(P.green, C.rock, 0.3), weed: mix(P.green, P.bg, dark ? 0.35 : 0.15),
    };
    return this.SC;
  }
  drawPiece(g, kind, h, sx, sy, S, seed) {
    const cc = S.coral[(h >>> 9) % S.coral.length], P = this.pal;
    if (kind < 2) ART.staghorn(g, cc, sx, sy + 6, 18, h & 1 ? 1 : -1, h);
    else if (kind === 2) ART.bottle(g, S.glass, sx, sy);
    else if (kind === 3) ART.fan(g, cc, sx, sy + 6, 9, P.bg);
    else if (kind === 4) ART.ammonite(g, S.fossil, sx, sy - 2, 5.5);
    else if (kind === 5) ART.fishBones(g, S.fossil, sx, sy - 2, 0.75, h & 1);
    else if (kind === 6) ART.starfish(g, cc, sx, sy - 2, 5, h);
    else if (kind === 7) ART.anemone(g, cc, sx, sy + 4, this.t, mix(cc, '#ffffff', 0.4), mix(cc, '#000000', 0.3));
    else if (kind === 8) ART.crab(g, S.crab, sx, sy, this.t + seed);
    else if (kind === 9) ART.sponge(g, cc, sx, sy + 2, mix(cc, '#000000', 0.45));
    else if (kind === 10) ART.seaGlass(g, S.coral, sx, sy, h);
    else ART.tubes(g, cc, sx - 6, sy + 6, 3, mix(cc, '#ffffff', 0.4));
  }
  // The rock walls either side of the trench: a few boulders that scroll a little slower than the
  // trench, coral, starfish, seaweed and fossils, with the gauge and panel text on dark plates.
  drawWalls(g, C) {
    const P = this.pal, S = this.sceneCols(), dark = S.dark;
    for (const [side, x0, w] of [[0, 0, OX], [1, OX + MW * TS, 640 - OX - MW * TS]]) {
      g.save(); g.clip(x0, OY, w, 338);
      g.rect(x0, OY, w, 338, mix(C.rock, P.bg, 0.25));
      const off = this.cam * TS * 0.6, B = 46, b0 = Math.floor(off / B) - 1;
      for (let b = b0; b < b0 + 10; b++) {
        const by = OY + b * B - off;
        for (let col = 0; col < 3; col++) {
          const h = hash2(b * 3 + col, side + 7);
          if (h % 10 !== 0) continue; // only about one boulder in ten
          const bw = w / 3, cx = x0 + col * bw + bw / 2 + ((h & 15) - 8), cy = by + ((h >> 4) & 15), r = 18 + ((h >> 8) & 7);
          const pts = []; for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, rr = r * (0.75 + ((h >> (k + 3)) & 3) * 0.1); pts.push(cx + Math.cos(a) * rr * 1.15, cy + Math.sin(a) * rr * 0.85); }
          g.poly(pts, mix(C.rock, P.fg, dark ? 0.06 + (h & 3) * 0.025 : 0.04));
          g.poly([pts[8], pts[9], pts[10], pts[11], cx, cy], mix(C.rock, P.fg, dark ? 0.12 : 0.1));
        }
      }
      for (let b = b0; b < b0 + 10; b++) {
        if (b & 1) continue;
        const h = hash2(b, side * 31 + 5), by = OY + b * B - off + 20, bx = x0 + 10 + (h % (w - 20)), kind = (h >>> 6) % 7;
        const cc = S.coral[(h >>> 10) % S.coral.length];
        g.save(); g.translate(bx, by); g.scale(1.6); g.translate(-bx, -by);
        if (kind < 2) ART.staghorn(g, cc, bx, by + 10, 30 + (h & 7), side ? -1 : 1, h);
        else if (kind === 2) ART.fan(g, cc, bx, by + 12, 15 + (h & 3), P.bg);
        else if (kind === 3) ART.ammonite(g, S.fossil, bx, by, 8 + (h & 3));
        else if (kind === 4) ART.fishBones(g, S.fossil, bx, by, 1.2, h & 1);
        else if (kind === 5) { ART.tubes(g, cc, bx - 6, by + 10, 4, mix(cc, '#ffffff', 0.4)); ART.starfish(g, S.coral[(h >>> 3) % 5], bx + 14, by + 8, 5, h); }
        else ART.starfish(g, cc, bx, by, 6, h);
        g.restore();
        if ((h >>> 13) % 3 === 0) { const sx = x0 + 6 + ((h >>> 15) % (w - 12)); for (let k = 0; k < 8; k++) g.circle(sx + Math.sin(this.t * 1.5 + k * 0.6 + b) * (k * 0.5), by + 14 - k * 4, 1.6, S.weed); }
      }
      // a soft shadow on the trench side, so the trench looks deeper than the walls
      const grd = g.ctx.createLinearGradient(side ? x0 : x0 + w, 0, side ? x0 + 14 : x0 + w - 14, 0);
      grd.addColorStop(0, 'rgba(0,0,0,0.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.ctx.fillStyle = grd; g.ctx.fillRect(side ? x0 : x0 + w - 14, OY, 14, 338);
      g.restore();
    }
    const plaque = (x, y, w, h) => { g.alpha(0.78); g.rect(x, y, w, h, mix(C.deep, P.bg, 0.4)); g.alpha(1); g.frame(x, y, w, h, mix(C.rim, P.bg, 0.3), 1); };
    plaque(26, OY + 18, 36, 300);
    const rx = OX + MW * TS + (640 - OX - MW * TS) / 2;
    plaque(rx - 48, OY + 30, 96, this.versus ? 40 : 190);
  }
  // The rock either side, a depth gauge on the left and the trench's name on the right.
  drawSides(g, C) {
    const P = this.pal;
    this.drawWalls(g, C);
    // depth gauge: the trench top to bottom, the net and each squid
    const gx = 40, gt = OY + 40, gh = 260;
    g.rect(gx, gt, 8, gh, C.deep); g.frame(gx - 1, gt - 1, 10, gh + 2, C.rim, 1);
    const at = (yy) => gt + Math.max(0, Math.min(1, yy / this.len)) * gh;
    g.rect(gx, gt, 8, Math.max(0, at(this.netY) - gt), mix(P.red, C.deep, 0.4));
    for (const p of this.players) if (!p.out) g.rect(gx + 10 + (p.i % 2) * 6, at(p.done ? this.len : p.y) - 2, 5, 4, p.color);
    g.text('DEPTH', gx + 4, gt - 14, { size: 8, color: P.dim, align: 'center' });
    g.text('GOAL', gx + 4, gt + gh + 6, { size: 8, color: P.dim, align: 'center' });
    const rx = OX + MW * TS + (640 - OX - MW * TS) / 2;
    g.text(this.versus ? 'RACE' : 'TRENCH', rx, OY + 40, { size: 9, color: P.dim, align: 'center' });
    g.text(String(this.level), rx, OY + 54, { size: 20, color: P.fg, align: 'center', bold: true });
    if (this.netWait > 0) g.text('NET IN ' + Math.ceil(this.netWait), rx, OY + 100, { size: 9, color: P.red, align: 'center', bold: true });
    if (!this.versus) {
      // net holds: three anchor slots, and a bar that fills with pearls toward the next one
      g.text('NET HOLDS', rx, OY + 130, { size: 9, color: P.dim, align: 'center' });
      for (let k = 0; k < 3; k++) { const ax = rx - 24 + k * 24, c = k < this.holds ? P.cyan : mix(P.dim, P.bg, 0.5); this.drawAnchor(g, ax, OY + 156, c); }
      const bw = 70, f = this.charge / this.chargeNeed();
      g.rect(rx - bw / 2, OY + 172, bw, 6, C.deep); g.rect(rx - bw / 2, OY + 172, bw * f, 6, P.fg); g.frame(rx - bw / 2 - 1, OY + 171, bw + 2, 8, C.rim, 1);
      g.text(this.charge + '/' + this.chargeNeed() + ' PEARLS', rx, OY + 184, { size: 8, color: P.dim, align: 'center' });
      if (this.anchorT > 0) g.text('NET SLOWED ' + Math.ceil(this.anchorT), rx, OY + 204, { size: 9, color: P.cyan, align: 'center', bold: true });
    }
  }
}

// ---------- computer players ----------

// The bots' map: every stop and, for each way, where that jet ends and which tiles it crosses.
function botGraph(g) {
  if (g.graph) return g.graph;
  const memo = new Map();
  g.graph = {
    jet(x, y, d) {
      const k = (y * MW + x) * 4 + 'lrud'.indexOf(d);
      if (!memo.has(k)) memo.set(k, g.jetFrom(x, y, d));
      return memo.get(k);
    },
    // jets needed from each stop to reach the grotto (or a target tile set), by breadth-first search backwards
    dist: new Map(),
  };
  return g.graph;
}
// Number of jets to reach a goal from (x, y): goal(j) says whether a jet counts (reaches the grotto, crosses a bubble).
function plan(g, x0, y0, goal, maxN = 3000) {
  const G = botGraph(g), start = y0 * MW + x0, prev = new Map([[start, null]]), q = [start];
  for (let i = 0; i < q.length && i < maxN; i++) {
    const k = q[i], x = k % MW, y = (k - x) / MW;
    for (const d of 'lrud') {
      const j = G.jet(x, y, d);
      if (!j.path.length) continue;
      if (goal(j)) { let f = d, c = k; while (prev.get(c)) { f = prev.get(c).d; c = prev.get(c).k; } return { first: f, jets: 0 }; }
      const nk = j.y * MW + j.x;
      if (!prev.has(nk)) { prev.set(nk, { k, d }); q.push(nk); }
    }
  }
  return null;
}

// Would a jet from (x, y) going d pass every hazard safely, starting a moment from now?
function safeJet(g, x, y, d) {
  const j = g.jetFrom(x, y, d);
  let t = 0;
  for (const [tx, ty] of j.path) {
    t += 1 / JET;
    for (const u of g.spikes) if (Math.abs(u.x - tx) < 0.7 && Math.abs(u.y - ty) < 0.7 && [-0.1, -0.03, 0.04, 0.12, 0.2].some((e) => g.spinesOut(u, g.t + t + e))) return false;
  }
  return true;
}

const def = {
  id: 'squid-dive',
  title: 'Squid Dive',
  genre: 'Slide maze',
  blurb: 'Jet down a reef trench to the grotto, ahead of a slow fishing net. A squid only stops when it hits rock, so plan each jet. Mind the urchins, grab the pearls and pop team-mates out of their bubbles.',
  controls: 'Stick/arrows (or swipe on a touchscreen): jet that way until you hit rock.  Squids pass through each other.  Touch a team-mate\'s bubble to free them.',
  versus: 'A race down three trenches with the net behind you: first into the grotto scores 3, second 2, third 1.',
  versusShort: 'A race down three trenches.',
  versusName: 'Trench race',
  turns: true,
  touchDrag: true, // one person on a touchscreen swipes (see readSwipe)
  icon: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXoXXoXX', '.XXXXXX.', '.X.XX.X.', 'X..XX..X', '..X..X..'],
  // Bot: take the fewest jets to the grotto; in co-op swim to a bubbled team-mate first when one is
  // close. Before each jet it checks that the urchins on the way will have their spines in when it
  // passes, and waits at the stop if not (unless the net is close).
  bot(g, p, m) {
    if (p.done || p.moving || p.bubble > 0) return {};
    const x = Math.round(p.x), y = Math.round(p.y);
    let pick = null;
    const bubbles = g.players.filter((q) => q !== p && q.bubble > 0 && !q.dead);
    if (bubbles.length && m.skill > 0.2) {
      const hits = (j) => j.path.some(([tx, ty]) => bubbles.some((b) => Math.abs(tx - b.x) < 0.8 && Math.abs(ty - (b.y - g.bubbleRise(b))) < 0.9));
      const r = plan(g, x, y, hits, 400);
      if (r) pick = r.first;
    }
    if (!pick) {
      const r = plan(g, x, y, (j) => j.goal);
      pick = r && r.first;
    }
    // now and then a clumsier bot jets the wrong way
    if (!pick || m.rnd() < (1 - m.skill) * 0.25) {
      const ways = [...'lrud'].filter((d) => g.jetFrom(x, y, d).path.length && d !== 'u');
      if (ways.length && (!pick || m.rnd() < 0.5)) pick = ways[Math.floor(m.rnd() * ways.length)];
    }
    if (!pick) return {};
    // timing: walk the jet's tiles at jet speed and see whether a hazard would be there
    const netNear = y - g.netY < 3;
    const careful = !netNear && m.skill > 0.25;
    if (careful && !safeJet(g, x, y, pick)) return {};
    const [dx, dy] = DIRS[pick];
    // Company: don't jet on the heels of a team-mate who just left this way, nor onto a square where one is
    // resting. It waits a moment for its turn (never long, and not with the net close).
    if (!netNear) {
      const end = g.jetFrom(x, y, pick), mates = g.players.filter((q) => q !== p && !q.done && !q.dead && !q.out);
      const taken = end.path.length && mates.some((q) => !q.moving && Math.abs(q.x - end.x) < 0.6 && Math.abs(q.y - end.y) < 0.6);
      const heels = mates.some((q) => q.moving && q.dir === pick && (q.x - p.x) * dx + (q.y - p.y) * dy > -0.1 && (q.x - p.x) * dx + (q.y - p.y) * dy < 3 && Math.abs((q.x - p.x) * dy) + Math.abs((q.y - p.y) * dx) < 0.6);
      const first = mates.some((q) => !q.moving && (!q.bot || q.i < p.i) && q.bubble <= 0 && Math.abs(q.x - p.x) < 0.6 && Math.abs(q.y - p.y) < 0.6);
      if (taken || heels || first) {
        if (m.waitAt !== y * 100 + x) { m.waitAt = y * 100 + x; m.waitT = g.t; }
        if (g.t - m.waitT < 0.9 + 0.3 * p.i) return {};
      }
    }
    return { x: dx, y: dy, tap: true };
  },
  Game: SquidDive,
};
SquidDive.bot = def.bot; // (the how-to clips drive players with it)
export default def;
