// Renders docs/media/banner.png (README header), docs/media/social-preview.png (link preview)
// and the Steam library artwork in assets/steam/.
// Maintainer tool. Run after tools/capture.mjs: NODE_PATH=$(npm root -g) node tools/banner.mjs
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const media = root + 'docs/media/';
const img = (id) => 'data:image/png;base64,' + readFileSync(`${media}games/${id}.png`).toString('base64');

const css = `
  * { margin: 0; box-sizing: border-box; }
  body { background: #0c0c1e; font-family: 'DejaVu Sans Mono', 'JetBrains Mono', monospace; color: #ffffff; overflow: hidden; }
  .stars { position: absolute; inset: 0; background-image: radial-gradient(#3a3a80 1px, transparent 1px); background-size: 34px 34px; opacity: .6; }
  .logo { font-weight: 800; color: #ffe23b; text-shadow: 0 0 24px #ffe23baa, 0 0 6px #ffe23b; letter-spacing: 4px; }
  .sub { font-weight: 700; letter-spacing: 3px; }
  .tag { color: #8c8cd8; }
  .shot { border-radius: 10px; border: 2px solid #3a3a80; box-shadow: 0 12px 30px #0008; width: 100%; display: block; }
  .pills span { display: inline-block; padding: 6px 14px; margin: 0 6px 8px 0; border-radius: 99px; background: #1a1a3c; color: #ffffff; border: 1px solid #3a3a80; font-size: 18px; }
  .p1 { color: #4a7dff } .p2 { color: #ff3b3b } .p3 { color: #3bdc5a } .p4 { color: #ffe23b }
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
<div class="tag">20 arcade classics for <b class="p1">1</b>–<b class="p4">4</b> players · co-op &amp; versus</div>
<div class="pills"><span>Windows</span><span>macOS</span><span>Linux</span><span>Android</span><span>Browser</span></div></div>
<div class="grid">${['pothole-party', 'four-walls', 'night-drive', 'brick-rain'].map((g) => `<img class="shot" src="${img(g)}">`).join('')}</div>`;

const social = `<style>${css}
  body { width: 1280px; height: 640px; position: relative; text-align: center; }
  .head { position: absolute; top: 46px; width: 100%; }
  .logo { font-size: 120px; line-height: 1; }
  .sub { font-size: 32px; margin-top: 12px; }
  .tag { font-size: 22px; margin-top: 10px; }
  .grid { position: absolute; left: 60px; right: 60px; top: 300px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
</style><div class="stars"></div>
<div class="head"><div class="logo">2600</div><div class="sub">WAYS TO FEEL NOSTALGIC</div>
<div class="tag">20 arcade classics · 1–4 players · co-op &amp; versus · Windows · macOS · Linux · Android · Browser</div></div>
<div class="grid">${['pothole-party', 'four-walls', 'night-drive', 'leaf-leapers', 'brick-rain', 'rink-rally', 'drift-field', 'apex-gp'].map((g) => `<img class="shot" src="${img(g)}">`).join('')}</div>`;

// Steam library artwork (assets/steam, shipped with the desktop app and copied by "Add to Steam").
const shots = (ids) => ids.map((g) => `<img class="shot" src="${img(g)}">`).join('');
const capsule = `<style>${css}
  body { width: 600px; height: 900px; position: relative; text-align: center; }
  .head { position: absolute; top: 70px; width: 100%; }
  .logo { font-size: 150px; line-height: 1; }
  .sub { font-size: 30px; margin-top: 16px; line-height: 1.35; }
  .tag { font-size: 20px; margin-top: 16px; }
  .grid { position: absolute; left: 40px; right: 40px; top: 430px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
</style><div class="stars"></div><div class="head"><div class="logo">2600</div><div class="sub">WAYS TO FEEL<br>NOSTALGIC</div><div class="tag">20 games · 1–4 players · co-op &amp; versus</div></div>
<div class="grid">${shots(['pothole-party', 'four-walls', 'night-drive', 'brick-rain', 'leaf-leapers', 'rink-rally'])}</div>`;
const wide = `<style>${css}
  body { width: 920px; height: 430px; position: relative; }
  .left { position: absolute; left: 48px; top: 92px; }
  .logo { font-size: 128px; line-height: 1; }
  .sub { font-size: 24px; margin-top: 16px; }
  .tag { font-size: 17px; margin-top: 12px; }
  .grid { position: absolute; right: 36px; top: 40px; width: 330px; display: grid; grid-template-columns: 1fr; gap: 14px; transform: rotate(-3deg); }
</style><div class="stars"></div><div class="left"><div class="logo">2600</div><div class="sub">WAYS TO FEEL NOSTALGIC</div><div class="tag">20 arcade classics · 1–4 players · co-op &amp; versus</div></div>
<div class="grid">${shots(['pothole-party', 'night-drive', 'four-walls'])}</div>`;
const hero = `<style>${css}
  body { width: 1920px; height: 620px; position: relative; }
  .grid { position: absolute; left: -40px; right: -40px; top: -60px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 20px; transform: rotate(-4deg); opacity: .9; }
  .fade { position: absolute; inset: 0; background: linear-gradient(90deg, #0c0c1ef0 0%, #0c0c1e90 45%, #0c0c1e20 100%); }
</style><div class="grid">${shots(['pothole-party', 'four-walls', 'night-drive', 'brick-rain', 'leaf-leapers', 'rink-rally', 'drift-field', 'apex-gp', 'crossing-rush', 'lawn-loop', 'jungle-strike', 'descent-wave', 'maze-dash', 'vine-runners', 'hive-breaker'])}</div><div class="fade"></div>`;
const logo = `<style>${css}
  body { width: 1280px; height: 480px; background: transparent; text-align: center; }
  .logo { font-size: 260px; line-height: 1; padding-top: 30px; }
  .sub { font-size: 56px; margin-top: 14px; color: #ffffff; text-shadow: 0 4px 16px #000c; }
</style><div class="logo">2600</div><div class="sub">WAYS TO FEEL NOSTALGIC</div>`;
const icon = `<style>${css}
  body { width: 256px; height: 256px; background: transparent; }
</style><img src="data:image/png;base64,${readFileSync(root + 'icons/icon-512.png').toString('base64')}" style="width:256px;height:256px">`;

const browser = await chromium.launch();
mkdirSync(root + 'assets/steam', { recursive: true });
const steamDir = root + 'assets/steam/';
for (const [html, w, h, out, transparent] of [[banner, 1280, 440, media + 'banner.png'], [social, 1280, 640, media + 'social-preview.png'],
  [capsule, 600, 900, steamDir + 'capsule.png'], [wide, 920, 430, steamDir + 'wide.png'], [hero, 1920, 620, steamDir + 'hero.png'],
  [logo, 1280, 480, steamDir + 'logo.png', true], [icon, 256, 256, steamDir + 'icon.png', true]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: out.endsWith('banner.png') ? 2 : 1 });
  await page.setContent(html);
  await page.waitForTimeout(300);
  await page.screenshot({ path: out, omitBackground: !!transparent });
  await page.close();
}
await browser.close();
console.log('banner done');
