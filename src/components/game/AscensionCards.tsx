import { BODYGUARD, type SignatureAccess } from "@/game/bodyguard";
import { ASCENSION_PLAYTEST } from "@/game/ascension";
import * as Dialog from "@radix-ui/react-dialog";
import { useState, type ReactNode } from "react";
import { ASCENSION_STORE_CARD_PRICE, ascensionCardLevel, ascensionRemovalCost, canRemoveAscensionCard, eligibleAscensionCards, type AscensionDeck } from "@/game/ascensionDeck";
import { allyFromFighter, CARD_INFO, cardRankForKind, cardManaCost, cardOnly, cardPreview, cardUsableBy } from "@/game/data";
import { useGame } from "@/game/store";
import type { CardKind, Fighter, RunNode } from "@/game/types";
import { GhostButton, PrimaryButton } from "./ui";
import { WornCard } from "./WornCard";

export function AscensionCardDetails({ kind, rank: deckRank, children, example, ascensionLevel }: { kind: CardKind; rank: number; children?: ReactNode; example?: Fighter; ascensionLevel?: number }) {
  const rank = cardRankForKind(kind, deckRank);
  return (
    <div className="grid min-w-0 grid-cols-[76px_minmax(0,1fr)] items-start gap-2">
      <WornCard kind={kind} rank={rank} />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold">{CARD_INFO[kind].name}</p>
        <p className="text-xs text-primary">Lv {rank} · {cardManaCost(kind, rank) ?? 0} MP · {kind === BODYGUARD.card ? BODYGUARD.eligibility : cardOnly(kind) ?? "Any class"}</p>
        <p className="text-xs text-muted">{rank > 1 ? <span className="font-semibold">Level 1 rules. </span> : null}{CARD_INFO[kind].rule}</p>
        {example && <p className="text-xs text-primary">{example.name} · {cardPreview(allyFromFighter(example), kind, rank, ascensionLevel)}</p>}
        {children}
      </div>
    </div>
  );
}

export function AscensionPreparation({ fighters, level, disabled, signatureAccess }: { fighters: Fighter[]; level: number; disabled: boolean; signatureAccess?: SignatureAccess }) {
  const start = useGame((state) => state.startAscension);
  const [selected, setSelected] = useState<CardKind[]>([]);
  const options = eligibleAscensionCards(fighters, true, signatureAccess);
  const chosen = selected.filter((kind) => options.includes(kind));
  const rank = ascensionCardLevel(fighters);
  const ready = !disabled && fighters.filter((fighter) => fighter.slot != null).length === 4;
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <PrimaryButton type="button" className="justify-center sm:justify-self-start" disabled={!ready}>Prepare Ascension deck</PrimaryButton>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="card-vendor-backdrop" />
        <Dialog.Content className="card-vendor-window expedition-equipment-window">
          <header className="card-vendor-header flex-wrap">
            <Dialog.Title className="font-display text-2xl">Prepare Ascension deck</Dialog.Title>
            <Dialog.Close asChild><GhostButton type="button">Back to Expeditions</GhostButton></Dialog.Close>
          </header>
          <div className="card-vendor-stock grid gap-3 overscroll-contain">
            <Dialog.Description className="text-sm text-muted">Most cards start at Level {rank}. Utility cards with fixed effects stay at Level 1. Start with two Melee Attacks, two Ranged Attacks, two Blocks, one Mend, and one Root. Choose up to two more, free. Ordinary previews precede target defenses and HP limits.</Dialog.Description>
            <p className="text-sm text-primary" role="status">{chosen.length} of 2 selected · {8 + chosen.length} starting cards</p>
            <ul className="grid gap-3">
              {options.map((kind) => (
                <li key={kind} className="rounded-lg border border-border p-2">
                  <AscensionCardDetails kind={kind} rank={rank} ascensionLevel={level} example={fighters.find((fighter) => fighter.slot != null && cardUsableBy(kind, fighter.classId))}>
                    <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                      <input type="checkbox" checked={chosen.includes(kind)} disabled={!chosen.includes(kind) && chosen.length >= 2}
                        onChange={(event) => setSelected(event.target.checked ? [...chosen, kind] : chosen.filter((entry) => entry !== kind))} />
                      Add {CARD_INFO[kind].name}
                    </label>
                  </AscensionCardDetails>
                </li>
              ))}
            </ul>
          </div>
          <footer className="border-t border-border p-3">
            <PrimaryButton type="button" className="w-full justify-center" onClick={() => start(chosen)}>
              Begin Ascension Level {level}{ASCENSION_PLAYTEST ? " playtest" : ""}
            </PrimaryButton>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AscensionCardStore({ deck, node, fighters, credits }: { deck: AscensionDeck; node: RunNode; fighters: Fighter[]; credits: number }) {
  const buy = useGame((state) => state.buyAscensionCard);
  const remove = useGame((state) => state.removeAscensionCard);
  const [uid, setUid] = useState("");
  const card = deck.cards.find((entry) => entry.uid === uid);
  const price = ascensionRemovalCost(deck);
  return (
    <>
      <details className="rounded-lg border border-border p-2" open>
        <summary className="cursor-pointer text-sm font-semibold">Ascension cards · {ASCENSION_STORE_CARD_PRICE} credits each</summary>
        <ul className="mt-2 grid gap-3">
          {node.ascensionStoreCards?.map(({ kind, bought }) => (
            <li key={kind}>
              <AscensionCardDetails kind={kind} rank={deck.rank}>
                <GhostButton type="button" className="w-full text-xs" disabled={bought || credits < ASCENSION_STORE_CARD_PRICE} onClick={() => buy(kind)}>
                  {bought ? "Sold" : `Buy ${CARD_INFO[kind].name}`}
                </GhostButton>
              </AscensionCardDetails>
            </li>
          ))}
        </ul>
      </details>
      <details className="rounded-lg border border-border p-2">
        <summary className="cursor-pointer text-sm font-semibold">Remove a card · {price} credits</summary>
        <p className="mt-1 text-xs text-muted">Keep at least one attack the company can use.</p>
        <label className="mt-2 block text-xs">
          Card to remove
          <select className="ever-faction-select mt-1 w-full" value={card?.uid ?? ""} onChange={(event) => setUid(event.target.value)}>
            <option value="">Choose a copy</option>
            {deck.cards.map((entry) => <option key={entry.uid} value={entry.uid}>{CARD_INFO[entry.kind].name} · #{entry.no}</option>)}
          </select>
        </label>
        {card ? (
          <div className="mt-2">
            <AscensionCardDetails kind={card.kind} rank={deck.rank} />
            <GhostButton type="button" className="mt-2 w-full text-xs" disabled={credits < price || !canRemoveAscensionCard(deck, card.uid, fighters)}
              onClick={() => { remove(card.uid); setUid(""); }}>
              Confirm removal · {price} credits
            </GhostButton>
          </div>
        ) : null}
      </details>
    </>
  );
}
