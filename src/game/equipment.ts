import { currentMana } from "./expeditionResources";
import { fighterGearStats } from "./data";
import { canEquipGear, gearById, gearSlots, type GearItem } from "./items";
import type { Fighter, GearItemId, GearSlot, Profile } from "./types";

export function installGear(equipment: Partial<Record<GearSlot, GearItemId>>, item: GearItem, slot: GearSlot) {
  const occupied = new Set(gearSlots(item));
  const displaced = new Set<GearItemId>();
  for (const [equippedSlot, id] of Object.entries(equipment) as [GearSlot, GearItemId][]) {
    const oldItem = gearById(id);
    if (occupied.has(equippedSlot) || oldItem && gearSlots(oldItem).some((oldSlot) => occupied.has(oldSlot))) displaced.add(id);
  }
  const next = { ...equipment };
  for (const [equippedSlot, id] of Object.entries(next) as [GearSlot, GearItemId][]) {
    if (occupied.has(equippedSlot) || displaced.has(id)) delete next[equippedSlot];
  }
  next[slot] = item.id;
  return { equipment: next, displaced: [...displaced] };
}

export function removeEquippedGear(equipment: Partial<Record<GearSlot, GearItemId>>, slot: GearSlot) {
  const id = equipment[slot];
  if (!id) return { equipment: { ...equipment }, removed: undefined };
  const next = { ...equipment };
  for (const [equippedSlot, equippedId] of Object.entries(next) as [GearSlot, GearItemId][]) {
    if (equippedId === id) delete next[equippedSlot];
  }
  return { equipment: next, removed: id };
}

export function fighterWithEquipment(fighter: Fighter, equipment: Fighter["equipment"], preserveCurrentHp = false): Fighter | null {
  const before = fighterGearStats(fighter);
  const next = { ...fighter, equipment };
  const after = fighterGearStats(next);
  const updated = { ...next, mana: Math.min(currentMana(fighter, before.mana), after.mana) };
  if (fighter.hp <= 0) return updated;
  if (preserveCurrentHp) return { ...updated, hp: Math.min(fighter.hp, after.hp) };
  const beforeHp = before.hp;
  const afterHp = after.hp;
  const hp = Math.min(afterHp, fighter.hp + afterHp - beforeHp);
  // Preserve missing HP exactly. Clamping a living fighter to zero or one here
  // would let them recover HP by reversing the swap.
  return hp > 0 ? { ...updated, hp } : null;
}

export function receiveGear(profile: Profile, item: GearItem, fighterId?: string) {
  const itemStash = [...(profile.itemStash ?? [])];
  if (fighterId === undefined) {
    itemStash.push(item.id);
    return { fighters: profile.fighters, itemStash };
  }
  const fighter = profile.fighters.find((entry) => entry.id === fighterId);
  if (!fighter || !canEquipGear(item, fighter.classId, item.slot)) return null;
  const installed = installGear(fighter.equipment ?? {}, item, item.slot);
  const updated = fighterWithEquipment(fighter, installed.equipment);
  if (!updated) return null;
  itemStash.push(...installed.displaced);
  return { fighters: profile.fighters.map((entry) => entry.id === fighterId ? updated : entry), itemStash };
}
