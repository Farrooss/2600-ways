// Drift Field — break up drifting rocks in a wrap-around void. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { wrap } from '../util.js';
import { mix } from '../gfx.js';

const TOPY = 22, FH = 338;
const SIZES = [0, 9, 17, 28];
const PTS = [0, 100, 50, 20];
// Background stars in three depths, made once from a local generator (the game's random stays untouched).
const STARS = [];
{ let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) STARS.push({ x: rnd() * 640, y: TOPY + rnd() * FH, z: 1 + Math.floor(rnd() * 3), ph: rnd() * 6.28 }); }

class DriftField extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'FIELD';
    // Versus: a score battle where shots also hit rival ships (+300). Own lives; highest score wins.
    this.versusEnd = 'score';
    this.players.forEach((p) => { this.spawn(p); p.cool = 0; p.hyper = 0; p.inv = 2; });
    this.shots = [];
    this.rocks = [];
    this.saucer = null;
    this.saucerT = 18;
    this.nextLife = 10000; // co-op: an extra ship every 10,000 points
    this.newField(1);
  }
  spawn(p) {
    p.x = this.spread(p.i, 220, 420); p.y = 190; p.vx = 0; p.vy = 0; p.a = -Math.PI / 2;
    // coming back: appear in the clearest part of the field, away from rocks and the saucer
    if (this.rocks && this.rocks.length) {
      const room = (x, y) => Math.min(...this.rocks.map((r) => Math.hypot(r.x - x, r.y - y) - r.r), this.saucer ? Math.hypot(this.saucer.x - x, this.saucer.y - y) : 1e9);
      let best = room(p.x, p.y);
      for (let k = 0; k < 16; k++) {
        const x = 60 + this.r() * 520, y = TOPY + 40 + this.r() * (FH - 80), d = room(x, y);
        if (d > best + 20) { best = d; p.x = x; p.y = y; }
      }
    }
  }
  newField(w) {
    this.level = w;
    const n = Math.round((3 + w) * Math.max(0.7, this.diff.density ** 0.6) * (0.8 + 0.2 * this.crowd)); // harder settings add rocks more gently
    for (let i = 0; i < n; i++) {
      let x, y;
      do { x = this.r() * 640; y = TOPY + this.r() * FH; } while (this.players.some((p) => Math.hypot(p.x - x, p.y - y) < 120));
      this.addRock(x, y, 3);
    }
    this.say('FIELD ' + w, 1.2);
  }
  addRock(x, y, size) {
    const a = this.r() * Math.PI * 2, sp = (20 + this.r() * 40 + (3 - size) * 16) * (1 + (this.diff.speed - 1) * 0.7) * (1 + Math.min(this.level, 10) * 0.04);
    const pts = [];
    const k = 9 + Math.floor(this.r() * 4);
    for (let i = 0; i < k; i++) pts.push(0.72 + this.r() * 0.35);
    this.rocks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size, r: SIZES[size], rot: 0, spin: this.r.range(-1.5, 1.5), pts });
  }
  update(dt) {
    if (this.over) return;
    for (const p of this.players) {
      if (p.dead) continue;
      const inp = p.input;
      p.a += inp.x * 4.6 * dt;
      if (inp.y < -0.3) {
        p.vx += Math.cos(p.a) * 260 * dt;
        p.vy += Math.sin(p.a) * 260 * dt;
        p.thrust = true;
        if (this.r() < 0.3) this.sfx('engine');
      } else p.thrust = false;
      if (inp.y > 0.3) { p.vx *= 1 - 2.5 * dt; p.vy *= 1 - 2.5 * dt; }
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 260) { p.vx *= 260 / sp; p.vy *= 260 / sp; }
      p.vx *= 1 - 0.35 * dt; p.vy *= 1 - 0.35 * dt;
      p.x = wrap(p.x + p.vx * dt, 640);
      p.y = TOPY + wrap(p.y - TOPY + p.vy * dt, FH);
      p.cool -= dt;
      if (inp.ap && p.cool <= 0 && this.shots.filter((s) => s.owner === p).length < 5) {
        this.shots.push({ x: p.x + Math.cos(p.a) * 10, y: p.y + Math.sin(p.a) * 10, vx: Math.cos(p.a) * 420 + p.vx, vy: Math.sin(p.a) * 420 + p.vy, life: 0.9, owner: p });
        p.cool = 0.14;
        this.sfx('shoot');
      }
      if (inp.bp) {
        // Hyperspace jump to a random spot.
        p.x = this.r() * 640; p.y = TOPY + this.r() * FH; p.vx = p.vy = 0;
        this.sfx('power');
        if (!this.diff.assist && this.r() < 0.08) this.kill(p);
      }
    }
    for (const s of this.shots) {
      s.x = wrap(s.x + s.vx * dt, 640);
      s.y = TOPY + wrap(s.y - TOPY + s.vy * dt, FH);
      s.life -= dt;
    }
    for (const r of this.rocks) {
      r.x = wrap(r.x + r.vx * dt, 640);
      r.y = TOPY + wrap(r.y - TOPY + r.vy * dt, FH);
      r.rot += r.spin * dt;
    }
    // collisions
    const born = [];
    for (const r of this.rocks) {
      for (const s of this.shots) {
        if (s.life > 0 && !r.dead && Math.hypot(s.x - r.x, s.y - r.y) < r.r) {
          s.life = 0;
          this.breakRock(r, born, s.owner);
        }
      }
      for (const p of this.players) {
        if (!p.dead && !r.dead && p.inv <= 0 && Math.hypot(p.x - r.x, p.y - r.y) < r.r + 6) {
          this.kill(p);
          this.breakRock(r, born, p);
        }
      }
    }
    this.rocks = this.rocks.filter((r) => !r.dead).concat(born);
    this.shots = this.shots.filter((s) => s.life > 0);
    // saucer
    this.saucerT -= dt;
    if (this.saucerT <= 0 && !this.saucer) {
      const d = this.r.sign();
      this.saucer = { x: d > 0 ? 0 : 640, y: TOPY + 30 + this.r() * 280, vx: d * 80 * this.diff.speed, fire: 1.5, small: this.level > 2 && this.r() < 0.5 };
      this.saucerT = 20 + this.r() * 10;
    }
    const sc = this.saucer;
    if (sc) {
      sc.x += sc.vx * dt;
      sc.y = TOPY + wrap(sc.y - TOPY + Math.sin(this.t * 2) * 40 * dt, FH);
      sc.fire -= dt;
      if (sc.fire <= 0) {
        sc.fire = 1.4 / this.diff.density;
        const tg = this.alive();
        let a = this.r() * Math.PI * 2;
        if (tg.length && (sc.small || this.r() < this.diff.aim * 0.5)) { const t = this.r.pick(tg); a = Math.atan2(t.y - sc.y, t.x - sc.x) + this.r.range(-0.2, 0.2); }
        this.shots.push({ x: sc.x, y: sc.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, life: 1.4, owner: null });
        this.sfx('laser', 0.6);
      }
      if (sc.x < -20 || sc.x > 660) this.saucer = null;
      for (const s of this.shots) {
        if (this.saucer && s.owner && s.life > 0 && Math.hypot(s.x - sc.x, s.y - sc.y) < (sc.small ? 8 : 14)) {
          s.life = 0; this.add(sc.small ? 1000 : 200, s.owner); this.burst(sc.x, sc.y, this.cols().ufo, 20); this.saucer = null; this.sfx('boom');
        }
      }
    }
    for (const s of this.shots) {
      if (s.life <= 0) continue;
      if (s.owner && !this.versus) continue;
      for (const p of this.players) {
        if (p === s.owner || p.dead || s.life <= 0 || Math.hypot(s.x - p.x, s.y - p.y) >= 8) continue;
        if (s.owner && p.inv > 0) continue;
        s.life = 0;
        if (this.kill(p) && s.owner) { this.add(300, s.owner); this.say('P' + (s.owner.i + 1) + ' HITS P' + (p.i + 1), 0.8); }
      }
    }
    if (!this.rocks.length) { this.add(this.level * 250); this.newField(this.level + 1); }
    if (!this.versus && this.score >= this.nextLife) { this.nextLife += 10000; this.lives++; this.say('EXTRA SHIP!', 1.2); this.sfx('extra'); }
  }
  breakRock(r, born, by) {
    r.dead = true;
    this.add(PTS[r.size], by);
    this.burst(r.x, r.y, this.cols().rock, 6 + r.size * 3);
    this.sfx(r.size === 3 ? 'boom' : 'smallboom');
    if (r.size > 1) for (let i = 0; i < 2; i++) {
      const before = this.rocks.length;
      this.addRock(r.x, r.y, r.size - 1);
      born.push(this.rocks.pop());
      void before;
    }
  }
  // Hazard colours: never a player's colour in any theme (fg/dim/purple/pink mixes, checked against FOE_GAP).
  cols() {
    const P = this.pal;
    if (this._colP !== P) {
      this._colP = P;
      // rocks: a pale pink-grey line (a light grey-violet on light themes so they don't look heavy)
      const ufo = mix(P.purple, P.pink, 0.5), rock = P.mode === 'light' ? mix(P.dim, P.purple, 0.3) : mix(P.fg, P.pink, 0.3);
      this._c = {
        rock, rockFill: mix(P.bg, P.bg2, 0.8), crater: mix(rock, P.bg, 0.55),
        ufo, ufoFill: mix(ufo, P.bg, 0.6), dome: mix(ufo, P.fg, 0.5), ufoShot: mix(P.fg, P.pink, 0.4),
        flame: mix(P.orange, P.fg, 0.3), ship: {},
      };
    }
    return this._c;
  }
  rockPath(ctx, r, x, y) {
    const n = r.pts.length;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = r.rot + (i / n) * Math.PI * 2, k = r.r * r.pts[i];
      if (i) ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    ctx.closePath();
  }
  drawRock(g, C, r, x, y) {
    const ctx = g.ctx;
    this.rockPath(ctx, r, x, y);
    ctx.fillStyle = C.rockFill; ctx.fill();
    // two craters that turn with the rock (placed from its own shape numbers)
    for (let i = 0; i < 2; i++) {
      const a = r.rot + r.pts[i] * 7 + i * 2.6, d = r.r * (0.25 + (r.pts[i + 2] - 0.72) * 0.9);
      g.ring(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(1.5, r.r * (0.12 + (r.pts[i + 4] - 0.72) * 0.3)), C.crater, 1);
    }
    g.glow(C.rock, 6);
    this.rockPath(ctx, r, x, y);
    ctx.strokeStyle = C.rock; ctx.lineWidth = 1.5; ctx.stroke();
    g.noGlow();
  }
  draw(g) {
    const P = this.pal, t = this.t, C = this.cols(), ctx = g.ctx;
    // deep space: faint nebula clouds and slowly drifting stars (nearer ones drift faster)
    g.save();
    g.clip(0, TOPY, 640, FH);
    g.alpha(0.012);
    for (let i = 1; i <= 6; i++) { g.circle(150, 130, 20 * i, P.purple); g.circle(500, 270, 25 * i, P.cyan); g.circle(430, 90, 13 * i, P.pink); }
    for (const s of STARS) {
      const x = wrap(s.x - t * 3 * s.z, 640);
      g.alpha(s.z === 3 ? 0.55 + 0.3 * Math.sin(t * 2 + s.ph) : 0.2 * s.z + 0.1);
      g.rect(x, s.y, s.z === 3 ? 2 : 1, s.z === 3 ? 2 : 1, P.dim);
    }
    g.alpha(1);
    // rocks, drawn again on the far side when they cross an edge
    for (const r of this.rocks) {
      this.drawRock(g, C, r, r.x, r.y);
      const ex = r.x < r.r ? 640 : r.x > 640 - r.r ? -640 : 0;
      const ey = r.y < TOPY + r.r ? FH : r.y > TOPY + FH - r.r ? -FH : 0;
      if (ex) this.drawRock(g, C, r, r.x + ex, r.y);
      if (ey) this.drawRock(g, C, r, r.x, r.y + ey);
      if (ex && ey) this.drawRock(g, C, r, r.x + ex, r.y + ey);
    }
    if (this.saucer) {
      const s = this.saucer, k = s.small ? 0.6 : 1;
      const body = [s.x - 14 * k, s.y, s.x - 6 * k, s.y - 4 * k, s.x + 6 * k, s.y - 4 * k, s.x + 14 * k, s.y, s.x + 6 * k, s.y + 5 * k, s.x - 6 * k, s.y + 5 * k];
      ctx.fillStyle = C.dome; ctx.beginPath(); ctx.arc(s.x, s.y - 4 * k, 5 * k, Math.PI, 0); ctx.fill();
      g.poly(body, C.ufoFill);
      g.glow(C.ufo, 8);
      g.poly(body, C.ufo, true, 1.5);
      g.noGlow();
      g.line(s.x - 14 * k, s.y, s.x + 14 * k, s.y, C.ufo, 1);
      const on = Math.floor(t * 8) % 3;
      for (let i = 0; i < 3; i++) g.rect(s.x + (i - 1) * 6 * k - 1, s.y + 1.5 * k, 2, 2, i === on ? P.fg : C.ufo);
    }
    // shots: players fire streaks in their colour, the saucer fires spinning sparks
    for (const s of this.shots) {
      if (s.owner) {
        g.line(s.x - s.vx * 0.016, s.y - s.vy * 0.016, s.x, s.y, s.owner.color, 2);
        g.rect(s.x - 1, s.y - 1, 2, 2, P.fg);
      } else {
        const a = t * 12, c = Math.cos(a) * 3.5, n = Math.sin(a) * 3.5;
        g.glow(C.ufoShot, 6);
        g.poly([s.x + c, s.y + n, s.x - n, s.y + c, s.x - c, s.y - n, s.x + n, s.y - c], C.ufoShot);
        g.noGlow();
      }
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const c = Math.cos(p.a), s = Math.sin(p.a);
      const X = (fx, fy) => p.x + c * fx - s * fy, Y = (fx, fy) => p.y + s * fx + c * fy;
      let fill = C.ship[p.color];
      if (!fill) fill = C.ship[p.color] = mix(p.color, P.bg, 0.65);
      if (p.thrust) {
        const L = 12 + 4 * Math.sin(t * 47 + p.i) + (Math.floor(t * 20) % 2) * 3;
        g.glow(C.flame, 8);
        g.poly([X(-6, -3.5), Y(-6, -3.5), X(-L, 0), Y(-L, 0), X(-6, 3.5), Y(-6, 3.5)], C.flame);
        g.poly([X(-6, -1.5), Y(-6, -1.5), X(-L * 0.6, 0), Y(-L * 0.6, 0), X(-6, 1.5), Y(-6, 1.5)], P.fg);
      }
      const hull = [X(11, 0), Y(11, 0), X(-8, -7), Y(-8, -7), X(-4, 0), Y(-4, 0), X(-8, 7), Y(-8, 7)];
      g.noGlow();
      g.poly(hull, fill);
      g.glow(p.color, 8);
      g.poly(hull, p.color, true, 2);
      g.noGlow();
      g.circle(X(3, 0), Y(3, 0), 1.6, P.fg);
      if (p.inv > 0) { g.alpha(0.35); g.ring(p.x, p.y, 14, p.color, 1.5); g.alpha(1); }
    }
    g.noGlow();
    g.restore();
  }
}

export default {
  id: 'drift-field',
  title: 'Drift Field',
  genre: 'Vector space shooter',
  blurb: 'Drift through a wrap-around asteroid belt. Big rocks split into smaller, faster ones. Watch for the saucer: it shoots back.',
  controls: 'Left/right: turn.  Up: thrust.  Down: brake.  A: fire.  B: hyperspace jump.',
  versus: 'Score battle: your shots hit rivals too (+300). Own lives; highest score wins.',
  icon: ['..XXX...', '.X...X..', 'X.....X.', 'X....X..', '.XXXX...', '......o.', '.....ooo', '......o.'],
  // Bot: get out of the way of rocks about to hit it; otherwise turn toward the nearest target
  // (rocks, the saucer, and in versus its rivals), aim ahead of it and fire. Stays slow.
  bot(g, p, m) {
    const dw = (a, b, w) => { let d = a - b; if (d > w / 2) d -= w; if (d < -w / 2) d += w; return d; };
    const rel = (o) => ({ dx: dw(o.x, p.x, 640), dy: dw(o.y, p.y, 338) });
    for (const r of g.rocks) {
      const { dx, dy } = rel(r), d = Math.hypot(dx, dy);
      const closing = -(dx * (r.vx - p.vx) + dy * (r.vy - p.vy)) / (d || 1);
      if (d < r.r + 40 + closing * 0.4 && closing > 10) {
        // turn side-on to the rock and thrust away
        const away = Math.atan2(-dy, -dx) + (m.side || (m.side = m.rnd() < 0.5 ? 0.6 : -0.6));
        const t = Bot.turn(p, p.x + Math.cos(away), p.y + Math.sin(away), 'a', 0.3);
        return { x: t.x, y: t.err < 0.9 ? -1 : 0 };
      }
    }
    m.side = 0;
    const targets = [...g.rocks, ...(g.saucer ? [g.saucer] : []), ...(g.versus ? g.players.filter((q) => q !== p && !q.dead && q.inv <= 0) : [])];
    let best = null, bd = 1e9;
    for (const o of targets) { const { dx, dy } = rel(o); const d = Math.hypot(dx, dy) - (o.r || 0) * 2; if (d < bd) { bd = d; best = o; } }
    const slow = Math.hypot(p.vx, p.vy) > 90 ? 1 : 0;
    if (!best) return { y: slow };
    const { dx, dy } = rel(best), tt = Math.hypot(dx, dy) / 420;
    const ax = p.x + dx + ((best.vx || 0) - p.vx) * tt + Bot.miss(m, 30), ay = p.y + dy + ((best.vy || 0) - p.vy) * tt + Bot.miss(m, 30);
    const t = Bot.turn(p, ax, ay, 'a', 0.05);
    const far = Math.hypot(dx, dy) > 260;
    return { x: t.x, y: far && t.err < 0.3 && !slow ? -1 : slow, a: t.err < 0.14 && !far, tap: true, holdDir: true };
  },
  Game: DriftField,
};
