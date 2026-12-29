import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { BODYGUARD, activeBodyguard, establishGuard, signatureUnlocked } = await vite.ssrLoadModule("/src/game/bodyguard.ts");
const { simulateRound, resolveDrawnAgony } = await vite.ssrLoadModule("/src/game/combat.ts");
const { OATH, makeOathEnemies } = await vite.ssrLoadModule("/src/game/eternalOath.ts");
const { makeEliteBoss, COLOSSUS } = await vite.ssrLoadModule("/src/game/eliteBoss.ts");
const d = await vite.ssrLoadModule("/src/game/data.ts");
const { eligibleAscensionCards, ascensionCardOffers, makeAscensionDeck } = await vite.ssrLoadModule("/src/game/ascensionDeck.ts");
const { normalizeProfile, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");
const { beginReportBattle, createCombatReport, foldCombatReport } = await vite.ssrLoadModule("/src/game/combatReport.ts");
const { reconciliation, reportText } = await vite.ssrLoadModule("/src/game/combatReportText.ts");

const party = (classes = ["warrior", "paladin", "cleric", "necromancer"]) => classes.map((classId, i) => ({
  ...d.allyFromFighter({ id: classId, classId, name: classId, slot: i + 1, level: 3, hp: 100, points: d.suggestedAllocation(classId) }),
  hp: 3000, maxHp: 3000, mana: 600, maxMana: 600, armor: 0, barrier: 0, alive: true, recovery: 0, manaRegen: 0,
}));
const enemies = () => makeOathEnemies().slice(0, 1);
const action = (fighterId, kind) => ({ fighterId, card: { uid: `${kind}-${fighterId}`, kind, no: 1, rank: 1 } });
const run = (allies, foes = enemies(), round = 1, plays = [], gifts = {}, aims = {}) =>
  simulateRound(allies, foes, plays, {}, aims, 1, round, 0, {}, gifts);

test("paired associations are exclusive, refreshable, replaceable, and independent of formation and stun", () => {
  const units = party();
  const [a, b, c, d] = units;
  assert.deepEqual(establishGuard(a, a, units, 1, "timed"), []);
  assert.deepEqual(establishGuard(a, b, units, 1, "timed"), [b]);
  assert.deepEqual(establishGuard(b, a, units, 1, "timed"), []);
  assert.deepEqual(establishGuard(c, a, units, 1, "timed"), []);
  assert.deepEqual(establishGuard(c, d, units, 1, "timed"), [d]);
  assert.deepEqual(establishGuard(a, c, units, 2, "timed"), []);
  assert.equal(activeBodyguard(b, units, 2), a);
  [a.slot, b.slot] = [b.slot, a.slot];
  a.stunned = true;
  assert.equal(activeBodyguard(b, units, 2), a);
  establishGuard(a, b, units, 3, "timed");
  assert.deepEqual(b.guard, { protectorId: a.id, duration: "timed", throughRound: 6 });
  establishGuard(c, b, units, 4, "timed");
  assert.equal(activeBodyguard(b, units, 4), c);
  assert.equal(activeBodyguard(d, units, 4), undefined);
  c.alive = false;
  assert.equal(activeBodyguard(b, units, 4), undefined);
});

test("Rogue Bodyguard uses personal armor and barrier, pays once, and expires before the fifth round", () => {
  let allies = party(["rogue", "paladin", "cleric", "necromancer"]);
  allies[0].slot = 2;
  allies[1].slot = 1;
  allies[0].armor = 90;
  allies[0].barrier = 80;
  allies[1].barrier = 60;
  let foe = enemies();
  for (let round = 6; round <= 10; round++) {
    const result = run(allies, foe, round, round === 6 ? [action("rogue", "bodyguard")] : [], { rogue: "paladin" });
    // A two-unit roster is required for invocation, so use the solo Champion as a direct attacker.
    const hits = result.events.filter(event => event.guardRedirect);
    assert.equal(hits.length, round < 10 ? 1 : 0);
    if (round === 6) {
      assert.equal(result.allies[0].mana, 550);
      assert.equal(result.events.filter(event => event.guardApplication).length, 1);
      const hit = hits[0].guardRedirect;
      assert.equal(hit.recipient, "rogue");
      assert.equal(hit.armor, 90);
      assert.equal(hit.barrier, 80);
      assert.equal(result.allies[1].barrier, 30, "only end-of-round barrier decay");
    }
    allies = result.allies;
    foe = result.enemies;
    // Keep a direct attack on every test round; test the boss rotation separately.
    foe[0].oathActions = 0;
  }
  assert.equal(allies[1].guard, undefined);
});

test("invalid uses keep the card, allow no mana expenditure and preserve existing protection", () => {
  const units = party();
  establishGuard(units[0], units[2], units, 1, "timed");
  const result = run(units, enemies(), 1, [action("warrior", "bodyguard"), action("necromancer", "bodyguard")], { warrior: "warrior", necromancer: "warrior" });
  assert.deepEqual(result.retainedCards.sort(), ["bodyguard-necromancer", "bodyguard-warrior"]);
  assert.ok(result.allies.every(unit => unit.mana === 600));
  assert.equal(result.allies[2].guard?.protectorId, "warrior");
  assert.ok(!result.plays.some(play => play.kind === "bodyguard"));
});

for (const classId of Object.keys(d.CLASSES)) {
  test(`${classId} can play Bodyguard with 50 MP and cannot play it with 49 MP`, () => {
    const recipient = classId === "cleric" ? "rogue" : "cleric";
    const allies = party([recipient, classId]);
    allies[1].mana = allies[1].maxMana = 50;
    const plays = [action(classId, "bodyguard")];
    const targets = { [classId]: recipient };
    assert.ok(d.cardUsableBy(BODYGUARD.card, classId));
    const result = run(allies, enemies(), 1, plays, targets);
    assert.equal(result.allies[0].guard?.protectorId, classId);
    assert.equal(result.allies[1].mana, 0);
    assert.equal(result.retainedCards.length, 0);

    allies[1].mana = allies[1].maxMana = 49;
    const rejected = run(allies, enemies(), 1, plays, targets);
    assert.equal(rejected.allies[0].guard, undefined);
    assert.equal(rejected.allies[1].mana, 49);
    assert.deepEqual(rejected.retainedCards, [plays[0].card.uid]);
  });
}

test("a Necromancer absorbs a redirected hit and later heals through Take Blood", () => {
  const allies = party(["rogue", "necromancer"]);
  const guarded = run(allies, enemies(), 1, [action("necromancer", "bodyguard")], { necromancer: "rogue" });
  const hit = guarded.events.find(event => event.guardRedirect).guardRedirect;
  assert.equal(hit.protectorId, "necromancer");
  assert.ok(hit.actual > 0);
  const blood = run(guarded.allies, guarded.enemies, 2, [action("necromancer", "take-blood")]);
  assert.ok(blood.events.some(event => event.kind === "heal" && event.targetId === "necromancer" && event.amount > 0));
  assert.equal(blood.allies[0].guard?.protectorId, "necromancer");
});

test("Guard bypasses area attacks with one target, Curse of Agony, and sacrifice", () => {
  const units = party();
  establishGuard(units[1], units[0], units, 1, "timed");
  const area = run(units, [makeEliteBoss(COLOSSUS.id)], 5);
  assert.equal(area.events.filter(event => event.eliteAction === "quake" && event.enemyResults?.length).length, 4);
  assert.ok(!area.events.some(event => event.guardRedirect));
  const solo = run(units.map((u,i)=>i ? {...u,alive:false,hp:0} : u), [makeEliteBoss(COLOSSUS.id)], 5);
  assert.equal(solo.events.filter(event => event.eliteAction === "quake" && event.enemyResults?.length).length, 1);
  assert.ok(!solo.events.some(event => event.guardRedirect));
  const cursed = resolveDrawnAgony(units, [{ uid: "curse", kind: "curse-of-agony", rank: 1, no: 0, curseDamage: 50 }], () => 0);
  assert.equal(cursed.allies[0].hp, 2950);
  assert.equal(cursed.allies[1].hp, 3000);
  const siphon = makeOathEnemies();
  siphon[1].oathActions = 1;
  units[0].mana = 598;
  for (const unit of units.slice(1)) unit.mana = 300;
  const drained = run(units, siphon);
  assert.ok(drained.events.some(event => event.oathMana?.removed && event.targetId === "warrior"));
  assert.ok(!drained.events.find(event => event.oathMana?.removed).guardRedirect);
  establishGuard(units[2], units[3], units, 1, "timed");
  units[0].hp -= 500;
  const blood = run(units, [], 1, [action("necromancer", "give-blood")], { necromancer: "warrior" });
  assert.equal(blood.allies[3].hp, 2900);
  assert.ok(!blood.events.some(event => event.guardRedirect));
});

test("actual redirected damage drives Take Blood healing and Guard reporting reconciles HP and MP", () => {
  const units = party();
  const [champion, lich] = makeOathEnemies();
  champion.oathInvoked = true;
  champion.hp = 14;
  lich.guard = { protectorId: champion.id, duration: "encounter" };
  units[3].hp -= 300;
  const result = run(units, [champion, lich], 1, [action("necromancer", "take-blood")], {}, { necromancer: lich.id });
  const attack = result.events.find(event => event.guardRedirect);
  assert.equal(attack.guardRedirect.actual, 14);
  assert.equal(result.enemies[1].hp, result.enemies[1].maxHp);
  assert.ok(result.events.some(event => event.kind === "heal" && event.amount === 28));
  assert.equal(result.enemies[1].guard, undefined);
  const battle = { round: 1, eliteBossId: OATH.id, allies: units, enemies: [champion, lich] };
  const report = foldCombatReport(beginReportBattle(createCombatReport(OATH.name, "Elite Boss"), battle, [], [], OATH.name), battle, result);
  assert.match(reportText(report), /Eternal Oath · The Lich → The Champion/);
  for (const fighter of Object.values(report.fighters)) {
    assert.equal(reconciliation(fighter, "mana").difference, 0);
    assert.equal(reconciliation(fighter, "hp").difference, 0);
  }
});

test("Bodyguard is a signature purchase and an optional fixed-rank Ascension card", () => {
  const oldStorage = globalThis.localStorage;
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value) };
  const store = useGame.getState;
  try {
    const fighters = party(["rogue", "wizard", "cleric", "necromancer"]).map(unit => ({ ...unit, level: 3, points: d.suggestedAllocation(unit.classId) }));
    const profile = normalizeProfile({ id: "company", name: "Company", setup: "ready", fighters, deck: d.startingDeck(), credits: 800 }, "bandit");
    const load = value => useGame.setState({ profiles: [value], activeId: value.id, faction: "bandit", screen: "camp", battle: null });
    load(profile);
    store().buy(BODYGUARD.card);
    assert.equal(store().profiles[0].credits, 800);
    for (const latest of ["defeat", "abandoned"]) assert.equal(signatureUnlocked({ eliteRecords: { [OATH.id]: { attempts: 1, victories: 0, latest } } }, "bodyguard"), false);
    const unlocked = { ...profile, eliteRecords: { [OATH.id]: { attempts: 2, victories: 1, latest: "defeat" } } };
    load(unlocked);
    store().buy(BODYGUARD.card);
    store().buy(BODYGUARD.card);
    const purchased = store().profiles[0];
    assert.equal(purchased.credits, 300);
    assert.equal(purchased.cardCollection.filter(card => card.kind === BODYGUARD.card).length, 2);
    assert.equal(d.cardManaCost(BODYGUARD.card, 100), 50);
    assert.equal(d.canUpgradeCard(BODYGUARD.card), false);
    assert.ok(!eligibleAscensionCards(fighters, true).includes(BODYGUARD.card));
    assert.ok(eligibleAscensionCards(fighters, true, true).includes(BODYGUARD.card));
    assert.ok(!ascensionCardOffers(fighters, Infinity).includes(BODYGUARD.card));
    assert.ok(ascensionCardOffers(fighters, Infinity, true).includes(BODYGUARD.card));
    assert.ok(!makeAscensionDeck(fighters, [BODYGUARD.card]).cards.some(card => card.kind === BODYGUARD.card));
    const card = purchased.cardCollection.find(card => card.kind === BODYGUARD.card);
    const result = run(party(fighters.map(fighter => fighter.classId)), enemies(), 1, [{ fighterId: "wizard", card }], { wizard: "rogue" });
    assert.equal(result.allies[0].guard?.protectorId, "wizard");
    assert.equal(makeAscensionDeck(fighters, [BODYGUARD.card], true).cards.at(-1).rank, 1);
    assert.equal(store().importSave(serializeSave([purchased], purchased.id, false, "bandit")), null);
    assert.ok(signatureUnlocked(store().profiles[0], BODYGUARD.card));
  } finally { globalThis.localStorage = oldStorage; }
});
