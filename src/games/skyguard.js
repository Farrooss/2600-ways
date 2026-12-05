// Skyguard — shoot down incoming warheads before they reach your towns. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp, dist } from '../util.js';

const GROUND = 334;

class Skyguard extends Game {
  constructor(s) {
    super(s);
    this.livesLabel = 'TOWNS';
    this.levelLabel = 'WAVE';
    const nb = Math.max(2, this.n + 1);
    this.bases = [];
    for (let i = 0; i < nb; i++) this.bases.push({ x: 40 + (560 * i) / (nb - 1), ammo: 0, alive: true });
    this.cities = [];
    const free = [];
    for (let x = 60; x < 600; x += 18) if (this.bases.every((b) => Math.abs(b.x - x) > 34)) free.push(x);
    for (let i = 0; i < 6; i++) this.cities.push({ x: free[Math.floor(((i + 0.5) * free.length) / 6)], alive: true });
    this.players.forEach((p) => { this.spawn(p); p.cool = 0; });
    this.missiles = [];
    this.interceptors = [];
    this.blasts = [];
    this.bonusAt = 10000;
    this.newWave(1);
  }
  spawn(p) { p.x = this.spread(p.i, 160, 480); p.y = 170; }
  newWave(w) {
    this.level = w;
    for (const b of this.bases) { b.alive = true; b.ammo = 10 + Math.round(4 * this.diff.density); }
    this.toSpawn = Math.round((8 + w * 3) * this.diff.density * this.crowd);
    this.spawnT = 1.5;
    this.waveSpeed = (24 + w * 5) * this.diff.speed;
    this.ending = 0;
    this.say('WAVE ' + w + '  ·  DEFEND THE TOWNS', 2);
  }
  targets() {
    return [...this.cities.filter((c) => c.alive).map((c) => c.x), ...this.bases.filter((b) => b.alive).map((b) => b.x)];
  }
  launch(x0, y0) {
    const t = this.targets();
    if (!t.length) return;
    const tx = this.r.pick(t) + this.r.range(-6, 6);
    const ang = Math.atan2(GROUND - y0, tx - x0);
    this.missiles.push({ x0, y0, x: x0, y: y0, vx: Math.cos(ang), vy: Math.sin(ang), split: this.level > 2 && this.r() < 0.18 });
  }
  update(dt) {
    if (this.over) return;
    this.lives = this.cities.filter((c) => c.alive).length;
    for (const p of this.players) {
      if (p.out) continue;
      p.x = clamp(p.x + p.input.x * 320 * dt, 6, 634);
      p.y = clamp(p.y + p.input.y * 320 * dt, 30, GROUND - 20);
      p.cool -= dt;
      if (p.input.ap && p.cool <= 0) this.fire(p);
    }
    // spawn
    if (this.toSpawn > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const k = Math.min(this.toSpawn, 1 + Math.floor(this.r() * (1 + this.level / 3)));
        for (let i = 0; i < k; i++) this.launch(this.r.range(10, 630), 24);
        this.toSpawn -= k;
        this.spawnT = this.r.range(0.8, 2.2) / Math.sqrt(this.crowd);
      }
    }
    for (const m of this.missiles) {
      m.x += m.vx * this.waveSpeed * dt;
      m.y += m.vy * this.waveSpeed * dt;
      if (m.split && m.y > 120) {
        m.split = false;
        for (let i = 0; i < 2; i++) this.launch(m.x, m.y);
      }
      if (m.y >= GROUND - 4) {
        m.dead = true;
        this.blasts.push({ x: m.x, y: GROUND - 4, r: 0, t: 0, enemy: true });
        for (const c of this.cities) if (c.alive && Math.abs(c.x - m.x) < 14) { c.alive = false; this.burst(c.x, GROUND - 6, this.pal.orange, 20); }
        for (const b of this.bases) if (b.alive && Math.abs(b.x - m.x) < 14) { b.alive = false; b.ammo = 0; }
        this.sfx('boom');
        this.shake = 0.3;
      }
    }
    for (const it of this.interceptors) {
      const d = dist(it.x, it.y, it.tx, it.ty);
      const sp = 420 * dt;
      if (d <= sp) { it.dead = true; this.blasts.push({ x: it.tx, y: it.ty, r: 0, t: 0, color: it.color }); this.sfx('smallboom'); }
      else { it.x += ((it.tx - it.x) / d) * sp; it.y += ((it.ty - it.y) / d) * sp; }
    }
    for (const b of this.blasts) {
      b.t += dt;
      b.r = b.t < 0.5 ? b.t * 60 : Math.max(0, 30 - (b.t - 0.5) * 50);
      if (b.t > 1.1) b.dead = true;
      if (!b.enemy) for (const m of this.missiles) {
        if (!m.dead && dist(m.x, m.y, b.x, b.y) < b.r) {
          m.dead = true;
          this.add(25);
          this.blasts.push({ x: m.x, y: m.y, r: 0, t: 0.2, color: this.pal.yellow });
        }
      }
    }
    this.missiles = this.missiles.filter((m) => !m.dead);
    this.interceptors = this.interceptors.filter((m) => !m.dead);
    this.blasts = this.blasts.filter((m) => !m.dead);
    if (this.score >= this.bonusAt) {
      this.bonusAt += 10000;
      const c = this.cities.find((c) => !c.alive);
      if (c) { c.alive = true; this.say('BONUS TOWN!'); this.sfx('power'); }
    }
    if (!this.cities.some((c) => c.alive)) { this.lives = 0; this.end(false); return; }
    if (this.toSpawn <= 0 && !this.missiles.length && !this.blasts.length) {
      this.ending += dt;
      if (this.ending > 1) {
        const towns = this.cities.filter((c) => c.alive).length;
        const ammo = this.bases.reduce((s, b) => s + b.ammo, 0);
        this.add(towns * 100 + ammo * 5);
        this.sfx('win');
        this.newWave(this.level + 1);
      }
    }
  }
  fire(p) {
    // Prefer your own base; borrow the nearest base with ammo if yours is empty.
    const own = this.bases[Math.min(p.i, this.bases.length - 1)];
    let base = own.alive && own.ammo > 0 ? own : null;
    if (!base) {
      const ok = this.bases.filter((b) => b.alive && b.ammo > 0).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
      base = ok[0];
    }
    if (!base) { this.sfx('back'); return; }
    base.ammo--;
    p.cool = 0.12;
    this.interceptors.push({ x: base.x, y: GROUND - 14, sx: base.x, sy: GROUND - 14, tx: p.x, ty: p.y, color: p.color });
    this.sfx('laser');
  }
  draw(g) {
    const P = this.pal;
    g.rect(0, GROUND, 640, 26, P.bg2);
    g.rect(0, GROUND, 640, 2, P.yellow);
    for (const c of this.cities) {
      if (c.alive) {
        g.rect(c.x - 9, GROUND - 8, 18, 8, P.cyan);
        g.rect(c.x - 6, GROUND - 13, 4, 5, P.cyan);
        g.rect(c.x + 1, GROUND - 16, 4, 8, P.cyan);
      } else g.rect(c.x - 9, GROUND - 3, 18, 3, P.dim);
    }
    this.bases.forEach((b, i) => {
      const col = i < this.n ? this.players[i].color : P.fg;
      if (b.alive) {
        g.poly([b.x - 16, GROUND, b.x - 8, GROUND - 14, b.x + 8, GROUND - 14, b.x + 16, GROUND], col);
        for (let k = 0; k < b.ammo; k++) g.rect(b.x - 14 + (k % 8) * 3.6, GROUND + 6 + Math.floor(k / 8) * 4, 2, 3, P.fg);
      } else g.rect(b.x - 16, GROUND - 3, 32, 3, P.dim);
    });
    for (const m of this.missiles) {
      g.line(m.x0, m.y0, m.x, m.y, P.red, 1);
      g.glow(P.red, 6);
      g.rect(m.x - 1.5, m.y - 1.5, 3, 3, P.fg);
      g.noGlow();
    }
    for (const it of this.interceptors) {
      g.line(it.sx, it.sy, it.x, it.y, it.color, 1);
      g.rect(it.tx - 2, it.ty - 2, 4, 4, it.color);
    }
    for (const b of this.blasts) {
      g.glow(b.color || P.orange, 12);
      g.circle(b.x, b.y, b.r, Math.floor(b.t * 20) % 2 ? (b.color || P.orange) : P.fg);
    }
    g.noGlow();
    for (const p of this.players) {
      if (p.out) continue;
      g.line(p.x - 8, p.y, p.x - 3, p.y, p.color, 2);
      g.line(p.x + 3, p.y, p.x + 8, p.y, p.color, 2);
      g.line(p.x, p.y - 8, p.x, p.y - 3, p.color, 2);
      g.line(p.x, p.y + 3, p.x, p.y + 8, p.color, 2);
    }
  }
}

export default {
  id: 'skyguard',
  title: 'Skyguard',
  genre: 'Missile defence',
  blurb: 'Warheads rain toward six towns. Aim your crosshair and burst interceptors in their path. Bases share ammo: if yours runs dry, the nearest friend fires for you.',
  controls: 'Stick/arrows: move crosshair.  A: fire an interceptor to the crosshair.',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['r......r', '.r....r.', '..r..r..', '...yy...', '..yyyy..', '...yy...', '........', 'c.cc.c.c'],
  // Bot: pick the warhead closest to the ground that nobody is already covering, put the crosshair
  // where it will be when the interceptor's blast opens, and fire.
  bot(g, p, m) {
    const sp = g.waveSpeed, base = g.bases.filter((b) => b.alive && b.ammo > 0).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (!base) return {};
    const lead = (ms) => {
      let t = 0.5;
      for (let k = 0; k < 3; k++) { const x = ms.x + ms.vx * sp * t, y = ms.y + ms.vy * sp * t; t = Math.hypot(x - base.x, y - 320) / 420 + 0.3; }
      return { x: ms.x + ms.vx * sp * t, y: Math.min(300, ms.y + ms.vy * sp * t) };
    };
    const covered = (pt) => g.interceptors.some((it) => Math.hypot(it.tx - pt.x, it.ty - pt.y) < 30) || g.blasts.some((b) => !b.enemy && Math.hypot(b.x - pt.x, b.y - pt.y) < 26)
      || g.players.some((q) => q !== p && !q.out && Math.hypot(q.x - pt.x, q.y - pt.y) < Math.hypot(p.x - pt.x, p.y - pt.y) - 30);
    // stay on one target until it's gone or covered
    let ms = m.tgt && g.missiles.includes(m.tgt) && !covered(lead(m.tgt)) ? { ms: m.tgt, pt: lead(m.tgt) } : null;
    if (!ms) {
      ms = g.missiles.map((x) => ({ ms: x, pt: lead(x) })).filter((o) => !covered(o.pt)).sort((a, b) => b.ms.y - a.ms.y)[0];
      if (!ms) { const n = g.players.length; return Bot.to(p, ((p.i + 0.5) * 640) / n, 170, 12); } // nothing to do: wait over its own part of the sky
      m.tgt = ms.ms; m.off = { x: Bot.miss(m, 30), y: Bot.miss(m, 30) };
    }
    const tx = ms.pt.x + m.off.x, ty = ms.pt.y + m.off.y, d = Math.hypot(tx - p.x, ty - p.y);
    return { x: Math.abs(tx - p.x) < 3 ? 0 : Math.sign(tx - p.x) * Math.min(1, Math.abs(tx - p.x) / 20), y: Math.abs(ty - p.y) < 3 ? 0 : Math.sign(ty - p.y) * Math.min(1, Math.abs(ty - p.y) / 20), a: d < 12, tap: true, holdDir: true };
  },
  Game: Skyguard,
};
