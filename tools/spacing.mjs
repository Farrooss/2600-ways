// Measures whether players or enemies sit on top of each other, or move in step, in a running game.
// Maintainer tool: used by tests/spacing.mjs, and by capture.mjs and howto.mjs to pick clips worth filming.
//
// SPACING is a script for the page. It adds
//   __actors()  -> who is on screen: { A: [{ id, k: 'p' player | 'e' enemy, x, y, w, h }], scroll, t }, or null
//   __track(dt) -> { feed(__actors()), out }: out.ov = longest time two of them covered each other, and
//                  out.sync = longest time two near each other moved with the same offset, both as
//                  { PP | EE | PE: [seconds, 'who-who'] }; out.ovShare = part of the time any two players overlapped.
// Set window.__curId to the game's id first. Drones in formation, lanes of traffic and split screen aren't counted.
export const SPACING = `
window.__actors = () => {
  const g = window.__w2600.game, id = window.__curId; if (!g || window.__w2600.scene !== 'play' || g.over) return null;
  const A = []; const P = (p, x, y, w, h, off) => { if (!p.dead && !p.out && !p.done && !p.inside) A.push({ id: 'P' + (p.i + 1), k: 'p', x, y, w, h, inv: p.inv > 0 }); };
  let ek = window.__eid ||= new WeakMap(); window.__en ||= 0;
  const E = (e, x, y, w, h, k = 'e') => { if (!ek.has(e)) ek.set(e, ++window.__en); A.push({ id: k + ek.get(e), k, x, y, w, h }); };
  const ps = g.players;
  if (g.split && !(id === 'apex-gp' && window.__splitToo)) return null;
  let scroll = 0, far = false;
  switch (id) {
    case 'vine-runners': ps.forEach((p) => P(p, p.x, p.y - 15, 21, 30)); break;
    case 'firefly-hedge': ps.forEach((p) => P(p, p.x, p.y, 18, 18)); g.spiders.forEach((s) => s.state !== 'nest' && !(s.wait > 0) && E(s, s.x, s.y, 18, 18)); break;
    case 'fuel-river': ps.forEach((p) => P(p, p.x, p.y, 22, 22)); scroll = g.scroll; break;
    case 'descent-wave': ps.forEach((p) => P(p, p.x, p.y, 24, 14)); break;
    case 'skyguard': ps.forEach((p) => P(p, p.x, p.y, 16, 16)); break;
    case 'drift-field': ps.forEach((p) => P(p, p.x, p.y, 20, 20)); break;
    case 'iron-yard': ps.forEach((p) => P(p, p.x, p.y, 22, 22)); g.enemies.forEach((e) => E(e, e.x, e.y, 22, 22)); break;
    case 'fuse-catch': ps.forEach((p) => P(p, p.x, p.y + 20, 44, 40)); break;
    case 'shaft-rescue': ps.forEach((p) => P(p, p.x, p.y - 10, 14, 20)); break;
    case 'maze-dash': ps.forEach((p) => P(p, p.x * 16, p.y * 16, 14, 14)); (g.hunters || []).forEach((h) => E(h, h.x * 16, h.y * 16, 14, 14)); (g.sparks || []).forEach((h) => E(h, h.x * 16, h.y * 16, 12, 12, 's')); break;
    case 'floe-builder': ps.forEach((p) => P(p, p.x, p.y - 9, 18, 18)); g.critters.forEach((c) => E(c, c.x, g.rows[c.row].y, 18, 14)); break;
    case 'jungle-strike': ps.forEach((p) => P(p, p.x, p.wy - g.cam, 18, 20)); g.enemies.forEach((e) => { const y = e.wy - g.cam; y > 0 && y < 360 && E(e, e.x, y, 18, 20); }); break;
    case 'apex-gp': ps.forEach((p) => P(p, p.wx - g.cam, p.y, 30, 22)); g.traffic.forEach((c) => { const x = c.wx - g.cam; x > 0 && x < 640 && E(c, x, c.y, 30, 18); }); scroll = g.split ? ps[0].wx : g.cam; break;
    case 'night-drive': ps.forEach((p) => P(p, 320 + p.lat * 270, 330, 56, 30)); scroll = g.roads[0].dist; break;
    case 'crossing-rush': ps.forEach((p) => P(p, p.x, 36 + p.row * 24, 20, 20)); break;
    case 'volt-maze': ps.forEach((p) => P(p, p.x, p.y, 14, 20)); g.robots.forEach((e) => E(e, e.x, e.y, 16, 20)); break;
    case 'rink-rally': ps.forEach((p) => P(p, p.x, p.y, 28, 28)); g.ai.forEach((e) => E(e, e.x, e.y, 28, 28)); break;
    case 'hive-breaker': ps.forEach((p) => P(p, p.x, p.y, 20, 16)); break;
    case 'squid-dive': ps.forEach((p) => { if (p.y > g.cam - 1 && p.y < g.cam + 23) P(p, p.x * 16, p.y * 16, 14, 14); }); break;
    case 'four-walls': ps.forEach((p) => (p.side < 2 ? P(p, p.pos, p.side ? 34 : 344, 60, 6) : P(p, p.side === 2 ? 24 : 616, p.pos, 6, 60))); far = true; break; // opposite paddles that move alike are in step too
    default: return null;
  }
  return { A, scroll, far, t: g.t };
};
// Tracker: feed(samples at dt s) -> longest overlap and in-step runs per pair
window.__track = (dt) => {
  const ov = {}, sy = {}, hist = []; let N = 0, ovF = 0;
  const res = { ov: {}, sync: {} };
  const kind = (a, b) => (a.k === 'p' && b.k === 'p' ? 'PP' : a.k !== 'p' && b.k !== 'p' ? 'EE' : 'PE');
  return {
    feed(s) {
      if (!s) { hist.length = 0; for (const k in ov) ov[k].run = 0; for (const k in sy) sy[k].run = 0; return; }
      N++;
      const seen = new Set();
      const M = new Map(s.A.map((a) => [a.id, a])); hist.push({ M, scroll: s.scroll });
      const L = Math.round(1 / dt); if (hist.length > L + 1) hist.shift();
      let any = false;
      for (let i = 0; i < s.A.length; i++) for (let j = i + 1; j < s.A.length; j++) {
        const a = s.A[i], b = s.A[j], key = a.id + '-' + b.id, kd = kind(a, b);
        const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y), hit = dx < 0.72 * (a.w + b.w) / 2 && dy < 0.72 * (a.h + b.h) / 2;
        const o = (ov[key] ||= { run: 0, gap: 0, kd });
        if (hit) { o.run += dt + o.gap; o.gap = 0; any = any || kd === 'PP'; } else if (o.run) { o.gap += dt; if (o.gap > 0.2) { o.run = 0; o.gap = 0; } }
        if (o.run > ((res.ov[kd] || [0])[0])) res.ov[kd] = [+o.run.toFixed(2), key];
        seen.add(key);
        // in step: over the last second both travelled > 25 px and their offset stayed within 4 px; near each other
        if (hist.length > L && kd !== 'PE') {
          let ok = true, tr = 0, pa = null; const x0 = hist[0].M.get(a.id), y0 = hist[0].M.get(b.id);
          if (!x0 || !y0) ok = false; else {
            const ox = x0.x - y0.x, oy = x0.y - y0.y;
            for (const h of hist) { const p = h.M.get(a.id), q = h.M.get(b.id); if (!p || !q || Math.abs(p.x - q.x - ox) > 4 || Math.abs(p.y - q.y - oy) > 4) { ok = false; break; } if (pa) tr += Math.hypot(p.x - pa.x, p.y - pa.y); pa = p; }
            tr += Math.abs(hist[hist.length - 1].scroll - hist[0].scroll);
          }
          const near = s.far || Math.hypot(a.x - b.x, a.y - b.y) < 130;
          const q = (sy[key] ||= { run: 0 });
          if (ok && near && tr > 25) q.run += q.run ? dt : 1; else q.run = 0;
          if (q.run > ((res.sync[kd] || [0])[0])) res.sync[kd] = [+q.run.toFixed(2), key];
        }
      }
      for (const k in ov) if (!seen.has(k)) { ov[k].run = 0; ov[k].gap = 0; }
      if (any) ovF++;
    },
    get out() { return { ...res, ovShare: +(ovF / Math.max(1, N)).toFixed(3), secs: +(N * dt).toFixed(1) }; },
  };
};
`;

// Runs in the page: starts `id` with the same seed every time (new = another game) and returns how it went for
// `clip` frames after `warm` frames. Lower `bad` is better: 0 = nobody covers anybody for long or moves in step,
// everybody is in play and points are scored.
export const REHEARSE = `
window.__seeded = (seed, fn) => {
  const d0 = Date.now; let s = 1 + seed * 7919; // (Math.random stays seeded: some games use it while they run)
  Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); Date.now = () => 1767225600000 + seed * 104729;
  try { return fn(); } finally { Date.now = d0; }
};
window.__rehearse = (start, warm, clip, every = 5) => {
  const w = window.__w2600; start();
  const T = window.__track(every / 60), n0 = () => w.game.players.filter((p) => !p.out).length;
  for (let f = 0; f < warm; f += 10) w.step(10);
  if (w.scene !== 'play') return { bad: 99 };
  const g = w.game, all = g.players.length; let gone = 0, close = 0, idle = 0, k = 0, last = null; const s0 = g.score, l0 = g.level;
  for (let f = 0; f < clip; f += every, k++) {
    w.step(every);
    if (w.scene !== 'play' || w.game !== g || g.over) return { bad: 50 };
    const now = window.__actors(); T.feed(now);
    // how much of the time players stick together (nose to tail, wing to wing)
    if (now) { const P = now.A.filter((a) => a.k === 'p'); let c = 0, n = 0; P.forEach((a, i) => P.forEach((b, j) => { if (j > i) { n++; if (Math.abs(a.x - b.x) < 1.7 * a.w && Math.abs(a.y - b.y) < 1.7 * a.h) c++; } })); if (n) close += c / n; }
    if (now && last && /maze|hedge/.test(window.__curId)) { const L = new Map(last.map((a) => [a.id, a])); idle += now.A.filter((a) => a.k === 'p' && L.has(a.id) && Math.hypot(a.x - L.get(a.id).x, a.y - L.get(a.id).y) < 1).length / all; }
    last = now && now.A;
    gone += g.players.some((p) => p.inv > 0) ? 0.25 : 0; // blinking
    gone += g.players.filter((p) => p.dead || p.out).length / all;
  }
  const o = T.out, v = (m, x) => ((o[m][x] || [0])[0]), past = (x, a) => Math.max(0, x - a);
  const bad = past(v('ov', 'PP'), 0.35) * 4 + past(v('ov', 'EE'), 0.35) * 3 + past(v('ov', 'PE'), 0.5) + past(v('sync', 'PP'), 1) * 1.5 + past(v('sync', 'EE'), 1.2) + o.ovShare * 3
    + (gone / k) * 3 + past(close / k, 0.05) * 3 + past(idle / k, 0.1) * 3 + (g.score > s0 || g.versus ? 0 : 1) + (g.level > l0 ? 0.5 : 0);
  return { bad: +bad.toFixed(2), ov: o.ov, sync: o.sync, share: o.ovShare, gone: +(gone / k).toFixed(2), close: +(close / k).toFixed(2) };
};
// Nobody close to anybody right now, everybody in play, no banner: a good moment for a still.
window.__clear = () => {
  const g = window.__w2600.game, s = window.__actors();
  if (g.players.some((p) => p.dead || p.out || p.inv > 0)) return false;
  if (!s) return true;
  return s.A.every((a, i) => s.A.every((b, j) => j <= i || Math.abs(a.x - b.x) > (a.w + b.w) * 0.6 || Math.abs(a.y - b.y) > (a.h + b.h) * 0.6));
};
`;
