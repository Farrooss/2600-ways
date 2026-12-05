// Unit test for src/gamepads.js: Steam Input virtual pads replace the physical ones. Usage: node tests/gamepads.mjs
import assert from 'node:assert';
import { padInfo, usablePads, isSteamVirtual, padKind, steamInputActive } from '../src/gamepads.js';

const pad = (index, id) => ({ index, id, connected: true, buttons: new Array(17).fill({ pressed: false }), axes: [0, 0, 0, 0] });

// Id formats
assert.deepStrictEqual(padInfo('Microsoft X-Box 360 pad 0 (STANDARD GAMEPAD Vendor: 28de Product: 11ff)'), { vendor: '28de', product: '11ff', name: 'Microsoft X-Box 360 pad 0' });
assert.deepStrictEqual(padInfo('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)').vendor, '054c');
assert.deepStrictEqual(padInfo('28de-11ff-Steam Virtual Gamepad'), { vendor: '28de', product: '11ff', name: 'Steam Virtual Gamepad' });
assert.deepStrictEqual(padInfo('Xbox 360 Controller (XInput STANDARD GAMEPAD)').vendor, null);

// Without Steam: every pad counts.
const plain = [pad(0, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), pad(1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')];
assert.strictEqual(usablePads(plain).length, 2);
assert.strictEqual(steamInputActive(plain), false);
assert.strictEqual(padKind(usablePads(plain)[1].info), 'PS controller');

// Under Steam on Linux / Steam Deck: physical pads plus Steam's virtual ones, often at higher indices.
const steam = [
  pad(0, 'Steam Deck (Vendor: 28de Product: 1205)'),
  pad(1, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'),
  pad(2, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'),
  null,
  pad(4, 'Microsoft X-Box 360 pad 0 (STANDARD GAMEPAD Vendor: 28de Product: 11ff)'),
  pad(5, 'Microsoft X-Box 360 pad 1 (STANDARD GAMEPAD Vendor: 28de Product: 11ff)'),
  pad(6, 'Microsoft X-Box 360 pad 2 (STANDARD GAMEPAD Vendor: 28de Product: 11ff)'),
];
const u = usablePads(steam);
assert.deepStrictEqual(u.map((x) => x.pad.index), [4, 5, 6]);
assert.ok(u.every((x) => isSteamVirtual(x.info)));
assert.strictEqual(steamInputActive(steam), true);
assert.strictEqual(padKind(u[0].info), 'Steam controller');

// Disconnected and odd devices are ignored.
assert.strictEqual(usablePads([{ ...pad(0, 'x'), connected: false }, { ...pad(1, 'y'), buttons: [1] }]).length, 0);
console.log('gamepad tests passed');
