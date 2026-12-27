import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
const random = Math.random;
try {
  const { simulateRound } = await vite.ssrLoadModule("/src/game/combat.ts");
  const { COMBAT_OUTCOME_RULES, exceptionalChance } = await vite.ssrLoadModule("/src/game/combatOutcomes.ts");
  const { measurements } = await vite.ssrLoadModule("/src/game/combatMeasurements.ts");
  const { allyFromFighter, suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
  let seed = 713509;
  Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  for (const [classId, kind, dexterity] of [
    ["warrior", "melee", 18], ["wizard", "ranged", 36], ["rogue", "backstab", 120],
    ["wizard", "scorching-wave", 366], ["cleric", "mend", 18],
  ]) {
    const actor = {
      ...allyFromFighter({ id: classId, classId, name: classId, slot: 1, level: 3, hp: 500, points: suggestedAllocation(classId) }),
      hp: 500, maxHp: 1000, mana: 500, maxMana: 500, melee: 120, cast: 150, healPower: 160, dexterity,
    };
    const foes = Array.from({ length: kind === "scorching-wave" ? 2 : 1 }, (_, index) => ({
      ...actor, id: `foe-${index}`, side: "enemy", classId: null, slot: index + 1,
      hp: 5000, maxHp: 5000, melee: 0, cast: 0, healPower: 0, armor: 30, barrier: 25, ai: "strike",
    }));
    const uses = 100_000 / foes.length;
    const assignment = [{ fighterId: actor.id, card: { uid: "sample", kind, no: 1, rank: 3 } }];
    const counts = { normal: 0, bonus: 0, critical: 0, legendary: 0 };
    const probability = exceptionalChance(dexterity);
    for (let i = 0; i < uses; i++) {
      const result = simulateRound([actor], foes, assignment, {}, {}, 1, 1);
      const resolved = result.events.filter(event => event.sourceId === actor.id && (event.damageOutcome || event.healingOutcome));
      assert.equal(resolved.length, foes.length);
      for (const event of resolved) {
        const tier = (event.damageOutcome ?? event.healingOutcome).tier;
        const rolls = event.updates.flatMap(measurements).filter(entry => entry.key === "roll");
        assert.equal(rolls.length, 1);
        assert.equal(rolls[0].tier, tier);
        assert.equal(rolls[0].chance, probability);
        counts[tier]++;
      }
    }
    const chances = { normal: 1 - probability };
    for (const [tier, value] of Object.entries(COMBAT_OUTCOME_RULES.exceptional)) chances[tier] = probability * value.share;
    const expected = Object.fromEntries(Object.entries(chances).map(([tier, p]) => [tier, p * 100_000]));
    for (const [tier, p] of Object.entries(chances)) {
      assert.ok(Math.abs(counts[tier] - expected[tier]) <= 5 * Math.sqrt(100_000 * p * (1 - p)), `${kind} ${tier} outside five standard deviations`);
    }
    console.log(JSON.stringify({ kind, dexterity, total: 100_000, expected, observed: counts }));
  }
} finally {
  Math.random = random;
  await vite.close();
}
