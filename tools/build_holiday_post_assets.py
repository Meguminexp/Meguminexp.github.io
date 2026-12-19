#!/usr/bin/env python3
"""
Build original SVG artwork for The Little Holiday Post.

Everything in assets/holiday-post/{stamps,stationery,textures} is generated
from this script: five perforated stamps, the layered envelope, the wax seal
(intact + two broken halves), the embossed foil seal, botanical sprigs, a
winter postmark and two quiet paper textures.

Usage: python3 tools/build_holiday_post_assets.py
No third-party libraries, no downloaded art, no external fonts baked in.
"""
from __future__ import annotations

import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "holiday-post"

# ----------------------------------------------------------------------------
# Palette — shared with holiday-post.css
# ----------------------------------------------------------------------------
PAPER = "#F4EAD7"
PAPER_DARK = "#E7D7BC"
CREAM = "#FBF6EC"
PINE = "#1C3A2E"
PINE_DEEP = "#12271F"
PINE_MID = "#2C5343"
PINE_LIGHT = "#6F8F7D"
BURGUNDY = "#7A323C"
BURGUNDY_DEEP = "#5B2029"
BURGUNDY_LIGHT = "#9A4C54"
GOLD = "#C3A164"
GOLD_DEEP = "#9A7A45"
GOLD_LIGHT = "#E6CE9B"
GOLD_PALE = "#F0DFC0"
INK = "#2B2A24"
INK_SOFT = "#6E6455"
SNOW = "#EFE7DA"

SERIF = "Cormorant Garamond, Georgia, 'Times New Roman', serif"


def f(v: float) -> str:
    """Compact, deterministic number formatting for SVG attributes."""
    if abs(v - round(v)) < 1e-6:
        return str(int(round(v)))
    return f"{v:.2f}".rstrip("0").rstrip(".")


def pts(points) -> str:
    return " ".join(f"{f(x)},{f(y)}" for x, y in points)


def star_path(cx, cy, ro, ri=None, n=5, rot=-90):
    ri = ri if ri is not None else ro * 0.42
    p = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        r = ro if i % 2 == 0 else ri
        p.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return "M" + " L".join(f"{f(x)} {f(y)}" for x, y in p) + " Z"


def sparkle(cx, cy, r, fill=GOLD_LIGHT, opacity=1.0):
    q = r * 0.16
    d = (
        f"M{f(cx)} {f(cy - r)} Q{f(cx + q)} {f(cy - q)} {f(cx + r)} {f(cy)} "
        f"Q{f(cx + q)} {f(cy + q)} {f(cx)} {f(cy + r)} "
        f"Q{f(cx - q)} {f(cy + q)} {f(cx - r)} {f(cy)} "
        f"Q{f(cx - q)} {f(cy - q)} {f(cx)} {f(cy - r)} Z"
    )
    return f'<path d="{d}" fill="{fill}" opacity="{f(opacity)}"/>'


def holly_leaf(x, y, length, width, angle, fill="#35594A", vein="#1F3A30", opacity=1.0):
    L, W = length, width
    d = (
        f"M0 0 C{f(L * .22)} {f(-W)} {f(L * .72)} {f(-W * .86)} {f(L)} 0 "
        f"C{f(L * .72)} {f(W * .86)} {f(L * .22)} {f(W)} 0 0 Z"
    )
    v = f"M{f(L * .12)} 0 Q{f(L * .5)} {f(-W * .12)} {f(L * .88)} 0"
    return (
        f'<g transform="translate({f(x)} {f(y)}) rotate({f(angle)})" opacity="{f(opacity)}">'
        f'<path d="{d}" fill="{fill}"/>'
        f'<path d="{v}" fill="none" stroke="{vein}" stroke-width="{f(max(0.7, width * .07))}" '
        f'stroke-linecap="round" opacity=".65"/>'
        f"</g>"
    )


def berry(x, y, r, fill="#98434B", dark="#6A2731", light="#E0A1A0"):
    return (
        f'<g><circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{fill}"/>'
        f'<circle cx="{f(x + r * .22)}" cy="{f(y + r * .28)}" r="{f(r * .82)}" fill="{dark}" opacity=".42"/>'
        f'<circle cx="{f(x - r * .3)}" cy="{f(y - r * .32)}" r="{f(r * .26)}" fill="{light}" opacity=".75"/></g>'
    )


def pine_sprig(x, y, length, angle, color="#D9BE86", opacity=0.9, needle_len=None, width=1.3):
    """A soft hand-drawn pine twig. Origin at stem base."""
    nl = needle_len if needle_len else length * 0.106
    parts = [f'<g transform="translate({f(x)} {f(y)}) rotate({f(angle)})" opacity="{f(opacity)}">']
    # gentle curved stem
    parts.append(
        f'<path d="M0 0 Q{f(length * .52)} {f(-length * .12)} {f(length)} {f(-length * .04)}" '
        f'fill="none" stroke="{color}" stroke-width="{f(width)}" stroke-linecap="round"/>'
    )
    n = max(6, int(length / (nl * 0.72)))
    for i in range(n):
        t = (i + 0.65) / (n + 0.3)
        sx = length * t
        sy = -length * 0.12 * (2 * t * (1 - t)) + (-length * .04) * (t * t)
        # needle pair
        spread = 0.62
        taper = 1 - 0.35 * abs(t - 0.45)
        L = nl * taper * (1.18 - 0.25 * t)
        for sign in (-1, 1):
            ang = math.radians(sign * (52 * spread / 0.62) - 18)
            ex = sx + L * math.cos(ang)
            ey = sy + L * math.sin(ang)
            parts.append(
                f'<path d="M{f(sx)} {f(sy)} L{f(ex)} {f(ey)}" stroke="{color}" '
                f'stroke-width="{f(width * .85)}" stroke-linecap="round"/>'
            )
    parts.append("</g>")
    return "".join(parts)


def scatter_dots(rng, n, x0, y0, x1, y1, color, rmin=0.4, rmax=1.3, opacity=(0.15, 0.55)):
    out = []
    for _ in range(n):
        x = rng.uniform(x0, x1)
        y = rng.uniform(y0, y1)
        r = rng.uniform(rmin, rmax)
        o = rng.uniform(*opacity)
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{color}" opacity="{f(o)}"/>')
    return "".join(out)


# ----------------------------------------------------------------------------
# Stamp shell
# ----------------------------------------------------------------------------
SW, SH = 240, 300


def perf_mask():
    """Perforated postage-stamp silhouette as an SVG mask."""
    m = 7.2          # paper margin before the first notch
    R = 4.4          # notch radius
    step_x = (SW - 2 * m) / 19
    step_y = (SH - 2 * m) / 23
    circles = []
    for i in range(20):
        x = m + i * step_x
        circles.append(f'<circle cx="{f(x)}" cy="{f(m)}" r="{R}"/>')
        circles.append(f'<circle cx="{f(x)}" cy="{f(SH - m)}" r="{R}"/>')
    for j in range(1, 23):
        y = m + j * step_y
        circles.append(f'<circle cx="{f(m)}" cy="{f(y)}" r="{R}"/>')
        circles.append(f'<circle cx="{f(SW - m)}" cy="{f(y)}" r="{R}"/>')
    return (
        f'<mask id="perf" maskUnits="userSpaceOnUse" x="0" y="0" width="{SW}" height="{SH}">'
        f'<rect x="{m}" y="{m}" width="{SW - 2 * m}" height="{SH - 2 * m}" rx="3.6" fill="#fff"/>'
        f'<g fill="#000">{"".join(circles)}</g>'
        "</mask>"
    )


def grain_filter(fid="grain", seed=7):
    return (
        f'<filter id="{fid}" x="0" y="0" width="100%" height="100%">'
        f'<feTurbulence type="fractalNoise" baseFrequency=".86" numOctaves="2" seed="{seed}" result="n"/>'
        f'<feColorMatrix in="n" type="matrix" '
        f'values="0 0 0 0 .32  0 0 0 0 .23  0 0 0 0 .14  0 0 0 .55 0"/>'
        "</filter>"
    )


def stamp_shell(stamp_id: str, number: str, title: str, category: str, pal: dict, art: str, seed: int, extra_defs: str = ""):
    """
    pal keys: bg1, bg2, field_line, caption, overline, rule
    art is drawn in the artwork window (x 17..223, y 17..215) and clipped.
    """
    rng = random.Random(seed)
    speckles = scatter_dots(rng, 46, 12, 12, SW - 12, SH - 12, "#6b5232", 0.35, 0.9, (0.10, 0.26))
    field_speckles = scatter_dots(rng, 26, 22, 22, SW - 22, 210, "#ffffff", 0.4, 1.0, (0.05, 0.16))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SW} {SH}" role="img" aria-label="{title} postage stamp">
<defs>
  {perf_mask()}
  {grain_filter('stamp-grain', seed)}
  <linearGradient id="field" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="{pal['bg1']}"/><stop offset="1" stop-color="{pal['bg2']}"/>
  </linearGradient>
  <clipPath id="fieldClip"><rect x="17" y="17" width="206" height="198" rx="3"/></clipPath>
  {extra_defs}
</defs>
<g mask="url(#perf)">
  <rect x="7" y="7" width="{SW - 14}" height="{SH - 14}" fill="{PAPER}"/>
  <!-- artwork field -->
  <rect x="17" y="17" width="206" height="198" rx="3" fill="url(#field)"/>
  <g clip-path="url(#fieldClip)">
    {art}
    {field_speckles}
  </g>
  <!-- fine printed frame -->
  <rect x="22.5" y="22.5" width="195" height="187" rx="1.6" fill="none" stroke="{pal.get('field_line', GOLD)}" stroke-width=".9" opacity=".72"/>
  <rect x="25.5" y="25.5" width="189" height="181" rx="1" fill="none" stroke="{pal.get('field_line', GOLD)}" stroke-width=".45" opacity=".38"/>
  <!-- caption zone -->
  <text x="120" y="232" text-anchor="middle" font-family="{SERIF}" font-size="5.9" letter-spacing="1.5" fill="{pal.get('overline', GOLD_DEEP)}">THE LITTLE HOLIDAY POST</text>
  <text x="120" y="255" text-anchor="middle" font-family="{SERIF}" font-weight="600" font-size="18.4" letter-spacing=".15" fill="{pal.get('caption', '#263B31')}">{title}</text>
  <g opacity=".85">
    <line x1="62" y1="266" x2="110" y2="266" stroke="{pal.get('rule', GOLD_DEEP)}" stroke-width=".55" opacity=".6"/>
    <path d="{star_path(120, 266, 3.4, 1.4)}" fill="{pal.get('rule', GOLD_DEEP)}"/>
    <line x1="130" y1="266" x2="178" y2="266" stroke="{pal.get('rule', GOLD_DEEP)}" stroke-width=".55" opacity=".6"/>
  </g>
  <text x="120" y="280.5" text-anchor="middle" font-family="{SERIF}" font-size="6.1" letter-spacing="1.7" fill="{pal.get('overline', GOLD_DEEP)}">{number} · {category}</text>
  <!-- paper grain over everything -->
  <rect x="7" y="7" width="{SW - 14}" height="{SH - 14}" filter="url(#stamp-grain)" opacity=".2"/>
  {speckles}
  <rect x="7.8" y="7.8" width="{SW - 15.6}" height="{SH - 15.6}" rx="3.4" fill="none" stroke="#bda982" stroke-width=".7" opacity=".55"/>
</g>
</svg>
'''


# ----------------------------------------------------------------------------
# 01 — A Little Memory
# ----------------------------------------------------------------------------
def stamp_memory():
    defs = '''
  <linearGradient id="memSky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#203C47"/><stop offset=".55" stop-color="#5C7C7B"/><stop offset="1" stop-color="#E0BD8F"/>
  </linearGradient>
  <linearGradient id="memFrame" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F0D9A8"/><stop offset=".5" stop-color="#C9A365"/><stop offset="1" stop-color="#8E6D3E"/>
  </linearGradient>
  <clipPath id="memOval"><ellipse cx="0" cy="0" rx="56" ry="67"/></clipPath>
'''
    art = []
    # quiet stars in the field
    art.append(scatter_dots(random.Random(101), 22, 28, 28, 212, 204, GOLD_LIGHT, 0.4, 1.25, (0.2, 0.6)))
    for sx, sy, sr in [(44, 48, 4.2), (196, 62, 3.2), (184, 178, 2.8), (52, 164, 2.4), (72, 34, 2.2)]:
        art.append(sparkle(sx, sy, sr, GOLD_LIGHT, 0.85))
    # locket ring / ribbon loop at the top of the oval
    art.append('<path d="M120 42 C112 28 124 24 120 17" fill="none" stroke="#D2AE72" stroke-width="2.1" stroke-linecap="round"/>')
    art.append('<circle cx="120" cy="43" r="4.6" fill="none" stroke="#E0C18A" stroke-width="2"/>')
    # tilted oval frame
    art.append('<g transform="rotate(-3 120 116)">')
    art.append('<ellipse cx="0" cy="0" rx="64" ry="75" fill="#132A22" opacity=".45" transform="translate(122 119)"/>')
    art.append('<g transform="translate(120 116)">')
    art.append('<ellipse cx="0" cy="0" rx="62" ry="73" fill="none" stroke="url(#memFrame)" stroke-width="4.6"/>')
    art.append('<ellipse cx="0" cy="0" rx="56.4" ry="67.4" fill="none" stroke="#20362D" stroke-width="1.1"/>')
    art.append('<g clip-path="url(#memOval)">')
    art.append('<rect x="-60" y="-70" width="120" height="140" fill="url(#memSky)"/>')
    # moon + stars
    art.append('<circle cx="24" cy="-38" r="10.5" fill="#F6E7BE" opacity=".94"/>')
    art.append('<circle cx="29" cy="-42" r="9" fill="#466468" opacity=".92"/>')
    for sx, sy, sr in [(-28, -44, 1.1), (-14, -26, .8), (8, -52, .9), (36, -18, 1.0), (-38, -16, .7), (42, -48, 1.2), (-8, 8, .7)]:
        art.append(f'<circle cx="{sx}" cy="{sy}" r="{sr}" fill="#F7EBD0" opacity=".82"/>')
    # far snowy hills
    art.append('<path d="M-62 22 Q-30 2 2 18 T64 14 V74 H-62 Z" fill="#6F8F8B" opacity=".75"/>')
    art.append('<path d="M-62 38 Q-24 20 14 36 T64 32 V74 H-62 Z" fill="#D8D2BD"/>')
    art.append('<path d="M-62 55 Q-10 36 30 53 T66 48 V74 H-62 Z" fill="#EFE7D6"/>')
    # little warm house on the hill
    art.append('<g transform="translate(-8 24)">')
    art.append('<path d="M2 28 L2 14 L14 5 L26 14 L26 28 Z" fill="#2B4038"/>')
    art.append('<path d="M-1 15 L14 3 L29 15" fill="none" stroke="#F0D9A8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>')
    art.append('<rect x="7.5" y="18" width="5.2" height="5.6" fill="#F4C873"/>')
    art.append('<rect x="16.5" y="18" width="4.4" height="5.6" fill="#E9AE5E" opacity=".9"/>')
    art.append('<rect x="12.2" y="29" width="9.6" height="14" fill="#F4C873" opacity=".55"/>')
    art.append('<path d="M4 29 V16 M24 29 V15" stroke="#E9DCC2" stroke-width="1.1" opacity=".55"/>')
    art.append('</g>')
    # tiny pines on the left
    for px, py, s in [(-40, 42, 1.0), (-31, 48, .78), (34, 48, .85)]:
        art.append(f'<g transform="translate({px} {py}) scale({s})"><path d="M0 -22 L9 0 H-9 Z" fill="#264239"/><path d="M0 -12 L11 10 H-11 Z" fill="#1E372F"/><rect x="-1.3" y="10" width="2.6" height="6" fill="#1A2E28"/></g>')
    art.append('<path d="M-58 62 Q-20 54 18 64 T62 60" fill="none" stroke="#FBF4E6" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>')
    art.append('</g>')
    # small gold studs around the oval
    for ang in (-140, -100, -60, -20, 20, 60, 100, 140, 180):
        a = math.radians(ang)
        art.append(f'<circle cx="{f(59 * math.cos(a))}" cy="{f(70 * math.sin(a))}" r="1.25" fill="#F2DDB3" opacity=".9"/>')
    art.append('</g></g>')
    # crossed mistletoe / holly under the locket
    art.append(holly_leaf(116, 193, 42, 11, 200, "#3D6553", "#1E382F"))
    art.append(holly_leaf(124, 193, 42, 11, -20, "#35594A", "#1E382F"))
    art.append(pine_sprig(120, 196, 46, 168, "#7FA08C", 0.85, 7.4, 1.0))
    art.append(pine_sprig(120, 196, 46, 12, "#7FA08C", 0.85, 7.4, 1.0))
    art.append(berry(115, 193, 4.2, "#B24B52", "#7B2E37", "#EDB2AE"))
    art.append(berry(125, 194, 3.7, "#A8434B", "#7B2E37", "#EDB2AE"))
    art.append(berry(120, 188, 3.1, "#C05A5E", "#7B2E37", "#F3C4BD"))
    pal = dict(bg1="#1D4037", bg2="#2F5B4B", field_line=GOLD_LIGHT, caption="#243A30", overline=GOLD_DEEP, rule=GOLD_DEEP)
    return stamp_shell("memory", "01", "A Little Memory", "MEMORY", pal, "".join(art), seed=11, extra_defs=defs)


# ----------------------------------------------------------------------------
# 02 — A Little Wish
# ----------------------------------------------------------------------------
def stamp_wish():
    defs = '''
  <radialGradient id="wishGlow" cx=".5" cy=".42" r=".62">
    <stop offset="0" stop-color="#C16A6E" stop-opacity=".55"/><stop offset="1" stop-color="#7A323C" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="wishRibbon" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#E9CB92"/><stop offset=".5" stop-color="#C69F5D"/><stop offset="1" stop-color="#E3C185"/>
  </linearGradient>
'''
    art = []
    art.append('<rect x="17" y="17" width="206" height="198" fill="url(#wishGlow)"/>')
    rng = random.Random(202)
    art.append(scatter_dots(rng, 26, 28, 28, 212, 204, "#F5E3C5", 0.4, 1.15, (0.18, 0.5)))
    for sx, sy, sr in [(46, 52, 5), (194, 46, 4), (190, 172, 3.2), (46, 168, 3.2), (62, 88, 2.2), (178, 92, 2.4)]:
        art.append(sparkle(sx, sy, sr, GOLD_LIGHT, 0.9))
    # fine dotted star trail from the letter up to the wishing star
    art.append('<path d="M150 84 C168 70 176 56 181 42" fill="none" stroke="#EBD4A8" stroke-width="1.1" stroke-dasharray="1 5.5" stroke-linecap="round" opacity=".8"/>')
    art.append(f'<path d="{star_path(183, 38, 9.5, 4.1)}" fill="#F2D699"/>')
    art.append(f'<path d="{star_path(183, 38, 4.4, 1.9)}" fill="#FFF4D8" opacity=".8"/>')
    # ribbon streamer behind
    art.append('<path d="M64 168 C88 188 124 190 150 176 C168 166 180 170 186 180" fill="none" stroke="url(#wishRibbon)" stroke-width="4.4" stroke-linecap="round"/>')
    art.append('<path d="M64 168 C80 180 92 188 108 190" fill="none" stroke="#7A323C" stroke-width="1.1" opacity=".4" stroke-linecap="round"/>')
    # open letter, gently tilted
    art.append('<g transform="rotate(-7 120 122)">')
    # envelope back flap (open)
    art.append('<path d="M74 101 L120 72 L166 101 L166 105 L74 105 Z" fill="#E6D3B2"/>')
    # letter sheet rising out
    art.append('<g transform="rotate(3 120 96)">')
    art.append('<rect x="88" y="58" width="64" height="58" rx="1.5" fill="#FCF6E9" stroke="#DFCCAA" stroke-width=".9"/>')
    art.append('<rect x="93" y="63" width="54" height="48" rx="1" fill="none" stroke="#C9A86A" stroke-width=".5" opacity=".7"/>')
    art.append(f'<path d="{star_path(120, 74, 6.8, 3)}" fill="#B8904F"/>')
    art.append('<path d="M103 88 Q112 85 120 88 T137 87" fill="none" stroke="#6E6455" stroke-width="1.05" stroke-linecap="round" opacity=".75"/>')
    art.append('<path d="M106 95 Q116 92 126 95 T134 94" fill="none" stroke="#6E6455" stroke-width="1.05" stroke-linecap="round" opacity=".55"/>')
    art.append('<path d="M112 102 Q118 100 125 102" fill="none" stroke="#B8904F" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>')
    art.append('</g>')
    # envelope body in front
    art.append('<rect x="74" y="98" width="92" height="60" rx="2.5" fill="#F1E3CB" stroke="#D2B991" stroke-width="1"/>')
    art.append('<path d="M74 99 L120 134 L166 99" fill="none" stroke="#C9AE84" stroke-width="1.2" stroke-linejoin="round"/>')
    art.append('<path d="M75 158 L106 131 M165 158 L134 131" fill="none" stroke="#D5BF9D" stroke-width=".9" opacity=".8"/>')
    art.append('<path d="M76 100 L120 132 L164 100" fill="none" stroke="#FBF5E8" stroke-width=".6" opacity=".75"/>')
    art.append('</g>')
    # ribbon bow near the bottom
    art.append('<g transform="translate(121 173)">')
    art.append('<path d="M0 2 C-15 -13 -29 -7 -25 3 C-22 12 -9 9 0 2 Z" fill="#D2AD6C"/>')
    art.append('<path d="M0 2 C15 -13 29 -7 25 3 C22 12 9 9 0 2 Z" fill="#C29A59"/>')
    art.append('<path d="M0 2 C-4 12 -9 18 -15 21 M0 2 C4 12 10 17 17 20" fill="none" stroke="#D7B77C" stroke-width="2.6" stroke-linecap="round"/>')
    art.append('<circle cx="0" cy="2" r="4.6" fill="#E8CB92" stroke="#A9844B" stroke-width=".8"/>')
    art.append('</g>')
    # botanical sprigs hugging the lower corners
    art.append(pine_sprig(35, 190, 56, -26, "#E2C38D", 0.82, 8.4, 1.15))
    art.append(pine_sprig(205, 192, 54, -154, "#D9B980", 0.74, 8.2, 1.1))
    art.append(holly_leaf(42, 190, 27, 8, -58, "#4B6B5A", "#28433A", .95))
    art.append(holly_leaf(199, 191, 27, 8, -122, "#4B6B5A", "#28433A", .95))
    art.append(berry(47, 188, 3.4, "#C8636A", "#8D343D", "#F2C1B9"))
    art.append(berry(195, 189, 3.2, "#C8636A", "#8D343D", "#F2C1B9"))
    pal = dict(bg1="#76313B", bg2="#934850", field_line=GOLD_LIGHT, caption="#263A31", overline=GOLD_DEEP, rule=GOLD_DEEP)
    return stamp_shell("wish", "02", "A Little Wish", "WISH", pal, "".join(art), seed=22, extra_defs=defs)


# ----------------------------------------------------------------------------
# 03 — A Little Ritual
# ----------------------------------------------------------------------------
def stamp_ritual():
    defs = '''
  <linearGradient id="ritPattern" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#EFE0C4"/><stop offset="1" stop-color="#DFC8A1"/>
  </linearGradient>
  <linearGradient id="ritCup" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#964850"/><stop offset=".55" stop-color="#7B323C"/><stop offset="1" stop-color="#5E232D"/>
  </linearGradient>
  <linearGradient id="ritTea" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#C8925B"/><stop offset="1" stop-color="#9B6A3F"/>
  </linearGradient>
  <pattern id="ritDiamonds" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="24" height="24" fill="none"/>
    <path d="M12 3 L21 12 L12 21 L3 12 Z" fill="none" stroke="#B99661" stroke-width=".6" opacity=".5"/>
    <circle cx="12" cy="12" r="1.2" fill="#A9844F" opacity=".55"/>
  </pattern>
  <clipPath id="cupClip"><path d="M82 120 C83 146 92 168 103 176 Q120 182 137 176 C148 168 157 146 158 120 Z"/></clipPath>
'''
    art = []
    art.append('<rect x="17" y="17" width="206" height="198" fill="url(#ritPattern)"/>')
    art.append('<rect x="17" y="17" width="206" height="198" fill="url(#ritDiamonds)"/>')
    # soft halo behind the cup
    art.append('<circle cx="120" cy="116" r="78" fill="#FBF2E0" opacity=".36"/>')
    # steam — three curling ribbons
    art.append('<g fill="none" stroke-linecap="round">')
    art.append('<path d="M101 104 C89 90 112 82 101 64 C94 53 103 45 108 38" stroke="#F6EBD5" stroke-width="3.2" opacity=".78"/>')
    art.append('<path d="M120 100 C108 84 132 76 120 56 C114 45 122 36 127 28" stroke="#FBF3E2" stroke-width="3.6" opacity=".85"/>')
    art.append('<path d="M139 104 C128 91 150 82 140 66 C134 56 142 48 146 43" stroke="#F6EBD5" stroke-width="3" opacity=".7"/>')
    art.append('</g>')
    art.append(sparkle(152, 48, 4.4, GOLD, 0.75))
    art.append(sparkle(88, 58, 3.2, GOLD, 0.65))
    # saucer
    art.append('<ellipse cx="121" cy="181" rx="72" ry="14" fill="#B79A70" opacity=".32"/>')
    art.append('<ellipse cx="120" cy="177" rx="69" ry="13.5" fill="#F8F0E1" stroke="#C9B18A" stroke-width="1.1"/>')
    art.append('<ellipse cx="120" cy="175.2" rx="51" ry="8.6" fill="none" stroke="#C9A86A" stroke-width=".9" opacity=".85"/>')
    art.append('<ellipse cx="120" cy="177.6" rx="34" ry="5" fill="#7B323C" opacity=".12"/>')
    # cup handle
    art.append('<path d="M155 128 C184 125 185 158 152 157" fill="none" stroke="#7A313B" stroke-width="8.6" stroke-linecap="round"/>')
    art.append('<path d="M155 128 C180 126 181 155 152 156" fill="none" stroke="#D2AE72" stroke-width="1.6" stroke-linecap="round" opacity=".75"/>')
    # cup body
    art.append('<path d="M82 120 C83 146 92 168 103 176 Q120 182 137 176 C148 168 157 146 158 120 Z" fill="url(#ritCup)"/>')
    art.append('<g clip-path="url(#cupClip)">')
    art.append('<path d="M78 152 Q120 164 162 152 L162 184 L78 184 Z" fill="#4F1D26" opacity=".38"/>')
    art.append('<path d="M80 127 Q120 137 160 127" fill="none" stroke="#E8CB92" stroke-width="1.6" opacity=".8"/>')
    for i, cx in enumerate([94, 107, 120, 133, 146]):
        art.append(f'<path d="{star_path(cx, 139 - abs(2 - i) * 1.2, 4.2, 1.8)}" fill="#EBD2A0" opacity=".86"/>')
    art.append('<path d="M92 132 C93 150 98 164 105 170" fill="none" stroke="#F6E3C4" stroke-width="3.2" stroke-linecap="round" opacity=".22"/>')
    art.append('</g>')
    # rim + tea
    art.append('<ellipse cx="120" cy="120" rx="41" ry="10" fill="#F8F0E1" stroke="#C9A86A" stroke-width="1.6"/>')
    art.append('<ellipse cx="120" cy="120.2" rx="34" ry="7" fill="url(#ritTea)"/>')
    art.append('<ellipse cx="111" cy="118.4" rx="11" ry="2.1" fill="#E4BD8A" opacity=".5"/>')
    # tiny pearl / boba dots peeking in the cup
    for px, py in [(112, 121.5), (124, 122.6), (131, 120.2), (118, 123.2)]:
        art.append(f'<circle cx="{px}" cy="{py}" r="2" fill="#3B2420" opacity=".7"/>')
    # steaming warm glow over the cup
    art.append('<ellipse cx="120" cy="100" rx="24" ry="8" fill="#F8E7CB" opacity=".14"/>')
    # holly + pine at lower left/right of the saucer
    art.append(pine_sprig(46, 190, 54, -12, "#3E5F50", 0.95, 8.2, 1.35))
    art.append(holly_leaf(52, 188, 32, 10, -34, "#35594A", "#1E372F"))
    art.append(holly_leaf(51, 189, 29, 9, -76, "#2F5143", "#1E372F"))
    art.append(berry(59, 186, 4.2, "#AE4650", "#7A2E37", "#EDB1AD"))
    art.append(berry(66, 189, 3.4, "#9D3E48", "#7A2E37", "#EDB1AD"))
    art.append(berry(53, 180, 3.2, "#BC5960", "#7A2E37", "#EDB1AD"))
    art.append(pine_sprig(194, 190, 50, -168, "#3E5F50", 0.9, 8.0, 1.3))
    art.append('<g transform="translate(166 186) rotate(-26)"><ellipse cx="0" cy="0" rx="12" ry="6" fill="#F8F0E1" stroke="#C9A86A" stroke-width=".8"/><ellipse cx="0" cy="0" rx="6" ry="2.6" fill="#7B323C" opacity=".75"/></g>')
    pal = dict(bg1="#EAD9BA", bg2="#DCC49C", field_line="#B08B52", caption="#2A3B31", overline="#9A7742", rule="#9A7742")
    return stamp_shell("ritual", "03", "A Little Ritual", "LITTLE RITUAL", pal, "".join(art), seed=33, extra_defs=defs)


# ----------------------------------------------------------------------------
# 04 — A Little Treasure
# ----------------------------------------------------------------------------
def stamp_keepsake():
    defs = '''
  <radialGradient id="keepGlow" cx=".5" cy=".48" r=".6">
    <stop offset="0" stop-color="#6D95A0" stop-opacity=".42"/><stop offset="1" stop-color="#223A45" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="medal" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F8ECD2"/><stop offset=".55" stop-color="#E6D2AC"/><stop offset="1" stop-color="#C9AC7C"/>
  </linearGradient>
  <linearGradient id="medalRing" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#EFE0BA"/><stop offset=".42" stop-color="#C39B5C"/><stop offset=".72" stop-color="#F0D29A"/><stop offset="1" stop-color="#8D6A3B"/>
  </linearGradient>
  <linearGradient id="keepRibbon" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#9B4A54"/><stop offset="1" stop-color="#6A2A35"/>
  </linearGradient>
'''
    art = []
    art.append('<rect x="17" y="17" width="206" height="198" fill="url(#keepGlow)"/>')
    rng = random.Random(404)
    art.append(scatter_dots(rng, 42, 26, 24, 214, 208, "#F4E9D6", 0.4, 1.5, (0.14, 0.52)))
    for sx, sy, sr in [(48, 46, 4.6), (191, 52, 4), (188, 176, 3.2), (52, 171, 2.8)]:
        art.append(sparkle(sx, sy, sr, "#E9D5AA", 0.82))
    # sweeping pine branch across the top
    art.append(pine_sprig(70, 58, 120, -14, "#7D9E8B", 0.95, 10.5, 1.5))
    art.append(pine_sprig(62, 62, 62, 22, "#688875", 0.8, 9.4, 1.25))
    art.append(holly_leaf(180, 48, 28, 8.5, 28, "#3E6354", "#1F3A31", .95))
    art.append(berry(74, 74, 3.8, "#B54F57", "#7A2E37", "#EDB1AD"))
    art.append(berry(84, 68, 3.1, "#A5434C", "#7A2E37", "#EDB1AD"))
    # ribbon hanger
    art.append('<path d="M107 70 L112 105 H128 L133 70 Z" fill="url(#keepRibbon)"/>')
    art.append('<path d="M111 72 L115.5 103 M129 72 L124.5 103" fill="none" stroke="#E7C98E" stroke-width="1" opacity=".75"/>')
    art.append('<path d="M107 70 L133 70" fill="none" stroke="#C9A365" stroke-width="2" stroke-linecap="round"/>')
    # medal hanging on the ribbon
    art.append('<g transform="translate(120 130)">')
    art.append('<circle cx="2.5" cy="4" r="47" fill="#11262E" opacity=".4"/>')
    # scalloped outer edge
    scallop = []
    for i in range(44):
        a = 2 * math.pi * i / 44
        r = 46 if i % 2 == 0 else 43.4
        scallop.append((r * math.cos(a), r * math.sin(a)))
    art.append(f'<polygon points="{pts(scallop)}" fill="url(#medalRing)"/>')
    art.append('<circle cx="0" cy="0" r="38.5" fill="url(#medal)"/>')
    art.append('<circle cx="0" cy="0" r="38.5" fill="none" stroke="#8D6A3B" stroke-width="1.1" opacity=".6"/>')
    art.append('<circle cx="0" cy="0" r="32.5" fill="none" stroke="#B3925A" stroke-width=".9" stroke-dasharray="1.2 3.1" opacity=".85"/>')
    # embossed star + tiny sprigs
    art.append('<path d="M-19 4 A21 21 0 0 1 17 -11" fill="none" stroke="#A17F4A" stroke-width="1.4" stroke-linecap="round" opacity=".75"/>')
    art.append(f'<path d="{star_path(0, -3, 20, 8.6)}" fill="#B48D52"/>')
    art.append(f'<path d="{star_path(-.8, -4.4, 18.4, 7.8)}" fill="#F6E9CD"/>')
    art.append(f'<path d="{star_path(0, -3, 8.2, 3.5)}" fill="#C29C61" opacity=".7"/>')
    art.append(pine_sprig(-25, 22, 22, -22, "#6F8F7D", 0.9, 5.4, .95))
    art.append(pine_sprig(25, 22, 22, -158, "#6F8F7D", 0.9, 5.4, .95))
    art.append(berry(-10, 24, 2.5, "#A9454E", "#7A2E37", "#EDB1AD"))
    art.append(berry(10, 24, 2.5, "#A9454E", "#7A2E37", "#EDB1AD"))
    art.append(berry(0, 27, 2.2, "#B9585F", "#7A2E37", "#EDB1AD"))
    art.append('<path d="M-30 -24 A39 39 0 0 1 26 -30" fill="none" stroke="#FFF8E8" stroke-width="2.2" stroke-linecap="round" opacity=".42"/>')
    art.append('</g>')
    # tiny ribbon tails below
    art.append('<path d="M109 172 C102 183 96 189 88 193" fill="none" stroke="#C59A5B" stroke-width="3" stroke-linecap="round"/>')
    art.append('<path d="M131 172 C138 183 145 188 153 191" fill="none" stroke="#B68A4C" stroke-width="3" stroke-linecap="round"/>')
    # snow-dusted sprigs at the bottom corners
    art.append(pine_sprig(38, 196, 44, -22, "#5E8273", 0.9, 7.2, 1.1))
    art.append(pine_sprig(203, 195, 44, -158, "#5E8273", 0.86, 7.2, 1.1))
    pal = dict(bg1="#223C47", bg2="#355763", field_line=GOLD_LIGHT, caption="#263A31", overline=GOLD_DEEP, rule=GOLD_DEEP)
    return stamp_shell("keepsake", "04", "A Little Treasure", "KEEPSAKE", pal, "".join(art), seed=44, extra_defs=defs)


# ----------------------------------------------------------------------------
# 05 — A Little Melody
# ----------------------------------------------------------------------------
def stamp_melody():
    defs = '''
  <radialGradient id="melGlow" cx=".5" cy=".42" r=".62">
    <stop offset="0" stop-color="#61728C" stop-opacity=".5"/><stop offset="1" stop-color="#1C2A39" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="melGold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F8E5BC"/><stop offset=".48" stop-color="#D2AE70"/><stop offset="1" stop-color="#A47E48"/>
  </linearGradient>
  <linearGradient id="melCream" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FDF7EA"/><stop offset="1" stop-color="#E9D8B6"/>
  </linearGradient>
'''
    art = []
    art.append('<rect x="17" y="17" width="206" height="198" fill="url(#melGlow)"/>')
    rng = random.Random(505)
    art.append(scatter_dots(rng, 34, 26, 24, 214, 208, "#E7D9BE", 0.4, 1.35, (0.16, 0.56)))
    for sx, sy, sr in [(46, 42, 4.8), (190, 40, 4.2), (196, 90, 2.8), (42, 178, 3.2), (186, 182, 2.8), (52, 92, 2.4)]:
        art.append(sparkle(sx, sy, sr, "#F0D9A8", 0.88))
    # wavy five-line stave drifting across the field
    stave = []
    for line in range(5):
        base = 92 + line * 10
        d = f"M30 {base + 4} C58 {base - 12} 84 {base + 10} 110 {base - 2} C138 {base - 15} 164 {base + 9} 190 {base - 2} S214 {base + 2} 208 {base + 5}"
        stave.append(f'<path d="{d}" fill="none" stroke="#D9BD88" stroke-width="1.05" opacity=".52"/>')
    art.append("".join(stave))
    # sweeping golden clef-like ribbon
    clef = (
        "M132 60 C150 50 164 64 158 82 C151 104 118 122 106 148 C96 170 106 190 126 192 "
        "C146 194 158 176 148 160 C139 145 112 148 108 168 C104 187 122 202 130 206"
    )
    art.append(f'<path d="{clef}" fill="none" stroke="#12222C" stroke-width="11" stroke-linecap="round" opacity=".36" transform="translate(3 4)"/>')
    art.append(f'<path d="{clef}" fill="none" stroke="url(#melGold)" stroke-width="8.4" stroke-linecap="round"/>')
    art.append(f'<path d="{clef}" fill="none" stroke="#FFF3D8" stroke-width="1.5" stroke-linecap="round" opacity=".5" transform="translate(-1.4 -1.6)"/>')
    # curl at the top + tail dot
    art.append('<path d="M132 60 C122 52 106 56 106 70 C106 82 122 86 130 76" fill="none" stroke="url(#melGold)" stroke-width="6.4" stroke-linecap="round"/>')
    art.append('<circle cx="131" cy="204" r="6.4" fill="url(#melGold)"/>')
    art.append('<path d="M126 202 A6 6 0 0 1 134 199" fill="none" stroke="#FFF3D8" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>')
    # beamed notes floating on the right
    art.append('<g transform="translate(164 118) rotate(-8)">')
    art.append('<path d="M0 34 V2 L28 -6 V26" fill="none" stroke="#F4E4C4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')
    art.append('<path d="M0 2 L28 -6" fill="none" stroke="#F4E4C4" stroke-width="4.6" stroke-linecap="round"/>')
    art.append('<ellipse cx="-9" cy="35" rx="10" ry="7" transform="rotate(-22 -9 35)" fill="url(#melCream)"/>')
    art.append('<ellipse cx="19" cy="27" rx="10" ry="7" transform="rotate(-22 19 27)" fill="url(#melCream)"/>')
    art.append('<ellipse cx="-11" cy="33" rx="4" ry="2.4" transform="rotate(-22 -11 33)" fill="#FFFDF6" opacity=".6"/>')
    art.append('</g>')
    # small wax-red berry accent and a pine sprig at the bottom
    art.append(pine_sprig(46, 194, 56, -20, "#7D9E8B", 0.88, 8.0, 1.15))
    art.append(pine_sprig(199, 195, 50, -158, "#7D9E8B", 0.82, 7.8, 1.1))
    art.append(berry(181, 62, 3.4, "#B8545B", "#7B2E37", "#EDB1AD"))
    art.append(berry(187, 69, 2.7, "#A64750", "#7B2E37", "#EDB1AD"))
    art.append(holly_leaf(180, 58, 20, 6, 200, "#3E6354", "#1F3A31", .95))
    art.append(f'<path d="{star_path(62, 48, 5.2, 2.2)}" fill="#EBD2A0" opacity=".9"/>')
    pal = dict(bg1="#1E2C3B", bg2="#334A60", field_line=GOLD_LIGHT, caption="#263A31", overline=GOLD_DEEP, rule=GOLD_DEEP)
    return stamp_shell("melody", "05", "A Little Melody", "MELODY", pal, "".join(art), seed=55, extra_defs=defs)


# ----------------------------------------------------------------------------
# Stationery — envelope layers (620 × 420)
# ----------------------------------------------------------------------------
EW, EH = 620, 420


def envelope_pocket():
    # paper facets, fold seams, botanical corners
    sprigs = [
        pine_sprig(38, 392, 118, -36, "#5A7A68", 0.72, 17, 1.9),
        pine_sprig(46, 398, 84, -66, "#6E8B77", 0.58, 15, 1.6),
        holly_leaf(56, 388, 46, 13, -42, "#3F6252", "#243D33", .78),
        holly_leaf(44, 394, 38, 11, -14, "#4A6C5A", "#243D33", .7),
        pine_sprig(582, 394, 116, -146, "#5A7A68", 0.66, 17, 1.9),
        holly_leaf(563, 389, 44, 13, -138, "#3F6252", "#243D33", .72),
        holly_leaf(576, 396, 36, 11, -166, "#4A6C5A", "#243D33", .64),
    ]
    berries = [berry(74, 382, 5.2, "#A9474F", "#7A2E37", "#EAB0A9"), berry(86, 389, 4.2, "#9E3E48", "#7A2E37", "#EAB0A9"),
               berry(548, 383, 5.0, "#A9474F", "#7A2E37", "#EAB0A9"), berry(536, 389, 4.0, "#9E3E48", "#7A2E37", "#EAB0A9")]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {EW} {EH}">
<defs>
  <linearGradient id="pocketPaper" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F3E8D5"/><stop offset=".52" stop-color="#EBDDC6"/><stop offset="1" stop-color="#E3D2B7"/>
  </linearGradient>
  <linearGradient id="foldL" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FFF8EA" stop-opacity=".5"/><stop offset="1" stop-color="#C8AE86" stop-opacity=".08"/>
  </linearGradient>
  <linearGradient id="foldR" x1="1" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFF8EA" stop-opacity=".22"/><stop offset="1" stop-color="#A98C63" stop-opacity=".2"/>
  </linearGradient>
  <linearGradient id="foldB" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFF8EA" stop-opacity=".34"/><stop offset="1" stop-color="#B59970" stop-opacity=".26"/>
  </linearGradient>
  <filter id="pgrain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="9" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 .35  0 0 0 0 .26  0 0 0 0 .16  0 0 0 .6 0"/>
  </filter>
  <clipPath id="pclip"><rect width="{EW}" height="{EH}" rx="6"/></clipPath>
</defs>
<g clip-path="url(#pclip)">
  <rect width="{EW}" height="{EH}" fill="url(#pocketPaper)"/>
  <!-- folded side + bottom panels -->
  <polygon points="0,54 310,322 0,420" fill="url(#foldL)"/>
  <polygon points="620,54 310,322 620,420" fill="url(#foldR)"/>
  <polygon points="0,420 310,322 620,420" fill="url(#foldB)"/>
  <g fill="none" stroke="#BFA57E" stroke-linejoin="round">
    <path d="M0 54 L310 322 L620 54" stroke-width="1.25" opacity=".72"/>
    <path d="M0 422 L310 322 L620 422" stroke-width="1.2" opacity=".7"/>
    <path d="M0 420 V54" stroke-width="1" opacity=".45"/>
    <path d="M620 420 V54" stroke-width="1" opacity=".45"/>
  </g>
  <g fill="none" stroke="#FFF9EE" stroke-linejoin="round" opacity=".55">
    <path d="M0 57 L310 325 L620 57" stroke-width=".8"/>
  </g>
  <!-- fine letterpress frame -->
  <rect x="16" y="16" width="{EW - 32}" height="{EH - 32}" rx="2" fill="none" stroke="#B99A66" stroke-width="1" opacity=".42"/>
  <rect x="21" y="21" width="{EW - 42}" height="{EH - 42}" rx="1" fill="none" stroke="#B99A66" stroke-width=".5" opacity=".34" stroke-dasharray="1.5 4"/>
  <!-- tiny corner ornaments -->
  <path d="M34 34 h20 M34 34 v20 M586 34 h-20 M586 34 v20" fill="none" stroke="#B08D56" stroke-width="1.1" opacity=".55" stroke-linecap="round"/>
  {"".join(sprigs)}
  {"".join(berries)}
  <rect width="{EW}" height="{EH}" filter="url(#pgrain)" opacity=".26"/>
  <rect width="{EW}" height="{EH}" fill="none" stroke="#C3AA84" stroke-width="2" opacity=".8"/>
</g>
</svg>
'''


def envelope_flap(lining=False):
    w, h = EW, 250
    if lining:
        inner = '''
  <linearGradient id="lin" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8C3E48"/><stop offset=".55" stop-color="#73303A"/><stop offset="1" stop-color="#5C232D"/>
  </linearGradient>
  <pattern id="linDots" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <path d="M11 4 L15 11 L11 18 L7 11 Z" fill="none" stroke="#E0C18A" stroke-width=".7" opacity=".42"/>
    <circle cx="11" cy="11" r="1.15" fill="#E0C18A" opacity=".55"/>
  </pattern>'''
        body = f'''
  <path d="M0 0 H{w} L310 246 Z" fill="url(#lin)"/>
  <path d="M0 0 H{w} L310 246 Z" fill="url(#linDots)"/>
  <path d="M20 0 L310 222 L600 0" fill="none" stroke="#E2C38E" stroke-width="1.4" opacity=".65"/>
  <path d="M42 0 L310 198 L578 0" fill="none" stroke="#E2C38E" stroke-width=".6" opacity=".42" stroke-dasharray="1.5 4"/>
  {sparkle(310, 74, 12, '#E8CB96', .72)}
  {sparkle(252, 96, 4.6, '#E8CB96', .55)}
  {sparkle(368, 96, 4.6, '#E8CB96', .55)}
'''
    else:
        inner = '''
  <linearGradient id="flapPaper" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#F8EFDF"/><stop offset=".6" stop-color="#F0E3CD"/><stop offset="1" stop-color="#E7D6BC"/>
  </linearGradient>'''
        body = f'''
  <path d="M0 0 H{w} L310 246 Z" fill="url(#flapPaper)"/>
  <path d="M0 0 H{w} L310 246 Z" fill="none" stroke="#C7AD84" stroke-width="2"/>
  <path d="M18 0 L310 222 L602 0" fill="none" stroke="#B5945E" stroke-width="1.2" opacity=".62"/>
  <path d="M38 0 L310 200 L582 0" fill="none" stroke="#B5945E" stroke-width=".6" opacity=".38" stroke-dasharray="1.5 4.2"/>
  {pine_sprig(86, 42, 74, -14, '#5F806C', .72, 12, 1.45)}
  {holly_leaf(522, 48, 34, 10, 168, '#3F6252', '#243D33', .62)}
  {sparkle(310, 128, 9, '#BE9C64', .6)}
'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">
<defs>{inner}</defs>
{body}
</svg>
'''


def wax_seal_svg(part="full"):
    cx, cy = 75, 75
    # uneven hand-poured rim
    rng = random.Random(77)
    rim = []
    for i in range(72):
        a = 2 * math.pi * i / 72
        r = 64 + 2.6 * math.sin(a * 5 + 0.4) + 1.6 * math.sin(a * 9 + 1.2) + rng.uniform(-1.0, 1.0)
        rim.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    inner_defs = f'''
  <radialGradient id="wax" cx=".36" cy=".3" r=".85">
    <stop offset="0" stop-color="#B4505A"/><stop offset=".38" stop-color="#8C3541"/><stop offset=".78" stop-color="#68232E"/><stop offset="1" stop-color="#4C1721"/>
  </radialGradient>
  <radialGradient id="waxRim" cx=".38" cy=".28" r=".85">
    <stop offset="0" stop-color="#A0414C"/><stop offset=".6" stop-color="#7A2B37"/><stop offset="1" stop-color="#55202A"/>
  </radialGradient>
  <linearGradient id="waxGold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F2D8A4"/><stop offset=".5" stop-color="#C39B5B"/><stop offset="1" stop-color="#8C6A3B"/>
  </linearGradient>
'''
    body = []
    body.append(f'<ellipse cx="{cx + 2}" cy="{cy + 5}" rx="63" ry="63" fill="#2A0D12" opacity=".35"/>')
    body.append(f'<polygon points="{pts(rim)}" fill="url(#waxRim)"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="55" fill="url(#wax)"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="52" fill="none" stroke="#4D1721" stroke-width="2.2" opacity=".55"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="48" fill="none" stroke="#D9B07A" stroke-width="1.25" opacity=".55"/>')
    body.append(f'<circle cx="{cx}" cy="{cy}" r="44.5" fill="none" stroke="#E3BE88" stroke-width=".6" opacity=".45" stroke-dasharray="1.2 3.6"/>')
    # raised center medallion: star chart pentagram + holly
    body.append(f'<circle cx="{cx}" cy="{cy}" r="34" fill="#7A2B37" stroke="#B77E6B" stroke-width="1" opacity=".92"/>')
    node = []
    for i in range(5):
        a = math.radians(-90 + i * 72)
        node.append((cx + 25 * math.cos(a), cy + 25 * math.sin(a)))
    for i in range(5):
        x1, y1 = node[i]
        x2, y2 = node[(i + 2) % 5]
        body.append(f'<line x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}" stroke="#E8C894" stroke-width="1.5" opacity=".82" stroke-linecap="round"/>')
    for x, y in node:
        body.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="2.6" fill="#F4D9A8"/>')
    body.append(f'<path d="{star_path(cx, cy, 10.5, 4.4)}" fill="url(#waxGold)"/>')
    body.append(f'<path d="{star_path(cx - .5, cy - .6, 6.2, 2.6)}" fill="#7A2B37" opacity=".72"/>')
    # holly leaves at the base of the medallion
    body.append(holly_leaf(cx - 12, cy + 31, 17, 5, -28, "#8F3B46", "#5B2029", .9))
    body.append(holly_leaf(cx + 12, cy + 31, 17, 5, 208, "#8F3B46", "#5B2029", .9))
    # wax highlights
    body.append(f'<path d="M38 57 C46 36 65 24 86 22" fill="none" stroke="#F6D6C8" stroke-width="3.2" stroke-linecap="round" opacity=".38"/>')
    body.append(f'<path d="M43 68 C46 55 53 45 62 38" fill="none" stroke="#FFE8DA" stroke-width="1.6" stroke-linecap="round" opacity=".32"/>')
    body.append(f'<path d="M112 114 C102 126 86 130 72 128" fill="none" stroke="#360F16" stroke-width="3" stroke-linecap="round" opacity=".35"/>')
    for px, py, pr in [(32, 84, 1.5), (44, 108, 1.1), (118, 40, 1.3), (106, 24, .9)]:
        body.append(f'<circle cx="{px}" cy="{py}" r="{pr}" fill="#FFD9C8" opacity=".3"/>')
    content = "".join(body)
    if part == "full":
        clip = ""
    else:
        # jagged crack down the middle, slightly off-axis
        crack = [(82, 4), (76, 28), (86, 46), (74, 65), (82, 82), (70, 101), (80, 120), (72, 146)]
        if part == "left":
            poly = [(0, 0)] + crack + [(0, 150)]
        else:
            poly = [(150, 0)] + crack + [(150, 150)]
        clip = f'<clipPath id="half"><polygon points="{pts(poly)}"/></clipPath>'
    wrap_attr = f' clip-path="url(#half)"' if part != "full" else ""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150" role="img" aria-label="Burgundy wax seal">
<defs>{inner_defs}{clip}</defs>
<g{wrap_attr}>{content}</g>
</svg>
'''


def foil_seal_svg():
    cx, cy = 70, 70
    rim = []
    for i in range(60):
        a = 2 * math.pi * i / 60
        r = 60 if i % 2 == 0 else 57.2
        rim.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    parts = [f'<ellipse cx="{cx + 1.5}" cy="{cy + 3}" rx="59" ry="59" fill="#4a3a22" opacity=".26"/>']
    parts.append(f'<polygon points="{pts(rim)}" fill="url(#foilRim)"/>')
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="51" fill="url(#foilFace)"/>')
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="51" fill="none" stroke="#8C6C3D" stroke-width="1" opacity=".55"/>')
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="45.5" fill="none" stroke="#9B7A47" stroke-width="1.1" opacity=".8"/>')
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="42" fill="none" stroke="#F6E3BB" stroke-width=".6" opacity=".75" stroke-dasharray="1.1 3.3"/>')
    nodes = []
    for i in range(5):
        a = math.radians(-90 + i * 72)
        nodes.append((cx + 29 * math.cos(a), cy + 29 * math.sin(a)))
    for i in range(5):
        x1, y1 = nodes[i]
        x2, y2 = nodes[(i + 2) % 5]
        parts.append(f'<line x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}" stroke="#8B693A" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>')
        parts.append(f'<line x1="{f(x1 - .9)}" y1="{f(y1 - .9)}" x2="{f(x2 - .9)}" y2="{f(y2 - .9)}" stroke="#F8E7C2" stroke-width=".7" stroke-linecap="round" opacity=".75"/>')
    for x, y in nodes:
        parts.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="3.4" fill="#D9B77C" stroke="#8B693A" stroke-width=".9"/>')
        parts.append(f'<circle cx="{f(x - .8)}" cy="{f(y - .9)}" r="1.2" fill="#FCF0D4" opacity=".85"/>')
    parts.append(f'<path d="{star_path(cx, cy, 11, 4.6)}" fill="#8B693A" opacity=".55" transform="translate(0.8 0.9)"/>')
    parts.append(f'<path d="{star_path(cx, cy, 11, 4.6)}" fill="url(#foilStar)"/>')
    parts.append(f'<path d="{star_path(cx - .5, cy - .6, 6, 2.5)}" fill="#F8E8C4" opacity=".8"/>')
    parts.append(f'<path d="M24 58 A49 49 0 0 1 74 21" fill="none" stroke="#FFF6E0" stroke-width="2.1" stroke-linecap="round" opacity=".62"/>')
    parts.append(f'<path d="M112 96 A49 49 0 0 1 88 118" fill="none" stroke="#7A5B31" stroke-width="2" stroke-linecap="round" opacity=".35"/>')
    defs = '''
  <linearGradient id="foilRim" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F3E1BA"/><stop offset=".3" stop-color="#C9A66A"/><stop offset=".6" stop-color="#A27F4A"/><stop offset=".82" stop-color="#D8B77F"/><stop offset="1" stop-color="#8D6B3C"/>
  </linearGradient>
  <radialGradient id="foilFace" cx=".36" cy=".3" r=".88">
    <stop offset="0" stop-color="#F7E9C9"/><stop offset=".45" stop-color="#E7CF9F"/><stop offset=".82" stop-color="#CBA76C"/><stop offset="1" stop-color="#B48F57"/>
  </radialGradient>
  <linearGradient id="foilStar" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FFF3D6"/><stop offset=".45" stop-color="#D6B177"/><stop offset="1" stop-color="#9A7642"/>
  </linearGradient>'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">
<defs>{defs}</defs>
{"".join(parts)}
</svg>
'''


def postmark_svg():
    # postmark + four wavy cancels, drawn in muted burgundy for stamping on paper
    text_top = "THE LITTLE HOLIDAY POST"
    text_bottom = "WINTER EDITION · FIVE SEALS"
    cx, cy = 82, 76
    waves = []
    for i in range(4):
        y = 54 + i * 13.5
        waves.append(f'<path d="M142 {y} C150 {y - 6} 158 {y + 6} 166 {y} S182 {y - 6} 190 {y} S206 {y + 6} 214 {y} S230 {y - 6} 238 {y} S252 {y + 6} 262 {y}" fill="none" stroke="#843E46" stroke-width="1.9" stroke-linecap="round" opacity=".72"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 154" role="img" aria-label="Winter postmark">
<defs>
  <path id="pmTop" d="M{cx - 55} {cy} A55 55 0 1 1 {cx + 55} {cy}" fill="none"/>
  <path id="pmBottom" d="M{cx - 56} {cy} A56 56 0 0 0 {cx + 56} {cy}" fill="none"/>
  <path id="pmBottomInner" d="M{cx - 42} {cy} A42 42 0 0 0 {cx + 42} {cy}" fill="none"/>
</defs>
<g fill="none" stroke="#843E46">
  <circle cx="{cx}" cy="{cy}" r="64" stroke-width="2.2" opacity=".82"/>
  <circle cx="{cx}" cy="{cy}" r="59.5" stroke-width=".8" opacity=".55"/>
  <circle cx="{cx}" cy="{cy}" r="38" stroke-width="1.5" opacity=".8"/>
  <circle cx="{cx}" cy="{cy}" r="33.5" stroke-width=".7" opacity=".55" stroke-dasharray="1.2 3.4"/>
  {"".join(waves)}
</g>
<text font-family="{SERIF}" font-size="8.2" font-weight="600" letter-spacing="2.1" fill="#843E46">
  <textPath href="#pmTop" startOffset="50%" text-anchor="middle">{text_top}</textPath>
</text>
<text font-family="{SERIF}" font-size="6.9" letter-spacing="1.6" fill="#843E46">
  <textPath href="#pmBottomInner" startOffset="50%" text-anchor="middle">{text_bottom}</textPath>
</text>
<g transform="translate({cx} {cy})">
  <path d="{star_path(0, -2, 18, 7.6)}" fill="#843E46" opacity=".82"/>
  <path d="{star_path(0, -2, 7.4, 3.1)}" fill="#FBF6EC" opacity=".55"/>
  <path d="M-22 18 Q-10 11 0 17 Q10 23 22 17" fill="none" stroke="#843E46" stroke-width="1.3" stroke-linecap="round" opacity=".75"/>
  <text x="0" y="29" text-anchor="middle" font-family="{SERIF}" font-size="6.2" letter-spacing="1.5" fill="#843E46">DEC · 25</text>
</g>
</svg>
'''


def hint_tree_svg():
    """The little print hidden under the scratch-off foil: pine, gold, a touch of burgundy."""
    parts = []
    parts.append('<circle cx="60" cy="76" r="54" fill="#F1E3C8" opacity=".55"/>')
    parts.append('<circle cx="60" cy="76" r="54" fill="none" stroke="#B8965B" stroke-width=".8" stroke-dasharray="1.5 4.5" opacity=".65"/>')
    # star
    parts.append(f'<path d="{star_path(60, 15, 10.5, 4.4)}" fill="#C39A55" stroke="#8E6B39" stroke-width=".8"/>')
    parts.append(f'<path d="{star_path(59.4, 14.3, 6.2, 2.6)}" fill="#F1D9A8" opacity=".85"/>')
    # tiers
    parts.append('<path d="M60 27 L83 63 H37 Z" fill="#2E5746"/>')
    parts.append('<path d="M60 49 L94 95 H26 Z" fill="#264B3C"/>')
    parts.append('<path d="M60 73 L104 127 H16 Z" fill="#1D3C31"/>')
    # tier light edges + snow
    for d in ['M60 27 L83 63', 'M60 49 L94 95', 'M60 73 L104 127']:
        parts.append(f'<path d="{d}" fill="none" stroke="#D9BE88" stroke-width=".9" opacity=".55"/>')
    parts.append('<path d="M40 59 Q52 63 60 60 Q68 63 81 59" fill="none" stroke="#EFE3CA" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>')
    parts.append('<path d="M31 88 Q46 94 60 90 Q74 94 90 88" fill="none" stroke="#EFE3CA" stroke-width="1.7" stroke-linecap="round" opacity=".5"/>')
    parts.append('<path d="M23 119 Q42 126 60 121 Q78 126 98 119" fill="none" stroke="#EFE3CA" stroke-width="1.8" stroke-linecap="round" opacity=".45"/>')
    # garland
    parts.append('<path d="M45 58 Q60 70 76 58 M34 86 Q60 102 87 86" fill="none" stroke="#C9A45F" stroke-width="1" stroke-dasharray="1.2 4" stroke-linecap="round" opacity=".85"/>')
    # ornaments
    for x, y, r, c in [(52, 56, 3.2, '#C7A15C'), (69, 60, 2.6, '#A8474F'), (41, 84, 3.2, '#A8474F'), (61, 86, 3.6, '#DABB83'), (80, 83, 2.7, '#C7A15C'), (34, 112, 3.1, '#C7A15C'), (52, 114, 3.4, '#A8474F'), (72, 110, 2.9, '#DABB83'), (87, 113, 2.7, '#C7A15C'), (61, 104, 2.5, '#E6CD9C')]:
        parts.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" stroke="#7E5D33" stroke-width=".4"/>')
        parts.append(f'<circle cx="{x - r * .3}" cy="{y - r * .32}" r="{r * .28}" fill="#FFF0D2" opacity=".7"/>')
    for x, y, sr in [(46, 44, 2.4), (76, 44, 2), (28, 76, 2.2), (92, 74, 2.4), (24, 104, 2), (96, 104, 2.2), (60, 44, 2.2)]:
        parts.append(sparkle(x, y, sr, '#E7CB95', 0.9))
    # trunk + pot
    parts.append('<rect x="54.5" y="121" width="11" height="14" rx="1" fill="#7A4C2D"/>')
    parts.append('<path d="M43 131 H77 L72 150 H48 Z" fill="#7C333D" stroke="#5A222B" stroke-width=".8"/>')
    parts.append('<path d="M44.2 131 H75.8" stroke="#E0BE86" stroke-width="2.2"/>')
    parts.append('<path d="M49 140 H71" stroke="#E0BE86" stroke-width=".8" opacity=".65"/>')
    parts.append(f'<path d="{star_path(60, 140.5, 3.4, 1.5)}" fill="#E7CB95" opacity=".9"/>')
    # grounding shadow
    parts.append('<ellipse cx="60" cy="148.5" rx="24" ry="2.2" fill="#7A5A36" opacity=".22"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 154" role="img" aria-label="A little Christmas tree">
{"".join(parts)}
</svg>
'''


def sprig_pine_svg():
    parts = [
        pine_sprig(14, 112, 190, -24, "#3F6252", 0.95, 24, 2.1),
        pine_sprig(26, 118, 132, 6, "#547A66", 0.9, 20, 1.7),
        pine_sprig(116, 126, 96, -48, "#6B8E77", 0.82, 18, 1.5),
        holly_leaf(46, 130, 38, 10, -34, "#3B5E4E", "#233C32", .9),
        berry(72, 128, 5.2, "#A8444C", "#7A2E37", "#EDB1AD"),
        berry(82, 134, 4.2, "#9C3D47", "#7A2E37", "#EDB1AD"),
        berry(64, 136, 3.7, "#B8545A", "#7A2E37", "#EDB1AD"),
    ]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 160">
{"".join(parts)}
</svg>
'''


def sprig_holly_svg():
    parts = [
        holly_leaf(112, 132, 86, 24, -136, "#3D6352", "#223B31", .95),
        holly_leaf(112, 132, 86, 24, -44, "#335848", "#223B31", .95),
        holly_leaf(112, 132, 70, 20, -90, "#4A705E", "#223B31", .95),
        holly_leaf(112, 132, 58, 17, 172, "#35594A", "#223B31", .82),
        holly_leaf(112, 132, 58, 17, 8, "#35594A", "#223B31", .82),
        berry(106, 129, 8.2, "#AD4750", "#7B2E38", "#F0B6AF"),
        berry(120, 131, 7.0, "#A23F49", "#7B2E38", "#F0B6AF"),
        berry(113, 120, 6.2, "#BC5A60", "#7B2E38", "#F0B6AF"),
        pine_sprig(108, 128, 120, 16, "#6B8B77", 0.86, 16, 1.5),
        sparkle(176, 38, 6, "#C3A164", .65),
        sparkle(52, 42, 4.4, "#C3A164", .55),
    ]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 170">
{"".join(parts)}
</svg>
'''


# ----------------------------------------------------------------------------
# Textures
# ----------------------------------------------------------------------------
def paper_grain_texture():
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" width="260" height="260">
<filter id="g" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="3" seed="12" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 .34  0 0 0 0 .25  0 0 0 0 .15  0 0 0 .5 0"/>
</filter>
<rect width="260" height="260" filter="url(#g)"/>
</svg>
'''


def pine_linen_texture():
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
<defs>
  <pattern id="l" width="8" height="8" patternUnits="userSpaceOnUse">
    <path d="M0 0 H8 M0 0 V8" stroke="#EADFC8" stroke-width=".55" opacity=".46"/>
    <path d="M4 4 H12 M4 4 V12" stroke="#EADFC8" stroke-width=".35" opacity=".24"/>
  </pattern>
</defs>
<rect width="160" height="160" fill="url(#l)"/>
</svg>
'''


def main():
    for sub in ("stamps", "stationery", "textures"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)
    files = {
        "stamps/memory.svg": stamp_memory(),
        "stamps/wish.svg": stamp_wish(),
        "stamps/ritual.svg": stamp_ritual(),
        "stamps/keepsake.svg": stamp_keepsake(),
        "stamps/melody.svg": stamp_melody(),
        "stationery/envelope-pocket.svg": envelope_pocket(),
        "stationery/envelope-flap.svg": envelope_flap(False),
        "stationery/envelope-flap-inner.svg": envelope_flap(True),
        "stationery/wax-seal.svg": wax_seal_svg("full"),
        "stationery/wax-seal-left.svg": wax_seal_svg("left"),
        "stationery/wax-seal-right.svg": wax_seal_svg("right"),
        "stationery/foil-seal.svg": foil_seal_svg(),
        "stationery/postmark-winter.svg": postmark_svg(),
        "stationery/hint-tree.svg": hint_tree_svg(),
        "stationery/sprig-pine.svg": sprig_pine_svg(),
        "stationery/sprig-holly.svg": sprig_holly_svg(),
        "textures/paper-grain.svg": paper_grain_texture(),
        "textures/pine-linen.svg": pine_linen_texture(),
    }
    for rel, content in files.items():
        p = OUT / rel
        p.write_text(content.strip() + "\n", encoding="utf-8")
        print(f"wrote {p.relative_to(ROOT)} ({len(content)} bytes)")


if __name__ == "__main__":
    main()
