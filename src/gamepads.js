// Which connected gamepads the game should listen to. GPL-3.0-or-later.
//
// When Steam launches the game with Steam Input on, every physical controller is also offered
// as a "Steam Virtual Gamepad" (vendor 28de, product 11ff) with the player's Steam mapping.
// Steam hides the physical devices from games that use SDL, but a browser engine still sees
// them, so each person would appear twice. If any Steam virtual pad is present we therefore
// use only those: Steam handles the controllers (remapping, Steam Deck controls, any brand).
//
// The desktop app on Linux (WebKitGTK) gives only the device name as Gamepad.id, without vendor and
// product, and Steam names its virtual pads there "Microsoft X-Box 360 pad 0", "... pad 1" (a real
// wired pad is plain "Microsoft X-Box 360 pad", no number). So the name alone must identify them.
// As a last guard, TwinFilter spots two pads that are one controller seen twice (their buttons go
// down together every time) and keeps only one, whatever names the platform gives them.

const STEAM_VENDOR = '28de';
const STEAM_VIRTUAL_PRODUCT = '11ff';

// Pull vendor/product ids out of a Gamepad.id string. Formats differ per platform:
//   Linux/Windows: "Name (STANDARD GAMEPAD Vendor: 28de Product: 11ff)" or "Name (Vendor: 045e Product: 028e)"
//   macOS:         "28de-11ff-Name"
export function padInfo(id = '') {
  let vendor = null, product = null;
  let m = id.match(/Vendor:\s*([0-9a-f]{1,4})\s+Product:\s*([0-9a-f]{1,4})/i);
  if (!m) m = id.match(/^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i);
  if (m) { vendor = m[1].toLowerCase().padStart(4, '0'); product = m[2].toLowerCase().padStart(4, '0'); }
  const name = id.replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*\)\s*$/i, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim();
  return { vendor, product, name };
}

export function isSteamVirtual(info) {
  if (info.vendor === STEAM_VENDOR && info.product === STEAM_VIRTUAL_PRODUCT) return true;
  if (/steam virtual gamepad/i.test(info.name)) return true;
  // Name only (WebKitGTK): Steam's numbered virtual X-Box 360 pads. With a vendor that isn't Steam's it's a real pad.
  return !info.vendor && /^microsoft x-box 360 pad \d+$/i.test(info.name);
}

// A short, friendly name for the join screen.
export function padKind(info) {
  const n = info.name.toLowerCase();
  if (isSteamVirtual(info)) return 'Steam controller';
  if (info.vendor === STEAM_VENDOR || /steam deck|steam controller/.test(n)) return 'Steam controller';
  if (info.vendor === '045e' || /xbox|xinput/.test(n)) return 'Xbox controller';
  if (info.vendor === '054c' || /dualsense|dualshock|playstation|wireless controller/.test(n)) return 'PS controller';
  if (info.vendor === '057e' || /nintendo|switch|pro controller|joy-con/.test(n)) return 'Switch controller';
  if (info.vendor === '2dc8' || /8bitdo/.test(n)) return '8BitDo pad';
  return 'Gamepad';
}

// pads: the array from navigator.getGamepads(). Returns [{ pad, info }] in index order.
export function usablePads(pads) {
  const list = [];
  for (const pad of pads || []) {
    if (!pad || !pad.connected || !pad.buttons || pad.buttons.length < 4) continue;
    list.push({ pad, info: padInfo(pad.id) });
  }
  const steam = list.filter((p) => isSteamVirtual(p.info));
  return steam.length ? steam : list;
}

// True when at least one Steam virtual pad is connected (Steam Input is handling controllers).
export function steamInputActive(pads) {
  return (pads ? Array.from(pads) : []).some((p) => p && p.connected && isSteamVirtual(padInfo(p.id)));
}

// One controller seen as two pads (physical + a virtual copy Steam or a driver made, when the platform
// doesn't let us tell them apart). Fed every poll with the usable pads; a pad's "press" is any button
// going down. Presses of two pads within TWIN_WINDOW polls of each other are coincident; a press with no
// partner is lone. A pair with TWIN_AFTER coincident presses and (almost) no lone ones is a twin: the
// later index is hidden (a Steam virtual pad is kept over the other). Until a pair is known to be two
// people, a join press that comes just after the other pad's press is held back (canJoin), so the
// copy never joins as an extra player.
const TWIN_WINDOW = 3, TWIN_AFTER = 3;
export class TwinFilter {
  constructor() { this.poll = 0; this.pads = new Map(); this.pairs = new Map(); }
  key(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  pair(a, b) {
    const k = this.key(a, b);
    if (!this.pairs.has(k)) this.pairs.set(k, { together: 0, lone: 0 });
    return this.pairs.get(k);
  }
  // usable: [{ pad, info }] from usablePads. Returns the same list without hidden twins.
  update(usable) {
    const now = ++this.poll, W = TWIN_WINDOW;
    const seen = new Set();
    for (const { pad, info } of usable) {
      const id = 'gp' + pad.index;
      seen.add(id);
      const pressed = pad.buttons.map((b) => !!(b && b.pressed));
      let st = this.pads.get(id);
      if (!st || st.name !== info.name) { st = { name: info.name, virt: isSteamVirtual(info), index: pad.index, last: pressed, presses: [] }; this.pads.set(id, st); }
      if (pressed.some((p, i) => p && !st.last[i])) st.presses.push(now);
      st.last = pressed;
    }
    for (const id of [...this.pads.keys()]) if (!seen.has(id)) {
      this.pads.delete(id);
      for (const k of [...this.pairs.keys()]) if (k.split('|').includes(id)) this.pairs.delete(k);
    }
    // judge each press once its window has passed
    const ids = [...this.pads.keys()];
    for (const id of ids) {
      const st = this.pads.get(id);
      for (const t of st.presses) {
        if (t !== now - W) continue;
        for (const o of ids) {
          if (o === id) continue;
          const near = this.pads.get(o).presses.some((u) => Math.abs(u - t) <= W);
          const pr = this.pair(id, o);
          if (near) pr.together += 0.5; // each coincidence is seen from both pads
          else pr.lone++;
        }
      }
      st.presses = st.presses.filter((t) => t > now - 4 * W);
    }
    return usable.filter(({ pad }) => !this.hidden('gp' + pad.index));
  }
  isTwin(a, b) {
    const pr = this.pairs.get(this.key(a, b));
    return !!pr && pr.together >= TWIN_AFTER && pr.lone * 8 <= pr.together;
  }
  // The copy of a twin pair: the one that isn't Steam's virtual pad, else the higher index.
  hidden(id) {
    const st = this.pads.get(id);
    if (!st) return false;
    for (const [o, ot] of this.pads) {
      if (o === id || !this.isTwin(id, o)) continue;
      if (st.virt !== ot.virt) { if (!st.virt) return true; continue; }
      if (st.index > ot.index) return true;
    }
    return false;
  }
  // May this pad join now? Not if another pad, not yet known to be a different person, pressed a
  // button within the window before it (or in the same poll with a lower index): that's likely the
  // same controller, seen twice.
  canJoin(id, joined = () => false) {
    const st = this.pads.get(id);
    if (!st) return true;
    if (this.hidden(id)) return false;
    const t = st.presses.length ? st.presses[st.presses.length - 1] : this.poll;
    for (const [o, ot] of this.pads) {
      if (o === id) continue;
      const pr = this.pairs.get(this.key(id, o));
      if (pr && pr.lone >= 2 && pr.lone * 8 > pr.together) continue; // known to be two people
      const before = ot.presses.some((u) => u >= t - TWIN_WINDOW && (u < t || (u === t && (joined(o) || ot.index < st.index))));
      if (before) return false;
    }
    return true;
  }
}

// ---------- two hands on one pad ----------
// A stick with a round dead zone, stretched so that it starts from 0 at the zone's edge: [x, y], length at most 1.
export function handStick(x, y, zone = 0.22) {
  const d = Math.hypot(x, y);
  if (d <= zone || !d) return [0, 0];
  const k = Math.min(1, (d - zone) / (1 - zone) / 0.92) / d; // (many worn sticks never quite reach the rim)
  return [x * k, y * k];
}
// Which axes are the right stick. The standard layout says 2 and 3. Without it some systems put a trigger on
// axis 2, which rests at -1: then the stick is 3 and 4. rest: the axes as they were when the pad was first seen.
export function rightAxes(pad, rest = pad.axes) {
  return pad.mapping !== 'standard' && pad.axes.length >= 5 && rest[2] < -0.9 ? [3, 4] : [2, 3];
}
