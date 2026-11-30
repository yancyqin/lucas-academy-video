"""Render a cosmic-journey review cut (COSMIC-JOURNEY.md, "Review").

v1 was picture only (narration as subtitles on the script's estimates). From v2 the film carries Louise's narration:
one picture, two soundtracks, the black-hole film's delivery shape:

  out/cosmic-journey/picture.mp4                                  the composition CosmicJourney, muted, CRF 16, BT.709
                                                                  limited range straight from Remotion's RGB frames (a
                                                                  full→limited YUV conversion afterwards darkened it 2–4
                                                                  levels: measured 2026-11-30)
  public/cosmic-journey/review/cosmic-journey-<v>.mp4             English mix (default) + Chinese mix as a second
                                                                  audio stream (Apple AAC, 320k), en/zh subtitle
                                                                  tracks (mov_text, off by default), CRF 20
  public/cosmic-journey/review/cosmic-journey-<v>.zh.m4a          the Chinese track alone, the film's exact length
  public/cosmic-journey/review/cosmic-journey-<v>.{en,zh-Hans}.srt

  python3 scripts/cosmic-journey/review.py --version v2 [--skip-render]
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PUB = ROOT / "public/cosmic-journey"
OUT = ROOT / "out/cosmic-journey"
VENV_PY = next(p / ".venv-align/bin/python" for p in [ROOT, *ROOT.parents] if (p / ".venv-align/bin/python").is_file())


def run(cmd: list[str]) -> None:
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, cwd=ROOT)


def main() -> None:
    args = sys.argv[1:]
    version = args[args.index("--version") + 1] if "--version" in args else "v2"
    OUT.mkdir(parents=True, exist_ok=True)
    picture = OUT / "picture.mp4"
    run([str(VENV_PY), "-B", "scripts/cosmic-journey/build_timeline.py"])
    if "--skip-render" not in args:
        run(["npx", "remotion", "render", "src/index.ts", "CosmicJourney", str(picture), "--muted", "--concurrency=2",
             "--crf=16", "--color-space=bt709", "--timeout=240000", "--offthreadvideo-cache-size-in-bytes=3000000000"])
    review = PUB / "review"
    review.mkdir(exist_ok=True)
    film = review / f"cosmic-journey-{version}.mp4"
    srt = {lang: OUT / "delivery" / f"cosmic-journey.{lang}.srt" for lang in ("en", "zh-Hans")}
    audio = PUB / "audio"
    run(["ffmpeg", "-v", "error", "-y", "-i", str(picture), "-i", str(audio / "en.mix.wav"), "-i", str(audio / "zh.mix.wav"),
         "-i", str(srt["en"]), "-i", str(srt["zh-Hans"]),
         "-map", "0:v", "-map", "1:a", "-map", "2:a", "-map", "3", "-map", "4",
         "-c:v", "libx264", "-crf", "20", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
         "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
         "-c:a", "aac_at", "-b:a", "320k", "-ar", "48000", "-c:s", "mov_text",
         "-metadata:s:a:0", "language=eng", "-metadata:s:a:0", "title=English",
         "-metadata:s:a:1", "language=chi", "-metadata:s:a:1", "title=中文",
         "-disposition:a:0", "default", "-disposition:a:1", "0",
         "-metadata:s:s:0", "language=eng", "-metadata:s:s:0", "title=English",
         "-metadata:s:s:1", "language=chi", "-metadata:s:s:1", "title=中文",
         "-disposition:s:0", "0", "-disposition:s:1", "0", str(film)])
    run(["ffmpeg", "-v", "error", "-y", "-i", str(audio / "zh.mix.wav"), "-c:a", "aac_at", "-b:a", "320k", "-ar", "48000",
         str(review / f"cosmic-journey-{version}.zh.m4a")])
    for lang, path in srt.items():
        shutil.copyfile(path, review / f"cosmic-journey-{version}.{lang}.srt")
    print(film)


if __name__ == "__main__":
    main()
