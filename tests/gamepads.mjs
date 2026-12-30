// Unit test for src/gamepads.js: Steam Input virtual pads replace the physical ones. Usage: node tests/gamepads.mjs
import assert from 'node:assert';
import { padInfo, usablePads, isSteamVirtual, padKind, steamInputActive, TwinFilter, handStick, rightAxes } from '../src/gamepads.js';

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
// Desktop app on Linux (WebKitGTK): ids are bare device names. Steam controller + 8BitDo over Bluetooth
// under Steam: the Steam controller is only seen as Steam's virtual pad, the 8BitDo both as itself and
// as Steam's second virtual pad. Only the two virtual pads may count.
const gtk = [pad(0, 'Microsoft X-Box 360 pad 0'), pad(1, '8BitDo Pro 2'), pad(2, 'Microsoft X-Box 360 pad 1')];
assert.deepStrictEqual(usablePads(gtk).map((x) => x.pad.index), [0, 2]);
assert.strictEqual(steamInputActive(gtk), true);
// A real wired pad (no number) or one with a non-Steam vendor is not Steam's.
assert.strictEqual(isSteamVirtual(padInfo('Microsoft X-Box 360 pad')), false);
assert.strictEqual(isSteamVirtual(padInfo('Microsoft X-Box 360 pad 0 (STANDARD GAMEPAD Vendor: 045e Product: 028e)')), false);

// TwinFilter: one controller seen as two pads, whatever their names.
{
  const mk = (index, id) => ({ index, id, connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] });
  const a = mk(0, 'Mystery Pad'), b = mk(1, 'Mystery Pad copy'), c = mk(2, 'Other Pad');
  const tf = new TwinFilter();
  const step = (n = 1) => { let out; for (let i = 0; i < n; i++) out = tf.update(usablePads([a, b, c])); return out; };
  const set = (p, i, v) => { p.buttons[i] = { pressed: v }; };
  step(5);
  // the twin presses A one poll after the first: only the first may join
  set(a, 0, true); step();
  assert.ok(tf.canJoin('gp0'));
  set(b, 0, true); step();
  assert.ok(!tf.canJoin('gp1', (o) => o === 'gp0'), 'the copy must not join');
  set(a, 0, false); set(b, 0, false); step(10);
  // a different person pressing on their own pad may join
  set(c, 0, true); step();
  assert.ok(tf.canJoin('gp2', (o) => o === 'gp0'));
  set(c, 0, false); step(10);
  // a few more presses together: a and b become a twin and b is hidden
  for (let k = 0; k < 4; k++) { set(a, 1, true); set(b, 1, true); step(); set(a, 1, false); set(b, 1, false); step(8); }
  assert.deepStrictEqual(step().map((x) => x.pad.index), [0, 2], 'twin hidden');
  // c pressing alone never makes it a twin
  for (let k = 0; k < 4; k++) { set(c, 1, true); step(); set(c, 1, false); step(8); }
  assert.deepStrictEqual(step().map((x) => x.pad.index), [0, 2]);
}

// Two hands on one pad: a round dead zone that starts from 0, full at the rim; the right stick is on axes 2 and 3, or
// on 3 and 4 when a pad without the standard layout has a trigger (resting at -1) on axis 2.
{
  assert.deepStrictEqual(handStick(0.1, 0.1), [0, 0]);
  assert.ok(handStick(0.3, 0)[0] < 0.2 && Math.abs(handStick(0, -0.95)[1] + 1) < 0.02);
  const [x, y] = handStick(1, 1, 0); assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9);
  assert.deepStrictEqual(rightAxes({ mapping: 'standard', axes: [0, 0, 0, 0] }), [2, 3]);
  assert.deepStrictEqual(rightAxes({ mapping: '', axes: [0, 0, -1, 0, 0, -1] }), [3, 4]);
  assert.deepStrictEqual(rightAxes({ mapping: '', axes: [0, 0, 1, 0, 0, -1] }, [0, 0, 0, 0, 0, -1]), [2, 3]);
}
console.log('gamepad tests passed');
