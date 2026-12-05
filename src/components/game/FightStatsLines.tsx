import type { FightStats } from "@/game/types";

export function FightStatsLines({ stats, compact = false }: { stats: FightStats; compact?: boolean }) {
  const lineClass = compact ? "text-[10px] leading-snug text-muted" : "text-xs leading-relaxed text-muted";
  return (
    <div className="space-y-0.5">
      <p className={lineClass}>Rounds: <b className="text-fg">{stats.rounds}</b></p>
      <p className={lineClass}>Enemies downed: <b className="text-fg">{stats.enemiesDowned}</b></p>
      <p className={lineClass}>Heroes downed: <b className="text-fg">{stats.heroesDowned}</b></p>
      <p className={lineClass}>Damage given — hit {stats.damageGivenHit} · blocked {stats.damageGivenBlocked} · missed {stats.damageGivenMissed}</p>
      <p className={lineClass}>Damage received — hit {stats.damageReceivedHit} · blocked {stats.damageReceivedBlocked} · missed {stats.damageReceivedMissed}</p>
      <p className={lineClass}>Mending: <b className="text-fg">{stats.mending} HP</b></p>
    </div>
  );
}
