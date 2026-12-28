import { SUPPORT_CARDS, isSupportCard } from "@/game/sustainedSupport";
import { BODYGUARD } from "@/game/bodyguard";
import { GuardMark } from "./GuardMark";
import { CARD_INFO, cardManaCost, cardOnly, cardRankForKind } from "@/game/data";
import type { CardKind } from "@/game/types";

const MARK: Record<CardKind, string> = {
  stoneguard: "⬟",
  "spirit-ward": "✧",
  bodyguard: "G",
  debris: "✦",
  "curse-of-agony": "✦",
  fear: "!",
  melee: "M",
  ranged: "R",
  block: "B",
  mend: "H",
  taunt: "T",
  "give-blood": "G",
  "take-blood": "D",
  resurrect: "S",
  backstab: "K",
  "piercing-wind": "W",
  "old-toby": "O",
  "scorching-wave": "F",
  grappling: "P",
  enfeeble: "E",
  root: "R",
};

export function WornCard({
  kind,
  rank = 1,
  selected = false,
  assigned = false,
  fan = false,
  curseDamage,
}: {
  kind: CardKind;
  rank?: number;
  selected?: boolean;
  assigned?: boolean;
  fan?: boolean;
  curseDamage?: number;
}) {
  const level = cardRankForKind(kind, rank);
  const mana = cardManaCost(kind, level);
  const only = kind === BODYGUARD.card ? fan ? "All classes" : BODYGUARD.eligibility : cardOnly(kind);
  const name = CARD_INFO[kind].name;

  if (kind === "curse-of-agony") {
    return (
      <div className={`grid w-full place-content-center rounded-md border border-violet-400 bg-gradient-to-br from-violet-950 to-black px-1 text-center text-violet-100 ${fan ? "aspect-[3/5]" : "aspect-[3/2]"}`}>
        <span aria-hidden="true" className="text-lg leading-none text-violet-300">✦</span>
        <span className="font-display text-xs leading-tight">Curse of Agony</span>
        <span className="text-[9px] leading-tight">{curseDamage ?? 0} on draw</span>
      </div>
    );
  }
  if (kind === "debris") {
    return (
      <div className={`grid w-full place-content-center rounded-md border border-stone-500 bg-gradient-to-br from-stone-700 to-stone-950 px-1 text-center text-stone-100 ${fan ? "aspect-[3/5]" : "aspect-[3/2]"}`}>
        <span aria-hidden="true" className="font-display text-lg leading-none text-stone-400">▰◢</span>
        <span className="font-display text-xs">Debris</span>
        <span className="text-[9px]">Unplayable</span>
      </div>
    );
  }
  return (
    <div
      className={`relative w-full overflow-hidden rounded-md border border-[#5c4632] text-[#2a2118] shadow-[0_6px_12px_rgba(0,0,0,0.28)] ${
        fan ? "aspect-[3/5]" : "aspect-[3/2]"
      } ${selected ? "ring-2 ring-primary" : ""} ${assigned ? "brightness-90" : ""}`}
      style={{
        background: assigned
          ? "radial-gradient(circle at 18% 30%, rgba(90,60,30,0.28), transparent 36%), linear-gradient(165deg, #c4ae88 0%, #a89068 70%)"
          : "radial-gradient(circle at 12% 20%, rgba(140,80,30,0.2), transparent 34%), radial-gradient(circle at 88% 80%, rgba(110,60,24,0.16), transparent 32%), linear-gradient(160deg, #f6e7c8 0%, #e4cfa2 55%, #d4b888 100%)",
      }}
    >
      <div className="pointer-events-none absolute inset-1 rounded-[4px] border border-[#8a6844]/80" />
      {fan ? (
        <div className="absolute inset-x-1 top-[14%] flex flex-col items-center text-center [overflow-wrap:anywhere]">
          <p className="font-display text-[10px] leading-none">
            {kind === "fear" ? MARK.fear : `${MARK[kind]} · Lv ${level}`}
          </p>
          {isSupportCard(kind) && <span aria-hidden className="mt-1 text-base leading-none">{SUPPORT_CARDS[kind].icon}</span>}
          {kind === "bodyguard" && <GuardMark className="mt-1 h-5 w-5 drop-shadow-[0_0_3px_#357fbb]" />}
          <p className="mt-1.5 font-display text-[11px] leading-tight [overflow-wrap:anywhere]">{name}</p>
          <p className="mt-1 text-[9px] leading-tight text-[#1e4f86]">{kind === "fear" ? "Face your fear." : mana != null ? `Mana ${mana}` : "No mana"}</p>
          {only ? <p className="mt-1 text-[8px] leading-tight text-[#6a3b24] [overflow-wrap:anywhere]">{only}</p> : null}
        </div>
      ) : (
        <>
          <div className="absolute left-2 top-1 font-display text-[10px] leading-none">{MARK[kind]}</div>
          {kind !== "fear" ? <div className="absolute right-2 top-1 font-display text-[10px] leading-none">Lv {level}</div> : null}
          <div className="absolute inset-x-2 top-[28%] flex flex-col items-center text-center">
            <p className="font-display text-xs leading-tight sm:text-sm">{name}</p>
            <p className="mt-1 text-[10px] leading-tight text-[#1e4f86]">
              {kind === "fear" ? "Face your fear." : mana != null ? `Mana ${mana}` : "No mana"}
              {only ? <span className="text-[#6a3b24]"> · {only}</span> : null}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
