import { signatureUnlocked } from "@/game/bodyguard";
import { expeditionCommitted } from "@/game/expeditionResources";
import { ASCENSION_CHALLENGES, ASCENSION_PLAYTEST, DEFAULT_ASCENSION_SELECTION, highestUnlockedAscension } from "@/game/ascension";
import { useEffect, useRef } from "react";
import { FACTION_NAMES } from "@/game/encounter";
import { FACTION_LEVEL } from "@/game/data";
import { publicAsset } from "@/lib/public-asset";
import { useGame, useProfile } from "@/game/store";
import type { FactionId } from "@/game/types";
import { AscensionPreparation } from "./AscensionCards";
import { Notice, PrimaryButton, TopBar } from "./ui";

const FACTION_GUIDE: Record<FactionId, { image: `/${string}`; description: string }> = {
  computer: { image: "/battle/spire-hall.png", description: "Climb the tower through halls held by its guardians." },
  bandit: { image: "/portraits/bandit-ranger.jpg", description: "Follow woodland trails through bandit ambushes." },
  goblin: { image: "/battle/dungeon.jpg", description: "Descend into the tunnels of a goblin warband." },
  undead: { image: "/battle/undead-exterior.png", description: "Breach the fortress and face the dead within." },
};

const FACTIONS = Object.keys(FACTION_NAMES) as FactionId[];

export function ExpeditionScreen() {
  const profile = useProfile();
  const standardFaction = useGame((state) => state.faction);
  const setFaction = useGame((state) => state.setFaction);
  const openRunMap = useGame((state) => state.openRunMap);
  const closeExpeditions = useGame((state) => state.closeExpeditions);
  const setSelection = useGame((state) => state.setAscensionSelection);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  if (!profile || profile.setup !== "ready") return null;
  const selection = profile.ascension?.selection ?? DEFAULT_ASCENSION_SELECTION;
  const ascension = selection.mode === "ascension";
  const faction = ascension ? selection.faction ?? standardFaction : standardFaction;
  const committed = expeditionCommitted(profile.runTree);
  const progress = profile.ascension?.progress[faction];
  const unlocked = highestUnlockedAscension(progress);
  const highestCompleted = progress?.highestCompleted ?? 0;
  const level = selection.level <= unlocked ? selection.level : 1;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-3 sm:px-6">
      <TopBar onBack={closeExpeditions} backLabel="Village" />
      <h1 ref={heading} tabIndex={-1} className="mt-4 font-display text-3xl outline-none sm:text-4xl">Expeditions</h1>
      <Notice />
      <fieldset className="mt-4">
        <legend className="text-sm font-semibold text-primary">Choose a faction</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {FACTIONS.map(id => (
            <label key={id} className="relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-surface has-checked:border-primary has-checked:bg-surface-2 has-focus-visible:ring-2 has-focus-visible:ring-primary has-disabled:cursor-not-allowed">
              <input className="sr-only" type="radio" name="expedition-faction" value={id} checked={id === faction} disabled={committed}
                aria-label={FACTION_NAMES[id]}
                onChange={() => ascension ? setSelection({ faction: id }) : setFaction(id)} />
              <img alt="" src={publicAsset(FACTION_GUIDE[id].image)} className="h-16 w-full object-cover sm:h-24" />
              <div className="px-2.5 py-2 sm:px-3">
                <span className="block font-display text-sm font-semibold text-fg sm:text-base">{FACTION_NAMES[id]}</span>
                <span className="mt-0.5 block text-xs text-primary">Recommended level {FACTION_LEVEL[id]}</span>
                <span className="mt-1 block text-xs text-muted">{FACTION_GUIDE[id].description}</span>
              </div>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 grid items-start gap-3 border-t border-border pt-3 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <label htmlFor="village-expedition-mode" className="text-sm text-muted">Expedition mode</label>
          <select id="village-expedition-mode" className="ever-faction-select" value={selection.mode} disabled={committed} onChange={(event) => {
            setSelection({ mode: event.target.value === "ascension" ? "ascension" : "standard" });
          }}>
            <option value="standard">Standard Expedition</option>
            <option value="ascension">Ascension Expedition</option>
          </select>
        </div>
        {ascension ? (
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor="village-ascension-level" className="text-sm text-muted">Ascension level</label>
            <select id="village-ascension-level" className="ever-faction-select" value={unlocked ? level : ""}
              disabled={committed || !unlocked} aria-describedby="village-ascension-status" onChange={(event) => setSelection({ level: Number(event.target.value) })}>
              {!unlocked ? <option value="" disabled>No levels unlocked</option> : null}
              {ASCENSION_CHALLENGES.map((challenge, index) => {
                const rank = index + 1;
                const status = rank > unlocked ? " · Locked" : rank <= highestCompleted ? " · Completed" : "";
                return <option key={challenge.name} value={rank} disabled={rank > unlocked}>Level {rank}{status}</option>;
              })}
            </select>
          </div>
        ) : (
          <PrimaryButton type="button" className="justify-center sm:mt-6" data-testid="march" onClick={openRunMap}>
            Scout the Run · View Path <span aria-hidden="true">→</span>
          </PrimaryButton>
        )}
      </div>
      {ascension ? (
        <section className="mt-3 grid gap-2 rounded-lg border border-border bg-surface p-3" aria-label="Ascension challenges">
          <p id="village-ascension-status" className="text-sm text-muted">
            {!unlocked ? "Defeat this faction’s final boss in a Standard Expedition to unlock Level 1."
              : expeditionCommitted(profile.runTree) ? "Finish the open Standard expedition before starting Ascension."
              : ASCENSION_PLAYTEST ? "All selected challenges are active. Progress stays in this playtest ledger."
              : "Each Ascension level starts a new expedition. Prepare its deck once, before departure."}
          </p>
          <h2 className="font-display text-lg">{unlocked ? `Level ${level} challenges` : "Level 1 challenge preview"}</h2>
          <ol className="grid gap-2 text-sm sm:grid-cols-2">
            {ASCENSION_CHALLENGES.slice(0, level).map(({ name, description }, index) => (
              <li key={name}>
                <span className="font-semibold text-primary">{index + 1}. {name}</span>
                <p className="text-muted">{description}</p>
              </li>
            ))}
          </ol>
          {unlocked > 0 ? (
            <AscensionPreparation bodyguardUnlocked={signatureUnlocked(profile, "bodyguard")} fighters={profile.fighters} level={level} disabled={expeditionCommitted(profile.runTree)} />
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
