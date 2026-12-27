import { signatureUnlocked } from "./bodyguard";
import { currentMana } from "./expeditionResources";
import { ascensionCardOffers } from "./ascensionDeck";
import { ASCENSION_PLAYTEST, recordAscensionVictory, recordStandardVictory } from "./ascension";
import { characterLevel, experienceAward, FACTION_LEVEL, fighterGearStats, pointsOnLevel, ROOMS_PER_LEVEL, VICTORY_XP, xpRequired } from "./data";
import type { BossReward, CardKind, ClassId, Combatant, FactionId, Fighter, GearItemId, PotionId, Profile } from "./types";
import { eligibleGearForFaction, GEAR, pickRewardGear, preferUnownedGear } from "./items";

function freshGearFor(profile: Profile, items: ReturnType<typeof eligibleGearForFaction>) {
  return preferUnownedGear(items, profile.itemStash, profile.fighters.flatMap((fighter) => Object.values(fighter.equipment ?? {})));
}

const BOSS_CARD_CLASSES: Partial<Record<CardKind, ClassId[]>> = {
  "take-blood": ["necromancer"],
  resurrect: ["cleric", "shamon", "necromancer"],
  grappling: ["warrior", "paladin"],
  enfeeble: ["shamon"],
  backstab: ["rogue"],
  "piercing-wind": ["ranger"],
  "old-toby": ["warrior", "paladin", "rogue", "ranger", "wizard", "necromancer", "cleric", "shamon"],
  "scorching-wave": ["wizard"],
};

function bossRewardFor(profile: Profile, allies: Combatant[], faction: FactionId, lootLevel: number): BossReward | undefined {
  const inParty = profile.fighters.filter((fighter) => fighter.slot != null);
  const party = inParty.length ? inParty : profile.fighters.filter((fighter) => allies.some((ally) => ally.id === fighter.id));
  if (!party.length) return undefined;
  const classIds = new Set(party.map((fighter) => fighter.classId));
  const eligibleGear = freshGearFor(profile, eligibleGearForFaction(faction, classIds, lootLevel));
  const cards = Object.entries(BOSS_CARD_CLASSES).flatMap(([kind, allowed]) => {
    const classOptions = (allowed ?? []).filter((classId) => classIds.has(classId));
    return classOptions.length ? [{ kind: kind as CardKind, classOptions }] : [];
  });
  if (!eligibleGear.length || !cards.length) return undefined;
  const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;
  const potionIds: PotionId[] = ["heal", "fortitude", "mana-juice", "sleep"];
  const card = pick(cards);
  const bossGear = pickRewardGear(eligibleGear, lootLevel, 1, 2);
  if (!bossGear) return undefined;
  return { itemId: bossGear.id, potionId: pick(potionIds), cardKind: card.kind, cardClassId: pick(card.classOptions) };
}

function gearChoices(items: ReturnType<typeof eligibleGearForFaction>, lootLevel: number, commonWeight: number, count = 2): GearItemId[] {
  const remaining = [...items];
  const choices: GearItemId[] = [];
  while (remaining.length && choices.length < count) {
    const picked = pickRewardGear(remaining, lootLevel, commonWeight);
    if (!picked) break;
    choices.push(picked.id);
    remaining.splice(remaining.findIndex((item) => item.id === picked.id), 1);
  }
  return choices;
}

const ROOM_PURSE = [0, 150, 200, 250, 300, 400];

/** Room purses on level 1. Each later level adds 10% of that room's base. */
export function roomReward(level: number, room: number): { credits: number; tonic: boolean } {
  const safeRoom = Math.min(5, Math.max(1, Math.floor(room) || 1));
  const safeLevel = Math.max(1, Math.floor(level));
  const base = ROOM_PURSE[safeRoom] ?? 150;
  const credits = Math.round(base * (1 + 0.1 * (safeLevel - 1)));
  return { credits, tonic: safeRoom === 3 || safeRoom === ROOMS_PER_LEVEL };
}

export function grantXp(fighter: Fighter, amount: number): { fighter: Fighter; levels: number; points: number } {
  if (amount <= 0) return { fighter, levels: 0, points: 0 };
  let level = characterLevel(fighter);
  let xp = Math.max(0, Math.floor(fighter.xp ?? 0)) + amount;
  let levels = 0;
  let points = 0;
  for (let guard = 0; guard < CHARACTER_CAP; guard += 1) {
    const need = xpRequired(level);
    if (need == null || xp < need) break;
    xp -= need;
    level += 1;
    levels += 1;
    points += pointsOnLevel(level);
  }
  if (xpRequired(level) == null) xp = 0;
  return { fighter: { ...fighter, level, xp, unspent: fighter.unspent + points }, levels, points };
}

const CHARACTER_CAP = 12;

function describeXp(gains: { name: string; amount: number; level: number; levels: number; points: number }[]): string {
  if (gains.length === 0) return "";
  if (gains.every((gain) => gain.amount === gains[0]?.amount && gain.levels === 0)) {
    return gains[0]?.amount
      ? `Each fighter in the room gains ${gains[0].amount} experience.`
      : "Every fighter in the room is too far above this faction. The experience does not count.";
  }
  const bits = gains.map((gain) => {
    if (gain.amount <= 0) return `${gain.name} is too far above this faction`;
    if (gain.levels > 0) {
      const gift = gain.points > 0 ? `, and ${gain.points} class points are available in the Training Hall` : "";
      return `${gain.name} gains ${gain.amount} and reaches level ${gain.level}${gift}`;
    }
    return `${gain.name} gains ${gain.amount}`;
  });
  return `${bits.join(". ")}.`;
}

export function applyVictory(
  profile: Profile,
  allies: Combatant[],
  stolen = 0,
  faction: FactionId = "computer",
  pilfered = 0,
): { profile: Profile; credits: number; tonic: boolean; ascended: boolean; prize: string; xp: string; equipmentChoices: GearItemId[] } {
  const ascensionLevel = profile.runTree?.ascensionLevel;
  const reward = roomReward(profile.campaignLevel, profile.room);
  const currentRunNode = profile.runTree?.nodes.find((node) => node.id === profile.runTree?.currentNodeId);
  const fightKind = currentRunNode?.kind ?? "fight";
  const isRewardFight = fightKind === "fight" || fightKind === "elite";
  const isElite = fightKind === "elite";
  const isBoss = fightKind === "boss" || (!profile.runTree && profile.room >= ROOMS_PER_LEVEL);
  const party = profile.fighters.filter((fighter) => fighter.slot != null && allies.some((ally) => ally.id === fighter.id));
  const partyClasses = new Set((party.length ? party : profile.fighters).map((fighter) => fighter.classId));
  const lootLevel = currentRunNode?.level ?? Math.max(profile.campaignLevel, FACTION_LEVEL[faction]);
  const factionGear = freshGearFor(profile, eligibleGearForFaction(faction, partyClasses, lootLevel));
  const bossReward = isBoss && !ascensionLevel ? bossRewardFor(profile, allies, faction, lootLevel) : undefined;
  const summitGear = isBoss && ascensionLevel ? pickRewardGear(factionGear, lootLevel, 1, 2) : undefined;
  const equipmentChoices = isRewardFight ? gearChoices(factionGear, lootLevel, isElite ? 1 : 2) : [];
  const eliteCards = ascensionLevel && isElite ? ascensionCardOffers(profile.fighters, 3, signatureUnlocked(profile, "bodyguard")) : [];
  const credits = reward.credits + Math.max(0, stolen);
  const finished = profile.runTree
    ? currentRunNode?.level === 10 && currentRunNode.kind === "boss"
    : profile.room >= ROOMS_PER_LEVEL;
  const ascension = finished
    ? ascensionLevel ? recordAscensionVictory(profile.ascension, faction, ascensionLevel) : recordStandardVictory(profile.ascension, faction)
    : profile.ascension;
  const relicRank = !ASCENSION_PLAYTEST && ascensionLevel && finished && ascension !== profile.ascension
    ? ascensionLevel : undefined;
  const gains: { name: string; amount: number; level: number; levels: number; points: number }[] = [];
  const fighters = profile.fighters.map((fighter) => {
    const levelBefore = characterLevel(fighter);
    const statsBefore = fighterGearStats(fighter);
    const unit = allies.find((ally) => ally.id === fighter.id);
    let hp = fighter.hp;
    if (unit) hp = unit.alive ? Math.min(statsBefore.hp, unit.hp) : Math.max(1, unit.recovery || 1);
    let next = fighter;
    if (unit && !ascensionLevel) {
      const amount = experienceAward(levelBefore, FACTION_LEVEL[faction], VICTORY_XP[faction]);
      const granted = grantXp(fighter, amount);
      next = granted.fighter;
      gains.push({ name: fighter.name, amount, level: characterLevel(next), levels: granted.levels, points: granted.points });
    }
    const statsAfter = fighterGearStats(next);
    hp = Math.min(statsAfter.hp, hp + Math.max(0, statsAfter.hp - statsBefore.hp));
    return { ...next, hp, mana: currentMana({ ...next, mana: unit?.mana ?? fighter.mana ?? statsBefore.mana }, statsAfter.mana) };
  });
  const prizeParts: string[] = [];
  if (equipmentChoices.length) {
    const choiceNames = equipmentChoices.map((id) => GEAR.find((item) => item.id === id)?.name ?? "gear");
    prizeParts.push(`Choose one piece of equipment: ${choiceNames.join(" or ")}`);
  }
  if (isBoss) prizeParts.push(ascensionLevel
    ? "Summit cache awaits: choose equipment or 250 credits"
    : "Boss cache awaits: choose one piece of gear, one 250-credit card, or 250 credits");
  const prize = prizeParts.length ? `Fight rewards: ${prizeParts.join(" · ")}.` : "";
  const deck = profile.deck;
  return {
    credits,
    tonic: reward.tonic,
    ascended: finished,
    prize,
    xp: describeXp(gains),
    equipmentChoices,
    profile: {
      ...profile,
      credits: profile.credits + credits + Math.max(0, Math.floor(pilfered)),
      tonics: profile.tonics + (reward.tonic ? 1 : 0),
      wins: profile.wins + 1,
      tended: false,
      room: profile.runTree ? profile.room : finished ? 1 : profile.room + 1,
      fighters,
      deck,
      ascension,
      runTree: ascensionLevel && currentRunNode && profile.runTree ? {
        ...profile.runTree,
        completedNodeIds: [...new Set([...profile.runTree.completedNodeIds, currentRunNode.id])],
        ascensionReward: finished ? { kind: "summit", choices: summitGear ? [summitGear.id] : [], relicRank }
          : equipmentChoices.length || eliteCards.length ? { kind: "gear", choices: equipmentChoices, cards: eliteCards.length ? eliteCards : undefined } : undefined,
      } : profile.runTree,
      bossReward: finished && bossReward ? bossReward : finished ? undefined : profile.bossReward,
      banditPrize: profile.banditPrize,
      prizeNote: prize,
      updatedAt: Date.now(),
    },
  };
}

export function applyDefeat(profile: Profile, allies: Combatant[]): { profile: Profile; penalty: number } {
  const penalty = Math.min(profile.credits, 8 * profile.campaignLevel);
  const fighters = profile.fighters.map((fighter) => {
    const unit = allies.find((ally) => ally.id === fighter.id);
    if (!unit) return fighter;
    const stats = fighterGearStats(fighter);
    const floor = Math.max(1, Math.round(stats.hp * 0.35));
    const standing = unit.alive ? Math.min(stats.hp, unit.hp) : 0;
    return { ...fighter, hp: Math.max(floor, standing), mana: currentMana({ ...fighter, mana: unit.mana }, stats.mana) };
  });
  return {
    penalty,
    profile: {
      ...profile,
      credits: profile.credits - penalty,
      losses: profile.losses + 1,
      tended: false,
      fighters,
      updatedAt: Date.now(),
    },
  };
}
