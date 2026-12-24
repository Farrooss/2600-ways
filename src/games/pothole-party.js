// Pothole Party — hungry little potholes swallow a whole place, smallest things first, growing as they
// eat. Two team-mates that overlap make one bigger hole. GPL-3.0-or-later.
//
// Everything on the ground has a size from 1 to 5. A pothole swallows what is no bigger than itself, so
// the order is crumbs, then cakes, then the teapot. Each place is laid out so that one player alone can
// always grow big enough for its biggest things.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { clamp } from '../util.js';

const X0 = 14, X1 = 626, Y0 = 40, Y1 = 346;
const RAD = [10, 14, 19, 25, 32, 40]; // hole radius at each size, 1 to 6
const MASS = [0, 1, 3, 8, 20, 50]; // how filling a thing of each size is
const GROW = [0, 9, 30, 78, 160, 300]; // how much a hole must have eaten to reach each size
const FEAST = 6; // seconds to clean up once the goal is met

// ---------- things to eat: pixel sprites ----------
const S = {
  berry: ['..gg..', '.grrg.', 'rryrrr', 'rrrryr', '.ryrr.', '..rr..'],
  cookie: ['.nnnn.', 'nnnnnn', 'ndnnnn', 'nnnndn', 'nndnnn', '.nnnn.'],
  apple: ['....n...', '...ng...', '.rrrrrr.', 'rrwrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rr.rr.'],
  cupcake: ['...rr...', '..kkkk..', '.kkwkkk.', 'kkkkkwkk', '.oooooo.', '.onoono.', '..onno..', '..oooo..'],
  sandwich: ['....ww....', '...wwww...', '..wwwwww..', '.gggggggg.', '.rrrrrrrr.', '.yyyyyyyy.', 'eeeeeeeeee', 'eeeeeeeeee'],
  juice: ['......r.', '.....r..', '.wwwrww.', '.oooooo.', '.oyyyyo.', '.oyooyo.', '.oyyyyo.', '.oooooo.', '.oooooo.', '.oooooo.'],
  teapot: ['......cc......', '.....cccc.....', '...cccccccc...', 'c.cccccccccc..', 'cccwcccccccccc', '.ccwccccccc..c', '..cccccccccccc', '...cccccccc...', '....cccccc....'],
  basket: ['.....nnnnnn.....', '...nn......nn...', '..n..........n..', '.n.rrwwrrwwrr.n.', '.nrrwwrrwwrrwwn.', 'nnnnnnnnnnnnnnnn', 'nonononononononn', '.nonononononono.', '.onononononono..', '.nononononononn.', '..nnnnnnnnnnnn..'],
  carrot: ['g.g.g.', '.ggg..', '.ooo..', '.ooo..', '..oo..', '..o...'],
  chick: ['..yyy.', '.yydyo', '.yyyy.', 'yyyyy.', '.yyyy.', '..o.o.'],
  hen: ['....rr..', '...wwww.', '...wdwwo', 'w..wwwr.', 'wwwwwww.', 'wwwwwww.', '.wwwww..', '..o.o...'],
  pumpkin: ['....g...', '.oogoo..', 'oonoonoo', 'oonoonoo', 'oonoonoo', '.oooooo.'],
  sheep: ['..wwwwwww...', '.wwwwwwwwdd.', 'wwwwwwwwdwdd', 'wwwwwwwwdddd', 'wwwwwwwwwdd.', '.wwwwwwwww..', '..d.d..d.d..', '..d.d..d.d..'],
  hay: ['..yyyyyyyy..', '.yyoyyyyoyy.', 'yyyyyoyyyyyy', 'rrrrrrrrrrrr', 'yoyyyyyoyyyy', 'yyyyoyyyyyoy', '.yyyyyyyyyy.'],
  tractor: ['....rrrrr.......', '....r...r..s....', '....r...r..s....', '....r...r..s....', '..rrrrrrrrrrrrr.', '.rrrrrrrrrrrryr.', '.rddddrrrrrrrrr.', '.ddssddrrrrddd..', '.dsyysddrrddsdd.', '.ddssdd...dsysd.', '..dddd....ddsdd.'],
  barn: ['........rr........', '......rrrrrr......', '....rrrrwwrrrr....', '..rrrrrwddwrrrrr..', 'rrrrrrrwddwrrrrrrr', 'wwwwwwwwwwwwwwwwww', '.rrrrrrrrrrrrrrrr.', '.rrrwwwwwwwwwwrrr.', '.rrrwnwnnnnwnwrrr.', '.rrrwnnwnnwnnwrrr.', '.rrrwnnnwwnnnwrrr.', '.rrrwnnwnnwnnwrrr.', '.rrrwnwnnnnwnwrrr.', '.rrrwwwwwwwwwwrrr.'],
  shell: ['..kk..', '.kwkk.', 'kwkwkk', 'kwkwkk', '.kkkk.', '..kk..'],
  crab: ['o....o', 'oo..oo', '.oooo.', 'oodoo.', '.oooo.', 'o.o.oo'],
  ball: ['..rrww..', '.rrrwww.', 'yrrrwwwb', 'yyrrwwbb', 'yyywwbbb', 'yyybbbbb', '.yyybbb.', '..yybb..'],
  bucket: ['..ssss..', '.s....s.', 'cccccccc', 'cwcccccc', '.cwcccc.', '.cwcccc.', '..cccc..', '..cccc..'],
  castle: ['....r.......', '....rr......', '....n.......', 'y.y.y..y.y.y', 'yyyyy..yyyyy', 'yyyyyyyyyyyy', '.yyyydddyyy.', '.yoyydddyoy.', '.yyyydddyyy.', 'yyyyyyyyyyyy'],
  icecream: ['...kkkk...', '..kkkwkk..', '..kkkkkk..', '.wwwwwwww.', '.wwyywwww.', '..eoeoeo..', '..oeoeoe..', '...eoeo...', '....oe....', '....eo....'],
  parasol: ['.......r.......', '....rrwwwrr....', '..rrrwwwwwrrr..', '.rrrwwwwwwwrrr.', 'rrrrwwwwwwwrrrr', 'r..rw..n..wr..r', '.......n.......', '.......n.......', '.......n.......', '....eeeneee....', '..eeeeeeeeeee..'],
  boat: ['........n.........', '........nr........', '.......wnrr.......', '......wwnrrr......', '.....wwwnrrrr.....', '....wwwwnrrrrr....', '...wwwwwnrrrrrr...', '..wwwwwwnrrrrrrr..', '........n.........', 'nnnnnnnnnnnnnnnnnn', '.nooooooooooooonn.', '..nooooooooooonn..', '...nnnnnnnnnnnn...'],
  cone: ['..oo..', '..oo..', '.wwww.', '.oooo.', '.wwww.', 'oooooo'],
  flower: ['.kk.kk', '.kkykk', '..kkk.', '...g..', '.g.g..', '..gg..'],
  hydrant: ['...rr...', '..rrrr..', '..rwrr..', 'rrrrrrrr', '.srrrrs.', '..rwrr..', '..rwrr..', '.rrrrrr.'],
  cat: ['d.d.....', 'ddd....d', 'ydyd...d', 'ddddddd.', '.dddddd.', '.dddddd.', '.d.dd.d.', '.d.dd.d.'],
  tree: ['...gggggg...', '..gggcgggg..', '.gggggggggg.', 'gggcgggggggg', 'ggggggggcggg', '.gggggggggg.', '...ggnngg...', '.....nn.....', '.....nn.....', '....nnnn....'],
  bench: ['nnnnnnnnnnnn', '............', 'nnnnnnnnnnnn', '.s........s.', 'nnnnnnnnnnnn', '.s........s.', '.s........s.'],
  car: ['....pppppp......', '...pccpcccp.....', '..pcccpccccp....', '.ppppppppppppp..', 'pppppppppppppppp', 'yppppppppppppppr', 'ppddpppppppddppp', '..dsdd....dsdd..', '...dd......dd...'],
  house: ['.............nn...', '......rrrrr..nn...', '....rrrrrrrrrnn...', '..rrrrrrrrrrrrrr..', 'rrrrrrrrrrrrrrrrrr', '.eeeeeeeeeeeeeeee.', '.eeccceeeeeecccee.', '.eeccceennnecccee.', '.eeccceennneeeeee.', '.eeeeeeennneeeeee.', '.eeeeeeennneeeeee.', '.eeeeeeennneeeeee.'],
  star: ['..yy..', '..yy..', 'yyyyyy', '.yyyy.', '.y..y.', 'y....y'],
  bolt: ['.ssss.', 'ss..ss', 's....s', 's....s', 'ss..ss', '.ssss.'],
  robot: ['...r....', '.ssssss.', '.scsscs.', '.ssssss.', 's.sdds.s', 'ssssssss', '..s..s..', '.ss..ss.'],
  alien: ['p......p', '.p.pp.p.', '.pppppp.', 'pwdppwdp', 'pppppppp', '.pwwwwp.', '..pppp..', '.p.pp.p.'],
  dish: ['ww........ww', '.wwww..wwww.', '..wwwwwwww..', '...wwrrww...', '....wrrw....', '.....ss.....', '....ssss....', '...ss..ss...', '..ss....ss..'],
  crystal: ['.....cc.....', '....cwcc....', '....cwcc..k.', '.k..cwcc.kwk', 'kwk.cwcc.kwk', 'kwkkcwcckkwk', 'kwkkcwcckkkk', '.sssssssssss', 'ssssssssssss'],
  rover: ['...........s....', '..........sss...', '.oooo......s....', '.occoowwwwws....', 'oooooooooooooo..', 'oooooooooooooooo', '.dd...dd...dd...', 'dssd.dssd.dssd..', 'dssd.dssd.dssd..', '.dd...dd...dd...'],
  rocket: ['.......rr.......', '......rrrr......', '.....wwwwww.....', '.....wwwwww.....', '....wwwccwww....', '....wwccccww....', '....wwwccwww....', '....wwwwwwww....', '....wrrrrrrw....', '....wwwwwwww....', '...rwwwwwwwwr...', '..rrwwwwwwwwrr..', '.rrrwwwwwwwwrrr.', '.rr..oooooo..rr.', '......oyyo......', '.......yy.......'],
};
// The places, in order. Each lists its things by size (1 to 5); walk = wanders about.
const WALK = new Set(['chick', 'hen', 'sheep', 'crab', 'cat', 'robot', 'alien']);
const PLACES = [
  { name: 'PICNIC', ground: 'cloth', things: [['berry', 'cookie'], ['apple', 'cupcake'], ['sandwich', 'juice'], ['teapot'], ['basket']] },
  { name: 'FARM', ground: 'field', things: [['carrot', 'chick'], ['hen', 'pumpkin'], ['sheep', 'hay'], ['tractor'], ['barn']] },
  { name: 'BEACH', ground: 'sand', things: [['shell', 'crab'], ['ball', 'bucket'], ['castle', 'icecream'], ['parasol'], ['boat']] },
  { name: 'TOWN', ground: 'street', things: [['cone', 'flower'], ['hydrant', 'cat'], ['tree', 'bench'], ['car'], ['house']] },
  { name: 'SPACE PORT', ground: 'moon', things: [['star', 'bolt'], ['robot', 'alien'], ['dish', 'crystal'], ['rover'], ['rocket']] },
];
const COUNT = [[28, 18, 10, 5, 3], [34, 22, 12, 6, 3], [40, 25, 14, 7, 4], [44, 28, 16, 8, 4]]; // how many of each size, by number of players
const APPETITE = [1, 0.95, 0.9, 0.86]; // a team member grows on a little less, since the food is shared out
const SHARE = 0.2; // how much of a team-mate's mouthful feeds you too
const PX = [0, 1.9, 2.05, 2.1, 2.5, 3.1]; // pixel size of the sprites by thing size
const HALF = [0, 6, 9, 13, 20, 28]; // about half a thing's width, to keep things apart

class PotholeParty extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'PLACE';
    this.livesLabel = 'EXTRA TIME';
    if (this.versus) { this.rounds = 3; this.lastLevel = 3; this.showLives = false; for (const p of this.players) p.lives = Infinity; }
    else this.lives = this.diff.lives;
    this.trans = 0;
    this.newPlace(1);
  }
  vsLabel(p) { return 'P' + (p.i + 1) + ' ' + p.score; }
  place() { return PLACES[(this.level - 1) % PLACES.length]; }
  // seconds for a place: fewer with more holes at work, a little fewer each place
  timeFor() {
    if (this.versus) return 45;
    const many = [1, 0.74, 0.62, 0.54][this.n - 1] || 0.54;
    return Math.round(74 * many / this.diff.speed * Math.max(0.3, 1 - 0.06 * (this.level - 1)));
  }
  goal() { return { Story: 0.6, Easy: 0.7, Normal: 0.8, Hard: 0.85, Arcade: 0.9 }[this.diff.name] ?? 0.8; }
  extraTime() { return this.diff.assist ? 20 : 12; }

  newPlace(level) {
    this.level = level;
    this.items = [];
    this.falling = [];
    const T = this.place().things;
    const r = this.r;
    // biggest first, so there's room for them; small things fill the gaps
    for (let c = 5; c >= 1; c--) for (let k = 0; k < COUNT[Math.min(4, this.n) - 1][c - 1]; k++) this.put(T[c - 1][r.int(0, T[c - 1].length - 1)], c);
    this.total = this.items.reduce((a, b) => a + MASS[b.c], 0);
    this.eaten = 0;
    this.time = this.timeFor();
    this.feast = 0;
    this.rollers = [];
    this.rollT = this.rollerWait();
    this.giftT = 12;
    this.players.forEach((p, i) => {
      p.mass = 0; p.size = 1; p.flat = 0; p.full = 0; p.combo = 0; p.comboT = 0; p.dead = false; p.inv = 1.5; p.vx = 0; p.vy = 0;
      const [sx, sy] = this.corner(i);
      p.x = sx; p.y = sy; p.look = 0;
    });
    // nothing right on top of a starting hole
    for (const it of this.items) for (const p of this.players) if (Math.hypot(it.x - p.x, it.y - p.y) < 26 + HALF[it.c]) this.nudge(it, p);
    this.say(this.versus ? this.place().name + ' — ' + level + ' OF ' + this.rounds : this.place().name + ' — EAT ' + Math.round(this.goal() * 100) + '%', 1.8);
  }
  corner(i) {
    if (this.n === 1) return [320, 195];
    return [[90, 90], [550, 300], [550, 90], [90, 300]][i % 4];
  }
  nudge(it, p) {
    const a = Math.atan2(it.y - p.y, it.x - p.x || 0.1), d = 30 + HALF[it.c];
    it.x = clamp(p.x + Math.cos(a) * d, X0 + HALF[it.c], X1 - HALF[it.c]); it.y = clamp(p.y + Math.sin(a) * d, Y0 + HALF[it.c], Y1 - HALF[it.c]);
  }
  // Put a thing of size c somewhere free. air = seconds it takes to float down (versus refills, gifts).
  put(kind, c, air = 0) {
    const r = this.r, h = HALF[c];
    let best = null, bd = -1e9;
    for (let k = 0; k < 30; k++) {
      const x = r.range(X0 + h, X1 - h), y = r.range(Y0 + h, Y1 - h);
      let gap = 1e9;
      for (const it of this.items) gap = Math.min(gap, Math.hypot(it.x - x, it.y - y) - HALF[it.c] - h);
      if (gap > bd) { bd = gap; best = [x, y]; }
      if (gap > 5) break;
    }
    const it = { kind, c, x: best[0], y: best[1], air, wob: 0, flip: r() < 0.5, walk: WALK.has(kind), a: r() * 6.28, turn: r() * 3 };
    this.items.push(it);
    return it;
  }

  // ---------- holes ----------
  radius(p) { return RAD[p.size - 1]; }
  busy(p) { return p.dead || p.out || p.flat > 0; }
  // Team-mates whose holes overlap work as one: every hole's area added up. Never in versus.
  joinUp() {
    for (const p of this.players) p.team = [p];
    if (!this.versus) for (const a of this.players) for (const b of this.players) {
      if (a.i >= b.i || this.busy(a) || this.busy(b) || a.team === b.team) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < (this.radius(a) + this.radius(b)) * 0.72) { const t = [...a.team, ...b.team]; for (const q of t) q.team = t; }
    }
    for (const p of this.players) {
      p.reach = p.team.length > 1 ? Math.sqrt(p.team.reduce((s, q) => s + this.radius(q) ** 2, 0)) : this.radius(p);
      let z = p.size;
      while (z < 6 && RAD[z] <= p.reach * 1.03) z++;
      p.bite = z; // the size of thing this hole can swallow right now
    }
  }
  need() { return this.versus ? 0.55 : APPETITE[this.n - 1] || 0.86; }
  feed(p, m) {
    p.mass += m;
    const k = this.need();
    while (p.size < 6 && p.mass >= GROW[p.size] * k) {
      p.size++; p.grow = 0.5;
      this.sfx('power');
      this.burst(p.x, p.y, p.color, 14, 110);
    }
  }
  shrink(p) {
    if (p.size > 1) p.size--;
    const k = this.need();
    p.mass = Math.min(p.mass, GROW[p.size - 1] * k + (p.size < 6 ? (GROW[p.size] - GROW[p.size - 1]) * k * 0.4 : 0));
  }
  swallow(it, p) {
    it.gone = true;
    this.falling.push({ ...it, by: p, t: 0, x0: it.x, y0: it.y });
    p.combo = p.comboT > 0 ? Math.min(12, p.combo + 1) : 1; p.comboT = 1.1;
    this.sfx(it.c >= 4 ? 'coin' : 'pick', 0.7 + p.combo * 0.07);
    if (it.c >= 4) this.shake = 0.12;
    if (it.gift) { this.time += 5; this.add(5, p); this.sfx('extra'); this.say('+5 SECONDS', 1); return; }
    const m = MASS[it.c];
    for (const q of p.team) q.full = 0.09 * it.c; // a mouthful: the bigger, the longer it slows you
    if (!this.versus) this.eaten += m;
    this.add(m + (p.combo >= 5 ? Math.floor(p.combo / 5) : 0), p);
    // everyone in a joined hole eats the whole thing; the rest of the team grows a bit too
    for (const q of this.players) if (!q.out) this.feed(q, p.team.includes(q) ? m : this.versus ? 0 : m * SHARE);
    if (this.versus && it.c <= 4) this.refill.push({ c: it.c, t: 4 + it.c });
  }

  update(dt) {
    if (this.over) return;
    if (this.trans > 0) {
      const was = this.trans;
      this.trans -= dt;
      if (was > 0.7 && this.trans <= 0.7) this.newPlace(this.level + 1);
      return;
    }
    this.refill ??= [];
    for (const p of this.players) this.move(p, dt);
    if (!this.versus) this.apart(dt);
    this.joinUp();
    this.things(dt);
    this.rollerStep(dt);
    if (this.versus) this.biteRivals();
    for (const f of this.falling) f.t += dt * 2.6;
    this.falling = this.falling.filter((f) => f.t < 1);
    // the clock
    this.time -= dt;
    if (Math.ceil(this.time) <= 5 && Math.ceil(this.time) !== this.tickAt) { this.tickAt = Math.ceil(this.time); if (this.tickAt > 0) this.sfx('tick'); }
    this.musicRate = !this.versus && !this.feast && this.time < 12 ? 1.2 : 1;
    const pct = Math.floor((this.eaten / this.total) * 100);
    if (this.versus) {
      this.extra = 'TIME ' + Math.max(0, Math.ceil(this.time));
      for (const f of this.refill) f.t -= dt;
      for (const f of this.refill) if (f.t <= 0) { const T = this.place().things[f.c - 1]; this.put(T[this.r.int(0, T.length - 1)], f.c, 1); }
      this.refill = this.refill.filter((f) => f.t > 0);
      if (this.time <= 0) { if (this.level >= this.rounds) { this.end(true); return; } this.sfx('win'); this.refill = []; this.trans = 1.4; }
      return;
    }
    this.extra = this.feast ? 'CLEAN UP! ' + Math.max(0, Math.ceil(this.time)) : 'EATEN ' + pct + '/' + Math.round(this.goal() * 100) + '%  TIME ' + Math.max(0, Math.ceil(this.time));
    this.giftT -= dt;
    if (this.giftT <= 0 && !this.feast) { this.giftT = 20; const it = this.put('star', 1, 1.6); it.gift = true; it.walk = false; }
    const left = this.items.some((it) => !it.gift);
    if (!this.feast && this.eaten >= this.total * this.goal()) {
      this.feast = 1; this.time = left ? FEAST : 0; this.sfx('win'); this.add(20 * this.level);
      this.say('PLACE EATEN! CLEAN UP!', 1.4);
    }
    if (this.feast && !left) { this.add(50); if (this.lives < this.diff.lives) this.lives++; this.sfx('extra'); this.say('EVERY CRUMB! EXTRA TIME', 1.4); this.trans = 1.4; return; }
    if (this.time <= 0) {
      if (this.feast) { this.trans = 1.4; return; }
      if (this.lives > 0) { this.lives--; this.time = this.extraTime(); this.sfx('warn'); this.say('EXTRA TIME! ' + this.extraTime() + ' SECONDS', 1.6); } else this.end(false);
    }
  }
  move(p, dt) {
    if (p.grow > 0) p.grow -= dt;
    if (p.comboT > 0) p.comboT -= dt;
    if (p.dead || p.out) return;
    if (p.flat > 0) { p.flat -= dt; p.vx = p.vy = 0; if (p.flat <= 0) p.inv = 2; return; }
    let x = p.input.x || 0, y = p.input.y || 0;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    if (p.full > 0) p.full -= dt;
    const v = (122 - p.size * 4) * (p.full > 0 ? 0.45 : 1), k = Math.min(1, dt * 11);
    p.vx += (x * v - p.vx) * k; p.vy += (y * v - p.vy) * k;
    const r = this.radius(p) * 0.85 - 4;
    p.x = clamp(p.x + p.vx * dt, X0 + r, X1 - r); p.y = clamp(p.y + p.vy * dt, Y0 + r - 8, Y1 - r);
    if (m > 0.2) p.look = Math.atan2(y, x);
  }
  // Two holes never sit exactly on one spot: the overlap that joins them stops at half a hole.
  apart(dt) {
    for (const a of this.players) for (const b of this.players) {
      if (a.i >= b.i || this.busy(a) || this.busy(b)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.1, min = (this.radius(a) + this.radius(b)) * 0.55;
      if (d >= min) continue;
      const k = Math.min(1, dt * 14) * (min - d) / 2, ux = d > 0.5 ? dx / d : Math.cos(a.i + 1), uy = d > 0.5 ? dy / d : Math.sin(a.i + 1);
      a.x = clamp(a.x - ux * k, X0, X1); a.y = clamp(a.y - uy * k, Y0, Y1); b.x = clamp(b.x + ux * k, X0, X1); b.y = clamp(b.y + uy * k, Y0, Y1);
    }
  }
  things(dt) {
    for (const it of this.items) {
      if (it.air > 0) { it.air -= dt; continue; }
      if (it.wob > 0) it.wob -= dt;
      let near = null, nd = 1e9;
      for (const p of this.players) {
        if (this.busy(p)) continue;
        const d = Math.hypot(p.x - it.x, p.y - it.y);
        if (d < nd) { nd = d; near = p; }
        const R = Math.max(this.radius(p), p.team.length > 1 && it.c > p.size ? p.reach * 0.8 : 0);
        if (it.c <= p.bite) {
          if (d < R * 0.74) { this.swallow(it, p); break; }
          // things at the rim lean in and slide toward the hole
          if (d < R * 1.25) { const k = (46 * dt) / Math.max(d, 1); it.x += (p.x - it.x) * k; it.y += (p.y - it.y) * k; it.wob = 0.1; }
        } else if (d < this.radius(p) + 4) {
          if (!(it.wob > 0)) this.sfx('bounce', 0.5);
          it.wob = 0.35; it.need = 1.2;
        }
      }
      if (it.need > 0) it.need -= dt;
      if (it.gone || !it.walk) continue;
      // little ones wander, and trot away from a hole that comes close
      it.turn -= dt;
      if (it.turn <= 0) { it.turn = 1 + this.r() * 2.5; it.a = this.r() * 6.28; it.stop = this.r() < 0.35; }
      let v = it.stop ? 0 : 9, a = it.a;
      if (near && nd < this.radius(near) + 42 && !(near.inv > 0)) { a = Math.atan2(it.y - near.y, it.x - near.x); v = (this.diff.assist ? 14 : 24) * this.diff.speed; }
      const h = HALF[it.c];
      const nx = it.x + Math.cos(a) * v * dt, ny = it.y + Math.sin(a) * v * dt;
      if (nx < X0 + h || nx > X1 - h || ny < Y0 + h || ny > Y1 - h) it.a += 2.4;
      it.x = clamp(nx, X0 + h, X1 - h); it.y = clamp(ny, Y0 + h, Y1 - h);
      if (v > 0 && Math.abs(Math.cos(a)) > 0.3) it.flip = Math.cos(a) < 0;
      it.step = (it.step || 0) + v * dt;
    }
    this.items = this.items.filter((it) => !it.gone);
  }
  // Versus: a bigger hole swallows a smaller rival whose middle it covers.
  biteRivals() {
    for (const a of this.players) for (const b of this.players) {
      if (a === b || this.busy(a) || this.busy(b) || b.inv > 0 || a.size <= b.size) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) > this.radius(a) * 0.62) continue;
      const m = 6 + b.size * 4;
      this.add(m, a); this.feed(a, m / 2); this.shrink(b);
      this.kill(b, { force: true });
      this.say('P' + (a.i + 1) + ' SWALLOWED P' + (b.i + 1) + '!', 1);
    }
  }
  spawn(p) {
    // back in the corner furthest from everyone
    let best = [90, 90], bd = -1;
    for (const c of [[70, 80], [570, 80], [70, 310], [570, 310], [320, 190]]) {
      const d = Math.min(...this.players.filter((q) => q !== p && !q.dead).map((q) => Math.hypot(q.x - c[0], q.y - c[1])), 999);
      if (d > bd) { bd = d; best = c; }
    }
    p.x = best[0]; p.y = best[1]; p.vx = p.vy = 0;
  }

  // ---------- the road roller ----------
  rollerWait() {
    const from = this.diff.assist ? 3 : this.diff.speed > 1 ? 1 : 2;
    if (this.level < from) return Infinity;
    return (12 - Math.min(5, this.level)) / this.diff.density + this.r() * 3;
  }
  rollerStep(dt) {
    this.rollT -= dt;
    if (this.rollT <= 0) {
      this.rollT = this.rollerWait();
      const left = this.r() < 0.5, busy = this.rollers.map((q) => q.y);
      let y = this.r.range(Y0 + 24, Y1 - 24);
      for (let k = 0; k < 6 && busy.some((b) => Math.abs(b - y) < 60); k++) y = this.r.range(Y0 + 24, Y1 - 24);
      this.rollers.push({ x: left ? -40 : 680, y, dir: left ? 1 : -1, warn: this.diff.assist ? 2.2 : 1.6, turn: 0 });
      this.sfx('warn');
    }
    for (const q of this.rollers) {
      if (q.warn > 0) { q.warn -= dt; continue; }
      q.x += q.dir * 62 * this.diff.speed * dt; q.turn += dt * 5;
      for (const p of this.players) {
        if (this.busy(p)) continue;
        const dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y);
        // the very biggest holes swallow it
        if (p.bite >= 6 && Math.hypot(dx, dy) < p.reach * 0.7) {
          q.gone = true; this.falling.push({ roller: true, dir: q.dir, by: p, t: 0, x0: q.x, y0: q.y, c: 5 });
          this.add(60, p); this.sfx('boom'); this.shake = 0.25; this.say('YOU ATE THE ROLLER! +60', 1.4);
          break;
        }
        if (!(p.inv > 0) && dx < 20 + this.radius(p) * 0.35 && dy < 15 + this.radius(p) * 0.35) {
          this.shrink(p); p.flat = this.diff.assist ? 1 : 1.5; p.combo = 0;
          this.sfx('hit'); this.shake = 0.2; this.say('P' + (p.i + 1) + ' FLATTENED!', 0.9);
        }
      }
    }
    this.rollers = this.rollers.filter((q) => !q.gone && q.x > -60 && q.x < 700);
  }

  // ---------- drawing ----------
  colours() {
    const P = this.pal;
    if (this.C && this.C.P === P) return this.C;
    const dark = P.mode === 'dark', white = dark ? mix(P.fg, '#ffffff', 0.6) : mix(P.bg, '#ffffff', 0.75), black = dark ? mix(P.bg, '#000000', 0.55) : mix(P.fg, '#000000', 0.3);
    this.C = {
      P, dark, black, white,
      map: {
        outline: black, r: P.red, o: P.orange, y: P.yellow, g: P.green, c: P.cyan, b: P.blue, p: P.purple, k: P.pink, w: white, d: black,
        n: mix(P.orange, '#000000', 0.45), s: mix(P.dim, white, 0.35), e: mix(P.orange, white, 0.6),
      },
      hole: mix(P.bg, '#000000', dark ? 0.7 : 0.88), hole2: mix(dark ? P.bg : P.fg, '#000000', 0.35), foe: foe(P, ['purple', 'pink']),
    };
    return this.C;
  }
  drawGround(g, C) {
    const P = this.pal, k = this.place().ground, soft = (c, t) => mix(P.bg, c, t), top = this.TOP, h = 338;
    if (k === 'cloth') {
      g.rect(0, top, 640, h, soft(P.land || P.green, C.dark ? 0.35 : 0.5));
      const a = soft(P.red, C.dark ? 0.2 : 0.22), b = soft(P.fg, C.dark ? 0.12 : 0.02), c = soft(P.red, C.dark ? 0.32 : 0.36);
      g.rect(18, 34, 604, 316, b);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 15; x++) if (x % 2 || y % 2) g.rect(20 + x * 40, 36 + y * 39, 40, 39, x % 2 && y % 2 ? c : a);
      g.frame(18, 34, 604, 316, soft(P.red, 0.5), 2);
    } else if (k === 'field') {
      g.rect(0, top, 640, h, soft(P.land || P.green, C.dark ? 0.38 : 0.6));
      const f = soft(P.land || P.green, C.dark ? 0.5 : 0.75), n = soft(C.map.n, C.dark ? 0.3 : 0.35);
      for (let y = 0; y < 17; y++) g.rect(0, top + y * 20, 640, 10, f);
      g.rect(0, 178, 640, 22, n); for (let x = 0; x < 16; x++) g.rect(x * 40 + 6, 188, 18, 2, f);
      for (let x = 0; x < 640; x += 32) { g.rect(x, 26, 4, 12, C.map.n); g.rect(x, 30, 32, 2, C.map.n); }
    } else if (k === 'sand') {
      const s = soft(P.yellow, C.dark ? 0.22 : 0.3), w = P.water ? mix(P.water, P.cyan, C.dark ? 0.25 : 0.1) : soft(P.cyan, 0.4);
      g.rect(0, top, 640, h, s);
      for (let i = 0; i < 60; i++) g.rect((i * 97) % 640, 60 + ((i * 53) % 296), 3, 1.5, soft(P.orange, C.dark ? 0.35 : 0.4));
      const sway = Math.sin(this.t * 1.2) * 4;
      g.rect(0, top, 640, 18 + sway, w);
      for (let x = 0; x < 640; x += 20) g.rect(x, top + 15 + sway + Math.sin(x * 0.05 + this.t * 2) * 2, 20, 3, soft(P.fg, C.dark ? 0.6 : 0.05));
    } else if (k === 'street') {
      g.rect(0, top, 640, h, soft(P.land || P.green, C.dark ? 0.3 : 0.5));
      const road = soft(P.dim, C.dark ? 0.24 : 0.3), walk = soft(P.dim, C.dark ? 0.42 : 0.16), line = soft(P.yellow, 0.6);
      g.rect(0, 158, 640, 76, walk); g.rect(0, 166, 640, 60, road); g.rect(272, top, 76, h, walk); g.rect(280, top, 60, h, road); g.rect(0, 166, 640, 60, road);
      for (let x = 8; x < 640; x += 36) if (x < 262 || x > 344) g.rect(x, 195, 18, 2, line);
      for (let y = 34; y < 360; y += 30) if (y < 150 || y > 232) g.rect(309, y, 2, 14, line);
    } else {
      g.rect(0, top, 640, h, soft(P.dim, C.dark ? 0.2 : 0.22));
      for (let i = 0; i < 22; i++) { const x = (i * 173) % 640, y = 40 + ((i * 97) % 310), r = 5 + (i % 5) * 4; g.circle(x, y, r, soft(P.dim, C.dark ? 0.3 : 0.32)); g.circle(x + r * 0.15, y + r * 0.15, r * 0.75, soft(P.dim, C.dark ? 0.14 : 0.16)); }
      g.frame(214, 120, 212, 140, soft(P.yellow, 0.35), 2); g.frame(222, 128, 196, 124, soft(P.yellow, 0.25), 1);
    }
  }
  // One pothole: a rim in the player's colour, a dark pit with a lit edge, and two eyes that look where it goes.
  // joined: part of a bigger hole (see drawJoined), so only the pit and the eyes are drawn.
  drawHole(g, p, C, joined = false) {
    const r = this.radius(p) * (p.grow > 0 ? 1 + Math.sin(p.grow * 20) * 0.08 : 1), P = this.pal, c2 = g.ctx;
    if (p.flat > 0) {
      c2.fillStyle = p.color; c2.beginPath(); c2.ellipse(p.x, p.y, r * 1.25, r * 0.28, 0, 0, 7); c2.fill();
      g.text('x x', p.x, p.y - 6, { size: 10, color: C.black, align: 'center', bold: true });
      for (let k = 0; k < 3; k++) { const a = this.t * 5 + k * 2.1; g.rect(p.x + Math.cos(a) * r - 1.5, p.y - 12 + Math.sin(a) * 4, 3, 3, P.yellow); }
      return;
    }
    if (this.hidden(p) && p.inv < 1.2) g.alpha(0.55);
    if (!joined) { g.glow(p.color, 8); g.circle(p.x, p.y, r + 2.5, p.color); g.noGlow(); g.circle(p.x, p.y, r, C.hole); }
    if (!joined) { c2.fillStyle = C.hole2; c2.beginPath(); c2.arc(p.x, p.y, r, Math.PI * 0.05, Math.PI * 0.95); c2.arc(p.x, p.y - r * 0.28, r * 0.96, Math.PI * 0.9, Math.PI * 0.1, true); c2.closePath(); c2.fill(); }
    // eyes
    const e = Math.max(2.4, r * 0.2), ex = Math.cos(p.look) * r * 0.16, ey = Math.sin(p.look) * r * 0.14 - r * 0.18, blink = (this.t + p.i * 1.3) % 3.4 < 0.12;
    for (const s of [-1, 1]) {
      const x = p.x + s * r * 0.34 + ex, y = p.y + ey;
      if (blink) { g.rect(x - e, y - 0.7, e * 2, 1.4, C.white); continue; }
      g.circle(x, y, e, C.white); g.circle(x + Math.cos(p.look) * e * 0.45, y + Math.sin(p.look) * e * 0.45, e * 0.5, C.black);
    }
    g.alpha(1);
  }
  // Joined holes: one long pit with a bright rim, each end edged in its player's colour.
  drawJoined(g, team, C) {
    const pairs = [];
    for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) if (Math.hypot(team[i].x - team[j].x, team[i].y - team[j].y) < this.radius(team[i]) + this.radius(team[j])) pairs.push([team[i], team[j]]);
    const shape = (k, col) => {
      for (const [a, b] of pairs) {
        const ra = this.radius(a) + k, rb = this.radius(b) + k, t = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2, cx = Math.cos(t), cy = Math.sin(t);
        g.poly([a.x + cx * ra, a.y + cy * ra, b.x + cx * rb, b.y + cy * rb, b.x - cx * rb, b.y - cy * rb, a.x - cx * ra, a.y - cy * ra], col);
      }
      for (const p of team) g.circle(p.x, p.y, this.radius(p) + k, col);
    };
    g.glow(this.pal.yellow, 12); shape(5, this.pal.yellow); g.noGlow();
    for (const p of team) g.circle(p.x, p.y, this.radius(p) + 5, p.color);
    shape(1.5, C.hole);
    for (const p of team) this.drawHole(g, p, C, true);
  }
  drawThing(g, it, C, x, y, s = 1, tilt = 0) {
    const px = PX[it.c] * s, rows = S[it.kind];
    if (tilt) { g.save(); g.translate(x, y); g.rotate(tilt); g.pix(rows, 0, 0, px, C.map, { flip: it.flip }); g.restore(); }
    else g.pix(rows, x, y, px, C.map, { flip: it.flip });
  }
  draw(g) {
    const P = this.pal, C = this.colours();
    this.drawGround(g, C);
    const teams = new Set(this.players.filter((p) => p.team && p.team.length > 1 && !this.busy(p)).map((p) => p.team));
    for (const p of this.players) if (!p.dead && !p.out) this.drawHole(g, p, C);
    for (const t of teams) this.drawJoined(g, t, C);
    // things dropping in
    for (const f of this.falling) {
      const k = Math.min(1, f.t * 1.5), x = f.x0 + (f.by.x - f.x0) * k, y = f.y0 + (f.by.y - f.y0) * k, s = 1 - f.t * 0.8;
      g.alpha(1 - f.t * f.t);
      if (f.roller) { g.save(); g.translate(x, y); g.rotate(f.t * 5); g.scale(s); this.drawRoller(g, { x: 0, y: 0, dir: f.dir, turn: 0 }, C); g.restore(); }
      else this.drawThing(g, f, C, x, y, s, f.t * 5 * (f.flip ? -1 : 1));
      g.alpha(1);
    }
    for (const it of [...this.items].sort((a, b) => a.y + HALF[a.c] - b.y - HALF[b.c])) {
      if (it.air > 0) {
        const up = it.air * 90;
        g.alpha(0.3); g.circle(it.x, it.y + 4, 5, C.black); g.alpha(1);
        this.drawThing(g, it, C, it.x, it.y - up);
        g.poly([it.x - 9, it.y - up - 10, it.x - 6, it.y - up - 16, it.x + 6, it.y - up - 16, it.x + 9, it.y - up - 10], P.pink);
        continue;
      }
      const hop = it.walk && it.step ? Math.abs(Math.sin(it.step * 0.55)) * 1.5 : 0;
      if (it.gift) { g.glow(P.yellow, 10); g.ring(it.x, it.y, 10 + Math.sin(this.t * 6) * 2, P.yellow, 1.5); g.noGlow(); g.text('+5', it.x, it.y - 22, { size: 9, color: P.fg, align: 'center', bold: true }); }
      this.drawThing(g, it, C, it.x, it.y - hop, 1, it.wob > 0 ? Math.sin(this.t * 34) * 0.09 : 0);
    }
    for (const it of this.items) if (it.need > 0) {
      const y = it.y - S[it.kind].length * PX[it.c] / 2 - 14, w = 42;
      g.alpha(0.85); g.rect(it.x - w / 2, y - 2, w, 12, C.black); g.alpha(1);
      g.text('SIZE ' + it.c, it.x, y, { size: 9, color: C.white, align: 'center', bold: true });
    }
    for (const q of this.rollers) {
      if (q.warn > 0) {
        if (Math.floor(q.warn * 6) % 2 === 0) { const x = q.dir > 0 ? 6 : 634, d = q.dir; g.poly([x, q.y - 10, x + d * 14, q.y, x, q.y + 10], C.foe); g.poly([x + d * 14, q.y - 10, x + d * 28, q.y, x + d * 14, q.y + 10], C.foe); }
      } else this.drawRoller(g, q, C);
    }
    // a size badge under each hole: how far to the next size
    for (const p of this.players) if (!p.dead && !p.out && !(p.flat > 0)) {
      const r = this.radius(p), k = this.need(), y = Math.min(350, p.y + r + 6);
      const f = p.size >= 6 ? 1 : clamp((p.mass - GROW[p.size - 1] * k) / ((GROW[p.size] - GROW[p.size - 1]) * k), 0, 1);
      g.rect(p.x - 13, y, 26, 5, C.black); g.rect(p.x - 12, y + 1, 24 * f, 3, p.color);
      const big = p.team && p.team.length > 1 && p.bite > p.size;
      g.text(String(big ? p.bite : p.size), p.x - 20, y - 3, { size: 10, color: big ? P.yellow : p.color, align: 'center', bold: true });
    }
    if (this.trans > 0) this.drawIris(g, C);
  }
  // Between places the picture drops into a hole: an iris closes on the biggest hole and opens again.
  drawIris(g, C) {
    const c2 = g.ctx, k = Math.abs(this.trans - 0.7) / 0.7, p = [...this.players].sort((a, b) => b.size - a.size)[0], r = 30 + k * k * 700;
    c2.fillStyle = C.hole; c2.beginPath(); c2.rect(0, this.TOP, 640, 338); c2.arc(p.x, p.y, k < 0.04 ? 0 : r, 0, Math.PI * 2, true); c2.fill();
  }
  drawRoller(g, q, C) {
    const P = this.pal, d = q.dir, x = q.x, y = q.y, f = C.foe, lo = mix(f, '#000000', 0.4);
    g.rect(x - 24, y - 15, 48, 30, C.black);
    g.rect(x - 22, y - 13, 44, 26, f);
    g.rect(d > 0 ? x - 18 : x - 2, y - 9, 20, 18, lo); g.rect(d > 0 ? x - 15 : x + 1, y - 6, 14, 12, C.white);
    for (let k = 0; k < 4; k++) g.rect(x + d * 6 - (d > 0 ? 0 : 3), y - 12 + k * 7, 3, 4, P.yellow);
    // the drum, its ribs rolling
    const dx = d > 0 ? x + 12 : x - 26;
    g.rect(dx, y - 18, 14, 36, C.black); g.rect(dx + 1, y - 17, 12, 34, mix(P.dim, C.white, 0.4));
    for (let k = 0; k < 3; k++) { const o = ((q.turn * 3 + k * 4) % 12 + 12) % 12; g.rect(dx + 1 + (d > 0 ? 12 - o : o) * 0.95, y - 17, 1.4, 34, C.black); }
  }
}

// ---------- computer players ----------

const def = {
  id: 'pothole-party',
  title: 'Pothole Party',
  genre: 'Swallow and grow',
  blurb: 'You are a hungry pothole. Swallow the crumbs, grow, then swallow the cakes, the teapot and in the end the whole picnic, farm, beach and town. Overlap with a team-mate to make one bigger hole.',
  controls: 'Stick/arrows: slide around.  You swallow anything your size or smaller.  Overlap a team-mate to swallow bigger things together.  Keep off the road roller.',
  versus: 'Three places of 45 seconds. Bigger things score more, and a bigger hole swallows a smaller one. Most points wins.',
  versusShort: 'Eat the most in three places, rivals included.',
  versusName: 'Biggest eater',
  turns: true,
  icon: ['..XXXX..', '.X....X.', 'X.oo.o.X', 'X......X', 'X......X', 'X......X', '.X....X.', '..XXXX..'],
  // Bot: go for the best mouthful near it that no team-mate is closer to, keep clear of the roller, and
  // when nothing is small enough meet the others at a big thing and swallow it together. In versus it
  // hunts smaller rivals nearby and keeps away from bigger ones.
  bot(g, p, m, s) {
    if (p.flat > 0 || g.trans > 0) return {};
    const R = g.radius(p);
    let ax = 0, ay = 0;
    for (const q of g.rollers) {
      const ahead = (p.x - q.x) * q.dir, dy = p.y - q.y;
      if (p.bite >= 6 || ahead < -30 || ahead > 70 + 120 * s || Math.abs(dy) > 26 + R) continue;
      ay += (dy >= 0 ? 1 : -1) * (p.y > Y1 - 40 ? -1 : p.y < Y0 + 40 ? 1 : 1) * 1.5;
    }
    const others = g.players.filter((q) => q !== p && !g.busy(q));
    if (g.versus) for (const q of others) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (q.size > p.size && d < g.radius(q) + 45 + 40 * s) { ax += ((p.x - q.x) / d) * 1.6; ay += ((p.y - q.y) / d) * 1.6; }
    }
    if (ax || ay) { const n = Math.hypot(ax, ay); m.tg = null; return { x: ax / n, y: ay / n }; }
    if (g.versus && s > 0.4) {
      const prey = others.filter((q) => q.size < p.size && !(q.inv > 0)).map((q) => [q, Math.hypot(q.x - p.x, q.y - p.y)]).sort((a, b) => a[1] - b[1])[0];
      if (prey && prey[1] < 60 + 90 * s) return { x: (prey[0].x - p.x) / prey[1], y: (prey[0].y - p.y) / prey[1] };
    }
    const ok = (it) => !it.gone && it.c <= p.size && it.air < 0.6;
    if (!m.tg || !ok(m.tg) || g.t > m.until) {
      let best = null, bv = 0;
      for (const it of g.items) {
        if (!ok(it)) continue;
        const d = Math.hypot(it.x - p.x, it.y - p.y);
        let v = (it.gift ? 9 : MASS[it.c]) ** 0.6 / (d + 26);
        for (const q of others) {
          if (q.tgt === it) v *= 0.25;
          if (!g.versus && Math.hypot(it.x - q.x, it.y - q.y) < d * (q.bot ? 1 : 1.3)) v *= 0.45;
        }
        v *= 1 + (m.rnd() - 0.5) * (1.2 - s);
        if (v > bv) { bv = v; best = it; }
      }
      m.tg = best; m.until = g.t + 1.6 + m.rnd();
    }
    p.tgt = m.tg;
    let t = m.tg;
    m.meet = false;
    if (!t && !g.versus && others.length) {
      // nothing small enough left for me: everyone meets at the big thing nearest the team
      const cx = g.players.reduce((a, q) => a + q.x, 0) / g.n, cy = g.players.reduce((a, q) => a + q.y, 0) / g.n;
      t = g.items.filter((it) => !(it.air > 0)).sort((a, b) => (a.c - b.c) * 300 + Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
      m.meet = !!t;
    }
    if (!t) return {};
    let dx = t.x - p.x, dy = t.y - p.y;
    if (m.meet) { const a = p.i * 1.57; dx += Math.cos(a) * R * 0.3; dy += Math.sin(a) * R * 0.3; }
    const d = Math.hypot(dx, dy);
    if (d < 3) return {};
    let x = dx / d, y = dy / d;
    // team-mates give each other room while they eat alone
    if (!m.meet && !g.versus) for (const q of others) { const ex = p.x - q.x, ey = p.y - q.y, e = Math.hypot(ex, ey) || 1, w = R + g.radius(q) + 10; if (e < w && (q.i < p.i || !q.bot)) { x += (ex / e) * 0.9 * (1 - e / w + 0.3); y += (ey / e) * 0.9 * (1 - e / w + 0.3); } }
    const k = Math.min(1, d / 14) * (0.62 + 0.38 * s) / Math.max(1, Math.hypot(x, y));
    return { x: x * k, y: y * k };
  },
  Game: PotholeParty,
};
PotholeParty.bot = def.bot; // (the how-to clips drive players with it)
export default def;
