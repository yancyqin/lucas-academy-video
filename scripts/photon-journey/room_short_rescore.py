"""Replace the portrait Room v03 opening credit and soundtrack without recutting the flight."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from room_short_cut import probe_seconds
from room_short_piano import level_music

FPS, WIDTH, HEIGHT = 30, 1080, 1920
CREDIT_SECONDS = 8
PREFIX = "photon-journey-room-short-"
OLD_CREDIT = "♪ Erik Satie — Gymnopédie No. 3 · Commons user Teknopazzo (piano) (CC0)"
OLD_ZH = "♪ 萨蒂《裸体舞曲第三号》 Teknopazzo（CC0）"
REPLACEMENT_CREDITS = {
    "v04": (("♪ Chopin — Nocturne in G minor", "Op. 15 No. 3 · Excerpt"),
            "♪ 肖邦《G 小调夜曲》Op. 15 No. 3（节选）"),
    "v05": (("♪ Chopin — Nocturne Op. 9, No. 2", "E-flat major · Excerpt"),
            "♪ 肖邦《降 E 大调夜曲》Op. 9, No. 2（节选）"),
    "v06": (("♪ Chopin — Nocturne Op. 9, No. 2", "Musopen piano recording"),
            "♪ 肖邦《降 E 大调夜曲》· Musopen"),
}
ROI = (130, 1620, 950, 1920)


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def overlay(lines: tuple[str, ...]) -> np.ndarray:
    left, top, right, bottom = ROI
    size = right - left, bottom - top
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 39)
    longest = max(font.getlength(line) for line in lines)
    if longest > 573:
        font = font.font_variant(size=int(39 * 573 / longest))
    credit = Image.new("RGBA", size)
    visible_text = ImageDraw.Draw(credit)
    visible_text.rounded_rectangle((115, 63, 738, 256), radius=19, fill=(7, 19, 35, 232),
                                   outline=(120, 172, 211, 85), width=2)
    for index, line in enumerate(lines):
        visible_text.text((140, 88 + 59 * index), line, font=font, fill=(184, 214, 242, 255), anchor="lt")
    return np.asarray(credit)


def opening(source: Path, first_unchanged_keyframe: float, dest: Path, lines: tuple[str, ...]) -> None:
    frames = round(first_unchanged_keyframe * FPS)
    left, top, right, bottom = ROI
    rgba = overlay(lines)
    alpha = rgba[..., 3:4].astype(np.float32) / 255
    color = rgba[..., :3] * alpha
    mask = None
    decode = ["ffmpeg", "-v", "error", "-i", str(source), "-map", "0:v:0", "-frames:v", str(frames),
              "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    encode = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}",
              "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264",
              "-preset", "medium", "-crf", "14", "-color_range", "tv", "-colorspace", "bt709",
              "-color_primaries", "bt709", "-color_trc", "bt709", str(dest)]
    frame_bytes = WIDTH * HEIGHT * 3
    with subprocess.Popen(decode, stdout=subprocess.PIPE) as reader, subprocess.Popen(encode, stdin=subprocess.PIPE) as writer:
        assert reader.stdout is not None and writer.stdin is not None
        for index in range(frames):
            chunk = reader.stdout.read(frame_bytes)
            if len(chunk) != frame_bytes:
                raise ValueError(f"Missing source frame {index}")
            if index >= CREDIT_SECONDS * FPS:
                writer.stdin.write(chunk)
                continue
            frame = np.frombuffer(chunk, dtype=np.uint8).reshape(HEIGHT, WIDTH, 3).copy()
            patch = frame[top:bottom, left:right]
            if mask is None:
                # The old credit is already visible on the almost black first frame.
                # Select its letterforms and their shadows, leaving the surrounding scene intact.
                mask = (cv2.cvtColor(patch, cv2.COLOR_RGB2GRAY) > 58).astype(np.uint8) * 255
                mask[:68] = mask[249:] = 0
                mask[:, :120] = mask[:, 670:] = 0
                if not 4000 < cv2.countNonZero(mask) < 30000:
                    raise ValueError("The source credit mask is missing or unexpectedly large")
                mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
            repaired = cv2.inpaint(patch, mask, 5, cv2.INPAINT_NS)
            opacity = min(1, (index + 1) / 4, (CREDIT_SECONDS * FPS - index) / 9)
            frame[top:bottom, left:right] = np.rint(repaired * (1 - alpha * opacity) + color * opacity).astype(np.uint8)
            writer.stdin.write(frame.tobytes())
        writer.stdin.close()
        if reader.wait() or writer.wait():
            raise RuntimeError("The opening could not be rendered")


def picture(source: Path, target: Path, version: str) -> None:
    output = target / "picture"
    keyframes = subprocess.check_output(["ffprobe", "-v", "error", "-skip_frame", "nokey", "-read_intervals", "0%25",
                                         "-select_streams", "v:0", "-show_frames", "-show_entries", "frame=pts_time",
                                         "-of", "json", str(source)], text=True)
    splice = next(float(frame["pts_time"]) for frame in json.loads(keyframes)["frames"]
                  if float(frame["pts_time"]) >= CREDIT_SECONDS)
    opening(source, splice, output / "credit-opening.mp4", REPLACEMENT_CREDITS[version][0])
    ffmpeg("-ss", f"{splice:.6f}", "-i", str(source), "-map", "0:v:0", "-an", "-c:v", "copy", str(output / "flight-tail.mp4"))
    timeline = output / "flight.ffconcat"
    timeline.write_text(f"ffconcat version 1.0\nfile 'credit-opening.mp4'\nduration {splice:.6f}\nfile 'flight-tail.mp4'\n")
    (output / "credit-edit.json").write_text(json.dumps({"credit_end": CREDIT_SECONDS, "copied_video_from": splice}, indent=2) + "\n")


def prepare_recording(source: Path, previous: Path, target: Path) -> None:
    seconds = json.loads((previous / "qa/spec.json").read_text(encoding="utf-8"))["format"]["duration"]
    if probe_seconds(source) < seconds:
        raise ValueError("The original recording is shorter than the film")
    audio = target / "audio"
    raw = audio / "music-source.wav"
    ffmpeg("-i", str(source), "-map", "0:a:0", "-t", f"{seconds:.6f}", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s24le", str(raw))
    level_music(raw, audio / "music.wav", seconds)


def assemble(previous: Path, target: Path, version: str) -> None:
    title = f"{PREFIX}{version}"
    credit_en, credit_zh = REPLACEMENT_CREDITS[version]
    source_srt = previous / "delivery" / f"{PREFIX}v03.zh-Hans.srt"
    srt = target / "delivery" / f"{title}.zh-Hans.srt"
    text = source_srt.read_text(encoding="utf-8")
    if text.count(OLD_ZH) != 4:
        raise ValueError("The approved v03 subtitle file does not have its four expected music credits")
    srt.write_text(text.replace(OLD_ZH, credit_zh), encoding="utf-8")
    log = (previous / "picture/frames.jsonl").read_text(encoding="utf-8")
    updated = []
    for line in log.splitlines():
        frame = json.loads(line)
        if frame["status"] == OLD_CREDIT:
            frame["status"] = " · ".join(credit_en) if frame["frame"] < FPS * CREDIT_SECONDS else ""
        updated.append(json.dumps(frame, ensure_ascii=False, separators=(",", ":")))
    (target / "picture/frames.jsonl").write_text("\n".join(updated) + "\n", encoding="utf-8")

    spec = json.loads((previous / "qa/spec.json").read_text(encoding="utf-8"))
    spec["film"] = title
    spec["captions"] = [{"path": str(srt.resolve()), "lang": "zh"}]
    spec["music_source"] = str((target / "audio/music-source.wav").resolve())
    spec["music_audio"] = str((target / "audio/music.wav").resolve())
    (target / "qa/spec.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    ffmpeg("-f", "concat", "-safe", "0", "-i", str(target / "picture/flight.ffconcat"), "-i", spec["music_audio"],
           "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart",
           str(target / "delivery" / f"{title}.mp4"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--version", choices=REPLACEMENT_CREDITS, default="v04")
    parser.add_argument("--stage", choices=("picture", "audio", "assemble"), required=True)
    parser.add_argument("--recording", type=Path)
    args = parser.parse_args()
    if args.stage == "picture":
        picture(args.previous / "delivery" / f"{PREFIX}v03.mp4", args.target, args.version)
    elif args.stage == "audio":
        if args.recording is None:
            parser.error("--stage audio requires --recording")
        prepare_recording(args.recording, args.previous, args.target)
    else:
        assemble(args.previous, args.target, args.version)


if __name__ == "__main__":
    main()
