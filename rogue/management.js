/* Persistent base management. Time is supplied by callers; previews never mutate saves. */
(function (root) {
  'use strict';

  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) {
    Object.values(value).forEach(child => { if (child && typeof child === 'object') freeze(child); });
    return Object.freeze(value);
  }
  const BUILDINGS = freeze({
    clinic: {id: 'clinic', name: '宝可梦诊所', description: '恢复体力、异常状态和招式PP。每升一级，治疗费用降低20%。', maxLevel: 3,
      costs: {1: {money: 200, scrap: 4, crystal: 1}, 2: {money: 350, scrap: 6, crystal: 2}, 3: {money: 600, scrap: 10, crystal: 3}}},
    storage: {id: 'storage', name: '物资仓库', description: '妥善保存伙伴与物资；每升一级，远征携带容量增加4格。', maxLevel: 3,
      costs: {1: {money: 200, scrap: 4, crystal: 1}, 2: {money: 300, scrap: 6, crystal: 1}, 3: {money: 550, scrap: 10, crystal: 3}}},
    garden: {id: 'garden', name: '树果药圃', description: '每级每30秒生长1份药草；草属性伙伴驻守可提速50%，离线产量有上限。', maxLevel: 3,
      costs: {1: {money: 200, scrap: 4, crystal: 1}, 2: {money: 250, scrap: 4, crystal: 1}, 3: {money: 450, scrap: 8, crystal: 2}}},
    workshop: {id: 'workshop', name: '补给工坊', description: '用探索材料制作伤药和精灵球；每级可同时进行1项制作。', maxLevel: 3,
      costs: {1: {money: 200, scrap: 4, crystal: 1}, 2: {money: 350, scrap: 6, crystal: 2}, 3: {money: 600, scrap: 10, crystal: 3}}},
    training: {id: 'training', name: '伙伴训练场', description: '100金币与2份药草，训练60秒提升1级；3级训练场一次提升2级，可触发进化。', maxLevel: 3,
      costs: {1: {money: 200, scrap: 4, crystal: 1}, 2: {money: 350, scrap: 6, crystal: 2}, 3: {money: 600, scrap: 10, crystal: 3}}}
  });
  const RECIPES = freeze({
    potion: {id: 'potion', name: '伤药', item: 'potion', quantity: 1, level: 1, durationMs: 30000, cost: {herb: 2, scrap: 1}},
    ball: {id: 'ball', name: '精灵球', item: 'ball', quantity: 1, level: 1, durationMs: 30000, cost: {scrap: 2}},
    superpotion: {id: 'superpotion', name: '好伤药', item: 'superpotion', quantity: 1, level: 1, durationMs: 60000, cost: {herb: 4, crystal: 1}},
    greatball: {id: 'greatball', name: '超级球', item: 'greatball', quantity: 1, level: 1, durationMs: 60000, cost: {scrap: 3, crystal: 1}}
  });
  const INITIAL_LEVELS = {clinic: 1, storage: 1, garden: 1, workshop: 0, training: 0};
  const INITIAL_MATERIALS = {scrap: 8, crystal: 2, herb: 6};
  const BAG_ITEMS = ['potion', 'superpotion', 'revive', 'fullheal', 'ether', 'ball', 'greatball', 'ultraball'];
  const TRAINING_COST = freeze({money: 100, herb: 2});
  const jobKind = job => job.kind || job.type;
  const jobUid = job => job.monUid || job.uid;
  const openJob = job => !job.collected;
  const combat = () => {
    assert(root.RogueCombat, '请先载入宝可梦战斗规则。');
    return root.RogueCombat;
  };
  function integer(value, label) {
    assert(Number.isSafeInteger(value) && value >= 0, `${label}必须是非负整数。`);
    return value;
  }
  function time(now) { return integer(now, '时间'); }
  function record(value, label) {
    if (value === undefined) return {};
    assert(value && typeof value === 'object' && !Array.isArray(value), `${label}数据无效。`);
    return {...value};
  }
  function array(value, label) {
    if (value === undefined) return [];
    assert(Array.isArray(value), `${label}数据无效。`);
    return value;
  }
  function allMons(profile) { return (profile.roster || []).concat(profile.storage || []); }
  function findMon(profile, uid) {
    assert(typeof uid === 'string' && uid.length > 0, '请选择一只伙伴。');
    const matches = allMons(profile).filter(mon => mon && mon.uid === uid);
    assert(matches.length > 0, '这只伙伴不在基地中。');
    assert(matches.every(mon => mon === matches[0]), '伙伴编号重复，请先修复存档。');
    return matches[0];
  }
  function deployed(profile, uid) {
    return Array.isArray(profile.activeOriginUids) && profile.activeOriginUids.includes(uid);
  }
  function workerAssigned(profile, uid) {
    return Object.values(profile.workers || {}).some(worker => worker === uid);
  }
  function isAssigned(profile, uid) {
    if (!profile || typeof uid !== 'string' || !uid) return false;
    return workerAssigned(profile, uid) || (profile.jobs || []).some(job => openJob(job) && jobKind(job) === 'train' && jobUid(job) === uid);
  }
  function grassPartner(profile) {
    const uid = profile.workers.garden;
    if (!uid) return false;
    const mon = allMons(profile).find(candidate => candidate && candidate.uid === uid);
    const species = mon && root.ROGUE_DATA && root.ROGUE_DATA.species && root.ROGUE_DATA.species[mon.id];
    return !!(species && species.types.some(type => String(type).toLowerCase() === 'grass'));
  }
  function gardenRate(profile) { return profile.buildings.garden * 2 * (grassPartner(profile) ? 1.5 : 1); }

  // Normalize into a detached draft, so even invalid actions on old saves are atomic.
  function stateFor(profile, now) {
    assert(profile && typeof profile === 'object' && !Array.isArray(profile), '基地存档不存在。');
    time(now);
    const state = {
      version: profile.version === undefined ? 1 : profile.version,
      money: integer(profile.money === undefined ? 1000 : profile.money, '金币'),
      roster: array(profile.roster, '伙伴队伍'), storage: array(profile.storage, '伙伴仓库'),
      seen: array(profile.seen, '发现记录').slice(), caught: array(profile.caught, '收集记录').slice(),
      bag: record(profile.bag, '背包'), buildings: record(profile.buildings, '建筑'),
      materials: record(profile.materials, '材料'), upgrades: record(profile.upgrades, '升级'),
      jobs: array(profile.jobs, '任务').slice(), workers: record(profile.workers, '驻守伙伴'),
      production: record(profile.production, '生产时间'), productionAccrued: record(profile.productionAccrued, '累积产量'),
      productionRates: record(profile.productionRates, '生产速度'), stats: record(profile.stats, '统计'),
      jobCounter: Math.max(integer(profile.jobCounter === undefined ? 0 : profile.jobCounter, '任务编号'),
        integer(profile.managementJobCounter === undefined ? 0 : profile.managementJobCounter, '任务编号')),
      activeExpeditionId: profile.activeExpeditionId === undefined ? null : profile.activeExpeditionId,
      activeOriginUids: array(profile.activeOriginUids, '远征伙伴').slice()
    };
    for (const [id, initial] of Object.entries(INITIAL_LEVELS)) {
      const legacy = id === 'clinic' ? 'infirmary' : id === 'storage' ? 'cargo' : null;
      const existingUpgrade = legacy && state.upgrades[legacy];
      const fallback = existingUpgrade === undefined || existingUpgrade === null ? initial : integer(existingUpgrade, '已有升级') + 1;
      const level = integer(state.buildings[id] === undefined ? fallback : state.buildings[id], '建筑等级');
      assert(level <= BUILDINGS[id].maxLevel, '建筑等级超出范围。');
      state.buildings[id] = level;
    }
    state.upgrades.cargo = Math.max(0, state.buildings.storage - 1);
    state.upgrades.infirmary = Math.max(0, state.buildings.clinic - 1);
    for (const id of BAG_ITEMS) state.bag[id] = integer(state.bag[id] === undefined ? 0 : state.bag[id], '道具数量');
    for (const [id, initial] of Object.entries(INITIAL_MATERIALS)) state.materials[id] = integer(state.materials[id] === undefined ? initial : state.materials[id], '材料数量');
    const occupied = new Set();
    for (const id of Object.keys(state.workers)) {
      const uid = state.workers[id];
      assert(uid === null || (typeof uid === 'string' && uid.length > 0), '驻守伙伴编号无效。');
      if (uid && occupied.has(uid)) state.workers[id] = null;
      else if (uid) occupied.add(uid);
    }
    state.managementJobCounter = state.jobCounter;
    if (state.production.garden === undefined || state.production.garden === 0) state.production.garden = now;
    time(state.production.garden);
    if (state.productionAccrued.garden === undefined) state.productionAccrued.garden = 0;
    assert(Number.isFinite(state.productionAccrued.garden) && state.productionAccrued.garden >= 0, '累积产量无效。');
    if (state.productionRates.garden === undefined) state.productionRates.garden = gardenRate(state);
    assert(Number.isFinite(state.productionRates.garden) && state.productionRates.garden >= 0, '生产速度无效。');
    return state;
  }
  function commit(profile, state) { Object.assign(profile, state); return profile; }
  function ensureProfile(profile, now = Date.now()) { return commit(profile, stateFor(profile, now)); }
  function baseState(profile, now) {
    assert(profile && !profile.activeExpeditionId, '远征期间无法管理基地，请先返回营地。');
    return stateFor(profile, now);
  }
  function building(id) {
    assert(typeof id === 'string' && own(BUILDINGS, id), '未知的基地建筑。');
    return BUILDINGS[id];
  }
  function available(state, mon) {
    assert(!deployed(state, mon.uid), '远征中的伙伴无法进行基地工作。');
    assert(!isAssigned(state, mon.uid), '这只伙伴正在驻守或训练。');
  }
  function afford(state, cost) {
    for (const [id, amount] of Object.entries(cost)) {
      const balance = id === 'money' ? state.money : state.materials[id];
      assert(Number.isSafeInteger(balance) && balance >= amount, id === 'money' ? '金币不足。' : '所需材料不足。');
    }
  }
  function debit(state, cost) {
    for (const [id, amount] of Object.entries(cost)) {
      if (id === 'money') state.money -= amount;
      else state.materials[id] -= amount;
    }
  }
  function addCount(value, amount, label) { return integer(value + amount, label); }
  function gardenSnapshot(state, now) {
    const capacity = 6 + state.buildings.garden * 6;
    const rate = state.productionRates.garden;
    const rollback = now < state.production.garden;
    const raw = state.productionAccrued.garden + Math.max(0, now - state.production.garden) * rate / 60000;
    const whole = Math.floor(raw + 1e-9);
    const remainder = Math.max(0, raw - whole);
    const amount = rollback ? 0 : Math.min(capacity, whole);
    const intervalMs = rate > 0 ? 60000 / rate : 0;
    return {
      id: 'garden', buildingId: 'garden', material: 'herb', amount, capacity, rate, intervalMs,
      progress: rollback ? 0 : remainder,
      nextInMs: rollback ? state.production.garden - now + Math.ceil((1 - remainder) * intervalMs) : Math.ceil((1 - remainder) * intervalMs),
      workerUid: state.workers.garden || null, bonus: grassPartner(state) ? 1.5 : 1,
      clockRollback: rollback, accrued: amount + remainder
    };
  }
  function checkpointGarden(state, now) {
    assert(now >= state.production.garden, '系统时间早于上次生产记录，请等待时钟恢复。');
    const preview = gardenSnapshot(state, now);
    state.productionAccrued.garden = preview.accrued;
    state.production.garden = now;
  }
  function changeBuilding(profile, id, construct, now) {
    const catalog = building(id), state = baseState(profile, now), current = state.buildings[id];
    assert(construct ? current === 0 : current > 0, construct ? '这座建筑已经建成。' : '请先建造这座建筑。');
    assert(current < catalog.maxLevel, '这座建筑已经达到最高等级。');
    const level = current + 1, cost = catalog.costs[level];
    afford(state, cost);
    if (id === 'garden') checkpointGarden(state, now);
    debit(state, cost);
    state.buildings[id] = level;
    if (id === 'storage') state.upgrades.cargo = level - 1;
    if (id === 'clinic') state.upgrades.infirmary = level - 1;
    if (id === 'garden') state.productionRates.garden = gardenRate(state);
    commit(profile, state);
    return {buildingId: id, level, cost: {...cost}};
  }
  function build(profile, id, now = Date.now()) { return changeBuilding(profile, id, true, now); }
  function upgrade(profile, id, now = Date.now()) { return changeBuilding(profile, id, false, now); }
  function assignWorker(profile, buildingId, uid, now = Date.now()) {
    building(buildingId);
    const state = baseState(profile, now);
    assert(buildingId === 'garden', '只有药圃可以安排驻守伙伴。');
    assert(state.buildings.garden > 0, '请先建造药圃。');
    if (uid !== null) {
      const mon = findMon(state, uid);
      assert(mon.hp > 0, '请先治疗倒下的伙伴。');
      combat().stats(mon);
      if (state.workers.garden !== uid) available(state, mon);
      else assert(!deployed(state, uid), '远征中的伙伴无法驻守。');
    }
    checkpointGarden(state, now);
    state.workers.garden = uid;
    state.productionRates.garden = gardenRate(state);
    commit(profile, state);
    return {buildingId, uid, bonus: grassPartner(state) ? 1.5 : 1};
  }
  function production(profile, now = Date.now()) {
    const state = stateFor(profile, now);
    return state.buildings.garden > 0 ? [gardenSnapshot(state, now)] : [];
  }
  function collect(profile, buildingId, now = Date.now()) {
    building(buildingId);
    const state = baseState(profile, now);
    assert(buildingId === 'garden' && state.buildings.garden > 0, '这座建筑没有可收取的产物。');
    const preview = gardenSnapshot(state, now);
    if (preview.clockRollback) return {buildingId, material: 'herb', amount: 0};
    const herb = addCount(state.materials.herb, preview.amount, '药草数量');
    state.materials.herb = herb;
    state.productionAccrued.garden = preview.accrued - preview.amount;
    state.production.garden = now;
    commit(profile, state);
    return {buildingId, material: 'herb', amount: preview.amount};
  }
  function newJob(state, details, now, durationMs) {
    const readyAt = addCount(now, durationMs, '完成时间');
    let counter = state.jobCounter, id;
    do { counter = addCount(counter, 1, '任务编号'); id = `base-${now.toString(36)}-${counter.toString(36)}`; }
    while (state.jobs.some(job => job.id === id));
    state.jobCounter = counter;
    state.managementJobCounter = counter;
    // Keep the serialized ledger bounded; a pruned ID is still uncollectable.
    const removeCount = Math.max(0, state.jobs.length - 199);
    const completed = state.jobs.filter(job => !openJob(job));
    assert(completed.length >= removeCount, '任务记录已满，请先领取完成的任务。');
    const obsolete = new Set(completed.slice(0, removeCount).map(job => job.id));
    state.jobs = state.jobs.filter(job => !obsolete.has(job.id));
    const job = {...details, id, kind: details.type, startedAt: now, readyAt, paid: true, collected: false};
    state.jobs.push(job);
    return job;
  }
  function craft(profile, recipeId, now = Date.now()) {
    assert(typeof recipeId === 'string' && own(RECIPES, recipeId), '未知的制作配方。');
    const state = baseState(profile, now), recipe = RECIPES[recipeId];
    assert(state.buildings.workshop >= recipe.level, '请先建造补给工坊。');
    const occupied = state.jobs.filter(job => openJob(job) && jobKind(job) === 'craft').length;
    assert(occupied < state.buildings.workshop, '工坊工位已满，请先领取完成的物品。');
    afford(state, recipe.cost);
    const job = newJob(state, {type: 'craft', buildingId: 'workshop', recipeId, name: recipe.name,
      item: recipe.item, quantity: recipe.quantity, cost: {...recipe.cost}}, now, recipe.durationMs);
    debit(state, recipe.cost);
    commit(profile, state);
    return clone(job);
  }
  function checkedMon(mon, allowNegativeHp) {
    const result = clone(mon), C = combat();
    const maxHp = C.stats(result).maxHp;
    assert(Number.isFinite(result.hp) && (allowNegativeHp || result.hp >= 0) && result.hp <= maxHp, '伙伴体力数据无效。');
    assert(Array.isArray(result.moves) && result.moves.length > 0 && result.moves.length <= 4 && result.moves.every(slot =>
      own(C.MOVES, slot.id) && Number.isInteger(slot.pp) && Number.isInteger(slot.maxPp) && slot.pp >= 0 && slot.maxPp > 0 && slot.pp <= slot.maxPp), '伙伴招式数据无效。');
    result.maxHp = maxHp;
    if (allowNegativeHp) result.hp = Math.max(0, result.hp);
    return result;
  }
  function train(profile, uid, now = Date.now()) {
    const state = baseState(profile, now);
    assert(state.buildings.training > 0, '请先建造伙伴训练场。');
    const mon = findMon(state, uid);
    available(state, mon);
    assert(mon.level < 100, '伙伴已经达到100级。');
    assert(mon.hp > 0, '请先治疗倒下的伙伴。');
    checkedMon(mon, false);
    assert(!state.jobs.some(job => openJob(job) && jobKind(job) === 'train'), '训练场正在使用中，请先领取训练成果。');
    afford(state, TRAINING_COST);
    const levels = Math.min(100 - mon.level, state.buildings.training >= 3 ? 2 : 1);
    // Validate the complete evolution path before accepting payment.
    combat().levelUp(clone(mon), levels, () => 0.5);
    const job = newJob(state, {type: 'train', buildingId: 'training', monUid: uid, uid, name: `${mon.name || '伙伴'}的训练`,
      levels, cost: {...TRAINING_COST}}, now, 60000);
    debit(state, TRAINING_COST);
    commit(profile, state);
    return clone(job);
  }
  function jobs(profile, now = Date.now()) {
    const state = stateFor(profile, now);
    return state.jobs.filter(openJob).map(job => {
      time(job.startedAt); time(job.readyAt);
      const remainingMs = Math.max(0, job.readyAt - now), duration = Math.max(1, job.readyAt - job.startedAt);
      return {...clone(job), kind: jobKind(job), monUid: jobUid(job), ready: remainingMs === 0,
        remainingMs, progress: Math.max(0, Math.min(1, (now - job.startedAt) / duration)), status: remainingMs === 0 ? 'ready' : 'running'};
    });
  }
  function collectJob(profile, jobId, now = Date.now()) {
    const state = baseState(profile, now);
    assert(typeof jobId === 'string', '任务编号无效。');
    const index = state.jobs.findIndex(job => job.id === jobId), job = state.jobs[index];
    assert(job && openJob(job), '任务不存在或已经领取。');
    assert(job.paid === true, '任务尚未支付材料。');
    time(job.startedAt); time(job.readyAt);
    assert(job.readyAt > job.startedAt && now >= job.readyAt, '任务尚未完成。');
    const kind = jobKind(job), result = {jobId, kind, type: kind};
    let target = null, trained = null;
    if (kind === 'craft') {
      const recipe = own(RECIPES, job.recipeId) && RECIPES[job.recipeId];
      assert(recipe && job.item === recipe.item && job.quantity === recipe.quantity, '制作任务数据无效。');
      state.bag[job.item] = addCount(state.bag[job.item], job.quantity, '道具数量');
      Object.assign(result, {item: job.item, quantity: job.quantity});
    } else if (kind === 'train') {
      target = findMon(state, jobUid(job));
      assert(!deployed(state, target.uid) && !workerAssigned(state, target.uid), '这只伙伴仍在远征或驻守中。');
      assert(Number.isInteger(job.levels) && job.levels >= 1 && job.levels <= 2, '训练任务数据无效。');
      assert(!state.jobs.some(other => other !== job && openJob(other) && jobKind(other) === 'train' && jobUid(other) === target.uid), '伙伴有重复的训练任务。');
      trained = checkedMon(target, false);
      const before = trained.level, events = combat().levelUp(trained, job.levels, () => 0.5);
      for (const id of [trained.id, ...events.filter(event => event.evolution).map(event => event.evolution)]) {
        if (!state.seen.includes(id)) state.seen.push(id);
        if (!state.caught.includes(id)) state.caught.push(id);
      }
      Object.assign(result, {monUid: target.uid, uid: target.uid, levels: trained.level - before, events});
    } else throw new Error('未知的基地任务。');
    state.jobs[index] = {...job, collected: true, collectedAt: now};
    if (target) Object.assign(target, trained);
    commit(profile, state);
    return result;
  }
  function needsHealing(mon) {
    return mon.hp < mon.maxHp || !!mon.status || !!mon.wounded || mon.sleepTurns > 0 || mon.confusionTurns > 0 || !!mon.toxic || mon.moves.some(slot => slot.pp < slot.maxPp);
  }
  function heal(profile, uid, now = Date.now()) {
    const state = baseState(profile, now);
    assert(state.buildings.clinic > 0, '请先建造宝可梦诊所。');
    let candidates;
    if (uid !== undefined && uid !== null) {
      candidates = [findMon(state, uid)];
      assert(!deployed(state, uid), '远征中的伙伴无法接受治疗。');
    } else {
      const seen = new Set();
      candidates = allMons(state).filter(mon => {
        assert(mon && typeof mon.uid === 'string', '伙伴编号无效。');
        if (seen.has(mon.uid) || deployed(state, mon.uid)) return false;
        seen.add(mon.uid); findMon(state, mon.uid); return true;
      });
    }
    const changes = [];
    for (const mon of candidates) {
      const healed = checkedMon(mon, true);
      if (needsHealing(healed)) { combat().heal(healed); healed.wounded = false; changes.push({mon, healed}); }
    }
    const fee = Math.max(10, Math.round(50 * (1 - 0.2 * (state.buildings.clinic - 1))));
    const cost = changes.length * fee;
    afford(state, {money: cost});
    state.money -= cost;
    changes.forEach(({mon, healed}) => Object.assign(mon, healed));
    commit(profile, state);
    return {uids: changes.map(({mon}) => mon.uid), cost};
  }

  const api = Object.freeze({BUILDINGS, RECIPES, build, upgrade, assignWorker, production, collect, craft, train, jobs, collectJob, heal, ensureProfile, isAssigned});
  root.BaseManagement = api;
  root.PokemonBase = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
