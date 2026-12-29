import { isSupportCard, SUPPORT_CARDS } from "./sustainedSupport";
import { BODYGUARD } from "./bodyguard";
import { FIGHTER_BALANCE, NON_FIGHTER_RECOVERY_DIVISOR } from "./fighterBalance";
import { ordinaryBounds } from "./combatOutcomes";
import { ascensionModifiers, scaleCombatValue } from "./ascensionModifiers";
import { combatRelicBase } from "./relics";
import { banditCatalog, banditStrengthPercent, makeBanditEncounter } from "./bandits";
import { goblinCatalog, goblinShotgunDamage, goblinStrengthPercent, GOBLIN_CAPTAIN_BACKUP_CHANCE, GOBLIN_INFECTION_DAMAGE, GOBLIN_NON_TANK_CHANCE, GOBLIN_SACRIFICE_HEAL, GOBLIN_SPECIAL_CHANCE, makeGoblinEncounter } from "./goblins";
import { undeadCatalog, undeadStrengthPercent, makeUndeadEncounter } from "./undead";
import { gearAdjustedPoints, gearArmor, gearDamage } from "./items";
import type {
  Attribute,
  Backpack,
  BanditAbility,
  BanditPlay,
  CardInst,
  CardKind,
  ClassId,
  Combatant,
  FactionId,
  Fighter,
  GoblinId,
  Points,
  PotionId,
} from "./types";
import { ATTRIBUTES, CLASS_IDS } from "./types";

export const DRAW_COUNT = 5;
export const PARTY_SIZE = 4;
export const ROOMS_PER_LEVEL = 5;
export const STARTING_POINTS = FIGHTER_BALANCE.startingPoints;
/** Experience required to reach a character level, earned while on the level before it. Level 1 is the start. */
export const CHARACTER_LEVELS: { level: number; xp: number | null; points: number }[] = [
  { level: 1, xp: null, points: STARTING_POINTS },
  { level: 2, xp: 500, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 3, xp: 700, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 4, xp: 900, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 5, xp: 1100, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 6, xp: 1400, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 7, xp: 1700, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 8, xp: 2100, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 9, xp: 2600, points: FIGHTER_BALANCE.pointsPerLevel },
  { level: 10, xp: 3200, points: FIGHTER_BALANCE.pointsPerLevel },
];

/** Faction tiers used to compare character level when awarding victory experience. */
export const FACTION_LEVEL: Record<FactionId, number> = { computer: 1, bandit: 2, goblin: 3, undead: 4 };

/** Experience each fighter in the room earns for a victory, before the level comparison. */
export const VICTORY_XP: Record<FactionId, number> = { computer: 75, bandit: 125, goblin: 125, undead: 175 };

/** Experience that must be earned on this character level to reach the next. Null at the top. */
export function xpRequired(level: number): number | null {
  const next = CHARACTER_LEVELS.find((row) => row.level === Math.floor(level) + 1);
  return next?.xp ?? null;
}

export function pointsOnLevel(level: number): number {
  return CHARACTER_LEVELS.find((row) => row.level === level)?.points ?? 0;
}

/**
 * How much of a faction victory this character keeps.
 * At or below the faction level, the full amount. One level above, half. Two or more above, nothing.
 */
export function experienceAward(level: number, factionLevel: number, full: number): number {
  const gap = Math.floor(level) - Math.floor(factionLevel);
  if (gap >= 2) return 0;
  if (gap === 1) return Math.round(full * 0.5);
  return Math.max(0, Math.round(full));
}
export const MANA_COST = {
  bodyguard: BODYGUARD.mana,
  stoneguard: SUPPORT_CARDS.stoneguard.mana,
  "spirit-ward": SUPPORT_CARDS["spirit-ward"].mana,
  ranged: 50,
  mend: 50,
  taunt: 50,
  "give-blood": 50,
  "take-blood": 100,
  resurrect: 100,
  backstab: 100,
  "piercing-wind": 100,
  "old-toby": 0,
  "scorching-wave": 100,
} as const;
export const TONIC_PRICE = 18;
export const TONIC_SHARE = 0.30;
export const WIND_REGEN_MULT = 3;
export const OLD_TOBY_REGEN_MULT = 3;
const OLD_TOBY_FOLLOWUP_TURNS = 3;
export const WIND_DAMAGE_BONUS = 0.50;
export const WIND_FOLLOWUP_TURNS = 3;
export const GIVE_BLOOD_BASE = 100;
export const CARD_EFFECT_GROWTH = FIGHTER_BALANCE.cardEffectGrowthPercent / 100;
export const CARD_MANA_GROWTH = FIGHTER_BALANCE.cardManaGrowthPercent / 100;
export const CARD_RANK_RULE = `Each additional rank adds ${FIGHTER_BALANCE.cardEffectGrowthPercent}% of the original effect and ${FIGHTER_BALANCE.cardManaGrowthPercent}% of the original mana cost.`;
export const UPGRADE_COST = 100;
export const POINT_COST = 100;
/** Cost of the nth purchased class point, rounded to whole credits. */
export function pointCost(purchaseNumber: number): number {
  const n = Math.max(1, Math.floor(purchaseNumber));
  return Math.round(POINT_COST * Math.pow(1.04, n - 1));
}
export function canUpgradeCard(kind: CardKind): boolean {
  return !isSupportCard(kind) && !["bodyguard", "enfeeble", "root", "resurrect", "piercing-wind", "old-toby", "fear"].includes(kind) && isPlayableCard(kind);
}

/** Upgrade cost is 100 for rank 1 → 2, then rises by 25 for each rank already held. */
export function upgradeCost(rank: number): number {
  return UPGRADE_COST + 25 * Math.max(0, Math.floor(rank) - 1);
}
/** Rank 1 is the printed card. Each rank above that adds a fixed share of the base effect. */
function rankPercent(rank: number, growth: number): number {
  return 100 + growth * (Math.max(1, Math.floor(rank)) - 1);
}

export function effectFactor(rank: number): number {
  return rankPercent(rank, FIGHTER_BALANCE.cardEffectGrowthPercent) / 100;
}

/** Each rank above 1 adds a fixed share of the base mana cost. */
export function manaFactor(rank: number): number {
  return rankPercent(rank, FIGHTER_BALANCE.cardManaGrowthPercent) / 100;
}

export function cardRank(card: { rank?: number } | undefined): number {
  const rank = Math.floor(card?.rank ?? 1);
  return rank >= 1 ? rank : 1;
}

export function cardRankForKind(kind: CardKind, rank: number): number {
  return canUpgradeCard(kind) ? cardRank({ rank }) : 1;
}

export function combatCardRank(card: Pick<CardInst, "rank" | "kind">, fighterLevel: number, ascensionRank?: number): number {
  return cardRankForKind(card.kind, ascensionRank ?? effectiveRank(cardRank(card), fighterLevel));
}

/** A fighter only receives the lower of the card's rank and their own level. */
export function effectiveRank(cardLevel: number, fighterLevel: number): number {
  const card = Math.max(1, Math.floor(cardLevel));
  const fighter = Math.max(1, Math.floor(fighterLevel) || 1);
  return Math.min(card, fighter);
}

export function scaledEffect(base: number, rank: number): number {
  return Math.round(base * rankPercent(rank, FIGHTER_BALANCE.cardEffectGrowthPercent) / 100);
}

export function scaledMana(base: number, rank: number): number {
  return Math.max(0, Math.round(base * rankPercent(rank, FIGHTER_BALANCE.cardManaGrowthPercent) / 100));
}

const CARD_CLASSES: Partial<Record<CardKind, readonly ClassId[]>> = {
  stoneguard: ["cleric", "shamon"],
  "spirit-ward": ["cleric", "shamon"],
  "give-blood": ["necromancer"],
  "take-blood": ["necromancer"],
  resurrect: ["cleric", "shamon", "necromancer"],
  grappling: ["warrior", "paladin"],
  enfeeble: ["shamon"],
  root: ["wizard", "necromancer", "cleric", "shamon"],
  backstab: ["rogue"],
  "piercing-wind": ["ranger"],
  "scorching-wave": ["wizard"],
};

export function cardOnly(kind: CardKind): string | null {
  const classes = CARD_CLASSES[kind];
  if (!classes) return null;
  if (kind === "root") return "Caster or Healer";
  const names = classes.map((classId) => CLASSES[classId].name);
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return names.join(" or ");
  return `${names.slice(0, -1).join(", ")}, or ${names.at(-1)}`;
}

export function isPlayableCard(kind: CardKind): boolean {
  return kind !== "debris" && kind !== "curse-of-agony";
}

export function cardUsableBy(kind: CardKind, classId: ClassId): boolean {
  return isPlayableCard(kind) && kind !== "fear" && (CARD_CLASSES[kind]?.includes(classId) ?? true);
}

export function cardManaCost(kind: CardKind, rank = 1): number | null {
  if (!(kind in MANA_COST)) return null;
  return scaledMana(MANA_COST[kind as keyof typeof MANA_COST], cardRankForKind(kind, rank));
}

export const ATTR_LABEL: Record<Attribute, string> = {
  stamina: "Stamina",
  fortitude: "Fortitude",
  strength: "Strength",
  dexterity: "Dexterity",
  agility: "Agility",
  wisdom: "Wisdom",
  focus: "Focus",
  charisma: "Charisma",
  intelligence: "Intelligence",
};

export const ATTR_SHORT: Record<Attribute, string> = {
  stamina: "Sta",
  fortitude: "Fort",
  strength: "Str",
  dexterity: "Dex",
  agility: "Agi",
  wisdom: "Wis",
  focus: "Fo",
  charisma: "Cha",
  intelligence: "Int",
};

export const ATTR_ABOUT: Record<Attribute, string> = {
  stamina: "Physical life. Contributes to the hit point pool.",
  fortitude: "Physical endurance. Rate of HP recovery.",
  strength: "Physical power. Primarily increases melee weapon damage.",
  dexterity: "Improves free melee consistency and exceptional odds for eligible hits and heals.",
  agility: "Quickness and nimbleness. Improves defense in combat.",
  wisdom: "Willpower and faith. Helps with the effectiveness of ranged attacks.",
  focus: "Mental endurance. Improves passive mana recovery and the active recovery from Old Toby and Piercing Wind.",
  charisma: "Personal charm and presence. Improves healing and influence.",
  intelligence: "Intellect and knowledge. Main contributor to the mana pool.",
};

export const STAT_LABEL: Record<Attribute, string> = {
  stamina: "Hit points",
  fortitude: "HP recovery",
  strength: "Melee damage",
  dexterity: "Consistency and exceptional odds",
  agility: "Melee defense",
  wisdom: "Range / Special",
  focus: "Mana recovery",
  charisma: "Healing, influence",
  intelligence: "Mana points",
};

type ClassDef = {
  id: ClassId;
  name: string;
  defaultName: string;
  role: string;
  blurb: string;
  special: string;
  /** Attributes marked as this class's special proficiency. */
  signature: Attribute[];
  mult: Record<Attribute, number>;
};

export const CLASSES: Record<ClassId, ClassDef> = {
  warrior: {
    id: "warrior",
    name: "Warrior",
    defaultName: "Bram",
    role: "Tank",
    blurb: "The wall. A meat shield.",
    special: "Meat shield.",
    signature: ["stamina", "strength"],
    mult: { stamina: 70, fortitude: 2, strength: 8, dexterity: 6, agility: 5, wisdom: 4, focus: 2, charisma: 0, intelligence: 45 },
  },
  paladin: {
    id: "paladin",
    name: "Paladin",
    defaultName: "Isolde",
    role: "Tank",
    blurb: "Blocks come with a bonus heal to himself, based on Charisma.",
    special: "A block or a melee strike also heals him, using Charisma.",
    signature: ["stamina", "agility", "charisma"],
    mult: { stamina: 60, fortitude: 2, strength: 6, dexterity: 6, agility: 6, wisdom: 5, focus: 2, charisma: 10, intelligence: 45 },
  },
  rogue: {
    id: "rogue",
    name: "Rogue",
    defaultName: "Vesper",
    role: "Melee",
    blurb: "The sharpest melee. Steals credits when a strike draws blood.",
    special: "Steals credits when a strike draws blood, equal to 20% of Agility.",
    signature: ["strength", "intelligence"],
    mult: { stamina: 55, fortitude: 2, strength: 9, dexterity: 6, agility: 4, wisdom: 4, focus: 2, charisma: 0, intelligence: 60 },
  },
  ranger: {
    id: "ranger",
    name: "Ranger",
    defaultName: "Kael",
    role: "Melee",
    blurb: "A ranged shot seeks the foe with the fewest hit points, unless you aim it.",
    special: "Ranged attacks hit the enemy with the lowest hit points, unless you aim them.",
    signature: ["strength", "intelligence", "wisdom"],
    mult: { stamina: 55, fortitude: 2, strength: 7, dexterity: 6, agility: 3, wisdom: 7, focus: 2, charisma: 0, intelligence: 60 },
  },
  wizard: {
    id: "wizard",
    name: "Wizard",
    defaultName: "Ortho",
    role: "Caster",
    blurb: "The deepest cast. A ranged shot seeks the foe with the most hit points, unless you aim it.",
    special: "Ranged attacks hit the enemy with the highest hit points, unless you aim them.",
    signature: ["intelligence", "wisdom"],
    mult: { stamina: 45, fortitude: 2, strength: 4, dexterity: 6, agility: 5, wisdom: 8, focus: 2, charisma: 0, intelligence: 70 },
  },
  necromancer: {
    id: "necromancer",
    name: "Necromancer",
    defaultName: "Nyx",
    role: "Caster",
    blurb: "Skilled in the arcane knowledge of blood transfer.",
    special: "Give Blood and Take Blood move life. Range damage does not knit an ally.",
    signature: ["stamina", "wisdom"],
    mult: { stamina: 60, fortitude: 2, strength: 6, dexterity: 6, agility: 4, wisdom: 7, focus: 2, charisma: 0, intelligence: 55 },
  },
  cleric: {
    id: "cleric",
    name: "Cleric",
    defaultName: "Anwen",
    role: "Healer",
    blurb: "Block and heal can be given. Heals tick more than once.",
    special: "Mend heals its target now and again at reduced strength at the start of the next three turns. Block can be directed to another fighter.",
    signature: ["agility", "charisma"],
    mult: { stamina: 45, fortitude: 2, strength: 4, dexterity: 6, agility: 8, wisdom: 5, focus: 2, charisma: 20, intelligence: 50 },
  },
  shamon: {
    id: "shamon",
    name: "Shaman",
    defaultName: "Tumo",
    role: "Healer",
    blurb: "Block and heal can be given. Heals tick more than once.",
    special: "Mend heals its target now and again at reduced strength at the start of the next three turns. Block can be directed to another fighter.",
    signature: ["agility", "charisma"],
    mult: { stamina: 45, fortitude: 2, strength: 5, dexterity: 6, agility: 6, wisdom: 6, focus: 2, charisma: 15, intelligence: 55 },
  },
};

export const CLASS_LIST = CLASS_IDS.map((id) => CLASSES[id]);

export type Stats = {
  hp: number;
  mana: number;
  recovery: number;
  manaRegen: number;
  heal: number;
  melee: number;
  dexterity: number;
  block: number;
  cast: number;
};

export function emptyPoints(): Points {
  return { stamina: 0, fortitude: 0, strength: 0, dexterity: 0, agility: 0, wisdom: 0, focus: 0, charisma: 0, intelligence: 0 };
}

export function characterLevel(fighter: { level?: number }): number {
  const level = Math.floor(fighter.level ?? 1);
  return level >= 1 ? level : 1;
}

export function sumPoints(points: Points): number {
  return ATTRIBUTES.reduce((sum, attr) => sum + (points[attr] ?? 0), 0);
}

/** (character level + class points) × class proficiency. A dash is 0. */
export function gameValue(level: number, classPoints: number, factor: number): number {
  if (factor <= 0) return 0;
  const safeLevel = Math.max(1, Math.floor(level));
  const points = Math.max(0, Math.floor(classPoints));
  return (safeLevel + points) * factor;
}

/** Mana = [(level + Int points) + Wis points / 2 + Cha points / 2] × Intelligence proficiency. */
export function manaValue(level: number, points: Points, intFactor: number): number {
  if (intFactor <= 0) return 0;
  const safeLevel = Math.max(1, Math.floor(level));
  const intPoints = Math.max(0, Math.floor(points.intelligence ?? 0));
  const wisPoints = Math.max(0, Math.floor(points.wisdom ?? 0));
  const chaPoints = Math.max(0, Math.floor(points.charisma ?? 0));
  return Math.round((safeLevel + intPoints + wisPoints / 2 + chaPoints / 2) * intFactor);
}

export function fighterStats(classId: ClassId, level: number, points: Points): Stats {
  const mult = CLASSES[classId].mult;
  return {
    hp: gameValue(level, points.stamina, mult.stamina),
    mana: manaValue(level, points, mult.intelligence),
    recovery: gameValue(level, points.fortitude, mult.fortitude),
    manaRegen: gameValue(level, points.focus, mult.focus),
    heal: gameValue(level, points.charisma, mult.charisma),
    melee: gameValue(level, points.strength, mult.strength),
    dexterity: gameValue(level, points.dexterity, mult.dexterity),
    block: gameValue(level, points.agility, mult.agility),
    cast: gameValue(level, points.wisdom, mult.wisdom),
  };
}

export function fighterGearStats(fighter: Fighter): Stats {
  const stats = fighterStats(fighter.classId, characterLevel(fighter), gearAdjustedPoints(fighter.points, fighter));
  const casts = castsWithRanged(fighter.classId);
  return {
    ...stats,
    melee: stats.melee + gearDamage(fighter, "melee") + (casts ? 0 : gearDamage(fighter, "ranged")),
    cast: stats.cast + (casts ? gearDamage(fighter, "ranged") : 0),
  };
}

export function formulaText(level: number, classPoints: number, factor: number): string {
  const value = gameValue(level, classPoints, factor);
  if (factor <= 0) return `(${level} + ${classPoints}) × 0 = 0`;
  return `(${level} + ${classPoints}) × ${factor} = ${value}`;
}

export function manaFormula(level: number, points: Points, intFactor: number): string {
  const safeLevel = Math.max(1, Math.floor(level));
  const intPoints = Math.max(0, Math.floor(points.intelligence ?? 0));
  const wisPoints = Math.max(0, Math.floor(points.wisdom ?? 0));
  const chaPoints = Math.max(0, Math.floor(points.charisma ?? 0));
  const value = manaValue(level, points, intFactor);
  return `[(${safeLevel} + ${intPoints}) + (${wisPoints} / 2) + (${chaPoints} / 2)] × ${intFactor} = ${value}`;
}

/** Suggested starting allocations for the current twenty-point budget. */
export const SUGGESTED_ALLOCATIONS: Record<ClassId, Points> = {
  warrior: { stamina: 6, fortitude: 2, strength: 5, dexterity: 2, agility: 5, wisdom: 0, focus: 0, charisma: 0, intelligence: 0 },
  paladin: { stamina: 5, fortitude: 2, strength: 4, dexterity: 0, agility: 5, wisdom: 0, focus: 0, charisma: 4, intelligence: 0 },
  rogue: { stamina: 4, fortitude: 1, strength: 7, dexterity: 4, agility: 0, wisdom: 0, focus: 1, charisma: 0, intelligence: 3 },
  ranger: { stamina: 4, fortitude: 1, strength: 3, dexterity: 0, agility: 0, wisdom: 7, focus: 4, charisma: 0, intelligence: 1 },
  wizard: { stamina: 4, fortitude: 1, strength: 0, dexterity: 0, agility: 0, wisdom: 9, focus: 3, charisma: 0, intelligence: 3 },
  necromancer: { stamina: 6, fortitude: 2, strength: 0, dexterity: 0, agility: 0, wisdom: 7, focus: 2, charisma: 0, intelligence: 3 },
  cleric: { stamina: 4, fortitude: 2, strength: 0, dexterity: 0, agility: 4, wisdom: 0, focus: 2, charisma: 7, intelligence: 1 },
  shamon: { stamina: 4, fortitude: 2, strength: 0, dexterity: 0, agility: 4, wisdom: 3, focus: 2, charisma: 5, intelligence: 0 },
};

export function suggestedAllocation(classId: ClassId): Points {
  return { ...SUGGESTED_ALLOCATIONS[classId] };
}

export function suggest(classId: ClassId, budget: number): Points {
  const points = emptyPoints();
  if (budget <= 0) return points;
  const mult = CLASSES[classId].mult;
  const ranked = ATTRIBUTES.filter((attr) => mult[attr] > 0).sort((a, b) => {
    const diff = mult[b] - mult[a];
    if (diff !== 0) return diff;
    return ATTRIBUTES.indexOf(a) - ATTRIBUTES.indexOf(b);
  });
  if (ranked.length === 0) return points;
  const best = mult[ranked[0]!] ?? 0;
  let pool = ranked.filter((attr) => mult[attr] === best);
  if (pool.length < 2) {
    const second = ranked.find((attr) => mult[attr] < best);
    const floor = second ? mult[second] : best;
    pool = ranked.filter((attr) => mult[attr] >= floor).slice(0, 4);
  }
  const weight = pool.reduce((sum, attr) => sum + mult[attr], 0);
  const raw = pool.map((attr) => ({ attr, exact: (budget * mult[attr]) / weight }));
  let used = 0;
  for (const row of raw) {
    const whole = Math.floor(row.exact);
    points[row.attr] = whole;
    used += whole;
  }
  let remaining = budget - used;
  const order = [...raw].sort((a, b) => {
    const frac = b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact));
    if (Math.abs(frac) > 1e-9) return frac;
    return ATTRIBUTES.indexOf(a.attr) - ATTRIBUTES.indexOf(b.attr);
  });
  let index = 0;
  while (remaining > 0 && order.length > 0) {
    const attr = order[index % order.length]!.attr;
    points[attr] += 1;
    remaining -= 1;
    index += 1;
  }
  return points;
}

export function fearAdjusted(unit: Combatant, power: number): number {
  return unit.fearCardUid ? Math.round(power * 0.85) : power;
}

export const CARD_INFO: Record<CardKind, { name: string; rule: string }> = {
  stoneguard: { name: "Stoneguard", rule: "May your flesh endure as stone. Grants a living ally 25% physical resistance for ten rounds." },
  "spirit-ward": { name: "Spirit Ward", rule: "Let no dark sorcery breach your spirit. Grants a living ally 25% arcane resistance for ten rounds." },
  bodyguard: { name: BODYGUARD.name, rule: BODYGUARD.description },
  "curse-of-agony": { name: "Curse of Agony", rule: "Damages a random living fighter when drawn. Unplayable. Exhausts when discarded." },
  debris: { name: "Debris", rule: "Unplayable. Takes a hand slot and cycles into discard." },
  fear: { name: "Fear", rule: "Face your fear. Fear reduces damage and block by 15%. Only the afflicted fighter can play this card to clear Fear and move it to Exhausted." },
  melee: {
    name: "Melee Attack",
    rule: "No mana. Strength sets melee power, and Dexterity improves the damage floor and exceptional odds. A Paladin also mends himself using Charisma.",
  },
  ranged: {
    name: "Ranged Attack",
    rule: "Uses Wisdom and spends 50 mana. A fighter with no Wisdom uses Strength, as a bow or thrown blade, and still spends 50 mana. Tanks and melee classes hit the weakest foe. Casters and healers hit the foe with the most hit points. Any fighter may instead aim at the closest foe, or at one foe you choose.",
  },
  block: {
    name: "Block",
    rule: "Barrier from Agility. It lasts until the end of the turn, then half of what is left, rounded down, carries to the next turn. Barriers stack. A Cleric or Shaman may direct Block to any living fighter, including themself; it starts on the fighter nearest the gap. A Paladin also mends himself.",
  },
  mend: {
    name: "Mend",
    rule: `A Cleric or Shaman may aim it at any living fighter, including themself; it starts on the fighter nearest the enemy. Other classes mend the most wounded ally. Uses Charisma and spends 50 mana. A healer's Mend restores ${FIGHTER_BALANCE.mendRecurringMultiplier * 100}% of the ordinary heal at the start of each of the next three turns. If that fighter falls, the remaining ticks are lost. Playing Mend removes 10 Rot per effective card level.`,
  },
  taunt: {
    name: "Taunt",
    rule: "Spends 50 mana. Barrier as Block, on you or a ward, and that barrier follows Block's carry. Any barrier you receive this turn, from this card or from a healer, is 10% stronger. Foes who would strike the closest fighter strike you instead. If several taunt, the one nearest the gap is struck. An attack that does not seek the closest fighter, such as a thrown knife, ignores Taunt.",
  },
  "give-blood": {
    name: "Give Blood",
    rule: `Necromancer only. Spends 50 mana at Rank 1. Offers ${GIVE_BLOOD_BASE} HP at Rank 1, plus ${GIVE_BLOOD_BASE * CARD_EFFECT_GROWTH} per additional effective rank. A chosen ally receives twice the HP paid before healing modifiers. The caster keeps at least 1 HP and spends no HP if the ally is already whole.`,
  },
  "take-blood": {
    name: "Take Blood",
    rule: "Necromancer only. Spends 100 mana. A ranged attack. For each hit point the foe loses, the Necromancer regains two. A barrier that catches the blow is not taken.",
  },
  resurrect: {
    name: "Resurrect",
    rule: "Cleric or Shaman: spends 100 mana to return a chosen fallen ally at half health, stunned and sheltered from single-target attacks this turn. Necromancer: spends 100 mana and gives a fallen, non-boss enemy corpse twice as many hit points as blood spent, without dropping below 10% health. The risen corpse joins in an open slot 5–7, attacks its former faction, cannot call backup, and crumbles to dust when the fight ends. Fixed at Rank 1.",
  },
  backstab: {
    name: "Backstab",
    rule: "Rogue only. Spends 100 mana for a melee strike with twice the starting hit. Dexterity can add an exceptional result.",
  },
  "piercing-wind": {
    name: "Piercing Wind",
    rule: "Ranger only. Spends 100 mana. Restores 3× underlying mana recovery now and at the start of the next three turns. Mana Drought and Attrition don’t reduce these active ticks. Ranged attacks deal 50% more damage while the wind lasts. Fixed at Rank 1.",
  },
  "old-toby": {
    name: "Old Toby",
    rule: `Costs no mana. Restores ${OLD_TOBY_REGEN_MULT}× the user’s underlying mana recovery. A Wizard or Necromancer can target an ally and provides ${OLD_TOBY_FOLLOWUP_TURNS} additional installments at the start of the following turns, each restoring ${FIGHTER_BALANCE.oldTobyRecurringMultiplier * 100}% of the immediate amount. Fixed at Rank 1.`,
  },
  "scorching-wave": {
    name: "Scorching Wave",
    rule: "Wizard only. Spends 100 mana. The nearest foe takes 110% of a normal ranged attack. Each foe beyond takes 50%.",
  },
  grappling: {
    name: "Grappling",
    rule: "Warrior or Paladin only. Hits a chosen foe for half a normal melee attack and stuns it for one turn. Pulls it to slot 1, pushing every living foe ahead of it back one slot. Bosses take the damage and stun but cannot be pulled.",
  },
  enfeeble: {
    name: "Enfeeble",
    rule: "Shaman only. Weaken a chosen enemy, reducing the damage of its attacks by 25% for four turns.",
  },
  root: {
    name: "Root",
    rule: "Caster or Healer only. Entangles a chosen enemy for the current turn, preventing melee attacks and movement. It can still make ranged attacks.",
  },
};

export const CARD_KINDS: CardKind[] = ["stoneguard", "spirit-ward", "bodyguard", "melee", "ranged", "block", "mend", "taunt", "give-blood", "take-blood", "resurrect", "backstab", "piercing-wind", "old-toby", "scorching-wave", "grappling", "enfeeble", "root"];

export function startingDeck(): CardInst[] {
  const kinds: CardKind[] = ["melee", "melee", "melee", "ranged", "ranged", "ranged", "block", "block", "block", "block"];
  return kinds.map((kind, index) => ({ uid: crypto.randomUUID(), kind, rank: 1, no: index + 1 }));
}

export function castsWithRanged(classId: ClassId | null): boolean {
  return classId != null && CLASSES[classId].mult.wisdom > 0;
}

export function huntsWeakest(classId: ClassId | null): boolean {
  if (!classId) return false;
  const role = CLASSES[classId].role;
  return role === "Tank" || role === "Melee";
}

export function huntsStrongest(classId: ClassId | null): boolean {
  if (!classId) return false;
  const role = CLASSES[classId].role;
  return role === "Caster" || role === "Healer";
}

export function canAim(classId: ClassId | null): boolean {
  return classId != null;
}

/** The foe a ranged shot or Sleep will strike, using the same rules as the fight. */
export function aimedFoe(classId: ClassId | null, enemies: Combatant[], aim?: string): Combatant | undefined {
  const living = enemies.filter((unit) => unit.alive).sort((a, b) => a.slot - b.slot);
  if (living.length === 0) return undefined;
  if (aim && aim !== "auto" && aim !== "closest") return living.find((unit) => unit.id === aim) ?? living[0];
  if (aim === "closest") return living[0];
  if (huntsWeakest(classId)) return [...living].sort((a, b) => a.hp - b.hp || a.slot - b.slot)[0];
  if (huntsStrongest(classId)) return [...living].sort((a, b) => b.hp - a.hp || a.slot - b.slot)[0];
  return living[0];
}

export function canWard(classId: ClassId | null): boolean {
  return classId === "cleric" || classId === "shamon";
}

export function isBarrier(kind: CardKind): boolean {
  return kind === "block" || kind === "taunt";
}

export function isHealer(classId: ClassId | null): boolean {
  return classId === "cleric" || classId === "shamon";
}

export function isCaster(classId: ClassId | null): boolean {
  return classId === "wizard" || classId === "necromancer";
}

export function isTankClass(classId: ClassId | null): boolean {
  return classId === "warrior" || classId === "paladin";
}

export function deckCounts(deck: CardInst[]): Record<CardKind, number> {
  const counts = { fear: 0, debris: 0, "curse-of-agony": 0, ...Object.fromEntries(CARD_KINDS.map((kind) => [kind, 0])) } as Record<CardKind, number>;
  for (const card of deck) counts[card.kind] += 1;
  return counts;
}

export const POTION_COST = 36;
export const POTION_RESTORE = 500;

export const POTIONS: { id: PotionId; name: string; detail: string }[] = [
  { id: "heal", name: "Heal", detail: "Restores up to 500 hit points, and never past the fighter's pool." },
  { id: "fortitude", name: "Fortitude", detail: "Adds 10% of max hit points to the pool for five turns." },
  { id: "mana-juice", name: "Mana Juice", detail: "Restores up to 500 mana, and never past the fighter's pool." },
  { id: "sleep", name: "Sleep", detail: "Thrown at a foe. Spends 50 mana, the same as a ranged attack. The foe sleeps for two turns." },
];

export function emptyPotionStock(): Record<PotionId, number> {
  return { heal: 0, fortitude: 0, "mana-juice": 0, sleep: 0 };
}

export function emptyBackpack(): Backpack {
  return [null, null];
}

export function removalCost(uses: number): number {
  return 100 + 25 * Math.max(0, Math.floor(uses));
}

export function potionName(id: PotionId): string {
  return POTIONS.find((potion) => potion.id === id)?.name ?? id;
}

export const SHOP = [
  { id: "stoneguard", name: SUPPORT_CARDS.stoneguard.name, cost: SUPPORT_CARDS.stoneguard.price, detail: CARD_INFO.stoneguard.rule },
  { id: "spirit-ward", name: SUPPORT_CARDS["spirit-ward"].name, cost: SUPPORT_CARDS["spirit-ward"].price, detail: CARD_INFO["spirit-ward"].rule },
  { id: "bodyguard", name: BODYGUARD.name, cost: BODYGUARD.price, detail: BODYGUARD.description },
  { id: "tonic", name: "Field Tonic", cost: TONIC_PRICE, detail: `Between encounters, restore up to ${TONIC_SHARE * 100}% of one standing fighter’s maximum HP.` },
  { id: "melee", name: "Melee Attack", cost: 30, detail: "A free melee attack. A fighter’s Strength and Dexterity determine its damage." },
  { id: "ranged", name: "Ranged Attack", cost: 30, detail: "Strike at range using the fighter’s applicable attack power." },
  { id: "block", name: "Block", cost: 24, detail: "Build a barrier against incoming damage." },
  {
    id: "mend",
    name: "Mend",
    cost: 100,
    detail: CARD_INFO.mend.rule,
  },
  {
    id: "taunt",
    name: "Taunt",
    cost: 100,
    detail: "Add a Taunt. Spends 50 mana. Barrier as Block, and any barrier this fighter receives that turn is 10% stronger. Foes who strike the closest fighter strike this one for the turn.",
  },
  {
    id: "give-blood",
    name: "Give Blood",
    cost: 100,
    detail: "Necromancer only. Spends 50 mana. Gives 100 of his current hit points. The ally receives twice that.",
  },
  {
    id: "take-blood",
    name: "Take Blood",
    cost: 250,
    detail: "Necromancer only. Spends 100 mana. A ranged attack. He regains two hit points for each one the foe loses.",
  },
  {
    id: "backstab",
    name: "Backstab",
    cost: 250,
    detail: "Add a Backstab. Rogue only. Melee for twice the damage, and it spends 100 mana.",
  },
  {
    id: "piercing-wind",
    name: "Piercing Wind",
    cost: 250,
    detail: "Add a Piercing Wind. Ranger only. Spends 100 mana, restores mana now and for three turns, and ranged attacks deal 50% more while it lasts.",
  },
  {
    id: "resurrect",
    name: "Resurrect",
    cost: 250,
    detail: "Cleric or Shaman: raise a fallen ally at half health. Necromancer: give a fallen non-boss enemy corpse twice the HP per blood spent, preserving 10% of his own HP. Risen corpses attack their former faction and crumble after the fight. Spends 100 mana.",
  },
  {
    id: "old-toby",
    name: "Old Toby",
    cost: 250,
    detail: CARD_INFO["old-toby"].rule,
  },
  {
    id: "scorching-wave",
    name: "Scorching Wave",
    cost: 250,
    detail: "Wizard only. Spends 100 mana. The nearest foe takes 110% of a ranged attack. Each foe beyond takes 50%.",
  },
  {
    id: "grappling",
    name: "Grappling",
    cost: 250,
    detail: "Warrior or Paladin only. Deals half a normal melee attack and stuns the chosen foe for one turn, then pulls it to slot 1 and pushes those ahead of it back. Bosses are not repositioned.",
  },
  {
    id: "enfeeble",
    name: "Enfeeble",
    cost: 250,
    detail: "Shaman only. Weaken a chosen enemy so its attacks deal 25% less damage for four turns.",
  },
  {
    id: "root",
    name: "Root",
    cost: 100,
    detail: "Caster or Healer only. Entangle a chosen foe for this turn, stopping movement and melee attacks. Ranged attacks still work.",
  },
] as const;

export type ShopId = (typeof SHOP)[number]["id"];

export const ROOM_NAMES = ["", "The Threshold", "Ash Corridor", "The Broken Gate", "Cinder Court", "The Landing"];

type EnemyKind = "thrall" | "skirmisher" | "brute" | "cultist" | "warden";

const BESTIARY: Record<
  EnemyKind,
  { name: string; title: string; hp: number; atk: number; cast: number; block: number; heal: number; ai: Combatant["ai"] }
> = {
  thrall: { name: "Thrall", title: "Spire-bound", hp: 200, atk: 46, cast: 0, block: 0, heal: 0, ai: "strike" },
  skirmisher: { name: "Skirmisher", title: "Ash runner", hp: 180, atk: 58, cast: 0, block: 36, heal: 0, ai: "guard" },
  brute: { name: "Brute", title: "Gate breaker", hp: 400, atk: 74, cast: 0, block: 0, heal: 0, ai: "strike" },
  cultist: { name: "Cultist", title: "Ember voice", hp: 170, atk: 0, cast: 50, block: 0, heal: 34, ai: "hex" },
  warden: { name: "Warden", title: "Keeper", hp: 460, atk: 78, cast: 0, block: 48, heal: 0, ai: "boss" },
};

const ROOM_PLANS: { kind: EnemyKind; slot: number }[][] = [
  [],
  [
    { kind: "thrall", slot: 1 },
    { kind: "thrall", slot: 2 },
  ],
  [
    { kind: "skirmisher", slot: 1 },
    { kind: "thrall", slot: 2 },
    { kind: "cultist", slot: 3 },
  ],
  [
    { kind: "brute", slot: 1 },
    { kind: "thrall", slot: 2 },
  ],
  [
    { kind: "skirmisher", slot: 1 },
    { kind: "cultist", slot: 2 },
    { kind: "brute", slot: 3 },
  ],
  [
    { kind: "thrall", slot: 1 },
    { kind: "warden", slot: 2 },
    { kind: "cultist", slot: 3 },
    { kind: "skirmisher", slot: 4 },
    { kind: "brute", slot: 5 },
  ],
];

/** Foe strength, as a percent of the written bestiary. Level N, room 1 is N×100. Each later room adds 10. */
export function enemyStrengthPercent(level: number, room: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  const safeRoom = Math.min(5, Math.max(1, Math.floor(room) || 1));
  return safeLevel * 100 + (safeRoom - 1) * 10;
}

function scaled(value: number, level: number, room: number): number {
  return Math.max(0, Math.round((value * enemyStrengthPercent(level, room)) / 100));
}

function makeEnemy(kind: EnemyKind, slot: number, level: number, room = 1): Combatant {
  const spec = BESTIARY[kind];
  const hp = scaled(spec.hp, level, room);
  return {
    id: `${kind}-${slot}`,
    name: spec.name,
    subtitle: spec.title,
    side: "enemy",
    slot,
    hp,
    maxHp: hp,
    mana: 0,
    maxMana: 0,
    barrier: 0,
    alive: true,
    portrait: kind,
    classId: null,
    melee: scaled(spec.atk, level, room),
    dexterity: 0,
    cast: scaled(spec.cast, level, room),
    blockPower: scaled(spec.block, level, room),
    healPower: scaled(spec.heal, level, room),
    recovery: 0,
    manaRegen: 0,
    ai: spec.ai,
    justGuarded: false,
  };
}

export const ENEMY_CATALOG: Record<FactionId, (level: number, room: number) => Combatant[]> = {
  computer: (level, room) => (Object.keys(BESTIARY) as EnemyKind[]).map((kind) => makeEnemy(kind, 1, level, room)),
  bandit: banditCatalog,
  goblin: goblinCatalog,
  undead: undeadCatalog,
};

export function makeEncounter(level: number, room: number, faction: FactionId = "computer"): Combatant[] {
  if (faction === "bandit") return makeBanditEncounter(level, room);
  if (faction === "goblin") return makeGoblinEncounter(level, room);
  if (faction === "undead") return makeUndeadEncounter(level, room);
  const plan = ROOM_PLANS[room] ?? ROOM_PLANS[1]!;
  return plan.map(({ kind, slot }) => makeEnemy(kind, slot, level, room));
}

export function foeLine(faction: FactionId, level: number, room: number, spireBoss = false): string {
  if (faction === "bandit") {
    const attackNote = room >= 2 ? " · attacks +15%" : "";
    return `Bandit faction · ${banditStrengthPercent(level)}% of the sheet${attackNote}`;
  }
  if (faction === "goblin") {
    const attackNote = room >= 3 ? " · attacks +15%" : "";
    return `Goblin faction · ${goblinStrengthPercent(level)}% of the sheet${attackNote} · effects +5%`;
  }
  if (faction === "undead") return `Undead fortress · ${undeadStrengthPercent(level)}% of the sheet · fewer, stronger enemies`;
  const strength = enemyStrengthPercent(level, room) * (spireBoss ? 1.1 : 1);
  return `Spire faction · ${Math.round(strength)}% · actions +10%`;
}

export function allyFromFighter(fighter: Fighter, _campaignLevel?: number): Combatant {
  const stats = fighterGearStats(fighter);
  const hp = Math.max(0, Math.min(fighter.hp, stats.hp));
  return {
    id: fighter.id,
    name: fighter.name,
    subtitle: CLASSES[fighter.classId].name,
    side: "ally",
    slot: fighter.slot ?? 1,
    hp,
    maxHp: stats.hp,
    hpBase: stats.hp,
    mana: Math.max(0, Math.min(fighter.mana ?? stats.mana, stats.mana)),
    maxMana: stats.mana,
    barrier: 0,
    alive: hp > 0,
    portrait: fighter.classId,
    classId: fighter.classId,
    characterLevel: characterLevel(fighter),
    melee: stats.melee,
    dexterity: stats.dexterity,
    cast: stats.cast,
    blockPower: stats.block,
    healPower: stats.heal,
    recovery: stats.recovery,
    manaRegen: stats.manaRegen,
    ai: "player",
    justGuarded: false,
    backpack: fighter.backpack ? [fighter.backpack[0], fighter.backpack[1]] : emptyBackpack(),
    armor: gearArmor(fighter),
  };
}

function banditSpecialName(ability: BanditAbility): string {
  if (ability === "dirt") return "Dirt bomb";
  if (ability === "bleed") return "Bleed";
  if (ability === "knife") return "Thrown knife";
  if (ability === "pilfer") return "Pilfer";
  if (ability === "rush") return "Bum rush";
  return "Strike";
}

function banditPlayLabel(unit: Combatant, play: BanditPlay): string {
  if (play === "ranged") return `Shot ${unit.cast}${unit.bandit?.ability === "bleed" ? " · Bleed" : ""}`;
  if (play === "melee") return `Strike ${unit.melee}${unit.bandit?.ability === "bleed" ? " · Bleed" : ""}`;
  const ability = unit.bandit?.ability;
  if (ability === "dirt") return `Dirt bomb ${unit.cast}`;
  if (ability === "knife") return `Thrown knife ${unit.cast}`;
  if (ability === "bleed") return "Bleed strike";
  if (ability === "pilfer") return `Pilfer ${unit.melee} · 2% of the purse`;
  if (ability === "rush") return `Bum rush ${unit.melee}`;
  return `Strike ${unit.melee}`;
}

export function intentLabel(unit: Combatant, round?: number): string {
  if ((unit.asleep ?? 0) > 0) return `Asleep · ${unit.asleep} ${unit.asleep === 1 ? "turn" : "turns"}`;
  if (unit.goblin) return goblinIntent(unit.goblin.id, unit.melee, unit.cast, unit.healPower);
  const mark = unit.bandit;
  if (mark) {
    const backup = mark.backupEvery > 0 ? ` · backup every ${mark.backupEvery}` : "";
    if (round === 1 && mark.ability === "rush") return `Bum rush ${unit.melee}${backup}`;
    const draw = unit.banditDraw;
    const play = draw && draw.length > 0 ? draw[draw.length - 1] : undefined;
    if (play) return `${banditPlayLabel(unit, play)}${backup}`;
    if (mark.ability === "none") return `Melee or shot${backup}`;
    return `${banditSpecialName(mark.ability)}, melee, or shot${backup}`;
  }
  if (unit.ai === "hex") return `Cast ${unit.cast} or mend ${unit.healPower}`;
  if ((unit.ai === "guard" || unit.ai === "boss") && unit.blockPower > 0) return `Strike ${unit.melee} · may brace`;
  if (unit.ai === "player") return "";
  return `Strike ${unit.melee}`;
}

function goblinIntent(id: GoblinId, melee: number, range: number, heal: number): string {
  const chance = `${GOBLIN_SPECIAL_CHANCE * 100}%`;
  const backup = id === "shaman" || id === "soothsayer" ? ` · backup ${chance}` : id === "warboss" || id === "elder" ? ` · backup ${Math.round(GOBLIN_CAPTAIN_BACKUP_CHANCE * 100)}%` : "";
  const attack = `Melee ${melee} / range ${range}`;
  if (id === "skirmisher") return `${attack} · targets non-tank ${Math.round(GOBLIN_NON_TANK_CHANCE * 100)}%`;
  if (id === "trapper") return `${attack} · net ${chance} at turn start`;
  if (id === "cutthroat") return `${attack} · backstab ${chance} (175%)`;
  if (id === "shaman") return `${attack} · Mend ${heal} · ${chance}${backup}`;
  if (id === "soothsayer") return `${attack} · infection on hit (${GOBLIN_INFECTION_DAMAGE}/stack)${backup}`;
  if (id === "warboss" || id === "elder") return `${attack}${backup}`;
  if (id === "guntak") return `${attack} · shotgun ${chance} (${goblinShotgunDamage(range)} each)`;
  if (id === "grukk") return `${attack} · focus order ${chance}`;
  if (id === "varkish") return `${attack} · sacrifice ${chance} (+${GOBLIN_SACRIFICE_HEAL} HP)`;
  if (id === "driggs") return `${attack} · smoke or fire ${chance} each`;
  return attack;
}

/** Powers used before hit variation, status effects, mitigation, and HP limits. */
export function cardDamagePower(unit: Combatant, kind: CardKind, rank: number, waveSpill = false): number {
  if (kind === "melee" || kind === "backstab" || kind === "grappling") {
    const factor = kind === "backstab" ? 2 : kind === "grappling" ? 0.5 : 1;
    return scaledEffect(combatRelicBase(unit, "sword", unit.melee) * factor, rank);
  }
  if (kind === "scorching-wave") {
    return Math.round(combatRelicBase(unit, "claw", unit.cast) * (waveSpill ? 5 : 11) * rankPercent(rank, FIGHTER_BALANCE.cardEffectGrowthPercent) / 1000);
  }
  if (kind !== "ranged" && kind !== "take-blood") return 0;
  const base = scaledEffect(combatRelicBase(unit, "claw", kind === "take-blood" || castsWithRanged(unit.classId) ? unit.cast : unit.melee), rank);
  const wind = kind === "ranged" && unit.classId === "ranger" ? unit.gustBonus ?? 0 : 0;
  return wind > 0 && base > 0 ? Math.round(base * (1 + wind)) : base;
}

export function bloodTransferPotential(unit: Combatant, rank: number, healingFactor: number) {
  const offered = scaledEffect(GIVE_BLOOD_BASE, rank);
  const payable = Math.min(offered, Math.max(0, unit.hp - 1));
  return { payable, healing: bloodHealingPotential(payable, healingFactor) };
}

export function bloodHealingPotential(hp: number, healingFactor: number): number {
  return scaleCombatValue(hp * 2, healingFactor);
}

export function tauntBarrierBonus(barrier: number): number {
  return Math.round(barrier * 0.1);
}

export function cardBarrierPower(unit: Combatant, rank: number, factor: number): number {
  return scaleCombatValue(fearAdjusted(unit, scaledEffect(combatRelicBase(unit, "shield", unit.blockPower), rank)), factor);
}

export function directMendPower(unit: Combatant, rank: number): number {
  return scaledEffect(unit.healPower, rank);
}

export function recurringMendPower(unit: Combatant, rank: number, healingFactor: number): number {
  return scaleCombatValue(directMendPower(unit, rank), healingFactor * FIGHTER_BALANCE.mendRecurringMultiplier);
}

export function naturalFighterRecovery(maximum: number, pool: "hp" | "mana"): number {
  return Math.floor(maximum / (pool === "hp" ? FIGHTER_BALANCE.naturalHpDivisor : FIGHTER_BALANCE.naturalMpDivisor));
}

export function underlyingRecovery(unit: Combatant, pool: "hp" | "mana"): number {
  const maximum = pool === "hp" ? unit.maxHp : unit.maxMana;
  const attribute = pool === "hp" ? unit.recovery : unit.manaRegen ?? 0;
  return attribute + (unit.side === "ally" && !unit.raisedFromId
    ? naturalFighterRecovery(maximum, pool) : Math.floor(maximum / NON_FIGHTER_RECOVERY_DIVISOR));
}

export function underlyingManaRecovery(unit: Combatant): number {
  return underlyingRecovery(unit, "mana");
}

function activeManaInstallment(unit: Combatant, multiplier: number): number {
  return Math.round(multiplier * combatRelicBase(unit, "breeze", underlyingManaRecovery(unit)));
}

export function windManaRestoration(unit: Combatant): number {
  return activeManaInstallment(unit, WIND_REGEN_MULT);
}

export function oldTobyRecovery(unit: Combatant) {
  const installment = activeManaInstallment(unit, OLD_TOBY_REGEN_MULT);
  return {
    installment,
    recurring: scaleCombatValue(installment, FIGHTER_BALANCE.oldTobyRecurringMultiplier),
    followups: isCaster(unit.classId) ? OLD_TOBY_FOLLOWUP_TURNS : 0,
  };
}

export function cardPreview(unit: Combatant, kind: CardKind, rank = 1, ascensionLevel?: number): string {
  if (isSupportCard(kind)) return `${CARD_INFO[kind].rule} · Mana ${SUPPORT_CARDS[kind].mana}`;
  if (kind === "fear") return CARD_INFO.fear.rule;
  if (kind === "bodyguard") return `Guard · ${BODYGUARD.rounds} rounds · Mana ${BODYGUARD.mana} · ${BODYGUARD.eligibility}`;
  const adjusted = (power: number) => fearAdjusted(unit, power);
  const level = cardRankForKind(kind, rank);
  const healingFactor = ascensionModifiers(ascensionLevel).healing;
  const rangeText = (range: { low: number; high: number }, apply: (value: number) => number) => {
    const low = apply(range.low);
    const high = apply(range.high);
    return low === high ? String(high) : `${low}–${high}`;
  };
  const selfMend = (variable: boolean) => {
    if (unit.classId !== "paladin" || unit.healPower <= 0) return "";
    const power = unit.healPower;
    const range = variable ? ordinaryBounds(power, power, unit.dexterity, false) : { low: power, high: power };
    return ` · mend ${rangeText(range, (value) => Math.round(value * healingFactor))}`;
  };
  if (kind === "block") {
    const barrier = cardBarrierPower(unit, level, ascensionModifiers(ascensionLevel).barrier);
    return (barrier > 0 ? `Barrier ${barrier}` : "No block") + selfMend(true);
  }
  if (kind === "taunt") {
    const barrier = cardBarrierPower(unit, level, ascensionModifiers(ascensionLevel).barrier);
    const mana = scaledMana(MANA_COST.taunt, level);
    return (barrier > 0 ? `Taunt · Barrier ${barrier} +10% · Mana ${mana}` : `Taunt · No block · Mana ${mana}`) + selfMend(false);
  }
  if (kind === "give-blood") {
    if (unit.classId !== "necromancer") return "Only a Necromancer";
    const { payable, healing } = bloodTransferPotential(unit, level, healingFactor);
    return payable > 0 ? `Offer up to ${payable} HP · heal up to ${healing} · Mana ${cardManaCost(kind, level)}` : "Too weak to give";
  }
  if (kind === "take-blood") {
    if (unit.classId !== "necromancer") return "Only a Necromancer";
    const damage = adjusted(cardDamagePower(unit, "take-blood", level));
    return damage > 0 ? `Take ${damage} · heal up to ${bloodHealingPotential(damage, healingFactor)} if all damage lands · Mana ${scaledMana(MANA_COST["take-blood"], level)}` : "No range";
  }
  if (kind === "resurrect") {
    if (isHealer(unit.classId)) return `Raise a fallen ally · Mana ${scaledMana(MANA_COST.resurrect, level)}`;
    if (unit.classId === "necromancer") {
      const floor = Math.ceil(unit.maxHp * 0.1);
      const blood = Math.max(0, unit.hp - floor);
      return blood > 0 ? `Raise an enemy corpse · up to ${blood * 2} HP · keep 10% · Mana ${scaledMana(MANA_COST.resurrect, level)}` : `Too weak to raise · keep ${floor} HP`;
    }
    return "Only a healer or Necromancer";
  }
  if (kind === "grappling") {
    if (!isTankClass(unit.classId)) return "Only a Warrior or Paladin";
    const damage = cardDamagePower(unit, "grappling", level);
    return damage > 0 ? `Grapple ${rangeText(ordinaryBounds(damage, unit.melee, unit.dexterity, true), (value) => Math.round(adjusted(value)))} · stun · pull to slot 1` : "No melee damage";
  }
  if (kind === "enfeeble") return unit.classId === "shamon" ? "Weaken chosen foe · 25% less attack damage · 4 turns" : "Only a Shaman";
  if (kind === "root") return isCaster(unit.classId) || isHealer(unit.classId) ? "Entangle chosen foe · no movement or melee this turn" : "Only a Caster or Healer";
  if (kind === "mend") {
    if (unit.healPower <= 0) return "No heal";
    const linger = isHealer(unit.classId) ? `, then ${recurringMendPower(unit, level, healingFactor)} HP per turn ×3` : "";
    return `Heal ${scaleCombatValue(directMendPower(unit, level), healingFactor)} HP now${linger} · Mana ${scaledMana(MANA_COST.mend, level)}`;
  }
  if (kind === "melee") {
    const damage = cardDamagePower(unit, "melee", level);
    const span = ordinaryBounds(damage, unit.melee, unit.dexterity, true);
    return (damage > 0 ? `Melee ${rangeText(span, (value) => Math.round(adjusted(value)))}` : "No melee") + selfMend(true);
  }
  if (kind === "ranged") {
    const bonus = Math.max(unit.gustBonus ?? 0, ...(unit.windEchoes ?? []).map((echo) => echo.bonus));
    const gust = unit.classId === "ranger" && bonus > 0;
    const amount = adjusted(cardDamagePower({ ...unit, gustBonus: bonus }, kind, level));
    const wind = gust ? " · wind" : "";
    const mana = scaledMana(MANA_COST.ranged, level);
    if (castsWithRanged(unit.classId)) return amount > 0 ? `Range ${amount}${wind} · Mana ${mana}` : "No range";
    return amount > 0 ? `Ranged ${amount}${wind} · Mana ${mana}` : "No ranged";
  }
  if (kind === "backstab") {
    if (unit.classId !== "rogue") return "Only a Rogue";
    const damage = cardDamagePower(unit, "backstab", level);
    return damage > 0 ? `Backstab ${adjusted(damage)} · Mana ${scaledMana(MANA_COST.backstab, level)}` : "No melee";
  }
  if (kind === "piercing-wind") {
    if (unit.classId !== "ranger") return "Only a Ranger";
    const tick = windManaRestoration(unit);
    const mana = scaledMana(MANA_COST["piercing-wind"], level);
    return tick > 0 ? `Mana ${mana} · +${tick} now, then 3 turns · ranged +${WIND_DAMAGE_BONUS * 100}%` : "No mana";
  }
  if (kind === "old-toby") {
    const { installment, recurring, followups } = oldTobyRecovery(unit);
    return followups ? `Restore ${installment} MP now, then ${recurring} MP per turn ×${followups} · May target an ally · No mana cost`
      : `Restore ${installment} MP · No mana cost`;
  }
  if (kind === "scorching-wave") {
    if (unit.classId !== "wizard") return "Only a Wizard";
    const near = adjusted(cardDamagePower(unit, "scorching-wave", level));
    const far = adjusted(cardDamagePower(unit, "scorching-wave", level, true));
    return near > 0 ? `Wave ${near}, then ${far} · Mana ${scaledMana(MANA_COST["scorching-wave"], level)}` : "No range";
  }
  return "Unassigned";
}
