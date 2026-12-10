import { FactionSelect } from "./FactionSelect";
import { HallOfLegends } from "./HallOfLegends";
import { publicAsset } from "@/lib/public-asset";
import { useEffect, useState } from "react";
import { Layers3 } from "lucide-react";
import { CARD_INFO, CARD_KINDS, canUpgradeCard, cardRank, characterLevel, CLASSES, deckCounts, fighterGearStats, pointCost, POTION_COST, POTIONS, potionName, SHOP, upgradeCost } from "@/game/data";
import { canEquipGear, gearById, gearDescription, gearSlotLabel, gearSlots, GEAR } from "@/game/items";
import { useGame, useProfile } from "@/game/store";
import type { CardKind } from "@/game/types";
import { GEAR_SLOTS } from "@/game/types";
import { DeckPiles } from "./PileDialog";
import { PointAllocator } from "./PointAllocator";
import { GhostButton, Notice, Panel, Portrait, PrimaryButton, TopBar, XpBar } from "./ui";
import { WornCard } from "./WornCard";
import { MedievalFigure } from "./Figure";

function isDeckCard(item: (typeof SHOP)[number]): item is (typeof SHOP)[number] & { id: CardKind } {
  return item.id !== "tonic";
}

export function CampScreen() {
  const profile = useProfile();
  const task = useGame((state) => state.task);
  const setTask = useGame((state) => state.setTask);
  const selectedFighterId = useGame((state) => state.selectedFighterId);
  const selectFighter = useGame((state) => state.selectFighter);
  const swapFighters = useGame((state) => state.swapFighters);
  const moveSlot = useGame((state) => state.moveSlot);
  const tend = useGame((state) => state.tend);
  const useTonic = useGame((state) => state.useTonic);
  const buy = useGame((state) => state.buy);
  const buyPotion = useGame((state) => state.buyPotion);
  const buyPoint = useGame((state) => state.buyPoint);
  const upgradeCard = useGame((state) => state.upgradeCard);
  const packPotion = useGame((state) => state.packPotion);
  const unpackPotion = useGame((state) => state.unpackPotion);
  const equipGear = useGame((state) => state.equipGear);
  const sellStashedGear = useGame((state) => state.sellStashedGear);
  const sellEquippedGear = useGame((state) => state.sellEquippedGear);
  const openRunMap = useGame((state) => state.openRunMap);
  const goHome = useGame((state) => state.goHome);
  const changePoint = useGame((state) => state.changePoint);
  const suggestFighter = useGame((state) => state.suggestFighter);
  const renameFighter = useGame((state) => state.renameFighter);
  const [vendor, setVendor] = useState<"supplies" | "cards" | "training">("supplies");
  const [cardCounter, setCardCounter] = useState<"purchase" | "upgrade">("purchase");
  const [deckPile, setDeckPile] = useState<"draw" | "discard" | "deck" | null>(null);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  useEffect(() => {
    if (task !== "shop" || vendor === "training") return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTask("none");
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [task, vendor, setTask]);
  if (!profile || profile.setup !== "ready") return null;

  const field = profile.fighters.filter((fighter) => fighter.slot != null).sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9));
  const bench = profile.fighters.filter((fighter) => fighter.slot == null);
  const selected = profile.fighters.find((fighter) => fighter.id === selectedFighterId) ?? null;
  const counts = deckCounts(profile.deck);
  const nextPointNumber = (profile.pointPurchases ?? 0) + 1;
  const nextPointCost = pointCost(nextPointNumber);
  const highestHeroLevel = Math.max(1, ...profile.fighters.map(characterLevel));
  const purchasableCards = SHOP.filter(isDeckCard).filter((item) => item.cost <= 100);
  const upgradeableCards = [...profile.deck]
    .filter((card) => canUpgradeCard(card.kind) && cardRank(card) < highestHeroLevel)
    .sort((a, b) => CARD_KINDS.indexOf(a.kind) - CARD_KINDS.indexOf(b.kind) || cardRank(a) - cardRank(b));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-3 sm:px-6">
      <TopBar onBack={goHome} backLabel="Climbers" />
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary">Home Village</p>
          <h1 className="font-display text-3xl sm:text-4xl">Prepare for the Climb</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Rest, restock supplies, refine your deck, and train your heroes before the next expedition.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="rounded-lg border border-border bg-surface px-3 py-2 text-sm tabular-nums">{profile.credits} credits · {profile.tonics} tonics</p>
          <GhostButton type="button" onClick={() => setBriefingOpen(true)}>Briefing</GhostButton>
          {(profile.fightLog?.length ?? 0) > 0 ? <GhostButton type="button" onClick={() => setLogOpen(true)}>Last fight</GhostButton> : null}
        </div>
      </div>
      {task === "shop" && vendor !== "training" ? null : <Notice />}
      <section className="ever-village-scene mt-4" aria-label="Home village and current party">
        <img src={publicAsset("/village-square.svg")} alt="" className="absolute inset-0 h-full w-full object-fill" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/75" />
        <div className="ever-village-content relative z-10 p-3 sm:p-5">
          <div className="flex items-start justify-between gap-3 pr-12 sm:pr-14">
            <div className="max-w-md rounded-xl border border-[#b88a43]/50 bg-[#17130f]/80 px-3 py-2 shadow-lg backdrop-blur-sm sm:px-4 sm:py-3">
              <p className="font-display text-xl text-[#f5e8ca] sm:text-2xl">The Village Crossroads</p>
              <p className="mt-1 hidden text-sm text-[#d2c3a6] sm:block">Your party gathers here before the next expedition.</p>
            </div>
            <div className="rounded-xl border border-[#b88a43]/50 bg-[#17130f]/80 px-3 py-2 text-right text-xs text-[#f5e8ca] shadow-lg backdrop-blur-sm sm:text-sm">
              <p className="font-semibold">Level {profile.campaignLevel} · Room {profile.room}</p>
              <p className="text-[10px] text-[#d2c3a6] sm:text-xs">Next expedition</p>
            </div>
          </div>

          <button
            type="button"
            className="ever-village-deck-button absolute right-3 top-3 z-20 sm:right-5 sm:top-5"
            onClick={() => setDeckPile("deck")}
            aria-label={`View whole deck, ${profile.deck.length} cards`}
            title="View your deck"
          >
            <Layers3 className="size-5" />
            <span className="ever-village-deck-count">{profile.deck.length}</span>
          </button>
          {/* The stalls and road themselves are the navigation: no extra vendor cards. */}
          <button
            type="button"
            className="ever-village-hotspot ever-village-supplies"
            onClick={() => { setVendor("supplies"); setTask("shop"); }}
            aria-label="Enter the Supplies Vendor"
            title="Supplies Vendor"
          ><span>Supplies</span></button>
          <button
            type="button"
            className="ever-village-hotspot ever-village-cards"
            onClick={() => { setVendor("cards"); setCardCounter("purchase"); setTask("shop"); }}
            aria-label="Enter the Card Vendor"
            title="Card Vendor"
          ><span>Cards</span></button>
          <button
            type="button"
            className="ever-village-hotspot ever-village-training"
            onClick={() => { setVendor("training"); setTask("shop"); }}
            aria-label={`Enter the Training Hall. Next class point costs ${nextPointCost} credits.`}
            title="Enter the Training Hall"
          ><span>Training Hall</span></button>

          <HallOfLegends />

          <div className="ever-village-party" role="group" aria-label="Your current party">
            {field.map((fighter) => (
              <button
                key={fighter.id}
                type="button"
                className={`ever-village-hero${fighter.id === selectedFighterId ? " is-selected" : ""}`}
                title={task === "tonic" ? `Use a tonic on ${fighter.name}` : `${fighter.name}, ${CLASSES[fighter.classId].name}`}
                aria-label={task === "tonic" ? `Use a tonic on ${fighter.name}` : `Select ${fighter.name}, ${CLASSES[fighter.classId].name}`}
                aria-pressed={fighter.id === selectedFighterId}
                onClick={() => (task === "tonic" ? useTonic(fighter.id) : selectFighter(fighter.id))}
              >
                <div className="ever-village-avatar"><MedievalFigure id={fighter.classId} moving={false} /></div>
                <div className="ever-village-nameplate">
                  <span>{fighter.name}</span>
                  <small>{CLASSES[fighter.classId].name} · Lv {characterLevel(fighter)}</small>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
      <DeckPiles deck={profile.deck} draw={null} discard={null} hideButtons openPile={deckPile} onOpenChange={(pile) => setDeckPile(pile === "exhausted" ? null : pile)} />
      {profile.expedition ? (
        <section className="mt-4">
          <h2 className="font-display text-2xl">Held back</h2>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {bench.map((fighter) => {
              const stats = fighterGearStats(fighter);
              const pressed = fighter.id === selectedFighterId;
              return (
                <li key={fighter.id}>
                  <button
                    type="button"
                    onClick={() => (task === "tonic" ? useTonic(fighter.id) : swapFighters(fighter.id))}
                    aria-pressed={pressed}
                    className={`flex w-full items-center gap-2 rounded-xl border bg-surface p-2 text-left ${pressed ? "border-primary" : "border-border"}`}
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg">
                      <Portrait id={fighter.classId} alt="" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{fighter.name}</p>
                      <p className="truncate text-xs text-muted">{CLASSES[fighter.classId].name}</p>
                      <p className="text-xs tabular-nums text-muted">
                        {fighter.hp}/{stats.hp}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {selected ? (
        <Panel className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display text-xl">{selected.name}</p>
              <p className="text-sm text-muted">{selected.slot ? `Spot ${selected.slot}` : "Held back"}</p>
            </div>
            {selected.slot ? (
              <div className="flex flex-wrap gap-2">
                <GhostButton type="button" onClick={() => moveSlot(selected.id, -1)} disabled={selected.slot === 1}>
                  Toward the gap
                </GhostButton>
                <GhostButton type="button" onClick={() => moveSlot(selected.id, 1)} disabled={selected.slot === 4}>
                  Step back
                </GhostButton>
              </div>
            ) : (
              <p className="text-sm text-muted">Tap someone in the line to send them in.</p>
            )}
          </div>
          <StatsLine fighterId={selected.id} />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <section className="min-w-0" aria-labelledby="backpack-title">
              <p id="backpack-title" className="text-sm tracking-widest text-muted">BACKPACK</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[0, 1].map((slot) => {
                  const item = selected.backpack?.[slot] ?? null;
                  return (
                    <div key={slot} className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                      <span className="text-sm">{item ? potionName(item) : `Slot ${slot + 1} empty`}</span>
                      {item ? (
                        <GhostButton type="button" onClick={() => unpackPotion(selected.id, slot as 0 | 1)}>
                          Unload
                        </GhostButton>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {POTIONS.filter((potion) => (profile.potions?.[potion.id] ?? 0) > 0).map((potion) => (
                  <GhostButton key={potion.id} type="button" onClick={() => packPotion(selected.id, potion.id)}>
                    Pack {potion.name} ({profile.potions[potion.id]})
                  </GhostButton>
                ))}
              </div>
            </section>
            <section className="min-w-0" aria-labelledby="equipment-title">
              <p id="equipment-title" className="text-sm tracking-widest text-muted">EQUIPMENT</p>
              <p className="mt-1 text-xs text-muted">Some pieces, such as the Woodland Cowel, occupy both head and chest.</p>
              <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label={`${selected.name}'s equipment slots`}>
                {GEAR_SLOTS.map((slot) => {
                  const equippedId = selected.equipment?.[slot];
                  const equipped = gearById(equippedId);
                  const coveringItem = !equippedId
                    ? Object.entries(selected.equipment ?? {}).flatMap(([anchor, id]) => {
                        const item = gearById(id);
                        return item && anchor !== slot && gearSlots(item).includes(slot) ? [item] : [];
                      })[0]
                    : undefined;
                  const options = (profile.itemStash ?? []).flatMap((id) => {
                    const item = gearById(id);
                    return item && canEquipGear(item, selected.classId, slot) ? [item] : [];
                  });
                  return (
                    <li key={slot} className="flex min-h-16 flex-col justify-center rounded-lg border border-dashed border-border bg-surface/40 px-3 py-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{slot}</span>
                      <span className="mt-0.5 text-sm">{equipped?.name ?? (coveringItem ? `Occupied by ${coveringItem.name}` : "Empty")}</span>
                      {equipped ? <small className="text-xs text-primary">{gearDescription(equipped)}</small> : null}
                      <select
                        className="mt-1 min-h-9 rounded border border-border bg-bg px-2 text-xs"
                        aria-label={`${selected.name} ${slot} equipment`}
                        value={equippedId ?? ""}
                        disabled={Boolean(coveringItem)}
                        onChange={(event) => equipGear(selected.id, slot, event.target.value as Parameters<typeof equipGear>[2])}
                      >
                        <option value="">{coveringItem ? `Occupied by ${coveringItem.name}` : equipped ? "Unequip" : "Choose from stash"}</option>
                        {options.map((item, index) => (
                          <option key={`${item.id}-${index}`} value={item.id}>{item.name} · {gearDescription(item)}</option>
                        ))}
                      </select>
                      {equipped ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <GhostButton type="button" className="min-h-8 px-2 py-1 text-xs" onClick={() => equipGear(selected.id, slot, "")}>
                            Unequip
                          </GhostButton>
                          <GhostButton type="button" className="min-h-8 px-2 py-1 text-xs" onClick={() => sellEquippedGear(selected.id, slot)}>
                            Sell for {equipped.sellPrice} credits
                          </GhostButton>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 rounded-lg border border-border bg-surface/50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Gear Stash · {(profile.itemStash ?? []).length}</p>
                {(profile.itemStash ?? []).length ? (
                  <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                    {(profile.itemStash ?? []).map((id, index) => {
                      const item = gearById(id);
                      return item ? (
                        <li key={`${id}-${index}`} className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2 py-1.5">
                          <span className="min-w-0 text-sm">{item.name} <span className="text-xs text-muted">({gearSlotLabel(item)} · {gearDescription(item)})</span></span>
                          <GhostButton type="button" className="min-h-8 shrink-0 px-2 py-1 text-xs" onClick={() => sellStashedGear(index)} aria-label={`Sell ${item.name} for ${item.sellPrice} credits`}>
                            Sell · {item.sellPrice}
                          </GhostButton>
                        </li>
                      ) : null;
                    })}
                  </ul>
                ) : <p className="mt-1 text-sm text-muted">Treasure finds will wait here until equipped.</p>}
              </div>
            </section>
          </div>
        </Panel>
      ) : null}

      <h2 className="mt-6 font-display text-2xl">Tasks</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <GhostButton type="button" onClick={tend} disabled={profile.tended}>
          {profile.tended ? "Wounds already tended" : "Tend the wounded"}
        </GhostButton>
        <GhostButton type="button" onClick={() => setTask(task === "tonic" ? "none" : "tonic")} disabled={profile.tonics <= 0}>
          {task === "tonic" ? "Cancel tonic" : `Use a tonic (${profile.tonics})`}
        </GhostButton>
        <GhostButton type="button" onClick={() => setTask(task === "gifts" ? "none" : "gifts")}>
          {task === "gifts" ? "Close gifts" : "Shape gifts"}
        </GhostButton>
      </div>
      {task === "tonic" ? <p className="mt-2 text-sm text-primary">Tap a fighter to spend a tonic.</p> : null}

      {task === "shop" && vendor === "training" ? (
        <Panel className="mt-3">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-2xl">Training Facility</h2><GhostButton type="button" onClick={() => setTask("none")}>Leave facility</GhostButton></div>
            <p className="mt-1 text-sm text-muted">Purchase additional class points for the company pool, then assign them to your heroes through Shape Gifts. Once placed, a point stays on that attribute.</p>
            <div className="mt-4 rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-display text-xl">Additional Class Point</p><p className="mt-1 text-sm text-muted">Purchase #{nextPointNumber} · {profile.pointPool ?? 0} unspent in pool</p><p className="mt-1 text-sm text-muted">The cost grows by 4% per purchase, rounded to the nearest credit.</p></div><GhostButton type="button" onClick={buyPoint} disabled={profile.credits < nextPointCost}>{`Purchase · ${nextPointCost} credits`}</GhostButton></div>
            </div>
          </section>
        </Panel>
      ) : null}

      {task === "shop" && vendor === "supplies" ? (
        <div className="card-vendor-backdrop" role="presentation" onClick={() => setTask("none")}>
          <section className="card-vendor-window" role="dialog" aria-modal="true" aria-labelledby="supplies-vendor-title" onClick={(event) => event.stopPropagation()}>
            <header className="card-vendor-header">
              <div>
                <p className="card-vendor-kicker">THE VILLAGE · MARKET ROW</p>
                <h2 id="supplies-vendor-title" className="font-display text-2xl sm:text-3xl">The Supplies Vendor</h2>
                <p className="mt-1 text-xs text-[#d1b98a]">Potions, tonics, and road provisions for the expedition.</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <p className="rounded-lg border border-[#b88a43]/40 bg-black/35 px-3 py-1.5 text-xs tabular-nums text-[#f3dfb0]">{profile.credits} credits</p>
                <GhostButton type="button" onClick={() => setTask("none")} aria-label="Close Supplies Vendor">Leave shop</GhostButton>
              </div>
            </header>
            <Notice />
            <div className="card-vendor-stock">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div><h3 className="font-display text-xl">Potion Shelf</h3><p className="mt-1 text-xs text-[#c4b79e]">In stock: {Object.values(profile.potions ?? {}).reduce((sum, amount) => sum + amount, 0)} potions.</p></div>
                <span className="card-vendor-level-note">{POTION_COST} credits each</span>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {POTIONS.map((potion) => (
                  <li key={potion.id} className="supply-vendor-row">
                    <span className="supply-vendor-glyph" aria-hidden="true">✦</span>
                    <div className="min-w-0 flex-1"><p className="font-display text-base text-[#f1e3c7]">{potion.name}</p><p className="mt-1 text-xs leading-relaxed text-[#bdaf94]">{potion.detail}</p><p className="mt-1 text-[10px] text-[#d4b574]">Company stock · {profile.potions?.[potion.id] ?? 0}</p></div>
                    <GhostButton type="button" className="shrink-0" onClick={() => buyPotion(potion.id)} disabled={profile.credits < POTION_COST}>Buy · {POTION_COST}</GhostButton>
                  </li>
                ))}
              </ul>
              <div className="mt-6 mb-3 flex flex-wrap items-end justify-between gap-2">
                <div><h3 className="font-display text-xl">Field Counter</h3><p className="mt-1 text-xs text-[#c4b79e]">A quick recovery tonic for the next time you return to camp.</p></div>
                <span className="card-vendor-level-note">18 credits</span>
              </div>
              {SHOP.filter((item) => item.id === "tonic").map((item) => (
                <div key={item.id} className="supply-vendor-row">
                  <span className="supply-vendor-glyph" aria-hidden="true">✧</span>
                  <div className="min-w-0 flex-1"><p className="font-display text-base text-[#f1e3c7]">{item.name}</p><p className="mt-1 text-xs leading-relaxed text-[#bdaf94]">{item.detail}</p><p className="mt-1 text-[10px] text-[#d4b574]">Company stock · {profile.tonics}</p></div>
                  <GhostButton type="button" className="shrink-0" onClick={() => buy(item.id)} disabled={profile.credits < item.cost}>Buy · {item.cost}</GhostButton>
                </div>
              ))}
            </div>
            <footer className="card-vendor-footer">Packed with care · Pay the posted price</footer>
          </section>
        </div>
      ) : null}

      {task === "shop" && vendor === "cards" ? (
        <div className="card-vendor-backdrop" role="presentation" onClick={() => setTask("none")}>
          <section
            className="card-vendor-window"
            role="dialog"
            aria-modal="true"
            aria-labelledby="card-vendor-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="card-vendor-header">
              <div>
                <p className="card-vendor-kicker">THE VILLAGE · MARKET ROW</p>
                <h2 id="card-vendor-title" className="font-display text-2xl sm:text-3xl">The Card Vendor</h2>
                <p className="mt-1 text-xs text-[#d1b98a]">A well-stocked case for new tricks and sharper techniques.</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <p className="rounded-lg border border-[#b88a43]/40 bg-black/35 px-3 py-1.5 text-xs tabular-nums text-[#f3dfb0]">{profile.credits} credits</p>
                <GhostButton type="button" onClick={() => setTask("none")} aria-label="Close Card Vendor">Leave shop</GhostButton>
              </div>
            </header>
            <Notice />

            <div className="card-vendor-counters" role="tablist" aria-label="Card Vendor counters">
              <button type="button" role="tab" aria-selected={cardCounter === "purchase"} className={cardCounter === "purchase" ? "is-selected" : ""} onClick={() => setCardCounter("purchase")}>
                <span>Card Case</span><b>{purchasableCards.length}</b>
              </button>
              <button type="button" role="tab" aria-selected={cardCounter === "upgrade"} className={cardCounter === "upgrade" ? "is-selected" : ""} onClick={() => setCardCounter("upgrade")}>
                <span>Upgrade Counter</span><b>{upgradeableCards.length}</b>
              </button>
            </div>

            <div className="card-vendor-stock" role="tabpanel">
              {cardCounter === "purchase" ? (
                <>
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                    <div><h3 className="font-display text-xl">Cards for the road</h3><p className="mt-1 text-xs text-[#c4b79e]">Common cards cost 100 credits or less. Rare cards are found during the climb.</p></div>
                    <span className="card-vendor-level-note">Card level limit follows your highest Hero · Lv {highestHeroLevel}</span>
                  </div>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {purchasableCards.map((item) => (
                      <li key={item.id} className="card-vendor-item">
                        <div className="card-vendor-card-art"><WornCard kind={item.id} rank={1} fan /></div>
                        <p className="font-display text-sm text-[#f1e3c7]">{item.name}</p>
                        <p className="min-h-12 text-[11px] leading-relaxed text-[#bdaf94]">{item.detail}</p>
                        <GhostButton type="button" className="w-full justify-center" onClick={() => buy(item.id)} disabled={profile.credits < item.cost}>{item.cost} credits</GhostButton>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                    <div><h3 className="font-display text-xl">Sharpen your deck</h3><p className="mt-1 text-xs text-[#c4b79e]">Card levels increase scaling effects and mana costs.</p></div>
                    <span className="card-vendor-level-note">Highest Hero · Lv {highestHeroLevel}</span>
                  </div>
                  {upgradeableCards.length ? (
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {upgradeableCards.map((card) => {
                        const rank = cardRank(card);
                        const cost = upgradeCost(rank);
                        return (
                          <li key={card.uid} className="card-vendor-item">
                            <div className="card-vendor-card-art"><WornCard kind={card.kind} rank={rank} fan /></div>
                            <p className="font-display text-sm text-[#f1e3c7]">{CARD_INFO[card.kind].name}</p>
                            <p className="text-xs text-[#bdaf94]">Level {rank} → {rank + 1} · maximum Lv {highestHeroLevel}</p>
                            <GhostButton type="button" className="w-full justify-center" onClick={() => upgradeCard(card.uid)} disabled={profile.credits < cost}>{`Upgrade · ${cost} credits`}</GhostButton>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="card-vendor-empty"><p className="font-display text-lg">The deck is fully honed</p><p className="mt-1 text-sm">No cards can be upgraded at your company’s current level.</p></div>
                  )}
                </>
              )}
            </div>
            <footer className="card-vendor-footer">Warm lamplight · Fresh ink · Honest prices</footer>
          </section>
        </div>
      ) : null}

      {task === "gifts" ? (
        <div className="mt-3 grid gap-3">
          {profile.fighters.map((fighter) => (
            <Panel key={fighter.id}>
              <p className="text-sm tracking-widest text-muted">
                {fighter.slot ? `SPOT ${fighter.slot}` : "HELD BACK"} · {fighter.name.toUpperCase()}
              </p>
              <PointAllocator
                fighter={fighter}
                pool={profile.pointPool ?? 0}
                onDelta={(attr, delta) => changePoint(fighter.id, attr, delta)}
                onSuggest={() => suggestFighter(fighter.id)}
                onRename={(name) => renameFighter(fighter.id, name)}
              />
            </Panel>
          ))}
        </div>
      ) : null}

      {logOpen && (profile.fightLog?.length ?? 0) > 0 ? (
        <div className="fixed inset-0 z-30 flex items-end bg-bg/70 px-3 pb-3 sm:px-6" onClick={() => setLogOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Last fight"
            className="mx-auto max-h-[70vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Last fight</h2>
              <GhostButton type="button" onClick={() => setLogOpen(false)}>
                Close
              </GhostButton>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {(profile.fightLog ?? []).map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {briefingOpen ? (
        <div className="fixed inset-0 z-30 flex items-end bg-bg/70 px-3 pb-3 sm:px-6" onClick={() => setBriefingOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Camp briefing"
            className="mx-auto max-h-[70vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Briefing</h2>
              <GhostButton type="button" onClick={() => setBriefingOpen(false)}>
                Close
              </GhostButton>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
              <li>Spot 1 stands nearest the gap and is struck first. Your strikes land on the enemy's nearest living spot.</li>
              <li>Each fighter carries a backpack of two potions, loaded here between rooms. Heal and Mana Juice restore up to 500, and never past the pool. Fortitude adds 10% of max hit points for five turns. Sleep is thrown like a ranged attack and spends 50 mana. The foe sleeps for two turns.</li>
              <li>The Card Vendor sells common cards and upgrades. Upgrades start at 100 credits and rise by 25 per card level. During a climb, Store rooms offer one random 250-credit card, one class-usable piece of gear, and the card removal service. The Training Facility sells class points starting at 100 credits, increasing by 4% per purchase.</li>
              <li>
                {profile.expedition
                  ? "Four enter the room. Tap someone held back, then someone in the line, to trade places. You can change the four before every fight."
                  : "Tap a fighter, then another, to swap. Step them toward the gap or back before you march."}
              </li>
              <li>
                Opening deck is Melee Attack ×3, Ranged Attack ×3, Block ×4. Played cards go to the discard. When the draw pile is empty, the discard is shuffled back in.
                {counts.mend > 0 ? ` Mend is in the deck (${CARD_INFO.mend.rule})` : ""}
                {counts.taunt > 0 ? ` Taunt is in the deck (${CARD_INFO.taunt.rule})` : ""}
                {counts.mend === 0 && counts.taunt === 0 ? " The quartermaster sells cards and potions." : ""}
              </li>
            </ul>
          </div>
        </div>
      ) : null}

      <div className="mt-6 border-t border-border bg-bg/95 py-3">
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor="village-expedition" className="text-sm text-muted">Choose expedition</label>
            <FactionSelect id="village-expedition" />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor="village-expedition-mode" className="text-sm text-muted">Expedition mode</label>
            <select id="village-expedition-mode" className="ever-faction-select" aria-describedby="village-ascension-status" defaultValue="standard">
              <option value="standard">Standard Expedition</option>
              <option value="ascension" disabled>Ascension Expedition — Coming Soon</option>
            </select>
            <p id="village-ascension-status" className="text-xs text-muted">Ascension Expedition · Coming Soon</p>
          </div>
          <PrimaryButton type="button" className="justify-center sm:col-span-2 lg:col-span-1 lg:mt-6" data-testid="march" onClick={openRunMap}>
            Scout the Run · View Path <span aria-hidden="true">→</span>
          </PrimaryButton>
        </div>
      </div>
    </main>
  );
}

function StatsLine({ fighterId }: { fighterId: string }) {
  const profile = useProfile();
  if (!profile) return null;
  const fighter = profile.fighters.find((entry) => entry.id === fighterId);
  if (!fighter) return null;
  const stats = fighterGearStats(fighter);
  const rows = [
    ["HP", `${fighter.hp}/${stats.hp}`],
    ["Mana", stats.mana],
    ["Mana back", stats.manaRegen],
    ["Fortitude", stats.recovery],
    ["Heal", stats.heal],
    ["Melee", stats.melee],
    ["Dexterity", stats.dexterity],
    ["Block", stats.block],
    ["Range", stats.cast],
    ["Armor", (fighter.equipment ? Object.values(fighter.equipment).reduce((armor, id) => armor + (gearById(id)?.armor ?? 0), 0) : 0)],
  ] as const;
  return (
    <div className="mt-3">
      <XpBar level={characterLevel(fighter)} xp={fighter.xp ?? 0} />
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm sm:grid-cols-4">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
      </dl>
    </div>
  );
}
