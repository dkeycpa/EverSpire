import { FACTION_LEVEL } from "@/game/data";
import type { FactionId } from "@/game/types";
import { useGame } from "@/game/store";

const FOE_OPTIONS = [
  ["computer", "The Spire"],
  ["bandit", "Bandits"],
  ["goblin", "Goblin Warband"],
  ["undead", "Undead Fortress"],
] as const;

export function FactionSelect({ id, selection }: { id: string; selection?: { faction: FactionId; onChange: (faction: FactionId) => void } }) {
  const faction = useGame((state) => state.faction);
  const setFaction = useGame((state) => state.setFaction);

  return (
    <select
      id={id}
      className="ever-faction-select"
      value={selection?.faction ?? faction}
      onChange={(event) => {
        const choice = FOE_OPTIONS.find(([id]) => id === event.target.value);
        if (choice) (selection?.onChange ?? setFaction)(choice[0]);
      }}
    >
      {FOE_OPTIONS.map(([id, label]) => (
        <option key={id} value={id}>{label} · Level {FACTION_LEVEL[id]}</option>
      ))}
    </select>
  );
}
