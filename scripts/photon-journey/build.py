"""Assemble the photon-journey film: picture, narration (EN on the picture, ZH as its own track), music, subtitles.

    W=/Users/yqin/repo/playground/lucas-academy-video/.claude/worktrees/photon-journey-film
    PY=/Users/yqin/repo/playground/lucas-academy-video/.venv-align/bin/python
    $PY -B $W/scripts/photon-journey/build.py plan      # time the picture to the chosen takes -> edit/plan.json, picture/frames.json
    node $W/scripts/photon-journey/capture.mjs <stage.html> <data>/picture --frames <data>/picture/frames.json
    $PY -B $W/scripts/photon-journey/build.py all

v02 times the picture to the voice. Every cue is anchored to a moment of the picture; it starts there, unless the
line before (the longer of its two languages) is still speaking or has not had its pause (1.4 s, 2.5 s between
chapters), and then the PICTURE waits: the scene clock slows so that the moment arrives when the line does. The clock
never runs faster than real, and it is a smooth curve through those moments (a monotone cubic), so nothing jumps.
The model segments plunge..proton join frame-exactly and share one clock; the ascent (the plunge run back up to the
sea) comes after a dip to black and has its own.

Inputs (data folder, outside Git):
  opening/   earth-first-frame.jpg (NASA Blue Marble 2007 West, public domain, framed as MiniMax's first frame)
             minimax-space-to-surface.mp4, minimax-surface-to-underwater.mp4 (MiniMax-Hailuo-02 first/last frame;
             runs, prompts and frame hashes in opening-0*-run/)
  picture/   the six model segments filmed by capture.mjs from the pinned stage page
  audio/     voice.py's chosen takes and manifest.json
  music      Satie, Gymnopedie No. 3 (Commons user Teknopazzo, CC0) and Chopin, Prelude Op. 28 No. 15 "Raindrop"
             (Jeannette Fang, Musopen, CC0), the copies the museum's Virtual Universe uses
Outputs (data folder): edit/picture.mp4, edit/{en,zh}.wav, edit/{en,zh}.srt, edit/timeline.json,
  delivery/photon-journey-<version>.mp4 (EN audio first, ZH second, both subtitle tracks), delivery/zh-track.m4a.

Joins: the hold on the Earth ends on MiniMax's own first frame (a hard join), the two MiniMax clips meet on the same
sea-surface still (0.25 s crossfade), the second ends on the plunge's first frame (0.3 s crossfade over the small
differences of a generated picture); every join between model segments is frame-exact (each scene starts on the
previous one's last state), so they are plain cuts.
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
VERSION = "v04"
DATA = Path(f"/Users/yqin/repo/playground/lucas-academy-video-data/photon-journey-20261202/{VERSION}")
SCRIPT = ROOT / "docs/photon-journey/script-v4.json"
EDIT, DELIVERY = DATA / "edit", DATA / "delivery"
FPS, SR, W, H = 30, 48000, 1920, 1080
MUSIC_DIR = Path("/Users/yqin/Downloads/museum-assets/virtual-universe/masters")
GYMNOPEDIE = MUSIC_DIR / "gymnopedie-no3.ogg"
RAINDROP = MUSIC_DIR / "raindrop.flac"
RAINDROP_AT_PROTON = 130.5    # where v01 had the Prelude when the proton segment began (its middle section building)
MUSIC_XFADE = 3.0
BED_LUFS = -20.0
MASTER_LUFS = -16.0
EARTH_HOLD = 3.0
XF_AB, XF_PLUNGE = 0.25, 0.30
PAUSE, CH_PAUSE = 1.4, 2.5    # silence after a line before the next starts (between chapters: the longer one)
END_HOLD = 4.5                # after the last line, before the picture ends (the tail fade is inside it)
DIP = 0.8                     # the proton fades to black over its last DIP s; the ascent fades in from black by itself
# Picture axes: segments whose joins are exact share one clock. (name, scene id, scene time it starts at, scene seconds)
AXES = [
    [("plunge", "plunge", 0.0, 9.0), ("water", "water", 0.0, 48.0), ("split", "split", 0.0, 10.0), ("atom", "atom", 0.0, 40.0),
     ("dive", "dive", 0.0, 43.5), ("proton", "proton", 5.5, 67.5)],
    [("ascent", "ascent", 0.0, 34.0)],
]
# A soft breath before the first word that the take's speech span counts as speech: cut it (seconds off the start of
# what is kept). The QA counts it as speaking, and any music at all masks a breath.
# (The QA reads the voice after the master gain, about +4.3 dB, so a breath at -52 dB counts there and not for the ducking.)
KEEP_TRIM = {("en", "pj003-2"): 0.55, ("en", "pj006-6"): 0.68, ("en", "pj006-11"): 0.56, ("en", "pj007-7"): 0.48}
# The music holds its duck this long after these lines end: their tails are soft, and the swell after them would sit
# within 6 dB of the last word (house QA mix.music_masking); the cosmic film's fix, same name.
DUCK_HOLD = {("zh", "pj007-4"): 0.8, ("en", "pj003-2"): 0.3,
             ("en", "pj005-2"): 0.35}   # v04: the intro moved the QA's 1 s windows; this end now shares one with the swell
KEEP_BEFORE, KEEP_AFTER = 0.1, 0.25   # of each take only the speech and this much around it (as the cosmic builder): drops stray ticks
SEGMENTS = [s[0] for axis in AXES for s in axis]
TAIL_FADE = 1.6
# The intro (v04 on): footage of fixed length before the Earth. Its lines are spoken back to back from INTRO_LEAD; it
# ends INTRO_HOLD after the last one (so the first Earth line, at opening + 0.5, keeps CH_PAUSE after it), and the film
# from the Earth on is v03 shifted by that length. The owner's cap: 「不要超过30秒」.
INTRO_HOLD, INTRO_CAP, INTRO_FADE, EARTH_FADE_IN = 2.0, 30.0, 0.5, 0.4
INTRO_SPEED = 3                # the montage of results plays at 3x (each frame the blend of three: a fast-forward's motion blur, no strobing)
# (segment, its own second the shot starts at): water ringing, the split, the atom's cloud, the gamma ray's pair, the snap
MONTAGE = [("water", 20.0), ("split", 10.0), ("atom", 9.0), ("dive", 29.0), ("proton", 19.5)]
CODE_BEFORE, CODE_AFTER = 1.0, 0.7    # the code shot runs from this long before the first line ends to this long after
CODE_FILE = Path("/Users/yqin/repo/playground/inception-space-ui/.claude/worktrees/relaxed-sanderson-95305d/src/inception/world/photon/hydrogen.js")
PAGE_SCENES = [{"id": "water", "t": 13.0, "loop": 48}, {"id": "atom", "t": 4.0, "loop": 40}, {"id": "proton", "t": 25.0, "loop": 73}]
INTRO_MUSIC_FADE = 1.5         # the Prelude's opening bars fade out by the cut to the Earth (no overlap with the Gymnopedie: other key)
SLOW = 0.8                    # MiniMax gives 24 fps: each frame shown once at 30 fps, so the clip plays in 0.8 of its time (no repeated frames, no judder)

sys.path.insert(0, str(ROOT / "scripts"))
import music_ducking  # noqa: E402


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def probe_seconds(path: Path) -> float:
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]))


def opening_clips() -> tuple[float, float, float]:
    a = probe_seconds(DATA / "opening/minimax-space-to-surface.mp4") * SLOW
    b = probe_seconds(DATA / "opening/minimax-surface-to-underwater.mp4") * SLOW
    return EARTH_HOLD + a + b - XF_AB, a, b


def timeline() -> dict:
    plan = json.loads((EDIT / "plan.json").read_text())
    opening, a, b = opening_clips()
    intro = plan["intro"]["seconds"]
    starts, t = {"intro": 0.0, "opening": intro}, intro + opening - XF_PLUNGE
    assert abs(t - plan["axes"][0]["film_start"]) < 1e-3, (t, plan["axes"][0]["film_start"])
    for name in SEGMENTS:
        got = probe_seconds(DATA / f"picture/{name}.mp4")
        want = plan["segments"][name]["frames"] / FPS
        assert abs(got - want) < 0.05, f"picture/{name}.mp4 is {got} s, the plan says {want} s: capture it again"
        starts[name] = round(t, 4)
        t += want
    return {"intro": plan["intro"], "opening_clips": {"earth_hold": EARTH_HOLD, "space_to_surface": a, "surface_to_underwater": b},
            "starts": starts, "total": round(t, 4)}


# ------------------------------------------------------------------------------------------------ the plan

def monotone(xs: list[float], ys: list[float]):
    """Fritsch-Carlson monotone cubic through (xs, ys): never turns back, no overshoot past a knot."""
    n = len(xs)
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = [d[0]] + [0.0 if d[i - 1] * d[i] <= 0 else
                  3 * (xs[i + 1] - xs[i - 1]) / ((2 * xs[i + 1] - xs[i] - xs[i - 1]) / d[i - 1] + (xs[i + 1] + xs[i] - 2 * xs[i - 1]) / d[i])
                  for i in range(1, n - 1)] + [d[-1]]

    def f(x: float) -> float:
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = max(0, min(n - 2, int(np.searchsorted(xs, x, side="right")) - 1))
        h = xs[i + 1] - xs[i]
        u = (x - xs[i]) / h
        h00, h10, h01, h11 = 2 * u**3 - 3 * u**2 + 1, u**3 - 2 * u**2 + u, -2 * u**3 + 3 * u**2, u**3 - u**2
        return h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]
    return f


def take_speech(lang: str, ident: str, takes: dict) -> tuple[float, float]:
    meta = json.loads((DATA / "audio" / lang / "takes" / f"{ident}.take{takes[(lang, ident)]['chosen_take']}.json").read_text())
    return meta["speech_start"], meta["speech_seconds"]


def plan() -> dict:
    """Film time of every cue (both languages start together), and the picture clock that brings each anchor there."""
    manifest = json.loads((DATA / "audio/manifest.json").read_text())
    takes = {(l["lang"], l["id"]): l for l in manifest["lines"]}
    script = json.loads(SCRIPT.read_text())
    opening, _, _ = opening_clips()
    where = {}
    for ai, axis in enumerate(AXES):
        off = 0.0
        for name, scene, s0, length in axis:
            where[name] = (ai, off)
            off += length
    lengths = [sum(x[3] for x in axis) for axis in AXES]
    knots: list[list[tuple[float, float]]] = [[] for _ in AXES]
    ends: list[float | None] = [None] * len(AXES)
    cues, free, prev_ch, axis_now = [], 0.0, None, 0
    intro = None
    for line in script["lines"]:
        for cue in line["cues"]:
            seg, at = cue["anchor"]["segment"], cue["anchor"]["at"]
            dur = max(take_speech(lang, cue["id"], takes)[1] for lang in ("en", "zh"))
            gap = 0.0 if prev_ch is None else (CH_PAUSE if line["chapter"] != prev_ch else PAUSE)
            if seg != "intro" and intro is None:          # the intro's length is settled by its last line
                intro = round((free + INTRO_HOLD) * FPS) / FPS if cues else 0.0
                assert intro <= INTRO_CAP, f"the intro runs {intro:.2f} s, over the owner's {INTRO_CAP} s: cut words"
                knots[0].append((intro + opening - XF_PLUNGE, 0.0))
            if seg == "intro":                            # footage of its own: the lines back to back
                assert intro is None, "an intro line after the film has begun"
                F, S = max(at, free + gap), None
            elif seg == "opening":                        # the opening is footage: its lines keep their moments
                F, S = intro + at, None
                assert F >= free + gap - 0.6, (cue["id"], F, free + gap)
            else:
                ai, off = where[seg]
                S = off + at
                if ai != axis_now:                         # the next axis begins where the last one ends
                    lf, ls = knots[axis_now][-1]
                    end = max(lf + (lengths[axis_now] - ls), free + 1.0)
                    start = knots[axis_now][0][0]
                    end = start + round((end - start) * FPS) / FPS
                    knots[axis_now].append((end, lengths[axis_now]))
                    ends[axis_now] = end
                    knots[ai].append((end, 0.0))
                    axis_now = ai
                lf, ls = knots[ai][-1]
                assert S >= ls - 1e-9, f"{cue['id']} is anchored before the cue ahead of it"
                F = max(lf + (S - ls), free + gap)
                knots[ai].append((F, S))
            cues.append({"id": cue["id"], "chapter": line["chapter"], "segment": seg, "anchor": at, "film": round(F, 3),
                         "speaks": round(dur, 3), "pause_before": round(F - free, 3) if prev_ch is not None else None})
            free, prev_ch = F + dur, line["chapter"]
    lf, ls = knots[axis_now][-1]
    end = max(lf + (lengths[axis_now] - ls), free + END_HOLD)
    start = knots[axis_now][0][0]
    end = start + round((end - start) * FPS) / FPS
    knots[axis_now].append((end, lengths[axis_now]))
    ends[axis_now] = end

    out = {"version": VERSION, "pause": PAUSE, "chapter_pause": CH_PAUSE, "cues": cues, "axes": [], "segments": {},
           "intro": {"seconds": intro, "lines": [c for c in cues if c["segment"] == "intro"]}}
    frames_json = {"fps": FPS, "segments": []}
    for ai, axis in enumerate(AXES):
        xs, ys = [k[0] for k in knots[ai]], [k[1] for k in knots[ai]]
        # knots at the same film moment (a cue whose anchor is the axis start): keep the later
        keep = [i for i in range(len(xs)) if i == len(xs) - 1 or xs[i + 1] - xs[i] > 1e-6]
        xs, ys = [xs[i] for i in keep], [ys[i] for i in keep]
        clock = monotone(xs, ys)
        n = round((xs[-1] - xs[0]) * FPS)
        S = np.array([clock(xs[0] + k / FPS) for k in range(n + 1)])
        rate = np.diff(S) * FPS
        out["axes"].append({"film_start": xs[0], "film_end": xs[-1], "frames": n, "knots": [[round(x, 3), round(y, 3)] for x, y in zip(xs, ys)],
                            "rate_min": round(float(rate.min()), 3), "rate_max": round(float(rate.max()), 3)})
        off = 0.0
        for name, scene, s0, length in axis:
            idx = np.nonzero((S[:-1] >= off - 1e-9) & ((S[:-1] < off + length - 1e-9) if name != axis[-1][0] else True))[0]
            times = [round(float(s0 + S[k] - off), 5) for k in idx]
            r = rate[idx]
            out["segments"][name] = {"axis": ai, "frames": len(idx), "film_start": round(xs[0] + idx[0] / FPS, 4),
                                     "seconds": round(len(idx) / FPS, 3), "scene_seconds": length,
                                     "rate_min": round(float(r.min()), 3), "rate_mean": round(float(r.mean()), 3)}
            frames_json["segments"].append({"name": name, "scene": scene, "times": times})
            off += length
    (EDIT / "plan.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    (DATA / "picture").mkdir(exist_ok=True)
    (DATA / "picture/frames.json").write_text(json.dumps(frames_json) + "\n")
    return out


# ------------------------------------------------------------------------------------------------ picture

def earth_hold() -> Path:
    """Three seconds on the Earth, closing in from 96 % to MiniMax's exact first frame (sub-pixel, so it does not step)."""
    from PIL import Image
    out = EDIT / "earth-hold.mp4"
    src = Image.open(DATA / "opening/earth-first-frame.jpg").convert("RGB")
    assert src.size == (W, H), src.size
    n = round(EARTH_HOLD * FPS)
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "12", "-preset", "slow", str(out)], stdin=subprocess.PIPE)
    for k in range(n):
        u = k / (n - 1)
        s = 0.96 + 0.04 * (1 - (1 - u) ** 2)           # eases into the clip's own (unmoving) first frame
        cx, cy = W / 2, H / 2
        # output pixel (x, y) shows input (cx + (x - cx) / s, cy + (y - cy) / s)
        frame = src.transform((W, H), Image.AFFINE, (1 / s, 0, cx - cx / s, 0, 1 / s, cy - cy / s), resample=Image.BICUBIC, fillcolor=(0, 0, 0))
        ff.stdin.write(frame.tobytes())
    ff.stdin.close()
    assert ff.wait() == 0
    return out


def intro_layout(tl: dict) -> dict:
    """Where each intro shot sits (film seconds = intro seconds): the results sped up until just before the first line
    ends, the code across its end, the web page from there; the page's clicks follow the second line."""
    intro = tl["intro"]
    total = round(intro["seconds"] * FPS)
    first, second = intro["lines"]
    n_montage = round((first["film"] + first["speaks"] - CODE_BEFORE) * FPS)
    n_code = round((CODE_BEFORE + CODE_AFTER) * FPS)
    n_page = total - n_montage - n_code
    shots = [n_montage // len(MONTAGE) + (1 if k < n_montage % len(MONTAGE) else 0) for k in range(len(MONTAGE))]
    page_start = (n_montage + n_code) / FPS
    c1 = second["film"] + 0.42 * second["speaks"] - page_start          # 「能换场景」 / "pick a scene"
    beats = {"click1": c1, "click2": c1 + 0.7, "press": c1 + 1.25, "release": c1 + 2.45, "click3": c1 + 2.95}
    assert beats["click3"] <= n_page / FPS - 1.0, ("the page shot is too short for its clicks", beats, n_page / FPS)
    cuts = [sum(shots[:k]) / FPS for k in range(1, len(shots))] + [n_montage / FPS, page_start]
    return {"frames": total, "montage": shots, "code": n_code, "page": n_page, "page_start": page_start,
            "beats": {k: round(v, 3) for k, v in beats.items()}, "cuts": [round(c, 3) for c in cuts]}


def intro_picture(tl: dict) -> Path:
    """The intro: five moments of the film at INTRO_SPEED (from its own captured segments, no captions), the scene code
    scrolling, then the lab page with its UI (intro.mjs films both), fading to black at its end."""
    lay = intro_layout(tl)
    stage = sorted((DATA / "stage").glob("photon-lab-88627ba1d120.html"))
    assert stage, "the v04 stage page (ascent labelled 05 → 00) is missing"
    spec = {"fps": FPS, "stage": str(stage[0]),
            "code": {"file": str(CODE_FILE), "lines": [1, 40], "scroll": [0, 7], "frames": lay["code"], "out": str(EDIT / "intro-code.mp4")},
            "page": {"frames": lay["page"], "out": str(EDIT / "intro-page.mp4"), "drag": 0.12, "scenes": PAGE_SCENES, "beats": lay["beats"]}}
    spec_path = EDIT / "intro-spec.json"
    text = json.dumps(spec, ensure_ascii=False, indent=1) + "\n"
    fresh = spec_path.exists() and spec_path.read_text() == text and all(Path(spec[k]["out"]).exists() for k in ("code", "page"))
    if not fresh:
        spec_path.write_text(text)
        run(["node", str(ROOT / "scripts/photon-journey/intro.mjs"), str(spec_path)])
    out = EDIT / "intro.mp4"
    args = ["ffmpeg", "-v", "error", "-y"]
    for seg, _ in MONTAGE:
        args += ["-i", str(DATA / f"picture/{seg}.mp4")]
    args += ["-i", spec["code"]["out"], "-i", spec["page"]["out"]]
    f = []
    for i, ((seg, at), n) in enumerate(zip(MONTAGE, lay["montage"])):
        f.append(f"[{i}:v]trim=start={at}:duration={(n * INTRO_SPEED + 2) / FPS:.4f},setpts=PTS-STARTPTS,tmix=frames={INTRO_SPEED},"
                 f"select='not(mod(n\\,{INTRO_SPEED}))',setpts=N/({FPS}*TB),trim=end_frame={n},setsar=1,format=yuv420p[m{i}]")
    k = len(MONTAGE)
    f.append(f"[{k}:v]setsar=1,format=yuv420p,trim=end_frame={lay['code']},setpts=PTS-STARTPTS[c]")
    f.append(f"[{k + 1}:v]setsar=1,format=yuv420p,trim=end_frame={lay['page']},setpts=PTS-STARTPTS[p]")
    seconds = lay["frames"] / FPS
    f.append("".join(f"[m{i}]" for i in range(k)) + f"[c][p]concat=n={k + 2}:v=1:a=0,"
             f"fade=t=in:st=0:d=0.25,fade=t=out:st={seconds - INTRO_FADE:.4f}:d={INTRO_FADE},format=yuv420p[v]")
    args += ["-filter_complex", ";".join(f), "-map", "[v]", "-r", str(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "12",
             "-pix_fmt", "yuv420p", "-color_range", "tv", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", str(out)]
    run(args)
    got = int(subprocess.check_output(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                                       "stream=nb_read_frames", "-of", "csv=p=0", str(out)]))
    assert got == lay["frames"], (got, lay["frames"])
    (EDIT / "intro-layout.json").write_text(json.dumps(lay, indent=1) + "\n")
    return out


def picture(tl: dict) -> Path:
    out = EDIT / "picture.mp4"
    intro = intro_picture(tl)
    hold = earth_hold()
    clips = tl["opening_clips"]
    inputs = [hold, DATA / "opening/minimax-space-to-surface.mp4", DATA / "opening/minimax-surface-to-underwater.mp4"] + [DATA / f"picture/{s}.mp4" for s in SEGMENTS]
    args = ["ffmpeg", "-v", "error", "-y"]
    for p in inputs:
        args += ["-i", str(p)]
    args += ["-i", str(intro)]
    norm = "fps=30,scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p,settb=AVTB"
    f = [f"[{i}:v]setpts={SLOW}*(PTS-STARTPTS),{norm}[v{i}]" if i in (1, 2) else f"[{i}:v]{norm},setpts=PTS-STARTPTS[v{i}]" for i in range(len(inputs))]
    f[0] = f"[0:v]{norm},setpts=PTS-STARTPTS,fade=t=in:st=0:d={EARTH_FADE_IN}[v0]"      # the Earth comes up out of the intro's black
    f.append(f"[{len(inputs)}:v]{norm},setpts=PTS-STARTPTS[intro]")
    f.append("[v0][v1]concat=n=2:v=1:a=0[o1]")
    o1 = EARTH_HOLD + clips["space_to_surface"]
    f.append(f"[o1][v2]xfade=transition=fade:duration={XF_AB}:offset={o1 - XF_AB:.4f}[o2]")
    o2 = o1 + clips["surface_to_underwater"] - XF_AB
    f.append(f"[o2][v3]xfade=transition=fade:duration={XF_PLUNGE}:offset={o2 - XF_PLUNGE:.4f}[o3]")
    k = 3 + SEGMENTS.index("proton")
    proton_seconds = probe_seconds(inputs[k])
    f.append(f"[v{k}]fade=t=out:st={proton_seconds - DIP:.4f}:d={DIP}[v{k}d]")      # a dip to black: the ascent fades in by itself
    rest = "".join(f"[v{i}d]" if i == k else f"[v{i}]" for i in range(4, len(inputs)))
    f.append(f"[o3]{rest}concat=n={len(inputs) - 3}:v=1:a=0[body]")
    f.append("[intro][body]concat=n=2:v=1:a=0[film]")
    f.append(f"[film]fade=t=out:st={tl['total'] - TAIL_FADE:.4f}:d={TAIL_FADE},format=yuv420p[v]")
    args += ["-filter_complex", ";".join(f), "-map", "[v]", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
             "-color_range", "tv", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", str(out)]
    run(args)
    got = probe_seconds(out)
    assert abs(got - tl["total"]) < 0.1, (got, tl["total"])
    return out


# ------------------------------------------------------------------------------------------------ sound

def lufs(path_or_array, sr: int = SR) -> float:
    if isinstance(path_or_array, (str, Path)):
        src = ["-i", str(path_or_array)]
        data = None
    else:
        a = np.asarray(path_or_array, dtype=np.float32)
        a = a if a.ndim == 2 else a[:, None]
        src = ["-f", "f32le", "-ar", str(sr), "-ac", str(a.shape[1]), "-i", "-"]
        data = a.tobytes()
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *src, "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
                       input=data, capture_output=True, check=True)
    for line in r.stderr.decode().splitlines()[::-1]:
        if line.strip().startswith("I:"):
            return float(line.split()[1])
    raise RuntimeError("no loudness")


def true_peak(path: Path) -> float:
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
                       capture_output=True, check=True)
    lines = r.stderr.decode().splitlines()
    for k, line in enumerate(lines):
        if line.strip().startswith("True peak:"):
            return float(lines[k + 1].split()[1])
    raise RuntimeError("no true peak")


def decode(path: Path, start: float = 0.0, seconds: float | None = None, channels: int = 2) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start}", "-i", str(path)]
    if seconds is not None:
        cmd += ["-t", f"{seconds}"]
    cmd += ["-ar", str(SR), "-ac", str(channels), "-f", "f32le", "-"]
    a = np.frombuffer(subprocess.check_output(cmd), dtype="<f4").reshape(-1, channels).copy()
    return a


def place(tl: dict, lang: str) -> list[dict]:
    """Every cue at the film time the plan gave it (the picture was timed to bring its anchor there)."""
    manifest = json.loads((DATA / "audio/manifest.json").read_text())
    takes = {(l["lang"], l["id"]): l for l in manifest["lines"]}
    script = json.loads(SCRIPT.read_text())
    planned = {c["id"]: c for c in json.loads((EDIT / "plan.json").read_text())["cues"]}
    cues = []
    for line in script["lines"]:
        for cue in line["cues"]:
            take = takes[(lang, cue["id"])]
            lead, speech = take_speech(lang, cue["id"], takes)
            start_speech = planned[cue["id"]]["film"]
            trim = KEEP_TRIM.get((lang, cue["id"]), 0.0)
            cues.append({"id": cue["id"], "lang": lang, "caption": cue[lang], "file": take["file"], "anchor": start_speech,
                         "slip": 0.0, "file_at": round(start_speech - lead, 3),
                         "keep": [round(max(0.0, lead - KEEP_BEFORE) + trim, 3), round(lead + speech + KEEP_AFTER, 3)],
                         "speech": {"start": round(start_speech, 3), "end": round(start_speech + speech, 3)}})
    return cues


def voice_track(cues: list[dict], total: float) -> np.ndarray:
    out = np.zeros((math.ceil(total * SR), 2), dtype=np.float32)
    for c in cues:
        a = decode(DATA / c["file"], channels=1)[:, 0]
        k0, k1 = round(c["keep"][0] * SR), min(len(a), round(c["keep"][1] * SR))
        a = a[k0:k1].copy()
        fade = min(len(a) // 2, round(0.012 * SR))
        a[:fade] *= np.linspace(0, 1, fade)
        a[len(a) - fade:] *= np.linspace(1, 0, fade)
        gain = 10 ** ((music_ducking.LINE_LUFS - lufs(a[:, None])) / 20)
        at = max(0, round((c["file_at"] + c["keep"][0]) * SR))
        n = min(len(a), len(out) - at)
        out[at:at + n] += (a[:n] * gain)[:, None]
        c["line_gain_db"] = round(20 * math.log10(gain), 2)
    return out


def music_bed(tl: dict) -> tuple[np.ndarray, list[dict]]:
    total = tl["total"]
    lead = tl["starts"]["opening"]                 # the intro's length: the Gymnopedie starts with the Earth, as in v03
    g_len, r_len = probe_seconds(GYMNOPEDIE), probe_seconds(RAINDROP)
    switch = min(tl["starts"]["dive"] + 0.5, lead + g_len - MUSIC_XFADE / 2 - 1.0)     # v02 is longer than the Gymnopedie
    raindrop_from = max(0.0, RAINDROP_AT_PROTON - (tl["starts"]["proton"] - (switch - MUSIC_XFADE / 2)))
    first = decode(GYMNOPEDIE, 0.0, switch + MUSIC_XFADE / 2 - lead)
    second_len = total - (switch - MUSIC_XFADE / 2)
    assert switch + MUSIC_XFADE / 2 - lead <= g_len + 1e-3, ("the Gymnopedie runs out", switch, g_len)
    opening_len = lead
    assert opening_len <= raindrop_from, ("the intro's Prelude bars would come back later", opening_len, raindrop_from)
    opening = decode(RAINDROP, 0.0, opening_len) if lead else np.zeros((0, 2), np.float32)
    assert raindrop_from + second_len <= r_len, ("the Prelude runs out", raindrop_from, second_len, r_len)
    second = decode(RAINDROP, raindrop_from, second_len)
    assert len(first) >= round((switch + MUSIC_XFADE / 2 - lead) * SR) - SR // 10 and len(second) >= round(second_len * SR) - SR // 10, "music shorter than asked"
    assert len(opening) >= round(opening_len * SR) - SR // 10 if lead else True, "music shorter than asked"
    parts = []
    for name, a in (("gymnopedie", first), ("raindrop", second)) + ((("opening", opening),) if lead else ()):
        g = 10 ** ((BED_LUFS - lufs(a)) / 20)
        parts.append((name, a * g, round(20 * math.log10(g), 2)))
    bed = np.zeros((math.ceil(total * SR), 2), dtype=np.float32)
    if lead:                                         # the Prelude's opening bars, faded out by the cut to the Earth
        o = parts[2][1]
        t = np.arange(len(o)) / SR
        o = o * np.cos(np.clip((t - (lead - INTRO_MUSIC_FADE)) / INTRO_MUSIC_FADE, 0, 1) * np.pi / 2)[:, None]
        bed[: len(o)] += o
    a = parts[0][1]
    t = lead + np.arange(len(a)) / SR
    a = a * np.cos(np.clip((t - (switch - MUSIC_XFADE / 2)) / MUSIC_XFADE, 0, 1) * np.pi / 2)[:, None]
    at0 = round(lead * SR)
    bed[at0: at0 + len(a)] += a[: len(bed) - at0]
    b = parts[1][1]
    at = round((switch - MUSIC_XFADE / 2) * SR)
    t = np.arange(len(b)) / SR
    b = b * np.sin(np.clip(t / MUSIC_XFADE, 0, 1) * np.pi / 2)[:, None]
    n = min(len(b), len(bed) - at)
    bed[at:at + n] += b[:n]
    plan = ([{"piece": 'Frédéric Chopin, Prelude in D-flat major, Op. 28 No. 15 "Raindrop" (its opening bars, under the intro)',
              "performer": "Jeannette Fang (Musopen)", "license": "CC0 1.0", "from": 0.0, "film_start": 0.0,
              "film_end": round(opening_len, 3), "gain_db": parts[2][2]}] if lead else []) + \
           [{"piece": "Erik Satie, Gymnopédie No. 3", "performer": "Commons user Teknopazzo", "license": "CC0 1.0",
             "source": "https://commons.wikimedia.org/wiki/File:Gymnop%C3%A9die_no.3.ogg", "from": 0.0, "film_start": round(lead, 3),
             "film_end": round(switch + MUSIC_XFADE / 2, 3), "gain_db": parts[0][2]},
            {"piece": 'Frédéric Chopin, Prelude in D-flat major, Op. 28 No. 15 "Raindrop"', "performer": "Jeannette Fang (Musopen)",
             "license": "CC0 1.0", "from": round(raindrop_from, 3), "film_start": round(switch - MUSIC_XFADE / 2, 3), "film_end": round(total, 3),
             "gain_db": parts[1][2]}]
    return bed, plan


def mix(tl: dict, lang: str, bed: np.ndarray) -> tuple[Path, list[dict], dict]:
    total = tl["total"]
    cues = place(tl, lang)
    voice = voice_track(cues, total)
    env_path = EDIT / f"music-envelope.{lang}.wav"
    # the music makes room for the voice's actual sound, so it also rises in a pause inside a line (house helper)
    activity = music_ducking.speech_cues(voice, SR)
    activity += [{"speech": {"start": c["speech"]["end"], "end": c["speech"]["end"] + DUCK_HOLD[(lang, c["id"])]}}
                 for c in cues if (lang, c["id"]) in DUCK_HOLD]
    music_ducking.envelope(activity, total, BED_LUFS, env_path)
    env = decode(env_path, channels=1)[:, 0]                 # the 1 kHz gain curve, resampled to the audio rate
    env = np.pad(env, (0, max(0, len(bed) - len(env))), mode="edge")[: len(bed)]
    music = bed * env[:, None].astype(np.float32)
    music = music_ducking.limit_under_voice(music, voice, SR)
    master = voice + music
    gain = 10 ** ((MASTER_LUFS - lufs(master)) / 20)
    voice, music, master = voice * gain, music * gain, master * gain
    sf.write(EDIT / f"{lang}.voice.wav", voice, SR, subtype="FLOAT")
    sf.write(EDIT / f"{lang}.music.wav", music, SR, subtype="FLOAT")
    raw = EDIT / f"{lang}.unlimited.wav"
    sf.write(raw, master, SR, subtype="FLOAT")
    out = EDIT / f"{lang}.wav"
    # a look-ahead limiter at -1.5 dBFS (sample peak, 4x oversampled) keeps the true peak under -1 dBTP;
    # it only touches the few loudest peaks, so voice + music still rebuild the mix
    run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
         "aresample=192000,alimiter=limit=0.84:attack=5:release=60:level=disabled:latency=1,aresample=48000",
         "-c:a", "pcm_s24le", str(out)])
    master = decode(out)
    return out, cues, {"master_gain_db": round(20 * math.log10(gain), 2), "lufs": round(lufs(master), 2),
                       "true_peak_dbtp": true_peak(out)}


def wrap(text: str, lang: str) -> str:
    """At most two lines, each within the house limit (en 42 characters, zh 22), split at the most even break."""
    limit = 42 if lang == "en" else 22
    if len(text) <= limit:
        return text
    if lang == "en":
        words, best = text.split(), None
        for k in range(1, len(words)):
            a, b = " ".join(words[:k]), " ".join(words[k:])
            if len(a) <= limit and len(b) <= limit:
                score = abs(len(a) - len(b)) - (6 if a.endswith((",", ".", ":", "!", "?", "—", "…")) else 0)
                if best is None or score < best[0]:
                    best = (score, a + "\n" + b)
    else:
        best = None
        for k in range(1, len(text)):
            a, b = text[:k], text[k:]
            if len(a) <= limit and len(b) <= limit:
                score = abs(len(a) - len(b)) - (6 if a.endswith(("，", "。", "：", "！", "？", "……")) else 0)
                if best is None or score < best[0]:
                    best = (score, a + "\n" + b)
    assert best, f"cannot fit in two lines of {limit}: {text}"
    return best[1]


def pieces(text: str, lang: str) -> list[str]:
    """The caption as it will be shown: whole if it fits two rows, else split at sentence ends, then at clauses.
    A piece that needs two rows must break them at a punctuation mark, not inside a word."""
    import re as _re
    def fits(t):
        try:
            wrap(t, lang)
            return True
        except AssertionError:
            return False
    def clean(t):
        if not fits(t):
            return False
        rows = wrap(t, lang).split("\n")
        return len(rows) == 1 or rows[0].endswith(("，", "。", "：", "！", "？", "；", ",", ".", ":", "!", "?", ";", "…"))
    if fits(text):
        return [text]
    splits = [r"(?<=[。！？])", r"(?<=[。！？；：，])"] if lang == "zh" else [r"(?<=[.!?]) ", r"(?<=[.!?;:,]) "]
    for good in (clean, fits):
        for pattern in splits:
            parts = [x.strip() for x in _re.split(pattern, text) if x.strip()]
            out, cur = [], ""
            for x in parts:
                joined = (cur + ("" if lang == "zh" else " ") + x) if cur else x
                if cur and not good(joined):
                    out.append(cur)
                    cur = x
                else:
                    cur = joined
            out.append(cur)
            if all(good(x) for x in out):
                return out
    raise AssertionError(f"cannot caption: {text}")


def srt(cues: list[dict], path: Path):
    def ts(x):
        ms = round(x * 1000)
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
    rows, n = [], 0
    for i, c in enumerate(cues, 1):
        end = c["speech"]["end"] + 0.35
        if i < len(cues):
            end = min(end, cues[i]["speech"]["start"] - 0.05)
        text = c["caption"].strip("…").strip() or c["caption"]
        parts = pieces(text, c["lang"])
        a, b = c["speech"]["start"], c["speech"]["end"]
        weights = [len(x) for x in parts]
        t = a
        for k, x in enumerate(parts):
            t1 = end if k == len(parts) - 1 else a + (b - a) * sum(weights[:k + 1]) / sum(weights)
            n += 1
            rows += [str(n), f"{ts(t)} --> {ts(t1 if k == len(parts) - 1 else t1 - 0.04)}", wrap(x, c["lang"]), ""]
            t = t1
    path.write_text("\n".join(rows), encoding="utf-8")


def deliver(tl: dict) -> Path:
    DELIVERY.mkdir(parents=True, exist_ok=True)
    out = DELIVERY / f"photon-journey-{VERSION}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-i", str(EDIT / "picture.mp4"), "-i", str(EDIT / "en.wav"), "-i", str(EDIT / "zh.wav"),
         "-i", str(EDIT / "en.srt"), "-i", str(EDIT / "zh.srt"),
         "-map", "0:v", "-map", "1:a", "-map", "2:a", "-map", "3", "-map", "4",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-c:s", "mov_text",
         "-metadata:s:a:0", "language=eng", "-metadata:s:a:0", "title=English",
         "-metadata:s:a:1", "language=chi", "-metadata:s:a:1", "title=中文",
         "-metadata:s:s:0", "language=eng", "-metadata:s:s:1", "language=chi",
         "-disposition:a:0", "default", "-disposition:a:1", "0", "-movflags", "+faststart", str(out)])
    got, want = probe_seconds(out), tl["total"]
    assert abs(got - want) < 0.1, f"delivered {got} s, the picture is {want} s"
    run(["ffmpeg", "-v", "error", "-y", "-i", str(EDIT / "zh.wav"), "-c:a", "aac", "-b:a", "256k", str(DELIVERY / "zh-track.m4a")])
    for lang in ("en", "zh"):
        (DELIVERY / f"photon-journey-{VERSION}.{lang}.srt").write_text((EDIT / f"{lang}.srt").read_text(encoding="utf-8"), encoding="utf-8")
    return out


def qa_specs(tl: dict):
    """The house QA specs (scripts/qa/qa.py spec from each language's captions) plus the stems, the planned dip to
    black before the ascent and the closing fade."""
    qa = DATA / "qa"
    qa.mkdir(exist_ok=True)
    a = tl["starts"]["ascent"]
    for lang in ("en", "zh"):
        out = qa / f"spec.{lang}.json"
        run([sys.executable, "-B", str(ROOT / "scripts/qa/qa.py"), "spec", "srt", f"{DELIVERY / f'photon-journey-{VERSION}.{lang}.srt'}:{lang}",
             "-o", str(out), "--film", "photon-journey", "--kind", "narrated", "--music"])
        spec = json.loads(out.read_text())
        spec["captions"] = [{"path": str(DELIVERY / f"photon-journey-{VERSION}.{l}.srt"), "lang": l} for l in ("en", "zh")]
        spec["voice_audio"] = str(EDIT / f"{lang}.voice.wav")
        spec["music_audio"] = str(EDIT / f"{lang}.music.wav")
        spec["music_source"] = str(EDIT / "music-source.wav")
        e = tl["starts"]["opening"]
        lay = json.loads((EDIT / "intro-layout.json").read_text())
        spec["planned_black"] = [[0.0, 0.3], [round(e - INTRO_FADE, 3), round(e + EARTH_FADE_IN, 3)],
                                 [round(a - DIP, 3), round(a + 1.0, 3)], [round(tl["total"] - TAIL_FADE, 3), round(tl["total"], 3)]]
        # the intro's cuts (montage shots, code, page) are planned; the 3x shots between them are still checked
        spec["transitions"] = [[round(c - 0.1, 3), round(c + 0.1, 3)] for c in lay["cuts"]] + \
                              [[round(e - INTRO_FADE, 3), round(e + EARTH_FADE_IN, 3)], [round(a - DIP, 3), round(a + 1.0, 3)]]
        # The shots (as the cosmic film declares its renders): every model shot is a 3D render, frame n = scene state n,
        # whose particle fields and parallax dominate a whole-image motion estimate, so its camera flags are reviewed,
        # not failed (camera_motion "review"); so are the MiniMax clips, whose clouds and splash fill the frame. The
        # owner's review of the whole version is what settles them (qa.py final-review).
        o, p0 = tl["starts"]["opening"], tl["starts"]["plunge"]
        spec["shots"] = [
            {"id": "intro", "start": 0.0, "end": round(o, 3), "kind": "animation", "camera_motion": "review",
             "note": "the film's own renders at 3x (hard cuts), a code scroll, then the lab page with a drawn cursor"},
            {"id": "earth", "start": round(o, 3), "end": round(o + EARTH_HOLD, 3), "kind": "still", "camera_motion": True,
             "note": "NASA Blue Marble 2007 West, a slow push-in to MiniMax's first frame"},
            {"id": "minimax", "start": round(o + EARTH_HOLD, 3), "end": round(p0, 3), "kind": "footage", "camera_motion": "review",
             "note": "MiniMax-Hailuo-02: the descent through the clouds and the splash; clouds and spray fill the frame"},
            {"id": "models", "start": round(p0, 3), "end": round(tl["total"], 3), "kind": "animation", "camera_motion": "review",
             "note": "3D model renders (plunge..ascent), frame n = scene state n"},
        ]
        out.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n")
        print("wrote", out, flush=True)


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    EDIT.mkdir(parents=True, exist_ok=True)
    if what == "plan":
        out = plan()
        for c in out["cues"]:
            print(f"{c['id']:9s} film {c['film']:7.2f}  speaks {c['speaks']:5.2f}  pause before {c['pause_before']}")
        for name, sg in out["segments"].items():
            print(f"{name:8s} {sg['seconds']:6.2f} s for {sg['scene_seconds']:5.1f} s of scene · clock rate min {sg['rate_min']} mean {sg['rate_mean']}")
        for ax in out["axes"]:
            print("axis", ax["film_start"], "->", ax["film_end"], "rate", ax["rate_min"], "..", ax["rate_max"])
        return
    tl = timeline()
    print("timeline", json.dumps(tl), flush=True)
    if what in ("all", "picture"):
        print("picture", picture(tl), flush=True)
    if what in ("all", "sound"):
        bed, music_plan = music_bed(tl)
        sf.write(EDIT / "music-source.wav", bed, SR, subtype="FLOAT")
        record = {"timeline": tl, "music": music_plan, "languages": {}}
        for lang in ("en", "zh"):
            path, cues, level = mix(tl, lang, bed)
            srt(cues, EDIT / f"{lang}.srt")
            record["languages"][lang] = {"mix": str(path), "level": level, "cues": cues,
                                         "slips": [c["id"] for c in cues if c["slip"] > 0.05]}
            print(lang, level, "slipped:", [(c["id"], c["slip"]) for c in cues if c["slip"] > 0.05], flush=True)
        (EDIT / "timeline.json").write_text(json.dumps(record, ensure_ascii=False, indent=1) + "\n")
    if what in ("all", "deliver"):
        print("delivered", deliver(tl), flush=True)
    if what in ("all", "qa"):
        qa_specs(tl)


if __name__ == "__main__":
    main()
