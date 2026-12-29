import { currentMana, expeditionCommitted, restRecovery } from "@/game/expeditionResources";
import { MerchantTonics } from "./MerchantTonics";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, Footprints, Map as MapIcon, Sparkles } from "lucide-react";
import { CARD_INFO, CARD_KINDS, deckCounts, fighterGearStats, removalCost } from "@/game/data";
import { gearById, gearDescription } from "@/game/items";
import { useGame, useProfile } from "@/game/store";
import { roomLabel } from "@/game/runTree";
import type { RoomKind, RunNode } from "@/game/types";
import { GhostButton, PrimaryButton } from "./ui";
import { WornCard } from "./WornCard";
import { ExpeditionEquipment, StoreGearComparison } from "./EquipmentPanel";
import { AscensionCardStore } from "./AscensionCards";
import { DeckPiles } from "./PileDialog";
import { ASCENSION_CHALLENGES, ASCENSION_LABEL } from "@/game/ascension";
import { AbandonExpedition } from "./AbandonExpedition";
import { FightStatsLines } from "./FightStatsLines";

function RoomGlyph({ kind }: { kind: RoomKind | "unknown" | "treasure" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (kind === "unknown") return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M8.3 8.5a3.8 3.8 0 1 1 6.4 2.7c-1.2 1-2.7 1.6-2.7 3.4" /><path d="M12 18.5v.1" /></svg>;
  if (kind === "rest") return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M12.1 21c-4.2 0-6.4-2.6-5.5-5.7.5-1.8 2-2.7 2.5-4.7 1.8 1.1 2.2 2.6 2 3.9 1.8-1.5 2.2-3.7 1.5-6.4 3.6 2.1 5.6 5.6 4.8 8.8-.6 2.4-2.5 4.1-5.3 4.1Z" /><path d="M11.8 20c-1.6-1.2-1.4-3.2.1-4.7 1.5 1.3 2.1 3.2.9 4.7" /></svg>;
  if (kind === "store") return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M7 8.5h10l2 11H5l2-11Z" /><path d="M8.5 8.5a3.5 3.5 0 0 1 7 0M12 11v5m2-4.1c-.4-.6-1-.9-2-.9-1.1 0-1.8.5-1.8 1.2 0 2 3.8.8 3.8 2.8 0 .7-.7 1.2-1.8 1.2-.9 0-1.7-.3-2.2-1" /></svg>;
  if (kind === "treasure") return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M4 10h16v9H4zM3 8h18v3H3z" /><path d="m12 8-3-3 3-2 3 2-3 3Zm0 3v8m-8-5h16" /></svg>;
  const elite = kind === "elite";
  const boss = kind === "boss";
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
    {boss ? <path d="m5 7 1.2-4L10 6l2-4 2 4 3.8-3L19 7" /> : null}
    <path d={elite || boss ? "M5 10 2 5l6 2 4-3 4 3 6-2-3 5" : "M7 9 4 5l5 2 3-2 3 2 5-2-3 5"} />
    <path d={elite || boss ? "M6 9c0-1 2-2 6-2s6 1 6 2v6c0 3-3 5-6 5s-6-2-6-5V9Z" : "M7 9c0-1 2-2 5-2s5 1 5 2v5c0 3-2 5-5 5s-5-2-5-5V9Z"} />
    <path d="M9 12h.1m5.8 0h.1M10 16l2-1 2 1" />
  </svg>;
}

function nodeX(index: number, count: number) {
  return ((index + 1) / (count + 1)) * 1000;
}

function nodeY(level: number) {
  return (10.5 - level) * 100;
}

export function RunMapScreen() {
  const [deckOpen, setDeckOpen] = useState(false);
  const profile = useProfile();
  const faction = useGame((state) => state.faction);
  const notice = useGame((state) => state.notice);
  const activateRunNode = useGame((state) => state.activateRunNode);
  const useFieldHeal = useGame((state) => state.useFieldHeal);
  const useTonic = useGame((state) => state.useTonic);
  const goHome = useGame((state) => state.goHome);
  const returnFromScout = useGame((state) => state.returnFromScout);
  const openCodex = useGame((state) => state.openCodex);
  const startBattle = useGame((state) => state.startBattle);
  const buyRunCard = useGame((state) => state.buyRunCard);
  const ensureRunStoreStock = useGame((state) => state.ensureRunStoreStock);
  const removeCard = useGame((state) => state.removeCard);
  const tree = profile?.runTree;
  const activeNode = tree?.nodes.find((node) => node.id === tree.currentNodeId);
  const nodesByLevel = useMemo(() => Array.from({ length: 10 }, (_, index) =>
    tree?.nodes.filter((node) => node.level === index + 1) ?? []), [tree?.nodes]);
  useEffect(() => {
    if (activeNode?.kind === "store" && ((tree?.ascensionLevel ? !activeNode.ascensionStoreCards : !activeNode.storeCardId) || !activeNode.storeGearId)) ensureRunStoreStock();
  }, [activeNode?.id, activeNode?.kind, activeNode?.storeCardId, activeNode?.storeGearId, activeNode?.ascensionStoreCards, ensureRunStoreStock, tree?.ascensionLevel]);
  if (!profile || !tree) return null;
  const committed = expeditionCommitted(tree);
  const current = tree.nodes.find((node) => node.id === tree.currentNodeId) ?? null;
  const selected = tree.nodes.find((node) => node.id === tree.selectedNodeId) ?? null;
  const canAdvance = tree.currentLevel === 0 || Boolean(current && tree.completedNodeIds.includes(current.id));
  const activeIds = new Set(tree.currentLevel === 0
    ? nodesByLevel[0]?.map((node) => node.id) ?? []
    : canAdvance ? current?.links ?? [] : []);
  const currentIsFight = Boolean(current && ["fight", "elite", "boss"].includes(current.kind) && !tree.completedNodeIds.includes(current.id));
  const selectable = Boolean(selected && activeIds.has(selected.id));
  const counts = deckCounts(profile.deck);
  const storeGear = current?.kind === "store" ? gearById(current.storeGearId) : undefined;

  function visibleKind(node: RunNode) {
    return node.hidden ? null : node.kind;
  }

  return (
    <main className="run-map-shell">
      <header className="run-map-topbar">
        <div className="run-map-brand"><span className="run-map-brand-mark">E</span><span className="max-[370px]:hidden">EverSpire <i className="hidden sm:inline">· Scout’s Chart</i></span></div>
        <div className="flex shrink-0 items-center gap-1.5">
          <GhostButton type="button" className="min-h-11 min-w-11 justify-center px-0" onClick={openCodex}
            aria-label="Open the encyclopedia" title="Encyclopedia">
            <BookOpen size={17} aria-hidden="true" />
          </GhostButton>
          <ExpeditionEquipment profile={profile} />
          {committed ? <AbandonExpedition /> : (
            <GhostButton type="button" className="run-map-village-link" onClick={returnFromScout}>
              <ArrowLeft size={15} /> Village
            </GhostButton>
          )}
        </div>
      </header>

      <section className="run-map-intro">
        <div>
          <p className="run-map-eyebrow"><Footprints size={14} /> EXPEDITION ROUTE · {faction === "bandit" ? "BANDIT WOODLANDS" : faction === "goblin" ? "GOBLIN WARLANDS" : faction === "undead" ? "THE UNDEAD FORTRESS" : "THE SPIRE"}</p>
          <h1>Choose your path.</h1>
          <p className="run-map-lede">Tap a room to select it. Tap it again to enter, or to reveal it first if it’s hidden.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {tree.ascensionLevel ? <p className="text-sm text-primary">{ASCENSION_LABEL} · Level {tree.ascensionLevel} · No XP</p> : null}
            <GhostButton type="button" onClick={goHome}>Save and exit</GhostButton>
            <GhostButton type="button" onClick={() => setDeckOpen(true)}>{tree.ascensionDeck ? "Ascension deck" : "Company deck"} ({(tree.ascensionDeck?.cards ?? profile.deck).length})</GhostButton>
          </div>
        </div>
      </section>

      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <details open className="min-w-0 rounded-lg border border-border p-2">
          <summary className="cursor-pointer text-sm">Company supplies and resources</summary>
          <ul className="mt-2 grid gap-2">
            {profile.fighters.filter((fighter) => fighter.slot != null).map((fighter) => {
              const stats = fighterGearStats(fighter);
              const rest = selected?.kind === "rest" && !selected.hidden && (tree.ascensionLevel || !profile.tended) ? restRecovery(fighter) : undefined;
              return <li key={fighter.id} className="flex flex-wrap items-center gap-2 text-xs">
                <span>{fighter.name} · {fighter.hp}/{stats.hp} HP · {currentMana(fighter, stats.mana)}/{stats.mana} MP
                  {rest ? ` · Rest: +${rest.hp - fighter.hp} HP, +${rest.mana - currentMana(fighter, stats.mana)} MP` : ""}
                </span>
                {committed && profile.tonics > 0 ? <GhostButton type="button" className="text-xs" disabled={fighter.hp <= 0 || fighter.hp >= stats.hp} onClick={() => useTonic(fighter.id)}>Use Field Tonic ({profile.tonics})</GhostButton> : null}
                {committed && fighter.backpack.map((potion, index) => potion === "heal" ? <GhostButton key={index} type="button" className="text-xs" disabled={fighter.hp <= 0 || fighter.hp >= stats.hp} onClick={() => useFieldHeal(fighter.id, index as 0 | 1)}>Drink Heal</GhostButton> : null)}
              </li>;
            })}
          </ul>
        </details>
        {tree.ascensionLevel ? (
          <details className="min-w-0 rounded-lg border border-border p-2">
            <summary className="cursor-pointer text-sm">Active Ascension challenges</summary>
            <ol className="mt-2 grid gap-2 text-xs">
              {ASCENSION_CHALLENGES.slice(0, tree.ascensionLevel).map((challenge) =>
                <li key={challenge.name}><b>{challenge.name}</b><p className="text-muted">{challenge.description}</p></li>)}
            </ol>
          </details>
        ) : null}
      </div>
      <DeckPiles deck={tree.ascensionDeck?.cards ?? profile.deck} deckTitle={tree.ascensionDeck ? "Ascension deck" : "Company deck"} draw={null} discard={null}
        hideButtons openPile={deckOpen ? "deck" : null} onOpenChange={(pile) => setDeckOpen(pile === "deck")} />
      <section className="run-map-layout" aria-label="Scouting map and route controls">
        <div className="run-map-paper-wrap">
          <div className="run-map-paper">
            <div className="run-map-paper-stamp"><MapIcon size={14} /> FIELD CHART <span>NO. 08</span></div>
            <div className="run-map-board" role="group" aria-label="Ten-level branching run map">
              <svg className="run-map-lines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
                {tree.nodes.filter((node) => node.level < 10).flatMap((node) => {
                  const from = nodesByLevel[node.level - 1] ?? [];
                  const to = nodesByLevel[node.level] ?? [];
                  const fromIndex = from.findIndex((entry) => entry.id === node.id);
                  return node.links.map((id) => {
                    const toIndex = to.findIndex((entry) => entry.id === id);
                    if (toIndex < 0) return null;
                    const x1 = nodeX(fromIndex, from.length);
                    const x2 = nodeX(toIndex, to.length);
                    const y1 = nodeY(node.level);
                    const y2 = nodeY(node.level + 1);
                    const c = (y1 + y2) / 2;
                    const destination = tree.nodes.find((entry) => entry.id === id);
                    const isTraveled = tree.completedNodeIds.includes(node.id) && Boolean(destination && destination.level <= tree.currentLevel);
                    return <path key={`${node.id}-${id}`} className={isTraveled ? "is-traveled" : ""} d={`M ${x1} ${y1} C ${x1} ${c - 9}, ${x2} ${c + 9}, ${x2} ${y2}`} />;
                  });
                })}
              </svg>
              {nodesByLevel.map((levelNodes, levelIndex) => {
                const level = levelIndex + 1;
                return (
                  <div className="run-map-floor" key={level} style={{ top: `${((10.5 - level) / 10) * 100}%` }}>
                    <span className="run-map-floor-label">{level === 10 ? "BOSS" : `${tree.ascensionLevel ? "ROOM" : "LEVEL"} ${String(level).padStart(2, "0")}`}</span>
                    <div className="run-map-nodes">
                      {levelNodes.map((node, index) => {
                        const kind = visibleKind(node);
                        const isCurrent = current?.id === node.id;
                        const isActive = activeIds.has(node.id);
                        const isSelected = selected?.id === node.id;
                        const isCleared = tree.completedNodeIds.includes(node.id);
                        const position = levelNodes.length > 1 ? `, position ${index + 1} of ${levelNodes.length}` : "";
                        return (
                          <button
                            key={node.id}
                            type="button"
                            className={`run-map-node ${kind ? `is-${kind}` : "is-hidden"} ${isActive ? "is-active" : ""} ${isSelected ? "is-selected" : ""} ${isCurrent ? "is-current" : ""} ${isCleared ? "is-cleared" : ""}`}
                            style={{ left: `${((index + 1) / (levelNodes.length + 1)) * 100}%` }}
                            onClick={() => activateRunNode(node.id)}
                            disabled={!isActive}
                            aria-label={kind ? `${roomLabel(kind)} room, level ${level}${position}${isCleared ? ", cleared" : ""}` : `Unknown room, level ${level}${position}`}
                            aria-pressed={isSelected}
                            title={kind ? `${roomLabel(kind)} room` : "Uncharted room"}
                          >
                            <span className="run-map-glyph"><RoomGlyph kind={kind ?? "unknown"} /></span>
                            {isCleared ? <i aria-hidden="true">✓</i> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <footer className="run-map-printline">Printed by the Scout Guild · 1342 · <span>“Probably accurate.”</span></footer>
          </div>
        </div>

        <aside className="run-map-sidebar">
          <div className="run-map-route-card">
            <p className="run-map-side-label">YOUR NEXT STEP</p>
            {currentIsFight && current ? (
              <>
                <div className="run-map-current-room"><span className={`run-map-mini-mark is-${current.kind}`}><RoomGlyph kind={current.kind} /></span><div><b>{roomLabel(current.kind)} room</b><small>Level {current.level} · revealed</small></div></div>
                <p className="run-map-route-copy">The trail ends here for now. Make ready for the encounter.</p>
                <PrimaryButton type="button" className="run-map-action" onClick={() => startBattle()}>Begin {current.kind === "boss" ? "the Boss fight" : current.kind === "elite" ? "Elite fight" : "Fight"} <span aria-hidden="true">→</span></PrimaryButton>
              </>
            ) : current?.kind === "treasure" && !tree.completedNodeIds.includes(current.id) ? (
              <>
                <div className="run-map-current-room"><span className="run-map-mini-mark is-treasure"><RoomGlyph kind="treasure" /></span><div><b>Treasure room</b><small>Level {current.level} · waiting</small></div></div>
                <p className="run-map-route-copy">A cache of abandoned field gear lies just ahead.</p>
                <PrimaryButton type="button" className="run-map-action" onClick={() => useGame.setState({ screen: "treasure", notice: null })}>Enter the treasure room <span aria-hidden="true">→</span></PrimaryButton>
              </>
            ) : current?.kind === "store" ? (
              <>
                <div className="run-map-current-room"><span className="run-map-mini-mark is-store"><RoomGlyph kind="store" /></span><div><b>Wayfarer’s Store</b><small>{profile.credits} credits</small></div></div>
                <p className="run-map-route-copy">A traveling quartermaster has a few scarce finds. Stock stays with this room until the climb moves on.</p>
                <MerchantTonics profile={profile} key={current.id} />
                <div className="mt-2 space-y-2">
                  {!tree.ascensionLevel ? <article className="rounded-lg border border-[#b79051]/30 bg-black/20 p-2">
                    <p className="text-[9px] font-bold uppercase tracking-[.14em] text-primary">Featured card · random find</p>
                    {current.storeCardId ? (
                      <div className="mt-2 flex items-start gap-2">
                        <div className="w-[76px] shrink-0"><WornCard kind={current.storeCardId} rank={1} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-fg">{CARD_INFO[current.storeCardId].name}</p>
                          <p className="mt-1 text-[10px] leading-snug text-muted">{CARD_INFO[current.storeCardId].rule}</p>
                          <GhostButton type="button" className="mt-2 w-full justify-center px-2 py-1 text-[10px]" onClick={buyRunCard} disabled={current.storeCardBought || profile.credits < 250}>
                            {current.storeCardBought ? "Sold" : "Buy · 250 credits"}
                          </GhostButton>
                        </div>
                      </div>
                    ) : <p className="mt-1 text-xs text-muted">The quartermaster has no cards to offer.</p>}
                  </article> : tree.ascensionDeck ? (
                    <AscensionCardStore key={current.id} deck={tree.ascensionDeck} node={current} fighters={profile.fighters} credits={profile.credits} />
                  ) : null}

                  <article className="rounded-lg border border-[#b79051]/30 bg-black/20 p-2">
                    <p className="text-[9px] font-bold uppercase tracking-[.14em] text-primary">A piece of field gear</p>
                    {storeGear ? (
                      <>
                        <p className="mt-1 text-xs font-semibold text-fg">{storeGear.name}</p>
                        <p className="text-[10px] text-muted">{storeGear.slot} · {gearDescription(storeGear) || "A useful bit of kit"}</p>
                        <StoreGearComparison key={current.id} item={storeGear} profile={profile} sold={Boolean(current.storeGearBought)} />
                      </>
                    ) : <p className="mt-1 text-xs text-muted">No gear matches this party.</p>}
                  </article>

                  {!tree.ascensionLevel ? <details className="rounded-lg border border-border/70 px-2 py-1.5">
                    <summary className="cursor-pointer text-xs font-semibold text-fg">Card removal service · {removalCost(profile.removals ?? 0)} credits</summary>
                    <p className="mt-1 text-[10px] leading-snug text-muted">Each removal costs 25 more than the last. The lowest-level copy returns to the collection, and one card must remain in the Battle Deck.</p>
                    <ul className="mt-2 space-y-2">
                      {CARD_KINDS.filter((kind) => counts[kind] > 0).map((kind) => {
                        const copies = profile.deck.filter((card) => card.kind === kind);
                        const lowest = Math.min(...copies.map((card) => card.rank || 1));
                        const cost = removalCost(profile.removals ?? 0);
                        return <li key={kind} className="flex items-center gap-2 rounded-md bg-black/20 p-1.5">
                          <div className="w-[62px] shrink-0"><WornCard kind={kind} rank={lowest} /></div>
                          <span className="min-w-0 flex-1 text-[10px] text-muted">{counts[kind]} in deck</span>
                          <GhostButton type="button" className="px-2 py-1 text-[10px]" onClick={() => removeCard(kind)} disabled={profile.credits < cost || profile.deck.length <= 1}>{`Remove · ${cost}`}</GhostButton>
                        </li>;
                      })}
                    </ul>
                  </details> : null}
                </div>
                {!tree.ascensionLevel && current.storeCardBought && current.storeGearBought ? <p className="mt-2 text-[10px] text-muted">The limited stock is gone. The card removal service remains open.</p> : null}
                {selected ? (
                  <PrimaryButton type="button" className="run-map-action mt-2" disabled={!selectable} onClick={() => activateRunNode(selected.id)}>
                    {selected.hidden ? "Reveal this room" : `Leave for the ${roomLabel(selected.kind)} room`} <span aria-hidden="true">→</span>
                  </PrimaryButton>
                ) : <p className="run-map-continue mt-2">Choose a connected room on the chart when you are ready to leave.</p>}
              </>
            ) : current?.kind === "rest" && !selected ? (
              <>
                <div className="run-map-current-room"><span className="run-map-mini-mark is-rest"><RoomGlyph kind="rest" /></span><div><b>Resting place</b><small>Level {current.level} · reached</small></div></div>
                <p className="run-map-route-copy">Rest recovery has already been applied. Choose the next trail when you are ready.</p>
                <button type="button" className="run-map-continue" onClick={() => useGame.setState({ notice: null })}>Choose the next room <span>→</span></button>
              </>
            ) : selected ? (
              <>
                <div className="run-map-current-room"><span className={`run-map-mini-mark ${selected.hidden ? "is-hidden" : `is-${selected.kind}`}`}><RoomGlyph kind={selected.hidden ? "unknown" : selected.kind} /></span><div><b>{selected.hidden ? "Uncharted room" : `${roomLabel(selected.kind)} room`}</b><small>Level {selected.level} · {selected.hidden ? "type unknown" : "scouted"}</small></div></div>
                <p className="run-map-route-copy">{selected.hidden ? "The map gives no hint about what waits here." : selected.kind === "rest" ? tree.ascensionLevel || !profile.tended ? "Rest restores three breaths of Fortitude to HP and the same share of maximum MP." : "Your company has already tended its resources since the last encounter." : "This room is connected to your current trail."}</p>
                <PrimaryButton type="button" className="run-map-action" disabled={!selectable} onClick={() => activateRunNode(selected.id)}>{selected.hidden ? "Reveal this room" : "Enter this room"} <span aria-hidden="true">→</span></PrimaryButton>
              </>
            ) : (
              <>
                <p className="run-map-route-copy">{tree.currentLevel === 0 ? (tree.ascensionLevel ? "Choose your first room to begin the expedition." : "Choose a room on level 1 to begin the expedition.") : canAdvance ? (tree.ascensionLevel ? `Choose a connected room on row ${tree.currentLevel + 1}.` : `Choose a connected room on level ${tree.currentLevel + 1}.`) : "Finish the current room before moving onward."}</p>
                <span className="run-map-hint"><Sparkles size={13} /> {tree.currentLevel === 0 ? "Your first step shapes the route." : "Only linked rooms can be reached."}</span>
              </>
            )}
            {notice ? <p className="run-map-notice" role="status">{notice}</p> : null}
          </div>
          {profile.lastFightStats ? (
            <section className="run-map-route-card" aria-label="Most recent fight statistics">
              <p className="run-map-side-label">MOST RECENT FIGHT</p>
              <FightStatsLines stats={profile.lastFightStats} compact />
            </section>
          ) : null}
          <p className="run-map-progress">{tree.currentLevel === 0 ? "DEPARTURE PENDING" : tree.currentLevel >= 10 ? "THE SUMMIT" : `ROOM LEVEL ${String(tree.currentLevel).padStart(2, "0")} OF 10`}</p>
        </aside>
      </section>
      <footer className="run-map-bottomline"><span>EVERSPIRE · A DECK OF THE GAP</span><span>THE CLIMB IS YOURS</span></footer>
    </main>
  );
}
