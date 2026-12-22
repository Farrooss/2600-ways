// Floe Builder — hop across drifting ice to build an igloo before you freeze. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { mix, foe, playerGap, FOE_GAP } from '../gfx.js';
import { clamp, wrap } from '../util.js';

const SHORE = 128; // feet y on shore
const ROWS = [172, 220, 268, 316];
const LOOP = 760;
const FW = 26; // one floe block
const EDGE = 8; // a landing this close past a floe's edge still counts: you're pulled onto it
const SWIM = 1; // seconds you can swim after falling in, to reach a floe before you sink
const LIFE_EVERY = 1000; // an extra life every this many points
// the igloo tally at the end of a level: each block, then each degree left, counted into the score
const TALLY_BLOCK = 0.12, TALLY_DEGREE = 0.06; // seconds per count
// later levels stop getting richer and faster: points per block or degree stop growing after
// PTS_CAP, the ice stops speeding up after SPEED_CAP (keeps extra lives from coming too easily)
const PTS_CAP = 5, SPEED_CAP = 8;
// the player: a hooded parka (X), fur trim and face (f), eyes (e), mittens and boots (k)
const BODY = ['.XXXX.', 'XffffX', 'XfefeX', '.XffX.', 'XXXXXX', 'kXXXXk', '.XXXX.'];
const LEGS = { stand: ['.k..k.', '.k..k.'], jump: ['kk..kk', '......'], walk: [['.k..k.', 'k...k.'], ['.k..k.', '.k..k.'], ['.k..k.', '.k...k']] };
const SPR = {}; // the rows for each pose, built once
for (const [k, v] of Object.entries({ stand: LEGS.stand, jump: LEGS.jump, w0: LEGS.walk[0], w1: LEGS.walk[1], w2: LEGS.walk[2] })) SPR[k] = [...BODY, ...v];

class FloeBuilder extends Game {
  constructor(s) {
    super(s);
    this.lives += 3; // a forgiving game: more lives to start with
    this.nextLife = LIFE_EVERY;
    this.newLevel(1);
  }
  newLevel(w) {
    this.level = w;
    this.blocks = 0;
    this.need = 16;
    this.temp = 45;
    const sp = (36 + Math.min(w, SPEED_CAP) * 7) * this.diff.speed;
    this.rows = ROWS.map((y, i) => ({
      y, dir: i % 2 ? -1 : 1, speed: sp * (1 + (i % 2) * 0.15), off: this.r() * LOOP, visited: false,
      groups: [0, 1, 2].map((k) => (k * LOOP) / 3), size: w > 3 && i % 2 ? 2 : 3,
    }));
    this.critters = [];
    this.fish = [];
    this.bear = w >= 5 ? { x: 40, dir: 1 } : null;
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1; }
    this.say('LEVEL ' + w + ' — BUILD THE IGLOO', 1.6);
  }
  spawn(p) {
    p.x = this.spread(p.i, 120, 360); p.y = SHORE; p.row = -1; p.jump = null; p.face = 1; p.swim = 0;
    this.temp = Math.max(this.temp, 30);
  }
  floeSpans(row) {
    const spans = [];
    for (const gx of row.groups) {
      const x = wrap(gx + row.off, LOOP) - 60;
      spans.push([x, x + FW * row.size]);
      spans.push([x - LOOP, x - LOOP + FW * row.size]);
    }
    return spans;
  }
  onFloe(row, x) {
    return this.floeSpans(row).some(([a, b]) => x > a + 2 && x < b - 2);
  }
  // Where a player at x ends up on this row: on a floe (pulled in from the very edge), or null in the water.
  catchFloe(row, x) {
    const s = this.floeSpans(row).find(([a, b]) => x > a - EDGE && x < b + EDGE);
    return s ? clamp(x, s[0] + 4, s[1] - 4) : null;
  }
  // Points also earn lives: one more every LIFE_EVERY points.
  add(pts, p) {
    super.add(pts, p);
    if (this.versus) return;
    while (this.score >= this.nextLife) {
      this.nextLife += LIFE_EVERY;
      this.lives++;
      this.say('EXTRA LIFE!', 1.2);
      this.sfx('coin');
    }
  }
  // Fell in: swim for a moment. Reaching a floe in time saves you.
  fallIn(p) {
    if (p.swim || p.inv > 0) return;
    p.swim = SWIM;
    p.jump = null;
    this.sfx('splash');
  }
  // Landing on a row's floe (from a jump or a swim): every new white row adds a block.
  landed(p, row) {
    if (!row.visited) {
      row.visited = true;
      if (this.blocks < this.need) { this.blocks++; this.add(10 * this.mult()); this.sfx('pick', 1 + this.blocks * 0.03); if (this.blocks === this.need) this.say('IGLOO READY — GO INSIDE!', 2); }
      if (this.rows.every((r) => r.visited)) this.rows.forEach((r) => (r.visited = false));
    } else this.sfx('hop');
  }
  rowVel(row) { return row.dir * row.speed; }
  // what one block, degree or landing is worth on this level
  mult() { return Math.min(this.level, PTS_CAP); }
  // Inside the igloo: count the blocks away one by one, then the degrees left, scoring each.
  tallyStep(dt) {
    const k = this.tally;
    k.t -= dt;
    if (k.t > 0) return;
    if (this.blocks > 0) {
      this.blocks--; k.t = TALLY_BLOCK;
      this.add(20 * this.mult()); this.sfx('pick', 1 + this.blocks * 0.03);
    } else if (this.temp >= 1) {
      this.temp = Math.floor(this.temp) - 1; k.t = TALLY_DEGREE;
      this.add(15 * this.mult()); this.sfx('hop', 1.2);
    } else if (!k.done) { k.done = true; k.t = 0.8; }
    else { this.tally = null; this.newLevel(this.level + 1); }
    this.extra = `TEMP ${Math.max(0, Math.ceil(this.temp))}°   IGLOO ${this.blocks}/${this.need}`;
  }
  update(dt) {
    if (this.over) return;
    if (this.tally) { this.tallyStep(dt); return; }
    this.temp -= dt * (this.diff.assist ? 0.7 : 1);
    this.extra = `TEMP ${Math.max(0, Math.ceil(this.temp))}°   IGLOO ${this.blocks}/${this.need}`;
    if (this.temp <= 0) {
      this.temp = 0;
      for (const p of this.alive()) this.kill(p, { force: true });
      this.temp = 45;
    }
    for (const r of this.rows) r.off += this.rowVel(r) * dt;
    // critters: geese ride the rows and shove you
    const want = Math.min(4, Math.floor((this.level - 1) * this.diff.density));
    if (this.critters.length < want && this.r() < dt * 0.4) {
      const ri = this.r.int(0, 3), d = this.r.sign();
      this.critters.push({ row: ri, x: d > 0 ? -20 : 660, d, kind: this.level > 3 && this.r() < 0.4 ? 'crab' : 'goose' });
    }
    if (this.fish.length < 1 && this.r() < dt * 0.15) {
      const ri = this.r.int(0, 3), d = this.r.sign();
      this.fish.push({ row: ri, x: d > 0 ? -20 : 660, d });
    }
    for (const c of this.critters) { c.x += c.d * (60 + this.level * 4) * this.diff.speed * dt; if (c.x < -40 || c.x > 680) c.gone = true; }
    for (const f of this.fish) { f.x += f.d * 50 * dt; if (f.x < -40 || f.x > 680) f.gone = true; }
    if (this.bear) {
      this.bear.x += this.bear.dir * 50 * this.diff.speed * dt;
      if (this.bear.x < 20 || this.bear.x > 460) this.bear.dir *= -1;
    }
    for (const p of this.players) {
      if (p.dead) continue;
      const inp = p.input;
      if (inp.x) p.face = Math.sign(inp.x);
      if (p.jump) {
        const j = p.jump;
        j.t += dt / 0.38;
        p.x = clamp(p.x + inp.x * 110 * dt + (j.carry || 0) * dt, 8, 632);
        p.y = j.y0 + (j.y1 - j.y0) * Math.min(1, j.t) - Math.sin(Math.min(1, j.t) * Math.PI) * 26;
        if (j.t >= 1) {
          p.jump = null;
          p.row = j.to;
          p.y = j.y1;
          if (p.row >= 0) {
            const row = this.rows[p.row], fx = this.catchFloe(row, p.x);
            if (fx == null) { this.fallIn(p); continue; }
            p.x = fx;
            this.landed(p, row);
          }
        }
        continue;
      }
      if (p.swim) {
        // swimming: the current carries you along with the row's ice; paddle left or right, climb
        // onto a floe if you reach one, sink when time is up
        const row = this.rows[p.row];
        p.x = clamp(p.x + this.rowVel(row) * dt + inp.x * 80 * dt, 8, 632);
        const fx = this.catchFloe(row, p.x);
        if (fx != null) { p.swim = 0; p.x = fx; p.inv = Math.max(p.inv, 0.3); this.landed(p, row); continue; }
        p.swim -= dt;
        if (p.swim <= 0) { p.swim = 0; this.kill(p, { force: true }); }
        continue;
      }
      if (p.row < 0) {
        p.x = clamp(p.x + inp.x * 120 * dt, 8, 632);
        if (inp.down) { p.jump = { y0: p.y, y1: ROWS[0], t: 0, to: 0 }; this.sfx('jump'); }
        // enter the igloo
        if (this.blocks >= this.need && Math.abs(p.x - 540) < 14) {
          this.temp = Math.ceil(this.temp);
          this.add(1000);
          this.sfx('win');
          this.say('IGLOO BUILT!', 1.4);
          this.tally = { t: 1, inside: p };
          return;
        }
        if (this.bear && Math.abs(this.bear.x - p.x) < 18) this.kill(p);
      } else {
        const row = this.rows[p.row];
        const nx = p.x + this.rowVel(row) * dt + inp.x * 100 * dt;
        p.x = nx;
        if (p.x < 6 || p.x > 634 || !this.onFloe(row, p.x)) { p.x = clamp(p.x, 8, 632); this.fallIn(p); if (p.swim) continue; }
        // holding up or down keeps hopping row after row
        if (inp.up) {
          const to = p.row - 1;
          p.jump = { y0: p.y, y1: to < 0 ? SHORE : ROWS[to], t: 0, to, carry: 0 };
          this.sfx('jump');
        } else if (inp.down && p.row < 3) {
          p.jump = { y0: p.y, y1: ROWS[p.row + 1], t: 0, to: p.row + 1, carry: 0 };
          this.sfx('jump');
        }
        if (inp.ap && this.blocks > 0 && this.blocks < this.need) {
          row.dir *= -1; this.blocks--; this.sfx('back');
        }
        for (const c of this.critters) if (c.row === p.row && Math.abs(c.x - p.x) < 14) {
          if (c.kind === 'crab') { this.kill(p); }
          else p.x += c.d * 90 * dt;
        }
        for (const f of this.fish) if (f.row === p.row && Math.abs(f.x - p.x) < 14) { f.gone = true; this.add(200); this.sfx('coin'); }
      }
    }
    this.critters = this.critters.filter((c) => !c.gone);
    this.fish = this.fish.filter((f) => !f.gone);
  }
  // colours worked out once per palette (light themes get pale snow and ice, dark themes bright ones)
  colours() {
    const P = this.pal;
    if (this._cp === P) return this._c;
    const light = P.mode === 'light';
    const snow = light ? P.bg : P.fg;
    // the first colour that can't be mistaken for a player in this theme (for the animals)
    const safe = (...cs) => cs.find((k) => playerGap(P, k) >= FOE_GAP) || cs[cs.length - 1];
    const f = foe(P, ['purple', 'pink']);
    const c = {
      ink: light ? P.fg : P.bg, // outlines around players and animals
      sky: light ? mix(P.cyan, P.bg, 0.82) : P.bg2,
      skyLow: light ? mix(P.orange, P.bg, 0.8) : mix(P.bg2, P.purple, 0.18),
      hills: light ? mix(P.cyan, P.bg, 0.6) : mix(P.bg2, P.fg, 0.14),
      snow, snowEdge: light ? mix(P.line, P.bg, 0.3) : mix(P.fg, P.cyan, 0.35),
      water: light ? mix(P.blue, P.bg, 0.7) : mix(P.blue, P.bg, 0.6), // keeps every player colour visible
      waterDeep: light ? mix(P.blue, P.bg, 0.62) : mix(P.blue, P.bg, 0.7),
      ice: snow, iceSide: light ? mix(P.cyan, P.bg, 0.45) : mix(P.fg, P.blue, 0.45),
      // a row already counted: greyed ice (a tint of cyan would be green in Gruvbox and Rose Pine)
      used: light ? mix(P.dim, P.bg, 0.5) : mix(P.fg, P.bg, 0.5),
      usedSide: light ? mix(P.dim, P.fg, 0.2) : mix(P.fg, P.bg, 0.72),
      igloo: light ? mix(P.cyan, P.bg, 0.55) : mix(P.fg, P.cyan, 0.3), iglooLine: light ? mix(P.cyan, P.fg, 0.35) : mix(P.cyan, P.bg, 0.4),
      crab: f, crabDark: mix(f, P.bg, 0.4),
      goose: light ? P.bg2 : safe(P.fg, mix(P.fg, P.dim, 0.2), mix(P.fg, f, 0.3)),
      fish: light ? mix(P.fg, P.cyan, 0.2) : safe(mix(P.fg, P.cyan, 0.2), mix(P.fg, P.dim, 0.2), mix(P.fg, f, 0.3)), // silvery
      bear: mix(P.dim, light ? P.fg : P.bg, 0.15),
      aurora1: mix(P.green, P.bg2, 0.55), aurora2: mix(P.purple, P.bg2, 0.6),
    };
    this._cp = P; this._c = c;
    return c;
  }
  draw(g) {
    const P = this.pal, C = this.colours(), t = this.t, light = P.mode === 'light';
    // sky: bands toward the horizon, a slow aurora, a low sun
    g.rect(0, 22, 640, 70, C.sky);
    g.alpha(0.6); g.rect(0, 70, 640, 22, C.skyLow); g.alpha(1);
    if (!light) {
      for (let i = 0; i < 18; i++) {
        g.alpha(0.3 + 0.3 * Math.sin(t * 2 + i * 1.7)); g.rect((i * 139 + 40) % 600 + 10, 26 + (i * 23) % 36, 1, 1, P.fg);
      }
      g.alpha(1);
    }
    g.alpha(light ? 0.35 : 0.5);
    for (const [col, y0, ph] of [[C.aurora1, 36, 0], [C.aurora2, 46, 2]]) {
      const pts = [];
      for (let x = 150; x <= 500; x += 35) pts.push(x, y0 + Math.sin(x * 0.02 + t * 0.6 + ph) * 6);
      for (let x = 500; x >= 150; x -= 35) pts.push(x, y0 + 5 + Math.sin(x * 0.02 + t * 0.6 + ph) * 6);
      g.poly(pts, col);
    }
    g.alpha(1);
    g.glow(P.orange, 20);
    g.circle(80, 64, 14, P.orange);
    g.noGlow();
    g.alpha(0.5); g.circle(80, 64, 19, mix(P.orange, C.sky, 0.6)); g.alpha(1);
    g.circle(80, 64, 14, P.orange);
    // far ice hills
    g.poly([0, 92, 0, 80, 60, 70, 110, 82, 190, 66, 260, 84, 330, 74, 420, 86, 470, 72, 560, 84, 640, 74, 640, 92], C.hills);
    // the shore: snow with drifts and a bright edge
    g.rect(0, 92, 640, SHORE - 92 + 6, C.snow);
    g.alpha(0.5);
    for (let i = 0; i < 9; i++) g.rect(i * 73 + 12, 100 + (i % 3) * 9, 26 + (i % 4) * 6, 2, C.snowEdge);
    g.alpha(1);
    g.rect(0, SHORE + 4, 640, 2, C.snowEdge);
    // water, darker further out, with drifting glints
    g.rect(0, SHORE + 6, 640, 360 - SHORE - 6, C.water);
    g.rect(0, 300, 640, 60, C.waterDeep);
    g.alpha(0.55);
    for (let i = 0; i < 30; i++) g.rect(((i * 83 + t * (8 + (i % 3) * 4)) % 660) - 10, SHORE + 20 + (i * 37) % 200, 6 + (i % 3) * 4, 1, P.cyan);
    g.alpha(1);
    // igloo: rows of ice blocks narrowing into a dome
    const ix = 540, iy = SHORE + 4;
    for (let k = 0; k < this.blocks; k++) {
      const row = Math.floor(k / 4), col = k % 4;
      const w = 64 - row * 12, bx = ix - w / 2 + (col * w) / 4, by = iy - 10 - row * 10;
      g.rect(bx, by, w / 4 - 1, 9, C.iglooLine);
      g.rect(bx, by, w / 4 - 2, 8, C.igloo);
    }
    if (this.blocks >= this.need) {
      g.glow(P.yellow, 12);
      g.rect(ix - 7, iy - 18, 14, 18, C.ink);
      g.frame(ix - 7, iy - 18, 14, 18, P.yellow, 2);
      g.noGlow();
      g.alpha(0.3 + 0.2 * Math.sin(t * 5)); g.rect(ix - 5, iy - 16, 10, 16, P.yellow); g.alpha(1);
    }
    // floes: a top face, a side face under it, and a faint reflection in the water
    for (const r of this.rows) {
      const top = r.visited ? C.used : C.ice, side = r.visited ? C.usedSide : C.iceSide;
      const bob = Math.sin(t * 2 + r.y) * 0.8;
      for (const [a, b] of this.floeSpans(r)) {
        if (b < -10 || a > 650) continue;
        for (let x = a; x < b - 1; x += FW) {
          const y = r.y - 1 + bob;
          g.alpha(0.18); g.rect(x + 3, y + 13, FW - 7, 3, top); g.alpha(1);
          g.rect(x + 1, y + 6, FW - 3, 5, side);
          g.rect(x + 1, y, FW - 3, 7, top);
          g.alpha(0.5); g.rect(x + 3, y + 1, FW - 12, 1, light ? P.bg : P.fg); g.alpha(1);
        }
      }
    }
    // fish: a silver snack that leaps a little
    for (const f of this.fish) {
      const y = this.rows[f.row].y + 2 - Math.abs(Math.sin(t * 6 + f.x * 0.05)) * 3;
      g.poly([f.x - 8 * f.d, y - 4, f.x + 8 * f.d, y, f.x - 8 * f.d, y + 4], C.fish);
      g.poly([f.x - 8 * f.d, y, f.x - 13 * f.d, y - 4, f.x - 13 * f.d, y + 4], C.fish);
      g.rect(f.x + 4 * f.d - 1, y - 1, 2, 2, C.ink);
    }
    for (const c of this.critters) {
      const y = this.rows[c.row].y - 8;
      if (c.kind === 'goose') {
        const bob = Math.floor(t * 8 + c.x * 0.1) % 2;
        // goose: an outlined body with a dark wing, a long neck and a head that bobs as it paddles
        const hx = c.x + c.d * 8, hy = y - 10 - bob;
        g.rect(c.x - 8, y - 5, 16, 9, C.ink); // body outline
        g.rect(hx - 3, hy - 1, 6, 11 + bob, C.ink); // neck and head outline
        g.rect(c.x - 7, y - 4, 14, 7, C.goose);
        g.rect(hx - 2, hy, 4, 10 + bob, C.goose);
        g.rect(c.x - 4 * c.d - 3, y - 2, 7, 3, mix(C.goose, P.dim, 0.6)); // wing
        g.rect(c.x - 9 * c.d - 2, y - 4, 4, 3, C.ink); // tail
        g.rect(hx + c.d - 1, hy + 1, 2, 2, C.ink); // eye
        g.rect(c.d > 0 ? hx + 2 : hx - 6, hy + 3, 4, 2, P.orange); // beak
        g.rect(c.x - 3, y + 4, 2, 2, C.ink); g.rect(c.x + 2, y + 4, 2, 2, C.ink); // feet
      } else {
        // crab: purple shell, eye stalks and snapping claws
        const snap = Math.floor(t * 6) % 2;
        g.rect(c.x - 9, y - 3, 18, 10, C.crabDark);
        g.rect(c.x - 8, y - 2, 16, 8, C.crab);
        g.rect(c.x - 12, y - 6 - snap, 5, 5, C.crab); g.rect(c.x + 7, y - 6 - snap, 5, 5, C.crab);
        g.rect(c.x - 10, y - 4 - snap, 1, 2, C.crabDark); g.rect(c.x + 9, y - 4 - snap, 1, 2, C.crabDark);
        g.rect(c.x - 4, y - 6, 2, 4, C.crabDark); g.rect(c.x + 2, y - 6, 2, 4, C.crabDark);
        g.rect(c.x - 4, y - 7, 2, 2, P.fg); g.rect(c.x + 2, y - 7, 2, 2, P.fg);
        for (let k = -1; k <= 1; k += 2) for (let l = 0; l < 3; l++) g.rect(c.x + k * (5 + l * 3), y + 6, 1, 3, C.crabDark);
      }
    }
    if (this.bear) {
      const b = this.bear, step = Math.floor(t * 6) % 2;
      g.rect(b.x - 15, SHORE - 19, 30, 16, C.ink);
      g.rect(b.x - 14, SHORE - 18, 28, 14, C.bear);
      g.rect(b.x + b.dir * 12 - 6, SHORE - 23, 12, 12, C.ink);
      g.rect(b.x + b.dir * 12 - 5, SHORE - 22, 10, 10, C.bear);
      g.rect(b.x + b.dir * 12 - 3, SHORE - 24, 3, 3, C.bear); // ear
      g.rect(b.x + b.dir * 15, SHORE - 19, 2, 2, C.ink); // eye
      g.rect(b.x + b.dir * 17 - 1, SHORE - 15, 3, 3, C.ink); // nose
      g.rect(b.x - 12, SHORE - 4, 5, 6 - step, C.bear); g.rect(b.x + 7, SHORE - 4, 5, 6 - (1 - step), C.bear);
    }
    for (const p of this.players) {
      if (this.hidden(p) || this.tally?.inside === p) continue; // the one who went in is inside the igloo
      const ink0 = { X: C.ink, f: C.ink, e: C.ink, k: C.ink };
      const rows = p.jump ? SPR.jump : p.input?.x ? SPR['w' + (Math.floor(this.t * 10) % 3)] : SPR.stand;
      // whole pixels (no seams between the sprite's squares) and a dark outline that keeps the
      // parka visible on snow, ice and water in every theme
      const x = Math.round(p.x), y = Math.round(p.y - 10), fl = { flip: p.face < 0 };
      if (p.swim) {
        const wy = Math.round(p.y) + 8, sw = Math.floor(this.t * 8) % 2;
        g.alpha(0.6); g.ring(x, wy, 9 + sw * 2, P.fg, 1); g.alpha(1);
        g.save(); g.clip(x - 12, wy - 30, 24, 30);
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1]]) g.sprite(rows, x + ox, wy - 8 + oy, 2, ink0, fl);
        g.sprite(rows, x, wy - 8, 2, { X: p.color, f: mix(p.color, light ? P.bg : P.fg, 0.65), e: C.ink, k: mix(p.color, C.ink, 0.55) }, fl);
        g.restore();
        g.rect(x - 9, wy - 1, 18, 2, mix(P.fg, C.water, 0.4)); // the waterline
        // a little bar shows how long you can keep swimming
        g.rect(x - 8, wy - 20, 16, 3, C.ink); g.rect(x - 7, wy - 19, Math.max(0, 14 * p.swim / SWIM), 1, p.swim < 0.35 ? P.red : P.fg);
        continue;
      }
      if (!p.jump && p.row >= 0) { g.alpha(0.3); g.rect(x - 7, y + 22, 14, 2, C.ink); g.alpha(1); } // shadow on the floe
      const ink = { X: C.ink, f: C.ink, e: C.ink, k: C.ink };
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.sprite(rows, x + ox, y + oy, 2, ink, fl);
      g.sprite(rows, x, y, 2, { X: p.color, f: mix(p.color, light ? P.bg : P.fg, 0.65), e: C.ink, k: mix(p.color, C.ink, 0.55) }, fl);
    }
    g.noGlow();
    // thermometer: a tube with a bulb
    const cold = this.temp < 12, tc = cold ? P.red : P.orange;
    g.rect(612, 30, 12, 56, C.ink);
    g.circle(618, 90, 9, C.ink);
    g.rect(614, 32 + 52 * (1 - this.temp / 45), 8, 52 * (this.temp / 45) + 4, tc);
    g.circle(618, 90, 7, tc);
    for (let k = 1; k < 4; k++) g.rect(626, 30 + k * 13, 3, 1, P.dim);
    if (cold && Math.floor(t * 4) % 2) { g.alpha(0.5); g.ring(618, 90, 11, P.red, 1.5); g.alpha(1); }
  }
}

export default {
  id: 'floe-builder',
  title: 'Floe Builder',
  genre: 'Arctic hopper',
  blurb: 'Jump from row to row of drifting ice. Every white row you land on adds a block to the igloo on the shore. Finish it and walk inside before you freeze. Geese shove you, crabs bite, fish are a free snack. Fall in and you have a second to swim to a floe.',
  controls: 'Up/down: jump between rows.  Left/right: walk.  A: reverse the row you stand on (costs a block).',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['........', '...cc...', '..cccc..', '.cc..cc.', '........', 'oo..oo..', '........', '..oo..oo'],
  // Bot: hop down to each white row and back up, jumping only when the ice will be under its feet
  // when it lands. Keeps to the middle of its floe, escapes crabs, and walks into the igloo once built.
  // It moves smoothly: it commits to one floe to walk to, steers gently toward a spot on its floe
  // (picked once per landing), and waits a short, personal moment before each hop, so two computer
  // players in the same spot don't hop in step.
  bot(g, p, m) {
    if (p.jump) { m.hopAt = null; return {}; }
    if (p.swim) {
      // in the water: paddle to the nearest floe edge
      m.hopAt = null;
      let best = null;
      for (const [a, b] of g.floeSpans(g.rows[p.row])) for (const e of [a, b]) if (!best || Math.abs(e - p.x) < Math.abs(best - p.x)) best = e;
      return { x: best == null ? 0 : Math.sign(best - p.x) };
    }
    // a smooth walk toward x: slows down near it and doesn't twitch once there
    const walk = (tx, fast = 1) => {
      const d = tx - p.x, dead = m.still ? 7 : 3;
      if (Math.abs(d) < dead) { m.still = true; return 0; }
      m.still = false;
      return clamp(d / 18, -fast, fast);
    };
    // hop when ready, but not in step with a teammate: after another player has just taken off it
    // waits a moment of its own (and players after the first add a tiny random wait to every hop)
    m.gap = m.gap ?? 0.14 + m.rnd() * 0.12;
    const hop = (y, x = 0) => {
      if (m.hopAt == null) m.hopAt = g.t + (p.i ? m.rnd() * 0.06 : 0);
      const busy = g.players.some((q) => q !== p && q.jump && q.jump.t * 0.38 < m.gap);
      // nor onto a team-mate standing (or about to land) where it would come down: wait, but not for ever
      const ri = p.row + y, vx = ri >= 0 ? g.rowVel(g.rows[ri]) * 0.4 : 0;
      const taken = ri >= 0 && Bot.mates(g, p).some((q) => (q.jump ? q.jump.to : q.row) === ri && Math.abs(q.x + (q.jump ? 0 : vx) - p.x) < 20);
      if (taken && g.t - m.hopAt < 1.6) return { x };
      return g.t >= m.hopAt && !busy ? (m.hopAt = null, { y, tap: true }) : { x };
    };
    const lands = (ri, x) => {
      if (ri < 0) return true;
      const row = g.rows[ri];
      return [-9, 0, 9].every((o) => g.onFloe({ ...row, off: row.off + g.rowVel(row) * 0.4 }, x + o));
    };
    if (p.row < 0) {
      m.aimRow = null; // a new spot on the next floe
      if (g.blocks >= g.need) {
        m.hopAt = null;
        const bear = g.bear && Math.abs(g.bear.x - p.x) < 60 && Math.sign(g.bear.x - p.x) === Math.sign(540 - p.x);
        return bear ? {} : { x: Math.abs(540 - p.x) < 4 ? 0 : clamp((540 - p.x) / 10, -1, 1) };
      }
      if (g.bear && Math.abs(g.bear.x - p.x) < 40) { m.hopAt = null; return { x: g.bear.x > p.x ? -1 : 1, y: lands(0, p.x) ? 1 : 0, tap: true }; }
      if (lands(0, p.x)) return hop(1);
      m.hopAt = null;
      // walk to where a floe will be, keeping to the same floe from look to look
      const row = g.rows[0], fut = { ...row, off: row.off + g.rowVel(row) * 0.6 };
      const mids = g.floeSpans(fut).map(([a, b]) => (a + b) / 2).filter((x) => x > 20 && x < 620 && (!g.bear || Math.abs(x - g.bear.x) > 50));
      const was = m.tx != null ? m.tx + g.rowVel(row) * (g.t - m.txT) : null;
      let tx = was != null ? mids.find((x) => Math.abs(x - was) < 20) : undefined;
      // the nearest floe, or the next one along when a team-mate is already making for it
      const others = Bot.mates(g, p).filter((q) => q.row <= 0 && q.i < p.i);
      const far = (x) => Math.abs(x - p.x) + others.filter((q) => Math.abs(q.x - x) < 45).length * 90;
      if (tx == null) tx = mids.sort((a, b) => far(a) - far(b))[0];
      m.tx = tx ?? null; m.txT = g.t;
      return tx == null ? {} : { x: walk(tx) };
    }
    m.tx = null;
    // which way: toward the nearest white row (or home to the shore once the igloo is built)
    let target = -1;
    if (g.blocks < g.need) {
      const white = [0, 1, 2, 3].filter((r) => r !== p.row && !g.rows[r].visited);
      // (one that a team-mate is about to land on is as good as done)
      const theirs = (r) => Bot.mates(g, p).some((q) => q.goalRow === r && (!q.bot || q.i < p.i));
      target = white.sort((a, b) => Math.abs(a - p.row) + (theirs(a) ? 2.5 : 0) - Math.abs(b - p.row) - (theirs(b) ? 2.5 : 0) || b - a)[0];
      if (target == null) target = p.row === 3 ? 2 : p.row + 1;
    }
    p.goalRow = target; // (team-mates read it)
    const to = p.row + Math.sign(target - p.row);
    // stay near a spot on the floe, chosen once per landing (each player a little to its own side)
    if (m.aimRow !== p.row) { m.aimRow = p.row; m.backRow = null; m.aim = (p.i % 2 ? 5 : -5) + Bot.miss(m, 6); m.still = false; }
    const row = g.rows[p.row], span = g.floeSpans(row).find(([a, b]) => p.x > a && p.x < b);
    // sharing a floe: line up along it, in the order they stand
    if (span) {
      const here = [...Bot.mates(g, p).filter((q) => q.row === p.row && !q.jump && !q.swim && q.x > span[0] - 4 && q.x < span[1] + 4), p].sort((a, b) => a.x - b.x || a.i - b.i);
      if (here.length > 1) { const w = span[1] - span[0] - 16, s = Math.min(24, w / (here.length - 1)); m.aim = (here.indexOf(p) - (here.length - 1) / 2) * s; m.crowded = true; }
      else if (m.crowded) { m.crowded = false; m.aim = p.i % 2 ? 5 : -5; }
    }
    const v = g.rowVel(row), edge = (v < 0 ? p.x - 6 : 634 - p.x) / Math.max(1, Math.abs(v)); // seconds until carried off screen
    // near the screen's edge: walk to the back of the floe, against the drift
    // (once it starts, it keeps at it until it hops: no turning back and forth)
    if (edge < 2.5) m.backRow = p.row;
    const back = m.backRow === p.row && span ? (v < 0 ? span[1] - 8 : span[0] + 8) : null;
    const sx = span ? walk(back ?? clamp((span[0] + span[1]) / 2 + m.aim, span[0] + 8, span[1] - 8), back != null ? 1 : 0.7) : 0;
    const crab = g.critters.find((c) => c.kind === 'crab' && c.row === p.row && Math.abs(c.x - p.x) < 70 && Math.sign(p.x - c.x) === c.d);
    // escaping a crab or the screen's edge: hop at once, to any row that has ice
    if (crab || edge < 1.2) for (const ri of [to, p.row - 1, p.row + 1]) if (ri >= -1 && ri <= 3 && ri !== p.row && lands(ri, p.x)) { m.hopAt = null; return { y: ri < p.row ? -1 : 1, tap: true }; }
    if (to !== p.row && to >= -1 && to <= 3 && lands(to, p.x)) return hop(to < p.row ? -1 : 1, sx);
    m.hopAt = null;
    return { x: sx };
  },
  Game: FloeBuilder,
};
