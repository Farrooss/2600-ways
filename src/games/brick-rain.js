// Brick Rain — falling four-square bricks. Co-op: everybody drops their own bricks into one wide
// well at the same time. Versus: each player has their own well, side by side. Original game in the
// falling-blocks genre (the seven four-square shapes are the genre's own). GPL-3.0-or-later.
import { Game, TOP, W, H } from '../game.js';
import { mix } from '../gfx.js';

// The seven shapes, in a box that turns around its middle.
const SHAPES = {
  I: ['....', 'XXXX', '....', '....'],
  O: ['XX', 'XX'],
  T: ['.X.', 'XXX', '...'],
  S: ['.XX', 'XX.', '...'],
  Z: ['XX.', '.XX', '...'],
  J: ['X..', 'XXX', '...'],
  L: ['..X', 'XXX', '...'],
};
const KINDS = Object.keys(SHAPES);
const COLOR = { I: 'cyan', O: 'yellow', T: 'purple', S: 'green', Z: 'red', J: 'blue', L: 'orange' };
// Each shape's four turns as lists of [col, row] inside its box.
const TURNS = {};
for (const k of KINDS) {
  let m = SHAPES[k].map((r) => r.split(''));
  TURNS[k] = [];
  for (let t = 0; t < 4; t++) {
    const cells = [];
    m.forEach((row, y) => row.forEach((c, x) => { if (c === 'X') cells.push([x, y]); }));
    TURNS[k].push(cells);
    const n = m.length;
    m = m.map((row, y) => row.map((_, x) => m[n - 1 - x][y])); // a quarter turn clockwise
  }
}
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];
const HIDDEN = 2, ROWS = 20 + HIDDEN; // two rows above the top of the well, where bricks appear
const LINE_PTS = [0, 100, 300, 500, 800];
const DAS = 0.16, ARR = 0.05, LOCK = 0.5;
// Versus: clearing 2 / 3 / 4 rows at once sends 1 / 2 / 4 junk rows to an opponent.
const JUNK = 'G', SEND = [0, 0, 1, 2, 4];

// One well: a grid of cells (null or a shape letter) and the players dropping bricks into it.
class Well {
  constructor(cols, owners) { this.cols = cols; this.cells = Array.from({ length: ROWS }, () => Array(cols).fill(null)); this.owners = owners; this.lines = 0; this.flash = []; this.ver = 0; this.rise = 0; }
}

class BrickRain extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'LEVEL';
    this.livesLabel = 'RESCUES';
    this.versusEnd = 'score';
    this.pieceId = 0;
    if (this.versus) {
      this.wells = this.players.map((p) => new Well(10, [p]));
      this.showLives = false;
      for (const p of this.players) p.lives = 0;
    } else {
      this.wells = [new Well(10 + 6 * (this.n - 1), this.players)];
      // a top-out wipes the well and uses a rescue; Story 2, Easy 1, harder none
      // (a shared well of two or more players gets one more rescue)
      this.lives = Math.max(0, Math.round(this.diff.lives / 3) - 1) + (this.n > 1 ? 1 : 0);
      this.showLives = this.lives > 0;
    }
    for (const w of this.wells) w.owners.forEach((p, k) => {
      p.well = w; p.lane = k; p.bag = []; p.next = this.draw7(p); p.piece = null; p.spawnT = 0.2 + k * 0.15;
      p.lines = 0; p.level = 1; p.fallT = 0; p.dasT = 0; p.lockT = 0; p.resets = 0;
      p.incoming = []; p.hitT = 0; // versus: junk rows on their way ({ n, gap }), and a flash when more arrive
    });
    this.layout();
    this.say('LEVEL 1', 1.4);
  }

  // ---- shapes and the grid ----
  draw7(p) { if (!p.bag.length) { p.bag = [...KINDS]; for (let i = 6; i > 0; i--) { const j = this.r.int(0, i); [p.bag[i], p.bag[j]] = [p.bag[j], p.bag[i]]; } } return p.bag.pop(); }
  cellsOf(pc, x = pc.x, y = pc.y, rot = pc.rot) { return TURNS[pc.k][rot].map(([cx, cy]) => [x + cx, y + cy]); }
  // free of the walls, the floor and the settled bricks
  fitsStack(w, cells) { return cells.every(([x, y]) => x >= 0 && x < w.cols && y < ROWS && (y < 0 || !w.cells[y][x])); }
  // ... and of the other players' falling bricks
  blockedByOthers(p, cells) {
    for (const q of p.well.owners) {
      if (q === p || !q.piece) continue;
      const oc = this.cellsOf(q.piece);
      if (cells.some(([x, y]) => oc.some(([a, b]) => a === x && b === y))) return true;
    }
    return false;
  }
  fits(p, cells) { return this.fitsStack(p.well, cells) && !this.blockedByOthers(p, cells); }
  laneX(p, k) {
    const w = p.well, n = w.owners.length;
    const size = SHAPES[k].length;
    return Math.round((w.cols * (p.lane + 0.5)) / n) - Math.ceil(size / 2);
  }
  gravity(p) {
    const L = this.versus ? p.level : this.level;
    // a shared co-op well falls a little slower, as more players crowd it
    const team = this.versus ? 1 : 1 + 0.15 * (this.n - 1);
    return Math.max(1 / 60, Math.pow(Math.max(0.05, 0.8 - (L - 1) * 0.007), L - 1) / this.diff.speed * team);
  }

  spawn(p) {
    const k = p.next;
    const pc = { k, rot: 0, x: this.laneX(p, k), y: 0, id: ++this.pieceId };
    const cells = this.cellsOf(pc);
    if (!this.fitsStack(p.well, cells)) { this.topOut(p); return; }
    if (this.blockedByOthers(p, cells)) { p.spawnT = 0.1; return; } // a team-mate's brick is in the way: wait
    p.next = this.draw7(p);
    if (this.fits(p, this.cellsOf(pc, pc.x, pc.y + 1))) pc.y++;
    p.piece = pc; p.fallT = 0; p.lockT = 0; p.resets = 0;
  }

  topOut(p) {
    const w = p.well;
    this.sfx('die'); this.shake = 0.4;
    const X = this.wellX(w), Y = this.wellY;
    this.burst(X + (w.cols * this.cs) / 2, Y + 4 * this.cs, p.color, 30, 180);
    if (this.versus) {
      p.out = true; p.outAt = this.t; p.piece = null; p.incoming = [];
      return;
    }
    if (this.lives > 0) {
      this.lives--;
      w.cells = Array.from({ length: ROWS }, () => Array(w.cols).fill(null));
      for (const q of w.owners) { q.piece = null; q.spawnT = 1 + q.lane * 0.15; }
      this.say('RESCUE! THE WELL IS CLEARED', 2);
      return;
    }
    for (const q of this.players) { q.out = true; q.piece = null; }
    this.end(false);
  }

  lock(p) {
    const w = p.well, pc = p.piece;
    const cells = this.cellsOf(pc);
    for (const [x, y] of cells) if (y >= 0) w.cells[y][x] = pc.k;
    w.ver++; // computer players re-plan when the stack changes
    p.piece = null; p.spawnT = 0.05;
    this.sfx('tick');
    if (cells.every(([, y]) => y < HIDDEN)) { this.topOut(p); return; } // settled above the top
    // full rows
    const full = [];
    for (let y = 0; y < ROWS; y++) if (w.cells[y].every((c) => c)) full.push(y);
    if (full.length) this.clearRows(p, full);
    if (this.versus && !p.out) this.attack(p, full.length);
  }

  clearRows(p, full) {
    const w = p.well;
    for (const y of full) {
      w.cells.splice(y, 1); w.cells.unshift(Array(w.cols).fill(null));
      w.flash.push({ y, t: 0.3 });
      for (let i = 0; i < 6; i++) this.burst(this.wellX(w) + this.r() * w.cols * this.cs, this.wellY + (y - HIDDEN + 0.5) * this.cs, this.pal.fg, 2, 90);
    }
    const n = Math.min(4, full.length);
    const lvl = this.versus ? p.level : this.level;
    this.add(LINE_PTS[n] * lvl, p);
    this.sfx(n >= 4 ? 'win' : 'pick', 1 + n * 0.1);
    if (n >= 4) this.say(this.versus ? 'P' + (p.i + 1) + ': FOUR LINES!' : 'FOUR LINES!', 1.4);
    w.lines += full.length; p.lines += full.length;
    this.liftPieces(w);
    if (this.versus) {
      const L = 1 + Math.floor(p.lines / 10);
      if (L > p.level) { p.level = L; this.sfx('win'); }
      this.level = Math.max(...this.players.map((q) => q.level));
    } else {
      const L = 1 + Math.floor(w.lines / 10);
      if (L > this.level) { this.level = L; this.say('LEVEL ' + L, 1.4); this.sfx('win'); }
    }
  }

  // the stack moved: lift any falling brick that now overlaps it
  liftPieces(w) {
    for (const q of w.owners) {
      if (!q.piece) continue;
      let up = 0;
      while (!this.fitsStack(w, this.cellsOf(q.piece)) && up < ROWS) { q.piece.y--; up++; }
    }
  }

  // ---- versus: sending junk rows ----
  // Rows just cleared first cancel that many of your own incoming junk rows; then a 2, 3 or 4 row
  // clear sends 1, 2 or 4 rows to the leading opponent; then whatever is still coming arrives.
  attack(p, cleared) {
    let c = cleared;
    while (c > 0 && p.incoming.length) {
      const b = p.incoming[0], k = Math.min(c, b.n);
      b.n -= k; c -= k;
      if (!b.n) p.incoming.shift();
    }
    const send = SEND[Math.min(4, cleared)];
    const t = send && this.junkTarget(p);
    if (t) {
      t.incoming.push({ n: send, gap: this.r.int(0, t.well.cols - 1) });
      t.hitT = 0.6;
      const X = this.wellX(t.well);
      this.burst(X - 5, this.wellY + 20 * this.cs - 8, p.color, 10, 80);
      this.sfx('back', 0.8);
    }
    if (p.incoming.length) this.raise(p);
  }
  // the living opponent with the highest score (ties: the next player after you)
  junkTarget(p) {
    let best = null, bk = 0;
    for (const q of this.players) {
      if (q === p || q.out) continue;
      const k = q.score * 10 - ((q.i - p.i + this.n) % this.n);
      if (!best || k > bk) { best = q; bk = k; }
    }
    return best;
  }
  // incoming junk rows rise from the bottom of the well, one gap each (the same gap for rows sent together)
  raise(p) {
    const w = p.well;
    let n = 0;
    for (const b of p.incoming) for (let i = 0; i < b.n; i++) {
      w.cells.shift();
      const row = Array(w.cols).fill(JUNK); row[b.gap] = null;
      w.cells.push(row); n++;
    }
    p.incoming = [];
    w.ver++; w.rise = 0.35;
    for (const f of w.flash) f.y -= n;
    this.liftPieces(w);
    this.sfx('hit', 0.7); this.shake = Math.max(this.shake, 0.12);
    // pushed over the top: out
    if (w.cells.slice(0, HIDDEN).some((r) => r.some((c) => c))) this.topOut(p);
  }

  // try to move or turn; true when it worked
  shift(p, dx, dy, drot = 0) {
    const pc = p.piece;
    const rot = (pc.rot + drot + 4) % 4;
    const kicks = drot ? (pc.k === 'O' ? [[0, 0]] : KICKS) : [[0, 0]];
    for (const [kx, ky] of kicks) {
      const nx = pc.x + dx + kx, ny = pc.y + dy + ky;
      if (this.fits(p, this.cellsOf(pc, nx, ny, rot))) {
        pc.x = nx; pc.y = ny; pc.rot = rot;
        // moving a brick that is resting gives it a little more time, up to 15 times
        if (p.lockT > 0 && p.resets < 15) { p.lockT = 0; p.resets++; }
        return true;
      }
    }
    return false;
  }
  restsOnStack(p) { return !this.fitsStack(p.well, this.cellsOf(p.piece, p.piece.x, p.piece.y + 1)); }
  ghostY(p) {
    const pc = p.piece;
    let y = pc.y;
    while (this.fitsStack(p.well, this.cellsOf(pc, pc.x, y + 1))) y++;
    return y;
  }

  update(dt) {
    for (const w of this.wells) { for (const f of w.flash) f.t -= dt; w.flash = w.flash.filter((f) => f.t > 0); if (w.rise > 0) w.rise -= dt; }
    for (const p of this.players) if (p.hitT > 0) p.hitT -= dt;
    if (this.over) return;
    for (const p of this.players) {
      if (p.out) continue;
      if (!p.piece) { p.spawnT -= dt; if (p.spawnT <= 0) this.spawn(p); if (!p.piece) continue; }
      const inp = p.input;
      // turning
      if (inp.ap) { if (this.shift(p, 0, 0, 1)) this.sfx('blip', 1.3); }
      if (inp.bp) { if (this.shift(p, 0, 0, -1)) this.sfx('blip', 1.2); }
      // sideways: a step per press, then repeats while held
      const dir = inp.x < -0.5 ? -1 : inp.x > 0.5 ? 1 : 0;
      if (inp.leftP || inp.rightP) { this.shift(p, inp.leftP ? -1 : 1, 0); p.dasT = DAS; }
      else if (dir) { p.dasT -= dt; while (p.dasT <= 0) { this.shift(p, dir, 0); p.dasT += ARR; } }
      // up: drop it straight down
      if (inp.upP) {
        const gy = this.ghostY(p);
        let d = 0;
        while (p.piece.y < gy && this.shift(p, 0, 1)) d++;
        this.add(2 * d, p);
        if (p.piece.y === gy) { this.sfx('hit'); this.lock(p); continue; }
        // stopped on a team-mate's brick: it stays there, still falling
      }
      // falling; down falls faster
      const soft = inp.y > 0.5;
      const g = soft ? Math.min(this.gravity(p), 0.035) : this.gravity(p);
      if (this.restsOnStack(p)) {
        p.lockT += dt;
        if (p.lockT >= LOCK || (soft && p.lockT >= LOCK * 0.4)) { this.lock(p); continue; }
      } else {
        p.lockT = 0;
        p.fallT += dt;
        while (p.fallT >= g) {
          p.fallT -= g;
          if (!this.shift(p, 0, 1)) { p.fallT = 0; break; }
          if (soft) this.add(1, p);
          if (this.restsOnStack(p)) break;
        }
      }
    }
  }

  // ---- drawing ----
  layout() {
    const play = H - TOP;
    if (this.versus) {
      const colW = W / this.n;
      this.cs = Math.max(8, Math.min(15, Math.floor((colW - 48) / 10), Math.floor((play - 24) / 20)));
    } else {
      this.cs = Math.min(15, Math.floor((W - 130) / this.wells[0].cols));
    }
    this.wellY = TOP + Math.floor((play - 20 * this.cs) / 2) + (this.versus ? 6 : 0);
  }
  wellX(w) {
    const ww = w.cols * this.cs;
    if (!this.versus) return Math.floor((W - ww) / 2);
    const i = this.wells.indexOf(w), colW = W / this.n;
    return Math.floor(i * colW + (colW - ww - 36) / 2);
  }
  // block shades, worked out once per palette: face, light edge, dark edge
  shades() {
    const P = this.pal;
    if (this._sp === P) return this._sh;
    const light = P.mode === 'light', hiC = light ? P.bg : P.fg, loC = light ? P.fg : P.bg;
    const sh = {};
    const make = (c) => ({ c, hi: mix(c, hiC, 0.45), lo: mix(c, loC, 0.45) });
    for (const k of KINDS) sh[k] = make(P[COLOR[k]]);
    sh[JUNK] = make(mix(P.dim, P.bg2, 0.25)); // junk rows: a neutral grey, never a player colour
    sh.out = make(mix(P.dim, P.bg2, 0.45)); // the bricks of a player who topped out
    this._sp = P; this._sh = sh;
    return sh;
  }
  block(g, x, y, s, sh, junk = false) {
    g.rect(x, y, s, s, sh.lo);
    g.rect(x, y, s - 1, s - 1, sh.hi);
    g.rect(x + 1, y + 1, s - 2, s - 2, sh.c);
    if (junk) { // rivets: junk looks like stone, not like a brick
      const r = Math.max(1, Math.floor(s / 6));
      g.rect(x + 2, y + 2, r, r, sh.lo); g.rect(x + s - 2 - r, y + s - 2 - r, r, r, sh.lo);
    } else if (s >= 8) {
      g.rect(x + 2, y + 2, Math.max(2, Math.floor(s / 4)), 2, sh.hi); // a glint
    }
  }
  drawShape(g, k, rot, x, y, s) {
    const sh = this.shades()[k];
    for (const [cx, cy] of TURNS[k][rot]) this.block(g, x + cx * s, y + cy * s, s, sh);
  }
  // rain falling behind the wells
  drawRain(g) {
    const P = this.pal, h = H - TOP;
    g.alpha(0.5);
    for (let i = 0; i < 36; i++) {
      const sp = 40 + (i % 4) * 18, len = 5 + (i % 3) * 3;
      const y = TOP + ((i * 53 + this.t * sp) % (h + len)) - len;
      g.rect((i * 97 + 13) % W, Math.max(TOP, y), 1, len, P.line);
    }
    g.alpha(1);
  }
  draw(g) {
    const P = this.pal, s = this.cs, sh = this.shades();
    this.drawRain(g);
    for (const w of this.wells) {
      const X = this.wellX(w), Y = this.wellY, ww = w.cols * s, wh = 20 * s;
      const solo = this.versus ? w.owners[0] : null;
      const frameCol = solo ? (solo.out ? P.dim : solo.color) : P.line;
      // the well: a dark shaft with a base slab
      g.rect(X - 6, Y + wh + 2, ww + 12, 4, P.line);
      g.rect(X - 3, Y + wh + 6, ww + 6, 2, mix(P.line, P.bg, 0.5));
      g.rect(X, Y, ww, wh, P.bg2);
      g.alpha(0.35); g.rect(X, Y, ww, 4, P.bg); g.rect(X, Y, 3, wh, P.bg); g.rect(X + ww - 3, Y, 3, wh, P.bg); g.alpha(1);
      // faint column lines help to aim, and a tick every five rows
      g.alpha(0.25);
      for (let c = 1; c < w.cols; c++) g.rect(X + c * s, Y, 1, wh, P.line);
      for (let r = 5; r < 20; r += 5) { g.rect(X, Y + r * s, 3, 1, P.dim); g.rect(X + ww - 3, Y + r * s, 3, 1, P.dim); }
      g.alpha(1);
      // in co-op a marker shows where each player's bricks appear
      if (!this.versus && this.n > 1) for (const q of w.owners) {
        if (q.out) continue;
        const lx = X + (this.laneX(q, 'T') + 1.5) * s, bob = Math.sin(this.t * 4 + q.i) * 1.5;
        g.alpha(0.8); g.poly([lx - 5, Y - 8 + bob, lx + 5, Y - 8 + bob, lx, Y - 2 + bob], q.color); g.alpha(1);
      }
      const dead = solo && solo.out;
      for (let y = HIDDEN; y < ROWS; y++) for (let x = 0; x < w.cols; x++) {
        const k = w.cells[y][x];
        if (k) this.block(g, X + x * s, Y + (y - HIDDEN) * s, s, dead ? sh.out : sh[k], k === JUNK);
      }
      // rows melting: a bright bar that thins out
      const glare = P.mode === 'light' ? P.bg : P.fg; // a bright bar: white on light themes too
      for (const f of w.flash) {
        const a = f.t / 0.3, hh = Math.max(1, s * a);
        g.alpha(0.85 * a); g.rect(X, Y + (f.y - HIDDEN + 0.5) * s - hh / 2, ww, hh, glare);
        g.alpha(a); g.rect(X - 4, Y + (f.y - HIDDEN + 0.5) * s - hh / 2 - 1, ww + 8, 1, P.mode === 'light' ? P.dim : glare); g.rect(X - 4, Y + (f.y - HIDDEN + 0.5) * s + hh / 2, ww + 8, 1, P.mode === 'light' ? P.dim : glare); g.alpha(1);
      }
      // junk just rose: the stack shudders with a light wash over the new rows
      if (w.rise > 0) { g.alpha(w.rise); g.rect(X, Y + wh - 4 * s, ww, 4 * s, P.dim); g.alpha(1); }
      // falling bricks: where each will land, then the brick itself (ringed in its player's colour
      // when computer players are in the game)
      for (const q of w.owners) {
        if (!q.piece) continue;
        const pc = q.piece, gy = this.ghostY(q);
        for (const [cx, cy] of this.cellsOf(pc, pc.x, gy)) if (cy >= HIDDEN) {
          g.alpha(0.12); g.rect(X + cx * s + 1, Y + (cy - HIDDEN) * s + 1, s - 2, s - 2, q.color);
          g.alpha(0.5); g.frame(X + cx * s + 1, Y + (cy - HIDDEN) * s + 1, s - 2, s - 2, q.color, 1.5);
        }
        g.alpha(1);
        const cells = this.cellsOf(pc);
        for (const [cx, cy] of cells) {
          if (cy < HIDDEN) continue;
          this.block(g, X + cx * s, Y + (cy - HIDDEN) * s, s, sh[pc.k]);
        }
        this.drawOwner(g, q, cells, X, Y, s);
      }
      if (solo && !solo.out) g.glow(frameCol, 6);
      g.frame(X - 2, Y - 2, ww + 4, wh + 4, frameCol, 2);
      g.noGlow();
      // next bricks
      if (this.versus) {
        const q = w.owners[0], nx = X + ww + 8, ns = Math.max(6, Math.floor(s * 0.6));
        g.text('NEXT', nx, Y, { size: 8, color: P.dim, bold: true });
        g.alpha(0.6); g.frame(nx - 3, Y + 9, 4 * ns + 6, 2 * ns + 8, P.line, 1); g.alpha(1);
        if (!q.out) this.drawShape(g, q.next, 0, nx, Y + 12, ns);
        g.text('P' + (q.i + 1), X + ww / 2, Y - 16, { size: 10, color: q.color, align: 'center', bold: true });
        g.text('LV ' + q.level, nx, Y + 50, { size: 8, color: P.cyan, bold: true });
        g.text(q.lines + ' L', nx, Y + 62, { size: 8, color: P.dim, bold: true });
        this.drawIncoming(g, q, X, Y + wh);
        if (q.out) {
          g.alpha(0.75); g.rect(X, Y + wh / 2 - 14, ww, 28, P.bg); g.alpha(1);
          g.text('TOPPED OUT', X + ww / 2, Y + wh / 2 - 6, { size: 11, color: q.color, align: 'center', bold: true });
        }
      } else {
        const nx = X + ww + 14;
        g.text('NEXT', nx, Y, { size: 9, color: P.dim, bold: true });
        w.owners.forEach((q, k) => {
          const y = Y + 16 + k * 52, bx = nx + (this.n > 1 ? 16 : 0);
          g.alpha(0.6); g.frame(bx - 4, y - 4, 44, 26, P.line, 1); g.alpha(1);
          if (this.n > 1) g.text('P' + (q.i + 1), nx, y, { size: 8, color: q.color, bold: true });
          if (!q.out) this.drawShape(g, q.next, 0, bx, y, 9);
        });
        const lx = X - 14;
        g.text('LINES', lx, Y, { size: 9, color: P.dim, bold: true, align: 'right' });
        g.text(String(w.lines), lx, Y + 12, { size: 14, color: P.fg, bold: true, align: 'right' });
        g.text('NEXT LEVEL', lx, Y + 40, { size: 8, color: P.dim, bold: true, align: 'right' });
        g.text(String(this.level * 10 - w.lines), lx, Y + 52, { size: 12, color: P.cyan, bold: true, align: 'right' });
      }
    }
  }
  // who a falling brick belongs to: when any computer player is in the game, a line in the player's
  // colour round the outside of the shape, kept apart from the bricks by a dark gap (a brick can be
  // the same colour as its player); and in co-op the player's number above it
  drawOwner(g, q, cells, X, Y, s) {
    const P = this.pal, col = q.color, gap = P.mode === 'light' ? P.fg : P.bg;
    const has = (x, y) => cells.some(([a, b]) => a === x && b === y);
    let top = ROWS, sx = 0, n = 0;
    for (const [cx, cy] of cells) if (cy >= HIDDEN) { if (cy < top) top = cy; }
    if (top === ROWS) return;
    // pass 0: the dark gap on the cell's edge; pass 1: the coloured line just outside it
    // (people only: no line round the brick)
    const ring = this.players.some((p) => p.bot);
    for (let pass = 0; ring && pass < 2; pass++) {
      if (pass) g.glow(col, 5);
      const c = pass ? col : gap, t = pass ? 2 : 1, o = pass ? -2 : 0;
      for (const [cx, cy] of cells) {
        if (cy < HIDDEN) continue;
        const x = X + cx * s, y = Y + (cy - HIDDEN) * s;
        // an edge runs on past a corner that points outwards, so the corners close
        const ext = (dx, dy, ox, oy) => (has(cx + dx, cy + dy) || has(cx + dx + ox, cy + dy + oy) ? 0 : -o);
        if (!has(cx, cy - 1)) { const a = ext(-1, 0, 0, -1), b = ext(1, 0, 0, -1); g.rect(x - a, y + o, s + a + b, t, c); }
        if (!has(cx, cy + 1)) { const a = ext(-1, 0, 0, 1), b = ext(1, 0, 0, 1); g.rect(x - a, y + s - (pass ? 0 : 1), s + a + b, t, c); }
        if (!has(cx - 1, cy)) { const a = ext(0, -1, -1, 0), b = ext(0, 1, -1, 0); g.rect(x + o, y - a, t, s + a + b, c); }
        if (!has(cx + 1, cy)) { const a = ext(0, -1, 1, 0), b = ext(0, 1, 1, 0); g.rect(x + s - (pass ? 0 : 1), y - a, t, s + a + b, c); }
      }
      if (pass) g.noGlow();
    }
    if (this.versus || this.n < 2 || top < HIDDEN + 1) return;
    for (const [cx, cy] of cells) if (cy === top) { sx += cx; n++; }
    const lx = X + (sx / n + 0.5) * s, ly = Y + (top - HIDDEN) * s - 4;
    g.alpha(0.7); g.rect(lx - 8, ly - 9, 16, 9, gap); g.alpha(1);
    g.text('P' + (q.i + 1), lx, ly - 1, { size: 8, color: col, align: 'center', base: 'bottom', bold: true });
  }
  // versus: a thin meter left of the well, one notch per junk row on its way
  drawIncoming(g, q, X, bottom) {
    const P = this.pal, s = this.cs;
    let n = 0;
    for (const b of q.incoming) n += b.n;
    const mx = X - 8;
    g.alpha(0.5); g.rect(mx, bottom - 20 * s, 3, 20 * s, P.bg2); g.alpha(1);
    if (!n) return;
    const h = Math.min(20, n) * s, flash = q.hitT > 0 && Math.floor(q.hitT * 12) % 2 === 0;
    g.rect(mx, bottom - h, 3, h, flash ? P.fg : P.dim);
    for (let i = 1; i < n && i < 20; i++) g.rect(mx, bottom - i * s, 3, 1, P.bg);
  }
}

// ---- computer player: tries every turn and column for its brick, keeps the flattest stack ----
function evalGrid(cells, cols) {
  // full rows melt first, then: lower, flatter and fewer covered gaps is better
  const rows = cells.filter((r) => !r.every((c) => c));
  const lines = cells.length - rows.length;
  let agg = 0, holes = 0, holeRows = 0, bump = 0, prevH = -1;
  const rowHole = new Set();
  for (let x = 0; x < cols; x++) {
    let h = 0, seen = false;
    for (let y = 0; y < rows.length; y++) {
      if (rows[y][x]) { if (!seen) { h = rows.length - y; seen = true; } }
      else if (seen) { holes++; rowHole.add(y); }
    }
    agg += h; if (prevH >= 0) bump += Math.abs(h - prevH); prevH = h;
  }
  holeRows = rowHole.size;
  return -0.51 * agg + 0.9 * lines - 0.75 * holes - 0.6 * holeRows - 0.18 * bump;
}
// where a team-mate's planned brick lands on the current stack
function landY(g, w, q) {
  const qc = { ...q.piece, x: q.plan.x, rot: q.plan.rot };
  let y = qc.y;
  while (g.fitsStack(w, g.cellsOf(qc, qc.x, y + 1))) y++;
  return y;
}
const noise = (k) => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v); };
export function brickBot(g, p, m) {
  const pc = p.piece;
  if (!pc) return {};
  // a computer acts on one look in four: a quarter of the speed it could play at, so people can follow
  if ((m.look = (m.look || 0) + 1) % 4) return {};
  const w = p.well;
  const n = w.owners.length, lane = w.cols / n;
  // plan once per brick; again while it is still near the top if the stack changed, and whenever a
  // sideways step was blocked (a team-mate's brick in the way)
  const stuck = m.tried && m.lastX === pc.x;
  if (m.pid !== pc.id || (m.ver !== w.ver && pc.y <= 3) || stuck) {
    if (m.pid !== pc.id) m.seed = m.rnd() * 1e6;
    m.pid = pc.id; m.ver = w.ver;
    // the stack as it will be once team-mates' bricks land where they are headed
    const base = w.cells.map((r) => r.slice());
    for (const q of w.owners) {
      if (q === p || !q.piece || !q.plan || q.plan.id !== q.piece.id) continue;
      const qc = { ...q.piece, x: q.plan.x, rot: q.plan.rot };
      if (!g.fitsStack(w, g.cellsOf(qc))) continue;
      let y = qc.y;
      while (g.fitsStack(w, g.cellsOf(qc, qc.x, y + 1))) y++;
      // its landing spot and the path down to it are taken
      for (const [cx, cy] of g.cellsOf(qc, qc.x, y)) for (let yy = Math.max(0, Math.min(cy, q.piece.y)); yy <= cy; yy++) base[yy][cx] = base[yy][cx] || '+';
    }
    const fitsBase = (cells) => cells.every(([x, y]) => x >= 0 && x < w.cols && y < ROWS && (y < 0 || !base[y][x]));
    // in co-op each computer works its own part of the well and a little either side
    const lo = n > 1 ? Math.floor(lane * p.lane) - 2 : 0, hi = n > 1 ? Math.ceil(lane * (p.lane + 1)) + 1 : w.cols - 1;
    let best = null;
    for (let rot = 0; rot < (pc.k === 'O' ? 1 : 4); rot++) {
      for (let x = lo - 3; x <= hi; x++) {
        const at = (y) => TURNS[pc.k][rot].map(([cx, cy]) => [x + cx, y + cy]);
        const top = at(pc.y);
        if (!top.every(([cx]) => cx >= Math.max(0, lo) && cx <= Math.min(w.cols - 1, hi))) continue;
        if (!fitsBase(top)) continue;
        // when it was blocked, keep to spots it can still reach from here
        if (stuck && Math.abs(x - pc.x) > 1) continue;
        let y = pc.y;
        while (fitsBase(at(y + 1))) y++;
        const grid = base.map((r) => r.map((c) => (c === '+' ? null : c))); // (paths are free again once the bricks land)
        for (const q of w.owners) if (q !== p && q.piece && q.plan && q.plan.id === q.piece.id) for (const [cx, cy] of g.cellsOf({ ...q.piece, x: q.plan.x, rot: q.plan.rot }, q.plan.x, landY(g, w, q))) if (cy >= 0 && cy < ROWS) grid[cy][cx] = q.piece.k;
        for (const [cx, cy] of at(y)) if (cy >= 0) grid[cy][cx] = pc.k;
        // a clumsy computer misjudges: the same error for a spot while it handles this brick
        const v = evalGrid(grid, w.cols) + (noise(m.seed + rot * 97 + x * 13) - 0.5) * 6 * (1 - m.skill) ** 2;
        if (!best || v > best.v) best = { v, rot, x, id: pc.id };
      }
    }
    m.plan = best; p.plan = best; // team-mates read it
  }
  const plan = m.plan;
  m.tried = false; m.lastX = pc.x;
  if (!plan) return { y: 1 };
  const o = { tap: true };
  if (pc.rot !== plan.rot) o.a = true;
  const dx = plan.x - pc.x;
  if (dx) { o.x = Math.sign(dx); m.tried = pc.rot === plan.rot; }
  else if (pc.rot === plan.rot) o.y = m.rnd() < m.skill * 0.7 ? -1 : 1; // drop it, or nudge it down
  return o;
}

BrickRain.bot = brickBot; // (the how-to clips drive players with it)

export default {
  id: 'brick-rain',
  title: 'Brick Rain',
  genre: 'Falling blocks',
  blurb: 'Bricks of four squares rain into the well. Turn and slide them so they fill whole rows: a full row melts away. Together, everyone drops their own bricks into one wide well at the same time, so mind your team-mates. Let the bricks reach the top and it is over.',
  controls: 'Left/right: slide.  A / B: turn.  Down: fall faster.  Up: drop straight down.',
  versus: 'Each player has their own well. Clear 2, 3 or 4 rows at once to send 1, 2 or 4 junk rows to the leading opponent. Top out and you are out; the highest score wins.',
  turns: true,
  icon: ['........', '.cccc...', '........', '....yy..', '....yy..', 'X..rr.gg', 'XXXrrggg', 'XXXXrggg'],
  bot: brickBot,
  Game: BrickRain,
};
