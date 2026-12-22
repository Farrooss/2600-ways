// Spacing test: with four computer players, nobody sits on top of anybody else for long, players or enemies
// (touching for a moment is fine). Measured with tools/spacing.mjs.
// Usage: node tests/spacing.mjs [url] [only-id]
import { createRequire } from 'node:module';
import { SPACING, REHEARSE } from '../tools/spacing.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/', only = process.argv[3] || null;
// longest time (seconds) two may cover each other, and the share of the time any two players do
const MAX = { PP: 3, EE: 3, share: 0.24 };
const SECS = 40, SEEDS = [1, 2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.__w2600);
await page.evaluate(SPACING); await page.evaluate(REHEARSE);
await page.evaluate(() => { const w = window.__w2600; w.manual = true; w.screensaver = false; w.setTheme(0); w.setDiff(2); });
const ids = (await page.evaluate(() => window.__w2600.bots)).filter((i) => i !== 'brick-rain' && i !== 'four-walls' && (!only || i === only));
let fail = 0;
for (const id of ids) {
  let worst = { PP: [0], EE: [0], share: 0 };
  for (const seed of SEEDS) {
    const r = await page.evaluate(([id, seed, secs]) => {
      const w = window.__w2600, T = window.__track(1 / 6); window.__curId = id;
      const start = () => window.__seeded(seed, () => w.start(id, ['cpu1', 'cpu2', 'cpu3', 'cpu4']));
      start();
      for (let k = 0; k < secs * 6; k++) { w.step(10); if (w.scene !== 'play') { T.feed(null); start(); } else T.feed(window.__actors()); }
      return T.out;
    }, [id, seed, SECS]);
    for (const k of ['PP', 'EE']) if (r.ov[k] && r.ov[k][0] > worst[k][0]) worst[k] = r.ov[k];
    worst.share = Math.max(worst.share, r.ovShare);
  }
  const bad = worst.PP[0] > MAX.PP || worst.EE[0] > MAX.EE || worst.share > MAX.share;
  if (bad) fail++;
  console.log(`${bad ? 'FAIL' : 'ok  '} ${id} players ${worst.PP[0]} s, enemies ${worst.EE[0]} s, share ${worst.share}`);
}
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
console.log(fail || errors.length ? `${fail} failures` : 'all passed');
process.exit(fail || errors.length ? 1 : 0);
