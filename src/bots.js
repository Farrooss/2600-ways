// Computer players. GPL-3.0-or-later.
//
// A game supports bots by exporting `bot(g, p, m, s)` in its definition. It is called for each
// computer player and returns the buttons it wants: { x, y, a, b } (x/y from -1 to 1).
//   g: the running game, p: the bot's player, m: the bot's own memory (an object it may write),
//   s: skill from 0 (clumsy) to 1 (sharp), set by the difficulty.
// The driver below turns that into a normal controller state and makes the bot human: it only
// "looks" every so often (reaction time), sometimes hesitates, and is sharper on higher difficulties.
// Games whose controls act once per press (a hop per press, a shot per press) get the presses
// because the driver presses only once per look when the bot asks for `tap: true` (add `holdDir: true`
// to keep steering while the buttons are let go).

// Skill per difficulty: Story, Easy, Normal, Hard, Arcade.
export const BOT_SKILL = [0.3, 0.48, 0.66, 0.82, 0.95];

function blank() {
  return {
    x: 0, y: 0, a: false, b: false, start: false, back: false,
    ap: false, bp: false, startP: false, backP: false,
    upP: false, downP: false, leftP: false, rightP: false,
    left: false, right: false, up: false, down: false,
  };
}

export function makeBot(def, diffIndex, seed = 1) {
  const s = BOT_SKILL[diffIndex] ?? BOT_SKILL[2];
  let r = seed >>> 0 || 1;
  const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const m = { rnd, skill: s };
  // seconds between two looks at the screen: 0.26 s on Story down to 0.06 s on Arcade
  const react = 0.3 - 0.25 * s;
  let want = { x: 0, y: 0, a: false, b: false };
  let next = 0, fumble = 0, lift = false;
  let prev = blank();
  return {
    skill: s,
    think(g, p) {
      if (!def.bot || p.dead || g.over) { prev = blank(); return prev; }
      if (g.t >= next) {
        next = g.t + react * (0.7 + 0.6 * rnd());
        if (fumble > 0) fumble--;
        else if (rnd() < (1 - s) * 0.05) {
          // a lapse: it hesitates for a moment (lets go of everything)
          fumble = 1 + Math.floor(rnd() * 3);
          want = { x: 0, y: 0, a: false, b: false };
        } else {
          let o = {};
          try { o = def.bot(g, p, m, s) || {}; } catch (e) { o = {}; }
          want = { x: Math.max(-1, Math.min(1, o.x || 0)), y: Math.max(-1, Math.min(1, o.y || 0)), a: !!o.a, b: !!o.b, tap: !!o.tap, holdDir: !!o.holdDir };
        }
        lift = false;
      } else if (want.tap) lift = true; // tap: one press per look, then let go until the next look
      // a tap lets go of the buttons (and, for hop-per-press games, the direction) after one frame
      const w = lift ? { x: want.holdDir ? want.x : 0, y: want.holdDir ? want.y : 0, a: false, b: false } : want;
      const st = blank();
      st.x = w.x; st.y = w.y; st.a = w.a; st.b = w.b;
      st.left = w.x < -0.5; st.right = w.x > 0.5; st.up = w.y < -0.5; st.down = w.y > 0.5;
      st.ap = st.a && !prev.a; st.bp = st.b && !prev.b;
      st.leftP = st.left && !prev.left; st.rightP = st.right && !prev.right;
      st.upP = st.up && !prev.up; st.downP = st.down && !prev.down;
      prev = st;
      return st;
    },
  };
}

// ---- helpers for game bots ----
export const Bot = {
  // steer toward a point (dead = how close counts as there)
  to(p, x, y, dead = 4) {
    return { x: x == null || Math.abs(x - p.x) < dead ? 0 : Math.sign(x - p.x), y: y == null || Math.abs(y - p.y) < dead ? 0 : Math.sign(y - p.y) };
  },
  // nearest of a list (key gives [x, y])
  near(p, list, key = (o) => [o.x, o.y]) {
    let b = null, bd = 1e9;
    for (const o of list || []) { const [x, y] = key(o); const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; b = o; } }
    return b;
  },
  dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); },
  // turn a rotating vehicle (angle p[key]) toward a point: { x: turn sign, err: angle error }
  turn(p, x, y, key = 'a', dead = 0.06) {
    let d = Math.atan2(y - p.y, x - p.x) - p[key];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return { x: Math.abs(d) < dead ? 0 : Math.sign(d), err: Math.abs(d) };
  },
  // aim error in pixels for a skill: big when clumsy, small when sharp
  miss(m, px) { return (m.rnd() * 2 - 1) * px * (1 - m.skill); },
  // the team-mates (or rivals) still in play
  mates(g, p) { return g.players.filter((q) => q !== p && !q.dead && !q.out && !q.done); },
  // Games where everyone slides along one line: the stretch p may stop in without covering anyone. Computer
  // players keep their order along the line, so two of them never cross or sit on each other.
  room(g, p, gap) {
    let lo = -1e9, hi = 1e9;
    for (const q of Bot.mates(g, p)) {
      if (!q.bot) continue;
      if (q.x < p.x || (q.x === p.x && q.i < p.i)) lo = Math.max(lo, q.x + gap); else hi = Math.min(hi, q.x - gap);
    }
    if (lo > hi) lo = hi = (lo + hi) / 2;
    return [lo, hi];
  },
  // ...and x moved into that stretch, then beside any person standing there (they may be passed, not covered).
  beside(g, p, x, gap) {
    const [lo, hi] = Bot.room(g, p, gap);
    x = Math.max(lo, Math.min(hi, x));
    for (const q of Bot.mates(g, p)) if (!q.bot && Math.abs(q.x - x) < gap) x = q.x + (p.x < q.x ? -gap : gap);
    return x;
  },
  // Free movement: a push { x, y } away from anyone closer than r, or null. Only the later player of a pair gives
  // way (and always the computer to a person), so two of them don't dodge each other in step.
  shy(g, p, r, ky = 'y') {
    let x = 0, y = 0;
    for (const q of Bot.mates(g, p)) {
      if (q.bot && q.i > p.i) continue;
      const dx = p.x - q.x, dy = p[ky] - q[ky], d = Math.hypot(dx, dy);
      if (d >= r) continue;
      const a = d > 1 ? Math.atan2(dy, dx) : p.i * 2.1 + 0.6, k = 1 - d / r;
      x += Math.cos(a) * k; y += Math.sin(a) * k;
    }
    const n = Math.hypot(x, y);
    return n > 0.02 ? { x: x / n, y: y / n } : null;
  },
  // Corridor games: how fast a computer player p may run (1 = full speed) so that it doesn't run on top of whoever
  // is just ahead of it. D maps a direction to [dx, dy]; kx/ky name the position fields (in tiles).
  queue(p, others, D, kx = 'x', ky = 'y', gap = 1.6) {
    let k = 1;
    for (const q of others) {
      if (q === p) continue;
      const dx = q[kx] - p[kx], dy = q[ky] - p[ky], d = Math.abs(dx) + Math.abs(dy);
      if (d > gap) continue;
      if (d < 0.3) { if (q.bot === false || others.indexOf(q) < others.indexOf(p)) k = Math.min(k, 0.15); continue; } // on one spot: the first goes first
      const way = p.dir && D[p.dir], his = q.dir && D[q.dir];
      if (!way || !his) continue;
      if (dx * way[0] + dy * way[1] > 0.05 && way[0] * his[0] + way[1] * his[1] > -0.5) k = Math.min(k, d < 0.9 ? 0.3 : 0.55);
    }
    return k;
  },
  // Corridor games: the square a runner decides from. Between two squares that is the one it is running toward (the
  // one behind it is gone), unless the way back is shorter: then the direction back. Dm is its distance map.
  from(p, DIRS, dist, kx = 'x', ky = 'y') {
    const x = Math.round(p[kx]), y = Math.round(p[ky]), way = p.dir && DIRS[p.dir];
    if (!way || Math.abs(p[kx] - x) + Math.abs(p[ky] - y) < 0.05) return { x, y };
    const f = way[0] ? p[kx] : p[ky], s = way[0] || way[1], next = s > 0 ? Math.ceil(f) : Math.floor(f), prev = next - s;
    const at = (v) => (way[0] ? [v, y] : [x, v]), [nx, ny] = at(next), [bx, by] = at(prev);
    if (dist(bx, by) + Math.abs(f - prev) + 0.6 < dist(nx, ny) + Math.abs(next - f)) return { x: bx, y: by, back: { x: -way[0], y: -way[1] } };
    return { x: nx, y: ny };
  },
  // Corridor games: the stick for a run down the distance map Dm from square (cx, cy). When a turn is coming up it
  // holds the diagonal (the runner takes the turn as soon as it opens), so it doesn't overshoot the junction
  // between two looks and dither there. DIRS maps a direction to [dx, dy]; dist(x, y) and open(x, y) read the grid.
  corner(cx, cy, first, DIRS, dist, open) {
    const [ax, ay] = DIRS[first];
    let x = cx + ax, y = cy + ay;
    for (let k = 0; k < 4; k++) {
      let best = null, bv = dist(x, y);
      for (const d of Object.values(DIRS)) { const nx = x + d[0], ny = y + d[1]; if (open(nx, ny) && dist(nx, ny) < bv) { bv = dist(nx, ny); best = d; } }
      if (!best) break;
      if (best[0] !== ax || best[1] !== ay) {
        if (best[0] === -ax && best[1] === -ay) break;
        // no earlier opening that way, or it would turn off too soon
        for (let j = 0; j <= k; j++) if (open(cx + ax * j + best[0], cy + ay * j + best[1])) return { x: ax, y: ay };
        return { x: ax + best[0] * 0.9, y: ay + best[1] * 0.9 };
      }
      x += ax; y += ay;
    }
    return { x: ax, y: ay };
  },
  // Shortest ways on a tile grid like bfs, but each square may cost extra (extra(x, y) >= 0): used to keep
  // team-mates on different paths.
  ways(w, h, open, tx, ty, extra) {
    const D = new Array(w * h).fill(1e9);
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return D;
    const C = new Float32Array(w * h).fill(-1), q = [ty * w + tx];
    D[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
      const k = q[i], x = k % w, y = (k - x) / w;
      if (C[k] < 0) C[k] = 1 + extra(x, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = ny * w + nx, v = D[k] + C[k];
        if (D[nk] > v + 1e-6 && open(nx, ny)) { D[nk] = v; q.push(nk); }
      }
    }
    return D;
  },
  // breadth-first distances on a tile grid (open(x, y) says which squares can be entered) from a target
  bfs(w, h, open, tx, ty) {
    const D = new Array(w * h).fill(1e9);
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return D;
    const q = [ty * w + tx]; D[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
      const k = q[i], x = k % w, y = (k - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = ny * w + nx;
        if (D[nk] > D[k] + 1 && open(nx, ny)) { D[nk] = D[k] + 1; q.push(nk); }
      }
    }
    return D;
  },
};
