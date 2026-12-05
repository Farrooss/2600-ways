// Night Drive — an endurance convoy that drives from dawn into the night. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix } from '../gfx.js';

const HOR = 118, BASE = 330, D = 70, DAY = 80;

class NightDrive extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'DAY';
    this.showLives = false;
    this.speed = 0;
    this.dist = 0;
    this.curve = 0;
    this.curveTarget = 0;
    this.curveT = 3;
    this.traffic = [];
    this.newDay(1);
    this.players.forEach((p) => this.spawn(p));
  }
  spawn(p) { p.lat = this.n === 1 ? 0 : -0.55 + (1.1 * p.i) / (this.n - 1); p.bump = 0; }
  newDay(d) {
    this.level = d;
    this.dayT = 0;
    this.quota = Math.round((26 + d * 10) * (0.6 + 0.4 * this.diff.density));
    this.passed = 0;
    this.say('DAY ' + d + ' — PASS ' + this.quota + ' CARS', 2);
  }
  phase() {
    const f = this.dayT / DAY;
    if (f < 0.38) return 'day';
    if (f < 0.52) return 'snow';
    if (f < 0.62) return 'dusk';
    if (f < 0.88) return 'night';
    return 'fog';
  }
  yAt(z) { return HOR + (BASE - HOR) * (D / (z + D)); }
  scaleAt(z) { return D / (z + D); }
  cx(z) { const s = this.scaleAt(z); return 320 + this.curve * (1 - s) * (1 - s) * 300; }
  update(dt) {
    if (this.over) return;
    this.dayT += dt;
    const ph = this.phase();
    const alive = this.players;
    const gas = alive.some((p) => p.input.a || p.input.y < -0.5);
    const brake = alive.some((p) => p.input.b || p.input.y > 0.5);
    const vmax = 300;
    if (gas) this.speed += 70 * dt; else this.speed -= 20 * dt;
    if (brake) this.speed -= 160 * dt;
    this.speed = clamp(this.speed, 0, vmax);
    this.dist += this.speed * dt;
    // curves
    this.curveT -= dt;
    if (this.curveT <= 0) { this.curveTarget = this.r() < 0.35 ? 0 : this.r.range(-1, 1); this.curveT = this.r.range(3, 7); }
    this.curve += (this.curveTarget - this.curve) * Math.min(1, dt * 0.8);
    const grip = ph === 'snow' ? 0.55 : 1;
    for (const p of alive) {
      p.lat += p.input.x * 1.3 * grip * dt;
      p.lat -= this.curve * (this.speed / vmax) * 0.45 * dt;
      if (p.bump > 0) p.bump -= dt;
      p.lat = clamp(p.lat, -1.05, 1.05);
      if (Math.abs(p.lat) > 0.95) this.speed *= 1 - 1.5 * dt; // on the shoulder
    }
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j], d = b.lat - a.lat;
      if (Math.abs(d) < 0.22) { const push = (0.22 - Math.abs(d)) / 2; a.lat -= Math.sign(d || 1) * push; b.lat += Math.sign(d || 1) * push; }
    }
    // traffic
    const want = Math.round((6 + this.level) * (0.7 + 0.3 * this.diff.density) * (0.7 + 0.3 * this.crowd));
    if (this.traffic.length < want && this.r() < dt * 2) {
      this.traffic.push({ z: 900, lat: this.r.range(-0.7, 0.7), v: this.r.range(70, 160) * (0.8 + 0.2 * this.diff.speed), col: this.r.pick(['purple', 'cyan', 'orange', 'pink', 'fg']), drift: this.r.range(-0.1, 0.1) });
    }
    for (const c of this.traffic) {
      c.z -= (this.speed - c.v) * dt;
      c.lat = clamp(c.lat + c.drift * dt, -0.75, 0.75);
      if (Math.abs(c.lat) >= 0.75) c.drift *= -1;
      if (c.z < -30) { c.gone = true; this.passed++; this.add(20 * this.level); this.sfx('blip', 1.4); }
      if (c.z > 1000) { c.gone = true; this.passed = Math.max(0, this.passed - 1); }
      for (const p of alive) {
        if (c.z > -6 && c.z < 16 && Math.abs(c.lat - p.lat) < 0.2 && p.bump <= 0) {
          p.bump = 0.6;
          this.speed *= 0.25;
          c.z = 26;
          this.sfx('hit', 0.6);
          this.shake = 0.2;
        }
      }
    }
    this.traffic = this.traffic.filter((c) => !c.gone);
    if (this.speed > 20 && Math.floor(this.t * 10) % 2 === 0) this.sfx('engine', 0.5 + this.speed / 250);
    const left = Math.max(0, this.quota - this.passed);
    this.extra = `CARS ${left}   ${Math.round(this.speed)} km/h   ${ph.toUpperCase()}`;
    if (this.passed >= this.quota && !this.quotaDone) { this.quotaDone = true; this.say('QUOTA MET!', 1.2); this.sfx('power'); }
    if (this.dayT >= DAY) {
      if (this.passed >= this.quota) { this.add(1000 * this.level); this.quotaDone = false; this.newDay(this.level + 1); }
      else this.end(false);
    }
  }
  draw(g) {
    const P = this.pal;
    const ph = this.phase();
    const night = ph === 'night' || ph === 'fog';
    const sky = ph === 'day' ? P.blue : ph === 'snow' ? P.dim : ph === 'dusk' ? P.orange : P.bg;
    const grass = ph === 'snow' ? P.fg : night ? mix(P.bg, P.green, 0.15) : ph === 'dusk' ? mix(P.green, P.bg, 0.4) : P.green;
    const road = night ? P.bg2 : P.line;
    g.rect(0, 22, 640, HOR - 22, sky);
    // mountains
    const mo = (this.dist * 0.02 + this.curve * 40) % 160;
    for (let i = -1; i < 6; i++) g.poly([i * 160 - mo, HOR, i * 160 + 60 - mo, HOR - 34, i * 160 + 120 - mo, HOR], night ? P.bg2 : mix(sky, P.bg, 0.5));
    g.rect(0, HOR, 640, 360 - HOR, grass);
    for (let y = HOR + 1; y < 360; y += 2) {
      const s = (y - HOR) / (BASE - HOR);
      const z = D / s - D;
      const cx = this.cx(z), hw = 270 * s;
      const stripe = Math.floor((z + this.dist) / 40) % 2 === 0;
      g.rect(cx - hw, y, hw * 2, 2, road);
      if (!night || stripe) g.rect(cx - hw - 6 * s, y, 6 * s, 2, stripe ? P.red : P.fg);
      if (!night || stripe) g.rect(cx + hw, y, 6 * s, 2, stripe ? P.red : P.fg);
      if (stripe && !night) g.rect(cx - 2 * s, y, 4 * s, 2, P.fg);
    }
    const sorted = [...this.traffic].sort((a, b) => b.z - a.z);
    for (const c of sorted) {
      if (c.z < -30) continue;
      if (ph === 'fog' && c.z > 160) continue;
      const s = this.scaleAt(Math.max(-20, c.z)), y = this.yAt(Math.max(-20, c.z)), x = this.cx(c.z) + c.lat * 270 * s;
      const w = 52 * s, h = 26 * s;
      if (night) {
        g.glow(P.red, 6);
        g.rect(x - w / 2, y - h / 2, w * 0.25, h * 0.3, P.red);
        g.rect(x + w / 4, y - h / 2, w * 0.25, h * 0.3, P.red);
        g.noGlow();
      } else {
        g.rect(x - w / 2, y - h, w, h, P[c.col]);
        g.rect(x - w / 2 + w * 0.15, y - h * 1.35, w * 0.7, h * 0.4, P[c.col]);
        g.rect(x - w / 2, y - h * 0.2, w * 0.25, h * 0.25, P.bg);
        g.rect(x + w / 4, y - h * 0.2, w * 0.25, h * 0.25, P.bg);
      }
    }
    if (ph === 'fog') { g.alpha(0.55); g.rect(0, HOR - 30, 640, 120, P.dim); g.alpha(1); }
    for (const p of this.players) {
      const x = 320 + p.lat * 270, y = BASE + 10;
      const sh = p.bump > 0 ? Math.sin(this.t * 60) * 3 : 0;
      g.glow(p.color, 10);
      g.rect(x - 26 + sh, y - 18, 52, 20, p.color);
      g.rect(x - 18 + sh, y - 28, 36, 11, p.color);
      g.noGlow();
      g.rect(x - 24 + sh, y - 2, 10, 6, P.bg); g.rect(x + 14 + sh, y - 2, 10, 6, P.bg);
      if (night) { g.alpha(0.18); g.poly([x - 16, y - 18, x - 70, HOR + 60, x + 70, HOR + 60, x + 16, y - 18], P.yellow); g.alpha(1); }
    }
    // day progress
    g.rect(10, 30, 120, 6, P.bg);
    g.rect(10, 30, 120 * (this.dayT / DAY), 6, P.yellow);
  }
}

export default {
  id: 'night-drive',
  title: 'Night Drive',
  genre: 'Endurance racer',
  blurb: 'Drive in a convoy from morning, through snow and dusk, into the night and the fog. Overtake enough cars before the day ends or the race is over. At night you only see tail lights.',
  controls: 'Anyone can press A or up for gas and B or down to brake.  Left/right: steer your own car.  Snow makes the road slippery.',
  icon: ['........', '...dd...', '..dddd..', '.dddddd.', 'dddddddd', '.r....r.', 'XXXXXXXX', 'X.XXXX.X'],
  // Bot: picks the clearest part of the road ahead, steers against the bend to hold it, and keeps
  // the gas down unless a car right ahead can't be dodged (the convoy shares one speed).
  bot(g, p, m) {
    const near = g.traffic.filter((c) => c.z > -4 && c.z < 140 + 160 * m.skill);
    const cost = (lat) => near.reduce((s, c) => s + (Math.abs(c.lat - lat) < 0.3 ? 60 / (c.z + 20) : 0), 0)
      + g.players.filter((q) => q !== p && !q.dead).reduce((s, q) => s + (Math.abs(q.lat - lat) < 0.22 ? 0.3 : 0), 0)
      + Math.abs(lat - p.lat) * 0.4 + (Math.abs(lat) > 0.8 ? 2 : 0);
    let best = p.lat, bc = cost(p.lat);
    for (let lat = -0.85; lat <= 0.851; lat += 0.05) { const c = cost(lat); if (c < bc) { bc = c; best = lat; } }
    const grip = g.phase() === 'snow' ? 0.55 : 1;
    const hold = (g.curve * (g.speed / 300) * 0.45) / (1.3 * grip);
    const x = (best - p.lat) * 6 + hold;
    const stuck = near.some((c) => c.z < 50 && Math.abs(c.lat - p.lat) < 0.24) && bc > 1;
    return { x: Math.abs(x) < 0.08 ? 0 : x, a: !stuck };
  },
  Game: NightDrive,
};
