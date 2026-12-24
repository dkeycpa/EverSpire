import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const cacheDir = await mkdtemp(join(tmpdir(), "everspire-relics-test-"));
const server = await createServer({ root, cacheDir, configFile: false, server: { middlewareMode: true, ws: false } });
after(async () => {
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
});

const { relicRanks, relicBase, dealerOwned, dealerMastered, passiveRelicRecovery } = await server.ssrLoadModule("/src/game/relics.ts");
const { loadSave, normalizeProfile, serializeSave } = await server.ssrLoadModule("/src/game/save.ts");
const { applyDefeat, applyVictory } = await server.ssrLoadModule("/src/game/progress.ts");
const { allyFromFighter } = await server.ssrLoadModule("/src/game/data.ts");
const { simulateRound } = await server.ssrLoadModule("/src/game/combat.ts");
const { useGame } = await server.ssrLoadModule("/src/game/store.ts");
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

function company(fields = {}) {
  const fighters = ["warrior", "ranger", "wizard", "cleric"].map((classId, index) => ({
    id: classId, classId, slot: index + 1, hp: 8000, level: 4,
    points: { stamina: 100, strength: 10, wisdom: 25, intelligence: 50 },
  }));
  return normalizeProfile({ id: "company", name: "Company", setup: "ready", credits: 1000, fighters, ...fields }, "computer");
}

function setCompany(profile, task = "none", screen = "camp") {
  storage.clear();
  useGame.setState({ profiles: [profile], activeId: profile.id, faction: "computer", screen, task, battle: null });
}

function current() {
  return useGame.getState().profiles[0];
}

test("legacy legitimate ranks are faction-specific; the future faction and an isolated ledger never grant ownership", () => {
  const profile = company({ ascension: { progress: {
    computer: { highestCompleted: 6 }, bandit: { highestCompleted: 10 }, undead: { highestCompleted: 11 }, pirate: { highestCompleted: 10 },
  } } });
  assert.deepEqual(relicRanks(profile), { shield: 6, sword: 10 });
  assert.equal(dealerOwned(profile), false);
  assert.equal(dealerMastered({ shield: 10, sword: 10, claw: 10, blood: 10 }), false);
  assert.equal(dealerMastered({ shield: 10, sword: 10, claw: 10, blood: 10, breeze: 10 }), true);
  setCompany(profile);
  assert.match(useGame.getState().importSave(JSON.stringify({ ascensionPlaytest: true, profiles: [profile] })), /only be imported/);
  assert.deepEqual(relicRanks(current()), { shield: 6, sword: 10 });
});

test("summit grants Level 1, advances to mastery exactly once, and persists the pending award", () => {
  const rank = (profile) => relicRanks(profile).shield;
  const makeSummit = (profile, level) => {
    const nodes = Array.from({ length: 10 }, (_, i) => ({
      id: `room${i}`, level: i + 1, kind: i === 9 ? "boss" : "fight",
      links: i === 9 ? [] : [`room${i + 1}`],
    }));
    return {
      ...profile,
      runTree: {
        ...(profile.runTree ?? {}), faction: "computer", ascensionLevel: level,
        nodes, currentNodeId: "room9", currentLevel: 10, selectedNodeId: "room9", completedNodeIds: nodes.slice(0, -1).map((node) => node.id),
      },
    };
  };
  let profile = company({ ascension: { progress: { computer: { standardCleared: true } } } });
  for (let level = 1; level <= 10; level++) {
    profile = makeSummit(profile, level);
    const allies = profile.fighters.map(allyFromFighter);
    assert.equal(rank(applyDefeat(profile, allies).profile), level === 1 ? undefined : level - 1);
    profile = applyVictory(profile, allies).profile;
    assert.equal(rank(profile), level);
    assert.equal(profile.runTree.ascensionReward.relicRank, level);
  }
  const replay = applyVictory(makeSummit(profile, 10), profile.fighters.map(allyFromFighter)).profile;
  assert.equal(rank(replay), 10);
  assert.equal(replay.runTree.ascensionReward.relicRank, undefined);
  const serialized = serializeSave([profile], profile.id, false, "computer");
  storage.set("everspire.save.v1", serialized);
  assert.equal(loadSave().profiles[0].runTree.ascensionReward.relicRank, 10);
});

test("relics scale the correct base once and fractional recovery is earned without a minimum", () => {
  for (let rank = 1; rank <= 10; rank++) assert.equal(Math.round(relicBase(200, rank)), 200 + rank);
  assert.equal(relicBase(100, 1), 100.5);
  const recovery = { relicRanks: { blood: 1, breeze: 10 } };
  const hp = Array.from({ length: 20 }, () => passiveRelicRecovery(recovery, "blood", 10));
  assert.equal(hp.filter((value) => value === 11).length, 1);
  const mp = Array.from({ length: 4 }, () => passiveRelicRecovery(recovery, "breeze", 5));
  assert.deepEqual(mp, [5, 5, 5, 6]);
  const profile = company();
  const [warrior, ranger] = profile.fighters.map(allyFromFighter);
  const ally = { ...warrior, melee: 200, dexterity: 200, blockPower: 200, hp: 500, recovery: 10, relicRanks: { shield: 6, sword: 10, blood: 10 } };
  const ranged = { ...ranger, cast: 200, relicRanks: { claw: 10 } };
  const enemy = { ...warrior, id: "enemy", side: "enemy", maxHp: 10000, hp: 10000, melee: 0, blockPower: 0 };
  const action = (unit, kind) => ({ fighterId: unit.id, card: { kind, rank: 1, uid: kind } });
  const random = Math.random;
  Math.random = () => 0.5;
  try {
    const normal = simulateRound([ally, ranged], [enemy], [action(ally, "block"), action(ranged, "ranged")]);
    const damage = (round, source) => round.events.find((event) => ["magic", "melee"].includes(event.kind) && event.sourceId === source)?.amount;
    assert.equal(normal.events.find((event) => event.kind === "block" && event.sourceId === ally.id)?.amount, 206);
    assert.equal(damage(normal, ranger.id), 210);
    const melee = damage(simulateRound([ally], [enemy], [action(ally, "melee")]), ally.id);
    assert.equal(melee, 181);
    const ascension = simulateRound([ally, ranged], [enemy], [action(ally, "block"), action(ranged, "ranged")],
      {}, {}, 1, 1, 0, {}, {}, 1, 1, 1, 1);
    assert.equal(ascension.events.find((event) => event.kind === "block" && event.sourceId === ally.id)?.amount, 200);
    assert.equal(damage(ascension, ranger.id), 200);
  } finally {
    Math.random = random;
  }
});

test("Dealer charges once in the Hall, survives reload, draws from discard and resets after retreat", () => {
  const profile = company({ dealer: { owned: true, charged: false }, ascension: { progress: { computer: { highestCompleted: 3 } } } });
  setCompany(profile);
  useGame.getState().chargeDealer();
  assert.equal(current().credits, 1000);
  useGame.setState({ task: "legends", profiles: [{ ...profile, credits: 249 }] });
  useGame.getState().chargeDealer();
  assert.equal(current().credits, 249);
  useGame.setState({ profiles: [profile] });
  useGame.getState().chargeDealer();
  useGame.getState().chargeDealer();
  assert.equal(current().credits, 750);
  assert.equal(loadSave().profiles[0].dealer.charged, true);
  const start = useGame.getState().startBattle;
  start();
  const original = useGame.getState().battle;
  assert.ok(original.allies.every((unit) => unit.relicRanks.shield === 3));
  const deckBefore = current().deck;
  useGame.setState({ battle: { ...original, ascensionLevel: 7 } });
  useGame.getState().activateDealer();
  assert.equal(current().dealer.charged, true);
  useGame.setState({ battle: { ...original, phase: "playback" } });
  useGame.getState().activateDealer();
  assert.equal(current().dealer.charged, true);
  useGame.setState({ battle: { ...original, draw: [], discard: original.draw } });
  useGame.getState().activateDealer();
  useGame.getState().activateDealer();
  assert.equal(useGame.getState().battle.hand.length, 6);
  assert.equal(useGame.getState().battle.dealerActive, true);
  assert.equal(loadSave().profiles[0].dealer.charged, false);
  useGame.getState().commit();
  useGame.getState().commit();
  useGame.getState().skip();
  assert.equal(useGame.getState().battle.hand.length, 6);
  useGame.getState().retreat();
  assert.equal(current().dealer.charged, false);
  assert.deepEqual(current().deck, deckBefore);
  start();
  assert.equal(useGame.getState().battle.dealerActive, undefined);
  assert.equal(useGame.getState().battle.hand.length, 5);
});


test("Dealer's charge survives an unused victory and stays spent on victory or defeat after activation", () => {
  for (const [outcome, activate] of [["victory", false], ["victory", true], ["defeat", true]]) {
    setCompany(company({ dealer: { owned: true, charged: true } }));
    useGame.getState().startBattle();
    if (activate) useGame.getState().activateDealer();
    const battle = useGame.getState().battle;
    const defeated = (units) => units.map((unit) => ({ ...unit, alive: false, hp: 0 }));
    useGame.setState({ battle: {
      ...battle, phase: "playback", queue: [], cursor: 0,
      allies: outcome === "defeat" ? defeated(battle.allies) : battle.allies,
      enemies: outcome === "victory" ? defeated(battle.enemies) : battle.enemies,
    } });
    useGame.getState().skip();
    assert.equal(useGame.getState().battle.outcome.kind, outcome);
    assert.equal(useGame.getState().battle.dealerActive, false);
    assert.equal(loadSave().profiles[0].dealer.charged, !activate);
  }
});

test("all four factions integrate Standard unlock, ten shared-engine summits, replay, and ledger round trips", () => {
  const factions = [["computer", "shield"], ["bandit", "sword"], ["goblin", "claw"], ["undead", "blood"]];
  const kindByFloor = ["fight", "store", "treasure", "rest", "rest", "elite", "fight", "store", "rest", "boss"];
  const corridor = () => kindByFloor.map((kind, index) => ({
    id: `route-${index + 1}`, level: index + 1, kind, hidden: index === 5, links: index < 9 ? [`route-${index + 2}`] : [],
  }));
  const wizard = { id: "wizard", classId: "wizard", slot: 1, hp: 90000, level: 12,
    points: { stamina: 2000, wisdom: 5000, intelligence: 1000, fortitude: 20 }, backpack: ["heal", null] };
  const profile = company({ credits: 3000, fighters: [wizard, ...company().fighters.filter((fighter) => fighter.id !== "wizard").map((fighter, i) => ({ ...fighter, slot: i + 2 }))],
    deck: Array.from({ length: 5 }, (_, i) => ({ uid: `wave-${i}`, no: i + 1, rank: 12, kind: "scorching-wave" })) });
  const state = () => useGame.getState();
  const patch = (changes) => useGame.setState({ profiles: [{ ...current(), ...changes }] });
  const originalDeck = profile.deck;
  const activate = (id) => {
    for (let i = 0; i < 3 && current().runTree.currentNodeId !== id; i++) state().activateRunNode(id);
    assert.equal(current().runTree.currentNodeId, id);
  };
  const win = () => {
    state().startBattle();
    for (let i = 0; i < 80 && !state().battle.outcome; i++) {
      const wave = state().battle.hand.find((card) => card.kind === "scorching-wave");
      if (wave) {
        if (state().battle.selectedUid !== wave.uid) state().selectCard(wave.uid);
        state().assignTo(wizard.id);
      }
      state().commit();
      if (state().battle.phase === "assign") state().commit();
      state().skip();
    }
    assert.equal(state().battle.outcome?.kind, "victory", state().battle.log.slice(-12).join("\n"));
  };
  const reachSummit = () => {
    const nodes = corridor();
    patch({ runTree: { ...current().runTree, nodes, currentLevel: 9, currentNodeId: "route-9", selectedNodeId: null, completedNodeIds: nodes.slice(0, 9).map((node) => node.id) } });
    activate("route-10");
  };
  const reopen = () => {
    const saved = loadSave();
    useGame.setState({ profiles: saved.profiles, activeId: saved.activeId, faction: saved.faction, battle: null, screen: "home" });
    state().openProfile(saved.activeId);
  };
  setCompany(profile);
  assert.deepEqual(relicRanks(current()), {});
  for (const [index, [faction, relic]] of factions.entries()) {
    state().setFaction(faction);
    assert.equal(current().ascension.progress[faction], undefined);
    state().openRunMap();
    if (index === 0) {
      patch({ runTree: { ...current().runTree, nodes: corridor() } });
      activate("route-1");
      win();
      assert.ok(current().runTree.standardGearReward?.length);
      const beforeClaim = current().credits;
      reopen();
      assert.equal(state().screen, "ascension-reward");
      state().startBattle();
      assert.equal(state().battle, null);
      state().claimFightGear(null);
      state().claimFightGear(null);
      assert.equal(current().credits, beforeClaim + 75);
      assert.equal(state().screen, "map");
      state().startBattle();
      assert.equal(state().battle, null);
    }
    reachSummit();
    win();
    // Resume directly from a saved Standard victory and claim its cache once.
    const balance = current().credits;
    reopen();
    assert.equal(state().screen, "ascend");
    state().claimBossReward("credits");
    state().claimBossReward("credits");
    assert.equal(current().credits, balance + 250);
    assert.equal(current().runTree, undefined);
    state().goHome();
    state().openProfile(profile.id);
    state().setAscensionSelection({ mode: "ascension", faction, level: 1 });
    for (let level = 1; level <= 11; level++) {
      const expected = Math.min(level, 10);
      state().setAscensionSelection({ level: expected });
      state().startAscension(["scorching-wave"]);
      assert.equal(current().runTree.ascensionLevel, expected);
      assert.equal(current().runTree.faction, faction);
      if (index === 0 && level === 1) {
        patch({ runTree: { ...current().runTree, nodes: corridor() } });
        for (let floor = 1; floor <= 10; floor++) {
          activate(`route-${floor}`);
          if (floor === 2) {
            const offers = current().runTree.nodes[1].ascensionStoreCards;
            const credits = current().credits;
            state().buyAscensionCard(offers[0].kind);
            state().buyAscensionCard(offers[0].kind);
            assert.equal(current().credits, credits - 250);
            const block = current().runTree.ascensionDeck.cards.find((card) => card.kind === "block");
            state().removeAscensionCard(block.uid);
            assert.equal(current().credits, credits - 350);
            reopen();
            assert.equal(current().runTree.ascensionDeck.removals, 1);
            assert.deepEqual(current().runTree.nodes[1].ascensionStoreCards.map((offer) => offer.kind), offers.map((offer) => offer.kind));
          }
          if (floor === 3) {
            const count = current().runTree.ascensionDeck.cards.length;
            state().claimTreasure("card");
            state().claimTreasure("card");
            assert.equal(current().runTree.ascensionDeck.cards.length, count + 1);
          }
          if ([1, 6, 7, 10].includes(floor)) {
            win();
            state().continueAfterBattle();
            if (floor !== 10 && state().screen === "ascension-reward") {
              if (floor === 6) state().claimAscensionEliteCard(null);
              state().claimAscensionReward(null);
            }
            if (floor === 1) {
              const original = current().runTree.ascensionDeck;
              state().goHome();
              reopen();
              assert.equal(state().screen, "map");
              assert.equal(current().runTree.currentLevel, 1);
              assert.deepEqual({ ...current().runTree.ascensionDeck }, { burdenApplied: undefined, ...original });
              state().startAscension(["taunt"]);
              assert.deepEqual({ ...current().runTree.ascensionDeck }, { burdenApplied: undefined, ...original });
            }
          }
        }
      } else {
        reachSummit();
        win();
        state().continueAfterBattle();
      }
      assert.equal(state().screen, "ascension-reward");
      assert.equal(current().runTree.ascensionReward.relicRank, level <= 10 ? level : undefined);
      assert.equal(relicRanks(current())[relic], expected);
      const rewardBalance = current().credits;
      if (level === 10) reopen();
      state().claimAscensionReward(null);
      state().claimAscensionReward(null);
      assert.equal(current().credits, rewardBalance + 250);
      assert.equal(state().screen, "camp");
      assert.equal(current().runTree, undefined);
      assert.deepEqual(current().deck, originalDeck);
    }
    assert.equal(current().ascension.progress[faction].highestCompleted, 10);
    assert.equal(dealerOwned(current()), false);
  }
  const exported = serializeSave([current()], profile.id, true, "undead");
  assert.equal(state().importSave(exported), null);
  assert.deepEqual(relicRanks(current()), { shield: 10, sword: 10, claw: 10, blood: 10 });
  assert.deepEqual(current().deck, originalDeck);
  assert.ok(loadSave().muted);
});
