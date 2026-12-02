'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
globalThis.ROGUE_DATA = require('../rogue/data.js');
const C = require('../rogue/combat.js');
const E = require('../rogue/extraction.js');
const NOW = 1800000000000;
const json = value => JSON.stringify(value);
function profile(id = 1) { const p = E.createProfile(NOW); E.chooseStarter(p, id); return p; }
function state(options = {}) {
  const p = profile(options.starter || 1);
  return {profile: p, expedition: E.deploy(p, {seed: options.seed || 'FIELD-1', bag: options.bag || {potion: 2, ball: 3, ultraball: 1}})};
}
function rejected(bundle, action) { const before = json(bundle); assert.throws(action, Error); assert.equal(json(bundle), before); }
function addOwned(p, id, level = 8) {
  const mon = C.createMon(id, level, E.random({rngState: id * 109 + p.storage.length})); mon.uid = `owned-${p.storage.length}-${mon.uid}`; mon.wounded = false;
  p.storage.push(mon); if (!p.seen.includes(id)) p.seen.push(id); if (!p.caught.includes(id)) p.caught.push(id); return mon;
}
function pathTo(expedition, target) {
  const {w, h, tiles} = expedition.map, start = expedition.position;
  const queue = [start], previous = new Map([[`${start.x},${start.y}`, null]]);
  for (let index = 0; index < queue.length; index++) {
    const point = queue[index];
    if (point.x === target.x && point.y === target.y) break;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const next = {x: point.x + dx, y: point.y + dy}, key = `${next.x},${next.y}`;
      if (next.x < 0 || next.y < 0 || next.x >= w || next.y >= h || !E.TILE_TYPES[tiles[next.y][next.x]].walkable || previous.has(key)) continue;
      previous.set(key, point); queue.push(next);
    }
  }
  let cursor = target, result = []; assert.ok(previous.has(`${target.x},${target.y}`), 'target must be reachable');
  while (cursor.x !== start.x || cursor.y !== start.y) { result.push(cursor); cursor = previous.get(`${cursor.x},${cursor.y}`); }
  return result.reverse();
}
function walk(s, target) {
  for (const tile of pathTo(s.expedition, target)) {
    assert.equal(s.expedition.phase, 'field');
    E.move(s.profile, s.expedition, tile.x - s.expedition.position.x, tile.y - s.expedition.position.y);
  }
}
function searchFirst(s) { walk(s, {x: 12, y: 32}); return E.search(s.profile, s.expedition, 'poi-0'); }
function battleFixture(s) {
  const point = s.expedition.points.find(p => p.type === 'nest');
  s.expedition.position = {x: point.x, y: point.y}; s.expedition.maxDepth = 34 - point.y;
  E.search(s.profile, s.expedition, point.id); assert.equal(s.expedition.phase, 'battle'); return s.expedition.battle;
}
function nextRollBelow(expedition, ceiling) {
  for (let seed = 0; seed < 1000000; seed++) {
    if (E.random({rngState: seed})() < ceiling) { expedition.rngState = seed; return; }
  }
  throw new Error('unable to find deterministic capture roll');
}
function captureFixture(s) {
  const b = battleFixture(s), mon = b.enemies[0]; mon.hp = 1; mon.status = 'sleep'; mon.sleepTurns = 3;
  nextRollBelow(s.expedition, .0001);
  E.combatAction(s.profile, s.expedition, {type: 'ball', ball: 'ultraball'});
  assert.equal(s.expedition.phase, 'capture'); return s.expedition.pendingCapture;
}
function returnExit(s) { s.expedition.position = {x: 12, y: 34}; return E.extract(s.profile, s.expedition, {holdMs: 3000}); }

test('browser and CommonJS share API; module has no dependency on old run or global random', () => {
  assert.equal(E, globalThis.Extraction); assert.equal(E, globalThis.PokemonExtraction);
  const source = fs.readFileSync(path.resolve(__dirname, '../rogue/extraction.js'), 'utf8');
  assert.equal(/Math\s*\.\s*random\s*\(/.test(source), false); assert.equal(/RogueRun/.test(source), false);
  const sandbox = {}; sandbox.globalThis = sandbox; vm.runInNewContext(source, sandbox);
  assert.equal(typeof sandbox.PokemonExtraction.move, 'function');
});

test('initial camp and one-time starter match management contract', () => {
  const p = E.createProfile(NOW);
  assert.equal(p.money, 1000); assert.deepEqual(p.materials, {scrap: 8, crystal: 2, herb: 6});
  assert.deepEqual(p.buildings, {clinic: 1, storage: 1, garden: 1, workshop: 0, training: 0});
  assert.deepEqual(p.production, {garden: NOW}); assert.equal(p.managementJobCounter, 0);
  assert.deepEqual(E.deserialize(E.serialize({profile: p, expedition: null})).profile, p);
  rejected(p, () => E.deploy(p, {seed: 'no-starter', bag: {}}));
  E.chooseStarter(p, 4); assert.equal(p.roster[0].id, 4); assert.equal(p.roster[0].level, 8);
  rejected(p, () => E.chooseStarter(p, 7));
});

test('deployment clones every mon subobject and deducts only selected supplies', () => {
  const p = profile(), reserve = addOwned(p, 7), starter = p.roster[0], before = p.bag.potion;
  const expedition = E.deploy(p, {seed: 'clones', partyUids: [starter.uid, reserve.uid], bag: {potion: 2, ball: 4}});
  assert.equal(p.bag.potion, before - 2); assert.equal(expedition.bag.potion, 2);
  assert.deepEqual(p.activeOriginUids, expedition.originUids); assert.equal(p.activeExpeditionId, expedition.id);
  assert.notEqual(expedition.party[0], starter); assert.notEqual(expedition.party[0].moves, starter.moves); assert.notEqual(expedition.party[0].ivs, starter.ivs);
  expedition.party[0].hp--; expedition.party[0].moves[0].pp--;
  assert.equal(starter.hp, starter.maxHp); assert.equal(starter.moves[0].pp, starter.moves[0].maxPp);
});

test('deployment rejects duplicate/unknown/fainted/working mons, overcapacity and insufficient stock atomically', () => {
  const p = profile(), uid = p.roster[0].uid;
  for (const options of [
    {partyUids: [uid, uid], bag: {}}, {partyUids: ['missing'], bag: {}},
    {partyUids: [uid], bag: {ball: 13}}, {partyUids: [uid], bag: {ball: 12, potion: 1}},
    {partyUids: [uid], bag: {potion: -1}}, {partyUids: [uid], bag: {missing: 1}}
  ]) rejected(p, () => E.deploy(p, {seed: 'invalid', ...options}));
  p.roster[0].hp = 0; rejected(p, () => E.deploy(p, {seed: 'invalid', bag: {}})); C.heal(p.roster[0]);
  p.workers.garden = uid; rejected(p, () => E.deploy(p, {seed: 'worker', partyUids: [uid], bag: {}})); p.workers.garden = null;
  p.buildings.training = 1;
  p.jobs.push({id: 'job-1', type: 'train', buildingId: 'training', startedAt: NOW, readyAt: NOW + 10000, uid, levels: 1, cost: {money: 20}, paid: true, collected: false});
  rejected(p, () => E.deploy(p, {seed: 'training', partyUids: [uid], bag: {}}));
  const restored = E.deserialize(E.serialize({profile: p, expedition: null})); assert.deepEqual(restored.profile.jobs, p.jobs);
});

test('seeded 24x36 fields and loot repeat; all POIs/exits are reachable', () => {
  const a = state({seed: 'repeat'}), b = state({seed: 'repeat'}), c = state({seed: 'different'});
  assert.deepEqual(a.expedition, b.expedition); assert.notDeepEqual(a.expedition.map.tiles, c.expedition.map.tiles);
  assert.equal(a.expedition.map.w, 24); assert.equal(a.expedition.map.h, 36);
  assert.equal(a.expedition.points.filter(p => p.type === 'exit').length, 3);
  for (const point of a.expedition.points) assert.ok(pathTo(a.expedition, point).length >= 0);
  assert.equal(a.expedition.route, undefined); assert.equal(a.expedition.act, undefined); assert.equal(a.expedition.rewards, undefined);
});

test('invalid movement/search/extraction consumes no step, resource or RNG', () => {
  const s = state();
  rejected(s, () => E.move(s.profile, s.expedition, 1, 1)); rejected(s, () => E.move(s.profile, s.expedition, 0, 0));
  rejected(s, () => E.search(s.profile, s.expedition, 'poi-12'));
  rejected(s, () => E.extract(s.profile, s.expedition, {holdMs: 3000}));
  walk(s, {x: 12, y: 34}); rejected(s, () => E.move(s.profile, s.expedition, 0, 1));
  rejected(s, () => E.extract(s.profile, s.expedition, {holdMs: 2999}));
});

test('real deployment -> walking -> cache search -> hold extraction banks once', () => {
  const s = state(), p = s.profile, e = s.expedition, money = p.money, herb = p.materials.herb;
  const lootEvents = searchFirst(s); assert.equal(e.phase, 'field'); assert.equal(e.lootUnits, 1);
  assert.equal(p.money, money); assert.equal(p.materials.herb, herb); assert.ok(lootEvents.some(x => x.type === 'loot'));
  const pending = JSON.parse(json(e.pendingLoot));
  rejected(s, () => E.search(p, e, 'poi-0'));
  walk(s, {x: 12, y: 34}); const checkpoint = e.rngState;
  const events = E.extract(p, e, {holdMs: 3000});
  assert.equal(e.phase, 'extracted'); assert.equal(e.rngState, checkpoint); assert.equal(p.money, money + pending.money);
  assert.equal(p.materials.herb, herb + pending.materials.herb); assert.equal(p.activeExpeditionId, null); assert.deepEqual(p.activeOriginUids, []);
  assert.equal(p.stats.extractions, 1); assert.equal(e.pendingLoot.money, 0); assert.equal(e.cargoUsed, 0);
  assert.ok(events.some(x => x.type === 'extract'));
  const after = json(s); assert.deepEqual(E.extract(p, e, {holdMs: 3000}), []); assert.deepEqual(E.returnToBase(p, e), []); assert.equal(json(s), after);
  assert.deepEqual(E.deserialize(E.serialize(s)), s);
});

test('used carried supplies stay spent; unconsumed supplies return on either outcome', () => {
  for (const success of [false, true]) {
    const p = profile(), original = p.bag.potion;
    const e = E.deploy(p, {seed: 'supplies', bag: {potion: 2}}), s = {profile: p, expedition: e};
    e.party[0].hp -= 10; E.useItem(p, e, 'potion', 0);
    assert.equal(e.bag.potion, 1); assert.equal(p.bag.potion, original - 2);
    if (success) returnExit(s); else E.returnToBase(p, e);
    assert.equal(p.bag.potion, original - 1);
    const after = json(s); E.returnToBase(p, e); assert.equal(json(s), after);
  }
});

test('capture stays unbanked and absent from permanent dex until successful extraction', () => {
  const s = state({seed: 'capture-bank'}), originalCaught = s.profile.caught.slice(), mon = captureFixture(s);
  assert.deepEqual(s.profile.caught, originalCaught); assert.ok(s.profile.seen.includes(mon.id)); assert.equal(s.profile.storage.length, 0);
  E.resolveCapture(s.profile, s.expedition, {choice: 'keep'});
  assert.equal(s.expedition.cargo.length, 1); assert.equal(s.expedition.cargoUsed, 3); assert.equal(s.profile.storage.length, 0);
  const uid = mon.uid; returnExit(s);
  assert.equal(s.profile.storage.length, 1); assert.equal(s.profile.storage[0].uid, uid); assert.ok(s.profile.caught.includes(mon.id));
  assert.equal(s.profile.stats.captures, 1); assert.equal(s.expedition.cargo.length, 0);
  const saved = json(s); E.returnToBase(s.profile, s.expedition); assert.equal(json(s), saved);
});

test('failure loses new captures and loot, returns only original mons wounded at20%, settles once', () => {
  const s = state({seed: 'capture-loss'}), p = s.profile, e = s.expedition;
  const money = p.money, storage = p.storage.length, dex = p.caught.slice(), originUid = e.party[0].uid;
  searchFirst(s); captureFixture(s); E.resolveCapture(p, e, {choice: 'keep'});
  assert.ok(e.pendingLoot.money > 0); assert.equal(e.cargo.length, 1);
  E.returnToBase(p, e);
  assert.equal(e.phase, 'lost'); assert.equal(p.money, money); assert.equal(p.storage.length, storage); assert.deepEqual(p.caught, dex);
  assert.equal(e.pendingLoot.money, 0); assert.equal(e.cargo.length, 0); assert.equal(e.cargoUsed, 0);
  assert.equal(p.roster[0].uid, originUid); assert.equal(p.roster[0].hp, Math.max(1, Math.floor(p.roster[0].maxHp * .2))); assert.equal(p.roster[0].wounded, true);
  assert.notEqual(p.roster[0], e.party[0]); assert.equal(p.stats.failures, 1); assert.equal(p.activeExpeditionId, null);
  const after = json(s); E.returnToBase(p, e); assert.equal(json(s), after);
  const costBefore = p.money; E.healAtBase(p, originUid); assert.ok(p.money < costBefore); assert.equal(p.roster[0].wounded, false); assert.equal(p.roster[0].hp, p.roster[0].maxHp);
});

test('actual combat defeat triggers failure settlement without separate return call', () => {
  const s = state(), b = battleFixture(s), p = s.expedition.party[0];
  p.hp = 1; p.status = 'poison'; p.moves = [{id: 'protect', pp: 10, maxPp: 10}];
  E.combatAction(s.profile, s.expedition, {type: 'move', index: 0});
  assert.equal(s.expedition.phase, 'lost'); assert.equal(s.expedition.settled, true); assert.equal(s.profile.activeExpeditionId, null);
  assert.equal(s.profile.stats.failures, 1); assert.equal(s.profile.roster[0].wounded, true);
  rejected(s, () => E.combatAction(s.profile, s.expedition, {type: 'move', index: 0}));
});

test('full cargo forces an explicit capture release and never grows beyond capacity', () => {
  const s = state(), captured = captureFixture(s);
  s.expedition.lootUnits = s.expedition.capacity - 2; s.expedition.cargoUsed = s.expedition.lootUnits;
  rejected(s, () => E.resolveCapture(s.profile, s.expedition, {choice: 'keep'}));
  E.resolveCapture(s.profile, s.expedition, {choice: 'release'});
  assert.equal(s.expedition.phase, 'field'); assert.equal(s.expedition.cargo.length, 0); assert.equal(s.expedition.pendingCapture, null);
  assert.equal(s.profile.storage.some(m => m.uid === captured.uid), false);
});

test('search respects cargo capacity before marking points or consuming RNG', () => {
  const s = state(); walk(s, {x: 12, y: 32});
  s.expedition.lootUnits = s.expedition.capacity; s.expedition.cargoUsed = s.expedition.capacity;
  rejected(s, () => E.search(s.profile, s.expedition, 'poi-0'));
  assert.equal(s.expedition.points.find(p => p.id === 'poi-0').searched, false);
});

test('battle save rebinds expedition references, preserves zeroHP/status/counters/RNG and resumes exactly', () => {
  const p = profile(), reserve = addOwned(p, 7), e = E.deploy(p, {seed: 'battle-save', partyUids: [p.roster[0].uid, reserve.uid], bag: {potion: 2}}), s = {profile: p, expedition: e};
  const b = battleFixture(s); e.party[1].hp = 0; e.party[1].status = 'poison'; e.party[1].toxic = true; e.party[1].toxicTurns = 3;
  e.party[0].status = 'sleep'; e.party[0].sleepTurns = 2; e.party[0].confusionTurns = 3; e.party[0].stages.eva = 2;
  const loaded = E.deserialize(E.serialize(s)), le = loaded.expedition;
  assert.equal(le.battle.player, le.party); assert.equal(le.battle.bag, le.bag); assert.notEqual(le.party[0], loaded.profile.roster[0]);
  assert.equal(le.party[1].hp, 0); assert.equal(le.party[1].toxicTurns, 3); assert.equal(le.party[0].sleepTurns, 2); assert.equal(le.party[0].confusionTurns, 3);
  assert.equal(le.rngState, e.rngState); assert.deepEqual(le.battle.enemies, b.enemies);
  assert.deepEqual(E.combatAction(p, e, {type: 'move', index: 0}), E.combatAction(loaded.profile, le, {type: 'move', index: 0}));
  assert.deepEqual(s, loaded);
});

test('pending capture survives reload and still only banks once', () => {
  const s = state({seed: 'pending-save'}); const mon = captureFixture(s);
  const loaded = E.deserialize(E.serialize(s)); assert.equal(loaded.expedition.pendingCapture.uid, mon.uid);
  E.resolveCapture(loaded.profile, loaded.expedition, {choice: 'keep'}); returnExit(loaded);
  assert.equal(loaded.profile.storage.filter(m => m.uid === mon.uid).length, 1);
  rejected(loaded, () => E.resolveCapture(loaded.profile, loaded.expedition, {choice: 'keep'}));
});

test('locked exits cannot extract early and unlock by exploration depth', () => {
  const s = state(), e = s.expedition, exit = e.points.find(p => p.id === 'exit-ridge');
  assert.equal(exit.locked, true); e.position = {x: exit.x, y: exit.y};
  rejected(s, () => E.extract(s.profile, e, {holdMs: 3000}));
  E.move(s.profile, e, 1, 0); assert.equal(exit.locked, false);
  if (e.phase === 'battle') E.returnToBase(s.profile, e);
});

test('base costs and upgrades debit correctly and management storage/clinic levels take effect', () => {
  const p = profile(), coins = p.money, scrap = p.materials.scrap;
  E.buyItem(p, 'potion', 2); assert.equal(p.money, coins - C.ITEMS.potion.price * 2);
  E.upgradeBase(p, 'cargo'); assert.equal(p.upgrades.cargo, 1); assert.equal(p.materials.scrap, scrap - 3); assert.equal(E.capacity(p), 16);
  rejected(p, () => E.upgradeBase(p, 'infirmary')); rejected(p, () => E.buyItem(p, 'potion', -1));
  p.buildings.storage = 3; assert.equal(E.capacity(p), 20);
  const e = E.deploy(p, {seed: 'base-locks', bag: {}});
  rejected({profile: p, expedition: e}, () => E.buyItem(p, 'potion'));
  rejected({profile: p, expedition: e}, () => E.healAtBase(p));
});

test('management jobs, worker UID strings/nulls and production fields round trip without being stripped', () => {
  const p = profile(); p.workers.garden = p.roster[0].uid; p.workers.workshop = null; p.buildings.workshop = 1;
  p.jobs = [{id: 'job-1', type: 'craft', buildingId: 'workshop', startedAt: NOW, readyAt: NOW + 30000, recipeId: 'potion', item: 'potion', quantity: 2, cost: {money: 40, herb: 2}, paid: true, collected: false}];
  p.managementJobCounter = 1; p.productionAccrued.garden = 1.5; p.productionRates.garden = 2.5;
  const s = {profile: p, expedition: null, settings: {sound: false, customFutureField: 'preserved'}};
  assert.deepEqual(E.deserialize(E.serialize(s)), s);
});

test('extraction upgrades stay synchronized after management normalization and stop at building tier3', () => {
  const previous = globalThis.BaseManagement;
  const B = require('../rogue/management.js');
  try {
    const p = profile(); p.money = 10000; p.materials.scrap = 100; p.materials.crystal = 100;
    E.upgradeBase(p, 'cargo'); E.upgradeBase(p, 'cargo');
    assert.equal(p.buildings.storage, 3); assert.equal(p.upgrades.cargo, 2); assert.equal(E.capacity(p), 20);
    rejected(p, () => E.upgradeBase(p, 'cargo'));
    B.ensureProfile(p, NOW);
    assert.equal(p.buildings.storage, 3); assert.equal(p.upgrades.cargo, 2); assert.equal(E.capacity(p), 20);
    assert.deepEqual(E.deserialize(E.serialize({profile: p, expedition: null})).profile, p);
  } finally {
    if (previous === undefined) delete globalThis.BaseManagement; else globalThis.BaseManagement = previous;
  }
});

test('invalid saves reject duplicate UIDs, missing stages, inventory debt and broken active references', () => {
  const s = state();
  for (const mutate of [
    x => {x.profile.storage.push(JSON.parse(json(x.profile.roster[0])));},
    x => {x.expedition.party[0].stages = {};},
    x => {x.profile.bag.potion = -1;},
    x => {x.expedition.party[0].hp = -1;},
    x => {x.expedition.originUids[0] = 'other';},
    x => {x.profile.activeExpeditionId = 'other';},
    x => {x.expedition.cargoUsed = 99;},
    x => {x.expedition.map.tiles[0] = 'bad';}
  ]) {const bad = JSON.parse(json(s)); mutate(bad); assert.throws(() => E.deserialize(json(bad)), Error);}
  assert.throws(() => E.deserialize('{"__proto__":{}}'), Error);
  assert.throws(() => E.deserialize(json({profile: s.profile, expedition: null})), Error);
});

test('relics equip up to 2, apply in battle including lucky-egg bonus, bank on extraction and are lost on failure', () => {
  const p = profile(4);
  p.relics = ['charcoal', 'lucky-egg', 'leftovers'];
  rejected(p, () => E.deploy(p, {seed: 'too-many', bag: {}, relics: ['charcoal', 'lucky-egg', 'leftovers']}));
  rejected(p, () => E.deploy(p, {seed: 'unowned', bag: {}, relics: ['magnet']}));
  const e = E.deploy(p, {seed: 'relic-run', bag: {potion: 1}, relics: ['charcoal', 'lucky-egg']});
  assert.deepEqual(p.relics, ['leftovers']);
  assert.deepEqual(e.relics, ['charcoal', 'lucky-egg']);
  const b = battleFixture({profile: p, expedition: e});
  assert.deepEqual(b.relics, ['charcoal', 'lucky-egg']);
  const restored = E.deserialize(E.serialize({profile: p, expedition: e}));
  assert.deepEqual(restored.expedition.battle.relics, ['charcoal', 'lucky-egg']);
  const beforeLv = e.party[0].level;
  b.enemies[0].hp = 1;
  E.combatAction(p, e, {type: 'move', index: 0});
  assert.equal(e.party[0].level, beforeLv + 2);
  e.pendingLoot.relics.push('scope-lens');
  e.position = {x: 12, y: 34};
  E.extract(p, e, {holdMs: 3000});
  assert.deepEqual(p.relics.sort(), ['charcoal', 'leftovers', 'lucky-egg', 'scope-lens']);

  const e2 = E.deploy(p, {seed: 'relic-loss', bag: {}, relics: ['charcoal']});
  assert.equal(p.relics.includes('charcoal'), false);
  E.returnToBase(p, e2);
  assert.equal(p.relics.includes('charcoal'), false);
});

test('legacy saves without relic or story fields deserialize cleanly', () => {
  const s = state();
  const legacy = JSON.parse(json(s));
  delete legacy.profile.relics;
  delete legacy.profile.story;
  delete legacy.expedition.relics;
  delete legacy.expedition.pendingLoot.relics;
  const loaded = E.deserialize(json(legacy));
  assert.equal(loaded.profile.starterChosen, true);
  assert.equal(loaded.expedition.phase, 'field');
});

test('story counters track elite victories and max depth reached across settlement', () => {
  const s = state({seed: 'story-counters'});
  const elite = s.expedition.points.find(p => p.type === 'elite');
  s.expedition.position = {x: elite.x, y: elite.y};
  s.expedition.maxDepth = 22;
  E.search(s.profile, s.expedition, elite.id);
  assert.equal(s.expedition.phase, 'battle');
  for (const enemy of s.expedition.battle.enemies) enemy.hp = 1;
  // Knock out each enemy in the elite team
  while (s.expedition.phase === 'battle') {
    s.expedition.battle.enemies[s.expedition.battle.ei].hp = 1;
    E.combatAction(s.profile, s.expedition, {type: 'move', index: 0});
  }
  assert.equal(s.profile.story.elitesDefeated, 1);
  s.expedition.position = {x: 12, y: 34};
  E.extract(s.profile, s.expedition, {holdMs: 3000});
  assert.equal(s.profile.story.maxDepthReached, 22);
});
