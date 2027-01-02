// Crossing Rush — hop through traffic and across a river to fill the five docks. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { mix, playerGap } from '../gfx.js';
import { clamp, wrap } from '../util.js';

const TS = 24, Y0 = 36;
const rowY = (r) => Y0 + r * TS; // top of row r (0 = docks, 12 = start)
const DOCKS = [64, 192, 320, 448, 576];

class CrossingRush extends Game {
  constructor(s) {
    super(s);
    this.newLevel(1);
  }
  newLevel(w) {
    this.level = w;
    this.docks = DOCKS.map((x) => ({ x, full: null }));
    const sp = (1 + (w - 1) * 0.12) * this.diff.speed;
    const mk = (row, kind, len, gap, speed, n) => {
      const L = 640 + 200;
      const items = [];
      for (let i = 0; i < n; i++) items.push({ x: (i * L) / n + this.r.range(0, gap), len });
      return { row, kind, speed: speed * sp, items, loop: L };
    };
    this.lanes = [
      mk(1, 'log', 3, 40, 42, 3), mk(2, 'raft', 2, 60, -58, 4), mk(3, 'log', 5, 60, 68, 2),
      mk(4, 'log', 2, 40, -48, 4), mk(5, 'raft', 3, 60, 52, 3),
      mk(7, 'truck', 2, 80, -40, 2), mk(8, 'car', 1, 80, 70, 3), mk(9, 'car', 1, 60, -55, 3),
      mk(10, 'fast', 1, 120, 120, 2), mk(11, 'car', 1, 60, 45, 3),
    ];
    // more traffic with more players and higher difficulty
    for (const l of this.lanes) if (l.row >= 7 && this.diff.density * this.crowd > 1.3) l.items.push({ x: this.r.range(0, l.loop), len: l.items[0].len });
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); }
    this.say('LEVEL ' + w, 1.2);
  }
  spawn(p) {
    p.x = this.spread(p.i, 200, 440); p.row = 12; p.hop = 0; p.clock = this.diff.assist ? 45 : 30; p.best = 12;
  }
  laneFor(row) { return this.lanes.find((l) => l.row === row); }
  spans(l) {
    return l.items.map((it) => { const x = wrap(it.x, l.loop) - 100; return [x, x + it.len * TS * (l.kind === 'truck' ? 1.5 : 1)]; });
  }
  sinking(l, it) { return l.kind === 'raft' && this.level > 1 && Math.sin(this.t * 1.3 + it.x * 0.01) > 0.6; }
  update(dt) {
    if (this.over) return;
    for (const l of this.lanes) for (const it of l.items) it.x += l.speed * dt;
    for (const p of this.players) {
      if (p.dead) continue;
      p.clock -= dt;
      if (p.clock <= 0) { this.kill(p); continue; }
      const i = p.input;
      if (p.hop > 0) p.hop -= dt;
      else {
        let moved = false;
        if (i.upP && p.row > 0) { p.row--; moved = true; if (p.row < p.best) { p.best = p.row; this.add(10); } }
        else if (i.downP && p.row < 12) { p.row++; moved = true; }
        else if (i.leftP) { p.x -= TS; moved = true; }
        else if (i.rightP) { p.x += TS; moved = true; }
        if (moved) { p.hop = 0.12; this.sfx('hop'); }
      }
      const lane = this.laneFor(p.row);
      if (p.row === 0) {
        const d = this.docks.find((k) => Math.abs(k.x - p.x) < 16);
        if (!d || d.full) { this.kill(p); continue; }
        d.full = p.color;
        this.add(200 + Math.ceil(p.clock) * 10);
        this.sfx('coin');
        if (this.docks.every((k) => k.full)) { this.add(1000 * this.level); this.sfx('win'); this.newLevel(this.level + 1); return; }
        this.spawn(p);
        continue;
      }
      if (lane && lane.row <= 5) {
        // river: must stand on something
        let on = null;
        lane.items.forEach((it, k) => {
          const [a, b] = this.spans(lane)[k];
          if (p.x > a + 4 && p.x < b - 4 && !this.sinking(lane, it)) on = it;
        });
        if (!on && p.hop <= 0) { this.sfx('splash'); this.kill(p); continue; }
        if (on) p.x += lane.speed * dt;
        if (p.x < 4 || p.x > 636) { this.kill(p); continue; }
      } else if (lane) {
        for (const [a, b] of this.spans(lane)) if (p.x > a - 6 && p.x < b + 6) { this.kill(p); break; }
      }
      p.x = clamp(p.x, 6, 634);
    }
    this.extra = 'TIME ' + this.players.filter((p) => !p.dead).map((p) => Math.ceil(p.clock)).join('/');
  }
  // Palette-derived colours, worked out once per palette.
  colors() {
    const P = this.pal;
    if (this._c && this._c.P === P) return this._c;
    const light = P.mode === 'light';
    const deep = light ? P.fg : P.bg; // logs stay dark wood in a light theme too
    // Traffic is one muted violet (between purple and pink, toned toward grey where that still clears every
    // player colour), so the bright players stand out from it in every theme.
    const vio = mix(P.purple, P.pink, 0.5), muted = mix(vio, P.dim, 0.4);
    const V = playerGap(P, muted) >= 25 ? muted : vio;
    this._c = {
      P,
      hedge: mix(P.green, P.bg, 0.5), bush: mix(P.green, P.bg, 0.35), pocket: P.bg, pocketRim: mix(P.green, P.bg, 0.7),
      water: mix(P.blue, P.bg, 0.7), wave: mix(P.blue, P.fg, 0.35),
      log: mix(P.orange, deep, 0.5), bark: mix(P.orange, deep, 0.72), logEnd: mix(P.orange, P.fg, 0.25),
      raft: mix(P.fg, P.bg, 0.3), raftGap: mix(P.fg, P.bg, 0.6), sunk: mix(P.fg, P.blue, 0.5),
      walk: mix(P.dim, P.bg, 0.55), tile: mix(P.dim, P.bg, 0.8), curb: mix(P.dim, P.fg, 0.3),
      road: P.bg2, dash: P.dim, edge: mix(P.fg, P.bg2, 0.55),
      car: V, roof: mix(V, P.bg, 0.35), shine: mix(V, P.fg, 0.45), rib: mix(V, P.bg, 0.5),
      glass: mix(P.fg, P.bg2, 0.6), lamp: P.fg, wheel: light ? P.fg : P.bg,
      rim: light ? P.fg : P.bg, // player outline: dark in every theme
    };
    return this._c;
  }
  draw(g) {
    const P = this.pal, C = this.colors();
    // docks in a hedge
    const y0 = rowY(0);
    g.rect(0, y0, 640, TS, C.hedge);
    for (let x = 8; x < 640; x += 16) g.circle(x, y0 + 4 + (x % 32 ? 2 : 0), 7, C.bush);
    for (const d of this.docks) {
      g.rect(d.x - 17, y0 + 1, 34, TS - 1, C.pocketRim);
      g.rect(d.x - 16, y0 + 2, 32, TS - 2, C.pocket);
      if (d.full) { g.glow(d.full, 8); g.sprite(FROG_SIT, d.x, y0 + 13, 3, { X: d.full, o: P.fg }); g.noGlow(); }
    }
    // river with drifting ripples
    g.rect(0, rowY(1), 640, TS * 5, C.water); // dark water keeps every player colour visible
    g.alpha(0.35);
    for (let r = 1; r <= 5; r++) {
      const l = this.laneFor(r), off = wrap(this.t * l.speed * 0.5, 80);
      for (let x = -80; x < 640; x += 80) {
        g.rect(x + off + (r % 2) * 40, rowY(r) + 5, 12, 1.5, C.wave);
        g.rect(x + off + 30 + (r % 2) * 40, rowY(r) + 18, 8, 1.5, C.wave);
      }
    }
    g.alpha(1);
    // pavements: the middle strip and the start
    for (const r of [6, 12]) {
      const y = rowY(r);
      g.rect(0, y, 640, TS, C.walk);
      g.rect(0, y + TS / 2, 640, 1, C.tile);
      for (let x = 0; x < 640; x += 32) g.rect(x + (r === 6 ? 0 : 16), y, 1, TS, C.tile);
      g.rect(0, r === 6 ? y + TS - 2 : y, 640, 2, C.curb);
    }
    // road
    g.rect(0, rowY(7), 640, TS * 5, C.road);
    for (let r = 8; r < 12; r++) for (let x = 0; x < 640; x += 40) g.rect(x, rowY(r) - 1, 20, 2, C.dash);
    g.rect(0, rowY(7) + 1, 640, 1, C.edge);
    g.rect(0, rowY(12) - 2, 640, 1, C.edge);
    for (const l of this.lanes) {
      const y = rowY(l.row);
      const dir = l.speed > 0 ? 1 : -1;
      this.spans(l).forEach(([a, b], k) => {
        const it = l.items[k], w = b - a;
        if (l.kind === 'log') {
          g.rect(a, y + 3, w, TS - 6, C.log);
          g.rect(a + 4, y + 7, w - 8, 1.5, C.bark);
          g.rect(a + 10, y + 13, w - 20, 1.5, C.bark);
          g.rect(a, y + 3, 4, TS - 6, C.logEnd);
          g.rect(b - 4, y + 3, 4, TS - 6, C.logEnd);
        } else if (l.kind === 'raft') {
          const sv = this.level > 1 ? Math.sin(this.t * 1.3 + it.x * 0.01) : 0;
          const sink = this.sinking(l, it);
          const warn = !sink && sv > 0.3; // about to go under: it bobs
          const dy = warn ? (Math.floor(this.t * 14) % 2 ? 1 : -1) : 0;
          if (sink) g.alpha(0.35);
          for (let x = a; x < b - 2; x += TS) {
            g.rect(x + 2, y + 4 + dy, TS - 4, TS - 8, sink ? C.sunk : C.raft);
            g.rect(x + 2, y + 9 + dy, TS - 4, 1, C.raftGap);
            g.rect(x + 2, y + 14 + dy, TS - 4, 1, C.raftGap);
          }
          g.alpha(1);
          if (sink || warn) for (let x = a; x < b - 2; x += TS) g.ring(x + TS / 2, y + TS / 2, 9 + (this.t * 8 % 3), C.wave, 1);
        } else if (l.kind === 'truck') {
          // cab in front, a ribbed box trailer behind
          const cabX = dir > 0 ? b - 12 : a, trX = dir > 0 ? a : a + 14, trW = w - 14;
          for (const wx of [a + 4, a + w / 2 - 4, b - 12]) { g.rect(wx, y + 3, 8, 2, C.wheel); g.rect(wx, y + 19, 8, 2, C.wheel); }
          g.rect(trX, y + 4, trW, TS - 8, C.car);
          for (let x = trX + 5; x < trX + trW - 3; x += 5) g.rect(x, y + 5, 1, TS - 10, C.rib);
          g.rect(trX, y + 4, trW, 1, C.shine);
          g.rect(cabX, y + 5, 12, TS - 10, C.car);
          g.rect(cabX + (dir > 0 ? 6 : 2), y + 7, 4, TS - 14, C.glass);
          g.rect(dir > 0 ? b - 1 : a, y + 6, 1, 3, C.lamp); g.rect(dir > 0 ? b - 1 : a, y + 15, 1, 3, C.lamp);
        } else {
          const fast = l.kind === 'fast';
          const f = dir > 0 ? b : a; // front edge
          g.rect(a + 3, y + 3, 5, 2, C.wheel); g.rect(b - 8, y + 3, 5, 2, C.wheel);
          g.rect(a + 3, y + 19, 5, 2, C.wheel); g.rect(b - 8, y + 19, 5, 2, C.wheel);
          if (fast) {
            // low racer: narrow nose, wide rear wing, a stripe down the middle
            g.rect(a + 1, y + 6, w - 2, TS - 12, C.car);
            g.rect(dir > 0 ? a : b - 3, y + 4, 3, TS - 8, C.roof);
            g.rect(a + 3, y + 11, w - 6, 2, C.lamp);
            g.rect(dir > 0 ? b - 11 : a + 7, y + 8, 4, TS - 16, C.glass);
          } else {
            g.rect(a, y + 5, w, TS - 10, C.car);
            g.rect(a + 1, y + 4, w - 2, 1, C.shine); g.rect(a + 1, y + TS - 5, w - 2, 1, C.roof);
            g.rect(a + 6, y + 7, w - 12, TS - 14, C.roof);
            g.rect(dir > 0 ? b - 9 : a + 6, y + 7, 3, TS - 14, C.glass);
          }
          g.rect(dir > 0 ? f - 1 : f, y + 6, 1, 3, C.lamp); g.rect(dir > 0 ? f - 1 : f, y + 15, 1, 3, C.lamp);
        }
      });
    }
    // players: a dark outline and a glow make them the clearest thing on any surface
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const hop = p.hop > 0;
      const rows = hop ? FROG_HOP : FROG;
      // whole-pixel top-left corner, so the outline never shows through seams between sprite pixels
      const x = Math.round(p.x) - 10, y = rowY(p.row) + Math.round((TS - rows.length * 3) / 2) - (hop ? 3 : 0);
      if (hop) { g.alpha(0.35); g.rect(x + 3, rowY(p.row) + TS - 4, 15, 2, C.rim); g.alpha(1); }
      for (const [ox, oy] of OUTLINE) g.sprite(rows, x + ox, y + oy, 3, { X: C.rim, o: C.rim }, TOPLEFT);
      g.glow(p.color, 10);
      g.sprite(rows, x, y, 3, { X: p.color, o: P.fg }, TOPLEFT);
      g.noGlow();
    }
  }
}

const OUTLINE = [[-2, 0], [2, 0], [0, -2], [0, 2]];
const TOPLEFT = { center: false };
// a top-down hopper, 7x6 pixels: eyes up front, legs tucked (or stretched while hopping)
const FROG = ['X.....X', 'XoXXXoX', '.XXXXX.', '.XXXXX.', 'XXXXXXX', 'X.....X'];
const FROG_HOP = ['X.....X', 'XoXXXoX', '.XXXXX.', '.XXXXX.', '.XXXXX.', '.X...X.', 'X.....X'];
const FROG_SIT = ['.o.o.', 'XXXXX', 'XXXXX', 'X...X'];

export default {
  id: 'crossing-rush',
  title: 'Crossing Rush',
  genre: 'Lane crosser',
  blurb: 'Hop across five lanes of traffic, then over a river on drifting logs and rafts, and park in one of the five docks. Fill all the docks as a team to move on. Some rafts sink for a moment.',
  controls: 'Stick/arrows: one hop per press.  Each player has their own countdown clock.',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['oo.oo.oo', '........', 'bbbXXXbb', 'bXXXbbbb', '........', 'rr...cc.', '...yyy..', '...o....'],
  // Bot: hop up when the square ahead stays safe for a moment, slide sideways toward an empty dock
  // or out of trouble, and step back when the square it stands on is about to be hit.
  bot(g, p, m) {
    if (p.hop > 0) return {};
    const look = 0.15 + 0.2 * m.skill;
    const safe = (row, x) => {
      if (x < 12 || x > 628) return false;
      if (row === 0) return g.docks.some((k) => Math.abs(k.x - x) < 12 && !k.full);
      if (row > 12) return false;
      const l = g.laneFor(row);
      if (!l) return true;
      const sp = g.spans(l);
      if (l.row <= 5) return l.items.some((it, k) => { const [a, b] = sp[k]; return x > a + 8 && x < b - 8 && x + l.speed * look > 14 && x + l.speed * look < 626 && !g.sinking(l, it); });
      return sp.every(([a, b]) => [0, look, look * 2].every((t) => x < a + l.speed * t - 14 || x > b + l.speed * t + 14));
    };
    const TS = 24;
    // the dock to aim for decides which way to drift
    // (each team-mate takes a different one while there are enough: the first in line picks first)
    const mates = Bot.mates(g, p), free = g.docks.filter((k) => !k.full), taken = new Set();
    let d = null;
    for (const q of [...mates, p].sort((a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0) || a.i - b.i)) {
      const left = free.filter((k) => !taken.has(k));
      const k = (left.length ? left : free).sort((a, b) => Math.abs(a.x - q.x) - Math.abs(b.x - q.x))[0];
      if (q === p) { d = k; break; }
      if (k) taken.add(k);
    }
    // one frog a square: wait for a team-mate to move on instead of hopping onto them (not for long, but longer on
    // the river, where a raft is too small to step aside on, unless the current is carrying it off the screen)
    const busy = (row, x) => mates.some((q) => q.row === row && Math.abs(q.x - x) < 20);
    const clear = safe;
    const calm = (row, x) => clear(row, x) && (!busy(row, x) || g.t - (m.waitT ?? g.t) > (p.row <= 6 && p.x > 40 && p.x < 600 && p.clock > 8 ? 4.5 : 2.5));
    if (m.waitRow !== p.row) { m.waitRow = p.row; m.waitT = g.t; }
    const side = d && Math.abs(d.x - p.x) > 10 ? Math.sign(d.x - p.x) : 0;
    // sharing a square: the later one steps aside
    if (mates.some((q) => q.row === p.row && Math.abs(q.x - p.x) < 18 && (!q.bot || q.i < p.i))) {
      for (const x of p.i % 2 ? [1, -1] : [-1, 1]) if (calm(p.row, p.x + x * TS)) return { x, tap: true };
      if (p.row <= 5 && calm(p.row + 1, p.x)) return { y: 1, tap: true }; // no room on this raft: back a row
    }
    // somebody is on the square ahead: go round them when the next column is free
    if (busy(p.row - 1, p.x) && p.row > 1) {
      for (const x of (side || (p.i % 2 ? 1 : -1)) > 0 ? [1, -1] : [-1, 1]) {
        const nx = p.x + x * TS;
        if (safe(p.row, nx) && !busy(p.row, nx) && safe(p.row - 1, nx) && !busy(p.row - 1, nx)) return { x, tap: true };
      }
    }
    if (p.row === 1 && side && calm(1, p.x + side * TS)) return { x: side, tap: true };
    if (calm(p.row - 1, p.x)) return { y: -1, tap: true };
    if (!safe(p.row, p.x)) {
      for (const [x, y] of [[side || 1, 0], [-(side || 1), 0], [0, 1]]) if (safe(p.row + y, p.x + x * TS)) return { x, y, tap: true };
    }
    // on a quiet road square, shuffle toward the dock column
    if (p.row >= 6 && side && calm(p.row, p.x + side * TS) && safe(p.row - 1, p.x + side * TS) === safe(p.row - 1, p.x) && m.rnd() < 0.3) return { x: side, tap: true };
    return {};
  },
  Game: CrossingRush,
};
