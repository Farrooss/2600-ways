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
await page.waitForTimeout(300);
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg); };

// Which games offer which modes.
const modes = await page.evaluate(() => window.__w2600.modes);
const VERSUS = ['iron-yard', 'four-walls', 'maze-dash', 'rink-rally', 'descent-wave', 'drift-field'];
const TURNS = ['fuel-river', 'skyguard', 'fuse-catch', 'floe-builder', 'crossing-rush', 'volt-maze', 'hive-breaker'];
for (const id of VERSUS) check(modes[id].includes('versus'), id + ' offers versus');
for (const id of TURNS) check(modes[id].includes('turns'), id + ' offers take turns');

// Every versus game runs to an end with random bots, for 2, 3 and 4 players, and names a winner.
// Games' own versus rule sets ('versus:<id>') are run too.
const RUNS = VERSUS.flatMap((id) => modes[id].filter((m) => m.startsWith('versus')).map((mode) => [id, mode]));
check(modes['maze-dash'].filter((m) => m.startsWith('versus:')).length === 3, 'maze-dash offers 3 extra versus rule sets');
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

// Touch back button in game: first tap opens pause on "Back to the games", second tap leaves.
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

check(!errors.length, 'no page errors ' + JSON.stringify(errors));
await browser.close();
if (fail.length) { console.log(fail.length + ' failed'); process.exit(1); }
console.log('all passed');
