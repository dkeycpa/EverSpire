import type { BanditAbility, BanditMark, BanditPlay, BanditStyle, BanditTier, Combatant } from "./types";

type BanditId =
  | "ruffian"
  | "knave"
  | "scoundrel"
  | "thug"
  | "pickpocket"
  | "brute"
  | "brigand"
  | "outlaw"
  | "raider"
  | "stalker"
  | "viper"
  | "jackal"
  | "kingpin"
  | "crime-lord"
  | "underboss";

type Spec = {
  id: BanditId;
  name: string;
  style: BanditStyle;
  tier: BanditTier;
  hp: number;
  melee: number;
  range: number;
  ability: BanditAbility;
  backupEvery: number;
  portrait: string;
  title: string;
};

const RANK: Spec[] = [
  { id: "ruffian", name: "Ruffian", style: "ranger", tier: "rank", hp: 420, melee: 72, range: 82, ability: "dirt", backupEvery: 0, portrait: "bandit-ranger", title: "Rank and file" },
  { id: "knave", name: "Knave", style: "rogue", tier: "rank", hp: 455, melee: 78, range: 76, ability: "bleed", backupEvery: 0, portrait: "bandit-rogue", title: "Rank and file" },
  { id: "scoundrel", name: "Scoundrel", style: "ranger", tier: "rank", hp: 420, melee: 72, range: 82, ability: "knife", backupEvery: 0, portrait: "bandit-ranger", title: "Rank and file" },
  { id: "thug", name: "Thug", style: "tank", tier: "rank", hp: 585, melee: 70, range: 36, ability: "none", backupEvery: 0, portrait: "bandit-tank", title: "Rank and file" },
  { id: "pickpocket", name: "Pickpocket", style: "rogue", tier: "rank", hp: 455, melee: 78, range: 76, ability: "pilfer", backupEvery: 0, portrait: "bandit-rogue", title: "Rank and file" },
  { id: "brute", name: "Brute", style: "tank", tier: "rank", hp: 600, melee: 70, range: 36, ability: "rush", backupEvery: 0, portrait: "bandit-tank", title: "Rank and file" },
];

const PROS: Spec[] = [
  { id: "brigand", name: "Brigand", style: "tank", tier: "pro", hp: 720, melee: 86, range: 45, ability: "none", backupEvery: 4, portrait: "bandit-tank", title: "Professional" },
  { id: "outlaw", name: "Outlaw", style: "ranger", tier: "pro", hp: 560, melee: 106, range: 101, ability: "none", backupEvery: 4, portrait: "bandit-ranger", title: "Professional" },
  { id: "raider", name: "Raider", style: "rogue", tier: "pro", hp: 560, melee: 106, range: 101, ability: "none", backupEvery: 4, portrait: "bandit-rogue", title: "Professional" },
];

const CAPTAINS: Spec[] = [
  { id: "jackal", name: "Jackal", style: "tank", tier: "captain", hp: 855, melee: 103, range: 53, ability: "none", backupEvery: 3, portrait: "bandit-tank", title: "Captain" },
  { id: "stalker", name: "Stalker", style: "rogue", tier: "captain", hp: 665, melee: 163.4, range: 120, ability: "none", backupEvery: 3, portrait: "bandit-rogue", title: "Captain" },
  { id: "viper", name: "Viper", style: "ranger", tier: "captain", hp: 665, melee: 163, range: 120, ability: "none", backupEvery: 3, portrait: "bandit-ranger", title: "Captain" },
];

const BOSSES: Spec[] = [
  { id: "kingpin", name: "Kingpin", style: "rogue", tier: "boss", hp: 725, melee: 139, range: 132, ability: "none", backupEvery: 0, portrait: "bandit-boss", title: "Boss" },
  { id: "crime-lord", name: "Crime Lord", style: "rogue", tier: "boss", hp: 700, melee: 132, range: 126, ability: "none", backupEvery: 0, portrait: "bandit-boss", title: "Boss" },
  { id: "underboss", name: "Underboss", style: "rogue", tier: "boss", hp: 700, melee: 132, range: 126, ability: "none", backupEvery: 0, portrait: "bandit-boss", title: "Boss" },
];

const BY_ID = new Map<BanditId, Spec>([...RANK, ...PROS, ...CAPTAINS, ...BOSSES].map((spec) => [spec.id, spec]));

/** One special, when they have one, plus a melee and a shot. Played in a dealt order, then shuffled again. */
export function banditAttackDeck(mark: BanditMark): BanditPlay[] {
  if (mark.ability === "none") return ["melee", "melee", "ranged", "ranged"];
  return ["special", "melee", "ranged"];
}

/** Sheet numbers are level 1. Each later level adds 50% of that sheet. */
export function banditStrengthPercent(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return 100 + 50 * (safe - 1);
}

export function banditScale(value: number, level: number): number {
  return Math.max(0, Math.round((value * banditStrengthPercent(level)) / 100));
}

function specOf(id: BanditId): Spec {
  const spec = BY_ID.get(id);
  if (!spec) throw new Error(`Unknown bandit ${id}`);
  return spec;
}

const TIER_RANK: Record<BanditTier, number> = { boss: 0, captain: 1, pro: 2, rank: 3 };

function ranks(count: number): BanditId[] {
  return Array.from({ length: count }, () => RANK[Math.floor(Math.random() * RANK.length)]!.id);
}

function plan(level: number, room: number): BanditId[] {
  const turn = Math.max(0, Math.floor(level) - 1);
  const pro = PROS[turn % PROS.length]!.id;
  const otherPro = PROS[(turn + 1) % PROS.length]!.id;
  const captain = CAPTAINS[turn % CAPTAINS.length]!.id;
  const boss = BOSSES[turn % BOSSES.length]!.id;
  if (room <= 1) return ranks(3);
  if (room === 2) return ranks(4);
  if (room === 3) return [pro, ...ranks(3)];
  if (room === 4) return [captain, ...ranks(3)];
  return [boss, otherPro, ...ranks(3)];
}

function unitFromSpec(spec: Spec, level: number, slot: number, unique: string): Combatant {
  const hp = banditScale(spec.hp, level);
  const mark: BanditMark = {
    tier: spec.tier,
    style: spec.style,
    ability: spec.ability,
    backupEvery: spec.backupEvery,
  };
  return {
    id: `bandit-${spec.id}-${unique}`,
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
    portrait: spec.portrait,
    classId: null,
    melee: banditScale(spec.melee, level),
    dexterity: 0,
    cast: banditScale(spec.range, level),
    blockPower: 0,
    healPower: 0,
    recovery: 0,
    manaRegen: 0,
    ai: "strike",
    justGuarded: false,
    bandit: mark,
  };
}

/** A fresh rank-and-file bandit, chosen at random. Used for the opening line and for backup. */
export function randomRankAndFile(level: number, slot: number): Combatant {
  const spec = RANK[Math.floor(Math.random() * RANK.length)]!;
  return unitFromSpec(spec, level, slot, `${slot}-${Math.floor(Math.random() * 1_000_000)}`);
}

export function banditCatalog(level: number) {
  return Array.from(BY_ID.values(), (spec) => unitFromSpec(spec, level, 1, "reference"));
}

export function makeBanditEncounter(level: number, room: number): Combatant[] {
  const ids = plan(level, room);
  const units = ids.map((id, index) => unitFromSpec(specOf(id), level, index + 1, `${index + 1}`));
  units.sort((a, b) => {
    const tier = TIER_RANK[a.bandit!.tier] - TIER_RANK[b.bandit!.tier];
    if (tier !== 0) return tier;
    return b.maxHp - a.maxHp || a.name.localeCompare(b.name);
  });
  if (room >= 5) {
    const bossAt = units.findIndex((unit) => unit.bandit?.tier === "boss");
    if (bossAt >= 0) {
      const [boss] = units.splice(bossAt, 1);
      if (boss) units.push(boss);
    }
  }
  return units.map((unit, index) => ({ ...unit, slot: index + 1 }));
}
