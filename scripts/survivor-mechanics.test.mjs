import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");
const { OATH, makeOathEnemies, oathDefense } = await vite.ssrLoadModule("/src/game/eternalOath.ts");
const { measurements } = await vite.ssrLoadModule("/src/game/combatMeasurements.ts");
const { damageAfterResistance, rangedDamageType } = await vite.ssrLoadModule("/src/game/damageTypes.ts");
const { allyFromFighter, makeEncounter, suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const party = () => ["warrior", "rogue", "wizard", "cleric"].map((classId, i) => ({
  ...allyFromFighter({ id: classId, name: classId, classId, slot: i + 1, level: 3, hp: 4000, points: suggestedAllocation(classId) }),
  hp: 4000, maxHp: 4000, mana: 600, maxMana: 600, dexterity: 36, armor: 0, barrier: 0, melee: 100, cast: 100, healPower: 200,
}));
const card = kind => ({ uid: kind, kind, no: 1, rank: 1 });
const run = (allies, enemies, round, plays = [], aims = {}, gifts = {}) =>
  simulateRound(allies, enemies, plays.map(([fighterId, kind]) => ({ fighterId, card: card(kind) })), {}, aims, 1, round, 0, {}, gifts);
const knockout = unit => { unit.hp = 0; unit.alive = false; };
const replay = value => JSON.parse(JSON.stringify(value));

test("manual assignments retain default targets and can be revised without spending resources", () => {
  const allies = party(), enemies = makeOathEnemies();
  useGame.setState({ battle: { phase: "assign", allies, enemies, round: 1, selectedUid: null, assignments: {}, hand: [card("ranged"), card("melee")] } });
  const store = () => useGame.getState();
  store().assignTo("wizard");
  assert.deepEqual(store().battle.assignments, {});
  store().selectCard("ranged");
  store().assignTo("wizard");
  assert.equal(store().battle.selectedUid, null);
  assert.deepEqual(store().battle.aims, {});
  store().setAim("wizard", "bogus");
  store().commit();
  assert.equal(store().battle.confirmEnd, true, "the standard resolve confirmation accepts automatic aim");
  assert.equal(store().battle.allies[2].mana, 600);
  store().setAim("wizard", "oath-lich");
  assert.equal(store().battle.aims.wizard, "oath-lich");
  store().setAim("wizard", "auto");
  assert.equal(store().battle.aims.wizard, undefined);
  store().clearAssign("wizard");
  store().selectCard("melee");
  store().assignTo("warrior");
  assert.equal(store().battle.assignments.warrior, "melee");
  assert.equal(store().battle.selectedUid, null);
  assert.equal(store().battle.hand.length, 2);
  store().selectCard("ranged");
  useGame.setState(state => ({ battle: { ...state.battle, allies: state.battle.allies.map(unit => unit.id === "wizard" ? { ...unit, mana: 1 } : unit) } }));
  store().assignTo("wizard");
  assert.match(store().notice, /Not enough mana/);
  assert.equal(store().battle.assignments.wizard, undefined);
});

test("original ally targeting defaults and overrides work without selecting another card", () => {
  for (const ascensionLevel of [undefined, 1]) {
    const allies = party(), enemies = makeOathEnemies();
    allies[1].hp = 1000;
    allies[3].hp = 3000;
    useGame.setState({ battle: { phase: "assign", allies, enemies, round: 1,
      ascensionLevel, selectedUid: null, assignments: {}, hand: ["block", "mend", "old-toby", "bodyguard"].map(card) } });
    const store = () => useGame.getState();
    store().selectCard("block");
    store().assignTo("cleric");
    assert.equal(store().battle.wards.cleric, "warrior");
    store().setWard("cleric", "wizard");
    assert.equal(store().battle.wards.cleric, "wizard");
    store().selectCard("mend");
    store().assignTo("cleric");
    assert.equal(store().battle.gifts.cleric, "rogue");
    store().setMend("cleric", "warrior");
    assert.equal(store().battle.gifts.cleric, "warrior");
    store().selectCard("old-toby");
    store().assignTo("wizard");
    assert.equal(store().battle.gifts.wizard, "wizard");
    store().setToby("wizard", "rogue");
    assert.equal(store().battle.gifts.wizard, "rogue");
    assert.equal(store().battle.selectedUid, null);
    store().selectCard("bodyguard");
    store().assignTo("warrior");
    store().commit();
    assert.match(store().notice, /valid Bodyguard recipient/);
    store().setGift("warrior", "rogue");
    assert.equal(store().battle.gifts.warrior, "rogue");
    assert.equal(store().battle.selectedUid, null);
  }
});

test("front melee and class-based ranged defaults work in the combat resolver", () => {
  const enemies = makeOathEnemies();
  const result = run(party(), enemies, 1, [["warrior", "melee"], ["rogue", "ranged"], ["wizard", "ranged"]]);
  const hit = fighterId => result.events.find(event => event.sourceId === fighterId && event.damageOutcome)?.targetId;
  assert.equal(hit("warrior"), "oath-lich");
  assert.equal(hit("rogue"), "oath-lich");
  assert.equal(hit("wizard"), "oath-champion");
});

test("Champion begins a fresh survivor rotation, keeps a marked fighter across a save, and Guard can intercept", () => {
  let allies = party();
  let enemies = makeOathEnemies();
  enemies[0].oathActions = 3;
  enemies[1].hp = 1;
  const first = run(allies, enemies, 4, [["wizard", "ranged"]], { wizard: "oath-lich" });
  assert.equal(first.enemies[0].oathSurvivorActions, 1);
  assert.equal(first.events.find(event => event.enemyResults?.some(row => row.ability === "Graveblade")).amount, 293);
  const second = run(first.allies, first.enemies, 5);
  const mark = second.events.find(event => event.oathMark).oathMark;
  assert.notEqual(mark.targetId, "warrior");
  ({ allies, enemies } = replay(second));
  const third = run(allies, enemies, 6, [["warrior", "bodyguard"]], {}, { warrior: mark.targetId });
  assert.ok(third.events.some(event => event.oathCue === "cleave"));
  const fourth = run(third.allies, third.enemies, 7);
  const strike = fourth.events.find(event => event.oathVengeance);
  assert.equal(strike.guardRedirect.potential, 390);
  assert.equal(strike.targetId, "warrior");
  assert.equal(fourth.enemies[0].oathMarkedId, null);
  const canceled = run(third.allies.map(unit => unit.id === mark.targetId ? { ...unit, hp: 0, alive: false } : unit), third.enemies, 7);
  assert.ok(canceled.events.some(event => event.oathVengeance?.canceled));
  assert.equal(canceled.events.find(event => event.oathVengeance).amount, undefined);
  const fifth = run(fourth.allies, fourth.enemies, 8);
  assert.ok(fifth.events.some(event => event.oathCue === "execution"));
});

test("Lich rotates defenses after three full rounds and resistance precedes armor and barriers", () => {
  let allies = party(), enemies = makeOathEnemies();
  enemies[0].hp = 1;
  enemies[1].oathActions = 2;
  let result = run(allies, enemies, 4, [["wizard", "ranged"]], { wizard: "oath-champion" });
  assert.equal(result.enemies[1].oathWardStart, 5);
  assert.equal(result.enemies[1].oathActions, 3);
  assert.ok(result.events.some(event => event.enemyResults?.some(row => row.ability === "Shadow Bolt")));
  ({ allies, enemies } = replay(result));
  for (let round = 5; round <= 11; round++) {
    const defense = oathDefense(enemies[1], round);
    assert.equal(defense.name, round < 8 || round === 11 ? "Arcane Ward" : "Spectral Form");
    assert.equal(defense.remaining, 3 - (round - 5) % 3);
    const actor = round < 8 || round === 11 ? "wizard" : "rogue";
    enemies[1].barrier = 10;
    enemies[1].armor = 8;
    result = run(allies, enemies, round, [[actor, "ranged"]], { [actor]: "oath-lich" });
    const hit = result.events.find(event => event.sourceId === actor && event.damageOutcome);
    const [damage] = measurements(hit.updates[0]).filter(entry => entry.key === "damage");
    assert.equal(damage.afterResistance, Math.round(damage.potential / 4));
    assert.equal(damage.resisted, damage.potential - damage.afterResistance);
    assert.equal(damage.barrier, 10);
    assert.equal(damage.armor, 8);
    assert.equal(result.enemies[1].oathActions, round - 1);
    ({ allies, enemies } = result);
  }
  assert.equal(damageAfterResistance(100, "arcane", { arcane: .75 }, { arcane: .5 }), 25);
  assert.equal(rangedDamageType("ranger", false), "physical");
  assert.equal(rangedDamageType("ranger", true), "arcane");
  assert.equal(rangedDamageType("wizard", false), "arcane");
});

test("lethal area damage is still attributed to the Lich's pre-hit Guard state", () => {
  const enemies = makeOathEnemies();
  enemies[0].oathInvoked = true;
  enemies[1].guard = { protectorId: enemies[0].id, duration: "encounter" };
  enemies[1].hp = 1;
  const resolved = run(party(), enemies, 11, [["wizard", "scorching-wave"]]);
  const lethal = resolved.events.find(event => event.targetId === "oath-lich" && event.damageOutcome);
  assert.equal(lethal.guardAreaDamage, 1);
  assert.equal(resolved.enemies[1].alive, false);
});

test("Guard uses the actual recipient's resistance and Take Blood heals only from resulting HP damage", () => {
  const enemies = makeOathEnemies();
  enemies[0].oathInvoked = true;
  enemies[0].resistances = { arcane: .75 };
  enemies[1].guard = { duration: "encounter", protectorId: enemies[0].id };
  const caster = { ...party()[2], id: "necromancer", classId: "necromancer", hp: 1000 };
  const resolved = run([caster], enemies, 11, [["necromancer", "take-blood"]], { necromancer: "oath-lich" });
  const strike = resolved.events.find(event => event.guardRedirect);
  const healed = resolved.events.find(event => event.kind === "heal" && event.sourceId === caster.id);
  assert.equal(strike.amount, Math.round(strike.guardRedirect.potential * .25));
  assert.equal(healed.amount, 2 * strike.amount);
  assert.equal(resolved.enemies[1].hp, OATH.lich.hp);
  assert.equal(strike.updates.flatMap(measurements).filter(entry => entry.key === "roll").length, 1);
});

test("defense reports attribute resisted damage without affecting HP or MP reconciliation", async () => {
  const { beginReportBattle, createCombatReport, foldCombatReport } = await vite.ssrLoadModule("/src/game/combatReport.ts");
  const { reconciliation, reportText } = await vite.ssrLoadModule("/src/game/combatReportText.ts");
  const enemies = makeOathEnemies(), allies = party();
  knockout(enemies[0]);
  const battle = { eliteBossId: OATH.id, round: 4, enemies, allies };
  const result = run(allies, enemies, 4, [["wizard", "ranged"]], { wizard: "oath-lich" });
  const report = foldCombatReport(beginReportBattle(createCombatReport(OATH.name, "Elite Boss"), battle, [], [], OATH.name), battle, result);
  const stats = report.fighters.wizard.metrics;
  assert.equal(stats.arcaneAttempted, stats.arcaneResisted + stats.arcaneAfterResistance);
  assert.ok(stats.arcaneResisted > 0);
  assert.equal(report.foes["The Lich · Arcane Ward"].defenseActivations, 1);
  assert.equal(report.foes["The Lich · Arcane Ward"].defenseRounds, 1);
  for (const fighter of Object.values(report.fighters)) {
    assert.equal(reconciliation(fighter, "hp").difference, 0);
    assert.equal(reconciliation(fighter, "mana").difference, 0);
  }
  assert.match(reportText(report), /Arcane damage resisted by target/);
});

test("explicit Grappling on the Spire Cultist pulls it before queued front melee", () => {
  for (let attempt = 0; attempt < 12; attempt++) {
    const allies = party(), enemies = makeEncounter(1, 4);
    assert.deepEqual(enemies.map(foe => [foe.name, foe.slot]), [["Skirmisher", 1], ["Cultist", 2], ["Brute", 3]]);
    useGame.setState({ battle: { phase: "assign", allies, enemies, round: 1,
      selectedUid: null, assignments: {}, aims: {}, hand: [card("grappling"), card("melee")] } });
    const store = () => useGame.getState();
    const cultist = enemies[1];
    store().selectCard("grappling");
    store().assignTo("warrior");
    store().setAim("warrior", cultist.id);
    store().selectCard("melee");
    store().assignTo("rogue");
    const { aims } = store().battle;
    assert.equal(aims.warrior, cultist.id);
    const result = run(allies, enemies, 1, [["warrior", "grappling"], ["rogue", "melee"]], aims);
    const pull = result.events.find(event => event.text.includes("dragged to the front"));
    assert.equal(pull?.targetId, cultist.id);
    assert.equal(pull.updates.find(update => update.id === cultist.id).slot, 1);
    assert.equal(pull.updates.find(update => update.id === cultist.id).stunned, true);
    const melee = result.events.find(event => event.kind === "melee" && event.sourceId === "rogue");
    assert.equal(melee?.targetId, cultist.id);
    if (result.enemies[1].alive) assert.equal(result.enemies[1].slot, 1);
  }
});

test("Grappling cannot pull through a rooted front enemy on rank reorganization", () => {
  for (const rootedIndex of [0, 1]) {
    const allies = party(), enemies = makeEncounter(1, 4);
    const result = run(allies, enemies, 1, [["wizard", "root"], ["warrior", "grappling"]],
      { wizard: enemies[rootedIndex].id, warrior: enemies[1].id });
    assert.ok(result.events.some(event => event.targetId === enemies[1].id && event.text.includes("Root keeps")));
    assert.equal(result.enemies[1].slot, 2);
  }
});

test("successful pulls remain in front through rank reorganization and lethal hits explain why no pull occurred", () => {
  const allies = party(), enemies = makeEncounter(1, 4);
  const [skirmisher, cultist] = enemies;
  const rank = { tier: "rank", ability: "none", style: "tank" };
  const ranks = [{ ...skirmisher, bandit: rank }, { ...cultist, bandit: rank }, enemies[2]];
  const reordered = run(allies, ranks, 1, [["warrior", "grappling"]], { warrior: cultist.id });
  assert.ok(reordered.events.some(event => event.text.includes("rank and file shift")));
  assert.equal(reordered.enemies[1].slot, 1);
  const lethal = run(allies, [skirmisher, { ...cultist, hp: 1 }, enemies[2]], 1,
    [["warrior", "grappling"]], { warrior: cultist.id });
  assert.ok(lethal.events.some(event => event.text === "Grappling cannot pull Cultist. The target was defeated."));
  assert.equal(lethal.enemies[1].alive, false);
  assert.equal(lethal.enemies[1].slot, 2);
});

test("fallen Spire enemies keep visual positions without occupying living combat slots", () => {
  const allies = party();
  const enemies = makeEncounter(1, 4);
  const [skirmisher, cultist, brute] = enemies;
  const warrior = allies.find(unit => unit.id === "warrior");
  warrior.melee = 40;
  skirmisher.hp = 1;
  const first = run(allies, enemies, 1, [["warrior", "melee"]]);
  const fallen = first.enemies.find(unit => unit.id === skirmisher.id);
  assert.equal(fallen.alive, false);
  assert.equal(fallen.slot, 1);

  const ordinary = run(first.allies, first.enemies, 2, [["rogue", "melee"]]);
  assert.equal(ordinary.events.find(event => event.sourceId === "rogue" && event.kind === "melee")?.targetId, cultist.id);

  const pulled = run(first.allies, first.enemies, 2, [["warrior", "grappling"]], { warrior: cultist.id });
  assert.equal(pulled.enemies.find(unit => unit.id === cultist.id).slot, 1);
  const shifted = run(pulled.allies, pulled.enemies, 3, [["warrior", "grappling"]], { warrior: brute.id });
  const active = shifted.enemies.filter(unit => unit.alive);
  assert.equal(new Set(active.map(unit => unit.slot)).size, active.length);
  assert.equal(active.find(unit => unit.slot === 1).id, brute.id);

  const multipleFallen = replay(pulled.enemies);
  knockout(multipleFallen.find(unit => unit.id === cultist.id));
  const repeated = run(pulled.allies, multipleFallen, 3, [["warrior", "grappling"], ["rogue", "melee"]], { warrior: brute.id });
  assert.deepEqual(repeated.enemies.filter(unit => unit.alive).map(unit => [unit.id, unit.slot]), [[brute.id, 1]]);
  assert.equal(repeated.events.find(event => event.sourceId === "rogue" && event.kind === "melee")?.targetId, brute.id);
  assert.ok(repeated.enemies.filter(unit => !unit.alive).every(unit => unit.slot === 1));
});
