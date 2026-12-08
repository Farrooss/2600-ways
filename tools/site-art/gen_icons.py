import math, os, sys

OUT = str(__import__("pathlib").Path(__file__).resolve().parents[2] / "site" / "art" / "icons")
PAL = dict(k="#1a1b26", s="#24283b", o="#414868", w="#c0caf5", p="#bb9af7",
           b="#7aa2f7", r="#f7768e", g="#9ece6a", y="#e0af68", c="#7dcfff", n="#ff9e64")


class G:
    def __init__(s, outline="k"):
        s.px = {}
        s.outline = outline

    def set(s, x, y, ch):
        if 0 <= x < 16 and 0 <= y < 16:
            if ch == ".":
                s.px.pop((x, y), None)
            else:
                s.px[(x, y)] = ch

    def art(s, rows, y0=0, x0=0):
        for j, row in enumerate(rows):
            assert len(row) + x0 <= 16, (row, len(row))
            for i, ch in enumerate(row):
                if ch != " ":
                    if ch == ".":
                        continue
                    s.set(x0 + i, y0 + j, ch)
        return s

    def rect(s, x0, y0, x1, y1, ch):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                s.set(x, y, ch)
        return s

    def disk(s, cx, cy, r, ch):
        for y in range(16):
            for x in range(16):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                    s.set(x, y, ch)
        return s

    def pts(s, pts, ch):
        for x, y in pts:
            s.set(x, y, ch)
        return s

    def svg(s):
        px = dict(s.px)
        if s.outline:
            for y in range(16):
                for x in range(16):
                    if (x, y) in px:
                        continue
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ch = px.get((x + dx, y + dy))
                        if ch and ch.islower():
                            px[(x, y)] = "@"
                            break
        bycol = {}
        for (x, y), ch in px.items():
            col = PAL[s.outline] if ch == "@" else PAL[ch.lower()]
            bycol.setdefault(col, []).append((x, y))
        parts = []
        for col, cells in bycol.items():
            cs = set(cells)
            d = []
            for y in range(16):
                x = 0
                while x < 16:
                    if (x, y) in cs:
                        x1 = x
                        while (x1 + 1, y) in cs:
                            x1 += 1
                        d.append(f"M{x} {y}h{x1-x+1}v1h-{x1-x+1}z")
                        x = x1 + 1
                    else:
                        x += 1
            parts.append(f'<path fill="{col}" d="{"".join(d)}"/>')
        # outline first so fills sit above
        order = sorted(parts, key=lambda p: 0 if (s.outline and PAL[s.outline] in p and p.count("fill") == 1 and False) else 1)
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">'
                + "".join(order) + "</svg>\n")


icons = {}


def icon(name):
    def deco(f):
        icons[name] = f
        return f
    return deco


@icon("coop")
def _():
    left = [
        "........",
        "......Y.",
        ".......w",
        ".......w",
        "..ww...b",
        ".wwww..b",
        ".wwkw.b.",
        "..ww..b.",
        ".bbbbbb.",
        ".bbbbb..",
        ".bbbbb..",
        ".bbbbb..",
        "..b.b...",
        "..b.b...",
    ]
    g = G()
    sw = {"b": "g"}
    for y, row in enumerate(left):
        for x, ch in enumerate(row):
            if ch != ".":
                g.set(x, y, ch)
                g.set(15 - x, y, sw.get(ch, ch))
    return g


@icon("versus")
def _():
    g = G()
    def sword(m, hilt):
        for y in range(16):
            for x in range(16):
                d, s = x - y, x + y
                ch = None
                if d in (0, 1) and 2 <= s <= 20:
                    ch = "w" if d == 0 else "c"
                elif s in (21, 22) and -2 <= d <= 3:
                    ch = hilt
                elif d in (0, 1) and 23 <= s <= 24:
                    ch = "o"
                elif 25 <= s <= 26 and 0 <= d <= 1:
                    ch = hilt
                if ch:
                    g.set(15 - x if m else x, y, ch)
    sword(True, "b")
    sword(False, "r")
    return g


def small_pad(g, y0):
    g.art([
        "..pppppppppppp..",
        ".ppkppppppppypp.",
        ".pkkkppooppbprp.",
        ".ppkppppppppgpp.",
        ".pppppppppppppp.",
        ".pppp......pppp.",
    ], y0)


@icon("turns")
def _():
    g = G()
    g.art([
        "................",
        ".....cccccc.....",
        "....cc....cc....",
        "...cc......cc...",
        "...c.....ccccc..",
        "..ccc.....ccc...",
        "...c.......c....",
    ])
    g.art([
        "..pppppppppppp..",
        ".ppkppppppppypp.",
        ".pkkkppooppbprp.",
        ".ppkppppppppgpp.",
        ".pppp......pppp.",
    ], 9)
    return g


@icon("split")
def _():
    g = G()
    g.rect(1, 2, 14, 13, "o")
    g.rect(2, 3, 7, 7, "b"); g.rect(8, 3, 13, 7, "r")
    g.rect(2, 8, 7, 12, "g"); g.rect(8, 8, 13, 12, "y")
    g.rect(7, 3, 8, 12, "k"); g.rect(2, 7, 13, 8, "k")
    for x, y in ((3, 4), (9, 4), (3, 9), (9, 9)):
        g.set(x, y, "w")
    return g


@icon("bot")
def _():
    return G().art([
        "................",
        ".......yy.......",
        ".......oo.......",
        "...wwwwwwwwww...",
        "..wwwwwwwwwwww..",
        "..wssssssssssw..",
        ".owsccssssccswo.",
        ".owsccssssccswo.",
        ".owsssssssssswo.",
        "..wsscsssscssw..",
        "..wsssccccsssw..",
        "..wwwwwwwwwwww..",
        "...wwwwwwwwww...",
        ".....oooooo.....",
    ])


@icon("gamepad")
def _():
    return G().art([
        "................",
        "................",
        "................",
        "...pppppppppp...",
        "..pppppppppppp..",
        ".ppkpppppppyppp.",
        ".pkkkppooppbprp.",
        ".ppkpppppppgppp.",
        ".pppppppppppppp.",
        ".pppppppppppppp.",
        ".ppppp....ppppp.",
        ".pppp......pppp.",
        "..pp........pp..",
    ])


@icon("joystick")
def _():
    return G().art([
        "................",
        "......rrrr......",
        ".....rwwrrr.....",
        ".....rwrrrr.....",
        ".....rrrrrr.....",
        "......rrrr......",
        ".......ww.......",
        ".......ww.......",
        ".......ww.......",
        "..ppppoooopppp..",
        ".pppppppppprpbp.",
        ".pppppppppppppp.",
        ".oooooooooooooo.",
        ".oooooooooooooo.",
    ])


@icon("wrench")
def _():
    g = G()
    for y in range(16):
        for x in range(16):
            dx, dy = x - 10.5, y - 4.5
            if dx * dx + dy * dy <= 3.6 ** 2:
                g.set(x, y, "w")
            if abs(x + y - 14) <= 1 and 1 <= x <= 9 and y <= 14:
                g.set(x, y, "w")
    # slot opening toward top-right
    for x, y in ((11, 4), (12, 3), (13, 2), (14, 1), (12, 4), (11, 3), (13, 3), (12, 2), (14, 2), (13, 1)):
        g.set(x, y, ".")
    g.set(10, 5, "c"); g.set(9, 6, "c")
    g.set(3, 11, "o")
    return g


@icon("bug")
def _():
    return G().art([
        "................",
        ".....o....o.....",
        "......o..o......",
        "......oooo......",
        ".....owoowo.....",
        "....rrrkkrrr....",
        ".o.rrrrkkrrrr.o.",
        "..rkkrrkkrrkkr..",
        "..rkkrrkkrrkkr..",
        ".orrrrrkkrrrrro.",
        "..rrkrrkkrrkrr..",
        "...rrrrkkrrrr...",
        "..o.rrrkkrrr.o..",
        ".....rrrrrr.....",
    ])


@icon("idea")
def _():
    g = G()
    g.disk(7.5, 5.5, 4.6, "y")
    g.art([
        ".....yyyyyy.....",
        "......yyyy......",
        "......wwww......",
        "......oooo......",
        "......wwww......",
        ".......oo.......",
    ], 9)
    g.pts([(5, 3), (5, 4), (6, 3)], "w")
    g.pts([(1, 1), (14, 1), (0, 6), (15, 6), (1, 10), (14, 10)], "Y")
    return g


@icon("code")
def _():
    g = G()
    g.rect(1, 2, 14, 13, "k")
    g.rect(1, 2, 14, 4, "p")
    g.set(3, 3, "r"); g.set(5, 3, "y"); g.set(7, 3, "g")
    lt = [(5, 6), (4, 7), (3, 8), (2, 9), (3, 10), (4, 11), (5, 12)]
    lt = [(x + 1, y) for x, y in lt]
    g.pts(lt, "c"); g.pts([(15 - x, y) for x, y in lt], "c")
    g.pts([(9, 6), (9, 7), (8, 8), (8, 9), (7, 10), (7, 11), (6, 12)], "g")
    return g


@icon("palette")
def _():
    g = G()
    for y in range(16):
        for x in range(16):
            if ((x - 6.5) / 6.0) ** 2 + ((y - 9.5) / 4.8) ** 2 <= 1:
                g.set(x, y, "y")
    g.rect(1, 11, 2, 12, ".")  # notch
    g.pts([(8, 12), (9, 12), (8, 13), (9, 13)], ".")  # thumb hole
    g.pts([(3, 7), (4, 7), (3, 8), (4, 8)], "r")
    g.pts([(6, 6), (7, 6), (6, 7), (7, 7)], "b")
    g.pts([(10, 7), (11, 7), (10, 8), (11, 8)], "g")
    g.pts([(5, 10), (6, 10), (5, 11), (6, 11)], "p")
    # music note
    g.pts([(13, 0), (13, 1), (13, 2), (13, 3), (13, 4), (14, 1), (15, 2)], "C")
    g.pts([(11, 4), (12, 4), (11, 5), (12, 5), (13, 5)], "C")
    return g


@icon("book")
def _():
    return G().art([
        "................",
        "................",
        "................",
        "..www......www..",
        "..wwwww..wwwww..",
        ".bwwwwwoowwwwwb.",
        ".bwooowoowooowb.",
        ".bwwwwwoowwwwwb.",
        ".bwooowoowooowb.",
        ".bwwwwwoowwwwwb.",
        ".bwooowoowooowb.",
        ".bwwwwwoowwwwwb.",
        ".bbbbbbbbbbbbbb.",
        "......bbbb......",
    ])


@icon("megaphone")
def _():
    g = G()
    for x in range(3, 11):
        h = 1.6 + (x - 3) * 0.62
        for y in range(16):
            if abs(y + 0.5 - 7.5) <= h:
                g.set(x, y, "n")
    g.rect(1, 6, 2, 8, "o")
    g.rect(10, 2, 10, 13, "y")
    g.pts([(5, 10), (5, 11), (6, 11), (6, 12)], "o")
    g.pts([(12, 5), (13, 6), (13, 7), (13, 8), (12, 9)], "C")
    g.pts([(14, 3), (15, 4), (15, 5), (15, 6), (15, 7), (15, 8), (15, 9), (14, 10)], "C")
    return g


@icon("download")
def _():
    return G().art([
        "................",
        "......cccc......",
        "......cccc......",
        "......cccc......",
        "......cccc......",
        "......cccc......",
        "...cccccccccc...",
        "....cccccccc....",
        ".....cccccc.....",
        ".ww...cccc...ww.",
        ".ww....cc....ww.",
        ".ww..........ww.",
        ".wwwwwwwwwwwwww.",
        ".wwwwwwwwwwwwww.",
    ])


@icon("play")
def _():
    g = G()
    g.disk(7.5, 7.5, 6.9, "g")
    for x, (a, b) in zip(range(5, 12), ((4, 11), (4, 11), (5, 10), (5, 10), (6, 9), (6, 9), (7, 8))):
        for y in range(a, b + 1):
            g.set(x, y, "w")
    return g


@icon("desktop")
def _():
    g = G()
    g.rect(1, 1, 14, 11, "o")
    g.rect(2, 2, 13, 10, "b")
    g.rect(2, 8, 13, 10, "g")
    g.pts([(5, 7), (6, 7), (7, 7), (6, 6)], "g")
    g.pts([(10, 3), (11, 3), (10, 4), (11, 4)], "y")
    g.rect(6, 12, 9, 12, "o")
    g.rect(4, 13, 11, 13, "o")
    return g


@icon("laptop")
def _():
    g = G()
    g.rect(2, 2, 13, 10, "o")
    g.rect(3, 3, 12, 9, "p")
    g.pts([(4, 4), (5, 4), (4, 5)], "w")
    g.rect(1, 11, 14, 12, "w")
    g.rect(6, 11, 9, 11, "o")
    return g


@icon("handheld")
def _():
    g = G()
    g.rect(1, 4, 14, 11, "o")
    g.pts([(1, 4), (14, 4)], ".")
    g.rect(1, 12, 3, 12, "o"); g.rect(12, 12, 14, 12, "o")
    g.rect(5, 5, 10, 10, "b")
    g.pts([(6, 6), (7, 6)], "c")
    g.rect(5, 9, 10, 10, "g")
    for cx in (2, 12):
        g.rect(cx, 5, cx + 1, 6, "k")
    g.pts([(3, 8), (2, 9), (3, 9), (4, 9), (3, 10)], "k")
    g.pts([(12, 8), (13, 9), (11, 9), (12, 10)], "w")
    g.set(12, 8, "y"); g.set(13, 9, "r"); g.set(11, 9, "b"); g.set(12, 10, "g")
    return g


@icon("phone")
def _():
    g = G()
    g.rect(4, 1, 11, 14, "o")
    g.rect(5, 3, 10, 12, "k")
    g.rect(7, 2, 8, 2, "k")
    g.pts([(5, 4), (6, 4)], "r"); g.pts([(7, 4), (8, 4)], "y"); g.pts([(9, 4), (10, 4)], "g")
    g.pts([(5, 5), (6, 5)], "b"); g.pts([(9, 5), (10, 5)], "p")
    g.set(8, 8, "w")
    g.rect(6, 11, 8, 11, "c")
    g.rect(7, 13, 8, 13, "w")
    return g


@icon("globe")
def _():
    g = G()
    g.disk(7.5, 7.5, 6.8, "b")
    g.art([
        "................",
        "................",
        "....gggg........",
        "...ggggggg..g...",
        "..gggggg....gg..",
        "..ggggg.....ggg.",
        "....gg......ggg.",
        ".....gg.....gg..",
        "......ggg.......",
        "......gggg...gg.",
        ".......ggg..ggg.",
        ".......gg...ggg.",
        "........g.......",
    ])
    for (x, y) in list(g.px):
        if (x - 7.5) ** 2 + (y - 7.5) ** 2 > 6.8 ** 2:
            g.set(x, y, ".")
    g.pts([(4, 3), (3, 4)], "c")
    return g


@icon("penguin")
def _():
    return G().art([
        "................",
        "......bbbb......",
        ".....bbbbbb.....",
        "....bbwwwwbb....",
        "....bwkwwkwb....",
        "....brwnnwrb....",
        "...bbwwnnwwbb...",
        "..bbbwwwwwwbbb..",
        "..bbbwwwwwwbbb..",
        "..bbbwwwwwwbbb..",
        "...bbwwwwwwbb...",
        "....bwwwwwwb....",
        "....bbwwwwbb....",
        "...nnn....nnn...",
    ])


@icon("heart")
def _():
    base = [".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."]
    g = G()
    for j, row in enumerate(base):
        for i, ch in enumerate(row):
            if ch == "r":
                g.rect(1 + 2 * i, 2 + 2 * j, 2 + 2 * i, 3 + 2 * j, "r")
    g.pts([(3, 4), (4, 4), (3, 5)], "w")
    return g


@icon("coin")
def _():
    g = G()
    g.disk(7, 8.5, 6.2, "y")
    for (x, y) in list(g.px):
        if (x - 7) ** 2 + (y - 8.5) ** 2 > 4.6 ** 2 and x + y > 15:
            g.set(x, y, "n")
    g.rect(6, 6, 7, 11, "n")
    g.pts([(3, 6), (3, 7), (4, 5), (5, 4)], "w")
    g.pts([(13, 0), (13, 1), (12, 2), (11, 2), (14, 2), (15, 2), (13, 3), (13, 4)], "W")
    return g


@icon("star")
def _():
    return G().art([
        "................",
        ".......yy.......",
        ".......yy.......",
        "......yyyy......",
        "......yyyy......",
        ".yyyyyyyyyyyyyy.",
        "..yyyyyyyyyyyy..",
        "...yyykyykyyy...",
        "....yyyyyyyy....",
        "....yyyyyyyy....",
        "...yyyyyyyyyy...",
        "...yyyy..yyyy...",
        "..yyy......yyy..",
        "..y..........y..",
    ])


names = sys.argv[1:] or list(icons)
for name in names:
    g = icons[name]()
    svg = g.svg()
    with open(os.path.join(OUT, name + ".svg"), "w") as f:
        f.write(svg)
    print(name, len(svg))

cells = "".join(f'<figure><img src="{n}.svg" alt=""><figcaption>{n}.svg</figcaption></figure>' for n in icons)
html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>2600 Ways icons preview</title>
<style>
body{{margin:0;padding:24px;background:#1a1b26;color:#c0caf5;font:13px monospace}}
.grid{{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}}
figure{{margin:0;background:#24283b;border-radius:8px;padding:14px;text-align:center}}
img{{width:48px;height:48px;image-rendering:pixelated;display:block;margin:0 auto 8px}}
.big img{{width:96px;height:96px}}
</style></head><body>
<div class="grid">{cells}</div>
</body></html>
"""
with open(os.path.join(OUT, "preview.html"), "w") as f:
    f.write(html)
