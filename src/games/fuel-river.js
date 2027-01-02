// Fuel River — fly up a winding river, shoot what moves, refuel at depots. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { mix, foe as foeCol } from '../gfx.js';
import { clamp } from '../util.js';

const RH = 8; // row height in px
const SEC = 70; // rows per section
const PY = 310; // player screen y

class FuelRiver extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'BRIDGE';
    this.rows = [];
    this.ents = [];
    this.shots = [];
    this.scroll = 0;
    this.fuel = 1;
    this.sections = 0;
    this.genSection(true);
    this.genSection();
    this.players.forEach((p) => { this.spawn(p); p.cool = 0; });
  }
  rowAt(wy) {
    const i = Math.floor(wy / RH);
    while (i >= this.rows.length - 2) this.genSection();
    return this.rows[Math.max(0, i)];
  }
  spawn(p) {
    const wy = this.scroll + (360 - PY);
    const row = this.rowAt(wy);
    // spread the planes over the water; with an island, odd and even players take a channel each and
    // share it side by side, so no two planes start in the same spot
    let a = row.l, b = row.r, k = p.i, n = this.n;
    if (row.il != null) { const left = p.i % 2 === 0; a = left ? row.l : row.ir; b = left ? row.il : row.r; k = p.i >> 1; n = left ? Math.ceil(this.n / 2) : Math.floor(this.n / 2); }
    const m = Math.min(20, (b - a) / 4);
    p.x = a + m + ((b - a - 2 * m) * (k + 0.5)) / n; p.y = PY; p.wy = wy;
    this.fuel = Math.max(this.fuel, 0.6);
  }
  genSection(first = false) {
    const k = this.sections++;
    const start = this.rows.length;
    const r = this.r;
    let hw = 170, iw = 0;
    for (let seg = 0; seg < SEC; seg += 10) {
      const nearBridge = seg >= SEC - 15 || seg < 5;
      const targetHw = first && seg < 30 ? 170 : nearBridge ? 90 : r.pick([70, 100, 140, 180, 220, 250]);
      const targetIw = nearBridge || targetHw < 140 ? 0 : r.pick([0, 0, 40, 80, 120]);
      for (let j = 0; j < 10; j++) {
        hw += clamp(targetHw - hw, -6, 6);
        iw += clamp(targetIw - iw, -8, 8);
        const qhw = Math.round(hw / 8) * 8, qiw = Math.round(iw / 8) * 8;
        const row = { l: 320 - qhw, r: 320 + qhw };
        if (qiw > 8) { row.il = 320 - qiw / 2; row.ir = 320 + qiw / 2; }
        this.rows.push(row);
      }
    }
    // bridge at the end of the section
    const bi = this.rows.length - 3;
    const br = this.rows[bi];
    this.ents.push({ type: 'bridge', wy: bi * RH, x: 320, w: br.r - br.l + 60, section: k + 1 });
    // enemies and depots
    const count = Math.round((6 + Math.min(k, 8)) * this.diff.density * (0.7 + 0.3 * this.crowd));
    for (let i = 0; i < count; i++) {
      const ri = start + 10 + Math.floor(r() * (SEC - 20));
      if (first && ri < 40) continue;
      const row = this.rows[ri];
      const type = r() < 0.22 ? 'fuel' : r.pick(['boat', 'boat', 'heli', 'heli', k > 1 ? 'jet' : 'heli']);
      let x = r.range(row.l + 16, row.r - 16);
      if (row.il != null && x > row.il - 10 && x < row.ir + 10) x = r() < 0.5 ? row.l + 20 : row.r - 20;
      this.ents.push({ type, wy: ri * RH, x, dir: r.sign(), active: false });
    }
  }
  sy(wy) { return 360 - (wy - this.scroll); }
  update(dt) {
    if (this.over) return;
    const alive = this.alive();
    let thr = 0;
    for (const p of alive) thr += -p.input.y;
    thr = alive.length ? thr / alive.length : 0;
    const speed = (75 + thr * 40) * this.diff.speed * (1 + Math.min(this.level, 10) * 0.03);
    this.scroll += speed * dt;
    this.fuel -= dt * 0.045 * this.diff.speed * (1 + thr * 0.3);
    this.extra = 'FUEL ' + '█'.repeat(Math.max(0, Math.round(this.fuel * 10))).padEnd(10, '·');
    if (this.fuel <= 0.25 && Math.floor(this.t * 3) % 2 === 0) this.sfx('warn');
    if (this.fuel <= 0) {
      this.fuel = 0;
      for (const p of alive) this.kill(p, { force: true });
      this.fuel = 1;
    }
    for (const p of this.players) {
      if (p.dead) continue;
      p.x = clamp(p.x + p.input.x * 200 * dt, 4, 636);
      p.wy = this.scroll + (360 - p.y);
      const row = this.rowAt(p.wy);
      const hitBank = p.x - 6 < row.l || p.x + 6 > row.r || (row.il != null && p.x + 6 > row.il && p.x - 6 < row.ir);
      if (hitBank) {
        if (p.inv > 0) {
          if (p.x - 6 < row.l) p.x = row.l + 7;
          if (p.x + 6 > row.r) p.x = row.r - 7;
          if (row.il != null && p.x + 6 > row.il && p.x - 6 < row.ir) p.x = p.x < 320 ? row.il - 7 : row.ir + 7;
        } else { this.kill(p); continue; }
      }
      p.cool -= dt;
      if (p.input.a && p.cool <= 0) {
        this.shots.push({ x: p.x, wy: p.wy + 10, owner: p });
        p.cool = 0.2;
        this.sfx('shoot', 1.2);
      }
    }
    // planes beside each other keep a wing apart, as far as the banks allow
    const wy = this.scroll + (360 - PY), near = [this.rowAt(wy), this.rowAt(wy + 20)];
    this.makeRoom({ gx: 26, speed: 90, dt, along: 'x', ok: (x) => near.every((o) => x > o.l + 12 && x < o.r - 12 && (o.il == null || x < o.il - 12 || x > o.ir + 12)) });
    // entities
    for (const e of this.ents) {
      const y = this.sy(e.wy);
      if (y < -40 || y > 400) { if (y > 400) e.gone = true; continue; }
      if (!e.active && y > 60 && e.type !== 'fuel' && e.type !== 'bridge') e.active = this.r() < 0.6 || e.type === 'jet';
      if (e.active) {
        const sp = e.type === 'jet' ? 180 : e.type === 'heli' ? 55 : 40;
        e.x += e.dir * sp * this.diff.speed * dt;
        if (e.type === 'jet') { if (e.x > 660) e.x = -20; if (e.x < -20) e.x = 660; }
        else {
          const row = this.rowAt(e.wy);
          if (e.x < row.l + 12 || e.x > row.r - 12 || (row.il != null && e.x > row.il - 12 && e.x < row.ir + 12)) { e.dir *= -1; e.x += e.dir * 3; }
        }
      }
      for (const p of this.players) {
        if (p.dead) continue;
        const pw = e.type === 'bridge' ? e.w / 2 : e.type === 'fuel' ? 10 : 12;
        const ph = e.type === 'fuel' ? 14 : e.type === 'bridge' ? 8 : 6;
        if (Math.abs(p.x - e.x) < pw + 5 && Math.abs(p.y - y) < ph + 6) {
          if (e.type === 'fuel') { this.fuel = Math.min(1, this.fuel + 0.4 * dt); if (Math.floor(this.t * 8) % 2) this.sfx('blip', 1 + this.fuel); }
          else if (this.kill(p)) { if (e.type !== 'bridge') e.gone = true; }
        }
      }
    }
    for (const s of this.shots) {
      s.wy += 480 * dt;
      if (this.sy(s.wy) < 22) s.dead = true;
      const row = this.rowAt(s.wy);
      if (s.x < row.l || s.x > row.r || (row.il != null && s.x > row.il && s.x < row.ir)) s.dead = true;
      for (const e of this.ents) {
        if (s.dead || e.gone) continue;
        const pw = e.type === 'bridge' ? e.w / 2 : 12;
        if (Math.abs(s.x - e.x) < pw && Math.abs(s.wy - e.wy) < 10) {
          s.dead = true; e.gone = true;
          const pts = { boat: 30, heli: 60, jet: 100, fuel: 80, bridge: 500 }[e.type];
          this.add(pts);
          this.burst(s.x, this.sy(e.wy), e.type === 'fuel' ? this.pal.red : this.pal.orange, e.type === 'bridge' ? 30 : 14);
          this.sfx(e.type === 'bridge' ? 'boom' : 'hit');
          if (e.type === 'bridge') { this.level = e.section + 1; this.say('BRIDGE ' + e.section + ' DOWN', 1.2); }
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
    this.ents = this.ents.filter((e) => !e.gone);
    // keep the world generated ahead
    while (this.rows.length * RH < this.scroll + 800) this.genSection();
  }
  draw(g) {
    const P = this.pal, t = this.t, light = P.mode === 'light';
    // Colours: players keep their own; enemies use foe() (pink or purple, whichever can't be
    // mistaken for a player in this theme).
    const land = P.land || mix(P.green, P.bg, light ? 0.55 : 0.5);
    const tree = mix(P.green, P.bg, light ? 0.2 : 0.72);
    const shore = mix(P.green, P.fg, light ? 0.15 : 0.3);
    const water = P.water || mix(P.blue, P.bg, light ? 0.86 : 0.82); // deep water so every player colour (blue too) stands out
    const ripple = mix(water, P.fg, light ? 0.12 : 0.16);
    const foe = foeCol(P, ['pink', 'purple']);
    g.rect(0, 22, 640, 338, land);
    const first = Math.floor(this.scroll / RH);
    // banks first, then water and islands on top, so rows don't leave seams
    for (let i = first; i < first + 46; i++) {
      const row = this.rows[i];
      if (row) g.rect(row.l - 3, this.sy(i * RH) - RH, row.r - row.l + 6, RH + 0.5, shore);
    }
    for (let i = first; i < first + 46; i++) {
      const row = this.rows[i];
      if (!row) continue;
      const y = this.sy(i * RH) - RH;
      g.rect(row.l, y, row.r - row.l, RH + 0.5, water);
    }
    for (let i = first; i < first + 46; i++) {
      const row = this.rows[i];
      if (row && row.il != null) g.rect(row.il, this.sy(i * RH) - RH, row.ir - row.il, RH + 0.5, shore);
    }
    for (let i = first; i < first + 46; i++) {
      const row = this.rows[i];
      if (!row) continue;
      const y = this.sy(i * RH) - RH;
      if (row.il != null) g.rect(row.il + 3, y, row.ir - row.il - 6, RH + 0.5, land);
      // ripples drift with the current; fixed in the world so they scroll with it
      const h = hash(i);
      if (h < 0.45) {
        const x = row.l + 10 + ((h * 7.3) % 1) * (row.r - row.l - 34) + Math.sin(t * 2 + i) * 3;
        if (row.il == null || x + 14 < row.il || x > row.ir) g.rect(x, y + 3, 10 + h * 20, 1, ripple);
      }
    }
    // trees on the banks and islands (second pass, so no row draws water over them)
    for (let i = first; i < first + 46; i++) {
      const row = this.rows[i];
      if (!row || i % 2) continue;
      const y = this.sy(i * RH) - RH / 2, h = hash(i + 999);
      if (y < 28) continue;
      if (row.l > 40) this.tree(g, 8 + h * (row.l - 40), y, h, tree, land);
      if (row.r < 600) this.tree(g, row.r + 18 + ((h * 3.7) % 1) * (622 - row.r - 18), y, h, tree, land);
      if (row.il != null && row.ir - row.il > 40 && h < 0.6) this.tree(g, row.il + 18 + ((h * 5.1) % 1) * (row.ir - row.il - 36), y, h, tree, land);
    }
    for (const e of this.ents) {
      const y = this.sy(e.wy);
      if (y < 10 || y > 370) continue;
      const x = e.x, d = e.dir;
      if (e.type === 'bridge') {
        const x0 = x - e.w / 2;
        g.alpha(0.35); g.rect(x0, y + 7, e.w, 4, P.bg); g.alpha(1); // shadow on the water
        g.rect(x0, y - 7, e.w, 14, mix(P.dim, P.bg2, 0.45));
        g.rect(x0, y - 7, e.w, 2, P.dim);
        g.rect(x0, y + 5, e.w, 2, P.dim);
        for (let k = x0 + 6; k < x0 + e.w - 4; k += 16) { g.rect(k, y - 9, 2, 4, P.dim); g.rect(k, y + 5, 2, 4, P.dim); g.rect(k + 4, y - 1, 7, 2, P.fg); }
      } else if (e.type === 'fuel') {
        // 24 wide so the label fits at the smallest readable size (8)
        g.rect(x - 12, y - 14, 24, 28, P.fg);
        g.rect(x - 12, y - 14, 24, 3, foe === P.pink ? P.purple : P.pink);
        g.rect(x - 12, y + 11, 24, 3, P.pink);
        g.rect(x - 12, y - 6, 24, 12, P.bg);
        g.text('FUEL', x, y, { size: 8, color: P.fg, align: 'center', base: 'middle', bold: true });
      } else if (e.type === 'boat') {
        if (e.active) { g.alpha(0.5); g.rect(x - d * 22, y + 4, 8, 1, ripple); g.rect(x - d * 30, y + 2, 6, 1, ripple); g.alpha(1); }
        const hull = mix(P.fg, P.dim, 0.35);
        g.poly([x - 16, y - 3, x + 16, y - 3, x + 12, y + 5, x - 12, y + 5], hull);
        g.rect(x - 14, y - 3, 28, 1, P.fg);
        g.rect(x - 5 - d * 3, y - 9, 10, 6, foe);
        g.rect(x - 3 - d * 3, y - 8, 2, 2, water); g.rect(x + 1 - d * 3, y - 8, 2, 2, water);
        g.rect(x + d * 6 - 1, y - 12, 2, 9, hull);
      } else if (e.type === 'heli') {
        const bob = Math.sin(t * 6 + e.wy) * 1;
        const yy = y + bob;
        g.rect(d > 0 ? x - 20 : x + 6, yy - 2, 14, 3, foe); // tail boom
        g.rect(x - d * 20 - 1, yy - 5, 3, 7, Math.floor(t * 24) % 2 ? P.fg : foe); // tail rotor
        g.circle(x, yy, 6, foe);
        g.rect(x - 6, yy - 1, 12, 5, foe);
        g.rect(x + d * 2 - 2, yy - 3, 4, 3, P.fg); // canopy
        g.rect(x - 7, yy + 6, 14, 1, P.dim); // skid
        const rw = 4 + Math.abs(Math.sin(t * 30)) * 10;
        g.rect(x - rw, yy - 8, rw * 2, 2, P.fg); g.rect(x - 1, yy - 8, 2, 3, foe);
      } else {
        const j = foe;
        if (Math.floor(t * 30) % 2) g.rect(x - d * 10 - (d > 0 ? 4 : 0), y - 1, 4, 2, P.fg); // afterburner
        g.poly([x + d * 14, y, x - d * 2, y - 2, x - d * 10, y - 8, x - d * 8, y - 2, x - d * 10, y, x - d * 8, y + 2, x - d * 10, y + 8, x - d * 2, y + 2], j);
        g.rect(x + d * 4 - 2, y - 1, 4, 2, P.bg);
      }
    }
    for (const s of this.shots) { const y = this.sy(s.wy); g.rect(s.x - 1, y - 6, 2, 8, s.owner.color); g.rect(s.x - 0.5, y - 7, 1, 3, P.fg); }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const tilt = p.input.x, x = p.x, y = p.y;
      const pts = [x, y - 10, x + 3, y - 2, x + 11 - tilt * 3, y + 2, x + 3, y + 3, x + 5, y + 8, x - 5, y + 8, x - 3, y + 3, x - 11 - tilt * 3, y + 2, x - 3, y - 2];
      // shadow on the water below and to the right
      g.alpha(light ? 0.18 : 0.35); g.save(); g.translate(7, 9); g.poly(pts, light ? P.fg : P.bg); g.restore(); g.alpha(1);
      // engine flame, longer when speeding up
      const fl = 3 + Math.max(0, -p.input.y) * 4 + (Math.floor(t * 30) % 2) * 2;
      g.poly([x - 2, y + 8, x + 2, y + 8, x, y + 8 + fl], mix(p.color, P.fg, 0.5));
      g.glow(p.color, 8);
      g.poly(pts, p.color);
      g.noGlow();
      // light rim (dark in the light theme), so even a dark player colour reads on the water
      g.poly(pts, light ? P.fg : mix(P.fg, p.color, 0.45), true, 1);
      g.rect(x - 1, y - 5, 2, 4, mix(p.color, P.fg, 0.6)); // cockpit
    }
    // fuel gauge
    g.rect(220, 344, 200, 10, P.bg);
    g.rect(222, 346, 196 * this.fuel, 6, this.fuel < 0.25 ? P.red : P.yellow);
    for (let k = 1; k < 4; k++) g.rect(222 + 49 * k, 346, 1, 6, P.bg);
    g.text('E', 210, 344, { size: 9, color: P.fg, bold: true });
    g.text('F', 426, 344, { size: 9, color: P.fg, bold: true });
  }
  tree(g, x, y, h, c, land) {
    const r = 4 + h * 3;
    g.circle(x + 2, y + 2, r, land === c ? c : mix(c, land, 0.5));
    g.circle(x, y, r, c);
    g.circle(x - r / 3, y - r / 3, r / 3, mix(c, land, 0.45));
  }
}

// Stable pseudo-random 0..1 for a row index (so scenery stays put as the river scrolls).
function hash(i) {
  let h = Math.imul(i ^ 0x5bd1e995, 0x2c1b3c6d);
  h ^= h >>> 15; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export default {
  id: 'fuel-river',
  title: 'Fuel River',
  genre: 'Scrolling river shooter',
  blurb: 'Fly a squadron up a narrow, winding river. Shoot boats, choppers and jets, and blow up bridges to move on. The whole team shares one fuel tank, so fly over depots to fill it.',
  controls: 'Left/right: steer.  Up/down: speed up / slow down (the squad votes).  A: fire.  Don\'t touch the banks.',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['XX.bb.XX', 'XX.bb.XX', 'X..bb..X', 'X.bbbb.X', 'X.bbobbX', 'X.boooXX', 'X..bob.X', 'XX.bb.XX'],
  // Bot: look ahead up the river and keep to the channel that stays open (left or right of an
  // island). It lines up on the next enemy and shoots it, dodges what it can't shoot in time, and
  // heads for fuel depots when the tank gets low. Steers gently, so it doesn't overshoot into a bank.
  bot(g, p, m) {
    const look = (dy) => g.rowAt(p.wy + dy);
    const side = (look(110).il != null || look(0).il != null) ? (p.x < 320 ? -1 : 1) : 0;
    const span = (from, to, pad) => {
      let lo = -1e9, hi = 1e9;
      for (let dy = from; dy <= to; dy += 8) {
        const r = look(dy);
        let a = r.l + pad, b = r.r - pad;
        if (r.il != null) { if (side < 0) b = r.il - pad; else a = r.ir + pad; }
        lo = Math.max(lo, a); hi = Math.min(hi, b);
      }
      return [lo, hi];
    };
    let [lo, hi] = span(0, 100, 15);
    if (lo > hi) [lo, hi] = span(0, 40, 12);
    if (lo > hi) { const c = (lo + hi) / 2; lo = c; hi = c; }
    const scroll = 75 * g.diff.speed;
    const speedOf = (e) => (e.type === 'jet' ? 180 : e.type === 'heli' ? 55 : 40) * g.diff.speed;
    const at = (e, t) => (e.active ? e.x + e.dir * speedOf(e) * t : e.x);
    const ahead = g.ents.filter((e) => !e.gone && e.wy > p.wy - 10 && e.wy < p.wy + 240);
    const foes = ahead.filter((e) => e.type !== 'fuel' && e.type !== 'bridge');
    // the planes in this channel share its width: each has its own lane and sways a little by its own beat
    const GAP = 27, wing = Bot.mates(g, p).filter((q) => !side || (q.x < 320 ? -1 : 1) === side);
    const lane = wing.filter((q) => q.x < p.x || (q.x === p.x && q.i < p.i)).length, nw = wing.length + 1;
    let tx = lo + ((hi - lo) * (lane + 0.5)) / nw + (nw > 1 ? Math.sin(g.t * (0.8 + 0.27 * p.i) + p.i * 2) * Math.min(24, (hi - lo) / nw / 3) : 0);
    // a depot fills the shared tank and a target needs one plane: whoever is nearest goes, the others keep their lanes
    const nearest = (o) => !wing.some((q) => q.bot && Math.abs(q.x - o.x) < Math.abs(p.x - o.x));
    const fuel = g.fuel < 0.6 && ahead.filter((e) => e.type === 'fuel' && e.wy > p.wy + 20 && e.x > lo && e.x < hi && nearest(e)).sort((a, b) => a.wy - b.wy)[0];
    const prey = foes.filter((e) => nearest(e) && e.wy > p.wy + 50 && e.wy < p.wy + 200 && e.type !== 'jet').sort((a, b) => a.wy - b.wy)[0];
    if (fuel) tx = fuel.x;
    else if (prey) tx = at(prey, (prey.wy - p.wy) / 480);
    // dodge whatever will reach us soon (boats and helicopters may turn back, so keep wide)
    const threat = foes.filter((e) => e.wy < p.wy + 70 && (Math.abs(at(e, (e.wy - p.wy) / scroll) - p.x) < 30 || (e.type !== 'jet' && Math.abs(e.x - p.x) < 30)))[0];
    if (threat) { const fx = at(threat, (threat.wy - p.wy) / scroll); tx = fx > p.x ? fx - 46 : fx + 46; if (tx < lo || tx > hi) tx = fx > p.x ? fx + 46 : fx - 46; }
    // keep clear of the planes beside it (the banks come first)
    const l = Math.max(-1e9, ...wing.filter((q) => q.x < p.x || (q.x === p.x && q.i < p.i)).map((q) => q.x + GAP)), r = Math.min(1e9, ...wing.filter((q) => q.x > p.x || (q.x === p.x && q.i > p.i)).map((q) => q.x - GAP));
    if (!threat) tx = l > r ? (l + r) / 2 : Math.max(l, Math.min(r, tx));
    tx = Math.max(lo, Math.min(hi, tx + Bot.miss(m, 6)));
    const shoot = ahead.some((e) => e.type !== 'fuel' && Math.abs(at(e, (e.wy - p.wy) / 480) - p.x) < (e.type === 'bridge' ? e.w / 2 : 13));
    const d = tx - p.x;
    return { x: Math.abs(d) < 2 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 40), a: shoot };
  },
  Game: FuelRiver,
};
