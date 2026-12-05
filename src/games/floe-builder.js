// Floe Builder — hop across drifting ice to build an igloo before you freeze. GPL-3.0-or-later.
import { Game } from '../game.js';
import { mix } from '../gfx.js';
import { clamp, wrap } from '../util.js';

const SHORE = 128; // feet y on shore
const ROWS = [172, 220, 268, 316];
const LOOP = 760;
const FW = 26; // one floe block

class FloeBuilder extends Game {
  constructor(s) {
    super(s);
    this.newLevel(1);
  }
  newLevel(w) {
    this.level = w;
    this.blocks = 0;
    this.need = 16;
    this.temp = 45;
    const sp = (36 + w * 7) * this.diff.speed;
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
    p.x = this.spread(p.i, 120, 360); p.y = SHORE; p.row = -1; p.jump = null; p.face = 1;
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
  rowVel(row) { return row.dir * row.speed; }
  update(dt) {
    if (this.over) return;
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
            const row = this.rows[p.row];
            if (!this.onFloe(row, p.x)) { this.sfx('splash'); this.kill(p); continue; }
            if (!row.visited) {
              row.visited = true;
              if (this.blocks < this.need) { this.blocks++; this.add(10 * this.level); this.sfx('pick', 1 + this.blocks * 0.03); if (this.blocks === this.need) this.say('IGLOO READY — GO INSIDE!', 2); }
              if (this.rows.every((r) => r.visited)) this.rows.forEach((r) => (r.visited = false));
            } else this.sfx('hop');
          }
        }
        continue;
      }
      if (p.row < 0) {
        p.x = clamp(p.x + inp.x * 120 * dt, 8, 632);
        if (inp.downP) { p.jump = { y0: p.y, y1: ROWS[0], t: 0, to: 0 }; this.sfx('jump'); }
        // enter the igloo
        if (this.blocks >= this.need && Math.abs(p.x - 540) < 14) {
          this.add(Math.ceil(this.temp) * 15 * this.level + 1000);
          this.sfx('win');
          this.newLevel(this.level + 1);
          return;
        }
        if (this.bear && Math.abs(this.bear.x - p.x) < 18) this.kill(p);
      } else {
        const row = this.rows[p.row];
        const nx = p.x + this.rowVel(row) * dt + inp.x * 100 * dt;
        p.x = nx;
        if (p.x < 6 || p.x > 634 || !this.onFloe(row, p.x)) { this.sfx('splash'); this.kill(p); continue; }
        if (inp.upP) {
          const to = p.row - 1;
          p.jump = { y0: p.y, y1: to < 0 ? SHORE : ROWS[to], t: 0, to, carry: 0 };
          this.sfx('jump');
        } else if (inp.downP && p.row < 3) {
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
  draw(g) {
    const P = this.pal;
    // sky + shore
    g.rect(0, 22, 640, 70, P.bg2);
    g.glow(P.orange, 20);
    g.circle(80, 58, 14, P.orange);
    g.noGlow();
    g.rect(0, 92, 640, SHORE - 92 + 6, P.fg);
    g.rect(0, SHORE + 6, 640, 360 - SHORE - 6, mix(P.blue, P.bg, 0.6)); // dark water keeps every player colour visible
    for (let i = 0; i < 30; i++) g.rect(((i * 83 + this.t * 10) % 660) - 10, SHORE + 20 + (i * 37) % 200, 10, 1, P.cyan);
    // igloo
    const ix = 540, iy = SHORE + 4;
    for (let k = 0; k < this.blocks; k++) {
      const row = Math.floor(k / 4), col = k % 4;
      const w = 64 - row * 12;
      g.rect(ix - w / 2 + (col * w) / 4, iy - 10 - row * 10, w / 4 - 1, 9, P.cyan);
    }
    if (this.blocks >= this.need) {
      g.glow(P.yellow, 12);
      g.rect(ix - 7, iy - 18, 14, 18, P.bg);
      g.frame(ix - 7, iy - 18, 14, 18, P.yellow, 2);
      g.noGlow();
    }
    // floes
    for (const r of this.rows) {
      for (const [a, b] of this.floeSpans(r)) {
        if (b < -10 || a > 650) continue;
        for (let x = a; x < b - 1; x += FW) g.rect(x + 1, r.y - 1, FW - 3, 10, r.visited ? P.cyan : P.fg);
      }
    }
    for (const f of this.fish) {
      const y = this.rows[f.row].y + 2;
      g.poly([f.x - 8 * f.d, y - 4, f.x + 8 * f.d, y, f.x - 8 * f.d, y + 4], P.green);
    }
    for (const c of this.critters) {
      const y = this.rows[c.row].y - 8;
      if (c.kind === 'goose') { g.rect(c.x - 7, y - 4, 14, 7, P.fg); g.rect(c.x + c.d * 6, y - 9, 4, 6, P.fg); g.rect(c.x + c.d * 9, y - 8, 4, 2, P.orange); }
      else { g.rect(c.x - 8, y - 2, 16, 8, P.red); g.rect(c.x - 11, y - 5, 4, 4, P.red); g.rect(c.x + 7, y - 5, 4, 4, P.red); }
    }
    if (this.bear) {
      const b = this.bear;
      g.rect(b.x - 14, SHORE - 18, 28, 14, P.dim);
      g.rect(b.x + b.dir * 12 - 5, SHORE - 22, 10, 10, P.dim);
      g.rect(b.x - 12, SHORE - 4, 5, 6, P.dim); g.rect(b.x + 7, SHORE - 4, 5, 6, P.dim);
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      g.glow(p.color, 6);
      g.sprite(['.XX.', 'XooX', '.XX.', 'XXXX', 'XXXX', '.XX.', 'X..X'], p.x, p.y - 10, 3, { X: p.color, o: P.fg }, { flip: p.face < 0 });
    }
    g.noGlow();
    // thermometer
    g.rect(612, 30, 12, 56, P.bg);
    g.rect(614, 32 + 52 * (1 - this.temp / 45), 8, 52 * (this.temp / 45), this.temp < 12 ? P.red : P.orange);
  }
}

export default {
  id: 'floe-builder',
  title: 'Floe Builder',
  genre: 'Arctic hopper',
  blurb: 'Jump from row to row of drifting ice. Every white row you land on adds a block to the igloo on the shore. Finish it and walk inside before you freeze. Geese shove you, crabs bite, fish are a free snack.',
  controls: 'Up/down: jump between rows.  Left/right: walk.  A: reverse the row you stand on (costs a block).',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['........', '...cc...', '..cccc..', '.cc..cc.', '........', 'oo..oo..', '........', '..oo..oo'],
  Game: FloeBuilder,
};
