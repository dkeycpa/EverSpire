import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { CLASSES, STARTING_POINTS } from "@/game/data";
import { useGame, useProfile } from "@/game/store";
import { GhostButton, Notice, PrimaryButton, TopBar } from "./ui";
import { PointAllocator } from "./PointAllocator";

export function PointsScreen() {
  const profile = useProfile();
  const changePoint = useGame((state) => state.changePoint);
  const applySuggestedAllocation = useGame((state) => state.applySuggestedAllocation);
  const backToDraft = useGame((state) => state.backToDraft);
  const renameFighter = useGame((state) => state.renameFighter);
  const lockGifts = useGame((state) => state.lockGifts);
  const goHome = useGame((state) => state.goHome);
  const [active, setActive] = useState<string | null>(null);
  if (!profile) return null;
  const selected = profile.fighters.find((fighter) => fighter.id === (active ?? profile.fighters[0]?.id)) ?? profile.fighters[0];
  if (!selected) return null;
  const ready = profile.fighters.every((fighter) => fighter.unspent === 0);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-5 sm:px-6">
      <TopBar onBack={goHome} backLabel="Climbers" />
      <div className="mt-3">
        <GhostButton type="button" onClick={backToDraft}>
          <ArrowLeft className="mr-1 size-4" /> Back to Choose Heroes
        </GhostButton>
        <p className="mt-1 text-xs text-muted">If you confirm a changed team, you will begin class-point allocation again.</p>
      </div>
      <p className="mt-6 text-sm tracking-widest text-primary">CLASS POINTS</p>
      <h1 className="mt-1 font-display text-4xl">Allocate Class Points</h1>
      <p className="mt-2 text-muted">
        A new fighter begins at character level 1, with {STARTING_POINTS} class points and no experience. That level is not the spire's level. Value = (character level + the points you place) × that class's proficiency. Mana uses that same sum for Intelligence, then adds half the Wisdom points and half the Charisma points, and multiplies by the Intelligence proficiency. Focus adds to mana recovery each round. Wisdom is still range. A dash stays zero. You can add and remove points until you save. After that, a placed point stays.
      </p>
      <Notice />
      <div className="mt-4 flex flex-wrap gap-2">
        {profile.fighters.map((fighter) => (
          <button
            key={fighter.id}
            type="button"
            onClick={() => setActive(fighter.id)}
            className={`min-h-11 rounded-lg border px-3 text-sm ${fighter.id === selected.id ? "border-primary bg-surface-2" : "border-border bg-surface"}`}
          >
            {fighter.name}
            <span className="ml-2 tabular-nums text-muted">{fighter.unspent} left</span>
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
        <p className="text-sm tracking-widest text-muted">
          {selected.slot ? `SPOT ${selected.slot}` : "HELD BACK"} · {CLASSES[selected.classId].name.toUpperCase()}
        </p>
        <PointAllocator
          fighter={selected}
          pool={profile.pointPool ?? 0}
          adjustable
          onDelta={(attr, delta) => changePoint(selected.id, attr, delta)}
          onSuggest={() => applySuggestedAllocation(selected.id)}
          onRename={(name) => renameFighter(selected.id, name)}
          suggestLabel="Suggested Allocation"
          suggestAlwaysAvailable
        />
      </div>
      <div className="sticky bottom-0 mt-6 border-t border-border bg-bg py-3">
        <PrimaryButton type="button" className="w-full" disabled={!ready} onClick={lockGifts}>
          Save class points and go to village
        </PrimaryButton>
      </div>
    </main>
  );
}
