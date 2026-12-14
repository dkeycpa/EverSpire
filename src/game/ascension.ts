import { ASCENSION_RULES as RULES } from "./ascensionModifiers";
import type { FactionId, FightRecord } from "./types";

export const ASCENSION_CHALLENGES = [
  { name: "Mortal Wounds", description: `Passive HP recovery is reduced by ${Math.round((1 - RULES.mortalWounds.recovery) * 100)}%, including Fortitude.` },
  { name: "Mana Drought", description: `Passive MP recovery is reduced by ${Math.round((1 - RULES.manaDrought.recovery) * 100)}%, including Focus.` },
  { name: "Diminished Hand", description: `Draw ${RULES.diminishedHand.draw} cards per hand.` },
  { name: "Frailty", description: `Healing from cards is reduced by ${Math.round((1 - RULES.frailty.healing) * 100)}%, including secondary and repeat heals.` },
  { name: "Burdened Deck", description: `Start with ${RULES.burdenedDeck.debris} unplayable Debris cards that cycle through the deck until removed at a Store.` },
  { name: "Shattered Defenses", description: `New player-side barriers are ${Math.round((1 - RULES.shatteredDefenses.barrier) * 100)}% weaker.` },
  { name: "Curse of Agony", description: `One enemy adds ${RULES.agony.cards} curses to discard every ${RULES.agony.minAttempts}–${RULES.agony.maxAttempts} attacks. Each drawn curse deals ${Math.round(RULES.agony.damage * 100)}% of its maximum melee damage to a random fighter before cards can be played.` },
  { name: "Attrition", description: "Passive HP and MP recovery stop entirely. Active recovery still works." },
  { name: "Desperation", description: `Draw ${RULES.diminishedHand.draw} cards per hand and play at most ${RULES.desperation.plays}.` },
  { name: "Dwindling Supplies", description: "Consumables can only be used between battles. Rest rooms still work." },
] as const;

export const ASCENSION_PLAYTEST = import.meta.env.VITE_EVER_SPIRE_ASCENSION_PLAYTEST === "true";
export const ASCENSION_LABEL = ASCENSION_PLAYTEST ? "Ascension playtest" : "Ascension";

export const ASCENSION_MAX_LEVEL = ASCENSION_CHALLENGES.length;
const FACTIONS: readonly FactionId[] = ["computer", "bandit", "goblin", "undead"];

export type AscensionSelection = {
  mode: "standard" | "ascension";
  faction?: FactionId;
  level: number;
};

type FactionProgress = { standardCleared: boolean; highestCompleted: number };

export type AscensionState = {
  selection: AscensionSelection;
  progress: Partial<Record<FactionId, FactionProgress>>;
};

export const DEFAULT_ASCENSION_SELECTION: AscensionSelection = { mode: "standard", level: 1 };

export function highestUnlockedAscension(progress: FactionProgress | undefined): number {
  return progress?.standardCleared ? Math.min(ASCENSION_MAX_LEVEL, progress.highestCompleted + 1) : 0;
}

export function recordStandardVictory(state: AscensionState | undefined, faction: FactionId): AscensionState {
  const previous = state?.progress[faction];
  if (state && previous?.standardCleared) return state;
  return {
    selection: state?.selection ?? DEFAULT_ASCENSION_SELECTION,
    progress: {
      ...state?.progress,
      [faction]: { standardCleared: true, highestCompleted: previous?.highestCompleted ?? 0 },
    },
  };
}

export function recordAscensionVictory(state: AscensionState | undefined, faction: FactionId, level: number): AscensionState | undefined {
  const previous = state?.progress[faction];
  if (!state || !previous || !levelInRange(level) || level !== previous.highestCompleted + 1 || level > highestUnlockedAscension(previous)) return state;
  return { ...state, progress: { ...state.progress, [faction]: { ...previous, highestCompleted: level } } };
}

export function normalizeAscension(value: unknown, records: FightRecord[]): AscensionState {
  const raw = object(value);
  const savedProgress = object(raw.progress);
  const savedSelection = object(raw.selection);
  const faction = FACTIONS.find((id) => id === savedSelection.faction);

  const progress: AscensionState["progress"] = {};
  for (const id of FACTIONS) {
    const entry = object(savedProgress[id]);
    const highestCompleted = levelInRange(entry.highestCompleted) ? entry.highestCompleted : 0;
    const recordedVictory = records.some((record) =>
      record.mode !== "ascension" && record.faction === id && record.kind === "boss" && record.level === 10 && record.outcome === "victory");
    if (entry.standardCleared === true || recordedVictory || highestCompleted > 0) {
      progress[id] = { standardCleared: true, highestCompleted };
    }
  }

  const unlocked = faction ? highestUnlockedAscension(progress[faction]) : 0;
  const level = levelInRange(savedSelection.level) && savedSelection.level <= unlocked ? savedSelection.level : 1;
  return {
    progress,
    selection: { mode: savedSelection.mode === "ascension" ? "ascension" : "standard", faction, level },
  };
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function levelInRange(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= ASCENSION_MAX_LEVEL;
}
