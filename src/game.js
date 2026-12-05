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
  // shell: { players:[{color, colorKey, device, input}], diff, pal, seed }
  constructor(shell) {
    this.shell = shell;
    this.pal = shell.pal;
    this.diff = shell.diff;
    this.r = rng(shell.seed || Date.now());
    this.W = W; this.H = H; this.TOP = TOP;
    this.players = shell.players.map((p, i) => ({
      i, color: p.color, input: p.input,
      x: 0, y: 0, dead: false, out: false, respawnT: 0, inv: 0,
    }));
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
  add(pts) { this.score += Math.round(pts); }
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
  }

  drawParticles(g) {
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

  // Overridables
  spawn(p) {}
  update(dt) {}
  draw(g) {}
}

export { W, H, TOP };
