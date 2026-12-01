'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DATA = require('../rogue/data.js');
const C = require('../rogue/combat.js');
const B = require('../rogue/management.js');
const E = require('../rogue/extraction.js');
const NOW = 1700000000000;
let serial = 0;
function mon(id = 1, level = 15) {
  const result = C.createMon(id, level, () => 0.5);
  result.uid = `partner-${++serial}`;
  return result;
}
function profile(extra = {}) {
  return B.ensureProfile({money: 1000, roster: [mon()], storage: [], ...extra}, NOW);
}
function rich(extra = {}) {
  return profile({money: 10000, materials: {scrap: 100, crystal: 100, herb: 100}, ...extra});
}
const snapshot = value => JSON.stringify(value);
const reload = value => JSON.parse(snapshot(value));
function invalidUnchanged(p, action, pattern) {
  const before = snapshot(p);
  assert.throws(action, pattern || Error);
  assert.equal(snapshot(p), before, 'invalid action must leave the complete profile unchanged');
}
function deepFreeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
}

test('browser and CommonJS expose the same API without loading data or starting clocks', () => {
  assert.equal(globalThis.BaseManagement, B);
  assert.equal(globalThis.PokemonBase, B);
  const source = fs.readFileSync(path.resolve(__dirname, '../rogue/management.js'), 'utf8');
  const sandbox = {};
  vm.runInNewContext(source, sandbox);
  assert.equal(sandbox.BaseManagement, sandbox.PokemonBase);
  for (const name of ['ensureProfile', 'build', 'upgrade', 'assignWorker', 'production', 'collect', 'craft', 'train', 'jobs', 'collectJob', 'heal', 'isAssigned']) {
    assert.equal(typeof sandbox.BaseManagement[name], 'function');
  }
  assert.equal(/\bset(?:Interval|Timeout)\s*\(|Math\s*\.\s*random\s*\(/.test(source), false);
  assert.equal(Object.keys(DATA.species).length, 207, 'use the actual shipped species catalog');
});

test('catalog describes five working buildings and exact material recipes', () => {
  assert.equal(Object.keys(B.BUILDINGS).length, 5);
  for (const [id, building] of Object.entries(B.BUILDINGS)) {
    assert.equal(building.id, id);
    assert.ok(building.name && building.description);
    assert.equal(building.maxLevel, 3);
    for (let level = 1; level <= 3; level++) assert.ok(building.costs[level].money > 0);
  }
  assert.deepEqual(Object.fromEntries(Object.entries(B.RECIPES).map(([id, recipe]) => [id, [recipe.cost, recipe.durationMs]])), {
    potion: [{herb: 2, scrap: 1}, 30000], ball: [{scrap: 2}, 30000],
    superpotion: [{herb: 4, crystal: 1}, 60000], greatball: [{scrap: 3, crystal: 1}, 60000]
  });
  assert.ok(Object.isFrozen(B.RECIPES.potion.cost));
  assert.ok(Object.isFrozen(B.BUILDINGS.storage.costs[2]));
});

test('ensureProfile initializes honest resources once and preserves unrelated saved fields', () => {
  const p = {custom: {campPosition: 7}, version: 9};
  assert.equal(B.ensureProfile(p, NOW), p);
  assert.equal(p.money, 1000);
  assert.equal(p.version, 9);
  assert.deepEqual(p.materials, {scrap: 8, crystal: 2, herb: 6});
  assert.deepEqual(p.buildings, {clinic: 1, storage: 1, garden: 1, workshop: 0, training: 0});
  assert.equal(p.production.garden, NOW);
  assert.equal(p.productionRates.garden, 2);
  assert.equal(B.production(p, NOW)[0].amount, 0);
  const saved = snapshot(p);
  B.ensureProfile(p, NOW + 86400000);
  assert.equal(snapshot(p), saved, 'reloading must not restart clocks or replenish materials');
  assert.deepEqual(p.custom, {campPosition: 7});
  p.money = 0; p.materials.herb = 0; p.bag.potion = 0;
  B.ensureProfile(p, NOW + 86400000);
  assert.equal(p.money, 0); assert.equal(p.materials.herb, 0); assert.equal(p.bag.potion, 0);
});

test('zero legacy garden timestamps are initialized now without epoch production', () => {
  const p = {production: {garden: 0}};
  const before = snapshot(p);
  assert.equal(B.production(p, NOW)[0].amount, 0);
  assert.equal(snapshot(p), before, 'preview must not initialize the original save');
  B.ensureProfile(p, NOW);
  assert.equal(p.production.garden, NOW);
  assert.equal(B.production(p, NOW + 30000)[0].amount, 1);
});

test('upgrade counts initialize missing building levels within the shared maximum', () => {
  const p = profile({upgrades: {cargo: 2, infirmary: 1, scout: 4}});
  assert.equal(p.buildings.storage, 3); assert.equal(p.buildings.clinic, 2);
  assert.equal(p.upgrades.scout, 4);
  const invalid = {upgrades: {cargo: 3, infirmary: 3}};
  invalidUnchanged(invalid, () => B.ensureProfile(invalid, NOW));
});

test('workshop construction debits exactly its visible cost and cannot repeat', () => {
  const p = profile(), result = B.build(p, 'workshop', NOW);
  assert.deepEqual(result, {buildingId: 'workshop', level: 1, cost: {money: 200, scrap: 4, crystal: 1}});
  assert.equal(p.money, 800);
  assert.deepEqual(p.materials, {scrap: 4, crystal: 1, herb: 6});
  assert.equal(p.buildings.workshop, 1);
  invalidUnchanged(p, () => B.build(p, 'workshop', NOW));
  invalidUnchanged(p, () => B.upgrade(p, 'training', NOW));
});

test('storage and clinic upgrades debit their costs and synchronize extraction upgrades', () => {
  const p = rich();
  for (const id of ['storage', 'clinic']) {
    const before = {money: p.money, ...p.materials}, result = B.upgrade(p, id, NOW);
    assert.equal(result.level, 2);
    for (const [resource, amount] of Object.entries(result.cost)) {
      assert.equal(resource === 'money' ? p.money : p.materials[resource], before[resource] - amount);
    }
    assert.equal(p.upgrades[id === 'storage' ? 'cargo' : 'infirmary'], 1);
    B.upgrade(p, id, NOW);
    assert.equal(p.upgrades[id === 'storage' ? 'cargo' : 'infirmary'], 2);
    invalidUnchanged(p, () => B.upgrade(p, id, NOW));
  }
});

test('insufficient funds, unknown identifiers, invalid time and old saves remain untouched', () => {
  const p = profile({money: 0});
  for (const action of [
    () => B.build(p, 'workshop', NOW), () => B.upgrade(p, 'garden', NOW),
    () => B.build(p, 'missing', NOW), () => B.build(p, '__proto__', NOW),
    () => B.craft(p, 'constructor', NOW), () => B.collect(p, 'clinic', NOW),
    () => B.collect(p, 'garden', -1), () => B.collect(p, 'garden', Infinity),
    () => B.assignWorker(p, 'workshop', p.roster[0].uid, NOW),
    () => B.assignWorker(p, 'garden', 'missing', NOW)
  ]) invalidUnchanged(p, action);
  const old = {money: 0, production: {garden: 0}};
  invalidUnchanged(old, () => B.build(old, 'workshop', NOW));
  const broken = {money: -1};
  invalidUnchanged(broken, () => B.ensureProfile(broken, NOW));
});

test('production and job previews are read-only, detached, and deterministic', () => {
  const p = rich(); B.build(p, 'workshop', NOW); B.craft(p, 'potion', NOW);
  const before = snapshot(p);
  const first = B.production(p, NOW + 20000), status = B.jobs(p, NOW + 20000);
  assert.equal(first[0].amount, 0);
  assert.equal(status[0].remainingMs, 10000); assert.equal(status[0].ready, false);
  status[0].cost.herb = 999; status[0].name = 'changed'; first[0].amount = 999;
  assert.equal(snapshot(p), before);
  deepFreeze(p);
  assert.equal(B.production(p, NOW + 30000)[0].amount, 1);
  assert.equal(B.jobs(p, NOW + 30000)[0].ready, true);
  assert.equal(snapshot(p), before);
});

test('garden collection preserves sub-cycle progress and never pays twice', () => {
  const p = profile(), herbs = p.materials.herb;
  assert.equal(B.collect(p, 'garden', NOW + 45000).amount, 1);
  assert.equal(p.materials.herb, herbs + 1);
  assert.equal(p.productionAccrued.garden, 0.5);
  assert.equal(B.collect(p, 'garden', NOW + 45000).amount, 0);
  assert.equal(B.production(p, NOW + 59999)[0].amount, 0);
  assert.equal(B.collect(p, 'garden', NOW + 60000).amount, 1);
  assert.equal(p.materials.herb, herbs + 2);
  assert.equal(p.productionAccrued.garden, 0);
});

test('offline production is capped at each level and discarded overflow cannot be recollected', () => {
  for (let level = 1; level <= 3; level++) {
    const p = profile({buildings: {garden: level}}), later = NOW + 86400000 + 5000;
    const view = B.production(p, later)[0], cap = 6 + level * 6;
    assert.equal(view.capacity, cap); assert.equal(view.amount, cap);
    assert.equal(B.collect(p, 'garden', later).amount, cap);
    const loaded = reload(p);
    assert.equal(B.collect(loaded, 'garden', later).amount, 0);
    const untilNext = B.production(loaded, later)[0].nextInMs;
    assert.equal(B.collect(loaded, 'garden', later + untilNext).amount, 1);
  }
});

test('clock rollback yields no reward, never rewinds the clock, and blocks worker-rate changes', () => {
  const p = rich();
  B.assignWorker(p, 'garden', p.roster[0].uid, NOW + 30000);
  const saved = snapshot(p), timestamp = p.production.garden;
  assert.equal(B.production(p, NOW)[0].amount, 0);
  assert.equal(B.production(p, NOW)[0].clockRollback, true);
  assert.equal(B.collect(p, 'garden', NOW).amount, 0);
  assert.equal(snapshot(p), saved);
  invalidUnchanged(p, () => B.assignWorker(p, 'garden', null, NOW));
  invalidUnchanged(p, () => B.upgrade(p, 'garden', NOW));
  assert.equal(p.production.garden, timestamp);
  assert.equal(B.collect(p, 'garden', timestamp).amount, 1);
});

test('grass worker changes bank the old rate and cannot boost elapsed time retroactively', () => {
  const p = profile(), uid = p.roster[0].uid;
  const assigned = B.assignWorker(p, 'garden', uid, NOW + 15000);
  assert.equal(assigned.bonus, 1.5); assert.equal(p.workers.garden, uid);
  assert.equal(p.productionAccrued.garden, 0.5);
  assert.equal(p.productionRates.garden, 3);
  assert.equal(B.isAssigned(p, uid), true);
  assert.equal(B.production(p, NOW + 25000)[0].amount, 1);
  assert.equal(B.collect(p, 'garden', NOW + 25000).amount, 1);
  B.assignWorker(p, 'garden', null, NOW + 35000);
  assert.equal(p.workers.garden, null); assert.equal(B.isAssigned(p, uid), false);
  assert.equal(p.productionAccrued.garden, 0.5);
  assert.equal(B.production(p, NOW + 49999)[0].amount, 0);
  assert.equal(B.collect(p, 'garden', NOW + 50000).amount, 1);
});

test('a non-grass resident does not gain a grass bonus and worker state survives reload', () => {
  const p = profile({roster: [mon(4)]}), uid = p.roster[0].uid;
  assert.equal(B.assignWorker(p, 'garden', uid, NOW).bonus, 1);
  const loaded = reload(p);
  assert.equal(B.isAssigned(loaded, uid), true);
  assert.equal(B.production(loaded, NOW + 30000)[0].amount, 1);
  const doubled = profile({workers: {garden: uid, clinic: uid}, roster: [p.roster[0]]});
  assert.equal(Object.values(doubled.workers).filter(value => value === uid).length, 1);
});

test('garden upgrades preserve old production and apply the new rate only prospectively', () => {
  const p = rich();
  B.upgrade(p, 'garden', NOW + 15000);
  assert.equal(p.productionAccrued.garden, 0.5);
  assert.equal(B.production(p, NOW + 15000)[0].amount, 0);
  assert.equal(B.production(p, NOW + 22500)[0].amount, 1);
  assert.equal(B.production(p, NOW + 22500)[0].capacity, 18);
});

test('crafting charges once at queue time, has real timers and grants exactly one item', () => {
  for (const [id, recipe] of Object.entries(B.RECIPES)) {
    const p = rich(); B.build(p, 'workshop', NOW);
    const materials = {...p.materials}, bag = p.bag[id], job = B.craft(p, id, NOW);
    assert.equal(job.kind, 'craft'); assert.equal(job.recipeId, id); assert.equal(job.paid, true);
    assert.equal(job.readyAt - job.startedAt, recipe.durationMs);
    for (const [key, value] of Object.entries(recipe.cost)) assert.equal(p.materials[key], materials[key] - value);
    assert.equal(p.bag[id], bag);
    invalidUnchanged(p, () => B.collectJob(p, job.id, job.readyAt - 1));
    const paid = {...p.materials}, result = B.collectJob(p, job.id, job.readyAt);
    assert.equal(result.item, id); assert.equal(result.quantity, 1);
    assert.equal(p.bag[id], bag + 1); assert.deepEqual(p.materials, paid);
    assert.equal(B.jobs(p, job.readyAt).length, 0);
    assert.equal(p.jobs[0].collected, true);
    invalidUnchanged(p, () => B.collectJob(p, job.id, job.readyAt + 100000));
  }
});

test('completed, uncollected crafting occupies its slot; upgrades add parallel slots', () => {
  const p = rich(); B.build(p, 'workshop', NOW);
  const first = B.craft(p, 'ball', NOW);
  invalidUnchanged(p, () => B.craft(p, 'potion', first.readyAt));
  B.upgrade(p, 'workshop', NOW);
  const second = B.craft(p, 'potion', NOW);
  invalidUnchanged(p, () => B.craft(p, 'potion', NOW));
  B.collectJob(p, first.id, first.readyAt);
  B.craft(p, 'greatball', first.readyAt);
  assert.equal(B.jobs(p, second.readyAt).length, 2);
});

test('job IDs and persisted resources are deterministic across saves and same-time queues', () => {
  const p = rich(); B.build(p, 'workshop', NOW); B.upgrade(p, 'workshop', NOW);
  const loaded = reload(p);
  assert.deepEqual(B.craft(p, 'ball', NOW), B.craft(loaded, 'ball', NOW));
  assert.deepEqual(B.craft(p, 'potion', NOW), B.craft(loaded, 'potion', NOW));
  assert.equal(snapshot(p), snapshot(loaded));
  assert.notEqual(p.jobs[0].id, p.jobs[1].id); assert.equal(p.jobCounter, 2);
  const reloaded = reload(p), id = reloaded.jobs[0].id;
  B.collectJob(reloaded, id, NOW + 30000);
  invalidUnchanged(reloaded, () => B.collectJob(reloaded, id, NOW + 30000));
  assert.equal(reloaded.bag.ball, 1);
});

test('returned queue objects cannot change the paid job or its future payout', () => {
  const p = rich(); B.build(p, 'workshop', NOW);
  const job = B.craft(p, 'ball', NOW);
  job.quantity = 999; job.cost.scrap = 0; job.readyAt = NOW;
  invalidUnchanged(p, () => B.collectJob(p, job.id, NOW));
  B.collectJob(p, job.id, NOW + 30000);
  assert.equal(p.bag.ball, 1);
});

test('training consumes 100 coins and 2 herbs, then evolves a real level-15 Bulbasaur once', () => {
  const p = rich(), partner = p.roster[0], uid = partner.uid;
  B.build(p, 'training', NOW);
  const before = {money: p.money, herb: p.materials.herb};
  const job = B.train(p, uid, NOW);
  assert.equal(job.kind, 'train'); assert.equal(job.monUid, uid);
  assert.equal(job.readyAt, NOW + 60000); assert.equal(job.levels, 1);
  assert.equal(p.money, before.money - 100); assert.equal(p.materials.herb, before.herb - 2);
  assert.equal(partner.level, 15); assert.equal(B.isAssigned(p, uid), true);
  invalidUnchanged(p, () => B.collectJob(p, job.id, NOW + 59999));
  const result = B.collectJob(p, job.id, NOW + 60000);
  assert.equal(partner.id, 2); assert.equal(partner.name, '妙蛙草');
  assert.equal(partner.uid, uid); assert.equal(partner.level, 16); assert.equal(partner.exp, 16 ** 3);
  assert.equal(p.roster[0], partner, 'preserve the owned monster reference');
  assert.ok(result.events.some(event => event.evolution === 2));
  assert.ok(p.seen.includes(2) && p.caught.includes(2));
  assert.equal(B.isAssigned(p, uid), false);
  invalidUnchanged(p, () => B.collectJob(p, job.id, NOW + 120000));
});

test('training works for stored partners, supports branching evolution and survives reload', () => {
  const partner = mon(133, 27), p = rich({storage: [partner]});
  B.build(p, 'training', NOW);
  const job = B.train(p, partner.uid, NOW), loaded = reload(p);
  const result = B.collectJob(loaded, job.id, job.readyAt);
  assert.equal(loaded.storage[0].uid, partner.uid);
  assert.equal(loaded.storage[0].level, 28);
  assert.notEqual(loaded.storage[0].id, 133);
  assert.ok(result.events.some(event => event.evolution));
  assert.equal(loaded.roster.length, 1); assert.equal(loaded.storage.length, 1);
});

test('tier-three training grants two levels, respects level 100, and locks its reward at start', () => {
  const p = rich({roster: [mon(4, 98)], buildings: {training: 3}}), partner = p.roster[0];
  const job = B.train(p, partner.uid, NOW);
  assert.equal(job.levels, 2);
  B.collectJob(p, job.id, job.readyAt);
  assert.equal(partner.level, 100); assert.equal(partner.exp, 100 ** 3);
  invalidUnchanged(p, () => B.train(p, partner.uid, job.readyAt));
  const nearCap = rich({roster: [mon(7, 99)], buildings: {training: 3}});
  const last = B.train(nearCap, nearCap.roster[0].uid, NOW);
  assert.equal(last.levels, 1);
  B.collectJob(nearCap, last.id, last.readyAt);
  assert.equal(nearCap.roster[0].level, 100);
  const lower = rich({buildings: {training: 2}});
  const fixed = B.train(lower, lower.roster[0].uid, NOW);
  B.upgrade(lower, 'training', NOW);
  B.collectJob(lower, fixed.id, fixed.readyAt);
  assert.equal(lower.roster[0].level, 16, 'later upgrades cannot change paid job rewards');
});

test('assigned workers, queued trainees, deployed and fainted partners cannot be reassigned', () => {
  const p = rich({storage: [mon(4)]}); B.build(p, 'training', NOW);
  const uid = p.roster[0].uid, second = p.storage[0].uid;
  B.assignWorker(p, 'garden', uid, NOW);
  invalidUnchanged(p, () => B.train(p, uid, NOW));
  B.assignWorker(p, 'garden', null, NOW);
  const job = B.train(p, uid, NOW);
  for (const time of [NOW, job.readyAt]) {
    invalidUnchanged(p, () => B.assignWorker(p, 'garden', uid, time));
    invalidUnchanged(p, () => B.train(p, uid, time));
    invalidUnchanged(p, () => B.train(p, second, time));
    assert.equal(B.isAssigned(p, uid), true);
  }
  B.collectJob(p, job.id, job.readyAt);
  p.activeOriginUids = [uid];
  invalidUnchanged(p, () => B.train(p, uid, job.readyAt));
  invalidUnchanged(p, () => B.assignWorker(p, 'garden', uid, job.readyAt));
  p.activeOriginUids = []; p.roster[0].hp = 0;
  invalidUnchanged(p, () => B.train(p, uid, job.readyAt));
  invalidUnchanged(p, () => B.assignWorker(p, 'garden', uid, job.readyAt));
});

test('training rejects invalid levels or unknown evolution data before charging', () => {
  const p = rich({buildings: {training: 1}});
  p.roster[0].level = 101;
  invalidUnchanged(p, () => B.train(p, p.roster[0].uid, NOW));
  p.roster[0] = mon(); p.roster[0].id = 'missing';
  invalidUnchanged(p, () => B.train(p, p.roster[0].uid, NOW));
  const poor = profile({money: 99, buildings: {training: 1}});
  invalidUnchanged(poor, () => B.train(poor, poor.roster[0].uid, NOW));
  poor.money = 100; poor.materials.herb = 1;
  invalidUnchanged(poor, () => B.train(poor, poor.roster[0].uid, NOW));
});

test('every base mutation is blocked during an active expedition while previews remain usable', () => {
  const p = rich(); B.build(p, 'workshop', NOW); B.build(p, 'training', NOW);
  const craft = B.craft(p, 'ball', NOW);
  p.activeExpeditionId = 'expedition-1';
  for (const action of [
    () => B.build(p, 'training', NOW), () => B.upgrade(p, 'garden', NOW),
    () => B.assignWorker(p, 'garden', p.roster[0].uid, NOW), () => B.collect(p, 'garden', NOW + 60000),
    () => B.craft(p, 'potion', NOW), () => B.train(p, p.roster[0].uid, NOW),
    () => B.collectJob(p, craft.id, NOW + 60000), () => B.heal(p)
  ]) invalidUnchanged(p, action, /远征/);
  assert.equal(B.production(p, NOW + 60000)[0].amount, 2);
  assert.equal(B.jobs(p, NOW + 60000)[0].ready, true);
  const before = snapshot(p); B.ensureProfile(p, NOW + 60000); assert.equal(snapshot(p), before);
});

test('clinic heals the roster and storage including negative HP, conditions and empty PP', () => {
  const a = mon(), b = mon(7), p = profile({roster: [a], storage: [b]});
  a.hp = -30; a.status = 'poison'; a.confusionTurns = 3; a.toxic = true; a.moves[0].pp = 0;
  b.moves[0].pp = 0;
  const result = B.heal(p, undefined, NOW);
  assert.deepEqual(result.uids, [a.uid, b.uid]); assert.equal(result.cost, 100);
  assert.equal(p.money, 900);
  for (const partner of [a, b]) {
    assert.equal(partner.hp, C.stats(partner).maxHp); assert.equal(partner.status, null);
    assert.equal(partner.confusionTurns, 0); assert.equal(partner.toxic, false);
    assert.ok(partner.moves.every(move => move.pp === move.maxPp));
  }
  assert.deepEqual(B.heal(p, undefined, NOW), {uids: [], cost: 0});
  assert.equal(p.money, 900);
});

test('clinic discounts apply per injured partner and targeted healing preserves the others', () => {
  for (const [level, fee] of [[1, 50], [2, 40], [3, 30]]) {
    const a = mon(), b = mon(4), p = profile({buildings: {clinic: level}, roster: [a, b]});
    a.hp = 1; b.hp = 1;
    assert.equal(B.heal(p, a.uid, NOW).cost, fee);
    assert.equal(p.money, 1000 - fee); assert.equal(a.hp, a.maxHp); assert.equal(b.hp, 1);
  }
});

test('healing excludes deployed partners and validates all fees and data before mutation', () => {
  const a = mon(), b = mon(4), p = profile({roster: [a, b], money: 75});
  a.hp = 1; b.hp = 1;
  invalidUnchanged(p, () => B.heal(p, undefined, NOW));
  p.activeOriginUids = [b.uid];
  invalidUnchanged(p, () => B.heal(p, b.uid, NOW));
  assert.deepEqual(B.heal(p, undefined, NOW), {uids: [a.uid], cost: 50});
  assert.equal(b.hp, 1);
  p.money = 1000; p.activeOriginUids = []; a.hp = 1; b.id = 'missing';
  invalidUnchanged(p, () => B.heal(p, undefined, NOW));
  assert.equal(a.hp, 1);
  invalidUnchanged(p, () => B.heal(p, 'missing', NOW));
});

test('storage never truncates owned partners and healing does not charge duplicate references', () => {
  const partners = Array.from({length: 50}, () => mon(25)), p = rich({storage: partners});
  B.upgrade(p, 'storage', NOW); B.ensureProfile(p, NOW);
  assert.equal(p.storage.length, 50);
  const same = mon(), q = profile({roster: [same], storage: [same]});
  same.hp = 0;
  assert.equal(B.heal(q, undefined, NOW).cost, 50);
});

test('invalid completion flags, mutated rewards and capacity overflows never partially settle', () => {
  const p = rich(); B.build(p, 'workshop', NOW);
  const job = B.craft(p, 'ball', NOW);
  invalidUnchanged(p, () => B.collectJob(p, 'missing', job.readyAt));
  p.jobs[0].paid = false;
  invalidUnchanged(p, () => B.collectJob(p, job.id, job.readyAt));
  p.jobs[0].paid = true; p.jobs[0].quantity = 100;
  invalidUnchanged(p, () => B.collectJob(p, job.id, job.readyAt));
  p.jobs[0].quantity = 1; p.bag.ball = Number.MAX_SAFE_INTEGER;
  invalidUnchanged(p, () => B.collectJob(p, job.id, job.readyAt));
  p.materials.herb = Number.MAX_SAFE_INTEGER;
  invalidUnchanged(p, () => B.collect(p, 'garden', NOW + 30000));
});

test('clinic clears the persistent expedition injury flag even at full HP', () => {
  const p = profile(), partner = p.roster[0];
  partner.wounded = true;
  const result = B.heal(p, partner.uid, NOW);
  assert.equal(result.cost, 50); assert.equal(partner.wounded, false);
  assert.deepEqual(B.heal(p, partner.uid, NOW), {uids: [], cost: 0});
});

test('both saved counter names stay synchronized and survive normalization', () => {
  const p = rich({jobCounter: 4, managementJobCounter: 9});
  B.build(p, 'workshop', NOW);
  assert.equal(p.jobCounter, 9); assert.equal(p.managementJobCounter, 9);
  B.craft(p, 'ball', NOW);
  assert.equal(p.jobCounter, 10); assert.equal(p.managementJobCounter, 10);
  const before = snapshot(p);
  B.ensureProfile(p, NOW + 100000);
  assert.equal(snapshot(p), before);
});

function extractionProfile() {
  const p = E.createProfile(NOW);
  E.chooseStarter(p, 1);
  p.money = 10000;
  Object.assign(p.materials, {scrap: 1000, crystal: 100, herb: 100});
  return B.ensureProfile(p, NOW);
}

test('completed history stays within the extraction save limit without reopening old payouts', () => {
  const p = extractionProfile(); B.build(p, 'workshop', NOW);
  let first;
  for (let i = 0; i < 210; i++) {
    const job = B.craft(p, 'ball', NOW + i * 30000);
    if (i === 0) first = job.id;
    B.collectJob(p, job.id, job.readyAt);
    assert.ok(p.jobs.length <= 200);
  }
  assert.equal(p.jobCounter, 210); assert.equal(p.managementJobCounter, 210);
  assert.equal(B.jobs(p, NOW + 6300000).length, 0);
  invalidUnchanged(p, () => B.collectJob(p, first, NOW + 6300000));
  const loaded = E.deserialize(E.serialize({profile: p, expedition: null}));
  assert.equal(loaded.profile.jobs.length, 200);
  assert.equal(loaded.profile.bag.ball, 222);
});

test('extraction save round-trips queued jobs, workers, upgrades, evolution and healing', () => {
  const p = extractionProfile(), partner = p.roster[0], worker = mon(152, 8);
  C.levelUp(partner, 7, () => 0.5);
  worker.wounded = false; p.storage.push(worker); p.seen.push(worker.id); p.caught.push(worker.id);
  B.build(p, 'workshop', NOW); B.build(p, 'training', NOW);
  const carry = E.capacity(p);
  B.upgrade(p, 'storage', NOW); B.upgrade(p, 'clinic', NOW);
  assert.equal(E.capacity(p), carry + 4);
  B.assignWorker(p, 'garden', worker.uid, NOW);
  const crafted = B.craft(p, 'potion', NOW), trained = B.train(p, partner.uid, NOW);
  const bundle = E.deserialize(E.serialize({profile: p, expedition: null}));
  B.ensureProfile(bundle.profile, NOW + 60000);
  assert.equal(bundle.profile.jobCounter, 2); assert.equal(bundle.profile.managementJobCounter, 2);
  assert.equal(B.isAssigned(bundle.profile, worker.uid), true);
  assert.equal(B.isAssigned(bundle.profile, partner.uid), true);
  assert.equal(B.jobs(bundle.profile, NOW + 60000).filter(job => job.ready).length, 2);
  B.collectJob(bundle.profile, crafted.id, NOW + 60000);
  B.collectJob(bundle.profile, trained.id, NOW + 60000);
  assert.equal(bundle.profile.roster[0].id, 2);
  assert.equal(B.collect(bundle.profile, 'garden', NOW + 60000).amount, 3);
  bundle.profile.roster[0].wounded = true; bundle.profile.roster[0].hp = 0;
  B.heal(bundle.profile, partner.uid, NOW + 60000);
  const restored = E.deserialize(E.serialize(bundle));
  assert.equal(restored.profile.roster[0].wounded, false);
  assert.equal(restored.profile.roster[0].hp, restored.profile.roster[0].maxHp);
  assert.equal(restored.profile.bag.potion, p.bag.potion + 1);
  assert.equal(B.jobs(restored.profile, NOW + 60000).length, 0);
});

test('extraction deployment honors both garden residents and uncollected training jobs', () => {
  const p = extractionProfile(), uid = p.roster[0].uid;
  B.assignWorker(p, 'garden', uid, NOW);
  invalidUnchanged(p, () => E.createExpedition(p, {seed: 'worker-guard', partyUids: [uid], bag: {}}));
  B.assignWorker(p, 'garden', null, NOW);
  B.build(p, 'training', NOW);
  const trained = B.train(p, uid, NOW);
  invalidUnchanged(p, () => E.createExpedition(p, {seed: 'trainee-guard', partyUids: [uid], bag: {}}));
  B.collectJob(p, trained.id, trained.readyAt);
  const expedition = E.createExpedition(p, {seed: 'available-after-training', partyUids: [uid], bag: {}});
  assert.deepEqual(p.activeOriginUids, [uid]);
  invalidUnchanged(p, () => B.heal(p, uid, trained.readyAt));
  assert.doesNotThrow(() => E.serialize({profile: p, expedition}));
});
