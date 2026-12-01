/* Browser controller: presentation never decides battle or reward outcomes. */
(function () {
  'use strict';
  var R = RogueRun, C = RogueCombat, D = ROGUE_DATA, A = RogueAudio;
  var KEY = 'mistbound_save_v1', BACKUP = 'mistbound_save_backup_v1';
  var state = { run: null, profile: R.createProfile(), settings: { music: true, sound: true, speed: 1, reducedMotion: false } };
  var view = 'home', modal = null, selectedStarter = 1, busy = false, playback = null, message = '', saveError = '', toastTimer, dexQuery = '';
  var root = document.getElementById('app'), overlays = document.getElementById('overlays');
  var statusNames = { poison: '中毒', burn: '灼伤', paralysis: '麻痹', sleep: '睡眠', freeze: '冰冻', toxic: '剧毒' };
  var nodeNames = { wild: '野外遭遇', trainer: '训练家', elite: '火箭队', event: '未知事件', shop: '友好商店', rest: '宝可梦中心', boss: '首领挑战' };
  var nodeMarks = { wild: '◇', trainer: '⚑', elite: 'R', event: '?', shop: '¥', rest: '+', boss: '◆' };
  var actNames = ['常青之森', '蔚蓝海岸', '石英峰顶'];
  var actDescriptions = ['晨雾笼罩着常青森林。沿着林间小径，寻找异常生态的第一个线索。', '海潮带来了陌生的精灵。火箭队正在海岸收集某种能量。', '信号指向石英山深处。超梦的力量，正在让整片雾境产生共鸣。'];
  function escape(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function species(id) { return D.species[id] || { id: id, name: '未知精灵', types: ['normal'], base: [] }; }
  function sprite(id, cls, back, extra) {
    var sp = species(id), side = back ? 'back' : 'front', animate = cls && cls.includes('battle-sprite') && !state.settings.reducedMotion && sp[back ? 'animatedBack' : 'animatedFront'];
    if (animate) {
      var w = sp[back ? 'animatedBackWidth' : 'animatedFrontWidth'] || 96, h = sp[back ? 'animatedBackHeight' : 'animatedFrontHeight'] || 96;
      return '<span class="pokemon-sprite sprite-frame ' + cls + '" style="--sprite-w:' + (w / 96 * 100) + '%;--sprite-h:' + (h / 96 * 100) + '%"><img class="animated-pokemon" src="rogue/assets/pokemon/' + side + '-animated/' + Number(id) + '.gif" alt="' + escape(sp.name) + '" draggable="false"></span>';
    }
    return '<img class="pokemon-sprite ' + (cls || '') + '" src="rogue/assets/pokemon/' + side + '/' + Number(id) + '.png" alt="' + escape(sp.name) + '" draggable="false" ' + (extra || '') + '>';
  }
  function typeInfo(type) { var t = C.TYPES[type]; return typeof t === 'string' ? { name: t, color: '#87978d' } : (t || { name: type, color: '#87978d' }); }
  function badges(types) { return types.map(function (type) { var t = typeInfo(type); return '<span class="type-badge" style="--type-color:' + escape(t.color || '#87978d') + '">' + escape(t.name || type) + '</span>'; }).join(''); }
  function button(text, action, cls, extra) { return '<button type="button" class="pixel-button ' + (cls || '') + '" data-action="' + action + '" ' + (extra || '') + '>' + text + '</button>'; }
  function hp(mon, cls) { var pct = Math.max(0, Math.min(100, mon.hp / mon.maxHp * 100)); return '<div class="hp-track ' + (cls || '') + (pct < 25 ? ' is-critical' : pct < 50 ? ' is-low' : '') + '" role="meter" aria-label="' + escape(species(mon.id).name) + '生命" aria-valuenow="' + mon.hp + '" aria-valuemin="0" aria-valuemax="' + mon.maxHp + '"><span style="width:' + pct + '%"></span></div>'; }
  function monName(mon) { return species(mon.id).name; }
  function liveRun() { return state.run && !['won', 'lost'].includes(state.run.phase); }
  function availableStarters() { return state.profile.unlocks || [1, 4, 7]; }
  function notify(text, error) {
    var toast = document.getElementById('toast'); toast.textContent = text; toast.className = 'toast is-visible' + (error ? ' is-error' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toast.className = 'toast'; }, error ? 6500 : 3200);
  }
  function save(manual) {
    try {
      var text = R.serialize(state);
      var old = localStorage.getItem(KEY);
      if (old) { try { R.deserialize(old); localStorage.setItem(BACKUP, old); } catch (_) {} }
      localStorage.setItem(KEY, text); saveError = '';
      if (manual) { A.play('save'); notify('冒险已保存在此浏览器。'); }
      return true;
    } catch (error) { saveError = '存档未能写入，请导出备份：' + error.message; notify(saveError, true); return false; }
  }
  function load() {
    try {
      var text = localStorage.getItem(KEY);
      if (text) state = R.deserialize(text);
    } catch (error) { saveError = '本地存档暂时无法读取。可在设置中恢复备份或导入存档。'; notify(saveError, true); }
    state.settings = Object.assign({ music: true, sound: true, speed: 1, reducedMotion: false }, state.settings);
    A.configure(state.settings);
  }
  function header() {
    var run = state.run, active = view === 'game' && run;
    return '<header class="game-header"><button class="brand-lockup" data-action="home" aria-label="返回营地"><span class="brand-ball" aria-hidden="true"></span><span><strong>雾境之旅</strong><small>MISTBOUND · POKÉMON</small></span></button>' +
      '<div class="header-expedition"><span class="eyebrow">' + (active ? 'EXPEDITION ' + String(run.act + 1).padStart(2, '0') : 'A NEW JOURNEY, EVERY TIME') + '</span><span>' + (active ? actNames[run.act] + ' · ' + Math.max(0, run.step + 1) + ' / 8' : '宝可梦 · 像素肉鸽冒险') + '</span></div>' +
      '<div class="header-actions"><span class="save-indicator ' + (saveError ? 'is-error' : '') + '" title="' + escape(saveError || '每次操作后自动保存') + '"><i></i>' + (saveError ? '存档异常' : '本地存档') + '</span><button class="icon-button" data-action="settings" aria-label="打开设置">☷</button></div></header>' +
      '<nav class="game-nav" aria-label="主导航"><button class="nav-tab ' + (view === 'home' ? 'is-active' : '') + '" data-action="home">营地</button>' +
      (run ? '<button class="nav-tab ' + (view === 'game' ? 'is-active' : '') + '" data-action="continue">本次远征</button>' : '') +
      '<button class="nav-tab" data-action="dex">精灵图鉴 <small>' + (state.profile.caught || []).length + ' / ' + Object.keys(D.species).length + '</small></button><button class="nav-tab" data-action="history">冒险手记</button><span class="nav-spacer"></span><button class="nav-tab" data-action="help">玩法指南</button></nav>';
  }
  function home() {
    return '<section class="screen screen-title"><div class="title-hero"><div class="title-scenery" aria-hidden="true"></div><div class="title-grain" aria-hidden="true"></div><div class="title-content"><div class="eyebrow"><span class="tiny-star">✦</span> EVERY JOURNEY TELLS A NEW STORY</div><h1>走进迷雾，<br>遇见<span>你的传说。</span></h1><p class="title-description">带上第一位伙伴，踏入不断变化的雾境。<br>每一次选择，都通向一段独一无二的冒险。</p><div class="title-actions">' +
      (liveRun() ? button('继续远征 <span>→</span>', 'continue', 'is-primary pixel-button--primary') + button('开始新的冒险', 'new', 'is-text') : button('选择初始伙伴 <span>→</span>', 'new', 'is-primary pixel-button--primary')) + '</div><div class="title-meta"><span><i class="status-dot"></i> 本地自动存档</span><span>3 幕旅途</span><span>' + Object.keys(D.species).length + ' 只精灵</span></div></div><div class="title-cast" aria-label="喷火龙、皮卡丘与妙蛙种子在森林中相遇">' + sprite(6, 'hero-pokemon hero-charizard') + sprite(25, 'hero-pokemon hero-pikachu') + sprite(1, 'hero-pokemon hero-bulbasaur') + '<img class="hero-trainer" src="rogue/assets/trainers/leaf/sprite.png" alt="训练家"><span class="pixel-spark spark-one"></span><span class="pixel-spark spark-two"></span><span class="pixel-spark spark-three"></span><span class="scene-caption mono">THE VIRIDIAN WILDS <span>01 — 08</span></span></div></div><div class="journey-strip"><div class="journey-strip-heading"><span class="eyebrow">YOUR EXPEDITION</span><h2>一段旅程，三个未知之境</h2></div>' + actNames.map(function (name, i) { return '<div class="act-preview ' + (i === 0 ? 'is-active' : '') + '"><span class="act-number">0' + (i + 1) + '</span><div><strong>' + name + '</strong><small>' + ['从一片草丛开始', '潮汐藏着新的机遇', '迷雾的尽头，是传说'][i] + '</small></div><span class="act-mark">' + ['♧', '≈', '△'][i] + '</span></div>'; }).join('') + '</div><div class="field-note"><span class="field-note-mark">✦</span><p>大木博士的调查委托：查清关都迷雾的来源，让失散的宝可梦重返家园。</p><span class="mono">NO TWO RUNS ALIKE.</span></div></section>';
  }
  function starters() {
    var unlocked = availableStarters(), sp = species(selectedStarter), cost = unlockCost(selectedStarter);
    return '<section class="screen screen-starters"><div class="section-heading"><div><span class="eyebrow">CHOOSE YOUR PARTNER</span><h1>旅途，从一个伙伴开始。</h1><p>初始伙伴 Lv.8 · 野外捕捉可组成六只队伍 · 收集研究点解锁更多搭档</p></div><span class="resource-badge">研究点 ' + (state.profile.shards || 0) + '</span></div><div class="starter-selection"><div class="starter-grid">' +
      D.starters.map(function (id) { var can = unlocked.includes(id); return '<button class="starter-card ' + (id === selectedStarter ? 'is-selected' : '') + (!can ? ' is-locked' : '') + '" data-action="select-starter" data-id="' + id + '" aria-pressed="' + (id === selectedStarter) + '"><span class="starter-number">NO.' + String(id).padStart(3, '0') + '</span>' + sprite(id) + '<strong>' + escape(species(id).name) + '</strong><div>' + badges(species(id).types) + '</div><small>' + (can ? '可以出发' : unlockCost(id) + ' 研究点解锁') + '</small></button>'; }).join('') + '</div><aside class="starter-preview"><span class="eyebrow">YOUR FIRST PARTNER</span>' + sprite(selectedStarter, 'starter-preview-sprite') + '<h2>' + escape(sp.name) + '</h2><div>' + badges(sp.types) + '</div><p>' + starterDescription(sp) + '</p><label class="field-label" for="seed-input">远征种子 <small>留空随机生成</small></label><input id="seed-input" class="journal-input" placeholder="输入文字，与朋友探索同一路线" maxlength="48" autocomplete="off"><p class="small-note">同一种子生成相同路线。战斗的选择会改变结果。</p>' +
      (unlocked.includes(selectedStarter) ? button('和' + escape(sp.name) + '一起出发 →', 'start', 'is-primary') : button('使用 ' + cost + ' 研究点解锁', 'unlock', 'is-primary', (state.profile.shards || 0) < cost ? 'disabled' : '')) + '</aside></div></section>';
  }
  function unlockCost(id) { var options = R.UNLOCKS || {}; var u = Array.isArray(options) ? options.find(function (v) { return Number(v.id) === Number(id); }) : options[id]; return u && (u.cost || u.price) || (typeof u === 'number' ? u : 15); }
  function starterDescription(sp) { var descriptions = { 1: '草与毒的双属性搭档。持续消耗和回复能力，让漫长的远征更稳妥。', 4: '越战越勇的火焰伙伴。善用属性克制，在进化后释放强大的进攻能力。', 7: '可靠的水属性伙伴。攻守兼备，适合探索未知路线。', 25: '灵活的电属性伙伴。利用速度和麻痹，把握对战节奏。', 133: '充满可能性的伙伴。丰富的进化方向，带来不同的成长路线。' }; return descriptions[sp.id] || '带上这位熟悉的伙伴，尝试不同的队伍组合。捕捉、成长和旅途中的道具会改变每一局。'; }
  function sidebar() {
    var run = state.run;
    if (!run) return '';
    return '<aside class="expedition-sidebar"><section class="sidebar-section trainer-card"><img src="rogue/assets/trainers/leaf/sprite.png" alt="训练家" onerror="this.hidden=true"><div><span class="eyebrow">YOUR EXPEDITION</span><h3>关都调查队</h3><small>第 ' + (run.act + 1) + ' 幕 · ' + Math.max(0, run.step + 1) + ' / 8</small></div></section><section class="sidebar-section"><div class="sidebar-heading"><h3>同行伙伴</h3><span>' + run.party.length + ' / 6</span></div><div class="party-list">' + run.party.map(function (mon, i) { return '<button class="party-member ' + (mon.hp <= 0 ? 'is-fainted' : '') + '" data-action="party" data-index="' + i + '">' + sprite(mon.id, 'party-sprite') + '<div class="party-member-info"><div><strong>' + escape(monName(mon)) + '</strong><small>Lv.' + mon.level + '</small></div>' + hp(mon) + '<small>' + (mon.hp <= 0 ? '无法战斗' : statusNames[mon.status] || mon.hp + ' / ' + mon.maxHp) + '</small></div></button>'; }).join('') + '</div></section><section class="sidebar-section"><div class="sidebar-heading"><h3>随行物资</h3>' + button('打开背包', 'bag', 'is-text') + '</div><div class="resource-grid"><div><span class="resource-icon">¥</span><strong>' + run.money + '</strong><small>旅费</small></div><div><span class="mini-ball"></span><strong>' + ((run.bag.ball || 0) + (run.bag.greatball || 0) + (run.bag.ultraball || 0)) + '</strong><small>精灵球</small></div><div><span class="resource-icon">+</span><strong>' + ((run.bag.potion || 0) + (run.bag.superpotion || 0)) + '</strong><small>伤药</small></div></div></section><section class="sidebar-section"><div class="sidebar-heading"><h3>远征遗物</h3><span>' + run.relics.length + '</span></div>' + (run.relics.length ? '<div class="relic-list">' + run.relics.map(function (id) { var relic = getRelic(id); return '<button class="relic-chip" data-action="relic" data-id="' + escape(id) + '" title="' + escape(relic.description || '') + '"><span>✦</span>' + escape(relic.name) + '</button>'; }).join('') + '</div>' : '<p class="sidebar-note">旅途中的奖励会改变你的战术。</p>') + '</section><footer class="sidebar-footer"><span>SEED</span><code>' + escape(run.seed) + '</code>' + button('保存进度', 'save', 'is-text') + '</footer></aside>';
  }
  function getRelic(id) { var list = R.RELICS || {}; return (Array.isArray(list) ? list.find(function (v) { return v.id === id; }) : list[id]) || { id: id, name: id }; }
  function routeRows(run) {
    var route = run.route, act = Array.isArray(route) ? route[run.act] : route[run.act];
    if (act && act.rows) return act.rows;
    if (Array.isArray(act) && Array.isArray(act[0])) return act;
    if (Array.isArray(act) && act[0] && act[0].nodes) return act.map(function (row) { return row.nodes; });
    var nodes = Array.isArray(act) ? act : (act && act.nodes || []), rows = [];
    nodes.forEach(function (node) { (rows[node.row] || (rows[node.row] = [])).push(node); });
    return rows;
  }
  function runStrip() {
    var run = state.run;
    return '<section class="run-strip" aria-label="远征状态"><div class="run-resource-row"><span>第 ' + (run.act + 1) + ' 幕 · ' + actNames[run.act] + '</span><button data-action="bag" aria-label="打开随行背包"><span>¥ ' + run.money + '</span><span class="mini-ball"></span>' + ((run.bag.ball || 0) + (run.bag.greatball || 0) + (run.bag.ultraball || 0)) + '</button></div><div class="run-party-row">' + run.party.map(function (mon, index) { return '<button class="run-party-chip ' + (mon.hp <= 0 ? 'is-fainted' : '') + '" data-action="party" data-index="' + index + '" aria-label="查看' + escape(monName(mon)) + '状态">' + sprite(mon.id) + hp(mon) + '<small>Lv.' + mon.level + '</small></button>'; }).join('') + Array.from({ length: 6 - run.party.length }, function () { return '<span class="run-party-chip is-empty"><span class="empty-pokeball"></span></span>'; }).join('') + '</div>' + (run.relics.length ? '<div class="run-relic-row">' + run.relics.map(function (id) { return '<button data-action="relic" data-id="' + id + '">✦ ' + escape(getRelic(id).name) + '</button>'; }).join('') + '</div>' : '') + '</section>';
  }
  function gameHud() {
    var run = state.run;
    return '<header class="game-hud"><button class="hud-menu-button" data-action="journal-menu" aria-label="打开冒险菜单"><span class="brand-ball"></span></button><div class="hud-region"><strong>' + actNames[run.act] + '</strong><small>第' + (run.act + 1) + '幕 · ' + Math.max(0, run.step + 1) + '/8</small></div><button class="hud-bag" data-action="bag" aria-label="打开随行背包"><span>¥ ' + run.money + '</span><span><i class="mini-ball"></i> ' + ((run.bag.ball || 0) + (run.bag.greatball || 0) + (run.bag.ultraball || 0)) + '</span></button><button class="hud-menu-button" data-action="settings" aria-label="打开设置">☷</button></header>';
  }
  function exploration() {
    var run = state.run;
    return '<section class="screen screen-explore"><div class="exploration-scene"><div id="overworld"><p class="world-loading">正在穿过迷雾…</p></div><div class="world-region-badge"><span>' + ['林间薄雾', '潮汐微风', '山巅飞雪'][run.act] + '</span><button data-action="help" aria-label="查看地图玩法">?</button></div><div class="explore-hint"><span class="mini-ball"></span> 点击前方地点，和伙伴一起出发</div></div><div class="explore-dock"><div class="explore-party">' + run.party.map(function (mon, index) { return '<button class="dock-partner ' + (mon.hp <= 0 ? 'is-fainted' : '') + '" data-action="party" data-index="' + index + '" aria-label="查看' + escape(monName(mon)) + '状态">' + sprite(mon.id) + hp(mon) + '</button>'; }).join('') + Array.from({ length: 6 - run.party.length }, function () { return '<span class="dock-partner is-empty"><span class="empty-pokeball"></span></span>'; }).join('') + '</div><button class="dock-pack" data-action="bag" aria-label="打开背包">▣<small>行囊</small></button></div></section>';
  }
  function route() {
    var run = state.run, rows = routeRows(run), options = R.choices(run), available = options.map(function (node) { return node.id; }), paths = '';
    rows.forEach(function (row, i) { if (!rows[i + 1]) return; row.forEach(function (node) { rows[i + 1].forEach(function (next) { if (Math.abs(node.lane - next.lane) <= 1) paths += '<path d="M ' + (64.8 + node.lane * 115.2) + ' ' + (60 + i * 104) + ' L ' + (64.8 + next.lane * 115.2) + ' ' + (60 + (i + 1) * 104) + '" class="' + ((run.visited || []).includes(node.id) && ((run.visited || []).includes(next.id) || available.includes(next.id)) ? 'is-traveled' : '') + '" />'; }); }); });
    return '<section class="screen screen-route"><div class="section-heading"><div><span class="eyebrow">CHAPTER ' + String(run.act + 1).padStart(2, '0') + ' / 03</span><h1>' + actNames[run.act] + '</h1><p>' + actDescriptions[run.act] + '</p></div><span class="chapter-seal">' + ['森', '海', '峰'][run.act] + '</span></div><div class="route-legend">' + Object.keys(nodeNames).map(function (type) { return '<span><i class="node-key node-key-' + type + '">' + nodeMarks[type] + '</i>' + nodeNames[type] + '</span>'; }).join('') + '</div><div class="route-scroll"><div class="route-map route-map-portrait"><svg class="route-connections" viewBox="0 0 360 860" preserveAspectRatio="none" aria-hidden="true">' + paths + '</svg>' + rows.map(function (row, i) { return '<span class="route-step" style="top:' + (53 + i * 104) + 'px">' + String(i + 1).padStart(2, '0') + '</span>' + row.map(function (node) { var done = node.done, can = available.includes(node.id); return '<button class="route-node route-node--' + node.type + ' ' + (can ? 'is-active' : done ? 'is-complete' : 'is-locked') + '" style="--x:' + (18 + node.lane * 32) + '%;--y:' + (60 + i * 104) + 'px" data-action="node" data-id="' + escape(node.id) + '" ' + (!can ? 'disabled' : '') + ' aria-label="第' + (i + 1) + '站 ' + ['左路', '中路', '右路'][node.lane] + ' ' + escape(node.label || nodeNames[node.type]) + '"><span class="node-symbol">' + (done ? '✓' : nodeMarks[node.type]) + '</span><small>' + escape(node.label || nodeNames[node.type]) + '</small></button>'; }).join(''); }).join('') + '</div></div><div class="route-footnote"><span class="map-compass">N<br>✧</span><p><strong>点击发光地点，向下探索。</strong><br>生命与 PP 会保留到下一场战斗。中心与商店能为旅途补给。</p></div></section>';
  }
  function battle() {
    var run = state.run, b = playback || run.battle;
    if (!b) return '<section class="screen"><p>正在整理战斗结果…</p></section>';
    var pm = b.player[b.pi], em = b.enemies[b.ei], force = b.phase === 'switch', can = !busy && b.phase === 'command';
    var scene = ['forest', 'coast', 'summit'][run.act], trainer = b.trainer && (b.trainer.name || b.trainer) || (b.kind === 'wild' ? '野生宝可梦' : b.kind === 'boss' ? '首领挑战' : '训练家对战');
    return '<section class="screen screen-battle"><div class="battle-topline"><div><span class="eyebrow">' + (b.kind === 'boss' ? 'BOSS ENCOUNTER' : b.kind === 'wild' ? 'WILD ENCOUNTER' : 'TRAINER BATTLE') + '</span><strong>' + escape(trainer) + '</strong></div><span class="turn-counter">TURN ' + String(b.turn + 1).padStart(2, '0') + '</span></div><div class="battle-stage biome-' + scene + '" data-biome="' + scene + '"><div class="battle-weather" aria-hidden="true"></div><div class="battle-hud battle-hud--enemy"><div class="hud-name"><strong>' + escape(monName(em)) + '</strong><span>Lv.' + em.level + '</span></div><div class="hud-types">' + badges(species(em.id).types) + (em.status ? '<span class="status-tag">' + statusNames[em.status] + '</span>' : '') + '</div>' + hp(em) + '<div class="hud-footer"><span>' + (b.catchable ? '可以捕捉' : '训练家的宝可梦') + '</span><div class="team-pips">' + b.enemies.map(function (m) { return '<i class="' + (m.hp > 0 ? 'is-alive' : '') + '"></i>'; }).join('') + '</div></div></div><div class="battle-platform battle-platform--enemy"></div>' + sprite(em.id, 'battle-sprite battle-sprite--enemy', false) + '<div class="battle-platform battle-platform--player"></div>' + sprite(pm.id, 'battle-sprite battle-sprite--player', true) + '<div class="battle-hud battle-hud--player"><div class="hud-name"><strong>' + escape(monName(pm)) + '</strong><span>Lv.' + pm.level + '</span></div><div class="hud-types">' + badges(species(pm.id).types) + (pm.status ? '<span class="status-tag">' + statusNames[pm.status] + '</span>' : '') + '</div>' + hp(pm) + '<div class="hud-footer"><span>HP ' + pm.hp + ' / ' + pm.maxHp + '</span><div class="team-pips">' + b.player.map(function (m) { return '<i class="' + (m.hp > 0 ? 'is-alive' : '') + '"></i>'; }).join('') + '</div></div></div><div class="battle-effects" aria-hidden="true"></div></div><div class="battle-dialogue" role="status"><span class="dialogue-arrow">▶</span><div><p id="battle-message">' + escape(message || (force ? '选择下一位伙伴上场。' : monName(pm) + '正在等待你的指令。')) + '</p><small>' + (busy ? '战斗进行中…' : force ? '当前伙伴无法战斗，需要换上健康的精灵。' : '选择招式 · 数字键 1–4 快速操作') + '</small></div>' + button('战报', 'battle-log', 'is-text') + '</div><div class="battle-command-area">' +
      (force ? '<div class="forced-switch"><h3>派谁上场？</h3><div class="switch-grid">' + b.player.map(function (mon, i) { return button(sprite(mon.id) + '<span>' + escape(monName(mon)) + ' Lv.' + mon.level + '<small>HP ' + mon.hp + ' / ' + mon.maxHp + '</small></span>', 'switch', '', 'data-index="' + i + '" ' + (mon.hp <= 0 || i === b.pi || busy ? 'disabled' : '')); }).join('') + '</div></div>' : '<div class="move-grid">' + pm.moves.map(function (slot, i) { var m = C.MOVES[slot.id] || {}, mult = C.effectiveness(m.type || 'normal', species(em.id).types), typ = typeInfo(m.type || 'normal'); return '<button class="move-button" data-action="move" data-index="' + i + '" style="--type-color:' + (typ.color || '#a8b8b0') + '" ' + (!can || slot.pp <= 0 && pm.moves.some(function (s) { return s.pp > 0; }) ? 'disabled' : '') + '><span class="move-key">' + (i + 1) + '</span><div class="move-main"><strong>' + escape(m.name || slot.id) + '</strong><span>' + escape(typ.name) + ' · ' + (m.category === 'status' ? '变化' : '威力 ' + (m.power || '—')) + '</span></div><div class="move-meta"><strong>' + slot.pp + ' / ' + slot.maxPp + '</strong><small>' + (m.category === 'status' ? '状态招式' : mult >= 2 ? '效果绝佳 ×' + mult : mult === 0 ? '没有效果' : mult < 1 ? '效果不佳 ×' + mult : 'PP') + '</small></div></button>'; }).join('') + '</div><div class="battle-actions">' + button('<span class="mini-ball"></span> 捕捉', 'balls', '', !can || !b.catchable ? 'disabled' : '') + button('⇄ 更换伙伴', 'switch-menu', '', !can ? 'disabled' : '') + button('+ 使用道具', 'bag', '', !can ? 'disabled' : '') + button('撤退', 'flee', 'is-text', !can || b.kind !== 'wild' ? 'disabled' : '') + '</div>') + '</div></section>';
  }
  function itemIcon(id, cls) { return '<img class="item-sprite ' + (cls || '') + '" src="rogue/assets/objects/items/' + escape(id) + '.png" alt="' + escape((C.ITEMS[id] || R.RELICS[id] || {}).name || id) + '" draggable="false">'; }
  function portrait(id, cls) { return '<img class="encounter-portrait ' + (cls || '') + '" src="rogue/assets/objects/portraits/' + id + '.png" alt="旅途中的训练家" draggable="false">'; }
  function reward() {
    var run = state.run;
    return '<section class="screen screen-reward"><div class="victory-scene biome-' + ['forest', 'coast', 'summit'][run.act] + '"><div class="victory-shine"></div>' + sprite(run.party.find(function (m) { return m.hp > 0; }).id, 'victory-partner') + '<span class="victory-ribbon">旅途告捷</span></div><div class="reward-heading"><h1>带上一份新的力量</h1><p>选择一份旅途赠礼</p></div><div class="reward-grid">' + run.rewards.map(function (r, i) { return '<button class="reward-choice" data-action="reward" data-index="' + i + '"><span class="reward-index">0' + (i + 1) + '</span><span class="reward-art">' + itemIcon(r.type === 'relic' ? r.relic : r.type === 'growth' ? 'rare-candy' : r.type === 'money' ? 'coin-case' : 'potion') + '</span><small>' + (r.type === 'relic' ? '远征遗物' : r.type === 'growth' ? '伙伴成长' : '旅途补给') + '</small><h2>' + escape(r.name) + '</h2><p>' + escape(r.description) + '</p><span class="reward-select">收下 →</span></button>'; }).join('') + '</div></section>';
  }
  function eventScreen() {
    var event = state.run.event || {}, npc = event.id === 'research' ? 'oak' : event.id === 'cache' ? 'rocket' : event.id === 'spring' ? 'nurse' : 'brock';
    return '<section class="screen screen-event"><div class="event-scene biome-' + ['forest', 'coast', 'summit'][state.run.act] + '"><span class="scene-motes" aria-hidden="true">✦　✧　✦</span>' + portrait(npc) + sprite(state.run.party[0].id, 'event-partner') + '</div><div class="event-copy"><span class="eyebrow">旅途奇遇</span><h1>' + escape(event.name || event.title || '林间的相遇') + '</h1><p>' + escape(event.description || event.text || '') + '</p><div class="event-options">' + (event.options || event.choices || []).map(function (choice, i) { return '<button class="event-choice" data-action="event" data-index="' + i + '"><span>0' + (i + 1) + '</span><div><strong>' + escape(choice.name || choice.label || choice.text || '') + '</strong><small>' + escape(choice.description || choice.desc || '') + '</small></div><span>→</span></button>'; }).join('') + '</div></div></section>';
  }
  function itemInfo(id) { return C.ITEMS[id] || R.ITEMS[id] || { id: id, name: id, description: '' }; }
  function shop() {
    var run = state.run, stock = run.shop && (run.shop.stock || run.shop) || ['potion', 'superpotion', 'revive', 'fullheal', 'ether', 'ball', 'greatball', 'ultraball'];
    if (!Array.isArray(stock)) stock = Object.keys(stock);
    return '<section class="screen screen-shop"><div class="section-heading"><div><span class="eyebrow">POKÉ MART · TRAVEL SUPPLIES</span><h1>为下一段路做准备。</h1><p>补充精灵球和药品。道具可在背包中对指定伙伴使用。</p></div><span class="resource-badge">¥ ' + run.money + '</span></div><div class="bag-grid shop-grid">' + stock.map(function (entry) { var id = typeof entry === 'string' ? entry : entry.id || entry.item, it = itemInfo(id), price = typeof entry === 'object' && entry.price || it.price || 100; return '<article class="bag-item"><span class="item-art">' + itemIcon(id) + '</span><div><h3>' + escape(it.name) + '</h3><p>' + escape(it.description || it.desc || '') + '</p><small>持有 ' + (run.bag[id] || 0) + '</small></div>' + button('¥ ' + price + ' 购买', 'buy', 'is-light', 'data-id="' + id + '" ' + (run.money < price ? 'disabled' : '')) + '</article>'; }).join('') + '</div><div class="screen-actions">' + button('整理好行囊，继续前进 →', 'leave', 'is-primary') + '</div></section>';
  }
  function rest() {
    return '<section class="screen screen-rest"><div class="rest-art"><span class="center-sign">+</span>' + portrait('nurse', 'rest-nurse') + sprite(113, 'rest-pokemon') + '<div class="rest-sparkles" aria-hidden="true">✧　✦　✧</div></div><div class="reward-heading"><span class="eyebrow">POKÉMON CENTER</span><h1>歇一会儿吧，训练家。</h1><p>旅途很长。给伙伴们恢复状态，或者一起进行一次特别训练。</p></div><div class="rest-options">' + button('<strong>安心休息</strong><span>全队恢复生命、PP 与异常状态</span>', 'rest', 'rest-choice', 'data-id="heal"') + button('<strong>特别训练</strong><span>用休息机会提升全队等级</span>', 'rest', 'rest-choice', 'data-id="train"') + '</div></section>';
  }
  function capture() {
    var mon = state.run.pendingCapture;
    if (!mon) return '<section class="screen"><p>正在整理伙伴…</p></section>';
    return '<section class="screen screen-capture"><div class="reward-heading"><span class="eyebrow">A NEW COMPANION</span>' + sprite(mon.id, 'captured-sprite') + '<h1>' + escape(monName(mon)) + '想加入队伍！</h1><p>队伍已经有六位伙伴。选择一位替换，或者让新伙伴回到野外。图鉴记录会保留。</p></div><div class="switch-grid">' + state.run.party.map(function (p, i) { return button(sprite(p.id) + '<span>替换' + escape(monName(p)) + '<small>Lv.' + p.level + ' · HP ' + p.hp + '/' + p.maxHp + '</small></span>', 'replace', '', 'data-index="' + i + '"'); }).join('') + '</div><div class="screen-actions">' + button('放归野外', 'replace', 'is-text', 'data-index="-1"') + '</div></section>';
  }
  function ending() {
    var run = state.run, win = run.phase === 'won';
    return '<section class="screen screen-ending"><span class="eyebrow">' + (win ? 'THE MIST HAS LIFTED' : 'EVERY END IS A NEW BEGINNING') + '</span><h1>' + (win ? '迷雾散去，旅途未完。' : '先回营地，下一次再出发。') + '</h1><p>' + (win ? '超梦逐渐平静下来。被扰乱的生态终于恢复了秩序，大木博士正等着听你的冒险故事。' : '你和伙伴平安回到了营地。这一路获得的图鉴与研究记录已经保存，每次尝试都会让下一场冒险有所不同。') + '</p><div class="ending-team">' + run.party.map(function (m) { return '<div>' + sprite(m.id) + '<strong>' + escape(monName(m)) + '</strong><small>Lv.' + m.level + '</small></div>'; }).join('') + '</div><div class="ending-stats"><div><strong>' + (run.visited || []).length + '</strong><span>探索地点</span></div><div><strong>' + run.relics.length + '</strong><span>远征遗物</span></div><div><strong>' + (state.profile.shards || 0) + '</strong><span>累计研究点</span></div></div><div class="screen-actions">' + button('开启下一次冒险 →', 'new', 'is-primary') + button('回到营地', 'home', 'is-light') + '</div></section>';
  }
  function render() {
    document.body.classList.toggle('reduced-motion', !!state.settings.reducedMotion);
    document.body.dataset.screen = view === 'game' && state.run ? (playback ? 'battle' : state.run.phase) : view;
    var content;
    if (view === 'home') content = home();
    else if (view === 'starters') content = starters();
    else if (!state.run) { view = 'home'; content = home(); }
    else if (playback || state.run.phase === 'battle') content = battle();
    else content = ({ map: window.MistWorld ? exploration : route, reward: reward, event: eventScreen, shop: shop, rest: rest, capture: capture, won: ending, lost: ending }[state.run.phase] || route)();
    if (window.MistWorld) window.MistWorld.destroy();
    if (window.MistFX) window.MistFX.destroy();
    var immersive = view === 'game' && window.MistWorld, exploring = immersive && state.run.phase === 'map' && !playback;
    root.innerHTML = '<div class="mist-app ' + (immersive ? 'is-game-world' : '') + '">' + (immersive ? gameHud() : header()) + (view === 'game' && !exploring ? runStrip() : '') + '<div class="game-layout is-portrait"><main class="main-board" id="main-content">' + content + '</main></div>' + (immersive ? '' : '<footer class="app-footer"><span>POKÉMON · MISTBOUND</span><span>本地单人 · 自动保存</span>' + button('素材来源', 'credits', 'is-text') + '</footer>') + '</div>';
    if (exploring) window.MistWorld.mount(document.getElementById('overworld'), { act: state.run.act, step: state.run.step, currentNode: state.run.currentNode, rows: routeRows(state.run), available: R.choices(state.run), party: state.run.party, seed: state.run.seed, reducedMotion: state.settings.reducedMotion, onSelect: function (id) { dispatch('node', { id: id }); } });
    var battleStage = root.querySelector('.battle-stage');
    if (window.MistFX && battleStage) window.MistFX.mount(battleStage, state.settings);
    var screenKey = view + ':' + (view === 'game' ? (playback ? 'battle' : state.run.phase) : '');
    if (screenKey !== render.lastScreen) {
      window.scrollTo(0, 0);
      if (view === 'game' && state.run.phase === 'map' && state.run.step >= 0) {
        var nextNode = root.querySelector('.route-node.is-active');
        if (nextNode) nextNode.scrollIntoView({ block: 'center' });
      }
    }
    render.lastScreen = screenKey;
    A.setScene(view === 'game' && (playback || state.run && state.run.phase === 'battle') ? ((playback || state.run.battle).kind === 'boss' ? 'boss' : 'battle') : view === 'game' ? 'route' : 'home');
    renderModal();
  }
  function showModal(kind, extra) { modal = Object.assign({ kind: kind }, extra || {}); renderModal(); var focus = overlays.querySelector('button, input, select'); if (focus) focus.focus(); }
  function closeModal() { modal = null; renderModal(); }
  function renderModal() {
    if (!modal) { overlays.innerHTML = ''; return; }
    var title = '', body = '', actions = '', run = state.run;
    if (modal.kind === 'journal-menu') {
      title = '冒险菜单';
      body = '<div class="adventure-menu">' + button('◉ 同行伙伴', 'party', 'is-light') + button('▣ 随行背包', 'bag', 'is-light') + button('▤ 精灵图鉴', 'dex', 'is-light') + button('✦ 旅途遗物', 'relics', 'is-light') + button('⌂ 返回营地', 'home', 'is-light') + button('? 玩法指南', 'help', 'is-light') + button('☷ 设置与存档', 'settings', 'is-light') + button('素材来源', 'credits', 'is-text') + '</div>';
    } else if (modal.kind === 'relics') {
      title = '远征遗物';
      body = run.relics.length ? '<div class="relic-collection">' + run.relics.map(function (id) { var relic = getRelic(id); return '<article><img class="item-sprite" src="rogue/assets/objects/items/' + id + '.png" alt="' + escape(relic.name) + '"><div><h3>' + escape(relic.name) + '</h3><p>' + escape(relic.description) + '</p></div></article>'; }).join('') + '</div>' : '<p>在战斗奖励和旅途事件中收集遗物，为队伍带来新的战术。</p>';
    } else if (modal.kind === 'settings') {
      title = '设置与存档';
      body = '<div class="settings-grid"><label><span>背景音乐</span><input type="checkbox" data-setting="music" ' + (state.settings.music ? 'checked' : '') + '></label><label><span>战斗音效</span><input type="checkbox" data-setting="sound" ' + (state.settings.sound ? 'checked' : '') + '></label><label><span>减少动画</span><input type="checkbox" data-setting="reducedMotion" ' + (state.settings.reducedMotion ? 'checked' : '') + '></label><label><span>战斗播放速度</span><select data-setting="speed" aria-label="战斗播放速度"><option value="1" ' + (state.settings.speed === 1 ? 'selected' : '') + '>标准</option><option value="2" ' + (state.settings.speed === 2 ? 'selected' : '') + '>快速</option><option value="3" ' + (state.settings.speed === 3 ? 'selected' : '') + '>极速</option></select></label></div><div class="save-tools"><h3>把冒险带走</h3><p>存档保存在当前浏览器。更换浏览器或清理数据之前，请导出备份。</p><div class="screen-actions">' + button('导出存档', 'export', 'is-light') + '<label class="pixel-button is-light file-button">导入存档<input type="file" id="import-save" accept="application/json,.json" hidden></label>' + button('恢复上一次备份', 'restore', 'is-text') + '</div>' + (saveError ? '<p class="error-message">' + escape(saveError) + '</p>' : '') + '</div>';
      actions = button('保存设置', 'close', 'is-primary') + (liveRun() ? button('结束本次远征', 'abandon-confirm', 'is-danger') : '');
    } else if (modal.kind === 'help') {
      title = '给新训练家的旅行手册';
      body = '<ol class="guide-list"><li><strong>挑一个伙伴。</strong>从三只关都御三家开始，捕捉和研究点可解锁更多初始伙伴。</li><li><strong>读懂岔路。</strong>每幕有八个地点，发光的节点可以前往。森林、海岸、峰顶各有一位首领。</li><li><strong>组建六只队伍。</strong>把野生精灵打到低血量，配合异常状态提高捕获率。满队时可以替换伙伴。</li><li><strong>注意消耗。</strong>生命和 PP 不会在普通战斗后全部恢复。中心、药品和遗物能帮助你走得更远。</li><li><strong>围绕遗物构筑。</strong>属性强化、回复与暴击遗物可以叠加形成战术，奖励每次只能三选一。</li><li><strong>失败也有收获。</strong>全队倒下结束本局，图鉴和研究点永久保留；击败最终超梦完成本次远征。</li></ol><div class="guide-controls"><strong>操作</strong><p>鼠标或触摸选择 · 1–4 选择招式/奖励 · Esc 关闭弹窗 · Tab 切换焦点</p></div>';
    } else if (modal.kind === 'dex') {
      title = '精灵图鉴 · ' + (state.profile.caught || []).length + ' / ' + Object.keys(D.species).length;
      body = '<label class="field-label" for="dex-search">搜索名称、编号或属性</label><input id="dex-search" class="journal-input" value="' + escape(dexQuery) + '" placeholder="例如：皮卡丘、25、电"><div class="dex-grid">' + dexEntries() + '</div>';
    } else if (modal.kind === 'history') {
      title = '冒险手记';
      var history = state.profile.history || [];
      body = '<div class="journal-stats"><div><strong>' + (state.profile.runs || 0) + '</strong><small>完成远征</small></div><div><strong>' + (state.profile.wins || 0) + '</strong><small>通关</small></div><div><strong>' + (state.profile.shards || 0) + '</strong><small>研究点</small></div></div>' + (history.length ? '<div class="history-list">' + history.slice().reverse().map(function (h) { return '<article><strong>' + (h.won || h.result === 'won' || h.outcome === 'won' ? '迷雾散去 · 通关' : '回到营地') + '</strong><span>' + escape(h.seed || '') + '</span><small>' + escape(h.nodes || h.steps || h.visited || '') + ' 个地点</small></article>'; }).join('') + '</div>' : '<p class="empty-note">第一段故事，还在等你出发。</p>');
    } else if (modal.kind === 'party' || modal.kind === 'switch') {
      title = modal.kind === 'switch' ? '选择上场伙伴' : '同行伙伴';
      body = '<div class="party-detail-grid">' + run.party.map(function (mon, i) { var stats = C.stats(mon); return '<article class="party-detail-card">' + sprite(mon.id) + '<div><h3>' + escape(monName(mon)) + '<small> Lv.' + mon.level + '</small></h3>' + badges(species(mon.id).types) + hp(mon) + '<small>HP ' + mon.hp + ' / ' + mon.maxHp + (mon.status ? ' · ' + statusNames[mon.status] : '') + '</small></div><div class="stat-grid"><span>攻击 <b>' + stats.atk + '</b></span><span>防御 <b>' + stats.def + '</b></span><span>特攻 <b>' + stats.spa + '</b></span><span>特防 <b>' + stats.spd + '</b></span><span>速度 <b>' + stats.spe + '</b></span></div><div class="mon-moves">' + mon.moves.map(function (s) { return '<span>' + escape((C.MOVES[s.id] || {}).name || s.id) + '<small>' + s.pp + '/' + s.maxPp + '</small></span>'; }).join('') + '</div>' + (modal.kind === 'switch' ? button('派出', 'switch', 'is-primary', 'data-index="' + i + '" ' + (mon.hp <= 0 || i === run.battle.pi ? 'disabled' : '')) : run.phase !== 'battle' && i > 0 ? button('设为首发', 'lead', 'is-light', 'data-index="' + i + '" ' + (mon.hp <= 0 ? 'disabled' : '')) : '') + '</article>'; }).join('') + '</div>';
    } else if (modal.kind === 'bag' || modal.kind === 'balls') {
      title = modal.kind === 'balls' ? '选择精灵球' : '随行背包';
      body = '<div class="bag-grid">' + Object.keys(run.bag).filter(function (id) { return run.bag[id] > 0 && (modal.kind !== 'balls' || /ball/.test(id)); }).map(function (id) { var it = itemInfo(id), isBall = /ball/.test(id); return '<article class="bag-item"><span class="item-art">' + itemIcon(id) + '</span><div><h3>' + escape(it.name) + ' ×' + run.bag[id] + '</h3><p>' + escape(it.description || it.desc || '') + '</p></div>' + button(isBall ? '投掷' : '使用', isBall ? 'throw' : 'item-target', 'is-light', 'data-id="' + id + '" ' + (isBall && (!run.battle || !run.battle.catchable || run.phase !== 'battle') ? 'disabled' : '')) + '</article>'; }).join('') + '</div>';
    } else if (modal.kind === 'item-target') {
      title = '对谁使用' + itemInfo(modal.item).name + '？';
      body = '<div class="switch-grid">' + run.party.map(function (mon, i) { return button(sprite(mon.id) + '<span>' + escape(monName(mon)) + '<small>HP ' + mon.hp + '/' + mon.maxHp + '</small></span>', 'item-use', '', 'data-index="' + i + '" data-id="' + modal.item + '"'); }).join('') + '</div>';
    } else if (modal.kind === 'battle-log') {
      title = '战斗记录'; var b = playback || run.battle;
      body = '<ol class="battle-log">' + (b && b.log || []).slice(-60).map(function (e) { return '<li>' + escape(typeof e === 'string' ? e : e.text || '') + '</li>'; }).join('') + '</ol>';
    } else if (modal.kind === 'relic') {
      var relic = getRelic(modal.id); title = relic.name; body = '<div class="relic-description"><span>✦</span><p>' + escape(relic.description || relic.desc) + '</p></div>';
    } else if (modal.kind === 'credits') {
      title = '关于这场冒险'; body = '<p>本作是本地单人宝可梦同人肉鸽，采用原创分支剧情与远征规则。</p><p>精灵像素素材与物种资料来自 PokeAPI；场景与训练家素材来源见项目中的素材清单。宝可梦角色及相关图片权利属于其各自权利人，素材并非本项目原创。</p><p>音乐与音效由本地合成器生成。游戏使用本地文件，无账号、广告或在线服务。</p><p><a href="rogue/ASSETS.md" target="_blank" rel="noopener">查看精灵素材来源</a> · <a href="classic.html" target="_blank" rel="noopener">打开保留的旧版</a></p>';
    } else if (modal.kind === 'confirm') {
      title = modal.title; body = '<p>' + escape(modal.text) + '</p>'; actions = button('取消', 'close', 'is-light') + button(modal.confirmText || '确认', modal.confirmAction, 'is-primary');
    }
    overlays.innerHTML = '<div class="modal-backdrop"><section class="journal-modal ' + (modal.kind === 'dex' || modal.kind === 'party' ? 'is-wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><span class="eyebrow">TRAVEL JOURNAL</span><h2 id="modal-title">' + escape(title) + '</h2></div><button class="icon-button" data-action="close" aria-label="关闭弹窗">×</button></div><div class="modal-body">' + body + '</div><div class="modal-actions">' + (actions || button('收好手册', 'close', 'is-primary')) + '</div></section></div>';
  }
  function dexEntries() {
    var query = dexQuery.trim().toLowerCase(), caught = state.profile.caught || [], seen = state.profile.seen || [];
    return Object.keys(D.species).map(Number).filter(function (id) { var s = species(id); return !query || s.name.toLowerCase().includes(query) || String(id) === query || s.types.some(function (t) { return typeInfo(t).name.includes(query); }); }).map(function (id) { var s = species(id); return '<article class="dex-entry ' + (caught.includes(id) ? 'is-caught' : seen.includes(id) ? 'is-seen' : 'is-unknown') + '"><small>NO.' + String(id).padStart(3, '0') + '</small>' + sprite(id) + '<strong>' + escape(s.name) + '</strong><div>' + badges(s.types) + '</div><span>' + (caught.includes(id) ? '已收集' : seen.includes(id) ? '已遇见' : '未遇见') + '</span></article>'; }).join('');
  }
  function report(events) { var list = Array.isArray(events) ? events : events && events.events || []; var messages = list.map(function (e) { return typeof e === 'string' ? e : e.text; }).filter(Boolean); if (messages.length) notify(messages.slice(-2).join(' ')); }
  async function battleCommand(command) {
    if (busy) return;
    var b = JSON.parse(JSON.stringify(state.run.battle));
    try {
      var events = R.act(state.run, command, state.profile);
      if (!Array.isArray(events)) events = events && events.events || [];
      if (events.some(function (e) { return e.type === 'error'; })) { report(events); return; }
      modal = null; playback = b; busy = true; save(false); render();
      for (var i = 0; i < events.length; i++) {
        var e = events[i];
        applyPlaybackEvent(e);
        if (e.text) { message = e.text; var text = document.getElementById('battle-message'); if (text) text.textContent = e.text; }
        var effectTime = animateEvent(e) || 0;
        var delay = e.type === 'attack' ? 310 : e.type === 'damage' ? 190 : e.type === 'capture' ? 500 : e.type === 'text' ? 160 : 100;
        await new Promise(function (resolve) { setTimeout(resolve, Math.max(effectTime, state.settings.reducedMotion ? 25 : delay / state.settings.speed)); });
      }
      if (state.run.phase === 'won') A.play('victory');
      if (state.run.phase === 'lost') A.play('defeat');
    } catch (error) { notify(error.message, true); }
    finally { busy = false; playback = null; message = ''; render(); }
  }
  function applyPlaybackEvent(e) {
    if (!playback) return;
    var side = e.side === 'enemy' ? 'enemy' : 'player', team = side === 'enemy' ? playback.enemies : playback.player;
    var index = Number.isInteger(e.targetIndex) ? e.targetIndex : (side === 'enemy' ? playback.ei : playback.pi);
    var mon = e.uid ? team.find(function (m) { return m.uid === e.uid; }) : team[index];
    if (e.type === 'switch') {
      if (side === 'enemy') playback.ei = e.index; else playback.pi = e.index;
      render(); return;
    }
    if (!mon) return;
    if (e.type === 'damage') mon.hp = Math.max(0, mon.hp - e.amount);
    if (e.type === 'heal') mon.hp = Math.min(mon.maxHp, mon.hp + e.amount);
    if (e.type === 'status' && (e.status === null || statusNames[e.status])) mon.status = e.status;
    if (e.type === 'faint') {
      mon.hp = 0;
      var fainted = root.querySelector('.battle-sprite--' + side); if (fainted && !window.MistFX) { fainted.style.transition = 'opacity .25s, filter .25s'; fainted.style.opacity = '0'; }
    }
    if (e.type === 'capture' && e.success && !window.MistFX) { var caught = root.querySelector('.battle-sprite--enemy'); if (caught) caught.style.opacity = '0'; }
    var active = side === 'enemy' ? playback.enemies[playback.ei] : playback.player[playback.pi];
    if (active.uid === mon.uid && ['damage', 'heal', 'faint'].includes(e.type)) {
      var hud = root.querySelector('.battle-hud--' + side), pct = mon.hp / mon.maxHp * 100;
      if (hud) {
        var bar = hud.querySelector('.hp-track'); bar.setAttribute('aria-valuenow', mon.hp);
        bar.classList.toggle('is-critical', pct < 25); bar.classList.toggle('is-low', pct >= 25 && pct < 50);
        bar.querySelector('span').style.width = pct + '%';
        if (side === 'player') hud.querySelector('.hud-footer > span').textContent = 'HP ' + mon.hp + ' / ' + mon.maxHp;
      }
    }
  }
  function animateEvent(e) {
    if (window.MistFX) {
      if (e.type === 'attack') A.play(e.moveType || 'hit');
      else if (e.type === 'damage') A.play('hit');
      else if (e.type === 'heal') A.play('heal');
      else if (e.type === 'capture') A.play('capture');
      else if (e.type === 'evolution') A.play('evolve');
      return window.MistFX.play(e);
    }
    if (state.settings.reducedMotion) return 0;
    var side = e.side === 'enemy' ? 'enemy' : 'player', targetSide = e.target === 'player' || e.target === 'enemy' ? e.target : side;
    if (e.type === 'attack') {
      A.play(e.moveType || e.typeId || 'hit');
      var img = root.querySelector('.battle-sprite--' + side); if (img) { img.classList.remove('is-attacking'); void img.offsetWidth; img.classList.add('is-attacking'); }
      var fx = root.querySelector('.battle-effects'); if (fx) { var orb = document.createElement('i'); orb.className = 'attack-projectile from-' + side; orb.style.setProperty('--effect-color', typeInfo(e.moveType || 'normal').color); fx.appendChild(orb); setTimeout(function () { orb.remove(); }, 600); }
    } else if (e.type === 'damage') {
      A.play('hit'); var target = root.querySelector('.battle-sprite--' + targetSide); if (target) { target.classList.remove('is-hit'); void target.offsetWidth; target.classList.add('is-hit'); }
    } else if (e.type === 'heal') A.play('heal');
    else if (e.type === 'capture') { A.play('capture'); var stage = root.querySelector('.battle-stage'); if (stage) { stage.classList.add('is-capturing'); setTimeout(function () { stage.classList.remove('is-capturing'); }, 1000); } }
    else if (e.type === 'evolve' || e.type === 'evolution') A.play('evolve');
  }
  function useOutsideBattle(id, target) {
    if (typeof R.useItem === 'function') { report(R.useItem(state.run, id, target)); return; }
    var mon = state.run.party[target], bag = state.run.bag;
    if (!mon || !(bag[id] > 0)) throw new Error('没有这个道具。');
    if (id === 'potion' || id === 'superpotion') { if (mon.hp <= 0 || mon.hp === mon.maxHp) throw new Error('这位伙伴现在无法使用伤药。'); mon.hp = Math.min(mon.maxHp, mon.hp + (id === 'potion' ? 25 : 70)); }
    else if (id === 'revive') { if (mon.hp > 0) throw new Error('这位伙伴没有失去战斗能力。'); mon.hp = Math.max(1, Math.floor(mon.maxHp / 2)); mon.status = null; }
    else if (id === 'fullheal') { if (!mon.status) throw new Error('这位伙伴没有异常状态。'); mon.status = null; mon.sleepTurns = 0; }
    else if (id === 'ether') { if (mon.moves.every(function (m) { return m.pp === m.maxPp; })) throw new Error('所有招式的 PP 都是满的。'); mon.moves.forEach(function (m) { m.pp = Math.min(m.maxPp, m.pp + 10); }); }
    else throw new Error('这个道具只能在战斗中使用。');
    bag[id]--; A.play('heal'); notify(monName(mon) + '的状态恢复了。');
  }
  async function sceneWipe() {
    if (!window.MistWorld || state.settings.reducedMotion) return;
    var panel = root.querySelector('.mist-app').getBoundingClientRect(), wipe = document.createElement('div');
    wipe.className = 'encounter-transition'; wipe.setAttribute('aria-hidden', 'true');
    Object.assign(wipe.style, { position: 'fixed', zIndex: '90', left: panel.left + 'px', top: '0', width: panel.width + 'px', height: '100dvh', background: '#10251f', pointerEvents: 'none', display: 'grid', placeItems: 'center' });
    wipe.innerHTML = '<span class="brand-ball"></span>'; document.body.appendChild(wipe);
    if (wipe.animate) wipe.animate([{ clipPath: 'circle(0% at 50% 60%)' }, { clipPath: 'circle(150% at 50% 60%)' }], { duration: 180, fill: 'forwards', easing: 'ease-in' });
    setTimeout(function () { if (wipe.animate) wipe.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); }, 220);
    setTimeout(function () { wipe.remove(); }, 500);
    await new Promise(function (resolve) { setTimeout(resolve, 180); });
  }
  async function dispatch(action, data) {
    data = data || {};
    if (busy && !['settings', 'battle-log', 'close'].includes(action)) return;
    A.unlock();
    try {
      if (action === 'close') { closeModal(); save(false); return; }
      if (action === 'home') { view = 'home'; modal = null; }
      else if (action === 'continue') { view = 'game'; modal = null; }
      else if (action === 'new') { if (liveRun()) { showModal('confirm', { title: '开始新的远征？', text: '正在进行的这一局会结束。已有图鉴、研究点和旧版存档会保留。', confirmText: '结束本局并选择伙伴', confirmAction: 'new-confirm' }); return; } view = 'starters'; selectedStarter = 1; }
      else if (action === 'new-confirm') { if (liveRun()) R.abandon(state.run, state.profile); view = 'starters'; modal = null; save(false); }
      else if (action === 'select-starter') { selectedStarter = Number(data.id); A.play('click'); }
      else if (action === 'unlock') { report(R.unlock(state.profile, selectedStarter)); save(false); A.play('reward'); }
      else if (action === 'start') { var seed = document.getElementById('seed-input').value.trim() || 'MIST-' + Date.now().toString(36).toUpperCase(); state.run = R.createRun(selectedStarter, seed, state.profile); view = 'game'; message = ''; save(false); A.play('confirm'); }
      else if (action === 'node') { busy = true; try { await sceneWipe(); report(R.enterNode(state.run, data.id, state.profile)); message = ''; save(false); A.play('confirm'); } finally { busy = false; } }
      else if (action === 'move') return battleCommand({ type: 'move', index: Number(data.index) });
      else if (action === 'switch') return battleCommand({ type: 'switch', index: Number(data.index) });
      else if (action === 'throw') return battleCommand({ type: 'ball', ball: data.id });
      else if (action === 'flee') return battleCommand({ type: 'run' });
      else if (action === 'reward') { report(R.chooseReward(state.run, Number(data.index), state.profile)); save(false); A.play('reward'); }
      else if (action === 'event') { report(R.chooseEvent(state.run, Number(data.index), state.profile)); save(false); }
      else if (action === 'buy') { report(R.shopBuy(state.run, data.id)); save(false); A.play('confirm'); }
      else if (action === 'leave') { report(R.leaveNode(state.run)); save(false); }
      else if (action === 'rest') { report(R.rest(state.run, data.id)); save(false); A.play('heal'); }
      else if (action === 'replace') { report(R.captureReplace(state.run, Number(data.index), state.profile)); save(false); }
      else if (action === 'lead') { var index = Number(data.index), party = state.run.party; if (state.run.phase === 'battle' || !party[index] || party[index].hp <= 0) throw new Error('现在不能调整首发。'); var mon = party.splice(index, 1)[0]; party.unshift(mon); save(false); }
      else if (action === 'item-target') { showModal('item-target', { item: data.id }); return; }
      else if (action === 'item-use') { if (state.run.phase === 'battle') return battleCommand({ type: 'item', item: data.id, target: Number(data.index) }); useOutsideBattle(data.id, Number(data.index)); modal = null; save(false); }
      else if (action === 'switch-menu') { showModal('switch'); return; }
      else if (action === 'party') { if (!state.run) return; showModal('party', { index: Number(data.index || 0) }); return; }
      else if (['journal-menu', 'relics', 'settings', 'help', 'dex', 'history', 'bag', 'balls', 'battle-log', 'credits'].includes(action)) { showModal(action); return; }
      else if (action === 'relic') { showModal('relic', { id: data.id }); return; }
      else if (action === 'save') { save(true); return; }
      else if (action === 'export') { var blob = new Blob([R.serialize(state)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'mistbound-save-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); return; }
      else if (action === 'restore') { var backup = localStorage.getItem(BACKUP); if (!backup) throw new Error('还没有可恢复的备份。'); var restored = R.deserialize(backup); showModal('confirm', { title: '恢复上一次备份？', text: '这会用上一份有效存档替换当前进度。', confirmText: '恢复备份', confirmAction: 'import-confirm', imported: restored }); return; }
      else if (action === 'import-confirm') { var imported = modal.imported; state = imported; modal = null; view = state.run ? 'game' : 'home'; A.configure(state.settings); save(false); notify('存档已经恢复。'); }
      else if (action === 'abandon-confirm') { showModal('confirm', { title: '结束本次远征？', text: '队伍会返回营地，保留图鉴和本次获得的研究进度。', confirmText: '返回营地', confirmAction: 'abandon' }); return; }
      else if (action === 'abandon') { R.abandon(state.run, state.profile); modal = null; view = 'game'; save(false); }
      render();
    } catch (error) { notify(error.message || '操作未完成，请重试。', true); console.error(error); }
  }
  document.addEventListener('click', function (e) { var target = e.target.closest('[data-action]'); if (target && !target.disabled) dispatch(target.dataset.action, target.dataset); });
  document.addEventListener('change', function (e) {
    if (e.target.dataset.setting) { var key = e.target.dataset.setting; state.settings[key] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value); A.configure(state.settings); document.body.classList.toggle('reduced-motion', !!state.settings.reducedMotion); save(false); }
    if (e.target.id === 'import-save' && e.target.files[0]) { var file = e.target.files[0]; if (file.size > 2 * 1024 * 1024) { notify('存档文件过大。', true); return; } file.text().then(function (text) { var imported = R.deserialize(text); showModal('confirm', { title: '导入这份存档？', text: '这会替换当前浏览器中的远征与研究记录。当前有效存档会保留为上一份备份。', confirmText: '导入并继续', confirmAction: 'import-confirm', imported: imported }); }).catch(function (error) { notify('无法导入：' + error.message, true); }); }
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'dex-search') { dexQuery = e.target.value; var grid = overlays.querySelector('.dex-grid'); if (grid) grid.innerHTML = dexEntries(); } });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Tab' && modal) { var focusable = Array.from(overlays.querySelectorAll('button:not(:disabled), input:not([hidden]), select, a[href]')); var first = focusable[0], last = focusable[focusable.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } return; }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape' && modal) { e.preventDefault(); closeModal(); return; }
    if (modal || busy || view !== 'game') return;
    var n = Number(e.key) - 1;
    if (n >= 0 && n < 4) { var phase = state.run.phase; if (phase === 'battle' && state.run.battle.phase === 'command') dispatch('move', { index: n }); else if (phase === 'reward' && n < state.run.rewards.length) dispatch('reward', { index: n }); else if (phase === 'event') dispatch('event', { index: n }); }
  });
  window.addEventListener('pagehide', function () { if (state.run) save(false); });
  window.Mistbound = { get state() { return state; }, dispatch: dispatch, render: render, get busy() { return busy; } };
  load(); render();
}());
