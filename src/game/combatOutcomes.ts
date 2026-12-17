export const COMBAT_OUTCOME_RULES = {
  consistencyBaseline: 0.50,
  consistencyPowerWeight: 0.50,
  meleeMidpointBaseline: 0.50,
  meleeMidpointGain: 0.45,
  meleePowerWeightSquared: 0.25,
  baseChancePercent: 2,
  chancePercentPerDexterity: 0.08,
  exceptional: {
    bonus: { share: 0.80, multiplier: 1.50 },
    critical: { share: 0.18, multiplier: 2.50 },
    legendary: { share: 0.02, multiplier: 4.00 },
  },
} as const;

export type OrdinaryVariation = "melee" | "centered" | "fixed";

export type OutcomeTier = "normal" | keyof typeof COMBAT_OUTCOME_RULES.exceptional;

export type ResolvedCombatOutcome = {
  tier: OutcomeTier;
  /** Rounded ordinary result, after applicable outgoing modifiers and before target limits. */
  ordinaryPotential: number;
  /** Rounded combined result before target limits. */
  totalPotential: number;
  /** HP damage or healing attributed to the ordinary part. */
  ordinary: number;
  /** Remaining HP damage or healing attributed to the exceptional part. */
  additional: number;
};

const rules = COMBAT_OUTCOME_RULES;

function validStat(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function ordinaryBounds(base: number, primary: number, dexterity: number, melee: boolean) {
  const power = validStat(primary);
  const dex = validStat(dexterity);
  // Normalize before squaring so even extreme finite inputs stay well-defined.
  const scale = Math.max(power, dex) || 1;
  const p = power / scale;
  const d = dex / scale;
  const consistency = rules.consistencyBaseline + (1 - rules.consistencyBaseline)
    * (dex > 0 ? d / (d + rules.consistencyPowerWeight * p) : 0);
  const midpoint = melee ? rules.meleeMidpointBaseline + rules.meleeMidpointGain
    * (dex > 0 ? d ** 2 / (d ** 2 + rules.meleePowerWeightSquared * p ** 2) : 0) : 1;
  const high = Math.min(Number.MAX_VALUE, validStat(base) * (2 * midpoint / (1 + consistency)));
  return { low: high * consistency, high };
}

export function exceptionalChance(dexterity: number): number {
  return Math.min(1, (rules.baseChancePercent + rules.chancePercentPerDexterity * validStat(dexterity)) / 100);
}

export function rollCombatOutcome(base: number, primary: number, dexterity: number, variation: OrdinaryVariation, random = Math.random) {
  const power = validStat(base);
  if (power === 0) return { tier: "normal" as const, ordinary: 0, total: 0 };
  let ordinary = power;
  if (variation !== "fixed") {
    const range = ordinaryBounds(power, primary, dexterity, variation === "melee");
    ordinary = range.low + (range.high - range.low) * random();
  }
  const chance = exceptionalChance(dexterity);
  const outcomeRoll = random();
  const { bonus, critical, legendary } = rules.exceptional;
  const totalShare = bonus.share + critical.share + legendary.share;
  const bonusBoundary = chance * (bonus.share / totalShare);
  const criticalBoundary = chance * ((bonus.share + critical.share) / totalShare);
  const tier: OutcomeTier = outcomeRoll >= chance ? "normal"
    : outcomeRoll < bonusBoundary ? "bonus"
    : outcomeRoll < criticalBoundary ? "critical" : "legendary";
  const multiplier = tier === "normal" ? 1 : rules.exceptional[tier].multiplier;
  return { tier, ordinary, total: Math.min(Number.MAX_VALUE, ordinary * multiplier) };
}

export function resolvedCombatOutcome(
  tier: OutcomeTier,
  ordinaryPotential: number,
  totalPotential: number,
  actual: number,
  absorbed = 0,
): ResolvedCombatOutcome {
  // Attribute mitigation to ordinary damage first, and never present overkill or overheal as HP change.
  const ordinary = Math.min(actual, Math.max(0, Math.round(ordinaryPotential) - absorbed));
  return {
    tier,
    ordinaryPotential: Math.round(ordinaryPotential),
    totalPotential: Math.round(totalPotential),
    ordinary,
    additional: actual - ordinary,
  };
}
