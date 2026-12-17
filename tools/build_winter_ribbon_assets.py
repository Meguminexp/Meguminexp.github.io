#!/usr/bin/env python3
"""Original SVG assets for The Winter Ribbon scene (hand-built, no external art)."""
import math
import os
import random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "winter-ribbon", "graphics")
os.makedirs(OUT, exist_ok=True)

BRASS = '''<linearGradient id="wrBrass" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#F7E5B7"/><stop offset=".24" stop-color="#D9B87A"/>
  <stop offset=".5" stop-color="#B08A4E"/><stop offset=".72" stop-color="#D5B170"/>
  <stop offset=".9" stop-color="#8C6A38"/><stop offset="1" stop-color="#E5C88A"/></linearGradient>'''
BRASS_V = '''<linearGradient id="wrBrassV" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#F4DFAD"/><stop offset=".35" stop-color="#C7A66A"/>
  <stop offset=".68" stop-color="#8E6C39"/><stop offset="1" stop-color="#D8B77C"/></linearGradient>'''
WOOD = '''<linearGradient id="wrWood" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#7A5234"/><stop offset=".35" stop-color="#5A3A22"/>
  <stop offset=".68" stop-color="#3F2816"/><stop offset="1" stop-color="#2A1A0E"/></linearGradient>'''
WOOD_H = '''<linearGradient id="wrWoodH" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#805737"/><stop offset=".5" stop-color="#4C301B"/>
  <stop offset="1" stop-color="#2A190D"/></linearGradient>'''
PAPER = '''<linearGradient id="wrPaper" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#FCF6E8"/><stop offset=".55" stop-color="#F2E7D2"/>
  <stop offset="1" stop-color="#E3D3B7"/></linearGradient>'''


def write(name, content):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(content)


def svg_open(w, h, extra=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" fill="none" {extra}>'


def music_box():
    # Small walnut & brass music box with a paper strip emerging, for the tree base.
    content = svg_open(240, 190) + f'''<defs>{BRASS}{BRASS_V}{WOOD}{WOOD_H}{PAPER}
<radialGradient id="mbGlow" cx="50%" cy="46%" r="55%">
  <stop offset="0" stop-color="#FFE3A6" stop-opacity=".75"/>
  <stop offset=".5" stop-color="#E9BF7A" stop-opacity=".22"/>
  <stop offset="1" stop-color="#E9BF7A" stop-opacity="0"/>
</radialGradient>
<filter id="mbShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#06120D" flood-opacity=".45"/></filter>
</defs>
<ellipse cx="120" cy="176" rx="98" ry="10" fill="#06120D" opacity=".35"/>
<ellipse cx="120" cy="88" rx="98" ry="72" fill="url(#mbGlow)"/>
<g filter="url(#mbShadow)">
  <!-- back open lid -->
  <path d="M38 72 C42 34 76 16 120 16 C164 16 198 34 202 72 L196 78 C188 50 160 34 120 34 C80 34 52 50 44 78 Z" fill="url(#wrWoodH)" stroke="#2A190D" stroke-width="1.4"/>
  <path d="M48 68 C56 41 84 26 120 26 C156 26 184 41 192 68" stroke="#C7A66A" stroke-width="1.4" opacity=".55"/>
  <!-- inner brass bed / comb -->
  <path d="M52 76 H188 L196 126 H44 Z" fill="#1A120C" stroke="#C7A66A" stroke-width="1.2"/>
  <g stroke="#D9B87A" stroke-width="1.2" opacity=".7">
    <path d="M66 86 V112 M80 82 V112 M94 80 V112 M108 79 V112 M122 79 V112 M136 79 V112 M150 80 V112 M164 82 V112 M178 86 V112"/>
  </g>
  <rect x="64" y="96" width="112" height="10" rx="5" fill="url(#wrBrassV)" stroke="#6F532A" stroke-width=".8"/>
  <circle cx="64" cy="101" r="6" fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8"/>
  <circle cx="176" cy="101" r="6" fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8"/>
  <!-- paper strip emerging from the box -->
  <path d="M92 92 C98 70 112 54 137 40 C150 32 166 26 180 24 L188 40 C168 44 150 52 138 62 C120 76 112 88 108 96 Z" fill="url(#wrPaper)" stroke="#B8A388" stroke-width="1"/>
  <g stroke="#6B5A45" stroke-width="1" opacity=".55" fill="none">
    <path d="M108 86 C118 72 132 60 150 50 M114 86 C122 76 134 66 148 58 M120 86 C128 78 138 70 148 66"/>
  </g>
  <g fill="#6B5A45" opacity=".75">
    <ellipse cx="126" cy="73" rx="3" ry="2.2" transform="rotate(-32 126 73)"/>
    <ellipse cx="140" cy="60" rx="3" ry="2.2" transform="rotate(-32 140 60)"/>
    <ellipse cx="158" cy="48" rx="3" ry="2.2" transform="rotate(-32 158 48)"/>
  </g>
  <!-- small floating notes -->
  <g fill="#E9BF7A" opacity=".85">
    <path d="M166 18 v-11 l10 -3 v11 M166 18 a3 3 0 1 1 -5 -1 a3 3 0 0 1 5 1 M176 15 a3 3 0 1 1 -5 -1 a3 3 0 0 1 5 1" stroke="#E9BF7A" stroke-width="1"/>
    <circle cx="196" cy="34" r="1.6"/><circle cx="58" cy="30" r="1.3" opacity=".7"/>
  </g>
  <!-- front box -->
  <path d="M36 120 H204 V156 C204 166 196 172 186 172 H54 C44 172 36 166 36 156 Z" fill="url(#wrWood)" stroke="#2A190D" stroke-width="1.5"/>
  <path d="M36 120 H204" stroke="#C7A66A" stroke-width="2.2" opacity=".7"/>
  <path d="M36 132 H204" stroke="#2A190D" stroke-width="1" opacity=".5"/>
  <!-- brass corners -->
  <g fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8">
    <path d="M36 120 h18 v10 h-18 z"/><path d="M204 120 h-18 v10 h18 z"/>
    <path d="M36 156 l18 4 v12 h-12 c-4 0 -6 -3 -6 -7 z"/><path d="M204 156 l-18 4 v12 h12 c4 0 6 -3 6 -7 z"/>
  </g>
  <!-- front crank + rosette -->
  <circle cx="120" cy="146" r="12" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1"/>
  <circle cx="120" cy="146" r="6" fill="#3E2817" stroke="#C7A66A" stroke-width="1"/>
  <path d="M120 146 l5 -4" stroke="#F4DFAD" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M177 142 C190 138 196 128 194 118" stroke="url(#wrBrass)" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="194" cy="116" r="5" fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8"/>
  <!-- snow dust -->
  <path d="M44 170 C80 164 152 164 196 170" stroke="#F3EBDD" stroke-width="3" stroke-linecap="round" opacity=".55"/>
</g></svg>'''
    write("music-box.svg", content)


def wooden_spool():
    # Front-view wooden reel with paper roll and brass hub; rotates in scene.
    content = svg_open(260, 300) + f'''<defs>{BRASS}{WOOD}{PAPER}
<radialGradient id="spoolWood" cx="36%" cy="30%" r="78%">
  <stop offset="0" stop-color="#8A5E3A"/><stop offset=".45" stop-color="#5D3B22"/>
  <stop offset=".82" stop-color="#3A2414"/><stop offset="1" stop-color="#28170C"/></radialGradient>
<radialGradient id="spoolPaper" cx="42%" cy="36%" r="64%">
  <stop offset="0" stop-color="#FBF4E6"/><stop offset=".7" stop-color="#E7D8BE"/>
  <stop offset="1" stop-color="#C8B392"/></radialGradient>
<filter id="spSh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#04100B" flood-opacity=".5"/></filter>
</defs>
<g filter="url(#spSh)">
  <circle cx="130" cy="140" r="106" fill="url(#spoolWood)" stroke="#22130A" stroke-width="2"/>
  <circle cx="130" cy="140" r="96" fill="none" stroke="#C7A66A" stroke-width="1.4" opacity=".55"/>
  <!-- spokes / wooden grain -->
  <g stroke="#2A180C" stroke-width="2.2" opacity=".55" stroke-linecap="round">
    <path d="M130 44 V80 M130 200 V236 M34 140 H70 M190 140 H226 M62 72 L88 98 M172 182 L198 208 M198 72 L172 98 M88 182 L62 208"/>
  </g>
  <g stroke="#B48A61" stroke-width="1" opacity=".35" stroke-linecap="round">
    <path d="M118 48 C112 70 114 92 122 110 M144 234 C150 214 148 192 140 176"/>
  </g>
  <!-- paper roll -->
  <circle cx="130" cy="140" r="72" fill="url(#spoolPaper)" stroke="#AD987A" stroke-width="1.4"/>
  <g fill="none" stroke="#B7A283" stroke-width=".9" opacity=".65">
    <circle cx="130" cy="140" r="64"/><circle cx="130" cy="140" r="55"/><circle cx="130" cy="140" r="46"/>
    <circle cx="130" cy="140" r="37"/>
  </g>
  <!-- visible paper edge notch -->
  <path d="M130 68 L140 68 L140 78 L130 78 Z" fill="#FCF7EC" opacity=".75"/>
  <path d="M126 69 V78 M134 69 V78 M142 69 V78" stroke="#8E7A5E" stroke-width=".8" opacity=".55"/>
  <!-- brass hub -->
  <circle cx="130" cy="140" r="28" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.4"/>
  <circle cx="130" cy="140" r="19" fill="#4A3019" stroke="#C7A66A" stroke-width="1.4"/>
  <circle cx="130" cy="140" r="9" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1"/>
  <g fill="#F4DFAD" opacity=".7"><circle cx="114" cy="124" r="2.2"/><circle cx="146" cy="124" r="2.2"/><circle cx="114" cy="156" r="2.2"/><circle cx="146" cy="156" r="2.2"/></g>
  <path d="M92 84 C108 70 134 64 158 68" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".28"/>
</g></svg>'''
    write("wooden-spool.svg", content)


def brass_gear():
    # Rotating brass wheel / gear placed beside the mechanism.
    teeth = []
    n = 14
    for i in range(n):
        a = i * 2 * math.pi / n
        a1 = a - 0.10
        a2 = a + 0.10
        r1, r2 = 62, 70
        teeth.append(f'<path d="M{100+math.cos(a1)*r1:.1f} {100+math.sin(a1)*r1:.1f} L{100+math.cos(a1)*r2:.1f} {100+math.sin(a1)*r2:.1f} L{100+math.cos(a2)*r2:.1f} {100+math.sin(a2)*r2:.1f} L{100+math.cos(a2)*r1:.1f} {100+math.sin(a2)*r1:.1f} Z" fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8"/>')
    content = svg_open(200, 200) + f'''<defs>{BRASS}</defs>
<circle cx="100" cy="100" r="63" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.2"/>
{''.join(teeth)}
<circle cx="100" cy="100" r="48" fill="#3C2816" stroke="#C7A66A" stroke-width="1.4"/>
<g stroke="url(#wrBrass)" stroke-width="7" stroke-linecap="round">
  <path d="M100 58 V142 M58 100 H142 M70 70 L130 130 M130 70 L70 130"/>
</g>
<circle cx="100" cy="100" r="16" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.2"/>
<circle cx="100" cy="100" r="6" fill="#3C2816"/>
<path d="M52 68 C66 48 88 38 112 40" stroke="#FFF4D4" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
</svg>'''
    write("brass-gear.svg", content)


def brass_roller():
    content = svg_open(220, 70) + f'''<defs>{BRASS_V}</defs>
<rect x="22" y="22" width="176" height="26" rx="13" fill="url(#wrBrassV)" stroke="#6F532A" stroke-width="1.2"/>
<g stroke="#6F532A" stroke-width="1" opacity=".65"><path d="M44 24 V46 M54 24 V46 M64 24 V46 M74 24 V46 M84 24 V46 M94 24 V46 M104 24 V46 M114 24 V46 M124 24 V46 M134 24 V46 M144 24 V46 M154 24 V46 M164 24 V46 M174 24 V46"/></g>
<circle cx="22" cy="35" r="16" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.2"/>
<circle cx="198" cy="35" r="16" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.2"/>
<circle cx="22" cy="35" r="6" fill="#3E2817"/><circle cx="198" cy="35" r="6" fill="#3E2817"/>
<path d="M36 27 H184" stroke="#FFF4D4" stroke-width="2" opacity=".35" stroke-linecap="round"/>
</svg>'''
    write("brass-roller.svg", content)


def reader_frame():
    # Ornate brass frame with a transparent viewing window (mask cutout).
    # 320 x 440, intended to sit over a ~300px-high paper tape.
    content = svg_open(320, 440) + f'''<defs>{BRASS}{BRASS_V}
<mask id="readerCut">
  <rect width="320" height="440" fill="#fff"/>
  <rect x="34" y="22" width="252" height="396" rx="16" fill="#000"/>
</mask>
<linearGradient id="readerEdge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8E7BD"/><stop offset=".4" stop-color="#C7A66A"/><stop offset="1" stop-color="#7D5E31"/></linearGradient>
<filter id="rdSh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="8" flood-color="#04100B" flood-opacity=".5"/></filter>
</defs>
<g filter="url(#rdSh)">
  <g mask="url(#readerCut)">
    <path d="M20 62 C30 34 64 18 160 14 C256 18 290 34 300 62 L304 372 C296 404 260 424 160 430 C60 424 24 404 16 372 Z" fill="url(#readerEdge)" stroke="#5B4322" stroke-width="2"/>
    <!-- engraving lines -->
    <path d="M38 66 C50 44 88 32 160 30 C232 32 270 44 282 66 L284 368 C270 392 236 406 160 412 C84 406 50 392 36 368 Z" fill="none" stroke="#6F532A" stroke-width="1.2" opacity=".65"/>
    <path d="M30 60 C44 40 86 30 160 28 C234 30 276 40 290 60 L292 372 C280 398 242 412 160 414 C78 412 40 398 28 372 Z" fill="none" stroke="#FFF4D4" stroke-width="1" opacity=".4"/>
  </g>
  <!-- open window rim highlight -->
  <rect x="34" y="22" width="252" height="396" rx="16" fill="none" stroke="#4E381B" stroke-width="4"/>
  <rect x="38" y="26" width="244" height="388" rx="13" fill="none" stroke="#F8E7BD" stroke-width="1.2" opacity=".8"/>
  <!-- top crest -->
  <path d="M160 2 L176 28 L206 35 L184 50 L188 76 L160 62 L132 76 L136 50 L114 35 L144 28 Z" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.3"/>
  <path d="M160 26 l8 17 18 3-13 12 3 18-16-9-16 9 3-18-13-12 18-3Z" fill="#FFF2CF" opacity=".55"/>
  <circle cx="160" cy="44" r="5" fill="#8B3440" stroke="#F4DFAD" stroke-width="1"/>
  <g fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8">
    <circle cx="28" cy="58" r="6"/><circle cx="292" cy="58" r="6"/>
    <circle cx="28" cy="374" r="6"/><circle cx="292" cy="374" r="6"/>
    <circle cx="98" cy="16" r="3.5"/><circle cx="222" cy="16" r="3.5"/>
  </g>
  <!-- bottom plate -->
  <path d="M86 404 C114 414 206 414 234 404 L226 428 C200 438 120 438 94 428 Z" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.4"/>
  <path d="M106 411 C132 418 188 418 214 411" stroke="#FFF4D4" stroke-width="1.1" opacity=".55"/>
  <path d="M116 421 C138 426 182 426 204 421" stroke="#6F532A" stroke-width="1" opacity=".55"/>
  <!-- side ornaments -->
  <g fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8">
    <circle cx="24" cy="150" r="4"/><circle cx="296" cy="150" r="4"/>
    <circle cx="24" cy="230" r="4"/><circle cx="296" cy="230" r="4"/>
    <circle cx="24" cy="310" r="4"/><circle cx="296" cy="310" r="4"/>
  </g>
  <!-- fine filigree curls -->
  <g stroke="#F4DFAD" stroke-width="1.1" opacity=".55" fill="none" stroke-linecap="round">
    <path d="M20 150 C10 172 10 188 22 204 M300 150 C310 172 310 188 298 204"/>
    <path d="M20 300 C10 320 10 336 22 350 M300 300 C310 320 310 336 298 350"/>
  </g>
</g></svg>'''
    write("brass-reader-frame.svg", content)


def reader_frame_narrow():
    # Narrow variant of the brass reading window for compact screens (200 x 440).
    content = svg_open(200, 440) + f'''<defs>{BRASS}{BRASS_V}
<mask id="readerCutN">
  <rect width="200" height="440" fill="#fff"/>
  <rect x="24" y="22" width="152" height="396" rx="13" fill="#000"/>
</mask>
<linearGradient id="readerEdgeN" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8E7BD"/><stop offset=".4" stop-color="#C7A66A"/><stop offset="1" stop-color="#7D5E31"/></linearGradient>
<filter id="rdShN" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="7" flood-color="#04100B" flood-opacity=".5"/></filter>
</defs>
<g filter="url(#rdShN)">
  <g mask="url(#readerCutN)">
    <path d="M8 56 C12 32 36 16 100 10 C164 16 188 32 192 56 L194 384 C188 410 164 426 100 432 C36 426 12 410 6 384 Z" fill="url(#readerEdgeN)" stroke="#5B4322" stroke-width="2"/>
    <path d="M20 60 C26 42 48 30 100 26 C152 30 174 42 180 60 L182 378 C174 398 150 412 100 416 C50 412 26 398 18 378 Z" fill="none" stroke="#6F532A" stroke-width="1.2" opacity=".65"/>
    <path d="M26 66 C32 50 52 40 100 36 C148 40 168 50 174 66 L174 370 C166 388 144 398 100 402 C56 398 34 388 26 370 Z" fill="none" stroke="#FFF4D4" stroke-width="1" opacity=".4"/>
  </g>
  <rect x="24" y="22" width="152" height="396" rx="13" fill="none" stroke="#4E381B" stroke-width="4"/>
  <rect x="28" y="26" width="144" height="388" rx="10" fill="none" stroke="#F8E7BD" stroke-width="1.2" opacity=".8"/>
  <!-- star crest -->
  <path d="M100 2 L111 22 L132 28 L116 40 L119 62 L100 50 L81 62 L84 40 L68 28 L89 22 Z" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.2"/>
  <circle cx="100" cy="36" r="4" fill="#8B3440" stroke="#F4DFAD" stroke-width="1"/>
  <g fill="url(#wrBrass)" stroke="#6F532A" stroke-width=".8">
    <circle cx="14" cy="112" r="4"/><circle cx="186" cy="112" r="4"/>
    <circle cx="14" cy="220" r="4"/><circle cx="186" cy="220" r="4"/>
    <circle cx="14" cy="330" r="4"/><circle cx="186" cy="330" r="4"/>
    <circle cx="58" cy="14" r="3"/><circle cx="142" cy="14" r="3"/>
  </g>
  <path d="M48 404 C70 412 130 412 152 404 L146 428 C126 436 74 436 54 428 Z" fill="url(#wrBrass)" stroke="#6F532A" stroke-width="1.3"/>
  <path d="M66 411 C84 417 116 417 134 411" stroke="#FFF4D4" stroke-width="1" opacity=".55"/>
  <path d="M74 420 C88 424 112 424 126 420" stroke="#6F532A" stroke-width="1" opacity=".55"/>
  <g stroke="#F4DFAD" stroke-width="1" opacity=".5" fill="none" stroke-linecap="round">
    <path d="M8 120 C2 140 2 156 9 172 M192 120 C198 140 198 156 191 172"/>
    <path d="M8 290 C2 310 2 326 9 342 M192 290 C198 310 198 326 191 342"/>
  </g>
</g></svg>'''
    write("brass-reader-frame-narrow.svg", content)

def paper_texture():
    rng = random.Random(77)
    fibers = []
    for _ in range(70):
        x = rng.uniform(0, 220); y = rng.uniform(0, 220)
        l = rng.uniform(6, 26); a = rng.uniform(-0.25, 0.25)
        fibers.append(f'<path d="M{x:.1f} {y:.1f} l{l:.1f} {l*a:.1f}" stroke="#8C7A5E" stroke-width="{rng.uniform(.3,.7):.2f}" opacity="{rng.uniform(.04,.14):.2f}"/>')
    specks = ''.join(f'<circle cx="{rng.uniform(0,220):.1f}" cy="{rng.uniform(0,220):.1f}" r="{rng.uniform(.3,.9):.2f}" fill="#7B684B" opacity="{rng.uniform(.04,.12):.2f}"/>' for _ in range(80))
    content = svg_open(220, 220) + f'''<defs><filter id="pg"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 .08"/></feComponentTransfer></filter></defs>
{''.join(fibers)}{specks}<rect width="220" height="220" filter="url(#pg)"/>
</svg>'''
    write("parchment-grain.svg", content)

def snow_dust():
    rng = random.Random(21)
    dots = ''.join(f'<circle cx="{rng.uniform(0,420):.1f}" cy="{rng.uniform(0,420):.1f}" r="{rng.uniform(.6,2.1):.1f}" fill="#F3EBDD" opacity="{rng.uniform(.12,.55):.2f}"/>' for _ in range(75))
    write("subtle-snow.svg", svg_open(420, 420) + dots + '</svg>')


def warm_bokeh():
    content = svg_open(600, 400) + '''<defs>
<radialGradient id="bkA" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE3A6" stop-opacity=".55"/><stop offset=".55" stop-color="#E9BF7A" stop-opacity=".16"/><stop offset="1" stop-color="#E9BF7A" stop-opacity="0"/></radialGradient>
<radialGradient id="bkB" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF4D8" stop-opacity=".4"/><stop offset=".5" stop-color="#C7A66A" stop-opacity=".12"/><stop offset="1" stop-color="#C7A66A" stop-opacity="0"/></radialGradient>
</defs>
<circle cx="120" cy="110" r="120" fill="url(#bkA)"/><circle cx="480" cy="90" r="90" fill="url(#bkB)"/>
<circle cx="430" cy="300" r="130" fill="url(#bkA)" opacity=".6"/><circle cx="80" cy="330" r="80" fill="url(#bkB)"/>
<circle cx="300" cy="210" r="160" fill="url(#bkB)" opacity=".5"/>
</svg>'''
    write("warm-bokeh.svg", content)


def ribbon_crest():
    content = svg_open(320, 70) + f'''<defs>{BRASS}</defs>
<g stroke="#C7A66A" stroke-width="1" opacity=".75" fill="none" stroke-linecap="round">
  <path d="M20 35 H112 M208 35 H300"/>
  <path d="M112 35 C122 35 124 25 134 25 C142 25 142 35 134 35 C126 35 126 45 134 45 C142 45 146 35 160 35"/>
  <path d="M208 35 C198 35 196 25 186 25 C178 25 178 35 186 35 C194 35 194 45 186 45 C178 45 174 35 160 35"/>
</g>
<path d="M160 12 L168 29 L187 31 L173 44 L177 63 L160 53 L143 63 L147 44 L133 31 L152 29 Z" fill="url(#wrBrass)" stroke="#8A6A36" stroke-width="1"/>
<circle cx="160" cy="38" r="4" fill="#8B3440"/>
<g fill="#C7A66A"><circle cx="86" cy="35" r="2"/><circle cx="234" cy="35" r="2"/><circle cx="20" cy="35" r="1.5"/><circle cx="300" cy="35" r="1.5"/></g>
</svg>'''
    write("ribbon-crest.svg", content)


def paper_guide():
    content = svg_open(360, 36) + f'''<defs>{BRASS_V}</defs>
<rect x="4" y="13" width="352" height="10" rx="5" fill="url(#wrBrassV)" stroke="#6F532A" stroke-width="1"/>
<g fill="#F4DFAD" opacity=".55"><circle cx="24" cy="18" r="2"/><circle cx="336" cy="18" r="2"/><circle cx="96" cy="18" r="1.4"/><circle cx="264" cy="18" r="1.4"/></g>
<path d="M18 16 H342" stroke="#FFF4D4" stroke-width="1.4" opacity=".35" stroke-linecap="round"/>
</svg>'''
    write("paper-guide.svg", content)


def photo_garland_ribbon():
    # Seamless 300px tile: burgundy silk ribbon, gold cord, holly + pine sprigs,
    # berries and tiny stars to thread memories across the moving score.
    content = svg_open(300, 48) + '''<defs>
<linearGradient id="grRibbon" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#B24A59"/><stop offset=".45" stop-color="#8A2C3B"/><stop offset="1" stop-color="#5E1B27"/>
</linearGradient>
<linearGradient id="grLeaf" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#4F7C62"/><stop offset="1" stop-color="#244B38"/>
</linearGradient>
<linearGradient id="grBerry" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#D46A76"/><stop offset=".55" stop-color="#A33242"/><stop offset="1" stop-color="#6F1E2B"/>
</linearGradient>
</defs>
<!-- pine needles tucked behind the ribbon -->
<g stroke="#3B6B52" stroke-width="1.2" stroke-linecap="round" fill="none" opacity=".86">
  <path d="M22 24 Q10 16 4 10 M22 24 Q12 20 3 19 M22 24 Q14 26 6 31 M22 24 Q28 16 34 11"/>
  <path d="M120 22 Q110 13 103 10 M120 22 Q110 18 102 17 M120 22 Q112 25 105 30"/>
  <path d="M214 22 Q224 12 232 9 M214 22 Q224 17 234 16 M214 22 Q223 25 232 30 M214 22 Q210 14 205 9"/>
  <path d="M276 24 Q287 16 296 11 M276 24 Q286 20 297 19 M276 24 Q285 27 294 32"/>
</g>
<!-- holly clusters -->
<g transform="translate(58 21)">
  <path d="M0 0 C-7 -8 -17 -9 -23 -3 C-17 4 -7 5 0 0Z" fill="url(#grLeaf)" stroke="#1B3A2A" stroke-width=".6"/>
  <path d="M1 -1 C8 -9 18 -10 24 -4 C18 3 8 4 1 -1Z" fill="url(#grLeaf)" stroke="#1B3A2A" stroke-width=".6"/>
  <path d="M-1 2 C-3 10 -10 14 -17 13 C-15 6 -9 2 -1 2Z" fill="url(#grLeaf)" stroke="#1B3A2A" stroke-width=".6" opacity=".92"/>
  <circle cx="-4" cy="-2" r="3" fill="url(#grBerry)" stroke="#5E1622" stroke-width=".5"/>
  <circle cx="5" cy="1" r="2.6" fill="url(#grBerry)" stroke="#5E1622" stroke-width=".5"/>
  <circle cx="1" cy="5" r="2.2" fill="url(#grBerry)" stroke="#5E1622" stroke-width=".5"/>
  <circle cx="-2.6" cy="-3" r="1" fill="#FFF0CF" opacity=".55"/>
</g>
<g transform="translate(166 23) scale(.82)">
  <path d="M0 0 C-7 -8 -17 -9 -23 -3 C-17 4 -7 5 0 0Z" fill="url(#grLeaf)" stroke="#1B3A2A" stroke-width=".6"/>
  <path d="M1 -1 C8 -9 18 -10 24 -4 C18 3 8 4 1 -1Z" fill="url(#grLeaf)" stroke="#1B3A2A" stroke-width=".6"/>
  <circle cx="-3" cy="0" r="2.8" fill="url(#grBerry)" stroke="#5E1622" stroke-width=".5"/>
  <circle cx="5" cy="2" r="2.4" fill="url(#grBerry)" stroke="#5E1622" stroke-width=".5"/>
  <circle cx="1" cy="-4" r="2.1" fill="url(#grBerry)" stroke="#5E1622" stroke-width=".5"/>
</g>
<!-- burgundy silk ribbon wave (tileable) -->
<path d="M0 18 C50 6 100 30 150 18 C200 6 250 30 300 18" stroke="#4B141F" stroke-width="7.2" fill="none" stroke-linecap="round"/>
<path d="M0 18 C50 6 100 30 150 18 C200 6 250 30 300 18" stroke="url(#grRibbon)" stroke-width="4.8" fill="none" stroke-linecap="round"/>
<path d="M0 16.8 C50 4.8 100 28.8 150 16.8 C200 4.8 250 28.8 300 16.8" stroke="#F4DFAD" stroke-width=".8" fill="none" opacity=".55" stroke-linecap="round"/>
<!-- thin gold cord -->
<path d="M0 27 C50 15 100 39 150 27 C200 15 250 39 300 27" stroke="#E9BF7A" stroke-width="1" fill="none" opacity=".55"/>
<!-- small brass stars and beads -->
<g fill="#E9BF7A" opacity=".9">
  <path d="M112 14 l1.6 3.2 3.5 .5 -2.5 2.4 .6 3.5 -3.2 -1.7 -3.2 1.7 .6 -3.5 -2.5 -2.4 3.5 -.5Z"/>
  <path d="M252 32 l1.3 2.6 2.9 .4 -2.1 2 .5 2.9 -2.6 -1.4 -2.6 1.4 .5 -2.9 -2.1 -2 2.9 -.4Z"/>
  <circle cx="16" cy="33" r="1.5"/><circle cx="136" cy="35" r="1.3"/><circle cx="192" cy="11" r="1.4"/><circle cx="290" cy="11" r="1.3"/>
</g>
<g fill="#F7E6BF" opacity=".6">
  <circle cx="92" cy="30" r="1"/><circle cx="142" cy="9" r="1"/><circle cx="204" cy="36" r="1"/><circle cx="268" cy="20" r="1"/>
</g>
</svg>'''
    write("photo-garland-ribbon.svg", content)


if __name__ == "__main__":
    music_box()
    wooden_spool()
    brass_gear()
    brass_roller()
    reader_frame()
    reader_frame_narrow()
    paper_texture()
    snow_dust()
    warm_bokeh()
    ribbon_crest()
    paper_guide()
    photo_garland_ribbon()
    print("winter-ribbon graphics built ->", OUT)
