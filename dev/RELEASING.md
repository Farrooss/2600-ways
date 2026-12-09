# Releasing (maintainers)

## Make a release

Either way builds every package, tests, and publishes a GitHub release with all files and `SHA256SUMS.txt`.

- **From the website (no tools needed):** Actions → **Build** → **Run workflow** → type the version
  (for example `1.0.0`) → **Run workflow**. The workflow creates the tag `v1.0.0` itself.
- **From a terminal:** `git tag -a v1.0.0 -m v1.0.0 && git push origin v1.0.0`

The version shown on the title screen and in the packages comes from the tag, so `package.json`
doesn't need to be bumped by hand. The release text comes from `.github/release-notes.md`.

**Release notes:** before each release, rewrite `.github/release-notes.md` with only what's new in
*that* release, for players. No download table, install steps or developer section (the README and
docs/install.md cover those, and GitHub lists the files), and nothing already announced in an earlier
release. Website changes never go in release notes (owner's rule, 2026-12-08). Write each paragraph (and each list item) on **one line**: GitHub shows every line break in release notes as a break.
Every release follows the same layout: `## 2600 Ways to Feel Nostalgic — vX.Y.Z`, `### What's new`, then
bold-led paragraphs: app-wide changes first, then those for specific games (owner's rule, 2026-12-09).
Each game that changed gets exactly **one sentence**, `**Game Name:** one sentence.`, covering all of its changes in that release (owner's rule, 2026-12-09). All earlier releases were rewritten to it on 2026-12-05.
Keep each change **general**: say what got better, not how it works. No numbers, timings or mechanics
(not "a 5-second stun" or how enemies pick their path); the game pages in `docs/games/` hold the details.

**After the release:** the Build workflow starts the Website workflow, so the site moves to the new release by
itself; check that the Website run passed. Then republish the owner's play page artifact (https://claude.ai/artifact/HRdTq55no6TkLKBTHQnGL4,
private) with the release's single-file build `dist/2600-ways.html` (keep its `claude:search` meta after
`<title>`). Check that the published release has all its files before calling the release done.
Then delete every branch that is now in main, on GitHub and locally (owner's request, 2026-12-09):
check each with `gh api repos/Farrooss/2600-ways/compare/main...<branch>` (ahead 0, or its commits are
in main as copies), then `git push origin --delete <branch>` and `git branch -D <branch>`. A Claude
cloud session can't delete GitHub branches (its connection refuses deletes, tag pushes too): list them
for the owner to delete on GitHub's Branches page instead.

## Android signing key (do once)

Without it, each build is signed with a different throwaway debug key, so players must uninstall
before every update (losing their best scores). With your own key, updates install over the old version.

1. Make a key (keep the file and password safe, and never commit them):

   ```sh
   keytool -genkeypair -v -keystore 2600-ways.jks -alias 2600ways -keyalg RSA -keysize 4096 -validity 10000
   base64 -w0 2600-ways.jks > keystore.b64     # macOS: base64 -i 2600-ways.jks -o keystore.b64
   ```

2. In the repository: Settings → Secrets and variables → Actions → **New repository secret**:
   - `ANDROID_KEYSTORE`: the contents of `keystore.b64`
   - `ANDROID_KEYSTORE_PASSWORD`: the password you chose
   - `ANDROID_KEY_ALIAS`: `2600ways`

The next build signs the APK with it. Players who installed a debug-signed version need to
uninstall once more, after which updates install normally.

## Code signing for Windows and macOS (optional, costs money)

Without certificates, Windows SmartScreen and macOS Gatekeeper warn on first launch; the
[install guide](../docs/install.md) tells players how to get past that. To remove the warnings you'd need a
Windows code-signing certificate and an Apple Developer ID plus notarisation. Tauri reads them from
environment variables in the `desktop` job: for macOS `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`,
`APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` and `APPLE_TEAM_ID` (then remove
`"signingIdentity": "-"`, the ad-hoc signature, from `src-tauri/tauri.conf.json`); for Windows see Tauri's
"Windows code signing" guide. None of this is set up.
