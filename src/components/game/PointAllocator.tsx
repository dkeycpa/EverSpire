import { DexterityOdds } from "./DexterityOdds";
import { ordinaryBounds } from "@/game/combatOutcomes";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { ATTR_LABEL, ATTR_SHORT, characterLevel, CLASSES, fighterGearStats, formulaText, gameValue, manaFormula, STAT_LABEL } from "@/game/data";
import { canAllocatePoint } from "@/game/training";
import type { Attribute, Fighter, Points } from "@/game/types";
import { ATTRIBUTES } from "@/game/types";
import { GhostButton, XpBar } from "./ui";

export function PointAllocator({
  fighter,
  pool,
  adjustable = false,
  minimum,
  onDelta,
  onSuggest,
  onRename,
  suggestLabel = "Place the unspent",
  suggestAlwaysAvailable = false,
}: {
  fighter: Fighter;
  pool: number;
  /** Before class points are saved, they can be taken back. */
  adjustable?: boolean;
  minimum?: Points;
  onDelta: (attr: Attribute, delta: number) => void;
  onSuggest?: () => void;
  onRename?: (name: string) => void;
  suggestLabel?: string;
  /** Keeps a preset-allocation action available even when no points remain unspent. */
  suggestAlwaysAvailable?: boolean;
}) {
  const [draft, setDraft] = useState(fighter.name);
  useEffect(() => {
    setDraft(fighter.name);
  }, [fighter.id, fighter.name]);
  const spec = CLASSES[fighter.classId];
  const level = characterLevel(fighter);
  const stats = fighterGearStats(fighter);
  const melee = ordinaryBounds(stats.melee, stats.melee, stats.dexterity, true);

  return (
    <div>
      {onRename && <>
      <label className="block text-sm text-muted" htmlFor={`name-${fighter.id}`}>
        Name
      </label>
      <input
        id={`name-${fighter.id}`}
        value={draft}
        maxLength={16}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => onRename(draft)}
        className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-fg"
      />
      </>}
      <div className="mt-3">
        <XpBar level={level} xp={fighter.xp ?? 0} />
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <p className="font-display text-3xl tabular-nums text-primary">
          {fighter.unspent}
          <span className="ml-2 font-sans text-sm text-muted">unspent</span>
        </p>
        <p className="text-sm text-muted">Company pool {pool}</p>
        {onSuggest && <GhostButton type="button" onClick={onSuggest} disabled={!suggestAlwaysAvailable && fighter.unspent <= 0}>
          {suggestLabel}
        </GhostButton>}
      </div>
      {minimum ? <p className="mt-2 text-xs text-muted">Minus removes points added in this session. Previously committed allocations set the minimum.</p> : <p className="mt-2 text-sm text-muted">
        Value = (level {level} + class points) × {spec.name} proficiency. A dash stays 0.
        {adjustable
          ? " Add and remove points until you save. Nothing is final before that."
          : " These class points are saved. A point placed here stays on that attribute."}{" "}
        {suggestAlwaysAvailable
          ? "Suggested Allocation replaces this hero's current point values with the class recommendation."
          : "A name that fades and returns is a special proficiency for this class."}
      </p>}
      <ul className={minimum ? "mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" : "mt-2"}>
        {ATTRIBUTES.map((attr) => {
          const factor = spec.mult[attr];
          const placed = fighter.points[attr];
          const gifted = spec.signature.includes(attr);
          return (
            <li key={attr} className={minimum ? "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg/60 px-2 py-1.5" : "grid grid-cols-[1fr_auto] items-center gap-3 border-b border-border py-3"}>
              <div>
                <p className={gifted ? "ever-gift text-base font-semibold" : "font-medium"}>
                  {ATTR_LABEL[attr]} <span className={gifted ? "text-sm" : "text-sm text-muted"}>{ATTR_SHORT[attr]}</span>
                </p>
                <p className="text-sm text-muted">
                  {STAT_LABEL[attr]} · {factor === 0 ? "no proficiency" : `×${factor}`}
                </p>
                {!minimum && <p className="text-sm tabular-nums">
                  {attr === "intelligence" ? manaFormula(level, fighter.points, factor) : formulaText(level, placed, factor)}
                </p>}
                {!minimum && (attr === "wisdom" || attr === "charisma") ? (
                  <p className="text-sm text-muted">Half of these points are also added into mana, before Intelligence's proficiency.</p>
                ) : null}
                {!minimum && attr === "dexterity" ? (
                  <div className="mt-1">
                    <DexterityOdds dexterity={stats.dexterity} />
                    <p className="text-xs text-muted">
                      Rank 1 melee {Math.round(melee.low)}–{Math.round(melee.high)} before defenses.
                      Mana abilities use a dependable ordinary value before defenses, HP limits and Ascension modifiers.
                    </p>
                  </div>
                ) : null}
                {!minimum && attr === "focus" ? (
                  <p className="text-sm tabular-nums text-muted">
                    {gameValue(level, placed, factor)} mana at the start of each round
                  </p>
                ) : null}
                {!minimum && !canAllocatePoint(fighter, attr) ? (
                  <p className="text-sm text-danger">Points here do nothing for a {spec.name}.</p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {adjustable ? (
                  <button
                    type="button"
                    className="inline-flex size-11 items-center justify-center rounded-lg border border-border bg-surface-2 disabled:opacity-40"
                    onClick={() => onDelta(attr, -1)}
                    disabled={placed <= (minimum?.[attr] ?? 0)}
                    aria-label={`Remove ${ATTR_LABEL[attr]} point`}
                  >
                    <Minus className="size-4" />
                  </button>
                ) : null}
                <span className="w-6 text-center text-lg tabular-nums" aria-label={`${ATTR_LABEL[attr]} allocation`}>{placed}</span>
                <button
                  type="button"
                  className="inline-flex size-11 items-center justify-center rounded-lg border border-border bg-surface-2 disabled:opacity-40"
                  onClick={() => onDelta(attr, 1)}
                  disabled={!canAllocatePoint(fighter, attr) || (fighter.unspent <= 0 && pool <= 0)}
                  aria-label={`Add ${ATTR_LABEL[attr]} point`}
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
