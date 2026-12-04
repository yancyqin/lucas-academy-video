"""Louise narration takes for the photon-journey film (docs/photon-journey/script-v2.json, one take per cue).

Copied from scripts/cosmic-journey/voice.py (the owner-confirmed Louise path of the cosmic-journey film, its sibling):
  zh  direct local Qwen3-TTS-12Hz-1.7B-Base-8bit ICL clone of profiles/louise/zh, no conversion afterwards.
  en  direct local CosyVoice3 with profiles/louise/en, zero-shot-instruct, one sentence of direction per chapter.
  Natural speed 1.0, no cloud TTS, no splicing, no padding, no trimming: a take is what the model produced (only a
  whole-take gain when its peak is over 0.88). Every try is kept; `manifest` copies the chosen take.

    W=/Users/yqin/repo/playground/lucas-academy-video/.claude/worktrees/photon-journey-film
    M=/Users/yqin/repo/playground/lucas-academy-media
    cd $W
    HF_HUB_OFFLINE=1 $M/.venv-tts-comparison/bin/python -B scripts/photon-journey/voice.py synth zh --fill 2
    HF_HUB_OFFLINE=1 $M/.conda/bin/python -B scripts/photon-journey/voice.py synth en --fill 2
    /Users/yqin/repo/playground/lucas-academy-video/.venv-align/bin/python -B scripts/photon-journey/voice.py check
    python3 -B scripts/photon-journey/voice.py manifest
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "docs/photon-journey/script-v4.json"
VERSION = "v04"
PITFALLS = json.loads((ROOT / "scripts/qa/pitfalls.json").read_text(encoding="utf-8"))


def beside(name: str) -> Path:
    """lucas-academy-media / lucas-academy-video-data sit beside the main checkout; from a worktree, further up."""
    for parent in ROOT.parents:
        if (parent / name).is_dir():
            return parent / name
    raise SystemExit(f"{name} not found beside {ROOT}")


MEDIA = beside("lucas-academy-media")
DATA = beside("lucas-academy-video-data") / f"photon-journey-20261202/{VERSION}"   # each version begins as a copy of the last one's audio/ and checks/
AUDIO = DATA / "audio"
CHECKS = DATA / "checks"
QWEN_BASE = MEDIA / "models/Qwen3-TTS-12Hz-1.7B-Base-8bit"
COSYVOICE = MEDIA / "models/Fun-CosyVoice3-0.5B"
LANGS = ("zh", "en")

# Spoken forms that differ from the caption (none yet: the script writes every number in words).
EXTRA_SPOKEN: dict[str, dict[str, list[tuple[str, str]]]] = {"en": {"pj000-1": [("3D", "three-D")]},
                                                         "zh": {"pj000-1": [("3D", "三D")], "pj007-9": [("π介子", "派介子")]}}

# English direction per chapter (CosyVoice zero-shot-instruct keeps the reference's own rhythm and timbre).
CURIOUS = "Please speak in a clear, friendly and curious voice, like explaining something wonderful to a ten-year-old."
AWED = "Please speak in a calm, softly awed and unhurried voice, like watching something amazing together."
EN_DIRECTION = {
    "CH-1": "Please speak in a bright, lively and friendly voice, like showing a curious child something you made together.",
    "CH0": "Please speak in a warm, lively voice, like opening an exciting story for a curious child.",
    "CH1": CURIOUS, "CH2": CURIOUS,
    "CH3": "Please speak in a clear voice with growing wonder, like sharing an amazing secret with a curious child.",
    "CH4": AWED,
    "CH5": "Please speak in a warm, gentle and thoughtful voice, like bringing a curious child home after a long adventure.",
}
EN_MODE = {s: "zero-shot-instruct" for s in EN_DIRECTION}
ZH_TEMPERATURE = 0.55          # memory-combined v09 / black-hole-ai (owner-approved direct Qwen Base Louise)
ZH_MAX_TOKENS = 2048

# Names Whisper spells its own way: a difference there is a listening question, never a fail on its own.
NAMES = {
    "en": ["Einstein's", "Ultraviolet", "X-ray", "gamma", "positron", "gluons", "quarks", "nebulas", "antiquark", "pion", "neutron"],
    "zh": ["爱因斯坦", "紫外", "伽马", "夸克", "胶子", "正电子", "质子", "星云", "反夸克", "派介子", "中子", "氢"],
}
# Pace on the speech span (first to last sound). en: words/s; zh: syllables/s (pace_units).
PACE = {"en": (2.2, 3.2), "zh": (3.0, 6.0)}

# Hand decisions after reading the ASR report (checks/asr.<lang>.json): (lang, cue) -> (take, reason).
# A reason starting "doubtful:" marks the line doubtful. Everything else: the first take that passes every check.
CHOICES: dict[tuple[str, str], tuple[int, str]] = {
    ("en", "pj007-2"): (7, "Take 2 (the first clean-looking take) was heard by both models as 'The cork flies'; take 7 is heard word for word (quark, gluons)."),
    ("zh", "pj003-5"): (5, "doubtful: v02 re-recorded takes 1-3; every take, old and new, is heard as 一声一缩 (shēng) and most as 亲原子: Louise's voice runs -n and -ng together. Take 5 (v01's) is the only one heard with 氢原子's syllables. Listen; if 伸 sounds like 声, reword (e.g. 一会儿拉长，一会儿缩短)."),
    ("en", "pj000-2"): (2, "Take 1 passes, but the second model heard it as 'Pick a sing'; take 2 is heard word for word by both."),
    ("en", "pj001-2"): (2, "Heard as 'And it's water.': its and it's sound the same. The first wording ('…and its water.', with a leading ellipsis) was read as 'Um, it's water'."),
}

# What ASR cannot settle: listen for these in the chosen take.
LISTEN: dict[tuple[str, str], list[str]] = {
    ("zh", "pj000-1"): ["AI read as the letters A I", "3D read 三D (sān D)"],
    ("en", "pj000-1"): ["A.I. and three-D"],
    ("zh", "pj003-5"): ["氢原子 qīng yuán zǐ", "一伸一缩 shēn (not shēng): v01's take 5 was doubtful, re-recorded for v02"],
    ("zh", "pj007-9"): ["π介子 read 派介子 pài jiè zǐ"],
    ("zh", "pj008-2"): ["十几万亿亿 as a number"],
    ("zh", "pj005-7"): ["去 qù (take 4 was heard as 取 qǔ)"],
    ("zh", "pj006-7"): ["E 等于 m c 的平方: the letters"],
    ("en", "pj003-5"): ["'note' (Whisper wrote 'node')"],
    ("en", "pj006-7"): ["E equals m c squared"],
}


# --------------------------------------------------------------------------------------------- the script

def sha(p) -> str:
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def lint(lang: str, ident: str, spoken: str) -> list[str]:
    hits = []
    for rule in PITFALLS[lang]["avoid"]:
        if ("text" in rule and rule["text"] in spoken) or ("pattern" in rule and re.search(rule["pattern"], spoken, re.I)):
            hits.append(f"{lang} {ident}: {rule['why']}")
    if re.search(r"\*|\w\.\w", spoken):
        hits.append(f"{lang} {ident}: a symbol or URL left in the spoken text")
    return hits


def load(lang: str) -> list[dict]:
    script = json.loads(SCRIPT.read_text(encoding="utf-8"))
    rows = []
    for line in script["lines"]:
        for cue in line["cues"]:
            rows.append({"id": cue["id"], "lang": lang, "section": f"CH{line['chapter']}", "line": line["id"],
                         "caption": cue[lang]})
    assert len({r["id"] for r in rows}) == len(rows)
    by_id = {r["id"]: r for r in rows}
    for r in rows:
        r["spoken"] = r["caption"]
        r["spoken_forms"] = []
    for ident, pairs in EXTRA_SPOKEN[lang].items():
        r = by_id[ident]
        for written, said in pairs:
            assert r["spoken"].count(written) == 1, (lang, ident, written)
            r["spoken"] = r["spoken"].replace(written, said)
            r["spoken_forms"].append({"written": written, "spoken": said, "source": "voice.py EXTRA_SPOKEN"})
    problems = [h for r in rows for h in lint(lang, r["id"], r["spoken"])]
    assert not problems, problems
    return rows


def both() -> dict[str, list[dict]]:
    out = {lang: load(lang) for lang in LANGS}
    assert [r["id"] for r in out["en"]] == [r["id"] for r in out["zh"]]
    return out


def seed_for(lang: str, ident: str, take: int) -> int:
    m = re.fullmatch(r"pj(\d{3})-(\d+)", ident)
    assert m, ident
    return 1202_000_000 + (0 if lang == "zh" else 10_000_000) + int(m[1]) * 1000 + int(m[2]) * 10 + take


def take_path(lang: str, ident: str, take: int) -> Path:
    return AUDIO / lang / "takes" / f"{ident}.take{take}.wav"


def config_for(row: dict, take: int) -> dict:
    lang = row["lang"]
    profile = MEDIA / f"profiles/louise/{lang}/profile.json"
    p = json.loads(profile.read_text())
    assert p["consent"], profile
    ref = profile.parent / p["reference_audio"]
    common = dict(id=row["id"], lang=lang, section=row["section"], caption=row["caption"], spoken=row["spoken"],
                  voice=f"louise/{lang}", profile=str(profile.relative_to(MEDIA)), profile_sha256=sha(profile),
                  reference_sha256=sha(ref), take=take, seed=seed_for(lang, row["id"], take), speed=1.0,
                  cloud_requests=0, voice_conversion=False)
    if lang == "zh":
        return dict(common, engine="direct local Qwen3-TTS Base ICL (mlx_audio)", model=QWEN_BASE.name,
                    mode="icl", instruction=None, lang_code="Chinese", temperature=ZH_TEMPERATURE,
                    max_tokens=ZH_MAX_TOKENS)
    mode = EN_MODE[row["section"]]
    return dict(common, engine="direct local CosyVoice3 (lucas_media.cosyvoice_engine)", model=COSYVOICE.name,
                mode=mode, instruction=EN_DIRECTION[row["section"]] if mode == "zero-shot-instruct" else None,
                temperature=None)


# ----------------------------------------------------------------------------------------------- voicing

def speech_span(a, sr: int) -> dict:
    """Where the sound is (10 ms frames within 35 dB of the loud frames), and how each end of the file sounds."""
    import numpy as np
    hop = int(sr * 0.01)
    n = len(a) // hop
    e = np.sqrt((a[: n * hop].astype(np.float64).reshape(n, hop) ** 2).mean(axis=1)) + 1e-9
    ref = float(np.percentile(e, 95))
    loud = np.flatnonzero(e > ref * 10 ** (-35 / 20))
    start, end = loud[0] * hop / sr, (loud[-1] + 1) * hop / sr
    db = lambda x: float(20 * np.log10(max(float(np.sqrt(np.mean(np.square(x, dtype=np.float64)))), 1e-9) / ref))
    w = int(sr * 0.03)
    return dict(speech_start=round(start, 3), speech_end=round(end, 3), speech_seconds=round(end - start, 3),
                lead_silence=round(start, 3), tail_silence=round(len(a) / sr - end, 3),
                first_30ms_db_vs_speech=round(db(a[:w]), 1), last_30ms_db_vs_speech=round(db(a[-w:]), 1))


def edge_sounds(a, sr: int) -> tuple[list[str], list[str]]:
    """An isolated sound before the first word or after the last one, apart from the speech by >= 0.15 s of silence
    (10 ms frames, -40 dB vs the loud frames). Up to 50 ms it is a tick/pop (flag: retake); longer is usually a
    breath (note: listen). Returns (flags, notes)."""
    import numpy as np
    hop = sr // 100
    n = len(a) // hop
    e = np.sqrt((a[: n * hop].astype(np.float64).reshape(n, hop) ** 2).mean(axis=1)) + 1e-9
    ref = np.percentile(e, 95)
    loud = 20 * np.log10(e / ref) > -40
    segs, k = [], 0
    while k < n:
        if loud[k]:
            j = k
            while j < n and loud[j]:
                j += 1
            segs.append((k, j))
            k = j
        else:
            k += 1
    flags, notes = [], []
    if len(segs) < 2:
        return flags, notes
    for where, s, apart in (("before the first word", segs[0], segs[1][0] - segs[0][1]),
                            ("after the last word", segs[-1], segs[-1][0] - segs[-2][1])):
        if s[1] - s[0] <= 20 and apart >= 15:
            peak = 20 * np.log10(e[s[0]:s[1]].max() / ref)
            text = f"{(s[1] - s[0]) * 10} ms sound {where} at {s[0] / 100:.2f} s ({peak:.0f} dB vs speech, {apart / 100:.2f} s apart)"
            (flags if s[1] - s[0] <= 5 else notes).append(text)
    return flags, notes


def pace_units(row: dict) -> int:
    if row["lang"] == "en":
        return len(re.findall(r"[A-Za-z0-9']+", row["spoken"].replace("-", " ")))
    # zh: syllables. A Chinese character is one; an English word counts its vowel groups (academy 3, Journey 2).
    latin = re.findall(r"[A-Za-z]+", row["spoken"])
    return len(re.findall(r"[一-鿿]", row["spoken"])) + sum(max(1, len(re.findall(r"[aeiou]+", w.lower()))) for w in latin)


def own_flags(row: dict, d: dict) -> list[str]:
    """What the audio itself says, before anyone listens: abrupt ends (a cut word Whisper would fill in), pace."""
    flags = []
    if d["last_30ms_db_vs_speech"] > -30 or d["tail_silence"] < 0.02:
        flags.append(f"ends abruptly (last 30 ms {d['last_30ms_db_vs_speech']} dB vs speech, {d['tail_silence']} s after the last sound)")
    if d["first_30ms_db_vs_speech"] > -30:
        flags.append(f"starts abruptly (first 30 ms {d['first_30ms_db_vs_speech']} dB vs speech)")
    lo, hi = PACE[row["lang"]]
    if not lo <= d["pace"] <= hi:
        flags.append(f"pace {d['pace']} {'words' if row['lang'] == 'en' else 'units'}/s outside {lo}-{hi}")
    return flags


class Voice:
    def __init__(self, lang: str):
        self.lang = lang
        self.engine = None

    def load(self):
        os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        profile = MEDIA / f"profiles/louise/{self.lang}/profile.json"
        self.profile = json.loads(profile.read_text())
        assert self.profile["consent"]
        self.ref = profile.parent / self.profile["reference_audio"]
        if self.lang == "zh":
            from mlx_audio.tts.utils import load_model
            self.engine = load_model(str(QWEN_BASE))
            return
        import torch
        from functools import wraps
        sys.path.insert(0, str(MEDIA / "src"))
        from lucas_media.cosyvoice_engine import CosyVoiceEngine
        torch.set_num_threads(4)
        torch.set_num_interop_threads(1)
        engine = CosyVoiceEngine(profile)
        if torch.backends.mps.is_available():     # the flow on the GPU, as memory-combined v09
            original = engine.model.model.flow.inference
            engine.model.model.flow.to("mps")

            @wraps(original)
            def mps_flow(**kwargs):
                mel, extra = original(**{k: v.to("mps") if isinstance(v, torch.Tensor) else v for k, v in kwargs.items()})
                return mel.cpu(), extra
            engine.model.model.flow.inference = mps_flow
        frontend = engine.model.frontend          # the reference's tokens/features once, not per line
        for key in ["_extract_speech_token", "_extract_speech_feat", "_extract_spk_embedding"]:
            method, cache = getattr(frontend, key), {}

            def cached(path, *args, _method=method, _cache=cache, **kwargs):
                if str(path) != str(engine.reference_audio):
                    return _method(path, *args, **kwargs)
                if "value" not in _cache:
                    _cache["value"] = _method(path, *args, **kwargs)
                return _cache["value"]
            setattr(frontend, key, cached)
        self.engine = engine

    def synth(self, config: dict):
        import numpy as np
        if self.engine is None:
            self.load()
        if self.lang == "zh":
            import mlx.core as mx
            mx.random.seed(config["seed"])
            chunks = list(self.engine.generate(text=config["spoken"], ref_audio=str(self.ref),
                                               ref_text=self.profile["reference_text"], lang_code="Chinese",
                                               temperature=config["temperature"], max_tokens=config["max_tokens"],
                                               stream=False))
            assert chunks, config["id"]
            a = np.concatenate([np.asarray(c.audio, dtype=np.float32).reshape(-1) for c in chunks])
            sr, tokens = chunks[0].sample_rate, sum(c.token_count for c in chunks)
            mx.clear_cache()
            return a, sr, tokens
        import torch
        torch.manual_seed(config["seed"])
        with torch.inference_mode():
            a, sr, mode = self.engine.synthesize(config["spoken"], target_language="en", mode=config["mode"],
                                                 speed=1.0, instruction=config["instruction"] or "")
        assert mode == config["mode"], (mode, config["mode"])
        return a.detach().cpu().numpy().reshape(-1).astype(np.float32), sr, None


def cmd_synth(lang: str, take: int, only: set[str], fill: int = 0):
    import numpy as np
    import soundfile as sf
    rows = both()[lang]
    unknown = only - {r["id"] for r in rows}
    assert not unknown, unknown
    voice = Voice(lang)
    (AUDIO / lang / "takes").mkdir(parents=True, exist_ok=True)
    made = cached = 0
    jobs = []
    for row in rows:
        if only and row["id"] not in only:
            continue
        if not fill:
            jobs.append((row, take))
            continue
        # a reworded or new line: takes of its current wording, up to `fill`, at numbers no earlier try has used
        metas = sorted((AUDIO / lang / "takes").glob(f"{row['id']}.take*.json"))
        current = [m for m in metas if json.loads(m.read_text())["config"]["spoken"] == row["spoken"]]
        used = {int(m.stem.split("take")[1]) for m in metas}
        n, k = len(current), 1
        while n < fill:
            while k in used:
                k += 1
            assert k <= 9, (lang, row["id"], "out of take numbers")
            jobs.append((row, k))
            used.add(k)
            n += 1
    print(f"{lang}: {len(jobs)} takes to make", flush=True)
    for row, take in jobs:
        p = take_path(lang, row["id"], take)
        meta = p.with_suffix(".json")
        config = config_for(row, take)
        if p.exists() or meta.exists():
            d = json.loads(meta.read_text())
            assert d["config"] == config, f"{p.name} exists with other settings; never overwrite a take (use a new take or version)"
            assert d["sha256"] == sha(p), f"{p.name} changed on disk"
            print("CACHED", lang, p.name, flush=True)
            cached += 1
            continue
        began = time.monotonic()
        a, sr, tokens = voice.synth(config)
        seconds = len(a) / sr
        assert len(a) and np.isfinite(a).all() and float(np.abs(a).max()) > 0.005, (row["id"], "empty or not finite")
        assert 0.5 < seconds < 45, (row["id"], seconds)
        gain = min(1.0, 0.88 / float(np.abs(a).max()))
        a = a * gain
        sf.write(p, a, sr, subtype="PCM_24")
        d = dict(config=config, sha256=sha(p), seconds=round(seconds, 3), sample_rate=sr, whole_take_gain=round(gain, 4),
                 token_count=tokens, elapsed_seconds=round(time.monotonic() - began, 1), **speech_span(a, sr))
        d["pace_units"] = pace_units(row)
        d["pace"] = round(d["pace_units"] / d["speech_seconds"], 2)
        d["flags"] = own_flags(row, d)
        meta.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
        made += 1
        print(f"TAKE {lang} {p.name} {d['seconds']:.2f}s speech {d['speech_seconds']:.2f}s pace {d['pace']} "
              f"in {d['elapsed_seconds']}s {'; '.join(d['flags'])}", flush=True)
    print(f"{lang} take {take}: {made} new, {cached} cached", flush=True)


# ----------------------------------------------------------------------------------------------- listening

def takes_of(lang: str) -> list[tuple[dict, Path, dict]]:
    out = []
    rows = {r["id"]: r for r in load(lang)}
    for meta in sorted((AUDIO / lang / "takes").glob("*.take*.json")):
        d = json.loads(meta.read_text())
        row = rows.get(d["config"]["id"])
        if row is None:
            continue                      # a take of a cue the owner cut (script_v2.py OWNER_CUT): kept on disk, not checked
        if d["config"]["spoken"] != row["spoken"]:
            continue                      # a take of an older script line
        out.append((row, meta.with_suffix(".wav"), d))
    return out


def cmd_check():
    """Each language's takes laid end to end (1 s apart) and put through scripts/qa/narration.py's check, the same
    rules the film's final QA uses: Whisper medium, a second model (small) on numbers, negations and the pitfalls
    list, a verbatim pass for repeats (en), pauses, clicks, pace and level against the takes' own median."""
    import numpy as np
    sys.path.insert(0, str(ROOT / "scripts/qa"))
    import narration
    from common import decode_audio, worst
    CHECKS.mkdir(parents=True, exist_ok=True)
    listener = narration.Listener(CHECKS / "whisper-cache.json")
    for lang in LANGS:
        entries = takes_of(lang)
        if not entries:
            continue
        gap = np.zeros(narration.SR, np.float32)
        pieces, lines, t = [gap], [], len(gap) / narration.SR
        for row, wav, d in entries:
            a = decode_audio(wav, narration.SR)
            span = speech_span(a, narration.SR)
            line = {"id": f"{row['id']}.take{d['config']['take']}", "lang": lang, "text": row["spoken"],
                    "start": round(t + span["speech_start"], 3), "end": round(t + span["speech_end"], 3)}
            if row["caption"] != row["spoken"]:
                line["caption"] = row["caption"]
            lines.append(line)
            pieces += [a, gap]
            t += (len(a) + len(gap)) / narration.SR
        played = np.concatenate(pieces)
        spec = {"lines": lines, "names": NAMES[lang]}
        print(f"--- {lang}: {len(lines)} takes", flush=True)
        try:
            results, _ = narration.check(spec, played, played, listener, log=lambda s: print(s, flush=True))
        finally:
            listener.save()
        # Takes of an earlier wording are not listened to again; their last report stays (manifest: superseded).
        old = CHECKS / f"asr.{lang}.json"
        report = {k: v for k, v in (json.loads(old.read_text()) if old.exists() else {}).items()
                  if k not in {line["id"] for line in lines}}
        import soundfile as sf
        for (row, wav, d), r in zip(entries, results):
            edge_flags, edge_notes = edge_sounds(*sf.read(wav, dtype="float32"))
            report[r["id"]] = {"sha256": d["sha256"], "spoken": row["spoken"], "verdict": worst(p["verdict"] for p in r["problems"]),
                               "edge_flags": edge_flags, "edge_notes": edge_notes, "heard": r["heard"], "heard_second": r.get("heard_second") or r.get("second_agrees"),
                               "ratio": r["ratio"], "errs": r["errs"], "diff": [x for x in r["diff"] if x["op"] != "equal"],
                               "problems": r["problems"], "pace_vs_whisper": r.get("pace")}
        (CHECKS / f"asr.{lang}.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        print(f"wrote {CHECKS / f'asr.{lang}.json'}", flush=True)


# ----------------------------------------------------------------------------------------------- choosing

RANK = {"pass": 0, "unsure": 1, "fail": 2}


def cmd_manifest():
    lines, totals = [], {}
    for lang in LANGS:
        asr = json.loads((CHECKS / f"asr.{lang}.json").read_text())
        rows = load(lang)
        for row in rows:
            tries, superseded = [], []
            for meta in sorted((AUDIO / lang / "takes").glob(f"{row['id']}.take*.json"), key=lambda p: int(p.stem.split("take")[1])):
                d = json.loads(meta.read_text())
                if d["config"]["spoken"] != row["spoken"]:      # a try of an earlier wording: kept, listed, never chosen
                    a = asr.get(f"{row['id']}.take{d['config']['take']}", {})
                    superseded.append({"take": d["config"]["take"], "seed": d["config"]["seed"], "spoken": d["config"]["spoken"],
                                       "file": str(meta.with_suffix(".wav").relative_to(DATA)), "seconds": d["seconds"],
                                       "sha256": d["sha256"], "asr_verdict": a.get("verdict"), "heard": a.get("heard")})
                    continue
                key = f"{row['id']}.take{d['config']['take']}"
                a = asr.get(key)
                assert a and a["sha256"] == d["sha256"], f"{lang} {key} has not been checked (run check)"
                tries.append((d, meta.with_suffix(".wav"), a))
            assert tries, (lang, row["id"])
            manual = CHOICES.get((lang, row["id"]))
            for t in tries:   # what the audio itself says, under the current rules: pace, abrupt ends, edge ticks
                t[0]["pace_units"] = pace_units(row)
                t[0]["pace"] = round(t[0]["pace_units"] / t[0]["speech_seconds"], 2)
                t[0]["flags"] = own_flags(row, t[0]) + t[2]["edge_flags"]
            clean = [t for t in tries if t[2]["verdict"] == "pass" and not t[0]["flags"]]
            if manual:
                chosen = next(t for t in tries if t[0]["config"]["take"] == manual[0])
                reason, status = manual[1], "doubtful" if manual[1].startswith("doubtful:") else "pass (reviewed)"
            elif clean:
                chosen, reason, status = clean[0], "first take to pass every automatic check", "pass"
            else:
                chosen = min(tries, key=lambda t: (RANK[t[2]["verdict"]], len(t[0]["flags"]), -t[2]["ratio"]))
                reason, status = "no take passed every check; best of the tries kept", "doubtful"
            d, wav, a = chosen
            out = AUDIO / lang / f"{row['id']}.wav"
            shutil.copyfile(wav, out)
            assert sha(out) == d["sha256"]
            c = d["config"]
            lines.append({
                "id": row["id"], "lang": lang, "section": row["section"], "line": row["line"], "caption": row["caption"],
                "spoken": row["spoken"], "spoken_forms": row["spoken_forms"], "file": str(out.relative_to(DATA)),
                "engine": c["engine"], "model": c["model"], "mode": c["mode"], "instruction": c["instruction"],
                "reference_profile": {"voice": c["voice"], "profile": c["profile"], "profile_sha256": c["profile_sha256"],
                                      "reference_sha256": c["reference_sha256"]},
                "seed": c["seed"], "settings": {k: c.get(k) for k in ("speed", "temperature", "max_tokens", "lang_code")
                                                if c.get(k) is not None} | {"cloud_requests": 0, "voice_conversion": False},
                "seconds": d["seconds"], "speech_seconds": d["speech_seconds"], "pace": d["pace"], "sample_rate": d["sample_rate"],
                "whole_take_gain": d["whole_take_gain"], "sha256": d["sha256"],
                "asr": {"medium": a["heard"], "second": a["heard_second"], "verdict": a["verdict"], "ratio": a["ratio"],
                        "differences": a["diff"], "problems": [f"{p['verdict']}: {p['title']} {p['detail']}".strip() for p in a["problems"]]},
                "own_flags": d["flags"], "edge_notes": a["edge_notes"], "listen_for": LISTEN.get((lang, row["id"]), []),
                "status": status, "chosen_take": c["take"], "why": reason,
                "takes": [{"take": t[0]["config"]["take"], "seed": t[0]["config"]["seed"], "file": str(t[1].relative_to(DATA)),
                           "seconds": t[0]["seconds"], "sha256": t[0]["sha256"], "asr_verdict": t[2]["verdict"],
                           "heard": t[2]["heard"], "own_flags": t[0]["flags"]} for t in tries],
                "superseded_takes": superseded,
            })
        mine = [l for l in lines if l["lang"] == lang]
        totals[lang] = {"lines": len(mine), "file_seconds": round(sum(l["seconds"] for l in mine), 2),
                        "speech_seconds": round(sum(l["speech_seconds"] for l in mine), 2),
                        "doubtful": [l["id"] for l in mine if l["status"] == "doubtful"]}
    manifest = {"film": "photon-journey", "version": VERSION, "generated": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                "script": str(SCRIPT.relative_to(ROOT)), "generator": "scripts/photon-journey/voice.py",
                "path": {"zh": "direct local Qwen3-TTS-12Hz-1.7B-Base-8bit ICL, profiles/louise/zh, no conversion",
                         "en": "direct local CosyVoice3 (Fun-CosyVoice3-0.5B) zero-shot-instruct, profiles/louise/en"},
                "notes": ["Chinese delivery is not steered per section: the Qwen Base ICL path has no instruction input.",
                          "ASR passing is not proof of clean sound: polyphones, digit-by-digit Chinese years and timbre need listening."],
                "totals": totals, "lines": lines}
    (AUDIO / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    for lang in LANGS:
        print(lang, totals[lang])
    for l in lines:
        print(f"{l['lang']} {l['id']} take{l['chosen_take']} {l['seconds']:.2f}s {l['status']} {l['asr']['verdict']} {l['own_flags'] or ''}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("synth")
    s.add_argument("lang", choices=LANGS)
    s.add_argument("--take", type=int, default=1, choices=range(1, 10))   # 1-3 per wording; a reworded line goes on at 4, 7
    s.add_argument("--only", default="")
    s.add_argument("--fill", type=int, default=0, help="make sure every cue has this many takes of its current wording")
    sub.add_parser("check")
    sub.add_parser("manifest")
    sub.add_parser("script")
    args = ap.parse_args()
    if args.cmd == "synth":
        cmd_synth(args.lang, args.take, set(args.only.split(",")) - {""}, args.fill)
    elif args.cmd == "check":
        cmd_check()
    elif args.cmd == "manifest":
        cmd_manifest()
    else:
        for lang, rows in both().items():
            for r in rows:
                print(lang, r["id"], r["section"], r["spoken"] if r["spoken"] == r["caption"] else f"{r['spoken']}   [caption: {r['caption']}]")


if __name__ == "__main__":
    main()
