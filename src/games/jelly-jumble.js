// Jelly Jumble — wobbly jelly creatures drop into one big glass bowl; two of a kind that touch pop into the
// next bigger kind, and one pop often sets off another. Everyone shares the bowl. GPL-3.0-or-later.
//
// The pile: circles moved in small steps (STEPS a frame). After each step every overlap is pushed apart,
// lowest pair first, and a jelly's speed is simply how far it really got, so piles come to rest by themselves.
// The glass is a field of distances (glass()), which keeps corners and humps smooth. A jelly that hardly
// moves for a while sleeps: it holds still, and holds the others up, until something wakes it.
import { Game } from '../game.js';
import { mix, foe } from '../gfx.js';
import { clamp } from '../util.js';

// ---------- pixel shapes ----------
// A shape is a set of square cells traced into one outline, so it costs one fill whatever its size.
const HAS2D = typeof Path2D === 'function';
function trace(on, w, h, ox, oy, px) {
  const next = new Map(), V = w + 1, loops = [];
  const edge = (a, b, c, d) => { const k = b * V + a, l = next.get(k); if (l) l.push(d * V + c); else next.set(k, [d * V + c]); };
  for (let j = 0, q = 0; j < h; j++) for (let i = 0; i < w; i++, q++) if (on[q]) {
    if (!j || !on[q - w]) edge(i, j, i + 1, j);
    if (i === w - 1 || !on[q + 1]) edge(i + 1, j, i + 1, j + 1);
    if (j === h - 1 || !on[q + w]) edge(i + 1, j + 1, i, j + 1);
    if (!i || !on[q - 1]) edge(i, j + 1, i, j);
  }
  for (const [s, ends] of next) while (ends.length) {
    const vs = [s]; let k = ends.pop();
    while (k !== s) { vs.push(k); k = next.get(k).pop(); }
    const pts = [];
    for (let n = 0; n < vs.length; n++) { // keep only the corners
      const a = vs[(n + vs.length - 1) % vs.length], b = vs[n], c = vs[(n + 1) % vs.length];
      if (b - a !== c - b) pts.push(ox + (b % V) * px, oy + Math.floor(b / V) * px);
    }
    loops.push(pts);
  }
  return pathOf(loops);
}
function run(c, loops) { for (const l of loops) { c.moveTo(l[0], l[1]); for (let n = 2; n < l.length; n += 2) c.lineTo(l[n], l[n + 1]); c.closePath(); } }
function pathOf(loops) { const s = { loops, p: null }; if (HAS2D) run((s.p = new Path2D()), loops); return s; }
function put(g, s, col) { const c = g.ctx; c.fillStyle = col; if (s.p) c.fill(s.p); else { c.beginPath(); run(c, s.loops); c.fill(); } }
const grow = (on, w, h) => { const o = on.slice(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (on[j * w + i]) { if (i) o[j * w + i - 1] = 1; if (i < w - 1) o[j * w + i + 1] = 1; if (j) o[(j - 1) * w + i] = 1; if (j < h - 1) o[(j + 1) * w + i] = 1; } return o; };

// A picture made once and played back: neighbouring pieces of one colour become one fill.
function picture(build) {
  const list = [];
  const add = (c, loops) => { const l = list[list.length - 1]; if (l && l[0] === c) l[1].push(...loops); else list.push([c, loops]); };
  const box = (x, y, w, h) => [x, y, x + w, y, x + w, y + h, x, y + h];
  const q = {
    r(x, y, w, h, c) { add(c, [box(x, y, w, h)]); },
    // a shape given by a test, in cells of px
    f(x0, y0, x1, y1, px, c, test) {
      const w = Math.ceil((x1 - x0) / px), h = Math.ceil((y1 - y0) / px), on = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (test(x0 + (i + 0.5) * px, y0 + (j + 0.5) * px)) on[j * w + i] = 1;
      add(c, trace(on, w, h, x0, y0, px).loops);
    },
    // the same little sprite at several places (x, foot y)
    s(rows, at, px, map) {
      const w = Math.max(...rows.map((r) => r.length)) + 2, h = rows.length + 2, sets = new Map(), all = new Uint8Array(w * h);
      rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '.') return; if (!sets.has(ch)) sets.set(ch, new Uint8Array(w * h)); sets.get(ch)[(j + 1) * w + i + 1] = 1; all[(j + 1) * w + i + 1] = 1; }));
      const lay = (on, c) => { for (const [x, y] of at) add(c, trace(on, w, h, x - (w * px) / 2, y - (h - 1) * px, px).loops); };
      if (map.outline) lay(grow(all, w, h), map.outline);
      for (const [ch, on] of sets) if (map[ch]) lay(on, map[ch]);
    },
  };
  build(q);
  return list.map(([c, loops]) => [c, pathOf(loops)]);
}
const play = (g, pic) => { for (const [c, s] of pic) put(g, s, c); };

// ---------- colours ----------
const W1 = '#ffffff', K1 = '#000000';
const luma = (c) => { const p = parseInt(c.slice(1), 16); return (0.3 * (p >> 16) + 0.59 * ((p >> 8) & 255) + 0.11 * (p & 255)) / 255; };
// a palette colour made exactly as light as l (0..1), so the jellies keep their light and dark order in every theme
const tone = (c, l) => { const k = luma(c); return k < l ? mix(c, W1, (l - k) / (1 - k)) : mix(c, K1, 1 - l / k); };

const colCache = new WeakMap();
function colours(P, stage = 0) {
  const st = ((stage % 4) + 4) % 4;
  let by = colCache.get(P);
  if (!by) colCache.set(P, (by = []));
  if (by[st]) return by[st];
  const dark = P.mode === 'dark', ink = dark ? mix(P.bg, K1, 0.7) : mix(P.fg, K1, 0.45);
  const violet = mix(P.purple, P.pink, 0.25), hue = [P.pink, P.orange, P.cyan, P.purple][st];
  const body = [
    tone(P.pink, 0.6), tone(P.orange, 0.62), tone(P.cyan, dark ? 0.76 : 0.7), tone(mix(P.orange, P.yellow, 0.4), 0.9), tone(violet, 0.5),
    tone(P.pink, 0.84), tone(mix(P.orange, P.yellow, 0.15), 0.34), tone(P.cyan, dark ? 0.47 : 0.41), tone(mix(P.purple, P.pink, 0.55), 0.33), tone(P.cyan, 0.95),
  ];
  const wall = dark ? mix(mix(P.bg, hue, 0.2), K1, 0.1) : mix(mix(P.bg, hue, 0.22), W1, 0.1);
  const slate = mix(P.dim, mix(K1, W1, 0.5), 0.6), wood = (l) => tone(mix(P.orange, hue, 0.2), l);
  const C = {
    P, dark, stage: st, ink, white: W1, body,
    lo: body.map((c) => mix(c, ink, 0.3)), hi: body.map((c, k) => (k === 9 ? mix(c, P.pink, 0.22) : mix(c, W1, 0.42))), gloss: body.map((c) => mix(c, W1, 0.8)),
    blush: tone(P.pink, 0.66), tongue: tone(P.pink, 0.6), leaf: tone(mix(P.green, P.cyan, 0.25), 0.5), gold: tone(mix(P.yellow, P.orange, 0.35), 0.7), stripe: tone(P.orange, 0.86),
    gem: tone(P.pink, 0.5), beard: tone(P.cyan, 0.16), spike: tone(P.orange, 0.8), stone: tone(slate, 0.52), stoneLo: tone(slate, 0.36), stoneHi: tone(slate, 0.7), moss: tone(mix(P.green, P.cyan, 0.3), 0.46),
    wall, wall2: mix(wall, hue, dark ? 0.09 : 0.12), shelf: mix(tone(P.orange, dark ? 0.3 : 0.5), wall, 0.35), shelfLo: mix(tone(P.orange, dark ? 0.18 : 0.34), wall, 0.3),
    table: mix(wood(dark ? 0.27 : 0.58), wall, dark ? 0.1 : 0.4), tableHi: mix(wood(dark ? 0.4 : 0.72), wall, dark ? 0.1 : 0.4), tableLo: mix(wood(dark ? 0.16 : 0.42), wall, dark ? 0.1 : 0.4),
    cloth: tone(hue, dark ? 0.42 : 0.66), cloth2: tone(hue, dark ? 0.72 : 0.92),
    inside: dark ? mix(mix(P.bg, P.cyan, 0.1), K1, 0.35) : mix(mix(P.bg, P.cyan, 0.12), W1, 0.6),
    glass: dark ? mix(P.bg, tone(P.cyan, 0.8), 0.55) : mix(tone(P.cyan, 0.62), P.bg, 0.25), glassHi: mix(tone(P.cyan, 0.85), W1, 0.5), glassLo: dark ? mix(P.bg, P.cyan, 0.28) : tone(P.cyan, 0.38),
    card: dark ? mix(P.bg, K1, 0.35) : mix(P.bg, W1, 0.55), cardRim: dark ? P.line : mix(P.line, K1, 0.15), warn: tone(foe(P, ['pink', 'purple']), dark ? 0.62 : 0.42), fg: P.fg, dim: P.dim,
    rainbow: [P.pink, P.orange, P.yellow, P.green, P.cyan, P.purple],
  };
  C.fever = C.rainbow.map((c) => mix(tone(c, dark ? 0.42 : 0.8), C.wall, dark ? 0.25 : 0.15));
  C.prop = (c, l = 0.5, k = 0.38) => mix(tone(c, dark ? l * 0.85 : 0.3 + l * 0.65), C.wall, k); // things on the shelves: quiet
  by[st] = C;
  return C;
}

// ---------- the ten jellies ----------
const RADII = [7, 10, 14, 19, 24, 30, 37, 45, 53, 62];
const CELL = [1.17, 1.33, 1.56, 1.73, 1.85, 2, 2.18, 2.37, 2.52, 2.7]; // size of a sprite pixel at that radius
const ell = (x, y, a, b) => (u, v) => ((u - x) / a) ** 2 + ((v - y) / b) ** 2 <= 1;
const lean = (x, y, a, b, w) => (u, v) => ell(0, 0, a, b)((u - x) * Math.cos(w) + (v - y) * Math.sin(w), (v - y) * Math.cos(w) - (u - x) * Math.sin(w)); // a tilted oval
const both = (f) => (u, v) => f(Math.abs(u), v);
const any = (...fs) => (u, v) => fs.some((f) => f(u, v));
const blob = (n, a = 1, b = 1, y = 0) => (u, v) => Math.abs(u / a) ** n + Math.abs((v - y) / b) ** n <= 1; // n 2 is round, more is squarer
const tri = (x1, y1, x2, y2, x3, y3) => (u, v) => { const s = (a, b, c, d) => (u - c) * (b - d) - (a - c) * (v - d); const p = s(x1, y1, x2, y2), q = s(x2, y2, x3, y3), r = s(x3, y3, x1, y1); return (p >= 0 && q >= 0 && r >= 0) || (p <= 0 && q <= 0 && r <= 0); };
// back: parts behind the body; front: parts on it. Each is [colour name, test]. eye: x and y of the right
// eye's top left cell from the middle, then its width and height; mouth: y and width, in cells.
const KINDS = [
  // 0 Pip: a dot with one bobble on a stalk
  { body: blob(2, 0.98, 0.9, 0.1), back: [['hi', ell(0, -1.12, 0.26, 0.22)], ['body', (u, v) => Math.abs(u) < 0.1 && v > -1.1 && v < -0.5]], eye: [1, -2, 2, 2], mouth: [1, 4] },
  // 1 Kit: pointed ears
  { body: blob(2.2, 1, 0.86, 0.12), back: [['body', both(tri(0.22, -0.55, 0.98, -0.1, 0.86, -1.16))]], front: [['lo', both(tri(0.52, -0.5, 0.82, -0.36, 0.78, -0.86))]], eye: [2, -1, 2, 2], mouth: [2, 4] },
  // 2 Peep: a gumdrop with one big eye
  { body: (u, v) => (v < 0 ? (u / 0.86) ** 2 + (v / 1) ** 2 <= 1 : Math.abs(u) <= 0.86 + 0.14 * v && v <= 0.92 && Math.abs(u) + v < 1.72), eye: [-3, -5, 6, 6], one: true, mouth: [3, 4], sclera: true },
  // 3 Sprig: pale, with a two-leaf hat
  { body: blob(2.1, 1, 0.92, 0.08), front: [['leaf', any(both(lean(0.4, -1.02, 0.4, 0.19, -0.5)), (u, v) => Math.abs(u) < 0.07 && v > -1 && v < -0.66)]], eye: [3, 0, 2, 3], mouth: [4, 4], blush: true },
  // 4 Burr: spikes all round
  { body: (u, v) => { const a = Math.atan2(v, u), r = Math.hypot(u, v), k = Math.abs((((a / Math.PI) * 5.5 + 20.25) % 1) - 0.5) * 2; return r <= 0.8 + 0.34 * k * k; }, front: [['spike', (u, v) => { const a = Math.atan2(v, u), r = Math.hypot(u, v), k = Math.abs((((a / Math.PI) * 5.5 + 20.25) % 1) - 0.5) * 2; return r > 0.96 && r <= 0.8 + 0.34 * k * k; }]], eye: [2, -3, 3, 4], mouth: [4, 4], sclera: true },
  // 5 Flop: hanging ears and two big teeth
  { body: blob(2.1, 0.86, 0.92, 0.07), back: [['lo', both(any(lean(0.86, 0.02, 0.2, 0.56, -0.12), lean(0.6, -0.62, 0.34, 0.17, 0.6)))]], eye: [3, -2, 3, 4], mouth: [4, 4], blush: true, teeth: true, top: true },
  // 6 Humbug: dark with pale stripes
  { body: blob(2.5, 1, 0.92, 0.04), front: [['stripe', (u, v) => { return blob(2.5, 1, 0.92, 0.04)(u, v) && (v < -0.42 || v > 0.62) && Math.abs((((u * 2.34 + 10.5) % 1) + 1) % 1 - 0.5) < 0.24; }]], eye: [3, -4, 4, 5], mouth: [5, 6], sclera: true, pale: true },
  // 7 Colonel: squarish, curl on top, large moustache
  { body: blob(3.2, 0.93, 0.9, 0.08), front: [['stripe', any(lean(-0.14, -0.86, 0.26, 0.13, 0.5), lean(0.14, -0.94, 0.3, 0.14, -0.35), both(lean(0.26, 0.3, 0.28, 0.16, 0.12)), both(lean(0.6, 0.2, 0.2, 0.1, -0.75))), true]], eye: [4, -6, 4, 6], mouth: [9, 6] },
  // 8 Grumbo: a skirt of scallops, freckles, horns
  { body: (u, v) => (v < 0.35 ? ell(0, 0.02, 1, 0.98)(u, v) : Math.abs(u) <= 0.96 && v <= 0.74 + 0.2 * Math.abs(Math.cos(u * 5.8))) && Math.hypot(u, v) < 1.12, back: [['spike', both((u, v) => ell(0.72, -0.78, 0.26, 0.34)(u, v) && !ell(0.58, -0.94, 0.24, 0.3)(u, v))]], eye: [3, -7, 6, 7], mouth: [6, 10], sclera: true, pale: true, fang: true },
  // 9 Majesty: pearl, crown, rosy cheeks
  { body: blob(2.15, 1, 0.94, 0.06), front: [['gold', (u, v) => Math.abs(u) <= 0.5 && v <= -0.62 && v >= -1.16 + 0.34 * Math.abs(Math.abs(((Math.abs(u) + 0.125) % 0.5) - 0.25) * -4 + 1)], ['gem', any(ell(0, -0.76, 0.07, 0.07), both(ell(0.3, -0.76, 0.055, 0.06)))]], eye: [5, -4, 5, 7], mouth: [6, 8], blush: true, crown: true },
];
const STONE = { body: (u, v) => blob(2.6, 1, 0.84, 0.14)(u, v), front: [['moss', (u, v) => blob(2.6, 1, 0.84, 0.14)(u, v) && v < -0.36 + 0.13 * Math.sin(u * 9)]], eye: [2, 0, 3, 3], mouth: [5, 2] };

const sprites = new Map();
// Everything about one jelly that doesn't move, as shapes round (0, 0) at its own radius.
function spriteOf(kind) {
  let s = sprites.get(kind);
  if (s) return s;
  const D = kind === 'stone' ? STONE : KINDS[kind], R = kind === 'stone' ? 15 : RADII[kind], px = kind === 'stone' ? 1.7 : CELL[kind];
  const k = R / px, n = Math.ceil(k * 1.35) * 2, K = k - 1, o = (-n / 2) * px; // K: the body stops one cell short, for the outline
  const mask = (f) => { const m = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (f((i + 0.5 - n / 2) / K, (j + 0.5 - n / 2) / K)) m[j * n + i] = 1; return m; };
  const all = new Uint8Array(n * n), layers = [], lay = (c, m, solid) => { if (solid) m.forEach((v, i) => { if (v) all[i] = 1; }); layers.push([c, trace(m, n, n, o, o, px)]); };
  const body = D.body;
  for (const [c, f] of D.back || []) if (!D.top) lay(c, mask(f), true);
  lay('body', mask(body), true);
  lay('lo', mask((u, v) => body(u, v) && !body(u + 0.1, v + 0.17)));
  if (k > 8) lay('hi', mask((u, v) => body(u, v) && body(u + 0.2, v + 0.27) && !body(u + 0.3, v + 0.42)));
  for (const [c, f, line] of D.front || []) { const m = mask(f); if (line) lay('ink', grow(m, n, n)); lay(c, m, true); }
  if (D.top) for (const [c, f] of D.back) { const m = mask(f); lay('ink', grow(m, n, n)); lay(c, m, true); } // hanging in front, with their own outline
  lay('gloss', mask((u, v) => { const a = u + 0.5, b = v + (D.crown ? 0.34 : 0.46), p = a * 0.77 - b * 0.64, q = a * 0.64 + b * 0.77; return (p / 0.27) ** 2 + (q / 0.12) ** 2 <= 1 || (k > 8 && Math.hypot(u + 0.74, v + 0.1) < 0.075); }));
  sprites.set(kind, (s = { R, px, D, faces: {}, layers, rim: trace(grow(all, n, n), n, n, o, o, px) }));
  return s;
}
// The face for a mood, as [colour name, shape] pairs. Cell (0, 0) is just right of and below the middle.
function faceOf(s, mood) {
  if (s.faces[mood]) return s.faces[mood];
  const { D, px } = s, n = 64, out = [];
  let cur = null;
  const pen = (c) => { cur = new Uint8Array(n * n); out.push([c, cur]); };
  const dot = (x, y, w = 1, h = 1) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cur[(y + j + 32) * n + x + i + 32] = 1; };
  const [ex, ey, ew, eh] = D.eye, sides = D.one ? [0] : [0, 1];
  const eye = (f) => { for (const m of sides) f(m ? (x, w) => -x - w : (x) => x); };
  const round = (at, x, y, w, h) => { const c = w > 5 ? 2 : w > 2 ? 1 : 0; for (let j = 0; j < h; j++) { const t = Math.max(0, c - Math.min(j, h - 1 - j)); dot(at(x + t, w - 2 * t), y + j, w - 2 * t); } };
  const thick = ew > 4 ? 2 : 1;
  if (D.one && (mood === 'sleep' || mood === 'blink')) { // the one eye shuts its lid
    pen('ink'); round((x) => x, ex - 1, ey - 1, ew + 2, eh + 2); pen('lo'); round((x) => x, ex, ey, ew, eh); pen('ink'); dot(ex, ey + 3, ew, 1);
  } else if (mood === 'worried' && eh < 3) { pen('white'); eye((at) => dot(at(ex, 3), ey - 1, 3, 3)); pen('ink'); eye((at) => dot(at(ex + 1, 1), ey)); }
  else if (mood === 'worried') { // wide eyes with tiny pupils
    pen('ink'); eye((at) => round(at, ex - 1, ey - 1, ew + 2, eh + 2));
    pen('white'); eye((at) => round(at, ex, ey, ew, eh));
    pen('ink'); const pw = Math.max(1, Math.round(ew / 3)); eye((at) => dot(at(ex + Math.floor((ew - pw) / 2), pw), ey + Math.floor((eh - pw) / 2), pw, pw));
  } else if (mood === 'calm' || (D.one && mood === 'happy')) {
    if (D.sclera) { pen('ink'); eye((at) => round(at, ex - 1, ey - 1, ew + 2, eh + 2)); pen('white'); eye((at) => round(at, ex, ey, ew, eh)); const a = Math.ceil(ew * 0.6), b = Math.ceil(eh * 0.65); pen('ink'); eye((at) => round(at, ex + (D.one ? Math.floor((ew - a) / 2) : 0), ey + eh - b - (D.one ? 1 : 0), a, b)); }
    else { pen('ink'); eye((at) => round(at, ex, ey, ew, eh)); }
  } else {
    pen(D.pale ? 'gloss' : 'ink');
    const yy = ey + Math.floor(eh / 2), up = mood === 'happy';
    if (ew < 3) eye((at) => { dot(at(ex, ew), yy, ew); if (up) dot(at(ex + ew, 1), yy + 1); else dot(at(ex + ew, 1), yy); });
    else eye((at) => { // an arch when happy, a cup when asleep or blinking
      const a = up ? 0 : 1; dot(at(ex + 1, ew - 2), yy + a * thick, ew - 2, thick);
      dot(at(ex, 1), yy + (1 - a) * thick, 1, thick); dot(at(ex + ew - 1, 1), yy + (1 - a) * thick, 1, thick);
      if (thick > 1) { dot(at(ex - 1, 1), yy + (1 - a) * 2 + (up ? 1 : -1), 1, 2); dot(at(ex + ew, 1), yy + (1 - a) * 2 + (up ? 1 : -1), 1, 2); }
    });
  }
  if (D.pale) pen('ink');
  const [my, mw] = D.mouth, h = mw / 2;
  if (mood === 'happy') { const d = mw < 5 && eh < 3 ? 2 : Math.max(2, Math.round(mw * 0.6)); for (let j = 0; j < d; j++) { const t = j > d - 2 && mw > 2 ? (mw > 7 ? 2 : 1) : 0; dot(-h + t, my + j, mw - 2 * t); } if (d > 2) { pen('tongue'); dot(-h + (mw > 7 ? 2 : 1), my + d - 1 - (mw > 7 ? 1 : 0), mw - (mw > 7 ? 4 : 2), mw > 7 ? 2 : 1); } }
  else if (mood === 'worried') { if (mw < 4) dot(-1, my, 2, 1); else for (let i = 0; i < mw; i++) dot(-h + i, my + ((i >> (mw > 7 ? 1 : 0)) % 2), 1, mw > 7 ? 2 : 1); }
  else if (mood === 'sleep') dot(-1, my, 2, mw > 3 ? 2 : 1);
  else { const t = mw > 7 ? 2 : 1; if (mw < 4) dot(-h, my, mw); else { dot(-h, my, t, t); dot(h - t, my, t, t); dot(-h + t, my + t, mw - 2 * t, t); } }
  const lit = (mood === 'calm' || (D.one && mood === 'happy')) && eh > 2, tooth = D.teeth && mood !== 'worried' && mood !== 'sleep', fang = D.fang && mood !== 'sleep' && mood !== 'worried';
  if (lit || tooth || fang) {
    pen('white');
    if (lit && !D.sclera) for (const x of [ex, -ex - ew]) dot(x + (ew > 2 ? 1 : 0), ey + 1, ew > 4 ? 2 : 1, ew > 3 ? 2 : 1);
    if (lit && D.sclera && D.one) dot(-1, ey + 2, 1, 1);
    if (tooth) dot(-1, my + 1, 2, 3);
    if (fang) { dot(-h + 2, my + 4, 2, 2); dot(h - 4, my + 4, 2, 2); }
  }
  if (D.blush) { pen('blush'); const w = Math.max(2, Math.round(ew * 0.9)); for (const x of [ex + ew + (ew > 3 ? 1 : 0), -ex - ew - (ew > 3 ? 1 : 0) - w]) dot(x, ey + eh + (ew > 3 ? 0 : -1) + 1, w, Math.max(1, Math.round(w / 2))); }
  const o = -32 * px;
  return (s.faces[mood] = out.map(([c, m]) => [c, trace(m, n, n, o, o, px)]));
}

// squash: -0.3 (tall) to 0.3 (flat); rot: how far it has rolled, shown only as a gentle tilt; ring: a player's colour.
function drawJelly(g, C, kind, x, y, r, { squash = 0, rot = 0, t = 0, mood = 'calm', ring = null, face = true } = {}) {
  const s = spriteOf(kind), c = g.ctx, id = kind === 'stone' ? 3 : kind, k = r / s.R, ph = kind === 'stone' ? 0 : t * 1.9 + id * 1.7 + x * 0.05;
  if (mood === 'calm' && (ph + id * 0.9) % 6.4 < 0.22) mood = 'blink';
  const sq = squash + (kind === 'stone' ? 0 : Math.sin(ph) * 0.012), shake = mood === 'worried' ? Math.sin(t * 38 + id) * Math.min(0.8, r * 0.04) : 0;
  c.save();
  c.translate(x + shake, y); c.rotate(Math.sin(rot) * 0.24); c.scale(k * (1 + sq), k * (1 - sq));
  put(g, s.rim, C.ink);
  const col = (n) => (kind === 'stone' ? (n === 'body' ? C.stone : n === 'lo' ? C.stoneLo : n === 'hi' || n === 'gloss' ? C.stoneHi : C[n]) : n === 'body' || n === 'lo' || n === 'hi' || n === 'gloss' ? C[n][kind] : C[n]);
  for (const [n, p] of s.layers) put(g, p, col(n));
  if (face) for (const [n, p] of faceOf(s, mood)) put(g, p, col(n));
  c.restore();
  if (ring) g.ring(x + shake, y, r + 0.2, ring, Math.min(2.2, 1.3 + r * 0.02));
}

// ---------- droppers ----------
const HATS = [ // a propeller cap, a pointed hat, long bunny ears, a top hat
  ['...cccccddhhhhhh....', '.........dd.........', '........cccc........', '......chcccccc......', '......cccccccc......'],
  ['...........ccc......', '.........cccc.......', '........hcccc.......', '.......hccccccc.....', '....cccccccccccc....'],
  ['......cc....cc......', '.....chhc..chhc.....', '.....chhc..chhc.....', '......cc....cc......', '......cccccccc......'],
  ['.......cccccc.......', '.......chcccc.......', '.......cccccc.......', '.......dddddd.......', '....cccccccccccc....'],
];
const CLOUD = ['......ffffffff......', '..www.fdffffdf.www..', '.wwwwwfdffffdfwwwww.', 'wwwwwwwffddffwwwwwww', 'wwwwwwwwwwwwwwwwwwww', 'cwwwccwwwwwwccwwwwcc', '.cccccccccccccccccc.', '..cccc.cccccc.cccc..'];
const RIDERS = HATS.map((h) => [...h, ...CLOUD]), RIDER0B = ['.....hhhhddcccc.....', ...RIDERS[0].slice(1)];
const packs = new Map();
function rowsOf(rows) { // a sprite's shapes with a light and a dark line round it, in cells, foot at y 0
  let k = packs.get(rows);
  if (k) return k;
  const w = rows[0].length + 6, h = rows.length + 6, all = new Uint8Array(w * h), sets = new Map(), ox = -w / 2, oy = 3 - h;
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '.') return; const q = (j + 3) * w + i + 3; all[q] = 1; if (!sets.has(ch)) sets.set(ch, new Uint8Array(w * h)); sets.get(ch)[q] = 1; }));
  const a = grow(all, w, h), b = grow(a, w, h), T = (m) => trace(m, w, h, ox, oy, 1);
  packs.set(rows, (k = { all: T(all), line: T(a), halo: T(b), sets: [...sets].map(([ch, m]) => [ch, T(m)]) }));
  return k;
}
// i: seat 0 to 3; (x, y): middle of the cloud's underside; kind: held jelly (null = none); next: the one after;
// load: 0 to 1 while the new jelly grows in; lean: -1 to 1, sideways speed; mood: the held jelly's
// hint: the next one would fit and the held one doesn't, so it hops in its bubble (B swaps them)
function drawDropper(g, C, i, x, y, { kind = null, next = null, load = 1, lean = 0, t = 0, mood = 'happy', color, hint = false } = {}) {
  const c = g.ctx, col = color || C.P[['blue', 'red', 'green', 'yellow'][i % 4]], bob = Math.sin(t * 2.6 + i * 1.7) * 1.2, rows = i % 4 === 0 && Math.floor(t * 9) % 2 ? RIDER0B : RIDERS[i % 4], k = rowsOf(rows);
  const map = { c: col, h: mix(col, C.white, 0.55), w: mix(col, C.white, C.dark ? 0.72 : 0.5), f: mix(col, C.white, 0.9), d: C.ink };
  if (kind !== null) {
    const e = load < 1 ? 1 - (1 - load) ** 3 : 1, r = RADII[kind] * (0.25 + 0.75 * e) * (load > 0.6 && load < 1 ? 1 + Math.sin((load - 0.6) * 7.8) * 0.12 : 1);
    drawJelly(g, C, kind, x, y + r - 1 + bob, r, { t, mood, rot: lean * 0.6 });
  }
  c.save(); c.translate(x, y + bob); c.rotate(lean * 0.1); c.scale(2, 2);
  put(g, k.halo, C.dark ? C.white : C.ink); put(g, k.line, C.dark ? C.ink : C.white); if (!C.dark) put(g, k.all, C.ink);
  for (const [ch, s] of k.sets) put(g, s, map[ch]);
  c.restore();
  if (next !== null) { const bx = x + 27 + lean * 2, by = y - 17 + bob - (hint ? Math.abs(Math.sin(t * 7)) * 5 : 0); g.circle(bx, by, 8.5, C.ink); g.circle(bx, by, 7.3, hint ? C.gold : C.card); drawJelly(g, C, next, bx, by + 0.5, 3.6 + next * 0.75, { t }); }
}
// The dotted line that shows where a jelly will fall.
function drawAim(g, C, x, y0, y1, col, t = 0) {
  const c = g.ctx; c.fillStyle = C.dark ? col : mix(col, C.ink, 0.3); c.beginPath();
  for (let y = y0 + ((t * 22) % 11); y < y1; y += 11) c.rect(x - 1, y, 2, 4.5);
  g.alpha(0.6); c.fill(); g.alpha(1);
}

// ---------- bowls ----------
const L = 104, R = 536, RIM = 92, LINE = 101, FLOOR = 326; // sides, rim, overflow line and lowest floor
const arc = (cx, cy, r, a0, a1, n = 9) => Array.from({ length: n }, (_, k) => { const a = a0 + ((a1 - a0) * k) / (n - 1); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const floorOf = (f) => Array.from({ length: 45 }, (_, k) => { const x = L + ((R - L) * k) / 44; return [x, f(x)]; });
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const cup = (r, pegs = []) => ({ pegs, pts: [[L, RIM], ...arc(L + r, FLOOR - r, r, Math.PI, Math.PI / 2), ...arc(R - r, FLOOR - r, r, Math.PI / 2, 0), [R, RIM]] });
const wavy = (f) => ({ solid: true, pegs: [], pts: [[L, RIM], ...floorOf((x) => Math.min(f(x), FLOOR - 60 * (bump(x, L, 20) + bump(x, R, 20)))), [R, RIM]] });
// Inside edge of the glass, from the left rim down and round to the right rim; pegs are [x, y, radius].
const BOWLS = [
  { name: 'round', ...cup(84) },
  { name: 'vee', pegs: [], pts: [[L, RIM], [L, 214], [L + 6, 228], [L + 20, 240], [296, 320], [308, 325], [320, FLOOR], [332, 325], [344, 320], [R - 20, 240], [R - 6, 228], [R, 214], [R, RIM]] },
  { name: 'humps', ...wavy((x) => FLOOR - 48 * (bump(x, 236, 34) + bump(x, 404, 34))) },
  { name: 'pegs', ...cup(56, [[204, 230, 13], [320, 184, 13], [436, 230, 13]]) },
  { name: 'island', ...wavy((x) => FLOOR - 92 * bump(x, 320, 52)) },
];
const bowls = []; // the shapes of the glass, the same in every theme
function bowlShape(shape) {
  if (bowls[shape]) return bowls[shape];
  const B = BOWLS[shape], px = 2, x0 = L - 14, y0 = RIM - 8, w = (R - L + 28) / px, h = (346 - y0) / px, ins = new Uint8Array(w * h), P = B.pts;
  for (let i = 0; i < w; i++) { // the floor under each column (the sides never lean in)
    const x = x0 + (i + 0.5) * px;
    let f = -1;
    for (let n = 1; n < P.length; n++) { const [ax, ay] = P[n - 1], [bx, by] = P[n]; if (x > ax && x <= bx) f = Math.max(f, ay + ((by - ay) * (x - ax)) / (bx - ax)); }
    for (let j = (RIM - y0) / px; j < h; j++) if (y0 + (j + 0.5) * px < f) ins[j * w + i] = 1;
  }
  const under = new Uint8Array(w * h); // the glass under a hump
  if (B.solid) for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) * px; if (x > 150 && x < 490) for (let j = (150 - y0) / px; j < (330 - y0) / px; j++) if (!ins[j * w + i]) under[j * w + i] = 1; }
  const cut = (m) => { for (let j = 0; j < (RIM - y0) / px; j++) m.fill(0, j * w, (j + 1) * w); return m; }, g1 = cut(grow(ins, w, h)), g2 = cut(grow(g1, w, h)), g3 = cut(grow(g2, w, h)), g4 = grow(g3, w, h), T = (m) => trace(m, w, h, x0, y0, px);
  const lips = (d, c, y, hh) => pathOf([L - 12 + d, R - 2 + d].map((x) => [x, y, x + 14 - 2 * d, y, x + 14 - 2 * d, y + hh, x, y + hh]));
  return (bowls[shape] = { ins: T(ins), under: B.solid && T(under), edge: T(g1), wall: T(g3), rim: T(g4), lipInk: lips(-2, 0, RIM - 6, 10), lip: lips(0, 0, RIM - 4, 6), lipHi: lips(2, 0, RIM - 4, 2),
    glint: pathOf([[L + 8, 122, L + 14, 122, L + 14, 196, L + 8, 190], [L + 18, 122, L + 21, 122, L + 21, 160, L + 18, 158], [R - 12, 128, R - 8, 128, R - 8, 210, R - 12, 206]]) });
}
function bowlPic(C, shape) {
  const id = 'bowl' + shape;
  if (C[id]) return C[id];
  const pegs = picture((q) => { for (const [x, y, r] of BOWLS[shape].pegs) {
    const b = [x - r - 2, y - r - 2, x + r + 2, y + r + 2, 1.6], d = (u, v) => Math.hypot(u - x, v - y);
    q.f(...b, C.ink, (u, v) => d(u, v) <= r); q.f(...b, C.cloth2, (u, v) => d(u, v) <= r - 1.8);
    q.f(...b, C.cloth, (u, v) => d(u, v) <= r - 1.8 && Math.sin(Math.atan2(v - y, u - x) * 4 + d(u, v) * 0.3) > 0); q.r(x - r * 0.5, y - r * 0.6, 4, 3, C.white);
  } });
  return (C[id] = { ...bowlShape(shape), pegs });
}
// Behind the jellies. see: how solid the inside is (about 0.72 in a fever, so that the rainbow shines through).
function drawBowlBack(g, C, shape, { see = 1 } = {}) {
  const b = bowlPic(C, shape);
  g.rect(262, 330, 116, 8, C.ink); g.rect(264, 330, 112, 6, C.glassLo);
  if (b.under) put(g, b.under, mix(C.glassLo, C.inside, 0.35));
  put(g, b.rim, C.ink); put(g, b.wall, C.glass); put(g, b.edge, C.glassLo);
  if (see < 1) { g.alpha(1); put(g, b.ins, C.wall); g.alpha(see); }
  put(g, b.ins, C.inside); g.alpha(1);
  play(g, b.pegs);
}
// Over the jellies: glints and the two lips of the rim.
function drawBowlFront(g, C, shape) {
  const b = bowlPic(C, shape);
  g.alpha(C.dark ? 0.16 : 0.38); put(g, b.glint, C.white); g.alpha(1);
  put(g, b.lipInk, C.ink); put(g, b.lip, C.glass); put(g, b.lipHi, C.glassHi);
}
// The overflow line. left: seconds until it spills, or null while all is well.
function drawLine(g, C, t, left = null) {
  const c = g.ctx, hot = left !== null, on = !hot || Math.sin(t * 11) > -0.3;
  c.fillStyle = hot ? (on ? C.warn : mix(C.warn, C.inside, 0.55)) : mix(C.dark ? C.glassHi : C.glassLo, C.inside, 0.45); c.beginPath();
  for (let x = L + 4; x < R - 6; x += 14) c.rect(x, LINE - (hot ? 1.5 : 1), 8, hot ? 3 : 2);
  c.fill();
  if (!hot) return;
  const s = 13 + 2 * (left % 1);
  g.circle(320, LINE + 1, s + 3, C.ink); g.circle(320, LINE + 1, s + 1, C.white); g.circle(320, LINE + 1, s - 1.5, C.warn);
  g.text(String(Math.max(1, Math.ceil(left))), 320, LINE + 2, { size: 17, bold: true, align: 'center', base: 'middle', color: luma(C.warn) > 0.5 ? C.ink : C.white });
}

// ---------- table, gauge, cards ----------
function drawTable(g, C) {
  C.tbl = C.tbl || picture((q) => {
    q.r(0, 336, 640, 24, C.table); q.r(0, 336, 640, 2, C.tableHi); q.r(0, 334, 640, 2, C.ink);
    for (let x = 0; x < 640; x += 64) q.r(x + ((x >> 6) % 2) * 20, 341, 26, 1, C.tableLo);
    for (let x = 20; x < 640; x += 90) q.r(x, 355, 34, 1, C.tableLo);
  });
  play(g, C.tbl);
}
// The fever gauge: a glass tube on the table. f: 0 to 1; on: the fever is running (f is then the time left).
const STAR = ['....y....', '....y....', '...yyy...', 'yyywyyyyy', '.yyyyyyy.', '..yyyyy..', '..yyyyy..', '.yyy.yyy.', '.y.....y.'];
function drawFever(g, C, f, { on = false, t = 0, x = 190, y = 342, w = 244 } = {}) {
  g.rect(x - 3, y, w + 6, 13, C.ink); g.rect(x, y - 2, w, 17, C.ink); g.rect(x - 1, y + 2, w + 2, 9, C.inside); g.rect(x, y, w, 13, C.inside);
  const n = 24, sw = w / n, k = clamp(f, 0, 1) * n;
  for (let i = 0; i < k; i++) g.rect(x + i * sw, y, Math.min(1, k - i) * sw + 0.1, 13, C.rainbow[(Math.floor(i / 4) + (on ? Math.floor(t * 6) : 0)) % 6]);
  g.alpha(0.45); g.rect(x + 2, y + 2, w - 4, 2.5, C.white); g.alpha(1);
  const s = on ? 2.5 + Math.sin(t * 9) * 0.25 : 2;
  g.pix(STAR, x + w + 10, y + 6, s, { y: f >= 1 || on ? C.gold : C.dark ? C.stoneLo : C.stoneHi, w: C.white, outline: C.ink });
}
const card = (g, C, x, y, w, h) => { g.rect(x - 2, y, w + 4, h, C.ink); g.rect(x, y - 2, w, h + 4, C.ink); g.rect(x, y, w, h, C.cardRim); g.rect(x + 2, y + 2, w - 4, h - 4, C.card); };
// What this bowl asks for: { type: 'make', kind, n }, { type: 'stones', n } { type: 'bubbles', n, kind },
// { type: 'chain', kind, n } (chains up to x-kind) or { type: 'party' }. have: how many are done.
function drawGoal(g, C, goal, have = 0, { x = 8, y = 32, w = 80, h = 82, t = 0 } = {}) {
  card(g, C, x, y, w, h);
  const cx = x + w / 2, cy = y + 34, done = have >= goal.n, hop = done ? Math.abs(Math.sin(t * 5)) * 4 : 0;
  if (goal.type === 'stones') drawStone(g, C, cx, cy + 4 - hop, 21, { t, crack: done ? 2 : 0 });
  else if (goal.type === 'bubbles') drawBubble(g, C, cx, cy + 2 - hop, 22, goal.kind || 0, t);
  else if (goal.type === 'party') { g.pix(STAR, cx, cy + 12 + Math.sin(t * 7) * 3, 5.4, { y: C.rainbow[Math.floor(t * 6) % 6], w: C.white, outline: C.ink }); return; }
  else if (goal.type === 'chain') {
    for (const [d, k] of [[-25, 0], [-12, 2], [10, 4]]) drawJelly(g, C, k, cx + d, cy - 14 - hop, 5 + k * 1.6, { t, mood: 'happy' });
    g.text('x' + goal.kind, cx, cy + 14 - hop, { size: 25 + Math.sin(t * 5) * 1.5, bold: true, align: 'center', base: 'middle', color: C.fg });
  }
  else drawJelly(g, C, goal.kind, cx, cy + 3 - hop, Math.min(25, 15 + goal.kind * 1.3), { t, mood: done ? 'happy' : 'calm' });
  const n = goal.n, gap = Math.min(14, 66 / n);
  if (n > 5) g.text(Math.min(have, n) + '/' + n, cx, y + h - 13, { size: 15, bold: true, align: 'center', base: 'middle', color: C.fg });
  else for (let i = 0; i < n; i++) { const px = cx + (i - (n - 1) / 2) * gap, py = y + h - 13; g.circle(px, py, 5.4, C.ink); g.circle(px, py, 4, i < have ? C.gold : mix(C.card, C.dim, 0.3)); }
  if (done) g.pix(TICK, x + w - 12, y + 14, 2.4, { x: C.gold, outline: C.ink });
}
const TICK = ['......x', '.....xx', 'x...xx.', 'xx.xx..', '.xxx...', '..x....'];
// All ten kinds in order, two by two. Kinds above seen are shown as shadows.
function drawLadder(g, C, seen = 9, { x = 552, y = 32, w = 80, h = 158, t = 0 } = {}) {
  card(g, C, x, y, w, h);
  for (let k = 0; k < 10; k++) {
    const cx = x + (k % 2 ? w - 23 : 23), cy = y + h - 19 - Math.floor(k / 2) * 30, r = 8 + k * 0.5;
    if (k <= seen) drawJelly(g, C, k, cx, cy, r, { t });
    else {
      const s = sprites.get(k), col = mix(C.card, C.dim, 0.45); // (a plain disc for the first few frames, until warmUp has made it)
      if (s) { g.save(); g.translate(cx, cy); g.scale(r / s.R); put(g, s.rim, col); g.restore(); } else g.circle(cx, cy, r, col);
      g.text('?', cx, cy + 1, { size: 10, bold: true, align: 'center', base: 'middle', color: C.card });
    }
  }
}

// ---------- stones, bubbles, bursts ----------
function drawStone(g, C, x, y, r, { t = 0, crack = 0, rot = 0, awake = false } = {}) {
  drawJelly(g, C, 'stone', x, y, r, { rot, t, mood: awake ? 'worried' : 'sleep' });
  const k = r / 15;
  if (crack > 0) { g.line(x - 9 * k, y - 6 * k, x - 4 * k, y - 1 * k, C.ink, 1.6 * k); g.line(x - 4 * k, y - 1 * k, x - 7 * k, y + 5 * k, C.ink, 1.6 * k); }
  if (crack > 1) { g.line(x + 10 * k, y - 3 * k, x + 4 * k, y + 3 * k, C.ink, 1.6 * k); g.line(x + 4 * k, y + 3 * k, x + 8 * k, y + 9 * k, C.ink, 1.6 * k); }
  if (!awake) { const u = (t * 0.6 + x * 0.013) % 1; g.alpha(1 - u); g.text('z', x + r * 0.7 + u * 5, y - r * 0.9 - u * 9, { size: 8 + u * 3, bold: true, color: C.fg, base: 'middle' }); g.alpha(1); }
}
function drawBubble(g, C, x, y, r, kind, t = 0, crack = 0, hit = 9) {
  const w = Math.sin(t * 3 + x) * 0.4 + (hit < 0.6 ? Math.sin(hit * 30) * 3 * (1 - hit / 0.6) : 0); // it wobbles when a pop nudges it, and then hangs thin
  drawJelly(g, C, kind, x, y, r * 0.62, { t, mood: 'sleep' });
  g.alpha(0.12); g.circle(x, y, r, C.glassHi); g.alpha(1);
  if (crack) { for (let k = 0; k < 8; k++) { const a = k * 0.785 + t; g.circle(x + Math.cos(a) * (r + w), y + Math.sin(a) * (r + w), 2.4, C.ink); g.circle(x + Math.cos(a) * (r + w), y + Math.sin(a) * (r + w), 1.4, C.glassHi); } }
  else { g.ring(x, y, r + w, C.ink, 3); g.ring(x, y, r + w, C.glassHi, 1.6); }
  g.rect(x - r * 0.62, y - r * 0.6, 3.5, 3.5, C.white); g.rect(x - r * 0.74, y - r * 0.3, 2, 3, C.white);
}
// A pop where two jellies became one. f runs 0 to 1 in about 0.35 s; r is the new jelly's radius.
function drawPop(g, C, kind, x, y, r, f) {
  const c = g.ctx, e = 1 - (1 - f) ** 2, R1 = r * (0.7 + e * 0.75), s = Math.max(1.5, r * 0.17 * (1 - f)), a0 = kind * 0.7;
  if (f < 0.7) { g.ring(x, y, R1, C.white, Math.max(1, r * 0.16 * (1 - f / 0.7))); g.ring(x, y, R1 * 0.92, C.body[kind], Math.max(1, r * 0.12 * (1 - f))); }
  const bits = (n, d, z, col, off) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n; i++) { const a = off + (i / n) * 6.283, q = d * (0.9 + ((i * 7) % 5) * 0.07); c.rect(x + Math.cos(a) * q - z / 2, y + Math.sin(a) * q - z / 2 + f * f * r * 0.35, z, z); } c.fill(); };
  bits(9, R1 * 1.08, s * 1.7 + 1.6, C.ink, a0); bits(9, R1 * 1.08, s * 1.7, C.body[kind], a0); bits(6, R1 * 1.25, s, C.white, a0 + 0.3);
}
// The bowl is cleared: confetti pours from two paper cones. f: seconds since, for about 2.6 s.
const CONE = ['...aabb', '..aabba', '.aabbaa', 'aabbaa.', '.bbaa..', '..aa...'];
function drawConfetti(g, C, f, n = 150) {
  const c = g.ctx, out = f < 0.25 ? f / 0.25 : f > 2 ? Math.max(0, 1 - (f - 2) / 0.4) : 1;
  for (let k = 0; k < 6; k++) {
    c.fillStyle = C.rainbow[k]; c.beginPath();
    for (let i = k; i < n; i += 6) {
      const t = f - (i / n) * 1.3; if (t < 0) continue;
      const side = i & 1 ? 1 : -1, h = Math.sin(i * 12.9898) * 43758.5453, a = h - Math.floor(h), b = (a * 97) % 1, sp = 170 + 330 * a, up = 430 + 150 * b;
      const x = 320 - side * 300 + (side * sp * (1 - Math.exp(-1.5 * t))) / 1.1, y = 330 - (up * (1 - Math.exp(-2 * t))) / 1.15 + 62 * t * t, w = Math.abs(Math.sin(t * 9 + i)) * 5 + 1.5;
      if (y < 366) c.rect(x - w / 2, y, w, 5);
    }
    c.fill();
  }
  const m = { a: C.cloth, b: C.cloth2, outline: C.ink }, y = 334 + (1 - out) * 40;
  if (out > 0) { g.pix(CONE, 20, y, 5, m); g.pix(CONE, 620, y, 5, m, { flip: true }); }
}
function drawRibbon(g, C, text, x, y, f = 1) { // a banner that unrolls as f goes 0 to 1
  const w = (g.textWidth(text, 18, true) + 36) * clamp(f, 0, 1);
  for (const s of [-1, 1]) { g.poly([x + (s * w) / 2, y - 8, x + s * (w / 2 + 24), y - 4, x + s * (w / 2 + 14), y + 8, x + s * (w / 2 + 24), y + 20, x + (s * w) / 2, y + 18], C.ink); g.poly([x + (s * w) / 2, y - 5, x + s * (w / 2 + 18), y - 1, x + s * (w / 2 + 9), y + 8, x + s * (w / 2 + 18), y + 17, x + (s * w) / 2, y + 15], mix(C.cloth, C.ink, 0.35)); }
  g.rect(x - w / 2 - 2, y - 16, w + 4, 32, C.ink); g.rect(x - w / 2, y - 14, w, 28, C.cloth2); g.rect(x - w / 2, y - 11, w, 2, C.cloth); g.rect(x - w / 2, y + 9, w, 2, C.cloth);
  if (f >= 1) g.text(text, x, y + 0.5, { size: 18, bold: true, align: 'center', base: 'middle', color: C.ink });
}

// ---------- the shop behind ----------
const JAR = ['..nnnnnnnn..', '.nnnnnnnnnn.', '..gggggggg..', '.gwgggggggg.', '.gwggagggbg.', '.gwgcabgcag.', '.gabcacbabg.', '.gcabbcacbg.', '.gbcaacbacg.', '.gabcbacabg.', '..gggggggg..'];
const LOLLY = ['..aaaa..', '.abbbba.', 'abbaabba', 'abababba', 'abaabbba', 'abbbbbaa', '.aabbaa.', '..aaaa..', '...nn...', '...nn...', '...nn...', '...nn...', '...nn...', '...nn...'];
const GUM = ['...aaaaaa...', '..gggggggg..', '.ggbgcggagg.', 'ggcagbacgbgg', 'gabcabcabcag', 'gbcabacbacbg', '.gabcabcabg.', '..aaaaaaaa..', '...aannaa...', '...aannaa...', '..aaaaaaaa..', '.aaaaaaaaaa.'];
const CAKE = ['......r.......', '.....rrr......', '..wwwwwwwwww..', '.wwwwwwwwwwww.', '.wawwawwawwaw.', '.aaaaaaaaaaaa.', '.bbbbbbbbbbbb.', '.aaaaaaaaaaaa.', '.aaaaaaaaaaaa.', 'nnnnnnnnnnnnnn', '.....nnnn.....', '......nn......', '....nnnnnn....'];
const LOAF = ['..aaaaaaaaaaaa..', '.aabaabaabaabaa.', 'aabaabaabaabaaaa', 'aaaaaaaaaaaaaaaa', '.nnnnnnnnnnnnnn.', '.nnnnnnnnnnnnnn.'];
const BUN = ['....r.....', '...www....', '..wwwwww..', '.wwwawwww.', '.wwwwwwaw.', '.nbnbnbnb.', '..nbnbnb..', '..nbnbnb..'];
const CONE2 = ['...aaaa...', '..aawaaa..', '..awaaaa..', '.bbbbbbbb.', 'bbwbbbbbbb', 'bbbbbbbbbb', '.nnnnnnnn.', '.nonononn.', '..nonono..', '..onononn.', '...nono...', '...onon...', '....no....', '....on....'];
const SUNDAE = ['.....r.....', '....www....', '..aawwwbb..', '.aaaawbbbb.', '.aaaaabbbb.', 'ggggggggggg', '.gcccccccg.', '..gcccccg..', '...ggggg...', '.....g.....', '.....g.....', '...ggggg...'];
const SHAKE = ['......r..', '.....r...', '..wwwrw..', '.wwwwwww.', '.ggggggg.', '.gaaaaag.', '.gaaaaag.', '.gaaaaag.', '..gaaag..', '..gaaag..', '..gaaag..', '..ggggg..'];
const TENT = ['.........r.........', '.........rr........', '........aaa........', '.......abbba.......', '......aabbbaa......', '....aaabbbbbaaa....', '..aaaaabbbbbaaaaa..', 'aaaaaabbbbbbbaaaaaa', 'wawawawawawawawawaw', '.bbaaabbdddbbaaabb.', '.bbaaabdddddbaaabb.', '.bbaaabdddddbaaabb.', '.bbaaabdddddbaaabb.', '.bbaaabdddddbaaabb.'];
const BALLOON = ['..aaaa..', '.awaaaa.', 'awaaaaaa', 'aaaaaaaa', 'aaaaaaaa', '.aaaaaa.', '..aaaa..', '...aa...', '...n....', '....n...', '....n...', '...n....', '...n....', '....n...'];
function shopPic(C) {
  if (C.shop) return C.shop;
  const P = C.P, st = C.stage, pk = C.prop(P.pink, 0.62), or = C.prop(P.orange, 0.62), cy = C.prop(P.cyan, 0.66), vi = C.prop(P.purple, 0.5), cr = C.prop(P.orange, 0.88), nu = C.prop(P.orange, 0.36), wh = mix(C.white, C.wall, C.dark ? 0.35 : 0.1), ol = mix(C.ink, C.wall, C.dark ? 0.1 : 0.45), gl = mix(C.glass, C.wall, 0.3), dk = mix(C.ink, C.wall, 0.3);
  return (C.shop = picture((q) => {
    q.r(0, 0, 640, 360, C.wall);
    const shelf = (x, y, w) => { q.r(x - 2, y - 2, w + 4, 10, ol); q.r(x, y, w, 6, C.shelf); q.r(x, y + 4, w, 2, C.shelfLo); };
    const m = (a, b, c) => ({ a, b, c, n: nu, g: gl, w: wh, r: pk, o: mix(nu, cr, 0.4), d: dk, outline: ol });
    if (st === 0) { // sweet shop: striped paper, an awning, jars and lollies
      for (let x = 0; x < 640; x += 32) q.r(x, 22, 16, 316, C.wall2);
      for (let x = 0; x < 640; x += 40) q.f(x, 22, x + 40, 38, 2, (x / 40) % 2 ? mix(C.cloth, C.wall, 0.55) : mix(C.cloth2, C.wall, 0.6), (u, v) => v < 30 || Math.hypot(u - x - 20, (v - 30) * 2.4) < 20);
      shelf(0, 196, 92); shelf(0, 268, 92); shelf(548, 268, 92);
      q.s(JAR, [[24, 194]], 3, m(pk, or, cr)); q.s(JAR, [[66, 194]], 3, m(cy, vi, pk)); q.s(LOLLY, [[22, 266], [70, 266]], 3, m(pk, wh)); q.s(LOLLY, [[46, 266]], 3, m(cy, wh)); q.s(GUM, [[46, 334]], 4, m(pk, cy, or));
      q.s(JAR, [[572, 266]], 3, m(or, cy, vi)); q.s(JAR, [[616, 266]], 3, m(vi, pk, cr)); q.s(LOLLY, [[566, 334], [622, 334]], 3, m(vi, wh)); q.s(LOLLY, [[594, 334]], 3.4, m(or, wh));
    } else if (st === 1) { // bakery: bricks, an oven's glow, cakes and loaves
      for (let y = 22, j = 0; y < 336; y += 14, j++) for (let x = (j % 2) * -16; x < 640; x += 32) if ((x * 7 + j * 13) % 5 < 3) q.r(x + 1, y + 1, 30, 12, C.wall2);
      shelf(0, 196, 92); shelf(0, 268, 92); shelf(548, 268, 92);
      q.s(CAKE, [[46, 194]], 4, m(cr, pk)); q.s(BUN, [[20, 266], [72, 266]], 3.4, m(pk, cr)); q.s(BUN, [[46, 266]], 3.4, { ...m(cy, cr), w: pk }); q.s(LOAF, [[46, 334]], 4, m(or, cr));
      q.s(CAKE, [[594, 266]], 4, m(nu, cr)); q.s(LOAF, [[594, 334]], 4, m(or, cr)); q.s(BUN, [[594, 310]], 3.2, { ...m(vi, cr), w: vi });
    } else if (st === 2) { // ice cream parlour: tiles, cones, sundaes and shakes
      for (let y = 22, j = 0; y < 336; y += 20, j++) for (let x = (j % 2) * 20; x < 640; x += 40) q.r(x, y, 20, 20, C.wall2);
      shelf(0, 196, 92); shelf(0, 268, 92); shelf(548, 268, 92);
      q.s(SUNDAE, [[24, 194]], 3.4, m(pk, cr, vi)); q.s(SUNDAE, [[68, 194]], 3.4, m(cy, pk, or)); q.s(SHAKE, [[22, 266], [70, 266]], 3.4, m(pk)); q.s(SHAKE, [[46, 266]], 3.4, m(cr)); q.s(CONE2, [[26, 334], [68, 334]], 3.8, m(vi, cr));
      q.s(SHAKE, [[572, 266]], 3.4, m(vi)); q.s(SUNDAE, [[612, 266]], 3.4, m(or, vi, cy)); q.s(CONE2, [[572, 334], [616, 334]], 3.8, m(pk, cy));
    } else { // night fair: stars, bunting, balloons and tents
      const sky = C.dark ? mix(C.wall, C.ink, 0.35) : C.wall; q.r(0, 22, 640, 316, sky);
      for (let i = 0; i < 46; i++) q.r((i * 149) % 636, 40 + ((i * 83) % 230), i % 5 ? 2 : 3, i % 5 ? 2 : 3, mix(sky, C.dark ? C.white : P.purple, 0.35));
      q.f(0, 270, 640, 338, 4, C.wall2, (u, v) => v > 306 + Math.sin(u * 0.018) * 20 + Math.sin(u * 0.05) * 6);
      const flag = [pk, cy, or, vi]; for (let i = 0; i < 23; i++) { const x = i * 28 + 4, y = 25 + Math.sin(((i % 6) / 6 + 0.08) * Math.PI) * 8; q.r(x - 4, y - 2, 28, 2, ol); q.f(x, y, x + 20, y + 14, 2, flag[i % 4], (u, v) => Math.abs(u - x - 10) < 9 - (v - y) * 0.65); }
      q.s(BALLOON, [[22, 236]], 4, m(pk)); q.s(BALLOON, [[66, 256]], 4, m(cy)); q.s(BALLOON, [[46, 206]], 4, m(or)); q.s(TENT, [[46, 334]], 4.6, m(vi, cr));
      q.s(BALLOON, [[574, 256]], 4, m(or)); q.s(BALLOON, [[616, 262]], 4, m(vi)); q.s(TENT, [[594, 334]], 4.6, m(pk, cr));
    }
  }));
}
function drawBackdrop(g, C) { play(g, shopPic(C)); }
// The rainbow behind the bowl in a fever: slow rays and rising sparkles. a: 0 to 1, to fade it in and out.
function drawFeverBack(g, C, t, a = 1) {
  g.alpha(a); g.rect(0, 0, 640, 360, C.fever[0]);
  for (let i = 0; i < 18; i++) if (i % 6) { const b = t * 0.22 + (i / 18) * 6.2832; g.poly([320, 214, 320 + Math.cos(b) * 520, 214 + Math.sin(b) * 520, 320 + Math.cos(b + 0.352) * 520, 214 + Math.sin(b + 0.352) * 520], C.fever[i % 6]); }
  const c = g.ctx; c.fillStyle = C.white; c.beginPath();
  for (let i = 0; i < 26; i++) { const x = (i * 97 + 13) % 640, y = 338 - ((t * (26 + (i % 5) * 9) + i * 61) % 320), z = 2 + ((i + Math.floor(t * 5)) % 3); c.rect(x - z, y - 0.75, z * 2, 1.5); c.rect(x - 0.75, y - z, 1.5, z * 2); }
  c.fill(); g.alpha(1);
}

// ---------- the pile ----------
const CLOUD_Y = 54, XMIN = 125, XMAX = 505, MOVE = 270; // the droppers
const STEPS = 4, G = 1150, FALL = 560; // small steps a frame, gravity, top falling speed
const RELOAD = 0.65, HOLD = 1.1, GROW = 0.18, RING = 3, LINK = 0.8, SPOT = 20, AIM = 0.06, FEVER = 6, STONE_R = 15, STAR_R = 11;
const GX = 40, GY = 40, GC = 4, GW = 141, GH = 81; // the distance field: corner, cell size, size

// How far (x, y) is from the glass, and which way is in: built once for each bowl. rows: do only this many
// rows of it now (a bowl coming up is made a little every frame).
const fields = [];
function glass(shape, rows = GH) {
  const F = fields[shape] || (fields[shape] = { D: new Float32Array(GW * GH), NX: new Float32Array(GW * GH), NY: new Float32Array(GW * GH), done: 0, seg: Float64Array.from(BOWLS[shape].pts.slice(1).flatMap(([x, y], n) => { const [ax, ay] = BOWLS[shape].pts[n]; return [ax, ay, x - ax, y - ay, 1 / ((x - ax) ** 2 + (y - ay) ** 2)]; })) });
  const S = F.seg, m = S.length, end = Math.min(GH, F.done + rows);
  for (let j = F.done; j < end; j++) for (let i = 0; i < GW; i++) {
    const x = GX + i * GC, y = GY + j * GC;
    let bd = 1e9, bx = 0, by = -1, floor = x > L && x < R ? -1 : 0;
    for (let n = 0; n < m; n += 5) {
      const ax = S[n], ay = S[n + 1], ex = S[n + 2], ey = S[n + 3];
      if (x > ax && x <= ax + ex) floor = Math.max(floor, ay + (ey * (x - ax)) / ex);
      const wy = ((n === 0 || n === m - 5) && y < RIM ? RIM : y) - ay, wx = x - ax; // the sides go on up, unseen, above the rim
      let u = (wx * ex + wy * ey) * S[n + 4]; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = wx - ex * u, qy = wy - ey * u, d = qx * qx + qy * qy;
      if (d < bd) { bd = d; bx = qx; by = qy; }
    }
    const k = j * GW + i, d = Math.sqrt(bd), s = (y >= floor ? -1 : 1) / (d || 1);
    F.D[k] = y >= floor ? -d : d; F.NX[k] = bx * s; F.NY[k] = d ? by * s : -1;
  }
  F.done = end;
  return F;
}
const hit = { d: 0, nx: 0, ny: 0 };
function probe(F, x, y) {
  const u = clamp((x - GX) / GC, 0, GW - 1.001), v = clamp((y - GY) / GC, 0, GH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GW + i;
  const w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b, { D, NX, NY } = F;
  hit.d = D[k] * w0 + D[k + 1] * w1 + D[k + GW] * w2 + D[k + GW + 1] * w3;
  const nx = NX[k] * w0 + NX[k + 1] * w1 + NX[k + GW] * w2 + NX[k + GW + 1] * w3, ny = NY[k] * w0 + NY[k + 1] * w1 + NY[k + GW] * w2 + NY[k + GW + 1] * w3, l = Math.hypot(nx, ny);
  if (l > 0.05) { hit.nx = nx / l; hit.ny = ny / l; } else { hit.nx = 0; hit.ny = -1; }
  return hit;
}

// What each bowl asks for: [type, kind, how many, the bowl's shape]. chain: a chain up to x-kind; party: nothing
// at all, a long fever for everybody. After the last it goes on from LAP, one more of each.
const GOALS = [
  ['make', 6, 1, 0], ['stones', 0, 5, 1], ['make', 7, 1, 2], ['bubbles', 0, 7, 3], ['party', 0, 1, 0],
  ['make', 8, 1, 4], ['chain', 4, 3, 1], ['stones', 0, 7, 0], ['bubbles', 0, 9, 2], ['party', 0, 1, 4], ['make', 9, 1, 0],
  ['chain', 5, 3, 3], ['stones', 0, 8, 4], ['make', 8, 2, 1], ['party', 0, 1, 2], ['bubbles', 0, 9, 0], ['make', 9, 1, 1],
], LAP = 11, PARTY = 14;
const NAMES = ['PIP', 'KIT', 'PEEP', 'SPRIG', 'BURR', 'FLOP', 'HUMBUG', 'COLONEL', 'GRUMBO', 'MAJESTY'];
const TUNE = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997, 3.364]; // a chain climbs this scale
const pay = (k) => (k * (k + 1)) / 2; // points for popping two jellies into kind k
const sizeOf = (k) => (k === 'stone' ? STONE_R : k === 'star' ? STAR_R : RADII[k]);

const HEART = ['.aa.bb.', 'awaabbb', 'aaaabbb', '.aaabb.', '..aab..', '...a...'];

class JellyJumble extends Game {
  constructor(s) {
    super(s);
    this.levelLabel = this.versus ? '' : 'BOWL';
    if (this.versus) { this.showLives = false; for (const p of this.players) p.lives = Infinity; this.time = 90; }
    this.nextLife = 20000 * (1 + 0.4 * (this.n - 1)); this.lifeStep = this.nextLife * 1.25; this.seen = 3; this.warm = 0;
    this.pops = []; this.notes = []; this.hearts = []; this.ribbon = null; this.party = null; this.slide = 0; this.confetti = 9;
    this.fever = 0; this.gauge = 0; this.glow = 0;
    // (in versus nobody always starts in the middle, where there is more to match)
    const seats = this.players.map((p) => p.i);
    if (this.versus) for (let i = seats.length - 1; i > 0; i--) { const j = this.r.int(0, i), q = seats[i]; seats[i] = seats[j]; seats[j] = q; }
    this.players.forEach((p) => {
      p.x = p.home = this.spread(seats[p.i], 170, 470); p.y = CLOUD_Y; p.vx = 0; p.lean = 0; p.load = 1; p.armed = false; p.count = 0; p.aim = 0; p.call = null; p.want = 0; p.dropT = -9;
      p.starAt = 9 + this.r.int(0, 8);
    });
    this.newBowl(1);
    this.players.forEach((p, i) => { p.held = this.versus ? 1 : i % 3; p.next = this.hand(p); });
  }
  add(pts, p) {
    super.add(pts, p);
    if (this.versus) return;
    while (this.score >= this.nextLife) { this.nextLife += this.lifeStep; this.lifeStep += 10000; this.lives = Math.max(this.lives, Math.min(9, this.lives + 1)); this.sfx('extra'); this.flag('EXTRA LIFE', 1, 2); }
  }
  goalFor(level) {
    const len = GOALS.length, at = level <= len ? level - 1 : LAP + ((level - 1 - len) % (len - LAP)), lap = level <= len ? 0 : 1 + Math.floor((level - 1 - len) / (len - LAP));
    const [type, kind, n, shape] = GOALS[at], more = this.n - 1;
    const many = type === 'make' ? n * (1 + more * (kind > 8 ? 0.15 : kind > 7 ? 0.35 : 0.5)) : n + more * 1.2;
    return { type, kind, shape, n: type === 'party' ? 1 : clamp(Math.round(many) + (kind > 8 ? 0 : lap), 1, 9) };
  }
  newBowl(level) {
    this.level = level;
    const goal = this.goalFor(level), r = this.r;
    this.shape = this.versus ? r.int(0, 4) : goal.shape;
    this.goal = this.versus ? null : goal; this.have = 0;
    this.F = glass(this.shape);
    this.J = []; this.rain = []; this.pairs = []; this.over4 = 0; this.shown = null; this.close = false;
    this.bowlT = 0; this.scoop = this.scoopTime() * 0.8; this.party = null;
    for (const [x, y, q] of BOWLS[this.shape].pegs) this.J.push(this.body('peg', x, y, { r: q, R: q, pin: true }));
    if (goal.type === 'stones' && !this.versus) for (let k = 0; k < goal.n; k++) this.rain.push({ k: 'stone', x: 320 + (k - (goal.n - 1) / 2) * 48 + r.range(-8, 8), t: 1.5 + k * 0.12 });
    if (goal.type === 'bubbles' && !this.versus) {
      const at = [[262, 246], [378, 246], [158, 190], [482, 190], [320, 140], [240, 170], [400, 170], [320, 226], [320, 280]];
      for (let k = 0; k < goal.n; k++) this.J.push(this.body(k % 4, at[k][0], at[k][1], { r: 17, R: 17, pin: true, bubble: true }));
      goal.kind = 1;
    }
    if (goal.type === 'party' && !this.versus) { this.fever = PARTY; this.feverLeft = 0; this.beat = 1; this.keep = this.gauge; this.flag('JELLY PARTY!', 1.4, 3); this.sfx('power'); this.scoop = 3; }
    // the big ones are asked for: their smaller brothers are there already
    if (goal.type === 'make' && goal.kind > 7 && !this.versus) for (let k = goal.kind - 1; k > 6; k--) this.J.push(this.body(k, k === 8 ? 220 : 420, LINE + 62));
    // a first scoop, so there is something to match straight away
    const few = Math.min(36, 9 + 2 * (this.n - 1) + (this.versus ? 6 : Math.round(5 * (level - 1) * Math.min(1.2, this.diff.density))));
    for (let k = 0; k < few; k++) this.rain.push({ k: level > 2 && k % 6 === 5 ? 4 : r() < 0.4 ? 0 : r() < 0.55 ? 1 : r() < 0.6 ? 2 : 3, x: L + 34 + ((k * 0.618) % 1) * (R - L - 80) + r() * 12, t: 0.1 + (k % 18) * 0.05 + (k >= 18 ? 0.5 : 0) });
  }
  // Seconds between scoops: fewer with every bowl, and when a bowl takes long.
  scoopTime() { return (this.versus ? 20 : Math.max(3.95 - 0.13 * Math.min(12, this.level), 14 - 2.2 * this.level) * (1 - Math.min(0.45, this.bowlT / 160)) / this.diff.density) * (0.9 + 0.2 * this.r()); }
  body(k, x, y, more) {
    const R0 = more && more.R ? more.R : sizeOf(k);
    return { k, x, y, px: x, py: y, fx: x, fy: y, mx: 0, my: 0, vx: 0, vy: 0, r: R0, R: R0, wt: 1 / R0 ** 1.6, ax: x, ay: y, still: 0, sleep: false, touch: false, age: 0, ready: 0, near: 0, by: null, ring: 0, rot: this.r.range(-0.8, 0.8), sq: 0, sa: 0, glad: 0, crack: 0, link: 0, linkT: -1, hand: false, fresh: 0, pin: false, bubble: false, gone: false, ...more };
  }
  // The next jelly for a player: one of the four smallest, often one that fits something on top of the pile.
  hand(p) {
    // (versus: whoever is well behind the leader finds kinder jellies in the cloud, and more stars)
    const late = this.versus && p.score < 0.8 * Math.max(...this.players.map((q) => q.score));
    if (++p.count >= p.starAt) { p.starAt = p.count + (late ? 7 : 20) + this.r.int(0, 5); return 'star'; }
    if (late && p.starAt - p.count > 9) p.starAt = p.count + 9;
    if (this.goal && this.bowlT > 50 && p.starAt - p.count > 7 * this.n && p.starAt < 1e8) p.starAt = p.count + 7 * this.n; // a bowl that drags on gets more stars
    const r = this.r;
    if (r() < (late ? 0.75 : 0.45)) {
      const top = this.J.filter((b) => b.k < 4 && !b.bubble && b.ready <= 0 && this.land(b.x, b.R).b === b);
      if (top.length) return r.pick(top).k;
    }
    const u = r(); return u < 0.3 ? 0 : u < 0.6 ? 1 : u < 0.85 ? 2 : 3;
  }
  // Does something at the top of the pile match kind k?
  twin(k) { return k === 'star' || this.J.some((b) => b.k === k && !b.bubble && this.land(b.x, b.r).b === b); }
  // Where a jelly of radius r let go above x comes down first, and on what (b: null is the glass).
  land(x, r) {
    let y = LINE - 20, b = null, top = 1e9;
    for (let n = 0; n < 24; n++) { const d = probe(this.F, x, y).d; if (d <= r + 0.3) break; y += Math.max(1, d - r); }
    for (const q of this.J) {
      const s = r + q.r, dx = Math.abs(q.x - x);
      if (dx >= s) continue;
      const at = q.y - Math.sqrt(s * s - dx * dx);
      if (at < y && at < top && q.y > CLOUD_Y + 10) { top = at; b = q; }
    }
    return { y: Math.min(y, top), b };
  }
  // A banner, along the table where it hides nothing; only when the play has stopped does it hang in the middle.
  flag(text, t = 1, rank = 1, y = 345) { if (this.ribbon && this.ribbon.rank > rank && this.ribbon.t > 0) return; this.ribbon = { text, t, age: 0, rank, y }; }
  note(text, x, y, color, size = 10) { if (this.notes.length > 9) this.notes.shift(); this.notes.push({ text, x: clamp(x, 124, 516), y: clamp(y, 40, 310), t: 0.8, color, size }); }

  // ---------- play ----------
  update(dt) {
    if (this.confetti < 3) this.confetti += dt;
    if (this.ribbon) { this.ribbon.t -= dt; this.ribbon.age += dt; if (this.ribbon.t <= 0) this.ribbon = null; }
    for (const q of this.pops) q.f += dt / 0.35;
    for (const q of this.notes) { q.t -= dt; q.y -= 22 * dt; }
    for (const q of this.hearts) q.t += dt;
    if (this.hearts.length && this.hearts[0].t > 1) this.hearts.shift();
    if (this.call && (this.call.t -= dt) <= 0) this.call = null;
    if (this.pops.length && this.pops[0].f >= 1) this.pops = this.pops.filter((q) => q.f < 1);
    if (this.notes.length && this.notes[0].t <= 0) this.notes = this.notes.filter((q) => q.t > 0);
    if (this.over) return;
    if (this.slide > 0) this.slide = Math.max(0, this.slide - dt);
    for (const p of this.players) if (!p.out) this.steer(p, dt);
    this.glow = clamp(this.glow + (this.fever > 0 ? dt / 0.3 : -dt / 0.5), 0, 1);
    if (this.party) { this.pour(dt); return; }
    this.shower(dt);
    this.move(dt);
    this.meet(dt);
    this.heat(dt);
    this.brim(dt);
    this.musicRate = this.fever > 0 ? 1.22 : this.over4 > 1 || (this.versus && this.time < 15) ? 1.12 : 1;
    if (this.versus) {
      const was = Math.ceil(this.time);
      this.time -= dt;
      const t = Math.max(0, Math.ceil(this.time));
      if (t !== was && t === 15) { this.sfx('power'); this.flag('DOUBLE POINTS!', 1.3, 3); }
      if (t !== was && t <= 5 && t > 0) this.sfx('tick');
      this.extra = (t <= 15 ? 'x2  ' : '') + 'TIME ' + t;
      if (this.time <= 0) { this.confetti = 0; this.end(true); }
    } else {
      this.extra = this.fever > 0 ? 'FEVER x2' : '';
      if (this.have >= this.goal.n && this.t > this.goalT + 0.35) this.finish();
    }
  }
  steer(p, dt) {
    const i = p.input, want = clamp(i.x || 0, -1, 1) * MOVE;
    p.vx += (want - p.vx) * Math.min(1, dt * 14);
    p.x = clamp(p.x + p.vx * dt, XMIN, XMAX);
    if (p.x === XMIN || p.x === XMAX) p.vx = 0;
    p.lean += (p.vx / MOVE - p.lean) * Math.min(1, dt * 10);
    p.y = CLOUD_Y;
    if (!i.a || i.ap) p.armed = true; // (the press that started the game doesn't drop a jelly)
    if (p.call && (p.call.t -= dt) <= 0) p.call = null;
    if (p.joy > 0) p.joy -= dt;
    // (a press a little too early is remembered: it drops the moment the new jelly is ready)
    if (i.ap && p.armed) p.want = this.t + 0.45;
    if (p.load < 1) { p.load = Math.min(1, p.load + (dt / RELOAD) * (this.fever > 0 ? 1.7 : 1)); if (p.load === 1) p.hint = !this.twin(p.held) && this.twin(p.next); return; }
    if (this.party || this.slide > 0.15) return;
    if (i.bp) { const h = p.held; p.held = p.next; p.next = h; p.load = 0.75; if (!p.bot) this.sfx('blip', 1.2); return; }
    if ((p.want > this.t || i.a && this.t > p.dropT + (this.fever > 0 ? 0.55 : HOLD)) && p.armed) this.drop(p);
  }
  drop(p) {
    const k = p.held, r = sizeOf(k), b = this.body(k, p.x, CLOUD_Y + r - 1, { by: p, ring: this.t + RING, hand: true, fresh: k === 'star' ? 0 : AIM, vx: p.vx * 0.12, vy: 60 });
    this.J.push(b);
    p.held = p.next; p.next = this.hand(p); p.load = 0; p.want = 0; p.dropT = this.t;
    this.sfx('bounce', p.bot ? 0.62 : 0.75 - (k === 'star' ? 0 : k * 0.05));
  }
  // The shop's own scoop of small jellies, now and then: they peek over the top first, then tumble in.
  shower(dt) {
    this.bowlT += dt;
    if ((this.scoop -= dt) <= 0) {
      this.scoop = this.scoopTime();
      const n = this.versus ? 6 : Math.min(14 + this.n, Math.round((3 + this.level + (this.n - 1) * 1.3) * (0.5 + 0.5 * this.diff.density))), w = Math.min(R - L - 60, n * 46), x0 = this.r.range(L + 30, R - 30 - w);
      // (stones among them, from the third bowl on: nothing pops them but a pop beside them)
      for (let j = 0; j < n; j++) this.rain.push({ k: this.versus ? this.r.int(0, 2) : this.level > 2 && j % 3 === 1 && !this.goalStones() ? 'stone' : this.r.int(0, clamp(this.level, 2, 5)), x: x0 + (w * (j + 0.3 + 0.4 * this.r())) / n, t: 0.7 + (j % 3) * 0.16, all: 0.7 + (j % 3) * 0.16 });
      this.sfx('hop');
    }
    if (!this.rain.length || this.slide > 0) return;
    for (const q of this.rain) {
      if ((q.t -= dt) > 0) continue;
      const y = q.all ? 34 : CLOUD_Y + 20, r = sizeOf(q.k);
      // (waits for the one before it to fall out of the way: they would throw each other up into the air)
      if (this.J.some((b) => Math.hypot(b.x - q.x, b.y - y) < b.r + r - 4)) q.t = 0.03; else this.J.push(this.body(q.k, q.x, y, { vy: 40 }));
    }
    this.rain = this.rain.filter((q) => q.t > 0);
  }
  goalStones() { return this.goal.type === 'stones'; }
  wake(b) { if (b.sleep) { b.sleep = false; b.ax = b.x; b.ay = b.y; } b.still = 0; }
  // Everything near a spot wakes; push sends it a little away, wob makes it wobble.
  stir(x, y, d, push = 0, wob = 0) {
    for (const b of this.J) {
      if (b.pin) continue;
      const dx = b.x - x, dy = b.y - y, l = Math.hypot(dx, dy);
      if (l > d + b.r) continue;
      this.wake(b);
      if (push && l > 0.1) { const f = push * (b.r > 30 ? 0.4 : 1); b.vx += (dx / l) * f; b.vy += (dy / l) * f; }
      if (wob && this.t - b.sq > 0.25) { b.sq = this.t; b.sa = wob; }
    }
  }
  move(dt) {
    const J = this.J, h = dt / STEPS, F = this.F, pairs = this.pairs, hot = this.fever > 0;
    for (const b of J) {
      b.age += dt;
      if (b.ready > 0) b.ready -= dt;
      if (b.glad > 0) b.glad -= dt;
      if (b.r < b.R) { b.r = Math.min(b.R, b.r + (b.R * 0.4 * dt) / GROW); this.wake(b); }
      b.was = b.vy; b.fx = b.x; b.fy = b.y;
    }
    // which jellies could touch this frame, the lowest first: pushes then travel up the pile in one go
    let m = 0;
    for (let i = 1; i < J.length; i++) {
      const a = J[i];
      for (let j = 0; j < i; j++) {
        const b = J[j];
        if ((a.sleep || a.pin) && (b.sleep || b.pin)) { if (a.k !== b.k || a.pin && b.pin) continue; }
        const s = a.r + b.r + (a.k === b.k ? (hot ? 46 : 21) : 12), dx = a.x - b.x, dy = a.y - b.y;
        if (dx > s || dx < -s || dy > s || dy < -s || dx * dx + dy * dy > s * s) continue;
        const q = pairs[m] || (pairs[m] = { a: null, b: null, y: 0, met: false });
        q.a = a; q.b = b; q.met = false; q.y = Math.max(a.y, b.y); m++;
      }
    }
    pairs.length = m;
    pairs.sort((p, q) => q.y - p.y);
    // two of a kind close together lean toward each other (from further away in a fever)
    for (const { a, b } of pairs) {
      if (a.k !== b.k || a.k === 'stone' || a.k === 'peg' || a.k === 'star' || a.ready > 0 || b.ready > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = d - a.r - b.r;
      // (one just made looks for its next twin a little further off, and the big ones never stay a hair apart)
      if (gap > (hot ? 46 : Math.max(5, a.k > 4 ? 16 : 0, a.age < 0.7 && a.born || b.age < 0.7 && b.born ? 20 : 0))) continue;
      this.wake(a); this.wake(b);
      const f = (hot ? 620 : 300) * dt / d;
      if (!a.pin) { a.vx += dx * f; a.vy += dy * f; }
      if (!b.pin) { b.vx -= dx * f; b.vy -= dy * f; }
    }
    for (let n = 0; n < STEPS; n++) {
      for (const b of J) {
        if (b.sleep || b.pin) continue;
        b.vy = Math.min(FALL, b.vy + G * h);
        b.px = b.x; b.py = b.y; b.x += b.vx * h; b.y += b.vy * h; b.touch = false;
      }
      for (let it = 0; it < 2; it++) {
        for (let k = 0; k < m; k++) {
          const { a, b } = pairs[k], dx = a.x - b.x, dy = a.y - b.y, s = a.r + b.r, d2 = dx * dx + dy * dy;
          if (d2 >= s * s) continue;
          const wa = a.sleep || a.pin ? 0 : a.wt, wb = b.sleep || b.pin ? 0 : b.wt;
          a.touch = b.touch = pairs[k].met = true;
          if (!wa && !wb) continue;
          const d = Math.sqrt(d2) || 0.01, c = s - d, f = c / (d * (wa + wb));
          a.x += dx * f * wa; a.y += dy * f * wa; b.x -= dx * f * wb; b.y -= dy * f * wb;
          if (c > 0.7) { if (a.sleep) this.wake(a); if (b.sleep) this.wake(b); }
        }
        for (const b of J) {
          if (b.sleep || b.pin) continue;
          const g = probe(F, b.x, b.y);
          if (g.d < b.r) { b.x += g.nx * (b.r - g.d); b.y += g.ny * (b.r - g.d); b.touch = true; }
        }
      }
      for (const b of J) {
        if (b.sleep || b.pin) continue;
        b.vx = clamp((b.x - b.px) / h, -260, 260); b.vy = clamp((b.y - b.py) / h, -190, FALL);
        // touching jellies are sticky: they lose speed, and more of it when they hardly move
        const slow = Math.abs(b.vx) + Math.abs(b.vy) < 9, k = b.touch ? 1 - (slow ? 16 : 3.2) * h : 1 - 0.4 * h;
        b.vx *= k; b.vy *= k;
      }
    }
    for (const b of J) {
      if (b.sleep || b.pin) continue;
      // a small jelly squeezed between bigger ones would tremble: there and back again counts for half
      let mx = b.x - b.fx, my = b.y - b.fy;
      if (b.touch && mx * b.mx + my * b.my < 0 && mx * mx + my * my < 2) { b.x -= mx * 0.6; b.y -= my * 0.6; b.vx *= 0.4; b.vy *= 0.4; mx *= 0.4; my *= 0.4; }
      b.mx = mx; b.my = my;
      b.rot += (b.vx * dt) / b.R;
      if (b.touch && b.was > 130 && b.vy < b.was * 0.5 && this.t - b.sq > 0.2) { b.sq = this.t; b.sa = clamp(b.was / 2600, 0.06, 0.2); if (b.was > 260 && b.R > 28) this.sfx('smallboom'); }
      const dx = b.x - b.ax, dy = b.y - b.ay;
      if (dx * dx + dy * dy > 1.2) { b.ax = b.x; b.ay = b.y; b.still = 0; b.moved = true; }
      else if ((b.still += dt) > 0.45 && b.touch && b.r >= b.R) { b.sleep = true; b.vx = b.vy = 0; }
    }
    // whoever leaned on a jelly that moved off has to look for a new hold
    for (const { a, b } of pairs) if (a.moved !== b.moved) { const s = a.moved ? b : a; if (s.sleep && !s.pin && Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + 2.5) this.wake(s); }
    for (const b of J) b.moved = false;
  }
  // Two of a kind that touch, near enough, become the next kind; a star lifts whatever it touches by one.
  meet(dt) {
    let any = false;
    for (const { a, b, met } of this.pairs) {
      if (a.gone || b.gone) continue;
      const star = a.k === 'star' ? a : b.k === 'star' ? b : null, o = star === a ? b : a;
      if (star ? typeof o.k !== 'number' || o.bubble : a.k !== b.k || typeof a.k !== 'number' || (a.bubble && b.bubble)) continue;
      if (a.ready > 0 || b.ready > 0) continue;
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
      if (gap > 5.5 && !met) continue;
      a.near += dt; b.near += dt;
      if (!met && gap > 2 + Math.min(4, Math.min(a.near, b.near) * 5)) continue;
      any = true;
      if (a.bubble || b.bubble) { if (this.bowlT < 2.6) continue; this.free(a.bubble ? a : b, a.by || b.by); continue; }
      if (star) this.lift(star, o); else this.merge(a, b);
    }
    for (const b of this.J) {
      if (b.near > 0) b.near = Math.max(0, b.near - dt * 0.4);
      if (b.fresh > 0 && b.touch && !b.gone && (b.fresh -= dt) <= 0) b.by.aim = Math.max(0, b.by.aim - 1); // landed, but not on its twin
    }
    if (any) this.J = this.J.filter((b) => !b.gone);
  }
  // Whose pop is it? The one who dropped last of the two, while the ring shows, or else whoever dropped just now.
  owner(a, b) {
    const A = a.ring > this.t ? a : null, B = b.ring > this.t ? b : null;
    if (A || B) return (A && B ? (A.ring > B.ring ? A : B) : A || B).by;
    let who = null, t = 2;
    for (const p of this.players) if (this.t - p.dropT < t) { t = this.t - p.dropT; who = p; }
    return who || a.by || b.by;
  }
  // What a pop is worth: x1, and one more for every step of a chain reaction (something just made pops again).
  // A jelly dropped right on its twin is "spot on": points on top, more for several in a row, and a rising note.
  worth(a, b) {
    this.spot = 0;
    for (const q of [a, b]) if (q.fresh > 0) {
      const n = (q.by.aim = Math.min(5, q.by.aim + 1));
      this.spot += SPOT * n; this.burst(q.x, q.y + q.r, this.pal.yellow, 3 + n * 2, 80 + n * 12);
      if (n > 1 && !q.by.bot) this.sfx('pick', 0.8 * TUNE[n]);
    }
    return Math.min(9, Math.max(1, a.linkT > this.t ? a.link + 1 : 0, b.linkT > this.t ? b.link + 1 : 0));
  }
  merge(a, b) {
    const p = this.owner(a, b), team = !this.versus && a.hand && b.hand && a.by !== b.by && a.ring > this.t && b.ring > this.t, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, m = this.worth(a, b);
    a.gone = b.gone = true;
    this.stir(a.x, a.y, a.r + 4); this.stir(b.x, b.y, b.r + 4); // whatever leaned on them has to find a new hold
    if (a.k === 9) { // two of the biggest: a party
      this.gain(120, p, x, y, 1); this.confetti = 0; this.shake = 0.3; this.sfx('win'); this.flag('MAJESTIC!', 1.6, 4);
      for (let k = 0; k < 3; k++) this.pops.push({ k: 9 - k * 3, x, y, r: 60 + k * 24, f: -k * 0.2 });
      this.stir(x, y, 150, 120, 0.15); this.gauge = 1;
      return;
    }
    this.make(a.k + 1, x, y, (a.vx + b.vx) / 2, (a.vy + b.vy) / 2, p, m, team && [a.by, b.by]);
  }
  lift(star, o) {
    const p = star.by || this.owner(star, o);
    star.gone = true;
    this.burst(star.x, star.y, this.pal.yellow, 10, 110); this.sfx('coin');
    if (o.k === 9) { this.gain(40, p, o.x, o.y, 1); return; }
    o.gone = true;
    this.make(o.k + 1, o.x, o.y, o.vx, o.vy, p, o.linkT > this.t ? Math.min(9, o.link + 1) : 1);
  }
  gain(pts, p, x, y, mult, extra = 0) {
    const m = mult * (this.fever > 0 ? 2 : 1) * (this.versus && this.time <= 15 ? 2 : 1), all = Math.round(pts * m + extra);
    this.add(all, p);
    if (all > 5) this.note('+' + all, x, y - 8, p && this.n > 1 ? p.color : this.pal.yellow, 10 + (all > 99 ? 4 : all > 30 ? 2 : 0));
  }
  make(k, x, y, vx, vy, p, mult = 1, team = null) {
    const R0 = RADII[k];
    // it pops out small and grows, and can pop again a moment later: a chain is seen one step at a time
    const b = this.body(k, x, y, { r: R0 * 0.6, ready: 0.16, vx: vx * 0.5, vy: Math.min(0, vy * 0.3) - 25, by: p, ring: p && this.versus ? this.t + RING : 0, glad: 0.7, born: this.t, link: mult, linkT: this.t + LINK });
    this.J.push(b);
    this.pops.push({ k, x, y, r: R0, f: 0 });
    this.stir(x, y, R0 + 14, 26, 0.09);
    this.gain(pay(k), p, x, y - R0 * 0.5, mult, (this.spot || 0) + (team ? 10 : 0));
    const aimed = this.spot > 0; this.spot = 0;
    this.sfx('pop', TUNE[mult - 1] * (k > 6 ? 0.6 : k > 4 ? 0.8 : 1));
    if (k >= 6) { this.shake = Math.max(this.shake, 0.08 + (k - 6) * 0.05); this.sfx('boom'); }
    if (mult > 2) { // the xN that climbs with a chain
      for (const q of this.players) if (q.call && q !== p && q.call.m <= mult && Math.abs(q.call.x - x) < 60 && Math.abs(q.call.y - y) < 80) q.call = null; // (one number in one place)
      (p || this).call = { m: mult, x: clamp(x, 140, 500), y: clamp(y - R0 - 14, 112, 300), t: 0.75 + mult * 0.06, at: this.t };
      if (mult > 3) { this.sfx('pick', TUNE[mult - 1]); for (let n = 0; n < 3; n++) this.burst(x, y, this.C().rainbow[(mult + n * 2) % 6], 3 + mult, 110 + 14 * mult); this.shake = Math.max(this.shake, 0.05 + 0.02 * mult); }
      if (mult > 5) { if (p) p.joy = 1; this.flag(['SUPER', 'MEGA', 'GIANT', 'MAGIC'][mult - 6] + ' CHAIN!', 1.1, 2); }
    }
    if (k >= 5 && k > this.seen) { this.confetti = k >= 7 ? 0 : this.confetti; this.flag('NEW! ' + NAMES[k], 1.2, 2); this.sfx('extra'); }
    if (team) { // two friends' jellies meet: both riders cheer
      this.sfx('extra', 1.2); this.hearts.push({ x, y: y - R0, t: 0, a: team[0], b: team[1] });
      for (const q of team) { q.joy = 0.9; this.burst(x, y, q.color, 9, 130); this.burst(q.x, q.y - 14, q.color, 5, 70); }
    }
    this.seen = Math.max(this.seen, k);
    if (this.fever > 0) { if (this.feverLeft > 0) { const e = Math.min(0.45, this.feverLeft, FEVER - this.fever); this.fever += e; this.feverLeft -= e; } }
    else this.gauge = Math.min(1, this.gauge + (0.007 + 0.006 * (mult - 1) + (aimed ? 0.008 : 0) + (team ? 0.03 : 0)) / (1 + 0.55 * (this.n - 1)));
    if (this.goal) {
      if (this.goal.type === 'make' && k === this.goal.kind || this.goal.type === 'chain' && mult >= this.goal.kind && this.bowlT > 2.6) this.reach(x, y);
      this.nudge(x, y, R0, p);
    }
  }
  // Something was made beside a sleeping stone or a bubble: two such pops wake a stone or free a bubble
  // (three for a stone where the bowl asks for stones).
  nudge(x, y, d, p) {
    for (const b of this.J) {
      if (b.gone || b.age < 0.3 && b.k === 'stone' || !(b.k === 'stone' || b.bubble) || Math.hypot(b.x - x, b.y - y) > d + b.r + (b.bubble ? 7 : 11)) continue;
      b.sq = this.t; b.sa = 0.16;
      if (this.bowlT < 2.6) continue; // (the first scoop does no work for anybody)
      if (++b.crack < (this.goalStones() ? 3 : 2)) { this.sfx(b.bubble ? 'splash' : 'hit', 1.3); this.burst(b.x, b.y, b.bubble ? this.C().glassHi : this.C().stoneHi, 7, 70); continue; }
      if (b.bubble) { this.free(b, p); continue; }
      b.gone = true; this.wash(b, p, this.goalStones());
    }
    this.J = this.J.filter((b) => !b.gone);
  }
  wash(b, p, counts) { this.pops.push({ k: 3, x: b.x, y: b.y, r: 22, f: 0 }); this.burst(b.x, b.y, this.C().stone, 14, 120); this.sfx('smallboom'); this.gain(15, p, b.x, b.y, 1); this.stir(b.x, b.y, 34, 20, 0.08); if (counts) this.reach(b.x, b.y); }
  free(b, p) { // the jelly inside a bubble wakes up and falls out
    this.stir(b.x, b.y, b.r + 4);
    b.bubble = false; b.pin = false; b.R = RADII[b.k]; b.r = b.R * 0.8; b.wt = 1 / b.R ** 1.6; b.ready = 0.2; b.glad = 1; b.by = p; b.age = 0;
    this.pops.push({ k: 9, x: b.x, y: b.y, r: 17, f: 0 }); this.sfx('splash'); this.gain(10, p, b.x, b.y, 1); this.wake(b); this.reach(b.x, b.y);
  }
  reach(x, y) { if (this.have < this.goal.n) { this.have++; this.goalT = this.t; if (this.have < this.goal.n) this.sfx('power'); this.burst(x, y, this.pal.yellow, 12, 130); } }
  // The fever: every pop fills the gauge; a full one brings a few seconds of rainbow time.
  heat(dt) {
    if (this.fever > 0) {
      this.fever -= dt;
      if ((this.beat = (this.beat || 0) - dt) <= 0) { // the bowl is rocked softly
        this.beat = 0.75; this.rock = this.t;
        const s = this.r.sign();
        for (const b of this.J) if (!b.pin) { this.wake(b); b.vx += s * this.r.range(10, 34); b.vy -= this.r.range(10, 40); }
      }
      if (this.fever <= 0) {
        this.fever = 0; this.gauge = this.keep || 0; this.keep = 0; this.sfx('back');
        if (this.goal && this.goal.type === 'party') this.reach(320, 200);
      }
    } else if (this.gauge >= 1) {
      this.fever = FEVER; this.feverLeft = 3; this.beat = 0;
      for (const b of this.J) { if (b.k === 'stone' && !this.goalStones() && b.crack < 1) { b.crack = 1; b.sq = this.t; b.sa = 0.16; } if (!b.pin) b.vy -= 90; }
      for (let k = 0; k < 6; k++) this.burst(L + 36 + k * 72, LINE + 40, this.C().rainbow[k], 8, 170);
      for (const p of this.players) p.joy = 1.2;
      this.sfx('power'); this.flag('JELLY FEVER!', 1.2, 3);
    }
  }
  // Too full: a count shows over the line, and then the top layer pops away.
  brim(dt) {
    if (this.goal && this.have >= this.goal.n) return; // (won: nothing spills any more)
    const wait = this.diff.assist ? 6 : this.versus ? 2.5 : 3.6;
    let high = false;
    const top = this.fever > 0 ? LINE - 34 : LINE - 1; // (a fever forgives a heap over the line, but not one up to the clouds)
    for (const b of this.J) if (!b.pin && b.y - b.r < top && b.age > 1.2 && b.touch && Math.abs(b.vy) < 60) { high = true; break; }
    this.over4 = high ? this.over4 + dt : Math.max(0, this.over4 - dt * 2.5);
    const left = this.over4 > 0.6 ? Math.max(0, wait + 0.6 - this.over4) : null, n = left === null ? null : Math.ceil(left);
    if (n !== null && n < 3 && high) this.close = true;
    else if (left === null && this.close) { this.close = false; if (!this.versus) { this.add(25); this.flag('PHEW!', 0.8, 1); this.sfx('coin'); } } // saved at the last moment
    if (n !== null && n !== this.shown && high) this.sfx(n < 3 ? 'warn' : 'tick');
    this.shown = n; this.left = left;
    if (this.over4 < wait + 0.6) return;
    this.over4 = 0; this.left = null; this.close = false;
    const deep = LINE + 60;
    for (const b of this.J) if (!b.pin && b.y - b.r < deep) { b.gone = true; if (this.pops.length < 26) this.pops.push({ k: typeof b.k === 'number' ? b.k : 3, x: b.x, y: b.y, r: b.R, f: -this.r() * 0.9 }); if (b.k === 'stone' && this.goal && this.goalStones()) this.reach(b.x, b.y); }
    this.J = this.J.filter((b) => !b.gone);
    for (const b of this.J) if (!b.pin) this.wake(b);
    this.sfx('boom'); this.shake = 0.3; this.rain = []; this.scoop = Math.max(this.scoop, 8);
    if (this.versus) { this.flag('SPILL!', 0.9, 3); return; }
    if (--this.lives > 0) { this.flag('SPILL!', 0.9, 3); this.sfx('die'); } else this.end(false);
  }
  // The goal is reached: everybody cheers, then the bowl is emptied, one happy pop after another.
  finish() {
    this.party = { t: 0, n: 0, all: this.J.filter((b) => b.k !== 'peg').sort((a, b) => b.y - a.y) };
    for (const b of this.party.all) b.glad = 99;
    this.fever = 0; this.over4 = 0; this.left = null; this.shown = null; this.rain = []; this.confetti = 0;
    if (this.gauge >= 1) this.gauge = 0;
    for (const p of this.players) p.joy = 2;
    this.sfx('win'); this.flag('BOWL CLEARED!', 2, 9, 180);
    this.add(50 + 25 * this.level);
    if (this.diff.density < 0.6 && this.lives < 9) { this.lives++; this.sfx('extra'); } // Story: every bowl gives a life back
  }
  pour(dt) {
    const Q = this.party, was = Q.t;
    Q.t += dt;
    const upto = Math.ceil(clamp((Q.t - 0.5) / 1.15, 0, 1) * Q.all.length);
    if (was < 0.5 && Q.t >= 0.5) this.sfx('power');
    while (Q.n < upto) {
      const b = Q.all[Q.n++];
      b.gone = true; this.add(typeof b.k === 'number' ? b.k + 1 : 1);
      this.pops.push({ k: typeof b.k === 'number' ? b.k : 3, x: b.x, y: b.y, r: b.R * 0.9, f: 0 });
      this.sfx('pop', 0.8 + (1.6 * Q.n) / Q.all.length);
    }
    this.J = this.J.filter((b) => !b.gone);
    if (Q.t > 1.95) { this.newBowl(this.level + 1); this.slide = 0.45; }
  }

  // ---------- drawing ----------
  C() { return colours(this.pal, this.versus ? 3 : this.level - 1); }
  // Shapes are traced on first use: do one a frame at the start, so that none is made in the middle of play.
  warmUp() {
    const n = this.warm++, moods = ['calm', 'happy', 'blink', 'worried'];
    if (n < 40) { const s = spriteOf(n % 10); faceOf(s, moods[Math.floor(n / 10)]); return; }
    if (n === 40) { for (const m of ['sleep', 'worried']) faceOf(spriteOf('stone'), m); return; }
    if (n < 45) { faceOf(spriteOf(n - 41), 'sleep'); return; }
    // while a bowl is being emptied: the look of the next one
    if (!this.versus && this.party) {
      const next = colours(this.pal, this.level), s = this.goalFor(this.level + 1).shape;
      if (this.party.t > 0.1 && !next.shop) shopPic(next); else if (this.party.t > 0.2 && !next['bowl' + s]) bowlPic(next, s); else if (this.party.t > 0.3) glass(s, 3);
    }
  }
  // two of these are all it takes: they shine
  shines(b) { return this.goal && this.goal.type === 'make' && b.k === this.goal.kind - 1 && this.duo; }
  mood(b) { return b.glad > 0 || this.fever > 0 ? 'happy' : b.y - b.r < LINE + 18 && b.age > 0.8 ? 'worried' : 'calm'; }
  drawBody(g, C, b) {
    const t = this.t, e = t - b.sq, squash = b.sa && e < 0.7 ? b.sa * Math.exp(-7 * e) * Math.cos(22 * e) : 0;
    if (b.bubble) { drawBubble(g, C, b.x, b.y + Math.sin(t * 2 + b.x) * 1.2, b.r, b.k, t, b.crack, t - b.sq); return; }
    if (b.k === 'stone') { drawStone(g, C, b.x, b.y, b.r, { t, crack: Math.min(2, b.crack), rot: b.rot, awake: e < 0.6 && b.crack > 0 }); return; }
    if (b.k === 'star') { this.drawStar(g, C, b.x, b.y, b.r); return; }
    let r = b.r;
    if (b.born) { const a = (t - b.born) / GROW; if (a < 1) r = b.R * (0.6 + 0.4 * a); else if (a < 2.6) r = b.R * (1 + 0.09 * Math.sin((a - 1) * 1.96)); }
    const left = b.ring - t, ring = this.n > 1 && left > 0 && b.by && (left > 0.6 || Math.floor(left * 12) % 2) ? b.by.color : null;
    drawJelly(g, C, b.k, b.x, b.y, r, { squash, rot: b.rot, t, mood: this.mood(b), ring });
  }
  drawStar(g, C, x, y, r) {
    const k = r / STAR_R;
    g.alpha(0.35); g.circle(x, y, r + Math.sin(this.t * 6), C.gold); g.alpha(1);
    g.ring(x, y, r - 0.8, C.ink, 3); g.ring(x, y, r - 0.8, C.white, 1.5);
    g.pix(STAR, x, y, 1.75 * k, { y: C.gold, w: C.white, outline: C.ink });
  }
  draw(g) {
    this.warmUp();
    const C = this.C(), t = this.t, hot = this.glow > 0, play1 = !this.party && !this.over;
    drawBackdrop(g, C);
    if (hot) drawFeverBack(g, C, t, this.glow);
    drawTable(g, C);
    // the new bowl slides in from the right; a fever rocks it
    const e = this.slide / 0.45, rock = this.fever > 0 ? Math.sin((t - (this.rock || 0)) * 16) * Math.exp(-(t - (this.rock || 0)) * 5) * 2 : 0;
    g.save(); g.translate(e * e * 560 + rock, 0);
    drawBowlBack(g, C, this.shape, { see: 1 - 0.28 * this.glow });
    if (this.left == null) drawLine(g, C, t);
    const aims = [];
    this.duo = !!this.goal && this.J.filter((b) => b.k === this.goal.kind - 1).length > 1;
    if (play1 && !(this.slide > 0)) for (const p of this.players) if (!p.out && p.load >= 1) {
      const r = sizeOf(p.held), a = this.land(p.x, r);
      aims.push([p, a]);
      drawAim(g, C, p.x, CLOUD_Y + 2 * r + 3, a.y - r, p.color, t);
    }
    for (const b of this.J) if (b.k !== 'peg') { if (this.shines(b)) { const w = b.r + 3 + Math.sin(t * 6) * 1.5; g.ring(b.x, b.y, w, C.ink, 5); g.ring(b.x, b.y, w, C.gold, 3); } this.drawBody(g, C, b); }
    // the jelly that would match lights up
    for (const [p, a] of aims) if (a.b && (a.b.k === p.held || (p.held === 'star' && typeof a.b.k === 'number'))) { const w = a.b.r + 2.5 + Math.sin(t * 9) * 1.2; g.ring(a.b.x, a.b.y, w, C.ink, 3.4); g.ring(a.b.x, a.b.y, w, C.white, 1.8); }
    for (const q of this.pops) if (q.f > 0 && q.f < 1) drawPop(g, C, q.k, q.x, q.y, q.r, q.f);
    drawBowlFront(g, C, this.shape);
    if (this.left != null) drawLine(g, C, t, this.left);
    g.restore();
    for (const q of this.rain) if (q.all) { const f = clamp((q.all - q.t) * 5, 0, 1); drawJelly(g, C, q.k, q.x, 24 + 10 * f, sizeOf(q.k) * f, { t, mood: q.k === 'stone' ? 'sleep' : 'happy' }); }
    for (const p of this.players) if (!p.out && !this.hidden(p)) this.drawPlayer(g, C, p);
    if (this.versus) this.drawClock(g, C);
    else { const bump = this.goalT && t - this.goalT < 0.5 ? Math.sin((t - this.goalT) * 6.28) * 4 : 0; drawGoal(g, C, this.goal, this.have, { t, y: 32 + bump }); }
    drawLadder(g, C, this.seen, { t });
    drawFever(g, C, this.fever > 0 ? this.fever / FEVER : this.gauge, { on: this.fever > 0, t });
    for (const q of this.notes) { const o = { size: q.size, bold: true, align: 'center', base: 'middle' }; for (const [dx, dy] of [[-1.4, -0.7], [1.4, -0.7], [-1, 1.4], [1, 1.4]]) g.text(q.text, q.x + dx, q.y + dy, { ...o, color: C.ink }); g.text(q.text, q.x, q.y, { ...o, color: C.dark ? q.color : mix(q.color, C.white, 0.55) }); }
    for (const q of this.hearts) this.drawHeart(g, C, q);
    for (const q of [this, ...this.players]) if (q.call) this.drawCall(g, C, q.call);
    if (this.confetti < 2.6) drawConfetti(g, C, this.confetti);
    if (this.ribbon) { const q = this.ribbon, z = q.y > 300 ? 0.76 : 1; g.save(); g.translate(312, q.y); g.scale(z); drawRibbon(g, C, q.text, 0, 0, Math.min(1, q.age / 0.15, q.t / 0.1)); g.restore(); }
  }
  // The xN of a chain: bigger with every step, in rainbow colours from x4 on.
  drawCall(g, C, c) {
    const a = this.t - c.at, k = a < 0.16 ? 0.5 + 0.8 * (a / 0.16) : 1.3 - 0.3 * Math.min(1, (a - 0.16) / 0.1), o = { size: (15 + 3.2 * c.m) * k, bold: true, align: 'center', base: 'middle' }, s = 'x' + c.m, d = 1.2 + c.m * 0.2;
    if (c.t < 0.2 && Math.floor(c.t * 30) % 2) return;
    for (const [dx, dy] of [[-d, -d], [d, -d], [-d, d], [d, d], [0, d * 1.4], [0, -d * 1.4], [d * 1.4, 0], [-d * 1.4, 0]]) g.text(s, c.x + dx, c.y + dy, { ...o, color: C.ink });
    g.text(s, c.x, c.y, { ...o, color: c.m > 3 ? mix(C.rainbow[Math.floor(this.t * 14) % 6], C.white, 0.35) : C.white });
  }
  // Teamwork: a heart, half in the one friend's colour and half in the other's.
  drawHeart(g, C, q) {
    const f = Math.min(1, q.t / 0.18), z = (q.t > 0.8 ? (1 - q.t) * 5 : 1) * (0.4 + 0.6 * f + Math.sin(f * Math.PI) * 0.35) * 4;
    if (z > 0.2) g.pix(HEART, q.x, q.y - 14 - q.t * 20, z, { a: q.a.color, b: q.b.color, w: C.white, outline: C.ink });
  }
  drawPlayer(g, C, p) {
    if (p.joy > 0) { g.save(); g.translate(0, -Math.abs(Math.sin(p.joy * 10)) * 6 * Math.min(1, p.joy * 2)); }
    this.drawRider(g, C, p);
    if (p.joy > 0) g.restore();
  }
  drawRider(g, C, p) {
    const star = p.held === 'star', next = p.next === 'star', t = this.t;
    if (star) this.drawStar(g, C, p.x, p.y + STAR_R - 1 + Math.sin(t * 2.6 + p.i * 1.7) * 1.2, STAR_R * (0.3 + 0.7 * p.load));
    drawDropper(g, C, p.i, p.x, p.y, { kind: star ? null : p.held, next: next ? null : p.next, load: p.load, lean: p.lean, t, color: p.color, hint: p.hint && p.load >= 1 });
    if (next) { const x = p.x + 27 + p.lean * 2, y = p.y - 17 + Math.sin(t * 2.6 + p.i * 1.7) * 1.2; g.circle(x, y, 8.5, C.ink); g.circle(x, y, 7.3, C.card); g.pix(STAR, x, y, 1.1, { y: C.gold, w: C.white }); }
  }
  drawClock(g, C) {
    const t = Math.max(0, Math.ceil(this.time)), last = t <= 15;
    card(g, C, 8, 32, 80, 82);
    g.text(String(t), 48, last ? 62 : 73, { size: 34 + (last ? (1 - (this.time % 1)) * -3 + 3 : 0), bold: true, align: 'center', base: 'middle', color: last ? (C.dark ? C.gold : C.warn) : C.fg });
    if (last) g.text('x2', 48, 95, { size: 20, bold: true, align: 'center', base: 'middle', color: C.fg });
  }
}

// ---------- computer players ----------
const def = {
  id: 'jelly-jumble',
  title: 'Jelly Jumble',
  genre: 'Drop and merge',
  blurb: 'Drop wobbly jellies into one big glass bowl. Two of a kind that touch pop into the next bigger kind, and one pop often sets off a whole chain. Do what each bowl asks for before it is too full.',
  controls: 'Stick/arrows left and right: move.  A: drop the jelly (tap for quick drops, or hold).  B: swap it for the next one.  A star makes any jelly one size bigger.',
  versus: 'One bowl for everybody and 90 seconds. A pop scores for whoever dropped the jelly that made it, and chains score more. The last 15 seconds count double. Most points wins.',
  versusShort: 'Pop the most jellies in 90 seconds.',
  versusName: 'Jelly rush',
  turns: true,
  icon: ['..X..X..', '.XXXXXX.', 'XXoXXoXX', 'XXXXXXXX', 'XXoooXXX', '.XXXXXX.', '.X....X.', '.XXXXXX.'],
  // Bot: once its jelly is ready it weighs a few dozen places (over each jelly it could match, and some in
  // between) for the held and the next one, then goes there and lets go.
  bot(g, p, m, s) {
    if (g.party || g.slide > 0) return { x: Math.abs(p.home - p.x) > 12 ? Math.sign(p.home - p.x) * 0.6 : 0 }; // back to its own part
    // its room: up to whoever is on its left and on its right, so the clouds don't cross
    let lo = XMIN, hi = XMAX;
    for (const q of g.players) if (q !== p && !q.out) {
      const at = q.bot && q.tx != null ? q.tx : q.x;
      if (q.x < p.x || (q.x === p.x && q.i < p.i)) lo = Math.max(lo, Math.max(at, q.x) + 34); else hi = Math.min(hi, Math.min(at, q.x) - 34);
    }
    if (lo > hi) lo = hi = clamp((lo + hi) / 2, XMIN, XMAX);
    const worth = (k, x) => {
      const r = sizeOf(k), a = g.land(x, r), b = a.b;
      let v = (a.y - LINE) / 40 - (a.y - r < LINE + 8 ? 16 : 0);
      if (k === 'star') v += b && typeof b.k === 'number' && !b.bubble ? 2 + b.k * 1.2 : -6;
      else {
        if (b) v += b.k === k ? 13 + k : b.k === k + 1 ? 3 : typeof b.k === 'number' && b.k < k ? -3 - (k - b.k) : 0;
        for (const q of g.J) {
          if (q === b || q.gone) continue;
          const d = Math.hypot(q.x - x, q.y - a.y) - q.r - r;
          if (d < 14) { if (q.k === k) v += 5; else if (q.k === k + 1) v += b && b.k === k ? 4 : 1.5; else if (q.k === 'stone' && b && b.k === k) v += 6; else if (q.bubble && b && b.k === k) v += 5; }
        }
      }
            return v - Math.abs(x - p.x) / 60 - (g.n > 1 ? Math.max(0, Math.abs(x - p.home) - 190 / g.n) / 11 : 0); // each keeps mostly to its own part of the bowl
    };
    if (p.load > 0.25 && (m.for !== p.count || g.t > m.until)) {
      const xs = [];
      for (const b of g.J) if (b.k === p.held || b.k === p.next || (p.held === 'star' && b.k > 3)) xs.push(b.x, b.x + (m.rnd() - 0.5) * b.r);
      for (let k = 0; k < 7; k++) xs.push(lo + m.rnd() * (hi - lo));
      while (xs.length > 34) xs.splice(Math.floor(m.rnd() * xs.length), 1);
      const best = (k) => { let bx = p.x, bv = -1e9; for (let x of xs) { x = clamp(x, lo, hi); const v = worth(k, x) + (m.rnd() - 0.5) * 20 * (1 - s); if (v > bv) { bv = v; bx = x; } } return [bv, bx]; };
      const [v, x] = best(p.held), w = m.for !== p.count && m.rnd() < s ? best(p.next) : [-1e9];
      const first = m.for !== p.count;
      m.for = p.count; m.until = g.t + 2.5;
      m.off = (m.rnd() - 0.5) * 44 * (1 - s) ** 1.5; p.tx = clamp(x + m.off, lo, hi);
      if (first) m.wait = g.t + 0.5 + (0.2 + 0.9 * m.rnd()) * (1.3 - s);
      if (w[0] > v + 6) m.swap = p.count;
    }
    if (m.swap === p.count && p.load >= 1) { m.swap = m.for = -1; return { b: true, tap: true }; }
    if (p.tx == null) return {};
    p.tx = clamp(p.tx, lo, hi); // (makes way for whoever comes close)
    const d = p.tx - p.x - p.vx * 0.07;
    // no faster than it can stop at its next look
    if (Math.abs(d) > 5) { const top = 0.55 + 0.45 * s - (p.i % 2) * 0.08; return { x: clamp(d / (MOVE * (0.36 - 0.25 * s)), -top, top) }; }
    if (p.load >= 1 && g.t > (m.wait || 0) && m.for === p.count) return { a: true, tap: true };
    return {};
  },
  Game: JellyJumble,
};
JellyJumble.bot = def.bot; // (the how-to clips drive players with it)
export default def;
