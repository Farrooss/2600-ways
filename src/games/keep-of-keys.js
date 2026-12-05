// Keep of Keys — find the keys, slay or dodge the dragons, carry the grail home. GPL-3.0-or-later.
import { Game } from '../game.js';
import { clamp, rng } from '../util.js';

const TS = 32, TW = 20, TH = 10, OY = 34;
const DRAGON = [
  '..XX....',
  '.XoXX...',
  '.XXXX...',
  '..XX.XX.',
  '..XXXXXX',
  '..XXXX..',
  '.XX..XX.',
];
const DRAGON2 = [...DRAGON.slice(0, 3), '..XX.X.X', '..XXXXX.', '..XXXX..', '..XXXX..']; // wings up, legs together

export class KeepGame extends Game {
  constructor(s, variant = 1) {
    super(s);
    this.variant = variant;
    this.levelLabel = 'ROOM';
    this.showLevelAsRoom = true;
    this.items = [];
    this.dragons = [];
    this.gates = {};
    this.time = 0;
    this.build();
    this.enterRoom(this.startRoom, null);
    this.players.forEach((p) => this.spawn(p, true));
  }

  // ----- world -----
  build() {
    const v = this.variant;
    const G = v === 1 ? 3 : 4;
    this.G = G;
    this.rooms = {};
    const wr = rng(this.r.int(1, 1e9));
    this.goldRoom = `r_1_${G - 1}`;
    this.blackRoom = `r_${G - 1}_0`;
    this.whiteRoom = v === 2 ? 'r_0_0' : null;
    this.startRoom = this.goldRoom;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const id = `r_${x}_${y}`;
      const ex = {};
      if (x > 0) ex.w = `r_${x - 1}_${y}`;
      if (x < G - 1) ex.e = `r_${x + 1}_${y}`;
      if (y > 0) ex.n = `r_${x}_${y - 1}`;
      if (y < G - 1) ex.s = `r_${x}_${y + 1}`;
      this.rooms[id] = { id, ex, castle: null, dark: v === 2 && y > 0 && wr() < 0.5 };
    }
    const addCastle = (id, color, inside, keyName) => {
      const room = this.rooms[id];
      if (room.ex.n) { const up = this.rooms[room.ex.n]; delete up.ex.s; }
      room.ex.n = inside;
      room.castle = { color, key: keyName };
      this.gates[id] = false;
      this.rooms[inside] = { id: inside, ex: { s: id }, inside: true, color, castle: null };
    };
    addCastle(this.goldRoom, 'yellow', 'goldIn', 'gold');
    addCastle(this.blackRoom, 'fg', 'blackIn', 'black');
    if (this.whiteRoom) addCastle(this.whiteRoom, 'cyan', 'whiteIn', 'white');
    for (const id of Object.keys(this.rooms)) this.rooms[id].tiles = this.makeTiles(this.rooms[id], wr);
    // items: [name, room]
    const pickRoom = (not) => {
      const ids = Object.keys(this.rooms).filter((k) => k.startsWith('r_') && !not.includes(k));
      return wr.pick(ids);
    };
    if (v === 1) {
      this.placeItem('sword', pickRoom([this.goldRoom]));
      this.placeItem('black', pickRoom([this.goldRoom, this.blackRoom]));
      this.placeItem('gold', pickRoom([this.goldRoom]));
      this.placeItem('grail', 'blackIn');
    } else {
      this.placeItem('sword', pickRoom([this.goldRoom]));
      this.placeItem('white', pickRoom([this.goldRoom, this.whiteRoom]));
      this.placeItem('black', 'whiteIn');
      this.placeItem('gold', pickRoom([this.goldRoom, this.blackRoom]));
      this.placeItem('grail', 'blackIn');
      this.placeItem('bridge', pickRoom([]));
    }
    const dcols = ['green', 'yellow', 'red', 'purple'];
    const nd = Math.max(1, Math.round((v === 1 ? 2 : 3) * this.diff.density));
    for (let i = 0; i < nd; i++) {
      const room = i === 0 ? this.blackRoom : pickRoom([this.goldRoom]);
      this.dragons.push({ room, x: 320 + wr.range(-150, 150), y: 200, home: room, color: dcols[i % 4], speed: (55 + i * 18) * this.diff.speed, alive: true, bite: 0 });
    }
    this.goal = 'goldIn';
  }
  placeItem(name, room) {
    const t = this.rooms[room].tiles;
    let x, y, k = 0;
    do { x = 2 + Math.floor(this.r() * (TW - 4)); y = 2 + Math.floor(this.r() * (TH - 4)); k++; } while (t[y][x] && k < 200);
    this.items.push({ name, room, x: x * TS + 16, y: OY + y * TS + 16, holder: null });
  }
  makeTiles(room, wr) {
    const t = [];
    for (let y = 0; y < TH; y++) t.push(new Array(TW).fill(0));
    for (let x = 0; x < TW; x++) { t[0][x] = 1; t[TH - 1][x] = 1; }
    for (let y = 0; y < TH; y++) { t[y][0] = 1; t[y][TW - 1] = 1; }
    const ex = room.ex;
    if (ex.n && !room.castle) for (let x = 8; x < 12; x++) t[0][x] = 0;
    if (ex.s) for (let x = room.inside ? 9 : 8; x < (room.inside ? 11 : 12); x++) t[TH - 1][x] = 0;
    if (ex.w) for (let y = 4; y < 7; y++) t[y][0] = 0;
    if (ex.e) for (let y = 4; y < 7; y++) t[y][TW - 1] = 0;
    if (room.castle) {
      for (let y = 0; y < 4; y++) for (let x = 5; x < 15; x++) t[y][x] = 1;
      for (let y = 0; y < 3; y++) for (let x = 9; x < 11; x++) t[y][x] = 0;
      t[3][9] = 2; t[3][10] = 2; // gate
    } else if (!room.inside) {
      const n = wr.int(2, 5);
      for (let i = 0; i < n; i++) {
        const w = wr.int(1, 3), h = wr.int(1, 2);
        const x0 = wr.int(2, TW - 3 - w), y0 = wr.int(2, TH - 3 - h);
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
          const cross = (x >= 7 && x <= 12) || (y >= 3 && y <= 6);
          if (!cross) t[y][x] = 1;
        }
      }
    } else {
      for (const [x, y] of [[4, 3], [15, 3], [4, 6], [15, 6]]) t[y][x] = 1;
    }
    return t;
  }

  // ----- rooms -----
  enterRoom(id, from) {
    this.room = id;
    const r = this.rooms[id];
    this.level = id.startsWith('r_') ? id.slice(2).replace('_', '-') : id === 'goldIn' ? 'GOLD KEEP' : id === 'blackIn' ? 'BLACK KEEP' : 'WHITE KEEP';
    if (r.castle && this.gates[id]) { r.tiles[3][9] = 0; r.tiles[3][10] = 0; }
    if (id === this.goal) {
      const grail = this.items.find((i) => i.name === 'grail');
      if (grail && (grail.room === id || (grail.holder && !grail.holder.dead))) this.win();
    }
  }
  win() {
    if (this.over) return;
    this.add(5000 + Math.max(0, 600 - Math.floor(this.time)) * 10);
    this.end(true);
  }
  spawn(p, fresh = false) {
    const lead = !fresh && this.players.find((q) => q !== p && !q.dead);
    if (lead) { p.x = lead.x; p.y = lead.y; }
    else { p.x = 320 + (p.i - (this.n - 1) / 2) * 24; p.y = OY + 6.5 * TS; }
    p.face = 1;
    p.dropT = 0;
  }
  solid(x, y) {
    const tx = Math.floor(x / TS), ty = Math.floor((y - OY) / TS);
    if (tx < 0 || tx >= TW || ty < 0 || ty >= TH) return 0;
    return this.rooms[this.room].tiles[ty][tx];
  }
  hits(x, y, h = 6) {
    return [[x - h, y - h], [x + h, y - h], [x - h, y + h], [x + h, y + h]].some(([a, b]) => this.solid(a, b));
  }
  heldBy(p) { return this.items.find((i) => i.holder === p); }
  update(dt) {
    if (this.over) return;
    this.time += dt;
    let exit = null;
    for (const p of this.players) {
      if (p.dead) continue;
      const inp = p.input;
      const sp = 130 * dt;
      if (inp.x) p.face = Math.sign(inp.x);
      const nx = p.x + inp.x * sp, ny = p.y + inp.y * sp;
      if (!this.hits(nx, p.y)) p.x = nx;
      if (!this.hits(p.x, ny)) p.y = ny;
      // gate opens with the right key
      const room = this.rooms[this.room];
      const held = this.heldBy(p);
      if (room.castle && !this.gates[this.room] && held && held.name === room.castle.key && Math.abs(p.x - 320) < 60 && p.y < OY + 5.5 * TS) {
        this.gates[this.room] = true;
        room.tiles[3][9] = 0; room.tiles[3][10] = 0;
        this.sfx('power'); this.say('THE GATE OPENS', 1.2); this.add(500);
      }
      // the bridge item lets you walk through one wall
      if (held && held.name === 'bridge' && inp.a) {
        const bx = p.x + p.face * 20;
        if (!this.hits(bx + p.face * 20, p.y)) { p.x = bx + p.face * 20; held.cool = 0.4; }
      }
      p.dropT -= dt;
      if (inp.bp && held) { held.holder = null; held.room = this.room; held.x = p.x + p.face * 18; held.y = p.y; p.dropT = 0.6; this.sfx('back'); }
      if (!this.heldBy(p) && p.dropT <= 0) {
        for (const it of this.items) {
          if (!it.holder && it.room === this.room && Math.abs(it.x - p.x) < 16 && Math.abs(it.y - p.y) < 16) {
            it.holder = p; this.sfx('pick'); this.add(50); break;
          }
        }
      }
      if (p.y < OY - 4) exit = 'n';
      else if (p.y > OY + TH * TS + 4) exit = 's';
      else if (p.x < -4) exit = 'w';
      else if (p.x > 644) exit = 'e';
    }
    for (const it of this.items) if (it.holder) {
      const p = it.holder;
      if (p.dead) { it.holder = null; it.room = this.room; it.x = p.x; it.y = p.y; continue; }
      it.x = p.x + p.face * 16; it.y = p.y; it.room = this.room;
    }
    if (exit) this.changeRoom(exit);
    // dragons
    for (const d of this.dragons) {
      if (!d.alive || d.room !== this.room) continue;
      if (d.bite > 0) { d.bite -= dt; continue; }
      let tgt = null, bd = 1e9;
      for (const p of this.alive()) { const k = Math.hypot(p.x - d.x, p.y - d.y); if (k < bd) { bd = k; tgt = p; } }
      if (!tgt) continue;
      const sword = this.items.find((i) => i.name === 'sword' && i.room === this.room);
      let ax = tgt.x - d.x, ay = tgt.y - d.y;
      if (this.diff.assist && sword && Math.hypot(sword.x - d.x, sword.y - d.y) < 70) { ax = d.x - sword.x; ay = d.y - sword.y; }
      const m = Math.hypot(ax, ay) || 1;
      const nx = d.x + (ax / m) * d.speed * dt, ny = d.y + (ay / m) * d.speed * dt;
      if (!this.hits(nx, d.y, 10)) d.x = nx;
      if (!this.hits(d.x, ny, 10)) d.y = ny;
      d.face = Math.sign(ax) || 1;
      if (sword && Math.hypot(sword.x - d.x, sword.y - d.y) < 22) {
        d.alive = false; this.add(1000); this.burst(d.x, d.y, this.pal[d.color], 30); this.sfx('boom'); continue;
      }
      if (bd < 18 && this.kill(tgt)) { d.bite = 1.5; this.sfx('hit', 0.5); }
    }
    this.extra = this.items.filter((i) => i.holder).map((i) => i.name.toUpperCase()).join(' · ');
  }
  changeRoom(dir) {
    const r = this.rooms[this.room];
    const to = r.ex[dir];
    if (!to) {
      for (const p of this.players) { p.x = clamp(p.x, 8, 632); p.y = clamp(p.y, OY + 8, OY + TH * TS - 8); }
      return;
    }
    const fromCastleInside = r.inside;
    this.enterRoom(to, this.room);
    if (this.over) return;
    const target = this.rooms[to];
    for (const p of this.players) {
      if (p.dead) continue;
      if (dir === 'n') { p.y = OY + TH * TS - 14; p.x = target.inside ? 320 + (p.i - 1.5) * 8 : clamp(p.x, 8.5 * TS, 11.5 * TS); }
      if (dir === 's') {
        if (fromCastleInside) { p.y = OY + 4.6 * TS; p.x = 320 + (p.i - 1.5) * 12; }
        else { p.y = OY + 14; p.x = clamp(p.x, 8.5 * TS, 11.5 * TS); }
      }
      if (dir === 'w') { p.x = 636; p.y = clamp(p.y, OY + 4.3 * TS, OY + 6.7 * TS); }
      if (dir === 'e') { p.x = 4; p.y = clamp(p.y, OY + 4.3 * TS, OY + 6.7 * TS); }
    }
  }
  draw(g) {
    const P = this.pal;
    const r = this.rooms[this.room];
    const wallC = r.inside ? P[r.color] : r.dark ? P.dim : P.purple;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const t = r.tiles[y][x];
      if (t === 1) g.rect(x * TS, OY + y * TS, TS, TS, r.castle && y < 4 && x >= 5 && x < 15 ? P[r.castle.color] : wallC);
      if (t === 2) {
        for (let k = 0; k < 4; k++) g.rect(x * TS + 2 + k * 8, OY + y * TS, 3, TS, P[r.castle.color]);
      }
    }
    if (r.castle) {
      const c = P[r.castle.color];
      for (let k = 0; k < 5; k++) g.rect(5 * TS + k * 2 * TS, OY - 10, TS, 10, c);
      g.text(r.castle.key.toUpperCase() + ' KEEP', 320, OY + 3.4 * TS + 34, { size: 8, color: P.dim, align: 'center' });
    }
    for (const it of this.items) {
      if (it.room !== this.room) continue;
      drawItem(g, P, it, this.t);
    }
    for (const d of this.dragons) {
      if (d.room !== this.room) continue;
      if (!d.alive) { g.sprite(DRAGON.map((s) => s.replace(/o/g, 'X')), d.x, d.y + 6, 4, { X: P.dim }, { flip: true }); continue; }
      g.glow(P[d.color], 8);
      const stride = Math.floor(this.t * 6 + d.x * 0.01) % 2 ? DRAGON2 : DRAGON;
      g.sprite(stride, d.x, d.y, 4, { X: P[d.color], o: P.bg }, { flip: (d.face || 1) < 0 });
      g.noGlow();
    }
    for (const p of this.players) {
      if (this.hidden(p)) continue;
      g.glow(p.color, 10);
      g.rect(p.x - 6, p.y - 6, 12, 12, p.color);
      g.noGlow();
    }
    if (r.dark) {
      // dark rooms: only near the players can you see
      g.save();
      g.ctx.beginPath();
      g.ctx.rect(0, 22, 640, 338);
      for (const p of this.alive()) { g.ctx.moveTo(p.x + 70, p.y); g.ctx.arc(p.x, p.y, 70, 0, Math.PI * 2, true); }
      g.ctx.fillStyle = P.bg;
      g.ctx.fill('evenodd');
      g.restore();
    }
  }
}

export function drawItem(g, P, it, t) {
  const { x, y, name } = it;
  if (name === 'sword') {
    g.poly([x - 12, y, x - 2, y - 4, x + 12, y, x - 2, y + 4], P.fg);
    g.rect(x - 4, y - 6, 2, 12, P.yellow);
  } else if (name === 'grail') {
    g.glow(P.yellow, 10 + Math.sin(t * 6) * 4);
    g.poly([x - 8, y - 9, x + 8, y - 9, x + 4, y, x - 4, y], Math.floor(t * 4) % 2 ? P.yellow : P.orange);
    g.rect(x - 1, y, 2, 6, P.yellow);
    g.rect(x - 5, y + 6, 10, 3, P.yellow);
    g.noGlow();
  } else if (name === 'bridge') {
    g.rect(x - 12, y - 6, 3, 12, P.purple);
    g.rect(x + 9, y - 6, 3, 12, P.purple);
    g.rect(x - 12, y - 6, 24, 3, P.purple);
    g.rect(x - 12, y + 3, 24, 3, P.purple);
  } else {
    const c = name === 'gold' ? P.yellow : name === 'black' ? P.fg : P.cyan;
    g.ring(x - 6, y, 4, c, 2);
    g.rect(x - 2, y - 1, 12, 3, c);
    g.rect(x + 6, y + 2, 2, 4, c);
    g.rect(x + 2, y + 2, 2, 3, c);
  }
}

export default {
  id: 'keep-of-keys',
  title: 'Keep of Keys',
  genre: 'Castle quest I',
  blurb: 'Somebody stole the golden grail. Search the land for keys, open the black keep, and carry the grail back to your own golden keep. Dragons guard the way. Pick up the sword and touch them with it.',
  controls: 'Move with stick/arrows.  Walk over an item to pick it up (one each).  B: drop it.  Carry a key into its gate to open it.',
  icon: ['y.y..y.y', 'yyyyyyyy', 'yyy..yyy', 'yyy..yyy', '........', '..o.....', '.oXXXXX.', '..o..X.X'],
  Game: KeepGame,
};
