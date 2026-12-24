// Screensaver: starts after 10 idle minutes on any screen (a running or paused game too), plays a
// different game every 30 s (10 s for the people-only games) with 2-4 computer players in co-op or
// versus (never take turns) at half volume, and any press brings back the screen that was left.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
await page.goto(url);
await page.waitForTimeout(400);
const fails = [];
const expect = (got, want, what) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log((ok ? 'ok   ' : 'FAIL ') + what + ': ' + JSON.stringify(got)); if (!ok) fails.push(what); };
const ev = (f, a) => page.evaluate(f, a);
const press = async (k, wait = 150) => { await page.keyboard.down(k); await page.waitForTimeout(60); await page.keyboard.up(k); await page.waitForTimeout(wait); };
await ev(() => { window.__w2600.manual = true; });
const step = (n = 1) => ev((n) => window.__w2600.step(n), n);

// Game list with one player, game 3 selected.
await ev(() => { window.__w2600.hub(); window.__w2600.hubSel(3); });
await ev(() => window.__w2600.idle(590)); await step(2);
expect(await ev(() => window.__w2600.scene), 'hub', 'no screensaver before 10 minutes');
await ev(() => window.__w2600.idle(11)); await step(2);
expect(await ev(() => window.__w2600.scene), 'screensaver', 'screensaver after 10 idle minutes');
expect(await ev(() => window.__w2600.volumeFactor), 0.5, 'half volume');

// Rounds: different games, 2-4 players, no take turns, right round length.
const seen = [];
let bad = [];
const total = await ev(() => window.__w2600.hubList.length); // every game on the main list (the archive stays out)
for (let r = 0; r < total; r++) {
  const a = await ev(() => window.__w2600.attract);
  const bot = await ev((id) => window.__w2600.bots.includes(id), a.id);
  seen.push(a.id);
  if (a.players < 2 || a.players > 4) bad.push(a.id + ' players ' + a.players);
  if (a.mode === 'turns') bad.push(a.id + ' take turns');
  if (a.len !== (bot ? 30 : 10)) bad.push(a.id + ' round ' + a.len);
  await step(90); // play a little of every game
  await ev(() => window.__w2600.attractNext());
}
expect(bad, [], 'every round: 2-4 players, no take turns, 30 s (10 s people-only)');
expect(seen.every((id, i) => i === 0 || id !== seen[i - 1]), true, 'never the same game twice in a row');
expect(new Set(seen).size, total, 'every game on the main list comes round before any repeats');

// A round ends on its own after its time.
const first = await ev(() => window.__w2600.attract);
await step(Math.ceil(first.len * 60) + 5);
expect((await ev(() => window.__w2600.attract)).t < 1, true, 'next game when the round runs out');
expect(await ev(() => window.__w2600.scene), 'screensaver', 'still the screensaver after a round');

// Any press wakes it, back to the same screen, and does nothing else.
await ev(() => { window.__w2600.manual = false; });
await press('KeyF', 300);
expect(await ev(() => [window.__w2600.scene, window.__w2600.hubFocus, window.__w2600.slots.length, window.__w2600.volumeFactor]), ['hub', 'game', 1, 1], 'a press wakes it: same game list, same players, full volume');
await page.waitForTimeout(300);
expect(await ev(() => window.__w2600.scene), 'hub', 'the waking press did not start a game');

// A game left running with nobody playing starts it too; the game is kept and comes back paused.
await ev(() => { window.__w2600.manual = true; window.__w2600.start('fuse-catch', ['k1']); });
await step(120);
expect(await ev(() => window.__w2600.scene), 'play', 'a game is running');
const run0 = await ev(() => { const g = window.__w2600.game; window.__keep = g; return { t: g.t, score: g.score, lives: g.lives }; });
await ev(() => window.__w2600.idle(700)); await step(2);
expect(await ev(() => window.__w2600.scene), 'screensaver', 'screensaver from a running game nobody plays');
await step(300);
await ev(() => { window.__w2600.manual = false; });
await press('KeyF', 300);
const run1 = await ev(() => { const g = window.__w2600.game; return { same: g === window.__keep, t: g.t, score: g.score, lives: g.lives }; });
expect([await ev(() => window.__w2600.scene), run1.same, run1.t - run0.t < 0.1, run1.score === run0.score, run1.lives === run0.lives],
  ['paused', true, true, true, true], 'woken: the running game is back, paused, nothing changed');
await press('KeyF', 400); // Resume
await ev(() => { window.__w2600.manual = true; });
expect(await ev(() => window.__w2600.scene), 'play', 'Resume carries on');
// Someone playing keeps it away.
for (let k = 0; k < 4; k++) { await ev(() => window.__w2600.idle(200)); await ev(() => { window.__w2600.manual = false; }); await press('ArrowLeft', 80); await ev(() => { window.__w2600.manual = true; }); }
expect(await ev(() => window.__w2600.scene), 'play', 'no screensaver while someone plays');

// A paused game is kept and comes back paused, then carries on.
await step(240);
await ev(() => { window.__w2600.manual = false; });
await press('Escape', 200);
await ev(() => { window.__w2600.manual = true; });
const before = await ev(() => { const g = window.__w2600.game; window.__keep = g; return { t: g.t, score: g.score, lives: g.lives, level: g.level }; });
await ev(() => window.__w2600.idle(700)); await step(2);
expect(await ev(() => window.__w2600.scene), 'screensaver', 'screensaver from a paused game');
await step(600);
await ev(() => { window.__w2600.manual = false; });
await press('KeyF', 300);
const back = await ev(() => { const g = window.__w2600.game; return { same: g === window.__keep, t: g.t, score: g.score, lives: g.lives, level: g.level }; });
expect([await ev(() => window.__w2600.scene), back.same, back.t === before.t, back.score === before.score, back.lives === before.lives, back.level === before.level],
  ['paused', true, true, true, true, true], 'woken: the same game, still paused, nothing changed');
await press('KeyF', 400); // Resume (selected)
expect(await ev((t0) => [window.__w2600.scene, window.__w2600.game === window.__keep, window.__w2600.game.t > t0], before.t), ['play', true, true], 'Resume carries on with the same game');

// The setting turns it off.
await ev(() => { window.__w2600.hub(); window.__w2600.screensaver = false; window.__w2600.idle(700); });
await step(3);
expect(await ev(() => window.__w2600.scene), 'hub', 'Screensaver: off keeps the game list');

// "Test the screensaver" on the options screen shows it at once (even when it is off); its own press doesn't wake it.
await ev(() => { window.__w2600.manual = false; window.__w2600.options(); window.__w2600.optSel('Test the screensaver'); });
await press('KeyF', 400);
expect(await ev(() => window.__w2600.scene), 'screensaver', 'Test it starts the screensaver (setting off)');
await page.waitForTimeout(500);
expect(await ev(() => window.__w2600.scene), 'screensaver', 'the Test press does not wake it');
await press('KeyF', 300);
expect(await ev(() => [window.__w2600.scene, window.__w2600.opt.label]), ['options', 'Test the screensaver'], 'a press goes back to the options screen');

// The title screen also starts it, and a wake goes back to the title.
await ev(() => { window.__w2600.screensaver = true; });
await page.goto(url); await page.waitForTimeout(300);
await ev(() => { window.__w2600.manual = true; window.__w2600.idle(601); });
await step(2);
expect(await ev(() => window.__w2600.scene), 'screensaver', 'screensaver from the title screen');
await ev(() => { window.__w2600.manual = false; });
await page.mouse.move(100, 100); await page.mouse.move(140, 120);
await page.waitForTimeout(200);
expect(await ev(() => window.__w2600.scene), 'title', 'moving the mouse wakes it, back to the title');

expect(errors, [], 'no page errors');
await browser.close();
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('screensaver: all ok');
