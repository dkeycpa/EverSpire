import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false } });
after(() => server.close());
const { ordinaryBounds, exceptionalChance, rollCombatOutcome } = await server.ssrLoadModule("/src/game/combatOutcomes.ts");
const { resolveDrawnAgony, simulateRound } = await server.ssrLoadModule("/src/game/combat.ts");
const { allyFromFighter, CLASSES, emptyBackpack, MANA_COST, suggestedAllocation } = await server.ssrLoadModule("/src/game/data.ts");

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}

function rolls(values, action) {
  const original = Math.random;
  let index = 0;
  Math.random = () => values[index++] ?? 0.99;
  try {
    return action();
  } finally {
    Math.random = original;
  }
}

function fighter(classId = "warrior", overrides = {}) {
  return {
    ...allyFromFighter({ id: classId, classId, name: classId, slot: 1, level: 1, hp: 100,
      points: suggestedAllocation(classId), backpack: emptyBackpack() }),
    hp: 500, maxHp: 1000, mana: 200, maxMana: 200, recovery: 0, manaRegen: 0,
    melee: 100, cast: 100, healPower: 100, dexterity: 200, ...overrides,
  };
}

function foe(overrides = {}) {
  return fighter("warrior", {
    id: "foe", name: "Foe", side: "enemy", classId: null, ai: "strike",
    hp: 1000, maxHp: 1000, melee: 0, armor: 0, ...overrides,
  });
}

function play(actor, kind, enemies = [foe()], options = {}) {
  return simulateRound([actor, ...(options.allies ?? [])], enemies, [
    { fighterId: actor.id, card: { uid: "card", kind, rank: 1, no: 1 } },
  ], {}, {}, 1, 1, 0, {}, options.gifts ?? {}, 1, 1, 1, options.level);
}

test("ordinary bounds match calibration, narrow smoothly, and handle extreme inputs", () => {
  const rogue = ordinaryBounds(144, 144, 6, true);
  near(rogue.low, 50.7128275862069);
  near(rogue.high, 94.18096551724139);
  const warrior = ordinaryBounds(3729, 678, 366, true);
  near((warrior.low + warrior.high) / 2 * (1 + 0.73 * exceptionalChance(366)), 3399.732, 0.1);
  for (const dexterity of [0, 25, 50, 99.999, 100, 100.001, 200, Number.MAX_VALUE]) {
    const range = ordinaryBounds(100, 100, dexterity, false);
    near((range.low + range.high) / 2, 100);
  }
  assert.ok(ordinaryBounds(100, 100, 99.999, true).low < ordinaryBounds(100, 100, 100, true).low);
  assert.ok(ordinaryBounds(100, 100, 100, true).low < ordinaryBounds(100, 100, 100.001, true).low);
  assert.deepEqual(ordinaryBounds(-1, -3, -9, true), { low: 0, high: 0 });
  assert.deepEqual(ordinaryBounds(100, 0, Number.MIN_VALUE, true), { low: 95, high: 95 });
  assert.ok(Number.isFinite(rollCombatOutcome(Number.MAX_VALUE, Number.MAX_VALUE, Number.MAX_VALUE, "centered", () => 0.99).total));
});

test("outcomes use a single selection, exact thresholds, and calibrated probabilities", () => {
  const c = exceptionalChance(200);
  near(c, 0.18);
  assert.equal(exceptionalChance(1225), 1);
  assert.equal(exceptionalChance(1e300), 1);
  assert.equal(exceptionalChance(-5), 0.02);
  for (const [input, tier, total] of [[0, "bonus", 150], [c * 0.8, "critical", 250], [c * 0.98, "legendary", 400], [c, "normal", 100]]) {
    let draws = 0;
    const event = rollCombatOutcome(100, 100, 200, "centered", () => draws++ === 0 ? 0.5 : input);
    assert.equal(draws, 2);
    assert.equal(event.tier, tier);
    near(event.total, total);
  }
  let seed = 1337;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const tiers = { normal: 0, bonus: 0, critical: 0, legendary: 0 };
  const count = 300_000;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const event = rollCombatOutcome(100, 100, 200, "centered", random);
    tiers[event.tier]++;
    total += event.total;
  }
  for (const [tier, p] of Object.entries({ normal: 0.82, bonus: 0.144, critical: 0.0324, legendary: 0.0036 })) {
    near(tiers[tier] / count, p, 0.003);
  }
  near(total / count, 113.14, 0.3);
});

test("all eight equipped fighter classes roll melee and ranged attacks", () => {
  for (const classId of Object.keys(CLASSES)) {
    const equipped = allyFromFighter({ id: classId, classId, name: classId, slot: 1, level: 1,
      hp: 600, points: suggestedAllocation(classId), backpack: emptyBackpack(), equipment: { finger: "bandit-guild-ring" } });
    assert.equal(equipped.dexterity, (1 + suggestedAllocation(classId).dexterity + 5) * 6);
    for (const kind of ["melee", "ranged"]) {
      const result = rolls(kind === "melee" ? [0.5, 0] : [0], () => play({ ...equipped, mana: 200, maxMana: 200 }, kind));
      const hit = result.events.find(event => event.damageOutcome);
      assert.ok(hit, `${classId} ${kind} resolved`);
      assert.equal(hit.damageOutcome.tier, "bonus", classId);
      assert.equal(hit.amount, hit.damageOutcome.ordinary + hit.damageOutcome.additional);
      assert.equal(result.plays.length, 1);
    }
  }
  const fallback = rolls([0.5, 0.99], () => play(fighter("warrior", { id: "fallback", classId: null }), "ranged"));
  assert.ok(fallback.events.some(event => event.damageOutcome?.totalPotential === 100));
});

test("mitigation, overkill, and missed strikes apply once with reconciled components", () => {
  const actor = fighter();
  const target = foe({ hp: 120, armor: 30, barrier: 50 });
  const round = rolls([0.178], () => play(actor, "ranged", [target]));
  const [hit] = round.events.filter(event => event.damageOutcome);
  assert.deepEqual(hit.damageOutcome, { tier: "legendary", ordinaryPotential: 100, totalPotential: 400, ordinary: 20, additional: 100 });
  assert.equal(hit.absorbed, 80);
  assert.equal(hit.amount, 120);
  assert.equal(round.enemies[0].alive, false);
  assert.equal(round.enemies[0].hp, 0);
  assert.equal(target.hp, 120);
  assert.equal(round.allies[0].mana, actor.mana - MANA_COST.ranged);
  assert.equal(round.plays.length, 1);
  const miss = rolls([0, 0.178], () => play(actor, "ranged", [foe({ goblin: { smokeTurns: 1 } })]));
  assert.ok(miss.events.some(event => event.missed));
  assert.ok(!miss.events.some(event => event.damageOutcome));
});

test("Scorching Wave keeps one grouped event per foe, separate outcomes and one mana charge", () => {
  const actor = fighter("wizard");
  const result = rolls([0, 0.178], () => play(actor, "scorching-wave", [foe(), foe({ id: "back", slot: 2 })]));
  const hits = result.events.filter(event => event.damageOutcome);
  assert.deepEqual(hits.map(hit => [hit.amount, hit.damageOutcome.tier, hit.withPreviousHit]), [
    [165, "bonus", undefined], [200, "legendary", true],
  ]);
  assert.equal(result.allies[0].mana, actor.mana - MANA_COST["scorching-wave"]);
  assert.equal(result.plays.length, 1);
});

test("Frailty applies to exceptional direct healing, while caps and Mend echoes keep their rules", () => {
  const actor = fighter("cleric", { hp: 790 });
  const round = rolls([0.178], () => play(actor, "mend", undefined, { level: 9 }));
  const heal = round.events.find(event => event.healingOutcome);
  assert.equal(heal.amount, 210);
  assert.deepEqual(heal.healingOutcome, { tier: "legendary", ordinaryPotential: 75, totalPotential: 300, ordinary: 75, additional: 135 });
  assert.equal(round.allies[0].mendEchoes[0].amount, 38);
  assert.equal(round.plays.length, 1);
  const next = simulateRound([{ ...round.allies[0], hp: 700 }], [foe()], [], {}, {}, 1, 2);
  assert.ok(!next.events.some(event => event.healingOutcome));
  assert.equal(next.events.find(event => event.kind === "heal")?.amount, 38);
  for (const kind of ["melee", "block"]) {
    const p = fighter("paladin", { blockPower: 100 });
    const result = rolls(kind === "melee" ? [0.5, 0, 0.5, 0.178] : [0.5, 0.178], () => play(p, kind));
    const event = result.events.find(e => e.healingOutcome);
    assert.equal(event.healingOutcome.tier, "legendary");
    assert.equal(event.healingOutcome.totalPotential, 400);
    assert.equal(result.plays.length, 1);
    if (kind === "block") assert.equal(event.amount, 100);
  }
});

test("Mend snapshots three equal pre-cap installments through a save round trip", () => {
  const healer = fighter("cleric", { hp: 999, healPower: 529 });
  const mend = rolls([0.95], () => play(healer, "mend"));
  const initial = mend.events.find(event => event.healingOutcome);
  assert.equal(initial.healingOutcome.ordinaryPotential, 529);
  assert.equal(initial.amount, 1);
  assert.equal(mend.allies[0].mendEchoes[0].amount, 265);
  let restored = JSON.parse(JSON.stringify(mend.allies));
  for (let round = 2; round <= 4; round++) {
    restored[0].hp = 500;
    const tick = simulateRound(restored, [foe()], [], {}, {}, 1, round);
    assert.equal(tick.events.find(event => event.kind === "heal").amount, 265);
    assert.ok(!tick.events.some(event => event.healingOutcome));
    restored = tick.allies;
  }
  assert.equal(restored[0].mendEchoes.length, 0);
});

test("linked blood healing, transfers, revival and automatic Graft keep their existing calculations", () => {
  const actor = fighter("necromancer");
  const blood = rolls([0.178], () => play(actor, "take-blood", [foe({ hp: 120, armor: 50 })], { level: 4 }));
  assert.equal(blood.events.find(event => event.damageOutcome).amount, 120);
  const life = blood.events.find(event => event.kind === "heal");
  assert.equal(life.amount, 180);
  assert.equal(life.healingOutcome, undefined);

  const target = fighter("warrior", { slot: 2, hp: 100 });
  const given = play(actor, "give-blood", undefined, { allies: [target], gifts: { [actor.id]: target.id } });
  assert.equal(given.events.find(event => event.kind === "heal").amount, 200);
  assert.equal(given.events.find(event => event.kind === "heal").updates.find(unit => unit.id === actor.id).hp, 400);
  assert.ok(!given.events.some(event => event.healingOutcome));
  const raised = play(fighter("cleric"), "resurrect", undefined, { allies: [{ ...target, hp: 0, alive: false }] });
  assert.equal(raised.events.find(event => event.avatarAction === "resurrect").amount, 500);
  assert.ok(!raised.events.some(event => event.healingOutcome));
  const graft = rolls([0.178], () => play(actor, "ranged", undefined, { allies: [target] }));
  assert.ok(graft.events.some(event => event.kind === "heal" && event.amount === 100 && !event.healingOutcome));
});

test("enemy strikes and Curse of Agony cannot roll exceptional effects", () => {
  const actor = fighter("warrior", { hp: 100, armor: 0 });
  const enemy = foe({ melee: 200, dexterity: 1225 });
  const round = rolls([0, 0], () => simulateRound([actor], [enemy], []));
  assert.equal(round.allies[0].alive, false);
  assert.ok(!round.events.some(event => event.damageOutcome));
  const curse = resolveDrawnAgony([{ ...actor, barrier: 40 }], [{ kind: "curse-of-agony", curseDamage: 200 }], () => 0);
  assert.equal(curse.allies[0].alive, false);
  assert.equal(curse.events.at(-1).absorbed, 40);
  assert.ok(!curse.events.some(event => event.damageOutcome));
});


test("Backstab buys a dependable doubled hit while Grappling keeps variable half-power damage", () => {
  const target = foe({ slot: 2 });
  for (const [classId, kind, base] of [["rogue", "backstab", 200], ["warrior", "grappling", 50]]) {
    const actor = fighter(classId);
    const round = rolls(kind === "backstab" ? [0] : [0.5, 0], () => play(actor, kind, [target]));
    const hits = round.events.filter(event => event.damageOutcome);
    assert.equal(hits.length, 1);
    const { low, high } = ordinaryBounds(base, actor.melee, actor.dexterity, true);
    assert.equal(hits[0].amount, Math.round(1.5 * (kind === "backstab" ? base : (low + high) / 2)));
    if (kind === "backstab") assert.equal(round.allies[0].mana, actor.mana - MANA_COST.backstab);
    assert.equal(round.plays.length, 1);
    if (kind === "grappling") {
      assert.ok(round.events.some(event => event.kind === "info" && event.text.includes("stunned")));
      assert.equal(round.enemies[0].slot, 1);
    }
  }
});


test("fixed ordinary effects consume only the tier roll and never fall below base before target limits", () => {
  for (const dex of [0, 54, 200, 1225]) {
    let draws = 0;
    const result = rollCombatOutcome(100, 100, dex, "fixed", () => { draws++; return 0.99; });
    assert.equal(draws, 1);
    assert.equal(result.ordinary, 100);
    assert.ok(result.total >= 100);
  }
  const paladin = fighter("paladin", { blockPower: 100 });
  const taunt = rolls([0.99], () => play(paladin, "taunt"));
  assert.equal(taunt.events.find(event => event.healingOutcome).healingOutcome.ordinaryPotential, 100);
  assert.equal(taunt.allies[0].mana, paladin.mana - MANA_COST.taunt);
  const block = rolls([0, 0.99], () => play(paladin, "block"));
  assert.ok(block.events.find(event => event.healingOutcome).healingOutcome.ordinaryPotential < 100);
  assert.equal(block.allies[0].mana, paladin.mana);
});

test("mana exhaustion leaves variable melee available and rank-scaled ranged attacks remain fixed", () => {
  const wizard = fighter("wizard", { characterLevel: 3, mana: 0 });
  const dryRanged = play(wizard, "ranged", undefined, { level: 8 });
  assert.ok(!dryRanged.events.some(event => event.damageOutcome));
  assert.equal(dryRanged.allies[0].mana, 0);
  const free = rolls([0.3, 0.99], () => play(wizard, "melee", undefined, { level: 8 }));
  const melee = free.events.find(event => event.damageOutcome);
  assert.ok(melee.amount > 0 && melee.damageOutcome.ordinaryPotential < 100);
  assert.equal(free.allies[0].mana, 0);

  const ready = { ...wizard, mana: 200 };
  const paid = rolls([0.99], () => simulateRound([ready], [foe()], [
    { fighterId: ready.id, card: { uid: "ranked", kind: "ranged", rank: 3, no: 1 } },
  ]));
  assert.equal(paid.events.find(event => event.damageOutcome).damageOutcome.ordinaryPotential, 120);
  assert.equal(paid.allies[0].mana, 140);
});
