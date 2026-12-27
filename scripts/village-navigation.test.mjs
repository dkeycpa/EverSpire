import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const { normalizeProfile, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { FACTION_NAMES } = await vite.ssrLoadModule("/src/game/encounter.ts");

const store = useGame.getState;
const profile = () => store().profiles.find(entry => entry.id === store().activeId);

function freshStorage(t) {
  const previous = globalThis.localStorage;
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  t.after(() => { globalThis.localStorage = previous; });
  useGame.setState({ profiles: [], activeId: null, faction: "computer", screen: "home", battle: null, muted: false });
}

function createCompany(allEight = false) {
  store().createProfile(allEight ? "Full company" : "First four");
  assert.equal(profile().credits, 200);
  if (allEight) store().toggleExpedition();
  else for (const classId of ["warrior", "ranger", "wizard", "cleric"]) store().toggleDraft(classId);
  store().confirmDraft();
  assert.equal(profile().fighters.length, allEight ? 8 : 4);
  for (const fighter of profile().fighters) store().applySuggestedAllocation(fighter.id);
  store().lockGifts();
  assert.equal(store().screen, "camp");
  assert.equal(profile().credits, 200);
}

test("both new-company drafts start with 200 and saved ledgers are never topped up", (t) => {
  freshStorage(t);
  createCompany();
  createCompany(true);
  const newlyCreated = profile();
  const old = normalizeProfile({ ...newlyCreated, id: "old", credits: 37 }, "computer");
  const empty = normalizeProfile({ ...newlyCreated, id: "empty", credits: 0 }, "computer");
  assert.equal(store().importSave(serializeSave([newlyCreated, old, empty], old.id, true, "computer")), null);
  const expected = new Map([[newlyCreated.id, 200], [old.id, 37], [empty.id, 0]]);
  assert.deepEqual(new Map(store().profiles.map(entry => [entry.id, entry.credits])), expected);
  assert.equal(store().muted, true);
});

test("the village destination scouts each Standard faction and returns to the village", (t) => {
  freshStorage(t);
  store().openExpeditions();
  assert.equal(store().screen, "home");
  createCompany();
  useGame.setState({ musicOn: true, muted: true });
  for (const faction of Object.keys(FACTION_NAMES)) {
    store().openExpeditions();
    assert.equal(store().screen, "expeditions");
    store().setFaction(faction);
    store().openRunMap();
    assert.equal(store().screen, "map");
    assert.equal(profile().runTree.faction, faction);
    assert.equal(profile().credits, 200);
    store().returnFromScout();
    assert.equal(store().screen, "camp");
  }
  store().openExpeditions();
  store().openCodex();
  store().closeCodex();
  assert.equal(store().screen, "expeditions");
  store().closeExpeditions();
  assert.equal(store().screen, "camp");
  assert.equal(store().musicOn, true);
  assert.equal(store().muted, true);
});

test("the Expeditions screen preserves Ascension locks and starts the selected unlocked level", (t) => {
  freshStorage(t);
  createCompany();
  const company = profile();
  useGame.setState({ profiles: [{ ...company, ascension: {
    selection: { mode: "standard", faction: "computer", level: 1 },
    progress: { bandit: { standardCleared: true, highestCompleted: 1 } },
  } }] });
  store().openExpeditions();
  store().setAscensionSelection({ mode: "ascension", faction: "computer" });
  store().startAscension();
  assert.equal(store().screen, "expeditions");
  assert.equal(profile().runTree, undefined);
  store().setAscensionSelection({ faction: "bandit" });
  store().setAscensionSelection({ level: 3 });
  assert.equal(profile().ascension.selection.level, 1);
  store().setAscensionSelection({ level: 2 });
  store().startAscension();
  assert.equal(store().screen, "map");
  assert.equal(profile().runTree.faction, "bandit");
  assert.equal(profile().runTree.ascensionLevel, 2);
  assert.ok(profile().runTree.ascensionDeck.cards.length > 0);
  assert.equal(profile().credits, 200);
});
