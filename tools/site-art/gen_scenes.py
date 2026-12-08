#!/usr/bin/env python3
"""Generate pixel-art scene SVGs for the 2600 Ways site (site/art/*.svg)."""
import os, sys

OUT = sys.argv[1]

BG = '#1a1b26'; PANEL = '#24283b'; OUTL = '#414868'; MID = '#565f89'
LIGHT = '#c0caf5'; PURPLE = '#bb9af7'; BLUE = '#7aa2f7'; RED = '#f7768e'
GREEN = '#9ece6a'; YELLOW = '#e0af68'; CYAN = '#7dcfff'; ORANGE = '#ff9e64'
INK = '#15161f'
SKIN = '#e8b48a'; SKIN_D = '#c48a66'


class S:
    def __init__(self, vb):
        self.vb = vb
        self.parts = []
        self.defs = []
        self.style = ''

    def r(self, x, y, w, h, fill, op=None, cls=None):
        a = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"'
        if op is not None:
            a += f' opacity="{op}"'
        if cls:
            a += f' class="{cls}"'
        self.parts.append(a + '/>')

    def raw(self, s):
        self.parts.append(s)

    def sprite(self, rows, x0, y0, cmap, scale=1):
        for j, row in enumerate(rows):
            i = 0
            while i < len(row):
                ch = row[i]
                if ch in '. ':
                    i += 1
                    continue
                k = i
                while k < len(row) and row[k] == ch:
                    k += 1
                fill = cmap[ch]
                op = None
                if isinstance(fill, tuple):
                    fill, op = fill
                o = f' opacity="{op}"' if op is not None else ''
                self.parts.append(f'<rect x="{x0 + i*scale}" y="{y0 + j*scale}" width="{(k-i)*scale}" '
                                  f'height="{scale}" fill="{fill}"{o}/>')
                i = k

    def svg(self, label):
        d = '<defs>' + ''.join(self.defs) + '</defs>' if self.defs else ''
        st = f'<style>{self.style}</style>' if self.style else ''
        body = '\n'.join(self.parts)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{self.vb}" '
                f'shape-rendering="crispEdges" role="img" aria-label="{label}">\n'
                f'<title>{label}</title>\n{st}{d}\n{body}\n</svg>\n')


def glow_filter(s, fid, sd):
    s.defs.append(f'<filter id="{fid}" x="-50%" y="-50%" width="200%" height="200%">'
                  f'<feGaussianBlur stdDeviation="{sd}"/></filter>')


FONT = {
    'G': [".###", "#...", "#.##", "#..#", ".###"],
    'A': [".##.", "#..#", "####", "#..#", "#..#"],
    'M': ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
    'E': ["####", "#...", "###.", "#...", "####"],
    'O': [".##.", "#..#", "#..#", "#..#", ".##."],
    'V': ["#...#", "#...#", ".#.#.", ".#.#.", "..#.."],
    'R': ["###.", "#..#", "###.", "#.#.", "#..#"],
    '2': ["###", "..#", "###", "#..", "###"],
    '6': ["###", "#..", "###", "#.#", "###"],
    '0': ["###", "#.#", "#.#", "#.#", "###"],
    ' ': ["..", "..", "..", "..", ".."],
}


def text_width(t, scale):
    return (sum(len(FONT[c][0]) for c in t) + len(t) - 1) * scale


def text(s, t, x, y, color, scale=1):
    for c in t:
        g = FONT[c]
        s.sprite(g, x, y, {'#': color}, scale)
        x += (len(g[0]) + 1) * scale


SPARK = [".#.", "###", ".#."]


# ---------------------------------------------------------------- couch
def couch():
    s = S('0 0 160 90')
    glow_filter(s, 'g', 5)
    glow_filter(s, 'g2', 2)
    s.raw(f'<rect x="34" y="0" width="92" height="40" fill="{BLUE}" opacity="0.25" filter="url(#g)"/>')
    s.raw(f'<rect x="14" y="44" width="132" height="30" fill="{PURPLE}" opacity="0.10" filter="url(#g)"/>')
    # TV unit + console
    s.r(30, 36, 100, 7, PANEL)
    s.r(30, 36, 100, 1, MID)
    s.r(30, 42, 100, 1, OUTL)
    s.r(32, 43, 3, 2, OUTL); s.r(125, 43, 3, 2, OUTL)
    s.r(70, 38, 20, 3, OUTL); s.r(71, 39, 2, 1, CYAN)
    for i, c in enumerate([BLUE, RED, GREEN, YELLOW]):
        s.r(76 + i*3, 39, 2, 1, c)
    # TV
    s.r(41, 1, 78, 34, OUTL)
    s.r(40, 2, 80, 32, OUTL)
    s.r(41, 1, 78, 1, MID)
    s.r(42, 3, 76, 30, PANEL)
    s.r(48, 35, 6, 1, MID); s.r(106, 35, 6, 1, MID)
    sx, sy, sw, sh = 44, 4, 72, 26
    s.r(sx, sy, sw, sh, '#16182a')
    s.raw(f'<rect x="{sx+6}" y="{sy+4}" width="{sw-12}" height="{sh-8}" fill="{BLUE}" opacity="0.12" filter="url(#g2)"/>')
    cols = [PURPLE, CYAN, ORANGE]
    for row in range(3):
        off = 2 if row % 2 else 0
        for i in range(10):
            x = sx + 3 + off + i*7
            if x + 5 > sx + sw - 2 or (row, i) in [(2, 3), (1, 6), (2, 7), (0, 4)]:
                continue
            s.r(x, sy + 3 + row*3, 6, 2, cols[row])
            s.r(x, sy + 3 + row*3, 6, 1, '#ffffff', 0.25)
    for (x, y) in [(66, 17), (93, 20)]:
        s.r(x, y, 2, 2, LIGHT)
        s.r(x - 2, y + 2, 1, 1, LIGHT, 0.4); s.r(x - 4, y + 4, 1, 1, LIGHT, 0.2)
    for i, c in enumerate([BLUE, RED, GREEN, YELLOW]):
        s.r(sx + 5 + i*17, sy + sh - 4, 10, 2, c)
    s.r(78, 13, 1, 1, YELLOW); s.r(81, 12, 1, 1, YELLOW); s.r(80, 15, 1, 1, ORANGE)
    for y in range(sy + 1, sy + sh, 2):
        s.r(sx, y, sw, 1, '#000', 0.16)
    s.r(sx + 2, sy + 1, 10, 1, '#fff', 0.15)
    s.r(sx + 1, sy + 2, 1, 6, '#fff', 0.10)
    s.r(114, 31, 2, 1, GREEN)

    HAIRS = [('#9a6447', '#c98a5f', '#7a4f38'), ('#4a4f73', '#8a92c0', '#363a57'),
             (ORANGE, '#ffc49a', '#d9804e'), (PURPLE, '#dcc6ff', '#9b80d0')]
    heads = [
        ["..H.HH..", ".HhhhhH.", "hhhhhhhh", "hdhhhhdh", "shhhhhhs", ".hhhhhh.", "..hhhh.."],
        ["..HHHH..", ".Hhhhhh.", "hhhhhhhh", "hhhhhhhh", "shhhhhhs", ".hhhhhh.", "...RR...", "...hh...", "...dd..."],
        [".H.HH.H.", ".hhhhhh.", "hhhhhhhh", "hhhhhhhh", "shhhhhhs", ".hhhhhh.", "..hhhh.."],
        ["...HH...", "..HhhH..", ".HHHHHH.", "hhhhhhhh", "shhhhhhs", ".hhhhhh.", "..hhhh.."],
    ]
    torso = ["..cccccccc..", ".cccccccccc.", "cccccccccccc", "cCcccccccccC"]
    pad = ["kkkkkk", "kLkkLk", "sk..ks"]
    players = [(30, BLUE, '#5a7fd0', 1), (63, RED, '#c95870', -1),
               (97, GREEN, '#77a84d', 1), (130, YELLOW, '#b88a4c', -1)]
    hy = 44
    pads = [((cx + 6) if side == 1 else (cx - 18), hy + 8) for (cx, _, _, side) in players]
    for i, (px, py) in enumerate(pads):
        tx = 72 + i*5
        ax = px + 6
        s.raw(f'<path d="M{ax} {py+6} C{ax} {py+16} {tx} {py-2} {tx} 41" fill="none" stroke="#0f1018" stroke-width="1.2"/>')
    for i, (cx, col, shade, side) in enumerate(players):
        h, hl, hd = HAIRS[i]
        s.sprite(torso, cx - 12, hy + 14, {'c': col, 'C': shade}, 2)
        s.sprite(heads[i], cx - 8, hy - (2 if i == 3 else 0), {'H': hl, 'h': h, 'd': hd, 's': SKIN_D, 'R': col}, 2)
        s.r(cx - 4, hy + 2, 8, 1, '#ffffff', 0.2)
        px, py = pads[i]
        s.r(px + 4, py + 5, 4, 7, shade)
        s.r(px + 4, py + 5, 4, 1, col)
        s.sprite(pad, px, py, {'k': '#2a2e45', 'L': col, 's': SKIN}, 2)
        s.r(px, py, 12, 1, MID)
    # couch back
    cy = 64
    s.r(6, cy + 2, 148, 19, '#3d3556')
    s.r(8, cy - 1, 144, 6, '#5b4f80')
    s.r(7, cy, 146, 4, '#5b4f80')
    s.r(9, cy - 2, 142, 1, '#7a6ba8')
    s.r(8, cy - 1, 144, 1, '#6b5d96')
    s.r(7, cy + 4, 146, 1, '#322b47')
    for row, y in enumerate((cy + 11,)):
        for x in range(22, 146, 23):
            s.r(x, y, 1, 1, '#2b253d')
            s.r(x - 1, y - 1, 1, 1, '#4c4368'); s.r(x + 1, y + 1, 1, 1, '#4c4368')
    for ax in (1, 147):
        s.r(ax, cy + 3, 12, 19, '#4c4368')
        s.r(ax + 1, cy + 2, 10, 1, '#7a6ba8')
        s.r(ax, cy + 3, 12, 2, '#6b5d96')
    s.r(12, cy + 5, 1, 17, '#322b47'); s.r(147, cy + 5, 1, 17, '#322b47')
    s.r(1, 84, 158, 2, '#2b253d')
    s.r(5, 86, 3, 2, OUTL); s.r(152, 86, 3, 2, OUTL); s.r(78, 86, 4, 2, OUTL)
    s.r(3, 88, 154, 1, '#000', 0.25)
    s.r(16, cy - 2, 128, 1, BLUE, 0.4)
    return s.svg('Four friends on a couch playing together in front of a glowing TV')


# ---------------------------------------------------------------- cabinet
def cabinet():
    s = S('0 0 80 140')
    glow_filter(s, 'g', 3)
    glow_filter(s, 'gs', 4)
    s.style = (
        '.coin{animation:coin 3.6s ease-in-out infinite}'
        '.coinglow{animation:coinglow 3.6s ease-in-out infinite}'
        '.scr{animation:scr 7s steps(1,end) infinite}'
        '@keyframes coin{0%,100%{opacity:.55}50%{opacity:1}}'
        '@keyframes coinglow{0%,100%{opacity:.15}50%{opacity:.6}}'
        '@keyframes scr{0%,100%{opacity:1}48%{opacity:.93}50%{opacity:1}}'
        '@media (prefers-reduced-motion:reduce){.coin,.coinglow,.scr{animation:none}}'
    )
    s.r(6, 135, 68, 2, '#000', 0.3)
    body = '#2b2f47'
    # marquee
    s.r(10, 4, 60, 18, OUTL)
    s.r(11, 3, 58, 1, MID)
    s.r(12, 6, 56, 14, '#2a2140')
    s.raw(f'<rect x="14" y="7" width="52" height="12" fill="{PURPLE}" opacity="0.35" filter="url(#g)"/>')
    tw = text_width('2600', 2)
    text(s, '2600', 40 - tw // 2 + 1, 8, '#7d5fb8', 2)
    text(s, '2600', 40 - tw // 2, 8, PURPLE, 2)
    s.r(16, 9, 1, 1, LIGHT, 0.7); s.r(63, 16, 1, 1, LIGHT, 0.7)
    # upper body
    s.r(12, 22, 56, 46, body)
    s.r(12, 22, 2, 46, OUTL); s.r(66, 22, 2, 46, '#20233a')
    s.r(15, 24, 50, 40, '#1d2033')
    s.r(15, 24, 50, 1, OUTL)
    s.raw(f'<rect x="17" y="26" width="46" height="35" fill="{CYAN}" opacity="0.30" filter="url(#gs)" class="scr"/>')
    s.raw('<g class="scr">')
    s.r(18, 27, 44, 33, '#141726')
    # night road scene
    s.r(18, 27, 44, 6, '#1d1f3a')
    s.r(18, 33, 44, 5, '#2a2550')
    s.r(18, 38, 44, 3, '#43306a')
    s.r(50, 30, 4, 4, YELLOW); s.r(49, 31, 6, 2, YELLOW); s.r(51, 30, 2, 1, '#fff2cc')
    for (x, y) in [(22, 29), (31, 31), (40, 28), (58, 33), (26, 35)]:
        s.r(x, y, 1, 1, LIGHT, 0.8)
    hills = ["......##...........###.......",
             "....######.......#######.....",
             "..##########...###########...",
             "##############################"]
    s.sprite(hills, 18, 37, {'#': '#3d59a1'})
    s.r(48, 41, 14, 1, '#3d59a1')
    s.r(18, 41, 44, 19, '#2b3a28')
    for y in range(43, 60, 3):
        s.r(18, y, 44, 1, '#344a2e')
    for k, y in enumerate(range(41, 60)):
        half = 1 + k * 1.15
        x1 = round(40 - half); w = round(half * 2)
        s.r(x1, y, w, 1, '#2b2f47')
        edge = RED if (y // 2) % 2 else LIGHT
        s.r(x1 - 1, y, 1, 1, edge)
        s.r(x1 + w, y, 1, 1, edge)
        if (y // 3) % 2 == 0:
            s.r(40, y, 1, 1, YELLOW)
    car = [".cc.", "cccc", "kccK"]
    for i, c in enumerate([BLUE, RED, GREEN, YELLOW]):
        s.sprite(car, 25 + i * 8, 55, {'c': c, 'k': INK, 'K': INK})
    s.sprite([".c.", "ccc"], 39, 46, {'c': PURPLE})
    for y in range(28, 60, 2):
        s.r(18, y, 44, 1, '#000', 0.14)
    s.r(19, 28, 8, 1, '#fff', 0.18)
    s.raw('</g>')
    s.r(20, 65, 40, 1, '#20233a')
    # control panel
    s.r(6, 68, 68, 3, MID)
    s.r(5, 71, 70, 8, OUTL)
    s.r(5, 79, 70, 2, '#2f3352')
    s.r(7, 68, 66, 1, '#7a84b3')
    s.r(18, 64, 2, 6, '#8089b3')
    s.r(16, 61, 6, 4, RED); s.r(17, 60, 4, 1, RED); s.r(17, 61, 2, 1, '#ffb3c0')
    s.r(15, 70, 8, 1, '#2f3352')
    btn = [".bb.", "bbbb", "BBBB"]
    for (x, c, sh) in [(32, BLUE, '#4f6fc0'), (40, GREEN, '#6d9a43'), (48, YELLOW, '#a97f43'), (56, RED, '#b95168')]:
        s.sprite(btn, x, 67, {'b': c, 'B': sh})
        s.r(x + 1, 67, 1, 1, '#fff', 0.5)
    s.r(5, 74, 70, 1, PURPLE, 0.6)
    s.r(5, 76, 70, 1, CYAN, 0.4)
    # lower body
    s.r(10, 81, 60, 52, body)
    s.r(10, 81, 2, 52, OUTL); s.r(68, 81, 2, 52, '#20233a')
    for i, c in enumerate([PURPLE, BLUE, CYAN]):
        s.r(12, 86 + i*3, 56, 1, c, 0.35)
    # coin door
    s.r(24, 98, 32, 26, '#1f2236')
    s.r(24, 98, 32, 1, MID); s.r(24, 98, 1, 26, MID)
    s.r(55, 98, 1, 26, '#15172a'); s.r(24, 123, 32, 1, '#15172a')
    for x in (30, 45):
        s.raw(f'<rect x="{x-3}" y="101" width="11" height="14" fill="{ORANGE}" filter="url(#g)" class="coinglow"/>')
        s.r(x, 102, 5, 10, '#2f3352')
        s.r(x + 2, 103, 1, 6, ORANGE, cls='coin')
        s.r(x, 113, 5, 2, '#14151f')
        s.r(x + 1, 113, 3, 1, OUTL)
    s.sprite([".yy.", "yYyy", "yYyy", ".yy."], 38, 117, {'y': YELLOW, 'Y': '#fff2cc'})
    s.r(39, 104, 2, 2, MID)
    s.r(10, 129, 60, 4, '#20233a')
    s.r(8, 133, 64, 2, OUTL)
    return s.svg('An arcade cabinet with a glowing screen and a lit coin slot')


# ---------------------------------------------------------------- game over
def gameover():
    s = S('0 0 120 80')
    glow_filter(s, 'g', 2.5)
    s.style = (
        '.blink{animation:blink 4s ease-in-out infinite}'
        '.star{animation:star 3s ease-in-out infinite}'
        '.star2{animation:star 3s ease-in-out 1.5s infinite}'
        '@keyframes blink{0%,100%{opacity:1}50%{opacity:.55}}'
        '@keyframes star{0%,100%{opacity:.25}50%{opacity:1}}'
        '@media (prefers-reduced-motion:reduce){.blink,.star,.star2{animation:none}}'
    )
    t = 'GAME OVER'
    tw = text_width(t, 2)
    x0 = (120 - tw) // 2
    s.raw('<g class="blink">')
    s.raw('<g filter="url(#g)" opacity="0.6">')
    text(s, t, x0, 6, RED, 2)
    s.raw('</g>')
    text(s, t, x0, 7, '#a64e63', 2)
    text(s, t, x0, 6, RED, 2)
    s.raw('</g>')
    s.r(8, 69, 104, 1, OUTL)
    for x in range(12, 110, 8):
        s.r(x, 72, 4, 1, OUTL, 0.6)
    s.r(30, 68, 62, 1, '#000', 0.35)
    s.r(34, 69, 54, 1, '#000', 0.25)
    bx, by, bw, bh = 36, 40, 54, 28
    s.r(bx, by + 1, bw, bh - 1, '#4a5178')
    s.r(bx + 1, by, bw - 2, 1, '#7a84b3')
    s.r(bx, by + 1, 1, bh - 2, '#6a739f')
    s.r(bx, by + bh - 1, bw, 1, '#2f3352')
    s.r(bx + bw - 1, by + 1, 1, bh - 1, '#2f3352')
    for i in range(4):
        s.r(bx + bw - 10 + i*2, by + 3, 1, bh - 6, '#363c5c')
    s.r(bx - 6, by + 6, 6, bh - 12, '#2f3352')
    s.r(bx - 6, by + 6, 6, 1, MID)
    for i in range(5):
        s.r(bx - 5, by + 8 + i*2, 4, 1, YELLOW)
    lx, ly, lw, lh = bx + 6, by + 4, 34, bh - 9
    s.r(lx, ly, lw, lh, PURPLE)
    s.r(lx, ly, lw, 1, '#dcc6ff')
    s.r(lx, ly + lh - 1, lw, 1, '#8f73c4')
    s.r(lx + 2, ly + 3, lw - 4, 1, '#d6c2ff')
    s.r(lx + 2, ly + lh - 4, lw - 4, 1, '#9b80d0')
    xe = ["#.#", ".#.", "#.#"]
    s.sprite(xe, lx + 9, ly + 6, {'#': INK})
    s.sprite(xe, lx + 21, ly + 6, {'#': INK})
    s.sprite([".#..#.", "#.##.#"], lx + 14, ly + 12, {'#': INK})
    s.r(lx + 17, ly + 14, 1, 1, RED)
    s.r(lx + 6, ly + 11, 2, 1, RED, 0.6); s.r(lx + 26, ly + 11, 2, 1, RED, 0.6)
    star = [".#.", "#.#", ".#."]
    s.raw('<g class="star">')
    s.sprite(star, 58, 30, {'#': YELLOW}); s.sprite(star, 76, 33, {'#': CYAN})
    s.raw('</g><g class="star2">')
    s.sprite(star, 66, 27, {'#': LIGHT}); s.sprite(star, 49, 34, {'#': ORANGE})
    s.raw('</g>')
    for (x, y) in [(26, 66), (24, 64), (94, 66), (97, 64)]:
        s.r(x, y, 2, 2, MID, 0.7)
    s.r(28, 63, 1, 1, MID, 0.5); s.r(93, 62, 1, 1, MID, 0.5)
    return s.svg('Game over: a tipped-over cartridge with a dizzy x x face')


# ---------------------------------------------------------------- playtester
def playtester():
    s = S('0 0 120 90')
    kid = [
        "....hhhhhh....",
        "..hhhHHhhhhh..",
        ".Hhhhhhhhhhhh.",
        ".hhhshhhhhshh.",
        ".hssssssssssh.",
        ".sssessssesss.",
        ".sssessssesss.",
        ".ssrrssssrrss.",
        "..sssmmmmsss..",
        "...sssTTsss...",
        "....ssssss....",
        "......ss......",
        "...cccccccc...",
        "..cccccccccc..",
        ".cPPPPPPPPPPc.",
        ".sgggggggggggs",
        "sgDgggggggABgs",
        "sgDDDgggggBAgs",
        ".sgDgggggggggs",
        "..gggccccgggg.",
        "..cccccccccc..",
        "..cccccccccc..",
    ]
    cmap = {'H': '#c98a5f', 'h': '#9a6447', 's': SKIN, 'e': INK, 'r': (RED, 0.5), 'm': '#8a3a4f', 'T': RED,
            'c': PURPLE, 'P': '#8f73c4', 'g': LIGHT, 'D': OUTL, 'A': RED, 'B': BLUE}
    s.sprite(kid, 8, 24, cmap, 3)
    # speech bubble
    bx, by, bw, bh = 54, 4, 36, 28
    s.r(bx + 2, by, bw - 4, bh, LIGHT)
    s.r(bx, by + 2, bw, bh - 4, LIGHT)
    s.r(bx + 1, by + 1, bw - 2, bh - 2, LIGHT)
    s.r(bx + 2, by + bh, bw - 4, 1, '#8f99c8')
    s.sprite(["####", "###.", "##..", "#..."], bx + 4, by + bh, {'#': LIGHT}, 2)
    thumb = [
        "....oo....",
        "...oyyo...",
        "...oyyo...",
        "..oyyyo...",
        "ooooyyooooo",
        "oCCoyyyyyyo",
        "oCCoyyoooo.",
        "oCCoyyyyyyo",
        "oCCoyyoooo.",
        "oCCoyyyyyo.",
        "ooooooooo..",
    ]
    s.sprite(thumb, bx + 7, by + 3, {'o': INK, 'y': SKIN, 'C': BLUE}, 2)
    # clipboard
    cx, cy = 84, 40
    s.r(cx, cy, 30, 42, '#a0694b')
    s.r(cx, cy, 30, 1, '#c98a5f')
    s.r(cx + 29, cy + 1, 1, 41, '#7a4f38')
    s.r(cx + 3, cy + 5, 24, 34, LIGHT)
    s.r(cx + 3, cy + 38, 24, 1, '#8f99c8')
    s.r(cx + 9, cy - 3, 12, 7, MID)
    s.r(cx + 10, cy - 3, 10, 1, '#8089b3')
    s.r(cx + 12, cy - 1, 6, 2, '#2f3352')
    chk = ["....#", "#..#.", ".##.."]
    for i in range(4):
        y = cy + 9 + i * 7
        s.r(cx + 6, y, 5, 5, '#ffffff')
        s.r(cx + 6, y, 5, 1, MID); s.r(cx + 6, y + 4, 5, 1, MID); s.r(cx + 6, y, 1, 5, MID); s.r(cx + 10, y, 1, 5, MID)
        if i < 3:
            s.sprite(chk, cx + 6, y, {'#': '#5f9a2f'})
            s.sprite(chk, cx + 6, y - 1, {'#': GREEN})
        s.r(cx + 13, y + 1, 11 - (i % 2) * 3, 1, MID)
        s.r(cx + 13, y + 3, 8, 1, '#8f99c8')
    for (x, y, c) in [(48, 12, YELLOW), (96, 2, CYAN), (100, 30, GREEN)]:
        s.sprite(SPARK, x, y, {'#': c})
    return s.svg('A playtester with a gamepad giving a thumbs-up next to a checklist')


# ---------------------------------------------------------------- toolbox
def toolbox():
    s = S('0 0 120 90')
    glow_filter(s, 'g', 3)
    s.style = (
        '.float{animation:fl 4s ease-in-out infinite}'
        '.float2{animation:fl 4s ease-in-out 2s infinite}'
        '@keyframes fl{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.5px)}}'
        '@media (prefers-reduced-motion:reduce){.float,.float2{animation:none}}'
    )
    s.raw(f'<rect x="32" y="40" width="56" height="16" fill="{YELLOW}" opacity="0.18" filter="url(#g)"/>')
    s.r(22, 86, 76, 2, '#000', 0.3)
    s.r(28, 38, 64, 5, '#b95168')
    s.r(30, 36, 60, 2, RED)
    s.r(28, 43, 64, 1, '#8e3e52')
    s.r(26, 48, 68, 6, '#3b1f2c')
    wrench = [".ww.ww.", ".ww.ww.", ".wwwww."] + ["..www.."] * 9
    s.sprite(wrench, 34, 30, {'w': LIGHT}, 2)
    s.r(38, 36, 2, 24, '#8f99c8')
    sd = [".m."] * 5 + ["yyy", "yYy", "yYy", "yYy", "yyy", "yyy"]
    s.sprite(sd, 50, 34, {'m': LIGHT, 'y': YELLOW, 'Y': '#fff2cc'}, 2)
    brush = ["......PP", ".....PPP", ".....PP.", "....mm..", "...oo...", "..oo....", ".oo.....", "oo......"]
    s.sprite(brush, 64, 30, {'P': PURPLE, 'm': LIGHT, 'o': ORANGE}, 3)
    s.r(86, 40, 2, 2, PURPLE)
    # box front
    s.r(22, 52, 76, 32, RED)
    s.r(22, 52, 76, 2, '#ffa3b3')
    s.r(22, 82, 76, 2, '#a64e63')
    s.r(96, 54, 2, 28, '#b95168')
    s.r(22, 54, 2, 28, '#ff9aaa')
    s.r(22, 62, 76, 3, '#b95168')
    s.r(55, 60, 10, 7, LIGHT); s.r(56, 61, 8, 5, '#8f99c8'); s.r(58, 63, 4, 2, OUTL)
    for x in (26, 92):
        s.r(x, 57, 2, 2, '#ffd1da'); s.r(x, 76, 2, 2, '#ffd1da')
    s.sprite([".#.#.", "#####", "#####", ".###.", "..#.."], 30, 70, {'#': LIGHT})
    s.raw('<g class="float">')
    note = ["..#####", "..#####", "..#...#", "..#...#", "..#...#", "###.###", "###.###", "###.###"]
    s.sprite(note, 6, 16, {'#': CYAN}, 2)
    s.raw('</g>')
    s.raw('<g class="float2">')
    critter = [
        "....l....",
        "...lL....",
        "..ggggg..",
        ".gWWggWWg",
        "ggWkggWkg",
        "ggggggggg",
        "gGgg..gGg",
        "ggggggggg",
        ".ddddddd.",
    ]
    s.sprite(critter, 90, 10, {'g': GREEN, 'G': (RED, 0.6), 'W': '#ffffff', 'k': INK, 'd': '#6d9a43',
                               'l': '#6d9a43', 'L': GREEN}, 3)
    s.raw('</g>')
    for (x, y, w, h, c) in [(20, 36, 1, 3, CYAN), (24, 33, 3, 1, CYAN), (86, 36, 1, 3, GREEN),
                            (82, 32, 3, 1, GREEN), (60, 22, 1, 3, YELLOW)]:
        s.r(x, y, w, h, c, 0.7)
    for (x, y, c) in [(14, 6, YELLOW), (108, 40, PURPLE), (48, 18, LIGHT)]:
        s.sprite(SPARK, x, y, {'#': c})
    return s.svg('An open toolbox with tools, a paintbrush, a music note and a little game sprite popping out')


FILES = {
    'couch.svg': couch,
    'cabinet.svg': cabinet,
    'gameover.svg': gameover,
    'playtester.svg': playtester,
    'toolbox.svg': toolbox,
}

PREVIEW = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Scene art preview</title>
<style>
body{margin:0;background:#1a1b26;color:#c0caf5;font:14px ui-monospace,monospace;padding:20px}
.row{display:flex;gap:20px;margin-bottom:24px}
.cell{padding:16px;border-radius:8px;border:1px solid #414868}
.cell img{display:block;width:400px;height:auto}
.cell p{margin:8px 0 0}
</style></head><body>
<h1 style="font-size:18px;color:#bb9af7">site/art scenes</h1>
{rows}
</body></html>
"""

if __name__ == '__main__':
    rows = []
    for name, fn in FILES.items():
        data = fn()
        with open(os.path.join(OUT, name), 'w') as f:
            f.write(data)
        print(name, len(data.encode()), 'bytes')
        rows.append('<div class="row">' + ''.join(
            f'<div class="cell" style="background:{bg}"><img src="{name}" alt=""><p>{name} on {bg}</p></div>'
            for bg in (BG, PANEL)) + '</div>')
    with open(os.path.join(OUT, 'preview.html'), 'w') as f:
        f.write(PREVIEW.replace('{rows}', '\n'.join(rows)))
