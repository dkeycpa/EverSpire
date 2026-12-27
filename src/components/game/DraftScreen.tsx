import { Check, Minus, Plus, Shield, Sparkles, UsersRound } from "lucide-react";
import { useState } from "react";
import { ATTR_SHORT, CLASS_LIST, CLASSES, PARTY_SIZE } from "@/game/data";
import { useGame, useProfile } from "@/game/store";
import { ATTRIBUTES, CLASS_IDS, type ClassId } from "@/game/types";
import { Notice, Panel, Portrait, PrimaryButton, TopBar } from "./ui";

const CLASS_LORE: Record<ClassId, { epithet: string; origin: string; temperament: string; inBattle: string }> = {
  warrior: {
    epithet: "The Unbroken Wall",
    origin: "Warriors are survivors of hard roads and harder battles. Some once guarded settlements; others learned that when danger comes, someone must be willing to stand between it and everyone else.",
    temperament: "Steadfast, practical, and slow to abandon an ally.",
    inBattle: "Durable frontline fighter who draws pressure and excels at direct melee combat.",
  },
  paladin: {
    epithet: "The Oathkeeper",
    origin: "Paladins bind their strength to a personal code. Their vows are not always granted by temples or kings; the truest oath is the one kept when no one is watching and no reward is promised.",
    temperament: "Resolute and protective, with a strong sense of responsibility.",
    inBattle: "A sturdy defender whose blocks and melee strikes can also restore their own health.",
  },
  rogue: {
    epithet: "The Quiet Knife",
    origin: "Rogues thrive where walls have cracks and powerful people grow careless. Their pasts are rarely simple: a stolen purse may have paid for a meal, a secret may have saved a life, and one last job may have changed everything.",
    temperament: "Clever, opportunistic, and always watching for an opening.",
    inBattle: "High-impact melee attacker who can steal credits when a strike draws blood.",
  },
  ranger: {
    epithet: "The Far-Walker",
    origin: "Rangers know the tracks that vanish from the road and the signs most travelers overlook. Years spent between settlements have taught them to read weather, terrain, and an enemy's movements before danger is close.",
    temperament: "Independent, observant, and more comfortable outdoors than in a court.",
    inBattle: "Versatile fighter with ranged attacks that naturally target the most vulnerable foe.",
  },
  wizard: {
    epithet: "The Arcane Scholar",
    origin: "Wizards pursue the hidden rules beneath the visible world. Some study in ancient libraries; others gather knowledge from ruins and forbidden experiments. Power comes at a cost, and wisdom is knowing when not to use it.",
    temperament: "Curious, analytical, and drawn to mysteries others leave alone.",
    inBattle: "Powerful caster whose ranged attacks naturally pressure the enemy with the most health.",
  },
  necromancer: {
    epithet: "The Bloodweaver",
    origin: "Necromancers study the boundary between life and death, where most people refuse to look. Their art is feared and often misunderstood; some seek dominion over death, while others believe its secrets can be turned toward survival.",
    temperament: "Intense, guarded, and willing to study dangerous truths.",
    inBattle: "Arcane specialist whose blood-transfer abilities can move life between combatants.",
  },
  cleric: {
    epithet: "The Steadfast Keeper",
    origin: "Clerics learn that courage is not only found in the hand that strikes. They tend the wounded, hold a line when hope falters, and draw strength from the conviction that no companion should be abandoned lightly.",
    temperament: "Compassionate, patient, and quietly determined.",
    inBattle: "Dedicated healer who can direct protection to allies and sustain healing over several turns.",
  },
  shamon: {
    epithet: "The Wilds Listener",
    origin: "Shamans seek understanding through old traditions, living landscapes, and forces that resist easy explanation. Their wisdom is earned through attention and practice, balancing the needs of the individual with the health of the whole company.",
    temperament: "Intuitive, adaptable, and attentive to unseen connections.",
    inBattle: "Support specialist who can heal allies over time and help protect the party.",
  },
};

export function DraftScreen() {
  const profile = useProfile();
  const toggleDraft = useGame((state) => state.toggleDraft);
  const toggleExpedition = useGame((state) => state.toggleExpedition);
  const renameDraft = useGame((state) => state.renameDraft);
  const confirmDraft = useGame((state) => state.confirmDraft);
  const goHome = useGame((state) => state.goHome);
  const [selectionMessage, setSelectionMessage] = useState("");
  if (!profile) return null;

  const picks = profile.draftPicks;
  const expedition = profile.expedition;
  const naming = expedition ? CLASS_IDS : picks;

  function chooseClass(classId: ClassId) {
    setSelectionMessage("");
    if (!expedition && !picks.includes(classId) && picks.length >= PARTY_SIZE) {
      setSelectionMessage("Your party is full. Remove one hero before choosing a replacement.");
      return;
    }
    toggleDraft(classId);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
      <TopBar onBack={goHome} backLabel="Climbers" />

      <section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.7fr)] lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.24em] text-primary">THE COMPANY · STEP 1 OF 2</p>
          <h1 className="mt-2 font-display text-4xl leading-tight sm:text-5xl">Choose your four</h1>
          <div className="mt-3 max-w-2xl rounded-xl border border-border bg-surface p-3">
            <h2 className="font-display text-lg text-primary">Build your deck. Forge your company.</h2>
            <p className="mt-1 text-sm text-muted">EverSpire is a tactical, party-based deck-building RPG. Your cards provide the abilities, but your fighters bring them to life.</p>
            <details className="mt-2 text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-fg">How your company fights</summary>
              <dl className="grid gap-3 border-t border-border pt-3">
                <div><dt className="font-semibold text-primary">One Company. One Deck.</dt><dd className="mt-0.5 text-muted">Your fighters share a deck. Each round, decide who can make the best use of the cards you draw.</dd></div>
                <div><dt className="font-semibold text-primary">The Fighter Makes the Card.</dt><dd className="mt-0.5 text-muted">A fighter’s class, attributes and equipment determine how effectively a card’s ability is harnessed.</dd></div>
                <div><dt className="font-semibold text-primary">Strength Through Synergy.</dt><dd className="mt-0.5 text-muted">Build a company whose strengths complement one another. Protect your allies, exploit enemy weaknesses and manage your resources together.</dd></div>
              </dl>
              <p className="mt-3 text-muted">Class eligibility and targeting rules still apply when you assign a card.</p>
              <p className="mt-2 font-display text-fg">Victory belongs not to the strongest fighter, but to the company that fights as one.</p>
            </details>
          </div>
        </div>
        <Panel className="lg:justify-self-end lg:w-full">
          <div className="flex items-center gap-2 text-sm font-semibold"><UsersRound className="size-4 text-primary" /> YOUR PARTY</div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {Array.from({ length: PARTY_SIZE }, (_, index) => {
              const classId = (expedition ? CLASS_IDS : picks)[index];
              const spec = classId ? CLASSES[classId] : null;
              return (
                <div key={index} className={`min-w-0 overflow-hidden rounded-lg border ${spec ? "border-primary/70 bg-surface-2" : "border-dashed border-border bg-bg"}`}>
                  <div className="h-16 sm:h-20">
                    {spec ? <Portrait id={spec.id} alt={spec.name} /> : <div className="flex h-full items-center justify-center text-muted"><span className="font-display text-xl">{index + 1}</span></div>}
                  </div>
                  <div className="truncate px-1 py-1 text-center text-[11px] sm:text-xs">{spec?.name ?? `Open ${index + 1}`}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">{expedition ? "All eight travel · these four start in the first formation" : `${picks.length} of ${PARTY_SIZE} places filled${picks.length === PARTY_SIZE ? " · Company assembled" : ""}`}</p>
        </Panel>
      </section>

      <button
        type="button"
        onClick={toggleExpedition}
        aria-pressed={expedition}
        className={`mt-5 flex max-w-3xl items-start gap-3 rounded-xl border p-3 text-left transition-colors ${expedition ? "border-primary bg-surface-2" : "border-border bg-surface hover:border-primary/60"}`}
      >
        <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border ${expedition ? "border-primary bg-primary text-primary-ink" : "border-border"}`}>{expedition ? <Check className="size-3.5" /> : null}</span>
        <span>
          <span className="block text-sm font-semibold">Expedition mode <span className="ml-1 text-xs font-normal text-primary">{expedition ? "ON" : "OPTIONAL"}</span></span>
          <span className="mt-1 block text-sm text-muted">{expedition ? "All eight classes travel with you. You will choose which four enter each fight." : "Take all eight classes on the journey and choose four for each fight. Leave this off to build a fixed team of four."}</span>
        </span>
      </button>

      <Notice />
      {selectionMessage ? <p className="mt-3 rounded-lg border border-primary/50 bg-surface px-3 py-2 text-sm" role="status">{selectionMessage}</p> : null}

      <div className="mt-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.2em] text-primary">MEET THE CLASSES</p>
          <h2 className="mt-1 font-display text-2xl">Eight paths. Four places.</h2>
        </div>
        <p className="max-w-lg text-sm text-muted">Select a hero to add them to your party. Their signature strengths and starting proficiencies are shown on each card.</p>
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {CLASS_LIST.map((spec) => {
          const index = picks.indexOf(spec.id);
          const selected = expedition || index >= 0;
          const lore = CLASS_LORE[spec.id];
          return (
            <li key={spec.id} className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface transition-colors ${selected ? "border-primary shadow-[0_0_0_1px_var(--color-primary)]" : "border-border hover:border-primary/50"}`}>
              <div className="relative h-48 overflow-hidden sm:h-56">
                <Portrait id={spec.id} alt={spec.name} />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                  <p className="text-[10px] font-semibold tracking-[0.22em] text-amber-200">{lore.epithet.toUpperCase()}</p>
                  <h3 className="mt-1 font-display text-2xl">{spec.name}</h3>
                  <p className="text-xs uppercase tracking-widest text-white/75">{spec.role}</p>
                </div>
                {selected ? <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-amber-200/70 bg-black/70 px-2.5 py-1 text-xs font-semibold text-amber-100"><Check className="size-3.5" /> {expedition ? "TRAVELS" : `IN · SPOT ${index + 1}`}</span> : null}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="text-sm leading-relaxed text-fg">{lore.origin}</p>
                <div className="mt-3 rounded-lg border border-border bg-bg/60 p-3">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] text-primary"><Sparkles className="size-3.5" /> IN THE COMPANY</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{lore.temperament}</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{lore.inBattle}</p>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-x-2 gap-y-1 rounded-lg bg-surface-2 p-2 text-center text-xs tabular-nums">
                  {ATTRIBUTES.map((attr) => (
                    <div key={attr} className="py-0.5">
                      <div className="text-[10px] text-muted">{ATTR_SHORT[attr]}</div>
                      <div className={spec.signature.includes(attr) ? "font-semibold text-primary" : "text-fg"}>{spec.mult[attr] === 0 ? "—" : spec.mult[attr]}{spec.signature.includes(attr) ? " ★" : ""}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-muted">★ Signature proficiency</p>
                <button
                  type="button"
                  onClick={() => chooseClass(spec.id)}
                  disabled={expedition}
                  aria-pressed={selected}
                  className={`mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-default ${selected ? "border-primary bg-primary/10 text-primary" : "border-border bg-bg hover:border-primary hover:text-primary"}`}
                >
                  {expedition ? <><Check className="size-4" /> Included in expedition</> : selected ? <><Minus className="size-4" /> Remove from party</> : <><Plus className="size-4" /> Add to party</>}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {naming.length > 0 ? (
        <Panel className="mt-5">
          <p className="flex items-center gap-2 font-semibold"><Shield className="size-4 text-primary" /> Name your heroes <span className="text-xs font-normal text-muted">Optional</span></p>
          <p className="mt-1 text-sm text-muted">Keep each default name or give a chosen hero a name of your own.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {naming.map((classId, index) => (
              <label key={classId} className="block text-sm">
                <span className="text-muted">{expedition ? (index < PARTY_SIZE ? `Starts in spot ${index + 1}` : "Held back initially") : `Spot ${index + 1}`} · {CLASSES[classId].name}</span>
                <input
                  value={profile.draftNames[classId] ?? ""}
                  placeholder={CLASSES[classId].defaultName}
                  maxLength={16}
                  onChange={(event) => renameDraft(classId, event.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-bg px-3 py-2 text-fg"
                />
              </label>
            ))}
          </div>
        </Panel>
      ) : null}

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-3 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div>
          <p className="text-sm font-semibold tabular-nums">{expedition ? "All eight heroes join" : `${picks.length} / ${PARTY_SIZE} chosen`}</p>
          <p className="text-xs text-muted">{expedition ? "Choose four before each battle" : picks.length === PARTY_SIZE ? "Ready to allocate starting class points" : `${PARTY_SIZE - picks.length} more ${PARTY_SIZE - picks.length === 1 ? "hero" : "heroes"} needed`}</p>
        </div>
        <PrimaryButton type="button" disabled={!expedition && picks.length !== PARTY_SIZE} onClick={confirmDraft}>
          Allocate class points
        </PrimaryButton>
      </div>
    </main>
  );
}
