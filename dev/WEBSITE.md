# The website

Official page: **https://tomotiki.app/2600-ways/** (preview: https://2600-ways-site.farrooss.workers.dev/2600-ways/).
It is built from the player docs, so it stays in step with them.

- `tools/site.py` builds `site/out/2600-ways/`: home, play (the latest release's `2600-ways.html` in an
  iframe), the games + one page per game (from `docs/games/*.md`), guide, controls, install, faq (from
  `docs/`), join (playtesters and contributors) and a 404. `uv run tools/site.py` (uses the latest GitHub
  release); `--local` uses `dist/2600-ways.html` and package.json instead.
- Markdown links are rewritten: `docs/media/*` → `/2600-ways/media/*`, `*.md` → site pages, anything
  else → the file on GitHub. Anchors use GitHub's heading slugs, so the docs' own `#links` keep working.
- Hand-written parts: `site/style.css`, `site/site.js` (menu, download-for-your-system, game filters,
  GIF on hover, fullscreen), and the text in `tools/site.py` (home, join, play). **PLAYTESTS** in
  `tools/site.py` lists what needs people right now: keep it in step with dev/PROGRESS.md.
- Art: `site/art/` (pixel SVGs, made by subagents; `preview.html` files show them, and are not published).
  `tools/site-art/gen_bg.py` regenerates `site/art/bg/`.
- Hosting: Cloudflare Worker `2600-ways-site` (static assets, `site/wrangler.jsonc`) on the route
  `tomotiki.app/2600-ways*`. The tomotiki.app apex otherwise 301s to tech.tomotiki.app through a Single
  Redirect rule whose expression must exclude this path
  (`... and not starts_with(http.request.uri.path, "/2600-ways")`).
- Deploy: `.github/workflows/site.yml` on pushes to docs/site files, on every published release and by
  hand. Needs the repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (skips otherwise).
  By hand: `uv run tools/site.py && npx wrangler deploy -c site/wrangler.jsonc`.
- Players' page rules apply here too: no developer instructions on the site, never name the old console brand.
