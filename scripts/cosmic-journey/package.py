"""Delivery for the cosmic-journey film (see COSMIC-JOURNEY.md).

Never uploads. It copies one approved review cut into out/cosmic-journey/delivery/, checks it, writes the upload text,
makes the cover, asks the global QA gate about the film and the Chinese track, and only when everything passed builds
the Desktop upload folder (owner 2026-11-30: 「你做好以后，把需要打包上传的都放桌面」) and checks it with qa.py upload.

  delivery-check.json      the film (1920×1080, 30 fps, English then Chinese AAC, length = timeline), the Chinese M4A
                           (same length), both SRTs, -16 LUFS ±0.5 and true peak <= -1.0 dBTP for every track
  youtube-description.en.txt / .zh.txt
                           scripts/youtube_text.py: each description STARTS with the full chapter list from 0:00
                           (AGENTS.md "YouTube description order"), then the text, credits and hashtags
  cover.jpg                1280×720, under 2 MB: the approved text-free frame from the opening

  .venv-align/bin/python -B scripts/cosmic-journey/package.py --version v8 --cover-from <png of a 1920×1080 frame>
  (the cover needs PIL, which the system python3 lacks; ../.venv-align from a worktree)
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
PUB = ROOT / "public/cosmic-journey"
OUT = ROOT / "out/cosmic-journey"
DELIVERY = OUT / "delivery"
FILM = "cosmic-journey"
sys.path.insert(0, str(ROOT / "scripts"))
from youtube_text import upload_text  # noqa: E402

TITLES = {
    "en": "We Built a Raindrop Spaceship with AI — From the Big Bang to the Far Future",
    "zh": "我们用 AI 造了一艘水滴飞船，从大爆炸飞到遥远未来",
}
DESKTOP = Path.home() / "Desktop" / "We Build a 亚光速水滴飞船 With AI-上传"
COVER_SOURCE = PUB / "stills/hook-14.png"
AUDIENCE = "No, it's not made for kids"
SITE = "https://is.lucasacademy.org"
CLAIR_SOURCE = "https://commons.wikimedia.org/wiki/File:Clair_de_lune_(Claude_Debussy)_Suite_bergamasque.ogg"
CLAIR_LICENSE = "https://creativecommons.org/licenses/by/3.0/"
TOPICS = ["space", "universe", "physics", "astronomy", "relativity", "lightspeed", "bigbang", "galaxies", "wormhole",
          "ai", "science", "宇宙", "光速"]
# The script's chapters are named in Chinese only; the English names are the same chapters in plain words.
CHAPTERS_EN = {"CH0": "A light-speed ship", "CH1": "The fastest thing: light",
               "CH2": "Near light speed: the faster you go, the slower time runs", "CH3": "The fast-forward button",
               "CH4": "From the very beginning", "CH5": "The skeleton of the universe",
               "CH6": "Shortcuts through space-time", "CH7": "One possible future, and the very small"}
TOUR = ("A pretend tour of today's universe", "假装一下：逛一逛今天的宇宙")   # the tour home (line CJ504) gets its own chapter
CTA = ("What do you want to build? Leave a comment, and we can build it for you.",
       "你想造什么？在评论区留个言，我们可以帮你造出来。")


def probe(path: Path) -> dict:
    return json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                                     capture_output=True, text=True, check=True).stdout)


def loudness(path: Path, stream: str = "a:0") -> tuple[float, float]:
    err = subprocess.run(["ffmpeg", "-nostats", "-hide_banner", "-i", str(path), "-map", f"0:{stream}", "-af", "ebur128=peak=true",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    summary = err[err.rfind("Summary:"):]
    return float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary)[1]), float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summary)[1])


def gather(version: str) -> None:
    """The approved review cut's exact bytes into delivery/ (the gate finds its report by the film's sha256)."""
    review = PUB / "review"
    DELIVERY.mkdir(parents=True, exist_ok=True)
    for src, dst in ((review / f"{FILM}-{version}.mp4", f"{FILM}.mp4"), (review / f"{FILM}-{version}.zh.m4a", f"{FILM}.zh.m4a"),
                     (review / f"{FILM}-{version}.en.srt", f"{FILM}.en.srt"), (review / f"{FILM}-{version}.zh-Hans.srt", f"{FILM}.zh-Hans.srt")):
        shutil.copyfile(src, DELIVERY / dst)


def check(tl: dict) -> dict:
    film, m4a = DELIVERY / f"{FILM}.mp4", DELIVERY / f"{FILM}.zh.m4a"
    p, q = probe(film), probe(m4a)
    v = next(s for s in p["streams"] if s["codec_type"] == "video")
    audio = [s for s in p["streams"] if s["codec_type"] == "audio"]
    report = {"film": {"file": film.name, "bytes": film.stat().st_size, "seconds": round(float(p["format"]["duration"]), 3),
                       "video": f"{v['codec_name']} {v.get('pix_fmt')} {v['width']}x{v['height']} {v['r_frame_rate']} {v.get('color_range')}",
                       "audio": [f"{s['codec_name']} {s.get('sample_rate')} Hz {s.get('channels')} ch {s.get('tags', {}).get('language')}"
                                 + (" default" if s.get("disposition", {}).get("default") else "") for s in audio]},
              "zh_m4a": {"file": m4a.name, "bytes": m4a.stat().st_size, "seconds": round(float(q["format"]["duration"]), 3)},
              "timelineSeconds": tl["durationSeconds"], "deliverable_timeline": tl["deliverable"], "timelineProblems": tl["problems"]}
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
    if abs(report["film"]["seconds"] - tl["durationSeconds"]) > 0.1 or abs(report["zh_m4a"]["seconds"] - report["film"]["seconds"]) > 0.1:
        problems.append("lengths differ (film, timeline, Chinese track)")
    if not tl["deliverable"]:
        problems.append("the timeline is not deliverable: " + "; ".join(tl["problems"]))
    report["problems"] = problems
    return report


def chapters(tl: dict, lang: str) -> list[tuple[float, str]]:
    out = [(s["start"], CHAPTERS_EN[s["id"]] if lang == "en" else s["zh"]) for s in tl["sections"]]
    tour = next(l for l in tl["lines"] if l["id"] == "CJ504")
    out.append((tour["start"], TOUR[0] if lang == "en" else TOUR[1]))
    return sorted(out)


def texts(tl: dict, report: dict, version: str) -> dict:
    minutes, seconds = divmod(round(report["film"]["seconds"]), 60)
    stamp = f"{minutes}:{seconds:02d}"
    credits = tl["music"]["credits"]
    en_credits = [credits[0], "Excerpted and mixed as background music.", f"Recording: {CLAIR_SOURCE}",
                  f"License: {CLAIR_LICENSE}", *credits[1:]]
    zh_credits = [credits[0], "节选并混入影片配乐。", f"录音来源：{CLAIR_SOURCE}",
                  f"许可：{CLAIR_LICENSE}", *credits[1:]]
    en_body = [
        "We built a little mirror droplet ship with AI and flew it through the whole history of the universe: from the "
        "first quantum ripples, through a glowing fog and the first stars, to the cosmic web, a pretend tour home past "
        "the Virgo Cluster, Andromeda, the Milky Way and Saturn, a wormhole, a warp bubble, and one possible far future.",
        "What you see near light speed is real physics: the stars crowd ahead and turn blue, time on board slows down, "
        "and at nearly light speed the ship can fast-forward through billions of years. What is simulated or "
        "pretend is said out loud: from the fast-forward on, the eras are simulations; the fast tour home is pretend; the wormhole and the "
        "warp bubble are models that would need negative energy.",
        CTA[0],
        "中文配音：在音轨设置里选「中文」。",
        "Music:\n" + "\n".join(en_credits),
        f"By Lucas Academy Team ({SITE}). The narration is AI-generated with Louise's licensed voices (English, and a "
        "Chinese audio track). Every picture is drawn by our own code: no stock footage.",
    ]
    zh_body = [
        "我们和 AI 一起造了一艘小小的镜面水滴飞船，坐着它飞过整个宇宙的历史：从最初的量子涟漪，穿过发光的雾，看第一批星星亮起来，"
        "到宇宙网；再假装一下，飞速逛一逛今天的宇宙：室女座星系团、仙女座、银河系和土星；然后是虫洞、曲率泡，和一种可能的遥远未来。",
        "接近光速时看到的样子是真实的物理：星星挤到前方、变蓝，船上的时间变慢，接近光速的飞船可以快进几十亿年。"
        "哪些是模拟、哪些是假装，片子里都说了：从快进开始，宇宙的各个时代都是模拟；飞速回家的那段旅行是假装的；虫洞和曲率泡是理论模型，需要负能量。",
        CTA[1],
        "背景音乐：\n" + "\n".join(zh_credits),
        f"作者 Lucas Academy Team（{SITE}）。配音为 AI 合成，使用 Louise 的授权声线（英文原声，另有中文音轨）。"
        "画面全部由我们自己的代码绘制，没有素材库画面。",
    ]
    settings = [
        f"Video: {FILM}-{version}.mp4 (1920×1080, 30 fps, {stamp}; first audio stream English, second Chinese)",
        f"Chinese audio track: {FILM}-{version}.zh.m4a (same length; Studio → Languages → Add audio track → Chinese)",
        f"Captions: {FILM}-{version}.en.srt (English), {FILM}-{version}.zh-Hans.srt (中文)",
        "Video language: English · Category: Education · Altered or synthetic content: yes (synthetic narration)",
        "Visibility: Unlisted unless the owner says otherwise (docs/PRODUCTION-CHECKLIST.md)",
        "Title: English source title and Chinese (Simplified) localized title",
        f"Audience: {AUDIENCE}",
    ]
    duration = report["film"]["seconds"]
    return {
        "en": upload_text(title=TITLES["en"], chapters=chapters(tl, "en"), duration=duration, body=en_body, own_tags=TOPICS,
                          settings=settings, lang="en"),
        "zh": upload_text(title=TITLES["zh"], chapters=chapters(tl, "zh"), duration=duration, body=zh_body, own_tags=TOPICS,
                          settings=settings, lang="zh"),
    }


def cover(src: Path, dst: Path) -> None:
    """1280×720 JPEG of the opening with the approved crop and shading."""
    from PIL import Image
    with Image.open(src) as original:
        frame = original.convert("RGB")
    w, h = frame.size
    box = (round(0.047 * w), round(0.093 * h), round(0.954 * w), h)          # 16:9, the ship a little higher
    img = frame.crop(box).resize((1280, 720), Image.LANCZOS)
    grad = Image.linear_gradient("L").resize((1280, 720)).point(lambda x: max(0, int((x - 110) * 1.4)))
    img = Image.composite(Image.new("RGB", (1280, 720), (3, 5, 12)), img, grad)
    img.save(dst, "JPEG", quality=94, subsampling=0, optimize=True)


def gate() -> list[str]:
    """qa.py gate on the delivery copies. The film's reports live in out/cosmic-journey/qa/<track> (where review checks
    write them), not in qa.py's default out/qa, so each gate is pointed there; a report matches by the file's sha256,
    so the delivery copy must be the exact bytes that were checked and approved."""
    py = next((p / ".venv-align/bin/python" for p in [ROOT, *ROOT.parents] if (p / ".venv-align/bin/python").is_file()), Path(sys.executable))
    out = []
    for track, extra in (("film", []), ("zh-track", ["--audio", str(DELIVERY / f"{FILM}.zh.m4a")])):
        r = subprocess.run([str(py), "-B", str(ROOT / "scripts/qa/qa.py"), "gate", str(DELIVERY / f"{FILM}.mp4"), *extra,
                            "--out", str(OUT / "qa" / track)],
                           capture_output=True, text=True)
        out.append(f"{track}: exit {r.returncode}: {(r.stdout + r.stderr).strip()[-400:]}")
    return out


def desktop(version: str) -> str:
    DESKTOP.mkdir(parents=True, exist_ok=True)
    names = {f"{FILM}.mp4": f"{FILM}-{version}.mp4", f"{FILM}.zh.m4a": f"{FILM}-{version}.zh.m4a",
             f"{FILM}.en.srt": f"{FILM}-{version}.en.srt", f"{FILM}.zh-Hans.srt": f"{FILM}-{version}.zh-Hans.srt",
             "cover.jpg": "cover.jpg", "youtube-description.en.txt": "youtube-description.en.txt",
             "youtube-description.zh.txt": "youtube-description.zh.txt"}
    guide = (
        f"{TITLES['en']}（{version}，作者已确认这一版）\n"
        f"中文标题 {TITLES['zh']}\n\n"
        f"1. 上传 {FILM}-{version}.mp4（英文原声；文件里第二条音轨是中文，YouTube 只用第一条）。\n"
        f"2. 标题和简介：复制 youtube-description.en.txt；中文简介在 youtube-description.zh.txt（Studio → 语言 → 添加语言）。\n"
        f"3. 中文配音：Studio → 语言 → 添加音轨 → 中文 → 选 {FILM}-{version}.zh.m4a（不要用 WAV，曾卡在处理中）。\n"
        f"4. 字幕：{FILM}-{version}.en.srt（英文）、{FILM}-{version}.zh-Hans.srt（中文）。\n"
        "5. 封面：cover.jpg（1280×720）。\n"
        "6. 可见性：默认不公开（Unlisted），公开或排期要作者明确说。\n"
        "7. 「改动或合成内容」选「是」（AI 配音）。\n"
        "8. 受众选「不是为儿童制作」，保存后在详细信息里复核。\n"
    )
    with TemporaryDirectory(prefix=".cosmic-journey-", dir=DESKTOP) as temporary:
        staged = Path(temporary)
        hashes = {}
        for src, name in names.items():
            source = DELIVERY / src
            target = DESKTOP / name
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
    py = next((p / ".venv-align/bin/python" for p in [ROOT, *ROOT.parents] if (p / ".venv-align/bin/python").is_file()), Path(sys.executable))
    r = subprocess.run([str(py), "-B", str(ROOT / "scripts/qa/qa.py"), "upload", str(DESKTOP), "--narrated",
                        "--out", str(OUT / "qa" / "film"), "--out", str(OUT / "qa" / "zh-track")], capture_output=True, text=True)
    return f"exit {r.returncode}: {(r.stdout + r.stderr).strip()}"


def main() -> None:
    args = sys.argv[1:]
    version = args[args.index("--version") + 1] if "--version" in args else "v8"
    src = Path(args[args.index("--cover-from") + 1]) if "--cover-from" in args else COVER_SOURCE
    gather(version)
    tl = json.loads((PUB / "timeline.json").read_text())
    report = check(tl)
    for lang, text in texts(tl, report, version).items():
        (DELIVERY / f"youtube-description.{lang}.txt").write_text(text, encoding="utf-8")
    if src.is_file():
        cover(src, DELIVERY / "cover.jpg")
    else:
        report["problems"].append(f"cover frame is missing: {src}")
    report["gate"] = gate()
    ready = not report["problems"] and all(": exit 0:" in g for g in report["gate"])
    report["desktop"] = desktop(version) if ready else "not built: the problems or the gate above"
    (OUT / "delivery-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if not ready:
        print("\nNOT READY TO HAND OVER: see problems and gate above.")
        raise SystemExit(1)
    print(f"\nUpload folder: {DESKTOP}")


if __name__ == "__main__":
    main()
