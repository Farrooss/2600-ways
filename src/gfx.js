// Drawing helpers on a 640x360 logical canvas. GPL-3.0-or-later.

export const FONT = 'ui-monospace, "JetBrains Mono", "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

// Sprite rows packed for Gfx.pix: runs of one letter, and the runs of its one-pixel outline.
const packs = new WeakMap();
function packSprite(rows) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length)), at = (i, j) => (rows[j] && rows[j][i] && rows[j][i] !== '.' ? rows[j][i] : null);
  const runs = [], edge = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w;) {
    const ch = at(i, j);
    let n = 1;
    while (i + n < w && at(i + n, j) === ch) n++;
    if (ch) runs.push([i, j, n, ch]);
    i += n;
  }
  const rim = (i, j) => !at(i, j) && (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1));
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w;) {
    let n = 0;
    while (i + n <= w && rim(i + n, j)) n++;
    if (n) edge.push([i, j, n]);
    i += n || 1;
  }
  return { w, h, runs, edge };
}

export class Gfx {
  constructor(ctx) {
    this.ctx = ctx;
    this.pal = null;
    this.glowOn = true;
  }
  setPalette(p, glow) {
    this.pal = p;
    this.glowOn = glow && p.mode === 'dark';
  }
  clear(c) {
    this.ctx.fillStyle = c || this.pal.bg;
    this.ctx.fillRect(0, 0, 640, 360);
  }
  glow(color, blur = 8) {
    if (!this.glowOn) return;
    this.ctx.shadowColor = color;
    this.ctx.shadowBlur = blur;
  }
  noGlow() {
    this.ctx.shadowBlur = 0;
  }
  alpha(a) {
    this.ctx.globalAlpha = a;
  }
  rect(x, y, w, h, c) {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(x, y, w, h);
  }
  frame(x, y, w, h, c, lw = 1) {
    this.ctx.strokeStyle = c;
    this.ctx.lineWidth = lw;
    this.ctx.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
  }
  circle(x, y, r, c) {
    this.ctx.fillStyle = c;
    this.ctx.beginPath();
    this.ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    this.ctx.fill();
  }
  ring(x, y, r, c, lw = 1) {
    this.ctx.strokeStyle = c;
    this.ctx.lineWidth = lw;
    this.ctx.beginPath();
    this.ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    this.ctx.stroke();
  }
  line(x1, y1, x2, y2, c, lw = 1) {
    this.ctx.strokeStyle = c;
    this.ctx.lineWidth = lw;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }
  poly(pts, c, stroke = false, lw = 1.5) {
    const x = this.ctx;
    x.beginPath();
    x.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
    x.closePath();
    if (stroke) { x.strokeStyle = c; x.lineWidth = lw; x.stroke(); }
    else { x.fillStyle = c; x.fill(); }
  }
  text(s, x, y, { size = 10, color = this.pal.fg, align = 'left', base = 'top', bold = false } = {}) {
    const c = this.ctx;
    c.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    c.textAlign = align;
    c.textBaseline = base;
    c.fillStyle = color;
    c.fillText(s, x, y);
  }
  textWidth(s, size = 10, bold = false) {
    this.ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    return this.ctx.measureText(s).width;
  }
  // Pixel sprite from strings. map: char -> colour. px = pixel size. Centred on (x,y) when center=true.
  sprite(rows, x, y, px, map, { center = true, flip = false } = {}) {
    const h = rows.length, w = rows[0].length;
    const ox = center ? x - (w * px) / 2 : x, oy = center ? y - (h * px) / 2 : y;
    const c = this.ctx;
    for (let j = 0; j < h; j++) {
      const row = rows[j];
      for (let i = 0; i < w; i++) {
        const ch = row[flip ? w - 1 - i : i];
        const col = map[ch];
        if (!col) continue;
        c.fillStyle = col;
        c.fillRect(ox + i * px, oy + j * px, px + 0.02, px + 0.02);
      }
    }
  }
  // The same, for scenes with many sprites: each row is packed once into runs of one colour, so a sprite
  // costs a few dozen rectangles. An outline (map.outline) is one pixel of that colour all round the shape.
  // foot: y is the sprite's bottom edge instead of its middle.
  pix(rows, x, y, px, map, { flip = false, foot = false } = {}) {
    let k = packs.get(rows);
    if (!k) packs.set(rows, (k = packSprite(rows)));
    const c = this.ctx, ox = x - (k.w * px) / 2, oy = foot ? y - k.h * px : y - (k.h * px) / 2, e = 0.03;
    if (map.outline) {
      c.fillStyle = map.outline;
      for (const [i, j, n] of k.edge) c.fillRect(ox + (flip ? k.w - i - n : i) * px, oy + j * px, n * px + e, px + e);
    }
    for (const [i, j, n, ch] of k.runs) {
      const col = map[ch];
      if (!col) continue;
      c.fillStyle = col;
      c.fillRect(ox + (flip ? k.w - i - n : i) * px, oy + j * px, n * px + e, px + e);
    }
  }
  save() { this.ctx.save(); }
  restore() { this.ctx.restore(); }
  translate(x, y) { this.ctx.translate(x, y); }
  rotate(a) { this.ctx.rotate(a); }
  scale(s) { this.ctx.scale(s, s); }
  clip(x, y, w, h) {
    this.ctx.beginPath();
    this.ctx.rect(x, y, w, h);
    this.ctx.clip();
  }
}

// Mix a #rrggbb colour toward another by t (0..1).
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

// How different two #rrggbb colours look (CIE76 distance in Lab; about 2 is just noticeable).
// A colour made darker (k < 1) by scaling its channels: for night scenes on light themes, whose
// palettes have no near-black.
export function shade(c, k) {
  const p = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return '#' + ((1 << 24) | (f((p >> 16) & 255) << 16) | (f((p >> 8) & 255) << 8) | f(p & 255)).toString(16).slice(1);
}

export function colorDist(a, b) {
  const lab = (h) => {
    const n = parseInt(h.slice(1), 16);
    const [r, g, bl] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((r * 0.4124 + g * 0.3576 + bl * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + bl * 0.0722), z = f((r * 0.0193 + g * 0.1192 + bl * 0.9505) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const A = lab(a), B = lab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

// Players are always blue, red, green and yellow. Some theme colours sit close to a player colour (in
// Tokyo Night purple is near blue), so an enemy colour must be checked per theme.
// FOE_GAP is the smallest distance to every player colour that still reads as "not a player".
export const FOE_GAP = 24;
const PLAYER_COLS = ['blue', 'red', 'green', 'yellow'];
export const playerGap = (P, c) => Math.min(...PLAYER_COLS.map((k) => colorDist(P[k], c)));
// The first of the preferred palette keys that can't be mistaken for a player in this theme
// (the most distant one if none clears FOE_GAP). Use it for enemies, enemy cars, robots and the like.
const foeCache = new WeakMap();
export function foe(P, prefer = ['purple', 'pink']) {
  let m = foeCache.get(P);
  if (!m) foeCache.set(P, (m = new Map()));
  const id = prefer.join();
  if (!m.has(id)) {
    const keys = [...prefer, 'pink', 'purple', 'fg'];
    const ok = keys.find((k) => playerGap(P, P[k]) >= FOE_GAP);
    m.set(id, P[ok || keys.reduce((a, b) => (playerGap(P, P[b]) > playerGap(P, P[a]) ? b : a))]);
  }
  return m.get(id);
}
