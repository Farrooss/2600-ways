// Four Walls — paddles on every side, a brick fortress in the middle. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix, foe, playerGap, FOE_GAP } from '../gfx.js';

const L = 0, R = 640, T = 22, B = 360;
const PL = 70; // paddle length
const BX = 16, BY = 11; // brick grid: the fortress is wider than tall, so the top and bottom walls get as
// much room to react as the side walls
const FEW = 0.3; // with this share of the bricks (at least 6) left the gem is open: hitting it brings the rest down
const LIFE_EVERY = 2500; // co-op: an extra life every this many points (and one for every fortress)
// side: 0 bottom, 1 top, 2 left, 3 right
const SIDES_BY_COUNT = [[0], [2, 3], [0, 1, 2], [0, 1, 2, 3]]; // two players face each other left and right

class FourWalls extends Game {
  constructor(s) {
    super(s);
    this.balls = [];
    this.players.forEach((p, i) => { p.side = SIDES_BY_COUNT[this.n - 1][i]; p.pos = p.side < 2 ? 320 : 190; });
    if (this.versus) {
      // Versus: each wall has its own shields. A ball past your paddle breaks one; at zero you're out
      // and your wall turns solid. Last wall standing wins.
      const shields = this.diff.assist ? 7 : 5;
      for (const p of this.players) p.lives = shields;
      this.showLives = false;
      this.levelLabel = '';
      this.extraBallT = 25;
    }
    // Co-op with two or more players: a fortress starts with one ball. Another joins every GAP
    // seconds, up to one per player; a lost ball takes the count back down by one (a breather).
    this.ramp = !this.versus && this.n > 1;
    this.gap = 15 / this.diff.density;
    this.server = 0;
    this.nextLife = LIFE_EVERY;
    this.newLevel(1);
  }
  vsLabel(p) { return 'P' + (p.i + 1) + (p.out ? ' OUT' : ' SHIELDS ' + p.lives); }
  standings() {
    const rows = [...this.players].sort((a, b) => (b.out ? b.outAt : 1e9) - (a.out ? a.outAt : 1e9) || b.lives - a.lives || b.score - a.score);
    return this.resultFrom(rows, (p) => (p.out ? p.outAt : 1e9), (p) => (p.out ? 'out' : p.lives + ' shields left'));
  }
  spawn(p) {
    p.pos = p.side < 2 ? 320 : 190;
    this.serve(p);
  }
  newLevel(w) {
    this.level = w;
    this.bricks = [];
    // alone you guard only the bottom wall: the fortress sits high up, so a ball takes longer to come back
    const cx = 320, cy = this.n === 1 ? 128 : 191;
    // rings per fortress: 3, 3, 4, 4, 5, 5, 6… (one fewer alone, with a single paddle to send the ball back)
    const rings = Math.min(6, 2 + Math.ceil(w / 2) - (this.n === 1 ? 1 : 0));
    for (let ring = rings; ring >= 1; ring--) {
      const hx = ring * BX + 6, hy = ring * BY + 5;
      for (let x = -hx; x < hx; x += BX) for (let y = -hy; y < hy; y += BY) {
        const onEdge = x < -hx + BX || x >= hx - BX - 2 || y < -hy + BY || y >= hy - BY - 2;
        if (!onEdge) continue;
        if (this.bricks.some((b) => b.x === cx + x && b.y === cy + y)) continue;
        const hp = w > 2 && ring === rings ? 2 : 1;
        this.bricks.push({ x: cx + x, y: cy + y, w: BX - 2, h: BY - 2, hp, ring, power: this.r() < 0.09 });
      }
    }
    this.startBricks = this.bricks.length;
    this.core = { x: cx, y: cy, r: 7 };
    this.balls = [];
    if (this.ramp) { this.ballT = 0; this.serveNext(); }
    else for (const p of this.players) if (!p.out) this.serve(p);
    this.say('FORTRESS ' + w, 1.5);
  }
  serve(p) {
    this.balls = this.balls.filter((b) => b.held !== p);
    // co-op team: a new ball sits on the paddle for a moment before it can go, and starts slower
    this.balls.push({ x: 0, y: 0, vx: 0, vy: 0, held: p, owner: p, wait: this.ramp ? 1.5 : 0 });
  }
  // co-op ramp: how many balls may be in play now, and serve the next one in turn
  allowance() { return Math.min(this.n, 1 + Math.floor(this.ballT / this.gap)); }
  serveNext(p) {
    if (!p || this.balls.some((o) => o.held === p)) {
      const free = this.players.filter((q) => !this.balls.some((o) => o.held === q));
      if (!free.length) return;
      p = free[this.server++ % free.length];
    }
    this.serve(p);
  }
  // Slow enough to follow with four paddles; a little faster each fortress.
  speed() { return (150 + Math.min(this.level, 8) * 8) * this.diff.speed; }
  // Co-op points also earn lives: one more every LIFE_EVERY points.
  add(pts, p) {
    super.add(pts, p);
    if (this.versus) return;
    while (this.score >= this.nextLife) { this.nextLife += LIFE_EVERY; this.gainLife(); }
  }
  gainLife() { this.lives++; this.say('EXTRA LIFE!', 1.2); this.sfx('coin'); }
  paddleRect(p) {
    const len = PL * (this.diff.assist ? 1.3 : 1);
    if (p.side === 0) return { x: p.pos - len / 2, y: B - 14, w: len, h: 6 };
    if (p.side === 1) return { x: p.pos - len / 2, y: T + 8, w: len, h: 6 };
    if (p.side === 2) return { x: L + 8, y: p.pos - len / 2, w: 6, h: len };
    return { x: R - 14, y: p.pos - len / 2, w: 6, h: len };
  }
  update(dt) {
    if (this.over) return;
    for (const p of this.players) {
      if (p.out) continue;
      const len = PL * (this.diff.assist ? 1.3 : 1);
      if (p.side < 2) p.pos = clamp(p.pos + p.input.x * 380 * dt, L + len / 2, R - len / 2);
      else p.pos = clamp(p.pos + p.input.y * 380 * dt, T + len / 2, B - len / 2);
    }
    if (this.versus) {
      // more balls as the match goes on
      this.extraBallT -= dt;
      if (this.extraBallT <= 0 && this.balls.length < 6) {
        this.extraBallT = 20;
        const a = this.r() * Math.PI * 2, sp = this.speed();
        this.balls.push({ x: 320, y: 191 - 90, vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp * this.r.sign(), owner: this.r.pick(this.living()) });
        this.say('EXTRA BALL', 1);
      }
    }
    if (this.ramp) {
      this.ballT += dt;
      if (this.balls.length < this.allowance()) { this.serveNext(); this.say('EXTRA BALL', 1); }
    }
    const sideOwned = (s) => this.players.some((p) => p.side === s && !p.out);
    for (const b of this.balls) {
      if (b.held) {
        const p = b.held, r = this.paddleRect(p);
        if (p.side === 0) { b.x = p.pos; b.y = r.y - 6; }
        if (p.side === 1) { b.x = p.pos; b.y = r.y + r.h + 6; }
        if (p.side === 2) { b.x = r.x + r.w + 6; b.y = p.pos; }
        if (p.side === 3) { b.x = r.x - 6; b.y = p.pos; }
        if (b.wait > 0) { b.wait -= dt; p.autoT = 0; continue; }
        if (p.input.ap || p.autoT > 3) {
          const sp = this.speed() * (this.ramp ? 0.75 : 1);
          const dirs = [[0.4, -1], [0.4, 1], [1, 0.4], [-1, 0.4]][p.side];
          const m = Math.hypot(dirs[0], dirs[1]);
          b.vx = (dirs[0] / m) * sp * (this.r() < 0.5 && p.side < 2 ? -1 : 1);
          b.vy = (dirs[1] / m) * sp * (this.r() < 0.5 && p.side >= 2 ? -1 : 1);
          b.held = null; p.autoT = 0;
          this.sfx('bounce');
        }
        p.autoT = (p.autoT || 0) + dt;
        continue;
      }
      const steps = 3;
      for (let k = 0; k < steps; k++) this.moveBall(b, dt / steps, sideOwned);
    }
    // lost balls
    for (const b of this.balls) {
      if (b.held || b.lost) continue;
      if (b.y > B + 8 || b.y < T - 8 || b.x < L - 8 || b.x > R + 8) {
        b.lost = true;
        const side = b.y > B ? 0 : b.y < T ? 1 : b.x < L ? 2 : 3;
        const p = this.players.find((q) => q.side === side) || b.owner;
        this.lastLost = p;
        this.sfx('die');
        this.shake = 0.3;
        if (this.versus) {
          if (p.out) continue;
          p.lives--;
          if (p.lives <= 0) {
            p.out = true; p.outAt = this.t;
            this.balls = this.balls.filter((o) => o.held !== p);
            const r = this.paddleRect(p);
            this.burst(r.x + r.w / 2, r.y + r.h / 2, p.color, 30, 160);
            this.say('P' + (p.i + 1) + ' IS OUT', 1.2);
            continue;
          }
          if (!this.balls.some((o) => o.held === p)) this.serve(p);
          continue;
        }
        // co-op: a life goes only when the last ball in play is lost (extra balls are a free bonus)
        if (this.ramp) this.ballT = Math.max(0, this.ballT - this.gap);
        if (this.balls.some((o) => !o.held && !o.lost)) continue;
        this.lives--;
        if (this.lives < 0) { this.lives = 0; this.end(false); return; }
        if (this.ramp) continue;
        if (!this.balls.some((o) => o.held === p)) this.serve(p);
      }
    }
    this.balls = this.balls.filter((b) => !b.lost);
    if (this.ramp) { if (!this.balls.length) this.serveNext(this.lastLost); }
    else if (!this.balls.length) for (const p of this.players) if (!p.out) this.serve(p);
    if (!this.bricks.length && this.core.dead) {
      this.add(1000 * this.level);
      if (!this.versus) this.gainLife();
      this.sfx('win');
      this.newLevel(this.level + 1);
    }
  }
  moveBall(b, dt, owned) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    // walls without a player bounce the ball
    if (b.y > B - 4 && !owned(0)) { b.y = B - 4; b.vy = -Math.abs(b.vy); this.sfx('bounce', 0.8); }
    if (b.y < T + 4 && !owned(1)) { b.y = T + 4; b.vy = Math.abs(b.vy); this.sfx('bounce', 0.8); }
    if (b.x < L + 4 && !owned(2)) { b.x = L + 4; b.vx = Math.abs(b.vx); this.sfx('bounce', 0.8); }
    if (b.x > R - 4 && !owned(3)) { b.x = R - 4; b.vx = -Math.abs(b.vx); this.sfx('bounce', 0.8); }
    for (const p of this.players) {
      if (p.out) continue;
      const r = this.paddleRect(p);
      if (b.x > r.x - 4 && b.x < r.x + r.w + 4 && b.y > r.y - 4 && b.y < r.y + r.h + 4) {
        const sp = Math.min(this.speed() * 1.3, Math.max(this.speed(), Math.hypot(b.vx, b.vy) * 1.02));
        let off, ang;
        if (p.side < 2) {
          off = clamp((b.x - p.pos) / (r.w / 2), -1, 1);
          ang = off * 1.05;
          b.vx = Math.sin(ang) * sp;
          b.vy = Math.cos(ang) * sp * (p.side === 0 ? -1 : 1);
          b.y = p.side === 0 ? r.y - 5 : r.y + r.h + 5;
        } else {
          off = clamp((b.y - p.pos) / (r.h / 2), -1, 1);
          ang = off * 1.05;
          b.vy = Math.sin(ang) * sp;
          b.vx = Math.cos(ang) * sp * (p.side === 2 ? 1 : -1);
          b.x = p.side === 2 ? r.x + r.w + 5 : r.x - 5;
        }
        b.owner = p;
        this.sfx('bounce', 1.2);
      }
    }
    for (const k of this.bricks) {
      if (k.dead) continue;
      if (b.x > k.x - 3 && b.x < k.x + k.w + 3 && b.y > k.y - 3 && b.y < k.y + k.h + 3) {
        const ox = Math.min(Math.abs(b.x - (k.x - 3)), Math.abs(b.x - (k.x + k.w + 3)));
        const oy = Math.min(Math.abs(b.y - (k.y - 3)), Math.abs(b.y - (k.y + k.h + 3)));
        if (ox < oy) b.vx *= -1; else b.vy *= -1;
        b.x += b.vx * dt * 1.5; b.y += b.vy * dt * 1.5;
        if (--k.hp <= 0) {
          k.dead = true;
          this.add(10 * k.ring * this.level, b.owner);
          this.burst(k.x + k.w / 2, k.y + k.h / 2, b.owner.color, 6, 70);
          if (k.power) { this.balls.push({ x: b.x, y: b.y, vx: -b.vy, vy: b.vx, owner: b.owner }); this.say('MULTI-BALL', 1); this.sfx('power'); }
          this.sfx('hit', 1 + k.ring * 0.1);
        } else this.sfx('bounce', 0.5);
        break;
      }
    }
    this.bricks = this.bricks.filter((k) => !k.dead);
    const near = Math.hypot(b.x - this.core.x, b.y - this.core.y);
    if (!this.core.dead && this.bare() && near < this.core.r + 8) {
      this.core.dead = true;
      this.add(2000, b.owner);
      for (const k of this.bricks) { this.add(10 * k.ring * this.level, b.owner); this.burst(k.x + k.w / 2, k.y + k.h / 2, b.owner.color, 6, 70); }
      this.bricks = [];
      this.burst(this.core.x, this.core.y, this.pal.yellow, 40, 200);
      this.sfx('boom');
    } else if (!this.core.dead && near < this.core.r + 3) {
      // bounce off the gem: push the ball out and mirror it (flipping it in place could trap it there)
      const nx = (b.x - this.core.x) / (near || 1), ny = (b.y - this.core.y) / (near || 1), dot = b.vx * nx + b.vy * ny;
      if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
      b.x = this.core.x + nx * (this.core.r + 3.5); b.y = this.core.y + ny * (this.core.r + 3.5);
    }
  }
  // the gem can be hit once only a few bricks are left (no hunting for the last stragglers)
  bare() { return this.bricks.length <= Math.max(6, Math.ceil(this.startBricks * FEW)); }
  // Colours worked out once per palette (no per-frame string building).
  colors() {
    const P = this.pal;
    if (this._cP === P) return this._c;
    // Bricks, plates and the gem are pink/purple shades that can't be mistaken for a paddle or a
    // ball in this theme (Nord, Tokyo Night and Kanagawa have player-like purples): every shade is
    // checked against the player colours and falls back to the safe base colour if it is too close.
    const A = foe(P, ['pink', 'purple']), Bc = foe(P, ['purple', 'pink']);
    const safe = (...cs) => cs.find((c) => playerGap(P, c) >= FOE_GAP) || A;
    const rc = [safe(mix(A, P.fg, 0.25)), safe(A), safe(mix(A, Bc, 0.5)), safe(Bc), safe(mix(A, P.bg, 0.35)), safe(mix(Bc, P.bg, 0.25))];
    const metal = safe(mix(P.fg, P.dim, 0.35), mix(A, P.dim, 0.6), mix(A, P.bg, 0.45));
    const gem = safe(mix(A, P.fg, 0.35), P.fg);
    const shade = (c) => ({ c, hi: mix(c, P.fg, 0.45), lo: mix(c, P.bg, 0.45) });
    this._c = {
      grid: mix(P.bg, P.line, 0.45), ring: mix(P.bg, P.line, 0.8), stud: mix(P.line, P.fg, 0.25),
      bricks: rc.map(shade), metal: shade(metal), rivet: P.dim,
      gem, gemHi: mix(gem, P.fg, 0.6),
      pad: this.players.map((p) => ({ hi: mix(p.color, P.fg, 0.5), lo: mix(p.color, P.bg, 0.35) })),
    };
    this._cP = P;
    return this._c;
  }
  draw(g) {
    const P = this.pal, C = this.colors(), t = this.t;
    const owned = (s) => this.players.some((p) => p.side === s && !p.out);
    // arena floor: a faint grid and two rings round the fortress
    for (let x = 40; x < R; x += 40) g.rect(x, T, 1, B - T, C.grid);
    for (let y = T + 34; y < B; y += 40) g.rect(L, y, R, 1, C.grid);
    g.ring(this.core.x, this.core.y, 118, C.ring, 1);
    g.ring(this.core.x, this.core.y, 150, C.grid, 1);
    // walls: solid rails with studs where nobody stands, a tinted goal strip where a player does
    const rail = (x, y, w, h) => {
      g.rect(x, y, w, h, P.line);
      if (w > h) for (let i = 10; i < w; i += 20) g.rect(x + i, y + 1, 2, 1, C.stud);
      else for (let i = 10; i < h; i += 20) g.rect(x + 1, y + i, 1, 2, C.stud);
    };
    if (!owned(0)) rail(L, B - 3, R, 3);
    if (!owned(1)) rail(L, T, R, 3);
    if (!owned(2)) rail(L, T, 3, B - T);
    if (!owned(3)) rail(R - 3, T, 3, B - T);
    for (const p of this.players) {
      if (p.out) continue;
      g.alpha(0.1);
      if (p.side === 0) g.rect(L, B - 20, R, 20, p.color);
      if (p.side === 1) g.rect(L, T, R, 20, p.color);
      if (p.side === 2) g.rect(L, T, 20, B - T, p.color);
      if (p.side === 3) g.rect(R - 20, T, 20, B - T, p.color);
      g.alpha(0.4);
      if (p.side === 0) g.rect(L, B - 1, R, 1, p.color);
      if (p.side === 1) g.rect(L, T, R, 1, p.color);
      if (p.side === 2) g.rect(L, T, 1, B - T, p.color);
      if (p.side === 3) g.rect(R - 1, T, 1, B - T, p.color);
      g.alpha(1);
    }
    // bricks: bevelled blocks; tough ones are riveted plates; power bricks hold a blinking gem
    for (const k of this.bricks) {
      const c = k.hp > 1 ? C.metal : C.bricks[k.ring % C.bricks.length];
      g.rect(k.x, k.y, k.w, k.h, c.lo);
      g.rect(k.x, k.y, k.w - 2, k.h - 2, c.hi);
      g.rect(k.x + 2, k.y + 2, k.w - 4, k.h - 4, c.c);
      if (k.hp > 1) {
        g.rect(k.x + 3, k.y + 3, 2, 2, C.rivet); g.rect(k.x + k.w - 5, k.y + 3, 2, 2, C.rivet);
        g.rect(k.x + 3, k.y + k.h - 5, 2, 2, C.rivet); g.rect(k.x + k.w - 5, k.y + k.h - 5, 2, 2, C.rivet);
      }
      if (k.power) {
        const cx = k.x + k.w / 2, cy = k.y + k.h / 2, q = 3 + (Math.floor(t * 4 + k.x) % 2);
        g.poly([cx, cy - q, cx + q, cy, cx, cy + q, cx - q, cy], P.bg);
        g.rect(cx - 1, cy - 1, 2, 2, P.fg);
      }
    }
    // the gem: a faceted diamond with turning sparkles; a ring calls for the final hit
    if (!this.core.dead) {
      const { x, y } = this.core, s = 7 + Math.sin(t * 5) * 1.5;
      if (this.bare()) {
        const k = (t * 1.5) % 1;
        g.alpha(1 - k); g.ring(x, y, 10 + k * 24, C.gem, 2); g.alpha(1);
      }
      g.glow(C.gem, 14);
      g.poly([x, y - s, x + s, y, x, y + s, x - s, y], C.gem);
      g.noGlow();
      g.poly([x, y - s, x + s * 0.5, y - s * 0.2, x, y + s * 0.15, x - s * 0.5, y - s * 0.2], C.gemHi);
      g.alpha(0.7);
      for (let i = 0; i < 2; i++) {
        const a = t * 2 + i * Math.PI / 2, d = s + 5;
        g.line(x - Math.cos(a) * d, y - Math.sin(a) * d, x + Math.cos(a) * d, y + Math.sin(a) * d, C.gemHi, 1);
      }
      g.alpha(1);
    }
    // paddles: glowing bars with a bright face toward the arena and dark end caps
    for (const p of this.players) {
      if (p.out) continue;
      const r = this.paddleRect(p), pc = C.pad[p.i];
      g.glow(p.color, 10);
      g.rect(r.x, r.y, r.w, r.h, p.color);
      g.noGlow();
      if (p.side < 2) {
        g.rect(r.x + 4, p.side === 0 ? r.y : r.y + r.h - 2, r.w - 8, 2, pc.hi);
        g.rect(r.x, r.y, 4, r.h, pc.lo); g.rect(r.x + r.w - 4, r.y, 4, r.h, pc.lo);
      } else {
        g.rect(p.side === 2 ? r.x + r.w - 2 : r.x, r.y + 4, 2, r.h - 8, pc.hi);
        g.rect(r.x, r.y, r.w, 4, pc.lo); g.rect(r.x, r.y + r.h - 4, r.w, 4, pc.lo);
      }
    }
    // balls: a short trail in the colour of whoever hit it last
    for (const b of this.balls) {
      const col = b.owner.color;
      if (b.held) {
        const grow = b.wait > 0 ? 1 - b.wait / 1.5 : 1;
        g.glow(col, 10); g.circle(b.x, b.y, 4 * grow, P.fg); g.noGlow();
        g.ring(b.x, b.y, 6 + Math.sin(t * 8) * 1.5, col, 1);
        continue;
      }
      const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp;
      for (let k = 3; k >= 1; k--) {
        g.alpha(0.4 - k * 0.1);
        g.circle(b.x - ux * k * 6, b.y - uy * k * 6, 4 - k * 0.7, col);
      }
      g.alpha(1);
      g.glow(col, 10);
      g.circle(b.x, b.y, 4, P.fg);
      g.noGlow();
      g.circle(b.x, b.y, 1.6, col);
    }
    if (this.balls.some((b) => b.held)) g.text('A: serve', 320, 300, { size: 9, color: P.dim, align: 'center' });
  }
}

export default {
  id: 'four-walls',
  title: 'Four Walls',
  genre: 'Paddle and bricks',
  blurb: 'A brick fortress sits in the middle of the arena with a gem at its heart. Each player guards one wall with a paddle. Break the bricks; once only a few are left the gem glows: hit it to bring the fortress down. In co-op a life is lost only when the last ball in play gets past, and every fortress gives a life back.',
  controls: 'Left/right (or up/down on side walls): move paddle.  A: serve.  Where you hit the ball on the paddle sets its angle.',
  versus: 'Last wall standing: each wall has 5 shields. Every ball past your paddle breaks one.',
  icon: ['........', '.XXXXXX.', '.X....X.', '.X.yy.X.', '.X....X.', '.XXXXXX.', '....o...', '..oooo..'],
  // Bot: guard its wall. Of the balls heading its way, meet the one that arrives first, at the
  // point where it will cross the paddle line (bounces off the side walls included).
  bot(g, p, m) {
    if (g.balls.some((b) => b.held === p)) return { a: m.rnd() < 0.3, tap: true };
    const horiz = p.side < 2, line = [346, 36, 20, 620][p.side];
    const fold = (v, lo, hi) => { const w = hi - lo; let k = (((v - lo) % (2 * w)) + 2 * w) % (2 * w); return lo + (k > w ? 2 * w - k : k); };
    // the next ball to reach our line that we can still get to in time (skip one that is lost anyway)
    const coming = [];
    for (const b of g.balls) {
      if (b.held) continue;
      const v = horiz ? b.vy : b.vx, d = line - (horiz ? b.y : b.x);
      if (!v || Math.sign(v) !== Math.sign(d)) continue;
      const t = d / v;
      coming.push({ t, at: horiz ? fold(b.x + b.vx * t, 0, 640) : fold(b.y + b.vy * t, 22, 360) });
    }
    coming.sort((a, b) => a.t - b.t);
    const reach = (c) => Math.max(0, Math.abs(c.at - p.pos) - 30) / 380 < c.t + 0.05;
    const next = coming.find(reach) || coming[0];
    let want = horiz ? 320 : 191;
    if (next) {
      // aim: hit the ball off the part of the paddle that sends it at a brick (the one nearest to where
      // the ball meets us, so the outside of the fortress goes first), or at the gem once it is bare;
      // only when there is time to get there
      const half = (PL * (g.diff.assist ? 1.3 : 1)) / 2;
      const tg = !g.bare()
        ? g.bricks.reduce((a, k) => { const d = Math.hypot((horiz ? next.at : line) - k.x - k.w / 2, (horiz ? line : next.at) - k.y - k.h / 2); return !a || d < a.d ? { d, x: k.x + k.w / 2, y: k.y + k.h / 2 } : a; }, null)
        : g.core;
      let off = 0;
      if (tg) {
        const across = horiz ? tg.x - next.at : tg.y - next.at, out = Math.abs((horiz ? tg.y : tg.x) - line);
        off = clamp(Math.atan2(across, out) / 1.05, -0.8, 0.8);
        if (Math.max(0, Math.abs(next.at - off * half - p.pos) - 4) / 380 > next.t) off = 0;
      }
      if (m.aim == null || m.aimAt !== Math.round(next.at / 20)) { m.aimAt = Math.round(next.at / 20); m.aim = Bot.miss(m, 0.5); }
      want = next.at - (off + m.aim) * half + Bot.miss(m, 6);
    }
    const d = want - p.pos;
    const v = Math.abs(d) < 6 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 24);
    return horiz ? { x: v } : { y: v };
  },
  Game: FourWalls,
};
