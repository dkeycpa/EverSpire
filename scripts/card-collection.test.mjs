import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { normalizeProfile, serializeSave, loadSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const { makeAscensionDeck } = await vite.ssrLoadModule("/src/game/ascensionDeck.ts");
const { createRunTree } = await vite.ssrLoadModule("/src/game/runTree.ts");
const { suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");

const ids = cards => cards.map(card => card.uid);
const card = (uid, kind, rank, no) => ({ uid, kind, rank, no });
const legacy = () => ({
  id: "collection-test", name: "Collection test", setup: "ready", credits: 1000,
  deck: [card("melee-1", "melee", 1, 1), card("melee-2", "melee", 2, 2), card("block-1", "block", 1, 3)],
  fighters: ["warrior", "rogue", "cleric", "wizard"].map((classId, index) => ({
    id: classId, classId, name: classId, slot: index + 1, level: 3, hp: 300, mana: 250, points: suggestedAllocation(classId),
  })),
});
const game = () => useGame.getState();
function useProfile(profile, screen = "camp") {
  useGame.setState({ profiles: [profile], activeId: profile.id, screen, faction: "computer", battle: null });
}
function memoryStorage(test) {
  const storage = globalThis.localStorage;
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  test.after(() => { globalThis.localStorage = storage; });
}

test("legacy cards retain every physical identity and rank across repeated migration and import", t => {
  memoryStorage(t);
  const raw = legacy();
  const profile = normalizeProfile(raw, "computer");
  assert.deepEqual(profile.cardCollection, raw.deck);
  assert.deepEqual(profile.deck, raw.deck);
  useProfile(profile);
  assert.equal(game().saveBattleDeck(["melee-2"]), true);
  const saved = loadSave().profiles[0];
  assert.deepEqual(ids(saved.deck), ["melee-2"]);
  assert.deepEqual(saved.cardCollection, raw.deck);
  assert.equal(game().importSave(serializeSave([saved], saved.id, false, "computer")), null);
  const imported = game().profiles[0];
  assert.deepEqual(normalizeProfile(imported, "computer").cardCollection, raw.deck);
  assert.deepEqual(ids(imported.deck), ["melee-2"]);
  assert.equal(imported.credits, 1000);
  assert.deepEqual(imported.fighters, profile.fighters);
});

test("purchase and upgrade affect owned copies separately from the selected deck", t => {
  memoryStorage(t);
  useProfile(normalizeProfile(legacy(), "computer"));
  game().buy("melee");
  game().buy("melee", true);
  let profile = game().profiles[0];
  const [unselected, selected] = profile.cardCollection.slice(-2);
  assert.ok(!ids(profile.deck).includes(unselected.uid));
  assert.ok(ids(profile.deck).includes(selected.uid));
  game().upgradeCard(unselected.uid);
  game().upgradeCard(selected.uid);
  profile = game().profiles[0];
  assert.equal(profile.cardCollection.find(entry => entry.uid === unselected.uid).rank, 2);
  assert.equal(profile.deck.find(entry => entry.uid === selected.uid).rank, 2);
  assert.ok(!ids(profile.deck).includes(unselected.uid));
  assert.equal(profile.cardCollection.length, 5);
});

test("invalid selections, an active adventure, and storage failure preserve the prior deck", t => {
  memoryStorage(t);
  const profile = normalizeProfile(legacy(), "computer");
  useProfile(profile);
  for (const selection of [[], ["melee-1", "melee-1"], ["melee-1", "unknown"]]) assert.equal(game().saveBattleDeck(selection), false);
  assert.deepEqual(game().profiles[0].deck, profile.deck);
  const storage = globalThis.localStorage;
  globalThis.localStorage = { ...storage, setItem() { throw Error("full"); } };
  assert.equal(game().saveBattleDeck(["block-1"]), false);
  assert.deepEqual(game().profiles[0].deck, profile.deck);
  globalThis.localStorage = storage;
  const tree = createRunTree("computer");
  const store = tree.nodes.find(node => node.kind === "store");
  useProfile({ ...profile, runTree: { ...tree, currentNodeId: store.id, currentLevel: store.level } });
  assert.equal(game().saveBattleDeck(["block-1"]), false);
});

test("expedition store acquisition owns and selects the reward, and paid removal only unselects", t => {
  memoryStorage(t);
  const profile = normalizeProfile(legacy(), "computer");
  const tree = createRunTree("computer");
  const store = tree.nodes.find(node => node.kind === "store");
  store.storeCardId = "grappling";
  useProfile({ ...profile, runTree: { ...tree, currentNodeId: store.id, currentLevel: store.level } }, "map");
  game().buyRunCard();
  assert.equal(game().profiles[0].deck.at(-1).kind, "grappling");
  assert.equal(game().profiles[0].cardCollection.at(-1).kind, "grappling");
  game().buyRunCard();
  game().removeCard("melee");
  const saved = loadSave().profiles[0];
  assert.equal(saved.cardCollection.length, 4);
  assert.deepEqual(ids(saved.deck).slice(0, 2), ["melee-2", "block-1"]);
  assert.equal(saved.removals, 1);
  assert.equal(saved.credits, 650);
});

test("a Standard boss card is granted once and Ascension copies never enter the collection", t => {
  memoryStorage(t);
  const profile = normalizeProfile(legacy(), "computer");
  useProfile({ ...profile, bossReward: { cardKind: "grappling", cardClassId: "warrior", claimed: false } }, "ascend");
  game().claimBossReward("card");
  game().claimBossReward("card");
  const earned = game().profiles[0];
  assert.equal(earned.cardCollection.length, 4);
  assert.equal(earned.deck.at(-1).kind, "grappling");
  const tree = createRunTree("computer");
  const temporary = makeAscensionDeck(earned.fighters, ["mend"]);
  const restored = normalizeProfile({ ...earned, runTree: { ...tree, ascensionLevel: 1, ascensionDeck: temporary } }, "computer");
  assert.deepEqual(restored.cardCollection, earned.cardCollection);
  assert.ok(restored.runTree.ascensionDeck.cards.every(card => !ids(restored.cardCollection).includes(card.uid)));
});

test("Standard and Elite fights draw the selected copy, including after an Elite reload", t => {
  memoryStorage(t);
  const profile = normalizeProfile({ ...legacy(), ascension: { progress: { computer: { standardCleared: true } } } }, "computer");
  useProfile(profile);
  assert.equal(game().saveBattleDeck(["melee-2"]), true);
  const selected = game().profiles[0];
  const tree = createRunTree("computer");
  const room = tree.nodes.find(node => node.level === 1);
  useProfile({ ...selected, runTree: { ...tree, currentNodeId: room.id, currentLevel: 1 } }, "map");
  game().startBattle();
  assert.deepEqual(ids(game().battle.hand), ["melee-2"]);
  assert.equal(game().battle.hand[0].rank, 2);

  useProfile(selected);
  useGame.setState({ task: "legends" });
  game().openElitePrep();
  game().startBattle("ancient-colossus");
  assert.deepEqual(ids(game().battle.hand), ["melee-2"]);
  const stored = loadSave().profiles[0];
  useProfile(stored);
  game().openProfile(stored.id);
  assert.deepEqual(ids(game().battle.hand), ["melee-2"]);
  assert.equal(game().profiles[0].cardCollection.length, 3);
});

test("imports repair duplicate or unknown selections using the canonical owned copy", () => {
  const raw = legacy();
  const profile = normalizeProfile({ ...raw, cardCollection: raw.deck,
    deck: [raw.deck[0], { ...raw.deck[0], rank: 3 }, card("missing", "ranged", 1, 5)] }, "computer");
  assert.deepEqual(profile.deck, [raw.deck[0]]);
  assert.deepEqual(profile.cardCollection, raw.deck);
});
