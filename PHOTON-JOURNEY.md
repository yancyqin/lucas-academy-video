# Photon Journey (光子之旅)

A science film in simple language for a general audience, following a relay of photons from the sea down to the
inside of a proton. Every shot after the opening is a computed 3-D model filmed frame by frame.

Owner direction (2026-12-01 / 12-02, in order):
- 「扮演一个光子，如何进到分子原子量子里？」 → five photon lives approved (「你设计的我觉得可以」).
- 「还是用建立科学 3D 空间模型的方式拍视频」, 「在合理的情况下充满想象力，绚丽多彩」.
- 「水分子一路进去可以啊」: water is the through-line (water molecule → one of its hydrogens → its nucleus, a proton).
- The opening is his idea: 「用一句话的功夫画面是进入地球穿过大气层（今天让我们来看看我们的家园……），进入水中（和水……）」;
  Muse, MiniMax or real footage; 「你做或者 muse/minimax 都行」.
- On the first plunge: the ring ruler 「在这个尺度上没必要」, and 「全用这个方式下潜吗，没有新意了」 → each transition has
  its own device now (below).
- 「你继续出全部的内容吧，包括配音，模型，视频。」 → this v01.

## What is where

- Models: inception-space-ui `src/inception/world/photon/` (worktree `relaxed-sanderson-95305d`, uncommitted), each scene's
  header and its 「哪些是真的」 notes list what is computed, what is a convention and what is exaggerated.
  Live lab: https://claude.ai/artifact/NrDhLKJoYuzsd3nPCN4cfE
- This repo: `scripts/photon-journey/` (`capture.mjs`, `voice.py`, `build.py`), `docs/photon-journey/script-v1.json`.
- Media outside Git: `../lucas-academy-video-data/photon-journey-20261202/v01/` (`stage/` the pinned scene page with
  its hash, `opening/` the MiniMax clips with their runs, `picture/`, `audio/`, `edit/`, `delivery/`).

## The picture, in order

| Segment | Seconds | What it is | Its own device |
|---|---|---|---|
| Earth hold | 3.0 | NASA Blue Marble 2007 West (public domain), closing in to the next clip's first frame | — |
| Space → sea | 4.7 | MiniMax-Hailuo-02 first/last frame: the Blue Marble frame → a Codex-generated open-sea still | generated |
| Sea → under water | 4.7 | MiniMax: that sea still → the plunge's first frame | generated |
| 00 → 01 plunge | 9 | fall into the light: the sea's glow becomes true-spaced wave crests, then one crest wider than the picture, then dark | the light's own wavelength |
| 01 water | 36 | infrared light dialled across one molecule: off-note it passes, the bend and the stretches ring, the light becomes heat | resonance |
| 01 → 02 split | 10 | ultraviolet light breaks H₂O into H + OH (photolysis); the freed hydrogen is followed | taking one out |
| 02 atom | 40 | exact hydrogen orbitals: Lyman-α and H-α in and out | — |
| 02 → 05 dive | 43.5 | stop 03: an X-ray (Cu Kα) knocks the electron out (Compton); stop 04: a 2 MeV gamma ray becomes an electron and a positron; then to the proton | ring ruler + the proton's field |
| 05 proton | 24.5 | the photon's view, the hit, the string stretches and breaks: γ + p → π⁺ + n | — |

Every join between model segments is frame-exact (each scene starts on the previous one's last state; measured: the
frame-to-frame difference across each join equals that of ordinary neighbouring frames).

## Narration

EN on the picture, ZH as its own track, both Louise (the cosmic-journey path: zh Qwen3-TTS Base ICL, en CosyVoice3
zero-shot-instruct, speed 1.0, local, no cloud). Each cue is anchored to a moment of its segment; `build.py` moves a cue
later only if the one before is still speaking, and reports every slip.

## Music

Satie, Gymnopédie No. 3 (Commons user Teknopazzo, CC0) under the opening to the atom; Chopin, "Raindrop" Prelude,
from its middle section (Jeannette Fang, Musopen, CC0) under the dive and the proton. Ducked from each language's own
voice with `scripts/music_ducking.py`.

## v01 (2026-12-02)

`delivery/photon-journey-v01.mp4`: 2:55, 1080p30 yuv420p tv range, English audio first, Chinese second, both subtitle
tracks; `delivery/zh-track.m4a`, `delivery/photon-journey-v01.{en,zh}.srt`. Both mixes −16.0 LUFS, −1.5 dBTP.

Stage pages used: `photon-lab-f8311557b313.html` (plunge, split, atom, dive), `photon-lab-a61e83eae5b8.html` → `photon-lab-1c1b0f3384df.html`
(water: its lean-in followed the measured absorption, which ripples at twice each swing's rate, so the camera pumped;
now a twice-smoothed envelope; and its field threads swing a third as far). The proton segment runs to the scene's own
end (t = 30), where it blurs back.

Opening: MiniMax gives 24 fps; each frame is shown once at 30 fps, so both clips play in 0.8 of their time (no
repeated frames: a repeat every fourth frame judders in a smooth zoom).

QA (`scripts/qa/qa.py check`, reports in `qa/film/` and `qa/zh-track/`):
- Chinese track: 0 failures; 4 to hear (氢原子 written 青园子, the same syllables; pauses at punctuation;
  质子/胶子 written as homophones).
- English film: 7 "failures", none a defect I could find:
  - `picture.shake` / `picture.jump` at 4.6–5.9 s and 9.5 s: MiniMax's own camera (the globe rises into the clouds;
    the splash). Regenerating is the only change; owner's call.
  - `picture.jump` at 43.5, 48.9, 73.4 s: a near neighbour molecule sweeping past in the orbit (parallax), and the
    atom's cloud turning. Content motion, not a cut.
  - `en-002`: "its" heard as "it's". Same sound.
  - to hear: en-014 (Whisper medium skipped a stretch that the second model heard word for word), en-015 ("gluons"
    written "glue-ons"), "An X-ray" (the "An" is light).
- Not done: `final-review` (needs the owner's listen); no upload.

## v02 (2026-12-02)

Owner on the v1.2 script doc: more natural pauses, the film may be longer, pj003-7 rewritten around frequency and
energy, 「要解释为什么」 on pj007-2/3/4 → 22 suggestion cards, all accepted (「可以做」); then 「最后讲一下质子变中子，
宏观上产生了什么变化」 → chapter 5 「回到我们的世界」 (pj008-1..3, pj007-5 moved last), drafted by me, not yet reviewed.
Script `docs/photon-journey/script-v2.json` (43 cues).

`delivery/photon-journey-v02.mp4`: 5:14 (v01 2:55; the approved estimate was 4:34, the extra from the new ending and Louise's slow English), same format and tracks as v01. Both mixes −16.0 LUFS, −1.5 dBTP.

- The picture is timed to the voice (`build.py plan`): each cue starts at its anchor; when the line before (the longer
  language) plus a 1.4 s pause (2.5 s between chapters) runs past it, the scene clock slows (monotone cubic through
  the knots, never faster than real). `capture.mjs --frames picture/frames.json` renders those scene times.
- Measured motion (mean frame difference, 480×270 luma) decided two scene changes: slowing the proton's clock to
  0.34× froze its rest motion (0.3, against v01's 0.7 minimum), so the proton scene itself was re-timed to the
  narration (73 s loop: hit 14.7, snap 27.8, pion leaving over 18 s; clock now 0.97× on average, motion 0.5–1.5), and
  its camera follows the pion out until it has faded (it had left the frame while pj007-8/9 described it); the
  ascent's last 17 s read 0.1, so its camera turns slowly (0.1 rad/s) under faster shafts (now 0.6–0.7).
- New shot: the ascent (the plunge run back up, dust → crests → sea → looking up at the daylight), after a 0.8 s dip
  to black from the proton.
- Joins measured on the delivered file: water/split/atom/dive/proton ratio 1.0–1.4 (no cut); the dip is planned black.
- Music: the Gymnopédie (156 s) now ends at 2:19 into the Prelude from its 59 s, so the proton meets the same bars as
  in v01 (asserted lengths).
- Takes: 43 per language, Whisper-checked; doubtful: zh pj003-5 (伸 heard 声 in every take; Louise runs -n/-ng
  together), pj008-2 (十几万亿亿), and English lines flagged only for Louise's slow pace. en pj007-2 is pinned to
  take 7: take 2 was heard by both models as "The cork flies".
- Mix: four English takes open with a ~0.5 s breath that the take's speech span counts (`KEEP_TRIM` cuts it); the QA
  reads the voice after the +4.3 dB master gain, so a breath at −52 dB counts as speech there and not for the ducking,
  which gave music_masking and ducking_gap failures. zh pj007-4 and en pj003-2 hold the duck after their soft ends
  (`DUCK_HOLD`). House release kept. Mix checks then 0 flags in both languages.
- Stage pages: `photon-lab-00e5ae80996c.html` (plunge..dive), `photon-lab-9917233b0938.html` (proton: the camera follows
  the pion), `photon-lab-28ed683f0108.html` (ascent; plunge itself unchanged).

## v03 (2026-12-02)

Owner on v02: why do the hydrogens move (answered: only the infrared field pulling on the partial charges, at
resonance; the neighbours are an impression) → pj003-8 explains the push-pull; and 「最后结尾加一句，你还想认识什么样
的粒子？欢迎留言」 → pj008-4 (EN mine). Both accepted 「两张都要」. A deeper line on energy steps (pj005-8/9) was offered
and declined 「不加，先出 v03」. Script `docs/photon-journey/script-v3.json` (45 cues).

`delivery/photon-journey-v03.mp4`: 5:34. EN −16.0 LUFS / ZH −16.1, both −1.5 dBTP; mix checks 0 flags.
- pj003-8 (13 s) fell inside the bend's ringing (water 10.8–16.2) and would have slowed it to 0.2×, so the water
  scene dwells 12 s longer on the bend's note (48 s loop; neighbours' jostle rates scaled; plunge's handover rate,
  the atom's YAW0 and the split's camera now read the loop constants instead of 36/40). Water motion 1.1–3.1.
- Joins 1.1–1.2; every new or moved line checked on the delivered file (pj003-8 over the ringing, the pion on screen
  for pj007-8/9, pj008-4 over the sunlit surface).
- Stage page `v03/stage/photon-lab-4924e03f006f.html`. zh pj003-8 take 3 (a 0.36 s pause after 氧 — listen).

## v04 (2026-12-02)

Owner: 「开头加一两句，不要超过30秒」, the later results sped up first, then how it was made and the web page, then the
film. Two lines as a card (accepted); the owner cut line 2 to 「整个空间就在一个网页里：能换场景、拖时间」 (EN cut to match,
laid as a card), and approved a 1–2 s code scroll. Script `docs/photon-journey/script-v4.json` (47 cues; chapter -1).

`delivery/photon-journey-v04.mp4`: 5:51 = a 16.7 s intro + v03 unchanged.
- The intro is footage of fixed length (`build.py` segment `intro`): its lines back to back from 0.5 s, its end 2 s
  after the last one, so pj001-1 keeps its 2.5 s chapter pause and everything from the Earth on is v03 shifted by a
  constant: `frames.json` for plunge..ascent is identical to v03's (checked), so the v03 captures are reused as they are.
  `build.py plan` asserts the intro is at most 30 s.
- Picture (`intro_picture`): five moments of the film at 3× from its own segment captures (water ringing, the split,
  the atom's cloud, the gamma ray's pair, the snap; 1.53 s each, hard cuts) until 1 s before line 1 ends; 1.7 s of
  `hydrogen.js` scrolling; then the lab page with its UI, filmed headless by `scripts/photon-journey/intro.mjs` (only
  the page, no browser chrome): a drawn cursor clicks water → atom → proton on 「能换场景」, drags the proton's time bar
  through the snap on 「拖时间」, opens 「哪些是真的」. Dip to black (0.5 s) into the Earth (fades up over 0.4 s).
- The lab page labelled the ascent "undefined Ascent" (no `number`): fixed in `plunge.js` (`05 → 00`); stage page
  `v04/stage/photon-lab-88627ba1d120.html`; lab artifact v14.
- Music: the Prelude's opening bars under the intro (its first 16.7 s; the film's later use starts at 58 s, asserted),
  faded out over the intro's last 1.5 s so it never sounds with the Gymnopédie (another key), which starts with the
  Earth as before. Like every piece it is levelled to the bed (−20 LUFS), so its quiet opening gets +6.7 dB.
- Voice: zh 3D → 三D, en 3D → three-D (spoken forms); en pj000-2 pinned to take 2 (take 1's second model heard "Pick a sing").
- Mix: EN −16.0 / ZH −16.0 LUFS, both −1.5 dBTP; mix checks 0 flags in both. The 16.7 s shift moved the QA's 1 s
  windows, and one (2:16) now held the end of en pj005-2 and the music's rise in the 1.4 s pause after it:
  `DUCK_HOLD` en pj005-2 0.35 s (same pattern as v03's fixes).
- Picture QA (`qa/film`): v03's 11 flags, shifted, plus the intro's deliberate motion: shake at 0.0/1.7/6.3 s (the
  3x montage; each output frame is a 3-frame blend, `tmix`, after a first cut without it read 10–15 px), 7.9 s (the
  code scroll), 12.7 s drift (the cursor and scene switch), 14.1/14.2 s (the time-bar drag, slowed from 12x to 7x
  after it read 22 px), 15.1 s jump (the sheet opening): 9 new, all the intro's own motion. (17.2 s drift "86 times,
  864 px" is v03's flag at 0.0 on the Earth hold, shifted.) No flashing on the final file: the intro's only luma steps
  over 20 levels are its 4 cuts, and no step comes back within 0.33 s.
- Joins measured on the delivered file were 1.06–1.25. Delivery SHA-256 starts with `fb40d0c2`. See the final review below.

### Upload folder (2026-12-02)

Owner on v04: 「可以了，放上传包吧」. `scripts/photon-journey/package.py --version v04` (`.venv-align` python, for PIL)
built `~/Desktop/光子之旅 Photon Journey-上传` (上传包符合规范): the film, `photon-journey-v04.zh.m4a`, both SRTs
(`.zh-Hans.srt`), `cover.jpg` (the owner's quark screenshot with the blue-purple background), both descriptions (chapters
first), 上传说明.txt, and SHA256SUMS.txt. The owner titled the film 「光子之旅」. The initial English upload title was `Photon Journey`.
- QA spec now declares the shots as the cosmic film does: intro, model renders and the MiniMax clips
  `camera_motion: "review"` (particles, clouds and spray dominate a whole-image estimate), the Earth still checked.
  Every picture flag became 拿不准; 0:27.7 (one frame step 8x its neighbours) is MiniMax's own bubble burst, as in v03.
- `final-review` on `qa/film` and `qa/zh-track` with the owner's words as evidence, `--approve-unsure --accept-asr-only`
  (en-004 its/it's and zh-035 homophones are ASR-text only). The zh-track report re-run with the picture check (it had
  been run `--no-picture`, which leaves it incomplete). Both gates: 全局检查通过.
- Upload descriptions now identify the electron–positron pair production in the proton's electric field and the later
  collision that produces a neutron and a positively charged pion. The narration around 0:34 describes the resolution
  limit more broadly than applies to real imaging. The owner clarified that simple language is the writing style for
  this film. Use **No, it's not made for kids** in YouTube Studio per the owner's standing instruction.

### YouTube upload (2026-12-02)

Lucas Academy uploaded v04 as Unlisted under `MuxORWLsPpw`. Studio saved **No, it's not made for kids** and the
AI use disclosure. The video offered 1080p, original English audio, uploaded Simplified Chinese audio, and both
manual subtitle tracks. The Simplified Chinese title was 「光子之旅」. The first upload ultimately used the owner's
quark screenshot, archived at `v04/edit/cover-source.png` in the external media directory. YouTube later reported
that the uploader had removed this video. See `v04/delivery/youtube-studio-receipt.json` for its QA and Studio evidence.

UMG, on behalf of Decca, claimed `0:18–2:46` using a Pascal Rogé reference for Satie's *Gymnopédie No. 3*. The actual
music bed in that interval matches Teknopazzo's CC0 recording. Studio reported that viewing was available. The
initial dispute was submitted with the owner's confirmation and was under review when recorded.

### YouTube re-upload (2026-12-03)

Lucas Academy re-uploaded the approved v04 as [Unlisted](https://youtu.be/8K59_s4kJgI). The English title is
`We Build A Journey to Quark` and the Simplified Chinese title is 「我们共建了一段通往夸克的旅程」. Both descriptions
retain their seven opening chapters. The owner selected the text-free hydrogen-to-quark composite, option 2 in
`v04/cover-options-2026-12-03/`. Its exact 1280×720 JPEG is saved as `v04/edit/cover-approved.jpg` for packaging.
Studio saved **No, it's not made for kids**. The native viewer offered 1080p, the English and Simplified Chinese
audio tracks, and both manual subtitle tracks. UMG repeated the same recording claim at `0:18–2:46`. Studio reported
that the video could be viewed as Unlisted. The new initial dispute form is ready for the owner's signature confirmation.
See `v04/delivery/youtube-reupload-2026-12-03.json` for the hashes, QA, and Studio evidence for this upload.

### Cleanup (2026-12-07)

The superseded takes v01–v03 were moved to `~/.Trash/光子之旅-清理-20261207/` (see its `MANIFEST.txt`); nothing in v04 refers to them. v04 stays whole in the external media directory.

## Open, for the owner

- The page is not public, so nothing invites viewers to open it; publishing it and a link at the end is the owner's call.
- Still to hear from v03: zh pj003-5 伸 (every take heard as 声;
  reword to 一会儿拉长，一会儿缩短 if it sounds wrong), zh pj008-2 十几万亿亿, zh pj003-8 (pause after 氧), en pj006-7 pace.
- Chapter 5 (pj008-1..3) is my wording, recorded and filmed but not reviewed; a reword costs those takes and may move
  the ascent's timing.
- The opening's MiniMax flags (shake/jump 4.6–9.5 s) are unchanged from v01: regenerating is the owner's call.
- Voice: Louise, as the cosmic film; SCRIPT-AND-VOICE.md's default for new films is `yancy/zh` — say if this one should be.
- Script doc: https://claude.ai/artifact/6g57vChrgGDqzpwffo1xQu (v02 times and pauses filled in).
- The re-upload records above and the approved-cover packaging were committed on 2026-12-07 with the music-only room short (`docs/photon-journey/room-short.md`), on branch `claude/photon-journey-room-short`.
