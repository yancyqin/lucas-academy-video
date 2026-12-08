"""Cut the Photon Journey room short (9:16): the captured flight, its music, and Chinese subtitles of its labels.

Owner 2026-12-03: 「就用这做个短视频吧 纯音乐的，没有声音。就按游戏房间走一圈，等待过程可以曲线加速，就完全用房间里的
资源。 中文字幕就是翻译画面上的label」; 竖屏 9:16; 中文字幕单独文件. v02, after the room's rides: 「可以更新短片，在能移动的
房间 平缓的绕大圈走动一下，走走停停停下来的时候可以观察」, 「环顾四周观察」. v03: 「把开头结尾进门去了吧 就从进水开始 文字少的
地方曲线更紧凑一点」 (a capture that starts on the plunge ride: no door shots, 0.4 s of black after the last fade, 3 s music fade).

  python3 room_short_cut.py <run dir> [--version v03]   (--version v03-landscape for a 16:9 capture)
      (the dir room-flight.mjs wrote into: picture/picture.mp4 + picture/frames.jsonl)
  python3 room_short_cut.py <run dir> --version v03-landscape --srt-only
      (an approved cut: write only its .en.srt and add it to qa/spec.json; the film is not touched)

Writes <run>/audio/music.wav, <run>/delivery/photon-journey-room-short[-vNN].mp4 (+ .zh-Hans.srt, .en.srt),
<run>/qa/spec.json.

- Music: the room's own playlist as a visitor hears it: Satie's Gymnopedie No. 3 (Commons user Teknopazzo, CC0)
  from its first bar; where it ends (156.13 s) Chopin's "Raindrop" Prelude (Jeannette Fang, Musopen, CC0) fades in
  over 3.5 s from silence, as the room's player does (galleryMusic.js GALLERY_MUSIC_FADE). The capture tells the
  room's player the piece ended at that same moment, so its credit comes up with it. The same masters the room and
  the film use; each piece levelled alike, the whole to the house music target (-18 LUFS), peaks under -1.5 dBTP;
  4 s fade at the end.
- Subtitles: every English word on the picture, translated, timed from the capture log (frames.jsonl records the
  words drawn on every frame). Words on screen together share one cue, top to bottom (the passage's words, a
  ride's label, the status line). A music credit that shares the screen is given in one line (composer, piece,
  performer, licence). The room's English stays on the picture; nothing is burned in.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

FPS = 30
MASTERS = Path("/Users/yqin/Downloads/museum-assets/virtual-universe/masters")
GYMNOPEDIE = MASTERS / "gymnopedie-no3.ogg"
RAINDROP = MASTERS / "raindrop.flac"
ROOM_FADE_IN = 3.5          # the room's player brings the next piece up from silence over this (GALLERY_MUSIC_FADE)
NAME = "photon-journey-room-short"
LUFS = -18.0
END_FADE = 4.0
END_BLACK = 0.4       # a film that ends on a ride's fade out holds black this long under the music's last fade (v03 on)
SHOWN = 0.35          # a word counts as on screen from this opacity
MIN_CUE = 0.5         # a change shorter than this joins the cue before it

# The room's words (photonJourneyLayout.js, the door's plate, the museum's status line) and their Chinese.
# A card is three lines on screen; its Chinese runs as consecutive cues (each at most 2 lines of 22).
CARDS = {
    "A water molecule": [
        ["水分子", "你是一颗红外光子 · 6.27 微米"],
        ["一个氧，两个氢。颜色对上的红外光", "让它晃起来，光就变成了热。"],
    ],
    "A hydrogen atom": [
        ["氢原子", "你是一颗紫外光子 · 121.6 纳米"],
        ["电子不是绕着转的小球，而是一团云：", "越亮的地方，越可能找到它。"],
        ["颜色对上的光，会把它托到更大的一团云上。"],
    ],
    "The nucleus: one proton": [
        ["原子核：一个质子", "你是一颗伽马光子 · 2 MeV"],
        ["比原子小六万倍。从外面看，质子没有颜色：", "里面三个夸克的颜色加起来是白色。"],
    ],
    "Inside the proton": [
        ["质子内部", "你是一颗伽马光子 · 6 GeV · 0.21 飞米"],
        ["三个夸克，被胶子粘在一起。", "把一个往外拉，胶子弦会断开，变出新的一对："],
        ["夸克永远不会单独出来。"],
    ],
}
# the English each card must carry, so a changed room word stops the cut instead of keeping a stale translation
CARD_EN = {
    "A water molecule": ("You are an infrared photon · 6.27 µm",
                         "One oxygen, two hydrogens. Infrared light of the right colour makes it swing, and the light becomes heat."),
    "A hydrogen atom": ("You are an ultraviolet photon · 121.6 nm",
                        "The electron is not a ball going round: it is a cloud, brighter where it is more likely to be found. "
                        "Light of the right colour lifts it to a bigger cloud."),
    "The nucleus: one proton": ("You are a gamma photon · 2 MeV",
                                "Sixty thousand times smaller than the atom. From outside a proton shows no colour: its three "
                                "quarks' colours add up to white."),
    "Inside the proton": ("You are a gamma photon · 6 GeV · 0.21 fm",
                          "Three quarks, held by gluons. Pull one out and the gluon string snaps into a new pair: a quark "
                          "never gets out alone."),
}
WORDS = {
    # hints
    "Fly into one of its hydrogen atoms": ["飞进它的一个氢原子"],
    "Fly to the nucleus at its centre": ["飞向它正中心的原子核"],
    "Fly into the proton": ["飞进质子"],
    "Fly into the light to go back out": ["飞进那团光，回到外面"],
    # passages
    "Into a hydrogen atom": ["钻进一个氢原子"],
    "Down to the nucleus": ["落向原子核"],
    "Inside the proton": ["钻进质子里面"],
    "Back out": ["回到外面"],
}
# The rides' labels (photonJourneyLayout.js PHOTON_RIDE_CAPTIONS): the Chinese the owner checked with them, 2026-12-03.
CAPTIONS = {
    "Sunlight in the sea": ["海里的阳光"],
    "Light is a wave · crests 0.36 µm apart": ["光是一道道波 · 波峰相隔 0.36 微米"],
    "Smaller than its wave, light shows nothing": ["比一个波还小的东西，光照不出来"],
    "Ultraviolet light · 121.6 nm · drawn violet": ["紫外光 · 121.6 纳米 · 画成紫色"],
    "Split: H₂O → H + OH": ["拆开：H₂O → H + OH"],
    "One hydrogen atom, set free": ["一个被放出来的氢原子"],
    "A hydrogen atom · one proton, one electron": ["氢原子 · 一个质子，一个电子"],
    "Ultraviolet in · the cloud grows": ["紫外光进来 · 电子云变大"],
    "Red light in · bigger again": ["红光进来 · 又变大"],
    "Red light out · the red of nebulas": ["红光出去 · 星云的红色"],
    "Ultraviolet out · back to the start": ["紫外光出去 · 回到原样"],
    "Next: the centre": ["下一站：正中心"],
    "An X-ray · 0.154 nm, as wide as the atom": ["X 射线 · 0.154 纳米，和原子一样宽"],
    "The electron, knocked out": ["电子被撞飞"],
    "The X-ray bounces off, a little weaker": ["X 射线弹开，能量少了一点"],
    "A bare proton · its electric field": ["裸露的质子 · 它的电场"],
    "A gamma ray · 2 MeV": ["伽马射线 · 2 MeV"],
    "Light becomes matter · an electron and a positron": ["光变成物质 · 一个电子和一个正电子"],
    "E = mc²": ["E = mc²"],
    "Falling · an atom is almost all empty": ["往下落 · 原子里几乎是空的"],
    "Back up to the sea": ["回到海里"],
}
STATUS = {
    "Entering Photon Journey...": ["正在进入光子之旅……"],
}
# A music credit: in full when it is alone on the screen, in one line when it shares it.
CREDITS = {
    "♪ Erik Satie — Gymnopédie No. 3 · Commons user Teknopazzo (piano) (CC0)": {
        "full": ["♪ 埃里克·萨蒂《裸体舞曲第三号》", "维基共享资源用户 Teknopazzo（钢琴）（CC0）"],
        "short": ["♪ 萨蒂《裸体舞曲第三号》 Teknopazzo（CC0）"],
    },
    "♪ Frédéric Chopin — Prelude in D-flat major, Op. 28 No. 15 “Raindrop” · Jeannette Fang (piano), "
    "Musopen \"Set Chopin Free\" (2015) (CC0)": {
        "full": ["♪ 肖邦《降D大调前奏曲》作品28之15“雨滴”", "Jeannette Fang（钢琴），Musopen（2015）（CC0）"],
        "short": ["♪ 肖邦《雨滴》前奏曲 Jeannette Fang（CC0）"],
    },
}
DOOR = ["光子之旅"]    # the door's plate, PHOTON JOURNEY

# The English SRT: the room's own English, word for word as on the picture (a 16:9 cut is a regular video, and its
# upload folder carries both SRTs, scripts/qa/upload.py). A card's text in caption-sized parts, at most 2 lines of 42.
CARDS_EN = {
    "A water molecule": [
        ["A water molecule", "You are an infrared photon · 6.27 µm"],
        ["One oxygen, two hydrogens."],
        ["Infrared light of the right colour makes", "it swing, and the light becomes heat."],
    ],
    "A hydrogen atom": [
        ["A hydrogen atom", "You are an ultraviolet photon · 121.6 nm"],
        ["The electron is not a ball going round:", "it is a cloud,"],
        ["brighter where it is more likely", "to be found."],
        ["Light of the right colour lifts it", "to a bigger cloud."],
    ],
    "The nucleus: one proton": [
        ["The nucleus: one proton", "You are a gamma photon · 2 MeV"],
        ["Sixty thousand times smaller", "than the atom."],
        ["From outside a proton shows no colour:", "its three quarks' colours add up to white."],
    ],
    "Inside the proton": [
        ["Inside the proton", "You are a gamma photon · 6 GeV · 0.21 fm"],
        ["Three quarks, held by gluons."],
        ["Pull one out and the gluon string snaps", "into a new pair:"],
        ["a quark never gets out alone."],
    ],
}
for _title, _parts in CARDS_EN.items():   # the parts put back together are the card as the room draws it
    assert _parts[0] == [_title, CARD_EN[_title][0]], _title
    assert " ".join(r for p in _parts[1:] for r in p) == CARD_EN[_title][1], _title
CREDITS_EN = {
    "♪ Erik Satie — Gymnopédie No. 3 · Commons user Teknopazzo (piano) (CC0)": {
        "full": ["♪ Erik Satie — Gymnopédie No. 3", "Commons user Teknopazzo (piano) (CC0)"],
        "short": ["♪ Satie, Gymnopédie 3 · Teknopazzo (CC0)"],
    },
    "♪ Frédéric Chopin — Prelude in D-flat major, Op. 28 No. 15 “Raindrop” · Jeannette Fang (piano), "
    "Musopen \"Set Chopin Free\" (2015) (CC0)": {
        "full": ["♪ Chopin, Prelude Op. 28 No. 15 “Raindrop”", "Jeannette Fang (piano), Musopen 2015, CC0"],
        "short": ["♪ Chopin, “Raindrop” · J. Fang (CC0)"],
    },
}
DOOR_EN = ["PHOTON JOURNEY"]
EN_WIDTH = 42         # scripts/qa/fmt.py: an English caption line


def fit_en(lines: list[str]) -> list[str]:
    """English lines that would not fit 2 x 42 are re-packed at the room's own ' · ' breaks, in order."""
    if len(lines) <= 2 and all(len(r) <= EN_WIDTH for r in lines):
        return lines
    out = []
    for seg in (s for r in lines for s in r.split(" · ")):
        if out and len(out[-1]) + 3 + len(seg) <= EN_WIDTH:
            out[-1] += " · " + seg
        else:
            out.append(seg)
    assert len(out) <= 2 and all(len(r) <= EN_WIDTH for r in out), out
    return out


def run(args: list[str]) -> str:
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def width(s: str) -> float:
    return sum(1 if re.match(r"[^\x00-\x7f]", ch) else 0.5 for ch in s)


def spans(frames: list[dict], test) -> list[tuple[float, float, object]]:
    """Runs of frames where test(frame) gives the same non-None value: (start s, end s, value)."""
    out, cur, start = [], None, 0
    for i, f in enumerate(frames + [None]):
        v = test(f) if f is not None else None
        if v != cur:
            if cur is not None:
                out.append((start / FPS, i / FPS, cur))
            cur, start = v, i
    return out


def card_of(f):
    if f["card"] >= SHOWN and len(f["words"]) == 3:
        title, when, line = f["words"]
        assert title in CARDS, f"a card nobody translated: {title!r}"
        assert (when, line) == CARD_EN[title], f"the room's words changed: {title!r} {when!r} {line!r}"
        return title
    return None


def on_screen(f) -> tuple:
    """What is on the screen in this frame besides a card, top to bottom, as keys."""
    keys = []
    if f["stage"] in ("door", "walk", "end"):
        keys.append(("door",))
    if f["card"] >= SHOWN and len(f["words"]) == 1:
        w = f["words"][0]
        assert w in WORDS, f"words nobody translated: {w!r}"
        keys.append(("words", w))
    cap = f.get("caption")
    if cap and cap["op"] >= SHOWN:
        assert cap["text"] in CAPTIONS, f"a label nobody translated: {cap['text']!r}"
        keys.append(("caption", cap["text"]))
    s = f["status"]
    if s:
        assert s in STATUS or s in CREDITS, f"a status line nobody translated: {s!r}"
        keys.append(("credit" if s in CREDITS else "status", s))
    return tuple(keys)


def cues(frames: list[dict], lang: str = "zh") -> list[tuple[float, float, list[str]]]:
    en = lang == "en"
    cards, credits_of = (CARDS_EN, CREDITS_EN) if en else (CARDS, CREDITS)
    found = []
    # cards: the title first, then the text, split by reading length (a base per cue plus its characters)
    card_spans = spans(frames, card_of)
    for a, b, title in card_spans:
        parts = cards[title]
        first = 2.6
        found.append((a, a + first, parts[0]))
        t = a + first
        chars = [15 + sum(len(r) for r in p) for p in parts[1:]]
        span = b - t
        for p, c in zip(parts[1:], chars):
            d = span * c / sum(chars)
            found.append((t, t + d, p))
            t += d

    def in_card(t):
        return any(a <= t < b for a, b, _ in card_spans)

    # a credit sharing the screen anywhere in its time is given in one line throughout (no switching form)
    shared = set()
    for f in frames:
        keys = on_screen(f)
        credits = [k for k in keys if k[0] == "credit"]
        if credits and (len(keys) > 1 or card_of(f)):
            shared.update(k[1] for k in credits)

    def lines_of(keys):
        out = []
        for k in keys:
            if k[0] == "door":
                out += DOOR_EN if en else DOOR
            elif k[0] == "words":
                out += [k[1]] if en else WORDS[k[1]]
            elif k[0] == "caption":
                out += [k[1]] if en else CAPTIONS[k[1]]
            elif k[0] == "status":
                out += [k[1]] if en else STATUS[k[1]]
            elif k[0] == "credit":
                out += credits_of[k[1]]["short" if k[1] in shared else "full"]
        return fit_en(out) if en else out

    for a, b, keys in spans(frames, lambda f: on_screen(f) or None):
        # under a card only a credit can share the screen; it gives its line beside the card's below
        if in_card((a + b) / 2):
            keys = tuple(k for k in keys if k[0] != "credit")
            if not keys:
                continue
        lines = lines_of(keys)
        assert len(lines) <= 2, f"too much on the screen at {a:.2f}: {lines}"
        found.append((a, b, lines))
    # a credit that came up only under a card: its line goes after the card's title (as v01)
    for a, b, keys in spans(frames, lambda f: tuple(k for k in on_screen(f) if k[0] == "credit") or None):
        if not all(in_card(t) for t in (a + 0.01, b - 0.01)):
            continue
        for i, (ca, cb, lines) in enumerate(found):
            if lines in [cards[c][0] for c in cards] and ca <= a + 1.0 and cb > a:
                credit = credits_of[keys[0][1]]["full"]
                shift = 2.8
                found.insert(i + 1, (cb, cb + shift, credit))
                break
    found.sort()
    # no overlaps; tiny changes join the cue before
    clean = []
    for a, b, lines in found:
        if clean and a < clean[-1][1]:
            pa, pb, pl = clean[-1]
            clean[-1] = (pa, a, pl)
        if clean and b - a < MIN_CUE and abs(clean[-1][1] - a) < 1e-6:
            pa, pb, pl = clean[-1]
            clean[-1] = (pa, b, pl)
            continue
        clean.append((a, b, lines))
    merged = []
    for a, b, lines in clean:
        if merged and merged[-1][2] == lines and abs(merged[-1][1] - a) < 1e-6:
            merged[-1] = (merged[-1][0], b, lines)
        else:
            merged.append((a, b, lines))
    for a, b, lines in merged:
        assert len(lines) <= 2 and all((len(r) <= EN_WIDTH) if en else (width(r) <= 22) for r in lines), lines
    return [c for c in merged if c[1] - c[0] >= 0.3]


def srt_text(cs: list[tuple[float, float, list[str]]]) -> str:
    return "\n".join(f"{k}\n{srt_time(a)} --> {srt_time(b)}\n" + "\n".join(lines) + "\n" for k, (a, b, lines) in enumerate(cs, 1))


def srt_time(t: float) -> str:
    ms = round(t * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def loudness(path: Path) -> tuple[float, float]:
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    tail = err[err.rfind("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+) LUFS", tail).group(1))
    tp = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", tail[tail.find("True peak"):]).group(1))
    return i, tp


def probe_seconds(path: Path) -> float:
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]).strip())


def music(run_dir: Path, total: float, music_ends: float | None, end_fade: float = END_FADE) -> Path:
    """The room's playlist on the film's clock, levelled, faded at the end."""
    audio = run_dir / "audio"
    g_len = probe_seconds(GYMNOPEDIE)
    # a film that ends just past the hand-over would close on a blip of the next piece (and its credit popping up)
    assert not (music_ends and music_ends - 0.5 < total < music_ends + 8), \
        f"{total:.2f} s ends within the next piece's first seconds (hand-over at {music_ends} s): shorten or lengthen the flight"
    first = audio / "gymnopedie.wav"
    run(["ffmpeg", "-v", "error", "-y", "-i", str(GYMNOPEDIE), "-t", f"{min(total, g_len):.4f}", "-af", "aresample=48000",
         "-ac", "2", "-c:a", "pcm_s24le", str(first)])
    raw = audio / "music-source.wav"
    if music_ends and total > music_ends:
        assert abs(music_ends - g_len) < 0.05, f"the capture's hand-over ({music_ends}) is not the piece's end ({g_len})"
        # each piece at the room's own relative level: alike, by their whole recordings' loudness
        g_i, _ = loudness(GYMNOPEDIE)
        r_i, _ = loudness(RAINDROP)
        second = audio / "raindrop.wav"
        run(["ffmpeg", "-v", "error", "-y", "-i", str(RAINDROP), "-t", f"{total - music_ends:.4f}",
             "-af", f"aresample=48000,volume={g_i - r_i:.3f}dB,afade=t=in:st=0:d={ROOM_FADE_IN}:curve=tri",
             "-ac", "2", "-c:a", "pcm_s24le", str(second)])
        run(["ffmpeg", "-v", "error", "-y", "-i", str(first), "-i", str(second), "-filter_complex",
             f"[0][1]concat=n=2:v=0:a=1,atrim=0:{total:.4f}", "-c:a", "pcm_s24le", str(raw)])
    else:
        run(["ffmpeg", "-v", "error", "-y", "-i", str(first), "-c:a", "pcm_s24le", str(raw)])
    i0, _ = loudness(raw)
    gain = LUFS - i0
    out = audio / "music.wav"
    fade = f"afade=t=in:d=0.05,afade=t=out:st={total - end_fade:.4f}:d={end_fade}"
    for _ in range(3):
        run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
             f"{fade},volume={gain:.3f}dB,aresample=192000,alimiter=limit=0.82:attack=1:release=60:level=false,aresample=48000",
             "-c:a", "pcm_s24le", str(out)])
        i1, tp = loudness(out)
        if abs(i1 - LUFS) < 0.2:
            break
        gain += LUFS - i1
    print(f"music: {i0:.1f} LUFS before, gain {gain:+.2f} dB -> {i1:.1f} LUFS, true peak {tp:.1f} dBTP")
    return out


def main():
    run_dir = Path(sys.argv[1]).resolve()
    version = sys.argv[sys.argv.index("--version") + 1] if "--version" in sys.argv else None
    name = f"{NAME}-{version}" if version else NAME
    music_ends = 156.13 if version and version >= "v02" else None
    frames = [json.loads(l) for l in (run_dir / "picture/frames.jsonl").read_text().splitlines() if l.strip()]
    picture = run_dir / "picture/picture.mp4"
    n = int(run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                 "stream=nb_read_frames", "-of", "csv=p=0", str(picture)]).strip())
    assert n == len(frames), f"picture has {n} frames, the log {len(frames)}"
    # the frame as captured: 1080 x 1920, or 1920 x 1080 for the landscape cut (owner 2026-12-04: 「再做一个横屏版本。一样的」)
    width, height = (int(x) for x in run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                          "stream=width,height", "-of", "csv=p=0", str(picture)]).strip().split(","))
    landscape = width > height
    # v03 on (owner 2026-12-04: 「把开头结尾进门去了吧 就从进水开始」): the film opens on the plunge's fade in from
    # black and closes on the ascent's fade out; a moment of black is held after it, under the music's fade
    from_ride = not any(f["stage"] in ("door", "walk") or f["transit"] for f in frames)
    pad = END_BLACK if from_ride else 0.0
    end_fade = 3.0 if from_ride else END_FADE
    picture_s = n / FPS
    total = picture_s + pad
    assert total <= 180, f"{total:.1f} s is longer than a Short"
    srt = run_dir / f"delivery/{name}.zh-Hans.srt"
    srt_en = run_dir / f"delivery/{name}.en.srt"
    if "--srt-only" in sys.argv:
        # a cut already approved (v03-landscape, 2026-12-04): add its English SRT and nothing else; the film and the
        # Chinese SRT stay the bytes that were checked, and qa/spec.json gains the English caption (check again after)
        assert srt.read_text(encoding="utf-8") == srt_text(cues(frames)), "the Chinese SRT would change: cut again"
        srt_en.write_text(srt_text(cues(frames, "en")), encoding="utf-8")
        spec_path = run_dir / "qa/spec.json"
        spec = json.loads(spec_path.read_text(encoding="utf-8"))
        if not any(c["lang"] == "en" for c in spec["captions"]):
            spec["captions"].append({"path": str(srt_en), "lang": "en"})
            spec_path.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print("wrote", srt_en, spec_path)
        return
    for d in ("audio", "delivery", "qa"):
        (run_dir / d).mkdir(exist_ok=True)

    srt.write_text(srt_text(cues(frames)), encoding="utf-8")
    srt_en.write_text(srt_text(cues(frames, "en")), encoding="utf-8")

    mixed = music(run_dir, total, music_ends, end_fade)
    out = run_dir / f"delivery/{name}.mp4"
    tail = ["-vf", f"tpad=stop_mode=add:stop_duration={pad}:color=black"] if pad else []
    run(["ffmpeg", "-v", "error", "-y", "-i", str(picture), "-i", str(mixed), "-map", "0:v", "-map", "1:a", *tail,
         "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-color_range", "tv",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
         "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2", "-shortest", "-movflags", "+faststart", str(out)])

    # the QA spec: music only, no voice; each passage's fades are planned dips, its cuts the chamber's
    def first(test):
        return next(i for i, f in enumerate(frames) if test(f)) / FPS
    if from_ride:
        transit = arrive = None
        out_at = picture_s
    else:
        transit = first(lambda f: f["stage"] == "transit")
        arrive = first(lambda f: f["stage"] == "room")
        out_at = first(lambda f: f["stage"] == "end")
    passages, black = [], []
    phase_spans = spans(frames, lambda f: f.get("phase"))
    for a, b, phase in phase_spans:
        if phase == "out":
            black.append([round(b - 0.2, 3), round(b + 0.45, 3)])
        elif phase == "ride":
            black.append([round(a - 0.05, 3), round(a + 0.45, 3)])
            black.append([round(b - 0.45, 3), round(b + 0.05, 3)])
        elif phase == "in":
            black.append([round(a - 0.05, 3), round(a + 0.5, 3)])
    # a passage runs from its "out" (or a ride's start, coming in) to the end of its "in"
    start = None
    for a, b, phase in phase_spans:
        if start is None:
            start = a
        if phase == "in":
            passages.append([round(start, 3), round(b, 3)])
            start = None
    if start is not None:
        passages.append([round(start, 3), round(min(total, out_at + 1.6), 3)])
    if from_ride:
        black = [[max(0.0, a), min(total, b)] for a, b in black]
        black.append([round(picture_s - 0.5, 3), round(total, 3)])
        transitions = passages
        shots = [
            {"id": "room", "start": 0.0, "end": round(picture_s, 3), "kind": "animation", "camera_motion": "review",
             "note": "the room flown by a scripted player, from the plunge ride (its fade in from black) to the end of "
                     "the ascent (its fade out): wide circles with a stop to look round in each place; the film's "
                     "transitions as rides from their own cameras; particle fields and parallax fill the frame; waits "
                     "and rides sped up on a curve (1x round every label and card), never slower than real time"},
            {"id": "black-end", "start": round(picture_s, 3), "end": round(total, 3), "kind": "still",
             "camera_motion": False, "note": "black held under the music's last fade"},
        ]
    else:
        black.append([round(out_at - 0.05, 3), round(out_at + 0.5, 3)])
        transitions = passages + [[round(t - 0.1, 3), round(t + 0.1, 3)] for t in (transit, arrive)]
        shots = [
            {"id": "corridor", "start": 0.0, "end": round(transit, 3), "kind": "animation", "camera_motion": "review",
             "note": "the museum corridor: the visitor at the Photon Journey door, walking in"},
            {"id": "chamber", "start": round(transit, 3), "end": round(arrive, 3), "kind": "animation", "camera_motion": "review",
             "note": "the museum's entry chamber ride (Entering Photon Journey...)"},
            {"id": "room", "start": round(arrive, 3), "end": round(out_at, 3), "kind": "animation", "camera_motion": "review",
             "note": "the room flown by a scripted player: wide circles with stops to look round; the film's transitions "
                     "as rides from their own cameras; particle fields and parallax fill the frame; waits and rides sped "
                     "up on a curve (1x round every label), never slower than real time"},
            {"id": "corridor-end", "start": round(out_at, 3), "end": round(total, 3), "kind": "animation",
             "camera_motion": "review", "note": "back at the door: the corridor fades in, a step back to the opening's view"},
        ]
    spec = {
        "film": name,
        # a 16:9 cut is not a Short to YouTube: the music-only film kind
        "kind": "music" if landscape else "short",
        "music": True,
        "lines": [],
        "loudness": {"lufs": LUFS, "tol": 0.7, "tp_max": -1.0,
                     "note": "music only: the house music target (scripts/qa/spec.py DEFAULT_LOUDNESS['music']), "
                             "the piano's own dynamics kept"},
        "format": {"width": width, "height": height, "fps": FPS, "duration": round(total, 3), "tol": 0.1},
        "captions": [{"path": str(srt), "lang": "zh"}, {"path": str(srt_en), "lang": "en"}],
        "transitions": transitions,
        "planned_black": black,
        "shots": shots,
    }
    (run_dir / "qa/spec.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("wrote", out, srt, run_dir / "qa/spec.json", f"{total:.2f} s")


if __name__ == "__main__":
    main()
