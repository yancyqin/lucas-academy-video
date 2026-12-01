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

# The owner's edits in the script doc "Cosmic Journey: narration script v2 (EN / 中文)" (claude.ai doc
# 1c1aae2b-85e4-45b5-a43c-7f897aaa1bd7, read at rev 58, 2026-11-30). He edited the Chinese column only; the English of
# cj003-1 still asks the same question in its own words, and the two tracks play apart. The old wording stays on the cue
# (zh_v1); a cut cue stays on its line under "cut", so its takes remain traceable.
OWNER_ZH = {
    "cj003-1": "假如我们有一艘光速飞船，能看完整个宇宙的历史吗？",   # was 「还要回答一个听起来不可能的问题：一艘飞船，怎么能看完…」
    # owner 2026-11-30 (asked: about 12:45 of film follow this line): "Change to 'twelve'"
    "cj002-1": "接下来的十几分钟，我们坐着这艘飞船，从宇宙诞生的那一刻，一直飞到宇宙的尽头。",
}
OWNER_EN = {
    "cj002-1": "In the next twelve minutes, we'll ride this ship from the very first moment of the universe all the way to its end.",
}
OWNER_CUT = {"cj401-3"}

# A line the owner added, 2026-11-30: 「另外需要加一段…现在的宇宙，星系团，银河系，太阳系航行的感觉，要漂亮，速度快一些」 — a
# pretend fast tour home after "to today" (stage/todayUniverse.js). Drafted in the script doc (cj504-1…6), facts checked
# (clusters: hundreds to thousands of galaxies; the Local Group: Andromeda and dozens of dwarfs; the Milky Way:
# 100–400 billion stars, ~100,000 ly across); owner: 「文案可以了，录吧」. Each cue's anchor is the moment on the ride's own
# clock (TOUR_SECONDS = 57) when its subject is on screen; build_timeline.py retimes the ride to the takes.
NEW_LINES = {
    # owner 2026-11-30: 「最后加一句 What do you want to build, leave a comment, we can build for you.」 — the last line,
    # after the closing question; the fabric zoom runs on under it to the fade
    "CJ702": {
        "id": "CJ703", "chapter": 7, "design": 8.0, "screen": "",
        "picture": "（无新画面：Q3 纠缠之网的推进继续，然后淡出）",
        "cues": [("What do you want to build? Leave a comment, and we can build it for you.",
                  "你想造什么？在评论区留个言，我们可以帮你造出来。", 0.5)],
    },
    "CJ503": {
        "id": "CJ504", "chapter": 5, "design": 57.0, "screen": "",
        "picture": "假装飞船想飞多快就飞多快：室女座星系团 → 仙女座（银河系在其后）→ 从下方看银河系 → 太阳作为一颗普通的星 → 土星 → 地球和月亮",
        "cues": [
            ("Just for a moment, let's pretend our ship can fly as fast as we like, and take a tour of today's universe.",
             "我们先假装一下：飞船想飞多快就能飞多快，来逛一逛今天的宇宙。", 0.8),
            ("First, a galaxy cluster: hundreds, even thousands of galaxies held together by gravity, in one of the knots of the cosmic web.",
             "先是一个星系团：成百上千个星系被引力抱在一起，就在宇宙网的一个结上。", 7.3),
            ("Our galaxy lives in a much smaller group, with Andromeda and dozens of little galaxies.",
             "我们的银河系住在一个小得多的星系群里，邻居有仙女座星系，还有几十个小星系。", 16.5),
            ("Here's the Milky Way: a spiral of a few hundred billion stars, about a hundred thousand light-years across.",
             "这就是银河系：一个巨大的旋涡，有几千亿颗星星，直径大约十万光年。", 23.0),
            ("In one of its arms shines an ordinary star: our Sun, with its eight planets.",
             "在它的一条旋臂里，有一颗普普通通的星星：太阳，带着八颗行星。", 31.0),
            ("And that little blue dot, the third planet, is home.",
             "那个蓝色的小点，第三颗行星，就是我们的家。", 44.0),
        ],
    },
}   # 「记住它们：有一天，它们会变成星系。」 owner: 「（删除这句）」 — cut in both languages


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
            if c["id"] in OWNER_ZH:
                c["zh_v1"], c["zh"] = c["zh"], OWNER_ZH[c["id"]]
                c["revised"] = "2026-11-30 owner"
            if c["id"] in OWNER_EN:
                c["en_v1"], c["en"] = c["en"], OWNER_EN[c["id"]]
                c["revised"] = "2026-11-30 owner"
        cut = [c for c in cues if c["id"] in OWNER_CUT]
        if cut:
            new["cut"] = [dict(c, revised="2026-11-30 owner, script doc: cut") for c in cut]
            cues = [c for c in cues if c["id"] not in OWNER_CUT]
        new["en"] = " ".join(c["en"] for c in cues)
        new["zh"] = "".join(c["zh"] for c in cues)
        new["cues"] = cues
        lines.append(new)
        if line["id"] in NEW_LINES:
            add = NEW_LINES[line["id"]]
            cs = [{"id": f"{add['id'].lower()}-{k}", "en": en, "zh": zh, "anchor": at}
                  for k, (en, zh, at) in enumerate(add["cues"], start=1)]
            lines.append({"id": add["id"], "chapter": add["chapter"], "start": line["end"], "end": line["end"] + add["design"],
                          "picture": add["picture"], "en": " ".join(c["en"] for c in cs), "zh": "".join(c["zh"] for c in cs),
                          "screen": add["screen"], "revised": "2026-11-30 owner: added", "cues": cs})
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
