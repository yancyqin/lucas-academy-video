// The ten explainers, by id (the timeline names them). Each is a pure function of (t, dur).
import type { FC } from "react";
import type { ExplainerProps } from "../kit";
import { Sunlight } from "./sunlight";
import { LightClock } from "./lightClock";
import { EnergyWall } from "./energyWall";
import { MovingClock } from "./movingClock";
import { TwoClocks } from "./twoClocks";
import { Pinball } from "./pinball";
import { InvisibleInk } from "./invisibleInk";
import { PaperFold } from "./paperFold";
import { Walkway } from "./walkway";
import { TimeArrow } from "./timeArrow";

export const EXPLAINERS: Record<string, FC<ExplainerProps>> = {
  sunlight: Sunlight,
  lightClock: LightClock,
  energyWall: EnergyWall,
  movingClock: MovingClock,
  twoClocks: TwoClocks,
  pinball: Pinball,
  invisibleInk: InvisibleInk,
  paperFold: PaperFold,
  walkway: Walkway,
  timeArrow: TimeArrow,
};
