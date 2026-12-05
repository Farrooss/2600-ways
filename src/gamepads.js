// Which connected gamepads the game should listen to. GPL-3.0-or-later.
//
// When Steam launches the game with Steam Input on, every physical controller is also offered
// as a "Steam Virtual Gamepad" (vendor 28de, product 11ff) with the player's Steam mapping.
// Steam hides the physical devices from games that use SDL, but a browser engine still sees
// them, so each person would appear twice. If any Steam virtual pad is present we therefore
// use only those: Steam handles the controllers (remapping, Steam Deck controls, any brand).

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
  return (info.vendor === STEAM_VENDOR && info.product === STEAM_VIRTUAL_PRODUCT) || /steam virtual gamepad/i.test(info.name);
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
