// Input for up to four players: four keyboard zones, gamepads, and touch. GPL-3.0-or-later.
import { usablePads, isSteamVirtual, padKind, TwinFilter, handStick, rightAxes } from './gamepads.js';

export const KEY_SCHEMES = {
  k1: { label: 'WASD + F/G', up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], a: ['KeyF', 'Space'], b: ['KeyG'] },
  k2: { label: 'Arrows + Enter/Shift', up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['Enter', 'Period'], b: ['ShiftRight', 'Slash'] },
  k3: { label: 'IJKL + U/O', up: ['KeyI'], down: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], a: ['KeyU'], b: ['KeyO'] },
  k4: { label: 'Numpad 8456 + 0/.', up: ['Numpad8'], down: ['Numpad5', 'Numpad2'], left: ['Numpad4'], right: ['Numpad6'], a: ['Numpad0'], b: ['NumpadDecimal', 'NumpadEnter'] },
};
const KB_IDS = Object.keys(KEY_SCHEMES);
const twins = new TwinFilter(); // one controller seen as two pads
const padLabels = {}; // gamepad id -> 'Xbox controller 1', 'Steam controller 2'...
const SOLO_EXTRA = { a: ['KeyZ'], b: ['KeyX'] };
// Games for two hands (High Five Garden): every state also has a left and a right hand, lx/ly and rx/ry.
// On a pad they are its two sticks (or the D-pad and the four face buttons). Someone alone at the keyboard
// has WASD and the arrows (or IJKL, or the numpad); with more people on it, the first two borrow the zone
// of a player who isn't there. `one` marks a device with nothing for a second hand.
const SPARE = { k1: 'k3', k2: 'k4' };
const restAxes = {}; // pad id -> where its axes lay when it was first seen (tells triggers from sticks)

const down = new Set();
// pad: the shell turns the on-screen stick and A/B zones on only while a game is being played;
// in menus a touch is just a tap. twin: the right half is a second stick instead of A and B.
const touch = { pad: false, twin: false, rsx: 0, rsy: 0, rx: 0, ry: 0, rId: null, active: false, used: false, sx: 0, sy: 0, x: 0, y: 0, a: false, b: false, pause: false, back: false, stickId: null, taps: [], points: [] };

function blank() {
  return {
    x: 0, y: 0, a: false, b: false, start: false, back: false, esc: false,
    ap: false, bp: false, startP: false, backP: false, escP: false,
    upP: false, downP: false, leftP: false, rightP: false,
    left: false, right: false, up: false, down: false,
    lx: 0, ly: 0, rx: 0, ry: 0, one: false,
  };
}

const prev = {};
const state = {};
// A system "back" (Android's back gesture) counts as one Esc press on the next poll.
let escTap = false;
// A key or a controller was used: the on-screen controls go away until the screen is touched again.
let otherUsed = false;

export const input = {
  devices: state,
  anyKey: false,
  steamInput: false, // true while Steam Input supplies the controllers
  touchUsed: () => touch.used,
  touch,
  init(canvas) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      down.add(e.code);
      this.anyKey = true;
      otherUsed = true;
    });
    window.addEventListener('keyup', (e) => down.delete(e.code));
    window.addEventListener('blur', () => down.clear());
    const toLocal = (t) => {
      const r = canvas.getBoundingClientRect();
      return { x: (t.clientX - r.left) / r.width, y: (t.clientY - r.top) / r.height };
    };
    const handle = (e) => {
      e.preventDefault();
      touch.used = true;
      touch.a = false; touch.b = false; touch.pause = false; touch.back = false;
      if (e.type === 'touchstart') for (const t of e.changedTouches) {
        const p = toLocal(t);
        if (touch.taps.length < 8) touch.taps.push(p);
        // corner buttons are latched until the next poll, so a quick tap is never missed
        if (p.y < 0.12 && p.x > 0.88) touch.pauseTap = true;
        if (p.y < 0.12 && p.x < 0.12) touch.backTap = true;
      }
      // every finger on the glass (fractions of the canvas), for games you play by dragging
      touch.points = [...e.touches].map((t) => ({ id: t.identifier, ...toLocal(t) }));
      let stickSeen = false, rightSeen = false;
      for (const t of e.touches) {
        const p = toLocal(t);
        if (p.x > 0.88 && p.y < 0.12) { touch.pause = true; continue; }
        if (p.x < 0.12 && p.y < 0.12) { touch.back = true; continue; }
        if (!touch.pad) continue;
        if (p.x < 0.5) {
          stickSeen = true;
          if (touch.stickId !== t.identifier) { touch.stickId = t.identifier; touch.sx = p.x; touch.sy = p.y; }
          touch.x = p.x; touch.y = p.y;
        } else if (touch.twin) {
          rightSeen = true;
          if (touch.rId !== t.identifier) { touch.rId = t.identifier; touch.rsx = p.x; touch.rsy = p.y; }
          touch.rx = p.x; touch.ry = p.y;
        } else if (p.y > 0.55) touch.a = true;
        else touch.b = true;
      }
      touch.active = stickSeen;
      if (!stickSeen) touch.stickId = null;
      if (!rightSeen) touch.rId = null;
    };
    canvas.addEventListener('touchstart', handle, { passive: false });
    canvas.addEventListener('touchmove', handle, { passive: false });
    canvas.addEventListener('touchend', handle, { passive: false });
    canvas.addEventListener('touchcancel', handle, { passive: false });
  },

  pressEsc() { escTap = true; },
  // Call once per update tick. `solo` lets a single keyboard player use every key; `joined` are the devices
  // of everyone who plays.
  poll(soloDevice = null, joined = []) {
    const raw = {};
    const escPulse = escTap;
    escTap = false;
    for (const id of KB_IDS) {
      const s = KEY_SCHEMES[id];
      const solo = soloDevice === id;
      const has = (list, extra) => list.some((c) => down.has(c)) || (solo && extra && extra.some((c) => down.has(c)));
      let anyUp = has(s.up), anyDown = has(s.down), anyLeft = has(s.left), anyRight = has(s.right);
      let a = has(s.a, SOLO_EXTRA.a), b = has(s.b, SOLO_EXTRA.b);
      if (solo) {
        for (const o of KB_IDS) {
          const t = KEY_SCHEMES[o];
          anyUp ||= t.up.some((c) => down.has(c));
          anyDown ||= t.down.some((c) => down.has(c));
          anyLeft ||= t.left.some((c) => down.has(c));
          anyRight ||= t.right.some((c) => down.has(c));
          a ||= t.a.some((c) => down.has(c));
          b ||= t.b.some((c) => down.has(c));
        }
      }
      raw[id] = { x: (anyRight ? 1 : 0) - (anyLeft ? 1 : 0), y: (anyDown ? 1 : 0) - (anyUp ? 1 : 0), a, b, start: false, esc: down.has('Escape') || escPulse };
      const arm = (zones) => { let x = 0, y = 0; for (const z of zones) { const t = KEY_SCHEMES[z], on = (l) => (l.some((c) => down.has(c)) ? 1 : 0); x += on(t.right) - on(t.left); y += on(t.down) - on(t.up); } return handStick(x, y, 0); };
      const spare = SPARE[id] && !joined.includes(SPARE[id]) ? [SPARE[id]] : [];
      const [L, R] = solo ? [['k1'], ['k2', 'k3', 'k4']] : [[id], spare];
      [raw[id].lx, raw[id].ly] = arm(L); [raw[id].rx, raw[id].ry] = arm(R);
      raw[id].one = !R.length;
    }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const usable = twins.update(usablePads(pads));
    this.steamInput = usable.some((u) => isSteamVirtual(u.info));
    // Gamepads keep their browser index as id, so a player's pad stays theirs while others come and go.
    for (const id of Object.keys(state)) if (id.startsWith('gp')) raw[id] = null;
    let ordinal = 0;
    for (const { pad: gp, info } of usable) {
      const id = 'gp' + gp.index;
      padLabels[id] = padKind(info) + ' ' + ++ordinal;
      const btn = (n) => !!(gp.buttons[n] && gp.buttons[n].pressed);
      let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
      let [lx, ly] = handStick(x, y);
      if (!restAxes[id] || restAxes[id].name !== gp.id) restAxes[id] = { name: gp.id, at: [...gp.axes] };
      const [ax, ay] = rightAxes(gp, restAxes[id].at);
      let [rx, ry] = handStick(gp.axes[ax] || 0, gp.axes[ay] || 0);
      const cross = (l, r, u, d) => handStick((btn(r) ? 1 : 0) - (btn(l) ? 1 : 0), (btn(d) ? 1 : 0) - (btn(u) ? 1 : 0), 0);
      if (btn(12) || btn(13) || btn(14) || btn(15)) [lx, ly] = cross(14, 15, 12, 13);
      const stick2 = !!(rx || ry);
      if (!stick2) [rx, ry] = cross(2, 1, 3, 0);
      if (Math.abs(x) < 0.3) x = 0;
      if (Math.abs(y) < 0.3) y = 0;
      if (btn(14)) x = -1;
      if (btn(15)) x = 1;
      if (btn(12)) y = -1;
      if (btn(13)) y = 1;
      raw[id] = { x, y, a: btn(0) || btn(7) || btn(5), b: btn(1) || btn(2) || btn(3) || btn(6) || btn(4), start: btn(9) || btn(8), lx, ly, rx, ry };
      if (x || y || stick2 || gp.buttons.some((b) => b && b.pressed)) otherUsed = true;
    }
    if (otherUsed) {
      otherUsed = false;
      touch.used = false; touch.active = false; touch.stickId = null; touch.rId = null; touch.a = false; touch.b = false;
    }
    if (touch.used) {
      let x = 0, y = 0;
      if (touch.active) {
        const dx = (touch.x - touch.sx) * 8, dy = (touch.y - touch.sy) * 8;
        x = Math.max(-1, Math.min(1, dx)); y = Math.max(-1, Math.min(1, dy));
        if (Math.abs(x) < 0.2) x = 0;
        if (Math.abs(y) < 0.2) y = 0;
      }
      // a latched tap counts as pressed this poll and released the next
      raw.touch = { x, y, a: touch.a, b: touch.b, start: touch.pause || (touch.pauseTap && !(prev.touch && prev.touch.start)), back: touch.back || (touch.backTap && !(prev.touch && prev.touch.back)) };
      [raw.touch.lx, raw.touch.ly] = touch.active ? handStick((touch.x - touch.sx) * 8, (touch.y - touch.sy) * 8, 0.15) : [0, 0];
      [raw.touch.rx, raw.touch.ry] = touch.rId != null ? handStick((touch.rx - touch.rsx) * 8, (touch.ry - touch.rsy) * 8, 0.15) : [0, 0];
      if (!(prev.touch && prev.touch.start)) touch.pauseTap = false;
      if (!(prev.touch && prev.touch.back)) touch.backTap = false;
    } else raw.touch = null;

    for (const id of Object.keys(raw)) {
      const r = raw[id];
      if (!r) { state[id] = null; prev[id] = null; continue; }
      const p = prev[id] || blank();
      const s = blank();
      s.x = r.x; s.y = r.y; s.a = r.a; s.b = r.b; s.start = r.start; s.back = !!r.back; s.esc = !!r.esc;
      s.lx = r.lx || 0; s.ly = r.ly || 0; s.rx = r.rx || 0; s.ry = r.ry || 0; s.one = !!r.one;
      s.left = r.x < -0.5; s.right = r.x > 0.5; s.up = r.y < -0.5; s.down = r.y > 0.5;
      s.ap = s.a && !p.a; s.bp = s.b && !p.b; s.startP = s.start && !p.start; s.backP = s.back && !p.back; s.escP = s.esc && !p.esc;
      s.leftP = s.left && !p.left; s.rightP = s.right && !p.right;
      s.upP = s.up && !p.up; s.downP = s.down && !p.down;
      state[id] = s;
      prev[id] = s;
    }
  },

  // Taps since the last call, as fractions of the canvas (0..1), for tapping menu items.
  takeTaps() { const t = touch.taps; touch.taps = []; return t; },

  get(id) {
    return state[id] || blank();
  },

  // Union of all devices, for menus.
  any() {
    const u = blank();
    for (const id of Object.keys(state)) {
      const s = state[id];
      if (!s) continue;
      for (const k of Object.keys(u)) {
        if (typeof u[k] === 'boolean') u[k] = u[k] || s[k];
      }
      if (Math.abs(s.x) > Math.abs(u.x)) u.x = s.x;
      if (Math.abs(s.y) > Math.abs(u.y)) u.y = s.y;
      u.rx ||= s.rx; u.ry ||= s.ry;
    }
    return u;
  },

  // Device ids whose A was just pressed (for joining).
  // joined(id): whether that device already has a player, so its twin copy is the one held back.
  joinPresses(joined) {
    return Object.keys(state).filter((id) => state[id] && state[id].ap && (!id.startsWith('gp') || twins.canJoin(id, joined)));
  },

  pressedKey(code) {
    return down.has(code);
  },
};

export function deviceLabel(id) {
  if (KEY_SCHEMES[id]) return KEY_SCHEMES[id].label;
  if (id.startsWith('gp')) return padLabels[id] || 'Gamepad';
  if (id === 'touch') return 'Touch';
  return id;
}
