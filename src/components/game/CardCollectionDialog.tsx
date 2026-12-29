import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { CARD_INFO, cardManaCost, cardOnly, cardRank } from "@/game/data";
import type { Profile } from "@/game/types";
import { GhostButton, PrimaryButton } from "./ui";

export function CardCollectionDialog({ profile, editable, onClose, onSave }: {
  profile: Profile;
  editable: boolean;
  onClose: () => void;
  onSave: (ids: string[]) => boolean;
}) {
  const collection = profile.cardCollection ?? profile.deck;
  const [selected, setSelected] = useState(() => profile.deck.map(card => card.uid));
  const [view, setView] = useState<"collection" | "deck">("collection");
  const [error, setError] = useState(false);
  const selectedSet = new Set(selected);
  const cards = view === "deck" ? collection.filter(card => selectedSet.has(card.uid)) : collection;
  const counts = new Map<string, number>();
  for (const card of collection) counts.set(card.kind, (counts.get(card.kind) ?? 0) + 1);

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="card-vendor-backdrop" />
        <div className="pointer-events-none fixed inset-0 z-[81] flex items-center justify-center p-2 sm:p-4">
          <Dialog.Content className="card-vendor-window pointer-events-auto max-w-2xl">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
              <Dialog.Title className="font-display text-xl sm:text-2xl">Company cards</Dialog.Title>
              <Dialog.Close asChild><GhostButton type="button">Close</GhostButton></Dialog.Close>
              <Dialog.Description className="basis-full text-xs text-muted">
                {editable ? "Choose the copies to bring into battle. Changes are free in the village." : "The Battle Deck is locked for this adventure."}
              </Dialog.Description>
            </header>
            <div className="flex shrink-0 gap-2 px-4 py-2" aria-label="Card views">
              <GhostButton type="button" aria-pressed={view === "collection"} className={view === "collection" ? "border-primary" : ""} onClick={() => setView("collection")}>
                Card Collection · {collection.length}
              </GhostButton>
              <GhostButton type="button" aria-pressed={view === "deck"} className={view === "deck" ? "border-primary" : ""} onClick={() => setView("deck")}>
                Battle Deck · {selected.length}
              </GhostButton>
            </div>
            <ul className="card-vendor-stock grid gap-2" aria-label={view === "collection" ? "Owned cards" : "Selected cards"}>
              {cards.map(card => {
                const chosen = selectedSet.has(card.uid);
                const name = CARD_INFO[card.kind].name;
                const mana = cardManaCost(card.kind, cardRank(card));
                return <li key={card.uid} className="flex items-start justify-between gap-2 rounded-lg border border-border bg-black/20 p-2">
                  <details className="min-w-0 flex-1">
                    <summary className="cursor-pointer py-1">
                      <span className="font-display text-base">{name}</span>
                      <span className="block text-xs text-muted">Rank {cardRank(card)} · Copy {card.no} · {counts.get(card.kind)} owned{chosen ? " · In deck" : ""}</span>
                    </summary>
                    <p className="mt-2 text-xs text-muted">{cardOnly(card.kind) ?? "All classes"} · {mana ? `${mana} MP` : "No mana cost"}</p>
                    <p className="mt-1 text-sm">{CARD_INFO[card.kind].rule}</p>
                  </details>
                  {editable && <GhostButton type="button" disabled={chosen && selected.length === 1}
                    aria-label={`${chosen ? "Remove" : "Add"} ${name}, rank ${cardRank(card)}, copy ${card.no}`}
                    onClick={() => setSelected(ids => ids.includes(card.uid)
                      ? ids.length > 1 ? ids.filter(id => id !== card.uid) : ids
                      : [...ids, card.uid])}>{chosen ? "Remove" : "Add"}</GhostButton>}
                </li>;
              })}
            </ul>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2">
              <p className="text-xs text-muted">{editable ? "Keep at least one card in the Battle Deck." : `${selected.length} cards selected for battle.`}</p>
              {error && <p role="alert" className="basis-full text-xs text-danger">The Battle Deck could not be saved. Your changes are still here.</p>}
              {editable && <PrimaryButton type="button" onClick={() => {
                if (onSave(selected)) onClose();
                else setError(true);
              }}>Save &amp; Return to Village</PrimaryButton>}
            </footer>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
