// Hive Breaker — chew through a living shield and blast the core with your cannon. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp, wrap } from '../util.js';

const TOPY = 22, FH = 338;
const CS = 8, CC = 8, CR = 22;
const NZ0 = 210, NZ1 = 250;

class HiveBreaker extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'HIVE';
    this.newHive(1);
  }
  newHive(w) {
    this.level = w;
    this.cells = [];
    for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) {
      const curve = Math.round(Math.abs(r - CR / 2 + 0.5) / 3);
      if (c < curve) continue;
      this.cells.push({ r, c, alive: true });
    }
    this.hiveY = 190; this.hiveDir = 1;
    this.shiftT = 0; this.shiftK = 0;
    this.swirl = { state: 'core', t: 4 + this.r() * 4, x: 0, y: 0, vx: 0, vy: 0 };
    this.mine = { x: 600, y: 60 };
    this.energy = 0;
    this.cannon = null;
    this.shots = [];
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1; }
    this.say('HIVE ' + w, 1.2);
  }
  spawn(p) { p.x = 60; p.y = this.spread(p.i, 100, 280); p.face = 1; p.cool = 0; }
  cellPos(cell) {
    // rows shift sideways over time, like a slow conveyor
    const shift = this.level % 2 === 0 ? ((cell.r + this.shiftK) % 3) - 1 : 0;
    return { x: 500 + (cell.c + shift) * CS, y: this.hiveY - (CR * CS) / 2 + cell.r * CS };
  }
  corePos() { return { x: 500 + CC * CS + 14, y: this.hiveY }; }
  inZone(p) { return p.x > NZ0 && p.x < NZ1; }
  update(dt) {
    if (this.over) return;
    const alive = this.alive();
    this.hiveY += this.hiveDir * (24 + this.level * 2) * dt;
    if (this.hiveY > 270 || this.hiveY < 110) this.hiveDir *= -1;
    this.shiftT += dt;
    if (this.shiftT > 0.5) { this.shiftT = 0; this.shiftK++; }
    const core = this.corePos();
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input;
      if (i.x) p.face = Math.sign(i.x);
      p.x = clamp(p.x + i.x * 170 * dt, 10, 600);
      p.y = TOPY + wrap(p.y - TOPY + i.y * 170 * dt, FH);
      // eat shield cells by flying into them
      for (const c of this.cells) {
        if (!c.alive) continue;
        const pos = this.cellPos(c);
        if (Math.abs(pos.x + 4 - p.x) < 10 && Math.abs(pos.y + 4 - p.y) < 10) {
          c.alive = false; this.add(50); this.energy = Math.min(10, this.energy + 1); this.sfx('pick', 1 + this.energy * 0.05);
          p.x -= 6;
        }
      }
      if (Math.abs(core.x - p.x) < 16 && Math.abs(core.y - p.y) < 16 && this.swirl.state === 'core') {
        this.energy = Math.min(10, this.energy + 2); this.add(100); p.x -= 30; this.sfx('bounce');
      }
      p.cool -= dt;
      if (i.a && p.cool <= 0 && !this.inZone(p)) {
        this.shots.push({ x: p.x, y: p.y, vx: p.face * 360, owner: p, life: 1.2 });
        p.cool = 0.18;
        this.sfx('shoot', 1.5);
      }
      if (i.bp) {
        if (!this.cannon && this.energy >= 5) { this.cannon = { owner: p, y: p.y, fired: false, x: 8 }; this.energy -= 5; this.sfx('power'); this.say('CANNON READY — B TO FIRE', 1); }
        else if (this.cannon && this.cannon.owner === p && !this.cannon.fired && this.t - (this.cannon.t0 || 0) > 0.1) { this.cannon.fired = true; this.sfx('boom'); }
        if (this.cannon && !this.cannon.t0) this.cannon.t0 = this.t;
      }
      // the destroyer mine hunts you outside the neutral zone
      const m = this.mine;
      if (!this.inZone(p) && Math.hypot(m.x - p.x, m.y - p.y) < 9) this.kill(p);
    }
    // mine
    const m = this.mine;
    const prey = alive.filter((p) => !this.inZone(p));
    if (prey.length) {
      let t = prey[0], bd = 1e9;
      for (const p of prey) { const d = Math.hypot(p.x - m.x, p.y - m.y); if (d < bd) { bd = d; t = p; } }
      const sp = (36 + this.level * 4) * this.diff.speed;
      m.x += ((t.x - m.x) / (bd || 1)) * sp * dt; m.y += ((t.y - m.y) / (bd || 1)) * sp * dt;
    }
    // swirl
    const s = this.swirl;
    if (s.state === 'core') {
      s.t -= dt;
      if (s.t <= 0) { s.state = 'spin'; s.t = 1.2 / this.diff.speed; this.sfx('warn'); }
    } else if (s.state === 'spin') {
      s.t -= dt;
      s.x = core.x; s.y = core.y;
      if (s.t <= 0 && alive.length) {
        const t = this.r.pick(alive);
        const a = Math.atan2(t.y - core.y, t.x - core.x);
        const sp = (200 + this.level * 20) * this.diff.speed;
        s.state = 'fly'; s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
      }
    } else if (s.state === 'fly') {
      s.x += s.vx * dt; s.y += s.vy * dt;
      for (const p of alive) if (Math.hypot(p.x - s.x, p.y - s.y) < 12) this.kill(p);
      if (s.x < -20 || s.y < 0 || s.y > 380) { s.state = 'core'; s.t = (5 + this.r() * 5) / this.diff.density; }
    }
    // cannon
    const c = this.cannon;
    if (c) {
      if (c.owner.dead && !c.fired) { this.cannon = null; }
      else if (!c.fired) c.y = c.owner.y;
      else {
        c.x += 520 * dt;
        let done = false;
        for (const cell of this.cells) {
          if (!cell.alive) continue;
          const pos = this.cellPos(cell);
          if (Math.abs(pos.x + 4 - c.x) < 8 && Math.abs(pos.y + 4 - c.y) < 7) { cell.alive = false; done = true; this.burst(c.x, c.y, this.pal.orange, 10); this.sfx('hit'); break; }
        }
        if (!done && s.state === 'fly' && Math.hypot(s.x - c.x, s.y - c.y) < 16) { this.add(6000); this.clearHive('SWIRL DOWN!'); return; }
        if (!done && Math.abs(core.x - c.x) < 14 && Math.abs(core.y - c.y) < 14) { this.add(s.state === 'spin' ? 2000 : 1000); this.clearHive('CORE DESTROYED!'); return; }
        if (!this.diff.assist) for (const p of alive) if (p !== c.owner && Math.abs(p.x - c.x) < 10 && Math.abs(p.y - c.y) < 10) this.kill(p);
        if (done || c.x > 660) this.cannon = null;
      }
    }
    for (const sh of this.shots) {
      sh.x += sh.vx * dt; sh.life -= dt;
      for (const cell of this.cells) {
        if (!cell.alive || sh.life <= 0) continue;
        const pos = this.cellPos(cell);
        if (Math.abs(pos.x + 4 - sh.x) < 6 && Math.abs(pos.y + 4 - sh.y) < 6) { cell.alive = false; sh.life = 0; this.add(10); this.sfx('tick'); }
      }
    }
    this.shots = this.shots.filter((sh) => sh.life > 0 && sh.x < 640 && sh.x > 0);
    this.cells = this.cells.filter((cc) => cc.alive);
    this.extra = 'ENERGY ' + '■'.repeat(Math.min(5, this.energy)).padEnd(5, '·') + (this.energy >= 5 ? '  B: CANNON' : '');
  }
  clearHive(msg) {
    this.burst(this.corePos().x, this.corePos().y, this.pal.yellow, 50, 220);
    this.sfx('boom');
    this.shake = 0.5;
    this.say(msg, 1.5);
    this.newHive(this.level + 1);
  }
  draw(g) {
    const P = this.pal;
    // neutral zone shimmer
    for (let y = TOPY; y < 360; y += 6) {
      const k = Math.floor(this.t * 30 + y * 7) % 5;
      g.alpha(0.35);
      g.rect(NZ0, y, NZ1 - NZ0, 6, [P.purple, P.blue, P.cyan, P.pink, P.green][k]);
    }
    g.alpha(1);
    for (const c of this.cells) {
      const pos = this.cellPos(c);
      g.rect(pos.x, pos.y, CS - 1, CS - 1, (c.r + c.c) % 2 ? P.orange : P.red);
    }
    const core = this.corePos();
    const s = this.swirl;
    if (s.state === 'core') { g.glow(P.yellow, 10); g.rect(core.x - 9, core.y - 9, 18, 18, P.yellow); }
    const drawSwirl = (x, y) => {
      g.glow(P.pink, 14);
      for (let k = 0; k < 4; k++) {
        const a = this.t * 14 + (k * Math.PI) / 2;
        g.line(x, y, x + Math.cos(a) * 12, y + Math.sin(a) * 12, P.pink, 3);
      }
    };
    if (s.state === 'spin') drawSwirl(core.x, core.y);
    if (s.state === 'fly') drawSwirl(s.x, s.y);
    g.noGlow();
    // mine
    g.glow(P.red, 8);
    g.rect(this.mine.x - 3, this.mine.y - 3, 6, 6, Math.floor(this.t * 8) % 2 ? P.red : P.fg);
    g.noGlow();
    const c = this.cannon;
    if (c) {
      g.glow(P.yellow, 10);
      if (!c.fired) { g.rect(2, c.y - 8, 14, 16, P.yellow); g.rect(16, c.y - 3, 8, 6, P.yellow); }
      else g.rect(c.x - 8, c.y - 4, 16, 8, P.yellow);
      g.noGlow();
    }
    for (const sh of this.shots) g.rect(sh.x - 2, sh.y - 1, 4, 2, sh.owner.color);
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const f = Math.floor(this.t * 16) % 2;
      g.glow(p.color, 8);
      g.poly([p.x + p.face * 9, p.y, p.x - p.face * 6, p.y - (f ? 9 : 4), p.x - p.face * 2, p.y, p.x - p.face * 6, p.y + (f ? 9 : 4)], p.color);
    }
    g.noGlow();
  }
}

export default {
  id: 'hive-breaker',
  title: 'Hive Breaker',
  genre: 'Shield-chewing shooter',
  blurb: 'A hive core hides behind a living shield. Chew or shoot holes in the shield to build energy, then call your cannon and fire it at the core. Beware the swirl it spits and the mine that hunts you. Inside the shimmering zone the mine cannot touch you, but you cannot shoot either.',
  controls: 'Fly in 8 directions (the screen wraps top to bottom).  A: shoot.  B with 5 energy: call the cannon; B again: fire it.  Dodge the cannon shot!',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['....rrX.', '...rrrX.', '..rrrXy.', 'o.rrrXyy', '..rrrXy.', '...rrrX.', '....rrX.', '........'],
  // Bot: chews the shield around the core's row to build energy and open a channel, keeps clear of
  // the mine (the grey zone is safe from it), the swirl and a team-mate's cannon line, calls the
  // cannon at 5 energy and fires it when the channel lines up with where the core will be.
  bot(g, p, m) {
    const s = m.skill, core = g.corePos(), out = {};
    // where the hive (and core) will be after t seconds
    const hiveAt = (t) => { let y = g.hiveY, d = g.hiveDir; const v = 24 + g.level * 2; for (let k = 0; k < 20; k++) { const step = Math.min(t, 0.05); t -= step; y += d * v * step; if (y > 270 || y < 110) d = -d; if (t <= 0) break; } return y; };
    const relRows = (y, hy) => g.cells.filter((c) => Math.abs(g.cellPos(c).y + 4 - (g.hiveY - hy) - y) < 7);
    // 1. dangers
    const sw = g.swirl;
    if (sw.state === 'fly') {
      const rx = p.x - sw.x, ry = p.y - sw.y, v2 = sw.vx * sw.vx + sw.vy * sw.vy, t = (rx * sw.vx + ry * sw.vy) / v2;
      if (t > 0 && t < 0.6 + 0.6 * s && Math.hypot(sw.x + sw.vx * t - p.x, sw.y + sw.vy * t - p.y) < 30) return { x: 0, y: p.y > sw.y + sw.vy * t ? 1 : -1 };
    }
    const mn = g.mine, md = Math.hypot(mn.x - p.x, mn.y - p.y);
    const c = g.cannon;
    if (c && c.owner !== p && !g.diff.assist && Math.abs(c.y - p.y) < 18 && p.x > c.x - 10) return { x: 0, y: p.y >= c.y ? 1 : -1 };
    // the mine: run into the grey zone when it is on our side of us, else straight away from it
    if (g.inZone(p) && md < 60) return { x: mn.x > p.x ? -1 : 1, y: Math.sign(p.y - mn.y) || 1 };
    if (!g.inZone(p) && md < 40 + 40 * s) {
      const zx = 230 - p.x;
      if (Math.abs(zx) < 160 && Math.sign(zx) !== Math.sign(mn.x - p.x)) return { x: Math.sign(zx), y: Math.sign(p.y - mn.y) * 0.5 };
      return { x: Math.sign(p.x - mn.x) || 1, y: Math.sign(p.y - mn.y) || 1 };
    }
    // 2. my cannon: hold the line where the core will be when the shot arrives, fire when clear
    if (c && c.owner === p && !c.fired) {
      const ty = hiveAt((core.x - 8) / 520);
      const clear = !relRows(p.y, ty).some((cell) => g.cellPos(cell).x < core.x);
      const dy = ty - p.y;
      out.x = p.x < 180 || (!clear && p.face < 0) ? 1 : p.x > 200 ? -1 : 0;
      out.y = Math.abs(dy) < 2 ? 0 : Math.max(-1, Math.min(1, dy / 8));
      if (Math.abs(dy) < 3 + 3 * (1 - s) && clear) { out.b = true; out.tap = true; out.holdDir = true; }
      else if (!clear && !g.inZone(p) && Math.abs(dy) < 6 && p.face > 0) out.a = true;
      return out;
    }
    if (!c && g.energy >= 5 && md > 60 && (p.i === Math.min(...g.alive().map((q) => q.i)) || m.rnd() < 0.3)) return { b: true, tap: true };
    // 3. run from the mine: into the grey zone, or away
    // 4. chew the cell nearest the core row (front first); team-mates spread over the rows
    const want = g.hiveY + (p.i - 1.5) * 10;
    const cell = g.cells.map((cc) => ({ cc, q: g.cellPos(cc) })).sort((a, b) => (Math.abs(a.q.y + 4 - want) + a.q.x * 0.3) - (Math.abs(b.q.y + 4 - want) + b.q.x * 0.3))[0];
    if (cell) {
      const ty = cell.q.y + 4 + g.hiveDir * 6, tx = cell.q.x + 4;
      const o = Bot.to(p, tx, ty, 2);
      if (!g.inZone(p) && Math.abs(ty - p.y) < 4 && p.x < tx - 60) o.a = true;
      return o;
    }
    // no cells left: touch the core for energy while it rests
    return sw.state === 'core' ? Bot.to(p, core.x, core.y, 2) : Bot.to(p, 230, core.y, 4);
  },
  Game: HiveBreaker,
};
