import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { allyFromFighter, cardPreview, cardUsableBy, characterLevel, CLASSES, pointCost, underlyingRecovery } from "@/game/data";
import { expeditionCommitted } from "@/game/expeditionResources";
import { useGame, useProfile } from "@/game/store";
import { trainingPreview } from "@/game/training";
import type { CardKind } from "@/game/types";
import { DexterityOdds } from "./DexterityOdds";
import { PointAllocator } from "./PointAllocator";
import { GhostButton, Notice, Portrait, PrimaryButton, TopBar } from "./ui";

const PREVIEW_CARDS: CardKind[] = ["melee", "ranged", "block", "mend", "backstab", "grappling", "scorching-wave", "take-blood", "piercing-wind"];

export function TrainingScreen() {
  const profile = useProfile();
  const session = useGame(state => state.training);
  const selectFighter = useGame(state => state.selectTrainingFighter);
  const editPoint = useGame(state => state.editTrainingPoint);
  const reset = useGame(state => state.resetTrainingPoints);
  const leave = useGame(state => state.leaveTraining);
  const buy = useGame(state => state.buyPoint);
  const [confirmation, setConfirmation] = useState<"save" | "discard" | null>(null);

  if (!profile || !session) return null;
  const { fighters, pool } = trainingPreview(profile, session.draft);
  const index = fighters.findIndex(fighter => fighter.id === session.fighterId);
  const selected = fighters[index];
  const baseline = profile.fighters[index];
  const pending = Object.keys(session.draft).length > 0;
  const nextPurchase = (profile.pointPurchases ?? 0) + 1;
  const cost = pointCost(nextPurchase);

  function requestLeave(save: boolean) {
    if (pending) setConfirmation(save ? "save" : "discard");
    else leave(save);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-3 sm:px-6">
      <TopBar backLabel="Village" onBack={() => requestLeave(false)} />
      <h1 className="mt-3 font-display text-3xl sm:text-4xl">{selected ? "Class Points" : "Training Hall"}</h1>
      <Notice />
      {selected && baseline ? (
        <>
          <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Choose fighter">
            {fighters.map(fighter => <GhostButton key={fighter.id} type="button" className={`px-2.5 py-1 ${selected.id === fighter.id ? "border-primary text-primary" : ""}`}
              aria-pressed={selected.id === fighter.id} onClick={() => selectFighter(fighter.id)}>
              <span className={selected.id === fighter.id ? "text-primary" : ""}>{fighter.name}</span>
              <span className="text-xs text-muted">{fighter.unspent} left</span>
            </GhostButton>)}
          </nav>
          <section className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-surface p-2.5">
            <div className="size-14 shrink-0 overflow-hidden rounded-lg"><Portrait id={selected.classId} alt="" /></div>
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-display text-xl">{selected.name}</h2>
              <p className="text-sm text-muted">{CLASSES[selected.classId].name} · Level {characterLevel(selected)}</p>
            </div>
            <div className="flex gap-1">
              <GhostButton type="button" className="px-2.5" aria-label="Previous Fighter" title="Previous Fighter"
                disabled={index === 0} onClick={() => selectFighter(fighters[index - 1]!.id)}><ChevronLeft size={18} /></GhostButton>
              <GhostButton type="button" className="px-2.5" aria-label="Next Fighter" title="Next Fighter"
                disabled={index === fighters.length - 1} onClick={() => selectFighter(fighters[index + 1]!.id)}><ChevronRight size={18} /></GhostButton>
            </div>
          </section>
          <div className="mt-2"><TrainingStats fighter={selected} /></div>
          <PointAllocator fighter={selected} pool={pool} adjustable minimum={baseline.points}
            onDelta={(attr, delta) => editPoint(selected.id, attr, delta < 0 ? -1 : 1)} />
          <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap justify-end gap-2 border-t border-border bg-bg/95 py-2">
            <GhostButton type="button" disabled={!pending} onClick={reset}>Reset unsaved allocations</GhostButton>
            <PrimaryButton type="button" onClick={() => requestLeave(true)}>Save &amp; Return to Village</PrimaryButton>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">Choose a fighter to allocate class points. Purchased points stay in the company pool until assigned.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {fighters.map(fighter => <li key={fighter.id}>
              <button type="button" onClick={() => selectFighter(fighter.id)}
                className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-surface p-2.5 text-left hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
                <div className="size-11 shrink-0 overflow-hidden rounded-md"><Portrait id={fighter.classId} alt="" /></div>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg">{fighter.name}</span>
                  <span className="block text-xs text-muted">{CLASSES[fighter.classId].name} · Level {characterLevel(fighter)}</span>
                </span>
                <span className="text-sm text-primary">{fighter.unspent} unspent</span>
                <ChevronRight className="shrink-0 text-muted" size={18} aria-hidden="true" />
              </button>
            </li>)}
          </ul>
          <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
            <div>
              <h2 className="font-display text-lg">Purchase a class point</h2>
              <p className="text-sm text-muted">{pool} in company pool · {profile.credits} credits</p>
              <p className="text-xs text-muted">The next price increases by 4% after each purchase.</p>
            </div>
            <GhostButton type="button" disabled={profile.credits < cost || expeditionCommitted(profile.runTree)} onClick={buy}>Purchase · {cost} credits</GhostButton>
          </section>
        </>
      )}
      <AlertDialog.Root open={confirmation !== null} onOpenChange={open => { if (!open) setConfirmation(null); }}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="card-vendor-backdrop" />
          <AlertDialog.Content className="card-vendor-window hall-of-legends-window max-h-[92dvh] overflow-y-auto p-4">
            <AlertDialog.Title className="font-display text-xl">
              {confirmation === "save" ? "Confirm Class Point Allocation" : "Discard unsaved allocations?"}
            </AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-sm text-muted">
              {confirmation === "save" ? <>Once saved, allocated class points cannot normally be reallocated. Any unspent class points will remain available for future training.<br /><br />Are you satisfied with your company’s development?</>
                : "Your unsaved allocations will be discarded. Earned and purchased points will still be available."}
            </AlertDialog.Description>
            <div className="mt-4 flex flex-wrap gap-2">
              <PrimaryButton type="button" onClick={() => { leave(confirmation === "save"); setConfirmation(null); }}>
                {confirmation === "save" ? "Confirm & Return to Village" : "Discard & Return to Village"}
              </PrimaryButton>
              <AlertDialog.Cancel asChild><GhostButton type="button">Continue Training</GhostButton></AlertDialog.Cancel>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </main>
  );
}

function TrainingStats({ fighter }: { fighter: NonNullable<ReturnType<typeof useProfile>>["fighters"][number] }) {
  const unit = allyFromFighter(fighter);
  return (
    <section className="rounded-lg border border-border bg-surface p-2.5" aria-label="Effective fighter statistics">
      <p className="text-sm tabular-nums">
        Max HP <b>{unit.maxHp}</b> · Max MP <b>{unit.maxMana}</b> · Armor <b>{unit.armor ?? 0}</b> · Recovery <b>{underlyingRecovery(unit, "hp")} HP / {underlyingRecovery(unit, "mana")} MP</b>
      </p>
      <DexterityOdds dexterity={unit.dexterity} />
      <details className="mt-1 text-xs">
        <summary className="cursor-pointer py-2 text-primary">Ability previews · Rank 1</summary>
        <ul className="grid gap-1 text-muted sm:grid-cols-2">
          {PREVIEW_CARDS.filter(kind => cardUsableBy(kind, fighter.classId) && (kind !== "mend" || unit.healPower > 0))
            .map(kind => <li key={kind}>{cardPreview(unit, kind)}</li>)}
        </ul>
      </details>
    </section>
  );
}
