// Smoke test: start every game with 1 and 4 players, mash keys, look for errors and for text drawn
// under the smallest readable size (TEXT_MIN in src/gfx.js).
// Usage: node tests/smoke.mjs [url] [outdir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const out = process.argv[3] || null;
const only = process.argv[4] || null;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + e.stack));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(url);
await page.waitForFunction(() => window.__w2600);
const ids = (await page.evaluate(() => window.__w2600.games)).filter((i) => !only || i === only);
const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'Enter', 'KeyI', 'KeyJ', 'KeyL', 'KeyK', 'KeyU', 'Numpad8', 'Numpad4', 'Numpad6', 'Numpad0'];
let fail = 0;
for (const id of ids) {
  for (const devs of [['k1'], ['k1', 'k2', 'k3', 'k4']]) {
    const before = errors.length;
    await page.evaluate(([id, devs]) => window.__w2600.start(id, devs), [id, devs]);
    let info = null;
    for (let round = 0; round < 40; round++) {
      const k = keys[Math.floor(Math.random() * keys.length)];
      await page.keyboard.down(k);
      await page.evaluate(() => window.__w2600.step(15));
      await page.keyboard.up(k);
      if (round % 2) await page.keyboard.down('KeyF');
      await page.evaluate(() => window.__w2600.step(15));
      await page.keyboard.up('KeyF');
      if (round === 6 && out) await page.screenshot({ path: `${out}/${id}-${devs.length}p.png` });
    }
    info = await page.evaluate(() => { const g = window.__w2600.game; return { score: g.score, lives: g.lives, level: g.level, over: g.over, scene: window.__w2600.scene }; });
    const small = await page.evaluate(() => window.__w2600.tooSmall);
    if (small.length) errors.push('text under size 8: ' + small.slice(0, 5).join(', '));
    const bad = errors.length > before;
    if (bad) fail++;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${id} ${devs.length}p ${JSON.stringify(info)}`);
    if (bad) console.log(errors.slice(before, before + 2).join('\n'));
  }
}
await page.evaluate(() => window.__w2600.hub());
await page.evaluate(() => window.__w2600.step(5));
if (out) await page.screenshot({ path: `${out}/hub.png` });
// menus too: the game list, a mode picker with cards, the controls help
const most = await page.evaluate(() => Object.entries(window.__w2600.modes).sort((a, b) => b[1].length - a[1].length)[0][0]);
await page.evaluate((id) => { window.__w2600.pick(id); window.__w2600.step(5); }, most);
await page.evaluate(() => window.__w2600.hub());
await page.keyboard.down('KeyH');
await page.evaluate(() => window.__w2600.step(3));
await page.keyboard.up('KeyH');
const menuSmall = await page.evaluate(() => window.__w2600.tooSmall);
if (menuSmall.length) { fail++; console.log('FAIL menus: text under size 8: ' + menuSmall.slice(0, 5).join(', ')); }
else console.log('ok   menus: no text under size 8');
await browser.close();
console.log(fail ? `${fail} failures` : 'all passed');
process.exit(fail ? 1 : 0);
