import { useState } from "react";
import { ATTR_ABOUT, ATTR_LABEL, ATTR_SHORT, CARD_INFO, CARD_KINDS, CHARACTER_LEVELS, CLASSES, CLASS_LIST, POTIONS, POTION_COST, SHOP, STAT_LABEL, cardManaCost, cardOnly } from "@/game/data";
import { emptyTally, groupTotal, statRows, tallyBlank } from "@/game/stats";
import { useGame, useProfile } from "@/game/store";
import { ATTRIBUTES, CLASS_IDS, type CardKind, type CardTally, type ClassId, type RunGroup, type RunStats } from "@/game/types";
import { TopBar } from "./ui";

type Page = "contents" | "numbers" | "classes" | "cards" | "fight" | "camp" | "foes" | "run";

const PAGES: { id: Exclude<Page, "contents">; title: string; hint: string }[] = [
  { id: "run", title: "This run", hint: "How many times each card was played, and what it did for each class." },
  { id: "numbers", title: "Gifts and numbers", hint: "How character level and class points become hit points, damage, and mana." },
  { id: "classes", title: "Classes", hint: "The eight fighters and the proficiency on each gift." },
  { id: "cards", title: "Cards", hint: "Every card: mana, who may play it, and what it does." },
  { id: "fight", title: "The fight", hint: "Spots, the hand, mana, barriers, and the end of a round." },
  { id: "camp", title: "Village vendors", hint: "Credits, prices, upgrades, potions, and the line." },
  { id: "foes", title: "Foes", hint: "How Computer and Bandit strength grows, and what the syndicate does." },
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
  const rows = CARD_KINDS.flatMap((kind) => {
    const groups = ranks.filter((row) => row.kind === kind).map((row) => stats?.[row.key]);
    if (groups.length === 0) return [];
    return [{
      kind,
      byClass: CLASS_IDS.map((id) => groups.reduce((sum, group) => addTallies(sum, sumClass(group, id)), emptyTally())),
      total: groups.reduce((sum, group) => addTallies(sum, groupTotal(group)), emptyTally()),
    }];
  });
  if (rows.length === 0) {
    return <p className="mt-4 max-w-2xl text-muted">No card has been played on this run yet. The table fills when a round is resolved.</p>;
  }
  return (
    <>
      <p className="mt-4 max-w-2xl text-muted">
        Each row combines all levels of the same card. Damage is hit points foes actually lost. Healing includes mends, blood given, and raising the fallen. Barrier is what the card placed, including a Taunt's extra tenth. Mana is what Piercing Wind and Old Toby restored, including later ticks.
      </p>
      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[64rem] border-collapse text-left text-sm">
          <thead className="bg-surface-2 text-muted">
            <tr>
              <th className="sticky left-0 z-20 min-w-40 bg-surface-2 px-3 py-2 font-medium shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]">Card</th>
              {CLASS_IDS.map((id) => (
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
                <th className="sticky left-0 z-10 min-w-40 bg-surface px-3 py-2 text-left font-medium shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]">
                  {CARD_INFO[kind].name}
                </th>
                {CLASS_IDS.map((id, index) => (
                  <TallyCell key={id} tally={byClass[index]!} />
                ))}
                <TallyCell tally={total} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border bg-surface-2 font-semibold">
              <th className="sticky left-0 z-20 min-w-40 bg-surface-2 px-3 py-2 text-left shadow-[4px_0_8px_-4px_rgba(0,0,0,0.55)]">Total</th>
              {CLASS_IDS.map((id, index) => (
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

function addTallies(left: CardTally, right: CardTally): CardTally {
  return {
    uses: left.uses + right.uses,
    damage: left.damage + right.damage,
    healing: left.healing + right.healing,
    barrier: left.barrier + right.barrier,
    mana: left.mana + right.mana,
  };
}

function TallyCell({ tally }: { tally: CardTally }) {
  if (tallyBlank(tally)) return <td className="px-3 py-2 text-muted">—</td>;
  return (
    <td className="px-3 py-2 align-top text-xs tabular-nums">
      <p>{tally.uses} used</p>
      {tally.damage > 0 ? <p>{tally.damage} damage</p> : null}
      {tally.healing > 0 ? <p>{tally.healing} healing</p> : null}
      {tally.barrier > 0 ? <p>{tally.barrier} barrier</p> : null}
      {tally.mana > 0 ? <p>{tally.mana} mana</p> : null}
    </td>
  );
}

export function CodexScreen() {
  const closeCodex = useGame((state) => state.closeCodex);
  const profile = useProfile();
  const [page, setPage] = useState<Page>("contents");
  const title = page === "contents" ? "Encyclopedia" : (PAGES.find((entry) => entry.id === page)?.title ?? "Encyclopedia");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-5 sm:px-6">
      <TopBar onBack={page === "contents" ? closeCodex : () => setPage("contents")} backLabel={page === "contents" ? "Back" : "Contents"} />
      <p className="mt-6 text-sm tracking-widest text-primary">THE ENCYCLOPEDIA</p>
      <h1 className="mt-1 font-display text-4xl">{title}</h1>

      {page === "contents" ? (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {PAGES.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => setPage(entry.id)}
                className="flex h-full w-full flex-col rounded-xl border border-border bg-surface px-4 py-4 text-left"
              >
                <span className="font-display text-2xl">{entry.title}</span>
                <span className="mt-1 text-sm text-muted">{entry.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {page === "run" ? (
        profile ? (
          <RunTable stats={profile.cardStats} />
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
            A dash on the Classes page is a proficiency of 0, so that gift stays 0 no matter the points. A Warrior at level 1 with 2 class points in Stamina has hit points of (1 + 2) × 70 = 210. Mana is different. It is [(character level + Intelligence points) + (Wisdom points / 2) + (Charisma points / 2)] × the Intelligence proficiency, rounded to the nearest point. A Warrior at level 1 with 2 Intelligence, 4 Wisdom, and 0 Charisma has mana of [(1 + 2) + (4 / 2) + (0 / 2)] × 45 = 225. Focus adds to mana regained at the start of each round. Wisdom is still range damage, and the specials that strike or restore like a cast. Charisma is still healing. Fortitude adds to hit point recovery. Strength is the starting melee hit. Agility is block. Dexterity does not replace that hit. It rolls the damage between a low and a high.
          </p>
          <p>
            You place the class points. Level 1 starts with 40 unspent. On that first allocation you can add and remove points until you save the gifts. After the save, a placed point cannot be moved. Place the unspent only spends points that are still free. It does not reshuffle points already placed. A bought class point starts at 100 credits and increases by 4% with each purchase, rounded to a whole credit. It waits in the company pool and locks once you place it.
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
              The Card Vendor can raise a card starting at 100 credits, with the price increasing by 25 credits for each existing rank. Each level adds 50% of the card's original effect and 25% of its original mana cost. Removing a card starts at 100 credits and costs 25 more each time. The lowest level copy of that card is the one removed.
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
                    {only ? ` · ${only} only` : " · Any fighter"}
                    {cost != null ? ` · ${cost} credits` : ""}
                  </p>
                  <p className="mt-2 max-w-2xl text-muted">{CARD_INFO[kind].rule}</p>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {page === "fight" ? (
        <ul className="mt-4 max-w-2xl list-disc space-y-2 pl-5 text-muted">
          <li>Your four spots sit left of the gap. The enemy side has seven positions: four up front and three staggered behind them. Spot 1 is nearest the center. Spot 4 is farthest back.</li>
          <li>Melee hits the nearest living foe and spends no mana. Strength, including the card's rank, is the starting hit. Dexterity ÷ Strength then picks a number from a low to a high. Below 1, the low is that fraction of the hit and the high is the full hit. At 1, the swing is 80% to 100% of the starting hit. Each point of the ratio above 1 adds 10% to the high. The low stays a fraction of the starting hit, and the shortfall under that starting hit is cut in half for each extra point. A starting hit of 200 with Strength 6 deals 33–200 at Dexterity 1, 160–200 at Dexterity 6, and 180–220 at Dexterity 12. Foes do not roll this way.</li>
          <li>Ranged spends mana. Tanks and melee classes shoot the foe with the fewest hit points. Casters and healers shoot the foe with the most. Any fighter may instead aim at the closest foe, or at one named foe. If that foe has fallen, the shot goes to the closest.</li>
          <li>Mana is [(character level + Intelligence points) + (Wisdom points / 2) + (Charisma points / 2)] × that class's Intelligence proficiency, rounded to the nearest point. It starts full at each fight. A card you cannot pay for does nothing. At the start of each round, before anyone acts, each standing fighter regains their Focus plus 1 mana for every full 50 points of maximum mana. Mana never rises past the pool. Piercing Wind restores three times a normal Focus tick.</li>
          <li>A barrier lasts until the end of the turn. Half of whatever is left, rounded down, carries into the next turn. Barriers on the same fighter add together. A Cleric or Shaman may direct Block or Taunt to any living fighter, including themself.</li>
          <li>If several fighters play Taunt, the one nearest the gap is struck. An attack that does not seek the closest fighter, such as a Scoundrel's thrown knife, ignores Taunt.</li>
          <li>You may end the turn with cards unassigned. The first press warns you. The second press discards them and resolves the round.</li>
          <li>At the end of a round, each standing fighter recovers their Fortitude plus 1 hit point for every full 50 points of maximum health, up to their maximum.</li>
          <li>Each card's mana, restriction, and effect is on the Cards page.</li>
        </ul>
      ) : null}

      {page === "camp" ? (
        <div className="mt-4 max-w-2xl space-y-3 text-muted">
          <p>A climb starts with 100 credits. Clearing a room pays 150, 200, 250, 300, or 400, for rooms 1 through 5. Each later level adds 10% of that room's base. A Rogue who draws blood lifts 20% of their Agility. Those credits are paid when the room falls.</p>
          <p>Between rooms you may tend wounds once, three breaths of Fortitude, spend a field tonic, visit the village vendors, pack potions, and reorder the line. An expedition brings all eight classes. Before every room you choose which four enter. Anyone held back keeps the wounds they already have and does not fight.</p>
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
            <li>Upgrade a card · 100 credits for rank 1 → 2, then 25 more credits for each rank already on that card. Each rank adds 50% of the original effect and 25% of the original mana cost. A fighter only receives the lower of their own level and the card's level.</li>
            <li>Class point · starts at 100 credits and increases by 4% for each purchase: C(n) = 100 × (1.04)^(n − 1), rounded to whole credits. It joins a shared pool and can be spent on any fighter, on any attribute that class can use, from Shape gifts. Once placed, it cannot be moved.</li>
          </ul>
          <h2 className="pt-2 font-display text-2xl text-fg">Store rooms</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Each Store room stocks one random class-usable card for 250 credits and one random piece of equipment. Gear costs twice its resale value and can be equipped immediately on a compatible hero.</li>
            <li>Card removal is only available in Store rooms during a climb. The first removal costs 100 credits, then each removal costs 25 more. The lowest level copy is removed, and one card must stay in the deck.</li>
            <li>Limited card and gear stock is saved with the room.</li>
          </ul>
          <p>Each fighter's backpack holds two potions, loaded between rooms. Heal restores up to 500 hit points, Mana Juice up to 500 mana, and neither can pass the pool. Fortitude adds 10% of max hit points for five turns. Sleep is thrown like a ranged attack, spends 50 mana, and the foe sleeps for two turns.</p>
        </div>
      ) : null}

      {page === "foes" ? (
        <div className="mt-4 max-w-2xl space-y-3 text-muted">
          <p>Camp, or the home screen, chooses the faction before you march.</p>
          <h2 className="font-display text-2xl text-fg">Computer</h2>
          <p>The spire's own. On the ten-level route, fight floors 1–2 use room 1 encounters, 3–4 use room 2, 5–6 use room 3, and 7–8 use room 4. The level 10 Boss uses room 5. Strength is 100% in room 1 and rises by 10% per room tier, reaching 140% in room 5. The Boss's stats are boosted by a further 10%. The last room brings five foes into the seven-position formation. When it falls, the fight is over and the next march begins at room 1 again. The faction does not become level 2.</p>
          <h2 className="font-display text-2xl text-fg">Bandits</h2>
          <p>The syndicate sheet is level 1. From combat room 2 onward, Bandits deal 15% more attack damage; Elite rooms also apply their usual 20% boost to all stats. Bandit victories count as faction level 2 for experience.</p>
          <p>Each bandit is dealt a deck of a melee strike, a ranged shot, and — if they have one — their special. They must play the next card. A special such as Dirt Bomb is one of every three attacks. Rank-and-file with more hit points step toward the gap.</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>A Ruffian's dirt bomb stuns for a turn if it is not blocked.</li>
            <li>A Knave blow that deals HP damage adds Bleed equal to five times the attacker’s level, or 10 at level two. Bleed stacks. At turn end, the fighter loses HP equal to their Bleed, then Bleed drops by one. It ends at zero or when the fighter falls.</li>
            <li>A Scoundrel's knife skips Warriors and Paladins.</li>
            <li>A Pickpocket's special takes 2% of the credits you still have, rounded to the nearest credit, and only if the blow takes hit points. A blocked blow takes nothing. If the room is won, the purse is returned. If the party is thrown back, it stays gone.</li>
            <li>A Brute still swings once before you on the first turn, then plays from the deck.</li>
            <li>The spots that are not a Boss or a Professional are filled with random rank and file. Backup, called by a Professional every 4 turns and a Captain every 3, does the same. It fills the nearest open spot, or clears a fallen bandit and puts a new rank-and-file there. It does nothing only when all seven spots hold someone still standing.</li>
          </ul>
          <h2 className="font-display text-2xl text-fg">Goblin Warband</h2>
          <p>The Goblin faction is level 3 for experience. Its level-one sheet scales by 50% of base stats per campaign level. Floors 1–2 use four random rank-and-file goblins; the first defeat calls three more for the next turn, and the third defeat calls two. Floors 3–5 use four ranks and a rotating Professional, who calls three ranks after two defeats. Floors 6–8 use five ranks and a rotating Captain, who calls two after two defeats. Floor 9 is the route's Rest; floor 10 brings five ranks, a Professional, and the Boss, with three ranks called after five defeats. Reinforcements enter only into open spots, up to the seven-enemy screen limit.
          </p>
          <p>Goblin attacks use the sheet on floors 1–2. Floors 3–10 add 15% to attacks. Elite rooms stack another 20% attack and 20% HP. Rank-and-file selections can repeat.</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>Skirmishers target a non-tank two times in three. Trappers have a one-in-four chance to throw a net at turn start; the target loses their action regardless of Block. Cutthroats have a one-in-four chance to backstab for 175% melee.</li>
            <li>Shamans mend one goblin for up to 120 HP with no future ticks. Shamans and Soothsayers each have a one-in-four chance to call one rank as backup per turn; Warbosses and Elders have a one-in-three chance.</li>
            <li>Soothsayers infect on a successful attack, and have a one-in-four chance to add infection without an attack. Each infection stack deals 6 damage at turn end; a Hero's Mend removes up to five stacks.</li>
            <li>Guntak has a one-in-four shotgun chance to hit every Hero for up to 50. Grukk has a one-in-four chance to focus the warband on one Hero for a turn. Varkish has a one-in-four chance to sacrifice an adjacent goblin and restore up to 300 HP.</li>
            <li>Driggs independently chooses Smoke or Fire at a one-in-four chance each. Smoke gives attacks a two-in-three chance to miss for one turn. Fire deals ranged damage and burns for 50 at each of the next three turn ends; Mend extinguishes it.</li>
          </ul>
          <h2 className="font-display text-2xl text-fg">Undead Fortress</h2>
          <p>The Undead are level 4 for experience and are built as a smaller, harder fight than the Goblin Warband. Floors 1–2 are the fortress steps and porch; floors 3–9 use the internal halls; floor 10 is the pinnacle boss hall. Regular fights use two or three foes, introducing randomized rank-and-file, professionals and officers as the climb advances. Floor 10 draws one of three bosses with a professional and an officer. Undead use the same +50% campaign scaling after their level-four baseline; Elite rooms add the existing 20% stat increase.</p>
          <p>The roster includes Specter, Banshee, Rotting Zombie, Skeleton Soldier, Grave Abomination; Skeletal Archer, Wraith, Undead Necromancer; Plaguebearer, Gravebound, Soul Eater, Ancient; and Soul-Tyrant, Deathless, Unhallowed. Their actions include Wail, Rot Grab, Grave Dust, Unholy Ground, Bone Volley, Mark of the Grave, soul-draining strikes, Soul Harvest, and Unholy Restoration.</p>
          <p>Bone Volley from a Skeletal Archer or Ancient adds Bleed when it deals HP damage. It adds five times the attacker’s level, or 20 at level four. Bleed deals its current value in damage at turn end, then drops by one.</p>
          <p>Every Rotting Zombie or Plaguebearer hit that deals HP damage adds Rot equal to five times the attacker’s level, or 20 at level four. At turn end, Rot damages the fighter for its current value, then grows by one. Playing Mend removes 10 Rot per effective Mend level. A level-two Mend removes up to 20 Rot.</p>
          <p>Undead-exclusive level-four gear has stronger armor, attributes and weapon damage than earlier tiers, with uncommon soul-forged weapons and jewelry weighted more heavily in Boss rewards.</p>
        </div>
      ) : null}
    </main>
  );
}
