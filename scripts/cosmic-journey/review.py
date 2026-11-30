"""Render the cosmic-journey PICTURE-ONLY review cut (COSMIC-JOURNEY.md, "Review").

The owner signs off on the picture before any narration is recorded. The cut is silent; the narration rides along
as two soft subtitle tracks (English first, Chinese second) on the script's estimated times, so it can be read
against the picture and switched off — nothing is burned in.

  out/cosmic-journey/picture.mp4                                  the composition CosmicJourney, muted, CRF 16
  public/cosmic-journey/review/cosmic-journey-picture-<v>.mp4     + en/zh subtitle tracks (mov_text), CRF 21

  python3 scripts/cosmic-journey/review.py [--version v1] [--skip-render]
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PUB = ROOT / "public/cosmic-journey"
OUT = ROOT / "out/cosmic-journey"


def run(cmd: list[str]) -> None:
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, cwd=ROOT)


def main() -> None:
    args = sys.argv[1:]
    version = args[args.index("--version") + 1] if "--version" in args else "v1"
    OUT.mkdir(parents=True, exist_ok=True)
    picture = OUT / "picture.mp4"
    run(["python3", "scripts/cosmic-journey/build_timeline.py"])
    if "--skip-render" not in args:
        run(["npx", "remotion", "render", "src/index.ts", "CosmicJourney", str(picture), "--muted", "--concurrency=2",
             "--crf=16", "--timeout=240000", "--offthreadvideo-cache-size-in-bytes=3000000000"])
    review = PUB / "review" / f"cosmic-journey-picture-{version}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-i", str(picture),
         "-i", str(PUB / "review/cosmic-journey.en.srt"), "-i", str(PUB / "review/cosmic-journey.zh.srt"),
         "-map", "0:v", "-map", "1", "-map", "2",
         "-c:v", "libx264", "-crf", "21", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
         "-c:s", "mov_text",
         "-metadata:s:s:0", "language=eng", "-metadata:s:s:0", "title=English narration (script times)",
         "-metadata:s:s:1", "language=chi", "-metadata:s:s:1", "title=中文旁白（文案时间）",
         "-disposition:s:0", "default", str(review)])
    print(review)


if __name__ == "__main__":
    main()
