/** Experimental player balance. Growth values are whole percentage points per rank. */
export const FIGHTER_BALANCE = {
  startingPoints: 20,
  pointsPerLevel: 5,
  naturalHpDivisor: 500,
  naturalMpDivisor: 500,
  cardEffectGrowthPercent: 10,
  cardManaGrowthPercent: 10,
  mendRecurringMultiplier: 0.50,
  oldTobyRecurringMultiplier: 0.50,
  // Calibration target for a Rank 1 Mend by a suggested Level 1 Cleric.
  // Mend remains attribute-based. The current suggested allocation yields 160.
  startingClericMendTarget: 150,
} as const;

/** Non-fighter combatants retain the original recovery divisor. */
export const NON_FIGHTER_RECOVERY_DIVISOR = 50;
