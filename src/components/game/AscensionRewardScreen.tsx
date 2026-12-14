import { ASCENSION_LABEL, ASCENSION_MAX_LEVEL, ASCENSION_PLAYTEST } from "@/game/ascension";
import { relicForFaction, relicPercent, relicRanks } from "@/game/relics";
import { RelicSymbol } from "./RelicSymbols";
import { CARD_INFO } from "@/game/data";
import { AscensionCardDetails } from "./AscensionCards";
import { useGame, useProfile } from "@/game/store";
import { GearRewardOptions } from "./EquipmentPanel";
import { GhostButton, Notice, PrimaryButton, TopBar } from "./ui";

export function AscensionRewardScreen() {
  const profile = useProfile();
  const claim = useGame((state) => state.claimAscensionReward);
  const claimCard = useGame((state) => state.claimAscensionEliteCard);
  const claimStandard = useGame((state) => state.claimFightGear);
  const goHome = useGame((state) => state.goHome);
  const tree = profile?.runTree;
  const standardGear = tree?.standardGearReward;
  if (profile && standardGear?.length) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-4 sm:px-6">
        <TopBar onBack={goHome} backLabel="Save and exit" />
        <section className="mt-4 grid gap-4 rounded-xl border border-primary/30 bg-surface p-4 sm:p-6">
          <h1 className="font-display text-3xl">Choose your equipment reward</h1>
          <GearRewardOptions fighters={profile.fighters} choices={standardGear} onClaim={claimStandard} />
          <GhostButton type="button" className="justify-center" onClick={() => claimStandard(null)}>Reject both · Take 75 credits</GhostButton>
        </section>
      </main>
    );
  }
  const reward = tree?.ascensionReward;
  if (!profile || !tree?.ascensionLevel || !reward) return null;
  const summit = reward.kind === "summit";
  const relic = summit && reward.relicRank ? relicForFaction(tree.faction) : undefined;
  const rank = relic && summit && relicRanks(profile)[relic.id] === reward.relicRank ? reward.relicRank : undefined;

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-4 sm:px-6">
      <TopBar onBack={goHome} backLabel="Save and exit" />
      <section className="mt-4 grid gap-4 rounded-xl border border-primary/30 bg-surface p-4 sm:p-6">
        <p className="text-sm font-semibold text-primary">{ASCENSION_LABEL} · Level {tree.ascensionLevel}</p>
        <h1 className="font-display text-3xl">{summit ? "Ascension summit conquered" : "Ascension rewards"}</h1>
        {summit ? <p className="text-sm text-muted">{ASCENSION_PLAYTEST ? "Completion was recorded in this playtest ledger. " : ""}Choose a reward to return to the Home Village.</p> : null}
        {relic && rank ? (
          <section className={`relic-trophy ${rank === ASCENSION_MAX_LEVEL ? "is-mastered" : "is-gold"}`} aria-label="Relic award">
            <div className={`relic-trophy-emblem relic-${relic.id}`}><RelicSymbol id={relic.id} /></div>
            <div>
              <h2 className="font-display text-xl">{relic.name} · {rank === 1 ? "Relic earned" : rank === ASCENSION_MAX_LEVEL ? "Mastered · Rank 10" : `Rank ${rank} Achieved`}</h2>
              <p className="text-sm">Team-wide {relic.effect} +{relicPercent(rank)} during Standard Expeditions.</p>
            </div>
          </section>
        ) : null}
        <Notice />
        {summit || reward.choices.length ? (
          <PrimaryButton type="button" className="w-full justify-center" onClick={() => claim(null)}>
            {!summit ? "Decline equipment · " : ""}Take {summit ? 250 : 75} credits
          </PrimaryButton>
        ) : null}
        {reward.choices.length ? <GearRewardOptions fighters={profile.fighters} choices={reward.choices} onClaim={claim} /> : null}
        {reward.kind === "gear" && reward.cards?.length && tree.ascensionDeck ? (
          <section className="grid gap-3 border-t border-border pt-3" aria-label="Elite card reward">
            <h2 className="font-display text-xl">Choose one Elite card</h2>
            {reward.cards.map((kind) => (
              <AscensionCardDetails key={kind} kind={kind} rank={tree.ascensionDeck!.rank}>
                <GhostButton type="button" onClick={() => claimCard(kind)}>Take {CARD_INFO[kind].name}</GhostButton>
              </AscensionCardDetails>
            ))}
            <GhostButton type="button" onClick={() => claimCard(null)}>Decline cards</GhostButton>
          </section>
        ) : null}
      </section>
    </main>
  );
}
