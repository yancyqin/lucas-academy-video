"""Lay out the cosmic-journey picture (COSMIC-JOURNEY.md) on the script's times.

Reads docs/cosmic-journey/script-v1.json (the approved script: line ids, script times, EN, ZH, screen text) and the
EDIT below (what each line shows), and writes:

  public/cosmic-journey/timeline.json             the composition's layout (CosmicJourney)
  public/cosmic-journey/review/cosmic-journey.en.srt   the narration as review subtitles, on the script's times
  public/cosmic-journey/review/cosmic-journey.zh.srt

The script's times are ESTIMATES from the narration's length; after recording, the slots move to the takes (each line
gets the longer of its EN and ZH take) and this file is rebuilt. Footage is played 1x from `from`; a shot whose clip
is too short for its slot is an error, not a freeze.

  python3 scripts/cosmic-journey/build_timeline.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PUB = ROOT / "public/cosmic-journey"
SCRIPT = ROOT / "docs/cosmic-journey/script-v1.json"
FPS = 30
XFADE = 12  # frames each shot fades in over the one before it

# What each line shows: (kind, name, seconds into the line it starts, how long, extra). Footage `from` is seconds
# into the clip. Explainers own their screen text when the line's text is drawn inside them (owns=True).
EDIT: dict[str, list[dict]] = {
    "CJ001": [dict(kind="footage", clip="hook", at=0, dur=15, frm=0)],
    "CJ002": [
        dict(kind="footage", clip="wormhole", at=0, dur=5, frm=9.0),
        dict(kind="footage", clip="dawn", at=5, dur=5, frm=17.0),
        dict(kind="footage", clip="island", at=10, dur=5, frm=8.0),
    ],
    "CJ003": [dict(kind="footage", clip="tease", at=0, dur=10, frm=0)],
    "CJ101": [dict(kind="explainer", explainer="sunlight", at=0, dur=30, owns=True)],
    "CJ102": [dict(kind="explainer", explainer="lightClock", at=0, dur=20)],
    "CJ103": [dict(kind="explainer", explainer="energyWall", at=0, dur=30)],
    "CJ201": [dict(kind="explainer", explainer="movingClock", at=0, dur=30)],
    "CJ202": [dict(kind="footage", clip="ramp", at=0, dur=40, frm=0)],
    "CJ203": [dict(kind="explainer", explainer="twoClocks", at=0, dur=10, owns=True)],
    "CJ301": [dict(kind="footage", clip="jump", at=0, dur=30, frm=0)],
    "CJ302": [],  # the jump continues under it, to the fade
    "CJ401": [dict(kind="footage", clip="seeds", at=0, dur=20, frm=0)],
    "CJ402": [dict(kind="explainer", explainer="pinball", at=0, dur=15)],
    "CJ403": [dict(kind="footage", clip="fog", at=0, dur=50, frm=0)],
    "CJ404": [dict(kind="footage", clip="lastlight", at=0, dur=35, frm=0)],
    "CJ405": [dict(kind="footage", clip="darkages", at=0, dur=15, frm=0)],
    "CJ406": [dict(kind="footage", clip="dawn", at=0, dur=25, frm=0)],
    "CJ501": [dict(kind="explainer", explainer="invisibleInk", at=0, dur=15)],
    "CJ502": [dict(kind="footage", clip="web", at=0, dur=45, frm=0)],
    "CJ503": [dict(kind="footage", clip="today", at=0, dur=10, frm=0)],
    "CJ601": [dict(kind="explainer", explainer="paperFold", at=0, dur=20)],
    "CJ602": [dict(kind="footage", clip="wormhole", at=0, dur=50, frm=0)],
    "CJ603": [dict(kind="explainer", explainer="walkway", at=0, dur=15)],
    "CJ604": [dict(kind="footage", clip="warp", at=0, dur=25, frm=0)],
    "CJ605": [dict(kind="explainer", explainer="timeArrow", at=0, dur=10)],
    "CJ701": [dict(kind="footage", clip="island", at=0, dur=45, frm=0)],
    "CJ702": [dict(kind="footage", clip="fabric", at=0, dur=25, frm=0, xfade=45)],
}
# Screen text not drawn by an explainer: (line, seconds into the line, seconds shown). Text comes from the script.
LABELS = {
    "CJ202": (34.0, 6.0),    # "0.99 c" from the frame the ramp reaches β = 0.99 (clip 34 s)
    "CJ301": (13.5, 8.0),    # "1 h · 1,000,000,000 years" once γ = 8.8e12 (the jump gets there at clip 13 s)
    "CJ404": (0.5, 8.0),     # "380,000 years"
    "CJ406": (0.5, 7.5),     # "100 million years"
    "CJ503": (6.6, 3.8),     # "13.8 billion years" on today's sky (the ship has slowed by clip 6.5 s)
    "CJ701": (1.0, 8.0),     # "100 billion years"
}
# A card that states a number must be TRUE on every frame it is shown: checked against the capture's per-frame log.
LABEL_CHECKS = {
    "CJ202": ("ramp", lambda f: f["gamma"] >= 7.08, "β ≥ 0.99 (γ ≥ 7.08)"),
    "CJ301": ("jump", lambda f: f["gamma"] >= 8.0e12, "γ ≥ 8e12 (1 h = 10⁹ years)"),
    "CJ503": ("today", lambda f: f["phi"] <= 0.3 and f["tbg"] <= 2.8, "at rest (φ ≤ 0.3) in today's 2.725 K sky"),
}
# To and from black: (kind, film seconds start, end)
FADES = [("toBlack", 227.0, 230.0), ("fromBlack", 230.0, 231.5), ("toBlack", 646.0, 650.0)]


def frames(s: float) -> int:
    return int(round(s * FPS))


def clip_frames(clip: str) -> int | None:
    log = PUB / "footage" / f"{clip}.json"
    if not log.exists():
        return None
    return len(json.loads(log.read_text())["frames"])


def split_sentences(text: str, zh: bool) -> list[str]:
    parts = re.split(r"(?<=[。！？])" if zh else r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def srt_time(s: float) -> str:
    ms = int(round(s * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def main() -> None:
    script = json.loads(SCRIPT.read_text())
    lines = script["lines"]
    shots: list[dict] = []
    labels: list[dict] = []
    for line in lines:
        for k, e in enumerate(EDIT[line["id"]]):
            start = line["start"] + e["at"]
            shot = {
                "id": f"{line['id']}-{k}-{e.get('clip') or e.get('explainer')}",
                "kind": e["kind"],
                "startFrame": frames(start),
                "endFrame": frames(start + e["dur"]),
                "fadeIn": e.get("xfade", XFADE),
            }
            if e["kind"] == "footage":
                shot["clip"] = e["clip"]
                shot["fromFrame"] = frames(e["frm"])
            else:
                shot["explainer"] = e["explainer"]
                shot["dur"] = e["dur"]
            shots.append(shot)
            if e.get("owns") is False:
                pass
        if line["id"] in LABELS and line["screen"]:
            at, dur = LABELS[line["id"]]
            labels.append({"text": line["screen"], "startFrame": frames(line["start"] + at), "endFrame": frames(line["start"] + at + dur)})
    shots.sort(key=lambda s: s["startFrame"])
    # each shot runs on under the next one's fade-in, so a crossfade never shows black
    for a, b in zip(shots, shots[1:]):
        if b["startFrame"] < a["endFrame"]:
            raise SystemExit(f"{b['id']} starts before {a['id']} ends")
        a["endFrame"] = max(a["endFrame"], b["startFrame"] + b["fadeIn"])
    # the first shot after a fade from black needs no crossfade of its own
    end = frames(lines[-1]["end"])
    shots[-1]["endFrame"] = end
    problems = []
    for s in shots:
        if s["kind"] == "footage":
            n = clip_frames(s["clip"])
            need = s["fromFrame"] + (s["endFrame"] - s["startFrame"])
            if n is None:
                problems.append(f"{s['id']}: footage/{s['clip']} not captured yet")
            elif need > n:
                problems.append(f"{s['id']}: needs {need} frames of {s['clip']}, the take has {n}")
    logs: dict[str, list] = {}
    for line in lines:
        if line["id"] not in LABEL_CHECKS:
            continue
        clip, ok, what = LABEL_CHECKS[line["id"]]
        cue = next(c for c in labels if c["text"] == line["screen"])
        if clip not in logs:
            path = PUB / "footage" / f"{clip}.json"
            logs[clip] = json.loads(path.read_text())["frames"] if path.exists() else []
        bad = []
        for f in range(cue["startFrame"], cue["endFrame"]):
            shot = next((s for s in shots if s["kind"] == "footage" and s.get("clip") == clip and s["startFrame"] <= f < s["endFrame"]), None)
            if shot is None:
                continue  # the card runs into the next shot's fade-in: nothing of this clip to check
            n = shot["fromFrame"] + f - shot["startFrame"]
            if n >= len(logs[clip]) or not ok(logs[clip][n]):
                bad.append(f)
        if bad:
            problems.append(f"{line['id']}: {line['screen']!r} shown on {len(bad)} frames where it is not yet true ({what}), first at {bad[0] / FPS:.2f} s")
    owned = {line["id"] for line in lines for e in EDIT[line["id"]] if e.get("owns")}
    for line in lines:
        if line["screen"] and line["id"] not in LABELS and line["id"] not in owned:
            problems.append(f"{line['id']}: screen text {line['screen']!r} is placed nowhere")
    tl = {
        "fps": FPS,
        "durationInFrames": end,
        "shots": shots,
        "labels": labels,
        "fades": [{"kind": k, "startFrame": frames(a), "endFrame": frames(b)} for k, a, b in FADES],
        "script": script["source"],
    }
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / "timeline.json").write_text(json.dumps(tl, indent=1, ensure_ascii=False))
    review = PUB / "review"
    review.mkdir(exist_ok=True)
    for lang in ("en", "zh"):
        cues = []
        for line in lines:
            parts = split_sentences(line[lang], lang == "zh")
            total = sum(len(p) for p in parts)
            t = float(line["start"])
            span = line["end"] - line["start"]
            for p in parts:
                d = span * len(p) / total
                cues.append((t, t + d - 0.05, p))
                t += d
        body = "\n".join(f"{i + 1}\n{srt_time(a)} --> {srt_time(b)}\n{text}\n" for i, (a, b, text) in enumerate(cues))
        (review / f"cosmic-journey.{lang}.srt").write_text(body)
    print(f"timeline: {len(shots)} shots, {len(labels)} labels, {end} frames ({end / FPS / 60:.2f} min)")
    for p in problems:
        print("  !", p)


if __name__ == "__main__":
    main()
