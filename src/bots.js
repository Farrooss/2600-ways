// Computer players. GPL-3.0-or-later.
//
// A game supports bots by exporting `bot(g, p, m, s)` in its definition. It is called for each
// computer player and returns the buttons it wants: { x, y, a, b } (x/y from -1 to 1). In a game for two
// hands it adds `hands: [lx, ly, rx, ry]`.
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
    lx: 0, ly: 0, rx: 0, ry: 0,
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
          if (o.hands) want.hands = o.hands; // a game for two hands: [lx, ly, rx, ry]
        }
        lift = false;
      } else if (want.tap) lift = true; // tap: one press per look, then let go until the next look
      // a tap lets go of the buttons (and, for hop-per-press games, the direction) after one frame
      const w = lift ? { x: want.holdDir ? want.x : 0, y: want.holdDir ? want.y : 0, a: false, b: false } : want;
      const st = blank();
      st.x = w.x; st.y = w.y; st.a = w.a; st.b = w.b;
      [st.lx, st.ly, st.rx, st.ry] = w.hands || [w.x, w.y, 0, 0];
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
