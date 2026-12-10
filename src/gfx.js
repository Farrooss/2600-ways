// Drawing helpers on a 640x360 logical canvas. GPL-3.0-or-later.

export const FONT = 'ui-monospace, "JetBrains Mono", "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
// Smallest text size that stays readable on the 640x360 screen (dev/lessons-learned.md). Text drawn smaller
// is collected in Gfx.tooSmall, which the smoke test checks.
export const TEXT_MIN = 8;

export class Gfx {
  constructor(ctx) {
    this.ctx = ctx;
    this.pal = null;
    this.glowOn = true;
    this.tooSmall = new Set(); // "size text" of every text drawn under TEXT_MIN (for tests)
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
    if (size < TEXT_MIN) this.tooSmall.add(size + ' ' + s);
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

// Players are always blue, red, green and yellow. Some themes repeat colours (Rose Pine green == cyan,
// orange == yellow; Nord blue is close to cyan), so an enemy colour must be checked per theme.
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
