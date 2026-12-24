import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { allyFromFighter, CLASSES, ENEMY_CATALOG, makeEncounter, suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
const { encounterContext, tuneEncounterEnemy } = await vite.ssrLoadModule("/src/game/encounter.ts");
const { enemyAbilities, enemyClass, compareCard, recoveryEstimate, appliedEnemyDamage, agonyCardPower } = await vite.ssrLoadModule("/src/game/encyclopedia.ts");
const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");

const card = (kind, rank = 1) => ({ uid: kind, kind, rank, no: 1 });
const unit = (classId, overrides = {}) => ({
  ...allyFromFighter({ classId, name: classId, id: classId, hp: 300, slot: 1, level: 1, points: suggestedAllocation(classId) }),
  mana: 500, maxMana: 500, ...overrides,
});

test("all four catalogs reproduce battle tuning without dealing a roster", () => {
  const counts = { computer: 5, bandit: 15, goblin: 13, undead: 15 };
  for (const faction of Object.keys(counts)) {
    assert.ok(ENEMY_CATALOG[faction](1, 1).length >= counts[faction]);
    for (const [floor, kind] of [[1, "fight"], [6, "elite"], [10, "boss"]]) {
      const context = encounterContext(faction, 4, { level: floor, kind }, 1, true);
      const reference = ENEMY_CATALOG[faction](4, context.room);
      for (const enemy of makeEncounter(4, context.room, faction)) {
        const ref = reference.find(({ name }) => name === enemy.name);
        assert.ok(ref);
        const expected = tuneEncounterEnemy(enemy, context);
        const preview = tuneEncounterEnemy(ref, context);
        for (const key of ["maxHp", "maxMana", "melee", "cast", "healPower", "blockPower"]) assert.equal(preview[key], expected[key]);
        assert.ok(enemyAbilities(preview, faction, 4).length > 0);
      }
      assert.ok(reference.some((enemy) => enemyClass(enemy) === "Boss"));
    }
  }
  const spire = tuneEncounterEnemy(ENEMY_CATALOG.computer(1, 1)[0], encounterContext("computer", 1));
  assert.equal(spire.maxHp, 200);
  assert.equal(spire.melee, 51);
  const spireSummit = encounterContext("computer", 1, { level: 10, kind: "boss" }, 1, true);
  const warden = tuneEncounterEnemy(ENEMY_CATALOG.computer(1, 5).find(({ name }) => name === "Warden"), spireSummit);
  assert.equal(warden.maxHp, 708);
  assert.equal(warden.melee, 132);
});

test("Undead actions reflect conditions and scaled status effects; Curse remains encounter-specific", () => {
  const roster = ENEMY_CATALOG.undead(4, 5);
  const banshee = roster.find(({ name }) => name === "Banshee");
  const wail = enemyAbilities(banshee, "undead", 4).find(({ name }) => name === "Wail");
  assert.equal(wail.damage, 150);
  assert.equal(wail.frequency, "28% per action");
  assert.match(wail.detail, /Fear/);
  const archer = roster.find(({ name }) => name === "Skeletal Archer");
  const volley = enemyAbilities(archer, "undead", 4).find(({ name }) => name === "Bone Volley");
  assert.equal(volley.damage, 390);
  assert.match(volley.detail, /20 Bleed/);
  assert.equal(agonyCardPower(banshee), 68);
  assert.ok(!enemyAbilities(banshee, "undead", 4).some(({ name }) => name.includes("Agony")));
  const soothsayer = ENEMY_CATALOG.goblin(1, 3).find(({ name }) => name.includes("Soothsayer"));
  const infect = enemyAbilities(soothsayer, "goblin", 1).find(({ name }) => name === "Infect");
  assert.equal(infect.frequency, "25% per action");
  assert.match(infect.detail, /20 damage/);
});

test("comparisons take no random draws and never modify equipment, mana, cards or encounter state", () => {
  const enemy = { ...ENEMY_CATALOG.goblin(1, 3)[0], barrier: 50, armor: 20, hp: 150 };
  const fighters = Object.keys(CLASSES).map((id) => unit(id, { melee: 100, cast: 100, healPower: 100, dexterity: 100 }));
  const cards = ["melee", "ranged", "mend", "block", "backstab", "scorching-wave", "take-blood", "give-blood", "resurrect"].map((kind) => card(kind, 3));
  const before = structuredClone({ fighters, cards, enemy });
  const random = Math.random;
  try {
    Math.random = () => { throw new Error("Inspection drew combat entropy"); };
    for (const fighter of fighters) {
      for (const entry of cards) compareCard(fighter, entry, enemy, { level: 10, rank: 3 }, false, true);
      assert.deepEqual(recoveryEstimate(fighter, "mana", 8), { base: 0, average: 0 });
    }
    enemyAbilities(enemy, "goblin", 1, true);
  } finally {
    Math.random = random;
  }
  assert.deepEqual({ fighters, cards, enemy }, before);
});

test("comparison reflects actual rank, gear-adjusted stats, Standard relics, and Ascension rule sets", () => {
  const enemy = { ...ENEMY_CATALOG.computer(1, 1)[0], hp: 1000, maxHp: 1000, armor: 40, barrier: 25 };
  const rogue = unit("rogue", { melee: 100, dexterity: 100, relicRanks: { sword: 10 }, characterLevel: 2 });
  const backstab = compareCard(rogue, card("backstab", 4), enemy, {}, false, true);
  assert.equal(backstab.rank, 2);
  assert.equal(backstab.mana, 110);
  assert.equal(backstab.capacity, 4);
  assert.equal(backstab.damage.min, 231);
  assert.equal(backstab.damage.max, 231);
  assert.ok(Math.abs(backstab.damage.expected - 247.912) < 1e-8);
  assert.ok(Math.abs(backstab.damage.effective - backstab.damage.openingEffective - 25) < 1e-8);
  const ascended = compareCard({ ...rogue, relicRanks: undefined }, card("backstab", 4), enemy, { level: 10, rank: 4 });
  assert.equal(ascended.rank, 4);
  assert.equal(ascended.damage.min, 260);
  const paladin = unit("paladin", { blockPower: 100, healPower: 100, dexterity: 100 });
  for (let level = 0; level <= 10; level++) {
    const block = compareCard(paladin, card("block"), enemy, { level });
    assert.equal(block.barrier, level >= 6 ? 75 : 100);
    assert.ok(Math.abs(block.healing.ordinary - (level >= 4 ? 75 : 100)) < 0.04);
  }
  assert.equal(appliedEnemyDamage(100, { armor: 100 }, 20), 30);
  const built = { classId: "rogue", id: "gear", name: "Gear test", level: 1, slot: 1, hp: 100, points: suggestedAllocation("rogue") };
  const bare = allyFromFighter(built);
  const equipped = allyFromFighter({ ...built, equipment: { weapon: "bandit-dagger", chest: "bandit-leather-garb" } });
  const barePreview = compareCard(bare, card("backstab"), enemy);
  const equippedPreview = compareCard(equipped, card("backstab"), enemy);
  assert.ok(equippedPreview.chance > barePreview.chance);
  assert.ok(equippedPreview.damage.min > barePreview.damage.min);
  assert.ok(appliedEnemyDamage(51, equipped) < appliedEnemyDamage(51, bare));

});

test("deterministic paid attacks, wave spill, and Frailty healing agree with the combat event", () => {
  const primary = { ...ENEMY_CATALOG.computer(1, 1)[0], armor: 20, hp: 1000, maxHp: 1000 };
  const spill = { ...primary, id: "spill", slot: 2 };
  const wizard = unit("wizard", { cast: 200 });
  const cleric = unit("cleric", { healPower: 200, hp: 100, maxHp: 1000 });
  const random = Math.random;
  try {
    Math.random = () => .99;
    const wave = card("scorching-wave");
    const result = simulateRound([wizard], [primary, spill], [{ fighterId: wizard.id, card: wave }], {}, {}, 1, 1);
    for (const target of [primary, spill]) {
      const expectation = compareCard(wizard, wave, target, {}, target === spill);
      const event = result.events.find((entry) => entry.targetId === target.id && entry.sourceId === wizard.id);
      assert.equal(event.amount, appliedEnemyDamage(expectation.damage.min, target));
      assert.equal(event.damageOutcome.tier, "normal");
    }
    const mend = card("mend");
    const treated = simulateRound([cleric], [primary], [{ fighterId: cleric.id, card: mend }], {}, {}, 1, 1, 0, {}, {}, 1, 1, 1, 4);
    const expected = compareCard(cleric, mend, primary, { level: 4, rank: 1 });
    const event = treated.events.find(({ healingOutcome }) => healingOutcome);
    assert.equal(event.amount, expected.healing.min);
    assert.equal(expected.healing.min, 150);
  } finally {
    Math.random = random;
  }
});
