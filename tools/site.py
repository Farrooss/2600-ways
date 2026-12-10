# /// script
# requires-python = ">=3.11"
# dependencies = ["markdown>=3.7"]
# ///
"""Build the official website (tomotiki.app/2600-ways) from the player docs.

    uv run tools/site.py              # uses the latest GitHub release for the play page and version
    uv run tools/site.py --local      # uses dist/2600-ways.html and package.json instead (run npm run build first)

Output: site/out/2600-ways/ (served by Cloudflare Workers static assets, see site/wrangler.jsonc and dev/WEBSITE.md).
Pages: home, play, games + one page per game, download, guide, controls, install, faq, press, join (playtesters and contributors),
updates (What's new, from the GitHub releases, with an Atom feed at updates.xml).
Needs ffmpeg: the game clips are served as small looping videos made from docs/media/games/*.gif.
"""
import html
import json
import os
import re
import shutil
import subprocess
import zipfile
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
SITE = ROOT / 'site'
OUT = SITE / 'out' / '2600-ways'
BASE = '/2600-ways/'
ORIGIN = 'https://tomotiki.app'
REPO = 'https://github.com/Farrooss/2600-ways'
DL = REPO + '/releases/latest/download/'
PRESS_EMAIL = 'press@tomotiki.app'  # Cloudflare Email Routing forwards it to the owner (dev/WEBSITE.md)
LOCAL = '--local' in sys.argv

ORDER = ['vine-runners', 'firefly-hedge', 'fuel-river', 'descent-wave', 'skyguard', 'drift-field', 'iron-yard',
         'fuse-catch', 'four-walls', 'shaft-rescue', 'maze-dash', 'floe-builder', 'jungle-strike', 'brick-rain',
         'apex-gp', 'night-drive', 'crossing-rush', 'volt-maze', 'rink-rally', 'hive-breaker']

DOC_PAGES = {  # docs file -> (url slug, page title, search description)
    'guide.md': ('guide', 'How to play: modes, settings and scores',
                 'How to play 2600 Ways to Feel Nostalgic: joining, co-op and versus modes, computer players, difficulty, lives, scores and themes.'),
    'controls.md': ('controls', 'Controls for keyboard, gamepads and touch',
                    'Keyboard, gamepad and touch controls for up to four players on one screen, with a picture of every key and button.'),
    'install.md': ('install', 'Install guide for every system',
                   'Install 2600 Ways step by step on Windows, macOS, Linux, Steam Deck and Android, or play it in any web browser.'),
    'faq.md': ('faq', 'FAQ: questions and answers',
               'Questions about 2600 Ways to Feel Nostalgic: installing, controllers, multiplayer, saves, the Steam Deck and more.'),
}
PREVIEW = bool(os.environ.get('SITE_PREVIEW'))  # branch previews on workers.dev: kept out of search engines
SITE_NAME = '2600 Ways to Feel Nostalgic'
DEVELOPER = {'@type': 'Person', 'name': 'Farrooss', 'url': 'https://github.com/Farrooss'}

# Download cards: (key, icon, system, main file, main label, [(extra label, file)], note)
DOWNLOADS = [
    ('windows', 'desktop', 'Windows 10 / 11', '2600-ways-windows-x64-setup.exe', 'Installer',
     [('Portable .exe', '2600-ways-windows-x64-portable.exe'), ('.msi', '2600-ways-windows-x64.msi')],
     'Click <b>More info → Run anyway</b> if Windows warns you.'),
    ('mac', 'laptop', 'macOS 12+', '2600-ways-macos-universal.dmg', 'Disk image (.dmg)',
     [('.zip', '2600-ways-macos-universal.zip')], 'Apple silicon and Intel. Right-click → <b>Open</b> the first time.'),
    ('deck', 'handheld', 'SteamOS', '2600-ways-linux-x64.AppImage', 'SteamOS AppImage',
     [], 'Steam Deck and other SteamOS devices. In Desktop Mode, then <b>Add to Steam</b> from the game\'s settings. Short link: <code>is.gd/2600ways</code>'),
    ('deb', 'penguin', 'Ubuntu · Debian · Mint · Pop!_OS', '2600-ways-linux-x64.deb', '.deb',
     [], ''),
    ('rpm', 'penguin', 'Fedora · Nobara · openSUSE', '2600-ways-linux-x64.rpm', '.rpm',
     [], ''),
    ('arch', 'penguin', 'Arch · Manjaro · EndeavourOS · Omarchy', '2600-ways-linux-x64.pacman', '.pacman', [], ''),
    ('linux', 'penguin', 'Any Linux', '2600-ways-linux-x64.AppImage', 'AppImage',
     [('.tar.gz', '2600-ways-linux-x64.tar.gz')], 'No install, no admin rights.'),
    ('arm', 'penguin', 'Raspberry Pi · ARM Linux', '2600-ways-linux-arm64.AppImage', 'arm64 AppImage',
     [('arm64 .deb', '2600-ways-linux-arm64.deb'), ('arm64 .rpm', '2600-ways-linux-arm64.rpm')],
     'Raspberry Pi 4/5 and other 64-bit ARM boards. Not for the Steam Deck.'),
    ('android', 'phone', 'Android 8+', '2600-ways-android.apk', 'APK', [], 'Phones, tablets and Android handhelds.'),
    ('web', 'globe', 'Any web browser', '2600-ways.html', 'One HTML file',
     [('web .zip', '2600-ways-web.zip')], 'Double-click to play, works offline. Chromebooks and iPads too.'),
]

PLAYTESTS = [  # what needs people right now (from dev/PROGRESS.md); keep it current
    ('versus', 'Versus with real people', 'Four Walls, Maze Dash, Rink Rally and the rest were balanced by computer players only. Is it fair? Is it fun after ten rounds?'),
    ('joystick', 'Iron Yard tanks', 'The enemy tanks got a new brain. Try Normal and Arcade: too sharp, too dumb, or just right?'),
    ('coop', 'Brick Rain co-op', 'Everyone drops into one wide well. Does it work with three or four friends, or does it turn into chaos?'),
    ('bot', 'Computer players', 'Play with and against them at every difficulty. Are the Story ones still too good?'),
    ('star', 'Story and Arcade', 'Every game, easiest and hardest. Should Story be gentler? Is Arcade truly brutal?'),
    ('handheld', 'Phones and handhelds', 'Touch controls, Android handhelds, the Steam Deck and controllers we never tried.'),
]


# "Start here" picks on the home page: (game id, why). General words only, no numbers or mechanics.
PICKS = [
    ('maze-dash', 'Best first race with friends'),
    ('fuse-catch', 'Easiest to pick up'),
    ('four-walls', 'Four-way couch chaos'),
    ('apex-gp', 'Split-screen racing'),
    ('brick-rain', 'Puzzle duels'),
    ('iron-yard', 'Tank battles'),
]

# What players say, shown on the home page only once there is at least one. Real words from real people only, with
# their permission: (quote, who, link to where they said it or ''). Never write or tidy up a quote yourself.
QUOTES = []


def release_api():
    req = urllib.request.Request('https://api.github.com/repos/Farrooss/2600-ways/releases/latest',
                                 headers={'Accept': 'application/vnd.github+json', 'User-Agent': '2600-ways-site-build'})
    tok = os.environ.get('GITHUB_TOKEN')
    if tok:
        req.add_header('Authorization', 'Bearer ' + tok)
    return json.load(urllib.request.urlopen(req, timeout=30))


def get_sizes():
    """{file name: size in MB, as text} from the latest release; empty if GitHub can't be reached (--local)."""
    try:
        return {a['name']: mb(a['size']) for a in release_api()['assets']}
    except Exception:
        return {}


def mb(n):
    v = n / 1048576
    return f'{v:.1f} MB' if v < 10 else f'{v:.0f} MB'


def get_releases():
    """Published releases, newest first, for What's new and its feed; empty if GitHub can't be reached (--local)."""
    req = urllib.request.Request('https://api.github.com/repos/Farrooss/2600-ways/releases?per_page=30',
                                 headers={'Accept': 'application/vnd.github+json', 'User-Agent': '2600-ways-site-build'})
    tok = os.environ.get('GITHUB_TOKEN')
    if tok:
        req.add_header('Authorization', 'Bearer ' + tok)
    try:
        rels = json.load(urllib.request.urlopen(req, timeout=30))
    except Exception:
        return []
    return [r for r in rels if not r.get('draft') and not r.get('prerelease')]


def release_notes(rel):
    """A release's notes as HTML for the site: the notes' own title lines dropped, links to the docs made site links."""
    body = (rel.get('body') or '').replace('\r\n', '\n')
    body = re.sub(r'^## .*\n+', '', body, count=1)
    body = re.sub(r"^### What's new\s*\n+", '', body, count=1)
    body = body.replace(REPO + '/blob/main/', '')  # docs links: rewrite_links turns them into site pages
    return rewrite_links(md(body), 'release.md')


def get_release():
    """(version, date, play-html bytes or None)."""
    if LOCAL:
        v = json.loads((ROOT / 'package.json').read_text())['version']
        return 'v' + v, datetime.now(timezone.utc).strftime('%Y-%m-%d'), (ROOT / 'dist' / '2600-ways.html').read_bytes()
    rel = release_api()
    ver, date = rel['tag_name'], rel['published_at'][:10]
    asset = next(a for a in rel['assets'] if a['name'] == '2600-ways.html')
    data = urllib.request.urlopen(urllib.request.Request(asset['browser_download_url'],
                                  headers={'User-Agent': '2600-ways-site-build'}), timeout=60).read()
    return ver, date, data


def gh_slug(text):
    """GitHub-style heading anchors, so the docs' own #links keep working."""
    t = re.sub(r'<[^>]+>', '', text).strip().lower()
    t = re.sub(r'[^\w\- ]', '', t)
    return t.replace(' ', '-')


def md(text):
    return markdown.markdown(text, extensions=['tables', 'sane_lists', 'toc'],
                             extension_configs={'toc': {'slugify': lambda v, sep: gh_slug(v)}})


def rewrite_links(htm, src_rel):
    """src_rel: path of the markdown file relative to the repo, e.g. docs/games/maze-dash.md."""
    src_dir = Path(src_rel).parent

    def fix(m):
        attr, url = m.group(1), m.group(2)
        if re.match(r'^(https?:|mailto:|#|data:)', url):
            return m.group(0)
        path, _, frag = url.partition('#')
        frag = '#' + frag if frag else ''
        p = os.path.normpath(src_dir / path).replace(os.sep, '/')
        if p.startswith('docs/media/'):
            new = BASE + 'media/' + p[len('docs/media/'):]
        elif p == 'docs/games/README.md':
            new = BASE + 'games/'
        elif p.startswith('docs/games/') and p.endswith('.md'):
            new = BASE + 'games/' + Path(p).stem + '/'
        elif p.startswith('docs/') and Path(p).name in DOC_PAGES:
            new = BASE + DOC_PAGES[Path(p).name][0] + '/'
        elif p == 'README.md':
            new = BASE
        else:
            new = f'{REPO}/blob/main/{p}'
        return f'{attr}="{new}{frag}"'

    htm = re.sub(r'(href|src)="([^"]+)"', fix, htm)
    htm = re.sub(r'<img (?![^>]*loading=)', '<img loading="lazy" decoding="async" ', htm)
    return htm.replace('<table>', '<div class="tw"><table>').replace('</table>', '</table></div>')


def parse_game(gid):
    text = (DOCS / 'games' / f'{gid}.md').read_text()
    title = re.search(r'^# (.+)$', text, re.M).group(1)
    meta = re.search(r'^\*\*(.+?)\*\* · (.+)$', text, re.M)
    genre, rest = meta.group(1), meta.group(2)
    tag = re.search(r'^> (.+)$', text, re.M).group(1)
    modes = rest
    flags = []
    if 'Versus' in modes: flags.append('versus')
    if 'Take turns' in modes: flags.append('turns')
    if 'Split screen' in modes: flags.append('split')
    return dict(id=gid, title=title, genre=genre, meta=rest, tag=tag, flags=flags, text=text)


def ico(name, alt=''):
    return f'<img class="ico" src="{BASE}art/icons/{name}.svg" alt="{alt}" width="16" height="16">'


def esc(s):
    return html.escape(s, quote=True)


NAV = [('games/', 'Games'), ('guide/', 'How to play'), ('controls/', 'Controls'), ('download/', 'Download'),
       ('faq/', 'FAQ'), ('join/', 'Join the crew')]


HOME_DESC = ('Twenty free retro arcade games, rebuilt from scratch for 1 to 4 players on one screen: co-op, versus and '
             'split screen. For Windows, macOS, Linux, Steam Deck, Android and the browser.')
PAGES = {}  # url path -> (title, description): checked for duplicates at the end of the build


def ld(data):
    """A JSON-LD block: structured data that tells search engines what the page is about."""
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def page(title, body, current='', desc='', cls='', path=None, data=(), image='media/social-preview.png',
         image_alt='2600 Ways to Feel Nostalgic: twenty arcade games for one to four players'):
    """path: the page's URL below BASE ('' for home, 'games/' ...). None: not a page of its own (404): noindex, no canonical."""
    desc = desc or HOME_DESC
    full = f'{title} · 2600 Ways' if title else f'{SITE_NAME} · 20 free retro arcade games for 1–4 players'
    url = f'{ORIGIN}{BASE}{path}' if path is not None else ''
    if path is not None:
        assert path not in PAGES, path
        PAGES[path] = (full, desc)
    robots = '<meta name="robots" content="noindex">\n' if PREVIEW or path is None else ''
    canon = f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">\n' if url else ''
    extra = ''.join(ld(d) + '\n' for d in data)
    nav = ''.join(f'<a href="{BASE}{u}"{" aria-current=page" if u == current else ""}>{n}</a>' for u, n in NAV)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(full)}</title>
<meta name="description" content="{esc(desc)}">
{robots}{canon}<meta name="theme-color" content="#1a1b26">
<link rel="icon" href="{BASE}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{BASE}icon-192.png">
<link rel="alternate" type="application/atom+xml" title="2600 Ways: what's new" href="{ORIGIN}{BASE}updates.xml">
<link rel="stylesheet" href="{BASE}style.css?v={ASSET_V}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:locale" content="en">
<meta property="og:title" content="{esc(full)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{ORIGIN}{BASE}{image}">
<meta property="og:image:alt" content="{esc(image_alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(full)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image:alt" content="{esc(image_alt)}">
{extra}<script defer src="{BASE}site.js?v={ASSET_V}"></script>
</head>
<body class="{cls}">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap top-in">
    <a class="logo" href="{BASE}" aria-label="2600 Ways home"><span class="logo-n">2600</span><span class="logo-t">ways to feel<br>nostalgic</span></a>
    <button class="menu-btn" aria-expanded="false" aria-controls="nav" aria-label="Menu">☰</button>
    <nav id="nav" class="nav">{nav}<a class="btn btn-play sm" href="{BASE}play/">▶ Play now</a></nav>
  </div>
</header>
<main id="main">
{body}
</main>
<div class="skyline" aria-hidden="true"></div>
<footer class="foot">
  <div class="wrap foot-in">
    <div>
      <p class="foot-logo"><span>2600</span> ways to feel nostalgic</p>
      <p>Free software under the GPL-3.0. No ads, no accounts, no tracking. The game never connects to the internet.</p>
      <p class="muted">All games, art and music are original. Latest version: <a href="{BASE}updates/"><b>{VERSION}</b></a> ({VDATE}).</p>
    </div>
    <div class="foot-links">
      <a href="{BASE}play/">Play in your browser</a><a href="{BASE}download/">Download</a><a href="{BASE}games/">All 20 games</a>
      <a href="{BASE}updates/">What's new</a><a href="{BASE}install/">Install guide</a><a href="{BASE}press/">Press kit</a>
      <a href="{BASE}join/">Become a playtester</a><a href="{REPO}">Source on GitHub</a><a href="{REPO}/issues/new/choose">Report a problem</a>
    </div>
  </div>
</footer>
</body>
</html>
'''


def badges(g):
    b = {'versus': 'Versus', 'turns': 'Take turns', 'split': 'Split screen'}
    return ''.join(f'<span class="badge b-{f}">{ico(f)} {b[f]}</span>' for f in g['flags'])


def clip(gid):
    """A muted looping video of the game, started by site.js (on hover, or when scrolled into view on touch)."""
    return f'<video class="clip" muted loop playsinline preload="none" aria-hidden="true" data-src="{BASE}clips/{gid}.mp4"></video>'


def git_date(*paths):
    """Date (YYYY-MM-DD) of the last commit touching any of paths; '' without git history."""
    r = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', *paths], cwd=ROOT, capture_output=True, text=True)
    return r.stdout.strip()


MODE_WORDS = {'versus': 'versus', 'turns': 'take turns', 'split': 'split screen'}


def game_desc(g):
    modes = ', '.join(['co-op'] + [MODE_WORDS[f] for f in g['flags']])
    return f'{g["tag"]} A free {g["genre"].lower()} for 1–4 players ({modes}). Play it in your browser or download all 20 games.'


def free_offer():
    return {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD', 'availability': 'https://schema.org/InStock',
            'url': f'{ORIGIN}{BASE}download/'}


PLAY_MODES = ['SinglePlayer', 'MultiPlayer', 'CoOp']
PLATFORMS = ['Windows', 'macOS', 'Linux', 'Steam Deck', 'Android', 'Web browser']


def collection_ld(games):
    """The collection as a whole, for the home page."""
    trailer = {'@type': 'VideoObject', 'name': f'{SITE_NAME} trailer',
               'description': 'Twenty arcade games for one to four players, with the games\' own sound.',
               'thumbnailUrl': f'{ORIGIN}{BASE}media/trailer-poster.jpg', 'contentUrl': f'{ORIGIN}{BASE}media/trailer.mp4',
               'duration': f'PT{TRAILER_SECS}S'}
    if TRAILER_DATE:
        trailer['uploadDate'] = TRAILER_DATE
    return {
        '@context': 'https://schema.org', '@type': 'VideoGame', 'name': SITE_NAME, 'alternateName': '2600 Ways',
        'url': f'{ORIGIN}{BASE}', 'description': HOME_DESC, 'inLanguage': 'en',
        'image': f'{ORIGIN}{BASE}media/social-preview.png',
        'screenshot': [f'{ORIGIN}{BASE}media/games/{gid}.png' for gid, _ in PICKS],
        'genre': ['Arcade', 'Retro', 'Party', 'Action'], 'gamePlatform': PLATFORMS,
        'operatingSystem': 'Windows, macOS, Linux, Android', 'applicationCategory': 'GameApplication',
        'playMode': PLAY_MODES, 'numberOfPlayers': {'@type': 'QuantitativeValue', 'minValue': 1, 'maxValue': 4},
        'softwareVersion': VERSION.lstrip('v'), 'license': 'https://www.gnu.org/licenses/gpl-3.0.html',
        'isAccessibleForFree': True, 'offers': free_offer(), 'author': DEVELOPER, 'publisher': DEVELOPER,
        'sameAs': [REPO], 'trailer': trailer,
        'hasPart': [{'@type': 'VideoGame', 'name': g['title'], 'url': f'{ORIGIN}{BASE}games/{g["id"]}/'} for g in games],
    }


def game_ld(g):
    return {
        '@context': 'https://schema.org', '@type': 'VideoGame', 'name': g['title'], 'url': f'{ORIGIN}{BASE}games/{g["id"]}/',
        'description': g['tag'], 'inLanguage': 'en', 'genre': g['genre'],
        'image': f'{ORIGIN}{BASE}media/games/{g["id"]}.png', 'gamePlatform': PLATFORMS,
        'operatingSystem': 'Windows, macOS, Linux, Android', 'applicationCategory': 'GameApplication',
        'playMode': PLAY_MODES, 'numberOfPlayers': {'@type': 'QuantitativeValue', 'minValue': 1, 'maxValue': 4},
        'isAccessibleForFree': True, 'offers': free_offer(), 'author': DEVELOPER,
        'isPartOf': {'@type': 'VideoGame', 'name': SITE_NAME, 'url': f'{ORIGIN}{BASE}'},
    }


def crumbs_ld(trail):
    items = [('Home', '')] + trail
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': f'{ORIGIN}{BASE}{u}'} for i, (n, u) in enumerate(items)]}


def seo_check():
    """Every page needs its own title and description; long descriptions get cut in search results."""
    for kind, i in (('title', 0), ('description', 1)):
        seen = {}
        for path, v in PAGES.items():
            assert v[i] not in seen, f'pages {seen.get(v[i])!r} and {path!r} share a {kind}: {v[i]}'
            seen[v[i]] = path
    for path, (t, d) in PAGES.items():
        if len(d) > 300:
            print(f'warning: /{path} description is {len(d)} characters', file=sys.stderr)


def game_card(g, i, why=''):
    flags = ' '.join(g['flags'] + (['bots'] if g['id'] not in NO_BOTS else []))
    return f'''<a class="card game" href="{BASE}games/{g["id"]}/" data-flags="{flags}">
  <span class="shot"><img loading="lazy" decoding="async" src="{BASE}media/games/{g["id"]}.png" alt="{esc(g["title"])}, a {esc(g["genre"].lower())}, played by four players" width="640" height="360">{clip(g["id"])}<span class="num">{i:02d}</span>{f'<span class="pick">{esc(why)}</span>' if why else ''}</span>
  <span class="card-b"><b class="gt">{esc(g["title"])}</b><span class="genre">{esc(g["genre"])}</span>
  <span class="tag">{esc(g["tag"])}</span><span class="badges">{badges(g)}</span></span>
</a>'''


def filters():
    f = [('all', '', 'All 20'), ('versus', 'versus', 'Versus'), ('turns', 'turns', 'Take turns'), ('split', 'split', 'Split screen'), ('bots', 'bot', 'Computer players')]
    return '<div class="filters" role="group" aria-label="Filter games">' + ''.join(
        f'<button class="chip{" on" if k == "all" else ""}" data-filter="{k}">{ico(i) + " " if i else ""}{n}</button>' for k, i, n in f) + '</div>'


def dl_cards():
    out = []
    for key, icon, system, f, label, extra, note in DOWNLOADS:
        ex = ' · '.join(f'<a href="{DL}{x}">{esc(n)}</a>' for n, x in extra)
        out.append(f'''<div class="card dl" data-os="{key}">
  <div class="dl-h"><span class="dl-i">{ico(icon)}</span><b>{esc(system)}</b><span class="you">your system</span></div>
  <a class="btn btn-dl" href="{DL}{f}">⬇ {esc(label)}</a>
  <p class="all20">All 20 games in one file{f' · <b>{SIZES[f]}</b>' if f in SIZES else ''}</p>
  <p class="dl-x">{ex}</p>{f'<p class="dl-n">{note}</p>' if note else ''}
</div>''')
    return '\n'.join(out)


def dl_data():
    """Which file the hero's download button fetches on each system (site.js picks one)."""
    return esc(json.dumps({k: [DL + f, label, SIZES.get(f, '')] for k, _, _, f, label, _, _ in DOWNLOADS}))


def download_page():
    return page('Download free for Windows, macOS, Linux and Android', f'''
<section class="wrap sec">
  <div class="sec-h"><h1>Download all 20 games</h1><p class="lead">One free download holds <b>every game</b>, about 5 MB for most systems. You never download games one by one.</p><p>Version <b>{VERSION}</b>, released {VDATE}. Nothing else to install. Your system is shown first.</p>
  <p class="src-line">{ico("code")} Open source: <a href="{REPO}">view the source code</a>. Every file below is built from it by GitHub, in public: <a href="{REPO}/actions/workflows/build.yml">see the builds</a>.</p></div>
  <div class="grid dls">{dl_cards()}</div>
  <p class="note">New to installing games from the internet? The <a href="{BASE}install/">install guide</a> walks through every system step by step. Checksums: <a href="{DL}SHA256SUMS.txt">SHA256SUMS.txt</a> · <a href="{REPO}/releases">all releases</a> · <a href="{BASE}updates/">what's new, and how to hear about the next version</a></p>
  <div class="card steam"><span class="mi">{ico("gamepad")}</span><div><h3>Play through Steam</h3><p>Choose <b>Add to Steam</b> in the game's settings and it appears in your Steam library with full artwork. Steam Input then handles all four controllers, the Steam Deck included. <a href="{BASE}install/#add-to-steam">How it works</a></p></div></div>
  <div class="card steam"><span class="mi">{ico("globe")}</span><div><h3>Rather not install anything?</h3><p><a href="{BASE}play/">Play in your browser</a> right now. Same games, same controls.</p></div></div>
</section>''', current='download/', path='download/',
                desc='Download all 20 games of 2600 Ways to Feel Nostalgic free for Windows, macOS, Linux, Steam Deck, Android or as one HTML file.')


def home(games):
    byid = {g['id']: (i, g) for i, g in enumerate(games)}
    picks = '\n'.join(game_card(byid[gid][1], byid[gid][0] + 1, why) for gid, why in PICKS)
    return page('', f'''
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-t">
      <p class="players"><span class="p1">P1</span><span class="p2">P2</span><span class="p3">P3</span><span class="p4">P4</span> <span class="blink">press A to join</span></p>
      <h1><span class="big">2600</span><span class="sub">ways to feel nostalgic</span></h1>
      <p class="lead">Twenty arcade classics, rebuilt from scratch for <b class="c-blue">1</b>–<b class="c-yellow">4</b> players on one screen. As a team, or against each other.</p>
      <div class="cta">
        <a class="btn btn-play" href="{BASE}play/">▶ Play in your browser</a>
        <a class="btn btn-dl big-dl" href="{BASE}download/" id="dl-main" data-dl="{dl_data()}"><span class="bl">⬇ Download free</span><span class="bs">all 20 games, one small file</span></a>
        <a class="btn btn-ghost src-btn" href="{REPO}">{ico("code")} View source code</a>
      </div>
      <p class="note"><b>One download, all 20 games.</b> <a href="{BASE}updates/">{VERSION}: what's new</a> · Windows · macOS · Linux · Steam Deck · Android · Browser · <a href="{BASE}download/" id="dl-other">all downloads</a></p>
    </div>
    <div class="hero-s">
      <div class="crt"><video class="hero-v" autoplay muted loop playsinline poster="{BASE}media/games/maze-dash.png" src="{BASE}clips/highlights.mp4" aria-label="A quick look at twelve of the games, played by four players"></video></div>
      <button class="btn btn-ghost trailer-btn" data-trailer><span class="tl">▶ Watch the trailer</span><span class="ts">with sound · {TRAILER_LEN}</span></button>
    </div>
  </div>
</section>
{trailer_dialog()}

<section class="stats wrap" aria-label="At a glance">
  <div><b>20</b><span>games in one download</span></div>
  <div><b>1–4</b><span>players, one screen</span></div>
  <div><b>4</b><span>ways to play together</span></div>
  <div><b>5</b><span>difficulty levels</span></div>
  <div><b>9</b><span>colour themes</span></div>
  <div><b>0</b><span>ads, accounts, trackers</span></div>
</section>

<section class="wrap sec" id="modes">
  <div class="sec-h"><h2>Couch co-op, couch chaos</h2><p>With two or more players, every game asks how you want to play.</p></div>
  <div class="grid modes">
    <div class="card mode m-coop"><span class="mi">{ico("coop")}</span><h3>Co-op</h3><p>Everyone on the same team: one score, one pool of lives.</p><span class="muted small">All 20 games</span></div>
    <div class="card mode m-vs"><span class="mi">{ico("versus")}</span><h3>Versus</h3><p>Everyone at once, against each other: tank duels, maze races, air hockey.</p><span class="muted small">7 games</span></div>
    <div class="card mode m-turns"><span class="mi">{ico("turns")}</span><h3>Take turns</h3><p>One full game each, passing the controller. Highest score wins.</p><span class="muted small">9 games</span></div>
    <div class="card mode m-split"><span class="mi">{ico("split")}</span><h3>Split screen</h3><p>A view for each driver, up to four, all in the same race.</p><span class="muted small">The 2 driving games</span></div>
  </div>
  <p class="note solo-line">{ico("bot")} Nobody on the couch? Add <a href="{BASE}guide/#computer-players">computer players</a> as team-mates or rivals in 18 games. Keyboard, gamepads and touch all work: <a href="{BASE}controls/">see the controls</a>.</p>
</section>

<div class="divider wrap" aria-hidden="true"></div>
<section class="wrap sec" id="games">
  <div class="sec-h"><h2>Start here</h2><p>Six good first picks. All 20 games come in the same one download. <span class="hover-only">Point at a game to watch it play.</span><span class="touch-only">Scroll to watch them play.</span></p></div>
  <div class="grid games-grid">{picks}</div>
  <div class="cta center"><a class="btn btn-play" href="{BASE}games/">See all 20 games →</a></div>
</section>
{quotes_section()}

<section class="wrap sec" id="crew">
  <div class="crew card">
    <div class="crew-t">
      <p class="insert blink">INSERT COIN</p>
      <h2>Join the crew</h2>
      <p>2600 Ways is made in the open and so far balanced by computer players. We need <b>real people</b> to tell us what's fun, what's unfair and what's broken. If you can hold a controller, you can playtest.</p>
      <div class="cta">
        <a class="btn btn-play" href="{BASE}join/#playtest">{ico("joystick")} Become a playtester</a>
        <a class="btn btn-ghost" href="{BASE}join/#contribute">{ico("wrench")} Contribute</a>
      </div>
    </div>
    <img loading="lazy" src="{BASE}art/cabinet.svg" alt="An arcade cabinet with a glowing coin slot">
  </div>
</section>
''', cls='home', path='', data=[collection_ld(games)])


def quotes_section():
    """What players say: nothing at all until QUOTES has a real quote in it."""
    if not QUOTES:
        return ''
    who = lambda w, u: f'<a href="{esc(u)}">{esc(w)}</a>' if u else esc(w)
    qs = ''.join(f'<blockquote class="card"><p>“{esc(q)}”</p><cite>{who(w, u)}</cite></blockquote>' for q, w, u in QUOTES)
    return f'''<section class="wrap sec" id="players">
  <div class="sec-h"><h2>What players say</h2></div>
  <div class="quotes">{qs}</div>
</section>'''


def trailer_dialog():
    return f'''<dialog class="trailer" id="trailer" aria-label="Trailer">
  <form method="dialog"><button class="x" aria-label="Close">✕</button></form>
  <video controls playsinline preload="none" poster="{BASE}media/trailer-poster.jpg" data-src="{BASE}media/trailer.mp4"></video>
</dialog>'''


def press_page(games):
    shots = ''.join(f'<a class="pk-shot" href="{BASE}media/games/{g["id"]}.png" download><img loading="lazy" src="{BASE}media/games/{g["id"]}.png" alt="{esc(g["title"])}" width="640" height="360"><span>{esc(g["title"])}</span></a>' for g in games)
    vs = sum(1 for g in games if 'versus' in g['flags'])
    tt = sum(1 for g in games if 'turns' in g['flags'])
    logos = [('art/press/logo.png', 'Logo, transparent'), ('art/press/capsule.png', 'Capsule art'), ('art/press/hero.png', 'Wide hero art'),
             ('media/banner.png', 'Banner'), ('icon-1024.png', 'App icon, 1024 px'), ('icon.svg', 'App icon, SVG')]
    logo_html = ''.join(f'<a class="pk-logo" href="{BASE}{f}" download><img loading="lazy" src="{BASE}{f}" alt=""><span>{n}</span></a>' for f, n in logos)
    return page('Press kit', f'''
<section class="wrap sec press">
  <div class="sec-h"><h1>Press kit</h1><p>Everything you need to write about 2600 Ways to Feel Nostalgic. All of it may be used freely in articles, videos and streams. Questions, interviews or review help: <a href="mailto:{PRESS_EMAIL}">{PRESS_EMAIL}</a>.</p></div>
  <div class="cta"><a class="btn btn-dl" href="{BASE}2600-ways-press-kit.zip" download>⬇ Download the whole kit (.zip)</a><a class="btn btn-ghost" href="{BASE}media/trailer.mp4" download>⬇ Trailer, 1080p MP4</a></div>

  <div class="press-grid">
    <div>
      <h2 id="trailer">Trailer</h2>
      <div class="screen vid"><video controls playsinline preload="metadata" poster="{BASE}media/trailer-poster.jpg" src="{BASE}media/trailer.mp4"></video></div>
      <h2 id="about">About the game</h2>
      <p class="lead">Twenty arcade classics, rebuilt from scratch for one to four players on one screen.</p>
      <p>2600 Ways to Feel Nostalgic is a free collection of twenty original arcade-style games, each a new take on a classic genre: river shooters, maze chases, tank battles, falling-block puzzles, overhead racers, air hockey and more. Every game plays alone or with up to four people on one screen, as a team or against each other, with computer players to fill empty seats.</p>
      <p>It runs on Windows, macOS, Linux, the Steam Deck, Android and in any web browser. There are no ads, no accounts and no tracking, and the game never connects to the internet. It is free software under the GPL-3.0, made in the open on GitHub.</p>
      <h2 id="features">Features</h2>
      <ul class="feat">
        <li>20 original games, each with its own art, sound and music, all in one small download</li>
        <li>1 to 4 players on one screen: keyboard, gamepads and touch, in any mix</li>
        <li>Co-op in every game, versus in {vs}, take turns in {tt}, split-screen racing in 2</li>
        <li>Computer players as team-mates or rivals, sharper on harder difficulties</li>
        <li>5 difficulty levels and 9 colour themes</li>
        <li>Add to Steam from the settings, with full Steam Input and Steam Deck support</li>
        <li>A step-by-step illustrated guide for every game</li>
      </ul>
    </div>
    <aside class="card facts">
      <h2>Fact sheet</h2>
      <dl>
        <dt>Title</dt><dd>2600 Ways to Feel Nostalgic</dd>
        <dt>Developer</dt><dd><a href="https://github.com/Farrooss">Farrooss</a> and contributors</dd>
        <dt>Latest version</dt><dd>{VERSION}, {VDATE}</dd>
        <dt>Platforms</dt><dd>Windows, macOS, Linux, Steam Deck, Android, web browser</dd>
        <dt>Price</dt><dd>Free</dd>
        <dt>Download</dt><dd>One app with all 20 games, about 5 MB on most systems</dd>
        <dt>Players</dt><dd>1–4, same screen</dd>
        <dt>Licence</dt><dd>GPL-3.0, open source</dd>
        <dt>Language</dt><dd>English</dd>
        <dt>Website</dt><dd><a href="{ORIGIN}{BASE}">tomotiki.app/2600-ways</a></dd>
        <dt>Source</dt><dd><a href="{REPO}">github.com/Farrooss/2600-ways</a></dd>
        <dt>Press contact</dt><dd><a href="mailto:{PRESS_EMAIL}">{PRESS_EMAIL}</a></dd>
      </dl>
    </aside>
  </div>

  <h2 id="screenshots">Screenshots</h2>
  <p class="note">1280×720 PNG, one per game. Click to download.</p>
  <div class="pk-shots">{shots}</div>
  <h2 id="logos">Logos and art</h2>
  <div class="pk-logos">{logo_html}</div>
  <h2 id="more">More footage</h2>
  <p>Every <a href="{BASE}games/">game page</a> has gameplay clips you may use. The <a href="{BASE}media/highlights.gif">highlights reel</a> shows twelve games in a few seconds.</p>
</section>''', current='press/', path='press/', desc='Press kit for 2600 Ways to Feel Nostalgic: trailer, fact sheet, description, screenshots and logos.')


def play_page():
    return page('Play free in your browser', f'''
<section class="wrap sec play">
  <div class="play-h">
    <h1>Play now</h1>
    <div class="play-actions">
      <button class="btn btn-play sm" id="fs">⛶ Fullscreen</button>
      <a class="btn btn-ghost sm" href="{BASE}play/game">Open in its own tab</a>
    </div>
  </div>
  <p class="kb-state" id="kb" aria-live="polite"><span class="kb-pill"><span class="kb-wait">⌨ Just start pressing keys</span><span class="kb-ready">⌨ Keyboard: in the game</span></span><span class="kb-wait">The game picks up your keyboard as soon as you press a key, or click it.</span><span class="kb-ready">Your keys go straight to the game.</span></p>
  <div class="screen"><iframe id="game" src="{BASE}play/game" title="2600 Ways to Feel Nostalgic" allow="fullscreen; gamepad; autoplay" allowfullscreen></iframe></div>
  <p class="join-line">Everyone presses <kbd>A</kbd> to join: <span class="p1">P1</span> <kbd>F</kbd>/<kbd>Space</kbd>, <span class="p2">P2</span> <kbd>Enter</kbd>, <span class="p3">P3</span> <kbd>U</kbd>, <span class="p4">P4</span> numpad <kbd>0</kbd>, or <kbd>A</kbd> on a gamepad. <kbd>H</kbd> shows the controls.</p>
  <details class="ctl-more"><summary>Show the keyboard and gamepad controls</summary>
  <figure class="ctl kb"><img loading="lazy" src="{BASE}media/keyboard.svg" alt="A full keyboard with the four players' keys in their colours"></figure>
  <figure class="ctl pad"><img loading="lazy" src="{BASE}media/gamepad.svg" alt="Which gamepad buttons do what: move, A, B and pause"></figure>
  </details>
  <div class="grid three">
    <div class="card"><h3>Keep it</h3><p>The browser version saves best scores in this browser. For the full app, with fullscreen, Steam and no browser bars, <a href="{BASE}download/">download it</a>: one small free file with all 20 games.</p></div>
    <div class="card"><h3>Play offline</h3><p>Download <a href="{DL}2600-ways.html">2600-ways.html</a>: one file, double-click to play, no internet needed.</p></div>
    <div class="card"><h3>Something off?</h3><p>Tell us in a <a href="{BASE}join/#playtest">playtest report</a>. Which game, how many players, what felt wrong.</p></div>
  </div>
</section>''', current='', path='play/',
                desc='Play 2600 Ways to Feel Nostalgic free in your browser, no download: twenty retro arcade games for 1 to 4 players on one screen.', cls='play-page')


def updates_page():
    """What's new: every release's notes, newest first, and the ways to hear about the next one."""
    rels = ''.join(f'''<section class="rel" id="{esc(r["tag_name"])}">
  <h2>{esc(r["tag_name"])}{' <span class="new">LATEST</span>' if i == 0 else ''} <time datetime="{r["published_at"][:10]}">{datetime.strptime(r["published_at"][:10], "%Y-%m-%d").strftime("%-d %B %Y")}</time></h2>
  <div class="prose">{release_notes(r)}</div>
</section>''' for i, r in enumerate(RELEASES))
    if not rels:
        rels = f'<p class="note">The notes for every version are on <a href="{REPO}/releases">GitHub</a>.</p>'
    return page("What's new", f'''
<section class="wrap sec doc">
  <div class="sec-h"><h1>What's new</h1><p class="lead">Every new version, newest first. Each one is a free update with all 20 games in it: <a href="{BASE}download/">download the latest</a> or <a href="{BASE}play/">play it in your browser</a>, which always has the newest version.</p></div>
  <div class="follow">
    <div class="card"><h3>{ico("megaphone")} Follow in a news reader</h3><p>Add <a href="{BASE}updates.xml">this page's feed</a> to any feed reader, and each new version shows up there.</p></div>
    <div class="card"><h3>{ico("star")} Get an email from GitHub</h3><p>With a GitHub account, open <a href="{REPO}">the project</a>, choose <b>Watch → Custom → Releases</b>, and GitHub emails you about each new version. Nothing else.</p></div>
  </div>
  {rels}
</section>''', current='', path='updates/',
                desc="What's new in 2600 Ways to Feel Nostalgic: the changes in every version, newest first, and how to hear about the next one.")


def updates_feed():
    """An Atom feed of the releases (updates.xml), so players can follow new versions in any feed reader."""
    x = lambda t: html.escape(t, quote=False)
    updated = RELEASES[0]['published_at'] if RELEASES else datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    entries = ''.join(f'''  <entry>
    <title>{x(SITE_NAME)} {x(r["tag_name"])}</title>
    <id>{REPO}/releases/tag/{x(r["tag_name"])}</id>
    <link href="{ORIGIN}{BASE}updates/#{x(r["tag_name"])}"/>
    <updated>{r["published_at"]}</updated>
    <content type="html">{x(release_notes(r))}</content>
  </entry>
''' for r in RELEASES[:20])
    return f'''<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>{x(SITE_NAME)}: what's new</title>
  <subtitle>New versions of the twenty free arcade games</subtitle>
  <id>{ORIGIN}{BASE}updates/</id>
  <link rel="self" href="{ORIGIN}{BASE}updates.xml"/>
  <link href="{ORIGIN}{BASE}updates/"/>
  <updated>{updated}</updated>
  <author><name>Farrooss</name></author>
  <icon>{ORIGIN}{BASE}icon-192.png</icon>
{entries}</feed>
'''


def games_index(games):
    rd = (DOCS / 'games' / 'README.md').read_text()
    intro = md(rd.split('\n\n')[1])  # first paragraph after the title
    why = dict(PICKS)
    cards = '\n'.join(game_card(g, i + 1, why.get(g['id'], '')) for i, g in enumerate(games))
    return page('All 20 games', f'''
<section class="wrap sec">
  <div class="sec-h"><h1>The games</h1>{rewrite_links(intro, "docs/games/README.md")}</div>
  {filters()}
  <div class="grid games-grid">{cards}</div>
</section>''', current='games/', path='games/',
                desc='All twenty games of 2600 Ways to Feel Nostalgic: shooters, maze games, racers, puzzles and more, each with a guide to rules, controls and tips.')


def game_page(g, i, games):
    text = g['text']
    body = rewrite_links(md(text), f'docs/games/{g["id"]}.md')
    body = re.sub(r'<h1[^>]*>.*?</h1>', '', body, count=1)
    body = re.sub(r'^\s*<p align="center"><img[^>]*></p>', '', body, count=1)  # big GIF: shown in the hero
    body = re.sub(r'^\s*<p><strong>.*?</p>', '', body, count=1)  # meta line: shown in the hero
    body = re.sub(r'^\s*<blockquote>.*?</blockquote>', '', body, count=1, flags=re.S)  # tagline: shown in the hero
    body = re.sub(r'<hr />\s*<p>← .*?</p>\s*$', '', body.rstrip(), flags=re.S)  # the doc's own prev/next line: the site has its own
    prev, nxt = games[i - 1], games[(i + 1) % len(games)]
    return page(f'{g["title"]}: free {g["genre"].lower()} game for 1–4 players', f'''
<section class="wrap sec doc game-doc">
  <p class="crumbs"><a href="{BASE}games/">The games</a> › Game {i + 1} of {len(games)}</p>
  <div class="game-hero">
    <div><p class="genre">{esc(g["genre"])}</p><h1>{esc(g["title"])}</h1><p class="lead">{esc(g["tag"])}</p>
    <p class="meta">{esc(re.sub(r'[*]', '', g["meta"]))}</p><p class="badges">{badges(g)}</p>
    <div class="cta"><a class="btn btn-play" href="{BASE}play/">▶ Play it now</a><a class="btn btn-ghost" href="{BASE}download/">⬇ Download all 20 games</a><a class="btn btn-ghost" href="{REPO}/blob/main/src/games/{g["id"]}.js">{ico("code")} Source code</a></div></div>
    <div class="crt"><img src="{BASE}media/games/{g["id"]}.gif" alt="{esc(g["title"])} being played by four players" width="640" height="360" fetchpriority="high"></div>
  </div>
  <article class="prose">{body}</article>
  <nav class="pn">
    <a href="{BASE}games/{prev["id"]}/"><span class="muted small">← previous</span><b>{esc(prev["title"])}</b></a>
    <a href="{BASE}games/{nxt["id"]}/" class="r"><span class="muted small">next →</span><b>{esc(nxt["title"])}</b></a>
  </nav>
  <div class="card feedback"><p><b>Played {esc(g["title"])}?</b> Tell us how it felt: too hard, too easy, unclear, or just great. <a href="{REPO}/issues/new?template=playtest.yml&amp;game={urllib.parse.quote(g["title"])}">Send a playtest report</a></p></div>
</section>''', current='games/', path=f'games/{g["id"]}/', desc=game_desc(g),
                image=f'media/games/{g["id"]}.png', image_alt=f'{g["title"]}, a {g["genre"].lower()}, played by four players',
                data=[game_ld(g), crumbs_ld([('Games', 'games/'), (g['title'], f'games/{g["id"]}/')])])


def doc_page(fname):
    slug, title, desc = DOC_PAGES[fname]
    text = (DOCS / fname).read_text()
    body = rewrite_links(md(text), f'docs/{fname}')
    body = re.sub(r'<p align="center">(<img [^>]*media/(keyboard|gamepad)\.svg[^>]*>)</p>',
                  lambda m: f'<figure class="ctl {"kb" if m.group(2) == "keyboard" else "pad"}">{m.group(1)}</figure>', body)
    return page(title, f'''
<section class="wrap sec doc">
  <article class="prose">{body}</article>
  <div class="card feedback"><p><b>Still stuck?</b> <a href="{REPO}/issues/new/choose">Ask or report a problem</a> on GitHub. Want to help make this page better? <a href="{BASE}join/#contribute">Join the crew</a>.</p></div>
</section>''', current=slug + '/', path=slug + '/', desc=desc)


def join_page():
    tests = ''.join(f'<li class="card"><span class="pt-i">{ico(i)}</span><b>{t}</b><span>{d}</span></li>' for i, t, d in PLAYTESTS)
    return page('Join the crew: playtest and contribute', f'''
<section class="wrap sec join-hero">
  <p class="insert blink">INSERT COIN</p>
  <h1>Join the crew</h1>
  <p class="lead">2600 Ways is a free, open source game made in the open. Right now its difficulty and fairness are tuned by computer players. We need people: to play it with friends and tell us honestly how it feels, and to help build what comes next.</p>
  <div class="cta"><a class="btn btn-play" href="#playtest">{ico("joystick")} Playtest</a><a class="btn btn-ghost" href="#contribute">{ico("wrench")} Contribute</a></div>
</section>

<section class="wrap sec" id="playtest">
  <div class="sec-art"><div class="sec-h"><h2>{ico("joystick")} Become a playtester</h2><p>No sign-up, no NDA, no experience. Play, then tell us what you felt. A GitHub account is the only thing you need to send a report.</p></div>
  <img loading="lazy" src="{BASE}art/playtester.svg" alt="A smiling playtester with a gamepad, a thumbs-up and a checklist"></div>
  <h3>What we need tested right now</h3>
  <ul class="grid pt-grid">{tests}</ul>
  <h3>How it works</h3>
  <ol class="steps big-steps">
    <li><b>Get the game.</b> <a href="{BASE}play/">Play in the browser</a> or <a href="{BASE}download/">download it</a>. The newest version is always on this site.</li>
    <li><b>Play a session.</b> Alone, with computer players, or ideally with friends on the couch. Ten minutes is plenty.</li>
    <li><b>Jot down</b> which game, which difficulty, how many players, and the moment it felt <i>great</i>, <i>unfair</i>, <i>confusing</i> or <i>boring</i>.</li>
    <li><b>Send a report</b> with the playtest form. Short is fine. Screenshots or clips are a bonus.</li>
  </ol>
  <div class="cta"><a class="btn btn-play" href="{REPO}/issues/new?template=playtest.yml">📝 Send a playtest report</a><a class="btn btn-ghost" href="{REPO}/issues?q=label%3Aplaytest">Read other reports</a></div>
  <div class="card tipbox"><h3>What makes a great report</h3>
  <ul><li><b>Feelings, not fixes.</b> "Arcade Iron Yard felt hopeless after a minute" beats "lower tank damage by 20%".</li>
  <li><b>Who played.</b> Kids, a parent, a first-timer, a retro veteran: different people find different problems.</li>
  <li><b>What you used.</b> Keyboard, which gamepad, touchscreen, Steam Deck, phone, Android handheld.</li>
  <li><b>The good bits too.</b> Knowing what to keep matters as much as knowing what to change.</li></ul></div>
</section>

<section class="wrap sec" id="contribute">
  <div class="sec-art"><div class="sec-h"><h2>{ico("wrench")} Contribute</h2><p>Everything is GPL-3.0 and on GitHub. Pick whatever matches your skills.</p></div>
  <img loading="lazy" src="{BASE}art/toolbox.svg" alt="An open toolbox with a wrench, a paintbrush, a music note and a little game creature"></div>
  <div class="grid three">
    <div class="card"><span class="mi">{ico("bug")}</span><h3>Report bugs</h3><p>Something crashed, froze, looked wrong or didn't respond to your controller? <a href="{REPO}/issues/new?template=bug_report.yml">File a bug</a> with your system and steps.</p></div>
    <div class="card"><span class="mi">{ico("idea")}</span><h3>Pitch ideas</h3><p>A new mode, a rule tweak, a whole new game in a classic genre. <a href="{REPO}/issues/new?template=game_feedback.yml">Share it</a>.</p></div>
    <div class="card"><span class="mi">{ico("code")}</span><h3>Write code</h3><p>Plain JavaScript and Canvas, no frameworks: one file per game. Fix bugs, sharpen the computer players, add modes. Start with <a href="{REPO}/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a>.</p></div>
    <div class="card"><span class="mi">{ico("palette")}</span><h3>Art and sound</h3><p>Sprites are drawn in code from each theme's palette, and the music is composed by code too. Pixel artists and chiptune fans welcome.</p></div>
    <div class="card"><span class="mi">{ico("book")}</span><h3>Guides</h3><p>Every page on this site comes from the player docs in the repo. Clearer words, better tips, typo fixes: all great first contributions.</p></div>
    <div class="card"><span class="mi">{ico("megaphone")}</span><h3>Spread the word</h3><p>Play it on stream, bring it to a game night, post a clip, tell your retro-loving friends. Free games live on word of mouth.</p></div>
  </div>
  <div class="card rules"><h3>One house rule</h3><p>Every game is an <b>original take on a genre</b>. Never use the names, characters, art, sounds or level layouts of real existing games. Make it feel nostalgic, never copied.</p></div>
  <div class="cta"><a class="btn btn-play" href="{REPO}">★ The project on GitHub</a><a class="btn btn-ghost" href="{REPO}/blob/main/CONTRIBUTING.md">Read CONTRIBUTING.md</a></div>
</section>''', current='join/', path='join/', desc='Help make 2600 Ways better: become a playtester or contribute code, art, ideas and guides. Free and open source.')


def not_found():
    return page('Game over', f'''
<section class="wrap sec nf">
  <h1 class="sr">Game over</h1><img class="nf-art" src="{BASE}art/gameover.svg" alt="GAME OVER, with a dizzy cartridge lying on its side">
  <p class="lead">This page ran out of lives.</p>
  <p class="blink">continue? press A</p>
  <div class="cta"><a class="btn btn-play" href="{BASE}">Continue</a><a class="btn btn-ghost" href="{BASE}games/">All games</a></div>
</section>''')


def make_clips():
    """docs/media/games/*.gif and highlights.gif → clips/*.mp4: a fraction of the GIF's size, and a phone can pause them."""
    (OUT / 'clips').mkdir()
    srcs = sorted((DOCS / 'media' / 'games').glob('*.gif')) + [DOCS / 'media' / 'highlights.gif']
    for src in srcs:
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-an',
                        '-vf', 'scale=iw*2:ih*2:flags=neighbor,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow',
                        '-crf', '27', '-tune', 'animation', '-movflags', '+faststart', str(OUT / 'clips' / (src.stem + '.mp4'))], check=True)


def press_zip(games):
    """Everything on the press page in one zip."""
    facts = f"""2600 Ways to Feel Nostalgic: fact sheet

Twenty arcade classics, rebuilt from scratch for one to four players on one screen.

Developer: Farrooss and contributors (https://github.com/Farrooss)
Latest version: {VERSION}, {VDATE}
Platforms: Windows, macOS, Linux, Steam Deck, Android, web browser
Download: one app with all 20 games, about 5 MB on most systems.
Price: free. Licence: GPL-3.0, open source. No ads, no accounts, no tracking.
Players: 1 to 4 on one screen. Co-op in every game, versus, take turns and split-screen racing.
Press contact: {PRESS_EMAIL}
Website: {ORIGIN}{BASE}
Press page: {ORIGIN}{BASE}press/
Source: {REPO}

Games: {', '.join(g['title'] for g in games)}.
"""
    with zipfile.ZipFile(OUT / '2600-ways-press-kit.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('2600-ways/fact-sheet.txt', facts)
        z.write(DOCS / 'media' / 'trailer.mp4', '2600-ways/trailer-1080p.mp4')
        for g in games:
            z.write(DOCS / 'media' / 'games' / f"{g['id']}.png", f"2600-ways/screenshots/{g['id']}.png")
        for f in ('logo', 'capsule', 'hero'):
            z.write(ROOT / 'assets' / 'steam' / f'{f}.png', f'2600-ways/art/{f}.png')
        z.write(DOCS / 'media' / 'banner.png', '2600-ways/art/banner.png')
        z.write(ROOT / 'icons' / 'icon-1024.png', '2600-ways/art/icon-1024.png')
        z.write(ROOT / 'icons' / 'icon.svg', '2600-ways/art/icon.svg')


def main():
    global VERSION, VDATE, ASSET_V, NO_BOTS, TRAILER_LEN, TRAILER_SECS, TRAILER_DATE, SIZES, RELEASES
    VERSION, VDATE, play_html = get_release()
    rel_date = VDATE
    SIZES = get_sizes()
    RELEASES = [] if LOCAL else get_releases()
    VDATE = datetime.strptime(VDATE, '%Y-%m-%d').strftime('%-d %B %Y')
    import hashlib
    ASSET_V = hashlib.sha1((SITE / 'style.css').read_bytes() + (SITE / 'site.js').read_bytes()).hexdigest()[:8]
    NO_BOTS = {'vine-runners', 'shaft-rescue'}
    secs = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0',
                                 str(DOCS / 'media' / 'trailer.mp4')], capture_output=True, text=True, check=True).stdout)
    TRAILER_LEN = f'{round(secs)} s'
    TRAILER_SECS, TRAILER_DATE = round(secs), git_date('docs/media/trailer.mp4')

    if OUT.parent.exists():
        shutil.rmtree(OUT.parent)
    OUT.mkdir(parents=True)
    shutil.copytree(DOCS / 'media', OUT / 'media')
    if (SITE / 'art').exists():
        shutil.copytree(SITE / 'art', OUT / 'art', ignore=shutil.ignore_patterns('*.html'))
    for f in ('style.css', 'site.js'):
        shutil.copy(SITE / f, OUT / f)
    shutil.copy(ROOT / 'icons' / 'icon.svg', OUT / 'icon.svg')
    shutil.copy(ROOT / 'icons' / 'icon-192.png', OUT / 'icon-192.png')
    shutil.copy(ROOT / 'icons' / 'icon-1024.png', OUT / 'icon-1024.png')
    (OUT / 'art' / 'press').mkdir(parents=True, exist_ok=True)
    for f in ('logo', 'capsule', 'hero'):
        shutil.copy(ROOT / 'assets' / 'steam' / f'{f}.png', OUT / 'art' / 'press' / f'{f}.png')
    make_clips()

    games = [parse_game(g) for g in ORDER]

    def write(rel, content):
        p = OUT / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content)

    write('index.html', home(games))
    write('play/index.html', play_page())
    # The bare game, shown in the play page's frame: no text of its own, so search engines index the play page instead.
    play_html = re.sub(rb'<head([^>]*)>', rb'<head\1><meta name="robots" content="noindex">', play_html, count=1, flags=re.I)
    (OUT / 'play' / 'game.html').write_bytes(play_html)
    write('games/index.html', games_index(games))
    for i, g in enumerate(games):
        write(f'games/{g["id"]}/index.html', game_page(g, i, games))
    for fname, (slug, *_) in DOC_PAGES.items():
        write(f'{slug}/index.html', doc_page(fname))
    write('join/index.html', join_page())
    write('download/index.html', download_page())
    write('press/index.html', press_page(games))
    write('updates/index.html', updates_page())
    write('updates.xml', updates_feed())
    press_zip(games)
    write('404.html', not_found())
    urls = ['', 'play/', 'games/', 'download/', 'press/', 'join/', 'updates/'] + [f'games/{g["id"]}/' for g in games] + [v[0] + '/' for v in DOC_PAGES.values()]
    assert set(urls) == set(PAGES), set(urls) ^ set(PAGES)
    seo_check()
    # lastmod: the page's own source or the site builder, whichever changed last, or the release (every page shows the version).
    srcs = {f'games/{g["id"]}/': [f'docs/games/{g["id"]}.md'] for g in games}
    srcs.update({v[0] + '/': [f'docs/{f}'] for f, v in DOC_PAGES.items()})
    srcs['games/'] = ['docs/games/']

    def lastmod(u):
        d = max(git_date('tools/site.py', *srcs.get(u, [])), rel_date)
        return f'<lastmod>{d}</lastmod>' if d else ''
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + ''.join(f'<url><loc>{ORIGIN}{BASE}{u}</loc>{lastmod(u)}</url>\n' for u in urls) + '</urlset>\n')
    # The workers.dev preview has nothing at its root: send it to the site.
    (OUT.parent / 'index.html').write_text(f'<!DOCTYPE html><meta name="robots" content="noindex"><link rel="canonical" href="{ORIGIN}{BASE}">'
                                           f'<meta http-equiv="refresh" content="0;url={BASE}"><a href="{BASE}">2600 Ways</a>\n')
    # tomotiki.app/robots.txt (the worker has a route for it, see dev/WEBSITE.md). Crawlers only read the one at the
    # root, and the rest of tomotiki.app is a redirect to tech.tomotiki.app, which has its own robots.txt.
    # Branch previews on workers.dev ask crawlers to stay out entirely.
    (OUT.parent / 'robots.txt').write_text('User-agent: *\nDisallow: /\n' if PREVIEW else
                                          f'User-agent: *\nAllow: /\n\nSitemap: {ORIGIN}{BASE}sitemap.xml\n')
    n = sum(1 for _ in OUT.rglob('*') if _.is_file())
    print(f'built {VERSION} ({VDATE}) → {OUT} ({n} files)')


if __name__ == '__main__':
    main()
