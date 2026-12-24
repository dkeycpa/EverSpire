import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";
import { createRunTree, placeSpecial } from "../src/game/runTree.ts";

const factions = ["computer", "bandit", "goblin", "undead"];
const room = (level, index, kind = "fight") => ({ id: `L${level}-${index}`, level, kind, hidden: false, links: [] });
const floors = (nodes) => Array.from({ length: 10 }, (_, index) => nodes.filter((unit) => unit.level === index + 1));

test("special placement handles zero, negative, and positive requests without overwriting rooms", (t) => {
  const levels = Array.from({ length: 5 }, (_, index) => [room(index + 1, 1), room(index + 1, 2, "store")]);
  let draws = 0;
  t.mock.method(Math, "random", () => { draws++; return 0.45; });
  const original = structuredClone(levels);
  placeSpecial(levels, "rest", 0, [2, 3, 4, 5]);
  placeSpecial(levels, "rest", -1, [2, 3, 4, 5]);
  assert.equal(draws, 0);
  assert.deepEqual(levels, original);
  for (const amount of [1, 2, 3]) {
    const sample = structuredClone(original);
    placeSpecial(sample, "rest", amount, [2, 3, 3, 4, 5]);
    assert.equal(sample.flat().filter((node) => node.kind === "rest").length, amount);
    assert.equal(sample.flat().filter((node) => node.kind === "store").length, 5);
    assert.equal(sample[0][0].kind, "fight");
    assert.ok(sample.every((level) => level.filter((node) => node.kind === "rest").length <= 1));
  }
});

test("10,000 new maps are connected, noncrossing, and within every placement limit", (t) => {
  let seed = 290825719;
  const original = Math.random;
  t.after(() => { Math.random = original; });
  Math.random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const levelNineKinds = new Set();
  let hiddenNine = 0;
  for (let index = 0; index < 10_000; index++) {
    const faction = factions[index % factions.length];
    const ascensionLevel = Math.floor(index / factions.length) % 2 ? 8 : undefined;
    // These modes share createRunTree; Ascension adds state after generation.
    const tree = { ...createRunTree(faction), ascensionLevel };
    const levels = floors(tree.nodes);
    assert.equal(tree.faction, faction);
    assert.equal(tree.selectedNodeId, null);
    assert.equal(tree.currentNodeId, null);
    assert.equal(tree.currentLevel, 0);
    assert.ok(tree.nodes.length >= 19 && tree.nodes.length <= 37);
    for (const level of levels.slice(0, 9)) assert.ok(level.length >= 2 && level.length <= 4);
    assert.ok(levels[0].every((node) => node.kind === "fight" && !node.hidden));
    assert.equal(levels[9].length, 1);
    assert.equal(levels[9][0].kind, "boss");
    assert.equal(levels[9][0].hidden, false);
    assert.equal(levels[9][0].links.length, 0);
    for (const [kind, max, minimumLevel] of [["rest", 3, 2], ["store", 3, 2], ["treasure", 2, 2], ["elite", 3, 4], ["boss", 1, 10]]) {
      const special = tree.nodes.filter((node) => node.kind === kind);
      assert.ok(special.length >= 1 && special.length <= max);
      assert.equal(new Set(special.map((node) => node.level)).size, special.length);
      assert.ok(special.every((node) => node.level >= minimumLevel && (kind === "boss" || node.level <= 9)));
    }
    const hidden = tree.nodes.filter((node) => node.hidden);
    assert.ok(hidden.length >= 1 && hidden.length <= 3);
    assert.ok(hidden.every((node) => node.level >= 4 && node.level <= 9));
    for (const node of levels[8]) {
      levelNineKinds.add(node.kind);
      hiddenNine += Number(node.hidden);
    }
    for (let floor = 0; floor < 9; floor++) {
      const parents = levels[floor];
      const children = levels[floor + 1];
      const positions = new Map(children.map((node, index) => [node.id, index]));
      const incoming = new Set();
      let previousRight = -1;
      for (const parent of parents) {
        assert.ok(parent.links.length > 0);
        assert.equal(parent.links.length, new Set(parent.links).size);
        const destinations = parent.links.map((id) => {
          assert.ok(positions.has(id));
          incoming.add(id);
          return positions.get(id);
        });
        assert.ok(Math.min(...destinations) >= previousRight);
        previousRight = Math.max(...destinations);
      }
      assert.equal(incoming.size, children.length);
    }
  }
  assert.deepEqual([...levelNineKinds].sort(), ["elite", "fight", "rest", "store", "treasure"]);
  assert.ok(hiddenNine > 0);
});

test("the room counts can reach both mathematical limits", (t) => {
  const random = t.mock.method(Math, "random", () => 0);
  assert.equal(createRunTree("computer").nodes.length, 19);
  random.mock.mockImplementation(() => 0.999999);
  const most = createRunTree("computer");
  assert.equal(most.nodes.length, 37);
  assert.equal(most.nodes.filter((node) => node.kind === "rest").length, 3);
  assert.equal(most.nodes.filter((node) => node.kind === "store").length, 3);
  assert.equal(most.nodes.filter((node) => node.kind === "elite").length, 3);
  assert.equal(most.nodes.filter((node) => node.kind === "treasure").length, 2);
});

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { loadSave, normalizeProfile, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
const { restRecovery } = await vite.ssrLoadModule("/src/game/expeditionResources.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const roster = ["warrior", "wizard", "cleric", "ranger"].map((classId, index) => ({
  classId, id: classId, name: classId, level: 4, slot: index + 1, hp: 150, mana: 0,
  points: { ...suggestedAllocation(classId), fortitude: 3 },
}));

function withStorage(t) {
  const storage = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  t.after(() => { globalThis.localStorage = previous; });
  return storage;
}
const state = () => useGame.getState();
const profile = () => state().profiles[0];
const pools = () => profile().fighters.map(({ hp, mana }) => ({ hp, mana }));
function loadRoute(tree) {
  const saved = normalizeProfile({ id: "map-study", name: "Map Study", setup: "ready", fighters: roster, credits: 200, runTree: tree }, tree.faction);
  useGame.setState({ screen: "map", faction: tree.faction, activeId: saved.id, profiles: [saved], battle: null });
}
function reopen() {
  const text = serializeSave(state().profiles, profile().id, false, state().faction);
  assert.equal(state().importSave(text), null);
  state().openProfile(profile().id);
}

test("every starting branch supports selection and save/resume, then commits to one room", (t) => {
  withStorage(t);
  for (const ascensionLevel of [undefined, 2]) {
    let generated;
    do { generated = createRunTree("computer"); } while (floors(generated.nodes)[0].length !== 4);
    const starts = floors(generated.nodes)[0];
    for (const start of starts) {
      loadRoute({ ...generated, ascensionLevel });
      state().activateRunNode(start.id);
      reopen();
      assert.equal(profile().runTree.selectedNodeId, start.id);
      state().activateRunNode(start.id);
      assert.equal(profile().runTree.currentNodeId, start.id);
      const backup = loadSave();
      assert.equal(backup.profiles[0].runTree.currentNodeId, start.id);
      for (const other of starts.filter((node) => node !== start)) state().activateRunNode(other.id);
      assert.equal(profile().runTree.selectedNodeId, null);
      assert.equal(profile().runTree.currentNodeId, start.id);
      state().startBattle();
      useGame.setState({ battle: { ...state().battle, enemies: state().battle.enemies.map((enemy) => ({ ...enemy, alive: false, hp: 0 })), phase: "playback" } });
      state().skip();
      assert.equal(state().battle.outcome.kind, "victory");
      if (!ascensionLevel) state().claimFightGear(null);
      state().continueAfterBattle();
      const resources = pools();
      reopen();
      assert.deepEqual(pools(), resources);
      assert.ok(profile().runTree.completedNodeIds.includes(start.id));
      for (const other of starts) state().activateRunNode(other.id);
      assert.equal(profile().runTree.selectedNodeId, null);
    }
  }
});

test("Level 9 rooms use normal services and rewards and onward boss entry preserves resources", (t) => {
  withStorage(t);
  for (const ascensionLevel of [undefined, 2]) {
    for (const kind of ["fight", "elite", "rest", "store", "treasure"]) {
      const nodes = Array.from({ length: 10 }, (_, index) => ({
        ...room(index + 1, 1, index === 9 ? "boss" : index === 8 ? kind : "fight"),
        links: index < 9 ? [`L${index + 2}-1`] : [],
        hidden: index === 8,
      }));
      loadRoute({ faction: "computer", nodes, ascensionLevel, currentLevel: 8, currentNodeId: "L8-1",
        selectedNodeId: null, completedNodeIds: nodes.slice(0, 8).map((node) => node.id) });
      const before = pools();
      const expectedRest = profile().fighters.map(restRecovery);
      state().activateRunNode("L9-1");
      reopen();
      assert.equal(profile().runTree.nodes[8].hidden, true);
      state().activateRunNode("L9-1");
      reopen();
      assert.equal(profile().runTree.nodes[8].hidden, false);
      assert.equal(profile().runTree.currentLevel, 8);
      state().activateRunNode("L9-1");
      assert.equal(profile().runTree.currentLevel, 9);
      reopen();
      if (kind === "rest") assert.deepEqual(pools(), expectedRest);
      else assert.deepEqual(pools(), before);
      if (kind === "store") {
        const store = profile().runTree.nodes[8];
        assert.ok(ascensionLevel ? store.ascensionStoreCards?.length : store.storeCardId);
        state().buyRunTonic("hp", "warrior", profile().fighters[0].hp);
        state().buyRunTonic("mana", "warrior", 0);
        assert.equal(profile().credits, 164);
        assert.ok(profile().fighters[0].mana > 0);
      }
      if (kind === "treasure") {
        assert.equal(state().screen, "treasure");
        state().claimTreasure("credits");
        assert.equal(profile().credits, 250);
      }
      if (kind === "fight" || kind === "elite") {
        state().startBattle();
        assert.ok(state().battle?.enemies.length);
        // Isolate reward processing from tactical performance on the test party.
        useGame.setState({ battle: { ...state().battle, enemies: state().battle.enemies.map((enemy) => ({ ...enemy, alive: false, hp: 0 })), phase: "playback" } });
        state().skip();
        assert.equal(state().battle.outcome.kind, "victory");
        if (!ascensionLevel) state().claimFightGear(null);
        state().continueAfterBattle();
        if (state().screen === "ascension-reward") {
          state().claimAscensionReward(null);
          if (state().screen === "ascension-reward") state().claimAscensionEliteCard(null);
        }
        reopen();
      }
      assert.ok(profile().runTree.completedNodeIds.includes("L9-1"));
      const afterRoom = pools();
      state().activateRunNode("L10-1");
      state().activateRunNode("L10-1");
      reopen();
      assert.equal(profile().runTree.currentLevel, 10);
      assert.deepEqual(pools(), afterRoom);
      state().startBattle();
      assert.deepEqual(state().battle.allies.map(({ hp, mana }) => ({ hp, mana })), afterRoom);
    }
  }
});

test("legacy saves retain generated rooms, crossing routes, rewards, and hidden state", (t) => {
  const storage = withStorage(t);
  const nodes = Array.from({ length: 10 }, (_, index) => ({
    ...room(index + 1, 1, index === 9 ? "boss" : index >= 1 && index <= 6 || index === 8 ? "rest" : "fight"),
    links: index < 9 ? [`L${index + 2}-1`] : [],
    hidden: index >= 3 && index <= 6,
  }));
  nodes.push({ ...room(2, 2), links: ["L3-1"] }, { ...room(3, 2), links: ["L4-1"] });
  nodes[0].links.push("L2-2");
  nodes[1].links.push("L3-2");
  const tree = { faction: "computer", nodes, currentLevel: 8, currentNodeId: "L8-1", selectedNodeId: "L9-1",
    completedNodeIds: ["L8-1"] };
  loadRoute(tree);
  const assertMap = (actual) => {
    assert.equal(actual.nodes.length, nodes.length);
    assert.deepEqual(actual.nodes.map(({ id, kind, links, hidden }) => ({ id, kind, links, hidden })),
      nodes.map(({ id, kind, links, hidden }) => ({ id, kind, links, hidden })));
    assert.equal(actual.selectedNodeId, "L9-1");
    assert.deepEqual(actual.completedNodeIds, ["L8-1"]);
  };
  assertMap(profile().runTree);
  reopen();
  assertMap(profile().runTree);
  const primaryKey = [...storage.keys()].find((key) => !key.endsWith(".bak"));
  assert.ok(storage.has(primaryKey + ".bak"));
  storage.set(primaryKey, storage.get(primaryKey + ".bak"));
  assertMap(loadSave().profiles[0].runTree);
});
