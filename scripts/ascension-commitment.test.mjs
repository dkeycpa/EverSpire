import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

process.env.VITE_EVER_SPIRE_ASCENSION_PLAYTEST = "true";
const root = fileURLToPath(new URL("..", import.meta.url));
const cacheDir = await mkdtemp(join(tmpdir(), "everspire-commitment-test-"));
const server = await createServer({
  root,
  cacheDir,
  configFile: false,
  resolve: { alias: { "@": join(root, "src") } },
  server: { middlewareMode: true, ws: false },
});
after(async () => {
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
});

const { loadSave, normalizeProfile, serializeSave } = await server.ssrLoadModule("/src/game/save.ts");
const { useGame } = await server.ssrLoadModule("/src/game/store.ts");
const { highestUnlockedAscension } = await server.ssrLoadModule("/src/game/ascension.ts");
const { ASCENSION_BASE_CARDS, eligibleAscensionCards } = await server.ssrLoadModule("/src/game/ascensionDeck.ts");
const { applyVictory } = await server.ssrLoadModule("/src/game/progress.ts");
const { relicRanks, dealerOwned } = await server.ssrLoadModule("/src/game/relics.ts");

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

function setup() {
  storage.clear();
  storage.set("everspire.save.v1", "permanent ledger");
  const fighters = ["wizard", "warrior", "cleric", "ranger"].map((classId, index) => ({
    id: classId, classId, slot: index + 1, hp: 2000, xp: 490,
    points: { wisdom: 2000, intelligence: 300, stamina: 200 },
    backpack: ["heal", null],
  }));
  const profile = normalizeProfile({
    id: "company", name: "Playtest Company", setup: "ready", fighters, credits: 1000,
    deck: Array.from({ length: 6 }, (_, i) => ({ uid: `wave-${i}`, kind: "scorching-wave", rank: 1, no: i + 1 })),
    ascension: { selection: { mode: "ascension", faction: "computer", level: 1 }, progress: { computer: { standardCleared: true } } },
  }, "computer");
  useGame.setState({ profiles: [profile], activeId: profile.id, faction: "bandit", screen: "camp", battle: null });
  return profile;
}

function current() {
  return useGame.getState().profiles[0];
}

function routeTo(kind) {
  const profile = current();
  const level = kind === "boss" ? 10 : 4;
  const node = profile.runTree.nodes.find((entry) => entry.level === level);
  const runTree = {
    ...profile.runTree,
    currentLevel: level,
    currentNodeId: node.id,
    nodes: profile.runTree.nodes.map((entry) => entry.id === node.id
      ? { ...entry, kind, hidden: false, storeGearId: "woodland-cowel", storeCardId: "melee" } : entry),
  };
  useGame.setState({ profiles: [{ ...profile, runTree }] });
}

function win({ usePotion = false } = {}) {
  if (usePotion) useGame.setState({ profiles: [{ ...current(), fighters: current().fighters.map((fighter) => fighter.id === "wizard" ? { ...fighter, hp: 1000 } : fighter) }] });
  useGame.getState().startBattle();
  const battle = useGame.getState().battle;
  assert.equal(battle.phase, "assign");
  const wizard = battle.allies.find((unit) => unit.classId === "wizard");
  const wave = [...battle.hand, ...battle.draw].find((card) => card.kind === "scorching-wave");
  assert.ok(wave);
  if (!battle.hand.includes(wave)) {
    const swapped = battle.hand[0];
    useGame.setState({ battle: { ...battle, hand: [wave, ...battle.hand.slice(1)], draw: battle.draw.map((card) => card.uid === wave.uid ? swapped : card) } });
  }
  useGame.getState().selectCard(wave.uid);
  if (!useGame.getState().battle.selectedUid) useGame.getState().selectCard(wave.uid);
  useGame.getState().assignTo(wizard.id);
  if (usePotion) useGame.getState().armPotion(wizard.id, 0);
  useGame.getState().commit();
  useGame.getState().commit();
  useGame.getState().skip();
  assert.equal(useGame.getState().battle.outcome.kind, "victory");
}

function reopen() {
  const loaded = loadSave();
  assert.equal(storage.get("everspire.save.v1"), "permanent ledger");
  useGame.setState({ profiles: loaded.profiles, activeId: loaded.activeId, faction: loaded.faction, battle: null, screen: "home" });
  useGame.getState().openProfile(loaded.activeId);
}

test("the attempt persists its faction and rank, and abandonment retains spent credits and equipment", () => {
  const initial = setup();
  useGame.getState().startAscension(["scorching-wave"]);
  assert.equal(current().runTree.ascensionLevel, 1);
  assert.equal(current().runTree.faction, "computer");
  useGame.getState().setFaction("bandit");
  useGame.getState().setAscensionSelection({ mode: "standard", level: 2 });
  assert.equal(useGame.getState().faction, "computer");
  assert.equal(current().ascension.selection.mode, "ascension");
  useGame.getState().goHome();
  reopen();
  assert.equal(current().runTree.ascensionLevel, 1);
  assert.equal(useGame.getState().screen, "map");
  routeTo("store");
  useGame.getState().buyRunCard();
  useGame.getState().removeCard("scorching-wave");
  assert.deepEqual(current().deck, initial.deck);
  useGame.getState().buyRunGear("warrior");
  assert.equal(current().credits, 850);
  assert.equal(current().fighters.find((fighter) => fighter.id === "warrior").equipment.chest, "woodland-cowel");
  useGame.getState().buyRunGear("warrior");
  assert.equal(current().credits, 850);
  useGame.getState().abandonExpedition();
  assert.equal(useGame.getState().screen, "camp");
  assert.equal(current().runTree, undefined);
  assert.equal(current().credits, 850);
  assert.equal(current().fighters.find((fighter) => fighter.id === "warrior").equipment.chest, "woodland-cowel");
  assert.equal(current().ascension.progress.computer.highestCompleted, 0);
});

test("regular and elite rewards are resumable, do not award XP, and cannot pay twice", () => {
  for (const kind of ["fight", "elite"]) {
    const initial = setup();
    useGame.getState().startAscension(["scorching-wave"]);
    routeTo(kind);
    win({ usePotion: true });
    assert.equal(current().runTree.ascensionReward.kind, "gear");
    assert.ok(current().runTree.completedNodeIds.includes(current().runTree.currentNodeId));
    const startCredits = current().credits;
    reopen();
    assert.equal(useGame.getState().screen, "ascension-reward");
    useGame.getState().startBattle();
    assert.equal(useGame.getState().battle, null);
    const item = current().runTree.ascensionReward.choices[0];
    useGame.getState().claimAscensionReward(item);
    assert.ok(current().itemStash.includes(item));
    useGame.getState().claimAscensionReward(item);
    assert.equal(current().itemStash.filter((id) => id === item).length, 1);
    assert.equal(current().credits, startCredits);
    assert.deepEqual(current().fighters.map(({ xp, level, unspent }) => ({ xp, level, unspent })),
      initial.fighters.map(({ xp, level, unspent }) => ({ xp, level, unspent })));
    assert.equal(current().fighters.find((fighter) => fighter.id === "wizard").backpack[0], null);
    assert.deepEqual(current().deck, initial.deck);
    if (kind === "elite") useGame.getState().claimAscensionEliteCard(null);
    useGame.getState().abandonExpedition();
    assert.equal(current().fighters.find((fighter) => fighter.id === "wizard").backpack[0], null);
    assert.ok(current().itemStash.includes(item));
  }
});

test("summit completion survives reload, unlocks one faction and awards only one cache", () => {
  const initial = setup();
  useGame.getState().startAscension(["scorching-wave"]);
  routeTo("boss");
  win();
  assert.deepEqual(relicRanks(current()), {});
  assert.equal(dealerOwned(current()), false);
  assert.equal(current().runTree.ascensionReward.relicRank, undefined);
  assert.equal(current().runTree.ascensionReward.kind, "summit");
  const credits = current().credits;
  const serialized = serializeSave([current()], current().id, false, "computer");
  assert.equal(JSON.parse(serialized).ascensionPlaytest, true);
  assert.equal(useGame.getState().importSave(serialized), null);
  reopen();
  assert.equal(useGame.getState().screen, "ascension-reward");
  assert.equal(highestUnlockedAscension(current().ascension.progress.computer), 2);
  assert.equal(highestUnlockedAscension(current().ascension.progress.bandit), 0);
  useGame.getState().claimAscensionReward(null);
  useGame.getState().claimAscensionReward(null);
  assert.equal(current().credits, credits + 250);
  assert.equal(useGame.getState().screen, "camp");
  assert.deepEqual(current().deck, initial.deck);
  assert.equal(current().runTree, undefined);

  const profile = current();
  useGame.getState().startAscension(["scorching-wave"]);
  routeTo("boss");
  win();
  assert.equal(current().ascension.progress.computer.highestCompleted, profile.ascension.progress.computer.highestCompleted);
  assert.equal(current().runTree.ascensionReward.kind, "summit");
});

test("Standard victories still award experience", () => {
  const profile = setup();
  useGame.getState().openRunMap();
  routeTo("fight");
  const result = applyVictory(current(), current().fighters.filter((fighter) => fighter.slot).map((fighter) => ({ id: fighter.id, alive: true, hp: fighter.hp })));
  assert.ok(result.profile.fighters.some((fighter) => fighter.xp !== profile.fighters.find((original) => original.id === fighter.id).xp));
});

test("consecutive Ascension Rest rooms each heal once without opening village services", () => {
  setup();
  useGame.getState().startAscension(["scorching-wave"]);
  const profile = current();
  const first = profile.runTree.nodes.find((node) => node.level === 1);
  const second = profile.runTree.nodes.find((node) => node.level === 2 && first.links.includes(node.id));
  const fighters = profile.fighters.map((fighter) => ({
    ...fighter, hp: 1, points: { ...fighter.points, fortitude: 30 },
  }));
  const runTree = {
    ...profile.runTree,
    nodes: profile.runTree.nodes.map((node) => [first.id, second.id].includes(node.id) ? { ...node, kind: "rest", hidden: false } : node),
  };
  useGame.setState({ profiles: [{ ...profile, runTree, fighters }] });
  useGame.getState().activateRunNode(first.id);
  useGame.getState().activateRunNode(first.id);
  assert.equal(useGame.getState().screen, "map");
  assert.equal(current().runTree.ascensionLevel, 1);
  assert.ok(current().runTree.completedNodeIds.includes(first.id));
  assert.ok(current().fighters.every((fighter) => fighter.hp > 1));
  const afterFirst = current().fighters.map((fighter) => fighter.hp);
  useGame.getState().activateRunNode(second.id);
  useGame.getState().activateRunNode(second.id);
  const afterSecond = current().fighters.map((fighter) => fighter.hp);
  assert.ok(afterSecond.every((hp, i) => hp > afterFirst[i]));
  reopen();
  useGame.getState().activateRunNode(second.id);
  assert.deepEqual(current().fighters.map((fighter) => fighter.hp), afterSecond);
});

test("base deck and optional selection use the highest participating rank without touching Standard", () => {
  const profile = setup();
  const company = { ...profile, fighters: profile.fighters.map((fighter, index) => ({ ...fighter, level: index === 1 ? 12 : 1 })) };
  useGame.setState({ profiles: [company] });
  assert.ok(eligibleAscensionCards(company.fighters, true).includes("taunt"));
  assert.ok(eligibleAscensionCards(company.fighters, true).includes("scorching-wave"));
  assert.ok(!eligibleAscensionCards(company.fighters, true).includes("enfeeble"));
  for (const invalid of [["taunt", "taunt"], ["melee"], ["enfeeble"], ["taunt", "scorching-wave", "old-toby"]]) {
    useGame.getState().startAscension(invalid);
    assert.equal(current().runTree, undefined);
  }
  for (const optional of [[], ["taunt"], ["taunt", "scorching-wave"]]) {
    useGame.getState().startAscension(optional);
    const deck = current().runTree.ascensionDeck;
    assert.deepEqual(deck.cards.map((card) => card.kind), [...ASCENSION_BASE_CARDS, ...optional]);
    assert.ok(deck.cards.every((card) => card.rank === (card.kind === "root" ? 1 : 12)));
    assert.equal(current().credits, company.credits);
    assert.deepEqual(current().deck, company.deck);
    useGame.getState().abandonExpedition();
    assert.equal(current().runTree, undefined);
  }
});

test("store offers survive reload and purchases and removals affect only the temporary deck", () => {
  const initial = setup();
  useGame.getState().startAscension(["taunt"]);
  routeTo("store");
  useGame.getState().ensureRunStoreStock();
  const store = () => current().runTree.nodes.find((node) => node.id === current().runTree.currentNodeId);
  const stock = store().ascensionStoreCards;
  assert.equal(stock.length, 3);
  assert.equal(new Set(stock.map((offer) => offer.kind)).size, 3);
  assert.ok(stock.every(({ kind }) => eligibleAscensionCards(current().fighters).includes(kind)));
  reopen();
  assert.deepEqual(store().ascensionStoreCards, stock);
  const kind = stock[0].kind;
  const beforeCount = current().runTree.ascensionDeck.cards.filter((card) => card.kind === kind).length;
  useGame.getState().buyAscensionCard(kind);
  useGame.getState().buyAscensionCard(kind);
  assert.equal(current().credits, 750);
  assert.equal(current().runTree.ascensionDeck.cards.filter((card) => card.kind === kind).length, beforeCount + 1);
  assert.equal(store().ascensionStoreCards[0].bought, true);
  assert.equal(current().runTree.ascensionDeck.cards.at(-1).rank, current().runTree.ascensionDeck.rank);
  const [a, b] = current().runTree.ascensionDeck.cards.filter((card) => card.kind === "block");
  useGame.getState().removeAscensionCard(a.uid);
  useGame.getState().removeAscensionCard(a.uid);
  assert.equal(current().credits, 650);
  reopen();
  assert.equal(current().runTree.ascensionDeck.removals, 1);
  assert.ok(!current().runTree.ascensionDeck.cards.some((card) => card.uid === a.uid));
  useGame.getState().removeAscensionCard(b.uid);
  assert.equal(current().credits, 525);
  assert.equal(current().removals, initial.removals);
  assert.deepEqual(current().deck, initial.deck);
  const attacks = ["melee", "ranged", "backstab", "take-blood", "scorching-wave", "grappling"];
  const acts = current().runTree.ascensionDeck.cards.filter((card) => attacks.includes(card.kind));
  const lastAttack = acts.find((card) => card.kind === "ranged");
  for (const card of acts.filter((entry) => entry !== lastAttack)) {
    useGame.setState({ profiles: [{ ...current(), credits: 1000 }] });
    useGame.getState().removeAscensionCard(card.uid);
  }
  const before = current().credits;
  useGame.getState().removeAscensionCard(lastAttack.uid);
  assert.equal(current().credits, before);
  useGame.getState().abandonExpedition();
  useGame.getState().startAscension([]);
  assert.equal(current().runTree.ascensionDeck.removals, 0);
});

test("treasure and Elite cards are awarded once and remain independent of gear rewards", () => {
  const initial = setup();
  useGame.getState().startAscension(["scorching-wave"]);
  routeTo("treasure");
  const tree = current().runTree;
  useGame.setState({ screen: "treasure", profiles: [{
    ...current(), runTree: { ...tree, nodes: tree.nodes.map((node) => node.id === tree.currentNodeId ? { ...node, ascensionTreasureCard: "melee" } : node) },
  }] });
  const kindCount = () => current().runTree.ascensionDeck.cards.filter((card) => card.kind === "melee").length;
  useGame.getState().claimTreasure("card");
  useGame.getState().claimTreasure("card");
  assert.equal(kindCount(), 3);
  assert.equal(current().runTree.ascensionDeck.cards.at(-1).rank, current().runTree.ascensionDeck.rank);
  routeTo("elite");
  // Reuse another room on the same floor for this independent reward transaction.
  const active = current().runTree;
  useGame.setState({ profiles: [{ ...current(), runTree: { ...active, completedNodeIds: [] } }] });
  win();
  const reward = current().runTree.ascensionReward;
  assert.equal(reward.cards.length, 3);
  reopen();
  assert.deepEqual(current().runTree.ascensionReward.cards, reward.cards);
  const credit = current().credits;
  useGame.getState().claimAscensionReward(null);
  useGame.getState().claimAscensionReward(null);
  assert.equal(current().credits, credit + 75);
  assert.equal(useGame.getState().screen, "ascension-reward");
  const length = current().runTree.ascensionDeck.cards.length;
  useGame.getState().claimAscensionEliteCard(reward.cards[0]);
  useGame.getState().claimAscensionEliteCard(reward.cards[0]);
  assert.equal(current().runTree.ascensionDeck.cards.length, length + 1);
  assert.equal(current().runTree.ascensionDeck.cards.at(-1).rank, current().runTree.ascensionDeck.rank);
  assert.equal(useGame.getState().screen, "map");
  assert.deepEqual(current().deck, initial.deck);
});

test("legacy active playtest saves receive a base deck without adding completion or touching Standard", () => {
  const initial = setup();
  useGame.getState().startAscension(["taunt"]);
  const saved = current();
  const restored = normalizeProfile({ ...saved, runTree: { ...saved.runTree, ascensionDeck: undefined } }, "computer");
  assert.deepEqual(restored.runTree.ascensionDeck.cards.map((card) => card.kind), [...ASCENSION_BASE_CARDS]);
  assert.deepEqual(restored.deck, initial.deck);
  assert.deepEqual(restored.ascension.progress, initial.ascension.progress);
});

test("Ascension combat uses company rank while Standard keeps the individual cap and reshuffling still works", async () => {
  const { allyFromFighter } = await server.ssrLoadModule("/src/game/data.ts");
  const { simulateRound, drawCards } = await server.ssrLoadModule("/src/game/combat.ts");
  const profile = setup();
  const [first, second] = profile.fighters;
  const unit = { ...allyFromFighter(first), blockPower: 100, characterLevel: 1 };
  const enemy = { ...allyFromFighter(second), id: "enemy", side: "enemy", melee: 0, ai: "strike" };
  const card = { kind: "block", rank: 12, uid: "block", no: 1 };
  const assignments = [{ fighterId: unit.id, card }];
  const standard = simulateRound([unit], [enemy], assignments);
  const ascension = simulateRound([unit], [enemy], assignments, {}, {}, 1, 1, 0, {}, {}, 1, 1, 12);
  const barrier = (round) => round.events.find((event) => event.kind === "block" && event.sourceId === unit.id).amount;
  assert.equal(barrier(standard), 100);
  assert.equal(barrier(ascension), 210);
  const drawn = drawCards([], [card], 5);
  assert.deepEqual(drawn.drawn, [card]);
  assert.equal(drawn.reshuffled, true);
});

test("E1 modifiers are cumulative, with exact passive, healing and barrier behavior", async () => {
  const { ascensionModifiers } = await server.ssrLoadModule("/src/game/ascensionModifiers.ts");
  const { allyFromFighter } = await server.ssrLoadModule("/src/game/data.ts");
  const { simulateRound } = await server.ssrLoadModule("/src/game/combat.ts");
  const profile = setup();
  const unit = { ...allyFromFighter(profile.fighters[0]), classId: "cleric", hp: 100, maxHp: 500,
    mana: 200, maxMana: 500, recovery: 30, manaRegen: 30, healPower: 80, blockPower: 100, barrier: 40 };
  const enemy = { ...unit, id: "enemy", side: "enemy", classId: null, melee: 0, ai: "strike" };
  const card = (kind) => ({ fighterId: unit.id, card: { kind, rank: 1, uid: kind, no: 1 } });
  for (let level = 0; level <= 10; level++) {
    const m = ascensionModifiers(level);
    assert.equal(m.hpRecovery, level >= 8 ? 0 : level >= 1 ? .5 : 1);
    assert.equal(m.mpRecovery, level >= 8 ? 0 : level >= 2 ? .5 : 1);
    assert.equal(m.draw, level >= 3 ? 4 : undefined);
    assert.equal(m.healing, level >= 4 ? .75 : 1);
    assert.equal(m.debris, level >= 5 ? 3 : 0);
    assert.equal(m.barrier, level >= 6 ? .75 : 1);
    assert.equal(m.plays, level >= 9 ? 3 : undefined);
    assert.equal(m.combatConsumables, level < 10);
    const run = (assignments, potions = {}) => simulateRound([unit], [enemy], assignments, {}, {}, 1, 1, 0, potions, {}, 1, 1, 1, level);
    const idle = run([]);
    assert.equal(idle.allies[0].hp, 100 + Math.round(31 * m.hpRecovery));
    assert.equal(idle.allies[0].mana, 200 + Math.round(31 * m.mpRecovery));
    const random = Math.random;
    let mend;
    try {
      Math.random = () => 0.5;
      mend = run([card("mend")]);
    } finally {
      Math.random = random;
    }
    assert.equal(mend.allies[0].mendEchoes[0].amount, 40 * m.healing);
    assert.equal(mend.allies[0].hp, 100 + Math.round(31 * m.hpRecovery) + 80 * m.healing);
    assert.equal(run([card("block")]).allies[0].barrier, Math.floor((40 + 100 * m.barrier) / 2));
    assert.equal(run([], { [unit.id]: { slot: 0 } }).consumed.length, level < 10 ? 1 : 0);
  }
});

test("Debris occupies a slot, stays unplayable, and removed copies stay removed on reload", () => {
  const saved = setup();
  useGame.setState({ profiles: [{ ...saved, ascension: { selection: { mode: "ascension", faction: "computer", level: 5 }, progress: { computer: { standardCleared: true, highestCompleted: 4 } } } }] });
  useGame.getState().startAscension();
  let cards = current().runTree.ascensionDeck.cards;
  assert.equal(cards.length, 11);
  const junk = cards.find((card) => card.kind === "debris");
  routeTo("store");
  useGame.getState().removeAscensionCard(junk.uid);
  reopen();
  cards = current().runTree.ascensionDeck.cards;
  assert.equal(cards.filter((card) => card.kind === "debris").length, 2);
  assert.equal(current().credits, 900);
  routeTo("fight");
  useGame.getState().startBattle();
  let battle = useGame.getState().battle;
  assert.equal(battle.hand.length, 4);
  const debris = cards.find((card) => card.kind === "debris");
  useGame.setState({ battle: { ...battle, hand: [debris], selectedUid: debris.uid } });
  useGame.getState().assignTo(battle.allies[0].id);
  assert.deepEqual(useGame.getState().battle.assignments, {});
});

test("Agony counts one attempt per attack action, including misses, and stops at death", async () => {
  const { designateAgonyWielder, countAgonyAttack } = await server.ssrLoadModule("/src/game/ascensionAgony.ts");
  const enemy = { id: "wiel", alive: true };
  const other = { id: "other", alive: true };
  let state = designateAgonyWielder([enemy, other], () => 0);
  assert.deepEqual(state, { wielderId: "wiel", remaining: 3 });
  assert.deepEqual(designateAgonyWielder([enemy, other], () => .99), { wielderId: "other", remaining: 4 });
  const impact = (sourceId = "wiel") => ({ kind: "magic", sourceId, targetId: "hero", amount: 0, absorbed: 25 });
  assert.equal(countAgonyAttack(state, enemy, [impact("other")], 300).state, state);
  assert.equal(countAgonyAttack(state, enemy, [{ ...impact(), kind: "heal" }], 300).state, state);
  state = countAgonyAttack(state, enemy, [impact(), impact()], 300).state;
  assert.equal(state.remaining, 2);
  state = countAgonyAttack(state, enemy, [{ ...impact(), kind: "info", missed: true }], 300).state;
  assert.equal(state.remaining, 1);
  assert.equal(countAgonyAttack(state, { ...enemy, alive: false }, [impact()], 300).cards, undefined);
  const invocation = countAgonyAttack(state, enemy, [impact()], 300, () => .99);
  assert.equal(invocation.state.remaining, 4);
  assert.deepEqual(invocation.cards.map((card) => card.curseDamage), [150, 150]);
  assert.equal(new Set(invocation.cards.map((card) => card.uid)).size, 2);
});

test("drawn curses target living heroes independently, consume barrier and bypass armor", async () => {
  const { allyFromFighter } = await server.ssrLoadModule("/src/game/data.ts");
  const { resolveDrawnAgony } = await server.ssrLoadModule("/src/game/combat.ts");
  const [a, b] = setup().fighters.map((fighter) => allyFromFighter(fighter));
  const heroes = [{ ...a, hp: 150, barrier: 100, armor: 1000 }, { ...b, hp: 150, barrier: 0 }];
  const cards = [1, 2, 3].map((n) => ({ uid: `c${n}`, curseDamage: 150, rank: 1, no: 0, kind: "curse-of-agony" }));
  const drew = resolveDrawnAgony(heroes, cards, () => 0);
  const impacts = drew.events.filter((event) => event.agony.kind === "impact");
  assert.deepEqual(impacts.map(({ targetId, amount, absorbed }) => [targetId, amount, absorbed]), [
    [a.id, 50, 100], [a.id, 100, 0], [b.id, 150, 0],
  ]);
  assert.ok(drew.allies.every((unit) => !unit.alive));
  assert.equal(drew.events[0].agony.kind, "target");
  assert.equal(drew.events[0].updates.length, 0);
});

test("Agony uses playback, occupies hand slots, exhausts, and never persists in the expedition deck", () => {
  const saved = setup();
  useGame.setState({ profiles: [{ ...saved, ascension: { selection: { mode: "ascension", faction: "computer", level: 9 }, progress: { computer: { standardCleared: true, highestCompleted: 8 } } } }] });
  useGame.getState().startAscension();
  routeTo("fight");
  useGame.getState().startBattle();
  const state = () => useGame.getState();
  const get = () => state().battle;
  const patch = (changes) => useGame.setState({ battle: { ...get(), ...changes } });
  assert.equal(get().enemies.filter((enemy) => enemy.id === get().agony.wielderId).length, 1);
  const cards = [1, 2].map((n) => ({ uid: `c${n}`, curseDamage: 10, rank: 1, no: 0, kind: "curse-of-agony" }));
  const original = current().runTree.ascensionDeck.cards;
  patch({ phase: "playback", queue: [
    { kind: "info", text: "Invoke", agony: { kind: "invoke", cards }, updates: [] },
    { kind: "info", text: "Discard", agony: { kind: "discard", cards }, updates: [] },
  ], cursor: 0, draw: original.slice(0, 2), hand: [], discard: [], agony: { ...get().agony, remaining: 4 } });
  state().advance();
  assert.equal(get().discard.length, 0);
  state().advance();
  assert.equal(get().phase, "playback");
  assert.equal(get().hand.length, 4);
  assert.equal(get().hand.filter((card) => card.kind === "curse-of-agony").length, 2);
  state().commit();
  assert.equal(get().cursor, 0);
  state().skip();
  assert.equal(get().phase, "assign");
  assert.equal(get().hand.length, 4);
  state().selectCard(cards[0].uid);
  assert.notEqual(get().selectedUid, cards[0].uid);
  state().commit();
  state().commit();
  state().skip();
  assert.equal(get().exhausted.filter((card) => card.kind === "curse-of-agony").length, 2);
  assert.ok(![...get().draw, ...get().hand, ...get().discard].some((card) => card.kind === "curse-of-agony"));
  patch({ phase: "playback", queue: [], cursor: 0, hand: [], discard: [], draw: cards,
    allies: get().allies.map((unit, i) => ({ ...unit, hp: i === 0 ? 1 : 0, alive: i === 0, barrier: 0 })) });
  state().skip();
  assert.equal(get().phase, "playback");
  state().skip();
  assert.equal(get().phase, "defeat");
  assert.equal(get().exhausted.length, 0);
  assert.ok(![...get().draw, ...get().hand, ...get().discard].some((card) => card.kind === "curse-of-agony"));
  assert.equal(current().runTree, undefined);
  assert.deepEqual(current().deck, saved.deck);
});

test("Desperation permits three assignments, and Dwindling Supplies permits only field healing", () => {
  const saved = setup();
  useGame.setState({ profiles: [{ ...saved, ascension: { selection: { mode: "ascension", faction: "computer", level: 10 }, progress: { computer: { standardCleared: true, highestCompleted: 9 } } } }] });
  useGame.getState().startAscension();
  routeTo("fight");
  useGame.getState().startBattle();
  const state = () => useGame.getState();
  const battle = state().battle;
  assert.equal(battle.selectedUid, null);
  const hand = current().runTree.ascensionDeck.cards.filter((card) => card.kind === "melee" || card.kind === "block");
  useGame.setState({ battle: { ...battle, hand, selectedUid: null } });
  for (let i = 0; i < 4; i++) {
    if (state().battle.selectedUid !== hand[i].uid) state().selectCard(hand[i].uid);
    state().assignTo(battle.allies[i].id);
    if (hand[i].kind === "block") state().setWard(battle.allies[i].id, battle.allies[0].id);
  }
  assert.equal(Object.keys(state().battle.assignments).length, 3);
  assert.equal(state().battle.selectedUid, hand[3].uid);
  state().clearAssign(battle.allies[0].id);
  state().assignTo(battle.allies[3].id);
  assert.equal(Object.keys(state().battle.assignments).length, 3);
  state().armPotion(battle.allies[0].id, 0);
  assert.deepEqual(state().battle.potions, {});
  state().retreat();
  const fighter = current().fighters[0];
  useGame.setState({ profiles: [{ ...current(), fighters: current().fighters.map((entry) => entry.id === fighter.id ? { ...entry, hp: 1 } : entry) }] });
  state().useFieldHeal(fighter.id, 0);
  assert.equal(current().fighters[0].hp, 501);
  assert.equal(current().fighters[0].backpack[0], null);
});

test("long decks keep both Agony invocations until reshuffle, and a carried barrier can absorb an entire curse", async () => {
  const { countAgonyAttack } = await server.ssrLoadModule("/src/game/ascensionAgony.ts");
  const { drawCards, resolveDrawnAgony } = await server.ssrLoadModule("/src/game/combat.ts");
  const { allyFromFighter } = await server.ssrLoadModule("/src/game/data.ts");
  const hero = allyFromFighter(setup().fighters[0]);
  const enemy = { ...hero, id: "wielder", side: "enemy", melee: 200 };
  const attack = { sourceId: enemy.id, targetId: hero.id, kind: "melee", amount: 0 };
  let state = { wielderId: enemy.id, remaining: 1 };
  const curses = [];
  for (let i = 0; i < 4; i++) {
    const invocation = countAgonyAttack(state, enemy, [attack], enemy.melee, () => 0);
    state = invocation.state;
    curses.push(...(invocation.cards ?? []));
  }
  assert.equal(curses.length, 4);
  assert.equal(new Set(curses.map((card) => card.uid)).size, 4);
  assert.equal(countAgonyAttack(state, { ...enemy, alive: false }, [attack], enemy.melee).cards, undefined);

  let draw = Array.from({ length: 16 }, (_, i) => ({ uid: `guard-${i}`, no: i + 1, rank: 1, kind: "block" }));
  let discard = curses;
  for (let turn = 0; turn < 4; turn++) {
    const hand = drawCards(draw, discard, 4);
    assert.ok(hand.drawn.every((card) => card.kind === "block"));
    draw = hand.draw;
    discard = [...hand.discard, ...hand.drawn];
  }
  const shuffled = drawCards(draw, discard, 20);
  assert.equal(shuffled.reshuffled, true);
  assert.equal(shuffled.drawn.filter((card) => card.kind === "curse-of-agony").length, 4);
  const fromSmallDeck = drawCards([], curses, 4);
  const resolution = resolveDrawnAgony([{ ...hero, barrier: 400 }], fromSmallDeck.drawn, () => 0);
  assert.equal(resolution.allies[0].hp, hero.hp);
  assert.equal(resolution.allies[0].barrier, 0);
  assert.deepEqual(resolution.events.filter((event) => event.agony.kind === "impact").map((event) => event.absorbed), [100, 100, 100, 100]);
});
