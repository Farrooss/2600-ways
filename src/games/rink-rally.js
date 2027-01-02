// Rink Rally — team air hockey against the machine. First to seven. GPL-3.0-or-later.
import { Game } from '../game.js';
import { Bot } from '../bots.js';
import { clamp } from '../util.js';
import { mix } from '../gfx.js';

const X0 = 20, X1 = 620, Y0 = 40, Y1 = 340, MID = 320;
const G0 = 150, G1 = 230; // goal mouth
const SR = 14, PR = 8;

class RinkRally extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = 'MATCH';
    this.showLives = false;
    this.trail = new Float32Array(16); this.trailN = 0; // last 8 puck positions
    this.hitFx = { x: 0, y: 0, t: 0 }; this.goalFx = { side: 0, t: 0, color: this.pal.fg };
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
  // A computer player gives way to a person; two alike share the push.
  apart(list) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= SR * 2 + 1 || (this.versus && a.team !== b.team)) continue;
      if (d < 0.01) { dx = 0; dy = 1; d = 1; }
      const push = SR * 2 + 1 - d, ka = a.bot === b.bot ? 0.5 : a.bot ? 1 : 0;
      for (const [s, k] of [[a, -ka], [b, 1 - ka]]) {
        const right = this.ai.includes(s) || (this.versus && s.team === 1);
        s.x = clamp(s.x + (dx / d) * push * k, right ? MID + SR : X0 + SR, right ? X1 - SR : MID - SR);
        s.y = clamp(s.y + (dy / d) * push * k, Y0 + SR, Y1 - SR);
      }
    }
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
      this.hitFx.x = pk.x - nx * PR; this.hitFx.y = pk.y - ny * PR; this.hitFx.t = 0.25;
    }
  }
  update(dt) {
    if (this.over) return;
    const pk = this.puck;
    this.extra = this.versus ? `LEFT ${this.us} - ${this.them} RIGHT` : `YOU ${this.us} - ${this.them} CPU`;
    if (this.pause > 0) { this.pause -= dt; }
    if (this.hitFx.t > 0) this.hitFx.t -= dt;
    if (this.goalFx.t > 0) this.goalFx.t -= dt;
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
      } else if (pk.x > MID - 10 && this.ai.some((o) => o !== a && o.role !== 'keeper' && Math.hypot(o.x - pk.x, o.y - pk.y) < Math.hypot(a.x - pk.x, a.y - pk.y) - (a.wing ? 0 : 25))) {
        // a team-mate is nearer: wait for the rebound on the other half of the rink, further back
        a.wing = true;
        const up = pk.y > 190 ? -1 : 1;
        tx = Math.min(X1 - 110, pk.x + 70); ty = 190 + up * (75 + 14 * Math.sin(this.t * 1.7 + a.i * 2));
      } else if (pk.x > MID - 10) {
        a.wing = false;
        // line up behind the puck on the far side from our aim point, then strike through it
        if (!a.aim || this.r() < dt * 0.5) a.aim = this.r.range(G0 + 10, G1 - 10);
        const ang = Math.atan2(a.aim - pk.y, X0 - pk.x);
        const bx = pk.x - Math.cos(ang) * 26, by = pk.y - Math.sin(ang) * 26;
        if (a.x > pk.x + 6) {
          const lined = Math.hypot(a.x - bx, a.y - by) < 10;
          tx = lined ? pk.x + Math.cos(ang) * 12 : bx; ty = lined ? pk.y + Math.sin(ang) * 12 : by;
        } else { tx = pk.x + 34; ty = pk.y + (a.y < pk.y ? -34 : 34); }
      } else {
        // the puck is on the other half: each one covers its own strip, following the puck by its own measure
        const n = this.ai.length - 1, k = a.i - 1;
        a.wing = false;
        tx = MID + 60 + k * 55 + 10 * Math.sin(this.t * 1.1 + k * 2.4);
        ty = clamp(n > 1 ? 190 + (k ? 65 : -65) + (pk.y - 190) * (k ? 0.35 : 0.6) : pk.y, Y0 + SR, Y1 - SR);
      }
      const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(aispd, d / dt) * (0.6 + 0.4 * this.diff.aim);
      const ox = a.x, oy = a.y;
      a.x = clamp(a.x + (dx / d) * sp * dt, MID + SR, X1 - SR);
      a.y = clamp(a.y + (dy / d) * sp * dt, Y0 + SR, Y1 - SR);
      a.vx = (a.x - ox) / dt; a.vy = (a.y - oy) / dt;
    }
    // strikers are solid: two on the same side push apart instead of sliding over each other
    this.apart(this.players); this.apart(this.ai);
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
    this.trail.copyWithin(2, 0, 14); this.trail[0] = pk.x; this.trail[1] = pk.y; this.trailN = Math.min(8, this.trailN + 1);
    const gx = pk.x < X0 - 6 ? -1 : pk.x > X1 + 6 ? 1 : 0;
    if (gx) { this.goalFx.side = gx; this.goalFx.t = 0.8; this.trailN = 0; }
    if (pk.x < X0 - 6 && this.versus) { this.them++; this.sfx('coin'); this.say('RIGHT SCORES', 1); this.goalFx.color = this.players[1].color; this.burst(X0, pk.y, this.players[1].color, 20); this.after(); this.faceoff(1); }
    else if (pk.x > X1 + 6 && this.versus) { this.us++; this.sfx('coin'); this.say('LEFT SCORES', 1); this.goalFx.color = this.players[0].color; this.burst(X1, pk.y, this.players[0].color, 20); this.after(); this.faceoff(-1); }
    else if (pk.x < X0 - 6) { this.them++; this.sfx('lose'); this.say('CPU SCORES', 1); this.goalFx.color = this.C.cpu; this.burst(X0, pk.y, this.C.cpu, 20); this.after(); this.faceoff(1); }
    else if (pk.x > X1 + 6) { this.us++; this.add(1000 * this.level); this.sfx('coin'); this.say('GOAL!', 1); this.goalFx.color = this.pal.fg; this.burst(X1, pk.y, this.pal.fg, 30); this.after(); this.faceoff(-1); }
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
  // Colours, worked out once per palette. The machine's strikers are purple-pink (unlike red or any
  // other player colour in every theme) on a dark body, so they differ from the players' solid
  // strikers in brightness and shape as well.
  get C() {
    const P = this.pal;
    if (this._cP !== P) {
      const cpu = mix(P.purple, P.pink, 0.5);
      this._c = {
        cpu, cpuBody: mix(cpu, P.bg2, 0.6), cpuRim: mix(cpu, P.bg2, 0.3), ice: P.bg2, mark: mix(P.dim, P.bg2, 0.45), hole: mix(P.bg2, P.dim, 0.3),
        board: P.line, post: P.fg,
      };
      this._cP = P;
    }
    return this._c;
  }
  // A striker: a shadow, a rim, a raised handle. Players' strikers are solid and glowing; the
  // machine's are dark discs with a bright rim and a square handle, so they never read as a player.
  striker(g, x, y, c, cpu) {
    const P = this.pal;
    g.alpha(0.35); g.circle(x + 2, y + 3, SR, P.bg); g.alpha(1);
    if (cpu) {
      const C = this.C;
      g.circle(x, y, SR, C.cpuBody);
      g.ring(x, y, SR - 1, c, 2);
      g.ring(x, y, SR - 5, C.cpuRim, 1);
      g.rect(x - 5, y - 5, 10, 10, c); g.rect(x - 3, y - 3, 6, 6, C.cpuRim); g.rect(x - 1, y - 1, 2, 2, C.cpuBody);
      return;
    }
    const rim = mix(c, P.bg, 0.35), top = mix(c, P.fg, 0.4);
    g.glow(c, 10);
    g.circle(x, y, SR, c);
    g.noGlow();
    g.ring(x, y, SR - 2.5, rim, 2);
    g.circle(x, y, 7, rim);
    g.circle(x, y, 5.5, c); g.circle(x - 1.5, y - 1.5, 2.5, top);
    g.ring(x, y, SR, top, 1); // a light edge keeps dark player colours visible on the ice
  }
  draw(g) {
    const P = this.pal, C = this.C;
    // the table: ice, air holes, boards and markings in quiet colours
    g.rect(X0, Y0, X1 - X0, Y1 - Y0, C.ice);
    if (this.versus) {
      g.alpha(0.06);
      g.rect(X0, Y0, MID - X0, Y1 - Y0, this.players[0].color);
      g.rect(MID, Y0, X1 - MID, Y1 - Y0, this.players[1].color);
      g.alpha(1);
    }
    for (let y = Y0 + 15; y < Y1; y += 25) for (let x = X0 + 15 + ((y - Y0 - 15) / 25 % 2) * 12; x < X1; x += 25) g.rect(x - 1, y - 1, 2, 2, C.hole);
    g.frame(X0 - 4, Y0 - 4, X1 - X0 + 8, Y1 - Y0 + 8, C.board, 4);
    g.frame(X0 - 1, Y0 - 1, X1 - X0 + 2, Y1 - Y0 + 2, C.mark, 1);
    g.rect(MID - 1, Y0, 2, Y1 - Y0, C.mark);
    g.ring(MID, 190, 40, C.mark, 2);
    g.circle(MID, 190, 4, C.mark);
    g.ring(X0, 190, 50, C.mark, 1.5);
    g.ring(X1, 190, 50, C.mark, 1.5);
    for (const x of [X0 + 150, X1 - 150]) for (const y of [100, 280]) { g.ring(x, y, 12, C.mark, 1); g.rect(x - 1, y - 1, 2, 2, C.mark); }
    // goals: dark mouths with bright posts; the one just scored in flashes
    for (const [x, side] of [[X0 - 7, -1], [X1, 1]]) {
      g.rect(x, G0, 7, G1 - G0, P.bg);
      const f = this.goalFx.side === side && this.goalFx.t > 0 && Math.floor(this.goalFx.t * 12) % 2 === 0;
      if (f) { g.glow(this.goalFx.color, 14); g.rect(x, G0, 7, G1 - G0, this.goalFx.color); g.noGlow(); }
      g.rect(x - 1, G0 - 3, 9, 3, C.post); g.rect(x - 1, G1, 9, 3, C.post);
    }
    // the puck's trail
    const pk = this.puck, sp = Math.hypot(pk.vx, pk.vy);
    if (this.pause <= 0 && sp > 120) {
      for (let i = this.trailN - 1; i >= 1; i--) {
        g.alpha(0.25 * (1 - i / 8) * Math.min(1, sp / 400));
        g.circle(this.trail[i * 2], this.trail[i * 2 + 1], PR * (1 - i / 12), P.fg);
      }
      g.alpha(1);
    }
    for (const a of this.ai) this.striker(g, a.x, a.y, C.cpu, true);
    for (const p of this.players) this.striker(g, p.x, p.y, p.color, false);
    // the puck: flat disc with a ring, and a spark where it was last struck
    g.alpha(0.35); g.circle(pk.x + 1.5, pk.y + 2, PR, P.bg); g.alpha(1);
    g.glow(P.fg, 12);
    g.circle(pk.x, pk.y, PR, P.fg);
    g.noGlow();
    g.ring(pk.x, pk.y, PR - 3, mix(P.fg, P.bg2, 0.45), 1.5);
    if (this.pause > 0) { g.alpha(0.5 + 0.5 * Math.sin(this.t * 12)); g.ring(pk.x, pk.y, PR + 5, P.fg, 1); g.alpha(1); }
    const h = this.hitFx;
    if (h.t > 0) { const k = 1 - h.t / 0.25; g.alpha(1 - k); g.ring(h.x, h.y, 3 + 12 * k, P.fg, 2); g.alpha(1); }
    g.text(String(this.us), MID - 40, 344, { size: 12, color: this.versus ? this.players[0].color : P.fg, align: 'center', bold: true });
    g.text(String(this.them), MID + 40, 344, { size: 12, color: this.versus ? this.players[1].color : C.cpu, align: 'center', bold: true });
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
    const mates = g.players.filter((q) => q !== p && !q.dead && (!g.versus || q.team === p.team));
    const ease = (x, y) => ({ x: Math.abs(x - p.x) < 5 ? 0 : Math.max(-1, Math.min(1, (x - p.x) / 40)), y: Math.abs(y - p.y) < 5 ? 0 : Math.max(-1, Math.min(1, (y - p.y) / 40)) });
    const all = [...mates, p].sort((a, b) => a.i - b.i), n = all.length, k = all.indexOf(p);
    if (!mine) {
      // everyone minds a strip of the rink, at their own depth, and follows the puck by their own measure
      const base = 190 + (n > 1 ? (k / (n - 1) - 0.5) * 210 : 0), pull = n > 1 ? 0.25 + 0.12 * ((k * 2) % 3) : 1;
      return ease(320 + side * (45 + (k % 2) * 60 + 12 * Math.sin(g.t * 0.9 + k * 1.9)), base + (pk.y - (n > 1 ? 190 : base)) * pull + Bot.miss(m, 40 / n));
    }
    const nearer = mates.filter((q) => Bot.dist(q, pk) < Bot.dist(p, pk) - (m.att ? 25 : 0)).sort((a, b) => a.i - b.i);
    m.att = !nearer.length;
    if (nearer.length) {
      // not the attacker: the rearmost guards the goal, the others wait for the pass above and below the puck
      const rest = all.filter((q) => q !== [...all].sort((a, b) => Bot.dist(a, pk) - Bot.dist(b, pk))[0]);
      const j = Math.max(0, rest.indexOf(p));
      if (j === 0) return ease(homeX - side * 30, Math.max(150, Math.min(230, pk.y)));
      return ease(320 + side * (60 + j * 45), 190 + (j % 2 ? -1 : 1) * (85 + 12 * Math.sin(g.t * 1.3 + j)) + (pk.y - 190) * 0.15 * j);
    }
    const aimY = 190 + Bot.miss(m, 60);
    const dx = goalX - pk.x, dy = aimY - pk.y, d = Math.hypot(dx, dy) || 1;
    const bx = pk.x - (dx / d) * 26, by = pk.y - (dy / d) * 26;
    const behind = right ? p.x > pk.x + 4 : p.x < pk.x - 4;
    const lined = behind && Math.hypot(p.x - bx, p.y - by) < 12;
    const t = lined ? { x: pk.x + (dx / d) * 10, y: pk.y + (dy / d) * 10 } : behind ? { x: bx, y: by } : { x: pk.x - (dx / d) * 40, y: pk.y + (p.y < pk.y ? -34 : 34) };
    return { ...Bot.to(p, t.x, t.y, 3), a: Bot.dist(p, pk) < 42, tap: true, holdDir: true };
  },
  Game: RinkRally,
};
