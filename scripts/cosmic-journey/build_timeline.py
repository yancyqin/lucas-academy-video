"""The cosmic-journey film on its recorded narration (COSMIC-JOURNEY.md): timeline, voice and music stems, mixes,
captions and the global QA's specs.

One picture, two soundtracks (the cube and black-hole films' rule): English first, a Chinese audio track second.
Every cue (docs/cosmic-journey/script-v2.json, one to three sentences) gets the time of the LONGER of its two Louise
takes, and both takes' voiced onsets start together, so either track matches the picture; each track gets its own
mix, ducked from its own voice activity, and its own captions. Nothing in a take is sped up, stretched or cut.

The picture keeps the approved v1 cut (picture-only review v1, owner 2026-11-30 "视频看起来不错"): each line keeps its
v1 slot and its shots' design times. A cue starts at its anchor (seconds into its line: where the v1 review subtitles
showed it, or pinned to the picture, script_v2.py) or right after the cue before it, whichever is later. A line whose
narration needs more than its v1 slot grows at its END: its last shot runs on (footage at 1x, so the take must hold
the frames; an explainer's own clock stretches, they are pure functions of t / dur).

Two lines are laid out from their takes instead:
  CJ001 the owner's new opening (2026-11-30): the ship sails, then speeds up gradually to 0.99 c, then the push-in to
        first person. Its schedule (stage/hookPlan.js, written here) follows the takes: cruise until the second cue
        starts ("…slowly speeding up…"), 0.99 c by the end of the third ("…the stars are almost gone"), the push-in
        under the fourth. The hook's capture is checked against the plan frame by frame.
  CJ002 its glimpses follow the words: seeds ("the very first moment"), the island ("all the way to its end"), the fog,
        the first stars and the wormhole, cut in the take's own pauses.

Writes (public/cosmic-journey is the media folder's public/, outside Git):
  public/cosmic-journey/timeline.json                   shots, labels, fades, cues, for Remotion (CosmicJourney)
  public/cosmic-journey/audio/LANG.wav                  each language's narration on the film clock (voice stem)
  public/cosmic-journey/audio/music-source.wav          the un-ducked music bed on the film clock
  public/cosmic-journey/audio/LANG.music.wav            the music actually mixed under LANG (ducked)
  public/cosmic-journey/audio/LANG.mix.wav              voice + music, -16 LUFS (what the film plays)
  out/cosmic-journey/delivery/cosmic-journey.{en,zh-Hans}.srt
  out/cosmic-journey/qa/{film,zh-track}.qa-spec.json    the global QA's specs (scripts/qa/spec.py)
  scripts/cosmic-journey/stage/hookPlan.js              the opening's schedule, from the takes

  python3 scripts/cosmic-journey/build_timeline.py                     # the chosen takes (audio/manifest.json)
  python3 scripts/cosmic-journey/build_timeline.py --placeholder DIR   # silent stand-ins in DIR: a draft
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _venv() -> None:
    """numpy/scipy/soundfile live in the main checkout's .venv-align (as for scripts/qa); re-run there if needed."""
    try:
        import numpy  # noqa: F401
        import scipy  # noqa: F401
        import soundfile  # noqa: F401
    except ImportError:
        for parent in [ROOT, *ROOT.parents]:
            py = parent / ".venv-align/bin/python"
            if py.is_file() and Path(sys.executable).resolve() != py.resolve():
                os.execv(str(py), [str(py), "-B", *sys.argv])
        raise


_venv()

import argparse  # noqa: E402
import hashlib  # noqa: E402
import importlib.util  # noqa: E402
import json  # noqa: E402
import math  # noqa: E402
import re  # noqa: E402
import subprocess  # noqa: E402
import tempfile  # noqa: E402

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

sys.dont_write_bytecode = True


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


voice = load_module("cj_voice", ROOT / "scripts/cosmic-journey/voice.py")
ducking = load_module("music_ducking", ROOT / "scripts/music_ducking.py")
assert hasattr(ducking, "speech_cues") and hasattr(ducking, "limit_under_voice"), "update scripts/music_ducking.py from main"

FILM = "cosmic-journey"
PUB = ROOT / "public/cosmic-journey"
DATA = voice.DATA                                  # ../lucas-academy-video-data/cosmic-journey-20261129/v01
TAKES = DATA / "audio"                             # the voice takes + manifest.json (voice.py); never written here
OUT = ROOT / "out/cosmic-journey"
DELIVERY = OUT / "delivery"
QA = OUT / "qa"
SCRIPT = json.loads((ROOT / "docs/cosmic-journey/script-v2.json").read_text(encoding="utf-8"))
HOOK_PLAN = ROOT / "scripts/cosmic-journey/stage/hookPlan.js"
TOUR_PLAN = ROOT / "scripts/cosmic-journey/stage/tourPlan.js"
TOUR_PUSH_AT = 4.0       # the tour's chase → first person starts here (cameraMove holds 2.5 s, pushes 6.5 s): among
                         # the cluster's galaxies, so the mirror hull has something to reflect as the camera passes it
LANGS = ("en", "zh")
FPS, SR = 30, 48000
XFADE = 12                 # frames each shot fades in over the one before it

# ------------------------------------------------------------------------------------------- the edit

# What each line shows, in its DESIGN time (seconds into the line, the v1 cut): (kind, clip/explainer, at, dur, frm).
# The last shot of a line runs on when the line grows. CJ001 and CJ002 are laid out from the takes (see above).
EDIT: dict[str, list[dict]] = {
    "CJ003": [dict(kind="footage", clip="tease", at=0, dur=10, frm=0)],
    "CJ101": [dict(kind="explainer", explainer="sunlight", at=0, dur=30, owns=True)],
    "CJ102": [dict(kind="explainer", explainer="lightClock", at=0, dur=20)],
    "CJ103": [dict(kind="explainer", explainer="energyWall", at=0, dur=30)],
    "CJ201": [dict(kind="explainer", explainer="movingClock", at=0, dur=30)],
    "CJ202": [dict(kind="footage", clip="ramp", at=0, dur=40, frm=0)],
    "CJ203": [dict(kind="explainer", explainer="twoClocks", at=0, dur=10, owns=True)],
    "CJ301": [dict(kind="footage", clip="jump", at=0, dur=30, frm=0)],
    "CJ302": [],  # the jump runs on under it, to the fade
    "CJ401": [dict(kind="footage", clip="seeds", at=0, dur=20, frm=0)],
    "CJ402": [dict(kind="explainer", explainer="pinball", at=0, dur=15)],
    "CJ403": [dict(kind="footage", clip="fog", at=0, dur=50, frm=0)],
    "CJ404": [dict(kind="footage", clip="lastlight", at=0, dur=35, frm=0)],
    "CJ405": [dict(kind="footage", clip="darkages", at=0, dur=15, frm=0)],
    "CJ406": [dict(kind="footage", clip="dawn", at=0, dur=25, frm=0)],
    "CJ501": [dict(kind="explainer", explainer="invisibleInk", at=0, dur=15)],
    "CJ502": [dict(kind="footage", clip="web", at=0, dur=45, frm=0)],
    "CJ503": [dict(kind="footage", clip="today", at=0, dur=10, frm=0)],
    "CJ504": [dict(kind="footage", clip="tour", at=0, dur=62, frm=0)],     # owner 2026-11-30: the pretend tour home
    "CJ601": [dict(kind="explainer", explainer="paperFold", at=0, dur=20)],
    "CJ602": [dict(kind="footage", clip="wormhole", at=0, dur=50, frm=0)],
    "CJ603": [dict(kind="explainer", explainer="walkway", at=0, dur=15)],
    "CJ604": [dict(kind="footage", clip="warp", at=0, dur=25, frm=0)],
    "CJ605": [dict(kind="explainer", explainer="timeArrow", at=0, dur=10)],
    "CJ701": [dict(kind="footage", clip="island", at=0, dur=45, frm=0)],
    "CJ702": [dict(kind="footage", clip="fabric", at=0, dur=25, frm=0, xfade=45)],
    "CJ703": [],  # owner's closing line ("What do you want to build?…"): the fabric zoom runs on under it
}
# CJ002's glimpses: (clip, seconds into the clip it starts from), and the words each one starts on.
GLIMPSES = [("seeds", 9.0, 1, None), ("island", 8.0, 1, "all the way"), ("fog", 12.0, 2, None),
            ("dawn", 17.0, 2, "watch the first stars"), ("wormhole", 9.0, 2, "and pass through")]
# Screen text not drawn by an explainer: (line, design seconds into the line, seconds shown). Text from the script.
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

# Darkness the picture is meant to have (QA planned_black): (line, clip seconds from, to, why).
DARK = [("CJ301", 11.0, 99.0, "the whole sky shrinks to one point of light; the point and the ship's rim on black"),
        ("CJ405", 0.0, 99.0, "the dark ages: no stars yet, the mirror ship disappears into the darkness"),
        ("CJ604", 17.0, 99.0, "looking back: the sky behind a faster-than-light bubble goes black")]

# The tour home's darkness, on the RIDE's clock (stage/todayUniverse.js seconds; tourPlan.js maps it to the film): deep
# space where the subjects are small, measured on the capture (QA: mean luma ≤ 24 and flat). (ride from, to, why)
DARK_TOUR: list[tuple[float, float, str]] = [
    (12.0, 17.0, "the zoom from the Virgo Cluster toward Andromeda: millions of light-years of deep space, galaxies as points"),
    (20.0, 23.3, "our galaxy still small at the centre of the frame, Andromeda passed"),
    (29.7, 31.1, "diving into the disc between the arms, before the band comes into view"),
    # v8: the turn now ends before the ship leaves Saturn (todayUniverse.js STOPS "earth"), so the dark is the empty
    # sky the look turns onto and the start of the run in (measured 40.38–42.52 on the capture); was 40.8–41.4
    (40.3, 42.6, "turned from Saturn toward the inner planets and setting off: the Sun a dot ahead"),
]

# The clock
GAP_CUE = 0.5            # at least this between two cues of one line (a sentence's pause)
TAIL = 1.0               # a line runs at least this long after its last word
END_HOLD = 5.0           # the last line: the question hangs, then the fade
END_FADE = 4.0
BLACK = ("CJ302", 3.0, "CJ401", 1.5)   # to black over the last 3 s of CJ302, up from black over CJ401's first 1.5 s
# The opening (owner 2026-11-30): seconds of sailing before the first word, and the pauses between its cues.
HOOK_FIRST, HOOK_GAPS = 2.5, (0.7, 0.8, 0.8)
PUSH_SECONDS = 9.0       # ship.js MOVE_SECONDS: the chase → first-person move
PUSH_LEAD = 1.0          # the push starts this long before the fourth cue ("That's not a special effect…")

# Music (a choice the owner can keep or veto), one recording per part of the film, each from its first note; a change
# is a soft fade out against a soft fade in (PRODUCTION-CHECKLIST: 音乐更换). All three already shipped in earlier films:
#   Debussy, Clair de lune — Laurens Goedhart, piano (2011), CC BY 3.0, credit required ("\"Clair de lune\" performed by
#     Laurens Goedhart, CC BY 3.0, via Wikimedia Commons"; debussy-impressions/music/sources.json; Fun Informatics 2)
#   Beethoven, Piano Sonata No. 14 "Moonlight", I. Adagio sostenuto — Paul Pitman, Musopen, public domain release,
#     Musopen attribution requested (memory-combined-20261123/v11/music/source.json)
#   Chopin, Prelude Op. 28 No. 15 "Raindrop" — Jeannette Fang: Musopen "Set Chopin Free", CC0 1.0
#     (winter-memory/music/SOURCES.md has the archive.org SHA-1s)
# Owner, 2026-11-30 ("用你的music 可以"): Chapter 4 no longer uses Chopin's B. 49 — that melody drew a Content ID
# claim from six publishers on the Romanticism Music Gallery (romanticism-music-gallery/v4/checks/
# nocturne-composition-dispute-evidence.json), a claim on the composition that any recording would draw; and Clair de
# lune comes back from its first bars for the ending (chapter 7: the tour home pushed "Raindrop" past its length).
DATA_ROOT = voice.beside("lucas-academy-video-data")
CLAIR = DATA_ROOT / "fun-informatics-02/public/music/clair-de-lune-goedhart.ogg"
MUSIC = [   # (file, piece, from line); each piece plays from its own first bar
    (CLAIR, "Debussy, Clair de lune — Laurens Goedhart (CC BY 3.0, via Wikimedia Commons)", "CJ001"),
    (DATA_ROOT / "memory-combined-20261123/v10/music/moonlight-paul-pitman.ogg",
     "Beethoven, Piano Sonata No. 14 'Moonlight', I. Adagio sostenuto — Paul Pitman (Musopen, public domain)", "CJ401"),
    (DATA_ROOT / "winter-memory/music/raw/op28no15-musopen.flac",
     "Chopin, Prelude in D-flat major, Op. 28 No. 15 'Raindrop' — Jeannette Fang (Musopen, CC0)", "CJ501"),
    # from chapter 7 (the ending): with the tour home added, "Raindrop" (316 s) no longer reaches CJ702
    (CLAIR, "Debussy, Clair de lune (again, from its first bars) — Laurens Goedhart (CC BY 3.0)", "CJ701"),
]
MUSIC_CREDITS = [   # the description's credit lines (CC BY requires one; Musopen asks for one)
    '"Clair de lune" (Debussy) performed by Laurens Goedhart, CC BY 3.0, via Wikimedia Commons',
    '"Moonlight" Sonata, I. (Beethoven) performed by Paul Pitman, courtesy of Musopen',
    '"Raindrop" Prelude (Chopin) performed by Jeannette Fang, Musopen, CC0',
]
MUSIC_OUT, MUSIC_IN = 3.0, 2.0
# The ducking's swell in gaps, this film's own (v3, 2026-11-30): the project's −9 dB let "Raindrop"'s climaxes and
# Clair de lune's chords sit within 6 dB of a line that starts late in a QA second (81 s, 677 s: a pause, then the
# first syllables); −12 dB still rises ≥ 6 dB in every long gap. MIN_GAP 0.75: the voice the ducker hears and the
# limited voice stem the QA hears cross −48 dB a frame apart, so a 0.80 s pause could be "a gap" to one only.
GAP_DB = -12.0
MIN_GAP = 0.75
# The music stays down this much longer after a line before it rises (lang, cue → seconds): zh cj101-3's last syllable
# (「…离开太阳的」) ends as Clair de lune's chord comes in; rising on it crowded her (QA mix.music_masking at 81 s).
# v6 (the film 4.3 s later from cj302-1 on): en cj504-5's last words ("…its eight planets") end 0.44 s into a
# one-second window as Raindrop rises into the 4-s gap before "And that little blue dot" (QA mix.music_masking at 566 s).
DUCK_HOLD = {("zh", "cj101-3"): 0.8, ("en", "cj504-5"): 0.8}
PIECE_FLOOR = -24.0      # …and a very quiet one UP to this (the "Moonlight" recording sits at −32 LUFS, 12 dB under the
                         # rest: it would vanish under the voice); Clair de lune (−22) is between the two and keeps its level
PIECE_LUFS = -20.0       # a louder piece's part is brought DOWN to this first (as recorded: Clair de lune -22.4, B. 49 -19.3,
                         # Raindrop -17.3 LUFS), so a loud recording does not ride higher under the voice than the rest;
                         # a quiet one (Clair de lune, a soft piece) keeps its own level rather than being pushed up
LINE_LUFS, FILM_LUFS = ducking.LINE_LUFS, -16.0
VOICE_CEILING_DB = -2.5
MIX_CEILING_DB = -2.0
NAMES = voice.NAMES

# ------------------------------------------------------------------------------------------- takes


def ffmpeg_decode(path: Path, rate: int = SR, channels: int = 1) -> np.ndarray:
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", str(channels), "-ar", str(rate),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(pcm, np.float32).copy()
    return a.reshape(-1, channels) if channels > 1 else a


def lufs_of(path: Path | None = None, data: np.ndarray | None = None, rate: int = SR) -> float:
    """Integrated loudness (EBU R128) of a file, or of float samples (mono or (n, 2))."""
    if path is not None:
        args, inp = ["-i", str(path)], None
    else:
        ch = 1 if data.ndim == 1 else data.shape[1]
        args, inp = ["-f", "f32le", "-ar", str(rate), "-ac", str(ch), "-i", "-"], np.ascontiguousarray(data, np.float32).tobytes()
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args, "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
                       input=inp, capture_output=True, check=True)
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr.decode())[-1])


def voiced(a: np.ndarray, rate: int = SR) -> dict:
    """Where the sound is (voice.py's rule: 10-ms frames within 35 dB of the loud frames) and the pauses inside it."""
    hop = int(rate * 0.01)
    n = len(a) // hop
    e = np.sqrt((a[: n * hop].astype(np.float64).reshape(n, hop) ** 2).mean(axis=1)) + 1e-9
    ref = float(np.percentile(e, 95))
    if ref < 1e-6:                                   # a silent stand-in
        return {"start": 0.0, "end": len(a) / rate, "pauses": [], "silent": True}
    loud = e > ref * 10 ** (-35 / 20)
    idx = np.flatnonzero(loud)
    s, t = int(idx[0]), int(idx[-1]) + 1
    pauses, k = [], s
    while k < t:
        if not loud[k]:
            j = k
            while j < t and not loud[j]:
                j += 1
            if j - k >= 12:                          # 0.12 s or more of quiet inside the line
                pauses.append([round(k * 0.01, 3), round(j * 0.01, 3)])
            k = j
        else:
            k += 1
    return {"start": round(s * 0.01, 3), "end": round(t * 0.01, 3), "pauses": pauses, "silent": False}


def estimate_seconds(lang: str, text: str) -> float:
    if lang == "en":
        return len(re.findall(r"[A-Za-z0-9']+", text)) / 2.6
    return len(re.findall(r"[一-鿿]", text) + re.findall(r"[A-Za-z]+", text)) / 4.5


def manifest_status(rows: dict) -> tuple[dict | None, list[str], list[str]]:
    """The manifest's chosen takes. Hard problems stop the build; soft ones (doubtful takes) are listed."""
    path = TAKES / "manifest.json"
    if not path.is_file():
        return None, ["audio/manifest.json does not exist yet"], []
    m = json.loads(path.read_text())
    by = {(l["lang"], l["id"]): l for l in m.get("lines", [])}
    hard, soft = [], []
    for lang in LANGS:
        for r in rows[lang]:
            line = by.get((lang, r["id"]))
            if line is None:
                hard.append(f"{lang} {r['id']}: not in the manifest")
                continue
            wav = DATA / line["file"]
            if not wav.is_file() or hashlib.sha256(wav.read_bytes()).hexdigest() != line["sha256"]:
                hard.append(f"{lang} {r['id']}: {line['file']} missing or not the manifest's sha256")
            if line.get("status") not in ("pass", "pass (reviewed)"):
                soft.append(f"{lang} {r['id']}: voice.py status {line.get('status')!r} (ASR {line['asr']['verdict']}"
                            + (f"; {'; '.join(line['own_flags'])}" if line.get("own_flags") else "") + ")")
            if line.get("spoken") != r["spoken"]:
                hard.append(f"{lang} {r['id']}: the take voices an older script line; re-voice it")
    return (m if not hard else None), hard, soft


# The shared builder's trim (scripts/whole-person-01 → black-hole-ai): a take runs from its first stretch of speech
# to its last, plus soft onsets/releases nearby, plus KEEP; the cut is always in real silence, never inside speech.
ACTIVE_DB, SPEECH_DB = -50.0, -30.0
LEAD_GAP, TAIL_GAP, KEEP, EDGE_FADE = 0.1, 0.25, 0.05, 0.01


def trim(a: np.ndarray) -> tuple[np.ndarray, dict]:
    hop = SR // 100
    n = len(a) // hop
    db = 10 * np.log10((a[: n * hop].astype(np.float64).reshape(n, hop) ** 2).mean(axis=1) + 1e-12)
    runs = []
    for k, d in enumerate(db):
        if d > ACTIVE_DB:
            if runs and k - runs[-1][1] < 4:
                runs[-1][1], runs[-1][2] = k + 1, max(runs[-1][2], d)
            else:
                runs.append([k, k + 1, d])
    speech = [i for i, (x, y, d) in enumerate(runs) if y - x >= 10 and d > SPEECH_DB]
    if not speech:
        return a, {"cut_start": 0.0, "cut_end": round(len(a) / SR, 3), "dropped": []}
    first, last = speech[0], speech[-1]
    while first > 0 and runs[first][0] - runs[first - 1][1] < LEAD_GAP * 100:
        first -= 1
    while last + 1 < len(runs) and runs[last + 1][0] - runs[last][1] < TAIL_GAP * 100:
        last += 1
    k0 = max(0, runs[first][0] * hop - round(KEEP * SR))
    k1 = min(len(a), runs[last][1] * hop + round(KEEP * SR))
    dropped = [{"at": round(x * 0.01, 2), "ms": (y - x) * 10, "peak_dbfs": round(d, 1)}
               for i, (x, y, d) in enumerate(runs) if i < first or i > last]
    out = a[k0:k1].copy()
    f = round(EDGE_FADE * SR)
    ramp = (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, f))).astype(np.float32)
    if k0 > 0:
        out[:f] *= ramp
    if k1 < len(a):
        out[-f:] *= ramp[::-1]
    return out, {"cut_start": round(k0 / SR, 3), "cut_end": round(k1 / SR, 3), "dropped": dropped}


def load_takes(rows: dict, placeholder: Path | None) -> tuple[dict, bool, list[str]]:
    """Every take trimmed at real silence, as 48-kHz mono float at LINE_LUFS, with its voiced span and pauses."""
    takes, soft = {lang: {} for lang in LANGS}, []
    manifest = None
    if placeholder is None:
        manifest, hard, soft = manifest_status(rows)
        if manifest is None:
            raise SystemExit("The takes are not ready:\n  " + "\n  ".join(hard)
                             + "\nBuild a draft with --placeholder DIR (silent stand-ins outside audio/).")
    by = {(l["lang"], l["id"]): l for l in (manifest or {}).get("lines", [])}
    for lang in LANGS:
        for r in rows[lang]:
            if placeholder is None:
                line = by[(lang, r["id"])]
                path = DATA / line["file"]
                source = {"file": line["file"], "sha256": line["sha256"], "take": line["chosen_take"], "status": line["status"]}
            else:
                path = placeholder / lang / f"{r['id']}.wav"
                seconds = round(estimate_seconds(lang, r["spoken"]), 3)
                if not path.is_file() or abs(sf.info(str(path)).duration - seconds) > 0.01:
                    path.parent.mkdir(parents=True, exist_ok=True)
                    sf.write(str(path), np.zeros(round(seconds * 24000), np.float32), 24000, subtype="PCM_24")
                source = {"file": str(path), "placeholder": True}
            a = ffmpeg_decode(path)
            silent = float(np.abs(a).max()) < 1e-6
            gain = 1.0 if silent else 10 ** ((LINE_LUFS - lufs_of(path)) / 20)
            a = (a * gain).astype(np.float32)
            cut = {"cut_start": 0.0, "cut_end": round(len(a) / SR, 3), "dropped": []}
            if not silent:
                a, cut = trim(a)
            span = voiced(a)
            takes[lang][r["id"]] = {"audio": a, "gain_db": round(20 * math.log10(gain), 2), "seconds": round(len(a) / SR, 3),
                                    **span, "trim": cut, "source": source}
    return takes, placeholder is not None, soft


# ------------------------------------------------------------------------------------------- the clock


def frame(t: float) -> int:
    return int(round(t * FPS))


def on_frame(t: float) -> float:
    return round(frame(t) / FPS, 4)


def place_cues(rows: dict, takes: dict) -> tuple[list[dict], list[dict]]:
    """Cue times for both languages on one clock, and each line's slot on the film."""
    text = {lang: {r["id"]: r for r in rows[lang]} for lang in LANGS}
    span = lambda lang, cid: takes[lang][cid]["end"] - takes[lang][cid]["start"]  # noqa: E731

    def cue(cid, line, speech_start):
        both = {}
        for lang in LANGS:
            tk = takes[lang][cid]
            at = speech_start - tk["start"]                      # where the take's first sample goes
            both[lang] = {"start": round(speech_start, 3), "end": round(speech_start + span(lang, cid), 3),
                          "place": round(at, 4), "pauses": [[round(at + a, 3), round(at + b, 3)] for a, b in tk["pauses"]]}
        longest = max(span(lang, cid) for lang in LANGS)
        return {"id": cid, "line": line["id"], "section": f"CH{line['chapter']}", "en": text["en"][cid]["caption"],
                "zh": text["zh"][cid]["caption"], "speech": {"start": round(speech_start, 3), "end": round(speech_start + longest, 3)},
                "speeches": both}

    cues, lines, t, prev_end = [], [], 0.0, -1e9
    for n, line in enumerate(SCRIPT["lines"]):
        l0 = on_frame(t)
        mine = []
        for k, c in enumerate(line["cues"]):
            if line["id"] == "CJ001":
                start = l0 + HOOK_FIRST if k == 0 else prev_end + HOOK_GAPS[k - 1]
            else:
                start = max(l0 + c["anchor"], prev_end + GAP_CUE)
            x = cue(c["id"], line, start)
            prev_end = x["speech"]["end"]
            mine.append(x)
        design = line["end"] - line["start"]
        last = n + 1 == len(SCRIPT["lines"])
        need = prev_end - l0 + (END_HOLD + END_FADE if last else TAIL)
        if line["id"] == "CJ001":
            push0 = mine[3]["speech"]["start"] - l0 - PUSH_LEAD
            design = push0 + PUSH_SECONDS + 0.5
        dur = max(design, need)
        l1 = on_frame(l0 + dur)
        lines.append({"id": line["id"], "chapter": line["chapter"], "start": l0, "end": l1, "design": round(design, 3),
                      "grew": round(max(0.0, l1 - l0 - design), 3), "screen": line["screen"]})
        cues += mine
        t = l1
    return cues, lines


# ------------------------------------------------------------------------------------------- the opening


def hook_plan(cues: list[dict], lines: list[dict]) -> dict:
    l0 = lines[0]["start"]
    c = [x for x in cues if x["line"] == "CJ001"]
    acc0 = c[1]["speech"]["start"] - l0                           # "Right now it's slowly speeding up…"
    acc1 = max(acc0 + 10.0, c[2]["speech"]["end"] - l0 - 0.3)     # 0.99 c by "…the stars are almost gone"
    push0 = c[3]["speech"]["start"] - l0 - PUSH_LEAD
    return {"seconds": round(lines[0]["end"] - l0, 3), "accelFrom": round(acc0, 3), "accelTo": round(acc1, 3),
            "pushAt": round(push0, 3), "orbitUntil": round(acc0 + 4.0, 3)}


def write_hook_plan(plan: dict) -> bool:
    body = ("// Written by scripts/cosmic-journey/build_timeline.py from the Louise takes: do not edit by hand.\n"
            "// The opening's schedule in seconds: sail (the camera circling to the chase) until accelFrom, speed up\n"
            "// gradually to 0.99 c by accelTo, the push-in to first person from pushAt (lens fixed).\n"
            f"export const HOOK = {json.dumps(plan)};\n")
    old = HOOK_PLAN.read_text() if HOOK_PLAN.exists() else ""
    if old != body:
        HOOK_PLAN.write_text(body)
        return True
    return False


# ------------------------------------------------------------------------------------------- shots


def clip_log(clip: str) -> list[dict] | None:
    path = PUB / "footage" / f"{clip}.json"
    return json.loads(path.read_text())["frames"] if path.exists() else None


def word_time(cue: dict, phrase: str | None, lang: str = "en") -> float:
    """When the phrase begins in this cue's take: its share of the text along the voiced span, moved to the nearest
    real pause within 0.8 s (the cut then falls in silence, before the phrase)."""
    s = cue["speeches"][lang]
    if phrase is None:
        return s["start"]
    text = cue[lang]
    k = text.find(phrase)
    assert k > 0, (cue["id"], phrase)
    est = s["start"] + (s["end"] - s["start"]) * k / len(text)
    near = [(abs((a + b) / 2 - est), (a + b) / 2) for a, b in s["pauses"] if abs((a + b) / 2 - est) <= 0.8]
    return min(near)[1] if near else est - 0.2


def build_shots(cues: list[dict], lines: list[dict]) -> tuple[list[dict], list[dict], list[dict], list[str]]:
    shots, labels, problems = [], [], []
    by_line = {l["id"]: l for l in lines}
    for line in lines:
        l0, l1 = line["start"], line["end"]
        if line["id"] == "CJ001":
            shots.append({"id": "CJ001-0-hook", "kind": "footage", "clip": "hook", "startFrame": frame(l0),
                          "endFrame": frame(l1), "fromFrame": 0, "fadeIn": 0})
            continue
        if line["id"] == "CJ002":
            mine = [c for c in cues if c["line"] == "CJ002"]
            starts = []
            for k, (clip, frm, cue_no, phrase) in enumerate(GLIMPSES):
                at = l0 if k == 0 else (mine[cue_no - 1]["speech"]["start"] - 0.4 if phrase is None else word_time(mine[cue_no - 1], phrase))
                starts.append(on_frame(at))
            starts.append(l1)
            for k, (clip, frm, _, _) in enumerate(GLIMPSES):
                shots.append({"id": f"CJ002-{k}-{clip}", "kind": "footage", "clip": clip, "startFrame": frame(starts[k]),
                              "endFrame": frame(starts[k + 1]), "fromFrame": frame(frm), "fadeIn": XFADE})
            continue
        plan = EDIT[line["id"]]
        for k, e in enumerate(plan):
            a = l0 + e["at"]
            b = l1 if k + 1 == len(plan) else l0 + e["at"] + e["dur"]
            shot = {"id": f"{line['id']}-{k}-{e.get('clip') or e.get('explainer')}", "kind": e["kind"],
                    "startFrame": frame(a), "endFrame": frame(b), "fadeIn": e.get("xfade", XFADE)}
            if e["kind"] == "footage":
                shot["clip"], shot["fromFrame"] = e["clip"], frame(e["frm"])
            else:
                shot["explainer"], shot["dur"] = e["explainer"], round(b - a, 4)
            shots.append(shot)
        if line["id"] in LABELS and line["screen"]:
            at, dur = LABELS[line["id"]]
            labels.append({"text": line["screen"], "line": line["id"], "startFrame": frame(l0 + at), "endFrame": frame(l0 + at + dur)})
    # CJ302 shows nothing of its own: the jump runs on under it
    shots.sort(key=lambda s: s["startFrame"])
    for a, b in zip(shots, shots[1:]):
        if b["startFrame"] < a["startFrame"]:
            raise SystemExit(f"{b['id']} starts before {a['id']}")
        a["endFrame"] = max(a["endFrame"], b["startFrame"] + b["fadeIn"])   # run on under the next one's fade-in
    shots[0]["fadeIn"] = 0
    total = lines[-1]["end"]
    shots[-1]["endFrame"] = frame(total)
    # black: CJ302's last seconds to black, CJ401 up from it; the film's end
    a_id, a_s, b_id, b_s = BLACK
    fades = [{"kind": "toBlack", "startFrame": frame(by_line[a_id]["end"] - a_s), "endFrame": frame(by_line[a_id]["end"])},
             {"kind": "fromBlack", "startFrame": frame(by_line[b_id]["start"]), "endFrame": frame(by_line[b_id]["start"] + b_s)},
             {"kind": "toBlack", "startFrame": frame(total - END_FADE), "endFrame": frame(total)}]
    # footage long enough (1x, no freeze)
    for s in shots:
        if s["kind"] != "footage":
            continue
        log = clip_log(s["clip"])
        need = s["fromFrame"] + (s["endFrame"] - s["startFrame"])
        if log is None:
            problems.append(f"{s['id']}: footage/{s['clip']} not captured yet")
        elif need > len(log):
            problems.append(f"{s['id']}: needs {need} frames of {s['clip']} (to {need / FPS:.2f} s), the take has {len(log)}")
    # numeric cards true on every frame they show
    for line_id, (clip, ok, what) in LABEL_CHECKS.items():
        cue = next(c for c in labels if c["line"] == line_id)
        log = clip_log(clip) or []
        bad = []
        for f in range(cue["startFrame"], cue["endFrame"]):
            shot = next((s for s in shots if s["kind"] == "footage" and s.get("clip") == clip and s["startFrame"] <= f < s["endFrame"]), None)
            if shot is None:
                continue
            n = shot["fromFrame"] + f - shot["startFrame"]
            if n >= len(log) or not ok(log[n]):
                bad.append(f)
        if bad:
            problems.append(f"{line_id}: {cue['text']!r} shown on {len(bad)} frames where it is not yet true ({what}), first at {bad[0] / FPS:.2f} s")
    return shots, labels, fades, problems


def tour_plan(cues: list[dict], lines: list[dict]) -> dict:
    """The tour's clock (stage/todayUniverse.js runs on its own seconds, TOUR_SECONDS = 57): each cj504 cue's start in
    the film ↔ its anchor on the ride (when its subject is on screen), straight on at 1× after the last one. A take
    longer than its slot only holds the ride back; it never makes the picture run ahead of the words."""
    line = next(l for l in lines if l["id"] == "CJ504")
    l0, length = line["start"], line["end"] - line["start"]
    script = next(l for l in SCRIPT["lines"] if l["id"] == "CJ504")
    anchors = [[0.0, 0.0]]
    for c, sc in zip([x for x in cues if x["line"] == "CJ504"], script["cues"]):
        anchors.append([round(c["speech"]["start"] - l0, 3), sc["anchor"]])
    t_last, r_last = anchors[-1]
    anchors.append([round(length + 2.0, 3), round(r_last + (length + 2.0 - t_last), 3)])
    return {"seconds": round(length + 2.0, 3), "pushAt": TOUR_PUSH_AT, "anchors": anchors}


def write_tour_plan(plan: dict) -> bool:
    body = ("// Written by scripts/cosmic-journey/build_timeline.py from the Louise takes: do not edit by hand.\n"
            "// The pretend tour home: [film seconds, ride seconds] anchors (each cj504 cue on its subject), the push-in.\n"
            f"export const TOUR = {json.dumps(plan)};\n")
    old = TOUR_PLAN.read_text() if TOUR_PLAN.exists() else ""
    if old != body:
        TOUR_PLAN.write_text(body)
        return True
    return False


def check_tour(plan: dict) -> list[str]:
    """The tour's capture against its plan: long enough, and on the plan's ride clock at every anchor (a capture of an
    older plan fails here; recapture: node scripts/cosmic-journey/capture.mjs tour)."""
    log = clip_log("tour")
    if log is None:
        return ["tour: not captured yet (node scripts/cosmic-journey/capture.mjs tour)"]
    out = []
    if len(log) < frame(plan["seconds"]):
        out.append(f"tour: the take has {len(log)} frames, the plan needs {frame(plan['seconds'])}: recapture it")
    for t, ride in plan["anchors"][1:-1]:
        k = frame(t)
        if k >= len(log) or abs(log[k]["readout"].get("tour", -1) - ride) > 0.05:
            out.append(f"tour: at {t:.2f} s the take is not at ride {ride} s (an older plan): recapture it")
            break
    return out


def check_hook(plan: dict) -> list[str]:
    """The opening's capture against its plan: sailing slowly before the speed-up, 0.99 c by its end, the plan's
    length; a capture of an older plan fails here (recapture: node scripts/cosmic-journey/capture.mjs hook)."""
    log = clip_log("hook")
    if log is None:
        return ["hook: not captured yet (node scripts/cosmic-journey/capture.mjs hook)"]
    out = []
    if len(log) < frame(plan["seconds"]):
        out.append(f"hook: the take has {len(log)} frames, the plan needs {frame(plan['seconds'])}: recapture it")
    fast = [f for f in log[: frame(plan["accelFrom"])] if math.tanh(f["phi"]) > 0.2]
    if fast:
        out.append(f"hook: faster than 0.2 c at {fast[0]['t']:.2f} s, before the speed-up begins ({plan['accelFrom']} s)")
    k = frame(plan["accelTo"])
    if k >= len(log) or log[k]["gamma"] < 7.08:
        out.append(f"hook: not at 0.99 c by {plan['accelTo']} s (the plan): recapture it")
    return out


# ------------------------------------------------------------------------------------------- music


def music_bed(total: float, lines: list[dict]) -> tuple[np.ndarray, dict]:
    starts = {l["id"]: l["start"] for l in lines}
    n = round(total * SR)
    bed = np.zeros((n, 2), np.float32)
    plan = {"source": "see build_timeline.py MUSIC", "credits": MUSIC_CREDITS, "segments": []}
    for k, (name, piece, line_id) in enumerate(MUSIC):
        src = ffmpeg_decode(name, SR, 2)
        a = starts[line_id] - (MUSIC_IN / 2 if k else 0.0)       # the new piece fades in across the change
        b = starts[MUSIC[k + 1][2]] + MUSIC_OUT / 2 if k + 1 < len(MUSIC) else total
        k0, k1 = round(a * SR), min(n, round(b * SR))
        length = k1 - k0
        if length > len(src):
            raise SystemExit(f"{name.name} ({len(src) / SR:.1f} s) is shorter than its part of the film ({length / SR:.1f} s)")
        seg = src[:length].copy()
        level = lufs_of(data=seg)
        piece_gain = 10 ** ((max(min(level, PIECE_LUFS), PIECE_FLOOR) - level) / 20)
        seg *= piece_gain
        if k:
            fin = round(MUSIC_IN * SR)
            seg[:fin] *= (np.linspace(0, 1, fin, dtype=np.float32) ** 2)[:, None]
        if k + 1 < len(MUSIC):
            fout = round(MUSIC_OUT * SR)
            seg[-fout:] *= (np.linspace(1, 0, fout, dtype=np.float32) ** 2)[:, None]
        bed[k0:k1] += seg
        plan["segments"].append({"piece": piece, "file": str(name.relative_to(DATA_ROOT)), "sha256": hashlib.sha256(name.read_bytes()).hexdigest(), "film": [round(a, 3), round(b, 3)],
                                 "from_file": [0.0, round(length / SR, 3)], "gain_db": round(20 * math.log10(piece_gain), 2),
                                 "fade_in": [round(a, 3), round(a + MUSIC_IN, 3)] if k else None,
                                 "fade_out": [round(b - MUSIC_OUT, 3), round(b, 3)] if k + 1 < len(MUSIC) else None})
    return bed, plan


def mix(lang: str, cues: list[dict], takes: dict, total: float, bed: np.ndarray, bed_lufs: float, audio: Path) -> dict:
    """Voice and ducked music as stems on the film clock (48 kHz stereo), the film gain on both, then their sum."""
    n = round(total * SR)
    v = np.zeros(n, np.float32)
    for c in cues:
        a = takes[lang][c["id"]]["audio"]
        k = round(c["speeches"][lang]["place"] * SR)
        lo = max(0, k)
        v[lo: k + len(a)] += a[lo - k: n - k]
    gain = 1.0
    silent = float(np.abs(v).max()) < 1e-6
    with tempfile.TemporaryDirectory() as tmp:
        env_path = Path(tmp) / "env.wav"
        for _ in range(1 if silent else 3):
            activity = ducking.speech_cues(v * gain, SR)
            activity += [{"speech": {"start": c["speeches"][lang]["end"], "end": c["speeches"][lang]["end"] + DUCK_HOLD[(lang, c["id"])]}}
                         for c in cues if (lang, c["id"]) in DUCK_HOLD]
            ducking.envelope(activity, total, bed_lufs, env_path, gap_db=GAP_DB, min_gap=MIN_GAP)
            env, rate = sf.read(str(env_path), dtype="float32")
            g = np.interp(np.arange(n) / SR * rate, np.arange(len(env)), env).astype(np.float32)
            music = bed * g[:, None]
            music = ducking.limit_under_voice(music, v * gain, SR).astype(np.float32)
            assert np.isfinite(music).all(), "limit_under_voice returned non-finite samples"
            pre = np.repeat((v * gain)[:, None], 2, axis=1) + music * gain
            if not silent:
                gain *= 10 ** ((FILM_LUFS - lufs_of(data=pre)) / 20)
        voice_stem = np.repeat((v * gain)[:, None], 2, axis=1)
        raw = Path(tmp) / "voice.raw.wav"
        sf.write(str(raw), voice_stem, SR, subtype="FLOAT")
        lim = Path(tmp) / "voice.lim.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
                        f"alimiter=limit={10 ** (VOICE_CEILING_DB / 20):.5f}:attack=5:release=50:level=false:latency=true",
                        "-c:a", "pcm_f32le", str(lim)], check=True)
        voice_stem, _ = sf.read(str(lim), dtype="float32")
        voice_stem = voice_stem[:n] if len(voice_stem) >= n else np.pad(voice_stem, ((0, n - len(voice_stem)), (0, 0)))
    music_stem = (music * gain).astype(np.float32)
    total_mix = voice_stem + music_stem
    peak_db = 20 * math.log10(max(1e-9, float(np.abs(total_mix).max())))
    ceiling = 10 ** (MIX_CEILING_DB / 20)
    over = int(np.sum(np.abs(total_mix) > ceiling))
    total_mix = np.clip(total_mix, -0.999, 0.999)
    sf.write(str(audio / f"{lang}.wav"), voice_stem, SR, subtype="FLOAT")
    sf.write(str(audio / f"{lang}.music.wav"), music_stem, SR, subtype="FLOAT")
    mixed = audio / f"{lang}.mix.wav"
    if over:
        tmpmix = audio / f"{lang}.mix.unlimited.wav"
        sf.write(str(tmpmix), total_mix, SR, subtype="FLOAT")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmpmix), "-af",
                        f"alimiter=limit={ceiling:.5f}:attack=5:release=50:level=false:latency=true",
                        "-c:a", "pcm_f32le", str(mixed)], check=True)
        tmpmix.unlink()
    else:
        sf.write(str(mixed), total_mix, SR, subtype="FLOAT")
    speech = [round(s["speech"]["end"] - s["speech"]["start"], 3) for s in activity]
    return {"film_gain_db": round(20 * math.log10(gain), 2), "mix_lufs": round(lufs_of(mixed), 2), "sum_peak_dbfs": round(peak_db, 2),
            "samples_over_mix_ceiling": over, "voice_activity_spans": len(speech)}


# ------------------------------------------------------------------------------------------- captions
# (black-hole-ai's caption layout: scripts/qa/fmt.py's widths, two rows at most, split at sentences then commas)

ROW = {"en": 42, "zh": 22}


def width(s: str, lang: str) -> float:
    return len(s) if lang == "en" else sum(1 if re.match(r"[^\x00-\x7f]", ch) else 0.5 for ch in s)


def wrap(text: str, lang: str) -> list[str]:
    limit = ROW[lang]
    if width(text, lang) <= limit:
        return [text]
    marks = "，、：；。？！" if lang == "zh" else ",:;.?!"
    cuts = [k + 1 for k, ch in enumerate(text[:-1]) if ch in marks]
    pairs = [(text[:k].strip(), text[k:].strip()) for k in cuts]
    pairs = [(a, b) for a, b in pairs if width(a, lang) <= limit and width(b, lang) <= limit]
    if pairs:
        a, b = min(pairs, key=lambda p: abs(width(p[0], lang) - width(p[1], lang)))
        if min(width(a, lang), width(b, lang)) >= 0.3 * width(text, lang):
            return [a, b]
    if lang == "en":
        words, rows, cur = text.split(), [], ""
        for w in words:
            if cur and len(cur) + 1 + len(w) > limit:
                rows.append(cur)
                cur = w
            else:
                cur = f"{cur} {w}".strip()
        rows.append(cur)
    else:
        rows = []
        toks = re.findall(r"[A-Za-z0-9.*'’]+|\s+|.", text)
        cur_toks: list[str] = []
        for tok in toks:
            if width("".join(cur_toks) + tok, lang) > limit and "".join(cur_toks).strip():
                carry = []
                if tok in "，。？！；：、」）》":
                    carry = [cur_toks.pop()]
                rows.append("".join(cur_toks).rstrip())
                cur_toks = [t for t in carry + [tok] if t.strip() or carry]
            else:
                cur_toks.append(tok)
        rows.append("".join(cur_toks).strip())
    if len(rows) == 2 and lang == "en":
        words = text.split()
        best = min(range(1, len(words)), key=lambda k: max(len(" ".join(words[:k])), len(" ".join(words[k:]))))
        a, b = " ".join(words[:best]), " ".join(words[best:])
        if len(a) <= limit and len(b) <= limit:
            rows = [a, b]
    return rows


def pieces(text: str, lang: str) -> list[str]:
    ends, commas = (".?!;:", ",") if lang == "en" else ("。？！；：", "，、")

    def cut(s, marks):
        out, cur = [], ""
        for k, ch in enumerate(s):
            cur += ch
            if ch in marks and (lang == "zh" or k + 1 == len(s) or s[k + 1] == " "):
                out.append(cur.strip())
                cur = ""
        if cur.strip():
            out.append(cur.strip())
        return out

    def fits(s):
        rows = wrap(s, lang)
        if lang == "zh" and len(rows) == 2 and rows[0][-1] not in "，、：；。？！":
            return False
        return len(rows) <= 2

    def halves(s):
        if lang == "en":
            words = s.split()
            join = {"and", "by", "behind", "that", "where", "for", "to", "of", "the", "with", "in", "at"}
            mid = len(s) / 2
            best = min(range(1, len(words)), key=lambda k: abs(len(" ".join(words[:k])) - mid)
                       - (6 if words[k].lower() in join else 0))
            a, b = " ".join(words[:best]), " ".join(words[best:])
        else:
            toks = re.findall(r"[A-Za-z0-9.*'’]+|\s+|.", s)
            acc, best, bestd = "", 1, 1e9
            for k in range(1, len(toks)):
                acc += toks[k - 1]
                if toks[k] in "，。？！；：、」）" or toks[k].isspace():
                    continue
                d = abs(width(acc, lang) - width(s, lang) / 2)
                if d < bestd:
                    best, bestd = k, d
            a, b = "".join(toks[:best]).strip(), "".join(toks[best:]).strip()
        return [x for part in (a, b) for x in (halves(part) if not fits(part) else [part])]

    out = []
    for sentence in cut(text, ends):
        if fits(sentence):
            out.append(sentence)
        else:
            parts = cut(sentence, commas)
            merged = []
            for p in parts:
                if merged and fits(merged[-1] + ("" if lang == "zh" else " ") + p):
                    merged[-1] = merged[-1] + ("" if lang == "zh" else " ") + p
                else:
                    merged.append(p)
            for p in merged:
                out += halves(p) if not fits(p) else [p]
    final = []
    for p in out:
        if final and width(final[-1] + p, lang) <= ROW[lang] * 1.6 and fits(final[-1] + ("" if lang == "zh" else " ") + p):
            final[-1] = final[-1] + ("" if lang == "zh" else " ") + p
        else:
            final.append(p)
    assert all(fits(p) for p in final), [p for p in final if not fits(p)]
    return final


def srt_time(t: float) -> str:
    ms = max(0, round(t * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def captions(cues: list[dict], total: float) -> dict:
    """Each language's written words, timed to its own voice: a cue's pieces split its voiced span by length, each
    boundary moved to the nearest real pause within 0.8 s; no block overlaps the next."""
    DELIVERY.mkdir(parents=True, exist_ok=True)
    out = {}
    for name, lang in (("en", "en"), ("zh-Hans", "zh")):
        blocks = []
        for c in cues:
            s = c["speeches"][lang]
            parts = pieces(c[lang], lang)
            weights = [max(1.0, width(p, lang)) for p in parts]
            a, b = s["start"], s["end"]
            cuts, acc = [], 0.0
            for w in weights[:-1]:
                acc += w
                est = a + (b - a) * acc / sum(weights)
                near = [(abs((p0 + p1) / 2 - est), (p0 + p1) / 2) for p0, p1 in s["pauses"] if abs((p0 + p1) / 2 - est) <= 0.8]
                cuts.append(min(near)[1] if near else est)
            edges = [a, *sorted(cuts), b]
            for k, part in enumerate(parts):
                blocks.append([edges[k], edges[k + 1], part, k == len(parts) - 1])
        for k, blk in enumerate(blocks):
            nxt = blocks[k + 1][0] if k + 1 < len(blocks) else total
            if blk[3]:
                blk[1] = blk[1] + 0.5
            blk[1] = min(blk[1], nxt - 0.05, total)
        text = "\n".join(f"{k}\n{srt_time(a)} --> {srt_time(b)}\n" + "\n".join(wrap(part, lang)) + "\n"
                         for k, (a, b, part, _) in enumerate(blocks, 1))
        path = DELIVERY / f"{FILM}.{name}.srt"
        path.write_text(text, encoding="utf-8")
        out[lang] = {"file": str(path), "blocks": len(blocks)}
    return out


# ------------------------------------------------------------------------------------------- QA specs


def qa_specs(cues, rows, shots, fades, total, audio: Path) -> dict:
    QA.mkdir(parents=True, exist_ok=True)
    text = {lang: {r["id"]: r for r in rows[lang]} for lang in LANGS}
    spec_shots, transitions = [], []
    for s in shots:
        a, b = s["startFrame"] / FPS, s["endFrame"] / FPS
        if s["kind"] == "footage":
            # Shader renders, not camera footage: frame n is the ride's state n (capture.mjs), so no frame can stall or
            # repeat; where the state holds (the sky at rest, a finished zoom, the one point after the time jump) the
            # picture holds too, by design (v1, seen by the owner). The 3D chase camera moves past the ship's hull, a
            # foreground that dominates any whole-image motion estimate: reviewed, not failed.
            row = {"id": s["id"], "start": round(a, 3), "end": round(b, 3), "kind": "animation", "camera_motion": "review",
                   "note": f"shader render ({s['clip']}): frame n = state n, 3D chase/first-person camera; holds are held states"}
        else:
            row = {"id": s["id"], "start": round(a, 3), "end": round(b, 3), "kind": "animation", "camera_motion": False,
                   "note": f"explainer animation ({s.get('explainer')}): drawn SVG, a pure function of time"}
        spec_shots.append(row)
        fade = s.get("fadeIn", 0)
        if fade and a > 0:
            transitions.append([round(a, 3), round(a + fade / FPS, 3)])
    for f in fades:
        transitions.append([round(f["startFrame"] / FPS, 3), round(f["endFrame"] / FPS, 3)])
    black_mid = [f for f in fades if f["kind"] == "toBlack"][0]
    up = [f for f in fades if f["kind"] == "fromBlack"][0]
    planned_black = [[round(black_mid["startFrame"] / FPS, 3), round(up["endFrame"] / FPS, 3)],
                     [round(total - END_FADE, 3), round(total, 3)]]
    # Darkness the narration describes (the picture as in v1): the black between the point and the ship's rim after the
    # time jump ("The whole sky shrinks to one point of light ahead"), the dark ages ("Now the universe is dark… Our
    # mirror ship disappears into the darkness"), and the black sky behind a faster-than-light bubble ("the sky behind
    # goes black").
    at = {x["id"].split("-")[0]: x for x in shots}
    for line, clip_a, clip_b, why in DARK:
        sh = at[line]
        a = sh["startFrame"] / FPS - sh["fromFrame"] / FPS
        planned_black.append([round(a + clip_a, 3), round(min(a + clip_b, sh["endFrame"] / FPS), 3)])
    tour = json.loads(TOUR_PLAN.read_text().split("TOUR = ", 1)[1].rstrip().rstrip(";")) if DARK_TOUR else None
    for ride_a, ride_b, why in DARK_TOUR:
        sh = at["CJ504"]
        a = sh["startFrame"] / FPS - sh["fromFrame"] / FPS
        film_at = lambda r: next(t0 + (r - r0) * (t1 - t0) / (r1 - r0)                      # noqa: E731
                                 for (t0, r0), (t1, r1) in zip(tour["anchors"], tour["anchors"][1:]) if r <= r1 or (t1, r1) == tuple(tour["anchors"][-1]))
        planned_black.append([round(a + film_at(ride_a), 3), round(min(a + film_at(ride_b), sh["endFrame"] / FPS), 3)])
    specs = {}
    for track, lang in (("film", "en"), ("zh-track", "zh")):
        lines = []
        for c in cues:
            r = text[lang][c["id"]]
            s = c["speeches"][lang]
            row = {"id": c["id"], "lang": lang, "start": s["start"], "end": s["end"], "text": r["spoken"],
                   "question": "?" in r["spoken"] or "？" in r["spoken"]}
            if r["caption"] != r["spoken"]:
                row["caption"] = r["caption"]
            lines.append(row)
        spec = {
            "film": FILM if track == "film" else f"{FILM}.zh-track",
            "kind": "narrated",
            "lines": lines,
            "voice_audio": os.path.relpath(audio / f"{lang}.wav", QA),
            "music_source": os.path.relpath(audio / "music-source.wav", QA),
            "music_audio": os.path.relpath(audio / f"{lang}.music.wav", QA),
            "music": True,
            "loudness": {"lufs": -16, "tol": 0.5, "tp_max": -1.0},
            "format": {"width": 1920, "height": 1080, "fps": FPS, "duration": round(total, 3), "tol": 0.15},
            "captions": [{"path": os.path.relpath(DELIVERY / f"{FILM}.zh-Hans.srt", QA), "lang": "zh"},
                         {"path": os.path.relpath(DELIVERY / f"{FILM}.en.srt", QA), "lang": "en"}],
            "shots": spec_shots,
            "transitions": transitions,
            "planned_black": planned_black,
            "names": NAMES[lang],
        }
        path = QA / f"{track}.qa-spec.json"
        path.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        specs[track] = str(path)
    return specs


# ------------------------------------------------------------------------------------------- build


def build(placeholder: Path | None, audio_too: bool = True) -> None:
    rows = {lang: voice.load(lang) for lang in LANGS}
    assert [r["id"] for r in rows["en"]] == [r["id"] for r in rows["zh"]]
    takes, draft, warnings = load_takes(rows, placeholder)
    cues, lines = place_cues(rows, takes)
    total = lines[-1]["end"]
    plan = hook_plan(cues, lines)
    changed = write_hook_plan(plan)
    tour = tour_plan(cues, lines)
    tour_changed = write_tour_plan(tour)
    shots, labels, fades, problems = build_shots(cues, lines)
    problems = check_hook(plan) + check_tour(tour) + problems
    sections = []
    for ch in SCRIPT["chapters"]:
        first = next(l for l in lines if l["chapter"] == ch["n"])
        sections.append({"id": f"CH{ch['n']}", "zh": ch["title_zh"], "start": first["start"]})
    for k, s in enumerate(sections):
        s["end"] = sections[k + 1]["start"] if k + 1 < len(sections) else total
    tl = {"film": FILM, "fps": FPS, "durationSeconds": total, "durationInFrames": frame(total), "draft": draft,
          "deliverable": not draft and not problems and not warnings, "problems": problems, "takeWarnings": warnings,
          "hook": plan, "tour": tour, "sections": sections, "lines": lines, "shots": shots, "labels": labels, "fades": fades,
          "cues": cues, "script": SCRIPT["source"]}
    PUB.mkdir(parents=True, exist_ok=True)
    if audio_too:
        audio = PUB / "audio"
        audio.mkdir(parents=True, exist_ok=True)
        bed, music_plan = music_bed(total, lines)
        sf.write(str(audio / "music-source.wav"), bed, SR, subtype="FLOAT")
        bed_lufs = lufs_of(audio / "music-source.wav")
        tl["music"] = music_plan
        tl["mix"] = {lang: mix(lang, cues, takes, total, bed, bed_lufs, audio) for lang in LANGS}
        tl["captions"] = captions(cues, total)
        tl["qaSpecs"] = qa_specs(cues, rows, shots, fades, total, audio)
    tl["takes"] = {lang: {cid: {k: v for k, v in t.items() if k not in ("audio", "pauses")} for cid, t in takes[lang].items()} for lang in LANGS}
    (PUB / "timeline.json").write_text(json.dumps(tl, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{'DRAFT (placeholder takes) ' if draft else ''}{len(cues)} cues, {len(shots)} shots, {total:.2f} s "
          f"({int(total // 60)}:{total % 60:04.1f})")
    print(f"  hook plan {plan}{'  (CHANGED: recapture the hook)' if changed else ''}")
    print(f"  tour plan {tour}{'  (CHANGED: recapture the tour)' if tour_changed else ''}")
    for l in lines:
        if l["grew"] > 0:
            print(f"  {l['id']} grew {l['grew']:.2f} s past its v1 slot ({l['design']:.1f} s)")
    for s in sections:
        print(f"  {s['id']} {s['start']:7.2f} - {s['end']:7.2f}  {s['zh']}")
    if audio_too:
        for lang, m in tl["mix"].items():
            print(f"  {lang} mix: {m}")
        print(f"  music: {[(x['file'], x['film']) for x in tl['music']['segments']]}")
    for w in warnings:
        print("  ? " + w)
    for p in problems:
        print("  ! " + p)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--placeholder", type=Path, help="silent stand-in takes in this folder (never audio/); a draft")
    ap.add_argument("--no-audio", action="store_true", help="the timeline only (no stems, mixes, captions or specs)")
    args = ap.parse_args()
    build(args.placeholder.resolve() if args.placeholder else None, not args.no_audio)
