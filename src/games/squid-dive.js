// Squid Dive — jet down a reef trench, sliding until a rock stops you, ahead of the fishing net. GPL-3.0-or-later.
//
// Movement is the one rule: press a direction and your squid jets that way until it hits rock. Every
// trench is made fresh from a random walk of jets that always leads to the grotto at the bottom, and
// the whole trench is checked before play: from every place you can stop, the grotto can still be
// reached (no dead traps). Sea currents turn a jet as you pass over them.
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
const SPINE_OUT = 1.0, SPINE_WARN = 0.45;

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
        // carve; sometimes the corner becomes a current that turns the jet instead of a rock stop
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
  // currents: some corners turn into currents pointing the way the next jet goes (the node stops being a stop)
  for (let i = 1; i < segs.length - 1; i++) {
    if (segs[i].cave || segs[i].side || segs[i + 1].cave || segs[i + 1].side) continue;
    const s = segs[i], nx = s.x + DIRS[s.d][0] * s.n, ny = s.y + DIRS[s.d][1] * s.n, nxt = segs[i + 1];
    if (s.final) continue;
    if (ny < 10 || r() > 0.14 + 0.03 * Math.min(4, level)) continue;
    if (cur.has(key(nx, ny))) continue;
    cur.set(key(nx, ny), nxt.d);
    const ni = nodes.findIndex((q) => q.x === nx && q.y === ny);
    if (ni > 0) nodes[ni].current = true;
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
  tr.stops = new Set(stopGraph(tr).seen.keys());
  return tr;
}

// Every place reachable from the start chamber must still lead to the grotto, and no jet may loop.
function stopGraph(tr) {
  const { T, cur, len } = tr, seen = new Map(), q = [];
  const add = (x, y) => { const k = y * MW + x; if (!seen.has(k)) { seen.set(k, { x, y, out: {} }); q.push(k); } };
  for (let x = 1; x < MW - 1; x++) add(x, 2);
  let bad = false;
  for (let i = 0; i < q.length; i++) {
    const n = seen.get(q[i]);
    for (const d of 'lrud') {
      const j = jet(T, cur, len, n.x, n.y, d);
      if (j.loop) bad = true;
      if (!j.path.length) continue;
      if (j.goal) { n.out[d] = 'goal'; continue; }
      n.out[d] = j.y * MW + j.x;
      add(j.x, j.y);
    }
  }
  return { seen, bad };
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
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + (p.score === 1 ? ' pt' : ' pts'); }

  newTrench(level) {
    this.level = level;
    const len = Math.min(130, (this.versus ? 60 : 54) + 10 * (level - 1));
    const tr = makeTrench(this.r, len, level, this.versus);
    Object.assign(this, { T: tr.T, cur: tr.cur, len, nodes: tr.nodes, segs: tr.segs, MH: tr.T.length });
    this.graph = null; // the bots' map of stops, made on first use
    // the net waits a moment, then sweeps down after the team
    this.netY = -2.5;
    this.netWait = level === 1 ? 3.5 : 2.5;
    this.anchorT = 0;
    this.cam = -1;
    this.place = 0;
    this.raceT = null;
    this.raceClock = 0;
    // pearls along the path, shells in the bays, an anchor (stops the net) now and then
    this.pearls = new Set();
    if (!this.versus) for (const s of tr.segs) if (s.cave) { for (let yy = s.y0; yy < s.y0 + s.h; yy++) for (let xx = s.x0; xx < s.x0 + s.w; xx++) if (!this.cur.has(yy * MW + xx)) this.pearls.add(yy * MW + xx); }
    else for (let k = 1; k <= s.n; k++) {
      const x = s.x + DIRS[s.d][0] * k, y = s.y + DIRS[s.d][1] * k;
      if (y > 3 && y < len && !this.cur.has(y * MW + x)) this.pearls.add(y * MW + x);
    }
    this.shells = tr.pockets.filter(() => !this.versus && this.r() < 0.7).map((q) => ({ x: q.x, y: q.y }));
    this.anchors = [];
    if (!this.versus) for (let y0 = 22; y0 < len - 8; y0 += 30) {
      const c = [...this.pearls].filter((k) => Math.floor(k / MW) >= y0 && Math.floor(k / MW) < y0 + 10);
      if (c.length) { const k = c[this.r.int(0, c.length - 1)]; this.pearls.delete(k); this.anchors.push({ x: k % MW, y: Math.floor(k / MW) }); }
    }
    for (const sh of this.shells) this.pearls.delete(sh.y * MW + sh.x);
    // hazards: jellyfish drift about the caves; urchins (in shafts) and eels (in side passages) push
    // out on a beat, so every one can be passed with good timing
    const dens = this.diff.density * (1 + 0.12 * Math.min(6, level - 1)) * (this.versus ? 0.8 : 1);
    this.jellies = [];
    this.spikes = [];
    for (const s of tr.segs) {
      if (s.cave) {
        if (s.y0 > 8 && this.r() < 0.65 * dens) {
          const sp = 1.3 * this.diff.speed;
          this.jellies.push({ x: this.r.range(s.x0, s.x0 + s.w - 1), y: this.r.range(s.y0, s.y0 + s.h - 1), x0: s.x0, x1: s.x0 + s.w - 1, y0: s.y0, y1: s.y0 + s.h - 1, vx: (this.r() < 0.5 ? -1 : 1) * sp, vy: (this.r() < 0.5 ? -1 : 1) * sp * 0.6 });
        }
        continue;
      }
      const horiz = s.d === 'l' || s.d === 'r';
      if (s.n < 3 || s.y < 8 || s.y + (horiz ? 0 : s.n) >= len - 1 || this.r() > 0.32 * dens) continue;
      const k = this.r.int(1, s.n - 1), x = s.x + DIRS[s.d][0] * k, y = s.y + DIRS[s.d][1] * k;
      if (this.cur.has(y * MW + x) || (tr.stops && tr.stops.has(y * MW + x)) || this.spikes.some((q) => Math.abs(q.x - x) + Math.abs(q.y - y) < 3)) continue;
      const cyc = 2.8 / Math.sqrt(this.diff.speed), ph = this.r() * 3;
      if (!horiz) { this.spikes.push({ kind: 'urchin', x, y, ph, cyc }); this.pearls.delete(y * MW + x); continue; }
      // an eel lives in a hole in the rock above or below the passage
      const side = [-1, 1].find((dy) => this.T[y + dy] && this.T[y + dy][x] === 1);
      if (side) { this.spikes.push({ kind: 'eel', x, y, side, ph, cyc }); this.pearls.delete(y * MW + x); }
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
    else if (this.anchorT > 0) this.anchorT -= dt;
    else {
      let v = 0.8 * this.diff.speed * (1 + 0.07 * Math.min(8, this.level - 1));
      // never far behind: when the whole team is a long way ahead, it hurries to catch up
      if (act.length) { const gap = Math.min(...act.map((q) => q.y)) - this.netY; if (gap > 14) v *= 1 + (gap - 14) * 0.18; }
      this.netY = Math.min(this.len - 1, this.netY + v * dt);
    }
    this.extra = this.anchorT > 0 ? 'NET HELD ' + Math.ceil(this.anchorT) : this.raceT != null ? 'TIME ' + Math.max(0, Math.ceil(this.raceT)) : (this.versus ? '' : 'PEARLS ' + (this.pearlsTotal - this.pearls.size) + '/' + this.pearlsTotal);
    for (const j of this.jellies) {
      j.x += j.vx * dt; j.y += j.vy * dt;
      if (j.x < j.x0) { j.x = j.x0; j.vx = Math.abs(j.vx); }
      if (j.x > j.x1) { j.x = j.x1; j.vx = -Math.abs(j.vx); }
      if (j.y < j.y0) { j.y = j.y0; j.vy = Math.abs(j.vy); }
      if (j.y > j.y1) { j.y = j.y1; j.vy = -Math.abs(j.vy); }
    }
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
        this.stop(p); this.add(50, saver); this.sfx('extra'); this.say('P' + (saver.i + 1) + ' SAVED P' + (p.i + 1) + '!', 1);
        this.burst(this.sx(p.x), this.sy(p.y), p.color, 14, 80);
      }
    }
    this.updateCam(dt);
    if (this.versus) this.versusFlow(dt);
    else {
      const left = this.players.filter((q) => !q.out && !q.done);
      if (!left.length && this.players.some((q) => q.done)) {
        const nd = this.players.filter((q) => q.done).length;
        this.add(500 * this.level + 100 * nd + (this.pearls.size === 0 ? 1000 : 0));
        if (this.pearls.size === 0) this.say('EVERY PEARL! +1000', 1.4);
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
    } else this.add(200, p);
    this.sfx('coin');
  }
  // One frame of a player: start a jet when stopped, run along the jet's tiles when moving.
  move(p, dt) {
    const i = p.input;
    const pr = this.pressed(i);
    if (pr) p.queue = { d: pr, t: 0.3 };
    if (p.queue) { p.queue.t -= dt; if (p.queue.t <= 0) p.queue = null; }
    if (!p.moving) {
      const d = (p.queue && p.queue.d) || this.dirOf(i);
      if (d) {
        p.queue = null;
        const j = this.jetFrom(Math.round(p.x), Math.round(p.y), d);
        if (j.path.length) { p.path = j.path; p.k = 0; p.moving = true; p.dir = d; p.wall = null; this.sfx('hop'); }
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
  enter(p, x, y) {
    const k = y * MW + x;
    if (this.pearls.delete(k)) { this.add(10, p); this.sfx('pick', 1.6); }
    for (const sh of this.shells) if (!sh.got && sh.x === x && sh.y === y) { sh.got = true; this.add(150, p); this.sfx('coin'); this.burst(this.sx(x), this.sy(y), this.pal.orange, 10, 60); }
    for (const an of this.anchors) if (!an.got && an.x === x && an.y === y) { an.got = true; this.anchorT = 5; this.add(50, p); this.sfx('power'); this.say('ANCHOR! THE NET HOLDS', 1.2); }
    if (y >= this.len) { p.y = Math.min(y, this.len + 1); this.finish(p); }
  }
  // Is there a hazard at tile position (x, y) at time t?
  hazardAt(x, y, t) {
    for (const j of this.jellies) if (Math.abs(j.x - x) < 0.7 && Math.abs(j.y - y) < 0.7) return true;
    for (const u of this.spikes) if (this.spinesOut(u, t) && Math.abs(u.x - x) < 0.6 && Math.abs(u.y - y) < 0.6) return true;
    return false;
  }
  spinePhase(u, t) { return ((t + u.ph) % u.cyc) / u.cyc; } // 0..1
  spinesOut(u, t) { const out = SPINE_OUT / u.cyc; return this.spinePhase(u, t) > 1 - out; }
  // Hit by a jellyfish or an urchin: with a team-mate still diving you float off in a bubble and can
  // be saved; alone (or in versus) it costs a life.
  hurt(p) {
    if (!this.versus && this.players.some((q) => q !== p && this.active(q))) {
      p.bubble = this.diff.assist ? 10 : 7; p.bubbleAt = p.y; this.stop(p);
      this.sfx('hit'); this.shake = 0.15; this.say('P' + (p.i + 1) + ' IN A BUBBLE — SWIM TO THEM!', 1.2);
      return;
    }
    this.kill(p, { force: true });
  }
  caught(p) { this.sfx('splash'); this.kill(p, { force: true }); }
  // a bubble floats up slowly, toward the net
  bubbleRise(p) { return Math.min(3, (((this.diff.assist ? 10 : 7) - p.bubble) * 0.25)); }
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
    for (let y = Math.max(0, y0); y <= y1; y++) for (let x = 0; x < MW; x++) {
      const sx = OX + x * TS, sy = OY + (y - this.cam) * TS;
      if (!this.rock(x, y)) {
        const c = this.cur.get(y * MW + x);
        if (c) this.drawCurrent(g, c, sx, sy, C);
        continue;
      }
      const open = (ax, ay) => !this.rock(ax, ay) && ay >= 0;
      const l = open(x - 1, y) ? 2 : 0, r = open(x + 1, y) ? 2 : 0, u = open(x, y - 1) ? 2 : 0, d = open(x, y + 1) ? 2 : 0;
      if (l || r || u || d) g.rect(sx, sy, TS, TS, C.rim);
      g.rect(sx + l, sy + u, TS - l - r, TS - u - d, C.rock);
      const h = (x * 73856093) ^ (y * 19349663);
      if ((h & 7) === 0) g.rect(sx + 4 + (h >> 4 & 7), sy + 5 + (h >> 8 & 5), 2, 2, C.speck);
      // little coral tufts on rock facing open water
      if (u && (h & 3) === 1) { const cc = C.coral[(h >> 5) % 3 >>> 0]; g.rect(sx + 3, sy + 1, 2, 3, cc); g.rect(sx + 7, sy, 2, 4, cc); g.rect(sx + 11, sy + 2, 2, 2, cc); }
    }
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
    for (const u of this.spikes) if (u.kind === 'urchin') this.drawUrchin(g, u, C); else this.drawEel(g, u, C);
    for (const j of this.jellies) this.drawJelly(g, j, C);
    for (const p of this.players) {
      if (p.out || (p.dead && !(p.bubble > 0)) || (this.hidden(p) && !(p.bubble > 0))) continue;
      if (p.done) { this.drawSquid(g, p, OX + (3 + p.i * 5) * TS + 8, gy + 3 * TS, 'u'); continue; }
      const o = this.n > 1 && !p.moving ? [[-2, -1], [2, 1], [2, -1], [-2, 1]][p.i] : [0, 0];
      if (p.bubble > 0) this.drawBubble(g, p, this.sx(p.x), this.sy(p.y - this.bubbleRise(p)));
      else this.drawSquid(g, p, this.sx(p.x) + o[0], this.sy(p.y) + o[1]);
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
  drawCurrent(g, d, sx, sy, C) {
    g.rect(sx, sy, TS, TS, C.cur);
    const [dx, dy] = DIRS[d], o = ((this.t * 20) % 8) - 4, cx = sx + 8 + dx * o, cy = sy + 8 + dy * o;
    // a chevron pointing the way the water pushes
    const px = -dy, py = dx;
    g.line(cx - dx * 3 + px * 4, cy - dy * 3 + py * 4, cx + dx * 2, cy + dy * 2, this.pal.fg, 2);
    g.line(cx - dx * 3 - px * 4, cy - dy * 3 - py * 4, cx + dx * 2, cy + dy * 2, this.pal.fg, 2);
  }
  drawShell(g, x, y) {
    const P = this.pal, c = P.orange, lo = mix(P.orange, P.bg, 0.4);
    g.poly([x - 6, y + 4, x, y - 5, x + 6, y + 4], c);
    for (const k of [-3, 0, 3]) g.line(x, y - 4, x + k * 1.6, y + 4, lo, 1);
    g.rect(x - 3, y + 4, 6, 2, lo);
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
  // An eel: a head that darts out of its hole across the passage, and sits back in the rock otherwise.
  drawEel(g, u, C) {
    const P = this.pal, x = this.sx(u.x), hy = this.sy(u.y + u.side) - u.side * 6, ph = this.spinePhase(u, this.t), out = SPINE_OUT / u.cyc, warn = SPINE_WARN / u.cyc;
    g.rect(x - 4, hy - 2, 8, 4, mix(P.bg, C.rock, 0.4)); // the hole
    let ext = 0;
    if (ph > 1 - out) ext = 13; else if (ph > 1 - out - warn) ext = 2 + Math.abs(Math.sin(this.t * 30)) * 2;
    if (!ext) { g.rect(x - 2, hy - 1, 1.5, 1.5, P.yellow); g.rect(x + 1, hy - 1, 1.5, 1.5, P.yellow); return; }
    const ty = hy - u.side * ext;
    g.line(x, hy, x + Math.sin(this.t * 20) * 1.5, ty, C.foe, 5);
    g.circle(x, ty, 3.5, C.foe);
    g.rect(x - 2, ty - 1, 1.5, 1.5, P.fg); g.rect(x + 1, ty - 1, 1.5, 1.5, P.fg);
  }
  drawJelly(g, j, C) {
    const x = this.sx(j.x), y = this.sy(j.y) - 1, pulse = Math.sin(this.t * 5 + j.x0) * 1;
    g.glow(C.foe, 6);
    g.ctx.fillStyle = C.foe; g.ctx.beginPath(); g.ctx.arc(x, y, 6 + pulse, Math.PI, 0); g.ctx.closePath(); g.ctx.fill();
    g.noGlow();
    for (let k = -1; k <= 1; k++) for (let s = 0; s < 3; s++) g.rect(x + k * 3 + Math.sin(this.t * 6 + s + k) * 1.2 - 0.5, y + 1 + s * 2.5, 1.5, 2, C.foe);
    g.rect(x - 3, y - 3, 2, 2, this.pal.bg); g.rect(x + 1, y - 3, 2, 2, this.pal.bg);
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
  // The rock either side, a depth gauge on the left and the trench's name on the right.
  drawSides(g, C) {
    const P = this.pal;
    for (const [x0, w] of [[0, OX], [OX + MW * TS, 640 - OX - MW * TS]]) {
      g.rect(x0, OY, w, 338, C.rock);
      for (let k = 0; k < 14; k++) { const yy = OY + ((k * 53 - this.cam * TS * 0.5) % 338 + 338) % 338; g.rect(x0 + ((k * 37) % (w - 8)) + 2, yy, 3, 3, C.speck); }
    }
    // depth gauge: the trench top to bottom, the net and each squid
    const gx = 40, gt = OY + 40, gh = 260;
    g.rect(gx, gt, 8, gh, C.deep); g.frame(gx - 1, gt - 1, 10, gh + 2, C.rim, 1);
    const at = (yy) => gt + Math.max(0, Math.min(1, yy / this.len)) * gh;
    g.rect(gx, gt, 8, Math.max(0, at(this.netY) - gt), mix(P.red, C.deep, 0.4));
    for (const p of this.players) if (!p.out) g.rect(gx + 10 + (p.i % 2) * 6, at(p.done ? this.len : p.y) - 2, 5, 4, p.color);
    g.text('DEPTH', gx + 4, gt - 14, { size: 8, color: P.dim, align: 'center' });
    g.text('NET', gx + 4, gt + gh + 6, { size: 8, color: P.red, align: 'center' });
    const rx = OX + MW * TS + (640 - OX - MW * TS) / 2;
    g.text(this.versus ? 'RACE' : 'TRENCH', rx, OY + 40, { size: 9, color: P.dim, align: 'center' });
    g.text(String(this.level), rx, OY + 54, { size: 20, color: P.fg, align: 'center', bold: true });
    if (this.netWait > 0) g.text('NET IN ' + Math.ceil(this.netWait), rx, OY + 100, { size: 9, color: P.red, align: 'center', bold: true });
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

// Where a value bouncing between a and b at speed v will be after dt seconds.
function bounce(x, v, a, b, dt) {
  const span = b - a;
  if (span <= 0) return a;
  const s = ((v > 0 ? x - a : 2 * span - (x - a)) + Math.abs(v) * dt) % (2 * span);
  return s <= span ? a + s : a + 2 * span - s;
}
const jellyAt = (q, dt) => [bounce(q.x, q.vx, q.x0, q.x1, dt), bounce(q.y, q.vy, q.y0, q.y1, dt)];
function jellyNear(g, x, y, secs) {
  for (const q of g.jellies) for (let t = 0; t <= secs; t += 0.1) { const [jx, jy] = jellyAt(q, t); if (Math.abs(jx - x) < 1.2 && Math.abs(jy - y) < 1.2) return true; }
  return false;
}
// Would a jet from (x, y) going d pass every hazard safely, starting a moment from now?
function safeJet(g, x, y, d) {
  const j = g.jetFrom(x, y, d);
  let t = 0;
  for (const [tx, ty] of j.path) {
    t += 1 / JET;
    for (const q of g.jellies) { const [jx, jy] = jellyAt(q, t); if (Math.abs(jx - tx) < 1.15 && Math.abs(jy - ty) < 1.15) return false; }
    for (const u of g.spikes) if (Math.abs(u.x - tx) < 0.7 && Math.abs(u.y - ty) < 0.7 && [-0.1, -0.03, 0.04, 0.12, 0.2].some((e) => g.spinesOut(u, g.t + t + e))) return false;
  }
  return true;
}

const def = {
  id: 'squid-dive',
  title: 'Squid Dive',
  genre: 'Slide maze',
  blurb: 'Jet down a reef trench to the grotto before the fishing net sweeps you up. A squid only stops when it hits rock, so plan each jet. Dodge jellyfish and urchins, ride the currents, and pop team-mates out of their bubbles.',
  controls: 'Stick/arrows (or swipe on a touchscreen): jet that way until you hit rock.  Currents turn you.  Touch a team-mate\'s bubble to free them.',
  versus: 'A race down three trenches with the net behind you: first into the grotto scores 3, second 2, third 1.',
  versusShort: 'A race down three trenches.',
  versusName: 'Trench race',
  turns: true,
  touchDrag: true, // one person on a touchscreen swipes (see readSwipe)
  icon: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXoXXoXX', '.XXXXXX.', '.X.XX.X.', 'X..XX..X', '..X..X..'],
  // Bot: take the fewest jets to the grotto; in co-op swim to a bubbled team-mate first when one is
  // close. Before each jet it checks that the jellyfish and urchins on the way will be clear when it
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
    if (careful && !safeJet(g, x, y, pick)) {
      // stay put, unless a jellyfish is coming this way: then take any jet that is safe
      if (!jellyNear(g, x, y, 0.6)) return {};
      pick = [...'lrud'].find((d) => g.jetFrom(x, y, d).path.length && safeJet(g, x, y, d));
      if (!pick) return {};
    } else if (careful && jellyNear(g, x, y, 0.5)) {
      const alt = [...'lrud'].find((d) => g.jetFrom(x, y, d).path.length && safeJet(g, x, y, d));
      if (alt) pick = alt;
    }
    const [dx, dy] = DIRS[pick];
    return { x: dx, y: dy, tap: true };
  },
  Game: SquidDive,
};
SquidDive.bot = def.bot; // (the how-to clips drive players with it)
export default def;
