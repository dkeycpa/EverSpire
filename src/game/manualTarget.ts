import { canWard, isCaster, isHealer, isTankClass } from "./data";
import type { CardKind, Combatant } from "./types";

export function manualTarget(kind: CardKind, actor: Combatant): "aim" | "ward" | "gift" | undefined {
  if (kind === "ranged" || kind === "take-blood" || kind === "enfeeble" || kind === "root"
    || kind === "grappling" && isTankClass(actor.classId)) return "aim";
  if (kind === "block" && canWard(actor.classId)) return "ward";
  if (kind === "bodyguard" || kind === "give-blood" || kind === "resurrect"
    || kind === "mend" && isHealer(actor.classId) || kind === "old-toby" && isCaster(actor.classId)) return "gift";
}

type AssignedHand = {
  hand: { uid: string; kind: CardKind }[];
  allies: Combatant[];
  assignments: Record<string, string>;
  aims?: Record<string, string>;
  gifts?: Record<string, string>;
  wards?: Record<string, string>;
};

export function incompleteAssignment(battle: AssignedHand) {
  return battle.allies.find(actor => {
    const card = battle.hand.find(entry => entry.uid === battle.assignments[actor.id]);
    if (!card) return false;
    const kind = manualTarget(card.kind, actor);
    if (kind === "aim") {
      const target = battle.aims?.[actor.id];
      return !target || target === "auto" || target === "closest";
    }
    if (kind === "ward") return !battle.wards?.[actor.id];
    if (kind === "gift") return !battle.gifts?.[actor.id];
    return false;
  });
}
