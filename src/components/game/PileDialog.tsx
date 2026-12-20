import { canUpgradeCard, effectFactor } from "@/game/data";
import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { CARD_INFO, CARD_KINDS } from "@/game/data";
import type { CardInst } from "@/game/types";
import { GhostButton } from "./ui";
import { WornCard } from "./WornCard";

type PileId = "draw" | "discard" | "exhausted" | "deck";
const PILE_CARD_KINDS = [...CARD_KINDS, "fear", "debris", "curse-of-agony"] as const;

function sorted(cards: CardInst[]): CardInst[] {
  return [...cards].sort((a, b) => PILE_CARD_KINDS.indexOf(a.kind) - PILE_CARD_KINDS.indexOf(b.kind));
}

function summary(cards: CardInst[]): string {
  return PILE_CARD_KINDS.filter((kind) => cards.some((card) => card.kind === kind))
    .map((kind) => `${CARD_INFO[kind].name} ×${cards.filter((card) => card.kind === kind).length}`)
    .join(" · ");
}

export function DeckPiles({
  deck,
  deckTitle = "Whole deck",
  draw,
  discard,
  exhausted = [],
  fearOwners = [],
  hand = [],
  hideButtons = false,
  openPile,
  onOpenChange,
}: {
  deck: CardInst[];
  deckTitle?: string;
  /** Null outside a fight. An empty array is an emptied pile. */
  draw: CardInst[] | null;
  discard: CardInst[] | null;
  exhausted?: CardInst[];
  fearOwners?: { uid: string; name: string }[];
  hand?: CardInst[];
  hideButtons?: boolean;
  openPile?: PileId | null;
  onOpenChange?: (pile: PileId | null) => void;
}) {
  const [internalOpen, setInternalOpen] = useState<PileId | null>(null);
  const open = openPile !== undefined ? openPile : internalOpen;
  const setOpen = (pile: PileId | null) => {
    if (onOpenChange) onOpenChange(pile);
    else setInternalOpen(pile);
  };
  const titleId = useId();
  const inFight = draw !== null && discard !== null;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const cards: CardInst[] =
    open === "deck" ? deck : open === "exhausted" ? exhausted : open === "discard" ? (discard ?? []) : open === "draw" ? (draw ?? deck) : [];
  const listed = sorted(cards);

  const titles: Record<PileId, string> = {
    draw: "Draw pile",
    discard: "Discard pile",
    exhausted: "Exhausted pile",
    deck: deckTitle,
  };

  function place(card: CardInst): string | null {
    if (open !== "deck" || !inFight || !draw || !discard) return null;
    if (hand.some((entry) => entry.uid === card.uid)) return "In hand";
    if (draw.some((entry) => entry.uid === card.uid)) return "Draw pile";
    if (discard.some((entry) => entry.uid === card.uid)) return "Discard";
    return null;
  }

  function blurb(): string {
    if (!open) return "";
    if (open === "deck") {
      if (deckTitle === "Ascension deck") return "Cards available for this expedition.";
      return inFight
        ? "Every card you own. Order is hidden. Tags show where each card sits this round."
        : "Every card you own, including ones bought from the quartermaster.";
    }
    if (open === "exhausted") return "Cards here stay out of the draw and discard piles for the rest of the fight.";
    if (open === "draw") {
      if (!inFight) return "Between fights these cards wait together. Marching shuffles them into the draw pile.";
      if (listed.length === 0) return "Nothing left to draw. The discard is shuffled in the next time a card is needed.";
      return "Cards still to be drawn. Order is hidden, so this is not the next card.";
    }
    if (!inFight) return "Nothing is discarded between fights. Played cards land here once a round is over.";
    if (listed.length === 0) return "The discard pile is empty. Unused cards join it when the next hand is drawn.";
    return "Cards from earlier hands. They are shuffled back when the draw pile runs out.";
  }

  return (
    <>
      {!hideButtons ? (
        <div className="flex flex-wrap gap-2">
          <GhostButton type="button" data-testid="view-draw" onClick={() => setOpen("draw")}>
            Draw pile{inFight && draw ? ` (${draw.length})` : ""}
          </GhostButton>
          <GhostButton type="button" data-testid="view-discard" onClick={() => setOpen("discard")}>
            Discard{inFight && discard ? ` (${discard.length})` : ""}
          </GhostButton>
          <GhostButton type="button" data-testid="view-deck" onClick={() => setOpen("deck")}>
            Whole deck ({deck.length})
          </GhostButton>
        </div>
      ) : null}
      {open ? (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-bg/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={() => setOpen(null)}
        >
          <div
            className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id={titleId} className="font-display text-2xl">
                  {titles[open]}
                </h2>
                <p className="mt-1 text-sm text-muted">{blurb()}</p>
              </div>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2"
                onClick={() => setOpen(null)}
                aria-label="Close"
                autoFocus
              >
                <X className="size-4" />
              </button>
            </div>
            {listed.length > 0 ? (
              <>
                <p className="mt-3 text-sm text-muted">{summary(listed)}</p>
                <ul className="mt-3 grid min-h-0 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                  {listed.map((card) => {
                    const where = place(card);
                    const owner = fearOwners.find((entry) => entry.uid === card.uid);
                    return (
                      <li key={card.uid} className="flex flex-col gap-1">
                        <WornCard kind={card.kind} rank={card.rank} curseDamage={card.curseDamage} />
                        {open === "deck" && canUpgradeCard(card.kind) && card.rank > 1 && <p className="text-center text-xs text-muted">{Math.round(effectFactor(card.rank) * 100)}% of Rank 1 effect</p>}
                        {owner ? <p className="text-center text-xs text-muted">{owner.name}</p> : null}
                        {where ? <p className="text-center text-xs font-semibold">{where}</p> : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
