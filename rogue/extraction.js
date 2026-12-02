/* Local PvE extraction: persistent camp, seeded field, unbanked cargo and atomic returns. */
(function (root) {
  'use strict';
  const VERSION = 1;
  const STARTERS = Object.freeze([1, 4, 7]);
  const MAP_SIZE = Object.freeze({w: 24, h: 36});
  const CARRY_CAPACITY = 12;
  const TILE_TYPES = Object.freeze({
    '.': {name: '草地', walkable: true}, ',': {name: '小径', walkable: true},
    '#': {name: '岩壁', walkable: false}, '~': {name: '水域', walkable: false}
  });
  const UPGRADES = Object.freeze({
    cargo: {id: 'cargo', name: '扩容背包', description: '携行补给与战利品容量增加4格。', maxLevel: 2, cost: {money: 450, materials: {scrap: 3}}},
    infirmary: {id: 'infirmary', name: '医疗设备', description: '营地治疗费用降低20%。', maxLevel: 2, cost: {money: 600, materials: {scrap: 4, crystal: 1}}}
  });
  const BUILDINGS = ['clinic', 'workshop', 'training', 'garden', 'storage'];
  const MATERIALS = ['scrap', 'crystal', 'herb'];
  const PHASES = ['field', 'battle', 'capture', 'extracted', 'lost'];
  const POINT_TYPES = ['cache', 'supply', 'research', 'nest', 'elite', 'exit'];
  const RELICS = Object.freeze({
    'charcoal': {id: 'charcoal', name: '木炭', description: '火属性招式伤害提升 20%。', rarity: '常见'},
    'mystic-water': {id: 'mystic-water', name: '神秘水滴', description: '水属性招式伤害提升 20%。', rarity: '常见'},
    'miracle-seed': {id: 'miracle-seed', name: '奇迹种子', description: '草属性招式伤害提升 20%。', rarity: '常见'},
    'magnet': {id: 'magnet', name: '磁铁', description: '电属性招式伤害提升 20%。', rarity: '常见'},
    'silk-scarf': {id: 'silk-scarf', name: '丝绸围巾', description: '一般属性招式伤害提升 20%。', rarity: '常见'},
    'scope-lens': {id: 'scope-lens', name: '焦点镜', description: '招式击中要害的概率大幅提升。', rarity: '稀有'},
    'shell-bell': {id: 'shell-bell', name: '贝壳之铃', description: '造成直接伤害时回复 1/8 体力。', rarity: '稀有'},
    'leftovers': {id: 'leftovers', name: '吃剩的东西', description: '每回合结束时回复 1/16 体力。', rarity: '传说'},
    'focus-band': {id: 'focus-band', name: '气势头带', description: '每场战斗一次以 1 点体力撑住致命伤。', rarity: '传说'},
    'quick-claw': {id: 'quick-claw', name: '先制之爪', description: '每回合 20% 概率在同优先度中抢先出手。', rarity: '稀有'},
    'lucky-egg': {id: 'lucky-egg', name: '幸运蛋', description: '携带出征时，战斗获胜全队额外 +1 级。', rarity: '传说'}
  });
  const TREASURES = ['金色珠', '古代铜像', '秘境琥珀', '彗星碎片', '古老护符'];
  const C = () => root.RogueCombat;
  const D = () => root.ROGUE_DATA;
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const event = (type, text, extra = {}) => ({type, text, ...extra});
  const allMons = profile => profile.roster.concat(profile.storage);
  const blankBag = () => Object.fromEntries(Object.keys(C().ITEMS).map(id => [id, 0]));
  const blankMaterials = () => ({scrap: 0, crystal: 0, herb: 0});
  function integer(value, min, max, label) { assert(Number.isInteger(value) && value >= min && value <= max, `${label}无效。`); }
  function hash(value) { let h = 2166136261; for (const char of value) { h ^= char.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function random(expedition) {
    return function () {
      expedition.rngState = (expedition.rngState + 0x6D2B79F5) >>> 0;
      let t = expedition.rngState;
      t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const pick = (expedition, values) => values[Math.floor(random(expedition)() * values.length)];
  const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  function baseOnly(profile) { assert(!profile.activeExpeditionId, '请先结束当前野外行动。'); }
  function effectiveUpgrade(profile, id) {
    return Math.max(profile.upgrades[id], (profile.buildings[id === 'cargo' ? 'storage' : 'clinic'] || 1) - 1);
  }
  function capacity(profile) { return CARRY_CAPACITY + effectiveUpgrade(profile, 'cargo') * 4; }
  function cargoUsed(expedition) { return expedition.lootUnits + expedition.cargo.length * 3; }
  function updateCargo(expedition) { expedition.cargoUsed = cargoUsed(expedition); }
  function registerSeen(profile, id) { if (!profile.seen.includes(id)) profile.seen.push(id); }
  function registerCaught(profile, id) { registerSeen(profile, id); if (!profile.caught.includes(id)) profile.caught.push(id); }

  function createProfile(now = Date.now()) {
    integer(now, 0, Number.MAX_SAFE_INTEGER, '营地时间');
    const bag = blankBag(); Object.assign(bag, {potion: 8, superpotion: 2, revive: 2, fullheal: 2, ether: 2, ball: 12, greatball: 3, ultraball: 1});
    return {version: VERSION, starterChosen: false, money: 1000, roster: [], storage: [], bag,
      seen: [], caught: [], relics: [], upgrades: {cargo: 0, infirmary: 0}, materials: {scrap: 8, crystal: 2, herb: 6},
      buildings: {clinic: 1, storage: 1, garden: 1, workshop: 0, training: 0}, jobs: [], workers: {},
      production: {garden: now}, productionAccrued: {garden: 0}, productionRates: {garden: 2}, managementJobCounter: 0, campPosition: {x: 12, y: 18},
      activeExpeditionId: null, deployedUids: [], activeOriginUids: [],
      story: {chapter: 0, claimed: [], seenEvents: [], maxDepthReached: 0, elitesDefeated: 0},
      stats: {deployments: 0, extractions: 0, failures: 0, battles: 0, captures: 0, lootValue: 0, steps: 0}};
  }
  function chooseStarter(profile, id) {
    baseOnly(profile); assert(!profile.starterChosen && !allMons(profile).length, '初始伙伴只能选择一次。');
    assert(STARTERS.includes(id) && D().species[id], '请选择妙蛙种子、小火龙或杰尼龟。');
    const mon = C().createMon(id, 8, random({rngState: hash('starter-' + id)})); mon.uid = 'base-' + mon.uid; mon.wounded = false;
    profile.roster.push(mon); profile.starterChosen = true; registerCaught(profile, id);
    return [event('text', `${D().species[id].name}加入了营地！`, {uid: mon.uid})];
  }
  function busyMon(profile, uid) {
    if (root.BaseManagement && typeof root.BaseManagement.isAssigned === 'function' && root.BaseManagement.isAssigned(profile, uid)) return true;
    return Object.values(profile.workers).some(value => value === uid || Array.isArray(value) && value.includes(uid)) ||
      profile.jobs.some(job => (job.uid === uid || job.monUid === uid) && !job.collected && job.status !== 'claimed' && job.status !== 'cancelled');
  }
  function makeLoot(expedition, type, depth) {
    const loot = {money: 0, materials: blankMaterials(), items: {}};
    const relicPool = Object.keys(RELICS);
    if (type === 'supply') {
      loot.items[pick(expedition, ['potion', 'ball', 'superpotion', 'ether'])] = depth < 15 ? 2 : 3;
      loot.materials.herb = 1; loot.money = 20 + depth * 2;
    } else if (type === 'research') {
      loot.money = 50 + depth * 3; loot.materials.scrap = 1; loot.materials.crystal = depth > 18 ? 2 : 1;
      if (random(expedition)() < .38) loot.relic = pick(expedition, relicPool);
      if (depth >= 16 && random(expedition)() < .32) { loot.treasure = pick(expedition, TREASURES); loot.money += 110 + depth * 5; }
    } else {
      loot.money = 45 + depth * 4 + Math.floor(random(expedition)() * 40);
      loot.materials.scrap = 1 + Math.floor(random(expedition)() * 2);
      if (depth > 20 && random(expedition)() < .5) loot.materials.crystal = 1;
      else loot.materials.herb = 1;
      if (depth >= 12 && random(expedition)() < .22) loot.relic = pick(expedition, relicPool);
      if (depth >= 14 && random(expedition)() < .25) { loot.treasure = pick(expedition, TREASURES); loot.money += 90 + depth * 4; }
    }
    return loot;
  }
  function makeField(expedition) {
    const {w, h} = MAP_SIZE, rng = random(expedition);
    const grid = Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => {
      if (!x || !y || x === w - 1 || y === h - 1) return '#';
      const roll = rng(); return roll < .07 ? '~' : roll < .17 ? '#' : '.';
    }));
    const exits = [
      {id: 'exit-base', type: 'exit', label: '南侧接应点', x: 12, y: 34, unlockDepth: 0},
      {id: 'exit-ridge', type: 'exit', label: '河岸接应点', x: 3, y: 18, unlockDepth: 14},
      {id: 'exit-deep', type: 'exit', label: '山顶接应点', x: 20, y: 3, unlockDepth: 28}
    ];
    const labels = {cache: '遗留物资箱', supply: '医疗补给点', research: '调查样本', nest: '宝可梦踪迹', elite: '火箭队巡逻区'};
    const templates = [
      ['cache', 12, 31], ['supply', 9, 29], ['nest', 18, 28], ['cache', 15, 26],
      ['research', 6, 24], ['nest', 18, 23], ['cache', 3, 20], ['supply', 17, 17],
      ['nest', 7, 15], ['elite', 19, 12], ['research', 4, 10], ['cache', 13, 8], ['nest', 16, 5]
    ];
    const points = exits.concat(templates.map(([type, x, y], i) => ({id: `poi-${i}`, type, label: labels[type],
      x: i === 0 ? x : clamp(x + Math.floor(rng() * 3) - 1, 2, w - 3), y, unlockDepth: 0})));
    for (const p of points) {
      p.searched = false; p.discovered = distance(p, expedition.position) <= 3;
      p.locked = p.type === 'exit' && p.unlockDepth > 0; p.encounterDone = false;
      p.description = p.type === 'exit' ? '到达接应点并保持撤离3秒，将带回全部战利品。' : p.type === 'nest' ? '靠近踪迹可以遭遇并捕捉野生宝可梦。' : p.type === 'elite' ? '火箭队守卫着这里，胜利会获得更多赏金。' : '搜索后获得未入库战利品，只有成功撤离才能保留。';
      p.loot = ['cache', 'supply', 'research'].includes(p.type) ? makeLoot(expedition, p.type, h - 2 - p.y) : null;
      for (let x = Math.min(p.x, 12); x <= Math.max(p.x, 12); x++) grid[p.y][x] = ',';
      for (let dy = -1; dy <= 1; dy++) if (p.y + dy > 0 && p.y + dy < h - 1) grid[p.y + dy][p.x] = ',';
    }
    for (let y = 1; y < h - 1; y++) for (let x = 11; x <= 13; x++) grid[y][x] = ',';
    expedition.map = {w, h, tiles: grid.map(row => row.join(''))}; expedition.points = points;
  }
  function createExpedition(profile, options = {}) {
    baseOnly(profile); assert(profile.starterChosen, '请先选择初始伙伴。');
    assert(typeof options.seed === 'string' && options.seed.length > 0 && options.seed.length <= 128, '请输入1到128个字符的探索种子。');
    const uids = options.partyUids || profile.roster.filter(m => m.hp > 0 && !busyMon(profile, m.uid)).slice(0, 3).map(m => m.uid);
    assert(Array.isArray(uids) && uids.length >= 1 && uids.length <= 3 && new Set(uids).size === uids.length, '每次可携带1到3只不同的伙伴。');
    const members = uids.map(uid => allMons(profile).find(m => m.uid === uid));
    assert(members.every(Boolean), '出战队伍含有未知伙伴。');
    assert(members.every(m => m.hp > 0 && !busyMon(profile, m.uid)), '倒下或正在营地工作的伙伴不能出战。');
    const chosen = options.bag === undefined ? {potion: Math.min(3, profile.bag.potion), ball: Math.min(5, profile.bag.ball), superpotion: Math.min(1, profile.bag.superpotion), revive: Math.min(1, profile.bag.revive)} : options.bag;
    assert(chosen && typeof chosen === 'object' && !Array.isArray(chosen), '携行物资无效。');
    let total = 0;
    for (const [id, count] of Object.entries(chosen)) { assert(own(C().ITEMS, id), '存在未知携行道具。'); integer(count, 0, 9999, '携行数量'); assert(profile.bag[id] >= count, '营地库存不足。'); total += count; }
    assert(total <= capacity(profile), `携行物资最多${capacity(profile)}件。`);
    const ownedRelics = Array.isArray(profile.relics) ? profile.relics : [];
    const chosenRelics = options.relics === undefined ? [] : options.relics;
    assert(Array.isArray(chosenRelics) && chosenRelics.length <= 2 && new Set(chosenRelics).size === chosenRelics.length, '每次最多佩戴2件不同的遗物护符。');
    assert(chosenRelics.every(id => own(RELICS, id) && ownedRelics.includes(id)), '所选遗物护符不在营地收藏中。');
    const expedition = {version: VERSION, id: `field-${profile.stats.deployments + 1}-${hash(options.seed).toString(36)}`, seed: options.seed,
      rngState: hash(options.seed), map: null, position: {x: 12, y: 33}, points: [], explored: [],
      party: members.map(clone), originUids: uids.slice(), bag: {...blankBag(), ...chosen}, relics: chosenRelics.slice(),
      pendingLoot: {money: 0, materials: blankMaterials(), items: {}, relics: []}, cargo: [], lootUnits: 0, cargoUsed: 0,
      capacity: capacity(profile), phase: 'field', threat: 0, steps: 0, maxDepth: 1,
      battle: null, pendingCapture: null, encounterDone: [], encounterCount: 0, lastEncounterStep: -10,
      encounterPointId: null, settled: false, result: null, stats: {battles: 0, captures: 0}};
    makeField(expedition); reveal(expedition);
    for (const [id, count] of Object.entries(chosen)) profile.bag[id] -= count;
    if (Array.isArray(profile.relics)) profile.relics = profile.relics.filter(id => !chosenRelics.includes(id));
    profile.activeExpeditionId = expedition.id; profile.deployedUids = uids.slice(); profile.activeOriginUids = uids.slice(); profile.stats.deployments++;
    return expedition;
  }
  function fieldOnly(profile, expedition, phases = ['field']) {
    assert(expedition && !expedition.settled && profile.activeExpeditionId === expedition.id, '当前没有可操作的野外行动。');
    assert(phases.includes(expedition.phase), '请先完成当前战斗或捕捉选择。');
  }
  function reveal(expedition) {
    const {w, h} = expedition.map, seen = new Set(expedition.explored), pos = expedition.position;
    for (let y = Math.max(0, pos.y - 3); y <= Math.min(h - 1, pos.y + 3); y++) {
      for (let x = Math.max(0, pos.x - 3); x <= Math.min(w - 1, pos.x + 3); x++) seen.add(y * w + x);
    }
    expedition.explored = Array.from(seen).sort((a, b) => a - b);
    expedition.maxDepth = Math.max(expedition.maxDepth, h - 2 - pos.y);
    for (const p of expedition.points) {
      if (distance(p, pos) <= 3) p.discovered = true;
      if (p.type === 'exit' && expedition.maxDepth >= p.unlockDepth) p.locked = false;
    }
  }
  function encounterSpecies(expedition, level, rare) {
    const depth = expedition.maxDepth, biome = depth < 12 ? 'forest' : depth < 24 ? 'coast' : 'summit';
    let pool = Object.values(D().species).filter(sp => !sp.legendary && sp.biomes.includes(biome) && (level >= 30 || sp.stage <= (level >= 16 ? 2 : 1)));
    if (depth < 10) pool = pool.filter(sp => sp.catchRate >= 90 && sp.base.reduce((a, b) => a + b, 0) <= 400);
    if (rare && depth >= 24 && random(expedition)() < .12) pool = Object.values(D().species).filter(sp => sp.legendary);
    if (!pool.length) pool = Object.values(D().species).filter(sp => sp.stage === 1 && !sp.legendary);
    return pick(expedition, pool).id;
  }
  function beginEncounter(profile, expedition, point) {
    const elite = point && point.type === 'elite';
    const highThreat = expedition.threat >= 70;
    const average = expedition.party.reduce((sum, m) => sum + m.level, 0) / expedition.party.length;
    const level = clamp(Math.floor(average - 2 + expedition.maxDepth / 5 + expedition.threat / 25 + (elite ? 3 : 0) + (highThreat ? 2 : 0)), 3, 100);
    expedition.encounterCount++; expedition.lastEncounterStep = expedition.steps;
    const ids = elite ? [23, 109] : [encounterSpecies(expedition, level, (point && point.type === 'nest') || highThreat)];
    const enemies = ids.map((id, i) => {
      const mon = C().createMon(id, Math.min(100, level + i), random(expedition));
      mon.uid = `${expedition.id}:enc-${expedition.encounterCount}-${i}:${mon.uid}`; registerSeen(profile, id); return mon;
    });
    expedition.encounterPointId = point ? point.id : null;
    expedition.battle = C().start(expedition.party, enemies, {kind: elite ? 'trainer' : 'wild', bag: expedition.bag, relics: (expedition.relics || []).slice(), trainer: elite ? '火箭队巡逻队' : null, catchable: !elite});
    expedition.phase = 'battle';
    return [event('battle', elite ? '火箭队拦住了去路！' : `${highThreat ? '【高危追击】' : ''}野生的${D().species[enemies[0].id].name}出现了！`, {kind: expedition.battle.kind, highThreat})];
  }
  function move(profile, expedition, dx, dy, options = {}) {
    fieldOnly(profile, expedition);
    assert(Number.isInteger(dx) && Number.isInteger(dy) && Math.abs(dx) + Math.abs(dy) === 1, '每次只能向相邻方向移动一格。');
    const next = {x: expedition.position.x + dx, y: expedition.position.y + dy}, map = expedition.map;
    assert(next.x >= 0 && next.y >= 0 && next.x < map.w && next.y < map.h && TILE_TYPES[map.tiles[next.y][next.x]].walkable, '这条路无法通行。');
    const from = {...expedition.position}; expedition.position = next; expedition.steps++; expedition.threat = Math.min(100, expedition.threat + 1); reveal(expedition);
    const events = [event('move', '', {from, to: {...next}})];
    const atExit = expedition.points.some(p => p.type === 'exit' && distance(p, next) === 0);
    if (!(options && options.noEncounter) && !atExit && expedition.maxDepth >= 5 && expedition.steps - expedition.lastEncounterStep >= 5 && random(expedition)() < .025 + expedition.threat * .0006) events.push(...beginEncounter(profile, expedition));
    return events;
  }
  function nearbyPoint(expedition, pointId) {
    const point = pointId === undefined ? expedition.points.filter(p => distance(p, expedition.position) <= 1).sort((a, b) => distance(a, expedition.position) - distance(b, expedition.position))[0] : expedition.points.find(p => p.id === pointId);
    assert(point && distance(point, expedition.position) <= 1, '请先走到目标旁边。'); return point;
  }
  function addLoot(expedition, loot) {
    expedition.pendingLoot.money += loot.money;
    for (const id of MATERIALS) expedition.pendingLoot.materials[id] += loot.materials[id] || 0;
    for (const [id, count] of Object.entries(loot.items)) expedition.pendingLoot.items[id] = (expedition.pendingLoot.items[id] || 0) + count;
    if (loot.relic && own(RELICS, loot.relic)) {
      if (!Array.isArray(expedition.pendingLoot.relics)) expedition.pendingLoot.relics = [];
      expedition.pendingLoot.relics.push(loot.relic);
    }
    expedition.lootUnits++; updateCargo(expedition);
  }
  function search(profile, expedition, pointId) {
    fieldOnly(profile, expedition); const point = nearbyPoint(expedition, pointId);
    assert(point.type !== 'exit', '接应点需要保持撤离3秒。'); assert(!point.searched, '这里已经搜索过了。');
    assert(!point.loot || cargoUsed(expedition) < expedition.capacity, '战利品空间已满，请先撤离入库。');
    point.searched = true; point.discovered = true; expedition.steps++; expedition.threat = Math.min(100, expedition.threat + 4);
    const events = [];
    if (point.loot) {
      addLoot(expedition, point.loot);
      const extras = [];
      if (point.loot.treasure) extras.push(`秘宝【${point.loot.treasure}】`);
      if (point.loot.relic && RELICS[point.loot.relic]) extras.push(`护符【${RELICS[point.loot.relic].name}】`);
      const text = extras.length ? `在${point.label}发现了${extras.join('与')}！撤离后入库。` : `搜到了${point.label}中的物资，撤离后才能入库。`;
      events.push(event('loot', text, {pointId: point.id, loot: clone(point.loot), cargoUsed: expedition.cargoUsed}));
    }
    if (point.type === 'nest' || point.type === 'elite') events.push(...beginEncounter(profile, expedition, point));
    else if (expedition.maxDepth >= 8 && random(expedition)() < .1 + expedition.threat * .001) events.push(...beginEncounter(profile, expedition, point));
    else point.encounterDone = true;
    return events;
  }
  function interact(profile, expedition, pointId) {
    fieldOnly(profile, expedition); const point = nearbyPoint(expedition, pointId);
    if (point.type !== 'exit') return search(profile, expedition, point.id);
    assert(!point.locked, '探索更深处后，这个接应点才会开放。');
    return [event('text', '走进接应点，保持撤离3秒。撤离过程中不会出现新的敌人。', {pointId: point.id})];
  }
  function settle(profile, expedition, success) {
    if (expedition.settled) return [];
    assert(profile.activeExpeditionId === expedition.id, '行动记录与营地不一致。');
    const all = allMons(profile);
    assert(expedition.originUids.length === expedition.party.length && expedition.party.every((m, i) => m.uid === expedition.originUids[i] && all.some(p => p.uid === m.uid)), '出战伙伴记录不一致。');
    const committed = expedition.party.map(mon => {
      const result = clone(mon); result.stages = {atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0};
      result.confusionTurns = 0; result.protected = false; result.flinched = false; result.protectStreak = 0;
      if (!success) { result.hp = Math.max(1, Math.floor(result.maxHp * .2)); result.status = null; result.sleepTurns = 0; result.toxic = false; result.toxicTurns = 0; result.wounded = true; }
      return result;
    });
    for (const mon of committed) {
      let list = profile.roster, index = list.findIndex(m => m.uid === mon.uid);
      if (index < 0) { list = profile.storage; index = list.findIndex(m => m.uid === mon.uid); }
      list[index] = mon; registerCaught(profile, mon.id);
    }
    for (const [id, count] of Object.entries(expedition.bag)) profile.bag[id] += count;
    const foundRelics = Array.isArray(expedition.pendingLoot.relics) ? expedition.pendingLoot.relics : [];
    const carriedRelics = Array.isArray(expedition.relics) ? expedition.relics : [];
    const result = {success, money: success ? expedition.pendingLoot.money : 0, materials: success ? clone(expedition.pendingLoot.materials) : blankMaterials(),
      items: success ? clone(expedition.pendingLoot.items) : {}, relics: success ? foundRelics.slice() : [], captures: success ? expedition.cargo.length : 0, steps: expedition.steps};
    if (success) {
      if (!Array.isArray(profile.relics)) profile.relics = [];
      for (const id of carriedRelics) if (!profile.relics.includes(id)) profile.relics.push(id);
      for (const id of foundRelics) {
        if (!profile.relics.includes(id)) profile.relics.push(id);
        else result.money += 250;
      }
      profile.money += result.money;
      for (const id of MATERIALS) profile.materials[id] += expedition.pendingLoot.materials[id];
      for (const [id, count] of Object.entries(expedition.pendingLoot.items)) profile.bag[id] += count;
      for (const caught of expedition.cargo) { const mon = clone(caught); C().heal(mon, 1); mon.wounded = false; profile.storage.push(mon); registerCaught(profile, mon.id); }
      profile.stats.extractions++; profile.stats.captures += expedition.cargo.length; profile.stats.lootValue += result.money;
    } else profile.stats.failures++;
    profile.stats.battles += expedition.stats.battles; profile.stats.steps += expedition.steps;
    if (!profile.story || typeof profile.story !== 'object') profile.story = {chapter: 0, claimed: [], seenEvents: [], maxDepthReached: 0, elitesDefeated: 0};
    profile.story.maxDepthReached = Math.max(profile.story.maxDepthReached || 0, expedition.maxDepth || 0);
    profile.activeExpeditionId = null; profile.deployedUids = []; profile.activeOriginUids = []; expedition.settled = true;
    expedition.phase = success ? 'extracted' : 'lost'; expedition.battle = null; expedition.pendingCapture = null; expedition.result = result;
    expedition.relics = [];
    expedition.pendingLoot = {money: 0, materials: blankMaterials(), items: {}, relics: []};
    expedition.cargo = []; expedition.lootUnits = 0; updateCargo(expedition);
    return [event(success ? 'extract' : 'return', success ? `撤离成功！${result.money}资金与${result.captures}只新伙伴已入库。` : '救援队带回了出战伙伴。未入库战利品全部遗失，伙伴以20%体力返回营地。', {result: clone(result)})];
  }
  function extract(profile, expedition, options = {}) {
    if (expedition && expedition.settled) return [];
    fieldOnly(profile, expedition);
    const point = expedition.points.find(p => p.type === 'exit' && !p.locked && distance(p, expedition.position) === 0);
    assert(point, '请先走到已开放的接应点。');
    assert(Number.isFinite(options.holdMs) && options.holdMs >= 3000, '需要保持撤离3秒。');
    return settle(profile, expedition, true);
  }
  function returnToBase(profile, expedition) {
    if (expedition && expedition.settled) return [];
    fieldOnly(profile, expedition, ['field', 'battle', 'capture']); return settle(profile, expedition, false);
  }
  function bankRealtimeCapture(profile, expedition, speciesId, level) {
    fieldOnly(profile, expedition);
    assert(own(D().species, speciesId), '未知宝可梦品种。');
    const lv = clamp(Math.round(Number(level) || 3), 1, 100);
    const mon = C().createMon(speciesId, lv, random(expedition));
    profile.stats.captures++;
    expedition.stats.captures++;
    mon.uid = `${expedition.id}:rt-${expedition.stats.captures}:${mon.uid}`;
    C().heal(mon, 1);
    mon.wounded = false;
    profile.storage.push(mon);
    const isNew = !profile.caught.includes(speciesId);
    registerCaught(profile, speciesId);
    return {mon: clone(mon), isNew};
  }
  function bankRealtimeReward(profile, expedition, reward = {}) {
    fieldOnly(profile, expedition);
    const events = [];
    if (Number.isInteger(reward.money) && reward.money > 0) {
      profile.money += reward.money;
      profile.stats.lootValue += reward.money;
      events.push(event('loot', `拾取 ¥${reward.money}`, {money: reward.money}));
    }
    if (reward.materials && typeof reward.materials === 'object') {
      for (const id of MATERIALS) {
        const amt = reward.materials[id];
        if (Number.isInteger(amt) && amt > 0) profile.materials[id] += amt;
      }
    }
    if (Number.isInteger(reward.kills) && reward.kills > 0) {
      profile.stats.battles += reward.kills;
      expedition.stats.battles += reward.kills;
    }
    if (reward.eliteKill) {
      if (!profile.story || typeof profile.story !== 'object') profile.story = {chapter: 0, claimed: [], seenEvents: [], maxDepthReached: 0, elitesDefeated: 0};
      profile.story.elitesDefeated = (profile.story.elitesDefeated || 0) + 1;
    }
    if (Number.isInteger(reward.levelUps) && reward.levelUps > 0) {
      const bonus = (expedition.relics || []).includes('lucky-egg') ? 1 : 0;
      const gain = reward.levelUps + bonus;
      for (const mon of expedition.party) {
        const upEvents = C().levelUp(mon, gain, random(expedition));
        registerCaught(profile, mon.id);
        events.push(...upEvents);
      }
    }
    return events;
  }
  function safeReturnToBase(profile, expedition, voluntary = true) {
    if (expedition && expedition.settled) return [];
    fieldOnly(profile, expedition, ['field', 'battle', 'capture']);
    assert(profile.activeExpeditionId === expedition.id, '行动记录与营地不一致。');
    const all = allMons(profile);
    assert(expedition.originUids.length === expedition.party.length && expedition.party.every((m, i) => m.uid === expedition.originUids[i] && all.some(p => p.uid === m.uid)), '出战伙伴记录不一致。');
    const committed = expedition.party.map(mon => {
      const result = clone(mon);
      C().heal(result, 1);
      result.wounded = false;
      return result;
    });
    for (const mon of committed) {
      let list = profile.roster, index = list.findIndex(m => m.uid === mon.uid);
      if (index < 0) { list = profile.storage; index = list.findIndex(m => m.uid === mon.uid); }
      list[index] = mon;
      registerCaught(profile, mon.id);
    }
    for (const [id, count] of Object.entries(expedition.bag)) profile.bag[id] += count;
    const foundRelics = Array.isArray(expedition.pendingLoot.relics) ? expedition.pendingLoot.relics : [];
    const carriedRelics = Array.isArray(expedition.relics) ? expedition.relics : [];
    if (!Array.isArray(profile.relics)) profile.relics = [];
    for (const id of carriedRelics) if (!profile.relics.includes(id)) profile.relics.push(id);
    let extraMoney = 0;
    for (const id of foundRelics) {
      if (!profile.relics.includes(id)) profile.relics.push(id);
      else extraMoney += 250;
    }
    const gainedMoney = expedition.pendingLoot.money + extraMoney;
    profile.money += gainedMoney;
    for (const id of MATERIALS) profile.materials[id] += expedition.pendingLoot.materials[id];
    for (const [id, count] of Object.entries(expedition.pendingLoot.items)) profile.bag[id] += count;
    for (const caught of expedition.cargo) { const mon = clone(caught); C().heal(mon, 1); mon.wounded = false; profile.storage.push(mon); registerCaught(profile, mon.id); }
    if (voluntary) profile.stats.extractions++;
    profile.stats.captures += expedition.cargo.length;
    profile.stats.lootValue += gainedMoney;
    profile.stats.steps += expedition.steps;
    if (!profile.story || typeof profile.story !== 'object') profile.story = {chapter: 0, claimed: [], seenEvents: [], maxDepthReached: 0, elitesDefeated: 0};
    profile.story.maxDepthReached = Math.max(profile.story.maxDepthReached || 0, expedition.maxDepth || 0);
    const result = {success: voluntary, money: gainedMoney, materials: clone(expedition.pendingLoot.materials), items: clone(expedition.pendingLoot.items), relics: foundRelics.slice(), captures: expedition.stats.captures, steps: expedition.steps};
    profile.activeExpeditionId = null; profile.deployedUids = []; profile.activeOriginUids = [];
    expedition.settled = true; expedition.phase = voluntary ? 'extracted' : 'lost';
    expedition.battle = null; expedition.pendingCapture = null; expedition.result = result;
    expedition.relics = []; expedition.pendingLoot = {money: 0, materials: blankMaterials(), items: {}, relics: []};
    expedition.cargo = []; expedition.lootUnits = 0; updateCargo(expedition);
    return [event(voluntary ? 'extract' : 'return', voluntary ? '已安全返回营地，所有战利品与新伙伴已入库！' : '伙伴们体力耗尽，已护送回营地休整（宠物与收获全部保留）。', {result: clone(result)})];
  }
  function combatAction(profile, expedition, command) {
    fieldOnly(profile, expedition, ['battle']); assert(expedition.battle, '战斗记录缺失。');
    const battle = expedition.battle, events = C().act(battle, command, random(expedition));
    if (!['won', 'lost', 'caught', 'escaped'].includes(battle.phase)) return events;
    assert(!battle.extractionSettled, '这场遭遇已经结算。'); battle.extractionSettled = true;
    const point = expedition.points.find(p => p.id === expedition.encounterPointId);
    if (point) point.encounterDone = true;
    expedition.encounterDone.push(`enc-${expedition.encounterCount}`);
    expedition.encounterPointId = null;
    if (battle.phase === 'lost') { events.push(...settle(profile, expedition, false)); return events; }
    expedition.phase = 'field'; expedition.battle = null;
    if (battle.phase === 'escaped') { events.push(event('text', '暂时摆脱了追击，携带的战利品仍未入库。')); return events; }
    expedition.stats.battles++;
    const bounty = 20 + battle.enemies.reduce((sum, m) => sum + m.level * 4, 0);
    expedition.pendingLoot.money += bounty;
    events.push(event('loot', `获得${bounty}未入库赏金。`, {money: bounty}));
    if (point && point.type === 'elite') {
      if (!profile.story || typeof profile.story !== 'object') profile.story = {chapter: 0, claimed: [], seenEvents: [], maxDepthReached: 0, elitesDefeated: 0};
      profile.story.elitesDefeated = (profile.story.elitesDefeated || 0) + 1;
      const owned = new Set([...(profile.relics || []), ...(expedition.relics || []), ...(expedition.pendingLoot.relics || [])]);
      const missing = Object.keys(RELICS).filter(id => !owned.has(id));
      if (missing.length) {
        const drop = pick(expedition, missing);
        if (!Array.isArray(expedition.pendingLoot.relics)) expedition.pendingLoot.relics = [];
        expedition.pendingLoot.relics.push(drop);
        events.push(event('loot', `缴获了火箭队护符【${RELICS[drop].name}】！`, {relic: drop}));
      } else {
        expedition.pendingLoot.money += 260;
        events.push(event('loot', '缴获火箭队战利品，额外获得 ¥260！', {money: 260}));
      }
    }
    const levelGain = (expedition.relics || []).includes('lucky-egg') ? 2 : 1;
    for (const mon of expedition.party) events.push(...C().levelUp(mon, levelGain, random(expedition)));
    if (battle.phase === 'caught') {
      expedition.pendingCapture = clone(battle.caught); expedition.phase = 'capture';
      events.push(event('text', '新伙伴尚未送回营地。保留需占用3格战利品空间，成功撤离后才会永久加入。'));
    }
    return events;
  }
  function resolveCapture(profile, expedition, options = {}) {
    fieldOnly(profile, expedition, ['capture']); assert(expedition.pendingCapture, '没有待处理的新伙伴。');
    assert(options.choice === 'keep' || options.choice === 'release', '请选择保留或放归。');
    const mon = expedition.pendingCapture;
    if (options.choice === 'keep') {
      assert(cargoUsed(expedition) + 3 <= expedition.capacity, '需要3格空间才能携带新伙伴。');
      const used = new Set(allMons(profile).concat(expedition.cargo).map(m => m.uid));
      assert(!used.has(mon.uid), '新伙伴的身份记录重复。');
      expedition.cargo.push(mon); expedition.stats.captures++; updateCargo(expedition);
    }
    expedition.pendingCapture = null; expedition.phase = 'field';
    return [event('text', options.choice === 'keep' ? `${D().species[mon.id].name}已进入救援箱，请带它安全撤离。` : `${D().species[mon.id].name}回到了野外。`)];
  }
  function applyItem(bag, party, id, target) {
    assert(own(C().ITEMS, id) && Number.isInteger(target) && party[target] && bag[id] > 0, '道具或目标无效。');
    const item = C().ITEMS[id], mon = party[target];
    if (item.kind === 'heal') { assert(mon.hp > 0 && mon.hp < mon.maxHp, '这只伙伴现在不需要伤药。'); mon.hp = Math.min(mon.maxHp, mon.hp + item.amount); }
    else if (item.kind === 'revive') { assert(mon.hp === 0, '这只伙伴没有倒下。'); mon.hp = Math.max(1, Math.floor(mon.maxHp / 2)); mon.status = null; mon.sleepTurns = 0; mon.confusionTurns = 0; mon.toxic = false; mon.toxicTurns = 0; }
    else if (item.kind === 'cure') { assert(mon.hp > 0 && (mon.status || mon.confusionTurns), '没有需要治疗的异常状态。'); mon.status = null; mon.sleepTurns = 0; mon.confusionTurns = 0; mon.toxic = false; mon.toxicTurns = 0; }
    else if (item.kind === 'pp') { assert(mon.hp > 0 && mon.moves.some(s => s.pp < s.maxPp), '招式PP已经充足。'); mon.moves.forEach(s => { s.pp = Math.min(s.maxPp, s.pp + item.amount); }); }
    else throw new Error('精灵球只能在战斗中使用。');
    bag[id]--; return [event('heal', `对${D().species[mon.id].name}使用了${item.name}。`, {uid: mon.uid, side: 'player'})];
  }
  function useItem(profile, expedition, id, target) {
    if (expedition && !expedition.settled) { fieldOnly(profile, expedition); return applyItem(expedition.bag, expedition.party, id, target); }
    baseOnly(profile); return applyItem(profile.bag, allMons(profile), id, target);
  }
  function healAtBase(profile, uid) {
    baseOnly(profile);
    const selected = uid === undefined ? allMons(profile) : allMons(profile).filter(m => m.uid === uid);
    assert(selected.length, '找不到需要治疗的伙伴。');
    const needy = selected.filter(m => m.hp < m.maxHp || m.status || m.wounded || m.moves.some(s => s.pp < s.maxPp));
    assert(needy.length, '伙伴们已经恢复了。');
    const discount = 1 - effectiveUpgrade(profile, 'infirmary') * .2;
    const cost = needy.reduce((sum, m) => sum + Math.max(10, Math.ceil((m.maxHp - m.hp + (m.status ? 15 : 0) + m.moves.reduce((n, s) => n + s.maxPp - s.pp, 0) * .3) * discount)), 0);
    assert(profile.money >= cost, `治疗需要${cost}资金。`);
    profile.money -= cost; needy.forEach(m => { C().heal(m, 1); m.wounded = false; });
    return [event('heal', `花费${cost}资金，伙伴们已恢复全部体力、PP与状态。`, {cost, uids: needy.map(m => m.uid)})];
  }
  function buyItem(profile, id, quantity = 1) {
    baseOnly(profile); assert(own(C().ITEMS, id), '没有这种道具。'); integer(quantity, 1, 99, '购买数量');
    const cost = C().ITEMS[id].price * quantity; assert(profile.money >= cost, '资金不足。');
    profile.money -= cost; profile.bag[id] += quantity;
    return [event('text', `购入${C().ITEMS[id].name}×${quantity}。`, {cost})];
  }
  function upgradeBase(profile, id) {
    baseOnly(profile); assert(own(UPGRADES, id), '未知营地升级。');
    const upgrade = UPGRADES[id], level = effectiveUpgrade(profile, id); assert(level < upgrade.maxLevel, '这项设备已经满级。');
    const multiplier = level + 1, cost = upgrade.cost.money * multiplier;
    assert(profile.money >= cost && Object.entries(upgrade.cost.materials).every(([key, amount]) => profile.materials[key] >= amount * multiplier), '资金或材料不足。');
    profile.money -= cost;
    for (const [key, amount] of Object.entries(upgrade.cost.materials)) profile.materials[key] -= amount * multiplier;
    profile.upgrades[id] = level + 1;
    profile.buildings[id === 'cargo' ? 'storage' : 'clinic'] = level + 2;
    return [event('text', `${upgrade.name}已升级至${profile.upgrades[id]}级。`)];
  }

  function checkBag(bag, complete) {
    assert(bag && typeof bag === 'object' && !Array.isArray(bag), '背包记录无效。');
    for (const [id, count] of Object.entries(bag)) { assert(own(C().ITEMS, id), '背包包含未知道具。'); integer(count, 0, 1000000, '道具数量'); }
    if (complete) for (const id of Object.keys(C().ITEMS)) assert(own(bag, id), '背包记录不完整。');
  }
  function checkMaterials(materials) { assert(materials && typeof materials === 'object', '材料记录缺失。'); for (const id of MATERIALS) integer(materials[id], 0, 1000000, '材料数量'); }
  function checkMon(mon) {
    assert(mon && typeof mon.uid === 'string' && mon.uid.length > 0 && mon.uid.length < 400 && own(D().species, mon.id), '伙伴身份无效。');
    integer(mon.level, 1, 100, '伙伴等级'); integer(mon.maxHp, 1, 9999, '体力上限'); integer(mon.hp, 0, mon.maxHp, '伙伴体力');
    assert(Array.isArray(mon.ivs) && mon.ivs.length === 6, '个体值缺失。'); mon.ivs.forEach(v => integer(v, 0, 31, '个体值'));
    assert(C().stats(mon).maxHp === mon.maxHp, '伙伴体力数据不一致。'); integer(mon.exp, 0, 100000000, '经验');
    assert(Array.isArray(mon.moves) && mon.moves.length >= 1 && mon.moves.length <= 4 && new Set(mon.moves.map(s => s.id)).size === mon.moves.length, '伙伴招式无效。');
    for (const slot of mon.moves) { assert(own(C().MOVES, slot.id) && slot.maxPp === C().MOVES[slot.id].pp, '招式数据不一致。'); integer(slot.pp, 0, slot.maxPp, 'PP'); }
    assert(mon.status === null || ['poison', 'burn', 'paralysis', 'sleep', 'freeze'].includes(mon.status), '异常状态无效。');
    for (const key of ['sleepTurns', 'confusionTurns', 'toxicTurns', 'protectStreak']) integer(mon[key] === undefined ? 0 : mon[key], 0, 10000, key);
    assert(mon.stages && typeof mon.stages === 'object', '能力变化缺失。'); for (const key of ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva']) integer(mon.stages[key], -6, 6, '能力变化');
  }
  function uniqueMons(list, label) {
    assert(Array.isArray(list) && list.length <= 2000, `${label}无效。`); list.forEach(checkMon);
    assert(new Set(list.map(m => m.uid)).size === list.length, `${label}存在重复伙伴身份。`);
  }
  function checkProfile(profile) {
    assert(profile && profile.version === VERSION && typeof profile.starterChosen === 'boolean', '营地版本不支持。');
    integer(profile.money, 0, 100000000, '营地资金'); uniqueMons(profile.roster, '队伍'); uniqueMons(profile.storage, '仓库'); uniqueMons(allMons(profile), '营地伙伴');
    assert(profile.starterChosen ? allMons(profile).length > 0 : allMons(profile).length === 0, '初始伙伴记录不一致。');
    checkBag(profile.bag, true); checkMaterials(profile.materials);
    for (const key of ['seen', 'caught']) { assert(Array.isArray(profile[key]) && new Set(profile[key]).size === profile[key].length && profile[key].every(id => own(D().species, id)), '图鉴记录无效。'); }
    if (profile.relics !== undefined) assert(Array.isArray(profile.relics) && new Set(profile.relics).size === profile.relics.length && profile.relics.every(id => own(RELICS, id)), '营地护符记录无效。');
    assert(profile.caught.every(id => profile.seen.includes(id)), '捕捉图鉴与目击记录不一致。');
    assert(profile.upgrades && profile.buildings, '营地设施记录缺失。');
    for (const id of Object.keys(UPGRADES)) integer(profile.upgrades[id], 0, 2, '设备等级');
    for (const id of BUILDINGS) integer(profile.buildings[id], 0, 3, '建筑等级');
    assert(profile.stats && Object.keys(createProfile().stats).every(key => Number.isInteger(profile.stats[key]) && profile.stats[key] >= 0), '营地统计无效。');
    const uids = new Set(allMons(profile).map(m => m.uid));
    assert(profile.activeExpeditionId === null || typeof profile.activeExpeditionId === 'string', '行动标识无效。');
    assert(Array.isArray(profile.deployedUids) && profile.deployedUids.length <= 3 && new Set(profile.deployedUids).size === profile.deployedUids.length && profile.deployedUids.every(uid => uids.has(uid)), '出战名单无效。');
    assert(Array.isArray(profile.activeOriginUids) && JSON.stringify(profile.activeOriginUids) === JSON.stringify(profile.deployedUids), '出战原始名单无效。');
    assert(profile.workers && typeof profile.workers === 'object' && !Array.isArray(profile.workers), '工作分配无效。');
    const assigned = [];
    for (const [id, value] of Object.entries(profile.workers)) {
      const list = value === null ? [] : typeof value === 'string' ? [value] : value;
      assert(BUILDINGS.includes(id) && Array.isArray(list) && list.every(uid => uids.has(uid)), '建筑工作人员无效。'); assigned.push(...list);
    }
    assert(new Set(assigned).size === assigned.length && assigned.every(uid => !profile.deployedUids.includes(uid)), '伙伴不能同时出战或重复工作。');
    assert(Array.isArray(profile.jobs) && profile.jobs.length <= 200 && new Set(profile.jobs.map(j => j.id)).size === profile.jobs.length, '生产任务无效。');
    for (const job of profile.jobs) {
      assert(job && typeof job.id === 'string' && ['craft', 'train'].includes(job.type) && BUILDINGS.includes(job.buildingId), '任务标识无效。');
      integer(job.startedAt, 0, Number.MAX_SAFE_INTEGER, '任务开始时间'); integer(job.readyAt, job.startedAt, Number.MAX_SAFE_INTEGER, '任务完成时间');
      assert(job.paid === true && typeof job.collected === 'boolean', '任务结算状态无效。');
      if (job.uid) assert(uids.has(job.uid) && (job.collected || !profile.deployedUids.includes(job.uid)), '任务伙伴不存在或正在出战。');
      if (job.item) { assert(own(C().ITEMS, job.item), '制作道具无效。'); integer(job.quantity, 1, 10000, '制作数量'); }
      if (job.levels !== undefined) integer(job.levels, 1, 100, '训练等级');
    }
    assert(profile.production && typeof profile.production === 'object' && !Array.isArray(profile.production), '生产时间记录缺失。');
    for (const value of Object.values(profile.production)) integer(value, 0, Number.MAX_SAFE_INTEGER, '生产时间');
    integer(profile.managementJobCounter, 0, 100000000, '生产任务编号');
    for (const record of [profile.productionAccrued, profile.productionRates]) assert(record && typeof record === 'object' && !Array.isArray(record) && Object.values(record).every(value => Number.isFinite(value) && value >= 0), '生产速率或累积量无效。');
    assert(profile.campPosition && Number.isInteger(profile.campPosition.x) && Number.isInteger(profile.campPosition.y), '营地位置无效。');
    if (profile.story !== undefined) {
      const st = profile.story;
      assert(st && typeof st === 'object' && !Array.isArray(st), '剧情进度无效。');
      integer(st.chapter, 0, 100, '剧情章节');
      integer(st.maxDepthReached, 0, 1000, '最大探索深度');
      integer(st.elitesDefeated, 0, 100000, '击败精英次数');
      assert(Array.isArray(st.claimed) && st.claimed.length <= 200 && new Set(st.claimed).size === st.claimed.length && st.claimed.every(x => typeof x === 'string'), '已领取章节记录无效。');
      assert(Array.isArray(st.seenEvents) && st.seenEvents.length <= 200 && new Set(st.seenEvents).size === st.seenEvents.length && st.seenEvents.every(x => typeof x === 'string'), '已查看剧情记录无效。');
    }
  }
  function checkExpedition(profile, expedition) {
    if (expedition === null) { assert(profile.activeExpeditionId === null && profile.deployedUids.length === 0, '正在出战的记录缺失。'); return; }
    assert(expedition && expedition.version === VERSION && PHASES.includes(expedition.phase), '野外行动版本或阶段无效。');
    assert(typeof expedition.id === 'string' && typeof expedition.seed === 'string' && expedition.seed.length >= 1 && expedition.seed.length <= 128, '野外行动标识无效。');
    integer(expedition.rngState, 0, 4294967295, '随机状态'); integer(expedition.threat, 0, 100, '威胁'); integer(expedition.steps, 0, 1000000, '步数'); integer(expedition.maxDepth, 0, MAP_SIZE.h - 2, '探索深度');
    assert(typeof expedition.settled === 'boolean' && expedition.settled === ['extracted', 'lost'].includes(expedition.phase), '行动结算阶段不一致。');
    assert(expedition.settled ? profile.activeExpeditionId === null : profile.activeExpeditionId === expedition.id, '营地与野外行动未关联。');
    uniqueMons(expedition.party, '出战伙伴'); assert(expedition.party.length >= 1 && expedition.party.length <= 3, '出战队伍数量无效。');
    const known = new Set(allMons(profile).map(m => m.uid));
    assert(Array.isArray(expedition.originUids) && expedition.originUids.length === expedition.party.length && expedition.party.every((m, i) => m.uid === expedition.originUids[i] && known.has(m.uid)), '原始出战伙伴身份丢失。');
    if (!expedition.settled) assert(expedition.originUids.every((uid, i) => profile.deployedUids[i] === uid) && profile.deployedUids.length === expedition.originUids.length, '出战名单不一致。');
    checkBag(expedition.bag, true); uniqueMons(expedition.cargo, '救援箱');
    if (expedition.relics !== undefined) {
      assert(Array.isArray(expedition.relics) && expedition.relics.length <= 2 && new Set(expedition.relics).size === expedition.relics.length && expedition.relics.every(id => own(RELICS, id)), '随身护符记录无效。');
      if (!expedition.settled && Array.isArray(profile.relics)) assert(expedition.relics.every(id => !profile.relics.includes(id)), '随身护符状态重复。');
    }
    if (!expedition.settled) assert(expedition.cargo.every(m => !known.has(m.uid)), '未入库伙伴已存在于营地。');
    integer(expedition.capacity, 12, 20, '背包容量'); integer(expedition.lootUnits, 0, expedition.capacity, '战利品包数');
    assert(expedition.cargoUsed === cargoUsed(expedition) && expedition.cargoUsed <= expedition.capacity, '战利品容量不一致。');
    assert(expedition.pendingLoot && typeof expedition.pendingLoot === 'object', '待入库物资缺失。'); integer(expedition.pendingLoot.money, 0, 100000000, '未入库资金'); checkMaterials(expedition.pendingLoot.materials); checkBag(expedition.pendingLoot.items, false);
    if (expedition.pendingLoot.relics !== undefined) assert(Array.isArray(expedition.pendingLoot.relics) && expedition.pendingLoot.relics.every(id => own(RELICS, id)), '未入库护符无效。');
    const map = expedition.map; assert(map && map.w === MAP_SIZE.w && map.h === MAP_SIZE.h && Array.isArray(map.tiles) && map.tiles.length === map.h, '野外地图尺寸无效。');
    assert(map.tiles.every(row => typeof row === 'string' && row.length === map.w && Array.from(row).every(c => own(TILE_TYPES, c))), '野外地图地形无效。');
    const pos = expedition.position; assert(pos, '玩家位置缺失。'); integer(pos.x, 0, map.w - 1, '横坐标'); integer(pos.y, 0, map.h - 1, '纵坐标'); assert(TILE_TYPES[map.tiles[pos.y][pos.x]].walkable, '玩家处于不可行走区域。');
    assert(Array.isArray(expedition.points) && expedition.points.length >= 3 && expedition.points.length <= 100 && new Set(expedition.points.map(p => p.id)).size === expedition.points.length, '探索地点无效。');
    for (const point of expedition.points) {
      assert(typeof point.id === 'string' && POINT_TYPES.includes(point.type), '探索地点类型无效。'); integer(point.x, 0, map.w - 1, '地点横坐标'); integer(point.y, 0, map.h - 1, '地点纵坐标');
      assert(TILE_TYPES[map.tiles[point.y][point.x]].walkable && typeof point.searched === 'boolean' && typeof point.locked === 'boolean' && typeof point.discovered === 'boolean' && typeof point.encounterDone === 'boolean', '探索地点状态无效。');
      integer(point.unlockDepth, 0, map.h, '解锁深度');
      if (point.loot) {
        integer(point.loot.money, 0, 1000000, '地点资金'); checkMaterials(point.loot.materials); checkBag(point.loot.items, false);
        if (point.loot.relic !== undefined) assert(own(RELICS, point.loot.relic), '地点护符无效。');
        if (point.loot.treasure !== undefined) assert(typeof point.loot.treasure === 'string', '地点秘宝无效。');
      }
    }
    assert(expedition.points.filter(p => p.type === 'exit').length === 3, '接应点记录缺失。');
    assert(Array.isArray(expedition.explored) && new Set(expedition.explored).size === expedition.explored.length, '探索记录无效。'); expedition.explored.forEach(n => integer(n, 0, map.w * map.h - 1, '已探索地块'));
    integer(expedition.encounterCount, 0, 1000000, '遭遇次数'); integer(expedition.lastEncounterStep, -10, expedition.steps, '遭遇步数');
    assert(Array.isArray(expedition.encounterDone) && new Set(expedition.encounterDone).size === expedition.encounterDone.length, '遭遇结算记录无效。');
    assert(expedition.stats && Number.isInteger(expedition.stats.battles) && expedition.stats.battles >= 0 && Number.isInteger(expedition.stats.captures) && expedition.stats.captures >= 0, '行动统计无效。');
    if (expedition.phase === 'capture') { checkMon(expedition.pendingCapture); assert(!known.has(expedition.pendingCapture.uid) && !expedition.cargo.some(m => m.uid === expedition.pendingCapture.uid), '待捕捉伙伴身份重复。'); }
    else assert(expedition.pendingCapture === null, '捕捉阶段记录不一致。');
    if (expedition.phase === 'battle') {
      const b = expedition.battle;
      assert(b && ['command', 'switch'].includes(b.phase) && ['wild', 'trainer'].includes(b.kind) && !b.extractionSettled, '战斗阶段无效。');
      uniqueMons(b.enemies, '敌方伙伴'); assert(b.enemies.length >= 1 && b.enemies.length <= 6, '敌方队伍数量无效。');
      integer(b.pi, 0, expedition.party.length - 1, '上场伙伴'); integer(b.ei, 0, b.enemies.length - 1, '上场对手'); integer(b.turn, 0, 100000, '战斗回合');
      assert(Array.isArray(b.log) && b.log.length <= 10000, '战报无效。');
      b.player = expedition.party; b.bag = expedition.bag; b.relics = Array.isArray(expedition.relics) ? expedition.relics.slice() : [];
      assert(b.phase === 'switch' ? b.player[b.pi].hp === 0 && b.player.some(m => m.hp > 0) : b.player[b.pi].hp > 0, '战斗换人阶段与体力不一致。');
      assert(b.enemies[b.ei].hp > 0, '当前对手已经倒下。');
    } else assert(expedition.battle === null, '非战斗阶段含有战斗记录。');
  }
  function validateSave(bundle) {
    assert(bundle && typeof bundle === 'object' && !Array.isArray(bundle), '存档格式无效。');
    checkProfile(bundle.profile); checkExpedition(bundle.profile, bundle.expedition === undefined ? null : bundle.expedition);
    return bundle;
  }
  function serialize(bundle) { const snapshot = clone(bundle); validateSave(snapshot); return JSON.stringify(snapshot); }
  function deserialize(text) {
    assert(typeof text === 'string' && text.length < 4000000, '存档过大或格式无效。');
    const bundle = JSON.parse(text, (key, value) => { assert(!['__proto__', 'prototype', 'constructor'].includes(key), '存档含有非法字段。'); return value; });
    return validateSave(bundle);
  }
  const api = Object.freeze({createProfile, chooseStarter, createExpedition, deploy: createExpedition, move, interact, search, extract,
    combatAction, resolveCapture, returnToBase, bankRealtimeCapture, bankRealtimeReward, safeReturnToBase,
    useItem, healAtBase, buyItem, upgradeBase, validateSave, serialize, deserialize,
    random, capacity, cargoUsed, MAP_SIZE, TILE_TYPES, UPGRADES, STARTERS, CARRY_CAPACITY, RELICS});
  root.PokemonExtraction = api; root.Extraction = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
