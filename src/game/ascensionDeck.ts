import { isSignatureCard, signatureAvailable, type SignatureAccess } from "./bodyguard";
import { ascensionModifiers } from "./ascensionModifiers";
import { CARD_KINDS, cardManaCost, cardRankForKind, cardUsableBy, castsWithRanged, characterLevel, fighterGearStats, removalCost } from "./data";
import type { CardInst, CardKind, Fighter } from "./types";

export const ASCENSION_BASE_CARDS = ["melee", "melee", "ranged", "ranged", "block", "block", "mend", "root"] as const;
export const ASCENSION_STORE_CARD_PRICE = 250;
const ATTACK_CARDS: readonly CardKind[] = ["melee", "ranged", "backstab", "take-blood", "scorching-wave", "grappling"];

export type AscensionDeck = { cards: CardInst[]; rank: number; removals: number; nextCard: number; burdenApplied?: true };
export type AscensionStoreOffer = { kind: CardKind; bought: boolean };

export function ascensionCardLevel(fighters: Fighter[]): number {
  return Math.max(1, ...fighters.filter((fighter) => fighter.slot != null).map(characterLevel));
}

export function eligibleAscensionCards(fighters: Fighter[], optional = false, access?: SignatureAccess): CardKind[] {
  return CARD_KINDS.filter((kind) =>
    signatureAvailable(kind, access)
    && (!optional || !ASCENSION_BASE_CARDS.some((base) => base === kind))
    && fighters.some((fighter) => fighter.slot != null && cardUsableBy(kind, fighter.classId)));
}

export function ascensionCardOffers(fighters: Fighter[], count: number, access?: SignatureAccess): CardKind[] {
  const pool = eligibleAscensionCards(fighters, false, access);
  const offered: CardKind[] = [];
  while (pool.length && offered.length < count) {
    offered.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!);
  }
  return offered;
}

export function makeAscensionDeck(fighters: Fighter[], optional: CardKind[] = [], access?: SignatureAccess): AscensionDeck {
  const rank = ascensionCardLevel(fighters);
  const cards = [...ASCENSION_BASE_CARDS, ...optional.filter(kind => !isSignatureCard(kind) || eligibleAscensionCards(fighters, true, access).includes(kind))].map((kind, index) => makeCard(kind, rank, index + 1));
  return { cards, rank, removals: 0, nextCard: cards.length + 1 };
}

function makeCard(kind: CardKind, rank: number, no: number): CardInst {
  return { uid: `ascension-card-${no}`, kind, rank: cardRankForKind(kind, rank), no };
}

export function addAscensionCard(deck: AscensionDeck, kind: CardKind): AscensionDeck {
  return { ...deck, cards: [...deck.cards, makeCard(kind, deck.rank, deck.nextCard)], nextCard: deck.nextCard + 1 };
}

export function canRemoveAscensionCard(deck: AscensionDeck, uid: string, fighters: Fighter[]): boolean {
  if (!deck.cards.some((card) => card.uid === uid)) return false;
  return fighters.filter((fighter) => fighter.slot != null).some((fighter) => {
    const stats = fighterGearStats(fighter);
    return deck.cards.some((card) => {
      if (card.uid === uid || !ATTACK_CARDS.includes(card.kind) || !cardUsableBy(card.kind, fighter.classId)
        || (cardManaCost(card.kind, deck.rank) ?? 0) > stats.mana) return false;
      const usesWisdom = card.kind === "take-blood" || card.kind === "scorching-wave"
        || (card.kind === "ranged" && castsWithRanged(fighter.classId));
      return (usesWisdom ? stats.cast : stats.melee) > 0;
    });
  });
}

function hasAttack(cards: CardInst[], fighters: Fighter[]): boolean {
  const eligible = eligibleAscensionCards(fighters);
  return cards.some((card) => ATTACK_CARDS.includes(card.kind) && eligible.includes(card.kind));
}

export function ascensionRemovalCost(deck: AscensionDeck): number {
  return removalCost(deck.removals);
}

export function applyBurden(deck: AscensionDeck, ascensionLevel: number): AscensionDeck {
  const count = ascensionModifiers(ascensionLevel).debris;
  if (!count || deck.burdenApplied) return deck;
  const cards = Array.from({ length: count }, (_, i) => makeCard("debris", 1, deck.nextCard + i));
  return { ...deck, burdenApplied: true, cards: [...deck.cards, ...cards], nextCard: deck.nextCard + count };
}

export function normalizeAscensionDeck(value: unknown, fighters: Fighter[], ascensionLevel: number, access?: SignatureAccess): AscensionDeck {
  const fallback = () => applyBurden(makeAscensionDeck(fighters), ascensionLevel);
  if (!value || typeof value !== "object") return fallback();
  const raw = value as Partial<AscensionDeck>;
  const rank = typeof raw.rank === "number" && Number.isSafeInteger(raw.rank) && raw.rank > 0 ? raw.rank : ascensionCardLevel(fighters);
  const used = new Set<number>();
  const cards = Array.isArray(raw.cards) ? raw.cards.flatMap((card) => {
    if (card && !signatureAvailable(card.kind, access)) return [];
    if (!card || !(CARD_KINDS.includes(card.kind) || (card.kind === "debris" && ascensionModifiers(ascensionLevel).debris)) || !Number.isSafeInteger(card.no) || card.no < 1 || used.has(card.no)) return [];
    used.add(card.no);
    return [{ ...makeCard(card.kind, rank, card.no), uid: typeof card.uid === "string" ? card.uid : `ascension-card-${card.no}` }];
  }) : [];
  if (!hasAttack(cards, fighters)) return fallback();
  const removals = typeof raw.removals === "number" && Number.isSafeInteger(raw.removals) && raw.removals > 0 ? raw.removals : 0;
  const nextCard = typeof raw.nextCard === "number" && Number.isSafeInteger(raw.nextCard) ? raw.nextCard : 1;
  return applyBurden({ cards, rank, removals, nextCard: Math.max(nextCard, ...cards.map((card) => card.no + 1)), burdenApplied: raw.burdenApplied === true ? true : undefined }, ascensionLevel);
}
