import { ASCENSION_CHALLENGES, ASCENSION_PLAYTEST, DEFAULT_ASCENSION_SELECTION, highestUnlockedAscension } from "@/game/ascension";
import { useGame } from "@/game/store";
import type { Profile } from "@/game/types";
import { FactionSelect } from "./FactionSelect";
import { PrimaryButton } from "./ui";

export function ExpeditionSelect({ profile }: { profile: Profile }) {
  const standardFaction = useGame((state) => state.faction);
  const startAscension = useGame((state) => state.startAscension);
  const openRunMap = useGame((state) => state.openRunMap);
  const setSelection = useGame((state) => state.setAscensionSelection);
  const selection = profile.ascension?.selection ?? DEFAULT_ASCENSION_SELECTION;
  const faction = selection.faction ?? standardFaction;
  const ascension = selection.mode === "ascension";
  const progress = profile.ascension?.progress[faction];
  const unlocked = highestUnlockedAscension(progress);
  const highestCompleted = progress?.highestCompleted ?? 0;
  const level = selection.level <= unlocked ? selection.level : 1;

  return (
    <div className="mt-6 border-t border-border bg-bg/95 py-3">
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="grid min-w-0 gap-1.5">
          <label htmlFor="village-expedition" className="text-sm text-muted">Choose expedition</label>
          <FactionSelect id="village-expedition" selection={ascension
            ? { faction, onChange: (next) => setSelection({ faction: next }) }
            : undefined} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <label htmlFor="village-expedition-mode" className="text-sm text-muted">Expedition mode</label>
          <select id="village-expedition-mode" className="ever-faction-select" value={selection.mode} onChange={(event) => {
            setSelection({ mode: event.target.value === "ascension" ? "ascension" : "standard" });
          }}>
            <option value="standard">Standard Expedition</option>
            <option value="ascension">Ascension Expedition</option>
          </select>
        </div>
        {ascension ? (
          <div className="grid min-w-0 gap-1.5 sm:col-span-2 lg:col-span-1">
            <label htmlFor="village-ascension-level" className="text-sm text-muted">Ascension level</label>
            <select id="village-ascension-level" className="ever-faction-select" value={unlocked ? level : ""}
              aria-describedby="village-ascension-status" onChange={(event) => setSelection({ level: Number(event.target.value) })}>
              {!unlocked ? <option value="" disabled>No levels unlocked</option> : null}
              {ASCENSION_CHALLENGES.map((challenge, index) => {
                const rank = index + 1;
                const status = rank > unlocked ? " · Locked" : rank <= highestCompleted ? " · Completed" : "";
                return <option key={challenge.name} value={rank} disabled={rank > unlocked}>Level {rank}{status}</option>;
              })}
            </select>
          </div>
        ) : (
          <PrimaryButton type="button" className="justify-center sm:col-span-2 lg:col-span-1 lg:mt-6" data-testid="march" onClick={openRunMap}>
            Scout the Run · View Path <span aria-hidden="true">→</span>
          </PrimaryButton>
        )}
      </div>
      {ascension ? (
        <section className="mt-3 grid gap-2 rounded-lg border border-border bg-surface p-3" aria-label="Ascension challenges">
          <p id="village-ascension-status" className="text-sm text-muted">
            {unlocked ? ASCENSION_PLAYTEST
              ? profile.runTree ? "Finish the open Standard expedition before starting the playtest." : "Private playtest. Uses a copy of your Standard deck with difficulty modifiers off. Progress stays in this playtest ledger."
              : "Ascension departures are coming soon." : "Defeat this faction’s final boss in a Standard Expedition to unlock Level 1."}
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
          {ASCENSION_PLAYTEST && unlocked > 0 ? (
            <PrimaryButton type="button" className="justify-center sm:justify-self-start" disabled={Boolean(profile.runTree)} onClick={startAscension}>
              Begin Ascension Level {level} playtest
            </PrimaryButton>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
