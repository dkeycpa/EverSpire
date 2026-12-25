import { OATH, oathUnlocked } from "@/game/eternalOath";
import { COLOSSUS, colossusUnlocked, ELITE_UNLOCK } from "@/game/eliteBoss";
import { ColossusModel } from "./ColossusModel";
import { ColossusRecord } from "./EliteBossScreen";
import * as Dialog from "@radix-ui/react-dialog";
import { publicAsset } from "@/lib/public-asset";
import { GhostButton, PrimaryButton } from "./ui";
import { ASCENSION_MAX_LEVEL } from "@/game/ascension";
import { DEALER_COST, DEALER_REQUIREMENTS, dealerOwned, RELICS, relicPercent, relicRanks } from "@/game/relics";
import { useGame, useProfile } from "@/game/store";
import { RelicSymbol } from "./RelicSymbols";

export function HallOfLegends() {
  const profile = useProfile();
  const task = useGame((state) => state.task);
  const setTask = useGame((state) => state.setTask);
  const charge = useGame((state) => state.chargeDealer);
  const inspectElite = useGame((state) => state.openElitePrep);
  const notice = useGame((state) => state.notice);
  if (!profile) return null;
  const ranks = relicRanks(profile);
  const owned = dealerOwned(profile);
  const charged = owned && profile.dealer?.charged;
  const chargeStatus = !owned ? "Locked until all five faction relics are mastered."
    : charged ? "Charged and ready for a Standard battle."
    : profile.credits < DEALER_COST ? `You have ${profile.credits} credits. Charging requires ${DEALER_COST}.` : "Uncharged.";
  return (
    <Dialog.Root open={task === "legends"} onOpenChange={(open) => setTask(open ? "legends" : "none")}>
      <div className="ever-village-legends">
        <img src={publicAsset("/hall-of-legends.svg")} alt="" />
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="ever-village-hotspot ever-village-legends-door"
            aria-label="Enter the Hall of Legends"
          >
            <span>Hall of Legends</span>
          </button>
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="card-vendor-backdrop" />
        <Dialog.Content className="card-vendor-window hall-of-legends-window">
          <header className="card-vendor-header flex-wrap">
            <Dialog.Title className="font-display text-2xl sm:text-3xl">Hall of Legends</Dialog.Title>
            <Dialog.Close asChild>
              <GhostButton type="button">Return to Village</GhostButton>
            </Dialog.Close>
          </header>
          <div className="card-vendor-stock overscroll-contain">
            <p className="font-display text-xl text-primary">Glory awaits those who dare.</p>
            <Dialog.Description className="mt-3 text-sm leading-relaxed text-[#e6d4b2]">
              The Hall of Legends is home to extraordinary adversaries whose defeat demands more than strength alone. Assemble your company, master your tactics, and face the most formidable foes EverSpire has to offer.
            </Dialog.Description>
            <section aria-labelledby="faction-trophies-title" className="mt-5">
              <h3 id="faction-trophies-title" className="font-display text-2xl">Faction relics</h3>
              <div className="relic-gallery mt-2">
                {RELICS.map((relic) => {
                  const rank = ranks[relic.id] ?? 0;
                  const tier = rank === ASCENSION_MAX_LEVEL ? "mastered" : rank >= 7 ? "gold" : rank >= 4 ? "silver" : rank > 0 ? "iron" : "locked";
                  return (
                    <article className={`relic-trophy is-${tier}`} key={relic.id} aria-label={relic.name}>
                      <div className={`relic-trophy-emblem relic-${relic.id}`}><RelicSymbol id={relic.id} /></div>
                      <div className="min-w-0">
                        <h4 className="font-display text-lg">{relic.name}</h4>
                        <p className="text-sm text-muted">{relic.region} · {relic.available ? rank ? `Rank ${rank}${tier === "mastered" ? " · Mastered" : ""}` : "Locked" : "Future faction"}</p>
                        <p className="mt-1 text-sm">{relic.effect} +{relicPercent(rank)} · Max +{relicPercent(ASCENSION_MAX_LEVEL)}</p>
                        <p className="text-xs text-muted">Highest Ascension {rank > 0 ? `Level ${rank}` : "—"}</p>
                        <progress className="relic-progress" max={ASCENSION_MAX_LEVEL} value={rank} aria-label={`${relic.name} mastery, ${rank} of ${ASCENSION_MAX_LEVEL}`} />
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
            <section className="card-vendor-item mt-5" aria-labelledby="dealer-trophy-title">
              <div className="flex items-center gap-3">
                <div className="relic-trophy-emblem relic-dealer"><RelicSymbol id="dealer" /></div>
                <div><p className="text-xs text-primary">Master Relic</p><h3 id="dealer-trophy-title" className="font-display text-xl">Dealer</h3></div>
              </div>
              <p className="mt-2 text-sm">Activate during a Standard battle to draw one extra card immediately and in each hand for the rest of that battle.</p>
              <p className="text-sm text-muted" role="status">{chargeStatus}</p>
              {!owned ? (
                <ul className="mt-2 grid gap-1 text-sm">
                  {RELICS.filter((relic) => DEALER_REQUIREMENTS.includes(relic.id)).map((relic) => <li key={relic.id}>{relic.name} · {relic.available ? `Rank ${ranks[relic.id] ?? 0}/${ASCENSION_MAX_LEVEL}` : "Future faction"}</li>)}
                </ul>
              ) : null}
              <PrimaryButton type="button" className="mt-3" disabled={!owned || charged || profile.credits < DEALER_COST} onClick={charge}>
                Charge Dealer · {DEALER_COST} credits
              </PrimaryButton>
              {notice ? <p className="text-sm" role="status">{notice}</p> : null}
            </section>
            <section aria-labelledby="elite-boss-title" className="card-vendor-item mt-5">
              <h3 id="elite-boss-title" className="font-display text-lg">Elite Boss Encounters</h3>
              <div className="mt-2 flex items-center gap-3">
                <div className="size-20 shrink-0 rounded-lg bg-black/30">
                  <ColossusModel dormant={!profile.eliteRecords?.[COLOSSUS.id]?.firstVictory} />
                </div>
                <div>
                  <h4 className="font-display text-lg">{COLOSSUS.name}</h4>
                  {colossusUnlocked(profile) ? <p className="text-sm text-primary">Unlocked · Endurance</p> : <p className="text-sm text-muted">{ELITE_UNLOCK}</p>}
                  <ColossusRecord profile={profile} />
                </div>
              </div>
              <GhostButton type="button" className="mt-3" onClick={() => inspectElite()}>Inspect the Colossus</GhostButton>
              <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
                <img src={publicAsset("/battle/eternal-oath.webp")} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
                <div className="min-w-0">
                  <h4 className="font-display text-lg">{OATH.name}</h4>
                  <p className="text-sm text-muted">{oathUnlocked(profile) ? "Unlocked · Recommended Level 3 with equipment" : OATH.unlock}</p>
                  <p className="text-xs text-muted">An undead guardian and his spellcasting master.</p>
                  <ColossusRecord profile={profile} id={OATH.id} />
                </div>
              </div>
              <GhostButton type="button" className="mt-3" onClick={() => inspectElite(OATH.id)}>Inspect the Eternal Oath</GhostButton>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
