import { OATH } from "@/game/eternalOath";
import { useState, type ReactNode } from "react";
import { CLASSES } from "@/game/data";
import { REPORT_PHASES, type CombatReport, type FighterReport, type ReportSegment } from "@/game/combatReport";
import { cardName, formatStat, hpGains, hpLosses, LABELS, metrics, mpGains, mpLosses, ratio, reconciliation, reportText, sum } from "@/game/combatReportText";
import { GhostButton } from "./ui";

const value = (row: Record<string, number>, key: string) => row[key] ?? 0;
const n = formatStat;
const percentage = (value?: number) => value === undefined ? "—" : `${n(value)}%`;
const label = (key: string) => LABELS[key] ?? key;
const pairs = (row: Record<string, number>, keys: string[]) => keys.map((key): [string, ReactNode] => [label(key), n(value(row, key))]);

export function ReportSection({ title, children }: { title: string; children: ReactNode }) {
  return <details className="min-w-0 rounded-lg border border-border bg-surface">
    <summary className="cursor-pointer px-3 py-3 font-display text-base text-primary">{title}</summary>
    <div className="min-w-0 px-3 pb-4">{children}</div>
  </details>;
}

function Grid({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm">
    {rows.map(([label, content]) => <div key={label} className="contents">
      <dt className="break-words text-muted">{label}</dt><dd className="text-right tabular-nums">{content}</dd>
    </div>)}
  </dl>;
}

function FighterPicker({ fighters, render }: { fighters: FighterReport[]; render: (fighter: FighterReport) => ReactNode }) {
  const [selected, setSelected] = useState(0);
  const fighter = fighters[selected] ?? fighters[0];
  if (!fighter) return <p className="text-sm text-muted">Statistics appear after combat begins.</p>;
  return <>
    <label className="mb-3 grid gap-1 text-sm">Fighter
      <select className="min-h-10 w-full rounded border border-border bg-bg px-2" value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
        {fighters.map((unit, index) => <option key={index} value={index}>{unit.name} · {CLASSES[unit.classId]?.name}</option>)}
      </select>
    </label>
    {render(fighter)}
  </>;
}

function Reconciliation({ fighter, pool }: { fighter: FighterReport; pool: "hp" | "mana" }) {
  const row = reconciliation(fighter, pool);
  return <details className="mt-3 border-t border-border pt-2">
    <summary className="cursor-pointer text-primary">{pool === "hp" ? "Health" : "Mana"} Reconciliation</summary>
    <Grid rows={[
      ["Starting pool", n(row.start)], ["Actual gains", n(row.gains)], ["Actual losses", n(row.losses)],
      ["State adjustments", n(row.adjustment)], ["Ending pool", n(row.end)],
      ["Unclassified difference", n(row.difference)],
    ]} />
    {row.difference !== 0 && <p className="text-xs text-muted">This movement is present in the resolved snapshots and has no verified category.</p>}
  </details>;
}

function HeroTable({ fighters }: { fighters: FighterReport[] }) {
  const rows = [...new Set(fighters.flatMap((fighter) => Object.keys(fighter.cards).map((key) => key.split(" · ")[0])))];
  if (!rows.length) return null;
  const cell = (row: Record<string, number>) => (
    <span className="block min-w-24 text-xs leading-relaxed">
      <strong>{n(value(row, "uses"))} uses</strong><br />
      {n(value(row, "damage"))} DMG · {n(value(row, "healed"))} HP<br />
      {n(value(row, "barrier"))} ward · {n(value(row, "restored"))} MP
    </span>
  );
  return <div tabIndex={0} role="region" aria-label="Hero performance table" className="mb-3 max-h-80 max-w-full overflow-auto rounded border border-border">
    <table className="w-full min-w-max border-separate border-spacing-0 text-left text-sm">
      <thead><tr>
        <th scope="col" className="sticky left-0 top-0 z-30 bg-surface-2 p-2">Card</th>
        {fighters.map((fighter, i) => <th scope="col" key={i} className="sticky top-0 z-20 bg-surface-2 p-2">{fighter.name}<span className="block text-xs text-muted">{CLASSES[fighter.classId]?.name}</span></th>)}
        <th scope="col" className="sticky top-0 z-20 bg-surface-2 p-2">Total</th>
      </tr></thead>
      <tbody>{rows.map((kind) => {
        const total: Record<string, number> = {};
        const cells = fighters.map((fighter) => {
          const combined: Record<string, number> = {};
          for (const [key, row] of Object.entries(fighter.cards)) {
            if (key.split(" · ")[0] !== kind) continue;
            for (const [label, count] of Object.entries(row)) {
              combined[label] = value(combined, label) + count;
              total[label] = value(total, label) + count;
            }
          }
          return combined;
        });
        return <tr key={kind}>
          <th scope="row" className="sticky left-0 z-10 max-w-28 whitespace-normal border-t border-border bg-surface p-2">{cardName(kind)}</th>
          {cells.map((row, i) => <td className="border-t border-border p-2" key={i}>{cell(row)}</td>)}
          <td className="border-t border-border p-2">{cell(total)}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function CardDetails({ fighter }: { fighter: FighterReport }) {
  const cards = Object.entries(fighter.cards);
  if (!cards.length) return <p className="text-sm text-muted">No card details recorded.</p>;
  const grouped = new Map<string, Record<string, number>>();
  for (const [key, row] of cards) {
    const kind = key.split(" · ")[0];
    const total = grouped.get(kind) ?? {};
    for (const [stat, amount] of Object.entries(row)) total[stat] = value(total, stat) + amount;
    grouped.set(kind, total);
  }
  return <ul className="space-y-2">{[...grouped].map(([kind, m]) => <li key={kind}>
    <details className="rounded border border-border px-2 py-1.5">
      <summary className="cursor-pointer text-sm">{cardName(kind)} · {n(value(m, "uses"))} uses</summary>
      <Grid rows={[
        ...pairs(m, ["spent", "damage", "healed", "healedRecurring", "restored", "restoredRecurring", "barrier", "absorbed", "unused", "blood", "bonus", "critical", "legendary"]),
        ["Initial healing", n(value(m, "healed") - value(m, "healedRecurring"))],
        ["Overhealing", n(Math.max(0, value(m, "healedPotential") - value(m, "healed")))],
        ["Wasted MP restoration", n(Math.max(0, value(m, "restoredPotential") - value(m, "restored")))],
        ...(kind === "give-blood" ? [["Net company HP", n(value(m, "healed") - value(m, "blood"))] as [string, ReactNode]] : []),
        ["Damage per use", ratio(value(m, "damage"), value(m, "uses"))],
        ["Damage per MP", ratio(value(m, "damage"), value(m, "spent"))],
        ["Healing per use", ratio(value(m, "healed"), value(m, "uses"))],
        ["Healing per MP", ratio(value(m, "healed"), value(m, "spent"))],
        ["Barrier generated per use", ratio(value(m, "barrier"), value(m, "uses"))],
        ["Barrier absorbed per use", ratio(value(m, "absorbed"), value(m, "uses"))],
        ["Barrier utilization", ratio(value(m, "absorbed"), value(m, "barrier"), true)],
      ]} />
      <p className="mt-2 text-xs text-muted">Effective ranks</p>
      {cards.filter(([key]) => key.split(" · ")[0] === kind).map(([key, row]) => <p key={key} className="text-xs">{key.split(" · ")[1]} · {n(value(row, "uses"))} uses · {n(value(row, "damage"))} damage · {n(value(row, "healed"))} healing</p>)}
    </details>
  </li>)}</ul>;
}

function Progression({ report }: { report: CombatReport }) {
  const segment = (entry: ReportSegment) => <details key={entry.name + entry.start} className="rounded border border-border p-2">
    <summary className="cursor-pointer text-sm">{entry.name} · {entry.end >= entry.start ? `rounds ${entry.start}–${entry.end}` : "Preparing"}</summary>
    <Grid rows={[
      ["Opening → ending HP", `${n(entry.opening[0])} → ${n(entry.closing[0])}`],
      ["Opening → ending MP", `${n(entry.opening[2])} → ${n(entry.closing[2])}`],
      ...pairs(entry.metrics, ["enemyActions", "damage", "enemyHp", "directHp", "recurringHp", "passiveHp", "spent", "directMp", "recurringMp", "passiveMp", "generated", "absorbed", "defeats"]),
    ]} />
  </details>;
  const maxRound = report.series.at(-1)?.[0] || 1;
  const line = (numerator: number, denominator: number) => report.series.filter((point) => point[denominator] > 0)
    .map((point) => `${(point[0] / maxRound * 300).toFixed(2)},${(100 - 100 * point[numerator] / point[denominator]).toFixed(2)}`).join(" ");
  return <div className="space-y-2">
    {report.series.length > 1 && <figure>
      <svg viewBox="-2 -3 304 106" className="h-24 w-full rounded border border-border bg-bg" role="img" aria-label="End-of-round percentage of company HP, company MP, and boss HP">
        <path d="M0 25h300M0 50h300M0 75h300" stroke="#5f5035" strokeWidth=".5" />
        {([[1, 2, "#6adc97"], [3, 4, "#7bb9ff"], [5, 6, "#e4ac60"]] as const).map(([a,b,color]) =>
          <polyline key={a} points={line(a,b)} stroke={color} fill="none" strokeWidth="1.8" />)}
      </svg>
      <figcaption className="text-xs"><span className="text-emerald-300">Company HP</span> · <span className="text-blue-300">Company MP</span> · <span className="text-primary">Boss HP</span> · opening to round {maxRound}</figcaption>
    </figure>}
    {report.oathScheduledRound && <p className="text-sm text-muted">Invocation scheduled for the end of round {report.oathScheduledRound} if both enemies survive.</p>}
    {report.name === OATH.name && <p className="text-sm text-sky-200">{report.oathInvocation
      ? `Eternal Oath invoked in round ${report.oathInvocation.round} (${report.oathInvocation.trigger}) · Lich ${report.oathInvocation.lichHp} HP · Champion ${report.oathInvocation.championHp} HP`
      : report.foes[OATH.lich.name]?.deathRound ? "The Lich fell before invocation." : "The Eternal Oath has not been invoked."}</p>}
    {report.oathFirstDefeat && <p className="text-sm text-muted">First defeat · {report.oathFirstDefeat.enemies.join(" and ")} · Round {report.oathFirstDefeat.round}</p>}
    {report.mode === "Elite Boss"
      ? <><p className="text-xs text-muted">Phase round ranges can overlap when a threshold is crossed mid-round.</p>
        {(report.name === OATH.name ? REPORT_PHASES.filter(phase => report.phases[phase]) : REPORT_PHASES.slice(0, 4)).map((phase) => report.phases[phase] ? segment(report.phases[phase]) : <p key={phase} className="text-sm text-muted">{phase} · Unreached during tracking</p>)}</>
      : report.rooms.map(segment)}
  </div>;
}

export function CombatReportPanel({ report, heroTable, enemyTable }: { report: CombatReport; heroTable: ReactNode; enemyTable: ReactNode }) {
  const [copyStatus, setCopyStatus] = useState("");
  const [fallback, setFallback] = useState("");
  const fighters = Object.values(report.fighters);
  const m = metrics(report);
  const enemyActions = Object.entries(report.foes).reduce((total, [key, row]) => total + (key === "company" ? 0 : value(row, "uses")), 0);
  const copy = async () => {
    const text = reportText(report);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Combat report copied.");
    } catch {
      setFallback(text);
      setCopyStatus("Select the report text below to copy it.");
    }
  };
  return <div className="mt-3 grid min-w-0 gap-2">
    <section className="rounded-xl border border-primary/30 bg-surface p-3">
      <h2 className="font-display text-xl">Company Summary</h2>
      <p className="mb-2 text-sm text-primary">{report.name} · {report.mode}{report.ascension ? ` ${report.ascension}` : ""} · <span className="capitalize">{report.outcome}</span></p>
      {report.partial && <p className="mb-2 text-sm text-muted">Advanced measurements start partway through this report. Earlier combat remains in the legacy tables where available.</p>}
      <Grid rows={[
        ["Combat encounters / rounds", `${n(report.encounters)} / ${n(report.rounds)}`], ["Enemy ability activations", n(enemyActions)],
        ...pairs(m, ["plays", "damage", "enemyHp", "healed", "passiveHp", "generated", "absorbed", "cardMp"]),
        ["Actual MP restored", n(sum(m, mpGains))], ...pairs(m, ["defeats", "resurrections", "consumables", "tonicsUsed"]),
      ]} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <GhostButton type="button" onClick={() => void copy()}>Copy Combat Report</GhostButton>
        <span role="status" className="text-sm text-muted">{copyStatus}</span>
      </div>
      {fallback && <textarea readOnly aria-label="Combat report text" className="mt-2 h-36 w-full rounded border border-border bg-bg p-2 text-xs" value={fallback} onFocus={(event) => event.currentTarget.select()} />}
      <dl className="mt-2 space-y-1 text-xs">{(["damage", "healed", "generated", "absorbed", "largestHit", "largestHeal", "legendary"] as const).flatMap((key) => {
        const best = Math.max(0, ...fighters.map((fighter) => value(fighter.metrics, key)));
        return best > 0 ? [<div key={key}><dt className="inline text-primary">{label(key)} leader · </dt><dd className="inline">{fighters.filter((fighter) => value(fighter.metrics, key) === best).map((fighter) => `${fighter.name} (${CLASSES[fighter.classId]?.name})`).join(", ")} · {n(best)}</dd></div>] : [];
      })}</dl>
    </section>
    <ReportSection title="Hero Card Performance">
      {heroTable}
      <HeroTable fighters={fighters} />
      <FighterPicker fighters={fighters} render={(fighter) => <CardDetails fighter={fighter} />} />
    </ReportSection>
    <ReportSection title="Enemy Ability Performance">
      {enemyTable}
      <ul className="mt-3 space-y-2">{Object.entries(report.foes).filter(([key]) => key !== "company").map(([name, row]) => <li key={name}>
        <details className="rounded border border-border p-2">
          <summary className="cursor-pointer text-sm">{name} · {n(value(row, "uses"))} uses</summary>
          <Grid rows={[
            ...pairs(row, ["damage", "largestHit"]),
            ["Attempted before defenses and debuffs", n(sum(row, ["potential", "debuff"]))],
            ...pairs(row, ["armor", "absorbed", "debuff", "overkill", "hits", "blocked", "avoided"]),
            ["Average HP damage per activation", ratio(value(row, "damage"), value(row, "uses"))],
            ["Average HP damage per resolved target", ratio(value(row, "damage"), sum(row, ["hits", "blocked"]))],
          ]} />
        </details>
      </li>)}</ul>
    </ReportSection>
    <ReportSection title="Health and Survivability"><FighterPicker fighters={fighters} render={(fighter) => {
      const m = fighter.metrics;
      return <><Grid rows={[
        ["Starting HP / maximum", `${n(fighter.start.hp)} / ${n(fighter.start.maxHp)}`],
        ["Ending HP / maximum", `${n(fighter.end.hp)} / ${n(fighter.end.maxHp)}`],
        ...pairs(m, [...hpLosses, ...hpGains, "defeats", "resurrections"]),
        ["Lowest HP", n(m.lowestHp)], ["Lowest living HP", m.lowestLivingHp === undefined ? "—" : `${n(m.lowestLivingHp)} · ${percentage(m.lowestLivingHpPct)}`],
        ["Passive potential / wasted", `${n(value(m, "passiveHpPotential"))} / ${n(value(m, "passiveHpPotential") - value(m, "passiveHp"))}`],
        ["Active overhealing", n(Math.max(0, sum(m, ["directHpPotential", "recurringHpPotential"]) - sum(m, ["directHp", "recurringHp"])))],
        ["Total HP recovery lost to caps", n(Math.max(0, sum(m, hpGains.map((key) => `${key}Potential`)) - sum(m, hpGains)))],
      ]} /><Reconciliation fighter={fighter} pool="hp" /></>;
    }} /></ReportSection>
    <ReportSection title="Mana Management"><FighterPicker fighters={fighters} render={(fighter) => {
      const m = fighter.metrics;
      return <><Grid rows={[
        ["Starting MP / maximum", fighter.start.maxMana ? `${n(fighter.start.mana)} / ${n(fighter.start.maxMana)}` : "—"],
        ["Ending MP / maximum", fighter.end.maxMana ? `${n(fighter.end.mana)} / ${n(fighter.end.maxMana)}` : "—"],
        ...pairs(m, [...mpLosses, ...mpGains, "zeroManaRounds", "paidPlays", "freePlays"]),
        ["Lowest MP / percentage", fighter.end.maxMana ? `${n(m.lowestMana)} / ${percentage(m.lowestManaPct)}` : "—"],
        ["Passive potential / wasted", `${n(value(m, "passiveMpPotential"))} / ${n(value(m, "passiveMpPotential") - value(m, "passiveMp"))}`],
        ["All recovery potential / wasted", `${n(sum(m, mpGains.map((key) => `${key}Potential`)))} / ${n(Math.max(0, sum(m, mpGains.map((key) => `${key}Potential`)) - sum(m, mpGains)))}`],
        ["Passive sustainability", ratio(value(m, "passiveMp"), value(m, "cardMp"), true)],
        ["Combat replacement", ratio(sum(m, mpGains.slice(0, 4)), value(m, "cardMp"), true)],
        ["Replacement including rest and tonics", ratio(sum(m, mpGains), value(m, "cardMp"), true)],
      ]} /><Reconciliation fighter={fighter} pool="mana" /></>;
    }} /></ReportSection>
    <ReportSection title="Defense and Barrier Efficiency"><FighterPicker fighters={fighters} render={(fighter) => <Grid rows={[
      ["Opening barrier", n(fighter.start.barrier)],
      ...pairs(fighter.metrics, ["generated", "received", "absorbed", "unused", "barrierExpired", "barrierRemoved", "barrierLostOnDefeat", "armor", "avoided", "preventedByDebuff", "providedAbsorption", "providedUnused"]),
      ["Active barrier", n(fighter.end.barrier)],
      ["Utilization of protection received", ratio(value(fighter.metrics, "absorbed"), fighter.start.barrier + value(fighter.metrics, "received"), true)],
    ]} />} /><p className="mt-2 text-xs text-muted">Shared barrier consumption and expiration are attributed proportionally to the sources still in the pool.</p></ReportSection>
    {report.guardRecipients && <ReportSection title="Bodyguard protection"><FighterPicker fighters={fighters} render={fighter =>
      <Grid rows={pairs(fighter.metrics, ["guardApplications", "guardRounds", "guardDistinct", "guardIntercepts", "guardAttempted", "guardHpHit", "guardArmor", "guardBarrier", "guardReceived", "guardRedirectedAway", "guardIntended"])} />
    } /></ReportSection>}
    {fighters.some(fighter => Object.keys(fighter.metrics).some(key => /Stoneguard|Spirit Ward|Elixir/.test(key))) &&
      <ReportSection title="Sustained resistance">
        <FighterPicker fighters={fighters} render={fighter => <Grid rows={pairs(fighter.metrics,
          Object.keys(fighter.metrics).filter(key => /Stoneguard|Spirit Ward|Elixir|Combined support resistance|incoming attempted/.test(key)))} />} />
        <p className="mt-2 text-xs text-muted">Prevention is attributed to the matching ward first, then to the elixir on the remaining damage.</p>
      </ReportSection>}
    <ReportSection title="Offensive and Healing Efficiency">
      <Grid rows={[["Available action slots", n(report.foes.company?.actionSlots)], ["Unused action slots", n(report.foes.company?.unusedSlots)]]} />
      <FighterPicker fighters={fighters} render={(fighter) => {
        const m = fighter.metrics;
        const cards = Object.entries(fighter.cards);
        const paidDamage = cards.filter(([, row]) => value(row, "spent") > 0 && value(row, "damage") > 0);
        const total = (entries: typeof cards, key: string) => entries.reduce((sum, [, row]) => sum + value(row, key), 0);
        const paidHealing = cards.filter(([, row]) => value(row, "spent") > 0 && value(row, "healed") > 0);
        return <Grid rows={[
          ...pairs(m, ["offensiveUses", "healingUses", "defensiveUses", "utilityUses", "availableActions", "unusedActions"]),
          ["Damage per offensive card", ratio(value(m, "damage"), value(m, "offensiveUses"))],
          ["Healing per healing card", ratio(total(cards.filter(([, row]) => value(row, "healingUses") > 0), "healed"), value(m, "healingUses"))],
          ["Healing per MP on healing cards", ratio(total(paidHealing, "healed"), total(paidHealing, "spent"))],
          ["Barrier generated per defensive card", ratio(value(m, "generated"), value(m, "defensiveUses"))],
          ["Barrier absorbed per defensive card", ratio(value(m, "providedAbsorption"), value(m, "defensiveUses"))],
          ["Damage per total card", ratio(value(m, "damage"), value(m, "plays"))],
          ["Damage per combat round", ratio(value(m, "damage"), report.rounds)],
          ["Damage per MP on damaging cards", ratio(total(paidDamage, "damage"), total(paidDamage, "spent"))],
          ["Effective card healing", ratio(total(cards, "healed"), total(cards, "healedPotential"), true)],
          ["Effective card mana restoration", ratio(total(cards, "restored"), total(cards, "restoredPotential"), true)],
        ]} />;
      }} />
    </ReportSection>
    <ReportSection title="Dexterity and Exceptional Outcomes"><FighterPicker fighters={fighters} render={(fighter) => <Grid rows={[
      ...pairs(fighter.metrics, ["rolls", "normal", "bonus", "critical", "legendary", "exceptionalDamage", "exceptionalHealing"]),
      ["Actual exceptional rate", ratio(sum(fighter.metrics, ["bonus", "critical", "legendary"]), value(fighter.metrics, "rolls"), true)],
      ["Expected exceptional rate", ratio(value(fighter.metrics, "expected"), value(fighter.metrics, "rolls"), true)],
    ]} />} /></ReportSection>
    <ReportSection title="Combat Progression"><Progression report={report} /></ReportSection>
    <ReportSection title="Fighter Performance"><FighterPicker fighters={fighters} render={(fighter) => <><Grid rows={pairs(fighter.metrics, ["plays", "damage", "healed", "generated", "absorbed", "largestHit", "largestHeal"])} />
      <details className="mt-2"><summary className="cursor-pointer text-primary">Recorded configuration</summary>
        <pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(fighter.configuration, null, 2)}</pre>
      </details></>} /></ReportSection>
  </div>;
}
