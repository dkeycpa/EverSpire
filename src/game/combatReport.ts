import { ELIXIR, isSupportCard, PROTECTIONS } from "./sustainedSupport";
import { cardAttackDelivery } from "./bodyguard";
import { OATH, oathDefense, oathPhase } from "./eternalOath";
import { cardActions, measurements, remainingMeasurements, type Measurement } from "./combatMeasurements";
import { COLOSSUS, eliteAttackPower, elitePhase } from "./eliteBoss";
import { fighterGearStats } from "./data";
import { currentMana } from "./expeditionResources";
import { foldStats } from "./stats";
import { emptyEnemyLedger, foldEnemyLedger, type EnemyLedger } from "./enemyLedger";
import type { RoundResult } from "./combat";
import type { BattleState, CardInst, Combatant, CombatEvent, Fighter, RunStats } from "./types";

type Counts = Record<string, number>;
type Pools = { hp: number; maxHp: number; mana: number; maxMana: number; barrier: number };
type Outcome = "ongoing" | "victory" | "defeat" | "abandoned";
export type FighterReport = {
  name: string; classId: NonNullable<Combatant["classId"]>; start: Pools; end: Pools; metrics: Counts;
  cards: Record<string, Counts>; configuration?: object; barrierSources: Counts;
};
export type ReportSegment = { name: string; start: number; end: number; metrics: Counts; opening: number[]; closing: number[] };
export type CombatReport = {
  version: 1; name: string; mode: "Standard" | "Ascension" | "Elite Boss"; ascension?: number;
  outcome: Outcome; partial: boolean; rounds: number; encounters: number; nextRound: number;
  fighters: Record<string, FighterReport>; foes: Record<string, Counts>; phases: Record<string, ReportSegment>;
  rooms: ReportSegment[]; series: number[][]; deck: Record<string, number>; enemyConfig: object[];
  oathScheduledRound?: number;
  oathInvocation?: NonNullable<CombatEvent["oathInvocation"]>;
  guardRecipients?: Record<string, string[]>;
  oathFirstDefeat?: { round: number; enemies: string[] };
  heroes?: RunStats; enemies?: EnemyLedger;
  legacyHeroes?: RunStats; legacyEnemies?: EnemyLedger;
};

const add = (row: Counts, key: string, value: number) => {
  if (value) row[key] = (row[key] ?? 0) + value;
};
const peak = (row: Counts, key: string, value: number) => { if (value > (row[key] ?? 0)) row[key] = value; };
const low = (row: Counts, key: string, value: number) => { row[key] = Math.min(row[key] ?? value, value); };
const pools = ({ hp, maxHp, mana, maxMana, barrier }: Pools): Pools => ({ hp, maxHp, mana, maxMana, barrier });
const members = (units: Combatant[]) => units.filter((unit) => unit.classId && !unit.raisedFromId);
const combined = (units: Pools[]) => units.reduce((sum, unit) => [sum[0] + unit.hp, sum[1] + unit.maxHp, sum[2] + unit.mana, sum[3] + unit.maxMana], [0, 0, 0, 0]);
const phaseNames = [...[...COLOSSUS.phases].reverse().map((phase) => phase.name), "The Unprotected Lich", "The Eternal Oath", "The Broken Oath", "Unbound Sorcery"];

export function createCombatReport(name: string, mode: CombatReport["mode"], partial = false, ascension?: number): CombatReport {
  return { version: 1, name, mode, ascension, outcome: "ongoing", partial, rounds: 0, encounters: 0, nextRound: 1,
    fighters: {}, foes: {}, phases: {}, rooms: [], series: [], deck: {}, enemyConfig: [] };
}

export function readCombatReport(value: unknown): CombatReport | undefined {
  if (!value || typeof value !== "object") return;
  const report = value as CombatReport;
  if (report.version !== 1 || typeof report.name !== "string" || !report.fighters || !report.foes
    || !report.deck || !report.phases || !Array.isArray(report.rooms) || !Array.isArray(report.series)
    || !Array.isArray(report.enemyConfig) || !Number.isInteger(report.nextRound)) return;
  for (const fighter of Object.values(report.fighters)) {
    if (!fighter?.start || !fighter.end || !fighter.metrics || !fighter.cards || !fighter.barrierSources) return;
  }
  return report;
}

function watchMinimum(fighter: FighterReport, current: Pools) {
  low(fighter.metrics, "lowestHp", current.hp);
  if (current.hp > 0 && current.maxHp > 0) {
    low(fighter.metrics, "lowestLivingHp", current.hp);
    low(fighter.metrics, "lowestLivingHpPct", 100 * current.hp / current.maxHp);
  }
  if (current.maxMana > 0) {
    low(fighter.metrics, "lowestMana", current.mana);
    low(fighter.metrics, "lowestManaPct", 100 * current.mana / current.maxMana);
  }
}

function align(report: CombatReport, id: string, current: Pools, reason: "adjustment" | "rest" | "tonic" | "unclassified") {
  const fighter = report.fighters[id];
  if (!fighter) return;
  add(fighter.metrics, reason + "Hp", current.hp - fighter.end.hp);
  add(fighter.metrics, reason + "Mp", current.mana - fighter.end.mana);
  fighter.end = pools(current);
  watchMinimum(fighter, current);
}

export function reportTransition(report: CombatReport | undefined, fighters: Fighter[], reason: "adjustment" | "rest" | "tonic",
  initialize = false, tonic?: { id: string; resource: "hp" | "mana"; potential: number }): CombatReport | undefined {
  if (!report) return;
  const next = structuredClone(report);
  for (const fighter of fighters) {
    const stats = fighterGearStats(fighter);
    const state = { hp: fighter.hp, maxHp: stats.hp, mana: currentMana(fighter, stats.mana), maxMana: stats.mana, barrier: 0 };
    if (initialize && fighter.slot != null && !next.fighters[fighter.id]) {
      next.fighters[fighter.id] = { name: fighter.name, classId: fighter.classId, start: state, end: state, metrics: {}, cards: {}, barrierSources: {} };
    }
    align(next, fighter.id, state, reason);
    const row = next.fighters[fighter.id]?.metrics;
    if (!row) continue;
    if (reason === "rest") {
      const hp = stats.recovery * 3;
      add(row, "restHpPotential", hp);
      add(row, "restMpPotential", stats.hp > 0 ? Math.round(stats.mana * hp / stats.hp) : 0);
    }
    if (reason === "tonic" && tonic?.id === fighter.id) {
      add(row, tonic.resource === "hp" ? "tonicHpPotential" : "tonicMpPotential", tonic.potential);
      add(row, "tonicsUsed", 1);
    }
  }
  return next;
}

export function beginReportBattle(report: CombatReport, battle: BattleState, fighters: Fighter[], deck: CardInst[], room: string) {
  // An ordinary battle may be interrupted without a resumable scene. Its barrier
  // is closed before a replacement encounter receives a fresh board.
  const next = endReportEncounter(report)!;
  next.encounters++;
  next.nextRound = battle.round;
  if (next.encounters === 1) {
    for (const card of deck) add(next.deck, `${card.kind} · rank ${card.rank}`, 1);
  }
  if (battle.eliteBossId === OATH.id) next.oathScheduledRound = OATH.invocationRound;
  const configuration = battle.enemies.map((enemy) => ({
    name: enemy.name, hp: enemy.maxHp, ...(enemy.oathRole ? { slot: enemy.slot, attacks: OATH[enemy.oathRole].cycle, values: Object.fromEntries([...new Set(OATH[enemy.oathRole].cycle)].map(key => [key, OATH.attacks[key].power])), survivorMultiplier: OATH.survivorMultiplier } : {}), melee: enemy.melee, ranged: enemy.cast, armor: enemy.armor,
    ...(enemy.eliteBossId ? { phases: COLOSSUS.phases.map((phase) => ({
      name: phase.name, multiplier: phase.multiplier, attacks: Object.fromEntries(Object.keys(COLOSSUS.attacks).map((key) =>
        [key, eliteAttackPower({ ...enemy, hp: enemy.maxHp * phase.threshold }, key as keyof typeof COLOSSUS.attacks)])),
    })) } : {}),
  }));
  if (next.enemyConfig.length >= 32) next.enemyConfig.shift();
  next.enemyConfig.push({ room, enemies: configuration });
  for (const unit of members(battle.allies)) {
    const state = pools(unit);
    next.fighters[unit.id] ??= { name: unit.name, classId: unit.classId!, start: state, end: state, metrics: {}, cards: {}, barrierSources: {} };
    align(next, unit.id, state, "adjustment");
    const fighter = fighters.find((entry) => entry.id === unit.id);
    const config = { level: unit.characterLevel, slot: unit.slot, points: fighter?.points, equipment: fighter?.equipment,
      relics: unit.relicRanks, maxHp: unit.maxHp, maxMana: unit.maxMana,
      melee: unit.melee, ranged: unit.cast, dexterity: unit.dexterity, armor: unit.armor, block: unit.blockPower,
      healing: unit.healPower, recovery: unit.recovery, manaRecovery: unit.manaRegen };
    const history = (next.fighters[unit.id].configuration ?? []) as { room: string; stats: object }[];
    if (JSON.stringify(history.at(-1)?.stats) !== JSON.stringify(config)) {
      if (history.length >= 32) history.splice(1, 1);
      history.push({ room, stats: config });
    }
    next.fighters[unit.id].configuration = history;
    watchMinimum(next.fighters[unit.id], state);
    if (unit.barrier) next.fighters[unit.id].barrierSources.opening = unit.barrier;
  }
  const opening = combined(members(battle.allies));
  if (battle.eliteBossId) {
    next.series.push([0, ...opening, ...combined(battle.enemies).slice(0, 2)]);
    for (const enemy of battle.enemies.filter((unit) => unit.oathRole)) next.foes[enemy.name] = { startingHp: enemy.hp, endingHp: enemy.hp };
  }
  else {
    if (next.rooms.length >= 32) {
      const [first, second] = next.rooms.splice(0, 2);
      const summary = { ...first, name: "Earlier attempts", end: second.end, closing: second.closing };
      for (const [key, amount] of Object.entries(second.metrics)) add(summary.metrics, key, amount);
      next.rooms.unshift(summary);
    }
    next.rooms.push({ name: room, start: next.rounds + 1, end: next.rounds, metrics: {}, opening, closing: opening });
  }
  return next;
}

function cardRow(fighter: FighterReport | undefined, card?: string, rank?: number): Counts | undefined {
  if (!fighter || !card || !rank) return;
  return fighter.cards[`${card} · rank ${rank}`] ??= {};
}

export function foldCombatReport(report: CombatReport, battle: BattleState, sim: Pick<RoundResult, "events" | "allies" | "enemies" | "consumed" | "plays">,
  partialRound = false, playLimit?: number): CombatReport {
  if (!partialRound && report.nextRound !== battle.round) return report;
  const next = structuredClone(report);
  next.heroes = foldStats(next.heroes ?? {}, sim.plays);
  next.enemies = foldEnemyLedger(next.enemies ?? emptyEnemyLedger(next.partial), sim.enemies, sim.events);
  const board = new Map([...battle.allies, ...battle.enemies].map((unit) => [unit.id, { ...unit }]));
  const boss = battle.enemies.find((unit) => unit.eliteBossId);
  let bossHp = boss?.hp ?? 0;
  const round = partialRound ? next.rounds + 1 : ++next.rounds;
  if (!partialRound) next.nextRound++;
  const oath = battle.eliteBossId === OATH.id;
  const room = boss || oath ? undefined : next.rooms.at(-1);
  const phaseSegment = (hp: number) => {
    if (!boss && !oath) return room;
    const key = boss ? elitePhase({ ...boss, hp }).name : oathPhase([...board.values()]);
    if (!key) return undefined;
    const current = combined(members([...board.values()]));
    return next.phases[key] ??= { name: key, start: round, end: round, metrics: {}, opening: current, closing: current };
  };
  let segment = phaseSegment(bossHp);
  const segmentAdd = (key: string, value: number) => { if (segment) add(segment.metrics, key, value); };
  const sourceOf = (id?: string) => id ? next.fighters[id] : undefined;
  let used = 0;
  const eligible = members(battle.allies).filter((unit) => unit.alive && !unit.stunned);
  const opportunities = eligible.length;
  const acted = new Set<string>();
  if (!partialRound) {
    add(next.foes.company ??= {}, "actionSlots", Math.min(opportunities, playLimit ?? opportunities));
    for (const unit of members(battle.allies)) {
      if (unit.alive && unit.maxMana > 0 && unit.mana === 0) add(next.fighters[unit.id].metrics, "zeroManaRounds", 1);
    }
  }
  for (const consumed of sim.consumed) {
    const fighter = next.fighters[consumed.fighterId];
    const item = board.get(consumed.fighterId)?.backpack?.[consumed.slot];
    if (fighter) {
      add(fighter.metrics, "consumables", 1);
      if (item) add(fighter.metrics, `used ${item}`, 1);
    }
  }

  let defeatBeat: string[] = [];
  for (const [eventIndex, event] of sim.events.entries()) {
    if ((!boss || bossHp > 0) && !event.withPreviousHit) segment = phaseSegment(bossHp) ?? segment;
    const action = cardActions.get(event);
    const provider = sourceOf(action?.fighter ?? event.sourceId);
    const card = cardRow(provider, action?.card, action?.rank);
    if (action?.used && provider) {
      add(provider.metrics, "plays", 1);
      if (card) add(card, "uses", 1);
      const paid = sim.events.some((item) => {
        const owner = cardActions.get(item);
        return owner?.fighter === action.fighter && item.updates.some((update) =>
          update.id === action.fighter && measurements(update).some((entry) => entry.key === "spent" && entry.amount > 0));
      });
      add(provider.metrics, paid ? "paidPlays" : "freePlays", 1);
      const role = action.card === "block" || action.card === "taunt" || action.card === "bodyguard" || isSupportCard(action.card) ? "defensiveUses"
        : ["mend", "give-blood", "resurrect"].includes(action.card) ? "healingUses"
        : ["melee", "ranged", "take-blood", "backstab", "scorching-wave", "grappling"].includes(action.card) ? "offensiveUses" : "utilityUses";
      add(provider.metrics, role, 1);
      if (card) add(card, role, 1);
      acted.add(action.fighter);
      used++;
    }
    if (event.protectionUse && event.targetId) {
      const { kind, refreshed } = event.protectionUse;
      const label = PROTECTIONS[kind].name;
      const recipient = next.fighters[event.targetId];
      if (recipient) {
        add(recipient.metrics, `${label} applications received`, 1);
        if (kind === ELIXIR.id) add(recipient.metrics, "consumables", 1);
      }
      if (provider) {
        add(provider.metrics, kind === ELIXIR.id ? "Elixirs consumed" : `${label} casts`, 1);
        add(provider.metrics, `${label} recipient · ${recipient?.name ?? event.targetId}`, 1);
        if (refreshed) add(provider.metrics, `${label} refreshes`, 1);
      }
    }
    if (event.protectionRound && event.targetId) {
      const effect = event.protectionRound;
      const label = PROTECTIONS[effect.kind].name;
      const caster = next.fighters[effect.sourceId];
      const recipient = next.fighters[event.targetId];
      if (caster) add(caster.metrics, `${label} active rounds provided`, 1);
      if (recipient) add(recipient.metrics, `${label} active rounds received`, 1);
    }
    const origins = event.enemyResults ?? [];
    const guardMetrics = (id: string) => {
      const unit = board.get(id);
      return next.fighters[id]?.metrics ?? (unit ? next.foes[unit.name] ??= {} : undefined);
    };
    if (event.oathInvocation) next.oathInvocation ??= event.oathInvocation;
    if (event.oathMark) {
      const row = next.foes["The Champion · Mark of Vengeance"] ??= {};
      add(row, "markApplications", 1);
      add(row, `Marked fighter · ${event.oathMark.name}`, 1);
    }
    if (event.oathVengeance) {
      const row = next.foes["The Champion · Vengeful Strike"] ??= {};
      add(row, "vengefulAttempts", 1);
      if (event.oathVengeance.canceled) add(row, "vengefulCanceled", 1);
      if (event.guardRedirect) add(row, "interceptions", 1);
    }
    if (event.oathDefenseChange) {
      const { state, fullRound, expired, activated } = event.oathDefenseChange;
      const row = next.foes[`The Lich · ${state}`] ??= {};
      if (fullRound) add(row, "defenseRounds", 1);
      if (activated) add(row, "defenseActivations", 1);
      if (expired) add(next.foes[`The Lich · ${expired}`] ??= {}, "defenseExpirations", 1);
    }
    if (event.guardApplication) {
      const { protectorId, targetId } = event.guardApplication;
      const protector = guardMetrics(protectorId);
      const recipient = guardMetrics(targetId);
      if (protector) {
        add(protector, "guardApplications", 1);
        const recipients = (next.guardRecipients ??= {})[protectorId] ??= [];
        if (!recipients.includes(targetId)) recipients.push(targetId);
        protector.guardDistinct = recipients.length;
      }
      if (recipient) add(recipient, "guardReceived", 1);
      if (card) add(card, "guardApplications", 1);
    }
    if (event.guardRound) {
      const protector = guardMetrics(event.guardRound.protectorId);
      if (protector) add(protector, "guardRounds", 1);
    }
    if (event.guardRedirect) {
      const hit = event.guardRedirect;
      const protector = guardMetrics(hit.protectorId);
      const recipient = guardMetrics(hit.intendedId);
      if (protector) {
        add(protector, "guardIntercepts", 1);
        add(protector, "guardAttempted", hit.potential);
        add(protector, "guardHpHit", hit.actual);
        add(protector, "guardArmor", hit.armor);
        add(protector, "guardBarrier", hit.barrier);
      }
      if (recipient) {
        add(recipient, "guardRedirectedAway", 1);
        add(recipient, "guardIntended", hit.potential);
      }
      if (board.get(hit.protectorId)?.oathRole === "champion") {
        const line = next.foes[`Eternal Oath · ${hit.intended} → ${hit.recipient}`] ??= {};
        add(line, "interceptions", 1);
        add(line, "redirectedPotential", hit.potential);
        add(line, "redirectedActual", hit.actual);
      }
    }
    if (event.guardAreaDamage) add(next.foes[OATH.lich.name] ??= {}, "guardAreaDamage", event.guardAreaDamage);
    if (event.oathIntercept) {
      const { intended, recipient, potential, actual } = event.oathIntercept;
      const tally = next.foes[`Eternal Oath · ${intended} → ${recipient}`] ??= {};
      add(tally, "interceptions", 1);
      add(tally, "redirectedPotential", potential);
      add(tally, "redirectedActual", actual);
    }
    if (event.oathRecovery) {
      const tally = next.foes[`${OATH.lich.name} · Unholy Restoration`] ??= {};
      add(tally, "healingPotential", event.oathRecovery.potential);
      add(tally, "healingWasted", event.oathRecovery.potential - event.oathRecovery.actual);
    }
    if (event.oathMana) {
      const tally = next.foes[`${OATH.lich.name} · Siphon Mana`] ??= {};
      add(tally, "manaRemoved", event.oathMana.removed);
      if (event.oathMana.fallback) add(tally, "zeroManaFallbacks", 1);
    }
    for (const origin of origins) {
      const row = next.foes[`${origin.enemy} · ${origin.ability}`] ??= {};
      add(row, "uses", origin.uses ?? 0);
      add(row, "damage", origin.damage ?? 0);
      add(row, "healing", origin.healing ?? 0);
      add(row, "barrier", origin.barrier ?? 0);
      add(row, "restored", origin.mana ?? 0);
      peak(row, "largestHit", origin.damage ?? 0);
      if (event.missed) add(row, "avoided", 1);
      if (!event.oathInvocation) segmentAdd("enemyActions", origin.uses ?? 0);
    }
    for (const update of event.updates) {
      const previous = board.get(update.id);
      if (!previous) continue;
      const target = next.fighters[update.id];
      const known = measurements(update);
      const hpDelta = update.hp - previous.hp;
      const mpDelta = update.mana - previous.mana;
      const oldBarrier = previous.barrier;
      let observedHp = 0;
      let observedMp = 0;
      let absorbed = 0;
      for (const entry of known) {
        const actor = sourceOf(entry.source) ?? (entry.category ? undefined : provider);
        const details = entry.card ? cardRow(actor, entry.card, entry.rank ?? 1) : card;
        const account = (key: string, amount: number) => { if (details) add(details, key, amount); };
        if (entry.key === "roll" && actor) {
          recordRoll(actor.metrics, entry);
          if (details) recordRoll(details, entry);
        }
        if (entry.key === "protectionLost" && entry.protectionKind && actor) {
          add(actor.metrics, `${PROTECTIONS[entry.protectionKind].name} unused rounds`, entry.amount);
        }
        if (entry.key === "damage") {
          if (target && entry.damageType) add(target.metrics, `${entry.damageType} incoming attempted`, entry.potential ?? 0);
          for (const effect of entry.protection ?? []) {
            const label = PROTECTIONS[effect.kind].name;
            const caster = next.fighters[effect.sourceId];
            if (target) {
              add(target.metrics, `${label} prevented for recipient`, effect.prevented);
              if (event.guardRedirect) add(target.metrics, `${label} prevented on redirected attacks`, effect.prevented);
              if ((entry.protection?.length ?? 0) > 1) add(target.metrics, "Combined support resistance prevented", effect.prevented);
            }
            if (caster) {
              add(caster.metrics, `${label} prevention provided`, effect.prevented);
              if (isSupportCard(effect.kind)) {
                const row = cardRow(caster, effect.kind, 1);
                if (row) add(row, "Resistance damage prevented", effect.prevented);
              }
            }
          }
          observedHp -= entry.amount;
          if (entry.damageType) {
            const sourceRows = provider ? [provider.metrics, ...(card ? [card] : [])] : origins.map(origin => next.foes[`${origin.enemy} · ${origin.ability}`]);
            for (const row of sourceRows) {
              add(row, `${entry.damageType}Attempted`, entry.potential ?? 0);
              add(row, `${entry.damageType}Resisted`, entry.resisted ?? 0);
              add(row, `${entry.damageType}AfterResistance`, entry.afterResistance ?? 0);
            }
            if (target) add(target.metrics, `${entry.damageType}ResistancePrevented`, entry.resisted ?? 0);
            if (entry.defenseState && previous.oathRole === "lich") {
              const row = next.foes[`The Lich · ${entry.defenseState}`] ??= {};
              add(row, "damageReceived", entry.amount);
              add(row, "damagePrevented", entry.resisted ?? 0);
            }
          }
          if (target) {
            absorbed += entry.barrier ?? 0;
            const hostile = origins.length > 0 || previous.side === "ally" && board.get(event.sourceId ?? "")?.side === "enemy" || Boolean(event.agony);
            add(target.metrics, hostile ? "enemyHp" : "otherHpLoss", entry.amount);
            add(target.metrics, "armor", entry.armor ?? 0);
            add(target.metrics, "preventedByDebuff", entry.debuff ?? 0);
            segmentAdd(hostile ? "enemyHp" : "otherHpLoss", entry.amount);
            if (origins.length > 0) {
              const total = origins.reduce((sum, origin) => sum + (origin.damage ?? 0), 0);
              for (const origin of origins) {
                const ratio = total ? (origin.damage ?? 0) / total : 1 / origins.length;
                const row = next.foes[`${origin.enemy} · ${origin.ability}`];
                for (const key of ["potential", "armor", "barrier", "debuff", "overkill"] as const) add(row, key === "barrier" ? "absorbed" : key, (entry[key] ?? 0) * ratio);
                if (entry.potential !== undefined) add(row, entry.amount > 0 ? "hits" : "blocked", ratio);
              }
            }
          } else if (previous.side === "enemy" && provider) {
            add(provider.metrics, "damage", entry.amount);
            peak(provider.metrics, "largestHit", entry.amount);
            account("damage", entry.amount);
            account("overkill", entry.overkill ?? 0);
            if (!boss) segmentAdd("damage", entry.amount);
          }
        }
        if (entry.key === "blood" && target) {
          observedHp -= entry.amount;
          add(target.metrics, entry.adjustment ? "otherHpLoss" : "blood", entry.amount);
          if (!entry.adjustment) account("blood", entry.amount);
        }
        if (entry.key === "spent" && target) {
          observedMp -= entry.amount;
          add(target.metrics, card ? "cardMp" : "otherMpSpent", entry.amount);
          account("spent", entry.amount);
          segmentAdd("spent", entry.amount);
        }
        if ((entry.key === "heal" || entry.key === "mana") && target) {
          if (entry.key === "heal") observedHp += entry.amount;
          else observedMp += entry.amount;
          const key = recoveryMetric(entry);
          add(target.metrics, key, entry.amount);
          add(target.metrics, `${key}Potential`, entry.potential ?? entry.amount);
          segmentAdd(key, entry.amount);
          if (actor) {
            const performed = entry.key === "heal" ? "healed" : "restored";
            add(actor.metrics, performed, entry.amount);
            if (entry.key === "heal") peak(actor.metrics, "largestHeal", entry.amount);
            account(performed, entry.amount);
            account(`${performed}Potential`, entry.potential ?? entry.amount);
            if (entry.category === "recurring") account(`${performed}Recurring`, entry.amount);
          }
        }
      }
      if (target) {
        if (event.missed && event.targetId === update.id && origins.length) add(target.metrics, "avoided", 1);
        const remainingHp = hpDelta - observedHp;
        const remainingMp = mpDelta - observedMp;
        const restored = remainingHp > 0 && !previous.alive && update.alive;
        const wasHeal = remainingHp > 0 && (event.kind === "heal" || event.healTargetId === update.id);
        if (restored || wasHeal) {
          const key = restored ? "revivedHp" : "directHp";
          add(target.metrics, key, remainingHp);
          add(target.metrics, `${key}Potential`, remainingHp);
          segmentAdd(key, remainingHp);
          if (provider) {
            add(provider.metrics, "healed", remainingHp);
            peak(provider.metrics, "largestHeal", remainingHp);
            if (card) {
              add(card, "healed", remainingHp);
              add(card, "healedPotential", remainingHp);
            }
          }
        } else if (remainingHp < 0 && origins.length) {
          add(target.metrics, "enemyHp", -remainingHp);
          segmentAdd("enemyHp", -remainingHp);
        } else if (update.maxHp !== previous.maxHp) add(target.metrics, "adjustmentHp", remainingHp);
        else add(target.metrics, "unclassifiedHp", remainingHp);
        if (remainingMp < 0 && origins.length) {
          add(target.metrics, "enemyMp", -remainingMp);
          segmentAdd("enemyMp", -remainingMp);
        }
        else add(target.metrics, "unclassifiedMp", remainingMp);
        if (previous.alive && !update.alive) {
          add(target.metrics, "defeats", 1);
          segmentAdd("defeats", 1);
        }
        if (restored) add(target.metrics, "resurrections", 1);
        const created = Math.max(0, update.barrier - oldBarrier);
        if (created > 0) {
          const generator = provider ?? target;
          add(generator.metrics, "generated", created);
          add(target.metrics, "received", created);
          const source = action?.fighter ?? event.sourceId ?? update.id;
          add(target.barrierSources, JSON.stringify([source, action?.card, action?.rank]), created);
          if (card) add(card, "barrier", created);
          segmentAdd("generated", created);
        }
        const barrierLoss = Math.max(0, oldBarrier - update.barrier);
        if (barrierLoss) {
          const unused = Math.max(0, barrierLoss - absorbed);
          add(target.metrics, "absorbed", absorbed);
          add(target.metrics, "unused", unused);
          add(target.metrics, !update.alive ? "barrierLostOnDefeat" : event.kind === "info" ? "barrierExpired" : "barrierRemoved", unused);
          segmentAdd("absorbed", absorbed);
          distributeBarrier(next, target, absorbed, unused);
        }
      }
      if (previous.oathRole) {
        const tally = next.foes[previous.name] ??= { startingHp: previous.hp };
        tally.endingHp = update.hp;
        add(tally, "damageReceived", Math.max(0, -hpDelta));
        if (hpDelta < 0 && action) {
          const delivery = cardAttackDelivery(action.card);
          const invoked = Boolean(next.oathInvocation || battle.enemies.some(unit => unit.oathInvoked));
          if (delivery === "area") add(tally, invoked ? "areaAfterInvocation" : "areaBeforeInvocation", -hpDelta);
          if (delivery === "direct" && !invoked) add(tally, "directBeforeInvocation", -hpDelta);
        }
        add(tally, "healingReceived", Math.max(0, hpDelta));
        if (previous.alive && !update.alive) {
          const defense = oathDefense(previous, battle.round);
          if (defense) add(next.foes[`The Lich · ${defense.name}`] ??= {}, "defenseExpirations", 1);
          tally.deathRound = round;
          defeatBeat.push(previous.name);
        }
      }
      const applied = { ...previous, ...update, guard: update.guard === null ? undefined : update.guard ?? previous.guard };
      board.set(update.id, applied);
      if (target) {
        target.end = pools(applied);
        watchMinimum(target, applied);
      }
      if (boss?.id === update.id && update.hp < bossHp) {
        let upper = bossHp;
        for (let index = COLOSSUS.phases.length - 1; index >= 0; index--) {
          const phase = COLOSSUS.phases[index];
          const boundary = COLOSSUS.phases[index - 1]?.threshold ?? 0;
          const bottom = Math.max(update.hp, boundary * boss.maxHp);
          if (upper <= bottom || upper > phase.threshold * boss.maxHp) continue;
          const band = phaseSegment(upper);
          if (band) {
            add(band.metrics, "damage", upper - bottom);
            band.end = round;
            band.closing = combined(members([...board.values()]));
          }
          upper = bottom;
        }
        bossHp = update.hp;
        segment = bossHp > 0 ? phaseSegment(bossHp) : segment;
      }
    }
    if (oath && !sim.events[eventIndex + 1]?.withPreviousHit && defeatBeat.length) {
      next.oathFirstDefeat ??= { round, enemies: defeatBeat };
      defeatBeat = [];
    }
    if (segment) {
      segment.end = round;
      segment.closing = combined(members([...board.values()]));
    }
  }

  for (const unit of members(sim.allies)) {
    const target = next.fighters[unit.id];
    for (const entry of remainingMeasurements(unit)) {
      if (entry.key === "roll") recordRoll(sourceOf(entry.source)?.metrics ?? target.metrics, entry);
      if (entry.key === "heal" || entry.key === "mana") {
        const key = recoveryMetric(entry);
        add(target.metrics, key, entry.amount);
        add(target.metrics, `${key}Potential`, entry.potential ?? entry.amount);
      }
    }
    align(next, unit.id, pools(unit), "unclassified");
  }
  if (!partialRound) {
    const slots = Math.min(opportunities, playLimit ?? opportunities);
    add(next.foes.company ??= {}, "unusedSlots", Math.max(0, slots - used));
    if (playLimit === undefined || opportunities <= playLimit) {
      for (const unit of eligible) {
        const fighter = next.fighters[unit.id];
        add(fighter.metrics, "availableActions", 1);
        if (!acted.has(unit.id)) add(fighter.metrics, "unusedActions", 1);
      }
    }
  }
  if ((boss || oath) && !partialRound) {
    next.series.push([round, ...combined(members(sim.allies)), ...combined(sim.enemies).slice(0, 2)]);
    if (next.series.length > 256) next.series = next.series.filter((_, index) => index % 2 === 0 || index === next.series.length - 1);
  }
  return next;
}

function recoveryMetric(entry: Measurement) {
  const prefix = entry.category === "passive" ? "passive" : entry.category === "consumable" ? "consumable" : entry.category === "recurring" ? "recurring" : "direct";
  return prefix + (entry.key === "mana" ? "Mp" : "Hp");
}

function recordRoll(row: Counts, entry: Measurement) {
  add(row, "rolls", 1);
  add(row, entry.tier ?? "normal", 1);
  add(row, "expected", entry.chance ?? 0);
  add(row, entry.healingRoll ? "exceptionalHealing" : "exceptionalDamage", entry.extra ?? 0);
}

function distributeBarrier(report: CombatReport, target: FighterReport, absorbed: number, unused: number) {
  const total = Object.values(target.barrierSources).reduce((sum, amount) => sum + amount, 0);
  if (total <= 0) return;
  for (const [key, amount] of Object.entries(target.barrierSources)) {
    if (key !== "opening") {
      const [id, kind, rank] = JSON.parse(key) as [string, string | null, number | null];
      const source = report.fighters[id];
      if (source) {
        add(source.metrics, "providedAbsorption", absorbed * amount / total);
        add(source.metrics, "providedUnused", unused * amount / total);
        const card = cardRow(source, kind ?? undefined, rank ?? undefined);
        if (card) {
          add(card, "absorbed", absorbed * amount / total);
          add(card, "unused", unused * amount / total);
        }
      }
    }
    const left = Math.max(0, amount - (absorbed + unused) * amount / total);
    if (left > 1e-8) target.barrierSources[key] = left;
    else delete target.barrierSources[key];
  }
}

export function endReportEncounter(report: CombatReport | undefined, outcome?: Exclude<Outcome, "ongoing">) {
  if (!report) return;
  const next = structuredClone(report);
  if (outcome) next.outcome = outcome;
  for (const fighter of Object.values(next.fighters)) {
    const unused = fighter.end.barrier;
    add(fighter.metrics, "unused", unused);
    add(fighter.metrics, "barrierRemoved", unused);
    distributeBarrier(next, fighter, 0, unused);
    fighter.end.barrier = 0;
  }
  return next;
}

export const REPORT_PHASES = phaseNames;
