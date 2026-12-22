// Makes the trailer: docs/media/trailer.mp4 (1920x1080, about 50 s, with the game's own sound) and
// docs/media/trailer-poster.jpg. Maintainer tool, not part of the game; works like tools/capture.mjs
// (which makes the silent GIFs) but films at 3x with the games' own computer players.
// Usage: serve dist/ on :8123, then  NODE_PATH=$(npm root -g) node tools/trailer.mjs
// Needs Playwright and ffmpeg.
//
// Sound is rendered, not recorded: the page's AudioContext is swapped for an OfflineAudioContext whose
// clock follows the captured frames, so every sound lands on its frame. Pass 1 films the clips with
// sound effects only; pass 2 renders the title tune for the whole length; ffmpeg mixes the two.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SPACING, REHEARSE } from './spacing.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const url = process.env.URL || 'http://localhost:8123/';
const media = root + 'docs/media/';
const tmp = root + '.trailer/';
const FPS = 30, RATE = 48000, THEMES = 10;
const CPU = ['cpu1', 'cpu2', 'cpu3', 'cpu4'];
const TITLES = Object.fromEntries(JSON.parse(readFileSync(root + 'docs/.games.json', 'utf8')).map((g) => [g.id, g.title]));

// The cut. head: lower-third headline; text + sub: a two-line headline (`card`: centred, over a dimmed game).
// warm: frames played off camera first, so every clip starts in the action. theme 'cycle' flicks through all nine.
const SHOTS = [
  { title: true, secs: 3.2 },
  { id: 'descent-wave', secs: 3.2, text: 'Twenty arcade classics', sub: 'rebuilt from scratch', card: true, warm: 240 },
  { id: 'maze-dash', secs: 3, text: '1 to 4 players', sub: 'one screen, one couch', warm: 150 },
  { id: 'fuel-river', secs: 2.2, head: 'Team up', warm: 240 },
  { id: 'skyguard', secs: 2.2, head: 'Team up', warm: 420 },
  { id: 'jungle-strike', secs: 2.2, head: 'Team up', warm: 240 },
  { id: 'floe-builder', secs: 2.2, head: 'Team up', warm: 360 },
  { id: 'hive-breaker', secs: 2.2, head: 'Team up', warm: 300 },
  { id: 'iron-yard', mode: 'versus', secs: 2.4, head: 'Or go head to head', warm: 200 },
  { id: 'rink-rally', mode: 'versus', secs: 2.4, head: 'Or go head to head', warm: 200 },
  { id: 'brick-rain', mode: 'versus', secs: 2.4, head: 'Or go head to head', warm: 700 },
  { id: 'four-walls', mode: 'versus', secs: 2.4, head: 'Or go head to head', warm: 260 },
  { id: 'apex-gp', mode: 'versus:split', secs: 3, head: 'Split-screen racing', warm: 300 },
  { id: 'night-drive', mode: 'versus:split', secs: 2.6, head: 'Split-screen racing', warm: 420 },
  { id: 'fuse-catch', players: 2, secs: 2.4, head: 'Computer players when the couch is empty', warm: 360 },
  { id: 'drift-field', secs: 3, text: 'Five difficulties', sub: 'ten colour themes', theme: 'cycle', warm: 200 },
  { id: 'crossing-rush', secs: 2.2, head: 'Free. No ads. No accounts.', warm: 300 },
  { id: 'volt-maze', secs: 2.2, head: 'Free. No ads. No accounts.', warm: 200 },
  { end: true, secs: 4.5 },
];
const TOTAL = SHOTS.reduce((s, x) => s + x.secs, 0);

// Swap the page's audio clock for a rendered one (before any game code runs).
const AUDIO_HOOK = `(() => {
  const SECS = ${Math.ceil(TOTAL) + 2}, RATE = ${RATE};
  window.__t = 0; window.__mute = false;
  class Clocked extends OfflineAudioContext {
    constructor() { super(2, SECS * RATE, RATE); window.__oac = this; }
    get currentTime() { return window.__t; }
    get state() { return window.__mute ? 'suspended' : 'running'; }
    resume() { return Promise.resolve(); }
  }
  window.AudioContext = Clocked; window.webkitAudioContext = Clocked;
})();`;

const OVERLAY_CSS = `
  #tr { position: fixed; inset: 0; pointer-events: none; font-family: 'DejaVu Sans Mono', 'JetBrains Mono', monospace; z-index: 9; }
  #tr .lt { position: absolute; left: 22px; bottom: 20px; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
  #tr .h { background: rgba(12,12,30,.88); color: #fff; font-size: 21px; font-weight: 800; line-height: 1.1; padding: 7px 12px; border-radius: 6px; border-left: 4px solid #ffe23b; }
  #tr .g { background: rgba(12,12,30,.82); color: #ffe23b; font-size: 10px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; padding: 4px 9px; border-radius: 4px; }
  #tr .g.s { color: #ffffff; }
  #tr .card { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; background: rgba(12,12,30,.6); }
  #tr .card b { color: #fff; font-size: 38px; font-weight: 800; text-shadow: 0 0 18px #ffe23baa; }
  #tr .card span { color: #ffffff; font-size: 16px; letter-spacing: 3px; text-transform: uppercase; margin-top: 8px; }
  #tr .end { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 6px; background: #0c0c1e;
    background-image: radial-gradient(#3a3a80 1px, transparent 1px); background-size: 20px 20px; }
  #tr .end .n { color: #ffe23b; font-size: 96px; font-weight: 900; line-height: .9; text-shadow: 0 0 22px #ffe23baa; letter-spacing: -3px; }
  #tr .end .s { color: #fff; font-size: 17px; font-weight: 800; letter-spacing: 4px; text-transform: uppercase; }
  #tr .end .p { margin-top: 14px; color: #c8c8f0; font-size: 12px; letter-spacing: 1px; }
  #tr .end .u { margin-top: 10px; color: #0c0c1e; background: #3bdc5a; font-size: 16px; font-weight: 800; padding: 6px 14px; border-radius: 6px; justify-self: center; }
  #tr .pl { display: flex; gap: 5px; justify-content: center; margin-bottom: 10px; }
  #tr .pl i { font-style: normal; font-size: 10px; font-weight: 800; color: #0c0c1e; padding: 2px 6px; border-radius: 3px; }
`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function overlay(shot) {
  if (shot.end) return `<div class="end"><div class="pl"><i style="background:#4a7dff">P1</i><i style="background:#ff3b3b">P2</i><i style="background:#3bdc5a">P3</i><i style="background:#ffe23b">P4</i></div>
    <div class="n">2600</div><div class="s">ways to feel nostalgic</div>
    <div class="p">Free · Windows · macOS · Linux · Steam Deck · Android · Browser</div><div class="u">tomotiki.app/2600-ways</div></div>`;
  if (shot.title) return '';
  if (shot.card) return `<div class="card"><b>${esc(shot.text)}</b><span>${esc(shot.sub)}</span></div>`;
  const name = `<span class="g">${esc(TITLES[shot.id] || shot.id)}</span>`;
  if (shot.text) return `<div class="lt">${name}<span class="h">${esc(shot.text)}</span><span class="g s">${esc(shot.sub)}</span></div>`;
  return `<div class="lt">${name}<span class="h">${esc(shot.head)}</span></div>`;
}

async function newPage(browser, settings) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 3 });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.addInitScript(AUDIO_HOOK);
  await page.addInitScript((s) => localStorage.setItem('w2600.v1', JSON.stringify({ settings: s })), settings);
  await page.goto(url);
  await page.waitForFunction(() => window.__w2600 && window.__oac);
  await page.evaluate(() => { window.__w2600.manual = true; window.__w2600.setDiff(2); });
  await page.addStyleTag({ content: OVERLAY_CSS });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'tr'; document.body.append(d); });
  return page;
}

// Renders the offline context and returns 16-bit stereo WAV bytes.
async function renderWav(page) {
  const b64 = await page.evaluate(async () => {
    const buf = await window.__oac.startRendering();
    const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1);
    const out = new DataView(new ArrayBuffer(44 + n * 4));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, buf.sampleRate, true);
    out.setUint32(28, buf.sampleRate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) {
      out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
      out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
    }
    const bytes = new Uint8Array(out.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  return Buffer.from(b64, 'base64');
}

// Every clip is rehearsed off camera with a few seeds; the one where players and enemies keep apart best is filmed.
const startShot = (page, shot, seed) => page.evaluate(([id, devs, mode, seed]) => {
  window.__curId = id; window.__splitToo = true; window.__w2600.setTheme(0);
  window.__seeded(seed, () => window.__w2600.start(id, devs, mode));
}, [shot.id, CPU.slice(0, shot.players || 4), shot.mode || 'coop', seed]);
async function cast(page, shot) {
  let best = null;
  for (let seed = 1; seed <= 24; seed++) {
    await startShot(page, shot, seed);
    const r = await page.evaluate(([warm, clip]) => window.__rehearse(() => {}, warm, clip, 2), [shot.warm || 200, Math.round(shot.secs * 60)]);
    if (!best || r.bad < best.bad) best = { seed, ...r };
    if (best.bad < 0.15) break;
  }
  console.log(`  ${shot.id}: seed ${best.seed}`, JSON.stringify(best));
  return best.seed;
}

rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp + 'f', { recursive: true });
const browser = await chromium.launch();

// Pass 1: pictures and sound effects (no sound while warming up off camera).
const page = await newPage(browser, { music: false, sound: true, theme: 0, screensaver: false });
await page.evaluate(SPACING); await page.evaluate(REHEARSE);
const quiet = await newPage(browser, { music: false, sound: true, theme: 0, screensaver: false });
await quiet.evaluate(() => { window.__mute = true; window.__w2600.screensaver = false; });
await quiet.evaluate(SPACING); await quiet.evaluate(REHEARSE);
const seeds = new Map();
for (const shot of SHOTS) if (shot.id) seeds.set(shot, await cast(quiet, shot));
await quiet.close();
let frame = 0;
for (const shot of SHOTS) {
  await page.evaluate(() => { window.__mute = true; });
  if (shot.id) {
    await startShot(page, shot, seeds.get(shot));
    await page.evaluate((n) => window.__w2600.step(n), shot.warm || 200);
  } else if (shot.title) {
    await page.evaluate(() => window.__w2600.step(30));
  }
  await page.evaluate((h) => { document.getElementById('tr').innerHTML = h; }, overlay(shot));
  await page.evaluate(() => { window.__mute = false; });
  const n = Math.round(shot.secs * FPS);
  for (let k = 0; k < n; k++) {
    const theme = shot.theme === 'cycle' ? Math.floor(k / (FPS / 3)) % THEMES : -1;
    await page.evaluate(([t, th]) => {
      window.__t = t;
      if (th >= 0) window.__w2600.setTheme(th);
      window.__w2600.step(2);
    }, [frame / FPS, theme]);
    await page.screenshot({ path: `${tmp}f/${String(frame).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 94 });
    frame++;
  }
  const sc = await page.evaluate(() => window.__w2600.scene);
  console.log(`${(frame / FPS).toFixed(1)} s  ${shot.id || (shot.title ? 'title' : 'end')} ${shot.mode || ''} (${sc})`);
}
writeFileSync(tmp + 'sfx.wav', await renderWav(page));
await page.close();

// Pass 2: the title tune for the whole trailer.
// (sound stays on: the game mutes music too when sound is off; the title screen makes no other sounds)
const mus = await newPage(browser, { music: true, sound: true, theme: 0, screensaver: false });
for (let k = 0; k < frame; k++) await mus.evaluate((t) => { window.__t = t; window.__w2600.step(2); }, k / FPS);
writeFileSync(tmp + 'music.wav', await renderWav(mus));
await browser.close();

// Mix and encode: music under the effects, fading out with the end card.
const dur = (frame / FPS).toFixed(2), fadeAt = (frame / FPS - 2.2).toFixed(2);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', tmp + 'f/%05d.jpg', '-i', tmp + 'sfx.wav', '-i', tmp + 'music.wav',
  '-filter_complex', `[1:a]volume=1.0[s];[2:a]volume=0.8,afade=t=out:st=${fadeAt}:d=2.2[m];[s][m]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,atrim=0:${dur}[a]`,
  '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-tune', 'animation', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', media + 'trailer.mp4']);
// Poster: a frame from the opening card.
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${tmp}f/${String(Math.round(4.6 * FPS)).padStart(5, '0')}.jpg`, '-q:v', '3', media + 'trailer-poster.jpg']);
if (!process.env.KEEP) rmSync(tmp, { recursive: true, force: true });
console.log(`wrote docs/media/trailer.mp4 (${dur} s)`);
