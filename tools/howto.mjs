// Makes the step-by-step "How to play" GIFs in docs/media/howto/ and the versus GIFs in
// docs/media/versus/. Maintainer tool, not part of the game.
// Usage: serve dist/ on :8123, then  NODE_PATH=$(npm root -g) node tools/howto.mjs [only-id]
// Needs Playwright and ffmpeg. Also writes tools/howto.json (the captions) for tools/gen_game_docs.py.
//
// Each step: a setup that puts the game in the right situation, and a bot that plays it,
// so the clip shows exactly what the caption says. Functions run inside the page.
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const url = process.env.URL || 'http://localhost:8123/';
const only = process.argv[2] || null;
const OUT = root + 'docs/media/howto/';
const VS = root + 'docs/media/versus/';
const tmp = root + '.capture/howto/';

// Helpers available to setups and bots as H.
const HELPERS = `
window.H = {
  to(p, x, y, dead = 4) { return { x: x == null || Math.abs(x - p.x) < dead ? 0 : Math.sign(x - p.x), y: y == null || Math.abs(y - p.y) < dead ? 0 : Math.sign(y - p.y) }; },
  near(p, list, key = (o) => [o.x, o.y]) { let b = null, bd = 1e9; for (const o of list || []) { const [x, y] = key(o); const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; b = o; } } return b; },
  // steer a rotating vehicle (angle p.a) toward a point: returns turn sign and the angle error
  turn(p, x, y) { let d = Math.atan2(y - p.y, x - p.x) - p.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return { x: Math.abs(d) < 0.06 ? 0 : Math.sign(d), err: Math.abs(d) }; },
  // breadth-first distances on a tile grid (0 = open) from a target cell
  bfs(tiles, tx, ty) {
    const h = tiles.length, w = tiles[0].length, D = tiles.map((r) => r.map(() => 1e9));
    const q = [[tx, ty]]; D[ty][tx] = 0;
    while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy; if (ny >= 0 && ny < h && nx >= 0 && nx < w && !tiles[ny][nx] && D[ny][nx] > D[y][x] + 1) { D[ny][nx] = D[y][x] + 1; q.push([nx, ny]); } } }
    return D;
  },
  downhill(D, p) { const cx = Math.round(p.x), cy = Math.round(p.y); let best = null, bd = D[cy] ? D[cy][cx] : 1e9; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const v = D[cy + dy] && D[cy + dy][cx + dx]; if (v != null && v < bd) { bd = v; best = { x: dx, y: dy }; } } return best || { x: 0, y: 0 }; },
  pulse(t, n = 8) { return t % n < n / 2; },
  mem: {},
};
`;

const S = {}; // id -> [{ cap, players, setup, bot, warm, rec }]
const step = (id, cap, o = {}) => (S[id] ||= []).push({ cap, ...o });

// ---------------- Vine Runners ----------------
step('vine-runners', 'Run with left and right. Run off the edge of the screen to reach the next part of the jungle; the bar at the bottom is a map of all 24 screens.', {
  setup: (g) => { g.players[0].x = 470; },
  bot: () => ({ x: 1 }), rec: 150,
});
step('vine-runners', 'Jump with A (or up) over logs, fires and snakes.', {
  setup: (g) => { g.world[1].kind = 'fire'; g.world[1].treasure = null; g.enter(1, 1); g.players[0].x = 170; },
  bot: (i, g, p) => ({ x: 1, a: p.x > 268 && p.x < 280 }), rec: 140,
});
step('vine-runners', 'At a tar pit, jump into the swinging vine to grab it. Ride it across, let go with A or down, and pick up the treasure.', {
  setup: (g) => { g.world[1].kind = 'pit'; g.world[1].treasure = { x: 540, got: false, kind: 'gem' }; g.enter(1, 1); g.players[0].x = 180; },
  bot: (i, g, p, t) => {
    const tip = g.vineTip();
    if (p.vine) return { a: tip.x > 425 && tip.vx > 0 };
    if (p.x < 226 && p.ground) return { x: 1 };
    if (p.ground && p.x < 300) return { x: 0, a: tip.vx < 0 && tip.x > 300 && tip.x < 318 };
    return { x: p.ground && p.x > 400 ? 1 : p.ground ? 0 : 1 };
  }, rec: 280,
});

// ---------------- Firefly Hedge ----------------
// Fly to the nearest dew (or, with chase, a scared spider, or the beetle); tiles other than 0 are hedges.
const hedgeBot = (chase, beetle) => (i, g, p) => {
  const H = window.H, me = { x: Math.round(p.gx), y: Math.round(p.gy) };
  let goal = null;
  if (beetle && g.beetle) goal = { x: Math.round(g.beetle.gx), y: Math.round(g.beetle.gy) };
  if (!goal && chase) { const s = g.spiders.find((s) => s.state === 'scared'); if (s) goal = { x: Math.round(s.gx), y: Math.round(s.gy) }; }
  if (!goal) { const D = H.bfs(g.tiles, me.x, me.y); let bd = 1e9; for (let y = 0; y < g.th; y++) for (let x = 0; x < g.tw; x++) if (g.dew[y][x] && D[y][x] < bd) { bd = D[y][x]; goal = { x, y }; } }
  if (!goal || goal.x < 0 || goal.x >= g.tw) return {};
  return H.downhill(H.bfs(g.tiles, goal.x, goal.y), me);
};
const hedgeSteps = (id) => {
  step(id, 'Fly along the paths and gather every drop of dew. Press a direction early: your firefly turns at the next opening.', {
    setup: (g) => { g.freeze = 0; g.spiders.forEach((s) => (s.wait = 99)); },
    bot: 'hedgeBot(false)', rec: 150,
  });
  step(id, 'Spiders creep out of the web and hunt you. Eat a moonflower: for a few seconds they turn pale and flee, and you can catch them for 200, 400, 800 and 1,600 points.', {
    setup: (g) => {
      g.freeze = 0; g.spiders.forEach((s) => (s.wait = 99));
      const fy = g.dew.findIndex((r, y) => y > 6 && r[1] === 2), p = g.players[0];
      p.gx = 5; p.gy = fy; p.dir = 'l'; p.want = 'l'; g.sync(p);
      const s = g.spiders[0]; s.state = 'out'; s.gx = 12; s.gy = fy; s.dir = 'l'; g.sync(s);
    },
    bot: 'hedgeBot(true)', rec: 200,
  });
};
hedgeSteps('firefly-hedge');
step('firefly-hedge', 'The side tunnels lead round to the other edge of the garden.', {
  setup: (g) => { g.freeze = 0; g.spiders.forEach((s) => (s.wait = 99)); const p = g.players[0], y = [...g.tunnelRows][0]; p.gx = 4; p.gy = y; p.dir = 'l'; p.want = 'l'; g.sync(p); },
  bot: () => ({ x: -1 }), rec: 110,
});
// part two (from garden 4)
step('firefly-hedge', 'After three gardens, part two begins: a new garden every time. Thorn gates take turns: one set opens while the other shuts, every 4 seconds.', {
  setup: (g) => { g.newGarden(6); g.freeze = 0; g.spiders.forEach((s) => (s.wait = 99)); g.gateT = 2; },
  bot: 'hedgeBot(false)', rec: 220,
});
step('firefly-hedge', 'In part two spiders spin sticky webs that slow you down. Moonlight melts them all.', {
  setup: (g) => {
    g.newGarden(4);
    g.freeze = 0; g.spiders.forEach((s) => (s.wait = 99));
    const fy = g.dew.findIndex((r, y) => y > 6 && r[1] === 2), p = g.players[0];
    p.gx = 9; p.gy = fy; p.dir = 'l'; p.want = 'l'; g.sync(p);
    g.webs = [4, 6, 7].map((x) => ({ x, y: fy, t: 30 })).concat([{ x: 12, y: 1, t: 30 }, { x: 20, y: 5, t: 30 }]);
  },
  bot: () => ({ x: -1 }), rec: 170,
});
step('firefly-hedge', 'A beetle runs away from you and drops seeds (50 each). Corner it for its berry before it leaves through a tunnel.', {
  setup: (g) => { g.newGarden(4); g.freeze = 0; g.spiders.forEach((s) => (s.wait = 99)); g.beetleT = 0; const p = g.players[0], y = [...g.tunnelRows][0]; p.gx = 6; p.gy = y; p.dir = 'l'; p.want = 'l'; g.sync(p); },
  bot: 'hedgeBot(false, true)', rec: 220,
});
step('firefly-hedge', 'A short story leads into part two and goes on after every second garden. Press A to skip it.', {
  setup: (g) => { g.level = 3; g.interlude = { act: 0, t: 0, part2: true }; },
  bot: () => ({}), rec: 240,
});

// ---------------- Fuel River ----------------
const riverBot = (fire) => (i, g, p) => {
  const row = g.rowAt(p.wy + 50);
  const lanes = row.il != null ? [(row.l + row.il) / 2, (row.ir + row.r) / 2] : [(row.l + row.r) / 2];
  const tx = lanes.sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0];
  const fuel = fire ? null : g.ents.find((e) => e.type === 'fuel' && e.wy > p.wy && e.wy < p.wy + 200);
  const gx = fuel ? fuel.x : tx;
  return { x: Math.abs(gx - p.x) < 4 ? 0 : Math.sign(gx - p.x), a: fire && window.H.pulse(g.t * 60 | 0, 6) };
};
step('fuel-river', 'Steer left and right up the river and keep off the banks. Up speeds the squad up, down slows it.', { bot: 'riverBot(false)', warm: 30, rec: 150 });
step('fuel-river', 'Shoot boats, helicopters and jets with A, or fly around them.', { bot: 'riverBot(true)', warm: 260, rec: 150 });
step('fuel-river', 'Fly over a FUEL depot to refill the shared tank (the FUEL bar, top right). Shooting a depot destroys it.', {
  setup: (g) => { const p = g.players[0]; g.fuel = 0.3; const wy = p.wy + 150, row = g.rowAt(wy); g.ents.push({ type: 'fuel', wy, x: row.il != null ? (row.l + row.il) / 2 : (row.l + row.r) / 2, dir: 1, active: false }); },
  bot: 'riverBot(false)', rec: 160,
});
step('fuel-river', 'Blow up the bridge at the end of each section to fly on to the next one.', {
  setup: (g) => { const e = g.ents.find((e) => e.type === 'bridge'); g.scroll = e.wy - 300; for (const p of g.players) g.spawn(p); },
  bot: 'riverBot(true)', rec: 120,
});

// ---------------- Descent Wave ----------------
const waveBot = (i, g, p, t) => {
  const al = g.aliens.filter((a) => a.alive);
  // lead the target: the formation's speed depends on how many are left
  const interval = Math.max(0.03, (0.05 + 0.6 * (al.length / 55)) / (g.diff.speed * (1 + g.level * 0.08)));
  const aimX = (a) => a.x + g.dir * (6 / interval) * ((p.y - a.y) / 420);
  const a = al.filter((a) => !al.some((o) => o !== a && Math.abs(o.x - a.x) < 4 && o.y > a.y)).sort((x, y) => Math.abs(aimX(x) - p.x) - Math.abs(aimX(y) - p.x))[0];
  if (!a) return {};
  const ax = aimX(a);
  return { x: Math.abs(ax - p.x) > 4 ? Math.sign(ax - p.x) : 0, a: Math.abs(ax - p.x) < 8 };
};
step('descent-wave', 'Move left and right and fire with A. You have one shot on screen at a time (two on Story and Easy).', { bot: waveBot, warm: 40, rec: 150 });
step('descent-wave', 'Take cover under the bunkers. Bombs and shots chip them away, so they don\'t last.', {
  bot: (i, g, p, t) => ({ x: Math.abs(p.x - 260) > 3 ? Math.sign(260 - p.x) : 0, a: t % 50 === 0 }), warm: 300, rec: 150,
});
step('descent-wave', 'The formation steps down at each edge and speeds up as it thins out. Shoot every drone to start the next wave.', {
  setup: (g) => { g.aliens.forEach((a, k) => { a.alive = k === 46 || k === 49 || k === 52; }); },
  bot: waveBot, rec: 320,
});

// ---------------- Skyguard ----------------
const skyBot = (fire) => (i, g, p, t) => {
  const ms = g.missiles.slice().sort((a, b) => b.y - a.y), m = ms[0];
  if (!m) return { x: 0, y: 0 };
  const tx = m.x + m.vx * 45, ty = m.y + m.vy * 45, d = Math.hypot(tx - p.x, ty - p.y);
  return { ...window.H.to(p, tx, ty, 8), a: fire && d < 24 && t % 20 === 0 };
};
step('skyguard', 'Missiles fall on your towns. Move your crosshair across the sky with the stick or arrows.', { bot: 'skyBot(false)', warm: 200, rec: 120 });
step('skyguard', 'Press A to fire: an interceptor flies from your base to the crosshair and explodes. The blast stops any missile it touches.', { bot: 'skyBot(true)', warm: 200, rec: 160 });
step('skyguard', 'Stop the last missiles to end the wave. Every town and interceptor left over earns bonus points.', {
  setup: (g) => { g.toSpawn = 0; g.launch(220, 24); g.launch(430, 24); },
  bot: 'skyBot(true)', rec: 300,
});

// ---------------- Drift Field ----------------
const driftAim = (i, g, p, t) => {
  const r = window.H.near(p, g.rocks);
  if (!r) return {};
  const s = window.H.turn(p, r.x, r.y);
  return { x: s.x, y: Math.hypot(r.x - p.x, r.y - p.y) > 200 && s.err < 0.4 ? -1 : 0, a: s.err < 0.15 && t % 8 === 0 };
};
step('drift-field', 'Turn with left and right, thrust with up, brake with down. Fly off one edge and you come back on the other.', {
  bot: (i, g, p, t) => ({ x: t % 60 < 20 ? 1 : 0, y: t % 60 >= 20 ? -1 : 0 }), rec: 150,
});
step('drift-field', 'Fire with A. Big rocks split into two smaller, faster ones; the smallest break up for good.', { bot: driftAim, warm: 20, rec: 160 });
step('drift-field', 'In a tight spot, press B to jump into hyperspace: you reappear somewhere random.', {
  setup: (g) => { const p = g.players[0]; g.rocks.slice(0, 3).forEach((r, k) => { const a = k * 2.1; r.x = p.x + Math.cos(a) * 140; r.y = p.y + Math.sin(a) * 110; r.vx = -Math.cos(a) * 70; r.vy = -Math.sin(a) * 70; }); },
  bot: (i, g, p, t) => ({ b: t === 50 || t === 51 }), rec: 120,
});

// ---------------- Iron Yard ----------------
const tankAim = (rivals) => (i, g, p, t) => {
  const list = rivals ? g.players.filter((q) => q !== p && !q.dead) : g.enemies;
  const e = window.H.near(p, list);
  if (!e) return {};
  // no clear shot: drive around the walls for a bit
  if (rivals && !g.lineOfSight(p, e)) return { x: (t + i * 40) % 90 < 22 ? 1 : 0, y: -1 };
  const s = window.H.turn(p, e.x, e.y), d = Math.hypot(e.x - p.x, e.y - p.y);
  return { x: s.x, y: s.err < 0.5 && d > 140 ? -1 : 0, a: s.err < 0.12 && t % 14 === 0 };
};
step('iron-yard', 'Up drives forward, down backs up, left and right turn your tank.', {
  bot: (i, g, p, t) => ({ x: t > 40 && t < 70 ? 1 : t > 110 && t < 130 ? -1 : 0, y: -1 }), rec: 160,
});
step('iron-yard', 'Fire with A, two shells at a time. Shells bounce once off walls, so you can shoot around corners.', { bot: 'tankAim(false)', warm: 20, rec: 170 });
step('iron-yard', 'Destroy every tank in the squad. The next squad brings a new yard and more tanks.', {
  setup: (g) => { const p = g.players[0]; g.enemies = g.enemies.slice(0, 1); const e = g.enemies[0]; e.x = p.x + 200; e.y = p.y; e.hp = 1; e.cool = 5; },
  bot: 'tankAim(false)', rec: 170,
});

// ---------------- Fuse Catch ----------------
const catchBot = (miss) => (i, g, p, t) => {
  const bs = g.bombs.slice().sort((a, b) => b.y - a.y), b = bs[0];
  if (miss && t > 90 && t < 160) return { x: b && b.x > 320 ? -1 : 1 };
  return { x: b ? (Math.abs(b.x - p.x) < 6 ? 0 : Math.sign(b.x - p.x)) : 0 };
};
step('fuse-catch', 'The bomber drops fuses from the roof. Move your buckets left and right to catch them.', { bot: 'catchBot(false)', warm: 120, rec: 150 });
step('fuse-catch', 'Every fuse you catch scores. Miss one and every fuse on screen goes off, and you lose a bucket.', { bot: 'catchBot(true)', warm: 120, rec: 260 });
step('fuse-catch', 'Catch the whole wave and the next one comes faster.', {
  setup: (g) => { g.toDrop = 4; }, bot: 'catchBot(false)', warm: 60, rec: 330,
});

// ---------------- Four Walls ----------------
const paddleBot = (i, g, p) => {
  const b = window.H.near(p.side < 2 ? { x: p.pos, y: p.side === 0 ? 330 : 30 } : { x: p.side === 2 ? 20 : 620, y: p.pos }, g.balls.filter((b) => !b.held));
  const held = g.balls.some((b) => b.held === p);
  if (!b) return { a: held };
  const want = p.side < 2 ? b.x : b.y, s = Math.abs(want - p.pos) < 6 ? 0 : Math.sign(want - p.pos);
  return p.side < 2 ? { x: s, a: held } : { y: s, a: held };
};
step('four-walls', 'Your paddle guards your wall. Press A to serve the ball.', { bot: (i, g, p, t) => ({ a: t === 40 || t === 41, ...(t > 41 ? paddleBot(i, g, p) : {}) }), rec: 150 });
step('four-walls', 'Keep the ball from passing your paddle. Where it hits the paddle sets its angle, so aim at the bricks.', { bot: paddleBot, warm: 200, rec: 170 });
step('four-walls', 'Faint dots show where the ball is going and, in your colour, how it will bounce off your paddle. Move to swing the line onto a crystal: it blows up the bricks round it.', { bot: paddleBot, warm: 90, rec: 170 });
step('four-walls', 'Catch the power-ups that fall from capsule bricks: extra balls, guns, laser, a wide paddle or a fireball.', {
  setup: (g) => { const p = g.players[0]; g.items = [{ x: p.pos + 40, y: 230, kind: 'gun', side: 0, t: 0 }]; },
  bot: (i, g, p) => (g.items.length ? { x: Math.sign(g.items[0].x - p.pos) * (Math.abs(g.items[0].x - p.pos) > 4) } : paddleBot(i, g, p)), rec: 200,
});
step('four-walls', 'When only a few bricks are left the gem glows: hit it to bring the whole fortress down.', {
  setup: (g) => { const p = g.players[0]; g.bricks = []; g.balls = [{ x: 300, y: 300, vx: 30, vy: -240, owner: p }]; },
  bot: paddleBot, rec: 150,
});

// ---------------- Shaft Rescue ----------------
const firstWall = (g) => { for (let y = 1; y < g.rows; y++) for (let x = 2; x < 30; x++) if (g.map[y][x] === 2 && g.map[y - 1][x] !== 2) return { x, y }; return null; };
const placeBeside = (g, w) => { const p = g.players[0]; let y = w.y; while (g.map[y + 1] && g.map[y + 1][w.x] === 2) y++; p.x = (w.x - 3) * 20 + 10; p.y = (y + 1) * 20 - 2; p.vy = 0; p.face = 1; g.cam = Math.max(0, Math.min(p.y - 200, g.rows * 20 - 338)); };
step('shaft-rescue', 'Hold up to spin your rotor and fly; let go to sink. Steer with left and right.', {
  bot: (i, g, p, t) => ({ x: t < 60 ? 1 : t < 100 ? 0 : -1, y: t % 50 < 20 ? -1 : 0 }), rec: 160,
});
step('shaft-rescue', 'Hold A for your helmet laser. It zaps bats and spiders, and slowly burns through orange walls.', {
  setup: (g) => { const w = firstWall(g); if (w) placeBeside(g, w); }, bot: () => ({ a: true }), rec: 150,
});
step('shaft-rescue', 'Or press B to drop dynamite, which blasts a wall in one go. Get well clear before it goes off!', {
  setup: (g) => { const w = firstWall(g); if (w) { placeBeside(g, w); g.players[0].x += 30; } },
  bot: (i, g, p, t) => ({ b: t === 10 || t === 11, x: t > 14 && t < 60 ? -1 : 0 }), rec: 160,
});
step('shaft-rescue', 'Find the trapped miner at the bottom of the shaft to finish it. Watch the shared POWER: it runs down all the time.', {
  setup: (g) => { const p = g.players[0], m = g.miner; p.x = m.x + (m.x > 320 ? -70 : 70); p.y = m.y + 10; p.vy = 0; g.critters = []; g.cam = Math.max(0, Math.min(p.y - 200, g.rows * 20 - 338)); },
  bot: (i, g, p) => (g.miner ? { x: Math.sign(g.miner.x - p.x) } : {}), rec: 120,
});

// ---------------- Maze Dash ----------------
const mazeBot = (target) => (i, g, p) => {
  const tg = target(g, p);
  if (!tg) return {};
  const key = tg.x + ',' + tg.y + ',' + g.level;
  const m = window.H.mem;
  if (m.mazeKey !== key) { m.mazeKey = key; m.D = window.H.bfs(g.tiles, tg.x, tg.y); }
  return window.H.downhill(m.D, p);
};
const toExit = (g) => ({ x: g.tw - 1, y: g.exitRow });
step('maze-dash', 'Run through the maze with the stick or arrows. You keep running until a wall stops you, and you turn at junctions.', {
  bot: 'mazeBot((g, p) => g.gems.find((m) => !m.got) || toExit(g))', rec: 150,
});
step('maze-dash', 'Grab the gems for points. There are no enemies in co-op, just you, your team and the clock.', {
  bot: 'mazeBot((g, p) => { const left = g.gems.filter((m) => !m.got); return left.sort((a, b) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - Math.abs(b.y - p.y))[0] || toExit(g); })', warm: 60, rec: 170,
});
step('maze-dash', 'Leave through the open gap in the right-hand wall. When every player is out, the next maze starts.', {
  setup: (g) => { const p = g.players[0], D = window.H.bfs(g.tiles, g.tw - 1, g.exitRow); let best = null; for (let y = 0; y < g.th; y++) for (let x = 0; x < g.tw; x++) if (D[y][x] >= 14 && D[y][x] <= 18 && !best) best = { x, y }; if (best) { p.x = best.x; p.y = best.y; } g.hunters.forEach((h) => { h.x = 1; h.y = 1; }); },
  bot: 'mazeBot(toExit)', rec: 230,
});

// ---------------- Floe Builder ----------------
const floeBot = (i, g, p, t) => {
  const m = window.H.mem;
  if (p.jump) return {};
  if (m.dir == null) m.dir = 1;
  const go = (to) => { if (to < 0) return true; const row = g.rows[to], dx = row.dir * row.speed * 0.38; return [-8, 0, 8].every((o) => g.onFloe({ ...row, off: row.off + 0 }, p.x - dx + o)); };
  if (m.wait > 0) { m.wait--; return {}; }
  if (p.row === 3) m.dir = -1;
  if (p.row < 0 && m.dir < 0) m.dir = 1;
  const to = p.row + m.dir;
  if (go(to)) { m.wait = 6; return m.dir > 0 ? { y: 1 } : { y: -1 }; }
  return {};
};
step('floe-builder', 'Press down to jump onto the ice. Each white row you land on turns blue and adds a block to your igloo.', {
  setup: () => { window.H.mem.dir = 1; }, bot: floeBot, rec: 170,
});
step('floe-builder', 'Hop up and down the rows as they drift. Miss a floe and you fall in. A reverses your row, but costs a block.', {
  setup: () => { window.H.mem.dir = 1; }, bot: floeBot, warm: 150, rec: 170,
});
step('floe-builder', 'When the igloo is complete, go back up to the shore and walk in through the door before the temperature hits zero.', {
  setup: (g) => { const p = g.players[0]; g.blocks = 16; p.x = 430; }, bot: () => ({ x: 1 }), rec: 120,
});

// ---------------- Jungle Strike ----------------
const strikeBot = (i, g, p, t) => {
  const e = window.H.near(p, g.enemies, (o) => [o.x, o.wy]);
  const up = { x: 0, y: t % 40 < 30 ? -1 : 0 };
  if (!e || Math.hypot(e.x - p.x, e.wy - p.wy) > 220) return { ...up, a: false };
  const dx = e.x - p.x, dy = e.wy - p.wy;
  return { x: Math.abs(dx) > 20 ? Math.sign(dx) : 0, y: Math.abs(dy) > 20 ? Math.sign(dy) : 0, a: true };
};
step('jungle-strike', 'Move in any direction. The screen scrolls up as the team pushes ahead.', { bot: (i, g, p, t) => ({ x: t % 80 < 40 ? 0.6 : -0.6, y: -1 }), rec: 150 });
step('jungle-strike', 'A fires the way you are moving. Shoot the soldiers before they shoot you.', { bot: strikeBot, warm: 200, rec: 170 });
step('jungle-strike', 'B throws a grenade over trees and rocks. Grenades take out gun turrets and break open prisoner cages and supply caches.', {
  setup: (g) => { const p = g.players[0], tr = g.turrets.slice().sort((a, b) => b.wy - a.wy)[0]; if (!tr) return; g.cam = tr.wy - 120; p.x = tr.x; p.wy = tr.wy + 110; p.ax = 0; p.ay = -1; g.unblock(p); g.enemies = []; },
  bot: (i, g, p, t) => ({ b: t === 20 || t === 21 || t === 70 || t === 71, y: t === 10 ? -1 : 0 }), rec: 150,
});

// ---------------- Brick Rain ----------------
// The game's own computer player, looking every 6 frames (one press per look).
const brickAuto = (i, g, p, t) => {
  const m = (window.H.mem[i] ||= { rnd: () => 0.5, skill: 0.95, k: 0 });
  if ((m.k = (m.k || 0) + 1) % 6) return {};
  return g.constructor.bot(g, p, m) || {};
};
step('brick-rain', 'Slide the falling brick with left and right and turn it with A or B. Press down to make it fall faster, or up to drop it straight down.', { bot: 'brickAuto', rec: 200 });
step('brick-rain', 'Fill a whole row and it melts away. Two, three or four rows at once score much more.', {
  setup: (g) => {
    const w = g.wells[0], R = w.cells.length, ks = 'OTSZJLI';
    for (let y = R - 4; y < R; y++) for (let x = 0; x < w.cols; x++) w.cells[y][x] = x === w.cols - 1 ? null : ks[(x + y) % 7];
    g.players[0].next = 'I';
  },
  bot: 'brickAuto', rec: 170,
});
step('brick-rain', 'Together, everyone drops their own bricks into one wide well at the same time. Your brick is ringed in your colour, with an outline where it will land.', { players: 3, bot: 'brickAuto', warm: 240, rec: 220 });

// ---------------- Apex Grand Prix ----------------
const raceBot = (i, g, p) => {
  const ahead = g.traffic.filter((c) => c.wx - p.wx > -10 && c.wx - p.wx < 170 && Math.abs(c.y - p.y) < 26).sort((a, b) => a.wx - b.wx)[0];
  const [lo, hi] = g.bounds(p.wx + 120), mid = (lo + hi) / 2;
  let ty = mid;
  if (ahead) ty = ahead.y > p.y ? Math.max(lo + 14, ahead.y - 40) : Math.min(hi - 14, ahead.y + 40);
  return { a: true, y: Math.abs(ty - p.y) < 5 ? 0 : Math.sign(ty - p.y) };
};
step('apex-gp', 'Hold A (or right) to speed up, B (or left) to brake. Up and down change lanes.', { bot: raceBot, rec: 150 });
step('apex-gp', 'Steer around the other cars and the oil spills: a bump or a skid slows you right down.', { bot: raceBot, warm: 300, rec: 170 });
step('apex-gp', 'Pass each checkpoint for more time on the clock. On narrow bridges, touching the rail is a crash.', {
  setup: (g) => { const p = g.players[0]; p.wx = g.nextCP - 420; p.v = 300; g.cam = p.wx - 60; g.traffic = []; g.spawnX = g.cam + 700; },
  bot: raceBot, rec: 120,
});

// ---------------- Night Drive ----------------
const driveBot = (i, g, p) => {
  const c = (p.road || g).traffic.filter((c) => c.z > 0 && c.z < 180).sort((a, b) => a.z - b.z)[0];
  let x = 0;
  if (c && Math.abs(c.lat - p.lat) < 0.3) x = c.lat > p.lat ? -1 : 1;
  else x = Math.abs(p.lat) > 0.6 ? -Math.sign(p.lat) : 0;
  return { x, a: true };
};
step('night-drive', 'Hold A (or up) to speed up and B (or down) to brake. Your whole convoy shares one speed.', { bot: driveBot, rec: 150 });
step('night-drive', 'Steer to pass the cars ahead. Bumping into one slows everyone down.', { bot: driveBot, warm: 360, rec: 170 });
step('night-drive', 'Pass enough cars before the day ends (CARS, top right). Snow makes the road slippery; at night you only see tail lights.', {
  setup: (g) => { g.dayT = 80 * 0.66; g.speed = 260; }, bot: driveBot, rec: 160,
});

// ---------------- Crossing Rush ----------------
const crossBot = (i, g, p) => {
  const m = window.H.mem, TS = 24;
  if (p.hop > 0 || m.cool > 0) { m.cool = (m.cool || 0) - 1; return {}; }
  const safe = (row, x) => {
    if (row === 0) return g.docks.some((k) => Math.abs(k.x - x) < 12 && !k.full);
    const l = g.laneFor(row);
    if (!l) return true;
    const sp = g.spans(l);
    if (l.row <= 5) return l.items.some((it, k) => { const [a, b] = sp[k]; return [0, 0.15].every((dt) => x > a + l.speed * dt + 6 && x < b + l.speed * dt - 6) && !g.sinking(l, it); });
    return sp.every(([a, b]) => [0, 0.15, 0.3].every((dt) => x < a + l.speed * dt - 14 || x > b + l.speed * dt + 14));
  };
  if (p.row === 1) { const d = g.docks.filter((k) => !k.full).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; if (d && Math.abs(d.x - p.x) > 12) { const dx = Math.sign(d.x - p.x); if (safe(1, p.x + dx * TS)) { m.cool = 6; return { x: dx }; } } }
  if (safe(p.row - 1, p.x)) { m.cool = 6; return { y: -1 }; }
  return {};
};
step('crossing-rush', 'Hop one square per press. Cross the road in the gaps between the cars.', { bot: crossBot, rec: 220 });
step('crossing-rush', 'On the river, hop from log to raft. Never step in the water, and watch the rafts: they sink now and then.', {
  setup: (g) => { g.players[0].row = 6; }, bot: crossBot, rec: 260,
});
step('crossing-rush', 'Hop into an empty dock at the top before your own clock runs out. Fill all five docks to clear the level.', {
  setup: (g) => { g.docks.forEach((d, k) => { if (k !== 2) d.full = g.pal.dim; }); const p = g.players[0]; p.row = 6; p.x = 320; }, bot: crossBot, rec: 400,
});

// ---------------- Volt Maze ----------------
const voltBot = (i, g, p) => {
  const r = window.H.near(p, g.robots);
  if (!r) return { x: 1 };
  const dx = r.x - p.x, dy = r.y - p.y, ax = Math.abs(dx), ay = Math.abs(dy);
  const aligned = ax < 8 || ay < 8 || Math.abs(ax - ay) < 10;
  if (aligned) return { x: ax < 8 ? 0 : Math.sign(dx), y: ay < 8 ? 0 : Math.sign(dy), a: true };
  return ax < ay ? { x: Math.sign(dx) * 0.7 } : { y: Math.sign(dy) * 0.7 };
};
step('volt-maze', 'Move in eight directions. The walls are electric: touching one is fatal.', { bot: (i, g, p, t) => ({ x: t < 70 ? 1 : 0, y: t >= 70 && t < 110 ? -1 : t >= 110 ? 1 : 0 }), rec: 150 });
step('volt-maze', 'Hold A to stop and fire the way you face. Robots also blow up on walls and on each other.', { bot: voltBot, warm: 30, rec: 170 });
step('volt-maze', 'Leave through any open door to enter the next room. Clear the room first for a bonus, and don\'t dawdle: the grinner comes for slowpokes.', {
  setup: (g) => { const p = g.players[0]; g.robots = []; p.x = 540; p.y = 190; }, bot: () => ({ x: 1 }), rec: 120,
});

// ---------------- Squid Dive ----------------
// Squid Dive's own computer players play every step (one press every 4 frames); the setups put them in place.
const squidBot = (i, g, p) => { const m = ((window.H.mem ||= {})[i] ||= { rnd: () => 0.5, skill: 0.9, k: 0 }); if ((m.k++) % 4) return {}; const r = g.constructor.bot(g, p, m) || {}; return { x: r.x, y: r.y }; };
step('squid-dive', "Press a direction and your squid jets that way until it hits rock. You can't stop halfway, so plan each jet.", { players: 1, bot: squidBot, warm: 150, rec: 160 });
step('squid-dive', "Urchins in the shafts push their spines out on a slow beat: jet past while they're in. Sit still for a moment and an arrow shows the way on.", {
  players: 2, bot: squidBot, setup: (g) => { g.newTrench(2); const hz = g.spikes.find((u) => u.y > 12) || g.spikes[0]; const n = g.nodes.filter((k) => k.y < hz.y).sort((a, b) => b.y - a.y)[0]; g.netWait = 0; g.netY = n.y - 7; for (const p of g.players) { p.x = n.x; p.y = n.y; g.stop(p); } }, rec: 176 });
step('squid-dive', "A net follows you down, faster near the bottom. Pearls and anchors store net holds that slow it when it gets close. In co-op, touch a stung team-mate's bubble to free them.", {
  players: 2, bot: squidBot, warm: 240, setup: (g) => { const [p, q] = g.players; g.anchorT = 0; g.netWait = 0; g.netY = Math.min(p.y, q.y) - 4; q.inv = 0; g.hurt(q); }, rec: 176 });

// ---------------- Pothole Party, Leaf Leapers, Lawn Loop ----------------
// Their own computer players play every step (a new decision every few frames); the setups put them in place.
const ownBot = (i, g, p) => { const m = ((window.H.mem ||= {})[i] ||= (() => { let s = 7 + i * 991; return { rnd: () => (s = (s * 16807) % 2147483647) / 2147483647, skill: 0.95, k: i * 3, r: {} }; })()); if ((m.k++) % 6 === 0) m.r = g.constructor.bot(g, p, m, 0.95) || {}; return { x: m.r.x, y: m.r.y }; };
step('pothole-party', 'Slide about and swallow anything your size or smaller. The number and the bar under your pothole show its size and how close it is to the next one.', { players: 1, bot: ownBot, warm: 60, rec: 200 });
step('pothole-party', 'Too small for something big? Overlap a team-mate: joined potholes work as one bigger hole.', {
  players: 2, setup: (g) => { const [p, q] = g.players, it = g.items.find((o) => o.c === 4); it.x = 330; it.y = 200; g.items = g.items.filter((o) => o === it || Math.hypot(o.x - 330, o.y - 200) > 70); p.size = q.size = 3; p.mass = q.mass = 34; p.x = 215; p.y = 200; q.x = 455; q.y = 200; },
  bot: (i, g, p, t) => (t < 25 ? {} : window.H.to(p, 330 + (i ? 13 : -13), 200, 3)), rec: 130 });
step('pothole-party', 'Keep off the road roller: it flattens you and costs a size. An arrow at the edge shows where it comes in.', {
  players: 1, setup: (g) => { const p = g.players[0]; g.newPlace(4); g.banner = null; p.size = 3; p.mass = 34; p.inv = 0; p.x = 300; p.y = 196; g.rollers = [{ x: -40, y: 196, dir: 1, warn: 1.2, turn: 0 }]; g.rollT = 99; },
  bot: (i, g, p) => { const r = g.rollers[0]; return r && r.x > 175 && r.x < 330 ? { y: p.y > 120 ? -1 : 0 } : r && r.x >= 330 ? window.H.to(p, 300, 196) : {}; }, rec: 420 });
step('leaf-leapers', 'Your frog bounces by itself. Steer left and right to land on the next leaf up. Off one side of the screen, you come back on the other.', { players: 1, bot: ownBot, warm: 20, rec: 220 });
step('leaf-leapers', 'Dry orange leaves crumble after one bounce, mushrooms spring you high, and a dandelion carries you up.', {
  players: 1, setup: (g) => { const p = g.players[0]; g.wasps = []; g.puffs = []; g.leaves = g.leaves.filter((l) => l.a > 420 || l.kind === 'ground'); g.leaves.push({ x: 250, a: 74, w: 46, kind: 'dry' }, { x: 340, a: 134, w: 54, kind: 'leaf', shroom: true }, { x: 420, a: 300, w: 54, kind: 'leaf' }, { x: 330, a: 360, w: 54, kind: 'leaf' }); g.puffs.push({ x: 400, a: 380 }); g.leaves.sort((a, b) => a.a - b.a); p.x = 200; p.a = 20; },
  bot: (i, g, p) => { const t = p.last < 70 ? 250 : p.last < 130 ? 340 : p.last < 290 ? 412 : p.last < 350 ? 330 : 400; const d = t - p.x - p.vx * 0.1; return { x: Math.max(-1, Math.min(1, d / 18)) }; }, rec: 330 });
step('leaf-leapers', "Land on wasps from above to pop them. Land on a team-mate's head to be flung high.", {
  players: 2, setup: (g) => { const [p, q] = g.players; g.wasps = [{ x: 470, a: 74, amp: 0, ph: 0, sp: 0 }]; g.puffs = []; g.drops = []; g.leaves = g.leaves.filter((l) => l.a > 260 || l.kind === 'ground'); g.leaves.push({ x: 300, a: 150, w: 54, kind: 'leaf' }, { x: 380, a: 205, w: 54, kind: 'leaf' }); g.leaves.sort((a, b) => a.a - b.a); q.x = 250; q.a = 40; q.vy = 0; p.x = 470; p.a = 120; p.vy = 0; },
  bot: (i, g, p, t) => { const o = g.players[1]; if (i === 1) return {}; if (t < 60) return {}; const top = p.a > 130; const d = (top || p.vy > 340 ? 300 : o.x) - p.x - p.vx * 0.1; return { x: Math.max(-1, Math.min(1, d / 18)) }; }, rec: 260 });
step('lawn-loop', 'Leave the lawn and come back to it: everything inside your loop is mown at once.', { players: 1, bot: ownBot, warm: 10, setup: (g) => { g.moles = []; }, rec: 260 });
step('lawn-loop', "Loop round a mole to catch it. A mole that digs across your open track cuts it, so don't stay out too long.", {
  players: 1, setup: (g) => { const p = g.players[0]; g.gifts = []; g.moles = [{ x: 25.5, y: 5.5, a: 1.57, t: 99, up: 0, dig: 0 }]; p.cx = 21; p.cy = 11; p.go = false; p.k = 0; },
  bot: (i, g, p) => { const n = p.trackCells.length; if (!n && p.done1) return {}; if (n) p.done1 = true; if (p.cy > 2 && p.cx <= 21) return { y: -1 }; if (p.cx < 29) return { x: 1 }; return { y: 1 }; }, rec: 230 });
step('lawn-loop', 'Drive over presents in the grass or loop round them: a clock gives more time, a bolt makes you faster, a horn sends the moles to sleep.', {
  players: 2, bot: ownBot, warm: 120, setup: (g) => { g.gifts = [{ kind: 'horn', x: 18, y: 8 }, { kind: 'clock', x: 34, y: 18 }, { kind: 'bolt', x: 17, y: 19 }, { kind: 'gnome', x: 35, y: 7 }]; }, rec: 260 });

// ---------------- Jelly Jumble, Lantern Bay, Bubble Patrol, Sundown Slide ----------------
// Their own computer players with buttons, driven the way src/bots.js does it: a look every so often, and a tap
// lets go again until the next look (the runner works out the presses).
const padBot = (i, g, p) => {
  const m = ((window.H.mem ||= {})[i] ||= (() => { let s = 7 + i * 991; return { rnd: () => (s = (s * 16807) % 2147483647) / 2147483647, skill: 0.92, r: {}, next: 0, lift: false }; })());
  if (g.t >= m.next) { m.next = g.t + 0.07 * (0.7 + 0.6 * m.rnd()); m.r = g.constructor.bot(g, p, m, m.skill) || {}; m.lift = false; } else if (m.r.tap) m.lift = true;
  return m.lift ? { x: m.r.holdDir ? m.r.x : 0, y: m.r.holdDir ? m.r.y : 0 } : { x: m.r.x, y: m.r.y, a: m.r.a, b: m.r.b, hands: m.r.hands };
};
step('jelly-jumble', 'Move over a jelly of the same kind and press A to drop yours on it, because two of a kind pop into a bigger one.', { players: 1, bot: padBot, warm: 100, rec: 260 });
step('jelly-jumble', 'Press B to swap your jelly for the next one in the bubble when that fits better, and aim for chains, because each pop that sets off another scores more.', {
  players: 1, setup: (g) => { const p = g.players[0]; g.rain = []; g.scoop = 99; g.J = [[1, 218, 312], [2, 243, 312], [3, 276, 307], [4, 322, 302], [0, 402, 319], [2, 426, 312], [3, 456, 296]].map(([k, x, y]) => g.body(k, x, y)); p.held = 3; p.next = 1; p.hint = true; p.x = 340; p.starAt = 99; },
  bot: (i, g, p, t) => { if (t < 60) return {}; if (t < 64) return { b: true }; if (!p.gone1) { const d = 226 - p.x; if (t < 84) return {}; if (Math.abs(d) < 3 && t > 135) { p.gone1 = t; return { a: true }; } return { x: Math.abs(d) < 2 ? 0 : Math.max(-0.6, Math.min(0.6, d / 40)) }; } return t < p.gone1 + 70 ? {} : padBot(i, g, p); }, warm: 30, rec: 260 });
step('jelly-jumble', 'When the heap stays over the dotted line, pop something before the countdown spills it and costs a life; pops also fill the tube below, and a full one starts a rainbow fever with double points.', {
  // (a heap that has come to rest just over the line, and a jelly in hand that fits one on top of it)
  players: 1, setup: (g) => { const p = g.players[0]; g.newBowl(6); g.rain = []; g.scoop = 99; g.seen = 7; g.gauge = 0.988; g.J = [[7, 162, 277], [6, 482, 287], [5, 415, 291], [5, 236, 283], ['stone', 274, 257], ['stone', 375, 271], [2, 393, 248], ['stone', 442, 255], [2, 254, 236], [0, 210, 257], [1, 232, 243], [4, 512, 234], [3, 359, 241], [1, 417, 251], [0, 482, 243], [2, 463, 235], [3, 292, 228], [3, 432, 222], [2, 208, 236], [5, 230, 198], [1, 434, 193], [1, 481, 220], ['stone', 461, 204], [3, 496, 194], [0, 410, 236], [3, 182, 216], [1, 266, 215], [2, 332, 223], [6, 386, 191], [5, 134, 207], ['stone', 172, 184], [0, 471, 185], [4, 512, 155], ['stone', 273, 184], [2, 149, 166], [3, 198, 161], [2, 452, 177], [2, 230, 154], ['stone', 428, 161], [0, 280, 205], ['stone', 473, 157], [3, 123, 147], [5, 318, 181], [4, 401, 132], [4, 166, 132], [4, 279, 144], [1, 251, 164], [0, 214, 141], [3, 448, 134], [2, 352, 153], [1, 330, 143], [0, 372, 149], [3, 360, 121], [1, 484, 135], [0, 310, 145], [2, 314, 125], [0, 136, 124], [2, 141, 104], [3, 503, 113], [3, 241, 123], [0, 460, 111]].map(([k, x, y]) => g.body(k, x, y)); p.held = 2; p.next = 2; p.x = 320; p.starAt = 99; },
  bot: (i, g, p) => { if (g.fever > 0) p.hot = true; if (p.hot) return padBot(i, g, p); const d = 311 - p.x; return g.left == null ? {} : { x: Math.max(-0.7, Math.min(0.7, d / 40)), a: g.left < 2 && Math.abs(d) < 3 }; }, warm: 105, rec: 288 });
step('lantern-bay', 'On the way down, steer round the fish and pick up the pearls, because every bump costs a heart and the dive ends when none are left.', {
  players: 1, bot: (i, g, p, t) => { if (t < 390 || g.hearts < 3) return padBot(i, g, p); const f = window.H.near({ x: p.x, y: p.y + 70 }, g.fish.filter((o) => !o.gone && !o.find && !o.big && g.sy(o.d) > p.y + 10).map((o) => ({ x: o.x, y: g.sy(o.d) }))); return f ? window.H.to(p, f.x, p.y) : {}; }, warm: 190, rec: 300 });
step('lantern-bay', 'On the way up, touch every fish to hook it, and hold on to a big one together, because its ring then fills twice as fast.', {
  players: 2, setup: (g) => { g.go('dive'); g.cam = 700; g.players.forEach((p, k) => { p.x = 220 + k * 200; p.y = 230; }); const f = g.fish.find((o) => o.big); g.fish = g.fish.filter((o) => o !== f); g.turn(); g.stop = 0; g.flash = 0; g.cry = null; f.d = f.d0 = 470; f.x = 320; g.fish = g.fish.filter((o) => Math.abs(o.d - 470) > 60 || Math.abs(o.x - 320) > 130); g.fish.push(f); g.news = []; },
  bot: (i, g, p) => { const f = g.fish.find((o) => o.big && !o.gone), y = f ? g.sy(f.d) : 0; return y > 70 && y < 330 ? window.H.to(p, f.x + (i ? 32 : -32), y + 12, 3) : padBot(i, g, p); }, warm: 30, rec: 320 });
step('lantern-bay', 'At the top, stand under the flying fish to catch them in your basket, which pays their coins a second time, then steer onto a prize to make the next trip easier.', {
  players: 1, setup: (g) => { const p = g.players[0]; for (const id of ['sprat', 'stripy', 'puff', 'kite', 'grouper']) g.log.add(id); g.fish = []; g.pearls = []; g.haul = 12; p.x = 300; p.y = 200; p.catch = [['sprat', 1], ['stripy', 2], ['puff', 3], ['kite', 3], ['grouper', 20]].map(([id, v]) => ({ id, v })); g.cam = -20; g.surface(); },
  bot: (i, g, p) => (g.phase === 'tally' ? { a: g.pt > 1.45 } : padBot(i, g, p)), warm: 40, rec: 512 });
step('bubble-patrol', 'Your blaster aims and sprays by itself, so run to where muddy critters come in and wash them before they stomp on the flowers.', {
  players: 1, setup: (g) => { g.nextWave(); g.need = 40; }, bot: padBot, warm: 40, rec: 320 });
step('bubble-patrol', 'Scoop up the stars that clean critters leave behind, because a full bar at the top lets you pick a card that makes you stronger.', {
  players: 1, setup: (g) => { g.nextWave(); g.need = 10; g.xp = 4; for (const [x, y] of [[176, 300], [196, 318], [222, 312], [300, 300], [330, 310], [356, 298], [420, 300]]) g.dropStar(x, y, 0); }, bot: padBot, warm: 30, rec: 320 });
step('bubble-patrol', 'When the ring at your feet is full, press B for a huge bubble burst, the quickest way to wash a crowd and the muddy giant that ends each garden.', {
  players: 1, setup: (g) => { const p = g.players[0]; p.up.more = 2; p.up.fast = 1; g.xpLevel = 4; g.need = 60; g.wave = 5; g.nextWave(); const B = g.boss; B.x = 320 + B.s * 200; for (const o of B.tg) if (o.part < 3) { o.hp = 0; B.parts[o.part] = 1; } else o.hp = 20; g.placeParts(B); for (let k = 0; k < 9; k++) g.addCritter('piglet', B.x - B.s * (20 + (k % 3) * 24), 250 + Math.floor(k / 3) * 22); p.x = 320 - B.s * 30; p.y = 300; p.soap = 1; },
  bot: (i, g, p, t) => { const r = padBot(i, g, p); return { ...r, b: t > 100 && p.soap >= 1 && Math.hypot(g.boss.x - p.x, g.boss.y - p.y) < 130 }; }, warm: 20, rec: 300 });
step('sundown-slide', 'Hold A to roll fast down a slope and let go when the hill turns up, so that you soar off the top.', { players: 1, bot: padBot, warm: 10, rec: 260 });
step('sundown-slide', 'Dive onto a downhill slope, or let go right at the bottom, to earn a star, because three stars in a row start rainbow time with more speed and double coins.', { players: 1, seed: 7728, bot: padBot, warm: 20, rec: 360 });
step('sundown-slide', 'Reach the nest on the last hill before the sun goes down, because the nest gives back daylight and a night costs a life.', {
  players: 1, setup: (g) => { const p = g.players[0], q = g.isles[0]; p.wx = q.nest - 1100; p.wy = q.ground(p.wx) - 30; p.air = true; p.vx = 260; g.sun = 7; g.camX = p.wx - 200; g.word = null; g.view(1 / 60, true); }, bot: padBot, warm: 10, rec: 368 });

// ---------------- High Five Garden ----------------
step('high-five-garden', 'Move your left glove with the left stick and your right glove with the right stick, and touch the flowers before they get away.', { players: 1, bot: padBot, seed: 2025, warm: 150, rec: 300 });
step('high-five-garden', 'Pop flowers quickly one after another for a combo, and keep your hands off the dark spiky burrs, because they cost sun and end the combo.', {
  players: 1, setup: (g) => { g.newGarden(3); g.wait = 0; g.plan = []; g.burrT = 1; g.rain = 6; }, bot: padBot, seed: 77, warm: 60, rec: 300 });
step('high-five-garden', 'Slap a big bloom with two hands at the same time, because it takes every flower on the screen with it.', {
  players: 1, setup: (g) => { g.newGarden(3); g.wait = 0; g.burrT = 99; g.plan = [{ at: g.time - 1.6, kind: 'bloom' }]; g.rain = 1.6; },
  // (the gloves wait on either side until the bloom is well up, then close in on it together)
  bot: (i, g, p, t) => { const b = g.things.find((q) => q.kind === 'bloom'); if (!b) return p.waited ? padBot(i, g, p) : {}; p.waited = true; const go = b.y < 200 && b.vy > -70, o = []; for (const h of p.hands) { const x = b.x + (h.k ? 1 : -1) * (go ? 16 : 92) - h.x, y = b.y - h.y, d = Math.hypot(x, y) || 1, m = Math.min(1, d / 26); o.push((x / d) * m, (y / d) * m); } return { hands: o }; }, seed: 31, warm: 30, rec: 300 });
step('high-five-garden', 'When the time is up, the flower party begins: flowers everywhere, no burrs, and nothing to lose.', {
  players: 2, setup: (g) => { g.newGarden(5); g.wait = 0; g.time = 0.5; g.plan = []; }, bot: padBot, seed: 5, warm: 60, rec: 400 });

// ---------------- Rink Rally ----------------
const rinkBot = (i, g, p) => {
  // get behind the puck on the line from the goal you attack, then push through it
  const pk = g.puck, gx = g.versus && p.team === 1 ? 20 : 620, dx = gx - pk.x, dy = 190 - pk.y, m = Math.hypot(dx, dy) || 1;
  const bx = pk.x - (dx / m) * 26, by = pk.y - (dy / m) * 26;
  const lined = Math.hypot(p.x - bx, p.y - by) < 8;
  return { ...window.H.to(p, lined ? pk.x : bx, lined ? pk.y : by, 3), a: Math.hypot(pk.x - p.x, pk.y - p.y) < 30 };
};
step('rink-rally', 'Move your striker anywhere in your half of the rink (the left half).', { bot: (i, g, p, t) => ({ x: t % 80 < 40 ? 1 : -1, y: t % 50 < 25 ? 1 : -1 }), rec: 150 });
step('rink-rally', 'Hit the puck by moving into it. Next to the puck, A gives a power shot at the goal.', { bot: rinkBot, warm: 60, rec: 170 });
step('rink-rally', 'Score in the goal on the right. First team to seven wins the match.', {
  setup: (g) => { const p = g.players[0]; g.pause = 0; g.puck = { x: 296, y: 186, vx: 0, vy: 0 }; p.x = 262; p.y = 188; g.ai.forEach((a) => { a.x = 600; a.y = 330; }); },
  bot: (i, g, p, t) => (t < 12 ? { x: 1, a: t > 3 } : {}), rec: 120,
});

// ---------------- Hive Breaker ----------------
step('hive-breaker', 'Fly in any direction (the screen wraps top to bottom). Fly into the shield on the right to chew cells and build ENERGY.', {
  // start near the hive and ease into the front of the shield (never right up to the core)
  setup: (g) => { const p = g.players[0]; p.x = 380; p.y = g.hiveY; g.mine.x = 600; g.mine.y = 40; },
  bot: (i, g, p) => {
    const reach = g.corePos().x - 30;
    const c = window.H.near(p, g.cells.map((c) => g.cellPos(c)).filter((q) => q.x + 4 <= reach).map((q) => ({ x: q.x + 4, y: q.y + 4 })));
    if (!c) return {};
    const k = (d) => (Math.abs(d) < 3 ? 0 : Math.max(-1, Math.min(1, d / 28)));
    return { x: k(c.x - p.x), y: k(c.y - p.y) };
  }, rec: 160,
});
step('hive-breaker', 'A shoots small holes in the shield. In the grey neutral zone you can\'t fire, but the mine can\'t reach you either.', {
  bot: (i, g, p, t) => (t < 90 ? { ...window.H.to(p, 400, g.hiveY, 4), a: true } : window.H.to(p, 230, p.y)), rec: 170,
});
step('hive-breaker', 'With 5 energy, press B to call the cannon, line it up with the core, and press B again to fire. Hit the core to break the hive.', {
  setup: (g) => { const p = g.players[0]; g.energy = 5; g.cells = g.cells.filter((c) => c.r < 5 || c.r > 16); p.x = 120; p.y = g.hiveY; g.mine.x = 20; g.mine.y = 340; g.swirl.t = 99; },
  bot: (i, g, p, t) => {
    // lead the moving hive: the shot takes about a second to get there
    const ty = g.hiveY + g.hiveDir * 26 * 1.1, m = window.H.mem;
    const fire = !m.fired && t > 30 && Math.abs(ty - p.y) < 3 && Math.abs(ty - g.hiveY) < 30;
    if (fire) m.fired = t;
    return { y: Math.abs(ty - p.y) < 2 ? 0 : Math.sign(ty - p.y), b: t === 10 || t === 11 || (m.fired && t - m.fired < 2) };
  }, rec: 140,
});

// ---------------- Versus clips ----------------
const VERSUS = {
  'iron-yard': { players: 2, bot: 'tankAim(true)', setup: (g) => { const [a, b] = g.players; a.x = 60; a.y = 338; a.a = 0; b.x = 580; b.y = 338; b.a = Math.PI; }, warm: 10 },
  'four-walls': { players: 4, bot: paddleBot, warm: 120 },
  'squid-dive': { players: 3, bot: squidBot, warm: 180, still: true },
  'pothole-party': { players: 3, bot: ownBot, warm: 480, still: true },
  'leaf-leapers': { players: 4, bot: ownBot, warm: 260, still: true },
  'lawn-loop': { players: 4, bot: ownBot, warm: 1500, still: true },
  'jelly-jumble': { players: 4, bot: padBot, seed: 115292, warm: 500, still: true },
  'lantern-bay': { players: 3, bot: padBot, seed: 28183, warm: 850, still: true },
  'bubble-patrol': { players: 4, bot: padBot, seed: 67778, warm: 1500, still: true },
  'sundown-slide': { players: 4, bot: padBot, seed: 162806, warm: 700, still: true },
  'high-five-garden': { players: 4, bot: padBot, seed: 4711, warm: 900, still: true },
  'maze-dash': { players: 3, bot: '(() => { const run = mazeBot(toExit); return (i, g, p, t) => (i > 0 && t < 40 * i ? {} : run(i, g, p)); })()', warm: 60, still: true },
  'rink-rally': { players: 4, bot: rinkBot, warm: 60 },
  'descent-wave': { players: 2, bot: waveBot, warm: 60 },
  'brick-rain': { players: 4, bot: 'brickAuto', warm: 600, rec: 240 },
  'drift-field': { players: 3, bot: (i, g, p, t) => { const r = window.H.near(p, [...g.rocks, ...g.players.filter((q) => q !== p && !q.dead)]); if (!r) return {}; const s = window.H.turn(p, r.x, r.y); return { x: s.x, a: s.err < 0.15 && t % 8 === 0 }; }, warm: 60 },
  // Split screen in the driving games
  'apex-gp-split': { id: 'apex-gp', mode: 'versus:split', players: 3, bot: raceBot, warm: 240,
    setup: (g) => { g.players.forEach((p, i) => { p.wx += i * 700; p.cam = Math.max(0, p.wx - 170); }); } },
  'night-drive-split': { id: 'night-drive', mode: 'versus:split', players: 2, bot: driveBot, warm: 300 },
  // Maze Dash's extra versus rule sets
  'maze-dash-hunters': { id: 'maze-dash', mode: 'versus:hunters', players: 3, bot: '(() => { const run = mazeBot(toExit); return (i, g, p, t) => (i > 0 && t < 40 * i ? {} : run(i, g, p)); })()', warm: 30, rec: 260, still: true, stillAt: 0.45 },
  'maze-dash-dark': { id: 'maze-dash', mode: 'versus:dark', players: 3, bot: '(() => { const run = mazeBot(toExit); return (i, g, p, t) => (i > 0 && t < 40 * i ? {} : run(i, g, p)); })()', warm: 30, rec: 260, still: true, stillAt: 0.35 },
  'maze-dash-blockers': { id: 'maze-dash', mode: 'versus:blockers', players: 3, warm: 0, still: true,
    bot: '(() => { const run = mazeBot(toExit); return (i, g, p, t) => (i > 0 && t < 45 * i ? {} : { ...run(i, g, p), a: i === 0 && t > 60 && t % 40 === 0 }); })()', rec: 300 },
  'maze-dash-catch': { id: 'maze-dash', mode: 'versus:catch', players: 3, warm: 540, rec: 400, still: true, stillAt: 0.3,
    setup: (g) => { [[1, 9], [11, 17], [17, 11], [29, 5]].forEach(([x, y], k) => { if (g.sparks[k]) { g.sparks[k].x = x; g.sparks[k].y = y; } }); },
    // each player chases its own spark (the exit once they're all caught); no turning back mid-corridor
    bot: `(i, g, p) => {
      const s = g.sparks.length ? g.sparks[i % g.sparks.length] : { x: g.tw - 2, y: g.exitRow };
      const D = window.H.bfs(g.tiles, Math.round(s.x), Math.round(s.y));
      const d = window.H.downhill(D, p);
      const back = { l: [1, 0], r: [-1, 0], u: [0, 1], d: [0, -1] }[p.dir];
      const mid = Math.abs(p.x - Math.round(p.x)) + Math.abs(p.y - Math.round(p.y)) > 0.05;
      return mid && back && d.x === back[0] && d.y === back[1] ? {} : d;
    }` },
};

// ---------------- runner ----------------
// Shared bots and helpers, sent to the page as globals (their source must not use closures).
const LIB = { brickAuto, hedgeBot, firstWall, placeBeside, riverBot, waveBot, skyBot, driftAim, tankAim, catchBot, paddleBot, mazeBot, toExit, floeBot, strikeBot, raceBot, driveBot, crossBot, voltBot, rinkBot, padBot };
function gif(dir, out, fps, width) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', dir + '%04d.png',
    '-vf', `scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    '-loop', '0', out]);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(url);
await page.waitForFunction(() => window.__w2600);
await page.evaluate(HELPERS);
await page.evaluate((lib) => { for (const [k, src] of Object.entries(lib)) window[k] = new Function('return ' + src)(); }, Object.fromEntries(Object.entries(LIB).map(([k, f]) => [k, f.toString()])));

async function run(id, sc, mode, out) {
  const dir = tmp + out.split('/').pop() + '/';
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await page.evaluate(({ id, players, mode, setup, bot, seed }) => {
    const w = window.__w2600;
    w.manual = true; w.setTheme(0); w.setDiff(2); w.screensaver = false; // (a full run takes more than ten minutes of play)
    window.H.mem = {};
    // repeatable runs: fix the clock and Math.random while the game is created
    const realRandom = Math.random, realNow = Date.now; let s = seed;
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); Date.now = () => 1767225600000;
    w.start(id, ['k1', 'k2', 'k3', 'k4'].slice(0, players), mode);
    Math.random = realRandom; Date.now = realNow;
    const g = w.game;
    if (setup) new Function('return ' + setup)()(g);
    g.banner = null;
    const B = new Function('return ' + bot)();
    let t = 0;
    const prev = {};
    w.bot = (i, g, p) => {
      if (i === 0) t++;
      let r = {};
      try { r = B(i, g, p, t) || {}; } catch (e) { r = {}; }
      const st = { x: r.x || 0, y: r.y || 0, a: !!r.a, b: !!r.b, start: false };
      st.left = st.x < -0.5; st.right = st.x > 0.5; st.up = st.y < -0.5; st.down = st.y > 0.5;
      const q = prev[i] || {};
      st.ap = st.a && !q.a; st.bp = st.b && !q.b; st.startP = false;
      st.leftP = st.left && !q.left; st.rightP = st.right && !q.right; st.upP = st.up && !q.up; st.downP = st.down && !q.down;
      if (r.hands) [st.lx, st.ly, st.rx, st.ry] = r.hands; // a game for two hands
      prev[i] = st;
      return st;
    };
  }, { id, players: sc.players || 1, mode, setup: sc.setup ? sc.setup.toString() : null, bot: typeof sc.bot === 'string' ? sc.bot : sc.bot.toString(), seed: sc.seed || 12345 });
  if (sc.warm) await page.evaluate((n) => window.__w2600.step(n), sc.warm);
  const frames = Math.round((sc.rec || 150) / 4);
  for (let k = 0; k < frames; k++) {
    await page.evaluate(() => { window.__w2600.step(4); const g = window.__w2600.game; if (g && g.banner && g.banner.t > 50) g.banner = null; });
    await page.screenshot({ path: `${dir}${String(k).padStart(4, '0')}.png` });
  }
  await page.evaluate(() => { window.__w2600.bot = null; });
  gif(dir, out, 15, 400);
  // a still from the same run, for a screenshot next to the clip
  if (sc.still) copyFileSync(`${dir}${String(Math.floor(frames * (sc.stillAt ?? 0.6))).padStart(4, '0')}.png`, out.replace(/\.gif$/, '.png'));
}

mkdirSync(OUT, { recursive: true }); mkdirSync(VS, { recursive: true });
const captions = {};
for (const [id, steps] of Object.entries(S)) {
  captions[id] = steps.map((s) => s.cap);
  if (only && only !== id && only !== 'versus') continue;
  if (only === 'versus') continue;
  for (let n = 0; n < steps.length; n++) {
    await run(id, steps[n], 'coop', `${OUT}${id}-${n + 1}.gif`);
    console.log('step', id, n + 1);
  }
}
writeFileSync(root + 'tools/howto.json', JSON.stringify(captions, null, 1) + '\n');
// Co-op clips (two players) with a still, for the co-op section of a game page: docs/media/coop/.
const COOP = {
  // maze 3: a twistier maze (co-op has no hunters and no darkness); the team heads for the exit
  'maze-dash': { players: 2, bot: 'mazeBot(toExit)', setup: (g) => { g.newMaze(3); g.timeLeft = 80; }, warm: 30, rec: 300, still: true, stillAt: 0.4 },
};
if (!only || only === 'coop' || COOP[only.replace(/^coop:/, '')]) {
  const CO = root + 'docs/media/coop/';
  mkdirSync(CO, { recursive: true });
  for (const [id, sc] of Object.entries(COOP)) {
    if (only && only !== 'coop' && only.replace(/^coop:/, '') !== id) continue;
    await run(id, sc, 'coop', `${CO}${id}.gif`);
    console.log('coop', id);
  }
}
if (!only || only === 'versus' || VERSUS[only]) {
  for (const [id, sc] of Object.entries(VERSUS)) {
    if (only && only !== 'versus' && only !== id) continue;
    await run(sc.id || id, { ...sc, rec: sc.rec || 240 }, sc.mode || 'versus', `${VS}${id}.gif`);
    console.log('versus', id);
  }
}

// Screens for the guide: mode picker, take-turns screen, versus results, touch back button.
if (!only || only === 'screens') {
  const M = root + 'docs/media/';
  const sp = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2, hasTouch: true });
  await sp.goto(url);
  await sp.waitForFunction(() => window.__w2600);
  await sp.evaluate(() => { const w = window.__w2600; w.manual = true; w.setTheme(0); w.setDiff(2); });
  await sp.evaluate(() => { const w = window.__w2600; w.start('fuel-river', ['k1', 'k2', 'gp0']); w.hub(); w.pick('iron-yard'); w.step(2); });
  await sp.screenshot({ path: M + 'modes.png' });
  await sp.evaluate(() => { const w = window.__w2600; w.hub(); w.pick('maze-dash'); w.step(2); });
  await sp.screenshot({ path: M + 'modes-maze-dash.png' });
  await sp.evaluate(() => { const w = window.__w2600; w.start('pothole-party', ['k1', 'k2'], 'turns'); w.step(30); });
  await sp.keyboard.down('Space'); await sp.evaluate(() => window.__w2600.step(2)); await sp.keyboard.up('Space');
  await sp.evaluate(() => { const w = window.__w2600; w.step(200); w.game.score = 2350; w.game.end(false); w.step(120); w.step(20); });
  await sp.screenshot({ path: M + 'turns.png' });
  await sp.evaluate(() => { const w = window.__w2600; w.start('descent-wave', ['k1', 'k2', 'k3'], 'versus'); w.step(400); const g = w.game; g.players[0].score = 1240; g.players[1].score = 1810; g.players[2].score = 960; g.end(true); w.step(120); });
  await sp.screenshot({ path: M + 'versus-result.png' });
  await sp.evaluate(() => { const w = window.__w2600; w.start('descent-wave', ['touch']); w.step(200); });
  await sp.touchscreen.tap(300, 300);
  await sp.evaluate(() => window.__w2600.step(2));
  await sp.screenshot({ path: M + 'touch-play.png' });
  await sp.touchscreen.tap(20, 20);
  await sp.evaluate(() => window.__w2600.step(2));
  await sp.screenshot({ path: M + 'touch-back.png' });
  console.log('screens');
}
await browser.close();
console.log('done');
