// Shaft Rescue — fly a rotor-pack down a mine to reach a trapped miner. GPL-3.0-or-later.
import { Game } from '../game.js';
import { clamp } from '../util.js';
import { mix, foe } from '../gfx.js';

const T = 20, COLS = 32, BAND = 5, VIEW = 338;

class ShaftRescue extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'SHAFT';
    this.newLevel(1);
  }
  newLevel(w) {
    this.level = w;
    const bands = Math.min(9, 3 + w);
    const rows = 1 + bands * BAND;
    const m = [];
    for (let y = 0; y < rows; y++) m.push(new Array(COLS).fill(y === 0 ? 1 : 0));
    for (let y = 0; y < rows; y++) { m[y][0] = 1; m[y][COLS - 1] = 1; }
    this.critters = [];
    let entry = 3;
    for (let b = 0; b < bands; b++) {
      const top = 1 + b * BAND, slab = top + BAND - 1;
      const last = b === bands - 1;
      const right = entry < COLS / 2;
      const hole = last ? -1 : right ? this.r.int(22, 27) : this.r.int(3, 7);
      for (let x = 1; x < COLS - 1; x++) m[slab][x] = 1;
      if (!last) {
        for (let x = hole; x < hole + 3; x++) m[slab][x] = 0;
        if (w > 1 && this.r() < 0.35 + w * 0.05) { m[slab][hole - 1] = 3; m[slab][hole + 3] = 3; }
      }
      const target = last ? (right ? 28 : 3) : hole + 1;
      const lo = Math.min(entry, target) + 3, hi = Math.max(entry, target) - 3;
      const used = new Set();
      if (hi - lo > 2 && (last || this.r() < 0.55)) {
        const wx = this.r.int(lo, hi);
        for (let y = top; y < slab; y++) m[y][wx] = 2;
        used.add(wx);
      }
      if (hi - lo > 4 && this.r() < 0.3 + w * 0.06) {
        let lx = this.r.int(lo, hi);
        if (used.has(lx)) lx = lx + 1 <= hi ? lx + 1 : lx - 1;
        if (!used.has(lx)) { m[top][lx] = 3; m[top + 1][lx] = 3; used.add(lx); }
      }
      if (b > 0 && this.r() < (0.5 + w * 0.08) * this.diff.density) {
        const cx = this.r.int(lo, Math.max(lo, hi)) * T + 10;
        const kind = this.r() < 0.5 ? 'bat' : 'spider';
        this.critters.push({ kind, x: cx, y: (top + 1) * T + 10, base: (top + 1) * T, dir: this.r.sign(), ph: this.r() * 6 });
      }
      if (last) this.miner = { x: target * T + 10, y: slab * T - 12 };
      entry = last ? entry : hole + 1;
    }
    this.map = m;
    this.rows = rows;
    this.cam = 0;
    this.power = 1;
    this.dyn = [];
    for (const p of this.players) { p.bombs = 6; if (!p.out) { p.dead = false; this.spawn(p, true); p.inv = 2; } }
    this.say('SHAFT ' + w + ' — FIND THE MINER', 1.8);
  }
  spawn(p, fresh = false) {
    const lead = !fresh && this.players.find((q) => q !== p && !q.dead);
    if (lead) { p.x = lead.x; p.y = lead.y - 4; }
    else { p.x = 50 + p.i * 20; p.y = 40; }
    p.vx = 0; p.vy = 0; p.face = 1;
    this.power = Math.max(this.power, 0.35);
  }
  tile(tx, ty) {
    if (tx < 0 || tx >= COLS || ty < 0) return 1;
    if (ty >= this.rows) return 1;
    return this.map[ty][tx];
  }
  solidAt(x, y) { const t = this.tile(Math.floor(x / T), Math.floor(y / T)); return t; }
  boxHits(x, y, w, h) {
    let worst = 0;
    for (const [px, py] of [[x - w / 2, y - h], [x + w / 2, y - h], [x - w / 2, y - 0.01], [x + w / 2, y - 0.01], [x - w / 2, y - h / 2], [x + w / 2, y - h / 2]]) {
      const t = this.solidAt(px, py);
      if (t === 3) return 3;
      if (t) worst = t;
    }
    return worst;
  }
  update(dt) {
    if (this.over) return;
    this.power -= dt / (95 + 10 * (1 - this.diff.speed) * 10);
    this.extra = `POWER ${Math.max(0, Math.round(this.power * 100))}%`;
    if (this.power <= 0) {
      this.power = 0;
      for (const p of this.alive()) this.kill(p, { force: true });
      this.power = 1;
    }
    for (const p of this.players) {
      if (p.dead) continue;
      const inp = p.input;
      if (inp.x) p.face = Math.sign(inp.x);
      p.vx = inp.x * 115;
      if (inp.y < -0.3) { p.vy -= 950 * dt; p.rotor = true; } else p.rotor = false;
      p.vy += 520 * dt;
      p.vy = clamp(p.vy, -150, 220);
      // horizontal
      const nx = p.x + p.vx * dt;
      const hx = this.boxHits(nx, p.y, 12, 18);
      if (hx === 3) { this.kill(p); continue; }
      if (!hx) p.x = nx;
      const ny = p.y + p.vy * dt;
      const hy = this.boxHits(p.x, ny, 12, 18);
      if (hy === 3) { this.kill(p); continue; }
      if (!hy) p.y = ny; else { p.vy = 0; }
      p.laser = inp.a;
      if (p.laser) {
        if (Math.floor(this.t * 30) % 3 === 0) this.sfx('laser', 1.5);
        const x0 = p.x + p.face * 8, x1 = p.x + p.face * 80, ly = p.y - 12;
        for (const c of this.critters) {
          if (!c.dead && Math.abs(c.y - ly) < 10 && (c.x - x0) * p.face > -4 && (c.x - x1) * p.face < 0) {
            c.dead = true; this.add(50); this.burst(c.x, c.y, this.colors(this.pal).critter, 10); this.sfx('hit');
          }
        }
        // the laser slowly burns through breakable walls
        const tx = Math.floor((p.x + p.face * 16) / T), ty = Math.floor(ly / T);
        if (this.tile(tx, ty) === 2) {
          p.burn = (p.burn || 0) + dt;
          if (p.burn > 1.6) { this.blastWallColumn(tx, ty); p.burn = 0; }
        } else p.burn = 0;
      }
      if (inp.bp && p.bombs > 0) {
        p.bombs--;
        this.dyn.push({ x: p.x + p.face * 6, y: p.y - 4, t: 1.3 });
        this.sfx('tick');
      }
      for (const c of this.critters) if (!c.dead && Math.abs(c.x - p.x) < 12 && Math.abs(c.y - (p.y - 9)) < 14) this.kill(p);
      if (this.miner && Math.abs(p.x - this.miner.x) < 16 && Math.abs(p.y - this.miner.y - 12) < 24) {
        const bonus = Math.round(this.power * 1000 * this.level) + this.players.reduce((s, q) => s + q.bombs * 50, 0) + 1000;
        this.add(bonus);
        this.sfx('win');
        // a quick rescue, with over half the power left, earns an extra life (up to two more than you started with)
        const quick = this.power > 0.5 && this.lives < this.diff.lives + this.n + 1;
        this.newLevel(this.level + 1);
        if (quick) { this.lives++; this.say('SHAFT ' + this.level + '  ·  QUICK RESCUE, EXTRA LIFE', 1.8); this.sfx('extra'); }
        return;
      }
    }
    for (const c of this.critters) {
      if (c.dead) continue;
      c.ph += dt;
      if (c.kind === 'bat') {
        const nx = c.x + c.dir * 60 * this.diff.speed * dt;
        if (this.solidAt(nx + c.dir * 8, c.y)) c.dir *= -1; else c.x = nx;
        c.y = c.base + 20 + Math.sin(c.ph * 4) * 10;
      } else c.y = c.base + 10 + (Math.sin(c.ph * 1.6 * this.diff.speed) * 0.5 + 0.5) * 40;
    }
    this.critters = this.critters.filter((c) => !c.dead);
    for (const d of this.dyn) {
      d.t -= dt;
      if (d.t <= 0) {
        d.done = true;
        this.sfx('boom');
        this.shake = 0.3;
        this.burst(d.x, d.y, this.pal.orange, 30, 160);
        const tx0 = Math.floor(d.x / T), ty0 = Math.floor(d.y / T);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) if (this.tile(tx0 + dx, ty0 + dy) === 2) this.blastWallColumn(tx0 + dx, ty0 + dy);
        for (const c of this.critters) if (Math.hypot(c.x - d.x, c.y - d.y) < 50) { c.dead = true; this.add(75); }
        for (const p of this.players) if (!p.dead && Math.hypot(p.x - d.x, p.y - 9 - d.y) < 26) this.kill(p);
      }
    }
    this.dyn = this.dyn.filter((d) => !d.done);
    // camera follows the deepest player; stragglers are pulled along
    const alive = this.alive();
    if (alive.length) {
      const deep = Math.max(...alive.map((p) => p.y));
      const target = clamp(deep - 200, 0, this.rows * T - VIEW);
      this.cam += (target - this.cam) * Math.min(1, dt * 4);
      const lead = alive.find((p) => p.y === deep);
      for (const p of alive) if (p.y < this.cam + 10) { p.x = lead.x; p.y = lead.y - 2; p.inv = Math.max(p.inv, 0.6); }
    }
  }
  blastWallColumn(tx, ty) {
    // breakable walls come down as a whole column within their band
    let y = ty;
    while (this.tile(tx, y - 1) === 2) y--;
    while (this.tile(tx, y) === 2) { this.map[y][tx] = 0; this.burst(tx * T + 10, y * T + 10, this.pal.orange, 4); y++; }
    this.add(75);
  }
  // Derived colours, once per palette. Hazards and critters must never read as a player: their hues
  // come from foe() (orange where it is clear of every player colour, else pink/purple), and the
  // glowing walls carry hazard stripes, a pattern no player figure has.
  colors(P) {
    if (this._cp === P) return this._c;
    this._cp = P;
    const H = foe(P, ['orange', 'pink', 'purple']), K = foe(P, ['purple', 'pink']);
    const wood = mix(mix(P.orange, P.dim, 0.55), P.bg2, 0.2);
    this._c = {
      back: mix(P.bg, P.bg2, 0.45), beam: mix(P.line, P.bg, 0.55), rockDark: mix(P.line, P.bg, 0.45),
      wood, woodDark: mix(wood, P.bg, 0.45),
      haz: H, hot: mix(H, P.bg, 0.55), scorch: mix(H, P.bg, 0.3),
      critter: K, critterDark: mix(K, P.bg, 0.5),
      dyn: mix(H, P.bg, 0.2), overalls: mix(P.fg, P.bg2, 0.35),
    };
    return this._c;
  }
  draw(g) {
    const P = this.pal, C = this.colors(P), t = this.t;
    const oy = 22 - this.cam;
    const r0 = Math.max(0, Math.floor(this.cam / T)), r1 = Math.min(this.rows, r0 + 19);
    // back wall: mine timbering that scrolls a little slower than the rock (parallax)
    const by = 22 - this.cam * 0.6;
    g.rect(T, 22, (COLS - 2) * T, 338, C.back);
    for (let x = 4 * T; x < (COLS - 2) * T; x += 7 * T) g.rect(x, 22, 6, 338, C.beam);
    for (let k = Math.floor((this.cam * 0.6) / 90); k < Math.floor((this.cam * 0.6) / 90) + 6; k++) {
      const y = by + k * 90;
      if (y > 18 && y < 360) g.rect(T, y, (COLS - 2) * T, 4, C.beam);
    }
    const pulse = Math.sin(t * 5) * 0.5 + 0.5, haz = this._haz || (this._haz = []);
    haz.length = 0;
    for (let y = r0; y < r1; y++) for (let x = 0; x < COLS; x++) {
      const tl = this.map[y][x];
      if (!tl) continue;
      const sx = x * T, sy = y * T + oy, h = (x * 7 + y * 13) % 5;
      if (tl === 1) {
        g.rect(sx, sy, T, T, P.line);
        if (!this.tile(x, y - 1)) g.rect(sx, sy, T, 2, P.dim);
        if (!this.tile(x, y + 1)) g.rect(sx, sy + T - 2, T, 2, C.rockDark);
        if (h === 0) g.rect(sx + 4, sy + 8, 5, 2, C.rockDark);
        else if (h === 2) g.rect(sx + 12, sy + 12, 4, 3, C.rockDark);
        else if (h === 4) g.rect(sx + 3, sy + 14, 3, 2, P.dim);
      } else if (tl === 2) {
        g.rect(sx + 3, sy, T - 6, T, C.wood);
        g.rect(sx + 9, sy, 1, T, C.woodDark);
        g.rect(sx + 3, sy + 9, T - 6, 2, C.woodDark);
        g.rect(sx + 5, sy + 3, 1, 1, P.dim); g.rect(sx + 13, sy + 15, 1, 1, P.dim);
      } else haz.push(sx, sy);
    }
    // glowing walls: a dark block with crawling hazard stripes and a bright rim, all in one path
    if (haz.length) {
      const c = g.ctx, o = (t * 12) % 10;
      for (let i = 0; i < haz.length; i += 2) g.rect(haz[i], haz[i + 1], T, T, C.hot);
      c.strokeStyle = C.haz; c.lineWidth = 3; c.lineCap = 'butt';
      c.globalAlpha = 0.55 + pulse * 0.35;
      c.beginPath();
      for (let i = 0; i < haz.length; i += 2) {
        const sx = haz[i], sy = haz[i + 1];
        for (let a = o + 2; a < 2 * T; a += 10) {
          if (a <= T) { c.moveTo(sx + a, sy); c.lineTo(sx, sy + a); }
          else { c.moveTo(sx + T, sy + a - T); c.lineTo(sx + a - T, sy + T); }
        }
      }
      c.stroke();
      c.globalAlpha = 1;
      for (let i = 0; i < haz.length; i += 2) g.frame(haz[i], haz[i + 1], T, T, C.haz, 1);
    }
    // laser scorch on wood being burnt
    for (const p of this.players) {
      if (p.dead || !p.laser || !(p.burn > 0)) continue;
      const tx = Math.floor((p.x + p.face * 16) / T), ty = Math.floor((p.y - 12) / T);
      g.alpha(Math.min(1, p.burn / 1.6));
      g.rect(tx * T + 3, ty * T + oy, T - 6, T, C.scorch);
      g.alpha(1);
    }
    if (this.miner) {
      const m = this.miner, my = m.y + oy;
      const wave = Math.floor(t * 4) % 2 ? ['XooX', '.XX.'] : ['.oo.', 'XXXX'];
      g.sprite(['.HH.', 'HHHH', ...wave, '.XX.', '.XX.', 'X..X'], m.x, my - 1, 3, { X: C.overalls, o: P.fg, H: P.dim });
      g.glow(P.yellow, 8);
      g.rect(m.x - 1, my - 13, 3, 2, P.yellow);
      g.noGlow();
      if (Math.floor(t * 2) % 2) g.text('HELP!', m.x, my - 28, { size: 8, color: P.yellow, align: 'center', bold: true });
    }
    for (const c of this.critters) {
      const y = c.y + oy;
      if (c.kind === 'bat') {
        const f = Math.floor(t * 10) % 2;
        g.poly([c.x - 11, y - (f ? 6 : -3), c.x - 6, y - 1, c.x - 3, y + 2, c.x, y - 2, c.x + 3, y + 2, c.x + 6, y - 1, c.x + 11, y - (f ? 6 : -3), c.x + 4, y + 4, c.x, y + 3, c.x - 4, y + 4], C.critter);
        g.circle(c.x, y + 1, 3.5, C.critterDark);
        g.rect(c.x - 2, y, 1, 1, P.fg); g.rect(c.x + 1, y, 1, 1, P.fg);
      } else {
        g.line(c.x, c.base + oy, c.x, y - 5, P.dim, 1);
        const lw = Math.sin(t * 8 + c.ph) * 1.5;
        for (let k = 0; k < 4; k++) {
          const ly = y - 3 + k * 2.5, s = 9 + (k === 1 || k === 2 ? 1 : 0);
          g.line(c.x - 3, ly, c.x - s, ly + (k - 1.5) * 2 + lw, C.critter, 1.5);
          g.line(c.x + 3, ly, c.x + s, ly + (k - 1.5) * 2 - lw, C.critter, 1.5);
        }
        g.circle(c.x, y, 6, C.critter);
        g.circle(c.x, y + 1, 3, C.critterDark);
        g.rect(c.x - 3, y - 4, 2, 2, P.fg); g.rect(c.x + 1, y - 4, 2, 2, P.fg);
      }
    }
    for (const d of this.dyn) {
      const dy = d.y + oy;
      g.rect(d.x - 2, dy - 8, 4, 10, C.dyn);
      g.rect(d.x - 2, dy - 5, 4, 2, P.fg);
      g.line(d.x, dy - 8, d.x + 1, dy - 11, P.dim, 1);
      if (Math.floor(d.t * 10) % 2) { g.glow(P.yellow, 6); g.rect(d.x, dy - 13, 2, 2, P.yellow); g.noGlow(); }
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const y = p.y + oy, f = p.face;
      if (!p.cols || p.cols.c !== p.color || p.cols.P !== P) p.cols = { c: p.color, P, helm: mix(p.color, P.bg, 0.35), pack: mix(p.color, P.fg, 0.45) };
      g.glow(p.color, 6);
      // body (10x16): helmet, visor, suit, rotor pack on the back, legs
      g.rect(p.x - 5, y - 16, 10, 12, p.color);
      g.rect(p.x - 5, y - 4, 4, 4, p.color);
      g.rect(p.x + 1, y - 4, 4, 4, p.color);
      g.noGlow();
      g.rect(p.x - 5, y - 16, 10, 3, p.cols.helm);
      g.rect(p.x - 3 + f * 2, y - 13, 4, 3, P.bg);
      g.rect(p.x - 1 + f * 4, y - 12, 1, 1, P.fg);
      g.rect(p.x - f * 6 - 2, y - 13, 4, 8, p.cols.pack);
      g.rect(p.x - 5, y - 6, 10, 1, p.cols.helm);
      // rotor: mast and blades (blurred while lifting)
      g.rect(p.x - 1, y - 19, 2, 3, P.fg);
      if (p.rotor) {
        const ph = Math.floor(t * 30) % 3;
        g.alpha(0.45); g.rect(p.x - 9, y - 21, 18, 2, P.fg); g.alpha(1);
        g.rect(p.x - (ph === 0 ? 9 : ph === 1 ? 4 : 1), y - 21, ph === 0 ? 18 : ph === 1 ? 8 : 2, 2, P.fg);
      } else g.rect(p.x - 6, y - 21, 12, 2, P.fg);
      if (p.laser) {
        const x0 = p.x + f * 8, x1 = p.x + f * 80;
        g.glow(p.color, 10);
        g.line(x0, y - 12, x1, y - 12, p.cols.pack, 3);
        g.noGlow();
        g.line(x0, y - 12, x1, y - 12, Math.floor(t * 40) % 2 ? P.fg : p.cols.pack, 1);
        g.circle(x1, y - 12, 2 + (Math.floor(t * 30) % 2), P.fg);
      }
    }
    // power bar and dynamite counts
    g.rect(10, 344, 150, 8, P.bg);
    g.frame(9, 343, 152, 10, P.line);
    g.rect(11, 345, 148 * this.power, 6, this.power < 0.25 ? (Math.floor(t * 4) % 2 ? P.red : P.orange) : P.green);
    this.players.forEach((p, i) => {
      for (let k = 0; k < p.bombs; k++) { g.rect(180 + i * 70 + k * 8, 344, 4, 9, p.color); g.rect(180 + i * 70 + k * 8, 347, 4, 2, P.bg); }
    });
  }
}

export default {
  id: 'shaft-rescue',
  title: 'Shaft Rescue',
  genre: 'Cave flyer',
  blurb: 'A miner is trapped at the bottom of a collapsing shaft. Fly down on rotor-packs, burn critters with your helmet laser, and blast through wooden walls with dynamite. Never touch the glowing walls.',
  controls: 'Left/right: move.  Hold up: rotor lift.  A: laser (also slowly burns wood).  B: drop dynamite, then step away!',
  icon: ['..oooo..', '...o....', '..XXX...', '..XoX...', '..XXX...', '..X.X...', 'dd....dd', 'dd..y.dd'],
  Game: ShaftRescue,
};
