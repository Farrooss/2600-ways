// Build the game into dist/: one bundled script, plus a fully self-contained single-file page.
// Usage: node scripts/build.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');
const dist = root + 'dist/';
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const pkg = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const result = await build({
  entryPoints: [root + 'src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2020'],
  write: false,
  legalComments: 'none',
  banner: { js: `/* 2600 Ways to Feel Nostalgic v${pkg.version} — GPL-3.0-or-later */ window.W2600_BUILD=${JSON.stringify(pkg.version)};` },
});
const js = result.outputFiles[0].text;
writeFileSync(dist + 'game.js', js);

const css = readFileSync(root + 'css/style.css', 'utf8');
let html = readFileSync(root + 'index.html', 'utf8');
const page = html
  .replace('<script type="module" src="src/main.js"></script>', '<script src="game.js"></script>')
  .replace('<link rel="stylesheet" href="css/style.css">', `<style>${css}</style>`);
writeFileSync(dist + 'index.html', page);

// Single self-contained file: no manifest, no external files.
const single = html
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace('<link rel="stylesheet" href="css/style.css">', `<style>${css}</style>`)
  .replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
  .replace(/<link rel="icon"[^>]*>\n/, '');
writeFileSync(dist + '2600-ways.html', single);

cpSync(root + 'icons', dist + 'icons', { recursive: true });
cpSync(root + 'manifest.webmanifest', dist + 'manifest.webmanifest');
cpSync(root + 'LICENSE', dist + 'LICENSE');

// Service worker: cache everything for offline play.
const files = ['./', 'index.html', 'game.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
writeFileSync(dist + 'sw.js', `const C='w2600-${pkg.version}';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(${JSON.stringify(files)})));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
`);
console.log(`built dist/ (game.js ${(js.length / 1024).toFixed(0)} KB, single file ${(readFileSync(dist + '2600-ways.html').length / 1024).toFixed(0)} KB)`);
