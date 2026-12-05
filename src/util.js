// Small shared helpers. GPL-3.0-or-later.

export const W = 640;
export const H = 360;
export const TOP = 22; // height of the HUD strip; play fields start below it

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const wrap = (v, max) => ((v % max) + max) % max;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

export const overlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export const circleHit = (a, b) => {
  const dx = a.x - b.x, dy = a.y - b.y, r = a.r + b.r;
  return dx * dx + dy * dy < r * r;
};

export const circleRect = (c, r) => {
  const nx = clamp(c.x, r.x, r.x + r.w), ny = clamp(c.y, r.y, r.y + r.h);
  const dx = c.x - nx, dy = c.y - ny;
  return dx * dx + dy * dy < c.r * c.r;
};

// Seeded xorshift random. rng() -> [0,1)
export function rng(seed = Date.now()) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}

// Perfect maze by recursive backtracking. Returns cells[y][x] = {n,e,s,w} (true = wall).
// braid (0..1) knocks out dead ends to make loops.
export function makeMaze(cols, rows, r, braid = 0) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    cells.push([]);
    for (let x = 0; x < cols; x++) cells[y].push({ n: true, e: true, s: true, w: true, v: false });
  }
  const dirs = [
    ['n', 0, -1, 's'], ['e', 1, 0, 'w'], ['s', 0, 1, 'n'], ['w', -1, 0, 'e'],
  ];
  const stack = [[0, 0]];
  cells[0][0].v = true;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = dirs.filter(([, dx, dy]) => {
      const nx = cx + dx, ny = cy + dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !cells[ny][nx].v;
    });
    if (!opts.length) { stack.pop(); continue; }
    const [d, dx, dy, o] = r.pick(opts);
    const nx = cx + dx, ny = cy + dy;
    cells[cy][cx][d] = false;
    cells[ny][nx][o] = false;
    cells[ny][nx].v = true;
    stack.push([nx, ny]);
  }
  if (braid > 0) {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const c = cells[y][x];
      const walls = dirs.filter(([d]) => c[d]);
      if (walls.length === 3 && r() < braid) {
        const ok = walls.filter(([, dx, dy]) => {
          const nx = x + dx, ny = y + dy;
          return nx >= 0 && ny >= 0 && nx < cols && ny < rows;
        });
        if (ok.length) {
          const [d, dx, dy, o] = r.pick(ok);
          c[d] = false;
          cells[y + dy][x + dx][o] = false;
        }
      }
    }
  }
  return cells;
}

// Turn a cell maze into a tile grid (1 = wall). Each cell becomes 2x2 tiles plus a border.
export function mazeToTiles(cells) {
  const rows = cells.length, cols = cells[0].length;
  const tw = cols * 2 + 1, th = rows * 2 + 1;
  const t = [];
  for (let y = 0; y < th; y++) t.push(new Array(tw).fill(1));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const c = cells[y][x];
    t[y * 2 + 1][x * 2 + 1] = 0;
    if (!c.e) t[y * 2 + 1][x * 2 + 2] = 0;
    if (!c.s) t[y * 2 + 2][x * 2 + 1] = 0;
  }
  return t;
}

// Breadth-first path step on a tile grid: returns [dx,dy] of the first step from (sx,sy) toward (tx,ty).
export function bfsStep(tiles, sx, sy, tx, ty, maxNodes = 4000) {
  const h = tiles.length, w = tiles[0].length;
  if (sx === tx && sy === ty) return [0, 0];
  const prev = new Map();
  const key = (x, y) => y * w + x;
  const q = [[tx, ty]];
  prev.set(key(tx, ty), -1);
  let n = 0;
  while (q.length && n++ < maxNodes) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || tiles[ny][nx]) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, key(x, y));
      if (nx === sx && ny === sy) return [-dx, -dy];
      q.push([nx, ny]);
    }
  }
  return [0, 0];
}
