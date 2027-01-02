// Apex Grand Prix — a top-down side-scrolling race through traffic, oil and bridges. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix, playerGap } from '../gfx.js';

const TOPY = 64, BOTY = 336;
const CP = 3000;
const TAPER = 200; // the road narrows into (and widens out of) a bridge over this distance
const SPLIT_LEN = 18000; // length of the one split-screen race
const ORD = ['1st', '2nd', '3rd', '4th'];

// Road cars' body colour for a palette: the first of purple, pink, fg (then muted versions of them)
// that is far from every player colour, or the furthest one. Traffic must never look like a player.
const trafficBody = (P) => {
  const c = ['purple', 'pink', 'fg'].map((k) => P[k]);
  c.push(...c.map((v) => mix(v, P.dim, 0.4)));
  return c.find((v) => playerGap(P, v) >= 30) || c.reduce((a, b) => (playerGap(P, b) > playerGap(P, a) ? b : a));
};

class ApexGP extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'RACE';
    this.showLives = false;
    this.vw = 640; // world pixels across a view
    this.finished = 0;
    if (this.split) { this.versusEnd = null; this.levelLabel = ''; }
    this.newRace(1);
  }
  newRace(w) {
    this.level = w;
    this.length = this.split ? SPLIT_LEN : 12000 + 2500 * w;
    this.time = 32 - Math.min(8, w);
    this.cam = 0;
    this.nextCP = CP;
    this.traffic = [];
    this.oil = [];
    this.bridges = [];
    for (let x = 2000; x < this.length - 800; x += this.r.range(1800, 3200)) this.bridges.push({ x, w: this.r.range(300, 600), top: this.r.pick([120, 150]), bot: this.r.pick([250, 280]) });
    for (let x = 1200; x < this.length; x += this.r.range(500, 1200) / this.diff.density) if (!this.narrowAt(x)) this.oil.push({ x, y: this.r.range(TOPY + 20, BOTY - 20) });
    this.spawnX = 700;
    for (const p of this.players) p.wx = NaN;
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); }
    this.say(this.split ? 'FIRST TO THE FLAG WINS!' : 'RACE ' + w + ' — GREEN LIGHT!', 1.5);
  }
  spawn(p) {
    if (this.split) {
      // Split screen: everyone starts on the line, with their own clock and camera.
      p.wx = 60; p.cam = 0; p.time = this.time; p.nextCP = CP; p.done = false;
      p.y = this.spread(p.i, 110, 290); p.v = 0; p.stun = 0; p.spin = 0; p.msg = null;
      return;
    }
    const lead = this.players.find((q) => q !== p && !q.dead && Number.isFinite(q.wx) && q.wx > this.cam);
    p.wx = lead ? Math.max(this.cam + 60, lead.wx - 40) : this.cam + 60 + p.i * 6;
    p.y = this.spread(p.i, 120, 280);
    p.v = 0; p.stun = 0; p.spin = 0;
  }
  bridgeAt(x) { return this.bridges.find((b) => x > b.x && x < b.x + b.w); }
  // A bridge, or the tapered stretch where the road narrows into it or widens out of it.
  narrowAt(x) { return this.bridges.find((b) => x > b.x - TAPER && x < b.x + b.w + TAPER); }
  // How far into the narrowing x is: 0 on the open road, 1 on the bridge, a straight taper between.
  narrowing(b, x) { return clamp(Math.min(x - (b.x - TAPER), b.x + b.w + TAPER - x) / TAPER, 0, 1); }
  // The road's top and bottom edges (the rails) at world x.
  bounds(x) {
    const b = this.narrowAt(x);
    if (!b) return [TOPY, BOTY];
    const k = this.narrowing(b, x);
    return [TOPY + (b.top - TOPY) * k, BOTY + (b.bot - BOTY) * k];
  }
  update(dt) {
    if (this.over) return;
    if (!this.split) {
      this.time -= dt;
      if (this.time <= 0) { this.time = 0; this.end(false); return; }
    }
    const vmax = this.vmax = 330 * (0.85 + 0.15 * this.diff.speed);
    for (const p of this.players) {
      if (p.dead) continue;
      const i = p.input;
      if (this.split && this.splitCar(p, dt)) continue;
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
        const rail = this.narrowAt(p.wx + 14);
        if (rail && p.stun <= 0) this.crash(p);
        // off the rail: a little way in, so a car stunned against a taper doesn't scrape along it again
        p.y = rail ? clamp(p.y, t + 14, b - 14) : clamp(p.y, t + 8, b - 8);
      }
      for (const o of this.oil) if (Math.abs(o.x - p.wx) < 20 && Math.abs(o.y - p.y) < 12 && p.stun <= 0) { p.stun = 0.6; p.y += this.r.range(-20, 20); this.sfx('splash'); }
      for (const c of this.traffic) {
        if (Math.abs(c.wx - p.wx) < 28 && Math.abs(c.y - p.y) < 14 && p.stun <= 0) {
          this.crash(p);
          c.wx += 20;
        }
        if (!c.passed?.has(p.i) && p.wx > c.wx + 30) { (c.passed ||= new Set()).add(p.i); this.add(50, p); }
      }
      if (p.v > 30 && Math.floor(this.t * 12) % 3 === 0) this.sfx('engine', 0.6 + p.v / 300);
    }
    if (!this.split) this.makeRoom({ gx: 36, gy: 24, speed: 60, dt, along: 'y', kx: 'wx', ok: (wx, y) => { const [t, b] = this.bounds(wx + 14); return y > t + 14 && y < b - 14; } });
    const alive = this.alive();
    if (this.split) this.splitRace();
    else if (alive.length) {
      const first = alive.reduce((a, p) => (p.wx > a.wx ? p : a)), lead = first.wx;
      // the leading car never gets past the middle of the screen, and sits further back at speed,
      // so there's always room to see what's coming
      this.cam = Math.max(this.cam, lead - this.look(first.v, 640));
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
    // traffic (spawned ahead of the camera furthest along, kept while any racing camera can see it)
    const cams = this.split ? this.players.map((p) => p.cam) : [this.cam];
    const racing = this.split ? this.players.filter((p) => !p.out).map((p) => p.cam) : cams;
    while (this.spawnX < Math.max(...cams) + (this.split ? 1280 : 640) + 260) {
      this.spawnX += this.r.range(140, 320) / (this.diff.density * (0.7 + 0.3 * this.crowd));
      if (this.spawnX > this.length) break;
      const [t, b] = this.bounds(this.spawnX);
      this.traffic.push({ wx: this.spawnX, y: this.r.range(t + 14, b - 14), v: this.r.range(90, 200), kind: this.r.int(0, 2) });
    }
    for (const c of this.traffic) {
      // coming up behind a slower car: pull out round it, or sit behind it when there's no room beside it
      const slow = this.traffic.find((o) => o !== c && o.wx > c.wx && o.wx - c.wx < 110 && o.v < c.v && Math.abs(o.y - c.y) < 24);
      if (slow) {
        const [t, b] = this.bounds(c.wx), up = c.y < slow.y || (c.y === slow.y && c.y > (t + b) / 2);
        const way = (up ? slow.y - 24 > t + 12 : !(slow.y + 24 < b - 12)) ? -1 : 1;
        c.y += way * 45 * dt;
      }
      c.wx += (!slow || slow.wx - c.wx > 46 ? c.v : slow.wx - c.wx > 38 ? slow.v : slow.v - 40) * dt;
      const [t, b] = this.bounds(c.wx);
      c.y = clamp(c.y, t + 12, b - 12);
    }
    const back = Math.min(...(racing.length ? racing : cams)) - 100;
    this.traffic = this.traffic.filter((c) => c.wx > back);
    if (this.split) { this.extra = ''; return; }
    this.extra = `TIME ${Math.ceil(this.time)}   ${Math.min(100, Math.floor((Math.max(...this.players.map((p) => p.wx)) / this.length) * 100))}%`;
  }
  // Where a car sits across a view vw world pixels wide: mid-screen when slow, a little further
  // back at full speed (never past the middle).
  look(v, vw) { return vw * (0.5 - 0.12 * clamp(v / this.vmax, 0, 1)); }
  crash(p) {
    p.stun = 0.9; p.v *= 0.2;
    this.sfx('hit', 0.5);
    this.shake = this.split ? 0 : 0.2;
    // split screen keeps sparks in world coordinates (each view draws them under its own camera)
    this.burst(this.split ? p.wx : p.wx - this.cam, p.y, this.pal.orange, 10);
  }
  // Split screen: a car that has finished or run out of time rolls to a stop (returns true: no driving).
  // Otherwise its own clock ticks; at zero the car is out.
  splitCar(p, dt) {
    if (p.msg && (p.msgT -= dt) <= 0) p.msg = null;
    if (p.out) { p.v = Math.max(0, p.v - 300 * dt); p.wx += p.v * dt; p.stun = 0; p.spin = 0; return true; }
    p.time -= dt;
    if (p.time <= 0) { p.time = 0; p.out = true; p.outAt = this.t; this.sfx('lose'); return true; }
    return false;
  }
  // Split screen: each camera follows its own car; checkpoints add to that player's clock; the
  // finish line gives a place. The race ends when every car has finished or run out of time.
  splitRace() {
    for (const p of this.players) {
      // views are 1280 (two players) or 640 world pixels wide: the car sits well left of the middle
      p.cam = Math.max(p.cam, p.wx - (this.n <= 2 ? 300 : 170));
      if (p.out) continue;
      if (p.wx > p.nextCP && p.nextCP < this.length) {
        p.nextCP += CP;
        p.time += 12 + (this.diff.assist ? 6 : 0);
        p.msg = 'CHECKPOINT +TIME'; p.msgT = 1;
        this.sfx('power');
      }
      if (p.wx > this.length) {
        p.done = true; p.out = true; p.outAt = this.t;
        p.place = ++this.finished; p.raceT = this.t;
        this.add([1000, 600, 300, 100][p.place - 1] + Math.floor(p.time) * 20, p);
        this.say('P' + (p.i + 1) + ' FINISHES ' + ORD[p.place - 1].toUpperCase() + '!', 1.5);
        this.sfx('win');
      }
    }
    if (this.players.every((p) => p.out)) this.end(true);
  }
  pct(p) { return Math.min(100, Math.floor((p.wx / this.length) * 100)); }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + (p.done ? ORD[p.place - 1].toUpperCase() : this.pct(p) + '%'); }
  // Split-screen result: finishing order first, then the furthest of those who ran out of time.
  standings() {
    if (!this.split) return super.standings();
    const key = (p) => (p.done ? 1e6 - p.place : p.wx);
    const rows = [...this.players].sort((a, b) => key(b) - key(a));
    return this.resultFrom(rows, key, (p) => (p.done ? ORD[p.place - 1] + '  ' + p.raceT.toFixed(1) + ' s' : 'out of time at ' + this.pct(p) + '%'));
  }
  // Colours for this palette, worked out once per theme. Road cars share one body colour per theme,
  // trafficBody() (far from every player colour), so traffic never looks like
  // a player (Nord and Rose Pine pinks are close to P2's red; Tokyo Night and Kanagawa purple to P1's
  // blue). Road cars are also boxy with closed roofs and no glow; players drive glowing open-wheel racers.
  cols(P) {
    if (this._colsFor === P) return this._cols;
    const light = P.mode === 'light', dark = light ? P.fg : P.bg;
    const car = trafficBody(P);
    const body = [car, mix(car, P.fg, light ? 0.25 : 0.35), car];
    this._colsFor = P;
    return (this._cols = {
      dark, light,
      grass: mix(P.green, P.bg, 0.5), grass2: mix(P.green, P.bg, 0.6), tree: mix(P.green, dark, 0.45), leaf: mix(P.green, P.fg, 0.2),
      tar: mix(P.line, dark, 0.25), dash: mix(P.dim, P.fg, 0.25), kerb: mix(P.red, P.bg, 0.35),
      water: mix(P.blue, P.bg, light ? 0.7 : 0.45), ripple: mix(P.blue, light ? P.bg : P.fg, 0.35), pier: mix(P.line, dark, 0.5),
      oil: light ? mix(P.fg, P.line, 0.25) : P.bg, sheen: mix(P.purple, light ? P.fg : P.bg, 0.45),
      traffic: body, trafficRoof: body.map((c) => mix(c, dark, 0.3)),
      glass: mix(P.cyan, dark, 0.55),
    });
  }
  // A road car seen from above, nose to the right: saloon, van or pickup (kind 0, 1, 2).
  drawTraffic(g, x, y, kind, C, P) {
    const col = C.traffic[kind], roof = C.trafficRoof[kind], d = C.dark;
    g.rect(x - 12, y - 11, 7, 3, d); g.rect(x + 5, y - 11, 7, 3, d);
    g.rect(x - 12, y + 8, 7, 3, d); g.rect(x + 5, y + 8, 7, 3, d);
    g.rect(x - 15, y - 9, 30, 18, d);
    g.rect(x - 14, y - 8, 28, 16, col);
    if (kind === 0) {
      g.rect(x - 7, y - 6, 12, 12, roof);
      g.rect(x + 5, y - 6, 3, 12, C.glass); g.rect(x - 9, y - 6, 2, 12, C.glass);
    } else if (kind === 1) {
      g.rect(x - 13, y - 7, 19, 14, roof);
      g.rect(x + 6, y - 6, 3, 12, C.glass);
      g.rect(x - 11, y - 1, 15, 2, col);
    } else {
      g.rect(x + 1, y - 7, 6, 14, roof);
      g.rect(x + 7, y - 6, 3, 12, C.glass);
      g.rect(x - 12, y - 6, 12, 12, d);
      g.rect(x - 11, y - 3, 10, 2, roof); g.rect(x - 11, y + 1, 10, 2, roof);
    }
    g.rect(x + 13, y - 7, 1, 3, P.fg); g.rect(x + 13, y + 4, 1, 3, P.fg);
  }
  // A player's open-wheel racer, nose to the right. roll scrolls the tyre tread.
  drawCar(g, x, y, col, P, spin = 0, roll = 0) {
    const C = this.cols(P), d = C.dark;
    g.save();
    g.translate(x, y);
    if (spin) g.rotate(spin);
    // tyres, with tread that rolls
    const tr = Math.floor(roll / 3) % 2;
    for (const [wx, wy] of [[-13, -12], [-13, 7], [5, -11], [5, 7]]) {
      g.rect(wx, wy, 8, 5, d);
      g.rect(wx + 1 + tr * 3, wy + 1, 1, 3, P.dim); g.rect(wx + 4 + tr * 3, wy + 1, 1, 3, P.dim);
    }
    g.rect(-6, -9, 2, 18, d); g.rect(8, -8, 2, 16, d); // axles
    g.rect(-16, -8, 4, 16, d); g.rect(-15, -7, 2, 14, col); // rear wing
    g.poly([-12, -6, 6, -4, 15, -2, 15, 2, 6, 4, -12, 6], col);
    g.rect(-9, -7, 11, 14, col); // side pods
    g.rect(12, -8, 3, 16, col); // front wing
    g.rect(-8, -1, 22, 2, P.fg); // stripe
    g.rect(-4, -3, 6, 6, d); // cockpit
    g.circle(-1, 0, 2.2, P.fg); // helmet
    g.rect(-1, -1, 2, 2, col);
    g.restore();
  }
  draw(g) {
    if (!this.split) {
      this.drawScene(g);
      // a dark strip keeps the speed readouts readable on the grass
      g.alpha(0.7); g.rect(0, 340, 640, 20, this.pal.bg2); g.alpha(1);
      this.players.forEach((p, i) => {
        g.text('P' + (i + 1) + ' ' + Math.round(p.v) + ' km/h', 10 + i * 120, 342, { size: 9, color: p.color, bold: true });
      });
      return;
    }
    const views = this.splitViews(), P = this.pal;
    for (const v of views) {
      const p = v.p;
      this.cam = p.cam; this.vw = v.w / v.s;
      this.inView(g, v, () => this.drawScene(g, p));
      const col = p.time < 6 && !p.out && Math.floor(this.t * 4) % 2 ? P.red : P.yellow;
      g.text(p.done ? '' : 'TIME ' + Math.ceil(p.time), v.x + v.w - 6, v.y + 4, { size: 10, color: col, align: 'right', bold: true });
      g.text(Math.round(p.v) + ' km/h  ' + this.pct(p) + '%', v.x + 30, v.y + 4, { size: 9, color: P.fg, bold: true });
      if (p.msg) g.text(p.msg, v.x + v.w / 2, v.y + 18, { size: 10, color: P.yellow, align: 'center', bold: true });
    }
    this.vw = 640;
    this.drawSplitFrame(g, views,
      (p) => (p.done ? 'FINISHED ' + ORD[p.place - 1].toUpperCase() : p.out ? 'OUT OF TIME' : ''),
      (p) => this.vsLabel(p) + (p.out && !p.done ? '  OUT' : ''));
  }
  // The track as seen from this.cam, this.vw world pixels wide. In split screen, `me` is drawn last.
  drawScene(g, me = null) {
    const P = this.pal, VW = this.vw, cam = this.cam, C = this.cols(P);
    // verges: mown grass with trees above the track and a tyre wall below it
    g.rect(0, 22, VW, 338, C.grass);
    for (let x = -(cam % 80); x < VW; x += 80) { g.rect(x, 22, 40, TOPY - 22, C.grass2); g.rect(x, BOTY, 40, 360 - BOTY, C.grass2); }
    for (let k = Math.floor(cam / 70) - 1, k1 = Math.floor((cam + VW) / 70) + 1; k <= k1; k++) {
      const h = ((k * 2654435761) >>> 0) / 4294967296, x = k * 70 + h * 40 - cam;
      if (h < 0.55) {
        const y = 34 + h * 30;
        g.circle(x + 2, y + 3, 9, C.tree); g.circle(x, y, 8, C.leaf); g.circle(x - 3, y - 3, 3, C.grass2);
      } else g.rect(x, 26 + (h - 0.55) * 40, 14, 4, C.tree);
    }
    for (let x = -(cam % 18); x < VW; x += 18) { g.circle(x + 9, BOTY + 14, 5, C.dark); g.circle(x + 9, BOTY + 14, 2, C.grass); }
    // asphalt, with a little texture
    g.rect(0, TOPY, VW, BOTY - TOPY, P.line);
    for (let k = Math.floor(cam / 37), k1 = Math.floor((cam + VW) / 37) + 1; k <= k1; k++) {
      const h = ((k * 40503) % 997) / 997;
      g.rect(k * 37 - cam, TOPY + 10 + h * (BOTY - TOPY - 20), 10 + h * 14, 1, C.tar);
    }
    // kerbs along both edges
    for (let x = -(cam % 32); x < VW; x += 32) {
      g.rect(x, TOPY - 5, 16, 5, C.kerb); g.rect(x + 16, TOPY - 5, 16, 5, P.fg);
      g.rect(x, BOTY, 16, 5, C.kerb); g.rect(x + 16, BOTY, 16, 5, P.fg);
    }
    // lane marks
    for (let x = -(cam % 60); x < VW; x += 60) for (const y of [132, 200, 268]) g.rect(x, y, 26, 2, C.dash);
    for (const b of this.bridges) {
      const x = b.x - cam;
      if (x - TAPER > VW + 60 || x + b.w + TAPER < -20) continue;
      // the approach and the way off: the verge closes in on a slanted rail (exactly bounds()'s edge)
      for (const [x0, x1, t0, t1, b0, b1] of [[x - TAPER, x, TOPY, b.top, BOTY, b.bot], [x + b.w + TAPER, x + b.w, TOPY, b.top, BOTY, b.bot]]) {
        g.poly([x0, TOPY - 5, x1, TOPY - 5, x1, t1, x0, t0], C.grass);
        g.poly([x0, BOTY + 5, x1, BOTY + 5, x1, b1, x0, b0], C.grass);
        g.poly([x0, t0 - 4, x1, t1 - 4, x1, t1, x0, t0], P.fg);
        g.poly([x0, b0, x1, b1, x1, b1 + 4, x0, b0 + 4], P.fg);
        for (let j = 0; j <= TAPER; j += 20) {
          const k = j / TAPER, px = x0 + (x1 - x0) * k;
          g.rect(px - 1, t0 + (t1 - t0) * k - 5, 3, 6, P.dim); g.rect(px - 1, b0 + (b1 - b0) * k - 1, 3, 6, P.dim);
        }
      }
      g.rect(x, TOPY - 5, b.w, b.top - TOPY + 5, C.water);
      g.rect(x, b.bot, b.w, BOTY - b.bot + 5, C.water);
      // ripples drifting past
      for (let j = 0; j < b.w; j += 46) {
        const rx = x + ((j * 7 + this.t * 14) % b.w);
        for (const [y0, y1] of [[TOPY, b.top - 8], [b.bot + 8, BOTY]]) {
          if (y1 - y0 < 8) continue;
          const yy = y0 + 4 + ((j * 31) % (y1 - y0 - 6));
          g.rect(rx, yy, 9, 1, C.ripple);
        }
      }
      // piers under the deck, then the rails
      for (let j = 12; j < b.w - 6; j += 60) { g.rect(x + j, b.top - 10, 8, 6, C.pier); g.rect(x + j, b.bot + 4, 8, 6, C.pier); }
      g.rect(x, b.top - 4, b.w, 4, P.fg);
      g.rect(x, b.bot, b.w, 4, P.fg);
      for (let j = 0; j <= b.w; j += 20) { g.rect(x + j - 1, b.top - 5, 3, 6, P.dim); g.rect(x + j - 1, b.bot - 1, 3, 6, P.dim); }
    }
    // checkpoint gantries and the chequered flag line
    for (let k = CP; k < this.length; k += CP) {
      const x = k - cam;
      if (x < -10 || x > VW + 10) continue;
      for (let y = TOPY; y < BOTY; y += 16) { g.rect(x, y, 4, 8, P.yellow); g.rect(x, y + 8, 4, 8, C.dark); }
      g.rect(x - 2, TOPY - 14, 8, 10, P.yellow); g.rect(x - 2, BOTY + 4, 8, 10, P.yellow);
    }
    const fx = this.length - cam;
    if (fx > -20 && fx < VW + 20) {
      for (let j = 0; j < 17; j++) g.rect(fx, TOPY + j * 16, 8, 8, j % 2 ? P.fg : C.dark), g.rect(fx + 8, TOPY + j * 16 + 8, 8, 8, j % 2 ? P.fg : C.dark);
      g.rect(fx - 4, TOPY - 16, 24, 12, P.fg); g.rect(fx - 4, BOTY + 4, 24, 12, P.fg);
    }
    // oil slicks: a dark puddle with a sheen
    for (const o of this.oil) {
      const x = o.x - cam;
      if (x < -30 || x > VW + 30) continue;
      g.circle(x, o.y, 12, C.oil); g.circle(x + 9, o.y + 4, 7, C.oil); g.circle(x - 8, o.y - 5, 6, C.oil);
      g.ring(x - 2, o.y - 2, 5, C.sheen, 1.5);
    }
    for (const c of this.traffic) { const x = c.wx - cam; if (x > -40 && x < VW + 40) this.drawTraffic(g, x, c.y, c.kind, C, P); }
    // In split screen rival cars are ghosts (cars don't touch each other) and your own car is on top.
    for (const p of [...this.players.filter((q) => q !== me), ...(me ? [me] : [])]) {
      if (this.hidden(p)) continue;
      const x = p.wx - cam;
      if (me && p !== me) g.alpha(0.55);
      if (p.v > 200 && !p.spin) {
        // speed streaks behind a fast car
        const a = (p.v - 200) / 160, al = me && p !== me ? 0.55 : 1;
        g.alpha(al * a * 0.8);
        g.rect(x - 22 - p.v * 0.08, p.y - 9, p.v * 0.08, 1, p.color);
        g.rect(x - 22 - p.v * 0.12, p.y + 8, p.v * 0.12, 1, p.color);
        g.alpha(al);
      }
      g.glow(p.color, 8);
      this.drawCar(g, x, p.y, p.color, P, p.spin, p.wx);
      g.noGlow();
      g.alpha(1);
    }
    if (me) {
      g.save(); g.translate(-cam, 0); this.drawParticles(g, true); g.restore();
    }
  }
}

export default {
  id: 'apex-gp',
  title: 'Apex Grand Prix',
  genre: 'Overhead racer',
  blurb: 'Race flat out along a side-scrolling circuit full of slower traffic, oil slicks and narrow bridges. Reach the next checkpoint before the clock runs out. The team only finishes when the last car crosses the line.',
  controls: 'A or right: gas.  B or left: brake.  Up/down: steer.  Crashing costs time; oil spins you.',
  // Split screen: one view per player, one race, first to the flag wins.
  variants: [{ id: 'split', name: 'Split-screen race', title: 'Split screen', line: 'Every player gets their own part of the screen and their own clock. First to the flag wins.' }],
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
    // team-mates beside it are kept clear of, like the traffic (split screen: rivals are ghosts)
    const mates = g.split ? [] : Bot.mates(g, p), slot = lo + ((hi - lo) * (p.i + 0.5)) / g.n;
    for (const q of mates) if (Math.abs(q.wx - p.wx) < 60) hits.push({ y: q.y, w: 27, t: 0.5 + Math.abs(q.wx - p.wx) / 60 });
    const cost = (y) => (mates.length ? Math.abs(y - slot) * 0.004 : 0) + hits.reduce((s, h) => s + (Math.abs(h.y - y) < h.w ? 3 / (0.3 + h.t) : 0), 0) + Math.abs(y - p.y) * 0.004;
    let best = Math.max(lo, Math.min(hi, p.y)), bc = cost(best);
    for (let y = lo; y <= hi; y += 6) { const c = cost(y) + (Math.abs(y - p.y) / 160); if (c < bc) { bc = c; best = y; } }
    if (!m.ty || Math.abs(m.ty - best) > 10 || m.rnd() < 0.2) m.ty = best;
    const dy = m.ty - p.y;
    const blocked = hits.some((h) => h.t < 0.6 && Math.abs(h.y - p.y) < h.w) && bc > 4;
    // a loose convoy: each car eases on and off the gas by its own beat, a little ahead or behind the next,
    // instead of four abreast in step (never when it has fallen behind)
    let lift = false;
    if (mates.length) {
      const front = Math.max(p.wx, ...mates.map((q) => q.wx)), back = [30, 85, 0, 55][p.i & 3] + 28 * Math.sin(g.t * (0.6 + 0.17 * p.i) + p.i * 1.9);
      lift = front - p.wx < back && p.v > g.vmax * 0.86;
    }
    if (lift) return { a: false, b: false, y: Math.abs(dy) < 3 ? 0 : Math.max(-1, Math.min(1, dy / 14)) };
    return { a: !blocked, b: blocked && p.v > 140, y: Math.abs(dy) < 3 ? 0 : Math.max(-1, Math.min(1, dy / 14)) };
  },
  Game: ApexGP,
};
