import { COLOSSUS, colossusUnlocked, ELITE_UNLOCK } from "@/game/eliteBoss";
import { CARD_INFO, CLASSES, characterLevel, fighterGearStats } from "@/game/data";
import { gearById } from "@/game/items";
import { useGame, useProfile } from "@/game/store";
import type { Profile } from "@/game/types";
import { ColossusModel } from "./ColossusModel";
import { ExpeditionEquipment } from "./EquipmentPanel";
import { GhostButton, Notice, PrimaryButton, TopBar } from "./ui";

export function ColossusRecord({ profile }: { profile: Profile }) {
  const record = profile.eliteRecords?.[COLOSSUS.id];
  return <div className="text-sm text-muted">
    {record?.firstVictory ? <p className="font-semibold text-primary">Colossus Slayer · Trophy earned</p> : null}
    <p>{record?.attempts ?? 0} attempts · {record?.victories ?? 0} victories</p>
    {record?.firstVictory ? <p>First victory {new Date(record.firstVictory).toLocaleDateString()}</p> : null}
    {record?.fewestRounds !== undefined ? <p>Fastest victory in {record.fewestRounds} rounds</p> : null}
    {record?.bestDefeatHp !== undefined ? <p>Closest defeat with {record.bestDefeatHp.toLocaleString()} boss HP remaining</p> : null}
    {record?.latest ? <p>Latest result · {record.latest}</p> : null}
  </div>;
}

export function ColossusReference({ profile }: { profile: Profile | null }) {
  return <>
    <div className="colossus-preview"><ColossusModel dormant={!profile || !colossusUnlocked(profile)} /></div>
    <p className="text-sm text-primary">Elite Boss · Endurance</p>
    <h2 className="font-display text-3xl">{COLOSSUS.name}</h2>
    <p className="mt-1 text-sm">{COLOSSUS.maxHp.toLocaleString()} maximum HP · No mana, evasion, passive recovery, or starting barrier</p>
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold">Read the legend</summary>
      {COLOSSUS.story.map((paragraph) => <p className="mt-2 text-sm text-muted" key={paragraph}>{paragraph}</p>)}
    </details>
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold">Attacks and phases</summary>
      <p className="mt-2 text-sm">Ancient Stone resists stun, Root, Sleep, and displacement. Enfeeble and single-target Taunt still apply.</p>
      <p className="mt-2 text-sm">Each cycle repeats {COLOSSUS.cycle.map((id) => COLOSSUS.attacks[id].name).join(" → ")}. The earth trembles one round before Earthshatter.</p>
      <ul className="mt-2 text-sm text-muted">
        {Object.values(COLOSSUS.attacks).map((attack) => <li key={attack.name}>{attack.name} · {Math.round(attack.damage)} base damage {attack.area ? "per living fighter" : "to one fighter"}</li>)}
      </ul>
      <ul className="mt-2 text-sm text-muted">
        {[...COLOSSUS.phases].reverse().map((phase) => <li key={phase.name}>{phase.name} · {phase.threshold === 1 ? "Above 75%" : `At ${phase.threshold * 100}% HP`} · {phase.multiplier}× damage</li>)}
      </ul>
    </details>
  </>;
}

export function EliteBossScreen() {
  const profile = useProfile();
  const close = useGame((state) => state.closeElitePrep);
  const challenge = useGame((state) => state.startBattle);
  const openCodex = useGame((state) => state.openCodex);
  if (!profile) return null;
  const unlocked = colossusUnlocked(profile);
  const field = profile.fighters.filter((fighter) => fighter.slot != null).sort((a, b) => a.slot! - b.slot!);
  return <main className="mx-auto min-h-dvh max-w-4xl px-4 py-4">
    <TopBar onBack={close} backLabel="Hall of Legends" menu={[{ id: "codex", label: "Encyclopedia", onClick: openCodex }]} />
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <section className="card-vendor-item min-w-0">
        <ColossusReference profile={profile} />
        <div className="mt-4"><ColossusRecord profile={profile} /></div>
      </section>
      <section className="card-vendor-item min-w-0">
        <h2 className="font-display text-xl">Company preparation</h2>
        <p className="text-sm">Recommended Company Level: 2 or higher.</p>
        <p className="text-sm text-muted">Recommended Preparation: Equipped fighters and a developed combat deck.</p>
        <ul className="my-3 divide-y divide-border">
          {field.map((fighter) => {
            const stats = fighterGearStats(fighter);
            const gear = [...new Set(Object.values(fighter.equipment ?? {}))].map((id) => gearById(id)?.name).filter(Boolean);
            return <li className="py-2 text-sm" key={fighter.id}>
              <p className="font-semibold">{fighter.name} · {CLASSES[fighter.classId].name} · Level {characterLevel(fighter)}</p>
              <p>{stats.hp} max HP · {stats.mana} max MP</p>
              <p className="text-xs text-muted">{gear.join(" · ") || "No equipment"}</p>
            </li>;
          })}
        </ul>
        <ExpeditionEquipment profile={profile} />
        <details className="mt-4 max-h-56 overflow-auto">
          <summary className="cursor-pointer font-semibold">Permanent deck · {profile.deck.length} cards</summary>
          <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
            {profile.deck.map((card) => <li key={card.uid}>{CARD_INFO[card.kind].name} · Rank {card.rank}</li>)}
          </ul>
        </details>
        <div className="mt-5 grid gap-2">
          {unlocked ? <p className="text-sm text-muted">The four active fighters begin at full HP and MP. The encounter has no entry fee.</p> : <p className="text-sm text-primary">{ELITE_UNLOCK}</p>}
          <PrimaryButton type="button" disabled={!unlocked || field.length !== 4} onClick={() => challenge(COLOSSUS.id)}>Challenge the Colossus</PrimaryButton>
          <GhostButton type="button" onClick={close}>Return to Hall of Legends</GhostButton>
        </div>
        <Notice />
      </section>
    </div>
  </main>;
}
