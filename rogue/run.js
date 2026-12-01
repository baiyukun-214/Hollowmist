/* Seeded expedition state. All rewards and choices are settled exactly once. */
(function (root) {
  'use strict';
  const VERSION = 1;
  const ACTS = [
    { id: 'forest', name: '常青之森', boss: '小刚', level: 15, team: [74, 95] },
    { id: 'coast', name: '蔚蓝海岸', boss: '小霞', level: 27, team: [54, 121] },
    { id: 'summit', name: '石英峰顶', boss: '超梦', level: 42, team: [150] }
  ];
  const RELICS = Object.fromEntries([
    ['charcoal', '木炭', '全队火属性招式伤害提高20%。'],
    ['mystic-water', '神秘水滴', '全队水属性招式伤害提高20%。'],
    ['miracle-seed', '奇迹种子', '全队草属性招式伤害提高20%。'],
    ['magnet', '磁铁', '全队电属性招式伤害提高20%。'],
    ['shell-bell', '贝壳之铃', '造成直接伤害时，回复伤害量八分之一的生命。'],
    ['leftovers', '吃剩的东西', '每回合结束回复最大生命的十六分之一。'],
    ['scope-lens', '焦点镜', '提高全队招式击中要害的概率。'],
    ['quick-claw', '先制之爪', '每回合有20%概率在同优先级行动中先出手。'],
    ['lucky-egg', '幸运蛋', '战斗获胜后，全队额外提升一级。'],
    ['silk-scarf', '丝绸围巾', '全队一般属性招式伤害提高20%。'],
    ['focus-band', '气势头带', '每场战斗可在一次致命一击下以1点生命坚持。']
  ].map(([id, name, description]) => [id, { id, name, description }]));
  const UNLOCKS = Object.fromEntries([
    [1, 0], [4, 0], [7, 0], [152, 12], [155, 12], [158, 12], [252, 18], [255, 18], [258, 18],
    [25, 16], [133, 18], [280, 24], [447, 32], [443, 36]
  ].map(([id, cost]) => [id, { id, cost }]));
  const EVENTS = [
    { id: 'courier', name: '迷路的送货员', description: '森林的路似乎又变了。你带着送货员找到了路标，送货员决定分给你一点补给。', options: [
      { name: '收下医疗包', description: '获得2瓶伤药。', effect: 'supplies', items: { potion: 2 } },
      { name: '补充精灵球', description: '获得3个精灵球。', effect: 'supplies', items: { ball: 3 } }
    ] },
    { id: 'research', name: '博士的无线电', description: '大木博士希望你记录雾里的生态。你可以停下脚步观察，或带伙伴一起训练。', options: [
      { name: '记录生态', description: '永久获得6研究点。', effect: 'research', amount: 6 },
      { name: '分享对战心得', description: '全队提升2级。', effect: 'train', levels: 2 }
    ] },
    { id: 'cache', name: '火箭队的补给箱', description: '废弃营地里留下了一个上锁的箱子。警示灯仍在闪烁，附近似乎还有备用物资。', options: [
      { name: '强行打开箱子', description: '获得450旅费，全队失去15%最大生命（不会倒下）。', effect: 'risk', money: 450, damage: .15 },
      { name: '只拿安全的补给', description: '获得1瓶好伤药。', effect: 'supplies', items: { superpotion: 1 } }
    ] },
    { id: 'camp', name: '林间篝火', description: '一位旅行者邀请你坐下。伙伴们围着温暖的火光，暂时忘记了雾里的不安。', options: [
      { name: '稍作休息', description: '全队恢复35%生命。已倒下的伙伴仍需活力碎片。', effect: 'heal', amount: .35 },
      { name: '练习新的配合', description: '全队提升2级，获得1瓶PP补剂。', effect: 'train', levels: 2, items: { ether: 1 } }
    ] },
    { id: 'relic', name: '被遗忘的研究站', description: '研究站里保存着一件尚可使用的装备。你可以支付修理费用，也可以收集散落的药品。', options: [
      { name: '修复研究装备', description: '花费250旅费，获得一件未持有的遗物。', effect: 'relic', cost: 250 },
      { name: '整理医疗物资', description: '获得万灵药与伤药各1份。', effect: 'supplies', items: { fullheal: 1, potion: 1 } }
    ] },
    { id: 'signal', name: '雾里的陌生信号', description: '探测器突然响起。草丛深处传来的气息，比附近的宝可梦更强。', options: [
      { name: '跟随信号', description: '挑战一只较强的野生宝可梦，可以捕捉。', effect: 'rare' },
      { name: '先做好准备', description: '获得2个超级球，然后离开。', effect: 'supplies', items: { greatball: 2 } }
    ] },
    { id: 'rival', name: '青绿的挑战', description: '“这片雾困不住我们。”青绿合上地图，想看看你的队伍成长了多少。', options: [
      { name: '接受对战', description: '挑战两只宝可梦，胜利可获得额外旅费。', effect: 'rival' },
      { name: '交换旅行情报', description: '获得180旅费与1瓶伤药。', effect: 'supplies', money: 180, items: { potion: 1 } }
    ] },
    { id: 'spring', name: '澄澈的泉眼', description: '泉眼附近没有迷雾。你可以让伙伴喝些水，或者把这处地点记进博士的调查手册。', options: [
      { name: '喝水恢复', description: '全队恢复25%生命，解除异常状态。', effect: 'spring', amount: .25 },
      { name: '采集研究样本', description: '获得4研究点与1个高级球。', effect: 'research', amount: 4, items: { ultraball: 1 } }
    ] }
  ];
  const TYPES = ['wild', 'trainer', 'elite', 'event', 'shop', 'rest', 'boss'];
  const PHASES = ['map', 'battle', 'reward', 'event', 'shop', 'rest', 'capture', 'won', 'lost'];
  const NODE_NAMES = { wild: '草丛相遇', trainer: '训练家', elite: '火箭队', event: '旅途奇遇', shop: '友好商店', rest: '宝可梦中心', boss: '首领' };
  const C = () => root.RogueCombat;
  const D = () => root.ROGUE_DATA;
  const text = message => ({ type: 'text', text: message });
  const copy = value => JSON.parse(JSON.stringify(value));
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  function hash(seed) { let h = 2166136261; for (const char of seed) { h ^= char.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function random(run) {
    return function () {
      run.rngState = (run.rngState + 0x6D2B79F5) >>> 0;
      let t = run.rngState;
      t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function pick(run, values) { return values[Math.floor(random(run)() * values.length)]; }
  function createProfile() { return { version: VERSION, shards: 0, unlocks: [1, 4, 7], seen: [], caught: [], runs: 0, wins: 0, history: [] }; }
  function register(profile, id, caught) {
    if (!profile) return;
    if (!profile.seen.includes(id)) profile.seen.push(id);
    if (caught && !profile.caught.includes(id)) { profile.caught.push(id); profile.shards += 2; }
    if (caught && D().starters.includes(id) && !profile.unlocks.includes(id)) profile.unlocks.push(id);
  }
  function routeFor(run, act) {
    const patterns = [ ['wild'], ['wild', 'event', 'trainer'], ['wild', 'shop', 'trainer'], ['event', 'wild', 'elite'], ['wild', 'trainer', 'event'], ['rest'], ['wild', 'elite', 'shop'], ['boss'] ];
    return patterns.map((list, row) => {
      const types = list.length === 1 ? [list[0], list[0], list[0]] : list.slice();
      if (list.length > 1) for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(random(run)() * (i + 1)); [types[i], types[j]] = [types[j], types[i]]; }
      const lanes = row === 7 ? [1] : [0, 1, 2];
      return lanes.map(lane => ({ id: `a${act}-r${row}-l${lane}`, act, row, lane, type: types[lane], label: row === 7 ? ACTS[act].boss : NODE_NAMES[types[lane]], done: false }));
    });
  }
  function createRun(starterId, seed, profile) {
    assert(profile && profile.unlocks.includes(starterId) && D().starters.includes(starterId), '这位初始伙伴还没有解锁。');
    assert(typeof seed === 'string' && seed.length > 0 && seed.length <= 128, '请输入1到128个字符的远征种子。');
    const run = { version: VERSION, id: seed + '-' + profile.runs, seed, rngState: hash(seed), act: 0, step: -1, currentNode: null, route: [], phase: 'map', party: [], bag: { potion: 4, superpotion: 1, revive: 1, fullheal: 1, ether: 1, ball: 8, greatball: 1, ultraball: 0 }, money: 500, relics: [], rewards: [], event: null, battle: null, pendingCapture: null, visited: [], stats: { wins: 0, captures: 0, turns: 0, elites: 0 }, settled: false, pendingAdvance: false, pendingFinal: false, bonusMoney: 0 };
    for (let act = 0; act < 3; act++) run.route.push(routeFor(run, act));
    run.party.push(C().createMon(starterId, 8, random(run)));
    register(profile, starterId, true);
    return run;
  }
  function current(run) { return run.currentNode && run.route[run.act][run.step].find(n => n.id === run.currentNode); }
  function choices(run) {
    if (run.phase !== 'map' || run.step >= 7) return [];
    const row = run.route[run.act][run.step + 1], prev = current(run);
    return row.filter(node => !prev || Math.abs(node.lane - prev.lane) <= 1);
  }
  function encounterLevel(run, bonus) { return Math.max(3, Math.round(7 + run.act * 11 + Math.max(0, run.step) * 1.4 + (bonus || 0))); }
  function wildSpecies(run, level, rare) {
    let pool = Object.values(D().species).filter(sp => {
      if (sp.legendary) return run.act === 2 && rare;
      const total = sp.base.reduce((sum, stat) => sum + stat, 0);
      if (run.act === 0 && run.step === 0 && (total > 330 || sp.catchRate < 120)) return false;
      if (level < 14 && total > 430) return false;
      if (level < 16 && sp.stage > 1) return false;
      if (level < 30 && sp.stage > 2) return false;
      return sp.biomes.includes(ACTS[run.act].id);
    });
    if (!pool.length) pool = Object.values(D().species).filter(sp => !sp.legendary && sp.stage === 1);
    if (rare && run.act === 2 && random(run)() < .3) {
      const legends = Object.values(D().species).filter(sp => sp.legendary && sp.id !== 150);
      if (legends.length) pool = legends;
    }
    return pick(run, pool).id;
  }
  function startBattle(run, ids, level, kind, trainer, catchable, profile) {
    const enemies = ids.map((id, i) => C().createMon(id, Math.max(2, level + i), random(run)));
    run.battle = C().start(run.party, enemies, { kind, bag: run.bag, relics: run.relics, trainer, catchable });
    run.phase = 'battle'; enemies.forEach(mon => register(profile, mon.id, false));
    return [text(trainer ? trainer + '发起了挑战！' : '野生的' + D().species[enemies[0].id].name + '出现了！')];
  }
  function enterNode(run, nodeId, profile) {
    const node = choices(run).find(n => n.id === nodeId);
    assert(node, '这个地点目前无法前往。');
    assert(run.party.some(mon => mon.hp > 0), '队伍需要返回营地休息。');
    run.currentNode = node.id; run.step = node.row; run.visited.push(node.id); run.event = null;
    if (node.type === 'wild') return startBattle(run, [wildSpecies(run, encounterLevel(run), false)], encounterLevel(run), 'wild', null, true, profile);
    if (node.type === 'trainer' || node.type === 'elite') {
      const elite = node.type === 'elite', level = encounterLevel(run, elite ? 2 : 0), team = [];
      const themed = elite ? (run.act === 2 ? [112, 31, 115] : [23, 109, 20]) : null;
      const count = elite ? 2 + (run.act === 2 ? 1 : 0) : run.act === 0 ? 1 : 2;
      for (let i = 0; i < count; i++) team.push(themed ? themed[i] : wildSpecies(run, level, false));
      return startBattle(run, team, level, 'trainer', elite ? (run.act === 2 ? '坂木' : '火箭队队员') : pick(run, ['捕虫少年', '旅行训练家', '宝可梦研究员', '露营训练家']), false, profile);
    }
    if (node.type === 'boss') return startBattle(run, ACTS[run.act].team, ACTS[run.act].level, 'boss', ACTS[run.act].boss, run.act === 2, profile);
    run.phase = node.type;
    if (node.type === 'event') { run.event = copy(pick(run, EVENTS)); run.event.relic = pickRelic(run); }
    if (node.type === 'shop') run.shop = { stock: Object.keys(C().ITEMS) };
    return [text(node.type === 'rest' ? '这里的灯还亮着。让伙伴好好休息吧。' : node.type === 'shop' ? '欢迎来到友好商店！' : run.event.name)];
  }
  function pickRelic(run) { const available = Object.keys(RELICS).filter(id => !run.relics.includes(id)); return available.length ? pick(run, available) : null; }
  function rollRewards(run) {
    const relic = pickRelic(run);
    run.rewards = [
      relic ? { id: 'relic-' + relic, type: 'relic', relic, name: RELICS[relic].name, description: RELICS[relic].description } : { id: 'money', type: 'money', amount: 500, name: '旅行基金', description: '获得500旅费，补充之后的医疗与捕捉物资。' },
      { id: 'supplies', type: 'items', items: { potion: 2, ball: 3, ...(run.act > 0 ? { greatball: 1 } : {}) }, name: '不时之需', description: '获得2瓶伤药、3个精灵球' + (run.act > 0 ? '和1个超级球。' : '。') },
      { id: 'growth', type: 'growth', levels: 2, name: '共同成长', description: '全队提升2级（本幕上限' + [18, 32, 46][run.act] + '级），并回复20%生命与每招式3点PP。' }
    ];
    run.phase = 'reward';
  }
  function gainLevels(run, levels) {
    const events = [], cap = [18, 32, 46][run.act];
    run.party.forEach(mon => {
      const before = mon.id, increase = Math.max(0, Math.min(levels, cap - mon.level));
      if (increase) events.push(...C().levelUp(mon, increase, random(run)));
      if (mon.id !== before) events.push({ type: 'evolution', text: D().species[before].name + '进化成了' + D().species[mon.id].name + '！', id: mon.id, uid: mon.uid });
    });
    return events;
  }
  function endNode(run) {
    const node = current(run); if (node) node.done = true;
    run.event = null; run.rewards = []; run.shop = null;
    if (run.pendingAdvance) {
      run.act++; run.step = -1; run.currentNode = null; run.pendingAdvance = false;
      run.party.forEach(mon => C().heal(mon, 1));
      run.bag.ball += 4; run.bag.superpotion += 1; run.bag.revive += 1;
    }
    run.phase = 'map';
  }
  function afterCapture(run, profile) {
    if (run.pendingFinal) { run.pendingFinal = false; run.phase = 'won'; return finish(run, profile); }
    rollRewards(run); return [];
  }
  function act(run, command, profile) {
    assert(run.phase === 'battle' && run.battle, '现在没有进行中的战斗。');
    const b = run.battle, turn = b.turn, events = C().act(b, command, random(run));
    run.stats.turns += b.turn - turn;
    if (!['won', 'lost', 'caught', 'escaped'].includes(b.phase)) return events;
    assert(!b.runSettled, '这场战斗已经结算。'); b.runSettled = true;
    const node = current(run);
    if (b.phase === 'lost') { run.phase = 'lost'; events.push(...finish(run, profile)); return events; }
    if (b.phase === 'escaped') { run.battle = null; endNode(run); events.push(text('暂时避开这次遭遇，继续向前。')); return events; }
    run.stats.wins++; if (node.type === 'elite') run.stats.elites++;
    const coins = (node.type === 'boss' ? 500 : node.type === 'elite' ? 350 : b.kind === 'trainer' ? 220 : 100) + run.act * 70 + run.bonusMoney;
    run.money += coins; run.bonusMoney = 0;
    events.push(text('获得' + coins + '旅费。'));
    events.push(...gainLevels(run, 2 + (run.relics.includes('lucky-egg') ? 1 : 0)));
    run.party.forEach(mon => register(profile, mon.id, true));
    const final = node.type === 'boss' && run.act === 2;
    if (node.type === 'boss' && !final) run.pendingAdvance = true;
    if (b.phase === 'caught') {
      const caught = b.caught; run.stats.captures++; register(profile, caught.id, true);
      C().heal(caught, 1);
      if (run.party.length < 6) run.party.push(caught);
      else { run.pendingCapture = caught; run.pendingFinal = final; run.phase = 'capture'; run.battle = null; return events; }
      events.push(text(D().species[caught.id].name + '加入了队伍！'));
    }
    run.battle = null;
    if (final) { run.phase = 'won'; events.push(...finish(run, profile)); }
    else rollRewards(run);
    return events;
  }
  function chooseReward(run, index, profile) {
    assert(run.phase === 'reward' && Number.isInteger(index) && run.rewards[index], '这份奖励已被选择或不存在。');
    const reward = run.rewards[index], events = [text('获得：' + reward.name + '。')];
    if (reward.type === 'relic') { if (!run.relics.includes(reward.relic)) run.relics.push(reward.relic); }
    if (reward.type === 'items') addItems(run, reward.items);
    if (reward.type === 'money') run.money += reward.amount;
    if (reward.type === 'growth') { events.push(...gainLevels(run, reward.levels)); run.party.forEach(mon => { if (mon.hp > 0) { C().heal(mon, .2); mon.moves.forEach(slot => { slot.pp = Math.min(slot.maxPp, slot.pp + 3); }); } }); }
    run.party.forEach(mon => register(profile, mon.id, true));
    if (run.pendingAdvance) events.push(text('馆主的补给送到了！全队已恢复，前往' + ACTS[run.act + 1].name + '。'));
    endNode(run); return events;
  }
  function addItems(run, items) { Object.keys(items || {}).forEach(id => { run.bag[id] = (run.bag[id] || 0) + items[id]; }); }
  function chooseEvent(run, index, profile) {
    assert(run.phase === 'event' && run.event && Number.isInteger(index) && run.event.options[index], '这个选择现在不可用。');
    const option = run.event.options[index], event = run.event;
    assert(!option.cost || run.money >= option.cost, '旅费不足，需要' + option.cost + '。');
    if (option.effect === 'relic') assert(event.relic || Object.keys(RELICS).length === run.relics.length, '没有可用的研究装备。');
    const events = [text(option.name + '。')];
    if (option.cost) run.money -= option.cost;
    if (option.money) run.money += option.money;
    if (option.items) addItems(run, option.items);
    if (option.effect === 'research') { assert(profile, '研究记录暂时无法访问。'); profile.shards += option.amount; }
    if (option.effect === 'train') events.push(...gainLevels(run, option.levels));
    if (option.effect === 'heal' || option.effect === 'spring') run.party.forEach(mon => { if (mon.hp > 0) { C().heal(mon, option.amount); if (option.effect === 'spring') { mon.status = null; mon.confusionTurns = 0; mon.sleepTurns = 0; mon.toxic = false; mon.toxicTurns = 0; } } });
    if (option.effect === 'risk') run.party.forEach(mon => { if (mon.hp > 0) mon.hp = Math.max(1, mon.hp - Math.floor(mon.maxHp * option.damage)); });
    if (option.effect === 'relic') { if (event.relic) { run.relics.push(event.relic); events.push(text('获得遗物：' + RELICS[event.relic].name)); } else run.money += 500; }
    if (option.effect === 'rare') return events.concat(startBattle(run, [wildSpecies(run, encounterLevel(run, 3), true)], encounterLevel(run, 3), 'wild', null, true, profile));
    if (option.effect === 'rival') { run.bonusMoney = 200; const level = encounterLevel(run); return events.concat(startBattle(run, [pick(run, [4, 7, 1, 25]), wildSpecies(run, level, false)], level, 'trainer', '青绿', false, profile)); }
    run.party.forEach(mon => register(profile, mon.id, true)); endNode(run); return events;
  }
  function shopBuy(run, id) {
    assert(run.phase === 'shop' && has(C().ITEMS, id) && run.shop.stock.includes(id), '商店没有这种道具。');
    const item = C().ITEMS[id]; assert(run.money >= item.price, '旅费不足。');
    run.money -= item.price; run.bag[id] = (run.bag[id] || 0) + 1;
    return [text('购入' + item.name + '。')];
  }
  function rest(run, choice) {
    assert(run.phase === 'rest' && ['heal', 'train'].includes(choice), '现在不能休息或训练。');
    let events;
    if (choice === 'heal') { run.party.forEach(mon => C().heal(mon, 1)); events = [text('全队的生命、PP和异常状态都恢复了。')]; }
    else events = [text('特别训练完成，全队提升2级。'), ...gainLevels(run, 2)];
    endNode(run); return events;
  }
  function leaveNode(run) { assert(run.phase === 'shop', '请先完成这个地点的选择。'); endNode(run); return [text('整理好行囊，继续出发。')]; }
  function captureReplace(run, index, profile) {
    assert(run.phase === 'capture' && run.pendingCapture && Number.isInteger(index) && index >= -1 && index < run.party.length, '请选择要替换的伙伴。');
    const mon = run.pendingCapture, events = [];
    if (index >= 0) { run.party[index] = mon; events.push(text(D().species[mon.id].name + '加入了队伍。')); }
    else events.push(text('把' + D().species[mon.id].name + '放归野外，图鉴记录已经保存。'));
    run.pendingCapture = null; events.push(...afterCapture(run, profile)); return events;
  }
  function useItem(run, id, target) {
    assert(!['battle', 'won', 'lost', 'capture'].includes(run.phase), '现在不能在行囊里使用道具。');
    assert(has(C().ITEMS, id) && run.bag[id] > 0 && Number.isInteger(target) && run.party[target], '道具或目标无效。');
    const item = C().ITEMS[id], mon = run.party[target];
    if (item.kind === 'heal') { assert(mon.hp > 0 && mon.hp < mon.maxHp, '这位伙伴现在不需要伤药。'); mon.hp = Math.min(mon.maxHp, mon.hp + item.amount); }
    else if (item.kind === 'revive') { assert(mon.hp === 0, '这位伙伴没有倒下。'); mon.hp = Math.max(1, Math.floor(mon.maxHp / 2)); mon.status = null; mon.sleepTurns = 0; mon.confusionTurns = 0; mon.toxic = false; mon.toxicTurns = 0; }
    else if (item.kind === 'cure') { assert(mon.hp > 0 && (mon.status || mon.confusionTurns), '这位伙伴没有需要治疗的异常状态。'); mon.status = null; mon.sleepTurns = 0; mon.confusionTurns = 0; mon.toxic = false; mon.toxicTurns = 0; }
    else if (item.kind === 'pp') { assert(mon.hp > 0 && mon.moves.some(m => m.pp < m.maxPp), '这位伙伴现在不需要补充PP。'); mon.moves.forEach(m => { m.pp = Math.min(m.maxPp, m.pp + item.amount); }); }
    else throw new Error('精灵球只能在对战中使用。');
    run.bag[id]--; return [{ type: 'heal', text: '对' + D().species[mon.id].name + '使用了' + item.name + '。', side: 'player' }];
  }
  function finish(run, profile) {
    assert(['won', 'lost'].includes(run.phase), '这次远征尚未结束。');
    if (run.settled) return [];
    assert(profile, '无法保存研究记录。');
    run.settled = true;
    const node = current(run); if (run.phase === 'won' && node) node.done = true;
    const explored = run.route.flat(2).filter(n => n.done).length;
    const earned = explored * 2 + run.stats.captures * 2 + (run.phase === 'won' ? 30 : 0);
    profile.shards += earned; profile.runs++; if (run.phase === 'won') profile.wins++;
    profile.history.push({ seed: run.seed, result: run.phase, nodes: explored, captures: run.stats.captures, shards: earned, team: run.party.map(mon => ({ id: mon.id, level: mon.level })) });
    profile.history = profile.history.slice(-30); run.earnedShards = earned;
    return [text((run.phase === 'won' ? '迷雾散去了！' : '队伍已经平安回到营地。') + '本次获得' + earned + '研究点。')];
  }
  function abandon(run, profile) { if (['won', 'lost'].includes(run.phase)) return finish(run, profile); run.phase = 'lost'; run.pendingCapture = null; run.battle = null; return finish(run, profile); }
  function unlock(profile, id) {
    assert(has(UNLOCKS, id) && D().starters.includes(id), '没有这位初始伙伴。');
    assert(!profile.unlocks.includes(id), '这位伙伴已经解锁。');
    const cost = UNLOCKS[id].cost; assert(profile.shards >= cost, '研究点不足。');
    profile.shards -= cost; profile.unlocks.push(id); return [text(D().species[id].name + '已经可以作为初始伙伴。')];
  }
  function integer(value, min, max, label) { assert(Number.isInteger(value) && value >= min && value <= max, '存档中的' + label + '无效。'); }
  function checkMon(mon) {
    assert(mon && has(D().species, mon.id) && typeof mon.uid === 'string', '存档中存在未知精灵。');
    integer(mon.level, 1, 100, '等级'); integer(mon.maxHp, 1, 9999, '体力上限'); integer(mon.hp, 0, mon.maxHp, '体力');
    assert(Array.isArray(mon.ivs) && mon.ivs.length === 6, '个体值数据不完整。'); mon.ivs.forEach(v => integer(v, 0, 31, '个体值'));
    assert(C().stats(mon).maxHp === mon.maxHp, '精灵体力数据不一致。');
    assert(Array.isArray(mon.moves) && mon.moves.length >= 1 && mon.moves.length <= 4, '招式数量无效。');
    mon.moves.forEach(slot => { assert(slot && has(C().MOVES, slot.id), '存档中存在未知招式。'); integer(slot.maxPp, 1, 100, 'PP上限'); assert(slot.maxPp === C().MOVES[slot.id].pp, '招式PP上限不一致。'); integer(slot.pp, 0, slot.maxPp, 'PP'); });
    assert(mon.status === null || ['poison', 'burn', 'paralysis', 'sleep', 'freeze'].includes(mon.status), '异常状态无效。');
    ['sleepTurns', 'confusionTurns', 'toxicTurns', 'protectStreak'].forEach(key => { if (mon[key] !== undefined) integer(mon[key], 0, 1000, key); });
    assert(mon.stages && typeof mon.stages === 'object' && !Array.isArray(mon.stages), '能力变化数据缺失。');
    ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'].forEach(key => integer(mon.stages[key], -6, 6, '能力变化'));
  }
  function checkProfile(profile) {
    assert(profile && profile.version === VERSION, '研究记录版本不支持。');
    ['shards', 'runs', 'wins'].forEach(k => integer(profile[k], 0, 100000000, k));
    ['unlocks', 'seen', 'caught'].forEach(key => { assert(Array.isArray(profile[key]) && profile[key].length <= 207, '图鉴数据无效。'); profile[key].forEach(id => assert(has(D().species, id), '图鉴含有未知精灵。')); });
    assert(profile.unlocks.every(id => D().starters.includes(id)), '初始伙伴数据无效。');
    assert(Array.isArray(profile.history) && profile.history.length <= 30, '冒险记录无效。');
  }
  function checkRun(run) {
    if (run === null) return;
    assert(run && run.version === VERSION && PHASES.includes(run.phase), '远征版本或阶段无效。');
    assert(typeof run.seed === 'string' && run.seed.length > 0 && run.seed.length <= 128, '远征种子无效。');
    integer(run.rngState, 0, 4294967295, '随机状态'); integer(run.act, 0, 2, '章节'); integer(run.step, -1, 7, '路线进度');
    integer(run.money, 0, 100000000, '旅费'); assert(typeof run.settled === 'boolean', '结算状态无效。');
    assert(Array.isArray(run.party) && run.party.length >= 1 && run.party.length <= 6, '队伍数量无效。'); run.party.forEach(checkMon);
    assert(run.bag && typeof run.bag === 'object' && !Array.isArray(run.bag), '背包数据无效。');
    Object.keys(run.bag).forEach(id => { assert(has(C().ITEMS, id), '背包中存在未知道具。'); integer(run.bag[id], 0, 1000000, '道具数量'); });
    Object.keys(C().ITEMS).forEach(id => assert(has(run.bag, id), '背包数据不完整。'));
    assert(Array.isArray(run.relics) && run.relics.every(id => has(RELICS, id)) && new Set(run.relics).size === run.relics.length, '遗物数据无效。');
    const ids = new Set(); assert(Array.isArray(run.route) && run.route.length === 3, '路线章节缺失。');
    run.route.forEach((act, a) => { assert(Array.isArray(act) && act.length === 8, '路线地点缺失。'); act.forEach((row, r) => { assert(Array.isArray(row) && row.length === (r === 7 ? 1 : 3), '路线岔路缺失。'); row.forEach(node => { integer(node.lane, 0, 2, '路线分支'); assert(node.id === `a${a}-r${r}-l${node.lane}` && node.act === a && node.row === r && TYPES.includes(node.type) && !ids.has(node.id), '路线节点无效。'); if (r === 7) assert(node.type === 'boss' && node.lane === 1, '首领路线无效。'); ids.add(node.id); }); }); });
    assert(Array.isArray(run.visited) && run.visited.every(id => ids.has(id)) && new Set(run.visited).size === run.visited.length, '访问记录无效。');
    assert(run.step === -1 ? run.currentNode === null : !!current(run), '当前路线位置无效。');
    assert(run.stats && ['wins', 'captures', 'turns', 'elites'].every(k => Number.isInteger(run.stats[k]) && run.stats[k] >= 0), '远征统计无效。');
    assert(Array.isArray(run.rewards) && run.rewards.length <= 3, '奖励记录无效。');
    if (run.phase === 'reward') {
      assert(run.rewards.length === 3, '待选奖励缺失。');
      run.rewards.forEach(reward => {
        assert(reward && ['relic', 'items', 'money', 'growth'].includes(reward.type) && typeof reward.name === 'string', '奖励类型无效。');
        if (reward.type === 'relic') assert(has(RELICS, reward.relic) && !run.relics.includes(reward.relic), '奖励遗物无效。');
        if (reward.type === 'money') integer(reward.amount, 1, 10000, '奖励旅费');
        if (reward.type === 'growth') integer(reward.levels, 1, 5, '奖励等级');
        if (reward.type === 'items') {
          assert(reward.items && typeof reward.items === 'object' && !Array.isArray(reward.items) && Object.keys(reward.items).length > 0, '奖励道具无效。');
          Object.keys(reward.items).forEach(id => { assert(has(C().ITEMS, id), '奖励含未知道具。'); integer(reward.items[id], 1, 20, '奖励道具数量'); });
        }
      });
    }
    if (run.phase === 'event') assert(run.event && EVENTS.some(e => e.id === run.event.id) && Array.isArray(run.event.options), '事件记录缺失。');
    if (run.phase === 'shop') assert(run.shop && Array.isArray(run.shop.stock) && run.shop.stock.every(id => has(C().ITEMS, id)), '商店数据无效。');
    if (run.phase === 'capture') { assert(run.pendingCapture && run.party.length === 6, '待加入队伍数据缺失。'); checkMon(run.pendingCapture); }
    if (run.battle) {
      const b = run.battle;
      assert(['command', 'switch', 'won', 'lost', 'caught', 'escaped'].includes(b.phase) && ['wild', 'trainer', 'boss'].includes(b.kind), '战斗阶段无效。');
      assert(Array.isArray(b.enemies) && b.enemies.length >= 1 && b.enemies.length <= 6, '对手队伍无效。'); b.enemies.forEach(checkMon);
      integer(b.pi, 0, run.party.length - 1, '上场伙伴'); integer(b.ei, 0, b.enemies.length - 1, '上场对手'); integer(b.turn, 0, 100000, '战斗回合');
      assert(Array.isArray(b.log) && b.log.length < 10000, '战报无效。');
      b.player = run.party; b.bag = run.bag; b.relics = run.relics;
      if (run.phase === 'battle') assert(['command', 'switch'].includes(b.phase) && !b.runSettled, '战斗已结束但远征没有结算。');
    } else assert(run.phase !== 'battle', '战斗数据缺失。');
  }
  function validate(bundle) {
    assert(bundle && typeof bundle === 'object' && !Array.isArray(bundle), '存档格式不正确。');
    checkProfile(bundle.profile); checkRun(bundle.run);
    assert(bundle.settings && typeof bundle.settings === 'object', '设置数据缺失。');
    ['music', 'sound', 'reducedMotion'].forEach(k => assert(typeof bundle.settings[k] === 'boolean', '设置项无效。'));
    assert([1, 2, 3].includes(bundle.settings.speed), '播放速度无效。'); return bundle;
  }
  function serialize(bundle) { const snapshot = copy(bundle); validate(snapshot); return JSON.stringify(snapshot); }
  function deserialize(value) {
    assert(typeof value === 'string' && value.length < 2000000, '存档文件过大或格式不正确。');
    const bundle = JSON.parse(value, (key, val) => { assert(!['__proto__', 'prototype', 'constructor'].includes(key), '存档含有无效字段。'); return val; });
    return validate(bundle);
  }
  const api = { createProfile, createRun, choices, enterNode, act, chooseReward, chooseEvent, shopBuy, rest, leaveNode, captureReplace, useItem, finish, abandon, unlock, serialize, deserialize, ACTS, RELICS, EVENTS, UNLOCKS, random };
  Object.defineProperty(api, 'ITEMS', { enumerable: true, get: () => C().ITEMS });
  root.RogueRun = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(globalThis));
