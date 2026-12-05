// Volt Maze — fight robots room by room in an electrified maze. Don't linger. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix } from '../gfx.js';

const X0 = 20, X1 = 620, Y0 = 40, Y1 = 340, WT = 6;
const DIR8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

class VoltMaze extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'ROOM';
    this.from = 'w';
    // Enemy and wall colours: purple/pink families, which differ from all four player colours in
    // every theme (yellow, orange, cyan, blue or red would match a player in some theme).
    const P = this.pal;
    this.C = {
      wall: mix(P.purple, P.bg, 0.55), core: P.purple, hot: mix(P.purple, P.fg, 0.55), spark: mix(P.pink, P.fg, 0.5),
      bot: mix(P.pink, P.fg, 0.3), botDark: mix(P.pink, P.bg, 0.45), eye: P.pink,
      grin: P.pink, grinRim: mix(P.pink, P.bg, 0.4), floor: mix(P.bg, P.bg2, 0.6), shot: P.pink,
    };
    this.booms = [];
    this.newRoom(1);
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
    this.shots = []; this.rshots = [];
    this.booms = [];
    this.grinner = null;
    this.grinT = Math.max(6, 16 - w) / this.diff.speed;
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
      if (!this.robots.length) { this.add(10 * this.startCount * this.level); this.say('ROOM CLEARED', 1); }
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
      const sp = (18 + this.level * 2) * this.diff.speed;
      r.x += r.vx * sp * dt; r.y += r.vy * sp * dt;
      if (this.hitWall(r.x, r.y, 8)) { r.dead = true; this.boom(r.x, r.y); this.add(50); this.burst(r.x, r.y, this.C.bot, 10); this.sfx('smallboom'); continue; }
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
      for (const p of alive) if (Math.hypot(p.x - r.x, p.y - r.y) < 12) { this.zap(p); r.dead = true; this.boom(r.x, r.y); }
    }
    // robots bumping into each other blow up
    for (let a = 0; a < this.robots.length; a++) for (let b = a + 1; b < this.robots.length; b++) {
      const A = this.robots[a], B = this.robots[b];
      if (!A.dead && !B.dead && Math.hypot(A.x - B.x, A.y - B.y) < 12) { A.dead = B.dead = true; this.boom((A.x + B.x) / 2, (A.y + B.y) / 2, 1.5); this.add(100); this.sfx('smallboom'); }
    }
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (this.hitWall(s.x, s.y, 1) || s.x < 0 || s.x > 640 || s.y < 22 || s.y > 360) s.dead = true;
      for (const r of this.robots) if (!s.dead && !r.dead && Math.hypot(s.x - r.x, s.y - r.y) < 10) { s.dead = r.dead = true; this.boom(r.x, r.y); this.add(50); this.burst(r.x, r.y, this.C.bot, 10); this.sfx('hit'); }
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
    const P = this.pal;
    const flick = Math.floor(this.t * 20) % 7 === 0;
    g.glow(P.blue, 8);
    for (const w of this.walls) g.rect(w.x, w.y, w.w, w.h, flick ? P.cyan : P.blue);
    g.noGlow();
    for (const r of this.robots) {
      const blink = Math.floor(this.t * 6 + r.x) % 2;
      g.rect(r.x - 6, r.y - 9, 12, 8, P.yellow);
      g.rect(r.x - 4, r.y - 7, 8, 2, blink ? P.red : P.bg);
      g.rect(r.x - 4, r.y - 1, 8, 6, P.yellow);
      const step = r.vx || r.vy ? (Math.floor(this.t * 6 + r.x) % 2 ? 1 : -1) : 0;
      g.rect(r.x - 6, r.y + 5, 4, step > 0 ? 3 : 5, P.yellow); g.rect(r.x + 2, r.y + 5, 4, step < 0 ? 3 : 5, P.yellow);
    }
    for (const s of this.shots) g.line(s.x, s.y, s.x - s.vx * 0.02, s.y - s.vy * 0.02, s.owner.color, 2);
    for (const s of this.rshots) g.line(s.x, s.y, s.x - s.vx * 0.03, s.y - s.vy * 0.03, P.orange, 2);
    const gr = this.grinner;
    if (gr) {
      const y = gr.y - Math.abs(Math.sin(gr.ph)) * 10;
      g.glow(P.yellow, 12);
      g.circle(gr.x, y, 10, P.yellow);
      g.noGlow();
      g.rect(gr.x - 5, y - 4, 3, 3, P.bg); g.rect(gr.x + 2, y - 4, 3, 3, P.bg);
      g.rect(gr.x - 5, y + 3, 10, 2, P.bg);
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      g.glow(p.color, 8);
      g.circle(p.x, p.y - 7, 3, p.color);
      g.rect(p.x - 3, p.y - 4, 6, 8, p.color);
      const pi = p.input || {}, walk = (pi.x || pi.y) && !pi.a ? (Math.floor(this.t * 10) % 2 ? 1 : -1) : 0; // legs take turns
      g.rect(p.x - 4, p.y + 4, 3, walk > 0 ? 3 : 5, p.color); g.rect(p.x + 1, p.y + 4, 3, walk < 0 ? 3 : 5, p.color);
      g.rect(p.x + p.fx * 5 - 1, p.y - 3 + p.fy * 3, 3, 3, p.color);
    }
    g.noGlow();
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
  // are lined up (straight or diagonal) with a clear shot, sidesteps robot shots, and leaves through
  // an open door once the room is clear or the grinner turns up.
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
    const leave = !g.robots.length || gr || g.grinT < 1.5 + 2 * m.skill;
    if (!leave) {
      const r = Bot.near(p, g.robots);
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
