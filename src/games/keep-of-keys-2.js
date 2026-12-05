// Keep of Keys II — a bigger realm: three keeps, dark halls, and a thieving magpie. GPL-3.0-or-later.
import { KeepGame } from './keep-of-keys.js';

class KeepTwo extends KeepGame {
  constructor(s) {
    super(s, 2);
    this.thief = { x: 100, y: 100, vx: 90, vy: 60, carry: null, cool: 6, present: false };
  }
  update(dt) {
    super.update(dt);
    if (this.over) return;
    const th = this.thief;
    th.cool -= dt;
    if (!th.present && th.cool <= 0) {
      th.present = this.r() < 0.5;
      th.cool = this.r.range(6, 14);
      if (th.present) { th.x = this.r() < 0.5 ? 0 : 640; th.y = this.r.range(80, 300); th.vx = (th.x ? -1 : 1) * 110 * this.diff.speed; th.vy = this.r.range(-60, 60); }
    }
    if (!th.present) return;
    th.x += th.vx * dt; th.y += th.vy * dt;
    if (th.y < 50 || th.y > 340) th.vy *= -1;
    if (this.r() < dt) th.vy = this.r.range(-80, 80);
    if (th.grab > 0) th.grab -= dt;
    if (!th.carry && !(th.grab > 0)) {
      for (const it of this.items) {
        if (it.room === this.room && Math.hypot(it.x - th.x, it.y - th.y) < 18) {
          if (it.holder) it.holder = null;
          th.carry = it; this.sfx('warn'); this.say('THE MAGPIE TOOK THE ' + it.name.toUpperCase() + '!', 1.5);
          break;
        }
      }
    } else if (th.carry) { th.carry.x = th.x; th.carry.y = th.y + 12; }
    for (const p of this.alive()) {
      // tag the magpie to make it drop what it holds
      if (th.carry && Math.hypot(p.x - th.x, p.y - th.y) < 16) {
        // it lets go and can't grab again until it has flown off a little
        th.carry.room = this.room; th.carry = null; th.vx *= -1; th.grab = 2; this.add(200); this.sfx('pick');
      }
    }
    if (th.x < -20 || th.x > 660) {
      th.present = false;
      if (th.carry) {
        const rooms = Object.keys(this.rooms).filter((k) => k.startsWith('r_'));
        const it = th.carry;
        it.room = this.r.pick(rooms);
        it.x = 120 + this.r() * 400; it.y = 120 + this.r() * 140;
        // keep it out of walls
        for (let k = 0; k < 50 && this.rooms[it.room].tiles[Math.floor((it.y - 34) / 32)][Math.floor(it.x / 32)]; k++) { it.x = 120 + this.r() * 400; it.y = 120 + this.r() * 140; }
        th.carry = null;
      }
    }
  }
  enterRoom(id, from) {
    super.enterRoom(id, from);
    if (this.thief) this.thief.present = false;
  }
  draw(g) {
    super.draw(g);
    const th = this.thief;
    if (th && th.present) {
      const P = this.pal, f = Math.floor(this.t * 12) % 2;
      g.poly([th.x - 12, th.y - (f ? 6 : -4), th.x, th.y, th.x + 12, th.y - (f ? 6 : -4), th.x, th.y + 5], P.fg);
      g.rect(th.x - 2, th.y - 3, 4, 4, P.bg);
    }
  }
}

export default {
  id: 'keep-of-keys-2',
  title: 'Keep of Keys II',
  genre: 'Castle quest II',
  blurb: 'A bigger, darker realm. Three keeps are locked inside one another: the white key opens the white keep, which holds the black key, and the black keep holds the grail. A magpie steals anything it touches; tag it to get the item back.',
  controls: 'Move with stick/arrows.  Walk over an item to pick it up.  B: drop.  Holding the bridge, A hops you through a wall.',
  icon: ['c.c..c.c', 'cccccccc', 'ccc..ccc', 'ccc..ccc', '........', '.o.o.o..', 'ooooooo.', '.o..o...'],
  Game: KeepTwo,
};
