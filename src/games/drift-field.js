// Drift Field — break up drifting rocks in a wrap-around void. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { wrap } from '../util.js';

const TOPY = 22, FH = 338;
const SIZES = [0, 9, 17, 28];
const PTS = [0, 100, 50, 20];

class DriftField extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'FIELD';
    // Versus: a score battle where shots also hit rival ships (+300). Own lives; highest score wins.
    this.versusEnd = 'score';
    this.players.forEach((p) => { this.spawn(p); p.cool = 0; p.hyper = 0; });
    this.shots = [];
    this.rocks = [];
    this.saucer = null;
    this.saucerT = 18;
    this.newField(1);
  }
  spawn(p) {
    p.x = this.spread(p.i, 220, 420); p.y = 190; p.vx = 0; p.vy = 0; p.a = -Math.PI / 2;
  }
  newField(w) {
    this.level = w;
    const n = Math.round((3 + w) * Math.max(0.7, this.diff.density) * (0.8 + 0.2 * this.crowd));
    for (let i = 0; i < n; i++) {
      let x, y;
      do { x = this.r() * 640; y = TOPY + this.r() * FH; } while (this.players.some((p) => Math.hypot(p.x - x, p.y - y) < 120));
      this.addRock(x, y, 3);
    }
    this.say('FIELD ' + w, 1.2);
  }
  addRock(x, y, size) {
    const a = this.r() * Math.PI * 2, sp = (20 + this.r() * 40 + (3 - size) * 22) * this.diff.speed * (1 + this.level * 0.04);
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
          s.life = 0; this.add(sc.small ? 1000 : 200, s.owner); this.burst(sc.x, sc.y, this.pal.red, 20); this.saucer = null; this.sfx('boom');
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
  }
  breakRock(r, born, by) {
    r.dead = true;
    this.add(PTS[r.size], by);
    this.burst(r.x, r.y, this.pal.fg, 6 + r.size * 3);
    this.sfx(r.size === 3 ? 'boom' : 'smallboom');
    if (r.size > 1) for (let i = 0; i < 2; i++) {
      const before = this.rocks.length;
      this.addRock(r.x, r.y, r.size - 1);
      born.push(this.rocks.pop());
      void before;
    }
  }
  draw(g) {
    const P = this.pal;
    g.glow(P.fg, 6);
    for (const r of this.rocks) {
      const pts = [];
      for (let i = 0; i < r.pts.length; i++) {
        const a = r.rot + (i / r.pts.length) * Math.PI * 2;
        pts.push(r.x + Math.cos(a) * r.r * r.pts[i], r.y + Math.sin(a) * r.r * r.pts[i]);
      }
      g.poly(pts, P.fg, true, 1.5);
    }
    if (this.saucer) {
      const s = this.saucer, k = s.small ? 0.6 : 1;
      g.glow(P.red, 8);
      g.poly([s.x - 14 * k, s.y, s.x - 6 * k, s.y - 5 * k, s.x + 6 * k, s.y - 5 * k, s.x + 14 * k, s.y, s.x + 6 * k, s.y + 5 * k, s.x - 6 * k, s.y + 5 * k], P.red, true, 1.5);
      g.line(s.x - 14 * k, s.y, s.x + 14 * k, s.y, P.red, 1);
    }
    for (const s of this.shots) g.rect(s.x - 1.5, s.y - 1.5, 3, 3, s.owner ? s.owner.color : P.red);
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      const c = Math.cos(p.a), s = Math.sin(p.a);
      const pt = (fx, fy) => [p.x + c * fx - s * fy, p.y + s * fx + c * fy];
      g.glow(p.color, 8);
      g.poly([...pt(11, 0), ...pt(-8, -7), ...pt(-4, 0), ...pt(-8, 7)], p.color, true, 2);
      if (p.thrust && Math.floor(this.t * 20) % 2) g.poly([...pt(-6, -3), ...pt(-13, 0), ...pt(-6, 3)], P.orange, true, 1.5);
    }
    g.noGlow();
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
