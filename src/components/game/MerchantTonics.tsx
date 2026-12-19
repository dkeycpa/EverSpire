import { useState } from "react";
import { TONIC_NAMES, TONIC_PRICE, TONIC_SHARE, tonicRecovery, type TonicResource } from "@/game/expeditionResources";
import { useGame } from "@/game/store";
import type { Profile } from "@/game/types";
import { GhostButton } from "./ui";

export function MerchantTonics({ profile }: { profile: Profile }) {
  const [recipient, setRecipient] = useState("");
  const buyTonic = useGame((state) => state.buyRunTonic);
  const fighters = profile.fighters.filter((fighter) => fighter.slot != null);
  const fighter = fighters.find(({ id }) => id === recipient) ?? fighters[0];
  if (!fighter) return null;

  return (
    <details className="my-3 rounded-lg border border-border p-2">
      <summary className="cursor-pointer py-2 text-sm font-semibold">Field &amp; Mana Tonics · {TONIC_PRICE} credits each</summary>
      <p className="mt-1 text-xs text-muted">Drink here to restore up to {TONIC_SHARE * 100}% of the chosen fighter’s maximum HP or MP.</p>
      <label className="mt-2 block text-sm">Tonic recipient
        <select className="ever-faction-select mt-1 w-full min-w-0" value={fighter.id} onChange={(event) => setRecipient(event.target.value)}>
          {fighters.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{entry.hp <= 0 ? " · fallen" : ""}</option>)}
        </select>
      </label>
      <div className="mt-2 grid gap-2">
        {(["hp", "mana"] as const).map((resource: TonicResource) => {
          const { current, maximum, restore } = tonicRecovery(fighter, resource);
          const unit = resource === "hp" ? "HP" : "MP";
          return (
            <div key={resource} className="grid gap-1 rounded-md bg-surface-2 p-2 text-xs">
              <p>{current}/{maximum} {unit} · Restores {restore} {unit}</p>
              <GhostButton type="button" className="justify-center px-2" disabled={restore <= 0 || profile.credits < TONIC_PRICE}
                onClick={() => buyTonic(resource, fighter.id, current)}>
                Buy {TONIC_NAMES[resource]} · {TONIC_PRICE} credits
              </GhostButton>
            </div>
          );
        })}
      </div>
    </details>
  );
}
