// Fuse Catch — catch the falling bombs before they hit the ground. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { mix, foe } from '../gfx.js';
import { clamp } from '../util.js';

const BW = 44, BH = 10, GAP = 15;
const GRAB = 40; // how far off the buckets a finger may land and still grab them
const HANDOFF = 60; // a computer team-mate leaves a bomb this close to a person's buckets to them
const RESCUE = 0.4; // ...but snatches it in its last this-many seconds if the person won't get there
const TOP_WAVE = 8; // bombs stop speeding up after this wave (the count still grows)
const BONUS = 1000; // a lost bucket comes back every this many points
const STACK = 3; // buckets on the field per player; spare lives beyond this are kept in reserve
const MAX_LIVES = 9; // wave-clear lives stop here
const SPEED = 380; // buckets' top speed with keys, pads or the stick

class FuseCatch extends Game {
  constructor(s) {
    super(s);
    this.livesLabel = 'BUCKETS';
    this.levelLabel = 'WAVE';
    this.lives = this.maxLives = 3 + Math.floor(this.diff.lives / 3) + (this.n - 1);
    this.nextBonus = BONUS;
    this.musicRate = 1;
    this.bomber = { x: 320, tx: 320, speed: 120 };
    this.bombs = [];
    this.fx = []; // catch rings and blast flashes (drawing only)
    this.dropK = 0; // time since the last drop, for the bomber's throw pose
    this.players.forEach((p) => this.spawn(p));
    this.startWave(1);
  }
  spawn(p) { p.x = this.spread(p.i, 120, 520); p.y = 290; }
  // short: after a miss the wave you drop back to is half as long
  startWave(w, short = false) {
    this.level = w;
    this.toDrop = Math.round((10 + w * 5) * (0.7 + 0.3 * this.crowd));
    if (short) this.toDrop = Math.ceil(this.toDrop / 2);
    this.dropT = 1.2;
    const v = Math.min(w, TOP_WAVE); // speed and drop rate top out at wave 8
    this.fall = (90 + v * 22) * this.diff.speed;
    this.rate = Math.max(0.16, (0.85 - v * 0.07) / (this.diff.density * (0.8 + 0.2 * this.crowd)));
    this.bomber.speed = (110 + v * 30) * this.diff.speed;
    this.musicRate = 1 + 0.04 * (v - 1); // the tune quickens with the bombs, up to 1.28x
    this.say('WAVE ' + w, 1.5);
  }
  // every 1,000 points a lost bucket comes back (never more than the team started with)
  bonus() {
    while (this.score >= this.nextBonus) {
      this.nextBonus += BONUS;
      if (this.lives >= this.maxLives) continue;
      this.lives++;
      this.sfx('extra');
      this.say('+1 BUCKET', 1.2);
      for (const p of this.players) if (!p.out) this.fx.push({ x: p.x, y: p.y, t: 0, life: 0.6, r: 40, color: p.color });
    }
  }
  // clearing a wave earns a bucket (a spare life once every player has a full stack), up to MAX_LIVES
  waveLife() {
    if (this.lives >= MAX_LIVES) return;
    this.lives++;
    this.sfx('extra');
    this.say('WAVE ' + this.level + '  +1 BUCKET', 1.5);
    for (const p of this.players) if (!p.out) this.fx.push({ x: p.x, y: p.y, t: 0, life: 0.6, r: 40, color: p.color });
  }
  // Touch, one person playing: put a finger on (or near) your buckets and drag them. The buckets
  // keep their distance from the finger, so they slide with it and never jump to where it is.
  dragTo(p) {
    const ts = this.touches;
    if (!ts || p.bot) { p.grab = null; return null; }
    let t = p.grab && ts.find((q) => q.id === p.grab.id);
    if (!t) {
      p.grab = null;
      const bottom = p.y + (this.stack(p) - 1) * GAP + BH;
      t = ts.filter((q) => Math.abs(q.x - p.x) < BW / 2 + GRAB && q.y > p.y - GRAB * 1.5 && q.y < bottom + GRAB)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (!t) return null;
      p.grab = { id: t.id, off: p.x - t.x };
    }
    return t.x + p.grab.off;
  }
  // Every player has a full stack of buckets while the team has 3 or more left; below that, one per bucket left.
  stack() { return clamp(this.lives, 1, STACK); }
  update(dt) {
    if (this.over) return;
    for (const p of this.players) {
      if (p.out) continue;
      const dx = this.dragTo(p);
      p.x = clamp(dx ?? p.x + p.input.x * SPEED * dt, BW / 2, 640 - BW / 2);
    }
    this.makeRoom({ gx: BW + 3, speed: SPEED, dt, along: 'x', ok: (x) => x >= BW / 2 && x <= 640 - BW / 2 });
    const b = this.bomber;
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);
    this.dropK += dt;
    if (this.pauseT > 0) { this.pauseT -= dt; return; }
    if (Math.abs(b.tx - b.x) < 4 || this.r() < 0.01) b.tx = 40 + this.r() * 560;
    b.x += Math.sign(b.tx - b.x) * Math.min(Math.abs(b.tx - b.x), b.speed * dt);
    if (this.toDrop > 0) {
      this.dropT -= dt;
      if (this.dropT <= 0) {
        this.bombs.push({ x: b.x, y: 66, wob: this.r() * 6 });
        this.toDrop--;
        this.dropK = 0;
        this.dropT = this.rate * (0.6 + this.r() * 0.8);
        this.sfx('tick');
      }
    } else if (!this.bombs.length) {
      this.add(this.level * 100);
      this.sfx('win');
      this.startWave(this.level + 1);
      this.waveLife();
      this.bonus();
    }
    for (const bm of this.bombs) {
      bm.y += this.fall * dt;
      for (const p of this.players) {
        if (p.out) continue;
        const n = this.stack(p);
        for (let k = 0; k < n; k++) {
          const by = p.y + k * GAP;
          if (Math.abs(bm.x - p.x) < BW / 2 + 4 && bm.y > by - 6 && bm.y < by + BH) {
            bm.caught = true;
            this.add(this.level);
            this.sfx('pick', 1 + (this.level % 6) * 0.08);
            this.burst(bm.x, by, p.color, 6, 60);
            this.fx.push({ x: bm.x, y: by, t: 0, life: 0.3, r: 18, color: p.color });
          }
        }
        if (bm.caught) break;
      }
    }
    this.bombs = this.bombs.filter((bm) => !bm.caught);
    this.bonus();
    if (this.bombs.some((bm) => bm.y > 350)) this.miss();
  }
  miss() {
    for (const bm of this.bombs) {
      this.burst(bm.x, Math.min(bm.y, 345), this.pal.orange, 10);
      this.fx.push({ x: bm.x, y: Math.min(bm.y, 345), t: 0, life: 0.5, r: 40, color: this.pal.orange, blast: true });
    }
    this.bombs = [];
    this.sfx('boom');
    this.shake = 0.4;
    this.lives--;
    if (this.lives <= 0) { this.lives = 0; this.end(false); return; }
    this.pauseT = 1.4;
    this.startWave(Math.max(1, this.level - 1), true);
  }
  // Palette-derived colours, worked out once per palette.
  colors() {
    const P = this.pal;
    if (this._c && this._c.P === P) return this._c;
    // seeded-free layout for the skyline so the game's own random numbers stay untouched
    const town = [];
    let x = -10, k = 7;
    const h = () => { k = (k * 1103515245 + 12345) & 0x7fffffff; return k / 0x7fffffff; };
    while (x < 650) {
      const w = 34 + Math.floor(h() * 40), top = 190 + Math.floor(h() * 110);
      const lit = [];
      for (let wy = top + 8; wy < 340; wy += 14) for (let wx = x + 6; wx < x + w - 8; wx += 10) if (h() < 0.22) lit.push(wx, wy);
      town.push({ x, w, top, lit, ant: h() < 0.3 });
      x += w + 2 + Math.floor(h() * 10);
    }
    const stars = [];
    for (let i = 0; i < 40; i++) stars.push(Math.floor(h() * 640), 80 + Math.floor(h() * 140), h());
    this._c = {
      P, town, stars,
      town1: mix(P.bg, P.bg2, 0.55), town2: mix(P.bg, P.bg2, 0.3), win: mix(P.bg2, P.yellow, 0.22),
      roof: P.bg2, brick: mix(P.bg2, P.line, 0.6), mortar: mix(P.bg2, P.bg, 0.5),
      bomb: mix(P.dim, P.bg, 0.15), bombHi: mix(P.dim, P.fg, 0.6), spark: P.fg,
      // the bomber wears a colour no player has in this theme
      hat: mix(foe(P, ['purple', 'pink']), P.bg, 0.25), knit1: mix(foe(P, ['purple', 'pink']), P.bg2, 0.55), knit2: P.dim,
      buckets: {}, // per player colour: [dark band, light rim]
      ground: P.line, street: mix(P.line, P.dim, 0.5), shadow: P.bg,
    };
    return this._c;
  }
  draw(g) {
    const P = this.pal, C = this.colors();
    // night sky, stars and a sleeping town behind the play area
    for (let i = 0; i < C.stars.length; i += 3) {
      g.alpha(0.25 + 0.35 * Math.abs(Math.sin(this.t * 0.8 + C.stars[i + 2] * 9)));
      g.rect(C.stars[i], C.stars[i + 1], 1.5, 1.5, P.dim);
    }
    g.alpha(1);
    for (const b of C.town) {
      g.rect(b.x, b.top, b.w, 350 - b.top, C.town1);
      g.rect(b.x, b.top, b.w, 3, C.town2);
      if (b.ant) g.rect(b.x + b.w / 2, b.top - 12, 1.5, 12, C.town1);
      for (let i = 0; i < b.lit.length; i += 2) g.rect(b.lit[i], b.lit[i + 1], 4, 6, C.win);
    }
    // rooftop the bomber paces along: a brick parapet
    g.rect(0, 22, 640, 50, C.roof);
    g.rect(28, 30, 22, 30, C.brick); g.rect(25, 28, 28, 4, C.mortar);
    g.rect(596, 36, 18, 24, C.brick); g.rect(593, 34, 24, 4, C.mortar);
    g.rect(0, 60, 640, 14, C.brick);
    for (let r = 0; r < 2; r++) {
      g.rect(0, 60 + r * 7, 640, 1, C.mortar);
      for (let x = (r ? 10 : 0); x < 640; x += 20) g.rect(x, 60 + r * 7, 1, 7, C.mortar);
    }
    g.rect(0, 72, 640, 2, P.line);
    // bomber: steps while walking, arms up just after a throw
    const b = this.bomber;
    const walking = Math.abs(b.tx - b.x) > 4 && !(this.pauseT > 0);
    const step = walking && Math.floor(this.t * 10) % 2;
    const throwing = this.dropK < 0.18;
    const rows = throwing ? BOMBER_UP : step ? BOMBER_B : BOMBER_A;
    // snap to whole pixels so the 3 px blocks don't leave seams
    g.sprite(rows, Math.round(b.x) + 0.5, 46.5 - (step ? 1 : 0), 3, { H: C.hat, F: P.fg, e: P.bg, m: P.bg, t: P.fg, S: C.knit1, s: C.knit2, A: P.fg, L: P.dim });
    // bombs, with a shadow on the street and a fuse that burns down as they fall
    for (const bm of this.bombs) {
      const sw = 4 + (bm.y / 350) * 10;
      g.alpha(0.25 + 0.35 * (bm.y / 350)); g.rect(bm.x - sw / 2, 349, sw, 2, C.shadow); g.alpha(1);
      const sway = Math.sin(this.t * 6 + bm.wob) * 0.25;
      g.circle(bm.x, bm.y, 6, C.bomb);
      g.ring(bm.x, bm.y, 6, C.bombHi, 1);
      g.circle(bm.x - 2, bm.y - 2, 1.6, C.bombHi);
      g.rect(bm.x - 2, bm.y - 8, 4, 3, C.bombHi);
      const fl = 2 + 5 * Math.max(0, 1 - (bm.y - 66) / 284);
      const fx = bm.x + Math.sin(sway) * fl, fy = bm.y - 8 - Math.cos(sway) * fl;
      g.line(bm.x, bm.y - 8, fx, fy, P.dim, 1.5);
      g.glow(P.orange, 10);
      g.circle(fx, fy, Math.floor(this.t * 20 + bm.wob) % 2 ? 2.2 : 1.4, C.spark);
      g.noGlow();
    }
    // buckets: tied together with rope, rim and band in the player's colour
    for (const p of this.players) {
      if (p.out) continue;
      const n = this.stack(p);
      const [dark, rim] = C.buckets[p.color] || (C.buckets[p.color] = [mix(p.color, P.bg, 0.45), mix(p.color, P.fg, 0.4)]);
      for (let k = 0; k < n - 1; k++) {
        const y = p.y + k * GAP;
        g.rect(p.x - BW / 2 + 7, y + BH, 1.5, GAP - BH, dark);
        g.rect(p.x + BW / 2 - 8.5, y + BH, 1.5, GAP - BH, dark);
      }
      g.glow(p.color, 8);
      for (let k = 0; k < n; k++) {
        const y = p.y + k * GAP;
        g.poly([p.x - BW / 2, y, p.x + BW / 2, y, p.x + BW / 2 - 5, y + BH, p.x - BW / 2 + 5, y + BH], p.color);
      }
      g.noGlow();
      for (let k = 0; k < n; k++) {
        const y = p.y + k * GAP;
        // a background-coloured edge keeps buckets apart where players overlap
        g.poly([p.x - BW / 2, y, p.x + BW / 2, y, p.x + BW / 2 - 5, y + BH, p.x - BW / 2 + 5, y + BH], P.bg, true, 1);
        g.rect(p.x - BW / 2, y, BW, 2, rim);
        g.rect(p.x - BW / 2 + 4, y + 5, BW - 8, 1.5, dark);
        g.rect(p.x - BW / 2 + 9, y + 2, 1.5, BH - 3, dark);
        g.rect(p.x + BW / 2 - 10.5, y + 2, 1.5, BH - 3, dark);
      }
    }
    // catch rings and blast flashes
    for (const f of this.fx) {
      const k = f.t / f.life;
      g.alpha(1 - k);
      if (f.blast) { g.glow(f.color, 14); g.circle(f.x, f.y, f.r * k * 0.6, mix(f.color, P.fg, 0.3)); g.noGlow(); }
      g.ring(f.x, f.y, 4 + f.r * k, f.color, f.blast ? 3 : 1.5);
    }
    g.alpha(1);
    // the street
    g.rect(0, 350, 640, 10, C.ground);
    for (let x = 8; x < 640; x += 32) g.rect(x, 354, 14, 1.5, C.street);
  }
}

// The rooftop bomber: a grinning figure in a wide hat and a striped jumper.
const BOMBER_TOP = [
  '....HHH....',
  '...HHHHH...',
  '.HHHHHHHHH.',
  '...FFFFF...',
  '...FeFeF...',
  '...mtmtm...',
  '....FFF....',
];
const BOMBER_A = [...BOMBER_TOP, '.A.SSSSS.A.', '.A.sssss.A.', '...SSSSS...', '...L...L...'];
const BOMBER_B = [...BOMBER_TOP, '.A.SSSSS.A.', '.A.sssss.A.', '...SSSSS...', '....L.L....'];
const BOMBER_UP = [...BOMBER_TOP.slice(0, 6), 'A...FFF...A', '.A.SSSSS.A.', '...sssss...', '...SSSSS...', '...L...L...'];

export default {
  id: 'fuse-catch',
  title: 'Fuse Catch',
  genre: 'Reflex catcher',
  blurb: 'A grinning bomber on the rooftop drops lit bombs ever faster. Slide your buckets underneath and catch every one. One miss and the whole wave goes up.',
  controls: 'Left/right: move your buckets. More players = more buckets on the field, same shared stock.',
  touchDrag: true, // one person on a touchscreen drags their buckets (see dragTo)
  turns: true, // two or more players can also take turns, one full game each
  icon: ['..XXX...', '.X...X..', '........', '...oo...', '..oooo..', '...oo...', 'yyyyyyyy', '.yyyyyy.'],

  // Bot: catch the lowest bomb that is its to catch; otherwise shadow the bomber.
  // With people on the team it hands off: a bomb near a person, that they can reach in time, is theirs, and the bot
  // stays out of their way rather than crowd them. But when the person is about to miss one (it's nearly down and
  // they're not under it or heading there), the bot dives in for a last-moment save if it can get there: while
  // such a bomb falls it waits beside it, on the far side from the person. Whether it tries goes with its skill.
  bot(g, p, m) {
    const live = g.players.filter((q) => q !== p && !q.out);
    const people = live.filter((q) => !q.bot);
    const lands = (q, bm) => Math.max(0, (q.y - bm.y) / g.fall); // seconds until it reaches q's buckets
    // seconds until it falls past q's lowest bucket: the very last chance to catch it
    const last = (q, bm) => Math.max(0, (q.y + (g.stack(q) - 1) * GAP + BH - 2 - bm.y) / g.fall);
    const reach = BW / 2 + 4; // how far off the middle of the buckets a bomb is still caught
    const theirs = (bm) => people.some((q) => Math.abs(q.x - bm.x) - BW / 2 < Math.min(HANDOFF, SPEED * 0.6 * lands(q, bm)));
    // a handed-off bomb stays theirs while they stay near it; the bot takes it back if they go off after another one
    const given = m.given || (m.given = new WeakSet());
    for (const bm of g.bombs) if (!given.has(bm) && theirs(bm)) given.add(bm);
    const handed = g.bombs.filter((bm) => given.has(bm) && people.some((q) => Math.abs(q.x - bm.x) - BW / 2 < HANDOFF + 30));
    // How each person is moving: the stick, or for a finger dragging the buckets, how far they went since the last look.
    const seen = m.seen || (m.seen = new WeakMap());
    const vel = (q) => {
      const s = seen.get(q), dt = s ? g.t - s.t : 0;
      return g.touches && dt > 0 ? clamp((q.x - s.x) / dt, -SPEED * 3, SPEED * 3) : q.input.x * SPEED;
    };
    const vs = new Map(people.map((q) => [q, vel(q)]));
    for (const q of people) seen.set(q, { x: q.x, t: g.t });
    // heading under it: the way they're moving now takes their buckets under it before it falls past them
    const heading = (bm) => people.some((q) => {
      const goes = clamp(q.x + vs.get(q) * last(q, bm), BW / 2, 640 - BW / 2);
      return bm.x > Math.min(q.x, goes) - reach + 4 && bm.x < Math.max(q.x, goes) + reach - 4;
    });
    // Will a person get it? Yes if they're under it or heading there, or while there's still time for them
    // to react and get there at full speed.
    const saved = (bm) => heading(bm) || people.some((q) => last(q, bm) > Math.max(0, Math.abs(q.x - bm.x) - reach) / SPEED + 0.35);
    // whether the bot will try to save a bomb is decided once per bomb: more often on higher difficulties
    const tries = m.tries || (m.tries = new WeakMap());
    const will = (bm) => {
      if (!tries.has(bm)) tries.set(bm, m.rnd() < 0.45 + 0.55 * m.skill);
      return tries.get(bm);
    };
    // The bot sets off once it's the last moment for the person, or for itself to still get there (its
    // reaction time counted).
    const rescue = handed.filter((bm) => {
      const t = last(p, bm), gap = Math.abs(p.x - bm.x) - reach;
      return t < Math.max(RESCUE, Math.max(0, gap) / SPEED + 0.4 - 0.25 * m.skill) && gap < SPEED * t + 6 && !saved(bm) && will(bm);
    }).sort((a, b) => b.y - a.y)[0];
    // The computer players share out the rest, lowest bomb first: each goes to the nearest one with nothing lower to
    // catch (or whose lower bomb falls so close by, or so much earlier, that it gets both).
    const jobs = new Map();
    for (const bm of g.bombs.filter((b) => !handed.includes(b)).sort((a, b) => b.y - a.y)) {
      const can = g.players.filter((q) => q.bot && !q.out).map((q) => {
        const had = jobs.get(q), from = had ? had[had.length - 1] : null;
        const go = from ? Math.abs(from.x - bm.x) : Math.abs(q.x - bm.x), time = from ? (from.y - bm.y) / g.fall : lands(q, bm);
        return { q, go: go + (from && go - reach > SPEED * 0.8 * time ? 2000 : from ? 60 : 0) };
      }).sort((a, b) => a.go - b.go || a.q.i - b.q.i)[0];
      if (can) jobs.set(can.q, [...(jobs.get(can.q) || []), bm]);
    }
    const mine = (jobs.get(p) || [])[0];
    if (rescue && (!mine || rescue.y >= mine.y - 20)) {
      const rx = rescue.x + Bot.miss(m, 12);
      return { x: Math.abs(rx - p.x) < 4 ? 0 : Math.sign(rx - p.x) };
    }
    // nothing to catch: with other computer players about, each waits over its own stretch of the street and leans
    // toward the bomber; alone it shadows the bomber
    const bots = g.players.filter((q) => q.bot && !q.out).sort((a, b) => a.x - b.x || a.i - b.i), nb = bots.length;
    const home = (640 * (bots.indexOf(p) + 0.5)) / nb, lean = nb > 1 ? 0.25 + 0.5 / nb + 0.06 * (p.i % 3) : 1;
    let tx = (mine ? mine.x : home + (g.bomber.x - home) * lean) + Bot.miss(m, 26);
    // The lowest handed-off bomb falling before its own target that is over (or about to be over) its buckets,
    // or that the person isn't heading for: it waits beside that one, out of the person's way (on the far
    // side from them when it's standing by), ready to step in.
    const watch = (bm) => !heading(bm) && will(bm);
    const near = handed.filter((bm) => (!mine || bm.y > mine.y) && (watch(bm) || Math.min(Math.abs(bm.x - tx), Math.abs(bm.x - p.x)) < BW + 12))
      .sort((a, b) => b.y - a.y)[0];
    if (near) {
      const owner = people.reduce((a, q) => (Math.abs(q.x - near.x) < Math.abs(a.x - near.x) ? q : a));
      let side = watch(near) ? Math.sign(near.x - owner.x) || Math.sign(p.x - near.x) || 1 : Math.sign(p.x - near.x) || Math.sign(near.x - owner.x) || 1;
      if (near.x + side * (BW + 16) < BW / 2 || near.x + side * (BW + 16) > 640 - BW / 2) side = -side;
      tx = near.x + side * (BW + 16);
    }
    // never on top of another computer player: they keep their order along the street
    const [lo, hi] = Bot.room(g, p, BW + 6);
    tx = clamp(tx, lo, hi);
    return { x: Math.abs(tx - p.x) < 5 ? 0 : Math.sign(tx - p.x) * Math.min(1, Math.abs(tx - p.x) / 30) };
  },
  Game: FuseCatch,
};
