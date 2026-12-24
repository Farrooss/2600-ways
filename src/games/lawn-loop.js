// Lawn Loop — ride a mower out into the tall grass, loop back to your own lawn, and everything inside the
// loop is mown at once. Moles that dig across your open track cut it. GPL-3.0-or-later.
//
// The garden is a grid. Each square is tall grass (0), lawn mown by player i (i + 1) or pond (POND). A
// mower that leaves the lawn lays a track; the moment it is back on lawn, a flood fill from the garden's
// edge finds the tall grass it can no longer reach, and that is mown too.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { clamp } from '../util.js';

const C = 12, W = 52, H = 27, X0 = 8, Y0 = 29, N = W * H, POND = 255;
const RIDE = 9.2; // squares per second
const DIRS = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const BACK = { l: 'r', r: 'l', u: 'd', d: 'u' };
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

const MOLE = ['...ffff...', '..ffffff..', '.ffffffff.', '.fdffffdf.', 'fffffffff.', 'ffhkkhffff', 'fhhkkhhfff', 'whhhhhhfw.', 'ww.ff.ww..'];
const GNOME = ['....r...', '...rr...', '..rrrr..', '.rrrrrr.', '..eded..', '..wwww..', '.bwwwwb.', '.bbwwbb.', '..bbbb..', '..n..n..'];
const CLOCK = ['..n..n..', '.yyyyyy.', 'yywwwwyy', 'ywwdwwwy', 'ywwdwwwy', 'ywwdddwy', 'yywwwwyy', '.yyyyyy.', '..n..n..'];
const BOLT = ['...yyy..', '..yyy...', '.yyy....', 'yyyyyy..', '...yyy..', '..yyy...', '..yy....', '..y.....'];
const HORN = ['.....oo.', '...oooo.', 'ddoooooo', 'ddoooooo', 'ddoooooo', '...oooo.', '.n...oo.', '.n......'];
const GIFTS = { gnome: GNOME, clock: CLOCK, bolt: BOLT, horn: HORN };

class LawnLoop extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = this.versus ? '' : 'GARDEN';
    if (this.versus) { this.showLives = false; for (const p of this.players) p.lives = Infinity; }
    this.newGarden(1);
  }
  goal() { return { Story: 0.55, Easy: 0.62, Normal: 0.65, Hard: 0.7, Arcade: 0.75 }[this.diff.name] ?? 0.65; }
  timeFor() {
    if (this.versus) return 90;
    return Math.round(105 * ([1, 0.8, 0.7, 0.62][this.n - 1] || 0.62) / Math.sqrt(this.diff.speed));
  }
  newGarden(level) {
    this.level = level;
    const r = this.r;
    this.own = new Uint8Array(N); this.track = new Uint8Array(N); this.fresh = new Float32Array(N).fill(-9);
    this.moles = []; this.gifts = []; this.sweep = 0; this.frozen = 0;
    // the lawn to start from
    if (this.versus) this.players.forEach((p, i) => { const [x, y] = [[4, 4], [W - 8, H - 8], [W - 8, 4], [4, H - 8]][i]; this.plot(p, x, y, 4); });
    else for (let y = 11; y < 16; y++) for (let x = 21; x < 31; x++) this.own[y * W + x] = 1 + ((x - 21) * this.n / 10 | 0);
    // ponds, from the second garden
    const ponds = this.versus ? 2 : Math.min(4, level - 1);
    for (let k = 0; k < ponds; k++) for (let t = 0; t < 30; t++) {
      const w = r.int(4, 7), h = r.int(3, 5), x = r.int(3, W - 4 - w), y = r.int(3, H - 4 - h);
      let ok = true;
      for (let yy = y - 2; yy < y + h + 2; yy++) for (let xx = x - 2; xx < x + w + 2; xx++) if (!inside(xx, yy) || this.own[yy * W + xx]) ok = false;
      if (!ok) continue;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (!((xx === x || xx === x + w - 1) && (yy === y || yy === y + h - 1))) this.own[yy * W + xx] = POND;
      break;
    }
    this.total = 0; for (const o of this.own) if (o !== POND) this.total++;
    const moles = this.versus ? 2 : clamp(Math.round((1.2 + 0.7 * level + 0.4 * (this.n - 1)) * this.diff.density), 1, 9);
    for (let k = 0; k < moles; k++) this.addMole();
    for (const k of this.versus ? ['bolt', 'bolt'] : ['gnome', 'gnome', 'gnome', 'clock', r() < 0.5 ? 'bolt' : 'horn']) this.addGift(k);
    this.time = this.timeFor();
    this.players.forEach((p) => { p.turbo = 0; p.trackCells = []; if (p.out) return; p.dead = false; this.home(p); p.inv = 1.5; });
    this.count();
    this.say(this.versus ? 'MOW THE MOST LAWN!' : 'GARDEN ' + level + ' — MOW ' + Math.round(this.goal() * 100) + '%', 1.8);
  }
  plot(p, x, y, s) { for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) if (inside(xx, yy) && this.own[yy * W + xx] !== POND) this.own[yy * W + xx] = p.i + 1; }
  addMole() {
    for (let t = 0; t < 60; t++) {
      const x = this.r.int(2, W - 3), y = this.r.int(2, H - 3);
      if (this.own[y * W + x] || Math.hypot(x - 26, y - 13) < 10) continue;
      const a = this.r() * 6.28;
      this.moles.push({ x: x + 0.5, y: y + 0.5, a, t: this.r() * 2, up: this.r() * 3, dig: 0 });
      return;
    }
  }
  addGift(kind) {
    for (let t = 0; t < 40; t++) {
      const x = this.r.int(2, W - 3), y = this.r.int(2, H - 3);
      if (this.own[y * W + x] || this.gifts.some((q) => Math.hypot(q.x - x, q.y - y) < 7)) continue;
      this.gifts.push({ kind, x, y }); return;
    }
  }
  // Is square k this player's lawn? In co-op all lawn is the team's.
  mine(p, k) { const o = this.own[k]; return this.versus ? o === p.i + 1 : o > 0 && o !== POND; }
  cell(p) { return p.cy * W + p.cx; }
  px(x) { return X0 + x * C; }
  py(y) { return Y0 + y * C; }

  // Put a mower back on its lawn, on the square with the most lawn round it, away from the others.
  home(p) {
    let best = -1, bv = -1e9;
    for (let k = 0; k < N; k++) {
      if (!this.mine(p, k)) continue;
      const x = k % W, y = (k - x) / W;
      let v = 0;
      for (const [dx, dy] of Object.values(DIRS)) for (let j = 1; j <= 2; j++) if (inside(x + dx * j, y + dy * j) && this.mine(p, (y + dy * j) * W + x + dx * j)) v += 1;
      for (const q of this.players) if (q !== p && !q.dead && q.cx != null) v -= Math.max(0, 6 - Math.hypot(q.cx - x, q.cy - y)) * 2;
      if (!this.versus && this.own[k] === p.i + 1) v += 3;
      if (p.cx != null) v -= Math.hypot(p.cx - x, p.cy - y) * 0.15;
      if (v > bv) { bv = v; best = k; }
    }
    if (best < 0) { // no lawn left at all (versus): a new little plot in the tall grass
      let k = 0;
      for (let t = 0; t < 80; t++) { const x = this.r.int(3, W - 6), y = this.r.int(3, H - 6); k = y * W + x; if (this.own[k] === 0) break; }
      this.plot(p, (k % W) - 1, Math.floor(k / W) - 1, 3); best = k; this.count();
    }
    p.cx = best % W; p.cy = Math.floor(best / W); p.k = 0; p.dir = p.dir || 'r'; p.go = false; p.want = null;
    this.setXY(p);
  }
  setXY(p) {
    const [dx, dy] = p.go ? DIRS[p.dir] : [0, 0];
    p.x = this.px(p.cx + 0.5 + dx * p.k); p.y = this.py(p.cy + 0.5 + dy * p.k);
  }
  spawn(p) { this.clearTrack(p); this.home(p); }
  clearTrack(p) { const bit = 1 << p.i; for (const k of p.trackCells) this.track[k] &= ~bit; p.trackCells = []; }
  count() {
    const n = new Array(this.n).fill(0); let all = 0;
    for (const o of this.own) if (o && o !== POND) { all++; if (n[o - 1] != null) n[o - 1]++; }
    this.mown = all;
    if (this.versus) this.players.forEach((p) => { p.score = Math.round((n[p.i] / this.total) * 100); p.cells = n[p.i]; });
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score + '%'; }
  standings() {
    const rows = [...this.players].sort((a, b) => b.cells - a.cells);
    return this.resultFrom(rows, (p) => p.cells, (p) => p.score + '% mown');
  }

  // ---------- play ----------
  update(dt) {
    if (this.over) return;
    if (this.sweep > 0) { this.sweep -= dt; if (this.sweep <= 0) this.newGarden(this.level + 1); return; }
    if (this.frozen > 0) this.frozen -= dt;
    for (const p of this.players) if (!p.dead && !p.out) this.ride(p, dt);
    for (const m of this.moles) this.dig(m, dt);
    this.moles = this.moles.filter((m) => !m.gone);
    this.time -= dt;
    const t = Math.ceil(this.time);
    if (t <= 5 && t !== this.tickAt) { this.tickAt = t; if (t > 0) this.sfx('tick'); }
    this.musicRate = this.time < 12 ? 1.18 : 1;
    if (this.versus) { this.extra = 'TIME ' + Math.max(0, t); if (this.time <= 0) this.end(true); return; }
    const pct = Math.floor((this.mown / this.total) * 100), goal = Math.round(this.goal() * 100);
    this.extra = 'MOWN ' + pct + '/' + goal + '%  SUN ' + Math.max(0, t);
    if (pct >= goal) {
      this.add(20 * this.level + Math.floor(this.time / 3));
      if (this.lives < this.diff.lives + this.n - 1) this.lives++;
      this.sfx('win'); this.sweep = 1.8; this.say('LOVELY LAWN!', 1.6);
      for (const p of this.players) this.clearTrack(p);
      return;
    }
    if (this.time <= 0) {
      if (this.lives > 0) { this.lives--; this.time = 25; this.sfx('warn'); this.say('SUNSET! 25 MORE SECONDS', 1.6); } else this.end(false);
    }
  }
  // Which way the controls point: a fresh press first; on a diagonal, the way that turns.
  wish(p) {
    const i = p.input;
    if (i.leftP) p.tap = { d: 'l', t: 0.2 }; else if (i.rightP) p.tap = { d: 'r', t: 0.2 }; else if (i.upP) p.tap = { d: 'u', t: 0.2 }; else if (i.downP) p.tap = { d: 'd', t: 0.2 };
    const ax = Math.abs(i.x || 0), ay = Math.abs(i.y || 0), h = (i.x || 0) < 0 ? 'l' : 'r', v = (i.y || 0) < 0 ? 'u' : 'd';
    if (p.tap) return p.tap.d;
    if (Math.max(ax, ay) < 0.4) return null;
    if (Math.min(ax, ay) > 0.4) return p.dir === h ? v : p.dir === v ? h : ax > ay ? h : v;
    return ax > ay ? h : v;
  }
  free(p, d) { const x = p.cx + DIRS[d][0], y = p.cy + DIRS[d][1]; return inside(x, y) && this.own[y * W + x] !== POND; }
  ride(p, dt) {
    if (p.turbo > 0) p.turbo -= dt;
    if (p.tap && (p.tap.t -= dt) <= 0) p.tap = null;
    let left = RIDE * (p.turbo > 0 ? 1.45 : 1) * dt;
    const want = this.wish(p);
    // turning right round between two squares is allowed at once
    if (p.go && want === BACK[p.dir]) { p.cx += DIRS[p.dir][0]; p.cy += DIRS[p.dir][1]; p.k = 1 - p.k; p.dir = want; }
    for (let guard = 0; left > 0 && guard < 4; guard++) {
      if (!p.go) {
        const d = want && this.free(p, want) ? want : p.tap && want ? (this.dirHeld(p) && this.free(p, this.dirHeld(p)) ? this.dirHeld(p) : null) : null;
        if (!d) break;
        if (p.tap && p.tap.d === d) p.tap = null;
        p.dir = d; p.go = true; p.k = 0;
      }
      const step = Math.min(left, 1 - p.k);
      p.k += step; left -= step;
      if (p.k >= 0.9999) {
        p.cx += DIRS[p.dir][0]; p.cy += DIRS[p.dir][1]; p.k = 0; p.go = false;
        this.enter(p);
        if (p.dead) return;
      }
    }
    this.setXY(p);
    if (p.go && !this.mine(p, this.cell(p)) && Math.floor(this.t * 24) % 3 === 0) this.particles.push({ x: p.x, y: p.y, vx: (this.r() - 0.5) * 70, vy: -20 - this.r() * 40, life: 0.3, color: this.colours().tuft });
  }
  dirHeld(p) { const i = p.input, ax = Math.abs(i.x || 0), ay = Math.abs(i.y || 0); return Math.max(ax, ay) < 0.4 ? null : ax > ay ? (i.x < 0 ? 'l' : 'r') : (i.y < 0 ? 'u' : 'd'); }
  enter(p) {
    const k = this.cell(p), bit = 1 << p.i;
    for (const q of this.gifts) if (!q.got && Math.abs(q.x - p.cx) <= 1 && Math.abs(q.y - p.cy) <= 1) this.take(q, p);
    if (this.versus && this.track[k] & ~bit) for (const q of this.players) if (q !== p && this.track[k] & (1 << q.i) && !(q.inv > 0)) { this.cut(q); this.say('P' + (p.i + 1) + ' CUT OFF P' + (q.i + 1) + '!', 1); }
    if (this.mine(p, k)) { if (p.trackCells.length) this.claim(p); return; }
    if (this.track[k] & bit) {
      // back over your own track: the loop you just drove is dropped, nothing worse
      const j = p.trackCells.indexOf(k);
      for (const c of p.trackCells.slice(j + 1)) this.track[c] &= ~bit;
      p.trackCells.length = j + 1;
      return;
    }
    this.track[k] |= bit; p.trackCells.push(k);
    if (!p.bot && p.trackCells.length % 3 === 0) this.sfx('engine', 1.6);
  }
  claim(p) {
    const own = this.own, me = p.i + 1;
    const cells = p.trackCells.filter((k) => own[k] !== POND && !this.mine(p, k));
    this.clearTrack(p);
    if (!cells.length) return;
    for (const k of cells) { own[k] = me; this.fresh[k] = this.t; }
    // tall grass (and, in versus, rivals' lawn) that the garden's edge can't reach any more is mown too
    const seen = new Uint8Array(N), st = [];
    const push = (k) => { if (!seen[k] && !this.mine(p, k)) { seen[k] = 1; st.push(k); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (st.length) { const k = st.pop(), x = k % W; if (x > 0) push(k - 1); if (x < W - 1) push(k + 1); if (k >= W) push(k - W); if (k < N - W) push(k + W); }
    let got = cells.length;
    for (let k = 0; k < N; k++) if (!seen[k] && !this.mine(p, k) && own[k] !== POND) { own[k] = me; this.fresh[k] = this.t + 0.05 + (Math.abs((k % W) - p.cx) + Math.abs(Math.floor(k / W) - p.cy)) * 0.012; got++; }
    this.count();
    if (!this.versus) this.add(Math.ceil(got / 6) + (got > 90 ? 15 : got > 45 ? 5 : 0), p);
    this.sfx(got > 45 ? 'power' : 'pick', 1);
    if (got > 45 && !this.versus) this.say(got > 90 ? 'HUGE LOOP!' : 'BIG LOOP!', 0.8);
    // moles and presents inside the loop
    let caught = 0;
    for (const m of this.moles) if (own[Math.floor(m.y) * W + Math.floor(m.x)] === me && !seen[Math.floor(m.y) * W + Math.floor(m.x)]) { m.gone = true; caught++; this.burst(this.px(m.x), this.py(m.y), this.colours().foe, 14, 90); }
    if (caught) { if (!this.versus) this.add(15 * caught, p); this.sfx('coin'); this.say(caught > 1 ? caught + ' MOLES CAUGHT!' : 'MOLE CAUGHT!', 1); if (this.versus) for (let k = 0; k < caught; k++) this.addMole(); }
    for (const q of this.gifts) if (!q.got && !seen[q.y * W + q.x]) this.take(q, p);
    // a team-mate whose track or mower is now on lawn is home too
    if (!this.versus) for (const q of this.players) if (q !== p && !q.dead && !q.out && q.trackCells.length && this.mine(q, this.cell(q))) this.claim(q);
    if (this.versus) for (const q of this.players) if (q !== p && !q.cells && !q.trackCells.length && !q.dead) { this.home(q); }
  }
  take(q, p) {
    if (q.got) return;
    q.got = true;
    this.burst(this.px(q.x + 0.5), this.py(q.y + 0.5), this.pal.yellow, 10, 80);
    if (q.kind === 'clock') { this.time += 10; this.sfx('extra'); this.say('+10 SECONDS OF SUN', 1); }
    else if (q.kind === 'bolt') { p.turbo = 8; this.sfx('power'); this.say('P' + (p.i + 1) + ' TURBO MOWER!', 1); if (this.versus) this.addGift('bolt'); }
    else if (q.kind === 'horn') { this.frozen = 7; this.sfx('power'); this.say('MOLES ASLEEP!', 1); }
    else { this.add(10, p); this.sfx('coin'); }
    this.gifts = this.gifts.filter((g) => !g.got);
  }
  // A mole (or, in versus, a rival) crossed this player's open track.
  cut(p) {
    if (p.dead || p.out || p.inv > 0) return;
    if (this.diff.assist && !this.versus) {
      // Story and Easy: back to the lawn, and nothing is lost but the track
      this.burst(p.x, p.y, p.color, 14, 90); this.sfx('hit');
      this.clearTrack(p); this.home(p); p.inv = 2;
      this.say('TRACK CUT! BACK TO THE LAWN', 1);
      return;
    }
    this.clearTrack(p);
    this.kill(p, { force: true });
    if (!this.versus) this.say('A MOLE CUT YOUR TRACK!', 1);
  }
  dig(m, dt) {
    if (this.frozen > 0) return;
    m.t -= dt; m.up += dt;
    if (m.t <= 0) { m.t = 0.7 + this.r() * 1.8; m.a += (this.r() - 0.5) * 1.8; }
    const v = 3.1 * this.diff.speed * (this.versus ? 0.9 : 1 + 0.05 * Math.min(8, this.level - 1)) * (this.diff.assist ? 0.8 : 1);
    const open = (x, y) => inside(Math.floor(x), Math.floor(y)) && this.own[Math.floor(y) * W + Math.floor(x)] === 0;
    let vx = Math.cos(m.a) * v * dt, vy = Math.sin(m.a) * v * dt;
    if (!open(m.x + vx + Math.sign(vx) * 0.4, m.y)) { vx = -vx; m.a = Math.PI - m.a; }
    if (!open(m.x, m.y + vy + Math.sign(vy) * 0.4)) { vy = -vy; m.a = -m.a; }
    if (open(m.x + vx, m.y + vy)) { m.x += vx; m.y += vy; m.dig += v * dt; }
    else if (!open(m.x, m.y)) { m.stuck = (m.stuck || 0) + dt; m.a += dt * 5; if (m.stuck > 0.5) { m.gone = true; } }
    if (m.dig > 0.6) { m.dig = 0; (m.path = m.path || []).push([m.x, m.y]); if (m.path.length > 7) m.path.shift(); }
    // over an open track, or right into a mower out in the grass
    const k = Math.floor(m.y) * W + Math.floor(m.x), t = this.track[k];
    for (const p of this.players) {
      if (p.dead || p.out || p.inv > 0) continue;
      if (t & (1 << p.i) || (p.trackCells.length && Math.hypot(this.px(m.x) - p.x, this.py(m.y) - p.y) < 11)) { m.a += Math.PI; m.up = 0; this.cut(p); }
    }
  }

  // ---------- drawing ----------
  colours() {
    const P = this.pal;
    if (this.CC && this.CC.P === P) return this.CC;
    const dark = P.mode === 'dark', land = P.land || P.green, white = dark ? mix(P.fg, '#ffffff', 0.6) : mix(P.bg, '#ffffff', 0.75), black = dark ? mix(P.bg, '#000000', 0.55) : mix(P.fg, '#000000', 0.3);
    const wild = mix(P.bg, land, dark ? 0.5 : 0.72), lawn = mix(land, dark ? P.fg : white, dark ? 0.22 : 0.45);
    const own = this.players.map((p) => { const c = mix(lawn, p.color, this.versus ? 0.6 : 0.2); return [c, mix(c, dark ? '#000000' : '#ffffff', 0.14), mix(c, dark ? white : black, 0.45)]; });
    this.CC = { P, dark, white, black, wild, lawn, own, tuft: mix(land, dark ? P.fg : '#000000', dark ? 0.12 : 0.18), tuft2: mix(wild, '#000000', 0.25), foe: foe(P, ['purple', 'pink']), water: P.water ? mix(P.water, P.cyan, dark ? 0.35 : 0.15) : mix(P.bg, P.cyan, 0.45), earth: mix(P.orange, '#000000', dark ? 0.55 : 0.35), fence: mix(P.orange, white, 0.35) };
    return this.CC;
  }
  draw(g) {
    const P = this.pal, D = this.colours(), own = this.own, top = this.TOP;
    g.rect(0, top, 640, 338, D.black);
    g.rect(X0 - 4, Y0 - 4, W * C + 8, H * C + 8, D.fence);
    g.rect(X0, Y0, W * C, H * C, D.wild);
    // tall grass: a tuft on every other square, leaning in the wind
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (own[k] || (x + y) % 2) continue;
      const h = (x * 7349 ^ y * 9151) & 15, sx = this.px(x) + (h & 3) + 1, sy = this.py(y), lean = Math.sin(this.t * 1.6 + x * 0.35 + y * 0.2) * 1.2;
      g.rect(sx + lean, sy + 2, 1.6, 8, D.tuft); g.rect(sx + 4 + lean, sy + 4, 1.6, 7, D.tuft); g.rect(sx + 7, sy + 7, 1.6, 4, D.tuft2);
      if (h === 3) { g.rect(sx + 2 + lean, sy + 1, 3, 3, P.pink); } else if (h === 9) g.rect(sx + 2 + lean, sy + 1, 3, 3, P.yellow);
    }
    // the lawn in stripes, tinted by who mowed it; a fresh loop flashes
    for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
      const o = own[y * W + x];
      let n = 1;
      if (!o) { x++; continue; }
      const f = this.t - this.fresh[y * W + x], lit = o !== POND && f < 0.35;
      while (!lit && x + n < W && own[y * W + x + n] === o && !(this.t - this.fresh[y * W + x + n] < 0.35)) n++;
      if (o === POND) g.rect(this.px(x), this.py(y), n * C, C, D.water);
      else {
        const [c, c2, hi] = D.own[o - 1] || D.own[0];
        if (f < 0) { g.rect(this.px(x), this.py(y), C, C, D.wild); x++; continue; }
        if (lit) g.rect(this.px(x), this.py(y), C, C, mix(hi, c, clamp(f / 0.35, 0, 1)));
        else for (let j = 0; j < n;) { const s = Math.floor((x + j) / 2) % 2; let q = 1; while (j + q < n && Math.floor((x + j + q) / 2) % 2 === s) q++; g.rect(this.px(x + j), this.py(y), q * C + 0.3, C + 0.3, s ? c : c2); j += q; }
      }
      x += n;
    }
    // edges between lawn and tall grass, pond banks and ripples
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = own[y * W + x];
      if (!o) continue;
      const c = o === POND ? D.earth : (D.own[o - 1] || D.own[0])[2], a = this.px(x), b = this.py(y);
      if (y > 0 && own[(y - 1) * W + x] !== o && (this.versus || !own[(y - 1) * W + x] || o === POND)) g.rect(a, b, C, 1.5, c);
      if (y < H - 1 && own[(y + 1) * W + x] !== o && (this.versus || !own[(y + 1) * W + x] || o === POND)) g.rect(a, b + C - 1.5, C, 1.5, c);
      if (x > 0 && own[y * W + x - 1] !== o && (this.versus || !own[y * W + x - 1] || o === POND)) g.rect(a, b, 1.5, C, c);
      if (x < W - 1 && own[y * W + x + 1] !== o && (this.versus || !own[y * W + x + 1] || o === POND)) g.rect(a + C - 1.5, b, 1.5, C, c);
      if (o === POND && (x * 5 + y * 3) % 7 === 0) g.rect(a + 2 + Math.sin(this.t * 2 + x) * 2, b + 6, 7, 1.5, mix(D.water, D.white, 0.5));
    }
    // open tracks
    for (const p of this.players) {
      if (!p.trackCells.length) continue;
      const lo = mix(p.color, D.black, 0.25), hi = mix(p.color, D.white, 0.35);
      p.trackCells.forEach((k, j) => { const x = this.px(k % W), y = this.py(Math.floor(k / W)); g.rect(x + 1, y + 1, C - 2, C - 2, (j + Math.floor(this.t * 10)) % 4 === 0 ? hi : p.color); g.rect(x + 4, y + 4, 4, 4, lo); });
    }
    for (const q of this.gifts) {
      const x = this.px(q.x + 0.5), y = this.py(q.y + 0.5) + Math.sin(this.t * 3 + q.x) * 1.5;
      g.glow(P.yellow, 6);
      g.pix(GIFTS[q.kind], x, y, 2, { r: P.red, e: mix(P.orange, D.white, 0.6), d: D.black, w: D.white, b: P.cyan, n: D.earth, y: P.yellow, o: P.orange, outline: D.black });
      g.noGlow();
    }
    for (const m of this.moles) this.drawMole(g, m, D);
    for (const p of this.players) if (!p.out && !p.dead && !this.hidden(p)) this.drawMower(g, p, D);
    // the sweep at the end of a garden: the last of the grass goes from left to right
    if (this.sweep > 0) {
      const x = clamp((1.8 - this.sweep) / 1.2, 0, 1) * W * C, c = D.own[0];
      for (let i = 0; i < x; i += C * 2) for (let y = 0; y < H; y++) for (let j = 0; j < 2; j++) { const k = y * W + i / C + j; if (own[k] === 0) g.rect(X0 + i + j * C, this.py(y), C + 0.3, C + 0.3, c[(i / C / 2) % 2]); }
      if (x < W * C) g.rect(X0 + x - 3, Y0, 6, H * C, D.white);
    }
    // the sun crosses the fence as time runs down
    const f = clamp(this.time / this.timeFor(), 0, 1), sx = X0 + W * C * (1 - f);
    g.rect(X0, Y0 + H * C + 1.5, W * C * f, 1.5, P.yellow);
    if (!this.versus) { g.circle(clamp(sx, 14, 626), 354.5, 4.5, P.yellow); }
  }
  drawMole(g, m, D) {
    for (const [i, [x, y]] of (m.path || []).entries()) { g.alpha(0.25 + i * 0.09); g.circle(this.px(x), this.py(y), 3 + i * 0.3, D.earth); }
    g.alpha(1);
    const x = this.px(m.x), y = this.py(m.y), asleep = this.frozen > 0;
    g.circle(x, y + 4, 8, D.earth); g.circle(x - 6, y + 6, 4, D.earth); g.circle(x + 6, y + 6, 4, D.earth);
    g.pix(MOLE, x, y - 2 + (asleep ? 2 : Math.sin(m.up * 9) * 1.5), 1.9, { f: D.foe, d: asleep ? D.foe : D.black, h: mix(D.foe, D.white, 0.55), k: this.pal.pink, w: D.white, outline: D.black }, { flip: Math.cos(m.a) > 0 });
    if (asleep) g.text('z', x + 8, y - 18 - ((this.t * 6) % 6), { size: 10, color: D.white, bold: true });
  }
  // A ride-on mower from above: wheels, a bonnet in the player's colour and a driver in a white hat.
  drawMower(g, p, D) {
    const a = { r: 0, d: Math.PI / 2, l: Math.PI, u: -Math.PI / 2 }[p.dir] || 0, c = p.color, sh = p.go ? Math.sin(this.t * 60) * 0.5 : 0;
    g.save(); g.translate(p.x, p.y + sh); g.rotate(a);
    g.rect(-11, -9, 23, 18, D.black);
    for (const s of [-1, 1]) { g.rect(-10, s * 8 - 2.5, 7, 5, D.black); g.rect(4, s * 7.5 - 2, 6, 4, D.black); g.rect(-9 + (p.go ? (this.t * 30) % 4 : 0), s * 8 - 1.5, 1.5, 3, D.white); }
    g.rect(-9, -7, 19, 14, c); g.rect(3, -5, 6, 10, mix(c, D.white, 0.4)); g.rect(8, -4, 2.5, 2.5, this.pal.yellow); g.rect(8, 1.5, 2.5, 2.5, this.pal.yellow);
    g.circle(-3, 0, 5, D.black); g.circle(-3, 0, 4.2, D.white); g.circle(-3, 0, 2, c);
    g.restore();
    if (p.turbo > 0 && Math.floor(this.t * 14) % 2) g.ring(p.x, p.y, 14, this.pal.yellow, 1.5);
  }
}

// ---------- computer players ----------

// Steps from every square to this player's lawn, not driving over its own track.
function wayHome(g, p) {
  const D = new Int16Array(N).fill(-1), q = [], bit = 1 << p.i;
  for (let k = 0; k < N; k++) if (g.mine(p, k)) { D[k] = 0; q.push(k); }
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % W, y = (k - x) / W;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy, nk = ny * W + nx;
      if (!inside(nx, ny) || D[nk] >= 0 || g.own[nk] === POND || g.track[nk] & bit) continue;
      D[nk] = D[k] + 1; q.push(nk);
    }
  }
  return D;
}
const keys = Object.keys(DIRS);
const stick = (d) => (d ? { x: DIRS[d][0], y: DIRS[d][1] } : {});

const def = {
  id: 'lawn-loop',
  title: 'Lawn Loop',
  genre: 'Loop and claim',
  blurb: 'Ride out into the tall grass, loop back to your lawn, and everything inside the loop is mown at once. Catch the moles inside a loop, but don\'t let one dig across your open track. Mow enough before sunset.',
  controls: 'Stick/arrows: drive; let go to stop.  Leave the lawn and come back to it to close a loop.  You are safe on the lawn.  A mole on your open track cuts it.',
  versus: 'Everyone has their own lawn for 90 seconds. Close loops to grow it, round a rival\'s lawn too, and cross a rival\'s open track to cut them off. Most lawn wins.',
  versusShort: 'Grow the biggest lawn in 90 seconds.',
  versusName: 'Turf battle',
  turns: true,
  icon: ['XXXXXXX.', 'X.....X.', 'X.oo..X.', 'X.oo..X.', 'X.......', 'X....XXX', 'XXX..XXX', '..X..XXX'],
  // Bot: from the lawn it weighs a few dozen loops (out, along, back) by how much grass each one closes in,
  // how long it takes, and how near moles and team-mates are; then drives the best one. While its track is
  // open it watches the moles, and heads straight home when one gets near the track.
  bot(g, p, m, s) {
    if (g.sweep > 0) return {};
    const [dx, dy] = p.go ? DIRS[p.dir] : [0, 0], x = p.cx + dx, y = p.cy + dy, k = y * W + x; // the square it decides from
    const out = p.trackCells.length > 0 || !g.mine(p, k);
    const near = (cells, x1, y1) => { let b = 1e9; for (const c of cells) { const d = Math.abs((c % W) - x1) + Math.abs(Math.floor(c / W) - y1); if (d < b) b = d; } return b; };
    if (out) {
      let alarm = m.back;
      if (!(g.frozen > 0)) for (const q of g.moles) { const d = near(p.trackCells.length ? p.trackCells : [k], q.x, q.y); if (d < 2 + 3.4 * s && m.rnd() < 0.35 + 0.65 * s) alarm = true; }
      if (g.versus) for (const q of g.players) if (q !== p && !q.dead && near(p.trackCells.length ? p.trackCells : [k], q.cx, q.cy) < 4 + 4 * s && m.rnd() < s) alarm = true;
      if (!m.legs || !m.legs.length) alarm = true;
      if (!alarm) {
        const L = m.legs[0], [lx, ly] = DIRS[L.d];
        const reached = L.to == null ? false : lx ? (x - L.to) * lx >= 0 : (y - L.to) * ly >= 0;
        if (reached) { m.legs.shift(); return m.legs.length ? stick(m.legs[0].d) : {}; }
        const nx = x + lx, ny = y + ly;
        if (inside(nx, ny) && g.own[ny * W + nx] !== POND && !(g.track[ny * W + nx] & (1 << p.i)) && p.trackCells.length < 60) return stick(L.d);
        alarm = true;
      }
      m.back = true;
      const D = wayHome(g, p);
      let best = null, bv = 1e9;
      for (const d of keys) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (!inside(nx, ny)) continue; const v = D[ny * W + nx]; if (v >= 0 && v + (d === p.dir ? -0.5 : 0) < bv) { bv = v + (d === p.dir ? -0.5 : 0); best = d; } }
      return stick(best || keys.find((d) => g.free(p, d)));
    }
    // on the lawn
    m.back = false;
    if (m.legs && m.at === k) { m.at = null; return stick(m.legs[0].d); }
    if (m.legs && m.at != null && g.mine(p, m.at) && g.t < m.until) {
      const D = m.map;
      let best = null, bv = D[k];
      for (const d of keys) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (inside(nx, ny) && D[ny * W + nx] < bv) { bv = D[ny * W + nx]; best = d; } }
      if (best) return stick(best);
    }
    m.legs = null;
    if (g.t < (m.rest || 0)) return {};
    // a rival's open track close by: go and cut it
    if (g.versus && s > 0.35) {
      let b = null, bd = 6 + 7 * s;
      for (const q of g.players) if (q !== p && !q.dead && !(q.inv > 0)) for (const c of q.trackCells) { const d = Math.abs((c % W) - x) + Math.abs(Math.floor(c / W) - y); if (d < bd) { bd = d; b = c; } }
      if (b != null) { const bx = b % W, by = Math.floor(b / W), h = bx < x ? 'l' : 'r', v = by < y ? 'u' : 'd'; m.legs = Math.abs(bx - x) > Math.abs(by - y) ? [{ d: h, to: bx }, { d: v, to: by }] : [{ d: v, to: by }, { d: h, to: bx }]; if (bx === x) m.legs = [{ d: v, to: by }]; if (by === y) m.legs = [{ d: h, to: bx }]; m.at = null; return stick(m.legs[0].d); }
    }
    const map = new Int16Array(N).fill(9999), q = [k];
    map[k] = 0;
    for (let i = 0; i < q.length; i++) { const c = q[i], cx = c % W; for (const d of [cx > 0 ? -1 : 0, cx < W - 1 ? 1 : 0, c >= W ? -W : 0, c < N - W ? W : 0]) if (d && map[c + d] === 9999 && g.mine(p, c + d)) { map[c + d] = map[c] + 1; q.push(c + d); } }
    const rim = q.filter((c) => { const cx = c % W, cy = (c - cx) / W; return keys.some((d) => { const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1]; return inside(nx, ny) && !g.mine(p, ny * W + nx) && g.own[ny * W + nx] !== POND; }); });
    let best = null, bv = 0;
    const mates = g.players.filter((o) => o !== p && !o.dead && !o.out);
    for (let t = 0; t < 46 && rim.length; t++) {
      const c = rim[Math.floor(m.rnd() * rim.length)], cx = c % W, cy = (c - cx) / W, d = keys[Math.floor(m.rnd() * 4)], [ox, oy] = DIRS[d];
      if (!inside(cx + ox, cy + oy) || g.mine(p, (cy + oy) * W + cx + ox)) continue;
      const deep = 2 + Math.floor(m.rnd() * (3 + 8 * s)), wide = 2 + Math.floor(m.rnd() * (3 + 11 * s)), sd = ox ? (m.rnd() < 0.5 ? 'u' : 'd') : (m.rnd() < 0.5 ? 'l' : 'r'), [sx, sy] = DIRS[sd];
      const path = [];
      let ok = true, fx = cx, fy = cy;
      const go = (vx, vy, n, home) => { for (let j = 0; j < n; j++) { fx += vx; fy += vy; if (!inside(fx, fy) || g.own[fy * W + fx] === POND) { ok = false; return false; } if (home && g.mine(p, fy * W + fx)) return true; path.push(fy * W + fx); } return !home; };
      go(ox, oy, deep); const tx = fx, ty = fy;
      if (ok) go(sx, sy, wide); const ux = fx, uy = fy;
      if (!ok) continue;
      if (!go(-ox, -oy, deep + 6, true)) continue;
      // the grass between the way along and the lawn
      let gain = path.length;
      for (let w = 1; w < wide; w++) for (let j = 1; j < deep + 6; j++) { const c2 = (ty + sy * w - oy * j) * W + tx + sx * w - ox * j, xx = tx + sx * w - ox * j, yy = ty + sy * w - oy * j; if (!inside(xx, yy) || g.mine(p, c2)) break; if (g.own[c2] !== POND) gain++; }
      for (const f of g.gifts) if (path.some((c2) => Math.abs((c2 % W) - f.x) + Math.abs(Math.floor(c2 / W) - f.y) <= 1)) gain += 14;
      let v = gain / (map[c] * 0.8 + path.length + 5);
      if (!(g.frozen > 0)) for (const o of g.moles) { const e = near(path, o.x, o.y); if (e < 7) v *= 1 - (0.35 + 0.5 * s) * (1 - e / 7); }
      const mx = (cx + ux) / 2, my = (cy + uy) / 2;
      for (const o of mates) {
        if (!g.versus) { const e = o.plan ? Math.hypot(o.plan[0] - mx, o.plan[1] - my) : Math.hypot(o.cx - mx, o.cy - my); if (e < 13) v *= 0.25 + 0.75 * (e / 13); }
        else { const e = Math.hypot(o.cx - mx, o.cy - my); if (e < 10) v *= 0.5 + 0.5 * (e / 10); }
      }
      v *= 1 + (m.rnd() - 0.5) * (1 - s);
      if (v > bv) { bv = v; best = { at: c, legs: [{ d, to: ox ? tx : ty }, { d: sd, to: sx ? ux : uy }, { d: BACK[d], to: null }], mid: [mx, my] }; }
    }
    if (!best) return {};
    // the walk over the lawn to where the loop starts
    const to = new Int16Array(N).fill(9999), qq = [best.at];
    to[best.at] = 0;
    for (let i = 0; i < qq.length; i++) { const c = qq[i], cx = c % W; for (const d of [cx > 0 ? -1 : 0, cx < W - 1 ? 1 : 0, c >= W ? -W : 0, c < N - W ? W : 0]) if (d && to[c + d] === 9999 && g.mine(p, c + d)) { to[c + d] = to[c] + 1; qq.push(c + d); } }
    m.map = to; m.at = best.at; m.legs = best.legs; m.until = g.t + 6; m.rest = g.t + (1 - s) * 0.5 * m.rnd(); p.plan = best.mid;
    if (m.at === k) { m.at = null; return stick(m.legs[0].d); }
    let bd = null, bb = to[k];
    for (const d of keys) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (inside(nx, ny) && to[ny * W + nx] < bb) { bb = to[ny * W + nx]; bd = d; } }
    return stick(bd);
  },
  Game: LawnLoop,
};
LawnLoop.bot = def.bot; // (the how-to clips drive players with it)
export default def;
