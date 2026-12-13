import { CARD_INFO } from "@/game/data";
import { AscensionCardDetails } from "./AscensionCards";
import { useGame, useProfile } from "@/game/store";
import { GearRewardOptions } from "./EquipmentPanel";
import { GhostButton, Notice, PrimaryButton, TopBar } from "./ui";

export function AscensionRewardScreen() {
  const profile = useProfile();
  const claim = useGame((state) => state.claimAscensionReward);
  const claimCard = useGame((state) => state.claimAscensionEliteCard);
  const goHome = useGame((state) => state.goHome);
  const tree = profile?.runTree;
  const reward = tree?.ascensionReward;
  if (!profile || !tree?.ascensionLevel || !reward) return null;
  const summit = reward.kind === "summit";

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-4 sm:px-6">
      <TopBar onBack={goHome} backLabel="Save and exit" />
      <section className="mt-4 grid gap-4 rounded-xl border border-primary/30 bg-surface p-4 sm:p-6">
        <p className="text-sm font-semibold text-primary">Ascension playtest · Level {tree.ascensionLevel}</p>
        <h1 className="font-display text-3xl">{summit ? "Ascension summit conquered" : "Ascension rewards"}</h1>
        {summit ? <p className="text-sm text-muted">Completion was recorded in this playtest ledger. Choose a reward to return to the Home Village.</p> : null}
        <Notice />
        {reward.choices.length ? <GearRewardOptions fighters={profile.fighters} choices={reward.choices} onClaim={claim} /> : null}
        {summit || reward.choices.length ? (
          <PrimaryButton type="button" className="w-full justify-center" onClick={() => claim(null)}>
            Take {summit ? 250 : 75} credits
          </PrimaryButton>
        ) : null}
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
