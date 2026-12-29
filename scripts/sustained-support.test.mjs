import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");
const { makeEliteBoss } = await vite.ssrLoadModule("/src/game/eliteBoss.ts");
const { makeOathEnemies } = await vite.ssrLoadModule("/src/game/eternalOath.ts");
const { normalizeProfile } = await vite.ssrLoadModule("/src/game/save.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const { allyFromFighter, cardRankForKind, cardManaCost, cardUsableBy, suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
const { eligibleAscensionCards, makeAscensionDeck } = await vite.ssrLoadModule("/src/game/ascensionDeck.ts");
const { measurements } = await vite.ssrLoadModule("/src/game/combatMeasurements.ts");
const { beginReportBattle, createCombatReport, foldCombatReport } = await vite.ssrLoadModule("/src/game/combatReport.ts");
const { reportText } = await vite.ssrLoadModule("/src/game/combatReportText.ts");

const bossId = "ancient-colossus";
const bosses = () => [makeEliteBoss(bossId)];
const team = () => ["warrior", "cleric", "shamon", "wizard"].map((classId, index) => ({
  id: classId, name: classId, classId, hp: 5000, level: 3, slot: index + 1, points: suggestedAllocation(classId),
}));
const allies = () => team().map(fighter => ({
  ...allyFromFighter(fighter), hp: 5000, maxHp: 5000, mana: 600, maxMana: 600, recovery: 0, manaRegen: 0, armor: 0,
}));
const card = (kind, rank = 1) => ({ kind, uid: kind, rank, no: 1 });
const run = (party, enemies, round, actions = {}, gifts = {}, elixirs = [], ascension) =>
  simulateRound(party, enemies, Object.entries(actions).map(([fighterId, kind]) => ({ fighterId, card: card(kind) })),
    {}, {}, 1, round, 0, {}, gifts, 1, 1, undefined, ascension, undefined, elixirs);

test("legacy victory grants one company elixir and preserves acquisition gates", () => {
  const raw = { id: "test", name: "Test", setup: "ready", credits: 1000, fighters: team() };
  const locked = normalizeProfile(raw, "computer");
  assert.equal(locked.colossusElixirs, 0);
  assert.ok(!eligibleAscensionCards(locked.fighters, true, locked).includes("stoneguard"));
  assert.ok(!makeAscensionDeck(locked.fighters, ["stoneguard"], locked).cards.some(entry => entry.kind === "stoneguard"));
  const veteran = normalizeProfile({ ...raw, deck: locked.deck, eliteRecords: { [bossId]: { attempts: 2, victories: 1 } } }, "computer");
  assert.equal(veteran.colossusElixirs, 1);
  assert.equal(veteran.colossusElixirClaimed, true);
  assert.equal(normalizeProfile({ ...veteran, colossusElixirs: 0 }, "computer").colossusElixirs, 0);
  assert.deepEqual(veteran.deck, locked.deck);
  assert.ok(eligibleAscensionCards(veteran.fighters, true, veteran).includes("spirit-ward"));
  for (const kind of ["stoneguard", "spirit-ward"]) {
    assert.ok(cardUsableBy(kind, "cleric") && cardUsableBy(kind, "shamon"));
    assert.equal(cardUsableBy(kind, "warrior"), false);
    assert.equal(cardRankForKind(kind, 9), 1);
    assert.equal(cardManaCost(kind, 9), 200);
  }

  const saved = new Map();
  const original = globalThis.localStorage;
  globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  try {
    useGame.setState({ profiles: [locked], activeId: locked.id, screen: "camp", battle: null });
    useGame.getState().buy("stoneguard");
    useGame.getState().buyElixir();
    assert.equal(useGame.getState().profiles[0].credits, 1000);
    useGame.setState({ profiles: [veteran] });
    useGame.getState().buy("stoneguard");
    useGame.getState().buyElixir();
    assert.equal(useGame.getState().profiles[0].credits, 600);
    assert.equal(useGame.getState().profiles[0].colossusElixirs, 2);
    assert.equal(useGame.getState().profiles[0].cardCollection.filter(entry => entry.kind === "stoneguard").length, 1);
  } finally {
    globalThis.localStorage = original;
  }
});

test("card and elixir multiply before armor and barrier; area hits remain independent", () => {
  const party = allies();
  party[0].armor = 10;
  party[0].barrier = 40;
  const result = run(party, bosses(), 5, { cleric: "stoneguard", shamon: "spirit-ward" },
    { cleric: "warrior", shamon: "warrior" }, ["warrior", "warrior"]);
  assert.equal(result.elixirsConsumed, 1);
  const quake = result.events.filter(event => event.eliteAction === "quake" && event.enemyResults);
  assert.equal(quake.length, 4);
  const hit = quake.find(event => event.targetId === "warrior");
  const damage = measurements(hit.updates.find(update => update.id === "warrior")).find(entry => entry.key === "damage");
  assert.equal(damage.afterResistance, Math.round(damage.potential * 0.60));
  assert.equal(damage.armor, 10);
  assert.equal(damage.barrier, 40);
  assert.equal(damage.protection.reduce((sum, effect) => sum + effect.prevented, 0), damage.resisted);
  assert.ok(quake.filter(event => event.targetId !== "warrior").every(event => event.amount === quake[1].amount));
  assert.equal(result.allies[1].mana, 400);
  assert.equal(result.allies[0].protections.length, 3);
  const battle = { allies: party, enemies: bosses(), round: 5, level: 1, eliteBossId: bossId };
  const report = foldCombatReport(beginReportBattle(createCombatReport("Support test", "Elite Boss"), battle, team(), [], "Colossus"), battle, result);
  assert.equal(report.fighters.cleric.metrics.cardMp, 200);
  assert.equal(report.fighters.warrior.metrics["Combined support resistance prevented"], damage.resisted);
  assert.match(reportText(report), /stoneguard prevention provided/i);
});

test("Bodyguard uses the protector's resistance while a Lich mana drain ignores wards", (t) => {
  t.mock.method(Math, "random", () => .999);
  const party = allies();
  const result = run(party, makeOathEnemies(), 1, { warrior: "bodyguard", cleric: "spirit-ward" },
    { warrior: "wizard", cleric: "warrior" }, ["wizard"]);
  const bolt = result.events.find(event => event.guardRedirect?.intendedId === "wizard");
  assert.equal(bolt.targetId, "warrior");
  assert.equal(bolt.amount, 105, "only the protector's 25% ward applies");
  const next = run(result.allies, result.enemies, 2);
  const siphon = next.events.find(event => event.oathMana);
  assert.ok(siphon.oathMana.removed > 0);
});

test("ten-round durations refresh without stacking, persist by round, and expire on death or completion", () => {
  let result = run(allies(), bosses(), 1, { cleric: "stoneguard" }, { cleric: "warrior" }, ["warrior"]);
  assert.deepEqual(result.allies[0].protections.map(effect => effect.throughRound), [10, 10]);
  result = run(JSON.parse(JSON.stringify(result.allies)), bosses(), 5, { cleric: "stoneguard" }, { cleric: "warrior" }, ["warrior"]);
  assert.equal(result.allies[0].protections.length, 2);
  assert.ok(result.allies[0].protections.every(effect => effect.throughRound === 14));
  assert.equal(result.events.filter(event => event.protectionUse?.refreshed).length, 2);
  const last = run(result.allies, bosses(), 14);
  assert.ok(last.events.some(event => event.protectionRound?.kind === "stoneguard"));
  assert.deepEqual(last.allies[0].protections, []);
  const expired = run(last.allies, bosses(), 15);
  assert.ok(!expired.events.some(event => event.protectionRound));
  const fatal = result.allies.map(unit => unit.id === "warrior" ? { ...unit, hp: 1 } : unit);
  assert.equal(run(fatal, bosses(), 6).allies[0].protections, undefined);
  const won = run(result.allies, bosses().map(unit => ({ ...unit, hp: 1 })), 6, { warrior: "melee" });
  assert.equal(won.enemies[0].alive, false);
  assert.equal(won.allies[0].protections, undefined);
});

test("invalid casts keep the card, dead recipients cannot receive an elixir, and Ascension 10 forbids consumption", () => {
  const party = allies();
  party[1].mana = 1;
  party[1].maxMana = 1;
  party[3].hp = 0;
  party[3].alive = false;
  const result = run(party, bosses(), 1, { cleric: "stoneguard", shamon: "spirit-ward" },
    { cleric: "warrior", shamon: "wizard" }, ["wizard"]);
  assert.deepEqual(result.retainedCards, ["stoneguard", "spirit-ward"]);
  assert.equal(result.elixirsConsumed, 0);
  assert.equal(run(allies(), bosses(), 1, {}, {}, ["warrior"], 10).elixirsConsumed, 0);
});

test("Elite combat checkpoint restores active spells and consumes exactly one company elixir", () => {
  const saved = new Map();
  const original = globalThis.localStorage;
  globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  try {
    const profile = normalizeProfile({ id: "checkpoint", name: "Checkpoint", setup: "ready", fighters: team(),
      eliteRecords: { [bossId]: { attempts: 1, victories: 1 } },
      ascension: { progress: { computer: { standardCleared: true } } } }, "computer");
    useGame.setState({ profiles: [profile], activeId: profile.id, screen: "camp", task: "legends", battle: null });
    const state = () => useGame.getState();
    state().openElitePrep();
    state().startBattle(bossId);
    useGame.setState({ battle: { ...state().battle, hand: [card("stoneguard")], allies: allies() } });
    state().selectCard("stoneguard");
    state().assignTo("cleric");
    state().setGift("cleric", "warrior");
    state().toggleElixir("warrior");
    state().commit();
    state().commit();
    assert.equal(state().profiles[0].colossusElixirs, 0);
    assert.equal(state().battle.phase, "playback");
    const stored = normalizeProfile(JSON.parse(JSON.stringify(state().profiles[0])), "computer");
    assert.equal(stored.colossusElixirs, 0);
    useGame.setState({ profiles: [stored], battle: null });
    state().openProfile(stored.id);
    state().skip();
    assert.equal(state().battle.round, 2);
    assert.deepEqual(state().battle.allies[0].protections.map(effect => effect.throughRound), [10, 10]);
    assert.equal(state().battle.allies[1].mana, 400);
    assert.equal(state().profiles[0].colossusElixirs, 0);
    assert.equal(state().battle.elixirTargets.length, 0);
  } finally {
    globalThis.localStorage = original;
  }
});

test("resurrection does not restore a recipient's previous resistance", () => {
  const party = allies();
  const protectedRound = run(party, bosses(), 1, { cleric: "stoneguard" }, { cleric: "warrior" }, ["warrior"]);
  protectedRound.allies[0].hp = 1;
  const fatal = run(protectedRound.allies, bosses(), 2);
  assert.equal(fatal.allies[0].alive, false);
  const raised = run(fatal.allies, bosses(), 3, { cleric: "resurrect" }, { cleric: "warrior" });
  assert.equal(raised.allies[0].alive, true);
  assert.equal(raised.allies[0].protections, undefined);
});
