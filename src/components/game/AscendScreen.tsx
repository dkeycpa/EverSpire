import { GearRewardDialog } from "./EquipmentPanel";
import { Coins, Gem, Sparkles } from "lucide-react";
import { CARD_INFO, CLASSES } from "@/game/data";
import { gearById, gearDescription } from "@/game/items";
import { useGame, useProfile } from "@/game/store";
import { PrimaryButton, SpireMark, TopBar } from "./ui";
import { FightStatsLines } from "./FightStatsLines";
import { roomLabel } from "@/game/runTree";
import { FightReportButton } from "./FightReportButton";

export function AscendScreen() {
  const profile = useProfile();
  const goHome = useGame((state) => state.goHome);
  const faction = useGame((state) => state.faction);
  const claimBossReward = useGame((state) => state.claimBossReward);
  if (!profile) return null;
  const reward = profile.bossReward;
  if (reward && !reward.claimed) {
    const item = gearById(reward.itemId);
    const fighter = profile.fighters.find((entry) => entry.slot != null && entry.classId === reward.cardClassId)
      ?? profile.fighters.find((entry) => entry.classId === reward.cardClassId);
    const gearTrigger = item ? (
      <button type="button" className="treasure-choice">
        <span className="treasure-choice-icon"><Gem size={23} /></span>
        <span className="treasure-choice-label">{item.rarity} equipment</span>
        <strong>{item.name}</strong>
        <small>{gearDescription(item)}</small>
        <span className="treasure-choice-action">Compare equipment <span aria-hidden="true">→</span></span>
      </button>
    ) : null;
    return (
      <main className={`treasure-room ${faction === "bandit" ? "is-bandit" : faction === "goblin" ? "is-goblin" : faction === "undead" ? "is-undead" : "is-spire"}`}>
        <div className="treasure-room-backdrop" aria-hidden="true" />
        <div className="treasure-room-shell">
          <TopBar onBack={goHome} backLabel="Climbers" />
          <section className="treasure-room-card">
            <p className="treasure-room-eyebrow"><Sparkles size={14} /> FACTION COMPLETE · VICTORY CACHE</p>
            <h1>The Scout Guild pays its due</h1>
            <p className="treasure-room-copy">A final cache for bringing the faction to heel. Choose one prize; the other two return to the Guild vault.</p>
            <div className="treasure-choice-grid">
            {item ? <GearRewardDialog trigger={gearTrigger} fighters={profile.fighters} item={item.id} onClaim={(_, fighterId) => claimBossReward("item", fighterId)} /> : null}
              <button type="button" className="treasure-choice" onClick={() => claimBossReward("card")}>
                <span className="treasure-choice-icon"><Sparkles size={23} /></span>
                <span className="treasure-choice-label">Take one 250-credit card</span>
                <strong>{CARD_INFO[reward.cardKind].name}</strong>
                <small>{fighter?.name ?? CLASSES[reward.cardClassId].name} · {CLASSES[reward.cardClassId].name}. No credits spent.</small>
                <span className="treasure-choice-action">Add to deck <span aria-hidden="true">→</span></span>
              </button>
              <button type="button" className="treasure-choice" onClick={() => claimBossReward("credits")}>
                <span className="treasure-choice-icon"><Coins size={23} /></span>
                <span className="treasure-choice-label">Take 250 credits</span>
                <strong>Guild purse</strong>
                <small>Keep the credits for supplies, training, or future card upgrades.</small>
                <span className="treasure-choice-action">Add to purse <span aria-hidden="true">→</span></span>
              </button>
            </div>
            <p className="treasure-room-note">Boss gear favors the latest available tier. Within a tier, each Uncommon item is twice as likely to appear as each Common item. The card matches a class in your company.</p>
          </section>
        </div>
      </main>
    );
  }
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-5 sm:px-6">
      <TopBar onBack={goHome} backLabel="Climbers" />
      <div className="mt-10 flex flex-col items-start">
        <SpireMark />
        <p className="mt-8 text-sm tracking-widest text-primary">THE LANDING</p>
        <h1 className="mt-2 font-display text-5xl">Level {profile.campaignLevel}</h1>
        <p className="mt-4 max-w-lg text-lg text-muted">
          The spire counts the climb, not the fighters. Foes and room purses rise with level {profile.campaignLevel}. Each fighter keeps their own character level. The line refills when a new expedition begins.
        </p>
        {profile.prizeNote ? <p className="mt-4 max-w-lg text-lg">{profile.prizeNote}</p> : null}
        {profile.completedRunStats ? (
          <section className="mt-8 w-full rounded-xl border border-primary/25 bg-black/20 p-4 sm:p-5" aria-label="Completed climb fight statistics">
            <p className="text-xs font-bold tracking-[.16em] text-primary">CLIMB FIGHT REPORT</p>
            <h2 className="mt-2 font-display text-2xl">Entire run</h2>
            <div className="mt-3"><FightStatsLines stats={profile.completedRunStats} /></div>
            <h3 className="mt-6 border-t border-white/10 pt-4 text-xs font-bold tracking-[.14em] text-primary">BY COMBAT ROOM</h3>
            <div className="mt-3 space-y-4">
              {(profile.completedRoomStats ?? []).map((room) => (
                <article key={`${room.level}-${room.kind}`} className="border-b border-white/10 pb-3 last:border-0">
                  <h4 className="mb-1 text-sm font-semibold text-fg">Level {room.level} · {roomLabel(room.kind)} room</h4>
                  <FightStatsLines stats={room.stats} compact />
                </article>
              ))}
            </div>
            <div className="mt-5 border-t border-white/10 pt-4">
              <FightReportButton faction={faction} />
            </div>
          </section>
        ) : null}
        <PrimaryButton type="button" className="mt-8" onClick={() => useGame.setState({ screen: "camp", task: "none" })}>
          Return to camp
        </PrimaryButton>
      </div>
    </main>
  );
}
