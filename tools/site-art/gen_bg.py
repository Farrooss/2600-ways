#!/usr/bin/env python3
"""Generate background SVGs for the 2600 Ways site into site/art/bg/."""
import random, os

OUT = str(__import__("pathlib").Path(__file__).resolve().parents[2] / "site" / "art" / "bg")
BG, PANEL, OUTL, MID, LIGHT = "#1a1b26", "#24283b", "#414868", "#565f89", "#c0caf5"
PURPLE, BLUE, RED, GREEN, YELLOW, CYAN, ORANGE = ("#bb9af7", "#7aa2f7", "#f7768e",
                                                  "#9ece6a", "#e0af68", "#7dcfff", "#ff9e64")

def w(name, s):
    with open(os.path.join(OUT, name), "w") as f:
        f.write(s)
    print(name, len(s.encode()), "bytes")

def f(x):
    return ("%.1f" % x).rstrip("0").rstrip(".")

def sprite(rows, px, x0, y0, fill, extra=""):
    """Turn a list of strings into merged horizontal-run rects."""
    out = []
    for r, row in enumerate(rows):
        c = 0
        while c < len(row):
            if row[c] == "X":
                s = c
                while c < len(row) and row[c] == "X":
                    c += 1
                out.append('<rect x="%s" y="%s" width="%s" height="%s"/>' % (
                    f(x0 + s * px), f(y0 + r * px), f((c - s) * px), f(px)))
            else:
                c += 1
    return '<g fill="%s"%s>%s</g>' % (fill, extra, "".join(out))

# ---------------------------------------------------------------- hero horizon
def hero():
    W, H, HZ = 1600, 500, 340          # horizon line
    VX = 1180                           # vanishing point x / sun centre
    random.seed(2600)
    p = []
    p.append('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" '
             'preserveAspectRatio="xMidYMax slice">' % (W, H))
    p.append("""<style>
.tw{animation:tw 8s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.tw.b{animation-duration:10s;animation-delay:-3s}.tw.c{animation-duration:7s;animation-delay:-5s}
@keyframes tw{0%,60%,100%{opacity:1}75%{opacity:.25}85%{opacity:1}}
.dr{animation:dr 90s linear infinite}
@keyframes dr{from{transform:translateX(0)}to{transform:translateX(-40px)}}
@media (prefers-reduced-motion:reduce){.tw,.dr{animation:none}}
</style>""")
    p.append('<defs>')
    # sun gradient
    p.append('<linearGradient id="sun" x1="0" y1="%d" x2="0" y2="%d" gradientUnits="userSpaceOnUse">'
             '<stop offset="0" stop-color="%s"/><stop offset=".5" stop-color="#e58fc4"/>'
             '<stop offset="1" stop-color="%s"/></linearGradient>' % (HZ - 160, HZ, PURPLE, ORANGE))
    p.append('<radialGradient id="glow" cx=".5" cy=".5" r=".5">'
             '<stop offset="0" stop-color="%s" stop-opacity=".22"/>'
             '<stop offset=".5" stop-color="%s" stop-opacity=".07"/>'
             '<stop offset="1" stop-color="%s" stop-opacity="0"/></radialGradient>' % (PURPLE, PURPLE, PURPLE))
    # horizontal quietness: left side dark, right side fuller
    p.append('<linearGradient id="lr" x1="0" y1="0" x2="1" y2="0">'
             '<stop offset="0" stop-color="#fff" stop-opacity=".12"/>'
             '<stop offset=".45" stop-color="#fff" stop-opacity=".35"/>'
             '<stop offset=".7" stop-color="#fff" stop-opacity="1"/>'
             '<stop offset="1" stop-color="#fff" stop-opacity=".85"/></linearGradient>')
    p.append('<mask id="side" maskUnits="userSpaceOnUse" x="0" y="0" width="%d" height="%d">'
             '<rect width="%d" height="%d" fill="url(#lr)"/></mask>' % (W, H, W, H))
    # grid fade toward horizon
    p.append('<linearGradient id="fd" x1="0" y1="%d" x2="0" y2="%d" gradientUnits="userSpaceOnUse">'
             '<stop offset="0" stop-color="#fff" stop-opacity="0"/>'
             '<stop offset=".35" stop-color="#fff" stop-opacity=".35"/>'
             '<stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>' % (HZ, H))
    p.append('<mask id="fade" maskUnits="userSpaceOnUse" x="0" y="%d" width="%d" height="%d">'
             '<rect y="%d" width="%d" height="%d" fill="url(#fd)"/></mask>' % (HZ, W, H - HZ, HZ, W, H - HZ))
    p.append('<clipPath id="above"><rect width="%d" height="%d"/></clipPath>' % (W, HZ))
    p.append('<clipPath id="floor"><rect y="%d" width="%d" height="%d"/></clipPath>' % (HZ, W, H - HZ))
    p.append('</defs>')

    p.append('<g mask="url(#side)">')
    # stars (denser and brighter on the right)
    stars = []
    for i in range(120):
        x = random.random() ** 0.6 * W
        y = random.random() ** 1.2 * (HZ - 30) + 8
        if 900 < x < 1460 and y > HZ - 190:   # keep the sun's face clear
            continue
        s = random.choice([2, 2, 2, 3, 3, 4])
        o = random.choice([.25, .35, .45, .6])
        cls = ""
        if random.random() < .22:
            cls = ' class="tw %s"' % random.choice(["", "b", "c"])
        stars.append('<rect%s x="%d" y="%d" width="%d" height="%d" opacity="%s"/>' % (cls, x, y, s, s, o))
    p.append('<g fill="%s">%s</g>' % (LIGHT, "".join(stars)))
    # a couple of plus-shaped sparkles
    for (x, y) in [(1030, 70), (1500, 120), (760, 150)]:
        p.append('<g fill="%s" opacity=".5" class="tw b"><rect x="%d" y="%d" width="2" height="8"/>'
                 '<rect x="%d" y="%d" width="8" height="2"/></g>' % (LIGHT, x + 3, y, x, y + 3))

    # sun: glow + striped disc above horizon
    R, CY = 170, HZ + 10
    p.append('<circle cx="%d" cy="%d" r="%d" fill="url(#glow)"/>' % (VX, CY, R * 2.1))
    stripes = []
    y = CY - R + 92
    gap, band = 3, 12
    while y < HZ:
        stripes.append('<rect x="%d" y="%d" width="%d" height="%d"/>' % (VX - R - 2, y, 2 * R + 4, gap))
        y += gap + band
        gap += 2
        band = max(5, band - 1)
    p.append('<mask id="sm" maskUnits="userSpaceOnUse" x="0" y="0" width="%d" height="%d">'
             '<rect width="%d" height="%d" fill="#fff"/><g fill="#000">%s</g></mask>' % (W, H, W, H, "".join(stripes)))
    p.append('<g clip-path="url(#above)"><circle cx="%d" cy="%d" r="%d" fill="url(#sun)" '
             'opacity=".42" mask="url(#sm)"/></g>' % (VX, CY, R))
    # horizon line
    p.append('<rect y="%d" width="%d" height="1.5" fill="%s" opacity=".55"/>' % (HZ - 1, W, PURPLE))
    p.append('<rect x="%d" y="%d" width="%d" height="1" fill="%s" opacity=".35"/>' % (VX - 260, HZ - 1, 520, ORANGE))

    # floor: dark panel tint + grid
    p.append('<rect y="%d" width="%d" height="%d" fill="%s" opacity=".55"/>' % (HZ, W, H - HZ, PANEL))
    g = []
    # verticals converging to (VX, HZ)
    for k in range(-30, 31):
        xb = VX + k * 120
        g.append('<line x1="%d" y1="%d" x2="%d" y2="%d"/>' % (VX + k * 6, HZ, xb, H + 40))
    p.append('<g clip-path="url(#floor)"><g mask="url(#fade)">')
    p.append('<g stroke="%s" stroke-width="1.2" opacity=".5">%s</g>' % (BLUE, "".join(g)))
    # horizontals: perspective spacing, one extra period so the scroll loops
    hz = []
    D = 40.0
    for i in range(1, 40):
        z = i * 0.5
        y = HZ + D * 4 / z
        if y > H + 200:
            continue
        if y - HZ < 2:
            break
        hz.append('<rect y="%s" width="%d" height="1.2"/>' % (f(y), W))
    p.append('<g fill="%s" opacity=".55">%s</g>' % (PURPLE, "".join(hz)))
    p.append('</g></g>')

    # silhouettes: tiny pixel ships and asteroids (#414868)
    ship = ["..X....",
            ".XXX...",
            "XXXXXXX",
            ".XXXXX.",
            "..X.X.."]
    ship2 = ["X......",
             "XX.....",
             "XXXXXX.",
             "XXXXXXX",
             "XXXXXX.",
             "XX.....",
             "X......"]
    rock = [".XXX.",
            "XXXXX",
            "XXX.X",
            "XXXXX",
            ".XX.."]
    rock2 = [".XX.",
             "XXXX",
             ".XX."]
    sil = []
    sil.append('<g class="dr">')
    sil.append(sprite(ship2, 4, 1380, 70, OUTL))
    sil.append(sprite(ship, 3, 860, 210, OUTL))
    sil.append('</g>')
    sil.append(sprite(rock, 4, 1520, 230, OUTL))
    sil.append(sprite(rock2, 3, 1290, 150, OUTL))
    sil.append(sprite(rock2, 3, 640, 90, OUTL))
    sil.append(sprite(rock, 3, 1010, 260, OUTL))
    p.append('<g opacity=".9">%s</g>' % "".join(sil))
    p.append('</g>')
    p.append('</svg>')
    w("hero-horizon.svg", "".join(p))

# ---------------------------------------------------------------- divider tile
def divider():
    px = 2
    walk_a = [".XXX.",
              ".XXo.",
              "XXXXX",
              ".XXX.",
              ".XXX.",
              ".X.X.",
              "X...X"]
    walk_b = [".XXX.",
              ".XXo.",
              ".XXX.",
              "XXXXX",
              ".XXX.",
              ".X.X.",
              ".X.X."]
    def body(rows):
        return [r.replace("o", ".") for r in rows]
    def eye(rows):
        return ["".join("X" if c == "o" else "." for c in r) for r in rows]
    enemy = [".XXX.",
             "XXXXX",
             "XoXoX",
             "XXXXX",
             "X.X.X"]
    coin = [".X.",
            "XXX",
            "XoX",
            "XXX",
            ".X."]
    GY = 21
    p = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 24" width="96" height="24" '
         'shape-rendering="crispEdges">']
    p.append('<rect y="%d" width="96" height="1" fill="%s"/>' % (GY, OUTL))
    p.append('<g fill="%s" opacity=".6"><rect x="6" y="23" width="2" height="1"/>'
             '<rect x="40" y="23" width="2" height="1"/><rect x="70" y="23" width="2" height="1"/></g>' % OUTL)
    players = [(BLUE, 3, walk_a), (RED, 17, walk_b), (GREEN, 39, walk_a), (YELLOW, 53, walk_b)]
    for col, x, rows in players:
        y = GY - 7 * px
        p.append(sprite(body(rows), px, x, y, col))
        p.append(sprite(eye(rows), px, x, y, BG))
    for cx in (30, 67):
        y = 5
        p.append(sprite([r.replace("o", ".") for r in coin], 1.5, cx, y, ORANGE))
        p.append(sprite(["".join("X" if c == "o" else "." for c in r) for r in coin], 1.5, cx, y, "#ffd2a8"))
    ex, ey = 80, GY - 5 * px
    p.append(sprite([r.replace("o", ".") for r in enemy], px, ex, ey, PURPLE))
    p.append(sprite(["".join("X" if c == "o" else "." for c in r) for r in enemy], px, ex, ey, BG))
    p.append('</svg>')
    w("divider-tile.svg", "".join(p))

def dots():
    w("dots.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">'
      '<circle cx="12" cy="12" r=".75" fill="%s" fill-opacity=".5"/></svg>' % OUTL)

def scan():
    w("scanlines.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4" width="4" height="4" '
      'shape-rendering="crispEdges"><rect y="2" width="4" height="2" fill="#000" fill-opacity=".18"/></svg>')

# ---------------------------------------------------------------- footer skyline
FONT = {"2": ["XXX", "..X", "XXX", "X..", "XXX"],
        "6": ["XXX", "X..", "XXX", "X.X", "XXX"],
        "0": ["XXX", "X.X", "X.X", "X.X", "XXX"]}

def skyline():
    W, H = 1600, 120
    random.seed(77)
    p = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="xMidYMax slice" '
         'shape-rendering="crispEdges">' % (W, H)]
    p.append("""<style>
.fl{animation:fl 9s steps(1) infinite}.fl.b{animation-delay:-4s;animation-duration:13s}
@keyframes fl{0%,88%,100%{opacity:1}90%{opacity:.35}92%{opacity:1}}
.sg{animation:sg 6s ease-in-out infinite}
@keyframes sg{0%,100%{opacity:.85}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.fl,.sg{animation:none}}
</style>""")
    cols = [BLUE, RED, GREEN, YELLOW]
    # back layer
    back, front, wins = [], [], {c: [] for c in cols}
    x = 0
    while x < W:
        bw = random.choice([40, 48, 56, 64, 72])
        bh = random.choice([44, 52, 60, 68, 76, 84])
        back.append('<rect x="%d" y="%d" width="%d" height="%d"/>' % (x, H - bh, bw, bh))
        if random.random() < .35:
            back.append('<rect x="%d" y="%d" width="4" height="10"/>' % (x + bw // 2, H - bh - 10))
        x += bw + random.choice([0, 4, 8])
    p.append('<g fill="%s">%s</g>' % (PANEL, "".join(back)))
    # front layer with windows; reserve a spot for the arcade
    AX, AW = 980, 132
    x = -8
    while x < W:
        if AX - 8 <= x + 60 and x < AX + AW:
            x = AX + AW + 4
            continue
        bw = random.choice([32, 40, 48, 56])
        bh = random.choice([20, 28, 32, 40, 48])
        if x + bw > AX - 4 and x < AX:
            bw = max(16, AX - 4 - x)
        front.append('<rect x="%d" y="%d" width="%d" height="%d"/>' % (x, H - bh, bw, bh))
        # windows
        for wy in range(H - bh + 6, H - 8, 8):
            for wx in range(x + 6, x + bw - 6, 10):
                if random.random() < .09:
                    wins[random.choice(cols)].append('<rect x="%d" y="%d" width="4" height="4"/>' % (wx, wy))
        x += bw + random.choice([0, 0, 4])
    # arcade building
    ab = 56
    front.append('<rect x="%d" y="%d" width="%d" height="%d"/>' % (AX, H - ab, AW, ab))
    front.append('<rect x="%d" y="%d" width="%d" height="4"/>' % (AX - 4, H - ab - 4, AW + 8))
    p.append('<g fill="%s" fill-opacity=".6">%s</g>' % (OUTL, "".join(front)))
    # top edge highlight on arcade
    p.append('<rect x="%d" y="%d" width="%d" height="1" fill="%s"/>' % (AX - 4, H - ab - 4, AW + 8, OUTL))
    for c, r in wins.items():
        p.append('<g fill="%s" opacity=".75">%s</g>' % (c, "".join(r)))
    # flicker a few windows
    p.append('<g class="fl" fill="%s" opacity=".8"><rect x="300" y="100" width="4" height="4"/></g>' % YELLOW)
    # arcade sign: frame + pixel "2600"
    sx, sy, spx = AX + 18, H - ab - 34, 3
    sw = 4 * 3 * spx + 3 * spx + 12
    p.append('<g class="sg">')
    p.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" opacity=".18"/>' % (sx - 6, sy - 6, sw + 12, 5 * spx + 24, PURPLE))
    p.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="2"/>' % (sx, sy, sw, 5 * spx + 12, BG, PURPLE))
    tx = sx + 6
    for ch in "2600":
        p.append(sprite(FONT[ch], spx, tx, sy + 6, PURPLE))
        tx += 4 * spx
    p.append('</g>')
    # sign posts
    p.append('<g fill="%s"><rect x="%d" y="%d" width="2" height="8"/><rect x="%d" y="%d" width="2" height="8"/></g>' % (
        OUTL, sx + 8, sy + 5 * spx + 12, sx + sw - 10, sy + 5 * spx + 12))
    # doorway + lit windows in player colours
    p.append('<rect x="%d" y="%d" width="20" height="24" fill="%s"/>' % (AX + AW // 2 - 10, H - 24, BG))
    p.append('<rect x="%d" y="%d" width="20" height="2" fill="%s" opacity=".6"/>' % (AX + AW // 2 - 10, H - 26, PURPLE))
    for i, c in enumerate(cols):
        wx = AX + 10 + i * 30 if i < 2 else AX + AW - 10 - 16 - (3 - i) * 30
        p.append('<rect x="%d" y="%d" width="16" height="12" fill="%s" opacity=".75"/>' % (wx, H - 44, c))
        p.append('<rect x="%d" y="%d" width="16" height="2" fill="%s" opacity=".5"/>' % (wx, H - 36, BG))
    # ground line
    p.append('<rect y="%d" width="%d" height="2" fill="%s"/>' % (H - 2, W, OUTL))
    p.append('</svg>')
    w("footer-skyline.svg", "".join(p))

hero(); divider(); dots(); scan(); skyline()
