// Apex Grand Prix — a top-down side-scrolling race through traffic, oil and bridges. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';

const TOPY = 64, BOTY = 336;
const CP = 3000;

class ApexGP extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'RACE';
    this.showLives = false;
    this.newRace(1);
  }
  newRace(w) {
    this.level = w;
    this.length = 12000 + 2500 * w;
    this.time = 32 - Math.min(8, w);
    this.cam = 0;
    this.nextCP = CP;
    this.traffic = [];
    this.oil = [];
    this.bridges = [];
    for (let x = 2000; x < this.length - 800; x += this.r.range(1800, 3200)) this.bridges.push({ x, w: this.r.range(300, 600), top: this.r.pick([120, 150]), bot: this.r.pick([250, 280]) });
    for (let x = 1200; x < this.length; x += this.r.range(500, 1200) / this.diff.density) if (!this.bridgeAt(x)) this.oil.push({ x, y: this.r.range(TOPY + 20, BOTY - 20) });
    this.spawnX = 700;
    for (const p of this.players) p.wx = NaN;
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); }
    this.say('RACE ' + w + ' — GREEN LIGHT!', 1.5);
  }
  spawn(p) {
    const lead = this.players.find((q) => q !== p && !q.dead && Number.isFinite(q.wx) && q.wx > this.cam);
    p.wx = lead ? Math.max(this.cam + 60, lead.wx - 40) : this.cam + 60 + p.i * 6;
    p.y = this.spread(p.i, 120, 280);
    p.v = 0; p.stun = 0; p.spin = 0;
  }
  bridgeAt(x) { return this.bridges.find((b) => x > b.x && x < b.x + b.w); }
  bounds(x) {
    const b = this.bridgeAt(x);
    return b ? [b.top, b.bot] : [TOPY, BOTY];
  }
  update(dt) {
    if (this.over) return;
    this.time -= dt;
    if (this.time <= 0) { this.time = 0; this.end(false); return; }
    const vmax = 330 * (0.85 + 0.15 * this.diff.speed);
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input;
      if (p.stun > 0) { p.stun -= dt; p.v *= 1 - 3 * dt; p.spin += dt * 20; }
      else {
        const gas = i.a || i.x > 0.3, brake = i.b || i.x < -0.3;
        if (gas) p.v += 260 * dt; else p.v -= 60 * dt;
        if (brake) p.v -= 400 * dt;
        p.v = clamp(p.v, 0, vmax);
        p.y += i.y * (110 + p.v * 0.35) * dt;
        p.spin = 0;
      }
      p.wx += p.v * dt;
      const [t, b] = this.bounds(p.wx + 14);
      if (p.y < t + 8 || p.y > b - 8) {
        if (this.bridgeAt(p.wx + 14) && p.stun <= 0) this.crash(p);
        p.y = clamp(p.y, t + 8, b - 8);
      }
      for (const o of this.oil) if (Math.abs(o.x - p.wx) < 20 && Math.abs(o.y - p.y) < 12 && p.stun <= 0) { p.stun = 0.6; p.y += this.r.range(-20, 20); this.sfx('splash'); }
      for (const c of this.traffic) {
        if (Math.abs(c.wx - p.wx) < 28 && Math.abs(c.y - p.y) < 14 && p.stun <= 0) {
          this.crash(p);
          c.wx += 20;
        }
        if (!c.passed?.has(p.i) && p.wx > c.wx + 30) { (c.passed ||= new Set()).add(p.i); this.add(50); }
      }
      if (p.v > 30 && Math.floor(this.t * 12) % 3 === 0) this.sfx('engine', 0.6 + p.v / 300);
    }
    const alive = this.alive();
    if (alive.length) {
      const lead = Math.max(...alive.map((p) => p.wx));
      this.cam = Math.max(this.cam, lead - 420);
      for (const p of alive) if (p.wx < this.cam + 24) { p.wx = this.cam + 24; p.v = Math.max(p.v, 120); }
      const last = Math.min(...alive.map((p) => p.wx));
      if (lead > this.nextCP && this.nextCP < this.length) {
        this.nextCP += CP;
        this.time += 14 + (this.diff.assist ? 6 : 0);
        this.say('CHECKPOINT +TIME', 1);
        this.sfx('power');
      }
      if (last > this.length) {
        this.add(Math.floor(this.time) * 100 + 2000 * this.level);
        this.sfx('win');
        this.newRace(this.level + 1);
        return;
      }
    }
    // traffic
    while (this.spawnX < this.cam + 900) {
      this.spawnX += this.r.range(140, 320) / (this.diff.density * (0.7 + 0.3 * this.crowd));
      if (this.spawnX > this.length) break;
      const [t, b] = this.bounds(this.spawnX);
      this.traffic.push({ wx: this.spawnX, y: this.r.range(t + 14, b - 14), v: this.r.range(90, 200), kind: this.r.int(0, 2) });
    }
    for (const c of this.traffic) {
      c.wx += c.v * dt;
      const [t, b] = this.bounds(c.wx);
      c.y = clamp(c.y, t + 12, b - 12);
    }
    this.traffic = this.traffic.filter((c) => c.wx > this.cam - 100);
    this.extra = `TIME ${Math.ceil(this.time)}   ${Math.min(100, Math.floor((Math.max(...this.players.map((p) => p.wx)) / this.length) * 100))}%`;
  }
  crash(p) {
    p.stun = 0.9; p.v *= 0.2;
    this.sfx('hit', 0.5);
    this.shake = 0.2;
    this.burst(p.wx - this.cam, p.y, this.pal.orange, 10);
  }
  drawCar(g, x, y, col, P, spin = 0) {
    g.save();
    g.translate(x, y);
    if (spin) g.rotate(spin);
    g.rect(-14, -8, 28, 16, col);
    g.rect(-4, -6, 8, 12, P.bg);
    g.rect(-12, -11, 7, 3, P.fg); g.rect(6, -11, 7, 3, P.fg);
    g.rect(-12, 8, 7, 3, P.fg); g.rect(6, 8, 7, 3, P.fg);
    g.restore();
  }
  draw(g) {
    const P = this.pal;
    g.rect(0, 22, 640, 338, P.green);
    g.rect(0, TOPY, 640, BOTY - TOPY, P.line);
    // lane marks
    for (let x = -((this.cam) % 60); x < 640; x += 60) for (const y of [132, 200, 268]) g.rect(x, y, 26, 2, P.dim);
    for (const b of this.bridges) {
      const x = b.x - this.cam;
      if (x > 700 || x + b.w < -20) continue;
      g.rect(x, TOPY, b.w, b.top - TOPY, P.blue);
      g.rect(x, b.bot, b.w, BOTY - b.bot, P.blue);
      g.rect(x, b.top - 4, b.w, 4, P.fg);
      g.rect(x, b.bot, b.w, 4, P.fg);
    }
    for (let k = CP; k < this.length; k += CP) {
      const x = k - this.cam;
      if (x > -10 && x < 650) g.rect(x, TOPY, 4, BOTY - TOPY, P.yellow);
    }
    const fx = this.length - this.cam;
    if (fx > -20 && fx < 660) for (let j = 0; j < 17; j++) g.rect(fx, TOPY + j * 16, 8, 8, j % 2 ? P.fg : P.bg), g.rect(fx + 8, TOPY + j * 16 + 8, 8, 8, j % 2 ? P.fg : P.bg);
    for (const o of this.oil) { const x = o.x - this.cam; if (x > -30 && x < 670) g.circle(x, o.y, 12, P.bg); }
    const tc = [P.purple, P.cyan, P.orange];
    for (const c of this.traffic) { const x = c.wx - this.cam; if (x > -40 && x < 680) this.drawCar(g, x, c.y, tc[c.kind], P); }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      g.glow(p.color, 8);
      this.drawCar(g, p.wx - this.cam, p.y, p.color, P, p.spin);
      g.noGlow();
    }
    this.players.forEach((p, i) => {
      g.text('P' + (i + 1) + ' ' + Math.round(p.v) + ' km/h', 10 + i * 120, 342, { size: 9, color: p.color, bold: true });
    });
  }
}

export default {
  id: 'apex-gp',
  title: 'Apex Grand Prix',
  genre: 'Overhead racer',
  blurb: 'Race flat out along a side-scrolling circuit full of slower traffic, oil slicks and narrow bridges. Reach the next checkpoint before the clock runs out. The team only finishes when the last car crosses the line.',
  controls: 'A or right: gas.  B or left: brake.  Up/down: steer.  Crashing costs time; oil spins you.',
  icon: ['........', '.oo..oo.', 'XXXXXXXX', 'XXo..XXX', 'XXXXXXXX', '.oo..oo.', '........', 'y.y.y.y.'],
  // Bot: flat out, picking the line through the next stretch with the fewest cars and oil slicks
  // in it (and inside the bridge rails), and braking only when every line ahead is blocked.
  bot(g, p, m) {
    if (p.stun > 0) return {};
    const reach = 80 + p.v * (0.4 + 0.5 * m.skill);
    let lo = -1e9, hi = 1e9;
    for (let x = p.wx; x < p.wx + reach; x += 20) { const [t, b] = g.bounds(x + 14); lo = Math.max(lo, t + 16); hi = Math.min(hi, b - 16); }
    if (lo > hi) { const [t, b] = g.bounds(p.wx + 14); lo = t + 12; hi = b - 12; }
    const hits = [];
    for (const c of g.traffic) {
      const gap = c.wx - p.wx, rel = Math.max(20, p.v - c.v);
      if (gap > -30 && gap < reach) hits.push({ y: c.y, w: 22, t: Math.max(0, gap) / rel });
    }
    for (const o of g.oil) { const gap = o.x - p.wx; if (gap > -20 && gap < reach) hits.push({ y: o.y, w: 18, t: Math.max(0, gap) / Math.max(40, p.v) }); }
    const cost = (y) => hits.reduce((s, h) => s + (Math.abs(h.y - y) < h.w ? 3 / (0.3 + h.t) : 0), 0) + Math.abs(y - p.y) * 0.004;
    let best = Math.max(lo, Math.min(hi, p.y)), bc = cost(best);
    for (let y = lo; y <= hi; y += 6) { const c = cost(y) + (Math.abs(y - p.y) / 160); if (c < bc) { bc = c; best = y; } }
    if (!m.ty || Math.abs(m.ty - best) > 10 || m.rnd() < 0.2) m.ty = best;
    const dy = m.ty - p.y;
    const blocked = hits.some((h) => h.t < 0.6 && Math.abs(h.y - p.y) < h.w) && bc > 4;
    return { a: !blocked, b: blocked && p.v > 140, y: Math.abs(dy) < 3 ? 0 : Math.max(-1, Math.min(1, dy / 14)) };
  },
  Game: ApexGP,
};
