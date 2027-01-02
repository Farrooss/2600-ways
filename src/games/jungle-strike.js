// Jungle Strike — a commando squad fights its way up through the jungle. GPL-3.0-or-later.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { clamp, circleRect } from '../util.js';

const STAGE_LEN = 3200;
const CHUNK = 340;
// The screen scrolls up on its own: SCROLL_FAST px/s with no enemies about, down to SCROLL_SLOW when
// the screen is busy (THREAT_FULL "threat" points: a soldier 1, a heavy 2.5, a live bunker 1.5).
const SCROLL_FAST = 46, SCROLL_SLOW = 8, THREAT_FULL = 8;
// Power-ups. Gun levels: 0 single, 1 double, 2 three-way spread, 3 spread + faster fire.
const GUN_MAX = 3, ARMOR_MAX = 3;
const FIRE_COOL = [0.13, 0.13, 0.13, 0.085];
// aim assist: near misses (px past the target's edge) lean in: fully within ASSIST_RANGE px, a quarter of the way beyond
const ASSIST_MISS = 5, ASSIST_RANGE = 150, ASSIST_FAR = 0.25;
// Drop chance per kill, and the odds of an extra life among dropped / drifting power-ups.
const DROP = { soldier: 0.03, heavy: 0.35, turret: 0.25 };
const LIFE_DROP = 0.06, LIFE_DRIFT = 0.12;
const DRIFT_EVERY = [25, 40]; // seconds between power-ups that drift across the screen by themselves
const ESHOT_CAP = 110; // most enemy bullets at once
const POW_WAVE = 0.7, POW_RUN = 120; // a freed prisoner waves this long, then runs south this fast (px/s)
const CACHE_ITEM = 0.35; // chance that a supply cache also holds a power-up crate

class JungleStrike extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'STAGE';
    for (const p of this.players) { p.gun = 0; p.armor = 0; }
    this.newStage(1);
  }
  newStage(w) {
    this.level = w;
    this.cam = 0; // world y of the top of the screen; decreases as we go up
    this.trees = []; this.rocks = []; this.turrets = []; this.cages = [];
    this.enemies = []; this.shots = []; this.eshots = []; this.nades = []; this.pows = [];
    this.fx = []; // visual only: grenade blast rings
    this.items = []; // power-ups: { kind: 'gun'|'armor'|'life', x, wy, t, drift?, vx? }
    this.scroll = 0; // current auto-scroll speed, px/s
    this.volley = 0;
    this.driftT = this.r.range(DRIFT_EVERY[0] * 0.6, DRIFT_EVERY[1] * 0.6);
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
        if (this.r() < 0.4) this.cages.push({ x: this.r.range(60, 580), wy: this.r.range(top, base), hp: 2, hitT: 0, kind: this.r() < 0.5 ? 'cache' : 'prisoner' });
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
  // How busy the screen is: soldiers, heavies and live bunkers in view. The auto-scroll slows down
  // as it rises, so the squad can't outrun a fight.
  threat() {
    let n = 0;
    for (const e of this.enemies) { const y = this.sy(e.wy); if (y > 10 && y < 370) n += e.heavy ? 2.5 : 1; }
    for (const t of this.turrets) { const y = this.sy(t.wy); if (t.hp > 0 && y > 22 && y < 360) n += 1.5; }
    return n;
  }
  // Armor soaks up a hit; a lost life costs one gun level.
  kill(p, o = {}) {
    if (p.dead || this.over || (p.inv > 0 && !o.force)) return false;
    if (p.armor > 0 && !o.force) {
      p.armor--; p.inv = 1.2;
      this.sfx('hit', 0.5);
      this.burst(p.x, this.sy(p.wy), this.pal.fg, 10);
      return false;
    }
    p.y = this.sy(p.wy);
    const died = super.kill(p, o);
    if (died) p.gun = Math.max(0, p.gun - 1);
    return died;
  }
  // Aim assist (owner's wish, 2026-12-09): a shot that is about to miss a soldier or bunker by a hair
  // (within ASSIST_MISS px of its edge) leans toward it. Close up (target within ASSIST_RANGE px of
  // where the shot was fired) it is pulled onto the target and hits; further away it bends only
  // ASSIST_FAR of the way, once, so only the narrowest long misses turn into hits. Shots already on
  // target are left alone.
  assist(s) {
    const sp = Math.hypot(s.vx, s.vy), ux = s.vx / sp, uy = s.vy / sp;
    let best = null, bm = 1e9;
    const consider = (x, wy, r) => {
      const dx = x - s.x, dy = wy - s.wy, along = dx * ux + dy * uy;
      if (along <= 0) return false;
      const miss = Math.abs(dx * uy - dy * ux) - r;
      if (miss < 0) return true; // already going to hit something
      if (miss < ASSIST_MISS && miss < bm) { bm = miss; best = { dx, dy, far: s.d + along > ASSIST_RANGE }; }
      return false;
    };
    for (const e of this.enemies) if (!e.dead && consider(e.x, e.wy, e.heavy ? 13 : 10)) return;
    for (const t of this.turrets) if (t.hp > 0 && consider(t.x, t.wy, 14)) return;
    if (!best || (best.far && s.bent)) return;
    const a0 = Math.atan2(s.vy, s.vx);
    let da = Math.atan2(best.dy, best.dx) - a0;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const a = a0 + da * (best.far ? ASSIST_FAR : 1);
    if (best.far) s.bent = true;
    s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
  }
  fire(p) {
    const sp = 380, ang = Math.atan2(p.ay, p.ax), px = -p.ay, py = p.ax;
    const one = (a, off = 0) => this.shots.push({ x: p.x + p.ax * 8 + px * off, wy: p.wy + p.ay * 8 + py * off, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, d: 0, owner: p });
    if (p.gun === 0) one(ang);
    else if (p.gun === 1) { one(ang, -3.5); one(ang, 3.5); }
    else { one(ang - 0.2); one(ang); one(ang + 0.2); }
    p.cool = FIRE_COOL[p.gun];
    this.sfx('shoot', 1.3);
  }
  shoot(x, wy, a, v, life = 2.5) {
    if (this.eshots.length < ESHOT_CAP) this.eshots.push({ x, wy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life });
  }
  ring(x, wy, k, v, a0 = 0) { for (let j = 0; j < k; j++) this.shoot(x, wy, a0 + (j / k) * Math.PI * 2, v, 3); }
  // a power-up kind: an extra life at the given odds, otherwise a gun upgrade or armor
  pickKind(lifeOdds) { const r = this.r(); return r < lifeOdds ? 'life' : r < lifeOdds + (1 - lifeOdds) * 0.58 ? 'gun' : 'armor'; }
  drop(x, wy, chance) { if (this.r() < chance) this.items.push({ kind: this.pickKind(LIFE_DROP), x, wy, t: 0 }); }
  collect(p, it) {
    it.done = true;
    this.sfx('coin', 1.4);
    if (it.kind === 'gun') {
      if (p.gun < GUN_MAX) { p.gun++; this.say(['', 'DOUBLE GUN', 'SPREAD GUN', 'RAPID SPREAD'][p.gun], 0.9); } else this.add(500, p);
    } else if (it.kind === 'armor') {
      if (p.armor < ARMOR_MAX) { p.armor++; this.say('ARMOR', 0.8); } else this.add(500, p);
    } else if (this.lives < this.diff.lives + this.n + 4) { this.lives++; this.sfx('extra'); this.say('EXTRA LIFE!', 1.2); } else this.add(1000, p);
  }
  update(dt) {
    if (this.over) return;
    const alive = this.alive();
    const bossStop = this.boss.wy - 40;
    const maxE = Math.round((4 + this.level * 2) * this.diff.density * this.crowd);
    // the screen scrolls up by itself: fast when the coast is clear, slow while a fight is on
    const k = clamp(this.threat() / THREAT_FULL, 0, 1);
    const want = this.cam > bossStop ? SCROLL_FAST - (SCROLL_FAST - SCROLL_SLOW) * k : 0;
    this.scroll += (want - this.scroll) * Math.min(1, dt * 1.5);
    this.cam = Math.max(bossStop, this.cam - this.scroll * dt);
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input;
      const m = Math.hypot(i.x, i.y);
      if (m > 0.2) { p.ax = i.x / m; p.ay = i.y / m; }
      const sp = 120 * dt;
      // the bottom edge pushes; someone pushed into a tree or rock can walk out of it
      if (p.wy > this.cam + 330) p.wy = this.cam + 330;
      const stuck = this.blocked(p.x, p.wy);
      const nx = clamp(p.x + i.x * sp, 10, 630);
      const nwy = clamp(p.wy + i.y * sp, this.cam + 10, this.cam + 330);
      if (stuck || !this.blocked(nx, p.wy)) p.x = nx;
      if (stuck || !this.blocked(p.x, nwy)) p.wy = nwy;
      p.cool -= dt;
      if (i.a && p.cool <= 0) this.fire(p);
      if (i.bp && p.nades > 0) {
        p.nades--;
        this.nades.push({ x0: p.x, wy0: p.wy, x1: clamp(p.x + p.ax * 110, 10, 630), wy1: p.wy + p.ay * 110, t: 0, owner: p });
        this.sfx('jump');
      }
    }
    // enemy soldiers; now and then a heavy gunner (3 hits, fires rings, drops power-ups more often)
    const D = this.diff;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.enemies.length < maxE && this.cam > bossStop + 50) {
      this.spawnT = this.r.range(0.6, 1.6) / (D.density * Math.sqrt(this.crowd));
      const side = this.r();
      const e = side < 0.6 ? { x: this.r.range(40, 600), wy: this.cam - 10 } : { x: side < 0.8 ? -8 : 648, wy: this.cam + this.r.range(30, 200) };
      e.cool = 1 + this.r() * 2; e.vx = 0; e.vy = 0; e.think = 0; e.hp = 1; e.hitT = 0;
      if (this.r() < Math.min(0.3, 0.08 + 0.03 * this.level) && this.enemies.filter((o) => o.heavy).length < 1 + this.n / 2) { e.heavy = true; e.hp = 3; e.cool += 1; }
      this.enemies.push(e);
    }
    // a tougher volley now and then: never on Story and Easy, up to 45% of shots on Arcade
    const spreadOdds = clamp((D.density - 0.8) * 0.7, 0, 0.45);
    for (const e of this.enemies) {
      e.think -= dt; e.hitT -= dt;
      let tgt = null, bd = 1e9;
      for (const p of alive) { const d = Math.hypot(p.x - e.x, p.wy - e.wy); if (d < bd) { bd = d; tgt = p; } }
      if (e.think <= 0) {
        e.think = 0.5 + this.r();
        if (tgt) {
          const a = Math.atan2(tgt.wy - e.wy, tgt.x - e.x) + this.r.range(-0.8, 0.8);
          e.gait ||= 0.85 + 0.3 * this.r(); // no two soldiers march in step
          const sp = e.gait * (bd > 120 ? 55 : this.r() < 0.5 ? 0 : 30) * D.speed * (e.heavy ? 0.6 : 1);
          e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp;
        }
      }
      const nx = e.x + e.vx * dt, nwy = e.wy + e.vy * dt;
      if (!this.blocked(nx, nwy)) { e.x = nx; e.wy = nwy; } else e.think = 0;
      e.cool -= dt;
      if (e.cool <= 0 && tgt && bd < 300 && this.sy(e.wy) > 22) {
        const a = Math.atan2(tgt.wy - e.wy, tgt.x - e.x) + this.r.range(-0.3, 0.3) * (1.2 - D.aim);
        if (e.heavy) {
          // a slow ring (6 bullets on Story, 10 on Arcade), plus an aimed shot on Normal and up
          e.cool = 3.4 / D.density + this.r();
          this.ring(e.x, e.wy, Math.round(4 + 4 * D.density), 95 * D.speed, this.r() * 6.3);
          if (D.density >= 1) this.shoot(e.x, e.wy, a, 160, 2);
          this.sfx('laser', 0.7);
        } else {
          e.cool = (2.4 - Math.min(1.2, this.level * 0.15)) / D.density + this.r();
          if (this.r() < spreadOdds) for (const da of [-0.22, 0, 0.22]) this.shoot(e.x, e.wy, a + da, 150, 2);
          else this.shoot(e.x, e.wy, a, 170, 2);
        }
      }
      if (this.sy(e.wy) > 400) e.dead = true;
      for (const p of alive) {
        if (Math.hypot(p.x - e.x, p.wy - e.wy) >= (e.heavy ? 15 : 12)) continue;
        const armored = p.armor > 0 && p.inv <= 0;
        this.kill(p);
        if (armored && !e.heavy) this.hurtFoe(e, 1, p); // armor flattens a soldier who runs into you
      }
    }
    // soldiers keep off each other
    for (let i = 0; i < this.enemies.length; i++) for (let j = i + 1; j < this.enemies.length; j++) {
      const a = this.enemies[i], b2 = this.enemies[j], dx = b2.x - a.x, dy = b2.wy - a.wy, d = Math.hypot(dx, dy);
      if (d > 22) continue;
      const ux = d > 0.1 ? dx / d : 1, uy = d > 0.1 ? dy / d : 0, k = 40 * dt;
      if (!this.blocked(b2.x + ux * k, b2.wy + uy * k)) { b2.x += ux * k; b2.wy += uy * k; }
      if (!this.blocked(a.x - ux * k, a.wy - uy * k)) { a.x -= ux * k; a.wy -= uy * k; }
    }
    this.makeRoom({ gx: 22, gy: 24, speed: 70, dt, ky: 'wy', ok: (x, wy) => x > 10 && x < 630 && wy > this.cam + 10 && wy < this.cam + 330 && !this.blocked(x, wy) });
    for (const t of this.turrets) {
      const y = this.sy(t.wy);
      if (y < 30 || y > 360 || t.hp <= 0) continue;
      t.cool -= dt;
      if (t.cool <= 0 && alive.length) {
        t.cool = 2.2 / D.density;
        const tgt = this.r.pick(alive);
        const a0 = Math.atan2(tgt.wy - t.wy, tgt.x - t.x);
        const fan = D.density >= 1.3 ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.25, 0, 0.25];
        for (const da of fan) this.shoot(t.x, t.wy, a0 + da, 150);
        this.sfx('laser', 0.5);
      }
    }
    // boss fort gun: a fan, and on Normal and up every third volley a slow ring as well
    const b = this.boss;
    if (b.alive && this.sy(b.wy) > 0) {
      b.cool -= dt;
      if (b.cool <= 0 && alive.length) {
        b.cool = 1.6 / D.density;
        const k = 5 + Math.min(4, this.level);
        for (let j = 0; j < k; j++) this.shoot(b.x, b.wy + 20, Math.PI / 2 + ((j - (k - 1) / 2) / k) * 1.6 + Math.sin(this.t) * 0.3, 140, 3);
        if (++this.volley % 3 === 0 && D.density >= 1) this.ring(b.x, b.wy + 20, 12, 85 * D.speed, this.t);
        this.sfx('laser', 0.4);
      }
    }
    // shots
    for (const s of this.shots) {
      this.assist(s);
      s.d += Math.hypot(s.vx, s.vy) * dt;
      s.x += s.vx * dt; s.wy += s.vy * dt; s.life -= dt;
      if (this.trees.some((t) => Math.hypot(t.x - s.x, t.wy - s.wy) < t.r - 3) || this.rocks.some((k) => s.x > k.x && s.x < k.x + k.w && s.wy > k.wy && s.wy < k.wy + k.h)) s.life = 0;
      for (const e of this.enemies) if (s.life > 0 && !e.dead && Math.hypot(e.x - s.x, e.wy - s.wy) < (e.heavy ? 13 : 10)) { s.life = 0; this.hurtFoe(e, 1, s.owner); }
      for (const t of this.turrets) if (s.life > 0 && t.hp > 0 && Math.abs(t.x - s.x) < 14 && Math.abs(t.wy - s.wy) < 14) { s.life = 0; this.hurtTurret(t, 1); }
      for (const c of this.cages) if (s.life > 0 && c.hp > 0 && Math.abs(c.x - s.x) < 12 && Math.abs(c.wy - s.wy) < 12) { s.life = 0; this.hurtCage(c, 1, s.owner); }
      if (s.life > 0 && b.alive && Math.abs(b.x - s.x) < 40 && Math.abs(b.wy - s.wy) < 26) { s.life = 0; this.hurtBoss(1); }
    }
    for (const s of this.eshots) {
      s.x += s.vx * dt; s.wy += s.vy * dt; s.life -= dt;
      if (this.trees.some((t) => Math.hypot(t.x - s.x, t.wy - s.wy) < t.r - 3)) s.life = 0;
      for (const p of alive) if (s.life > 0 && p.inv <= 0 && !p.dead && Math.hypot(p.x - s.x, p.wy - s.wy) < 7) { s.life = 0; this.kill(p); }
    }
    for (const n of this.nades) {
      n.t += dt / 0.6;
      if (n.t >= 1) {
        n.done = true;
        this.sfx('boom');
        this.shake = 0.25;
        this.burst(n.x1, this.sy(n.wy1), this.pal.orange, 26, 150);
        this.fx.push({ x: n.x1, wy: n.wy1, t: 0 });
        const R = 40;
        for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - n.x1, e.wy - n.wy1) < R) this.hurtFoe(e, 3);
        for (const t of this.turrets) if (t.hp > 0 && Math.hypot(t.x - n.x1, t.wy - n.wy1) < R + 10) this.hurtTurret(t, 4);
        for (const c of this.cages) if (c.hp > 0 && Math.hypot(c.x - n.x1, c.wy - n.wy1) < R) this.hurtCage(c, 2, n.owner);
        this.rocks = this.rocks.filter((k) => !circleRect({ x: n.x1, y: n.wy1, r: R - 10 }, { x: k.x, y: k.wy, w: k.w, h: k.h }));
        if (b.alive && Math.abs(b.x - n.x1) < 60 && Math.abs(b.wy - n.wy1) < 50) this.hurtBoss(5);
      }
    }
    // freed prisoners wave for a moment, then run south to safety, off the bottom of the screen
    for (const w of this.pows) {
      w.t += dt;
      if (w.t > POW_WAVE) { w.wy += POW_RUN * dt; w.x = clamp(w.x + Math.sin(w.t * 3 + w.k) * 20 * dt, 10, 630); }
      if (this.sy(w.wy) > 390) w.done = true;
    }
    for (const c of this.cages) if (c.hitT > 0) c.hitT -= dt;
    // power-ups: dropped ones lie on the ground; now and then one drifts across the screen by itself
    this.driftT -= dt;
    if (this.driftT <= 0 && this.cam > bossStop + 100) {
      this.driftT = this.r.range(DRIFT_EVERY[0], DRIFT_EVERY[1]);
      const left = this.r() < 0.5;
      this.items.push({ kind: this.pickKind(LIFE_DRIFT), x: left ? -10 : 650, wy: this.cam + this.r.range(60, 200), t: 0, drift: true, vx: left ? 50 : -50 });
    }
    for (const it of this.items) {
      it.t += dt;
      if (it.drift) {
        it.x += it.vx * dt;
        it.wy -= this.scroll * dt; // keeps its place on the screen while the jungle scrolls
        it.wy += Math.cos(it.t * 2.2) * 30 * dt;
        if (it.x < -20 || it.x > 660) it.done = true;
      } else if (it.home) {
        // the fort's prize comes to the nearest player before the next stage starts
        const q = alive.reduce((a, p) => (!a || Math.hypot(p.x - it.x, p.wy - it.wy) < Math.hypot(a.x - it.x, a.wy - it.wy) ? p : a), null);
        if (q) { const d = Math.hypot(q.x - it.x, q.wy - it.wy) || 1; it.x += ((q.x - it.x) / d) * 260 * dt; it.wy += ((q.wy - it.wy) / d) * 260 * dt; }
      } else if (it.t > 14 || this.sy(it.wy) > 380) it.done = true;
      for (const p of alive) if (!it.done && !p.dead && Math.hypot(p.x - it.x, p.wy - it.wy) < 15) this.collect(p, it);
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    this.eshots = this.eshots.filter((s) => s.life > 0 && this.sy(s.wy) < 380 && this.sy(s.wy) > 0);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.nades = this.nades.filter((n) => !n.done);
    this.pows = this.pows.filter((w) => !w.done);
    this.items = this.items.filter((it) => !it.done);
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < 0.4);
    const p0 = this.players[0];
    this.extra = this.n === 1 ? 'GUN ' + (p0.gun + 1) + '  ARMOR ' + p0.armor + '  GRENADES ' + p0.nades : 'GRENADES ' + this.players.map((p) => p.nades).join('/');
    if (!b.alive) {
      this.clearT = (this.clearT || 0) + dt;
      if (this.clearT > 1.5) { this.clearT = 0; this.add(3000 * this.level); this.newStage(this.level + 1); }
    }
  }
  hurtFoe(e, d, by) {
    if (e.dead) return;
    e.hp -= d; e.hitT = 0.1;
    if (e.hp > 0) { this.sfx('hit', 0.7); return; }
    e.dead = true;
    this.add(e.heavy ? 300 : 100, by);
    this.burst(e.x, this.sy(e.wy), this.cols().foe, e.heavy ? 16 : 8);
    this.sfx(e.heavy ? 'boom' : 'hit');
    this.drop(e.x, e.wy, e.heavy ? DROP.heavy : DROP.soldier);
  }
  hurtTurret(t, d) {
    t.hp -= d;
    if (t.hp <= 0) { this.add(400); this.burst(t.x, this.sy(t.wy), this.pal.orange, 20); this.sfx('boom'); this.drop(t.x, t.wy + 18, DROP.turret); } else this.sfx('hit', 0.6);
  }
  // Cages hold a prisoner or supplies (half each). Whoever breaks one open gets the reward at once:
  // a prisoner gives a grenade and runs off to safety; a supply cache gives two grenades and may hold a power-up.
  hurtCage(c, d, by) {
    if (c.hp <= 0) return;
    c.hp -= d; c.hitT = 0.12;
    if (c.hp > 0) { this.sfx('hit', 0.5); return; }
    const alive = this.players.filter((q) => !q.dead);
    const who = by && !by.dead ? by : alive.reduce((a, q) => (!a || Math.hypot(q.x - c.x, q.wy - c.wy) < Math.hypot(a.x - c.x, a.wy - c.wy) ? q : a), null);
    if (c.kind === 'cache') {
      this.add(300, who);
      if (who) who.nades = Math.min(9, who.nades + 2);
      this.burst(c.x, this.sy(c.wy), this.cols().woodHi, 14);
      this.drop(c.x, c.wy, CACHE_ITEM);
      this.sfx('pick'); this.say('SUPPLIES!  +2 GRENADES', 0.9);
    } else {
      this.add(500, who);
      if (who) who.nades = Math.min(9, who.nades + 1);
      this.pows.push({ x: c.x, wy: c.wy, t: 0, k: this.r() * 6 });
      this.burst(c.x, this.sy(c.wy), this.cols().bamboo, 10);
      this.sfx('coin'); this.say('PRISONER FREED!  +1 GRENADE', 0.9);
    }
  }
  hurtBoss(d) {
    const b = this.boss;
    b.hp -= d;
    this.sfx('hit', 0.4);
    if (b.hp <= 0 && b.alive) { b.alive = false; this.items.push({ kind: 'gun', x: b.x - 30, wy: b.wy + 50, t: 0, home: true }, { kind: 'armor', x: b.x + 30, wy: b.wy + 50, t: 0, home: true }); this.burst(b.x, this.sy(b.wy), this.pal.orange, 60, 220); this.sfx('boom'); this.say('FORT DESTROYED!', 1.5); }
  }
  // Colours worked out once per palette. Enemies use foe() (pink, or purple where pink is too close
  // to a player; Kanagawa and Tokyo Night purple are near blue); rocks are grey stone, prisoners pale
  // rags and caches dark wood, so nothing but players wears a player colour.
  cols() {
    const P = this.pal;
    if (this._c && this._c.P === P) return this._c;
    const light = P.mode === 'light';
    const enemy = foe(P, ['pink', 'purple']), shade = light ? P.fg : P.bg, shine = light ? P.bg : P.fg;
    this._c = {
      P, foe: enemy, shade, shine,
      foeDark: mix(enemy, shade, light ? 0.35 : 0.45),
      ground: P.bg2, shadow: mix(P.bg2, shade, light ? 0.12 : 0.5),
      trail: mix(P.bg2, P.orange, light ? 0.08 : 0.05), grass: mix(P.bg2, P.green, light ? 0.35 : 0.3),
      leafDark: mix(P.green, shade, light ? 0.45 : 0.6), leaf: mix(P.green, shade, light ? 0.25 : 0.38), leafHi: mix(P.green, shade, 0.15),
      trunk: mix(P.orange, shade, 0.6),
      stone: mix(P.dim, P.bg2, 0.25), stoneHi: mix(P.dim, shine, 0.3), stoneLo: mix(P.dim, shade, 0.45),
      bamboo: mix(P.dim, P.fg, 0.35), tie: mix(P.orange, P.dim, 0.5),
      bunker: mix(P.dim, P.bg2, 0.35), bunkerTop: mix(P.dim, shine, 0.15), bag: mix(P.dim, P.yellow, 0.2),
      fort: mix(P.line, P.dim, 0.4), fortHi: mix(P.line, shine, 0.3), fortLo: mix(P.line, shade, 0.4),
      nade: mix(P.dim, P.fg, 0.3), gun: mix(P.fg, P.dim, 0.4), tint: {},
      crate: mix(P.dim, shade, 0.35), crateLo: mix(P.dim, shade, 0.6),
      // supply cache: a wooden box with straps (orange darkened to wood, never a player colour)
      wood: mix(P.orange, shade, light ? 0.35 : 0.5), woodHi: mix(P.orange, shade, light ? 0.15 : 0.3), woodLo: mix(P.orange, shade, light ? 0.55 : 0.7),
      // prisoners: pale ragged shirt, dark trousers and hair
      rag: mix(P.fg, P.dim, 0.3), pants: mix(P.dim, shade, 0.35), hair: mix(P.dim, shade, 0.6), skin: mix(P.fg, P.orange, 0.25),
    };
    return this._c;
  }
  tint(col, to, t) {
    const c = this.cols(), k = col + to + t;
    return c.tint[k] || (c.tint[k] = mix(col, to, t));
  }
  // cheap repeatable hash for scenery details
  hash(k) { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  drawGround(g, C) {
    g.rect(0, 22, 640, 338, C.ground);
    // a winding dirt trail up the middle (scenery only)
    const top = Math.floor(this.cam / 12);
    for (let i = 0; i < 30; i++) {
      const wy = (top + i) * 12, y = this.sy(wy);
      const cx = 320 + Math.sin(wy / 260) * 110 + Math.sin(wy / 90) * 20;
      g.rect(cx - 38, y, 76, 12, C.trail);
    }
    // grass tufts
    const base = Math.floor(this.cam / 30);
    for (let i = 0; i < 13; i++) {
      const k = base + i, y = this.sy(k * 30);
      for (let j = 0; j < 4; j++) {
        const x = Math.floor(this.hash(k * 7 + j) * 630);
        g.rect(x, y, 2, 5, C.grass); g.rect(x - 3, y + 2, 2, 3, C.grass); g.rect(x + 3, y + 1, 2, 4, C.grass);
      }
    }
  }
  drawTree(g, t, y, C) {
    const r = t.r, s = Math.sin(this.t * 1.3 + t.x * 0.05) * 0.8;
    g.circle(t.x + 4, y + 5, r, C.shadow);
    g.circle(t.x, y, r, C.leafDark);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.2566 + t.x;
      g.circle(t.x + Math.cos(a) * r * 0.55 + s, y + Math.sin(a) * r * 0.55, r * 0.5, C.leaf);
    }
    g.circle(t.x - r * 0.3 + s, y - r * 0.3, r * 0.38, C.leafHi);
  }
  drawRock(g, k, y, C) {
    g.rect(k.x + 3, y + 4, k.w, k.h, C.shadow);
    g.rect(k.x, y, k.w, k.h, C.stone);
    g.rect(k.x, y, k.w, 3, C.stoneHi);
    g.rect(k.x, y + k.h - 3, k.w, 3, C.stoneLo);
    for (let x = k.x + 20; x < k.x + k.w; x += 20) g.rect(x, y + 3, 1, k.h - 6, C.stoneLo);
  }
  // A prisoner, seen from the front like the soldiers: dark hair, pale ragged shirt, dark trousers.
  // pose 'cage': hands up on the bars, now and then a wave; 'wave': both arms waving;
  // 'run': legs and arms swinging as they run off south.
  drawMan(g, x, y, C, pose, k = 0) {
    const t = this.t * (pose === 'run' ? 12 : 6) + k;
    const st = pose === 'run' ? (Math.floor(t) % 2 ? 2 : -2) : 0;
    g.rect(x - 4, y + 8, 9, 2, C.shadow);
    g.rect(x - 3, y + 3 + Math.max(0, st), 2.5, 5, C.pants); g.rect(x + 0.5, y + 3 + Math.max(0, -st), 2.5, 5, C.pants);
    g.rect(x - 4, y - 3, 8, 7, C.rag); // shirt
    g.rect(x - 4, y + 3, 2, 1, C.rag); g.rect(x + 1, y + 3, 2, 1, C.rag); // torn hem
    if (pose === 'run') {
      g.rect(x - 6, y - 2 + st, 2, 4, C.skin); g.rect(x + 4, y - 2 - st, 2, 4, C.skin);
    } else {
      const wave = pose === 'wave' || Math.floor(this.t * 0.7 + k) % 3 === 0;
      const up = wave ? (Math.floor(t) % 2 ? 2 : 0) : 0;
      g.rect(x - 6, y - 8 - up, 2, 6, C.skin); g.rect(x + 4, y - 8 - (wave ? 2 - up : 0), 2, 6, C.skin);
    }
    g.circle(x, y - 6, 3.2, C.skin); // head
    g.rect(x - 3.2, y - 9.5, 6.4, 2.5, C.hair);
  }
  // A supply cache: a strapped wooden box with a grenade stencil and a padlock; it shakes when hit.
  drawCache(g, c, y, C) {
    const x = c.x + (c.hitT > 0 ? (Math.floor(this.t * 60) % 2 ? 1.5 : -1.5) : 0);
    g.rect(x - 11, y + 7, 24, 4, C.shadow);
    g.rect(x - 12, y - 9, 24, 17, C.woodLo);
    g.rect(x - 11, y - 8, 22, 15, C.wood);
    for (const py of [-4, 0, 4]) g.rect(x - 11, y + py, 22, 1, C.woodLo); // planks
    g.rect(x - 11, y - 8, 22, 1.5, C.woodHi);
    g.rect(x - 8, y - 9, 2.5, 17, C.hair); g.rect(x + 5.5, y - 9, 2.5, 17, C.hair); // straps
    g.circle(x, y, 3, C.woodHi); g.rect(x - 1, y - 5, 2, 2, C.woodHi); // grenade stencil
    g.rect(x - 2, y + 4, 4, 3, C.gun); // padlock
  }
  drawBunker(g, t, y, C, alive) {
    if (!alive) {
      g.circle(t.x, y, 13, C.shadow);
      g.rect(t.x - 12, y - 3, 8, 6, C.stoneLo); g.rect(t.x - 2, y - 6, 7, 7, C.stone); g.rect(t.x + 6, y, 7, 5, C.stoneLo);
      return;
    }
    g.circle(t.x + 3, y + 4, 15, C.shadow);
    // sandbag ring
    for (let j = 0; j < 8; j++) { const a = j * 0.785; g.circle(t.x + Math.cos(a) * 12, y + Math.sin(a) * 12, 4, C.bag); }
    g.rect(t.x - 9, y - 9, 18, 18, C.bunker);
    g.rect(t.x - 9, y - 9, 18, 3, C.bunkerTop);
    // gun barrel at the nearest player
    let tx = t.x, ty = t.wy + 50, bd = 1e9;
    for (const p of this.players) { if (p.dead) continue; const d = Math.abs(p.x - t.x) + Math.abs(p.wy - t.wy); if (d < bd) { bd = d; tx = p.x; ty = p.wy; } }
    const a = Math.atan2(ty - t.wy, tx - t.x);
    g.line(t.x, y, t.x + Math.cos(a) * 15, y + Math.sin(a) * 15, C.stoneLo, 4);
    g.glow(C.foe, 8);
    g.circle(t.x, y, 4.5, C.foe);
    g.noGlow();
    if (t.hp < 4) g.rect(t.x - 8, y + 6, 16 * (t.hp / 4), 2, C.foe);
  }
  drawFort(g, b, by, C) {
    const P = this.pal;
    // wall across the top with battlements
    g.rect(0, by - 60, 640, 40, C.fort);
    g.rect(0, by - 60, 640, 4, C.fortHi);
    g.rect(0, by - 24, 640, 4, C.fortLo);
    for (let x = 0; x < 640; x += 32) { g.rect(x + 2, by - 68, 18, 8, C.fort); g.rect(x + 2, by - 68, 18, 2, C.fortHi); }
    for (let x = 16; x < 640; x += 64) g.rect(x, by - 50, 1, 22, C.fortLo);
    // gun house
    g.rect(b.x - 60, by - 30, 120, 50, b.alive ? C.fort : C.fortLo);
    g.rect(b.x - 60, by - 30, 120, 4, C.fortHi);
    g.rect(b.x - 60, by + 16, 120, 4, C.fortLo);
    if (b.alive) {
      const sw = Math.sin(this.t) * 0.3;
      for (const da of [-0.5, 0, 0.5]) {
        const a = Math.PI / 2 + da + sw;
        g.line(b.x, by, b.x + Math.cos(a) * 26, by + Math.sin(a) * 26, C.fortLo, 5);
      }
      const pulse = 1 + Math.sin(this.t * 6) * 0.12;
      g.glow(C.foe, 12); g.circle(b.x, by, 14 * pulse, C.foe); g.noGlow();
      g.circle(b.x, by, 6, C.foeDark);
      g.rect(b.x - 50, by - 44, 100, 5, C.fortLo);
      g.rect(b.x - 50, by - 44, 100 * (b.hp / b.max), 5, C.foe);
    } else {
      g.circle(b.x, by, 16, C.shadow);
      g.rect(b.x - 20, by - 6, 14, 10, C.fortLo); g.rect(b.x + 4, by - 2, 16, 8, C.fortLo);
      g.alpha(0.5 + 0.3 * Math.sin(this.t * 9)); g.circle(b.x, by - 4, 5, P.orange); g.alpha(1);
    }
  }
  drawFoe(g, e, y, C) {
    // boxy soldier facing the camera: square shoulders, wide-brimmed helmet and a rifle held across;
    // the players have round shoulders and a round helmet, so the two read apart by shape as well as colour. A heavy gunner is bigger, with an
    // ammo pack and a stripe on the chest, and flashes when hit.
    const moving = e.vx || e.vy;
    const es = moving ? (Math.floor(this.t * 8 + e.x) % 2 ? 2 : -2) : 0;
    const body = e.hitT > 0 ? this.pal.fg : C.foe;
    g.save(); g.translate(e.x, y);
    if (e.heavy) g.scale(1.4);
    g.rect(-4, 9, 10, 3, C.shadow);
    if (e.heavy) g.rect(-5, -7, 10, 5, C.gun); // ammo pack on the back
    g.rect(-4, 5 + Math.max(0, es), 3, 4, C.foeDark); g.rect(1, 5 + Math.max(0, -es), 3, 4, C.foeDark);
    g.rect(-6, -4, 12, 4, body); // shoulders
    g.rect(-4, 0, 8, 6, body);
    g.rect(-4, 2, 8, 1, C.foeDark); // belt
    if (e.heavy) g.rect(-6, -2, 12, 1.5, C.foeDark);
    g.rect(-8, -7, 16, 2, C.foeDark); // brim
    g.rect(-4, -10, 8, 3, C.foeDark);
    // rifle pointing where it walks (down toward the squad when standing)
    const m = Math.hypot(e.vx, e.vy) || 1, ax = moving ? e.vx / m : 0, ay = moving ? e.vy / m : 1;
    g.line(ax * 3, ay * 3, ax * 11, ay * 11, C.gun, e.heavy ? 3 : 2);
    g.restore();
  }
  // power-up crate: a grey box with a letter (G gun, A armor, 1UP extra life) that bobs and glints
  drawItem(g, it, C) {
    const P = this.pal, y = this.sy(it.wy) + Math.sin(it.t * 5) * 1.5;
    if (!it.drift && !it.home && it.t > 11 && Math.floor(this.t * 10) % 2) return; // about to vanish
    const t = it.kind === 'gun' ? 'G' : it.kind === 'armor' ? 'A' : '1UP';
    const hw = t.length > 1 ? 10 : 8; // the 1UP crate is wider so its label fits at size 8
    g.rect(it.x - hw + 2, y + 6, hw * 2 - 2, 3, C.shadow);
    g.rect(it.x - hw, y - 8, hw * 2, 15, C.crateLo);
    g.rect(it.x - hw + 1, y - 7, hw * 2 - 2, 13, C.crate);
    g.alpha(0.6 + 0.4 * Math.sin(it.t * 6)); g.frame(it.x - hw - 1, y - 9, hw * 2 + 2, 17, P.fg, 1); g.alpha(1);
    g.text(t, it.x, y - (t.length > 1 ? 4.5 : 5), { size: t.length > 1 ? 8 : 10, color: C.shine, align: 'center', bold: true });
  }
  // A commando seen by the same tilted camera as the enemies (owner's pick, 2026-12-09, option D of
  // four mockups): back view when aiming up (helmet and backpack), side view when aiming left or right,
  // front view when aiming down. Body, shoulders and arms in the player's colour; dark boots and
  // helmet; the rifle points where they aim (two barrels with the double gun, three splayed with the
  // spread gun) and flashes while firing. Armor: light shoulder pads plus one pip per point over the
  // head. No ring on the ground.
  drawPlayer(g, p, y, C) {
    const P = this.pal, col = p.color, light = P.mode === 'light';
    const moving = Math.hypot(p.input?.x || 0, p.input?.y || 0) > 0.2;
    const st = moving ? (Math.floor(this.t * 10) % 2 ? 2 : -2) : 0;
    const dark = this.tint(col, C.shade, light ? 0.3 : 0.5), helm = this.tint(col, C.shade, light ? 0.5 : 0.65);
    const x = p.x, ax = p.ax, ay = p.ay;
    const view = Math.abs(ax) > 0.8 ? 'side' : ay > 0 ? 'front' : 'back', f = ax < 0 ? -1 : 1;
    const gx = view === 'side' ? x : x + 2, gy = y - 2; // where the rifle starts
    const rifle = () => {
      const nx = -ay, ny = ax, L = 14, w = p.gun >= 3 ? 2.5 : 2;
      if (p.gun === 0) g.line(gx, gy, gx + ax * L, gy + ay * L, C.gun, 3);
      else if (p.gun === 1) for (const o of [-1.5, 1.5]) g.line(gx + nx * o, gy + ny * o, gx + ax * L + nx * o, gy + ay * L + ny * o, C.gun, w);
      else for (const da of [-0.2, 0, 0.2]) { const a = Math.atan2(ay, ax) + da; g.line(gx, gy, gx + Math.cos(a) * L, gy + Math.sin(a) * L, C.gun, w); }
      if (p.input?.a && p.cool > 0.07) { g.circle(gx + ax * (L + 3), gy + ay * (L + 3), 3, P.fg); g.circle(gx + ax * (L + 3), gy + ay * (L + 3), 1.5, P.yellow); }
    };
    g.rect(x - 6, y + 9, 13, 2.5, C.shadow);
    if (view === 'side') {
      g.rect(x - 2 + st, y + 3, 3.5, 6, dark); g.rect(x - 2 - st, y + 3, 3.5, 6, dark); // legs
      g.rect(x - f * 6 - 2, y - 3, 4, 6, dark); // backpack behind
      g.glow(col, 6); g.rect(x - 3.5, y - 4, 8, 8, col); g.noGlow();
      g.circle(x + 0.5, y - 8, 4, helm); g.rect(x - 3.5 + f, y - 7, 8, 1.5, dark); // helmet
      g.circle(x + f * 3, y - 7.5, 1.5, C.skin); // face
      rifle();
      g.line(x, y - 2, x + ax * 7, y - 2 + ay * 6, col, 3); // arm
      if (p.armor > 0) g.rect(x - 2, y - 5, 4, 3, P.fg);
    } else {
      const front = view === 'front';
      g.rect(x - 4.5, y + 3 + Math.max(0, st), 3.5, 6, dark); g.rect(x + 1, y + 3 + Math.max(0, -st), 3.5, 6, dark);
      if (!front) rifle(); // aiming away: the rifle is behind the body
      g.glow(col, 6);
      g.rect(x - 6, y - 4, 12, 8, col); g.circle(x - 5.5, y - 3, 2.5, col); g.circle(x + 5.5, y - 3, 2.5, col);
      g.noGlow();
      if (front) g.rect(x - 6, y + 1, 12, 1.5, dark); // belt
      else { g.rect(x - 3.5, y - 3, 7, 6, dark); g.rect(x - 3.5, y - 3, 7, 1, helm); } // backpack
      g.circle(x, y - 8, 4, helm); g.rect(x - 4.5, y - 7, 9, 1.5, dark); // helmet
      if (front) g.rect(x - 2.5, y - 6, 5, 3, C.skin); // face
      g.line(x + 4.5, y - 2, x + 2 + ax * 7, y - 2 + ay * 6, col, 3); g.line(x - 4.5, y - 2, x + 2 + ax * 5, y - 2 + ay * 4, col, 3); // arms
      if (front) rifle();
      if (p.armor > 0) { g.rect(x - 8, y - 5, 3, 3, P.fg); g.rect(x + 5, y - 5, 3, 3, P.fg); }
    }
    for (let j = 0; j < p.armor; j++) g.rect(x - p.armor * 2.5 + j * 5 + 0.5, y - 19, 4, 3, P.fg);
  }
  draw(g) {
    const P = this.pal, C = this.cols();
    this.drawGround(g, C);
    for (const k of this.rocks) { const y = this.sy(k.wy); if (y > -20 && y < 380) this.drawRock(g, k, y, C); }
    for (const c of this.cages) {
      const y = this.sy(c.wy);
      if (y < -20 || y > 380 || c.hp <= 0) continue;
      if (c.kind === 'cache') { this.drawCache(g, c, y, C); continue; }
      g.rect(c.x - 9, y - 7, 20, 20, C.shadow);
      this.drawMan(g, c.x, y + 1, C, 'cage', c.x);
      for (let x = -10; x <= 8; x += 6) g.rect(c.x + x, y - 10, 2, 20, C.bamboo);
      g.rect(c.x - 11, y - 11, 22, 3, C.bamboo); g.rect(c.x - 11, y + 8, 22, 3, C.bamboo);
      g.rect(c.x - 10, y - 2, 20, 1, C.tie);
    }
    for (const t of this.turrets) { const y = this.sy(t.wy); if (y > -20 && y < 380) this.drawBunker(g, t, y, C, t.hp > 0); }
    const b = this.boss, by = this.sy(b.wy);
    if (by > -80) this.drawFort(g, b, by, C);
    for (const e of this.enemies) this.drawFoe(g, e, this.sy(e.wy), C);
    for (const w of this.pows) this.drawMan(g, w.x, this.sy(w.wy), C, w.t < POW_WAVE ? 'wave' : 'run', w.k);
    for (const n of this.nades) {
      const x = n.x0 + (n.x1 - n.x0) * n.t, y = this.sy(n.wy0 + (n.wy1 - n.wy0) * n.t);
      g.circle(x, y, 3, C.shadow);
      g.circle(x, y - Math.sin(n.t * Math.PI) * 30, 3.5, C.nade);
    }
    for (const f of this.fx) {
      const k = f.t / 0.4;
      g.alpha(1 - k); g.ring(f.x, this.sy(f.wy), 8 + k * 32, P.orange, 3); g.circle(f.x, this.sy(f.wy), 18 * (1 - k), P.yellow); g.alpha(1);
    }
    for (const p of this.players) if (!this.hidden(p)) this.drawPlayer(g, p, this.sy(p.wy), C);
    for (const s of this.shots) {
      const y = this.sy(s.wy);
      g.alpha(0.5); g.line(s.x - s.vx * 0.02, y - s.vy * 0.02, s.x, y, s.owner.color, 2); g.alpha(1);
      g.rect(s.x - 1.5, y - 1.5, 3, 3, s.owner.color);
    }
    g.glow(C.foe, 6);
    for (const s of this.eshots) g.circle(s.x, this.sy(s.wy), 2.8, C.foe);
    g.noGlow();
    for (const s of this.eshots) g.circle(s.x, this.sy(s.wy), 1.1, P.fg);
    for (const t of this.trees) {
      const y = this.sy(t.wy);
      if (y < -30 || y > 390) continue;
      this.drawTree(g, t, y, C);
    }
    for (const it of this.items) this.drawItem(g, it, C);
    // progress bar, with the fort at the top
    const prog = clamp(-this.cam / STAGE_LEN, 0, 1);
    g.rect(630, 40, 4, 300, P.line);
    g.rect(630, 40 + 300 * (1 - prog), 4, 300 * prog, C.grass);
    g.rect(627, 32, 10, 6, C.foe);
    g.rect(628, 40 + 300 * (1 - prog) - 3, 8, 6, P.yellow);
  }
}

export default {
  id: 'jungle-strike',
  title: 'Jungle Strike',
  genre: 'Run-and-gun commando',
  blurb: 'Your squad fights north through enemy jungle as the screen rolls on. Shoot open cages to free prisoners (a grenade each) and supply caches (two grenades), grab gun upgrades, armor and the odd extra life, and destroy the fort gun at the end of every stage.',
  controls: 'Move in 8 directions (you aim where you move).  A: fire.  B: throw a grenade, which blows up rocks and bunkers.',
  icon: ['..r..r..', '........', '...gg...', '.gggggg.', '...XX...', '..XXXX..', '...XX...', '..X..X..'],
  // Bot: picks what it wants to do (grab a nearby power-up, shoot the nearest soldier, bunker, cage
  // or the fort, aiming by creeping toward it since you aim where you move; otherwise hold its lane
  // in the lower middle of the screen), then checks that move against every bullet and soldier over
  // the next moment and swaps it for the safest of nine moves if it would be hit.
  bot(g, p, m) {
    const s = m.skill;
    const d = (o) => Math.hypot(o.x - p.x, o.wy - p.wy);
    const sy = g.sy(p.wy);
    const face = (o, a) => { const k = d(o) || 1; return { x: ((o.x - p.x) / k) * 0.25, y: ((o.wy - p.wy) / k) * 0.25, a: a && Math.abs((o.x - p.x) / k - p.ax) + Math.abs((o.wy - p.wy) / k - p.ay) < 0.3 }; };
    const onScreen = (o) => { const y = g.sy(o.wy); return y > 30 && y < 355 && o.x > 8 && o.x < 632; };
    const plan = () => {
      const e = g.enemies.filter((o) => d(o) < 230 && onScreen(o)).sort((a, b) => d(a) - d(b))[0];
      // a power-up close by, unless a soldier is right on top of us
      const it = g.items.filter((o) => onScreen(o) && d(o) < 190 && !g.players.some((q) => q !== p && !q.dead && d(o) > Math.hypot(o.x - q.x, o.wy - q.wy) + 30)).sort((a, b) => d(a) - d(b))[0];
      if (it && (!e || d(e) > 70)) { const k = d(it) || 1; return { x: (it.x - p.x) / k, y: (it.wy - p.wy) / k, a: true }; }
      if (e) return d(e) < 45 ? { x: -Math.sign(e.x - p.x), y: -Math.sign(e.wy - p.wy) * 0.5, a: true } : face(e, true);
      const t = g.turrets.filter((o) => o.hp > 0 && d(o) < 220 && g.sy(o.wy) > 30).sort((a, b) => d(a) - d(b))[0];
      if (t) {
        const o = face(t, true);
        if (p.nades > 0 && d(t) > 80 && d(t) < 130 && o.a) { o.b = true; o.tap = true; o.holdDir = true; }
        return o;
      }
      const c = g.cages.filter((o) => o.hp > 0 && d(o) < 200 && onScreen(o)).sort((a, b) => d(a) - d(b))[0];
      if (c) return face(c, true);
      const b = g.boss;
      if (b.alive && g.sy(b.wy) > 10) {
        const o = Math.abs(p.wy - b.wy) > 150 ? { x: Math.sign(b.x + (p.i - 1.5) * 40 - p.x) * 0.5, y: -1 } : face(b, true);
        if (p.nades > 0 && d(b) < 120 && o.a) { o.b = true; o.tap = true; o.holdDir = true; }
        return o;
      }
      // rocks ahead: blast them
      const rock = g.rocks.some((k) => Math.abs(k.x + k.w / 2 - p.x) < k.w / 2 + 12 && k.wy + k.h > p.wy - 40 && k.wy < p.wy);
      if (rock && p.nades > 1 && p.ay < -0.8) return { x: 0, y: -0.3, b: true, tap: true, holdDir: true };
      // hold a lane in the lower middle of the screen, facing north and firing ahead
      // (a squad in staggered order, each one roaming a little by its own beat: not a row marching in step)
      const team = g.n > 1, lane = team ? 140 + (360 * p.i) / (g.n - 1) + 26 * Math.sin(g.t * (0.5 + 0.14 * p.i) + p.i * 2) : 320;
      const deep = team ? 236 + [18, -34, 30, -14][p.i & 3] + 14 * Math.sin(g.t * (0.7 - 0.11 * p.i) + p.i) : 240;
      const dx = clamp((lane - p.x) / 80, -0.6, 0.6), dy = clamp((deep - sy) / 60, -1, 1);
      if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.15) return { x: 0, y: -0.3, a: true }; // a nudge north to aim up
      return { x: dx, y: dy, a: p.ay < -0.5 };
    };
    const o = plan();
    // how much a move would get us hit over the next moment (bullets and soldiers), by short steps
    const H = 0.25 + 0.35 * s, near = g.eshots.filter((e) => Math.abs(e.x - p.x) < 170 && Math.abs(e.wy - p.wy) < 170);
    const foes = g.enemies.filter((e) => d(e) < 60);
    const danger = (mx, my) => {
      let v = 0, x = p.x, wy = p.wy;
      for (let t = 0.07; t <= H; t += 0.07) {
        const nx = clamp(x + mx * 120 * 0.07, 10, 630), nwy = clamp(wy + my * 120 * 0.07, g.cam + 10, g.cam + 330);
        if (!g.blocked(nx, wy)) x = nx;
        if (!g.blocked(x, nwy)) wy = nwy;
        const w = 1 + (H - t) * 2; // sooner hits count more
        for (const e of near) { const r = Math.hypot(e.x + e.vx * t - x, e.wy + e.vy * t - wy); if (r < 13) v += (13 - r) * w; }
        for (const e of foes) { const r = Math.hypot(e.x + e.vx * t - x, e.wy + e.vy * t - wy); if (r < 20) v += (20 - r) * 0.5 * w; }
      }
      return v;
    };
    const here = danger(o.x || 0, o.y || 0);
    if (here > 0 && m.rnd() < 0.45 + 0.55 * s) {
      let best = o, bv = here;
      for (let k = 0; k < 9; k++) {
        const mx = k === 8 ? 0 : Math.round(Math.cos((k * Math.PI) / 4) * 100) / 100, my = k === 8 ? 0 : Math.round(Math.sin((k * Math.PI) / 4) * 100) / 100;
        const v = danger(mx, my) + Math.hypot(mx - (o.x || 0), my - (o.y || 0)) * 0.3;
        if (v < bv) { bv = v; best = { x: mx, y: my, a: true }; }
      }
      return best;
    }
    return o;
  },
  Game: JungleStrike,
};
