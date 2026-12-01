/* Deterministic, renderer-independent battle rules for the roguelike. */
(function (root) {
  'use strict';

  const TYPES = Object.freeze(Object.fromEntries([
    ['normal', '一般', '#a8a878'], ['fire', '火', '#f08030'], ['water', '水', '#6890f0'],
    ['grass', '草', '#78c850'], ['electric', '电', '#f8d030'], ['ice', '冰', '#98d8d8'],
    ['fighting', '格斗', '#c03028'], ['poison', '毒', '#a040a0'], ['ground', '地面', '#e0c068'],
    ['flying', '飞行', '#a890f0'], ['psychic', '超能力', '#f85888'], ['bug', '虫', '#a8b820'],
    ['rock', '岩石', '#b8a038'], ['ghost', '幽灵', '#705898'], ['dragon', '龙', '#7038f8'],
    ['dark', '恶', '#705848'], ['steel', '钢', '#b8b8d0'], ['fairy', '妖精', '#ee99ac']
  ].map(([id, name, color]) => [id, Object.freeze({name, color})])));

  const CHART = {
    normal: {rock: .5, ghost: 0, steel: .5},
    fire: {fire: .5, water: .5, grass: 2, ice: 2, bug: 2, rock: .5, dragon: .5, steel: 2},
    water: {fire: 2, water: .5, grass: .5, ground: 2, rock: 2, dragon: .5},
    grass: {fire: .5, water: 2, grass: .5, poison: .5, ground: 2, flying: .5, bug: .5, rock: 2, dragon: .5, steel: .5},
    electric: {water: 2, electric: .5, grass: .5, ground: 0, flying: 2, dragon: .5},
    ice: {fire: .5, water: .5, grass: 2, ice: .5, ground: 2, flying: 2, dragon: 2, steel: .5},
    fighting: {normal: 2, ice: 2, poison: .5, flying: .5, psychic: .5, bug: .5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: .5},
    poison: {grass: 2, poison: .5, ground: .5, rock: .5, ghost: .5, steel: 0, fairy: 2},
    ground: {fire: 2, electric: 2, grass: .5, poison: 2, flying: 0, bug: .5, rock: 2, steel: 2},
    flying: {electric: .5, grass: 2, fighting: 2, bug: 2, rock: .5, steel: .5},
    psychic: {fighting: 2, poison: 2, psychic: .5, dark: 0, steel: .5},
    bug: {fire: .5, grass: 2, fighting: .5, poison: .5, flying: .5, psychic: 2, ghost: .5, dark: 2, steel: .5, fairy: .5},
    rock: {fire: 2, ice: 2, fighting: .5, ground: .5, flying: 2, bug: 2, steel: .5},
    ghost: {normal: 0, psychic: 2, ghost: 2, dark: .5},
    dragon: {dragon: 2, steel: .5, fairy: 0},
    dark: {fighting: .5, psychic: 2, ghost: 2, dark: .5, fairy: .5},
    steel: {fire: .5, water: .5, electric: .5, ice: 2, rock: 2, steel: .5, fairy: 2},
    fairy: {fire: .5, fighting: 2, poison: .5, dragon: 2, dark: 2, steel: .5}
  };
  const MOVES = {};
  function move(id, name, type, category, power, accuracy, pp, priority, learnLevel, effect, description) {
    MOVES[id] = Object.freeze({id, name, type, category, power, accuracy, pp, priority, learnLevel,
      effect: effect || {}, description: description || (power ? `威力${power}的${TYPES[type].name}属性招式。` : '改变战况的变化招式。')});
  }
  move('tackle', '撞击', 'normal', 'physical', 40, 100, 35, 0, 1);
  move('quick-attack', '电光一闪', 'normal', 'physical', 40, 100, 30, 1, 5, null, '抢先攻击对手。');
  move('body-slam', '泰山压顶', 'normal', 'physical', 85, 100, 15, 0, 24, {status: 'paralysis', chance: .3}, '30%几率使对手麻痹。');
  move('double-edge', '舍身冲撞', 'normal', 'physical', 120, 100, 15, 0, 38, {recoil: 1 / 3}, '承受实际伤害三分之一的反作用力。');
  move('protect', '守住', 'normal', 'status', 0, 0, 10, 4, 20, {protect: true}, '本回合挡住攻击；连续使用成功率降低。');
  move('recover', '自我再生', 'normal', 'status', 0, 0, 10, 0, 30, {heal: .5}, '回复最大体力的一半。');
  move('swords-dance', '剑舞', 'normal', 'status', 0, 0, 20, 0, 16, {stats: {atk: 2}}, '攻击提高两级。');
  move('double-team', '影子分身', 'normal', 'status', 0, 0, 15, 0, 12, {stats: {eva: 1}}, '闪避率提高一级。');
  move('struggle', '挣扎', 'normal', 'physical', 50, 0, 1, 0, 101, {typeless: true, struggle: true}, '所有招式PP耗尽时使用，损失最大体力的四分之一。');
  move('ember', '火花', 'fire', 'special', 40, 100, 25, 0, 1, {status: 'burn', chance: .1});
  move('flame-charge', '蓄能焰袭', 'fire', 'physical', 50, 100, 20, 0, 12, {stat: 'spe', change: 1, target: 'self'});
  move('flamethrower', '喷射火焰', 'fire', 'special', 90, 100, 15, 0, 28, {status: 'burn', chance: .1});
  move('will-o-wisp', '鬼火', 'fire', 'status', 0, 85, 15, 0, 20, {status: 'burn'}, '使对手灼伤。');
  move('water-gun', '水枪', 'water', 'special', 40, 100, 25, 0, 1);
  move('aqua-jet', '水流喷射', 'water', 'physical', 40, 100, 20, 1, 8);
  move('bubble-beam', '泡沫光线', 'water', 'special', 65, 100, 20, 0, 18, {stat: 'spe', change: -1, chance: .1});
  move('surf', '冲浪', 'water', 'special', 90, 100, 15, 0, 30);
  move('vine-whip', '藤鞭', 'grass', 'physical', 45, 100, 25, 0, 1);
  move('razor-leaf', '飞叶快刀', 'grass', 'physical', 55, 95, 25, 0, 12, {crit: 'high'});
  move('giga-drain', '终极吸取', 'grass', 'special', 75, 100, 10, 0, 28, {drain: .5}, '回复实际伤害一半的体力。');
  move('sleep-powder', '催眠粉', 'grass', 'status', 0, 75, 15, 0, 18, {status: 'sleep'}, '使对手睡眠。');
  move('thunder-shock', '电击', 'electric', 'special', 40, 100, 30, 0, 1, {status: 'paralysis', chance: .1});
  move('thunderbolt', '十万伏特', 'electric', 'special', 90, 100, 15, 0, 28, {status: 'paralysis', chance: .1});
  move('thunder-wave', '电磁波', 'electric', 'status', 0, 90, 20, 0, 12, {status: 'paralysis'}, '使对手麻痹，对地面属性无效。');
  move('ice-shard', '冰砾', 'ice', 'physical', 40, 100, 30, 1, 1);
  move('frost-breath', '冰息', 'ice', 'special', 60, 90, 10, 0, 18, {crit: 'always'}, '命中时必定击中要害。');
  move('ice-beam', '冰冻光束', 'ice', 'special', 90, 100, 10, 0, 28, {status: 'freeze', chance: .1});
  move('mach-punch', '音速拳', 'fighting', 'physical', 40, 100, 30, 1, 1);
  move('brick-break', '劈瓦', 'fighting', 'physical', 75, 100, 15, 0, 18);
  move('drain-punch', '吸取拳', 'fighting', 'physical', 75, 100, 10, 0, 28, {drain: .5});
  move('poison-sting', '毒针', 'poison', 'physical', 30, 100, 35, 0, 1, {status: 'poison', chance: .3});
  move('sludge-bomb', '污泥炸弹', 'poison', 'special', 90, 100, 10, 0, 28, {status: 'poison', chance: .3});
  move('toxic', '剧毒', 'poison', 'status', 0, 90, 10, 0, 18, {status: 'poison', toxic: true}, '使对手陷入伤害逐回合增加的剧毒。');
  move('mud-shot', '泥巴射击', 'ground', 'special', 55, 95, 15, 0, 1, {stat: 'spe', change: -1});
  move('bulldoze', '重踏', 'ground', 'physical', 60, 100, 20, 0, 16, {stat: 'spe', change: -1});
  move('earthquake', '地震', 'ground', 'physical', 100, 100, 10, 0, 32);
  move('gust', '起风', 'flying', 'special', 40, 100, 35, 0, 1);
  move('wing-attack', '翅膀攻击', 'flying', 'physical', 60, 100, 25, 0, 12);
  move('air-slash', '空气斩', 'flying', 'special', 75, 95, 15, 0, 28, {flinch: .3});
  move('confusion', '念力', 'psychic', 'special', 50, 100, 25, 0, 1, {confuse: true, chance: .1});
  move('psychic', '精神强念', 'psychic', 'special', 90, 100, 10, 0, 28, {stat: 'spd', change: -1, chance: .1});
  move('calm-mind', '冥想', 'psychic', 'status', 0, 0, 20, 0, 18, {stats: {spa: 1, spd: 1}});
  move('rest', '睡觉', 'psychic', 'status', 0, 0, 10, 0, 24, {heal: 1, sleepSelf: true}, '回复全部体力并睡眠两回合。');
  move('bug-bite', '虫咬', 'bug', 'physical', 60, 100, 20, 0, 1);
  move('struggle-bug', '虫之抵抗', 'bug', 'special', 50, 100, 20, 0, 16, {stat: 'spa', change: -1});
  move('x-scissor', '十字剪', 'bug', 'physical', 80, 100, 15, 0, 28);
  move('rock-throw', '落石', 'rock', 'physical', 50, 90, 15, 0, 1);
  move('rock-slide', '岩崩', 'rock', 'physical', 75, 90, 10, 0, 18, {flinch: .3});
  move('stone-edge', '尖石攻击', 'rock', 'physical', 100, 80, 5, 0, 32, {crit: 'high'});
  move('lick', '舌舔', 'ghost', 'physical', 30, 100, 30, 0, 1, {status: 'paralysis', chance: .3});
  move('shadow-ball', '暗影球', 'ghost', 'special', 80, 100, 15, 0, 28, {stat: 'spd', change: -1, chance: .2});
  move('confuse-ray', '奇异之光', 'ghost', 'status', 0, 100, 10, 0, 12, {confuse: true}, '使对手混乱，不替换已有异常状态。');
  move('dragon-breath', '龙息', 'dragon', 'special', 60, 100, 20, 0, 1, {status: 'paralysis', chance: .3});
  move('dragon-claw', '龙爪', 'dragon', 'physical', 80, 100, 15, 0, 18);
  move('dragon-pulse', '龙之波动', 'dragon', 'special', 85, 100, 10, 0, 30);
  move('bite', '咬住', 'dark', 'physical', 60, 100, 25, 0, 1, {flinch: .3});
  move('crunch', '咬碎', 'dark', 'physical', 80, 100, 15, 0, 28, {stat: 'def', change: -1, chance: .2});
  move('dark-pulse', '恶之波动', 'dark', 'special', 80, 100, 15, 0, 30, {flinch: .2});
  move('metal-claw', '金属爪', 'steel', 'physical', 50, 95, 35, 0, 1, {stat: 'atk', change: 1, target: 'self', chance: .1});
  move('iron-head', '铁头', 'steel', 'physical', 80, 100, 15, 0, 28, {flinch: .3});
  move('flash-cannon', '加农光炮', 'steel', 'special', 80, 100, 10, 0, 30, {stat: 'spd', change: -1, chance: .1});
  move('fairy-wind', '妖精之风', 'fairy', 'special', 40, 100, 30, 0, 1);
  move('draining-kiss', '吸取之吻', 'fairy', 'special', 50, 100, 10, 0, 16, {drain: .75});
  move('moonblast', '月亮之力', 'fairy', 'special', 95, 100, 15, 0, 30, {stat: 'spa', change: -1, chance: .3});
  Object.freeze(MOVES);

  const ITEMS = Object.freeze(Object.fromEntries([
    {id: 'potion', name: '伤药', price: 200, kind: 'heal', amount: 20, description: '为一只未倒下的宝可梦回复20点体力。'},
    {id: 'superpotion', name: '好伤药', price: 600, kind: 'heal', amount: 60, description: '为一只未倒下的宝可梦回复60点体力。'},
    {id: 'revive', name: '活力碎片', price: 1200, kind: 'revive', description: '让倒下的宝可梦恢复一半体力并清除异常状态。'},
    {id: 'fullheal', name: '万灵药', price: 400, kind: 'cure', description: '治愈一只未倒下的宝可梦的所有异常状态和混乱。'},
    {id: 'ether', name: 'PP多项小补剂', price: 500, kind: 'pp', amount: 10, description: '为一只未倒下的宝可梦的每个招式恢复最多10点PP。'},
    {id: 'ball', name: '精灵球', price: 200, kind: 'ball', rate: 1, description: '捕捉野生宝可梦，体力越低越容易成功。'},
    {id: 'greatball', name: '超级球', price: 500, kind: 'ball', rate: 1.5, description: '捕捉成功率为精灵球的1.5倍。'},
    {id: 'ultraball', name: '高级球', price: 1000, kind: 'ball', rate: 2, description: '捕捉成功率为精灵球的2倍。'}
  ].map(item => [item.id, Object.freeze(item)])));

  const STATUS_NAMES = {poison: '中毒', burn: '灼伤', paralysis: '麻痹', sleep: '睡眠', freeze: '冰冻'};
  const STAT_NAMES = {atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度', acc: '命中率', eva: '闪避率'};
  const TERMINAL = new Set(['won', 'lost', 'caught', 'escaped']);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const typeId = value => String(value).toLowerCase();
  const zeroStages = () => ({atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0});
  function requireRng(rng) {
    if (typeof rng !== 'function') throw new Error('战斗需要可复现的随机数生成器。');
    return () => {
      const value = rng();
      if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('随机数必须在[0, 1)范围内。');
      return value;
    };
  }
  function species(id) {
    const sp = root.ROGUE_DATA && root.ROGUE_DATA.species && root.ROGUE_DATA.species[id];
    if (!sp || !Array.isArray(sp.base) || sp.base.length !== 6 || sp.base.some(n => !Number.isFinite(n) || n <= 0)) {
      throw new Error(`未知或不完整的宝可梦数据：${id}`);
    }
    if (!Array.isArray(sp.types) || !sp.types.length || sp.types.some(t => !TYPES[typeId(t)])) throw new Error(`无效的宝可梦属性：${id}`);
    return sp;
  }
  function name(mon) { return species(mon.id).name; }
  function types(mon) { return species(mon.id).types.map(typeId); }
  function stats(mon) {
    const sp = species(mon.id), level = mon.level;
    if (!Number.isInteger(level) || level < 1 || level > 100) throw new Error('宝可梦等级必须在1到100之间。');
    const ivs = mon.ivs || [0, 0, 0, 0, 0, 0];
    const values = sp.base.map((base, i) => Math.floor((2 * base + (ivs[i] || 0)) * level / 100) + (i ? 5 : level + 10));
    return {hp: values[0], maxHp: values[0], atk: values[1], def: values[2], spa: values[3], spd: values[4], spe: values[5]};
  }
  function effectiveness(type, defTypes) {
    const row = CHART[typeId(type)];
    if (!row) throw new Error(`未知属性：${type}`);
    return defTypes.reduce((total, t) => {
      const key = typeId(t);
      if (!TYPES[key]) throw new Error(`未知属性：${t}`);
      return total * (row[key] === undefined ? 1 : row[key]);
    }, 1);
  }
  function learnset(id, level) {
    const ts = species(id).types.map(typeId);
    const available = Object.values(MOVES).filter(m => m.id !== 'struggle' && m.learnLevel <= level &&
      (ts.includes(m.type) || m.id === 'tackle' || m.id === 'protect'));
    return available.sort((a, b) => a.learnLevel - b.learnLevel || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  function moveSlots(id, level) {
    const available = learnset(id, level);
    const attacks = available.filter(m => m.category !== 'status');
    const support = available.filter(m => m.category === 'status');
    const chosen = attacks.slice(-(support.length ? 3 : 4)).concat(support.slice(-1));
    return chosen.map(m => ({id: m.id, pp: m.pp, maxPp: m.pp}));
  }
  function resetVolatile(mon) {
    mon.stages = zeroStages(); mon.confusionTurns = 0; mon.flinched = false;
    mon.protected = false; mon.protectStreak = 0; mon.toxicTurns = 0;
  }
  function clearStatus(mon) {
    mon.status = null; mon.sleepTurns = 0; mon.confusionTurns = 0; mon.toxic = false; mon.toxicTurns = 0;
  }
  function createMon(id, level, rng) {
    const random = requireRng(rng), sp = species(id);
    if (!Number.isInteger(level) || level < 1 || level > 100) throw new Error('宝可梦等级必须在1到100之间。');
    const uid = `${id}-${Math.floor(random() * 0x100000000).toString(36)}-${Math.floor(random() * 0x100000000).toString(36)}`;
    const mon = {uid, id, name: sp.name, types: sp.types.map(typeId), level, exp: level ** 3,
      ivs: Array.from({length: 6}, () => Math.floor(random() * 16)), moves: moveSlots(id, level),
      status: null, sleepTurns: 0};
    mon.maxHp = stats(mon).maxHp; mon.hp = mon.maxHp; resetVolatile(mon);
    return mon;
  }
  function heal(mon, fraction = 1) {
    if (!Number.isFinite(fraction) || fraction <= 0 || fraction > 1) throw new Error('治疗比例必须大于0且不超过1。');
    mon.maxHp = stats(mon).maxHp;
    mon.hp = Math.min(mon.maxHp, mon.hp + Math.max(1, Math.floor(mon.maxHp * fraction)));
    if (fraction === 1) {
      clearStatus(mon); resetVolatile(mon);
      mon.moves.forEach(slot => { slot.pp = slot.maxPp; });
    }
    return mon;
  }
  function levelUp(mon, levels, rng) {
    if (!Number.isInteger(levels) || levels < 0) throw new Error('升级数量必须是非负整数。');
    stats(mon);
    const events = [], before = mon.maxHp, wasAlive = mon.hp > 0;
    const nextLevel = Math.min(100, mon.level + levels);
    if (nextLevel === mon.level) return events;
    mon.level = nextLevel; mon.exp = mon.level ** 3;
    events.push({type: 'text', side: 'player', text: `${name(mon)}升到了${mon.level}级！`});
    const visited = new Set([mon.id]);
    while (true) {
      const evolution = (species(mon.id).evolutions || []).find(e => Number.isFinite(e.level) && e.level <= mon.level && !visited.has(e.id));
      if (!evolution) break;
      const old = name(mon), next = species(evolution.id);
      mon.id = evolution.id; mon.name = next.name; mon.types = next.types.map(typeId); visited.add(mon.id);
      events.push({type: 'text', side: 'player', text: `${old}进化成了${next.name}！`, evolution: mon.id});
    }
    const previous = new Map(mon.moves.map(slot => [slot.id, slot]));
    mon.moves = moveSlots(mon.id, mon.level).map(slot => {
      if (previous.has(slot.id)) return previous.get(slot.id);
      events.push({type: 'text', side: 'player', text: `${name(mon)}学会了${MOVES[slot.id].name}！`, moveId: slot.id});
      return slot;
    });
    mon.maxHp = stats(mon).maxHp;
    mon.hp = wasAlive ? clamp(mon.hp + mon.maxHp - before, 1, mon.maxHp) : 0;
    return events;
  }
  function validateMon(mon) {
    if (!mon || typeof mon !== 'object') throw new Error('宝可梦数据不存在。');
    stats(mon);
    if (!Number.isFinite(mon.maxHp) || mon.maxHp <= 0 || !Number.isFinite(mon.hp) || mon.hp < 0 || mon.hp > mon.maxHp) throw new Error('宝可梦体力数据无效。');
    if (!Array.isArray(mon.moves) || mon.moves.length < 1 || mon.moves.length > 4 || mon.moves.some(s =>
      !MOVES[s.id] || !Number.isInteger(s.pp) || !Number.isInteger(s.maxPp) || s.pp < 0 || s.maxPp < 1 || s.pp > s.maxPp)) throw new Error('宝可梦招式或PP数据无效。');
    if (mon.status !== null && !STATUS_NAMES[mon.status]) throw new Error('未知异常状态。');
  }
  function start(party, enemies, options = {}) {
    if (!Array.isArray(party) || !party.length || !Array.isArray(enemies) || !enemies.length) throw new Error('双方队伍不能为空。');
    const kind = options.kind || 'wild';
    if (!['wild', 'trainer', 'boss'].includes(kind)) throw new Error('未知战斗类型。');
    party.concat(enemies).forEach(validateMon);
    if (new Set(party.concat(enemies)).size !== party.length + enemies.length) throw new Error('同一只宝可梦不能占据多个战斗位置。');
    const pi = party.findIndex(m => m.hp > 0), ei = enemies.findIndex(m => m.hp > 0);
    party.concat(enemies).forEach(resetVolatile);
    return {player: party, enemies, pi: Math.max(0, pi), ei: Math.max(0, ei), kind,
      phase: pi < 0 ? 'lost' : ei < 0 ? 'won' : 'command', turn: 0,
      bag: options.bag || {}, relics: options.relics || [], trainer: options.trainer || null,
      catchable: kind !== 'trainer' && (options.catchable === undefined ? kind === 'wild' : !!options.catchable),
      log: [], caught: null, runAttempts: 0, focusBandUsed: false};
  }
  const active = (battle, side) => side === 'player' ? battle.player[battle.pi] : battle.enemies[battle.ei];
  const other = side => side === 'player' ? 'enemy' : 'player';
  function hasRelic(battle, id) {
    return Array.isArray(battle.relics) ? battle.relics.some(r => (typeof r === 'string' ? r : r.id) === id) : !!battle.relics[id];
  }
  function stageMultiplier(n, accuracy = false) {
    const base = accuracy ? 3 : 2;
    return n >= 0 ? (base + n) / base : base / (base - n);
  }
  function battleStat(mon, stat, critical = false, defending = false) {
    let stage = mon.stages[stat] || 0;
    if (critical && ((!defending && stage < 0) || (defending && stage > 0))) stage = 0;
    let value = stats(mon)[stat] * stageMultiplier(stage);
    if (stat === 'spe' && mon.status === 'paralysis') value /= 2;
    if (stat === 'atk' && mon.status === 'burn') value /= 2;
    return Math.max(1, Math.floor(value));
  }
  function emit(events, type, side, text, extra = {}) { events.push({type, side, text, ...extra}); }
  function restoreHp(mon, amount, side, events, reason) {
    if (mon.hp <= 0) return 0;
    const gain = Math.min(mon.maxHp - mon.hp, Math.max(0, Math.floor(amount)));
    if (gain) { mon.hp += gain; emit(events, 'heal', side, `${name(mon)}${reason || ''}回复了${gain}点体力！`, {amount: gain, target: side, uid: mon.uid}); }
    return gain;
  }
  function damage(battle, mon, amount, side, events, extra = {}, canSurvive = false) {
    let lost = Math.min(mon.hp, Math.max(0, Math.floor(amount)));
    if (lost >= mon.hp && mon.hp > 0 && side === 'player' && canSurvive && hasRelic(battle, 'focus-band') && !battle.focusBandUsed) {
      battle.focusBandUsed = true; lost = mon.hp - 1;
      emit(events, 'text', side, '气势头带让它撑住了致命一击！');
    }
    mon.hp -= lost;
    if (lost) emit(events, 'damage', side, `${name(mon)}失去了${lost}点体力！`, {amount: lost, target: side, uid: mon.uid, ...extra});
    return lost;
  }
  function announceFaints(battle, events, fainted) {
    for (const side of ['player', 'enemy']) {
      const mon = active(battle, side);
      if (mon.hp <= 0 && !fainted.has(mon)) {
        fainted.add(mon); emit(events, 'faint', side, `${name(mon)}倒下了！`, {target: side, uid: mon.uid});
      }
    }
  }
  function statusAllowed(mon, status) {
    if (mon.status || mon.hp <= 0) return false;
    const ts = types(mon);
    return !((status === 'poison' && (ts.includes('poison') || ts.includes('steel'))) ||
      (status === 'burn' && ts.includes('fire')) || (status === 'paralysis' && ts.includes('electric')) ||
      (status === 'freeze' && ts.includes('ice')));
  }
  function applyStatus(mon, status, side, random, events, toxic) {
    if (!statusAllowed(mon, status)) return false;
    mon.status = status; mon.sleepTurns = status === 'sleep' ? 1 + Math.floor(random() * 3) : 0;
    mon.toxic = status === 'poison' && !!toxic; mon.toxicTurns = 0;
    emit(events, 'status', side, `${name(mon)}陷入了${toxic ? '剧毒' : STATUS_NAMES[status]}状态！`, {status, target: side, uid: mon.uid});
    return true;
  }
  function changeStat(mon, stat, amount, side, events) {
    const previous = mon.stages[stat], next = clamp(previous + amount, -6, 6);
    mon.stages[stat] = next;
    if (next === previous) return false;
    emit(events, 'status', side, `${name(mon)}的${STAT_NAMES[stat]}${amount > 0 ? '提高' : '降低'}了！`, {stat, amount: next - previous, target: side, uid: mon.uid});
    return true;
  }
  function canAct(battle, mon, side, random, events) {
    if (mon.flinched) { emit(events, 'text', side, `${name(mon)}畏缩了，无法行动！`); return false; }
    if (mon.status === 'sleep') {
      if (mon.sleepTurns > 0) { mon.sleepTurns--; emit(events, 'text', side, `${name(mon)}正在睡觉……`); return false; }
      mon.status = null; emit(events, 'status', side, `${name(mon)}醒来了！`, {status: null, uid: mon.uid});
    }
    if (mon.status === 'freeze') {
      if (random() >= .2) { emit(events, 'text', side, `${name(mon)}被冻住了！`); return false; }
      mon.status = null; emit(events, 'status', side, `${name(mon)}解冻了！`, {status: null, uid: mon.uid});
    }
    if (mon.status === 'paralysis' && random() < .25) { emit(events, 'text', side, `${name(mon)}麻痹了，无法行动！`); return false; }
    if (mon.confusionTurns > 0) {
      mon.confusionTurns--;
      if (random() < 1 / 3) {
        const hurt = Math.max(1, Math.floor((2 * mon.level / 5 + 2) * 40 * battleStat(mon, 'atk') / battleStat(mon, 'def') / 50 + 2));
        emit(events, 'text', side, `${name(mon)}因混乱伤害了自己！`);
        damage(battle, mon, hurt, side, events); return false;
      }
      if (!mon.confusionTurns) emit(events, 'status', side, `${name(mon)}不再混乱了！`, {status: 'confusion-ended', uid: mon.uid});
    }
    return true;
  }
  function estimateDamage(battle, attacker, defender, mv, side, critical = false) {
    const physical = mv.category === 'physical', eff = mv.effect;
    const mult = eff.typeless ? 1 : effectiveness(mv.type, types(defender));
    if (!mult) return 0;
    const atk = battleStat(attacker, physical ? 'atk' : 'spa', critical);
    const def = battleStat(defender, physical ? 'def' : 'spd', critical, true);
    let value = ((Math.floor(2 * attacker.level / 5 + 2) * mv.power * atk / def) / 50 + 2) * mult;
    if (!eff.typeless && types(attacker).includes(mv.type)) value *= 1.5;
    const boosts = {fire: 'charcoal', water: 'mystic-water', grass: 'miracle-seed', electric: 'magnet', normal: 'silk-scarf'};
    if (side === 'player' && !eff.typeless && boosts[mv.type] && hasRelic(battle, boosts[mv.type])) value *= 1.2;
    return Math.max(1, Math.floor(value * (critical ? 1.5 : 1)));
  }
  function chooseEnemy(battle, random) {
    const mon = active(battle, 'enemy'), target = active(battle, 'player');
    let selected = null, best = -Infinity;
    mon.moves.forEach(slot => {
      if (slot.pp <= 0) return;
      const mv = MOVES[slot.id], eff = mv.effect;
      let score;
      if (mv.category !== 'status') {
        const hit = mv.accuracy ? mv.accuracy / 100 : 1;
        score = estimateDamage(battle, mon, target, mv, 'enemy') * hit;
        if (score >= target.hp) score += 100 + mv.priority * 10;
        if (eff.drain && mon.hp < mon.maxHp * .6) score *= 1.4;
        if (eff.recoil && mon.hp < mon.maxHp * .25) score *= .5;
      } else if (eff.heal) score = mon.hp < mon.maxHp * .55 ? mon.maxHp - mon.hp : -5;
      else if (eff.status) score = statusAllowed(target, eff.status) ? 18 : -5;
      else if (eff.confuse) score = target.confusionTurns ? -5 : 14;
      else if (eff.stats) score = Object.keys(eff.stats).some(s => mon.stages[s] < 2) ? 15 : -5;
      else if (eff.protect) score = target.status === 'poison' || target.status === 'burn' ? 16 / (mon.protectStreak + 1) : 3;
      else score = 1;
      if (score > best || (score === best && random() < .5)) { selected = slot; best = score; }
    });
    return selected || {id: 'struggle', pp: 1, maxPp: 1};
  }
  function performMove(battle, attacker, defender, slot, side, random, events) {
    if (attacker.hp <= 0 || defender.hp <= 0 || active(battle, side) !== attacker) return;
    const mv = MOVES[slot.id], eff = mv.effect, targetSide = other(side);
    if (!eff.protect) attacker.protectStreak = 0;
    if (!canAct(battle, attacker, side, random, events)) { attacker.protectStreak = 0; return; }
    if (!eff.struggle) slot.pp--;
    emit(events, 'attack', side, `${name(attacker)}使用了${mv.name}！`, {moveId: mv.id, moveType: mv.type, target: targetSide, uid: attacker.uid, targetUid: defender.uid});
    if (eff.protect) {
      const streak = attacker.protectStreak++;
      attacker.protected = streak === 0 || random() < 1 / (3 ** streak);
      emit(events, 'text', side, attacker.protected ? `${name(attacker)}保护了自己！` : `${name(attacker)}的守住失败了！`);
      return;
    }
    if (eff.heal || eff.stats) {
      if (eff.heal) {
        const restored = restoreHp(attacker, attacker.maxHp * eff.heal, side, events);
        if (eff.sleepSelf && (restored || attacker.status)) {
          clearStatus(attacker); attacker.status = 'sleep'; attacker.sleepTurns = 2;
          emit(events, 'status', side, `${name(attacker)}睡着了！`, {status: 'sleep', uid: attacker.uid});
        } else if (!restored) emit(events, 'text', side, '但是没有效果。');
      }
      if (eff.stats) {
        let changed = false;
        Object.entries(eff.stats).forEach(([stat, amount]) => { changed = changeStat(attacker, stat, amount, side, events) || changed; });
        if (!changed) emit(events, 'text', side, '能力已经无法继续提升了。');
      }
      return;
    }
    const accuracy = mv.accuracy * stageMultiplier(attacker.stages.acc, true) / stageMultiplier(defender.stages.eva, true);
    if (mv.accuracy && random() * 100 >= accuracy) { emit(events, 'text', side, '攻击没有命中！'); return; }
    if (defender.protected && !eff.struggle) { emit(events, 'text', targetSide, `${name(defender)}挡住了攻击！`); return; }
    const mult = eff.typeless ? 1 : effectiveness(mv.type, types(defender));
    if (mult === 0 && (mv.category !== 'status' || mv.id === 'thunder-wave')) { emit(events, 'text', targetSide, `对${name(defender)}没有效果！`); return; }
    let dealt = 0;
    if (mv.category !== 'status') {
      const lens = side === 'player' && hasRelic(battle, 'scope-lens');
      const rate = eff.crit === 'high' ? (lens ? .5 : 1 / 8) : (lens ? 1 / 8 : 1 / 24);
      const critical = eff.crit === 'always' || random() < rate;
      const amount = Math.max(1, Math.floor(estimateDamage(battle, attacker, defender, mv, side, critical) * (.85 + random() * .15)));
      dealt = damage(battle, defender, amount, targetSide, events, {moveId: mv.id, moveType: mv.type, critical, effectiveness: mult, source: side}, true);
      if (critical) emit(events, 'text', side, '击中了要害！');
      if (mult >= 2) emit(events, 'text', side, '效果绝佳！');
      else if (mult < 1) emit(events, 'text', side, '效果不太理想……');
    }
    const chance = eff.chance === undefined ? 1 : eff.chance;
    let effectApplied = false;
    if (defender.hp > 0 && (eff.status || eff.confuse) && (chance === 1 || random() < chance)) {
      if (eff.status) effectApplied = applyStatus(defender, eff.status, targetSide, random, events, eff.toxic);
      if (eff.confuse && !defender.confusionTurns) {
        defender.confusionTurns = 2 + Math.floor(random() * 3); effectApplied = true;
        emit(events, 'status', targetSide, `${name(defender)}混乱了！`, {status: 'confusion', target: targetSide, uid: defender.uid});
      }
    }
    if (eff.stat && (chance === 1 || random() < chance)) {
      const target = eff.target === 'self' ? attacker : defender;
      if (target.hp > 0) effectApplied = changeStat(target, eff.stat, eff.change, eff.target === 'self' ? side : targetSide, events) || effectApplied;
    }
    if (eff.flinch && defender.hp > 0 && random() < eff.flinch) defender.flinched = true;
    if (mv.category === 'status' && !effectApplied) emit(events, 'text', side, '但是没有效果。');
    if (dealt && eff.drain) restoreHp(attacker, Math.max(1, Math.floor(dealt * eff.drain)), side, events, '吸收能量后');
    if (dealt && side === 'player' && hasRelic(battle, 'shell-bell')) restoreHp(attacker, Math.max(1, Math.floor(dealt / 8)), side, events, '借助贝壳之铃');
    if (eff.struggle || (dealt && eff.recoil)) {
      const recoil = eff.struggle ? attacker.maxHp / 4 : dealt * eff.recoil;
      emit(events, 'text', side, `${name(attacker)}受到了反作用力伤害！`);
      damage(battle, attacker, Math.max(1, Math.floor(recoil)), side, events, {recoil: true});
    }
  }
  function switchTo(battle, index, side, events) {
    resetVolatile(active(battle, side));
    if (side === 'player') battle.pi = index; else battle.ei = index;
    const mon = active(battle, side); resetVolatile(mon);
    emit(events, 'switch', side, `${side === 'player' ? '就决定是你了' : '对手派出了'}，${name(mon)}！`, {index, uid: mon.uid, id: mon.id});
  }
  function finishTurn(battle, events, fainted) {
    for (const side of ['player', 'enemy']) {
      const mon = active(battle, side);
      if (mon.hp <= 0) continue;
      if (mon.status === 'poison' || mon.status === 'burn') {
        const fraction = mon.status === 'burn' ? 1 / 16 : mon.toxic ? (++mon.toxicTurns) / 16 : 1 / 8;
        emit(events, 'text', side, `${name(mon)}受到了${STATUS_NAMES[mon.status]}伤害！`);
        damage(battle, mon, Math.max(1, Math.floor(mon.maxHp * fraction)), side, events);
      }
      if (side === 'player' && mon.hp > 0 && hasRelic(battle, 'leftovers')) restoreHp(mon, Math.max(1, Math.floor(mon.maxHp / 16)), side, events, '借助吃剩的东西');
    }
    announceFaints(battle, events, fainted);
    battle.player.concat(battle.enemies).forEach(mon => { mon.protected = false; mon.flinched = false; });
    const nextP = battle.player.findIndex(m => m.hp > 0), nextE = battle.enemies.findIndex(m => m.hp > 0);
    if (nextP < 0) { battle.phase = 'lost'; emit(events, 'text', 'player', '队伍已无法继续战斗……'); return; }
    if (nextE < 0) { battle.phase = 'won'; emit(events, 'text', 'player', '赢得了战斗！'); return; }
    if (active(battle, 'enemy').hp <= 0) switchTo(battle, nextE, 'enemy', events);
    battle.phase = active(battle, 'player').hp <= 0 ? 'switch' : 'command';
    if (battle.phase === 'switch') emit(events, 'text', 'player', '请选择下一只上场的宝可梦。');
  }
  function itemTarget(battle, command) {
    if (!Number.isInteger(command.target) || !battle.player[command.target]) throw new Error('请选择有效的道具目标。');
    const item = ITEMS[command.item], mon = battle.player[command.target];
    if (!item || item.kind === 'ball') throw new Error('请选择可用的治疗道具。');
    if (!Number.isInteger(battle.bag[item.id]) || battle.bag[item.id] <= 0) throw new Error('没有这个道具。');
    const useful = item.kind === 'revive' ? mon.hp === 0 : mon.hp > 0 &&
      (item.kind === 'heal' ? mon.hp < mon.maxHp : item.kind === 'cure' ? !!mon.status || mon.confusionTurns > 0 : mon.moves.some(s => s.pp < s.maxPp));
    if (!useful) throw new Error('这个道具现在没有效果。');
    return {item, mon};
  }
  function validateCommand(battle, command) {
    if (!command || !['move', 'switch', 'item', 'ball', 'run'].includes(command.type)) throw new Error('无效的战斗指令。');
    if (battle.phase === 'switch' && command.type !== 'switch') throw new Error('必须先派出能战斗的宝可梦。');
    if (!['command', 'switch'].includes(battle.phase)) throw new Error('当前不能执行战斗指令。');
    if (command.type === 'switch') {
      const target = battle.player[command.index];
      if (!Number.isInteger(command.index) || !target || target.hp <= 0 || command.index === battle.pi) throw new Error('请选择另一只能战斗的宝可梦。');
    } else if (command.type === 'move') {
      const mon = active(battle, 'player');
      if (mon.hp <= 0) throw new Error('倒下的宝可梦无法行动。');
      if (!Number.isInteger(command.index) || !mon.moves[command.index]) throw new Error('请选择有效的招式。');
      if (mon.moves[command.index].pp <= 0 && mon.moves.some(s => s.pp > 0)) throw new Error('这个招式的PP已经耗尽。');
    } else if (command.type === 'item') itemTarget(battle, command);
    else if (command.type === 'ball') {
      const ball = ITEMS[command.ball];
      if (!battle.catchable || battle.kind === 'trainer') throw new Error('这场战斗无法捕捉对手。');
      if (!ball || ball.kind !== 'ball' || !Number.isInteger(battle.bag[ball.id]) || battle.bag[ball.id] <= 0) throw new Error('没有这个精灵球。');
    } else if (command.type === 'run' && battle.kind !== 'wild') throw new Error('这场战斗不能逃跑。');
  }
  function act(battle, command, rng) {
    if (!battle || !Array.isArray(battle.player)) throw new Error('战斗尚未开始。');
    if (TERMINAL.has(battle.phase)) return [];
    validateCommand(battle, command);
    const random = requireRng(rng), events = [], fainted = new Set();
    if (battle.phase === 'switch') {
      switchTo(battle, command.index, 'player', events); battle.phase = 'command';
      battle.log.push(...events); return events;
    }
    battle.turn++;
    battle.player.concat(battle.enemies).forEach(mon => { mon.protected = false; mon.flinched = false; });
    if (command.type === 'move') {
      const p = active(battle, 'player'), e = active(battle, 'enemy');
      const pSlot = p.moves.every(s => s.pp === 0) ? {id: 'struggle', pp: 1, maxPp: 1} : p.moves[command.index];
      const eSlot = chooseEnemy(battle, random);
      let pPriority = MOVES[pSlot.id].priority, ePriority = MOVES[eSlot.id].priority;
      if (hasRelic(battle, 'quick-claw') && random() < .2) {
        pPriority += .1; emit(events, 'text', 'player', '先制之爪发动了！');
      }
      const pSpeed = battleStat(p, 'spe'), eSpeed = battleStat(e, 'spe');
      const pFirst = pPriority !== ePriority ? pPriority > ePriority : pSpeed !== eSpeed ? pSpeed > eSpeed : random() < .5;
      const actions = pFirst ? [[p, e, pSlot, 'player'], [e, p, eSlot, 'enemy']] : [[e, p, eSlot, 'enemy'], [p, e, pSlot, 'player']];
      for (const [attacker, defender, slot, side] of actions) {
        performMove(battle, attacker, defender, slot, side, random, events);
        announceFaints(battle, events, fainted);
      }
    } else {
      active(battle, 'player').protectStreak = 0;
      if (command.type === 'switch') switchTo(battle, command.index, 'player', events);
      else if (command.type === 'item') {
        const {item, mon} = itemTarget(battle, command);
        battle.bag[item.id]--;
        emit(events, 'text', 'player', `对${name(mon)}使用了${item.name}！`, {item: item.id, targetIndex: command.target});
        if (item.kind === 'heal') restoreHp(mon, item.amount, 'player', events);
        else if (item.kind === 'revive') {
          mon.hp = Math.max(1, Math.floor(mon.maxHp / 2)); clearStatus(mon);
          emit(events, 'heal', 'player', `${name(mon)}重新振作起来了！`, {amount: mon.hp, targetIndex: command.target, uid: mon.uid});
        } else if (item.kind === 'cure') {
          clearStatus(mon); emit(events, 'status', 'player', `${name(mon)}的异常状态恢复了！`, {status: null, targetIndex: command.target, uid: mon.uid});
        } else {
          mon.moves.forEach(slot => { slot.pp = Math.min(slot.maxPp, slot.pp + item.amount); });
          emit(events, 'text', 'player', `${name(mon)}的招式PP恢复了！`);
        }
      } else if (command.type === 'ball') {
        const mon = active(battle, 'enemy'), ball = ITEMS[command.ball]; battle.bag[ball.id]--;
        const statusBonus = mon.status === 'sleep' || mon.status === 'freeze' ? 2 : mon.status ? 1.5 : 1;
        const rate = clamp(((3 * mon.maxHp - 2 * mon.hp) / (3 * mon.maxHp)) * ((species(mon.id).catchRate ?? 120) / 255) * ball.rate * statusBonus, 0, 1);
        const caught = random() < rate;
        emit(events, 'capture', 'player', caught ? `成功捕捉了${name(mon)}！` : `${name(mon)}挣脱了${ball.name}！`, {success: caught, ball: ball.id, target: 'enemy', id: mon.id});
        if (caught) {
          battle.caught = mon; resetVolatile(mon); battle.phase = 'caught'; battle.log.push(...events); return events;
        }
      } else if (command.type === 'run') {
        battle.runAttempts++;
        const odds = clamp(.4 + .25 * battleStat(active(battle, 'player'), 'spe') / battleStat(active(battle, 'enemy'), 'spe') + .1 * battle.runAttempts, .1, 1);
        if (random() < odds) {
          battle.phase = 'escaped'; emit(events, 'text', 'player', '成功逃离了战斗！'); battle.log.push(...events); return events;
        }
        emit(events, 'text', 'player', '没能逃掉！');
      }
      performMove(battle, active(battle, 'enemy'), active(battle, 'player'), chooseEnemy(battle, random), 'enemy', random, events);
      announceFaints(battle, events, fainted);
    }
    finishTurn(battle, events, fainted);
    battle.log.push(...events);
    return events;
  }

  const api = Object.freeze({TYPES, MOVES, ITEMS, createMon, start, act, stats, effectiveness, heal, levelUp});
  root.RogueCombat = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
