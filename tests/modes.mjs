// Versus and take-turns modes, plus the touch back button. Run against a served dist/.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
// Long games with idle test players: keep the screensaver (which now also starts in play) out of the way.
await page.evaluate(() => { window.__w2600.screensaver = false; });
await page.waitForTimeout(300);
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg); };

// Which games offer which modes.
const modes = await page.evaluate(() => window.__w2600.modes);
const VERSUS = ['iron-yard', 'four-walls', 'maze-dash', 'rink-rally', 'descent-wave', 'drift-field', 'brick-rain', 'squid-dive', 'pothole-party', 'leaf-leapers', 'lawn-loop', 'jelly-jumble', 'lantern-bay', 'bubble-patrol', 'sundown-slide', 'high-five-garden'];
const TURNS = ['fuel-river', 'skyguard', 'fuse-catch', 'floe-builder', 'crossing-rush', 'volt-maze', 'hive-breaker', 'firefly-hedge', 'brick-rain', 'squid-dive', 'pothole-party', 'leaf-leapers', 'lawn-loop', 'jelly-jumble', 'lantern-bay', 'bubble-patrol', 'sundown-slide', 'high-five-garden'];
for (const id of VERSUS) check(modes[id].includes('versus'), id + ' offers versus');
for (const id of TURNS) check(modes[id].includes('turns'), id + ' offers take turns');
// Split screen (a versus rule set, 'versus:split'): the driving games.
const SPLIT = ['apex-gp', 'night-drive'];
for (const id of SPLIT) check(modes[id].includes('versus:split'), id + ' offers split screen');

// Every versus game runs to an end with random bots, for 2, 3 and 4 players, and names a winner.
// Games' own versus rule sets ('versus:<id>') are run too.
const RUNS = [...VERSUS, ...SPLIT].flatMap((id) => modes[id].filter((m) => m.startsWith('versus')).map((mode) => [id, mode]));
check(modes['maze-dash'].filter((m) => m.startsWith('versus:')).length === 4, 'maze-dash offers 4 extra versus rule sets');
for (const [id, mode] of RUNS) {
  for (const n of [2, 3, 4]) {
    const r = await page.evaluate(({ id, n, mode }) => {
      const w = window.__w2600;
      w.manual = true;
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      w.bot = (i) => {
        const a = rnd() < 0.3;
        return { x: Math.round(rnd() * 2 - 1), y: Math.round(rnd() * 2 - 1), a, ap: a, b: false, bp: false, start: false, startP: false };
      };
      w.start(id, ['k1', 'k2', 'k3', 'k4'].slice(0, n), mode);
      const vs = w.game.versus;
      let frames = 0;
      while (w.scene === 'play' && frames < 60 * 60 * 8) { w.step(60); frames += 60; }
      const g = w.game;
      // force an end for games that run long with random bots
      if (w.scene === 'play') { g.end(true); w.step(120); }
      const res = g.standings();
      w.bot = null; w.manual = false;
      return { vs, scene: w.scene, title: res.title, rows: res.rows.length, secs: Math.round(frames / 60) };
    }, { id, n, mode });
    check(r.vs && r.scene === 'over' && /WINS|DRAW/.test(r.title) && r.rows === n, `${id} ${mode} ${n}p -> ${r.title} after ${r.secs}s`);
  }
}

// Maze Dash rule sets: a dropped wall blocks its square and expires; Catch locks the exit until the sparks are caught.
const md = await page.evaluate(() => {
  const w = window.__w2600; w.manual = true; w.bot = () => ({ x: 0, y: 0 });
  w.start('maze-dash', ['k1', 'k2'], 'versus:blockers');
  const g = w.game, [a, b] = g.players;
  // find a straight corridor square with open squares either side
  let spot = null;
  for (let y = 1; y < g.th - 1 && !spot; y += 2) for (let x = 5; x < g.tw - 5 && !spot; x++) if (g.open(x, y) && g.open(x - 1, y) && g.open(x + 1, y)) spot = [x, y];
  a.x = spot[0]; a.y = spot[1]; a.dir = 'r'; b.x = 1; b.y = 1;
  g.dropBlock(a);
  const blocked = !g.open(spot[0] - 1, spot[1]) && a.blocksLeft === 2;
  w.step(60 * 9);
  const gone = g.open(spot[0] - 1, spot[1]) || g.over;
  w.start('maze-dash', ['k1', 'k2'], 'versus:catch');
  const c = w.game, locked = !c.open(c.tw - 1, c.exitRow) && c.sparks.length === 3 && c.hunters.length === 0;
  c.sparks = [];
  const opened = c.open(c.tw - 1, c.exitRow);
  w.bot = null; w.manual = false;
  return { blocked, gone, locked, opened };
});
check(md.blocked && md.gone, 'maze-dash blockers: a wall blocks its square, then disappears ' + JSON.stringify(md));
check(md.locked && md.opened, 'maze-dash catch: exit locked until the sparks are caught, no hunters');

// Split screen: one view per player, each with its own camera / road; Apex finish order decides.
const sp = await page.evaluate(() => {
  const w = window.__w2600; w.manual = true; w.bot = () => ({ x: 0, y: 0 });
  w.start('apex-gp', ['k1', 'k2', 'k3'], 'versus:split');
  const g = w.game, views = g.splitViews().length;
  const [a, b, c] = g.players;
  a.wx = g.length - 5; a.v = 300; b.wx = g.length - 400; b.v = 300; c.time = 0.01;
  g.traffic = []; g.oil = []; g.spawnX = 1e9; w.bot = () => ({ a: true });
  w.step(30);
  const first = a.place, cOut = c.out && !c.done;
  w.step(60 * 3);
  const res = g.over ? g.standings() : null;
  w.start('night-drive', ['k1', 'k2'], 'versus:split');
  const n = w.game;
  // one shared race: a car ahead of P1 shows in P2's view at the same distance, and rivals show as cars
  n.cars = [{ d: 300, lat: 0.5, v: 0, col: 'cyan', drift: 0, behind: new Set() }];
  n.players[0].dist = 100; n.players[1].dist = 200;
  w.step(1);
  const v1 = n.players[0].road.traffic, v2 = n.players[1].road.traffic;
  const car1 = v1.find((c) => !c.rival), car2 = v2.find((c) => !c.rival);
  const roads = Math.round(car1.z - car2.z), own = v1.some((c) => c.rival && c.color === n.players[1].color);
  n.players[0].passed = 999; n.dayT = 79.99;
  w.step(5);
  const nd = { day: n.level, p2out: n.players[1].out, p1in: !n.players[0].out, over: n.over };
  w.bot = null; w.manual = false;
  return { views, first, cOut, title: res && res.title, roads, own, nd };
});
check(sp.views === 3 && sp.first === 1 && sp.cOut && sp.title === 'P1 WINS', 'apex-gp split: own views, finish order, out of time ' + JSON.stringify(sp));
check(sp.roads === 100 && sp.own && sp.nd.p2out && sp.nd.p1in, 'night-drive split: one shared race seen from each car, missing the quota puts you out ' + JSON.stringify(sp));

// Take turns: P1 plays, then P2's turn screen, then P2 plays, then the results.
const t = await page.evaluate(() => {
  const w = window.__w2600;
  w.manual = true;
  const log = [];
  w.start('fuse-catch', ['k1', 'k2'], 'turns');
  log.push(w.scene);
  w.step(40); // wait out the turn screen's guard time
  return log;
});
check(t[0] === 'turn', 'take turns starts on the turn screen');
for (let turn = 0; turn < 2; turn++) {
  await page.keyboard.down('Space'); await page.evaluate(() => window.__w2600.step(2)); await page.keyboard.up('Space');
  const r = await page.evaluate(() => {
    const w = window.__w2600;
    w.step(2);
    const s = w.scene, n = w.game.n, slot = w.game.players[0].slot;
    w.game.end(false); w.step(120);
    return { s, n, slot, after: w.scene };
  });
  check(r.s === 'play' && r.n === 1 && r.slot === turn, `turn ${turn + 1}: P${turn + 1} plays alone`);
  check(r.after === (turn === 0 ? 'turn' : 'over'), `after turn ${turn + 1}: ${r.after}`);
  await page.evaluate(() => window.__w2600.step(40));
}
const tr = await page.evaluate(() => window.__w2600.match);
check(tr.results.length === 2, 'take turns recorded both scores');
await page.evaluate(() => { window.__w2600.manual = false; });

// Touch back button in game: first tap opens pause on "Main menu", second tap leaves.
const tp = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
tp.on('pageerror', (e) => errors.push(e.message));
await tp.goto(url);
await tp.waitForTimeout(300);
await tp.evaluate(() => window.__w2600.start('iron-yard', ['touch']));
await tp.waitForTimeout(300);
await tp.touchscreen.tap(30, 30);
await tp.waitForTimeout(200);
const b1 = await tp.evaluate(() => window.__w2600.scene);
await tp.touchscreen.tap(30, 30);
await tp.waitForTimeout(200);
const b2 = await tp.evaluate(() => window.__w2600.scene);
check(b1 === 'paused' && b2 === 'hub', `touch back: ${b1} then ${b2}`);
// Tapping a pause menu line: Resume
await tp.evaluate(() => window.__w2600.start('iron-yard', ['touch']));
await tp.waitForTimeout(200);
await tp.touchscreen.tap(30, 30);
await tp.waitForTimeout(150);
await tp.touchscreen.tap(640, 300); // "Resume" (logical y 150 of 360 -> 300 of 720)
await tp.waitForTimeout(150);
const b3 = await tp.evaluate(() => window.__w2600.scene);
check(b3 === 'play', 'tap Resume in the pause menu: ' + b3);

// Fuse Catch with one person on touch: drag the buckets. A finger a little off them grabs them, they
// keep their distance from the finger (no jump to it), a finger far from them does nothing, and the
// on-screen stick is off. With a computer team-mate it still works; it doesn't for other games.
{
  const cdp = await tp.context().newCDPSession(tp);
  const touchAt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x * 2, y: y * 2, id: 1 }] });
  const drag = async (x0, y0, x1, y1) => {
    await touchAt('touchStart', x0, y0);
    for (let k = 1; k <= 10; k++) { await touchAt('touchMove', x0 + (x1 - x0) * k / 10, y0 + (y1 - y0) * k / 10); await tp.waitForTimeout(16); }
    await tp.waitForTimeout(100);
    const r = await tp.evaluate(() => ({ x: window.__w2600.game.players.find((p) => !p.bot).x, pad: window.__w2600.game.touches !== null }));
    await touchAt('touchEnd'); await tp.waitForTimeout(50);
    return r;
  };
  const res = [];
  for (const devs of [['touch'], ['touch', 'cpu1']]) {
    await tp.evaluate((d) => window.__w2600.start('fuse-catch', d), devs);
    await tp.waitForTimeout(200);
    const x0 = await tp.evaluate(() => window.__w2600.game.players[0].x);
    const a = await drag(x0 + 30, 320, x0 + 130, 330); // a little off the buckets: grabbed, moved 100
    const b = await (a.x > 320 ? drag(150, 320, 20, 320) : drag(500, 320, 630, 320)); // far away, moving away: nothing
    res.push({ x0, a, b });
  }
  check(res.every((r) => Math.abs(r.a.x - (r.x0 + 100)) < 3 && r.a.pad && Math.abs(r.b.x - r.a.x) < 3),
    'fuse catch: touch drags the buckets by the finger, from a little off them, without jumping ' + JSON.stringify(res));
  await tp.evaluate(() => window.__w2600.start('iron-yard', ['touch']));
  await tp.waitForTimeout(100);
  check(await tp.evaluate(() => window.__w2600.game.touches === null), 'other games keep the on-screen stick');
}

// Menus are tap-only (the stick and A/B zones work only in a game): title -> join (touch is P1) ->
// add a computer -> PLAY -> one tap selects a game, a second tap on it asks how to play, a third plays.
const mp = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
mp.on('pageerror', (e) => errors.push(e.message));
await mp.goto(url);
await mp.waitForTimeout(300);
const tapL = async (x, y) => { await mp.touchscreen.tap(x * 2, y * 2); await mp.waitForTimeout(200); };
const sc = () => mp.evaluate(() => window.__w2600.scene);
const path = [];
await tapL(100, 300); path.push(await sc());                    // left half of the title screen
await tapL(238, 150); path.push(await mp.evaluate(() => window.__w2600.slots.map((s) => s.device).join('+')));
await tapL(320, 303); path.push(await sc());                    // PLAY
await tapL(60, 80); path.push(await sc());                      // first tap: select only
await tapL(60, 80); path.push(await sc());                      // second tap: how to play
await tapL(320, 158); path.push(await sc());                    // co-op: play
check(path.join(' ') === 'join touch+cpu1 hub hub picker play', 'touch menus by tapping: ' + path.join(' '));

check(!errors.length, 'no page errors ' + JSON.stringify(errors));
await browser.close();
if (fail.length) { console.log(fail.length + ' failed'); process.exit(1); }
console.log('all passed');
