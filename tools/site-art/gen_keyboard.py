"""Draw the shared-keyboard diagram: docs/media/keyboard.svg.

A full keyboard (function row, main block, navigation cluster, arrows, numpad)
with every player's keys in their colour. Stdlib only; run with python3.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "docs" / "media" / "keyboard.svg"

BG, KEY, EDGE, DIM, INK, TXT = "#1a1b26", "#24283b", "#414868", "#565f89", "#1a1b26", "#c0caf5"
COL = dict(p1="#7aa2f7", p2="#f7768e", p3="#9ece6a", p4="#e0af68", z="#565f89", sys="#bb9af7")
FONT = 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace'

U = 40        # one key unit in px
GAP = 4       # space between keys
PAD = 24      # margin around the keyboard
LIFT = 3      # height of the darker keycap bottom edge

# key id -> (colour, button letter or "", arrow direction or "")
ROLE = {
    # Player 1
    "W": ("p1", "", "u"), "A": ("p1", "", "l"), "S": ("p1", "", "d"), "D": ("p1", "", "r"),
    "F": ("p1", "A", ""), "Space": ("p1", "A", ""), "G": ("p1", "B", ""),
    # Player 2
    "Up": ("p2", "", ""), "Left": ("p2", "", ""), "Down": ("p2", "", ""), "Right": ("p2", "", ""),
    "Enter": ("p2", "A", ""), ".": ("p2", "A", ""), "RShift": ("p2", "B", ""), "/": ("p2", "B", ""),
    # Player 3
    "I": ("p3", "", "u"), "J": ("p3", "", "l"), "K": ("p3", "", "d"), "L": ("p3", "", "r"),
    "U": ("p3", "A", ""), "O": ("p3", "B", ""),
    # Player 4
    "N8": ("p4", "", "u"), "N4": ("p4", "", "l"), "N5": ("p4", "", "d"), "N6": ("p4", "", "r"),
    "N2": ("p4", "", "d"), "N0": ("p4", "A", ""), "NDot": ("p4", "B", ""), "NEnter": ("p4", "B", ""),
    # Playing alone
    "Z": ("z", "A", ""), "X": ("z", "B", ""),
    # System
    "Esc": ("sys", "", ""), "F1": ("sys", "", ""), "H": ("sys", "", ""), "F11": ("sys", "", ""),
}

ARROW_KEYS = {"Up": "u", "Left": "l", "Down": "d", "Right": "r"}


def layout():
    """Return a list of (id, label, x, y, w, h) in key units."""
    keys = []

    def row(y, x, items):
        for it in items:
            if it is None:
                continue
            if isinstance(it, (int, float)):
                x += it
                continue
            kid, label, w = (it + (1,))[:3] if len(it) == 2 else it
            keys.append((kid, label, x, y, w, 1))
            x += w

    def k(kid, label=None, w=1):
        return (kid, kid if label is None else label, w)

    # function row
    row(0, 0, [k("Esc"), 1, k("F1"), k("F2"), k("F3"), k("F4"), 0.5,
               k("F5"), k("F6"), k("F7"), k("F8"), 0.5,
               k("F9"), k("F10"), k("F11"), k("F12"), 0.5,
               k("PrtSc", "Prt"), k("ScrLk", "Scr"), k("Pause", "Pse")])
    y = 1.5
    row(y, 0, [k("`")] + [k(c) for c in "1234567890-="] + [k("Bksp", "Back", 2), 0.5,
               k("Ins"), k("Home", "Home"), k("PgUp", "PgUp"), 0.5,
               k("Num"), k("N/", "/"), k("N*", "*"), k("N-", "-")])
    row(y + 1, 0, [k("Tab", "Tab", 1.5)] + [k(c) for c in "QWERTYUIOP[]"] + [k("\\", "\\", 1.5), 0.5,
                   k("Del"), k("End"), k("PgDn", "PgDn"), 0.5,
                   k("N7", "7"), k("N8", "8"), k("N9", "9")])
    keys.append(("N+", "+", 22, y + 1, 1, 2))
    row(y + 2, 0, [k("Caps", "Caps", 1.75)] + [k(c) for c in "ASDFGHJKL;'"] + [k("Enter", "Enter", 2.25), 4,
                   k("N4", "4"), k("N5", "5"), k("N6", "6")])
    row(y + 3, 0, [k("LShift", "Shift", 2.25)] + [k(c) for c in "ZXCVBNM,./"] + [k("RShift", "Shift", 2.75), 1.5,
                   k("Up", ""), 1.5, k("N1", "1"), k("N2", "2"), k("N3", "3")])
    keys.append(("NEnter", "Ent", 22, y + 3, 1, 2))
    row(y + 4, 0, [k("LCtrl", "Ctrl", 1.25), k("LSuper", "Sup", 1.25), k("LAlt", "Alt", 1.25),
                   k("Space", "Space", 6.25), k("RAlt", "Alt", 1.25), k("RSuper", "Sup", 1.25),
                   k("Menu", "Menu", 1.25), k("RCtrl", "Ctrl", 1.25), 0.5,
                   k("Left", ""), k("Down", ""), k("Right", ""), 0.5,
                   k("N0", "0", 2), k("NDot", ".")])
    return keys


def darker(hexc, f=0.62):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return "#%02x%02x%02x" % (int(r * f), int(g * f), int(b * f))


def arrow(cx, cy, d, s, fill):
    """A small arrow pointing u/l/d/r centred on (cx, cy), size s."""
    pts = {  # unit arrow pointing up: head + stem
        "u": [(0, -1), (0.8, -0.1), (0.3, -0.1), (0.3, 1), (-0.3, 1), (-0.3, -0.1), (-0.8, -0.1)],
    }["u"]
    rot = {"u": lambda x, y: (x, y), "d": lambda x, y: (x, -y),
           "l": lambda x, y: (y, x), "r": lambda x, y: (-y, x)}[d]
    p = " ".join("%.1f,%.1f" % (cx + rot(x, y)[0] * s, cy + rot(x, y)[1] * s) for x, y in pts)
    return f'<polygon points="{p}" fill="{fill}"/>'


def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def key_svg(kid, label, x, y, w, h):
    px, py = PAD + x * U, PAD + y * U
    pw, ph = w * U - GAP, h * U - GAP
    role = ROLE.get(kid)
    if role:
        fill = COL[role[0]]
        edge, ink, weight = darker(fill), INK, "700"
        btn, mv = role[1], role[2]
        stroke = ""
    else:
        fill, edge, ink, weight, btn, mv = KEY, "#16161e", DIM, "500", "", ""
        stroke = f' stroke="{EDGE}"'
    out = [f'<rect x="{px}" y="{py + LIFT}" width="{pw}" height="{ph - LIFT}" rx="5" fill="{edge}"/>',
           f'<rect x="{px + 0.5 if stroke else px}" y="{py + 0.5 if stroke else py}" '
           f'width="{pw - 1 if stroke else pw}" height="{ph - LIFT - (1 if stroke else 0)}" rx="5" fill="{fill}"{stroke}/>']
    cx = px + pw / 2
    top = py + (ph - LIFT) / 2  # visual centre of the cap face
    if kid in ARROW_KEYS:
        out.append(arrow(cx, top - (5 if btn else 0), ARROW_KEYS[kid], 6.5, ink))
        return out
    size = 13 if len(label) <= 1 else (12 if len(label) <= 3 else 11)
    sub = btn or mv
    ly = top - 4.5 if sub else top
    if label:
        out.append(f'<text x="{cx}" y="{ly}" font-size="{size}" font-weight="{weight}" fill="{ink}" '
                   f'dominant-baseline="central">{esc(label)}</text>')
    if btn:
        out.append(f'<text x="{cx}" y="{top + 9}" font-size="9" font-weight="700" fill="{ink}" '
                   f'dominant-baseline="central" opacity="0.8">{btn}</text>')
    elif mv:
        out.append(arrow(cx, top + 9.5, mv, 3.6, ink))
    return out


def legend(y0, width):
    """A 2-column grid of chips under the keyboard; text larger so it reads on a phone."""
    fs, ch, rh, gap = 18, 36, 46, 16   # font size, chip height, row pitch, column gap
    cw = 0.6 * fs                      # monospace advance
    chips = [
        ("p1", "P1", [("W A S D", 1), ("  A ", 2), ("F/Space", 1), ("  B ", 2), ("G", 1)]),
        ("p2", "P2", [("arrows", 1), ("  A ", 2), ("Enter/.", 1), ("  B ", 2), ("RShift or /", 1)]),
        ("p3", "P3", [("I J K L", 1), ("  A ", 2), ("U", 1), ("  B ", 2), ("O", 1)]),
        ("p4", "P4", [("num 8456", 1), ("  A ", 2), ("num 0", 1), ("  B ", 2), ("num ./Ent", 1)]),
        ("z", "Alone", [("Z", 1), (" = A   ", 0), ("X", 1), (" = B", 0)]),
        ("sys", "Esc", [("pause  ", 0), ("F11", 1), (" full  ", 0), ("F1/H", 1), (" help", 0)]),
    ]
    colw = (width - 2 * PAD - gap) / 2
    out = []
    for i, (colr, tag, parts) in enumerate(chips):
        x = PAD + (i % 2) * (colw + gap)
        y = y0 + (i // 2) * rh
        c = COL[colr]
        lc = "#8c96c4" if colr == "z" else c
        bw = 5 * cw + 16  # same badge width for every chip so the text lines up
        out.append(f'<rect x="{x:g}" y="{y}" width="{colw:g}" height="{ch}" rx="8" fill="{c}" '
                   f'fill-opacity="0.12" stroke="{lc}" stroke-opacity="0.55"/>')
        out.append(f'<rect x="{x + 5:g}" y="{y + 5}" width="{bw:g}" height="{ch - 10}" rx="5" fill="{c}"/>')
        out.append(f'<text x="{x + 5 + bw / 2:g}" y="{y + ch / 2}" font-size="{fs}" font-weight="700" '
                   f'fill="{INK}" dominant-baseline="central">{tag}</text>')
        spans = []
        for t, kind in parts:
            fill = {0: "#a9b1d6", 1: TXT, 2: lc}[kind]
            wt = ' font-weight="700"' if kind else ""
            spans.append(f'<tspan fill="{fill}"{wt}>{esc(t)}</tspan>')
        out.append(f'<text x="{x + bw + 18:g}" y="{y + ch / 2}" font-size="{fs}" text-anchor="start" '
                   f'dominant-baseline="central" xml:space="preserve">{"".join(spans)}</text>')
    return out, y0 + 2 * rh + ch


def main():
    keys = layout()
    kw = max(x + w for _, _, x, _, w, _ in keys) * U - GAP
    kh = max(y + h for _, _, _, y, _, h in keys) * U - GAP
    width = kw + 2 * PAD
    body = []
    for kd in keys:
        body += key_svg(*kd)
    leg, bottom = legend(PAD + kh + 26, width)
    height = bottom + PAD
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:g} {height:g}" '
           f'role="img" aria-label="One keyboard, four players: each player\'s keys in their colour">',
           f'<rect width="{width:g}" height="{height:g}" rx="14" fill="{BG}"/>',
           f'<g font-family=\'{FONT}\' text-anchor="middle">']
    svg += body + leg + ["</g>", "</svg>"]
    OUT.write_text("\n".join(svg) + "\n")
    print(OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
