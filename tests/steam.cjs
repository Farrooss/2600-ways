// Unit test for electron/steam.js: Add to Steam with a fake Steam folder. Usage: node tests/steam.cjs
const fs = require('fs'), path = require('path'), os = require('os');
const steam = require(path.join(__dirname, '..', 'electron', 'steam.js'));
const assert = require('assert');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'stm-'));
const root = path.join(home, '.local/share/Steam');
const cfg = path.join(root, 'userdata/12345/config');
fs.mkdirSync(cfg, { recursive: true });
fs.mkdirSync(path.join(root, 'userdata/0'), { recursive: true });
// An existing library with another game, written in Steam's format (lowercase keys like real files).
const existing = { shortcuts: { 0: { appid: { int32: 0x8abcdef0 }, AppName: 'Other Game', Exe: '"/usr/bin/other"', StartDir: '"/usr/bin/"', icon: '', LaunchOptions: '-foo', LastPlayTime: { int32: 1700000000 }, tags: { 0: 'Favorites' } } } };
fs.writeFileSync(path.join(cfg, 'shortcuts.vdf'), steam.writeVdf(existing));
// Round trip.
const rt = steam.readVdf(fs.readFileSync(path.join(cfg, 'shortcuts.vdf')));
assert.deepStrictEqual(rt.shortcuts[0].AppName, 'Other Game');
assert.strictEqual(rt.shortcuts[0].appid.int32 >>> 0, 0x8abcdef0);
// Known Steam id: crc32 check value
assert.strictEqual(steam.crc32('123456789'), 0xcbf43926);
const art = { capsule: path.join(__dirname, '..', 'assets', 'steam') + '/capsule.png', wide: path.join(__dirname, '..', 'assets', 'steam') + '/wide.png', hero: path.join(__dirname, '..', 'assets', 'steam') + '/hero.png', logo: path.join(__dirname, '..', 'assets', 'steam') + '/logo.png', icon: path.join(__dirname, '..', 'assets', 'steam') + '/icon.png' };
const exe = path.join(home, 'Games/2600-ways-linux-x64.AppImage');
let r = steam.addToSteam({ exe, art, roots: [root], force: true, platform: 'linux' });
console.log(r);
assert.strictEqual(r.status, 'added');
const after = steam.readVdf(fs.readFileSync(path.join(cfg, 'shortcuts.vdf')));
assert.strictEqual(Object.keys(after.shortcuts).length, 2);
assert.strictEqual(after.shortcuts[0].LaunchOptions, '-foo');
const mine = after.shortcuts[1];
assert.strictEqual(mine.Exe, '"' + exe + '"');
const id = mine.appid.int32 >>> 0;
assert.ok(id & 0x80000000);
for (const f of [`${id}p.png`, `${id}.png`, `${id}_hero.png`, `${id}_logo.png`, `${id}_icon.png`]) assert.ok(fs.existsSync(path.join(cfg, 'grid', f)), f);
assert.ok(fs.existsSync(path.join(cfg, 'shortcuts.vdf.bak-2600ways')));
// Again: already there.
r = steam.addToSteam({ exe, art, roots: [root], force: true, platform: 'linux' });
assert.strictEqual(r.status, 'already');
// Player sets launch options; then the AppImage moves: updated, same id, options kept.
const d = steam.readVdf(fs.readFileSync(path.join(cfg, 'shortcuts.vdf')));
d.shortcuts[1].LaunchOptions = '--windowed';
fs.writeFileSync(path.join(cfg, 'shortcuts.vdf'), steam.writeVdf(d));
r = steam.addToSteam({ exe: exe + '2', art, roots: [root], force: true, platform: 'linux' });
assert.strictEqual(r.status, 'updated');
const d2 = steam.readVdf(fs.readFileSync(path.join(cfg, 'shortcuts.vdf')));
assert.strictEqual(Object.keys(d2.shortcuts).length, 2);
assert.strictEqual(d2.shortcuts[1].LaunchOptions, '--windowed');
assert.strictEqual(d2.shortcuts[1].appid.int32 >>> 0, id);
assert.strictEqual(d2.shortcuts[1].Exe, '"' + exe + '2"');
// No Steam.
assert.strictEqual(steam.addToSteam({ exe, roots: [], platform: 'linux' }).status, 'no-steam');
// Fresh account with no shortcuts.vdf yet.
fs.mkdirSync(path.join(root, 'userdata/999'), { recursive: true });
r = steam.addToSteam({ exe, art, roots: [root], force: true, platform: 'linux' });
console.log(r);
assert.strictEqual(r.accounts, 2);
// Env detection
assert.ok(steam.launchedBySteam({ SteamGameId: '123' }));
assert.ok(!steam.launchedBySteam({}));
assert.ok(steam.wantsFullscreen({ SteamGameId: '1', SteamDeck: '1' }, []));
assert.ok(!steam.wantsFullscreen({ SteamGameId: '1' }, []));
assert.ok(!steam.wantsFullscreen({ SteamGameId: '1', SteamDeck: '1' }, ['--windowed']));
assert.strictEqual(steam.gameExecutable({ APPIMAGE: '/a/b.AppImage' }, '/tmp/.mount/x'), '/a/b.AppImage');
console.log('steam tests passed');
