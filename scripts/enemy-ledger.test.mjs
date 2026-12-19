import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";
import { resolve } from "node:path";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const { simulateRound, resolveDrawnAgony } = await vite.ssrLoadModule("/src/game/combat.ts");
const { allyFromFighter, ENEMY_CATALOG, suggestedAllocation } = await vite.ssrLoadModule("/src/game/data.ts");
const { emptyEnemyLedger, foldEnemyLedger, trackAilment } = await vite.ssrLoadModule("/src/game/enemyLedger.ts");
const { loadSave, serializeSave, normalizeProfile } = await vite.ssrLoadModule("/src/game/save.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");

function fighter(classId, slot = 1) {
  return { id: classId, name: classId, classId, slot, level: 1, hp: 1000, points: { ...suggestedAllocation(classId), stamina: 50 } };
}
function ally(id, overrides = {}) {
  return { ...allyFromFighter(fighter(id)), mana: 500, maxMana: 500, ...overrides };
}
function enemy(faction, name, overrides = {}) {
  return { ...ENEMY_CATALOG[faction](1, 1).find((entry) => entry.name === name), ...overrides };
}
function fixed(random, action) {
  const original = Math.random;
  Math.random = () => random;
  try { return action(); } finally { Math.random = original; }
}
function ledger(result, initial = emptyEnemyLedger()) {
  return foldEnemyLedger(initial, result.enemies, result.events);
}
function read(result, name, ability) {
  return result.entries.find((entry) => entry.enemy === name && entry.ability === ability);
}

test("counts instances of the same enemy together across encounters and honors armor, barriers and HP caps", () => {
  const hero = ally("warrior", { hp: 30, maxHp: 100, armor: 10, barrier: 10 });
  const enemies = [enemy("computer","Thrall",{ slot: 1, melee: 40 }), enemy("computer","Thrall",{ id:"second", slot: 2, melee: 40 })];
  const round = simulateRound([hero], enemies, []);
  const first = ledger(round);
  assert.equal(read(first,"Thrall","strike").uses, 2);
  assert.equal(read(first,"Thrall","strike").damage, 30);
  const elite = enemy("computer","Skirmisher", { hp: 60, maxHp: 180, blockPower: 75 });
  const boss = enemy("computer","Warden", { id: "boss", slot: 2, hp: 100, maxHp: 600, blockPower: 100 });
  const next = ledger(simulateRound([ally("warrior")], [elite, boss], []), first);
  assert.equal(read(next,"Skirmisher","Brace").barrier,75);
  assert.equal(read(next,"Warden","Brace").barrier,100);
  assert.equal(read(next,"Thrall","strike").damage,30);
});

test("area attacks count once and Unholy Restoration records actual healing and new barrier", () => {
  const heroes = [ally("warrior", { hp: 50 }), ally("ranger", { slot: 2, hp: 1000, armor: 20 })];
  const banshee = enemy("undead","Banshee");
  const wail = fixed(0, () => simulateRound(heroes,[banshee],[],{}, {},4));
  const result = read(ledger(wail),"Banshee","Wail");
  assert.equal(result.uses,1);
  assert.equal(result.damage,wail.events.filter(({ avatarAction }) => avatarAction === "wail").reduce((sum, event) => sum + event.amount, 0));
  const boss = enemy("undead","Unhallowed");
  const guards = [enemy("undead","Specter", { slot: 2, hp: 98, maxHp: 100 }), enemy("undead","Deathless", { slot: 3, hp: 300, maxHp: 400 })];
  const restoration = fixed(0, () => simulateRound(heroes, [boss, ...guards],[],{}, {},4,1,0,{}, {},1,1,1,8));
  const restored = read(ledger(restoration),"Unhallowed","Unholy Restoration");
  assert.equal(restored.healing,102);
  assert.equal(restored.barrier,75);
  assert.equal(restored.uses,1);
});

test("delayed status damage preserves provenance across rounds and uses actual HP lost", () => {
  const hero = ally("paladin", { hp: 100, maxHp: 100 });
  const zombie = enemy("undead","Rotting Zombie", { melee: 10 });
  const round = fixed(.99, () => simulateRound([hero],[zombie],[],{}, {},4));
  const first = ledger(round);
  const strike = read(first,"Rotting Zombie","melee attack");
  assert.equal(strike.uses,1);
  assert.equal(strike.damage,30);
  const next = fixed(.99, () => simulateRound(round.allies,[enemy("computer","Thrall",{ melee: 0 })],[],{}, {},4,2));
  const both = read(ledger(next, first),"Rotting Zombie","melee attack");
  assert.equal(both.uses,1);
  assert.equal(both.damage,51);

  const bleeding = ally("paladin", { hp: 4, maxHp: 100, bleed: 0 });
  const bandit = enemy("bandit","Knave");
  const archer = enemy("undead","Skeletal Archer");
  trackAilment(bleeding,"bleed",bandit,"bleed strike",0,5);
  trackAilment(bleeding,"bleed",archer,"Bone Volley",5,5);
  bleeding.bleed = 10;
  const split = ledger(simulateRound([bleeding],[enemy("computer","Thrall",{ melee: 0 })],[]));
  assert.equal(read(split,"Knave","bleed strike").damage,2);
  assert.equal(read(split,"Skeletal Archer","Bone Volley").damage,2);
  assert.equal(read(split,"Skeletal Archer","Bone Volley").uses,0);
});

test("Infection and Fireball attribute later capped damage to the original ability", () => {
  const hero = ally("warrior", { hp: 100, maxHp: 100 });
  const soothsayer = enemy("goblin", "Goblin Soothsayer");
  const infection = fixed(0, () => simulateRound([hero], [soothsayer], [], {}, {}, 3));
  const infectionTally = read(ledger(infection), soothsayer.name, "Infect");
  assert.equal(infectionTally.damage, 20);
  assert.equal(infectionTally.uses, 1);

  const driggs = enemy("goblin", "Driggs", { cast: 10 });
  const first = fixed(.4, () => simulateRound([hero], [driggs], [], {}, {}, 3));
  const firstTally = read(ledger(first), driggs.name, "fireball");
  assert.equal(firstTally.damage, 10);
  const silentEnemy = enemy("computer", "Thrall", { melee: 0 });
  const second = simulateRound([{ ...first.allies[0], hp: 6 }], [silentEnemy], [], {}, {}, 3, 2);
  const fullTally = read(ledger(second, ledger(first)), driggs.name, "fireball");
  assert.equal(fullTally.damage, 16);
  assert.equal(fullTally.uses, 1);
});

test("summons are counted separately from healing and Curse of Agony counts the cast and later impact once", () => {
  const caller = enemy("goblin","Goblin Shaman", { goblin: { id: "shaman", tier: "professional", waves: [{ at: 1, amount: 2 }] } });
  const fallen = enemy("goblin","Goblin Scrapper", { id: "fallen", alive: false, hp: 0, slot: 2 });
  const round = fixed(0, () => simulateRound([ally("warrior")],[caller, fallen],[],{}, {},3));
  const reinforcement = read(ledger(round),caller.name,"Encounter Reinforcements");
  assert.equal(reinforcement.uses,1);
  assert.equal(reinforcement.summoned,2);
  assert.equal(reinforcement.healing,0);

  const wielder = enemy("computer","Thrall");
  const cursed = fixed(.99, () => simulateRound([ally("warrior")],[wielder],[],{}, {},1,1,0,{}, {},1,1,1,7,{ wielderId: wielder.id, remaining: 1 }));
  const invocation = cursed.events.find(({ agony }) => agony?.kind === "invoke");
  assert.ok(invocation);
  const impact = resolveDrawnAgony([ally("warrior",{ hp: 15, barrier: 5 })], invocation.agony.cards, () => 0);
  const tally = read(foldEnemyLedger(ledger(cursed), [], impact.events),"Thrall","Curse of Agony");
  assert.equal(tally.uses,1);
  assert.equal(tally.damage,15);
});

test("store commits once, persists its ledger across reload and resets on new expedition", () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const roster = ["warrior","ranger","cleric","wizard"].map((id,i)=>fighter(id,i+1));
  const profile = normalizeProfile({ id: "company", name: "Ledger company", setup: "ready", fighters: roster }, "computer");
  assert.equal(profile.enemyLedger,undefined);
  const node = { id: "room1", level: 1, kind: "fight", links: [], hidden: false };
  const runTree = { faction: "computer", nodes: [node], currentNodeId:node.id, selectedNodeId:null, currentLevel:1, completedNodeIds:[] };
  useGame.setState({ activeId: profile.id, profiles: [{ ...profile, runTree }], battle: null, screen: "map", faction: "computer" });
  const state = () => useGame.getState();
  state().startBattle();
  assert.equal(state().profiles[0].enemyLedger.partial,true);
  state().commit();
  state().commit();
  const recorded = state().profiles[0].enemyLedger;
  assert.equal(read(recorded,"Thrall","strike").uses,2);
  state().skip();
  state().advance();
  assert.deepEqual(state().profiles[0].enemyLedger, recorded);
  assert.deepEqual(loadSave().profiles[0].enemyLedger, recorded);
  const copy = JSON.parse(serializeSave(state().profiles, profile.id, true, "computer"));
  assert.deepEqual(normalizeProfile(copy.profiles[0],"computer").enemyLedger, recorded);
  state().retreat();
  state().abandonExpedition();
  state().setFaction("bandit");
  state().openRunMap();
  assert.deepEqual(state().profiles[0].enemyLedger, emptyEnemyLedger());
});
