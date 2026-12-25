import "./oath.css";
import { publicAsset } from "@/lib/public-asset";
import type { OathRole } from "@/game/eternalOath";
import type { CombatEvent } from "@/game/types";

export type OathPose = {
  cue?: CombatEvent["oathCue"];
  hit: boolean;
  warning: boolean;
  survivor: boolean;
  protected: boolean;
  beat: number;
};

export function OathFigure({ role, pose, alive = true }: { role: OathRole; pose?: OathPose; alive?: boolean }) {
  return <div key={pose?.cue || pose?.hit ? pose.beat : "idle"} className="oath-figure" data-role={role} data-cue={pose?.cue}
    data-hit={pose?.hit} data-warning={pose?.warning} data-survivor={pose?.survivor} data-fallen={!alive}>
    <img alt="" draggable={false} className="oath-sprite" src={publicAsset(`/battle/oath-${role}.webp`)} />
    {pose?.cue && <span className="oath-effect" data-cue={pose.cue} aria-hidden="true" />}
  </div>;
}
