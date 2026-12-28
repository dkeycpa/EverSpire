import type { DamageType, Resistances } from "./damageTypes";
import type { Combatant, Profile } from "./types";

const COLOSSUS_REWARD = "ancient-colossus";

export const ELIXIR = {
  id: "colossus-elixir", name: "Elixir of the Colossus",
  description: "The endurance of ancient stone flows through your veins.",
  resistance: { physical: 0.20, arcane: 0.20 }, rounds: 10, price: 150, icon: "⚗",
} as const;

export const SUPPORT_CARDS = {
  stoneguard: { name: "Stoneguard", description: "May your flesh endure as stone.",
    resistance: { physical: 0.25 }, rounds: 10, mana: 200, price: 250, icon: "⬟" },
  "spirit-ward": { name: "Spirit Ward", description: "Let no dark sorcery breach your spirit.",
    resistance: { arcane: 0.25 }, rounds: 10, mana: 200, price: 250, icon: "✧" },
} as const;

export type SupportCard = keyof typeof SUPPORT_CARDS;
export type ProtectionKind = SupportCard | typeof ELIXIR.id;
export type Protection = { kind: ProtectionKind; sourceId: string; throughRound: number };
export const PROTECTIONS = { ...SUPPORT_CARDS, [ELIXIR.id]: ELIXIR };

export function isSupportCard(kind: string): kind is SupportCard {
  return Object.hasOwn(SUPPORT_CARDS, kind);
}

export function colossusRewardsUnlocked(profile?: Pick<Profile, "eliteRecords"> | null): boolean {
  return (profile?.eliteRecords?.[COLOSSUS_REWARD]?.victories ?? 0) > 0;
}

/** Shared by save normalization and the atomic Elite victory checkpoint. */
export function colossusReward(profile: Pick<Profile, "eliteRecords" | "colossusElixirClaimed" | "colossusElixirs">) {
  const award = colossusRewardsUnlocked(profile) && !profile.colossusElixirClaimed;
  return {
    colossusElixirs: (profile.colossusElixirs ?? 0) + Number(award),
    colossusElixirClaimed: Boolean(profile.colossusElixirClaimed || award),
  };
}

export function activeProtections(unit: Combatant, round: number) {
  return unit.alive ? (unit.protections ?? []).filter(effect => effect.throughRound >= round) : [];
}

export function applyProtection(unit: Combatant, kind: ProtectionKind, sourceId: string, round: number) {
  const active = activeProtections(unit, round);
  const previous = active.find(effect => effect.kind === kind);
  unit.protections = [
    ...active.filter(effect => effect.kind !== kind),
    { kind, sourceId, throughRound: round + PROTECTIONS[kind].rounds - 1 },
  ];
  return previous;
}

/** Attribute marginal prevention in stable card-first, elixir-last order. */
export function protectionMitigation(unit: Combatant, round: number, damage: number, type?: DamageType) {
  if (!type) return { damage, prevention: [] };
  const active = activeProtections(unit, round);
  const prevention = (Object.keys(PROTECTIONS) as ProtectionKind[]).flatMap(kind => {
    const effect = active.find(entry => entry.kind === kind);
    const resistance: Resistances = PROTECTIONS[kind].resistance;
    if (!effect || !resistance[type]) return [];
    const before = damage;
    damage *= 1 - resistance[type];
    return [{ ...effect, prevented: Math.round(before) - Math.round(damage) }];
  });
  return { damage, prevention };
}
