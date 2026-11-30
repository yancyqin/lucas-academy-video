# Cosmic journey film — production plan

## Decided (owner, 2026-11-29)

- **Outline v2 and script v1 approved for filming**, with all six fact-check fixes accepted in the script doc
  (claude.ai doc VoHSxgEcSQih4fQTrHYztj; its check list links every opened source).
- **Ship: the small droplet, 3.5 m, pointed end forward, mirror finish** — never named after any novel.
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
| wormhole | 8:00–8:50 | crystal ball + Einstein ring; chase → first; cross; the Milky Way ahead | exact Ellis geodesics (vendored); far side = our galaxy with the Magellanic Clouds |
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
