// Skyguard — shoot down incoming warheads before they reach your towns. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp, dist } from '../util.js';
import { mix } from '../gfx.js';

const GROUND = 334;

class Skyguard extends Game {
  constructor(s) {
    super(s);
    this.livesLabel = 'TOWNS';
    this.levelLabel = 'WAVE';
    const nb = Math.max(3, this.n + 1); // a solo player gets a middle base too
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
    this.bonusAt = 5000;
    // scenery (fixed): stars and a far ridge
    this.stars = [];
    for (let i = 0; i < 40; i++) this.stars.push({ x: this.r() * 640, y: 26 + this.r() * 220, k: this.r() * 6 });
    this.ridge = [0, GROUND];
    for (let x = 0; x <= 640; x += 32) this.ridge.push(x, GROUND - 18 - this.r() * 26);
    this.ridge.push(640, GROUND);
    this.newWave(1);
  }
  spawn(p) { p.x = this.spread(p.i, 160, 480); p.y = 170; }
  newWave(w) {
    this.level = w;
    for (const b of this.bases) { b.alive = true; b.ammo = 10 + Math.round(4 * this.diff.density); }
    this.toSpawn = Math.round((6 + w * 2) * this.diff.density * this.crowd);
    this.spawnT = 1.5;
    this.waveSpeed = (18 + w * 4) * this.diff.speed; // the first waves come in slower, to learn the aim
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
    this.missiles.push({ x0, y0, x: x0, y: y0, vx: Math.cos(ang), vy: Math.sin(ang), split: this.level > 3 && this.r() < Math.min(0.22, 0.04 * this.level) }); // splitting warheads from wave 4, more each wave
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
      b.r = b.t < 0.5 ? b.t * 68 : Math.max(0, 34 - (b.t - 0.5) * 56);
      if (b.t > 1.1) b.dead = true;
      if (!b.enemy) for (const m of this.missiles) {
        if (!m.dead && dist(m.x, m.y, b.x, b.y) < b.r) {
          m.dead = true;
          this.add(25);
          this.blasts.push({ x: m.x, y: m.y, r: 0, t: 0.2, kill: true });
        }
      }
    }
    this.missiles = this.missiles.filter((m) => !m.dead);
    this.interceptors = this.interceptors.filter((m) => !m.dead);
    this.blasts = this.blasts.filter((m) => !m.dead);
    if (this.score >= this.bonusAt) {
      this.bonusAt += 5000;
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
        // every second wave held rebuilds one lost town
        const lost = this.cities.find((c) => !c.alive);
        if (lost && this.level % 2 === 1) { lost.alive = true; this.say('WAVE ' + this.level + '  ·  A TOWN IS REBUILT', 2); this.sfx('power'); }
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
    const P = this.pal, t = this.t, light = P.mode === 'light';
    // Enemy warheads use a pink/purple mix: it differs from every player colour in every theme.
    const foe = mix(P.pink, P.purple, 0.5);
    // sky: faint stars, a glow over the horizon and a far ridge
    if (!light) {
      for (const st of this.stars) {
        g.alpha(0.25 + 0.25 * Math.sin(t * 1.5 + st.k));
        g.rect(st.x, st.y, 1.5, 1.5, P.fg);
      }
    }
    g.alpha(0.25);
    for (let k = 0; k < 4; k++) g.rect(0, GROUND - 90 + k * 22, 640, 90 - k * 22, P.bg2);
    g.alpha(1);
    g.poly(this.ridge, mix(P.bg2, P.line, 0.5));
    g.rect(0, GROUND, 640, 26, P.bg2);
    g.rect(0, GROUND, 640, 2, P.line);
    for (let x = 6; x < 640; x += 22) g.rect(x, GROUND + 4 + (x % 3) * 5, 6, 1, P.line);
    // towns are neutral grey with lit windows, so they never look like a player's (or an enemy's) colour
    const town = light ? mix(P.dim, P.fg, 0.3) : mix(P.bg2, P.fg, 0.38), dark = mix(town, P.bg, 0.35), lit = light ? P.bg : P.fg;
    for (const c of this.cities) {
      const x = c.x;
      if (c.alive) {
        g.rect(x - 9, GROUND - 10, 6, 10, dark);
        g.rect(x - 4, GROUND - 17, 6, 17, town);
        g.rect(x + 3, GROUND - 12, 6, 12, town);
        g.rect(x - 2, GROUND - 20, 2, 3, town);
        for (let k = 0; k < 3; k++) {
          if ((Math.floor(t * 0.7 + x + k) % 4) !== 0) g.rect(x - 3, GROUND - 15 + k * 4, 1.5, 2, lit);
          if ((Math.floor(t * 0.5 + x * 3 + k) % 5) !== 0) g.rect(x - 0.5, GROUND - 15 + k * 4, 1.5, 2, lit);
        }
        g.rect(x + 5, GROUND - 9, 2, 2, lit); g.rect(x + 5, GROUND - 5, 2, 2, lit);
      } else {
        g.poly([x - 10, GROUND, x - 7, GROUND - 4, x - 3, GROUND - 2, x + 1, GROUND - 6, x + 5, GROUND - 3, x + 10, GROUND], P.dim);
        if (Math.floor(t * 4 + x) % 3 === 0) { g.alpha(0.4); g.rect(x - 1, GROUND - 12 - ((t * 10 + x) % 8), 2, 2, P.dim); g.alpha(1); } // smoke
      }
    }
    this.bases.forEach((b, i) => {
      const p = i < this.n ? this.players[i] : null;
      const col = p ? p.color : P.fg;
      if (b.alive) {
        // the barrel follows its player's crosshair
        const ax = p && !p.out ? p.x : b.x, ay = p && !p.out ? p.y : GROUND - 60;
        const a = Math.atan2(ay - (GROUND - 12), ax - b.x);
        g.line(b.x, GROUND - 12, b.x + Math.cos(a) * 12, GROUND - 12 + Math.sin(a) * 12, mix(col, P.fg, 0.4), 3);
        g.circle(b.x, GROUND - 11, 6, col);
        g.poly([b.x - 16, GROUND, b.x - 8, GROUND - 10, b.x + 8, GROUND - 10, b.x + 16, GROUND], col);
        g.rect(b.x - 8, GROUND - 10, 16, 1, mix(col, P.fg, 0.4));
        for (let k = 0; k < b.ammo; k++) g.rect(b.x - 14 + (k % 8) * 3.6, GROUND + 6 + Math.floor(k / 8) * 4, 2, 3, P.fg);
      } else {
        g.poly([b.x - 16, GROUND, b.x - 10, GROUND - 4, b.x - 2, GROUND - 2, b.x + 6, GROUND - 5, b.x + 16, GROUND], P.dim);
      }
    });
    for (const m of this.missiles) {
      g.alpha(0.35); g.line(m.x0, m.y0, m.x, m.y, foe, 3); g.alpha(1);
      g.line(m.x0, m.y0, m.x, m.y, foe, 1);
      g.glow(foe, 8);
      g.poly([m.x + m.vx * 4, m.y + m.vy * 4, m.x - m.vy * 2.5, m.y + m.vx * 2.5, m.x - m.vx * 2, m.y - m.vy * 2, m.x + m.vy * 2.5, m.y - m.vx * 2.5], P.fg);
      g.noGlow();
    }
    for (const it of this.interceptors) {
      g.line(it.sx, it.sy, it.x, it.y, it.color, 1);
      g.rect(it.x - 1.5, it.y - 1.5, 3, 3, P.fg);
      g.line(it.tx - 3, it.ty - 3, it.tx + 3, it.ty + 3, it.color, 1.5);
      g.line(it.tx - 3, it.ty + 3, it.tx + 3, it.ty - 3, it.color, 1.5);
    }
    for (const b of this.blasts) {
      if (b.r <= 0) continue;
      const c = b.enemy || b.kill ? foe : b.color; // a warhead blowing up keeps the warhead colour
      g.alpha(0.4); g.circle(b.x, b.y, b.r, c); g.alpha(1);
      g.glow(c, 12);
      g.ring(b.x, b.y, b.r, c, 2);
      g.noGlow();
      g.alpha(Math.floor(b.t * 20) % 2 ? 0.9 : 0.5);
      g.circle(b.x, b.y, b.r * 0.45, mix(c, light ? P.bg : P.fg, 0.6));
      g.alpha(1);
    }
    for (const p of this.players) {
      if (p.out) continue;
      const x = p.x, y = p.y;
      for (let k = 0; k < 2; k++) {
        const c = k ? p.color : P.bg, w = k ? 2 : 4; // a dark edge keeps it readable over blasts
        g.line(x - 9, y, x - 3, y, c, w); g.line(x + 3, y, x + 9, y, c, w);
        g.line(x, y - 9, x, y - 3, c, w); g.line(x, y + 3, x, y + 9, c, w);
      }
      g.alpha(0.45); g.ring(x, y, 6, p.color, 1); g.alpha(1);
      g.rect(x - 1, y - 1, 2, 2, p.color);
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
  // Bot: pick a low warhead near its crosshair that nobody is already covering, put the crosshair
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
      ms = g.missiles.map((x) => ({ ms: x, pt: lead(x) })).filter((o) => !covered(o.pt)).sort((a, b) => (b.ms.y - 0.6 * Math.hypot(b.pt.x - p.x, b.pt.y - p.y)) - (a.ms.y - 0.6 * Math.hypot(a.pt.x - p.x, a.pt.y - p.y)))[0]; // low ones first, but not across the whole sky
      if (!ms) { const n = g.players.length; return Bot.to(p, ((p.i + 0.5) * 640) / n, 170, 12); } // nothing to do: wait over its own part of the sky
      m.tgt = ms.ms; m.off = { x: Bot.miss(m, 30), y: Bot.miss(m, 30) };
    }
    const tx = ms.pt.x + m.off.x, ty = ms.pt.y + m.off.y, d = Math.hypot(tx - p.x, ty - p.y);
    return { x: Math.abs(tx - p.x) < 3 ? 0 : Math.sign(tx - p.x) * Math.min(1, Math.abs(tx - p.x) / 20), y: Math.abs(ty - p.y) < 3 ? 0 : Math.sign(ty - p.y) * Math.min(1, Math.abs(ty - p.y) / 20), a: d < 16, tap: true, holdDir: true };
  },
  Game: Skyguard,
};
