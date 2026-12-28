import type { CardKind, Combatant, CombatEvent, CombatUpdate } from "./types";
import type { OutcomeTier } from "./combatOutcomes";

export type Measurement = {
  key: "damage" | "heal" | "mana" | "spent" | "roll" | "blood" | "protectionLost";
  amount: number;
  potential?: number;
  damageType?: import("./damageTypes").DamageType;
  resisted?: number;
  protection?: (import("./sustainedSupport").Protection & { prevented: number })[];
  protectionKind?: import("./sustainedSupport").ProtectionKind;
  afterResistance?: number;
  defenseState?: string;
  armor?: number;
  barrier?: number;
  debuff?: number;
  overkill?: number;
  source?: string;
  category?: "passive" | "recurring" | "direct" | "consumable";
  card?: CardKind;
  rank?: number;
  tier?: OutcomeTier;
  chance?: number;
  extra?: number;
  healingRoll?: boolean;
  adjustment?: boolean;
};

// Transient observations follow resolver object identity and never enter saves,
// combat event playback, or randomness.
const pending = new WeakMap<Combatant, Measurement[]>();
const snapshots = new WeakMap<CombatUpdate, Measurement[]>();
export const cardActions = new WeakMap<CombatEvent, { fighter: string; card: CardKind; rank: number; used: boolean }>();
export function measure(unit: Combatant, measurement: Measurement) {
  const list = pending.get(unit);
  if (list) list.push(measurement);
  else pending.set(unit, [measurement]);
}
export function remainingMeasurements(unit: Combatant) {
  return pending.get(unit) ?? [];
}
export function observeSnapshot(unit: Combatant, update: CombatUpdate) {
  const list = pending.get(unit);
  if (list) {
    snapshots.set(update, list);
    pending.delete(unit);
  }
  return update;
}
export function flushMeasurements(unit: Combatant, update?: CombatUpdate) {
  const list = pending.get(unit);
  if (!list || !update) return;
  snapshots.set(update, [...(snapshots.get(update) ?? []), ...list]);
  pending.delete(unit);
}
export function measurements(update: CombatUpdate) {
  return snapshots.get(update) ?? [];
}
