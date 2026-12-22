// Firefly Hedge — fireflies gather dew in a night-garden hedge maze while spiders hunt them.
// A moonflower turns the tables for a while. Original game; the gardens are drawn below.
// GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { mix, playerGap, colorDist, FOE_GAP } from '../gfx.js';

const TX = 16, TY = 21, OX = 8, OY = 23; // tile size and where the garden starts on screen
const DIRS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const BACK = { l: 'r', r: 'l', u: 'd', d: 'u' };

// Left halves of the gardens (column 19 is the middle column; the right half is a mirror).
// # hedge  . dew  o moonflower  ' ' path  = web wall  - web door  n inside the web  T side tunnel
// V top/bottom tunnel  S start  g h thorn gates (the g gates and the h gates open and close in turn)
export const GARDENS = {
  A: [
    '####################',
    '#o.......#..........',
    '#.#####..#.#######..',
    '#.#...............#.',
    '#.#.###.#####.###.#.',
    '#.....#.......#.....',
    '###.#.#.#####.#.#=--',
    '###.#.....#...#.#=nn',
    'T.....##..#.###.#=nn',
    '###.#...........#===',
    '###.#.####.####.....',
    '#.......#....#...#.#',
    '#.#####.#.##.#.#.#.#',
    '#o.............#.S..',
    '####################',
  ],
  B: [
    '####################',
    '#..o......g.........',
    '#.####.##.#.######.#',
    '#.#.......#......#.#',
    '#.#.#####.###.##.#.#',
    '#.....#.............',
    '#.###.#.#######.#=--',
    'T...#.#...#...#.#=nn',
    '###.#.###.#.#.#.#=nn',
    'T.....#.....h...#===',
    '#.###.#.#####.#.....',
    '#.#.....#...#.#.##.#',
    '#.#.###.#.#.#.#....#',
    '#o........#...#..S..',
    '####################',
  ],
  C: [
    '####################',
    '#....g....o.........',
    '#.##.#.######.##.##.',
    '#.#..............#..',
    '#.#.####.####.##.#.#',
    '#...#...............',
    '###.#.##.####.##.=--',
    'T.....#....h...#.=nn',
    '###.#.#.##.#.#.#.=nn',
    '#...#...g....#...===',
    '#.#####.#.####.#....',
    '#o..............#.#.',
    '#.####.#.######.#.#.',
    '#......h........#S..',
    '####################',
  ],
  D: [
    '####################',
    '#o.............g....',
    '#.###.#.#.####.#.##.',
    '#.#...#.#....#......',
    '#.#.###.####.#.####.',
    '#..............#....',
    '#.#####.##.###.#.=--',
    'T.h.........#....=nn',
    '#.#.#.#####.#.##.=nn',
    'T...#.......g....===',
    '#.#.#.####.##.#.....',
    '#.#...h......o#.#.#.',
    '#.###.#.####.##.#.#.',
    '#...............#S..',
    '####################',
  ],
  E: [
    '###V################',
    '#o.........g........',
    '#.#.######.#.######.',
    '#.#......h...#......',
    '#.####.#.#.#.#.####.',
    '#......#...#........',
    '###.##.###.#.##.#=--',
    'T.............g.#=nn',
    '###.#.#.#####.#.#=nn',
    '#...#...#.......#===',
    '#.###.#.#.#####.....',
    '#.....#...h...#.#.#.',
    '#.#.####.##.#.#.#.#.',
    '#o..........#...#S..',
    '###V################',
  ],
};

// Hedge colour per garden, from the theme palette.
const HEDGE = { A: 'green', B: 'orange', C: 'purple', D: 'blue', E: 'cyan' };
// Spider colours: per spider a list of choices; the first one that can't be taken for a player in
// this theme (FOE_GAP from blue, red, green and yellow) and stays apart from the spiders before it
// wins (well clear of them if a choice allows). Themes repeat colours (Rose Pine's cyan is its
// green, Nord's purple is its pink), so one fixed set can't work everywhere.
const SPIDERS = [
  (P) => [P.purple, P.pink, mix(P.purple, P.bg, 0.4), mix(P.pink, P.bg, 0.4)],
  (P) => [mix(P.orange, P.purple, 0.5), mix(P.orange, P.pink, 0.5), mix(P.red, P.purple, 0.5), mix(P.purple, P.yellow, 0.4), mix(P.cyan, P.red, 0.6)],
  (P) => [mix(P.pink, P.fg, 0.45), mix(P.pink, P.fg, 0.6), mix(P.purple, P.fg, 0.5), P.fg, mix(P.fg, P.bg, 0.3)],
  (P) => [mix(P.cyan, P.fg, 0.6), mix(P.cyan, P.purple, 0.5), mix(P.blue, P.purple, 0.5), mix(P.cyan, P.pink, 0.5), mix(P.purple, P.bg, 0.45), mix(P.pink, P.bg, 0.45), mix(P.fg, P.bg, 0.45)],
];
function spiderColors(P) {
  const out = [];
  for (const f of SPIDERS) {
    const c = f(P), ok = (x, d, gp = FOE_GAP) => playerGap(P, x) >= gp && out.every((o) => colorDist(o, x) >= d);
    out.push(c.find((x) => ok(x, 18, 40)) || c.find((x) => ok(x, 18)) || c.find((x) => ok(x, 10)) || c.reduce((a, b) => (playerGap(P, b) > playerGap(P, a) ? b : a)));
  }
  return out;
}
const CHAIN = [200, 400, 800, 1600];

// Part one is the first PART1 gardens (all garden A); then the story's first act plays and part two
// begins: the garden fights back (new gardens, gates, webs, the beetle, moody spiders).
export const PART1 = 3;

export class HedgeGame extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'GARDEN';
    this.newGarden(1);
  }
  // part two's rules apply from the first garden after part one
  get variant2() { return this.level > PART1; }
  gardenFor(level) {
    if (level <= PART1) return 'A';
    return ['B', 'C', 'D', 'E'][(level - PART1 - 1) % 4]; // a different garden every time
  }
  newGarden(level) {
    this.level = level;
    this.garden = this.gardenFor(level);
    const rows = GARDENS[this.garden].map((r) => r + r.slice(0, 19).split('').reverse().join(''));
    this.th = rows.length; this.tw = rows[0].length;
    this.tiles = []; this.dew = []; this.starts = []; this.nest = []; this.tunnelRows = new Set(); this.tunnelCols = new Set();
    this.dewLeft = 0;
    for (let y = 0; y < this.th; y++) {
      const tr = [], dr = [];
      for (let x = 0; x < this.tw; x++) {
        const c = rows[y][x];
        tr.push(c === '#' ? 1 : c === '=' ? 2 : c === '-' ? 3 : c === 'n' ? 4 : c === 'g' ? 5 : c === 'h' ? 6 : 0);
        dr.push(c === '.' ? 1 : c === 'o' ? 2 : 0);
        if (c === '.' || c === 'o') this.dewLeft++;
        if (c === 'S') this.starts.push(x);
        if (c === 'n') this.nest.push({ x, y });
        if (c === 'T') this.tunnelRows.add(y);
        if (c === 'V') this.tunnelCols.add(x);
        if (c === 'S') this.startRow = y;
      }
      this.tiles.push(tr); this.dew.push(dr);
    }
    this.dewTotal = this.dewLeft;
    this.eaten = 0;
    // the web: its door row, and the open square just above the door where spiders come out
    this.doorY = this.tiles.findIndex((r) => r.includes(3));
    this.outX = Math.floor(this.tw / 2); this.outY = this.doorY - 1;
    const nc = this.nest[Math.floor(this.nest.length / 2)];
    this.nestC = { x: nc.x, y: nc.y };
    this.homeDist = Bot.bfs(this.tw, this.th, (x, y) => this.tiles[y][x] === 0 || this.tiles[y][x] >= 3, nc.x, nc.y);
    const corners = [{ x: 1, y: 1 }, { x: this.tw - 2, y: 1 }, { x: 1, y: this.th - 2 }, { x: this.tw - 2, y: this.th - 2 }];
    const ns = Math.min(4, Math.max(2, Math.round((2 + Math.min(2, Math.floor(level / 2))) * Math.sqrt(this.diff.density))));
    this.spiders = [];
    for (let i = 0; i < ns; i++) {
      const home = this.nest[(i * 2) % this.nest.length];
      this.spiders.push({ kind: i, gx: home.x, gy: home.y, dir: null, state: 'nest', wait: 1.5 + i * (this.variant2 ? 2.2 : 3), corner: corners[i], bob: i });
    }
    this.scareT = 0; this.chain = 0;
    this.huntClock = 0;
    this.berry = null; this.berriesShown = 0;
    this.beetle = null; this.beetleT = this.variant2 ? 10 + this.r() * 8 : 1e9;
    this.seeds = []; this.webs = []; this.gateT = 0; this.interlude = null;
    this.clearT = 0;
    this.freeze = 1.6; // everybody holds still for a moment at the start of a garden
    this.dewSfx = 0;
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1; }
    const gates = this.tiles.some((r) => r.includes(5));
    this.say('GARDEN ' + level + (this.variant2 ? (this.tunnelCols.size ? ' — TOP AND BOTTOM MEET' : gates ? ' — THORN GATES' : '') : ''), 1.8);
  }
  spawn(p) {
    const [a, b] = this.starts, free = (x, y) => (this.open(x, this.startRow) ? x : y);
    const xs = [a, b, free(a - 2, a + 1), free(b + 2, b - 1)]; // two squares apart, so nobody covers anybody
    p.gx = xs[p.i % 4]; p.gy = this.startRow; p.dir = null; p.want = p.i % 2 ? 'r' : 'l';
    this.sync(p);
  }
  sync(m) { m.x = OX + m.gx * TX + TX / 2; m.y = OY + m.gy * TY + TY / 2; }
  wrapX(x) { return ((x % this.tw) + this.tw) % this.tw; }
  // can a mover enter this square? Fireflies keep to the paths; spiders may use the web door.
  open(x, y, spider = false) {
    if (y < 0 || y >= this.th) { if (!this.tunnelCols.has(x)) return false; y = ((y % this.th) + this.th) % this.th; }
    if (x < 0 || x >= this.tw) { if (!this.tunnelRows.has(y)) return false; x = this.wrapX(x); }
    const t = this.tiles[y][x];
    if (t === 5 || t === 6) return this.gateOpen(t - 5);
    return t === 0 || (spider && (t === 3 || t === 4));
  }
  // Thorn gates: the g gates are open for 4 s, then the h gates, and so on. One set is always open.
  gateOpen(k) { return Math.floor(this.gateT / 4) % 2 === k; }
  gateWarn() { return this.gateT % 4 > 3.3; }
  // Grid movement: movers keep to the middle of the paths and turn only on square centres, and the
  // distance left over after a turn is flown in the new direction in the same frame, so cornering
  // never costs speed. `want` is a direction, or for a firefly a function (cx, cy) giving the
  // direction to take from that centre (null to stop); between centres a straight push back the
  // other way (m.rev for a firefly) turns round at once.
  stepMover(m, want, speed, dt, spider = false) {
    let left = speed * dt;
    for (let guard = 0; left > 1e-9 && guard < 8; guard++) {
      const cx = Math.round(m.gx), cy = Math.round(m.gy);
      if (Math.abs(m.gx - cx) < 1e-6 && Math.abs(m.gy - cy) < 1e-6) {
        m.gx = cx; m.gy = cy;
        if (typeof want === 'function') m.dir = want(cx, cy);
        else if (want && this.open(cx + DIRS[want][0], cy + DIRS[want][1], spider)) m.dir = want;
        if (!m.dir || !this.open(cx + DIRS[m.dir][0], cy + DIRS[m.dir][1], spider)) { m.dir = null; return; }
      } else {
        const w = typeof want === 'function' ? m.rev : want;
        if (w && m.dir && w === BACK[m.dir]) m.dir = w;
      }
      const [dx, dy] = DIRS[m.dir];
      const tx = dx > 0 ? Math.floor(m.gx + 1e-6) + 1 : dx < 0 ? Math.ceil(m.gx - 1e-6) - 1 : m.gx;
      const ty = dy > 0 ? Math.floor(m.gy + 1e-6) + 1 : dy < 0 ? Math.ceil(m.gy - 1e-6) - 1 : m.gy;
      // squares are taller than wide: going up or down costs TY/TX as much, so every mover keeps
      // the same speed on screen in all four directions (no speed-up round a corner)
      const k = dy ? TY / TX : 1;
      const d = Math.abs(tx - m.gx) + Math.abs(ty - m.gy);
      const mv = Math.min(d, left / k);
      m.gx += dx * mv; m.gy += dy * mv; left -= mv * k;
      if (mv === d) { m.gx = Math.round(m.gx); m.gy = Math.round(m.gy); }
      // through a side tunnel to the other edge
      if (m.gx < -0.5) m.gx += this.tw;
      if (m.gx > this.tw - 0.5) m.gx -= this.tw;
      if (m.gy < -0.5) m.gy += this.th;
      if (m.gy > this.th - 0.5) m.gy -= this.th;
    }
  }
  // The direction(s) a stick points: the main one first, and for a diagonal also the second one.
  wants(i) {
    const ax = Math.abs(i.x || 0), ay = Math.abs(i.y || 0);
    if (!ax && !ay) return [];
    const h = ax ? (i.x < 0 ? 'l' : 'r') : null, v = ay ? (i.y < 0 ? 'u' : 'd') : null;
    const [main, sec] = ax >= ay ? [h, v] : [v, h];
    return sec && Math.min(ax, ay) >= 0.45 * Math.max(ax, ay) ? [main, sec] : [main];
  }
  // A firefly's turn at a square centre (the same as Maze Dash). With a diagonal held it takes
  // whichever of the two ways is open, turning off its current line first, so corners are flown
  // round without a stop. Pushing into a hedge where the path bends one way only takes the bend.
  // With the stick let go it takes the last way pressed at the first opening (so a turn can be
  // pressed early), else flies straight on until a hedge stops it.
  playerTurn(m, wants, cx, cy) {
    const ok = (k) => this.open(cx + DIRS[k][0], cy + DIRS[k][1]);
    if (!wants.length) return m.want && ok(m.want) ? m.want : m.dir && ok(m.dir) ? m.dir : null;
    if (wants.length === 2) {
      const [a, b] = wants[0] === m.dir ? [wants[1], wants[0]] : wants[1] === m.dir ? [wants[0], wants[1]] : wants;
      if (ok(a)) return a;
      if (ok(b)) return b;
    } else if (ok(wants[0])) return wants[0];
    if (m.dir && ok(m.dir)) return m.dir;
    const opp = wants.map((k) => BACK[k]);
    const ways = Object.keys(DIRS).filter((k) => ok(k) && !opp.includes(k) && !wants.includes(k) && !(m.dir && k === BACK[m.dir]));
    return ways.length === 1 ? ways[0] : null;
  }
  gap(a, b) { const dx = Math.abs(a.gx - b.gx), dy = Math.abs(a.gy - b.gy); return Math.hypot(Math.min(dx, this.tw - dx), this.tunnelCols.size ? Math.min(dy, this.th - dy) : dy); }
  inTunnel(m) { return this.tunnelRows.has(Math.round(m.gy)) && (m.gx < 4 || m.gx > this.tw - 5); }
  hunting() { return this.huntClock % 27 >= 7; } // 7 s of rest (spiders go to their corners), 20 s of hunting
  spiderTarget(s, targets) {
    if (!this.hunting() && !this.variant2) return s.corner;
    let near = targets[0], bd = 1e9;
    for (const p of targets) { const d = this.gap(s, p); if (d < bd) { bd = d; near = p; } }
    if (!near) return s.corner;
    if (s.kind === 1 && near.dir) return { x: near.gx + DIRS[near.dir][0] * 4, y: near.gy + DIRS[near.dir][1] * 4 }; // cuts you off
    if (s.kind === 2 && this.r() < (this.variant2 ? 0.25 : 0.5)) return null; // wanders
    if (s.kind === 3 && bd < 7) return s.corner; // shy: comes close, then backs off
    return { x: near.gx, y: near.gy };
  }
  moveSpider(s, targets, dt) {
    if (s.state === 'nest') {
      s.bob += dt;
      if (this.freeze > 0) return;
      s.wait -= dt;
      if (s.wait <= 0) {
        s.state = 'out'; s.gx = this.outX; s.gy = this.outY; s.dir = this.r() < 0.5 ? 'l' : 'r';
        // II: every time a spider leaves the web it picks a new way to hunt, so no route stays safe
        if (this.variant2) { s.kind = this.r.int(0, 3); s.webT = 4 + this.r() * 5; }
      }
      return;
    }
    if (this.freeze > 0) return;
    const lvl = Math.min(1.25, 1 + 0.04 * (this.level - 1)) * (this.variant2 ? 1.05 : 1);
    let speed = 5.6 * this.diff.speed * lvl;
    if (s.state === 'scared') speed *= 0.55;
    if (s.state === 'home') speed = 12;
    if (this.inTunnel(s) && s.state !== 'home') speed *= 0.6;
    // two spiders on the same path: the one behind hangs back instead of crawling on top of the other
    if (s.state !== 'home') speed *= Bot.queue(s, this.spiders.filter((o) => o.state === s.state), DIRS, 'gx', 'gy', 2);
    if (s.webT > 0 && s.state === 'out') s.webT -= dt;
    const cx = Math.round(s.gx), cy = Math.round(s.gy);
    const atC = Math.abs(s.gx - cx) < 1e-6 && Math.abs(s.gy - cy) < 1e-6;
    let want = s.dir;
    if (atC && this.variant2 && s.state === 'out' && s.webT <= 0 && this.tiles[cy] && this.tiles[cy][this.wrapX(cx)] === 0 && this.webs.length < 8 && !this.webs.some((w) => w.x === this.wrapX(cx) && w.y === cy)) {
      this.webs.push({ x: this.wrapX(cx), y: cy, t: 14 }); s.webT = 5 + this.r() * 5;
    }
    if (atC) {
      const opts = Object.keys(DIRS).filter((k) => k !== BACK[s.dir] && this.open(cx + DIRS[k][0], cy + DIRS[k][1], s.state === 'home'));
      if (s.state === 'home') {
        // roll back into the web along the shortest way
        let best = null, bv = 1e9;
        for (const k of Object.keys(DIRS)) {
          const nx = this.wrapX(cx + DIRS[k][0]), ny = cy + DIRS[k][1];
          if (ny < 0 || ny >= this.th) continue;
          const v = this.homeDist[ny * this.tw + nx];
          if (v < bv && this.open(cx + DIRS[k][0], ny, true)) { bv = v; best = k; }
        }
        want = best;
        if (cx === this.nestC.x && cy === this.nestC.y) { s.state = 'nest'; s.wait = 1.2; s.dir = null; return; }
      } else if (s.state === 'scared' || !opts.length) {
        want = opts.length ? this.r.pick(opts) : BACK[s.dir];
      } else {
        const t = this.spiderTarget(s, targets);
        if (!t) want = this.r.pick(opts);
        else {
          let bv = 1e9;
          for (const k of opts) {
            const nx = cx + DIRS[k][0], ny = cy + DIRS[k][1];
            const v = Math.hypot(nx - t.x, ny - t.y);
            if (v < bv) { bv = v; want = k; }
          }
        }
      }
    }
    this.stepMover(s, want, speed, dt, s.state === 'home');
    if (!s.dir && s.state !== 'home') {
      const opts = Object.keys(DIRS).filter((k) => this.open(cx + DIRS[k][0], cy + DIRS[k][1]));
      s.dir = opts.length ? this.r.pick(opts) : null;
    }
    this.sync(s);
  }
  eat(p) {
    const x = this.wrapX(Math.round(p.gx)), y = Math.round(p.gy);
    if (Math.abs(p.gx - Math.round(p.gx)) > 0.35 || Math.abs(p.gy - y) > 0.35) return;
    const sd = this.seeds.findIndex((q) => q.x === x && q.y === y);
    if (sd >= 0) { this.seeds.splice(sd, 1); this.add(50, p); this.sfx('pick', 1.5); }
    const d = this.dew[y] && this.dew[y][x];
    if (!d) return;
    this.dew[y][x] = 0; this.dewLeft--; this.eaten++;
    if (d === 1) {
      this.add(10, p);
      if (this.dewSfx <= 0) { this.sfx('tick', 1.6); this.dewSfx = 0.12; }
    } else {
      this.add(50, p);
      this.sfx('power');
      this.burst(p.x, p.y, this.pal.fg, 14);
      // moonlight: the spiders curl up their courage and flee
      this.scareT = Math.max(2, 7.5 - this.level * 0.6) * (this.diff.assist ? 1.3 : 1);
      this.chain = 0;
      if (this.webs.length) { for (const w of this.webs) this.burst(OX + w.x * TX + TX / 2, OY + w.y * TY + TY / 2, this.pal.fg, 4, 60); this.webs = []; } // moonlight melts the webs
      for (const s of this.spiders) if (s.state === 'out' || s.state === 'scared') { s.state = 'scared'; if (s.dir) s.dir = BACK[s.dir]; }
    }
    // a berry appears below the web twice per garden (the second garden game has a beetle instead)
    if (!this.variant2 && !this.berry && this.berriesShown < 2 && this.eaten >= (this.berriesShown ? 170 : 70)) {
      this.berriesShown++;
      this.berry = { gx: this.outX, gy: this.doorY + 4, t: 9 };
    }
  }
  bonus() { return [100, 300, 500, 700, 1000, 2000, 3000, 5000][Math.min(7, this.level - 1)]; }
  update(dt) {
    if (this.over) return;
    if (this.interlude) { this.playInterlude(dt); return; }
    if (this.clearT > 0) {
      this.clearT -= dt;
      if (this.clearT <= 0) {
        // the story: act 1 leads into part two, then a scene after every second garden of part two
        const k = this.level - PART1;
        if (k === 0) this.interlude = { act: 0, t: 0, part2: true };
        else if (k > 0 && k % 2 === 0) this.interlude = { act: (k / 2) % 3, t: 0 };
        else this.newGarden(this.level + 1);
      }
      return;
    }
    if (this.freeze <= 0) this.gateT += dt;
    for (const w of this.webs) w.t -= dt;
    this.webs = this.webs.filter((w) => w.t > 0);
    if (this.freeze > 0) this.freeze -= dt;
    if (this.dewSfx > 0) this.dewSfx -= dt;
    this.extra = 'DEW ' + this.dewLeft + (this.scareT > 0 ? '   MOONLIGHT ' + Math.ceil(this.scareT) : '');
    if (this.scareT > 0 && this.freeze <= 0) {
      this.scareT -= dt;
      if (this.scareT <= 0) for (const s of this.spiders) if (s.state === 'scared') s.state = 'out';
    } else if (this.freeze <= 0) this.huntClock += dt;
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input || {};
      const ws = this.wants(i);
      if (ws.length === 1) p.want = ws[0];
      p.rev = ws.length === 1 ? ws[0] : null;
      const webbed = this.webs.some((w) => w.x === this.wrapX(Math.round(p.gx)) && w.y === Math.round(p.gy));
      // computer players don't fly on top of whoever is just ahead
      const pace = p.bot ? Bot.queue(p, this.players.filter((q) => !q.dead), DIRS, 'gx', 'gy') : 1;
      if (this.freeze <= 0) this.stepMover(p, (cx, cy) => this.playerTurn(p, ws, cx, cy), (this.variant2 ? 7.6 : 7) * (webbed ? 0.5 : 1) * pace, dt);
      // after a diagonal, letting go keeps flying the way it was going
      if (ws.length === 2) p.want = p.dir || p.want;
      this.sync(p);
      this.eat(p);
      if (this.berry && this.gap(p, this.berry) < 0.7) {
        this.add(this.bonus(), p); this.sfx('coin'); this.say('+' + this.bonus(), 1); this.berry = null;
      }
      if (this.beetle && !this.beetle.gone && this.gap(p, this.beetle) < 0.7) {
        this.add(this.bonus(), p); this.sfx('coin'); this.say('BEETLE +' + this.bonus(), 1);
        this.burst(this.beetle.x, this.beetle.y, this.tint('beetle'), 14); this.beetle = null; this.beetleT = 18 + this.r() * 10;
      }
    }
    if (this.berry) { this.berry.t -= dt; this.sync(this.berry); if (this.berry.t <= 0) this.berry = null; }
    if (this.variant2) this.moveBeetle(dt);
    const targets = this.alive();
    for (const s of this.spiders) {
      this.moveSpider(s, targets, dt);
      if (s.state !== 'out' && s.state !== 'scared') continue;
      for (const p of targets) {
        if (p.dead || this.gap(p, s) > 0.65) continue;
        if (s.state === 'scared') {
          const pts = CHAIN[Math.min(3, this.chain++)];
          this.add(pts, p); this.sfx('coin', 1.2); this.say('+' + pts, 0.7);
          this.burst(s.x, s.y, this.spiderColor(s.kind), 12);
          s.state = 'home';
        } else this.kill(p);
      }
    }
    if (this.dewLeft <= 0 && !this.over) {
      this.add(1000 * this.level);
      this.sfx('win');
      this.say('GARDEN CLEARED', 2);
      this.clearT = 2;
    }
  }
  // The beetle walks in through a tunnel carrying a berry, wanders, and leaves the same way.
  moveBeetle(dt) {
    const rowsT = [...this.tunnelRows];
    if (!this.beetle) {
      this.beetleT -= dt;
      if (this.beetleT > 0 || !rowsT.length || this.freeze > 0) return;
      const y = this.r.pick(rowsT), fromLeft = this.r() < 0.5;
      this.beetle = { gx: fromLeft ? 0 : this.tw - 1, gy: y, dir: fromLeft ? 'r' : 'l', life: 16, seedT: 1 };
    }
    const b = this.beetle;
    b.life -= dt;
    const cx = Math.round(b.gx), cy = Math.round(b.gy);
    let want = b.dir;
    if (Math.abs(b.gx - cx) < 1e-6 && Math.abs(b.gy - cy) < 1e-6) {
      if (b.life <= 0 && this.tunnelRows.has(cy) && (cx === 0 || cx === this.tw - 1)) { this.beetle = null; this.beetleT = 15 + this.r() * 10; return; }
      const opts = Object.keys(DIRS).filter((k) => k !== BACK[b.dir] && this.open(cx + DIRS[k][0], cy + DIRS[k][1]));
      if (b.life <= 0) {
        // time to go: head for the nearest tunnel mouth
        const ty = rowsT.reduce((a, r) => (Math.abs(r - cy) < Math.abs(a - cy) ? r : a), rowsT[0]);
        const tx = cx < this.tw / 2 ? -3 : this.tw + 2;
        let bv = 1e9;
        for (const k of opts) { const v = Math.hypot(cx + DIRS[k][0] - tx, cy + DIRS[k][1] - ty); if (v < bv) { bv = v; want = k; } }
      } else if (opts.length) {
        // it runs from the nearest firefly: the way that ends up furthest from it, now and then a random one
        const near = this.alive().reduce((a, p) => (!a || this.gap(p, b) < this.gap(a, b) ? p : a), null);
        if (near && this.r() > 0.2) {
          let bv = -1;
          for (const k of opts) { const v = Math.hypot(cx + DIRS[k][0] - near.gx, cy + DIRS[k][1] - near.gy); if (v > bv) { bv = v; want = k; } }
        } else want = this.r.pick(opts);
      } else want = BACK[b.dir];
      // a trail of seeds behind it, 50 points each
      b.seedT -= 1;
      const sx = this.wrapX(cx);
      if (b.seedT <= 0 && this.tiles[cy][sx] === 0 && !this.dew[cy][sx] && !this.seeds.some((q) => q.x === sx && q.y === cy)) { this.seeds.push({ x: sx, y: cy }); b.seedT = 3; }
    }
    this.stepMover(b, want, 4.6 * Math.sqrt(this.diff.speed), dt);
    if (!b.dir) b.dir = BACK[want] || 'l';
    this.sync(b);
  }
  // ---- II: the interludes, a three-act story between gardens (A skips) ----
  playInterlude(dt) {
    const it = this.interlude;
    it.t += dt;
    this.banner = null; // no messages over the story
    if (it.t > 1 && this.players.some((p) => p.input && p.input.ap)) it.t = 99;
    if (it.t >= 8) { this.interlude = null; this.newGarden(this.level + 1); }
  }
  drawInterlude(g) {
    const P = this.pal, it = this.interlude, t = Math.min(it.t, 8);
    const ease = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    const lerp = (a, b, k) => a + (b - a) * k;
    const fly = (x, y, color, i, dir) => this.drawFirefly(g, { x, y, color, i, dir });
    const crawl = (x, y, color, dir = 'l') => this.spiderBody(g, x, y, color, false, { dir, kind: color === this.spiderColor(0) ? 0 : 1 });
    g.rect(0, 22, 640, 338, P.bg);
    for (let k = 0; k < 40; k++) g.rect((k * 157) % 640, 30 + ((k * 89) % 150), 1.5, 1.5, P.dim); // stars
    // the moon, the branch, the grass
    const moonX = 470, moonY = 110;
    const bright = it.act === 2 ? ease(4.5, 6.5) : 0;
    g.glow(P.fg, 10 + bright * 30); g.circle(moonX, moonY, 42, P.fg); g.noGlow();
    g.circle(moonX - 12, moonY - 8, 8, P.bg2); g.circle(moonX + 14, moonY + 12, 5, P.bg2);
    g.rect(0, 300, 640, 60, P.bg2);
    for (let x = 0; x < 640; x += 12) g.poly([x, 300, x + 6, 288 - (x * 7) % 9, x + 12, 300], P.green);
    g.line(0, 236, 640, 226, P.line, 6);
    for (let x = 40; x < 640; x += 90) g.poly([x, 232, x + 14, 220, x + 26, 230], P.green);
    // the web across the moon: spun in act 1, still there in act 3 until the fireflies tear it away
    const strands = 8;
    const spun = it.act === 0 ? ease(0.5, 4) : it.act === 2 ? 1 : 0;
    const torn = it.act === 2 ? ease(2.2, 4.5) : 0;
    if (spun > 0) {
      g.alpha(0.85);
      for (let k = 0; k < strands; k++) {
        if (k / strands > spun) break;
        if (torn > 0 && k / strands < torn) continue;
        const a = (k * Math.PI * 2) / strands, drop = it.act === 2 ? torn * 80 : 0;
        g.line(moonX, moonY + drop, moonX + Math.cos(a) * 70, moonY + Math.sin(a) * 60 + drop, P.fg, 1.2);
      }
      for (const r of [18, 34, 52]) if (r / 52 <= spun * 1.3 && torn < 0.8) { g.ring(moonX, moonY + (it.act === 2 ? torn * 80 : 0), r, P.fg, 1); }
      g.alpha(1);
    }
    const titles = ['ACT 1 · THE WEB IS SPUN', 'ACT 2 · THE FLIGHT', 'ACT 3 · MOONRISE'];
    const lines = ['The spiders weave a web across the moon, and the garden goes dark.', 'Two fireflies lead the spiders on a chase until they tangle in their own thread.', 'Together the fireflies tear the web away. The moon shines on the garden again.'];
    if (it.act === 0) {
      // two spiders climb up and spin; two fireflies arrive and look up at the dark moon
      crawl(lerp(380, moonX - 70, ease(0, 3)), lerp(330, moonY + 50, ease(0, 3)), this.spiderColor(0), 'u');
      crawl(lerp(580, moonX + 70, ease(0.4, 3.4)), lerp(330, moonY + 50, ease(0.4, 3.4)), this.spiderColor(1), 'u');
      const k = ease(4, 6.5), bob = Math.sin(this.t * 4) * 3;
      fly(lerp(-20, 160, k), 190 + bob, P.blue, 0, 'r'); fly(lerp(-60, 120, k), 175 - bob, P.red, 1, 'r');
    } else if (it.act === 1) {
      // the fireflies race along the branch, the spiders in pursuit; they swoop up, the spiders collide
      const run = ease(0, 3.5), loop = ease(3.5, 5);
      const fx = lerp(-20, 420, run) + loop * 60, fy = 205 - Math.sin(loop * Math.PI) * 110;
      fly(fx, fy, P.blue, 0, loop > 0 && loop < 1 ? 'u' : 'r'); fly(fx - 34, fy + 12, P.red, 1, loop > 0 && loop < 1 ? 'u' : 'r');
      const tangle = ease(4.6, 5.2), fall = ease(5.2, 7);
      if (fall <= 0) {
        crawl(lerp(-140, 470, Math.min(1, ease(0.6, 4.6))) - (1 - tangle) * 0, 218, this.spiderColor(0), 'r');
        crawl(lerp(780, 500, ease(3, 4.6)), 218, this.spiderColor(1), 'l');
      } else {
        // tangled together in thread, they drop into the grass
        const y = 218 + fall * 90;
        g.alpha(0.8); for (let k = 0; k < 6; k++) g.ring(485, y, 8 + k * 2, P.fg, 1); g.alpha(1);
        crawl(478, y, this.spiderColor(0), 'r'); crawl(492, y + 4, this.spiderColor(1), 'l');
      }
      if (tangle > 0) { g.glow(P.yellow, 20); g.circle(fx, fy, 3 + tangle * 6, P.yellow); g.noGlow(); }
    } else {
      // the fireflies take the web at both sides and pull it down; then many small lights rise
      const k = ease(0, 2.2), bob = Math.sin(this.t * 5) * 3;
      fly(lerp(80, moonX - 74, k), lerp(200, moonY + bob, k) + ease(2.2, 4.5) * 80, P.blue, 0, 'r');
      fly(lerp(600, moonX + 74, k), lerp(200, moonY - bob, k) + ease(2.2, 4.5) * 80, P.red, 1, 'l');
      const rise = ease(4.5, 8);
      for (let n = 0; n < 24; n++) {
        const x = (n * 53) % 640, y = 300 - rise * (120 + (n * 37) % 160) - Math.sin(this.t * 2 + n) * 4;
        if (rise > 0) { g.glow(P.yellow, 8); g.circle(x, y, 2, n % 3 ? P.yellow : P.green); g.noGlow(); }
      }
    }
    if (it.part2) g.text('PART TWO · THE GARDEN FIGHTS BACK', 320, 52, { size: 10, color: P.cyan, align: 'center', bold: true });
    g.text(titles[it.act], 320, 34, { size: 14, color: P.yellow, align: 'center', bold: true });
    g.text(lines[it.act], 320, 318, { size: 10, color: P.fg, align: 'center' });
    if (it.t > 1) g.text('A: skip', 632, 344, { size: 8, color: P.dim, align: 'right' });
  }
  draw(g) {
    if (this.interlude) return this.drawInterlude(g);
    const P = this.pal;
    const flash = this.clearT > 0 && Math.floor(this.clearT * 6) % 2;
    const hedge = flash ? P.fg : P[HEDGE[this.garden]];
    // hedges: a dark leafy fill in the garden's colour, a bright clipped edge along the paths
    const nestIn = mix(P.line, P.bg, 0.4), rim = hedge, fill = mix(hedge, P.bg, 0.55), leafD = mix(hedge, P.bg, 0.75), leafL = mix(hedge, P.fg, 0.25);
    const T = this.tiles, Wd = this.tw, Ht = this.th;
    const solid = (x, y) => x < 0 || y < 0 || x >= Wd || y >= Ht || T[y][x] === 1;
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wd; x++) {
      const t = T[y][x], sx = OX + x * TX, sy = OY + y * TY;
      if (t === 1) {
        const l = solid(x - 1, y) ? 0 : 2, r = solid(x + 1, y) ? 0 : 2, u = solid(x, y - 1) ? 0 : 2, d = solid(x, y + 1) ? 0 : 2;
        if (l || r || u || d) g.rect(sx, sy, TX, TY, rim);
        g.rect(sx + l, sy + u, TX - l - r, TY - u - d, fill);
        // leaves: a few darker and lighter specks, the same on every frame
        const h = (x * 73 + y * 151) % 7;
        g.rect(sx + 3 + h, sy + 4 + (h % 3) * 4, 2, 2, leafD);
        g.rect(sx + 10 - (h % 4), sy + 13 - (h % 2) * 3, 2, 2, leafL);
        if (u && h % 2) g.rect(sx + 4 + h, sy + 2, 2, 2, rim); // a leaf sticking out of the top edge
      } else if (t === 2) { g.rect(sx, sy, TX, TY, P.line); g.rect(sx + 2, sy + 2, TX - 4, TY - 4, nestIn); }
      else if (t === 3) { g.alpha(0.6); g.line(sx, sy + TY / 2, sx + TX, sy + TY / 2, P.fg, 1); g.alpha(1); }
      else if (t === 5 || t === 6) this.drawGate(g, sx, sy, this.gateOpen(t - 5), hedge);
    }
    // sticky webs the spiders leave on the paths
    for (const w of this.webs) {
      const cx = OX + w.x * TX + TX / 2, cy = OY + w.y * TY + TY / 2;
      g.alpha(w.t < 2 ? w.t / 2 * 0.7 : 0.7);
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4; g.line(cx - Math.cos(a) * 8, cy - Math.sin(a) * 9, cx + Math.cos(a) * 8, cy + Math.sin(a) * 9, P.fg, 1); }
      g.ring(cx, cy, 4, P.fg, 1); g.ring(cx, cy, 7.5, P.fg, 1);
      g.alpha(1);
    }
    for (const q of this.seeds) g.circle(OX + q.x * TX + TX / 2, OY + q.y * TY + TY / 2, 2.5, P.yellow);
    // the web inside the nest
    const n0 = this.nest[0], n1 = this.nest[this.nest.length - 1];
    const wx = OX + ((n0.x + n1.x) / 2) * TX + TX / 2, wy = OY + ((n0.y + n1.y) / 2) * TY + TY / 2;
    g.alpha(0.35);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; g.line(wx, wy, wx + Math.cos(a) * 30, wy + Math.sin(a) * 18, P.fg, 1); }
    g.ring(wx, wy, 9, P.fg, 1); g.ring(wx, wy, 18, P.fg, 1);
    g.alpha(1);
    // dew and moonflowers
    const dewC = mix(P.cyan, P.fg, 0.35);
    for (let y = 0; y < this.th; y++) for (let x = 0; x < this.tw; x++) {
      const d = this.dew[y][x];
      if (!d) continue;
      const cx = OX + x * TX + TX / 2, cy = OY + y * TY + TY / 2;
      if (d === 1) {
        g.circle(cx, cy, 1.9, dewC);
        if ((x * 5 + y * 3 + Math.floor(this.t * 2)) % 23 === 0) g.rect(cx - 0.5, cy - 3.5, 1, 7, P.fg), g.rect(cx - 3.5, cy - 0.5, 7, 1, P.fg); // a glint
      }
      else {
        const s = 1 + Math.sin(this.t * 5) * 0.15;
        g.glow(P.fg, 8);
        for (let k = 0; k < 5; k++) { const a = this.t * 0.8 + (k * 2 * Math.PI) / 5; g.circle(cx + Math.cos(a) * 4 * s, cy + Math.sin(a) * 4 * s, 2.6 * s, P.fg); }
        g.noGlow();
        g.circle(cx, cy, 2, P.yellow);
      }
    }
    if (this.berry) this.drawBerry(g, this.berry.x, this.berry.y);
    if (this.beetle) this.drawBeetle(g, this.beetle);
    for (const s of this.spiders) this.drawSpider(g, s);
    for (const p of this.players) if (!this.hidden(p)) this.drawFirefly(g, p);
  }
  // A thorn gate: a bramble across the path when shut; a few thorn stubs on the edges when open.
  drawGate(g, sx, sy, isOpen, hedge) {
    const P = this.pal;
    if (isOpen) {
      g.alpha(0.5);
      g.poly([sx, sy, sx + 4, sy + 3, sx, sy + 6], hedge); g.poly([sx + TX, sy + TY, sx + TX - 4, sy + TY - 3, sx + TX, sy + TY - 6], hedge);
      g.alpha(1);
      return;
    }
    const warn = this.gateWarn() && Math.floor(this.t * 10) % 2;
    g.rect(sx + 2, sy + 2, TX - 4, TY - 4, warn ? P.fg : hedge);
    for (let k = 0; k < 3; k++) g.poly([sx + 3 + k * 4, sy + 2, sx + 5 + k * 4, sy - 2, sx + 7 + k * 4, sy + 2], P.red);
    g.line(sx + 3, sy + 4, sx + TX - 3, sy + TY - 4, P.bg2, 1.5); g.line(sx + TX - 3, sy + 4, sx + 3, sy + TY - 4, P.bg2, 1.5);
  }
  drawBerry(g, x, y) {
    const P = this.pal;
    g.glow(P.red, 8);
    g.circle(x - 3, y + 2, 4, P.red); g.circle(x + 3, y + 2, 4, P.red);
    g.noGlow();
    g.poly([x, y - 2, x - 5, y - 7, x + 4, y - 6], P.green);
  }
  drawBeetle(g, b) {
    const P = this.pal, step = Math.floor(this.t * 12) % 2;
    g.save(); g.translate(b.x, b.y); g.rotate({ r: 0, d: Math.PI / 2, l: Math.PI, u: -Math.PI / 2 }[b.dir] || 0);
    for (let k = -1; k <= 1; k++) { const o = (k + step) % 2 ? 2 : -1; g.line(k * 4, -5, k * 4 + o, -9, P.dim, 1.5); g.line(k * 4, 5, k * 4 - o, 9, P.dim, 1.5); }
    g.circle(0, 0, 6.5, this.tint('beetle')); g.line(-6, 0, 5, 0, P.bg2, 1); g.circle(6, 0, 3, P.dim);
    g.restore();
    this.drawBerry(g, b.x, b.y - 10);
  }
  drawSpider(g, s) {
    const P = this.pal;
    if (s.state === 'nest') { const bob = Math.sin(s.bob * 3) * 2; return this.spiderBody(g, s.x, s.y + bob, this.spiderColor(s.kind), false, s); }
    if (s.state === 'home') {
      // curled up into a ball, rolling home
      g.circle(s.x, s.y, 4.5, this.tint('scared'));
      g.ring(s.x, s.y, 4.5, P.fg, 1);
      return;
    }
    const scared = s.state === 'scared';
    const col = scared ? (this.scareT < 2 && Math.floor(this.t * 8) % 2 ? P.fg : this.tint('scared')) : this.spiderColor(s.kind);
    this.spiderBody(g, s.x, s.y, col, scared, s);
  }
  spiderBody(g, x, y, col, scared, s) {
    const P = this.pal, moving = !!s.dir && this.freeze <= 0;
    if (!scared) g.glow(col, 5);
    for (let k = 0; k < 4; k++) {
      const w = moving ? Math.sin(this.t * 22 + k * 1.7) * 2.5 : 0;
      const ky = -4.5 + k * 3;
      g.line(x - 4, y + ky * 0.6, x - 9, y + ky - 2 + w, col, 1.5); g.line(x - 9, y + ky - 2 + w, x - 11, y + ky + 3 + w, col, 1.5);
      g.line(x + 4, y + ky * 0.6, x + 9, y + ky - 2 - w, col, 1.5); g.line(x + 9, y + ky - 2 - w, x + 11, y + ky + 3 - w, col, 1.5);
    }
    g.circle(x, y + 1, 6, col);
    g.circle(x, y - 5, 3.5, col);
    g.noGlow();
    // each spider has its own mark on its back
    if (!scared) {
      const mk = this.tint(col, true), k = (s && s.kind) || 0;
      if (k === 0) { g.rect(x - 1, y - 2, 2, 7, mk); }
      else if (k === 1) { g.circle(x - 2, y + 2, 1.4, mk); g.circle(x + 2, y + 2, 1.4, mk); }
      else if (k === 2) { g.poly([x - 2.5, y - 1, x + 2.5, y - 1, x - 2.5, y + 5, x + 2.5, y + 5], mk); }
      else { g.rect(x - 3, y + 1, 6, 1.6, mk); g.rect(x - 0.8, y - 2, 1.6, 6, mk); }
    }
    if (scared) { g.rect(x - 3, y - 6, 2, 2, P.bg); g.rect(x + 1, y - 6, 2, 2, P.bg); for (let k = -3; k < 3; k += 2) g.rect(x + k, y + 2 + (k & 2 ? 1 : 0), 2, 1, P.bg); }
    else { g.rect(x - 3, y - 6, 2, 2, P.fg); g.rect(x + 1, y - 6, 2, 2, P.fg); g.rect(x - 1, y - 2, 2, 1, P.bg); }
  }
  // Cached colours: a light core for a player colour, a dark back mark for a spider colour, and the
  // scared spiders and the beetle, kept clear of the player colours (Nord's dim is close to its blue,
  // Rose Pine's orange is its yellow).
  tint(c, dark) {
    const P = this.pal;
    if (this._tintPal !== P) { this._tintPal = P; this._tints = new Map(); }
    const key = dark ? c + 'd' : c;
    let v = this._tints.get(key);
    if (!v) {
      if (c === 'scared') v = mix(P.dim, P.bg, 0.45);
      else if (c === 'beetle') v = [P.orange, mix(P.orange, P.bg2, 0.35), mix(P.orange, P.bg2, 0.5)].find((x) => playerGap(P, x) >= FOE_GAP) || P.orange;
      else v = dark ? mix(c, P.bg, 0.55) : mix(c, P.fg, 0.6);
      this._tints.set(key, v);
    }
    return v;
  }
  spiderColor(k) {
    if (this._spPal !== this.pal) { this._spPal = this.pal; this._spCol = spiderColors(this.pal); }
    return this._spCol[k % 4];
  }
  drawFirefly(g, p) {
    const P = this.pal;
    const ang = { r: 0, d: Math.PI / 2, l: Math.PI, u: -Math.PI / 2 }[p.dir || p.want] || 0;
    const flap = Math.floor(this.t * (p.dir ? 24 : 10)) % 2; // wings beat faster while flying
    g.save(); g.translate(p.x, p.y); g.rotate(ang); g.scale(1.3); // a size up on the spiders, so players stand out
    g.alpha(0.55);
    const wl = flap ? 8 : 4;
    g.poly([0, -1, -5, -1 - wl, 2, -1 - wl * 0.8], P.fg); g.poly([0, 1, -5, 1 + wl, 2, 1 + wl * 0.8], P.fg);
    g.alpha(1);
    const pulse = Math.sin(this.t * 6 + p.i);
    g.alpha(0.16 + pulse * 0.05); g.circle(-4, 0, 11, p.color); g.alpha(1); // its light on the path
    g.glow(p.color, 12 + pulse * 4);
    g.circle(-4, 0, 4.5, p.color); // the glowing tail
    g.noGlow();
    g.circle(-5, -1.2, 1.6, this.tint(p.color)); // the light's bright core
    g.circle(2.5, 0, 3.2, p.color);
    g.rect(4, -2, 1.5, 1.5, P.bg); g.rect(4, 0.5, 1.5, 1.5, P.bg);
    g.line(5, -1, 8, -4, p.color, 1); g.line(5, 1, 8, 4, p.color, 1);
    g.restore();
  }
}

// Bot: run to the nearest dew it can reach safely; squares close to a hunting spider count as walls
// while it plans. With moonlight on, it chases scared spiders nearby; with a spider close and a
// moonflower closer, it goes for the flower.
export function hedgeBot(g, p, m) {
  const W = g.tw, H = g.th, cx = g.wrapX(Math.round(p.gx)), cy = Math.round(p.gy);
  const open = (x, y) => g.open(x, y);
  const hD = new Array(W * H).fill(1e9), q = [];
  for (const s of g.spiders) if (s.state === 'out') { const k = Math.round(s.gy) * W + g.wrapX(Math.round(s.gx)); hD[k] = 0; q.push(k); }
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % W, y = (k - x) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= W || !open(nx, ny)) continue; const nk = ny * W + nx; if (hD[nk] > hD[k] + 1) { hD[nk] = hD[k] + 1; q.push(nk); } }
  }
  const care = 1 + Math.round(2 * m.skill);
  const danger = (x, y) => hD[y * W + x] <= care;
  const me = Bot.bfs(W, H, (x, y) => open(x, y) && !danger(x, y), cx, cy);
  let goal = null, bd = 1e9;
  const scared = g.scareT > 1.5 ? g.spiders.filter((s) => s.state === 'scared') : [];
  for (const s of scared) { const d = me[Math.round(s.gy) * W + g.wrapX(Math.round(s.gx))]; if (d < 10 && d < bd) { bd = d; goal = { x: g.wrapX(Math.round(s.gx)), y: Math.round(s.gy) }; } }
  const close = hD[cy * W + cx] < 6;
  // team-mates share out the garden: dew near someone else counts as further away
  const mates = Bot.mates(g, p), apart = (x, y) => mates.reduce((s, o) => { const d = Math.abs(o.gx - x) + Math.abs(o.gy - y); return s + (d < 7 ? (7 - d) * (o.bot && o.i > p.i ? 0.5 : 1.3) : 0); }, 0);
  const lead = mates.filter((o) => !o.bot || o.i < p.i);
  const extra = (x, y) => lead.reduce((s, o) => { const d = Math.abs(o.gx - x) + Math.abs(o.gy - y); return s + (d < 3 ? (3 - d) * 0.9 : 0); }, 0);
  if (!goal) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = g.dew[y][x];
    if (!d) continue;
    const v = me[y * W + x] + apart(x, y) - (d === 2 && close ? 8 : 0) + (d === 2 && !close && g.dewLeft > 12 ? 6 : 0);
    if (v < bd) { bd = v; goal = { x, y }; }
  }
  if (!goal) return {};
  let D = Bot.ways(W, H, (x, y) => open(x, y) && !danger(x, y), goal.x, goal.y, extra);
  if (D[cy * W + cx] >= 1e9) D = Bot.ways(W, H, open, goal.x, goal.y, extra);
  const at = Bot.from(p, DIRS, (x, y) => D[y * W + g.wrapX(x)] ?? 1e9, 'gx', 'gy');
  at.x = g.wrapX(at.x);
  let best = null, bv = D[at.y * W + at.x];
  for (const [k, [dx, dy]] of Object.entries(DIRS)) {
    const nx = at.x + dx, ny = at.y + dy;
    if (nx < 0 || nx >= W || !open(nx, ny)) continue;
    const v = D[ny * W + nx];
    if (v < bv && !danger(nx, ny)) { bv = v; best = k; }
  }
  if (!best && hD[cy * W + cx] <= care + 3) {
    best = Object.keys(DIRS).filter((k) => { const nx = cx + DIRS[k][0], ny = cy + DIRS[k][1]; return nx >= 0 && nx < W && open(nx, ny); })
      .sort((a, b) => hD[(cy + DIRS[b][1]) * W + cx + DIRS[b][0]] - hD[(cy + DIRS[a][1]) * W + cx + DIRS[a][0]])[0];
  }
  return best && at.back ? at.back : best ? Bot.corner(at.x, at.y, best, DIRS, (x, y) => D[y * W + g.wrapX(x)] ?? 1e9, (x, y) => x >= 0 && x < W && open(x, y) && !danger(x, y)) : {};
}

export default {
  id: 'firefly-hedge',
  title: 'Firefly Hedge',
  genre: 'Maze chase',
  blurb: 'Night in the hedge garden. Gather every drop of dew while spiders hunt you; a moonflower makes them flee. Clear three gardens and part two begins: the garden fights back, with new mazes, thorn gates, sticky webs, a seed-dropping beetle and a story between gardens.',
  controls: 'Stick/arrows: fly (you turn at the next opening, so press early; hold a diagonal to round corners).  Side tunnels lead round.  Webs slow you; moonlight melts them.  A skips a story scene.',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['gggggggg', 'g.c.o.cg', 'g.gg.g.g', 'gc.yy..g', 'g.gg.g.g', 'g.c.d.cg', 'g..ddd.g', 'gggggggg'],
  bot: hedgeBot,
  Game: HedgeGame,
};
