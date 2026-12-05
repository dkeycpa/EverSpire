import { Download } from "lucide-react";
import { useGame, useProfile } from "@/game/store";
import type { FightRecord, FightStats, FactionId, Profile, RoomKind } from "@/game/types";
import { GhostButton } from "./ui";

type CurrentFight = Pick<FightRecord, "faction" | "level" | "combatRoom" | "kind" | "stats" | "log">;

function statsLines(stats: FightStats) {
  return [
    `Rounds: ${stats.rounds}`,
    `Enemies downed: ${stats.enemiesDowned}`,
    `Heroes downed: ${stats.heroesDowned}`,
    `Damage given — hit ${stats.damageGivenHit}, blocked ${stats.damageGivenBlocked}, missed ${stats.damageGivenMissed}`,
    `Damage received — hit ${stats.damageReceivedHit}, blocked ${stats.damageReceivedBlocked}, missed ${stats.damageReceivedMissed}`,
    `Mending: ${stats.mending} HP`,
  ];
}

function roomName(kind: RoomKind) {
  return kind === "boss" ? "Boss" : kind === "elite" ? "Elite" : kind === "fight" ? "Fight" : kind[0]!.toUpperCase() + kind.slice(1);
}

function sumStats(records: FightRecord[]) {
  return records.reduce((total, fight) => {
    for (const key of Object.keys(total) as (keyof FightStats)[]) total[key] += fight.stats[key];
    return total;
  }, { rounds: 0, enemiesDowned: 0, heroesDowned: 0, damageGivenHit: 0, damageGivenBlocked: 0, damageGivenMissed: 0, damageReceivedHit: 0, damageReceivedBlocked: 0, damageReceivedMissed: 0, mending: 0 } satisfies FightStats);
}

export function downloadFightReport(profile: Profile, current?: CurrentFight) {
  const records = [...(profile.fightRecords ?? [])];
  const completeRunStats = sumStats(records);
  if (current) {
    for (const key of Object.keys(completeRunStats) as (keyof FightStats)[]) completeRunStats[key] += current.stats[key];
  }
  const lines = [
    `# EverSpire Fight Report — ${profile.name}`,
    `Saved: ${new Date().toLocaleString()}`,
    `Recorded fights: ${records.length}${current ? " + current fight" : ""}`,
    "",
    "## Totals for included fights",
    ...statsLines(completeRunStats).map((line) => `- ${line}`),
    "",
    ...records.flatMap((fight, index) => [
      `## Fight ${index + 1} — ${fight.faction} · Level ${fight.level} · ${roomName(fight.kind)} · Combat room ${fight.combatRoom} · ${fight.outcome}`,
      "",
      ...statsLines(fight.stats).map((line) => `- ${line}`),
      "",
      "### Combat log",
      ...(fight.log.length ? fight.log.map((line) => `- ${line}`) : ["- No combat log recorded."]),
      "",
    ]),
    ...(current ? [
      `## Current fight — ${current.faction} · Level ${current.level} · ${roomName(current.kind)} · Combat room ${current.combatRoom} · in progress`,
      "",
      ...statsLines(current.stats).map((line) => `- ${line}`),
      "",
      "### Combat log",
      ...(current.log.length ? current.log.map((line) => `- ${line}`) : ["- No combat log recorded yet."]),
      "",
    ] : []),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "climber";
  anchor.href = url;
  anchor.download = `everspire-${safeName}-fight-report.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function FightReportButton({ current, faction }: { current?: Omit<CurrentFight, "faction">; faction?: FactionId }) {
  const profile = useProfile();
  const selectedFaction = useGame((state) => state.faction);
  if (!profile) return null;
  const hasRecords = Boolean(profile.fightRecords?.length);
  const reportCurrent = current ? { ...current, faction: faction ?? selectedFaction } : undefined;
  return (
    <GhostButton type="button" disabled={!hasRecords && !reportCurrent} onClick={() => downloadFightReport(profile, reportCurrent)}>
      <Download size={15} /> Save fight report
    </GhostButton>
  );
}
