import type { Combatant, Profile } from "./types";

export const BODYGUARD = {
  card: "bodyguard", name: "Bodyguard", mana: 50, price: 250, rounds: 4,
  eligibility: "Eligible classes: All classes",
  unlock: "Defeat The Lich and His Champion to unlock Bodyguard for purchase.",
  description: "Protect another fighter for this round and the next three rounds. Receive their direct single-target attacks. Area attacks are unaffected.",
} as const;

export type Guard = { protectorId: string; duration: "encounter" } |
  { protectorId: string; duration: "timed"; throughRound: number };
export type AttackDelivery = "direct" | "area" | "ongoing" | "utility";
export type GuardRedirect = { intended: string; recipient: string; intendedId: string; protectorId: string; potential: number; actual: number; armor: number; barrier: number };

const SIGNATURE_CARDS = { bodyguard: "eternal-oath", stoneguard: "ancient-colossus", "spirit-ward": "ancient-colossus" } as const;
export type SignatureCard = keyof typeof SIGNATURE_CARDS;
export type SignatureAccess = boolean | Pick<Profile, "eliteRecords">;
export function isSignatureCard(kind: string): kind is SignatureCard {
  return Object.hasOwn(SIGNATURE_CARDS, kind);
}

export function signatureAvailable(kind: string, access?: SignatureAccess) {
  return !isSignatureCard(kind) || (typeof access === "boolean"
    ? kind === "bodyguard" && access : signatureUnlocked(access, kind));
}
export function signatureUnlocked(profile: Pick<Profile, "eliteRecords"> | null | undefined, card: keyof typeof SIGNATURE_CARDS) {
  return (profile?.eliteRecords?.[SIGNATURE_CARDS[card]]?.victories ?? 0) > 0;
}

export function activeBodyguard(target: Combatant, units: readonly Combatant[], round: number) {
  const guard = target.guard;
  if (!target.alive || !guard || (guard.duration === "timed" && guard.throughRound < round)) return;
  return units.find((unit) => unit.id === guard.protectorId && unit.alive && unit.side === target.side && unit.id !== target.id
    && !unit.guard && !units.some((other) => other.alive && other.guard?.protectorId === target.id));
}

export function canGuard(protector: Combatant, target: Combatant | undefined, units: readonly Combatant[], round: number): target is Combatant {
  return Boolean(target?.alive && protector.alive && target.side === protector.side && target.id !== protector.id
    && !activeBodyguard(protector, units, round)
    && !units.some((unit) => activeBodyguard(unit, units, round)?.id === target.id));
}

export function establishGuard(protector: Combatant, target: Combatant, units: readonly Combatant[], round: number, duration: Guard["duration"]) {
  if (!canGuard(protector, target, units, round)) return [];
  const released = units.filter((unit) => unit.id !== target.id && unit.guard?.protectorId === protector.id);
  for (const unit of released) delete unit.guard;
  target.guard = duration === "encounter" ? { duration, protectorId: protector.id }
    : { duration, protectorId: protector.id, throughRound: round + BODYGUARD.rounds - 1 };
  return [target, ...released];
}

const DIRECT_CARDS: ReadonlySet<string> = new Set(["melee", "ranged", "backstab", "grappling", "take-blood"]);
export function cardAttackDelivery(card: string): AttackDelivery {
  return DIRECT_CARDS.has(card) ? "direct" : card === "scorching-wave" ? "area" : "utility";
}
