// Drawing helpers on a 640x360 logical canvas. GPL-3.0-or-later.

export const FONT = 'ui-monospace, "JetBrains Mono", "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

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
