import { ASCENSION_RULES } from "./ascensionModifiers";
import type { CardInst, Combatant, CombatEvent } from "./types";

const rule = ASCENSION_RULES.agony;
export type AgonyState = { wielderId: string; remaining: number };

function invocationInterval(random: () => number): number {
  return rule.minAttempts + Math.floor(random() * (rule.maxAttempts - rule.minAttempts + 1));
}

export function designateAgonyWielder(enemies: Combatant[], random = Math.random): AgonyState | undefined {
  const living = enemies.filter((enemy) => enemy.alive);
  const enemy = living[Math.floor(random() * living.length)];
  return enemy ? { wielderId: enemy.id, remaining: invocationInterval(random) } : undefined;
}

export function agonyDamage(maxMelee: number): number {
  return Math.max(0, Math.round(maxMelee * rule.damage));
}

export function countAgonyAttack(
  state: AgonyState | undefined,
  enemy: Combatant,
  emitted: CombatEvent[],
  maxMelee: number,
  random = Math.random,
): { state: AgonyState | undefined; cards?: CardInst[] } {
  if (!state || state.wielderId !== enemy.id || !enemy.alive
    || !emitted.some((event) => event.sourceId === enemy.id && event.targetId
      && (event.kind === "melee" || event.kind === "magic" || event.missed))) return { state };
  if (state.remaining > 1) return { state: { ...state, remaining: state.remaining - 1 } };
  const cards = Array.from({ length: rule.cards }, (): CardInst => ({
    uid: crypto.randomUUID(), kind: "curse-of-agony", rank: 1, no: 0, curseDamage: agonyDamage(maxMelee), enemyOrigin: { enemy: enemy.name, ability: "Curse of Agony" },
  }));
  return { state: { ...state, remaining: invocationInterval(random) }, cards };
}
