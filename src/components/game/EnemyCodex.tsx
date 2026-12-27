import { activeBodyguard, cardAttackDelivery } from "@/game/bodyguard";
import { OATH, makeOathEnemies, oathDefense, oathPhase, oathUnlocked } from "@/game/eternalOath";
import { OathFigure } from "./OathFigure";
import { OathReference } from "./EliteBossScreen";
import { COLOSSUS, colossusUnlocked, ELITE_UNLOCK, makeEliteBoss } from "@/game/eliteBoss";
import { ColossusReference, ColossusRecord } from "./EliteBossScreen";
import { ColossusModel } from "./ColossusModel";
import { useState, type ReactNode } from "react";
import { ASCENSION_CHALLENGES } from "@/game/ascension";
import { ASCENSION_RULES } from "@/game/ascensionModifiers";
import { allyFromFighter, CARD_INFO, CLASSES, ENEMY_CATALOG, FACTION_LEVEL } from "@/game/data";
import { encounterContext, FACTION_NAMES, tuneEncounterEnemy } from "@/game/encounter";
import { agonyCardPower, appliedEnemyDamage, compareCard, enemyAbilities, enemyAvoidance, enemyClass, recoveryEstimate } from "@/game/encyclopedia";
import { relicRanks } from "@/game/relics";
import { useGame, useProfile } from "@/game/store";
import type { Combatant, FactionId } from "@/game/types";
import { MedievalFigure } from "./Figure";
import { DexterityOdds } from "./DexterityOdds";

const factions = Object.keys(FACTION_NAMES) as FactionId[];
const format = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });
const odds = (value: number) => `${Number((value * 100).toFixed(3))}%`;
const span = (min: number, max: number) => min === max ? format(max) : `${format(min)}–${format(max)}`;
const selectStyle = "block min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-fg";
const panel = "rounded-xl border border-border bg-surface p-3 sm:p-4";
const floors = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function Metrics({ values }: { values: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
      {values.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-md bg-surface-2 px-2.5 py-2">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-0.5 break-words font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function effects(unit: Combatant) {
  return [
    !unit.alive && "Defeated",
    unit.stunned && (unit.tangled ? "Tangled" : "Stunned"),
    unit.sheltered && "Sheltered",
    unit.rooted && "Rooted",
    unit.asleep && `Sleep · ${unit.asleep} turns`,
    unit.weakenedTurns && `Weakened · ${unit.weakenedTurns} turns`,
    unit.bleed && `Bleed ${unit.bleed}`,
    unit.rot && `Rot ${unit.rot}`,
    unit.infection && `Infection ×${unit.infection}`,
    unit.burnTurns && `Burning · ${unit.burnTurns} turns`,
    unit.fearCardUid && "Fear",
    unit.goblin?.smokeTurns && "Smoke Screen",
    unit.goblin?.focusTargetId && "Warband focus",
    unit.undead?.graveMarked && "Grave marked",
    unit.undead?.soulCharges && `Soul Harvest charges · ${unit.undead.soulCharges}`,
    unit.fortitudes?.length && `Fortitude ×${unit.fortitudes.length}`,
  ].filter(Boolean).join(" · ");
}

export function EnemyCodex() {
  const profile = useProfile();
  const faction = useGame((state) => state.faction);
  const battle = useGame((state) => state.battle);
  const source = useGame((state) => state.codexReturn);
  const tree = profile?.runTree;
  const node = tree?.nodes.find((entry) => entry.id === tree.currentNodeId);
  const revealed = node && !node.hidden && (node.kind === "fight" || node.kind === "elite" || node.kind === "boss") ? node : undefined;
  const [view, setView] = useState<"reference" | "run" | "encounter" | "elite">(battle ? "encounter" : tree && source === "map" ? "run" : "reference");
  const [referenceFaction, setReferenceFaction] = useState<FactionId>(tree?.faction ?? faction);
  const [floor, setFloor] = useState<number | null>(null);
  const [elite, setElite] = useState(false);
  const [oathReference, setOathReference] = useState(false);
  const [enemyId, setEnemyId] = useState("");
  const [fighterId, setFighterId] = useState("");
  const [cardId, setCardId] = useState("");
  const live = view === "encounter" && Boolean(battle);
  const eliteView = view === "elite" || live && Boolean(battle?.eliteBossId);
  const thisRun = !eliteView && view !== "reference" && Boolean(tree);
  const catalogsFaction = live ? tree?.faction ?? faction : thisRun ? tree!.faction : referenceFaction;
  const defaultFloor = revealed?.level ?? (floors.includes(tree?.currentLevel ?? 0) ? tree!.currentLevel : 1);
  const pickedFloor = floor ?? (thisRun ? defaultFloor : 1);
  const currentFloor = thisRun && floor === null && revealed;
  const kind = currentFloor ? revealed.kind : pickedFloor === 10 ? "boss" : elite && pickedFloor >= 4 ? "elite" : "fight";
  const level = live ? battle!.level : thisRun ? profile!.campaignLevel : 1;
  const context = encounterContext(catalogsFaction, level, { level: pickedFloor, kind }, 1, true);
  const ascension = eliteView ? undefined : live ? battle!.ascensionLevel : tree?.ascensionLevel;
  const mode = { level: ascension, rank: eliteView ? undefined : tree?.ascensionDeck?.rank };
  const roster = live ? battle!.enemies : eliteView ? oathReference ? makeOathEnemies() : [makeEliteBoss(COLOSSUS.id)] : ENEMY_CATALOG[catalogsFaction](level, context.room).map((unit) => tuneEncounterEnemy(unit, context));
  const enemy = roster.find((unit) => unit.id === enemyId) ?? roster[0];
  const fighters = live ? battle!.allies.filter((unit) => unit.classId && !unit.raisedFromId)
    : profile?.fighters.filter((fighter) => fighter.slot != null).map((fighter) => ({
      ...allyFromFighter(fighter, profile.campaignLevel), relicRanks: ascension ? undefined : relicRanks(profile),
    })) ?? [];
  const fighter = fighters.find((unit) => unit.id === fighterId) ?? fighters[0];
  const deck = (eliteView ? profile?.deck : tree?.ascensionDeck?.cards ?? profile?.deck) ?? [];
  const abilities = enemy ? enemyAbilities(enemy, catalogsFaction, level, live, roster) : [];
  const wielder = live && enemy?.alive && battle?.agony?.wielderId === enemy.id;
  const switchView = (next: typeof view) => {
    setView(next);
    setEnemyId("");
    setFloor(null);
    setElite(false);
  };

  return (
    <div className="mt-4 space-y-4">
      <nav aria-label="Enemy information" className="flex flex-wrap gap-2">
        {([["reference", "Reference", true], ["elite", "Elite Bosses", true], ["run", "This Run", Boolean(tree)], ["encounter", "Active Encounter", Boolean(battle)]] as const).filter((entry) => entry[2]).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => switchView(id)}
            className={`min-h-11 rounded-lg border px-3 text-sm ${view === id ? "border-primary bg-surface-2 text-primary" : "border-border bg-surface"}`}>{label}</button>
        ))}
      </nav>

      {eliteView && <section className={panel} aria-label="Elite Bosses">
        {!live && <label className="block text-sm">Elite encounter
          <select className={selectStyle} value={oathReference ? OATH.id : COLOSSUS.id} onChange={(event) => {
            setOathReference(event.target.value === OATH.id);
            setEnemyId("");
          }}><option value={COLOSSUS.id}>{COLOSSUS.name}</option><option value={OATH.id}>{OATH.name}</option></select>
        </label>}
        {enemy?.oathRole ? <OathReference /> : <ColossusReference profile={profile} />}
        <p className="mt-2 text-sm text-primary">{enemy?.oathRole ? profile && oathUnlocked(profile) ? "Unlocked" : OATH.unlock : profile && colossusUnlocked(profile) ? "Unlocked" : ELITE_UNLOCK}</p>
        {profile && <ColossusRecord profile={profile} id={enemy?.oathRole ? OATH.id : COLOSSUS.id} />}
      </section>}
      {!eliteView && <section className={panel} aria-label="Enemy selection">
        <div className="grid gap-3 sm:grid-cols-2">
          {view === "reference" ? (
            <label className="space-y-1 text-sm">Faction
              <select className={selectStyle} value={referenceFaction} onChange={(event) => { setReferenceFaction(event.target.value as FactionId); setEnemyId(""); }}>
                {factions.map((id) => <option key={id} value={id}>{FACTION_NAMES[id]}</option>)}
              </select>
            </label>
          ) : <p className="self-center font-display text-xl">{FACTION_NAMES[catalogsFaction]}</p>}
          <label className="space-y-1 text-sm">Enemy
            <select className={selectStyle} value={enemy?.id ?? ""} onChange={(event) => setEnemyId(event.target.value)}>
              {[...new Set(roster.map(enemyClass))].map((group) => (
                <optgroup key={group} label={group}>
                  {roster.filter((unit) => enemyClass(unit) === group).map((unit) => (
                    <option key={unit.id} value={unit.id}>{unit.name}{live ? ` · Slot ${unit.slot}` : ""}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {!live && <>
            <label className="space-y-1 text-sm">Route floor
              <select className={selectStyle} value={floor ?? ""} onChange={(event) => { setFloor(event.target.value ? Number(event.target.value) : null); setElite(false); }}>
                <option value="">{thisRun ? `Current floor context · ${defaultFloor}` : "Opening floor"}</option>
                {floors.map((value) => <option key={value} value={value}>Floor {value}{value === 10 ? " · Summit" : ""}</option>)}
              </select>
            </label>
            {!currentFloor && pickedFloor >= 4 && pickedFloor <= 9 && (
              <label className="flex min-h-11 items-center gap-2 self-end text-sm">
                <input type="checkbox" checked={elite} onChange={(event) => setElite(event.target.checked)} /> Estimate an Elite room
              </label>
            )}
          </>}
        </div>
        <p className="mt-3 text-sm text-muted">
          {live ? `Active encounter · Campaign level ${level} · ${revealed ? `Floor ${revealed.level} · ` : ""}Combat tier ${battle!.room} · ${ascension ? `Ascension ${ascension}` : "Standard"} · Round ${battle!.round}`
            : `${thisRun ? "This Run estimate" : "Reference estimate"} · Campaign level ${level} · Floor ${pickedFloor} · Combat tier ${context.room} · ${kind === "boss" ? "Summit" : kind === "elite" ? "Elite room" : "Regular room"}${thisRun ? ascension ? ` · Ascension ${ascension}` : " · Standard" : ""}`}
        </p>
        {!live && <p className="mt-1 text-xs text-muted">Estimates apply the selected room’s scaling to any catalog enemy. The selection does not indicate which enemies will appear. Elite is a room modifier, while Professional, Officer, and Captain are roster roles.</p>}
        {thisRun && ascension ? (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer py-2 text-primary">Active Ascension challenges</summary>
            <ul className="space-y-1 text-muted">
              {ASCENSION_CHALLENGES.slice(0, ascension).map((challenge) => <li key={challenge.name}><strong className="text-fg">{challenge.name}.</strong> {challenge.description}</li>)}
            </ul>
          </details>
        ) : null}
      </section>}

      {eliteView && roster.length > 1 && <label className="block text-sm">Enemy
        <select className={selectStyle} value={enemy?.id ?? ""} onChange={(event) => setEnemyId(event.target.value)}>
          {roster.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
        </select>
      </label>}
      {enemy && (
        <>
          <section className={`${panel} space-y-3`} aria-labelledby="enemy-profile">
            <div className="flex min-w-0 items-center gap-4">
              <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-2">{enemy.oathRole ? <OathFigure role={enemy.oathRole} alive={enemy.alive} /> : eliteView ? <ColossusModel defeated={!enemy.alive} /> : <MedievalFigure id={enemy.portrait} name={enemy.name} moving={false} />}</div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-primary">{eliteView ? live ? `Elite Boss · Round ${battle!.round}` : "Elite Boss" : `${FACTION_NAMES[catalogsFaction]} · ${enemyClass(enemy)} · Faction level ${FACTION_LEVEL[catalogsFaction]}`}</p>
                <h2 id="enemy-profile" className="break-words font-display text-2xl">{enemy.name}</h2>
                <p className="text-sm text-muted">{enemy.subtitle}</p>
                {enemy.oathRole && <p className="text-sm text-violet-200">
                  {enemy.alive ? `${oathPhase(roster)} · ${["The Broken Oath", "Unbound Sorcery"].includes(oathPhase(roster) ?? "") ? OATH.survivorMultiplier : 1}× damage` : "Defeated"}
                </p>}
              </div>
            </div>
            {enemy.oathRole === "lich" && <p className="text-sm text-violet-200">
              {live && oathDefense(enemy, battle!.round)
                ? `${oathDefense(enemy, battle!.round)!.name} · ${oathDefense(enemy, battle!.round)!.remaining} rounds`
                : `Unbound Sorcery alternates ${OATH.wardRounds} rounds of ${OATH.resistance * 100}% Arcane resistance and ${OATH.wardRounds} rounds of Physical resistance.`}
            </p>}
            <Metrics values={[
              [live ? "Current / max HP" : "Max HP", live ? `${format(enemy.hp)} / ${format(enemy.maxHp)}` : format(enemy.maxHp)],
              [live ? "Current / max mana" : "Max mana", enemy.maxMana ? live ? `${format(enemy.mana)} / ${format(enemy.maxMana)}` : format(enemy.maxMana) : "No mana pool"],
              ["Melee power", format(enemy.eliteBossId ? Math.round(COLOSSUS.attacks.fist.damage) : enemy.melee)], ["Ranged power", format(enemy.cast)],
              ["Armor per hit", enemy.armor ?? 0], ["Avoidance", odds(enemyAvoidance(enemy))],
              ...(live ? [["Current barrier", format(enemy.barrier)] as [string, ReactNode]] : []),
              ["Passive HP / mana", "None"],
            ]} />
            <p className="text-xs text-muted">Armor mitigates up to half of each hit before barriers. Listed enemy actions use no mana and have no fighter-style exceptional rolls.</p>
            {live && <p className="text-sm text-muted"><strong className="text-fg">Current effects.</strong> {effects(enemy) || "None"}</p>}
            {wielder && (
              <p className="rounded-md border border-violet-500/40 bg-violet-950/40 p-2 text-sm text-violet-200">
                Curse of Agony wielder. Each invocation generates {ASCENSION_RULES.agony.cards} curses for {format(agonyCardPower(enemy))} damage each before barriers.
              </p>
            )}
          </section>

          <section className={`${panel} space-y-2`} aria-labelledby="enemy-abilities">
            <h2 id="enemy-abilities" className="font-display text-2xl">Abilities</h2>
            {abilities.map((ability) => (
              <details key={ability.name} className="rounded-lg border border-border bg-surface-2 px-3 py-1">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium capitalize">
                  {ability.name}
                  {ability.damage != null && <span className="ml-2 whitespace-nowrap font-normal text-primary">{format(ability.damage)} damage</span>}
                </summary>
                <div className="space-y-1 pb-3 text-sm text-muted">
                  {ability.type && <p>{ability.type} · Dependable ordinary hit before defenses</p>}
                  {ability.healing != null && <p>Up to {format(ability.healing)} HP restored per recipient</p>}
                  {ability.barrier != null && <p>{format(ability.barrier)} barrier before applicable caps</p>}
                  {ability.frequency && <p>{ability.frequency}</p>}
                  <p>{ability.detail}</p>
                </div>
              </details>
            ))}
          </section>

          <section className={`${panel} space-y-3`} aria-labelledby="enemy-comparison">
            <h2 id="enemy-comparison" className="font-display text-2xl">Comparison</h2>
            {fighter ? <>
              <p className="text-sm text-muted">{ascension ? `Ascension ${ascension} · Relics inactive · Temporary deck` : eliteView ? "Elite Boss · Permanent deck, equipment and earned relics" : "Standard · Current deck, equipment and earned relics"}</p>
              {view === "reference" && <p className="text-xs text-muted">Compares the company in its current mode against the selected reference enemy.</p>}
              <label className="block space-y-1 text-sm">Fighter
                <select className={selectStyle} value={fighter.id} onChange={(event) => { setFighterId(event.target.value); setCardId(""); }}>
                  {fighters.map((unit) => <option key={unit.id} value={unit.id}>{unit.name} · {CLASSES[unit.classId!].name}</option>)}
                </select>
              </label>
              <FighterComparison fighter={fighter} enemy={enemy} roster={roster} round={battle?.round ?? 1} live={live} mode={mode} deck={deck} cardId={cardId} setCardId={setCardId} />
              <details className="rounded-lg border border-border px-3">
                <summary className="min-h-11 cursor-pointer py-2 font-medium">Enemy attacking {fighter.name}</summary>
                <div className="space-y-2 pb-3 text-sm">
                  <p className="text-muted">Per hit, assuming the ability targets this fighter. No recovery or future barriers. Attacks to defeat assumes repeated identical hits from full HP.</p>
                  <Metrics values={[["Fighter max HP", format(fighter.maxHp)], ["Fighter armor", fighter.armor ?? 0], ["Passive avoidance", "None"],
                    ...(live ? [["Current barrier", format(fighter.barrier)] as [string, ReactNode]] : [])]} />
                  {abilities.filter((ability) => ability.damage != null).map((ability) => {
                    const damage = appliedEnemyDamage(ability.damage!, fighter);
                    const opening = appliedEnemyDamage(ability.damage!, fighter, live ? fighter.barrier : 0);
                    return <p key={ability.name} className="rounded-md bg-surface-2 p-2">
                      <strong className="capitalize">{ability.name}</strong> · {format(damage)} after armor · {odds(Math.min(1, damage / fighter.maxHp))} max HP · {damage ? `${Math.ceil(fighter.maxHp / damage)} attacks to defeat` : "Fully mitigated"}
                      {live && fighter.barrier > 0 && ` · ${format(opening)} after current barrier`}
                    </p>;
                  })}
                </div>
              </details>
            </> : <p className="text-sm text-muted">Prepare a company to compare its fighters and cards with this enemy.</p>}
          </section>
        </>
      )}
    </div>
  );
}

function FighterComparison({ fighter, enemy, roster, round, live, mode, deck, cardId, setCardId }: {
  fighter: Combatant; enemy: Combatant; roster: Combatant[]; round: number; live: boolean;
  mode: NonNullable<Parameters<typeof compareCard>[3]>; deck: Parameters<typeof compareCard>[1][];
  cardId: string; setCardId: (key: string) => void;
}) {
  const unique = [...new Map(deck.map((card) => [`${card.kind}:${card.rank}`, card])).values()];
  const choices = unique.flatMap((card) => {
    const recipient = (cardAttackDelivery(card.kind) === "direct" && activeBodyguard(enemy, roster, round)) || enemy;
    const result = compareCard(fighter, card, recipient, mode, false, live);
    return result ? [{ card, result, recipient }] : [];
  });
  const selected = choices.find(({ card }) => card.uid === cardId) ?? choices[0];
  const hpRecovery = recoveryEstimate(fighter, "hp", mode.level);
  const manaRecovery = recoveryEstimate(fighter, "mana", mode.level);
  const resources = (base: number, average: number) => average === base ? format(base) : `${format(base)} · avg ${format(average)}`;
  if (!selected) return <p className="text-sm text-muted">This fighter has no comparable attacks, direct heals or barriers in the current deck.</p>;
  const { card, result, recipient } = selected;
  const spill = card.kind === "scorching-wave" ? compareCard(fighter, card, enemy, mode, true, live)?.damage : null;

  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-sm">Ability
        <select className={selectStyle} value={card.uid} onChange={(event) => setCardId(event.target.value)}>
          {choices.map(({ card: option, result: stats }) => <option key={option.uid} value={option.uid}>{CARD_INFO[option.kind].name} · Rank {stats.rank}{option.rank !== stats.rank ? ` (card ${option.rank})` : ""}</option>)}
        </select>
      </label>
      <Metrics values={[
        ["Max mana", format(fighter.maxMana)],
        ["Mana per card", result.mana || "No mana cost"],
        ["Uses from full mana", result.capacity ?? "Mana-free"],
        ["Passive HP / round", resources(hpRecovery.base, hpRecovery.average)],
        ["Passive mana / round", resources(manaRecovery.base, manaRecovery.average)],
      ]} />
      {result.damage || result.healing ? (
        <DexterityOdds dexterity={fighter.dexterity} />
      ) : null}
      {recipient.id !== enemy.id && <p className="text-sm text-violet-200">{recipient.name} intercepts this attack and receives the damage shown below.</p>}
      {result.damage && <DamageMetrics damage={result.damage} mana={result.mana} hp={recipient.maxHp} label={spill ? "Front target (if struck first)" : result.damage.type} activeBarrier={result.activeBarrier} />}
      {spill && <DamageMetrics damage={spill} mana={result.mana} hp={enemy.maxHp} label="Each other target" activeBarrier={result.activeBarrier} />}
      {result.healing && <Metrics values={[
        [result.healing.min === result.healing.max ? "Dependable direct heal" : "Ordinary heal range", span(result.healing.min, result.healing.max)],
        ["Ordinary healing / card", format(result.healing.ordinary)], ["Expected healing / card", format(result.healing.expected)],
        ["Expected healing / mana", result.mana ? format(result.healing.expected / result.mana) : "No mana cost"],
      ]} />}
      {result.damage?.linkedHealing != null && <Metrics values={[
        ["Potential linked healing / card", format(result.damage.linkedHealing)],
        ["Potential linked healing / mana", result.mana ? format(result.damage.linkedHealing / result.mana) : "No mana cost"],
      ]} />}
      {result.restoration && <Metrics values={[
        ["MP per application", format(result.restoration.tick)],
        ["Total potential MP restored", format(result.restoration.tick * result.restoration.applications)],
        ["Potential net MP", format(result.restoration.tick * result.restoration.applications - result.mana)],
      ]} />}
      {result.transfer && <Metrics values={[
        ["Maximum HP offered", format(result.transfer.payable)],
        ["Potential healing / card", format(result.transfer.healing)],
        ["Potential healing / mana", result.mana ? format(result.transfer.healing / result.mana) : "No mana cost"],
      ]} />}
      {result.barrier > 0 && <p className="text-sm">Barrier per card · <strong>{format(result.barrier)}</strong>{result.selfTauntBarrier != null ? ` · ${format(result.selfTauntBarrier)} if received by the taunting fighter` : ""}</p>}
      {result.note && <p className="text-xs text-muted">{result.note}</p>}
      <p className="text-xs text-muted">Damage estimates include armor{live ? " and current smoke avoidance" : ""}. The repeated-hit estimate starts at full enemy HP and excludes barriers, overkill, future effects and recovery. Healing assumes enough missing HP. Mana capacity assumes no regeneration and does not indicate card availability.</p>
    </div>
  );
}

function DamageMetrics({ damage, mana, hp, label, activeBarrier }: {
  damage: NonNullable<NonNullable<ReturnType<typeof compareCard>>["damage"]>; mana: number; hp: number; label: string; activeBarrier: number;
}) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-medium text-primary">{label}</h3>
      <Metrics values={[
        [damage.min === damage.max ? "Dependable ordinary hit" : "Ordinary hit range", span(damage.min, damage.max)],
        ["Ordinary damage / card", format(damage.ordinary)], ["Expected damage / card", format(damage.expected)],
        ["Effective damage / card", format(damage.effective)], ["Effective damage / mana", mana ? format(damage.effective / mana) : "No mana cost"],
        ...(mana ? [["Expected damage / mana before armor", format(damage.expected / mana)] as [string, ReactNode]] : []),
        ["Attacks to defeat · est.", damage.effective > 0 ? Math.ceil(hp / damage.effective) : "—"],
        ...(activeBarrier ? [["After current barrier", format(damage.openingEffective)] as [string, ReactNode]] : []),
      ]} />
    </div>
  );
}
