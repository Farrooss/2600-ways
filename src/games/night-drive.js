// Night Drive — an endurance convoy that drives from dawn into the night. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix } from '../gfx.js';

const HOR = 118, BASE = 330, D = 70, DAY = 80;

// Split screen: a car is dropped once it is well behind every racing car, or far ahead of all of them.
const p0 = (racing, c) => racing.every((p) => c.d < p.dist - 60) || racing.every((p) => c.d > p.dist + 1300);

class NightDrive extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'DAY';
    this.showLives = false;
    // Co-op: one road for the whole convoy (one speed, distance, bends and traffic).
    // Split screen: everyone races on one shared road with shared traffic, each car at its own place
    // and speed; each player's view (p.road) is the race seen from their own car.
    this.roads = this.split ? [] : [this.newRoad(this.players)];
    if (this.split) {
      this.versusEnd = 'score'; this.lastDay = 3;
      this.cars = [];
      this.bends = [{ d: 0, c: 0 }];
      for (const p of this.players) { p.dist = 0; p.speed = 0; p.passed = 0; this.viewOf(p); }
    }
    this.newDay(1);
    this.players.forEach((p) => this.spawn(p));
  }
  newRoad(players) {
    const R = { players, speed: 0, dist: 0, curve: 0, curveTarget: 0, curveT: 3, traffic: [], passed: 0, quotaDone: false };
    for (const p of players) p.road = R;
    return R;
  }
  // Co-op code and tools read the (only) road through these.
  get speed() { return this.roads[0].speed; }
  set speed(v) { this.roads[0].speed = v; }
  get traffic() { return this.roads[0].traffic; }
  set traffic(v) { this.roads[0].traffic = v; }
  get curve() { return this.roads[0].curve; }
  get passed() { return this.roads[0].passed; }
  spawn(p) {
    if (this.split) { p.lat = this.spread(p.i, -0.6, 0.6); p.bump = 0; return; }
    const k = p.road.players.length, j = p.road.players.indexOf(p);
    p.lat = k === 1 ? 0 : -0.55 + (1.1 * j) / (k - 1); p.bump = 0;
  }
  newDay(d) {
    this.level = d;
    this.dayT = 0;
    this.quota = Math.round((26 + d * 10) * (0.6 + 0.4 * this.diff.density));
    for (const R of this.roads) { R.passed = 0; R.quotaDone = false; }
    for (const p of this.players) { p.passed = 0; p.quotaDone = false; }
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
  cx(z, R = this.roads[0]) { const s = this.scaleAt(z); return 320 + R.curve * (1 - s) * (1 - s) * 300; }
  update(dt) {
    if (this.over) return;
    this.dayT += dt;
    if (this.split) {
      this.race(dt);
      this.extra = `DAY ${this.level}/${this.lastDay}  PASS ${this.quota}  ${this.phase().toUpperCase()}`;
      if (this.dayT >= DAY) this.endSplitDay();
      return;
    }
    const R0 = this.roads[0];
    this.drive(R0, dt);
    const left = Math.max(0, this.quota - R0.passed);
    this.extra = `CARS ${left}   ${Math.round(R0.speed)} km/h   ${this.phase().toUpperCase()}`;
    if (R0.passed >= this.quota && !R0.quotaDone) { R0.quotaDone = true; this.say('QUOTA MET!', 1.2); this.sfx('power'); }
    if (this.dayT >= DAY) {
      if (R0.passed >= this.quota) { this.add(1000 * this.level); this.newDay(this.level + 1); }
      else this.end(false);
    }
  }
  // Split screen: at the end of each day, whoever passed fewer cars than the quota is out. After the
  // last day (or when one player is left and ahead) the highest score wins.
  endSplitDay() {
    for (const p of this.players) {
      if (p.out) continue;
      if (p.passed >= this.quota) this.add(1000 * this.level, p);
      else { p.out = true; p.outAt = this.t; }
    }
    if (this.level >= this.lastDay || this.players.every((p) => p.out)) { this.end(true); return; }
    this.newDay(this.level + 1);
  }
  // Split screen: the road's bends are fixed along the road, so everyone meets the same bend at the
  // same place. curveAt(d) eases between bend targets placed every 500-1400 units.
  curveAt(d) {
    const B = this.bends;
    while (B[B.length - 1].d < d + 1500) B.push({ d: B[B.length - 1].d + this.r.range(500, 1400), c: this.r() < 0.35 ? 0 : this.r.range(-1, 1) });
    let k = 0;
    while (B[k + 1].d < d) k++;
    const a = B[k], b = B[k + 1], t = (d - a.d) / (b.d - a.d), e = t * t * (3 - 2 * t);
    return a.c + (b.c - a.c) * e;
  }
  race(dt) {
    const ph = this.phase(), vmax = 300, grip = ph === 'snow' ? 0.55 : 1;
    const racing = this.players.filter((p) => !p.out);
    for (const p of this.players) {
      if (p.out) { p.speed = Math.max(0, p.speed - 120 * dt); p.dist += p.speed * dt; continue; }
      const i = p.input;
      if (i.a || i.y < -0.5) p.speed += 70 * dt; else p.speed -= 20 * dt;
      if (i.b || i.y > 0.5) p.speed -= 160 * dt;
      p.speed = clamp(p.speed, 0, vmax);
      p.dist += p.speed * dt;
      const curve = this.curveAt(p.dist);
      p.lat += i.x * 1.3 * grip * dt;
      p.lat -= curve * (p.speed / vmax) * 0.45 * dt;
      if (p.bump > 0) p.bump -= dt;
      p.lat = clamp(p.lat, -1.05, 1.05);
      if (Math.abs(p.lat) > 0.95) p.speed *= 1 - 1.5 * dt; // on the shoulder
    }
    // rival cars: the one behind runs into the one ahead
    for (const a of racing) for (const b of racing) {
      if (a === b) continue;
      const z = b.dist - a.dist;
      if (z > 0 && z < 14 && Math.abs(b.lat - a.lat) < 0.2 && a.bump <= 0) {
        a.bump = 0.6; a.speed *= 0.4; this.sfx('hit', 0.7);
      }
    }
    // shared traffic: kept topped up ahead of each racing car, out of sight of everyone
    const want = Math.round((6 + this.level) * (0.7 + 0.3 * this.diff.density));
    for (const p of racing) {
      const ahead = this.cars.filter((c) => c.d > p.dist && c.d < p.dist + 900).length;
      if (ahead >= want || this.r() > dt * 2) continue;
      const d = p.dist + 900;
      if (racing.some((q) => d - q.dist > -60 && d - q.dist < 600)) continue; // would pop up in someone's view
      this.cars.push({ d, lat: this.r.range(-0.7, 0.7), v: this.r.range(70, 160) * (0.8 + 0.2 * this.diff.speed), col: this.r.pick(['purple', 'cyan', 'orange', 'fg']), drift: this.r.range(-0.1, 0.1), behind: new Set() });
    }
    for (const c of this.cars) {
      c.d += c.v * dt;
      c.lat = clamp(c.lat + c.drift * dt, -0.75, 0.75);
      if (Math.abs(c.lat) >= 0.75) c.drift *= -1;
      for (const p of racing) {
        const z = c.d - p.dist;
        if (z < -30 && !c.behind.has(p)) { c.behind.add(p); p.passed++; this.add(20 * this.level, p); this.sfx('blip', 1.4); }
        if (z > 30 && c.behind.has(p)) { c.behind.delete(p); p.passed = Math.max(0, p.passed - 1); this.add(-20 * this.level, p); }
        if (z > -6 && z < 16 && Math.abs(c.lat - p.lat) < 0.2 && p.bump <= 0) {
          p.bump = 0.6; p.speed *= 0.25; c.d = p.dist + 26;
          this.sfx('hit', 0.6);
        }
      }
      if (racing.length && p0(racing, c)) c.gone = true;
    }
    this.cars = this.cars.filter((c) => !c.gone);
    for (const p of racing) if (p.passed >= this.quota && !p.quotaDone) { p.quotaDone = true; this.sfx('power'); }
    for (const p of this.players) this.viewOf(p);
  }
  // The race seen from p's car: traffic and rival cars at their distance (z) ahead of p.
  viewOf(p) {
    const traffic = this.cars.map((c) => ({ z: c.d - p.dist, lat: c.lat, col: c.col }));
    for (const q of this.players) if (q !== p && !q.out) traffic.push({ z: q.dist - p.dist, lat: q.lat, color: q.color, rival: true });
    p.road = { players: [p], speed: p.speed, dist: p.dist, curve: this.curveAt(p.dist), passed: p.passed,
      traffic: traffic.filter((c) => c.z > -40 && c.z < 1000) };
  }
  drive(R, dt) {
    const ph = this.phase();
    const alive = R.players;
    const gas = alive.some((p) => p.input.a || p.input.y < -0.5);
    const brake = alive.some((p) => p.input.b || p.input.y > 0.5);
    const vmax = 300;
    if (gas) R.speed += 70 * dt; else R.speed -= 20 * dt;
    if (brake) R.speed -= 160 * dt;
    R.speed = clamp(R.speed, 0, vmax);
    R.dist += R.speed * dt;
    // curves
    R.curveT -= dt;
    if (R.curveT <= 0) { R.curveTarget = this.r() < 0.35 ? 0 : this.r.range(-1, 1); R.curveT = this.r.range(3, 7); }
    R.curve += (R.curveTarget - R.curve) * Math.min(1, dt * 0.8);
    const grip = ph === 'snow' ? 0.55 : 1;
    for (const p of alive) {
      p.lat += p.input.x * 1.3 * grip * dt;
      p.lat -= R.curve * (R.speed / vmax) * 0.45 * dt;
      if (p.bump > 0) p.bump -= dt;
      p.lat = clamp(p.lat, -1.05, 1.05);
      if (Math.abs(p.lat) > 0.95) R.speed *= 1 - 1.5 * dt; // on the shoulder
    }
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j], d = b.lat - a.lat;
      if (Math.abs(d) < 0.22) { const push = (0.22 - Math.abs(d)) / 2; a.lat -= Math.sign(d || 1) * push; b.lat += Math.sign(d || 1) * push; }
    }
    // traffic
    const want = Math.round((6 + this.level) * (0.7 + 0.3 * this.diff.density) * (0.7 + 0.3 * this.crowd));
    if (R.traffic.length < want && this.r() < dt * 2) {
      R.traffic.push({ z: 900, lat: this.r.range(-0.7, 0.7), v: this.r.range(70, 160) * (0.8 + 0.2 * this.diff.speed), col: this.r.pick(['purple', 'cyan', 'orange', 'fg']), drift: this.r.range(-0.1, 0.1) });
    }
    for (const c of R.traffic) {
      c.z -= (R.speed - c.v) * dt;
      c.lat = clamp(c.lat + c.drift * dt, -0.75, 0.75);
      if (Math.abs(c.lat) >= 0.75) c.drift *= -1;
      if (c.z < -30) { c.gone = true; R.passed++; this.add(20 * this.level); this.sfx('blip', 1.4); }
      if (c.z > 1000) { c.gone = true; R.passed = Math.max(0, R.passed - 1); }
      for (const p of alive) {
        if (c.z > -6 && c.z < 16 && Math.abs(c.lat - p.lat) < 0.2 && p.bump <= 0) {
          p.bump = 0.6;
          R.speed *= 0.25;
          c.z = 26;
          this.sfx('hit', 0.6);
          this.shake = 0.2;
        }
      }
    }
    R.traffic = R.traffic.filter((c) => !c.gone);
    if (R.speed > 20 && Math.floor(this.t * 10) % 2 === 0) this.sfx('engine', 0.5 + R.speed / 250);
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score; }
  draw(g) {
    if (!this.split) { this.drawRoad(g, this.roads[0]); return; }
    const views = this.splitViews(), P = this.pal;
    for (const v of views) {
      const R = v.p.road;
      // a 640-wide view (two players) shows the 320-wide scene in the middle, with wider scenery
      this.inView(g, v, () => this.drawRoad(g, R), (v.w - 640 * v.s) / 2);
      const left = Math.max(0, this.quota - R.passed);
      g.text(left ? 'CARS ' + left : 'QUOTA MET', v.x + v.w - 6, v.y + 4, { size: 10, color: left ? P.yellow : P.green, align: 'right', bold: true });
      g.text(Math.round(R.speed) + ' km/h', v.x + 30, v.y + 4, { size: 9, color: P.fg, bold: true });
    }
    this.drawSplitFrame(g, views, (p) => (p.out ? 'OUT: MISSED THE QUOTA' : ''),
      (p) => 'P' + (p.i + 1) + '  ' + p.score + (p.out ? '  OUT' : '  (' + p.passed + '/' + this.quota + ')'));
  }
  drawRoad(g, R) {
    const P = this.pal;
    const ph = this.phase();
    const night = ph === 'night' || ph === 'fog';
    const sky = ph === 'day' ? P.blue : ph === 'snow' ? P.dim : ph === 'dusk' ? P.orange : P.bg;
    const grass = ph === 'snow' ? P.fg : night ? mix(P.bg, P.green, 0.15) : ph === 'dusk' ? mix(P.green, P.bg, 0.4) : P.green;
    const road = night ? P.bg2 : P.line;
    // scenery runs from -320 to 960, so a split-screen view wider than the scene is filled too
    g.rect(-320, 22, 1280, HOR - 22, sky);
    // mountains
    const mo = (R.dist * 0.02 + R.curve * 40) % 160;
    for (let i = -3; i < 8; i++) g.poly([i * 160 - mo, HOR, i * 160 + 60 - mo, HOR - 34, i * 160 + 120 - mo, HOR], night ? P.bg2 : mix(sky, P.bg, 0.5));
    g.rect(-320, HOR, 1280, 360 - HOR, grass);
    for (let y = HOR + 1; y < 360; y += 2) {
      const s = (y - HOR) / (BASE - HOR);
      const z = D / s - D;
      const cx = this.cx(z, R), hw = 270 * s;
      const stripe = Math.floor((z + R.dist) / 40) % 2 === 0;
      g.rect(cx - hw, y, hw * 2, 2, road);
      if (!night || stripe) g.rect(cx - hw - 6 * s, y, 6 * s, 2, stripe ? P.red : P.fg);
      if (!night || stripe) g.rect(cx + hw, y, 6 * s, 2, stripe ? P.red : P.fg);
      if (stripe && !night) g.rect(cx - 2 * s, y, 4 * s, 2, P.fg);
    }
    const sorted = [...R.traffic].sort((a, b) => b.z - a.z);
    for (const c of sorted) {
      if (c.z < -30) continue;
      if (ph === 'fog' && c.z > 160 && !c.rival) continue;
      const s = this.scaleAt(Math.max(-20, c.z)), y = this.yAt(Math.max(-20, c.z)), x = this.cx(c.z, R) + c.lat * 270 * s;
      const w = 52 * s, h = 26 * s;
      if (c.rival) {
        // a rival in split screen: their own car shape and colour, lit up even at night
        g.glow(c.color, 8);
        g.rect(x - w / 2, y - h * 0.8, w, h * 0.8, c.color);
        g.rect(x - w * 0.35, y - h * 1.25, w * 0.7, h * 0.45, c.color);
        g.noGlow();
        g.rect(x - w * 0.46, y - h * 0.1, w * 0.2, h * 0.25, P.bg); g.rect(x + w * 0.26, y - h * 0.1, w * 0.2, h * 0.25, P.bg);
      } else if (night) {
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
    if (ph === 'fog') { g.alpha(0.55); g.rect(-320, HOR - 30, 1280, 120, P.dim); g.alpha(1); }
    for (const p of R.players) {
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
    g.rect(10, this.split ? 66 : 30, 120, 6, P.bg);
    g.rect(10, this.split ? 66 : 30, 120 * (this.dayT / DAY), 6, P.yellow);
  }
}

export default {
  id: 'night-drive',
  title: 'Night Drive',
  genre: 'Endurance racer',
  blurb: 'Drive in a convoy from morning, through snow and dusk, into the night and the fog. Overtake enough cars before the day ends or the race is over. At night you only see tail lights.',
  controls: 'Anyone can press A or up for gas and B or down to brake.  Left/right: steer your own car.  Snow makes the road slippery.',
  // Split screen: one shared race seen from each car; three days, miss a day's quota and you're out.
  variants: [{ id: 'split', name: 'Split-screen race', title: 'Split screen', line: 'One race, a view from each car. Pass the day\'s quota of cars or you\'re out. Best score after three days wins.' }],
  icon: ['........', '...dd...', '..dddd..', '.dddddd.', 'dddddddd', '.r....r.', 'XXXXXXXX', 'X.XXXX.X'],
  // Bot: picks the clearest part of the road ahead, steers against the bend to hold it, and keeps
  // the gas down unless a car right ahead can't be dodged (the convoy shares one speed).
  bot(g, p, m) {
    const R = p.road;
    const near = R.traffic.filter((c) => c.z > -4 && c.z < 140 + 160 * m.skill);
    const cost = (lat) => near.reduce((s, c) => s + (Math.abs(c.lat - lat) < 0.3 ? 60 / (c.z + 20) : 0), 0)
      + R.players.filter((q) => q !== p && !q.dead).reduce((s, q) => s + (Math.abs(q.lat - lat) < 0.22 ? 0.3 : 0), 0)
      + Math.abs(lat - p.lat) * 0.4 + (Math.abs(lat) > 0.8 ? 2 : 0);
    let best = p.lat, bc = cost(p.lat);
    for (let lat = -0.85; lat <= 0.851; lat += 0.05) { const c = cost(lat); if (c < bc) { bc = c; best = lat; } }
    const grip = g.phase() === 'snow' ? 0.55 : 1;
    const hold = (R.curve * (R.speed / 300) * 0.45) / (1.3 * grip);
    const x = (best - p.lat) * 6 + hold;
    const stuck = near.some((c) => c.z < 50 && Math.abs(c.lat - p.lat) < 0.24) && bc > 1;
    return { x: Math.abs(x) < 0.08 ? 0 : x, a: !stuck };
  },
  Game: NightDrive,
};
