// Rink Rally — team air hockey against the machine. First to seven. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';

const X0 = 20, X1 = 620, Y0 = 40, Y1 = 340, MID = 320;
const G0 = 150, G1 = 230; // goal mouth
const SR = 14, PR = 8;

class RinkRally extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'MATCH';
    this.showLives = false;
    this.newMatch(1);
  }
  newMatch(w) {
    this.level = w;
    this.us = 0; this.them = 0;
    // Versus: P1 and P3 play left, P2 and P4 play right. With three players the machine helps P2.
    if (this.versus) { this.levelLabel = ''; for (const p of this.players) p.team = p.i % 2; }
    const nAI = this.versus ? (this.n === 3 ? 1 : 0) : clamp(this.n, 1, 3);
    this.ai = [];
    for (let i = 0; i < nAI; i++) this.ai.push({ x: 540, y: this.spread2(i, nAI), vx: 0, vy: 0, role: i === 0 ? 'keeper' : 'attack', i });
    this.players.forEach((p) => this.spawn(p));
    this.faceoff(1);
    this.say('MATCH ' + w + ' — FIRST TO 7', 1.6);
  }
  spread2(i, n) { return n === 1 ? 190 : 100 + (180 * i) / (n - 1); }
  spawn(p) {
    if (this.versus) {
      const mates = this.players.filter((q) => q.team === p.team), k = mates.indexOf(p);
      p.x = p.team ? 540 : 100; p.y = mates.length === 1 ? 190 : 120 + 140 * k;
    } else { p.x = 100; p.y = this.spread(p.i, 90, 290); }
    p.vx = 0; p.vy = 0;
  }
  vsLabel(p) { return 'P' + (p.i + 1) + (p.team ? ' RIGHT' : ' LEFT'); }
  standings() {
    const rows = [...this.players].sort((a, b) => b.score - a.score || a.i - b.i);
    const r = this.resultFrom(rows, (p) => p.score, (p) => p.score + ' goals');
    if (this.n > 2 && r.title !== 'DRAW') r.title = (rows[0].team ? 'RIGHT' : 'LEFT') + ' TEAM WINS';
    return r;
  }
  faceoff(toward) {
    this.puck = { x: MID + toward * -60, y: 190 + (Math.random() - 0.5) * 40, vx: 0, vy: 0 };
    this.pause = 1;
    for (const p of this.players) this.spawn(p);
    this.ai.forEach((a) => { a.x = 540; a.y = this.spread2(a.i, this.ai.length); });
  }
  collide(s, pk) {
    const dx = pk.x - s.x, dy = pk.y - s.y, d = Math.hypot(dx, dy);
    if (d < SR + PR && d > 0) {
      const nx = dx / d, ny = dy / d;
      pk.x = s.x + nx * (SR + PR + 0.5); pk.y = s.y + ny * (SR + PR + 0.5);
      const rel = (pk.vx - s.vx) * nx + (pk.vy - s.vy) * ny;
      if (rel < 0) { pk.vx -= 1.75 * rel * nx; pk.vy -= 1.75 * rel * ny; }
      pk.vx += s.vx * 0.5; pk.vy += s.vy * 0.5 + (Math.random() - 0.5) * 30;
      const sp = Math.hypot(pk.vx, pk.vy), max = 720;
      if (sp > max) { pk.vx *= max / sp; pk.vy *= max / sp; }
      this.sfx('bounce', 1 + Math.min(1, sp / 600));
    }
  }
  update(dt) {
    if (this.over) return;
    const pk = this.puck;
    this.extra = this.versus ? `LEFT ${this.us} - ${this.them} RIGHT` : `YOU ${this.us} - ${this.them} CPU`;
    if (this.pause > 0) { this.pause -= dt; }
    for (const p of this.players) {
      const ox = p.x, oy = p.y;
      const right = this.versus && p.team === 1;
      p.x = clamp(p.x + p.input.x * 270 * dt, right ? MID + SR : X0 + SR, right ? X1 - SR : MID - SR);
      p.y = clamp(p.y + p.input.y * 270 * dt, Y0 + SR, Y1 - SR);
      p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
      if (p.input.ap && Math.hypot(pk.x - p.x, pk.y - p.y) < SR + PR + 14) {
        // A gives a little power shot toward the right goal
        const a = Math.atan2(190 - p.y, (right ? X0 : X1) - p.x);
        pk.vx += Math.cos(a) * 260; pk.vy += Math.sin(a) * 260;
        this.sfx('hit', 1.4);
      }
    }
    const aispd = (150 + this.level * 18) * this.diff.speed;
    for (const a of this.ai) {
      let tx, ty;
      if (a.role === 'keeper' && !(pk.x > MID + 40 && this.ai.length === 1)) {
        tx = X1 - 50; ty = clamp(pk.y, G0 - 10, G1 + 10);
        if (pk.x > MID + 100 && Math.abs(pk.vx) < 120) { tx = pk.x + 18; ty = pk.y; }
      } else if (pk.x > MID - 10) {
        // line up behind the puck on the far side from our aim point, then strike through it
        if (!a.aim || this.r() < dt * 0.5) a.aim = this.r.range(G0 + 10, G1 - 10);
        const ang = Math.atan2(a.aim - pk.y, X0 - pk.x);
        const bx = pk.x - Math.cos(ang) * 26, by = pk.y - Math.sin(ang) * 26;
        if (a.x > pk.x + 6) {
          const lined = Math.hypot(a.x - bx, a.y - by) < 10;
          tx = lined ? pk.x + Math.cos(ang) * 12 : bx; ty = lined ? pk.y + Math.sin(ang) * 12 : by;
        } else { tx = pk.x + 34; ty = pk.y + (a.y < pk.y ? -34 : 34); }
      } else { tx = MID + 70 + a.i * 30; ty = clamp(pk.y + (a.i - 1) * 50, Y0 + SR, Y1 - SR); }
      const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(aispd, d / dt) * (0.6 + 0.4 * this.diff.aim);
      const ox = a.x, oy = a.y;
      a.x = clamp(a.x + (dx / d) * sp * dt, MID + SR, X1 - SR);
      a.y = clamp(a.y + (dy / d) * sp * dt, Y0 + SR, Y1 - SR);
      a.vx = (a.x - ox) / dt; a.vy = (a.y - oy) / dt;
    }
    if (this.pause > 0) return;
    const steps = 4;
    for (let k = 0; k < steps; k++) {
      pk.x += (pk.vx * dt) / steps; pk.y += (pk.vy * dt) / steps;
      if (pk.y < Y0 + PR) { pk.y = Y0 + PR; pk.vy = Math.abs(pk.vy); this.sfx('bounce', 0.7); }
      if (pk.y > Y1 - PR) { pk.y = Y1 - PR; pk.vy = -Math.abs(pk.vy); this.sfx('bounce', 0.7); }
      const inMouth = pk.y > G0 && pk.y < G1;
      if (pk.x < X0 + PR && !inMouth) { pk.x = X0 + PR; pk.vx = Math.abs(pk.vx); this.sfx('bounce', 0.7); }
      if (pk.x > X1 - PR && !inMouth) { pk.x = X1 - PR; pk.vx = -Math.abs(pk.vx); this.sfx('bounce', 0.7); }
      for (const p of this.players) this.collide(p, pk);
      for (const a of this.ai) this.collide(a, pk);
    }
    pk.vx *= 1 - 0.25 * dt; pk.vy *= 1 - 0.25 * dt;
    if (pk.x < X0 - 6 && this.versus) { this.them++; this.sfx('coin'); this.say('RIGHT SCORES', 1); this.burst(X0, pk.y, this.pal.red, 20); this.after(); this.faceoff(1); }
    else if (pk.x > X1 + 6 && this.versus) { this.us++; this.sfx('coin'); this.say('LEFT SCORES', 1); this.burst(X1, pk.y, this.pal.blue, 20); this.after(); this.faceoff(-1); }
    else if (pk.x < X0 - 6) { this.them++; this.sfx('lose'); this.say('CPU SCORES', 1); this.burst(X0, pk.y, this.pal.red, 20); this.after(); this.faceoff(1); }
    else if (pk.x > X1 + 6) { this.us++; this.add(1000 * this.level); this.sfx('coin'); this.say('GOAL!', 1); this.burst(X1, pk.y, this.pal.green, 30); this.after(); this.faceoff(-1); }
  }
  after() {
    if (this.versus) {
      for (const p of this.players) p.score = p.team ? this.them : this.us;
      if (this.us >= 7 || this.them >= 7) this.end(true);
      return;
    }
    if (this.us >= 7) { this.add(5000 * this.level); this.sfx('win'); this.newMatch(this.level + 1); }
    else if (this.them >= 7) { this.end(this.level > 1); }
  }
  draw(g) {
    const P = this.pal;
    g.rect(X0, Y0, X1 - X0, Y1 - Y0, P.bg2);
    g.frame(X0 - 3, Y0 - 3, X1 - X0 + 6, Y1 - Y0 + 6, P.line, 3);
    g.rect(MID - 1, Y0, 2, Y1 - Y0, P.red);
    g.ring(MID, 190, 40, P.red, 2);
    g.rect(X0 - 6, G0, 6, G1 - G0, P.green);
    g.rect(X1, G0, 6, G1 - G0, P.green);
    g.ring(X0, 190, 50, P.blue, 1);
    g.ring(X1, 190, 50, P.blue, 1);
    for (const a of this.ai) { g.glow(P.red, 8); g.circle(a.x, a.y, SR, P.red); g.circle(a.x, a.y, 6, P.bg2); }
    for (const p of this.players) { g.glow(p.color, 10); g.circle(p.x, p.y, SR, p.color); g.circle(p.x, p.y, 6, P.bg2); }
    g.glow(P.fg, 12);
    g.circle(this.puck.x, this.puck.y, PR, P.fg);
    g.noGlow();
    g.text(String(this.us), MID - 40, 344, { size: 12, color: this.versus ? this.players[0].color : P.green, align: 'center', bold: true });
    g.text(String(this.them), MID + 40, 344, { size: 12, color: this.versus ? this.players[1].color : P.red, align: 'center', bold: true });
  }
}

export default {
  id: 'rink-rally',
  title: 'Rink Rally',
  genre: 'Air hockey',
  blurb: 'Your team guards the left half of the rink, and the machine plays one skater for each of you. Bat the puck into the right-hand goal. First to seven wins, and every match after that is faster.',
  controls: 'Move your striker in your half.  Hit the puck by moving into it.  A next to the puck: power shot at the goal.',
  versus: 'Left against right: P1 and P3 play left, P2 and P4 right. First to 7 goals wins.',
  icon: ['dddddddd', 'd...r..d', 'd.X.r..d', 'g...ro.g', 'g...r..g', 'd...r.rd', 'd...r..d', 'dddddddd'],
  // Bot: on its own half, the player nearest the puck attacks (gets behind it, lined up with the
  // goal it attacks, then pushes through with A); a team-mate guards the goal. Otherwise it waits
  // at the centre line, level with the puck.
  bot(g, p, m) {
    const pk = g.puck, right = g.versus && p.team === 1;
    const goalX = right ? 20 : 620, homeX = right ? 600 : 40, side = right ? 1 : -1;
    const mine = right ? pk.x > 320 : pk.x < 320;
    if (!mine) return Bot.to(p, 320 + side * 40, pk.y + Bot.miss(m, 40), 6);
    const mates = g.players.filter((q) => q !== p && !q.dead && (!g.versus || q.team === p.team));
    const closer = mates.some((q) => Bot.dist(q, pk) < Bot.dist(p, pk) - 20);
    if (closer) return Bot.to(p, homeX - side * -30, Math.max(150, Math.min(230, pk.y)), 6);
    const aimY = 190 + Bot.miss(m, 60);
    const dx = goalX - pk.x, dy = aimY - pk.y, d = Math.hypot(dx, dy) || 1;
    const bx = pk.x - (dx / d) * 26, by = pk.y - (dy / d) * 26;
    const behind = right ? p.x > pk.x + 4 : p.x < pk.x - 4;
    const lined = behind && Math.hypot(p.x - bx, p.y - by) < 12;
    const t = lined ? { x: pk.x + (dx / d) * 10, y: pk.y + (dy / d) * 10 } : behind ? { x: bx, y: by } : { x: pk.x - (dx / d) * 40, y: pk.y + (p.y < pk.y ? -34 : 34) };
    return { ...Bot.to(p, t.x, t.y, 3), a: Bot.dist(p, pk) < 34, tap: true, holdDir: true };
  },
  Game: RinkRally,
};
