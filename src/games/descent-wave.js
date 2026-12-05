// Descent Wave — hold the line against a marching formation. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';

const SPR = [
  ['...X...', '..XXX..', '.XXoXX.', 'XXXXXXX', '.XXXXX.', '.X.X.X.'],
  ['.XXXXX.', 'XX...XX', 'X.XoX.X', 'XX...XX', '.XXXXX.', 'X.X.X.X'],
  ['.......', '.XXXXX.', 'XXoXoXX', 'XXXXXXX', '.X.X.X.', 'X.....X'],
];
const SHIP = ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', 'XX.X.XX'];

class DescentWave extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'WAVE';
    // Versus: a score battle. Everyone has their own lives; highest score wins.
    this.versusEnd = 'score';
    this.players.forEach((p) => { this.spawn(p); p.cool = 0; });
    this.shots = [];
    this.bombs = [];
    this.makeShields();
    this.newWave(1);
  }
  spawn(p) { p.x = this.spread(p.i, 140, 500); p.y = 334; }
  makeShields() {
    this.cells = [];
    for (let s = 0; s < 4; s++) {
      const bx = 88 + s * 152;
      for (let j = 0; j < 6; j++) for (let i = 0; i < 10; i++) {
        if (j < 1 && (i < 2 || i > 7)) continue;
        if (j > 3 && i > 2 && i < 7) continue;
        this.cells.push({ x: bx + i * 4, y: 286 + j * 4, alive: true });
      }
    }
  }
  newWave(w) {
    this.level = w;
    this.aliens = [];
    const rows = 5, cols = 11;
    const startY = 50 + Math.min(5, w - 1) * 8;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
      this.aliens.push({ x: 90 + c * 36, y: startY + r * 26, t: r === 0 ? 0 : r < 3 ? 1 : 2, alive: true });
    this.dir = 1;
    this.stepT = 0;
    this.frame = 0;
    this.ufo = null;
    this.ufoT = 12 + this.r() * 10;
    this.say('WAVE ' + w, 1.2);
  }
  update(dt) {
    if (this.over) return;
    const live = this.aliens.filter((a) => a.alive);
    // players
    for (const p of this.players) {
      if (p.dead) continue;
      p.x = clamp(p.x + p.input.x * 220 * dt, 14, 626);
      p.cool -= dt;
      const mine = this.shots.filter((s) => s.owner === p).length;
      const maxShots = this.diff.assist ? 2 : 1;
      if (p.input.a && p.cool <= 0 && mine < maxShots) {
        this.shots.push({ x: p.x, y: p.y - 10, owner: p });
        p.cool = 0.25;
        this.sfx('shoot');
      }
    }
    // formation march: speed rises as it thins
    const frac = live.length / 55;
    const interval = Math.max(0.03, (0.05 + 0.6 * frac) / (this.diff.speed * (1 + this.level * 0.08)));
    this.stepT -= dt;
    if (this.stepT <= 0 && live.length) {
      this.stepT = interval;
      this.frame ^= 1;
      let minX = 999, maxX = -999;
      for (const a of live) { minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x); }
      if ((this.dir > 0 && maxX > 616) || (this.dir < 0 && minX < 24)) {
        this.dir *= -1;
        for (const a of live) a.y += 10;
      } else for (const a of live) a.x += 6 * this.dir;
      this.sfx('tick');
    }
    // alien fire from the bottom of a random column, aimed near a player
    const fireRate = (0.6 + this.level * 0.15) * this.diff.density * this.crowd;
    if (this.r() < fireRate * dt && live.length) {
      const targets = this.alive();
      const tgt = targets.length ? this.r.pick(targets) : null;
      let shooter = null;
      if (tgt && this.r() < this.diff.aim) {
        let best = 1e9;
        for (const a of live) {
          const d = Math.abs(a.x - tgt.x);
          if (d < best && !live.some((o) => o !== a && Math.abs(o.x - a.x) < 4 && o.y > a.y)) { best = d; shooter = a; }
        }
      }
      if (!shooter) shooter = this.r.pick(live);
      this.bombs.push({ x: shooter.x, y: shooter.y + 10, z: this.r() < 0.5 });
    }
    // ufo
    this.ufoT -= dt;
    if (this.ufoT <= 0 && !this.ufo) {
      const d = this.r.sign();
      this.ufo = { x: d > 0 ? -20 : 660, d };
      this.ufoT = 15 + this.r() * 10;
    }
    if (this.ufo) {
      this.ufo.x += this.ufo.d * 90 * dt;
      if (this.ufo.x < -30 || this.ufo.x > 670) this.ufo = null;
    }
    // shots
    for (const s of this.shots) {
      s.y -= 420 * dt;
      if (s.y < 24) s.dead = true;
      if (this.hitShield(s.x, s.y)) s.dead = true;
      for (const a of live) {
        if (!s.dead && Math.abs(s.x - a.x) < 12 && Math.abs(s.y - a.y) < 10) {
          a.alive = false; s.dead = true;
          this.add([30, 20, 10][a.t], s.owner);
          this.burst(a.x, a.y, this.pal[['pink', 'cyan', 'green'][a.t]], 8);
          this.sfx('hit');
        }
      }
      if (!s.dead && this.ufo && Math.abs(s.x - this.ufo.x) < 16 && Math.abs(s.y - 38) < 8) {
        s.dead = true;
        this.add(this.r.pick([50, 100, 150, 300]), s.owner);
        this.burst(this.ufo.x, 38, this.pal.red, 16);
        this.ufo = null;
        this.sfx('boom');
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
    const bs = (130 + this.level * 8) * this.diff.speed;
    for (const b of this.bombs) {
      b.y += bs * dt;
      if (b.y > 352) b.dead = true;
      if (this.hitShield(b.x, b.y)) b.dead = true;
      for (const p of this.players) {
        if (!b.dead && !p.dead && Math.abs(b.x - p.x) < 11 && Math.abs(b.y - p.y) < 8) {
          b.dead = true;
          this.kill(p);
        }
      }
    }
    this.bombs = this.bombs.filter((b) => !b.dead);
    // aliens eat shields and reach the ground
    for (const a of live) {
      for (const c of this.cells) if (c.alive && Math.abs(c.x - a.x) < 14 && Math.abs(c.y - a.y) < 10) c.alive = false;
      if (a.y > 318) { this.end(this.versus); return; }
    }
    if (!live.length) {
      this.add(500 * this.level);
      this.shots = []; this.bombs = [];
      this.newWave(this.level + 1);
      if (this.level % 3 === 1) this.makeShields();
    }
  }
  hitShield(x, y) {
    for (const c of this.cells) {
      if (c.alive && x > c.x - 1 && x < c.x + 5 && y > c.y - 2 && y < c.y + 6) {
        c.alive = false;
        for (const d of this.cells) if (d.alive && Math.abs(d.x - c.x) <= 4 && Math.abs(d.y - c.y) <= 4 && this.r() < 0.35) d.alive = false;
        return true;
      }
    }
    return false;
  }
  draw(g) {
    const P = this.pal;
    for (const c of this.cells) if (c.alive) g.rect(c.x, c.y, 4, 4, P.green);
    const cols = [P.pink, P.cyan, P.green];
    for (const a of this.aliens) {
      if (!a.alive) continue;
      const spr = SPR[a.t];
      const rows = this.frame ? spr : spr.map((r, j) => (j === spr.length - 1 ? r.split('').reverse().join('') : r));
      g.glow(cols[a.t], 6);
      g.sprite(rows, a.x, a.y, 3, { X: cols[a.t], o: P.bg });
    }
    g.noGlow();
    if (this.ufo) {
      g.glow(P.red, 10);
      g.poly([this.ufo.x - 16, 40, this.ufo.x - 8, 32, this.ufo.x + 8, 32, this.ufo.x + 16, 40, this.ufo.x + 10, 44, this.ufo.x - 10, 44], P.red);
      g.noGlow();
    }
    for (const s of this.shots) g.rect(s.x - 1, s.y - 6, 2, 8, s.owner.color);
    for (const b of this.bombs) {
      const o = Math.floor(this.t * 16) % 2 ? 2 : -2;
      g.line(b.x, b.y - 6, b.x + (b.z ? o : 0), b.y, P.orange, 2);
      g.line(b.x + (b.z ? o : 0), b.y, b.x, b.y + 4, P.orange, 2);
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      g.glow(p.color, 8);
      g.sprite(SHIP, p.x, p.y, 3, { X: p.color });
      g.noGlow();
    }
    g.rect(0, 350, 640, 2, P.line);
  }
}

export default {
  id: 'descent-wave',
  title: 'Descent Wave',
  genre: 'Fixed shooter',
  blurb: 'A formation of drones marches side to side and steps closer every time it hits the edge. The fewer there are, the faster they come. Shoot them all before they land.',
  controls: 'Left/right: move.  A: fire.  Hide behind the bunkers; they crumble.',
  versus: 'Score battle: same formation, own lives. Highest score wins when the last ship is gone.',
  icon: ['.X....X.', '..XXXX..', '.XoXXoX.', 'XXXXXXXX', 'X.X..X.X', '........', '...XX...', '..XXXX..'],
  // Bot: dodge falling bombs; otherwise slide under the nearest exposed drone (leading the march)
  // and fire. Team-mates keep a little apart.
  bot(g, p, m) {
    const bs = (130 + g.level * 8) * g.diff.speed;
    const threat = g.bombs.find((b) => b.y < p.y && Math.abs(b.x - p.x) < 18 && (p.y - b.y) / bs < 0.55);
    if (threat) return { x: threat.x > p.x ? -1 : 1 };
    const live = g.aliens.filter((a) => a.alive);
    const front = live.filter((a) => !live.some((o) => o !== a && Math.abs(o.x - a.x) < 4 && o.y > a.y));
    const interval = Math.max(0.03, (0.05 + 0.6 * (live.length / 55)) / (g.diff.speed * (1 + g.level * 0.08)));
    const aimX = (a) => a.x + g.dir * (6 / interval) * ((p.y - a.y) / 420);
    const crowd = (x) => g.players.some((q) => q !== p && !q.dead && Math.abs(q.x - x) < 40) ? 60 : 0;
    let tgt = g.ufo && Math.abs(g.ufo.x + g.ufo.d * 90 * ((p.y - 38) / 420) - p.x) < 90 ? { x: g.ufo.x + g.ufo.d * 90 * ((p.y - 38) / 420) } : null;
    if (!tgt) { const a = front.sort((u, v) => Math.abs(aimX(u) - p.x) + crowd(aimX(u)) - Math.abs(aimX(v) - p.x) - crowd(aimX(v)))[0]; if (a) tgt = { x: aimX(a) }; }
    if (!tgt) return {};
    const tx = tgt.x + Bot.miss(m, 18);
    // don't walk into a bomb's path
    const dir = Math.abs(tx - p.x) < 4 ? 0 : Math.sign(tx - p.x);
    const block = g.bombs.some((b) => b.y > 220 && Math.abs(b.x - (p.x + dir * 20)) < 14);
    return { x: block ? 0 : dir, a: Math.abs(tx - p.x) < 10, tap: true, holdDir: true };
  },
  Game: DescentWave,
};
