"""The upload folders for the Photon Journey room short, v03 (docs/photon-journey/room-short.md).

Owner 2026-12-04, after watching both cuts: 「我看了都可以，放到桌面上传包吧」. Never uploads. Each cut must already pass
`qa.py gate` (the same bytes, nothing failed, every 拿不准 decided). Writes the upload text and the landscape cover into
each run's delivery/, then builds two Desktop folders and checks each with `qa.py upload`:

  「光子之旅房间短片 Photon Journey Room-竖屏-上传」  the 9:16 Short: mp4, Chinese SRT, descriptions (a Short has no chapters)
  「光子之旅房间短片 Photon Journey Room-横屏-上传」  the 16:9 video: mp4, Chinese + English SRT, cover, descriptions that
                                                  start with the chapters

Two folders, not one: qa.py upload treats a folder as Shorts only when every mp4 in it is vertical, and a 16:9 video
needs chapters, a cover and both SRTs.

  .venv-align/bin/python -B scripts/photon-journey/room_short_package.py [--cover-at SECONDS]
  .venv-align/bin/python -B scripts/photon-journey/room_short_package.py --cut nocturne
  .venv-align/bin/python -B scripts/photon-journey/room_short_package.py --cut op9-2
  .venv-align/bin/python -B scripts/photon-journey/room_short_package.py --cut musopen
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from youtube_tags import hashtags, tags  # noqa: E402
from youtube_text import upload_text  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from package import cover, python  # noqa: E402

DATA = Path("/Users/yqin/repo/playground/lucas-academy-video-data/photon-journey-20261202")
NAME = "photon-journey-room-short"
FOLDER = "光子之旅房间短片 Photon Journey Room"
CUTS = {   # run dir, version, Desktop folder
    "portrait": (DATA / "room-short-v03", "v03", Path.home() / "Desktop" / f"{FOLDER}-竖屏-上传"),
    "landscape": (DATA / "room-short-v03-landscape", "v03-landscape", Path.home() / "Desktop" / f"{FOLDER}-横屏-上传"),
    "nocturne": (DATA / "room-short-v04", "v04", Path.home() / "Desktop" / f"{FOLDER}-竖屏-肖邦夜曲-上传"),
    "op9-2": (DATA / "room-short-v05", "v05", Path.home() / "Desktop" / f"{FOLDER}-竖屏-降E大调夜曲-上传"),
    "musopen": (DATA / "room-short-v06", "v06", Path.home() / "Desktop" / f"{FOLDER}-竖屏-Musopen夜曲-上传"),
}
LANDSCAPE_COVER = DATA / "v04/cover-options-2026-12-03/02-through-the-atom.jpg"
FILM_LINK = "https://youtu.be/8K59_s4kJgI"   # the narrated long film, We Build A Journey to Quark (Unlisted)
SITE = "https://is.lucasacademy.org"
PORTRAIT_TITLES = {
    "en": "Photon Journey: from a Drop of Sea Water to the Quarks",
    "zh": "光子之旅：从一滴海水飞到夸克",
}
LANDSCAPE_TITLES = {
    "en": "We Build A Journey to Quark (Music-Only Version)",
    "zh": "我们共建了一段通往夸克的旅程（纯音乐版）",
}
TOPICS = ["physics", "photon", "light", "quantum", "atom", "molecule", "water", "hydrogen", "proton", "quark",
          "science", "museum", "3d", "ai", "光子", "量子"]
MUSIC = ("Erik Satie, Gymnopédie No. 3. Piano: Wikimedia Commons user Teknopazzo. CC0.",
         "https://commons.wikimedia.org/wiki/File:Gymnop%C3%A9die_no.3.ogg")
NOCTURNE_SCORE = ("First Editions of Fryderyk Chopin’s Music, © 2017–2021 The Fryderyk Chopin Institute (nifc.pl), "
                  "chopinscores.org, CC BY 4.0. https://creativecommons.org/licenses/by/4.0/")
NOCTURNE_SCORE_PAGE = "https://noctavepiano.com/en/sheet-music/chopin-nocturne-op15-3/"
NOCTURNE_PIANO_PAGE = "https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html#UprightKW"
NOCTURNE_MUSIC = {
    "en": ("Frédéric Chopin, Nocturne in G minor, Op. 15 No. 3 (excerpt). Lucas Academy rendered the piano performance from the score.",
           f"Noctave MusicXML edition. {NOCTURNE_SCORE}", NOCTURNE_SCORE_PAGE,
           "Upright Piano KW samples by Gonzalo and Roberto (FreePats), CC0 1.0.", NOCTURNE_PIANO_PAGE),
    "zh": ("肖邦《G 小调夜曲》Op. 15 No. 3（节选）。Lucas Academy 按乐谱制作的钢琴演奏。",
           f"乐谱为 Noctave 的 MusicXML 版。{NOCTURNE_SCORE}", NOCTURNE_SCORE_PAGE,
           "琴音采样为 FreePats 的 Upright Piano KW，由 Gonzalo 和 Roberto 录制，采用 CC0 1.0。", NOCTURNE_PIANO_PAGE),
}
OP9_SCORE = ("https://github.com/pl-wnifc/humdrum-chopin-first-editions/blob/"
             "95dfb105c1669c72d10b04088566154f12d3dc1c/kern/009-1b-Sm-002.krn")
OP9_MUSIC = {
    "en": ("Frédéric Chopin, Nocturne in E-flat major, Op. 9, No. 2 (excerpt). Lucas Academy rendered the piano performance from the score.",
           NOCTURNE_SCORE, OP9_SCORE,
           "Upright Piano KW samples by Gonzalo and Roberto (FreePats), CC0 1.0.", NOCTURNE_PIANO_PAGE),
    "zh": ("肖邦《降 E 大调夜曲》Op. 9, No. 2（节选）。Lucas Academy 按乐谱制作的钢琴演奏。",
           NOCTURNE_SCORE, OP9_SCORE,
           "琴音采样为 FreePats 的 Upright Piano KW，由 Gonzalo 和 Roberto 录制，采用 CC0 1.0。", NOCTURNE_PIANO_PAGE),
}
MUSOPEN_RECORDING_PAGE = ("https://commons.wikimedia.org/wiki/File:Chopin_-_Nocturne_No._2_in_E-flat_major,"
                         "_Op._9_No._2_(Frank_Levy).flac")
MUSOPEN_MUSIC = {
    "en": ("Frédéric Chopin, Nocturne in E-flat major, Op. 9, No. 2 (excerpt). Musopen piano recording, released into the public domain.",
           MUSOPEN_RECORDING_PAGE),
    "zh": ("肖邦《降 E 大调夜曲》Op. 9, No. 2（节选）。使用 Musopen 发布到公有领域的钢琴录音。", MUSOPEN_RECORDING_PAGE),
}
NOCTURNE_CREDITS = {"nocturne": NOCTURNE_MUSIC, "op9-2": OP9_MUSIC, "musopen": MUSOPEN_MUSIC}
# Chapters start where the flight log says that part starts (the landscape cut; the portrait is the same flight)
CHAPTERS = [
    (lambda f: True, "Sunlight in the sea, and a water molecule", "海里的阳光，一个水分子"),
    (lambda f: f["ride"] == "split", "The split: a hydrogen atom", "拆开：一个氢原子"),
    (lambda f: f["ride"] == "atom+dive", "The hydrogen atom: light in, light out", "氢原子：光进来，光出去"),
    (lambda f: (f.get("caption") or {}).get("text", "").startswith("An X-ray"), "X-rays and gamma rays", "X 射线和伽马射线"),
    (lambda f: f["place"] == "nucleus", "The nucleus: one proton", "原子核：一个质子"),
    (lambda f: f["place"] == "nucleus" and f["phase"] == "out", "Inside the proton", "质子内部"),
    (lambda f: f["ride"] == "ascent", "Back up to the sea", "回到海里"),
]


def chapters(frames: list[dict], lang: str) -> list[tuple[float, str]]:
    out, i = [], 0
    for test, en, zh in CHAPTERS:
        i = next(k for k in range(i, len(frames)) if test(frames[k]))
        out.append((i / 30, en if lang == "en" else zh))
    return out


def body(lang: str, music_credits: tuple[str, ...] = MUSIC) -> list[str]:
    music = "\n".join(music_credits)
    if lang == "en":
        return [
            "A flight through Photon Journey, a room in our online 3D museum, flown the way a visitor flies it. You are "
            "a photon: from sunlight in the sea into one water molecule, one of its hydrogen atoms, the atom's nucleus "
            "and the inside of a proton, then back up to the sea. Some waits and rides are sped up.",
            "Music only. The words on the screen are the room's own labels; the Chinese subtitles translate them.",
            "We built the room in code with AI, and that code draws every frame live: there is no AI-generated video. "
            "The hydrogen atom's clouds are computed from its quantum states, and the photons' wavelengths and "
            "energies are physical values. The inside of the proton is a picture based on the physics; some sizes and "
            "speeds are exaggerated so you can see them.",
            "What other particles would you like to meet? Leave us a comment.",
            "Music:\n" + music,
            f"By Lucas Academy Team ({SITE}).",
        ]
    return [
        "在我们线上 3D 博物馆的“光子之旅”房间里，像参观者那样飞一趟。你是一颗光子：从海里的阳光出发，钻进一个水分子、"
        "它的一个氢原子、原子核，再钻进一个质子里面，最后回到海里。有些等待和过场加快了。",
        "纯音乐，没有旁白。画面上的字是房间自己的英文标签，中文字幕是它们的翻译。",
        "这个房间是我们用 AI 写代码搭出来的，每一帧都由这些代码实时绘制，没有 AI 生成的视频。"
        "氢原子的电子云根据量子态算出，光子的波长和能量采用实际物理数值。"
        "质子内部是按物理图像画的示意，有些大小和速度为了看得见做了夸张。",
        "你还想认识什么样的粒子？欢迎留言。",
        "背景音乐（节选）：\n" + music,
        f"作者 Lucas Academy Team（{SITE}）。",
    ]


def settings(cut: str, mp4: str, seconds: float) -> list[str]:
    m, s = divmod(round(seconds), 60)
    common = [
        "Video language: English (the words on the picture) · Category: Education",
        "Altered or synthetic content: no (drawn live by our own code: no AI-generated video or voice, nothing "
        "made to look like real people or places); the owner decides",
        "Visibility: Unlisted unless the owner says otherwise (docs/PRODUCTION-CHECKLIST.md)",
        "Title: English source title and Chinese (Simplified) localized title",
        "Audience: No, it's not made for kids (as the long film)",
    ]
    if cut == "musopen":
        common.append("Music: the original Musopen recording used in the earlier Lucas Academy films")
    elif cut in NOCTURNE_CREDITS:
        common.append("Music: a new piano performance of Chopin's Nocturne, rendered from the credited score and CC0 samples")
    else:
        common.append("Content ID: UMG (Decca) claimed this Satie piece on the long film from a Pascal Rogé reference; ours is "
                      "Teknopazzo's CC0 recording. If it is claimed here too, dispute it the same way")
    if cut != "landscape":
        return [f"Video: {mp4}.mp4 (Short, 1080×1920, 30 fps, {m}:{s:02d}, music only)",
                f"Captions: {mp4}.zh-Hans.srt (中文); the English is on the picture",
                f"Related video: the long film We Build A Journey to Quark, {FILM_LINK}", *common]
    return [f"Video: {mp4}.mp4 (1920×1080, 30 fps, {m}:{s:02d}, music only)",
            f"Captions: {mp4}.zh-Hans.srt (中文), {mp4}.en.srt (English, the words on the picture)",
            f"Card or end screen (optional): the long film We Build A Journey to Quark, {FILM_LINK}", *common]


def short_text(title: str, lang: str, setting_rows: list[str], music_credits: tuple[str, ...] = MUSIC) -> str:
    """upload_text's layout for a Short: no chapters (YouTube shows none on a Short), #shorts first."""
    desc = "\n\n".join([*body(lang, music_credits), "#shorts " + hashtags(TOPICS)])
    assert "<" not in desc and ">" not in desc and len(desc) <= 5000 and 0 < len(title) <= 100
    count = (f"（可直接粘贴，约 {len(desc)} 字符，YouTube 上限 5000）" if lang == "zh"
             else f"(paste as is, about {len(desc)} characters; YouTube allows 5000)")
    rows = "\n".join(f"· {r}" for r in setting_rows)
    return f"【标题 / Title】\n{title}\n\n【简介 / Description】{count}\n{desc}\n\n【标签 / Tags】\n{tags(TOPICS)}\n\n【上传设置 / Upload settings】\n{rows}\n"


def guide(cut: str, mp4: str, titles: dict[str, str], cover_at: float | None) -> str:
    version = f"竖屏 {CUTS[cut][1]}，肖邦夜曲配乐" if cut in NOCTURNE_CREDITS else (
        f"{'竖屏短视频' if cut == 'portrait' else '横屏'} v03，作者 2026-12-04 已确认：「我看了都可以，放到桌面上传包吧」")
    rows = [f"{titles['zh']}（{version}）",
            f"英文标题 {titles['en']}", "",
            f"1. 上传 {mp4}.mp4。纯音乐，没有旁白。",
            "2. 从 youtube-description.en.txt 复制英文标题和简介；在 Studio → 语言添加简体中文，再从 "
            "youtube-description.zh.txt 复制中文标题和简介。"]
    if cut != "landscape":
        rows += [f"3. 字幕：{mp4}.zh-Hans.srt（中文）。英文本来就在画面上。",
                 "4. 封面：竖屏短视频在 YouTube 里从视频帧里选。",
                 f"5. 相关视频：设成长片 We Build A Journey to Quark（{FILM_LINK}）。"]
    else:
        cover_note = "沿用有旁白版第 2 张无字封面" if cover_at is None else f"取自横屏成片 {cover_at:g} 秒"
        rows += [f"3. 字幕：{mp4}.zh-Hans.srt（中文）、{mp4}.en.srt（英文，就是画面上的字）。",
                 f"4. 封面：cover.jpg（1280×720，{cover_note}）。",
                 f"5. 卡片或片尾画面（可选）：长片 We Build A Journey to Quark（{FILM_LINK}）。"]
    rows += ["6. 可见性：默认不公开（Unlisted），公开或排期要作者明确说。",
             "7. 「改动或合成内容」：建议选「否」（画面由我们的代码实时绘制，没有 AI 生成的视频或声音），由作者决定。",
             "8. 受众选「不是为儿童制作」，保存后在详细信息里复核。"]
    if cut in NOCTURNE_CREDITS:
        rows.append("9. 在 Studio 核对版权检查。配乐署名与来源已列入中英文简介。")
    else:
        rows.append("9. 如果萨蒂的曲子又被 UMG 认领：我们用的是 Teknopazzo 的 CC0 录音，按长片的方式申诉。")
    return "\n".join(rows) + "\n"


def sha(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def gate(mp4: Path, qa: Path) -> None:
    r = subprocess.run([str(python()), "-B", str(ROOT / "scripts/qa/qa.py"), "gate", str(mp4), "--out", str(qa)],
                       capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"{mp4.name} has not passed the gate: {(r.stdout + r.stderr).strip()}")


def build(cut: str, at: float | None, frames: list[dict]) -> subprocess.CompletedProcess[str]:
    run, version, desktop = CUTS[cut]
    mp4 = f"{NAME}-{version}"
    delivery, qa = run / "delivery", run / "qa/film"
    gate(delivery / f"{mp4}.mp4", qa)
    seconds = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                                             str(delivery / f"{mp4}.mp4")], text=True))
    rows = settings(cut, mp4, seconds)
    titles = LANDSCAPE_TITLES if cut == "landscape" else PORTRAIT_TITLES
    names = [f"{mp4}.mp4", f"{mp4}.zh-Hans.srt"]
    for lang in ("en", "zh"):
        if cut != "landscape":
            text = short_text(titles[lang], lang, rows, NOCTURNE_CREDITS.get(cut, {}).get(lang, MUSIC))
        else:
            text = upload_text(title=titles[lang], chapters=chapters(frames, lang), duration=seconds, body=body(lang),
                               own_tags=TOPICS, settings=rows, lang=lang)
        (delivery / f"youtube-description.{lang}.txt").write_text(text, encoding="utf-8")
        names.append(f"youtube-description.{lang}.txt")
    if cut == "landscape":
        if at is None:
            shutil.copyfile(LANDSCAPE_COVER, delivery / "cover.jpg")
        else:
            cover(delivery / f"{mp4}.mp4", at, delivery / "cover.jpg")
        names += [f"{mp4}.en.srt", "cover.jpg"]
    desktop.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".room-short-", dir=desktop) as tmp:
        staged, hashes = Path(tmp), {}
        for name in names:
            src, dst = delivery / name, desktop / name
            hashes[name] = sha(src)
            if not (dst.is_file() and dst.stat().st_size == src.stat().st_size and sha(dst) == hashes[name]):
                shutil.copyfile(src, staged / name)
        (staged / "上传说明.txt").write_text(guide(cut, mp4, titles, at), encoding="utf-8")
        hashes["上传说明.txt"] = sha(staged / "上传说明.txt")
        (staged / "SHA256SUMS.txt").write_text("".join(f"{hashes[n]}  {n}\n" for n in sorted(hashes)), encoding="utf-8")
        for path in staged.iterdir():
            path.replace(desktop / path.name)
    return subprocess.run([str(python()), "-B", str(ROOT / "scripts/qa/qa.py"), "upload", str(desktop), "--out", str(qa)],
                          capture_output=True, text=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cover-at", type=float)
    parser.add_argument("--cut", choices=CUTS)
    args = parser.parse_args()
    cuts = (args.cut,) if args.cut else ("portrait", "landscape")
    frames = []
    if "landscape" in cuts:
        frames = [json.loads(l) for l in (CUTS["landscape"][0] / "picture/frames.jsonl").read_text().splitlines() if l.strip()]
    report = {}
    for cut in cuts:
        r = build(cut, args.cover_at, frames)
        report[cut] = {"folder": str(CUTS[cut][2]), "upload_check": f"exit {r.returncode}: {(r.stdout + r.stderr).strip()}"}
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if any(not v["upload_check"].startswith("exit 0") for v in report.values()):
        raise SystemExit("NOT READY TO HAND OVER: see the upload checks above")


if __name__ == "__main__":
    main()
