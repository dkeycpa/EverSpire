import { CARD_INFO, CLASSES } from "./data";
import { REPORT_PHASES, type CombatReport, type FighterReport } from "./combatReport";
import type { CardKind } from "./types";

export const formatStat = (value: number | undefined) => value === undefined ? "—" : new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
export const ratio = (numerator: number, denominator: number, percent = false) =>
  denominator > 0 ? formatStat(numerator / denominator * (percent ? 100 : 1)) + (percent ? "%" : "") : "—";
export const cardName = (label: string) => CARD_INFO[label.split(" · ")[0] as CardKind]?.name ?? label;

export const hpGains = ["passiveHp", "directHp", "recurringHp", "consumableHp", "restHp", "tonicHp", "revivedHp"];
export const hpLosses = ["enemyHp", "blood", "otherHpLoss"];
export const mpGains = ["passiveMp", "directMp", "recurringMp", "consumableMp", "restMp", "tonicMp"];
export const mpLosses = ["cardMp", "otherMpSpent", "enemyMp", "otherMpLoss"];
export const sum = (row: Record<string, number>, keys: string[]) => keys.reduce((total, key) => total + (row[key] ?? 0), 0);
export const metrics = (report: CombatReport) => Object.values(report.fighters).reduce<Record<string, number>>((total, fighter) => {
  for (const [key, value] of Object.entries(fighter.metrics)) {
    if (key.startsWith("lowest")) continue;
    total[key] = key === "largestHit" || key === "largestHeal"
      ? Math.max(total[key] ?? 0, value) : (total[key] ?? 0) + value;
  }
  return total;
}, {});

export function reconciliation(fighter: FighterReport, pool: "hp" | "mana") {
  const hp = pool === "hp";
  const gains = sum(fighter.metrics, hp ? hpGains : mpGains);
  const losses = sum(fighter.metrics, hp ? hpLosses : mpLosses);
  const adjustment = fighter.metrics[hp ? "adjustmentHp" : "adjustmentMp"] ?? 0;
  const end = fighter.end[pool];
  return { start: fighter.start[pool], gains, losses, adjustment, end, difference: end - (fighter.start[pool] + gains - losses + adjustment) };
}

export const LABELS: Record<string, string> = {
  physicalAttempted: "Physical attempted damage", arcaneAttempted: "Arcane attempted damage",
  physicalResisted: "Physical damage resisted by target", arcaneResisted: "Arcane damage resisted by target",
  physicalResistancePrevented: "Physical damage prevented by own resistance", arcaneResistancePrevented: "Arcane damage prevented by own resistance",
  physicalAfterResistance: "Physical damage after resistance", arcaneAfterResistance: "Arcane damage after resistance",
  defenseRounds: "Defensive rounds", defenseActivations: "Activations", defenseExpirations: "Expirations",
  vengefulAttempts: "Vengeful Strike attempts", vengefulCanceled: "Canceled Vengeful Strikes",
  enemyHp: "Enemy HP damage", blood: "Blood sacrificed", otherHpLoss: "Other HP loss",
  passiveHp: "Passive HP recovery", directHp: "Direct healing received", recurringHp: "Recurring healing received",
  consumableHp: "Combat consumable HP", restHp: "Rest-location HP", tonicHp: "Tonic HP", revivedHp: "Resurrection HP",
  passiveMp: "Passive MP recovery", directMp: "Immediate MP restoration", recurringMp: "Recurring MP restoration",
  consumableMp: "Combat consumable MP", restMp: "Rest-location MP", tonicMp: "Tonic MP",
  cardMp: "Card MP spent", otherMpSpent: "Other MP spent", enemyMp: "MP lost to enemies", otherMpLoss: "Other MP loss",
  defeats: "Times defeated", resurrections: "Times resurrected", absorbed: "Damage absorbed",
  unused: "Barrier lost unused", received: "Barrier received", generated: "Barrier generated", armor: "Prevented by armor",
  preventedByDebuff: "Prevented by debuffs (measured)", providedAbsorption: "Absorbed by barriers provided",
  providedUnused: "Unused barriers provided", plays: "Cards played", damage: "Damage inflicted",
  healed: "Healing performed", restored: "MP restored", largestHit: "Largest hit", largestHeal: "Largest heal",
  rolls: "Eligible rolls", normal: "Ordinary", bonus: "Bonus", critical: "Critical", legendary: "Legendary",
  exceptionalDamage: "Additional actual damage", exceptionalHealing: "Additional actual healing",
  zeroManaRounds: "Rounds starting with zero MP", consumables: "Combat consumables used",
  paidPlays: "Mana-consuming cards", freePlays: "Free cards", availableActions: "Available fighter actions",
  unusedActions: "Unused fighter actions", offensiveUses: "Offensive cards", defensiveUses: "Defensive cards",
  healingUses: "Healing cards", utilityUses: "Utility cards", avoided: "Avoided attacks",
  barrierExpired: "Expired unused", barrierRemoved: "Removed unused", barrierLostOnDefeat: "Lost on defeat",
  spent: "Mana spent", enemyActions: "Enemy actions", healedRecurring: "Recurring healing", restoredRecurring: "Recurring mana",
  potential: "Attempted damage", hits: "HP hits", blocked: "Fully blocked hits", debuff: "Measured debuff reduction",
  guardApplications: "Guard applications", guardReceived: "Protection received", guardDistinct: "Distinct protected fighters",
  guardRounds: "Active protection rounds", guardIntercepts: "Attacks redirected", guardAttempted: "Attempted redirected damage",
  guardHpHit: "HP lost to redirected attacks", guardArmor: "Armor prevention on redirected attacks",
  guardBarrier: "Barrier absorption on redirected attacks", guardRedirectedAway: "Attacks redirected away",
  guardIntended: "Attempted damage originally aimed here", guardAreaDamage: "Area HP damage while protected",
  directBeforeInvocation: "Direct HP damage before invocation", areaBeforeInvocation: "Area HP damage before invocation",
  areaAfterInvocation: "Area HP damage after invocation",
  overkill: "Overkill", expected: "Expected exceptional outcomes", tonicsUsed: "Between-encounter tonics",
};

const humanize = (key: string) => LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
const values = (row: Record<string, number>) => Object.entries(row).map(([key, value]) => `${humanize(key)} ${formatStat(value)}`).join(" · ");

export function reportText(report: CombatReport): string {
  const lines = [
    `EverSpire Combat Report — ${report.name}`,
    `${report.mode}${report.ascension ? ` ${report.ascension}` : ""} | ${report.outcome} | ${report.rounds} recorded rounds | ${report.encounters} recorded encounters`,
    ...(report.partial ? ["Partial report. Advanced measurement began during an existing run."] : []),
    ...(report.oathScheduledRound ? [`Eternal Oath scheduled for the end of round ${report.oathScheduledRound} if both enemies survive.`] : []),
    ...(report.oathInvocation ? [`Eternal Oath invoked in round ${report.oathInvocation.round} (${report.oathInvocation.trigger}) · Lich HP ${report.oathInvocation.lichHp} · Champion HP ${report.oathInvocation.championHp}`]
      : report.name === "The Lich and His Champion" ? [report.foes["The Lich"]?.deathRound ? "The Lich fell before invocation." : "The Eternal Oath was not invoked."] : []),
    ...(report.oathFirstDefeat ? [`First defeat: ${report.oathFirstDefeat.enemies.join(" and ")} · Round ${report.oathFirstDefeat.round}`,
      ...(report.oathFirstDefeat.enemies.length === 1 ? [`Complete rounds after first defeat: ${report.rounds - report.oathFirstDefeat.round}`] : [])] : []),
    "", "Company summary", values(metrics(report)),
    "", "Starting deck", ...Object.entries(report.deck).map(([card, count]) => `${count} × ${cardName(card)} (${card.split(" · ")[1]})`),
    "", "Enemy configuration", ...report.enemyConfig.map((row) => JSON.stringify(row)),
    "", "Fighter performance",
  ];
  for (const fighter of Object.values(report.fighters)) {
    const m = fighter.metrics;
    lines.push(`${fighter.name} — ${CLASSES[fighter.classId]?.name ?? fighter.classId}`, `Configuration ${JSON.stringify(fighter.configuration ?? [])}`, values(m),
      `HP reconciliation ${JSON.stringify(reconciliation(fighter, "hp"))}`,
      `MP reconciliation ${JSON.stringify(reconciliation(fighter, "mana"))}`,
      `Barrier utilization ${ratio(m.absorbed ?? 0, fighter.start.barrier + (m.received ?? 0), true)} | ${fighter.end.barrier} active`,
      `Exceptional outcomes ${ratio(sum(m, ["bonus", "critical", "legendary"]), m.rolls ?? 0, true)} actual | ${ratio(m.expected ?? 0, m.rolls ?? 0, true)} expected`,
      ...Object.entries(fighter.cards).map(([card, row]) => `  ${cardName(card)} (${card.split(" · ")[1]}) — ${values(row)}`), "");
  }
  lines.push("Enemy ability performance", ...Object.entries(report.foes).filter(([key]) => key !== "company").map(([name, row]) => `${name} — ${values(row)}`));
  lines.push("", "Combat progression");
  for (const segment of report.mode === "Elite Boss" ? REPORT_PHASES.map((key) => report.phases[key]) : report.rooms) {
    if (segment) lines.push(`${segment.name} | rounds ${segment.start}–${segment.end} | ${values(segment.metrics)} | opening HP/MP ${segment.opening[0]}/${segment.opening[2]} | ending HP/MP ${segment.closing[0]}/${segment.closing[2]}`);
  }
  return lines.join("\n");
}
