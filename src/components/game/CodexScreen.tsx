import { isSupportCard } from "@/game/sustainedSupport";
import { BODYGUARD } from "@/game/bodyguard";
import { FIGHTER_BALANCE } from "@/game/fighterBalance";
import { CombatReportPanel, ReportSection } from "./CombatReportPanel";
import { readCombatReport } from "@/game/combatReport";
import { addEnemyTallies, emptyEnemyTally, type EnemyLedger, type EnemyTally } from "@/game/enemyLedger";
import { EnemyCodex } from "./EnemyCodex";
import { useState } from "react";
import { ATTR_ABOUT, ATTR_LABEL, ATTR_SHORT, CARD_INFO, CARD_KINDS, CARD_RANK_RULE, CHARACTER_LEVELS, CLASSES, CLASS_LIST, POTIONS, POTION_COST, SHOP, STAT_LABEL, cardManaCost, cardOnly } from "@/game/data";
import { addTallies, emptyTally, groupTotal, statRows, tallyBlank } from "@/game/stats";
import { useGame, useProfile } from "@/game/store";
import { ATTRIBUTES, CLASS_IDS, type CardKind, type CardTally, type ClassId, type RunGroup, type RunStats } from "@/game/types";
import { TopBar } from "./ui";

type Page = "contents" | "numbers" | "classes" | "cards" | "fight" | "camp" | "foes" | "run";

const PAGES: { id: Exclude<Page, "contents">; title: string; hint: string }[] = [
  { id: "run", title: "This run", hint: "Actual combat results for your company and the enemies it faced." },
  { id: "numbers", title: "Class points and stats", hint: "How character level and class points become hit points, damage, and mana." },
  { id: "classes", title: "Classes", hint: "The eight fighters and the proficiency on each gift." },
  { id: "cards", title: "Cards", hint: "Every card: mana, who may play it, and what it does." },
  { id: "fight", title: "The fight", hint: "Spots, the hand, mana, barriers, and the end of a round." },
  { id: "camp", title: "Village vendors", hint: "Credits, prices, upgrades, potions, and the line." },
  { id: "foes", title: "Enemies", hint: "Browse enemy abilities, inspect this run, and compare your company." },
];

function shopCost(kind: CardKind): number | null {
  const item = SHOP.find((entry) => entry.id === kind);
  return item ? item.cost : null;
}

function sumClass(group: RunGroup | undefined, id: ClassId): CardTally {
  const total = { uses: 0, damage: 0, healing: 0, barrier: 0, mana: 0 };
  if (!group) return total;
  for (const row of Object.values(group.cards)) {
    const cell = row?.[id];
    if (!cell) continue;
    total.uses += cell.uses;
    total.damage += cell.damage;
    total.healing += cell.healing;
    total.barrier += cell.barrier;
    total.mana += cell.mana;
  }
  return total;
}

function RunTable({ stats }: { stats: RunStats | undefined }) {
  const ranks = statRows(stats);
  const classes = CLASS_IDS.filter((id) => ranks.some((rank) => Object.values(stats?.[rank.key]?.cards ?? {}).some((row) => row?.[id])));
  const rows = CARD_KINDS.flatMap((kind) => {
    const groups = ranks.filter((row) => row.kind === kind).map((row) => stats?.[row.key]);
    if (groups.length === 0) return [];
    return [{
      kind,
      byClass: classes.map((id) => groups.reduce((sum, group) => addTallies(sum, sumClass(group, id)), emptyTally())),
      total: groups.reduce((sum, group) => addTallies(sum, groupTotal(group)), emptyTally()),
    }];
  });
  if (rows.length === 0) {
    return <p className="mt-4 max-w-2xl text-muted">No card has been played on this run yet. The table fills when a round is resolved.</p>;
  }
  return (
    <>
      <p className="mt-4 max-w-2xl text-muted">
        Legacy results combine ranks and group fighters by class. Damage, healing and mana show resolved amounts.
      </p>
      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="bg-surface-2 text-muted">
            <tr>
              <th className="sticky left-0 z-20 min-w-28 bg-surface-2 px-3 py-2 font-medium shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]">Card</th>
              {classes.map((id) => (
                <th key={id} className="px-3 py-2 font-medium">
                  {CLASSES[id].name}
                </th>
              ))}
              <th className="px-3 py-2 font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ kind, byClass, total }) => (
              <tr key={kind} className="border-t border-border">
                <th className="sticky left-0 z-10 min-w-28 bg-surface px-3 py-2 text-left font-medium shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]">
                  {CARD_INFO[kind].name}
                </th>
                {classes.map((id, index) => (
                  <TallyCell key={id} tally={byClass[index]!} />
                ))}
                <TallyCell tally={total} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border bg-surface-2 font-semibold">
              <th className="sticky left-0 z-20 min-w-28 bg-surface-2 px-3 py-2 text-left shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]">Total</th>
              {classes.map((id, index) => (
                <TallyCell key={id} tally={rows.reduce((sum, row) => addTallies(sum, row.byClass[index]!), emptyTally())} />
              ))}
              <TallyCell tally={rows.reduce((sum, row) => addTallies(sum, row.total), emptyTally())} />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

const ledgerNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

function TallyCell({ tally, enemy = false }: { tally: CardTally & Partial<EnemyTally>; enemy?: boolean }) {
  if (tallyBlank(tally) && !tally.summoned) return <td className="px-3 py-2 text-muted">—</td>;
  return (
    <td className="px-3 py-2 align-top text-xs tabular-nums">
      {(!enemy || tally.uses > 0) && <p>{tally.uses} used</p>}
      {tally.damage > 0 ? <p>{enemy ? ledgerNumber.format(tally.damage) : tally.damage} damage</p> : null}
      {tally.healing > 0 ? <p>{enemy ? ledgerNumber.format(tally.healing) : tally.healing} healing</p> : null}
      {tally.barrier > 0 ? <p>{enemy ? ledgerNumber.format(tally.barrier) : tally.barrier} barrier</p> : null}
      {Boolean(tally.summoned) && <p>{tally.summoned} summoned</p>}
      {tally.mana > 0 ? <p>{enemy ? ledgerNumber.format(tally.mana) : tally.mana} mana</p> : null}
    </td>
  );
}

function EnemyRunTable({ ledger, partial }: { ledger?: EnemyLedger; partial: boolean }) {
  const abilities = [...new Set(ledger?.entries.map(({ ability }) => ability) ?? [])].sort((left, right) => left.localeCompare(right));
  const columns = [...(ledger?.enemies ?? [])].sort((left, right) => left.localeCompare(right));
  const rows = abilities.map((ability) => {
    const results = new Map(ledger?.entries.filter((entry) => entry.ability === ability).map((entry) => [entry.enemy, entry]));
    const cells = columns.map((enemy) => results.get(enemy) ?? emptyEnemyTally());
    return { ability, cells, total: cells.reduce(addEnemyTallies, emptyEnemyTally()) };
  });
  const sticky = "sticky left-0 min-w-36 px-3 py-2 text-left shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]";

  return (
    <section aria-labelledby="run-enemies" className="mt-8 min-w-0">
      <h2 id="run-enemies" className="font-display text-2xl">Enemies</h2>
      {partial && <p className="mt-2 text-sm text-muted">Partial ledger. Enemy results from before this update are unavailable. Recording starts with newly resolved combat.</p>}
      {rows.length === 0 ? <p className="mt-3 text-muted">No enemy actions have been recorded in this expedition.</p> : <>
        <p className="mt-2 max-w-2xl text-sm text-muted">Damage and healing count actual HP changes. A multi-target ability counts as one use. Delayed damage goes to the original ability, with shared stacks split proportionally. Reinforcements count as summons.</p>
        <div className="mt-4 max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Enemy performance table">
          <table aria-labelledby="run-enemies" className="w-full border-collapse text-left text-sm">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th scope="col" className={`${sticky} z-20 bg-surface-2 font-medium`}>Ability</th>
                {columns.map((enemy) => <th key={enemy} scope="col" className="min-w-28 px-3 py-2 font-medium">{enemy}</th>)}
                <th scope="col" className="min-w-24 px-3 py-2 font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ ability, cells, total }) => (
                <tr key={ability} className="border-t border-border">
                  <th scope="row" className={`${sticky} z-10 bg-surface font-medium capitalize`}>{ability}</th>
                  {cells.map((tally, index) => <TallyCell key={columns[index]} tally={tally} enemy />)}
                  <TallyCell tally={total} enemy />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-surface-2 font-semibold">
                <th scope="row" className={`${sticky} z-20 bg-surface-2`}>Total</th>
                {columns.map((enemy, index) => <TallyCell key={enemy} tally={rows.reduce((sum, row) => addEnemyTallies(sum, row.cells[index]!), emptyEnemyTally())} enemy />)}
                <TallyCell tally={rows.reduce((sum, row) => addEnemyTallies(sum, row.total), emptyEnemyTally())} enemy />
              </tr>
            </tfoot>
          </table>
        </div>
      </>}
    </section>
  );
}

export function CodexScreen() {
  const closeCodex = useGame((state) => state.closeCodex);
  const profile = useProfile();
  const battle = useGame((state) => state.battle);
  const elite = battle?.eliteBossId ? battle : undefined;
  const [page, setPage] = useState<Page>(elite ? "run" : "contents");
  const [selection, setSelection] = useState<"current" | "expedition" | "elite">("current");
  const current = elite ? readCombatReport(elite.combatReport) ?? (elite.outcome ? profile?.lastEliteReport : undefined)
    : profile?.expeditionReport;
  const report = selection === "current" ? current : selection === "expedition" ? profile?.lastExpeditionReport : profile?.lastEliteReport;
  const title = page === "run" && selection !== "current" ? selection === "elite" ? "Last Elite Encounter" : "Last Expedition" : page === "contents" ? "Encyclopedia" : page === "run" && elite ? "This Encounter" : (PAGES.find((entry) => entry.id === page)?.title ?? "Encyclopedia");

  return (
    <main className="relative isolate mx-auto flex min-h-screen w-full min-w-0 max-w-5xl flex-col overflow-x-clip bg-bg px-3 py-3 sm:px-6">
      <TopBar onBack={page === "contents" ? closeCodex : () => setPage("contents")} backLabel={page === "contents" ? "Back" : "Contents"} />
      <h1 className="mt-3 font-display text-3xl">{title}</h1>

      {page === "contents" ? (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {PAGES.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => setPage(entry.id)}
                className="flex h-full w-full flex-col rounded-xl border border-border bg-surface px-4 py-4 text-left"
              >
                <span className="font-display text-2xl">{entry.id === "run" && elite ? "This Encounter" : entry.title}</span>
                <span className="mt-1 text-sm text-muted">{entry.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {page === "run" ? (
        profile ? (
          <>
            <nav aria-label="Combat reports" className="mt-3 flex flex-wrap gap-2">
              {([["current", elite ? "This Encounter" : "This Run"], ["expedition", "Last Expedition"], ["elite", "Last Elite Encounter"]] as const).map(([id, name]) =>
                <button key={id} type="button" aria-pressed={selection === id} onClick={() => setSelection(id)}
                  className={`min-h-10 rounded border px-2 text-sm ${selection === id ? "border-primary text-primary" : "border-border"}`}>{name}</button>)}
            </nav>
            {report ? <CombatReportPanel key={selection} report={report}
              heroTable={<>{report.legacyHeroes && <ReportSection title="Earlier hero totals"><RunTable stats={report.legacyHeroes} /></ReportSection>}{report.heroes && <ReportSection title="Original card ledger"><RunTable stats={report.heroes} /></ReportSection>}</>}
              enemyTable={<><EnemyRunTable ledger={report.enemies} partial={report.partial} />{report.legacyEnemies && <ReportSection title="Earlier enemy totals"><EnemyRunTable ledger={report.legacyEnemies} partial={false} /></ReportSection>}</>}
            /> : selection !== "current" ? <p className="mt-3 text-sm text-muted">No advanced report has been saved for this category yet.</p> : <>
              <p className="mt-3 text-sm text-muted">Detailed measurements begin the next time combat resolves.</p>
              <ReportSection title="Hero Card Performance"><RunTable stats={elite ? elite.eliteCardStats : profile.cardStats} /></ReportSection>
              <ReportSection title="Enemy Ability Performance"><EnemyRunTable ledger={elite ? elite.eliteEnemyLedger : profile.enemyLedger} partial={!elite && (profile.enemyLedger?.partial ?? Boolean(profile.runTree || profile.wins || profile.losses))} /></ReportSection>
            </>}
          </>
        ) : (
          <p className="mt-4 max-w-2xl text-muted">Start a climb to keep a table for that run. It stays with the save.</p>
        )
      ) : null}

      {page === "numbers" ? (
        <div className="mt-4 max-w-2xl space-y-3 text-muted">
          <p>
            Each fighter has a character level of their own. It is not the spire's campaign level. A run starts every fighter at level 1 with no experience. The Computer faction is level 1, the Bandits level 2, Goblins level 3, and Undead level 4. Winning gives 75 experience on the Spire, 125 for Bandits or Goblins, and 175 for Undead to each fighter who entered. A fighter at the faction's level, or below it, keeps the full amount. One level above keeps half, rounded to the nearest point. Two levels above keeps nothing. The bar shows experience toward the next character level. Reaching that mark grants the class points for the new level, and they wait unspent.
          </p>
          <p className="text-fg">Attribute value = (character level + class points) × class proficiency.</p>
          <p>
            A dash on the Classes page is a proficiency of 0, so that gift stays 0 no matter the points. A Warrior at level 1 with 2 class points in Stamina has hit points of (1 + 2) × 70 = 210. Mana is different. It is [(character level + Intelligence points) + (Wisdom points / 2) + (Charisma points / 2)] × the Intelligence proficiency, rounded to the nearest point. A Warrior at level 1 with 2 Intelligence, 4 Wisdom, and 0 Charisma has mana of [(1 + 2) + (4 / 2) + (0 / 2)] × 45 = 225. Focus adds to mana regained at the start of each round. Wisdom is still range damage, and the specials that strike or restore like a cast. Charisma is still healing. Fortitude adds to hit point recovery. Strength is the starting melee hit. Agility is block. Dexterity improves the consistency of free melee and raises exceptional hit and heal chances.
          </p>
          <p>
            You place the class points. Level 1 starts with {FIGHTER_BALANCE.startingPoints} unspent. On that first allocation you can add and remove points until you save your class points. After the save, a placed point cannot be moved. After company creation, use the Training Hall to allocate earned and purchased points. You can revise new allocations until you confirm. A bought class point starts at 100 credits and increases by 4% with each purchase, rounded to a whole credit. It waits in the company pool and locks once you place it.
          </p>
          <p>
            Clearing the fifth room ends that faction. You return to camp at the first room, and the campaign level does not rise. From the village you place any new class points, visit the vendors, and choose the next faction. The climb does not raise character level.
          </p>
          <h2 className="pt-2 font-display text-2xl text-fg">Character levels</h2>
          <p>Experience needed is what must be earned on the previous level to arrive. It is not a running total. Class points are granted when that level is reached. Level 1 is the start.</p>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Level</th>
                  <th className="px-3 py-2 font-medium">Experience needed</th>
                  <th className="px-3 py-2 font-medium">Class points</th>
                </tr>
              </thead>
              <tbody>
                {CHARACTER_LEVELS.map((row) => (
                  <tr key={row.level} className="border-t border-border">
                    <td className="px-3 py-2 tabular-nums">{row.level}</td>
                    <td className="px-3 py-2 tabular-nums">{row.xp == null ? "Starting" : row.xp}</td>
                    <td className="px-3 py-2 tabular-nums">{row.level === 1 ? row.points : `+${row.points}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2 className="pt-2 font-display text-2xl text-fg">Attributes</h2>
          <ul className="space-y-2">
            {ATTRIBUTES.map((attr) => (
              <li key={attr}>
                <span className="text-fg">
                  {ATTR_LABEL[attr]} ({ATTR_SHORT[attr]})
                </span>
                {" · "}
                {STAT_LABEL[attr]}. {ATTR_ABOUT[attr]}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {page === "classes" ? (
        <>
          <p className="mt-4 max-w-2xl text-muted">
            Each number is that class's proficiency for the gift. A dash is zero. The special is written on the class row. The full card text is on the Cards page.
          </p>
          <h2 className="mt-8 font-display text-2xl">Proficiency</h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium" />
                  {ATTRIBUTES.map((attr) => (
                    <th key={attr} className="px-3 py-2 font-medium">
                      {ATTR_SHORT[attr]}
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium">Special</th>
                </tr>
              </thead>
              <tbody>
                {CLASS_LIST.map((spec) => (
                  <tr key={spec.id} className="border-t border-border">
                    <th className="px-3 py-2 text-left font-medium">
                      {spec.name}
                      <span className="mt-0.5 block font-sans text-xs font-normal text-muted">{spec.role}</span>
                    </th>
                    {ATTRIBUTES.map((attr) => (
                      <td key={attr} className="px-3 py-2 tabular-nums">
                        {spec.mult[attr] === 0 ? "—" : spec.mult[attr]}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-muted">{spec.special || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {page === "cards" ? (
        <>
          <div className="mt-4 max-w-2xl space-y-3 text-muted">
            <p>
              A card in the hand shows its name, its level, its mana cost when it has one, and the class that may play it when the card is restricted. The effect is written here.
            </p>
            <p>
              The opening deck is Melee Attack ×3, Ranged Attack ×3, and Block ×4. Draw five. Each living fighter may play one. Spare cards are discarded. Played cards go to the discard. An empty draw pile is refilled by shuffling the discard.
            </p>
            <p>
              The Card Vendor can raise a card starting at 100 credits, with the price increasing by 25 credits for each existing rank. {CARD_RANK_RULE} Use the village deck icon to select owned copies for your Battle Deck for free. You can upgrade any owned copy.
            </p>
          </div>
          <ul className="mt-6 grid gap-3">
            {CARD_KINDS.map((kind) => {
              const mana = cardManaCost(kind, 1);
              const only = cardOnly(kind);
              const cost = shopCost(kind);
              return (
                <li key={kind} className="rounded-xl border border-border bg-surface px-4 py-4">
                  <h2 className="font-display text-2xl">{CARD_INFO[kind].name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    Level 1
                    {mana != null ? ` · Mana ${mana}` : " · No mana"}
                    {kind === BODYGUARD.card ? ` · ${BODYGUARD.eligibility}` : only ? ` · ${only} only` : " · Any fighter"}
                    {cost != null ? ` · ${cost} credits` : ""}
                  </p>
                  <p className="mt-2 max-w-2xl text-muted">{CARD_INFO[kind].rule}</p>
                  {isSupportCard(kind) && <p className="mt-1 text-sm text-muted">Fixed Rank 1 · Unlock with an Ancient Colossus victory.</p>}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {page === "fight" ? (
        <ul className="mt-4 max-w-2xl list-disc space-y-2 pl-5 text-muted">
          <li>Your four spots sit left of the gap. The enemy side has seven positions: four up front and three staggered behind them. Spot 1 is nearest the center. Spot 4 is farthest back.</li>
          <li>Melee costs no mana. Strength sets its base power, and Dexterity raises its ordinary floor and average. Paid damage and direct healing use a dependable ordinary result, subject to avoidance, defenses, HP limits and Ascension modifiers. Dexterity can add a Bonus, Critical or Legendary result to an eligible hit or heal.</li>
          <li>Ranged spends mana. Tanks and melee classes shoot the foe with the fewest hit points. Casters and healers shoot the foe with the most. Any fighter may instead aim at the closest foe, or at one named foe. If that foe has fallen, the shot goes to the closest.</li>
          <li>Mana is [(character level + Intelligence points) + (Wisdom points / 2) + (Charisma points / 2)] × that class's Intelligence proficiency, rounded to the nearest point. It starts full when a new expedition begins, then carries from fight to fight. A card you cannot pay for does nothing. At the start of each round, before anyone acts, each standing fighter regains their Focus plus 1 mana for every full {FIGHTER_BALANCE.naturalMpDivisor} points of maximum mana. Mana never rises past the pool. Piercing Wind restores three times underlying mana recovery per application, before passive Ascension reductions.</li>
          <li>A barrier lasts until the end of the turn. Half of whatever is left, rounded down, carries into the next turn. Barriers on the same fighter add together. A Cleric or Shaman may direct Block or Taunt to any living fighter, including themself.</li>
          <li>If several fighters play Taunt, the one nearest the gap is struck. An attack that does not seek the closest fighter, such as a Scoundrel's thrown knife, ignores Taunt.</li>
          <li>You may end the turn with cards unassigned. The first press warns you. The second press discards them and resolves the round.</li>
          <li>At the end of a round, each standing fighter recovers their Fortitude plus 1 hit point for every full {FIGHTER_BALANCE.naturalHpDivisor} points of maximum health, up to their maximum.</li>
          <li>Each card's mana, restriction, and effect is on the Cards page.</li>
        </ul>
      ) : null}

      {page === "camp" ? (
        <div className="mt-4 max-w-2xl space-y-3 text-muted">
          <p>A climb starts with 100 credits. Clearing a room pays 150, 200, 250, 300, or 400, for rooms 1 through 5. Each later level adds 10% of that room's base. A Rogue who draws blood lifts 20% of their Agility. Those credits are paid when the room falls.</p>
          <p>Standard and Ascension expeditions end on victory, defeat, or confirmed abandonment. You can save and resume without returning to village services. Rest rooms restore three breaths of Fortitude to HP and the same share of the MP pool. Expedition merchants offer Field and Mana Tonics for 18 credits each, restoring up to 30% of the corresponding pool for one standing fighter. An expedition brings all eight classes. Before every room you choose which four enter. Anyone held back keeps the wounds they already have and does not fight.</p>
          <h2 className="pt-2 font-display text-2xl text-fg">Village vendors</h2>
          <ul className="list-disc space-y-2 pl-5">
            {SHOP.filter((item) => item.cost <= 100).map((item) => (
              <li key={item.id}>
                {item.name} · {item.cost} credits. {item.detail}
              </li>
            ))}
            {POTIONS.map((potion) => (
              <li key={potion.id}>
                {potion.name} · {POTION_COST} credits. {potion.detail}
              </li>
            ))}
            <li>Upgrade a card · 100 credits for rank 1 → 2, then 25 more credits for each rank already on that card. {CARD_RANK_RULE} In Standard, effective rank is capped by the fighter’s level. Ascension uses the expedition deck’s rank for upgradable cards.</li>
            <li>Class point · starts at 100 credits and increases by 4% for each purchase: C(n) = 100 × (1.04)^(n − 1), rounded to whole credits. It joins a shared pool and can be spent on any fighter, on any attribute that class can use, in the Training Hall. Once placed, it cannot be moved.</li>
          </ul>
          <h2 className="pt-2 font-display text-2xl text-fg">Store rooms</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Each Store room stocks one random class-usable card for 250 credits and one random piece of equipment. Gear costs twice its resale value and can be equipped immediately on a compatible hero.</li>
            <li>Store rooms offer paid Battle Deck removal during a climb. The first removal costs 100 credits, then each removal costs 25 more. The lowest-level copy returns to the collection, and one card must stay in the Battle Deck.</li>
            <li>Limited card and gear stock is saved with the room.</li>
          </ul>
          <p>Each fighter's backpack holds two potions, loaded between rooms. Heal restores up to 500 hit points, Mana Juice up to 500 mana, and neither can pass the pool. Fortitude adds 10% of max hit points for five turns. Sleep is thrown like a ranged attack, spends 50 mana, and the foe sleeps for two turns.</p>
        </div>
      ) : null}

      {page === "foes" && <EnemyCodex />}
    </main>
  );
}
