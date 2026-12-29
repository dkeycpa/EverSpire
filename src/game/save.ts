import { colossusReward, colossusRewardsUnlocked, isSupportCard } from "./sustainedSupport";
import { type SignatureAccess } from "./bodyguard";
import { readCombatReport } from "./combatReport";
import { readEliteBattle, readEliteRecords } from "./eliteBoss";
import { readEnemyLedger } from "./enemyLedger";
import { preserveDealerOwnership } from "./relics";
import { ascensionCardOffers, eligibleAscensionCards, normalizeAscensionDeck } from "./ascensionDeck";
import { CARD_KINDS, cardRankForKind, CLASSES, emptyBackpack, emptyPoints, emptyPotionStock, fighterGearStats, PARTY_SIZE, startingDeck } from "./data";
import { ASCENSION_MAX_LEVEL, ASCENSION_PLAYTEST, normalizeAscension } from "./ascension";
import { parseStatKey } from "./stats";
import type { Backpack, BossReward, CardInst, CardKind, CardTally, ClassId, FactionId, FightRecord, FightStats, Fighter, FighterSlot, GearItemId, GearSlot, Points, PotionId, Profile, RoomKind, RunRoomStats, RunStats, RunTree } from "./types";
import { canEquipGear, GEAR, gearById, gearSlots } from "./items";
import { ATTRIBUTES, CLASS_IDS, GEAR_SLOTS } from "./types";

const STANDARD_KEY = "everspire.save.v1";
const KEY = ASCENSION_PLAYTEST ? "everspire.fighter-balance-playtest.v1" : STANDARD_KEY;

export function readStandardLedgerForPlaytest(): string | null {
  if (!ASCENSION_PLAYTEST || typeof localStorage === "undefined") return null;
  try {
    return localStorage.getItem(STANDARD_KEY);
  } catch {
    return null;
  }
}

function asFightStats(value: unknown): FightStats | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const keys: (keyof FightStats)[] = ["rounds", "enemiesDowned", "heroesDowned", "damageGivenHit", "damageGivenBlocked", "damageGivenMissed", "damageReceivedHit", "damageReceivedBlocked", "damageReceivedMissed", "mending"];
  return Object.fromEntries(keys.map((key) => [key, typeof raw[key] === "number" && raw[key] > 0 ? Math.floor(raw[key] as number) : 0])) as FightStats;
}

function asFightRecords(value: unknown): FightRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const raw = entry as Record<string, unknown>;
    const stats = asFightStats(raw.stats);
    const faction = raw.faction;
    const validFaction = faction === "computer" || faction === "bandit" || faction === "goblin" || faction === "undead";
    const kind = raw.kind;
    const validKind = kind === "fight" || kind === "elite" || kind === "boss" || kind === "rest" || kind === "store" || kind === "treasure";
    const outcome = raw.outcome;
    if (!stats || !validFaction || !validKind || (outcome !== "victory" && outcome !== "defeat" && outcome !== "retreated")) return [];
    return [{
      mode: raw.mode === "ascension" ? "ascension" as const : undefined,
      faction: faction as FactionId,
      level: typeof raw.level === "number" ? Math.max(1, Math.min(10, Math.floor(raw.level))) : 1,
      combatRoom: typeof raw.combatRoom === "number" ? Math.max(1, Math.min(10, Math.floor(raw.combatRoom))) : 1,
      kind: kind as RoomKind,
      outcome: outcome as FightRecord["outcome"],
      stats,
      log: Array.isArray(raw.log) ? raw.log.filter((line): line is string => typeof line === "string").slice(-500) : [],
    }];
  }).slice(-100);
}

function asRunTree(value: unknown, savedFaction: FactionId, fighters: Fighter[], signatureAccess: SignatureAccess): RunTree | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.nodes)) return undefined;
  const ascensionLevel = typeof raw.ascensionLevel === "number"
    && Number.isInteger(raw.ascensionLevel) && raw.ascensionLevel >= 1 && raw.ascensionLevel <= ASCENSION_MAX_LEVEL
    ? raw.ascensionLevel : undefined;
  const eligible = ascensionLevel ? eligibleAscensionCards(fighters, false, signatureAccess) : [];
  const validOffer = (value: unknown): value is CardKind => isCardKind(value) && eligible.includes(value);
  const kinds: RoomKind[] = ["fight", "elite", "rest", "store", "treasure", "boss"];
  const nodes = raw.nodes.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const node = entry as Record<string, unknown>;
    if (typeof node.id !== "string" || typeof node.level !== "number" || !kinds.includes(node.kind as RoomKind)) return [];
    return [{
      id: node.id,
      level: Math.max(1, Math.min(10, Math.floor(node.level))),
      kind: node.kind as RoomKind,
      links: Array.isArray(node.links) ? node.links.filter((id): id is string => typeof id === "string") : [],
      hidden: Boolean(node.hidden),
      ascensionStoreCards: ascensionLevel && Array.isArray(node.ascensionStoreCards) ? node.ascensionStoreCards.flatMap((offer, index, all) => {
        if (!offer || typeof offer !== "object" || !validOffer(offer.kind) || all.findIndex((entry) => entry?.kind === offer.kind) !== index) return [];
        return [{ kind: offer.kind, bought: offer.bought === true }];
      }).slice(0, 3) : undefined,
      ascensionTreasureCard: validOffer(node.ascensionTreasureCard) ? node.ascensionTreasureCard : undefined,
      storeCardId: isCardKind(node.storeCardId) ? node.storeCardId : undefined,
      storeCardBought: Boolean(node.storeCardBought),
      storeGearId: GEAR.some((item) => item.id === node.storeGearId) ? node.storeGearId as GearItemId : undefined,
      storeGearBought: Boolean(node.storeGearBought),
      rewardItemId: GEAR.some((item) => item.id === node.rewardItemId) ? node.rewardItemId as GearItemId : undefined,
      rewardPotionId: isPotionId(node.rewardPotionId) ? node.rewardPotionId : undefined,
      rewardClaimed: Boolean(node.rewardClaimed),
      fightStats: asFightStats(node.fightStats),
    }];
  });
  if (nodes.length < 10) return undefined;
  // Keep saved room visibility, including valid legacy maps with extra unknowns.
  for (const node of nodes) {
    node.hidden = node.level >= 4 && node.level <= 9 && node.kind !== "boss" && node.hidden;
  }
  const ids = new Set(nodes.map((node) => node.id));
  for (const node of nodes) node.links = node.links.filter((id) => ids.has(id));
  const validId = (id: unknown) => typeof id === "string" && ids.has(id) ? id : null;
  const tree: RunTree = {
    ascensionLevel,
    ascensionDeck: ascensionLevel ? normalizeAscensionDeck(raw.ascensionDeck, fighters, ascensionLevel, signatureAccess) : undefined,
    faction: raw.faction === "computer" || raw.faction === "bandit" || raw.faction === "goblin" || raw.faction === "undead" ? raw.faction : savedFaction,
    nodes,
    currentLevel: Math.max(0, Math.min(10, typeof raw.currentLevel === "number" ? Math.floor(raw.currentLevel) : 0)),
    currentNodeId: validId(raw.currentNodeId),
    selectedNodeId: validId(raw.selectedNodeId),
    completedNodeIds: Array.isArray(raw.completedNodeIds)
      ? raw.completedNodeIds.filter((id): id is string => typeof id === "string" && ids.has(id))
      : [],
  };
  const current = nodes.find((node) => node.id === tree.currentNodeId);
  if (!ascensionLevel && current && (current.kind === "fight" || current.kind === "elite")
    && tree.completedNodeIds.includes(current.id) && Array.isArray(raw.standardGearReward)) {
    const choices = [...new Set(raw.standardGearReward.filter((id): id is GearItemId => Boolean(gearById(id))))].slice(0, 2);
    if (choices.length) tree.standardGearReward = choices;
  }
  if (ascensionLevel && current?.kind === "treasure" && !current.rewardClaimed && !current.ascensionTreasureCard) {
    current.ascensionTreasureCard = ascensionCardOffers(fighters, 1, signatureAccess)[0];
  }
  if (ascensionLevel && tree.currentNodeId && tree.completedNodeIds.includes(tree.currentNodeId)
    && raw.ascensionReward && typeof raw.ascensionReward === "object") {
    const reward = raw.ascensionReward as Record<string, unknown>;
    const node = nodes.find((entry) => entry.id === tree.currentNodeId);
    const choices = Array.isArray(reward.choices) ? reward.choices.filter((id): id is GearItemId => Boolean(gearById(id))) : [];
    const cards = node?.kind === "elite"
      ? Array.isArray(reward.cards) ? [...new Set(reward.cards.filter(validOffer))].slice(0, 3)
        : !raw.ascensionDeck ? ascensionCardOffers(fighters, 3, signatureAccess) : []
      : [];
    if (reward.kind === "summit" && node?.kind === "boss" && node.level === 10) {
      tree.ascensionReward = {
        kind: "summit", choices: choices.slice(0, 1),
        relicRank: !ASCENSION_PLAYTEST && reward.relicRank === ascensionLevel ? ascensionLevel : undefined,
      };
    } else if (reward.kind === "gear" && (node?.kind === "fight" || node?.kind === "elite") && (choices.length || cards.length)) {
      tree.ascensionReward = { kind: "gear", choices: [...new Set(choices)].slice(0, 2), cards: cards.length ? cards : undefined };
    }
  }
  return tree;
}

export type SaveFile = {
  version: 1;
  ascensionPlaytest?: true;
  profiles: Profile[];
  activeId: string | null;
  muted: boolean;
  faction: FactionId;
};

function asCount(value: unknown): number {
  return typeof value === "number" && value > 0 ? Math.floor(value) : 0;
}

function asClassRow(value: unknown): Partial<Record<ClassId, CardTally>> {
  const cells: Partial<Record<ClassId, CardTally>> = {};
  if (!value || typeof value !== "object") return cells;
  for (const id of CLASS_IDS) {
    const cell = (value as Record<string, unknown>)[id];
    if (!cell || typeof cell !== "object") continue;
    const raw = cell as Partial<CardTally>;
    const tally = {
      uses: asCount(raw.uses),
      damage: asCount(raw.damage),
      healing: asCount(raw.healing),
      barrier: asCount(raw.barrier),
      mana: asCount(raw.mana),
    };
    if (tally.uses || tally.damage || tally.healing || tally.barrier || tally.mana) cells[id] = tally;
  }
  return cells;
}

function asStats(value: unknown): RunStats {
  const stats: RunStats = {};
  if (!value || typeof value !== "object") return stats;
  for (const [key, row] of Object.entries(value as Record<string, unknown>)) {
    if (!parseStatKey(key) || !row || typeof row !== "object") continue;
    const raw = row as { cards?: unknown };
    const cards: Record<string, Partial<Record<ClassId, CardTally>>> = {};
    if (raw.cards && typeof raw.cards === "object") {
      for (const [serial, cells] of Object.entries(raw.cards as Record<string, unknown>)) {
        const no = Number(serial);
        if (!Number.isInteger(no) || no < 0) continue;
        const parsed = asClassRow(cells);
        if (Object.keys(parsed).length > 0) cards[String(no)] = parsed;
      }
    } else {
      const legacy = asClassRow(row);
      if (Object.keys(legacy).length > 0) cards["0"] = legacy;
    }
    if (Object.keys(cards).length > 0) stats[key] = { cards };
  }
  return stats;
}

function isClassId(value: unknown): value is ClassId {
  return typeof value === "string" && (CLASS_IDS as readonly string[]).includes(value);
}

function isPotionId(value: unknown): value is PotionId {
  return value === "heal" || value === "fortitude" || value === "mana-juice" || value === "sleep";
}

function asBossReward(value: unknown): BossReward | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  if (!GEAR.some((item) => item.id === raw.itemId) || !isPotionId(raw.potionId) || !isCardKind(raw.cardKind) || !isClassId(raw.cardClassId)) return undefined;
  return { itemId: raw.itemId as GearItemId, potionId: raw.potionId, cardKind: raw.cardKind, cardClassId: raw.cardClassId, claimed: raw.claimed === true };
}

function isGearSlot(value: string): value is GearSlot {
  return GEAR_SLOTS.some((slot) => slot === value);
}

function asClassId(value: unknown): ClassId | null {
  if (value === "magician") return "necromancer";
  return isClassId(value) ? value : null;
}

function isCardKind(value: unknown): value is CardKind {
  return typeof value === "string" && (CARD_KINDS as readonly string[]).includes(value);
}

function asPoints(value: unknown): Points {
  const points = emptyPoints();
  if (!value || typeof value !== "object") return points;
  const raw = value as Partial<Points>;
  for (const attr of ATTRIBUTES) {
    const next = raw[attr];
    if (typeof next === "number" && Number.isFinite(next) && next > 0) points[attr] = Math.floor(next);
  }
  return points;
}

function asPotion(value: unknown): PotionId | null {
  if (value === "heal" || value === "fortitude" || value === "mana-juice" || value === "sleep") return value;
  return null;
}

function asBackpack(value: unknown): Backpack {
  const pack = emptyBackpack();
  if (!Array.isArray(value)) return pack;
  pack[0] = asPotion(value[0]);
  pack[1] = asPotion(value[1]);
  return pack;
}

function asPotionStock(value: unknown): Record<PotionId, number> {
  const stock = emptyPotionStock();
  if (!value || typeof value !== "object") return stock;
  const raw = value as Record<string, unknown>;
  for (const id of ["heal", "fortitude", "mana-juice", "sleep"] as const) {
    const next = raw[id];
    if (typeof next === "number" && Number.isFinite(next) && next > 0) stock[id] = Math.floor(next);
  }
  return stock;
}

function asSlot(value: unknown): FighterSlot | null {
  if (value === 1 || value === 2 || value === 3 || value === 4) return value;
  return null;
}

function asFighter(value: unknown, expedition: boolean, index: number): Fighter | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<Fighter>;
  const classId = asClassId(raw.classId);
  if (!classId || typeof raw.id !== "string") return null;
  const fallback = CLASSES[classId].defaultName;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 16) : fallback;
  const parsed = asSlot(raw.slot);
  const slot = parsed ?? (expedition ? null : (((index % PARTY_SIZE) + 1) as FighterSlot));
  const equipment: Partial<Record<GearSlot, GearItemId>> = {};
  if (raw.equipment && typeof raw.equipment === "object") {
    for (const [slotName, itemId] of Object.entries(raw.equipment)) {
      if (isGearSlot(slotName) && GEAR.some((item) => item.id === itemId && canEquipGear(item, classId, slotName))) {
        equipment[slotName] = itemId as GearItemId;
      }
    }
  }
  return {
    id: raw.id,
    name,
    classId,
    points: asPoints(raw.points),
    unspent: typeof raw.unspent === "number" && raw.unspent > 0 ? Math.floor(raw.unspent) : 0,
    level: typeof raw.level === "number" && raw.level >= 1 ? Math.floor(raw.level) : 1,
    xp: typeof raw.xp === "number" && raw.xp > 0 ? Math.floor(raw.xp) : 0,
    slot,
    mana: typeof raw.mana === "number" && Number.isFinite(raw.mana) ? Math.max(0, Math.floor(raw.mana)) : undefined,
    hp: typeof raw.hp === "number" && raw.hp > 0 ? Math.floor(raw.hp) : 0,
    backpack: asBackpack(raw.backpack),
    equipment,
  };
}

function uniqueSlots(fighters: Fighter[], expedition: boolean): Fighter[] {
  const used = new Set<number>();
  return fighters.map((fighter) => {
    let slot = fighter.slot;
    if (slot != null && used.has(slot)) slot = null;
    if (!expedition && slot == null) {
      slot = ([1, 2, 3, 4] as const).find((n) => !used.has(n)) ?? 1;
    }
    if (slot != null) used.add(slot);
    return { ...fighter, slot };
  });
}

function normalizeOccupiedGear(fighters: Fighter[]): { fighters: Fighter[]; returnedToStash: GearItemId[] } {
  const returnedToStash: GearItemId[] = [];
  const normalized = fighters.map((fighter) => {
    const equipment = { ...(fighter.equipment ?? {}) };
    for (const anchor of GEAR_SLOTS) {
      const id = equipment[anchor];
      const item = gearById(id);
      const occupiedSlots = item ? gearSlots(item) : [];
      if (!id || occupiedSlots.length < 2) continue;
      for (const slot of occupiedSlots) {
        const displacedId = equipment[slot];
        if (!displacedId || displacedId === id) continue;
        for (const [otherSlot, otherId] of Object.entries(equipment) as [GearSlot, GearItemId][]) {
          if (otherId === displacedId) delete equipment[otherSlot];
        }
        returnedToStash.push(displacedId);
      }
      for (const slot of occupiedSlots) {
        if (slot !== anchor && equipment[slot] === id) {
          delete equipment[slot];
          returnedToStash.push(id);
        }
      }
    }
    return { ...fighter, equipment };
  });
  return { fighters: normalized, returnedToStash };
}

function asCard(value: unknown): CardInst | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<CardInst>;
  const stored = (raw as { kind?: unknown }).kind;
  const kind = stored === "magic" ? "ranged" : stored;
  const rank = typeof (raw as { rank?: unknown }).rank === "number" ? Math.floor((raw as { rank: number }).rank) : 1;
  if (typeof raw.uid !== "string" || !isCardKind(kind)) return null;
  const no = Number.isSafeInteger(raw.no) && raw.no! >= 1 ? raw.no! : 0;
  const safeRank = Number.isSafeInteger(rank) && rank >= 1 ? rank : 1;
  const retiredRank = kind === "resurrect" || kind === "piercing-wind" || kind === "old-toby"
    ? Math.max(safeRank, typeof raw.retiredRank === "number" && Number.isSafeInteger(raw.retiredRank) ? raw.retiredRank : 1) : 1;
  return { uid: raw.uid, kind, rank: cardRankForKind(kind, safeRank), no, ...(retiredRank > 1 ? { retiredRank } : {}) };
}

export function normalizeProfile(value: unknown, savedFaction: FactionId): Profile | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<Profile>;
  if (typeof raw.id !== "string" || typeof raw.name !== "string" || !raw.name.trim()) return null;
  const expedition = Boolean(raw.expedition);
  const fighters = uniqueSlots(
    Array.isArray(raw.fighters)
      ? raw.fighters
          .map((fighter, index) => asFighter(fighter, expedition, index))
          .filter((fighter): fighter is Fighter => fighter !== null)
          .slice(0, expedition ? CLASS_IDS.length : PARTY_SIZE)
      : [],
    expedition,
  );
  const occupiedGear = normalizeOccupiedGear(fighters);
  const itemStash = [
    ...(Array.isArray(raw.itemStash) ? raw.itemStash.filter((id): id is GearItemId => GEAR.some((item) => item.id === id)) : []),
    ...occupiedGear.returnedToStash,
  ];
  const eliteRecords = readEliteRecords(raw.eliteRecords);
  const readCards = (values: unknown) => Array.isArray(values) ? values.map(asCard).filter((card): card is CardInst =>
    card !== null && (!isSupportCard(card.kind) || colossusRewardsUnlocked({ eliteRecords }))) : [];
  const selected = readCards(raw.deck);
  const owned = readCards(raw.cardCollection);
  const source = owned.length ? owned : selected.length ? selected : startingDeck();
  let nextCard = Number.isSafeInteger(raw.nextCard) && raw.nextCard! >= 1 ? raw.nextCard! : 1;
  nextCard = source.reduce((next, card) => Math.max(next, card.no + 1), nextCard);
  const collection = new Map<string, CardInst>();
  for (const card of source) {
    if (collection.has(card.uid)) continue;
    collection.set(card.uid, card.no >= 1 ? card : { ...card, no: nextCard++ });
  }
  const cardCollection = [...collection.values()];
  const deck = [...new Set(selected.map(card => card.uid))].flatMap(uid => {
    const card = collection.get(uid);
    return card ? [card] : [];
  });
  if (!deck.length) deck.push(...(owned.length ? cardCollection.slice(0, 1) : cardCollection));
  const setup = raw.setup === "draft" || raw.setup === "points" || raw.setup === "ready" ? raw.setup : "draft";
  const draftPicks = Array.isArray(raw.draftPicks)
    ? raw.draftPicks.map(asClassId).filter((id): id is ClassId => id !== null).slice(0, PARTY_SIZE)
    : [];
  const draftNames: Profile["draftNames"] = {};
  if (raw.draftNames && typeof raw.draftNames === "object") {
    const names = raw.draftNames as Record<string, unknown>;
    for (const id of CLASS_IDS) {
      const name = names[id] ?? (id === "necromancer" ? names.magician : undefined);
      if (typeof name === "string" && name.trim()) draftNames[id] = name.trim().slice(0, 16);
    }
  }
  const campaignLevel = typeof raw.campaignLevel === "number" && raw.campaignLevel >= 1 ? Math.floor(raw.campaignLevel) : 1;
  const fitted = occupiedGear.fighters.map((fighter) => {
    const stats = fighterGearStats(fighter);
    return { ...fighter, hp: Math.min(fighter.hp, stats.hp), mana: Math.min(fighter.mana ?? stats.mana, stats.mana) };
  });
  // Preserve recorded purchases. Legacy excess points can reflect old natural awards.
  const fightRecords = asFightRecords(raw.fightRecords);
  return preserveDealerOwnership({
    version: 1,
    id: raw.id,
    name: raw.name.trim().slice(0, 24),
    campaignLevel,
    room: typeof raw.room === "number" ? Math.min(5, Math.max(1, Math.floor(raw.room))) : 1,
    credits: typeof raw.credits === "number" && raw.credits > 0 ? Math.floor(raw.credits) : 0,
    removals: typeof raw.removals === "number" && raw.removals > 0 ? Math.floor(raw.removals) : 0,
    tonics: typeof raw.tonics === "number" && raw.tonics > 0 ? Math.floor(raw.tonics) : 0,
    potions: asPotionStock(raw.potions),
    itemStash,
    deck,
    cardCollection,
    pointPool: typeof raw.pointPool === "number" && raw.pointPool > 0 ? Math.floor(raw.pointPool) : 0,
    pointPurchases: typeof raw.pointPurchases === "number" && raw.pointPurchases >= 0 ? Math.floor(raw.pointPurchases) : 0,
    fighters: fitted,
    expedition,
    setup: fighters.length >= PARTY_SIZE && setup === "draft" ? "points" : setup,
    draftPicks,
    draftNames,
    tended: Boolean(raw.tended),
    wins: typeof raw.wins === "number" && raw.wins > 0 ? Math.floor(raw.wins) : 0,
    losses: typeof raw.losses === "number" && raw.losses > 0 ? Math.floor(raw.losses) : 0,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : Date.now(),
    banditPrize: raw.banditPrize === true,
    prizeNote: typeof raw.prizeNote === "string" ? raw.prizeNote.slice(0, 240) : "",
    cardStats: asStats(raw.cardStats),
    enemyLedger: readEnemyLedger(raw.enemyLedger),
    nextCard,
    fightLog: Array.isArray(raw.fightLog) ? raw.fightLog.filter((line): line is string => typeof line === "string") : [],
    fightRecords,
    eliteBattle: readEliteBattle(raw.eliteBattle),
    expeditionReport: readCombatReport(raw.expeditionReport),
    lastExpeditionReport: readCombatReport(raw.lastExpeditionReport),
    lastEliteReport: readCombatReport(raw.lastEliteReport),
    eliteRecords,
    ...colossusReward({
      eliteRecords,
      colossusElixirClaimed: raw.colossusElixirClaimed === true,
      colossusElixirs: Number.isSafeInteger(raw.colossusElixirs) ? Math.max(0, raw.colossusElixirs!) : 0,
    }),
    lastFightStats: asFightStats(raw.lastFightStats),
    completedRunStats: asFightStats(raw.completedRunStats),
    completedRoomStats: Array.isArray(raw.completedRoomStats) ? raw.completedRoomStats.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const room = entry as Record<string, unknown>;
      const stats = asFightStats(room.stats);
      return typeof room.level === "number" && typeof room.kind === "string" && ["fight", "elite", "boss"].includes(room.kind) && stats
        ? [{ level: Math.max(1, Math.min(10, Math.floor(room.level))), kind: room.kind as RunRoomStats["kind"], stats }]
        : [];
    }) : undefined,
    runTree: asRunTree(raw.runTree, fightRecords.at(-1)?.faction ?? savedFaction, fitted, { eliteRecords }),
    bossReward: asBossReward(raw.bossReward),
    ascension: normalizeAscension(raw.ascension, fightRecords),
    dealer: raw.dealer?.owned === true ? { owned: true, charged: raw.dealer.charged === true } : undefined,
  });
}

export function loadSave(): SaveFile {
  const empty: SaveFile = { version: 1, profiles: [], activeId: null, muted: false, faction: "computer" };
  if (typeof localStorage === "undefined") return empty;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SaveFile>;
    if (parsed.ascensionPlaytest && !ASCENSION_PLAYTEST) return empty;
    const faction = parsed.faction === "bandit" || parsed.faction === "goblin" || parsed.faction === "undead" ? parsed.faction : "computer";
    const profiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.map((profile) => normalizeProfile(profile, faction)).filter((profile): profile is Profile => profile !== null)
      : [];
    const activeId = profiles.some((profile) => profile.id === parsed.activeId) ? (parsed.activeId ?? null) : null;
    return { version: 1, profiles, activeId, muted: Boolean(parsed.muted), faction };
  } catch {
    return empty;
  }
}

export function writeSave(profiles: Profile[], activeId: string | null, muted: boolean, faction: FactionId) {
  const payload: SaveFile = { version: 1, ascensionPlaytest: ASCENSION_PLAYTEST ? true : undefined, profiles, activeId, muted, faction };
  const encoded = JSON.stringify(payload);
  const previous = localStorage.getItem(KEY);
  if (previous) localStorage.setItem(`${KEY}.bak`, previous);
  localStorage.setItem(KEY, encoded);
}

export function serializeSave(profiles: Profile[], activeId: string | null, muted: boolean, faction: FactionId): string {
  return JSON.stringify({ version: 1, ascensionPlaytest: ASCENSION_PLAYTEST ? true : undefined, profiles, activeId, muted, faction } satisfies SaveFile, null, 2);
}
