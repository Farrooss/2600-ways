// Base class every mini-game extends. GPL-3.0-or-later.
import { rng, W, H, TOP } from './util.js';
import { audio } from './audio.js';

// Difficulty presets. Games read these multipliers; nothing else changes between levels of difficulty.
export const DIFFICULTIES = [
  { name: 'Story', speed: 0.65, density: 0.55, lives: 9, aim: 0.3, assist: true },
  { name: 'Easy', speed: 0.82, density: 0.75, lives: 6, aim: 0.55, assist: true },
  { name: 'Normal', speed: 1.0, density: 1.0, lives: 4, aim: 0.75, assist: false },
  { name: 'Hard', speed: 1.18, density: 1.3, lives: 3, aim: 0.9, assist: false },
  { name: 'Arcade', speed: 1.35, density: 1.6, lives: 2, aim: 1.0, assist: false },
];

export class Game {
  // shell: { players:[{color, colorKey, device, input, slot}], diff, pal, seed, mode }
  // mode: 'coop' (default, one team), 'versus' (players against each other, at the same time)
  // or 'turns' (the shell runs one solo game per player; the game itself sees a normal solo game).
  constructor(shell) {
    this.shell = shell;
    this.pal = shell.pal;
    this.diff = shell.diff;
    this.r = rng(shell.seed || Date.now());
    this.W = W; this.H = H; this.TOP = TOP;
    this.players = shell.players.map((p, i) => ({
      i, slot: p.slot ?? i, color: p.color, input: p.input, bot: !!p.bot,
      x: 0, y: 0, dead: false, out: false, respawnT: 0, inv: 0, score: 0, lives: this.diff.lives,
    }));
    this.versus = /^versus/.test(shell.mode || '') && shell.players.length > 1;
    // a game's own versus rule set ('versus:<id>' → 'id'), null for its standard versus
    this.variant = this.versus ? (shell.mode.split(':')[1] || null) : null;
    // Split screen ('versus:split'): every player gets their own view of the game (see splitViews()).
    this.split = this.variant === 'split';
    // Versus: 'last' = last player standing wins; 'score' = highest score wins, and a last survivor
    // who is behind keeps playing until they take the lead or lose their last life.
    this.versusEnd = 'last';
    this.n = this.players.length;
    this.crowd = 1 + 0.35 * (this.n - 1); // scales enemy counts with player count
    this.score = 0;
    this.lives = this.diff.lives + this.n - 1;
    this.livesLabel = 'LIVES';
    this.showLives = true;
    this.level = 1;
    this.levelLabel = 'LEVEL';
    this.extra = ''; // extra HUD text (fuel, time...)
    this.over = false;
    this.won = false;
    this.overT = 0;
    this.t = 0;
    this.banner = null;
    this.shake = 0;
    this.particles = [];
  }

  sfx(name, pitch) { audio.play(name, pitch); }
  // Points go to the team score and, when a player is given, to that player's own score.
  add(pts, p) { pts = Math.round(pts); this.score += pts; if (p) p.score += pts; }
  say(text, t = 2) { this.banner = { text, t }; }
  alive() { return this.players.filter((p) => !p.dead); }
  living() { return this.players.filter((p) => !p.out); }

  // A player dies: uses one team life, respawns after a delay; when lives run out the player is out.
  kill(p, { force = false } = {}) {
    if (p.dead || (p.inv > 0 && !force) || this.over) return false;
    p.dead = true;
    this.sfx('die');
    this.burst(p.x, p.y, p.color, 18);
    this.shake = 0.25;
    if (this.versus) {
      // Each player has their own lives (Infinity = always comes back).
      if (p.lives > 0) { p.lives--; p.respawnT = 1.6; }
      else { p.out = true; p.outAt = this.t; }
      return true;
    }
    if (this.lives > 0) {
      this.lives--;
      p.respawnT = 1.6;
    } else {
      p.out = true;
      if (this.players.every((q) => q.out)) this.end(false);
    }
    return true;
  }

  end(won) {
    if (this.over) return;
    this.over = true;
    this.won = won;
    this.overT = 1.4;
    this.sfx(won ? 'win' : 'lose');
  }

  burst(x, y, color, n = 12, speed = 120) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2, s = speed * (0.3 + this.r());
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + this.r() * 0.5, color });
    }
  }

  // Called by the shell at a fixed 60 Hz.
  step(dt) {
    this.t += dt;
    if (this.over) { this.overT -= dt; }
    for (const p of this.players) {
      if (p.dead && !p.out) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) {
          p.dead = false;
          p.inv = 2;
          this.spawn(p);
        }
      }
      if (p.inv > 0) p.inv -= dt;
    }
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.shake > 0) this.shake -= dt;
    for (const q of this.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96; q.life -= dt; }
    this.particles = this.particles.filter((q) => q.life > 0);
    this.update(dt);
    if (this.versus && !this.over) this.checkVersusEnd();
  }

  checkVersusEnd() {
    const live = this.living();
    if (!live.length) { this.end(true); return; }
    if (live.length > 1) return;
    if (this.versusEnd === 'last') { this.end(true); return; }
    if (this.versusEnd === 'score') {
      const lead = Math.max(...this.players.filter((q) => q !== live[0]).map((q) => q.score));
      if (live[0].score > lead) this.end(true);
    }
  }

  // Versus result for the end screen: { title, color, rows: [{ p, text }] } with the winner(s) first.
  // Default: highest score wins. Games override for other rules.
  standings() {
    const rows = [...this.players].sort((a, b) => b.score - a.score || (b.outAt ?? 1e9) - (a.outAt ?? 1e9));
    return this.resultFrom(rows, (p) => p.score, (p) => p.score + ' pts');
  }
  resultFrom(rows, key, text) {
    const top = key(rows[0]);
    const winners = rows.filter((p) => key(p) === top);
    const draw = winners.length > 1;
    return {
      title: draw ? 'DRAW' : 'P' + (winners[0].i + 1) + ' WINS',
      color: draw ? this.pal.fg : winners[0].color,
      rows: rows.map((p) => ({ p, text: text(p), win: winners.includes(p) })),
    };
  }

  // The shell calls this after draw(); split-screen games draw particles inside each view instead
  // (drawParticles(g, true) under the view's camera).
  drawParticles(g, inView = false) {
    if (this.split && !inView) return;
    for (const q of this.particles) {
      g.alpha(Math.max(0, Math.min(1, q.life * 2)));
      g.rect(q.x - 1.5, q.y - 1.5, 3, 3, q.color);
    }
    g.alpha(1);
  }

  // Players blink while invulnerable.
  hidden(p) { return p.dead || (p.inv > 0 && Math.floor(this.t * 12) % 2 === 0); }

  // Spread players across a range for start positions.
  spread(i, a, b) { return this.n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (this.n - 1); }

  // Split-screen views in screen pixels: two players one above the other, three or four in a 2x2 grid.
  // A view is half the play area high, so a full 640x338 scene fits at scale 0.5 (s).
  splitViews() {
    const h = (H - TOP) / 2;
    return this.players.map((p, i) => this.n <= 2
      ? { p, x: 0, y: TOP + i * h, w: W, h, s: 0.5 }
      : { p, x: (i % 2) * (W / 2), y: TOP + Math.floor(i / 2) * h, w: W / 2, h, s: 0.5 });
  }
  // Draw fn() (in normal 640x360 scene coordinates) into a view, clipped. ox shifts the scene right
  // inside the view, in screen pixels (to centre a 320-wide scene in a 640-wide view).
  inView(g, v, fn, ox = 0) {
    g.save();
    g.clip(v.x, v.y, v.w, v.h);
    g.rect(v.x, v.y, v.w, v.h, this.pal.bg);
    g.translate(v.x + ox, v.y - TOP * v.s);
    g.scale(v.s);
    fn();
    g.restore();
    // a dark bar along the top keeps the view's labels readable on any scenery
    g.alpha(0.75); g.rect(v.x, v.y, v.w, 17, this.pal.bg2); g.alpha(1);
  }
  // Frame lines between views, each view's player tag, an optional note (e.g. 'FINISHED') across
  // a view, and in a 3-player game the spare quarter shows lines(p) for every player.
  drawSplitFrame(g, views, note = () => '', lines = null) {
    const P = this.pal;
    if (this.n === 3) {
      const x = W / 2, y = TOP + (H - TOP) / 2, w = W / 2, h = (H - TOP) / 2;
      g.rect(x, y, w, h, P.bg2);
      g.text('STANDINGS', x + w / 2, y + 14, { size: 11, color: P.dim, align: 'center', bold: true });
      if (lines) this.players.forEach((p, i) => g.text(lines(p), x + w / 2, y + 40 + i * 22, { size: 11, color: p.color, align: 'center', bold: true }));
    }
    for (const v of views) {
      g.frame(v.x, v.y, v.w, v.h, v.p.color, 1);
      g.text('P' + (v.p.i + 1), v.x + 6, v.y + 4, { size: 10, color: v.p.color, bold: true });
      const t = note(v.p);
      if (t) {
        g.alpha(0.7); g.rect(v.x, v.y + v.h / 2 - 14, v.w, 28, P.bg); g.alpha(1);
        g.text(t, v.x + v.w / 2, v.y + v.h / 2 - 7, { size: 13, color: v.p.color, align: 'center', bold: true });
      }
    }
  }

  // Computer players make room: one that covers a team-mate or rival (closer than gx across and gy down) eases
  // aside at `speed` px/s. Between two computers the later one moves; a person is never moved. ok(x, y) says
  // whether a spot is free; along 'x' or 'y' keeps the move on one line; kx and ky name the position fields.
  makeRoom({ gx, gy = Infinity, speed, dt, ok = null, along = 'xy', kx = 'x', ky = 'y' }) {
    const on = (p) => !p.dead && !p.out && !p.done;
    for (const p of this.players) {
      if (!p.bot || !on(p)) continue;
      for (const q of this.players) {
        if (q === p || !on(q) || (q.bot && q.i > p.i)) continue;
        const dx = p[kx] - q[kx], dy = p[ky] - q[ky], ox = gx - Math.abs(dx), oy = gy - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const flip = p.i % 2 ? 1 : -1, d = speed * dt;
        const across = [p[kx] + (Math.sign(dx) || flip) * Math.min(d, ox), p[ky]], down = [p[kx], p[ky] + (Math.sign(dy) || flip) * Math.min(d, oy)];
        const tries = along === 'x' ? [across] : along === 'y' ? [down] : ox <= oy ? [across, down] : [down, across];
        for (const [x, y] of tries) if (!ok || ok(x, y)) { p[kx] = x; p[ky] = y; break; }
      }
    }
  }

  // Overridables
  spawn(p) {}
  update(dt) {}
  draw(g) {}
}

export { W, H, TOP };
