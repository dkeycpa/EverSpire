import { DexterityOdds } from "./DexterityOdds";
import { ordinaryBounds } from "@/game/combatOutcomes";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { allyFromFighter, ATTR_ABOUT, ATTR_LABEL, ATTR_SHORT, CARD_INFO, cardPreview, cardUsableBy, characterLevel, CLASSES, formulaText, gameValue, manaFormula, STAT_LABEL, underlyingRecovery } from "@/game/data";
import { canAllocatePoint } from "@/game/training";
import type { RelicRanks } from "@/game/relics";
import type { Attribute, CardKind, Fighter, Points } from "@/game/types";
import { ATTRIBUTES } from "@/game/types";
import { GhostButton, XpBar } from "./ui";

const PREVIEW_CARDS: CardKind[] = ["melee", "ranged", "block", "mend", "backstab", "grappling", "scorching-wave", "take-blood", "piercing-wind", "stoneguard", "spirit-ward"];

export function PointAllocator({
  fighter,
  pool,
  adjustable = false,
  minimum,
  relics,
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
  relics?: RelicRanks;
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
  const unit = { ...allyFromFighter(fighter), relicRanks: relics };
  const melee = ordinaryBounds(unit.melee, unit.melee, unit.dexterity, true);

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
      <p className="mt-2 text-sm text-muted">
        Base values use character level {level}, allocated class points, and {spec.name} proficiency. Highlighted attributes are class strengths.
        {minimum
          ? " Minus removes only points added in this session."
          : adjustable ? " Add and remove points until you save." : " Points placed here stay on that attribute."}
        {suggestAlwaysAvailable && " Suggested Allocation replaces this fighter’s current allocation with the class recommendation."}
      </p>
      <section className="mt-3 rounded-lg border border-border bg-surface p-2.5" aria-label="Effective fighter statistics">
        <p className="text-xs text-muted">Effective stats with equipment</p>
        <p className="text-sm tabular-nums">
          Max HP <b>{unit.maxHp}</b> · Max MP <b>{unit.maxMana}</b> · Armor <b>{unit.armor ?? 0}</b>
          {" · Underlying recovery per round "}<b>{underlyingRecovery(unit, "hp")} HP / {underlyingRecovery(unit, "mana")} MP</b>
        </p>
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer py-2 text-primary">Ability previews · Rank 1</summary>
          <ul className="grid gap-1 text-muted sm:grid-cols-2">
            {PREVIEW_CARDS.filter(kind => cardUsableBy(kind, fighter.classId) && (kind !== "mend" || unit.healPower > 0))
              .map(kind => <li key={kind}><span className="font-semibold text-fg">{CARD_INFO[kind].name}</span> · {cardPreview(unit, kind)}</li>)}
          </ul>
        </details>
      </section>
      <ul className="mt-2" aria-label="Attribute allocations">
        {ATTRIBUTES.map((attr) => {
          const factor = spec.mult[attr];
          const placed = fighter.points[attr];
          const gifted = spec.signature.includes(attr);
          return (
            <li key={attr} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-border py-3">
              <div>
                <p className={gifted ? "ever-gift text-base font-semibold" : "font-medium"}>
                  {ATTR_LABEL[attr]} <span className={gifted ? "text-sm" : "text-sm text-muted"}>{ATTR_SHORT[attr]}</span>
                </p>
                <p className="text-sm text-muted">
                  {STAT_LABEL[attr]} · {factor === 0 ? "no proficiency" : `×${factor}`}
                </p>
                <p className="text-xs text-muted">{ATTR_ABOUT[attr]}</p>
                <p className="text-sm tabular-nums">
                  {attr === "intelligence" ? manaFormula(level, fighter.points, factor) : formulaText(level, placed, factor)}
                </p>
                {(attr === "wisdom" || attr === "charisma") ? (
                  <p className="text-sm text-muted">Half of these points are also added into mana, before Intelligence's proficiency.</p>
                ) : null}
                {attr === "dexterity" ? (
                  <div className="mt-1">
                    <DexterityOdds dexterity={unit.dexterity} />
                    <p className="text-xs text-muted">
                      Rank 1 melee {Math.round(melee.low)}–{Math.round(melee.high)} before defenses.
                      Mana abilities use a dependable ordinary value before defenses, HP limits and Ascension modifiers.
                    </p>
                  </div>
                ) : null}
                {attr === "focus" && <p className="text-xs text-muted">Base Focus contributes {gameValue(level, placed, factor)} mana per round.</p>}
                {!canAllocatePoint(fighter, attr) ? (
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
