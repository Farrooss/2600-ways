// Maze Dash — everyone through the maze to the exit before the hunters catch you. GPL-3.0-or-later.
import { Game } from '../game.js';
import { makeMaze, mazeToTiles, bfsStep } from '../util.js';

const TS = 16, OX = 8, OY = 23;
const DIRS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };

class MazeDash extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'MAZE';
    if (this.versus) {
      // Versus: a race over five mazes. First out scores 3, second 2, third 1.
      // Hunters send you back to the start instead of taking a life.
      this.rounds = 5;
      this.showLives = false;
      for (const p of this.players) p.lives = Infinity;
    }
    this.newMaze(1);
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + (p.score === 1 ? ' pt' : ' pts'); }
  newMaze(w) {
    this.level = w;
    const cells = makeMaze(19, 10, this.r, w > 2 ? 0.25 : 0.1);
    this.tiles = mazeToTiles(cells);
    this.th = this.tiles.length; this.tw = this.tiles[0].length;
    this.exitRow = 1 + 2 * this.r.int(0, 9);
    this.tiles[this.exitRow][this.tw - 1] = 0;
    this.dark = w >= 3;
    this.timeLeft = this.versus ? 60 : 60 + 10 * this.n;
    this.place = 0;
    this.gems = [];
    if (!this.versus) for (let i = 0; i < 6; i++) this.gems.push({ x: 1 + 2 * this.r.int(2, 17), y: 1 + 2 * this.r.int(0, 9) });
    for (const p of this.players) { p.done = false; if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1; } }
    const nh = Math.max(1, Math.round((1 + Math.floor(w / 2)) * this.diff.density * Math.sqrt(this.crowd)));
    this.hunters = [];
    for (let i = 0; i < nh; i++) {
      const x = 1 + 2 * this.r.int(8, 18), y = 1 + 2 * this.r.int(0, 9);
      this.hunters.push({ x, y, dir: 'l', speed: (3.6 + w * 0.25) * this.diff.speed, think: 0 });
    }
    this.say((this.versus ? 'RACE ' + w + ' OF ' + this.rounds : 'MAZE ' + w) + (this.dark ? ' — LIGHTS OUT' : ''), 1.5);
  }
  spawn(p) {
    const rows = [1, 7, 13, 19];
    // in a race everyone starts on the same square, the one furthest from the exit
    p.x = 1; p.y = this.versus ? (this.exitRow < 10 ? 19 : 1) : rows[p.i % 4]; p.dir = null; p.want = null;
  }
  open(x, y) { return y >= 0 && y < this.th && x >= 0 && x < this.tw && !this.tiles[y][x]; }
  stepMover(m, want, speed, dt) {
    // grid movement: only turn on tile centres
    let left = speed * dt;
    while (left > 0) {
      const cx = Math.round(m.x), cy = Math.round(m.y);
      const atC = Math.abs(m.x - cx) < 1e-6 && Math.abs(m.y - cy) < 1e-6;
      if (atC) {
        m.x = cx; m.y = cy;
        if (want && this.open(cx + DIRS[want][0], cy + DIRS[want][1])) m.dir = want;
        if (!m.dir || !this.open(cx + DIRS[m.dir][0], cy + DIRS[m.dir][1])) { m.dir = null; return; }
      } else if (want && m.dir && DIRS[want][0] === -DIRS[m.dir][0] && DIRS[want][1] === -DIRS[m.dir][1]) m.dir = want;
      const [dx, dy] = DIRS[m.dir];
      // distance to next centre along the direction
      const tx = dx > 0 ? Math.floor(m.x + 1e-6) + 1 : dx < 0 ? Math.ceil(m.x - 1e-6) - 1 : m.x;
      const ty = dy > 0 ? Math.floor(m.y + 1e-6) + 1 : dy < 0 ? Math.ceil(m.y - 1e-6) - 1 : m.y;
      const d = Math.abs(tx - m.x) + Math.abs(ty - m.y);
      const mv = Math.min(d, left);
      m.x += dx * mv; m.y += dy * mv;
      left -= mv;
      if (mv === d) { m.x = Math.round(m.x); m.y = Math.round(m.y); }
    }
  }
  update(dt) {
    if (this.over) return;
    this.timeLeft -= dt;
    this.extra = 'TIME ' + Math.max(0, Math.ceil(this.timeLeft));
    if (this.timeLeft <= 0 && this.versus) { this.nextRace(); return; }
    if (this.timeLeft <= 0) {
      for (const p of this.alive()) if (!p.done) this.kill(p, { force: true });
      this.timeLeft = 30;
    }
    for (const p of this.players) {
      if (p.dead || p.done) continue;
      const i = p.input;
      let want = null;
      if (Math.abs(i.x) > Math.abs(i.y)) want = i.x < 0 ? 'l' : 'r';
      else if (i.y) want = i.y < 0 ? 'u' : 'd';
      if (want) p.want = want;
      this.stepMover(p, want || null, 6.5, dt);
      if (!want && p.dir) { /* keep gliding to the next centre */ }
      if (p.x >= this.tw - 1.2 && Math.round(p.y) === this.exitRow) {
        p.done = true;
        if (this.versus) {
          const pts = [3, 2, 1][this.place++] || 0;
          this.add(pts, p);
          this.say('P' + (p.i + 1) + ' +' + pts, 0.8);
        } else this.add(500 + Math.ceil(this.timeLeft) * 20);
        this.sfx('coin');
      }
      for (const gm of this.gems) if (!gm.got && Math.abs(gm.x - p.x) < 0.6 && Math.abs(gm.y - p.y) < 0.6) { gm.got = true; this.add(100); this.sfx('pick'); }
    }
    const targets = this.alive().filter((p) => !p.done);
    for (const h of this.hunters) {
      const cx = Math.round(h.x), cy = Math.round(h.y);
      const atC = Math.abs(h.x - cx) < 0.05 && Math.abs(h.y - cy) < 0.05;
      let want = h.dir;
      if (atC && targets.length) {
        const opts = Object.keys(DIRS).filter((k) => this.open(cx + DIRS[k][0], cy + DIRS[k][1]) && !(h.dir && DIRS[k][0] === -DIRS[h.dir][0] && DIRS[k][1] === -DIRS[h.dir][1]));
        let tgt = targets[0], bd = 1e9;
        for (const p of targets) { const d = Math.abs(p.x - h.x) + Math.abs(p.y - h.y); if (d < bd) { bd = d; tgt = p; } }
        if (this.r() < this.diff.aim * 0.8 || bd < 6) {
          const [dx, dy] = bfsStep(this.tiles, cx, cy, Math.round(tgt.x), Math.round(tgt.y));
          want = Object.keys(DIRS).find((k) => DIRS[k][0] === dx && DIRS[k][1] === dy) || want;
        } else if (opts.length) want = this.r.pick(opts);
        if (!want || !this.open(cx + DIRS[want][0], cy + DIRS[want][1])) want = opts.length ? this.r.pick(opts) : null;
      }
      if (!h.dir) h.dir = 'l';
      this.stepMover(h, want, h.speed, dt);
      if (!h.dir) {
        const opts = Object.keys(DIRS).filter((k) => this.open(cx + DIRS[k][0], cy + DIRS[k][1]));
        h.dir = opts.length ? this.r.pick(opts) : 'l';
      }
      for (const p of targets) if (Math.abs(p.x - h.x) < 0.7 && Math.abs(p.y - h.y) < 0.7) this.kill(p);
    }
    const left = this.players.filter((p) => !p.out && !p.done);
    if (this.versus) { if (left.length <= 1) this.nextRace(); return; }
    if (!left.length && this.players.some((p) => p.done)) {
      this.add(1000 * this.level);
      this.sfx('win');
      this.newMaze(this.level + 1);
    }
  }
  nextRace() {
    if (this.level >= this.rounds) { this.end(true); return; }
    this.sfx('win');
    this.newMaze(this.level + 1);
  }
  draw(g) {
    const P = this.pal;
    const wall = this.level % 2 ? P.blue : P.purple;
    for (let y = 0; y < this.th; y++) for (let x = 0; x < this.tw; x++) if (this.tiles[y][x]) g.rect(OX + x * TS, OY + y * TS, TS, TS, wall);
    g.glow(P.green, 10);
    g.rect(OX + (this.tw - 1) * TS, OY + this.exitRow * TS, TS, TS, P.green);
    g.noGlow();
    for (const gm of this.gems) if (!gm.got) g.poly([OX + gm.x * TS + 8, OY + gm.y * TS + 3, OX + gm.x * TS + 13, OY + gm.y * TS + 8, OX + gm.x * TS + 8, OY + gm.y * TS + 13, OX + gm.x * TS + 3, OY + gm.y * TS + 8], P.yellow);
    for (const h of this.hunters) {
      const x = OX + h.x * TS + 8, y = OY + h.y * TS + 8;
      g.glow(P.red, 8);
      g.poly([x, y - 7, x + 7, y + 7, x - 7, y + 7], P.red);
      g.rect(x - 3, y, 2, 2, P.bg); g.rect(x + 1, y, 2, 2, P.bg);
    }
    g.noGlow();
    for (const p of this.players) {
      if (this.hidden(p) || p.done) continue;
      g.glow(p.color, 10);
      const o = this.versus ? [[-2, -2], [2, 2], [2, -2], [-2, 2]][p.i] : [0, 0];
      g.circle(OX + p.x * TS + 8 + o[0], OY + p.y * TS + 8 + o[1], 6, p.color);
    }
    g.noGlow();
    if (this.dark) {
      const c = g.ctx;
      c.save();
      c.beginPath();
      c.rect(0, 22, 640, 338);
      const r = this.diff.assist ? 80 : 56;
      for (const p of this.players) if (!p.dead && !p.done) { const x = OX + p.x * TS + 8, y = OY + p.y * TS + 8; c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2, true); }
      c.fillStyle = P.bg;
      c.fill('evenodd');
      c.restore();
      g.glow(P.green, 10);
      g.rect(OX + (this.tw - 1) * TS, OY + this.exitRow * TS, TS, TS, P.green);
      g.noGlow();
      for (const h of this.hunters) g.rect(OX + h.x * TS + 6, OY + h.y * TS + 6, 4, 4, P.red);
    }
  }
}

export default {
  id: 'maze-dash',
  title: 'Maze Dash',
  genre: 'Maze race',
  blurb: 'A new maze every round. Get everybody out through the green exit on the right before time runs out, and stay away from the hunters. From maze 3 the lights go out and you only see what is near you.',
  controls: 'Stick/arrows: run (turns happen at junctions).  Grab the gems for points.  Escaped players wait at the exit.',
  versus: 'Race over five mazes: first out scores 3, second 2, third 1. Hunters send you back to the start.',
  icon: ['XXXXXXXX', 'X...X..X', 'X.X.X.XX', 'X.X...g.', 'X.XXXX.X', 'X.o..r.X', 'X...X..X', 'XXXXXXXX'],
  Game: MazeDash,
};
