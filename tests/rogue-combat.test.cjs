'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const normalBase = [70, 65, 65, 65, 65, 65];
const sp = (id, types, base = normalBase, extra = {}) => ({id, name: id, types, base, catchRate: 120, evolutions: [], stage: 1, legendary: false, biomes: ['forest'], ...extra});
globalThis.ROGUE_DATA = {species: {
  fast: sp('fast', ['normal'], [70, 65, 65, 65, 65, 150]),
  slow: sp('slow', ['normal'], [70, 65, 65, 65, 65, 10]),
  equal: sp('equal', ['normal']),
  strong: sp('strong', ['normal'], [100, 180, 100, 180, 100, 100]),
  ghost: sp('ghost', ['ghost']),
  grass: sp('grass', ['grass']),
  fire: sp('fire', ['fire']),
  electric: sp('electric', ['electric']),
  ground: sp('ground', ['ground']),
  steel: sp('steel', ['steel']),
  easy: sp('easy', ['water'], normalBase, {catchRate: 255}),
  rare: sp('rare', ['psychic'], normalBase, {catchRate: 3, legendary: true}),
  seed: sp('seed', ['grass'], [45, 49, 49, 65, 65, 45], {evolutions: [{id: 'bloom', level: 16}, {id: 'branch', level: 16}]}),
  bloom: sp('bloom', ['grass', 'poison'], [60, 62, 63, 80, 80, 60], {stage: 2, evolutions: [{id: 'flower', level: 32}]}),
  branch: sp('branch', ['grass'], [60, 62, 63, 80, 80, 60], {stage: 2}),
  flower: sp('flower', ['grass', 'poison'], [80, 82, 83, 100, 100, 80], {stage: 3})
}, starters: ['seed', 'fire', 'easy']};
const modulePath = path.resolve(__dirname, '../rogue/combat.js');
const C = require(modulePath);
const half = () => .5;
const high = () => .99;
function seeded(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 0x100000000);
}
function mon(id = 'fast', moves = ['tackle'], level = 25) {
  const result = C.createMon(id, level, half);
  result.ivs.fill(0); result.maxHp = C.stats(result).maxHp; result.hp = result.maxHp;
  result.moves = moves.map(id => ({id, pp: C.MOVES[id].pp, maxPp: C.MOVES[id].pp}));
  return result;
}
function battle(p = mon(), e = mon('slow', ['recover']), options = {}) {
  return C.start(Array.isArray(p) ? p : [p], Array.isArray(e) ? e : [e], {kind: 'wild', ...options});
}
const snapshot = value => JSON.stringify(value);
const attacks = events => events.filter(e => e.type === 'attack');
const damageTo = (events, side) => events.filter(e => e.type === 'damage' && e.side === side).reduce((sum, e) => sum + e.amount, 0);
function unchangedOnError(b, command) {
  const before = snapshot(b);
  assert.throws(() => C.act(b, command, half), Error);
  assert.equal(snapshot(b), before, 'invalid command must leave the entire battle unchanged');
}

test('exports the same browser/CommonJS API without reading asset data at module load', () => {
  assert.equal(globalThis.RogueCombat, C);
  const sandbox = {globalThis: null}; sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(modulePath, 'utf8'), sandbox);
  assert.equal(typeof sandbox.RogueCombat.act, 'function');
  assert.equal(typeof sandbox.RogueCombat.levelUp, 'function');
  assert.equal(/Math\s*\.\s*random\s*\(/.test(fs.readFileSync(modulePath, 'utf8')), false);
});

test('catalog has 50–70 canonical moves, all 18 types, and UI fields', () => {
  assert.equal(Object.keys(C.TYPES).length, 18);
  assert.ok(Object.keys(C.MOVES).length >= 50 && Object.keys(C.MOVES).length <= 70);
  assert.equal(new Set(Object.values(C.MOVES).map(m => m.type)).size, 18);
  for (const [id, m] of Object.entries(C.MOVES)) {
    assert.equal(m.id, id); assert.ok(m.name && m.description);
    assert.ok(C.TYPES[m.type]); assert.ok(['physical', 'special', 'status'].includes(m.category));
    assert.ok(m.pp > 0); assert.ok(m.accuracy >= 0 && m.accuracy <= 100);
  }
  for (const item of Object.values(C.ITEMS)) assert.ok(item.id && item.name && item.description && Number.isFinite(item.price));
});

test('seeded creation and combat replay produce identical state and events', () => {
  function replay() {
    const random = seeded(412);
    const p = C.createMon('seed', 15, random), e = C.createMon('fire', 13, random);
    const b = C.start([p], [e], {bag: {potion: 2}}), results = [];
    for (let i = 0; i < 5 && b.phase === 'command'; i++) results.push(C.act(b, {type: 'move', index: 0}, random));
    return {b, results};
  }
  assert.deepEqual(replay(), replay());
});

test('start preserves party/bag references and chooses the first healthy creature', () => {
  const dead = mon(); dead.hp = 0;
  const healthy = mon('slow'), party = [dead, healthy], bag = {potion: 2};
  const b = battle(party, mon('equal'), {bag});
  assert.equal(b.player, party); assert.equal(b.bag, bag); assert.equal(b.pi, 1);
  assert.equal(b.phase, 'command'); assert.equal(b.turn, 0);
});

test('final KO settles once, emits one faint/win, and terminal commands are immutable', () => {
  const p = mon(), e = mon('slow', ['tackle']); e.hp = 1;
  const b = battle(p, e, {kind: 'trainer'}), exp = p.exp;
  const events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(b.phase, 'won'); assert.equal(b.turn, 1); assert.equal(p.exp, exp);
  assert.equal(events.filter(e => e.type === 'faint').length, 1);
  assert.equal(events.filter(e => e.text === '赢得了战斗！').length, 1);
  const before = snapshot(b);
  for (const command of [{type: 'move', index: 0}, {type: 'item', item: 'potion', target: 0}, null]) assert.deepEqual(C.act(b, command, () => {throw new Error('must not draw');}), []);
  assert.equal(snapshot(b), before);
});

test('replacement enemy cannot inherit the fainted enemy action', () => {
  const p = mon(), e1 = mon('slow', ['tackle']), e2 = mon('strong', ['tackle']); e1.hp = 1;
  const b = battle(p, [e1, e2]), hp = p.hp, pp = e2.moves[0].pp;
  const events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(b.phase, 'command'); assert.equal(b.ei, 1); assert.equal(b.turn, 1);
  assert.equal(p.hp, hp); assert.equal(e2.moves[0].pp, pp);
  assert.equal(attacks(events).length, 1); assert.equal(events.filter(e => e.type === 'switch' && e.side === 'enemy').length, 1);
});

test('priority reads each side own move and equal-speed ties use supplied RNG', () => {
  const b = battle(mon('fast', ['tackle']), mon('slow', ['quick-attack']));
  assert.equal(attacks(C.act(b, {type: 'move', index: 0}, half))[0].side, 'enemy');
  for (const [roll, expected] of [[.1, 'player'], [.9, 'enemy']]) {
    const equal = battle(mon('equal'), mon('equal'));
    assert.equal(attacks(C.act(equal, {type: 'move', index: 0}, () => roll))[0].side, expected);
  }
});

test('item response KO settles defeat or mandatory replacement immediately', () => {
  for (const reserve of [false, true]) {
    const p = mon('slow', ['tackle'], 5); p.hp = 1;
    const party = reserve ? [p, mon('fast')] : [p];
    const b = battle(party, mon('strong', ['tackle'], 50), {bag: {potion: 1}});
    const events = C.act(b, {type: 'item', item: 'potion', target: 0}, half);
    assert.equal(p.hp, 0); assert.equal(b.phase, reserve ? 'switch' : 'lost');
    assert.equal(b.turn, 1); assert.equal(b.bag.potion, 0);
    assert.equal(events.filter(e => e.type === 'faint' && e.side === 'player').length, 1);
  }
});

test('forced replacement cannot be cancelled or bypassed and gives no enemy action', () => {
  const p = mon('slow', ['tackle'], 5); p.hp = 1;
  const replacement = mon('fast'), e = mon('strong', ['tackle'], 50);
  const b = battle([p, replacement], e, {bag: {potion: 2}});
  C.act(b, {type: 'move', index: 0}, half);
  assert.equal(b.phase, 'switch');
  for (const command of [{type: 'run'}, {type: 'cancel'}, {type: 'move', index: 0}, {type: 'item', item: 'potion', target: 1}, {type: 'switch', index: 0}]) unchangedOnError(b, command);
  const pp = e.moves[0].pp, hp = replacement.hp, turn = b.turn;
  const events = C.act(b, {type: 'switch', index: 1}, () => {throw new Error('forced switch must not draw');});
  assert.equal(b.phase, 'command'); assert.equal(b.pi, 1); assert.equal(b.turn, turn);
  assert.equal(e.moves[0].pp, pp); assert.equal(replacement.hp, hp); assert.equal(attacks(events).length, 0);
});

test('voluntary switches process exactly one enemy action and residual tick', () => {
  const e = mon('slow', ['tackle']); e.status = 'poison';
  const p = mon(), reserve = mon('fast'), b = battle([p, reserve], e), before = e.hp;
  const events = C.act(b, {type: 'switch', index: 1}, half);
  assert.equal(b.turn, 1); assert.equal(b.pi, 1);
  assert.equal(e.hp, before - Math.floor(e.maxHp / 8));
  assert.equal(attacks(events).length, 1); assert.equal(attacks(events)[0].side, 'enemy');
  assert.equal(p.hp, p.maxHp); assert.ok(reserve.hp < reserve.maxHp);
});

test('moves with all PP exhausted use Struggle for both sides without negative PP', () => {
  const p = mon('fast'), e = mon('slow', ['tackle']); p.moves[0].pp = 0; e.moves[0].pp = 0;
  const b = battle(p, e), events = C.act(b, {type: 'move', index: 0}, half);
  assert.deepEqual(attacks(events).map(e => e.moveId), ['struggle', 'struggle']);
  assert.equal(p.moves[0].pp, 0); assert.equal(e.moves[0].pp, 0);
  assert.equal(events.filter(e => e.recoil).length, 2);
});

test('invalid move, target, item, switching and trainer escape preserve all state', () => {
  const b = battle(mon('fast', ['tackle', 'recover']), mon('slow'), {kind: 'trainer', bag: {potion: 1, fullheal: 1, revive: 1, ether: 1, ball: 1}});
  b.player[0].moves[0].pp = 0;
  const commands = [{type: 'move', index: -1}, {type: 'move', index: 0}, {type: 'move', index: 20},
    {type: 'switch', index: 0}, {type: 'switch', index: 7}, {type: 'run'}, {type: 'ball', ball: 'ball'},
    {type: 'item', item: 'potion', target: 0}, {type: 'item', item: 'revive', target: 0},
    {type: 'item', item: 'fullheal', target: 0}, {type: 'item', item: 'potion', target: 2}, {type: 'item', item: 'missing', target: 0}];
  commands.forEach(command => unchangedOnError(b, command));
  const before = snapshot(b);
  assert.throws(() => C.act(b, {type: 'move', index: 1}), /随机/); assert.equal(snapshot(b), before);
});

test('revive and healing items target reserves, not implicitly the active creature', () => {
  const p = mon(), reserve = mon('slow'); reserve.hp = 0; reserve.status = 'burn';
  const b = battle([p, reserve], mon('slow', ['recover']), {bag: {revive: 1, potion: 1}});
  C.act(b, {type: 'item', item: 'revive', target: 1}, half);
  assert.equal(reserve.hp, Math.floor(reserve.maxHp / 2)); assert.equal(reserve.status, null); assert.equal(p.hp, p.maxHp);
  const before = reserve.hp; C.act(b, {type: 'item', item: 'potion', target: 1}, half);
  assert.equal(reserve.hp, Math.min(reserve.maxHp, before + 20)); assert.equal(b.turn, 2);
});

test('fullheal works at full HP and ether restores PP only when beneficial', () => {
  const p = mon('fast', ['tackle', 'protect']); p.status = 'paralysis';
  const b = battle(p, mon('slow', ['recover']), {bag: {fullheal: 2, ether: 2}});
  p.confusionTurns = 3;
  C.act(b, {type: 'item', item: 'fullheal', target: 0}, half);
  assert.equal(p.status, null); assert.equal(p.confusionTurns, 0); assert.equal(b.bag.fullheal, 1);
  unchangedOnError(b, {type: 'item', item: 'fullheal', target: 0});
  unchangedOnError(b, {type: 'item', item: 'ether', target: 0});
  p.moves[0].pp = 0; p.moves[1].pp = 4;
  C.act(b, {type: 'item', item: 'ether', target: 0}, half);
  assert.equal(p.moves[0].pp, 10); assert.equal(p.moves[1].pp, 10); assert.equal(b.bag.ether, 1);
});

test('capture creates caught without mutating party; boss capture is explicit and trainers forbidden', () => {
  for (const options of [{kind: 'wild'}, {kind: 'boss', catchable: true}]) {
    const p = mon(), e = mon('easy'), b = battle(p, e, {...options, bag: {ball: 1}});
    const events = C.act(b, {type: 'ball', ball: 'ball'}, () => 0);
    assert.equal(b.phase, 'caught'); assert.equal(b.caught, e); assert.equal(b.player.length, 1);
    assert.equal(b.bag.ball, 0); assert.equal(b.turn, 1); assert.equal(attacks(events).length, 0);
    assert.equal(events.find(e => e.type === 'capture').success, true);
    const before = snapshot(b); assert.deepEqual(C.act(b, {type: 'ball', ball: 'ball'}, high), []); assert.equal(snapshot(b), before);
  }
  for (const options of [{kind: 'boss'}, {kind: 'wild', catchable: false}, {kind: 'trainer', catchable: true}]) {
    unchangedOnError(battle(mon(), mon('easy'), {...options, bag: {ball: 1}}), {type: 'ball', ball: 'ball'});
  }
});

test('failed capture and failed escape each settle an enemy action and residual damage', () => {
  for (const command of [{type: 'ball', ball: 'ball'}, {type: 'run'}]) {
    const e = mon('rare', ['tackle']); e.status = 'burn';
    const b = battle(mon('slow'), e, {bag: {ball: 1}}), hp = e.hp;
    const events = C.act(b, command, high);
    assert.equal(b.turn, 1); assert.equal(b.phase, 'command'); assert.equal(attacks(events).length, 1);
    assert.equal(e.hp, hp - Math.floor(e.maxHp / 16));
  }
});

test('successful escape is terminal and never yields an enemy response', () => {
  const b = battle(mon(), mon('slow', ['tackle'])), hp = b.player[0].hp;
  const events = C.act(b, {type: 'run'}, () => 0);
  assert.equal(b.phase, 'escaped'); assert.equal(b.turn, 1); assert.equal(b.player[0].hp, hp);
  assert.equal(attacks(events).length, 0);
  const before = snapshot(b); C.act(b, {type: 'move', index: 0}, half); assert.equal(snapshot(b), before);
});

test('protect obeys sleep, consumes PP, and failed enemy protect does not block', () => {
  const sleeping = mon('fast', ['protect']); sleeping.status = 'sleep'; sleeping.sleepTurns = 2;
  const sleepyBattle = battle(sleeping, mon('slow', ['tackle']));
  const slept = C.act(sleepyBattle, {type: 'move', index: 0}, half);
  assert.equal(sleeping.moves[0].pp, 10); assert.equal(sleeping.sleepTurns, 1); assert.ok(damageTo(slept, 'player') > 0);
  const e = mon('slow', ['protect']), b = battle(mon(), e);
  const first = C.act(b, {type: 'move', index: 0}, high);
  assert.equal(e.moves[0].pp, 9); assert.equal(damageTo(first, 'enemy'), 0);
  const second = C.act(b, {type: 'move', index: 0}, high);
  assert.equal(e.moves[0].pp, 8); assert.ok(damageTo(second, 'enemy') > 0);
  assert.ok(second.some(e => e.text.includes('守住失败'))); assert.equal(e.protected, false);
});

test('flinch stops only a later action in the same turn and clears afterwards', () => {
  const e = mon('slow', ['tackle']), b = battle(mon('fast', ['bite']), e), pp = e.moves[0].pp;
  const events = C.act(b, {type: 'move', index: 0}, () => .1);
  assert.equal(attacks(events).length, 1); assert.equal(e.moves[0].pp, pp); assert.equal(e.flinched, false);
  assert.ok(events.some(e => e.text.includes('畏缩')));
  const next = C.act(b, {type: 'move', index: 0}, high);
  if (e.hp > 0) assert.ok(attacks(next).some(e => e.side === 'enemy'));
});

test('confusion is volatile, does not overwrite poison, and fullheal clears both', () => {
  const e = mon('slow', ['recover']); e.status = 'poison';
  const b = battle(mon('fast', ['confuse-ray']), e);
  const events = C.act(b, {type: 'move', index: 0}, high);
  assert.equal(e.status, 'poison'); assert.ok(e.confusionTurns > 0);
  assert.ok(events.some(e => e.status === 'confusion')); assert.ok(e.hp < e.maxHp);
});

test('status moves roll accuracy once, not twice', () => {
  const p = mon('fast', ['sleep-powder']), e = mon('slow', ['tackle']), b = battle(p, e);
  const rolls = [.70, .80], used = [];
  const events = C.act(b, {type: 'move', index: 0}, () => {const v = rolls.shift(); used.push(v); return v;});
  assert.equal(e.status, 'sleep'); assert.equal(e.sleepTurns, 2); assert.deepEqual(used, [.70, .80]);
  assert.equal(attacks(events).length, 1);
});

test('secondary stat chances and guaranteed-critical moves follow their data', () => {
  const e = mon('slow', ['recover']), b = battle(mon('fast', ['bubble-beam']), e);
  C.act(b, {type: 'move', index: 0}, high); assert.equal(e.stages.spe, 0);
  const frost = battle(mon('fast', ['frost-breath']), mon('slow', ['recover']));
  const events = C.act(frost, {type: 'move', index: 0}, half);
  assert.equal(events.find(e => e.type === 'damage' && e.side === 'enemy').critical, true);
});

test('type immunities, status immunities, dual types and STAB affect damage', () => {
  assert.equal(C.effectiveness('electric', ['ground']), 0);
  assert.equal(C.effectiveness('fire', ['grass', 'steel']), 4);
  assert.equal(C.effectiveness('fighting', ['ghost', 'normal']), 0);
  assert.equal(C.effectiveness('Water', ['Fire', 'Rock']), 4);
  const immune = battle(mon('fast', ['tackle']), mon('ghost', ['recover']));
  assert.equal(damageTo(C.act(immune, {type: 'move', index: 0}, half), 'enemy'), 0);
  const immuneStatus = battle(mon('fast', ['thunder-wave']), mon('ground', ['recover']));
  C.act(immuneStatus, {type: 'move', index: 0}, half); assert.equal(immuneStatus.enemies[0].status, null);
  const steel = battle(mon('fast', ['toxic']), mon('steel', ['recover']));
  C.act(steel, {type: 'move', index: 0}, half); assert.equal(steel.enemies[0].status, null);
  const normal = battle(mon('equal', ['ember']), mon('slow', ['recover']));
  const fire = battle(mon('fire', ['ember']), mon('slow', ['recover']));
  assert.ok(damageTo(C.act(fire, {type: 'move', index: 0}, half), 'enemy') > damageTo(C.act(normal, {type: 'move', index: 0}, half), 'enemy'));
});

test('drain and recoil are based on actual lost HP rather than overkill damage', () => {
  const p = mon('fast', ['giga-drain']); p.hp -= 20;
  const e = mon('slow'); e.hp = 2;
  const b = battle(p, e), initial = p.hp;
  const events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(damageTo(events, 'enemy'), 2); assert.equal(p.hp, initial + 1);
  const recoilP = mon('fast', ['double-edge']), recoilE = mon('slow'); recoilE.hp = 3;
  const recoilBattle = battle(recoilP, recoilE), hp = recoilP.hp;
  const recoilEvents = C.act(recoilBattle, {type: 'move', index: 0}, half);
  assert.equal(recoilP.hp, hp - 1); assert.equal(recoilEvents.find(e => e.recoil).amount, 1);
});

test('simultaneous recoil KO settles one terminal loss without duplicate faints', () => {
  const p = mon('fast', ['double-edge']), e = mon('slow'); p.hp = 1; e.hp = 3;
  const b = battle(p, e), events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(b.phase, 'lost'); assert.equal(events.filter(e => e.type === 'faint').length, 2);
  assert.equal(events.filter(e => e.text === '赢得了战斗！').length, 0);
});

test('AI chooses a super-effective attack and avoids a useless status move', () => {
  const e = mon('strong', ['ember', 'water-gun', 'toxic']), p = mon('grass'); p.status = 'poison';
  const b = battle(p, e);
  const events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(attacks(events).find(e => e.side === 'enemy').moveId, 'ember');
});

test('type relics increase matching damage, shell bell and leftovers heal actual HP', () => {
  const plain = battle(mon('fire', ['ember']), mon('slow', ['recover']));
  const boosted = battle(mon('fire', ['ember']), mon('slow', ['recover']), {relics: ['charcoal']});
  const d1 = damageTo(C.act(plain, {type: 'move', index: 0}, half), 'enemy');
  const d2 = damageTo(C.act(boosted, {type: 'move', index: 0}, half), 'enemy'); assert.ok(d2 > d1);
  const p = mon('fast'); p.hp -= 30;
  const b = battle(p, mon('slow', ['recover']), {relics: ['shell-bell', 'leftovers']}), hp = p.hp;
  const events = C.act(b, {type: 'move', index: 0}, half), dealt = damageTo(events, 'enemy');
  assert.equal(p.hp, hp + Math.max(1, Math.floor(dealt / 8)) + Math.max(1, Math.floor(p.maxHp / 16)));
});

test('focus band survives one KO per battle; quick claw preserves move priority brackets', () => {
  const p = mon('slow', ['recover'], 5), e = mon('strong', ['tackle'], 70);
  const b = battle(p, e, {relics: ['focus-band']});
  const first = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(b.focusBandUsed, true); assert.ok(first.some(e => e.text.includes('气势头带'))); assert.ok(p.hp > 0);
  C.act(b, {type: 'move', index: 0}, half); assert.equal(b.phase, 'lost');
  const claw = battle(mon('slow'), mon('fast'), {relics: ['quick-claw']});
  assert.equal(attacks(C.act(claw, {type: 'move', index: 0}, () => .1))[0].side, 'player');
  const priority = battle(mon('slow'), mon('fast', ['quick-attack']), {relics: ['quick-claw']});
  assert.equal(attacks(C.act(priority, {type: 'move', index: 0}, () => .1))[0].side, 'enemy');
});

test('scope lens raises critical probability without consuming global randomness', () => {
  const ordinary = battle(mon(), mon('slow', ['recover']));
  const lens = battle(mon(), mon('slow', ['recover']), {relics: ['scope-lens']});
  const a = C.act(ordinary, {type: 'move', index: 0}, () => .1).find(e => e.type === 'damage');
  const b = C.act(lens, {type: 'move', index: 0}, () => .1).find(e => e.type === 'damage');
  assert.equal(a.critical, false); assert.equal(b.critical, true);
});

test('level-up evolves deterministically down first branch, announces moves and never revives', () => {
  const p = C.createMon('seed', 15, half), uid = p.uid, oldMax = p.maxHp; p.hp -= 5;
  const events = C.levelUp(p, 1, half);
  assert.equal(p.id, 'bloom'); assert.equal(p.level, 16); assert.equal(p.uid, uid);
  assert.equal(p.hp, p.maxHp - 5); assert.ok(p.maxHp > oldMax);
  assert.ok(events.some(e => e.text.includes('进化'))); assert.ok(events.some(e => e.text.includes('学会')));
  p.hp = 0;
  C.levelUp(p, 20, half); assert.equal(p.id, 'flower'); assert.equal(p.level, 36); assert.equal(p.hp, 0);
  C.levelUp(p, 100, half); assert.equal(p.level, 100); assert.equal(p.exp, 100 ** 3);
  assert.deepEqual(C.levelUp(p, 1, half), []); assert.ok(p.moves.length > 0 && p.moves.length <= 4);
});

test('heal supports partial recovery and full HP/PP/status restoration', () => {
  const p = mon(); p.hp = 0; p.status = 'poison'; p.toxic = true; p.moves[0].pp = 0;
  C.heal(p, .5); assert.equal(p.hp, Math.floor(p.maxHp / 2)); assert.equal(p.moves[0].pp, 0);
  C.heal(p); assert.equal(p.hp, p.maxHp); assert.equal(p.status, null); assert.equal(p.toxic, false);
  assert.equal(p.moves[0].pp, p.moves[0].maxPp); assert.equal(p.confusionTurns, 0);
});

test('using an item breaks a consecutive Protect streak', () => {
  const p = mon('fast', ['protect']); p.hp -= 10;
  const b = battle(p, mon('slow', ['recover']), {bag: {potion: 1}});
  C.act(b, {type: 'move', index: 0}, high); assert.equal(p.protectStreak, 1);
  C.act(b, {type: 'item', item: 'potion', target: 0}, high); assert.equal(p.protectStreak, 0);
  const events = C.act(b, {type: 'move', index: 0}, high);
  assert.ok(events.some(e => e.text === 'fast保护了自己！'));
  assert.equal(p.moves[0].pp, 8);
});

test('simultaneous residual KOs announce each faint once and defer new actors', () => {
  const p = mon('fast', ['protect']), e = mon('slow', ['protect']);
  p.status = 'poison'; e.status = 'poison'; p.hp = 1; e.hp = 1;
  const p2 = mon('equal'), e2 = mon('strong'), b = battle([p, p2], [e, e2]);
  const events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(b.phase, 'switch'); assert.equal(b.ei, 1); assert.equal(b.turn, 1);
  assert.equal(events.filter(e => e.type === 'faint').length, 2);
  assert.equal(e2.moves[0].pp, e2.moves[0].maxPp); assert.equal(p2.hp, p2.maxHp);
  C.act(b, {type: 'switch', index: 1}, half); assert.equal(b.turn, 1); assert.equal(e2.moves[0].pp, e2.moves[0].maxPp);
});

test('battle snapshots resume with identical outcomes when supplied the same next RNG state', () => {
  const p = mon('fast', ['tackle', 'protect']); p.status = 'poison';
  const b = battle(p, mon('slow', ['recover']), {bag: {potion: 2}, relics: ['leftovers']});
  C.act(b, {type: 'move', index: 0}, seeded(14));
  const resumed = JSON.parse(JSON.stringify(b));
  const events = C.act(b, {type: 'item', item: 'potion', target: 0}, seeded(42));
  const resumedEvents = C.act(resumed, {type: 'item', item: 'potion', target: 0}, seeded(42));
  assert.deepEqual(events, resumedEvents); assert.deepEqual(b, resumed);
});

test('sleep and freeze recovery allow the same turn action', () => {
  for (const status of ['sleep', 'freeze']) {
    const p = mon('fast'), e = mon('slow', ['recover']); p.status = status; p.sleepTurns = 0;
    const b = battle(p, e), events = C.act(b, {type: 'move', index: 0}, () => .1);
    assert.equal(p.status, null); assert.ok(attacks(events).some(e => e.side === 'player'));
  }
});

test('capture leaves a full party untouched for the run recruitment decision', () => {
  const party = Array.from({length: 6}, () => mon('equal'));
  const b = battle(party, mon('easy'), {bag: {ultraball: 1}}), before = snapshot(party);
  C.act(b, {type: 'ball', ball: 'ultraball'}, () => 0);
  assert.equal(b.phase, 'caught'); assert.equal(party.length, 6); assert.equal(snapshot(party), before);
  assert.equal(b.caught.id, 'easy');
});

test('self healing is not blocked by the opponent Protect', () => {
  const p = mon('fast', ['recover']); p.hp -= 20;
  const b = battle(p, mon('slow', ['protect']));
  const events = C.act(b, {type: 'move', index: 0}, half);
  assert.equal(p.hp, p.maxHp); assert.ok(events.some(e => e.type === 'heal' && e.side === 'player'));
});

test('playback events identify the affected creature, including reserve healing', () => {
  const p = mon('fast', ['will-o-wisp']), reserve = mon('slow'), enemy = mon('strong', ['recover']);
  reserve.hp -= 20;
  const b = battle([p, reserve], enemy, {bag: {potion: 1}});
  const healed = C.act(b, {type: 'item', item: 'potion', target: 1}, half).find(e => e.type === 'heal');
  assert.equal(healed.uid, reserve.uid); assert.notEqual(healed.uid, p.uid);
  const effects = C.act(b, {type: 'move', index: 0}, half);
  const attack = effects.find(e => e.type === 'attack' && e.side === 'player');
  assert.equal(attack.uid, p.uid); assert.equal(attack.targetUid, enemy.uid);
  assert.equal(effects.find(e => e.type === 'status' && e.status === 'burn').uid, enemy.uid);
  assert.equal(effects.find(e => e.type === 'damage' && e.side === 'enemy').uid, enemy.uid);
});

test('seeded battle sweep terminates and always keeps HP/PP/turn invariants', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const rng = seeded(seed), p = C.createMon('seed', 25, rng), e = C.createMon('fire', 24, rng);
    const b = C.start([p], [e]);
    for (let turn = 0; turn < 250 && b.phase === 'command'; turn++) {
      const usable = p.moves.findIndex(s => s.pp > 0 && C.MOVES[s.id].category !== 'status');
      const any = p.moves.findIndex(s => s.pp > 0);
      const index = usable >= 0 ? usable : any >= 0 ? any : 0;
      const previousTurn = b.turn;
      C.act(b, {type: 'move', index}, rng); assert.equal(b.turn, previousTurn + 1);
      for (const m of [p, e]) {
        assert.ok(m.hp >= 0 && m.hp <= m.maxHp);
        assert.ok(m.moves.every(s => s.pp >= 0 && s.pp <= s.maxPp));
      }
    }
    assert.ok(['won', 'lost'].includes(b.phase), `seed ${seed} failed to finish`);
  }
});
