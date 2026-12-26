import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const items = await vite.ssrLoadModule("/src/game/items.ts");
const data = await vite.ssrLoadModule("/src/game/data.ts");
const { applyVictory } = await vite.ssrLoadModule("/src/game/progress.ts");
const { receiveGear, installGear, fighterWithEquipment } = await vite.ssrLoadModule("/src/game/equipment.ts");
const { normalizeProfile, serializeSave, loadSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { GEAR, gearById, eligibleGearForFaction, pickRewardGear, pickTreasureGear, preferUnownedGear } = items;
const roster = ["warrior", "ranger", "wizard", "cleric"];
const all = data.CLASS_LIST.map(({ id }) => id);
const slots = ["head", "weapon", "chest", "legs", "feet", "finger"];
const expansion = GEAR.filter((item) => item.expansionLine);
const lines = {
  bastion: ["computer", ["warrior", "paladin"], [3, 0, 5, 3, 2, 0], ["s2", "s2 x1 m5", "s3", "s2", "s2", "s4"]],
  everliving: ["computer", all, [1, 0, 2, 1, 1, 0], ["f2", "f2 s1", "f2 s1", "f2", "f2", "f3 s1"]],
  wellspring: ["computer", all, [1, 0, 2, 1, 1, 0], ["o1 i1", "o2 r3", "o2", "o2", "o1 i1", "o2 i2"]],
  lightbringer: ["computer", ["cleric", "shamon"], [1, 0, 2, 1, 1, 0], ["c1 i1", "c2", "c1 s1", "c1 i1", "c1 o1", "c2 i1"]],
  bloodreaver: ["bandit", ["warrior", "paladin", "rogue", "ranger"], [1, 0, 2, 1, 1, 0], ["x3", "x3 m5", "x3", "x3", "x2", "x4"]],
  nightstalker: ["bandit", all, [1, 0, 2, 1, 1, 0], ["d3", "d3 x1 m4", "d3", "d3", "d3", "d5"]],
  windrunner: ["bandit", all, [1, 0, 2, 1, 1, 0], ["a2", "a2 m4", "a3", "a2 s1", "a3", "a4"]],
  spellthief: ["bandit", ["ranger", "wizard", "necromancer", "cleric", "shamon"], [1, 0, 2, 1, 1, 0], ["w2", "w3 r5", "w3", "w2", "w2", "w4"]],
};
const attributes = { s: "stamina", f: "fortitude", x: "strength", d: "dexterity", a: "agility", w: "wisdom", o: "focus", c: "charisma", i: "intelligence" };

function withRandom(random, run) {
  const original = Math.random;
  Math.random = random;
  try { return run(); }
  finally { Math.random = original; }
}

function makeFighter(classId, slot = 1) {
  return { id: classId, name: classId, classId, slot, hp: 300, mana: 0, level: 2, unspent: 5, points: data.suggestedAllocation(classId) };
}

test("all expansion lines have six correctly specified, uniquely identified items", () => {
  assert.equal(expansion.length, 48);
  assert.equal(new Set(GEAR.map((item) => item.id)).size, GEAR.length);
  assert.deepEqual([...new Set(expansion.map((item) => item.expansionLine))].sort(), Object.keys(lines).sort());
  for (const [line, [faction, classes, armor, bonuses]] of Object.entries(lines)) {
    const members = expansion.filter((item) => item.expansionLine === line);
    assert.deepEqual(members.map((item) => item.slot), slots);
    for (const [index, item] of members.entries()) {
      assert.equal(item.id, item.name.toLowerCase().replaceAll(" ", "-"));
      assert.match(item.id, /^[a-z]+(?:-[a-z]+)+$/);
      assert.equal(item.dropLevel, [1, 1, 2, 2, 2, 3][index]);
      assert.equal(item.rarity, index === 5 ? "uncommon" : "common");
      assert.equal(item.sellPrice, index === 5 ? 150 : 75);
      assert.equal(item.armor, armor[index]);
      assert.deepEqual(item.factions, [faction]);
      assert.deepEqual([...item.allowedClasses].sort(), [...classes].sort());
      assert.deepEqual(items.gearSlots(item), [item.slot]);
      const entries = bonuses[index].split(" ").map(([code, count]) => [code, Number(count)]);
      assert.deepEqual(item.attributes, Object.fromEntries(entries.filter(([code]) => attributes[code]).map(([code, count]) => [attributes[code], count])));
      const direct = entries.find(([code]) => code === "r" || code === "m");
      assert.equal(item.damageType, direct ? direct[0] === "r" ? "ranged" : "melee" : undefined);
      assert.equal(item.damage, direct?.[1]);
    }
  }
});

test("seeded reward selections reach all items with equal eligible line weights", () => {
  for (const faction of ["computer", "bandit"]) {
    let seed = 271828;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const counts = {};
    const lineCounts = {};
    let legacy = 0;
    const levels = [1, 2, 3, 5, 10];
    const pools = levels.map((level) => eligibleGearForFaction(faction, roster, level));
    withRandom(random, () => {
      for (let i = 0; i < 20000; i++) {
        const tier = i % levels.length;
        const pick = pickRewardGear(pools[tier], levels[tier], levels[tier] === 10 ? 1 : 2, levels[tier] === 10 ? 2 : 1);
        assert.ok(pick.factions.includes(faction));
        assert.ok(pick.allowedClasses.some((id) => roster.includes(id)));
        assert.ok((pick.dropLevel ?? 1) <= levels[tier]);
        if (pick.expansionLine) {
          counts[pick.id] = (counts[pick.id] ?? 0) + 1;
          lineCounts[pick.expansionLine] = (lineCounts[pick.expansionLine] ?? 0) + 1;
        } else legacy++;
      }
    });
    assert.ok(legacy > 9600 && legacy < 10400);
    for (const item of expansion.filter((item) => item.factions.includes(faction))) assert.ok(counts[item.id] > 0, item.id);
    for (const count of Object.values(lineCounts)) assert.ok(Math.abs(count / (20000 - legacy) - 0.25) < 0.025);
    console.log(JSON.stringify({ faction, selections: 20000, legacy, expansion: 20000 - legacy, lineCounts, counts }));
  }
});

test("empty pools, prior ownership, merchant stock and unrelated factions retain their eligibility and fallback", () => {
  const reward = eligibleGearForFaction("computer", ["wizard"], 1);
  assert.ok(!reward.some((item) => ["bastion", "lightbringer"].includes(item.expansionLine)));
  const legacy = reward.filter((item) => !item.expansionLine);
  const newer = reward.filter((item) => item.expansionLine);
  assert.deepEqual(eligibleGearForFaction("computer", ["wizard"], 1, "merchant"), legacy);
  assert.deepEqual(preferUnownedGear(reward, legacy.map((item) => item.id)), newer);
  assert.deepEqual(preferUnownedGear(reward, reward.map((item) => item.id)), reward);
  assert.equal(pickRewardGear([], 1), undefined);
  assert.ok(pickRewardGear(newer, 1).expansionLine);
  for (const faction of ["goblin", "undead"]) {
    const pool = eligibleGearForFaction(faction, all, 10);
    assert.ok(pool.every((item) => !item.expansionLine));
    for (const roll of [0, 0.14, 0.5, 0.999]) {
      assert.equal(withRandom(() => roll, () => pickRewardGear(pool, 10)), withRandom(() => roll, () => pickTreasureGear(pool, 10)));
    }
  }
});

function treeNodes(current) {
  return Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    return level === current.level ? current : { id: `room-${level}`, kind: level === 10 ? "boss" : "fight", level, links: [] };
  });
}

test("Standard and Ascension rewards route through expansion choices without duplicate offers", () => {
  for (const faction of ["computer", "bandit"]) {
    for (const ascensionLevel of [undefined, 1]) {
      for (const kind of ["fight", "elite", "boss"]) {
        const level = kind === "boss" ? 10 : 4;
        const profile = normalizeProfile({
          id: "test", name: "Test", setup: "ready", room: level,
          fighters: roster.map((classId, index) => makeFighter(classId, index + 1)),
          runTree: { faction, ascensionLevel, currentNodeId: "current", currentLevel: level, completedNodeIds: [], nodes: treeNodes({ id: "current", kind, level, links: [] }) },
        }, faction);
        const result = withRandom(() => 0, () => applyVictory(profile, profile.fighters.map(data.allyFromFighter), 0, faction));
        const choices = kind !== "boss" ? result.equipmentChoices
          : ascensionLevel ? result.profile.runTree.ascensionReward.choices : [result.profile.bossReward.itemId];
        assert.equal(choices.length, kind === "boss" ? 1 : 2);
        assert.equal(new Set(choices).size, choices.length);
        assert.ok(choices.every((id) => gearById(id).expansionLine && gearById(id).factions.includes(faction)));
      }
    }
  }
});

test("mixed gear follows class multipliers, displacement, resource caps and save validation", () => {
  const fighter = { ...makeFighter("warrior"), equipment: { weapon: "wood-hammer", chest: "woodland-cowel" } };
  const profile = normalizeProfile({ id: "test", name: "Test", setup: "ready", fighters: [fighter], itemStash: ["windrunner-ring", "tungsten-ring"],
    runTree: { faction: "computer", currentLevel: 1, currentNodeId: "r", completedNodeIds: ["r"], standardGearReward: ["bastion-breastplate", "wood-hammer"],
      nodes: treeNodes({ id: "r", level: 1, kind: "fight", links: [], rewardItemId: "everliving-ring" }) },
  }, "computer");
  const installed = receiveGear(profile, gearById("bastion-warhammer"), fighter.id);
  assert.equal(installed.fighters[0].equipment.weapon, "bastion-warhammer");
  assert.ok(installed.itemStash.includes("wood-hammer"));
  assert.equal(installed.fighters[0].mana, 0);
  const after = data.allyFromFighter(installed.fighters[0]);
  const before = data.allyFromFighter(profile.fighters[0]);
  assert.equal(after.maxHp - before.maxHp, 140);
  assert.equal(after.melee - before.melee, 9);
  assert.equal(receiveGear(profile, gearById("spellthief-staff"), fighter.id), null);
  const swap = installGear(installed.fighters[0].equipment, gearById("everliving-circlet"), "head");
  assert.deepEqual(swap.displaced, ["woodland-cowel"]);
  const restored = fighterWithEquipment(installed.fighters[0], fighter.equipment);
  assert.equal(restored.hp, profile.fighters[0].hp);
  assert.equal(restored.mana, 0);
  const serialized = serializeSave([{ ...profile, ...installed }], profile.id, false, "computer");
  const originalStorage = globalThis.localStorage;
  try {
    globalThis.localStorage = { getItem: () => serialized };
    const [saved] = loadSave().profiles;
    assert.equal(saved.fighters[0].equipment.weapon, "bastion-warhammer");
    assert.deepEqual(saved.itemStash, installed.itemStash);
    assert.deepEqual(saved.runTree.standardGearReward, profile.runTree.standardGearReward);
    assert.equal(saved.runTree.nodes[0].rewardItemId, "everliving-ring");
  } finally {
    globalThis.localStorage = originalStorage;
  }
});

test("specialization and mixed builds feed the existing combat formulas", () => {
  const equipped = (classId, attribute, ids) => {
    const fighter = makeFighter(classId);
    fighter.points[attribute] += 5;
    fighter.equipment = Object.fromEntries(ids.map((id) => [gearById(id).slot, id]));
    return data.allyFromFighter(fighter);
  };
  const fullLine = (line) => expansion.filter((item) => item.expansionLine === line).map((item) => item.id);
  const wellspring = equipped("wizard", "wisdom", fullLine("wellspring"));
  assert.equal(data.underlyingRecovery(wellspring, "mana"), 32);
  assert.deepEqual(data.oldTobyRecovery(wellspring), { installment: 96, recurring: 48, followups: 3 });
  assert.equal(data.windManaRestoration(wellspring), 96);
  const lightbringer = equipped("cleric", "charisma", fullLine("lightbringer"));
  assert.equal(data.directMendPower(lightbringer, 2), 484);
  const nightstalker = equipped("rogue", "strength", fullLine("nightstalker"));
  assert.equal(nightstalker.dexterity, 156);
  const immortal = equipped("warrior", "stamina", ["bastion-greathelm", "bastion-warhammer", "bastion-breastplate", "everliving-leggings", "everliving-boots", "windrunner-ring"]);
  assert.deepEqual([immortal.maxHp, immortal.armor, data.underlyingRecovery(immortal, "hp"), immortal.blockPower], [1400, 10, 18, 55]);
  const executioner = equipped("rogue", "strength", ["nightstalker-hood", "bloodreaver-axe", "bloodreaver-harness", "bloodreaver-legguards", "nightstalker-boots", "nightstalker-ring"]);
  assert.deepEqual([executioner.dexterity, executioner.armor, data.cardDamagePower(executioner, "backstab", 2)], [102, 5, 466]);
  const artillery = equipped("wizard", "wisdom", ["wellspring-cowl", "spellthief-staff", "spellthief-robes", "wellspring-leggings", "wellspring-slippers", "spellthief-ring"]);
  assert.deepEqual([artillery.maxMana, data.underlyingRecovery(artillery, "mana"), data.cardDamagePower(artillery, "ranged", 1)], [1330, 20, 213]);
  const guardian = equipped("cleric", "charisma", ["lightbringer-mitre", "lightbringer-scepter", "windrunner-tunic", "wellspring-leggings", "windrunner-boots", "windrunner-ring"]);
  assert.deepEqual([guardian.maxMana, guardian.blockPower, guardian.healPower], [575, 128, 340]);
});
