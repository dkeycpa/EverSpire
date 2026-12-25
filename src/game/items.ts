import type { Attribute, ClassId, FactionId, GearItemId, GearSlot, Points } from "./types";

export type GearRarity = "common" | "uncommon";
type GearItemDefinition = {
  id: `${string}-${string}`;
  expansionLine?: ExpansionGearLine;
  name: string;
  slot: GearSlot;
  occupiesSlots?: GearSlot[];
  allowedClasses: ClassId[];
  factions: FactionId[];
  rarity: GearRarity;
  /** Minimum encounter or room level for newly rolled copies. */
  dropLevel?: number;
  sellPrice: number;
  armor: number;
  attributes?: Partial<Record<Attribute, number>>;
  damageType?: "melee" | "ranged";
  damage?: number;
};
export type GearItem = GearItemDefinition & { id: GearItemId };

const ALL_CLASSES: ClassId[] = ["warrior", "paladin", "rogue", "ranger", "wizard", "necromancer", "cleric", "shamon"];
const COMPUTER_AND_FRONTIERS: FactionId[] = ["computer", "bandit", "goblin", "undead"];
const FRONTIER_FACTIONS: FactionId[] = ["bandit", "goblin"];
const GOBLIN_FACTION: FactionId[] = ["goblin"];
const UNDEAD_FACTION: FactionId[] = ["undead"];

export type ExpansionGearLine =
  | "bastion" | "everliving" | "wellspring" | "lightbringer"
  | "bloodreaver" | "nightstalker" | "windrunner" | "spellthief";

const SPIRE: FactionId[] = ["computer"];
const BANDITS: FactionId[] = ["bandit"];
const FRONTLINE: ClassId[] = ["warrior", "paladin"];
const HEALERS: ClassId[] = ["cleric", "shamon"];
const MARTIAL: ClassId[] = ["warrior", "paladin", "rogue", "ranger"];
const SPELLCASTERS: ClassId[] = ["ranger", "wizard", "necromancer", "cleric", "shamon"];

const EXPANSION_GEAR_TIERS = {
  head: { dropLevel: 1, rarity: "common", sellPrice: 75 },
  weapon: { dropLevel: 1, rarity: "common", sellPrice: 75 },
  chest: { dropLevel: 2, rarity: "common", sellPrice: 75 },
  legs: { dropLevel: 2, rarity: "common", sellPrice: 75 },
  feet: { dropLevel: 2, rarity: "common", sellPrice: 75 },
  finger: { dropLevel: 3, rarity: "uncommon", sellPrice: 150 },
} as const;

/** Share reward selection between expansion and legacy gear when both are available. */
const EXPANSION_GEAR_WEIGHT = 0.5;

/** Original worksheet gear, class-themed field equipment and faction expansion gear. */
export const GEAR_CATALOG = [
  { id: "agate-ring", name: "Agate Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { intelligence: 8 }, damageType: "ranged", damage: 8 },
  { id: "bandit-dagger", name: "Bandit Dagger", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { dexterity: 3 }, damageType: "melee", damage: 5 },
  { id: "bandit-guild-ring", name: "Bandit Guild Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { dexterity: 5 } },
  { id: "bandit-leather-cap", name: "Bandit Leather Cap", slot: "head", allowedClasses: ALL_CLASSES, factions: FRONTIER_FACTIONS, rarity: "common", sellPrice: 75, armor: 2, attributes: { wisdom: 2, focus: 2 } },
  { id: "bandit-leather-garb", name: "Bandit Leather Garb", slot: "chest", allowedClasses: ALL_CLASSES, factions: FRONTIER_FACTIONS, rarity: "common", sellPrice: 75, armor: 3, attributes: { dexterity: 5 } },
  { id: "bandit-leather-sandles", name: "Bandit Leather Sandles", slot: "feet", allowedClasses: ALL_CLASSES, factions: FRONTIER_FACTIONS, rarity: "common", sellPrice: 75, armor: 1, attributes: { wisdom: 5 } },
  { id: "beveled-brass-ring", name: "Beveled Brass Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { focus: 5, intelligence: 5, charisma: 5 } },
  { id: "bone-dagger", name: "Bone Dagger", slot: "weapon", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { dexterity: 5 }, damageType: "melee", damage: 8 },
  { id: "devouring-ring", name: "Devouring Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { wisdom: 5, intelligence: 5, focus: 5 }, damageType: "ranged", damage: 8 },
  { id: "focus-ring", name: "Focus Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { focus: 5 } },
  { id: "goblin-cap", name: "Goblin Cap", slot: "head", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "common", sellPrice: 75, armor: 2, attributes: { wisdom: 2, stamina: 2 } },
  { id: "goblin-cover", name: "Goblin Cover", slot: "head", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "common", sellPrice: 75, armor: 1, attributes: { intelligence: 5 } },
  { id: "goblin-helmet", name: "Goblin Helmet", slot: "head", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "common", sellPrice: 75, armor: 3, attributes: { stamina: 3 } },
  { id: "goblin-mail", name: "Goblin Mail", slot: "chest", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "common", sellPrice: 75, armor: 5, attributes: { stamina: 3 } },
  { id: "goblin-rusty-sword", name: "Goblin Rusty Sword", slot: "weapon", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "common", sellPrice: 75, armor: 0, attributes: { strength: 5, dexterity: 5 } },
  { id: "goblin-shoes", name: "Goblin Shoes", slot: "feet", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "common", sellPrice: 75, armor: 1, attributes: { agility: 3 } },
  { id: "hammer-of-valor", name: "Hammer of Valor", slot: "weapon", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { strength: 5, dexterity: 5, charisma: 5 }, damageType: "melee", damage: 8 },
  { id: "hardened-staff", name: "Hardened Staff", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { intelligence: 3 }, damageType: "ranged", damage: 6 },
  { id: "just-hammer", name: "Just Hammer", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3 }, damageType: "melee", damage: 6 },
  { id: "leather-shoes", name: "Leather Shoes", slot: "feet", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { agility: 3 } },
  { id: "orc-sword", name: "Orc Sword", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { strength: 3 }, damageType: "melee", damage: 5 },
  { id: "red-ring", name: "Red Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { focus: 3 }, damageType: "ranged", damage: 6 },
  { id: "rugged-mail", name: "Rugged Mail", slot: "chest", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 6, attributes: { stamina: 3 } },
  { id: "shire-mail", name: "Shire Mail", slot: "chest", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 5, attributes: { charisma: 3 } },
  { id: "soothsayer-cowel", name: "Soothsayer Cowel", slot: "chest", occupiesSlots: ["head", "chest"], allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "uncommon", sellPrice: 150, armor: 5, attributes: { wisdom: 5, intelligence: 5, charisma: 5 }, damageType: "ranged", damage: 5 },
  { id: "stoneground-dirk", name: "Stoneground Dirk", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { dexterity: 3 }, damageType: "melee", damage: 6 },
  { id: "two-edge-slayer", name: "Two-Edge Slayer", slot: "weapon", allowedClasses: ALL_CLASSES, factions: GOBLIN_FACTION, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { strength: 5, stamina: 5, dexterity: 5 }, damageType: "melee", damage: 8 },
  { id: "tungsten-ring", name: "Tungsten Ring", slot: "finger", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { strength: 3, dexterity: 3 } },
  { id: "wood-hammer", name: "Wood Hammer", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { fortitude: 3 }, damageType: "melee", damage: 4 },
  { id: "woodland-bow", name: "Woodland Bow", slot: "weapon", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 0, attributes: { wisdom: 3 }, damageType: "ranged", damage: 5 },
  { id: "woodland-cowel", name: "Woodland Cowel", slot: "chest", occupiesSlots: ["head", "chest"], allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 3, attributes: { wisdom: 3 } },
  { id: "woodland-shoes", name: "Woodland Shoes", slot: "feet", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 3, attributes: { agility: 3 } },
  { id: "woven-robe", name: "Woven Rob", slot: "chest", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 3, attributes: { intelligence: 3 } },
  { id: "woven-sandals", name: "Woven Sandals", slot: "feet", allowedClasses: ALL_CLASSES, factions: COMPUTER_AND_FRONTIERS, rarity: "common", sellPrice: 75, armor: 3, attributes: { agility: 3 } },
  // Ironwatch
  { id: "ironwatch-helm", name: "Ironwatch Helm", slot: "head", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 3, attributes: { stamina: 1 } },
  { id: "ironwatch-broadsword", name: "Ironwatch Broadsword", slot: "weapon", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { strength: 3 }, damageType: "melee", damage: 5 },
  { id: "ironwatch-plate", name: "Ironwatch Plate", slot: "chest", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 5, attributes: { stamina: 2 } },
  { id: "ironwatch-greaves", name: "Ironwatch Greaves", slot: "legs", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 3, attributes: { fortitude: 2 } },
  { id: "ironwatch-sabatons", name: "Ironwatch Sabatons", slot: "feet", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { agility: 2 } },
  { id: "ironwatch-ring", name: "Ironwatch Ring", slot: "finger", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { stamina: 3, fortitude: 2 } },
  { id: "ironwatch-bastard-sword", name: "Ironwatch Bastard Sword", slot: "weapon", allowedClasses: ["warrior"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { strength: 5, stamina: 3 }, damageType: "melee", damage: 8 },
  // Dawnguard
  { id: "dawnguard-helm", name: "Dawnguard Helm", slot: "head", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 2, attributes: { charisma: 2 } },
  { id: "dawnguard-warhammer", name: "Dawnguard Warhammer", slot: "weapon", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3 }, damageType: "melee", damage: 5 },
  { id: "dawnguard-mail", name: "Dawnguard Mail", slot: "chest", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 5, attributes: { stamina: 2 } },
  { id: "dawnguard-chausses", name: "Dawnguard Chausses", slot: "legs", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 3, attributes: { charisma: 2 } },
  { id: "dawnguard-sabatons", name: "Dawnguard Sabatons", slot: "feet", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { agility: 2 } },
  { id: "dawnguard-ring", name: "Dawnguard Ring", slot: "finger", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3, stamina: 2 } },
  { id: "dawnguard-blessed-maul", name: "Dawnguard Blessed Maul", slot: "weapon", allowedClasses: ["paladin"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { charisma: 5, agility: 3 }, damageType: "melee", damage: 8 },
  // Shadow
  { id: "shadow-leather-hood", name: "Shadow Leather Hood", slot: "head", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 1, attributes: { agility: 3 } },
  { id: "shadow-dirk", name: "Shadow Dirk", slot: "weapon", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { strength: 3 }, damageType: "melee", damage: 5 },
  { id: "shadow-leather-jerkin", name: "Shadow Leather Jerkin", slot: "chest", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 3, attributes: { dexterity: 3 } },
  { id: "shadow-leather-leggings", name: "Shadow Leather Leggings", slot: "legs", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { agility: 2 } },
  { id: "shadow-softboots", name: "Shadow Softboots", slot: "feet", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { agility: 3 } },
  { id: "shadow-ring", name: "Shadow Ring", slot: "finger", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { strength: 3, dexterity: 2 } },
  { id: "shadow-stiletto", name: "Shadow Stiletto", slot: "weapon", allowedClasses: ["rogue"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { strength: 5, agility: 3 }, damageType: "melee", damage: 8 },
  // Everglade
  { id: "everglade-leather-cowl", name: "Everglade Leather Cowl", slot: "head", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 1, attributes: { wisdom: 3 } },
  { id: "everglade-shortbow", name: "Everglade Shortbow", slot: "weapon", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { wisdom: 3 }, damageType: "ranged", damage: 5 },
  { id: "everglade-trail-sword", name: "Everglade Trail Sword", slot: "weapon", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 0, attributes: { strength: 3 }, damageType: "melee", damage: 6 },
  { id: "everglade-leather-tunic", name: "Everglade Leather Tunic", slot: "chest", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 3, attributes: { wisdom: 3 } },
  { id: "everglade-leather-leggings", name: "Everglade Leather Leggings", slot: "legs", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { dexterity: 2 } },
  { id: "everglade-trail-boots", name: "Everglade Trail Boots", slot: "feet", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { agility: 3 } },
  { id: "everglade-ring", name: "Everglade Ring", slot: "finger", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { wisdom: 3, strength: 2 } },
  { id: "everglade-longbow", name: "Everglade Longbow", slot: "weapon", allowedClasses: ["ranger"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { wisdom: 5, intelligence: 3 }, damageType: "ranged", damage: 8 },
  // Starweave
  { id: "starweave-cloth-hood", name: "Starweave Cloth Hood", slot: "head", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 1, attributes: { intelligence: 3 } },
  { id: "starweave-ash-staff", name: "Starweave Ash Staff", slot: "weapon", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { intelligence: 3 }, damageType: "ranged", damage: 5 },
  { id: "starweave-robes", name: "Starweave Robes", slot: "chest", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { intelligence: 3 } },
  { id: "starweave-cloth-leggings", name: "Starweave Cloth Leggings", slot: "legs", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { wisdom: 3 } },
  { id: "starweave-slippers", name: "Starweave Slippers", slot: "feet", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { focus: 3 } },
  { id: "starweave-ring", name: "Starweave Ring", slot: "finger", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { intelligence: 3, wisdom: 2 } },
  { id: "starweave-astral-staff", name: "Starweave Astral Staff", slot: "weapon", allowedClasses: ["wizard"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { intelligence: 5, wisdom: 3 }, damageType: "ranged", damage: 8 },
  // Gravebind
  { id: "gravebind-cloth-hood", name: "Gravebind Cloth Hood", slot: "head", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 1, attributes: { wisdom: 3 } },
  { id: "gravebind-bone-wand", name: "Gravebind Bone Wand", slot: "weapon", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { wisdom: 3 }, damageType: "ranged", damage: 5 },
  { id: "gravebind-shroud", name: "Gravebind Shroud", slot: "chest", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { stamina: 2 } },
  { id: "gravebind-cloth-leggings", name: "Gravebind Cloth Leggings", slot: "legs", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { stamina: 2 } },
  { id: "gravebind-slippers", name: "Gravebind Slippers", slot: "feet", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { focus: 3 } },
  { id: "gravebind-ring", name: "Gravebind Ring", slot: "finger", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { wisdom: 3, stamina: 2 } },
  { id: "gravebind-marrow-staff", name: "Gravebind Marrow Staff", slot: "weapon", allowedClasses: ["necromancer"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { wisdom: 5, stamina: 3 }, damageType: "ranged", damage: 8 },
  // Mercyward
  { id: "mercyward-coif", name: "Mercyward Coif", slot: "head", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 2, attributes: { charisma: 2 } },
  { id: "mercyward-mace", name: "Mercyward Mace", slot: "weapon", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3 }, damageType: "melee", damage: 5 },
  { id: "mercyward-mail", name: "Mercyward Mail", slot: "chest", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 4, attributes: { charisma: 3 } },
  { id: "mercyward-chain-leggings", name: "Mercyward Chain Leggings", slot: "legs", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { agility: 2 } },
  { id: "mercyward-mail-boots", name: "Mercyward Mail Boots", slot: "feet", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { agility: 2 } },
  { id: "mercyward-ring", name: "Mercyward Ring", slot: "finger", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3, agility: 2 } },
  { id: "mercyward-consecrated-mace", name: "Mercyward Consecrated Mace", slot: "weapon", allowedClasses: ["cleric"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { charisma: 5, agility: 3 }, damageType: "melee", damage: 8 },
  // Spiritroot
  { id: "spiritroot-hide-hood", name: "Spiritroot Hide Hood", slot: "head", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 1, attributes: { charisma: 3 } },
  { id: "spiritroot-totem-staff", name: "Spiritroot Totem Staff", slot: "weapon", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 1, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3 }, damageType: "ranged", damage: 5 },
  { id: "spiritroot-hide-vest", name: "Spiritroot Hide Vest", slot: "chest", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 3, attributes: { wisdom: 3 } },
  { id: "spiritroot-hide-leggings", name: "Spiritroot Hide Leggings", slot: "legs", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 2, attributes: { charisma: 2 } },
  { id: "spiritroot-moccasins", name: "Spiritroot Moccasins", slot: "feet", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 2, rarity: "common", sellPrice: 75, armor: 1, attributes: { agility: 3 } },
  { id: "spiritroot-ring", name: "Spiritroot Ring", slot: "finger", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "common", sellPrice: 75, armor: 0, attributes: { charisma: 3, agility: 2 } },
  { id: "spiritroot-ancestor-staff", name: "Spiritroot Ancestor Staff", slot: "weapon", allowedClasses: ["shamon"], factions: COMPUTER_AND_FRONTIERS, dropLevel: 3, rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { charisma: 5, wisdom: 3 }, damageType: "ranged", damage: 8 },
  // Crypt-forged level-four gear: stronger effects and a higher resale tier.
  { id: "crypt-warden-helm", name: "Crypt Warden Helm", slot: "head", allowedClasses: ALL_CLASSES, factions: UNDEAD_FACTION, dropLevel: 4, rarity: "common", sellPrice: 125, armor: 5, attributes: { stamina: 5, fortitude: 3 } },
  { id: "graveguard-plate", name: "Graveguard Plate", slot: "chest", allowedClasses: ALL_CLASSES, factions: UNDEAD_FACTION, dropLevel: 4, rarity: "common", sellPrice: 125, armor: 9, attributes: { stamina: 6 } },
  { id: "wraithstep-boots", name: "Wraithstep Boots", slot: "feet", allowedClasses: ALL_CLASSES, factions: UNDEAD_FACTION, dropLevel: 4, rarity: "common", sellPrice: 125, armor: 3, attributes: { agility: 6, focus: 3 } },
  { id: "soulbound-band", name: "Soulbound Band", slot: "finger", allowedClasses: ALL_CLASSES, factions: UNDEAD_FACTION, dropLevel: 4, rarity: "uncommon", sellPrice: 250, armor: 0, attributes: { wisdom: 7, focus: 7, intelligence: 5 }, damageType: "ranged", damage: 12 },
  { id: "bonecrown-scepter", name: "Bonecrown Scepter", slot: "weapon", allowedClasses: ALL_CLASSES, factions: UNDEAD_FACTION, dropLevel: 4, rarity: "uncommon", sellPrice: 250, armor: 0, attributes: { wisdom: 7, intelligence: 7 }, damageType: "ranged", damage: 14 },
  { id: "soulreaver-greatblade", name: "Soulreaver Greatblade", slot: "weapon", allowedClasses: ALL_CLASSES, factions: UNDEAD_FACTION, dropLevel: 4, rarity: "uncommon", sellPrice: 250, armor: 0, attributes: { strength: 8, dexterity: 6 }, damageType: "melee", damage: 14 },
  // Keep these retired items readable/equippable in older saves, but out of current reward pools.
  { id: "wayfarer-signet", name: "Wayfarer Signet", slot: "finger", allowedClasses: ALL_CLASSES, factions: [], rarity: "uncommon", sellPrice: 150, armor: 0, attributes: { focus: 5 } },
  { id: "wayfarer-mantle", name: "Wayfarer Mantle", slot: "chest", allowedClasses: ALL_CLASSES, factions: [], rarity: "uncommon", sellPrice: 150, armor: 5, attributes: { stamina: 4 } },
  // Bastion
  { id: "bastion-greathelm", name: "Bastion Greathelm", slot: "head", expansionLine: "bastion", allowedClasses: FRONTLINE, factions: SPIRE, ...EXPANSION_GEAR_TIERS.head, armor: 3, attributes: { stamina: 2 } },
  { id: "bastion-warhammer", name: "Bastion Warhammer", slot: "weapon", expansionLine: "bastion", allowedClasses: FRONTLINE, factions: SPIRE, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { stamina: 2, strength: 1 }, damageType: "melee", damage: 5 },
  { id: "bastion-breastplate", name: "Bastion Breastplate", slot: "chest", expansionLine: "bastion", allowedClasses: FRONTLINE, factions: SPIRE, ...EXPANSION_GEAR_TIERS.chest, armor: 5, attributes: { stamina: 3 } },
  { id: "bastion-legplates", name: "Bastion Legplates", slot: "legs", expansionLine: "bastion", allowedClasses: FRONTLINE, factions: SPIRE, ...EXPANSION_GEAR_TIERS.legs, armor: 3, attributes: { stamina: 2 } },
  { id: "bastion-sabatons", name: "Bastion Sabatons", slot: "feet", expansionLine: "bastion", allowedClasses: FRONTLINE, factions: SPIRE, ...EXPANSION_GEAR_TIERS.feet, armor: 2, attributes: { stamina: 2 } },
  { id: "bastion-signet", name: "Bastion Signet", slot: "finger", expansionLine: "bastion", allowedClasses: FRONTLINE, factions: SPIRE, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { stamina: 4 } },
  // Everliving
  { id: "everliving-circlet", name: "Everliving Circlet", slot: "head", expansionLine: "everliving", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { fortitude: 2 } },
  { id: "everliving-oak-staff", name: "Everliving Oak Staff", slot: "weapon", expansionLine: "everliving", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { fortitude: 2, stamina: 1 } },
  { id: "everliving-vestments", name: "Everliving Vestments", slot: "chest", expansionLine: "everliving", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { fortitude: 2, stamina: 1 } },
  { id: "everliving-leggings", name: "Everliving Leggings", slot: "legs", expansionLine: "everliving", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { fortitude: 2 } },
  { id: "everliving-boots", name: "Everliving Boots", slot: "feet", expansionLine: "everliving", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { fortitude: 2 } },
  { id: "everliving-ring", name: "Everliving Ring", slot: "finger", expansionLine: "everliving", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { fortitude: 3, stamina: 1 } },
  // Wellspring
  { id: "wellspring-cowl", name: "Wellspring Cowl", slot: "head", expansionLine: "wellspring", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { focus: 1, intelligence: 1 } },
  { id: "wellspring-wand", name: "Wellspring Wand", slot: "weapon", expansionLine: "wellspring", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { focus: 2 }, damageType: "ranged", damage: 3 },
  { id: "wellspring-robes", name: "Wellspring Robes", slot: "chest", expansionLine: "wellspring", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { focus: 2 } },
  { id: "wellspring-leggings", name: "Wellspring Leggings", slot: "legs", expansionLine: "wellspring", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { focus: 2 } },
  { id: "wellspring-slippers", name: "Wellspring Slippers", slot: "feet", expansionLine: "wellspring", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { focus: 1, intelligence: 1 } },
  { id: "wellspring-ring", name: "Wellspring Ring", slot: "finger", expansionLine: "wellspring", allowedClasses: ALL_CLASSES, factions: SPIRE, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { focus: 2, intelligence: 2 } },
  // Lightbringer
  { id: "lightbringer-mitre", name: "Lightbringer Mitre", slot: "head", expansionLine: "lightbringer", allowedClasses: HEALERS, factions: SPIRE, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { charisma: 1, intelligence: 1 } },
  { id: "lightbringer-scepter", name: "Lightbringer Scepter", slot: "weapon", expansionLine: "lightbringer", allowedClasses: HEALERS, factions: SPIRE, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { charisma: 2 } },
  { id: "lightbringer-vestments", name: "Lightbringer Vestments", slot: "chest", expansionLine: "lightbringer", allowedClasses: HEALERS, factions: SPIRE, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { charisma: 1, stamina: 1 } },
  { id: "lightbringer-leggings", name: "Lightbringer Leggings", slot: "legs", expansionLine: "lightbringer", allowedClasses: HEALERS, factions: SPIRE, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { charisma: 1, intelligence: 1 } },
  { id: "lightbringer-sandals", name: "Lightbringer Sandals", slot: "feet", expansionLine: "lightbringer", allowedClasses: HEALERS, factions: SPIRE, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { charisma: 1, focus: 1 } },
  { id: "lightbringer-ring", name: "Lightbringer Ring", slot: "finger", expansionLine: "lightbringer", allowedClasses: HEALERS, factions: SPIRE, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { charisma: 2, intelligence: 1 } },
  // Bloodreaver
  { id: "bloodreaver-helm", name: "Bloodreaver Helm", slot: "head", expansionLine: "bloodreaver", allowedClasses: MARTIAL, factions: BANDITS, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { strength: 3 } },
  { id: "bloodreaver-axe", name: "Bloodreaver Axe", slot: "weapon", expansionLine: "bloodreaver", allowedClasses: MARTIAL, factions: BANDITS, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { strength: 3 }, damageType: "melee", damage: 5 },
  { id: "bloodreaver-harness", name: "Bloodreaver Harness", slot: "chest", expansionLine: "bloodreaver", allowedClasses: MARTIAL, factions: BANDITS, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { strength: 3 } },
  { id: "bloodreaver-legguards", name: "Bloodreaver Legguards", slot: "legs", expansionLine: "bloodreaver", allowedClasses: MARTIAL, factions: BANDITS, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { strength: 3 } },
  { id: "bloodreaver-boots", name: "Bloodreaver Boots", slot: "feet", expansionLine: "bloodreaver", allowedClasses: MARTIAL, factions: BANDITS, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { strength: 2 } },
  { id: "bloodreaver-ring", name: "Bloodreaver Ring", slot: "finger", expansionLine: "bloodreaver", allowedClasses: MARTIAL, factions: BANDITS, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { strength: 4 } },
  // Nightstalker
  { id: "nightstalker-hood", name: "Nightstalker Hood", slot: "head", expansionLine: "nightstalker", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { dexterity: 3 } },
  { id: "nightstalker-blade", name: "Nightstalker Blade", slot: "weapon", expansionLine: "nightstalker", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { dexterity: 3, strength: 1 }, damageType: "melee", damage: 4 },
  { id: "nightstalker-jerkin", name: "Nightstalker Jerkin", slot: "chest", expansionLine: "nightstalker", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { dexterity: 3 } },
  { id: "nightstalker-leggings", name: "Nightstalker Leggings", slot: "legs", expansionLine: "nightstalker", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { dexterity: 3 } },
  { id: "nightstalker-boots", name: "Nightstalker Boots", slot: "feet", expansionLine: "nightstalker", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { dexterity: 3 } },
  { id: "nightstalker-ring", name: "Nightstalker Ring", slot: "finger", expansionLine: "nightstalker", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { dexterity: 5 } },
  // Windrunner
  { id: "windrunner-hood", name: "Windrunner Hood", slot: "head", expansionLine: "windrunner", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { agility: 2 } },
  { id: "windrunner-shortsword", name: "Windrunner Shortsword", slot: "weapon", expansionLine: "windrunner", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { agility: 2 }, damageType: "melee", damage: 4 },
  { id: "windrunner-tunic", name: "Windrunner Tunic", slot: "chest", expansionLine: "windrunner", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { agility: 3 } },
  { id: "windrunner-leggings", name: "Windrunner Leggings", slot: "legs", expansionLine: "windrunner", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { agility: 2, stamina: 1 } },
  { id: "windrunner-boots", name: "Windrunner Boots", slot: "feet", expansionLine: "windrunner", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { agility: 3 } },
  { id: "windrunner-ring", name: "Windrunner Ring", slot: "finger", expansionLine: "windrunner", allowedClasses: ALL_CLASSES, factions: BANDITS, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { agility: 4 } },
  // Spellthief
  { id: "spellthief-cowl", name: "Spellthief Cowl", slot: "head", expansionLine: "spellthief", allowedClasses: SPELLCASTERS, factions: BANDITS, ...EXPANSION_GEAR_TIERS.head, armor: 1, attributes: { wisdom: 2 } },
  { id: "spellthief-staff", name: "Spellthief Staff", slot: "weapon", expansionLine: "spellthief", allowedClasses: SPELLCASTERS, factions: BANDITS, ...EXPANSION_GEAR_TIERS.weapon, armor: 0, attributes: { wisdom: 3 }, damageType: "ranged", damage: 5 },
  { id: "spellthief-robes", name: "Spellthief Robes", slot: "chest", expansionLine: "spellthief", allowedClasses: SPELLCASTERS, factions: BANDITS, ...EXPANSION_GEAR_TIERS.chest, armor: 2, attributes: { wisdom: 3 } },
  { id: "spellthief-leggings", name: "Spellthief Leggings", slot: "legs", expansionLine: "spellthief", allowedClasses: SPELLCASTERS, factions: BANDITS, ...EXPANSION_GEAR_TIERS.legs, armor: 1, attributes: { wisdom: 2 } },
  { id: "spellthief-slippers", name: "Spellthief Slippers", slot: "feet", expansionLine: "spellthief", allowedClasses: SPELLCASTERS, factions: BANDITS, ...EXPANSION_GEAR_TIERS.feet, armor: 1, attributes: { wisdom: 2 } },
  { id: "spellthief-ring", name: "Spellthief Ring", slot: "finger", expansionLine: "spellthief", allowedClasses: SPELLCASTERS, factions: BANDITS, ...EXPANSION_GEAR_TIERS.finger, armor: 0, attributes: { wisdom: 4 } },
] satisfies GearItemDefinition[];

export const GEAR: GearItem[] = GEAR_CATALOG;

export function gearById(id: GearItemId | undefined): GearItem | undefined {
  return id ? GEAR.find((item) => item.id === id) : undefined;
}

/** Store gear costs twice its resale value, preserving the catalog's rarity tiers. */
export function gearPurchasePrice(item: GearItem): number {
  return item.sellPrice * 2;
}

export function canEquipGear(item: GearItem, classId: ClassId, slot: GearSlot): boolean {
  return gearSlots(item).includes(slot) && item.allowedClasses.includes(classId);
}

export function gearSlotLabel(item: GearItem): string {
  return gearSlots(item).join(" / ");
}

export function gearSlots(item: GearItem): GearSlot[] {
  return item.occupiesSlots ?? [item.slot];
}

export function eligibleGearForFaction(faction: FactionId, classIds: Iterable<ClassId>, level: number, source: "reward" | "merchant" = "reward"): GearItem[] {
  const classes = new Set(classIds);
  return GEAR.filter((item) =>
    (source === "reward" || !item.expansionLine) &&
    (item.dropLevel ?? 1) <= level &&
    item.factions.includes(faction) &&
    item.allowedClasses.some((classId) => classes.has(classId)),
  );
}

/** Prefer gear the company does not already own; reuse the eligible pool only after it is exhausted. */
export function preferUnownedGear(items: GearItem[], itemStash: readonly GearItemId[] = [], equippedIds: Iterable<GearItemId | undefined> = []): GearItem[] {
  const owned = new Set<GearItemId>([...itemStash, ...equippedIds].filter((id): id is GearItemId => Boolean(id)));
  const fresh = items.filter((item) => !owned.has(item.id));
  return fresh.length ? fresh : items;
}

/** Favor the latest available tier while applying the room's per-item rarity weights. */
export function pickTreasureGear(items: GearItem[], level: number, commonWeight = 2, uncommonWeight = 1): GearItem | undefined {
  if (!items.length) return undefined;
  const safeCommonWeight = Math.max(0, commonWeight);
  const safeUncommonWeight = Math.max(0, uncommonWeight);
  const latestTier = Math.min(4, level);
  const weights = items.map((item) => {
    const rarityWeight = item.rarity === "common" ? safeCommonWeight : safeUncommonWeight;
    return rarityWeight * ((item.dropLevel ?? 1) === latestTier ? 2 : 1);
  });
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) return items[Math.floor(Math.random() * items.length)];
  let ticket = Math.random() * totalWeight;
  for (let index = 0; index < items.length; index += 1) {
    ticket -= weights[index]!;
    if (ticket < 0) return items[index];
  }
  return items.at(-1);
}

/** Apply pool and line weights only after eligibility, ownership and offer exclusions. */
export function pickRewardGear(items: GearItem[], level: number, commonWeight = 2, uncommonWeight = 1): GearItem | undefined {
  const lines = new Map<ExpansionGearLine, GearItem[]>();
  const legacy: GearItem[] = [];
  for (const item of items) {
    if (!item.expansionLine) {
      legacy.push(item);
      continue;
    }
    const line = lines.get(item.expansionLine) ?? [];
    line.push(item);
    lines.set(item.expansionLine, line);
  }
  if (!lines.size || (legacy.length && Math.random() >= EXPANSION_GEAR_WEIGHT)) {
    return pickTreasureGear(legacy, level, commonWeight, uncommonWeight);
  }
  const eligibleLines = [...lines.values()];
  const line = eligibleLines.length === 1 ? eligibleLines[0]! : eligibleLines[Math.floor(Math.random() * eligibleLines.length)]!;
  return pickTreasureGear(line, level, commonWeight, uncommonWeight);
}

export function equippedGear(fighter: { equipment?: Partial<Record<GearSlot, GearItemId>> }): GearItem[] {
  return Object.values(fighter.equipment ?? {}).flatMap((id) => {
    const item = gearById(id);
    return item ? [item] : [];
  });
}

export function gearAdjustedPoints(points: Points, fighter: { equipment?: Partial<Record<GearSlot, GearItemId>> }): Points {
  const adjusted = { ...points };
  for (const item of equippedGear(fighter)) {
    for (const [attribute, bonus] of Object.entries(item.attributes ?? {}) as [Attribute, number][]) adjusted[attribute] += bonus;
  }
  return adjusted;
}

export function gearArmor(fighter: { equipment?: Partial<Record<GearSlot, GearItemId>> }): number {
  return equippedGear(fighter).reduce((total, item) => total + item.armor, 0);
}

export function gearDamage(fighter: { equipment?: Partial<Record<GearSlot, GearItemId>> }, kind: "melee" | "ranged"): number {
  return equippedGear(fighter).reduce((total, item) => total + (item.damageType === kind ? item.damage ?? 0 : 0), 0);
}

export function gearDescription(item: GearItem): string {
  const effects = [
    item.armor > 0 ? `${item.armor} Armor` : "",
    ...Object.entries(item.attributes ?? {}).map(([attribute, bonus]) => `+${bonus} ${attribute}`),
    item.damageType && item.damage ? `+${item.damage} ${item.damageType} damage` : "",
  ].filter(Boolean);
  return effects.join(" · ");
}
