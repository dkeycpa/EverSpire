import { Coins, Gem, PackageOpen, Sparkles } from "lucide-react";
import { useGame, useProfile } from "@/game/store";
import { POTIONS } from "@/game/data";
import { gearById, gearDescription } from "@/game/items";
import { GhostButton, PrimaryButton, TopBar } from "./ui";

export function TreasureScreen() {
  const profile = useProfile();
  const faction = useGame((state) => state.faction);
  const claimTreasure = useGame((state) => state.claimTreasure);
  const node = profile?.runTree?.nodes.find((entry) => entry.id === profile.runTree?.currentNodeId);
  if (!profile || node?.kind !== "treasure" || !node.rewardItemId || !node.rewardPotionId) return null;
  const item = gearById(node.rewardItemId);
  const potion = POTIONS.find((entry) => entry.id === node.rewardPotionId);

  return (
    <main className={`treasure-room ${faction === "bandit" ? "is-bandit" : faction === "goblin" ? "is-goblin" : faction === "undead" ? "is-undead" : "is-spire"}`}>
      <div className="treasure-room-backdrop" aria-hidden="true" />
      <div className="treasure-room-shell">
        <TopBar onBack={() => useGame.setState({ screen: "map", notice: null })} backLabel="Return to the trail" />
        <section className="treasure-room-card">
          <p className="treasure-room-eyebrow"><Sparkles size={14} /> LEVEL {node.level} · TREASURE ROOM</p>
          <h1>A Scout’s lucky find</h1>
          <p className="treasure-room-copy">Among the old provisions, you find one prize worth carrying. Choose one and leave the rest behind.</p>
          <div className="treasure-choice-grid">
            <button type="button" className="treasure-choice" onClick={() => claimTreasure("item")}>
              <span className="treasure-choice-icon"><Gem size={23} /></span>
              <span className="treasure-choice-label">Take the {item?.rarity ?? "random"} gear</span>
              <strong>{item?.name ?? "A useful item"}</strong>
              <small>{item ? gearDescription(item) : "A random item from the field catalog"}</small>
              <span className="treasure-choice-action">Add to gear stash <span aria-hidden="true">→</span></span>
            </button>
            <button type="button" className="treasure-choice" onClick={() => claimTreasure("potion")}>
              <span className="treasure-choice-icon"><PackageOpen size={23} /></span>
              <span className="treasure-choice-label">Take the potion</span>
              <strong>{potion?.name ?? "A random potion"}</strong>
              <small>{potion?.detail ?? "A random potion for the road"}</small>
              <span className="treasure-choice-action">Add to supplies <span aria-hidden="true">→</span></span>
            </button>
            <button type="button" className="treasure-choice" onClick={() => claimTreasure("credits")}>
              <span className="treasure-choice-icon"><Coins size={23} /></span>
              <span className="treasure-choice-label">Take the purse</span>
              <strong>50 credits</strong>
              <small>Spend them later in the Home Village.</small>
              <span className="treasure-choice-action">Pocket the credits <span aria-hidden="true">→</span></span>
            </button>
          </div>
          <p className="treasure-room-note">The cache favors gear from the latest available tier. Within a tier, each Common item is twice as likely to appear as each Uncommon item.</p>
          <GhostButton type="button" onClick={() => useGame.setState({ screen: "map", notice: null })}>Leave without a prize</GhostButton>
        </section>
      </div>
    </main>
  );
}
