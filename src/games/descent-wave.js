// Descent Wave — hold the line against a marching formation. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix, foe, playerGap, colorDist, FOE_GAP } from '../gfx.js';

// Drone sprites, two march frames each (h = lit top, X = body, d = shaded legs, o = eyes).
const SPR = [
  [['...h...', '..hXh..', '.XoXoX.', 'XXXXXXX', '.d.d.d.', 'd.....d'],
    ['...h...', '..hXh..', '.XoXoX.', 'XXXXXXX', '.d.d.d.', '.d...d.']],
  [['h.....h', '.hhhhh.', 'XXoXoXX', 'XXXXXXX', 'Xd.d.dX', '.d...d.'],
    ['.h...h.', '.hhhhh.', 'XXoXoXX', 'XXXXXXX', '.d.d.d.', 'd.....d']],
  [['.hhhhh.', 'XXXXXXX', 'XoXXXoX', 'XXXXXXX', '.dd.dd.', 'd.....d'],
    ['.hhhhh.', 'XXXXXXX', 'XoXXXoX', 'XXXXXXX', '.dd.dd.', '.d...d.']],
];
const SHIP = ['...h...', '..hXh..', '.XXcXX.', 'XXXXXXX', 'Xd.d.dX'];
// Background stars: fixed, made once from a local generator (the game's own random stays untouched).
const STARS = [];
{ let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) STARS.push({ x: rnd() * 640, y: 24 + rnd() * 300, ph: rnd() * 6.28, sp: 0.6 + rnd() * 2, big: rnd() < 0.15 }); }

class DescentWave extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'WAVE';
    // Versus: a score battle. Everyone has their own lives; highest score wins.
    this.versusEnd = 'score';
    this.players.forEach((p) => { this.spawn(p); p.cool = 0; });
    this.shots = [];
    this.bombs = [];
    this.pops = []; // hit flashes (drawing only)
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
    for (const q of this.pops) q.t -= dt;
    if (this.pops.some((q) => q.t <= 0)) this.pops = this.pops.filter((q) => q.t > 0);
    if (this.over) return;
    const live = this.aliens.filter((a) => a.alive);
    // players
    this.makeRoom({ gx: 28, speed: 170, dt, along: 'x', ok: (x) => x > 14 && x < 626 });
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
          this.burst(a.x, a.y, this.droneCols()[a.t], 8);
          this.pops.push({ x: a.x, y: a.y, t: 0.25, c: this.droneCols()[a.t], txt: null });
          this.sfx('hit');
        }
      }
      if (!s.dead && this.ufo && Math.abs(s.x - this.ufo.x) < 16 && Math.abs(s.y - 38) < 8) {
        s.dead = true;
        const pts = this.r.pick([50, 100, 150, 300]);
        this.add(pts, s.owner);
        this.burst(this.ufo.x, 38, this.droneCols()[3], 16);
        this.pops.push({ x: this.ufo.x, y: 38, t: 0.9, c: s.owner.color, txt: String(pts) });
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
  // Enemy colours: pink/purple shades that can't be mistaken for a player in this theme (Tokyo Night
  // and Kanagawa purple is close to blue, so it's left out there). The three rows get the shades
  // that differ most from each other; the mothership the one in between.
  droneCols() {
    const P = this.pal;
    if (this._colP !== P) {
      this._colP = P;
      const all = [P.pink, P.purple, mix(P.pink, P.purple, 0.5), mix(P.pink, P.fg, 0.35), mix(P.purple, P.fg, 0.35), mix(P.pink, P.bg, 0.3), mix(P.purple, P.bg, 0.3)];
      let pool = all.filter((c) => playerGap(P, c) >= FOE_GAP + 5); // keep well clear of the players where the theme allows
      if (pool.length < 3) pool = all.filter((c) => playerGap(P, c) >= FOE_GAP);
      const t = [pool[0] || foe(P, ['pink', 'purple'])];
      while (t.length < 3) {
        let best = t[0], bd = -1;
        for (const c of pool) { const d = Math.min(...t.map((u) => colorDist(u, c))); if (d > bd) { bd = d; best = c; } }
        t.push(best);
      }
      const mid = mix(t[0], t[1], 0.5);
      t.push(playerGap(P, mid) >= FOE_GAP ? mid : t[2]);
      this._cols = t;
      this._maps = t.slice(0, 3).map((c) => ({ X: c, h: mix(c, P.fg, 0.4), d: mix(c, P.bg, 0.35), o: P.bg }));
      const bomb = mix(t[0], P.fg, 0.4);
      this._bomb = playerGap(P, bomb) >= FOE_GAP ? bomb : t[0];
      this._stone = mix(P.line, P.fg, 0.3);
      this._stoneHi = mix(P.line, P.fg, 0.5);
      this._ship = {};
    }
    return this._cols;
  }
  shipMap(p) {
    let m = this._ship[p.color];
    if (!m) m = this._ship[p.color] = { X: p.color, h: mix(p.color, this.pal.fg, 0.55), c: this.pal.fg, d: mix(p.color, this.pal.bg, 0.4) };
    return m;
  }
  draw(g) {
    const P = this.pal, t = this.t;
    const cols = this.droneCols();
    // sky: twinkling stars and a faint glow over the ground
    for (const s of STARS) {
      g.alpha(0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph)));
      g.rect(s.x, s.y, s.big ? 2 : 1, s.big ? 2 : 1, P.dim);
    }
    g.alpha(0.06); g.rect(0, 300, 640, 50, P.purple);
    g.alpha(0.06); g.rect(0, 326, 640, 24, P.purple);
    g.alpha(1);
    // bunkers: stone blocks with a lit top edge
    for (const c of this.cells) if (c.alive) { g.rect(c.x, c.y, 4, 4, this._stone); g.rect(c.x, c.y, 4, 1, this._stoneHi); }
    // the formation
    for (const a of this.aliens) {
      if (!a.alive) continue;
      g.sprite(SPR[a.t][this.frame], a.x, a.y, 3, this._maps[a.t]);
    }
    // the mothership: a domed saucer with running lights
    if (this.ufo) {
      const x = this.ufo.x, c = cols[3];
      g.glow(c, 10);
      g.poly([x - 16, 40, x - 8, 34, x + 8, 34, x + 16, 40, x + 10, 45, x - 10, 45], c);
      g.noGlow();
      g.poly([x - 6, 34, x - 5, 31, x - 2, 29, x + 2, 29, x + 5, 31, x + 6, 34], this._maps[0].h); // dome
      g.rect(x - 16, 40, 32, 1, this._maps[1].d);
      const k = Math.floor(t * 10) % 3;
      for (let i = 0; i < 3; i++) g.rect(x - 9 + i * 8, 41, 2, 2, i === k ? P.fg : P.bg);
    }
    // shots: a bright core in the shooter's colour
    for (const s of this.shots) {
      g.glow(s.owner.color, 6);
      g.rect(s.x - 1, s.y - 6, 2, 8, s.owner.color);
      g.noGlow();
      g.rect(s.x - 0.5, s.y - 6, 1, 3, P.fg);
    }
    // bombs: crackling zig-zags (z) or plain bolts
    const o = Math.floor(t * 16) % 2 ? 2 : -2;
    g.glow(this._bomb, 5);
    for (const b of this.bombs) {
      if (b.z) {
        g.line(b.x, b.y - 6, b.x + o, b.y - 2, this._bomb, 2);
        g.line(b.x + o, b.y - 2, b.x - o, b.y + 1, this._bomb, 2);
        g.line(b.x - o, b.y + 1, b.x, b.y + 4, this._bomb, 2);
      } else {
        g.rect(b.x - 1, b.y - 6, 2, 8, this._bomb);
        g.rect(b.x - 2, b.y + 1, 4, 3, this._bomb);
      }
    }
    g.noGlow();
    // hit flashes and the mothership's points
    for (const q of this.pops) {
      if (q.t <= 0) continue;
      if (q.txt) {
        g.alpha(Math.min(1, q.t * 2));
        g.text(q.txt, q.x, q.y - 14 - (0.9 - q.t) * 16, { size: 11, color: q.c, align: 'center', bold: true });
      } else {
        const k = 1 - q.t / 0.25, r = 4 + k * 10;
        g.alpha(1 - k);
        g.ring(q.x, q.y, r, q.c, 2);
        g.line(q.x - r, q.y, q.x - r + 4, q.y, P.fg, 1); g.line(q.x + r - 4, q.y, q.x + r, q.y, P.fg, 1);
      }
    }
    g.alpha(1);
    // ships with an engine flicker
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const m = this.shipMap(p);
      g.alpha(0.5 + 0.5 * (Math.floor(t * 20 + p.i) % 2));
      g.rect(p.x - 4, p.y + 8, 2, 2, m.h); g.rect(p.x + 2, p.y + 8, 2, 2, m.h);
      g.alpha(1);
      g.glow(p.color, 8);
      g.sprite(SHIP, p.x, p.y, 3, m);
      g.noGlow();
    }
    // the ground
    g.rect(0, 350, 640, 10, P.bg2);
    g.rect(0, 350, 640, 2, P.line);
    for (let x = 0; x < 640; x += 40) g.rect(x + 12, 354, 10, 1, P.line);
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
    // a drone a team-mate is already under, or on its way to, is theirs
    const crowd = (x) => g.players.reduce((s, q) => s + (q === p || q.dead ? 0 : Math.abs((q.goalX ?? q.x) - x) < 36 ? 160 : Math.abs(q.x - x) < 36 ? 60 : 0)
      + (q !== p && !q.dead && q.i < p.i && (q.x - p.x) * (q.x - x) < 0 ? 40 : 0), 0); // no crossing over
    let tgt = g.ufo && Math.abs(g.ufo.x + g.ufo.d * 90 * ((p.y - 38) / 420) - p.x) < 90 ? { x: g.ufo.x + g.ufo.d * 90 * ((p.y - 38) / 420) } : null;
    if (!tgt) { const a = front.sort((u, v) => Math.abs(aimX(u) - p.x) + crowd(aimX(u)) - Math.abs(aimX(v) - p.x) - crowd(aimX(v)))[0]; if (a) tgt = { x: aimX(a) }; }
    p.goalX = tgt ? tgt.x : p.x; // (team-mates read it)
    if (!tgt) return {};
    const tx = tgt.x + Bot.miss(m, 18);
    // don't walk into a bomb's path
    const dir = Math.abs(tx - p.x) < 4 ? 0 : Math.sign(tx - p.x);
    const block = g.bombs.some((b) => b.y > 220 && Math.abs(b.x - (p.x + dir * 20)) < 14);
    return { x: block ? 0 : dir, a: Math.abs(tx - p.x) < 10, tap: true, holdDir: true };
  },
  Game: DescentWave,
};
