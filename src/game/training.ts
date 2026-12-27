import { CLASSES } from "./data";
import { ATTRIBUTES, type Attribute, type Fighter, type Points, type Profile } from "./types";

/** Drafts store additions only, so committed allocations are always the minimum. */
export type TrainingDraft = Record<string, Partial<Points>>;

export function canAllocatePoint(fighter: Fighter, attr: Attribute) {
  return CLASSES[fighter.classId].mult[attr] > 0 || attr === "wisdom" || attr === "charisma" || attr === "intelligence";
}

function allocated(additions: Partial<Points> | undefined) {
  return ATTRIBUTES.reduce((sum, attr) => sum + (additions?.[attr] ?? 0), 0);
}

export function trainingPreview(profile: Pick<Profile, "fighters" | "pointPool">, draft: TrainingDraft) {
  let pool = profile.pointPool ?? 0;
  const fighters = profile.fighters.map(fighter => {
    const additions = draft[fighter.id];
    if (!additions) return fighter;
    const spent = allocated(additions);
    pool -= Math.max(0, spent - fighter.unspent);
    const points = { ...fighter.points };
    for (const attr of ATTRIBUTES) points[attr] += additions[attr] ?? 0;
    return { ...fighter, points, unspent: Math.max(0, fighter.unspent - spent) };
  });
  return { fighters, pool };
}

export function validateTrainingDraft(profile: Profile, draft: TrainingDraft) {
  for (const [id, additions] of Object.entries(draft)) {
    const fighter = profile.fighters.find(entry => entry.id === id);
    if (!fighter || Object.entries(additions).some(([attr, amount]) =>
      !ATTRIBUTES.includes(attr as Attribute) || !Number.isSafeInteger(amount) || amount < 1 || !canAllocatePoint(fighter, attr as Attribute))) return;
  }
  const result = trainingPreview(profile, draft);
  if (result.pool >= 0) return result;
}

export function editTrainingDraft(profile: Profile, draft: TrainingDraft, id: string, attr: Attribute, delta: -1 | 1) {
  const additions = { ...draft[id] };
  const value = (additions[attr] ?? 0) + delta;
  if (value < 0) return draft;
  if (value === 0) delete additions[attr];
  else additions[attr] = value;
  const next = { ...draft, [id]: additions };
  if (!allocated(additions)) delete next[id];
  return validateTrainingDraft(profile, next) ? next : draft;
}
