// Computer players: which games have them, that they play better than an idle player, that they
// join co-op, versus and take-turns games, and that games without them leave them out.
// Run against a served dist/.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
// Long games with idle test players: keep the screensaver (which now also starts in play) out of the way.
await page.evaluate(() => { window.__w2600.screensaver = false; });
await page.waitForTimeout(300);
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg); };

const NONE = ['vine-runners', 'shaft-rescue'];
const { games, bots } = await page.evaluate(() => ({ games: window.__w2600.games, bots: window.__w2600.bots }));
check(games.every((id) => bots.includes(id) === !NONE.includes(id)), 'every game but the two adventures has computer players: ' + bots.length);

// One computer player against nobody at the controls, 75 seconds on Normal. Score is the main test;
// in games that end on their own, lasting longer also counts.
for (const id of bots) {
  const r = await page.evaluate((id) => {
    const w = window.__w2600;
    w.manual = true; w.bot = null; w.setDiff(2);
    const run = (dev) => {
      w.start(id, [dev], 'coop');
      let f = 0;
      while (f < 75 * 60 && w.scene === 'play') { w.step(30); f += 30; }
      return { score: w.game.score, t: Math.round(f / 60), moved: 0 };
    };
    // by chance a rink match can stay goalless for 75 seconds, or an idle Four Walls game score as much as the
    // computer, so the computer plays three and its best counts
    const bot = Array.from({ length: ['rink-rally', 'four-walls'].includes(id) ? 3 : 1 }, () => run('cpu1')).sort((a, b) => b.score - a.score)[0];
    return { bot, idle: run('k1') };
  }, id);
  check(r.bot.score > r.idle.score || (r.bot.score >= r.idle.score && r.bot.t > r.idle.t), `${id}: computer ${r.bot.score} pts in ${r.bot.t}s, idle ${r.idle.score} pts in ${r.idle.t}s`);
}

// Mixed: one person and three computers in co-op, at every difficulty, without errors.
for (const id of bots) {
  const r = await page.evaluate((id) => {
    const w = window.__w2600;
    const out = [];
    for (let d = 0; d < 5; d++) {
      w.setDiff(d); w.start(id, ['k1', 'cpu1', 'cpu2', 'cpu3'], 'coop');
      let pressed = 0;
      for (let k = 0; k < 900; k++) { w.step(1); for (const p of w.game.players.slice(1)) if (p.input.x || p.input.y || p.input.a || p.input.b) pressed++; }
      out.push(w.game.players.length === 4 && pressed > 0);
    }
    return out;
  }, id);
  check(r.every(Boolean), `${id}: a person plus three computers play at every difficulty`);
}

// Fuse Catch hands off: next to a person (here one standing still) the computer keeps out of their way
// instead of crowding them (its buckets seldom overlap theirs), while still catching plenty itself. It
// may dive in to save a bomb the person is about to miss (tests/mechanics.mjs 'fuse-rescue').
// Each game has a random seed, so three games are judged together.
const hand = await page.evaluate(() => {
  const w = window.__w2600;
  let cpu = 0, frames = 0, overlap = 0;
  for (let k = 0; k < 3; k++) {
    w.setDiff(2); w.bot = (i) => (i === 0 ? { x: 0, y: 0, a: false, b: false } : null);
    w.start('fuse-catch', ['k1', 'cpu1'], 'coop');
    const [h, c] = w.game.players;
    for (let f = 0; f < 60 * 60 && w.scene === 'play'; f++) {
      w.step(1);
      frames++;
      if (Math.abs(h.x - c.x) < 44) overlap++;
      for (const fx of w.game.fx) if (fx.t === 0 && !fx.blast && fx.color === c.color) cpu++;
    }
  }
  w.bot = null;
  return { cpu, overlap: overlap / frames };
});
check(hand.cpu > 15 && hand.overlap < 0.12, `fuse-catch: the computer stays out of a person's way (caught ${hand.cpu} in 3 games, buckets overlapping ${(hand.overlap * 100).toFixed(1)}% of the time)`);

// Versus: two computers play each versus game to a winner.
const modes = await page.evaluate(() => window.__w2600.modes);
for (const id of bots.filter((g) => modes[g].includes('versus'))) {
  for (const mode of modes[id].filter((m) => m.startsWith('versus'))) {
    const r = await page.evaluate(({ id, mode }) => {
      const w = window.__w2600;
      w.setDiff(2); w.start(id, ['cpu1', 'cpu2'], mode);
      let f = 0;
      while (w.scene === 'play' && f < 60 * 60 * 10) { w.step(60); f += 60; }
      return { scene: w.scene, title: w.scene === 'over' && w.game.versus ? w.game.standings().title : '', scores: w.game.players.map((p) => p.score) };
    }, { id, mode });
    check(r.scene === 'over' && /WIN|DRAW|TIE/i.test(r.title), `${id} ${mode}: computers play to the end (${r.title || r.scene}, ${r.scores.join('-')})`);
  }
}

// Take turns: a computer's turn starts by itself, a person's waits for them, and every turn is scored.
const turn = await page.evaluate(() => {
  const w = window.__w2600;
  w.setDiff(2); w.start('fuel-river', ['cpu1', 'k1'], 'turns');
  w.step(30);
  const first = w.scene;
  w.step(100); // 1.6 s later the computer's turn begins without a press
  const started = w.scene;
  let f = 0;
  while (w.scene === 'play' && f < 60 * 60 * 5) { w.step(60); f += 60; }
  const between = w.scene, turnNo = w.match.turn, results = w.match.results.length;
  w.step(300); // the person's turn waits for a press
  return { first, started, between, turnNo, results, waiting: w.scene };
});
check(turn.first === 'turn' && turn.started === 'play', `take turns: the computer's turn starts by itself (${turn.first} then ${turn.started})`);
check(turn.between === 'turn' && turn.turnNo === 1 && turn.results === 1 && turn.waiting === 'turn', `take turns: its score is kept and the person's turn waits (${JSON.stringify(turn)})`);

// Games without computer players: only the people play.
const none = await page.evaluate((ids) => ids.map((id) => { const w = window.__w2600; w.start(id, ['k1', 'cpu1', 'cpu2'], 'coop'); return w.game.players.length; }), NONE);
check(none.every((n) => n === 1), 'adventure games leave the computers out: ' + none.join(','));

await page.evaluate(() => { window.__w2600.manual = false; });
check(!errors.length, 'no page errors ' + JSON.stringify(errors));
await browser.close();
if (fail.length) { console.log(fail.length + ' failed'); process.exit(1); }
console.log('all passed');
