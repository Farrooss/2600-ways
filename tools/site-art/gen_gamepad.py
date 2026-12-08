#!/usr/bin/env python3
"""Generate docs/media/gamepad.svg: a labelled diagram of a generic gamepad.

Stdlib only. Run from anywhere:
    python3 tools/site-art/gen_gamepad.py

The pad is deliberately generic (no brand shapes, symbols or names). Face
buttons are plain circles; the diagram explains them by position, because
the game maps buttons by position, not by printed label.
"""

from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "docs" / "media" / "gamepad.svg"

W, H = 900, 500
CX = 450  # pad's vertical axis of symmetry

# Palette
BODY = "#24283b"
OUTLINE = "#414868"
SHINE = "#2f3549"
UNUSED = "#565f89"
TEXT = "#c0caf5"
DIM = "#9aa5ce"
BLUE = "#7aa2f7"
GREEN = "#9ece6a"
RED = "#f7768e"
PURPLE = "#bb9af7"
YELLOW = "#e0af68"
FONT = "ui-monospace, 'JetBrains Mono', Menlo, Consolas, monospace"

KEY_SIZE = 25   # coloured keyword in a callout
DESC_SIZE = 19  # description line under a keyword


def f(v):
    """Compact number formatting."""
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return s if s != "-0" else "0"


def mirror_x(x):
    return 2 * CX - x


# Left half of the body outline, from the top centre to the bottom centre,
# as cubic segments (c1, c2, end). The right half is its mirror image.
START = (450, 140)
LEFT_HALF = [
    ((414, 136), (378, 126), (343, 130)),
    ((310, 134), (294, 167), (289, 207)),
    ((283, 262), (288, 322), (305, 350)),
    ((320, 375), (357, 377), (372, 354)),
    ((385, 334), (396, 313), (413, 306)),
    ((429, 300), (442, 300), (450, 300)),
]


def body_path():
    d = [f"M{f(START[0])},{f(START[1])}"]
    for c1, c2, end in LEFT_HALF:
        d.append(f"C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(end[0])},{f(end[1])}")
    # Walk the mirrored segments back up the right side.
    pts = [START] + [seg[2] for seg in LEFT_HALF]
    for i in range(len(LEFT_HALF) - 1, -1, -1):
        c1, c2, _ = LEFT_HALF[i]
        start = pts[i]
        d.append(
            f"C{f(mirror_x(c2[0]))},{f(c2[1])} {f(mirror_x(c1[0]))},{f(c1[1])} "
            f"{f(mirror_x(start[0]))},{f(start[1])}"
        )
    d.append("Z")
    return "".join(d)


# Geometry of the controls
L_STICK = (356, 192)
R_STICK = (500, 256)
DPAD = (402, 256)
FACE = (546, 192)
FACE_GAP = 25
FACE_R = 12.5
CENTRE_BTNS = [(424, 186), (476, 186)]

out = []


def add(s):
    out.append(s)


def defs():
    add("<defs>")
    add(
        f'<linearGradient id="body" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{SHINE}"/>'
        f'<stop offset="0.45" stop-color="{BODY}"/>'
        f'<stop offset="1" stop-color="#1f2335"/></linearGradient>'
    )
    add(
        f'<radialGradient id="well" cx="0.5" cy="0.4" r="0.6">'
        f'<stop offset="0" stop-color="#1a1b26"/>'
        f'<stop offset="1" stop-color="#1f2335"/></radialGradient>'
    )
    add(
        f'<radialGradient id="capGrey" cx="0.4" cy="0.35" r="0.7">'
        f'<stop offset="0" stop-color="#6b7499"/>'
        f'<stop offset="1" stop-color="{UNUSED}"/></radialGradient>'
    )
    add(
        '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">'
        '<feGaussianBlur stdDeviation="3.5" result="b"/>'
        '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>'
        "</filter>"
    )
    add(
        '<filter id="shadow" x="-20%" y="-20%" width="140%" height="150%">'
        '<feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity="0.45"/>'
        "</filter>"
    )
    add("</defs>")


def triggers_and_shoulders():
    # Drawn first so the body overlaps their lower edges.
    for side, col in ((-1, RED), (1, GREEN)):
        def X(x):
            return x if side < 0 else mirror_x(x)

        # Trigger: a tall rounded tab sitting behind the shoulder.
        tx0, tx1 = X(322), X(384)
        x0 = min(tx0, tx1)
        add(
            f'<rect x="{f(x0)}" y="84" width="62" height="46" rx="16" '
            f'fill="{col}" fill-opacity="0.32" stroke="{col}" stroke-opacity="0.75" stroke-width="2"/>'
        )
        # Shoulder: a wide flat bumper.
        sx0, sx1 = X(310), X(402)
        x0 = min(sx0, sx1)
        add(
            f'<rect x="{f(x0)}" y="114" width="92" height="24" rx="12" '
            f'fill="{col}" fill-opacity="0.5" stroke="{col}" stroke-width="2"/>'
        )


def body():
    d = body_path()
    add(f'<path d="{d}" fill="url(#body)" stroke="{OUTLINE}" stroke-width="3" '
        f'stroke-linejoin="round" filter="url(#shadow)"/>')
    # Soft highlight along the upper edge.
    add(
        f'<path d="M348,142 C380,138 420,148 450,150 C480,148 520,138 552,142" '
        f'fill="none" stroke="{SHINE}" stroke-width="5" stroke-linecap="round" opacity="0.9"/>'
    )


def stick(c, colour, used):
    x, y = c
    add(f'<circle cx="{x}" cy="{y}" r="31" fill="url(#well)" stroke="{OUTLINE}" stroke-width="2.5"/>')
    if used:
        add(f'<circle cx="{x}" cy="{y}" r="23" fill="{colour}" fill-opacity="0.9" '
            f'stroke="{colour}" stroke-width="2" filter="url(#glow)"/>')
        add(f'<circle cx="{x}" cy="{y}" r="15" fill="none" stroke="#1a1b26" stroke-opacity="0.35" stroke-width="2"/>')
    else:
        add(f'<circle cx="{x}" cy="{y}" r="23" fill="url(#capGrey)" stroke="{OUTLINE}" stroke-width="2"/>')
        add(f'<circle cx="{x}" cy="{y}" r="15" fill="none" stroke="#1a1b26" stroke-opacity="0.35" stroke-width="2"/>')


def dpad(c, colour):
    x, y = c
    a, w = 23, 9  # arm reach, half width
    d = (
        f"M{x-w},{y-a} H{x+w} V{y-w} H{x+a} V{y+w} H{x+w} V{y+a} "
        f"H{x-w} V{y+w} H{x-a} V{y-w} H{x-w} Z"
    )
    add(f'<circle cx="{x}" cy="{y}" r="31" fill="url(#well)" stroke="{OUTLINE}" stroke-width="2.5"/>')
    add(f'<path d="{d}" fill="{colour}" fill-opacity="0.9" stroke="{colour}" stroke-width="2" '
        f'stroke-linejoin="round" filter="url(#glow)"/>')
    add(f'<circle cx="{x}" cy="{y}" r="4" fill="#1a1b26" fill-opacity="0.35"/>')


def face_positions():
    x, y = FACE
    g = FACE_GAP
    return {
        "top": (x, y - g),
        "left": (x - g, y),
        "right": (x + g, y),
        "bottom": (x, y + g),
    }


def face_buttons():
    x, y = FACE
    add(f'<circle cx="{x}" cy="{y}" r="44" fill="#1f2335" fill-opacity="0.55" stroke="{OUTLINE}" stroke-width="1.5"/>')
    for name, (bx, by) in face_positions().items():
        col = GREEN if name == "bottom" else RED
        add(f'<circle cx="{bx}" cy="{by}" r="{FACE_R}" fill="{col}" stroke="{col}" '
            f'stroke-width="2" filter="url(#glow)"/>')
        add(f'<circle cx="{f(bx-3.5)}" cy="{f(by-4)}" r="4" fill="#fff" fill-opacity="0.28"/>')


def centre_buttons():
    for x, y in CENTRE_BTNS:
        add(f'<rect x="{x-11}" y="{y-6}" width="22" height="12" rx="6" fill="{PURPLE}" '
            f'stroke="{PURPLE}" stroke-width="1.5" filter="url(#glow)"/>')


# ---------- callouts ----------

def dot(x, y, col):
    add(f'<circle cx="{f(x)}" cy="{f(y)}" r="4" fill="{col}" stroke="#1a1b26" stroke-width="1.5"/>')


def leader(points, col, opacity=1.0):
    d = "M" + " L".join(f"{f(x)},{f(y)}" for x, y in points)
    add(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="2" stroke-opacity="{opacity}" '
        f'stroke-linecap="round" stroke-linejoin="round"/>')
    dot(*points[0], col)


def label(x, y, anchor, key, desc, col, key_fill=None):
    """Keyword (coloured, bold) on top, description below. y = keyword baseline."""
    add(f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{KEY_SIZE}" '
        f'font-weight="700" fill="{key_fill or col}">{key}</text>')
    add(f'<text x="{x}" y="{y + 24}" text-anchor="{anchor}" font-size="{DESC_SIZE}" fill="{TEXT}">{desc}</text>')


LX = 262  # left labels end here
RX = 638  # right labels start here


def callouts():
    # Left shoulder + trigger -> also B
    leader([(322, 104), (290, 86), (LX + 6, 86)], RED, 0.8)
    label(LX, 80, "end", "also B", "shoulder + trigger", RED)

    # Left stick + D-pad -> Move
    jx, jy = 284, 224
    leader([(L_STICK[0] - 23, L_STICK[1] + 6), (jx, jy)], BLUE)
    leader([(DPAD[0] - 23, DPAD[1]), (jx + 18, DPAD[1]), (jx, jy)], BLUE)
    add(f'<path d="M{jx},{jy} H{LX + 6}" stroke="{BLUE}" stroke-width="2" stroke-linecap="round"/>')
    label(LX, 218, "end", "Move", "left stick + D-pad", BLUE)

    # Centre buttons -> Pause (label above the pad)
    (ax, ay), (bx, by) = CENTRE_BTNS
    top = 160
    add(f'<path d="M{ax},{ay-6} V{top} H{bx} V{by-6}" fill="none" stroke="{PURPLE}" '
        f'stroke-width="2" stroke-linejoin="round"/>')
    leader([(CX, top), (CX, 64)], PURPLE)
    add(f'<text x="{CX}" y="32" text-anchor="middle" font-size="{KEY_SIZE}" font-weight="700" fill="{PURPLE}">Pause</text>')
    add(f'<text x="{CX}" y="56" text-anchor="middle" font-size="{DESC_SIZE}" fill="{TEXT}">start / select</text>')

    # Right shoulder + trigger -> also A
    leader([(mirror_x(322), 104), (mirror_x(290), 86), (RX - 6, 86)], GREEN, 0.8)
    label(RX, 80, "start", "also A", "shoulder + trigger", GREEN)

    pos = face_positions()
    # Right / left / top face -> B (bracket the three red buttons)
    rx, ry = pos["right"]
    leader([(rx + FACE_R + 1, ry), (RX - 6, ry - 4)], RED)
    for name in ("top", "left"):
        bx, by = pos[name]
        add(f'<circle cx="{bx}" cy="{by}" r="{FACE_R + 5}" fill="none" stroke="{RED}" '
            f'stroke-width="1.5" stroke-dasharray="3 3" stroke-opacity="0.8"/>')
    add(f'<circle cx="{rx}" cy="{ry}" r="{FACE_R + 5}" fill="none" stroke="{RED}" '
        f'stroke-width="1.5" stroke-dasharray="3 3" stroke-opacity="0.8"/>')
    label(RX, 182, "start", "B", "any other face button", RED)

    # Bottom face -> A
    bx, by = pos["bottom"]
    leader([(bx + 9, by + 9), (598, 262), (RX - 6, 262)], GREEN)
    label(RX, 268, "start", "A", "bottom button", GREEN)

    # Right stick -> not used
    sx, sy = R_STICK
    leader([(sx + 18, sy + 18), (560, 340), (RX - 6, 340)], UNUSED)
    add(f'<text x="{RX}" y="346" font-size="{DESC_SIZE + 2}" fill="{DIM}">right stick</text>')
    add(f'<text x="{RX}" y="370" font-size="{DESC_SIZE}" fill="{UNUSED}">not used</text>')


def footer():
    add(f'<text x="{CX}" y="420" text-anchor="middle" font-size="19" fill="{TEXT}">'
        f'Up to <tspan fill="{YELLOW}" font-weight="700">four</tspan> gamepads · the game uses button '
        f'<tspan fill="{BLUE}" font-weight="700">positions</tspan>, not labels</text>')

    chips = [("P1", BLUE), ("P2", RED), ("P3", GREEN), ("P4", YELLOW)]
    cw, ch, gap = 50, 30, 10
    text = "each player joins with "
    text_w = (len(text) + len("A on their own pad")) * DESC_SIZE * 0.6 + 4
    total = len(chips) * cw + (len(chips) - 1) * gap + 18 + text_w
    x = CX - total / 2
    y = 456
    for name, col in chips:
        add(f'<rect x="{f(x)}" y="{y}" width="{cw}" height="{ch}" rx="9" fill="{col}" fill-opacity="0.16" '
            f'stroke="{col}" stroke-width="2"/>')
        add(f'<text x="{f(x + cw / 2)}" y="{y + 21}" text-anchor="middle" font-size="17" '
            f'font-weight="700" fill="{col}">{name}</text>')
        x += cw + gap
    x += 18 - gap
    add(f'<text x="{f(x)}" y="{y + 21}" font-size="{DESC_SIZE}" fill="{TEXT}">{text}'
        f'<tspan fill="{GREEN}" font-weight="700">A</tspan> on their own pad</text>')


def main():
    add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" '
        f'aria-labelledby="t d" font-family="{FONT}">')
    add('<title id="t">Gamepad controls</title>')
    add('<desc id="d">Generic gamepad. Left stick or D-pad: move. Bottom face button: A. '
        'Any other face button: B. Right shoulder and trigger: also A. Left shoulder and '
        'trigger: also B. The two centre buttons: pause. Right stick: not used. Up to four '
        'gamepads; each player joins with A on their own pad.</desc>')
    defs()
    triggers_and_shoulders()
    body()
    stick(L_STICK, BLUE, True)
    dpad(DPAD, BLUE)
    stick(R_STICK, None, False)
    face_buttons()
    centre_buttons()
    callouts()
    footer()
    add("</svg>")
    svg = "\n".join(out) + "\n"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(svg, encoding="utf-8")
    print(f"wrote {OUT} ({len(svg.encode())} bytes)")


if __name__ == "__main__":
    main()
