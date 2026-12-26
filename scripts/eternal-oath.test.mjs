import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { OATH, makeOathEnemies, oathUnlocked, oathPhase, oathPower } = await vite.ssrLoadModule("/src/game/eternalOath.ts");
const { COLOSSUS, colossusUnlocked, readEliteBattle } = await vite.ssrLoadModule("/src/game/eliteBoss.ts");
const { allyFromFighter, suggestedAllocation, startingDeck } = await vite.ssrLoadModule("/src/game/data.ts");
const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");
const { beginReportBattle, createCombatReport, foldCombatReport } = await vite.ssrLoadModule("/src/game/combatReport.ts");
const { reconciliation, reportText } = await vite.ssrLoadModule("/src/game/combatReportText.ts");
const { normalizeProfile, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const roster = ["warrior", "rogue", "wizard", "necromancer"];
const company = () => roster.map((classId, i) => ({ id: classId, name: classId, classId, slot: i + 1, level: 3, hp: 300, unspent: 0, points: suggestedAllocation(classId) }));
const allies = () => company().map((fighter) => ({
  ...allyFromFighter(fighter), hp: 3000, maxHp: 3000, mana: 600, maxMana: 600, alive: true,
  recovery: 0, manaRegen: 0, armor: 0,
}));
const card = (kind) => ({ uid: kind, no: 1, kind, rank: 1 });
const run = (party, enemies, plays = [], aims = {}, round = 1) => simulateRound(
  party, enemies, plays.map(([fighterId, kind]) => ({ fighterId, card: card(kind) })), {}, aims, 1, round);
const hits = (result, ability) => result.events.filter(event => event.enemyResults?.[0].ability === ability);
const fallen = (unit) => ({ ...unit, hp: 0, alive: false });

test("Bandit Standard victory unlocks only this encounter and starts two fixed enemies", () => {
  const profile = normalizeProfile({ id: "x", name: "Party", fighters: company(), setup: "ready" }, "bandit");
  assert.equal(oathUnlocked(profile), false);
  const record = { faction: "bandit", kind: "boss", level: 10, outcome: "victory" };
  assert.equal(oathUnlocked({ ...profile, fightRecords: [{ ...record, mode: "ascension" }] }), false);
  const withHistory = { ...profile, fightRecords: [record] };
  assert.equal(oathUnlocked(withHistory), true);
  assert.equal(colossusUnlocked(withHistory), false);
  assert.deepEqual(makeOathEnemies().map(unit => [unit.slot, unit.hp, unit.mana, unit.armor, unit.recovery]), [[2, 14000, 0, 0, 0], [1, 6000, 0, 0, 0]]);
});

test("scheduled actions are independent and area attacks target distinct fighters", () => {
  let enemies = makeOathEnemies();
  let party = allies();
  const actions = [];
  for (let round = 1; round <= 5; round++) {
    const result = run(party, enemies, [], {}, round);
    const starts = result.events.filter(event => event.oathCue && event.updates.some(update => update.oathActions !== undefined) && event.kind === "info");
    actions.push(starts.map(event => event.oathCue));
    enemies = result.enemies;
    party = result.allies;
    if (round === 3) {
      const cleave = hits(result, "Cleave");
      assert.deepEqual(cleave.map(event => event.targetId), ["warrior", "rogue"]);
      assert.deepEqual(cleave.map(event => event.enemyResults[0].uses), [1, 0]);
      assert.ok(result.events.some(event => event.oathCue === "warning" && event.text.includes("Wave of Decay")));
      assert.equal(hits(result, "Unholy Restoration")[0].amount, 0);
    }
    if (round === 4) {
      const wave = hits(result, "Wave of Decay");
      assert.equal(new Set(wave.map(event => event.targetId)).size, 4);
      assert.ok(wave.slice(1).every(event => event.withPreviousHit));
      assert.ok(result.events.some(event => event.oathCue === "warning" && event.text.includes("Executioner")));
    }
  }
  assert.deepEqual(actions, [["graveblade", "bolt"], ["graveblade", "siphon"], ["cleave", "restoration"], ["graveblade", "decay"], ["execution", "bolt"]]);
  assert.deepEqual(enemies.map(unit => unit.oathActions), [5, 5]);
});

function guardedEnemies() {
  const [champion, lich] = makeOathEnemies();
  champion.oathInvoked = true;
  lich.guard = { duration: "encounter", protectorId: champion.id };
  return [champion, lich];
}

test("opening attacks hit the Lich, and all direct delivery redirects exactly once after invocation", () => {
  for (const [actor, kind] of [["warrior", "melee"], ["rogue", "backstab"], ["warrior", "grappling"], ["wizard", "ranged"], ["necromancer", "take-blood"]]) {
    for (const active of [false, true]) {
      const result = run(allies(), active ? guardedEnemies() : makeOathEnemies(), [[actor, kind]], kind === "melee" ? {} : { [actor]: "oath-lich" });
      const attack = result.events.filter(event => event.sourceId === actor && event.damageOutcome);
      assert.equal(attack.length, 1);
      assert.equal(attack[0].targetId, active ? "oath-champion" : "oath-lich");
      assert.equal(Boolean(attack[0].guardRedirect), active);
      assert.equal(result.enemies[active ? 1 : 0].hp, result.enemies[active ? 1 : 0].maxHp);
      if (kind === "backstab") assert.equal(result.allies[1].mana, 500);
      if (kind === "grappling") assert.equal(result.enemies[0].stunned, undefined);
    }
  }
  const area = run(allies(), guardedEnemies(), [["wizard", "scorching-wave"]]);
  assert.deepEqual(area.events.filter(event => event.sourceId === "wizard" && event.damageOutcome).map(event => event.targetId), ["oath-lich", "oath-champion"]);
  assert.ok(!area.events.some(event => event.guardRedirect));
  assert.ok(area.events.some(event => event.guardAreaDamage > 0));
});

test("round 10 invokes after ordinary actions, while crossing half HP never invokes early", () => {
  const opening = makeOathEnemies();
  assert.equal(oathPhase(opening), "The Unprotected Lich");
  assert.ok(!run(allies(), opening, [], {}, 9).events.some(event => event.oathInvocation));
  const scheduled = run(allies(), opening, [], {}, 10);
  const transition = scheduled.events.findIndex(event => event.oathInvocation);
  assert.equal(scheduled.events[transition].oathInvocation.trigger, "scheduled");
  assert.ok(scheduled.events.slice(0, transition).filter(event => event.enemyResults).length === 2);
  const another = run(allies(), scheduled.enemies, [["wizard", "ranged"]], { wizard: "oath-lich" }, 15);
  assert.ok(!another.events.some(event => event.oathInvocation));
  assert.equal(another.events.find(event => event.guardRedirect).targetId, "oath-champion");
  opening[1].hp = 3010;
  const threshold = run(allies(), opening, [["wizard", "scorching-wave"], ["necromancer", "take-blood"]], { necromancer: "oath-lich" });
  assert.ok(threshold.enemies[1].hp < 3000);
  assert.ok(!threshold.events.some(event => event.oathInvocation || event.guardRedirect));
  const wave = threshold.events.filter(event => event.sourceId === "wizard" && event.damageOutcome);
  assert.equal(wave.length, 2);
  assert.equal(wave[0].targetId, "oath-lich");
  const hpBeforeWave = opening[1].hp;
  assert.ok(wave[0].amount > wave[1].amount, `Lich opened at ${hpBeforeWave} HP`);
});

test("opening and guarded damage are reported separately in the reversed formation", () => {
  const initial = { eliteBossId: OATH.id, round: 10, enemies: makeOathEnemies(), allies: allies() };
  let report = beginReportBattle(createCombatReport(OATH.name, "Elite Boss"), initial, company(), startingDeck(), OATH.name);
  assert.equal(report.oathScheduledRound, 10);
  assert.deepEqual(report.enemyConfig[0].enemies.map(enemy => [enemy.slot, enemy.hp]), [[2, 14000], [1, 6000]]);
  const opening = run(initial.allies, initial.enemies, [["warrior", "melee"], ["wizard", "scorching-wave"]], {}, 10);
  report = foldCombatReport(report, initial, opening);
  assert.ok(report.foes[OATH.lich.name].directBeforeInvocation > 0);
  assert.ok(report.foes[OATH.lich.name].areaBeforeInvocation > report.foes[OATH.champion.name].areaBeforeInvocation);
  const guarded = { ...initial, round: 11, allies: opening.allies, enemies: opening.enemies };
  report = foldCombatReport(report, guarded, run(guarded.allies, guarded.enemies, [["wizard", "scorching-wave"]], {}, 11));
  assert.ok(report.foes[OATH.lich.name].areaAfterInvocation > 0);
  assert.match(reportText(report), /Direct HP damage before invocation/);
});

test("Siphon uses current maximum mana with nearest rounding; Restoration caps and never revives", () => {
  const enemies = makeOathEnemies();
  enemies[1].oathActions = 1;
  const party = allies().map((unit, i) => ({ ...unit, mana: [47, 517, 300, 0][i] }));
  const drained = run(party, enemies);
  const siphon = hits(drained, "Siphon Mana")[0];
  assert.equal(siphon.targetId, "rogue");
  assert.equal(siphon.oathMana.removed, 78);
  const zero = run(party.map(unit => ({ ...unit, maxMana: 0, mana: 0 })), enemies);
  assert.equal(hits(zero, "Shadow Bolt")[0].oathMana.fallback, true);
  enemies[0].hp -= 200;
  enemies[1].oathActions = 2;
  assert.equal(hits(run(allies(), enemies), "Unholy Restoration")[0].amount, 200);
  enemies[0] = fallen(enemies[0]);
  const survivor = run(allies(), enemies);
  assert.equal(oathPhase(survivor.enemies), "Unbound Sorcery");
  assert.equal(hits(survivor, "Shadow Bolt")[0].amount, 182);
  assert.equal(survivor.enemies[0].hp, 0);
});

test("single deaths transition once and dual death in one wave remains a single beat", () => {
  const enemies = guardedEnemies();
  enemies[0].hp = 1;
  const championFirst = run(allies(), enemies, [["warrior", "melee"], ["rogue", "backstab"]], { warrior: "oath-lich", rogue: "oath-lich" });
  assert.equal(championFirst.events.filter(event => event.guardRedirect).length, 1);
  assert.ok(championFirst.events.some(event => event.sourceId === "rogue" && event.targetId === "oath-lich" && event.damageOutcome));
  assert.equal(championFirst.events.filter(event => event.oathCue === "transition").length, 1);
  assert.equal(championFirst.enemies[0].oathActions, 0);
  assert.equal(hits(championFirst, "Shadow Bolt")[0].amount, 182);
  const other = makeOathEnemies();
  other[1].hp = 1;
  const lichFirst = run(allies(), other, [["wizard", "ranged"]], { wizard: "oath-lich" }, 10);
  assert.ok(!lichFirst.events.some(event => event.oathInvocation));
  const noChampion = makeOathEnemies();
  noChampion[0].hp = 1;
  const earlyChampion = run(allies(), noChampion, [["wizard", "ranged"]], { wizard: "oath-champion" }, 10);
  assert.equal(oathPhase(earlyChampion.enemies), "Unbound Sorcery");
  assert.ok(!earlyChampion.events.some(event => event.oathInvocation));
  assert.equal(oathPhase(lichFirst.enemies), "The Broken Oath");
  assert.equal(hits(lichFirst, "Graveblade")[0].amount, 293);
  assert.equal(oathPower("execution", lichFirst.enemies), 488);
  assert.equal(oathPower("cleave", lichFirst.enemies), 228);
  assert.ok(!run(lichFirst.allies, lichFirst.enemies).events.some(event => event.oathCue === "transition"));
  const both = run(allies(), makeOathEnemies().map(unit => ({ ...unit, hp: 1 })), [["wizard", "scorching-wave"]]);
  assert.ok(both.enemies.every(unit => !unit.alive));
  assert.ok(!both.events.some(event => event.oathCue === "transition" || event.enemyResults?.length));
});

test("elite reports reconcile enemy healing and fighter mana and export the interception", () => {
  const enemies = guardedEnemies(), party = allies();
  enemies[1].oathActions = 1;
  const battle = { eliteBossId: OATH.id, round: 1, enemies, allies: party };
  const report = beginReportBattle(createCombatReport(OATH.name, "Elite Boss"), battle, company(), startingDeck(), OATH.name);
  const sim = run(party, enemies, [["rogue", "backstab"]], { rogue: "oath-lich" });
  const first = foldCombatReport(report, battle, sim);
  const secondBattle = { ...battle, round: 2, allies: sim.allies, enemies: sim.enemies };
  const second = foldCombatReport(first, secondBattle, run(sim.allies, sim.enemies, [], {}, 2));
  const champion = second.foes["The Champion"];
  assert.equal(champion.startingHp - champion.damageReceived + champion.healingReceived, champion.endingHp);
  assert.equal(second.foes["The Lich · Siphon Mana"].manaRemoved, 90);
  assert.equal(Object.values(second.fighters).reduce((sum, fighter) => sum + (fighter.metrics.enemyMp ?? 0), 0), 90);
  for (const fighter of Object.values(second.fighters)) assert.equal(reconciliation(fighter, "mana").difference, 0);
  assert.equal(second.fighters.rogue.metrics.cardMp, 100);
  assert.match(reportText(second), /interceptions 1/);
  assert.ok(Object.keys(second.phases).includes("The Eternal Oath"));
});

test("checkpoints preserve both counters, all phases and one-time independent outcomes", () => {
  const old = globalThis.localStorage;
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, val) => storage.set(key, val) };
  const store = useGame.getState;
  try {
    const profile = normalizeProfile({ id: "oath", name: "Oath", setup: "ready", fighters: company(), deck: startingDeck(),
      ascension: { progress: { bandit: { standardCleared: true } } }, eliteRecords: { [COLOSSUS.id]: { attempts: 2, victories: 1 } },
    }, "bandit");
    useGame.setState({ profiles: [profile], activeId: profile.id, screen: "camp", task: "legends", battle: null });
    store().openElitePrep(OATH.id);
    store().startBattle(OATH.id);
    const opening = store().battle;
    assert.equal(opening.enemies.length, 2);
    for (const role of [null, "lich", "champion"]) {
      const enemies = opening.enemies.map((unit, i) => ({ ...(unit.oathRole === role ? fallen(unit) : unit), oathActions: i + 3 }));
      useGame.setState({ battle: { ...opening, enemies } });
      const encoded = serializeSave(store().profiles, profile.id, false, "bandit");
      assert.equal(store().importSave(encoded), null);
      store().openProfile(profile.id);
      assert.deepEqual(store().battle.enemies, enemies);
      assert.ok(readEliteBattle(store().battle));
    }
    const legacyEnemies = opening.enemies.map((unit) => ({
      ...unit, slot: unit.oathRole === "lich" ? 2 : 1,
      hp: unit.oathRole === "lich" ? 4321 : 8765,
      maxHp: unit.oathRole === "lich" ? 8000 : 12000,
    }));
    const echoes = opening.allies.map((unit, index) => index ? unit : {
      ...unit, mendEchoes: [{ targetId: unit.id, amount: 528, left: 2 }],
      tobyEchoes: [{ amount: 72, left: 2 }],
    });
    useGame.setState({ battle: { ...opening, enemies: legacyEnemies, allies: echoes } });
    assert.equal(store().importSave(serializeSave(store().profiles, profile.id, false, "bandit")), null);
    store().openProfile(profile.id);
    assert.deepEqual(store().battle.enemies, legacyEnemies);
    assert.deepEqual(store().battle.allies[0].mendEchoes, echoes[0].mendEchoes);
    assert.deepEqual(store().battle.allies[0].tobyEchoes, echoes[0].tobyEchoes);
    useGame.setState({ battle: { ...opening, enemies: opening.enemies.map(fallen), confirmEnd: true } });
    store().commit();
    store().skip();
    assert.equal(store().battle.outcome.kind, "victory");
    assert.equal(store().profiles[0].eliteRecords[OATH.id].victories, 1);
    assert.equal(store().battle.signatureReward, "bodyguard");
    assert.ok(!store().profiles[0].deck.some(card => card.kind === "bodyguard"));
    assert.equal(store().profiles[0].eliteRecords[COLOSSUS.id].victories, 1);
    store().skip();
    assert.equal(store().profiles[0].eliteRecords[OATH.id].victories, 1);
  } finally { globalThis.localStorage = old; }
});
