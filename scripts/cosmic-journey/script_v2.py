"""Script v2 of the cosmic-journey film: v1 (the approved script) + the owner's new opening, split into voice cues.

Owner, 2026-11-30, after the picture-only review cut v1: open on the ship sailing through space, not already at
0.99 c, and let it speed up gradually to 0.99 c; the opening line is roughly 「我们有一艘光速飞船，现在在缓缓加速，会逐渐
加速到0.99倍光速..」. Then record the narration, all Louise.

Every other line is v1 word for word (checked below). Each line is split into cues of one to three sentences, EN and
ZH meaning the same thing, so that (a) no take is long (the Louise models hold a few sentences best), and (b) each
cue can be placed on the picture: a cue starts at its ANCHOR (seconds into the line) or right after the cue before
it, whichever is later. A cue's default anchor is where the v1 review subtitles showed its first sentence (the owner
reviewed the picture against those), and a few are pinned to the moment the picture makes them true.

  python3 scripts/cosmic-journey/script_v2.py      writes docs/cosmic-journey/script-v2.json
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
V1 = ROOT / "docs/cosmic-journey/script-v1.json"
V2 = ROOT / "docs/cosmic-journey/script-v2.json"

# The owner's opening, written out in both languages (his line, then v1's CJ001 description of the starbow).
# 「光速飞船」 is his name for the ship; CJ103 then answers that matter can only come close to light speed.
# 「0.99倍光速」 is said as 百分之九十九的光速, as in CJ202 and the English.
CJ001 = {
    "en": "We have a light-speed ship. Right now it's slowly speeding up, and little by little it will reach ninety-nine "
          "percent of the speed of light. Watch the stars: the faster it goes, the more they crowd in front of it, "
          "glowing blue. Behind it, the stars are almost gone. That's not a special effect. That's really what you "
          "would see.",
    "zh": "我们有一艘光速飞船。它现在正在缓缓加速，会逐渐加速到百分之九十九的光速。看那些星星：飞得越快，它们就越往飞船前面"
          "挤，发着蓝光；身后的星星几乎全不见了。这不是特效，这就是你真的会看到的样子。",
}

# Sentences per cue, (EN, ZH), in order. EN sentences end at . ! ?; ZH at 。！？；
GROUPS: dict[str, list[tuple[int, int]]] = {
    "CJ001": [(1, 1), (1, 1), (2, 2), (2, 1)],
    "CJ002": [(1, 1), (1, 1)],
    "CJ003": [(1, 1)],
    "CJ101": [(1, 1), (1, 1), (2, 2)],
    "CJ102": [(3, 1), (1, 1)],
    "CJ103": [(2, 2), (1, 1), (2, 1), (1, 1)],
    "CJ201": [(1, 1), (2, 1), (1, 1), (2, 2)],
    "CJ202": [(2, 1), (2, 1), (1, 1)],
    "CJ203": [(1, 1)],
    "CJ301": [(1, 1), (2, 2), (4, 1)],
    "CJ302": [(1, 1)],
    "CJ401": [(1, 1), (1, 1), (1, 1)],
    "CJ402": [(1, 1), (2, 2), (1, 1), (2, 1)],
    "CJ403": [(1, 1), (2, 1), (1, 1), (2, 2)],
    "CJ404": [(1, 1), (2, 1), (2, 1), (1, 1), (3, 2), (1, 1)],
    "CJ405": [(2, 2), (2, 2)],
    "CJ406": [(1, 1), (1, 1), (1, 1), (2, 2), (1, 1)],
    "CJ501": [(2, 2), (1, 1), (2, 1)],
    "CJ502": [(1, 1), (1, 2), (2, 2), (1, 1)],
    "CJ503": [(1, 1)],
    "CJ601": [(2, 2), (2, 2), (2, 2), (1, 1)],
    "CJ602": [(2, 2), (2, 2), (1, 1), (2, 1), (2, 2)],
    "CJ603": [(2, 2), (1, 1), (2, 2)],
    "CJ604": [(1, 1), (2, 2), (2, 2)],
    "CJ605": [(1, 1), (2, 2)],
    "CJ701": [(1, 1), (1, 1), (1, 1), (1, 1), (2, 2)],
    "CJ702": [(2, 2), (1, 1), (2, 1), (1, 1)],
}

# Anchors pinned to the picture (line id, cue number from 1) -> seconds into the line.
PINNED = {
    ("CJ202", 3): 34.0,   # "At ninety-nine percent of light speed…": the ramp reaches β = 0.99 at clip 34 s
    ("CJ301", 2): 13.5,   # "Then one hour on board is a billion years outside": γ = 8.8e12 from clip 13 s
}
LEAD = 0.5                # the first cue of a line starts at least this far after the cut

# scripts/qa/pitfalls.json "avoid" (en): Louise's "can't" is heard as "can" (the meaning flips) -> "cannot"; her
# "wall(s)" is mumbled -> the cosmic web's walls are also called sheets. Caption and voice both change, so the
# subtitles stay verbatim; the v1 wording is kept on the cue as en_v1.
LINT_FIXES = [(r"\bcan't\b", "cannot"), (r"\bCan't\b", "Cannot"), (r"\bwalls\b", "sheets")]

# Chinese cues reworded after three takes failed the same way (voice.py's rule, as in the black-hole film): the old
# wording is kept on the cue as zh_v1.
ZH_REWORD = {
    # 「…丝和丝交会的地方是明亮的结。」: in all three takes both Whisper models heard a syllable after the final 结
    # (结果 / 结构). Same meaning, 结 kept, the clause order now that of the English ("bright knots where the threads meet").
    "cj502-1": "几十亿年里，暗物质的引力把气体拉成一张巨大的网：有墙，有长长的丝，还有明亮的结，就在丝和丝交会的地方。",
}


def sentences(text: str, zh: bool) -> list[str]:
    parts = re.split(r"(?<=[。！？；])" if zh else r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def main() -> None:
    v1 = json.loads(V1.read_text())
    lines = []
    for line in v1["lines"]:
        new = dict(line)
        if line["id"] == "CJ001":
            new.update(CJ001, picture="第三人称：镜面小水滴在星空中航行，镜头缓缓绕船；然后逐渐加速到 0.99 c，星星挤到前方、变蓝；"
                                      "推近、转到第一人称（镜头视角不变）", revised="2026-11-30 owner: gradual start")
        en, zh = sentences(new["en"], False), sentences(new["zh"], True)
        groups = GROUPS[line["id"]]
        assert sum(g[0] for g in groups) == len(en), (line["id"], "en", len(en))
        assert sum(g[1] for g in groups) == len(zh), (line["id"], "zh", len(zh))
        # where v1's review subtitles put each EN sentence (character-proportional over the line, as build_timeline did)
        span = line["end"] - line["start"]
        total = sum(len(s) for s in en)
        at, acc = [], 0
        for s in en:
            at.append(span * acc / total)
            acc += len(s)
        cues, i, j = [], 0, 0
        for k, (ne, nz) in enumerate(groups, start=1):
            anchor = PINNED.get((line["id"], k), round(at[i], 2))
            if line["id"] == "CJ001":
                anchor = None                     # the new opening is laid out from its takes (build_timeline)
            elif k == 1:
                anchor = max(anchor, LEAD)
            cues.append({"id": f"{line['id'].lower()}-{k}", "en": " ".join(en[i:i + ne]), "zh": "".join(zh[j:j + nz]),
                         "anchor": anchor})
            i, j = i + ne, j + nz
        if line["id"] != "CJ001":   # v1 word for word
            assert " ".join(c["en"] for c in cues) == line["en"], line["id"]
            assert "".join(c["zh"] for c in cues) == line["zh"], line["id"]
        for c in cues:              # the shared pitfalls list's wording rules (scripts/qa/pitfalls.json "avoid")
            fixed = c["en"]
            for pattern, said in LINT_FIXES:
                fixed = re.sub(pattern, said, fixed)
            if fixed != c["en"]:
                c["en_v1"], c["en"] = c["en"], fixed
        for c in cues:
            if c["id"] in ZH_REWORD:
                c["zh_v1"], c["zh"] = c["zh"], ZH_REWORD[c["id"]]
        new["en"] = " ".join(c["en"] for c in cues)
        new["zh"] = "".join(c["zh"] for c in cues)
        new["cues"] = cues
        lines.append(new)
    out = {"source": v1["source"] + "; v2 2026-11-30: owner's gradual-start opening (CJ001), split into voice cues",
           "note": "Line start/end are v1's picture slots (the edit's design times); build_timeline.py places the takes.",
           "chapters": v1["chapters"], "lines": lines}
    V2.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    n = sum(len(l["cues"]) for l in lines)
    print(f"wrote {V2.relative_to(ROOT)}: {len(lines)} lines, {n} cues")
    for l in lines:
        for c in l["cues"]:
            print(f"  {c['id']:8s} @{c['anchor'] if c['anchor'] is not None else '—':>5}  {c['en']}\n{'':17}{c['zh']}")


if __name__ == "__main__":
    main()
