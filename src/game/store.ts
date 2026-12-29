import { colossusReward, colossusRewardsUnlocked, ELIXIR, isSupportCard } from "./sustainedSupport";
import { canAllocatePoint, editTrainingDraft, validateTrainingDraft, type TrainingDraft } from "./training";
import { activeBodyguard, isSignatureCard, signatureUnlocked, BODYGUARD, canGuard } from "./bodyguard";
import { OATH, makeOathEnemies, oathUnlocked } from "./eternalOath";
import { FIGHTER_BALANCE } from "./fighterBalance";
import { beginReportBattle, createCombatReport, endReportEncounter, foldCombatReport, readCombatReport, reportTransition } from "./combatReport";
import { FACTION_NAMES } from "./encounter";
import { COLOSSUS, colossusUnlocked, makeEliteBoss, type EliteBossId, type EliteOutcome } from "./eliteBoss";
import { checkpointResources, currentMana, expeditionCommitted, readyExpeditionParty, restExpeditionParty, tonicRecovery, TONIC_NAMES, TONIC_PRICE, TONIC_SHARE, type TonicResource } from "./expeditionResources";
import { emptyEnemyLedger, foldEnemyLedger } from "./enemyLedger";
import { DEALER_COST, RELIC_REVIEW_ID, dealerOwned, preserveDealerOwnership, relicRanks } from "./relics";
import { designateAgonyWielder } from "./ascensionAgony";
import { resolveDrawnAgony } from "./combat";
import { ascensionModifiers } from "./ascensionModifiers";
import { cardUsableBy, isPlayableCard, POTION_RESTORE } from "./data";
import { addAscensionCard, applyBurden, ASCENSION_STORE_CARD_PRICE, ascensionCardOffers, ascensionRemovalCost, canRemoveAscensionCard, eligibleAscensionCards, makeAscensionDeck } from "./ascensionDeck";
import { ASCENSION_PLAYTEST, DEFAULT_ASCENSION_SELECTION, highestUnlockedAscension, type AscensionSelection } from "./ascension";
import { create } from "zustand";
import { assignCard, dealHand, marchIn, setBatchAudio, setMuted, sfx, sfxEliteStone, sfxAvatarAction, sfxForEvent, unlockAudio } from "./audio";
import { foldStats } from "./stats";
import { drawCards, shuffle, simulateRound } from "./combat";
import { banditAttackDeck } from "./bandits";
import { encounterContext, tuneEncounterEnemy } from "./encounter";
import { GEAR, canEquipGear, eligibleGearForFaction, gearById, gearPurchasePrice, pickRewardGear, pickTreasureGear, preferUnownedGear } from "./items";
import { fighterWithEquipment, installGear, receiveGear, removeEquippedGear } from "./equipment";
import {
  allyFromFighter,
  canAim,
  canWard,
  isBarrier,
  isCaster,
  isHealer,
  CLASSES,
  DRAW_COUNT,
  emptyBackpack,
  emptyPoints,
  emptyPotionStock,
  fighterGearStats,
  characterLevel,
  makeEncounter,
  PARTY_SIZE,
  SHOP,
  STARTING_POINTS,
  startingDeck,
  suggest,
  suggestedAllocation,
  POTION_COST,
  potionName,
  removalCost,
  CARD_INFO,
  cardRank,
  cardManaCost,
  combatCardRank,
  pointCost,
  upgradeCost,
  canUpgradeCard,
  type ShopId,
} from "./data";
import { applyDefeat, applyVictory } from "./progress";
import { createRunTree } from "./runTree";
import { loadSave, normalizeProfile, writeSave } from "./save";
import type {
  Attribute,
  BattleState,
  CardInst,
  CardKind,
  ClassId,
  Combatant,
  FactionId,
  FightStats,
  FightRecord,
  Fighter,
  GearItemId,
  GearSlot,
  PotionId,
  Profile,
  Screen,
  TaskMode,
  RunRoomStats,
  RunTree,
  RunNode,
} from "./types";
import { ATTRIBUTES, CLASS_IDS } from "./types";

const emptyFightStats = (): FightStats => ({ rounds: 0, enemiesDowned: 0, heroesDowned: 0, damageGivenHit: 0, damageGivenBlocked: 0, damageGivenMissed: 0, damageReceivedHit: 0, damageReceivedBlocked: 0, damageReceivedMissed: 0, mending: 0 });

function fightRecord(profile: Profile, battle: BattleState, faction: FactionId, outcome: FightRecord["outcome"]): FightRecord {
  const node = profile.runTree?.nodes.find((entry) => entry.id === profile.runTree?.currentNodeId);
  return {
    mode: profile.runTree?.ascensionLevel ? "ascension" : undefined,
    faction,
    level: node?.level ?? battle.level,
    combatRoom: battle.room,
    kind: node?.kind ?? "fight",
    outcome,
    stats: { ...battle.fightStats },
    log: [...battle.log],
  };
}

function addFightStats(left: FightStats | undefined, right: FightStats): FightStats {
  const base = left ?? emptyFightStats();
  return {
    rounds: base.rounds + right.rounds,
    enemiesDowned: base.enemiesDowned + right.enemiesDowned,
    heroesDowned: base.heroesDowned + right.heroesDowned,
    damageGivenHit: base.damageGivenHit + right.damageGivenHit,
    damageGivenBlocked: base.damageGivenBlocked + right.damageGivenBlocked,
    damageGivenMissed: base.damageGivenMissed + right.damageGivenMissed,
    damageReceivedHit: base.damageReceivedHit + right.damageReceivedHit,
    damageReceivedBlocked: base.damageReceivedBlocked + right.damageReceivedBlocked,
    damageReceivedMissed: base.damageReceivedMissed + right.damageReceivedMissed,
    mending: base.mending + right.mending,
  };
}

function tallyRound(battle: BattleState, events: BattleState["queue"]): { stats: FightStats; alive: Record<string, boolean> } {
  const stats = emptyFightStats();
  stats.rounds = 1;
  const alive = { ...battle.statsAlive };
  const allies = new Set(battle.allies.map((unit) => unit.id));
  const heroes = new Set(battle.allies.filter((unit) => !unit.raisedFromId).map((unit) => unit.id));
  const corpses = new Set(battle.allies.filter((unit) => unit.raisedFromId).map((unit) => unit.id));
  for (const event of events) {
    if (event.missed && event.sourceId) {
      const given = allies.has(event.sourceId);
      stats[given ? "damageGivenMissed" : "damageReceivedMissed"] += 1;
    }
    if ((event.kind === "melee" || event.kind === "magic") && event.targetId) {
      const given = !allies.has(event.targetId);
      stats[given ? "damageGivenHit" : "damageReceivedHit"] += event.amount ?? 0;
      stats[given ? "damageGivenBlocked" : "damageReceivedBlocked"] += event.absorbed ?? 0;
    }
    if (event.kind === "heal" && event.targetId && heroes.has(event.targetId)) stats.mending += event.amount ?? 0;
    if (event.healing && event.healTargetId && heroes.has(event.healTargetId)) stats.mending += event.healing;
    for (const update of event.updates) {
      const wasAlive = alive[update.id] ?? true;
      if (wasAlive && !update.alive) {
        if (heroes.has(update.id)) stats.heroesDowned += 1;
        else if (!corpses.has(update.id)) stats.enemiesDowned += 1;
      }
      alive[update.id] = update.alive;
    }
  }
  return { stats, alive };
}

type GameState = {
  booted: boolean;
  screen: Screen;
  profiles: Profile[];
  activeId: string | null;
  battle: BattleState | null;
  codexReturn: Screen | null;
  notice: string | null;
  task: TaskMode;
  selectedFighterId: string | null;
  muted: boolean;
  musicOn: boolean;
  faction: FactionId;
  boot: () => void;
  setNotice: (notice: string | null) => void;
  toggleMuted: () => void;
  toggleMusic: () => void;
  setMusicOn: (enabled: boolean) => void;
  setFaction: (faction: FactionId) => void;
  createProfile: (name: string) => void;
  startCurseReview: () => void;
  startRelicReview: () => void;
  chargeDealer: () => void;
  activateDealer: () => void;
  openProfile: (id: string) => void;
  deleteProfile: (id: string) => void;
  goHome: () => void;
  openCodex: () => void;
  closeCodex: () => void;
  toggleDraft: (classId: ClassId) => void;
  toggleExpedition: () => void;
  renameDraft: (classId: ClassId, name: string) => void;
  confirmDraft: () => void;
  backToDraft: () => void;
  applySuggestedAllocation: (fighterId: string) => void;
  changePoint: (fighterId: string, attr: Attribute, delta: number) => void;
  suggestFighter: (fighterId: string) => void;
  renameFighter: (fighterId: string, name: string) => void;
  lockGifts: () => void;
  selectFighter: (id: string | null) => void;
  swapFighters: (id: string) => void;
  moveSlot: (id: string, dir: -1 | 1) => void;
  tend: () => void;
  setTask: (task: TaskMode) => void;
  useTonic: (fighterId: string) => void;
  useFieldHeal: (fighterId: string, slot: 0 | 1) => void;
  buy: (id: ShopId, includeInDeck?: boolean) => void;
  saveBattleDeck: (ids: readonly string[]) => boolean;
  buyElixir: () => void;
  toggleElixir: (targetId: string) => void;
  buyPotion: (id: PotionId) => void;
  buyPoint: () => void;
  upgradeCard: (uid: string) => void;
  removeCard: (kind: CardKind) => void;
  packPotion: (fighterId: string, id: PotionId) => void;
  unpackPotion: (fighterId: string, slot: 0 | 1) => void;
  startBattle: (eliteBossId?: EliteBossId) => void;
  eliteSelection: EliteBossId;
  openElitePrep: (id?: EliteBossId) => void;
  closeElitePrep: () => void;
  startEliteReview: (advanced?: boolean, encounter?: EliteBossId) => void;
  setAscensionSelection: (change: Partial<AscensionSelection>) => void;
  openRunMap: () => void;
  startAscension: (optional?: CardKind[]) => void;
  claimAscensionEliteCard: (kind: CardKind | null) => void;
  buyAscensionCard: (kind: CardKind) => void;
  removeAscensionCard: (uid: string) => void;
  abandonExpedition: () => void;
  training: { fighterId: string | null; draft: TrainingDraft } | null;
  openTraining: () => void;
  selectTrainingFighter: (id: string) => void;
  editTrainingPoint: (id: string, attr: Attribute, delta: -1 | 1) => void;
  resetTrainingPoints: () => void;
  leaveTraining: (save: boolean) => void;
  openExpeditions: () => void;
  closeExpeditions: () => void;
  returnFromScout: () => void;
  buyRunTonic: (resource: TonicResource, fighterId: string, quotedCurrent: number) => void;
  claimAscensionReward: (itemId: GearItemId | null, fighterId?: string) => void;
  activateRunNode: (nodeId: string) => void;
  enterRunNode: () => void;
  claimTreasure: (choice: "item" | "potion" | "credits" | "card", fighterId?: string) => void;
  claimBossReward: (choice: "item" | "card" | "credits", fighterId?: string) => void;
  claimFightGear: (itemId: GearItemId | null, fighterId?: string) => void;
  equipGear: (fighterId: string, slot: GearSlot, itemId: GearItemId | "") => void;
  sellStashedGear: (stashIndex: number) => void;
  sellEquippedGear: (fighterId: string, slot: GearSlot) => void;
  buyRunCard: () => void;
  buyRunGear: (fighterId: string) => void;
  ensureRunStoreStock: () => void;
  selectCard: (uid: string | null) => void;
  assignTo: (fighterId: string) => void;
  setWard: (actorId: string, targetId: string) => void;
  setAim: (actorId: string, aim: string) => void;
  setGift: (actorId: string, targetId: string) => void;
  setRite: (actorId: string, targetId: string) => void;
  setToby: (actorId: string, targetId: string) => void;
  setMend: (actorId: string, targetId: string) => void;
  armPotion: (fighterId: string, slot: 0 | 1) => void;
  aimSleep: (fighterId: string, enemyId: string) => void;
  clearAssign: (fighterId: string) => void;
  commit: () => void;
  advance: () => void;
  skip: () => void;
  retreat: () => void;
  continueAfterBattle: () => void;
  importSave: (text: string) => string | null;
};

let bound = false;

function runStoreCardPool(profile: Profile): CardKind[] {
  const classes = new Set(profile.fighters.map((fighter) => fighter.classId));
  return SHOP.filter((item) => item.cost === 250 && !isSignatureCard(item.id))
    .filter((item) => {
      switch (item.id) {
        case "backstab": return classes.has("rogue");
        case "piercing-wind": return classes.has("ranger");
        case "take-blood": return classes.has("necromancer");
        case "resurrect": return classes.has("cleric") || classes.has("shamon") || classes.has("necromancer");
        case "scorching-wave": return classes.has("wizard");
        case "grappling": return classes.has("warrior") || classes.has("paladin");
        case "enfeeble": return classes.has("shamon");
        case "old-toby": return true;
        default: return false;
      }
    })
    .map((item) => item.id as CardKind);
}

function activeProfile(state: Pick<GameState, "profiles" | "activeId">): Profile | null {
  return state.profiles.find((profile) => profile.id === state.activeId) ?? null;
}

function persist(
  set: (partial: Partial<GameState>) => void,
  get: () => GameState,
  profiles: Profile[],
  activeId?: string | null,
) {
  const id = activeId === undefined ? get().activeId : activeId;
  set({ profiles, activeId: id });
  try {
    writeSave(profiles, id, get().muted, get().faction);
  } catch {
    set({ notice: "The ledger could not be saved in this browser." });
  }
}

function tendFighters(fighters: Fighter[]): Fighter[] {
  return fighters.map((fighter) => {
    const stats = fighterGearStats(fighter);
    const hp = Math.min(stats.hp, fighter.hp + stats.recovery * 3);
    return hp > fighter.hp ? { ...fighter, hp } : fighter;
  });
}

function canEnterRunNode(tree: RunTree, node: RunNode): boolean {
  if (tree.ascensionReward || tree.standardGearReward?.length || tree.completedNodeIds.includes(node.id)) return false;
  if (tree.currentLevel === 0) return node.level === 1;
  const current = tree.nodes.find((entry) => entry.id === tree.currentNodeId);
  return node.level === tree.currentLevel + 1
    && Boolean(current && tree.completedNodeIds.includes(current.id) && current.links.includes(node.id));
}

function touch(profile: Profile, patch: Partial<Profile>): Profile {
  return { ...profile, ...patch, updatedAt: Date.now() };
}

function closeDefeatedRun(profile: Profile, battle: BattleState, allies: Combatant[], faction: FactionId) {
  const result = applyDefeat(profile, allies);
  return {
    penalty: result.penalty,
    profile: touch(result.profile, {
      runTree: undefined, room: 1, fightLog: battle.log, lastFightStats: battle.fightStats,
      expeditionReport: undefined,
      lastExpeditionReport: endReportEncounter(profile.expeditionReport, "defeat") ?? profile.lastExpeditionReport,
      fightRecords: [...(profile.fightRecords ?? []), fightRecord(profile, battle, faction, "defeat")],
    }),
  };
}

function settle(battle: BattleState): BattleState {
  if (!battle.resolvedAllies || !battle.resolvedEnemies) return battle;
  return {
    ...battle,
    allies: battle.resolvedAllies,
    enemies: battle.resolvedEnemies,
    resolvedAllies: null,
    resolvedEnemies: null,
  };
}

function clearFightEffects(battle: BattleState) {
  return {
    allies: battle.allies.filter((unit) => !unit.raisedFromId).map((unit) => ({ ...unit, fearCardUid: undefined, rot: undefined })),
    draw: battle.draw.filter((card) => card.kind !== "fear" && card.kind !== "curse-of-agony"),
    discard: battle.discard.filter((card) => card.kind !== "fear" && card.kind !== "curse-of-agony"),
    hand: battle.hand.filter((card) => card.kind !== "fear" && card.kind !== "curse-of-agony"),
    exhausted: [],
  };
}

function withHpForPoints(fighter: Fighter, previous: Fighter, ready: boolean): Fighter {
  if (!ready) return fighter;
  const level = characterLevel(fighter);
  const before = fighterGearStats(previous).hp;
  const after = fighterGearStats(fighter).hp;
  const hp = after >= before ? Math.min(after, previous.hp + (after - before)) : Math.min(previous.hp, after);
  return { ...fighter, hp: Math.max(0, hp) };
}

export const useGame = create<GameState>((set, get) => {
  function checkpointElite(profile: Profile, battle: BattleState, changes: Partial<Profile> = {}, screen?: Screen) {
    const state = get();
    const profiles = state.profiles.map((entry) => entry.id === profile.id
      ? touch(entry, { ...changes, eliteBattle: battle }) : entry);
    try {
      writeSave(profiles, state.activeId, state.muted, state.faction);
    } catch {
      set({ notice: "Could not save the encounter. Free browser storage and try again." });
      return false;
    }
    set({ profiles, battle, ...(screen ? { screen } : {}), notice: null });
    return true;
  }

  function finishElite(profile: Profile, battle: BattleState, result: EliteOutcome) {
    const id = battle.eliteBossId;
    if (!id || profile.eliteBattle?.outcome) return;
    const record = profile.eliteRecords?.[id] ?? { attempts: 1, victories: 0 };
    const victory = result === "victory";
    const hp = battle.enemies.reduce((total, unit) => total + unit.hp, 0);
    const updated = {
      ...record, latest: result,
      victories: record.victories + Number(victory),
      firstVictory: victory ? record.firstVictory ?? Date.now() : record.firstVictory,
      fewestRounds: victory ? Math.min(record.fewestRounds ?? battle.round, battle.round) : record.fewestRounds,
      bestDefeatHp: result === "defeat" ? Math.min(record.bestDefeatHp ?? hp, hp) : record.bestDefeatHp,
    };
    const phase = victory ? "victory" : "defeat";
    const report = endReportEncounter(battle.combatReport, result);
    const eliteRecords = { ...profile.eliteRecords, [id]: updated };
    const supplies = colossusReward({ ...profile, eliteRecords });
    const done = checkpointElite(profile, {
      ...battle, combatReport: report, phase, eliteOutcome: result, dealerActive: false,
      colossusReward: id === COLOSSUS.id && victory && !profile.colossusElixirClaimed,
      signatureReward: id === OATH.id && victory && record.victories === 0 ? "bodyguard" : undefined,
      outcome: { kind: phase, credits: 0, tonic: false, ascended: false, penalty: 0, stolen: 0, pilfered: 0, prize: "", xp: "" },
    }, { eliteRecords, ...supplies, lastEliteReport: report ?? profile.lastEliteReport });
    if (done && result !== "abandoned") sfx(victory ? "win" : "lose");
  }

  function saveDealer(profile: Profile, charged: boolean, credits = profile.credits) {
    const state = get();
    const profiles = state.profiles.map((entry) => entry.id === profile.id
      ? touch(entry, { credits, dealer: { owned: true, charged } })
      : entry);
    try {
      writeSave(profiles, state.activeId, state.muted, state.faction);
    } catch {
      set({ notice: "Dealer could not be saved in this browser." });
      return false;
    }
    set({ profiles, notice: null });
    return true;
  }

  function finishIfReady() {
    const raw = get().battle;
    const profile = activeProfile(get());
    if (!raw || !profile || raw.outcome || raw.phase === "victory" || raw.phase === "defeat") return;
    const battle = settle(raw);
    if (battle !== raw) set({ battle });
    const enemiesAlive = battle.enemies.some((unit) => unit.alive);
    const alliesAlive = battle.allies.some((unit) => unit.alive && (!battle.resolvingDrawCurses || !unit.raisedFromId));
    if (enemiesAlive && alliesAlive) {
      if (battle.resolvingDrawCurses) {
        set({ battle: { ...battle, phase: "assign", resolvingDrawCurses: false, queue: [], cursor: 0, flashId: null } });
        return;
      }
      const retained = battle.hand.filter(card => battle.retainedCards?.includes(card.uid));
      const cursesSpent = battle.hand.filter((card) => card.kind === "curse-of-agony");
      const folded = drawCards(battle.draw, [...battle.discard, ...battle.hand.filter((card) => card.kind !== "curse-of-agony" && !battle.retainedCards?.includes(card.uid))], Math.max(0, (ascensionModifiers(battle.ascensionLevel).draw ?? DRAW_COUNT) + (battle.dealerActive ? 1 : 0) - retained.length));
      folded.drawn.unshift(...retained);
      const curses = folded.drawn.some((card) => card.kind === "curse-of-agony") ? resolveDrawnAgony(battle.allies, folded.drawn, Math.random, battle.round + 1) : undefined;
      const curseTally = curses?.events.length ? tallyRound(battle, curses.events) : undefined;
      if (curseTally) curseTally.stats.rounds = 0;
      const curseStats = curseTally ? addFightStats(battle.fightStats, curseTally.stats) : battle.fightStats;
      let defeatPenalty: number | undefined;
      if (curses?.events.length) {
        const enemyLedger = foldEnemyLedger(profile.enemyLedger ?? emptyEnemyLedger(true), battle.enemies, curses.events);
        const expeditionReport = profile.expeditionReport && foldCombatReport(profile.expeditionReport, battle, {
          ...curses, enemies: battle.enemies, consumed: [], plays: [],
        }, true);
        const checkpoint = touch(profile, { enemyLedger, expeditionReport, fighters: checkpointResources(profile.fighters, curses.allies) });
        const defeat = !curses.allies.some((unit) => unit.alive && !unit.raisedFromId)
          ? closeDefeatedRun(checkpoint, { ...battle, fightStats: curseStats, log: [...battle.log, ...curses.events.map((event) => event.text)] }, curses.allies, get().faction)
          : undefined;
        defeatPenalty = defeat?.penalty;
        persist(set, get, get().profiles.map((entry) => entry.id === profile.id ? defeat?.profile ?? checkpoint : entry));
      }
      const line = folded.reshuffled ? "The discard pile is shuffled back into the draw." : `${folded.drawn.length === 5 ? "Five cards" : `${folded.drawn.length} cards`} come up.`;
      set({
        battle: {
          ...battle,
          phase: curses?.events.length ? "playback" : "assign",
          resolvingDrawCurses: Boolean(curses?.events.length),
          exhausted: [...battle.exhausted, ...cursesSpent],
          resolvedAllies: curses?.events.length ? curses.allies : null,
          resolvedEnemies: curses?.events.length ? battle.enemies : null,
          fightStats: curseStats,
          defeatPenalty,
          statsAlive: curseTally?.alive ?? battle.statsAlive,
          draw: folded.draw,
          discard: folded.discard,
          hand: folded.drawn,
          retainedCards: undefined,
          assignments: {},
          wards: {},
          aims: {},
          gifts: {},
          potions: {},
          elixirTargets: [],
          confirmEnd: false,
          selectedUid: null,
          queue: curses?.events ?? [],
          cursor: 0,
          round: battle.round + 1,
          flashId: null,
          log: [...battle.log, line],
        },
      });
      dealHand(folded.drawn.length);
      return;
    }
    if (battle.eliteBossId) {
      finishElite(profile, battle, !enemiesAlive && alliesAlive ? "victory" : "defeat");
      return;
    }
    if (!enemiesAlive && alliesAlive) {
      const result = applyVictory(profile, battle.allies, battle.stolen, get().faction, battle.pilfered ?? 0);
      const report = endReportEncounter(profile.expeditionReport, result.ascended ? "victory" : undefined);
      const expeditionReport = reportTransition(report, result.profile.fighters, "adjustment");
      const victorious = preserveDealerOwnership({
        ...result.profile,
        expeditionReport: result.ascended ? undefined : expeditionReport,
        lastExpeditionReport: result.ascended ? expeditionReport ?? profile.lastExpeditionReport : profile.lastExpeditionReport,
      });
      const tree = victorious.runTree;
      const ascension = Boolean(tree?.ascensionLevel);
      const recordedNodes = tree?.nodes.map((node) => node.id === tree.currentNodeId
        ? { ...node, fightStats: addFightStats(node.fightStats, battle.fightStats) } : node);
      const completedRoomStats: RunRoomStats[] | undefined = !ascension && result.ascended && recordedNodes
        ? recordedNodes.filter((node) => node.fightStats && (node.kind === "fight" || node.kind === "elite" || node.kind === "boss"))
          .map((node) => ({ level: node.level, kind: node.kind, stats: node.fightStats! }))
        : undefined;
      const wonProfile = tree && recordedNodes ? touch(victorious, {
        runTree: {
          ...tree,
          completedNodeIds: tree.currentNodeId ? [...new Set([...tree.completedNodeIds, tree.currentNodeId])] : tree.completedNodeIds,
          standardGearReward: !ascension && !result.ascended && result.equipmentChoices.length ? result.equipmentChoices : undefined,
          nodes: recordedNodes,
        },
        ...(completedRoomStats ? {
          completedRoomStats,
          completedRunStats: completedRoomStats.reduce((total, room) => addFightStats(total, room.stats), emptyFightStats()),
        } : {}),
        fightRecords: [...(profile.fightRecords ?? []), fightRecord(profile, battle, get().faction, "victory")],
        fightLog: battle.log,
        lastFightStats: battle.fightStats,
      }) : victorious;
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? wonProfile : entry));
      persist(set, get, profiles);
      const current = get().battle ?? battle;
      const dust = current.allies.some((unit) => unit.raisedFromId) ? " The risen corpses fall back to dust." : "";
      set({
        battle: {
          ...current,
          ...clearFightEffects(current),
          dealerActive: false,
          log: dust ? [...current.log, dust.trim()] : current.log,
          phase: "victory",
          outcome: {
            kind: "victory",
            credits: result.credits,
            tonic: result.tonic,
            ascended: result.ascended,
            penalty: 0,
            stolen: battle.stolen,
            pilfered: battle.pilfered ?? 0,
            prize: result.prize,
            xp: result.xp,
            equipmentChoices: ascension ? [] : result.equipmentChoices,
          },
        },
      });
      sfx("win");
      return;
    }
    let penalty = battle.defeatPenalty;
    if (penalty === undefined) {
      const defeat = closeDefeatedRun(profile, battle, battle.allies, get().faction);
      penalty = defeat.penalty;
      persist(set, get, get().profiles.map((entry) => entry.id === profile.id ? defeat.profile : entry));
    }
    const current = get().battle ?? battle;
    const dust = current.allies.some((unit) => unit.raisedFromId) ? " The risen corpses fall back to dust." : "";
    set({
      battle: {
        ...current,
        ...clearFightEffects(current),
        dealerActive: false,
        log: dust ? [...current.log, dust.trim()] : current.log,
        phase: "defeat",
        outcome: { kind: "defeat", credits: 0, tonic: false, ascended: false, penalty, stolen: 0, pilfered: battle.pilfered ?? 0, prize: "", xp: "" },
      },
    });
    sfx("lose");
  }

  return {
    booted: false,
    screen: "home",
    profiles: [],
    activeId: null,
    battle: null,
    codexReturn: null,
    notice: null,
    task: "none",
    selectedFighterId: null,
    eliteSelection: COLOSSUS.id,
    training: null,
    muted: false,
    musicOn: false,
    faction: "computer",

    boot: () => {
      if (get().booted) return;
      const loaded = loadSave();
      setMuted(loaded.muted);
      set({
        booted: true,
        profiles: loaded.profiles,
        activeId: loaded.activeId,
        muted: loaded.muted,
        faction: loaded.faction,
        screen: "home",
      });
      if (!bound && typeof document !== "undefined") {
        bound = true;
        const flush = () => {
          const state = get();
          try {
            writeSave(state.profiles, state.activeId, state.muted, state.faction);
          } catch {
            /* quota or private mode */
          }
        };
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "hidden") flush();
        });
        window.addEventListener("pagehide", flush);
      }
    },

    setNotice: (notice) => set({ notice }),
    setFaction: (faction) => {
      const state = get();
      if (state.faction === faction || expeditionCommitted(activeProfile(state)?.runTree)) return;
      const profiles = state.profiles.map((profile) => profile.id === state.activeId
        ? touch(profile, {
            room: 1,
            runTree: undefined,
            enemyLedger: emptyEnemyLedger(),
            fightLog: [],
            fightRecords: [],
            lastFightStats: undefined,
            completedRunStats: undefined,
            completedRoomStats: undefined,
            bossReward: undefined,
          })
        : profile);
      set({ faction, profiles, notice: null });
      try {
        writeSave(profiles, state.activeId, state.muted, faction);
      } catch {
        set({ notice: "The ledger could not be saved in this browser." });
      }
    },
    toggleMuted: () => {
      const muted = !get().muted;
      setMuted(muted);
      set({ muted });
      try {
        writeSave(get().profiles, get().activeId, muted, get().faction);
      } catch {
        /* ignore */
      }
    },
    toggleMusic: () => set((state) => ({ musicOn: !state.musicOn })),
    setMusicOn: (enabled) => set({ musicOn: enabled }),

    createProfile: (name) => {
      const deck = startingDeck();
      const profile: Profile = {
        version: 1,
        id: crypto.randomUUID(),
        name: name.trim().slice(0, 24) || "Climber",
        campaignLevel: 1,
        room: 1,
        credits: 200,
        removals: 0,
        tonics: 0,
        potions: emptyPotionStock(),
        deck,
        cardCollection: deck,
        nextCard: 11,
        fightLog: [],
        pointPool: 0,
        pointPurchases: 0,
        fighters: [],
        setup: "draft",
        draftPicks: [],
        draftNames: {},
        expedition: false,
        tended: false,
        wins: 0,
        losses: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        banditPrize: false,
        prizeNote: "",
      cardStats: {},
      enemyLedger: emptyEnemyLedger(),
      itemStash: [],
      };
      persist(set, get, [profile, ...get().profiles], profile.id);
      set({ screen: "draft", battle: null, notice: null, task: "none", selectedFighterId: null });
    },

    chargeDealer: () => {
      if (get().screen !== "camp" || expeditionCommitted(activeProfile(get())?.runTree)) return;
      const state = get();
      const profile = activeProfile(state);
      if (state.screen !== "camp" || state.task !== "legends" || state.battle || profile?.runTree?.ascensionLevel
        || !profile || !dealerOwned(profile) || profile.dealer?.charged || profile.credits < DEALER_COST) return;
      saveDealer(profile, true, profile.credits - DEALER_COST);
    },

    activateDealer: () => {
      const state = get();
      const profile = activeProfile(state);
      const battle = state.battle;
      if (state.screen !== "battle" || !profile || !dealerOwned(profile) || !profile.dealer?.charged
        || !battle || battle.ascensionLevel || battle.phase !== "assign" || battle.dealerActive || battle.outcome) return;
      const extra = drawCards(battle.draw, battle.discard, 1);
      const nextBattle = {
          ...battle, dealerActive: true, draw: extra.draw, discard: extra.discard,
          hand: [...battle.hand, ...extra.drawn], confirmEnd: false,
          log: [...battle.log, "Dealer is active. Draw one additional card this battle."],
      };
      if (battle.eliteBossId) {
        if (!checkpointElite(profile, nextBattle, { dealer: { owned: true, charged: false } })) return;
      } else {
        if (!saveDealer(profile, false)) return;
        set({ battle: nextBattle });
      }
      if (extra.drawn.length) dealHand(extra.drawn.length);
    },

    startRelicReview: () => {
      if (!ASCENSION_PLAYTEST || get().screen !== "home") return;
      const existing = get().profiles.find((profile) => profile.id === RELIC_REVIEW_ID);
      if (existing) {
        get().openProfile(existing.id);
        return;
      }
      const fighters = (["warrior", "ranger", "wizard", "cleric"] as const).map((classId, index) => ({
        id: crypto.randomUUID(), classId, name: CLASSES[classId].name, slot: index + 1,
        level: 4, hp: 1500, points: { ...suggestedAllocation(classId), stamina: 40 },
      }));
      const profile = normalizeProfile({
        id: RELIC_REVIEW_ID, name: "Relic Review", setup: "ready", credits: 1000, fighters,
      }, "computer");
      if (!profile) return;
      set({ faction: "computer" });
      persist(set, get, [profile, ...get().profiles], profile.id);
      get().openProfile(profile.id);
    },

    startCurseReview: () => {
      if (!ASCENSION_PLAYTEST || get().screen !== "home") return;
      const faction = "computer";
      const level = 7;
      const route = createRunTree(faction);
      const firstRoom = route.nodes[0]!;
      const fighters: Fighter[] = (["warrior", "ranger", "wizard", "cleric"] as const).map((classId, index) => {
        const fighter: Fighter = {
          id: crypto.randomUUID(),
          name: CLASSES[classId].name,
          classId,
          slot: (index + 1) as Fighter["slot"],
          level: 4,
          xp: 0,
          unspent: 0,
          points: { ...suggestedAllocation(classId), stamina: 60 },
          hp: 0,
          backpack: emptyBackpack(),
        };
        return { ...fighter, hp: fighterGearStats(fighter).hp };
      });
      const profile = normalizeProfile({
        id: "ascension-curse-review-v1",
        name: "Curse of Agony Review",
        setup: "ready",
        fighters,
        runTree: {
          ...route,
          currentLevel: firstRoom.level,
          currentNodeId: firstRoom.id,
          selectedNodeId: firstRoom.id,
          ascensionLevel: level,
          ascensionDeck: applyBurden(makeAscensionDeck(fighters, []), level),
        },
        ascension: {
          selection: { mode: "ascension", faction, level },
          progress: { [faction]: { standardCleared: true, highestCompleted: level - 1 } },
        },
      }, faction);
      if (!profile) return;
      set({ faction, screen: "map", battle: null, notice: null, task: "none", selectedFighterId: fighters[0]!.id });
      persist(set, get, [profile, ...get().profiles.filter((entry) => entry.id !== profile.id)], profile.id);
      get().startBattle();
    },

    openProfile: (id) => {
      const profile = get().profiles.find((entry) => entry.id === id);
      if (!profile) return;
      const tree = profile.runTree;
      const activeNode = tree?.nodes.find((node) => node.id === tree?.currentNodeId);
      const recoveredSummit = activeNode?.kind === "boss" && !tree?.ascensionLevel && tree?.completedNodeIds.includes(activeNode.id);
      const screen: Screen = profile.setup === "draft" ? "draft" : profile.setup === "points" ? "points"
        : tree?.ascensionReward || tree?.standardGearReward?.length ? "ascension-reward"
        : recoveredSummit || (profile.bossReward && !profile.bossReward.claimed) ? "ascend"
        : activeNode?.kind === "treasure" && !activeNode.rewardClaimed ? "treasure" : tree ? "map" : "camp";
      const profiles = recoveredSummit
        ? get().profiles.map((entry) => entry.id === id ? touch(entry, { runTree: undefined }) : entry)
        : get().profiles;
      const front = profile.fighters.find((fighter) => fighter.slot === 1) ?? profile.fighters[0];
      set({ profiles, activeId: id, faction: tree?.faction ?? get().faction, screen: profile.eliteBattle ? "battle" : screen, battle: profile.eliteBattle ?? null, notice: null, task: "none", selectedFighterId: front?.id ?? null });
      try {
        writeSave(get().profiles, id, get().muted, get().faction);
      } catch {
        /* ignore */
      }
    },

    deleteProfile: (id) => {
      const profiles = get().profiles.filter((profile) => profile.id !== id);
      const activeId = get().activeId === id ? null : get().activeId;
      persist(set, get, profiles, activeId);
      set({ screen: "home", battle: null });
    },

    goHome: () => {
      if (get().battle && !get().battle?.outcome && (!get().battle?.eliteBossId || get().battle?.phase !== "assign")) return;
      set({ screen: "home", battle: null, task: "none", notice: null });
    },
    openCodex: () => {
      if (get().screen === "battle" && get().battle?.phase !== "assign" && !get().battle?.outcome) return;
      const screen = get().screen;
      set({ codexReturn: screen === "codex" ? get().codexReturn : screen, screen: "codex" });
    },
    closeCodex: () => set({ screen: get().codexReturn ?? "home", codexReturn: null }),

    toggleDraft: (classId) => {
      const profile = activeProfile(get());
      if (!profile || profile.setup !== "draft" || profile.expedition) return;
      const picks = profile.draftPicks.includes(classId)
        ? profile.draftPicks.filter((id) => id !== classId)
        : profile.draftPicks.length >= PARTY_SIZE
          ? profile.draftPicks
          : [...profile.draftPicks, classId];
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { draftPicks: picks }) : entry));
      persist(set, get, profiles);
    },

    toggleExpedition: () => {
      const profile = activeProfile(get());
      if (!profile || profile.setup !== "draft") return;
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { expedition: !profile.expedition }) : entry,
      );
      persist(set, get, profiles);
    },

    renameDraft: (classId, name) => {
      const profile = activeProfile(get());
      if (!profile) return;
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { draftNames: { ...entry.draftNames, [classId]: name.slice(0, 16) } }) : entry,
      );
      persist(set, get, profiles);
    },

    confirmDraft: () => {
      const profile = activeProfile(get());
      if (!profile) return;
      const classIds = profile.expedition ? [...CLASS_IDS] : profile.draftPicks;
      if (!profile.expedition && classIds.length !== PARTY_SIZE) return;
      const fighters: Fighter[] = classIds.map((classId, index) => ({
        id: crypto.randomUUID(),
        name: profile.draftNames[classId]?.trim() || CLASSES[classId].defaultName,
        classId,
        points: emptyPoints(),
        unspent: STARTING_POINTS,
        level: 1,
        xp: 0,
        slot: index < PARTY_SIZE ? ((index + 1) as Fighter["slot"]) : null,
        hp: 0,
        backpack: emptyBackpack(),
      }));
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters, setup: "points" }) : entry));
      persist(set, get, profiles);
      set({ screen: "points", selectedFighterId: fighters[0]?.id ?? null, notice: null });
    },

    backToDraft: () => {
      const profile = activeProfile(get());
      if (!profile || profile.setup !== "points") return;
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { setup: "draft" }) : entry,
      );
      persist(set, get, profiles);
      set({ screen: "draft", battle: null, task: "none", notice: null });
    },

    applySuggestedAllocation: (fighterId) => {
      const profile = activeProfile(get());
      if (!profile || profile.setup !== "points") return;
      const fighters = profile.fighters.map((fighter) => {
        if (fighter.id !== fighterId) return fighter;
        const points = suggestedAllocation(fighter.classId);
        const placed = ATTRIBUTES.reduce((sum, attr) => sum + points[attr], 0);
        const budget = ATTRIBUTES.reduce((sum, attr) => sum + fighter.points[attr], fighter.unspent);
        if (budget < placed) return fighter;
        const next = { ...fighter, points, unspent: budget - placed };
        return withHpForPoints(next, fighter, false);
      });
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters }) : entry));
      persist(set, get, profiles);
    },

    changePoint: (fighterId, attr, delta) => {
      const profile = activeProfile(get());
      if (!profile || delta === 0) return;
      const open = profile.setup !== "ready";
      if (delta < 0 && !open) return;
      let pool = profile.pointPool ?? 0;
      let changed = false;
      const fighters = profile.fighters.map((fighter) => {
        if (fighter.id !== fighterId) return fighter;
        if (delta < 0) {
          if (fighter.points[attr] <= 0) return fighter;
          const points = { ...fighter.points, [attr]: fighter.points[attr] - 1 };
          changed = true;
          return { ...fighter, points, unspent: fighter.unspent + 1 };
        }
        if (!canAllocatePoint(fighter, attr)) return fighter;
        if (fighter.unspent <= 0 && pool <= 0) return fighter;
        const fromPool = fighter.unspent <= 0;
        if (fromPool) pool -= 1;
        const points = { ...fighter.points, [attr]: fighter.points[attr] + 1 };
        const next = { ...fighter, points, unspent: fromPool ? fighter.unspent : fighter.unspent - 1 };
        changed = true;
        return withHpForPoints(next, fighter, profile.setup === "ready");
      });
      if (!changed) return;
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters, pointPool: pool }) : entry));
      persist(set, get, profiles);
    },

    suggestFighter: (fighterId) => {
      const profile = activeProfile(get());
      if (!profile) return;
      const fighters = profile.fighters.map((fighter) => {
        if (fighter.id !== fighterId || fighter.unspent <= 0) return fighter;
        const extra = suggest(fighter.classId, fighter.unspent);
        const points = { ...fighter.points };
        for (const attr of ATTRIBUTES) points[attr] += extra[attr];
        const next = { ...fighter, points, unspent: 0 };
        return withHpForPoints(next, fighter, profile.setup === "ready");
      });
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters }) : entry));
      persist(set, get, profiles);
    },

    renameFighter: (fighterId, name) => {
      const profile = activeProfile(get());
      if (!profile) return;
      const fighters = profile.fighters.map((fighter) => {
        if (fighter.id !== fighterId) return fighter;
        const trimmed = name.slice(0, 16);
        return { ...fighter, name: trimmed.trim() ? trimmed : fighter.name };
      });
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters }) : entry));
      persist(set, get, profiles);
    },

    lockGifts: () => {
      const profile = activeProfile(get());
      if (!profile) return;
      if (profile.fighters.some((fighter) => fighter.unspent !== 0)) {
        set({ notice: "Place every class point on each fighter before the first room." });
        return;
      }
      const fighters = profile.fighters.map((fighter) => ({
        ...fighter,
        hp: fighterGearStats(fighter).hp,
      }));
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { fighters, setup: "ready" }) : entry,
      );
      persist(set, get, profiles);
      set({
        screen: "camp",
        notice: profile.expedition
          ? "The company is gathered. Choose which four enter, then march."
          : "The line is set. Order them, then march.",
        selectedFighterId: fighters.find((fighter) => fighter.slot === 1)?.id ?? null,
      });
    },

    selectFighter: (id) => set({ selectedFighterId: id }),

    swapFighters: (id) => {
      const profile = activeProfile(get());
      const selected = get().selectedFighterId;
      if (!profile || !selected || selected === id) {
        set({ selectedFighterId: id });
        return;
      }
      const left = profile.fighters.find((fighter) => fighter.id === selected);
      const right = profile.fighters.find((fighter) => fighter.id === id);
      if (!left || !right) return;
      const fighters = profile.fighters.map((fighter) => {
        if (fighter.id === left.id) return { ...fighter, slot: right.slot };
        if (fighter.id === right.id) return { ...fighter, slot: left.slot };
        return fighter;
      });
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters }) : entry));
      persist(set, get, profiles);
      set({ selectedFighterId: id });
    },

    moveSlot: (id, dir) => {
      const profile = activeProfile(get());
      if (!profile) return;
      const fighter = profile.fighters.find((entry) => entry.id === id);
      if (!fighter || fighter.slot == null) return;
      const nextSlot = fighter.slot + dir;
      if (nextSlot < 1 || nextSlot > PARTY_SIZE) return;
      const other = profile.fighters.find((entry) => entry.slot === nextSlot);
      const fighters = profile.fighters.map((entry) => {
        if (entry.id === fighter.id) return { ...entry, slot: nextSlot as Fighter["slot"] };
        if (other && entry.id === other.id) return { ...entry, slot: fighter.slot };
        return entry;
      });
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters }) : entry));
      persist(set, get, profiles);
    },

    tend: () => {
      if (get().screen !== "camp" || expeditionCommitted(activeProfile(get())?.runTree)) return;
      const profile = activeProfile(get());
      if (!profile || profile.tended) return;
      const fighters = tendFighters(profile.fighters);
      if (fighters.every((fighter, index) => fighter === profile.fighters[index])) {
        set({ notice: "No one is bleeding." });
        return;
      }
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { fighters, tended: true }) : entry,
      );
      persist(set, get, profiles);
      set({ notice: "Three breaths of recovery settle over the line." });
    },

    setTask: (task) => { if (!expeditionCommitted(activeProfile(get())?.runTree)) set({ task, notice: null }); },

    useFieldHeal: (fighterId, slot) => {
      const state = get();
      const profile = activeProfile(state);
      if (state.screen !== "map" || state.battle || !expeditionCommitted(profile?.runTree) || !profile?.runTree || profile.runTree.ascensionReward) return;
      const fighter = profile.fighters.find((entry) => entry.id === fighterId && entry.slot != null);
      if (!fighter || fighter.backpack[slot] !== "heal" || fighter.hp <= 0) return;
      const hp = Math.min(fighterGearStats(fighter).hp, fighter.hp + POTION_RESTORE);
      if (hp <= fighter.hp) return;
      const backpack: Fighter["backpack"] = [...fighter.backpack];
      backpack[slot] = null;
      const fighters = profile.fighters.map((entry) => entry.id === fighterId ? { ...entry, hp, backpack } : entry);
      persist(set, get, state.profiles.map((entry) => entry.id === profile.id ? touch(entry, { fighters }) : entry));
      set({ notice: `${fighter.name} recovers ${hp - fighter.hp} HP.` });
    },

    useTonic: (fighterId) => {
      const profile = activeProfile(get());
      if (!profile || profile.tonics <= 0 || get().battle || !["camp", "map"].includes(get().screen)) return;
      let potential = 0;
      const fighters = profile.fighters.map((fighter) => {
        if (fighter.id !== fighterId) return fighter;
        if (get().screen === "map" && fighter.slot == null) return fighter;
        const { restore, maximum } = tonicRecovery(fighter, "hp");
        if (!restore) return fighter;
        potential = Math.round(maximum * TONIC_SHARE);
        return { ...fighter, hp: fighter.hp + restore };
      });
      if (!potential) {
        set({ notice: "That fighter cannot recover HP from a tonic." });
        return;
      }
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { fighters, tonics: profile.tonics - 1, expeditionReport: reportTransition(entry.expeditionReport, fighters, "tonic", false, { id: fighterId, resource: "hp", potential }) }) : entry,
      );
      persist(set, get, profiles);
      set({ task: "none", notice: "The tonic takes." });
    },

    buyRunTonic: (resource, fighterId, quotedCurrent) => {
      const state = get();
      const profile = activeProfile(state);
      const tree = profile?.runTree;
      const room = tree?.nodes.find((node) => node.id === tree.currentNodeId);
      if (!profile || state.screen !== "map" || state.battle || room?.kind !== "store" || room.hidden
        || tree?.ascensionReward || tree?.standardGearReward?.length || !tree?.completedNodeIds.includes(room.id)) return;
      if (resource !== "hp" && resource !== "mana") return;
      const fighter = profile.fighters.find((entry) => entry.id === fighterId && entry.slot != null);
      if (!fighter) return;
      const { current, maximum, restore } = tonicRecovery(fighter, resource);
      if (profile.credits < TONIC_PRICE || restore <= 0 || current !== quotedCurrent) return;
      const fighters = profile.fighters.map((entry) => entry.id === fighterId ? { ...entry, [resource]: current + restore } : entry);
      persist(set, get, state.profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { credits: profile.credits - TONIC_PRICE, fighters, expeditionReport: reportTransition(entry.expeditionReport, fighters, "tonic", false, { id: fighter.id, resource, potential: Math.round(maximum * TONIC_SHARE) }) }) : entry));
      set({ notice: `${fighter.name} drinks a ${TONIC_NAMES[resource]} and recovers ${restore} ${resource === "hp" ? "HP" : "MP"}.` });
    },

    saveBattleDeck: (ids) => {
      const state = get();
      const profile = activeProfile(state);
      if (!profile || state.screen !== "camp" || state.battle || profile.eliteBattle || expeditionCommitted(profile.runTree)) return false;
      const cardCollection = profile.cardCollection ?? profile.deck;
      const owned = new Map(cardCollection.map(card => [card.uid, card]));
      const deck = ids.flatMap(id => owned.has(id) ? [owned.get(id)!] : []);
      if (!deck.length || deck.length !== ids.length || new Set(ids).size !== ids.length) return false;
      const profiles = state.profiles.map(entry => entry.id === profile.id ? touch(entry, { cardCollection, deck }) : entry);
      try {
        writeSave(profiles, state.activeId, state.muted, state.faction);
      } catch {
        return false;
      }
      set({ profiles });
      return true;
    },

    buy: (id, includeInDeck = false) => {
      if (get().screen !== "camp" || expeditionCommitted(activeProfile(get())?.runTree)) return;
      const profile = activeProfile(get());
      if (!profile) return;
      const item = SHOP.find((entry) => entry.id === id);
      if (!item) return;
      if (isSignatureCard(id) && !signatureUnlocked(profile, id)) {
        set({ notice: id === "bodyguard" ? BODYGUARD.unlock : "Defeat the Ancient Colossus to unlock this card." });
        return;
      }
      if (profile.credits < item.cost) {
        set({ notice: "Not enough credits." });
        return;
      }
      const deck = [...profile.deck];
      const cardCollection = [...(profile.cardCollection ?? profile.deck)];
      let tonics = profile.tonics;
      let nextCard = profile.nextCard ?? 1;
      if (item.id === "tonic") tonics += 1;
      else {
        const card = { uid: crypto.randomUUID(), kind: item.id as CardKind, rank: 1, no: nextCard };
        cardCollection.push(card);
        if (includeInDeck) deck.push(card);
        nextCard += 1;
      }
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { deck, cardCollection, tonics, nextCard, credits: profile.credits - item.cost }) : entry,
      );
      persist(set, get, profiles);
      set({ notice: item.id === "tonic" ? `${item.name} is yours.`
        : `${item.name} added to the ${includeInDeck ? "collection and Battle Deck" : "Card Collection"}.` });
    },

    buyElixir: () => {
      const profile = activeProfile(get());
      if (!profile || get().screen !== "camp" || expeditionCommitted(profile.runTree)
        || !colossusRewardsUnlocked(profile) || profile.credits < ELIXIR.price) return;
      persist(set, get, get().profiles.map(entry => entry.id === profile.id
        ? touch(entry, { credits: entry.credits - ELIXIR.price, colossusElixirs: (entry.colossusElixirs ?? 0) + 1 }) : entry));
      set({ notice: `${ELIXIR.name} is yours.` });
    },

    toggleElixir: (targetId) => {
      const battle = get().battle;
      const profile = activeProfile(get());
      if (!battle || battle.phase !== "assign" || !profile || !colossusRewardsUnlocked(profile)
        || !ascensionModifiers(battle.ascensionLevel).combatConsumables
        || !battle.allies.some(unit => unit.id === targetId && unit.alive && !unit.raisedFromId)) return;
      const queued = battle.elixirTargets ?? [];
      const elixirTargets = queued.includes(targetId) ? queued.filter(id => id !== targetId)
        : queued.length < (profile.colossusElixirs ?? 0) ? [...queued, targetId] : queued;
      set({ battle: { ...battle, elixirTargets, confirmEnd: false } });
    },

    buyPotion: (id) => {
      if (get().screen !== "camp" || expeditionCommitted(activeProfile(get())?.runTree)) return;
      const profile = activeProfile(get());
      if (!profile) return;
      if (profile.credits < POTION_COST) {
        set({ notice: "Not enough credits." });
        return;
      }
      const potions = { ...profile.potions, [id]: (profile.potions[id] ?? 0) + 1 };
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { potions, credits: profile.credits - POTION_COST }) : entry,
      );
      persist(set, get, profiles);
      set({ notice: `${potionName(id)} is in the company stock. Pack it before the next room.` });
    },

    buyPoint: () => {
      const state = get();
      const profile = activeProfile(state);
      if (!profile || !["camp", "training"].includes(state.screen) || expeditionCommitted(profile.runTree)) return;
      const purchaseNumber = (profile.pointPurchases ?? 0) + 1;
      const cost = pointCost(purchaseNumber);
      if (profile.credits < cost) {
        set({ notice: `Not enough credits. The next class point costs ${cost}.` });
        return;
      }
      const pointPool = (profile.pointPool ?? 0) + 1;
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id
          ? touch(entry, { pointPool, pointPurchases: purchaseNumber, credits: profile.credits - cost })
          : entry,
      );
      persist(set, get, profiles);
      set({ notice: `A class point joins the company pool for ${cost} credits. ${pointPool} unplaced. The next point costs ${pointCost(purchaseNumber + 1)}.` });
    },

    upgradeCard: (uid) => {
      if (get().screen !== "camp" || expeditionCommitted(activeProfile(get())?.runTree)) return;
      const profile = activeProfile(get());
      if (!profile || get().screen !== "camp") return;
      const collection = profile.cardCollection ?? profile.deck;
      const card = collection.find((entry) => entry.uid === uid);
      if (!card || !canUpgradeCard(card.kind)) return;
      const rank = cardRank(card);
      const highestHeroLevel = Math.max(1, ...profile.fighters.map(characterLevel));
      if (rank >= highestHeroLevel) {
        set({ notice: `Cards cannot be upgraded beyond your highest Hero's level (${highestHeroLevel}).` });
        return;
      }
      const cost = upgradeCost(rank);
      if (profile.credits < cost) {
        set({ notice: `Not enough credits. Upgrading this card costs ${cost}.` });
        return;
      }
      const upgraded = { ...card, rank: rank + 1 };
      const cardCollection = collection.map(entry => entry.uid === uid ? upgraded : entry);
      const deck = profile.deck.map(entry => entry.uid === uid ? upgraded : entry);
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { deck, cardCollection, credits: profile.credits - cost }) : entry,
      );
      persist(set, get, profiles);
      set({ notice: `${CARD_INFO[card.kind].name} is now level ${rank + 1} for ${cost} credits. The next upgrade of this card costs ${upgradeCost(rank + 1)}.` });
    },

    removeCard: (kind) => {
      const profile = activeProfile(get());
      const storeNode = profile?.runTree?.nodes.find((entry) => entry.id === profile.runTree?.currentNodeId);
      if (profile?.runTree?.ascensionLevel) return;
      if (!profile || get().screen !== "map" || storeNode?.kind !== "store") return;
      const cost = removalCost(profile.removals ?? 0);
      if (profile.deck.length <= 1) {
        set({ notice: "The deck must keep one card." });
        return;
      }
      if (!profile.deck.some((card) => card.kind === kind)) return;
      if (profile.credits < cost) {
        set({ notice: "Not enough credits." });
        return;
      }
      const index = profile.deck.reduce((lowest, card, cardIndex) => {
        if (card.kind !== kind) return lowest;
        if (lowest < 0) return cardIndex;
        const rankDiff = cardRank(card) - cardRank(profile.deck[lowest]!);
        if (rankDiff !== 0) return rankDiff < 0 ? cardIndex : lowest;
        return (card.no || 0) < (profile.deck[lowest]!.no || 0) ? cardIndex : lowest;
      }, -1);
      const removed = profile.deck[index];
      const deck = profile.deck.filter((_, cardIndex) => cardIndex !== index);
      const removals = (profile.removals ?? 0) + 1;
      const profiles = get().profiles.map((entry) =>
        entry.id === profile.id ? touch(entry, { deck, cardCollection: profile.cardCollection ?? profile.deck, removals, credits: profile.credits - cost }) : entry,
      );
      persist(set, get, profiles);
      set({
        notice: `${CARD_INFO[kind].name}, level ${cardRank(removed)}, moves to the collection. The lowest copy is always the one removed. The next removal costs ${removalCost(removals)}.`,
      });
    },

    packPotion: (fighterId, id) => {
      const profile = activeProfile(get());
      if (!profile || get().battle || (get().screen !== "camp" && (get().screen !== "map" || !expeditionCommitted(profile.runTree)))) return;
      if ((profile.potions[id] ?? 0) <= 0) return;
      const fighter = profile.fighters.find((entry) => entry.id === fighterId);
      if (!fighter || (get().screen === "map" && fighter.slot == null)) return;
      const backpack: Fighter["backpack"] = [fighter.backpack?.[0] ?? null, fighter.backpack?.[1] ?? null];
      if (backpack[0] == null) backpack[0] = id;
      else if (backpack[1] == null) backpack[1] = id;
      else {
        set({ notice: `${fighter.name}'s backpack is full.` });
        return;
      }
      const potions = { ...profile.potions, [id]: profile.potions[id] - 1 };
      const fighters = profile.fighters.map((entry) => (entry.id === fighterId ? { ...entry, backpack } : entry));
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters, potions }) : entry));
      persist(set, get, profiles);
    },

    unpackPotion: (fighterId, slot) => {
      const profile = activeProfile(get());
      if (!profile || get().battle || (get().screen !== "camp" && (get().screen !== "map" || !expeditionCommitted(profile.runTree)))) return;
      const fighter = profile.fighters.find((entry) => entry.id === fighterId);
      const item = fighter?.backpack?.[slot];
      if (!fighter || !item || (get().screen === "map" && fighter.slot == null)) return;
      const backpack = [fighter.backpack[0], fighter.backpack[1]] as Fighter["backpack"];
      backpack[slot] = null;
      const potions = { ...profile.potions, [item]: (profile.potions[item] ?? 0) + 1 };
      const fighters = profile.fighters.map((entry) => (entry.id === fighterId ? { ...entry, backpack } : entry));
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters, potions }) : entry));
      persist(set, get, profiles);
    },

    setAscensionSelection: (change) => {
      const state = get();
      const profile = activeProfile(state);
      if (!profile || !["camp", "expeditions"].includes(state.screen) || expeditionCommitted(profile.runTree)) return;
      const previous = profile.ascension ?? { selection: DEFAULT_ASCENSION_SELECTION, progress: {} };
      const faction = change.faction ?? previous.selection.faction ?? state.faction;
      const unlocked = highestUnlockedAscension(previous.progress[faction]);
      if (change.level !== undefined && (!Number.isInteger(change.level) || change.level < 1 || change.level > unlocked)) return;
      const level = change.level ?? (faction === previous.selection.faction && previous.selection.level <= unlocked ? previous.selection.level : 1);
      const selection = { mode: change.mode ?? previous.selection.mode, faction, level };
      const profiles = state.profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { ascension: { ...previous, selection } })
        : entry);
      persist(set, get, profiles);
    },

    openRunMap: () => {
      const profile = activeProfile(get());
      if (!profile || profile.setup !== "ready" || !["camp", "expeditions", "map"].includes(get().screen) || (profile.bossReward && !profile.bossReward.claimed)) return;
      const runTree = profile.runTree ?? createRunTree(get().faction);
      const profiles = get().profiles.map((entry) => entry.id === profile.id ? touch(entry, profile.runTree ? { runTree } : { runTree, enemyLedger: emptyEnemyLedger(), fightRecords: [], lastFightStats: undefined, completedRunStats: undefined, completedRoomStats: undefined }) : entry);
      persist(set, get, profiles);
      set({ screen: "map", battle: null, task: "none", notice: null });
    },

    startAscension: (optional = []) => {
      const state = get();
      const profile = activeProfile(state);
      const selection = profile?.ascension?.selection;
      if (!profile || profile.setup !== "ready" || !["camp", "expeditions"].includes(state.screen) || selection?.mode !== "ascension") return;
      const faction = selection.faction ?? state.faction;
      const unlocked = highestUnlockedAscension(profile.ascension?.progress[faction]);
      if (!Number.isInteger(selection.level) || selection.level < 1 || selection.level > unlocked) return;
      if (expeditionCommitted(profile.runTree) || (profile.bossReward && !profile.bossReward.claimed)) {
        set({ notice: "Finish the open Standard expedition or its cache before beginning Ascension." });
        return;
      }
      if (profile.fighters.filter((fighter) => fighter.slot != null).length !== PARTY_SIZE) return;
      const eligible = eligibleAscensionCards(profile.fighters, true, profile);
      if (optional.length > 2 || new Set(optional).size !== optional.length || optional.some((kind) => !eligible.includes(kind))) return;
      const runTree = { ...createRunTree(faction), ascensionLevel: selection.level, ascensionDeck: applyBurden(makeAscensionDeck(profile.fighters, optional, profile), selection.level) };
      const profiles = state.profiles.map((entry) => entry.id === profile.id ? touch(entry, {
        runTree, room: 1, fighters: readyExpeditionParty(entry.fighters), tended: false,
        expeditionReport: reportTransition(createCombatReport(FACTION_NAMES[faction], "Ascension", false, selection.level), readyExpeditionParty(entry.fighters), "adjustment", true), enemyLedger: emptyEnemyLedger(), fightRecords: [], fightLog: [], lastFightStats: undefined,
        completedRunStats: undefined, completedRoomStats: undefined, bossReward: undefined,
      }) : entry);
      set({ faction });
      persist(set, get, profiles);
      set({ screen: "map", battle: null, task: "none", notice: null });
    },

    openTraining: () => {
      const state = get();
      if (state.screen !== "camp" || state.battle || activeProfile(state)?.setup !== "ready") return;
      set({ screen: "training", task: "none", training: { fighterId: null, draft: {} }, notice: null });
    },

    selectTrainingFighter: id => {
      const state = get();
      if (state.screen !== "training" || !state.training || !activeProfile(state)?.fighters.some(fighter => fighter.id === id)) return;
      set({ training: { ...state.training, fighterId: id }, notice: null });
    },

    editTrainingPoint: (id, attr, delta) => {
      const state = get();
      const profile = activeProfile(state);
      if (state.screen !== "training" || !state.training || !profile) return;
      set({ training: { ...state.training, draft: editTrainingDraft(profile, state.training.draft, id, attr, delta) } });
    },

    resetTrainingPoints: () => {
      const state = get();
      if (state.screen === "training" && state.training) set({ training: { ...state.training, draft: {} } });
    },

    leaveTraining: save => {
      const state = get();
      const profile = activeProfile(state);
      if (state.screen !== "training" || !state.training || !profile) return;
      if (save && Object.keys(state.training.draft).length) {
        const result = validateTrainingDraft(profile, state.training.draft);
        if (!result) {
          set({ notice: "These allocations exceed the available class points. Reset or adjust them before saving." });
          return;
        }
        const fighters = result.fighters.map((fighter, index) => fighter === profile.fighters[index]
          ? fighter : withHpForPoints(fighter, profile.fighters[index]!, true));
        const profiles = state.profiles.map(entry => entry.id === profile.id ? touch(entry, { fighters, pointPool: result.pool }) : entry);
        try {
          writeSave(profiles, state.activeId, state.muted, state.faction);
        } catch {
          set({ notice: "Could not save your allocations. Free browser storage and try again." });
          return;
        }
        set({ profiles });
      }
      set({ screen: "camp", task: "none", training: null, notice: null });
    },

    openExpeditions: () => {
      const state = get();
      if (state.screen !== "camp" || state.battle || activeProfile(state)?.setup !== "ready") return;
      set({ screen: "expeditions", task: "none", notice: null });
    },

    closeExpeditions: () => {
      if (get().screen !== "expeditions") return;
      set({ screen: "camp", task: "none", notice: null });
    },

    returnFromScout: () => {
      const state = get();
      const profile = activeProfile(state);
      if (state.screen !== "map" || state.battle || expeditionCommitted(profile?.runTree)) return;
      set({ screen: "camp", task: "none", notice: null });
    },

    abandonExpedition: () => {
      const state = get();
      const profile = activeProfile(state);
      const tree = profile?.runTree;
      if (state.screen !== "map" || !profile || !tree || !expeditionCommitted(tree) || tree.ascensionReward || tree.standardGearReward?.length) return;
      const profiles = state.profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { runTree: undefined, room: 1, expeditionReport: undefined, lastExpeditionReport: endReportEncounter(entry.expeditionReport, "abandoned") ?? entry.lastExpeditionReport })
        : entry);
      persist(set, get, profiles);
      set({ screen: "camp", battle: null, task: "none", notice: "Expedition abandoned." });
    },

    claimAscensionReward: (itemId, fighterId) => {
      const state = get();
      const profile = activeProfile(state);
      const tree = profile?.runTree;
      const reward = tree?.ascensionReward;
      if (state.screen !== "ascension-reward" || !profile || !tree?.ascensionLevel || !reward) return;
      if (reward.kind === "gear" && !reward.choices.length) return;
      if (itemId !== null && !reward.choices.includes(itemId)) return;
      const item = gearById(itemId ?? undefined);
      const inventory = item ? receiveGear(profile, item, fighterId) : {};
      if (!inventory || (itemId !== null && !item)) return;
      const summit = reward.kind === "summit";
      const credits = item ? 0 : summit ? 250 : 75;
      const nextReward = reward.kind === "gear" && reward.cards?.length ? { ...reward, choices: [] } : undefined;
      const profiles = state.profiles.map((entry) => entry.id === profile.id ? touch(entry, {
        ...inventory,
        credits: profile.credits + credits,
        runTree: summit ? undefined : { ...tree, ascensionReward: nextReward },
        ...(summit ? { room: 1 } : {}),
      }) : entry);
      persist(set, get, profiles);
      set({ screen: summit ? "camp" : nextReward ? "ascension-reward" : "map", battle: null, task: "none",
        notice: item ? fighterId ? `${item.name} equipped.` : `${item.name} added to the stash.` : `${credits} credits added to the company purse.` });
    },

    claimAscensionEliteCard: (kind) => {
      const state = get();
      const profile = activeProfile(state);
      const tree = profile?.runTree;
      const deck = tree?.ascensionDeck;
      const reward = tree?.ascensionReward;
      if (state.screen !== "ascension-reward" || !profile || !tree || !deck || reward?.kind !== "gear" || !reward.cards?.length) return;
      if (kind !== null && (!reward.cards.includes(kind) || !eligibleAscensionCards(profile.fighters, false, profile).includes(kind))) return;
      const nextReward = reward.choices.length ? { ...reward, cards: undefined } : undefined;
      const runTree = { ...tree, ascensionDeck: kind ? addAscensionCard(deck, kind) : deck, ascensionReward: nextReward };
      persist(set, get, state.profiles.map((entry) => entry.id === profile.id ? touch(entry, { runTree }) : entry));
      set({ screen: nextReward ? "ascension-reward" : "map", notice: kind ? `${CARD_INFO[kind].name} added to the Ascension deck.` : null });
    },

    activateRunNode: (nodeId) => {
      const profile = activeProfile(get());
      const tree = profile?.runTree;
      const node = tree?.nodes.find((entry) => entry.id === nodeId);
      if (get().screen !== "map" || !profile || !tree || !node || !canEnterRunNode(tree, node)) return;
      const alreadySelected = tree.selectedNodeId === nodeId;
      if (alreadySelected && !node.hidden) {
        get().enterRunNode();
        return;
      }
      const nodes = alreadySelected
        ? tree.nodes.map((entry) => entry.id === nodeId ? { ...entry, hidden: false } : entry)
        : tree.nodes;
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { runTree: { ...tree, nodes, selectedNodeId: nodeId } })
        : entry);
      persist(set, get, profiles);
    },

    enterRunNode: () => {
      const profile = activeProfile(get());
      const tree = profile?.runTree;
      const node = tree?.nodes.find((entry) => entry.id === tree.selectedNodeId);
      if (get().screen !== "map" || !profile || !tree || !node || node.hidden || !canEnterRunNode(tree, node)) return;
      if (!expeditionCommitted(tree) && profile.fighters.filter((fighter) => fighter.slot != null).length !== PARTY_SIZE) {
        set({ notice: "Choose four fighters in the village before departing." });
        return;
      }
      const isCombat = node.kind === "fight" || node.kind === "elite" || node.kind === "boss";
      const party = profile.fighters.filter((fighter) => fighter.slot != null);
      const heldGearIds = profile.fighters.flatMap((fighter) => Object.values(fighter.equipment ?? {}));
      const eligibleItems = preferUnownedGear(
        eligibleGearForFaction(get().faction, (party.length ? party : profile.fighters).map((fighter) => fighter.classId), node.level),
        profile.itemStash,
        heldGearIds,
      );
      const eligibleStoreGear = preferUnownedGear(
        eligibleGearForFaction(get().faction, profile.fighters.map((fighter) => fighter.classId), node.level, "merchant"),
        profile.itemStash,
        heldGearIds,
      );
      const storeCards = runStoreCardPool(profile);
      const offeredStoreCard = node.kind === "store" && !tree.ascensionLevel
        ? node.storeCardId ?? storeCards[Math.floor(Math.random() * storeCards.length)]
        : node.storeCardId;
      const ascensionStoreCards = tree.ascensionDeck && node.kind === "store"
        ? node.ascensionStoreCards ?? ascensionCardOffers(profile.fighters, 3, profile).map((kind) => ({ kind, bought: false }))
        : node.ascensionStoreCards;
      const ascensionTreasureCard = tree.ascensionDeck && node.kind === "treasure"
        ? node.ascensionTreasureCard ?? ascensionCardOffers(profile.fighters, 1, profile)[0]
        : node.ascensionTreasureCard;
      const offeredStoreGear = node.kind === "store"
        ? node.storeGearId ?? pickTreasureGear(eligibleStoreGear, node.level)?.id
        : node.storeGearId;
      const offeredItem = node.kind === "treasure"
        ? node.rewardItemId ?? pickRewardGear(eligibleItems, node.level)?.id ?? GEAR[0]!.id
        : node.rewardItemId;
      const offeredPotion = node.kind === "treasure"
        ? node.rewardPotionId ?? (["heal", "fortitude", "mana-juice", "sleep"] as PotionId[])[Math.floor(Math.random() * 4)]
        : node.rewardPotionId;
      const currentTree = {
        ...tree,
        currentLevel: node.level,
        currentNodeId: node.id,
        selectedNodeId: null,
        completedNodeIds: isCombat || node.kind === "treasure" ? tree.completedNodeIds : [...new Set([...tree.completedNodeIds, node.id])],
        nodes: tree.nodes.map((entry) => entry.id === node.id ? {
          ...entry,
          hidden: false,
          rewardItemId: offeredItem,
          rewardPotionId: offeredPotion,
          storeCardId: offeredStoreCard,
          storeGearId: offeredStoreGear,
          ascensionStoreCards,
          ascensionTreasureCard,
        } : entry),
      };
      const firstStandardRoom = !expeditionCommitted(tree);
      const startingFighters = firstStandardRoom ? readyExpeditionParty(profile.fighters) : profile.fighters;
      const canRest = node.kind === "rest" && (Boolean(tree.ascensionLevel) || !profile.tended || firstStandardRoom);
      const fighters = canRest ? restExpeditionParty(startingFighters) : startingFighters;
      const recovered = fighters.some((fighter, index) => fighter !== startingFighters[index]);
      const report = firstStandardRoom
        ? reportTransition(createCombatReport(FACTION_NAMES[tree.faction], "Standard"), startingFighters, "adjustment", true)
        : profile.expeditionReport;
      const expeditionReport = canRest ? reportTransition(report, fighters, "rest") : report;
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, {
          runTree: currentTree,
          expeditionReport,
          fighters,
          tended: firstStandardRoom ? false : entry.tended || (!tree.ascensionLevel && recovered),
        }) : entry);
      persist(set, get, profiles);
      if (isCombat) {
        set({ screen: "map", notice: null });
      } else if (node.kind === "treasure") {
        set({ screen: "treasure", notice: null });
      } else if (node.kind === "rest") {
        set({ screen: "map", notice: recovered ? "The party recovers HP and mana at the resting place." : "No further recovery was available at this resting place." });
      } else {
        set({ screen: "map", notice: tree.ascensionLevel ? "A traveling store opens for the party." : "A traveling store opens for the party. One card and one piece of gear are in stock." });
      }
    },

    claimTreasure: (choice, fighterId) => {
      const profile = activeProfile(get());
      const tree = profile?.runTree;
      const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
      if (!profile || !tree || node?.kind !== "treasure" || node.rewardClaimed || get().screen !== "treasure") return;
      let inventory = { fighters: profile.fighters, itemStash: [...(profile.itemStash ?? [])] };
      const potions = { ...profile.potions };
      let credits = profile.credits;
      let notice = "";
      let ascensionDeck = tree.ascensionDeck;
      if (choice === "card") {
        const kind = node.ascensionTreasureCard;
        if (!ascensionDeck || !kind || !eligibleAscensionCards(profile.fighters, false, profile).includes(kind)) return;
        ascensionDeck = addAscensionCard(ascensionDeck, kind);
        notice = `${CARD_INFO[kind].name} added to the Ascension deck.`;
      } else if (choice === "item") {
        const item = gearById(node.rewardItemId);
        const received = item && receiveGear(profile, item, fighterId);
        if (!item || !received) return;
        inventory = received;
        notice = fighterId === undefined ? `${item.name} added to the stash.` : `${item.name} equipped.`;
      } else if (choice === "potion" && node.rewardPotionId) {
        potions[node.rewardPotionId] += 1;
        notice = `${node.rewardPotionId === "mana-juice" ? "Mana Juice" : node.rewardPotionId[0]!.toUpperCase() + node.rewardPotionId.slice(1)} added to the supplies.`;
      } else if (choice === "credits") {
        credits += 50;
        notice = "You pocket 50 credits.";
      } else return;
      const runTree = {
        ...tree,
        ascensionDeck,
        completedNodeIds: [...new Set([...tree.completedNodeIds, node.id])],
        nodes: tree.nodes.map((entry) => entry.id === node.id ? { ...entry, rewardClaimed: true } : entry),
      };
      const profiles = get().profiles.map((entry) => entry.id === profile.id ? touch(entry, { ...inventory, credits, potions, runTree }) : entry);
      persist(set, get, profiles);
      set({ screen: "map", notice });
    },

    claimBossReward: (choice, fighterId) => {
      const profile = activeProfile(get());
      const reward = profile?.bossReward;
      if (!profile || !reward || reward.claimed || get().screen !== "ascend") return;
      let inventory = { fighters: profile.fighters, itemStash: [...(profile.itemStash ?? [])] };
      const deck = [...profile.deck];
      const cardCollection = [...(profile.cardCollection ?? profile.deck)];
      let nextCard = profile.nextCard ?? 1;
      let credits = profile.credits;
      let notice = "";
      if (choice === "item") {
        const item = gearById(reward.itemId);
        const received = item && receiveGear(profile, item, fighterId);
        if (!item || !received) return;
        inventory = received;
        notice = fighterId === undefined ? `${item.name} added to the stash.` : `${item.name} equipped.`;
      } else if (choice === "card") {
        const card = { uid: crypto.randomUUID(), kind: reward.cardKind, rank: 1, no: nextCard };
        cardCollection.push(card);
        deck.push(card);
        nextCard += 1;
        notice = `${CARD_INFO[reward.cardKind].name} added to the deck for ${CLASSES[reward.cardClassId].name}.`;
      } else {
        credits += 250;
        notice = "250 credits added to the company purse.";
      }
      // An earlier save may have landed between the victory and the Continue button.
      // A pending Standard boss cache proves its summit was already won.
      const tree = profile.runTree;
      const summit = tree?.nodes.find((node) => node.id === tree.currentNodeId);
      const runTree = tree && !tree.ascensionLevel && summit?.kind === "boss" && summit.level === 10 ? undefined : tree;
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { ...inventory, credits, deck, cardCollection, nextCard, runTree, bossReward: { ...reward, claimed: true }, prizeNote: `Boss prize chosen: ${notice}` })
        : entry);
      persist(set, get, profiles);
      set({ notice });
    },

    claimFightGear: (itemId, fighterId) => {
      const state = get();
      const battle = state.battle;
      const profile = activeProfile(state);
      const outcome = battle?.outcome;
      const pending = profile?.runTree?.standardGearReward;
      const resuming = state.screen === "ascension-reward" && Boolean(pending?.length);
      const inBattle = state.screen === "battle" && battle?.phase === "victory" && outcome?.kind === "victory" && !outcome.equipmentClaimed;
      const choices = resuming ? pending : inBattle ? outcome?.equipmentChoices : undefined;
      if (!profile || !choices?.length) return;
      const item = gearById(itemId ?? undefined);
      if (itemId !== null && (!item || !choices.includes(itemId))) return;
      const inventory = item ? receiveGear(profile, item, fighterId) : {};
      if (!inventory) return;
      const creditBonus = itemId === null ? 75 : 0;
      const pickedName = item?.name ?? "75 credits instead of equipment";
      const prizeNote = profile.prizeNote.replace(/Choose one piece of equipment:[^.]+/, `Equipment selected: ${pickedName}`);
      const runTree = profile.runTree && pending ? { ...profile.runTree, standardGearReward: undefined } : profile.runTree;
      const profiles = state.profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { ...inventory, credits: profile.credits + creditBonus, prizeNote, runTree })
        : entry);
      if (inBattle) {
        set({ battle: { ...battle, outcome: { ...outcome, equipmentClaimed: true, equipmentChoice: itemId ?? "rejected", equipmentEquippedBy: item && fighterId ? profile.fighters.find((entry) => entry.id === fighterId)?.name : undefined } } });
      }
      persist(set, get, profiles);
      if (resuming) set({ screen: "map", notice: item ? `${pickedName} claimed.` : "75 credits added to the company purse." });
    },

    equipGear: (fighterId, slot, itemId) => {
      const profile = activeProfile(get());
      if (!profile || !["camp", "map", "elite-prep"].includes(get().screen) || get().battle) return;
      const fighter = profile.fighters.find((entry) => entry.id === fighterId);
      if (!fighter) return;
      const stash = [...(profile.itemStash ?? [])];
      let equipment = { ...(fighter.equipment ?? {}) };
      if (itemId) {
        const item = GEAR.find((entry) => entry.id === itemId);
        const stashIndex = stash.indexOf(itemId);
        if (!item || stashIndex < 0 || !canEquipGear(item, fighter.classId, slot)) return;
        stash.splice(stashIndex, 1);
        const installed = installGear(equipment, item, slot);
        equipment = installed.equipment;
        stash.push(...installed.displaced);
      } else {
        const removed = removeEquippedGear(equipment, slot);
        if (!removed.removed) return;
        equipment = removed.equipment;
        stash.push(removed.removed);
      }
      const updated = fighterWithEquipment(fighter, equipment, get().screen !== "map");
      if (!updated) {
        set({ notice: `${fighter.name} is too wounded to lose that much maximum HP.` });
        return;
      }
      const fighters = profile.fighters.map((entry) => entry.id === fighterId ? updated : entry);
      const profiles = get().profiles.map((entry) => entry.id === profile.id ? touch(entry, { fighters, itemStash: stash, expeditionReport: reportTransition(entry.expeditionReport, fighters, "adjustment") }) : entry);
      persist(set, get, profiles);
    },

    sellStashedGear: (stashIndex) => {
      const profile = activeProfile(get());
      if (!profile || get().screen !== "camp") return;
      const stash = [...(profile.itemStash ?? [])];
      const [itemId] = stash.splice(stashIndex, 1);
      const item = gearById(itemId);
      if (!item) return;
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { itemStash: stash, credits: entry.credits + item.sellPrice })
        : entry);
      persist(set, get, profiles);
      set({ notice: `${item.name} sold for ${item.sellPrice} credits.` });
    },

    sellEquippedGear: (fighterId, slot) => {
      const profile = activeProfile(get());
      if (!profile || get().screen !== "camp") return;
      const fighter = profile.fighters.find((entry) => entry.id === fighterId);
      const itemId = fighter?.equipment?.[slot];
      const item = gearById(itemId);
      if (!fighter || !item) return;
      const { equipment } = removeEquippedGear(fighter.equipment ?? {}, slot);
      const updated = fighterWithEquipment(fighter, equipment, true);
      if (!updated) return;
      const beforeHp = fighterGearStats(fighter).hp;
      const afterHp = fighterGearStats(updated).hp;
      updated.hp = Math.min(afterHp, Math.max(0, fighter.hp + afterHp - beforeHp));
      const fighters = profile.fighters.map((entry) => entry.id === fighterId ? updated : entry);
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { fighters, credits: entry.credits + item.sellPrice })
        : entry);
      persist(set, get, profiles);
      set({ notice: `${item.name} sold for ${item.sellPrice} credits.` });
    },

    ensureRunStoreStock: () => {
      const profile = activeProfile(get());
      const tree = profile?.runTree;
      const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
      if (!profile || get().screen !== "map" || !tree || node?.kind !== "store" || ((tree.ascensionLevel ? node.ascensionStoreCards : node.storeCardId) && node.storeGearId)) return;
      const cardPool = runStoreCardPool(profile);
      const gearPool = preferUnownedGear(
        eligibleGearForFaction(get().faction, profile.fighters.map((fighter) => fighter.classId), node.level, "merchant"),
        profile.itemStash,
        profile.fighters.flatMap((fighter) => Object.values(fighter.equipment ?? {})),
      );
      const storeCardId = tree.ascensionLevel ? undefined : node.storeCardId ?? cardPool[Math.floor(Math.random() * cardPool.length)];
      const storeGearId = node.storeGearId ?? pickTreasureGear(gearPool, node.level)?.id;
      const ascensionStoreCards = tree.ascensionDeck
        ? node.ascensionStoreCards ?? ascensionCardOffers(profile.fighters, 3, profile).map((kind) => ({ kind, bought: false }))
        : undefined;
      const runTree = {
        ...tree,
        nodes: tree.nodes.map((room) => room.id === node.id ? { ...room, storeCardId, storeGearId, ascensionStoreCards } : room),
      };
      const profiles = get().profiles.map((entry) => entry.id === profile.id ? touch(entry, { runTree }) : entry);
      persist(set, get, profiles);
    },

    buyAscensionCard: (kind) => {
      const state = get();
      const profile = activeProfile(state);
      const tree = profile?.runTree;
      const deck = tree?.ascensionDeck;
      const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
      if (!profile || !tree || !deck || state.screen !== "map" || node?.kind !== "store"
        || profile.credits < ASCENSION_STORE_CARD_PRICE || !eligibleAscensionCards(profile.fighters, false, profile).includes(kind)) return;
      const offer = node.ascensionStoreCards?.find((entry) => entry.kind === kind && !entry.bought);
      if (!offer) return;
      const runTree = {
        ...tree,
        ascensionDeck: addAscensionCard(deck, kind),
        nodes: tree.nodes.map((room) => room.id === node.id ? {
          ...room, ascensionStoreCards: room.ascensionStoreCards?.map((entry) => entry.kind === kind ? { ...entry, bought: true } : entry),
        } : room),
      };
      persist(set, get, state.profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { runTree, credits: profile.credits - ASCENSION_STORE_CARD_PRICE }) : entry));
      set({ notice: `${CARD_INFO[kind].name} purchased for the Ascension deck.` });
    },

    removeAscensionCard: (uid) => {
      const state = get();
      const profile = activeProfile(state);
      const tree = profile?.runTree;
      const deck = tree?.ascensionDeck;
      const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
      if (!profile || !tree || !deck || state.screen !== "map" || node?.kind !== "store") return;
      const cost = ascensionRemovalCost(deck);
      if (profile.credits < cost || !canRemoveAscensionCard(deck, uid, profile.fighters)) return;
      const runTree = { ...tree, ascensionDeck: { ...deck, cards: deck.cards.filter((card) => card.uid !== uid), removals: deck.removals + 1 } };
      persist(set, get, state.profiles.map((entry) => entry.id === profile.id ? touch(entry, { runTree, credits: profile.credits - cost }) : entry));
      set({ notice: "Card removed from the Ascension deck." });
    },

    buyRunCard: () => {
      const profile = activeProfile(get());
      const tree = profile?.runTree;
      const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
      const kind = node?.storeCardId;
      if (!profile || get().screen !== "map" || !tree || tree.ascensionLevel || node?.kind !== "store" || !kind || isSignatureCard(kind)) return;
      if (node.storeCardBought) {
        set({ notice: "This store's card has already been claimed." });
        return;
      }
      if (profile.credits < 250) {
        set({ notice: "The featured card costs 250 credits." });
        return;
      }
      const nextCard = profile.nextCard ?? 1;
      const card = { uid: crypto.randomUUID(), kind, rank: 1, no: nextCard };
      const deck = [...profile.deck, card];
      const cardCollection = [...(profile.cardCollection ?? profile.deck), card];
      const runTree = {
        ...tree,
        nodes: tree.nodes.map((room) => room.id === node.id ? { ...room, storeCardBought: true } : room),
      };
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { deck, cardCollection, nextCard: nextCard + 1, credits: profile.credits - 250, runTree })
        : entry);
      persist(set, get, profiles);
      set({ notice: `${CARD_INFO[kind].name} joins the deck for 250 credits.` });
    },

    buyRunGear: (fighterId) => {
      const profile = activeProfile(get());
      const tree = profile?.runTree;
      const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
      const item = gearById(node?.storeGearId);
      if (!profile || get().screen !== "map" || get().battle || !tree || node?.kind !== "store" || !item) return;
      if (node.storeGearBought) {
        set({ notice: "This store's equipment has already been claimed." });
        return;
      }
      const fighter = profile.fighters.find((entry) => entry.id === fighterId);
      if (!fighter) {
        set({ notice: "That fighter cannot use this equipment." });
        return;
      }
      const targetSlot = item.slot;
      if (!canEquipGear(item, fighter.classId, targetSlot)) {
        set({ notice: "That fighter cannot use this equipment." });
        return;
      }
      const cost = gearPurchasePrice(item);
      if (profile.credits < cost) {
        set({ notice: `${item.name} costs ${cost} credits.` });
        return;
      }
      const inventory = receiveGear(profile, item, fighterId);
      if (!inventory) {
        set({ notice: `${fighter.name} is too wounded to lose that much maximum HP.` });
        return;
      }
      const runTree = {
        ...tree,
        nodes: tree.nodes.map((room) => room.id === node.id ? { ...room, storeGearBought: true } : room),
      };
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { ...inventory, credits: profile.credits - cost, runTree })
        : entry);
      persist(set, get, profiles);
      set({ notice: `${item.name} equipped by ${fighter.name} for ${cost} credits.` });
    },

    openElitePrep: (id = COLOSSUS.id) => {
      const profile = activeProfile(get());
      if (get().screen !== "camp" || get().task !== "legends" || !profile || profile.eliteBattle
        || expeditionCommitted(profile.runTree) || profile.bossReward && !profile.bossReward.claimed) return;
      set({ screen: "elite-prep", eliteSelection: id, notice: null });
    },
    closeElitePrep: () => {
      if (get().screen === "elite-prep") set({ screen: "camp", task: "legends", notice: null });
    },
    startEliteReview: (advanced = false, encounter = COLOSSUS.id) => {
      if (!ASCENSION_PLAYTEST || get().screen !== "home") return;
      const oath = encounter === OATH.id;
      const id = oath ? "private-oath-review" : advanced ? "private-colossus-veterans" : "private-colossus-review";
      const saved = get().profiles.find((entry) => entry.id === id);
      if (!saved) {
        const level = oath ? 3 : advanced ? 5 : 2;
        const equipment = [
          { weapon: "ironwatch-broadsword", chest: "ironwatch-plate" },
          { weapon: "everglade-shortbow" },
          { weapon: "starweave-ash-staff", feet: "starweave-slippers" },
          { weapon: "wood-hammer" },
        ];
        const fighters = (["warrior", "ranger", "wizard", "cleric"] as const).map((classId, index) => {
          const points = suggestedAllocation(classId);
          const development = (["agility", "wisdom", "wisdom", "charisma"] as const)[index]!;
          points[development] += (level - 1) * FIGHTER_BALANCE.pointsPerLevel;
          return {
            id: crypto.randomUUID(), classId, name: CLASSES[classId].name, slot: index + 1,
            level, hp: 500, equipment: equipment[index], points,
            backpack: index === 0 ? ["heal", null] : index === 2 ? ["mana-juice", null] : [null, null],
          };
        });
        const kinds: CardInst["kind"][] = ["melee", "melee", "ranged", "ranged", "ranged", "block", "block", "taunt", "mend", "mend", "old-toby", "scorching-wave"];
        const deck = kinds.map((kind, index) => ({ uid: crypto.randomUUID(), kind, rank: canUpgradeCard(kind) ? level : 1, no: index + 1 }));
        const profile = normalizeProfile({
          id, name: oath ? "Eternal Oath Review" : advanced ? "Colossus Veterans" : "Colossus Review", setup: "ready", credits: 350, fighters, deck,
          ascension: { progress: { [oath ? "bandit" : "computer"]: { standardCleared: true, highestCompleted: 0 } } },
        }, "computer");
        if (!profile) return;
        persist(set, get, [profile, ...get().profiles], id);
      }
      get().openProfile(id);
      if (get().screen === "camp") {
        set({ task: "legends" });
        get().openElitePrep(encounter);
      }
    },
    startBattle: (eliteBossId) => {
      const profile = activeProfile(get());
      if (!profile || profile.setup !== "ready" || get().battle) return;
      if (eliteBossId && (get().screen !== "elite-prep" || !(eliteBossId === OATH.id ? oathUnlocked(profile) : colossusUnlocked(profile))
        || expeditionCommitted(profile.runTree) || profile.eliteBattle)) return;
      const tree = eliteBossId ? undefined : profile.runTree;
      const activeRunNode = tree?.nodes.find((node) => node.id === tree.currentNodeId);
      if (tree?.standardGearReward?.length || (activeRunNode && tree?.completedNodeIds.includes(activeRunNode.id))) return;
      if (tree?.ascensionLevel && (!tree.ascensionDeck || get().screen !== "map" || tree.ascensionReward
        || !activeRunNode || !["fight", "elite", "boss"].includes(activeRunNode.kind))) return;
      const field = (eliteBossId ? readyExpeditionParty(profile.fighters) : profile.fighters).filter((fighter) => fighter.slot != null);
      if (field.length !== PARTY_SIZE) {
        set({ notice: "Choose four to enter the room." });
        return;
      }
      if (field.every((fighter) => fighter.hp <= 0)) {
        set({ notice: "No one in the line can stand. Tend them, use a tonic, or send in someone else." });
        return;
      }
      unlockAudio();
      marchIn();
      const piled = drawCards(shuffle((tree?.ascensionDeck?.cards ?? profile.deck).map((card) => ({ ...card }))), [], ascensionModifiers(tree?.ascensionLevel).draw ?? DRAW_COUNT);
      const context = encounterContext(get().faction, profile.campaignLevel, activeRunNode, profile.room, Boolean(tree));
      const { room: battleRoom, enemyAttackMultiplier, enemyHpMultiplier } = context;
      const activeRelics = tree?.ascensionLevel ? undefined : relicRanks(profile);
      const battle: BattleState = {
        eliteBossId,
        ascensionLevel: tree?.ascensionLevel,
        level: profile.campaignLevel,
        room: battleRoom,
        enemyAttackMultiplier,
        enemyHpMultiplier,
        allies: field.map((fighter) => ({ ...allyFromFighter(fighter, profile.campaignLevel), relicRanks: activeRelics })),
        enemies: eliteBossId ? eliteBossId === OATH.id ? makeOathEnemies() : [makeEliteBoss(COLOSSUS.id)] : dealBanditDecks(makeEncounter(context.level, context.room, context.faction)
          .map((enemy) => tuneEncounterEnemy(enemy, context))),
        draw: piled.draw,
        discard: piled.discard,
        exhausted: [],
        hand: piled.drawn,
        selectedUid: null,
        assignments: {},
        wards: {},
        aims: {},
        gifts: {},
        potions: {},
        confirmEnd: false,
        phase: "assign",
        queue: [],
        cursor: 0,
        log: [`${piled.drawn.length === 5 ? "Five cards" : `${piled.drawn.length} cards`} come up. Spot 1 acts first.`],
        round: 1,
        fightStats: emptyFightStats(),
        statsAlive: Object.fromEntries(field.map((unit) => [unit.id, true])),
        stolen: 0,
        pilfered: 0,
        outcome: null,
        flashId: null,
        resolvedAllies: null,
        resolvedEnemies: null,
      };
      if (ascensionModifiers(battle.ascensionLevel).agony) battle.agony = designateAgonyWielder(battle.enemies);
      if (eliteBossId) {
        const previous = profile.eliteRecords?.[eliteBossId] ?? { attempts: 0, victories: 0 };
        const name = eliteBossId === OATH.id ? OATH.name : COLOSSUS.name;
        battle.combatReport = beginReportBattle(createCombatReport(name, "Elite Boss"), battle, field, profile.deck, name);
        const started = checkpointElite(profile, {
          ...battle, room: 1, enemyAttackMultiplier: 1, enemyHpMultiplier: 1,
          eliteCardStats: {}, eliteEnemyLedger: foldEnemyLedger(emptyEnemyLedger(), battle.enemies, []),
        }, { eliteRecords: { ...profile.eliteRecords, [eliteBossId]: { ...previous, attempts: previous.attempts + 1 } } }, "battle");
        if (started) {
          if (eliteBossId === COLOSSUS.id && previous.attempts === 0) sfxEliteStone("awaken");
          dealHand(piled.drawn.length);
        }
        return;
      }
      const enemyLedger = foldEnemyLedger(profile.enemyLedger ?? emptyEnemyLedger(Boolean(tree || profile.wins || profile.losses)), battle.enemies, []);
      const report = profile.expeditionReport ?? createCombatReport(FACTION_NAMES[tree?.faction ?? get().faction],
        tree?.ascensionLevel ? "Ascension" : "Standard", Boolean(tree && expeditionCommitted(tree)), tree?.ascensionLevel);
      const room = `Room ${activeRunNode?.level ?? battleRoom} · ${[...new Set(battle.enemies.map((unit) => unit.name))].join(", ")}`;
      if (report.partial && !report.legacyHeroes) {
        report.legacyHeroes = profile.cardStats;
        report.legacyEnemies = profile.enemyLedger;
      }
      const expeditionReport = beginReportBattle(report, battle, field, tree?.ascensionDeck?.cards ?? profile.deck, room);
      persist(set, get, get().profiles.map((entry) => entry.id === profile.id ? touch(entry, { fightLog: [], enemyLedger, expeditionReport }) : entry));
      set({ screen: "battle", battle, task: "none", notice: null });
      dealHand(piled.drawn.length);
    },

    selectCard: (uid) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      if (uid === null) {
        set({ battle: { ...battle, selectedUid: null } });
        return;
      }
      if (!battle.hand.some((card) => card.uid === uid && isPlayableCard(card.kind)) || Object.values(battle.assignments).includes(uid)) return;
      set({ battle: { ...battle, selectedUid: battle.selectedUid === uid ? null : uid } });
    },

    assignTo: (fighterId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign" || !battle.selectedUid) return;
      const ally = battle.allies.find((unit) => unit.id === fighterId);
      if (!ally?.alive || ally.raisedFromId) return;
      if (ally.stunned) {
        set({ notice: `${ally.name} is stunned and cannot play.` });
        return;
      }
      const card = battle.hand.find((entry) => entry.uid === battle.selectedUid);
      if (!card || !isPlayableCard(card.kind)) return;
      if (card.kind === "fear" && ally.fearCardUid !== card.uid) {
        set({ notice: "Only the fighter who received this Fear card can play it." });
        return;
      }
      const limit = ascensionModifiers(battle.ascensionLevel).plays;
      if (card.kind !== "fear" && (!ally.classId || !cardUsableBy(card.kind, ally.classId))) {
        set({ notice: `${ally.name} cannot use ${CARD_INFO[card.kind].name}.` });
        return;
      }
      const rank = combatCardRank(card, ally.characterLevel ?? 1, battle.eliteBossId ? undefined : activeProfile(get())?.runTree?.ascensionDeck?.rank);
      const cost = cardManaCost(card.kind, rank);
      if (cost != null && cost > 0 && ally.mana < cost) {
        set({ notice: "Not enough mana." });
        return;
      }
      const assignments = { ...battle.assignments };
      const wards = { ...(battle.wards ?? {}) };
      const aims = { ...(battle.aims ?? {}) };
      const gifts = { ...(battle.gifts ?? {}) };
      for (const key of Object.keys(assignments)) {
        if (assignments[key] === battle.selectedUid) {
          delete assignments[key];
          delete wards[key];
          delete aims[key];
          delete gifts[key];
        }
      }
      assignments[fighterId] = battle.selectedUid;
      if (limit !== undefined && Object.keys(assignments).length > limit) {
        set({ notice: `Desperation allows ${limit} card plays this hand.` });
        return;
      }
      if (card?.kind === "block" && isHealer(ally.classId)) {
        const lead = [...battle.allies].filter((unit) => unit.alive).sort((a, b) => a.slot - b.slot)[0];
        if (lead) wards[fighterId] = lead.id;
        else delete wards[fighterId];
      } else if (card && isBarrier(card.kind) && canWard(ally.classId)) wards[fighterId] = fighterId;
      else delete wards[fighterId];
      delete aims[fighterId];
      if (card?.kind === "give-blood" && ally.classId === "necromancer") {
        const other = battle.allies
          .filter((unit) => unit.alive && unit.id !== ally.id)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.slot - b.slot)[0];
        if (other) gifts[fighterId] = other.id;
        else delete gifts[fighterId];
      } else if (card?.kind === "resurrect" && (ally.classId === "cleric" || ally.classId === "shamon")) {
        const fallen = battle.allies.filter((unit) => !unit.alive).sort((a, b) => a.slot - b.slot)[0];
        if (fallen) gifts[fighterId] = fallen.id;
        else delete gifts[fighterId];
      } else if (card?.kind === "resurrect" && ally.classId === "necromancer") {
        const raisedIds = new Set(battle.allies.map((unit) => unit.raisedFromId).filter((id): id is string => Boolean(id)));
        const occupied = new Set(battle.allies.filter((unit) => unit.alive).map((unit) => unit.slot));
        const hasSpace = [5, 6, 7].some((slot) => !occupied.has(slot));
        const fallen = battle.enemies.filter((unit) => !unit.alive && unit.ai !== "boss" && unit.bandit?.tier !== "boss" && unit.goblin?.tier !== "boss" && unit.undead?.tier !== "boss" && !raisedIds.has(unit.id)).sort((a, b) => a.slot - b.slot)[0];
        if (fallen && hasSpace) gifts[fighterId] = fallen.id;
        else delete gifts[fighterId];
      } else if (card?.kind === "old-toby" && (ally.classId === "wizard" || ally.classId === "necromancer")) {
        gifts[fighterId] = fighterId;
      } else if (card?.kind === "mend" && isHealer(ally.classId)) {
        const wounded = [...battle.allies]
          .filter((unit) => unit.alive)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.slot - b.slot)[0];
        if (wounded) gifts[fighterId] = wounded.id;
        else delete gifts[fighterId];
      } else delete gifts[fighterId];
      set({ notice: null, battle: { ...battle, assignments, wards, aims, gifts, selectedUid: null, confirmEnd: false } });
      assignCard();
    },

    setWard: (actorId, targetId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const actor = battle.allies.find((unit) => unit.id === actorId);
      const target = battle.allies.find((unit) => unit.id === targetId);
      if (!actor || !canWard(actor.classId) || !target?.alive) return;
      const uid = battle.assignments[actorId];
      const card = battle.hand.find((entry) => entry.uid === uid);
      if (!card || !isBarrier(card.kind)) return;
      set({ notice: null, battle: { ...battle, confirmEnd: false, wards: { ...battle.wards, [actorId]: targetId } } });
    },

    setAim: (actorId, aim) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const actor = battle.allies.find((unit) => unit.id === actorId);
      if (!actor) return;
      const uid = battle.assignments[actorId];
      const card = battle.hand.find((entry) => entry.uid === uid);
      const grappling = card?.kind === "grappling" && (actor.classId === "warrior" || actor.classId === "paladin");
      const enfeeble = card?.kind === "enfeeble" && actor.classId === "shamon";
      const root = card?.kind === "root" && (isCaster(actor.classId) || isHealer(actor.classId));
      const directStrike = card?.kind === "ranged" || card?.kind === "take-blood";
      const oathMelee = battle.eliteBossId === OATH.id && (card?.kind === "melee" || card?.kind === "backstab");
      if (!card || (!oathMelee && !grappling && !enfeeble && !root && (!directStrike || !canAim(actor.classId)))) return;
      if (aim !== "auto" && aim !== "closest" && !battle.enemies.some((unit) => unit.id === aim && unit.alive)) return;
      const aims = { ...(battle.aims ?? {}) };
      if (aim === "auto") delete aims[actorId];
      else aims[actorId] = aim;
      set({ battle: { ...battle, aims, confirmEnd: false } });
    },

    setGift: (actorId, targetId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const actor = battle.allies.find((unit) => unit.id === actorId);
      const target = battle.allies.find((unit) => unit.id === targetId);
      const card = battle.hand.find((entry) => entry.uid === battle.assignments[actorId]);
      if (!actor || !card) return;
      if (card.kind === "bodyguard") {
        if (!actor.classId || !cardUsableBy(card.kind, actor.classId) || target?.raisedFromId || !canGuard(actor, target, battle.allies, battle.round)) {
          set({ notice: "Choose another living fighter who is not already guarding someone." });
          return;
        }
      } else if (isSupportCard(card.kind)) {
        if (!actor.classId || !cardUsableBy(card.kind, actor.classId) || !target?.alive) return;
      } else if (card.kind !== "give-blood" || actor.classId !== "necromancer" || !target?.alive || target.id === actor.id) return;
      set({ notice: null, battle: { ...battle, gifts: { ...battle.gifts, [actorId]: targetId }, confirmEnd: false } });
    },

    setRite: (actorId, targetId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const actor = battle.allies.find((unit) => unit.id === actorId);
      if (!actor) return;
      const uid = battle.assignments[actorId];
      const card = battle.hand.find((entry) => entry.uid === uid);
      if (!card || card.kind !== "resurrect") return;
      if (actor.classId === "necromancer") {
        const target = battle.enemies.find((unit) => unit.id === targetId);
        const raisedIds = new Set(battle.allies.map((unit) => unit.raisedFromId).filter((id): id is string => Boolean(id)));
        const occupied = new Set(battle.allies.filter((unit) => unit.alive).map((unit) => unit.slot));
        if (!target || target.alive) return;
        if (target.ai === "boss" || target.bandit?.tier === "boss" || target.goblin?.tier === "boss" || target.undead?.tier === "boss") {
          set({ notice: "A boss's corpse cannot be raised." });
          return;
        }
        if (raisedIds.has(target.id)) {
          set({ notice: "That corpse has already been bound this fight." });
          return;
        }
        if (![5, 6, 7].some((slot) => !occupied.has(slot))) {
          set({ notice: "There is no open place for another corpse in slots 5–7." });
          return;
        }
      } else {
        const target = battle.allies.find((unit) => unit.id === targetId);
        if ((actor.classId !== "cleric" && actor.classId !== "shamon") || !target || target.alive) return;
      }
      set({ battle: { ...battle, gifts: { ...battle.gifts, [actorId]: targetId }, confirmEnd: false } });
    },

    setToby: (actorId, targetId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const actor = battle.allies.find((unit) => unit.id === actorId);
      const target = battle.allies.find((unit) => unit.id === targetId);
      if (!actor || (actor.classId !== "wizard" && actor.classId !== "necromancer") || !target?.alive) return;
      const uid = battle.assignments[actorId];
      const card = battle.hand.find((entry) => entry.uid === uid);
      if (!card || card.kind !== "old-toby") return;
      set({ battle: { ...battle, gifts: { ...battle.gifts, [actorId]: targetId }, confirmEnd: false } });
    },

    setMend: (actorId, targetId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const actor = battle.allies.find((unit) => unit.id === actorId);
      const target = battle.allies.find((unit) => unit.id === targetId);
      if (!actor || !isHealer(actor.classId) || !target?.alive) return;
      const uid = battle.assignments[actorId];
      const card = battle.hand.find((entry) => entry.uid === uid);
      if (!card || card.kind !== "mend") return;
      set({ battle: { ...battle, gifts: { ...battle.gifts, [actorId]: targetId }, confirmEnd: false } });
    },

    armPotion: (fighterId, slot) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign" || !ascensionModifiers(battle.ascensionLevel).combatConsumables) return;
      const actor = battle.allies.find((unit) => unit.id === fighterId);
      if (!actor?.alive || actor.stunned || !actor.backpack?.[slot]) return;
      const potions = { ...(battle.potions ?? {}) };
      if (potions[fighterId]?.slot === slot) delete potions[fighterId];
      else potions[fighterId] = { slot };
      set({ battle: { ...battle, potions, confirmEnd: false } });
    },

    aimSleep: (fighterId, enemyId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign" || !ascensionModifiers(battle.ascensionLevel).combatConsumables) return;
      const use = battle.potions?.[fighterId];
      const actor = battle.allies.find((unit) => unit.id === fighterId);
      if (!use || actor?.backpack?.[use.slot] !== "sleep") return;
      if (enemyId && !battle.enemies.some((unit) => unit.id === enemyId && unit.alive)) return;
      set({
        battle: {
          ...battle,
          potions: { ...battle.potions, [fighterId]: { slot: use.slot, aim: enemyId || undefined } },
          confirmEnd: false,
        },
      });
    },

    clearAssign: (fighterId) => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      const assignments = { ...battle.assignments };
      const wards = { ...(battle.wards ?? {}) };
      const aims = { ...(battle.aims ?? {}) };
      const gifts = { ...(battle.gifts ?? {}) };
      delete assignments[fighterId];
      delete wards[fighterId];
      delete aims[fighterId];
      delete gifts[fighterId];
      set({ battle: { ...battle, assignments, wards, aims, gifts, confirmEnd: false } });
    },

    commit: () => {
      const battle = get().battle;
      if (!battle || battle.phase !== "assign") return;
      for (const actor of battle.allies) {
        const kind = battle.hand.find(card => card.uid === battle.assignments[actor.id])?.kind;
        if (kind && isSupportCard(kind) && !battle.allies.some(unit => unit.id === battle.gifts?.[actor.id] && unit.alive)) {
          set({ notice: `Choose a living recipient for ${CARD_INFO[kind].name}.` });
          return;
        }
        if (kind !== "bodyguard") continue;
        const target = battle.allies.find(unit => unit.id === battle.gifts?.[actor.id]);
        if (!canGuard(actor, target, battle.allies, battle.round)) {
          set({ notice: "Select a valid Bodyguard recipient or return the card to your hand." });
          return;
        }
      }
      const open = battle.allies.some((ally) => ally.alive && !ally.raisedFromId && !ally.stunned && !battle.assignments[ally.id]);
      const roomForAnother = !battle.ascensionLevel || (
        Object.keys(battle.assignments).length < (ascensionModifiers(battle.ascensionLevel).plays ?? Infinity)
        && battle.hand.some((card) => isPlayableCard(card.kind) && !Object.values(battle.assignments).includes(card.uid))
      );
      if (open && roomForAnother && !battle.confirmEnd) {
        set({ notice: null, battle: { ...battle, confirmEnd: true } });
        return;
      }
      const assignments = Object.entries(battle.assignments).flatMap(([fighterId, uid]) => {
        const card = battle.hand.find((entry) => entry.uid === uid);
        return card ? [{ fighterId, card }] : [];
      });
      unlockAudio();
      const profile = activeProfile(get());
      const allies = battle.allies;
      const sim = simulateRound(
        allies,
        battle.enemies,
        assignments,
        battle.wards ?? {},
        battle.aims ?? {},
        battle.level,
        battle.round,
        profile?.credits ?? 0,
        battle.potions ?? {},
        battle.gifts ?? {},
        battle.enemyAttackMultiplier ?? 1,
        battle.enemyHpMultiplier ?? 1,
        battle.eliteBossId ? undefined : profile?.runTree?.ascensionDeck?.rank,
        battle.ascensionLevel,
        battle.agony,
        colossusRewardsUnlocked(profile) ? [...new Set(battle.elixirTargets ?? [])].slice(0, profile?.colossusElixirs ?? 0) : [],
      );
      const queue = sim.events.filter((event) => !event.silent);
      const tally = tallyRound(battle, sim.events);
      const fightStats = addFightStats(battle.fightStats, tally.stats);
      const log = [...battle.log, `Round ${battle.round}.`];
      let defeatPenalty: number | undefined;
      const consumedBackpacks = (fighters: Fighter[]) => fighters.map((fighter) => {
        const used = sim.consumed.filter((item) => item.fighterId === fighter.id);
        if (used.length === 0) return fighter;
        const backpack = [fighter.backpack?.[0] ?? null, fighter.backpack?.[1] ?? null] as Fighter["backpack"];
        for (const item of used) backpack[item.slot] = null;
        return { ...fighter, backpack };
      });
      const elixirStock = Math.max(0, (profile?.colossusElixirs ?? 0) - (sim.elixirsConsumed ?? 0));
      if (battle.eliteBossId && profile) {
        const report = readCombatReport(battle.combatReport) ?? beginReportBattle(
          createCombatReport(battle.enemies[0].name, "Elite Boss", true), battle, profile.fighters, profile.deck, battle.enemies[0].name);
        if (report.partial && !report.legacyHeroes) {
          report.legacyHeroes = battle.eliteCardStats;
          report.legacyEnemies = battle.eliteEnemyLedger;
        }
        const combatReport = foldCombatReport(report, battle, sim);
        const started = checkpointElite(profile, {
          ...battle, combatReport, retainedCards: sim.retainedCards, allies: sim.startAllies, confirmEnd: false, phase: "playback",
          queue, cursor: 0, flashId: null, resolvedAllies: sim.allies, resolvedEnemies: sim.enemies,
          log, fightStats, statsAlive: tally.alive,
          eliteCardStats: foldStats(battle.eliteCardStats ?? {}, sim.plays),
          eliteEnemyLedger: foldEnemyLedger(battle.eliteEnemyLedger ?? emptyEnemyLedger(), sim.enemies, sim.events),
        }, { fighters: consumedBackpacks(profile.fighters), colossusElixirs: elixirStock });
        if (started && queue.length === 0) finishIfReady();
        return;
      }
      if (profile) {
        const profiles = get().profiles.map((entry) => {
          if (entry.id !== profile.id) return entry;
          const report = entry.expeditionReport;
          const expeditionReport = report && foldCombatReport(report, battle, sim, false, ascensionModifiers(battle.ascensionLevel).plays);
          const resolved = touch(entry, {
            expeditionReport,
            colossusElixirs: elixirStock,
            fighters: consumedBackpacks(checkpointResources(entry.fighters, sim.allies)),
            credits: Math.max(0, entry.credits - sim.pilfered),
            cardStats: profile.runTree?.ascensionLevel || !sim.plays.length ? entry.cardStats : foldStats(entry.cardStats, sim.plays),
            enemyLedger: foldEnemyLedger(entry.enemyLedger ?? emptyEnemyLedger(true), sim.enemies, sim.events),
          });
          if (sim.allies.some((unit) => unit.alive)) return resolved;
          const defeat = closeDefeatedRun(resolved, { ...battle, fightStats, log: [...log, ...queue.map((event) => event.text)] }, sim.allies, get().faction);
          defeatPenalty = defeat.penalty;
          return defeat.profile;
        });
        persist(set, get, profiles);
      }
      set({
        notice: null,
        battle: {
          ...battle,
          allies: sim.startAllies,
          confirmEnd: false,
          stolen: battle.stolen + sim.stolen,
          pilfered: battle.pilfered + sim.pilfered,
          phase: "playback",
          queue,
          cursor: 0,
          flashId: null,
          agony: sim.agony,
          retainedCards: sim.retainedCards,
          resolvedAllies: sim.allies,
          resolvedEnemies: sim.enemies,
          log,
          fightStats,
          defeatPenalty,
          statsAlive: tally.alive,
        },
      });
      if (queue.length === 0) finishIfReady();
    },

    advance: () => {
      const battle = get().battle;
      if (!battle || battle.phase !== "playback" || battle.outcome) return;
      if (battle.cursor >= battle.queue.length) {
        finishIfReady();
        return;
      }
      const event = battle.queue[battle.cursor];
      if (!event) return;
      let end = battle.cursor + 1;
      while (battle.queue[end]?.withPreviousHit) end += 1;
      const batch = battle.queue.slice(battle.cursor, end);
      const apply = (list: Combatant[]) =>
        list.map((unit) => {
          let result = unit;
          for (const queued of batch) {
            const update = queued.updates.find((entry) => entry.id === unit.id);
            if (!update) continue;
            result = {
              ...result,
              hp: update.hp,
              protections: update.protections ?? result.protections,
              oathActions: update.oathActions ?? result.oathActions,
              oathSurvivorActions: update.oathSurvivorActions ?? result.oathSurvivorActions,
              oathWardStart: update.oathWardStart ?? result.oathWardStart,
              oathMarkedId: update.oathMarkedId === undefined ? result.oathMarkedId : update.oathMarkedId,
              oathInvoked: update.oathInvoked ?? result.oathInvoked,
              guard: update.guard === null ? undefined : update.guard ?? result.guard,
              barrier: update.barrier,
              mana: update.mana,
              alive: update.alive,
              justGuarded: update.justGuarded,
              slot: update.slot,
              stunned: update.stunned,
              sheltered: update.sheltered,
              bleed: update.bleed,
              bleedTurns: update.bleedTurns,
              windEchoes: update.windEchoes,
              tobyEchoes: update.tobyEchoes,
              mendEchoes: update.mendEchoes,
              maxHp: update.maxHp,
              asleep: update.asleep,
              weakenedTurns: update.weakenedTurns,
              fearCardUid: update.fearCardUid,
              rooted: update.rooted,
              fortitudes: update.fortitudes,
              banditDraw: update.banditDraw,
              banditDiscard: update.banditDiscard,
              goblin: update.goblin,
              undead: update.undead,
              infection: update.infection,
              rot: update.rot,
              burnTurns: update.burnTurns,
              tangled: update.tangled,
            };
          }
          return result;
        });
      const cleanGuards = (units: Combatant[]) => units.map(unit =>
        unit.guard && !activeBodyguard(unit, units, battle.round) ? { ...unit, guard: undefined } : unit);
      const added = batch.flatMap((queued) => queued.agony?.kind === "discard" ? queued.agony.cards : queued.fearCard ?? []);
      const spent = new Set(batch.flatMap((queued) => queued.exhaustedCardUid ?? []));
      const next: BattleState = {
        ...battle,
        discard: added.length ? [...battle.discard, ...added] : battle.discard,
        hand: spent.size ? battle.hand.filter((card) => !spent.has(card.uid)) : battle.hand,
        exhausted: spent.size ? [...battle.exhausted, ...battle.hand.filter((card) => spent.has(card.uid))] : battle.exhausted,
        allies: cleanGuards(apply(battle.allies)),
        enemies: cleanGuards(apply(battle.enemies)),
        cursor: end,
        log: [...battle.log, ...batch.map((queued) => queued.text)],
        flashId: event.kind === "recover" ? null : event.targetId ?? event.sourceId ?? null,
      };
      set({ battle: next });
      const actor = event.sourceId ? [...battle.allies, ...battle.enemies].find((unit) => unit.id === event.sourceId) : undefined;
      if (event.eliteCue || event.eliteAction) {
        sfxEliteStone(event.eliteCue ?? event.eliteAction!);
      } else if (event.avatarAction && (actor?.classId || actor?.bandit || actor?.goblin || actor?.undead || actor?.portrait)) {
        const speaker = actor.goblin ? actor.portrait : actor.bandit ? actor.name.toLowerCase().replaceAll(" ", "-") : actor.classId === "shamon" ? "shaman" : actor.classId ?? actor.portrait ?? "";
        sfxAvatarAction(event.avatarAction, speaker);
      } else if (event.kind !== "recover") sfxForEvent(event.kind, event.attackSound);
      // Let a final exceptional effect show its result before switching screens.
      const exceptional = [event.damageOutcome, event.healingOutcome].some((outcome) => outcome && outcome.tier !== "normal");
      if (next.cursor >= next.queue.length && batch.length === 1 && !exceptional && event.avatarAction !== "scorch" && event.agony?.kind !== "impact" && !next.eliteBossId) finishIfReady();
    },

    skip: () => {
      setBatchAudio(true);
      let guard = 0;
      while (guard < 80) {
        const battle = get().battle;
        if (!battle || battle.phase !== "playback" || battle.cursor >= battle.queue.length) break;
        get().advance();
        guard += 1;
      }
      const pending = get().battle;
      if (pending?.phase === "playback" && pending.cursor >= pending.queue.length) finishIfReady();
      setBatchAudio(false);
      const battle = get().battle;
      if (battle?.phase === "victory") sfx("win");
      if (battle?.phase === "defeat") sfx("lose");
    },

    retreat: () => {
      const battle = get().battle;
      const profile = activeProfile(get());
      if (!battle || !profile || battle.phase !== "assign") return;
      if (battle.eliteBossId) {
        finishElite(profile, battle, "abandoned");
        return;
      }
      const fighters = profile.fighters.map((fighter) => {
        const unit = battle.allies.find((ally) => ally.id === fighter.id);
        if (!unit) return fighter;
        const stats = fighterGearStats(fighter);
        const hp = unit.alive ? Math.max(1, Math.min(stats.hp, unit.hp)) : Math.max(1, Math.round(stats.hp * 0.35));
        return { ...fighter, hp, mana: currentMana({ ...fighter, mana: unit.mana }, stats.mana) };
      });
      const nodeId = profile.runTree?.currentNodeId;
      const runTree = profile.runTree && nodeId
        ? { ...profile.runTree, nodes: profile.runTree.nodes.map((node) => node.id === nodeId
            ? { ...node, fightStats: addFightStats(node.fightStats, battle.fightStats) }
            : node) }
        : profile.runTree;
      const records = [...(profile.fightRecords ?? []), fightRecord(profile, battle, get().faction, "retreated")];
      const profiles = get().profiles.map((entry) => (entry.id === profile.id ? touch(entry, { fighters, lastFightStats: battle.fightStats, fightRecords: records, fightLog: battle.log, runTree, expeditionReport: reportTransition(endReportEncounter(entry.expeditionReport), fighters, "adjustment") }) : entry));
      persist(set, get, profiles);
      const dust = battle.allies.some((unit) => unit.raisedFromId) ? " The risen corpses fall back to dust." : "";
      set({ screen: runTree ? "map" : "camp", battle: null, notice: `You step back from the gap. This room is still waiting.${dust}` });
    },

    continueAfterBattle: () => {
      const battle = get().battle;
      const profile = activeProfile(get());
      if (battle?.eliteBossId && battle.outcome && profile) {
        const state = get();
        const profiles = state.profiles.map((entry) => entry.id === profile.id ? touch(entry, { eliteBattle: undefined }) : entry);
        try {
          writeSave(profiles, state.activeId, state.muted, state.faction);
        } catch {
          set({ notice: "Could not save the completed encounter." });
          return;
        }
        set({ profiles, battle: null, screen: "camp", task: "legends", notice: null });
        return;
      }
      if (battle?.outcome?.kind === "defeat") {
        set({ battle: null, screen: "camp", task: "none", notice: null });
        return;
      }
      if (battle?.outcome?.kind === "victory" && battle.outcome.equipmentChoices?.length && !battle.outcome.equipmentClaimed) return;
      if (profile?.runTree?.ascensionLevel && battle?.outcome?.kind === "victory") {
        set({ battle: null, screen: profile.runTree.ascensionReward ? "ascension-reward" : "map", task: "none", notice: null });
        return;
      }
      const tree = profile?.runTree;
      if (tree?.currentNodeId && battle?.outcome?.kind === "victory" && tree.completedNodeIds.includes(tree.currentNodeId)) {
        if (battle.outcome.ascended && profile) {
          const profiles = get().profiles.map((entry) => entry.id === profile.id ? touch(entry, { runTree: undefined }) : entry);
          persist(set, get, profiles);
        }
        set({ battle: null, screen: battle.outcome.ascended ? "ascend" : "map", task: "none", notice: null });
        return;
      }
      if (!profile || !battle?.outcome) return;
      const recordedTree = tree?.currentNodeId
        ? { ...tree, nodes: tree.nodes.map((node) => node.id === tree.currentNodeId
            ? { ...node, fightStats: addFightStats(node.fightStats, battle.fightStats) }
            : node) }
        : tree;
      const records = [...(profile.fightRecords ?? []), fightRecord(profile, battle, get().faction, battle.outcome.kind)];
      const profiles = get().profiles.map((entry) => entry.id === profile.id
        ? touch(entry, { fightLog: battle.log, fightRecords: records, lastFightStats: battle.fightStats, runTree: recordedTree })
        : entry);
      persist(set, get, profiles);
      set({ battle: null, screen: tree ? "map" : "camp", task: "none", notice: null });
    },

    importSave: (text) => {
      try {
        const parsed = JSON.parse(text) as { profiles?: unknown; muted?: unknown; faction?: unknown; ascensionPlaytest?: unknown };
        if (parsed.ascensionPlaytest && !ASCENSION_PLAYTEST) return "Playtest ledgers can only be imported into the Ascension playtest.";
        const faction = parsed.faction === "bandit" || parsed.faction === "goblin" || parsed.faction === "undead" || parsed.faction === "computer" ? parsed.faction : get().faction;
        const profiles = Array.isArray(parsed.profiles)
          ? parsed.profiles.map((profile) => normalizeProfile(profile, faction)).filter((profile): profile is Profile => profile !== null)
          : [];
        if (profiles.length === 0) return "That ledger has no climbers.";
        const muted = Boolean(parsed.muted);
        setMuted(muted);
        set({ muted, faction });
        persist(set, get, profiles, profiles[0]?.id ?? null);
        set({ muted, screen: "home", battle: null, notice: "Ledger restored on this device." });
        return null;
      } catch {
        return "Could not read that file.";
      }
    },
  };
});

function dealBanditDecks(enemies: Combatant[]): Combatant[] {
  return enemies.map((enemy) => {
    if (!enemy.bandit) return enemy;
    return { ...enemy, banditDraw: shuffle(banditAttackDeck(enemy.bandit)), banditDiscard: [] };
  });
}

export function useProfile(): Profile | null {
  return useGame((state) => state.profiles.find((profile) => profile.id === state.activeId) ?? null);
}

// Persist assignment changes, animation cursor and hand transitions without replaying combat.
useGame.subscribe((state) => {
  const battle = state.battle;
  const profile = activeProfile(state);
  if (!battle?.eliteBossId || !profile?.eliteBattle || battle === profile.eliteBattle) return;
  const profiles = state.profiles.map((entry) => entry.id === profile.id ? { ...entry, eliteBattle: battle } : entry);
  try {
    writeSave(profiles, state.activeId, state.muted, state.faction);
    useGame.setState({ profiles });
  } catch {
    if (!state.notice) useGame.setState({ notice: "Could not save the current encounter position." });
  }
});
