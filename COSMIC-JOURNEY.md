# Cosmic journey film — production plan

## Decided (owner, 2026-11-29)

- **Outline v2 and script v1 approved for filming**, with all six fact-check fixes accepted in the script doc
  (claude.ai doc VoHSxgEcSQih4fQTrHYztj; its check list links every opened source).
- **Ship: the small droplet, 3.5 m, round end forward (owner 2026-11-30: 「水滴飞船还是大头朝前吧」; it was pointed end forward through v2), mirror finish** — never named after any novel.
- **Camera grammar:** third-person chase first, then push in while rotating to look straight ahead; the hull fades;
  first person (the view the museum's travel chamber shows).
- **Visuals first.** A picture-only cut goes to the owner before any narration or music.
- English narration on the picture + an independent Chinese audio track; almost no on-screen text, English only
  where the script's 屏幕文字 column has it; **no end card**.

Repo: lucas-academy-video, own worktree + branch `claude/cosmic-journey-film` from `origin/main`
(the main checkout is on Codex's `codex/family-ai-lab-02` with uncommitted work — untouched).
Media outside Git: `../lucas-academy-video-data/cosmic-journey-20261129/v01/`.
Script: claude.ai doc VoHSxgEcSQih4fQTrHYztj (7 chapters, ~10:50). Outline v2: board JkZVVg41Rwb3HskRxXCVGy.

## Media

`public/cosmic-journey` is a symlink (git-ignored) to `../lucas-academy-video-data/cosmic-journey-20261129/v01/public`:
`footage/<shot>.mp4` + `<shot>.json` (per-frame log), `stills/`, `timeline.json`, `review/` (SRTs, review cuts).
Capture logs: `v01/logs/`. Make the link in a fresh checkout:
`ln -s /Users/yqin/repo/playground/lucas-academy-video-data/cosmic-journey-20261129/v01/public public/cosmic-journey`.

## Picture sources

1. **Shader footage** (`scripts/cosmic-journey/`): the real Space Travel code, vendored VERBATIM in
   `stage/vendor/travel/` (13 files, sha256 + commit state in its `SOURCE.md`; never edited). Film-only pieces live
   beside it: `stage/ship.js` (the ship test page's teardrop, mirror shader and owner-approved `cameraMove`, ported
   verbatim around new GL plumbing), `stage/filmStyles.js` (new skies built FROM vendored styles: starless dark ages,
   the wormhole whose far side is the Milky Way, E5 seen from outside, quantum seeds; Q3 as vendored),
   `stage/shots.js` (every shot as a pure function of t), `stage/film.js` (renders 2× into a half-float target,
   box-filters to 1080p in linear light with a one-LSB dither). `capture.mjs` serves the stage itself (no cache),
   drives headless Chrome on the GPU (ANGLE Metal, M3 Pro) and pipes raw RGBA into ffmpeg: no clock anywhere, so frame
   n is state n (checked: decoded frame 300 matches an independent still of t = 10 s at 48 dB, its neighbours at 27 dB).
   ~0.23 s per 2×-supersampled frame for starbow; the volumetric skies are slower.
   `node scripts/cosmic-journey/capture.mjs <shot…|all>`, `--stills <shot> <t…>`, `--sheet [shot…]`.
2. **Explainers** (`src/videos/cosmic-journey/explainers/`, kit in `../kit.tsx`): ten Remotion components, each a pure
   function of (t, dur), beats as fractions of dur so they survive the narration's re-timing. Preview one alone with
   the composition `CosmicExplainer` (`--props='{"id":"sunlight","seconds":30}'`).
3. **Assembly**: `scripts/cosmic-journey/build_timeline.py` reads `docs/cosmic-journey/script-v1.json` (the approved
   script extracted from the doc: 27 lines CJ001–CJ702, script times, EN, ZH, screen text) and its EDIT table →
   `timeline.json` + review SRTs; composition `CosmicJourney` (`src/videos/cosmic-journey/CosmicJourneyVideo.tsx`).
   `scripts/cosmic-journey/review.py` renders the picture muted and adds the EN/ZH narration as soft subtitle
   tracks (never burned in).

## Shots and the numbers they show

Every number the narration states is pinned in `stage/shots.js`:

| shot | script | what | pinned |
|---|---|---|---|
| hook | 0:00–0:15 | starbow, chase → push-in → first person | φ = atanh 0.99 |
| tease | 0:30–0:40 | the whole sky one point ahead; chase | γ ≈ 1000 (φ 7.6): sun-like point |
| ramp | 2:30–3:10 | first person, fov 85, β 0 → 0.99 | "0.99 c" when β reaches 0.99 (clip 34 s) |
| jump | 3:20–3:50 | chase; stars dim → orange glow → blinding point → dim point; the hull a thin rim | φ 4.5 → 8 over 5–10 s (red glow → blinding point), → acosh(10⁹ × 8766) = 30.5 by 13 s: 1 h = 10⁹ years ("ten trillion times", γ 8.8 × 10¹²); the card shows only after that. Exposure opens ×10 once the stars are gone (an eye adapting to the only light) |
| seeds | 3:50–4:10 | ripples jitter (faint blue), inflation stretches them (s = log₂ a linear in t, since a ∝ e^{Ht}); past the horizon they freeze into bright seeds | phases integrated in conformal time, in double precision |
| fog | 4:25–5:15 | photon fog, chase → first person, sound shells | 6500 K → 3300 K: hotter than the Sun's surface (5772 K) at first, ending where last light starts |
| lastlight | 5:15–5:50 | the fog lifts, a mottled shell reddens, goes dark | the vendored epoch: ~3,000 K while clearing, → ~600 K |
| darkages | 5:50–6:05 | starless; the mirror ship invisible; fast-forward → one blue point | background 300 K (z ≈ 110); φ → 8 |
| dawn | 6:05–6:30 | first stars, pink HII bubbles, supernova flashes; chase → first | background 2.725 × 26 K (z ≈ 25, ~130 Myr) |
| web | 6:45–7:30 | cosmic web; chase → first | — |
| today | 7:30–7:40 | squeeze to a point, slow down, today's sky | background → 2.725 K |
| wormhole | 8:00–8:50 | crystal ball + Einstein ring; chase → first; cross at speed; the Milky Way ahead, pushing in on it to the cut (v8) | exact Ellis geodesics (vendored); far side = our galaxy with the Magellanic Clouds |
| warp | 9:05–9:30 | first person, v 0.4 → 1.8 c; look round: black behind | v > c |
| island | 9:40–10:25 | one yellow elliptical galaxy in an empty sky; the droplet in silhouette | E5's Hernquist profile seen from outside |
| fabric | 10:25–10:50 | Q3, pushing in (fov 100° → 14°) | as vendored |

## Explainers

| id | script | computed |
|---|---|---|
| sunlight | 0:40–1:10 | 7.5 laps of the Earth; Sun → Earth pulse while a dial sweeps 8 min; "8 min" |
| lightClock | 1:10–1:30 | constant-speed flash; one tick per bounce |
| energyWall | 1:30–2:00 | the hill is E/mc² = γ − 1 against β; equal energy pushes, shrinking Δβ; light runs at β = 1 |
| movingClock | 2:00–2:30 | same on-screen flash speed on both paths; β = 0.8 so the moving clock ticks 3/5 as often; hearts too |
| twoClocks | 3:10–3:20 | γ(0.99 c) = 7.0888: one hour against 7.09; "1 h · 7 h" |
| pinball | 4:10–4:25 | a seeded random walk among free electrons; the field fills with glow |
| invisibleInk | 6:30–6:45 | UV sweep reveals a violet web; gold matter gathers on it; 5 : 1 |
| paperFold | 7:40–8:00 | the ant, the fold, the hole |
| walkway | 8:50–9:05 | the walkway, then space squeezed ahead / stretched behind from the Alcubierre shape function |
| timeArrow | 9:30–9:40 | one arrow, forward only |

## Review cut v1 (picture only, 2026-11-29)

`public/cosmic-journey/review/cosmic-journey-picture-v1.mp4`: silent, 10:50, the narration as two soft subtitle
tracks (English default, Chinese second) on the SCRIPT's estimated times — turn them on in QuickTime/IINA/VLC
(View → Subtitles). Nothing is burned in; the only words in the picture are the script's screen-text cells.

Choices made while filming, for the owner to keep or veto:

- **Chase distance 0.7×** the ship test page's (same push-in curve): at 0.99 c a mirror hull reflects almost only
  black sky, so it reads better closer.
- **Time jump** (3:20): φ dwells 4.5 → 8 so the red glow → blinding point is visible (~7 s), then races to φ 30.5
  (1 h = 10⁹ years); once the stars are gone the exposure opens ×10, as an eye adapting to the only light left.
- **Quantum seeds** (3:50): an abstract picture, the only shot with no physical camera: faint blue jitter, then
  bright frozen seeds that take over as inflation stretches them.
- **Wormhole** (8:00): its far side is our own galaxy from outside, with the Magellanic Clouds.
- **Island universe** (9:40): seen from outside the merged galaxy (the museum's E5 is from inside), the droplet in
  silhouette against its glow.
- **Paper fold** (7:40): the two points meet back to back through the paper (the classic pencil-through-a-folded-
  sheet picture), so the ant walks one way through the hole; the hole then becomes a little crystal ball.
- **Explainer extras**: lap pips (sunlight), a dial with lit minute marks, the "ghost" straight flash in the moving
  clock, a porthole heart, tick rows with Earth/Droplet icons, separate `1 h` / `7 h` labels under the two clocks,
  a 5 : 1 block comparison for dark matter (Planck 2018: 5.4 : 1).

Checks on v1 (all passed after one round of fixes): 19,500 frames, both subtitle tracks; every numeric card is TRUE
on every frame it shows (`build_timeline.py` checks "0.99 c", "1 h · 10⁹ years" and "13.8 billion years" against the
capture logs and refuses otherwise); consecutive-frame PSNR per shot (the seeds jitter is capped at 0.35 rad/frame —
it strobed at 30 dB before; the warp's look-round was slowed to 10 s); the fog now cools to 3,300 K, the temperature
last light starts at, so the cut between them is seamless. A 720p proxy sits beside the 1080p file.

Owner on v1 (2026-11-30): "视频看起来不错" (the picture is good), but the opening already at 0.99 c, with the lens
widening during the push-in, read as flying AWAY from the galaxy. Direction: open on the ship sailing through space,
speed up gradually to 0.99 c; the opening line roughly 「我们有一艘光速飞船，现在在缓缓加速，会逐渐加速到0.99倍光速..」;
then record the narration, all Louise.

## v2: the new opening and Louise's narration (2026-11-30)

- **Script v2** (`docs/cosmic-journey/script-v2.json`, from `scripts/cosmic-journey/script_v2.py`): v1 word for word
  except CJ001, the owner's new opening ("We have a light-speed ship. Right now it's slowly speeding up, and little
  by little it will reach ninety-nine percent of the speed of light. Watch the stars…" / 「我们有一艘光速飞船。它现在
  正在缓缓加速，会逐渐加速到百分之九十九的光速。看那些星星…」; 0.99倍 is said as 百分之九十九, as in CJ202 and the
  English), and the shared pitfalls list's wording rules: "can't" → "cannot" (Louise's can't is heard as can) and the
  cosmic web's "walls" → "sheets" (her "wall" is mumbled). Each line is split into cues of one to three sentences.
- **Voice** (`scripts/cosmic-journey/voice.py`, the black-hole film's Louise path): Chinese = local Qwen3-TTS Base
  ICL clone of `louise/zh`, no conversion; English = local CosyVoice3 with `louise/en`, a direction per chapter;
  natural speed 1.0 (the Louise path and lucas-academy-media AGENTS.md: never sped up or stretched; the cube films'
  1.25× was another voice's setting), no cloud requests. Every take is kept; Whisper medium + small check each one
  through `scripts/qa/narration.py`.
- **Timing** (`build_timeline.py`): the picture keeps the v1 cut. A cue starts where the v1 subtitles showed it (or
  where the picture makes it true: "At ninety-nine percent…" at the ramp's β = 0.99, "one hour on board is a billion
  years outside" at γ = 8.8 × 10¹²), or right after the cue before it; both languages start together and the line
  takes the longer take. A line that needs more time grows at its end (its last shot runs on).
- **The opening** (`hook`): the droplet sails at 0.05 c while the camera circles from its side round to the chase
  (exposure ×6: at rest the real sky is faint), speeds up gradually (rapidity eased) from the second sentence to
  0.99 c by the end of the third, the exposure back to the style's own as the light beams forward; then the push-in
  to first person with the lens held at 50° (no widening). Its schedule is written from the takes
  (`stage/hookPlan.js`) and the capture is checked against it.
- **CJ002's glimpses follow the words**: seeds ("the very first moment"), the island ("all the way to its end"), the
  fog, the first stars, the wormhole.
- **Music** (a choice to keep or veto; all three already shipped in earlier films): Debussy's *Clair de lune*
  (Laurens Goedhart, **CC BY 3.0 — credit required**: "\"Clair de lune\" performed by Laurens Goedhart, CC BY 3.0, via
  Wikimedia Commons") under chapters 0–3; Chopin's Nocturne B. 49 (Frank Lévy, Musopen, CC0; the museum Sky room's
  piece) under chapter 4, from the fade to black; Chopin's "Raindrop" Prelude (Jeannette Fang, Musopen, CC0) under
  chapters 5–7. Each change is a soft fade out against a soft fade in; ducked from each language's own voice
  (`scripts/music_ducking.py`). (Chopin's Op. 9 No. 2 was the first plan; its file is a dangling link since a cleanup
  and nothing new was downloaded.)
- **Takes** (`audio/manifest.json`): 86 cues × 2 languages, up to three tries each; 31 hand choices with their reasons
  in `voice.py` CHOICES (mostly Whisper writing the same syllables another way — 涟漪→连衣, 它→他 —, pauses that fall
  at punctuation, ticks the builder trims, and English lines that read slow under the calm chapter directions), and
  listening notes in LISTEN. One Chinese cue reworded after three failed takes (cj502-1: 「…丝和丝交会的地方是明亮的结。」
  drew an extra syllable after 结 every time → 「…还有明亮的结，就在丝和丝交会的地方。」, the English order).
- **Shared QA fix**: `scripts/qa/textnorm.py` read Whisper's "380,000" as "three hundred eighty zero" (it split the
  number at the comma), so a correctly spoken number failed; fixed, with two cases in `tests/test_rules.py`.
- **Length**: 12:22 (v1: 10:50). Lines whose takes need more than their v1 slot grow at the end; jump, seeds, last
  light, dawn and fabric were captured longer (their final states hold).
- **Global QA (scripts/qa) on v2** — what it found and what changed:
  - *Format*: Remotion wrote full-range `yuvj420p` (BT.601); converting it afterwards darkened the picture 2–4 levels
    (measured against the render), so the render now asks Remotion for BT.709 itself (`--color-space=bt709`, as the
    black-hole film does).
  - *Listening*: Whisper heard "ride this ship" as "write this shit" (cj002-1, medium) and "Why fog?" as "Why fuck?"
    (cj402-2, small) in the v2 mix: both are in LISTEN for the owner's ear, in a film for children.
  - *Music level*: the three recordings sit at -22.4 / -19.3 / -17.3 LUFS, so the "Raindrop" part rode 5 dB higher
    under the voice (one masked second at 9:31); a louder piece's part is now brought down to -20 LUFS before the
    ducking (Clair de lune, a soft piece, keeps its own level rather than being pushed up).
  - *Still failing (Chinese track only)*: "music within 6 dB of the voice" in the one-second window 1:21–1:22. The
    voice's last syllable (的, CJ101) ends at 81.31 s with the music 14–19 dB under it; the window counts as speaking
    (31 % voiced) and the music rises after the line, as the ducking rules require, just as the piano enters with a
    chord. Not moved or excepted without the owner: a music exception needs his words.
  - *"Frozen footage"*: the shader shots hold still wherever the ride's state holds (the sky at rest, the one point
    after the time jump, a finished push). They are declared as rendered animation (frame n = state n: nothing can
    stall or repeat; consecutive-frame PSNR of the new opening, the fabric and the web shows no sudden drops), the 3D
    camera's motion estimates as "review" (the push-ins pass the ship's hull, a foreground that dominates them — the
    frames around the flagged 0:26.8 grow the hull smoothly). The fabric's new 12-s tail now keeps zooming in. The
    holds a viewer sees (the owner's to keep or veto): the ramp at 0.99 c ~8.7 s (v1 ~6 s), after the time jump ~21 s
    of one point and the ship's rim before the fade (as v1), last light's tail ~8.6 s after the light has stretched
    to invisible (NEW: the line grew; v1 ~1 s), the dark ages ~10 s of black (as v1), today at rest ~4 s (as v1).
  - *"Black"*: three dark stretches are the picture the narration describes, declared as planned black: after the
    time jump (one point of light and the ship's rim), the dark ages (~10 s of black: "Now the universe is dark… Our
    mirror ship disappears into the darkness"), and the warp looking back ("the sky behind goes black").
  - *Narration*: a second normaliser gap fixed ("seven and a half" written 7.5). Questions to the audience are
    marked for the owner's ear (tone: curious, not critical).
- **Open question for the owner**: CJ002 says "In the next ten minutes" / 「接下来十分钟」, and about 11:50 follow it.
  Suggestion: "In the next twelve minutes" / 「接下来的十几分钟」 (one cue re-voiced).

## v3: script edits, the tour home, the music swap, the ship turned round (2026-11-30)

Owner notes after v2, all in one evening:
- **Script edits in the script doc.** The doc is "Cosmic Journey: narration script v2 (EN / 中文)", a claude.ai doc.
  - The Chinese of cj003-1 is reworded to 「假如我们有一艘光速飞船，能看完整个宇宙的历史吗？」. The English is
    unchanged: it asks the same question, and the tracks play apart.
  - cj401-3 is cut in both languages: 「记住它们：有一天，它们会变成星系。」 / "Remember them: one day, they'll become
    galaxies." cj502-3 still brings the quantum ripples back.
  - `script_v2.py` keeps the old wording (`OWNER_ZH`, `OWNER_CUT`, and `cut` on the line). zh cj003-1 is take 5;
    take 4 ended abruptly.
- **Music:** 「用你的music 可以」.
  - Chopin's B. 49 is out: its melody drew a six-publisher Content ID claim on the Romanticism Music Gallery.
  - Beethoven's "Moonlight" Sonata, I. (Paul Pitman, Musopen, public domain; attribution requested) takes chapter 4.
  - *Clair de lune* comes back from its first bars for chapter 7. That is not the last line: with the tour added,
    "Raindrop" (316 s) no longer reaches CJ702.
  - The credit lines are in `build_timeline.py` `MUSIC_CREDITS` and in the timeline's music plan.
- **A new segment:** 「另外需要加一段…现在的宇宙，星系团，银河系，太阳系航行的感觉，要漂亮，速度快一些。和主线共享」.
  - The owner chose: after "to today", with a few lines of narration; and "和主线共享" means the museum uses it too.
  - The lines are CJ504 (cj504-1…6), drafted in the script doc and approved 「文案可以了，录吧」. Facts checked:
    - clusters hold hundreds to thousands of galaxies;
    - the Local Group holds Andromeda and dozens of dwarfs;
    - the Milky Way has 100–400 billion stars and is ~100,000 ly across.
  - The first line says the speed is pretend.
  - The picture is a new Space Travel style, `stage/todayUniverse.js`, on the vendored contract, so the museum can copy
    it; the hand-over note is in the sessions' shared notes. The tour:
    1. Virgo Cluster (54 Mly), the chase circling the core.
    2. Push-in among the galaxies.
    3. A corridor of field galaxies streaming past.
    4. Andromeda up close, our galaxy small behind it.
    5. The Milky Way from below, rushing in.
    6. The Sun as one star 30 ly away, in the band with its dust rift.
    7. Saturn up close, then the planets lined up on the ecliptic.
    8. Earth and the Moon; Earth turns.
  - The ride runs on its own clock (57 s). `build_timeline.py` writes `stage/tourPlan.js` from the takes, each cue on
    the moment its subject is on screen, and `check_tour` refuses a capture of an older plan.
- **The ship:** 「水滴飞船还是大头朝前吧」. The round end now leads. `ship.js` turns the verbatim mesh 180° when it is
  built, so every ship shot is re-captured for v3: hook, tease, jump, fog, darkages, dawn, web, tour, wormhole,
  island.
- **Takes for CJ504:** three per wording in each language. Hand choices:
  - zh cj504-1: take 3 (the shortest colon pause);
  - en cj504-2: take 2 (take 1 was heard "And one of the knots");
  - en cj504-5: take 3 (take 2 was heard "his arms").
- **Listen for:** 旋臂 xuán bì (Whisper writes the homophone 悬壁).
- **Length:** 13:16. "In the next ten minutes" (cj002-1) is still the owner's open question; about 12:45 follow it.
- **Review cut v3** is `public/cosmic-journey/review/cosmic-journey-v3.mp4` (13:15.9, 495,518,072 bytes): English mix
  default, Chinese second stream, en/zh subtitle tracks off. Beside it: `-720p.mp4`, `.zh.m4a`, the SRTs.
- **Owner on v3, 2026-11-30:** 「我看可以」. The owner watched the 720p copy, which has the same audio as the full file.
- **Title (owner, 2026-11-30): "We Build a 亚光速水滴飞船 With AI".** The owner typed it with two spaces after "Build".
- **Global QA on v3:**
  - film (EN): 0 failures, 53 to hear (shader-shot motion reviews, question tone);
  - zh-track: 1 failure, 62 to hear. The failure is `mix.music_masking` at 81 s, the v2 boundary effect: her last
    syllable at 81.31, the window 30% voiced, then *Clair de lune*'s chord.
  - Both gates exit 1 until the listening items are decided and `final-review` is recorded.
- **A deviation from AGENTS.md for the owner to confirm.** AGENTS.md's ducking says "rising toward −9 dB in gaps of
  0.8 s or more". v3 rises to **−12 dB** and counts gaps from **0.75 s** (`build_timeline.py` `GAP_DB`, `MIN_GAP`).
  - The reason: at 677 s, a "Raindrop" climax sat within 6 dB of the start of zh cj604-1; and at 646.7 s a 0.80 s
    pause (en cj602-5) counted as a gap for the QA but not for the ducker.
  - It still rises ≥ 6 dB in every long gap (QA `mix.ducking_gap` passes).
  - The owner can keep this, or go back to −9 / 0.8 and decide the 677 s flag instead.
- **Shared fixes in `scripts/music_ducking.py`:**
  - `limit_under_voice` no longer returns NaN on a very quiet bed (a running mean of squares rounded below zero);
  - `envelope()` takes optional `gap_db` / `min_gap`; the defaults are unchanged.
- **Owner after v3, 2026-11-30:** 「我发现绘制的示意图的地方水滴飞船是反的，我们改成大头朝前了」.
  - The explainers' drawn Droplet (`src/videos/cosmic-journey/kit.tsx` `dropletPath`) now has its round end leading,
    and `movingClock`'s clock moves to the hull's thickest part, now 0.222·len ahead of centre.
  - This affects energyWall, movingClock (and its tick-row icon), twoClocks, walkway and timeArrow.
  - The result is review cut **v4**, the same audio as v3. The owner's 「我看可以」 was for v3, so v4 needs its own OK.

## v5: twelve minutes, a truer Virgo Cluster, the closing line, delivery (2026-11-30)
- **Owner decisions (asked):**
  - "Change to 'twelve'": cj002-1 is now "In the next twelve minutes" / 「接下来的十几分钟」. en is take 5 (both models
    heard "ride this ship"); zh is take 6 (in takes 4–5 the second model heard 尽头 as 镜头).
  - "Keep −12 dB" for the music in gaps.
- **Owner:** 「最后加一句 What do you want to build, leave a comment, we can build for you.」
  - It is the last line, CJ703: "What do you want to build? Leave a comment, and we can build it for you." /
    「你想造什么？在评论区留个言，我们可以帮你造出来。」 Take 1 in both languages.
  - The fabric zoom runs on under it (the fabric shot is now 56 s).
- **Owner:** 「感觉本超星系团做的效果不是很惊艳，不知道你是严格做的吗？」
  - Until then, Virgo's distance and direction were real, and M87 sat at its heart, but its ~420 members were placed
    at random, with no named galaxies, no intracluster light and no jet.
  - Now `todayUniverse.js` places 21 named members at their J2000 sky positions (IAU equatorial → galactic rotation,
    checked: M87 → l 283.78°, b +74.49°), all at the cluster's distance (±1.5 Mly):
    - Markarian's Chain: M84, M86, NGC 4435/4438 ("the Eyes"), NGC 4458, 4461, 4473, 4477;
    - M49 and the southern subcluster;
    - M58, M59, M60, M61, M88, M89, M90, M91, M98, M99, M100.
  - About 350 bright members and about 1,100 dwarf ellipticals, in King profiles round M87 and M49.
  - The intracluster light: density ∝ (1 + r²/rc²)⁻², with its exact column, so it is a halo seen from outside and
    no fog inside.
  - **M87's jet:** position angle 290°, 17° from our line of sight, 16 kly deprojected, with knots. It points roughly
    toward us, and in the film it points the way home.
  - A faint deep field of unresolved galaxies.
  - The cruise starts outside the cluster, dives through the Chain, and passes M87 at about 150 kly.
  - While the ship is in view, the chase camera puts the subject above and right of it.
- **The 1:21 Chinese masking:** the music stays down 0.8 s longer after zh cj101-3 (`DUCK_HOLD`) before it rises.
- **Delivery:** `scripts/cosmic-journey/package.py --version vN --cover-from <frame>`.
  - It copies the approved cut into `out/cosmic-journey/delivery/`, checks the format and −16 LUFS / true peak, and
    writes `youtube-description.{en,zh}.txt`. The chapters come first, with the tour as its own chapter, then the
    closing line and the music credits.
  - The cover is the opening frame at 0:14 (the droplet at 0.99 c with its starbow) with the title.
  - Only when both gates pass does it build the Desktop folder 「We Build a 亚光速水滴飞船 With AI-上传」 and check
    it with `qa.py upload`.

## v6: the science review (2026-11-30)
- **A review of v3 by Codex** (subtitles and frames checked against sources: the light clock, aberration, the CMB at
  380,000 years, dark matter ≈ 5× ordinary matter all held up) proposed six changes. **Owner:** 「1. 光速飞船可以保留
  2. 同意 3. 感觉没必要 4. 同意 5. 6 都同意」.
  - **1 (kept):** 「光速飞船」 stays, and so does cj001-4 「这就是你真的会看到的样子」.
  - **3 (kept):** the sound waves "at more than half the speed of light" and the "100 million years" label.
  - **2:** the fast-forward is a pretend set-up and what follows is simulated; inflation is a model, not "the first
    moment" (what came before it is unknown). cj302-1 and cj401-1.
  - **4:** after the tour, say where the real ship is. cj601-1 「好了，假装结束。我们真正的飞船，还在离家几十亿光年的地方。」
    (cj601-2 already asks 「有没有捷径？」).
  - **5:** the wormhole is one chosen model (the Ellis wormhole the crystal ball is traced in); the lab sentence is gone
    (Casimir experiments measure a force, and nobody knows a way to hold a wormhole open); the warp bubble is an ideal
    model. cj602-1, cj602-5, cj604-1.
  - **6:** the far future is one possible future (if dark energy keeps pushing); space from entanglement is a theory,
    drawn as a web. cj701-1, cj701-2, cj702-2, and the CH7 title 「一种可能的未来，和最小的尺度」 / "One possible
    future, and the very small" (it is a YouTube chapter only; nothing on screen). cj701-4 already says "probably".
- The rewrites were laid in the script doc as suggestion cards (one per cue, both languages); the owner answered
  **"Record as is"**, and the cards were accepted. `script_v2.py` `REVIEW` and `CHAPTER_ZH` hold them; the old wording
  stays on each cue (`en_v1`, `zh_v1`). Takes 4–6 of each reworded cue, in both languages.
- The YouTube description says which parts are simulated, pretend or models (`package.py`).
- **Takes chosen** (`voice.py` CHOICES, each with its reason): zh cj302-1 t4, cj401-1 t4 (the second model hears
  暴仗, i.e. zhàng), cj601-1 t5, cj602-1 t5, cj602-5 t4, cj604-1 t4, cj701-1 t4, cj701-2 t5, cj702-2 t5; en
  cj302-1 t4, cj401-1 t4, cj601-1 t6 (take 4's "Okay?" was heard as a question), cj602-1 t4, cj602-5 t4, cj604-1 t6
  (the shortest, so "the sky behind goes black" stays with the look back), cj701-1 t6, cj701-2 t4, cj702-2 t5.
  No take is doubtful.
- **Picture:** cj302-1 is 5 s longer, so the jump shot is now 46 s (recaptured; the extra seconds are the held
  point of light, inside the planned-dark span). Every other change fits its footage. The film is 13:30.9.
- **Mix:** everything from cj302-1 on is 4.3 s later, so the one-second QA windows fall differently; en cj504-5's last
  words ("…its eight planets") ended 0.44 s into a window as Raindrop rose into the 4-s gap (mix.music_masking at
  566 s). The music now stays down 0.8 s longer after it (`DUCK_HOLD`), as after zh cj101-3.
- **Review cut v6** (`public/review/cosmic-journey-v6.mp4`, 13:30.9, sha256 b47ca3eb…): QA film 0 不通过 / 57 拿不准,
  zh track 0 不通过 / 66 拿不准 (shader-shot motion reviews and question-tone items, as in v5). Sent to the owner as
  the 720p copy. v5 was never approved; delivery waits for the owner's word on v6.

## v7: the English of cj003-1 follows the owner's Chinese (2026-12-01)
- **Owner on v6:** 「文案有点不对，你给我检查一下，我之前是不是改了中文 你没有对应改英文呢？」 He was right: in the script doc
  he had changed the Chinese of cj003-1 (0:47) to 「假如我们有一艘光速飞船，能看完整个宇宙的历史吗？」, and the English was
  left as the old line ("And we'll answer a question that sounds impossible: how could one ship see the whole history
  of the universe?") on the reasoning that it "asks the same question in its own words". That broke the doc's rule
  that a cue says the same thing in both languages.
- **Audit:** every cue of the script doc (rev 141) against `script-v2.json` and the recorded takes: all 92 match word
  for word, and cj003-1 was the only cue whose English and Chinese said different things. Chapter titles and the
  YouTube texts agree in both languages.
- The English that follows his Chinese went into the doc as a suggestion card; **owner: "Record as is"**; card
  accepted. `script_v2.py` `OWNER_EN` cj003-1 = "If we had a light-speed ship, could we see the whole history of the
  universe?" (the old line stays as `en_v1`). English takes 4–6; take 4 is the default pick (takes 5 and 6 are
  quicker than 3.2 words/s). No take is doubtful.
- **Nothing else moves:** CJ003 keeps its 10-s slot and CH1 starts at 56.67 s as before; only cj003-1's English
  speech changed (47.17–51.88 s, was –53.54 s). Sections, lines, shots, labels and fades are identical to v6, so the
  v6 picture was reused (`review.py --skip-render`).
- **Review cut v7** (`public/review/cosmic-journey-v7.mp4`, 13:30.9, sha256 57960257…): QA film 0 不通过 / 57 拿不准,
  zh track 0 不通过 / 66 拿不准 (the same items as v6). Sent to the owner as the 720p copy. Delivery waits for the
  owner's word on v7: `package.py --version v7`.

## v8: a smooth turn at Saturn, and the wormhole flies on (2026-12-01)
- **Owner on v7:** 「9:27-9:28 镜头好像忽然转了一下很快，不平滑。10：50秒左右镜头停下来了，应该继续往前走啊」.
- **9:27, the tour's Saturn → Earth leg** (`stage/todayUniverse.js`, `STOPS` "earth"). The Earth stop's look began
  turning before the ship left Saturn, and it blended from a Saturn look that tracks Saturn from the moving ship.
  - The approach law leaves Saturn (2.7e-3 AU away, 9-AU leg) at many Saturn-distances per frame. The blended look
    swung 81° in one frame (tour frame 1241), and 0.4 s later flipped 161° through the nlerp's antipode (frame 1252).
  - Now the look turns while the ship is parked at Saturn and ends as the pull begins. Was `at 40.5, dur 5.5, k 7.7,
    lookAt 39.0, lookDur 4.0`; now `at 41.5, dur 5.0, k 7.4, lookAt 38.5, lookDur 3.0`.
  - Checked per film frame in Node before recapturing: the leg's largest step is ~3°, the same as the approved swing
    onto Earth at its end. Saturn is held ~1.2 s and slides out of frame; Earth is a dot at "that little blue dot"
    (~0.2 AU, drawn as a point) and as near as before from ride 45 s on.
  - The tour's planned dark moved with it: `DARK_TOUR` (40.3, 42.6), measured 40.38–42.52 on the capture (was 40.8–41.4).
  - The museum shares this ride: the fix is in the shared notes' `today-universe-style-handover.md`.
  - Untouched: the ~150° whip past Andromeda (ride 21.4–22.2). It is in near-black (mean luma < 1) and does not show.
- **10:50, the wormhole** (`stage/shots.js` `wormhole`). Two stalls:
  - the far half began from rest (`ease`), so the ship braked to a standstill in the throat (10:44.7);
  - from ~36 s the far sky (the Milky Way, drawn at infinity) stopped changing however far the ship went, with frame
    differences decaying to 0 by 50 s.
  - Now the far half leaves the throat at the near half's speed (0.0267/s) and slows exponentially. From 31 s the view
    pushes in on the galaxy (fov 72° → 40.6° at the cut, 4%/s after a 5-s build), as the fabric shot's creep.
  - On the final film the motion holds ~0.9–1.2 per frame from 10:48 to the cut, and the galaxy grows from a quarter
    to ~70% of the frame width.
- Recaptured `tour` and `wormhole` (the only shots on that code); the cut and the narration are unchanged.
- **Review cut v8** (`public/review/cosmic-journey-v8.mp4`, 13:30.9, sha256 3a9bebf4…, full render): QA film
  0 不通过 / 52 拿不准, zh track 0 不通过 / 61 拿不准. Sent to the owner as the 720p copy.
- **Owner, 2026-12-01: "Approve v8".** `qa.py final-review --reviewer owner --approve-unsure` on both tracks with those
  words, then `.venv-align/bin/python -B scripts/cosmic-journey/package.py --version v8 --cover-from
  public/cosmic-journey/stills/hook-14.png`. Both gates passed, and `qa.py upload` reports 上传包符合规范 for
  `~/Desktop/We Build a 亚光速水滴飞船 With AI-上传`. The folder has the film (sha256 3a9bebf4…), the zh M4A, both
  SRTs, cover.jpg (1280×720), the EN/ZH descriptions (chapters from 0:00) and 上传说明.txt (Unlisted by default).
  Loudness: −16.0 LUFS on both tracks, true peaks −1.7 / −2.0 dBTP. Nothing uploaded.
  - The first real packaging run found two gaps, now fixed:
    - `package.py` asked the gate and `qa.py upload` to find the reports in qa.py's default out/qa, but this
      film's live in out/cosmic-journey/qa/{film,zh-track}. Both now pass `--out`, and `qa.py upload` gained a
      repeatable `--out` (its own commit).
    - The cover needs PIL, which the system python3 lacks, so run it with `.venv-align`.

## v8 YouTube delivery (2026-12-01)

- The owner chose the text-free opening frame at 0:14 and approved **We Built a Raindrop Spaceship with AI — From the Big Bang to the Far Future**. The Simplified Chinese title is **我们用 AI 造了一艘水滴飞船，从大爆炸飞到遥远未来**.
- Studio saved the exact approved v8 on Lucas Academy as **Unlisted**. The source language is English, the category is Education, and the AI narration is disclosed. Studio Details was reopened to verify the owner's audience setting, **No, it's not made for kids**. The initial YouTube check reported no issues.
- Both titles and descriptions are saved. Each description starts with the nine chapters at 0:00. The *Clair de lune* credit includes the recording source, its CC BY 3.0 license and how the recording was used.
- The approved English and Simplified Chinese SRTs (177 and 118 cues) were published and both can be selected on the 1080p watch page. The approved Chinese M4A was uploaded as a separate track. See the local Studio receipt for its processing and playback status.
- `package.py --version v8` regenerates the approved text-free cover and both upload descriptions. Rebuilding the existing Desktop package updates its upload files and checksum list. The exact film and independent Chinese track pass the current main QA gates.
