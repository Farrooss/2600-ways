// Jungle Strike — a commando squad fights its way up through the jungle. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp, circleRect } from '../util.js';

const STAGE_LEN = 3200;
const CHUNK = 340;

class JungleStrike extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'STAGE';
    this.newStage(1);
  }
  newStage(w) {
    this.level = w;
    this.cam = 0; // world y of the top of the screen; decreases as we go up
    this.trees = []; this.rocks = []; this.turrets = []; this.cages = [];
    this.enemies = []; this.shots = []; this.eshots = []; this.nades = []; this.pows = [];
    this.genTo = 360;
    this.gen(-STAGE_LEN);
    this.spawnT = 2;
    this.boss = { x: 320, wy: -STAGE_LEN - 140, hp: 30 + 12 * w, max: 30 + 12 * w, cool: 2, alive: true };
    for (const p of this.players) { p.nades = 3; if (!p.out) { p.dead = false; this.spawn(p, true); p.inv = 1.5; } }
    this.say('STAGE ' + w + ' — REACH THE FORT', 1.8);
  }
  gen(toWy) {
    for (let base = 0; base > toWy; base -= CHUNK) {
      const top = base - CHUNK;
      const n = 3 + this.r.int(0, 4);
      for (let i = 0; i < n; i++) {
        const x = this.r() < 0.5 ? this.r.range(20, 200) : this.r.range(440, 620);
        this.trees.push({ x, wy: this.r.range(top, base), r: 12 + this.r() * 8 });
      }
      if (base < -200) {
        if (this.r() < 0.7) this.rocks.push({ x: this.r.range(120, 460), wy: this.r.range(top, base), w: this.r.pick([60, 80, 100]), h: 14 });
        if (this.r() < 0.35 + this.level * 0.05) this.turrets.push({ x: this.r.range(80, 560), wy: this.r.range(top, base), hp: 4, cool: 1 + this.r() * 2 });
        if (this.r() < 0.4) this.cages.push({ x: this.r.range(60, 580), wy: this.r.range(top, base), hp: 2 });
      }
    }
  }
  sy(wy) { return wy - this.cam + 22; }
  spawn(p, fresh = false) {
    const lead = !fresh && this.players.find((q) => q !== p && !q.dead);
    p.x = lead ? lead.x : this.spread(p.i, 260, 380);
    p.wy = this.cam + 300;
    p.ax = 0; p.ay = -1; p.cool = 0;
    this.unblock(p);
  }
  blocked(x, wy, r = 8) {
    if (this.trees.some((t) => Math.hypot(t.x - x, t.wy - wy) < t.r + r - 4)) return true;
    if (this.rocks.some((k) => circleRect({ x, y: wy, r }, { x: k.x, y: k.wy, w: k.w, h: k.h }))) return true;
    return false;
  }
  unblock(p) { for (let k = 0; k < 30 && this.blocked(p.x, p.wy); k++) p.x = clamp(p.x + 20, 20, 620); }
  update(dt) {
    if (this.over) return;
    const alive = this.alive();
    // scroll up when someone pushes ahead
    const bossStop = this.boss.wy - 40;
    if (alive.length) {
      const topY = Math.min(...alive.map((p) => this.sy(p.wy)));
      if (topY < 150 && this.cam > bossStop) this.cam -= (150 - topY) * Math.min(1, dt * 6);
    }
    this.cam = Math.max(this.cam, bossStop);
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input;
      const m = Math.hypot(i.x, i.y);
      if (m > 0.2) { p.ax = i.x / m; p.ay = i.y / m; }
      const sp = 120 * dt;
      const nx = clamp(p.x + i.x * sp, 10, 630);
      let nwy = p.wy + i.y * sp;
      nwy = clamp(nwy, this.cam + 10, this.cam + 330);
      if (!this.blocked(nx, p.wy)) p.x = nx;
      if (!this.blocked(p.x, nwy)) p.wy = nwy;
      if (p.wy > this.cam + 332) p.wy = this.cam + 332;
      p.cool -= dt;
      if (i.a && p.cool <= 0) {
        this.shots.push({ x: p.x + p.ax * 8, wy: p.wy + p.ay * 8, vx: p.ax * 380, vy: p.ay * 380, life: 0.7, owner: p });
        p.cool = 0.13;
        this.sfx('shoot', 1.3);
      }
      if (i.bp && p.nades > 0) {
        p.nades--;
        this.nades.push({ x0: p.x, wy0: p.wy, x1: clamp(p.x + p.ax * 110, 10, 630), wy1: p.wy + p.ay * 110, t: 0 });
        this.sfx('jump');
      }
    }
    // enemy soldiers
    this.spawnT -= dt;
    const maxE = Math.round((4 + this.level * 2) * this.diff.density * this.crowd);
    if (this.spawnT <= 0 && this.enemies.length < maxE && this.cam > bossStop + 50) {
      this.spawnT = this.r.range(0.6, 1.6) / (this.diff.density * Math.sqrt(this.crowd));
      const side = this.r();
      const e = side < 0.6 ? { x: this.r.range(40, 600), wy: this.cam - 10 } : { x: side < 0.8 ? -8 : 648, wy: this.cam + this.r.range(30, 200) };
      e.cool = 1 + this.r() * 2; e.vx = 0; e.vy = 0; e.think = 0;
      this.enemies.push(e);
    }
    for (const e of this.enemies) {
      e.think -= dt;
      let tgt = null, bd = 1e9;
      for (const p of alive) { const d = Math.hypot(p.x - e.x, p.wy - e.wy); if (d < bd) { bd = d; tgt = p; } }
      if (e.think <= 0) {
        e.think = 0.5 + this.r();
        if (tgt) {
          const a = Math.atan2(tgt.wy - e.wy, tgt.x - e.x) + this.r.range(-0.8, 0.8);
          const sp = (bd > 120 ? 55 : this.r() < 0.5 ? 0 : 30) * this.diff.speed;
          e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp;
        }
      }
      const nx = e.x + e.vx * dt, nwy = e.wy + e.vy * dt;
      if (!this.blocked(nx, nwy)) { e.x = nx; e.wy = nwy; } else e.think = 0;
      e.cool -= dt;
      if (e.cool <= 0 && tgt && bd < 300) {
        e.cool = (2.4 - Math.min(1.2, this.level * 0.15)) / this.diff.density + this.r();
        const a = Math.atan2(tgt.wy - e.wy, tgt.x - e.x) + this.r.range(-0.3, 0.3) * (1.2 - this.diff.aim);
        this.eshots.push({ x: e.x, wy: e.wy, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, life: 2 });
      }
      if (this.sy(e.wy) > 400) e.dead = true;
      for (const p of alive) if (Math.hypot(p.x - e.x, p.wy - e.wy) < 12) this.kill(p);
    }
    for (const t of this.turrets) {
      const y = this.sy(t.wy);
      if (y < 30 || y > 360 || t.hp <= 0) continue;
      t.cool -= dt;
      if (t.cool <= 0 && alive.length) {
        t.cool = 2.2 / this.diff.density;
        const tgt = this.r.pick(alive);
        const a0 = Math.atan2(tgt.wy - t.wy, tgt.x - t.x);
        for (const da of [-0.25, 0, 0.25]) this.eshots.push({ x: t.x, wy: t.wy, vx: Math.cos(a0 + da) * 150, vy: Math.sin(a0 + da) * 150, life: 2.5 });
        this.sfx('laser', 0.5);
      }
    }
    // boss fort gun
    const b = this.boss;
    if (b.alive && this.sy(b.wy) > 0) {
      b.cool -= dt;
      if (b.cool <= 0 && alive.length) {
        b.cool = 1.6 / this.diff.density;
        const k = 5 + Math.min(4, this.level);
        for (let j = 0; j < k; j++) {
          const a = Math.PI / 2 + ((j - (k - 1) / 2) / k) * 1.6 + Math.sin(this.t) * 0.3;
          this.eshots.push({ x: b.x, wy: b.wy + 20, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 3 });
        }
        this.sfx('laser', 0.4);
      }
    }
    // shots
    for (const s of this.shots) {
      s.x += s.vx * dt; s.wy += s.vy * dt; s.life -= dt;
      if (this.trees.some((t) => Math.hypot(t.x - s.x, t.wy - s.wy) < t.r - 3) || this.rocks.some((k) => s.x > k.x && s.x < k.x + k.w && s.wy > k.wy && s.wy < k.wy + k.h)) s.life = 0;
      for (const e of this.enemies) if (s.life > 0 && !e.dead && Math.hypot(e.x - s.x, e.wy - s.wy) < 10) { e.dead = true; s.life = 0; this.add(100); this.burst(e.x, this.sy(e.wy), this.pal.red, 8); this.sfx('hit'); }
      for (const t of this.turrets) if (s.life > 0 && t.hp > 0 && Math.abs(t.x - s.x) < 14 && Math.abs(t.wy - s.wy) < 14) { s.life = 0; this.hurtTurret(t, 1); }
      for (const c of this.cages) if (s.life > 0 && c.hp > 0 && Math.abs(c.x - s.x) < 12 && Math.abs(c.wy - s.wy) < 12) { s.life = 0; this.hurtCage(c, 1); }
      if (s.life > 0 && b.alive && Math.abs(b.x - s.x) < 40 && Math.abs(b.wy - s.wy) < 26) { s.life = 0; this.hurtBoss(1); }
    }
    for (const s of this.eshots) {
      s.x += s.vx * dt; s.wy += s.vy * dt; s.life -= dt;
      if (this.trees.some((t) => Math.hypot(t.x - s.x, t.wy - s.wy) < t.r - 3)) s.life = 0;
      for (const p of alive) if (s.life > 0 && Math.hypot(p.x - s.x, p.wy - s.wy) < 7) { s.life = 0; this.kill(p); }
    }
    for (const n of this.nades) {
      n.t += dt / 0.6;
      if (n.t >= 1) {
        n.done = true;
        this.sfx('boom');
        this.shake = 0.25;
        this.burst(n.x1, this.sy(n.wy1), this.pal.orange, 26, 150);
        const R = 40;
        for (const e of this.enemies) if (Math.hypot(e.x - n.x1, e.wy - n.wy1) < R) { e.dead = true; this.add(100); }
        for (const t of this.turrets) if (t.hp > 0 && Math.hypot(t.x - n.x1, t.wy - n.wy1) < R + 10) this.hurtTurret(t, 4);
        for (const c of this.cages) if (c.hp > 0 && Math.hypot(c.x - n.x1, c.wy - n.wy1) < R) this.hurtCage(c, 2);
        this.rocks = this.rocks.filter((k) => !circleRect({ x: n.x1, y: n.wy1, r: R - 10 }, { x: k.x, y: k.wy, w: k.w, h: k.h }));
        if (b.alive && Math.abs(b.x - n.x1) < 60 && Math.abs(b.wy - n.wy1) < 50) this.hurtBoss(5);
      }
    }
    for (const w of this.pows) {
      let tgt = null, bd = 1e9;
      for (const p of alive) { const d = Math.hypot(p.x - w.x, p.wy - w.wy); if (d < bd) { bd = d; tgt = p; } }
      if (tgt) {
        w.x += ((tgt.x - w.x) / bd) * 90 * dt; w.wy += ((tgt.wy - w.wy) / bd) * 90 * dt;
        if (bd < 12) { w.done = true; this.add(500); tgt.nades = Math.min(9, tgt.nades + 1); this.sfx('coin'); this.say('RESCUED!', 0.8); }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    this.eshots = this.eshots.filter((s) => s.life > 0 && this.sy(s.wy) < 380 && this.sy(s.wy) > 0);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.nades = this.nades.filter((n) => !n.done);
    this.pows = this.pows.filter((w) => !w.done);
    this.extra = 'GRENADES ' + this.players.map((p) => p.nades).join('/');
    if (!b.alive) {
      this.clearT = (this.clearT || 0) + dt;
      if (this.clearT > 1.5) { this.clearT = 0; this.add(3000 * this.level); this.newStage(this.level + 1); }
    }
  }
  hurtTurret(t, d) {
    t.hp -= d;
    if (t.hp <= 0) { this.add(400); this.burst(t.x, this.sy(t.wy), this.pal.orange, 20); this.sfx('boom'); } else this.sfx('hit', 0.6);
  }
  hurtCage(c, d) {
    c.hp -= d;
    if (c.hp <= 0) { this.pows.push({ x: c.x, wy: c.wy }); this.sfx('pick'); }
  }
  hurtBoss(d) {
    const b = this.boss;
    b.hp -= d;
    this.sfx('hit', 0.4);
    if (b.hp <= 0 && b.alive) { b.alive = false; this.burst(b.x, this.sy(b.wy), this.pal.orange, 60, 220); this.sfx('boom'); this.say('FORT DESTROYED!', 1.5); }
  }
  draw(g) {
    const P = this.pal;
    g.rect(0, 22, 640, 338, P.bg2);
    // ground speckle
    const base = Math.floor(this.cam / 30);
    for (let i = 0; i < 13; i++) {
      const k = base + i, wy = k * 30;
      for (let j = 0; j < 3; j++) g.rect(((k * 157 + j * 211) % 640 + 640) % 640, this.sy(wy), 3, 3, P.line);
    }
    for (const k of this.rocks) { const y = this.sy(k.wy); if (y > -20 && y < 380) g.rect(k.x, y, k.w, k.h, P.yellow); }
    for (const c of this.cages) {
      const y = this.sy(c.wy);
      if (y < -20 || y > 380) continue;
      if (c.hp > 0) { g.frame(c.x - 10, y - 10, 20, 20, P.fg, 2); g.rect(c.x - 1, y - 10, 2, 20, P.fg); g.rect(c.x - 3, y - 3, 6, 6, P.cyan); }
    }
    for (const t of this.turrets) {
      const y = this.sy(t.wy);
      if (y < -20 || y > 380) continue;
      if (t.hp > 0) { g.rect(t.x - 12, y - 12, 24, 24, P.dim); g.circle(t.x, y, 7, P.red); }
      else g.rect(t.x - 12, y - 4, 24, 8, P.line);
    }
    const b = this.boss, by = this.sy(b.wy);
    if (by > -80) {
      g.rect(0, by - 60, 640, 40, P.line);
      g.rect(b.x - 60, by - 30, 120, 50, b.alive ? P.dim : P.line);
      if (b.alive) {
        g.glow(P.red, 10); g.circle(b.x, by, 14, P.red); g.noGlow();
        g.rect(b.x - 50, by - 42, 100 * (b.hp / b.max), 5, P.red);
      }
    }
    for (const e of this.enemies) {
      const y = this.sy(e.wy);
      const es = e.vx || e.vy ? (Math.floor(this.t * 8 + e.x) % 2 ? 2 : -2) : 0;
      g.rect(e.x - 5, y + 6 + Math.max(0, es), 4, 3, P.red); g.rect(e.x + 1, y + 6 + Math.max(0, -es), 4, 3, P.red);
      g.rect(e.x - 5, y - 7, 10, 14, P.red);
      g.rect(e.x - 4, y - 10, 8, 4, P.orange);
    }
    for (const w of this.pows) g.rect(w.x - 4, this.sy(w.wy) - 6, 8, 12, P.cyan);
    for (const n of this.nades) {
      const x = n.x0 + (n.x1 - n.x0) * n.t, wy = n.wy0 + (n.wy1 - n.wy0) * n.t;
      g.circle(x, this.sy(wy) - Math.sin(n.t * Math.PI) * 30, 3.5, P.green);
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const y = this.sy(p.wy);
      g.glow(p.color, 8);
      const ps = Math.hypot(p.input?.x || 0, p.input?.y || 0) > 0.2 ? (Math.floor(this.t * 10) % 2 ? 2 : -2) : 0;
      g.rect(p.x - 6, y + 5 + Math.max(0, ps), 4, 3, p.color); g.rect(p.x + 2, y + 5 + Math.max(0, -ps), 4, 3, p.color);
      g.circle(p.x, y, 7, p.color);
      g.line(p.x, y, p.x + p.ax * 12, y + p.ay * 12, P.fg, 3);
      g.rect(p.x - 7, y - 3, 14, 2, P.red);
    }
    g.noGlow();
    for (const s of this.shots) g.rect(s.x - 1.5, this.sy(s.wy) - 1.5, 3, 3, s.owner.color);
    for (const s of this.eshots) g.circle(s.x, this.sy(s.wy), 2.5, P.orange);
    for (const t of this.trees) {
      const y = this.sy(t.wy);
      if (y < -30 || y > 390) continue;
      g.circle(t.x, y, t.r, P.green);
      g.circle(t.x - t.r * 0.3, y - t.r * 0.3, t.r * 0.5, P.line);
    }
    // progress bar
    const prog = clamp(-this.cam / STAGE_LEN, 0, 1);
    g.rect(630, 40, 4, 300, P.line);
    g.rect(628, 40 + 300 * (1 - prog) - 3, 8, 6, P.yellow);
  }
}

export default {
  id: 'jungle-strike',
  title: 'Jungle Strike',
  genre: 'Run-and-gun commando',
  blurb: 'Your squad pushes north through enemy jungle. Shoot open cages to free prisoners (each gives you a grenade), take out the bunkers, and destroy the fort gun at the end of every stage.',
  controls: 'Move in 8 directions (you aim where you move).  A: fire.  B: throw a grenade, which blows up rocks and bunkers.',
  icon: ['..r..r..', '........', '...gg...', '.gggggg.', '...XX...', '..XXXX..', '...XX...', '..X..X..'],
  // Bot: sidesteps bullets coming its way, shoots the nearest soldier, cage or bunker (aiming by
  // creeping toward it, since you aim where you move), lobs grenades at bunkers, rocks and the fort,
  // and otherwise pushes north around trees.
  bot(g, p, m) {
    const s = m.skill;
    // 1. bullets that will pass close in the next half second
    let dodge = null;
    for (const e of g.eshots) {
      const rx = p.x - e.x, ry = p.wy - e.wy, v2 = e.vx * e.vx + e.vy * e.vy;
      const t = (rx * e.vx + ry * e.vy) / v2;
      if (t < 0 || t > 0.25 + 0.4 * s) continue;
      const cx = e.x + e.vx * t - p.x, cy = e.wy + e.vy * t - p.wy;
      if (Math.hypot(cx, cy) < 14) { const l = Math.sqrt(v2); let nx = -e.vy / l, ny = e.vx / l; if (nx * cx + ny * cy > 0) { nx = -nx; ny = -ny; } dodge = { x: nx, y: ny }; break; }
    }
    if (dodge && m.rnd() < 0.4 + 0.6 * s) return dodge;
    const d = (o) => Math.hypot(o.x - p.x, o.wy - p.wy);
    const face = (o, a) => { const k = d(o) || 1; return { x: ((o.x - p.x) / k) * 0.25, y: ((o.wy - p.wy) / k) * 0.25, a: a && Math.abs((o.x - p.x) / k - p.ax) + Math.abs((o.wy - p.wy) / k - p.ay) < 0.3 }; };
    const e = g.enemies.filter((o) => !o.dead && d(o) < 230).sort((a, b) => d(a) - d(b))[0];
    if (e) return d(e) < 45 ? { x: -Math.sign(e.x - p.x), y: -Math.sign(e.wy - p.wy) * 0.5 } : face(e, true);
    const t = g.turrets.filter((o) => o.hp > 0 && d(o) < 220 && g.sy(o.wy) > 30).sort((a, b) => d(a) - d(b))[0];
    if (t) {
      const o = face(t, true);
      if (p.nades > 0 && d(t) > 80 && d(t) < 130 && o.a) { o.b = true; o.tap = true; o.holdDir = true; }
      return o;
    }
    const c = g.cages.filter((o) => o.hp > 0 && d(o) < 200).sort((a, b) => d(a) - d(b))[0];
    if (c) return face(c, true);
    const b = g.boss;
    if (b.alive && g.sy(b.wy) > 10) {
      const o = Math.abs(p.wy - b.wy) > 150 ? { x: Math.sign(b.x + (p.i - 1.5) * 40 - p.x) * 0.5, y: -1 } : face(b, true);
      if (p.nades > 0 && d(b) < 120 && o.a) { o.b = true; o.tap = true; o.holdDir = true; }
      return o;
    }
    // 2. push north, around whatever is in the way; keep near the team
    const lag = g.sy(p.wy) < 170 ? 0 : -1;
    if (!g.blocked(p.x, p.wy - 14)) return { x: Math.sin(g.t * 0.7 + p.i) * 0.3, y: lag };
    if (!m.side || m.rnd() < 0.02) m.side = g.blocked(p.x - 20, p.wy - 14) ? 1 : g.blocked(p.x + 20, p.wy - 14) ? -1 : (m.rnd() < 0.5 ? -1 : 1);
    const rock = g.rocks.some((k) => Math.abs(k.x + k.w / 2 - p.x) < k.w / 2 + 12 && k.wy + k.h > p.wy - 40 && k.wy < p.wy);
    if (rock && p.nades > 1 && p.ay < -0.8) return { x: 0, y: -0.3, b: true, tap: true, holdDir: true };
    return { x: m.side, y: -0.2 };
  },
  Game: JungleStrike,
};
