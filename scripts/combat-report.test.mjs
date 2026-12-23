import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { COLOSSUS, makeEliteBoss } = await vite.ssrLoadModule("/src/game/eliteBoss.ts");
const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");
const { allyFromFighter, suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
const { beginReportBattle, createCombatReport, endReportEncounter, foldCombatReport, readCombatReport, reportTransition } = await vite.ssrLoadModule("/src/game/combatReport.ts");
const { reconciliation, reportText } = await vite.ssrLoadModule("/src/game/combatReportText.ts");
const { normalizeProfile } = await vite.ssrLoadModule("/src/game/save.ts");

const card = (kind, no) => ({ kind, rank:1, no, uid: kind });
const company = () => ["warrior","necromancer","cleric","wizard"].map((classId, index) =>
  ({ classId, id:classId, name: classId, hp: 400, mana: 900, slot:index+1, points:suggestedAllocation(classId), level:2 }));
const setup = (mode = "Elite Boss") => {
  const fighters = company();
  const allies = fighters.map((fighter) => ({
    ...allyFromFighter(fighter), hp: 500, maxHp: 1000, mana: 900, maxMana: 1000, alive: true, recovery: 10,
  }));
  const boss = makeEliteBoss(COLOSSUS.id);
  const enemy = mode === "Elite Boss" ? boss : { ...boss, id: "ward", name: "Ward", eliteBossId: undefined, ai: "guard", melee: 126, hp: 10000 };
  const battle = { allies, enemies:[enemy], round:1, eliteBossId:enemy.eliteBossId };
  return { fighters, battle };
};
const resolveRound = (battle, actions = [], gifts = {}, options = {}) => simulateRound(
  battle.allies, battle.enemies, actions.map(([fighterId, kind], index) => ({ fighterId, card:card(kind,index+1) })),
  options.wards ?? {}, {}, 1, battle.round, 0, options.potions ?? {}, gifts, 1, 1, undefined, options.ascension,
);
const open = (battle, fighters, mode = "Elite Boss") => beginReportBattle(createCombatReport("Combat report", mode),
  battle, fighters, [card("mend",1),card("give-blood",2)], "Room 1");
const reconcile = (report) => {
  for (const fighter of Object.values(report.fighters)) {
    assert.equal(reconciliation(fighter, "hp").difference, 0, fighter.name + " HP");
    assert.equal(reconciliation(fighter, "mana").difference, 0, fighter.name + " MP");
    assert.ok(Math.abs(fighter.start.barrier + (fighter.metrics.received ?? 0)
      - (fighter.metrics.absorbed ?? 0) - (fighter.metrics.unused ?? 0) - fighter.end.barrier) < 1e-6, fighter.name + " barrier");
  }
};

test("resolved health, mana and barriers reconcile through direct and recurring combat", (t) => {
  t.mock.method(Math,"random",()=>.99);
  const { battle, fighters } = setup();
  battle.allies[1].mana = 500;
  let report = open(battle, fighters);
  const actions = [["warrior","block"],["necromancer","give-blood"],["cleric","mend"],["wizard","old-toby"]];
  const sim = resolveRound(battle,actions,{ necromancer:"cleric", cleric:"warrior", wizard:"necromancer" });
  report = foldCombatReport(report,battle,sim);
  reconcile(report);
  assert.equal(report.fighters.necromancer.metrics.blood,100);
  assert.equal(report.fighters.necromancer.cards["give-blood · rank 1"].healed,200);
  assert.ok(report.fighters.warrior.metrics.passiveHpPotential);
  assert.ok(report.fighters.warrior.metrics.received);
  assert.ok(report.fighters.cleric.metrics.rolls);
  assert.equal(foldCombatReport(report,battle,sim),report);
  const nextBattle = { ...battle, round:2, allies:sim.allies, enemies:sim.enemies };
  const next = foldCombatReport(report,nextBattle,resolveRound(nextBattle));
  reconcile(next);
  assert.ok(next.fighters.necromancer.metrics.recurringMpPotential);
  assert.equal(next.fighters.wizard.cards["old-toby · rank 1"].uses,1);
  assert.ok(next.fighters.wizard.cards["old-toby · rank 1"].restoredRecurring > 0);
  assert.ok(next.fighters.warrior.metrics.recurringHpPotential);
  assert.ok(reportText(next).includes("Mana") || reportText(next).includes("MP reconciliation"));
});

test("phase damage is divided across thresholds and Earthshatter counts as one action", (t) => {
  t.mock.method(Math, "random", () => .99);
  const { battle, fighters } = setup();
  battle.round = 5;
  battle.allies[3].cast = 6900;
  const sim = resolveRound(battle, [["wizard","ranged"]]);
  const report = foldCombatReport(open(battle, fighters), battle, sim);
  reconcile(report);
  assert.equal(report.phases["The Awakening"].metrics.damage,2500);
  assert.equal(report.phases["Fractured Stone"].metrics.damage,2500);
  assert.equal(report.phases["Ancient Fury"].metrics.damage,1900);
  assert.equal(report.phases["Ancient Fury"].metrics.enemyActions,1);
  assert.equal(report.foes["The Ancient Colossus · Earthshatter"].uses,1);
  assert.equal(report.foes["The Ancient Colossus · Earthshatter"].damage,720);
});

test("capped passive recovery, Ascension Attrition, and actual rest/tonic changes", () => {
  const { battle, fighters } = setup("Ascension");
  for (const unit of battle.allies) { unit.hp=unit.maxHp; unit.mana=unit.maxMana; }
  let report = foldCombatReport(open(battle,fighters,"Ascension"),battle,resolveRound(battle,[],{},{ascension:8}));
  assert.equal(report.fighters.warrior.metrics.passiveMpPotential ?? 0,0);
  assert.equal(report.fighters.warrior.metrics.passiveHpPotential ?? 0,0);
  reconcile(report);
  const full = foldCombatReport(open(battle,fighters,"Standard"),battle,resolveRound(battle));
  assert.ok(full.fighters.cleric.metrics.passiveMpPotential > 0);
  assert.equal(full.fighters.cleric.metrics.passiveMp ?? 0,0);
  assert.ok(full.fighters.cleric.metrics.passiveHpPotential > 0);
  const exact = fighters.map((fighter,index)=> ({...fighter,hp:battle.allies[index].hp,mana:battle.allies[index].mana}));
  report = reportTransition(report,exact,"adjustment");
  report = reportTransition(report,exact.map((fighter,index)=>index ? fighter : {...fighter,hp:fighter.hp+20,mana:fighter.mana+10}),"rest");
  assert.equal(report.fighters.warrior.metrics.restHp,20);
  reconcile(report);
});

test("round-trip reports preserve both history slots and old profiles remain valid", () => {
  const { battle, fighters } = setup();
  const report = endReportEncounter(foldCombatReport(open(battle,fighters),battle,resolveRound(battle)),"abandoned");
  const raw = { id:"report-test",name:"Reports",fighters,setup:"ready" };
  assert.equal(normalizeProfile(raw,"computer").lastEliteReport,undefined);
  const saved = JSON.parse(JSON.stringify({ ...raw, lastEliteReport: report, lastExpeditionReport: { ...report, mode:"Standard", outcome:"victory" } }));
  const profile = normalizeProfile(saved,"computer");
  assert.deepEqual(readCombatReport(profile.lastEliteReport),JSON.parse(JSON.stringify(report)));
  assert.equal(profile.lastExpeditionReport.outcome,"victory");
  assert.match(reportText(profile.lastEliteReport),/abandoned/);
});

test("long encounters and repeated room starts retain bounded progression", () => {
  const { battle, fighters } = setup();
  for (const unit of battle.allies) { unit.hp=100000; unit.maxHp=100000; }
  let report = open(battle,fighters);
  for (let round=1;round<=250;round++) {
    battle.round=round;
    const sim=resolveRound(battle);
    report=foldCombatReport(report,battle,sim);
    battle.allies=sim.allies;
    battle.enemies=sim.enemies;
    if (round===100 || round===250) console.log(`${round} rounds: ${Buffer.byteLength(JSON.stringify(report))} report bytes`);
  }
  reconcile(report);
  assert.equal(report.rounds,250);
  assert.equal(report.foes["The Ancient Colossus · Earthshatter"].uses,50);
  assert.ok(report.series.length <= 256);
  const normal=setup("Standard");
  let expedition=createCombatReport("Ten rooms","Standard");
  for(let i=1;i<=10;i++) {
    expedition = beginReportBattle(expedition,normal.battle,normal.fighters,[],`Room ${i}`);
    expedition = endReportEncounter(foldCombatReport(expedition,normal.battle,resolveRound(normal.battle)));
  }
  assert.equal(expedition.rooms.length,10);
  console.log(`Ten-room report: ${Buffer.byteLength(JSON.stringify(expedition))} bytes; combined reports: ${Buffer.byteLength(JSON.stringify({ eliteBattle:{combatReport:report}, lastEliteReport:report,lastExpeditionReport:expedition }))} bytes`);
});

test("independent exceptional Scorching Wave rolls attribute actual added damage after overkill", (t) => {
  const { battle, fighters } = setup("Standard");
  const wizard = battle.allies[3];
  wizard.dexterity = 500;
  wizard.cast = 400;
  const enemy = battle.enemies[0];
  battle.enemies = [
    {...enemy, slot:1, id:"first", hp:470, maxHp:470},
    {...enemy, slot:2, id:"second"},
    {...enemy, slot:3, id:"third"},
  ];
  const rng = [.1,.36,.416,.99,.99,.99,.99];
  t.mock.method(Math,"random",()=>rng.shift() ?? .99);
  const sim=resolveRound(battle,[["wizard","scorching-wave"]]);
  const report=foldCombatReport(open(battle,fighters,"Standard"),battle,sim);
  const m=report.fighters.wizard.metrics;
  assert.equal(m.rolls,3);
  assert.equal(m.bonus,1);
  assert.equal(m.critical,1);
  assert.equal(m.legendary,1);
  assert.equal(m.exceptionalDamage,930);
  assert.ok(report.fighters.wizard.cards["scorching-wave · rank 1"].overkill > 0);
  reconcile(report);
});

test("resurrection, caps, mana juice and recurring Ranger restoration use actual pool deltas", (t) => {
  t.mock.method(Math,"random",()=>.99);
  const { battle, fighters } = setup("Standard");
  const [warrior,ranger,cleric,wizard] = battle.allies;
  ranger.classId="ranger";
  ranger.mana=150;
  warrior.hp=0;
  warrior.alive=false;
  cleric.backpack=["mana-juice",null];
  cleric.mana=700;
  wizard.hp=999;
  const first=resolveRound(battle,[[ranger.id,"piercing-wind"],["cleric","resurrect"]],{}, {potions:{cleric:{slot:0}}});
  let report=foldCombatReport(open(battle,fighters,"Standard"),battle,first);
  reconcile(report);
  assert.equal(report.fighters.warrior.metrics.resurrections,1);
  assert.equal(report.fighters.warrior.metrics.revivedHp,500);
  assert.ok(report.fighters.cleric.metrics.consumableMp > 0);
  assert.equal(report.fighters.cleric.metrics.consumables,1);
  const next={...battle,round:2,allies:first.allies,enemies:first.enemies};
  const second=resolveRound(next,[["cleric","mend"]],{cleric:"wizard"});
  report=foldCombatReport(report,next,second);
  reconcile(report);
  assert.ok(report.fighters[ranger.id].cards["piercing-wind · rank 1"].restoredRecurring > 0);
  const mend=report.fighters.cleric.cards["mend · rank 1"];
  assert.ok(mend.healedPotential > (mend.healed ?? 0));
});
