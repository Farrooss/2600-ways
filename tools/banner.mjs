// Renders docs/media/banner.png (README header) and docs/media/social-preview.png (link preview).
// Maintainer tool. Run after tools/capture.mjs: NODE_PATH=$(npm root -g) node tools/banner.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const media = root + 'docs/media/';
const img = (id) => 'data:image/png;base64,' + readFileSync(`${media}games/${id}.png`).toString('base64');

const css = `
  * { margin: 0; box-sizing: border-box; }
  body { background: #1a1b26; font-family: 'DejaVu Sans Mono', 'JetBrains Mono', monospace; color: #c0caf5; overflow: hidden; }
  .stars { position: absolute; inset: 0; background-image: radial-gradient(#3b4261 1px, transparent 1px); background-size: 34px 34px; opacity: .6; }
  .logo { font-weight: 800; color: #bb9af7; text-shadow: 0 0 24px #bb9af7aa, 0 0 6px #bb9af7; letter-spacing: 4px; }
  .sub { font-weight: 700; letter-spacing: 3px; }
  .tag { color: #565f89; }
  .shot { border-radius: 10px; border: 2px solid #3b4261; box-shadow: 0 12px 30px #0008; width: 100%; display: block; }
  .pills span { display: inline-block; padding: 6px 14px; margin: 0 6px 8px 0; border-radius: 99px; background: #24283b; color: #c0caf5; border: 1px solid #3b4261; font-size: 18px; }
  .p1 { color: #7aa2f7 } .p2 { color: #f7768e } .p3 { color: #9ece6a } .p4 { color: #e0af68 }
`;

const banner = `<style>${css}
  body { width: 1280px; height: 440px; position: relative; }
  .left { position: absolute; left: 64px; top: 70px; width: 520px; }
  .logo { font-size: 150px; line-height: 1; }
  .sub { font-size: 30px; margin: 14px 0 12px; }
  .tag { font-size: 20px; margin-bottom: 26px; }
  .grid { position: absolute; right: 56px; top: 52px; width: 610px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; transform: rotate(-3deg); }
</style><div class="stars"></div>
<div class="left"><div class="logo">2600</div><div class="sub">WAYS TO FEEL NOSTALGIC</div>
<div class="tag">20 arcade classics, reimagined for <b class="p1">1</b>–<b class="p4">4</b> players in co-op</div>
<div class="pills"><span>Windows</span><span>macOS</span><span>Linux</span><span>Android</span><span>Browser</span></div></div>
<div class="grid">${['fuel-river', 'four-walls', 'night-drive', 'keep-of-keys-2'].map((g) => `<img class="shot" src="${img(g)}">`).join('')}</div>`;

const social = `<style>${css}
  body { width: 1280px; height: 640px; position: relative; text-align: center; }
  .head { position: absolute; top: 46px; width: 100%; }
  .logo { font-size: 120px; line-height: 1; }
  .sub { font-size: 32px; margin-top: 12px; }
  .tag { font-size: 22px; margin-top: 10px; }
  .grid { position: absolute; left: 60px; right: 60px; top: 300px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
</style><div class="stars"></div>
<div class="head"><div class="logo">2600</div><div class="sub">WAYS TO FEEL NOSTALGIC</div>
<div class="tag">20 arcade classics · 1–4 players co-op · Windows · macOS · Linux · Android · Browser</div></div>
<div class="grid">${['fuel-river', 'four-walls', 'night-drive', 'skyguard', 'keep-of-keys-2', 'rink-rally', 'drift-field', 'apex-gp'].map((g) => `<img class="shot" src="${img(g)}">`).join('')}</div>`;

const browser = await chromium.launch();
for (const [html, w, h, out] of [[banner, 1280, 440, 'banner.png'], [social, 1280, 640, 'social-preview.png']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: out === 'banner.png' ? 2 : 1 });
  await page.setContent(html);
  await page.waitForTimeout(300);
  await page.screenshot({ path: media + out });
  await page.close();
}
await browser.close();
console.log('banner done');
