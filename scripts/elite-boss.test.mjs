import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { COLOSSUS, colossusUnlocked, eliteAction, elitePhase, makeEliteBoss } = await vite.ssrLoadModule("/src/game/eliteBoss.ts");
const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");
const { allyFromFighter, suggestedAllocation, startingDeck } = await vite.ssrLoadModule("/src/game/data.ts");
const { enemyAbilities } = await vite.ssrLoadModule("/src/game/encyclopedia.ts");
const { emptyEnemyLedger, foldEnemyLedger } = await vite.ssrLoadModule("/src/game/enemyLedger.ts");
const { normalizeProfile, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const id = COLOSSUS.id;
const card = (kind) => ({ uid: kind, no: 1, kind, rank: 1 });
const company = () => ["warrior", "ranger", "wizard", "shamon"].map((classId, index) => ({
  id: classId, classId, name: classId, slot: index + 1, level: 2, hp: 1, mana: 0, points: suggestedAllocation(classId),
}));
const allies = () => company().map((fighter) => ({
  ...allyFromFighter(fighter), hp: 3000, maxHp: 3000, mana: 600, maxMana: 600, alive: true, recovery: 0, armor: 0,
}));
const simulate = (round, { party = allies(), boss = makeEliteBoss(id), plays = [], potions = {} } = {}) =>
  simulateRound(party, [boss], plays.map(([fighterId, kind]) => ({ fighterId, card: card(kind) })), {}, {}, 50, round, 0, potions, {}, 9, 9);

test("fixed attacks follow every round in the cycle and use the current HP phase", () => {
  for (const round of [1, 2, 3, 4, 5, 10, 15]) {
    const sim = simulate(round);
    const damage = sim.events.filter((event) => event.eliteAction && event.enemyResults);
    const action = eliteAction(id, round);
    assert.equal(damage.length, action.area ? 4 : 1);
    assert.ok(damage.every((event) => event.amount === Math.round(action.damage)));
    assert.equal(sim.events.some((event) => event.eliteCue === "tremor"), round === 4);
    const ledger = foldEnemyLedger(emptyEnemyLedger(), sim.enemies, sim.events);
    assert.equal(ledger.entries.find((entry) => entry.ability === action.name).uses, 1);
  }
  assert.equal(COLOSSUS.maxHp, 10000);
  assert.deepEqual(COLOSSUS.cycle, ["fist", "fist", "crush", "fist", "quake"]);
  for (const [hp, fist, crush, quake] of [[7501, 185, 277, 139], [7500, 213, 319, 159], [5000, 240, 360, 180], [2500, 277, 416, 208]]) {
    const boss = { ...makeEliteBoss(id), hp };
    for (const [round, name, damage] of [[1, "Stone Fist", fist], [3, "Crushing Blow", crush], [5, "Earthshatter", quake]]) {
      assert.equal(simulate(round, { boss }).events.find((event) => event.enemyResults)?.amount, damage);
      assert.equal(enemyAbilities(boss, "computer", 40, true).find((ability) => ability.name === name).damage, damage);
    }
  }
});

test("Earthshatter applies armor and barrier separately and skips fallen fighters", () => {
  const party = allies();
  party[0].armor = 100;
  party[0].barrier = 30;
  party[1].alive = false;
  party[1].hp = 0;
  const events = simulate(5, { party }).events.filter((event) => event.enemyResults?.[0].ability === "Earthshatter");
  assert.deepEqual(events.map((event) => event.amount), [40, 139, 139]);
  assert.equal(events[0].absorbed, 99);
  assert.deepEqual(events.map((event) => event.withPreviousHit), [undefined, true, true]);
});

test("Ancient Stone prevents disabling and moving the boss while Enfeeble and Taunt still work", () => {
  const party = allies();
  party[0].backpack = ["sleep", null];
  const result = simulate(1, { party, plays: [["warrior", "grappling"], ["wizard", "root"], ["shamon", "enfeeble"]], potions: { warrior: { slot: 0 } } });
  assert.ok(result.events.some((event) => event.text.includes("resists Grappling")));
  assert.ok(result.events.some((event) => event.text.includes("resists Root")));
  assert.ok(result.events.some((event) => event.text.includes("resists Sleep")));
  assert.ok(result.enemies[0].hp < COLOSSUS.maxHp);
  assert.equal(result.enemies[0].slot, 1);
  assert.equal(result.enemies[0].stunned, undefined);
  assert.ok(result.events.find((event) => event.enemyResults).amount === 139);
  const reordered = allies();
  [reordered[0].slot, reordered[1].slot] = [2, 1];
  const taunted = simulate(1, { party: reordered, plays: [["warrior", "taunt"]] });
  assert.equal(taunted.events.find((event) => event.enemyResults).targetId, "warrior");
  const kill = simulate(5, { boss: { ...makeEliteBoss(id), hp: 1 }, plays: [["warrior", "melee"]] });
  assert.equal(kill.enemies[0].alive, false);
  assert.ok(!kill.events.some((event) => event.eliteAction));
});

test("checkpoint and export round-trip consumed resources, resume position and one-time outcome", () => {
  const previousStorage = globalThis.localStorage;
  const saved = new Map();
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const store = useGame.getState;
  try {
    const fighters = company();
    fighters[0].backpack = ["sleep", null];
    const raw = { id: "elite-test", name: "Elite test", setup: "ready", credits: 100, deck: startingDeck(), fighters };
    const locked = normalizeProfile(raw, "computer");
    assert.equal(colossusUnlocked(locked), false);
    const profile = normalizeProfile({ ...raw, ascension: { progress: { computer: { standardCleared: true } } } }, "computer");
    assert.equal(colossusUnlocked(profile), true);
    const historical = normalizeProfile({ ...raw, fightRecords: [{ faction: "computer", level: 10, combatRoom: 5, kind: "boss", outcome: "victory", stats: {}, log: [] }] }, "computer");
    assert.equal(colossusUnlocked(historical), true);
    useGame.setState({ profiles: [profile], activeId: profile.id, screen: "camp", task: "legends", battle: null });
    store().openElitePrep();
    assert.equal(store().screen, "elite-prep");
    store().closeElitePrep();
    assert.equal(store().task, "legends");
    store().openElitePrep();
    store().startBattle(id);
    let battle = store().battle;
    assert.ok(battle.allies.every((unit) => unit.hp === unit.maxHp && unit.mana === unit.maxMana));
    assert.equal(store().profiles[0].eliteRecords[id].attempts, 1);
    useGame.setState({ battle: { ...battle, round: 5, enemies: [{ ...battle.enemies[0], hp: 2400 }], potions: { warrior: { slot: 0 } }, confirmEnd: true } });
    store().commit();
    assert.equal(store().profiles[0].fighters[0].backpack[0], null);
    store().advance();
    const snapshot = store().battle;
    assert.equal(snapshot.phase, "playback");
    assert.equal(elitePhase(snapshot.enemies[0]).multiplier, 1.5);
    const ledger = JSON.parse(serializeSave(store().profiles, profile.id, false, "computer"));
    store().importSave(JSON.stringify(ledger));
    store().openProfile(profile.id);
    battle = store().battle;
    assert.equal(battle.cursor, snapshot.cursor);
    assert.equal(battle.round, 5);
    assert.deepEqual(battle.hand, snapshot.hand);
    assert.equal(store().profiles[0].eliteRecords[id].attempts, 1);
    store().skip();
    assert.equal(store().battle.round, 6);
    assert.equal(store().battle.eliteEnemyLedger.entries.find((entry) => entry.ability === "Earthshatter").uses, 1);
    assert.deepEqual(store().profiles[0].deck, profile.deck);
    assert.deepEqual(store().profiles[0].cardStats, profile.cardStats);
    assert.equal(store().profiles[0].credits, 100);

    for (let attempt = 1; attempt <= 2; attempt++) {
      const current = store().battle;
      useGame.setState({ battle: { ...current, confirmEnd: true, enemies: [{ ...current.enemies[0], alive: false, hp: 0 }] } });
      store().commit();
      store().skip();
      assert.equal(store().battle.eliteOutcome, "victory");
      store().skip();
      assert.equal(store().profiles[0].eliteRecords[id].victories, attempt);
      assert.equal(store().profiles[0].colossusElixirs, 1);
      assert.equal(store().profiles[0].colossusElixirClaimed, true);
      assert.equal(store().battle.colossusReward, attempt === 1);
      assert.deepEqual(store().profiles[0].deck, profile.deck);
      assert.ok(store().profiles[0].eliteRecords[id].firstVictory);
      store().continueAfterBattle();
      assert.equal(store().screen, "camp");
      assert.equal(store().profiles[0].eliteBattle, undefined);
      store().openElitePrep();
      store().startBattle(id);
    }
    store().retreat();
    assert.equal(store().battle.eliteOutcome, "abandoned");
    assert.equal(store().profiles[0].eliteRecords[id].victories, 2);
    assert.equal(store().profiles[0].eliteRecords[id].attempts, 3);
  } finally {
    globalThis.localStorage = previousStorage;
  }
});

test("phase cues preserve linked Take Blood healing and skip intermediate thresholds on a single large hit", (t) => {
  t.mock.method(Math, "random", () => .99);
  const [hero] = allies();
  const necromancer = { ...hero, classId: "necromancer", hp: 800, cast: 6000 };
  const result = simulate(1, { party: [necromancer], boss: { ...makeEliteBoss(id), hp: 7501 }, plays: [[hero.id, "take-blood"]] });
  const strike = result.events.find((event) => event.targetId === id && event.amount > 0);
  assert.ok(strike.amount > 5000 && strike.amount < 7501);
  assert.equal(result.events.filter((event) => event.eliteCue === "fracture").length, 1);
  assert.match(result.events.find((event) => event.eliteCue === "fracture").text, /final fury/);
  assert.ok(result.plays.some((event) => event.kind === "take-blood" && event.healing > 0));
});

test("a defeated company retains equipment and a consumed Dealer charge, and a new attack starts fresh", () => {
  const previousStorage = globalThis.localStorage;
  const saved = new Map();
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const store = useGame.getState;
  try {
    const fighters = company();
    fighters[0].equipment = { weapon: "ironwatch-broadsword" };
    const profile = normalizeProfile({
      id: "dealer-boss-test", name: "Dealer boss", setup: "ready", fighters, credits: 350,
      ascension: { progress: { computer: { standardCleared: true, highestCompleted: 2 } } },
      dealer: { owned: true, charged: true },
    }, "computer");
    useGame.setState({ screen: "camp", task: "legends", profiles: [profile], activeId: profile.id, battle: null });
    store().openElitePrep();
    store().startBattle(id);
    assert.equal(store().battle.allies[0].relicRanks.shield, 2);
    const count = store().battle.hand.length;
    store().activateDealer();
    assert.equal(store().battle.hand.length, count+1);
    assert.equal(store().profiles[0].dealer.charged, false);
    store().activateDealer();
    assert.equal(store().battle.hand.length, count+1);
    store().goHome();
    store().openProfile(profile.id);
    assert.equal(store().battle.dealerActive, true);
    const battle = store().battle;
    useGame.setState({ battle: {
      ...battle, round: 5, confirmEnd: true, assignments: {},
      allies: battle.allies.map((ally) => ({...ally,hp:1})),
    } });
    store().commit();
    store().skip();
    assert.equal(store().battle.eliteOutcome, "defeat");
    assert.equal(store().profiles[0].eliteRecords[id].bestDefeatHp, 10000);
    assert.deepEqual(store().profiles[0].fighters[0].equipment, profile.fighters[0].equipment);
    assert.equal(store().profiles[0].credits, 350);
    store().continueAfterBattle();
    store().openElitePrep();
    store().startBattle(id);
    assert.equal(store().battle.hand.length, count);
    assert.equal(store().profiles[0].dealer.charged, false);
    assert.ok(store().battle.allies.every((ally)=>ally.hp===ally.maxHp && ally.mana===ally.maxMana));
  } finally {
    globalThis.localStorage = previousStorage;
  }
});

test("a wounded warrior can remove stamina gear in the village and Colossus preparation", () => {
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  try {
    for (const screen of ["camp", "elite-prep", "map"]) {
      const fighters = company();
      fighters[0].hp = 84;
      fighters[0].equipment = { weapon: "ironwatch-bastard-sword" };
      const profile = normalizeProfile({ id: "wounded", name: "Wounded company", fighters, setup: "ready" }, "computer");
      useGame.setState({ screen, profiles: [profile], activeId: profile.id, battle: null });
      const store = useGame.getState;
      store().equipGear("warrior", "weapon", "");
      const updated = store().profiles[0];
      assert.equal(updated.fighters[0].hp, 84);
      if (screen === "map") {
        assert.equal(updated.fighters[0].equipment.weapon, "ironwatch-bastard-sword");
      } else {
        assert.equal(updated.fighters[0].equipment.weapon, undefined);
        assert.deepEqual(updated.itemStash, ["ironwatch-bastard-sword"]);
        store().equipGear("warrior", "weapon", "ironwatch-bastard-sword");
        assert.equal(store().profiles[0].fighters[0].hp, 84);
      }
    }
  } finally {
    globalThis.localStorage = previousStorage;
  }
});
