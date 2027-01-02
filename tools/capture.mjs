// Makes the screenshots and GIFs used by README.md and docs/. Maintainer tool, not part of the game.
// Usage: python3 -m http.server 8123 &  then  NODE_PATH=$(npm root -g) node tools/capture.mjs [only-id | menus]
// Needs Playwright, ffmpeg and ImageMagick. Writes docs/media/.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SPACING, REHEARSE } from './spacing.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const url = process.env.URL || 'http://localhost:8123/';
const only = process.argv[2] || null;
const media = root + 'docs/media/';
const tmp = root + '.capture/';
mkdirSync(media + 'games', { recursive: true });
mkdirSync(tmp, { recursive: true });

// Per-game bots. Each returns {x, y, a, b} for player i; edges (ap, bp...) are added in the page.
const BOTS = `
window.__bots = {
  t: 0,
  rnd: (i, k, every) => { const s = Math.sin((Math.floor(window.__bots.t / every) + 1) * (12.9898 + i * 7.1 + k * 3.3)) * 43758.5453; return s - Math.floor(s); },
  wander(i, every = 40) { const r = this.rnd(i, 1, every), q = this.rnd(i, 2, every); return { x: r < 0.33 ? -1 : r < 0.66 ? 1 : 0, y: q < 0.33 ? -1 : q < 0.66 ? 1 : 0 }; },
  pulse(n = 8) { return this.t % n < n / 2; },
  toward(p, tx, ty, dead = 6) { return { x: Math.abs(tx - p.x) < dead ? 0 : Math.sign(tx - p.x), y: ty == null || Math.abs(ty - p.y) < dead ? 0 : Math.sign(ty - p.y) }; },
  nearest(p, list) { let b = null, bd = 1e9; for (const o of list || []) { if (o.dead || o.gone || o.alive === false) continue; const d = Math.hypot(o.x - p.x, (o.y ?? p.y) - p.y); if (d < bd) { bd = d; b = o; } } return b; },
};
const B = window.__bots;
window.__botFor = {
  // Runners go through the jungle one behind the other: each stops and starts by its own beat, keeps a body's length
  // from the next, and jumps what's in its way.
  'vine-runners': (i, g, p) => {
    const t = B.t, others = g.players.filter((q) => q !== p && !q.dead);
    const ahead = others.some((q) => q.x > p.x && q.x - p.x < 30 && Math.abs(q.y - p.y) < 40);
    if (p.vine) { const tip = g.vineTip(); return { x: 1, a: tip.x > 425 && tip.vx > 0 }; }
    const pit = g.pitRange();
    if (pit && g.vine && p.ground && p.x < pit[0]) {
      const tip = g.vineTip(), mine = !others.some((q) => (q.vine || !q.ground) || (q.x > p.x && q.x < pit[0]));
      if (p.x < pit[0] - 12) return { x: ahead ? 0 : 1 };
      return { x: 0, a: mine && tip.vx < 0 && tip.x > 300 && tip.x < 318 };
    }
    const things = [...g.logs.map((L) => L.x), ...(g.hazard ? [g.hazard.x] : [])];
    const jump = things.some((x) => x - p.x > 8 && x - p.x < (g.hazard ? 40 : 46)) && p.ground;
    const go = Math.sin(t / (34 + 9 * i) + i * 1.9) > -0.45 - 0.1 * i;
    return { x: !p.ground ? 1 : ahead ? 0 : go || jump ? 1 : 0, y: 0, a: jump || (p.ground && !ahead && go && t % (170 + 40 * i) === 60 + 25 * i) };
  },
  // Each plane flies its own route: blue weaves and fires in bursts, red zigzags fast and fires
  // steadily, green cruises then flies into the bank (once), yellow glides slowly without firing.
  'fuel-river': (i, g, p) => {
    const t = B.t, chan = (dy) => { const r = g.rowAt(p.wy + dy); if (r.il == null) return [r.l, r.r]; return i % 2 === 0 ? [r.l, r.il] : [r.ir, r.r]; };
    let lo = -1e9, hi = 1e9;
    for (let dy = 0; dy <= 60; dy += 10) { const [a, b] = chan(dy); lo = Math.max(lo, a + 14); hi = Math.min(hi, b - 14); }
    if (lo > hi) { const c = (lo + hi) / 2; lo = hi = c; }
    const w = hi - lo, mem = ((B.fr ||= {})[i] ||= {});
    if (i === 2 && p.dead) mem.crashed = true;
    if (i === 2 && !mem.crashed && t > 215) return { x: p.x < 320 ? -1 : 1, y: 0, a: false }; // into the bank
    // its own lane each (blue left … yellow right), each moving its own way, so no two planes overlap
    const tx = lo + w * [0.14 + 0.12 * Math.sin(t / 40), 0.4 + 0.09 * Math.sin(t / 14 + 1.7),
      0.64 + 0.04 * Math.sin(t / 60), 0.87 + 0.08 * Math.sin(t / 95 + 3)][i];
    const d = tx - p.x;
    const a = i === 0 ? t % 40 < 18 && B.pulse(6) : i === 1 ? B.pulse(8) : false;
    return { x: Math.abs(d) < 2 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 30), y: 0, a };
  },
  'descent-wave': (i, g, p) => { const al = (g.aliens || []).filter((a) => !a.dead); const t = al[(i * 7 + Math.floor(B.t / 90)) % Math.max(1, al.length)]; return { ...(t ? B.toward(p, t.x, null, 4) : { x: 0 }), y: 0, a: B.pulse(10) }; },
  'skyguard': (i, g, p) => { const ms = (g.missiles || []).slice().sort((a, b) => b.y - a.y); const m = ms[i % Math.max(1, ms.length)]; if (!m) return { ...B.wander(i), a: false }; const tx = m.x + m.vx * 40, ty = m.y + m.vy * 40; const d = Math.hypot(tx - p.x, ty - p.y); return { ...B.toward(p, tx, ty, 8), a: d < 30 && B.pulse(20) }; },
  'drift-field': (i, g, p) => ({ x: B.rnd(i, 1, 30) < 0.5 ? -1 : 1, y: B.rnd(i, 2, 50) < 0.3 ? -1 : 0, a: B.pulse(10) }),
  'iron-yard': (i, g, p) => { const w = B.wander(i, 50); return { x: w.x, y: B.rnd(i, 4, 60) < 0.7 ? -1 : 0, a: B.pulse(16) }; },
  'fuse-catch': (i, g, p) => { const bs = (g.bombs || []).filter((b) => !b.gone).sort((a, b) => b.y - a.y); const b = bs[i % Math.max(1, bs.length)] || bs[0]; return { x: b ? (Math.abs(b.x - p.x) < 6 ? 0 : Math.sign(b.x - p.x)) : 0, y: 0, a: false }; },
  'four-walls': (i, g, p) => { const b = B.nearest(p.side < 2 ? { x: p.pos, y: p.side === 0 ? 330 : 30 } : { x: p.side === 2 ? 20 : 620, y: p.pos }, g.balls); if (!b) return { x: 0, y: 0, a: true }; const want = p.side < 2 ? b.x : b.y; const s = Math.abs(want - p.pos) < 6 ? 0 : Math.sign(want - p.pos); return p.side < 2 ? { x: s, y: 0, a: B.pulse(30) } : { x: 0, y: s, a: B.pulse(30) }; },
// each pilot searches a part of the shaft of their own and moves off when another comes close
  'shaft-rescue': (i, g, p) => {
    const near = g.players.find((q) => q !== p && !q.dead && Math.abs(q.x - p.x) < 34 && Math.abs(q.y - p.y) < 34);
    const w = B.wander(i, 45 + 7 * i), home = 90 + 150 * i, side = Math.abs(p.x - home) > 80 ? Math.sign(home - p.x) : w.x;
    return { x: near ? Math.sign(p.x - near.x) || (i % 2 ? 1 : -1) : side, y: B.rnd(i, 5, 30) < 0.35 ? -1 : 0, a: B.pulse(8) && B.rnd(i, 7, 50) < 0.6, b: B.rnd(i, 6, 120) < 0.05 };
  },
  'firefly-hedge': (i, g, p) => { const w = B.wander(i, 30); return { x: w.x || (B.rnd(i, 12, 30) < 0.5 ? 1 : -1), y: w.y }; },
  // the game's own computer player, one press every 6 frames
  'brick-rain': (i, g, p) => { const m = ((B.mem ||= {})[i] ||= { rnd: () => 0.5, skill: 0.9, k: 0 }); if ((m.k++) % 6) return {}; return g.constructor.bot(g, p, m) || {}; },
  'maze-dash': (i, g, p) => { const w = B.wander(i, 25); return { x: B.rnd(i, 7, 25) < 0.5 ? 1 : w.x, y: w.y }; },
  'floe-builder': (i, g, p) => { const ph = Math.floor(B.t / 50) % 8; return { x: B.wander(i, 30).x * 0.6, y: ph < 4 ? 1 : -1, a: false }; },
  'jungle-strike': (i, g, p) => { const w = B.wander(i, 35); return { x: w.x, y: B.rnd(i, 8, 35) < 0.6 ? -1 : w.y, a: B.pulse(8), b: B.rnd(i, 9, 90) < 0.04 }; },
  'apex-gp': (i, g, p) => { const [lo, hi] = g.bounds(p.wx + 90); const ty = lo + ((hi - lo) * (i + 1)) / (g.n + 1); return { x: 1, y: Math.abs(ty - p.y) < 6 ? 0 : Math.sign(ty - p.y), a: true }; },
  'night-drive': (i, g, p) => { const c = (g.traffic || []).filter((c) => c.z > 0 && c.z < 160).sort((a, b) => a.z - b.z)[0]; let x = 0; if (c && Math.abs(c.lat - p.lat) < 0.3) x = c.lat > p.lat ? -1 : 1; else x = Math.abs(p.lat) > 0.6 ? -Math.sign(p.lat) : 0; return { x, y: 0, a: true }; },
  'crossing-rush': (i, g, p) => ({ x: 0, y: B.rnd(i, 10, 22) < 0.6 && B.pulse(22) ? -1 : 0 }),
  'volt-maze': (i, g, p) => { const w = B.wander(i, 40); return { ...w, a: B.rnd(i, 11, 30) < 0.4 }; },
  'rink-rally': (i, g, p) => { const pk = g.puck; return pk ? { ...B.toward(p, pk.x - 10, pk.y, 4), a: Math.hypot(pk.x - p.x, pk.y - p.y) < 30 } : { x: 0, y: 0 }; },
  // Hive Breaker is played by its own computer players (see REAL below): they chew, call and fire the cannon.
  'hive-breaker': null,
  // Squid Dive too: its computer players plan every jet
  'squid-dive': null,
};
window.__w2600.bot = (i, g, p) => {
  if (i === 0) B.t++;
  const id = window.__botId;
  if (window.__botFor[id] === null) return null; // the game's own computer players drive it
  const f = window.__botFor[id] || ((i) => ({ ...B.wander(i), a: B.pulse(10) }));
  let r;
  try { r = f(i, g, p); } catch (e) { r = { ...B.wander(i), a: false }; }
  const s = { x: r.x || 0, y: r.y || 0, a: !!r.a, b: !!r.b, start: false };
  s.left = s.x < -0.5; s.right = s.x > 0.5; s.up = s.y < -0.5; s.down = s.y > 0.5;
  const prev = (B.prev ||= {}), q = prev[i] || {};
  s.ap = s.a && !q.a; s.bp = s.b && !q.b; s.startP = false;
  s.leftP = s.left && !q.left; s.rightP = s.right && !q.right; s.upP = s.up && !q.up; s.downP = s.down && !q.down;
  prev[i] = s;
  return s;
};
`;

// Frames to play before the still is taken (lets each game get going).
const WARM = { 'vine-runners': 200, 'firefly-hedge': 300, 'brick-rain': 900, 'skyguard': 420, 'fuse-catch': 360, 'four-walls': 200, 'crossing-rush': 300, 'floe-builder': 420, 'night-drive': 420, 'apex-gp': 460, 'rink-rally': 200, 'hive-breaker': 300, 'maze-dash': 200 };
const DEVICES = ['k1', 'k2', 'k3', 'k4'];
// Staged stills: games whose best moment doesn't come up by itself. Instead of warming up, the page sets
// the scene by hand. Vine Runners: P1 swings on the vine over the tar pit while P2 and P3 wait their turn at
// the edge and P4 runs up behind them.
const STAGE = {
  'vine-runners': async (page) => {
    await page.evaluate(() => {
      window.__botFor['vine-still'] = (i) => ({ x: i === 3 ? 1 : 0, y: 0 });
      window.__botId = 'vine-still';
      const GY = 250, g = window.__w2600.game;
      g.enter(g.world.findIndex((w, i) => i > 0 && w.kind === 'pit'), 1);
      g.banner = null; g.settle = 0;
      g.t = Math.asin(0.3) / g.vine.w; // vine swung out over the middle of the pit
      const tip = g.vineTip(), [P1, P2, P3, P4] = g.players;
      Object.assign(P1, { vine: true, vineAt: g.t, vineD: g.vine.L, ground: false, x: tip.x, y: tip.y + 16, face: 1 });
      for (const [p, x] of [[P2, 224], [P3, 188], [P4, 112]]) Object.assign(p, { x, y: GY, vx: 0, vy: 0, ground: true, vine: false, face: 1 });
    });
    await step(page, 4);
  },
};

const browser = await chromium.launch();
async function newPage(scale) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__w2600);
  await page.evaluate(BOTS); await page.evaluate(SPACING); await page.evaluate(REHEARSE);
  await page.evaluate(() => { const w = window.__w2600; w.manual = true; w.screensaver = false; w.setTheme(0); w.setDiff(1); });
  return page;
}
const step = (page, n) => page.evaluate((n) => window.__w2600.step(n), n);
// Every game that has computer players is filmed with them; the rest (Vine Runners, Shaft Rescue) with a scripted bot.
const REAL = new Set(await (await newPage(1)).evaluate(() => window.__w2600.bots));
// Start a game the same way every time: a seed picks the level, the enemies and what the computer players do.
async function startGame(page, id, seed, players = 4) {
  const devs = REAL.has(id) ? ['cpu1', 'cpu2', 'cpu3', 'cpu4'].slice(0, players) : DEVICES.slice(0, players);
  await page.evaluate(([id, devs, seed]) => {
    window.__botId = id; window.__curId = id; window.__bots.t = 0; window.__bots.prev = {}; window.__bots.mem = {};
    if (devs[0].startsWith('cpu')) window.__botFor[id] = null;
    window.__seeded(seed, () => window.__w2600.start(id, devs));
  }, [id, devs, seed]);
}
// Rehearse a few seeds and film the one where players and enemies keep apart best.
async function cast(page, id, warm, clip) {
  let best = null;
  for (let seed = 1; seed <= 24; seed++) {
    await startGame(page, id, seed);
    const r = await page.evaluate(([warm, clip]) => window.__rehearse(() => {}, warm, clip), [warm, clip]);
    if (!best || r.bad < best.bad) best = { seed, ...r };
    if (best.bad < 0.15) break;
  }
  console.log(`  ${id}: seed ${best.seed}`, JSON.stringify(best));
  return best.seed;
}
function gif(frameDir, out, fps = 12, width = 640) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', frameDir + '%04d.png',
    '-vf', `scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    '-loop', '0', out]);
}

const ids = (await (await newPage(1)).evaluate(() => window.__w2600.games)).filter((i) => !only || i === only);

// 1) Stills at 2x and GIF frames at 1x, per game.
const still = await newPage(2);
const anim = await newPage(1);
for (const id of ids) {
  const warm = Math.max(90, (WARM[id] || 240) - 120), seed = await cast(anim, id, warm, 270);
  await startGame(still, id, seed);
  if (STAGE[id]) { await step(still, 5); await STAGE[id](still); }
  else {
    // the still: from the same run, the first moment when nobody is near anybody else
    for (let f = 0; f < warm + 60; f += 10) await step(still, 10);
    for (let k = 0; k < 40 && !(await still.evaluate(() => window.__clear())); k++) await step(still, 5);
  }
  await still.evaluate(() => { const g = window.__w2600.game; g.banner = null; });
  await step(still, 1);
  await still.screenshot({ path: `${media}games/${id}.png` });

  const dir = `${tmp}${id}/`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  await startGame(anim, id, seed);
  for (let f = 0; f < warm; f += 10) await step(anim, 10);
  for (let k = 0; k < 54; k++) {
    await step(anim, 5);
    await anim.screenshot({ path: `${dir}${String(k).padStart(4, '0')}.png` });
  }
  gif(dir, `${media}games/${id}.gif`, 12, 480);
  console.log('captured', id);
}

if (!only || only === 'menus') {
  // 2) Menus.
  const p = still;
  await p.reload(); await p.waitForFunction(() => window.__w2600);
  await p.evaluate(BOTS); await p.evaluate(SPACING); await p.evaluate(REHEARSE);
  await p.evaluate(() => { window.__curId = window.__botId = 'fuel-river'; window.__botFor['fuel-river'] = null; window.__w2600.manual = true; window.__w2600.setTheme(0); window.__w2600.setDiff(2); });
  const press = async (code, frames = 6) => { await p.keyboard.down(code); await step(p, 3); await p.keyboard.up(code); await step(p, frames); };
  await step(p, 40);
  await p.screenshot({ path: media + 'title.png' });
  await press('Space', 20); // the key that leaves the title screen joins as player 1
  await press('Enter', 15);
  for (const k of ['KeyD', 'KeyD']) await press(k, 15); // P1 adds two computer players
  await step(p, 30);
  await p.screenshot({ path: media + 'join.png' });
  await press('KeyF', 20);
  for (const k of ['KeyD', 'KeyD']) await press(k, 8); // Fuel River
  await step(p, 20);
  await step(p, 200); // let the live preview get going
  await p.screenshot({ path: media + 'hub.png' });
  await press('KeyH', 20); // controls help
  await p.screenshot({ path: media + 'controls-help.png' });
  await press('KeyH', 10);
  await press('KeyW', 10); // up to OPTIONS
  await press('KeyF', 20); // the options screen
  await p.screenshot({ path: media + 'options.png' });
  await press('KeyG', 10); // back to the game list, on OPTIONS
  await press('KeyS', 10); // back down to the games
  await press('KeyF', 20); // four players (two people, two computers): the mode picker opens
  await press('KeyF', 20); // co-op
  // the pause menu, over a squadron that flies well apart
  await startGame(p, 'fuel-river', await cast(p, 'fuel-river', 200, 60));
  await step(p, 200);
  for (let k = 0; k < 60 && !(await p.evaluate(() => window.__clear())); k++) await step(p, 2);
  await press('Escape', 20);
  await press('KeyS', 10);
  await press('KeyS', 10);
  await p.screenshot({ path: media + 'pause.png' });
  await press('Escape', 10);

  // 3) Themes: the hub in every theme, as one grid.
  const tdir = tmp + 'themes/';
  rmSync(tdir, { recursive: true, force: true }); mkdirSync(tdir);
  const nThemes = 10;
  await p.evaluate(() => window.__w2600.hub());
  for (let i = 0; i < nThemes; i++) {
    await p.evaluate((i) => window.__w2600.setTheme(i), i);
    await step(p, 2);
    await p.screenshot({ path: `${tdir}${i}.png` });
  }
  execFileSync('montage', [...readdirSync(tdir).sort((a, b) => parseInt(a) - parseInt(b)).map((f) => tdir + f), '-tile', '5x2', '-geometry', '480x270+5+5', '-background', '#0c0c1e', '-colors', '192', media + 'themes.png']);

  // 4) Menu-flow GIF: title, four players join, pick a game, play.
  const fdir = tmp + 'flow/';
  rmSync(fdir, { recursive: true, force: true }); mkdirSync(fdir);
  const a = anim;
  await a.evaluate(() => { window.__w2600.bot = null; });
  await a.reload(); await a.waitForFunction(() => window.__w2600);
  await a.evaluate(() => { window.__w2600.manual = true; window.__w2600.setTheme(0); window.__w2600.setDiff(2); });
  let fr = 0;
  const shot = async (n = 1) => { for (let i = 0; i < n; i++) { await step(a, 5); await a.screenshot({ path: `${fdir}${String(fr++).padStart(4, '0')}.png` }); } };
  const tap = async (code, hold = 2) => { await a.keyboard.down(code); await shot(1); await a.keyboard.up(code); await shot(hold); };
  await shot(18);
  await tap('Space', 6);
  for (const k of ['Enter', 'KeyU', 'Numpad0']) await tap(k, 5);
  await shot(8);
  await tap('KeyF', 6);
  for (const k of ['KeyD', 'KeyD', 'KeyS', 'KeyA', 'KeyD', 'KeyD']) await tap(k, 3);
  await shot(10);
  await a.evaluate(BOTS);
  await a.evaluate(() => { window.__botId = 'four-walls'; }); // the 9th tile, where the moves above end
  await tap('KeyF', 8); // the mode picker
  await tap('KeyF', 1); // co-op
  await shot(40);
  gif(fdir, media + 'menu.gif', 12, 640);

  // 5) Highlight reel: a slice of each game's GIF frames, one after another (needs a full run).
  if (!only) {
  const hdir = tmp + 'reel/';
  rmSync(hdir, { recursive: true, force: true }); mkdirSync(hdir);
  // Night Drive is shown in split screen: four computer players, a view from each car.
  const sdir = tmp + 'night-drive-split/';
  rmSync(sdir, { recursive: true, force: true }); mkdirSync(sdir);
  await anim.evaluate(() => { const w = window.__w2600; w.bot = null; w.setDiff(2); w.start('night-drive', ['cpu1', 'cpu2', 'cpu3', 'cpu4'], 'versus:split'); });
  await step(anim, 600);
  for (let k = 0; k < 36; k++) { await step(anim, 5); await anim.screenshot({ path: `${sdir}${String(k).padStart(4, '0')}.png` }); }
  let h = 0;
  for (const id of ['fuel-river', 'four-walls', 'jungle-strike', 'night-drive-split', 'skyguard', 'brick-rain', 'drift-field', 'apex-gp', 'rink-rally', 'shaft-rescue', 'crossing-rush', 'volt-maze']) {
    for (let k = 16; k < 36; k++) execFileSync('cp', [`${tmp}${id}/${String(k).padStart(4, '0')}.png`, `${hdir}${String(h++).padStart(4, '0')}.png`]);
  }
  gif(hdir, media + 'highlights.gif', 12, 640);
  }
}
await browser.close();
console.log('done');
