// Mechanics checks: drive games with scripted inputs and assert outcomes.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.__w2600);
await page.evaluate(() => {
  window.inp = (o = {}) => Object.assign({ x: 0, y: 0, a: false, b: false, ap: false, bp: false, upP: false, downP: false, leftP: false, rightP: false, up: false, down: false, left: false, right: false, start: false, startP: false }, o);
  window.run = (g, frames, f) => { for (let i = 0; i < frames; i++) { if (f) f(i); g.step(1 / 60); } };
});
const results = {};
const check = async (name, fn) => {
  try { results[name] = await page.evaluate(fn); } catch (e) { results[name] = 'ERROR ' + e.message; }
};

// Fuse Catch: speed tops out at wave 8, a miss drops back to a half-length wave, and 1,000 points
// bring a lost bucket back (never above the starting stock).
await check('fuse-rules', () => {
  const w = window.__w2600;
  w.start('fuse-catch', ['k1']);
  const g = w.game;
  g.startWave(8); const f8 = g.fall, r8 = g.rate;
  g.startWave(12); const f12 = g.fall, r12 = g.rate, full = g.toDrop;
  g.level = 13; g.miss(); const half = g.toDrop, back = g.level;
  const start = g.maxLives, lost = g.lives;
  g.score = 999; g.bonus(); const before = g.lives;
  g.score = 1000; g.bonus(); const after = g.lives;
  g.lives = start; g.score = 2000; g.bonus(); const capped = g.lives;
  const ok = f12 === f8 && r12 === r8 && back === 12 && half === Math.ceil(full / 2) && lost === start - 1 && before === lost && after === lost + 1 && capped === start;
  return ok ? 'ok' : JSON.stringify({ f8, f12, r8, r12, full, half, back, start, lost, before, after, capped });
});

// Fuse Catch buckets: every player has 3 while the team has 3 or more (also with several players, on
// Arcade, after "Play again" and in take turns); fewer only below 3. Clearing a wave adds one (up to 9).
await check('fuse-buckets', () => {
  const w = window.__w2600;
  const out = {};
  w.setDiff(4);
  for (const devs of [['k1'], ['k1', 'cpu1'], ['k1', 'k2', 'cpu1', 'cpu2']]) {
    w.start('fuse-catch', devs, 'coop');
    let g = w.game;
    const fresh = g.players.every((p) => g.stack(p) === 3);
    g.lives = 1; g.miss(); w.step(150); // game over
    const over = w.scene;
    w.start('fuse-catch', devs, w.match.mode); // what "Play again" does
    g = w.game;
    out[devs.length] = fresh && over === 'over' && g.lives >= 3 && g.players.every((p) => g.stack(p) === 3);
  }
  w.start('fuse-catch', ['cpu1', 'cpu2'], 'turns'); w.step(120); // the turn screen moves on by itself for a computer
  out.turns = w.scene === 'play' && w.game.n === 1 && w.game.stack(w.game.players[0]) === 3;
  w.setDiff(2);
  w.start('fuse-catch', ['k1', 'k2'], 'coop');
  const g = w.game, p = g.players[0];
  const stacks = [5, 4, 3, 2, 1].map((n) => { g.lives = n; return g.stack(p); }).join('');
  // clearing a wave: +1 bucket (and a spare life once the stacks are full), never above 9
  const clear = (lives) => { g.lives = lives; g.bombs = []; g.toDrop = 0; g.pauseT = 0; const l = g.level; g.update(1 / 60); return g.level === l + 1 ? g.lives : -1; };
  const c2 = clear(2), c4 = clear(4), c9 = clear(9);
  const ok = out[1] && out[2] && out[4] && out.turns && stacks === '33321' && c2 === 3 && c4 === 5 && c9 === 9;
  return ok ? 'ok' : JSON.stringify({ out, stacks, c2, c4, c9 });
});

// Fuse Catch with a computer team-mate: it leaves a bomb next to a person to them, but when the person
// isn't going to get there (standing still) it makes a last-moment save; when the person is heading for
// the bomb it stays out of the way and lets them catch it.
await check('fuse-rescue', () => {
  const w = window.__w2600;
  w.manual = true;
  w.setDiff(2);
  const trial = (moving) => {
    w.bot = (i) => (i === 0 ? { x: moving ? 1 : 0, y: 0, a: false, b: false } : null);
    w.start('fuse-catch', ['k1', 'cpu1'], 'coop');
    const g = w.game, [h, c] = g.players;
    g.pauseT = 0; g.dropT = 99; g.toDrop = 5;
    h.x = 200; c.x = 420;
    const bm = { x: 268, y: 140, wob: 0 };
    g.bombs = [bm];
    let by = null;
    for (let f = 0; f < 240 && !by; f++) {
      const lives = g.lives;
      w.step(1);
      if (g.lives < lives) by = 'floor';
      else if (bm.caught) by = Math.abs(c.x - bm.x) < Math.abs(h.x - bm.x) ? 'cpu' : 'person';
      if (moving && h.x >= 262) w.bot = (i) => (i === 0 ? { x: 0, y: 0, a: false, b: false } : null);
    }
    return by;
  };
  const still = [], moving = [];
  for (let k = 0; k < 20; k++) { still.push(trial(false)); moving.push(trial(true)); }
  w.bot = null; w.manual = false;
  const saves = still.filter((s) => s === 'cpu').length, theirs = moving.filter((s) => s === 'person').length;
  return saves >= 10 && theirs === 20 ? 'ok' : JSON.stringify({ still, moving });
});

// Vine Runners: can a player grab the vine and cross a pit?
await check('vine-cross', () => {
  let crossed = 0, tries = 0;
  for (let phase = 0; phase < 40; phase++) {
    window.__w2600.start('vine-runners', ['k1']);
    const g = window.__w2600.game;
    const pitIdx = g.world.findIndex((w) => w.kind === 'pit');
    if (pitIdx < 0) return 'no pit screen';
    g.enter(pitIdx, 1);
    const p = g.players[0];
    p.x = 215; p.y = 250; p.ground = true; p.inv = 99;
    g.t = phase * 0.07;
    tries++;
    let grabbed = false;
    run(g, 400, (i) => {
      if (p.vine) grabbed = true;
      const tip = g.vine && g.vineTip();
      let o = { x: 0.6 };
      if (i === 5) o = { a: true, ap: true, x: 1 };
      if (p.vine && tip && tip.x > 380 && tip.vx > 0) o = { a: true, ap: true };
      if (!p.vine && grabbed) o = { x: 1 };
      p.input = inp(o);
    });
    if (grabbed && !p.dead && (p.x > 405 || g.screen !== pitIdx)) crossed++;
  }
  return `${crossed}/${tries} phases crossed via vine`;
});

// Firefly Hedge: a moonflower scares the spiders, a scared spider can be caught (and rolls home),
// a hunting one costs a life, and clearing the last dew opens the next garden.
await check('hedge', () => {
  window.__w2600.start('firefly-hedge', ['k1']);
  const g = window.__w2600.game;
  const p = g.players[0];
  g.freeze = 0;
  const s = g.spiders[0];
  s.state = 'out'; s.gx = 5; s.gy = 5; s.dir = 'l'; g.sync(s);
  // a moonflower right where the firefly is
  g.dew[p.gy][p.gx] = 2;
  run(g, 1, () => { p.input = inp(); });
  const scared = s.state === 'scared' && g.scareT > 0;
  const before = g.score;
  s.gx = p.gx; s.gy = p.gy; g.sync(s);
  run(g, 1, () => { p.input = inp(); });
  const caught = s.state === 'home' && g.score - before >= 200;
  run(g, 60 * 8, () => { p.input = inp(); s.state === 'nest' || (g.scareT = 0); });
  const backHome = s.state === 'nest' || s.state === 'out';
  // a hunting spider on the firefly takes a life
  p.inv = 0; g.scareT = 0; s.state = 'out'; s.gx = p.gx; s.gy = p.gy; g.sync(s);
  const lives = g.lives;
  run(g, 1, () => { p.input = inp(); });
  const bitten = g.lives === lives - 1;
  // clear all but one dew, then eat it: the next garden follows
  for (const row of g.dew) row.fill(0);
  g.dewLeft = 1; g.dew[g.startRow][g.starts[0]] = 1;
  g.players.forEach((q) => { q.dead = false; q.inv = 5; g.spawn(q); });
  run(g, 4 * 60, () => { p.input = inp(); });
  return { scared, caught, backHome, bitten, garden: g.level };
});

// Firefly Hedge part two (from garden 4): a new garden every time, thorn gates take turns, webs slow
// fireflies and moonlight melts them, the beetle runs away dropping seeds, and a story scene follows
// every second garden of part two (garden 5 here).
await check('hedge2', () => {
  window.__w2600.start('firefly-hedge', ['k1']);
  const g = window.__w2600.game;
  const p = g.players[0];
  p.inv = 1e9; g.freeze = 0;
  const gardens = [1, 2, 3, 4, 5, 6, 7, 8].map((l) => g.gardenFor(l)).join('');
  // clearing garden 3 plays the story's first act, then part two begins
  g.newGarden(3); g.freeze = 0;
  for (const row of g.dew) row.fill(0);
  g.dewLeft = 1; g.dew[g.startRow][g.starts[0]] = 1;
  p.gx = g.starts[0]; p.gy = g.startRow; p.dir = null; g.sync(p);
  run(g, 60 * 3, () => { p.input = inp(); });
  const part2Story = !!(g.interlude && g.interlude.part2);
  run(g, 60 * 9, () => { p.input = inp(); });
  const part2 = g.level + ':' + g.variant2;
  g.newGarden(5); g.freeze = 0;
  const gy = g.tiles.findIndex((r) => r.includes(5)), gx = g.tiles[gy].indexOf(5);
  const a0 = g.open(gx, gy); g.gateT += 4; const a1 = g.open(gx, gy);
  // a web on the firefly's square halves its speed
  g.spiders.forEach((s) => (s.wait = 99));
  p.gx = g.starts[0]; p.gy = g.startRow; p.dir = 'r'; p.want = 'r'; g.sync(p);
  g.webs = [0, 1, 2].map((k) => ({ x: p.gx + k, y: p.gy, t: 10 }));
  const x0 = p.gx; run(g, 6, () => { p.input = inp({ x: 1 }); }); const slow = p.gx - x0;
  g.webs = []; p.gx = g.starts[0]; p.dir = 'r'; g.sync(p);
  const x1 = p.gx; run(g, 6, () => { p.input = inp({ x: 1 }); }); const fast = p.gx - x1;
  g.webs = [{ x: 5, y: 5, t: 10 }]; g.dew[p.gy][Math.round(p.gx)] = 2; run(g, 1, () => { p.input = inp(); });
  const melted = g.webs.length === 0;
  // the beetle keeps away and leaves seeds
  g.beetleT = 0; run(g, 60 * 6, () => { p.input = inp(); });
  const seeds = g.seeds.length;
  // clear garden 5: the story scene plays, then garden 6
  for (const row of g.dew) row.fill(0);
  g.dewLeft = 1; g.dew[g.startRow][g.starts[1]] = 1;
  p.gx = g.starts[1]; p.gy = g.startRow; p.dir = null; g.sync(p);
  run(g, 60 * 3, () => { p.input = inp(); });
  const story = !!g.interlude;
  run(g, 60 * 9, () => { p.input = inp(); });
  return { gardens, part2Story, part2, gatesTakeTurns: a0 !== a1, slowedByWeb: slow < fast * 0.7, melted, seeds, story, after: g.level };
});

// Shaft Rescue: every generated level has a path from start to the miner (wood counts as passable)
await check('shaft-paths', () => {
  let ok = 0, n = 0;
  for (let s = 0; s < 30; s++) {
    window.__w2600.start('shaft-rescue', ['k1']);
    const g = window.__w2600.game;
    g.newLevel(1 + (s % 6));
    const m = g.map, H = m.length, W = m[0].length;
    const start = [2, 1], goal = [Math.floor(g.miner.x / 20), Math.floor((g.miner.y + 6) / 20)];
    const seen = new Set([start.join()]), q = [start];
    let found = false;
    while (q.length) {
      const [x, y] = q.shift();
      if (x === goal[0] && y === goal[1]) { found = true; break; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const t = m[ny][nx];
        if (t === 1 || t === 3) continue;
        if (seen.has(nx + ',' + ny)) continue;
        seen.add(nx + ',' + ny); q.push([nx, ny]);
      }
    }
    n++; if (found) ok++;
  }
  return `${ok}/${n} levels reachable`;
});

// Maze Dash: a scripted BFS walker reaches the exit
await check('maze-exit', () => {
  window.__w2600.start('maze-dash', ['k1']);
  const g = window.__w2600.game;
  g.hunters = [];
  const p = g.players[0];
  const lvl = g.level;
  const dirOf = { '1,0': { x: 1 }, '-1,0': { x: -1 }, '0,1': { y: 1 }, '0,-1': { y: -1 } };
  run(g, 60 * 40, () => {
    if (g.level !== lvl) return;
    const cx = Math.round(p.x), cy = Math.round(p.y);
    // simple BFS each frame toward the exit tile
    const T = g.tiles, H = T.length, W = T[0].length, goal = [W - 1, g.exitRow];
    const prev = new Map([[goal.join(), null]]), q = [goal];
    let step = [0, 0];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === cx && y === cy) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || T[ny][nx] || prev.has(k)) continue;
        prev.set(k, [x, y]); q.push([nx, ny]);
      }
    }
    const nxt = prev.get(cx + ',' + cy);
    if (nxt) step = [nxt[0] - cx, nxt[1] - cy];
    p.input = inp(dirOf[step.join()] || {});
  });
  return { levelBefore: lvl, levelAfter: g.level, score: g.score };
});

// Maze Dash: no hunters or darkness in co-op (any maze) or in the plain race; hunters walk a fixed hand rule
// (not the players), keep out of the start column, and a catch dazes them for about 5 s.
await check('maze-hunters', () => {
  const w = window.__w2600, out = {};
  w.start('maze-dash', ['k1']);
  let g = w.game;
  out.m1 = g.hunters.length; g.newMaze(2); out.m2 = g.hunters.length; g.newMaze(6); out.coop6 = g.hunters.length + (g.dark ? 9 : 0);
  w.start('maze-dash', ['k1', 'k2'], 'versus:hunters'); g = w.game; g.newMaze(3); out.m3 = g.hunters.length;
  out.hands = g.hunters.map((h) => h.hand).join('');
  // the same start gives the same rounds wherever the player is
  const tiles = g.tiles.map((r) => r.slice());
  const trace = (py) => { g.tiles = tiles.map((r) => r.slice()); g.hunters = [{ x: 21, y: 9, dir: 'l', hand: 'r', speed: 4, stun: 0 }];
    const h = g.hunters[0], p = g.players[0]; p.x = 1; p.y = py; p.dir = null; p.inv = 1e9; let path = '', minX = 99;
    for (let i = 0; i < 900; i++) { g.timeLeft = 99; p.input = inp(); g.step(1 / 60); path += Math.round(h.x) + ',' + Math.round(h.y) + ';'; minX = Math.min(minX, h.x); } return [path, minX]; };
  const [pa, ma] = trace(1), [pb] = trace(19);
  out.fixed = pa === pb; out.minX = Math.round(ma * 10) / 10;
  // stun: a touch stuns the player in place; the hunter keeps going; full speed back within 5 s
  g.newMaze(3); g.dark = false; const h = g.hunters[0], p = g.players[0];
  g.hunters = [h]; p.inv = 0; p.x = Math.round(h.x); p.y = Math.round(h.y); p.dir = null;
  const lives = g.lives;
  g.timeLeft = 99; g.step(1 / 60);
  out.stunned = p.stun > 0 && !p.dead && g.lives === lives;
  const px = p.x + p.y; let hd = 0;
  for (let i = 0; i < 60; i++) { g.timeLeft = 99; p.input = inp({ x: 1 }); const hx0 = h.x, hy0 = h.y; g.step(1 / 60); hd += Math.abs(h.x - hx0) + Math.abs(h.y - hy0); }
  out.still = Math.abs(p.x + p.y - px) < 1e-6; out.hunterMoved = hd > 1;
  let t = 61; while (p.stun > 0 && t < 900) { g.timeLeft = 99; g.step(1 / 60); t++; }
  out.secs = Math.round(t / 60 * 10) / 10;
  w.start('maze-dash', ['k1', 'k2'], 'versus'); out.race = w.game.hunters.length;
  w.start('maze-dash', ['k1', 'k2'], 'versus:hunters'); out.huntersMode = w.game.hunters.length;
  out.others = ['dark', 'blockers', 'catch'].map((v) => { w.start('maze-dash', ['k1', 'k2'], 'versus:' + v); return w.game.hunters.length; }).join('');
  const ok = out.m1 === 0 && out.m2 === 0 && out.coop6 === 0 && out.m3 > 0 && out.hands.startsWith('r') && (out.m3 < 2 || out.hands[1] === 'l') && out.fixed && out.minX > 2 && out.stunned && out.still && out.hunterMoved && out.secs <= 5.1 && out.race === 0 && out.huntersMode > 0 && out.others === '000';
  return ok ? 'ok' : JSON.stringify(out);
});

// Maze Dash: holding a diagonal runs round corners without stopping and without losing speed.
await check('maze-corner', () => {
  const w = window.__w2600;
  w.start('maze-dash', ['k1']);
  const g = w.game, p = g.players[0];
  g.hunters = [];
  // a hand-made maze: a staircase corridor going right and up
  const H = 21, W = 39, T = []; for (let y = 0; y < H; y++) T.push(new Array(W).fill(1));
  let x = 1, y = 19; T[y][x] = 0;
  for (let k = 0; k < 8; k++) { for (let i = 0; i < 2; i++) T[y][++x] = 0; for (let i = 0; i < 2; i++) T[--y][x] = 0; }
  g.tiles = T; g.th = H; g.tw = W; g.gems = []; g.exitRow = 1;
  p.x = 1; p.y = 19; p.dir = null; p.inv = 1e9;
  let stops = 0, minStep = 1e9;
  run(g, 60 * 2, () => {
    g.timeLeft = 99; p.input = inp({ x: 0.75, y: -0.75 });
    const bx = p.x, by = p.y; g.step(1 / 60);
    const d = Math.abs(p.x - bx) + Math.abs(p.y - by);
    if (p.x < 16) { minStep = Math.min(minStep, d); if (d < 1e-6) stops++; }
  });
  const end = { x: p.x, y: p.y };
  // pushing straight into a one-way bend also takes the bend
  p.x = 1; p.y = 19; p.dir = null;
  run(g, 60, () => { g.timeLeft = 99; p.input = inp({ x: 1 }); });
  const bend = p.y < 18;
  return stops === 0 && minStep > 6.5 / 60 * 0.99 && end.x >= 14.9 && bend ? 'ok' : JSON.stringify({ stops, minStep, end, bend, p: [p.x, p.y] });
});

// Firefly Hedge: fireflies keep to the middle of the paths like Maze Dash runners. Holding a
// diagonal flies round corners without stopping and never leaves the path's centre line, and
// pushing straight into a one-way bend takes the bend.
await check('hedge-corner', () => {
  const w = window.__w2600;
  w.start('firefly-hedge', ['k1']);
  const g = w.game, p = g.players[0];
  g.spiders = []; g.freeze = 0;
  // a hand-made garden: a staircase path going right and up
  const H = 15, W = 39, T = []; for (let y = 0; y < H; y++) T.push(new Array(W).fill(1));
  let x = 1, y = 13; T[y][x] = 0;
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 2; i++) T[y][++x] = 0; for (let i = 0; i < 2; i++) T[--y][x] = 0; }
  g.tiles = T; g.th = H; g.tw = W; g.tunnelRows = new Set(); g.tunnelCols = new Set(); g.webs = [];
  const place = () => { p.gx = 1; p.gy = 13; p.dir = null; p.want = null; p.inv = 1e9; g.sync(p); };
  place();
  let stops = 0, offLine = 0, minStep = 1e9;
  run(g, 60 * 2, () => {
    p.input = inp({ x: 0.75, y: -0.75 });
    const bx = p.gx, by = p.gy; g.step(1 / 60);
    if (Math.abs(p.gx - Math.round(p.gx)) > 1e-6 && Math.abs(p.gy - Math.round(p.gy)) > 1e-6) offLine++;
    const d = Math.abs(p.gx - bx) + Math.abs(p.gy - by);
    if (p.gx < 12) { minStep = Math.min(minStep, d); if (d < 1e-6) stops++; }
  });
  const end = { x: p.gx, y: p.gy };
  place();
  run(g, 60, () => { p.input = inp({ x: 1 }); });
  const bend = p.gy < 12;
  return stops === 0 && offLine === 0 && minStep > 7 / 60 * 0.99 && end.x >= 12.9 && bend ? 'ok' : JSON.stringify({ stops, offLine, minStep, end, bend });
});

// Vine Runners: with four players every runner starts inside the view, side by side without
// covering each other, and four runners on one vine hang apart.
await check('vine-four', () => {
  const w = window.__w2600;
  w.start('vine-runners', ['k1', 'k2', 'k3', 'k4']);
  const g = w.game, ps = g.players;
  const apart = (min = 20) => ps.every((a) => ps.every((b) => a === b || Math.hypot(a.x - b.x, a.y - b.y) >= min));
  const inView = () => ps.every((p) => p.x > 10 && p.x < 630 && p.y > 40 && p.y <= 250);
  const start = inView() && apart();
  // run off the right edge: everyone comes in together on the next screen
  for (let f = 0; f < 60 * 8 && g.screen === 0; f++) { ps.forEach((p) => (p.input = inp({ x: 1 }))); g.step(1 / 60); }
  const flipped = g.screen > 0 && inView() && apart();
  g.enter(g.world.findIndex((s, i) => i > 0 && s.kind === 'pit'), 1);
  ps.forEach((p) => { g.spawn(p); p.inv = 1e9; });
  run(g, 120, (f) => {
    ps.forEach((p) => (p.input = inp()));
    if (f % 20 === 0 && f / 20 < 4) { const p = ps[f / 20], tip = g.vineTip(); Object.assign(p, { x: tip.x, y: tip.y + 16, ground: false, vx: 0, vy: 0, grabCool: 0 }); }
  });
  const vine = ps.every((p) => p.vine) && inView() && apart(26);
  return start && flipped && vine ? 'ok' : JSON.stringify({ start, flipped, vine, ps: ps.map((p) => [Math.round(p.x), Math.round(p.y), !!p.vine]) });
});

// Floe Builder: jumping down onto a floe that is under you keeps you alive and adds a block
await check('floe-land', () => {
  window.__w2600.start('floe-builder', ['k1']);
  const g = window.__w2600.game;
  const p = g.players[0];
  let landed = 0, tries = 0;
  for (let k = 0; k < 20; k++) {
    p.dead = false; p.row = -1; p.y = 128; p.jump = null; p.inv = 0;
    const row = g.rows[0];
    const [a, b] = g.floeSpans(row).find(([a, b]) => a > 40 && b < 600) || [];
    if (a === undefined) { run(g, 20); continue; }
    // aim for the middle of the floe where it will be when we land
    p.x = (a + b) / 2 + row.dir * row.speed * 0.38;
    tries++;
    const before = g.blocks;
    run(g, 1, () => { p.input = inp({ y: 1, down: true, downP: true }); });
    run(g, 30, () => { p.input = inp(); });
    if (!p.dead && p.row === 0) landed++;
    run(g, 1, () => { p.input = inp({ y: -1, up: true, upP: true }); });
    run(g, 30, () => { p.input = inp(); });
    void before;
  }
  return `${landed}/${tries} landings, igloo ${g.blocks}`;
});

// Floe Builder: holding down keeps hopping row after row (no need to press again)
await check('floe-hold', () => {
  window.__w2600.start('floe-builder', ['k1']);
  const g = window.__w2600.game, p = g.players[0];
  const rows = new Set();
  run(g, 240, () => { p.inv = 99; p.input = inp({ y: 1, down: true }); rows.add(p.row); });
  return rows.has(3) ? 'ok' : 'reached rows ' + [...rows].join(',');
});

// Floe Builder: walking into the finished igloo counts the blocks away, then the degrees, scoring
// each; lives come the moment the score passes each 1,000
await check('floe-tally', () => {
  window.__w2600.start('floe-builder', ['k1']);
  const g = window.__w2600.game, p = g.players[0];
  g.blocks = g.need; g.temp = 20; g.score = 0; g.nextLife = 1000;
  p.x = 540; p.row = -1; p.y = 128;
  const lives = g.lives;
  run(g, 2, () => { p.input = inp(); });
  const mid = [];
  run(g, 60 * 6, () => { if (g.tally) mid.push(g.blocks); });
  const counted = mid.includes(8) && g.level === 2;
  return counted && g.score === 1000 + 16 * 20 + 20 * 15 && g.lives === lives + 1 ? 'ok' : JSON.stringify({ level: g.level, score: g.score, lives: g.lives, was: lives });
});

// Floe Builder: points per block stop growing after level 5, the ice stops speeding up after level 8,
// and a swimmer drifts along with the row's ice
await check('floe-caps', () => {
  window.__w2600.start('floe-builder', ['k1']);
  const g = window.__w2600.game, p = g.players[0];
  const speed = (w) => { g.newLevel(w); return g.rows[0].speed; };
  const pts = (w) => { g.newLevel(w); g.rows.forEach((r) => (r.visited = false)); g.blocks = 0; const s0 = g.score; g.landed(p, g.rows[0]); return g.score - s0; };
  const s7 = speed(7), s8 = speed(8), s12 = speed(12), p4 = pts(4), p5 = pts(5), p9 = pts(9);
  g.newLevel(2);
  const row = g.rows[1];
  // put the swimmer in open water, far from every floe
  let x = 320;
  for (let k = 0; k < 64; k++) { const c = 40 + k * 9; if (g.floeSpans(row).every(([a, b]) => c < a - 40 || c > b + 40)) { x = c; break; } }
  p.row = 1; p.y = row.y; p.jump = null; p.inv = 0; p.x = x; p.swim = 0; g.fallIn(p);
  const x0 = p.x;
  run(g, 6, () => { p.input = inp(); });
  const moved = p.x - x0, want = g.rowVel(row) * 6 / 60;
  const drift = p.swim > 0 && Math.abs(moved - want) < 0.5;
  return s8 > s7 && s12 === s8 && p5 > p4 && p9 === p5 && drift ? 'ok' : JSON.stringify({ s7, s8, s12, p4, p5, p9, moved, want, swim: p.swim });
});

// Four Walls co-op: losing an extra ball costs no life; losing the last ball in play does
await check('walls-lives', () => {
  window.__w2600.start('four-walls', ['k1']);
  const g = window.__w2600.game;
  const out = (b) => { b.held = null; b.x = 320; b.y = 400; b.vx = 0; b.vy = 100; };
  g.balls = [{ x: 100, y: 100, vx: 50, vy: -50, owner: g.players[0] }, { x: 320, y: 400, vx: 0, vy: 100, owner: g.players[0] }];
  const l0 = g.lives;
  run(g, 1);
  const l1 = g.lives;
  out(g.balls.find((b) => !b.held));
  run(g, 1);
  return l1 === l0 && g.lives === l0 - 1 ? 'ok' : JSON.stringify({ l0, l1, l2: g.lives });
});

// Four Walls: the fortress is hollow with walls 3 bricks thick, a crystal blows up the bricks round it,
// a caught power-up works (guns shoot bricks)
await check('walls-specials', () => {
  window.__w2600.start('four-walls', ['k1']);
  const g = window.__w2600.game;
  const hollow = !g.bricks.some((k) => Math.abs(k.gx + 0.5) < 2.5 && Math.abs(k.gy + 0.5) < 2.5);
  const thick = Math.max(...g.bricks.map((k) => k.ring)) >= 3;
  const c = g.bricks.find((k) => k.ring === 2);
  for (const k of g.bricks) k.kind = null;
  c.kind = 'crystal';
  const n0 = g.bricks.length;
  g.killBrick(c, g.players[0]);
  g.bricks = g.bricks.filter((k) => !k.dead);
  const blown = n0 - g.bricks.length;
  const p = g.players[0];
  g.items = [{ x: p.pos, y: 340, kind: 'gun', side: 0, t: 0 }];
  run(g, 2, () => { p.input = inp(); });
  const gun = p.gunT > 0 && !g.items.length;
  const n1 = g.bricks.length;
  run(g, 60 * 3, () => { p.input = inp(); });
  const shot = g.bricks.length < n1;
  return hollow && thick && blown === 9 && gun && shot ? 'ok' : JSON.stringify({ hollow, thick, blown, gun, shot });
});

// Night Drive: holding gas passes cars
await check('drive-pass', () => {
  window.__w2600.start('night-drive', ['k1']);
  const g = window.__w2600.game;
  run(g, 60 * 30, (i) => { g.players[0].input = inp({ a: true, x: Math.sin(i / 40) }); });
  return { passed: g.passed, speed: Math.round(g.speed) };
});

// Night Drive: co-op is a five-day trip (DAY 1/5); meeting the last day's quota wins.
await check('drive-trip', () => {
  window.__w2600.start('night-drive', ['k1']);
  const g = window.__w2600.game;
  if (g.lastLevel !== 5) return 'lastLevel ' + g.lastLevel;
  g.newDay(5); g.roads[0].passed = g.quota; g.dayT = 79.99;
  run(g, 10, () => { g.players[0].input = inp({}); });
  return g.over && g.won ? 'ok' : 'over ' + g.over + ' won ' + g.won;
});

// Night Drive: roadside posts come and go in runs, and stand outside the kerb.
await check('drive-posts', () => {
  window.__w2600.start('night-drive', ['k1']);
  const g = window.__w2600.game;
  let on = 0;
  for (let k = 0; k < 2000; k++) on += g.postAt(k) ? 1 : 0;
  return on > 400 && on < 1600 ? 'ok' : 'posts in ' + on + ' of 2000 slots';
});

// Night Drive: a crash is the cars touching on screen. A car just short of yours (or just beside it)
// is a near miss, one that touches is a crash (a car you have already passed doesn't count): road cars in co-op, by day and at night, and rival
// cars in split screen.
await check('drive-fair-crash', () => {
  const w = window.__w2600;
  const co = (night, plat, lat, z) => {
    w.start('night-drive', ['k1']);
    const g = w.game, R = g.roads[0], p = g.players[0];
    g.dayT = night ? 60 : 0; R.curve = 0; R.curveTarget = 0; R.curveT = 99; R.speed = 0;
    p.lat = plat; p.bump = 0;
    R.traffic = [{ z, lat, v: 0, col: 'purple', drift: 0 }];
    g.r = () => 0.99; // no new traffic
    run(g, 1, () => { p.input = inp(); });
    return p.bump > 0;
  };
  const split = (dz, lat) => {
    w.start('night-drive', ['k1', 'k2'], 'versus:split');
    const g = w.game, [a, b] = g.players;
    g.dayT = 0; g.cars = []; g.bends = [{ d: 0, c: 0 }, { d: 1e9, c: 0 }]; g.r = () => 0.99;
    a.dist = 100; b.dist = 100 + dz; a.lat = 0; b.lat = lat; a.speed = b.speed = 0; a.bump = b.bump = 0;
    run(g, 1, () => { a.input = inp(); b.input = inp(); });
    return a.bump > 0;
  };
  const r = {
    aheadGap: co(false, 0, 0, 14), aheadTouch: co(false, 0, 0, 5),
    besideGap: co(false, 0.5, 0.31, 5), besideTouch: co(false, 0.5, 0.33, -3),
    nightGap: co(true, 0, 0, 10), nightTouch: co(true, 0, 0, 2),
    rivalGap: split(12, 0), rivalTouch: split(4, 0), rivalBeside: split(4, 0.3), passedCar: co(false, 0, 0.3, -12),
  };
  const ok = !r.aheadGap && r.aheadTouch && !r.besideGap && r.besideTouch && !r.nightGap && r.nightTouch && !r.rivalGap && r.rivalTouch && !r.rivalBeside && !r.passedCar;
  return ok ? 'ok' : JSON.stringify(r);
});

// Apex Grand Prix: at full speed the leading car stays left of mid-screen (co-op, 3 players), and
// the road narrows into a bridge over a taper: a car holding a line near the edge hits the slanted
// rail before the bridge, one that steers in when it sees the taper gets through clean.
await check('apex-camera-taper', () => {
  window.__w2600.start('apex-gp', ['k1', 'k2', 'k3']);
  let g = window.__w2600.game;
  g.time = 999; g.oil = []; g.spawnX = 1e9; g.traffic = [];
  let maxX = 0;
  run(g, 60 * 8, () => { for (const p of g.players) { p.input = inp({ a: true }); p.stun = 0; } maxX = Math.max(maxX, ...g.players.map((p) => p.wx - g.cam)); });
  const b = g.bridges[0], [t0] = g.bounds(b.x - 220), [tm] = g.bounds(b.x - 100), [t1] = g.bounds(b.x + 5);
  const taper = t0 === 64 && tm > t0 && tm < t1 && t1 === b.top;
  const drive = (steer) => {
    window.__w2600.start('apex-gp', ['k1']);
    g = window.__w2600.game;
    g.time = 999; g.oil = []; g.spawnX = 1e9; g.traffic = [];
    const p = g.players[0], br = g.bridges[0];
    p.wx = br.x - 700; g.cam = p.wx - 100; p.y = 80; p.v = 300;
    let crashed = false;
    run(g, 60 * 3, () => {
      const [t, bt] = g.bounds(p.wx + 120);
      p.input = inp({ a: true, y: steer ? Math.max(-1, Math.min(1, ((t + bt) / 2 - p.y) / 10)) : 0 });
      if (p.stun > 0) crashed = true;
    });
    return crashed;
  };
  const straight = drive(false), steered = drive(true);
  const ok = maxX <= 320 && taper && straight && !steered;
  return ok ? 'ok' : JSON.stringify({ maxX, t0, tm, t1, top: b.top, straight, steered });
});

// Rink Rally: something gets scored in two minutes of simple chasing
await check('rink-goals', () => {
  window.__w2600.start('rink-rally', ['k1']);
  const g = window.__w2600.game;
  run(g, 60 * 120, () => {
    const p = g.players[0], pk = g.puck;
    const a = Math.atan2(190 - pk.y, 620 - pk.x);
    let tx = pk.x - Math.cos(a) * 18, ty = pk.y - Math.sin(a) * 18;
    if (p.x > pk.x - 6) { tx = pk.x - 40; ty = pk.y + (p.y < pk.y ? -30 : 30); }
    p.input = inp({ x: Math.max(-1, Math.min(1, (tx - p.x) / 8)), y: Math.max(-1, Math.min(1, (ty - p.y) / 8)) });
  });
  return { us: g.us, them: g.them, level: g.level };
});

// Jungle Strike: the screen scrolls up by itself (slower when it is full of enemies) and keeps the
// squad on screen; a G crate raises the gun level, armor soaks up a hit, a lost life costs a gun level.
await check('jungle-strike', () => {
  window.__w2600.start('jungle-strike', ['k1']);
  let g = window.__w2600.game;
  const p = g.players[0];
  p.inv = 99; g.spawnT = 99; g.driftT = 99;
  const cam0 = g.cam;
  let off = 0;
  run(g, 360, () => { p.input = inp(); if (p.wy < g.cam + 10 || p.wy > g.cam + 330.5) off++; });
  const clear = g.scroll, moved = cam0 - g.cam;
  window.__w2600.start('jungle-strike', ['k1']);
  g = window.__w2600.game;
  const q = g.players[0];
  q.inv = 99; g.spawnT = 99; g.turrets = [];
  for (let i = 0; i < 10; i++) g.enemies.push({ x: 60 + i * 50, wy: g.cam + 60, vx: 0, vy: 0, think: 99, cool: 99, hp: 1, hitT: 0 });
  run(g, 240, () => { q.input = inp(); g.enemies.forEach((e) => { e.think = 99; e.cool = 99; e.vx = e.vy = 0; e.wy = g.cam + 60; }); });
  const busy = g.scroll;
  q.inv = 0; g.enemies = []; g.eshots = [];
  g.items.push({ kind: 'gun', x: q.x, wy: q.wy, t: 0 });
  run(g, 1, () => { q.input = inp(); });
  const gun = q.gun;
  g.items.push({ kind: 'armor', x: q.x, wy: q.wy, t: 0 });
  run(g, 1, () => { q.input = inp(); });
  const armor = q.armor;
  g.kill(q); const soaked = !q.dead && q.armor === 0;
  q.inv = 0; g.kill(q); const lost = q.dead && q.gun === 0;
  const ok = moved > 40 && off === 0 && busy < clear * 0.5 && gun === 1 && armor === 1 && soaked && lost;
  return ok ? 'ok' : JSON.stringify({ moved, off, clear, busy, gun, armor, soaked, lost });
});

// Multiplayer starts: nobody begins inside a wall or leaves the start room on their own.
await check('mp-start', () => {
  const out = {};
  for (const id of ['firefly-hedge', 'brick-rain', 'shaft-rescue', 'jungle-strike', 'vine-runners', 'volt-maze']) {
    window.__w2600.start(id, ['k1', 'k2', 'k3', 'k4']);
    const g = window.__w2600.game;
    const room0 = g.room ?? g.screen ?? g.level;
    run(g, 60, () => g.players.forEach((p) => (p.input = inp())));
    const room1 = g.room ?? g.screen ?? g.level;
    const dead = g.players.filter((p) => p.dead).length;
    out[id] = room0 === room1 && dead === 0 ? 'ok' : `moved ${room0}->${room1}, dead ${dead}`;
  }
  return out;
});

// Volt Maze: shooting the last robot says ROOM CLEARED and pays the bonus to the shooter; an even
// room has a power cell that pays when grabbed; nothing more is paid on the way out.
await check('volt-maze-goals', () => {
  window.__w2600.start('volt-maze', ['k1', 'k2']);
  const g = window.__w2600.game, [p, q] = g.players;
  g.grinT = 99;
  g.robots = [{ x: p.x + 60, y: p.y, cool: 99, think: 99, vx: 0, vy: 0 }];
  g.walls = g.walls.filter((w) => !(w.y < p.y + 6 && w.y + w.h > p.y - 6 && w.x > p.x && w.x < p.x + 70));
  p.fx = 1; p.fy = 0;
  run(g, 30, (i) => { p.input = inp({ a: true }); q.input = inp(); });
  const want = 10 * g.startCount * g.level;
  const cleared = g.cleared && /ROOM CLEARED/.test(g.banner?.text || '') && p.score === 50 + want && q.score === 0 && g.score === p.score;
  const before = g.score;
  g.from = 'e'; g.newRoom(2);
  const hasCell = !!g.cell && /GRAB THE CELL/.test(g.banner.text);
  const noExitBonus = g.score === before;
  let cellPaid = false;
  if (g.cell) { q.x = g.cell.x; q.y = g.cell.y; q.inv = 9; run(g, 1, () => { p.input = inp(); q.input = inp(); }); cellPaid = !g.cell && q.score === 200; }
  return cleared && hasCell && noExitBonus && cellPaid ? 'ok' : JSON.stringify({ cleared, banner: g.banner?.text, ps: p.score, qs: q.score, want, hasCell, noExitBonus, cellPaid });
});

// Brick Rain: a full row melts away and scores; co-op wells grow with the players and nobody's brick
// overlaps another's; in versus a topped-out player is out while the others play on.
await check('brick-rain', () => {
  window.__w2600.start('brick-rain', ['k1']);
  let g = window.__w2600.game;
  let p = g.players[0];
  run(g, 30, () => { p.input = inp(); });
  const w = g.wells[0], R = w.cells.length;
  // fill the bottom row except where an upright I brick will land, then drop it
  w.cells[R - 1].fill('O'); w.cells[R - 1][0] = null;
  p.piece = { k: 'I', rot: 1, x: -2, y: 2, id: 999 };
  run(g, 2, () => { p.input = inp({ up: true, upP: true, y: -1 }); });
  const cleared = w.lines, score = g.score, bottom = w.cells[R - 1].filter(Boolean).length;
  window.__w2600.start('brick-rain', ['k1', 'k2', 'k3', 'k4']);
  g = window.__w2600.game;
  let overlap = 0;
  run(g, 60 * 20, () => {
    g.players.forEach((q, i) => (q.input = inp({ x: i % 2 ? 1 : -1, y: 1 })));
    const seen = new Set();
    for (const q of g.players) if (q.piece) for (const [x, y] of g.cellsOf(q.piece)) { const k = x + ',' + y; if (seen.has(k)) overlap++; seen.add(k); }
  });
  const coop = { cols: g.wells[0].cols, overlap, over: g.over };
  window.__w2600.start('brick-rain', ['k1', 'k2'], 'versus');
  g = window.__w2600.game;
  run(g, 60 * 40, () => { g.players[0].input = inp({ y: 1 }); g.players[1].input = inp(); });
  return { cleared, score, bottom, coop, versus: { wells: g.wells.length, p1out: g.players[0].out, p2out: g.players[1].out } };
});

// Jungle Strike aim assist: a shot about to miss a soldier by a hair leans in and hits close up; at long
// range it bends only a little, so just the narrowest misses hit. A wider miss flies straight. Also: cages hold a prisoner or supplies.
await check('jungle-aim', () => {
  const w = window.__w2600;
  w.start('jungle-strike', ['k1']);
  const g = w.game, p = g.players[0];
  run(g, 60);
  const shot = (dist, off, frames = 50) => {
    g.trees = []; g.rocks = []; g.turrets = []; g.cages = []; g.eshots = []; g.spawnT = 99;
    p.inv = 99; p.x = 320; p.wy = g.cam + 300;
    const e = { x: 320 + off, wy: p.wy - dist, vx: 0, vy: 0, cool: 99, think: 99, hp: 1, hitT: 0 };
    g.enemies = [e];
    g.shots = [{ x: 320, wy: p.wy - 8, vx: 0, vy: -380, life: 0.7, d: 0, owner: p }];
    run(g, frames);
    return e.dead ? 'hit' : 'miss';
  };
  const bend = (dist, off) => { shot(dist, off, 10); const s = g.shots[0]; return s ? Math.abs(s.vx) > 1 : false; };
  const got = [shot(100, 0), shot(100, 13), shot(60, 14), shot(100, 18), shot(220, 11.5), shot(220, 14.5), bend(220, 14.5)];
  // close near misses hit; a wider miss doesn't; far off, a hair's miss still hits, a bigger one only bends
  const want = ['hit', 'hit', 'hit', 'miss', 'hit', 'miss', true];
  w.start('jungle-strike', ['k1']);
  const kinds = new Set();
  for (let st = 1; st <= 4; st++) { w.game.newStage(st); for (const c of w.game.cages) kinds.add(c.kind); }
  const ok = JSON.stringify(got) === JSON.stringify(want) && kinds.has('prisoner') && kinds.has('cache');
  return ok ? 'ok' : JSON.stringify({ got, kinds: [...kinds] });
});

// Squid Dive: a jet runs until rock and stops on the tile before it; a swipe on the touchscreen starts
// a jet; a team-mate's touch frees a bubbled squid; the net sweeps a squid along to the team, or takes a life;
// pearls charge a net hold that is used when the net comes close.
await check('squid-dive', () => {
  const w = window.__w2600;
  w.start('squid-dive', ['k1', 'k2']);
  const g = w.game, [p, q] = g.players;
  g.netWait = 99;
  const n = g.nodes.find((k) => k.y > 6 && [...'lrud'].some((d) => g.jetFrom(k.x, k.y, d).path.length > 1));
  const d = [...'lrud'].find((dd) => g.jetFrom(n.x, n.y, dd).path.length > 1);
  const end = g.jetFrom(n.x, n.y, d);
  p.x = n.x; p.y = n.y; g.stop(p); p.inv = 99; q.inv = 99;
  run(g, 90, (i) => { p.input = inp(i === 0 ? { [d === 'l' ? 'leftP' : d === 'r' ? 'rightP' : d === 'u' ? 'upP' : 'downP']: true } : {}); q.input = inp(); });
  const last = end.path[end.path.length - 1];
  const fd = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[p.dir];
  const stopped = !p.moving && p.x === last[0] && p.y === last[1] && (end.goal || p.done || g.rock(p.x + fd[0], p.y + fd[1]));
  // swipe: the one person is on a touchscreen
  p.x = n.x; p.y = n.y; g.stop(p); p.done = false;
  const sw = { l: [-30, 0], r: [30, 0], u: [0, -30], d: [0, 30] }[d];
  g.touches = [{ id: 7, x: 300, y: 200 }]; run(g, 1, () => { p.input = inp(); q.input = inp(); });
  g.touches = [{ id: 7, x: 300 + sw[0], y: 200 + sw[1] }]; run(g, 2, () => { p.input = inp(); q.input = inp(); });
  const swiped = p.moving || p.x !== n.x || p.y !== n.y;
  g.touches = null;
  // bubble and rescue
  p.x = n.x; p.y = n.y; g.stop(p); p.inv = 0; q.x = n.x + 6; q.y = n.y; g.stop(q); q.done = false;
  g.hurt(p); const bubbled = p.bubble > 0 && !p.dead;
  q.x = p.x; q.y = p.y - g.bubbleRise(p); const qs = q.score;
  run(g, 2, () => { p.input = inp(); q.input = inp(); });
  const freed = p.bubble === 0 && !p.dead && q.score >= qs + 5;
  // the net: with a team-mate well ahead, a squid it reaches is swept along to them for free;
  // with nobody ahead it costs a life
  const tq = g.nodes.find((k) => k.y > p.y + 9);
  q.x = tq.x; q.y = tq.y; g.stop(q); const lives = g.lives; p.inv = 0; q.inv = 99; g.netWait = 0; g.anchorT = 0; g.netY = p.y - 0.3;
  run(g, 2, () => { p.input = inp(); q.input = inp(); });
  const swept = !p.dead && g.lives === lives && p.y >= g.netY + 5;
  p.inv = 0; g.netY = p.y - 0.3; q.y = g.netY + 2;
  run(g, 2, () => { p.input = inp(); q.input = inp(); });
  const netted = p.dead && g.lives === lives - 1;
  // pearls charge a net hold, which slows the net by itself once it comes close to the team
  w.start('squid-dive', ['k1']);
  const h = w.game, s1 = h.players[0];
  h.holds = 0; h.charge = h.chargeNeed() - 1;
  const pk = [...h.pearls][0]; h.enter(s1, pk % 23, Math.floor(pk / 23));
  const charged = h.holds === 1 && h.charge === 0;
  s1.x = 1; s1.y = 3; h.stop(s1); s1.inv = 99; h.netWait = 0; h.anchorT = 0; h.netY = 0;
  run(h, 2, () => { s1.input = inp(); });
  const y0 = h.netY; run(h, 60, () => { s1.input = inp(); });
  const held = h.holds === 0 && h.anchorT > 0.8 && h.netY > y0 && h.netY - y0 < 0.3;
  // pearls are 1 point and shells 5; every 400 points the team gets an extra life
  const lv = h.lives; h.score = 399; h.nextLife = 400; h.add(1);
  const extra = h.lives === lv + 1 && h.nextLife === 800;
  // stored holds and the pearl count start again in each new trench, and every reachable square has a pearl
  h.holds = 2; h.charge = 30; h.anchorT = 3; h.newTrench(2);
  const reset = h.holds === 0 && h.charge === 0 && h.anchorT === 0 && h.reach && [...h.reach].every((k) => { const y = Math.floor(k / 23); return y <= 3 || y >= h.len || h.pearls.has(k) || h.shells.some((o) => o.y * 23 + o.x === k) || h.anchors.some((o) => o.y * 23 + o.x === k) || h.spikes.some((o) => o.y * 23 + o.x === k); });
  const ok = stopped && swiped && bubbled && freed && swept && netted && charged && held && extra && reset;
  return ok ? 'ok' : JSON.stringify({ stopped, swiped, bubbled, freed, swept, netted, charged, held, extra, reset, d, p: [p.x, p.y], last, lives, now: g.lives });
});

// Pothole Party: a hole swallows what is its own size or smaller and nothing bigger; two joined team-mates
// swallow one size up; the roller flattens a hole; the clock costs an extra time, then the game; eating
// enough brings the next place.
await check('pothole-party', () => {
  const w = window.__w2600;
  w.start('pothole-party', ['k1', 'k2']);
  const g = w.game, [p, q] = g.players, idle = () => { p.input = inp(); q.input = inp(); };
  const put = (c, x, y) => { const it = { kind: g.place().things[c - 1][0], c, x, y, air: 0, wob: 0, flip: false, walk: false, a: 0, turn: 9 }; g.items.push(it); return it; };
  const clear = () => { g.items = []; p.inv = q.inv = 9; p.size = q.size = 1; p.mass = q.mass = 0; p.full = q.full = 0; };
  clear(); p.x = 200; p.y = 200; q.x = 500; q.y = 300;
  const small = put(1, 200, 200), big = put(2, 200, 202); put(5, 400, 90);
  run(g, 10, idle);
  const eats = small.gone && !big.gone && p.score > 0;
  q.x = 214; q.y = 200; run(g, 30, idle);
  const joined = big.gone && p.team.length === 2;
  clear(); put(5, 400, 90); p.size = 3; p.x = 300; p.y = 200; q.x = 60; q.y = 330; p.inv = 0;
  g.rollers = [{ x: 260, y: 200, dir: 1, warn: 0, turn: 0 }];
  run(g, 60, idle);
  const flat = p.size === 2 && p.flat > 0; g.rollers = [];
  const lives = g.lives; g.time = 0.01; run(g, 2, idle);
  const extra = g.lives === lives - 1 && g.time > 5 && !g.over;
  g.eaten = g.total; run(g, 60 * 9, idle);
  const next = g.level === 2 && g.items.length > 30;
  g.lives = 0; g.time = 0.01; run(g, 2, idle);
  const ok = eats && joined && flat && extra && next && g.over;
  return ok ? 'ok' : JSON.stringify({ eats, joined, flat, extra, next, over: g.over, size: p.size, level: g.level });
});

// Leaf Leapers: every row of a stalk has a sound leaf in reach of the row below; a frog bounces on its own;
// one on top of another is flung high; a fall costs a life; the cloud leads to the next stalk.
await check('leaf-leapers', () => {
  const w = window.__w2600;
  w.start('leaf-leapers', ['k1', 'k2']);
  const g = w.game, [p, q] = g.players, idle = () => { p.input = inp(); q.input = inp(); };
  let worst = 0, wide = 0;
  for (let l = 1; l <= 12; l++) {
    g.newStalk(l);
    const sound = g.leaves.filter((o) => o.kind !== 'dry');
    let a = sound[0], reach = [a];
    // climb greedily: from everything reached so far, what else can be reached (90% of a full jump)?
    const seen = new Set(reach);
    for (let i = 0; i < reach.length; i++) for (const o of sound) {
      if (seen.has(o) || o.a <= reach[i].a || o.a - reach[i].a > 80) continue;
      const up = o.a - reach[i].a, t = (335 + Math.sqrt(335 * 335 - 2 * 620 * up)) / 620;
      const dx = reach[i].kind === 'ground' ? 0 : Math.abs(((o.x - reach[i].x + 960) % 640) - 320);
      if (dx - o.w / 2 <= 178 * t * 0.9) { seen.add(o); reach.push(o); }
    }
    if (!reach.some((o) => o.kind === 'cloud')) worst = l;
    wide = Math.max(wide, ...sound.map((o, i) => (i ? o.a - sound[i - 1].a : 0)));
  }
  g.newStalk(1); g.wasps = [];
  run(g, 200, idle);
  const bounces = !p.dead && p.a >= 14 && g.lives === g.diff.lives + 1;
  g.newStalk(1); g.wasps = []; g.puffs = [];
  p.x = 300; p.a = 60; p.vy = -50; p.hb = 0; q.x = 302; q.a = 44; q.vy = 100; g.heads();
  const leap = p.vy > 400;
  const lives = g.lives; q.x = 100; q.a = g.base + 100; q.vy = 0; p.inv = 0; p.last = g.base + 50; p.a = g.base - 20; run(g, 1, idle);
  const fell = p.dead && g.lives === lives - 1;
  run(g, 240, idle); const back = !p.dead && p.a > g.base;
  g.arrive(p); g.arrive(q); run(g, 2, idle);
  const next = g.level === 2 && !p.done;
  const ok = !worst && bounces && leap && fell && back && next;
  return ok ? 'ok' : JSON.stringify({ worst, wide, bounces, leap, fell, back, next });
});

// Lawn Loop: coming back to the lawn mows the inside of the loop and catches the mole in it; driving back over
// your own track only drops that part; a mole on the open track costs a life on Normal, and only the track on
// Story; in versus a loop takes a rival's lawn and crossing a rival's track cuts them off.
await check('lawn-loop', () => {
  const w = window.__w2600, W = 52;
  const drive = (g, p, d, n) => { const v = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[d], x = p.cx + v[0] * n, y = p.cy + v[1] * n; let f = 0; while ((p.cx !== x || p.cy !== y) && f++ < 400 && !p.dead) run(g, 1, () => { for (const q of g.players) q.input = inp(); p.input = inp({ x: v[0], y: v[1] }); }); p.go = false; p.k = 0; g.setXY(p); };
  w.start('lawn-loop', ['k1']);
  let g = w.game, p = g.players[0];
  g.gifts = []; g.moles = [{ x: 24.5, y: 7.5, a: 0, t: 99, up: 0, dig: 0 }]; g.frozen = 999;
  p.cx = 21; p.cy = 11; p.go = false; p.k = 0;
  const m0 = g.mown;
  drive(g, p, 'u', 7); const open = p.trackCells.length === 7;
  drive(g, p, 'r', 8); drive(g, p, 'd', 7);
  const loop = !p.trackCells.length && g.own[7 * W + 24] === 1 && g.mown - m0 === 9 * 7 && g.moles.length === 0;
  // out and straight back over the track: it is dropped again, and nothing is lost
  p.cx = 21; p.cy = 13; p.go = false; p.k = 0; const lives = g.lives;
  drive(g, p, 'l', 4); const four = p.trackCells.length; drive(g, p, 'r', 2);
  const trim = four === 4 && p.trackCells.length === 2 && g.lives === lives;
  // a mole digs over the open track
  p.inv = 0; g.frozen = 0; g.moles = [{ x: 19.5, y: 13.5, a: 0, t: 99, up: 0, dig: 0 }]; g.dig(g.moles[0], 1 / 60);
  const cut = p.dead && g.lives === lives - 1 && !p.trackCells.length;
  w.setDiff(0); w.start('lawn-loop', ['k1']); g = w.game; p = g.players[0]; g.moles = []; g.gifts = [];
  p.cx = 21; p.cy = 13; p.go = false; p.k = 0; drive(g, p, 'l', 3); p.inv = 0; const l0 = g.lives; g.cut(p);
  const kind = !p.dead && g.lives === l0 && !p.trackCells.length;
  w.setDiff(2); w.start('lawn-loop', ['k1', 'k2'], 'versus'); g = w.game; g.moles = []; g.gifts = []; g.own.fill(0);
  const [a, b] = g.players; for (const q of [a, b]) q.inv = 0;
  g.plot(a, 10, 14, 6); g.plot(b, 12, 9, 2); g.count();
  a.cx = 10; a.cy = 14; a.go = false; a.k = 0; b.cx = 30; b.cy = 20; b.go = false; b.k = 0; b.trackCells = [];
  drive(g, a, 'u', 8); drive(g, a, 'r', 5); drive(g, a, 'd', 8);
  const steal = g.own[9 * W + 12] === 1 && g.own[10 * W + 13] === 1;
  b.dead = false; b.inv = 0; b.trackCells = [20 * W + 30]; g.track[20 * W + 30] |= 2; a.cx = 29; a.cy = 20; a.go = false; a.k = 0; drive(g, a, 'r', 1);
  const rival = b.dead;
  const ok = open && loop && trim && cut && kind && steal && rival;
  return ok ? 'ok' : JSON.stringify({ open, loop, trim, cut, kind, steal, rival, mown: g.mown, four });
});

// The archive: archived games leave the main game list but stay playable from ARCHIVE.
await check('archive', () => {
  const w = window.__w2600;
  w.hub(); w.hubArchive(false);
  const main = w.hubList, arch = w.archived;
  w.hubArchive(true); const shown = w.hubList;
  w.pick(arch[0]); const plays = w.scene === 'play' || w.scene === 'hub';
  w.hub(); w.hubArchive(false);
  const ok = main.length === 20 && arch.length >= 1 && !main.includes(arch[0]) && JSON.stringify(shown) === JSON.stringify(arch) && plays && w.games.length === main.length + arch.length;
  return ok ? 'ok' : JSON.stringify({ main: main.length, arch, shown, plays, all: w.games.length });
});

console.log(JSON.stringify(results, null, 1));
console.log(errors.length ? 'page errors: ' + errors.join(' | ') : 'no page errors');
await browser.close();
