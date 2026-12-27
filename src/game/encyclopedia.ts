import { OATH, makeOathEnemies, oathPhase, oathPower } from "./eternalOath";
import { COLOSSUS, eliteAttackPower, type EliteBossAction } from "./eliteBoss";
import { agonyDamage } from "./ascensionAgony";
import { ascensionModifiers, scaleCombatValue } from "./ascensionModifiers";
import { banditAttackDeck } from "./bandits";
import { banditBlow, damageAfterArmor, levelScaledAilment, maximumEnemyMelee, passiveRecoveryBase, undeadBlow, undeadSpecialChance, SPIRE_RULES, UNDEAD_RULES, weakenedPower } from "./combat";
import { COMBAT_OUTCOME_RULES, exceptionalChance, ordinaryBounds } from "./combatOutcomes";
import { bloodHealingPotential, bloodTransferPotential, tauntBarrierBonus, cardBarrierPower, cardDamagePower, cardManaCost, cardUsableBy, castsWithRanged, directMendPower, combatCardRank, FACTION_LEVEL, fearAdjusted, isHealer, oldTobyRecovery, windManaRestoration, WIND_FOLLOWUP_TURNS } from "./data";
import { goblinShotgunDamage, GOBLIN_BURN_DAMAGE, GOBLIN_CAPTAIN_BACKUP_CHANCE, GOBLIN_INFECTION_DAMAGE, GOBLIN_NON_TANK_CHANCE, GOBLIN_SACRIFICE_HEAL, GOBLIN_SMOKE_MISS_CHANCE, GOBLIN_SPECIAL_CHANCE, GOBLIN_INVOKE_INFECTION_CHANCE } from "./goblins";
import { combatRelicBase } from "./relics";
import type { CardInst, Combatant, FactionId } from "./types";

type EnemyAbility = {
  name: string;
  detail: string;
  damage?: number;
  type?: "Melee" | "Ranged" | "All exposed fighters" | "All living fighters" | "First two living fighters";
  healing?: number;
  barrier?: number;
  frequency?: string;
};

const percent = (chance: number) => `${Number((100 * chance).toFixed(2))}%`;
const nearest = "Targets the closest exposed fighter, or an eligible taunt.";
const hit = (name: string, damage: number, type: EnemyAbility["type"], detail = nearest, frequency?: string): EnemyAbility =>
  ({ name, damage, type, detail, frequency });

export function enemyClass(enemy: Combatant) {
  if (enemy.eliteBossId || enemy.oathRole) return "Elite Boss";
  const tier = enemy.bandit?.tier ?? enemy.goblin?.tier ?? enemy.undead?.tier;
  return tier === "boss" || enemy.ai === "boss" ? "Boss"
    : tier === "captain" || tier === "officer" ? "Officer / Captain"
    : tier === "pro" || tier === "professional" ? "Professional" : "Regular";
}

export function enemyAvoidance(enemy: Combatant): number {
  return enemy.goblin?.smokeTurns ? GOBLIN_SMOKE_MISS_CHANCE : 0;
}

/** Describe actions per use. Frequencies are conditional on being able to act. */
export function enemyAbilities(enemy: Combatant, faction: FactionId, level: number, current = false, roster?: Combatant[]): EnemyAbility[] {
  const attack = (name: string, damage: number, type: EnemyAbility["type"], detail?: string, frequency?: string) =>
    hit(name, weakenedPower(enemy, damage), type, detail, frequency);
  if (enemy.oathRole) {
    const board = roster ?? makeOathEnemies();
    const rotation = enemy.oathRole === "champion" && oathPhase(board) === "The Broken Oath"
      ? OATH.brokenCycle : OATH[enemy.oathRole].cycle;
    return [...new Set(rotation)].map((key): EnemyAbility => {
      const definition = OATH.attacks[key];
      const frequency = `Cycle actions ${rotation.flatMap((action, index) => key === action ? [index + 1] : []).join(", ")} of 5`;
      if (key === "mark") return { name: definition.name, frequency, detail: "Marks a rear fighter two rounds before Vengeful Strike. It marks the front fighter if alone." };
      if (key === "vengeful") return attack(definition.name, oathPower(key, board), "Melee", "Physical damage to the marked fighter. Guard can intercept. A lost mark cancels the strike.", frequency);
      if (key === "siphon") return { name: definition.name, frequency, detail: "Removes 15% of the greatest current MP reserve, rounded to the nearest point. Ties are random. Shadow Bolt replaces it when no mana is available." };
      if (key === "restoration") {
        if (!board.some((unit) => unit.oathRole === "champion" && unit.alive)) {
          return attack("Shadow Bolt (replaces Restoration)", oathPower("bolt", board), "Ranged", OATH.attacks.bolt.target, frequency);
        }
        return { name: definition.name, frequency, healing: definition.power, detail: "Heals the living Champion only. Excess is wasted." };
      }
      return attack(definition.name, oathPower(key, board), key === "cleave" ? "First two living fighters" : key === "decay" ? "All living fighters" : key === "bolt" ? "Ranged" : "Melee", definition.target, frequency);
    });
  }
  if (enemy.eliteBossId) {
    const boss = COLOSSUS;
    return Object.entries(boss.attacks).map(([key, action]) => attack(
      action.name, eliteAttackPower(enemy, key as EliteBossAction), action.area ? "All living fighters" : "Melee",
      action.area ? "Taunt does not redirect Earthshatter. Defenses apply separately to each fighter." : nearest,
      `Cycle rounds ${boss.cycle.flatMap((entry, index) => entry === key ? [index + 1] : []).join(", ")} of ${boss.cycle.length}`,
    ));
  }
  const ailment = levelScaledAilment(level, FACTION_LEVEL[faction]);
  if (enemy.bandit) {
    const deck = banditAttackDeck(enemy.bandit);
    const notes: Record<string, string> = {
      dirt: "Stuns for one turn if HP damage lands with none absorbed.",
      knife: "Prioritizes non-tanks when available.",
      bleed: `Any HP-damaging strike adds ${ailment} Bleed. Bleed ticks each turn and drops by one.`,
      pilfer: "Steals 2% of remaining credits on an HP hit. The purse is recovered on victory.",
      rush: "Acts before the fighters in the opening round, then draws from its attack deck.",
    };
    const abilities = [...new Set(deck)].map((play) => {
      const blow = banditBlow(enemy, play);
      const about = notes[enemy.bandit!.ability];
      return attack(blow.label, blow.power, blow.ranged ? "Ranged" : "Melee",
        play === "special" || enemy.bandit!.ability === "bleed" ? about ?? nearest : nearest,
        `${deck.filter((entry) => entry === play).length} of ${deck.length} cards per shuffled cycle`);
    });
    if (enemy.bandit.backupEvery) abilities.push({
      name: "Call Backup", detail: "Calls a rank-and-file Bandit if there is room.", frequency: `Every ${enemy.bandit.backupEvery} rounds`,
    });
    return abilities;
  }

  if (enemy.goblin) {
    const { id, waves } = enemy.goblin;
    const chance = id === "soothsayer" ? GOBLIN_INVOKE_INFECTION_CHANCE : GOBLIN_SPECIAL_CHANCE;
    const special = `${percent(chance)} per action`;
    const targeting = id === "skirmisher" ? `${percent(GOBLIN_NON_TANK_CHANCE)} chance to prefer an exposed non-tank. Otherwise targets the closest eligible fighter.` : nearest;
    const infection = id === "soothsayer" ? ` An HP hit adds one Infection stack, worth ${GOBLIN_INFECTION_DAMAGE} damage each turn.` : "";
    const normal = "Equal melee and ranged odds when no replacement special is used.";
    const abilities = [
      attack("Melee Attack", enemy.melee, "Melee", targeting + infection, normal),
      attack("Ranged Attack", enemy.cast, "Ranged", targeting + infection, normal),
    ];
    if (id === "cutthroat") abilities.push(attack("Backstab", maximumEnemyMelee(enemy), "Melee", nearest, special));
    if (id === "trapper") abilities.push({ name: "Net", detail: "A random exposed fighter misses their action. Barrier does not prevent it.", frequency: `${percent(chance)} at turn start` });
    if (id === "shaman") abilities.push({ name: "Mend", healing: enemy.healPower, detail: "Heals the most wounded living Goblin. No effect if all are at full HP.", frequency: special });
    if (id === "soothsayer") abilities.push({ name: "Infect", detail: `Adds one stack without a damage roll. Each stack ticks for ${GOBLIN_INFECTION_DAMAGE} damage per turn. Mend can remove stacks.`, frequency: special });
    if (id === "guntak") abilities.push(attack("Shotgun", goblinShotgunDamage(enemy.cast), "All living fighters", "Damage shown for each fighter hit.", special));
    if (id === "grukk") abilities.push({ name: "Focus", detail: "The warband targets one randomly chosen living fighter this turn if eligible. Replaces Grukk’s own attack when a target is marked.", frequency: `${percent(chance)} before enemy attacks` });
    if (id === "varkish") abilities.push({ name: "Sacrifice", healing: GOBLIN_SACRIFICE_HEAL, detail: "Sacrifices a living Goblin in an adjacent slot to heal itself.", frequency: special });
    if (id === "driggs") {
      abilities.push({ name: "Smoke Screen", detail: `The warband gains ${percent(GOBLIN_SMOKE_MISS_CHANCE)} avoidance against fighter strikes for one turn.`, frequency: special });
      abilities.push(attack("Fireball", enemy.cast, "Ranged", `Burns the target for ${GOBLIN_BURN_DAMAGE} at each of the next three turn ends. Mend extinguishes it.`, special));
    }
    const backup = id === "warboss" || id === "elder" ? GOBLIN_CAPTAIN_BACKUP_CHANCE
      : id === "shaman" || id === "soothsayer" ? GOBLIN_SPECIAL_CHANCE : 0;
    if (backup) abilities.push({ name: "Call Backup", detail: "Calls one rank-and-file Goblin into an open slot.", frequency: `${percent(backup)} per round` });
    if (waves?.some((wave) => !wave.fired)) abilities.push({
      name: "Encounter Reinforcements", detail: waves.filter((wave) => !wave.fired).map((wave) => `${wave.amount} at ${wave.at} Goblin defeats`).join(" · "),
    });
    return abilities;
  }

  if (enemy.undead) {
    const { id } = enemy.undead;
    const chance = undeadSpecialChance(enemy);
    const special = `${percent(chance)} per action`;
    const usual = undeadBlow(enemy, false);
    const rot = id === "rotting-zombie" || id === "plaguebearer"
      ? ` An HP hit adds ${ailment} Rot. It ticks and grows by one each turn until treated.` : "";
    const abilities = [attack(usual.label, usual.power, usual.kind === "melee" ? "Melee" : "Ranged", nearest + rot)];
    const rule = UNDEAD_RULES;
    if (id === "unhallowed") {
      const healing = enemy.healPower || rule.restorationHeal;
      abilities.push({ name: "Unholy Restoration", healing, barrier: Math.round(healing * rule.restorationWard), detail: `Affects every other living enemy. Each ward is capped at ${percent(rule.restorationCap)} of that enemy’s max HP.`, frequency: special });
    } else if (id === "grave-abomination") {
      abilities.push({ name: "Unholy Ground", healing: rule.groundHeal, barrier: rule.groundWard, detail: `Self-heal and ward. Ward is capped at ${percent(rule.groundCap)} of max HP.`, frequency: special });
    } else if (id === "gravebound") {
      abilities.push({ name: "Unholy Ground", barrier: rule.graveboundWard, detail: `Self-ward capped at ${percent(rule.graveboundCap)} of max HP.`, frequency: special });
    } else if (id === "banshee") {
      abilities.push(attack("Wail", Math.round(enemy.cast * rule.wailPower), "All exposed fighters", "Damage is per fighter. An HP hit inflicts Fear once. Play the fighter’s Fear card to remove it.", special));
    } else {
      const blow = undeadBlow(enemy, true);
      const drains = blow.action === "consumeSoul" || blow.action === "lifeSiphon" || blow.action === "soulHarvest";
      const detail = drains ? `Heals for ${percent(rule.drain)} of actual HP damage.` + (id === "soul-tyrant" ? " Each use adds a charge, increasing subsequent Soul Harvest damage." : "")
        : nearest + rot;
      const alternating = id === "skeletal-archer" || id === "ancient";
      if (alternating) {
        for (const graveMarked of [false, true]) {
          const move = undeadBlow({ ...enemy, undead: { ...enemy.undead, graveMarked } }, true);
          const next = Boolean(enemy.undead.graveMarked) === graveMarked;
          abilities.push(attack(move.label, move.power, "Ranged",
            (graveMarked ? `An HP hit adds ${ailment} Bleed. ` : "") + "Alternates with the other special."
              + (current && next ? " Next special in this encounter." : ""), special));
        }
      } else if (blow.action === "rotGrab" || blow.action === "graveDust" || drains || blow.power !== usual.power || blow.kind !== usual.kind) {
        abilities.push(attack(blow.label, blow.power, blow.kind === "melee" ? "Melee" : "Ranged", detail, special));
      }
    }
    return abilities;
  }

  if (enemy.ai === "hex") return [
    attack("Spell", enemy.cast, "Ranged", nearest, "When no living enemy can be knitted"),
    { name: "Knit", healing: enemy.healPower, detail: `Heals the living enemy with the lowest HP percentage at or below ${percent(SPIRE_RULES.knitThreshold)}.`, frequency: "Conditional" },
  ];
  const abilities = [attack("Strike", enemy.melee, "Melee")];
  if (enemy.ai === "guard" || enemy.ai === "boss") abilities.push({
    name: "Brace", barrier: enemy.blockPower, detail: `Guards at or below ${percent(SPIRE_RULES.braceThreshold)} HP, with a turn between braces.`, frequency: "Conditional",
  });
  return abilities;
}

export function agonyCardPower(enemy: Combatant) {
  return agonyDamage(maximumEnemyMelee(enemy));
}

export function appliedEnemyDamage(power: number, target: Combatant, barrier = 0) {
  return Math.max(0, damageAfterArmor(power, target.armor) - barrier);
}

export function recoveryEstimate(unit: Combatant, pool: "hp" | "mana", level?: number) {
  const modifiers = ascensionModifiers(level);
  const base = passiveRecoveryBase(unit, pool, pool === "hp" ? modifiers.hpRecovery : modifiers.mpRecovery);
  return { base, average: combatRelicBase(unit, pool === "hp" ? "blood" : "breeze", base) };
}

function outcomeAverage(low: number, high: number, dexterity: number, apply: (power: number) => number) {
  const chance = exceptionalChance(dexterity);
  const { bonus, critical, legendary } = COMBAT_OUTCOME_RULES.exceptional;
  const shareTotal = bonus.share + critical.share + legendary.share;
  // Integrate rounded/mitigated rolls with deterministic midpoint samples.
  const samples = low === high ? 1 : 128;
  let ordinary = 0;
  let expected = 0;
  for (let i = 0; i < samples; i++) {
    const roll = low + (high - low) * (i + .5) / samples;
    const normal = apply(roll);
    ordinary += normal;
    expected += normal * (1 - chance) + (chance / shareTotal) * (
      bonus.share * apply(roll * bonus.multiplier) + critical.share * apply(roll * critical.multiplier)
      + legendary.share * apply(roll * legendary.multiplier));
  }
  return { ordinary: ordinary / samples, expected: expected / samples };
}

export function compareCard(unit: Combatant, card: CardInst, enemy: Combatant, mode?: { level?: number; rank?: number }, spill = false, current = false) {
  if (!unit.classId || !cardUsableBy(card.kind, unit.classId)) return null;
  const rank = combatCardRank(card, unit.characterLevel ?? 1, mode?.rank);
  const modifiers = ascensionModifiers(mode?.level);
  const mana = cardManaCost(card.kind, rank) ?? 0;
  const power = cardDamagePower(unit, card.kind, rank, spill);
  const variable = card.kind === "melee" || card.kind === "grappling";
  const activeBarrier = current ? enemy.barrier : 0;
  const accuracy = current ? 1 - enemyAvoidance(enemy) : 1;
  const damage = power > 0 ? (() => {
    const { low, high } = variable ? ordinaryBounds(power, unit.melee, unit.dexterity, true) : { low: power, high: power };
    const display = (amount: number) => Math.round(fearAdjusted(unit, amount));
    return {
      min: display(low), max: display(high), ...outcomeAverage(low, high, unit.dexterity, display),
      effective: accuracy * outcomeAverage(low, high, unit.dexterity, (roll) => appliedEnemyDamage(display(roll), enemy, 0)).expected,
      linkedHealing: card.kind === "take-blood" ? accuracy * outcomeAverage(low, high, unit.dexterity, (roll) => {
        const damage = appliedEnemyDamage(display(roll), enemy, activeBarrier);
        return bloodHealingPotential(Math.min(current ? enemy.hp : enemy.maxHp, damage), modifiers.healing);
      }).expected : null,
      openingEffective: accuracy * outcomeAverage(low, high, unit.dexterity, (roll) => appliedEnemyDamage(display(roll), enemy, activeBarrier)).expected,
      type: card.kind === "ranged" && !castsWithRanged(unit.classId) ? "Physical ranged"
        : card.kind === "ranged" || card.kind === "take-blood" || card.kind === "scorching-wave" ? "Magical ranged" : "Melee",
    };
  })() : null;
  const healBase = card.kind === "mend" ? directMendPower(unit, rank)
    : unit.classId === "paladin" && (card.kind === "melee" || card.kind === "block" || card.kind === "taunt") ? unit.healPower : 0;
  const healing = healBase > 0 ? (() => {
    const { low, high } = card.kind === "melee" || card.kind === "block"
      ? ordinaryBounds(healBase, unit.healPower, unit.dexterity, false) : { low: healBase, high: healBase };
    const apply = (roll: number) => Math.round(roll * modifiers.healing);
    return { min: apply(low), max: apply(high), ...outcomeAverage(low, high, unit.dexterity, apply) };
  })() : null;
  const barrier = card.kind === "taunt" || card.kind === "block" ? cardBarrierPower(unit, rank, modifiers.barrier) : 0;
  const transfer = card.kind === "give-blood" ? bloodTransferPotential(unit, rank, modifiers.healing) : undefined;
  const revival = card.kind === "resurrect";
  const toby = card.kind === "old-toby" ? oldTobyRecovery(unit) : undefined;
  const restoration = card.kind === "piercing-wind" ? { tick: windManaRestoration(unit), applications: 1 + WIND_FOLLOWUP_TURNS }
    : toby ? { tick: toby.installment, applications: 1 + toby.followups } : undefined;
  if (!damage && !healing && !barrier && !transfer && !revival && !restoration) return null;
  const chance = exceptionalChance(unit.dexterity);
  return { rank, mana, capacity: mana > 0 ? Math.floor(unit.maxMana / mana) : undefined,
    damage, healing, barrier, transfer, revival, restoration, chance, activeBarrier,
    selfTauntBarrier: card.kind === "taunt" ? barrier + tauntBarrierBonus(barrier) : undefined,
    note: card.kind === "take-blood" ? "Linked healing uses actual HP damage ×2, adjusted by Frailty and missing HP. It has no separate exceptional roll."
      : card.kind === "scorching-wave" ? "Per target. One mana payment covers the whole Wave. Each target rolls independently."
      : card.kind === "resurrect" ? (unit.classId === "necromancer"
        ? "Raises an eligible enemy corpse using the caster’s HP. The result depends on the corpse and HP available above the caster’s safety floor."
        : "Restores a fallen fighter according to their max HP and the effective rank. Revival has no exceptional roll.")
      : toby ? "Old Toby uses the activating fighter’s underlying MP recovery. Passive Ascension reductions and the recipient’s recovery stat do not change the amount. Recovery is capped at maximum MP."
      : restoration ? "Piercing Wind uses underlying MP recovery before passive reductions, improves ranged damage by 50%, and cannot restore past maximum MP."
      : card.kind === "give-blood" ? "Transfers the caster’s own HP. Missing HP limits the recipient’s gain; the exchange has no exceptional roll."
      : card.kind === "mend" && isHealer(unit.classId) ? "Direct heal only. Recurring Mend echoes do not roll exceptional outcomes."
      : card.kind === "ranged" && unit.classId === "necromancer" ? "Direct attack only. Automatic Graft is separate and does not roll exceptional outcomes." : "" };
}
