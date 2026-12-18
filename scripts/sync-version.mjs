// Copies the version in package.json into the Android app (android/app/build.gradle).
// `npm version 1.2.3` runs this by itself (the "version" script), so the release commit and its tag
// carry the right Android version, which is what F-Droid reads. versionCode = major*1000000 + minor*1000 + patch.
// Usage: node scripts/sync-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
if (!m) throw new Error(`package.json version "${version}" is not like 1.2.3`);
const [maj, min, pat] = m.slice(1).map(Number);
if (min > 999 || pat > 999) throw new Error('minor and patch must be 999 or less');
const code = maj * 1000000 + min * 1000 + pat;
const file = root + 'android/app/build.gradle';
const gradle = readFileSync(file, 'utf8')
  .replace(/versionCode \d+/, `versionCode ${code}`)
  .replace(/versionName "[^"]*"/, `versionName "${version}"`);
writeFileSync(file, gradle);
console.log(`android: versionName ${version}, versionCode ${code}`);
