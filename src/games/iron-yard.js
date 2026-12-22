// Iron Yard — tank battles in a walled arena, players together against enemy squads. GPL-3.0-or-later.
import { Game } from '../game.js';
import { mix, foe as foeKey } from '../gfx.js';
import { Bot } from '../bots.js';
import { circleRect, clamp } from '../util.js';

const TANK_GAP = 24; // centre to centre: tanks never overlap
const KILLS_PER_LIFE = 5, MAX_LIVES = 9; // extra lives in co-op
const NAV = 20, NAV_W = 32, NAV_H = 17; // path grid: 20 px squares over the yard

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
    this.intel = null; this.seen = null;
    const count = Math.round((1 + w) * this.diff.density * (0.6 + 0.4 * this.crowd));
    for (let i = 0; i < Math.max(1, count); i++) this.enemies.push(this.makeEnemy(i, count));
    this.shells = [];
    this.say('SQUAD ' + w, 1.5);
  }
  makeEnemy(i, n) {
    // a column of up to 9 tanks on the right; bigger squads fill more columns towards the middle
    const per = 9, col = Math.floor(i / per), inCol = Math.min(per, n - col * per), row = i % per;
    const e = { x: 600 - col * 32, y: 60 + (row * 280) / Math.max(1, inCol - 1), a: Math.PI, cool: 1 + this.r() * 2, think: 0, listens: this.r() < 0.35 + 0.45 * this.diff.aim, hp: this.level > 4 && this.r() < 0.3 ? 2 : 1 };
    if (n === 1) e.y = 190;
    this.unstick(e);
    return e;
  }
  unstick(t) {
    // clear of walls and of every other tank
    const busy = () => this.walls.some((w) => circleRect({ x: t.x, y: t.y, r: 10 }, w)) || this.tanks().some((o) => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < TANK_GAP + 2);
    // try other heights first, then also step sideways towards the middle (a full column has no room)
    const x0 = t.x, dir = x0 > 320 ? -1 : 1;
    for (let k = 0; k < 80 && busy(); k++) {
      t.y = 40 + this.r() * 300;
      if (k >= 15) t.x = clamp(x0 + dir * this.r() * Math.min(200, k * 4), 30, 610);
    }
  }
  moveTank(t, fwd, turn, speed, dt) {
    t.a += turn * 2.8 * dt;
    t.tread = ((t.tread || 0) + (Math.abs(fwd) * speed + Math.abs(turn) * 25) * dt) % 6; // tread marks roll
    const nx = t.x + Math.cos(t.a) * fwd * speed * dt;
    const ny = t.y + Math.sin(t.a) * fwd * speed * dt;
    // tanks are solid: a move may not bring two tanks closer than TANK_GAP (moving apart is allowed,
    // so tanks that start overlapping can still get free)
    const others = this.tanks().filter((o) => o !== t);
    const bump = (x, y) => others.some((o) => { const d = Math.hypot(o.x - x, o.y - y); return d < TANK_GAP && d < Math.hypot(o.x - t.x, o.y - t.y); });
    const hits = (x, y) => this.walls.some((w) => circleRect({ x, y, r: 9 }, w)) || bump(x, y);
    if (!hits(nx, t.y)) t.x = nx;
    if (!hits(t.x, ny)) t.y = ny;
    return hits(nx, ny);
  }
  tanks() { return [...this.players.filter((p) => !p.dead), ...this.enemies.filter((e) => !e.dead)]; }
  // push overlapping tanks apart a little each frame (after a respawn, or a new squad on top of a player)
  separate(dt) {
    const all = this.tanks(), wall = (x, y) => this.walls.some((w) => circleRect({ x, y, r: 9 }, w));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d >= TANK_GAP) continue;
      const ux = d > 0.01 ? (a.x - b.x) / d : 1, uy = d > 0.01 ? (a.y - b.y) / d : 0, k = Math.min(TANK_GAP - d, 60 * dt) / 2;
      // (against a wall it slides along it)
      for (const [o, s] of [[a, k], [b, -k]]) {
        if (!wall(o.x + ux * s, o.y + uy * s)) { o.x += ux * s; o.y += uy * s; }
        else if (!wall(o.x + Math.sign(ux * s) * k, o.y)) o.x += Math.sign(ux * s) * k;
        else if (!wall(o.x, o.y + Math.sign(uy * s) * k)) o.y += Math.sign(uy * s) * k;
      }
    }
  }
  fire(t, owner) {
    t.firedAt = this.t; // muzzle flash (drawing only)
    // enemies hear a player firing nearby, and the squad learns where it came from
    if (owner && this.enemies.some((e) => !e.dead && Math.hypot(e.x - t.x, e.y - t.y) < 220)) this.intel = { x: t.x, y: t.y, t: this.t };
    this.shells.push({ x: t.x + Math.cos(t.a) * 13, y: t.y + Math.sin(t.a) * 13, vx: Math.cos(t.a) * 260, vy: Math.sin(t.a) * 260, bounces: 1, owner, from: t, life: 2.5 });
    this.sfx(owner ? 'shoot' : 'laser', owner ? 0.7 : 0.5);
  }
  // another enemy tank close to the line from e to its target, between the two
  allyInLine(e, tgt) {
    const dx = tgt.x - e.x, dy = tgt.y - e.y, L2 = dx * dx + dy * dy || 1;
    return this.enemies.some((o) => {
      if (o === e || o.dead) return false;
      const t = ((o.x - e.x) * dx + (o.y - e.y) * dy) / L2;
      return t > 0 && t < 1 && Math.hypot(e.x + dx * t - o.x, e.y + dy * t - o.y) < 14;
    });
  }
  lineOfSight(a, b) {
    const steps = 20;
    for (let i = 1; i < steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, y = a.y + ((b.y - a.y) * i) / steps;
      if (this.walls.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h)) return false;
    }
    return true;
  }
  // Paths around the walls on a 20 px grid, shared by enemy tanks and computer players. A square is
  // open when a tank in its middle keeps clear of every wall, so paths don't scrape along them.
  navGrid() {
    if (this._nav && this._nav.walls === this.walls) return this._nav;
    const open = [];
    for (let y = 0; y < NAV_H; y++) for (let x = 0; x < NAV_W; x++) open.push(!this.walls.some((w) => circleRect({ x: x * NAV + 10, y: 22 + y * NAV + 10, r: 14 }, w)));
    this._nav = { walls: this.walls, open, dist: new Map() };
    return this._nav;
  }
  navCell(o) { return [clamp(Math.floor(o.x / NAV), 0, NAV_W - 1), clamp(Math.floor((o.y - 22) / NAV), 0, NAV_H - 1)]; }
  // the point to drive toward next on the way to `to`: two squares ahead along the shortest path
  navStep(t, to) {
    const nav = this.navGrid(), [tx, ty] = this.navCell(to);
    const key = ty * NAV_W + tx;
    let D = nav.dist.get(key);
    if (!D) {
      if (nav.dist.size > 64) nav.dist.clear();
      D = Bot.bfs(NAV_W, NAV_H, (x, y) => nav.open[y * NAV_W + x], tx, ty);
      nav.dist.set(key, D);
    }
    // walk the path up to 7 squares and aim for the farthest point it can drive to in a straight line
    let [x, y] = this.navCell(t), out = null;
    for (let step = 0; step < 7; step++) {
      let bx = x, by = y, bd = D[y * NAV_W + x];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < NAV_W && ny < NAV_H && D[ny * NAV_W + nx] < bd) { bd = D[ny * NAV_W + nx]; bx = nx; by = ny; }
      }
      if (bx === x && by === y) break;
      x = bx; y = by;
      const p = { x: x * NAV + 10, y: 22 + y * NAV + 10 };
      if (out && !this.clearRun(t, p)) break;
      out = p;
    }
    if (!out || (x === this.navCell(to)[0] && y === this.navCell(to)[1] && this.clearRun(t, to))) return { x: to.x, y: to.y };
    return out;
  }
  // a tank can drive straight from a to b without touching a wall
  clearRun(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, y = a.y + ((b.y - a.y) * i) / n;
      if (this.walls.some((w) => circleRect({ x, y, r: 10 }, w))) return false;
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
    this.separate(dt);
    const targets = this.alive();
    // the squad shares what it knows: where a player was last seen (or heard firing)
    for (const e of this.enemies) {
      e.think -= dt;
      if (e.think <= 0) {
        // looks around less often on easy difficulties
        e.think = (0.45 - 0.3 * this.diff.aim) * (0.7 + 0.6 * this.r());
        // it only knows about players it can see: the nearest one in sight
        let tgt = null, bd = 1e9;
        const view = 260 + 60 * this.diff.aim; // how far it can see (it hears shots closer than 220 px)
        for (const p of targets) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < bd && d < (e.tgt === p ? view + 60 : view) && this.lineOfSight(e, p)) { bd = d; tgt = p; } }
        if (tgt && !e.tgt) {
          // a moment to react after first spotting a player, longer on easy difficulties
          e.cool = Math.max(e.cool, 0.5 + 0.8 * (1 - this.diff.aim) + this.r() * 0.4);
          e.sway = this.aimError();
        }
        e.tgt = tgt; e.see = !!tgt;
        if (tgt) this.intel = { x: tgt.x, y: tgt.y, t: this.t };
        this.visit(e);
        // in sight, now and then (most often right after a shot) it drives off to a new spot beside
        // the player instead of sitting still, then turns to aim again
        if (tgt && !(e.moveT > 0) && this.r() < (e.fired ? 0.45 : 0.05)) this.maneuver(e, tgt);
        e.fired = false;
        // out of sight: head for the last sighting if it listens to the radio, otherwise explore
        if (!tgt && !(e.moveT > 0)) {
          const I = this.intel;
          if (I && e.listens && this.t - I.t < 6 && e.intelT !== I.t) {
            e.wp = { x: I.x, y: I.y, intel: I.t };
          } else if (!e.wp || e.wp.intel || this.t > e.wpT) {
            e.wp = this.waypoint(e); e.wpT = this.t + 9;
          }
          if (Math.hypot(e.wp.x - e.x, e.wp.y - e.y) < 24) {
            if (e.wp.intel) e.intelT = e.wp.intel; // nobody here any more: go back to exploring
            e.wp = this.waypoint(e); e.wpT = this.t + 9;
          }
        }
        e.goal = e.moveT > 0 ? this.navStep(e, e.spot) : !tgt ? this.navStep(e, e.wp) : null;
        // not getting anywhere for a while: back out straight and take a new route
        if (!e.prog || this.t - e.prog.t > 1.2) {
          if (e.prog && !tgt && Math.hypot(e.x - e.prog.x, e.y - e.prog.y) < 8) { e.unstick = 0.4; e.wp = this.waypoint(e); e.wpT = this.t + 9; }
          e.prog = { x: e.x, y: e.y, t: this.t };
        }
      }
      const tgt = e.tgt && !e.tgt.dead ? e.tgt : null;
      if (e.moveT > 0) { e.moveT -= dt; if (Math.hypot(e.spot.x - e.x, e.spot.y - e.y) < 14) e.moveT = 0; }
      let turn = 0, fwd = 0;
      const aim = !!tgt && !(e.moveT > 0);
      e.aligned = false;
      if (e.unstick > 0) { e.unstick -= dt; fwd = -0.6; }
      else if (aim) {
        // turn smoothly onto the target (leading it a little); hold a firing distance, back off when close
        const bd = Math.hypot(tgt.x - e.x, tgt.y - e.y), lead = Math.min(0.6, bd / 260) * this.diff.aim;
        const diff = this.angleTo(e, tgt.x + Math.cos(tgt.a) * 60 * lead, tgt.y + Math.sin(tgt.a) * 60 * lead) + (e.sway || 0);
        turn = clamp(diff * 4, -1, 1);
        fwd = Math.abs(diff) > 0.5 ? 0 : bd > 230 ? 0.8 : bd < 90 ? -0.5 : 0;
        e.aligned = Math.abs(diff) < Math.atan2(9, Math.max(bd, 1)) + 0.03;
      } else if (e.goal) {
        // drive and turn at once; only turn on the spot for a sharp corner
        const diff = this.angleTo(e, e.goal.x, e.goal.y);
        turn = clamp(diff * 3, -1, 1);
        fwd = Math.abs(diff) > 1.2 ? 0 : 1 - Math.abs(diff) / 1.6;
      }
      this.moveTank(e, fwd, turn, 70 * this.diff.speed, dt);
      e.cool -= dt;
      // friendly fire is real: it holds its shot while an ally is in the way (sharper squads check more
      // carefully) and sometimes drives off for a clear line
      if (e.cool <= 0 && e.aligned && this.r() < 0.6 + 0.4 * this.diff.aim && this.allyInLine(e, tgt)) {
        e.cool = 0.3;
        if (!(e.moveT > 0) && this.r() < 0.5) this.maneuver(e, tgt);
      }
      if (e.cool <= 0 && e.aligned) {
        this.fire(e, null);
        e.fired = true;
        e.sway = this.aimError();
        e.cool = (3.6 - Math.min(1.4, this.level * 0.12)) / Math.sqrt(this.diff.density) + this.r() * 1.2;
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
            if (--e.hp <= 0) { e.dead = true; this.add(100 * this.level, s.owner); this.burst(e.x, e.y, this.pal.orange, 20); this.boom(e.x, e.y); this.sfx('boom'); this.earn(); }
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
        // an enemy shell hits enemy tanks too (its own tank only after a bounce): no points for anyone,
        // but the wreck still counts towards the squad and the extra-life count
        for (const e of this.enemies) {
          if (e.dead || s.life <= 0 || (e === s.from && s.bounces > 0) || Math.hypot(e.x - s.x, e.y - s.y) >= 11) continue;
          s.life = 0;
          if (--e.hp <= 0) { e.dead = true; this.burst(e.x, e.y, this.pal.orange, 20); this.boom(e.x, e.y); this.sfx('boom'); this.earn(); }
          else this.sfx('hit');
        }
      }
    }
    this.shells = this.shells.filter((s) => s.life > 0);
    for (const b of this.booms) b.t += dt;
    this.booms = this.booms.filter((b) => b.t < 0.45);
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (!this.enemies.length && !this.versus) { this.add(300 * this.level); this.sfx('win'); this.newSquad(this.level + 1); }
  }
  boom(x, y) { this.booms.push({ x, y, t: 0 }); }
  aimError() { return this.r.range(-1, 1) * (0.14 + 0.6 * (1 - this.diff.aim)); } // radians
  angleTo(t, x, y) {
    let d = Math.atan2(y - t.y, x - t.x) - t.a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  // the squad remembers when it last passed each square, so explorers head for places nobody checked
  visit(e) {
    const seen = this.seen || (this.seen = new Float32Array(NAV_W * NAV_H).fill(-99));
    const [cx, cy] = this.navCell(e);
    for (let y = Math.max(0, cy - 3); y <= Math.min(NAV_H - 1, cy + 3); y++) for (let x = Math.max(0, cx - 3); x <= Math.min(NAV_W - 1, cx + 3); x++) seen[y * NAV_W + x] = this.t;
  }
  // a place to explore: an open square nobody in the squad has passed for a while, not too close, and
  // away from where the others are heading
  waypoint(e) {
    const nav = this.navGrid(), seen = this.seen || new Float32Array(NAV_W * NAV_H).fill(-99);
    let best = null, bs = -1e9;
    for (let k = 0; k < 30; k++) {
      const x = this.r.int(1, NAV_W - 2), y = this.r.int(1, NAV_H - 2);
      if (!nav.open[y * NAV_W + x]) continue;
      const p = { x: x * NAV + 10, y: 22 + y * NAV + 10 }, d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < 80) continue;
      let sc = Math.min(30, this.t - seen[y * NAV_W + x]) - d / 60 + this.r() * 6;
      for (const o of this.enemies) if (o !== e && o.wp && Math.hypot(o.wp.x - p.x, o.wp.y - p.y) < 100) sc -= 8;
      if (sc > bs) { bs = sc; best = p; }
    }
    return best || { x: 320, y: 190 };
  }
  // pick an open spot off to one side of the player, 110–200 px from them, and head there for a while
  maneuver(e, tgt) {
    const nav = this.navGrid(), base = Math.atan2(e.y - tgt.y, e.x - tgt.x);
    for (let k = 0; k < 6; k++) {
      const a = base + this.r.sign() * this.r.range(0.6, 1.4), d = this.r.range(110, 200);
      const spot = { x: clamp(tgt.x + Math.cos(a) * d, 30, 610), y: clamp(tgt.y + Math.sin(a) * d, 45, 340) };
      const [cx, cy] = this.navCell(spot);
      if (!nav.open[cy * NAV_W + cx]) continue;
      e.spot = { x: cx * NAV + 10, y: 22 + cy * NAV + 10 };
      e.moveT = this.r.range(0.8, 2);
      return;
    }
  }
  // every fifth enemy tank destroyed earns the team a life, up to a most of MAX_LIVES
  earn() {
    this.killed = (this.killed || 0) + 1;
    if (this.killed % KILLS_PER_LIFE || this.lives >= Math.max(MAX_LIVES, this.diff.lives)) return;
    this.lives++;
    this.say('+1 LIFE', 0.8);
  }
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
  // target and shoots; otherwise it drives around the walls along the shared path grid (navStep).
  // Turning is proportional so it settles on its aim instead of swinging past. Backs out when stuck.
  bot(g, p, m) {
    const foes = g.versus ? g.players.filter((q) => q !== p && !q.dead) : g.enemies;
    const tgt = Bot.near(p, foes.filter((f) => g.lineOfSight(p, f))) || Bot.near(p, foes);
    if (!tgt) return {};
    // stuck: back up and turn for a moment
    if (m.unstick > g.t) return { y: 1, x: m.turnDir, holdDir: true };
    if (!m.last || g.t - m.lastT > 0.8) {
      if (m.last && Math.hypot(p.x - m.last.x, p.y - m.last.y) < 4 && m.moving) { m.unstick = g.t + 0.5; m.turnDir = m.rnd() < 0.5 ? -1 : 1; }
      m.last = { x: p.x, y: p.y }; m.lastT = g.t;
    }
    // turn only as far as it can get before its next look, so it doesn't swing past the target
    const look = 0.3 - 0.25 * m.skill;
    const steer = (x, y) => {
      let d = Math.atan2(y - p.y, x - p.x) - p.a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      return { x: clamp(d / (2.8 * look), -1, 1), err: Math.abs(d) };
    };
    // dodge: a shell that will pass close within the next moment makes it drive forward or back
    // out of the way (or turn and go, when the shell comes along its own line). Sharper bots spot more.
    m.seen = m.seen || new WeakMap();
    for (const s of g.shells) {
      if (s.owner === p || (!g.versus && s.owner)) continue;
      const rx = p.x - s.x, ry = p.y - s.y, vv = s.vx * s.vx + s.vy * s.vy;
      const t = (rx * s.vx + ry * s.vy) / vv;
      if (t <= 0 || t > 0.7) continue;
      let mx = rx - s.vx * t, my = ry - s.vy * t;
      const ml = Math.hypot(mx, my);
      if (ml > 15) continue;
      if (!m.seen.has(s)) m.seen.set(s, m.rnd() < m.skill);
      if (!m.seen.get(s)) continue;
      if (ml < 1) { mx = -s.vy; my = s.vx; } // dead on: either side will do
      const side = (mx * Math.cos(p.a) + my * Math.sin(p.a)) / Math.hypot(mx, my);
      if (Math.abs(side) > 0.35) return { y: side > 0 ? -1 : 1, x: 0, holdDir: true };
      return { y: -1, x: m.turnDir || 1, holdDir: true };
    }
    const d = Bot.dist(p, tgt);
    if (g.lineOfSight(p, tgt)) {
      // lead a moving target a little, keep a firing distance, and shoot once lined up
      const tt = d / 260, lead = 0.5;
      const lx = tgt.x + Math.cos(tgt.a || 0) * 50 * tt * lead + Bot.miss(m, 26);
      const ly = tgt.y + Math.sin(tgt.a || 0) * 50 * tt * lead + Bot.miss(m, 26);
      const t = steer(lx, ly);
      m.moving = d > 200 && t.err < 0.5;
      const back = d < 70 && t.err < 0.8;
      return { x: t.x, y: m.moving ? -1 : back ? 0.6 : 0, a: t.err < Math.atan2(9, d) + 0.04, tap: true, holdDir: true };
    }
    // out of sight: drive around the walls along the shortest path
    const w = g.navStep(p, tgt), t = steer(w.x, w.y);
    m.moving = t.err < 0.8;
    return { x: t.x, y: m.moving ? -1 : 0 };
  },
  Game: IronYard,
};
