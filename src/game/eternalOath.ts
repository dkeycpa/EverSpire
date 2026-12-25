import type { CardKind, Combatant, Profile } from "./types";

export const OATH = {
  id: "eternal-oath",
  name: "The Lich and His Champion",
  battlefield: "The Sepulcher of the Eternal Oath",
  unlock: "Defeat the Standard Bandits faction boss.",
  protection: "Protected by The Champion. Direct melee attacks are intercepted. Ranged and magical attacks bypass this protection.",
  story: "Bound by an oath that has endured beyond death, an ancient Champion stands between his master and oblivion. While the Champion protects the Lich from the blades of his enemies, the Lich sustains his guardian with forbidden magic. Break their eternal oath and return them both to the silence of the grave.",
  champion: { name: "The Champion", hp: 12000, cycle: ["graveblade", "graveblade", "cleave", "graveblade", "execution"] },
  lich: { name: "The Lich", hp: 8000, cycle: ["bolt", "siphon", "restoration", "decay", "bolt"] },
  attacks: {
    graveblade: { name: "Graveblade", power: 225, target: "Foremost living fighter" },
    execution: { name: "Executioner’s Strike", power: 375, target: "Foremost living fighter" },
    cleave: { name: "Cleave", power: 175, target: "First two living fighters" },
    bolt: { name: "Shadow Bolt", power: 140, target: "Random living fighter" },
    decay: { name: "Wave of Decay", power: 100, target: "All living fighters" },
    restoration: { name: "Unholy Restoration", power: 350, target: "The living Champion" },
    siphon: { name: "Siphon Mana", power: 0.15, target: "Greatest current MP; random tied target" },
  },
  survivorMultiplier: 1.30,
} as const;

export type OathRole = "champion" | "lich";
export type OathAttack = keyof typeof OATH.attacks;
export const oathUnlocked = (profile: Profile) => Boolean(profile.ascension?.progress.bandit?.standardCleared
  || profile.fightRecords?.some((record) => record.faction === "bandit" && record.mode !== "ascension"
    && record.kind === "boss" && record.level === 10 && record.outcome === "victory"));

export function makeOathEnemies(): Combatant[] {
  return (["champion", "lich"] as const).map((role, index) => ({
    id: `oath-${role}`, name: OATH[role].name, oathRole: role, oathActions: 0, side: "enemy",
    subtitle: "Elite Boss", portrait: `oath-${role}`, slot: index + 1, alive: true, hp: OATH[role].hp, maxHp: OATH[role].hp,
    mana: 0, maxMana: 0, barrier: 0, armor: 0, melee: role === "champion" ? OATH.attacks.graveblade.power : 0,
    cast: role === "lich" ? OATH.attacks.bolt.power : 0, recovery: 0, manaRegen: 0, blockPower: 0, healPower: 0,
    dexterity: 0, classId: null, ai: "boss", justGuarded: false,
  }));
}

export function oathPhase(enemies: Combatant[]) {
  const champion = enemies.some((enemy) => enemy.oathRole === "champion" && enemy.alive);
  const lich = enemies.some((enemy) => enemy.oathRole === "lich" && enemy.alive);
  return champion && lich ? "The Eternal Oath" : champion ? "The Broken Oath" : lich ? "Unbound Sorcery" : undefined;
}

export function oathAttack(enemy: Combatant, enemies: Combatant[]): OathAttack {
  const cycle = OATH[enemy.oathRole!].cycle;
  const key = cycle[(enemy.oathActions ?? 0) % cycle.length]!;
  return key === "restoration" && oathPhase(enemies) === "Unbound Sorcery" ? "bolt" : key;
}

export function oathPower(key: OathAttack, enemies: Combatant[]) {
  const phase = oathPhase(enemies);
  return Math.round(OATH.attacks[key].power * (phase === "The Eternal Oath" ? 1 : OATH.survivorMultiplier));
}

const INTERCEPTED: ReadonlySet<CardKind> = new Set(["melee", "backstab", "grappling"]);
export function oathInterceptor(target: Combatant, enemies: Combatant[], card: CardKind) {
  return target.oathRole === "lich" && target.alive && INTERCEPTED.has(card)
    ? enemies.find((enemy) => enemy.oathRole === "champion" && enemy.alive) : undefined;
}
