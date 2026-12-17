import { COMBAT_OUTCOME_RULES, exceptionalChance } from "@/game/combatOutcomes";

const { bonus, critical, legendary } = COMBAT_OUTCOME_RULES.exceptional;
const shareTotal = bonus.share + critical.share + legendary.share;
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 });

export function DexterityOdds({ dexterity }: { dexterity: number }) {
  const chance = exceptionalChance(dexterity);
  return (
    <p className="text-xs leading-relaxed text-muted">
      Effective Dexterity <b className="text-fg">{dexterity}</b>
      {" · Bonus "}{percent.format(chance * bonus.share / shareTotal)}
      {" · Critical "}{percent.format(chance * critical.share / shareTotal)}
      {" · Legendary "}{percent.format(chance * legendary.share / shareTotal)}
    </p>
  );
}
