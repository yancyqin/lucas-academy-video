// The cosmic-journey film (COSMIC-JOURNEY.md): picture first. Laid out by scripts/cosmic-journey/build_timeline.py in
// public/cosmic-journey/timeline.json:
//   shots   footage (the shader takes, 1x from `fromFrame`), explainers (by id, a pure function of t) and slates;
//           each fades in over the one before it, so no frame is ever empty
//   labels  the script's screen text (English, minimal) — explainers that own their label draw it themselves
//   fades   to and from black
// No captions are burned in: the narration travels as separate en/zh subtitle tracks (review) and, later, audio.
import type { FC } from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  type CalculateMetadataFunction,
} from "remotion";
import { EXPLAINERS } from "./explainers";
import { C, FONT, Label, Space, win } from "./kit";

type Shot = {
  id: string;
  kind: "footage" | "explainer" | "slate";
  clip?: string;
  explainer?: string;
  note?: string;
  startFrame: number;
  endFrame: number;
  fromFrame?: number;
  fadeIn: number;
  /** explainer length in seconds (its own clock runs 0 → dur over [startFrame, startFrame + dur·fps]) */
  dur?: number;
};
type LabelCue = { text: string; startFrame: number; endFrame: number; place?: "low-left" | "centre" };
type Fade = { kind: "toBlack" | "fromBlack"; startFrame: number; endFrame: number };
export type CosmicTimeline = {
  fps: number;
  durationInFrames: number;
  shots: Shot[];
  labels: LabelCue[];
  fades: Fade[];
  review?: boolean;
};
export type CosmicProps = { tl?: CosmicTimeline | null };

const DIR = "cosmic-journey";
const file = (p: string) => staticFile(`${DIR}/${p}`);

export const calculateCosmicMetadata: CalculateMetadataFunction<CosmicProps> = async ({ props, abortSignal }) => {
  const response = await fetch(file("timeline.json"), { signal: abortSignal });
  if (!response.ok) throw Error("Run scripts/cosmic-journey/build_timeline.py first");
  const tl = (await response.json()) as CosmicTimeline;
  return { props: { ...props, tl }, fps: tl.fps, durationInFrames: tl.durationInFrames };
};

const ShotLayer: FC<{ shot: Shot; fps: number }> = ({ shot, fps }) => {
  const frame = useCurrentFrame(); // relative to the shot's Sequence
  const opacity = shot.fadeIn > 0 ? Math.min(1, frame / shot.fadeIn) : 1;
  if (shot.kind === "footage") {
    return (
      <AbsoluteFill style={{ opacity }}>
        <OffthreadVideo src={file(`footage/${shot.clip}.mp4`)} startFrom={shot.fromFrame ?? 0} muted />
      </AbsoluteFill>
    );
  }
  if (shot.kind === "explainer") {
    const Explainer = EXPLAINERS[shot.explainer ?? ""];
    const t = frame / fps;
    return <AbsoluteFill style={{ opacity }}>{Explainer ? <Explainer t={t} dur={shot.dur ?? (shot.endFrame - shot.startFrame) / fps} /> : null}</AbsoluteFill>;
  }
  return (
    <AbsoluteFill style={{ opacity }}>
      <Space t={frame / fps}>
        <div style={{ position: "absolute", left: 120, top: 120, fontFamily: FONT, color: C.muted, fontSize: 30 }}>
          <div style={{ color: C.light, fontSize: 22, letterSpacing: "0.2em" }}>NOT BUILT YET</div>
          <div style={{ color: C.ink, fontSize: 40, marginTop: 10 }}>{shot.note ?? shot.id}</div>
        </div>
      </Space>
    </AbsoluteFill>
  );
};

const LabelLayer: FC<{ cue: LabelCue; fps: number }> = ({ cue, fps }) => {
  const frame = useCurrentFrame();
  const t = frame / fps;
  const dur = (cue.endFrame - cue.startFrame) / fps;
  const o = win(t, 0, dur, 0.6, 0.6);
  const place = cue.place ?? "low-left";
  const style = place === "centre" ? { left: 0, right: 0, top: 470, textAlign: "center" as const } : { left: 110, bottom: 210 };
  return <Label opacity={o} style={style}>{cue.text}</Label>;
};

const FadeLayer: FC<{ fade: Fade }> = ({ fade }) => {
  const frame = useCurrentFrame();
  const k = Math.min(1, Math.max(0, frame / Math.max(1, fade.endFrame - fade.startFrame)));
  const a = fade.kind === "toBlack" ? k : 1 - k;
  return <AbsoluteFill style={{ background: "#000", opacity: a }} />;
};

export const CosmicJourneyVideo: FC<CosmicProps> = ({ tl }) => {
  if (!tl) return <AbsoluteFill style={{ background: "#000" }} />;
  const lastFade = tl.fades.filter(f => f.kind === "toBlack");
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {tl.shots.map(s => (
        <Sequence key={s.id} from={s.startFrame} durationInFrames={s.endFrame - s.startFrame} layout="none">
          <ShotLayer shot={s} fps={tl.fps} />
        </Sequence>
      ))}
      {tl.labels.map((c, i) => (
        <Sequence key={`label-${i}`} from={c.startFrame} durationInFrames={c.endFrame - c.startFrame} layout="none">
          <LabelLayer cue={c} fps={tl.fps} />
        </Sequence>
      ))}
      {tl.fades.map((f, i) => (
        <Sequence key={`fade-${i}`} from={f.startFrame} durationInFrames={f.kind === "toBlack" && f === lastFade[lastFade.length - 1] ? tl.durationInFrames - f.startFrame : f.endFrame - f.startFrame} layout="none">
          <FadeLayer fade={f} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

/** One explainer alone, for building and checking it: `remotion still src/index.ts CosmicExplainer --props='{"id":"sunlight","seconds":30}' --frame=…`. */
export const CosmicExplainer: FC<{ id: string; seconds: number }> = ({ id, seconds }) => {
  const frame = useCurrentFrame();
  const Explainer = EXPLAINERS[id];
  return <AbsoluteFill style={{ background: "#000" }}>{Explainer ? <Explainer t={frame / 30} dur={seconds} /> : null}</AbsoluteFill>;
};
export const calculateExplainerMetadata: CalculateMetadataFunction<{ id: string; seconds: number }> = async ({ props }) => ({
  durationInFrames: Math.round(props.seconds * 30),
});
