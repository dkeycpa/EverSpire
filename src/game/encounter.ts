import { boostGoblinAction } from "./goblins";
import type { Combatant, FactionId, RunNode } from "./types";

export const FACTION_NAMES: Record<FactionId, string> = {
  computer: "The Spire",
  bandit: "Bandits",
  goblin: "Goblin Warband",
  undead: "Undead Fortress",
};

export function encounterContext(faction: FactionId, level: number, node?: Pick<RunNode, "kind" | "level">, legacyRoom = 1, hasTree = false) {
  const tenFloor = faction === "goblin" || faction === "undead";
  const room = !node ? legacyRoom : tenFloor ? node.level : node.kind === "boss" ? 5
    : Math.min(4, Math.max(1, Math.ceil(node.level / 2)));
  const spireBoss = faction === "computer" && (node?.kind === "boss" || (!hasTree && room === 5));
  const enemyHpMultiplier = (node?.kind === "elite" ? 1.2 : 1) * (spireBoss ? 1.1 : 1);
  const deeperAttack = (faction === "bandit" && room >= 2) || (faction === "goblin" && room >= 3);
  return { faction, level, room, enemyHpMultiplier, enemyAttackMultiplier: enemyHpMultiplier * (deeperAttack ? 1.15 : 1) };
}

export function tuneEncounterEnemy(enemy: Combatant, context: ReturnType<typeof encounterContext>): Combatant {
  const { faction, enemyHpMultiplier, enemyAttackMultiplier } = context;
  const goblin = faction === "goblin";
  const spire = faction === "computer";
  if (!spire && !goblin && enemyAttackMultiplier === 1 && enemyHpMultiplier === 1) return enemy;
  const boost = (value: number) => Math.round(value * enemyHpMultiplier);
  const attack = (value: number) => Math.round(value * enemyAttackMultiplier);
  const action = goblin ? boostGoblinAction : (value: number) => spire ? Math.round(value * 1.1) : value;
  return {
    ...enemy,
    hp: boost(enemy.hp),
    maxHp: boost(enemy.maxHp),
    melee: action(attack(enemy.melee)),
    cast: action(attack(enemy.cast)),
    blockPower: goblin ? enemy.blockPower : action(boost(enemy.blockPower)),
    healPower: action(goblin ? enemy.healPower : boost(enemy.healPower)),
  };
}
