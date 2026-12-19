import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const cacheDir = await mkdtemp(join(tmpdir(), "everspire-ascension-test-"));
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

const { normalizeProfile } = await server.ssrLoadModule("/src/game/save.ts");
const { applyVictory } = await server.ssrLoadModule("/src/game/progress.ts");
const { useGame } = await server.ssrLoadModule("/src/game/store.ts");
const { ASCENSION_CHALLENGES, highestUnlockedAscension } = await server.ssrLoadModule("/src/game/ascension.ts");

function profileWith(patch = {}) {
  return normalizeProfile({ id: "company", name: "Test Company", setup: "ready", ...patch }, "computer");
}

function fightRecord(faction, kind, outcome, level = 10) {
  return { faction, kind, outcome, level, stats: {} };
}

test("old saves unlock only factions with a recorded summit victory", () => {
  const profile = profileWith({
    wins: 40,
    fightRecords: [
      fightRecord("bandit", "boss", "victory"),
      fightRecord("computer", "elite", "victory"),
      fightRecord("goblin", "boss", "defeat"),
      fightRecord("undead", "boss", "victory", 8),
    ],
  });
  assert.equal(profile.ascension.selection.mode, "standard");
  assert.deepEqual(profile.ascension.progress, {
    bandit: { standardCleared: true, highestCompleted: 0 },
  });
});

test("future Standard summit victories are recorded once per faction independent of fight history", () => {
  const profile = profileWith();
  const runTree = (kind) => ({
    currentNodeId: "summit",
    nodes: [{ id: "summit", kind, level: 10 }],
  });
  const regular = applyVictory({ ...profile, runTree: runTree("fight") }, [], 0, "computer").profile;
  assert.deepEqual(regular.ascension.progress, {});
  const finished = applyVictory({ ...profile, runTree: runTree("boss") }, [], 0, "computer").profile;
  assert.equal(highestUnlockedAscension(finished.ascension.progress.computer), 1);
  assert.equal(highestUnlockedAscension(finished.ascension.progress.bandit), 0);
  const replay = applyVictory(finished, [], 0, "computer").profile;
  assert.deepEqual(replay.ascension, finished.ascension);
  const loaded = profileWith(JSON.parse(JSON.stringify({ ...finished, fightRecords: [] })));
  assert.deepEqual(loaded.ascension.progress, finished.ascension.progress);
});

test("selection preserves a Standard run and rejects locked levels", () => {
  const profile = profileWith({
    ascension: {
      selection: { mode: "standard" },
      progress: {
        computer: { standardCleared: true, highestCompleted: 2 },
        undead: { standardCleared: true, highestCompleted: 10 },
      },
    },
  });
  const runTree = { currentNodeId: "room5" };
  useGame.setState({ profiles: [{ ...profile, runTree }], activeId: profile.id, faction: "computer", screen: "camp" });
  const current = () => useGame.getState().profiles[0];
  const select = useGame.getState().setAscensionSelection;
  select({ mode: "ascension" });
  assert.equal(current().ascension.selection.mode, "standard");
  assert.equal(current().runTree, runTree);
  const scout = { currentLevel: 0, currentNodeId: null };
  useGame.setState({ profiles: [{ ...current(), runTree: scout }] });
  select({ mode: "ascension" });
  select({ level: 3 });
  select({ level: 4 });
  assert.equal(current().ascension.selection.level, 3);
  select({ level: 1 });
  assert.equal(current().ascension.selection.level, 1);
  select({ faction: "undead" });
  select({ level: 10 });
  assert.equal(current().ascension.selection.level, 10);
  assert.equal(ASCENSION_CHALLENGES.length, 10);
  assert.equal(highestUnlockedAscension(current().ascension.progress.undead), 10);
  assert.equal(useGame.getState().faction, "computer");
  assert.equal(current().runTree, scout);
  const imported = profileWith(JSON.parse(JSON.stringify(current())));
  assert.deepEqual(imported.ascension, current().ascension);
  select({ faction: "goblin" });
  select({ level: 2 });
  assert.equal(current().ascension.selection.level, 1);
  assert.equal(highestUnlockedAscension(current().ascension.progress.goblin), 0);
});

test("the release build starts unlocked Ascension and rejects imported playtest ledgers", () => {
  const profile = profileWith({
    fighters: ["warrior", "ranger", "wizard", "cleric"].map((classId, i) => ({ id: classId, classId, slot: i + 1, hp: 100 })),
    ascension: {
      selection: { mode: "ascension", faction: "computer", level: 1 },
      progress: { computer: { standardCleared: true } },
    },
  });
  useGame.setState({ profiles: [profile], activeId: profile.id, faction: "computer", screen: "camp" });
  useGame.getState().startAscension();
  const departed = useGame.getState().profiles[0];
  assert.equal(departed.runTree?.ascensionLevel, 1);
  assert.equal(useGame.getState().screen, "map");
  assert.match(useGame.getState().importSave(JSON.stringify({ ascensionPlaytest: true, profiles: [profile] })), /only.*playtest/);
  assert.equal(useGame.getState().profiles[0], departed);
});
