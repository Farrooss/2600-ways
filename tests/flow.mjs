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
await press('ArrowDown'); await press('ArrowDown'); await press('KeyF', 300);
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
expect(await dp.evaluate(() => window.__w2600.quitOpen + ' ' + window.__w2600.slots.length), 'false 0', 'desktop: Esc again clears the players');
await dpress('Escape');
expect(await dp.evaluate(() => window.__w2600.quitOpen), true, 'desktop: Esc a third time asks to quit');
await dpress('Escape');
expect(await dp.evaluate(() => window.__w2600.quitOpen + ' ' + window.__w2600.scene), 'false join', 'desktop: Esc again keeps playing');
await dpress('Escape'); await dpress('Enter', 300);
expect(await dp.evaluate(() => !!window.__quitCalled), true, 'desktop: Esc then Enter quits');
await dp.evaluate(() => { window.__quitCalled = false; window.__w2600.start('fuse-catch', ['k1']); });
await dp.waitForTimeout(200);
await dpress('Escape'); expect(await dp.evaluate(() => window.__w2600.scene), 'paused', 'desktop: Esc in a game pauses');
await dpress('Escape'); expect(await dp.evaluate(() => window.__w2600.scene), 'play', 'desktop: Esc again resumes');
await dpress('Escape'); await dpress('ArrowDown'); await dpress('ArrowDown'); await dpress('ArrowDown'); await dpress('Enter', 300);
expect(await dp.evaluate(() => window.__w2600.quitOpen), true, 'desktop: pause menu "Quit the game" asks to quit');
// Music: menus have their loops, every game its own tune (sound starts after the key presses above).
const mus = await dp.evaluate(async () => { const w = window.__w2600, bad = [];
  for (const id of w.games) { w.start(id, ['k1']); await new Promise((f) => setTimeout(f, 80)); if (w.music !== 'game:' + id) bad.push(id + '=' + w.music); }
  w.hub(); await new Promise((f) => setTimeout(f, 80)); return bad.join(' ') + '|' + w.music; });
expect(mus, '|menu', 'music: each game plays its own tune, the game list its menu loop');
expect(errors.length, 0, 'no page errors');
await browser.close();
if (fails.length) process.exit(1);
