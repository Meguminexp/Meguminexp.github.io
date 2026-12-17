#!/usr/bin/env python3
"""Build original Christmas cue scores for chapters 01-05 of The Tree of Us.

Each chapter gets a short, original, looping Christmas piece written for this
project. Chapter 06 (The Winter Ribbon — "A Ribbon of Winterlight") is the
grand main theme and keeps its own detailed score in assets/winter-ribbon/.

Output: assets/tree-of-us/music/tou-carols-score.js
Global: window.TOU_CAROLS_SCORE = { meta, order, cues: { canopy, cabinet, wishes, tea, letter } }
Run: python3 tools/build_tree_carols.py
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "tree-of-us", "music", "tou-carols-score.js")

PITCH_CLASS = {
    "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5,
    "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11,
}
SOLFEGE = {"C": "Do", "D": "Re", "E": "Mi", "F": "Fa", "G": "Sol", "A": "La", "B": "Si"}


def midi_of(pitch):
    name = pitch[:-1]
    octave = int(pitch[-1])
    return 12 * (octave + 1) + PITCH_CLASS[name]


def solfege_of(pitch):
    name = pitch[:-1]
    base = SOLFEGE[name[0]]
    return base + ("♯" if "#" in name and not name.endswith("b") else "")


def parse_bar(bar_list, expected_units, where):
    """Expand a compact bar definition into [(pitch_or_None, duration_units), ...]."""
    out = []
    total = 0
    for item in bar_list:
        if isinstance(item, str):
            out.append((item, 1))
            total += 1
        else:
            pitch, dur = item
            out.append((pitch, dur))
            total += dur
    assert total == expected_units, f"{where}: bar sums to {total}, expected {expected_units}"
    return out


def make_timeline(total_units, eighth_seconds, rit_from=None, rit_factor_end=1.0, rit_units=12):
    """Cumulative seconds at each eighth-note boundary, with optional gentle ritardando."""
    durations = []
    for e in range(total_units):
        factor = 1.0
        if rit_from is not None and e >= rit_from:
            if rit_from >= total_units:
                factor = 1.0
            else:
                u = min(1.0, (e + 0.5 - rit_from) / max(1, total_units - rit_from))
                smooth = u * u * (3 - 2 * u)
                factor = 1.0 - (1.0 - rit_factor_end) * smooth
        durations.append(eighth_seconds / factor)
    cum = [0.0]
    for d in durations:
        cum.append(cum[-1] + d)
    return cum


def find_chord(chord_segments, local_unit):
    for seg in chord_segments:
        if seg["startEighth"] <= local_unit < seg["startEighth"] + seg["durationEighths"]:
            return seg["chord"]
    return chord_segments[-1]["chord"]


def norm_chords(bar_specs):
    """Normalize per-bar chord specs to list of chord-segment lists."""
    out = []
    for spec in bar_specs:
        if isinstance(spec, str):
            out.append([{"chord": spec, "startEighth": 0, "durationEighths": None}])
        else:
            out.append([{"chord": c, "startEighth": a, "durationEighths": b - a} for c, a, b in spec])
    return out


class CueBuilder:
    def __init__(self, key, meta, bar_units, chords, melody, lh, eighth_seconds, total_bars,
                 rit_from_bar=None, rit_factor=1.0):
        self.key = key
        self.meta = dict(meta)
        self.bar_units = bar_units
        self.total_bars = total_bars
        self.total_units = bar_units * total_bars
        self.eighth_seconds = eighth_seconds
        self.chords_raw = norm_chords(chords)
        assert len(melody) == total_bars and len(lh) == total_bars and len(self.chords_raw) == total_bars
        self.melody = []
        self.lh = []
        for i in range(total_bars):
            m = parse_bar(melody[i], bar_units, f"{key} melody bar {i + 1}")
            l = parse_bar(lh[i], bar_units, f"{key} lh bar {i + 1}")
            self.melody.append(m)
            self.lh.append(l)
        self.chords = []
        for i in range(total_bars):
            segs = self.chords_raw[i]
            for seg in segs:
                if seg["durationEighths"] is None:
                    seg["durationEighths"] = bar_units
            pos = 0
            for seg in segs:
                assert seg["startEighth"] == pos, f"{key} chords bar {i + 1} not contiguous"
                pos += seg["durationEighths"]
            assert pos == bar_units, f"{key} chords bar {i + 1} sums to {pos}, expected {bar_units}"
            self.chords.append(segs)
        self.rit_from = (rit_from_bar - 1) * bar_units if rit_from_bar else None
        self.timeline = make_timeline(self.total_units, eighth_seconds, self.rit_from, rit_factor)
        self.events = []
        self.meta["totalEighths"] = self.total_units
        self.meta["totalSeconds"] = round(self.timeline[-1], 4)
        self.meta["bpm"] = self.meta.get("bpm")
        self.meta["eighthSeconds"] = round(eighth_seconds, 6)

    def add(self, start_unit, dur_units, inst, midi, vel, voice, bar, beat, pitch=None):
        start = self.timeline[start_unit]
        dur = self.timeline[min(self.total_units, start_unit + dur_units)] - start
        ev = {
            "t": round(start, 4),
            "d": round(max(0.05, dur), 4),
            "inst": inst,
            "midi": int(midi) if midi is not None else None,
            "vel": round(vel, 3),
            "voice": voice,
            "bar": bar,
            "beat": beat,
        }
        if pitch:
            ev["pitch"] = pitch
        assert 0 <= start_unit < self.total_units
        self.events.append(ev)

    def add_piano(self, rh_vel=0.64, lh_vel=0.40):
        for b in range(self.total_bars):
            bar_start = b * self.bar_units
            # right hand melody
            pos = 0
            for idx, (pitch, dur) in enumerate(self.melody[b]):
                assert pitch is not None, f"{self.key} bar {b + 1} melody has a rest; not supported"
                vel = rh_vel + (0.035 if pos == 0 else 0.0) - (0.02 if idx == len(self.melody[b]) - 1 else 0.0)
                if b >= self.total_bars - 2:
                    vel -= 0.035
                self.add(bar_start + pos, dur, "piano", midi_of(pitch), vel, "RH", b + 1, pos, pitch)
                pos += dur
            # left hand accompaniment
            pos = 0
            for idx, (pitch, dur) in enumerate(self.lh[b]):
                assert pitch is not None
                vel = lh_vel + (0.025 if pos == 0 else 0.0) - (0.015 if idx % 2 == 1 else 0.0)
                if b >= self.total_bars - 2:
                    vel -= 0.02
                self.add(bar_start + pos, dur, "piano", midi_of(pitch), vel, "LH", b + 1, pos, pitch)
                pos += dur

    def add_bells_arpeggio(self, high_map, units, vel=0.24, pick_offset=0):
        for b in range(self.total_bars):
            bar_start = b * self.bar_units
            for j, unit in enumerate(units):
                chord = find_chord(self.chords[b], unit)
                tones = high_map[chord]
                pitch = tones[(b + j + pick_offset) % len(tones)]
                v = vel * (0.90 if j else 1.0)
                self.add(bar_start + unit, 2, "bell", midi_of(pitch), v, "BELL", b + 1, unit, pitch)

    def add_bells_double(self, units=(0,), vel=0.18):
        """Double the melody note sounding at selected units with a music-box bell."""
        for b in range(self.total_bars):
            bar_start = b * self.bar_units
            pos = 0
            starts = {}
            for pitch, dur in self.melody[b]:
                starts[pos] = pitch
                pos += dur
            for unit in units:
                if unit not in starts:
                    continue
                pitch = starts[unit]
                midi = midi_of(pitch)
                bell_midi = midi + 12 if midi <= 74 else midi
                self.add(bar_start + unit, 2, "bell", bell_midi, vel, "BELL", b + 1, unit, pitch)

    def add_pad(self, pad_map, vel=0.48):
        for b in range(self.total_bars):
            bar_start = b * self.bar_units
            for seg in self.chords[b]:
                chord = seg["chord"]
                for pitch in pad_map[chord]:
                    self.add(bar_start + seg["startEighth"], seg["durationEighths"], "pad",
                             midi_of(pitch), vel, "PAD", b + 1, seg["startEighth"], pitch)

    def add_sleigh(self, bars=None, units=(1, 3), vel=0.09, spacing=0.0):
        if bars is None:
            bars = range(1, self.total_bars + 1)
        for b in bars:
            bar_start = (b - 1) * self.bar_units
            for j, unit in enumerate(units):
                t = self.timeline[bar_start + unit]
                self.events.append({
                    "t": round(t, 4), "d": 0.42, "inst": "sleigh", "midi": None,
                    "vel": round(vel * (1.0 if j == 0 else 0.82), 3),
                    "voice": "SLEIGH", "bar": b, "beat": unit,
                })

    def finish(self, sections, loop_gap=0.9, style="", description=""):
        self.events.sort(key=lambda e: (e["t"], {"piano": 0, "pad": 1, "bell": 2, "sleigh": 3}[e["inst"]]))
        # global sanity: pitches in sample playable range 36..88 for pitched voices
        for e in self.events:
            if e["inst"] != "sleigh":
                assert 36 <= e["midi"] <= 88, f"{self.key} pitch out of range: {e}"
        cue = {
            "key": self.key,
            "chapter": self.meta["chapter"],
            "chapterTitle": self.meta["chapterTitle"],
            "title": self.meta["title"],
            "titleZh": self.meta["titleZh"],
            "style": style,
            "keySignature": self.meta["keySignature"],
            "meter": self.meta["meter"],
            "bpm": self.meta["bpm"],
            "tempoText": self.meta["tempoText"],
            "measures": self.total_bars,
            "totalEighths": self.total_units,
            "totalSeconds": self.meta["totalSeconds"],
            "loopGapSeconds": loop_gap,
            "loop": True,
            "sections": sections,
            "description": description,
            "events": self.events,
        }
        counts = {}
        for e in self.events:
            counts[e["inst"]] = counts.get(e["inst"], 0) + 1
        cue["eventCounts"] = counts
        return cue


# ===========================================================================
# 01 — The Memory Canopy: "Snowglobe Waltz"
#     G major · 3/4 · ♩ = 96 · 16 bars · nostalgic music-box waltz
# ===========================================================================
def build_canopy():
    melody = [
        [("D5", 2), ("B4", 1), ("D5", 1), ("G5", 2)],
        [("E5", 2), ("B4", 1), ("E5", 1), ("G5", 2)],
        [("E5", 2), ("C5", 1), ("E5", 1), ("A5", 2)],
        [("F#5", 2), ("D5", 1), ("C5", 1), ("A4", 2)],
        [("B4", 2), ("D5", 1), ("G5", 1), ("B5", 2)],
        [("A5", 2), ("G5", 1), ("E5", 1), ("B4", 2)],
        [("C5", 2), ("E5", 1), ("A5", 1), ("F#5", 2)],
        [("G5", 1), ("D5", 1), ("B4", 1), ("G4", 3)],
        [("E5", 2), ("G5", 1), ("C6", 1), ("B5", 2)],
        [("D5", 2), ("G5", 1), ("B5", 1), ("A5", 2)],
        [("C5", 2), ("E5", 1), ("A5", 1), ("G5", 2)],
        [("A5", 2), ("F#5", 1), ("D5", 1), ("C5", 2)],
        [("B4", 2), ("E5", 1), ("G5", 1), ("B5", 2)],
        [("A5", 2), ("E5", 1), ("G5", 1), ("E5", 2)],
        [("D5", 2), ("F#5", 1), ("A5", 1), ("C6", 2)],
        [("B5", 1), ("A5", 1), ("G5", 2), ("D5", 1), ("G4", 1)],
    ]
    chords = [
        "G", "Em", "C", "D7", "G", "Em", [("Am7", 0, 3), ("D7", 3, 6)], "G",
        "C", "G/B", "Am7", "D7", "Em", "C", "D7", "G",
    ]
    lh_patterns = {
        "G": ["G2", "D3", "G3", "B3", "D4", "B3"],
        "Em": ["E2", "B2", "E3", "G3", "B3", "G3"],
        "C": ["C3", "G3", "C4", "E4", "G4", "E4"],
        "D7": ["D2", "A2", "D3", "F#3", "A3", "C4"],
        "Am7": ["A2", "E3", "A3", "C4", "E4", "C4"],
        "G/B": ["B2", "D3", "G3", "B3", "D4", "B3"],
    }
    lh = []
    for c in chords:
        if isinstance(c, str):
            lh.append(list(lh_patterns[c]))
        else:
            # split bar 7: Am7 for the first three eighths, D7 for the last three
            lh.append(["A2", "E3", "A3", "D3", "F#3", "C4"])
    high = {
        "G": ["D5", "G5", "B5"], "Em": ["E5", "G5", "B5"], "C": ["E5", "G5", "C6"],
        "D7": ["D5", "F#5", "A5"], "Am7": ["A5", "C6", "E5"], "G/B": ["D5", "G5", "B5"],
    }
    eighth = 30.0 / 96.0
    cb = CueBuilder("canopy", {
        "chapter": "01", "chapterTitle": "The Memory Canopy", "title": "Snowglobe Waltz",
        "titleZh": "水晶球圆舞曲", "keySignature": "G major", "meter": "3/4", "bpm": 96, "tempoText": "♩ = 96",
    }, 6, chords, melody, lh, eighth, 16, rit_from_bar=15, rit_factor=0.86)
    cb.add_piano(rh_vel=0.63, lh_vel=0.38)
    cb.add_bells_arpeggio(high, units=(0, 3), vel=0.25)
    cb.add_sleigh(units=(2, 4), vel=0.075)
    return cb.finish(
        sections=[{"label": "A", "startBar": 1, "endBar": 8}, {"label": "B", "startBar": 9, "endBar": 16}],
        loop_gap=0.9, style="Nostalgic music-box waltz · celesta sparkles",
        description="A lilting 3/4 snowglobe waltz in G major with music-box bells and a faint sleigh shimmer.")


# ===========================================================================
# 02 — The Keepsake Cabinet: "The Brass Nutcracker"
#     D major · 2/4 · ♩ = 112 · 24 bars · toy-soldier march
# ===========================================================================
def build_cabinet():
    melody = [
        ["A4", "F#4", "A4", "D5"], [("F#5", 1), ("E5", 1), ("D5", 2)],
        ["B4", "G4", "B4", "D5"], [("C#5", 1), ("A4", 1), ("F#4", 2)],
        [("B4", 1), ("D5", 1), ("F#5", 2)], [("E5", 1), ("D5", 1), ("B4", 2)],
        ["A4", "C#5", "E5", "G5"], [("F#5", 1), ("D5", 1), ("A4", 2)],
        ["A4", "F#4", "A4", "D5"], ["F#5", "A5", "B5", "A5"],
        ["B5", "A5", "G5", "D5"], [("C#5", 1), ("D5", 1), ("A4", 2)],
        ["F#5", "E5", "D5", "B4"], [("G5", 1), ("F#5", 1), ("E5", 2)],
        ["C#5", "E5", "G5", "A5"], [("D5", 1), ("A4", 1), ("D5", 2)],
        ["F#5", "D5", "B4", "D5"], [("F#5", 1), ("E5", 1), ("D5", 2)],
        ["B4", "D5", "G5", "B5"], [("A5", 1), ("G5", 1), ("E5", 2)],
        ["E5", "C#5", "E5", "G5"], ["G5", "F#5", "E5", "C#5"],
        ["D5", "F#5", "A5", "F#5"], [("E5", 1), ("C#5", 1), ("D5", 2)],
    ]
    chords = [
        "D", "D", "G", "D/A", "Bm", "G", "A7", "D",
        "D", "D", "G", "D/A", "Bm", "Em", "A7", "D",
        "Bm", "Bm", "G", "Em", "A7", "A7", "D", "D",
    ]
    lh_patterns = {
        "D": ["D2", "A2", "D3", "F#3"],
        "G": ["G2", "D3", "G3", "B3"],
        "D/A": ["A2", "D3", "F#3", "A3"],
        "Bm": ["B2", "F#3", "B3", "D4"],
        "A7": ["A2", "E3", "G3", "C#4"],
        "Em": ["E2", "B2", "E3", "G3"],
    }
    lh = [list(lh_patterns[c]) for c in chords]
    eighth = 30.0 / 112.0
    cb = CueBuilder("cabinet", {
        "chapter": "02", "chapterTitle": "The Keepsake Cabinet", "title": "The Brass Nutcracker",
        "titleZh": "黄铜胡桃夹子", "keySignature": "D major", "meter": "2/4", "bpm": 112, "tempoText": "♩ = 112",
    }, 4, chords, melody, lh, eighth, 24, rit_from_bar=23, rit_factor=0.86)
    cb.add_piano(rh_vel=0.68, lh_vel=0.40)
    cb.add_bells_double(units=(0, 2), vel=0.17)
    cb.add_sleigh(units=(1, 3), vel=0.085)
    return cb.finish(
        sections=[{"label": "A", "startBar": 1, "endBar": 8}, {"label": "A′", "startBar": 9, "endBar": 16},
                  {"label": "B", "startBar": 17, "endBar": 24}],
        loop_gap=0.8, style="Crisp toy-soldier march · clockwork bells · sleigh jingle",
        description="A bright 2/4 nutcracker march in D major with a toy-drum lilt and music-box doubling.")


# ===========================================================================
# 03 — The Wish Ribbons: "Ribbons of Starlight"
#     D major · 6/8 · ♩ = 84 · 16 bars · starry wish-ballad
# ===========================================================================
def build_wishes():
    melody = [
        [("A4", 1), ("D5", 1), ("F#5", 2), ("A5", 1), ("F#5", 1)],
        [("E5", 1), ("C#5", 1), ("E5", 2), ("A5", 1), ("E5", 1)],
        [("D5", 1), ("F#5", 1), ("B5", 2), ("A5", 1), ("F#5", 1)],
        [("B4", 1), ("D5", 1), ("G5", 2), ("B5", 1), ("A5", 1)],
        [("F#5", 1), ("A5", 1), ("D6", 2), ("A5", 1), ("F#5", 1)],
        [("G5", 1), ("E5", 1), ("B4", 2), ("E5", 1), ("G5", 1)],
        [("E5", 1), ("G5", 1), ("A5", 2), ("G5", 1), ("E5", 1)],
        [("F#5", 1), ("D5", 1), ("A4", 2), ("D5", 2)],
        [("B4", 1), ("D5", 1), ("G5", 2), ("B5", 1), ("A5", 1)],
        [("C#5", 1), ("E5", 1), ("A5", 2), ("C#6", 1), ("A5", 1)],
        [("D5", 1), ("F#5", 1), ("B5", 2), ("A5", 1), ("F#5", 1)],
        [("C#5", 1), ("F#5", 1), ("A5", 2), ("C#6", 1), ("A5", 1)],
        [("B4", 1), ("E5", 1), ("G5", 2), ("B5", 1), ("G5", 1)],
        [("E5", 1), ("G5", 1), ("B5", 2), ("A5", 1), ("G5", 1)],
        [("F#5", 1), ("E5", 1), ("D5", 2), ("C#5", 1), ("E5", 1)],
        [("A5", 1), ("F#5", 1), ("D5", 2), ("A4", 2)],
    ]
    chords = [
        "D", "A/C#", "Bm7", "G", "D/F#", "Em7", "A7", "D",
        "G", "A", "Bm", "F#m", "G", "Em7", "A7", "D",
    ]
    lh_patterns = {
        "D": ["D2", "A2", "D3", "F#3", "A3", "F#3"],
        "A/C#": ["C#3", "A3", "E4", "A4", "E4", "C#4"],
        "Bm7": ["B2", "F#3", "B3", "D4", "F#4", "D4"],
        "Bm": ["B2", "F#3", "B3", "D4", "F#4", "D4"],
        "G": ["G2", "D3", "G3", "B3", "D4", "B3"],
        "D/F#": ["F#2", "D3", "A3", "D4", "F#4", "D4"],
        "Em7": ["E2", "B2", "E3", "G3", "B3", "G3"],
        "A7": ["A2", "E3", "A3", "C#4", "E4", "G3"],
        "A": ["A2", "E3", "A3", "C#4", "E4", "C#4"],
        "F#m": ["F#2", "C#3", "F#3", "A3", "C#4", "A3"],
    }
    lh = [list(lh_patterns[c]) for c in chords]
    high = {
        "D": ["F#5", "A5", "D6"], "A/C#": ["E5", "A5", "C#6"], "A": ["E5", "A5", "C#6"],
        "Bm7": ["F#5", "B5", "D6"], "Bm": ["F#5", "B5", "D6"], "G": ["B5", "D6", "G5"],
        "D/F#": ["A5", "D6", "F#5"], "Em7": ["G5", "B5", "E5"], "A7": ["A5", "C#6", "E5"],
        "F#m": ["A5", "C#6", "F#5"],
    }
    eighth = 30.0 / 84.0
    cb = CueBuilder("wishes", {
        "chapter": "03", "chapterTitle": "The Wish Ribbons", "title": "Ribbons of Starlight",
        "titleZh": "星光丝带", "keySignature": "D major", "meter": "6/8", "bpm": 84, "tempoText": "♩ = 84",
    }, 6, chords, melody, lh, eighth, 16, rit_from_bar=15, rit_factor=0.86)
    cb.add_piano(rh_vel=0.64, lh_vel=0.39)
    cb.add_bells_arpeggio(high, units=(1, 4), vel=0.22)
    cb.add_sleigh(bars=[5, 6, 7, 8, 13, 14, 15, 16], units=(3,), vel=0.055)
    return cb.finish(
        sections=[{"label": "A", "startBar": 1, "endBar": 8}, {"label": "B", "startBar": 9, "endBar": 16}],
        loop_gap=1.0, style="Lilting 6/8 wish ballad · cascading celesta",
        description="A hopeful D-major 6/8 carol with flowing broken chords and shimmering bell stars.")


# ===========================================================================
# 04 — The Tea Hearth: "Cinnamon & Snow"
#     F major · 4/4 · ♩ = 92 · 16 bars · warm fireside ballad with pad
# ===========================================================================
def build_tea():
    melody = [
        [("A4", 2), ("C5", 1), ("F5", 1), ("E5", 2), ("C5", 2)],
        [("G4", 2), ("C5", 1), ("E5", 1), ("D5", 2), ("C5", 2)],
        [("A4", 2), ("D5", 1), ("F5", 1), ("E5", 2), ("D5", 2)],
        [("F5", 1), ("E5", 1), ("D5", 2), ("Bb4", 2), ("D5", 2)],
        [("C5", 2), ("A4", 1), ("C5", 1), ("F5", 2), ("E5", 1), ("C5", 1)],
        [("D5", 2), ("F5", 1), ("Bb5", 1), ("A5", 2), ("F5", 2)],
        [("G5", 2), ("E5", 1), ("D5", 1), ("C5", 2), ("Bb4", 1), ("G4", 1)],
        [("A4", 2), ("C5", 1), ("F5", 1), ("A5", 2), ("F5", 2)],
        [("A5", 1), ("F5", 1), ("D5", 2), ("E5", 1), ("F5", 1), ("D5", 2)],
        [("Bb4", 2), ("D5", 1), ("F5", 1), ("G5", 2), ("F5", 2)],
        [("G4", 2), ("Bb4", 1), ("D5", 1), ("F5", 2), ("D5", 2)],
        [("E5", 2), ("D5", 1), ("C5", 1), ("G4", 2), ("E5", 2)],
        [("C5", 2), ("F5", 1), ("A5", 1), ("G5", 2), ("F5", 2)],
        [("D5", 1), ("F5", 1), ("Bb5", 2), ("A5", 2), ("F5", 2)],
        [("F5", 2), ("E5", 2), ("D5", 2), ("C5", 2)],
        [("C5", 2), ("A4", 2), ("F4", 2), ("A4", 1), ("C5", 1)],
    ]
    chords = [
        "F", "C/E", "Dm7", "Bb", "F/A", "Bb", [("C7sus4", 0, 4), ("C7", 4, 8)], "F",
        "Dm7", "Bb", "Gm7", "C7", "F/A", "Bb", [("C7sus4", 0, 4), ("C7", 4, 8)], "F",
    ]
    lh8 = {
        "F": ["F2", "C3", "F3", "A3", "C4", "A3", "F3", "C3"],
        "C/E": ["E2", "C3", "E3", "G3", "C4", "G3", "E3", "C3"],
        "Dm7": ["D2", "A2", "D3", "F3", "A3", "F3", "D3", "A2"],
        "Bb": ["Bb2", "F3", "Bb3", "D4", "F4", "D4", "Bb3", "F3"],
        "F/A": ["A2", "C3", "F3", "A3", "C4", "A3", "F3", "C3"],
        "Gm7": ["G2", "D3", "G3", "Bb3", "D4", "Bb3", "G3", "D3"],
        "C7": ["C3", "G3", "C4", "E4", "G4", "E4", "C4", "G3"],
    }
    lh = []
    for c in chords:
        if isinstance(c, str):
            lh.append(list(lh8[c]))
        else:
            lh.append(["C3", "G3", "C4", "F4", "C3", "G3", "C4", "E4"])
    pad = {
        "F": ["F3", "A3", "C4", "E4"],
        "C/E": ["E3", "G3", "C4", "E4"],
        "Dm7": ["D3", "F3", "A3", "C4"],
        "Bb": ["Bb2", "D3", "F3", "Bb3"],
        "F/A": ["A2", "C3", "F3", "A3"],
        "Gm7": ["G2", "Bb2", "D3", "F3"],
        "C7sus4": ["C3", "G3", "Bb3", "F4"],
        "C7": ["C3", "E3", "G3", "Bb3"],
    }
    eighth = 30.0 / 92.0
    cb = CueBuilder("tea", {
        "chapter": "04", "chapterTitle": "The Tea Hearth", "title": "Cinnamon & Snow",
        "titleZh": "肉桂与雪", "keySignature": "F major", "meter": "4/4", "bpm": 92, "tempoText": "♩ = 92",
    }, 8, chords, melody, lh, eighth, 16, rit_from_bar=15, rit_factor=0.90)
    cb.add_piano(rh_vel=0.60, lh_vel=0.37)
    cb.add_pad(pad, vel=0.46)
    return cb.finish(
        sections=[{"label": "A", "startBar": 1, "endBar": 8}, {"label": "B", "startBar": 9, "endBar": 16}],
        loop_gap=1.1, style="Cozy fireside ballad · warm sustained pad",
        description="A gentle F-major 4/4 fireside tune with soft syncopation and a warm pad glow.")


# ===========================================================================
# 05 — The Letter Nook: "A Letter by Candlelight"
#     E minor · 4/4 · ♩ = 72 · 12 bars · intimate candlelit lullaby
# ===========================================================================
def build_letter():
    melody = [
        [("B4", 2), ("E5", 1), ("D5", 1), ("B4", 2), ("G4", 2)],
        [("C5", 2), ("E5", 1), ("G5", 1), ("E5", 2), ("C5", 2)],
        [("D5", 2), ("G5", 1), ("F#5", 1), ("D5", 2), ("B4", 2)],
        [("A4", 2), ("D5", 1), ("F#5", 1), ("E5", 2), ("D5", 2)],
        [("C5", 2), ("E5", 1), ("A5", 1), ("G5", 2), ("E5", 2)],
        [("B4", 2), ("D#5", 1), ("F#5", 1), ("E5", 2), ("B4", 2)],
        [("G5", 2), ("E5", 1), ("B4", 1), ("E5", 2), ("G5", 2)],
        [("E5", 2), ("G5", 1), ("B5", 1), ("A5", 2), ("G5", 2)],
        [("A5", 2), ("E5", 1), ("C5", 1), ("E5", 2), ("A4", 2)],
        [("B4", 2), ("D5", 1), ("F#5", 1), ("D5", 2), ("B4", 2)],
        [("E5", 2), ("G5", 2), ("D#5", 2), ("F#5", 2)],
        [("E5", 2), ("B4", 2), ("G4", 2), ("E4", 2)],
    ]
    chords = [
        "Em", "Cmaj7", "G", "D", "Am7", "B7", "Em", "Cmaj7", "Am", "Bm",
        [("Cmaj7", 0, 4), ("B7", 4, 8)], "Em",
    ]
    lh8 = {
        "Em": ["E2", "B2", "E3", "G3", "B3", "G3", "E3", "B2"],
        "Cmaj7": ["C2", "G2", "C3", "E3", "G3", "E3", "C3", "G2"],
        "G": ["G2", "D3", "G3", "B3", "D4", "B3", "G3", "D3"],
        "D": ["D2", "A2", "D3", "F#3", "A3", "F#3", "D3", "A2"],
        "Am7": ["A2", "E3", "A3", "C4", "E4", "C4", "A3", "E3"],
        "B7": ["B2", "F#3", "B3", "D#4", "F#4", "D#4", "B3", "F#3"],
        "Am": ["A2", "E3", "A3", "C4", "E4", "C4", "A3", "E3"],
        "Bm": ["B2", "F#3", "B3", "D4", "F#4", "D4", "B3", "F#3"],
    }
    lh = []
    for c in chords:
        if isinstance(c, str):
            lh.append(list(lh8[c]))
        else:
            lh.append(["C2", "G2", "C3", "E3", "B2", "F#3", "B3", "D#4"])
    high = {
        "Em": ["B4", "E5", "G5"], "Cmaj7": ["E5", "G5", "B5"], "G": ["B4", "D5", "G5"],
        "D": ["A4", "D5", "F#5"], "Am7": ["E5", "A5", "C5"], "B7": ["B4", "D#5", "F#5"],
        "Am": ["E5", "A5", "C5"], "Bm": ["B4", "D5", "F#5"],
    }
    eighth = 30.0 / 72.0
    cb = CueBuilder("letter", {
        "chapter": "05", "chapterTitle": "The Letter Nook", "title": "A Letter by Candlelight",
        "titleZh": "烛光来信", "keySignature": "E minor", "meter": "4/4", "bpm": 72, "tempoText": "♩ = 72",
    }, 8, chords, melody, lh, eighth, 12, rit_from_bar=11, rit_factor=0.86)
    cb.add_piano(rh_vel=0.56, lh_vel=0.34)
    # sparse candlelight bell glints at the end of each phrase
    for b in range(12):
        bar_start = b * 8
        if b in (1, 3, 5, 7, 9, 11):
            chord = find_chord(cb.chords[b], 4)
            tone = high[chord][b % 3]
            cb.add(bar_start + 4, 2, "bell", midi_of(tone), 0.15, "BELL", b + 1, 4, tone)
        if b in (4, 8):
            chord = find_chord(cb.chords[b], 0)
            tone = high[chord][0]
            cb.add(bar_start, 2, "bell", midi_of(tone), 0.11, "BELL", b + 1, 0, tone)
    return cb.finish(
        sections=[{"label": "A", "startBar": 1, "endBar": 6}, {"label": "B", "startBar": 7, "endBar": 12}],
        loop_gap=1.2, style="Intimate candlelit lullaby · solo piano with distant bell glints",
        description="A slow E-minor 4/4 nocturne with rolling left-hand arpeggios and fragile music-box echoes.")


def main():
    builders = [
        ("canopy", build_canopy), ("cabinet", build_cabinet), ("wishes", build_wishes),
        ("tea", build_tea), ("letter", build_letter),
    ]
    cues = {}
    order = []
    for key, fn in builders:
        cue = fn()
        cues[key] = cue
        order.append(key)
        # validate: no NaN, chronological, finite
        for ev in cue["events"]:
            assert ev["t"] >= 0 and ev["d"] > 0 and ev["t"] < cue["totalSeconds"] + 0.001, ev
        for a, b in zip(cue["events"], cue["events"][1:]):
            assert a["t"] <= b["t"] + 1e-6, f"{key} events not sorted"
    score = {
        "meta": {
            "collection": "The Tree of Us — Chapter Carols",
            "title": "Five Little Christmas Carols for the Tree",
            "license": "Original compositions written for this project.",
            "mainTheme": {
                "key": "ribbon", "chapter": "06", "chapterTitle": "The Winter Ribbon",
                "title": "A Ribbon of Winterlight", "titleZh": "冬日微光",
                "style": "Grand 6/8 piano waltz · 32 bars · A–B–A′–Coda",
                "note": "Chapter 06 is the grand main theme; its score and paper-roll player live in assets/winter-ribbon/.",
            },
            "motif": "Each carol opens with a rising winter-light gesture and develops it in its own metre, key and colour.",
        },
        "order": order,
        "cues": cues,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* Original chapter carols for The Tree of Us — generated by tools/build_tree_carols.py */\n")
        f.write("window.TOU_CAROLS_SCORE = ")
        json.dump(score, f, ensure_ascii=False, indent=2)
        f.write(";\n")
    print("wrote", OUT)
    for key in order:
        c = cues[key]
        print(f"  {key:8s} | {c['title']:26s} | {c['keySignature']:9s} {c['meter']:4s} ♩={c['bpm']} | "
              f"{c['measures']} bars | {len(c['events'])} events | {c['totalSeconds']:.2f}s | {c['eventCounts']}")


if __name__ == "__main__":
    main()
