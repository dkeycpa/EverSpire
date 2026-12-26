import assert from "node:assert/strict";
import { after, test } from "node:test";
import { resolve } from "node:path";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, resolve: { alias: { "@": resolve("src") } }, server: { middlewareMode: true, ws: false } });
after(() => vite.close());
const data = await vite.ssrLoadModule("/src/game/data.ts");
const combat = await vite.ssrLoadModule("/src/game/combat.ts");
const { makeAscensionDeck, addAscensionCard } = await vite.ssrLoadModule("/src/game/ascensionDeck.ts");
const { normalizeProfile, loadSave, serializeSave } = await vite.ssrLoadModule("/src/game/save.ts");
const { fighterWithEquipment } = await vite.ssrLoadModule("/src/game/equipment.ts");
const { currentMana, restRecovery, tonicRecovery } = await vite.ssrLoadModule("/src/game/expeditionResources.ts");
const { useGame } = await vite.ssrLoadModule("/src/game/store.ts");

const card = (kind, rank = 1, no = 1) => ({ uid: kind, rank, kind, no });
const draft = (classId, i = 0) => ({
  id: classId, name: classId, classId, slot: i + 1, level: 10, hp: 50,
  points: { stamina: 50, fortitude: 10, focus: 6, intelligence: 20, strength: 4 }, mana: 0,
});
const ally = (id, overrides = {}) => ({ ...data.allyFromFighter(draft(id)), hp: 1000, maxHp: 1000, mana: 300, maxMana: 500, recovery: 0, ...overrides });
const foe = () => ({ ...data.ENEMY_CATALOG.computer(1, 1)[0], id: "foe", melee: 0, hp: 9000, maxHp: 9000 });
const turn = (allies, enemies, kind, rank, level, index = 1) => combat.simulateRound(
  allies, enemies, kind ? [{ fighterId: allies[0].id, card: card(kind, rank) }] : [],
  {}, {}, 1, index, 0, {}, {}, 1, 1, level ? rank : undefined, level,
);

test("all fixed utility cards stay at Rank 1 in decks, combat and previews", () => {
  for (const kind of ["resurrect", "piercing-wind", "root", "enfeeble"]) {
    assert.equal(data.canUpgradeCard(kind), false);
    assert.equal(data.combatCardRank(card(kind, 12), 10, 12), 1);
    assert.equal(makeAscensionDeck([draft("ranger")], [kind]).cards.at(-1).rank, 1);
    assert.equal(addAscensionCard(makeAscensionDeck([draft("ranger")]), kind).cards.at(-1).rank, 1);
  }
  for (const kind of ["resurrect", "piercing-wind"]) assert.equal(data.cardManaCost(kind, 12), 100);
  for (const healer of ["cleric", "shamon"]) {
    const standing = ally(healer);
    const fallen = ally("warrior", { slot:2, hp:0, alive:false });
    const result = turn([standing, fallen], [foe()], "resurrect", 10, 8);
    const revived = result.events.find(({ avatarAction }) => avatarAction === "resurrect");
    assert.equal(revived.amount, 375);
    assert.equal(revived.updates.find(({ id }) => id === standing.id).mana, 200);
    assert.ok(revived.updates.some((update) => update.id === fallen.id && update.alive));
  }
  const corpse = { ...foe(), id: "corpse", alive: false, hp: 0, maxHp: 600, slot:2 };
  const result = turn([ally("necromancer", { hp: 450 })], [foe(), corpse], "resurrect", 12, 8);
  assert.ok(result.allies.some((unit) => unit.raisedFromId === "corpse" && unit.slot === 5));
  assert.equal(result.allies[0].mana, 200);
  assert.ok(result.allies[0].hp >= 100);
});

test("Piercing Wind uses full underlying MoT in Levels 2, 8 and 10 at fixed cost and bonus", () => {
  for (const level of [2, 8, 10]) {
    const ranger = ally("ranger", { manaRegen:10 });
    assert.equal(data.windManaRestoration(ranger), 33);
    let result = turn([ranger], [foe()], "piercing-wind", 10, level);
    assert.equal(result.allies[0].windEchoes[0].bonus, .5);
    assert.equal(result.events.find(({ avatarAction }) => avatarAction === "wind").amount, 33);
    assert.equal(result.allies[0].mana, (level === 2 ? 306 : 300) - 100 + 33);
    let restored = result.plays.reduce((sum, play) => sum + play.mana, 0);
    for (let i = 2; i <= 5; i++) {
      result = turn(result.allies, result.enemies, undefined, 1, level, i);
      restored += result.plays.filter((play) => play.kind === "piercing-wind").reduce((sum, play) => sum + play.mana, 0);
    }
    assert.equal(restored, 132);
    assert.equal(result.allies[0].windEchoes.length, 0);
  }
  const ranger = ally("ranger", { mana: 500, manaRegen: 50, relicRanks: { breeze: 10 } });
  assert.equal(data.windManaRestoration(ranger), 161);
  const capped = turn([ranger], [foe()], "piercing-wind", 8);
  assert.equal(capped.allies[0].mana, 500);
  assert.equal(capped.events.find(({ avatarAction }) => avatarAction === "wind").amount, 100);
});

test("Give Blood ranks 1, 2, 5 and 10 use fixed HP offerings and rank-scaled mana", () => {
  for (const [rank, offered, mana] of [[1,100,50],[2,110,55],[3,120,60],[5,140,70],[10,190,95],[15,240,120]]) {
    const source = ally("necromancer", { maxHp: 2000 });
    const recipient = ally("warrior",{ hp: 200, maxHp: 2000, slot: 2 });
    const result = turn([source, recipient], [foe()], "give-blood", rank, 8);
    const transfer = result.events.find(({ avatarAction }) => avatarAction === "giveBlood");
    assert.equal(transfer.amount, Math.round(2 * offered * .75));
    assert.equal(transfer.updates[0].hp, 1000 - offered);
    assert.equal(transfer.updates[0].mana, 300 - mana);
    assert.equal(result.plays.find(({kind}) => kind === "give-blood").healing, transfer.amount);
    assert.equal(transfer.healingOutcome, undefined);
  }
  const source = ally("necromancer",{ hp:71, barrier:500, armor:900 });
  const recipient = ally("warrior",{ hp:800, slot:2 });
  const low = turn([source, recipient], [foe()], "give-blood", 1, 8);
  const result = low.events.find(({ avatarAction }) => avatarAction === "giveBlood");
  assert.equal(result.amount,105);
  assert.equal(result.updates[0].hp,1);
  assert.equal(result.updates[0].barrier,500);
  const cap = turn([source, { ...recipient, hp:999 }], [foe()], "give-blood", 1, 8);
  assert.equal(cap.events.find(({ avatarAction }) => avatarAction === "giveBlood").amount,1);
  const noBlood = turn([{ ...source, hp:1 }, recipient], [foe()], "give-blood", 1, 8);
  assert.ok(!noBlood.events.some(({ avatarAction }) => avatarAction === "giveBlood"));
});

const storage = new Map();
globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value) };
const state = () => useGame.getState();
const current = () => state().profiles[0];
const node = (id, level, kind, links = []) => ({ id, level, kind, links, hidden: false });
const nodes = [
  node("first",1,"fight",["shop"]), node("shop",2,"store",["rest"]),
  node("rest",3,"rest",["second"]), node("second",4,"fight",["floor5"]),
  ...Array.from({length:6}, (_,index)=>{ const level=index+5; return node("floor"+level,level,level === 10 ? "boss" : level === 9 ? "rest" : "fight",level < 10 ? ["floor"+(level+1)] : []); }),
];
const roster = ["warrior", "ranger", "cleric", "wizard"].map(draft);
function setup(options = {}, screen = "camp") {
  storage.clear();
  const profile = normalizeProfile({ id:"company", name:"Endurance", setup:"ready", fighters:roster, credits:100, ...options },"computer");
  useGame.setState({ screen, faction:"computer", activeId:profile.id, profiles:[profile], battle:null });
  return profile;
}
function route(selectedNodeId, currentNodeId = null, ascensionLevel) {
  return { faction:"computer", nodes, selectedNodeId, ascensionLevel, currentNodeId,
    currentLevel:currentNodeId ? nodes.find(({id}) => id === currentNodeId).level : 0,
    completedNodeIds:currentNodeId ? [currentNodeId] : [] };
}

test("old cards and missing MP migrate once without losing current expedition or changing credits", () => {
  const first = setup({ fighters: [{ ...roster[0], mana:undefined }, ...roster.slice(1)], runTree:route(null, "first"),
    deck:[card("resurrect", 8, 15), card("piercing-wind", 5, 19), card("melee", 3, 20)],
  });
  assert.deepEqual(first.deck.map(({ uid, rank, no, retiredRank }) => [uid, rank, no, retiredRank]), [
    ["resurrect",1,15,8],["piercing-wind",1,19,5],["melee",3,20,undefined],
  ]);
  assert.equal(first.fighters[0].mana,data.fighterGearStats(first.fighters[0]).mana);
  assert.equal(first.fighters[1].mana,0);
  const roundTrip = normalizeProfile(JSON.parse(serializeSave([first],first.id,false,"computer")).profiles[0],"computer");
  assert.equal(roundTrip.credits,first.credits);
  assert.deepEqual(roundTrip.deck,first.deck);
  assert.equal(roundTrip.runTree.currentNodeId,"first");
  assert.equal(roundTrip.fighters[1].mana,0);
  const changed = fighterWithEquipment(first.fighters[1], { finger:"agate-ring" });
  assert.equal(changed.mana,0);
  assert.equal(fighterWithEquipment(changed,{}).mana,0);
});

test("Standard scouting leaves resources alone, entering the first room refills once and commitment survives resume", () => {
  setup();
  state().openRunMap();
  assert.equal(current().fighters[0].mana,0);
  assert.equal(current().fighters[0].hp,50);
  state().returnFromScout();
  assert.equal(state().screen,"camp");
  useGame.setState({ profiles:[{...current(),runTree: route("first")}], screen:"map" });
  state().enterRunNode();
  const filled = current().fighters[0];
  assert.equal(filled.mana,data.fighterGearStats(filled).mana);
  assert.equal(filled.hp,data.fighterGearStats(filled).hp);
  state().returnFromScout();
  state().setFaction("bandit");
  assert.equal(state().screen,"map");
  assert.equal(state().faction,"computer");
  state().startBattle();
  useGame.setState({ battle:{ ...state().battle, allies:state().battle.allies.map((unit) => ({ ...unit, hp:175, mana:0 })) } });
  state().retreat();
  assert.equal(state().screen,"map");
  state().goHome();
  state().openProfile(current().id);
  assert.equal(state().screen,"map");
  assert.equal(current().fighters[0].mana,0);
  assert.equal(current().fighters[0].hp,175);
  state().startBattle();
  assert.equal(state().battle.allies[0].mana,0);
  assert.equal(state().battle.allies[0].hp,175);
  state().retreat();
  state().abandonExpedition();
  assert.equal(state().screen,"camp");
  assert.equal(current().runTree,undefined);
  assert.equal(current().fighters[0].mana,0);
});

test("merchants and rest restore exact pool amounts and do not repeat transactions", () => {
  for (const level of [undefined,2,8,10]) {
    setup({runTree:route(null,"shop",level)}, "map");
    const fighter = current().fighters[0];
    const hp = tonicRecovery(fighter,"hp");
    const mana = tonicRecovery(fighter,"mana");
    state().buyRunTonic("hp",fighter.id,hp.current);
    state().buyRunTonic("mana",fighter.id,mana.current);
    state().buyRunTonic("mana",fighter.id,mana.current);
    assert.equal(current().credits,64);
    assert.equal(current().fighters[0].hp,50+hp.restore);
    assert.equal(current().fighters[0].mana,mana.restore);
    const expected = restRecovery(current().fighters[0]);
    useGame.setState({profiles:[{...current(),runTree:{...current().runTree, selectedNodeId:"rest"}}]});
    state().enterRunNode();
    assert.deepEqual({hp:current().fighters[0].hp,mana:current().fighters[0].mana},expected);
    state().enterRunNode();
    assert.equal(current().fighters[0].mana,expected.mana);
    assert.equal(loadSave().profiles[0].fighters[0].mana,expected.mana);
  }
  setup({runTree:route(null,"shop"), credits:17},"map");
  state().buyRunTonic("mana","warrior",0);
  assert.equal(current().credits,17);
  assert.equal(current().fighters[0].mana,0);
  const fighter = current().fighters[0];
  assert.equal(tonicRecovery({...fighter,mana:data.fighterGearStats(fighter).mana},"mana").restore,0);
  assert.equal(tonicRecovery({...fighter,hp:0},"mana").restore,0);
});

test("Ascension starts full and committed; resolved defeat closes the save before playback", () => {
  setup({ ascension: { selection:{ mode:"ascension", faction:"computer", level:10 }, progress:{ computer:{ standardCleared:true, highestCompleted:9 } } } });
  state().startAscension([]);
  assert.equal(current().fighters[0].mana,data.fighterGearStats(current().fighters[0]).mana);
  state().returnFromScout();
  assert.equal(state().screen,"map");
  setup({runTree:{...route(null,"first"),completedNodeIds:[]}},"map");
  state().startBattle();
  const battle=state().battle;
  useGame.setState({battle:{...battle,
    allies:battle.allies.map((unit,i)=>({...unit,hp:i===0?1:0,alive:i===0,mana:0})),
    enemies:[{...foe(),melee:10000}],
  }});
  state().commit();
  state().commit();
  assert.equal(state().battle.phase,"playback");
  assert.equal(loadSave().profiles[0].runTree,undefined);
  const credits=current().credits;
  state().skip();
  assert.equal(state().battle.outcome.kind,"defeat");
  assert.equal(current().credits,credits);
  state().continueAfterBattle();
  assert.equal(state().screen,"camp");
  assert.equal(current().fightRecords.filter((record)=>record.outcome==="defeat").length,1);
});

test("general card growth is linear across power, ranks and mana, with previews matching combat", () => {
  const ranger = ally("ranger", { cast: 100, maxMana: 5000, mana: 2000, dexterity: 0 });
  const wizard = ally("wizard", { cast: 100, maxMana: 5000, mana: 2000, dexterity: 0 });
  const enemy = foe();
  const random = Math.random;
  Math.random = () => .99;
  try {
    for (const [rank, effect, mana] of [[1,100,50],[2,110,55],[3,120,60],[5,140,70],[10,190,95],[15,240,120],[20,290,145]]) {
      assert.equal(data.scaledEffect(100, rank), effect);
      assert.equal(data.cardManaCost("ranged", rank), mana);
      const shot = turn([ranger], [enemy], "ranged", rank, 8);
      assert.equal(shot.events.find((event) => event.damageOutcome).amount, effect);
      assert.equal(shot.allies[0].mana, 2000 - mana);
      assert.equal(data.cardPreview(ranger, "ranged", rank, 8), `Range ${effect} · Mana ${mana}`);

      const wave = turn([wizard], [enemy, { ...enemy, id: "spill", slot: 2 }], "scorching-wave", rank, 8);
      assert.deepEqual(wave.events.filter((event) => event.damageOutcome).map((event) => event.amount),
        [Math.round(effect * 1.1), Math.round(effect * .5)]);
      assert.equal(data.cardManaCost("old-toby", rank), 0);

    }
    const cleric = ally("cleric", { hp: 100, healPower: 100, blockPower: 100 });
    assert.match(data.cardPreview(cleric, "block", 5, 8), /^Barrier 105/);
    const mend = turn([cleric], [enemy], "mend", 5, 8);
    assert.equal(mend.plays.find((play) => play.kind === "mend").healing, 105);

    const necromancer = ally("necromancer", { hp: 100, cast: 100, mana: 500, maxMana: 1000 });
    const blood = turn([necromancer], [{ ...enemy, hp: 70 }], "take-blood", 5, 8);
    const credited = blood.plays.find((play) => play.kind === "take-blood");
    assert.equal(credited.damage, 70);
    assert.equal(credited.healing, 105);
  } finally {
    Math.random = random;
  }
});

test("Old Toby uses 3× MoT at Rank 1 for all classes and the requested recovery values", () => {
  for (const mot of [10, 20, 30, 40, 50, 75, 100]) {
    const unit = ally("wizard", { maxMana: 500, manaRegen: mot - 1, cast: 999 });
    const { installment, recurring, followups } = data.oldTobyRecovery(unit);
    assert.deepEqual([installment, installment + followups * recurring], [mot * 3, mot * 3 + 3 * Math.round(mot * 1.5)]);
  }
  for (const classId of ["warrior", "paladin", "rogue", "ranger", "cleric", "shamon", "wizard", "necromancer"]) {
    const unit = ally(classId, { mana: 0, manaRegen: 10, cast: 0 });
    const round = turn([unit], [foe()], "old-toby", 15, 10);
    assert.equal(round.allies[0].mana, 33);
    assert.deepEqual(round.plays.map(({ rank, uses, mana }) => [rank, uses, mana]), [[1, 1, 33]]);
    assert.equal(round.events.find(({ avatarAction }) => avatarAction === "oldToby").healingOutcome, undefined);
    assert.equal(round.allies[0].tobyEchoes?.length ?? 0, data.isCaster(classId) ? 1 : 0);
  }
});

test("Old Toby gifts use the caster's recovery, stay fixed and tally actual mana once", () => {
  for (const classId of ["wizard", "necromancer"]) {
    for (const level of [undefined, 2, 8, 10]) {
      const caster = ally(classId, { mana: 0, manaRegen: 30, cast: 0 });
      const recipient = ally("warrior", { mana: 0, maxMana: 500, manaRegen: 0, slot: 2 });
      const enemies = [foe()];
      let round = combat.simulateRound([caster, recipient], enemies, [{ fighterId: caster.id, card: card("old-toby", 15) }],
        {}, {}, 1, 1, 0, {}, { [caster.id]: recipient.id }, 1, 1, 15, level);
      assert.equal(round.events.find(({ avatarAction }) => avatarAction === "oldToby").amount, 93);
      assert.equal(round.allies[1].tobyEchoes[0].amount, 47);
      let uses = 1;
      let restored = 93;
      for (let i = 2; i <= 5; i++) {
        round = turn(round.allies.map((unit) => ({ ...unit, mana: 0, manaRegen: unit === round.allies[0] ? 300 : 0 })),
          enemies, undefined, 15, level, i);
        for (const play of round.plays.filter(({ kind }) => kind === "old-toby")) {
          assert.equal(play.classId, classId);
          restored += play.mana;
          uses += play.uses;
        }
      }
      assert.equal(restored, 234);
      assert.equal(uses, 1);
      assert.equal(round.allies[1].tobyEchoes.length, 0);
    }
  }
});

test("Old Toby coexists with other installments and honors MP caps and fallen fighters", () => {
  const wizard = ally("wizard", { mana: 490, manaRegen: 10, cast: 999 });
  const first = turn([wizard], [foe()], "old-toby", 15, 8);
  assert.equal(first.plays[0].mana, 10);
  const full = turn(JSON.parse(JSON.stringify(first.allies)), [foe()], "old-toby", 15, 8, 2);
  assert.deepEqual(full.plays.map(({ uses, mana }) => [uses, mana]), [[1, 0]]);
  assert.equal(full.allies[0].tobyEchoes.length, 2);
  const stacked = turn(full.allies.map((unit) => ({ ...unit, mana: 0 })), [foe()], undefined, 1, 8, 3);
  assert.deepEqual(stacked.plays.map(({ uses, mana }) => [uses, mana]), [[0,17],[0,17]]);
  const defeated = turn([{ ...stacked.allies[0], hp: 1, mana: 0 }], [{ ...foe(), melee: 5000 }], undefined, 1, 8, 4);
  assert.equal(defeated.allies[0].alive, false);
  assert.equal(defeated.allies[0].tobyEchoes.length, 0);
  const nextEncounter = data.allyFromFighter({ ...draft("wizard"), mana: defeated.allies[0].mana });
  assert.equal(nextEncounter.tobyEchoes, undefined);
});

test("Suggested Wizard allocation, equipment and the Breeze relic feed the shared underlying MoT", () => {
  const points = data.suggestedAllocation("wizard");
  for (const [level, mp, mot, tick, total] of [
    [1,595,9,27,108], [3,735,13,39,156], [5,875,17,51,204], [10,1225,28,84,336], [15,1575,39,117,468],
  ]) {
    const unit = data.allyFromFighter({ ...draft("wizard"), level, points });
    const recovery = data.oldTobyRecovery(unit);
    assert.deepEqual([unit.maxMana, data.underlyingManaRecovery(unit), recovery.installment, recovery.installment * (1 + recovery.followups)],
      [mp, mot, tick, total]);
  }
  const built = { ...draft("wizard"), level: 1, points };
  const geared = data.allyFromFighter({ ...built, equipment: { finger: "beveled-brass-ring" } });
  assert.ok(data.oldTobyRecovery(geared).installment > 27);
  const standard = { ...geared, relicRanks: { breeze: 10 } };
  assert.equal(data.oldTobyRecovery(standard).installment, data.windManaRestoration(standard));
  assert.ok(data.oldTobyRecovery(standard).installment > data.oldTobyRecovery(geared).installment);
});

test("retired Old Toby preserves permanent and temporary card identity without inventing refunds", () => {
  const temp = makeAscensionDeck(roster, ["old-toby"]);
  assert.equal(temp.cards.at(-1).rank, 1);
  assert.equal(addAscensionCard(temp, "old-toby").cards.at(-1).rank, 1);
  temp.cards.at(-1).rank = 10;
  const original = setup({ deck: [card("old-toby", 10, 45), card("ranged", 3, 46)], runTree: { ...route(null, "first", 8), ascensionDeck: temp } });
  assert.equal(original.deck[0].rank, 1);
  assert.equal(original.deck[0].retiredRank, 10);
  assert.equal(original.deck[0].uid, "old-toby");
  assert.equal(original.deck[0].no, 45);
  assert.equal(original.deck[1].rank, 3);
  assert.equal(original.runTree.ascensionDeck.cards.find(({kind})=>kind==="old-toby").rank, 1);
  assert.equal(original.runTree.ascensionDeck.cards.find(({kind})=>kind==="old-toby").uid, temp.cards.at(-1).uid);
  assert.equal(original.runTree.ascensionDeck.cards.find(({kind})=>kind==="old-toby").retiredRank, undefined);
  state().upgradeCard("old-toby");
  assert.equal(current().credits, original.credits);
  let migrated = original;
  for (let i = 0; i < 3; i++) {
    const saved = serializeSave([migrated], migrated.id, false, "computer");
    state().importSave(saved);
    migrated = loadSave().profiles[0];
    assert.deepEqual(migrated.deck, original.deck);
    assert.equal(migrated.credits, original.credits);
    assert.equal(migrated.runTree.currentNodeId, original.runTree.currentNodeId);
  }
});
