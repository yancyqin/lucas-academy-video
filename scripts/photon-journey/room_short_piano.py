"""Render a score-based Chopin piano excerpt for the Photon Journey Short.

Pass the delivery audio directory, the FreePats Upright Piano KW SF2 and the
film duration in seconds. Op. 15 No. 3 ends before religioso. Op. 9 No. 2 uses
the Chopin Institute Humdrum score through measure 24 and requires music21.
"""
from __future__ import annotations

import argparse
from bisect import bisect_right
from collections import defaultdict
from dataclasses import dataclass
import json
import math
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from room_short_cut import LUFS, loudness

RATE = 48_000
PITCHES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
VELOCITY = {"ppp": 39, "pp": 45, "p": 53, "mp": 58, "mf": 64, "f": 73, "ff": 81, "fff": 85}


@dataclass
class Note:
    start: float
    end: float
    pitch: int
    staff: str


def read_score(path: Path):
    with ZipFile(path) as archive:
        score = ET.fromstring(archive.read("score.musicxml"))
    if score.findtext("work/work-number") != "Op. 15, n° 3" or score.findtext("identification/creator") != "Frédéric Chopin":
        raise ValueError("Expected Chopin's Op. 15 No. 3 score")
    notes, ties, pedals, dynamics, accents, wedges = [], {}, [], [(-1.0, VELOCITY["p"])], [], []
    hairpins, absolute = {}, 0.0
    for measure in score.findall("./part/measure"):
        if any("religioso" in (word.text or "").lower() for word in measure.findall("./direction/direction-type/words")):
            return notes, pedals, dynamics, accents, wedges, absolute
        new_divisions = measure.findtext("attributes/divisions")
        if new_divisions:
            divisions = int(new_divisions)
        cursor, last_start, extent = 0.0, 0.0, 0.0
        for event in measure:
            duration = int(event.findtext("duration", "0")) / divisions
            match event.tag:
                case "direction":
                    when = absolute + cursor + int(event.findtext("offset", "0")) / divisions
                    for mark in event.findall("./direction-type/*"):
                        if mark.tag == "pedal":
                            pedals.append((when, mark.get("type")))
                        elif mark.tag == "dynamics":
                            for sign in mark:
                                if sign.tag in VELOCITY:
                                    dynamics.append((when, VELOCITY[sign.tag]))
                                elif sign.tag in {"sf", "sfz", "fz"}:
                                    accents.append(when)
                        elif mark.tag == "wedge":
                            number, direction = mark.get("number", "1"), mark.get("type")
                            if direction == "stop" and number in hairpins:
                                start, delta = hairpins.pop(number)
                                wedges.append((start, when, delta))
                            elif direction in {"crescendo", "diminuendo"}:
                                hairpins[number] = (when, 7 if direction == "crescendo" else -7)
                case "backup":
                    cursor -= duration
                case "forward":
                    cursor += duration
                case "note":
                    chord = event.find("chord") is not None
                    if not chord:
                        last_start = cursor
                        cursor += duration
                    pitch = event.find("pitch")
                    if pitch is not None:
                        start = absolute + last_start
                        if event.find("grace") is not None:
                            start, duration = max(0.0, start - 0.12), 0.12
                        midi = 12 * (int(pitch.findtext("octave")) + 1) + PITCHES[pitch.findtext("step")]
                        midi += int(float(pitch.findtext("alter", "0")))
                        staff = event.findtext("staff", "1")
                        key = (staff, event.findtext("voice", "1"), midi)
                        link = {mark.get("type") for mark in event.findall("tie")}
                        note = ties.pop(key, None) if "stop" in link else None
                        if note is None:
                            note = Note(start, start + duration, midi, staff)
                            notes.append(note)
                        note.end = start + duration
                        if "start" in link:
                            ties[key] = note
            extent = max(extent, cursor)
        absolute += extent
    raise ValueError("The religioso entry was not found")


def op9_controls(source: str, end: float):
    beat = 0.0
    pedals, dynamics, accents, wedges = [], [(-1.0, VELOCITY["p"])], [], []
    hairpin = None
    for row in source.splitlines():
        fields = row.split("\t")
        left = fields[0]
        if left.startswith("="):
            bar = re.match(r"=(\d+)", left)
            if bar and beat != 0.5 + 6 * (int(bar[1]) - 1):
                raise ValueError(f"Unexpected bass timing at bar {bar[1]}: {beat}")
            if beat >= end:
                break
        if left in ("*ped", "*Xped"):
            pedals.append((beat, "start" if left == "*ped" else "stop"))
        if not left or left.startswith(("!", "*", "=")):
            continue
        marking = fields[-1]
        if marking in VELOCITY:
            dynamics.append((beat, VELOCITY[marking]))
        elif marking in ("fz", "sf", "sfz"):
            accents.append(beat)
        elif marking in ("<", ">"):
            hairpin = (beat, 6 if marking == "<" else -6)
        elif marking in ("[", "]") and hairpin:
            start, delta = hairpin
            wedges.append((start, beat, delta))
            hairpin = None
        if left != ".":
            token = left.split()[0]
            duration = re.search(r"(\d+)(?:%(\d+))?(\.*)", token)
            if "q" not in token:
                if not duration:
                    raise ValueError(f"Unknown bass duration: {token}")
                beat += 4 * int(duration[2] or 1) / int(duration[1]) * (2 - 0.5 ** len(duration[3]))
    if beat != end:
        raise ValueError(f"Humdrum and parsed score disagree about the end: {beat} vs {end}")
    return pedals, dynamics, accents, wedges


def read_op9(path: Path):
    from music21 import converter, expressions

    source = path.read_text(encoding="utf-8")
    references = {"!!!COM: Chopin, Fryderyk", "!!!OTL: Nocturne No. 2", "!!!OPS: Op. 9"}
    if not references.issubset(source.splitlines()):
        raise ValueError("Expected the Chopin Institute score of Chopin's Op. 9 No. 2")
    right, left = converter.parse(path, format="humdrum").parts
    end = float(right.measure(25).offset)
    notes = []
    for staff, part in (("1", right), ("2", left)):
        flat = part.flatten()
        key = flat.getElementsByClass("KeySignature").first()
        ties, grace_notes = {}, defaultdict(list)
        for element in flat.notes:
            start = float(element.offset)
            if start >= end:
                break
            if element.duration.isGrace:
                grace_notes[start].append([pitch.midi for pitch in element.pitches])
                continue
            realized = expressions.realizeOrnaments(element, keySig=key)
            total = sum(float(note.quarterLength) for note in realized)
            if not math.isclose(total, float(element.quarterLength), abs_tol=1e-7):
                raise ValueError(f"The ornament at beat {start} changed the score timing")
            for event in realized:
                stop = start + float(event.quarterLength)
                for key_note in event.notes if event.isChord else [event]:
                    midi = key_note.pitch.midi
                    tie = key_note.tie.type if key_note.tie else None
                    note = ties.pop(midi, None) if tie in ("continue", "stop") else None
                    if note is None:
                        note = Note(start, stop, midi, staff)
                        notes.append(note)
                    note.end = stop
                    if tie in ("start", "continue"):
                        ties[midi] = note
                start = stop
        for onset, group in grace_notes.items():
            step = min(0.115, 0.42 / len(group))
            start = onset - step * len(group)
            for chord in group:
                notes.extend(Note(start, start + step, pitch, staff) for pitch in chord)
                start += step
    return notes, *op9_controls(source, end), end


def performance(score: Path, seconds: float, piece: str = "op15-3") -> dict:
    reader = read_op9 if piece == "op9-2" else read_score
    notes, pedals, dynamics, accents, wedges, end = reader(score)
    count = round(RATE * seconds)
    seconds_per_beat = (seconds - 3.0) / end

    def sample(beat: float) -> int:
        rubato = 0.095 * math.sin(2 * math.pi * beat / 12) + 0.025 * math.sin(2 * math.pi * beat / 3)
        return min(count - 1, max(0, round(RATE * (0.075 + (beat + rubato) * seconds_per_beat))))

    events = []

    def add(at: int, command: str, note: int = 0, velocity: int = 0):
        events.append({"sample": at, "command": command, "note": note, "velocity": velocity})

    dynamics.sort()
    times = [beat for beat, _ in dynamics]
    pitches = defaultdict(dict)
    for note in notes:
        if note.start >= end or note.end <= note.start:
            continue
        velocity = dynamics[bisect_right(times, note.start) - 1][1]
        velocity += sum(delta * (note.start - start) / (stop - start)
                        for start, stop, delta in wedges if start <= note.start < stop)
        velocity += 5 if any(0 <= note.start - accent < 0.4 for accent in accents) else 0
        velocity += (3 if note.staff == "1" else -8) + 2 * math.cos(note.start * math.pi / 6)
        start = sample(note.start)
        stop = sample(min(end, note.end))
        prior_stop, prior_velocity = pitches[note.pitch].get(start, (0, 0))
        pitches[note.pitch][start] = (max(prior_stop, stop), max(prior_velocity, round(velocity)))

    for pitch, attacks in pitches.items():
        starts = sorted(attacks)
        for index, start in enumerate(starts):
            stop, velocity = attacks[start]
            if index + 1 < len(starts):
                stop = min(stop, starts[index + 1] - 1)
            if stop > start:
                add(start, "on", pitch, min(92, max(28, velocity)))
                add(stop, "off", pitch)

    for when, action in pedals:
        if 0 <= when < end and action in {"start", "stop", "change"}:
            if action in {"stop", "change"}:
                add(sample(when), "pedal")
            if action in {"start", "change"}:
                add(min(count - 1, sample(when) + 120), "pedal", velocity=127)
    last_note = max(event["sample"] for event in events if event["command"] == "on")
    if count - last_note > 8 * RATE:
        raise ValueError("The excerpt ends with more than eight seconds after the last attack")
    add(sample(end), "pedal")
    order = {"off": 0, "pedal": 1, "on": 2}
    return {"sampleRate": RATE, "frameCount": count,
            "events": sorted(events, key=lambda event: (event["sample"], order[event["command"]], event["velocity"]))}


def level_music(raw: Path, piano: Path, seconds: float) -> None:
    gain = LUFS - loudness(raw)[0]
    for _ in range(3):
        filters = (f"afade=t=in:d=0.06,afade=t=out:st={seconds - 3.0:.3f}:d=3,volume={gain:.3f}dB,"
                   "aresample=192000,alimiter=limit=0.82:attack=1:release=60:level=false:latency=true,aresample=48000")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", filters, "-c:a", "pcm_s24le", str(piano)], check=True)
        integrated, peak = loudness(piano)
        if abs(integrated - LUFS) <= 0.2:
            break
        gain += LUFS - integrated
    print(f"{piano}: {integrated:.1f} LUFS, {peak:.1f} dBTP")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", type=Path)
    parser.add_argument("soundfont", type=Path)
    parser.add_argument("seconds", type=float)
    parser.add_argument("--piece", choices=("op15-3", "op9-2"), default="op15-3")
    args = parser.parse_args()
    score = args.audio / ("chopin-op9-2.krn" if args.piece == "op9-2" else "chopin-op15-3.mxl")
    events = args.audio / "chopin-performance.json"
    events.write_text(json.dumps(performance(score, args.seconds, args.piece), indent=1) + "\n")

    raw = args.audio / "music-source.wav"
    with TemporaryDirectory(prefix="room-piano-") as tmp:
        renderer = Path(tmp) / "room-piano-render"
        swift = Path(__file__).with_name("room_piano_render.swift")
        subprocess.run(["swiftc", "-O", str(swift), "-o", str(renderer)], check=True)
        subprocess.run([str(renderer), str(events), str(args.soundfont), str(raw)], check=True)
    level_music(raw, args.audio / "music.wav", args.seconds)


if __name__ == "__main__":
    main()
