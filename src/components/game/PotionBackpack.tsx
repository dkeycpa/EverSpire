import { useId } from "react";
import { POTIONS, potionName } from "@/game/data";
import { useGame } from "@/game/store";
import type { Fighter, Profile } from "@/game/types";
import { GhostButton } from "./ui";

export function PotionBackpack({ fighter, stock }: { fighter: Fighter; stock: Profile["potions"] }) {
  const title = useId();
  const pack = useGame((state) => state.packPotion);
  const unpack = useGame((state) => state.unpackPotion);
  return (
    <section className="min-w-0" aria-labelledby={title}>
      <p id={title} className="text-sm tracking-widest text-muted">BACKPACK</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {([0, 1] as const).map((slot) => {
          const item = fighter.backpack[slot];
          return (
            <div key={slot} className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <span className="text-sm">{item ? potionName(item) : `Slot ${slot + 1} empty`}</span>
              {item && <GhostButton type="button" aria-label={`Unload ${potionName(item)} from slot ${slot + 1}`} onClick={() => unpack(fighter.id, slot)}>Unload</GhostButton>}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {POTIONS.filter(({ id }) => stock[id] > 0).map(({ id, name }) => (
          <GhostButton key={id} type="button" disabled={fighter.backpack.every(Boolean)} onClick={() => pack(fighter.id, id)}>
            Pack {name} ({stock[id]})
          </GhostButton>
        ))}
      </div>
    </section>
  );
}
