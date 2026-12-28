import { activeProtections, ELIXIR, isSupportCard, PROTECTIONS, SUPPORT_CARDS } from "@/game/sustainedSupport";
import { ElixirIcon } from "./ElixirIcon";
import { rangedDamageType } from "@/game/damageTypes";
import { activeBodyguard, BODYGUARD, cardAttackDelivery } from "@/game/bodyguard";
import { OATH, oathAttack, oathDefense, oathPhase } from "@/game/eternalOath";
import { FIGHTER_BALANCE } from "@/game/fighterBalance";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { COLOSSUS, eliteAction, elitePhase } from "@/game/eliteBoss";
import { DexterityOdds } from "./DexterityOdds";
import type { ResolvedCombatOutcome } from "@/game/combatOutcomes";
import { CombatRelics } from "./RelicSymbols";
import { ASCENSION_CHALLENGES, ASCENSION_LABEL } from "@/game/ascension";
import { ASCENSION_RULES, ascensionModifiers } from "@/game/ascensionModifiers";
import { useEffect, useRef, useState } from "react";
import { aimedFoe, canAim, canWard, CARD_INFO, CARD_RANK_RULE, cardBarrierPower, cardPreview, combatCardRank, foeLine, huntsStrongest, isBarrier, isCaster, isHealer, isPlayableCard, isTankClass, potionName, ROOM_NAMES } from "@/game/data";
import { useGame, useProfile } from "@/game/store";
import { gearById } from "@/game/items";
import type { BattleState, CardKind } from "@/game/types";
import { Formation, type FormationUnit, type CombatPop } from "./Formation";
import type { FigureAction } from "./Figure";
import { DeckPiles } from "./PileDialog";
import { GhostButton, Notice, PrimaryButton, TopBar } from "./ui";
import { WornCard } from "./WornCard";
import { GearRewardOptions } from "./EquipmentPanel";
import { FightReportButton } from "./FightReportButton";

type DamagePop = CombatPop & { targetId: string };

function playedEvents(battle: BattleState) {
  if (battle.phase !== "playback" || battle.cursor === 0) return [];
  let start = battle.cursor - 1;
  while (start > 0 && battle.queue[start]?.withPreviousHit) start -= 1;
  return battle.queue.slice(start, battle.cursor);
}

const SHORT_CARD: Record<CardKind, string> = {
  stoneguard: "Stoneguard",
  "spirit-ward": "Spirit Ward",
  bodyguard: "Bodyguard",
  debris: "Debris",
  "curse-of-agony": "Curse of Agony",
  fear: "Face Fear",
  melee: "Melee",
  ranged: "Ranged",
  block: "Block",
  mend: "Mend",
  taunt: "Taunt",
  "give-blood": "Give Blood",
  "take-blood": "Take Blood",
  resurrect: "Resurrect",
  backstab: "Backstab",
  "piercing-wind": "Piercing Wind",
  "old-toby": "Old Toby",
  "scorching-wave": "Scorching Wave",
  grappling: "Grappling",
  enfeeble: "Enfeeble",
  root: "Root",
};

type SteerKind = "support" | "guard" | "aim" | "ward" | "blood" | "rite" | "toby" | "mend" | "sleep";

type Steer = {
  actorId: string;
  kind: SteerKind;
  targetId?: string;
  hint: string;
};

function steerKey(steer: Steer): string {
  return `${steer.actorId}:${steer.kind}`;
}

function named(battle: BattleState, id?: string): string {
  return battle.allies.find((unit) => unit.id === id)?.name ?? "someone";
}

function collectSteers(battle: BattleState): Steer[] {
  const steers: Steer[] = [];
  const ordered = [...battle.allies].sort((a, b) => a.slot - b.slot);
  for (const ally of ordered) {
    const card = battle.hand.find((entry) => entry.uid === battle.assignments[ally.id]);
    const oathMelee = battle.eliteBossId === OATH.id && (card?.kind === "melee" || card?.kind === "backstab");
    if (card && (oathMelee || (card.kind === "ranged" || card.kind === "take-blood") && canAim(ally.classId) || card.kind === "grappling" && isTankClass(ally.classId) || card.kind === "enfeeble" && ally.classId === "shamon" || card.kind === "root" && (isCaster(ally.classId) || isHealer(ally.classId)))) {
      const aim = battle.aims?.[ally.id];
      const fixedTarget = Boolean(aim && aim !== "auto" && aim !== "closest");
      const foe = aimedFoe(ally.classId, battle.enemies, (oathMelee || card.kind === "grappling") && !fixedTarget ? "closest" : aim);
      const interceptor = foe && cardAttackDelivery(card.kind) === "direct" && activeBodyguard(foe, battle.enemies, battle.round);
      const who = foe?.name ?? "no one";
      const ward = foe && oathDefense(foe, battle.round);
      const type = card.kind === "ranged" ? rangedDamageType(ally.classId, Boolean(ally.windEchoes?.length))
        : card.kind === "take-blood" ? "arcane"
        : oathMelee || card.kind === "grappling" ? "physical" : undefined;
      const resistance = type && ward?.resistances[type];
      const how =
        fixedTarget
          ? `is aimed at ${who}`
          : card.kind === "grappling"
            ? `will grapple ${who}`
            : card.kind === "enfeeble"
              ? `will weaken ${who}`
              : card.kind === "root"
                ? `will root ${who}`
            : aim === "closest"
            ? `seeks the closest, ${who}`
            : `seeks the ${huntsStrongest(ally.classId) ? "strongest" : "weakest"}, ${who}`;
      steers.push({
        actorId: ally.id,
        kind: "aim",
        targetId: foe?.id,
        hint:
          interceptor ? `${who} is protected. ${interceptor.name} will take this attack.`
          : resistance ? `${ally.name} targets ${who}. ${ward?.name} resists ${resistance * 100}% of this attack. Tap a foe to change it.`
          : oathMelee ? `${ally.name} targets ${who}. Tap a foe to change it.`
          : card.kind === "grappling"
            ? `${ally.name}'s Grappling targets ${who}. Tap a foe to change it. Tap ${ally.name} again to take the card back.`
            : card.kind === "enfeeble"
              ? `${ally.name}'s Enfeeble targets ${who}. Tap a foe to change it. Tap ${ally.name} again to take the card back.`
              : card.kind === "root"
                ? `${ally.name}'s Root targets ${who}. Tap a foe to change it. Tap ${ally.name} again to take the card back.`
            : aim && aim !== "auto" && aim !== "closest"
            ? `${ally.name}'s shot is aimed at ${who}. Tap a foe to move it. Tap ${ally.name} to seek the usual foe again.`
            : `${ally.name}'s shot ${how}. Tap a foe to move it. Tap ${ally.name} again to take the card back.`,
      });
    } else if (card && isBarrier(card.kind) && canWard(ally.classId)) {
      const targetId = battle.wards?.[ally.id] ?? ally.id;
      const onSelf = targetId === ally.id;
      steers.push({
        actorId: ally.id,
        kind: "ward",
        targetId,
        hint: onSelf
          ? `${ally.name}'s barrier is on ${ally.name}. Tap a fighter to move it. Tap ${ally.name} again to take the card back.`
          : `${ally.name}'s barrier is on ${named(battle, targetId)}. Tap a fighter to move it. Tap ${ally.name} to bring it back.`,
      });
    } else if (card && isSupportCard(card.kind)) {
      const targetId = battle.gifts?.[ally.id];
      const name = SUPPORT_CARDS[card.kind].name;
      steers.push({ actorId: ally.id, kind: "support", targetId, hint: targetId
        ? `${name} is aimed at ${named(battle, targetId)}. Tap another fighter to change it.`
        : `Choose a living recipient for ${name}, including the caster.` });
    } else if (card?.kind === "bodyguard") {
      const targetId = battle.gifts?.[ally.id];
      steers.push({ actorId: ally.id, kind: "guard", targetId, hint: targetId
        ? `${ally.name} will guard ${named(battle, targetId)}. Tap another ally to change the target.`
        : "Choose another living fighter for Bodyguard. Tap the caster again to cancel." });
    } else if (card?.kind === "give-blood" && ally.classId === "necromancer") {
      const targetId = battle.gifts?.[ally.id];
      steers.push({
        actorId: ally.id,
        kind: "blood",
        targetId,
        hint: targetId
          ? `${ally.name}'s blood goes to ${named(battle, targetId)}. Tap a fighter to change it. Tap ${ally.name} again to take the card back.`
          : `${ally.name} has no one to give blood to.`,
      });
    } else if (card?.kind === "resurrect" && ally.classId === "necromancer") {
      const targetId = battle.gifts?.[ally.id];
      const target = battle.enemies.find((unit) => unit.id === targetId && !unit.alive);
      steers.push({
        actorId: ally.id,
        kind: "rite",
        targetId,
        hint: target
          ? `${ally.name} will raise ${target.name}. Tap another fallen foe to change the corpse. Tap ${ally.name} again to take the card back.`
          : `No eligible fallen foe is ready for ${ally.name} to raise.`,
      });
    } else if (card?.kind === "resurrect" && (ally.classId === "cleric" || ally.classId === "shamon")) {
      const targetId = battle.gifts?.[ally.id];
      steers.push({
        actorId: ally.id,
        kind: "rite",
        targetId,
        hint: targetId
          ? `${ally.name} will raise ${named(battle, targetId)}. Tap another fallen fighter to change it. Tap ${ally.name} again to take the card back.`
          : `No one has fallen for ${ally.name} to raise.`,
      });
    } else if (card?.kind === "old-toby" && isCaster(ally.classId)) {
      const targetId = battle.gifts?.[ally.id] ?? ally.id;
      const onSelf = targetId === ally.id;
      steers.push({
        actorId: ally.id,
        kind: "toby",
        targetId,
        hint: onSelf
          ? `${ally.name}'s Old Toby is for ${ally.name}. Tap a fighter to give it elsewhere. Tap ${ally.name} again to take the card back.`
          : `${ally.name}'s Old Toby is for ${named(battle, targetId)}. Tap a fighter to change it. Tap ${ally.name} to take it back.`,
      });
    } else if (card?.kind === "mend" && isHealer(ally.classId)) {
      const targetId = battle.gifts?.[ally.id];
      steers.push({
        actorId: ally.id,
        kind: "mend",
        targetId,
        hint: targetId
          ? `${ally.name}'s Mend is on ${named(battle, targetId)}. Tap a fighter to move it. Tap ${ally.name} again to take the card back.`
          : `${ally.name} has no one to mend.`,
      });
    }
    const armed = battle.potions?.[ally.id];
    if (armed && ally.backpack?.[armed.slot] === "sleep") {
      const foe = aimedFoe(ally.classId, battle.enemies, armed.aim || "closest");
      steers.push({
        actorId: ally.id,
        kind: "sleep",
        targetId: foe?.id,
        hint: armed.aim
          ? `${ally.name}'s Sleep is aimed at ${foe?.name ?? "no one"}. Tap a foe to move it. Tap ${ally.name} to clear the aim.`
          : `${ally.name}'s Sleep seeks the closest, ${foe?.name ?? "no one"}. Tap a foe to aim it.`,
      });
    }
  }
  return steers;
}

function acceptsAlly(steer: Steer, actorId: string, alive: boolean, id: string): boolean {
  if (steer.kind === "ward" || steer.kind === "toby" || steer.kind === "mend") return alive;
  if (steer.kind === "guard") return alive && id !== actorId;
  if (steer.kind === "blood") return alive && id !== actorId;
  if (steer.kind === "rite") return !alive;
  return false;
}

export function BattleScreen() {
  const battle = useGame((state) => state.battle);
  const profile = useProfile();
  const activateDealer = useGame((state) => state.activateDealer);
  const advance = useGame((state) => state.advance);
  const skip = useGame((state) => state.skip);
  const selectCard = useGame((state) => state.selectCard);
  const assignTo = useGame((state) => state.assignTo);
  const setWard = useGame((state) => state.setWard);
  const setAim = useGame((state) => state.setAim);
  const setGift = useGame((state) => state.setGift);
  const setRite = useGame((state) => state.setRite);
  const setToby = useGame((state) => state.setToby);
  const setMend = useGame((state) => state.setMend);
  const toggleElixir = useGame((state) => state.toggleElixir);
  const armPotion = useGame((state) => state.armPotion);
  const aimSleep = useGame((state) => state.aimSleep);
  const clearAssign = useGame((state) => state.clearAssign);
  const commit = useGame((state) => state.commit);
  const openCodex = useGame((state) => state.openCodex);
  const saveAndExit = useGame((state) => state.goHome);
  const retreat = useGame((state) => state.retreat);
  const continueAfter = useGame((state) => state.continueAfterBattle);
  const claimFightGear = useGame((state) => state.claimFightGear);
  const faction = useGame((state) => state.faction);
  const runNode = battle?.eliteBossId ? undefined : profile?.runTree?.nodes.find((node) => node.id === profile.runTree?.currentNodeId);
  const isSpireBoss = faction === "computer" && (runNode?.kind === "boss" || (!profile?.runTree && battle?.room === 5));
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [steerId, setSteerId] = useState<string | null>(null);
  const [openPile, setOpenPile] = useState<"draw" | "discard" | "exhausted" | "deck" | null>(null);
  const [damagePops, setDamagePops] = useState<Record<string, { id: number; values: CombatPop[] }>>({});
  const damagePopTimers = useRef(new Map<string, number>());
  const nextPopId = useRef(0);

  useEffect(() => setSteerId(null), [battle?.round]);

  useEffect(() => {
    if (!battle || battle.phase !== "playback" || battle.cursor <= 0) return;
    const pops: DamagePop[] = [];
    const targets = new Set([...battle.allies, ...battle.enemies].map((unit) => unit.id));
    const addPop = (targetId: string | undefined, amount: number | undefined, kind: CombatPop["kind"], outcome?: ResolvedCombatOutcome) => {
      if (!targetId || !targets.has(targetId) || !amount || amount < 0) return;
      if (!outcome || outcome.tier === "normal") {
        pops.push({ targetId, amount, kind });
        return;
      }
      if (outcome.ordinary > 0) pops.push({ targetId, kind, amount: outcome.ordinary, tier: outcome.additional ? undefined : outcome.tier });
      if (outcome.additional > 0) {
        pops.push({ targetId, kind, amount: outcome.additional, tier: outcome.tier, extra: true });
      }
    };
    for (const event of playedEvents(battle)) {
      const blockedTier = !event.amount && event.damageOutcome?.tier !== "normal" ? event.damageOutcome?.tier : undefined;
      if (blockedTier && event.targetId && event.absorbed) {
        pops.push({ targetId: event.targetId, amount: event.absorbed, kind: "block", tier: blockedTier });
      } else {
        addPop(event.targetId, event.absorbed, "block");
      }
      if (event.kind === "melee" || event.kind === "magic") addPop(event.targetId, event.amount, "damage", event.damageOutcome);
      if (event.kind === "heal") addPop(event.targetId, event.amount, "heal", event.healingOutcome);
      addPop(event.healTargetId, event.healing, "heal", event.healingOutcome);
    }
    if (pops.length === 0) return;
    const groups: Record<string, { id: number; values: CombatPop[] }> = {};
    const id = ++nextPopId.current;
    for (const { targetId, ...pop } of pops) {
      (groups[targetId] ??= { id, values: [] }).values.push(pop);
    }
    setDamagePops((previous) => ({ ...previous, ...groups }));
    for (const [targetId, group] of Object.entries(groups)) {
      const timers = damagePopTimers.current;
      window.clearTimeout(timers.get(targetId));
      const duration = group.values.some((pop) => pop.tier) ? 1100 : 1800;
      timers.set(targetId, window.setTimeout(() => {
        timers.delete(targetId);
        setDamagePops((previous) => {
          const next = { ...previous };
          delete next[targetId];
          return next;
        });
      }, duration));
    }
  }, [battle?.cursor, battle?.phase]);

  useEffect(() => {
    const timers = damagePopTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!battle || battle.phase !== "playback" || battle.outcome) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const displayed = playedEvents(battle);
    const agonyEvent = displayed[0]?.agony;
    const isExceptional = (event: typeof battle.queue[number]) =>
      [event.damageOutcome, event.healingOutcome].some((outcome) => outcome && outcome.tier !== "normal");
    const showingExceptional = displayed.some(isExceptional);
    if (reduced && !agonyEvent && !showingExceptional
      && !battle.queue.slice(battle.cursor).some((event) => event.agony || isExceptional(event))) {
      skip();
      return;
    }
    const eliteBeat = displayed[0]?.eliteAction;
    const windup = displayed[0]?.eliteCue === "windup";
    const collapsed = battle.eliteBossId && displayed.some((event) => event.updates.some((unit) => unit.id === battle.eliteBossId && !unit.alive));
    const delay = !reduced && displayed[0]?.oathInvocation ? 3000 : !reduced && collapsed ? 1050 : !reduced && windup ? eliteBeat === "fist" ? 275 : 545 : !reduced && eliteBeat && eliteBeat !== "fist" ? 680 : agonyEvent?.kind === "invoke" ? ASCENSION_RULES.agony.materializeMs + ASCENSION_RULES.agony.flightMs
      : agonyEvent?.kind === "target" || agonyEvent?.kind === "impact" ? 650
      : showingExceptional ? 620 : reduced ? 100 : 506;
    const id = window.setTimeout(() => advance(), delay);
    return () => window.clearTimeout(id);
  }, [battle, advance, skip]);

  if (!battle || !profile) return null;
  const modifiers = ascensionModifiers(battle.ascensionLevel);
  const ascensionDeck = battle.eliteBossId ? undefined : profile.runTree?.ascensionDeck;
  const assigning = battle.phase === "assign";
  const events = playedEvents(battle);
  const playbackEvent = events[0];
  const boss = battle.enemies.find((unit) => unit.eliteBossId);
  const oath = battle.eliteBossId === OATH.id;
  const oathState = oath ? oathPhase(battle.enemies) : undefined;
  const lich = battle.enemies.find(unit => unit.oathRole === "lich");
  const lichDefense = lich && oathDefense(lich.oathWardStart === undefined && oathState === "Unbound Sorcery" && assigning ? { ...lich, oathWardStart: battle.round } : lich, battle.round);
  const champion = battle.enemies.find(unit => unit.oathRole === "champion" && unit.alive);
  const vengefulTarget = battle.allies.find(unit => unit.alive && unit.id === champion?.oathMarkedId);
  const guardVisual = (unit: FormationUnit) => {
    const protector = activeBodyguard(unit, unit.side === "ally" ? battle.allies : battle.enemies, battle.round);
    return {
      guardLabel: protector ? unit.guard?.duration === "timed" ? `Guard-${unit.guard.throughRound - battle.round + 1}` : "Guard" : undefined,
      guardBy: protector?.name,
      guardFlash: events.some(event => event.guardApplication?.targetId === unit.id || event.guardRedirect?.intendedId === unit.id) ? battle.cursor : undefined,
      guardIntervene: events.some(event => event.guardRedirect?.protectorId === unit.id) ? battle.cursor : undefined,
      guardBreak: events.some(event => event.oathCue === "transition" && event.targetId === unit.id) && unit.oathRole === "lich" && battle.enemies.some(foe => foe.oathInvoked),
    };
  };
  const phase = boss ? elitePhase(boss) : undefined;
  const upcoming = boss?.eliteBossId ? eliteAction(boss.eliteBossId, battle.round) : undefined;
  const untilQuake = (COLOSSUS.cycle.length - (battle.round % COLOSSUS.cycle.length)) % COLOSSUS.cycle.length;
  const tremor = playbackEvent?.eliteCue === "tremor";
  const sourceUnit = playbackEvent?.sourceId ? [...battle.allies, ...battle.enemies].find((unit) => unit.id === playbackEvent.sourceId) : undefined;
  const sourceText = playbackEvent?.text.toLowerCase() ?? "";
  const avatarAction = playbackEvent?.avatarAction
    ?? (sourceText.includes("grappl") ? "grapple" : sourceText.includes("enfeeble") ? "enfeeble" : sourceText.includes("roots ") ? "root" : sourceText.includes("resurrect") || sourceText.includes("breathes blood") ? "resurrect" : sourceText.includes("give blood") ? "giveBlood" : sourceText.includes("take blood") ? "takeBlood" : sourceText.includes("piercing wind") ? "wind" : sourceText.includes("old toby") ? "oldToby" : sourceText.includes("scorching wave") ? "scorch" : sourceText.includes("backstab") ? "backstab" : sourceText.includes("bleed strike") ? "bleed" : sourceText.includes("pilfer") ? "pilfer" : sourceText.includes("bum rush") ? "rush" : sourceText.includes("dirt bomb") ? "dirtBomb" : sourceText.includes("thrown knife") ? "knife" : sourceText.includes("throw") && sourceUnit?.bandit?.style === "tank" ? "stone" : sourceText.includes("backup") ? "backup" : playbackEvent?.kind === "block" ? "block" : playbackEvent?.kind === "heal" ? "bless" : playbackEvent?.kind === "magic" ? sourceUnit?.bandit || ["ranger", "rogue", "warrior", "paladin"].includes(sourceUnit?.classId ?? "") ? "bow" : "magic" : playbackEvent?.kind === "melee" ? "melee" : undefined);
  const motionFor = (id: string) => {
    if (playbackEvent?.sourceId === id && avatarAction) return { id: battle.cursor, kind: avatarAction as FigureAction };
    const hit = events.find((event) => event.targetId === id);
    const targetAction = hit?.targetAction
      ?? (!hit?.missed && (hit?.kind === "melee" || hit?.kind === "magic")
        ? [...battle.enemies, ...battle.allies].some((unit) => unit.id === id && !unit.alive) ? "fall" : "hit"
        : undefined);
    return targetAction ? { id: battle.cursor, kind: targetAction as FigureAction } : undefined;
  };
  const popsFor = (id: string) => damagePops[id];
  const allies: FormationUnit[] = battle.allies.map((unit) => {
    const uid = battle.assignments[unit.id];
    const card = battle.hand.find((entry) => entry.uid === uid);
    const tucked = card ? { uid: card.uid, kind: card.kind, rank: card.rank, no: card.no } : undefined;
    const armed = battle.potions?.[unit.id];
    const throwing = armed && unit.backpack?.[armed.slot] === "sleep";
    const blockRecipient = card?.kind === "block" && canWard(unit.classId)
      ? battle.allies.find((entry) => entry.id === battle.wards?.[unit.id] && entry.alive)
        ?? [...battle.allies].filter((entry) => entry.alive).sort((a, b) => a.slot - b.slot)[0]
      : undefined;
    const blockLabel = card?.kind === "block"
      ? blockRecipient && blockRecipient.id !== unit.id ? `Block → ${blockRecipient.name}` : "Block"
      : card ? SHORT_CARD[card.kind] : "";
    const parts = [blockLabel, throwing ? "Sleep" : ""].filter(Boolean);
    const badge = unit.raisedFromId ? "Risen corpse" : parts.join(" · ");
    const motion = motionFor(unit.id);
    const vengeanceMark = vengefulTarget?.id === unit.id;
    if (!tucked && !badge) return { ...unit, motion, vengeanceMark };
    let estimate: string | undefined;
    const rank = card ? combatCardRank(card, unit.characterLevel ?? 1, ascensionDeck?.rank) : 1;
    if (card?.kind === "block") {
      estimate = String(cardBarrierPower(unit, rank, modifiers.barrier));
    } else if (card && ["melee", "grappling", "backstab", "ranged", "take-blood", "scorching-wave", "mend"].includes(card.kind)) {
      const preview = cardPreview(unit, card.kind, rank, battle.ascensionLevel);
      const pattern = card.kind === "melee" || card.kind === "backstab" || card.kind === "grappling"
        ? /(?:Melee|Backstab|Grapple)\s+\d+(?:–\d+)?/
        : card.kind === "ranged" ? /(?:Range|Ranged)\s+\d+/ : card.kind === "take-blood" ? /Take\s+\d+/ : card.kind === "mend" ? /Heal\s+\d+/ : /Wave\s+\d+/;
      const match = preview.match(pattern)?.[0];
      const numbers = match?.match(/\d+/g)?.map(Number);
      const upper = numbers?.at(-1);
      if (upper != null) estimate = numbers?.length === 2 ? numbers.join("–") : String(upper);
    }
    return { ...unit, badge, tucked, estimate, motion, vengeanceMark };
  });
  const steers = assigning ? collectSteers(battle) : [];
  const active =
    steerId
      ? steers.find((steer) => steerKey(steer) === steerId) ?? steers.find((steer) => steer.actorId === steerId)
      : steers[0];
  const focusedActorId = active?.actorId ?? (steerId ? steerId.split(":", 1)[0] : undefined);
  const focusedActor = battle.allies.find((unit) => unit.id === focusedActorId);
  const focusedCard = battle.hand.find((entry) => entry.uid === battle.assignments[focusedActorId ?? ""]);
  const focusedPreview = focusedActor && focusedCard
    ? cardPreview(focusedActor, focusedCard.kind,
      combatCardRank(focusedCard, focusedActor.characterLevel ?? 1, ascensionDeck?.rank), battle.ascensionLevel)
    : undefined;
  const blockTarget = assigning && !battle.selectedUid && focusedActor && focusedCard?.kind === "block"
    ? canWard(focusedActor.classId)
      ? battle.allies.find((unit) => unit.id === battle.wards?.[focusedActor.id] && unit.alive)
        ?? [...battle.allies].filter((unit) => unit.alive).sort((a, b) => a.slot - b.slot)[0]
      : focusedActor
    : undefined;
  const selectedFearOwner = battle.allies.find((unit) => unit.fearCardUid && unit.fearCardUid === battle.selectedUid);
  const targetId = active?.targetId ?? blockTarget?.id ?? selectedFearOwner?.id;

  function retargetAlly(steer: Steer, id: string) {
    if (steer.kind === "ward") setWard(steer.actorId, id);
    if (steer.kind === "blood" || steer.kind === "guard") setGift(steer.actorId, id);
    if (steer.kind === "rite") setRite(steer.actorId, id);
    if (steer.kind === "toby") setToby(steer.actorId, id);
    if (steer.kind === "mend") setMend(steer.actorId, id);
  }

  return (
    <main className={`battle-screen flex h-[100dvh] w-full flex-col overflow-hidden px-3 py-2 sm:px-5 ${oath ? "oath-battle" : boss ? "colossus-battle" : ""}`}>
      <TopBar
        onBack={assigning ? battle.eliteBossId ? () => setConfirmAbandon(true) : retreat : undefined}
        backLabel={battle.eliteBossId ? "Abandon" : profile.runTree ? "Retreat to trail" : "Retreat"}
        menu={[
          ...(battle.eliteBossId && assigning ? [
            { id: "encounter-stats", label: "This Encounter", onClick: openCodex },
            { id: "save-exit", label: "Save and exit", onClick: saveAndExit },
          ] : []),
          { id: "briefing", label: "Briefing", onClick: () => setBriefingOpen(true) },
          ...(ascensionDeck ? [{ id: "ascension-deck", label: "Ascension deck", onClick: () => setOpenPile("deck") }] : []),
          { id: "log", label: "Battle log", onClick: () => setLogOpen(true) },
        ]}
      />
      <div className="battle-heading mt-1 flex flex-wrap items-end justify-between gap-1">
        <div>
          <h1 className="font-display text-xl sm:text-2xl">
            {oath ? OATH.battlefield : boss ? boss.name : runNode ? `Room Level ${runNode.level} · ${runNode.kind === "boss" ? "Boss" : runNode.kind === "elite" ? "Elite" : "Fight"}` : `Level ${battle.level}, Room ${battle.room}`}
          </h1>
          {battle.ascensionLevel ? <p className="text-xs text-primary">{ASCENSION_LABEL} · Level {battle.ascensionLevel}</p> : null}
          <p className="text-xs text-muted">
            {oath ? `${oathState ?? OATH.name} · Round ${battle.round}` : boss ? `${phase?.name} · Round ${battle.round}` : runNode ? `${runNode.kind === "boss" ? "The summit stands before you" : runNode.kind === "elite" ? "An elite band blocks the route" : "A fight on the trail"} · ${foeLine(faction, battle.level, battle.room, isSpireBoss)} · Round ${battle.round}` : `${ROOM_NAMES[battle.room]} · ${foeLine(faction, battle.level, battle.room, isSpireBoss)} · Round ${battle.round}`}
          </p>
        </div>
      </div>
      <div className="battle-notice"><Notice /></div>
      {oath && <div className="flex flex-wrap gap-x-3 text-xs text-violet-100" role="status">
        {assigning ? battle.enemies.filter(unit => unit.alive).map(unit => {
          const next = oathAttack(unit, battle.enemies);
          return <span key={unit.id} className={next === "execution" || next === "decay" ? "font-bold text-amber-300" : ""}>
            {unit.name}: {OATH.attacks[next].name}
          </span>;
        }) : playbackEvent?.oathCue ? <span>{playbackEvent.text}</span> : null}
        {lichDefense && <span className="font-semibold text-violet-200">
          {lichDefense.name} · {OATH.resistance * 100}% {lichDefense.resistances.arcane ? "Arcane" : "Physical"} resistance · {lichDefense.remaining} rounds
        </span>}
        {vengefulTarget && <span className="font-bold text-red-300">
          Vengeful Strike → {vengefulTarget.name}
          {assigning && champion?.oathSurvivorActions !== undefined && (OATH.brokenCycle.indexOf("vengeful") - champion.oathSurvivorActions % OATH.brokenCycle.length > 0 ? " · next round" : " · this round")}
        </span>}
      </div>}
      {!oath && playbackEvent?.guardRedirect && <p className="text-xs font-semibold text-sky-200" role="status">Intercepted by {playbackEvent.guardRedirect.recipient}</p>}
      {boss?.alive && <p className={`truncate text-xs ${upcoming?.area || tremor ? "font-bold text-amber-300" : "text-muted"}`} role="status">
        {tremor ? "The earth begins to tremble…" : playbackEvent?.text === phase?.message && phase?.message ? phase.message
          : playbackEvent?.eliteCue === "windup" ? playbackEvent.text
          : upcoming?.area ? "Earthshatter imminent!" : `Next: ${upcoming?.name} · Earthshatter ${untilQuake === 1 ? "next round" : `in ${untilQuake} rounds`}`}
      </p>}
      {battle.eliteBossId && <AlertDialog.Root open={confirmAbandon} onOpenChange={setConfirmAbandon}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="card-vendor-backdrop" />
          <AlertDialog.Content className="card-vendor-window expedition-equipment-window">
            <div className="card-vendor-stock grid gap-3">
              <AlertDialog.Title className="font-display text-xl">Abandon the encounter?</AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-muted">This attempt will end. Used supplies and Dealer charges remain spent.</AlertDialog.Description>
              <div className="flex flex-wrap gap-2">
                <AlertDialog.Cancel asChild><GhostButton type="button">Keep fighting</GhostButton></AlertDialog.Cancel>
                <AlertDialog.Action asChild><PrimaryButton type="button" onClick={retreat}>Abandon encounter</PrimaryButton></AlertDialog.Action>
              </div>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>}
      {playbackEvent?.agony?.kind === "target" ? <p className="text-xs text-violet-200" role="status">{playbackEvent.text}</p> : null}
      <div className="battle-formation mt-1 flex min-h-0 flex-1 items-center">
        <Formation
          allies={allies.map((unit) => ({
            ...unit, ...guardVisual(unit), damagePops: popsFor(unit.id),
            supportLabels: activeProtections(unit, battle.round).map(effect =>
              `${PROTECTIONS[effect.kind].icon} ${PROTECTIONS[effect.kind].name.replace("Elixir of the Colossus", "Elixir")}-${effect.throughRound - battle.round + 1}`),
            supportCue: playbackEvent?.targetId === unit.id ? playbackEvent.protectionCue : undefined,
            supportBeat: battle.cursor,
            agonyTarget: playbackEvent?.agony?.kind === "target" && playbackEvent.targetId === unit.id ? battle.cursor : undefined,
          }))}
          enemies={battle.enemies.filter((unit) => !battle.allies.some((ally) => ally.raisedFromId === unit.id)).map((unit) => {
            return { ...unit, ...guardVisual(unit), defenseForm: unit.oathRole === "lich" ? lichDefense?.name : undefined, oathPose: unit.oathRole ? {
              cue: events.find(event => (event.sourceId === unit.id || event.targetId === unit.id) && event.oathCue)?.oathCue,
              hit: events.some(event => event.targetId === unit.id && (event.kind === "melee" || event.kind === "magic")),
              warning: unit.alive && (oathAttack(unit, battle.enemies) === (unit.oathRole === "lich" ? "decay" : "execution")),
              survivor: Boolean(unit.alive && (oathState === "The Broken Oath" || oathState === "Unbound Sorcery")),
              protected: unit.oathRole === "lich" && oathState === "The Eternal Oath",
              beat: battle.cursor,
            } : undefined, damagePops: popsFor(unit.id), motion: motionFor(unit.id),
              colossus: unit.eliteBossId ? {
                phase: 3 - COLOSSUS.phases.indexOf(elitePhase(unit)), action: playbackEvent?.eliteAction,
                awakening: battle.round === 1 && (profile.eliteRecords?.[COLOSSUS.id]?.attempts ?? 0) === 1,
                warning: Boolean(upcoming?.area || tremor), hit: events.some((event) => event.targetId === unit.id && Boolean(event.amount)),
                alternate: battle.round % 2 === 0,
              } : undefined, agonyWielder: battle.agony?.wielderId === unit.id };
          })}
          oathEvent={oath || playbackEvent?.guardApplication ? playbackEvent : undefined}
          relicTray={<CombatRelics profile={profile} battle={battle} activateDealer={activateDealer} />}
          agonyCards={playbackEvent?.agony?.kind === "invoke" ? playbackEvent.agony.cards : undefined}
          flashId={battle.flashId}
          round={battle.round}
          selectedId={assigning ? focusedActorId : null}
          markedId={assigning ? targetId : null}
          scene={oath ? "sepulcher" : boss ? "colossus" : faction === "computer" ? "spire" : faction === "goblin" ? "goblin" : faction === "undead" ? battle?.room === 10 ? "undead-boss" : battle?.room <= 2 ? "undead-exterior" : "undead-halls" : "camp"}
          drawCount={battle.draw?.length ?? 0}
          discardCount={battle.discard?.length ?? 0}
          onDraw={() => setOpenPile("draw")}
          onDiscard={() => setOpenPile("discard")}
          exhaustedCount={battle.exhausted.length}
          exhaustedCurseId={battle.exhausted.filter((card) => card.kind === "curse-of-agony").at(-1)?.uid}
          onExhausted={() => setOpenPile("exhausted")}
          onAlly={
            assigning
              ? (id) => {
                  if (battle.selectedUid) {
                    assignTo(id);
                    if (useGame.getState().battle?.assignments[id] === battle.selectedUid) setSteerId(id);
                    return;
                  }
                  if (active?.kind === "support") {
                    if (id === active.actorId && active.targetId === id) clearAssign(id);
                    else setGift(active.actorId, id);
                    return;
                  }
                  if (active?.kind === "guard" && (!active.targetId || !battle.selectedUid)) {
                    if (id === active.actorId) clearAssign(id);
                    else setGift(active.actorId, id);
                    return;
                  }
                  const tapped = battle.allies.find((unit) => unit.id === id);
                  if (!tapped) return;
                  const own = steers.find((steer) => steer.actorId === id);
                  if (active && active.actorId === id) {
                    if ((active.kind === "ward" || active.kind === "toby" || active.kind === "mend") && active.targetId !== id) {
                      retargetAlly(active, id);
                      return;
                    }
                    if (active.kind === "aim" && battle.aims?.[id]) {
                      setAim(id, "auto");
                      return;
                    }
                    if (active.kind === "sleep") {
                      if (battle.potions?.[id]?.aim) {
                        aimSleep(id, "");
                        return;
                      }
                      const cardSteer = steers.find((steer) => steer.actorId === id && steer.kind !== "sleep");
                      if (cardSteer) {
                        setSteerId(steerKey(cardSteer));
                        return;
                      }
                      if (battle.assignments[id]) clearAssign(id);
                      return;
                    }
                    clearAssign(id);
                    return;
                  }
                  if (active && acceptsAlly(active, active.actorId, tapped.alive, id)) {
                    if (own && active.targetId === id) {
                      setSteerId(id);
                      return;
                    }
                    retargetAlly(active, id);
                    return;
                  }
                  if (own) {
                    setSteerId(id);
                    return;
                  }
                  if (battle.assignments[id]) clearAssign(id);
                }
              : undefined
          }
          onEnemy={
            assigning && (active?.kind === "aim" || active?.kind === "sleep" || (active?.kind === "rite" && focusedActor?.classId === "necromancer"))
              ? (id) => {
                  if (!active) return;
                  if (active.kind === "aim") setAim(active.actorId, id);
                  if (active.kind === "sleep") aimSleep(active.actorId, id);
                  if (active.kind === "rite") setRite(active.actorId, id);
                }
              : undefined
          }
          selectFallenEnemies={assigning && active?.kind === "rite" && focusedActor?.classId === "necromancer"}
        />
      </div>
      <DeckPiles
        deck={ascensionDeck?.cards ?? profile.deck}
        deckTitle={ascensionDeck ? "Ascension deck" : undefined}
        draw={battle.draw}
        discard={battle.discard}
        exhausted={battle.exhausted}
        fearOwners={battle.allies.flatMap((unit) => unit.fearCardUid ? [{ uid: unit.fearCardUid, name: unit.name }] : [])}
        hand={battle.hand}
        hideButtons
        openPile={openPile}
        onOpenChange={setOpenPile}
      />

      {battle.phase === "playback" ? (
        <div className="battle-playback-controls mt-1 flex justify-end">
          <GhostButton type="button" onClick={skip}>Resolve round</GhostButton>
        </div>
      ) : null}

      {assigning ? (
        <section className="battle-command-dock" aria-label="Battle commands">
          {modifiers.plays !== undefined || !modifiers.combatConsumables ? (
            <div className="battle-restrictions flex flex-wrap items-center gap-x-4 gap-y-0.5">
              {modifiers.plays !== undefined ? <p className="text-xs text-primary" role="status">{Math.max(0, modifiers.plays - Object.keys(battle.assignments).length)} of {modifiers.plays} card plays remaining</p> : null}
              {!modifiers.combatConsumables ? <p className="text-xs text-muted">Dwindling Supplies · No consumables in combat</p> : null}
            </div>
          ) : null}
          <p className="battle-guidance mt-1 text-xs text-muted">
            {battle.selectedUid
              ? selectedFearOwner
                ? `Face your fear. Only ${selectedFearOwner.name} can play this card to clear the 15% damage and block penalty.`
                : active
                  ? "Tap a fighter to play the selected card, or tap the card again to set it aside."
                  : "Now tap a living fighter."
              : active
                ? `${active.hint}${steers.length > 1 ? " Tap another fighter who is acting to switch." : ""}`
                : "Choose a card, then a fighter. Tap that fighter again to take the card back. Unassigned cards are discarded."}
          </p>
          {focusedPreview && focusedPreview !== "Unassigned" ? (
            <p className="battle-ability-preview text-xs text-primary">{focusedPreview}</p>
          ) : null}
          <ul key={battle.round} className="battle-hand mx-auto mt-1 flex items-end justify-center gap-1.5 overflow-x-auto px-1 pb-1">
            {battle.hand
              .filter((card) => !battle.allies.some((unit) => battle.assignments[unit.id] === card.uid))
              .map((card, index) => {
              const selected = battle.selectedUid === card.uid;
              const owner = card.kind === "fear" ? battle.allies.find((unit) => unit.fearCardUid === card.uid) : undefined;
              return (
                <li key={card.uid} className="ever-deal shrink-0" style={{ animationDelay: `${index * 90}ms` }}>
                  <button
                    type="button"
                    disabled={!isPlayableCard(card.kind)}
                    onClick={() => selectCard(card.uid)}
                    aria-pressed={selected}
                    aria-label={owner ? `Fear for ${owner.name}. Face your fear.` : undefined}
                    className={`block w-[3.6rem] transition-transform duration-200 sm:w-[4.25rem] ${selected ? "-translate-y-2" : ""}`}
                  >
                    <WornCard kind={card.kind} rank={card.rank} selected={selected} curseDamage={card.curseDamage} fan />
                    {owner ? <span className="block truncate text-[10px] text-amber-200">{owner.name}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {modifiers.combatConsumables && (battle.allies.some((ally) => ally.backpack?.some(Boolean)) || (profile.colossusElixirs ?? 0) > 0) ? (
            <div className="battle-supplies mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {battle.allies.map((ally) => {
                const pack = ally.backpack ?? [null, null];
                if (!pack.some(Boolean) || !ally.alive) return null;
                const armed = battle.potions?.[ally.id];
                return (
                  <div key={ally.id} className="flex items-center gap-1.5">
                    <p className="text-xs text-muted">{ally.name}</p>
                    <div className="flex flex-wrap gap-1">
                      {pack.map((item, index) =>
                        item ? (
                          <GhostButton
                            key={index}
                            type="button"
                            disabled={Boolean(ally.stunned)}
                            onClick={() => {
                              const armedThis = armed?.slot === index;
                              if (armedThis && item === "sleep" && active?.kind !== "sleep") {
                                setSteerId(`${ally.id}:sleep`);
                                return;
                              }
                              armPotion(ally.id, index as 0 | 1);
                              if (!armedThis && item === "sleep") setSteerId(`${ally.id}:sleep`);
                            }}
                            className={armed?.slot === index ? "border-primary" : ""}
                            data-battle-pack-button
                          >
                            {potionName(item)}
                          </GhostButton>
                        ) : null,
                      )}
                    </div>
                  </div>
                );
              })}
              {(profile.colossusElixirs ?? 0) > 0 && <details key={battle.round} className="battle-elixirs text-xs">
                <summary className="cursor-pointer py-1 text-primary">{ELIXIR.icon} Colossus Elixir · {(profile.colossusElixirs ?? 0) - (battle.elixirTargets?.length ?? 0)} available</summary>
                <div className="battle-elixir-choices flex flex-wrap items-center gap-1">
                  <span className="text-muted">Choose recipients for this round.</span>
                  {battle.allies.filter(unit => unit.alive && !unit.raisedFromId).map(unit => {
                    const queued = battle.elixirTargets?.includes(unit.id) ?? false;
                    return <GhostButton key={unit.id} type="button" aria-pressed={queued}
                      disabled={!queued && (battle.elixirTargets?.length ?? 0) >= (profile.colossusElixirs ?? 0)}
                      onClick={() => toggleElixir(unit.id)}>{queued ? "✓ " : ""}{unit.name}</GhostButton>;
                  })}
                </div>
              </details>}
            </div>
          ) : null}
          <div className="battle-commit mt-2 border-t border-border bg-bg py-2">
            <PrimaryButton type="button" data-testid="commit" className="w-full whitespace-normal text-center" onClick={commit}>
              {battle.confirmEnd
                ? "You have fighters with cards not assigned to them. Click again to end the turn."
                : "Play the line"}
            </PrimaryButton>
          </div>
        </section>
      ) : null}

      {briefingOpen ? (
        <div className="fixed inset-0 z-30 flex items-end bg-bg/70 px-3 pb-3 sm:px-6" onClick={() => setBriefingOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Fight briefing"
            className="mx-auto max-h-[70vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Briefing</h2>
              <GhostButton type="button" onClick={() => setBriefingOpen(false)}>
                Close
              </GhostButton>
            </div>
            {battle.ascensionLevel ? (
              <div className="mt-2 rounded-lg border border-violet-400/35 p-2">
                <h3 className="font-semibold text-violet-200">Ascension Level {battle.ascensionLevel}</h3>
                <ul className="mt-1 grid gap-1 text-xs text-muted">
                  {ASCENSION_CHALLENGES.slice(0, battle.ascensionLevel).map((challenge) =>
                    <li key={challenge.name}><b>{challenge.name}.</b> {challenge.description}</li>)}
                </ul>
              </div>
            ) : null}
            <ul aria-label="Fighter exceptional odds" className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {battle.allies.filter((unit) => Boolean(unit.classId)).map((unit) => (
                <li key={unit.id}><b className="text-sm">{unit.name}</b><DexterityOdds dexterity={unit.dexterity} /></li>
              ))}
            </ul>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
              <li>Each fighter plays one card. Spot 1 acts first. Melee and Backstab always strike the front enemy. At the start of the round, ranged attacks choose their target using your manual aim or class rule (weakest for Tanks and Melee, strongest for Casters and Healers). That target stays fixed for the round; if it falls, the attack retargets automatically.</li>
              <li>Melee and Grappling cost no mana. Dexterity improves the ordinary damage floor and the chance of a Bonus, Critical, or Legendary result. Mana abilities start at a dependable ordinary result, subject to avoidance, defenses, HP limits and Ascension modifiers.</li>
              <li>Tanks and melee classes shoot the foe with the fewest hit points. Casters and healers shoot the foe with the most. That foe pulses. Tap another foe to aim the shot, a thrown Sleep, or Take Blood. Tap a fighter to aim a healer's Mend or direct their Block. A healer's Block starts on the foremost living fighter; tap any living Hero, including the healer, to move it. Tap the fighter who holds the card again to take it back.</li>
              <li>Ranged attacks spend 50 mana. Mend spends 50. Standing fighters recover MP at the start of each round and HP at the end. Natural recovery grants 1 HP per {FIGHTER_BALANCE.naturalHpDivisor} maximum HP and 1 MP per {FIGHTER_BALANCE.naturalMpDivisor} maximum MP. Focus adds to MP recovery, and Fortitude adds to HP recovery.</li>
              <li>A Cleric or Shaman aims Mend at a living fighter. It heals that fighter now and again at reduced strength at the start of each of the next three turns. The fighter shows Mend-3 while three ticks remain. If that fighter falls, the remaining ticks are lost and do not pass to anyone else. Enfeeble lets a Shaman weaken a chosen foe so its attacks deal 25% less damage for four turns. Root lets any Caster or Healer entangle a foe before enemy attacks; it cannot move or make melee attacks that turn, but it may attack at range. A healer's Block starts on the living fighter nearest the gap, but can be moved to any living Hero, including the healer. Healer Resurrect returns a chosen fallen ally at half health, stunned and sheltered from single-target attacks for that turn. A Necromancer's Resurrect instead sacrifices blood to raise a fallen, non-boss enemy corpse with double that HP; the Necromancer cannot fall below 10% HP. The corpse joins in slot 5, 6, or 7, attacks its former side, cannot call backup, and turns to dust when the fight ends. Grappling, for Warriors and Paladins, is resolved just after recovery and enemy Bum Rushes, before all other Hero attacks.</li>
              <li>Piercing Wind spends 100 mana. It restores 3× underlying mana recovery now and at the start of the next three turns, even when passive recovery is reduced or disabled. While that wind lasts, the Ranger's ranged attacks deal 50% more damage.</li>
              <li>{CARD_INFO["old-toby"].rule}</li>
              <li>Scorching Wave spends 100 mana and can be cast only by a Wizard. The nearest foe takes 110% of a normal ranged attack. Each foe beyond takes 50%.</li>
              <li>Upgradable cards improve at the Village Card Vendor. {CARD_RANK_RULE} In Standard, effective rank is capped by the fighter’s level. Ascension uses the expedition deck’s rank for upgradable cards.</li>
              <li>Taunt spends 50 mana and grants a barrier as Block does. Any barrier that fighter receives that turn, from the Taunt or from a healer, is 10% stronger. Foes who would strike the closest fighter strike the taunting fighter instead. If several taunt, the one nearest the gap is struck. A thrown knife, and any attack that does not seek the closest fighter, ignores it. Block lasts through the turn. Half of the barrier still standing, rounded down, carries to the next turn.</li>
              <li>Each fighter may also use one potion from a two-slot backpack. Heal and Mana Juice restore up to 500, never past the pool. Fortitude adds 10% of max hit points for five turns. Sleep is thrown like a ranged attack, spends 50 mana, and the foe sleeps for two turns.</li>
              <li>A Paladin's block or melee strike mends himself by his Charisma. {CARD_INFO["give-blood"].rule} Take Blood is a ranged attack that spends 100 mana. He regains two hit points for each one the foe loses.</li>
              <li>Bandits must play the attack shown beneath them.</li>
            </ul>
          </div>
        </div>
      ) : null}

      {logOpen ? (
        <div className="fixed inset-0 z-30 flex items-end bg-bg/70 px-3 pb-3 sm:px-6" onClick={() => setLogOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Battle log"
            className="mx-auto max-h-[70vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Battle log</h2>
              <div className="flex items-center gap-2">
                <FightReportButton current={{ level: runNode?.level ?? battle.level, combatRoom: battle.room, kind: runNode?.kind ?? "fight", stats: battle.fightStats, log: battle.log }} faction={faction} />
                <GhostButton type="button" onClick={() => setLogOpen(false)}>Close</GhostButton>
              </div>
            </div>
            <ul className="mt-3 space-y-2 text-sm" aria-live="polite">
              {[...battle.log].reverse().map((line, index) => (
                <li key={`${battle.log.length - index}-${line}`} className={index === 0 ? "text-fg" : "text-muted"}>
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {battle.outcome ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-bg/80 p-4" role="dialog" aria-modal="true" aria-labelledby="battle-outcome-title">
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-y-contain rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm tracking-widest text-primary">
              {battle.eliteBossId ? "ELITE BOSS ENCOUNTER" : battle.outcome.kind === "victory" ? "ROOM CLEAR" : "THROWN BACK"}
            </p>
            <h2 id="battle-outcome-title" className="mt-2 font-display text-3xl">
              {oath ? battle.eliteOutcome === "victory" ? "The Eternal Oath is broken" : battle.eliteOutcome === "abandoned" ? "Challenge abandoned" : "The sepulcher stands" : boss ? battle.eliteOutcome === "victory" ? "Colossus Slayer" : battle.eliteOutcome === "abandoned" ? "Challenge abandoned" : "The Colossus stands" : battle.outcome.kind === "victory" ? runNode ? runNode.kind === "boss" ? "The summit is yours" : `${runNode.kind === "elite" ? "Elite" : "Fight"} room cleared` : ROOM_NAMES[battle.room] : "The gap holds"}
            </h2>
            {battle.eliteBossId ? (
              <div className="mt-3 space-y-2 text-sm">
                {battle.colossusReward && <section className="grid gap-2 rounded-lg border border-amber-300/50 p-3">
                  <h3 className="font-display text-xl">Colossus rewards</h3>
                  <div className="flex items-center gap-2"><ElixirIcon /><p>One {ELIXIR.name} was added to company supplies. More are available at the Village Supplies shop.</p></div>
                  <div className="flex gap-3">
                    {(["stoneguard", "spirit-ward"] as const).map(kind => <div className="w-16" key={kind}><WornCard kind={kind} fan /></div>)}
                  </div>
                  <p>Stoneguard and Spirit Ward are unlocked for purchase at the Village Card Vendor.</p>
                </section>}
                {battle.signatureReward === "bodyguard" && <section className="grid gap-2 rounded-lg border border-sky-300/50 p-3">
                  <p className="text-xs font-bold tracking-wider text-sky-200">NEW CARD UNLOCKED</p>
                  <div className="w-20"><WornCard kind="bodyguard" fan /></div>
                  <p className="font-display text-xl">Bodyguard</p>
                  <p>{BODYGUARD.description}</p>
                  <p>{BODYGUARD.eligibility}</p>
                  <p>{BODYGUARD.mana} MP · {BODYGUARD.rounds} rounds · {BODYGUARD.price} credits</p>
                  <p>Available for purchase at the Village Card Vendor. Your deck is unchanged.</p>
                </section>}
                <p>{battle.eliteOutcome === "victory" ? oath ? "Victory recorded in the Hall of Legends." : "The Ancient Colossus trophy is recorded in the Hall of Legends." : `${battle.enemies.reduce((sum, enemy) => sum + enemy.hp, 0).toLocaleString()} boss HP remaining.`}</p>
                <p>{battle.fightStats.rounds} rounds resolved.</p>
                <GhostButton type="button" onClick={openCodex}>This Encounter</GhostButton>
                <Notice />
              </div>
            ) : battle.outcome.kind === "victory" ? (
              <p className="mt-3 text-muted">
                {battle.outcome.credits} credits
                {battle.outcome.stolen > 0 ? `, ${battle.outcome.stolen} of them lifted by the rogue` : ""}.
                {battle.outcome.tonic ? " A field tonic is added." : ""}{" "}
                {battle.outcome.pilfered > 0
                  ? `Pickpockets took ${battle.outcome.pilfered} credits during the fight. You recover them. `
                  : ""}
                {battle.outcome.prize ? `${battle.outcome.prize} ` : ""}
                {battle.outcome.ascended
                  ? runNode ? "That faction is beaten. The expedition is complete." : "That faction is beaten. Back at camp you can place new class points, visit the quartermaster, and choose the next faction."
                  : runNode ? "The route continues. Choose a connected room from the scout map." : "Order the line again before the next room."}{" "}
                {battle.outcome.xp}
              </p>
            ) : (
              <p className="mt-3 text-muted">
                The party is thrown back to camp at about a third of its strength.
                {battle.outcome.penalty > 0 ? ` ${battle.outcome.penalty} credits scatter in the dark.` : ""}
                {battle.outcome.pilfered > 0 ? ` Pickpockets already took ${battle.outcome.pilfered}.` : ""}
              </p>
            )}
            {battle.outcome.kind === "victory" && battle.outcome.equipmentChoices?.length ? (
              <section className="mt-4 border-t border-border pt-4" aria-label="Fight equipment reward">
                {!battle.outcome.equipmentClaimed ? (
                  <>
                    <h3 className="font-display text-xl">Choose your equipment reward</h3>
                    <div className="mt-3">
                      <GearRewardOptions fighters={profile.fighters} choices={battle.outcome.equipmentChoices} onClaim={claimFightGear} />
                    </div>
                    <GhostButton type="button" className="mt-2 w-full justify-center" onClick={() => claimFightGear(null)}>Reject both · Take 75 credits</GhostButton>
                  </>
                ) : (
                  <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-primary" role="status">
                    {battle.outcome.equipmentChoice === "rejected"
                      ? "You passed on both items. 75 credits were added."
                      : battle.outcome.equipmentEquippedBy
                        ? `${battle.outcome.equipmentEquippedBy} equipped ${gearById(battle.outcome.equipmentChoice)?.name ?? "the reward"}.`
                        : `${gearById(battle.outcome.equipmentChoice)?.name ?? "Equipment"} was added to the stash.`}
                  </p>
                )}
              </section>
            ) : null}
            <PrimaryButton
              type="button"
              className="mt-5 w-full"
              autoFocus={!battle.outcome.equipmentChoices?.length}
              disabled={Boolean(battle.outcome.equipmentChoices?.length && !battle.outcome.equipmentClaimed)}
              onClick={continueAfter}
            >
              {battle.eliteBossId ? "Return to Hall of Legends" : profile.runTree?.ascensionReward
                ? profile.runTree.ascensionReward.kind === "gear" && profile.runTree.ascensionReward.choices.length
                  ? "Choose equipment or take 75 credits"
                  : "Choose reward"
                : profile.runTree ? battle.outcome?.ascended ? "Finish the expedition" : "Return to scout map" : "Return to camp"}
            </PrimaryButton>
          </div>
        </div>
      ) : null}
    </main>
  );
}
