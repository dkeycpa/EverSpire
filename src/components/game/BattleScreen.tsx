import { useEffect, useRef, useState } from "react";
import { aimedFoe, canAim, canWard, cardPreview, foeLine, huntsStrongest, isBarrier, isCaster, isHealer, isTankClass, potionName, ROOM_NAMES } from "@/game/data";
import { useGame, useProfile } from "@/game/store";
import { gearById, gearDescription, gearSlotLabel } from "@/game/items";
import type { BattleState, CardKind } from "@/game/types";
import { Formation, type FormationUnit } from "./Formation";
import type { FigureAction } from "./Figure";
import { DeckPiles } from "./PileDialog";
import { GhostButton, Notice, PrimaryButton, TopBar } from "./ui";
import { WornCard } from "./WornCard";
import { FightReportButton } from "./FightReportButton";

const SHORT_CARD: Record<CardKind, string> = {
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

type SteerKind = "aim" | "ward" | "blood" | "rite" | "toby" | "mend" | "sleep";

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
    if (card && ((card.kind === "ranged" || card.kind === "take-blood") && canAim(ally.classId) || card.kind === "grappling" && isTankClass(ally.classId) || card.kind === "enfeeble" && ally.classId === "shamon" || card.kind === "root" && (isCaster(ally.classId) || isHealer(ally.classId)))) {
      const aim = battle.aims?.[ally.id];
      const fixedTarget = Boolean(aim && aim !== "auto" && aim !== "closest");
      const foe = aimedFoe(ally.classId, battle.enemies, aim);
      const who = foe?.name ?? "no one";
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
          card.kind === "grappling"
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
  if (steer.kind === "blood") return alive && id !== actorId;
  if (steer.kind === "rite") return !alive;
  return false;
}

export function BattleScreen() {
  const battle = useGame((state) => state.battle);
  const profile = useProfile();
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
  const armPotion = useGame((state) => state.armPotion);
  const aimSleep = useGame((state) => state.aimSleep);
  const clearAssign = useGame((state) => state.clearAssign);
  const commit = useGame((state) => state.commit);
  const retreat = useGame((state) => state.retreat);
  const continueAfter = useGame((state) => state.continueAfterBattle);
  const claimFightGear = useGame((state) => state.claimFightGear);
  const faction = useGame((state) => state.faction);
  const runNode = profile?.runTree?.nodes.find((node) => node.id === profile.runTree?.currentNodeId);
  const isSpireBoss = faction === "computer" && (runNode?.kind === "boss" || (!profile?.runTree && battle?.room === 5));
  const [logOpen, setLogOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [steerId, setSteerId] = useState<string | null>(null);
  const [openPile, setOpenPile] = useState<"draw" | "discard" | "deck" | null>(null);
  const [damagePop, setDamagePop] = useState<{ id: number; targetId: string; amount: number; kind: "damage" | "heal" | "block" } | null>(null);
  const damagePopTimer = useRef<number | null>(null);

  useEffect(() => setSteerId(null), [battle?.round]);

  useEffect(() => {
    if (!battle || battle.phase !== "playback" || battle.cursor <= 0) return;
    const event = battle.queue[battle.cursor - 1];
    if (!event || ((event.amount ?? 0) <= 0 && (event.healing ?? 0) <= 0 && (event.absorbed ?? 0) <= 0)) return;
    const sideHeal = (event.healing ?? 0) > 0 && Boolean(event.healTargetId && battle.allies.some((unit) => unit.id === event.healTargetId));
    const healing = (event.kind === "heal" && [...battle.allies, ...battle.enemies].some((unit) => unit.id === event.targetId)) || sideHeal;
    const targetId = sideHeal ? event.healTargetId : event.targetId;
    const blocked = (event.absorbed ?? 0) > 0 && battle.allies.some((unit) => unit.id === targetId);
    const damage = (event.kind === "melee" || event.kind === "magic") && [...battle.enemies, ...battle.allies].some((unit) => unit.id === targetId);
    if (!damage && !healing && !blocked) return;
    const id = battle.cursor;
    setDamagePop({ id, targetId: targetId!, amount: blocked ? event.absorbed! : healing ? sideHeal ? event.healing! : event.amount! : event.amount!, kind: blocked ? "block" : healing ? "heal" : "damage" });
    if (damagePopTimer.current != null) window.clearTimeout(damagePopTimer.current);
    damagePopTimer.current = window.setTimeout(() => {
      setDamagePop((current) => current?.id === id ? null : current);
      damagePopTimer.current = null;
    }, 2100);
  }, [battle?.cursor, battle?.phase]);

  useEffect(() => () => {
    if (damagePopTimer.current != null) window.clearTimeout(damagePopTimer.current);
  }, []);

  useEffect(() => {
    if (!battle || battle.phase !== "playback" || battle.outcome) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      skip();
      return;
    }
    const id = window.setTimeout(() => advance(), 506);
    return () => window.clearTimeout(id);
  }, [battle, advance, skip]);

  if (!battle || !profile) return null;
  const assigning = battle.phase === "assign";
  const playbackEvent = battle.phase === "playback" && battle.cursor > 0 ? battle.queue[battle.cursor - 1] : undefined;
  const sourceUnit = playbackEvent?.sourceId ? [...battle.allies, ...battle.enemies].find((unit) => unit.id === playbackEvent.sourceId) : undefined;
  const sourceText = playbackEvent?.text.toLowerCase() ?? "";
  const avatarAction = playbackEvent?.avatarAction
    ?? (sourceText.includes("grappl") ? "grapple" : sourceText.includes("enfeeble") ? "enfeeble" : sourceText.includes("roots ") ? "root" : sourceText.includes("resurrect") || sourceText.includes("breathes blood") ? "resurrect" : sourceText.includes("give blood") ? "giveBlood" : sourceText.includes("take blood") ? "takeBlood" : sourceText.includes("piercing wind") ? "wind" : sourceText.includes("old toby") ? "oldToby" : sourceText.includes("scorching wave") ? "scorch" : sourceText.includes("backstab") ? "backstab" : sourceText.includes("bleed strike") ? "bleed" : sourceText.includes("pilfer") ? "pilfer" : sourceText.includes("bum rush") ? "rush" : sourceText.includes("dirt bomb") ? "dirtBomb" : sourceText.includes("thrown knife") ? "knife" : sourceText.includes("throw") && sourceUnit?.bandit?.style === "tank" ? "stone" : sourceText.includes("backup") ? "backup" : playbackEvent?.kind === "block" ? "block" : playbackEvent?.kind === "heal" ? "bless" : playbackEvent?.kind === "magic" ? sourceUnit?.bandit || ["ranger", "rogue", "warrior", "paladin"].includes(sourceUnit?.classId ?? "") ? "bow" : "magic" : playbackEvent?.kind === "melee" ? "melee" : undefined);
  const targetAction = playbackEvent?.targetAction
    ?? (playbackEvent?.missed ? undefined : playbackEvent?.kind === "melee" || playbackEvent?.kind === "magic" ? (battle.enemies.find((unit) => unit.id === playbackEvent.targetId)?.alive === false || battle.allies.find((unit) => unit.id === playbackEvent.targetId)?.alive === false ? "fall" : "hit") : undefined);
  const actionCue = playbackEvent && (avatarAction || targetAction) && (playbackEvent.sourceId || playbackEvent.targetId)
    ? { id: battle.cursor, sourceId: playbackEvent.sourceId, targetId: playbackEvent.targetId, sourceAction: avatarAction, targetAction }
    : undefined;
  const motionFor = (id: string) => actionCue
    ? actionCue.sourceId === id && actionCue.sourceAction
      ? { id: actionCue.id, kind: actionCue.sourceAction as FigureAction }
      : actionCue.targetId === id && actionCue.targetAction
        ? { id: actionCue.id, kind: actionCue.targetAction as FigureAction }
        : undefined
    : undefined;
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
    if (!tucked && !badge) return motion ? { ...unit, motion } : unit;
    let estimate: string | undefined;
    if (card?.kind === "block") {
      const barrier = Number(cardPreview(unit, card.kind, card.rank).match(/Barrier\s+(\d+)/)?.[1] ?? 0);
      estimate = `${barrier}`;
    } else if (card && ["melee", "backstab", "ranged", "take-blood", "scorching-wave"].includes(card.kind)) {
      const preview = cardPreview(unit, card.kind, card.rank);
      const pattern = card.kind === "melee" || card.kind === "backstab"
        ? /(?:Melee|Backstab)\s+\d+(?:–\d+)?/
        : card.kind === "ranged" ? /(?:Range|Ranged)\s+\d+/ : card.kind === "take-blood" ? /Take\s+\d+/ : /Wave\s+\d+/;
      const match = preview.match(pattern)?.[0];
      const numbers = match?.match(/\d+/g)?.map(Number);
      const upper = numbers?.at(-1);
      if (upper != null) estimate = `${card.kind === "scorching-wave" ? numbers?.[0] ?? upper : upper}`;
    }
    return { ...unit, badge, tucked, estimate, motion };
  });
  const steers = assigning ? collectSteers(battle) : [];
  const active =
    steerId
      ? steers.find((steer) => steerKey(steer) === steerId) ?? steers.find((steer) => steer.actorId === steerId)
      : steers[0];
  const focusedActorId = active?.actorId ?? (steerId ? steerId.split(":", 1)[0] : undefined);
  const focusedActor = battle.allies.find((unit) => unit.id === focusedActorId);
  const focusedCard = battle.hand.find((entry) => entry.uid === battle.assignments[focusedActorId ?? ""]);
  const blockTarget = assigning && !battle.selectedUid && focusedActor && focusedCard?.kind === "block"
    ? canWard(focusedActor.classId)
      ? battle.allies.find((unit) => unit.id === battle.wards?.[focusedActor.id] && unit.alive)
        ?? [...battle.allies].filter((unit) => unit.alive).sort((a, b) => a.slot - b.slot)[0]
      : focusedActor
    : undefined;
  const targetId = active?.targetId ?? blockTarget?.id;

  function retargetAlly(steer: Steer, id: string) {
    if (steer.kind === "ward") setWard(steer.actorId, id);
    if (steer.kind === "blood") setGift(steer.actorId, id);
    if (steer.kind === "rite") setRite(steer.actorId, id);
    if (steer.kind === "toby") setToby(steer.actorId, id);
    if (steer.kind === "mend") setMend(steer.actorId, id);
  }

  return (
    <main className="battle-screen flex h-[100dvh] w-full flex-col overflow-hidden px-3 py-2 sm:px-5">
      <TopBar
        onBack={assigning ? retreat : undefined}
        backLabel="Retreat"
        menu={[
          { id: "briefing", label: "Briefing", onClick: () => setBriefingOpen(true) },
          { id: "log", label: "Battle log", onClick: () => setLogOpen(true) },
        ]}
      />
      <div className="battle-heading mt-1 flex flex-wrap items-end justify-between gap-1">
        <div>
          <h1 className="font-display text-xl sm:text-2xl">
            {runNode ? `Room Level ${runNode.level} · ${runNode.kind === "boss" ? "Boss" : runNode.kind === "elite" ? "Elite" : "Fight"}` : `Level ${battle.level}, Room ${battle.room}`}
          </h1>
          <p className="text-xs text-muted">
            {runNode ? `${runNode.kind === "boss" ? "The summit stands before you" : runNode.kind === "elite" ? "An elite band blocks the route" : "A fight on the trail"} · ${foeLine(faction, battle.level, battle.room, isSpireBoss)} · Round ${battle.round}` : `${ROOM_NAMES[battle.room]} · ${foeLine(faction, battle.level, battle.room, isSpireBoss)} · Round ${battle.round}`}
          </p>
        </div>
      </div>
      <div className="battle-notice"><Notice /></div>
      <div className="battle-formation mt-1 flex min-h-0 flex-1 items-center">
        <Formation
          allies={allies.map((unit) =>
            damagePop?.targetId === unit.id ? { ...unit, damagePop: { id: damagePop.id, amount: damagePop.amount, kind: damagePop.kind } } : unit,
          )}
          enemies={battle.enemies.filter((unit) => !battle.allies.some((ally) => ally.raisedFromId === unit.id)).map((unit) => {
            const withPop = damagePop?.targetId === unit.id ? { ...unit, damagePop: { id: damagePop.id, amount: damagePop.amount, kind: damagePop.kind } } : unit;
            const motion = motionFor(unit.id);
            return motion ? { ...withPop, motion } : withPop;
          })}
          flashId={battle.flashId}
          round={battle.round}
          selectedId={assigning ? focusedActorId : null}
          markedId={assigning ? targetId : null}
          scene={faction === "computer" ? "spire" : faction === "goblin" ? "goblin" : faction === "undead" ? battle?.room === 10 ? "undead-boss" : battle?.room <= 2 ? "undead-exterior" : "undead-halls" : "camp"}
          drawCount={battle.draw?.length ?? 0}
          discardCount={battle.discard?.length ?? 0}
          onDraw={() => setOpenPile("draw")}
          onDiscard={() => setOpenPile("discard")}
          onAlly={
            assigning
              ? (id) => {
                  if (battle.selectedUid) {
                    assignTo(id);
                    setSteerId(id);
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
        deck={profile.deck}
        draw={battle.draw}
        discard={battle.discard}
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
          <p className="battle-guidance mt-1 text-xs text-muted">
            {battle.selectedUid
              ? active
                ? `${active.hint} The next card remains selected; tap it to set it aside before choosing an ally target.`
                : "Now tap a living fighter."
              : active
                ? `${active.hint}${steers.length > 1 ? " Tap another fighter who is acting to switch." : ""}`
                : "Choose a card, then a fighter. Tap that fighter again to take the card back. Unassigned cards are discarded."}
          </p>
          <ul key={battle.round} className="battle-hand mx-auto mt-1 flex items-end justify-center gap-1.5 overflow-x-auto px-1 pb-1">
            {battle.hand
              .filter((card) => !battle.allies.some((unit) => battle.assignments[unit.id] === card.uid))
              .map((card, index) => {
              const selected = battle.selectedUid === card.uid;
              return (
                <li key={card.uid} className="ever-deal shrink-0" style={{ animationDelay: `${index * 90}ms` }}>
                  <button
                    type="button"
                    onClick={() => selectCard(card.uid)}
                    aria-pressed={selected}
                    className={`block w-[3.6rem] transition-transform duration-200 sm:w-[4.25rem] ${selected ? "-translate-y-2" : ""}`}
                  >
                    <WornCard kind={card.kind} rank={card.rank} selected={selected} fan />
                  </button>
                </li>
              );
            })}
          </ul>
          {battle.allies.some((ally) => ally.backpack?.some(Boolean)) ? (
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
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
              <li>Each fighter plays one card. Spot 1 acts first. Melee and Backstab always strike the front enemy. At the start of the round, ranged attacks choose their target using your manual aim or class rule (weakest for Tanks and Melee, strongest for Casters and Healers). That target stays fixed for the round; if it falls, the attack retargets automatically.</li>
              <li>A melee swing starts from Strength. Dexterity ÷ Strength rolls the damage. Equal values land from 80% to 100%. Higher Dexterity raises the top, and the low climbs toward the starting hit. The battle log shows the swing and its range.</li>
              <li>Tanks and melee classes shoot the foe with the fewest hit points. Casters and healers shoot the foe with the most. That foe pulses. Tap another foe to aim the shot, a thrown Sleep, or Take Blood. Tap a fighter to aim a healer's Mend or direct their Block. A healer's Block starts on the foremost living fighter; tap any living Hero, including the healer, to move it. Tap the fighter who holds the card again to take it back.</li>
              <li>Ranged attacks spend 50 mana. Mend spends 50. At the start of each round, before anyone acts, each standing fighter regains mana equal to their Focus.</li>
              <li>A Cleric or Shaman aims Mend at a living fighter. It heals that fighter now, and again at the start of the next three turns. The fighter shows Mend-3 while three ticks remain. If that fighter falls, the remaining ticks are lost and do not pass to anyone else. Enfeeble lets a Shaman weaken a chosen foe so its attacks deal 25% less damage for four turns. Root lets any Caster or Healer entangle a foe before enemy attacks; it cannot move or make melee attacks that turn, but it may attack at range. A healer's Block starts on the living fighter nearest the gap, but can be moved to any living Hero, including the healer. Healer Resurrect returns a chosen fallen ally at half health, stunned and sheltered from single-target attacks for that turn. A Necromancer's Resurrect instead sacrifices blood to raise a fallen, non-boss enemy corpse with double that HP; the Necromancer cannot fall below 10% HP. The corpse joins in slot 5, 6, or 7, attacks its former side, cannot call backup, and turns to dust when the fight ends. Grappling, for Warriors and Paladins, is resolved just after recovery and enemy Bum Rushes, before all other Hero attacks.</li>
              <li>Piercing Wind spends 100 mana. It restores 300% of a normal mana tick now, and again at the start of the next three turns. While that wind lasts, the Ranger's ranged attacks deal 50% more damage.</li>
              <li>Old Toby spends 100 mana. It restores mana from Wisdom, as Mend restores health from Charisma. Anyone may take it. A Wizard or Necromancer may give it to an ally, and a caster's gift returns at the start of the next three turns.</li>
              <li>Scorching Wave spends 100 mana and can be cast only by a Wizard. The nearest foe takes 110% of a normal ranged attack. Each foe beyond takes 50%.</li>
              <li>A card can be upgraded at the quartermaster at any time. Each rank adds 50% to its effect and 25% to its mana cost. A fighter only receives the lower of their own level and the card's level.</li>
              <li>Taunt spends 50 mana and grants a barrier as Block does. Any barrier that fighter receives that turn, from the Taunt or from a healer, is 10% stronger. Foes who would strike the closest fighter strike the taunting fighter instead. If several taunt, the one nearest the gap is struck. A thrown knife, and any attack that does not seek the closest fighter, ignores it. Block lasts through the turn. Half of the barrier still standing, rounded down, carries to the next turn.</li>
              <li>Each fighter may also use one potion from a two-slot backpack. Heal and Mana Juice restore up to 500, never past the pool. Fortitude adds 10% of max hit points for five turns. Sleep is thrown like a ranged attack, spends 50 mana, and the foe sleeps for two turns.</li>
              <li>A Paladin's block or melee strike mends himself by his Charisma. A Necromancer does not knit an ally with range damage. Give Blood spends 20% of the Necromancer's current hit points, and the chosen ally receives twice that. Take Blood is a ranged attack that spends 100 mana. He regains two hit points for each one the foe loses.</li>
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
        <div className="fixed inset-0 z-40 grid place-items-center bg-bg/80 px-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm tracking-widest text-primary">
              {battle.outcome.kind === "victory" ? "ROOM CLEAR" : "THROWN BACK"}
            </p>
            <h2 className="mt-2 font-display text-3xl">
              {battle.outcome.kind === "victory" ? runNode ? runNode.kind === "boss" ? "The summit is yours" : `${runNode.kind === "elite" ? "Elite" : "Fight"} room cleared` : ROOM_NAMES[battle.room] : "The gap holds"}
            </h2>
            {battle.outcome.kind === "victory" ? (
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
                    <p className="mt-1 text-sm text-muted">Take one piece for the stash, or pass on both for 75 credits.</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {battle.outcome.equipmentChoices.map((itemId, index) => {
                        const item = gearById(itemId);
                        if (!item) return null;
                        return (
                          <button
                            key={`${itemId}-${index}`}
                            type="button"
                            autoFocus={index === 0}
                            className="flex min-h-24 flex-col items-start justify-center rounded-xl border border-primary/35 bg-black/20 p-3 text-left transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary"
                            onClick={() => claimFightGear(itemId)}
                            aria-label={`Take ${item.name}, ${gearSlotLabel(item)}, ${gearDescription(item)}`}
                          >
                            <span className="text-[10px] font-bold uppercase tracking-[.15em] text-primary">{item.rarity} · {gearSlotLabel(item)}</span>
                            <strong className="mt-1 font-display text-lg">{item.name}</strong>
                            <span className="mt-1 text-xs text-muted">{gearDescription(item) || "A useful piece of equipment"}</span>
                          </button>
                        );
                      })}
                    </div>
                    <GhostButton type="button" className="mt-2 w-full justify-center" onClick={() => claimFightGear(null)}>Reject both · Take 75 credits</GhostButton>
                  </>
                ) : (
                  <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-primary" role="status">
                    {battle.outcome.equipmentChoice === "rejected"
                      ? "You passed on both items. 75 credits were added."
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
              {profile?.runTree ? battle.outcome?.ascended ? "Finish the expedition" : "Return to scout map" : "Return to camp"}
            </PrimaryButton>
          </div>
        </div>
      ) : null}
    </main>
  );
}
