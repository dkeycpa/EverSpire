import { addTallies, emptyTally } from "./stats";
import type { CardTally, Combatant, CombatEvent } from "./types";

export type EnemyOrigin = { enemy: string; ability: string };
export type EnemyTally = CardTally & { summoned: number };
export type EnemyResult = EnemyOrigin & Partial<EnemyTally>;
export type EnemyLedger = { partial: boolean; enemies: string[]; entries: (EnemyOrigin & EnemyTally)[] };
type Ailment = "bleed" | "rot" | "infection" | "burnTurns";
export type AilmentOrigins = Partial<Record<Ailment, (EnemyOrigin & { weight: number })[]>>;

export const emptyEnemyLedger = (partial = false): EnemyLedger => ({ partial, enemies: [], entries: [] });
export const emptyEnemyTally = (): EnemyTally => ({ ...emptyTally(), summoned: 0 });
export const addEnemyTallies = (left: EnemyTally, right: EnemyTally): EnemyTally =>
  ({ ...addTallies(left, right), summoned: left.summoned + right.summoned });

export function enemyResult(actor: Combatant, ability: string, effect: Partial<EnemyTally> = {}): EnemyResult[] | undefined {
  if (actor.side !== "enemy") return;
  return [{ enemy: actor.name, ability, uses: 1, ...effect }];
}

export function foldEnemyLedger(ledger: EnemyLedger, enemies: Combatant[], events: CombatEvent[]): EnemyLedger {
  const names = new Set(ledger.enemies);
  for (const enemy of enemies) if (enemy.side === "enemy") names.add(enemy.name);
  const key = (entry: EnemyOrigin) => JSON.stringify([entry.enemy, entry.ability]);
  const entries = new Map(ledger.entries.map((entry) => [key(entry), entry]));
  for (const event of events) {
    for (const result of event.enemyResults ?? []) {
      const id = key(result);
      const { enemy, ability } = result;
      names.add(enemy);
      entries.set(id, { enemy, ability, ...addEnemyTallies(entries.get(id) ?? emptyEnemyTally(), { ...emptyEnemyTally(), ...result }) });
    }
  }
  return { partial: ledger.partial, enemies: [...names], entries: [...entries.values()] };
}

/** Keep fractional ownership of shared status pools without changing the status itself. */
export function trackAilment(target: Combatant, status: Ailment, source: Combatant, ability: string, previous: number, added: number) {
  if (source.side !== "enemy") return;
  const origins = previous > 0 ? target.enemyAilments?.[status] ?? [] : [];
  const total = origins.reduce((sum, entry) => sum + entry.weight, 0);
  const updated = origins.map((entry) => ({ ...entry, weight: entry.weight * previous / total }));
  const existing = updated.find((entry) => entry.enemy === source.name && entry.ability === ability);
  if (existing) existing.weight += added;
  else updated.push({ enemy: source.name, ability, weight: added });
  target.enemyAilments = { ...target.enemyAilments, [status]: updated };
}

export function ailmentDamage(target: Combatant, status: Ailment, damage: number): EnemyResult[] | undefined {
  const origins = target.enemyAilments?.[status];
  if (!origins?.length || damage <= 0) return;
  let remainder = damage;
  const total = origins.reduce((sum, entry) => sum + entry.weight, 0);
  return origins.map(({ enemy, ability, weight }, index) => {
    const share = index === origins.length - 1 ? remainder : Math.min(remainder, damage * weight / total);
    remainder -= share;
    return { enemy, ability, damage: share };
  });
}

export function readEnemyLedger(value: unknown): EnemyLedger | undefined {
  if (!value || typeof value !== "object") return;
  const raw = value as Partial<EnemyLedger>;
  if (!Array.isArray(raw.enemies) || !Array.isArray(raw.entries)) return;
  const names = new Set(raw.enemies.filter((name) => typeof name === "string" && name.trim()).map((name) => name.slice(0, 120)));
  const entries = raw.entries.flatMap((entry) => {
    if (!entry || typeof entry.enemy !== "string" || typeof entry.ability !== "string" || !entry.enemy.trim() || !entry.ability.trim()) return [];
    const tally = emptyEnemyTally();
    for (const metric of Object.keys(tally) as (keyof EnemyTally)[]) {
      const amount = entry[metric];
      if (Number.isFinite(amount) && amount > 0) tally[metric] = amount;
    }
    const enemy = entry.enemy.slice(0, 120);
    names.add(enemy);
    return [{ enemy, ability: entry.ability.slice(0, 120), ...tally }];
  });
  return { partial: raw.partial === true, enemies: [...names], entries };
}
