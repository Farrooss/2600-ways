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
await browser.close();
