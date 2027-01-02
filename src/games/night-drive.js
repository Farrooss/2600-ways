// Night Drive — an endurance convoy that drives from dawn into the night. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix, shade, playerGap } from '../gfx.js';

const HOR = 118, BASE = 330, D = 70, DAY = 80, CO_OP_DAYS = 5;
const POST = 60, RUN = 14; // roadside posts: one every POST along the road, in runs of RUN slots

// Road cars' body colour for a palette: the first of purple, pink, fg (then muted versions of them)
// that is far from every player colour, or the furthest one. Traffic must never look like a player.
const trafficBody = (P) => {
  const c = ['purple', 'pink', 'fg'].map((k) => P[k]);
  c.push(...c.map((v) => mix(v, P.dim, 0.4)));
  return c.find((v) => playerGap(P, v) >= 30) || c.reduce((a, b) => (playerGap(P, b) > playerGap(P, a) ? b : a));
};

// Split screen: a car is dropped once it is well behind every racing car, or far ahead of all of them.
const p0 = (racing, c) => racing.every((p) => c.d < p.dist - 60) || racing.every((p) => c.d > p.dist + 1300);

// Crashes are checked against the shapes the cars are drawn with, so two cars crash only when they
// touch on screen. A shape is a list of [x0, y0, x1, y1] boxes in the 640x360 scene, which every
// screen size just scales. These follow drawPlayerCar() and drawRoadCar(): keep them
// in step when the drawings change.
// A player's car (scale s, standing at x, y): body with outline and tyres, cabin, rear wing. At
// night it is drawn without the outline.
const playerShape = (x, y, s, night) => night
  ? [[x - 26 * s, y - 18 * s, x + 26 * s, y + 2 * s], [x - 18 * s, y - 28 * s, x + 18 * s, y - 17 * s], [x - 28 * s, y - 33 * s, x + 28 * s, y - 31 * s]]
  : [[x - 28 * s, y - 20 * s, x + 28 * s, y + 5 * s], [x - 18 * s, y - 28 * s, x + 18 * s, y - 17 * s], [x - 29 * s, y - 34 * s, x + 29 * s, y - 30 * s]];
// A road car (car width w, height h at x, y): body with outline and two tyres by day, only its two
// tail lights at night.
const roadCarShape = (x, y, w, h, night) => {
  if (night) return [[x - w / 2, y - h / 2, x - w / 4, y - h * 0.2], [x + w / 4, y - h / 2, x + w / 2, y - h * 0.2]];
  const bw = w * 0.84, top = y - h * 1.55, o = w > 8 ? 1 : 0;
  return [[x - bw / 2 - o, top - o, x + bw / 2 + o, y + o], [x - w * 0.4, y - h * 0.2, x - w * 0.2, y + h * 0.05], [x + w * 0.2, y - h * 0.2, x + w * 0.4, y + h * 0.05]];
};
// Do two shapes overlap anywhere, by more than a sliver (half a pixel) each way?
const touching = (A, B) => A.some((a) => B.some((b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5));

class NightDrive extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'DAY';
    this.showLives = false;
    // a trip of a set number of days (shown as DAY 1/5): co-op wins by meeting the last day's quota,
    // split screen is scored after the last day
    this.lastDay = this.split ? 3 : CO_OP_DAYS;
    this.lastLevel = this.lastDay;
    // Co-op: one road for the whole convoy (one speed, distance, bends and traffic).
    // Split screen: everyone races on one shared road with shared traffic, each car at its own place
    // and speed; each player's view (p.road) is the race seen from their own car.
    this.roads = this.split ? [] : [this.newRoad(this.players)];
    if (this.split) {
      this.versusEnd = 'score';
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
  // Where a car is drawn: its own car at the bottom of a view, and a car (road car or a rival in
  // split screen) at distance z ahead on road R, as drawRoad() places them.
  ownShape(p, night) { return playerShape(320 + p.lat * 270, BASE + 10, 1, night); }
  shapeAt(z, lat, R, night, rival) {
    const zc = Math.max(-20, z), s = this.scaleAt(zc), y = this.yAt(zc), x = this.cx(z, R) + lat * 270 * s;
    return rival ? playerShape(x, y + 2 * s, s, night) : roadCarShape(x, y, 52 * s, 26 * s, night);
  }
  // Does car p touch a car at distance z ahead (lane lat) on road R? Cars far ahead can't, so
  // only near ones are measured. A car more than a few steps behind p (z <= -6, its back below
  // p's back on screen) is one p has already passed: it only overlaps p's car on screen because
  // nearer cars are drawn bigger, so it doesn't count.
  hits(p, z, lat, R, night, rival = false) {
    return z > -6 && z < 60 && touching(this.ownShape(p, night), this.shapeAt(z, lat, R, night, rival));
  }
  update(dt) {
    if (this.over) return;
    this.dayT += dt;
    if (this.split) {
      this.race(dt);
      this.extra = `PASS ${this.quota}  ${this.phase().toUpperCase()}`;
      if (this.dayT >= DAY) this.endSplitDay();
      return;
    }
    const R0 = this.roads[0];
    this.drive(R0, dt);
    const left = Math.max(0, this.quota - R0.passed);
    this.extra = `CARS ${left}   ${Math.round(R0.speed)} km/h   ${this.phase().toUpperCase()}`;
    if (R0.passed >= this.quota && !R0.quotaDone) { R0.quotaDone = true; this.say('QUOTA MET!', 1.2); this.sfx('power'); }
    if (this.dayT >= DAY) {
      if (R0.passed >= this.quota) {
        this.add(1000 * this.level);
        if (this.level >= this.lastDay) { this.end(true); return; }
        this.newDay(this.level + 1);
      }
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
    const ph = this.phase(), vmax = 300, grip = ph === 'snow' ? 0.55 : 1, night = ph === 'night' || ph === 'fog';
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
    // each racing car's view of the road this frame (only its bend matters for where cars are drawn)
    const view = new Map(racing.map((p) => [p, { curve: this.curveAt(p.dist) }]));
    // rival cars: the one behind runs into the one ahead, when they touch in its view
    for (const a of racing) for (const b of racing) {
      if (a === b) continue;
      const z = b.dist - a.dist;
      if (z > 0 && a.bump <= 0 && this.hits(a, z, b.lat, view.get(a), night, true)) {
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
      this.cars.push({ d, lat: this.r.range(-0.7, 0.7), v: this.r.range(70, 160) * (0.8 + 0.2 * this.diff.speed), col: this.r.pick(['purple', 'pink', 'silver', 'fg']), drift: this.r.range(-0.1, 0.1), behind: new Set() });
    }
    for (const c of this.cars) {
      c.d += c.v * dt;
      c.lat = clamp(c.lat + c.drift * dt, -0.75, 0.75);
      if (Math.abs(c.lat) >= 0.75) c.drift *= -1;
      for (const p of racing) {
        const z = c.d - p.dist;
        if (z < -30 && !c.behind.has(p)) { c.behind.add(p); p.passed++; this.add(20 * this.level, p); this.sfx('blip', 1.4); }
        if (z > 30 && c.behind.has(p)) { c.behind.delete(p); p.passed = Math.max(0, p.passed - 1); this.add(-20 * this.level, p); }
        if (p.bump <= 0 && this.hits(p, z, c.lat, view.get(p), night)) {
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
    const ph = this.phase(), night = ph === 'night' || ph === 'fog';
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
      R.traffic.push({ z: 900, lat: this.r.range(-0.7, 0.7), v: this.r.range(70, 160) * (0.8 + 0.2 * this.diff.speed), col: this.r.pick(['purple', 'pink', 'silver', 'fg']), drift: this.r.range(-0.1, 0.1) });
    }
    for (const c of R.traffic) {
      c.z -= (R.speed - c.v) * dt;
      c.lat = clamp(c.lat + c.drift * dt, -0.75, 0.75);
      if (Math.abs(c.lat) >= 0.75) c.drift *= -1;
      if (c.z < -30) { c.gone = true; R.passed++; this.add(20 * this.level); this.sfx('blip', 1.4); }
      if (c.z > 1000) { c.gone = true; R.passed = Math.max(0, R.passed - 1); }
      for (const p of alive) {
        if (p.bump <= 0 && this.hits(p, c.z, c.lat, R, night)) {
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
      const C = this.cols(P), bw = Math.min(80, v.w / 4);
      g.rect(v.x + 5, v.y + 17, bw + 2, 5, C.dark); g.rect(v.x + 6, v.y + 18, bw * (this.dayT / DAY), 3, P.yellow);
    }
    this.drawSplitFrame(g, views, (p) => (p.out ? 'OUT: MISSED THE QUOTA' : ''),
      (p) => 'P' + (p.i + 1) + '  ' + p.score + (p.out ? '  OUT' : '  (' + p.passed + '/' + this.quota + ')'));
  }
  // Colours for this palette, worked out once per theme. Road cars share one body colour per theme,
  // trafficBody() (far from every player colour), in two shades, so traffic
  // never looks like a player (Nord and Rose Pine pinks are close to P2's red; Tokyo Night and Kanagawa
  // purple to P1's blue). Their tail lights are a darker red than P2's car.
  cols(P) {
    if (this._colsFor === P) return this._cols;
    const light = P.mode === 'light', dark = light ? P.fg : P.bg;
    this._colsFor = P;
    const body = trafficBody(P);
    const pale = mix(body, P.fg, light ? 0.25 : 0.35);
    // night ground and road: the theme's dark colours; a light theme uses its dark text colour,
    // darkened further, so night is dark there too
    const nb = light ? shade(P.fg, 0.42) : P.bg, nb2 = light ? shade(P.fg, 0.68) : P.bg2;
    // c.col (picked when a car spawns) only chooses the shade
    const car = { purple: body, pink: pale, silver: body, fg: pale };
    const roof = {}, glass = {};
    for (const k in car) { roof[k] = mix(car[k], dark, 0.25); glass[k] = mix(car[k], dark, 0.6); }
    return (this._cols = {
      light, dark, car, roof, glass, nb, nb2,
      tail: mix(P.red, P.bg, 0.35), kerb: mix(P.red, P.bg, 0.3), snow: light ? P.bg : P.fg,
      moon: light ? P.bg : P.fg, star: light ? P.bg : P.fg, flake: light ? P.dim : P.fg,
      beam: mix(P.yellow, P.fg, light ? 0.2 : 0.5), post: light ? P.bg : P.fg,
      sun: light ? mix(P.yellow, P.bg, 0.3) : mix(P.yellow, P.fg, 0.35), duskSun: mix(P.orange, P.red, 0.4),
      sky: {
        // on the light theme a pale, soft blue (the full palette blue is far too strong as a sky)
        day: light ? [mix(P.blue, P.bg, 0.55), mix(P.blue, P.bg, 0.86)] : [mix(P.blue, dark, 0.3), mix(P.blue, P.fg, 0.4)],
        snow: [P.dim, mix(P.dim, P.fg, 0.45)],
        dusk: [mix(P.purple, P.bg, 0.45), P.orange],
        night: [nb, mix(nb, P.purple, 0.22)],
        fog: [nb, mix(nb, P.dim, 0.4)],
      },
      grass: {
        day: [mix(P.green, P.bg, 0.45), mix(P.green, P.bg, 0.55)],
        snow: [light ? P.bg : P.fg, mix(light ? P.bg : P.fg, P.dim, 0.18)],
        dusk: [mix(P.green, P.bg, 0.6), mix(P.green, P.bg, 0.68)],
        night: [mix(nb, P.green, 0.15), mix(nb, P.green, 0.1)],
        fog: [mix(nb, P.green, 0.15), mix(nb, P.green, 0.1)],
      },
    });
  }
  // A player's car from behind (scale s): low body, cabin, rear wing, plate and tail lights.
  // At night (and in fog) it's dark like every other car: a faint body, glowing red tail lights and
  // only the number plate lit in the player's colour, so each person can still find their own car.
  drawPlayerCar(g, x, y, s, col, C, P, glow = 10, night = false) {
    const d = C.dark;
    if (night) {
      const body = mix(col, C.nb2, 0.87), wing = mix(col, C.nb2, 0.78);
      g.rect(x - 26 * s, y - 18 * s, 52 * s, 20 * s, body);
      g.rect(x - 18 * s, y - 28 * s, 36 * s, 11 * s, body);
      g.rect(x - 28 * s, y - 33 * s, 56 * s, 2 * s, wing);
      g.glow(C.tail, 6);
      g.rect(x - 24 * s, y - 15 * s, 13 * s, 6 * s, C.tail); g.rect(x + 11 * s, y - 15 * s, 13 * s, 6 * s, C.tail);
      g.glow(col, 6);
      g.rect(x - 5 * s, y - 8 * s, 10 * s, 3 * s, col); // plate
      g.noGlow();
      return;
    }
    g.rect(x - 28 * s, y - 20 * s, 56 * s, 25 * s, d); // outline, so the car stands out on any ground
    g.glow(col, glow);
    g.rect(x - 26 * s, y - 18 * s, 52 * s, 20 * s, col);
    g.rect(x - 18 * s, y - 28 * s, 36 * s, 11 * s, col);
    g.noGlow();
    g.rect(x - 14 * s, y - 26 * s, 28 * s, 7 * s, mix(col, d, 0.6));
    g.rect(x - 29 * s, y - 34 * s, 58 * s, 4 * s, d); g.rect(x - 28 * s, y - 33 * s, 56 * s, 2 * s, col); // wing
    g.rect(x - 15 * s, y - 31 * s, 3 * s, 4 * s, d); g.rect(x + 12 * s, y - 31 * s, 3 * s, 4 * s, d);
    g.rect(x - 23 * s, y - 14 * s, 11 * s, 4 * s, P.fg); g.rect(x + 12 * s, y - 14 * s, 11 * s, 4 * s, P.fg);
    g.rect(x - 6 * s, y - 9 * s, 12 * s, 5 * s, d); g.rect(x - 5 * s, y - 8 * s, 10 * s, 3 * s, P.fg); // plate
    g.rect(x - 24 * s, y - 2 * s, 10 * s, 6 * s, d); g.rect(x + 14 * s, y - 2 * s, 10 * s, 6 * s, d); // tyres
  }
  // A car ahead on road R (c.z away): a rival in split screen, or a road car. Its shape for crashes
  // is shapeAt().
  drawRoadCar(g, c, R, night, C, P) {
    const s = this.scaleAt(Math.max(-20, c.z)), y = this.yAt(Math.max(-20, c.z)), x = this.cx(c.z, R) + c.lat * 270 * s;
    const w = 52 * s, h = 26 * s;
    if (c.rival) {
      // a rival in split screen: a player's car in their own colour (at night only lights and plate)
      this.drawPlayerCar(g, x, y + 2 * s, s, c.color, C, P, 8, night);
    } else if (night) {
      g.glow(C.tail, 6);
      g.rect(x - w / 2, y - h / 2, w * 0.25, h * 0.3, C.tail);
      g.rect(x + w / 4, y - h / 2, w * 0.25, h * 0.3, C.tail);
      g.noGlow();
    } else {
      // a road car from behind: a tall, narrow hatchback (players drive low, wide racers with a
      // wing): roof and big rear window, tail-light strips on the corners, dark bumper and tyres
      const col = C.car[c.col], bw = w * 0.84, top = y - h * 1.55;
      if (w > 8) g.rect(x - bw / 2 - 1, top - 1, bw + 2, y - top + 2, C.dark);
      g.rect(x - w * 0.4, y - h * 0.2, w * 0.2, h * 0.25, C.dark);
      g.rect(x + w * 0.2, y - h * 0.2, w * 0.2, h * 0.25, C.dark);
      g.rect(x - bw / 2, top, bw, y - top - h * 0.15, col);
      g.rect(x - bw / 2, top, bw, h * 0.18, C.roof[c.col]);
      if (w > 8) {
        g.rect(x - bw * 0.36, top + h * 0.28, bw * 0.72, h * 0.5, C.glass[c.col]);
        g.rect(x - bw / 2, top + h * 0.3, bw * 0.1, h * 0.55, C.tail); g.rect(x + bw * 0.4, top + h * 0.3, bw * 0.1, h * 0.55, C.tail);
        g.rect(x - bw / 2, y - h * 0.38, bw, h * 0.22, C.dark);
        g.rect(x - bw * 0.12, y - h * 0.62, bw * 0.24, h * 0.14, C.roof[c.col]);
      }
    }
  }
  // Is there a roadside post at slot k (distance k * POST)? Some runs of the road have them, some
  // don't; the same for everyone, so split-screen drivers pass the same posts.
  postAt(k) {
    const run = Math.floor(k / RUN), h = ((run * 2654435761) >>> 0) / 4294967296;
    return h < 0.5;
  }
  // Roadside posts on both sides, just outside the kerb, far ones first. A light post with a dark
  // band and a reflector (red on the right, pale on the left); at night only the reflectors show.
  drawPosts(g, R, ph, C, P) {
    const night = ph === 'night' || ph === 'fog', far = ph === 'fog' ? 200 : 900;
    for (let k = Math.floor((R.dist + far) / POST); k * POST > R.dist - 8; k--) {
      if (!this.postAt(k)) continue;
      const z = k * POST - R.dist;
      if (z < -8) continue;
      const s = this.scaleAt(z), y = this.yAt(z), cx = this.cx(z, R), off = (270 + 6 + 30) * s;
      const w = Math.max(1, 7 * s), h = 46 * s;
      if (h < 2) continue;
      for (const side of [-1, 1]) {
        const x = cx + side * off - w / 2, ref = side > 0 ? C.tail : C.beam;
        if (night) {
          g.alpha(Math.min(1, 0.4 + 2 * s));
          g.glow(ref, 5);
          g.rect(x, y - h * 0.84, Math.max(2, w), Math.max(2, h * 0.12), ref);
          g.noGlow(); g.alpha(1);
          continue;
        }
        if (w > 2) g.rect(x - 1, y - h - 1, w + 2, h + 2, C.dark);
        g.rect(x, y - h, w, h, C.post);
        g.rect(x, y - h * 0.88, w, h * 0.2, C.dark);
        g.rect(x + w * 0.2, y - h * 0.85, w * 0.6, h * 0.14, ref);
      }
    }
  }
  drawRoad(g, R) {
    const P = this.pal, C = this.cols(P);
    const ph = this.phase();
    const night = ph === 'night' || ph === 'fog';
    const f = this.dayT / DAY;
    // sky: bands from the top down to the horizon
    const [s0, s1] = C.sky[ph];
    for (let i = 0; i < 6; i++) g.rect(-320, 22 + i * 16, 1280, i === 5 ? HOR - 22 - 80 : 16, mix(s0, s1, i / 5));
    const sx = 470 - R.curve * 60;
    if (ph === 'day') { g.glow(C.sun, 14); g.circle(sx, (this.split ? 72 : 52) + f * (this.split ? 70 : 90), 13, C.sun); g.noGlow(); }
    else if (ph === 'dusk') { g.glow(C.duskSun, 16); g.circle(sx - 60, HOR - 6, 20, C.duskSun); g.noGlow(); }
    else if (night) {
      for (let i = 0; i < 34; i++) {
        const x = ((i * 157 + R.curve * 30) % 1280) - 320, y = 26 + ((i * 89) % (HOR - 40));
        g.alpha((i + Math.floor(this.t * 3)) % 7 === 0 ? 0.35 : 0.8); g.rect(x, y, 2, 2, C.star);
      }
      g.alpha(1);
      g.circle(sx - 260, 50, 11, C.moon); g.circle(sx - 255, 46, 10, mix(s0, s1, 0.2));
    }
    // two ranges of mountains, the near one moving faster
    const fm = night ? C.nb2 : C.light ? mix(P.dim, s0, 0.35) : mix(s1, P.bg, 0.45);
    const nm = night ? mix(C.nb2, C.nb, 0.4) : C.light ? mix(P.dim, P.green, 0.25) : mix(s1, P.bg, 0.65);
    const mo = (R.dist * 0.01 + R.curve * 30) % 200;
    for (let i = -3; i < 8; i++) {
      const x = i * 200 - mo;
      g.poly([x, HOR, x + 90, HOR - 48, x + 180, HOR], fm);
      if (!night) g.poly([x + 76, HOR - 42, x + 90, HOR - 48, x + 104, HOR - 42, x + 90, HOR - 38], ph === 'dusk' ? mix(C.snow, P.orange, 0.4) : C.snow);
    }
    const mo2 = (R.dist * 0.03 + R.curve * 60) % 130;
    for (let i = -4; i < 12; i++) { const x = i * 130 - mo2; g.poly([x, HOR, x + 65, HOR - 20, x + 130, HOR], nm); }
    // ground, road and rumble strips, line by line
    const [g0, g1] = C.grass[ph];
    const road = night ? C.nb2 : P.line;
    g.rect(-320, HOR, 1280, 360 - HOR, g0);
    for (let y = HOR + 1; y < 360; y += 2) {
      const s = (y - HOR) / (BASE - HOR);
      const z = D / s - D;
      const cx = this.cx(z, R), hw = 270 * s;
      const stripe = Math.floor((z + R.dist) / 40) % 2 === 0;
      if (stripe) g.rect(-320, y, 1280, 2, g1);
      g.rect(cx - hw, y, hw * 2, 2, road);
      if (!night || stripe) g.rect(cx - hw - 6 * s, y, 6 * s, 2, stripe ? C.kerb : P.fg);
      if (!night || stripe) g.rect(cx + hw, y, 6 * s, 2, stripe ? C.kerb : P.fg);
      if (stripe && !night) g.rect(cx - 2 * s, y, 4 * s, 2, P.fg);
      else if (stripe && Math.floor((z + R.dist) / 40) % 4 === 0) g.rect(cx - 1.5 * s, y, 3 * s, 2, P.dim); // cat's eyes
    }
    this.drawPosts(g, R, ph, C, P);
    const sorted = [...R.traffic].sort((a, b) => b.z - a.z);
    for (const c of sorted) {
      if (c.z < -30) continue;
      if (ph === 'fog' && c.z > 160 && !c.rival) continue;
      this.drawRoadCar(g, c, R, night, C, P);
    }
    if (ph === 'fog') {
      // a fog bank, thickest just past the horizon and thinning out above and below it
      for (let y = HOR - 50; y < HOR + 130; y += 10) { g.alpha(0.55 * (1 - Math.abs(y + 5 - HOR - 15) / 95)); g.rect(-320, y, 1280, 10, P.dim); }
      g.alpha(1);
    }
    if (ph === 'snow') {
      // falling snow, drifting with the bends
      for (let i = 0; i < 46; i++) {
        const sp = 40 + (i % 3) * 25;
        const x = ((i * 113 + this.t * (12 + R.curve * 40) * (1 + (i % 2))) % 1280 + 1280) % 1280 - 320;
        const y = 22 + ((i * 71 + this.t * sp) % 338);
        g.rect(x, y, 2 + (i % 2), 2 + (i % 2), C.flake);
      }
    }
    // headlight beams first (under every car): brightest near the car, fading out down the road
    if (night) for (const p of R.players) {
      const x = 320 + p.lat * 270, y = BASE - 8;
      for (let k = 0; k < 4; k++) {
        const y0 = y - k * 40, y1 = y0 - 40, w0 = 18 + k * 17, w1 = w0 + 17;
        g.alpha([0.17, 0.11, 0.06, 0.025][k]);
        g.poly([x - w0, y0, x - w1, y1, x + w1, y1, x + w0, y0], C.beam);
      }
      g.alpha(1);
    }
    for (const p of R.players) {
      const x = 320 + p.lat * 270, y = BASE + 10;
      const sh = p.bump > 0 ? Math.sin(this.t * 60) * 3 : 0;
      this.drawPlayerCar(g, x + sh, y, 1, p.color, C, P, 10, night);
      // exhaust flicker at speed
      if (R.speed > 120 && Math.floor(this.t * 20 + p.i) % 2) { g.alpha(0.5); g.rect(x + sh - 20, y + 3, 4, 3, P.dim); g.rect(x + sh + 16, y + 3, 4, 3, P.dim); g.alpha(1); }
    }
    // day progress, sun to moon (split screen draws one per view, in screen space: see draw())
    if (!this.split) { g.rect(9, 29, 122, 8, C.dark); g.rect(10, 30, 120 * f, 6, P.yellow); }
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
    // in a convoy each car has a lane of its own and sways across it by its own beat, so they don't move as one block
    const nc = R.players.length, lane = nc > 1 ? -0.6 + (1.2 * R.players.indexOf(p)) / (nc - 1) + 0.13 * Math.sin(g.t * (0.8 + 0.27 * p.i) + p.i * 2.2) : 0;
    const near = R.traffic.filter((c) => c.z > -4 && c.z < 140 + 160 * m.skill);
    const cost = (lat) => near.reduce((s, c) => s + (Math.abs(c.lat - lat) < 0.3 ? 60 / (c.z + 20) : 0), 0)
      + R.players.filter((q) => q !== p && !q.dead).reduce((s, q) => s + (Math.abs(q.lat - lat) < 0.22 ? 0.3 : 0), 0)
      + Math.abs(lat - p.lat) * 0.4 + (Math.abs(lat) > 0.8 ? 2 : 0) + (nc > 1 && !near.length ? Math.abs(lat - lane) * 0.5 : 0);
    let best = p.lat, bc = cost(p.lat);
    if (nc > 1 && Math.abs(best - lane) < 0.3 && cost(lane) <= bc + 0.12 && !near.some((c) => c.z < 120 && Math.abs(c.lat - lane) < 0.36)) best = lane;
    for (let lat = -0.85; lat <= 0.851; lat += 0.05) { const c = cost(lat); if (c < bc) { bc = c; best = lat; } }
    const grip = g.phase() === 'snow' ? 0.55 : 1;
    const hold = (R.curve * (R.speed / 300) * 0.45) / (1.3 * grip);
    const sway = nc > 1 && !near.some((c) => c.z < 100 && Math.abs(c.lat - p.lat) < 0.42) ? 0.17 * Math.sin(g.t * (1.1 + 0.33 * p.i) + p.i * 2.2) : 0;
    const x = (best - p.lat) * 6 + hold + sway;
    const stuck = near.some((c) => c.z < 50 && Math.abs(c.lat - p.lat) < 0.24) && bc > 1;
    return { x: Math.abs(x) < 0.08 ? 0 : x, a: !stuck };
  },
  Game: NightDrive,
};
