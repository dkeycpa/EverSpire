import type { Combatant, UndeadId, UndeadMark, UndeadTier } from "./types";

type Spec = { id: UndeadId; name: string; tier: UndeadTier; hp: number; melee: number; range: number; special: string };
const RANK: Spec[] = [
  { id: "specter", name: "Specter", tier: "rank", hp: 850, melee: 155, range: 190, special: "shadow" },
  { id: "banshee", name: "Banshee", tier: "rank", hp: 760, melee: 135, range: 220, special: "wail" },
  { id: "rotting-zombie", name: "Rotting Zombie", tier: "rank", hp: 1100, melee: 205, range: 85, special: "rotGrab" },
  { id: "skeleton-soldier", name: "Skeleton Soldier", tier: "rank", hp: 920, melee: 180, range: 165, special: "graveDust" },
  { id: "grave-abomination", name: "Grave Abomination", tier: "rank", hp: 1450, melee: 230, range: 120, special: "unholyGround" },
];
const PROFESSIONALS: Spec[] = [
  { id: "skeletal-archer", name: "Skeletal Archer", tier: "professional", hp: 1000, melee: 145, range: 260, special: "boneVolley" },
  { id: "wraith", name: "Wraith", tier: "professional", hp: 980, melee: 165, range: 245, special: "consumeSoul" },
  { id: "undead-necromancer", name: "Undead Necromancer", tier: "professional", hp: 1080, melee: 120, range: 280, special: "shadow" },
];
const OFFICERS: Spec[] = [
  { id: "plaguebearer", name: "Plaguebearer", tier: "officer", hp: 1550, melee: 255, range: 190, special: "rotGrab" },
  { id: "gravebound", name: "Gravebound", tier: "officer", hp: 1800, melee: 275, range: 210, special: "unholyGround" },
  { id: "soul-eater", name: "Soul Eater", tier: "officer", hp: 1350, melee: 210, range: 300, special: "lifeSiphon" },
  { id: "ancient", name: "Ancient", tier: "officer", hp: 1450, melee: 195, range: 320, special: "boneVolley" },
];
const BOSSES: Spec[] = [
  { id: "soul-tyrant", name: "Soul-Tyrant", tier: "boss", hp: 3900, melee: 330, range: 360, special: "soulHarvest" },
  { id: "deathless", name: "Deathless", tier: "boss", hp: 4400, melee: 345, range: 300, special: "shadow" },
  { id: "unhallowed", name: "Unhallowed", tier: "boss", hp: 4200, melee: 320, range: 340, special: "mendGuards" },
];
const ALL = [...RANK, ...PROFESSIONALS, ...OFFICERS, ...BOSSES];
const BY_ID = new Map<UndeadId, Spec>(ALL.map((entry) => [entry.id, entry]));

/** Level 4 is the Undead baseline. Later campaign levels keep the existing +50% climb. */
export function undeadStrengthPercent(level: number): number {
  return 100 + 50 * Math.max(0, Math.floor(level) - 4);
}
const scale = (value: number, level: number) => Math.max(0, Math.round(value * undeadStrengthPercent(level) / 100));

function unit(id: UndeadId, level: number, slot: number, serial: number): Combatant {
  const spec = BY_ID.get(id)!;
  const hp = scale(spec.hp, level);
  const undead: UndeadMark = { id, tier: spec.tier, soulCharges: 0, graveMarked: false, ephemeral: false };
  return {
    id: `undead-${id}-${serial}`, name: spec.name,
    subtitle: spec.tier === "rank" ? "Rank and file" : spec.tier === "professional" ? "Crypt professional" : spec.tier === "officer" ? "Fortress officer" : "Fortress boss",
    side: "enemy", slot, hp, maxHp: hp, mana: 0, maxMana: 0, barrier: 0, alive: true,
    portrait: id, classId: null, melee: scale(spec.melee, level), dexterity: 0, cast: scale(spec.range, level),
    blockPower: spec.tier === "boss" ? scale(180, level) : spec.tier === "officer" ? scale(80, level) : 0,
    healPower: spec.id === "unhallowed" ? scale(240, level) : 0, recovery: 0, manaRegen: 0,
    ai: spec.tier === "boss" ? "boss" : "strike", justGuarded: false, undead,
  };
}
function ranks(count: number, serial: { value: number }): UndeadId[] {
  return Array.from({ length: count }, () => { serial.value += 1; return RANK[Math.floor(Math.random() * RANK.length)]!.id; });
}

/** Ten-floor route: two ranks outdoors, crypt professionals/officers, then one of three bosses. */
export function undeadCatalog(level: number) {
  return ALL.map(({ id }, index) => unit(id, level, 1, index));
}

export function makeUndeadEncounter(level: number, floor: number): Combatant[] {
  const serial = { value: floor * 100 };
  const pro = PROFESSIONALS[(floor - 1) % PROFESSIONALS.length]!.id;
  const officer = OFFICERS[(floor - 1) % OFFICERS.length]!.id;
  const boss = BOSSES[Math.floor(Math.random() * BOSSES.length)]!.id;
  let ids: UndeadId[];
  if (floor <= 2) ids = [...ranks(2 + Number(floor === 2), serial)];
  else if (floor <= 4) ids = [...ranks(2, serial), pro];
  else if (floor <= 6) ids = [...ranks(2, serial), pro, officer];
  else if (floor <= 9) ids = [...ranks(floor >= 8 ? 3 : 2, serial), pro, officer];
  else ids = [pro, officer, boss];
  const units = ids.map((id, index) => unit(id, level, index + 1, serial.value + index));
  const rankOrder: Record<UndeadTier, number> = { rank: 0, professional: 1, officer: 2, boss: 3 };
  units.sort((a, b) => rankOrder[a.undead!.tier] - rankOrder[b.undead!.tier] || b.maxHp - a.maxHp);
  if (floor >= 10) {
    const at = units.findIndex((entry) => entry.undead?.tier === "boss");
    if (at >= 0) units.push(...units.splice(at, 1));
  }
  return units.map((entry, index) => ({ ...entry, slot: index + 1 }));
}

export function undeadSpec(id: UndeadId): Spec { return BY_ID.get(id)!; }
