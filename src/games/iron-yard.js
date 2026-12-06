// Iron Yard — tank battles in a walled arena, players together against enemy squads. GPL-3.0-or-later.
import { Game } from '../game.js';
import { mix, foe as foeKey } from '../gfx.js';
import { Bot } from '../bots.js';
import { circleRect, clamp } from '../util.js';

const LAYOUTS = [
  // each block: x, y, w, h in a 640x338 field below the HUD
  [[150, 80, 20, 100], [470, 200, 20, 100], [300, 150, 40, 40], [60, 260, 80, 16], [500, 90, 80, 16]],
  [[100, 60, 16, 120], [524, 200, 16, 120], [220, 230, 200, 16], [220, 110, 200, 16], [310, 150, 20, 60]],
  [[160, 60, 16, 60], [464, 60, 16, 60], [160, 260, 16, 60], [464, 260, 16, 60], [260, 170, 120, 16], [312, 120, 16, 110]],
  [[80, 120, 120, 16], [440, 120, 120, 16], [80, 240, 120, 16], [440, 240, 120, 16], [300, 60, 40, 16], [300, 300, 40, 16]],
];

class IronYard extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'SQUAD';
    this.shells = [];
    this.enemies = [];
    this.booms = []; // visual only: shock rings where tanks blow up
    if (this.versus) this.newDuel();
    else this.newSquad(1);
  }
  spawn(p) {
    if (this.versus) {
      // corners of the yard, facing the middle
      const c = [[40, 60, 0], [600, 324, Math.PI], [600, 60, Math.PI], [40, 324, 0]][p.i];
      p.x = c[0]; p.y = c[1]; p.a = c[2]; p.cool = 0;
    } else { p.x = 40; p.y = this.spread(p.i, 70, 320); p.a = 0; p.cool = 0; }
    this.unstick(p);
  }
  // Versus: tanks only, two minutes, most hits wins (first to 10 ends it early).
  newDuel() {
    this.levelLabel = '';
    this.showLives = false;
    this.clock = 120;
    const L = LAYOUTS[this.r.int(0, LAYOUTS.length - 1)];
    this.walls = L.map(([x, y, ww, h]) => ({ x, y: y + 4, w: ww, h }));
    this.walls.push({ x: 0, y: 22, w: 640, h: 6 }, { x: 0, y: 354, w: 640, h: 6 }, { x: 0, y: 22, w: 6, h: 338 }, { x: 634, y: 22, w: 6, h: 338 });
    for (const p of this.players) { p.lives = Infinity; this.spawn(p); p.inv = 1.5; }
    this.say('DUEL — MOST HITS WINS', 1.6);
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + (p.score === 1 ? ' hit' : ' hits'); }
  newSquad(w) {
    this.level = w;
    const L = LAYOUTS[(w - 1) % LAYOUTS.length];
    this.walls = L.map(([x, y, ww, h]) => ({ x, y: y + 4, w: ww, h }));
    this.walls.push({ x: 0, y: 22, w: 640, h: 6 }, { x: 0, y: 354, w: 640, h: 6 }, { x: 0, y: 22, w: 6, h: 338 }, { x: 634, y: 22, w: 6, h: 338 });
    for (const p of this.players) if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1.5; }
    this.enemies = [];
    const count = Math.round((1 + w) * this.diff.density * (0.6 + 0.4 * this.crowd));
    for (let i = 0; i < Math.max(1, count); i++) this.enemies.push(this.makeEnemy(i, count));
    this.shells = [];
    this.say('SQUAD ' + w, 1.5);
  }
  makeEnemy(i, n) {
    const e = { x: 600, y: 60 + (i * 280) / Math.max(1, n - 1 || 1), a: Math.PI, cool: 1 + this.r() * 2, think: 0, turn: 0, fwd: 1, hp: this.level > 4 && this.r() < 0.3 ? 2 : 1 };
    if (n === 1) e.y = 190;
    this.unstick(e);
    return e;
  }
  unstick(t) {
    for (let k = 0; k < 40 && this.walls.some((w) => circleRect({ x: t.x, y: t.y, r: 10 }, w)); k++) t.y = 40 + this.r() * 300;
  }
  moveTank(t, fwd, turn, speed, dt) {
    t.a += turn * 2.8 * dt;
    t.tread = ((t.tread || 0) + (Math.abs(fwd) * speed + Math.abs(turn) * 25) * dt) % 6; // tread marks roll
    const nx = t.x + Math.cos(t.a) * fwd * speed * dt;
    const ny = t.y + Math.sin(t.a) * fwd * speed * dt;
    const hits = (x, y) => this.walls.some((w) => circleRect({ x, y, r: 9 }, w));
    if (!hits(nx, t.y)) t.x = nx;
    if (!hits(t.x, ny)) t.y = ny;
    return hits(nx, ny);
  }
  fire(t, owner) {
    t.firedAt = this.t; // muzzle flash (drawing only)
    this.shells.push({ x: t.x + Math.cos(t.a) * 13, y: t.y + Math.sin(t.a) * 13, vx: Math.cos(t.a) * 260, vy: Math.sin(t.a) * 260, bounces: 1, owner, life: 2.5 });
    this.sfx(owner ? 'shoot' : 'laser', owner ? 0.7 : 0.5);
  }
  lineOfSight(a, b) {
    const steps = 20;
    for (let i = 1; i < steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, y = a.y + ((b.y - a.y) * i) / steps;
      if (this.walls.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h)) return false;
    }
    return true;
  }
  update(dt) {
    if (this.over) return;
    if (this.versus) {
      this.clock -= dt;
      const c = Math.max(0, Math.ceil(this.clock));
      this.extra = Math.floor(c / 60) + ':' + String(c % 60).padStart(2, '0');
      if (this.clock <= 0 || this.players.some((p) => p.score >= 10)) { this.end(true); return; }
    }
    for (const p of this.players) {
      if (p.dead) continue;
      const fwd = -p.input.y;
      this.moveTank(p, fwd, p.input.x * (fwd < -0.2 ? -1 : 1), 110, dt);
      p.cool -= dt;
      if (p.input.ap && p.cool <= 0 && this.shells.filter((s) => s.owner === p).length < 2) { this.fire(p, p); p.cool = 0.35; }
    }
    const targets = this.alive();
    for (const e of this.enemies) {
      e.think -= dt;
      let tgt = null, bd = 1e9;
      for (const p of targets) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < bd) { bd = d; tgt = p; } }
      if (e.think <= 0) {
        e.think = 0.3 + this.r() * 0.5;
        if (tgt) {
          const want = Math.atan2(tgt.y - e.y, tgt.x - e.x);
          let diff = want - e.a;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          e.turn = clamp(diff * 2, -1, 1) + this.r.range(-0.3, 0.3) * (1 - this.diff.aim);
          e.fwd = bd > 90 ? 1 : this.r() < 0.5 ? -0.5 : 0.3;
          e.aligned = Math.abs(diff) < 0.15 + (1 - this.diff.aim) * 0.25;
          e.see = this.lineOfSight(e, tgt);
        } else { e.turn = this.r.range(-1, 1); e.fwd = 0.6; }
      }
      const blocked = this.moveTank(e, e.fwd, e.turn, 70 * this.diff.speed, dt);
      if (blocked) { e.turn = this.r.sign(); e.think = 0.4; }
      e.cool -= dt;
      if (e.cool <= 0 && e.aligned && e.see && tgt) {
        this.fire(e, null);
        e.cool = (2.2 - Math.min(1.2, this.level * 0.12)) / this.diff.density + this.r();
      }
    }
    for (const s of this.shells) {
      s.life -= dt;
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
      const hit = (x, y) => this.walls.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h);
      if (hit(nx, ny)) {
        if (s.bounces-- <= 0) { s.life = 0; this.burst(s.x, s.y, this.pal.dim, 4, 50); continue; }
        if (hit(nx, s.y)) s.vx *= -1; else s.vy *= -1;
        this.sfx('bounce', 0.6);
      } else { s.x = nx; s.y = ny; }
      if (s.owner) {
        for (const e of this.enemies) {
          if (!e.dead && s.life > 0 && Math.hypot(e.x - s.x, e.y - s.y) < 11) {
            s.life = 0;
            if (--e.hp <= 0) { e.dead = true; this.add(100 * this.level, s.owner); this.burst(e.x, e.y, this.pal.orange, 20); this.boom(e.x, e.y); this.sfx('boom'); }
            else this.sfx('hit');
          }
        }
        if (this.versus) {
          for (const p of this.players) {
            if (p !== s.owner && !p.dead && p.inv <= 0 && s.life > 0 && Math.hypot(p.x - s.x, p.y - s.y) < 10) {
              s.life = 0;
              if (this.kill(p)) { this.add(1, s.owner); this.boom(p.x, p.y); }
            }
          }
        }
      } else {
        for (const p of this.players) if (!p.dead && s.life > 0 && Math.hypot(p.x - s.x, p.y - s.y) < 10) { s.life = 0; if (this.kill(p)) this.boom(p.x, p.y); }
      }
    }
    this.shells = this.shells.filter((s) => s.life > 0);
    for (const b of this.booms) b.t += dt;
    this.booms = this.booms.filter((b) => b.t < 0.45);
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (!this.enemies.length && !this.versus) { this.add(300 * this.level); this.sfx('win'); this.newSquad(this.level + 1); }
  }
  boom(x, y) { this.booms.push({ x, y, t: 0 }); }
  // Colours worked out once per palette. Enemies get a colour that can't be taken for a player in
  // this theme (foe()), and a dark hull with a bright rim so their look differs from the solid
  // player tanks even where the colours sit close (Nord red vs pink).
  cols() {
    const P = this.pal;
    if (this._c && this._c.P === P) return this._c;
    const foe = foeKey(P, ['purple', 'pink']);
    const light = P.mode === 'light';
    this._c = {
      P, foe, foeArmour: mix(foe, P.fg, 0.4),
      foeHull: mix(foe, P.bg, light ? 0.75 : 0.62), foeEye: P.fg,
      foeTrack: mix(P.line, foe, light ? 0.25 : 0.3), foeLug: mix(mix(P.line, foe, 0.3), light ? P.fg : P.bg, 0.45),
      plate: mix(P.bg, P.line, light ? 0.45 : 0.3), rivet: mix(P.bg, P.line, light ? 0.8 : 0.6),
      // 'shade' darkens and 'shine' lightens in both dark and light themes
      shade: light ? P.fg : P.bg, shine: light ? P.bg : P.fg, sh: light ? 0.6 : 1,
      wall: P.line, wallHi: mix(P.line, light ? P.bg : P.fg, 0.25), wallLo: mix(P.line, light ? P.fg : P.bg, light ? 0.3 : 0.5),
      bolt: mix(P.line, P.fg, light ? 0.3 : 0.45),
      tint: {},
    };
    return this._c;
  }
  // mix of a tank colour toward bg/fg, memoised (no per-frame string work)
  tint(col, to, t) {
    const c = this.cols(), k = col + to + t;
    return c.tint[k] || (c.tint[k] = mix(col, to, t));
  }
  drawTank(g, t, col, foe) {
    const P = this.pal, C = this.cols();
    // enemies roll on plain steel tracks, players on tracks in their own colour
    const dark = foe ? C.foeTrack : this.tint(col, C.shade, 0.55 * C.sh), lug = foe ? C.foeLug : this.tint(col, C.shade, 0.8 * C.sh), hi = this.tint(col, C.shine, 0.3);
    g.save();
    g.translate(t.x, t.y);
    g.rotate(t.a);
    // tracks with rolling lugs (no glow: blur on every small rect costs too much)
    g.noGlow();
    g.rect(-11, -10, 22, 5, dark);
    g.rect(-11, 5, 22, 5, dark);
    for (let k = -11 + (t.tread || 0); k < 10; k += 6) { g.rect(k, -10, 2, 5, lug); g.rect(k, 5, 2, 5, lug); }
    g.glow(col, foe ? 6 : 8);
    if (foe) {
      // enemy: dark angular wedge with a bright rim, twin barrels, a diamond turret with a sight
      // slit, and armour skirts when it takes two hits
      const hull = [-9, -6, 6, -6, 11, 0, 6, 6, -9, 6];
      g.poly(hull, C.foeHull);
      g.poly(hull, col, true, 1.5);
      g.noGlow();
      if (t.hp > 1) { g.rect(-10, -8, 15, 2, C.foeArmour); g.rect(-10, 6, 15, 2, C.foeArmour); }
      g.rect(3, -3.5, 12, 2, col); g.rect(3, 1.5, 12, 2, col);
      g.poly([-6, 0, -1, -5, 4, 0, -1, 5], col);
      g.rect(-2, -1, 4, 2, C.foeEye);
      g.rect(-9, -2, 2, 4, col);
    } else {
      // player: square hull, round turret, single long barrel
      g.rect(-9, -6, 18, 12, col);
      g.noGlow();
      g.rect(-9, 2, 18, 4, this.tint(col, C.shade, 0.25 * C.sh));
      g.rect(6, -6, 3, 12, hi);
      g.rect(2, -1.5, 12, 3, col);
      g.rect(12, -2.5, 3, 5, hi);
      g.circle(0, 0, 5, hi);
      g.circle(0, 0, 2.5, col);
    }
    if (t.firedAt !== undefined && this.t - t.firedAt < 0.07) {
      g.circle(17, 0, 4, P.fg);
      g.circle(17, 0, 2, P.yellow);
    }
    g.restore();
  }
  drawWall(g, w, C) {
    g.rect(w.x, w.y, w.w, w.h, C.wall);
    g.rect(w.x, w.y, w.w, 2, C.wallHi);
    g.rect(w.x, w.y + w.h - 2, w.w, 2, C.wallLo);
    if (w.w < 10 || w.h < 10) return; // the thin outer fence stays plain
    g.rect(w.x, w.y, 2, w.h, C.wallHi);
    g.rect(w.x + w.w - 2, w.y, 2, w.h, C.wallLo);
    // seams every 40 px along the long side, bolts at the corners
    if (w.w >= w.h) for (let x = w.x + 40; x < w.x + w.w - 8; x += 40) g.rect(x, w.y + 2, 1, w.h - 4, C.wallLo);
    else for (let y = w.y + 40; y < w.y + w.h - 8; y += 40) g.rect(w.x + 2, y, w.w - 4, 1, C.wallLo);
    g.rect(w.x + 3, w.y + 3, 2, 2, C.bolt); g.rect(w.x + w.w - 5, w.y + 3, 2, 2, C.bolt);
    g.rect(w.x + 3, w.y + w.h - 5, 2, 2, C.bolt); g.rect(w.x + w.w - 5, w.y + w.h - 5, 2, 2, C.bolt);
  }
  draw(g) {
    const P = this.pal, C = this.cols();
    // floor plates with rivets
    for (let x = 40; x < 640; x += 40) g.rect(x, 28, 1, 326, C.plate);
    for (let y = 68; y < 354; y += 40) g.rect(6, y, 628, 1, C.plate);
    for (let x = 40; x < 640; x += 40) for (let y = 68; y < 354; y += 40) g.rect(x - 1, y - 1, 3, 3, C.rivet);
    for (const w of this.walls) this.drawWall(g, w, C);
    // shock rings
    for (const b of this.booms) {
      const k = b.t / 0.45;
      g.alpha(1 - k);
      g.ring(b.x, b.y, 6 + k * 22, P.orange, 2);
      g.circle(b.x, b.y, 10 * (1 - k), P.yellow);
      g.alpha(1);
    }
    for (const e of this.enemies) this.drawTank(g, e, C.foe, true);
    for (const p of this.players) if (!this.hidden(p)) this.drawTank(g, p, p.color, false);
    for (const s of this.shells) {
      const col = s.owner ? s.owner.color : C.foe;
      g.alpha(0.45);
      g.line(s.x - s.vx * 0.035, s.y - s.vy * 0.035, s.x, s.y, col, 2);
      g.alpha(1);
      g.glow(col, 6);
      g.circle(s.x, s.y, 2.5, col);
      g.noGlow();
      if (!s.owner) g.circle(s.x, s.y, 1, P.fg);
    }
  }
}

export default {
  id: 'iron-yard',
  title: 'Iron Yard',
  genre: 'Tank arena',
  blurb: 'Your tank platoon faces enemy squads across a walled yard. Shells bounce once off walls, so trick shots around corners work for both sides.',
  controls: 'Up/down: drive.  Left/right: turn.  A: fire (two shells at a time).',
  versus: 'Tank duel: two minutes, most hits wins. First to 10 ends it early.',
  icon: ['........', 'XXXXX...', '.XXXXXXX', '.XXXX...', 'XXXXX...', '........', '...r....', '........'],
  // Bot: hunt the nearest enemy (rivals in versus). With a clear line of fire it turns, leads the
  // target and shoots; otherwise it drives around the walls along a grid path. Backs out when stuck.
  bot(g, p, m) {
    const foes = g.versus ? g.players.filter((q) => q !== p && !q.dead) : g.enemies;
    const tgt = Bot.near(p, foes.filter((f) => g.lineOfSight(p, f))) || Bot.near(p, foes);
    if (!tgt) return {};
    // stuck: back up and turn for a moment
    if (m.unstick > g.t) return { y: 1, x: m.turnDir };
    if (!m.last || g.t - m.lastT > 0.8) {
      if (m.last && Math.hypot(p.x - m.last.x, p.y - m.last.y) < 4 && m.moving) { m.unstick = g.t + 0.5; m.turnDir = m.rnd() < 0.5 ? -1 : 1; }
      m.last = { x: p.x, y: p.y }; m.lastT = g.t;
    }
    const d = Bot.dist(p, tgt);
    if (g.lineOfSight(p, tgt)) {
      const tt = d / 260, lx = tgt.x + Math.cos(tgt.a || 0) * (tgt === p ? 0 : 40) * tt * 0.5;
      const ly = tgt.y + Math.sin(tgt.a || 0) * 40 * tt * 0.5;
      const t = Bot.turn(p, lx + Bot.miss(m, 26), ly + Bot.miss(m, 26), 'a', 0.04);
      m.moving = d > 170 && t.err < 0.5;
      return { x: t.x, y: m.moving ? -1 : 0, a: t.err < 0.1, tap: true, holdDir: true };
    }
    // path on a 20 px grid around the walls
    const C = 20, GW = 32, GH = 17;
    if (!m.grid || m.walls !== g.walls) {
      m.walls = g.walls;
      m.grid = [];
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) m.grid.push(!g.walls.some((w) => circleRect({ x: x * C + 10, y: 22 + y * C + 10, r: 11 }, w)));
    }
    const cell = (o) => [clamp(Math.floor(o.x / C), 0, GW - 1), clamp(Math.floor((o.y - 22) / C), 0, GH - 1)];
    const [tx, ty] = cell(tgt), [px, py] = cell(p);
    const D = Bot.bfs(GW, GH, (x, y) => m.grid[y * GW + x], tx, ty);
    let nx = px, ny = py, bd = D[py * GW + px];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = px + dx, y = py + dy;
      if (x >= 0 && y >= 0 && x < GW && y < GH && D[y * GW + x] < bd) { bd = D[y * GW + x]; nx = x; ny = y; }
    }
    const t = Bot.turn(p, nx * C + 10, 22 + ny * C + 10, 'a', 0.1);
    m.moving = t.err < 0.6;
    return { x: t.x, y: m.moving ? -1 : 0 };
  },
  Game: IronYard,
};
