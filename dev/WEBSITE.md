# The website

Official page: **https://tomotiki.app/2600-ways/** (preview: https://2600-ways-site.farrooss.workers.dev/2600-ways/).
It is built from the player docs, so it stays in step with them.

- `tools/site.py` builds `site/out/2600-ways/`: home, play (the latest release's `2600-ways.html` in an
  iframe), the games + one page per game (from `docs/games/*.md`), download, guide, controls, install, faq (from
  `docs/`), press (press kit + `2600-ways-press-kit.zip`), join (playtesters and contributors) and a 404.
  The home page stays short (about 4 screens on desktop, 7 on a phone): full controls live on Controls, the
  download cards on Download; the home shows six **PICKS** ("Start here") and links to all 20 (the picks carry the same label on the Games page).
- **What's new** (`updates/`, 2026-12-10): the notes of every published release, newest first, from the GitHub API
  (`get_releases`, `release_notes`: the notes' own title lines dropped, links to docs on GitHub turned into site pages),
  plus an Atom feed at `updates.xml` (linked from every page's head) and how to get GitHub's release emails. A mailing
  list would need a sign-up service: the owner's call. With `--local` the page just links to GitHub's releases.
  Linked from the footer, the hero's version and the Download page, not the top menu (it would crowd it).
- **QUOTES** in `tools/site.py`: "What players say" on the home page, shown only once it holds a real quote from a real
  player, with their permission. Never write or tidy up a quote. Download counts are not shown as proof that people play:
  on 2026-12-10 every release file had about the same count (~17), which looks like bots and builds, not players.
- **Play page keyboard:** site.js passes a key pressed on the page (not on a link, button or field; not Tab, Esc or a
  shortcut) into the game frame and gives the frame focus, so the first key counts without a click. No label says so (owner, 2026-12-11: unnecessary).
- Site text is kept short (owner, 2026-12-11): cut anything wordy or unnecessary from pages and player docs.
- Quiet text uses `--dim` (#8a93be, at least 4.5:1 on every background and panel), not `--mid` (2.4–2.9:1).
- Needs ffmpeg: game clips are served as small looping MP4s (`clips/`, made from `docs/media/games/*.gif`
  and `highlights.gif` at build time). site.js plays a clip on hover with a mouse, and on touch screens
  the two cards most in view; nothing plays with reduced motion or data saver.
- The trailer is `docs/media/trailer.mp4` (made by `tools/trailer.mjs`, see dev/BUILDING.md): a button
  under the home clip opens it, and the press page embeds it. Press art comes from `assets/steam/`. `uv run tools/site.py` (uses the latest GitHub
  release); `--local` uses `dist/2600-ways.html` and package.json instead.
- Markdown links are rewritten: `docs/media/*` → `/2600-ways/media/*`, `*.md` → site pages, anything
  else → the file on GitHub. Anchors use GitHub's heading slugs, so the docs' own `#links` keep working.
- Hand-written parts: `site/style.css`, `site/site.js` (menu, download-for-your-system, game filters,
  game clips, trailer, fullscreen), and the text in `tools/site.py` (home, join, play). **PLAYTESTS** in
  `tools/site.py` lists what needs people right now: keep it in step with dev/PROGRESS.md.
- Art: `site/art/` (pixel SVGs, made by subagents; `preview.html` files show them, and are not published).
  `tools/site-art/gen_bg.py` regenerates `site/art/bg/`.
- Hosting: Cloudflare Worker `2600-ways-site` (static assets, `site/wrangler.jsonc`) on the route
  `tomotiki.app/2600-ways*`. The tomotiki.app apex otherwise 301s to tech.tomotiki.app through a Single
  Redirect rule whose expression must exclude this path and the domain's robots.txt
  (`... and not starts_with(http.request.uri.path, "/2600-ways") and http.request.uri.path ne "/robots.txt"`).
- Deploy: `.github/workflows/site.yml` on pushes to docs/site files on main, after every release and by
  hand. (Our releases are made by the Build workflow's own token, which can't start site.yml's `release` trigger,
  so build.yml's release job starts site.yml itself with `gh workflow run`.) Pushes to `ccr-*` and `claude/*` branches upload a **preview version** instead (live site untouched) at
  `https://<branch>-2600-ways-site.farrooss.workers.dev/2600-ways/` (branch name lowercased, at most 30
  characters; the run's summary shows the link). Needs the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (skips otherwise).
  By hand: `uv run tools/site.py && npx wrangler deploy -c site/wrangler.jsonc`.
- Search engines (tools/site.py, 2026-12-09): every page passes `path=` to `page()`, which gives it a canonical
  link and og:url on tomotiki.app, og/twitter tags and its own title and description (the build stops if two pages
  share either). Home and game pages carry JSON-LD (`collection_ld`, `game_ld`, `crumbs_ld`: VideoGame and
  BreadcrumbList). No FAQ, HowTo or rating markup: Google doesn't show the first two for sites like this, and
  ratings must come from real reviews. The sitemap's `lastmod` comes from git (site.yml checks out the full history).
  `SITE_PREVIEW=1` (set by site.yml for branch previews) adds noindex to every page; the bare `play/game.html` and the
  404 page are always noindex. Never use the old console's or real games' names as keywords.
  **robots.txt:** crawlers only read `tomotiki.app/robots.txt`, so this worker serves it too (second route in
  `site/wrangler.jsonc`, written by tools/site.py to `site/out/robots.txt`): allow everything, point to this sitemap.
  On branch previews it disallows everything. The rest of the apex redirects to tech.tomotiki.app, which has its own
  robots.txt from the tomotiki engine. For the route to be reached, the apex Single Redirect rule must skip
  `/robots.txt` as well as `/2600-ways` (redirect rules run before Workers):
  `... and not starts_with(http.request.uri.path, "/2600-ways") and http.request.uri.path ne "/robots.txt"`.
  If tomotiki.app ever gets its own hub Worker (tomotiki docs/HOSTING-PLAN.md), move robots.txt there and keep the
  Sitemap line. Also for the owner: add the site in Google Search Console and Bing Webmaster Tools and submit the sitemap.
- Website changes are never mentioned in release notes (owner's rule, 2026-12-08).
- Players' page rules apply here too: no developer instructions on the site, never name the old console brand.
- Press contact: `PRESS_EMAIL` in `tools/site.py` (press@tomotiki.app), forwarded by Cloudflare Email Routing on the
  tomotiki.app zone to the owner's own inbox. The owner sets the route up in the Cloudflare dashboard; the
  destination address never goes in this repo.
- Download sizes on the cards come from the latest release's assets (left out with `--local` when GitHub can't
  be reached). Every download holds all 20 games: the site and docs say so wherever a download is offered.
- Download for your system (site.js): SteamOS is Steam's own browser ("Valve" in the user agent) or a Linux
  touchscreen with a 1280x800 screen (the Steam Deck in Desktop Mode, where Firefox only says Linux); it gets the
  x64 AppImage labelled SteamOS. ARM Linux (aarch64 in the user agent) gets the arm64 card, which is kept apart
  from the Steam Deck so nobody picks the arm64 AppImage by mistake.
  Detection follows the usual best practice: User-Agent Client Hints first (`navigator.userAgentData`: the
  low-entropy platform at once, then `getHighEntropyValues(['platform', 'architecture', 'bitness', 'formFactors'])`,
  which may correct the first guess a moment later), the user agent string and `navigator.platform` as fallback
  (Firefox and Safari have no client hints), and a visible override: next to the big button the link reads
  "not on Android? all downloads" (whatever system was guessed). If the hints are refused, the first guess stays.
  Android tablets ask for the desktop site and say "X11; Linux x86_64": a platform hint of Android, a Tablet or
  Mobile form factor, or a Linux touchscreen on an ARM chip (architecture hint, else navigator.platform; Chrome's
  low-entropy platform hint says just "Linux" there) counts as Android. The SteamOS screen check needs an x86 chip.
  A Raspberry Pi with a touchscreen is taken for Android (rare; the link next to the button fixes it).
