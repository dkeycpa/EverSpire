import { CARD_KINDS, cardRank } from "./data";
import type { CardKind, CardPlay, CardTally, ClassId, RunGroup, RunStats } from "./types";
import { CLASS_IDS } from "./types";

export function emptyTally(): CardTally {
  return { uses: 0, damage: 0, healing: 0, barrier: 0, mana: 0 };
}

export function statKey(kind: CardKind, rank: number): string {
  return `${kind}:${cardRank({ rank })}`;
}

export function parseStatKey(key: string): { kind: CardKind; rank: number } | null {
  const split = key.lastIndexOf(":");
  if (split <= 0) return null;
  const kind = key.slice(0, split);
  if (!(CARD_KINDS as readonly string[]).includes(kind)) return null;
  const rank = Number(key.slice(split + 1));
  if (!Number.isInteger(rank) || rank < 1 || rank > 99) return null;
  return { kind: kind as CardKind, rank };
}

export function addTallies(cell: CardTally, play: CardTally): CardTally {
  return {
    uses: cell.uses + Math.max(0, play.uses),
    damage: cell.damage + Math.max(0, play.damage),
    healing: cell.healing + Math.max(0, play.healing),
    barrier: cell.barrier + Math.max(0, play.barrier),
    mana: cell.mana + Math.max(0, play.mana),
  };
}

export function foldStats(stats: RunStats | undefined, plays: CardPlay[]): RunStats {
  const next: RunStats = {};
  for (const [key, group] of Object.entries(stats ?? {})) {
    if (!parseStatKey(key) || !group?.cards) continue;
    const cards: RunGroup["cards"] = {};
    for (const [serial, row] of Object.entries(group.cards)) {
      if (!row) continue;
      const copy: Partial<Record<ClassId, CardTally>> = {};
      for (const id of CLASS_IDS) {
        const cell = row[id];
        if (cell) copy[id] = { ...cell };
      }
      cards[serial] = copy;
    }
    next[key] = { cards };
  }
  for (const play of plays) {
    const key = statKey(play.kind, play.rank);
    const serial = String(Math.max(0, Math.floor(play.serial) || 0));
    const group = next[key] ?? { cards: {} };
    const row = group.cards[serial] ?? {};
    row[play.classId] = addTallies(row[play.classId] ?? emptyTally(), play);
    group.cards[serial] = row;
    next[key] = group;
  }
  return next;
}

export function sumTally(row: Partial<Record<ClassId, CardTally>> | undefined): CardTally {
  const total = emptyTally();
  if (!row) return total;
  for (const id of CLASS_IDS) {
    const cell = row[id];
    if (!cell) continue;
    total.uses += cell.uses;
    total.damage += cell.damage;
    total.healing += cell.healing;
    total.barrier += cell.barrier;
    total.mana += cell.mana;
  }
  return total;
}

export function groupTotal(group: RunGroup | undefined): CardTally {
  const total = emptyTally();
  if (!group) return total;
  for (const row of Object.values(group.cards)) {
    const part = sumTally(row);
    total.uses += part.uses;
    total.damage += part.damage;
    total.healing += part.healing;
    total.barrier += part.barrier;
    total.mana += part.mana;
  }
  return total;
}

export function serialsOf(group: RunGroup | undefined): number[] {
  return Object.keys(group?.cards ?? {})
    .map((serial) => Number(serial))
    .filter((serial) => Number.isInteger(serial) && serial >= 0)
    .sort((a, b) => a - b);
}

export function tallyBlank(tally: CardTally): boolean {
  return tally.uses === 0 && tally.damage === 0 && tally.healing === 0 && tally.barrier === 0 && tally.mana === 0;
}

export function statRows(stats: RunStats | undefined): { key: string; kind: CardKind; rank: number }[] {
  return Object.keys(stats ?? {})
    .map((key) => {
      const parsed = parseStatKey(key);
      return parsed ? { key, ...parsed } : null;
    })
    .filter((row): row is { key: string; kind: CardKind; rank: number } => row !== null)
    .filter((row) => !tallyBlank(groupTotal(stats?.[row.key])))
    .sort((a, b) => CARD_KINDS.indexOf(a.kind) - CARD_KINDS.indexOf(b.kind) || a.rank - b.rank);
}
