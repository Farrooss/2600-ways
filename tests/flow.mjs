// Menu flow with real key presses: title -> join (2 players) -> hub -> mode picker -> game -> pause -> hub.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const out = process.argv[3];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.waitForTimeout(500);
const shot = (n) => out && page.screenshot({ path: `${out}/flow-${n}.png` });
const press = async (k, wait = 120) => { await page.keyboard.down(k); await page.waitForTimeout(60); await page.keyboard.up(k); await page.waitForTimeout(wait); };
await shot('1-title');
await press('Space', 300);
const s1 = await page.evaluate(() => window.__w2600.scene);
await press('Enter', 200); // player 2 joins on arrows+Enter
await shot('2-join');
await press('KeyF', 400); // P1 continues
const s2 = await page.evaluate(() => window.__w2600.scene);
await press('ArrowRight'); await press('ArrowRight'); await press('ArrowDown');
await shot('3-hub');
await press('KeyF', 300);
const sPick = await page.evaluate(() => window.__w2600.scene); // 2 players: co-op / take turns picker
await shot('3b-picker');
await press('KeyF', 600); // co-op (first option)
const s3 = await page.evaluate(() => window.__w2600.scene);
const g = await page.evaluate(() => ({ n: window.__w2600.game.n, id: window.__w2600.game.constructor.name }));
await page.waitForTimeout(800);
await shot('4-game');
await press('Escape', 200);
await shot('5-pause');
await press('ArrowDown'); await press('ArrowDown'); await press('ArrowDown'); await press('KeyF', 300);
const s4 = await page.evaluate(() => window.__w2600.scene);
console.log(JSON.stringify({ afterTitle: s1, afterJoin: s2, picker: sPick, afterPick: s3, game: g, afterQuit: s4, errors }));
const sc = () => page.evaluate(() => window.__w2600.scene);
const fails = [];
const expect = (got, want, what) => { console.log((got === want ? 'ok   ' : 'FAIL ') + what + ': ' + got); if (got !== want) fails.push(what); };
// Esc in a browser: never starts anything; it goes back a screen (no quitting a tab).
await press('Escape', 200); expect(await sc(), 'join', 'browser: Esc in the game list goes back to the players');
await press('Escape', 200); expect(await sc() + ' ' + await page.evaluate(() => window.__w2600.slots.length), 'join 0', 'browser: Esc on the join screen clears the players');
await press('Escape', 200); expect(await sc(), 'title', 'browser: Esc on an empty join screen goes back to the title');

// Desktop app (bridge mocked): Esc asks to quit; Esc again keeps playing; Enter quits.
const dp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
dp.on('pageerror', (e) => errors.push(e.message));
await dp.addInitScript(() => { window.w2600Desktop = { info: { platform: 'linux', steam: { launched: false, canAdd: false } }, quit: () => { window.__quitCalled = true; }, toggleFullscreen: () => {}, addToSteam: async () => ({}) }; });
await dp.goto(url);
await dp.waitForTimeout(300);
const dpress = async (k, wait = 150) => { await dp.keyboard.down(k); await dp.waitForTimeout(60); await dp.keyboard.up(k); await dp.waitForTimeout(wait); };
await dp.evaluate(() => window.__w2600.hub());
await dpress('Escape');
expect(await dp.evaluate(() => window.__w2600.quitOpen + ' ' + window.__w2600.scene), 'false join', 'desktop: Esc in the game list goes to the players');
await dpress('Escape');
expect(await dp.evaluate(() => window.__w2600.quitOpen + ' ' + window.__w2600.slots.length), 'true 1', 'desktop: Esc on the players asks to quit');
await dpress('Escape');
expect(await dp.evaluate(() => window.__w2600.quitOpen + ' ' + window.__w2600.scene + ' ' + window.__w2600.slots.length), 'false join 1', 'desktop: Esc again keeps playing, players kept');
await dpress('Escape'); await dpress('Enter', 300);
expect(await dp.evaluate(() => !!window.__quitCalled), true, 'desktop: Esc then Enter quits');
await dp.evaluate(() => { window.__quitCalled = false; window.__w2600.start('fuse-catch', ['k1']); });
await dp.waitForTimeout(200);
await dpress('Escape'); expect(await dp.evaluate(() => window.__w2600.scene), 'paused', 'desktop: Esc in a game pauses');
await dpress('Escape'); expect(await dp.evaluate(() => window.__w2600.scene), 'play', 'desktop: Esc again resumes');
await dpress('Escape'); for (let i = 0; i < 4; i++) await dpress('ArrowDown'); await dpress('Enter', 300);
expect(await dp.evaluate(() => window.__w2600.quitOpen), true, 'desktop: pause menu "Quit the game" asks to quit');
// Music: menus have their loops, every game its own tune (sound starts after the key presses above).
const mus = await dp.evaluate(async () => { const w = window.__w2600, bad = [];
  for (const id of w.games) { w.start(id, ['k1']); await new Promise((f) => setTimeout(f, 80)); if (w.music !== 'game:' + id) bad.push(id + '=' + w.music); }
  w.hub(); await new Promise((f) => setTimeout(f, 80)); return bad.join(' ') + '|' + w.music; });
expect(mus, '|menu', 'music: each game plays its own tune, the game list its menu loop');
// Gamepad (mocked, desktop bridge): B steps back like Esc, and the d-pad reaches the Quit button.
const gp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
gp.on('pageerror', (e) => errors.push(e.message));
await gp.addInitScript(() => {
  window.w2600Desktop = { info: { platform: 'linux', steam: { launched: false, canAdd: false } }, quit: () => { window.__quitCalled = true; }, toggleFullscreen: () => {}, addToSteam: async () => ({}) };
  window.__pad = new Set();
  const pad = { index: 0, id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', connected: true, axes: [0, 0, 0, 0] };
  Object.defineProperty(pad, 'buttons', { get: () => Array.from({ length: 17 }, (_, i) => ({ pressed: window.__pad.has(i), value: window.__pad.has(i) ? 1 : 0 })) });
  navigator.getGamepads = () => [pad];
});
await gp.goto(url);
await gp.waitForTimeout(300);
const btn = async (n, wait = 150) => { await gp.evaluate((n) => window.__pad.add(n), n); await gp.waitForTimeout(80); await gp.evaluate((n) => window.__pad.delete(n), n); await gp.waitForTimeout(wait); };
const gs = () => gp.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.slots.length + ' ' + window.__w2600.quitOpen);
await btn(0, 500); expect(await gs(), 'join 1 false', 'gamepad: A on the title joins');
await btn(0); expect(await gs(), 'hub 1 false', 'gamepad: A again goes to the game list');
await btn(12); expect(await gp.evaluate(() => window.__w2600.hubFocus), 'options', 'gamepad: up from the top games stops on OPTIONS');
await btn(15);
expect(await gp.evaluate(() => window.__w2600.hubFocus), 'quit', 'gamepad: right from OPTIONS reaches Quit');
await btn(0); expect(await gs(), 'hub 1 true', 'gamepad: A on Quit asks to quit');
await btn(1); expect(await gs(), 'hub 1 false', 'gamepad: B keeps playing');
await btn(13); await btn(1); expect(await gs(), 'join 1 false', 'gamepad: B in the game list goes to the players');
await btn(1); expect(await gs(), 'join 1 true', 'gamepad: B again asks to quit');
await btn(1); expect(await gs(), 'join 1 false', 'gamepad: B keeps playing');
await btn(1); await btn(0, 300); expect(await gp.evaluate(() => !!window.__quitCalled), true, 'gamepad: B then A quits');
// Android app (Capacitor mocked): the same steps, and Quit closes the app through the W2600 plugin.
const ap = await browser.newPage({ viewport: { width: 1280, height: 720 } });
ap.on('pageerror', (e) => errors.push(e.message));
await ap.addInitScript(() => {
  window.Capacitor = { getPlatform: () => 'android', nativePromise: (p, m) => { window.__quitCalled = p + '.' + m; return Promise.resolve(); } };
  window.__pad = new Set();
  const pad = { index: 0, id: 'Retroid Pocket Controller (STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0] };
  Object.defineProperty(pad, 'buttons', { get: () => Array.from({ length: 17 }, (_, i) => ({ pressed: window.__pad.has(i), value: window.__pad.has(i) ? 1 : 0 })) });
  navigator.getGamepads = () => [pad];
});
await ap.goto(url);
await ap.waitForTimeout(300);
const abtn = async (n, wait = 150) => { await ap.evaluate((n) => window.__pad.add(n), n); await ap.waitForTimeout(80); await ap.evaluate((n) => window.__pad.delete(n), n); await ap.waitForTimeout(wait); };
const as = () => ap.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.slots.length + ' ' + window.__w2600.quitOpen);
await abtn(0, 500); await abtn(0); expect(await as(), 'hub 1 false', 'android: A joins, A again goes to the game list');
await abtn(1); expect(await as(), 'join 1 false', 'android: B in the game list goes to the players');
await abtn(1); expect(await as(), 'join 1 true', 'android: B again asks to quit');
await abtn(0, 300); expect(await ap.evaluate(() => window.__quitCalled), 'W2600.quit', 'android: A on Quit closes the app');
// Android's back gesture (MainActivity sends 'w2600back') acts like Esc.
const back = async () => { await ap.evaluate(() => window.dispatchEvent(new Event('w2600back'))); await ap.waitForTimeout(150); };
await ap.evaluate(() => { window.__quitCalled = null; window.__w2600.hub(); }); await ap.waitForTimeout(150);
await back(); expect(await as(), 'join 1 false', 'android back: game list goes to the players');
await back(); expect(await as(), 'join 1 true', 'android back: again asks to quit');
await back(); expect(await as(), 'join 1 false', 'android back: again keeps playing');
await ap.evaluate(() => window.__w2600.start('fuse-catch', ['gp0'])); await ap.waitForTimeout(200);
await back(); expect(await ap.evaluate(() => window.__w2600.scene), 'paused', 'android back: in a game it pauses');
expect(await ap.evaluate(() => window.__quitCalled), null, 'android back: never closes the app by itself');
// Touch on a controller or keyboard player's game: the on-screen stick drives that player, and a key
// press puts the touch controls away.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const tp = await ctx.newPage();
  tp.on('pageerror', (e) => errors.push(e.message));
  await tp.goto(url); await tp.waitForTimeout(300);
  const cdp = await ctx.newCDPSession(tp);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const step = () => tp.evaluate(() => window.__w2600.step(2));
  const drag = async () => { await touch('touchStart', [[200, 500]]); await step(); await touch('touchMove', [[300, 500]]); await step(); const x = await tp.evaluate(() => window.__w2600.game.players[0].input.x); await touch('touchEnd', []); await step(); return x; };
  await tp.evaluate(() => { const w = window.__w2600; w.manual = true; w.start('crossing-rush', ['k1']); w.step(30); });
  expect(await drag() > 0, true, 'touch: the stick moves a keyboard player');
  await tp.keyboard.down('KeyD'); await step(); await tp.keyboard.up('KeyD'); await step();
  expect(await tp.evaluate(() => window.__w2600.touchUsed), false, 'touch: a key press puts the touch controls away');
  // Fuse Catch: a controller player who touches the screen drags the buckets (no stick)
  await tp.evaluate(() => { const w = window.__w2600; w.start('fuse-catch', ['k1']); w.step(30); });
  const bx = await tp.evaluate(() => window.__w2600.game.players[0].x);
  const sx = (x) => x * 2, sy = (y) => y * 2; // logical 640x360 on a 1280x720 page
  const py = await tp.evaluate(() => window.__w2600.game.players[0].y);
  await touch('touchStart', [[sx(bx), sy(py + 4)]]); await step();
  await touch('touchMove', [[sx(bx + 80), sy(py + 4)]]); await step(); await step();
  const ax = await tp.evaluate(() => window.__w2600.game.players[0].x);
  await touch('touchEnd', []); await step();
  expect(Math.round(ax - bx), 80, 'touch: in Fuse Catch a keyboard player drags the buckets');
  await ctx.close();
}
expect(errors.length, 0, 'no page errors');
// Options: every setting on one screen, from the game list (up, then A) and from the pause menu.
{
  const op = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  op.on('pageerror', (e) => errors.push(e.message));
  await op.goto(url); await op.waitForTimeout(300);
  const k = async (key, wait = 120) => { await op.keyboard.down(key); await op.waitForTimeout(60); await op.keyboard.up(key); await op.waitForTimeout(wait); };
  const st = () => op.evaluate(() => window.__w2600.settings);
  await op.evaluate(() => window.__w2600.hub()); await op.waitForTimeout(150);
  await k('KeyW'); expect(await op.evaluate(() => window.__w2600.hubFocus), 'options', 'options: up from the top games stops on OPTIONS');
  await k('KeyF'); expect(await op.evaluate(() => window.__w2600.scene), 'options', 'options: A opens the options screen');
  await op.evaluate(() => window.__w2600.optSel('Theme')); await k('KeyD');
  expect((await st()).theme, 1, 'options: right changes the theme');
  await k('KeyA'); expect((await st()).theme, 0, 'options: left changes it back');
  await op.evaluate(() => window.__w2600.optSel('Sound effects')); await k('KeyF');
  const fx = await st(); expect(fx.sound + ' ' + fx.music, 'false true', 'options: sound effects and music are switched apart');
  await k('KeyF');
  await op.evaluate(() => window.__w2600.optSel('Volume')); await k('KeyA');
  expect((await st()).volume, 0.4, 'options: left turns the volume down a step');
  await op.evaluate(() => window.__w2600.optSel('Computer players')); await k('KeyD');
  expect(await op.evaluate(() => window.__w2600.slots.length), 2, 'options: right adds a computer player');
  await k('KeyG'); expect(await op.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.hubFocus), 'hub options', 'options: B goes back to the game list, on OPTIONS');
  await op.reload(); await op.waitForTimeout(300);
  expect((await st()).volume, 0.4, 'options: settings are kept after a restart');
  await op.evaluate(() => window.__w2600.start('fuse-catch', ['k1'])); await op.waitForTimeout(200);
  await k('Escape'); await k('KeyS'); await k('KeyS'); await k('KeyF', 200);
  expect(await op.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.opt.from), 'options paused', 'options: the pause menu opens the options');
  await op.evaluate(() => window.__w2600.optSel('Difficulty')); await k('KeyD');
  expect((await st()).diff + ' ' + (await op.evaluate(() => window.__w2600.opt.locked)), '2 true', 'options: difficulty is locked during a game');
  await k('KeyG'); expect(await op.evaluate(() => window.__w2600.scene), 'paused', 'options: B goes back to the paused game');
  // Maze Dash's six modes: two columns of boxes, one short sentence each; arrows move round them.
  await op.evaluate(() => { window.__w2600.start('maze-dash', ['k1', 'k2']); localStorage.clear(); window.__w2600.hub(); window.__w2600.pick('maze-dash'); }); await op.waitForTimeout(200);
  const pm = async () => (await op.evaluate(() => window.__w2600.picker)).mode;
  const m0 = await pm(); await k('KeyD'); const m1 = await pm(); await k('KeyS'); const m2 = await pm(); await k('KeyA'); const m3 = await pm(); await k('KeyW'); const m4 = await pm();
  expect([m0, m1, m2, m3, m4].join(' '), 'versus coop versus:dark versus:hunters versus', 'picker: Maze race first and chosen; two columns, right/down/left/up move round the boxes');
  await k('KeyG');
  // Winner screen: "Next round" is chosen first, starts the same match again from zero and counts rounds won.
  const endRound = (a, b) => op.evaluate(([a, b]) => { const g = window.__w2600.game; g.players[0].score = a; g.players[1].score = b; g.over = true; g.overT = 0; }, [a, b]);
  await op.evaluate(() => window.__w2600.start('maze-dash', ['k1', 'k2'], 'versus')); await op.waitForTimeout(200);
  await endRound(5, 2); await op.waitForTimeout(700);
  expect(await op.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.overItems[0] + ' ' + JSON.stringify(window.__w2600.series)), 'over Next round {"round":1,"wins":{"0":1}}', 'next round: offered first after a versus game, P1 has won one round');
  await k('KeyF', 300);
  expect(await op.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.match.mode + ' ' + window.__w2600.game.players.map((q) => q.score).join(',')), 'play versus 0,0', 'next round: same mode, scores back to zero');
  await endRound(1, 4); await op.waitForTimeout(700);
  expect(await op.evaluate(() => JSON.stringify(window.__w2600.series)), '{"round":2,"wins":{"0":1,"1":1}}', 'next round: rounds won add up');
  await k('KeyS'); await k('KeyF', 200);
  expect(await op.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.series), 'hub null', 'next round: back to the games ends the series');
  // Restart from the pause menu goes back to the choice of mode for the same game.
  await op.evaluate(() => window.__w2600.start('fuse-catch', ['k1', 'k2'])); await op.waitForTimeout(200);
  await k('Escape'); await k('KeyS'); await k('KeyF', 200);
  expect(await op.evaluate(() => window.__w2600.scene + ' ' + window.__w2600.game.constructor.name), 'picker ' + await op.evaluate(() => window.__w2600.game.constructor.name), 'restart: back to the mode choice of the same game');
  await k('KeyF', 300); expect(await op.evaluate(() => window.__w2600.scene), 'play', 'restart: A starts it again');
  // The theme line plays a game in the chosen colours.
  await op.evaluate(() => { window.__w2600.hub(); window.__w2600.options(); window.__w2600.optSel('Theme'); }); await op.waitForTimeout(300);
  const d0 = await op.evaluate(() => window.__w2600.optDemo);
  await k('KeyD', 300);
  const d1 = await op.evaluate(() => window.__w2600.optDemo);
  expect(!!d0 && d0.split(':')[0] === d1.split(':')[0] && d0 !== d1, true, 'theme: a game plays in the preview and follows the theme (' + d0 + ' → ' + d1 + ')');
  await k('KeyA');
  await op.close();
}
// Desktop app that can add itself to Steam: Add to Steam comes first the first time, then last.
{
  const sp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  sp.on('pageerror', (e) => errors.push(e.message));
  await sp.addInitScript(() => { window.w2600Desktop = { info: { platform: 'linux', steam: { launched: false, canAdd: true } }, quit: () => {}, toggleFullscreen: () => {}, addToSteam: async () => ({ status: 'added', message: 'ok' }) }; });
  await sp.goto(url); await sp.waitForTimeout(300);
  await sp.evaluate(() => window.__w2600.options()); await sp.waitForTimeout(100);
  const first = await sp.evaluate(() => [window.__w2600.opt.label, window.__w2600.optLabels[0]]);
  expect(first.join(' / '), 'Add to Steam / Add to Steam', 'steam: first time, Add to Steam is the first option and chosen');
  await sp.keyboard.down('Escape'); await sp.waitForTimeout(60); await sp.keyboard.up('Escape'); await sp.waitForTimeout(150);
  await sp.reload(); await sp.waitForTimeout(300);
  await sp.evaluate(() => window.__w2600.options()); await sp.waitForTimeout(100);
  const labels = await sp.evaluate(() => window.__w2600.optLabels);
  expect(labels[0] + ' / ' + labels[labels.length - 1], 'Players / Add to Steam', 'steam: after that it is the last option');
  await sp.close();
}
await browser.close();
if (fails.length) process.exit(1);
