# Photon Journey room short (光子之旅 · 房间短片)

Owner, 2026-12-03, after flying the museum room "photon-journey" (inception-space-ui PR #156):

```text
我看这个游戏画面挺好的，就用这做个短视频吧 纯音乐的，没有声音。就按游戏房间走一圈，等待过程可以曲线加速，就完全用房间里的资源。 中文字幕就是翻译画面上的label
```

Answers: 竖屏 9:16; 中文字幕单独文件. Outline approved: 「可以，开始做」. During the build: 「长视频也改用这种方式做吧。等待时间可以逛一逛游览一下，也有一些曲线加速」 (the waits now tour round the place; the long film gets its own outline).

## How it is made

- `scripts/photon-journey/room-flight.mjs` flies the room as a player does, on the museum's manual clock: key events (W/A/S/D, Space up, Shift down) and mouse movement on a captured pointer, headless Chrome, a 360×640 page at 3× (the room's words as on a phone), the 3D drawn at 1080×1920. Each video frame advances the game by `speed / 30` s; the speed is 1 whenever anything is read or happens, and rises on a smooth curve (up to 2.2–3×) only while the light tours round the water molecule, the atom and the quarks. The page's timers run on the game clock, and a music piece cannot end on the wall clock (the capture is ~10× slower than the visit). `frames.jsonl` records every word drawn on every frame.
- `scripts/photon-journey/room_short_cut.py` adds the music and the Chinese subtitles and writes the QA spec.
- Media: `../lucas-academy-video-data/photon-journey-20261202/room-short-v01/`.

## Translation check (house rule 2026-12-01)

Source: the room's English (photonJourneyLayout.js, the door plate, the museum's status line). Compared line by line for meaning, terms, numbers and units, negation and certainty. Nothing added; the units µm/nm/fm in Chinese (微米/纳米/飞米), MeV/GeV kept.

| On screen | 中文字幕 | Note |
|---|---|---|
| PHOTON JOURNEY (door) | 光子之旅 | the owner's title |
| Entering Photon Journey... | 正在进入光子之旅…… | |
| ♪ Erik Satie — Gymnopédie No. 3 · Commons user Teknopazzo (piano) (CC0) | ♪ 埃里克·萨蒂《裸体舞曲第三号》 / 维基共享资源用户 Teknopazzo（钢琴）（CC0） | Commons = Wikimedia Commons |
| A water molecule / You are an infrared photon · 6.27 µm | 水分子 / 你是一颗红外光子 · 6.27 微米 | |
| One oxygen, two hydrogens. Infrared light of the right colour makes it swing, and the light becomes heat. | 一个氧，两个氢。颜色对上的红外光 / 让它晃起来，光就变成了热。 | |
| Fly into one of its hydrogen atoms | 飞进它的一个氢原子 | |
| Into a hydrogen atom | 钻进一个氢原子 | "a" kept (一个) |
| A hydrogen atom / You are an ultraviolet photon · 121.6 nm | 氢原子 / 你是一颗紫外光子 · 121.6 纳米 | |
| The electron is not a ball going round: it is a cloud, brighter where it is more likely to be found. Light of the right colour lifts it to a bigger cloud. | 电子不是绕着转的小球，而是一团云： / 越亮的地方，越可能找到它。 · 颜色对上的光，会把它托到更大的一团云上。 | "lifts": 会 (generic), not 能 (adds "can") |
| Down to the nucleus | 落向原子核 | |
| The nucleus: one proton / You are a gamma photon · 2 MeV | 原子核：一个质子 / 你是一颗伽马光子 · 2 MeV | |
| Sixty thousand times smaller than the atom. From outside a proton shows no colour: its three quarks' colours add up to white. | 比原子小六万倍。从外面看，质子没有颜色： / 里面三个夸克的颜色加起来是白色。 | |
| Inside the proton (passage) | 钻进质子里面 | the passage's words, said while moving in |
| Inside the proton / You are a gamma photon · 6 GeV · 0.21 fm | 质子内部 / 你是一颗伽马光子 · 6 GeV · 0.21 飞米 | the card's title |
| Three quarks, held by gluons. Pull one out and the gluon string snaps into a new pair: a quark never gets out alone. | 三个夸克，被胶子粘在一起。 / 把一个往外拉，胶子弦会断开，变出新的一对： · 夸克永远不会单独出来。 | "a new pair" stays unspecified (it is a quark and an antiquark; the first draft's 一对新的夸克 said more than the source); "never": 不会, not 没法 |
| Fly into the light to go back out | 飞进那团光，回到外面 | |
| Back out | 回到外面 | |

A card's three English lines are on screen together for ~11 s; the Chinese runs as consecutive cues (title first, then the text). The music credit comes up with the first card, for 8 s at the bottom: its Chinese goes between the card's title and its text, while it is still on screen.

## v01 (2026-12-03)

`delivery/photon-journey-room-short.mp4`: 1:41.7, 1080×1920 30 fps h264 yuv420p tv range, AAC 48 kHz stereo; `photon-journey-room-short.zh-Hans.srt` (20 cues, not burned in). SHA-256 starts `9c58296c` (film) and `a03d372f` (SRT).

- The lap: the corridor at the door (PHOTON JOURNEY) → the chamber → water (card; tour round the molecule at up to 2.2× while the bend rings; the hint; into a hydrogen) → atom (card with the photon arriving; tour round the cloud at 1×; into the centre) → nucleus (card; into the proton) → quarks (card; the hit at 1×; tour round at up to 3× while the string stretches; the snap and the hint at 1×; out through the light) → the corridor, back at the opening's view.
- Music: Gymnopédie No. 3 from its first bar, 4 s fade at the end, −18.1 LUFS integrated, −1.7 dBTP (music-only: the house music target, declared in the spec).
- QA `qa/film`: 0 failures, 23 拿不准, all camera-motion estimates in the flights (drift/jump/shake while the light tours and turns to each way in; the logged camera path is smooth, e.g. the water tour turns 0.025–0.027 rad and moves 0.19–0.21 m every frame). Whole-film luma scan: no repeated flash; the 5 steps over 10 levels are the planned cuts (arrival, three passages, back to the corridor). `gate` waits for the owner's decision on the 拿不准 (review page `qa.py serve qa/film`, or approval of this exact version with `final-review`).

Lessons from making it:
- The page runs on the wall clock where the visit does not: the music (a piece ended mid-capture and the room credited the next one) and timers (the credit's 8 s). The capture installs Playwright's clock and advances it by each frame's game time, and drops media `ended` listeners (a 102 s visit never reaches the end of a 156 s piece).
- Sped up 2.5× in the atom, the cloud's pulse during the absorption flashed at ~5 Hz over the whole picture (luma 161↔207): touring there runs at 1×. Check every sped-up span for brightness oscillation, not only motion.
- The museum caps the 3D at 2 device px per CSS px: on the 3× phone page it drew 720×1280. `world.resize(360, 640, 3)` draws 1080×1920, re-applied when entering or leaving a room resets it.
- Integer mouse counts step the camera 0.0024 rad (~4 px); the lowest look sensitivity (0.4, Menu > Controls) makes a count 0.00096 rad.
- Same Gymnopédie recording that UMG claimed on the long film (dispute under review): a Shorts upload may be claimed the same way.

## v02 (2026-12-03): the room with the film's transitions

The owner had the room's passages changed first (inception-space-ui PR #156: the film's plunge, split, the atom's light and the dive, and the ascent, played as rides from their own cameras, each with short English labels the owner confirmed), then: 「可以更新短片，在能移动的房间 平缓的绕大圈走动一下，走走停停停下来的时候可以观察」 and 「环顾四周观察」.

- The flight (`room-flight.mjs --plan short2`): in each place a wide circle round its subject in legs, with stops of ~4.5 s that look round (one way, the other, back) before going on; cards read at 1x; the atom at 1x throughout (its pulse). The rides play at ~1.3x round each of their labels (from just before a label to ~2.9 s of the ride after it) and faster between (atom + dive up to 3.6x, ascent 2.4x); the plunge and the split at 1x. Under 3 minutes in all.
- The music: the room's playlist on the film's clock. Gymnopedie No. 3 ends at 156.13 s and the capture tells the room's player so at that moment, which brings Raindrop in from silence over 3.5 s and shows its credit, exactly as a visitor would hear and see it.
- The labels sharing the screen (a passage's words over a ride's label, a credit under them) share a cue; a credit sharing the screen is given in one line.

Translations added (the owner checked the labels' Chinese with their English on 2026-12-03):

| On screen | 中文字幕 |
|---|---|
| (the 21 ride labels) | as in the owner's table: 海里的阳光 … 回到海里 (`CAPTIONS` in `room_short_cut.py`) |
| Fly to the nucleus at its centre | 飞向它正中心的原子核 |
| Fly into the proton | 飞进质子 |
| ♪ Frédéric Chopin — Prelude in D-flat major, Op. 28 No. 15 “Raindrop” · Jeannette Fang (piano), Musopen "Set Chopin Free" (2015) (CC0) | ♪ 肖邦《降D大调前奏曲》作品28之15“雨滴” / Jeannette Fang（钢琴），Musopen（2015）（CC0）; sharing the screen: ♪ 肖邦《雨滴》前奏曲 Jeannette Fang（CC0） |
| the Gymnopédie credit, sharing the screen | ♪ 萨蒂《裸体舞曲第三号》 Teknopazzo（CC0） |

The one-line credits keep the composer, the piece, the performer and the licence; "Commons user", "piano" and the album are left to the full form (the English stays on the picture).

Room fix found while filming: on a phone the room's ride label sat on top of a three-line music credit; its band was raised (`bottom: max(14vh, 108px)`).

v02 delivered for review: `delivery/photon-journey-room-short-v02.mp4` (2:56.1, 1080×1920, -18.0 LUFS, -1.7 dBTP) and `.zh-Hans.srt` (45 cues). QA `qa/film`: 0 failures, 20 拿不准 (camera-motion estimates in the flights, as v01); no repeated flash over the whole film; the Raindrop credit comes up at 2:36.2 with the music's hand-over at 2:36.1. `gate` waits for the owner's decision on the 拿不准.
- Capture lesson: the hand-over first missed the credit (the first full capture): ~10x slower than real time, the room's Gymnopedie had already stopped on the wall clock, and only a playing piece was told it ended. Now an ended one is told too.

## v03 (2026-12-04): from the water in, the empty stretches tighter

Owner on v02: 「把开头结尾进门去了吧 就从进水开始 文字少的地方曲线更紧凑一点」.

- No door at either end (`room-flight.mjs --plan short3`): the visit is still played from the corridor, but the film starts on the plunge ride's first frame (its fade in from black, with the room's Satie credit and the music's first bar) and stops on the ascent's last frame (its fade to black), before the corridor shows; 0.4 s of black is held after it under the music's last fade (3 s).
- Tighter where nothing is written, without going faster than v02 anywhere (tours 2.5x, rides 3.6x; a 4x tour or a 4.5x dive was not tried, the atom's 2.5x flash being the known risk):
  - the speed eases faster (spring omega 3.2 → 4.5), and a ride slows for a label a little later (lead 2.6 → 2.2 s of the ride; at omega 4.5 a label still comes up at ≤ 1.6x);
  - the water molecule: a leg and a look round under the card (1x), one more leg at 2.5x, then straight into a hydrogen at 2x, before its hint (as the atom and the nucleus already left before theirs);
  - the nucleus: into it at 2x right after its card;
  - the quarks: 2.5x from the card's end to just before the hit (14.7 s), the hit at 1x, the round while the string stretches at 2.5x (still camera if the leg ends first), the hint and the snap (27.8 s) at 1x, out at 1.6x;
  - the ascent: 1.2x from its start through its label, 3x after it, its last 2.6 s eased back to 1.3x so the film's last fade is not a cut;
  - a seek's turn is held to the same speed on the film whatever the game's speed (a seek may start facing away);
  - a passage's fade out (the visitor is held still) and fade in (from black) snap back to 1x (`snapPassages`): arriving at 2x had halved the fade out, the white nucleus going black in under half a second.
- First take (kept as `*-try1`): 2:30.0, QA 0 fail / 22 拿不准, but a local brightness scan (12 cells, ≥3 opposite swings of >20 levels within 1 s) found a flicker at the top of the picture 2:21.5, in the ascent at 3x: at 4–5.1 s of the ascent a band of light sweeps across twice (luma 50 ↔ 136), ~1.8 Hz at 1x, so 5 Hz at 3x. v02 ran it at ~2.4x (the whole-frame scan then missed it). Scan every sped-up span by region, not only the whole frame's mean.
- Cards and labels as v02 (cards 1x, labels at ~1.3x); the atom at 1x throughout.
- Music: the film comes in under Gymnopedie No. 3's 156.13 s, so it is the one piece (its last chord is at ~141 s and rings to the end); `room_short_cut.py` refuses a film that would end within 8 s after a hand-over (a blip of the next piece and its credit).

v03 delivered for review: `delivery/photon-journey-room-short-v03.mp4` (2:33.8, 1080×1920, -18.0 LUFS, -1.7 dBTP, sha256 ff3aaa91…) and `.zh-Hans.srt` (40 cues, sha256 3db50c9b…; the water's hint and the door's plate are no longer on screen). Every label on screen at least as long as v02's shortest (1.97 s); cards at 1x. QA `qa/film`: 0 failures, 22 拿不准 (camera-motion estimates in the flights, as v02); the local flash scan (`scripts/photon-journey/room_flash_scan.py`: 12 cells, 3 or more opposite swings of more than 20 levels within 1 s) finds no repeated flash (largest frame-to-frame change in a cell 26 levels, was 55 in the first take); camera turn per frame no more than v02's (0.047 rad). `gate` waits for the owner's decision on the 拿不准.

### v03 landscape (2026-12-04)

Owner on v03: 「放到桌面，再做一个横屏版本。一样的」. Both cuts are in the Desktop folder 「光子之旅房间短片 Photon Journey Room」 (with SHA256SUMS.txt; no 「-上传」 suffix while the gate is closed).

- The same flight filmed again on a turned phone page: `room-flight.mjs --plan short3 --landscape` = 640 × 360 CSS px at 3x = 1920 × 1080. The room sizes its words in vmin (360 either way), so they come out the size of the portrait's. The caption band sits higher on this short page (`bottom:max(14vh,108px)` = 30% up) and the credit wraps to two lines; the card is centred. The ride cameras keep their field across the short side (`photonRoom.js` divides by `min(1, aspect)`): against the portrait, more at the sides and about 1.8x less above and below (as the 16:9 film framed them). Every subject was checked in frame (cards, the nucleus, the quarks' hit, string and snap, the ascent).
- A `--preview --seconds 75` look first: its frame log matched v03's exactly (positions, turns, speeds, words). The full take differs by 1–3 frames (one more frame at the plunge's start, the dim sea fading in under the credit as in the portrait; the ascent 2 frames later), from asset loading on the wall clock: 4604 frames against 4602; cue times within 0.1 s of the portrait's.
- `room_short_cut.py` reads the frame size from the picture; a 16:9 cut is QA kind `music` (not a Short). Run: `room_short_cut.py <run> --version v03-landscape`.
- Delivered: `room-short-v03-landscape/delivery/photon-journey-room-short-v03-landscape.mp4` (2:33.9, 1920×1080, -18.0 LUFS, -1.7 dBTP, sha256 23632fd7…) and `.zh-Hans.srt` (40 cues, the same text as the portrait's, sha256 e075cfa8…). The local flash scan with a 4×3 grid finds no repeated flash (largest change in a cell 27 levels). QA `qa/film`: 0 failures, 18 拿不准 (camera motion, as the portrait); `gate` waits for the owner.

### Upload folders (2026-12-04)

Owner, after watching both cuts: 「我看了都可以，放到桌面上传包吧」. That is the acceptance of both full versions, so the 拿不准 were recorded as approved with those words as evidence (`qa.py final-review --reviewer owner --approve-unsure`), and both `gate`s pass.

- The landscape gained an English SRT first, because `qa.py upload` asks a 16:9 video with any SRT for both languages: `room_short_cut.py <run> --version v03-landscape --srt-only` writes `.en.srt` from the same frame log and adds it to `qa/spec.json`, and stops if the Chinese SRT would come out different. The English is the room's own words verbatim (44 cues); a card's text is split into parts of at most 2 lines of 42 characters (put back together, they must equal the card as the room draws it); a line that does not fit is re-packed at the room's own ` · ` breaks. Rechecked: 0 failures, the same 18 拿不准. The film and the Chinese SRT kept their bytes. The portrait stays Chinese only (a Short; its English is on the picture).
- `scripts/photon-journey/room_short_package.py` builds two Desktop folders, because `qa.py upload` treats a folder as Shorts only when every mp4 in it is vertical:
  - 「光子之旅房间短片 Photon Journey Room-竖屏-上传」: the Short, its Chinese SRT, `youtube-description.en/zh.txt` (no chapters; `#shorts` first), 上传说明.txt, SHA256SUMS.txt.
  - 「光子之旅房间短片 Photon Journey Room-横屏-上传」: the 16:9 video, both SRTs, `cover.jpg` (1280×720, 131.5 s: inside the proton, the gluon string pulled out between green, red and blue; no text), the descriptions starting with seven chapters taken from the frame log (0:00 sea + water molecule, 0:26 split, 0:51 the atom's light, 1:17 X-rays and gamma rays, 1:41 nucleus, 1:54 inside the proton, 2:20 back up), 上传说明.txt, SHA256SUMS.txt.
  - `qa.py upload` passes on both. The titles and descriptions are my wording (English source "Photon Journey: from a Drop of Sea Water to the Quarks", Chinese 「光子之旅：从一滴海水飞到夸克」), for the owner to check. Settings suggest Unlisted, Education, "not made for kids" (as the long film), altered content "no" (drawn live by our own code, no AI video or voice; the owner decides), the long film as related video / card, and a Content ID note (UMG claimed this Satie piece on the long film; ours is Teknopazzo's CC0 recording).
- The review folder 「光子之旅房间短片 Photon Journey Room」 holds the same two films and Chinese SRTs and is now redundant.

### YouTube upload (2026-12-04)

- Landscape: [We Build A Journey to Quark (Music-Only Version)](https://youtu.be/lzDtMCoZy-k), with the localized title 「我们共建了一段通往夸克的旅程（纯音乐版）」. The cover is the same text-free option 2 as the narrated film. Both chapter-first descriptions and both manual subtitle tracks are published.
- Portrait: [Photon Journey: from a Drop of Sea Water to the Quarks](https://www.youtube.com/shorts/7UvgOerwLEM), with the localized title 「光子之旅：从一滴海水飞到夸克」. Both descriptions and the Simplified Chinese manual subtitle track are published.
- Both exact v03 files passed the shared `gate` and their Desktop folders passed `upload`. Studio shows Unlisted and “No, it's not made for kids” on both. Each run's `delivery/youtube-upload-receipt-2026-12-04.json` records the files, saved settings and verification screenshots.
- UMG on behalf of Decca Music Group Ltd. claimed `0:00–2:32` of each video using Pascal Rogé's recording of Satie's *Gymnopédie No. 3*. Studio reported no viewing impact on the landscape video and a global viewing block on the Short. The exact encoded tracks match the Teknopazzo recording published under CC0 1.0, with a 1 ms alignment offset and decoded audio correlation above 0.999 in each. The initial disputes were prepared for the owner's action-time confirmation.

### Portrait v04 with Chopin (2026-12-04)

The owner deleted the blocked v03 Short and chose Chopin for the replacement music. The v04 portrait plays the opening section of *Nocturne in G minor*, Op. 15 No. 3, through measure 88. Lucas Academy rendered the piano performance from the Noctave MusicXML edition of the Chopin Institute's first-edition transcription, using FreePats Upright Piano KW samples recorded by Gonzalo and Roberto. The score is CC BY 4.0 and the samples are CC0 1.0. The source archives, event timing, original rendering, levelled stem and hashes are under `room-short-v04/audio/`. [Score and attribution](https://noctavepiano.com/en/sheet-music/chopin-nocturne-op15-3/) · [Piano samples](https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html#UprightKW)

- `room_short_piano.py` renders the score with `room_piano_render.swift`, keeping its pitches, ties and written pedal markings. The excerpt has a 3-second ending fade. The encoded track measures −18.0 LUFS and −1.7 dBTP.
- `room_short_rescore.py` replaces the first eight seconds of music credit. The four corresponding Chinese cues get the new credit with their original timing. It remuxes the approved picture after the next keyframe at 14.133 s. Frame hashes verify that all 4,190 decoded frames from there onward match v03. The runtime stays 2:33.8.
- The shared QA check has zero hard failures. The 22 picture findings match the intervals already reviewed for v03 after the replacement credit. The prior picture decisions apply independently of the new score. A listening approval for v04 is still pending.
- `room_short_package.py --cut nocturne` prepares the v04 portrait package with the score and piano sample credits in both descriptions.

### Portrait v05 with Op. 9 No. 2 (2026-12-04)

The owner selected *Nocturne in E-flat major*, Op. 9, No. 2. Lucas Academy rendered the first 24 measures from the Chopin Institute's CC BY 4.0 transcription of the Maurice Schlesinger first edition with the same CC0 FreePats Upright Piano KW samples. The excerpt closes on the E-flat cadence before measure 25. The opening music credit, the four corresponding Chinese cues and both descriptions identify this piece. [Score](https://github.com/pl-wnifc/humdrum-chopin-first-editions/blob/95dfb105c1669c72d10b04088566154f12d3dc1c/kern/009-1b-Sm-002.krn) · [Piano samples](https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html#UprightKW)

- The portrait keeps its 2:33.8 timeline. `room_short_piano.py --piece op9-2` reads `chopin-op9-2.krn` with music21, renders the ornamented melody and written pedal, and fades the last three seconds. `room_short_rescore.py --version v05` updates the credit and muxes the replacement music.
- `room_short_package.py --cut op9-2` reproduces the v05 package. The owner rejected this piano rendering and directed us to recover the downloaded recording used in earlier films.

### Portrait v06 with the archived Musopen recording (2026-12-04)

The music-source records for *Curiosity Builds*, *Mountains, Seas, and Mortals*, and *Silence and Time* point to the same 4:31 Musopen recording of Chopin's *Nocturne in E-flat major*, Op. 9, No. 2. The documented local production copy was absent. We recovered the original 62,508,283-byte FLAC from its source and confirmed SHA-1 `c10c1175bb0955df8083bc1d67c8897114e9baf0`. Commons identifies the audio as a Musopen public-domain release. The new credits follow the earlier approved Musopen attribution. [Original recording](https://commons.wikimedia.org/wiki/File:Chopin_-_Nocturne_No._2_in_E-flat_major,_Op._9_No._2_(Frank_Levy).flac)

- `room_short_rescore.py --version v06 --stage audio --recording <FLAC>` uses the recording from its beginning at its original speed, with the house loudness and short fades. `--stage picture` and `--stage assemble` update the first eight seconds of music credit and the four music subtitle cues.
- `room_short_package.py --cut musopen` writes the new portrait package. The recovered FLAC, the excerpt, and the recording and QA evidence are in `room-short-v06/`.

### Portrait v06 YouTube upload (2026-12-05)

The owner confirmed after listening to v06. We recorded the approval with `qa.py final-review` and rechecked the exact Desktop package. [Photon Journey: from a Drop of Sea Water to the Quarks](https://www.youtube.com/shorts/cCBksYSsc54) is saved as Unlisted, with the audience set to “No, it's not made for kids.” Studio completed the copyright and Community Guidelines checks without an issue. The saved Details page showed no notices. The localized title and description and all 40 Simplified Chinese subtitle cues are published. The native Shorts player played at 1080 × 1920 in a muted verification session. The full receipt and screenshots are under `room-short-v06/delivery/`.
- The short shows the room's passages (plunge, split, dive, ascent). They were filmed from an uncommitted build and went to inception-space-ui as their own pull request (yancyqin/inception-space-ui#158, 2026-12-07). Until it merges and deploys, the live room (PR #156) has no rides, so neither description links to the room.

### Cleanup (2026-12-07)

Owner: 「都可以了 清理吧 没提交的开PR吧」. Moved to `~/.Trash/光子之旅-清理-20261207/` (with `MANIFEST.txt`): room-short-v01, v02, v04, v05, the lossless captures and first takes of both v03 cuts, and v06's picture intermediates. Kept in `photon-journey-20261202/`: the delivery and QA of `room-short-v03` (v06's picture source and review provenance), `room-short-v03-landscape` (with its CC0 Satie source while UMG's claim is disputed) and `room-short-v06` (with the Musopen FLAC), plus every `picture/frames.jsonl`. `qa.py gate` passes on the three masters after the move.
