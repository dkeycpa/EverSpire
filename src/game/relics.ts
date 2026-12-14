import { ASCENSION_MAX_LEVEL, ASCENSION_PLAYTEST } from "./ascension";
import type { Combatant, FactionId, Profile } from "./types";

export const RELICS = [
  { id: "shield", faction: "computer", region: "The Spire", name: "Iron Shield", effect: "Base Block", available: true },
  { id: "sword", faction: "bandit", region: "Bandits", name: "Iron Sword", effect: "Base Melee Attack", available: true },
  { id: "claw", faction: "goblin", region: "Goblin Warband", name: "Raptor Claw", effect: "Base Ranged Attack", available: true },
  { id: "blood", faction: "undead", region: "Undead Fortress", name: "Potent Blood", effect: "Passive HP Recovery", available: true },
  { id: "breeze", faction: "pirate", region: "Pirates", name: "Refreshing Breeze", effect: "Passive MP Recovery", available: false },
] as const;

export type FactionRelic = typeof RELICS[number];
export type RelicId = FactionRelic["id"];
export type RelicRanks = Partial<Record<RelicId, number>>;
export const DEALER_COST = 250;
export const RELIC_REVIEW_ID = "ascension-relic-review-v1";
// This fixed requirement list keeps future additions from changing Dealer’s unlock.
export const DEALER_REQUIREMENTS: readonly RelicId[] = ["shield", "sword", "claw", "blood", "breeze"];
const REVIEW_RANKS: RelicRanks = { shield: 10, sword: 7, claw: 4, blood: 2 };
const POINT_FRACTIONS = 200;

export function relicForFaction(faction: FactionId): FactionRelic | undefined {
  return RELICS.find((relic) => relic.available && relic.faction === faction);
}

export function relicRanks(profile: Profile): RelicRanks {
  if (ASCENSION_PLAYTEST) return profile.id === RELIC_REVIEW_ID ? REVIEW_RANKS : {};
  const ranks: RelicRanks = {};
  for (const relic of RELICS) {
    if (!relic.available) continue;
    const rank = profile.ascension?.progress[relic.faction]?.highestCompleted ?? 0;
    if (Number.isInteger(rank) && rank > 0 && rank <= ASCENSION_MAX_LEVEL) ranks[relic.id] = rank;
  }
  return ranks;
}

export function dealerMastered(ranks: RelicRanks): boolean {
  return DEALER_REQUIREMENTS.every((id) => ranks[id] === ASCENSION_MAX_LEVEL);
}

export function dealerOwned(profile: Profile): boolean {
  if (ASCENSION_PLAYTEST) return profile.id === RELIC_REVIEW_ID;
  return profile.dealer?.owned === true || dealerMastered(relicRanks(profile));
}

export function preserveDealerOwnership(profile: Profile): Profile {
  if (ASCENSION_PLAYTEST || profile.dealer?.owned || !dealerMastered(relicRanks(profile))) return profile;
  return { ...profile, dealer: { owned: true, charged: false } };
}

export function relicPercent(rank: number): string {
  return `${rank * 0.5}%`;
}

export function relicBase(base: number, rank = 0): number {
  return base + (base * rank) / POINT_FRACTIONS;
}

export function combatRelicBase(unit: Combatant, relic: RelicId, base: number): number {
  return relicBase(base, unit.relicRanks?.[relic]);
}

// Recovery pays whole points. Only the earned bonus carries forward, in exact
// 1/200-point units, and only in the current battle while recovery is needed.
export function passiveRelicRecovery(unit: Combatant, relic: "blood" | "breeze", base: number): number {
  const rank = unit.relicRanks?.[relic];
  if (!rank || base <= 0) return base;
  const fractions = (unit.relicRecovery?.[relic] ?? 0) + Math.round(base * rank);
  unit.relicRecovery = { ...unit.relicRecovery, [relic]: fractions % POINT_FRACTIONS };
  return base + Math.floor(fractions / POINT_FRACTIONS);
}
