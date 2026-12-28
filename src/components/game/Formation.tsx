import { PROTECTIONS, type ProtectionKind } from "@/game/sustainedSupport";
import { GuardMark } from "./GuardMark";
import { OathFigure, type OathPose } from "./OathFigure";
import "./colossus-court.css";
import { ColossusModel } from "./ColossusModel";
import type { EliteBossAction } from "@/game/eliteBoss";
import type { OutcomeTier } from "@/game/combatOutcomes";
import type { CSSProperties, ReactNode } from "react";
import { ASCENSION_RULES } from "@/game/ascensionModifiers";
import { WornCard } from "./WornCard";
import { publicAsset } from "@/lib/public-asset";
import { useEffect, useState } from "react";
import { type CardInst, type CardKind, type Combatant, type CombatEvent } from "@/game/types";
import { MedievalFigure, type FigureAction } from "./Figure";

export type CombatPop = {
  amount: number;
  kind: "damage" | "heal" | "block";
  tier?: Exclude<OutcomeTier, "normal">;
  extra?: boolean;
};

const OUTCOME_LABELS = { bonus: "Bonus", critical: "Critical", legendary: "Legendary" };

const POP_COLORS: Record<CombatPop["kind"], string> = {
  heal: "text-sky-300 [text-shadow:0_2px_4px_#000,0_0_8px_#168bff]",
  block: "text-yellow-300 [text-shadow:0_2px_4px_#000,0_0_8px_#f0c419]",
  damage: "text-white [text-shadow:0_2px_4px_#000,0_0_8px_#d32323]",
};

export type FormationUnit = Combatant & {
  badge?: string;
  agonyWielder?: boolean;
  agonyTarget?: number;
  damagePops?: { id: number; values: CombatPop[] };
  oathPose?: OathPose;
  vengeanceMark?: boolean;
  defenseForm?: string;
  supportLabels?: string[];
  supportCue?: ProtectionKind;
  supportBeat?: number;
  guardLabel?: string;
  guardBy?: string;
  guardFlash?: number;
  guardIntervene?: number;
  guardBreak?: boolean;
  colossus?: { phase: number; action?: EliteBossAction; warning: boolean; hit: boolean; alternate: boolean; awakening?: boolean };
  motion?: { id: number; kind: FigureAction };
  estimate?: string;
  tucked?: { uid: string; kind: CardKind; rank: number; no: number };
  zealot?: boolean;
};

type Spot = { left: string; bottom: string; width: string; z: number };

/** Spot 1 is the lead, largest and nearest the other side. The rest stagger back into the room. */
const ALLY_SPOT: Record<number, Spot> = {
  1: { left: "35%", bottom: "4%", width: "14%", z: 50 },
  2: { left: "23%", bottom: "16%", width: "12%", z: 30 },
  3: { left: "11%", bottom: "6%", width: "12%", z: 36 },
  4: { left: "0%", bottom: "28%", width: "11%", z: 18 },
  5: { left: "43%", bottom: "28%", width: "10%", z: 15 },
  6: { left: "31%", bottom: "40%", width: "9%", z: 12 },
  7: { left: "44%", bottom: "49%", width: "8%", z: 9 },
};

const ENEMY_SPOT: Record<number, Spot> = {
  1: { left: "51%", bottom: "4%", width: "14%", z: 50 },
  2: { left: "65%", bottom: "16%", width: "12%", z: 30 },
  3: { left: "77%", bottom: "6%", width: "12%", z: 36 },
  4: { left: "89%", bottom: "28%", width: "10%", z: 16 },
  5: { left: "83%", bottom: "33%", width: "9%", z: 14 },
  6: { left: "59%", bottom: "31%", width: "9%", z: 12 },
  7: { left: "72%", bottom: "35%", width: "9%", z: 10 },
};

// Broad, grounded positions for the Spire's open castle floor.
const SPIRE_ALLY_SPOT: Record<number, Spot> = {
  1: { left: "32%", bottom: "1%", width: "16%", z: 50 },
  2: { left: "16%", bottom: "10%", width: "14%", z: 30 },
  3: { left: "1%", bottom: "2%", width: "14%", z: 36 },
  4: { left: "1%", bottom: "22%", width: "11%", z: 18 },
  5: { left: "34%", bottom: "18%", width: "10%", z: 15 },
  6: { left: "19%", bottom: "27%", width: "9%", z: 12 },
  7: { left: "3%", bottom: "35%", width: "8%", z: 9 },
};
const SPIRE_ENEMY_SPOT: Record<number, Spot> = {
  1: { left: "52%", bottom: "1%", width: "16%", z: 50 },
  2: { left: "69%", bottom: "10%", width: "14%", z: 30 },
  3: { left: "84%", bottom: "2%", width: "14%", z: 36 },
  4: { left: "88%", bottom: "22%", width: "11%", z: 18 },
  5: { left: "53%", bottom: "18%", width: "10%", z: 15 },
  6: { left: "68%", bottom: "27%", width: "9%", z: 12 },
  7: { left: "83%", bottom: "35%", width: "8%", z: 9 },
};

function Bar({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="relative h-1.5 overflow-visible rounded-full bg-black/80 shadow-sm ring-1 ring-white/25" title={label} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: color }} />
      <span className="absolute inset-0 z-10 grid place-items-center whitespace-nowrap text-[7px] font-bold leading-none text-white [text-shadow:0_1px_2px_#000,0_0_3px_#000]">{Math.max(0, value)}/{max}</span>
    </div>
  );
}

function Standee({
  unit,
  slot,
  side,
  marked,
  selected,
  flash,
  onClick,
  scene,
}: {
  unit: FormationUnit;
  slot: number;
  side: "ally" | "enemy";
  marked: boolean;
  selected: boolean;
  flash: boolean;
  onClick?: () => void;
  scene: "sepulcher" | "colossus" | "dungeon" | "camp" | "goblin" | "spire" | "undead-exterior" | "undead-halls" | "undead-boss";
}) {
  const enemy = side === "enemy";
  const fallenEnemy = enemy && !unit.alive;
  // A fallen standee keeps its last placement for the corpse and death animation.
  // Only a living enemy owns the active position shown above it.
  const spotMap = scene === "spire" ? (enemy ? SPIRE_ENEMY_SPOT : SPIRE_ALLY_SPOT) : enemy ? ENEMY_SPOT : ALLY_SPOT;
  const spot = unit.oathRole ? {
    left: slot === 1 ? "51%" : unit.oathRole === "champion" ? "72%" : "76%",
    bottom: slot === 1 ? "12%" : "24%",
    width: unit.oathRole === "champion" ? "23%" : "19%",
    z: slot === 1 ? 51 : 35,
  } : spotMap[slot] ?? ALLY_SPOT[1]!;
  const hp = enemy ? "#e24b4b" : "#3dce6e";
  const glow = flash ? "drop-shadow-[0_0_12px_rgba(212,101,74,0.95)]" : selected ? "drop-shadow-[0_0_12px_rgba(224,177,90,0.95)]" : "";
  const [arriving, setArriving] = useState(true);
  const [walking, setWalking] = useState(true);

  useEffect(() => {
    const walk = setTimeout(() => setWalking(false), 900);
    const arrive = setTimeout(() => setArriving(false), 1100);
    return () => {
      clearTimeout(walk);
      clearTimeout(arrive);
    };
  }, []);

  const body = (
    <>
      {!fallenEnemy && <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-1 rounded-b-md bg-black/75 px-1 py-0.5 text-[9px] leading-none text-white shadow">
        <span className="grid size-4 shrink-0 place-items-center rounded-full bg-black/80 font-display text-[10px] ring-1 ring-white/50">{slot}</span>
        <div className="min-w-0 flex-1">
          <Bar value={unit.hp} max={unit.maxHp} color={hp} label={`${unit.name}: ${Math.max(0, unit.hp)} / ${unit.maxHp} HP`} />
          {!enemy && unit.maxMana > 0 ? (
            <div className="mt-1">
              <Bar value={unit.mana} max={unit.maxMana} color="#3d8bfd" label={`${unit.name}: ${unit.mana} / ${unit.maxMana} MP`} />
            </div>
          ) : null}
        </div>
      </div>}
      <div data-oath-defense={fallenEnemy ? undefined : unit.defenseForm} className={`absolute inset-0 ${unit.alive || unit.colossus || unit.oathRole ? "" : "ever-fallen opacity-70"} ${marked ? "ever-mark" : glow} ${enemy && !unit.oathRole ? "-scale-x-100" : ""}`}>
        {!fallenEnemy && unit.vengeanceMark && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[13%] z-10 text-center text-lg text-red-300 drop-shadow-[0_0_6px_#ff3131]">♦</span>}
        {unit.oathRole ? <OathFigure role={unit.oathRole} pose={unit.oathPose} alive={unit.alive} /> : unit.colossus ? <ColossusModel {...unit.colossus} defeated={!unit.alive} /> : <MedievalFigure id={unit.portrait} name={unit.name} moving={walking || arriving} zealot={unit.zealot} action={unit.motion?.kind} actionId={unit.motion?.id} />}
      </div>
      {unit.alive && unit.supportCue && <span key={unit.supportBeat} aria-hidden="true"
        className="sustained-support-cue" data-support={unit.supportCue}>{PROTECTIONS[unit.supportCue].icon}</span>}
      {((!fallenEnemy && unit.guardLabel) || unit.guardBreak) && <div key={unit.guardFlash ?? "guard"} className="guard-shell"
        data-flash={unit.guardFlash !== undefined} data-shatter={unit.guardBreak}
        data-invoke={unit.oathPose?.cue === "invocation"}><GuardMark /></div>}
      {unit.agonyWielder && unit.alive ? (
        <span className="pointer-events-none absolute right-0 top-[20%] z-20 rounded-full bg-violet-950 px-1.5 text-sm leading-tight text-violet-200 ring-1 ring-violet-400"
          aria-label="Curse of Agony wielder" title="Curse of Agony wielder" role="img">✦</span>
      ) : null}
      {unit.agonyTarget != null ? (
        <span key={unit.agonyTarget} aria-hidden className="agony-impact pointer-events-none absolute inset-0 z-20 flex items-center justify-center text-2xl font-bold text-violet-200">✦</span>
      ) : null}
      {unit.damagePops?.values.length ? (
        <span key={unit.damagePops.id} className="ever-damage-pop pointer-events-none absolute left-1/2 top-[22%] z-20 flex items-center gap-1 whitespace-nowrap text-xl font-black sm:text-2xl">
          {unit.damagePops.values.map((pop, index) => (
            <span key={index} className={`relative ${pop.extra ? `combat-extra combat-outcome-${pop.tier}` : POP_COLORS[pop.kind]}`}
              data-outcome={pop.tier} data-pop-kind={pop.kind}>
              {pop.tier ? (
                <span className={`combat-outcome-label combat-outcome-${pop.tier}`}>
                  {OUTCOME_LABELS[pop.tier]} {pop.kind === "heal" ? "Heal" : "Hit"}
                </span>
              ) : null}
              {pop.extra ? "+" : ""}{pop.amount}
            </span>
          ))}
        </span>
      ) : null}
    </>
  );
  const frame = "absolute aspect-[3/4] transition-all duration-700 ease-out";
  const enterClass = enemy ? "ever-arrive-right" : "ever-arrive-left";
  const motionClass = !unit.colossus && !unit.oathRole && unit.motion
    ? unit.motion.kind === "strike"
      ? enemy ? "ever-strike-left" : "ever-strike-right"
      : unit.motion.kind === "react"
        ? enemy ? "ever-react-right" : "ever-react-left"
        : "ever-act-step"
    : "";
  const inner = (
    <div className={`relative h-full w-full ${arriving ? enterClass : ""}`} style={arriving ? { animationDelay: `${(enemy ? slot : 4 - slot) * 100}ms` } : undefined}>
      <div key={unit.colossus ? "colossus" : unit.motion?.id ?? "idle"} className={`relative h-full w-full ${motionClass}`}>{body}</div>
    </div>
  );
  // Slightly enlarge the combatants and cap their width to the scene height,
  // preserving the SVG's natural proportions in short viewports.
  const width = Number.parseFloat(spot.width) * 1.2;
  const heightLimit = ((unit.oathRole ? 87 : 96) - Number.parseFloat(spot.bottom)) * 0.75;
  const style = {
    ...(unit.oathRole && slot === 2 ? { "--oath-intercept-x": "-65%" } : {}),
    left: spot.left,
    bottom: spot.bottom,
    width: `min(${width}cqw, ${heightLimit}cqh)`,
    zIndex: fallenEnemy ? 1 : marked || selected ? 70 : spot.z,
  };
  return (
    <div className={unit.colossus ? `${frame} colossus-standee` : `${frame} ${unit.guardIntervene !== undefined && !unit.oathRole ? "guard-intervene" : ""}`} style={style} data-fallen-enemy={fallenEnemy || undefined}>
      {inner}
      {onClick ? (
        <button
          type="button"
          className={`absolute z-30 m-0 block appearance-none border-0 bg-transparent p-0 text-left leading-none ${!enemy && slot === 1 ? "-left-[18%] -right-[18%] -top-[8%] -bottom-[8%]" : "inset-0"}`}
          onClick={onClick}
          aria-label={fallenEnemy ? `${unit.name}, fallen enemy` : `${unit.name}, slot ${slot}${enemy ? ", enemy" : ", hero"}`}
          aria-pressed={selected || marked}
        />
      ) : null}
    </div>
  );
}

function Chip({
  unit,
  side,
  company,
  marked,
  selected,
  onClick,
  nameFallen,
}: {
  unit: FormationUnit;
  side: "ally" | "enemy";
  company: FormationUnit[];
  marked: boolean;
  selected: boolean;
  onClick?: () => void;
  nameFallen?: boolean;
}) {
  const enemy = side === "enemy";
  const fallenEnemy = enemy && !unit.alive;
  const effects = fallenEnemy ? "" : effectsFor(unit, company);
  const restoration = [
    ...company.flatMap(ally => (ally.mendEchoes ?? []).filter(echo => echo.targetId === unit.id)
      .map(echo => `Mend: up to ${echo.amount} HP per turn ×${echo.left}`)),
    ...(unit.tobyEchoes ?? []).map(echo => `Old Toby: up to ${echo.amount} MP per turn ×${echo.left}`),
  ].join(" · ");
  const body = (
    <>
      {!fallenEnemy && <span className={`absolute -left-1 -top-1 z-10 grid size-4 place-items-center rounded-full font-display text-[10px] text-white ${enemy ? "bg-red-900" : "bg-emerald-900"} ring-1 ring-white/50`}>
        {unit.slot}
      </span>}
      <p className={`break-words text-center text-[9px] font-semibold leading-tight ${unit.alive || nameFallen ? "" : "opacity-50 line-through"}`}>{unit.alive || nameFallen ? unit.oathRole ? unit.name.replace(/^The /, "") : unit.name : "Down"}</p>
      {fallenEnemy && nameFallen && <p className="text-center text-[9px] font-semibold leading-tight opacity-50">Down</p>}
      {!fallenEnemy && unit.badge ? <p className="break-words text-center text-[8px] font-semibold leading-tight text-primary">{unit.badge}</p> : null}
      {!fallenEnemy && unit.estimate != null ? <p className="text-center text-[9px] font-extrabold leading-tight text-[#ffe19a]" title={unit.badge?.startsWith("Block") ? "Barrier added to the named hero" : "Upper damage estimate before enemy defenses"}>{unit.estimate}</p> : null}
      {!fallenEnemy && unit.vengeanceMark && <p className="text-center text-[9px] font-bold text-red-300" aria-label="Marked for Vengeful Strike">♦ Marked</p>}
      {!fallenEnemy && unit.guardLabel && <p className="text-center text-[9px] font-bold text-sky-200" title={`Protected by ${unit.guardBy}`} aria-label={`${unit.guardLabel}. Protected by ${unit.guardBy}`}>{unit.guardLabel}</p>}
      {unit.alive && Boolean(unit.supportLabels?.length) && <div className="sustained-support-status">
        {unit.supportLabels?.map(label => <p key={label} className="break-words text-center text-[9px] font-semibold leading-tight text-amber-100">{label}</p>)}
      </div>}
      {effects ? <p title={restoration || undefined} className="break-words text-center text-[8px] font-semibold leading-tight text-[#39f3ff]">{effects}</p> : null}
    </>
  );
  const frame = `relative w-14 ${unit.supportLabels?.length ? "sustained-support-chip" : ""} shrink-0 rounded-md border px-1 py-1 ${enemy ? "border-red-800/70 bg-red-950/35" : "border-emerald-800/70 bg-emerald-950/35"} ${marked ? "ever-mark" : ""} ${selected ? "ring-1 ring-primary" : ""}`;
  if (!onClick) return <div className={frame}>{body}</div>;
  return (
    <button type="button" className={`${frame} text-center`} onClick={onClick} aria-pressed={selected || marked}>
      {body}
    </button>
  );
}

function ticks(list?: { left: number }[]): number {
  if (!list?.length) return 0;
  return Math.max(...list.map((echo) => echo.left));
}

function mendLeft(unit: FormationUnit, company: FormationUnit[]): number {
  if (!unit.alive) return 0;
  let best = 0;
  for (const ally of company) {
    for (const echo of ally.mendEchoes ?? []) {
      if (echo.targetId === unit.id && echo.left > best) best = echo.left;
    }
  }
  return best;
}

function effectsFor(unit: FormationUnit, company: FormationUnit[]): string {
  const bits: string[] = [];
  if (unit.fearCardUid) bits.push("Fear");
  if ((unit.asleep ?? 0) > 0) bits.push("Asleep");
  if ((unit.weakenedTurns ?? 0) > 0) bits.push(`Weaken-${unit.weakenedTurns}`);
  if (unit.rooted) bits.push("Rooted");
  if ((unit.fortitudes?.length ?? 0) > 0) bits.push("Fortitude");
  const mend = mendLeft(unit, company);
  if (mend > 0) bits.push(`Mend-${mend}`);
  const wind = ticks(unit.windEchoes);
  if (wind > 0) bits.push(`Wind-${wind}`);
  const toby = ticks(unit.tobyEchoes);
  if (toby > 0) bits.push(`Toby-${toby}`);
  if (unit.barrier > 0) bits.push("Barrier");
  if (unit.stunned || unit.sheltered) bits.push("Stun");
  if ((unit.bleed ?? 0) > 0) bits.push(`Bleed ${unit.bleed}`);
  if ((unit.rot ?? 0) > 0) bits.push(`Rot ${unit.rot}`);
  if ((unit.infection ?? 0) > 0) bits.push(`Infection ×${unit.infection}`);
  if ((unit.burnTurns ?? 0) > 0) bits.push(`Burn-${unit.burnTurns}`);
  if (unit.tangled) bits.push("Tangled");
  if ((unit.goblin?.smokeTurns ?? 0) > 0) bits.push("Smoke");
  if (unit.zealot) bits.push("Zealot");
  return bits.join(" · ");
}

export function Formation({
  allies,
  enemies,
  selectedId,
  markedId,
  flashId,
  agonyCards,
  relicTray,
  scene = "dungeon",
  oathEvent,
  drawCount,
  discardCount,
  exhaustedCount,
  exhaustedCurseId,
  onDraw,
  onDiscard,
  onExhausted,
  onAlly,
  onEnemy,
  selectFallenEnemies = false,
}: {
  oathEvent?: CombatEvent;
  allies: FormationUnit[];
  enemies: FormationUnit[];
  selectedId?: string | null;
  markedId?: string | null;
  flashId?: string | null;
  relicTray?: ReactNode;
  agonyCards?: CardInst[];
  round?: number;
  scene?: "sepulcher" | "colossus" | "dungeon" | "camp" | "goblin" | "spire" | "undead-exterior" | "undead-halls" | "undead-boss";
  drawCount?: number;
  discardCount?: number;
  exhaustedCount?: number;
  exhaustedCurseId?: string;
  onDraw?: () => void;
  onDiscard?: () => void;
  onExhausted?: () => void;
  onAlly?: (id: string) => void;
  onEnemy?: (id: string) => void;
  selectFallenEnemies?: boolean;
}) {
  const colossus = scene === "colossus" ? enemies.find((unit) => unit.colossus) : undefined;
  const allyLine = [...allies].sort((a, b) => b.slot - a.slot);
  const enemyLine = [...enemies].sort((a, b) => a.slot - b.slot);
  const heroSmoke = enemies.some((unit) => unit.alive && (unit.goblin?.smokeTurns ?? 0) > 0);
  const enemySmoke = allies.some((unit) => unit.alive && unit.raisedFromId && (unit.goblin?.smokeTurns ?? 0) > 0);
  const smokeNote = [heroSmoke ? "HERO ATTACKS" : "", enemySmoke ? "ENEMY ATTACKS" : ""].filter(Boolean).join(" AND ");
  return (
    <div className="relative z-0 isolate mx-auto flex h-full min-h-0 w-full flex-col">
      <div className="battle-stage relative min-h-0 w-full flex-1 overflow-hidden rounded-xl border border-border shadow-[0_16px_48px_rgba(0,0,0,0.4)]" data-scene={scene}>
        <img
          src={publicAsset(scene === "sepulcher" ? "/battle/eternal-oath.webp" : scene === "colossus" ? "/battle/forgotten-kingdom.webp" : scene === "spire" ? "/battle/spire-hall.png" : scene === "undead-exterior" ? "/battle/undead-exterior.png" : scene === "undead-halls" ? "/battle/undead-halls.png" : scene === "undead-boss" ? "/battle/undead-pinnacle.png" : scene === "dungeon" ? "/battle/dungeon.jpg" : "/battle/camp.jpg")}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover ${scene === "spire" ? "object-[center_63%]" : scene.startsWith("undead") ? "object-[center_62%]" : "object-[center_55%]"} ${scene === "goblin" ? "saturate-125 hue-rotate-15" : ""}`}
        />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,transparent_40%,rgba(0,0,0,0.35)_100%)]" />
        <div className={`pointer-events-none absolute inset-0 ${scene === "spire" ? "bg-[radial-gradient(ellipse_at_50%_66%,transparent_38%,rgba(4,8,7,0.48)_100%)]" : "bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(0,0,0,0.5)_100%)]"}`} />
        {scene === "sepulcher" && <div className="oath-mist" aria-hidden="true" />}
        {oathEvent && <OathProjectile event={oathEvent} allies={allies} enemies={enemies} beat={enemies.find(unit => unit.oathRole === "lich")?.oathPose?.beat} />}
        {colossus?.colossus && (
          <div className="colossus-court" aria-hidden="true"
            data-fury={colossus.colossus.phase} data-warning={colossus.colossus.warning}
            data-quake={colossus.colossus.action === "quake"} data-still={!colossus.alive}>
            <div className="colossus-court-mist" />
            <svg className="colossus-court-floor" viewBox="0 0 300 100" preserveAspectRatio="none">
              <g className="colossus-court-inscriptions" fill="none" stroke="currentColor" strokeWidth=".65">
                <path d="m147 63 6 3-6 3-6-3z m26 7 5 2-5 4m-14 1-3 4 7 1m24-8 3 3 4-1m15-11 4 4 4-3m20 7 4 3-5 3m-82-8-5 4-5-1" />
                <path strokeDasharray="4 8" d="M134 69q44 23 114 5" />
              </g>
              <g className="colossus-court-fractures" fill="none" stroke="currentColor" strokeWidth=".8">
                <path d="m210 67-18 7 7 4-12 5-22 1-8 6m40-12 15 2 19 8 33-1m-73-14-20-2-15 5-27 1m104-5 15-3 9 3" />
                <path className="colossus-court-fractures-far" d="m166 84-23 3-10 6-27-1-16 5m128-15 21-4 31 3 17-4m-159 0-21-2-18 5-36 3-12 6m59-10-4 7-15 2" />
              </g>
            </svg>
            <div className="colossus-court-dust" />
          </div>
        )}
        {scene === "spire" ? <div className="battle-spire-floor pointer-events-none absolute inset-0" aria-hidden="true" /> : null}
        {scene === "goblin" ? <div className="pointer-events-none absolute inset-0 bg-emerald-950/20 mix-blend-color" /> : scene.startsWith("undead") ? <div className="pointer-events-none absolute inset-0 bg-slate-950/20 mix-blend-multiply" /> : null}
        {smokeNote ? (
          <>
            <div className="battle-smoke-screen" aria-hidden="true"><i /><i /><i /></div>
            <div className="battle-smoke-warning" role="status">SMOKE SCREEN · {smokeNote} HAVE A 2 IN 3 CHANCE TO MISS</div>
          </>
        ) : null}
        {relicTray}
        {agonyCards?.length ? (
          <div className="agony-invocation pointer-events-none absolute z-[79] flex gap-1.5" role="status"
            aria-label={`${agonyCards.length} Curse of Agony cards are heading to discard`}
            style={{ "--agony-reveal": `${ASCENSION_RULES.agony.materializeMs}ms`, "--agony-flight": `${ASCENSION_RULES.agony.flightMs}ms` } as CSSProperties}>
            {agonyCards.map((card) => <div key={card.uid} className="w-14 sm:w-20"><WornCard kind={card.kind} curseDamage={card.curseDamage} fan /></div>)}
          </div>
        ) : null}
        {allyLine.map((unit) => (
          <Standee
            key={unit.id}
            unit={unit}
            slot={unit.slot}
            side="ally"
            marked={unit.id === markedId}
            selected={unit.id === selectedId}
            flash={unit.id === flashId}
            scene={scene}
            onClick={onAlly ? () => onAlly(unit.id) : undefined}
          />
        ))}
        {enemyLine.map((unit) => (
          <Standee
            key={unit.id}
            unit={unit}
            slot={unit.slot}
            side="enemy"
            marked={unit.id === markedId}
            selected={false}
            flash={unit.id === flashId}
            scene={scene}
            onClick={onEnemy && (unit.alive || selectFallenEnemies) ? () => onEnemy(unit.id) : undefined}
          />
        ))}
        {onDraw ? (
          <button
            type="button"
            className="absolute bottom-2 left-2 z-20 flex items-center gap-1 rounded-lg border border-border/70 bg-black/70 px-2 py-1 text-xs font-medium text-fg shadow-md backdrop-blur-sm"
            onClick={onDraw}
            aria-label={`Draw pile, ${drawCount ?? 0} cards`}
          >
            <span className="grid size-6 place-items-center rounded bg-primary/90 text-[10px] font-bold text-primary-ink">D</span>
            <span>{drawCount ?? 0}</span>
          </button>
        ) : null}
        <div className="absolute bottom-2 right-2 z-[75] flex gap-1">
          {onExhausted ? (
            <button
              type="button"
              className="flex min-h-10 items-center gap-1 rounded-lg border border-border/70 bg-black/70 px-2 text-xs font-medium text-fg shadow-md backdrop-blur-sm"
              onClick={onExhausted}
              aria-label={`Exhausted pile, ${exhaustedCount ?? 0} cards`}
            >
              {exhaustedCurseId ? <span key={exhaustedCurseId} className="agony-exhaust-cue" aria-hidden="true">✦</span> : null}
              <span className="text-amber-200">Exhausted</span>
              <span>{exhaustedCount ?? 0}</span>
            </button>
          ) : null}
          {onDiscard ? (
            <button
              type="button"
              className="flex items-center gap-1 rounded-lg border border-border/70 bg-black/70 px-2 py-1 text-xs font-medium text-fg shadow-md backdrop-blur-sm"
              onClick={onDiscard}
              aria-label={`Discard pile, ${discardCount ?? 0} cards`}
            >
              <span>{discardCount ?? 0}</span>
              <span className="grid size-6 place-items-center rounded bg-surface-2 text-[10px] font-bold">X</span>
            </button>
          ) : null}
        </div>
      </div>
      <div className="battle-roster mt-1 flex shrink-0 items-start justify-between gap-2 pb-0.5">
        <div className="battle-roster-team battle-roster-allies flex gap-1">
          {allyLine.map((unit) => (
            <Chip
              key={unit.id}
              unit={unit}
              side="ally"
              company={allies}
              marked={unit.id === markedId}
              selected={unit.id === selectedId}
              onClick={onAlly ? () => onAlly(unit.id) : undefined}
            />
          ))}
        </div>
        <div className="battle-roster-team battle-roster-enemies flex gap-1">
          {enemyLine.map((unit) => (
            <Chip
              key={unit.id}
              unit={unit}
              side="enemy"
              company={allies}
              marked={unit.id === markedId}
              selected={false}
              nameFallen={selectFallenEnemies}
              onClick={onEnemy && (unit.alive || selectFallenEnemies) ? () => onEnemy(unit.id) : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}


function OathProjectile({ event, allies, enemies, beat }: { event: CombatEvent; allies: FormationUnit[]; enemies: FormationUnit[]; beat?: number }) {
  const oathPoint = (id?: string) => enemies.find(unit => unit.id === id)?.slot === 1 ? [61, 60] : [83, 48];
  if (event.guardApplication) {
    const point = (id?: string) => {
      const hero = allies.find(unit => unit.id === id);
      const spot = hero && ALLY_SPOT[hero.slot];
      return spot ? `${parseFloat(spot.left) + 6},${68 - parseFloat(spot.bottom)}` : oathPoint(id).join(",");
    };
    return <svg key={`guard-${beat ?? event.sourceId}`} className="oath-projectile" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M${point(event.sourceId)} Q54,24 ${point(event.targetId)}`} fill="none" stroke="#bdedff" strokeWidth="1.5"
        style={event.oathInvocation ? { animationDelay: ".65s", animationDuration: "1.2s" } : undefined} pathLength="1" />
    </svg>;
  }
  const kind = event.oathCue;
  if (kind !== "bolt" && kind !== "siphon" && kind !== "restoration") return null;
  const target = allies.find((unit) => unit.id === event.targetId);
  if (!target && kind !== "restoration") return null;
  const spot = target && ALLY_SPOT[target.slot];
  const to = spot ? [parseFloat(spot.left) + 6, 68 - parseFloat(spot.bottom)] : oathPoint(event.targetId);
  const lich = oathPoint(enemies.find(unit => unit.oathRole === "lich")?.id);
  const [fromPoint, toPoint] = kind === "siphon" ? [to, lich] : [lich, to];
  const color = kind === "restoration" ? "#79fca2" : kind === "siphon" ? "#81a5ff" : "#d389ff";
  return <svg key={`${beat}-${kind}-${event.targetId}-${event.kind}`} className="oath-projectile" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path d={`M${fromPoint.join(",")} Q50,19 ${toPoint.join(",")}`} fill="none" stroke={color} strokeWidth="1.2" pathLength="1" />
  </svg>;
}
