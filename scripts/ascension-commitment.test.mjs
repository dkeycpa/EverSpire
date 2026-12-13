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
  useGame.getState().startAscension();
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
    useGame.getState().startAscension();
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
    useGame.getState().abandonAscension();
    assert.equal(current().fighters.find((fighter) => fighter.id === "wizard").backpack[0], null);
    assert.ok(current().itemStash.includes(item));
  }
});

test("summit completion survives reload, unlocks one faction and awards only one cache", () => {
  const initial = setup();
  useGame.getState().startAscension();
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
  useGame.getState().startAscension();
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
  useGame.getState().startAscension();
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
