import { activeProtections, applyProtection, ELIXIR, isSupportCard, PROTECTIONS, protectionMitigation, SUPPORT_CARDS } from "./sustainedSupport";
import { damageAfterResistance, rangedDamageType, type DamageType } from "./damageTypes";
import { activeBodyguard, BODYGUARD, canGuard, establishGuard, type AttackDelivery } from "./bodyguard";
import { OATH, oathAttack, oathDefense, oathPhase, oathPower } from "./eternalOath";
import { cardActions, flushMeasurements, measure, measurements, observeSnapshot } from "./combatMeasurements";
import { exceptionalChance } from "./combatOutcomes";
import { eliteAction, eliteAttackPower, elitePhase } from "./eliteBoss";
import { ailmentDamage, enemyResult, trackAilment } from "./enemyLedger";
import { resolvedCombatOutcome, rollCombatOutcome, type OrdinaryVariation } from "./combatOutcomes";
import { passiveRelicRecovery } from "./relics";
import { countAgonyAttack, type AgonyState } from "./ascensionAgony";
import { ascensionModifiers, scaleCombatValue, type AscensionModifiers } from "./ascensionModifiers";
import { isPlayableCard, CARD_INFO, cardUsableBy, cardDamagePower, cardBarrierPower, bloodTransferPotential, bloodHealingPotential, tauntBarrierBonus, directMendPower, recurringMendPower, canWard, cardRank, castsWithRanged, effectFactor, combatCardRank, cardRankForKind, FACTION_LEVEL, fearAdjusted, huntsStrongest, huntsWeakest, isCaster, isHealer, isTankClass, MANA_COST, POTION_RESTORE, oldTobyRecovery, scaledMana, underlyingRecovery, windManaRestoration, WIND_DAMAGE_BONUS, WIND_FOLLOWUP_TURNS } from "./data";
import { banditAttackDeck, randomRankAndFile } from "./bandits";
import { boostGoblinAction, goblinShotgunDamage, GOBLIN_BURN_DAMAGE, GOBLIN_CAPTAIN_BACKUP_CHANCE, GOBLIN_INFECTION_DAMAGE, GOBLIN_INVOKE_INFECTION_CHANCE, GOBLIN_NON_TANK_CHANCE, GOBLIN_SACRIFICE_HEAL, GOBLIN_SMOKE_MISS_CHANCE, GOBLIN_SPECIAL_CHANCE, randomGoblinRank } from "./goblins";
import type { BanditPlay, Backpack, CardInst, CardPlay, ClassId, Combatant, CombatEvent, CombatUpdate, GoblinId, GoblinMark, MendEcho, PotionId, TobyEcho, UndeadId, WindEcho } from "./types";

export function shuffle<T>(list: T[]): T[] {
  const next = [...list];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = next[index]!;
    next[index] = next[swap]!;
    next[swap] = current;
  }
  return next;
}

export function drawCards(
  draw: CardInst[],
  discard: CardInst[],
  count: number,
): { draw: CardInst[]; discard: CardInst[]; drawn: CardInst[]; reshuffled: boolean } {
  const pile = [...draw];
  let bin = [...discard];
  const drawn: CardInst[] = [];
  let reshuffled = false;
  while (drawn.length < count) {
    if (pile.length === 0) {
      if (bin.length === 0) break;
      pile.push(...shuffle(bin));
      bin = [];
      reshuffled = true;
    }
    const card = pile.pop();
    if (!card) break;
    drawn.push(card);
  }
  return { draw: pile, discard: bin, drawn, reshuffled };
}

function living(list: Combatant[]): Combatant[] {
  return list.filter((unit) => unit.alive).sort((a, b) => a.slot - b.slot);
}

function cloneCombatant(unit: Combatant): Combatant {
  return {
    ...unit,
    mendEchoes: unit.mendEchoes?.map((echo) => ({ ...echo })),
    windEchoes: unit.windEchoes?.map((echo) => ({ ...echo })),
    tobyEchoes: unit.tobyEchoes?.map((echo) => ({ ...echo })),
    fortitudes: unit.fortitudes?.map((echo) => ({ ...echo })),
    backpack: [unit.backpack?.[0] ?? null, unit.backpack?.[1] ?? null],
    bandit: unit.bandit ? { ...unit.bandit } : undefined,
    banditDraw: unit.banditDraw ? [...unit.banditDraw] : undefined,
    banditDiscard: unit.banditDiscard ? [...unit.banditDiscard] : undefined,
    goblin: unit.goblin ? { ...unit.goblin, waves: unit.goblin.waves?.map((wave) => ({ ...wave })) } : undefined,
    undead: unit.undead ? { ...unit.undead } : undefined,
  };
}

function isBossCorpse(unit: Combatant): boolean {
  return unit.ai === "boss" || unit.bandit?.tier === "boss" || unit.goblin?.tier === "boss" || unit.undead?.tier === "boss";
}

function attackMissesInSmoke(actor: Combatant, target: Combatant, label: string, events: CombatEvent[]): boolean {
  const smokeApplies = actor.side === "ally" || Boolean(target.raisedFromId);
  if (!smokeApplies || !target.goblin?.smokeTurns || Math.random() >= GOBLIN_SMOKE_MISS_CHANCE) return false;
  events.push({ kind: "info", text: `${actor.name}'s ${label} misses in ${target.name}'s smoke screen.`, sourceId: actor.id, targetId: target.id, missed: true, enemyResults: enemyResult(actor, label), updates: [snap(target), snap(actor)] });
  return true;
}

// A round owns its cloned combatants. The lookup is ephemeral; only Guard itself is saved.
const guardBoard = new WeakMap<Combatant, { units: Combatant[]; round: number }>();

function directRecipient(intended: Combatant, delivery: AttackDelivery, power: number) {
  const board = guardBoard.get(intended);
  const protector = board && delivery === "direct" && power > 0 ? activeBodyguard(intended, board.units, board.round) : undefined;
  const target = protector ?? intended;
  const openingBarrier = target.barrier;
  const openingHp = target.hp;
  const guardedArea = delivery === "area" && intended.oathRole === "lich" && board && activeBodyguard(intended, board.units, board.round);
  return {
    target,
    annotate(event: CombatEvent | undefined, attempted: number, afterResistance = attempted) {
      if (!event) return;
      if (!protector) {
        if (guardedArea)
          event.guardAreaDamage = event.amount ?? 0;
        return;
      }
      const armored = damageAfterArmor(afterResistance, target.armor);
      event.guardRedirect = { intended: intended.name, recipient: target.name, intendedId: intended.id, protectorId: target.id,
        potential: attempted, actual: openingHp - target.hp, armor: afterResistance - armored, barrier: Math.min(openingBarrier, armored) };
      event.oathCue = "intercept";
      event.text = `INTERCEPTED · ${event.text}`;
    },
  };
}

function removeProtections(unit: Combatant, round: number) {
  for (const effect of unit.protections ?? []) {
    measure(unit, { key: "protectionLost", amount: Math.max(0, effect.throughRound - round),
      source: effect.sourceId, protectionKind: effect.kind });
  }
  delete unit.protections;
}

function clearGuardOnDeath(unit: Combatant) {
  if (unit.alive) return;
  delete unit.guard;
  if (unit.protections?.length) removeProtections(unit, guardBoard.get(unit)?.round ?? 1);
  for (const other of guardBoard.get(unit)?.units ?? []) {
    if (other.guard?.protectorId === unit.id) delete other.guard;
    if (other.oathMarkedId === unit.id) other.oathMarkedId = null;
  }
}

function snap(unit: Combatant): CombatUpdate {
  clearGuardOnDeath(unit);
  return observeSnapshot(unit, {
    id: unit.id,
    protections: unit.protections ?? [],
    oathActions: unit.oathActions,
    oathSurvivorActions: unit.oathSurvivorActions, oathWardStart: unit.oathWardStart, oathMarkedId: unit.oathMarkedId,
    ...(guardBoard.has(unit) ? { guard: unit.guard ?? null } : {}),
    oathInvoked: unit.oathInvoked,
    hp: unit.hp,
    barrier: unit.barrier,
    mana: unit.mana,
    alive: unit.alive,
    justGuarded: unit.justGuarded,
    slot: unit.slot,
    stunned: Boolean(unit.stunned),
    sheltered: Boolean(unit.sheltered),
    bleed: unit.bleed ?? 0,
    bleedTurns: unit.bleedTurns ?? 0,
    windEchoes: (unit.windEchoes ?? []).map((echo) => ({ ...echo })),
    tobyEchoes: (unit.tobyEchoes ?? []).map((echo) => ({ ...echo })),
    mendEchoes: (unit.mendEchoes ?? []).map((echo) => ({ ...echo })),
    maxHp: unit.maxHp,
    asleep: unit.asleep ?? 0,
    weakenedTurns: unit.weakenedTurns ?? 0,
    fearCardUid: unit.fearCardUid,
    rooted: Boolean(unit.rooted),
    fortitudes: (unit.fortitudes ?? []).map((echo) => ({ ...echo })),
    banditDraw: [...(unit.banditDraw ?? [])],
    banditDiscard: [...(unit.banditDiscard ?? [])],
    goblin: unit.goblin ? { ...unit.goblin, waves: unit.goblin.waves?.map((wave) => ({ ...wave })) } : undefined,
    undead: unit.undead ? { ...unit.undead } : undefined,
    infection: unit.infection ?? 0,
    rot: unit.rot ?? 0,
    burnTurns: unit.burnTurns ?? 0,
    tangled: Boolean(unit.tangled),
  });
}

export function weakenedPower(actor: Combatant, power: number): number {
  return actor.side === "enemy" && (actor.weakenedTurns ?? 0) > 0 ? Math.round(power * 0.75) : power;
}

export function damageAfterArmor(amount: number, armor = 0): number {
  const incoming = Math.max(0, Math.round(amount));
  return incoming - Math.min(Math.max(0, armor), Math.floor(incoming / 2));
}

function resistedPower(target: Combatant, amount: number, type?: DamageType) {
  const defense = oathDefense(target, guardBoard.get(target)?.round ?? 1);
  return damageAfterResistance(amount, type, target.resistances, defense?.resistances);
}

function applyDamage(target: Combatant, amount: number, bypassArmor = false, type?: DamageType) {
  const attempted = Math.max(0, Math.round(amount));
  const base = resistedPower(target, amount, type);
  const support = protectionMitigation(target, guardBoard.get(target)?.round ?? 1, base, type);
  const incoming = Math.max(0, Math.round(support.damage));
  const armoredDamage = damageAfterArmor(incoming, bypassArmor ? 0 : target.armor);
  const barrierAbsorbed = Math.min(target.barrier, armoredDamage);
  target.barrier -= barrierAbsorbed;
  const remaining = armoredDamage - barrierAbsorbed;
  const absorbed = incoming - remaining;
  const dealt = Math.min(target.hp, remaining);
  measure(target, { key: "damage", amount: dealt, potential: attempted, damageType: type, resisted: attempted - incoming, afterResistance: incoming, protection: support.prevention, defenseState: oathDefense(target, guardBoard.get(target)?.round ?? 1)?.name, armor: incoming - armoredDamage, barrier: barrierAbsorbed, overkill: remaining - dealt });
  target.hp -= dealt;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    clearGuardOnDeath(target);
    target.barrier = 0;
    target.mendEchoes = [];
    target.windEchoes = [];
    target.tobyEchoes = [];
  }
  return { dealt, absorbed, afterResistance: incoming };
}

/** Resolve enemy power with the existing debuff calculation and capture its reduction. */
function applyEnemyDamage(source: Combatant, target: Combatant, power: number, type?: DamageType) {
  const adjusted = weakenedPower(source, power);
  if (adjusted < power) measure(target, { key: "damage", amount: 0, debuff: power - adjusted });
  return applyDamage(target, adjusted, false, type);
}

export function resolveDrawnAgony(alliesIn: Combatant[], cards: CardInst[], random = Math.random, round = 1) {
  const allies = alliesIn.map(cloneCombatant);
  for (const unit of allies) guardBoard.set(unit, { units: allies, round });
  const events: CombatEvent[] = [];
  for (const card of cards) {
    if (card.kind !== "curse-of-agony") continue;
    const fighters = living(allies).filter((unit) => !unit.raisedFromId);
    const target = fighters[Math.floor(random() * fighters.length)];
    if (!target) break;
    events.push({ kind: "info", targetId: target.id, text: `Curse of Agony targets ${target.name}.`, agony: { kind: "target", card }, updates: [] });
    const result = applyDamage(target, card.curseDamage ?? 0, true);
    events.push({
      kind: "magic", targetId: target.id, amount: result.dealt, absorbed: result.absorbed,
      targetAction: target.alive ? result.dealt ? "hit" : "block" : "fall",
      text: `Curse of Agony strikes ${target.name} for ${result.dealt} HP${result.absorbed ? ` (${result.absorbed} blocked)` : ""}.`,
      enemyResults: card.enemyOrigin ? [{ ...card.enemyOrigin, damage: result.dealt }] : undefined,
      agony: { kind: "impact", card }, updates: [snap(target)],
    });
  }
  return { allies, events };
}

function weakest(list: Combatant[]): Combatant | undefined {
  const pool = living(list);
  pool.sort((a, b) => a.hp - b.hp || a.slot - b.slot);
  return pool[0];
}

function strongest(list: Combatant[]): Combatant | undefined {
  const pool = living(list);
  pool.sort((a, b) => b.hp - a.hp || a.slot - b.slot);
  return pool[0];
}

function mostWounded(list: Combatant[]): Combatant | undefined {
  const pool = living(list);
  pool.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.slot - b.slot);
  return pool[0];
}

function pickFoe(enemies: Combatant[]): Combatant | undefined {
  return living(enemies)[0];
}

function chosenFoe(enemies: Combatant[], aim: string | undefined): Combatant | undefined {
  const selectedId = aim && aim !== "auto" && aim !== "closest" ? aim : undefined;
  return (selectedId ? living(enemies).find((unit) => unit.id === selectedId) : undefined) ?? pickFoe(enemies);
}

function exposed(allies: Combatant[]): Combatant[] {
  return living(allies).filter((unit) => !unit.sheltered);
}

function closestFighter(allies: Combatant[], taunters: ReadonlySet<string>): Combatant | undefined {
  const pool = exposed(allies);
  const marked = pool.filter((unit) => taunters.has(unit.id));
  return marked[0] ?? pool[0];
}

function rangedAim(
  actor: Combatant,
  enemies: Combatant[],
  aim: string | undefined,
): { target: Combatant | undefined; label: string } {
  const nearest = living(enemies)[0];
  if (!nearest) return { target: undefined, label: "ranged" };
  const automatic = (): Combatant | undefined =>
    huntsWeakest(actor.classId) ? weakest(enemies) : huntsStrongest(actor.classId) ? strongest(enemies) : nearest;
  const chosen = !aim || aim === "auto" ? "auto" : aim;
  if (chosen === "auto") {
    const target = automatic();
    if (!target) return { target: undefined, label: "ranged" };
    const word = huntsWeakest(actor.classId) ? "weakest" : huntsStrongest(actor.classId) ? "strongest" : "";
    return { target, label: word && target.id !== nearest.id ? `ranged, ${word}` : "ranged" };
  }
  if (chosen === "closest") return { target: nearest, label: "ranged, closest" };
  const picked = living(enemies).find((unit) => unit.id === chosen);
  if (!picked) {
    const target = automatic();
    return { target, label: target ? `ranged, ${target.name}` : "ranged" };
  }
  return { target: picked, label: `ranged, ${picked.name}` };
}

function pushStrike(
  events: CombatEvent[],
  actor: Combatant,
  intended: Combatant,
  kind: "melee" | "magic",
  power: number,
  label: string,
  variation?: "melee" | "fixed",
  delivery: AttackDelivery = "direct",
  routed = directRecipient(intended, delivery, power),
  damageType: DamageType = kind === "magic" ? "arcane" : "physical",
): number {
  const { target } = routed;
  if (attackMissesInSmoke(actor, target, label, events)) {
    routed.annotate(events.at(-1), 0);
    return 0;
  }
  if (power <= 0) {
    events.push({
      kind: "info",
      text:
        kind === "melee"
          ? label.startsWith("ranged")
            ? `${actor.name} looses a shot, but Strength grants no ranged damage.`
            : `${actor.name} swings, but Strength grants no melee damage.`
          : `${actor.name} looses a shot, but Wisdom grants no range damage.`,
      sourceId: actor.id,
      targetId: target.id,
      updates: [],
    });
    return 0;
  }
  // A card's ordinary behavior belongs to the ability, independent of its effective mana cost.
  const roll = variation && actor.side === "ally" && !actor.raisedFromId
    ? rollCombatOutcome(power, actor.melee, actor.dexterity, variation) : undefined;
  const adjusted = (amount: number) => fearAdjusted(actor, weakenedPower(actor, amount));
  const total = adjusted(roll?.total ?? power);
  if (actor.side === "enemy" && (roll?.total ?? power) > total) {
    measure(target, { key: "damage", amount: 0, debuff: (roll?.total ?? power) - total });
  }
  const openingBarrier = target.barrier;
  const openingHp = target.hp;
  const result = applyDamage(target, total, false, damageType);
  let ordinaryHp = 0;
  if (roll) {
    ordinaryHp = Math.min(openingHp, Math.max(0, damageAfterArmor(protectionMitigation(target, guardBoard.get(target)?.round ?? 1, resistedPower(target, adjusted(roll.ordinary), damageType), damageType).damage, target.armor) - openingBarrier));
    measure(target, { key: "roll", amount: result.dealt, source: actor.id, tier: roll.tier,
      chance: exceptionalChance(actor.dexterity), extra: result.dealt - ordinaryHp });
  }
  const damageOutcome = roll ? resolvedCombatOutcome(roll.tier, adjusted(roll.ordinary), total, result.dealt,
    result.absorbed + Math.round(total) - result.afterResistance) : undefined;
  if (damageOutcome && result.afterResistance !== Math.round(total)) {
    damageOutcome.ordinary = ordinaryHp;
    damageOutcome.additional = result.dealt - ordinaryHp;
  }
  const normalizedLabel = label.toLowerCase();
  const avatarAction = actor.goblin
    ? normalizedLabel.includes("backstab") ? "backstab" : normalizedLabel.includes("fireball") ? "goblinFire" : kind === "magic" ? "magic" : "melee"
    : actor.side === "enemy" && !actor.bandit
      ? kind === "magic" ? "magic" : "melee"
      : normalizedLabel.includes("grappl") ? "grapple"
    : normalizedLabel.includes("backstab") ? "backstab"
    : normalizedLabel.includes("scorching wave") ? "scorch"
    : normalizedLabel.includes("take blood") ? "takeBlood"
    : normalizedLabel.includes("piercing wind") ? "bow"
    : normalizedLabel.includes("ranged") ? (kind === "magic" ? "magic" : "bow")
    : kind === "magic" ? "magic" : "melee";
  const parts = [`${actor.name} hits ${target.name} (${label}) for ${result.dealt}`];
  if (result.absorbed > 0) parts.push(`— ${result.absorbed} caught on a barrier`);
  let stolen = 0;
  if (actor.classId === "rogue" && result.dealt > 0) {
    stolen = Math.round(actor.blockPower * 0.2);
    if (stolen > 0) parts.push(`— lifts ${stolen} credits`);
  }
  if (!target.alive) parts.push(`— ${target.name} falls`);
  events.push({
    kind,
    avatarAction,
    targetAction: result.absorbed > 0 && result.dealt === 0 ? "block" : target.alive ? "hit" : "fall",
    attackSound: kind === "magic" ? "spell" : label.startsWith("ranged") ? "arrow" : "metal",
    text: `${parts.join(" ")}.`,
    sourceId: actor.id,
    targetId: target.id,
    amount: result.dealt,
    absorbed: result.absorbed,
    damageOutcome,
    enemyResults: enemyResult(actor, label, { damage: result.dealt }),
    stolen,
    updates: actor.id === target.id ? [snap(actor)] : [snap(target), snap(actor)],
  });
  routed.annotate(events.at(-1), Math.max(0, Math.round(total)), result.afterResistance);
  return stolen;
}

function noteMana(events: CombatEvent[], cost: number) {
  const last = events[events.length - 1];
  if (!last || last.kind === "info") return;
  last.text = last.text.replace(/\.$/, ` — spends ${cost} mana.`);
}

function payMana(actor: Combatant, cost: number, events: CombatEvent[], what: string): boolean {
  if (cost <= 0) return true;
  if (actor.mana < cost) {
    events.push({
      kind: "info",
      text: "Not enough mana.",
      sourceId: actor.id,
      updates: [snap(actor)],
    });
    return false;
  }
  measure(actor, { key: "spent", amount: cost });
  actor.mana -= cost;
  return true;
}

function graft(actor: Combatant, allies: Combatant[], events: CombatEvent[], healing: number) {
  if (actor.classId !== "necromancer" || actor.healPower <= 0) return;
  const last = events[events.length - 1];
  if (!last || last.kind !== "magic" || !last.amount) return;
  const target = mostWounded(allies);
  if (!target) return;
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + scaleCombatValue(actor.healPower, healing));
  const gained = target.hp - before;
  if (gained <= 0) return;
  measure(target, { key: "heal", amount: gained, potential: scaleCombatValue(actor.healPower, healing), source: actor.id });
  events.push({
    kind: "heal",
    text: `${actor.name} pulls the wound back. ${target.name} regains ${gained}.`,
    sourceId: actor.id,
    targetId: target.id,
    amount: gained,
    updates: [snap(target)],
  });
}

function thickenTaunts(
  allies: Combatant[],
  taunters: ReadonlySet<string>,
  gains: { id: string; amount: number }[],
  events: CombatEvent[],
) {
  for (const id of taunters) {
    const actor = allies.find((unit) => unit.id === id && unit.alive);
    if (!actor) continue;
    const bonus = gains.filter((gain) => gain.id === id).reduce((sum, gain) => sum + tauntBarrierBonus(gain.amount), 0);
    if (bonus <= 0) continue;
    actor.barrier += bonus;
    events.push({
      kind: "block",
      avatarAction: "block",
      targetAction: "block",
      text: `${actor.name}'s taunt adds 10% to the barrier received this turn. +${bonus}, ${actor.barrier} in all.`,
      sourceId: actor.id,
      amount: bonus,
      updates: [snap(actor)],
    });
  }
}

function resolveAlly(
  actor: Combatant,
  card: CardInst,
  allies: Combatant[],
  enemies: Combatant[],
  events: CombatEvent[],
  wards: Record<string, string>,
  aims: Record<string, string>,
  gifts: Record<string, string>,
  taunters: Set<string>,
  gains: { id: string; amount: number }[],
  raisedCorpses: Combatant[],
  ascensionCardRank: number | undefined,
  modifiers: AscensionModifiers,
): number {
  const printed = cardRankForKind(card.kind, cardRank(card));
  const rank = combatCardRank(card, actor.characterLevel ?? 1, ascensionCardRank);
  if (card.kind === "fear") {
    if (actor.fearCardUid !== card.uid) return 0;
    delete actor.fearCardUid;
    events.push({ kind: "info", text: `${actor.name} faces their fear. Fear is exhausted.`, sourceId: actor.id, exhaustedCardUid: card.uid, updates: [snap(actor)] });
    return 0;
  }
  if (card.kind === "block" || card.kind === "taunt") {
    if (card.kind === "taunt" && !payMana(actor, scaledMana(MANA_COST.taunt, rank), events, "Taunt")) return 0;
    const lead = living(allies)[0];
    const wanted = canWard(actor.classId) ? wards[actor.id] : actor.id;
    const recipient = allies.find((unit) => unit.id === wanted && unit.alive) ?? actor;
    const barrier = cardBarrierPower(actor, rank, modifiers.barrier);
    recipient.barrier += barrier;
    if (barrier > 0) gains.push({ id: recipient.id, amount: barrier });
    const healingOutcome = actor.classId === "paladin" && actor.alive && actor.healPower > 0
      ? resolveDirectHeal(actor, actor, actor.healPower, modifiers.healing, card.kind === "taunt" ? "fixed" : "centered") : undefined;
    const healed = healingOutcome ? healingOutcome.ordinary + healingOutcome.additional : 0;
    const placed = recipient.id === actor.id ? "" : ` on ${recipient.name}`;
    const stacked = recipient.barrier > barrier ? `, ${recipient.barrier} in all` : "";
    const mend = healed > 0 ? ` He mends himself for ${healed}.` : "";
    const verb = card.kind === "taunt" ? "taunts" : actor.blockPower > 0 ? "blocks" : "guards";
    const guard =
      actor.blockPower > 0
        ? `${verb}${placed}. Barrier ${barrier}${stacked}.${mend}`
        : `${verb}, but Agility grants no block.${mend}`;
    const pull = card.kind === "taunt" ? " Foes who strike the closest fighter turn on the nearest taunt this turn." : "";
    if (card.kind === "taunt") taunters.add(actor.id);
    events.push({
      kind: "block",
      text: `${actor.name} ${guard}${pull}`,
      sourceId: actor.id,
      targetId: recipient.id,
      amount: barrier,
      healing: healed,
      healingOutcome,
      healTargetId: healed > 0 ? actor.id : undefined,
      updates: [snap(recipient), ...(recipient.id === actor.id ? [] : [snap(actor)])],
    });
    if (card.kind === "taunt") noteMana(events, scaledMana(MANA_COST.taunt, rank));
    return 0;
  }
  if (card.kind === "grappling") {
    if (!isTankClass(actor.classId)) {
      events.push({ kind: "info", text: `${actor.name} cannot use Grappling.`, sourceId: actor.id, updates: [snap(actor)] });
      return 0;
    }
    const intended = chosenFoe(enemies, aims[actor.id]);
    if (!intended) return 0;
    const start = events.length;
    const { stolen, target } = directMelee(events, actor, intended, "grappling", rank);
    const missed = events.slice(start).some((event) => event.missed);
    if (missed || !target.alive) {
      events.push({
        kind: "info",
        text: `Grappling cannot pull ${target.name}. ${missed ? "The attack missed." : "The target was defeated."}`,
        sourceId: actor.id, targetId: target.id, updates: [],
      });
      return stolen;
    }
    if (target.eliteBossId || target.oathRole) {
      events.push({ kind: "info", text: `${target.oathRole ? target.name : "Ancient Stone"} resists Grappling.`, targetId: target.id, updates: [] });
      return stolen;
    }
    target.stunned = true;
    const boss = isBossCorpse(target);
    const alreadyFront = target.slot === 1;
    const blockedByRoot = target.rooted || living(enemies).some((unit) => unit.id !== target.id && unit.slot < target.slot && unit.rooted);
    if (!boss && !blockedByRoot) {
      const priorSlot = target.slot;
      for (const foe of living(enemies).filter((unit) => unit.id !== target.id && unit.slot < priorSlot).sort((a, b) => b.slot - a.slot)) foe.slot += 1;
      target.slot = 1;
    }
    events.push({
      kind: "info",
      avatarAction: "enfeeble",
      targetAction: "enfeeble",
      text: boss ? `${target.name} is stunned by Grappling but holds its ground.` : blockedByRoot ? `${target.name} is stunned, but Root keeps it in place.` : alreadyFront ? `${target.name} is stunned by Grappling and is already at the front.` : `${target.name} is stunned and dragged to the front of the enemy line.`,
      sourceId: actor.id,
      targetId: target.id,
      updates: living(enemies).map(snap),
    });
    return stolen;
  }
  if (card.kind === "enfeeble") {
    if (actor.classId !== "shamon") {
      events.push({ kind: "info", text: `${actor.name} cannot use Enfeeble.`, sourceId: actor.id, updates: [snap(actor)] });
      return 0;
    }
    const target = rangedAim(actor, enemies, aims[actor.id]).target;
    if (!target) return 0;
    target.weakenedTurns = 4;
    events.push({
      kind: "info",
      avatarAction: "root",
      targetAction: "root",
      text: `${actor.name} enfeebles ${target.name}. Its attacks deal 25% less damage for four turns.`,
      sourceId: actor.id,
      targetId: target.id,
      updates: [snap(target), snap(actor)],
    });
    return 0;
  }
  if (card.kind === "root") {
    if (!isCaster(actor.classId) && !isHealer(actor.classId)) {
      events.push({ kind: "info", text: `${actor.name} cannot use Root.`, sourceId: actor.id, updates: [snap(actor)] });
      return 0;
    }
    const target = rangedAim(actor, enemies, aims[actor.id]).target;
    if (!target) return 0;
    if (target.eliteBossId || target.oathRole) {
      events.push({ kind: "info", text: `${target.oathRole ? target.name : "Ancient Stone"} resists Root.`, targetId: target.id, updates: [snap(actor)] });
      return 0;
    }
    target.rooted = true;
    events.push({
      kind: "info",
      text: `${actor.name} roots ${target.name}. It cannot move or make melee attacks this turn, but can still attack at range.`,
      sourceId: actor.id,
      targetId: target.id,
      updates: [snap(target), snap(actor)],
    });
    return 0;
  }
  if (card.kind === "resurrect") {
    if (actor.classId === "necromancer") {
      const alreadyRaised = new Set([...allies, ...raisedCorpses].map((unit) => unit.raisedFromId).filter((id): id is string => Boolean(id)));
      const fallen = enemies.filter((unit) => !unit.alive && !isBossCorpse(unit) && !alreadyRaised.has(unit.id));
      const chosen = gifts[actor.id] ? fallen.find((unit) => unit.id === gifts[actor.id]) : undefined;
      const target = chosen ?? [...fallen].sort((a, b) => a.slot - b.slot)[0];
      if (!target) {
        events.push({ kind: "info", text: `${actor.name} calls to the fallen, but no eligible enemy corpse answers.`, sourceId: actor.id, updates: [snap(actor)] });
        return 0;
      }
      const occupied = new Set([...allies, ...raisedCorpses].filter((unit) => unit.alive).map((unit) => unit.slot));
      const slot = [5, 6, 7].find((candidate) => !occupied.has(candidate));
      if (slot == null) {
        events.push({ kind: "info", text: `${actor.name} cannot make room for another risen corpse. Slots 5, 6, and 7 are occupied.`, sourceId: actor.id, updates: [snap(actor)] });
        return 0;
      }
      const safeHp = Math.ceil(actor.maxHp * 0.1);
      const bloodAvailable = Math.max(0, actor.hp - safeHp);
      const raisedHp = Math.min(target.maxHp, bloodAvailable * 2);
      const bloodSpent = Math.min(bloodAvailable, Math.ceil(raisedHp / 2));
      if (raisedHp <= 0 || bloodSpent <= 0) {
        events.push({ kind: "info", text: `${actor.name} is too weak to give blood without falling below 10% of his hit points.`, sourceId: actor.id, updates: [snap(actor)] });
        return 0;
      }
      if (!payMana(actor, scaledMana(MANA_COST.resurrect, rank), events, "Resurrect")) return 0;
      measure(actor, { key: "blood", amount: bloodSpent, adjustment: true });
      actor.hp -= bloodSpent;
      const corpse: Combatant = {
        ...target,
        id: `risen-${target.id}`,
        raisedFromId: target.id,
        name: `Risen ${target.name}`,
        subtitle: "Bound corpse",
        side: "ally",
        slot,
        hp: raisedHp,
        maxHp: target.maxHp,
        mana: 0,
        maxMana: 0,
        barrier: 0,
        alive: true,
        stunned: false,
        sheltered: false,
        bleed: 0,
        bleedTurns: 0,
        asleep: 0,
        infection: 0,
        rot: 0,
        burnTurns: 0,
        tangled: false,
        banditDraw: target.banditDraw ? [...target.banditDraw] : undefined,
        banditDiscard: target.banditDiscard ? [...target.banditDiscard] : undefined,
        bandit: target.bandit ? { ...target.bandit, backupEvery: 0 } : undefined,
        goblin: target.goblin ? { ...target.goblin, waves: undefined, smokeTurns: 0, focusTargetId: undefined } : undefined,
      };
      raisedCorpses.push(corpse);
      events.push({
        kind: "heal",
        avatarAction: "resurrect",
        targetAction: "resurrect",
        text: `${actor.name} breathes blood and will into ${target.name}, giving ${bloodSpent} HP. The corpse rises with ${raisedHp} HP and will join at the end of the turn.`,
        sourceId: actor.id,
        // Animate the original defeated combatant: the risen ally is added to
        // its new formation slot after this turn has finished.
        targetId: target.id,
        amount: raisedHp,
        updates: [snap(actor), snap(corpse)],
      });
      noteMana(events, scaledMana(MANA_COST.resurrect, rank));
      return 0;
    }
    if (!isHealer(actor.classId)) {
      events.push({
        kind: "info",
        text: `${actor.name} cannot use this rite. Only a Cleric, Shaman, or Necromancer can resurrect.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const fallen = allies.filter((unit) => !unit.alive && unit.id !== actor.id);
    const chosen = gifts[actor.id] ? fallen.find((unit) => unit.id === gifts[actor.id]) : undefined;
    const target = chosen ?? [...fallen].sort((a, b) => a.slot - b.slot)[0];
    if (!target) {
      events.push({
        kind: "info",
        text: `${actor.name} reaches to resurrect, but no ally has fallen.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    if (!payMana(actor, scaledMana(MANA_COST.resurrect, rank), events, "Resurrect")) return 0;
    const hp = Math.min(target.maxHp, Math.max(1, Math.round(target.maxHp * 0.5 * effectFactor(rank) * modifiers.healing)));
    target.alive = true;
    target.hp = Math.min(target.maxHp, hp);
    target.barrier = 0;
    target.bleed = 0;
    target.bleedTurns = 0;
    target.stunned = true;
    target.sheltered = true;
    events.push({
      kind: "heal",
      avatarAction: "resurrect",
      targetAction: "resurrect",
      text: `${actor.name} resurrects ${target.name} at ${target.hp} hit points. ${target.name} is stunned, and foes cannot single them out this turn.`,
      sourceId: actor.id,
      targetId: target.id,
      amount: target.hp,
      updates: [snap(actor), snap(target)],
    });
    noteMana(events, scaledMana(MANA_COST.resurrect, rank));
    return 0;
  }
  if (card.kind === "backstab") {
    if (actor.classId !== "rogue") {
      events.push({
        kind: "info",
        text: `${actor.name} cannot backstab. Only a Rogue can.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const target = chosenFoe(enemies, aims[actor.id]);
    if (!target) return 0;
    if (!payMana(actor, scaledMana(MANA_COST.backstab, rank), events, "Backstab")) return 0;
    const { stolen } = directMelee(events, actor, target, "backstab", rank);
    if (actor.melee > 0) noteMana(events, scaledMana(MANA_COST.backstab, rank));
    return stolen;
  }
  if (card.kind === "piercing-wind") {
    if (actor.classId !== "ranger") {
      events.push({
        kind: "info",
        text: `${actor.name} cannot catch Piercing Wind. Only a Ranger can.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    if (!payMana(actor, scaledMana(MANA_COST["piercing-wind"], rank), events, "Piercing Wind")) return 0;
    const tick = windManaRestoration(actor);
    const bonus = WIND_DAMAGE_BONUS;
    const gained = grantFlatMana(actor, tick);
    measure(actor, { key: "mana", amount: gained, potential: tick, source: actor.id });
    actor.windEchoes = [...(actor.windEchoes ?? []), { left: WIND_FOLLOWUP_TURNS, amount: tick, bonus, rank: printed, no: card.no }];
    events.push({
      kind: "recover",
      avatarAction: "wind",
      text:
        gained > 0
          ? `${actor.name} catches Piercing Wind and draws back ${gained} mana. Ranged attacks deal half again as much while it lasts. It returns at the start of the next three turns.`
          : `${actor.name} catches Piercing Wind, but mana is already full. Ranged attacks deal half again as much while it lasts. It returns at the start of the next three turns.`,
      sourceId: actor.id,
      amount: gained,
      updates: [snap(actor)],
    });
    noteMana(events, scaledMana(MANA_COST["piercing-wind"], rank));
    return 0;
  }
  if (card.kind === "old-toby") {
    const { installment, recurring, followups } = oldTobyRecovery(actor);
    const pool = living(allies);
    const chosen = followups > 0 && gifts[actor.id] ? pool.find((unit) => unit.id === gifts[actor.id]) : undefined;
    const target = chosen ?? actor;
    if (!target.alive) {
      events.push({
        kind: "info",
        text: `${actor.name} finds no one who can take Old Toby.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const gained = grantFlatMana(target, installment);
    measure(target, { key: "mana", amount: gained, potential: installment, source: actor.id });
    if (followups > 0 && recurring > 0) {
      target.tobyEchoes = [...(target.tobyEchoes ?? []), { left: followups, amount: recurring, classId: actor.classId ?? undefined, sourceId: actor.id, rank: printed, no: card.no }];
    }
    const who = target.id === actor.id ? "" : ` for ${target.name}`;
    const again = followups > 0 && recurring > 0 ? ` It restores up to ${recurring} MP at the start of each of the next ${followups} turns.` : "";
    events.push({
      kind: "recover",
      avatarAction: "oldToby",
      text:
        gained > 0
          ? `${actor.name} invokes Old Toby${who} and draws back ${gained} mana.${again}`
          : installment <= 0 ? `${actor.name} has no underlying mana recovery for Old Toby.`
            : `${target.id === actor.id ? actor.name : target.name} is already full of mana.${again}`,
      sourceId: actor.id,
      targetId: target.id,
      amount: gained,
      updates: target.id === actor.id ? [snap(actor)] : [snap(target), snap(actor)],
    });
    return 0;
  }
  if (card.kind === "scorching-wave") {
    if (actor.classId !== "wizard") {
      events.push({
        kind: "info",
        text: `${actor.name} cannot unleash a Scorching Wave. Only a Wizard can.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const foes = living(enemies);
    const first = foes[0];
    if (!first) return 0;
    if (actor.cast <= 0) {
      events.push({
        kind: "info",
        text: `${actor.name} looses a Scorching Wave, but Wisdom grants no range damage.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    if (!payMana(actor, scaledMana(MANA_COST["scorching-wave"], rank), events, "Scorching Wave")) return 0;
    const primary = cardDamagePower(actor, "scorching-wave", rank);
    const spill = cardDamagePower(actor, "scorching-wave", rank, true);
    let stolen = 0;
    foes.forEach((foe, index) => {
      if (!foe.alive) return;
      const power = index === 0 ? primary : spill;
      stolen += pushStrike(events, actor, foe, "magic", power, index === 0 ? "scorching wave" : "scorching wave, wash", "fixed", "area");
      if (index === 0) noteMana(events, scaledMana(MANA_COST["scorching-wave"], rank));
      else events[events.length - 1]!.withPreviousHit = true;
    });
    return stolen;
  }
  if (card.kind === "give-blood") {
    if (actor.classId !== "necromancer") {
      events.push({
        kind: "info",
        text: `${actor.name} cannot give blood. Only a Necromancer can.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const others = living(allies).filter((unit) => unit.id !== actor.id);
    const chosen = gifts[actor.id] ? others.find((unit) => unit.id === gifts[actor.id]) : undefined;
    const target = chosen ?? [...others].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.slot - b.slot)[0];
    if (!target) {
      events.push({
        kind: "info",
        text: `${actor.name} has no one left to give blood to.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    if (!payMana(actor, scaledMana(MANA_COST["give-blood"], rank), events, "Give Blood")) return 0;
    const { payable, healing } = bloodTransferPotential(actor, rank, modifiers.healing);
    const room = Math.max(0, target.maxHp - target.hp);
    const gained = Math.min(healing, room);
    const paid = gained > 0 ? Math.max(1, Math.min(payable, Math.round(gained / (2 * modifiers.healing)))) : 0;
    if (paid <= 0 || gained <= 0) {
      events.push({
        kind: "info",
        text: payable <= 0 ? `${actor.name} is too weak to give blood. The ${scaledMana(MANA_COST["give-blood"], rank)} mana is still spent.` : `${target.name} is already whole. The blood stays, and ${scaledMana(MANA_COST["give-blood"], rank)} mana is spent.`,
        sourceId: actor.id,
        targetId: target.id,
        updates: [snap(actor), snap(target)],
      });
      return 0;
    }
    measure(actor, { key: "blood", amount: paid });
    measure(target, { key: "heal", amount: gained, potential: scaleCombatValue(paid * 2, modifiers.healing), source: actor.id });
    actor.hp -= paid;
    target.hp += gained;
    events.push({
      kind: "heal",
      avatarAction: "giveBlood",
      targetAction: "bless",
      text: `${actor.name} gives ${paid} hit points. ${target.name} receives ${gained}.`,
      sourceId: actor.id,
      targetId: target.id,
      amount: gained,
      updates: [snap(actor), snap(target)],
    });
    noteMana(events, scaledMana(MANA_COST["give-blood"], rank));
    return 0;
  }
  if (card.kind === "take-blood") {
    if (actor.classId !== "necromancer") {
      events.push({
        kind: "info",
        text: `${actor.name} cannot take blood. Only a Necromancer can.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const aimed = rangedAim(actor, enemies, aims[actor.id]);
    const target = aimed.target;
    if (!target) return 0;
    if (actor.cast <= 0) {
      events.push({
        kind: "info",
        text: `${actor.name} reaches to take blood, but Wisdom grants no range damage.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    if (!payMana(actor, scaledMana(MANA_COST["take-blood"], rank), events, "Take Blood")) return 0;
    const power = cardDamagePower(actor, "take-blood", rank);
    const label = aimed.label.replace(/^ranged/, "take blood");
    pushStrike(events, actor, target, "magic", power, label, "fixed");
    noteMana(events, scaledMana(MANA_COST["take-blood"], rank));
    const dealt = events[events.length - 1]?.amount ?? 0;
    const wanted = bloodHealingPotential(dealt, modifiers.healing);
    if (wanted > 0 && actor.alive) {
      const before = actor.hp;
      actor.hp = Math.min(actor.maxHp, actor.hp + wanted);
      const gained = actor.hp - before;
      measure(actor, { key: "heal", amount: gained, potential: wanted, source: actor.id });
      if (gained === 0) flushMeasurements(actor, events.at(-1)?.updates.find((unit) => unit.id === actor.id));
      if (gained > 0) {
        events.push({
          kind: "heal",
          text: gained === wanted ? `${actor.name} takes ${gained}${modifiers.healing === 1 ? ", twice the wound" : ""}.` : `${actor.name} takes ${gained}. The pool is full.`,
          sourceId: actor.id,
          targetId: actor.id,
          amount: gained,
          updates: [snap(actor)],
        });
      }
    }
    return 0;
  }
  if (card.kind === "mend") {
    const chosenId = isHealer(actor.classId) ? gifts[actor.id] : undefined;
    const chosen = chosenId ? allies.find((unit) => unit.id === chosenId && unit.alive) : undefined;
    if (isHealer(actor.classId) && chosenId && !chosen) {
      if (!payMana(actor, scaledMana(MANA_COST.mend, rank), events, "Mend")) return 0;
      events.push({
        kind: "info",
        text: `${actor.name}'s Mend was for a fighter who has fallen. It does not pass to anyone else.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return 0;
    }
    const target = isHealer(actor.classId) ? (chosen ?? mostWounded(allies)) : mostWounded(allies);
    if (!target || actor.healPower <= 0) {
      events.push({
        kind: "info",
        text:
          actor.healPower <= 0
            ? `${actor.name} reaches to mend, but Charisma grants no heal.`
            : `${actor.name} finds no one to mend.`,
        sourceId: actor.id,
        updates: [],
      });
      return 0;
    }
    if (!payMana(actor, scaledMana(MANA_COST.mend, rank), events, "Mend")) return 0;
    const heal = recurringMendPower(actor, rank, modifiers.healing);
    const healingOutcome = resolveDirectHeal(actor, target, directMendPower(actor, rank), modifiers.healing, "fixed");
    const gained = healingOutcome.ordinary + healingOutcome.additional;
    const infectionRemoved = Math.min(5, target.infection ?? 0);
    if (infectionRemoved > 0) target.infection = Math.max(0, (target.infection ?? 0) - infectionRemoved);
    const rotRemoved = Math.min(target.rot ?? 0, 10 * rank);
    if (rotRemoved > 0) target.rot = (target.rot ?? 0) - rotRemoved;
    const extinguished = (target.burnTurns ?? 0) > 0;
    if (extinguished) target.burnTurns = 0;
    if (isHealer(actor.classId)) {
      actor.mendEchoes = [...(actor.mendEchoes ?? []), { targetId: target.id, left: 3, amount: heal, rank: printed, no: card.no }];
    }
    const who = target.id === actor.id ? "himself" : target.name;
    const linger = isHealer(actor.classId) ? ` It restores up to ${heal} HP at the start of each of the next three turns.` : "";
    events.push({
      kind: "heal",
      avatarAction: target.id === actor.id ? "bless" : "mend",
      targetAction: target.id === actor.id ? undefined : "mendReceive",
      text: `${gained > 0 ? `${actor.name} mends ${who} for ${gained}` : `${target.id === actor.id ? actor.name : target.name} is already whole`}, spending ${scaledMana(MANA_COST.mend, rank)} mana.${infectionRemoved ? ` Removes ${infectionRemoved} infection stack${infectionRemoved === 1 ? "" : "s"}.` : ""}${rotRemoved > 0 ? ` Removes ${rotRemoved} Rot${target.rot ? `; ${target.rot} remains.` : ". Rot clears."}` : ""}${extinguished ? " The fire is extinguished." : ""}${linger}`,
      sourceId: actor.id,
      targetId: target.id,
      amount: gained,
      healingOutcome,
      updates: actor.id === target.id ? [snap(actor)] : [snap(target), snap(actor)],
    });
    return 0;
  }
  const nearest = living(enemies)[0];
  if (!nearest) return 0;
  if (card.kind === "melee") {
    const target = chosenFoe(enemies, aims[actor.id]);
    if (!target) return 0;
    const { stolen } = directMelee(events, actor, target, "melee", rank);
    if (actor.classId === "paladin" && actor.alive && actor.healPower > 0) {
      const healingOutcome = resolveDirectHeal(actor, actor, actor.healPower, modifiers.healing, "centered");
      const healed = healingOutcome.ordinary + healingOutcome.additional;
      if (healed === 0) flushMeasurements(actor, events.at(-1)?.updates.find((unit) => unit.id === actor.id));
      if (healed > 0) {
        events.push({
          kind: "heal",
          text: `${actor.name} mends himself for ${healed}.`,
          sourceId: actor.id,
          targetId: actor.id,
          amount: healed,
          healingOutcome,
          updates: [snap(actor)],
        });
      }
    }
    return stolen;
  }
  const casting = castsWithRanged(actor.classId);
  const aimed = rangedAim(actor, enemies, aims[actor.id]);
  const target = aimed.target;
  if (!target) return 0;
  const bonus = actor.classId === "ranger" ? actor.gustBonus ?? 0 : 0;
  const power = cardDamagePower(actor, "ranged", rank);
  const manaCost = scaledMana(MANA_COST.ranged, rank);
  if (!payMana(actor, manaCost, events, "A ranged attack")) return 0;
  const label = bonus > 0 ? `${aimed.label}, wind` : aimed.label;
  if (casting) {
    const stolen = pushStrike(events, actor, target, "magic", power, label, "fixed", "direct", undefined, rangedDamageType(actor.classId, bonus > 0));
    if (power > 0) noteMana(events, manaCost);
    graft(actor, allies, events, modifiers.healing);
    return stolen;
  }
  const stolen = pushStrike(events, actor, target, "melee", power, label, "fixed", "direct", undefined, rangedDamageType(actor.classId, bonus > 0));
  if (power > 0) noteMana(events, manaCost);
  return stolen;
}

function directMelee(events: CombatEvent[], actor: Combatant, intended: Combatant,
  card: "melee" | "backstab" | "grappling", rank: number) {
  const power = cardDamagePower(actor, card, rank);
  const routed = directRecipient(intended, "direct", power);
  const stolen = pushStrike(events, actor, intended, "melee", power, card, card === "backstab" ? "fixed" : "melee", "direct", routed);
  return { stolen, target: routed.target };
}

function resolveOathEnemy(enemy: Combatant, allies: Combatant[], enemies: Combatant[], events: CombatEvent[], taunters: ReadonlySet<string>) {
  let key = oathAttack(enemy, enemies);
  const scheduled = key;
  const available = living(allies);
  const pick = (pool: Combatant[]) => pool[Math.floor(Math.random() * pool.length)];
  const largestMana = Math.max(...available.map((unit) => unit.mana));
  if (key === "siphon" && largestMana <= 0) key = "bolt";
  const attack = OATH.attacks[key];
  if (enemy.oathSurvivorActions !== undefined) enemy.oathSurvivorActions++;
  enemy.oathActions = (enemy.oathActions ?? 0) + 1;
  if (key === "mark") {
    const victim = pick(available.length > 1 ? available.slice(1) : available);
    if (!victim) return;
    enemy.oathMarkedId = victim.id;
    events.push({ kind: "info", oathCue: key, sourceId: enemy.id, targetId: victim.id,
      text: `${victim.name} is marked. Vengeful Strike lands in two rounds.`,
      oathMark: { targetId: victim.id, name: victim.name }, enemyResults: enemyResult(enemy, attack.name), updates: [snap(enemy)] });
    return;
  }
  const marked = key === "vengeful" ? available.find(unit => unit.id === enemy.oathMarkedId) : undefined;
  if (key === "vengeful") {
    enemy.oathMarkedId = null;
    if (!marked) {
      events.push({ kind: "info", oathCue: key, sourceId: enemy.id, text: "Vengeful Strike is canceled. The mark has no living target.",
        oathVengeance: { canceled: true }, enemyResults: enemyResult(enemy, attack.name), updates: [snap(enemy)] });
      return;
    }
  }
  const front = closestFighter(allies, taunters);
  const targets = marked ? [marked] : key === "restoration" ? enemies.filter((unit) => unit.oathRole === "champion" && unit.alive)
    : key === "siphon" ? [pick(available.filter((unit) => unit.mana === largestMana))]
    : key === "bolt" ? [pick(exposed(allies))] : key === "decay" ? available
    : key === "cleave" ? available.slice(0, 2) : front ? [front] : [];
  events.push({ kind: "info", sourceId: enemy.id, targetId: targets.length === 1 ? targets[0]?.id : undefined,
    oathCue: key, text: `${enemy.name} prepares ${attack.name}.`, updates: [snap(enemy)] });
  for (const [index, target] of targets.entries()) {
    if (!target) continue;
    if (key === "restoration") {
      const actual = Math.min(OATH.attacks.restoration.power, target.maxHp - target.hp);
      target.hp += actual;
      events.push({ kind: "heal", sourceId: enemy.id, targetId: target.id, amount: actual, oathCue: key,
        oathRecovery: { potential: OATH.attacks.restoration.power, actual },
        text: `Unholy Restoration heals ${target.name} for ${actual} HP.`,
        enemyResults: enemyResult(enemy, attack.name, { healing: actual }), updates: [snap(target)] });
    } else if (key === "siphon") {
      const removed = Math.min(target.mana, Math.round(target.mana * OATH.attacks.siphon.power));
      target.mana -= removed;
      events.push({ kind: "recover", sourceId: enemy.id, targetId: target.id, amount: removed, oathCue: key,
        oathMana: { removed }, text: `Siphon Mana removes ${removed} MP from ${target.name}.`,
        enemyResults: enemyResult(enemy, attack.name), updates: [snap(target)] });
    } else {
      pushStrike(events, enemy, target, key === "bolt" || key === "decay" ? "magic" : "melee", oathPower(key, enemies), attack.name, undefined, key === "cleave" || key === "decay" ? "area" : "direct");
      const hit = events.at(-1)!;
      hit.oathCue ??= key;
      if (key === "vengeful") hit.oathVengeance = { canceled: false, targetId: target.id };
      if (scheduled === "siphon") hit.oathMana = { removed: 0, fallback: true };
      if (index > 0) {
        hit.withPreviousHit = true;
        for (const origin of hit.enemyResults ?? []) origin.uses = 0;
      }
    }
  }
  const upcoming = oathAttack(enemy, enemies);
  if ((upcoming === "execution" || upcoming === "decay") && living(allies).length) {
    events.push({ kind: "info", sourceId: enemy.id, oathCue: "warning",
      text: `${enemy.name} telegraphs ${OATH.attacks[upcoming].name} for the next round.`, updates: [] });
  }
}

function knifeTarget(allies: Combatant[]): Combatant | undefined {
  const pool = exposed(allies);
  return pool.find((unit) => !isTankClass(unit.classId)) ?? pool[0];
}

export function banditBlow(enemy: Combatant, play: BanditPlay): { power: number; ranged: boolean; label: string } {
  const mark = enemy.bandit!;
  if (play === "melee") return { power: enemy.melee, ranged: false, label: "strike" };
  if (play === "ranged") return { power: enemy.cast, ranged: true, label: "shot" };
  if (mark.ability === "dirt") return { power: enemy.cast, ranged: true, label: "dirt bomb" };
  if (mark.ability === "knife") return { power: enemy.cast, ranged: true, label: "thrown knife" };
  if (mark.ability === "bleed") return { power: enemy.melee, ranged: false, label: "bleed strike" };
  if (mark.ability === "pilfer") return { power: enemy.melee, ranged: false, label: "pilfer" };
  if (mark.ability === "rush") return { power: enemy.melee, ranged: false, label: "bum rush" };
  return { power: enemy.melee, ranged: false, label: "strike" };
}

function drawBanditPlay(enemy: Combatant): BanditPlay {
  const mark = enemy.bandit!;
  let draw = [...(enemy.banditDraw ?? [])];
  let discard = [...(enemy.banditDiscard ?? [])];
  if (draw.length === 0) {
    draw = shuffle(discard.length > 0 ? discard : banditAttackDeck(mark));
    discard = [];
  }
  const play = draw.pop() ?? "melee";
  discard.push(play);
  if (draw.length === 0) {
    draw = shuffle(discard);
    discard = [];
  }
  enemy.banditDraw = draw;
  enemy.banditDiscard = discard;
  return play;
}

function missAsleep(enemy: Combatant, events: CombatEvent[]): boolean {
  const left = enemy.asleep ?? 0;
  if (left <= 0) return false;
  enemy.asleep = left - 1;
  const tail = enemy.asleep > 0 ? ` ${enemy.asleep} ${enemy.asleep === 1 ? "turn remains" : "turns remain"}.` : " They wake.";
  events.push({
    kind: "info",
    text: `${enemy.name} is asleep and misses the turn.${tail}`,
    sourceId: enemy.id,
    missed: true,
    updates: [snap(enemy)],
  });
  return true;
}

function drinkPotion(
  actor: Combatant,
  potion: PotionId,
  aim: string | undefined,
  enemies: Combatant[],
  events: CombatEvent[],
): boolean {
  if (potion === "heal") {
    const gained = Math.min(POTION_RESTORE, Math.max(0, actor.maxHp - actor.hp));
    if (gained <= 0) {
      events.push({
        kind: "info",
        text: `${actor.name} is already at the top of the pool. Heal stays in the pack.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return false;
    }
    measure(actor, { key: "heal", amount: gained, potential: POTION_RESTORE, category: "consumable" });
    actor.hp += gained;
    events.push({
      kind: "heal",
      text: `${actor.name} drinks Heal and regains ${gained}.`,
      sourceId: actor.id,
      amount: gained,
      updates: [snap(actor)],
    });
    return true;
  }
  if (potion === "mana-juice") {
    const gained = Math.min(POTION_RESTORE, Math.max(0, actor.maxMana - actor.mana));
    if (gained <= 0) {
      events.push({
        kind: "info",
        text: `${actor.name}'s mana is already full. Mana Juice stays in the pack.`,
        sourceId: actor.id,
        updates: [snap(actor)],
      });
      return false;
    }
    measure(actor, { key: "mana", amount: gained, potential: POTION_RESTORE, category: "consumable" });
    actor.mana += gained;
    events.push({
      kind: "recover",
      text: `${actor.name} drinks Mana Juice and regains ${gained} mana.`,
      sourceId: actor.id,
      amount: gained,
      updates: [snap(actor)],
    });
    return true;
  }
  if (potion === "fortitude") {
    if (actor.hpBase == null) actor.hpBase = actor.maxHp;
    const bonus = Math.max(1, Math.round(actor.hpBase * 0.1));
    actor.maxHp += bonus;
    actor.hp += bonus;
    actor.fortitudes = [...(actor.fortitudes ?? []), { bonus, left: 5 }];
    events.push({
      kind: "heal",
      text: `${actor.name} drinks Fortitude. The pool grows by ${bonus} for five turns.`,
      sourceId: actor.id,
      amount: bonus,
      updates: [snap(actor)],
    });
    return true;
  }
  const cost = MANA_COST.ranged;
  const foes = living(enemies);
  const picked = aim ? foes.find((unit) => unit.id === aim) : undefined;
  const target = picked ?? foes[0];
  if (!target) {
    events.push({
      kind: "info",
      text: `${actor.name} has no one left to throw Sleep at. It stays in the pack.`,
      sourceId: actor.id,
      updates: [snap(actor)],
    });
    return false;
  }
  if (!payMana(actor, cost, events, "Sleep")) return false;
  if (target.eliteBossId || target.oathRole) {
    events.push({ kind: "magic", text: `${target.oathRole ? target.name : "Ancient Stone"} resists Sleep.`, sourceId: actor.id, targetId: target.id, updates: [snap(actor)] });
    return true;
  }
  target.asleep = 2;
  events.push({
    kind: "magic",
    text: `${actor.name} throws Sleep at ${target.name}${cost > 0 ? `, spending ${cost} mana` : ""}. ${target.name} sleeps for two turns.`,
    sourceId: actor.id,
    targetId: target.id,
    updates: [snap(target), snap(actor)],
  });
  return true;
}

function tickFortitude(allies: Combatant[], events: CombatEvent[]) {
  for (const ally of allies) {
    if (!ally.alive || !ally.fortitudes?.length) continue;
    const next = [];
    let lost = 0;
    for (const echo of ally.fortitudes) {
      const left = echo.left - 1;
      if (left > 0) next.push({ bonus: echo.bonus, left });
      else lost += echo.bonus;
    }
    ally.fortitudes = next;
    if (lost <= 0) continue;
    ally.maxHp = Math.max(ally.hpBase ?? 1, ally.maxHp - lost);
    if (ally.hp > ally.maxHp) ally.hp = ally.maxHp;
    events.push({
      kind: "info",
      text: `${ally.name}'s fortitude fades. The pool loses ${lost}.`,
      sourceId: ally.id,
      updates: [snap(ally)],
    });
  }
}

export function levelScaledAilment(level: number, factionLevel: number): number {
  return 5 * Math.max(level, factionLevel);
}

function addBleed(target: Combatant, amount: number) {
  target.bleed = (target.bleed ?? 0) + amount;
  target.bleedTurns = target.bleed;
}

function banditStrike(
  enemy: Combatant,
  allies: Combatant[],
  events: CombatEvent[],
  purse: { left: number; taken: number },
  level: number,
  forced?: BanditPlay,
  taunters: ReadonlySet<string> = new Set(),
) {
  const mark = enemy.bandit;
  if (!mark) return;
  if (missAsleep(enemy, events)) return;
  const play = forced ?? drawBanditPlay(enemy);
  const special = play === "special";
  const knife = special && mark.ability === "knife";
  const blow = banditBlow(enemy, play);
  if (enemy.rooted && !blow.ranged) {
    events.push({ kind: "info", text: `${enemy.name} strains against Root and cannot make a melee attack.`, sourceId: enemy.id, updates: [snap(enemy)] });
    return;
  }
  const intended = knife ? knifeTarget(allies) : closestFighter(allies, taunters);
  if (!intended) {
    if (living(allies).some((unit) => unit.sheltered)) {
      events.push({
        kind: "info",
        text: `${enemy.name} cannot single anyone out.`,
        sourceId: enemy.id,
        updates: [],
      });
    }
    return;
  }
  if (blow.power <= 0) return;
  const routed = directRecipient(intended, "direct", blow.power);
  const { target } = routed;
  if (attackMissesInSmoke(enemy, target, blow.label, events)) {
    routed.annotate(events.at(-1), 0);
    return;
  }
  const result = applyEnemyDamage(enemy, target, blow.power, blow.label === "dirt bomb" ? undefined : "physical");
  const avatarAction = blow.label === "dirt bomb" ? "dirtBomb"
    : blow.label === "thrown knife" ? "knife"
    : blow.label === "bleed strike" ? "bleed"
    : blow.label === "pilfer" ? "pilfer"
    : blow.label === "bum rush" ? "rush"
    : blow.ranged ? "bow" : "melee";
  const parts = [`${enemy.name} hits ${target.name} (${blow.label}) for ${result.dealt}`];
  if (result.absorbed > 0) parts.push(`— ${result.absorbed} caught on a barrier`);
  if (special && mark.ability === "pilfer" && result.dealt > 0 && purse.left > 0) {
    const got = Math.min(purse.left, Math.round(purse.left * 0.02));
    if (got > 0) {
      purse.left -= got;
      purse.taken += got;
      parts.push(`— pilfers ${got} credits`);
    }
  }
  if (mark.ability === "bleed" && result.dealt > 0) {
    const added = levelScaledAilment(level, FACTION_LEVEL.bandit);
    trackAilment(target, "bleed", enemy, blow.label, target.bleed ?? 0, added);
    addBleed(target, added);
    parts.push(`— adds ${added} Bleed (${target.bleed} total)`);
  }
  if (special && mark.ability === "dirt") {
    if (result.dealt > 0 && result.absorbed === 0) {
      target.stunned = true;
      parts.push("— stunned for a turn");
    } else if (result.absorbed > 0) {
      parts.push("— the dirt bomb is blocked");
    }
  }
  if (!target.alive) parts.push(`— ${target.name} falls`);
  events.push({
    kind: blow.ranged ? "magic" : "melee",
    avatarAction,
    enemyResults: enemyResult(enemy, blow.label, { damage: result.dealt }),
    targetAction: result.absorbed > 0 && result.dealt === 0 ? "block" : target.alive ? "hit" : "fall",
    attackSound: blow.ranged ? "arrow" : "metal",
    text: `${parts.join(" ")}.`,
    sourceId: enemy.id,
    targetId: target.id,
    amount: result.dealt,
    absorbed: result.absorbed,
    updates: [snap(target), snap(enemy)],
  });
  routed.annotate(events.at(-1), weakenedPower(enemy, blow.power), result.afterResistance);
}

function goblinTarget(enemy: Combatant, allies: Combatant[], taunters: ReadonlySet<string>): Combatant | undefined {
  const focused = enemy.goblin?.focusTargetId ? allies.find((unit) => unit.id === enemy.goblin?.focusTargetId && unit.alive && !unit.sheltered) : undefined;
  if (focused) return focused;
  const pool = exposed(allies);
  if (enemy.goblin?.id === "skirmisher" && Math.random() < GOBLIN_NON_TANK_CHANCE) {
    const soft = pool.find((unit) => !isTankClass(unit.classId));
    if (soft) return soft;
  }
  return closestFighter(allies, taunters);
}

const ROT_GRAB_POWER = 1.45;
const GRAVE_DUST_POWER = 1.35;
const CUTTHROAT_BACKSTAB_POWER = 1.75;

export function maximumEnemyMelee(enemy: Combatant): number {
  if (enemy.goblin?.id === "cutthroat") return Math.round(enemy.melee * CUTTHROAT_BACKSTAB_POWER);
  if (enemy.undead?.id === "rotting-zombie" || enemy.undead?.id === "plaguebearer") return Math.round(enemy.melee * ROT_GRAB_POWER);
  if (enemy.undead?.id === "skeleton-soldier") return Math.round(enemy.melee * GRAVE_DUST_POWER);
  return enemy.melee;
}

export const SPIRE_RULES = { knitThreshold: 0.35, braceThreshold: 0.5 };

export const UNDEAD_RULES = {
  ordinarySpecialChance: .28, bossSpecialChance: .38, wailPower: .68,
  drain: .55, restorationWard: .35, restorationCap: .15, restorationHeal: 240,
  groundHeal: 160, groundWard: 120, groundCap: .2, graveboundWard: 180, graveboundCap: .25,
};

export function undeadSpecialChance(enemy: Combatant): number {
  return enemy.undead?.tier === "boss" ? UNDEAD_RULES.bossSpecialChance : UNDEAD_RULES.ordinarySpecialChance;
}

export function undeadBlow(enemy: Combatant, special: boolean) {
  const mark = enemy.undead!;
  let action: CombatEvent["avatarAction"] = mark.id === "specter" || mark.id === "undead-necromancer" || mark.id === "deathless" ? "shadow" : "melee";
  let kind: "melee" | "magic" = "melee";
  let power = enemy.melee;
  let label = "melee attack";
  if (special) {
    if (mark.id === "rotting-zombie" || mark.id === "plaguebearer") { action = "rotGrab"; power = Math.round(enemy.melee * ROT_GRAB_POWER); label = "Rot Grab"; }
    else if (mark.id === "skeleton-soldier") { action = "graveDust"; power = Math.round(enemy.melee * GRAVE_DUST_POWER); label = "Grave Dust"; }
    else if (mark.id === "skeletal-archer" || mark.id === "ancient") { action = mark.graveMarked ? "boneVolley" : "markGrave"; kind = "magic"; power = Math.round(enemy.cast * (mark.graveMarked ? 1.5 : .8)); label = mark.graveMarked ? "Bone Volley" : "Mark of the Grave"; }
    else if (mark.id === "wraith" || mark.id === "soul-eater") { action = mark.id === "wraith" ? "consumeSoul" : "lifeSiphon"; kind = "magic"; power = Math.round(enemy.cast * 1.15); label = mark.id === "wraith" ? "Consume Soul" : "Life Siphon"; }
    else if (mark.id === "soul-tyrant") { action = "soulHarvest"; kind = "magic"; power = Math.round(enemy.cast * 1.4 * (1 + (mark.soulCharges ?? 0) * .12)); label = "Soul Harvest"; }
    else if (mark.id === "banshee") { action = "wail"; kind = "magic"; power = enemy.cast; label = "Wail"; }
    else if (mark.id === "gravebound") { action = "unholyGround"; power = Math.round(enemy.melee * 1.2); label = "Unholy Ground"; }
  } else if (["specter", "undead-necromancer", "deathless", "soul-tyrant"].includes(mark.id)) { kind = "magic"; power = enemy.cast; label = "shadow bolt"; action = "shadow"; }
  return { action, kind, power, label };
}

function undeadStrike(enemy: Combatant, allies: Combatant[], enemies: Combatant[], events: CombatEvent[], taunters: ReadonlySet<string>, level: number, barrierFactor = 1) {
  const mark = enemy.undead;
  if (!mark || missAsleep(enemy, events)) return;
  const special = Math.random() < undeadSpecialChance(enemy);
  if (special && mark.id === "unhallowed") {
    const guards = living(enemies).filter((unit) => unit.id !== enemy.id);
    let healing = 0;
    let barrier = 0;
    for (const guard of guards) {
      const oldBarrier = guard.barrier;
      const healed = Math.min(enemy.healPower || UNDEAD_RULES.restorationHeal, guard.maxHp - guard.hp);
      guard.hp += healed;
      guard.barrier = Math.min(guard.maxHp * UNDEAD_RULES.restorationCap, guard.barrier + scaleCombatValue(Math.round((enemy.healPower || UNDEAD_RULES.restorationHeal) * UNDEAD_RULES.restorationWard), barrierFactor));
      healing += healed;
      barrier += Math.max(0, guard.barrier - oldBarrier);
    }
    events.push({ kind: "heal", avatarAction: "mendGuards", enemyResults: enemyResult(enemy, "Unholy Restoration", { healing, barrier }), text: `${enemy.name} calls Unholy Restoration; nearby Undead recover and gain a bone ward.`, sourceId: enemy.id, targetId: guards[0]?.id, amount: enemy.healPower, updates: [...guards.map(snap), snap(enemy)] });
    return;
  }
  if (special && mark.id === "grave-abomination") {
    const oldBarrier = enemy.barrier;
    const healed = Math.min(UNDEAD_RULES.groundHeal, enemy.maxHp - enemy.hp);
    enemy.hp += healed;
    enemy.barrier = Math.min(enemy.maxHp * UNDEAD_RULES.groundCap, enemy.barrier + scaleCombatValue(UNDEAD_RULES.groundWard, barrierFactor));
    events.push({ kind: "heal", avatarAction: "unholyGround", enemyResults: enemyResult(enemy, "Unholy Ground", { healing: healed, barrier: Math.max(0, enemy.barrier - oldBarrier) }), text: `${enemy.name} raises Unholy Ground beneath itself, restoring ${healed} HP and gathering a ward of bone.`, sourceId: enemy.id, targetId: enemy.id, amount: healed, updates: [snap(enemy)] });
    return;
  }
  if (special && mark.id === "gravebound") {
    const oldBarrier = enemy.barrier;
    enemy.barrier = Math.min(enemy.maxHp * UNDEAD_RULES.graveboundCap, enemy.barrier + scaleCombatValue(UNDEAD_RULES.graveboundWard, barrierFactor));
    events.push({ kind: "block", avatarAction: "unholyGround", enemyResults: enemyResult(enemy, "Unholy Ground", { barrier: Math.max(0, enemy.barrier - oldBarrier) }), text: `${enemy.name} anchors itself in Unholy Ground and gains ${enemy.barrier} barrier.`, sourceId: enemy.id, targetId: enemy.id, amount: enemy.barrier, updates: [snap(enemy)] });
    return;
  }
  const intended = closestFighter(allies, taunters);
  if (!intended) return;
  if (enemy.rooted && mark.id === "rotting-zombie") {
    events.push({ kind: "info", text: `${enemy.name} strains against Root and cannot lunge.`, sourceId: enemy.id, updates: [snap(enemy)] });
    return;
  }
  if (special && mark.id === "banshee") {
    const victims = exposed(allies);
    for (const [index, victim] of victims.entries()) {
      const result = applyEnemyDamage(enemy, victim, Math.round(enemy.cast * UNDEAD_RULES.wailPower), "arcane");
      const fearCard: CardInst | undefined = result.dealt > 0 && victim.classId && !victim.fearCardUid
        ? { uid: crypto.randomUUID(), kind: "fear", rank: 1, no: 0 }
        : undefined;
      if (fearCard) victim.fearCardUid = fearCard.uid;
      events.push({ kind: "magic", avatarAction: "wail", enemyResults: enemyResult(enemy, "Wail", { uses: Number(index === 0), damage: result.dealt }), targetAction: !victim.alive ? "fall" : result.absorbed ? "block" : "hit", attackSound: "spell", text: `${enemy.name}'s Wail strikes ${victim.name} for ${result.dealt}${result.absorbed ? `; ${result.absorbed} is absorbed` : ""}.${fearCard ? ` ${victim.name} gains Fear. A Fear card enters the discard pile.` : ""}`, sourceId: enemy.id, targetId: victim.id, amount: result.dealt, absorbed: result.absorbed, fearCard, updates: [snap(victim), snap(enemy)] });
    }
    return;
  }
  const { action, kind, power, label } = undeadBlow(enemy, special);
  if (action === "boneVolley" || action === "markGrave") mark.graveMarked = !mark.graveMarked;
  if (action === "soulHarvest") mark.soulCharges = Math.min(5, (mark.soulCharges ?? 0) + 1);
  if (enemy.rooted && kind === "melee") return;
  const routed = directRecipient(intended, "direct", power);
  const { target } = routed;
  const result = applyEnemyDamage(enemy, target, power,
    action === "graveDust" || action === "markGrave" || action === "unholyGround" ? undefined
      : kind === "melee" || action === "boneVolley" ? "physical" : "arcane");
  const parts = [`${enemy.name} hits ${target.name} (${label}) for ${result.dealt}`];
  if (result.absorbed) parts.push(`— ${result.absorbed} caught on a barrier`);
  if (result.dealt > 0 && target.side === "ally" && (mark.id === "rotting-zombie" || mark.id === "plaguebearer")) {
    const added = levelScaledAilment(level, FACTION_LEVEL.undead);
    trackAilment(target, "rot", enemy, label, target.rot ?? 0, added);
    target.rot = (target.rot ?? 0) + added;
    parts.push(`— adds ${added} Rot (${target.rot} total)`);
  }
  if (action === "boneVolley" && result.dealt > 0 && target.side === "ally") {
    const added = levelScaledAilment(level, FACTION_LEVEL.undead);
    trackAilment(target, "bleed", enemy, label, target.bleed ?? 0, added);
    addBleed(target, added);
    parts.push(`— adds ${added} Bleed (${target.bleed} total)`);
  }
  let healing = 0;
  if ((action === "consumeSoul" || action === "lifeSiphon" || action === "soulHarvest") && result.dealt > 0) {
    const healed = Math.min(Math.round(result.dealt * UNDEAD_RULES.drain), enemy.maxHp - enemy.hp);
    enemy.hp += healed;
    healing = healed;
    if (action === "soulHarvest") parts.push(`— draws ${healed} life; Soul Harvest grows stronger`);
    else parts.push(`— drains ${healed} life`);
  }
  if (!target.alive) parts.push(`— ${target.name} falls`);
  events.push({ kind, avatarAction: action, enemyResults: enemyResult(enemy, label, { damage: result.dealt, healing }), targetAction: !target.alive ? "fall" : result.absorbed && !result.dealt ? "block" : "hit", attackSound: kind === "magic" ? "spell" : "metal", text: `${parts.join(" ")}.`, sourceId: enemy.id, targetId: target.id, amount: result.dealt, absorbed: result.absorbed, updates: [snap(target), snap(enemy)] });
  routed.annotate(events.at(-1), weakenedPower(enemy, power), result.afterResistance);
}

function throwGoblinNets(enemies: Combatant[], allies: Combatant[], events: CombatEvent[]) {
  for (const enemy of living(enemies)) {
    if (enemy.goblin?.id !== "trapper" || Math.random() >= GOBLIN_SPECIAL_CHANCE) continue;
    const pool = exposed(allies);
    const target = pool[Math.floor(Math.random() * pool.length)];
    if (!target) continue;
    target.stunned = true;
    target.tangled = true;
    events.push({ kind: "info", avatarAction: "net", enemyResults: enemyResult(enemy, "Net"), targetAction: "snared", text: `${enemy.name} throws a net. ${target.name} is tangled and will miss the turn.`, sourceId: enemy.id, targetId: target.id, updates: [snap(target), snap(enemy)] });
  }
}

function openGoblinSlot(enemies: Combatant[]): number | null {
  const occupied = new Set(enemies.filter((unit) => unit.alive).map((unit) => unit.slot));
  for (let slot = 1; slot <= 7; slot += 1) if (!occupied.has(slot)) return slot;
  return null;
}

function addGoblinWave(enemies: Combatant[], events: CombatEvent[], amount: number, level: number, attackMultiplier: number, hpMultiplier: number, caller: Combatant, ability: string) {
  let spawned = 0;
  for (let index = 0; index < amount; index += 1) {
    const slot = openGoblinSlot(enemies);
    if (slot == null) break;
    const fresh = randomGoblinRank(level, slot, `${slot}-${Math.floor(Math.random() * 1_000_000)}`);
    fresh.hp = fresh.maxHp = Math.round(fresh.maxHp * hpMultiplier);
    fresh.melee = boostGoblinAction(Math.round(fresh.melee * attackMultiplier));
    fresh.cast = boostGoblinAction(Math.round(fresh.cast * attackMultiplier));
    enemies.push(fresh);
    spawned += 1;
    events.push({ kind: "heal", avatarAction: "backup", enemyResults: enemyResult(caller, ability, { uses: Number(spawned === 1), summoned: 1 }), text: `${caller.name} calls a rank-and-file goblin into spot ${slot}.`, sourceId: caller.id, targetId: fresh.id, amount: fresh.maxHp, updates: [snap(fresh), snap(caller)] });
  }
  if (spawned < amount) events.push({ kind: "info", enemyResults: enemyResult(caller, ability, { uses: Number(spawned === 0) }), text: `${caller.name}'s call brings ${spawned} of ${amount} goblins; all seven spots are occupied.`, sourceId: caller.id, updates: [snap(caller)] });
}

function callGoblinThresholdWaves(enemies: Combatant[], events: CombatEvent[], level: number, attackMultiplier: number, hpMultiplier: number) {
  const dead = enemies.filter((unit) => unit.goblin && !unit.alive).length;
  const keeper = enemies.find((unit) => unit.goblin?.waves?.some((wave) => !wave.fired));
  if (!keeper?.goblin?.waves) return;
  for (const wave of keeper.goblin.waves) {
    if (wave.fired || dead < wave.at) continue;
    wave.fired = true;
    addGoblinWave(enemies, events, wave.amount, level, attackMultiplier, hpMultiplier, keeper, "Encounter Reinforcements");
  }
}

function callGoblinChanceBackups(enemies: Combatant[], events: CombatEvent[], round: number, level: number, attackMultiplier: number, hpMultiplier: number) {
  for (const caller of living(enemies)) {
    const chance = caller.goblin?.id === "warboss" || caller.goblin?.id === "elder" ? GOBLIN_CAPTAIN_BACKUP_CHANCE
      : caller.goblin?.id === "shaman" || caller.goblin?.id === "soothsayer" ? GOBLIN_SPECIAL_CHANCE : 0;
    if (chance > 0 && Math.random() < chance) addGoblinWave(enemies, events, 1, level, attackMultiplier, hpMultiplier, caller, "Call Backup");
  }
  void round;
}

function goblinMend(enemy: Combatant, enemies: Combatant[], events: CombatEvent[]) {
  const target = mostWounded(enemies);
  if (!target || target.hp >= target.maxHp) {
    events.push({ kind: "info", enemyResults: enemyResult(enemy, "Mend"), text: `${enemy.name} searches for a wound to mend, but the warband is whole.`, sourceId: enemy.id, updates: [snap(enemy)] });
    return;
  }
  const gained = Math.min(enemy.healPower, target.maxHp - target.hp);
  target.hp += gained;
  events.push({ kind: "heal", avatarAction: "knit", enemyResults: enemyResult(enemy, "Mend", { healing: gained }), text: `${enemy.name} mends ${target.name} for ${gained}.`, sourceId: enemy.id, targetId: target.id, amount: gained, updates: [snap(target), snap(enemy)] });
}

function goblinInfect(enemy: Combatant, target: Combatant, events: CombatEvent[]) {
  trackAilment(target, "infection", enemy, "Infect", target.infection ?? 0, 1);
  target.infection = (target.infection ?? 0) + 1;
  events.push({ kind: "info", avatarAction: "infect", enemyResults: enemyResult(enemy, "Infect"), text: `${enemy.name} infects ${target.name}. Infection rises to ${target.infection} stack${target.infection === 1 ? "" : "s"}.`, sourceId: enemy.id, targetId: target.id, updates: [snap(target), snap(enemy)] });
}

function goblinFocus(enemy: Combatant, allies: Combatant[], enemies: Combatant[], events: CombatEvent[]) {
  const target = living(allies)[Math.floor(Math.random() * living(allies).length)];
  if (!target) return;
  for (const unit of living(enemies)) if (unit.goblin) unit.goblin.focusTargetId = target.id;
  events.push({ kind: "info", avatarAction: "focus", enemyResults: enemyResult(enemy, "Focus"), text: `${enemy.name} points at ${target.name}. The warband focuses on that fighter this turn.`, sourceId: enemy.id, targetId: target.id, updates: living(enemies).map(snap) });
}

function goblinSacrifice(enemy: Combatant, enemies: Combatant[], events: CombatEvent[]) {
  const adjacent = living(enemies).filter((unit) => unit.id !== enemy.id && unit.goblin && Math.abs(unit.slot - enemy.slot) === 1);
  const victim = adjacent[0];
  if (!victim) {
    events.push({ kind: "info", enemyResults: enemyResult(enemy, "Sacrifice"), text: `${enemy.name} reaches for a nearby goblin, but none can be sacrificed.`, sourceId: enemy.id, updates: [snap(enemy)] });
    return;
  }
  victim.hp = 0;
  victim.alive = false;
  const healed = Math.min(GOBLIN_SACRIFICE_HEAL, enemy.maxHp - enemy.hp);
  enemy.hp += healed;
  events.push({ kind: "heal", avatarAction: "sacrifice", enemyResults: enemyResult(enemy, "Sacrifice", { healing: healed }), text: `${enemy.name} sacrifices ${victim.name} and regains ${healed} HP.`, sourceId: enemy.id, targetId: enemy.id, amount: healed, updates: [snap(victim), snap(enemy)] });
}

function goblinShotgun(enemy: Combatant, allies: Combatant[], events: CombatEvent[]) {
  for (const [index, target] of living(allies).entries()) {
    if (attackMissesInSmoke(enemy, target, "shotgun blast", events)) {
      events.at(-1)!.enemyResults = enemyResult(enemy, "Shotgun", { uses: Number(index === 0) });
      continue;
    }
    const result = applyEnemyDamage(enemy, target, goblinShotgunDamage(enemy.cast), "physical");
    events.push({ kind: "magic", avatarAction: "shotgun", enemyResults: enemyResult(enemy, "Shotgun", { uses: Number(index === 0), damage: result.dealt }), attackSound: "arrow", text: `${enemy.name}'s shotgun blasts ${target.name} for ${result.dealt}${result.absorbed > 0 ? `; ${result.absorbed} is absorbed` : ""}.`, sourceId: enemy.id, targetId: target.id, amount: result.dealt, absorbed: result.absorbed, updates: [snap(target), snap(enemy)] });
  }
}

function goblinSmoke(enemy: Combatant, enemies: Combatant[], events: CombatEvent[]) {
  for (const unit of living(enemies)) if (unit.goblin) unit.goblin.smokeTurns = 1;
  const subject = enemy.side === "ally" ? "Enemy attacks" : "Hero attacks";
  events.push({ kind: "info", avatarAction: "smokeScreen", enemyResults: enemyResult(enemy, "Smoke Screen"), attackSound: "smoke", text: `${enemy.name} casts Smoke Screen! The battlefield fills with choking green-gray smoke; ${subject} have a ${Math.round(GOBLIN_SMOKE_MISS_CHANCE * 100)}% chance to miss until the next turn.`, sourceId: enemy.id, updates: living(enemies).map(snap) });
}

function goblinFire(enemy: Combatant, intended: Combatant, events: CombatEvent[]) {
  const routed = directRecipient(intended, "direct", enemy.cast);
  const { target } = routed;
  pushStrike(events, enemy, intended, "magic", enemy.cast, "fireball", undefined, "direct", routed);
  trackAilment(target, "burnTurns", enemy, "fireball", 0, 1);
  target.burnTurns = 3;
  const last = events[events.length - 1];
  if (last) {
    last.text = `${last.text.replace(/\.$/, "")}. ${target.name} is burning for ${GOBLIN_BURN_DAMAGE} damage at each of the next three turn ends.`;
    last.updates = [...last.updates.filter((update) => update.id !== target.id), snap(target)];
  }
}

function goblinStrike(enemy: Combatant, allies: Combatant[], enemies: Combatant[], events: CombatEvent[], taunters: ReadonlySet<string>, level: number) {
  if (missAsleep(enemy, events)) return;
  const id = enemy.goblin?.id;
  const special = Math.random();
  if (id === "cutthroat" && special < GOBLIN_SPECIAL_CHANCE) {
    if (enemy.rooted) {
      events.push({ kind: "info", text: `${enemy.name} is held fast and cannot backstab.`, sourceId: enemy.id, updates: [snap(enemy)] });
      return;
    }
    const target = goblinTarget(enemy, allies, taunters);
    if (!target) return;
    pushStrike(events, enemy, target, "melee", maximumEnemyMelee(enemy), "backstab");
    return;
  }
  if (id === "shaman" && special < GOBLIN_SPECIAL_CHANCE) {
    goblinMend(enemy, enemies, events);
    return;
  }
  if (id === "soothsayer" && special < GOBLIN_INVOKE_INFECTION_CHANCE) {
    const target = goblinTarget(enemy, allies, taunters);
    if (target) goblinInfect(enemy, target, events);
    return;
  }
  if (id === "guntak" && special < GOBLIN_SPECIAL_CHANCE) {
    goblinShotgun(enemy, allies, events);
    return;
  }
  if (id === "varkish" && special < GOBLIN_SPECIAL_CHANCE) {
    goblinSacrifice(enemy, enemies, events);
    return;
  }
  if (id === "driggs" && special < GOBLIN_SPECIAL_CHANCE * 2) {
    if (special < GOBLIN_SPECIAL_CHANCE) goblinSmoke(enemy, enemies, events);
    else {
      const target = goblinTarget(enemy, allies, taunters);
      if (target) goblinFire(enemy, target, events);
    }
    return;
  }
  const intended = goblinTarget(enemy, allies, taunters);
  if (!intended) return;
  const ranged = Math.random() < 0.5;
  const power = ranged ? enemy.cast : enemy.melee;
  if (enemy.rooted && !ranged) {
    events.push({ kind: "info", text: `${enemy.name} strains against Root and cannot make a melee attack.`, sourceId: enemy.id, updates: [snap(enemy)] });
    return;
  }
  const routed = directRecipient(intended, "direct", power);
  const { target } = routed;
  if (attackMissesInSmoke(enemy, target, ranged ? "ranged attack" : "melee attack", events)) {
    routed.annotate(events.at(-1), 0);
    return;
  }
  const result = applyEnemyDamage(enemy, target, power, ranged && id === "soothsayer" ? "arcane" : "physical");
  const label = ranged ? "ranged attack" : "melee attack";
  const parts = [`${enemy.name} hits ${target.name} (${label}) for ${result.dealt}`];
  if (result.absorbed > 0) parts.push(`— ${result.absorbed} absorbed`);
  if (id === "soothsayer" && result.dealt > 0) {
    trackAilment(target, "infection", enemy, label, target.infection ?? 0, 1);
    target.infection = (target.infection ?? 0) + 1;
    parts.push(`— infection ${target.infection}`);
  }
  if (!target.alive) parts.push(`— ${target.name} falls`);
  events.push({ kind: ranged ? "magic" : "melee", enemyResults: enemyResult(enemy, label, { damage: result.dealt }), avatarAction: ranged ? id === "scrapper" || id === "skirmisher" ? "bow" : "magic" : "melee", attackSound: ranged ? "arrow" : "metal", text: `${parts.join(" ")}.`, sourceId: enemy.id, targetId: target.id, amount: result.dealt, absorbed: result.absorbed, updates: [snap(target), snap(enemy)] });
  routed.annotate(events.at(-1), weakenedPower(enemy, power), result.afterResistance);
}

function reformRanks(enemies: Combatant[], events: CombatEvent[]) {
  const ranks = enemies.filter((unit) => unit.alive && unit.bandit?.tier === "rank");
  if (ranks.some((unit) => unit.rooted)) return;
  if (ranks.length < 2) return;
  const slots = ranks.map((unit) => unit.slot).sort((a, b) => a - b);
  const byHp = [...ranks].sort((a, b) => b.hp - a.hp || a.slot - b.slot);
  const changed = byHp.some((unit, index) => unit.slot !== slots[index]);
  if (!changed) return;
  byHp.forEach((unit, index) => {
    unit.slot = slots[index]!;
  });
  events.push({
    kind: "info",
    text: `The rank and file shift. ${byHp[0]!.name} steps nearest the gap, and the wounded fall back.`,
    updates: ranks.map(snap),
  });
}

function openBanditSlot(enemies: Combatant[]): { slot: number; fallen?: Combatant } | null {
  const livingSlots = new Set(enemies.filter((unit) => unit.alive).map((unit) => unit.slot));
  if (livingSlots.size >= 7) return null;
  for (let slot = 1; slot <= 7; slot += 1) {
    if (livingSlots.has(slot)) continue;
    const fallen = enemies.find((unit) => unit.slot === slot && !unit.alive);
    return { slot, fallen };
  }
  return null;
}

function callBackup(enemies: Combatant[], events: CombatEvent[], round: number, level: number, attackMultiplier = 1, hpMultiplier = 1) {
  for (const enemy of enemies) {
    if (!enemy.alive || !enemy.bandit || enemy.bandit.backupEvery <= 0) continue;
    if (round % enemy.bandit.backupEvery !== 0) continue;
    const opening = openBanditSlot(enemies);
    if (!opening) {
      events.push({
        kind: "info",
        avatarAction: "backup",
        text: `${enemy.name} calls for backup, but all seven spots are filled.`,
        sourceId: enemy.id,
        updates: [snap(enemy)],
      });
      continue;
    }
    const fresh = randomRankAndFile(level, opening.slot);
    fresh.hp = fresh.maxHp = Math.round(fresh.maxHp * hpMultiplier);
    fresh.melee = Math.round(fresh.melee * attackMultiplier);
    fresh.cast = Math.round(fresh.cast * attackMultiplier);
    fresh.banditDraw = shuffle(banditAttackDeck(fresh.bandit!));
    fresh.banditDiscard = [];
    if (opening.fallen) {
      const index = enemies.indexOf(opening.fallen);
      if (index >= 0) enemies[index] = fresh;
      else enemies.push(fresh);
    } else enemies.push(fresh);
    const cleared = opening.fallen ? `${opening.fallen.name} is cleared from the spot. ` : "";
    events.push({
      kind: "heal",
      avatarAction: "backup",
      enemyResults: enemyResult(enemy, "Call Backup", { summoned: 1 }),
      text: `${enemy.name} calls for backup. ${cleared}A ${fresh.name} takes spot ${opening.slot}.`,
      sourceId: enemy.id,
      targetId: fresh.id,
      amount: fresh.maxHp,
      updates: [snap(fresh), snap(enemy)],
    });
  }
}

function resolveEnemy(
  enemy: Combatant,
  allies: Combatant[],
  enemies: Combatant[],
  events: CombatEvent[],
  taunters: ReadonlySet<string>,
  barrierFactor = 1,
) {
  if (missAsleep(enemy, events)) return;
  const target = closestFighter(allies, taunters);
  if (!target) {
    if (living(allies).some((unit) => unit.sheltered)) {
      events.push({
        kind: "info",
        text: `${enemy.name} cannot single anyone out.`,
        sourceId: enemy.id,
        updates: [],
      });
    }
    return;
  }

  if (enemy.ai === "hex") {
    const wounded = living(enemies)
      .filter((unit) => unit.hp / unit.maxHp <= SPIRE_RULES.knitThreshold)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded && enemy.healPower > 0) {
      const before = wounded.hp;
      wounded.hp = Math.min(wounded.maxHp, wounded.hp + enemy.healPower);
      events.push({
        kind: "heal",
        avatarAction: "knit",
        enemyResults: enemyResult(enemy, "Knit", { healing: wounded.hp - before }),
        text: `${enemy.name} knits ${wounded.name} for ${wounded.hp - before}.`,
        sourceId: enemy.id,
        targetId: wounded.id,
        amount: wounded.hp - before,
        updates: [snap(wounded)],
      });
      return;
    }
    pushStrike(events, enemy, target, "magic", enemy.cast, "spell");
    return;
  }

  const canGuard = (enemy.ai === "guard" || enemy.ai === "boss") && enemy.blockPower > 0;
  if (canGuard && !enemy.justGuarded && enemy.hp / enemy.maxHp <= SPIRE_RULES.braceThreshold) {
    enemy.justGuarded = true;
    enemy.barrier = scaleCombatValue(enemy.blockPower, barrierFactor);
    events.push({
      kind: "block",
      avatarAction: "block",
      enemyResults: enemyResult(enemy, "Brace", { barrier: enemy.barrier }),
      text: `${enemy.name} braces. Barrier ${enemy.barrier}.`,
      sourceId: enemy.id,
      amount: enemy.barrier,
      updates: [snap(enemy)],
    });
    return;
  }
  enemy.justGuarded = false;
  if (enemy.rooted) {
    events.push({ kind: "info", text: `${enemy.name} is held fast and cannot make a melee attack.`, sourceId: enemy.id, updates: [snap(enemy)] });
    return;
  }
  pushStrike(events, enemy, target, "melee", enemy.melee, "strike");
}

function resolveDirectHeal(actor: Combatant, target: Combatant, base: number, healingFactor: number, variation: Exclude<OrdinaryVariation, "melee">) {
  const roll = rollCombatOutcome(base, actor.healPower, actor.dexterity, variation);
  const ordinary = Math.round(roll.ordinary * healingFactor);
  const total = Math.round(roll.total * healingFactor);
  const gained = applyMend(target, total);
  measure(target, { key: "heal", amount: gained, potential: total, source: actor.id });
  measure(target, { key: "roll", amount: gained, source: actor.id, tier: roll.tier,
    chance: exceptionalChance(actor.dexterity), extra: Math.max(0, gained - ordinary), healingRoll: true });
  return resolvedCombatOutcome(roll.tier, ordinary, total, gained);
}

function applyMend(target: Combatant, amount: number): number {
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + Math.max(0, amount));
  return target.hp - before;
}

export function passiveRecoveryBase(unit: Combatant, pool: "hp" | "mana", factor: number): number {
  return scaleCombatValue(underlyingRecovery(unit, pool), factor);
}

function restoreMana(allies: Combatant[], events: CombatEvent[], recovery: number) {
  for (const ally of allies) {
    if (!ally.alive || ally.maxMana <= 0) continue;
    const base = passiveRecoveryBase(ally, "mana", recovery);
    if (ally.mana >= ally.maxMana) {
      measure(ally, { key: "mana", category: "passive", amount: 0, potential: passiveRelicRecovery({ ...ally }, "breeze", base) });
      continue;
    }
    const potential = passiveRelicRecovery(ally, "breeze", base);
    const gained = grantFlatMana(ally, potential);
    measure(ally, { key: "mana", category: "passive", amount: gained, potential });
    if (gained <= 0) continue;
    events.push({
      kind: "recover",
      text: `${ally.name} draws back ${gained} mana.`,
      silent: true,
      sourceId: ally.id,
      targetId: ally.id,
      amount: gained,
      updates: [snap(ally)],
    });
  }
}

function grantFlatMana(ally: Combatant, amount: number): number {
  if (!ally.alive || amount <= 0 || ally.mana >= ally.maxMana) return 0;
  const before = ally.mana;
  ally.mana = Math.min(ally.maxMana, ally.mana + amount);
  return ally.mana - before;
}

function effectsSince(events: CombatEvent[], from: number): Pick<CardPlay, "damage" | "healing" | "barrier" | "mana"> {
  let damage = 0;
  let healing = 0;
  let barrier = 0;
  let mana = 0;
  for (const event of events.slice(from)) {
    const amount = event.amount ?? 0;
    if (event.kind === "melee" || event.kind === "magic") damage += amount;
    else if (event.kind === "heal") healing += amount;
    else if (event.kind === "block") barrier += amount;
    else if (event.kind === "recover") mana += amount;
  }
  return { damage, healing, barrier, mana };
}

function noteEcho(
  plays: CardPlay[],
  classId: ClassId | null,
  kind: CardPlay["kind"],
  rank: number | undefined,
  effect: { healing?: number; mana?: number },
  serial?: number,
) {
  if (!classId) return;
  const healing = effect.healing ?? 0;
  const mana = effect.mana ?? 0;
  if (healing <= 0 && mana <= 0) return;
  plays.push({
    classId,
    kind,
    rank: cardRank({ rank }),
    serial: serial && serial > 0 ? Math.floor(serial) : 0,
    uses: 0,
    damage: 0,
    healing,
    barrier: 0,
    mana,
  });
}

function tickTobyEchoes(allies: Combatant[], events: CombatEvent[], plays: CardPlay[]) {
  for (const ally of allies) {
    if (!ally.alive) continue;
    const queue = (ally.tobyEchoes ?? []).map((echo) => ({ ...echo }));
    if (queue.length === 0) continue;
    const done: TobyEcho[] = [];
    for (let index = 0; index < queue.length; index += 1) {
      const echo = queue[index]!;
      const remain = echo.left - 1;
      if (remain > 0) done.push({ left: remain, amount: echo.amount, classId: echo.classId, sourceId: echo.sourceId, rank: echo.rank, no: echo.no });
      ally.tobyEchoes = [...done, ...queue.slice(index + 1)];
      const gained = grantFlatMana(ally, echo.amount);
      measure(ally, { key: "mana", category: "recurring", amount: gained, potential: echo.amount, source: echo.sourceId, card: "old-toby", rank: echo.rank });
      const tail = remain > 1 ? `${remain} turns remain.` : remain === 1 ? "1 turn remains." : "Old Toby's aid ends.";
      events.push({
        kind: "recover",
        text:
          gained > 0
            ? `${ally.name} draws ${gained} mana from Old Toby. ${tail}`
            : `${ally.name}'s Old Toby returns, but mana is already full. ${tail}`,
        silent: true,
        sourceId: ally.id,
        targetId: ally.id,
        amount: gained,
        updates: [snap(ally)],
      });
      noteEcho(plays, echo.classId ?? ally.classId, "old-toby", echo.rank, { mana: gained }, echo.no);
    }
  }
}

function tickWindEchoes(allies: Combatant[], events: CombatEvent[], plays: CardPlay[]) {
  for (const ally of allies) {
    if (!ally.alive) continue;
    const queue = (ally.windEchoes ?? []).map((echo) => ({ ...echo }));
    if (queue.length === 0) continue;
    const done: WindEcho[] = [];
    for (let index = 0; index < queue.length; index += 1) {
      const echo = queue[index]!;
      const remain = echo.left - 1;
      if (remain > 0) done.push({ left: remain, amount: echo.amount, bonus: echo.bonus, rank: echo.rank, no: echo.no });
      ally.windEchoes = [...done, ...queue.slice(index + 1)];
      const gained = grantFlatMana(ally, echo.amount);
      measure(ally, { key: "mana", category: "recurring", amount: gained, potential: echo.amount, source: ally.id, card: "piercing-wind", rank: echo.rank });
      const tail = remain > 1 ? `${remain} turns remain.` : remain === 1 ? "1 turn remains." : "That wind ends.";
      events.push({
        kind: "recover",
        text:
          gained > 0
            ? `${ally.name}'s Piercing Wind draws back ${gained} mana. ${tail}`
            : `${ally.name}'s Piercing Wind returns, but mana is already full. ${tail}`,
        silent: true,
        sourceId: ally.id,
        targetId: ally.id,
        amount: gained,
        updates: [snap(ally)],
      });
      noteEcho(plays, ally.classId, "piercing-wind", echo.rank, { mana: gained }, echo.no);
    }
  }
}

function stripFallenMends(allies: Combatant[], events: CombatEvent[]) {
  const changed: Combatant[] = [];
  const names: string[] = [];
  for (const actor of allies) {
    const echoes = actor.mendEchoes ?? [];
    if (echoes.length === 0) continue;
    const kept: MendEcho[] = [];
    for (const echo of echoes) {
      const target = allies.find((unit) => unit.id === echo.targetId);
      if (target?.alive) kept.push(echo);
      else if (target && !names.includes(target.name)) names.push(target.name);
    }
    if (kept.length === echoes.length) continue;
    actor.mendEchoes = kept;
    changed.push(actor);
  }
  if (changed.length === 0) return;
  const who = names.length > 0 ? names.join(" and ") : "a fallen fighter";
  events.push({
    kind: "info",
    text: names.length === 1 ? `${who} has fallen. The mend on them is lost.` : `The mend on ${who} is lost.`,
    updates: changed.map(snap),
  });
}

function tickMendEchoes(allies: Combatant[], events: CombatEvent[], plays: CardPlay[]) {
  stripFallenMends(allies, events);
  for (const actor of allies) {
    if (!actor.alive || !isHealer(actor.classId)) continue;
    const queue = (actor.mendEchoes ?? []).map((echo) => ({ ...echo }));
    if (queue.length === 0) continue;
    const done: MendEcho[] = [];
    for (let index = 0; index < queue.length; index += 1) {
      const echo = queue[index]!;
      const target = allies.find((unit) => unit.id === echo.targetId && unit.alive);
      if (!target) {
        actor.mendEchoes = [...done, ...queue.slice(index + 1)];
        events.push({
          kind: "info",
          text: `${actor.name}'s mend was for a fighter who has fallen. It does not pass to anyone else.`,
          sourceId: actor.id,
          updates: [snap(actor)],
        });
        continue;
      }
      const remain = echo.left - 1;
      if (remain > 0) done.push({ targetId: echo.targetId, left: remain, amount: echo.amount, rank: echo.rank, no: echo.no });
      actor.mendEchoes = [...done, ...queue.slice(index + 1)];
      const tail = remain > 1 ? `${remain} turns remain.` : remain === 1 ? "1 turn remains." : "That blessing ends.";
      if (echo.amount <= 0) continue;
      const gained = applyMend(target, echo.amount);
      measure(target, { key: "heal", category: "recurring", amount: gained, potential: echo.amount, source: actor.id, card: "mend", rank: echo.rank });
      const who = target.id === actor.id ? "himself" : target.name;
      events.push({
        kind: "heal",
        text: `${gained > 0 ? `${actor.name}'s mend returns and heals ${who} for ${gained}.` : `${actor.name}'s mend returns, but ${target.id === actor.id ? actor.name : target.name} is already whole.`} ${tail}`,
        silent: true,
        sourceId: actor.id,
        targetId: target.id,
        amount: gained,
        updates: actor.id === target.id ? [snap(actor)] : [snap(target), snap(actor)],
      });
      noteEcho(plays, actor.classId, "mend", echo.rank, { healing: gained }, echo.no);
    }
  }
}

export type RoundResult = {
  agony?: AgonyState;
  events: CombatEvent[];
  stolen: number;
  pilfered: number;
  allies: Combatant[];
  enemies: Combatant[];
  retainedCards?: string[];
  elixirsConsumed?: number;
  consumed: { fighterId: string; slot: 0 | 1 }[];
  plays: CardPlay[];
  /** Party state after automatic start-of-turn recovery, before any actions resolve. */
  startAllies: Combatant[];
};

function carryBarrier(allies: Combatant[], events: CombatEvent[]) {
  const changed: Combatant[] = [];
  for (const ally of allies) {
    if (!ally.alive || ally.barrier <= 0) continue;
    ally.barrier = Math.floor(ally.barrier / 2);
    changed.push(ally);
  }
  if (changed.length === 0) return;
  const parts = changed.map((ally) => (ally.barrier > 0 ? `${ally.name} keeps ${ally.barrier} barrier` : `${ally.name}'s barrier fades`));
  events.push({
    kind: "info",
    text: `${parts.join(". ")}.`,
    updates: changed.map(snap),
  });
}

/** Insert phase announcements after complete presentation beats, without changing card resolution. */
function withElitePhaseCues(events: CombatEvent[], enemies: Combatant[]): CombatEvent[] {
  const boss = enemies.find((enemy) => enemy.eliteBossId);
  if (!boss) {
    if (!enemies.some((enemy) => enemy.oathRole)) return events;
    const board = enemies.map((enemy) => ({ ...enemy }));
    let phase = oathPhase(board);
    return events.flatMap((event, index) => {
      for (const update of event.updates) {
        const enemy = board.find((unit) => unit.id === update.id);
        if (enemy) { enemy.alive = update.alive; enemy.oathInvoked = update.oathInvoked ?? enemy.oathInvoked; }
      }
      if (events[index + 1]?.withPreviousHit) return [event];
      const current = oathPhase(board);
      if (!current || current === phase) return [event];
      phase = current;
      if (current === "The Eternal Oath" || current === "The Unprotected Lich") return [event];
      const survivor = board.find((enemy) => enemy.alive)!;
      const text = current === "The Broken Oath" ? "The Lich has fallen. His Champion is consumed by fury!"
        : "The Eternal Oath is broken. The Lich unleashes his forbidden power!";
      return [event, { kind: "info", oathCue: "transition", targetId: survivor.id, text, updates: [] }];
    });
  }
  let phase = elitePhase(boss);
  let nextPhase = phase;
  const playback: CombatEvent[] = [];
  for (const [index, event] of events.entries()) {
    playback.push(event);
    const update = event.updates.find((entry) => entry.id === boss.id);
    if (update?.alive) nextPhase = elitePhase({ ...boss, hp: update.hp });
    if (update && !update.alive) nextPhase = phase;
    if (!events[index + 1]?.withPreviousHit && phase !== nextPhase) {
      phase = nextPhase;
      playback.push({ kind: "info", eliteCue: "fracture", text: phase.message, targetId: boss.id, updates: [] });
    }
  }
  return playback;
}

export function simulateRound(
  alliesIn: Combatant[],
  enemiesIn: Combatant[],
  assignments: { fighterId: string; card: CardInst }[],
  wards: Record<string, string> = {},
  aims: Record<string, string> = {},
  level = 1,
  round = 1,
  credits = 0,
  potionUses: Record<string, { slot: 0 | 1; aim?: string }> = {},
  gifts: Record<string, string> = {},
  enemyAttackMultiplier = 1,
  enemyHpMultiplier = 1,
  ascensionCardRank?: number,
  ascensionLevel?: number,
  agony?: AgonyState,
  elixirTargets: readonly string[] = [],
): RoundResult {
  const modifiers = ascensionModifiers(ascensionLevel);
  assignments = assignments.filter(({ card }) => isPlayableCard(card.kind)).slice(0, modifiers.plays ?? assignments.length);
  if (!modifiers.combatConsumables) potionUses = {};
  const allies: Combatant[] = alliesIn.map(cloneCombatant);
  if (ascensionLevel) {
    for (const ally of allies) {
      delete ally.relicRanks;
      delete ally.relicRecovery;
    }
  }
  const enemies = enemiesIn.map((unit) => ({
    ...unit,
    asleep: unit.asleep ?? 0,
    bandit: unit.bandit ? { ...unit.bandit } : undefined,
    banditDraw: unit.banditDraw ? [...unit.banditDraw] : undefined,
    banditDiscard: unit.banditDiscard ? [...unit.banditDiscard] : undefined,
    goblin: unit.goblin ? { ...unit.goblin, waves: unit.goblin.waves?.map((wave) => ({ ...wave })) } : undefined,
    undead: unit.undead ? { ...unit.undead } : undefined,
  }));
  // Resolve all target choices against the opening formation and HP values.
  // Keeping these IDs fixed prevents earlier strikes from changing a later
  // Hero's automatic target while the round is already underway.
  const roundAims = { ...aims };
  for (const action of assignments) {
    const actor = allies.find((unit) => unit.id === action.fighterId);
    if (!actor) continue;
    const kind = action.card.kind;
    if (kind === "melee" || kind === "backstab") {
      const explicit = enemies.find((enemy) => enemy.oathRole && enemy.alive && enemy.id === aims[actor.id]);
      const target = explicit ?? pickFoe(enemies);
      if (target) roundAims[actor.id] = target.id;
    } else if (["ranged", "take-blood", "enfeeble", "root"].includes(kind)) {
      const target = rangedAim(actor, enemies, aims[actor.id]).target;
      if (target) roundAims[actor.id] = target.id;
    } else if (kind === "grappling") {
      const target = chosenFoe(enemies, aims[actor.id]);
      if (target) roundAims[actor.id] = target.id;
    }
  }
  const units = [...allies, ...enemies];
  for (const unit of units) guardBoard.set(unit, { units, round });
  for (const unit of units) if (unit.guard && !activeBodyguard(unit, units, round)) delete unit.guard;
  const smokeAtStart = new Set([...enemies, ...allies].filter((unit) => (unit.goblin?.smokeTurns ?? 0) > 0).map((unit) => unit.id));
  const burnAtStart = new Set(allies.filter((unit) => (unit.burnTurns ?? 0) > 0).map((unit) => unit.id));
  const events: CombatEvent[] = [];
  const plays: CardPlay[] = [];
  const retainedCards: string[] = [];
  let elixirsConsumed = 0;
  const seenGuardPairs = new Set<string>();
  function recordGuardRounds() {
    for (const target of units) {
      const guard = activeBodyguard(target, units, round);
      if (!guard) continue;
      const key = JSON.stringify([guard.id, target.id]);
      if (seenGuardPairs.has(key)) continue;
      seenGuardPairs.add(key);
      events.push({ kind: "info", text: "", silent: true, guardRound: { protectorId: guard.id, targetId: target.id }, updates: [] });
    }
  }
  function invokeOath() {
    const champion = enemies.find(unit => unit.oathRole === "champion" && unit.alive);
    const lich = enemies.find(unit => unit.oathRole === "lich" && unit.alive);
    if (!champion || !lich || champion.oathInvoked) return;
    if (round < OATH.invocationRound) return;
    const affected = establishGuard(champion, lich, units, round, "encounter");
    if (!affected.length) return;
    champion.oathInvoked = true;
    events.push({ kind: "info", oathCue: "invocation", sourceId: champion.id, targetId: lich.id,
      text: "The Champion invokes the Eternal Oath!", enemyResults: enemyResult(champion, "The Eternal Oath"),
      guardApplication: { protectorId: champion.id, targetId: lich.id },
      oathInvocation: { round, trigger: "scheduled", lichHp: lich.hp, championHp: champion.hp },
      updates: [snap(champion), ...affected.map(snap)] });
  }
  recordGuardRounds();
  if (round > OATH.invocationRound) invokeOath();

  const invokeAgony = (enemy: Combatant, start: number) => {
    if (!modifiers.agony || agony?.wielderId !== enemy.id) return;
    const result = countAgonyAttack(agony, enemy, events.slice(start), maximumEnemyMelee(enemy));
    agony = result.state;
    if (!result.cards) return;
    events.push({ kind: "info", sourceId: enemy.id, enemyResults: enemyResult(enemy, "Curse of Agony"), text: `${enemy.name} invokes Curse of Agony.`, agony: { kind: "invoke", cards: result.cards }, updates: [] });
    events.push({ kind: "info", text: `${result.cards.length} Curse of Agony cards fall into the discard pile.`, agony: { kind: "discard", cards: result.cards }, updates: [] });
  };
  const raisedCorpses: Combatant[] = [];
  let stolen = 0;
  const purse = { left: Math.max(0, Math.floor(credits)), taken: 0 };
  const lich = enemies.find(unit => unit.oathRole === "lich");
  const champion = enemies.find(unit => unit.oathRole === "champion");
  function startSurvivor(fromOpening: boolean) {
    if (!lich || !champion) return;
    if (champion.alive && !lich.alive && champion.oathSurvivorActions === undefined) {
      champion.oathSurvivorActions = 0;
    }
    if (lich.alive && !champion.alive && lich.oathWardStart === undefined) {
      lich.oathWardStart = round + Number(fromOpening);
      if (fromOpening) events.push({ kind: "info", sourceId: lich.id, text: "Arcane Ward surrounds the Lich.",
        oathDefenseChange: { state: "Arcane Ward", activated: true }, updates: [snap(lich)] });
    }
  }
  const legacyWard = lich?.oathWardStart === undefined;
  startSurvivor(false);
  if (lich?.alive && lich.oathWardStart !== undefined) {
    const defense = oathDefense(lich, round)!;
    const boundary = defense.remaining === OATH.wardRounds;
    const expired = boundary && round > lich.oathWardStart ? oathDefense(lich, round - 1)?.name : undefined;
    events.push({ kind: "info", sourceId: lich.id, text: boundary ? `${defense.name} protects the Lich.` : "", silent: !boundary,
      oathDefenseChange: { state: defense.name, expired, activated: Boolean(expired) || legacyWard, fullRound: true }, updates: [snap(lich)] });
  }
  const done = (): RoundResult => {
    for (const corpse of raisedCorpses) {
      if (!allies.some((unit) => unit.id === corpse.id)) allies.push(corpse);
    }
    for (const enemy of enemies) {
      if (smokeAtStart.has(enemy.id) && enemy.goblin?.smokeTurns) enemy.goblin.smokeTurns = Math.max(0, enemy.goblin.smokeTurns - 1);
      if (enemy.goblin) delete enemy.goblin.focusTargetId;
      if (enemy.rooted) {
        enemy.rooted = false;
        events.push({ kind: "info", text: `${enemy.name} breaks free of Root.`, targetId: enemy.id, updates: [snap(enemy)] });
      }
    }
    for (const ally of allies) {
      if (smokeAtStart.has(ally.id) && ally.goblin?.smokeTurns) ally.goblin.smokeTurns = Math.max(0, ally.goblin.smokeTurns - 1);
      if (ally.goblin) delete ally.goblin.focusTargetId;
      if (!ally.sheltered) continue;
      ally.sheltered = false;
      ally.stunned = false;
    }
    for (const ally of allies) delete ally.gustBonus;
    if (!champion?.alive && champion) champion.oathMarkedId = null;
    if (!living(allies).length || !living(enemies).length) {
      for (const unit of units) {
        delete unit.guard;
        if (!unit.protections?.length) continue;
        removeProtections(unit, round);
        events.push({ kind: "info", text: "", silent: true, updates: [snap(unit)] });
      }
    } else {
      for (const unit of units) {
        if (unit.guard && !activeBodyguard(unit, units, round + 1)) delete unit.guard;
        if (unit.protections?.length) unit.protections = activeProtections(unit, round + 1);
      }
    }
    return { agony, elixirsConsumed, retainedCards, events: withElitePhaseCues(events, enemiesIn), stolen, pilfered: purse.taken, allies, enemies, consumed, plays, startAllies };
  };

  restoreMana(allies, events, modifiers.mpRecovery);
  for (const ally of allies) {
    const bonus = Math.max(0, ...(ally.windEchoes ?? []).map((echo) => echo.bonus));
    if (bonus > 0) ally.gustBonus = bonus;
  }
  tickWindEchoes(allies, events, plays);
  tickTobyEchoes(allies, events, plays);
  tickMendEchoes(allies, events, plays);
  const startAllies = allies.map(cloneCombatant);

  throwGoblinNets(enemies, allies, events);
  throwGoblinNets(allies.filter((unit) => unit.alive && unit.raisedFromId), enemies, events);
  const missed = new Set<string>();
  for (const ally of allies) {
    if (!ally.alive || !ally.stunned) continue;
    ally.stunned = false;
    missed.add(ally.id);
    events.push({
      kind: "info",
      text: ally.tangled ? `${ally.name} is tangled in a net and misses the turn.` : `${ally.name} is stunned and misses the turn.`,
      sourceId: ally.id,
      updates: [snap(ally)],
    });
    ally.tangled = false;
  }

  const taunters = new Set<string>();
  const grappledTargets = new Set<string>();
  const gains: { id: string; amount: number }[] = [];
  const consumed: { fighterId: string; slot: 0 | 1 }[] = [];

  const resolveCard = (actor: Combatant, card: CardInst) => {
    const start = events.length;
    if (card.kind === "bodyguard") {
      const target = allies.find(unit => unit.id === gifts[actor.id] && !unit.raisedFromId);
      if (!actor.classId || !cardUsableBy(card.kind, actor.classId) || !canGuard(actor, target, units, round) || actor.mana < BODYGUARD.mana || !living(enemies).length) {
        retainedCards.push(card.uid);
        events.push({ kind: "info", text: "Bodyguard needs a valid living ally and 50 mana. The card was kept.", sourceId: actor.id, updates: [] });
        return 0;
      }
      payMana(actor, BODYGUARD.mana, events, BODYGUARD.name);
      const affected = establishGuard(actor, target, units, round, "timed");
      const event: CombatEvent = { kind: "info", oathCue: "guard", sourceId: actor.id, targetId: target.id,
        avatarAction: "block", text: `${actor.name} protects ${target.name} for four rounds.`, guardApplication: { protectorId: actor.id, targetId: target.id },
        updates: [snap(actor), ...affected.map(snap)] };
      events.push(event);
      cardActions.set(event, { fighter: actor.id, card: card.kind, rank: 1, used: true });
      recordGuardRounds();
      return 0;
    }
    const result = resolveAlly(actor, card, allies, enemies, events, wards, roundAims, gifts, taunters, gains, raisedCorpses, ascensionCardRank, modifiers);
    const emitted = events.slice(start);
    const used = emitted.some((event) => event.kind !== "info" || event.missed || event.exhaustedCardUid
      || event.updates.some((unit) => unit.rooted || measurements(unit).some((entry) => entry.key === "spent"))
      || event.text.includes("resists Root")
      || event.text.includes("mana is spent") || event.text.includes("mana is still spent"));
    for (const event of emitted) {
      cardActions.set(event, { fighter: actor.id, card: card.kind,
        rank: combatCardRank(card, actor.characterLevel ?? 1, ascensionCardRank), used: used && event === emitted[0] });
    }
    startSurvivor(true);
    return result;
  };

  function protect(target: Combatant, kind: keyof typeof PROTECTIONS, source: Combatant) {
    const previous = applyProtection(target, kind, source.id, round);
    if (previous) measure(target, { key: "protectionLost", amount: previous.throughRound - round + 1,
      source: previous.sourceId, protectionKind: kind });
    const effect = PROTECTIONS[kind];
    const event: CombatEvent = { kind: "info", sourceId: source.id, targetId: target.id,
      protectionCue: kind, protectionUse: { kind, refreshed: Boolean(previous) },
      text: kind === ELIXIR.id ? `${target.name} drinks ${effect.name}.` : `${source.name} casts ${effect.name} on ${target.name}.`,
      updates: source === target ? [snap(target)] : [snap(source), snap(target)] };
    events.push(event);
    return event;
  }

  if (modifiers.combatConsumables) {
    for (const id of new Set(elixirTargets)) {
      const target = allies.find(unit => unit.id === id && unit.alive && !unit.raisedFromId);
      if (!target) continue;
      protect(target, ELIXIR.id, target);
      elixirsConsumed++;
    }
  }
  for (const { fighterId, card } of assignments) {
    if (!isSupportCard(card.kind)) continue;
    const source = allies.find(unit => unit.id === fighterId && unit.alive && !missed.has(unit.id));
    if (!source) continue;
    const target = allies.find(unit => unit.id === gifts[fighterId] && unit.alive);
    const effect = SUPPORT_CARDS[card.kind];
    if (!target || !source.classId || !cardUsableBy(card.kind, source.classId) || source.mana < effect.mana) {
      retainedCards.push(card.uid);
      events.push({ kind: "info", sourceId: fighterId, text: `${effect.name} needs a living ally and ${effect.mana} mana. The card was kept.`, updates: [] });
      continue;
    }
    payMana(source, effect.mana, events, effect.name);
    const event = protect(target, card.kind, source);
    cardActions.set(event, { fighter: source.id, card: card.kind, rank: 1, used: true });
    plays.push({ classId: source.classId, kind: card.kind, rank: 1, serial: card.no || 0, uses: 1,
      damage: 0, healing: 0, barrier: 0, mana: 0 });
  }
  for (const target of allies) {
    for (const effect of activeProtections(target, round)) {
      events.push({ kind: "info", silent: true, text: "", targetId: target.id, protectionRound: effect, updates: [] });
    }
  }

  // Root lands before any enemy action, including the opening Bum Rush.
  const rootActions = [...assignments]
    .filter((action) => action.card.kind === "root")
    .sort((a, b) => (allies.find((unit) => unit.id === a.fighterId)?.slot ?? 9) - (allies.find((unit) => unit.id === b.fighterId)?.slot ?? 9));
  for (const action of rootActions) {
    const actor = allies.find((unit) => unit.id === action.fighterId);
    if (!actor?.alive || missed.has(actor.id) || living(enemies).length === 0) continue;
    const start = events.length;
    stolen += resolveCard(actor, action.card);
    stripFallenMends(allies, events);
    if (actor.classId) plays.push({ classId: actor.classId, kind: action.card.kind, rank: cardRankForKind(action.card.kind, action.card.rank), serial: action.card.no || 0, uses: 1, ...effectsSince(events, start) });
  }

  if (round === 1) {
    for (const enemy of living(enemies)) {
      if (enemy.bandit?.ability !== "rush") continue;
      if (living(allies).length === 0) break;
      const start = events.length;
      banditStrike(enemy, allies, events, purse, level, "special");
      invokeAgony(enemy, start);
    }
  }

  const ordered = [...assignments].sort((a, b) => {
    const left = allies.find((unit) => unit.id === a.fighterId);
    const right = allies.find((unit) => unit.id === b.fighterId);
    return (left?.slot ?? 9) - (right?.slot ?? 9);
  });
  const actorIds = new Set<string>([...ordered.map((action) => action.fighterId), ...Object.keys(potionUses)]);
  const acting = [...actorIds].sort((a, b) => {
    const left = allies.find((unit) => unit.id === a);
    const right = allies.find((unit) => unit.id === b);
    return (left?.slot ?? 9) - (right?.slot ?? 9);
  });

  // Grappling resolves after recovery and opening rushes, before any Hero's
  // ordinary action, so attacks from behind the Tank see the pulled foe.
  for (const action of ordered.filter((entry) => entry.card.kind === "grappling")) {
    const actor = allies.find((unit) => unit.id === action.fighterId);
    if (!actor?.alive || missed.has(actor.id) || living(enemies).length === 0) continue;
    const intended = chosenFoe(enemies, roundAims[actor.id]);
    const target = intended ? directRecipient(intended, "direct", actor.melee).target : undefined;
    const priorSlot = target?.slot;
    const start = events.length;
    stolen += resolveCard(actor, action.card);
    if (target?.alive && target.slot === 1 && priorSlot !== 1) grappledTargets.add(target.id);
    stripFallenMends(allies, events);
    if (actor.classId) plays.push({ classId: actor.classId, kind: action.card.kind, rank: cardRankForKind(action.card.kind, action.card.rank), serial: action.card.no || 0, uses: 1, ...effectsSince(events, start) });
  }

  // A successful pull changes the front line seen by queued automatic melee.
  // Preserve any explicitly aimed Elite Boss attacks and all other locked targets.
  if (grappledTargets.size) {
    const front = pickFoe(enemies);
    for (const { fighterId, card } of ordered) {
      if (card.kind !== "melee" && card.kind !== "backstab") continue;
      const explicit = enemies.some((enemy) => enemy.oathRole && enemy.id === aims[fighterId]);
      if (!explicit && front) roundAims[fighterId] = front.id;
    }
  }

  for (const fighterId of acting) {
    if (living(allies).length === 0) break;
    const actor = allies.find((unit) => unit.id === fighterId);
    if (!actor || !actor.alive || missed.has(actor.id)) continue;
    const use = potionUses[fighterId];
    const potion = use ? actor.backpack?.[use.slot] : null;
    if (use && potion) {
      const spent = drinkPotion(actor, potion, use.aim, enemies, events);
      if (spent) {
        const pack: [PotionId | null, PotionId | null] = [actor.backpack?.[0] ?? null, actor.backpack?.[1] ?? null];
        pack[use.slot] = null;
        actor.backpack = pack;
        consumed.push({ fighterId, slot: use.slot });
      }
    }
    const action = ordered.find((entry) => entry.fighterId === fighterId);
    if (!action) continue;
    if (action.card.kind === "root") continue;
    if (action.card.kind === "grappling" || isSupportCard(action.card.kind)) continue;
    const from = events.length;
    stolen += resolveCard(actor, action.card);
    if (events.length === from) {
      const reason = living(enemies).length === 0 ? "the battle is already won" : "there is no available target";
      events.push({ kind: "info", text: `${actor.name}'s turn with ${CARD_INFO[action.card.kind].name} passes; ${reason}.`, sourceId: actor.id, updates: [snap(actor)] });
    }
    stripFallenMends(allies, events);
    if (actor.classId && action.card.kind !== "fear" && !retainedCards.includes(action.card.uid)) {
      plays.push({
        classId: actor.classId,
        kind: action.card.kind,
        rank: cardRankForKind(action.card.kind, action.card.rank),
        serial: action.card.no || 0,
        uses: 1,
        ...effectsSince(events, from),
      });
    }
  }

  const thickened = events.length;
  thickenTaunts(allies, taunters, gains, events);
  for (const event of events.slice(thickened)) {
    if (event.kind !== "block" || !event.sourceId) continue;
    const actor = allies.find((unit) => unit.id === event.sourceId);
    const action = ordered.find((entry) => entry.fighterId === event.sourceId && entry.card.kind === "taunt");
    if (!actor?.classId || !action) continue;
    cardActions.set(event, { fighter: actor.id, card: "taunt",
      rank: combatCardRank(action.card, actor.characterLevel ?? 1, ascensionCardRank), used: false });
    plays.push({
      classId: actor.classId,
      kind: "taunt",
      rank: cardRankForKind(action.card.kind, action.card.rank),
      serial: action.card.no || 0,
      uses: 0,
      damage: 0,
      healing: 0,
      barrier: event.amount ?? 0,
      mana: 0,
    });
  }

  if (living(enemies).length === 0 || living(allies).length === 0) return done();

  const guarded = enemies.filter((unit) => unit.barrier > 0);
  if (guarded.length > 0) {
    for (const unit of guarded) unit.barrier = 0;
    events.push({
      kind: "info",
      text: "Enemy barriers fall away.",
      updates: guarded.map(snap),
    });
  }

  for (const enemy of living(enemies).filter((unit) => unit.goblin?.id === "grukk")) {
    if (Math.random() < GOBLIN_SPECIAL_CHANCE) goblinFocus(enemy, allies, enemies, events);
  }

  startSurvivor(true);
  const enemyTurns = living(enemies);
  // The Champion's scheduled turn precedes the Lich's regardless of formation.
  if (enemyTurns[0]?.oathRole === "lich" && enemyTurns[1]?.oathRole === "champion") {
    [enemyTurns[0], enemyTurns[1]] = [enemyTurns[1], enemyTurns[0]];
  }
  for (const enemy of enemyTurns) {
    if (living(allies).length === 0) break;
    if (enemy.oathRole) {
      resolveOathEnemy(enemy, allies, enemies, events, taunters);
      stripFallenMends(allies, events);
      continue;
    }
    if (enemy.eliteBossId) {
      const attack = eliteAction(enemy.eliteBossId, round);
      const target = closestFighter(allies, taunters);
      const targets = attack.area ? living(allies) : target ? [target] : [];
      if (targets.length) {
        events.push({
          kind: "info", eliteAction: attack.key, eliteCue: "windup", sourceId: enemy.id,
          targetId: attack.area ? undefined : target?.id,
          text: attack.area ? "The Colossus raises both fists." : `${enemy.name} aims ${attack.name} at ${target?.name}.`,
          updates: [],
        });
      }
      for (const [index, fighter] of targets.entries()) {
        const start = events.length;
        pushStrike(events, enemy, fighter, "melee", eliteAttackPower(enemy, attack.key), attack.name, undefined, attack.area ? "area" : "direct");
        for (const event of events.slice(start)) {
          event.eliteAction = attack.key;
          if (index > 0) {
            event.withPreviousHit = true;
            for (const result of event.enemyResults ?? []) result.uses = 0;
          }
        }
      }
      if (eliteAction(enemy.eliteBossId, round + 1).area && living(allies).length) {
        events.push({ kind: "info", eliteCue: "tremor", text: "The earth begins to tremble…", sourceId: enemy.id, updates: [] });
      }
      stripFallenMends(allies, events);
      continue;
    }
    if (enemy.stunned) {
      const tangled = enemy.tangled;
      enemy.stunned = false;
      enemy.tangled = false;
      events.push({ kind: "info", text: tangled ? `${enemy.name} is tangled and misses the turn.` : `${enemy.name} is stunned and misses the turn.`, sourceId: enemy.id, updates: [snap(enemy)] });
      continue;
    }
    if (round === 1 && enemy.bandit?.ability === "rush") continue;
    const start = events.length;
    if (enemy.bandit) banditStrike(enemy, allies, events, purse, level, undefined, taunters);
    else if (enemy.goblin) {
      if (enemy.goblin.id === "grukk" && enemy.goblin.focusTargetId) continue;
      goblinStrike(enemy, allies, enemies, events, taunters, level);
    }
    else if (enemy.undead) undeadStrike(enemy, allies, enemies, events, taunters, level);
    else resolveEnemy(enemy, allies, enemies, events, taunters);
    invokeAgony(enemy, start);
    stripFallenMends(allies, events);
  }

  for (const corpse of living(allies).filter((unit) => unit.raisedFromId)) {
    if (living(enemies).length === 0) break;
    if (corpse.goblin?.id === "grukk" && Math.random() < GOBLIN_SPECIAL_CHANCE) goblinFocus(corpse, enemies, allies, events);
    if (corpse.bandit) banditStrike(corpse, enemies, events, { left: 0, taken: 0 }, level, undefined, new Set());
    else if (corpse.goblin) goblinStrike(corpse, enemies, allies, events, new Set(), level);
    else if (corpse.undead) undeadStrike(corpse, enemies, allies, events, new Set(), level, modifiers.barrier);
    else resolveEnemy(corpse, enemies, allies, events, new Set(), modifiers.barrier);
  }

  for (const enemy of enemies) {
    if ((enemy.weakenedTurns ?? 0) <= 0) continue;
    enemy.weakenedTurns = Math.max(0, enemy.weakenedTurns! - 1);
    events.push({
      kind: "info",
      text: enemy.weakenedTurns > 0
        ? `${enemy.name} has ${enemy.weakenedTurns} turns of weakened attacks remaining.`
        : `${enemy.name} recovers its full attack strength.`,
      targetId: enemy.id,
      updates: [snap(enemy)],
    });
  }

  if (living(allies).length === 0) return done();

  callBackup(enemies, events, round, level, enemyAttackMultiplier, enemyHpMultiplier);
  callGoblinChanceBackups(enemies, events, round, level, enemyAttackMultiplier, enemyHpMultiplier);
  // Threshold waves arrive after the enemy phase, so a kill during the Hero phase
  // brings reinforcements in on the turn transition instead of mid-action.
  callGoblinThresholdWaves(enemies, events, level, enemyAttackMultiplier, enemyHpMultiplier);
  reformRanks(enemies, events);
  for (const id of grappledTargets) {
    const target = enemies.find((unit) => unit.id === id && unit.alive);
    if (!target || isBossCorpse(target) || target.slot === 1) continue;
    const oldSlot = target.slot;
    for (const foe of living(enemies).filter((unit) => unit.id !== target.id && unit.slot < oldSlot).sort((a, b) => b.slot - a.slot)) foe.slot += 1;
    target.slot = 1;
    events.push({ kind: "info", text: `${target.name} remains at the front after the enemy line shifts.`, targetId: target.id, updates: living(enemies).map(snap) });
  }

  for (const ally of allies) {
    if (!ally.alive || (ally.bleed ?? 0) <= 0) continue;
    const tick = ally.bleed ?? 0;
    const before = ally.hp;
    ally.hp = Math.max(0, ally.hp - tick);
    if (ally.hp <= 0) {
      ally.hp = 0;
      ally.alive = false;
      ally.barrier = 0;
      ally.bleed = 0;
      ally.bleedTurns = 0;
      ally.mendEchoes = [];
      ally.windEchoes = [];
      ally.tobyEchoes = [];
    } else {
      ally.bleed = tick - 1;
      ally.bleedTurns = ally.bleed;
    }
    const left = ally.bleed ?? 0;
    events.push({
      kind: "melee",
      text: ally.alive
        ? `${ally.name} bleeds for ${tick}.${left > 0 ? ` Bleed is now ${left}.` : " The bleeding stops."}`
        : `${ally.name} bleeds for ${tick} and falls.`,
      targetId: ally.id,
      amount: tick,
      enemyResults: ailmentDamage(ally, "bleed", before - ally.hp),
      updates: [snap(ally)],
    });
  }
  stripFallenMends(allies, events);

  for (const ally of allies) {
    const rot = ally.rot ?? 0;
    if (!ally.alive || rot <= 0) continue;
    const result = applyDamage(ally, rot);
    if (ally.alive) ally.rot = rot + 1;
    events.push({
      kind: "magic",
      text: ally.alive
        ? `${ally.name} takes ${result.dealt} HP damage from Rot. Rot rises to ${ally.rot}.`
        : `${ally.name} takes ${result.dealt} HP damage from Rot and falls.`,
      targetId: ally.id,
      amount: result.dealt,
      absorbed: result.absorbed,
      enemyResults: ailmentDamage(ally, "rot", result.dealt),
      updates: [snap(ally)],
    });
  }

  for (const ally of allies) {
    if (!ally.alive || (ally.infection ?? 0) <= 0) continue;
    const tick = (ally.infection ?? 0) * GOBLIN_INFECTION_DAMAGE;
    const result = applyDamage(ally, tick);
    events.push({ kind: "magic", enemyResults: ailmentDamage(ally, "infection", result.dealt), text: ally.alive ? `${ally.name} suffers ${tick} infection damage (${ally.infection} stacks).` : `${ally.name} succumbs to ${tick} infection damage.`, targetId: ally.id, amount: result.dealt, absorbed: result.absorbed, updates: [snap(ally)] });
  }
  for (const ally of allies) {
    if (!ally.alive || !burnAtStart.has(ally.id) || (ally.burnTurns ?? 0) <= 0) continue;
    const result = applyDamage(ally, GOBLIN_BURN_DAMAGE);
    ally.burnTurns = Math.max(0, (ally.burnTurns ?? 0) - 1);
    events.push({ kind: "magic", enemyResults: ailmentDamage(ally, "burnTurns", result.dealt), text: ally.alive ? `${ally.name} burns for ${result.dealt} damage.${ally.burnTurns ? ` ${ally.burnTurns} turns of fire remain.` : " The flames die out."}` : `${ally.name} burns for ${result.dealt} damage and falls.`, targetId: ally.id, amount: result.dealt, absorbed: result.absorbed, updates: [snap(ally)] });
  }

  if (living(allies).length === 0) return done();

  for (const ally of allies) {
    if (!ally.alive) continue;
    const base = passiveRecoveryBase(ally, "hp", modifiers.hpRecovery);
    if (ally.hp >= ally.maxHp) {
      measure(ally, { key: "heal", category: "passive", amount: 0, potential: passiveRelicRecovery({ ...ally }, "blood", base) });
      continue;
    }
    const potential = passiveRelicRecovery(ally, "blood", base);
    const gained = applyMend(ally, potential);
    measure(ally, { key: "heal", category: "passive", amount: gained, potential });
    if (gained <= 0) continue;
    events.push({
      kind: "recover",
      text: `${ally.name} recovers ${gained}.`,
      silent: true,
      sourceId: ally.id,
      targetId: ally.id,
      amount: gained,
      updates: [snap(ally)],
    });
  }

  tickFortitude(allies, events);
  carryBarrier(allies, events);
  invokeOath();
  return done();
}
