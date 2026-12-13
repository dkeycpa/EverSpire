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
  useGame.getState().abandonAscension();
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
    useGame.getState().abandonAscension();
    assert.equal(current().fighters.find((fighter) => fighter.id === "wizard").backpack[0], null);
    assert.ok(current().itemStash.includes(item));
  }
});

test("summit completion survives reload, unlocks one faction and awards only one cache", () => {
  const initial = setup();
  useGame.getState().startAscension(["scorching-wave"]);
  routeTo("boss");
  win();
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

test("an Ascension Rest room heals without opening village services", () => {
  setup();
  useGame.getState().startAscension(["scorching-wave"]);
  const profile = current();
  const first = profile.runTree.nodes.find((node) => node.level === 1);
  const fighters = profile.fighters.map((fighter) => ({
    ...fighter, hp: 1, points: { ...fighter.points, fortitude: 30 },
  }));
  const runTree = {
    ...profile.runTree,
    nodes: profile.runTree.nodes.map((node) => node.id === first.id ? { ...node, kind: "rest", hidden: false } : node),
  };
  useGame.setState({ profiles: [{ ...profile, runTree, fighters }] });
  useGame.getState().activateRunNode(first.id);
  useGame.getState().activateRunNode(first.id);
  assert.equal(useGame.getState().screen, "map");
  assert.equal(current().runTree.ascensionLevel, 1);
  assert.ok(current().runTree.completedNodeIds.includes(first.id));
  assert.ok(current().fighters.every((fighter) => fighter.hp > 1));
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
    assert.ok(deck.cards.every((card) => card.rank === 12));
    assert.equal(current().credits, company.credits);
    assert.deepEqual(current().deck, company.deck);
    useGame.getState().abandonAscension();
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
  const acts = current().runTree.ascensionDeck.cards.filter((card) => ["melee", "ranged"].includes(card.kind));
  for (const card of acts.slice(0, -1)) {
    useGame.setState({ profiles: [{ ...current(), credits: 1000 }] });
    useGame.getState().removeAscensionCard(card.uid);
  }
  const before = current().credits;
  useGame.getState().removeAscensionCard(acts.at(-1).uid);
  assert.equal(current().credits, before);
  useGame.getState().abandonAscension();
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
  assert.equal(barrier(ascension), 650);
  const drawn = drawCards([], [card], 5);
  assert.deepEqual(drawn.drawn, [card]);
  assert.equal(drawn.reshuffled, true);
});
