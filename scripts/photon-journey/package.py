"""The upload folder for the photon-journey film (see PHOTON-JOURNEY.md), modelled on scripts/cosmic-journey/package.py.

Never uploads. It checks the approved delivery (build.py's delivery/ for one version), writes the upload text, makes the
cover, asks the global QA gate about the film and the Chinese track, and only when everything passed builds the Desktop
folder 「光子之旅 Photon Journey-上传」 and checks it with qa.py upload.

  delivery/package-check.json      the film (1920×1080, 30 fps, English then Chinese AAC), the Chinese M4A (same length),
                                   both SRTs, -16 LUFS ±0.5 and true peak <= -1.0 dBTP for every track, the gates
  delivery/youtube-description.en.txt / .zh.txt
                                   scripts/youtube_text.py: chapters first (from 0:00), the text, credits, hashtags
  delivery/cover.jpg               1280×720 JPEG, under 2 MB. Uses edit/cover-approved.jpg when present.

  .venv-align/bin/python -B scripts/photon-journey/package.py --version v04 [--cover-at 248.5]
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
FILM = "photon-journey"
DATA_ROOT = Path("/Users/yqin/repo/playground/lucas-academy-video-data/photon-journey-20261202")
sys.path.insert(0, str(ROOT / "scripts"))
from youtube_text import upload_text  # noqa: E402

TITLES = {
    "en": "We Build A Journey to Quark",
    "zh": "我们共建了一段通往夸克的旅程",
}
DESKTOP = Path.home() / "Desktop" / "光子之旅 Photon Journey-上传"
COVER_AT = 248.5           # film seconds: the red, green, and blue quarks grouped together before the collision
AUDIENCE = "No, it's not made for kids"
SITE = "https://is.lucasacademy.org"
EARTH_SOURCE = "https://science.nasa.gov/image-detail/amf-gsfc_20171208_archive_e002131/"
TOPICS = ["physics", "photon", "light", "quantum", "atom", "molecule", "water", "hydrogen", "proton", "quark",
          "science", "ai", "光子", "量子"]
# chapter -1..5 of script-v4.json; each starts where its picture starts (the last: at its first line)
CHAPTERS = {
    -1: ("How we made it", "我们是怎么做的"),
    0: ("Home", "家园"),
    1: ("Into the light: the water molecule (infrared)", "钻进光里：水分子（红外光）"),
    2: ("The split, and the hydrogen atom (ultraviolet and visible light)", "拆开，氢原子（紫外光和可见光）"),
    3: ("The dive: X-rays and gamma rays", "下潜：X 射线和伽马射线"),
    4: ("Inside the proton", "质子内部"),
    5: ("Back to our world", "回到我们的世界"),
}
CTA = ("What other particles would you like to meet? Leave us a comment.", "你还想认识什么样的粒子？欢迎留言。")
MUSIC = [
    ("Erik Satie, Gymnopédie No. 3. Piano: Wikimedia Commons user Teknopazzo. CC0.",
     "https://commons.wikimedia.org/wiki/File:Gymnop%C3%A9die_no.3.ogg"),
    ('Frédéric Chopin, Prelude in D-flat major, Op. 28 No. 15 "Raindrop". Jeannette Fang (piano), Musopen "Set Chopin Free". CC0.',
     "https://archive.org/details/musopen-chopin-complete-works-flac"),
]


def probe(path: Path) -> dict:
    return json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                                     capture_output=True, text=True, check=True).stdout)


def loudness(path: Path, stream: str = "a:0") -> tuple[float, float]:
    err = subprocess.run(["ffmpeg", "-nostats", "-hide_banner", "-i", str(path), "-map", f"0:{stream}", "-af", "ebur128=peak=true",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    summary = err[err.rfind("Summary:"):]
    return float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary)[1]), float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summary)[1])


def check(delivery: Path, version: str, total: float) -> dict:
    film, m4a = delivery / f"{FILM}-{version}.mp4", delivery / "zh-track.m4a"
    p, q = probe(film), probe(m4a)
    v = next(s for s in p["streams"] if s["codec_type"] == "video")
    audio = [s for s in p["streams"] if s["codec_type"] == "audio"]
    report = {"film": {"file": film.name, "bytes": film.stat().st_size, "seconds": round(float(p["format"]["duration"]), 3),
                       "video": f"{v['codec_name']} {v.get('pix_fmt')} {v['width']}x{v['height']} {v['r_frame_rate']} {v.get('color_range')}",
                       "audio": [f"{s['codec_name']} {s.get('sample_rate')} Hz {s.get('channels')} ch {s.get('tags', {}).get('language')}"
                                 + (" default" if s.get("disposition", {}).get("default") else "") for s in audio]},
              "zh_m4a": {"file": m4a.name, "bytes": m4a.stat().st_size, "seconds": round(float(q["format"]["duration"]), 3)},
              "timelineSeconds": total}
    problems = []
    for i, lang in enumerate(("en", "zh")):
        lufs, tp = loudness(film, f"a:{i}")
        report["film"][f"a:{i} {lang}"] = {"lufs": lufs, "true_peak_dbtp": tp}
    lufs, tp = loudness(m4a)
    report["zh_m4a"].update(lufs=lufs, true_peak_dbtp=tp)
    for name, r in [("film a:0 en", report["film"]["a:0 en"]), ("film a:1 zh", report["film"]["a:1 zh"]), ("zh.m4a", report["zh_m4a"])]:
        if abs(r["lufs"] + 16) > 0.5:
            problems.append(f"{name}: {r['lufs']} LUFS (want -16 ±0.5)")
        if r["true_peak_dbtp"] > -1.0:
            problems.append(f"{name}: true peak {r['true_peak_dbtp']} dBTP (want <= -1.0)")
    if (v["width"], v["height"], v["r_frame_rate"]) != (1920, 1080, "30/1"):
        problems.append("picture is not 1920x1080 at 30 fps")
    if [s.get("tags", {}).get("language") for s in audio] != ["eng", "chi"]:
        problems.append("audio streams are not English then Chinese")
    if abs(report["film"]["seconds"] - total) > 0.1 or abs(report["zh_m4a"]["seconds"] - report["film"]["seconds"]) > 0.1:
        problems.append("lengths differ (film, timeline, Chinese track)")
    for lang in ("en", "zh"):
        if not (delivery / f"{FILM}-{version}.{lang}.srt").is_file():
            problems.append(f"no {lang} SRT")
    report["problems"] = problems
    return report


def chapters(plan: dict, starts: dict, lang: str) -> list[tuple[float, str]]:
    first_line = {}
    for c in plan["cues"]:
        first_line.setdefault(c["chapter"], c["film"])
    at = {-1: 0.0, 0: starts["opening"], 1: starts["plunge"], 2: starts["split"], 3: starts["dive"], 4: starts["proton"],
          5: first_line[5]}
    k = 0 if lang == "en" else 1
    return [(at[ch], names[k]) for ch, names in sorted(CHAPTERS.items())]


def texts(plan: dict, starts: dict, seconds: float, version: str) -> dict:
    minutes, secs = divmod(round(seconds), 60)
    stamp = f"{minutes}:{secs:02d}"
    music_en = "Music:\n" + "\n".join(f"{a}\n{b}" for a, b in MUSIC)
    music_zh = "背景音乐（节选并混入影片）：\n" + "\n".join(f"{a}\n{b}" for a, b in MUSIC)
    en_body = [
        "We used AI to build a 3D micro world in code, then played a photon inside it: from a drop of sea water into one "
        "water molecule, one of its hydrogen atoms, the atom's nucleus, and at last the inside of a proton. The relay "
        "takes us from infrared to gamma rays, through ultraviolet light, visible light, and X-rays. Shorter wavelengths "
        "help us resolve finer detail in ordinary imaging. A gamma photon produces an electron and a positron in the "
        "proton's electric field. Later, a higher-energy gamma photon hits the proton, producing a neutron and a "
        "positively charged pion.",
        "The hydrogen atom's clouds show the probability of finding the electron, "
        "calculated from its quantum states. The photon wavelengths and energies use physical values. The inside of "
        "the proton (quarks, gluons, the \"rubber band\") is a model based on the physics. Some sizes and speeds are "
        "exaggerated so you can see them. The "
        "model page shown in the intro lists, scene by scene, what is real, what is a drawing convention and what is exaggerated.",
        CTA[0],
        "中文配音：在音轨设置里选「中文」。",
        "The Earth image is \"Blue Marble 2007 West\" by NASA/Reto Stöckli (public domain). The two opening flights (from space down "
        "to the sea, and into the water) are AI-generated video (MiniMax Hailuo-02) made from that image and our own "
        f"stills. Everything after them is drawn by our own code.\n{EARTH_SOURCE}",
        music_en,
        f"By Lucas Academy Team ({SITE}). The narration is AI-generated with Louise's licensed voices (English, and a "
        "Chinese audio track).",
    ]
    zh_body = [
        "我们用 AI 写代码，搭了一个 3D 的微观世界，然后在里面扮演一颗光子：从一滴海水钻进一个水分子，再到它的一个氢原子、"
        "原子核，最后钻进一个质子里面。光子接力从红外光出发，经过紫外光、可见光和 X 射线，最后来到伽马射线。"
        "在普通成像中，较短的波长有助于分辨更小的细节。一颗伽马光子在质子的电场中产生了一个电子和一个正电子。"
        "随后，一颗能量更高的伽马光子撞上质子，产生了一个中子和一个带正电的 π 介子。",
        "氢原子的电子云根据量子态算出，表示在各处找到电子的概率。"
        "光子的波长和能量采用实际物理数值。"
        "质子内部（夸克、胶子、那根“橡皮筋”）是按物理图像画的示意，有些大小和速度为了看得见做了夸张。"
        "片头的模型网页逐个场景列出计算依据、绘制约定和夸张之处。",
        CTA[1],
        "地球图像是 NASA / Reto Stöckli 的“Blue Marble 2007 West”（公有领域）。开头从太空落到海面、再进入水中的两段，"
        f"是用这张图和我们自己的静帧让 AI 生成的视频（MiniMax Hailuo-02）。之后的画面全部由我们自己的代码绘制。\n{EARTH_SOURCE}",
        music_zh,
        f"作者 Lucas Academy Team（{SITE}）。配音为 AI 合成，使用 Louise 的授权声线（英文原声，另有中文音轨）。",
    ]
    settings = [
        f"Video: {FILM}-{version}.mp4 (1920×1080, 30 fps, {stamp}; first audio stream English, second Chinese)",
        f"Chinese audio track: {FILM}-{version}.zh.m4a (same length; Studio → Languages → Add audio track → Chinese)",
        f"Captions: {FILM}-{version}.en.srt (English), {FILM}-{version}.zh-Hans.srt (中文)",
        "Video language: English · Category: Education · Altered or synthetic content: yes (AI narration, AI-generated opening)",
        "Visibility: Unlisted unless the owner says otherwise (docs/PRODUCTION-CHECKLIST.md)",
        "Title: English source title and Chinese (Simplified) localized title",
        f"Audience: {AUDIENCE}",
    ]
    out = {}
    for lang, body in (("en", en_body), ("zh", zh_body)):
        out[lang] = upload_text(title=TITLES[lang], chapters=chapters(plan, starts, lang), duration=seconds, body=body,
                                own_tags=TOPICS, settings=settings, lang=lang)
    return out


def cover(film: Path, at: float, dst: Path, *, screenshot: Path | None = None) -> None:
    """Make a 1280×720 JPEG from the chosen screenshot or a frame of the picture-only edit."""
    from PIL import Image, ImageCms, ImageOps

    source: Path | BytesIO
    if screenshot is None:
        frame_bytes = subprocess.check_output([
            "ffmpeg", "-v", "error", "-ss", str(at), "-i", str(film), "-frames:v", "1",
            "-c:v", "png", "-f", "image2pipe", "-",
        ])
        source = BytesIO(frame_bytes)
    else:
        source = screenshot

    with Image.open(source) as frame:
        rgb = frame.convert("RGB")
        if profile := frame.info.get("icc_profile"):
            rgb = ImageCms.profileToProfile(rgb, BytesIO(profile), ImageCms.createProfile("sRGB"))
        img = ImageOps.fit(rgb, (1280, 720), Image.Resampling.LANCZOS)
        img.save(dst, "JPEG", quality=92, subsampling=0, optimize=True)
    assert dst.stat().st_size < 2_000_000, dst.stat().st_size


def python() -> Path:
    return next((p / ".venv-align/bin/python" for p in [ROOT, *ROOT.parents] if (p / ".venv-align/bin/python").is_file()), Path(sys.executable))


def gate(delivery: Path, qa: Path, version: str) -> list[str]:
    """qa.py gate on the delivery files: a report matches by sha256, so these must be the exact bytes checked."""
    out = []
    for track, extra in (("film", []), ("zh-track", ["--audio", str(delivery / "zh-track.m4a")])):
        r = subprocess.run([str(python()), "-B", str(ROOT / "scripts/qa/qa.py"), "gate", str(delivery / f"{FILM}-{version}.mp4"), *extra,
                            "--out", str(qa / track)], capture_output=True, text=True)
        out.append(f"{track}: exit {r.returncode}: {(r.stdout + r.stderr).strip()[-400:]}")
    return out


def desktop(delivery: Path, qa: Path, version: str) -> subprocess.CompletedProcess[str]:
    DESKTOP.mkdir(parents=True, exist_ok=True)
    names = {f"{FILM}-{version}.mp4": f"{FILM}-{version}.mp4", "zh-track.m4a": f"{FILM}-{version}.zh.m4a",
             f"{FILM}-{version}.en.srt": f"{FILM}-{version}.en.srt", f"{FILM}-{version}.zh.srt": f"{FILM}-{version}.zh-Hans.srt",
             "cover.jpg": "cover.jpg", "youtube-description.en.txt": "youtube-description.en.txt",
             "youtube-description.zh.txt": "youtube-description.zh.txt"}
    guide = (
        f"{TITLES['zh']}（{version}，作者已确认这一版成片）\n"
        f"英文标题 {TITLES['en']}\n\n"
        f"1. 上传 {FILM}-{version}.mp4。默认音轨为英文，请在 Studio 复核原声。\n"
        "2. 从 youtube-description.en.txt 分别复制标题和简介，简介从 0:00 开始。"
        "在 Studio → 语言添加简体中文，再从 youtube-description.zh.txt 复制中文标题和简介。\n"
        f"3. 中文配音：Studio → 语言 → 添加音轨 → 中文 → 选 {FILM}-{version}.zh.m4a（不要用 WAV，曾卡在处理中）。\n"
        f"4. 字幕：{FILM}-{version}.en.srt（英文）、{FILM}-{version}.zh-Hans.srt（中文）。\n"
        "5. 封面：cover.jpg（1280×720）。\n"
        "6. 可见性：默认不公开（Unlisted），公开或排期要作者明确说。\n"
        "7. 「改动或合成内容」选「是」（AI 配音，开头两段是 AI 生成的视频）。\n"
        "8. 受众选「不是为儿童制作」，保存后在详细信息里复核。\n"
    )
    with TemporaryDirectory(prefix=".photon-journey-", dir=DESKTOP) as temporary:
        staged = Path(temporary)
        hashes = {}
        for src, name in names.items():
            source, target = delivery / src, DESKTOP / name
            with source.open("rb") as stream:
                hashes[name] = hashlib.file_digest(stream, "sha256").hexdigest()
            if target.is_file() and target.stat().st_size == source.stat().st_size:
                with target.open("rb") as stream:
                    if hashlib.file_digest(stream, "sha256").hexdigest() == hashes[name]:
                        continue
            shutil.copyfile(source, staged / name)
        guide_file = staged / "上传说明.txt"
        guide_file.write_text(guide, encoding="utf-8")
        hashes[guide_file.name] = hashlib.sha256(guide.encode("utf-8")).hexdigest()
        sums = staged / "SHA256SUMS.txt"
        sums.write_text("".join(f"{hashes[name]}  {name}\n" for name in sorted(hashes)), encoding="utf-8")
        for path in staged.iterdir():
            if path != sums:
                path.replace(DESKTOP / path.name)
        sums.replace(DESKTOP / sums.name)
    return subprocess.run([str(python()), "-B", str(ROOT / "scripts/qa/qa.py"), "upload", str(DESKTOP), "--narrated",
                           "--out", str(qa / "film"), "--out", str(qa / "zh-track")], capture_output=True, text=True)


def main() -> None:
    args = sys.argv[1:]
    version = args[args.index("--version") + 1] if "--version" in args else "v04"
    cover_at_requested = "--cover-at" in args
    at = float(args[args.index("--cover-at") + 1]) if cover_at_requested else COVER_AT
    data = DATA_ROOT / version
    delivery, qa, edit = data / "delivery", data / "qa", data / "edit"
    approved_cover = edit / "cover-approved.jpg"
    cover_source = edit / "cover-source.png"
    plan = json.loads((edit / "plan.json").read_text())
    tl = json.loads((edit / "timeline.json").read_text())["timeline"]
    report = check(delivery, version, tl["total"])
    report["gate"] = gate(delivery, qa, version)
    ready = not report["problems"] and all(": exit 0:" in g for g in report["gate"])
    report["desktop"] = "not built: see the problems or gate results above"
    if ready:
        for lang, text in texts(plan, tl["starts"], report["film"]["seconds"], version).items():
            (delivery / f"youtube-description.{lang}.txt").write_text(text, encoding="utf-8")
        if approved_cover.is_file() and not cover_at_requested:
            shutil.copyfile(approved_cover, delivery / "cover.jpg")
        else:
            screenshot = cover_source if cover_source.is_file() and not cover_at_requested else None
            cover(edit / "picture.mp4", at, delivery / "cover.jpg", screenshot=screenshot)
        result = desktop(delivery, qa, version)
        report["desktop"] = f"exit {result.returncode}: {(result.stdout + result.stderr).strip()}"
        ready = result.returncode == 0
    (delivery / "package-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if not ready:
        print("\nNOT READY TO HAND OVER: see problems and gate above.")
        raise SystemExit(1)
    print(f"\nUpload folder: {DESKTOP}")


if __name__ == "__main__":
    main()
