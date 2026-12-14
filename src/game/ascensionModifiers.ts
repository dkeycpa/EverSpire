export const ASCENSION_RULES = {
  mortalWounds: { level: 1, recovery: 0.5 },
  manaDrought: { level: 2, recovery: 0.5 },
  diminishedHand: { level: 3, draw: 4 },
  frailty: { level: 4, healing: 0.75 },
  burdenedDeck: { level: 5, debris: 3 },
  shatteredDefenses: { level: 6, barrier: 0.75 },
  agony: { level: 7, minAttempts: 3, maxAttempts: 4, cards: 2, damage: 0.5, materializeMs: 2000, flightMs: 360 },
  attrition: { level: 8, recovery: 0 },
  desperation: { level: 9, plays: 3 },
  dwindlingSupplies: { level: 10, combatConsumables: false },
} as const;

export function ascensionModifiers(level = 0) {
  const rules = ASCENSION_RULES;
  const attrition = level >= rules.attrition.level;
  return {
    hpRecovery: attrition ? rules.attrition.recovery : level >= rules.mortalWounds.level ? rules.mortalWounds.recovery : 1,
    mpRecovery: attrition ? rules.attrition.recovery : level >= rules.manaDrought.level ? rules.manaDrought.recovery : 1,
    draw: level >= rules.diminishedHand.level ? rules.diminishedHand.draw : undefined,
    healing: level >= rules.frailty.level ? rules.frailty.healing : 1,
    debris: level >= rules.burdenedDeck.level ? rules.burdenedDeck.debris : 0,
    barrier: level >= rules.shatteredDefenses.level ? rules.shatteredDefenses.barrier : 1,
    plays: level >= rules.desperation.level ? rules.desperation.plays : undefined,
    agony: level >= rules.agony.level,
    combatConsumables: level >= rules.dwindlingSupplies.level ? rules.dwindlingSupplies.combatConsumables : true,
  };
}

/** Preserve Standard calculations exactly. Modified combat quantities use the existing nearest-integer convention. */
export function scaleCombatValue(value: number, factor: number): number {
  return factor === 1 ? value : Math.round(value * factor);
}

export type AscensionModifiers = ReturnType<typeof ascensionModifiers>;
