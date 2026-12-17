#!/usr/bin/env python3
"""Build the single-source-of-truth score for The Winter Ribbon.

A Ribbon of Winterlight — original 32-bar Christmas piano waltz in G major, 6/8.
Outputs assets/winter-ribbon/winter-ribbon-score.js defining
window.WINTER_RIBBON_SCORE (notes, chords, pedal segments, timeline).
Run: python3 tools/build_winter_ribbon_score.py
"""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "winter-ribbon", "winter-ribbon-score.js")

# ---------------------------------------------------------------------------
# Original right-hand melody (eighth-note units). Every bar sums to 6.
# ---------------------------------------------------------------------------
RH = {
    1: [("B4", 1), ("D5", 1), ("G5", 2), ("A5", 1), ("G5", 1)],
    2: [("A4", 1), ("D5", 1), ("F#5", 2), ("A5", 1), ("F#5", 1)],
    3: [("G4", 1), ("B4", 1), ("E5", 2), ("G5", 1), ("F#5", 1)],
    4: [("E5", 1), ("D5", 1), ("C5", 2), ("B4", 1), ("A4", 1)],
    5: [("D5", 1), ("G5", 1), ("B5", 2), ("A5", 1), ("G5", 1)],
    6: [("C5", 1), ("E5", 1), ("A5", 2), ("G5", 1), ("E5", 1)],
    7: [("G5", 1), ("F#5", 1), ("E5", 2), ("D5", 1), ("A4", 1)],
    8: [("G4", 1), ("B4", 1), ("D5", 1), ("G5", 3)],
    9: [("B4", 1), ("E5", 1), ("G5", 2), ("B5", 1), ("A5", 1)],
    10: [("D5", 1), ("F#5", 1), ("A5", 2), ("G5", 1), ("F#5", 1)],
    11: [("E5", 1), ("G5", 1), ("C6", 2), ("B5", 1), ("G5", 1)],
    12: [("B4", 1), ("D5", 1), ("G5", 2), ("A5", 1), ("G5", 1)],
    13: [("C5", 1), ("E5", 1), ("A5", 2), ("C6", 1), ("B5", 1)],
    14: [("A4", 1), ("F#5", 1), ("A5", 2), ("C6", 1), ("A5", 1)],
    15: [("D5", 1), ("F#5", 1), ("B5", 2), ("A5", 1), ("F#5", 1)],
    16: [("G5", 1), ("F#5", 1), ("E5", 2), ("D5", 2)],
    17: [("B4", 1), ("D5", 1), ("G5", 2), ("B5", 1), ("A5", 1)],
    18: [("A4", 1), ("D5", 1), ("F#5", 2), ("A5", 1), ("G5", 1)],
    19: [("G4", 1), ("B4", 1), ("E5", 2), ("A5", 1), ("B5", 1)],
    20: [("C6", 1), ("B5", 1), ("A5", 2), ("G5", 1), ("E5", 1)],
    21: [("D5", 1), ("G5", 1), ("B5", 2), ("D6", 1), ("B5", 1)],
    22: [("C6", 1), ("B5", 1), ("A5", 2), ("G5", 1), ("E5", 1)],
    23: [("F#5", 1), ("A5", 1), ("C6", 2), ("B5", 1), ("A5", 1)],
    24: [("G5", 1), ("D5", 1), ("B4", 2), ("G4", 2)],
    25: [("E5", 1), ("G5", 1), ("C6", 2), ("B5", 1), ("G5", 1)],
    26: [("D5", 1), ("G5", 1), ("B5", 2), ("A5", 1), ("G5", 1)],
    27: [("C5", 1), ("E5", 1), ("A5", 2), ("C6", 1), ("B5", 1)],
    28: [("A5", 1), ("F#5", 1), ("D5", 2), ("C5", 1), ("A4", 1)],
    29: [("B4", 1), ("D5", 1), ("G5", 2), ("A5", 1), ("B5", 1)],
    30: [("E5", 1), ("G5", 1), ("B5", 2), ("D6", 1), ("B5", 1)],
    31: [("C6", 1), ("B5", 1), ("A5", 2), ("G5", 1), ("E5", 1)],
    32: [("D5", 1), ("G5", 1), ("A5", 1), ("G5", 3)],
}

# Chords per bar. A chord can change mid-bar (m7, m16, m31).
CHORDS = {
    1: [("Gadd9", 0, 6)], 2: [("D/F#", 0, 6)], 3: [("Em7", 0, 6)], 4: [("Cmaj7", 0, 6)],
    5: [("G/B", 0, 6)], 6: [("Am7", 0, 6)], 7: [("Dsus4", 0, 3), ("D7", 3, 6)], 8: [("Gadd9", 0, 6)],
    9: [("Em7", 0, 6)], 10: [("Bm7", 0, 6)], 11: [("Cmaj9", 0, 6)], 12: [("G/D", 0, 6)],
    13: [("Am7", 0, 6)], 14: [("D7", 0, 6)], 15: [("Bm7", 0, 6)], 16: [("Dsus4", 0, 3), ("D7", 3, 6)],
    17: [("Gadd9", 0, 6)], 18: [("D/F#", 0, 6)], 19: [("Em7", 0, 6)], 20: [("Cmaj7", 0, 6)],
    21: [("G/B", 0, 6)], 22: [("Am7", 0, 6)], 23: [("D7", 0, 6)], 24: [("Gadd9", 0, 6)],
    25: [("Cmaj7", 0, 6)], 26: [("G/B", 0, 6)], 27: [("Am7", 0, 6)], 28: [("D7", 0, 6)],
    29: [("Gadd9", 0, 6)], 30: [("Em7", 0, 6)], 31: [("Am7", 0, 3), ("D7", 3, 6)], 32: [("G6/9", 0, 6)],
}

# Left-hand arpeggio patterns (six eighth notes per full bar).
# root -> fifth -> octave root -> fifth -> third/colour -> seventh/ninth.
LH_PATTERNS = {
    "Gadd9": ["G2", "D3", "G3", "D3", "B3", "A3"],
    "D/F#": ["F#2", "A2", "D3", "A2", "F#3", "D3"],
    "Em7": ["E2", "B2", "E3", "B2", "G3", "D3"],
    "Cmaj7": ["C3", "G3", "C4", "G3", "E3", "B3"],
    "G/B": ["B2", "D3", "G3", "D3", "B3", "A3"],
    "Am7": ["A2", "E3", "A3", "E3", "C3", "G3"],
    "Dsus4": ["D2", "A2", "D3", "A2", "G3", "A3"],
    "D7": ["D2", "A2", "D3", "A2", "F#3", "C4"],
    "Bm7": ["B2", "F#3", "B3", "F#3", "D4", "A3"],
    "Cmaj9": ["C3", "G3", "C4", "G3", "E3", "D4"],
    "G/D": ["D2", "A2", "D3", "A2", "G3", "B3"],
    "G6/9": ["G2", "D3", "G3", "B3", "E4", "A3"],
}

# For split bars, each chord segment gets a tailored 3-note figure.
LH_SPLIT = {
    7: [["D2", "A2", "D3"], ["A2", "F#3", "C4"]],          # Dsus4 -> D7
    16: [["D2", "A2", "D3"], ["A2", "F#3", "C4"]],         # Dsus4 -> D7
    31: [["A2", "E3", "A3"], ["D2", "F#3", "C4"]],         # Am7 -> D7
}

SECTIONS = [
    {"id": "A", "label": "A", "name": "初见 · Theme", "startMeasure": 1, "endMeasure": 8},
    {"id": "B", "label": "B", "name": "展开 · Unfolding", "startMeasure": 9, "endMeasure": 16},
    {"id": "A2", "label": "A′", "name": "重现 · Return", "startMeasure": 17, "endMeasure": 24},
    {"id": "Coda", "label": "Coda", "name": "冬夜收束 · Winterlight", "startMeasure": 25, "endMeasure": 32},
]
SECTION_BY_MEASURE = {}
for s in SECTIONS:
    for m in range(s["startMeasure"], s["endMeasure"] + 1):
        SECTION_BY_MEASURE[m] = s["id"]

PITCH_CLASS = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
SOLFEGE = {"C": "Do", "D": "Re", "E": "Mi", "F": "Fa", "G": "Sol", "A": "La", "B": "Si"}


def midi_of(pitch):
    name = pitch[:-1]
    octave = int(pitch[-1])
    return 12 * (octave + 1) + PITCH_CLASS[name]


def solfege_of(pitch):
    name = pitch[:-1]
    base = SOLFEGE[name[0]]
    return base + ("♯" if "#" in name else "")


# ---------------------------------------------------------------------------
# Timing: eighth = (60 / quarterBpm) / 2, with a gentle ritardando in bars 31–32.
# ---------------------------------------------------------------------------
QUARTER_BPM = 92
BASE_EIGHTH = (60.0 / QUARTER_BPM) / 2.0
TOTAL_MEASURES = 32
TOTAL_EIGHTHS = TOTAL_MEASURES * 6
RIT_START = 180  # start of bar 31
RIT_END = 192
RIT_FACTOR_END = 0.70


def tempo_factor_at(e):
    """Slower tempo factor for the last two bars (smoothstep from 1 to 0.70)."""
    if e <= RIT_START:
        return 1.0
    if e >= RIT_END:
        return RIT_FACTOR_END
    u = (e - RIT_START) / (RIT_END - RIT_START)
    s = u * u * (3 - 2 * u)
    return 1.0 - (1.0 - RIT_FACTOR_END) * s


eighth_durations = []
for e in range(TOTAL_EIGHTHS):
    # midpoint integration for smooth ritardando
    f = tempo_factor_at(e + 0.5)
    eighth_durations.append(BASE_EIGHTH / f)
cumulative = [0.0]
for d in eighth_durations:
    cumulative.append(cumulative[-1] + d)
TOTAL_SECONDS = cumulative[-1]

# ---------------------------------------------------------------------------
# Build events
# ---------------------------------------------------------------------------
events = []
measures = []
pedal = []


def velocity_for(section, measure, pos, voice, pitch, dur):
    if section == "A":
        rh_base, lh_base = 0.66, 0.42
    elif section == "B":
        # bars 9–16: crescendo from mp to mf
        u = (measure - 9) / 7.0
        rh_base, lh_base = 0.67 + 0.13 * u, 0.42 + 0.10 * u
    elif section == "A2":
        rh_base, lh_base = 0.69, 0.44
    else:  # Coda
        u = (measure - 25) / 7.0
        rh_base, lh_base = 0.65 - 0.17 * u, 0.42 - 0.11 * u
    if voice == "RH":
        v = rh_base + (0.04 if pos == 0 else 0.0)
        # lift high notes very slightly, keep the shape gentle
        v += max(0.0, min(0.03, (midi_of(pitch) - 74) / 30.0 * 0.03))
        if measure == 32 and pos >= 3:
            v -= 0.05
        return round(max(0.28, min(0.84, v)), 3)
    else:
        v = lh_base + (0.035 if pos == 0 else 0.0) - (0.012 if pos % 3 == 2 else 0.0)
        return round(max(0.22, min(0.58, v)), 3)


for m in range(1, TOTAL_MEASURES + 1):
    start = (m - 1) * 6
    section = SECTION_BY_MEASURE[m]
    chords = [{"chord": c, "startEighth": start + a, "durationEighths": b - a} for c, a, b in CHORDS[m]]
    for c in chords:
        pedal.append({"startEighth": c["startEighth"], "endEighth": c["startEighth"] + c["durationEighths"], "chord": c["chord"]})

    # right hand
    pos = 0
    for idx, (pitch, dur) in enumerate(RH[m]):
        assert pos + dur <= 6, f"RH overflow in bar {m}"
        vel = velocity_for(section, m, pos, "RH", pitch, dur)
        events.append({
            "id": f"m{m:02d}-rh-{idx}",
            "measure": m,
            "voice": "RH",
            "pitch": pitch,
            "midi": midi_of(pitch),
            "localEighth": pos,
            "startEighth": start + pos,
            "durationEighths": dur,
            "velocity": vel,
            "section": section,
            "solfege": solfege_of(pitch),
        })
        pos += dur
    assert pos == 6, f"RH bar {m} sums to {pos}, expected 6"

    # left hand
    lh_notes = []
    if m in LH_SPLIT:
        local_i = 0
        for seg in LH_SPLIT[m]:
            for n in seg:
                lh_notes.append((n, local_i))
                local_i += 1
    else:
        lh_notes = [(n, i) for i, n in enumerate(LH_PATTERNS[CHORDS[m][0][0]])]
    assert len(lh_notes) == 6, f"LH bar {m} has {len(lh_notes)} notes"
    for idx, (pitch, local) in enumerate(lh_notes):
        vel = velocity_for(section, m, local, "LH", pitch, 1)
        events.append({
            "id": f"m{m:02d}-lh-{idx}",
            "measure": m,
            "voice": "LH",
            "pitch": pitch,
            "midi": midi_of(pitch),
            "localEighth": local,
            "startEighth": start + local,
            "durationEighths": 1,
            "velocity": vel,
            "section": section,
            "solfege": solfege_of(pitch),
        })

    measures.append({
        "number": m,
        "section": section,
        "startEighth": start,
        "chords": chords,
    })

events.sort(key=lambda e: (e["startEighth"], 0 if e["voice"] == "RH" else 1, e["pitch"]))

# sanity: all pitches within range of samples, every event within 0..192
for e in events:
    assert 0 <= e["startEighth"] < TOTAL_EIGHTHS
    assert e["startEighth"] + e["durationEighths"] <= TOTAL_EIGHTHS
    assert 36 <= e["midi"] <= 88, e

SCORE = {
    "meta": {
        "title": "A Ribbon of Winterlight",
        "titleZh": "冬日微光",
        "subtitle": "An Original Christmas Piano Waltz, Written in Notes and Woven in Paper.",
        "workTitle": "The Winter Ribbon",
        "workTitleZh": "冬日谱带",
        "key": "G Major",
        "keyZh": "G 大调",
        "timeSignature": [6, 8],
        "quarterBpm": QUARTER_BPM,
        "measures": TOTAL_MEASURES,
        "totalEighths": TOTAL_EIGHTHS,
        "baseEighthSeconds": round(BASE_EIGHTH, 6),
        "totalSeconds": round(TOTAL_SECONDS, 4),
        "tailFadeSeconds": 1.4,
        "structure": "A – B – A′ – Coda",
        "ritardando": {"fromEighth": RIT_START, "toEighth": RIT_END, "factorAtEnd": RIT_FACTOR_END},
        "tempoText": "♩ = 92",
    },
    "sections": SECTIONS,
    "measures": measures,
    "pedalSegments": pedal,
    "events": events,
    "eighthCumulativeTimes": [round(t, 6) for t in cumulative],
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    f.write("/* Original score for The Winter Ribbon — generated by tools/build_winter_ribbon_score.py */\n")
    f.write("window.WINTER_RIBBON_SCORE = ")
    json.dump(SCORE, f, ensure_ascii=False, indent=2)
    f.write(";\n")

print(f"wrote {OUT}")
print(f"measures={TOTAL_MEASURES} events={len(events)} (RH={sum(1 for e in events if e['voice']=='RH')}, LH={sum(1 for e in events if e['voice']=='LH')})")
print(f"totalEighths={TOTAL_EIGHTHS} totalSeconds={TOTAL_SECONDS:.2f} (ritardando from bar 31)")
print("midi range:", min(e["midi"] for e in events), max(e["midi"] for e in events))
