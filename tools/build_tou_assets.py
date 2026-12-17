#!/usr/bin/env python3
"""Original SVG asset builder for The Tree of Us.

Everything is hand-drawn / procedurally composed for this project:
  - layered evergreen tree (back / middle / front)
  - star topper, light wire + bulbs, trunk & roots
  - winter night backdrop, snow ground, distant window
  - ornaments, decorations, tea, letters, materials
No external images are downloaded or embedded.
Run: python3 tools/build_tou_assets.py
"""
import math
import os
import random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, "assets", "tree-of-us")

for sub in ["environment", "tree", "ornaments", "decorations", "memories", "tea", "letters", "materials"]:
    os.makedirs(os.path.join(BASE, sub), exist_ok=True)


def write(rel, content):
    path = os.path.join(BASE, rel)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return path


# ---------------------------------------------------------------------------
# geometry helpers
# ---------------------------------------------------------------------------
def bez(p0, p1, p2, p3, t):
    mt = 1 - t
    x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
    y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
    return x, y


def bez_tan(p0, p1, p2, p3, t):
    mt = 1 - t
    dx = 3 * mt**2 * (p1[0] - p0[0]) + 6 * mt * t * (p2[0] - p1[0]) + 3 * t**2 * (p3[0] - p2[0])
    dy = 3 * mt**2 * (p1[1] - p0[1]) + 6 * mt * t * (p2[1] - p1[1]) + 3 * t**2 * (p3[1] - p2[1])
    l = math.hypot(dx, dy) or 1
    return dx / l, dy / l


def fmt(x, y):
    return f"{x:.1f} {y:.1f}"


CX = 400.0
VB_W, VB_H = 800, 1040


class StrokeBucket:
    """Collects needle strokes grouped by (color, width, opacity) to keep SVG small."""

    def __init__(self):
        self.groups = {}

    def add(self, color, width, opacity, d):
        key = (color, round(width, 2), round(opacity, 2))
        self.groups.setdefault(key, []).append(d)

    def render(self):
        out = []
        for (color, width, opacity), items in self.groups.items():
            out.append(
                f'<path d="{" ".join(items)}" stroke="{color}" stroke-width="{width}" '
                f'stroke-linecap="round" opacity="{opacity}" fill="none"/>'
            )
        return "\n".join(out)


def bough(cx, y0, hw, drop, direction, thick, rng, layer):
    """Return (fill_paths, strokes, midrib) for one evergreen bough."""
    p0 = (cx, y0)
    p1 = (cx + direction * hw * 0.26, y0 - drop * 0.10)
    p2 = (cx + direction * hw * 0.70, y0 + drop * 0.34)
    p3 = (cx + direction * hw, y0 + drop)

    n = 30
    upper, lower, spine = [], [], []
    for i in range(n + 1):
        t = i / n
        px, py = bez(p0, p1, p2, p3, t)
        tx, ty = bez_tan(p0, p1, p2, p3, t)
        nx, ny = -ty, tx
        if ny > 0:
            nx, ny = -nx, -ny
        # width envelope: thick near trunk/mid, tapering to a soft tip
        env = (0.44 + 0.96 * math.sin(math.pi * (t ** 0.86))) * (1 - 0.52 * t ** 3.2)
        w = thick * env
        # soft organic waver
        waver = 1 + 0.085 * math.sin(t * 9.0 + rng.random() * 2.4)
        w *= waver
        spine.append((px, py, nx, ny, w, tx, ty))
        # lower edge has little serrated needle clumps
        tooth = 1.0
        if i % 2 == 1:
            tooth = 1.0 + rng.uniform(0.16, 0.44)
        lp = (px - nx * w * tooth, py - ny * w * tooth)
        up = (px + nx * w * (0.82 + rng.uniform(-0.08, 0.1)), py + ny * w * 0.82)
        lower.append(lp)
        upper.append(up)

    pts = upper + list(reversed(lower))
    d = "M" + " L".join(fmt(x, y) for x, y in pts) + " Z"

    if layer == "back":
        fills = ["#12281E", "#163025", "#19352A"]
        needle_sets = [
            ("#1E4030", 1.0, rng.choice([0.55, 0.65, 0.72])),
            ("#264B38", 1.05, 0.5),
        ]
    elif layer == "middle":
        fills = ["#224433", "#284D39", "#2D5540", "#254936"]
        needle_sets = [
            ("#1D3C2D", 1.0, 0.55),
            ("#3D6A50", 1.05, 0.62),
            ("#4C7B5D", 1.15, 0.56),
            ("#5B8A69", 1.0, 0.42),
        ]
    else:
        fills = ["#355E46", "#3D684D", "#456F53", "#3A634A"]
        needle_sets = [
            ("#2B503A", 1.1, 0.6),
            ("#568467", 1.15, 0.66),
            ("#6F9A79", 1.25, 0.62),
            ("#8BB08D", 1.1, 0.48),
            ("#B9C9C5", 0.95, 0.36),
        ]

    fill = rng.choice(fills)
    fill_path = f'<path d="{d}" fill="{fill}"/>'

    strokes = StrokeBucket()
    count = int(26 + hw * 0.22)
    for k in range(count):
        t = rng.uniform(0.06, 0.97)
        idx = min(n, max(0, int(t * n)))
        px, py, nx, ny, w, tx, ty = spine[idx]
        side = rng.choice([-1, 1])
        # needle base near an edge of the bough, pointing outward & drooping
        base_x = px - side * nx * w * rng.uniform(0.2, 0.92)
        base_y = py - side * ny * w * rng.uniform(0.2, 0.92)
        length = (thick * 0.55 + rng.uniform(5, 13)) * (1 - 0.35 * t)
        ang_dx = (-side * nx * 0.66 + tx * 0.42)
        ang_dy = (-side * ny * 0.66 + ty * 0.42 + 0.34)  # droop
        l = math.hypot(ang_dx, ang_dy) or 1
        ex = base_x + ang_dx / l * length
        ey = base_y + ang_dy / l * length
        bend_x = base_x + ang_dx / l * length * 0.55 + tx * 2.2
        bend_y = base_y + ang_dy / l * length * 0.55 + 2.0
        col, width, op = rng.choice(needle_sets)
        strokes.add(col, width, op, f"M{fmt(base_x, base_y)} Q{fmt(bend_x, bend_y)} {fmt(ex, ey)}")

    # a few frost-light touches near the upper rim for front layer
    if layer == "front":
        for _ in range(int(4 + rng.random() * 5)):
            t = rng.uniform(0.15, 0.9)
            idx = min(n, int(t * n))
            px, py, nx, ny, w, tx, ty = spine[idx]
            bx = px + nx * w * 0.78 + rng.uniform(-4, 4)
            by = py + ny * w * 0.78 + rng.uniform(-2, 2)
            col, width, op = ("#DCE7D9", 0.9, rng.uniform(0.3, 0.52))
            strokes.add(col, width, op, f"M{fmt(bx, by)} l{rng.uniform(-1.5,1.5):.1f} {rng.uniform(-6,-3):.1f}")

    # subtle midrib
    m0 = bez(p0, p1, p2, p3, 0.04)
    m1 = bez(p0, p1, p2, p3, 0.48)
    m2 = bez(p0, p1, p2, p3, 0.92)
    midrib = (
        f'<path d="M{fmt(*m0)} Q{fmt(*m1)} {fmt(*m2)}" stroke="'
        + ("#0E2119" if layer != "back" else "#0D1F17")
        + f'" stroke-width="{1.6 if layer != "front" else 1.9}" opacity="{0.38 if layer != "front" else 0.32}" fill="none" stroke-linecap="round"/>'
    )
    return fill_path, strokes.render(), midrib


TIERS = [
    dict(y=160, hw=70, drop=54, thick=12.5),
    dict(y=232, hw=120, drop=62, thick=15.5),
    dict(y=310, hw=170, drop=70, thick=18.0),
    dict(y=394, hw=214, drop=78, thick=20.0),
    dict(y=484, hw=254, drop=84, thick=22.0),
    dict(y=580, hw=288, drop=90, thick=23.5),
    dict(y=682, hw=316, drop=96, thick=25.0),
    dict(y=788, hw=338, drop=102, thick=26.5),
    dict(y=886, hw=350, drop=84, thick=25.0),
]


def make_tree_layer(layer):
    rng = random.Random({"back": 4107, "middle": 8291, "front": 6319}[layer])
    fills, strokes, midribs = [], [], []
    for ti, tier in enumerate(TIERS):
        y = tier["y"]
        hw = tier["hw"]
        drop = tier["drop"]
        thick = tier["thick"]

        if layer == "back":
            specs = []
            for side in (-1, 1):
                specs.append((hw * 1.045 + rng.uniform(-2, 3), y - 7 + rng.uniform(-3, 3),
                              drop * 1.02 + rng.uniform(-2, 4), thick * 1.08))
                specs.append((hw * 0.72, y + (drop * 0.26), drop * 0.74, thick * 0.9))
        elif layer == "middle":
            specs = []
            for side in (-1, 1):
                specs.append((hw + rng.uniform(-4, 4), y + rng.uniform(-3, 3),
                              drop + rng.uniform(-3, 4), thick))
                # lower secondary bough, tucked slightly inward for depth
                specs.append((hw * 0.72 + rng.uniform(-4, 4),
                              y + (drop * 0.30) + rng.uniform(-2, 3),
                              drop * 0.68 + rng.uniform(-2, 3), thick * 0.86))
            # central fan to close the seam and hide trunk
            specs.append((hw * 0.34, y + 8, drop * 0.54, thick * 0.82))
        else:
            specs = []
            for side in (-1, 1):
                specs.append((hw * 0.64 + rng.uniform(-5, 5),
                              y + 16 + rng.uniform(-3, 3),
                              drop * 0.62 + rng.uniform(-3, 3), thick * 0.84))
                if ti <= 5:
                    specs.append((hw * 0.38 + rng.uniform(-4, 4),
                                  y + 30 + rng.uniform(-2, 3),
                                  drop * 0.45 + rng.uniform(-2, 2), thick * 0.72))
            specs.append((hw * 0.23, y + 20, drop * 0.4, thick * 0.7))

        for hw2, y2, drop2, thick2 in specs:
            direction = -1 if rng.random() < 0.5 else 1
            # specs alternate left/right more naturally: generate by pair instead
        # deterministic alternating pairs for clean silhouette
        pairs = []
        if layer == "back":
            for side in (-1, 1):
                pairs.append((side, hw * 1.045 + rng.uniform(-2, 3), y - 7 + rng.uniform(-3, 3),
                              drop * 1.02 + rng.uniform(-2, 4), thick * 1.08))
                pairs.append((side, hw * 0.72, y + drop * 0.26, drop * 0.74, thick * 0.9))
        elif layer == "middle":
            for side in (-1, 1):
                pairs.append((side, hw + rng.uniform(-4, 4), y + rng.uniform(-3, 3),
                              drop + rng.uniform(-3, 4), thick))
                pairs.append((side, hw * 0.72 + rng.uniform(-4, 4),
                              y + drop * 0.30 + rng.uniform(-2, 3),
                              drop * 0.68 + rng.uniform(-2, 3), thick * 0.86))
            pairs.append((1, hw * 0.34, y + 8, drop * 0.54, thick * 0.82))
        else:
            for side in (-1, 1):
                pairs.append((side, hw * 0.64 + rng.uniform(-5, 5),
                              y + 16 + rng.uniform(-3, 3),
                              drop * 0.62 + rng.uniform(-3, 3), thick * 0.84))
                if ti <= 5:
                    pairs.append((side, hw * 0.38 + rng.uniform(-4, 4),
                                  y + 30 + rng.uniform(-2, 3),
                                  drop * 0.45 + rng.uniform(-2, 2), thick * 0.72))
            pairs.append((1, hw * 0.23, y + 20, drop * 0.4, thick * 0.7))

        for side, hw2, y2, drop2, thick2 in pairs:
            if layer == "back":
                hw2 *= 1.0
            fp, st, mr = bough(CX, y2, hw2, drop2, side, thick2, rng, layer)
            fills.append(fp)
            strokes.append(st)
            midribs.append(mr)

    # top crown tuft (lush tip around the star)
    if layer == "middle":
        for side in (-1, 1):
            fp, st, mr = bough(CX, 120, 38, 62, side, 12, rng, layer)
            fills.append(fp); strokes.append(st); midribs.append(mr)
    if layer == "front":
        for side in (-1, 1):
            fp, st, mr = bough(CX, 132, 26, 48, side, 10, rng, layer)
            fills.append(fp); strokes.append(st); midribs.append(mr)

    # soft drop shadow under whole layer
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VB_W} {VB_H}" width="{VB_W}" height="{VB_H}" fill="none">
<defs>
  <filter id="soft{layer}" x="-10%" y="-10%" width="120%" height="120%">
    <feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#07140E" flood-opacity="{0.32 if layer != 'front' else 0.26}"/>
  </filter>
</defs>
<g class="tou-layer-{layer}" filter="url(#soft{layer})">
{''.join(fills)}
{''.join(midribs)}
{''.join(strokes)}
</g>
</svg>'''
    return svg


def make_trunk():
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1040" width="800" height="1040" fill="none">
<defs>
  <linearGradient id="trunkGrad" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#3B2518"/><stop offset=".38" stop-color="#5B3A25"/>
    <stop offset=".62" stop-color="#6B472E"/><stop offset=".82" stop-color="#4A2E1D"/><stop offset="1" stop-color="#2E1C11"/>
  </linearGradient>
  <linearGradient id="rootGrad" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#352116"/><stop offset=".5" stop-color="#583722"/><stop offset="1" stop-color="#2B1A10"/>
  </linearGradient>
</defs>
<!-- roots -->
<path d="M364 982 C338 992 300 1002 262 1016 C292 1022 335 1016 370 1004 C386 998 398 994 400 994 C402 994 414 998 430 1004 C465 1016 508 1022 538 1016 C500 1002 462 992 436 982 Z" fill="url(#rootGrad)" opacity=".96"/>
<path d="M376 990 C342 1003 314 1008 286 1013" stroke="#25150D" stroke-width="1.2" opacity=".5"/>
<path d="M424 990 C458 1003 486 1008 514 1013" stroke="#25150D" stroke-width="1.2" opacity=".5"/>
<!-- trunk -->
<path d="M379 450 C383 560 385 650 383 742 C381 828 372 916 360 988 C378 996 390 998 400 1000 C410 998 422 996 440 988 C428 916 419 828 417 742 C415 650 417 560 421 450 Z" fill="url(#trunkGrad)"/>
<!-- bark lines -->
<g stroke="#2B1A10" stroke-linecap="round" fill="none" opacity=".55">
  <path d="M390 700 C391 760 390 820 385 884" stroke-width="1.1"/>
  <path d="M402 742 C404 798 404 850 399 906" stroke-width=".9"/>
  <path d="M411 704 C413 768 414 830 420 896" stroke-width="1"/>
  <path d="M382 918 C380 944 375 966 369 982" stroke-width="1.2"/>
  <path d="M421 912 C424 940 430 964 436 980" stroke-width="1.1"/>
  <path d="M394 812 c4 -10 12 -10 16 0" stroke-width=".8"/>
</g>
<!-- warm rim light -->
<path d="M410 690 C411 780 413 862 424 940" stroke="#A87A4A" stroke-width="1.4" opacity=".35" stroke-linecap="round"/>
<!-- fine engraved gold thread (the story line) -->
<g fill="none" stroke-linecap="round">
  <path d="M393 902 C405 920 389 940 402 956 C409 966 397 978 401 992" stroke="#C7A66A" stroke-width="1.3" opacity=".78"/>
  <path d="M393 902 C405 920 389 940 402 956 C409 966 397 978 401 992" stroke="#F1DCA8" stroke-width=".5" opacity=".7"/>
</g>
<g fill="#E9BF7A">
  <circle cx="393" cy="902" r="2.2"/><circle cx="402" cy="955" r="2"/><circle cx="401" cy="992" r="2.4"/>
</g>
<!-- root snow caps -->
<path d="M292 1008 C316 1001 342 1008 356 1011 C332 1014 306 1014 292 1008Z" fill="#EDF3EC" opacity=".55"/>
<path d="M444 1011 C462 1005 486 1005 508 1011 C486 1015 460 1015 444 1011Z" fill="#EDF3EC" opacity=".5"/>
</svg>'''


def make_star():
    # 8-point faceted glass & brass star topper, centre (110, 108), outer r=80, inner r=24
    cx, cy = 110, 108
    outer_r, inner_r = 82, 25
    pts = []
    for i in range(16):
        ang = -math.pi / 2 + i * math.pi / 8
        r = outer_r if i % 2 == 0 else inner_r
        # make N/S/E/W points longer/elegant, diagonals slightly shorter
        if i % 4 == 0:
            r = 98 if i in (0, 8) else 86
        elif i % 4 == 2:
            r = 74
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    # silhouette
    star_d = "M" + " L".join(fmt(x, y) for x, y in pts) + " Z"
    # facets: triangles from centre to each edge
    facet_colors = ["#FFF4D6", "#F1D08D", "#D9AE66", "#E9BF7A", "#F8E5B8", "#CFA45D", "#F3D99B", "#E2B770"]
    facets = []
    for i in range(16):
        p1 = pts[i]
        p2 = pts[(i + 1) % 16]
        col = facet_colors[i % len(facet_colors)]
        op = 0.78 if i % 2 == 0 else 0.56
        facets.append(
            f'<path d="M{cx} {cy} L{fmt(*p1)} L{fmt(*p2)} Z" fill="{col}" opacity="{op}"/>'
        )
    edge_groups = []
    for i in range(16):
        p1 = pts[i]; p2 = pts[(i + 1) % 16]
        edge_groups.append(f"M{fmt(*p1)} L{fmt(*p2)}")
    inner_rays = []
    for pt in pts:
        inner_rays.append(f"M{fmt(cx, cy)} L{fmt(*pt)}")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 250" width="220" height="250" fill="none">
<defs>
  <radialGradient id="starHalo" cx="50%" cy="43%" r="52%">
    <stop offset="0" stop-color="#FFE9BD" stop-opacity=".72"/>
    <stop offset=".38" stop-color="#E9BF7A" stop-opacity=".32"/>
    <stop offset=".72" stop-color="#C7A66A" stop-opacity=".10"/>
    <stop offset="1" stop-color="#C7A66A" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="starCore" cx="50%" cy="46%" r="40%">
    <stop offset="0" stop-color="#FFFDF4"/><stop offset=".45" stop-color="#FFE7B0"/>
    <stop offset="1" stop-color="#D9A957" stop-opacity=".25"/>
  </radialGradient>
  <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F2DCA4"/><stop offset=".42" stop-color="#C7A66A"/>
    <stop offset=".7" stop-color="#9A7742"/><stop offset="1" stop-color="#E4C787"/>
  </linearGradient>
  <filter id="starGlow" x="-60%" y="-60%" width="220%" height="220%">
    <feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>
<circle cx="110" cy="108" r="108" fill="url(#starHalo)"/>
<circle cx="110" cy="108" r="74" fill="none" stroke="#F2DCA4" stroke-width=".6" opacity=".28"/>
<circle cx="110" cy="108" r="92" fill="none" stroke="#F2DCA4" stroke-width=".5" opacity=".16" stroke-dasharray="1 7"/>
<!-- long delicate rays -->
<g stroke="#F4DDA6" stroke-linecap="round" opacity=".5">
  <path d="M110 2 V26 M110 190 V216 M12 108 H34 M186 108 H208" stroke-width="1"/>
  <path d="M46 44 L60 58 M160 158 L174 172 M174 44 L160 58 M60 158 L46 172" stroke-width=".7" opacity=".7"/>
</g>
<!-- star body -->
<g filter="url(#starGlow)">
  <path d="{star_d}" fill="#3A2A12" opacity=".28" transform="translate(0 4)"/>
  <path d="{star_d}" fill="url(#starCore)"/>
  <g>{''.join(facets)}</g>
  <path d="{' '.join(inner_rays)}" stroke="#FFF5DA" stroke-width=".8" opacity=".55"/>
  <path d="{star_d}" stroke="url(#brass)" stroke-width="3.2" stroke-linejoin="round"/>
  <path d="{star_d}" stroke="#FFF3D2" stroke-width=".75" stroke-linejoin="round" opacity=".75" transform="scale(.94) translate(7 7)"/>
  <circle cx="110" cy="108" r="8.5" fill="url(#starCore)" stroke="url(#brass)" stroke-width="1.5"/>
  <circle cx="107" cy="105" r="2.2" fill="#FFFDF4" opacity=".85"/>
</g>
<!-- brass mount to treetop -->
<rect x="103" y="198" width="14" height="16" rx="3" fill="url(#brass)" stroke="#7F6234" stroke-width="1"/>
<path d="M98 216 H122 L127 232 H93 Z" fill="url(#brass)" stroke="#7F6234" stroke-width="1"/>
<path d="M101 221 H119" stroke="#6F542A" stroke-width=".8" opacity=".7"/>
<path d="M106 198 V214" stroke="#FFF0CB" stroke-width=".9" opacity=".55"/>
</svg>'''


def light_swags():
    # Each swag stays inside the actual bough silhouette at that height.
    return [
        ((306, 236), (494, 236), 24),
        ((276, 308), (524, 308), 30),
        ((244, 392), (556, 392), 36),
        ((208, 478), (592, 478), 40),
        ((172, 564), (628, 564), 44),
        ((144, 650), (656, 650), 46),
        ((116, 748), (684, 748), 48),
        ((98, 832), (702, 832), 44),
        ((110, 920), (690, 920), 32),
    ]


def make_light_wire():
    paths = []
    for (x1, y1), (x2, y2), sag in light_swags():
        mx = (x1 + x2) / 2
        my = y1 + sag * 1.35
        cx1 = x1 + (x2 - x1) * 0.32
        cx2 = x1 + (x2 - x1) * 0.68
        paths.append(f"M{x1} {y1} C{cx1} {my} {cx2} {my} {x2} {y2}")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1040" width="800" height="1040" fill="none">
<g stroke="#0B1913" stroke-width="2.4" opacity=".28" fill="none" stroke-linecap="round">
  {''.join(f'<path d="{d}" transform="translate(0 2)"/>' for d in paths)}
</g>
<g stroke="#C7A66A" stroke-width="1.15" opacity=".68" fill="none" stroke-linecap="round">
  {''.join(f'<path d="{d}"/>' for d in paths)}
</g>
<g stroke="#F0D79F" stroke-width=".45" opacity=".55" fill="none" stroke-linecap="round">
  {''.join(f'<path d="{d}" transform="translate(-0.6 -1)"/>' for d in paths)}
</g>
</svg>'''


def make_light_bulbs():
    rng = random.Random(9917)
    bulbs = []
    for (x1, y1), (x2, y2), sag in light_swags():
        for k in range(1, 9):
            t = k / 9 + rng.uniform(-0.025, 0.025)
            # quadratic-ish cubic evaluation (same control points as wire)
            mt = 1 - t
            cx1, cy1 = x1 + (x2 - x1) * 0.32, y1 + sag * 1.35
            cx2, cy2 = x1 + (x2 - x1) * 0.68, y1 + sag * 1.35
            px = mt**3 * x1 + 3 * mt**2 * t * cx1 + 3 * mt * t**2 * cx2 + t**3 * x2
            py = mt**3 * y1 + 3 * mt**2 * t * cy1 + 3 * mt * t**2 * cy2 + t**3 * y2
            size = rng.uniform(3.4, 5.4)
            delay = rng.uniform(0, 5)
            dur = rng.uniform(3.8, 6.8)
            bulbs.append(
                f'<g class="tou-bulb" style="animation-delay:-{delay:.2f}s;animation-duration:{dur:.2f}s">'
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="{size*3.2:.1f}" fill="url(#bulbGlow)"/>'
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="{size:.1f}" fill="#FFE8B4"/>'
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="{size*0.42:.1f}" fill="#FFFCF2"/>'
                f'</g>'
            )
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1040" width="800" height="1040" fill="none">
<defs>
  <radialGradient id="bulbGlow" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#FFE3A6" stop-opacity=".9"/>
    <stop offset=".38" stop-color="#E9BF7A" stop-opacity=".34"/>
    <stop offset="1" stop-color="#E9BF7A" stop-opacity="0"/>
  </radialGradient>
</defs>
{''.join(bulbs)}
</svg>'''


# ---------------------------------------------------------------------------
# environment
# ---------------------------------------------------------------------------
def make_winter_night():
    rng = random.Random(2026)
    stars = []
    for _ in range(70):
        x = rng.uniform(0, 1600); y = rng.uniform(0, 520)
        r = rng.uniform(0.6, 1.9); o = rng.uniform(0.15, 0.65)
        stars.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="#E9F0E4" opacity="{o:.2f}"/>')

    def pine(x, base, h, dark="#0A1812"):
        w = h * 0.36
        tiers = []
        for i in range(5):
            t = i / 4
            y0 = base - h + t * h * 0.72
            ww = w * (0.28 + t * 0.72)
            tiers.append(
                f'<path d="M{x:.1f} {y0:.1f} L{x-ww*0.58:.1f} {y0+h*0.26:.1f} L{x-ww*0.26:.1f} {y0+h*0.23:.1f} '
                f'L{x-ww:.1f} {y0+h*0.48:.1f} L{x+ww:.1f} {y0+h*0.48:.1f} L{x+ww*0.26:.1f} {y0+h*0.23:.1f} '
                f'L{x+ww*0.58:.1f} {y0+h*0.26:.1f} Z" fill="{dark}"/>'
            )
        tiers.append(f'<rect x="{x-2:.1f}" y="{base-6:.1f}" width="4" height="14" fill="{dark}"/>')
        return "".join(tiers)

    pines_back = "".join([
        pine(110, 760, 220, "#0A1A14"), pine(185, 780, 300, "#0B1D16"), pine(58, 790, 270, "#081510"),
        pine(1470, 770, 250, "#0A1A14"), pine(1540, 790, 300, "#0A1812"), pine(1392, 792, 180, "#0B1D16"),
    ])
    pines_front = "".join([
        pine(26, 900, 420, "#07120D"), pine(142, 930, 330, "#08140F"),
        pine(1578, 900, 430, "#07120D"), pine(1466, 934, 310, "#08140F"),
    ])
    snow = []
    for _ in range(85):
        x = rng.uniform(0, 1600); y = rng.uniform(40, 900)
        r = rng.uniform(0.8, 2.4); o = rng.uniform(0.12, 0.55)
        snow.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}" fill="#F3EBDD" opacity="{o:.2f}"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000" preserveAspectRatio="xMidYMid slice" fill="none">
<defs>
  <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#08130F"/><stop offset=".34" stop-color="#0F2119"/>
    <stop offset=".62" stop-color="#173126"/><stop offset=".82" stop-color="#1E3B2D"/>
    <stop offset="1" stop-color="#14271F"/>
  </linearGradient>
  <radialGradient id="horizonGlow" cx="72%" cy="66%" r="46%">
    <stop offset="0" stop-color="#D8B47A" stop-opacity=".30"/>
    <stop offset=".42" stop-color="#C7A66A" stop-opacity=".10"/>
    <stop offset="1" stop-color="#C7A66A" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="topHaze" cx="28%" cy="10%" r="52%">
    <stop offset="0" stop-color="#486A58" stop-opacity=".32"/>
    <stop offset="1" stop-color="#14271F" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#B9C9C5" stop-opacity="0"/>
    <stop offset=".5" stop-color="#B9C9C5" stop-opacity=".11"/>
    <stop offset="1" stop-color="#B9C9C5" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="hillBack" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#203A2C"/><stop offset="1" stop-color="#14271F"/>
  </linearGradient>
  <linearGradient id="hillMid" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1A3327"/><stop offset="1" stop-color="#0D1D16"/>
  </linearGradient>
  <filter id="blurMist"><feGaussianBlur stdDeviation="16"/></filter>
  <filter id="blurSoft"><feGaussianBlur stdDeviation="4"/></filter>
  <radialGradient id="windowGlow" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#FFE1A0" stop-opacity=".95"/>
    <stop offset=".35" stop-color="#E9BF7A" stop-opacity=".45"/>
    <stop offset="1" stop-color="#E9BF7A" stop-opacity="0"/>
  </radialGradient>
</defs>
<rect width="1600" height="1000" fill="url(#nightSky)"/>
<rect width="1600" height="1000" fill="url(#topHaze)"/>
<rect width="1600" height="1000" fill="url(#horizonGlow)"/>
<g>{''.join(stars)}</g>
<!-- moon haze -->
<circle cx="270" cy="170" r="150" fill="#B9C9C5" opacity=".05" filter="url(#blurMist)"/>
<circle cx="270" cy="170" r="42" fill="#DCE7DF" opacity=".13" filter="url(#blurSoft)"/>
<!-- layered paper-cut hills -->
<path d="M0 690 C160 640 300 660 440 700 C600 746 720 690 880 660 C1040 630 1180 690 1320 690 C1430 690 1520 670 1600 650 V1000 H0 Z" fill="url(#hillBack)" opacity=".88"/>
<g opacity=".95">{pines_back}</g>
<path d="M0 790 C190 748 360 780 560 806 C760 832 900 780 1080 772 C1260 764 1420 808 1600 780 V1000 H0 Z" fill="url(#hillMid)"/>
<rect x="0" y="700" width="1600" height="180" fill="url(#mist)" filter="url(#blurMist)"/>
<!-- distant cottage with warm window -->
<g transform="translate(162 618)">
  <ellipse cx="28" cy="34" rx="120" ry="80" fill="url(#windowGlow)" opacity=".85"/>
  <path d="M-10 54 L26 12 L62 54 Z" fill="#12271E" stroke="#2E4A3C" stroke-width="1"/>
  <path d="M-10 54 L26 12 L62 54" stroke="#DCE7DF" stroke-width="2" opacity=".35" fill="none"/>
  <rect x="-2" y="54" width="56" height="38" fill="#0F231A" stroke="#2A4537" stroke-width="1"/>
  <rect x="22" y="64" width="13" height="15" rx="1" fill="#FFE0A0"/>
  <rect x="22" y="64" width="13" height="15" rx="1" fill="none" stroke="#C7A66A" stroke-width=".8" opacity=".8"/>
  <path d="M28.5 64 V79 M22 71.5 H35" stroke="#7A5B2E" stroke-width=".9"/>
  <rect x="-4" y="90" width="60" height="5" rx="2.5" fill="#DCE7DF" opacity=".25"/>
</g>
<!-- foreground dark ground -->
<path d="M0 880 C240 840 420 900 640 920 C880 942 1100 884 1320 880 C1450 878 1530 898 1600 892 V1000 H0 Z" fill="#0B1813"/>
<g opacity=".9">{pines_front}</g>
<g>{''.join(snow)}</g>
<!-- vignette -->
<radialGradient id="vig" cx="50%" cy="46%" r="72%">
  <stop offset=".45" stop-color="#06100C" stop-opacity="0"/>
  <stop offset="1" stop-color="#06100C" stop-opacity=".62"/>
</radialGradient>
<rect width="1600" height="1000" fill="url(#vig)"/>
</svg>'''


def make_snow_ground():
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 230" width="1600" height="230" preserveAspectRatio="none" fill="none">
<defs>
  <linearGradient id="snowBack" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#DDE8E1"/><stop offset="1" stop-color="#AFC3BC"/>
  </linearGradient>
  <linearGradient id="snowFront" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#F6F3E9"/><stop offset="1" stop-color="#D6E1DA"/>
  </linearGradient>
  <linearGradient id="snowShade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8EA8A0" stop-opacity=".45"/><stop offset="1" stop-color="#8EA8A0" stop-opacity="0"/>
  </linearGradient>
</defs>
<path d="M0 104 C120 80 220 96 330 112 C470 132 560 92 700 88 C850 84 930 120 1070 116 C1220 112 1330 78 1460 88 C1530 94 1570 104 1600 100 V230 H0 Z" fill="url(#snowBack)" opacity=".72"/>
<path d="M0 140 C130 116 260 136 390 148 C530 160 650 126 800 122 C960 118 1080 152 1220 150 C1360 148 1480 124 1600 132 V230 H0 Z" fill="url(#snowShade)" opacity=".8"/>
<path d="M0 160 C150 136 280 154 430 170 C580 186 700 146 860 146 C1020 146 1140 178 1290 176 C1420 174 1520 152 1600 156 V230 H0 Z" fill="url(#snowFront)"/>
<path d="M0 160 C150 136 280 154 430 170 C580 186 700 146 860 146 C1020 146 1140 178 1290 176 C1420 174 1520 152 1600 156" stroke="#FFFFFF" stroke-width="2" opacity=".55" fill="none"/>
<g fill="#FFFFFF" opacity=".5">
  <circle cx="140" cy="188" r="1.4"/><circle cx="330" cy="202" r="1.1"/><circle cx="520" cy="190" r="1.6"/>
  <circle cx="760" cy="176" r="1.2"/><circle cx="980" cy="196" r="1.4"/><circle cx="1220" cy="200" r="1.2"/>
  <circle cx="1430" cy="188" r="1.5"/>
</g>
</svg>'''


def make_distant_window():
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 300" width="320" height="300" fill="none">
<defs>
  <radialGradient id="winGlow" cx="50%" cy="48%" r="52%">
    <stop offset="0" stop-color="#FFE4A6" stop-opacity=".9"/>
    <stop offset=".45" stop-color="#E9BF7A" stop-opacity=".28"/>
    <stop offset="1" stop-color="#E9BF7A" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="winWarm" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFE8B4"/><stop offset="1" stop-color="#D79E52"/>
  </linearGradient>
  <linearGradient id="frameWood" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#573923"/><stop offset="1" stop-color="#2A1A10"/>
  </linearGradient>
</defs>
<circle cx="160" cy="140" r="150" fill="url(#winGlow)"/>
<!-- cottage roof + wall silhouette -->
<path d="M18 120 L160 22 L302 120" stroke="#1B3126" stroke-width="13" stroke-linecap="round"/>
<path d="M18 120 L160 22 L302 120" stroke="#DCE7DF" stroke-width="5" stroke-linecap="round" opacity=".4"/>
<rect x="44" y="118" width="232" height="160" rx="3" fill="#132A20" stroke="#2A4436" stroke-width="2"/>
<!-- window arch -->
<path d="M104 250 V154 C104 122 128 102 160 102 C192 102 216 122 216 154 V250 Z" fill="url(#winWarm)"/>
<path d="M104 250 V154 C104 122 128 102 160 102 C192 102 216 122 216 154 V250" stroke="url(#frameWood)" stroke-width="7"/>
<path d="M160 104 V250 M106 174 H214" stroke="url(#frameWood)" stroke-width="5"/>
<path d="M100 250 H220" stroke="#C7A66A" stroke-width="3" opacity=".65"/>
<!-- snow on sill and roof -->
<path d="M88 248 C112 240 140 246 160 242 C180 246 208 240 232 248 C208 258 112 258 88 248Z" fill="#F3EBDD" opacity=".85"/>
<path d="M22 118 C64 96 112 62 160 28 C208 62 256 96 298 118" stroke="#F3EBDD" stroke-width="4" stroke-linecap="round" opacity=".7"/>
<!-- frost fern corners -->
<g stroke="#FFFFFF" stroke-width=".8" opacity=".4" stroke-linecap="round">
  <path d="M110 240 C124 230 128 216 126 204 M118 232 l-7 -2 M122 224 l-7 -3 M125 214 l-6 -3"/>
  <path d="M210 240 C196 230 192 216 194 204 M202 232 l7 -2 M198 224 l7 -3 M195 214 l6 -3"/>
</g>
</svg>'''


def make_snowfall_texture():
    rng = random.Random(44)
    dots = []
    for _ in range(46):
        x = rng.uniform(0, 360); y = rng.uniform(0, 360)
        r = rng.uniform(0.8, 2.6); o = rng.uniform(0.2, 0.8)
        dots.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="#F3EBDD" opacity="{o:.2f}"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="360" height="360" fill="none">
{''.join(dots)}
</svg>'''


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------
def build_tree_and_env():
    write("tree/tree-back-branches.svg", make_tree_layer("back"))
    write("tree/tree-middle-branches.svg", make_tree_layer("middle"))
    write("tree/tree-front-branches.svg", make_tree_layer("front"))
    write("tree/tree-trunk-roots.svg", make_trunk())
    write("tree/tree-star.svg", make_star())
    write("tree/tree-light-wire.svg", make_light_wire())
    write("tree/tree-light-bulbs.svg", make_light_bulbs())
    write("environment/winter-night.svg", make_winter_night())
    write("environment/snow-ground.svg", make_snow_ground())
    write("environment/distant-window.svg", make_distant_window())
    write("environment/snowfall-texture.svg", make_snowfall_texture())
    # remove old placeholder tree files if present (keep dir clean)
    for stale in ["tree-back.svg", "tree-middle.svg", "tree-front.svg", "tree-trunk.svg",
                  "star-topper.svg", "fairy-light-wire.svg"]:
        p = os.path.join(BASE, "tree", stale)
        if os.path.exists(p):
            os.remove(p)




# ===========================================================================
# ORNAMENTS / DECORATIONS / OBJECTS / MATERIALS
# ===========================================================================
BRASS = '''<linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#F4DFAD"/><stop offset=".36" stop-color="#D6B47A"/>
  <stop offset=".66" stop-color="#A98348"/><stop offset=".86" stop-color="#C7A66A"/>
  <stop offset="1" stop-color="#8E6C39"/></linearGradient>'''

VELVET = '''<linearGradient id="velvet" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#B14C59"/><stop offset=".42" stop-color="#8B3440"/>
  <stop offset=".78" stop-color="#682330"/><stop offset="1" stop-color="#4C1722"/></linearGradient>'''

PAPER = '''<linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#FCF7EC"/><stop offset=".62" stop-color="#F3EBDD"/>
  <stop offset="1" stop-color="#E3D5BE"/></linearGradient>'''

GLASS = '''<radialGradient id="glassTint" cx="34%" cy="28%" r="78%">
  <stop offset="0" stop-color="#FFFFFF" stop-opacity=".55"/>
  <stop offset=".34" stop-color="#F3EBDD" stop-opacity=".18"/>
  <stop offset=".72" stop-color="#B9C9C5" stop-opacity=".2"/>
  <stop offset="1" stop-color="#7D9A92" stop-opacity=".38"/></radialGradient>'''


def svg_open(vb_w, vb_h, extra=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vb_w} {vb_h}" width="{vb_w}" height="{vb_h}" fill="none" {extra}>'


def make_ornaments():
    # glass bauble
    write("ornaments/glass-bauble.svg", svg_open(200, 250) + f'''<defs>{BRASS}{GLASS}
<radialGradient id="baubleShade" cx="50%" cy="50%" r="50%">
  <stop offset=".72" stop-color="#0B1A14" stop-opacity="0"/><stop offset="1" stop-color="#0B1A14" stop-opacity=".36"/></radialGradient>
</defs>
<ellipse cx="106" cy="228" rx="50" ry="9" fill="#05100C" opacity=".35"/>
<circle cx="100" cy="18" r="9" stroke="url(#brass)" stroke-width="3"/>
<path d="M100 27 V36" stroke="#C7A66A" stroke-width="2"/>
<rect x="82" y="34" width="36" height="24" rx="4" fill="url(#brass)" stroke="#7C5F33" stroke-width="1"/>
<path d="M88 39 V53 M94 38 V54 M106 38 V54 M112 39 V53" stroke="#6F532A" stroke-width=".8" opacity=".6"/>
<rect x="88" y="56" width="24" height="8" rx="3" fill="#9F7B44" stroke="#6F532A" stroke-width=".8"/>
<circle cx="100" cy="146" r="76" fill="url(#glassTint)" stroke="url(#brass)" stroke-width="5"/>
<circle cx="100" cy="146" r="76" fill="url(#baubleShade)"/>
<circle cx="100" cy="146" r="68" fill="none" stroke="#F5E8C8" stroke-width="1.2" opacity=".5"/>
<path d="M44 126 C48 94 70 76 98 72" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".55"/>
<path d="M36 150 C38 128 44 114 52 102" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".55"/>
<circle cx="76" cy="90" r="4" fill="#FFFFFF" opacity=".65"/>
<path d="M64 202 C88 214 124 212 144 192" stroke="#F4DFAD" stroke-width="2" stroke-linecap="round" opacity=".38"/>
<path d="M150 116 C162 138 160 168 146 190" stroke="#B9C9C5" stroke-width="1.4" opacity=".45"/>
<g fill="#FFFFFF" opacity=".5"><circle cx="118" cy="88" r="1.4"/><circle cx="134" cy="102" r="1"/><circle cx="148" cy="126" r="1.2"/></g>
</svg>''')

    # oval locket
    write("ornaments/oval-locket.svg", svg_open(190, 260) + f'''<defs>{BRASS}{GLASS}
<linearGradient id="lockShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B1A14" stop-opacity="0"/><stop offset="1" stop-color="#0B1A14" stop-opacity=".34"/></linearGradient></defs>
<ellipse cx="100" cy="240" rx="42" ry="8" fill="#05100C" opacity=".35"/>
<circle cx="95" cy="18" r="10" stroke="url(#brass)" stroke-width="3"/>
<path d="M95 28 V42" stroke="#C7A66A" stroke-width="2.2"/>
<rect x="84" y="38" width="22" height="16" rx="4" fill="url(#brass)" stroke="#7C5F33" stroke-width="1"/>
<ellipse cx="95" cy="148" rx="67" ry="90" fill="url(#brass)" stroke="#7C5F33" stroke-width="1.4"/>
<ellipse cx="95" cy="148" rx="59" ry="82" fill="url(#glassTint)" stroke="#F2DDA8" stroke-width="1.5"/>
<ellipse cx="95" cy="148" rx="59" ry="82" fill="url(#lockShade)"/>
<ellipse cx="95" cy="148" rx="52" ry="74" fill="none" stroke="#F2DDA8" stroke-width=".8" opacity=".45" stroke-dasharray="1 5"/>
<path d="M50 132 C53 100 70 82 94 76" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".5"/>
<path d="M48 166 C52 190 68 208 88 216" stroke="#F4DFAD" stroke-width="1.6" opacity=".35"/>
<circle cx="95" cy="36" r="2.4" fill="#E9BF7A"/>
<g fill="#8E6C39" opacity=".7"><circle cx="95" cy="222" r="2"/><circle cx="95" cy="74" r="2"/><circle cx="30" cy="148" r="2"/><circle cx="160" cy="148" r="2"/></g>
</svg>''')

    # star frame
    pts = []
    cx, cy = 120, 134
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = 88 if i % 2 == 0 else 42
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    star = "M" + " L".join(fmt(x, y) for x, y in pts) + " Z"
    pts_in = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = 68 if i % 2 == 0 else 31
        pts_in.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    star_in = "M" + " L".join(fmt(x, y) for x, y in pts_in) + " Z"
    write("ornaments/star-frame.svg", svg_open(240, 255) + f'''<defs>{BRASS}{GLASS}</defs>
<ellipse cx="124" cy="236" rx="46" ry="8" fill="#05100C" opacity=".32"/>
<circle cx="120" cy="16" r="10" stroke="url(#brass)" stroke-width="3"/>
<path d="M120 26 V44" stroke="#C7A66A" stroke-width="2"/>
<path d="{star}" fill="#3A2A12" opacity=".25" transform="translate(2 5)"/>
<path d="{star}" fill="url(#glassTint)" stroke="url(#brass)" stroke-width="6" stroke-linejoin="round"/>
<path d="{star_in}" fill="none" stroke="#F4DFAD" stroke-width="1.1" opacity=".55"/>
<path d="M66 110 C82 86 102 72 120 70" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".4"/>
<g fill="#E9BF7A"><circle cx="120" cy="46" r="3"/><circle cx="54" cy="108" r="2"/><circle cx="186" cy="108" r="2"/></g>
<path d="M84 196 L100 206 L116 192" stroke="#F4DFAD" stroke-width="1.4" opacity=".45" stroke-linecap="round"/>
</svg>''')

    # polaroid frame
    write("ornaments/polaroid-frame.svg", svg_open(220, 272) + f'''<defs>{PAPER}
<linearGradient id="ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D8CBB7"/><stop offset="1" stop-color="#A99880"/></linearGradient></defs>
<g transform="rotate(-2.2 110 136)">
<rect x="29" y="30" width="162" height="208" rx="3" fill="#05100C" opacity=".28" transform="translate(3 5)"/>
<rect x="29" y="30" width="162" height="208" rx="3" fill="url(#paper)" stroke="#B7A388" stroke-width="1.2"/>
<rect x="42" y="43" width="136" height="140" fill="url(#ph)" stroke="#9D8A70" stroke-width="1"/>
<path d="M30 30 H190" stroke="#FFFFFF" stroke-width="1.2" opacity=".55"/>
<path d="M60 213 H144 M74 223 H132" stroke="#B7A388" stroke-width="1.2" opacity=".6" stroke-linecap="round"/>
<circle cx="110" cy="30" r="4" fill="#5A4935"/>
<path d="M110 26 C104 14 96 10 92 14 C88 18 98 24 110 27 C122 24 132 18 128 14 C124 10 116 14 110 26" stroke="#C7A66A" stroke-width="1.3" opacity=".85"/>
</g></svg>''')

    # enamel medal
    write("ornaments/enamel-medal.svg", svg_open(200, 252) + f'''<defs>{BRASS}{VELVET}
<radialGradient id="enamel" cx="36%" cy="30%" r="72%"><stop offset="0" stop-color="#4E7D61"/><stop offset=".55" stop-color="#2D5A44"/><stop offset="1" stop-color="#173A2B"/></radialGradient>
<linearGradient id="ribbonG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A84A56"/><stop offset="1" stop-color="#6A2330"/></linearGradient></defs>
<ellipse cx="106" cy="232" rx="48" ry="8" fill="#05100C" opacity=".33"/>
<path d="M74 8 L100 78 L126 8 L146 18 L118 92 L82 92 L54 18 Z" fill="url(#ribbonG)" stroke="#5C1D27" stroke-width="1.2"/>
<path d="M74 8 L100 78 L126 8" stroke="#D18A92" stroke-width="1" opacity=".5"/>
<path d="M84 34 L116 34 M88 52 L112 52" stroke="#F2DDA8" stroke-width="1" opacity=".55"/>
<circle cx="100" cy="152" r="66" fill="url(#brass)" stroke="#7C5F33" stroke-width="1.6"/>
<circle cx="100" cy="152" r="58" fill="url(#enamel)" stroke="#F4DFAD" stroke-width="2.2"/>
<circle cx="100" cy="152" r="50" fill="none" stroke="#F4DFAD" stroke-width=".9" opacity=".45" stroke-dasharray="1 4"/>
<!-- embossed sprig / star motif -->
<path d="M100 118 L108 142 L132 142 L113 157 L120 181 L100 166 L80 181 L87 157 L68 142 L92 142 Z" fill="#E9BF7A" stroke="#F8E6B9" stroke-width="1"/>
<circle cx="100" cy="150" r="5" fill="#8B3440" stroke="#F4DFAD" stroke-width="1"/>
<path d="M40 152 C40 118 58 92 86 82" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".35"/>
<g fill="#8E6C39"><circle cx="100" cy="92" r="2"/><circle cx="38" cy="152" r="2"/><circle cx="162" cy="152" r="2"/></g>
</svg>''')

    # wish tag
    write("ornaments/wish-tag.svg", svg_open(180, 274) + f'''<defs>{PAPER}
<linearGradient id="kraft" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0E2C9"/><stop offset="1" stop-color="#D5BE99"/></linearGradient></defs>
<ellipse cx="96" cy="256" rx="44" ry="7" fill="#05100C" opacity=".3"/>
<path d="M90 4 C94 22 88 36 90 44" stroke="#C7A66A" stroke-width="1.6" stroke-linecap="round"/>
<path d="M90 4 C82 14 82 28 90 44" stroke="#E3C78F" stroke-width=".8" opacity=".7"/>
<path d="M46 42 H134 L156 66 V244 C156 249 152 252 147 252 H33 C28 252 24 249 24 244 V66 Z" fill="url(#kraft)" stroke="#A88E68" stroke-width="1.4"/>
<path d="M46 42 L24 66 H156 L134 42" fill="none" stroke="#A88E68" stroke-width="1"/>
<path d="M134 42 L156 66" stroke="#C7A66A" stroke-width="2.4" opacity=".8"/>
<circle cx="90" cy="50" r="7" fill="#2B1C12" opacity=".25"/>
<circle cx="90" cy="48" r="6.5" fill="#F3EBDD" stroke="url(#brass)" stroke-width="2.4"/>
<rect x="38" y="76" width="104" height="158" fill="none" stroke="#B89C72" stroke-width=".9" opacity=".55"/>
<rect x="43" y="81" width="94" height="148" fill="none" stroke="#B89C72" stroke-width=".6" opacity=".35" stroke-dasharray="1 4"/>
<!-- small botanical sprig -->
<g stroke="#7B8F6A" stroke-width="1.1" opacity=".6" stroke-linecap="round">
  <path d="M120 224 C110 208 102 194 94 180"/>
  <path d="M110 206 C118 202 122 196 123 190 M102 194 C110 190 113 184 114 178 M96 184 C103 181 106 176 107 170"/>
</g>
<circle cx="123" cy="189" r="2" fill="#8B3440" opacity=".65"/><circle cx="114" cy="177" r="2" fill="#8B3440" opacity=".65"/>
</svg>''')

    # ornament hook
    write("ornaments/ornament-hook.svg", svg_open(60, 92) + f'''<defs>{BRASS}</defs>
<path d="M30 8 V40 C30 52 16 54 14 66 C12 78 24 86 36 82" stroke="url(#brass)" stroke-width="4" stroke-linecap="round"/>
<rect x="24" y="4" width="12" height="8" rx="3" fill="url(#brass)" stroke="#7C5F33" stroke-width="1"/>
<path d="M26 48 H34 M25 54 H35 M25 60 H35" stroke="#8E6C39" stroke-width="1.2"/>
<circle cx="38" cy="82" r="4" fill="#E9BF7A" stroke="#8E6C39" stroke-width="1"/>
</svg>''')


def make_decorations():
    # velvet bow
    write("decorations/velvet-bow.svg", svg_open(270, 190) + f'''<defs>{VELVET}
<linearGradient id="velvetLight" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C96A75"/><stop offset="1" stop-color="#8B3440"/></linearGradient></defs>
<ellipse cx="136" cy="172" rx="86" ry="9" fill="#05100C" opacity=".28"/>
<path d="M132 100 C96 118 60 154 40 180 C66 178 94 162 118 138 C126 128 132 116 136 108 Z" fill="url(#velvet)" stroke="#531A25" stroke-width="1.2"/>
<path d="M138 100 C174 118 210 154 230 180 C204 178 176 162 152 138 C144 128 138 116 134 108 Z" fill="url(#velvet)" stroke="#531A25" stroke-width="1.2"/>
<path d="M134 96 C106 58 52 48 36 70 C22 90 48 118 92 118 C112 118 126 110 134 100 Z" fill="url(#velvetLight)" stroke="#531A25" stroke-width="1.4"/>
<path d="M136 96 C164 58 218 48 234 70 C248 90 222 118 178 118 C158 118 144 110 136 100 Z" fill="url(#velvetLight)" stroke="#531A25" stroke-width="1.4"/>
<path d="M54 72 C72 76 98 90 116 108 M216 72 C198 76 172 90 154 108" stroke="#D58B93" stroke-width="1.2" opacity=".45" stroke-linecap="round"/>
<path d="M70 92 C86 90 102 96 114 104 M200 92 C184 90 168 96 156 104" stroke="#4C1722" stroke-width="1.3" opacity=".45" stroke-linecap="round"/>
<path d="M44 174 C70 160 96 132 120 112 M226 174 C200 160 174 132 150 112" stroke="#5C1D27" stroke-width="1.4" opacity=".5"/>
<rect x="118" y="88" width="34" height="32" rx="9" fill="url(#velvetLight)" stroke="#531A25" stroke-width="1.6"/>
<path d="M126 96 C132 102 138 102 144 96" stroke="#E0A2A8" stroke-width="1" opacity=".5"/>
</svg>''')

    # long ribbon
    write("decorations/burgundy-ribbon.svg", svg_open(100, 380) + f'''<defs>{VELVET}</defs>
<path d="M34 4 C44 70 24 118 38 186 C48 240 30 294 44 344 L50 376 L72 352 L82 368 C72 304 86 246 72 184 C60 126 78 74 68 4 Z" fill="url(#velvet)" stroke="#541A25" stroke-width="1.2"/>
<path d="M46 12 C54 78 38 128 50 192 C60 248 44 300 56 352" stroke="#D58B93" stroke-width="1.2" opacity=".4" stroke-linecap="round"/>
<path d="M60 20 C68 80 54 128 64 190 C72 246 60 302 68 350" stroke="#4C1722" stroke-width="1.2" opacity=".45" stroke-linecap="round"/>
<path d="M50 376 L60 356 L72 352" stroke="#E0A2A8" stroke-width="1" opacity=".3"/>
</svg>''')

    # pine cone
    rng = random.Random(71)
    scales = []
    for row in range(7):
        y = 38 + row * 21
        cols = 3 + (row % 2)
        for c in range(cols):
            x = 70 + (c - (cols - 1) / 2) * 22 + (row % 2) * 6
            scales.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="15" ry="12" fill="#5A3E28" stroke="#2E1E12" stroke-width="1"/>'
                          f'<path d="M{x-10:.1f} {y+3:.1f} C{x-4:.1f} {y-7:.1f} {x+4:.1f} {y-7:.1f} {x+10:.1f} {y+3:.1f}" stroke="#C7A66A" stroke-width="1" opacity=".38"/>')
    write("decorations/pine-cone.svg", svg_open(140, 190) + f'''<defs><linearGradient id="cone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7A5638"/><stop offset="1" stop-color="#3E291A"/></linearGradient></defs>
<ellipse cx="74" cy="176" rx="38" ry="7" fill="#05100C" opacity=".3"/>
<path d="M70 12 C68 26 72 34 70 42" stroke="#5E4128" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="70" cy="112" rx="44" ry="64" fill="url(#cone)" stroke="#2E1E12" stroke-width="1.4"/>
{''.join(scales)}
<path d="M42 76 C48 56 64 44 82 44" stroke="#D8B47A" stroke-width="2.4" stroke-linecap="round" opacity=".35"/>
</svg>''')

    # holly berries
    write("decorations/holly-berries.svg", svg_open(200, 160) + f'''<defs><linearGradient id="holly" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4B7557"/><stop offset="1" stop-color="#1B3A2A"/></linearGradient>
<radialGradient id="berry" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#E27A82"/><stop offset=".45" stop-color="#B23C49"/><stop offset="1" stop-color="#6E1E2B"/></radialGradient></defs>
<path d="M100 96 C78 62 42 56 14 70 C34 78 38 92 26 108 C48 110 60 98 64 84 C74 102 86 112 100 112 Z" fill="url(#holly)" stroke="#163023" stroke-width="1.2"/>
<path d="M100 96 C122 62 158 56 186 70 C166 78 162 92 174 108 C152 110 140 98 136 84 C126 102 114 112 100 112 Z" fill="url(#holly)" stroke="#163023" stroke-width="1.2"/>
<path d="M100 112 C94 128 82 138 68 142 C76 130 74 124 68 116 C80 118 90 118 100 112 Z" fill="url(#holly)" stroke="#163023" stroke-width="1.2"/>
<path d="M100 112 C106 128 118 138 132 142 C124 130 126 124 132 116 C120 118 110 118 100 112 Z" fill="url(#holly)" stroke="#163023" stroke-width="1.2"/>
<g stroke="#8FAE8B" stroke-width="1" opacity=".5" fill="none"><path d="M98 100 C78 86 56 78 32 76 M102 100 C122 86 144 78 168 76"/><path d="M66 90 L58 82 M80 94 L76 84 M132 92 L140 82 M118 94 L122 84"/></g>
<circle cx="92" cy="114" r="12" fill="url(#berry)" stroke="#5A1722" stroke-width="1"/><circle cx="112" cy="124" r="11" fill="url(#berry)" stroke="#5A1722" stroke-width="1"/>
<circle cx="96" cy="98" r="9" fill="url(#berry)" stroke="#5A1722" stroke-width="1"/>
<g fill="#FFF3F0" opacity=".55"><circle cx="88" cy="109" r="2.6"/><circle cx="108" cy="120" r="2.2"/><circle cx="93" cy="95" r="2"/></g>
</svg>''')

    # golden star
    write("decorations/golden-star.svg", svg_open(96, 96) + f'''<defs><radialGradient id="gs" cx="42%" cy="36%" r="68%"><stop offset="0" stop-color="#FFF5D8"/><stop offset=".5" stop-color="#E9BF7A"/><stop offset="1" stop-color="#A17C40"/></radialGradient></defs>
<path d="M48 8 L59 35 L88 37 L66 56 L73 85 L48 69 L23 85 L30 56 L8 37 L37 35 Z" fill="url(#gs)" stroke="#F4DFAD" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M48 24 L54 42 L70 43 L57 53 L61 69 L48 60 L35 69 L39 53 L26 43 L42 42 Z" fill="#FFF3D4" opacity=".45"/>
</svg>''')

    # miniature gift
    write("decorations/miniature-gift.svg", svg_open(210, 210) + f'''<defs>{VELVET}
<linearGradient id="giftSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6A2330"/><stop offset="1" stop-color="#9E3E4B"/></linearGradient>
<linearGradient id="giftGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4DFAD"/><stop offset=".5" stop-color="#C7A66A"/><stop offset="1" stop-color="#8E6C39"/></linearGradient></defs>
<ellipse cx="110" cy="192" rx="76" ry="12" fill="#05100C" opacity=".32"/>
<path d="M34 92 H176 V180 C176 186 171 190 165 190 H45 C39 190 34 186 34 180 Z" fill="url(#velvet)" stroke="#4C1722" stroke-width="1.4"/>
<path d="M176 92 L192 78 V164 L176 180 Z" fill="url(#giftSide)" stroke="#4C1722" stroke-width="1.2"/>
<path d="M26 82 C26 76 30 72 36 72 H172 C178 72 182 76 182 82 V94 H26 Z" fill="#A64653" stroke="#4C1722" stroke-width="1.4"/>
<path d="M92 72 H118 V190 H92 Z" fill="url(#giftGold)" opacity=".95"/>
<path d="M26 104 H182" stroke="url(#giftGold)" stroke-width="11" opacity=".9"/>
<path d="M105 74 C92 56 72 54 68 64 C64 74 84 80 104 78 C88 62 72 68 68 78" stroke="url(#giftGold)" stroke-width="6" stroke-linecap="round"/>
<path d="M106 74 C118 54 140 54 144 64 C148 74 128 80 106 78 C122 62 140 68 144 78" stroke="url(#giftGold)" stroke-width="6" stroke-linecap="round"/>
<rect x="140" y="136" width="34" height="42" fill="#F3EBDD" stroke="#B7A388" stroke-width="1" transform="rotate(-5 157 157)"/>
<path d="M147 148 H166 M148 156 H162" stroke="#8B3440" stroke-width="1.3" opacity=".65"/>
<path d="M110 96 V186" stroke="#F6E6BE" stroke-width="1" opacity=".4"/>
</svg>''')

    # gift boxes cluster for the tree base
    write("decorations/gift-boxes.svg", svg_open(380, 250) + f'''<defs>{VELVET}
<linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4DFAD"/><stop offset=".5" stop-color="#C7A66A"/><stop offset="1" stop-color="#8A6837"/></linearGradient>
<linearGradient id="gPine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3E6B51"/><stop offset="1" stop-color="#1D3B2B"/></linearGradient>
<linearGradient id="gSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5B1E28"/><stop offset="1" stop-color="#8B3440"/></linearGradient>
<linearGradient id="ivoryBox" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBF4E6"/><stop offset="1" stop-color="#D9C7AA"/></linearGradient></defs>
<ellipse cx="192" cy="224" rx="160" ry="18" fill="#0A1611" opacity=".35"/>
<!-- large burgundy box -->
<path d="M50 104 H190 V214 C190 221 184 226 178 226 H62 C56 226 50 221 50 214 Z" fill="url(#velvet)" stroke="#4C1722" stroke-width="1.5"/>
<path d="M190 104 L214 86 V196 L190 214 Z" fill="url(#gSide)" stroke="#4C1722" stroke-width="1.4"/>
<path d="M40 90 C40 83 45 79 52 79 H188 C195 79 200 83 200 90 V106 H40 Z" fill="#A64653" stroke="#4C1722" stroke-width="1.5"/>
<path d="M108 79 H132 V226 H108 Z" fill="url(#gGold)"/>
<path d="M40 124 H200" stroke="url(#gGold)" stroke-width="13"/>
<path d="M118 82 C102 58 78 58 74 70 C70 82 94 88 118 86 C102 66 80 74 78 86" stroke="url(#gGold)" stroke-width="6.5" stroke-linecap="round"/>
<path d="M122 82 C138 58 164 58 168 70 C172 82 148 88 122 86 C138 66 162 74 164 86" stroke="url(#gGold)" stroke-width="6.5" stroke-linecap="round"/>
<!-- ivory small box -->
<path d="M214 142 H300 V220 C300 225 296 228 291 228 H223 C218 228 214 225 214 220 Z" fill="url(#ivoryBox)" stroke="#A88E68" stroke-width="1.3"/>
<path d="M300 142 L316 130 V208 L300 220 Z" fill="#D9C7AA" stroke="#A88E68" stroke-width="1.2"/>
<path d="M208 132 C208 127 212 124 217 124 H298 C303 124 307 127 307 132 V144 H208 Z" fill="#F3EBDD" stroke="#A88E68" stroke-width="1.3"/>
<path d="M252 124 H268 V228 H252 Z" fill="url(#gPine)"/>
<path d="M208 156 H307" stroke="url(#gPine)" stroke-width="8"/>
<path d="M260 126 C250 112 236 114 236 122 C236 130 250 132 260 128 C250 116 264 116 268 126" stroke="url(#gPine)" stroke-width="4.5" stroke-linecap="round"/>
<!-- pine green tiny box front -->
<path d="M144 164 H204 V228 H144 Z" fill="url(#gPine)" stroke="#12261C" stroke-width="1.3"/>
<path d="M144 164 L156 154 H212 L204 164 Z" fill="#4B7A5E" stroke="#12261C" stroke-width="1.2"/>
<path d="M168 154 H182 V228 H168 Z" fill="url(#gGold)" opacity=".92"/>
<path d="M144 178 H204" stroke="url(#gGold)" stroke-width="7"/>
<!-- tag -->
<path d="M282 150 C292 160 294 178 286 190" stroke="#C7A66A" stroke-width="1.2"/>
<rect x="270" y="178" width="34" height="26" rx="2" fill="#F3EBDD" stroke="#B7A388" stroke-width="1" transform="rotate(7 287 191)"/>
<!-- snow dust -->
<path d="M42 88 C80 80 125 84 160 82 M300 120 C324 114 342 118 356 114" stroke="#F8F5EC" stroke-width="4" stroke-linecap="round" opacity=".65"/>
<g fill="#F3EBDD" opacity=".7"><circle cx="58" cy="218" r="2"/><circle cx="228" cy="222" r="1.8"/><circle cx="330" cy="210" r="1.6"/><circle cx="188" cy="120" r="1.4"/></g>
</svg>''')

    # fir twig
    write("decorations/fir-twig.svg", svg_open(420, 230) + make_twig_content(420, 230, 812) + "</svg>")

    # mistletoe
    write("decorations/mistletoe.svg", svg_open(210, 170) + '''<defs><linearGradient id="misLeaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B8767"/><stop offset="1" stop-color="#224433"/></linearGradient>
<radialGradient id="misBerry" cx="34%" cy="28%" r="70%"><stop offset="0" stop-color="#FFFDF4"/><stop offset=".7" stop-color="#E9E2CE"/><stop offset="1" stop-color="#BFAF8C"/></radialGradient></defs>
<path d="M30 20 C70 46 120 82 184 150" stroke="#6A5233" stroke-width="3" stroke-linecap="round" fill="none"/>
<g fill="url(#misLeaf)" stroke="#173124" stroke-width="1.1">
<path d="M72 48 C92 26 122 24 138 38 C124 56 96 62 72 48Z"/>
<path d="M112 86 C130 62 162 60 178 76 C162 94 132 100 112 86Z"/>
<path d="M78 76 C94 92 96 122 82 140 C64 124 62 96 78 76Z"/>
<path d="M128 112 C144 128 144 154 128 166 C112 150 112 126 128 112Z"/>
<path d="M56 34 C44 58 46 86 58 100 C72 80 72 52 56 34Z"/>
</g>
<g stroke="#A8C0A0" stroke-width=".8" opacity=".45" fill="none"><path d="M78 48 L126 40 M118 86 L168 78 M82 82 L84 132 M130 118 L132 158"/></g>
<g fill="url(#misBerry)" stroke="#B8A982" stroke-width=".8"><circle cx="94" cy="120" r="7"/><circle cx="108" cy="132" r="6.5"/><circle cx="94" cy="140" r="6"/><circle cx="152" cy="116" r="6.5"/><circle cx="164" cy="126" r="5.5"/></g>
<g fill="#FFFFFF" opacity=".7"><circle cx="92" cy="118" r="1.8"/><circle cx="106" cy="130" r="1.5"/><circle cx="150" cy="114" r="1.6"/></g>
</svg>''')


def make_twig_content(w, h, seed):
    """Lush fir branch used as chapter decoration."""
    rng = random.Random(seed)
    strokes = StrokeBucket()
    fills = []
    p0 = (w * 0.02, h * 0.74)
    p1 = (w * 0.30, h * 0.55)
    p2 = (w * 0.66, h * 0.34)
    p3 = (w * 0.96, h * 0.14)
    # main stem
    stem = f'<path d="M{fmt(*p0)} C{fmt(*p1)} {fmt(*p2)} {fmt(*p3)}" stroke="#4A3422" stroke-width="3.4" stroke-linecap="round" fill="none"/>'
    # twigs and needles
    for tw in range(7):
        t = 0.13 + tw * 0.115
        px, py = bez(p0, p1, p2, p3, t)
        tx, ty = bez_tan(p0, p1, p2, p3, t)
        normal = (-ty, tx)
        for side in (-1, 1):
            L = (1 - t * 0.55) * h * rng.uniform(0.28, 0.42)
            ex = px + normal[0] * side * L * 0.78 + tx * L * 0.42
            ey = py + normal[1] * side * L * 0.78 + ty * L * 0.42 + L * 0.18
            cx = px + normal[0] * side * L * 0.38 + tx * L * 0.2
            cy = py + normal[1] * side * L * 0.38 + ty * L * 0.2
            fills.append(f'<path d="M{fmt(px,py)} Q{fmt(cx,cy)} {fmt(ex,ey)}" stroke="#3D5E47" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".85"/>')
            for k in range(7):
                tt = 0.15 + k * 0.13
                mt = 1 - tt
                bx = mt * mt * px + 2 * mt * tt * cx + tt * tt * ex
                by = mt * mt * py + 2 * mt * tt * cy + tt * tt * ey
                dx = ex - px; dy = ey - py
                l = math.hypot(dx, dy) or 1
                px2, py2 = -dy / l, dx / l
                for ss in (-1, 1):
                    nx = bx + px2 * ss * rng.uniform(7, 15) + dx / l * 4
                    ny = by + py2 * ss * rng.uniform(7, 15) + dy / l * 4 + 3
                    col, wd, op = rng.choice([("#3F6D52", 1.1, .8), ("#5A8769", 1.1, .7), ("#76A080", 1.0, .55)])
                    strokes.add(col, wd, op, f"M{fmt(bx,by)} L{fmt(nx,ny)}")
    # top needles
    for k in range(22):
        t = rng.uniform(0.05, 0.98)
        px, py = bez(p0, p1, p2, p3, t)
        ang = rng.uniform(-2.8, -0.3)
        L = rng.uniform(9, 19)
        col, wd, op = rng.choice([("#4B785D", 1.1, .75), ("#689374", 1.1, .62), ("#8AAE8C", 1.0, .46)])
        strokes.add(col, wd, op, f"M{fmt(px,py)} L{fmt(px+math.cos(ang)*L, py+math.sin(ang)*L)}")
    berries = "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.2" fill="#B23C49" stroke="#6E1E2B" stroke-width=".8"/><circle cx="{x-1:.1f}" cy="{y-1:.1f}" r="1" fill="#F6C8CB" opacity=".6"/>'
                      for x, y in [(w*0.24, h*0.52), (w*0.48, h*0.34), (w*0.7, h*0.24)])
    return f'{stem}{"".join(fills)}{strokes.render()}{berries}'


def make_canopy_branch(w=1200, h=280, seed=55):
    """Wide garland of fir boughs hanging from the top of chapter scenes."""
    rng = random.Random(seed)
    strokes = StrokeBucket()
    fills = []
    # main vine
    vine = f'<path d="M-20 {h*0.18} C{w*0.25} {h*0.06} {w*0.55} {h*0.34} {w*0.78} {h*0.2} C{w*0.88} {h*0.13} {w*0.96} {h*0.1} {w+20} {h*0.22}" stroke="#3E2E1D" stroke-width="5" stroke-linecap="round" fill="none"/>'
    for k in range(14):
        t = (k + 0.5) / 14
        # approximate points along vine
        px = w * t
        py = h * (0.16 + 0.10 * math.sin(t * math.pi * 2.2 + 0.3))
        direction = 1 if k % 2 == 0 else -1
        length = rng.uniform(h * 0.34, h * 0.66)
        spread = rng.uniform(40, 95)
        tipx = px + direction * spread + rng.uniform(-15, 15)
        tipy = py + length
        cx1 = px + direction * spread * 0.3
        cy1 = py + length * 0.34
        cx2 = px + direction * spread * 0.82
        cy2 = py + length * 0.6
        fills.append(f'<path d="M{fmt(px,py)} C{fmt(cx1,cy1)} {fmt(cx2,cy2)} {fmt(tipx,tipy)}" stroke="#3C6049" stroke-width="{rng.uniform(5,8):.1f}" stroke-linecap="round" fill="none"/>')
        # needles along twig
        for j in range(11):
            tt = 0.12 + j * 0.075
            mt = 1 - tt
            bx = mt**3*px + 3*mt**2*tt*cx1 + 3*mt*tt**2*cx2 + tt**3*tipx
            by = mt**3*py + 3*mt**2*tt*cy1 + 3*mt*tt**2*cy2 + tt**3*tipy
            for s in (-1, 1):
                L = rng.uniform(13, 28) * (1 - tt * 0.3)
                nx = bx + s * L * rng.uniform(0.65, 1.05) + rng.uniform(-4, 4)
                ny = by + L * rng.uniform(0.15, 0.55)
                col, wd, op = rng.choice([("#234736", 1.8, .85), ("#355F47", 1.9, .8), ("#4D7A5D", 1.7, .65), ("#6E997A", 1.5, .45)])
                strokes.add(col, wd, op, f"M{fmt(bx,by)} Q{fmt((bx+nx)/2+rng.uniform(-3,3), (by+ny)/2-2)} {fmt(nx,ny)}")
        # tip needles fan
        for a in range(-2, 3):
            L = rng.uniform(16, 28)
            ang = math.atan2(tipy - cy2, tipx - cx2) + a * 0.32
            col, wd, op = rng.choice([("#3E6B51", 1.8, .8), ("#5C886A", 1.6, .6)])
            strokes.add(col, wd, op, f"M{fmt(tipx,tipy)} L{fmt(tipx+math.cos(ang)*L, tipy+math.sin(ang)*L)}")
    # top foliage clusters
    for _ in range(26):
        px = rng.uniform(0, w)
        py = rng.uniform(0, h * 0.18)
        for _ in range(3):
            L = rng.uniform(12, 24)
            ang = rng.uniform(0.3, 2.8)
            col, wd, op = rng.choice([("#204232", 1.8, .85), ("#356048", 1.8, .75), ("#4F7C60", 1.5, .5)])
            strokes.add(col, wd, op, f"M{fmt(px,py)} L{fmt(px+math.cos(ang)*L, py+math.sin(ang)*L)}")
    # soften with depth shadow
    return f'<defs><filter id="cbSoft" x="-5%" y="-20%" width="110%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#06120D" flood-opacity=".35"/></filter></defs><g filter="url(#cbSoft)">{vine}{"".join(fills)}{strokes.render()}</g>'


def make_velvet_drape():
    return svg_open(300, 900) + f'''<defs>
<linearGradient id="drapeBase" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#3B0F1A"/><stop offset=".25" stop-color="#6E2330"/>
  <stop offset=".48" stop-color="#9A3D4A"/><stop offset=".72" stop-color="#7A2735"/>
  <stop offset="1" stop-color="#3B0F1A"/></linearGradient>
<linearGradient id="drapeGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4DFAD"/><stop offset="1" stop-color="#9E7A43"/></linearGradient></defs>
<path d="M0 0 H300 C286 130 300 250 268 398 C244 512 268 648 236 770 C222 834 236 876 254 900 H0 Z" fill="url(#drapeBase)"/>
<g fill="none" stroke-linecap="round">
  <path d="M62 0 C82 160 48 320 76 480 C100 620 70 780 96 900" stroke="#C26672" stroke-width="9" opacity=".22"/>
  <path d="M138 0 C152 180 120 330 146 500 C168 650 140 790 158 900" stroke="#2F0A13" stroke-width="14" opacity=".35"/>
  <path d="M214 0 C226 170 196 340 222 500 C240 630 214 780 228 900" stroke="#C26672" stroke-width="7" opacity=".18"/>
</g>
<path d="M0 532 C70 548 140 548 206 528 C226 522 246 512 262 500 L262 532 C230 552 160 568 78 566 C48 565 20 560 0 556 Z" fill="url(#drapeGold)" opacity=".78"/>
<path d="M0 556 C60 572 150 574 232 552" stroke="#F4DFAD" stroke-width="1.5" opacity=".5" fill="none"/>
</svg>'''


def make_cabinet_wood():
    return svg_open(320, 320) + '''<defs>
<linearGradient id="woodA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B3227"/><stop offset=".5" stop-color="#14271F"/><stop offset="1" stop-color="#0E1D17"/></linearGradient>
</defs>
<rect width="320" height="320" fill="url(#woodA)"/>
<g stroke="#0A1611" stroke-width="2" opacity=".55"><path d="M0 80 H320 M0 160 H320 M0 240 H320 M80 0 V320 M160 0 V320 M240 0 V320"/></g>
<g stroke="#3A5C49" stroke-width=".8" opacity=".3" fill="none">
  <path d="M0 78 H320 M0 158 H320 M0 238 H320 M78 0 V320 M158 0 V320 M238 0 V320"/>
  <path d="M14 30 C80 22 160 36 240 28 C270 26 296 30 316 34" opacity=".4"/>
  <path d="M20 118 C92 110 170 124 246 116" opacity=".35"/>
  <path d="M18 202 C88 194 160 208 246 200" opacity=".35"/>
  <path d="M18 282 C88 274 160 288 246 280" opacity=".35"/>
</g>
<g fill="#C7A66A" opacity=".5"><circle cx="80" cy="80" r="2.2"/><circle cx="160" cy="80" r="2.2"/><circle cx="240" cy="80" r="2.2"/><circle cx="80" cy="160" r="2.2"/><circle cx="160" cy="160" r="2.2"/><circle cx="240" cy="160" r="2.2"/></g>
</svg>'''


def make_materials():
    write("materials/glass-reflection.svg", svg_open(200, 200) + '''<defs><linearGradient id="gr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".45" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<path d="M34 106 C36 60 70 28 114 24" stroke="url(#gr)" stroke-width="14" stroke-linecap="round" fill="none"/>
<path d="M24 140 C28 118 34 102 44 88" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>
<circle cx="74" cy="42" r="4" fill="#fff" opacity=".55"/>
</svg>''')
    write("materials/gold-foil.svg", svg_open(160, 160) + '''<defs><linearGradient id="gf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8E8BC"/><stop offset=".3" stop-color="#C7A66A"/><stop offset=".55" stop-color="#F1D696"/><stop offset=".8" stop-color="#9E7A43"/><stop offset="1" stop-color="#D8B87A"/></linearGradient></defs>
<rect width="160" height="160" fill="url(#gf)"/>
<g fill="#FFF4D4" opacity=".35"><circle cx="20" cy="30" r="1.2"/><circle cx="66" cy="18" r="1"/><circle cx="120" cy="42" r="1.4"/><circle cx="40" cy="90" r="1"/><circle cx="96" cy="112" r="1.2"/><circle cx="140" cy="132" r="1"/></g>
</svg>''')
    write("materials/paper-grain.svg", '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 .16"/></feComponentTransfer></filter>
<rect width="180" height="180" filter="url(#grain)" opacity=".55"/>
</svg>''')
    write("materials/velvet-texture.svg", svg_open(200, 200) + '''<defs><linearGradient id="vt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A84A56" stop-opacity=".5"/><stop offset=".45" stop-color="#5C1D27" stop-opacity=".4"/><stop offset="1" stop-color="#3B0F1A" stop-opacity=".55"/></linearGradient></defs>
<rect width="200" height="200" fill="url(#vt)"/>
<g stroke="#E0A2A8" stroke-width=".7" opacity=".22" fill="none"><path d="M0 34 C60 26 130 44 200 34"/><path d="M0 84 C60 76 130 94 200 84"/><path d="M0 134 C60 126 130 144 200 134"/><path d="M0 184 C60 176 130 194 200 184"/></g>
</svg>''')


# ===========================================================================
# TEA / LETTERS / MEMORIES
# ===========================================================================
def make_tea():
    # hero boba cup
    write("tea/boba-cup.svg", svg_open(260, 380) + f'''<defs>
<linearGradient id="cupTea" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#E8CBA6"/><stop offset=".32" stop-color="#CFA477"/>
  <stop offset=".72" stop-color="#B07E54"/><stop offset="1" stop-color="#8A5C3A"/></linearGradient>
<linearGradient id="cupMilk" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#F6EBDD" stop-opacity=".95"/><stop offset=".64" stop-color="#E2C7A6" stop-opacity=".55"/><stop offset="1" stop-color="#C99C73" stop-opacity=".01"/></linearGradient>
<linearGradient id="cupGlass" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#FFFFFF" stop-opacity=".5"/><stop offset=".2" stop-color="#FFFFFF" stop-opacity=".12"/>
  <stop offset=".5" stop-color="#FFFFFF" stop-opacity=".02"/><stop offset=".8" stop-color="#FFFFFF" stop-opacity=".18"/>
  <stop offset="1" stop-color="#FFFFFF" stop-opacity=".5"/></linearGradient>
<linearGradient id="lidG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF6EC"/><stop offset="1" stop-color="#D9CBB6"/></linearGradient>
<linearGradient id="straw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A84A56"/><stop offset=".45" stop-color="#8B3440"/><stop offset="1" stop-color="#5C1D27"/></linearGradient>
<radialGradient id="pearl" cx="34%" cy="28%" r="72%"><stop offset="0" stop-color="#9A6B49"/><stop offset=".55" stop-color="#4C2C1A"/><stop offset="1" stop-color="#231108"/></radialGradient>
<filter id="cupShadow" x="-20%" y="-10%" width="140%" height="130%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#06120D" flood-opacity=".4"/></filter>
</defs>
<g filter="url(#cupShadow)">
<!-- straw -->
<path d="M160 86 L186 10" stroke="url(#straw)" stroke-width="15" stroke-linecap="round"/>
<path d="M165 84 L190 12" stroke="#E0A2A8" stroke-width="2" stroke-linecap="round" opacity=".5"/>
<path d="M176 44 l9 3 M181 28 l9 3" stroke="#F3EBDD" stroke-width="3" opacity=".55" stroke-linecap="round"/>
<!-- cup body -->
<path d="M60 86 H200 L182 330 C181 348 166 360 148 360 H112 C94 360 79 348 78 330 Z" fill="url(#cupTea)"/>
<path d="M60 86 H200 L192 204 C164 222 96 222 68 204 Z" fill="url(#cupMilk)"/>
<!-- pearls -->
<g fill="url(#pearl)" stroke="#1E0F08" stroke-width="1">
  <circle cx="106" cy="332" r="13"/><circle cx="132" cy="340" r="12"/><circle cx="158" cy="330" r="13"/>
  <circle cx="94" cy="308" r="11"/><circle cx="120" cy="314" r="12"/><circle cx="146" cy="310" r="11"/><circle cx="170" cy="308" r="10"/>
  <circle cx="112" cy="292" r="8"/><circle cx="138" cy="294" r="8"/>
</g>
<g fill="#C79A78" opacity=".55"><circle cx="102" cy="327" r="3"/><circle cx="128" cy="335" r="2.6"/><circle cx="154" cy="325" r="3"/><circle cx="90" cy="304" r="2.2"/><circle cx="116" cy="309" r="2.4"/></g>
<!-- tea surface line + reflections -->
<path d="M68 204 C98 220 162 220 192 204" stroke="#F6E7D2" stroke-width="2" opacity=".5" fill="none"/>
<path d="M82 128 C86 200 90 280 98 336" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity=".35"/>
<path d="M92 150 C94 200 98 248 102 280" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
<path d="M176 140 C172 214 166 282 158 332" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".22"/>
<!-- cup outline + glass rim -->
<path d="M60 86 H200 L182 330 C181 348 166 360 148 360 H112 C94 360 79 348 78 330 Z" fill="url(#cupGlass)" stroke="#F7EFDF" stroke-width="2" stroke-opacity=".55"/>
<ellipse cx="130" cy="86" rx="71" ry="15" fill="#E6D6BF" stroke="#F7EFDF" stroke-width="1.6"/>
<path d="M60 86 C60 96 90 103 130 103 C170 103 200 96 200 86" stroke="#FFFFFF" stroke-width="1.6" opacity=".5" fill="none"/>
<!-- lid dome -->
<path d="M68 80 C70 52 96 38 130 38 C164 38 190 52 192 80 Z" fill="url(#lidG)" stroke="#CFC0AA" stroke-width="1.4"/>
<path d="M86 68 C96 54 114 48 130 48" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".65"/>
<rect x="60" y="76" width="140" height="16" rx="8" fill="#F3EBDD" stroke="#D2C2AA" stroke-width="1.2"/>
<path d="M72 84 H188" stroke="#FFFFFF" stroke-width="1.4" opacity=".7"/>
<!-- tiny star charm on rim -->
<path d="M62 94 C58 110 70 122 82 118" stroke="#C7A66A" stroke-width="1.4" fill="none"/>
<path d="M58 120 L61 127 L68 127 L62 132 L64 139 L58 134 L52 139 L54 132 L48 127 L55 127 Z" fill="#E9BF7A" stroke="#8E6C39" stroke-width=".7"/>
<!-- condensation -->
<g fill="#FFFFFF" opacity=".3"><circle cx="78" cy="188" r="2"/><circle cx="84" cy="232" r="1.6"/><circle cx="182" cy="176" r="1.8"/><circle cx="176" cy="250" r="2.2"/></g>
</g></svg>''')

    # tea tray
    write("tea/tea-tray.svg", svg_open(520, 210) + f'''<defs>
<linearGradient id="trayWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8A5E3C"/><stop offset=".45" stop-color="#5D3B25"/><stop offset="1" stop-color="#382216"/></linearGradient>
<linearGradient id="trayRim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D1A976"/><stop offset="1" stop-color="#7C5433"/></linearGradient>
<ellipse cx="260" cy="190" rx="220" ry="16" fill="#06120D" opacity=".35"/></defs>
<path d="M36 60 C36 38 120 22 260 22 C400 22 484 38 484 60 C484 76 440 86 408 92 C408 110 374 128 332 132 H188 C146 128 112 110 112 92 C80 86 36 76 36 60 Z" transform="translate(0 32)" fill="url(#trayWood)" stroke="#2E1C11" stroke-width="2"/>
<ellipse cx="260" cy="92" rx="196" ry="46" fill="#3D2719" stroke="url(#trayRim)" stroke-width="3"/>
<ellipse cx="260" cy="92" rx="176" ry="36" fill="none" stroke="#C7A66A" stroke-width=".9" opacity=".35"/>
<path d="M84 92 C56 84 44 72 48 62 C54 50 78 50 96 62" stroke="url(#trayRim)" stroke-width="9" stroke-linecap="round" fill="none"/>
<path d="M436 92 C464 84 476 72 472 62 C466 50 442 50 424 62" stroke="url(#trayRim)" stroke-width="9" stroke-linecap="round" fill="none"/>
<g stroke="#2A1A10" stroke-width=".8" opacity=".3" fill="none"><path d="M110 82 C170 70 340 70 410 82"/><path d="M126 104 C180 116 330 116 394 104"/></g>
<!-- snow dust -->
<path d="M40 172 C76 160 104 166 128 160 M392 160 C420 166 452 158 482 168" stroke="#F3EBDD" stroke-width="4" stroke-linecap="round" opacity=".55"/>
</svg>''')

    write("tea/tapioca-pearl.svg", svg_open(64, 64) + '''<defs><radialGradient id="pearlR" cx="34%" cy="28%" r="72%"><stop offset="0" stop-color="#A57755"/><stop offset=".5" stop-color="#512F1C"/><stop offset="1" stop-color="#221007"/></radialGradient></defs>
<circle cx="32" cy="34" r="24" fill="url(#pearlR)" stroke="#1C0D06" stroke-width="1.2"/>
<ellipse cx="24" cy="24" rx="8" ry="5" fill="#E1B694" opacity=".4" transform="rotate(-28 24 24)"/>
</svg>''')

    write("tea/steam.svg", svg_open(140, 200) + '''<defs><linearGradient id="steamG" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFFDF6" stop-opacity="0"/><stop offset=".35" stop-color="#FFFDF6" stop-opacity=".38"/><stop offset="1" stop-color="#FFFDF6" stop-opacity="0"/></linearGradient></defs>
<g stroke="url(#steamG)" stroke-width="7" stroke-linecap="round" fill="none">
  <path d="M42 186 C28 150 58 126 42 92 C30 66 48 48 44 22"/>
  <path d="M78 190 C64 154 96 132 78 96 C66 70 88 54 82 30"/>
  <path d="M110 186 C98 152 122 128 108 98 C100 78 114 62 112 44"/>
</g>
</svg>''')


def make_letters():
    seal = '''<circle cx="50" cy="50" r="38" fill="#7A2D38" stroke="#4E1721" stroke-width="2"/>
<circle cx="50" cy="50" r="30" fill="#8B3440" stroke="#B65360" stroke-width="1.6" opacity=".9"/>
<circle cx="50" cy="50" r="22" fill="none" stroke="#E0A2A8" stroke-width=".9" opacity=".45" stroke-dasharray="1 4"/>
<path d="M50 32 L54 44 L67 44 L57 52 L61 64 L50 57 L39 64 L43 52 L33 44 L46 44 Z" fill="#C7A66A" stroke="#F4DFAD" stroke-width="1"/>
<path d="M28 34 C34 24 44 20 54 20" stroke="#D98B93" stroke-width="3" stroke-linecap="round" opacity=".4" fill="none"/>'''
    write("letters/wax-seal.svg", svg_open(100, 100) + f'<defs><radialGradient id="sealG" cx="34%" cy="28%" r="74%"><stop offset="0" stop-color="#B65360"/><stop offset=".5" stop-color="#8B3440"/><stop offset="1" stop-color="#5A1C27"/></radialGradient></defs><circle cx="50" cy="50" r="38" fill="url(#sealG)" stroke="#4E1721" stroke-width="2"/><circle cx="50" cy="50" r="29" fill="#8B3440" stroke="#C7737E" stroke-width="1.4" opacity=".85"/><path d="M50 32 L54 44 L67 44 L57 52 L61 64 L50 57 L39 64 L43 52 L33 44 L46 44 Z" fill="#E9BF7A" stroke="#FFF0CB" stroke-width=".8"/><path d="M26 38 C32 25 43 18 56 17" stroke="#E0A2A8" stroke-width="3" stroke-linecap="round" opacity=".4" fill="none"/></svg>')

    write("letters/letter-paper.svg", svg_open(440, 560) + f'''<defs>{PAPER}
<linearGradient id="lpShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFDF6" stop-opacity=".55"/><stop offset="1" stop-color="#BBA98C" stop-opacity=".25"/></linearGradient></defs>
<rect x="10" y="12" width="420" height="536" rx="2" fill="#05100C" opacity=".22"/>
<path d="M18 14 H422 V546 H18 Z" fill="url(#paper)" stroke="#D6C6AD" stroke-width="1"/>
<rect x="18" y="14" width="404" height="532" fill="url(#lpShade)"/>
<g stroke="#B8A88D" stroke-width=".8" opacity=".28"><path d="M44 112 H396 M44 156 H396 M44 200 H396 M44 244 H396 M44 288 H396 M44 332 H396 M44 376 H396 M44 420 H396 M44 464 H396"/></g>
<path d="M18 14 H422" stroke="#FFFFFF" stroke-width="1.2" opacity=".5"/>
<g stroke="#9C8A6E" stroke-width="1" opacity=".35" fill="none"><path d="M46 62 H150 M46 76 H122"/></g>
</svg>''')

    # envelope back (open flap behind letter) and front, plus closed complete
    write("letters/open-envelope.svg", svg_open(520, 420) + f'''<defs><linearGradient id="envPaper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF5E9"/><stop offset="1" stop-color="#DFD0B8"/></linearGradient>
<linearGradient id="envLining" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C2B37"/><stop offset="1" stop-color="#4C1722"/></linearGradient>
<linearGradient id="envFlap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8F0E0"/><stop offset="1" stop-color="#D9C7AA"/></linearGradient></defs>
<ellipse cx="268" cy="392" rx="206" ry="18" fill="#06120D" opacity=".32"/>
<!-- back panel -->
<rect x="60" y="140" width="400" height="240" rx="4" fill="url(#envPaper)" stroke="#B8A388" stroke-width="1.5"/>
<!-- open flap -->
<path d="M60 142 L260 20 L460 142 L418 132 L260 52 L102 132 Z" fill="url(#envFlap)" stroke="#B8A388" stroke-width="1.5"/>
<path d="M84 132 L260 56 L436 132 L408 128 L260 70 L112 128 Z" fill="url(#envLining)" opacity=".85"/>
<path d="M60 142 L260 20 L460 142" stroke="#C7A66A" stroke-width="1.2" opacity=".45" fill="none"/>
<!-- inner shadow where sheet sits -->
<path d="M78 380 L78 142 L442 142 L442 380 Z" fill="#3A2B1C" opacity=".14"/>
</svg>''')

    write("letters/closed-envelope.svg", svg_open(460, 320) + f'''<defs><linearGradient id="cePaper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FCF7EC"/><stop offset="1" stop-color="#E0D1B9"/></linearGradient></defs>
<ellipse cx="236" cy="298" rx="176" ry="14" fill="#06120D" opacity=".3"/>
<rect x="34" y="52" width="392" height="236" rx="4" fill="url(#cePaper)" stroke="#B8A388" stroke-width="1.5"/>
<path d="M34 54 L230 176 L426 54" fill="#F3E9D8" stroke="#B8A388" stroke-width="1.4"/>
<path d="M34 286 L184 174 M426 286 L276 174" stroke="#CBBBA2" stroke-width="1.1" opacity=".75"/>
<path d="M34 54 L184 176 L230 206 L276 176 L426 54" fill="none" stroke="#C7A66A" stroke-width="1" opacity=".35"/>
<g transform="translate(190 140) scale(.8)">{seal}</g>
</svg>''')



def make_envelope_parts():
    """Front pocket of the open envelope (transparent top so HTML letter shows through)."""
    write("letters/envelope-pocket.svg", svg_open(520, 420) + f'''<defs>
<linearGradient id="pkPaper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8F1E3"/><stop offset="1" stop-color="#D8C7AC"/></linearGradient></defs>
<path d="M60 142 H460 V350 C460 362 450 372 438 372 H82 C70 372 60 362 60 350 Z" fill="none"/>
<path d="M60 142 L260 288 L460 142 V350 C460 362 450 372 438 372 H82 C70 372 60 362 60 350 Z" fill="url(#pkPaper)" stroke="#B8A388" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M60 350 L222 236 M460 350 L298 236" stroke="#C3B195" stroke-width="1.1" opacity=".7"/>
<path d="M60 142 L260 288 L460 142" stroke="#C7A66A" stroke-width="1.1" opacity=".5" fill="none"/>
</svg>''')

    # postcard frame & photo tag
    write("memories/postcard-frame.svg", svg_open(320, 240) + f'''<defs>{PAPER}</defs>
<rect x="8" y="10" width="304" height="220" rx="2" fill="#05100C" opacity=".22"/>
<rect x="6" y="6" width="304" height="220" rx="2" fill="url(#paper)" stroke="#B7A388" stroke-width="1.2"/>
<rect x="18" y="18" width="280" height="196" fill="none" stroke="#B7A388" stroke-width=".8" stroke-dasharray="2 4" opacity=".55"/>
<rect x="252" y="28" width="34" height="42" fill="none" stroke="#8B3440" stroke-width="1" stroke-dasharray="2 2" opacity=".6"/>
<path d="M269 40 l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z" fill="#C7A66A" opacity=".8"/>
</svg>''')


def make_extra_assets():
    write("decorations/canopy-branch.svg", svg_open(1200, 280) + make_canopy_branch(1200, 280, 55) + "</svg>")
    write("decorations/canopy-branch-2.svg", svg_open(1200, 280) + make_canopy_branch(1200, 280, 129) + "</svg>")
    write("decorations/velvet-drape.svg", make_velvet_drape())
    write("materials/cabinet-wood.svg", make_cabinet_wood())


def build_all():
    build_tree_and_env()
    make_ornaments()
    make_decorations()
    make_tea()
    make_letters()
    make_envelope_parts()
    make_extra_assets()
    make_materials()


if __name__ == "__main__":
    build_all()
    print("all The Tree of Us assets built")
