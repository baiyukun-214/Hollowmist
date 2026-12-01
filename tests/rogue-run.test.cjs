'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ROGUE_DATA = require('../rogue/data.js');
const D = globalThis.ROGUE_DATA;
const C = require('../rogue/combat.js');
const R = require('../rogue/run.js');

const settings = () => ({music: true, sound: true, reducedMotion: false, speed: 2});
const json = value => JSON.stringify(value);
function state(starter = 1, seed = 'integration-2026') {
  const profile = R.createProfile();
  return {profile, run: R.createRun(starter, seed, profile), settings: settings()};
}
function unchanged(s, fn) {
  const before = json(s); assert.throws(fn, Error); assert.equal(json(s), before);
}
function enterAt(s, act, row, type) {
  const run = s.run;
  run.act = act; run.step = row - 1; run.phase = 'map';
  run.currentNode = row ? run.route[act][row - 1].find(n => n.lane === 1).id : null;
  const node = run.route[act][row].find(n => n.lane === 1);
  if (type) node.type = type;
  R.enterNode(run, node.id, s.profile); return run.battle;
}
function installBattle(s, ids = [10], kind = 'wild') {
  const run = s.run, node = run.route[run.act][0].find(n => n.lane === 1);
  run.step = 0; run.currentNode = node.id; run.visited = [node.id]; run.phase = 'battle';
  run.battle = C.start(run.party, ids.map(id => C.createMon(id, 8, R.random(run))), {kind, bag: run.bag, relics: run.relics, catchable: kind === 'wild'});
  return run.battle;
}
function nextRollBelow(run, max) {
  for (let rngState = 0; rngState < 100000; rngState++) {
    const checkpoint = {rngState};
    if (R.random(checkpoint)() < max) {run.rngState = rngState; return;}
  }
  throw new Error('No deterministic capture checkpoint found');
}
function expectedMove(mon, target) {
  const st = C.stats(mon), dt = C.stats(target), types = D.species[mon.id].types;
  const choices = mon.moves.map((slot, index) => {
    const mv = C.MOVES[slot.id];
    if (!slot.pp || mv.category === 'status') return {index, score: -1};
    const physical = mv.category === 'physical';
    let value = (Math.floor(2 * mon.level / 5 + 2) * mv.power * st[physical ? 'atk' : 'spa'] / dt[physical ? 'def' : 'spd'] / 50 + 2);
    value *= C.effectiveness(mv.type, D.species[target.id].types) * (types.includes(mv.type) ? 1.5 : 1) * (mv.accuracy ? mv.accuracy / 100 : 1);
    if (mon.status === 'burn' && physical) value *= .5;
    return {index, score: value, move: mv};
  }).sort((a, b) => b.score - a.score);
  const useful = choices.find(c => c.score > 0);
  if (useful) return useful;
  const any = mon.moves.findIndex(slot => slot.pp > 0);
  return {index: any < 0 ? 0 : any, score: 0};
}
function healOutside(run) {
  for (let i = 0; i < run.party.length; i++) {
    const mon = run.party[i];
    if (mon.hp === 0 && run.bag.revive) R.useItem(run, 'revive', i);
    if (mon.hp > 0 && mon.status && run.bag.fullheal) R.useItem(run, 'fullheal', i);
    while (mon.hp > 0 && mon.hp < mon.maxHp * .85) {
      const id = run.bag.superpotion && mon.maxHp - mon.hp > 35 ? 'superpotion' : run.bag.potion ? 'potion' : run.bag.superpotion ? 'superpotion' : null;
      if (!id) break;
      R.useItem(run, id, i);
    }
    if (mon.hp > 0 && mon.moves.every(s => s.pp === 0 || C.MOVES[s.id].category === 'status') && run.bag.ether) R.useItem(run, 'ether', i);
  }
}
function battlePolicy(run) {
  const b = run.battle, target = b.enemies[b.ei];
  const incoming = mon => Math.max(1, expectedMove(target, mon).score);
  const quality = (mon, switching) => mon.hp <= 0 ? -1 :
    expectedMove(mon, target).score * Math.max(0, mon.hp - (switching ? incoming(mon) : 0)) / incoming(mon);
  const choices = run.party.map((mon, index) => ({index, mon, score: quality(mon, index !== b.pi)})).sort((a, b) => b.score - a.score);
  if (b.phase === 'switch') return {type: 'switch', index: choices[0].index};
  const active = b.player[b.pi], best = expectedMove(active, target), threat = incoming(active);
  const attacksFirst = (best.move && best.move.priority > 0) || C.stats(active).spe > C.stats(target).spe;
  if (best.score >= target.hp && attacksFirst && active.hp <= threat * 1.3) return {type: 'move', index: best.index};
  if (choices[0].index !== b.pi && choices[0].score > quality(active, false) * 1.6 && choices[0].mon.hp > incoming(choices[0].mon) * 1.5) {
    return {type: 'switch', index: choices[0].index};
  }
  if (active.hp < active.maxHp && active.hp < Math.max(active.maxHp * .35, threat * 1.3)) {
    const item = run.bag.superpotion && threat < 55 ? 'superpotion' : run.bag.potion && threat < 18 ? 'potion' : null;
    if (item) return {type: 'item', item, target: b.pi};
  }
  const knownTypes = new Set(run.party.flatMap(mon => D.species[mon.id].types));
  const wantsCapture = run.party.length < 6 && (run.party.length < 3 || D.species[target.id].types.some(type => !knownTypes.has(type)));
  if (b.catchable && wantsCapture && run.bag.ball + run.bag.greatball + run.bag.ultraball > 0 && active.hp > threat * 1.5 &&
      (target.hp <= target.maxHp * .45 || (target.level <= 12 && D.species[target.id].catchRate >= 150))) {
    return {type: 'ball', ball: run.bag.ultraball ? 'ultraball' : run.bag.greatball ? 'greatball' : 'ball'};
  }
  return {type: 'move', index: best.index};
}
function simulate(starter, seed) {
  const s = state(starter, seed), run = s.run, nodes = [];
  for (let safety = 0; safety < 3000 && !['won', 'lost'].includes(run.phase); safety++) {
    if (run.phase === 'map') {
      healOutside(run);
      const choices = R.choices(run);
      const priority = {wild: 0, event: 1, shop: 2, trainer: 3, rest: 0, boss: 0, elite: 5};
      const node = choices.slice().sort((a, b) => priority[a.type] - priority[b.type] || Math.abs(a.lane - 1) - Math.abs(b.lane - 1))[0];
      assert.ok(node, 'nonterminal map must have an available node');
      nodes.push([run.act, node.row, node.type]); R.enterNode(run, node.id, s.profile);
    } else if (run.phase === 'battle') R.act(run, battlePolicy(run), s.profile);
    else if (run.phase === 'reward') {
      const levels = Math.max(...run.party.map(m => m.level));
      const targetLevel = 11 + run.act * 13 + run.step * 2;
      const wanted = levels < targetLevel ? 'growth' : run.bag.potion < 2 || run.bag.ball < 2 ? 'items' : 'relic';
      const index = run.rewards.findIndex(r => r.type === wanted);
      R.chooseReward(run, index < 0 ? 0 : index, s.profile);
    } else if (run.phase === 'event') {
      const index = run.event.options.findIndex(o => o.effect === 'train' || o.effect === 'heal' || o.effect === 'spring');
      const safe = run.event.options.findIndex(o => !o.cost && !['rare', 'rival', 'risk'].includes(o.effect));
      R.chooseEvent(run, index >= 0 ? index : safe >= 0 ? safe : 1, s.profile);
    } else if (run.phase === 'rest') R.rest(run, 'heal');
    else if (run.phase === 'shop') {
      while (run.money >= C.ITEMS.superpotion.price && run.bag.superpotion < 4) R.shopBuy(run, 'superpotion');
      while (run.money >= C.ITEMS.potion.price && run.bag.potion < 5) R.shopBuy(run, 'potion');
      R.leaveNode(run);
    } else if (run.phase === 'capture') R.captureReplace(run, -1, s.profile);
    else throw new Error('Unhandled run phase ' + run.phase);
    const cap = [18, 32, 46][run.act];
    assert.ok(run.party.every(mon => mon.level <= cap), `party exceeded act ${run.act + 1} cap ${cap}`);
  }
  return {s, nodes, result: run.phase, level: run.party.map(m => m.level), turns: run.stats.turns, captures: run.stats.captures};
}

test('all 207 canonical species construct and serialize-compatible stats/moves exist', () => {
  assert.equal(Object.keys(D.species).length, 207);
  const rngRun = {rngState: 481};
  for (const sp of Object.values(D.species)) {
    for (const level of [8, 25, 50]) {
      const mon = C.createMon(sp.id, level, R.random(rngRun));
      assert.equal(mon.id, sp.id); assert.equal(mon.hp, C.stats(mon).maxHp);
      assert.ok(mon.moves.length >= 1 && mon.moves.length <= 4);
      assert.ok(mon.moves.every(m => C.MOVES[m.id] && m.pp === m.maxPp));
    }
    for (const evolution of sp.evolutions) assert.ok(D.species[evolution.id]);
  }
});

test('same starter/seed creates the same route, creature and RNG checkpoint', () => {
  assert.deepEqual(state(1, 'same-seed'), state(1, 'same-seed'));
  assert.notDeepEqual(state(1, 'same-seed').run.route, state(1, 'different-seed').run.route);
});

test('save/load preserves battle references, zero HP, status counters and next RNG outcome', () => {
  const s = state(), run = s.run;
  const dead = C.createMon(4, 8, R.random(run)); dead.hp = 0; dead.status = 'poison'; dead.toxic = true; dead.toxicTurns = 4;
  run.party.push(dead); const b = installBattle(s); dead.toxicTurns = 4;
  const active = run.party[0]; active.status = 'sleep'; active.sleepTurns = 2; active.confusionTurns = 3; active.stages.acc = -2;
  const loaded = R.deserialize(R.serialize(s));
  assert.equal(loaded.run.battle.player, loaded.run.party); assert.equal(loaded.run.battle.bag, loaded.run.bag); assert.equal(loaded.run.battle.relics, loaded.run.relics);
  assert.equal(loaded.run.party[1].hp, 0); assert.equal(loaded.run.party[1].toxicTurns, 4, 'save/load must preserve toxic escalation');
  assert.equal(loaded.run.party[0].sleepTurns, 2); assert.equal(loaded.run.party[0].confusionTurns, 3); assert.equal(loaded.run.party[0].stages.acc, -2);
  assert.equal(loaded.run.rngState, run.rngState); assert.deepEqual(loaded.run.battle.enemies, b.enemies);
  const command = {type: 'move', index: 0};
  assert.deepEqual(R.act(run, command, s.profile), R.act(loaded.run, command, loaded.profile));
  assert.deepEqual(s, loaded);
});

test('battle rewards, reward selection and completed-run research cannot settle twice', () => {
  const s = state(), run = s.run, b = installBattle(s); b.enemies[0].hp = 1;
  const before = run.money;
  while (run.phase === 'battle') R.act(run, {type: 'move', index: expectedMove(run.party[b.pi], b.enemies[b.ei]).index}, s.profile);
  assert.equal(run.phase, 'reward'); assert.equal(run.money, before + 100); assert.equal(run.stats.wins, 1);
  unchanged(s, () => R.act(run, {type: 'move', index: 0}, s.profile));
  R.chooseReward(run, 1, s.profile); unchanged(s, () => R.chooseReward(run, 1, s.profile));
  R.abandon(run, s.profile); const settled = json(s); assert.deepEqual(R.finish(run, s.profile), []); assert.equal(json(s), settled);
});

test('full-party capture survives save/restore and requires one replacement choice', () => {
  const s = state(), run = s.run;
  for (const id of [4, 7, 16, 25, 19]) run.party.push(C.createMon(id, 8, R.random(run)));
  const b = installBattle(s); b.enemies[0].hp = 1; b.enemies[0].status = 'sleep'; b.enemies[0].sleepTurns = 3; run.bag.ultraball = 1;
  R.act(run, {type: 'ball', ball: 'ultraball'}, s.profile);
  assert.equal(run.phase, 'capture'); assert.equal(run.party.length, 6); assert.equal(run.pendingCapture.id, 10); assert.equal(run.battle, null);
  const loaded = R.deserialize(R.serialize(s));
  unchanged(loaded, () => R.captureReplace(loaded.run, 6, loaded.profile));
  R.captureReplace(loaded.run, 2, loaded.profile);
  assert.equal(loaded.run.party[2].id, 10); assert.equal(loaded.run.phase, 'reward'); assert.equal(loaded.run.pendingCapture, null);
  unchanged(loaded, () => R.captureReplace(loaded.run, -1, loaded.profile));
});

test('capturing final boss with a full party defers win settlement until recruitment resolves', () => {
  const s = state(), run = s.run;
  for (const id of [4, 7, 16, 25, 19]) run.party.push(C.createMon(id, 38, R.random(run)));
  const b = enterAt(s, 2, 7, 'boss');
  b.enemies[0].hp = 1; b.enemies[0].status = 'sleep'; b.enemies[0].sleepTurns = 3;
  run.bag.ultraball = 1; nextRollBelow(run, .02);
  R.act(run, {type: 'ball', ball: 'ultraball'}, s.profile);
  assert.equal(run.phase, 'capture'); assert.equal(run.pendingCapture.id, 150); assert.equal(s.profile.wins, 0);
  const loaded = R.deserialize(R.serialize(s));
  R.captureReplace(loaded.run, 0, loaded.profile);
  assert.equal(loaded.run.phase, 'won'); assert.equal(loaded.run.party[0].id, 150); assert.equal(loaded.profile.wins, 1);
  const settled = json(loaded); R.finish(loaded.run, loaded.profile); assert.equal(json(loaded), settled);
});

test('shop and outside-battle items debit once, preserve zero HP rules, and reject no-benefit use', () => {
  const s = state(), run = s.run; enterAt(s, 0, 2, 'shop');
  const coins = run.money, count = run.bag.potion;
  R.shopBuy(run, 'potion'); assert.equal(run.money, coins - C.ITEMS.potion.price); assert.equal(run.bag.potion, count + 1);
  unchanged(s, () => R.shopBuy(run, 'not-an-item')); unchanged(s, () => R.shopBuy(run, 'ultraball'));
  unchanged(s, () => R.useItem(run, 'potion', 0)); unchanged(s, () => R.useItem(run, 'revive', 0));
  run.party[0].hp -= 15; R.useItem(run, 'potion', 0); assert.equal(run.party[0].hp, run.party[0].maxHp); assert.equal(run.bag.potion, count);
  run.party[0].hp = 0; unchanged(s, () => R.useItem(run, 'potion', 0));
  R.useItem(run, 'revive', 0); assert.equal(run.party[0].hp, Math.floor(run.party[0].maxHp / 2));
  R.leaveNode(run); unchanged(s, () => R.shopBuy(run, 'potion'));
});

test('invalid public actions do not mutate run, profile or RNG', () => {
  const s = state(), run = s.run;
  unchanged(s, () => R.enterNode(run, 'a2-r7-l1', s.profile));
  unchanged(s, () => R.chooseReward(run, 0, s.profile));
  unchanged(s, () => R.chooseEvent(run, 0, s.profile));
  unchanged(s, () => R.rest(run, 'heal'));
  unchanged(s, () => R.captureReplace(run, 0, s.profile));
  unchanged(s, () => R.unlock(s.profile, 443));
  installBattle(s);
  unchanged(s, () => R.act(run, {type: 'move', index: 99}, s.profile));
  unchanged(s, () => R.act(run, {type: 'item', item: 'potion', target: 0}, s.profile));
});

test('malformed saves reject unknown species, invalid HP, unsupported versions and prototype fields', () => {
  const s = state();
  for (const mutate of [b => {b.run.party[0].id = 99999;}, b => {b.run.party[0].hp = -1;}, b => {b.run.version = 999;}, b => {b.run.bag.potion = -1;}]) {
    const bad = JSON.parse(json(s)); mutate(bad); assert.throws(() => R.deserialize(json(bad)), Error);
  }
  assert.throws(() => R.deserialize('{"__proto__": {}}'), Error);
});

test('save validation rejects missing battle stage keys before corrupted effects can execute', () => {
  const s = state(); installBattle(s);
  const bad = JSON.parse(json(s)); bad.run.party[0].stages = {};
  assert.throws(() => R.deserialize(json(bad)), Error);
});

test('save validation rejects malformed reward payloads before consumption can corrupt money or levels', () => {
  const s = state(); const b = installBattle(s); b.enemies[0].hp = 1;
  while (s.run.phase === 'battle') R.act(s.run, {type: 'move', index: expectedMove(s.run.party[b.pi], b.enemies[b.ei]).index}, s.profile);
  const bad = JSON.parse(json(s)); bad.run.rewards[0] = {id: 'money', type: 'money', name: 'bad'};
  assert.throws(() => R.deserialize(json(bad)), Error);
});

for (const starter of [1, 4, 7]) {
  test(`normal-level three-act playthrough with starter ${starter} reaches a true combat win`, t => {
    const result = simulate(starter, 'VIABILITY-1');
    t.diagnostic(json({starter, result: result.result, levels: result.level, turns: result.turns, captures: result.captures, nodes: result.nodes}));
    assert.equal(result.result, 'won');
    assert.equal(result.nodes.length, 24); assert.equal(result.s.profile.wins, 1);
    assert.equal(result.nodes.filter(n => n[2] === 'boss').length, 3);
    assert.equal(result.s.run.settled, true);
    assert.ok(result.level.every(l => l < 100), 'policy must win through normal progression, not injected level-100 creatures');
    const loaded = R.deserialize(R.serialize(result.s)); assert.equal(loaded.run.phase, 'won');
  });
}
