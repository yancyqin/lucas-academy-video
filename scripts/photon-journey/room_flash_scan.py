"""Local flash scan for a Photon Journey room short.

A whole-frame luma scan can miss a flash that covers only part of the picture (the ascent's light band
sweeping at ~1.8 Hz when sped up), so this one looks at 12 cells: a 3 x 4 grid of a 36 x 64 grey decode,
or 4 x 3 of 64 x 36 with --landscape. A cell with 3 or more opposite swings of more than 20 levels within
one second is a repeated flash. Each hit is named by the frame log's phase, ride or place, and speed.

    python3 scripts/photon-journey/room_flash_scan.py <video.mp4> <picture/frames.jsonl> [--landscape]
"""
from __future__ import annotations

import json
import subprocess
import sys

FPS = 30
SWING = 20          # levels between neighbouring frames in one cell
FLIPS = 3           # opposite swings within one second
STEP = 10           # whole-frame steps reported for the planned cuts


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 2:
        sys.exit(__doc__)
    video, log = args
    landscape = "--landscape" in sys.argv
    w, h = (64, 36) if landscape else (36, 64)
    cx, cy = (4, 3) if landscape else (3, 4)
    data = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", f"scale={w}:{h},format=gray",
                           "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    n = len(data) // (w * h)
    rows = [json.loads(line) for line in open(log, encoding="utf-8")]

    def cells(f: int) -> tuple[float, list[float]]:
        b = data[f * w * h:(f + 1) * w * h]
        out = []
        for y0 in range(cy):
            for x0 in range(cx):
                s = [b[y * w + x] for y in range(y0 * (h // cy), (y0 + 1) * (h // cy))
                     for x in range(x0 * (w // cx), (x0 + 1) * (w // cx))]
                out.append(sum(s) / len(s))
        return sum(b) / len(b), out

    def where(t: float) -> str:
        i = int(t * FPS)
        if i >= len(rows):
            return "black tail"
        r = rows[i]
        return f"{r['phase'] or 'place'}:{r['ride'] or r['place']} speed {r['speed']}"

    lum = [cells(f) for f in range(n)]
    print("frames", n, "seconds", round(n / FPS, 2))
    bad = []
    for c in range(cx * cy):
        d = [lum[f][1][c] - lum[f - 1][1][c] for f in range(1, n)]
        swings = [(f + 1, 1 if x > 0 else -1) for f, x in enumerate(d) if abs(x) > SWING]
        for i in range(len(swings)):
            win = [s for s in swings[i:] if s[0] - swings[i][0] < FPS]
            flips = sum(1 for a, b in zip(win, win[1:]) if a[1] != b[1])
            if flips >= FLIPS:
                bad.append((round(swings[i][0] / FPS, 2), c, flips, where(swings[i][0] / FPS)))
    print("repeated local flashes:", bad[:12] if bad else "none")
    steps = [(round(f / FPS, 2), round(lum[f][0] - lum[f - 1][0], 1), where(f / FPS))
             for f in range(1, n) if abs(lum[f][0] - lum[f - 1][0]) > STEP]
    print(f"whole-frame steps >{STEP} levels:", len(steps), steps[:6], "..." if len(steps) > 6 else "")
    m = max((abs(lum[f][1][c] - lum[f - 1][1][c]), f / FPS, c) for f in range(1, n) for c in range(cx * cy))
    print("largest local frame-to-frame change", round(m[0], 1), "at", round(m[1], 2), where(m[1]))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
