// Fuse Catch — catch the falling bombs before they hit the ground. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';

const BW = 44, BH = 10, GAP = 15;

class FuseCatch extends Game {
  constructor(s) {
    super(s);
    this.livesLabel = 'BUCKETS';
    this.levelLabel = 'WAVE';
    this.lives = 3 + Math.floor(this.diff.lives / 3) + (this.n - 1);
    this.bomber = { x: 320, tx: 320, speed: 120 };
    this.bombs = [];
    this.players.forEach((p) => this.spawn(p));
    this.startWave(1);
  }
  spawn(p) { p.x = this.spread(p.i, 120, 520); p.y = 290; }
  startWave(w) {
    this.level = w;
    this.toDrop = Math.round((10 + w * 5) * (0.7 + 0.3 * this.crowd));
    this.dropT = 1.2;
    this.fall = (90 + w * 22) * this.diff.speed;
    this.rate = Math.max(0.16, (0.85 - w * 0.07) / (this.diff.density * (0.8 + 0.2 * this.crowd)));
    this.bomber.speed = (110 + w * 30) * this.diff.speed;
    this.say('WAVE ' + w, 1.5);
  }
  stack(p) { return clamp(Math.ceil(this.lives / this.n), 1, 3); }
  update(dt) {
    if (this.over) return;
    for (const p of this.players) {
      if (p.out) continue;
      p.x = clamp(p.x + p.input.x * 380 * dt, BW / 2, 640 - BW / 2);
    }
    const b = this.bomber;
    if (this.pauseT > 0) { this.pauseT -= dt; return; }
    if (Math.abs(b.tx - b.x) < 4 || this.r() < 0.01) b.tx = 40 + this.r() * 560;
    b.x += Math.sign(b.tx - b.x) * Math.min(Math.abs(b.tx - b.x), b.speed * dt);
    if (this.toDrop > 0) {
      this.dropT -= dt;
      if (this.dropT <= 0) {
        this.bombs.push({ x: b.x, y: 66, wob: this.r() * 6 });
        this.toDrop--;
        this.dropT = this.rate * (0.6 + this.r() * 0.8);
        this.sfx('tick');
      }
    } else if (!this.bombs.length) {
      this.add(this.level * 100);
      this.sfx('win');
      this.startWave(this.level + 1);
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
            this.burst(bm.x, by, this.pal.cyan, 5, 60);
          }
        }
        if (bm.caught) break;
      }
    }
    this.bombs = this.bombs.filter((bm) => !bm.caught);
    if (this.bombs.some((bm) => bm.y > 350)) this.miss();
  }
  miss() {
    for (const bm of this.bombs) this.burst(bm.x, Math.min(bm.y, 345), this.pal.orange, 10);
    this.bombs = [];
    this.sfx('boom');
    this.shake = 0.4;
    this.lives--;
    if (this.lives <= 0) { this.lives = 0; this.end(false); return; }
    this.pauseT = 1.4;
    this.startWave(Math.max(1, this.level - 1));
  }
  draw(g) {
    const P = this.pal;
    g.rect(0, 22, 640, 50, P.bg2);
    g.rect(0, 72, 640, 2, P.line);
    // bomber
    const b = this.bomber;
    const bob = Math.abs(b.tx - b.x) > 4 && Math.floor(this.t * 12) % 2 ? -2 : 0;
    g.sprite(BOMBER, b.x, 50 + bob, 3, { X: P.fg, o: P.bg, r: P.red });
    // bombs
    for (const bm of this.bombs) {
      g.circle(bm.x, bm.y, 6, P.fg);
      g.glow(P.orange, 10);
      g.rect(bm.x - 1, bm.y - 11, 2, 5, Math.floor(this.t * 20) % 2 ? P.yellow : P.orange);
      g.noGlow();
    }
    // buckets
    for (const p of this.players) {
      if (p.out) continue;
      const n = this.stack(p);
      g.glow(p.color, 8);
      for (let k = 0; k < n; k++) {
        const y = p.y + k * GAP;
        g.poly([p.x - BW / 2, y, p.x + BW / 2, y, p.x + BW / 2 - 5, y + BH, p.x - BW / 2 + 5, y + BH], p.color);
      }
      g.noGlow();
    }
    g.rect(0, 350, 640, 10, P.line);
  }
}

const BOMBER = [
  '..XXXXX..',
  '.XXXXXXX.',
  'XXoXXXoXX',
  'XXXXXXXXX',
  '.XXrrrXX.',
  '..XXXXX..',
];

export default {
  id: 'fuse-catch',
  title: 'Fuse Catch',
  genre: 'Reflex catcher',
  blurb: 'A grinning bomber on the rooftop drops lit bombs ever faster. Slide your buckets underneath and catch every one. One miss and the whole wave goes up.',
  controls: 'Left/right: move your buckets. More players = more buckets on the field, same shared stock.',
  turns: true, // two or more players can also take turns, one full game each
  icon: ['..XXX...', '.X...X..', '........', '...oo...', '..oooo..', '...oo...', 'yyyyyyyy', '.yyyyyy.'],

  // Bot: catch the lowest bomb that it is the closest player to; otherwise shadow the bomber.
  bot(g, p, m) {
    const mine = g.bombs.filter((bm) => !g.players.some((q) => q !== p && !q.out && Math.abs(q.x - bm.x) < Math.abs(p.x - bm.x) - 10))
      .sort((a, b) => b.y - a.y)[0];
    const tx = (mine ? mine.x : g.bomber.x) + Bot.miss(m, 26);
    return { x: Math.abs(tx - p.x) < 5 ? 0 : Math.sign(tx - p.x) * Math.min(1, Math.abs(tx - p.x) / 30) };
  },
  Game: FuseCatch,
};
