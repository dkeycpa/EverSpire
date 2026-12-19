import { fighterGearStats, TONIC_SHARE } from "./data";
import type { Combatant, Fighter, RunTree } from "./types";

export { TONIC_PRICE, TONIC_SHARE } from "./data";
export type TonicResource = "hp" | "mana";
export const TONIC_NAMES: Record<TonicResource, string> = { hp: "Field Tonic", mana: "Mana Tonic" };

export function expeditionCommitted(tree?: RunTree): boolean {
  return Boolean(tree && (tree.ascensionLevel || tree.currentLevel > 0 || tree.currentNodeId));
}

export function currentMana(fighter: Fighter, maximum = fighterGearStats(fighter).mana): number {
  return Math.max(0, Math.min(fighter.mana ?? maximum, maximum));
}

export function readyExpeditionParty(fighters: Fighter[]): Fighter[] {
  return fighters.map((fighter) => {
    if (fighter.slot == null) return fighter;
    const stats = fighterGearStats(fighter);
    return { ...fighter, hp: stats.hp, mana: stats.mana };
  });
}

export function tonicRecovery(fighter: Fighter, resource: TonicResource) {
  const stats = fighterGearStats(fighter);
  const maximum = stats[resource];
  const current = resource === "hp" ? fighter.hp : currentMana(fighter, maximum);
  const restore = fighter.hp > 0 ? Math.max(0, Math.min(maximum - current, Math.round(maximum * TONIC_SHARE))) : 0;
  return { current, maximum, restore };
}

/** The original rest HP effect is three breaths of Fortitude. Apply its pool fraction to mana. */
export function restRecovery(fighter: Fighter) {
  const stats = fighterGearStats(fighter);
  const recovery = stats.recovery * 3;
  const mana = currentMana(fighter, stats.mana);
  return {
    hp: Math.min(stats.hp, fighter.hp + recovery),
    mana: Math.min(stats.mana, mana + (stats.hp > 0 ? Math.round(stats.mana * recovery / stats.hp) : 0)),
  };
}

export function restExpeditionParty(fighters: Fighter[]): Fighter[] {
  return fighters.map((fighter) => {
    const recovery = restRecovery(fighter);
    return recovery.hp === fighter.hp && recovery.mana === currentMana(fighter) ? fighter : { ...fighter, ...recovery };
  });
}

/** Save already-resolved expenditures without making a fight resumable mid-animation. */
export function checkpointResources(fighters: Fighter[], allies: Combatant[]): Fighter[] {
  const survivors = allies.some((unit) => unit.alive && !unit.raisedFromId);
  return fighters.map((fighter) => {
    const ally = allies.find((unit) => unit.id === fighter.id);
    if (!ally) return fighter;
    const stats = fighterGearStats(fighter);
    return {
      ...fighter,
      hp: survivors ? Math.max(0, Math.min(stats.hp, Math.floor(ally.hp))) : fighter.hp,
      mana: currentMana({ ...fighter, mana: ally.mana }, stats.mana),
    };
  });
}
