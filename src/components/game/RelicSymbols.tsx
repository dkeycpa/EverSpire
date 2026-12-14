import { useState, type ReactNode } from "react";
import { dealerOwned, RELICS, relicPercent, relicRanks, type RelicId } from "@/game/relics";
import type { BattleState, Profile } from "@/game/types";

const EMBLEMS: Record<RelicId | "dealer", ReactNode> = {
  shield: <><path d="M16 3 27 7v8c0 6-4 11-11 14C9 26 5 21 5 15V7z" fill="currentColor" fillOpacity=".2" /><path d="m16 9 5 5-5 7-5-7zM12 14h8" /></>,
  sword: <><path d="m10 21 13-16 5-1-1 5L13 24z" fill="currentColor" fillOpacity=".25" /><path d="m7 18 10 10m-7-5-5 5m-2-2 4 4" /></>,
  claw: <><path d="M7 7c5 1 9 5 9 12 0 5-4 9-9 10 4-3 4-7 2-9-3-4-4-8-2-13z" fill="currentColor" fillOpacity=".25" /><path d="M15 5c7 3 10 9 7 15m0-16c7 3 9 10 5 15M8 13l4-1m-3 5 5-1" /></>,
  blood: <><path d="M12 3C10 9 5 12 5 17a7 7 0 0 0 14 0c0-5-5-8-7-14zm12 9c-1 4-5 7-5 11a5 5 0 0 0 10 0c0-4-4-7-5-11z" fill="currentColor" fillOpacity=".3" /><path d="M8 17q0 4 4 4" /></>,
  breeze: <><path d="M5 9h16c6 0 6-7 1-6m-19 13h23c6 0 5 7 0 7M6 23h11c5 0 5 6 1 6" /></>,
  dealer: <><rect x="4" y="7" width="12" height="19" rx="2" transform="rotate(-15 10 17)" /><rect x="16" y="7" width="12" height="19" rx="2" transform="rotate(15 22 17)" /><rect x="10" y="4" width="12" height="21" rx="2" fill="#201621" /><path d="m16 9 3 5-3 5-3-5z" fill="currentColor" fillOpacity=".5" /></>,
};

export function RelicSymbol({ id }: { id: keyof typeof EMBLEMS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {EMBLEMS[id]}
    </svg>
  );
}

export function CombatRelics({ profile, battle, activateDealer }: { profile: Profile; battle: BattleState; activateDealer: () => void }) {
  const [inspected, setInspected] = useState<RelicId | "dealer" | null>(null);
  if (battle.ascensionLevel) return null;
  const ranks = relicRanks(profile);
  const earned = RELICS.filter((relic) => ranks[relic.id]);
  const dealer = dealerOwned(profile);
  if (!earned.length && !dealer) return null;
  const state = battle.dealerActive ? "active" : profile.dealer?.charged ? "charged" : "uncharged";
  const canActivate = state === "charged" && battle.phase === "assign";
  const selected = earned.find((relic) => relic.id === inspected);
  return (
    <div className="combat-relics">
      <div className="combat-relic-row" role="group" aria-label="Combat relics">
        {earned.map((relic) => (
          <button key={relic.id} type="button" className={`relic-symbol relic-${relic.id}`} aria-label={`${relic.name}, Rank ${ranks[relic.id]}`}
            aria-expanded={inspected === relic.id} onClick={() => setInspected(inspected === relic.id ? null : relic.id)}>
            <RelicSymbol id={relic.id} />
          </button>
        ))}
        {dealer ? (
          <button type="button" className={`relic-symbol relic-dealer is-${state}`}
            aria-label={canActivate ? "Dealer, charged. Activate" : `Dealer, ${state}`}
            aria-expanded={inspected === "dealer"} onClick={() => {
              if (canActivate) activateDealer();
              setInspected(canActivate || inspected !== "dealer" ? "dealer" : null);
            }}>
            <RelicSymbol id="dealer" />
            {state === "active" ? <span aria-hidden="true">+1</span> : null}
          </button>
        ) : null}
      </div>
      {selected || (dealer && inspected === "dealer") ? (
        <div className="relic-inspection" role="status">
          {selected ? (
            <><strong>{selected.name} · Rank {ranks[selected.id]}</strong><p>Team-wide {selected.effect} +{relicPercent(ranks[selected.id]!)}</p></>
          ) : (
            <><strong>Dealer · {state}</strong><p>{state === "active" ? "Draw one extra card each hand for this battle." : state === "charged" ? "Activate during your card assignment phase." : "Recharge in the Hall of Legends for 250 credits."}</p></>
          )}
        </div>
      ) : null}
    </div>
  );
}
