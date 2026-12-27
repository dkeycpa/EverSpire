import type { Combatant, Profile } from "./types";

export const OATH = {
  id: "eternal-oath",
  name: "The Lich and His Champion",
  battlefield: "The Sepulcher of the Eternal Oath",
  unlock: "Defeat the Standard Bandits faction boss.",
  protection: "Protected by The Champion. All direct melee, ranged and magical attacks are redirected to his guardian. Area attacks affect their ordinary targets.",
  story: "Bound by an oath that has endured beyond death, an ancient Champion stands between his master and oblivion. While the Champion protects the Lich from the blades of his enemies, the Lich sustains his guardian with forbidden magic. Break their eternal oath and return them both to the silence of the grave.",
  champion: { name: "The Champion", hp: 14000, cycle: ["graveblade", "graveblade", "cleave", "graveblade", "execution"] },
  lich: { name: "The Lich", hp: 6000, cycle: ["bolt", "siphon", "restoration", "decay", "bolt"] },
  brokenCycle: ["graveblade", "mark", "cleave", "vengeful", "execution"],
  wardRounds: 3,
  resistance: 0.75,
  attacks: {
    mark: { name: "Mark of Vengeance", power: 0, target: "Random living rear fighter, or the last living fighter" },
    vengeful: { name: "Vengeful Strike", power: 300, target: "Marked fighter" },
    graveblade: { name: "Graveblade", power: 225, target: "Foremost living fighter" },
    execution: { name: "Executioner’s Strike", power: 375, target: "Foremost living fighter" },
    cleave: { name: "Cleave", power: 175, target: "First two living fighters" },
    bolt: { name: "Shadow Bolt", power: 140, target: "Random living fighter" },
    decay: { name: "Wave of Decay", power: 100, target: "All living fighters" },
    restoration: { name: "Unholy Restoration", power: 350, target: "The living Champion" },
    siphon: { name: "Siphon Mana", power: 0.15, target: "Greatest current MP; random tied target" },
  },
  survivorMultiplier: 1.30,
  invocationRound: 10,
} as const;

export type OathRole = "champion" | "lich";
export type OathAttack = keyof typeof OATH.attacks;
export const oathUnlocked = (profile: Profile) => Boolean(profile.ascension?.progress.bandit?.standardCleared
  || profile.fightRecords?.some((record) => record.faction === "bandit" && record.mode !== "ascension"
    && record.kind === "boss" && record.level === 10 && record.outcome === "victory"));

export function makeOathEnemies(): Combatant[] {
  return (["champion", "lich"] as const).map((role) => ({
    id: `oath-${role}`, name: OATH[role].name, oathRole: role, oathActions: 0, ...(role === "champion" ? { oathInvoked: false } : {}), side: "enemy",
    subtitle: "Elite Boss", portrait: `oath-${role}`, slot: role === "lich" ? 1 : 2, alive: true, hp: OATH[role].hp, maxHp: OATH[role].hp,
    mana: 0, maxMana: 0, barrier: 0, armor: 0, melee: role === "champion" ? OATH.attacks.graveblade.power : 0,
    cast: role === "lich" ? OATH.attacks.bolt.power : 0, recovery: 0, manaRegen: 0, blockPower: 0, healPower: 0,
    dexterity: 0, classId: null, ai: "boss", justGuarded: false,
  }));
}

export function oathPhase(enemies: Combatant[]) {
  const champion = enemies.some((enemy) => enemy.oathRole === "champion" && enemy.alive);
  const lich = enemies.some((enemy) => enemy.oathRole === "lich" && enemy.alive);
  return champion && lich ? enemies.some(unit => unit.oathRole === "champion" && unit.oathInvoked) ? "The Eternal Oath" : "The Unprotected Lich" : champion ? "The Broken Oath" : lich ? "Unbound Sorcery" : undefined;
}

export function oathAttack(enemy: Combatant, enemies: Combatant[]): OathAttack {
  const broken = enemy.oathRole === "champion" && oathPhase(enemies) === "The Broken Oath"
    && enemies.some(unit => unit.oathRole === "lich");
  const cycle = broken ? OATH.brokenCycle : OATH[enemy.oathRole!].cycle;
  const key = cycle[(broken ? enemy.oathSurvivorActions ?? 0 : enemy.oathActions ?? 0) % cycle.length]!;
  return key === "restoration" && oathPhase(enemies) === "Unbound Sorcery" ? "bolt" : key;
}

export function oathPower(key: OathAttack, enemies: Combatant[]) {
  const phase = oathPhase(enemies);
  return Math.round(OATH.attacks[key].power * (phase === "The Broken Oath" || phase === "Unbound Sorcery" ? OATH.survivorMultiplier : 1));
}

export function oathDefense(unit: Combatant, round: number) {
  if (!unit.alive || unit.oathWardStart === undefined) return;
  const elapsed = Math.max(0, round - unit.oathWardStart);
  const arcane = Math.floor(elapsed / OATH.wardRounds) % 2 === 0;
  return {
    name: arcane ? "Arcane Ward" : "Spectral Form",
    remaining: OATH.wardRounds - elapsed % OATH.wardRounds,
    resistances: arcane ? { arcane: OATH.resistance } : { physical: OATH.resistance },
  };
}
