// Volt Maze — fight robots room by room in an electrified maze. Don't linger. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix, foe, playerGap, colorDist } from '../gfx.js';

const X0 = 20, X1 = 620, Y0 = 40, Y1 = 340, WT = 6;
const DIR8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

class VoltMaze extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'ROOM';
    this.from = 'w';
    this.booms = [];
    this.newRoom(1);
  }
  // Palette-derived colours, worked out once per palette. Robots are violet (between purple and pink);
  // walls are a warm grey-amber so they never look like robots, and both clear every player colour.
  get C() {
    const P = this.pal;
    if (this._c && this._c.P === P) return this._c;
    const light = P.mode === 'light';
    const bot = mix(P.purple, P.pink, 0.5);
    const ok = (c) => playerGap(P, c) >= 25 && colorDist(c, bot) >= 24;
    const core = [mix(P.dim, P.orange, 0.3), mix(P.dim, P.orange, 0.5), mix(P.fg, P.orange, 0.3), P.fg].find(ok) || P.dim;
    const grin = foe(P, ['pink', 'purple']);
    this._c = {
      P,
      wall: mix(core, P.bg, 0.6), core, hot: mix(core, P.fg, 0.5), spark: mix(core, P.fg, 0.5),
      bot, botDark: mix(bot, P.bg, 0.45), botLite: mix(bot, P.fg, 0.35), eye: P.fg, shot: mix(bot, P.fg, 0.2),
      grin, grinRim: mix(grin, P.bg, 0.4), floor: mix(P.bg, P.bg2, 0.6),
      rim: light ? P.fg : P.bg, // player outline: dark in every theme
    };
    return this._c;
  }
  lite(c) { // a player colour toward the foreground, cached
    const m = this._lite || (this._lite = new Map()), k = c + this.pal.fg;
    if (!m.has(k)) m.set(k, mix(c, this.pal.fg, 0.45));
    return m.get(k);
  }
  newRoom(w) {
    this.level = w;
    const W = [];
    const add = (x, y, ww, h) => W.push({ x, y, w: ww, h });
    const door = { n: 'n', s: 's', e: 'e', w: 'w' };
    void door;
    // outer walls with door gaps in the middle of each side
    const gapH = 70, gapV = 60;
    add(X0, Y0, (X1 - X0 - gapH) / 2, WT); add((X0 + X1 + gapH) / 2, Y0, (X1 - X0 - gapH) / 2, WT);
    add(X0, Y1, (X1 - X0 - gapH) / 2, WT); add((X0 + X1 + gapH) / 2, Y1, (X1 - X0 - gapH) / 2, WT);
    add(X0, Y0, WT, (Y1 - Y0 - gapV) / 2); add(X0, (Y0 + Y1 + gapV) / 2, WT, (Y1 - Y0 - gapV) / 2 + WT);
    add(X1 - WT, Y0, WT, (Y1 - Y0 - gapV) / 2); add(X1 - WT, (Y0 + Y1 + gapV) / 2, WT, (Y1 - Y0 - gapV) / 2 + WT);
    // the door you came through is sealed
    const seal = this.from;
    if (seal === 'n') add((X0 + X1 - gapH) / 2, Y0, gapH, WT);
    if (seal === 's') add((X0 + X1 - gapH) / 2, Y1, gapH, WT);
    if (seal === 'w') add(X0, (Y0 + Y1 - gapV) / 2, WT, gapV);
    if (seal === 'e') add(X1 - WT, (Y0 + Y1 - gapV) / 2, WT, gapV);
    // interior pillars with one wall each
    for (let i = 1; i <= 4; i++) for (let j = 1; j <= 2; j++) {
      const px = X0 + 120 * i, py = Y0 + 100 * j;
      const d = this.r.int(0, 3);
      if (d === 0) add(px, py - 100, WT, 100);
      if (d === 1) add(px, py, WT, 100 + WT);
      if (d === 2) add(px - 120, py, 120, WT);
      if (d === 3) add(px, py, 120 + WT, WT);
    }
    this.walls = W;
    // players enter from the sealed side
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1; }
    this.robots = [];
    const n = Math.min(14, Math.round((4 + w) * this.diff.density * (0.7 + 0.3 * this.crowd)));
    for (let k = 0; k < n; k++) {
      let x, y, tries = 0;
      do { x = this.r.range(X0 + 30, X1 - 30); y = this.r.range(Y0 + 30, Y1 - 30); tries++; }
      while (tries < 50 && (this.hitWall(x, y, 10) || this.players.some((p) => Math.hypot(p.x - x, p.y - y) < 140)));
      this.robots.push({ x, y, cool: 1 + this.r() * 2, think: 0, vx: 0, vy: 0 });
    }
    this.startCount = n;
    // Objectives: every room asks you to clear it of robots (bonus the moment the last one goes);
    // every second room also holds a power cell to grab. Leaving by any open door is always allowed.
    this.cleared = false;
    this.lastBy = null;
    this.cell = null;
    if (w % 2 === 0) {
      let x, y, tries = 0;
      do { x = this.r.range(X0 + 40, X1 - 40); y = this.r.range(Y0 + 40, Y1 - 40); tries++; }
      while (tries < 80 && (this.hitWall(x, y, 18) || this.players.some((p) => Math.hypot(p.x - x, p.y - y) < 160)));
      if (!this.hitWall(x, y, 12)) this.cell = { x, y };
    }
    this.say('ROOM ' + w + ': ' + this.goals().join(', '), 1.6);
    this.shots = []; this.rshots = [];
    this.booms = [];
    this.grinner = null;
    this.grinT = Math.max(6, 16 - w) / this.diff.speed;
  }
  goals() { return ['CLEAR THE ROOM'].concat(this.cell ? ['GRAB THE CELL'] : []); }
  // the player a robot was chasing gets the credit when it fries on a wall or another robot
  nearest(x, y) {
    let best = null, bd = 1e9;
    for (const p of this.players) { if (p.out) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  spawn(p) {
    const s = this.from, k = p.i - (this.n - 1) / 2;
    if (s === 'w') { p.x = X0 + 22; p.y = 190 + k * 16; }
    if (s === 'e') { p.x = X1 - 22; p.y = 190 + k * 16; }
    if (s === 'n') { p.x = 320 + k * 16; p.y = Y0 + 22; }
    if (s === 's') { p.x = 320 + k * 16; p.y = Y1 - 22; }
    p.fx = s === 'e' ? -1 : 1; p.fy = 0; p.cool = 0;
  }
  hitWall(x, y, r) { return this.walls.some((w) => x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h); }
  update(dt) {
    if (this.over) return;
    const alive = this.alive();
    let exit = null;
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input;
      if (i.x || i.y) { p.fx = Math.sign(Math.round(i.x)); p.fy = Math.sign(Math.round(i.y)); if (!p.fx && !p.fy) p.fx = 1; }
      // standing still while holding fire, like the classic: fire stops you
      const sp = i.a ? 0 : 100;
      p.x += i.x * sp * dt; p.y += i.y * sp * dt;
      if (this.hitWall(p.x, p.y, 6)) { this.zap(p); continue; }
      if (this.cell && Math.hypot(p.x - this.cell.x, p.y - this.cell.y) < 14) {
        const pts = 100 * this.level;
        this.add(pts, p); this.burst(this.cell.x, this.cell.y, this.pal.fg, 14); this.sfx('power');
        this.say('CELL +' + pts, 1.2);
        this.cell = null;
      }
      p.cool -= dt;
      if (i.a && p.cool <= 0 && this.shots.filter((s) => s.owner === p).length < 2) {
        const m = Math.hypot(p.fx, p.fy) || 1;
        this.shots.push({ x: p.x, y: p.y, vx: (p.fx / m) * 360, vy: (p.fy / m) * 360, owner: p });
        p.cool = 0.25;
        this.sfx('laser', 1.2);
      }
      if (p.x < X0 - 4) exit = 'w';
      if (p.x > X1 + 4) exit = 'e';
      if (p.y < Y0 - 4) exit = 'n';
      if (p.y > Y1 + 4) exit = 's';
    }
    if (exit) {
      this.from = { w: 'e', e: 'w', n: 's', s: 'n' }[exit];
      this.newRoom(this.level + 1);
      return;
    }
    for (const r of this.robots) {
      r.think -= dt;
      let tgt = null, bd = 1e9;
      for (const p of alive) { const d = Math.hypot(p.x - r.x, p.y - r.y); if (d < bd) { bd = d; tgt = p; } }
      if (r.think <= 0) {
        r.think = 0.6 + this.r();
        if (tgt && this.r() < 0.7) {
          const dx = tgt.x - r.x, dy = tgt.y - r.y;
          if (Math.abs(dx) > Math.abs(dy)) { r.vx = Math.sign(dx); r.vy = 0; } else { r.vx = 0; r.vy = Math.sign(dy); }
        } else { r.vx = 0; r.vy = 0; }
      }
      r.gait ||= 0.8 + 0.4 * this.r(); // each robot shuffles at its own pace
      const sp = (18 + this.level * 2) * this.diff.speed * r.gait;
      r.x += r.vx * sp * dt; r.y += r.vy * sp * dt;
      if (this.hitWall(r.x, r.y, 8)) { r.dead = true; this.boom(r.x, r.y); this.lastBy = tgt || this.nearest(r.x, r.y); this.add(50, this.lastBy); this.burst(r.x, r.y, this.C.bot, 10); this.sfx('smallboom'); continue; }
      r.cool -= dt;
      const maxR = 1 + Math.floor(this.level / 2) * this.diff.density;
      if (tgt && r.cool <= 0 && this.rshots.length < maxR) {
        const dx = tgt.x - r.x, dy = tgt.y - r.y;
        const ang = Math.atan2(dy, dx);
        const oct = Math.round(ang / (Math.PI / 4));
        const aligned = Math.abs(ang - oct * (Math.PI / 4)) < 0.12 + (1 - this.diff.aim) * 0.1 || Math.abs(dx) < 10 || Math.abs(dy) < 10;
        if (aligned && this.r() < 0.6) {
          const [ux, uy] = DIR8[((oct % 8) + 8) % 8];
          const m = Math.hypot(ux, uy);
          this.rshots.push({ x: r.x, y: r.y, vx: (ux / m) * (150 + this.level * 8), vy: (uy / m) * (150 + this.level * 8) });
          r.cool = 1.5 + this.r() * 1.5;
          this.sfx('shoot', 0.6);
        } else r.cool = 0.3;
      }
      for (const p of alive) if (Math.hypot(p.x - r.x, p.y - r.y) < 12) { this.zap(p); r.dead = true; this.boom(r.x, r.y); this.lastBy = p; }
    }
    // robots bumping into each other blow up
    for (let a = 0; a < this.robots.length; a++) for (let b = a + 1; b < this.robots.length; b++) {
      const A = this.robots[a], B = this.robots[b];
      if (!A.dead && !B.dead && Math.hypot(A.x - B.x, A.y - B.y) < 12) { A.dead = B.dead = true; this.boom((A.x + B.x) / 2, (A.y + B.y) / 2, 1.5); this.lastBy = this.nearest(A.x, A.y); this.add(100, this.lastBy); this.sfx('smallboom'); }
    }
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (this.hitWall(s.x, s.y, 1) || s.x < 0 || s.x > 640 || s.y < 22 || s.y > 360) s.dead = true;
      for (const r of this.robots) if (!s.dead && !r.dead && Math.hypot(s.x - r.x, s.y - r.y) < 10) { s.dead = r.dead = true; this.boom(r.x, r.y); this.add(50, s.owner); this.lastBy = s.owner; this.burst(r.x, r.y, this.C.bot, 10); this.sfx('hit'); }
      for (const rs of this.rshots) if (!s.dead && Math.hypot(s.x - rs.x, s.y - rs.y) < 6) { s.dead = rs.dead = true; this.boom(s.x, s.y, 0.5); }
      if (!s.dead && this.grinner && Math.hypot(s.x - this.grinner.x, s.y - this.grinner.y) < 12) { s.dead = true; this.grinner.stun = 0.5; this.sfx('bounce'); }
    }
    for (const s of this.rshots) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (this.hitWall(s.x, s.y, 1) || s.x < 0 || s.x > 640 || s.y < 22 || s.y > 360) s.dead = true;
      for (const p of alive) if (!s.dead && Math.hypot(s.x - p.x, s.y - p.y) < 7) { s.dead = true; this.zap(p); }
    }
    for (const b of this.booms) b.t += dt;
    if (this.booms.length && this.booms[0].t > 0.35) this.booms = this.booms.filter((b) => b.t < 0.35);
    this.shots = this.shots.filter((s) => !s.dead);
    this.rshots = this.rshots.filter((s) => !s.dead);
    this.robots = this.robots.filter((r) => !r.dead);
    if (!this.cleared && !this.robots.length) {
      // the last robot is gone: the room is cleared, a bonus for whoever finished it
      this.cleared = true;
      const pts = 10 * this.startCount * this.level;
      this.add(pts, this.lastBy || this.nearest(320, 190));
      this.say('ROOM CLEARED +' + pts, 1.6);
      this.sfx('extra');
    }
    // the grinner arrives if you take too long
    this.grinT -= dt;
    if (this.grinT <= 0 && !this.grinner) {
      const s = this.from;
      this.grinner = { x: s === 'w' ? X0 : s === 'e' ? X1 : 320, y: s === 'n' ? Y0 : s === 's' ? Y1 : 190, ph: 0, stun: 0 };
      this.say('THE GRINNER IS COMING', 1.2);
      this.sfx('warn');
    }
    const gr = this.grinner;
    if (gr && alive.length) {
      gr.ph += dt * 8;
      if (gr.stun > 0) gr.stun -= dt;
      else {
        let tgt = alive[0], bd = 1e9;
        for (const p of alive) { const d = Math.hypot(p.x - gr.x, p.y - gr.y); if (d < bd) { bd = d; tgt = p; } }
        const sp = (55 + this.level * 3) * this.diff.speed;
        gr.x += ((tgt.x - gr.x) / (bd || 1)) * sp * dt;
        gr.y += ((tgt.y - gr.y) / (bd || 1)) * sp * dt;
        if (bd < 14) this.kill(tgt);
      }
    }
    this.extra = 'ROBOTS ' + this.robots.length;
  }
  // a short ring of light where something blew up (looks only; no randomness, so play is unchanged)
  boom(x, y, size = 1) { this.booms.push({ x, y, size, t: 0 }); }
  zap(p) {
    if (this.kill(p)) { this.sfx('laser', 0.3); }
    else if (p.inv > 0) { // nudge back out of the wall while protected
      p.x = clamp(p.x, X0 + 14, X1 - 14); p.y = clamp(p.y, Y0 + 14, Y1 - 14);
    }
  }
  draw(g) {
    const P = this.pal, C = this.C, t = this.t, ctx = g.ctx;
    // floor: dark tiles inside the room, with open doors marked by pulsing arrows
    g.rect(X0, Y0, X1 - X0, Y1 - Y0, C.floor);
    for (let x = X0 + 30; x < X1; x += 30) g.rect(x, Y0, 1, Y1 - Y0, P.bg);
    for (let y = Y0 + 30; y < Y1; y += 30) g.rect(X0, y, X1 - X0, 1, P.bg);
    const clear = !this.robots.length, pulse = 0.35 + 0.3 * Math.sin(t * 5);
    g.alpha(clear ? 0.6 + 0.4 * Math.sin(t * 8) : pulse);
    const arrow = P.fg, my = (Y0 + Y1) / 2;
    for (const d of ['n', 's', 'e', 'w']) {
      if (d === this.from) continue;
      for (let k = 0; k < 2; k++) {
        const o = 4 + k * 7;
        if (d === 'w') g.poly([X0 + 2 - o, my - 5, X0 - 3 - o, my, X0 + 2 - o, my + 5], arrow, true, 1.5);
        if (d === 'e') g.poly([X1 - 2 + o, my - 5, X1 + 3 + o, my, X1 - 2 + o, my + 5], arrow, true, 1.5);
        if (d === 'n') g.poly([314, Y0 + 2 - o, 320, Y0 - 3 - o, 326, Y0 + 2 - o], arrow, true, 1.5);
        if (d === 's') g.poly([314, Y1 + 4 + o, 320, Y1 + 9 + o, 326, Y1 + 4 + o], arrow, true, 1.5);
      }
    }
    g.alpha(1);
    // electrified walls: dark casing, a live core that hums, and sparks running along it
    const flick = Math.floor(t * 20) % 7 === 0;
    for (const w of this.walls) g.rect(w.x - 1, w.y - 1, w.w + 2, w.h + 2, C.wall);
    g.glow(C.core, 5);
    for (const w of this.walls) {
      if (w.w > w.h) g.rect(w.x, w.y + w.h / 2 - 1, w.w, 2, flick ? C.hot : C.core);
      else g.rect(w.x + w.w / 2 - 1, w.y, 2, w.h, flick ? C.hot : C.core);
    }
    g.glow(C.spark, 4);
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i], long = Math.max(w.w, w.h), hz = w.w > w.h;
      const s = ((t * 140 + i * 97) % (long + 40)) - 20;
      if (s < 0 || s > long) continue;
      const cx = hz ? w.x + s : w.x + w.w / 2, cy = hz ? w.y + w.h / 2 : w.y + s, j = (Math.floor(t * 30) % 2) * 2 - 1;
      if (hz) g.poly([cx - 6, cy, cx - 2, cy - 3 * j, cx + 2, cy + 3 * j, cx + 6, cy], C.spark, true, 1.5);
      else g.poly([cx, cy - 6, cx - 3 * j, cy - 2, cx + 3 * j, cy + 2, cx, cy + 6], C.spark, true, 1.5);
    }
    g.noGlow();
    // the power cell: a glowing battery with a bolt on it
    if (this.cell) {
      const { x, y } = this.cell, b = Math.sin(t * 4) * 1.5;
      g.glow(P.fg, 8 + 4 * Math.sin(t * 6));
      g.rect(x - 5, y - 8 + b, 10, 15, P.fg);
      g.rect(x - 2, y - 10 + b, 4, 2, P.fg);
      g.noGlow();
      g.poly([x + 1, y - 6 + b, x - 3, y + b, x, y + b, x - 1, y + 5 + b, x + 3, y - 1 + b, x, y - 1 + b], P.bg);
    }
    // robots: boxy walkers with a scanning eye and an antenna
    for (const r of this.robots) {
      const ph = Math.floor(t * 6 + r.x) % 2, step = r.vx || r.vy ? (ph ? 1 : -1) : 0;
      const bob = step ? (ph ? 0 : 1) : 0, y = r.y + bob;
      g.line(r.x, y - 9, r.x, y - 13, C.botDark, 1);
      g.rect(r.x - 1, y - 14, 2, 2, ph ? C.botLite : C.bot);
      g.rect(r.x - 6, y - 9, 12, 8, C.bot);
      g.rect(r.x - 6, y - 9, 12, 1, C.botLite);
      g.rect(r.x - 5, y - 7, 10, 3, P.bg);
      const ex = r.vx ? (r.vx > 0 ? 2 : -4) : Math.round(Math.sin(t * 3 + r.y) * 3) - 1;
      g.rect(r.x + ex, y - 7, 2, 3, C.eye);
      g.rect(r.x - 5, y - 1, 10, 6, C.botDark);
      g.rect(r.x - 3, y, 6, 1, C.bot); g.rect(r.x - 3, y + 2, 6, 1, C.bot);
      g.rect(r.x - 8, y - 1, 2, 4 + bob, C.bot); g.rect(r.x + 6, y - 1, 2, 5 - bob, C.bot);
      g.rect(r.x - 6, r.y + 5, 4, step > 0 ? 3 : 5, C.botDark); g.rect(r.x + 2, r.y + 5, 4, step < 0 ? 3 : 5, C.botDark);
    }
    // shots: players fire bolts in their own colour, robots fire wavy violet pulses
    for (const s of this.shots) {
      g.glow(s.owner.color, 6);
      g.line(s.x, s.y, s.x - s.vx * 0.025, s.y - s.vy * 0.025, s.owner.color, 2);
      g.rect(s.x - 1.5, s.y - 1.5, 3, 3, s.owner.color);
    }
    g.glow(C.shot, 6);
    for (const s of this.rshots) {
      const n = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / n, uy = s.vy / n, w = Math.sin(t * 40) * 2;
      g.line(s.x, s.y, s.x - ux * 5 - uy * w, s.y - uy * 5 + ux * w, C.shot, 2);
      g.line(s.x - ux * 5 - uy * w, s.y - uy * 5 + ux * w, s.x - ux * 10, s.y - uy * 10, C.shot, 2);
    }
    g.noGlow();
    // blasts
    for (const b of this.booms) {
      const k = b.t / 0.35;
      g.alpha(1 - k);
      g.ring(b.x, b.y, (4 + 14 * k) * b.size, C.spark, 2);
      if (k < 0.4) g.circle(b.x, b.y, 5 * b.size * (1 - k), P.fg);
    }
    g.alpha(1);
    // the grinner: a bouncing ball with a wide grin and a shadow on the floor
    const gr = this.grinner;
    if (gr) {
      const hop = Math.abs(Math.sin(gr.ph)), y = gr.y - hop * 10, sq = hop < 0.15 ? 1.5 : 0;
      g.alpha(0.35);
      ctx.fillStyle = P.bg; ctx.beginPath(); ctx.ellipse(gr.x, gr.y + 9, 10 - hop * 3, 3, 0, 0, Math.PI * 2); ctx.fill();
      g.alpha(1);
      g.glow(C.grin, 14);
      ctx.fillStyle = C.grin; ctx.beginPath(); ctx.ellipse(gr.x, y + sq / 2, 10 + sq, 10 - sq, 0, 0, Math.PI * 2); ctx.fill();
      g.noGlow();
      g.ring(gr.x, y, 9, C.grinRim, 1.5);
      if (gr.stun > 0) {
        g.line(gr.x - 6, y - 6, gr.x - 2, y - 2, P.bg, 1.5); g.line(gr.x - 2, y - 6, gr.x - 6, y - 2, P.bg, 1.5);
        g.line(gr.x + 2, y - 6, gr.x + 6, y - 2, P.bg, 1.5); g.line(gr.x + 6, y - 6, gr.x + 2, y - 2, P.bg, 1.5);
        for (let k = 0; k < 3; k++) { const a = t * 6 + k * 2.1; g.rect(gr.x + Math.cos(a) * 12 - 1, y - 13 + Math.sin(a) * 3, 2, 2, P.fg); }
      } else {
        g.rect(gr.x - 6, y - 6, 4, 4, P.bg); g.rect(gr.x + 2, y - 6, 4, 4, P.bg);
        g.rect(gr.x - 5, y - 5, 1, 1, P.fg); g.rect(gr.x + 3, y - 5, 1, 1, P.fg);
      }
      ctx.strokeStyle = P.bg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gr.x, y - 1, 6, 0.35, Math.PI - 0.35); ctx.stroke();
      for (let k = -1; k <= 1; k++) g.rect(gr.x + k * 3 - 0.5, y + 3.5, 1, 2, P.bg);
    }
    // players: helmeted runners holding a blaster the way they face; a dark outline and a glow make
    // them the clearest thing in the room
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const pi = p.input || {}, walk = (pi.x || pi.y) && !pi.a ? (Math.floor(t * 10) % 2 ? 1 : -1) : 0; // legs take turns
      const c = p.color, lite = this.lite(c);
      const x = Math.round(p.x), y = Math.round(p.y);
      const body = (col, o) => {
        g.circle(x, y - 8, 4 + o, col);
        g.rect(x - 4 - o, y - 5 - o, 8 + 2 * o, 9 + 2 * o, col);
        g.rect(x - 4 - o, y + 4, 3 + 2 * o, (walk > 0 ? 3 : 5) + o, col); g.rect(x + 1 - o, y + 4, 3 + 2 * o, (walk < 0 ? 3 : 5) + o, col);
      };
      const gx = x + p.fx * 6, gy = y - 1 + p.fy * 4;
      const gun = () => {
        g.line(x + p.fx * 2, y - 1 + p.fy, gx + p.fx * 2, gy + p.fy * 2, C.rim, 4.5);
        g.line(x + p.fx * 2, y - 1 + p.fy, gx + p.fx * 2, gy + p.fy * 2, lite, 2.5);
      };
      if (p.fy < 0) gun(); // aiming up: the blaster is behind the body
      body(C.rim, 1.5);
      g.glow(c, 8); body(c, 0); g.noGlow();
      if (p.fy >= 0) g.rect(x - 1.5 + p.fx * 1.5, y - 10 + p.fy * 2, 4, 2.5, C.rim); // visor (none from behind)
      g.rect(x - 3, y - 2, 6, 1.5, lite); // belt of light
      if (p.fy >= 0) gun();
      if (pi.a && p.cool > 0.17) { g.glow(c, 10); g.circle(gx + p.fx * 4, gy + p.fy * 4, 3, lite); g.noGlow(); }
    }
    g.noGlow();
    this.drawStatus(g);
  }
  // Above the room: each player's own score in their colour (left), and the room's objectives (right).
  // The open north door's arrows sit in the middle, so both stay clear of it.
  drawStatus(g) {
    const P = this.pal;
    this.players.forEach((p, i) => {
      const s = 'P' + (p.slot + 1) + ' ' + p.score;
      g.text(s, X0 + 2 + i * 72, 27, { size: 9, color: p.out ? P.dim : p.color, bold: true });
    });
    const parts = [this.cleared ? 'ROOM CLEARED' : 'CLEAR THE ROOM'];
    if (this.cell) parts.push('GRAB THE CELL');
    else if (this.level % 2 === 0) parts.push('CELL TAKEN');
    const done = this.cleared && !this.cell;
    g.text(done ? 'ALL DONE: TAKE ANY DOOR' : 'GOAL: ' + parts.join('  \u00b7  '), X1 - 2, 27, { size: 9, color: done ? P.dim : P.fg, align: 'right', bold: true });
  }
}

export default {
  id: 'volt-maze',
  title: 'Volt Maze',
  genre: 'Maze shooter',
  blurb: 'Every wall here is electrified. Shoot your way through rooms of clumsy robots; they also fry on walls and on each other. Take too long and an unstoppable grinning ball bounces in.',
  controls: 'Move in 8 directions.  Hold A to stop and fire the way you face.  Leave through any open door.',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['bbbbbbbb', 'b......b', 'b.yy...b', 'b.yy..Xb', '.....XX.', 'b.....Xb', 'b..bbbbb', 'bbbb...b'],
  // Bot: never touches a wall (it paths on a grid that keeps clear of them). Shoots robots that
  // are lined up (straight or diagonal) with a clear shot, sidesteps robot shots, picks up the power
  // cell when the room is clear (or it is close by), and leaves through an open door once the room
  // is clear or the grinner turns up.
  bot(g, p, m) {
    const C = 10, GW = 64, GH = 34, Y = 22;
    if (m.walls !== g.walls) {
      m.walls = g.walls; m.grid = [];
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) m.grid.push(!g.hitWall(x * C + 5, Y + y * C + 5, 10));
    }
    const open = (x, y) => m.grid[y * GW + x];
    const cell = (x, y) => [Math.max(0, Math.min(GW - 1, Math.floor(x / C))), Math.max(0, Math.min(GH - 1, Math.floor((y - Y) / C)))];
    // dodge: a robot shot that will pass close; step to the side with room (walls are deadly)
    const safeAt = (x, y) => !g.hitWall(x, y, 9) && x > 8 && x < 632 && y > 28 && y < 354;
    for (const s of g.rshots) {
      const t = ((p.x - s.x) * s.vx + (p.y - s.y) * s.vy) / (s.vx * s.vx + s.vy * s.vy);
      if (t < 0 || t > 0.5 + 0.4 * m.skill) continue;
      const cx = s.x + s.vx * t, cy = s.y + s.vy * t;
      if (Math.hypot(cx - p.x, cy - p.y) < 16) {
        const n = Math.hypot(s.vx, s.vy), ux = -s.vy / n, uy = s.vx / n;
        const sgn = (p.x - cx) * ux + (p.y - cy) * uy >= 0 ? 1 : -1;
        for (const k of [sgn, -sgn]) if ([8, 16, 22].every((d) => safeAt(p.x + ux * k * d, p.y + uy * k * d))) return { x: ux * k, y: uy * k };
        // no room straight to the side: any of the eight ways that leaves the shot's line
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const side = (dx * ux + dy * uy) * sgn;
          if (side > 0.3 && [8, 16].every((d) => safeAt(p.x + dx * d, p.y + dy * d))) return { x: dx, y: dy };
        }
      }
    }
    const clear = (a, b) => { for (let k = 1; k < 16; k++) { const x = a.x + ((b.x - a.x) * k) / 16, y = a.y + ((b.y - a.y) * k) / 16; if (g.hitWall(x, y, 1)) return false; } return true; };
    // almost on top of a team-mate: step aside first (never toward a wall)
    const by = Bot.shy(g, p, 24);
    if (by) {
      const ways = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => [x, y, (x * by.x + y * by.y) / Math.hypot(x, y)])
        .filter(([x, y, k]) => k > 0.3 && [8, 16].every((d) => safeAt(p.x + x * d, p.y + y * d))).sort((a, b) => b[2] - a[2])[0];
      if (ways) return { x: ways[0], y: ways[1] };
    }
    // shoot a lined-up robot
    for (const r of g.robots) {
      const dx = r.x - p.x, dy = r.y - p.y, ax = Math.abs(dx), ay = Math.abs(dy);
      if (Math.hypot(dx, dy) > 330) continue;
      const tol = 4 + 6 * m.skill;
      if (r === m.skip && g.t < m.skipT) continue;
      if ((ax < tol || ay < tol || Math.abs(ax - ay) < tol) && clear(p, r)) {
        // don't stand still shooting at one that keeps slipping past: try another, or move on
        if (m.aim !== r) { m.aim = r; m.aimT = g.t; }
        if (g.t - m.aimT > 0.8) { m.skip = r; m.skipT = g.t + 1.2; m.aim = null; continue; }
        return { x: ax < tol ? 0 : Math.sign(dx), y: ay < tol ? 0 : Math.sign(dy), a: true };
      }
    }
    // where to: next to the nearest robot (to line up), or out of an open door
    let goal = null;
    // the grinner: stun it with a shot when it lines up close by
    const gr = g.grinner;
    if (gr && gr.stun <= 0) {
      const dx = gr.x - p.x, dy = gr.y - p.y, ax = Math.abs(dx), ay = Math.abs(dy), tol = 5 + 5 * m.skill;
      if (Math.hypot(dx, dy) < 110 && (ax < tol || ay < tol || Math.abs(ax - ay) < tol)) return { x: ax < tol ? 0 : Math.sign(dx), y: ay < tol ? 0 : Math.sign(dy), a: true };
    }
    // leave when the room is clear, the grinner is here, or it is about to come
    const hurry = gr || g.grinT < 1.5 + 2 * m.skill;
    // the power cell: fetch it once the room is clear, or on the way when it is close by
    const cl = g.cell && !hurry ? cell(g.cell.x, g.cell.y) : null;
    if (cl && open(cl[0], cl[1]) && (!g.robots.length || Math.hypot(g.cell.x - p.x, g.cell.y - p.y) < 120)) {
      if (m.cellFor !== g.cell) { m.cellFor = g.cell; m.cellD = Bot.bfs(GW, GH, open, cl[0], cl[1]); }
      const [qx, qy] = cell(p.x, p.y);
      let near = false; // reachable from here (or from a square next to us, if we stand close to a wall)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((m.cellD[(qy + dy) * GW + qx + dx] ?? 1e9) < 1e9) near = true;
      if (near) goal = cl;
    }
    const leave = !goal && (!g.robots.length || hurry);
    if (!leave && !goal) {
      // the nearest robot no team-mate is after (robots shared only when there are fewer of them than players)
      const after = (o) => Bot.mates(g, p).filter((q) => q.bot && q.prey === o).length;
      const r = p.prey = g.robots.map((o) => [o, Bot.dist(p, o) + after(o) * 260 - (o === p.prey ? 40 : 0)]).sort((a, b) => a[1] - b[1])[0][0];
      // aim for a square level with the robot, a safe distance away
      const opts = [[r.x, p.y], [p.x, r.y], [r.x - 90, r.y], [r.x + 90, r.y], [r.x, r.y - 90], [r.x, r.y + 90]];
      goal = opts.map(([x, y]) => cell(x, y)).filter(([x, y]) => open(x, y)).sort((a, b) => Math.hypot(a[0] * C - p.x, a[1] * C - p.y) - Math.hypot(b[0] * C - p.x, b[1] * C - p.y))[0];
    }
    if (!goal) {
      const doors = { w: [12, 190], e: [628, 190], n: [320, 30], s: [320, 352] };
      const ok = Object.entries(doors).filter(([k]) => k !== g.from).map(([, d]) => cell(d[0], d[1])).filter(([x, y]) => open(x, y));
      // the door we reach soonest, counting how much nearer the grinner is to it than we are
      const [qx, qy] = cell(p.x, p.y), Dm = Bot.bfs(GW, GH, open, qx, qy);
      const score = ([x, y]) => Dm[y * GW + x] * C - (gr ? Math.max(0, 1.7 * Math.hypot(x * C + 5 - gr.x, Y + y * C + 5 - gr.y) - Dm[y * GW + x] * C) * 0.5 : 0);
      goal = ok.filter(([x, y]) => Dm[y * GW + x] < 1e9).sort((a, b) => score(a) - score(b))[0];
      if (goal && leave) { const [gx, gy] = goal; if (gx <= 1) goal = [0, gy]; }
    }
    if (!goal) return {};
    // through a door one after the other: wait while a team-mate just ahead is on its way out
    if (leave && !hurry) {
      const to = (q) => Math.hypot(goal[0] * C + 5 - q.x, Y + goal[1] * C + 5 - q.y);
      if (Bot.mates(g, p).some((q) => Bot.dist(q, p) < 30 && to(q) < to(p))) return {};
    }
    const key = goal.join(',');
    if (m.goal !== key || g.t - (m.dT || 0) > 0.5) { m.goal = key; m.dT = g.t; m.D = Bot.bfs(GW, GH, open, goal[0], goal[1]); }
    const [px, py] = cell(p.x, p.y);
    let best = null, bd = m.D[py * GW + px];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = px + dx, y = py + dy;
      if (x >= 0 && y >= 0 && x < GW && y < GH && m.D[y * GW + x] < bd) { bd = m.D[y * GW + x]; best = [x, y]; }
    }
    if (!best) {
      // at the goal square; step out through the door if leaving
      if (leave) { const c = { w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1] }; const d = Object.keys(c).filter((k) => k !== g.from).sort((a, b) => Math.hypot(...[a === 'w' ? 0 : a === 'e' ? 640 : 320, a === 'n' ? 22 : a === 's' ? 360 : 190].map((v, i) => v - [p.x, p.y][i])) - Math.hypot(...[b === 'w' ? 0 : b === 'e' ? 640 : 320, b === 'n' ? 22 : b === 's' ? 360 : 190].map((v, i) => v - [p.x, p.y][i])))[0]; return { x: c[d][0], y: c[d][1] }; }
      return Bot.to(p, px * C + 5, Y + py * C + 5, 2);
    }
    const tx = best[0] * C + 5 - p.x, ty = Y + best[1] * C + 5 - p.y;
    return { x: Math.max(-1, Math.min(1, tx / 9)), y: Math.max(-1, Math.min(1, ty / 9)) };
  },
  Game: VoltMaze,
};
