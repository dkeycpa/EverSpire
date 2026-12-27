import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const { normalizeProfile, serializeSave, loadSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { suggestedAllocation, fighterGearStats, pointCost } = await vite.ssrLoadModule("/src/game/data.ts");
const { trainingPreview, validateTrainingDraft } = await vite.ssrLoadModule("/src/game/training.ts");
const store = useGame.getState;
const profile = () => store().profiles[0];
const preview = () => trainingPreview(profile(), store().training.draft);

function setup(t, earned = [2, 1, 1, 2]) {
  const previous = globalThis.localStorage;
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  t.after(() => { globalThis.localStorage = previous; });
  const fighters = ["warrior", "ranger", "wizard", "cleric"].map((classId, index) => ({
    id: classId, classId, name: classId, slot: index + 1, level: 2,
    points: suggestedAllocation(classId), unspent: earned[index], hp: 150,
  }));
  const company = normalizeProfile({
    id: "training-review", name: "Training review", setup: "ready", fighters, credits: 500, pointPool: 0, pointPurchases: 0,
  }, "computer");
  useGame.setState({ screen: "camp", profiles: [company], activeId: company.id, training: null, battle: null, faction: "computer", muted: true });
  store().openTraining();
  assert.equal(store().screen, "training");
  return structuredClone(profile());
}

test("independent drafts across four fighters preview statistics and lock committed allocations", t => {
  const original = setup(t);
  const attributes = ["stamina", "dexterity", "wisdom", "charisma"];
  original.fighters.forEach((fighter, index) => {
    store().selectTrainingFighter(fighter.id);
    assert.equal(store().training.fighterId, fighter.id);
    const attr = attributes[index];
    store().editTrainingPoint(fighter.id, attr, -1);
    assert.equal(preview().fighters[index].points[attr], fighter.points[attr]);
    store().editTrainingPoint(fighter.id, attr, 1);
    assert.equal(preview().fighters[index].points[attr], fighter.points[attr] + 1);
    store().editTrainingPoint(fighter.id, attr, -1);
    assert.equal(preview().fighters[index].points[attr], fighter.points[attr]);
    store().editTrainingPoint(fighter.id, attr, 1);
  });
  store().editTrainingPoint("wizard", "wisdom", 1);
  assert.equal(preview().fighters[2].points.wisdom, original.fighters[2].points.wisdom + 1);
  assert.ok(fighterGearStats(preview().fighters[0]).hp > fighterGearStats(original.fighters[0]).hp);
  assert.ok(fighterGearStats(preview().fighters[1]).dexterity > fighterGearStats(original.fighters[1]).dexterity);
  assert.ok(fighterGearStats(preview().fighters[2]).cast > fighterGearStats(original.fighters[2]).cast);
  assert.ok(fighterGearStats(preview().fighters[3]).heal > fighterGearStats(original.fighters[3]).heal);
  assert.deepEqual(profile(), original);
  store().openCodex();
  store().closeCodex();
  assert.equal(Object.keys(store().training.draft).length, 4);
  store().leaveTraining(true);
  assert.equal(store().screen, "camp");
  assert.equal(store().training, null);
  assert.equal(profile().credits, 500);
  assert.deepEqual(profile().fighters.map(unit => unit.unspent), [1, 0, 0, 1]);
  assert.equal(profile().fighters[0].hp - original.fighters[0].hp,
    fighterGearStats(profile().fighters[0]).hp - fighterGearStats(original.fighters[0]).hp);
  const saved = loadSave().profiles[0];
  assert.deepEqual(saved.fighters.map(unit => unit.points), profile().fighters.map(unit => unit.points));
  assert.equal(loadSave().muted, true);
});

test("purchases retain their approved prices and aren't refunded by reset or discard", t => {
  const original = setup(t, [0, 0, 0, 0]);
  store().buyPoint();
  store().buyPoint();
  assert.equal(profile().credits, 500 - pointCost(1) - pointCost(2));
  assert.equal(profile().pointPool, 2);
  store().editTrainingPoint("warrior", "strength", 1);
  store().editTrainingPoint("cleric", "charisma", 1);
  store().editTrainingPoint("wizard", "wisdom", 1);
  assert.equal(preview().pool, 0);
  assert.equal(store().training.draft.wizard, undefined);
  store().editTrainingPoint("warrior", "strength", -1);
  assert.equal(preview().pool, 1);
  store().resetTrainingPoints();
  assert.equal(preview().pool, 2);
  store().editTrainingPoint("ranger", "dexterity", 1);
  store().leaveTraining(false);
  assert.equal(store().screen, "camp");
  assert.deepEqual(profile().fighters, original.fighters);
  assert.equal(profile().pointPool, 2);
  assert.equal(profile().pointPurchases, 2);
  store().openTraining();
  store().editTrainingPoint("ranger", "dexterity", 1);
  store().leaveTraining(true);
  assert.equal(profile().pointPool, 1);
  const locked = profile().fighters[1].points.dexterity;
  const ledger = serializeSave(store().profiles, profile().id, true, "computer");
  assert.equal(store().importSave(ledger), null);
  store().openProfile(profile().id);
  store().openTraining();
  store().editTrainingPoint("ranger", "dexterity", -1);
  assert.equal(preview().fighters[1].points.dexterity, locked);
  assert.equal(profile().pointPool, 1);
});

test("invalid drafts and a failed save leave the company and draft untouched", t => {
  const original = setup(t);
  assert.equal(validateTrainingDraft(profile(), { warrior: { stamina: -1 } }), undefined);
  assert.equal(validateTrainingDraft(profile(), { warrior: { stamina: 100 } }), undefined);
  store().editTrainingPoint("warrior", "stamina", 1);
  const draft = structuredClone(store().training.draft);
  globalThis.localStorage.setItem = () => { throw new Error("Storage full"); };
  store().leaveTraining(true);
  assert.equal(store().screen, "training");
  assert.match(store().notice, /Could not save/);
  assert.deepEqual(store().training.draft, draft);
  assert.deepEqual(profile(), original);
});
