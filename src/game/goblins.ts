import type { Combatant, GoblinId, GoblinMark, GoblinTier } from "./types";

export const GOBLIN_ACTION_BOOST = 1.05;
export const GOBLIN_SPECIAL_CHANCE = 0.25 * GOBLIN_ACTION_BOOST;
export const GOBLIN_INVOKE_INFECTION_CHANCE = 0.25;
export const GOBLIN_CAPTAIN_BACKUP_CHANCE = GOBLIN_ACTION_BOOST / 3;
export const GOBLIN_NON_TANK_CHANCE = GOBLIN_ACTION_BOOST * 2 / 3;
export const GOBLIN_SMOKE_MISS_CHANCE = GOBLIN_ACTION_BOOST * 2 / 3;
export const GOBLIN_BURN_DAMAGE = Math.round(50 * GOBLIN_ACTION_BOOST);
export const GOBLIN_SACRIFICE_HEAL = Math.round(300 * GOBLIN_ACTION_BOOST);
export const GOBLIN_INFECTION_DAMAGE = 20;

export function boostGoblinAction(value: number): number {
  return Math.round(value * GOBLIN_ACTION_BOOST);
}

export function goblinShotgunDamage(ranged: number): number {
  return Math.min(Math.round(50 * ranged / 132), ranged);
}

type GoblinSpec = {
  id: GoblinId;
  name: string;
  tier: GoblinTier;
  hp: number;
  melee: number;
  range: number;
  portrait: string;
  heal?: number;
};

const RANK: GoblinSpec[] = [
  { id: "scrapper", name: "Goblin Scrapper", tier: "rank", hp: 400, melee: 68, range: 52, portrait: "goblin-scrapper" },
  { id: "assassin", name: "Goblin Assassin", tier: "rank", hp: 455, melee: 85, range: 55, portrait: "goblin-assassin" },
  { id: "skirmisher", name: "Goblin Skirmisher", tier: "rank", hp: 420, melee: 60, range: 80, portrait: "goblin-skirmisher" },
  { id: "trapper", name: "Goblin Trapper", tier: "rank", hp: 585, melee: 70, range: 36, portrait: "goblin-trapper" },
  { id: "cutthroat", name: "Goblin Cutthroat", tier: "rank", hp: 455, melee: 78, range: 76, portrait: "goblin-cutthroat" },
];

const PROFESSIONALS: GoblinSpec[] = [
  { id: "shaman", name: "Goblin Shaman", tier: "professional", hp: 375, melee: 45, range: 45, heal: 120, portrait: "goblin-shaman" },
  { id: "soothsayer", name: "Goblin Soothsayer", tier: "professional", hp: 400, melee: 50, range: 85, portrait: "goblin-soothsayer" },
];

const CAPTAINS: GoblinSpec[] = [
  { id: "warboss", name: "Goblin Warboss", tier: "captain", hp: 665, melee: 175, range: 125, portrait: "goblin-warboss" },
  { id: "elder", name: "Goblin Elder", tier: "captain", hp: 665, melee: 120, range: 170, portrait: "goblin-elder" },
];

const BOSSES: GoblinSpec[] = [
  { id: "guntak", name: "Guntak", tier: "boss", hp: 725, melee: 139, range: 132, portrait: "goblin-guntak" },
  { id: "grukk", name: "Grukk", tier: "boss", hp: 700, melee: 132, range: 126, portrait: "goblin-grukk" },
  { id: "varkish", name: "Varkish", tier: "boss", hp: 700, melee: 132, range: 126, portrait: "goblin-varkish" },
  { id: "driggs", name: "Driggs", tier: "boss", hp: 700, melee: 100, range: 175, portrait: "goblin-driggs" },
];

const BY_ID = new Map([...RANK, ...PROFESSIONALS, ...CAPTAINS, ...BOSSES].map((spec) => [spec.id, spec]));

/** Goblins use the Bandit campaign scaling: 100%, then +50% of the sheet per campaign level. */
export function goblinStrengthPercent(level: number): number {
  return 100 + 50 * (Math.max(1, Math.floor(level)) - 1);
}

function scale(value: number, level: number) {
  return Math.max(0, Math.round(value * goblinStrengthPercent(level) / 100));
}

function makeUnit(id: GoblinId, level: number, slot: number, unique: string): Combatant {
  const spec = BY_ID.get(id);
  if (!spec) throw new Error(`Unknown goblin ${id}`);
  const hp = scale(spec.hp, level);
  const goblin: GoblinMark = { id, tier: spec.tier };
  return {
    id: `goblin-${id}-${unique}`,
    name: spec.name,
    subtitle: spec.tier === "rank" ? "Tribal raider" : spec.tier === "professional" ? "Tribal mystic" : spec.tier === "captain" ? "Tribal captain" : "Warband chief",
    side: "enemy",
    slot,
    hp,
    maxHp: hp,
    mana: 0,
    maxMana: 0,
    barrier: 0,
    alive: true,
    portrait: spec.portrait,
    classId: null,
    melee: scale(spec.melee, level),
    dexterity: 0,
    cast: scale(spec.range, level),
    blockPower: 0,
    healPower: scale(spec.heal ?? 0, level),
    recovery: 0,
    manaRegen: 0,
    ai: "strike",
    justGuarded: false,
    goblin,
  };
}

function ranks(count: number): GoblinId[] {
  return Array.from({ length: count }, () => RANK[Math.floor(Math.random() * RANK.length)]!.id);
}

/** Floor-specific rosters and kill-triggered waves from the Goblin faction sheet. */
export function goblinCatalog(level: number) {
  return Array.from(BY_ID.keys(), (id) => makeUnit(id, level, 1, "reference"));
}

export function makeGoblinEncounter(level: number, floor: number): Combatant[] {
  const campaignTurn = Math.max(0, Math.floor(level) - 1);
  let ids: GoblinId[];
  let waves: { at: number; amount: number }[];
  if (floor <= 2) {
    ids = ranks(4);
    waves = [{ at: 1, amount: 3 }, { at: 3, amount: 2 }];
  } else if (floor <= 5) {
    ids = [...ranks(4), PROFESSIONALS[campaignTurn % PROFESSIONALS.length]!.id];
    waves = [{ at: 2, amount: 3 }];
  } else if (floor <= 8) {
    ids = [...ranks(5), CAPTAINS[campaignTurn % CAPTAINS.length]!.id];
    waves = [{ at: 2, amount: 2 }];
  } else {
    ids = [...ranks(5), PROFESSIONALS[(campaignTurn + 1) % PROFESSIONALS.length]!.id, BOSSES[campaignTurn % BOSSES.length]!.id];
    waves = [{ at: 5, amount: 3 }];
  }
  const units = ids.map((id, index) => makeUnit(id, level, index + 1, `${index + 1}`));
  units.sort((a, b) => {
    const tier = (a.goblin?.tier === "rank" ? 0 : a.goblin?.tier === "professional" ? 1 : a.goblin?.tier === "captain" ? 2 : 3)
      - (b.goblin?.tier === "rank" ? 0 : b.goblin?.tier === "professional" ? 1 : b.goblin?.tier === "captain" ? 2 : 3);
    return tier || b.maxHp - a.maxHp || a.name.localeCompare(b.name);
  });
  if (floor >= 10) {
    const bossIndex = units.findIndex((unit) => unit.goblin?.tier === "boss");
    if (bossIndex >= 0) {
      const [boss] = units.splice(bossIndex, 1);
      if (boss) units.push(boss);
    }
  }
  const first = units[0];
  if (first?.goblin) first.goblin.waves = waves;
  return units.map((unit, index) => ({ ...unit, slot: index + 1 }));
}

export function randomGoblinRank(level: number, slot: number, unique: string): Combatant {
  return makeUnit(RANK[Math.floor(Math.random() * RANK.length)]!.id, level, slot, unique);
}
