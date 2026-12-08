# /// script
# requires-python = ">=3.11"
# dependencies = ["markdown>=3.7"]
# ///
"""Build the official website (tomotiki.app/2600-ways) from the player docs.

    uv run tools/site.py              # uses the latest GitHub release for the play page and version
    uv run tools/site.py --local      # uses dist/2600-ways.html and package.json instead (run npm run build first)

Output: site/out/2600-ways/ (served by Cloudflare Workers static assets, see site/wrangler.jsonc and dev/WEBSITE.md).
Pages: home, play, games + one page per game, guide, controls, install, faq, join (playtesters and contributors).
"""
import html
import json
import os
import re
import shutil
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
LOCAL = '--local' in sys.argv

ORDER = ['vine-runners', 'firefly-hedge', 'fuel-river', 'descent-wave', 'skyguard', 'drift-field', 'iron-yard',
         'fuse-catch', 'four-walls', 'shaft-rescue', 'maze-dash', 'floe-builder', 'jungle-strike', 'brick-rain',
         'apex-gp', 'night-drive', 'crossing-rush', 'volt-maze', 'rink-rally', 'hive-breaker']

DOC_PAGES = {  # docs file -> (url slug, nav title, short title)
    'guide.md': ('guide', 'How to play'),
    'controls.md': ('controls', 'Controls'),
    'install.md': ('install', 'Install guide'),
    'faq.md': ('faq', 'FAQ'),
}

# Download cards: (key, icon, system, main file, main label, [(extra label, file)], note)
DOWNLOADS = [
    ('windows', 'desktop', 'Windows 10 / 11', '2600-ways-windows-x64-setup.exe', 'Installer',
     [('Portable .exe', '2600-ways-windows-x64-portable.exe'), ('.msi', '2600-ways-windows-x64.msi')],
     'Click <b>More info → Run anyway</b> if Windows warns you.'),
    ('mac', 'laptop', 'macOS 12+', '2600-ways-macos-universal.dmg', 'Disk image (.dmg)',
     [('.zip', '2600-ways-macos-universal.zip')], 'Apple silicon and Intel. Right-click → <b>Open</b> the first time.'),
    ('deck', 'handheld', 'Steam Deck', '2600-ways-linux-x64.AppImage', 'AppImage',
     [], 'In Desktop Mode, then <b>Add to Steam</b> from the game\'s settings. Short link: <code>is.gd/2600ways</code>'),
    ('deb', 'penguin', 'Ubuntu · Debian · Mint · Pop!_OS', '2600-ways-linux-x64.deb', '.deb',
     [('arm64', '2600-ways-linux-arm64.deb')], ''),
    ('rpm', 'penguin', 'Fedora · Nobara · openSUSE', '2600-ways-linux-x64.rpm', '.rpm',
     [('arm64', '2600-ways-linux-arm64.rpm')], ''),
    ('arch', 'penguin', 'Arch · Manjaro · EndeavourOS · Omarchy', '2600-ways-linux-x64.pacman', '.pacman', [], ''),
    ('linux', 'penguin', 'Any Linux', '2600-ways-linux-x64.AppImage', 'AppImage',
     [('arm64 AppImage', '2600-ways-linux-arm64.AppImage'), ('.tar.gz', '2600-ways-linux-x64.tar.gz')], 'No install, no admin rights.'),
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


def get_release():
    """(version, date, play-html bytes or None)."""
    if LOCAL:
        v = json.loads((ROOT / 'package.json').read_text())['version']
        return 'v' + v, datetime.now(timezone.utc).strftime('%Y-%m-%d'), (ROOT / 'dist' / '2600-ways.html').read_bytes()
    req = urllib.request.Request('https://api.github.com/repos/Farrooss/2600-ways/releases/latest',
                                 headers={'Accept': 'application/vnd.github+json', 'User-Agent': '2600-ways-site-build'})
    tok = os.environ.get('GITHUB_TOKEN')
    if tok:
        req.add_header('Authorization', 'Bearer ' + tok)
    rel = json.load(urllib.request.urlopen(req, timeout=30))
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


NAV = [('games/', 'Games'), ('guide/', 'How to play'), ('controls/', 'Controls'), ('install/', 'Install'),
       ('faq/', 'FAQ'), ('join/', 'Join the crew')]


def page(title, body, current='', desc='', cls=''):
    desc = desc or 'Twenty arcade classics, rebuilt from scratch for 1 to 4 players on one screen. Free for Windows, macOS, Linux, Steam Deck, Android and the browser.'
    full = f'{title} · 2600 Ways to Feel Nostalgic' if title else '2600 Ways to Feel Nostalgic · 20 arcade classics for 1–4 players'
    nav = ''.join(f'<a href="{BASE}{u}"{" aria-current=page" if u == current else ""}>{n}</a>' for u, n in NAV)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(full)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="theme-color" content="#1a1b26">
<link rel="icon" href="{BASE}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{BASE}icon-192.png">
<link rel="stylesheet" href="{BASE}style.css?v={ASSET_V}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="2600 Ways to Feel Nostalgic">
<meta property="og:title" content="{esc(full)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{ORIGIN}{BASE}media/social-preview.png">
<meta name="twitter:card" content="summary_large_image">
<script defer src="{BASE}site.js?v={ASSET_V}"></script>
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
      <p class="muted">All games, art and music are original. Latest version: <b>{VERSION}</b> ({VDATE}).</p>
    </div>
    <div class="foot-links">
      <a href="{BASE}play/">Play in your browser</a><a href="{BASE}#download">Download</a><a href="{BASE}games/">All 20 games</a>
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


def game_card(g, i):
    flags = ' '.join(g['flags'] + (['bots'] if g['id'] not in NO_BOTS else []))
    return f'''<a class="card game" href="{BASE}games/{g["id"]}/" data-flags="{flags}">
  <span class="shot"><img loading="lazy" decoding="async" src="{BASE}media/games/{g["id"]}.png" data-gif="{BASE}media/games/{g["id"]}.gif" alt="{esc(g["title"])}" width="640" height="360"><span class="num">{i:02d}</span></span>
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
  <p class="dl-x">{ex}</p>{f'<p class="dl-n">{note}</p>' if note else ''}
</div>''')
    return '\n'.join(out)


def home(games):
    cards = '\n'.join(game_card(g, i + 1) for i, g in enumerate(games))
    tests = ''.join(f'<li><span class="pt-i">{ico(i)}</span><b>{t}</b><span>{d}</span></li>' for i, t, d in PLAYTESTS[:3])
    return page('', f'''
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-t">
      <p class="players"><span class="p1">P1</span><span class="p2">P2</span><span class="p3">P3</span><span class="p4">P4</span> <span class="blink">press A to join</span></p>
      <h1><span class="big">2600</span><span class="sub">ways to feel nostalgic</span></h1>
      <p class="lead">Twenty arcade classics, rebuilt from scratch for <b class="c-blue">1</b>–<b class="c-yellow">4</b> players on one screen. As a team, or against each other.</p>
      <div class="cta">
        <a class="btn btn-play" href="{BASE}play/">▶ Play in your browser</a>
        <a class="btn btn-dl big-dl" href="#download" id="dl-main">⬇ Download free</a>
      </div>
      <p class="small muted">{VERSION} · Windows · macOS · Linux · Steam Deck · Android · Browser · no ads, no accounts, no internet needed</p>
    </div>
    <div class="hero-s"><div class="crt"><img src="{BASE}media/highlights.gif" alt="A quick look at twelve of the games, played by four players" width="640" height="360"></div></div>
  </div>
</section>

<section class="stats wrap" aria-label="At a glance">
  <div><b>20</b><span>original games</span></div>
  <div><b>1–4</b><span>players, one screen</span></div>
  <div><b>4</b><span>ways to play together</span></div>
  <div><b>5</b><span>difficulty levels</span></div>
  <div><b>9</b><span>colour themes</span></div>
  <div><b>0</b><span>ads, accounts, trackers</span></div>
</section>


<div class="divider wrap" aria-hidden="true"></div>
<section class="wrap sec" id="modes">
  <div class="modes-wrap"><div class="sec-h"><h2>Couch co-op, couch chaos</h2><p>With two or more players, every game asks how you want to play. Grab the sofa, grab a controller each, and pick a side: the same team, or every player for themselves.</p></div>
  <img loading="lazy" src="{BASE}art/couch.svg" alt="Four friends on a couch, each with a gamepad, playing on a big TV"></div>
  <div class="grid modes">
    <div class="card mode m-coop"><span class="mi">{ico("coop")}</span><h3>Co-op</h3><p>Everyone on the same team: one score, one pool of lives. More players means a busier screen, not an easier one.</p><span class="muted small">All 20 games</span></div>
    <div class="card mode m-vs"><span class="mi">{ico("versus")}</span><h3>Versus</h3><p>Everyone at once, against each other: tank duels, maze races in the dark, 2-on-2 air hockey, brick wells side by side.</p><span class="muted small">7 games</span></div>
    <div class="card mode m-turns"><span class="mi">{ico("turns")}</span><h3>Take turns</h3><p>One full game each, passing the controller in between. Highest score wins. Bragging rights included.</p><span class="muted small">9 games</span></div>
    <div class="card mode m-split"><span class="mi">{ico("split")}</span><h3>Split screen</h3><p>A view for each driver, up to four, all in the same race and seeing the same cars from their own seat.</p><span class="muted small">The 2 driving games</span></div>
  </div>
  <div class="solo card"><span class="mi">{ico("bot")}</span><div><h3>Nobody on the couch?</h3><p>Add computer players as team-mates or rivals in 18 of the 20 games. They get sharper as you raise the difficulty. <a href="{BASE}guide/#computer-players">More about computer players</a></p></div></div>
</section>

<section class="wrap sec" id="start">
  <div class="sec-h"><h2>Play in 30 seconds</h2></div>
  <div class="steps-row">
    <ol class="steps">
      <li><b>Get it.</b> <a href="{BASE}play/">Play in your browser</a> right now, or <a href="#download">download</a> the app for your system.</li>
      <li><b>Join.</b> Everyone presses <kbd>A</kbd> on their own keys or gamepad. Up to four players. Press <kbd>→</kbd> to add a computer player.</li>
      <li><b>Pick a game</b> and press <kbd>A</kbd>. With friends, choose Co-op, Versus, Take turns or Split screen.</li>
      <li><b>Pause</b> any time with <kbd>Esc</kbd> or <kbd>Start</kbd>.</li>
    </ol>
    <div class="crt sm"><img loading="lazy" src="{BASE}media/menu.gif" alt="Joining with four players, choosing a game and playing" width="640" height="360"></div>
  </div>
  <h3 class="ctl-h">One keyboard, four players</h3>
  <figure class="ctl kb"><img loading="lazy" src="{BASE}media/keyboard.svg" alt="A full keyboard with four coloured player zones: player 1 W A S D with F or Space and G, player 2 the arrows with Enter and Right Shift, player 3 I J K L with U and O, player 4 the numpad 8 4 5 6 with 0 and dot. Esc pauses."></figure>
  <h3 class="ctl-h">Or a gamepad each</h3>
  <figure class="ctl pad"><img loading="lazy" src="{BASE}media/gamepad.svg" alt="A gamepad: stick or d-pad moves, the bottom face button is A, the other face buttons are B, the centre buttons pause."></figure>
  <p class="muted small">Xbox, PlayStation, Switch Pro and Steam Deck controllers and touchscreens work too. <a href="{BASE}controls/">The full controls guide</a></p>
</section>

<div class="divider wrap" aria-hidden="true"></div>
<section class="wrap sec" id="download">
  <div class="sec-h"><h2>Download</h2><p>Free, about 5 MB for most systems. Version <b>{VERSION}</b>, released {VDATE}. Each file is a complete game: nothing else to install.</p></div>
  <div class="grid dls">{dl_cards()}</div>
  <p class="muted small">New to installing games from the internet? The <a href="{BASE}install/">install guide</a> walks through every system step by step. Checksums: <a href="{DL}SHA256SUMS.txt">SHA256SUMS.txt</a> · <a href="{REPO}/releases">all releases</a></p>
  <div class="card steam"><span class="mi">{ico("gamepad")}</span><div><h3>Play through Steam</h3><p>Choose <b>Add to Steam</b> in the game's settings and it appears in your Steam library with full artwork. Steam Input then handles all four controllers, the Steam Deck included. <a href="{BASE}install/#add-to-steam">How it works</a></p></div></div>
</section>

<div class="divider wrap" aria-hidden="true"></div>
<section class="wrap sec" id="games">
  <div class="sec-h"><h2>Pick a cartridge</h2><p>Point at a game to watch it play. Click for the full guide: step-by-step clips, rules, controls, scoring and tips.</p></div>
  {filters()}
  <div class="grid games-grid">{cards}</div>
</section>

<section class="wrap sec" id="challenge">
  <div class="sec-h"><h2>Pick your challenge</h2><p>Every game keeps a separate best score for each difficulty.</p></div>
  <div class="diff">
    <div class="d d1"><b>Story</b><span>🐢 65% speed</span><span>9 lives</span><span>helpful assists</span></div>
    <div class="d d2"><b>Easy</b><span>82% speed</span><span>6 lives</span><span>helpful assists</span></div>
    <div class="d d3"><b>Normal</b><span>100% speed</span><span>4 lives</span><span>&nbsp;</span></div>
    <div class="d d4"><b>Hard</b><span>118% speed</span><span>3 lives</span><span>&nbsp;</span></div>
    <div class="d d5"><b>Arcade</b><span>🔥 135% speed</span><span>2 lives</span><span>no mercy</span></div>
  </div>
  <div class="themes-row">
    <div><h3>Make it yours</h3><p>Nine colour themes, from the default <b>Tokyo Night</b> to <b class="c-green">Matrix</b> green and the light <b>Latte</b>, recolour every menu, game and player.</p></div>
    <img loading="lazy" src="{BASE}media/themes.png" alt="The game list in all nine colour themes" class="shot-img">
  </div>
</section>

<div class="divider wrap" aria-hidden="true"></div>
<section class="wrap sec" id="crew">
  <div class="crew card">
    <div class="crew-t">
      <p class="insert blink">INSERT COIN</p>
      <h2>Join the crew</h2>
      <p>2600 Ways is made in the open and balanced by computer players so far. We need <b>real people</b> to tell us what's fun, what's unfair and what's broken. No experience needed: if you can hold a controller, you can playtest.</p>
      <ul class="pt-list">{tests}</ul>
      <div class="cta">
        <a class="btn btn-play" href="{BASE}join/#playtest">{ico("joystick")} Become a playtester</a>
        <a class="btn btn-ghost" href="{BASE}join/#contribute">{ico("wrench")} Contribute</a>
      </div>
    </div>
    <img loading="lazy" src="{BASE}art/cabinet.svg" alt="An arcade cabinet with a glowing coin slot">
  </div>
</section>
''', cls='home')


def play_page():
    return page('Play in your browser', f'''
<section class="wrap sec play">
  <div class="play-h">
    <h1>Play now</h1>
    <div class="play-actions">
      <button class="btn btn-play sm" id="fs">⛶ Fullscreen</button>
      <a class="btn btn-ghost sm" href="{BASE}play/game">Open in its own tab</a>
    </div>
  </div>
  <div class="screen"><iframe id="game" src="{BASE}play/game" title="2600 Ways to Feel Nostalgic" allow="fullscreen; gamepad; autoplay" allowfullscreen></iframe></div>
  <p class="tap muted small">Click the game first so it hears your keyboard. Everyone presses <kbd>A</kbd> to join: <span class="p1">P1</span> <kbd>F</kbd>/<kbd>Space</kbd>, <span class="p2">P2</span> <kbd>Enter</kbd>, <span class="p3">P3</span> <kbd>U</kbd>, <span class="p4">P4</span> numpad <kbd>0</kbd>, or <kbd>A</kbd> on a gamepad. <kbd>H</kbd> shows the controls.</p>
  <details class="ctl-more"><summary>Show the keyboard and gamepad controls</summary>
  <figure class="ctl kb"><img loading="lazy" src="{BASE}media/keyboard.svg" alt="A full keyboard with the four players' keys in their colours"></figure>
  <figure class="ctl pad"><img loading="lazy" src="{BASE}media/gamepad.svg" alt="Which gamepad buttons do what: move, A, B and pause"></figure>
  </details>
  <div class="grid three">
    <div class="card"><h3>Keep it</h3><p>The browser version saves best scores in this browser. For the full app, with fullscreen, Steam and no browser bars, <a href="{BASE}#download">download it</a>. It's free.</p></div>
    <div class="card"><h3>Play offline</h3><p>Download <a href="{DL}2600-ways.html">2600-ways.html</a>: one file, double-click to play, no internet needed.</p></div>
    <div class="card"><h3>Something off?</h3><p>Tell us in a <a href="{BASE}join/#playtest">playtest report</a>. Which game, how many players, what felt wrong.</p></div>
  </div>
</section>''', current='', desc='Play 2600 Ways to Feel Nostalgic right now in your browser: twenty arcade classics for 1 to 4 players.', cls='play-page')


def games_index(games):
    rd = (DOCS / 'games' / 'README.md').read_text()
    intro = md(rd.split('\n\n')[1])  # first paragraph after the title
    cards = '\n'.join(game_card(g, i + 1) for i, g in enumerate(games))
    return page('The games', f'''
<section class="wrap sec">
  <div class="sec-h"><h1>The games</h1>{rewrite_links(intro, "docs/games/README.md")}</div>
  {filters()}
  <div class="grid games-grid">{cards}</div>
</section>''', current='games/', desc='All twenty games of 2600 Ways to Feel Nostalgic, each with a full guide: how to play, rules, controls, scoring and tips.')


def game_page(g, i, games):
    text = g['text']
    body = rewrite_links(md(text), f'docs/games/{g["id"]}.md')
    body = re.sub(r'<h1[^>]*>.*?</h1>', '', body, count=1)
    body = re.sub(r'^\s*<p align="center"><img[^>]*></p>', '', body, count=1)  # big GIF: shown in the hero
    body = re.sub(r'^\s*<p><strong>.*?</p>', '', body, count=1)  # meta line: shown in the hero
    body = re.sub(r'^\s*<blockquote>.*?</blockquote>', '', body, count=1, flags=re.S)  # tagline: shown in the hero
    body = re.sub(r'<hr />\s*<p>← .*?</p>\s*$', '', body.rstrip(), flags=re.S)  # the doc's own prev/next line: the site has its own
    prev, nxt = games[i - 1], games[(i + 1) % len(games)]
    return page(g['title'], f'''
<section class="wrap sec doc game-doc">
  <p class="crumbs"><a href="{BASE}games/">The games</a> › Game {i + 1} of {len(games)}</p>
  <div class="game-hero">
    <div><p class="genre">{esc(g["genre"])}</p><h1>{esc(g["title"])}</h1><p class="lead">{esc(g["tag"])}</p>
    <p class="meta">{esc(re.sub(r'[*]', '', g["meta"]))}</p><p class="badges">{badges(g)}</p>
    <div class="cta"><a class="btn btn-play" href="{BASE}play/">▶ Play it now</a><a class="btn btn-ghost" href="{BASE}#download">⬇ Download</a></div></div>
    <div class="crt"><img src="{BASE}media/games/{g["id"]}.gif" alt="{esc(g["title"])} being played by four players" width="640" height="360"></div>
  </div>
  <article class="prose">{body}</article>
  <nav class="pn">
    <a href="{BASE}games/{prev["id"]}/"><span class="muted small">← previous</span><b>{esc(prev["title"])}</b></a>
    <a href="{BASE}games/{nxt["id"]}/" class="r"><span class="muted small">next →</span><b>{esc(nxt["title"])}</b></a>
  </nav>
  <div class="card feedback"><p><b>Played {esc(g["title"])}?</b> Tell us how it felt: too hard, too easy, unclear, or just great. <a href="{REPO}/issues/new?template=playtest.yml&amp;game={urllib.parse.quote(g["title"])}">Send a playtest report</a></p></div>
</section>''', current='games/', desc=f'{g["title"]}: {g["tag"]} A {g["genre"].lower()} for 1 to 4 players in 2600 Ways to Feel Nostalgic.')


def doc_page(fname):
    slug, title = DOC_PAGES[fname]
    text = (DOCS / fname).read_text()
    body = rewrite_links(md(text), f'docs/{fname}')
    body = re.sub(r'<p align="center">(<img [^>]*media/(keyboard|gamepad)\.svg[^>]*>)</p>',
                  lambda m: f'<figure class="ctl {"kb" if m.group(2) == "keyboard" else "pad"}">{m.group(1)}</figure>', body)
    return page(title, f'''
<section class="wrap sec doc">
  <article class="prose">{body}</article>
  <div class="card feedback"><p><b>Still stuck?</b> <a href="{REPO}/issues/new/choose">Ask or report a problem</a> on GitHub. Want to help make this page better? <a href="{BASE}join/#contribute">Join the crew</a>.</p></div>
</section>''', current=slug + '/')


def join_page():
    tests = ''.join(f'<li class="card"><span class="pt-i">{ico(i)}</span><b>{t}</b><span>{d}</span></li>' for i, t, d in PLAYTESTS)
    return page('Join the crew', f'''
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
    <li><b>Get the game.</b> <a href="{BASE}play/">Play in the browser</a> or <a href="{BASE}#download">download it</a>. The newest version is always on this site.</li>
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
</section>''', current='join/', desc='Help make 2600 Ways better: become a playtester or contribute code, art, ideas and guides. Free and open source.')


def not_found():
    return page('Game over', f'''
<section class="wrap sec nf">
  <h1 class="sr">Game over</h1><img class="nf-art" src="{BASE}art/gameover.svg" alt="GAME OVER, with a dizzy cartridge lying on its side">
  <p class="lead">This page ran out of lives.</p>
  <p class="blink">continue? press A</p>
  <div class="cta"><a class="btn btn-play" href="{BASE}">Continue</a><a class="btn btn-ghost" href="{BASE}games/">All games</a></div>
</section>''')


def main():
    global VERSION, VDATE, ASSET_V, NO_BOTS
    VERSION, VDATE, play_html = get_release()
    VDATE = datetime.strptime(VDATE, '%Y-%m-%d').strftime('%-d %B %Y')
    import hashlib
    ASSET_V = hashlib.sha1((SITE / 'style.css').read_bytes() + (SITE / 'site.js').read_bytes()).hexdigest()[:8]
    NO_BOTS = {'vine-runners', 'shaft-rescue'}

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

    games = [parse_game(g) for g in ORDER]

    def write(rel, content):
        p = OUT / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content)

    write('index.html', home(games))
    write('play/index.html', play_page())
    (OUT / 'play' / 'game.html').write_bytes(play_html)
    write('games/index.html', games_index(games))
    for i, g in enumerate(games):
        write(f'games/{g["id"]}/index.html', game_page(g, i, games))
    for fname, (slug, _) in DOC_PAGES.items():
        write(f'{slug}/index.html', doc_page(fname))
    write('join/index.html', join_page())
    write('404.html', not_found())
    urls = ['', 'play/', 'games/', 'join/'] + [f'games/{g["id"]}/' for g in games] + [s + '/' for s, _ in DOC_PAGES.values()]
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + ''.join(f'<url><loc>{ORIGIN}{BASE}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
    # The workers.dev preview has nothing at its root: send it to the site.
    (OUT.parent / 'index.html').write_text(f'<!DOCTYPE html><meta http-equiv="refresh" content="0;url={BASE}"><a href="{BASE}">2600 Ways</a>\n')
    n = sum(1 for _ in OUT.rglob('*') if _.is_file())
    print(f'built {VERSION} ({VDATE}) → {OUT} ({n} files)')


if __name__ == '__main__':
    main()
