"""Louise narration takes for the cosmic-journey film (docs/cosmic-journey/script-v2.json, one take per cue).

Owner, 2026-11-30: "可以录旁白了，都用Louise" (record the narration now, all Louise). Copied from
scripts/black-hole-ai/voice.py, which is the owner-confirmed Louise path (lucas-academy-media AGENTS.md and
docs/PRODUCTION-CHECKLIST.md, 2026-11-24):
  zh  direct local Qwen3-TTS-12Hz-1.7B-Base-8bit ICL clone of profiles/louise/zh (.venv-tts-comparison), no CosyVoice
      conversion afterwards. The Base model has no instruction input, so the Chinese delivery comes from the
      reference recording and the text.
  en  direct local CosyVoice3 with profiles/louise/en (.conda), zero-shot-instruct, one sentence of direction per
      chapter.
  Natural speed 1.0, no cloud TTS, no splicing, no padding, no trimming: a take is what the model produced (only a
  whole-take gain when its peak is over 0.88).

Every try is kept as audio/<lang>/takes/<cue>.take<N>.wav (+ .json with its exact settings); `manifest` byte-copies
the chosen take to audio/<lang>/<cue>.wav and writes audio/manifest.json. A take is never overwritten.

    W=/Users/yqin/repo/playground/lucas-academy-video/.claude/worktrees/cosmic-journey-film
    M=/Users/yqin/repo/playground/lucas-academy-media
    cd $W
    HF_HUB_OFFLINE=1 $M/.venv-tts-comparison/bin/python -B scripts/cosmic-journey/voice.py synth zh --take 1
    HF_HUB_OFFLINE=1 $M/.conda/bin/python -B scripts/cosmic-journey/voice.py synth en --take 1
    /Users/yqin/repo/playground/lucas-academy-video/.venv-align/bin/python -B scripts/cosmic-journey/voice.py check
    HF_HUB_OFFLINE=1 $M/.venv-tts-comparison/bin/python -B scripts/cosmic-journey/voice.py synth zh --take 2 --only cj402-3
    python3 -B scripts/cosmic-journey/voice.py manifest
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
SCRIPT = ROOT / "docs/cosmic-journey/script-v2.json"
PITFALLS = json.loads((ROOT / "scripts/qa/pitfalls.json").read_text(encoding="utf-8"))


def beside(name: str) -> Path:
    """lucas-academy-media / lucas-academy-video-data sit beside the main checkout; from a worktree, further up."""
    for parent in ROOT.parents:
        if (parent / name).is_dir():
            return parent / name
    raise SystemExit(f"{name} not found beside {ROOT}")


MEDIA = beside("lucas-academy-media")
DATA = beside("lucas-academy-video-data") / "cosmic-journey-20261129/v01"
AUDIO = DATA / "audio"
CHECKS = DATA / "checks"
QWEN_BASE = MEDIA / "models/Qwen3-TTS-12Hz-1.7B-Base-8bit"
COSYVOICE = MEDIA / "models/Fun-CosyVoice3-0.5B"
LANGS = ("zh", "en")

# Spoken forms that differ from the caption (none yet: the script writes every number in words).
EXTRA_SPOKEN: dict[str, dict[str, list[tuple[str, str]]]] = {"en": {}, "zh": {}}

# English direction per chapter (CosyVoice zero-shot-instruct keeps the reference's own rhythm and timbre).
CURIOUS = "Please speak in a clear, friendly and curious voice, like explaining something wonderful to a ten-year-old."
AWED = "Please speak in a calm, softly awed and unhurried voice, like watching something amazing together."
EN_DIRECTION = {
    "CH0": "Please speak in a lively, confident voice, like opening an exciting story for a curious child.",
    "CH1": CURIOUS, "CH2": CURIOUS,
    "CH3": "Please speak in a clear voice with growing wonder, like sharing an amazing secret with a curious child.",
    "CH4": AWED, "CH5": AWED, "CH6": CURIOUS, "CH7": AWED,
}
EN_MODE = {s: "zero-shot-instruct" for s in EN_DIRECTION}
ZH_TEMPERATURE = 0.55          # memory-combined v09 / black-hole-ai (owner-approved direct Qwen Base Louise)
ZH_MAX_TOKENS = 2048

# Names Whisper spells its own way: a difference there is a listening question, never a fail on its own.
NAMES = {
    "en": ["Einstein's", "Andromeda", "Milky Way", "Droplet"],
    "zh": ["爱因斯坦", "仙女座", "银河系", "小水滴", "曲率泡"],
}
# Pace on the speech span (first to last sound). en: words/s; zh: syllables/s (pace_units).
PACE = {"en": (2.2, 3.2), "zh": (3.0, 6.0)}

# Hand decisions after reading the ASR report (checks/asr.<lang>.json): (lang, cue) -> (take, reason).
# A reason starting "doubtful:" marks the line doubtful. Everything else: the first take that passes every check.
CHOICES: dict[tuple[str, str], tuple[int, str]] = {
    # zh — what Whisper writes another way (same syllables), pauses that fall at punctuation, and edge sounds the
    # builder's trim leaves out. Each is a listening note for the owner's review (LISTEN).
    ("zh", "cj101-3"): (1, "Heard exactly; a 20 ms sound (-37 dB) 0.62 s after the last word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept). Take 2 pauses 0.62 s inside 时间."),
    ("zh", "cj103-2"): (1, "Only 漲 (the traditional form of 涨, zhǎng; small writes 长, also zhǎng): the same syllable. Take 2 adds 比直 for 笔直."),
    ("zh", "cj202-1"): (2, "The 0.54 s pause flagged inside 这样 is the colon after it (看到的是这样：星星往前滑); take 2 is heard as 挤成 (take 1: 集成)."),
    ("zh", "cj301-1"): (1, "The 0.40 s pause flagged inside 一点 is the comma after it (再快一点，快到…). Take 2 starts abruptly."),
    # ("zh", "cj401-1") take 1 (the "最初的那一刻" wording) was chosen; reworded 2026-11-30 (script_v2.py REVIEW), takes 4-6:
    # ("zh", "cj401-1"): (1, "Heard as scripted apart from 涟漪 written 连依 and 挤 written 集 (lián yī, jǐ/jí: listen); a 20 ms sound (-28 dB) 0.30 s after the last word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept)."),
    ("zh", "cj401-2"): (1, "他 for 它 (tā), 猛的 for 猛地 (de), 连衣 for 涟漪 (lián yī): the same sounds written another way. Take 2: 联姻 (lián yīn), a fail."),
    ("zh", "cj403-2"): (1, "The 0.47 s pause flagged inside 一点 is the comma after it (稍微密一点，光的压力…)."),
    ("zh", "cj405-1"): (1, "Medium hears 上亿年 exactly; small writes 上一年 (yì / yī): listen to 亿. Take 2 is heard the same way."),
    ("zh", "cj503-1"): (2, "Medium hears 大约100亿年 exactly; small writes 110年: listen to 一百亿. Take 1 ends abruptly."),
    ("zh", "cj603-3"): (3, "曲率炮 = 曲率泡 (pào), the same syllable; a 30 ms sound (-37 dB) 0.17 s before the first word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept). Take 1 garbles the term, take 2 ends abruptly."),
    # reworded 2026-11-30 (script_v2.py REVIEW: 「在这个理想模型里，…」), takes 4-6:
    # ("zh", "cj604-1"): (2, "The pauses flagged inside 里面 and 不到 are the commas after them (在泡泡里面，…感觉不到，…). Take 1 has a click at the end."),
    # en — pace outside the brief's 2.2-3.2 words/s on every take of these lines, words right: short lines, lists and
    # colons under the calm chapter directions (CH4/CH7) read slow, the lively CH0 lines a little fast.
    ("en", "cj001-2"): (1, "Heard exactly; 3.28 words/s, a little over 3.2 under the lively opening direction (take 3: 3.34; take 2 ends abruptly)."),
    # ("en", "cj002-1") take 1 was the "ten minutes" wording; owner 2026-11-30 changed it to "twelve" (takes 4-6):
    # take 5 is chosen on its own (both models heard 'ride this ship', which take 1 drew as 'write this shit')
    ("zh", "cj002-1"): (6, "Both models heard 尽头 exactly; in takes 4 and 5 the second model heard 镜头."),
    ("en", "cj101-2"): (2, "Heard exactly (take 1: medium wrote '7.5 times'); 3.28 words/s."),
    ("en", "cj103-4"): (2, "Heard exactly; 1.67 words/s for a nine-word closing line (take 1 has a click before the first word)."),
    ("en", "cj201-1"): (2, "Heard exactly; 1.98 words/s (take 1 rushes it at 3.96)."),
    ("en", "cj201-4"): (1, "Heard exactly; a 10 ms sound (-35 dB) 0.16 s before the first word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept). Take 2: 2.14 words/s and a sound at its start."),
    # ("en", "cj401-3") take 2 was chosen; the owner cut the line 2026-11-30 (script_v2.py OWNER_CUT)
    ("en", "cj402-2"): (2, "Heard exactly; 1.82 words/s (a question and its answer); a 30 ms sound 0.52 s before the first word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept)."),
    ("en", "cj402-4"): (2, "Heard exactly; 2.06 words/s."),
    ("en", "cj403-3"): (2, "Heard exactly; 2.10 words/s (take 1 has a click before the first word)."),
    ("en", "cj404-2"): (3, "The only take heard as 'The fog lifts' (takes 1-2: 'lives'); 1.75 words/s for two short exclamations."),
    ("en", "cj404-4"): (3, "Slow on every take (1.59 / 1.73 / 1.85: a list, 'orange, then red, then invisible'); take 3 is the quickest; a 10 ms sound 0.31 s before the first word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept)."),
    ("en", "cj404-6"): (1, "Heard exactly; a 10 ms sound (-39 dB) 0.24 s before the first word (the click the check heard): the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept). Take 2 rushes it (1.69x the film's pace)."),
    ("en", "cj405-2"): (2, "Heard exactly; 2.17 words/s (take 1 has a sound before the first word)."),
    ("en", "cj502-3"): (3, "Heard exactly; 2.15 words/s (take 1: 'from then', take 2: a click before the first word)."),
    ("en", "cj603-1"): (1, "Heard exactly; 2.16 words/s (take 2: 2.18)."),
    ("en", "cj603-2"): (3, "Heard exactly; 3.29 words/s for a ten-word question (take 1: click at the start, take 2 ends abruptly)."),
    # ("en", "cj701-2") take 2 was chosen; reworded 2026-11-30 (script_v2.py REVIEW: "If something mysterious…"), takes 4-6
    ("en", "cj701-4"): (2, "Heard exactly; 2.14 words/s, calm CH7 direction."),
    ("en", "cj701-5"): (1, "Heard exactly; 2.19 words/s, calm CH7 direction (take 2 has a click at the start)."),
    # the tour home (CJ504, added 2026-11-30)
    ("zh", "cj504-1"): (3, "Heard exactly by both models; the pause the checker puts in 「一下」 is the colon after 假装一下, as written: take 3's is the shortest (0.64 s; take 1 0.79 s; take 2 ends abruptly)."),
    ("en", "cj504-2"): (2, "Heard exactly ('in one of the knots'); medium heard take 1 as 'And one of the knots'."),
    ("en", "cj504-5"): (3, "Both models heard 'its arms', 2.29 words/s; take 1 is slow (1.99 words/s), in take 2 the second model heard 'his arms'."),
    # the science review rewordings (script_v2.py REVIEW, 2026-11-30), takes 4-6
    ("zh", "cj602-1"): (5, "Both models heard 每一束光 exactly; in take 4 medium wrote 树 (shù, the same syllable)."),
    ("zh", "cj702-2"): (5, "Heard exactly by medium; a 20 ms sound (-38 dB) 0.63 s after the last word (the click the check heard): the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept). Takes 4 and 6 end abruptly (take 6 at -15 dB, and medium wrote 编制)."),
    ("en", "cj401-1"): (4, "Heard exactly; a 10 ms sound (-31 dB) 0.17 s before the first word: the builder trims it away (scripts/cosmic-journey/build_timeline.py `trim`: only sound within 0.1 s before / 0.25 s after the speech is kept). Take 5 is slow (2.01 words/s), take 6 has a click."),
    ("en", "cj601-1"): (6, "Both models heard 'Okay, no more pretending' (take 4: 'Okay?', a question); take 6 is shorter than take 5 (10.6 / 11.5 s)."),
    ("en", "cj604-1"): (6, "Heard exactly; the shortest (6.1 s; takes 4-5: 6.8 / 6.4 s) keeps cj604-2's 'the sky behind goes black' with the look back (black from clip 17 s)."),
    ("en", "cj701-1"): (6, "Heard exactly; 2.06 words/s for a short line with a colon under the calm CH7 direction: all three are under 2.2, take 6 is the quickest (take 4 1.95, take 5 1.72)."),
}

# What ASR cannot settle: listen for these in the chosen take.
LISTEN: dict[tuple[str, str], list[str]] = {
    ("zh", "cj102-1"): ["来回弹 tán", "弹一次 tán"],
    ("zh", "cj402-3"): ["弹开 tán", "弹珠台 / 弹珠 dàn"],
    ("zh", "cj406-2"): ["最重的 zhòng"],
    ("zh", "cj501-3"): ["总量 liàng"],
    ("zh", "cj502-1"): ["长长的丝 cháng"],
    ("zh", "cj504-5"): ["旋臂 xuán bì (Whisper writes the homophone 悬壁)"],
    ("zh", "cj502-2"): ["长出来 zhǎng"],
    ("zh", "cj502-3"): ["长出来 zhǎng"],
    ("zh", "cj603-3"): ["曲率泡 qū lǜ pào"],
    ("zh", "cj701-2"): ["越长越快 zhǎng"],
    ("en", "cj701-4"): ["Andromeda"],
    ("en", "cj002-1"): ["'ride this ship' (Whisper medium heard 'write this shit' in the v2 mix): the final -p of ship"],
    ("en", "cj402-2"): ["'Why fog?' (Whisper small heard 'Why fuck?' in the v2 mix): the final -g of fog"],
    ("zh", "cj401-1"): ["涟漪 lián yī", "暴胀 bào zhàng"],
    ("zh", "cj401-2"): ["涟漪 lián yī"],
    ("zh", "cj405-1"): ["上亿年 yì"],
    ("zh", "cj503-1"): ["一百亿年 yì"],
    ("zh", "cj202-1"): ["the pause after 这样 (a colon)"],
    ("zh", "cj502-1"): ["明亮的结 jié (reworded: the old ending drew an extra syllable)"],
    ("en", "cj404-1"): ["three hundred and eighty thousand"],
    ("en", "cj404-2"): ["'The fog lifts!' (the final -fts)"],
    ("en", "cj702-4"): ["Droplet"],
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
    m = re.fullmatch(r"cj(\d{3})-(\d+)", ident)
    assert m, ident
    return 1129_000_000 + (0 if lang == "zh" else 10_000_000) + int(m[1]) * 1000 + int(m[2]) * 10 + take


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


def cmd_synth(lang: str, take: int, only: set[str]):
    import numpy as np
    import soundfile as sf
    rows = both()[lang]
    unknown = only - {r["id"] for r in rows}
    assert not unknown, unknown
    voice = Voice(lang)
    (AUDIO / lang / "takes").mkdir(parents=True, exist_ok=True)
    made = cached = 0
    for row in rows:
        if only and row["id"] not in only:
            continue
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
    manifest = {"film": "cosmic-journey", "version": "v01", "generated": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                "script": "docs/cosmic-journey/script-v2.json", "generator": "scripts/cosmic-journey/voice.py",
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
    sub.add_parser("check")
    sub.add_parser("manifest")
    sub.add_parser("script")
    args = ap.parse_args()
    if args.cmd == "synth":
        cmd_synth(args.lang, args.take, set(args.only.split(",")) - {""})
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
