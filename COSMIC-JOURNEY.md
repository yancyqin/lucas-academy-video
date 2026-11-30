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

Not done yet (after picture sign-off): narration (EN + ZH, ~1.25×), re-timing every slot to the takes, music with
voice ducking, the QA gate (`scripts/qa/qa.py check` + `gate`), delivery (EN default + ZH M4A track). Nothing is
committed; the media live outside Git.
