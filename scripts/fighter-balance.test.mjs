import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const data = await vite.ssrLoadModule("/src/game/data.ts");
const { grantXp } = await vite.ssrLoadModule("/src/game/progress.ts");
const { normalizeProfile, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");

const fighter = (classId, points = data.suggestedAllocation(classId)) => ({
  id: classId, classId, name: classId, level: 1, points, hp: 100, mana: 0, unspent: 0, xp: 0,
});

test("every class starts with a 20-point suggestion and gains five points for each completed experience level", () => {
  assert.equal(data.STARTING_POINTS, 20);
  for (const { id } of data.CLASS_LIST) assert.equal(data.sumPoints(data.suggestedAllocation(id)), 20);
  const original = { ...fighter("rogue"), unspent: 3 };
  const got = grantXp(original, data.xpRequired(1) + data.xpRequired(2));
  assert.deepEqual([got.fighter.level, got.levels, got.points, got.fighter.unspent], [3, 2, 10, 13]);
  assert.deepEqual(got.fighter.points, original.points);
  assert.deepEqual([1, 2, 3].map(data.pointCost), [100, 104, 108]);
});

test("human pool recovery floors independently and enemies and raised corpses retain existing recovery", () => {
  const baseline = data.allyFromFighter(fighter("warrior"));
  const maxima = [100, 250, 499, 500, 750, 999, 1000, 1435, 1500, 2310, 5000, 10000];
  for (const pool of ["hp", "mana"]) {
    assert.deepEqual(maxima.map((n) => data.naturalFighterRecovery(n, pool)), [0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 10, 20]);
    const unit = { ...baseline, maxHp: 2310, maxMana: 1435, recovery: 14, manaRegen: 14 };
    assert.equal(data.underlyingRecovery(unit, pool), pool === "hp" ? 18 : 16);
    for (const overrides of [{ side: "enemy" }, { raisedFromId: "corpse" }]) {
      assert.equal(data.underlyingRecovery({ ...unit, ...overrides }, pool), pool === "hp" ? 60 : 42);
    }
  }
});

test("suggested Cleric Mend remains attribute-driven and benefits from gear and card rank", () => {
  const cleric = fighter("cleric");
  const makeUnit = (options) => data.allyFromFighter({ ...cleric, ...options });
  assert.equal(data.directMendPower(makeUnit(), 1), 160);
  assert.equal(data.directMendPower(makeUnit(), 5), 224);
  assert.equal(data.directMendPower(makeUnit({ equipment: { head: "mercyward-coif" } }), 1), 200);
  assert.ok(data.directMendPower(makeUnit({ points: { ...cleric.points, charisma: 8 } }), 1) > 160);
});

test("legacy allocated, unspent and purchased points survive normalized export without refilling zero mana", () => {
  const original = { ...fighter("warrior", { ...data.emptyPoints(), stamina: 41 }), unspent: 7 };
  const profile = normalizeProfile({ id: "legacy", name: "Legacy", fighters: [original], pointPool: 4, pointPurchases: 11, credits: 222 }, "computer");
  assert.ok(profile);
  assert.equal(profile.pointPurchases, 11);
  assert.equal(profile.pointPool, 4);
  assert.equal(profile.fighters[0].points.stamina, 41);
  assert.equal(profile.fighters[0].unspent, 7);
  assert.equal(profile.fighters[0].mana, 0);
  assert.equal(normalizeProfile({ ...profile, pointPurchases: undefined }, "computer").pointPurchases, 0);
  const exported = serializeSave([profile], profile.id, false, "computer");
  const reloaded = normalizeProfile(JSON.parse(exported).profiles[0], "computer");
  assert.deepEqual(reloaded.fighters[0], profile.fighters[0]);
});

test("linear rank scaling rounds half points once and keeps free actions free", () => {
  for (const [rank, effect, mana] of [[1, 100, 50], [2, 110, 55], [3, 120, 60], [5, 140, 70], [10, 190, 95], [15, 240, 120], [20, 290, 145]]) {
    assert.equal(data.scaledEffect(100, rank), effect);
    assert.equal(data.scaledMana(50, rank), mana);
    assert.equal(data.scaledMana(0, rank), 0);
  }
  assert.equal(data.scaledEffect(55, 2), 61);
  assert.equal(data.scaledMana(25, 2), 28);
});
