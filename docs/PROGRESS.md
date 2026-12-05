# Progress and handoff

Read this first when you pick the project up. Update it at the end of every work session.

## State (2026-12-05)

- v1.0.0 code is on `main`. All 20 games are playable by 1–4 players in co-op, with five difficulties.
- All CI jobs are green: web, Linux AppImage, Windows portable exe, macOS dmg and Android debug APK.
  The builds are kept as Actions artifacts.
- Tests pass: `tests/smoke.mjs` (every game, 1 and 4 players), `tests/mechanics.mjs` and `tests/flow.mjs`.
- There is a private play page (a claude.ai artifact) built from `dist/2600-ways.html`.

## Not done yet

- **No release.** The cloud session couldn't push tags or create releases. From the laptop, run
  `git tag -a v1.0.0 -m v1.0.0 && git push origin v1.0.0`; the Build workflow then attaches the downloads.
- Difficulty is tuned only by automated bots. It still needs real playtests, with 1 and with 4 players.
- The macOS dmg is unsigned (`identity: null`), so Gatekeeper will warn on first open.
- The Android APK is a debug build. A signed release build needs a keystore, kept as a CI secret.

## Ideas for next steps

- Playtest each game on Story and Arcade, then adjust speeds and quotas.
- Map gamepad buttons per player and show the map on the join screen.
- Online play is out of scope for now (local co-op only).

## Controls reminder

To pause, press Esc (keyboard), Start or Select (gamepad), or tap the top-right corner (touch).
The pause menu has Resume, Restart and Back to the games.
