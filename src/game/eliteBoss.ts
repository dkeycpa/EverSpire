import { OATH } from "./eternalOath";
import type { BattleState, Combatant, Profile } from "./types";

const COLOSSUS_OFFENSE_MULTIPLIER = 1.10;

export const COLOSSUS = {
  id: "ancient-colossus",
  name: "The Ancient Colossus",
  maxHp: 10000,
  story: [
    "Long before the first stones of the Spire were laid, the Ancient Colossus stood watch over a kingdom whose name has been lost to time.",
    "For centuries he has remained motionless, mistaken for a monument to some forgotten ruler. Yet beneath the weathered stone, an ancient power continues to burn.",
    "Those who approach too closely awaken the purpose for which he was created.",
    "He does not tire. He does not yield. And with every fracture in his ancient frame, the power within him grows more violent.",
  ],
  attacks: {
    fist: { name: "Stone Fist", damage: 168 * COLOSSUS_OFFENSE_MULTIPLIER, area: false },
    crush: { name: "Crushing Blow", damage: 252 * COLOSSUS_OFFENSE_MULTIPLIER, area: false },
    quake: { name: "Earthshatter", damage: 126 * COLOSSUS_OFFENSE_MULTIPLIER, area: true },
  },
  cycle: ["fist", "fist", "crush", "fist", "quake"],
  phases: [
    { threshold: 0.25, name: "The Final Reckoning", multiplier: 1.5, message: "The Colossus unleashes his final fury!" },
    { threshold: 0.50, name: "Ancient Fury", multiplier: 1.3, message: "A terrible power awakens within the Colossus." },
    { threshold: 0.75, name: "Fractured Stone", multiplier: 1.15, message: "Ancient stone begins to fracture." },
    { threshold: 1, name: "The Awakening", multiplier: 1, message: "" },
  ],
} as const;

export type EliteBossId = typeof COLOSSUS.id | typeof OATH.id;
export type EliteBossAction = keyof typeof COLOSSUS.attacks;
export type EliteOutcome = "victory" | "defeat" | "abandoned";
export type EliteBossRecord = {
  attempts: number;
  victories: number;
  firstVictory?: number;
  fewestRounds?: number;
  bestDefeatHp?: number;
  latest?: EliteOutcome;
};

export const ELITE_BOSSES = { [COLOSSUS.id]: COLOSSUS };
export const ELITE_UNLOCK = "Defeat the final boss of The Spire to awaken the Ancient Colossus.";
export const colossusUnlocked = (profile: Profile) => Boolean(profile.ascension?.progress.computer?.standardCleared
  || profile.fightRecords?.some((record) => record.faction === "computer" && record.mode !== "ascension"
    && record.kind === "boss" && record.level === 10 && record.outcome === "victory"));
export const elitePhase = (boss: Combatant) =>
  COLOSSUS.phases.find((phase) => boss.hp <= boss.maxHp * phase.threshold) ?? COLOSSUS.phases[3];
export function eliteAction(_id: EliteBossId, round: number) {
  const { cycle, attacks } = COLOSSUS;
  const key = cycle[(round - 1) % cycle.length];
  return { key, ...attacks[key] };
}

/** Ordinary damage before Enfeeble, armor and barriers. */
export function eliteAttackPower(boss: Combatant, attack: EliteBossAction) {
  return Math.round(COLOSSUS.attacks[attack].damage * elitePhase(boss).multiplier);
}

export function makeEliteBoss(id: EliteBossId): Combatant {
  const boss = COLOSSUS;
  return {
    id, eliteBossId: id, name: boss.name, side: "enemy", subtitle: "Elite Boss · Endurance", portrait: id,
    slot: 1, alive: true, hp: boss.maxHp, maxHp: boss.maxHp, mana: 0, maxMana: 0, barrier: 0,
    melee: Math.round(boss.attacks.fist.damage), cast: 0, blockPower: 0, healPower: 0, dexterity: 0, recovery: 0,
    manaRegen: 0, classId: null, ai: "boss", justGuarded: false,
  };
}

export function readEliteBattle(value: unknown): BattleState | undefined {
  if (!value || typeof value !== "object") return;
  const battle = value as BattleState;
  if ((battle.eliteBossId !== COLOSSUS.id && battle.eliteBossId !== OATH.id) || !["assign", "playback", "victory", "defeat"].includes(battle.phase)
    || !Number.isInteger(battle.round) || battle.round < 1 || !Number.isInteger(battle.cursor)
    || !Array.isArray(battle.queue) || battle.cursor < 0 || battle.cursor > battle.queue.length
    || !Array.isArray(battle.allies) || !Array.isArray(battle.enemies)
    || !(battle.eliteBossId === OATH.id
      ? battle.enemies.length === 2 && ["champion", "lich"].every((role) => battle.enemies.some((enemy) => enemy?.oathRole === role && Number.isSafeInteger(enemy.oathActions) && enemy.oathActions! >= 0))
      : battle.enemies.some((enemy) => enemy?.eliteBossId === battle.eliteBossId))
    || ![battle.hand, battle.draw, battle.discard, battle.exhausted, battle.log].every(Array.isArray)
    || !battle.fightStats || !battle.statsAlive || !battle.assignments) return;
  return battle.phase === "assign" && battle.selectedUid !== null ? { ...battle, selectedUid: null } : battle;
}

export function readEliteRecords(value: unknown): Profile["eliteRecords"] {
  if (!value || typeof value !== "object") return;
  const records: NonNullable<Profile["eliteRecords"]> = {};
  for (const id of [COLOSSUS.id, OATH.id]) {
    const record = (value as Profile["eliteRecords"])?.[id];
    if (record && Number.isSafeInteger(record.attempts) && Number.isSafeInteger(record.victories)
      && record.victories >= 0 && record.victories <= record.attempts) records[id] = record;
  }
  return Object.keys(records).length ? records : undefined;
}
