// Maze Dash — everyone through the maze to the exit before the hunters catch you. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { makeMaze, mazeToTiles } from '../util.js';
import { mix } from '../gfx.js';

const TS = 16, OX = 8, OY = 23;
let darkLayer = null; // reused canvas for the lights-out darkness
const DIRS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const BACK = { l: 'r', r: 'l', u: 'd', d: 'u' };
const RIGHT_OF = { r: 'd', d: 'l', l: 'u', u: 'r' }, LEFT_OF = { r: 'u', u: 'l', l: 'd', d: 'r' };
// A player a hunter touches is stunned: stands still for STUN_STILL seconds, then creeps off and
// speeds back up to full speed over STUN_SLOW more seconds. The hunter carries on its round.
const STUN_STILL = 1.5, STUN_SLOW = 3.5, RUN = 6.5;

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
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + (p.score === 1 ? ' pt' : ' pts') + (this.variant === 'blockers' ? ' ' + '■'.repeat(p.blocksLeft || 0) : ''); }
  newMaze(w) {
    this.level = w;
    // co-op maze 1 is a warm-up: no hunters, no dead ends and many walls knocked through
    const easy = !this.versus && w === 1;
    // co-op is a friendly run with no hunters and no darkness: hunters come only in the Hunters
    // rule set and darkness only in Lights out
    const hunted = this.variant === 'hunters';
    const cells = makeMaze(19, 10, this.r, easy ? 1 : w > 2 ? 0.25 : 0.1);
    this.tiles = mazeToTiles(cells);
    this.th = this.tiles.length; this.tw = this.tiles[0].length;
    if (easy) for (let y = 1; y < this.th - 1; y++) for (let x = 1; x < this.tw - 1; x++) {
      if ((x + y) % 2 === 1 && this.tiles[y][x] && this.r() < 0.45) this.tiles[y][x] = 0;
    }
    this.exitRow = 1 + 2 * this.r.int(0, 9);
    this.tiles[this.exitRow][this.tw - 1] = 0;
    this.dark = false;
    // versus rule sets: 'dark' (lights out, the maze flashes now and then), 'blockers' (A drops a
    // wall behind you), 'catch' (catch the runaway sparks; the exit opens once they're all caught)
    if (this.variant === 'dark') { this.dark = true; this.flashT = 0; this.musicName = 'maze-dash-dark'; } // its own creepy tune (audio.js)
    this.blocks = [];
    this.sparks = [];
    if (this.variant === 'catch') {
      const ns = this.n + 1;
      for (let k = 0; k < ns; k++) this.sparks.push({ x: 1 + 2 * this.r.int(6, 18), y: 1 + 2 * this.r.int(0, 9), dir: null, speed: 4.4 * this.diff.speed * (this.diff.assist ? 0.8 : 1) });
    }
    this.timeLeft = this.variant === 'catch' ? 80 : this.versus ? 60 : 60 + 10 * this.n;
    this.place = 0;
    this.gems = [];
    if (!this.versus) for (let i = 0; i < 6; i++) this.gems.push({ x: 1 + 2 * this.r.int(2, 17), y: 1 + 2 * this.r.int(0, 9) });
    for (const p of this.players) { p.done = false; p.blocksLeft = 3; p.stun = 0; if (!p.out) { p.dead = false; this.spawn(p); p.inv = 1; } }
    const nh = Math.max(1, Math.round((1 + Math.floor(w / 2)) * this.diff.density * Math.sqrt(this.crowd)));
    this.hunters = [];
    // hunters follow a fixed rule, never the players: even ones always take the right-hand turn,
    // odd ones the left-hand turn, so their rounds can be learned
    for (let i = 0; i < (hunted ? nh : 0); i++) {
      const x = 1 + 2 * this.r.int(8, 18), y = 1 + 2 * this.r.int(0, 9);
      this.hunters.push({ x, y, dir: 'l', hand: i % 2 ? 'l' : 'r', speed: (3.6 + w * 0.25) * this.diff.speed });
    }
    const sub = this.variant === 'hunters' ? ' — WATCH OUT FOR HUNTERS' : this.variant === 'catch' ? ' — CATCH THE SPARKS' : this.variant === 'blockers' ? ' — A: DROP A BLOCK' : this.dark ? ' — LIGHTS OUT' : '';
    this.say((this.versus ? 'RACE ' + w + ' OF ' + this.rounds : 'MAZE ' + w) + sub, 1.5);
  }
  spawn(p) {
    const rows = [1, 7, 13, 19];
    // in a race everyone starts on the same square, the one furthest from the exit
    p.x = 1; p.y = this.versus ? (this.exitRow < 10 ? 19 : 1) : rows[p.i % 4]; p.dir = null; p.want = null;
  }
  get locked() { return this.sparks.length > 0; }
  open(x, y) {
    if (!(y >= 0 && y < this.th && x >= 0 && x < this.tw && !this.tiles[y][x])) return false;
    if (this.locked && x === this.tw - 1 && y === this.exitRow) return false;
    for (const b of this.blocks) if (b.x === x && b.y === y) return false;
    return true;
  }
  // Hunters keep out of the start column (players need a safe place to begin) and off the exit.
  hunterOpen(x, y) { return x > 2 && x < this.tw - 1 && this.open(x, y); }
  // Where a hunter goes from a tile centre: its own hand's turn first, then straight on, then the
  // other turn, and back only from a dead end.
  hunterDir(h, cx, cy) {
    const d = h.dir || 'l', a = h.hand === 'l' ? LEFT_OF : RIGHT_OF, b = h.hand === 'l' ? RIGHT_OF : LEFT_OF;
    for (const k of [a[d], d, b[d], BACK[d]]) if (this.hunterOpen(cx + DIRS[k][0], cy + DIRS[k][1])) return k;
    return null;
  }
  // The direction(s) a stick points: the main one first, and for a diagonal also the second one.
  wants(i) {
    const ax = Math.abs(i.x || 0), ay = Math.abs(i.y || 0);
    if (!ax && !ay) return [];
    const h = ax ? (i.x < 0 ? 'l' : 'r') : null, v = ay ? (i.y < 0 ? 'u' : 'd') : null;
    const [main, sec] = ax >= ay ? [h, v] : [v, h];
    return sec && Math.min(ax, ay) >= 0.45 * Math.max(ax, ay) ? [main, sec] : [main];
  }
  // A player's turn at a tile centre. With a diagonal held it takes whichever of the two ways is
  // open, turning off its current line first, so corners are run round without a stop. Pushing
  // into a wall where the corridor bends one way only also takes the bend.
  playerTurn(m, wants, cx, cy) {
    const ok = (k) => this.open(cx + DIRS[k][0], cy + DIRS[k][1]);
    if (!wants.length) return m.dir && ok(m.dir) ? m.dir : null;
    if (wants.length === 2) {
      const [a, b] = wants[0] === m.dir ? [wants[1], wants[0]] : wants[1] === m.dir ? [wants[0], wants[1]] : wants;
      if (ok(a)) return a;
      if (ok(b)) return b;
    } else if (ok(wants[0])) return wants[0];
    if (m.dir && ok(m.dir)) return m.dir;
    const opp = wants.map((k) => BACK[k]);
    const ways = Object.keys(DIRS).filter((k) => ok(k) && !opp.includes(k) && !wants.includes(k) && !(m.dir && k === BACK[m.dir]));
    return ways.length === 1 ? ways[0] : null;
  }
  // Blockers: drop a wall on the square behind you. It stands for 8 seconds.
  dropBlock(p) {
    const d = p.dir || p.want;
    if (!d || p.blocksLeft <= 0) return;
    const bx = Math.round(p.x) - DIRS[d][0], by = Math.round(p.y) - DIRS[d][1];
    if (!this.open(bx, by) || (bx === 1 && (by === 1 || by === 19)) || bx >= this.tw - 1) return;
    const near = (m) => Math.abs(m.x - bx) + Math.abs(m.y - by) < 1.05;
    if (this.players.some((q) => q !== p && !q.dead && !q.done && near(q)) || this.hunters.some(near)) return;
    p.blocksLeft--;
    this.blocks.push({ x: bx, y: by, t: 8, owner: p });
    this.sfx('hit');
  }
  // Catch: each spark runs to the reachable square furthest from every player.
  moveSpark(sp, dist, dt) {
    const cx = Math.round(sp.x), cy = Math.round(sp.y);
    let want = sp.dir;
    if (Math.abs(sp.x - cx) < 1e-6 && Math.abs(sp.y - cy) < 1e-6) {
      let bestD = -1;
      for (const k of Object.keys(DIRS)) {
        const nx = cx + DIRS[k][0], ny = cy + DIRS[k][1];
        if (!this.open(nx, ny)) continue;
        // ...and away from the other sparks, so they scatter instead of hiding in one corner together
        let crowd = 0;
        for (const o of this.sparks) { if (o === sp) break; crowd += Math.max(0, 9 - Math.abs(o.x - nx) - Math.abs(o.y - ny)) * 3; }
        const dd = (dist[ny * this.tw + nx] ?? 99) - crowd + this.r() * 0.5;
        if (dd > bestD) { bestD = dd; want = k; }
      }
    }
    this.stepMover(sp, want, sp.speed * (1 - 0.05 * this.sparks.indexOf(sp)), dt);
  }
  distMap() {
    const W = this.tw, dist = new Array(W * this.th).fill(undefined), q = [];
    for (const p of this.players) if (!p.dead && !p.done) { const k = Math.round(p.y) * W + Math.round(p.x); dist[k] = 0; q.push(k); }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], x = k % W, y = (k - x) / W;
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = x + dx, ny = y + dy, nk = ny * W + nx;
        if (this.open(nx, ny) && dist[nk] === undefined) { dist[nk] = dist[k] + 1; q.push(nk); }
      }
    }
    return dist;
  }
  // Grid movement: turns happen on tile centres, and the distance left over after a turn is run in
  // the new direction in the same frame, so turning never costs speed. `want` is a direction, or a
  // function (cx, cy) giving the direction to take from that centre (null to stop).
  stepMover(m, want, speed, dt) {
    let left = speed * dt;
    while (left > 0) {
      const cx = Math.round(m.x), cy = Math.round(m.y);
      const atC = Math.abs(m.x - cx) < 1e-6 && Math.abs(m.y - cy) < 1e-6;
      if (atC) {
        m.x = cx; m.y = cy;
        if (typeof want === 'function') m.dir = want(cx, cy);
        else if (want && this.open(cx + DIRS[want][0], cy + DIRS[want][1])) m.dir = want;
        if (!m.dir || !this.open(cx + DIRS[m.dir][0], cy + DIRS[m.dir][1])) { m.dir = null; return; }
      } else {
        const w = typeof want === 'function' ? m.rev : want;
        if (w && m.dir && w === BACK[m.dir]) m.dir = w;
      }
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
    this.extra = 'TIME ' + Math.max(0, Math.ceil(this.timeLeft)) + (this.variant === 'catch' ? (this.locked ? '   SPARKS LEFT ' + this.sparks.length : '   EXIT OPEN') : '');
    if (this.variant === 'dark') this.flashT += dt;
    for (const b of this.blocks) b.t -= dt;
    this.blocks = this.blocks.filter((b) => b.t > 0);
    if (this.sparks.length) {
      const dist = this.distMap();
      for (const sp of this.sparks) this.moveSpark(sp, dist, dt);
    }
    if (this.timeLeft <= 0 && this.versus) { this.nextRace(); return; }
    if (this.timeLeft <= 0) {
      for (const p of this.alive()) if (!p.done) this.kill(p, { force: true });
      this.timeLeft = 30;
    }
    for (const p of this.players) {
      if (p.dead || p.done) continue;
      const i = p.input;
      const ws = this.wants(i);
      if (ws.length) p.want = ws[0];
      if (this.variant === 'blockers' && i.ap) this.dropBlock(p);
      // between centres only a straight push back the other way turns you round
      p.rev = ws.length === 1 ? ws[0] : null;
      let speed = RUN;
      if (p.stun > 0) {
        p.stun -= dt;
        speed = p.stun > STUN_SLOW ? 0 : RUN * (0.2 + 0.8 * (1 - Math.max(0, p.stun) / STUN_SLOW));
      }
      // computer players don't run on top of whoever is just ahead
      // (in a race they also string out along the corridor instead of running nose to tail)
      if (p.bot && speed > 0) {
        const on = this.players.filter((q) => !q.dead && !q.done);
        speed *= Bot.queue(p, on, DIRS);
        if (this.versus && speed === RUN && Bot.queue(p, on.filter((q) => q.bot), DIRS, 'x', 'y', 5) < 1) speed *= 0.82;
      }
      if (speed > 0) this.stepMover(p, (cx, cy) => this.playerTurn(p, ws, cx, cy), speed, dt);
      for (const sp of this.sparks) if (!sp.got && Math.abs(sp.x - p.x) < 0.7 && Math.abs(sp.y - p.y) < 0.7) {
        sp.got = true; this.add(1, p); this.sfx('pick');
        this.burst(OX + sp.x * TS + 8, OY + sp.y * TS + 8, this.pal.fg, 12);
        this.sparks = this.sparks.filter((k) => !k.got);
        this.say(this.sparks.length ? 'P' + (p.i + 1) + ' +1' : 'P' + (p.i + 1) + ' +1 — EXIT OPEN!', 0.9);
      }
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
      this.stepMover(h, (cx, cy) => this.hunterDir(h, cx, cy), h.speed * Bot.queue(h, this.hunters, DIRS, 'x', 'y', 2.2), dt); // one never walks on top of another
      // a touch stuns the player where they stand (no life lost); stunned players can't be stunned again
      for (const p of targets) if (!(p.stun > 0) && !(p.inv > 0) && Math.abs(p.x - h.x) < 0.7 && Math.abs(p.y - h.y) < 0.7) {
        p.stun = STUN_STILL + STUN_SLOW; this.sfx('hit'); this.shake = 0.15;
        this.burst(OX + p.x * TS + 8, OY + p.y * TS + 8, p.color, 10, 60);
      }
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
  // Colours for things that are not players. Hunters use a pink-purple blend (clears FOE_GAP from
  // every player colour in every theme); sparks and gems are pickups in the foreground colour.
  hunterColor() { return mix(this.pal.pink, this.pal.purple, 0.5); }
  draw(g) {
    const P = this.pal;
    // walls: a dark fill in the maze's colour with a bright rim along the corridors
    const wk = P.wall || (this.level % 2 ? P.blue : P.cyan);
    const rim = mix(wk, P.bg, 0.3), fill = mix(wk, P.bg, 0.78), speck = mix(wk, P.bg, 0.6);
    const floor = mix(P.bg, P.bg2, 0.55);
    g.rect(OX, OY, this.tw * TS, this.th * TS, floor);
    const T = this.tiles, W = this.tw, H = this.th;
    // Blockers: a dropped block is drawn exactly like the maze's walls (no player colour), so nobody
    // can tell it from a real wall until it blinks in its last 2 seconds
    const blk = new Set(this.blocks.map((b) => b.y * W + b.x));
    const wall = (x, y) => T[y][x] || blk.has(y * W + x);
    const solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || wall(x, y);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = OX + x * TS, sy = OY + y * TS;
      if (!wall(x, y)) { if ((x + y) % 2 === 0 && x % 2 && y % 2) g.rect(sx + 7, sy + 7, 2, 2, P.bg2); continue; }
      const l = solid(x - 1, y) ? 0 : 2, r = solid(x + 1, y) ? 0 : 2, u = solid(x, y - 1) ? 0 : 2, d = solid(x, y + 1) ? 0 : 2;
      if (l || r || u || d) g.rect(sx, sy, TS, TS, rim);
      g.rect(sx + l, sy + u, TS - l - r, TS - u - d, fill);
      if ((x * 7 + y * 13) % 5 === 0) g.rect(sx + 5 + ((x * 3) % 5), sy + 6 + ((y * 5) % 4), 2, 2, speck);
    }
    // a block about to go blinks: faded to 40% on every other beat of its last 2 seconds
    for (const b of this.blocks) {
      if (!(b.t < 2 && Math.floor(b.t * 8) % 2)) continue;
      g.alpha(0.6); g.rect(OX + b.x * TS, OY + b.y * TS, TS, TS, floor); g.alpha(1);
    }
    this.drawExit(g);
    // gems: a small pale crystal that glints now and then (not yellow: P4 is yellow)
    const gemLo = mix(P.fg, P.dim, 0.45);
    for (const gm of this.gems) {
      if (gm.got) continue;
      const x = OX + gm.x * TS + 8, y = OY + gm.y * TS + 8 + Math.sin(this.t * 3 + gm.x) * 1;
      g.poly([x, y - 5, x + 5, y, x, y + 5, x - 5, y], gemLo);
      g.poly([x, y - 5, x + 5, y, x, y], P.fg);
      if ((this.t * 0.7 + gm.x * 0.13) % 2 < 0.15) { g.line(x - 7, y - 3, x - 3, y - 3, P.fg, 1); g.line(x - 5, y - 5, x - 5, y - 1, P.fg, 1); }
    }
    for (const h of this.hunters) this.drawHunter(g, h);
    this.drawSparks(g);
    for (const p of this.players) {
      if (this.hidden(p) || p.done) continue;
      const o = this.versus ? [[-2, -2], [2, 2], [2, -2], [-2, 2]][p.i] : [0, 0];
      this.drawRunner(g, p, OX + p.x * TS + 8 + o[0], OY + p.y * TS + 8 + o[1]);
    }
    const flash = this.variant === 'dark' && this.flashT % 5 > 5 - (this.diff.assist ? 1.2 : 0.7);
    if (this.dark && !flash) {
      // darkness on a reused layer with a soft-edged hole for each player's light (overlapping
      // lights stay lit, also when everyone stands on the same square)
      const r = this.diff.assist ? 80 : 56;
      if (!darkLayer) { darkLayer = document.createElement('canvas'); darkLayer.width = 1280; darkLayer.height = 720; }
      const d = darkLayer.getContext('2d');
      d.setTransform(2, 0, 0, 2, 0, 0);
      d.globalCompositeOperation = 'source-over'; d.globalAlpha = 1;
      d.clearRect(0, 0, 640, 360);
      d.fillStyle = P.bg; d.fillRect(0, 22, 640, 338);
      d.globalCompositeOperation = 'destination-out';
      for (const [rr, al] of [[r, 0.55], [r - 10, 1]]) {
        d.globalAlpha = al; d.beginPath();
        for (const p of this.players) if (!p.dead && !p.done) { const x = OX + p.x * TS + 8, y = OY + p.y * TS + 8; d.moveTo(x + rr, y); d.arc(x, y, rr, 0, Math.PI * 2); }
        d.fill();
      }
      g.ctx.drawImage(darkLayer, 0, 0, 640, 360);
      this.drawExit(g);
      // hunters stay marked in the dark: a small four-spiked star with an eye
      const hc = this.hunterColor();
      for (const h of this.hunters) {
        const x = OX + h.x * TS + 8, y = OY + h.y * TS + 8;
        g.poly([x, y - 6, x + 1.6, y - 1.6, x + 6, y, x + 1.6, y + 1.6, x, y + 6, x - 1.6, y + 1.6, x - 6, y, x - 1.6, y - 1.6], hc);
        g.rect(x - 1, y - 1, 2, 2, P.bg);
      }
      this.drawSparks(g);
    }
  }
  // A runner: a round body in the player's colour, eyes looking where it runs, a small bounce.
  drawRunner(g, p, x, y) {
    const P = this.pal, d = DIRS[p.dir || p.want] || [0, 0];
    const moving = !!p.dir, bob = moving ? Math.abs(Math.sin(this.t * 14 + p.i)) * 1.5 : 0;
    // a light rim keeps dim player colours (Rose Pine and Nord blue) clear of the dark walls
    g.glow(p.color, 10);
    g.circle(x, y - bob, 7, mix(p.color, P.fg, 0.55));
    g.noGlow();
    g.circle(x, y - bob, 6, p.color);
    g.circle(x - 2, y - 2.5 - bob, 2, mix(p.color, P.fg, 0.5)); // shine
    const ex = d[0] * 2, ey = d[1] * 2 - bob;
    g.rect(x - 3 + ex, y - 2 + ey, 2, 2.5, P.bg); g.rect(x + 1 + ex, y - 2 + ey, 2, 2.5, P.bg);
    if (p.stun > 0) {
      // stunned: little stars circle the runner's head, fading as it gets back up to speed
      g.alpha(Math.min(1, p.stun / STUN_SLOW));
      for (let k = 0; k < 3; k++) { const b = this.t * 6 + (k * Math.PI * 2) / 3; g.rect(x + Math.cos(b) * 8 - 1, y - 10 - bob + Math.sin(b) * 2.5 - 1, 2, 2, P.fg); }
      g.alpha(1);
    }
  }
  // A hunter: a spiky shape that spins its spikes, with one watching eye.
  drawHunter(g, h) {
    const P = this.pal, hc = this.hunterColor(), x = OX + h.x * TS + 8, y = OY + h.y * TS + 8;
    const a = this.t * 4 + h.x, c = g.ctx;
    g.glow(hc, 8);
    c.fillStyle = hc; c.beginPath();
    for (let k = 0; k < 12; k++) { const r = k % 2 ? 4.5 : 7.5, b = a + (k * Math.PI) / 6; if (k) c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); else c.moveTo(x + Math.cos(b) * r, y + Math.sin(b) * r); }
    c.closePath(); c.fill();
    g.noGlow();
    const d = DIRS[h.dir] || [0, 0];
    g.circle(x, y, 3.2, P.bg);
    g.circle(x + d[0] * 1.3, y + d[1] * 1.3, 1.6, P.fg);
  }
  drawExit(g) {
    const P = this.pal, x = OX + (this.tw - 1) * TS, y = OY + this.exitRow * TS;
    if (this.locked) { g.rect(x, y, TS, TS, P.bg2); g.frame(x + 1, y + 1, TS - 2, TS - 2, P.dim, 2); g.rect(x + 6, y + 3, 4, TS - 6, P.dim); return; }
    // the exit is an open gap in the outer wall, in the same colour as the corridors, so the way out
    // reads as the road carrying on; pale chevrons slide out through it
    const floor = mix(P.bg, P.bg2, 0.55);
    g.rect(x, y, TS + (OX + this.tw * TS < 640 ? 6 : 0), TS, floor);
    const o = (this.t * 12) % 8;
    // bright arrows in the corridor before the gap point the way out
    g.glow(P.fg, 6);
    for (let k = 0; k < 3; k++) {
      const cx = x - TS + 1 + ((o + k * 8) % 24); if (cx > x + TS - 6) continue;
      g.alpha(0.35 + 0.65 * ((cx - (x - TS)) / (2 * TS)));
      g.poly([cx, y + 2, cx + 6, y + 8, cx, y + 14, cx, y + 11, cx + 3, y + 8, cx, y + 5], P.fg);
    }
    g.alpha(1); g.noGlow();
  }
  drawSparks(g) {
    const P = this.pal;
    g.glow(P.fg, 10);
    for (const sp of this.sparks) {
      const x = OX + sp.x * TS + 8, y = OY + sp.y * TS + 8, a = this.t * 9 + sp.x, s = 5 + Math.sin(this.t * 12 + sp.y) * 1.5;
      for (let k = 0; k < 4; k++) { const b = a + (k * Math.PI) / 2; g.line(x, y, x + Math.cos(b) * s, y + Math.sin(b) * s, P.fg, 2); }
      for (let k = 0; k < 4; k++) { const b = a + Math.PI / 4 + (k * Math.PI) / 2; g.line(x, y, x + Math.cos(b) * 3, y + Math.sin(b) * 3, P.fg, 1); }
    }
    g.noGlow();
  }
}

export default {
  id: 'maze-dash',
  title: 'Maze Dash',
  genre: 'Maze race',
  blurb: 'A new maze every round. Get everybody out through the gap in the right-hand wall before time runs out, grabbing gems on the way.',
  controls: 'Stick/arrows: run (turns happen at junctions).  Grab the gems for points.  Escaped players wait at the exit.',
  versus: 'A friendly race over five mazes, no hunters: first out scores 3, second 2, third 1.',
  versusShort: 'A friendly race through five mazes.',
  versusName: 'Maze race',
  pickFirst: 'versus', // the mode picker lists the Maze race first and chooses it the first time
  variants: [
    { id: 'hunters', name: 'Hunters', short: 'Race past hunters that stun you.', line: 'The race with hunters on their rounds: a touch stuns you for a few seconds.' },
    { id: 'dark', name: 'Lights out', short: 'Race in the dark.', line: 'The race in the dark, no hunters: you only see near you, and the maze flashes into view every 5 seconds.' },
    { id: 'blockers', name: 'Blockers', short: 'Drop walls to block rivals.', line: 'Race without hunters, and press A to drop a wall behind you (3 per maze, gone after 8 s).' },
    { id: 'catch', name: 'Catch', short: 'Catch the sparks to open the exit.', line: 'No hunters. Catch the runaway sparks (+1 each); the exit opens once all are caught.' },
  ],
  // A little scene for each box of the mode picker, drawn with the game's own runners, hunter, sparks and
  // exit: a short corridor (5 tiles by 3) in game space, scaled into the box.
  pickIcon(g, mode, x, y, w, h, P, t = performance.now() / 1000) {
    const v = mode.startsWith('versus:') ? mode.slice(7) : mode;
    const md = Object.assign(Object.create(MazeDash.prototype), { pal: P, t, tw: 5, exitRow: 1, sparks: v === 'catch' ? [{ x: 2.1, y: 1 }, { x: 3.1, y: 1 }] : [] }); // sparks lock the exit
    const s = Math.min(w / (5 * TS), h / (3 * TS));
    const run = (key, i, tx, dir = 'r', more = {}) => md.drawRunner(g, { i, color: P[key], dir, ...more }, OX + tx * TS + 8, OY + TS + 8);
    const wk = P.cyan, rim = mix(wk, P.bg, 0.3), fill = mix(wk, P.bg, 0.78), floor = mix(P.bg, P.bg2, 0.55);
    const block = (tx) => { g.rect(OX + tx * TS, OY + TS, TS, TS, rim); g.rect(OX + tx * TS + 2, OY + TS + 2, TS - 4, TS - 4, fill); };
    g.save();
    g.clip(x, y, w, h);
    g.translate(x + (w - 5 * TS * s) / 2, y + (h - 3 * TS * s) / 2);
    g.scale(s);
    g.translate(-OX, -OY);
    // the corridor: walls above and below with a bright rim along it, the floor between
    const corridor = () => {
      g.rect(OX, OY, 5 * TS, 3 * TS, fill);
      g.rect(OX, OY + TS - 2, 5 * TS, TS + 4, rim);
      g.rect(OX, OY + TS, 5 * TS, TS, floor);
    };
    if (v === 'dark') {
      g.rect(OX, OY, 5 * TS, 3 * TS, mix(P.bg, '#000000', 0.5));
      const c = g.ctx, cx = OX + 2 * TS + 8, cy = OY + TS + 8;
      c.save(); c.beginPath(); c.arc(cx, cy, 20, 0, Math.PI * 2); c.clip(); corridor(); c.restore();
      run('blue', 0, 2);
    } else {
      corridor();
      if (v === 'versus' || v === 'catch') md.drawExit(g);
      if (v === 'versus') { run('red', 1, 1.1); run('blue', 0, 2.4); }
      if (v === 'coop') {
        const gx = OX + 3.7 * TS + 8, gy = OY + TS + 8, lo = mix(P.fg, P.dim, 0.45);
        g.poly([gx, gy - 5, gx + 5, gy, gx, gy + 5, gx - 5, gy], lo); g.poly([gx, gy - 5, gx + 5, gy, gx, gy], P.fg);
        run('green', 2, 2.3); run('red', 1, 1.4); run('blue', 0, 0.5);
      }
      if (v === 'hunters') { md.drawHunter(g, { x: 3.2, y: 1, dir: 'l' }); run('blue', 0, 1.3, 'r', { stun: STUN_SLOW }); }
      if (v === 'blockers') { run('red', 1, 0.7); block(2); run('blue', 0, 3.3); }
      if (v === 'catch') { md.drawSparks(g); run('blue', 0, 0.7); }
    }
    g.restore();
    g.noGlow(); g.alpha(1);
  },
  icon: ['XXXXXXXX', 'X...X..X', 'X.X.X.XX', 'X.X...g.', 'X.XXXX.X', 'X.o..r.X', 'X...X..X', 'XXXXXXXX'],
  // Bot: run the shortest way to its goal (the exit; a gem nearby in co-op; the nearest spark in
  // Catch), keeping away from hunters: squares near a hunter count as walls while it plans.
  // In Blockers it drops a wall when a rival is right behind it.
  bot(g, p, m) {
    if (p.done) return {};
    const cx = Math.round(p.x), cy = Math.round(p.y);
    let goal = { x: g.tw - 1, y: g.exitRow };
    if (g.sparks.length) {
      // the nearest spark that no other computer player is after, if there is one
      const left = g.sparks.filter((k) => !k.got), own = left.filter((k) => !Bot.mates(g, p).some((q) => q.bot && q.i < p.i && q.gem === k));
      const near = Bot.near(p, own.length ? own : left);
      const sp = own.includes(p.gem) && Bot.dist(p, p.gem) < Bot.dist(p, near) + 3 ? p.gem : near;
      p.gem = sp;
      if (sp) goal = { x: Math.round(sp.x), y: Math.round(sp.y) };
    } else if (!g.versus) {
      // a gem nearby that no team-mate has set out for; it keeps going for the one it picked
      const far = (k) => Math.abs(k.x - p.x) + Math.abs(k.y - p.y), ok = (k) => k && !k.got && g.gems.includes(k) && g.timeLeft > 25;
      const gem = ok(p.gem) && far(p.gem) < 16 ? p.gem : g.gems.filter((k) => ok(k) && far(k) < 10 && !Bot.mates(g, p).some((q) => q.gem === k)).sort((a, b) => far(a) - far(b))[0];
      p.gem = gem || null; // (team-mates read it)
      if (gem) goal = gem;
    }
    // how many steps each square is from the nearest hunter (along the corridors)
    const W = g.tw, hD = new Array(W * g.th).fill(1e9), q = [];
    for (const h of g.hunters) { const k = Math.round(h.y) * W + Math.round(h.x); hD[k] = 0; q.push(k); }
    for (let i = 0; i < q.length; i++) {
      const k = q[i], x = k % W, y = (k - x) / W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = (y + dy) * W + x + dx; if (g.open(x + dx, y + dy) && hD[nk] > hD[k] + 1) { hD[nk] = hD[k] + 1; q.push(nk); } }
    }
    // a square is safe if we get there well before any hunter can (hunters are slower than us)
    const care = g.versus ? 1 : 1 + Math.round(2 * m.skill); // in a race a catch only costs time
    const me = Bot.bfs(W, g.th, (x, y) => g.open(x, y), cx, cy);
    const rate = (g.hunters[0] ? g.hunters[0].speed : 4) / 6.5;
    const danger = (x, y) => hD[y * W + x] <= care + Math.min(2, me[y * W + x] * rate * 0.5);
    // Not everyone takes the same way: each has its own taste for some corridors over others (fixed for a maze),
    // and squares close to a team-mate it gives way to count as longer.
    const lead = Bot.mates(g, p).filter((q) => !q.bot || q.i < p.i);
    const extra = (x, y) => {
      const h = Math.sin(x * 12.99 + y * 78.23 + p.i * 37.7 + g.level * 5.1) * 43758.55;
      let c = 0.5 * (h - Math.floor(h));
      for (const q of lead) { const d = Math.abs(q.x - x) + Math.abs(q.y - y); if (d < 3) c += (3 - d) * 0.9; }
      return c;
    };
    let D = Bot.ways(g.tw, g.th, (x, y) => g.open(x, y) && !danger(x, y), goal.x, goal.y, extra);
    if (D[cy * g.tw + cx] >= 1e9) D = Bot.ways(g.tw, g.th, (x, y) => g.open(x, y), goal.x, goal.y, extra);
    const dirs = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
    const at = Bot.from(p, dirs, (x, y) => D[y * W + x] ?? 1e9);
    let best = null, bd = D[at.y * W + at.x];
    for (const [k, [dx, dy]] of Object.entries(dirs)) {
      const v = D[(at.y + dy) * g.tw + at.x + dx];
      if (g.open(at.x + dx, at.y + dy) && v < bd && !danger(at.x + dx, at.y + dy)) { bd = v; best = k; }
    }
    // shut in behind a dropped wall with company: pace up and down instead of standing on top of each other
    if (D[at.y * W + at.x] >= 1e9 && !hD.some((v) => v < 1e9)) {
      const by = Bot.mates(g, p).some((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 2);
      if (!(m.paceT > g.t)) {
        const opts = Object.keys(dirs).filter((k) => g.open(at.x + dirs[k][0], at.y + dirs[k][1]));
        if (by && opts.length) { m.pace = opts[Math.floor(m.rnd() * opts.length)]; m.paceT = g.t + 0.4 + 0.5 * m.rnd() + 0.25 * p.i; } else m.pace = null;
      }
      if (m.pace) best = m.pace;
    }
    // nowhere good: step to the neighbour furthest from any hunter
    if (!best && hD[cy * W + cx] <= care + 4) {
      best = Object.keys(dirs).filter((k) => g.open(cx + dirs[k][0], cy + dirs[k][1])).sort((a, b) => hD[(cy + dirs[b][1]) * W + cx + dirs[b][0]] - hD[(cy + dirs[a][1]) * W + cx + dirs[a][0]])[0];
    }
    const out = best && at.back ? at.back : best ? Bot.corner(at.x, at.y, best, dirs, (x, y) => D[y * W + x] ?? 1e9, (x, y) => g.open(x, y)) : {};
    if (g.variant === 'blockers' && p.blocksLeft > 0 && g.players.some((q) => q !== p && !q.done && !q.dead && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 3.2 && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 1.6)) { out.a = true; out.tap = true; out.holdDir = true; }
    return out;
  },
  Game: MazeDash,
};
