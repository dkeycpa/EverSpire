import { isCaster, isHealer } from "./data";
import type { ClassId } from "./types";

export type DamageType = "physical" | "arcane";
export type Resistances = Partial<Record<DamageType, number>>;

/** A shot's damage identity depends on the attack in use, not its range or cost. */
export function rangedDamageType(classId: ClassId | null, wind: boolean): DamageType {
  return wind || isCaster(classId) || isHealer(classId) ? "arcane" : "physical";
}

export function damageAfterResistance(amount: number, type: DamageType | undefined, ...effects: (Resistances | undefined)[]) {
  if (!type) return amount;
  const strongest = Math.min(1, Math.max(0, ...effects.map(effect => effect?.[type] ?? 0)));
  return amount * (1 - strongest);
}
