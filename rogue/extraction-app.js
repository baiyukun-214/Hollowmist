/* Immersive camp / extraction controller. The rules live in extraction.js and management.js. */
(function () {
  'use strict';
  const E = PokemonExtraction, B = BaseManagement, C = RogueCombat, D = ROGUE_DATA, A = RogueAudio;
  const KEY = 'mistbound_extraction_v1', BACKUP = KEY + '_backup';
  const root = document.getElementById('app'), overlay = document.getElementById('overlays');
  const defaults = { music: true, sound: true, speed: 1, reducedMotion: false };
  let state = { profile: E.createProfile(), expedition: null, settings: { ...defaults } };
  let world, modal, busy = false, playback, battleMessage = '', holding, saveTimer, toastTimer, loadError = '';
  let selected = [], carried = {}, lastPointStamp = '', dexQuery = '';
  let directionPointer = null, lastDirectionPointerAt = -1000, directionKeys = [];
  const directionMap = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0] };
  const types = { poison: '中毒', burn: '灼伤', paralysis: '麻痹', sleep: '睡眠', freeze: '冰冻' };
  const buildingLocations = { clinic: [6, 8], storage: [18, 8], workshop: [8, 15], garden: [16, 15], training: [7, 20] };
  const materialNames = { money: '金币', scrap: '零件', crystal: '晶石', herb: '树果' };
  const baseMap = (() => {
    const w = 24, h = 24, tiles = [];
    for (let y = 0; y < h; y++) {
      let row = '';
      for (let x = 0; x < w; x++) row += x === 0 || y === 0 || x === w - 1 || y === h - 1 ? '#' : x === 12 || ([8, 15, 20].includes(y) && x >= 4 && x <= 20) ? ',' : (x > 18 && y < 5 ? '~' : '.');
      tiles.push(row);
    }
    return { w, h, tiles };
  })();
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sp = id => D.species[id];
  const clone = value => JSON.parse(JSON.stringify(value));
  const mons = () => [...state.profile.roster, ...state.profile.storage];
  const field = () => state.expedition && ['field', 'battle', 'capture'].includes(state.expedition.phase);
  const activeParty = () => field() ? state.expedition.party : state.profile.roster;
  const item = id => C.ITEMS[id] || { name: id, description: '' };
  function img(id, cls = '', back = false, animated = false) {
    const mon = sp(id), side = back ? 'back' : 'front';
    if (animated && !state.settings.reducedMotion && mon[back ? 'animatedBack' : 'animatedFront']) {
      const w = mon[back ? 'animatedBackWidth' : 'animatedFrontWidth'], h = mon[back ? 'animatedBackHeight' : 'animatedFrontHeight'];
      return `<span class="pokemon-sprite sprite-frame ${cls}" style="--sprite-w:${w / 96 * 100}%;--sprite-h:${h / 96 * 100}%"><img class="animated-pokemon" src="rogue/assets/pokemon/${side}-animated/${id}.gif" alt="${esc(mon.name)}" draggable="false"></span>`;
    }
    return `<img class="pokemon-sprite ${cls}" src="rogue/assets/pokemon/${side}/${id}.png" alt="${esc(mon.name)}" draggable="false">`;
  }
  const icon = id => `<img class="item-sprite" src="rogue/assets/objects/items/${id}.png" alt="${esc(item(id).name)}" draggable="false">`;
  const portrait = id => `<img class="encounter-portrait" src="rogue/assets/objects/portraits/${id}.png" alt="训练家" draggable="false">`;
  function btn(label, action, extra = '', cls = '') { return `<button type="button" class="pixel-button ${cls}" data-action="${action}" ${extra}>${label}</button>`; }
  function tags(id) { return sp(id).types.map(type => `<span class="type-badge" style="--type-color:${C.TYPES[type].color}">${C.TYPES[type].name}</span>`).join(''); }
  function hp(mon) { const n = mon.hp / mon.maxHp * 100; return `<div class="hp-track ${n < 25 ? 'is-critical' : n < 50 ? 'is-low' : ''}" role="meter" aria-label="${sp(mon.id).name}生命" aria-valuemin="0" aria-valuemax="${mon.maxHp}" aria-valuenow="${mon.hp}"><span style="width:${n}%"></span></div>`; }
  function toast(message, error = false) {
    const node = document.getElementById('toast'); node.textContent = message; node.className = 'toast is-visible' + (error ? ' is-error' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.className = 'toast'; }, error ? 6000 : 3200);
  }
  function messages(result) {
    const list = Array.isArray(result) ? result : result && result.events || [];
    return list.map(x => typeof x === 'string' ? x : x.text).filter(Boolean);
  }
  function notify(result) { const lines = messages(result); if (lines.length) toast(lines.slice(-2).join(' ')); }
  function encode() { return JSON.stringify({ version: 1, game: JSON.parse(E.serialize({ profile: state.profile, expedition: state.expedition })), settings: state.settings }); }
  function decode(text) {
    if (typeof text !== 'string' || text.length > 2500000) throw new Error('存档格式无效。');
    const raw = JSON.parse(text); if (raw.version !== 1 || !raw.game) throw new Error('这不是搜打撤模式的存档。');
    const game = E.deserialize(JSON.stringify(raw.game)), settings = { ...defaults };
    for (const key of ['music', 'sound', 'reducedMotion']) if (typeof raw.settings?.[key] === 'boolean') settings[key] = raw.settings[key];
    if ([1, 2, 3].includes(raw.settings?.speed)) settings.speed = raw.settings.speed;
    B.ensureProfile(game.profile); return { ...game, settings };
  }
  function save(manual = false) {
    clearTimeout(saveTimer); saveTimer = null;
    try {
      const value = encode(), old = localStorage.getItem(KEY);
      if (old && old !== value) { try { decode(old); localStorage.setItem(BACKUP, old); } catch (_) {} }
      localStorage.setItem(KEY, value); loadError = '';
      if (manual) toast('进度已保存。');
    } catch (error) { loadError = error.message; toast('保存失败，请在设置中导出备份：' + error.message, true); }
  }
  function queueSave() { if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; save(); }, 450); }
  function load() {
    try { const value = localStorage.getItem(KEY); if (value) state = decode(value); }
    catch (error) { loadError = error.message; toast('存档读取失败，请从设置中恢复备份。', true); }
    B.ensureProfile(state.profile); A.configure(state.settings);
    if (!state.profile.starterChosen) modal = { type: 'starter', forced: true };
  }
  function basePoints() {
    const production = B.production(state.profile), jobs = B.jobs(state.profile);
    const points = Object.keys(buildingLocations).map(id => ({ id, type: 'building', buildingId: id, label: B.BUILDINGS[id].name, description: B.BUILDINGS[id].description, x: buildingLocations[id][0], y: buildingLocations[id][1], discovered: true, locked: false, level: state.profile.buildings[id], ready: id === 'garden' ? production.some(p => p.amount > 0) : jobs.some(j => j.buildingId === id && j.ready) }));
    points.push({ id: 'gate', type: 'exit', label: '林地入口', description: '准备物资，进入常青林地。', x: 12, y: 3, discovered: true, locked: false });
    return points;
  }
  function campPosition() { return state.profile.campPosition || (state.profile.campPosition = { x: 12, y: 18 }); }
  function pointList() { return field() ? state.expedition.points : basePoints(); }
  function pointNear() {
    const p = field() ? state.expedition.position : campPosition();
    return pointList().find(n => (n.discovered !== false) && Math.abs(n.x - p.x) + Math.abs(n.y - p.y) <= 1);
  }
  function tool(label, action, glyph, cls = '') {
    const art = { party: 'objects/items/ball.png', bag: 'scenes/emerald-loot-bag/sprite.png', dex: 'objects/items/scope-lens.png', buildings: 'scenes/emerald-metatiles/house.png', missions: 'objects/items/coin-case.png' }[action];
    return `<button class="x-tool ${cls}" data-action="${action}" aria-label="${label}"><span>${art ? `<img class="x-tool-art" src="rogue/assets/${art}" alt="">` : glyph}</span><small>${label}</small></button>`;
  }
  function hud() {
    const ex = state.expedition, inside = field(), leader = activeParty().find(m => m.hp > 0) || activeParty()[0];
    return `<header class="x-hud"><button class="x-avatar" data-action="party" aria-label="查看队伍">${leader ? img(leader.id) : '<span class="brand-ball"></span>'}</button><div class="x-location"><strong>${inside ? '常青林地' : '常青营地'}</strong><small id="x-location-sub">${inside ? `探索深度 ${ex.maxDepth || 0} · 威胁 ${ex.threat || 0}` : '训练家的归途'}</small></div><div class="x-wallet" id="x-wallet">¥ ${state.profile.money}</div>${tool('设置', 'settings', '☷')}</header><nav class="x-toolbar" aria-label="游戏功能">${tool('队伍', 'party', '◉')}${tool('背包', 'bag', '▣')}${tool('图鉴', 'dex', '▤')}${inside ? tool('撤离', 'exit-guide', '↗') : tool('建造', 'buildings', '⌂')}${tool('手册', 'missions', '⚑')}${tool('全屏', 'fullscreen', '⛶')}</nav>`;
  }
  function bottom() {
    const inside = field(), ex = state.expedition;
    return `<div class="x-bottom"><div class="x-field-stats" id="x-field-stats">${inside ? `<span>战利品 ${ex.cargoUsed || 0}/${ex.capacity}</span><span>捕获 ${ex.cargo.length} · 未带出 ¥${ex.pendingLoot.money}</span>` : `<span>零件 ${state.profile.materials.scrap} · 晶石 ${state.profile.materials.crystal}</span><span>树果 ${state.profile.materials.herb}</span>`}</div><div class="x-controls"><div class="x-dpad" aria-label="移动控制"><button data-action="step" data-dx="0" data-dy="-1" aria-label="向上移动">▲</button><button data-action="step" data-dx="-1" data-dy="0" aria-label="向左移动">◀</button><span></span><button data-action="step" data-dx="1" data-dy="0" aria-label="向右移动">▶</button><button data-action="step" data-dx="0" data-dy="1" aria-label="向下移动">▼</button></div><div class="x-context"><span id="x-hint">点击地面移动，点击地点交互</span><button class="x-action" id="x-interact" data-action="interact-near">交互</button></div></div></div>`;
  }
  function battleHTML(b) {
    const player = b.player[b.pi], enemy = b.enemies[b.ei], command = b.phase === 'command' && !busy;
    function panel(mon, side) { return `<div class="battle-hud battle-hud--${side}"><div class="hud-name"><strong>${sp(mon.id).name}</strong><span>Lv.${mon.level}</span></div><div class="hud-types">${tags(mon.id)}${mon.status ? `<span class="status-tag">${types[mon.status]}</span>` : ''}</div>${hp(mon)}<div class="hud-footer"><span>HP ${mon.hp} / ${mon.maxHp}</span><small>${side === 'enemy' ? b.catchable ? '可捕捉' : '敌对训练家' : '同行伙伴'}</small></div></div>`; }
    return `<section class="x-battle-layer"><div class="battle-topline"><strong>${esc(b.trainer?.name || b.trainer || '野外遭遇')}</strong><span>回合 ${b.turn + 1}</span></div><div class="battle-stage" data-biome="forest">${panel(enemy, 'enemy')}<div class="battle-platform battle-platform--enemy"></div>${img(enemy.id, 'battle-sprite battle-sprite--enemy', false, true)}<div class="battle-platform battle-platform--player"></div>${img(player.id, 'battle-sprite battle-sprite--player', true, true)}${panel(player, 'player')}</div><div class="battle-dialogue" role="status"><span>▶</span><p id="battle-message">${esc(battleMessage || (b.phase === 'switch' ? '选择下一位伙伴上场。' : sp(player.id).name + '等待你的指令。'))}</p>${btn('战报', 'battle-log', '', 'is-text')}</div>${b.phase === 'switch' ? `<div class="x-switch-grid">${b.player.map((m, index) => btn(img(m.id) + `<span>${sp(m.id).name}<small>${m.hp}/${m.maxHp}</small></span>`, 'switch', `data-index="${index}" ${index === b.pi || m.hp <= 0 || busy ? 'disabled' : ''}`)).join('')}</div>` : `<div class="move-grid">${player.moves.map((slot, index) => { const move = C.MOVES[slot.id], mult = C.effectiveness(move.type, sp(enemy.id).types); return `<button class="move-button" style="--type-color:${C.TYPES[move.type].color}" data-action="move" data-index="${index}" ${!command || (!slot.pp && player.moves.some(m => m.pp > 0)) ? 'disabled' : ''}><div class="move-main"><strong>${move.name}</strong><span>${C.TYPES[move.type].name} · ${move.category === 'status' ? '变化' : '威力 ' + move.power}</span></div><div class="move-meta"><strong>${slot.pp}/${slot.maxPp}</strong><small>${move.category === 'status' ? '状态招式' : mult >= 2 ? '效果绝佳 ×' + mult : mult < 1 ? '效果不佳 ×' + mult : 'PP'}</small></div></button>`; }).join('')}</div><div class="battle-actions">${btn('捕捉', 'balls', !command || !b.catchable ? 'disabled' : '')}${btn('换人', 'switch-menu', !command ? 'disabled' : '')}${btn('道具', 'bag', !command ? 'disabled' : '')}${btn('逃离', 'flee', !command || b.kind !== 'wild' ? 'disabled' : '')}</div>`}</section>`;
  }
  function walkingInput(dx, dy) {
    if (modal || busy || !state.profile.starterChosen || !world) return;
    if (world.setDirection) world.setDirection(dx, dy); else world.step?.(dx, dy);
    root.querySelectorAll('.x-dpad button').forEach(button => button.classList.toggle('is-pressed', Number(button.dataset.dx) === dx && Number(button.dataset.dy) === dy));
  }
  function stopWalkingInput() {
    directionPointer = null; directionKeys = [];
    world?.setDirection?.(0, 0);
    root.querySelectorAll('.x-dpad .is-pressed').forEach(button => button.classList.remove('is-pressed'));
  }
  function directionDown(event) {
    const button = event.target.closest('.x-dpad button');
    if (!button || button.disabled || modal || busy) return;
    event.preventDefault(); directionPointer = event.pointerId; lastDirectionPointerAt = performance.now(); directionKeys = [];
    if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
    walkingInput(Number(button.dataset.dx), Number(button.dataset.dy));
  }
  function directionUp(event) { if (directionPointer === event.pointerId) { lastDirectionPointerAt = performance.now(); stopWalkingInput(); } }
  function render() {
    stopWalkingInput();
    if (world) world.destroy(); world = null; if (window.MistFX) MistFX.destroy();
    document.body.className = 'extraction-game' + (state.settings.reducedMotion ? ' reduced-motion' : '');
    document.body.dataset.screen = playback || state.expedition?.phase === 'battle' ? 'battle' : field() ? 'field' : 'base';
    const fighting = playback || (state.expedition?.phase === 'battle' && state.expedition.battle);
    root.innerHTML = `<div class="x-app">${hud()}<main class="x-world"><div id="world"></div>${fighting ? battleHTML(fighting) : ''}</main>${fighting ? '' : bottom()}</div>`;
    if (fighting) { MistFX.mount(root.querySelector('.battle-stage'), state.settings); A.setScene(fighting.kind === 'boss' ? 'boss' : 'battle'); }
    else {
      const inside = field(), ex = state.expedition;
      world = MistWorld.mount(document.getElementById('world'), { mode: inside ? 'field' : 'base', map: inside ? ex.map : baseMap, position: inside ? ex.position : campPosition(), points: pointList(), party: activeParty(), seed: inside ? ex.seed : 'MISTBOUND-CAMP', biome: 'forest', reducedMotion: state.settings.reducedMotion, onStep: step, onInteract: openPoint });
      updateHUD(); A.setScene(inside ? 'route' : 'home');
    }
    if (state.expedition?.phase === 'capture') modal = { type: 'capture', forced: true };
    if (state.expedition && ['extracted', 'lost'].includes(state.expedition.phase)) modal = { type: 'result', forced: true };
    renderModal();
  }
  function updateHUD() {
    const near = pointNear(), action = document.getElementById('x-interact'), hint = document.getElementById('x-hint');
    if (action) { action.disabled = !near || busy; action.textContent = near ? near.type === 'exit' ? field() ? '撤离' : '出发' : field() ? '调查' : '进入' : '交互'; }
    if (hint) hint.textContent = near ? near.label : '点击地面移动，点击地点交互';
    const wallet = document.getElementById('x-wallet'); if (wallet) wallet.textContent = '¥ ' + state.profile.money;
    const sub = document.getElementById('x-location-sub'); if (sub && field()) sub.textContent = `探索深度 ${state.expedition.maxDepth || 0} · 威胁 ${state.expedition.threat || 0}`;
    const stats = document.getElementById('x-field-stats'); if (stats) { const ex = state.expedition; stats.innerHTML = field() ? `<span>战利品 ${ex.cargoUsed || 0}/${ex.capacity}</span><span>捕获 ${ex.cargo.length} · 未带出 ¥${ex.pendingLoot.money}</span>` : `<span>零件 ${state.profile.materials.scrap} · 晶石 ${state.profile.materials.crystal}</span><span>树果 ${state.profile.materials.herb}</span>`; }
  }
  function step(dx, dy) {
    const inside = field(), position = inside ? state.expedition.position : campPosition();
    if (modal || busy || !state.profile.starterChosen) return { position, phase: inside ? state.expedition.phase : 'base', blocked: true };
    try {
      if (inside) {
        const result = E.move(state.profile, state.expedition, dx, dy);
        queueSave(); updateHUD();
        if (state.expedition.phase !== 'field') { save(); setTimeout(render, 100); }
        if (messages(result).length) notify(result);
        return { position: state.expedition.position, phase: state.expedition.phase, points: state.expedition.points };
      }
      const x = position.x + dx, y = position.y + dy, tile = baseMap.tiles[y]?.[x];
      if (!['.', ','].includes(tile)) return { position, phase: 'base', blocked: true };
      state.profile.campPosition = { x, y }; queueSave(); updateHUD(); return { position: { x, y }, phase: 'base', points: basePoints() };
    } catch (_) { return { position, phase: inside ? state.expedition.phase : 'base', blocked: true }; }
  }
  function openPoint(id) {
    if (busy || modal || !state.profile.starterChosen || (field() && state.expedition.phase !== 'field')) return;
    const point = pointList().find(p => p.id === id); if (!point) return;
    const p = field() ? state.expedition.position : campPosition();
    if (Math.abs(point.x - p.x) + Math.abs(point.y - p.y) > 1) { toast('先走到附近再交互。'); return; }
    if (!field()) { if (id === 'gate') prepareDeploy(); else show('building', { id }); }
    else if (point.type === 'exit') { if (point.x !== p.x || point.y !== p.y) world?.walkTo?.(point.x, point.y); else show('extract', { id }); }
    else show('point', { id });
  }
  function show(type, data = {}) { stopWalkingInput(); cancelHold(); modal = { type, ...data }; renderModal(); }
  function close() { if (modal?.forced) return; cancelHold(); modal = null; overlay.innerHTML = ''; updateHUD(); }
  function costLabel(cost) { return Object.keys(cost || {}).filter(k => cost[k] > 0).map(k => `${materialNames[k] || k} ${cost[k]}`).join(' · '); }
  function monCard(mon, action, extra = '') { return `<button class="x-mon-card" data-action="${action}" data-uid="${esc(mon.uid)}" ${extra}>${img(mon.id)}<div><strong>${sp(mon.id).name} <small>Lv.${mon.level}</small></strong><div>${tags(mon.id)}</div>${hp(mon)}<small>${mon.hp}/${mon.maxHp} ${types[mon.status] || ''}${mon.wounded ? ' · 重伤' : ''}</small></div></button>`; }
  function prepareDeploy() {
    selected = mons().filter(mon => mon.hp > 0 && !B.isAssigned(state.profile, mon.uid)).slice(0, 3).map(mon => mon.uid);
    carried = Object.fromEntries(Object.keys(C.ITEMS).map(id => [id, Math.min(state.profile.bag[id] || 0, ({ potion: 2, ball: 5, greatball: 1, ether: 1, revive: 1 })[id] || 0)]));
    show('deploy');
  }
  function renderModal() {
    if (!modal) { overlay.innerHTML = ''; return; }
    let title = '', body = '', actions = '', m = modal;
    if (m.type === 'starter') {
      title = '欢迎来到常青营地';
      body = `<div class="x-dialogue-person">${portrait('oak')}<p>森林深处出现了异常。挑一位伙伴，收集物资、带回新的精灵，也把这里建设成你们的家。</p></div><div class="x-starter-picks">${[1, 4, 7].map(id => btn(img(id) + `<strong>${sp(id).name}</strong><span>${tags(id)}</span>`, 'starter', `data-id="${id}"`)).join('')}</div>`;
    } else if (m.type === 'deploy') {
      title = '准备进入常青林地';
      body = `<div class="x-deploy-scene"><span>常青林地</span><small>搜索物资 · 捕捉精灵 · 寻找撤离点</small></div><h3>同行伙伴 <small>最多3只</small></h3><div class="x-roster">${mons().map(mon => monCard(mon, 'select-mon', `${selected.includes(mon.uid) ? 'aria-pressed="true"' : ''} ${mon.hp <= 0 || B.isAssigned(state.profile, mon.uid) ? 'disabled' : ''}`)).join('')}</div><h3>携带补给 <small>${Object.values(carried).reduce((a, b) => a + b, 0)}/${E.capacity(state.profile)}</small></h3><div class="x-loadout">${Object.keys(C.ITEMS).map(id => `<div>${icon(id)}<span>${item(id).name}<small>仓库 ${state.profile.bag[id] || 0}</small></span><button data-action="carry" data-id="${id}" data-delta="-1" aria-label="减少${item(id).name}">−</button><b>${carried[id] || 0}</b><button data-action="carry" data-id="${id}" data-delta="1" aria-label="增加${item(id).name}">+</button></div>`).join('')}</div><p class="x-note">成功撤离才会带回战利品和新伙伴。失败时原有伙伴会重伤返回。</p>`;
      actions = btn('取消', 'close', '', 'is-light') + btn('进入林地 →', 'deploy', selected.length ? '' : 'disabled', 'is-primary');
    } else if (m.type === 'building') {
      const def = B.BUILDINGS[m.id], level = state.profile.buildings[m.id], jobs = B.jobs(state.profile).filter(j => j.buildingId === m.id);
      title = `${def.name} · ${level ? 'Lv.' + level : '尚未建造'}`;
      body = `<div class="x-building-intro"><span class="x-building-mark">${({ clinic: '+', storage: '▣', workshop: '⚒', garden: '♧', training: '⚑' })[m.id]}</span><p>${def.description}</p></div>`;
      if (!level) {
        body += `<div class="x-build-cost"><h3>建造材料</h3><p>${costLabel(def.costs[1])}</p></div>`;
        actions = btn('建造' + def.name, 'build', `data-id="${m.id}"`, 'is-primary');
      } else {
        if (m.id === 'clinic') body += `<div class="x-dialogue-person">${portrait('nurse')}<p>把疲惫的伙伴交给我们。治疗恢复全队生命、异常状态与招式 PP。</p></div>` + btn('治疗所有伙伴', 'heal-base', '', 'is-primary');
        if (m.id === 'storage') body += `<div class="x-storage-summary"><strong>${mons().length} 只伙伴</strong><span>远征背包容量：${12 + 4 * (level - 1)}</span></div>` + btn('查看精灵仓库', 'party', '', 'is-light') + btn('查看物资仓库', 'bag', '', 'is-light');
        if (m.id === 'garden') {
          const p = B.production(state.profile).find(x => x.id === 'garden');
          body += `<div class="x-production"><span class="x-growing-plant">♧</span><strong>${p.amount}/${p.capacity}</strong><span>可收获树果</span><small>下次产出 ${Math.ceil(p.nextInMs / 1000)} 秒 · 每分钟 ${p.rate} 个</small>${btn('收获', 'harvest', p.amount ? '' : 'disabled', 'is-primary')}</div><h3>安排伙伴照料</h3><p class="x-note">草属性伙伴提高产出；照料中的伙伴不能出征。</p><div class="x-roster">${mons().map(mon => monCard(mon, 'worker', `data-building="garden"`)).join('')}</div>${btn('让伙伴休息', 'unassign', '', 'is-text')}`;
        }
        if (m.id === 'workshop') body += `<div class="x-recipes">${Object.values(B.RECIPES).map(r => `<article>${icon(r.item)}<div><strong>${r.name}</strong><small>${costLabel(r.cost)} · ${r.durationMs / 1000}秒</small></div>${btn('制作', 'craft', `data-id="${r.id}"`)}</article>`).join('')}</div>`;
        if (m.id === 'training') body += `<p class="x-note">安排伙伴进行60秒训练。消耗金币和树果，完成后领取成长成果。训练中的伙伴不能出征。</p><div class="x-roster">${mons().map(mon => monCard(mon, 'train', B.isAssigned(state.profile, mon.uid) ? 'disabled' : '')).join('')}</div>`;
        if (jobs.length) body += `<h3>正在进行</h3><div class="x-job-list">${jobs.map(j => `<article><strong>${esc(j.name)}</strong><span>${j.ready ? '已经完成' : Math.ceil(j.remainingMs / 1000) + '秒'}</span><div class="x-progress"><i style="width:${j.progress * 100}%"></i></div>${btn('领取', 'collect-job', `data-id="${j.id}" ${j.ready ? '' : 'disabled'}`)}</article>`).join('')}</div>`;
        if (level < def.maxLevel) actions += btn('升级 · ' + costLabel(def.costs[level + 1]), 'upgrade', `data-id="${m.id}"`, 'is-primary');
        actions += btn('返回营地', 'close', '', 'is-light');
      }
    } else if (m.type === 'buildings') {
      title = '营地设施';
      body = `<div class="x-building-list">${Object.keys(B.BUILDINGS).map(id => `<button data-action="building-info" data-id="${id}"><strong>${B.BUILDINGS[id].name}</strong><span>${state.profile.buildings[id] ? 'Lv.' + state.profile.buildings[id] : '待建造'}</span><small>${B.BUILDINGS[id].description}</small></button>`).join('')}</div><p class="x-note">走到对应设施附近即可进行建造、升级与经营。</p>`;
    } else if (m.type === 'point') {
      const point = state.expedition.points.find(p => p.id === m.id);
      title = point.label;
      body = `<div class="x-point-art">${point.type === 'elite' ? portrait('rocket') : icon(point.type === 'research' ? 'scope-lens' : point.type === 'nest' ? 'ball' : 'potion')}</div><p>${esc(point.description || '调查这个地点，寻找新的收获。')}</p><p class="x-note">${point.searched ? '这个地点已经探索过了。' : `当前背包 ${state.expedition.cargoUsed}/${state.expedition.capacity}。物资与捕获伙伴共用容量。`}</p>`;
      actions = btn('离开', 'close', '', 'is-light') + btn(['nest', 'elite'].includes(point.type) ? '靠近调查' : '搜索物资', 'search', `data-id="${point.id}" ${point.searched ? 'disabled' : ''}`, 'is-primary');
    } else if (m.type === 'extract') {
      const point = state.expedition.points.find(p => p.id === m.id);
      title = point.label;
      body = `<div class="x-extraction-art">↗</div><h3>${point.locked ? '撤离信标尚未激活' : '准备离开林地？'}</h3><p>${point.locked ? `继续深入探索，达到深度${point.unlockDepth}后解锁。` : `本次带回 ${state.expedition.cargo.length} 只新伙伴、¥${state.expedition.pendingLoot.money} 和背包中的搜集物资。`}</p><p class="x-note">按住撤离按钮3秒，中途松开可取消。</p>`;
      actions = `<button class="x-extract-hold" id="extract-hold" ${point.locked ? 'disabled' : ''}><span class="hold-fill"></span><span class="hold-text">按住撤离</span></button>` + btn('继续探索', 'close', '', 'is-light');
    } else if (m.type === 'exit-guide') {
      title = '撤离信标';
      body = `<div class="x-exit-list">${state.expedition.points.filter(p => p.type === 'exit').map(p => `<article><strong>${p.label}</strong><span>${p.locked ? '尚未激活' : '可以撤离'}</span><small>坐标 ${p.x}, ${p.y}${p.locked ? ' · 需要探索深度' + p.unlockDepth : ''}</small></article>`).join('')}</div><p>点击地图移动到撤离点附近，再按住撤离按钮。</p>`;
    } else if (m.type === 'capture') {
      const mon = state.expedition.pendingCapture; title = '新的伙伴';
      body = `<div class="x-capture-reveal">${img(mon.id, 'captured-sprite', false, true)}<h3>${sp(mon.id).name} · Lv.${mon.level}</h3><div>${tags(mon.id)}</div></div><p>成功撤离后，才能把这位伙伴带回营地。占用3格背包容量。</p>`;
      actions = btn('放归野外', 'release-capture', '', 'is-light') + btn('带上它', 'keep-capture', '', 'is-primary');
    } else if (m.type === 'result') {
      const ex = state.expedition, success = ex.phase === 'extracted'; title = success ? '成功撤离' : '撤离失败';
      body = `<div class="x-result-banner ${success ? 'is-success' : 'is-loss'}"><span>${success ? '✦' : '◇'}</span><h3>${success ? '伙伴与收获，平安抵达。' : '先回家，重新做好准备。'}</h3></div><p>${success ? '本次战利品与新捕获精灵已经存入仓库。' : '未带出的战利品与新捕获精灵已经失去，原有伙伴重伤返回。'}</p><div class="x-result-team">${ex.party.map(mon => img(mon.id)).join('')}</div><div class="x-result-stats"><span>探索深度 <b>${ex.maxDepth}</b></span><span>行动步数 <b>${ex.steps}</b></span><span>带回伙伴 <b>${ex.result?.captures || 0}</b></span><span>带回金币 <b>${ex.result?.money || 0}</b></span></div>`;
      actions = btn('返回营地', 'return-base', '', 'is-primary');
    } else if (m.type === 'party' || m.type === 'switch') {
      title = m.type === 'switch' ? '派谁上场？' : field() ? '同行伙伴' : '精灵仓库';
      const list = field() ? state.expedition.party : mons();
      body = `<div class="x-roster">${list.map((mon, index) => monCard(mon, m.type === 'switch' ? 'switch' : 'inspect-mon', `data-index="${index}" ${m.type === 'switch' && (mon.hp <= 0 || state.expedition.battle.pi === index) ? 'disabled' : ''}`)).join('')}</div>`;
    } else if (m.type === 'inspect-mon') {
      const mon = (field() ? state.expedition.party : mons()).find(x => x.uid === m.uid), st = C.stats(mon); title = sp(mon.id).name;
      body = `<div class="x-mon-inspection">${img(mon.id, 'inspection-sprite', false, true)}<h3>Lv.${mon.level}</h3><div>${tags(mon.id)}</div>${hp(mon)}<p>${mon.hp}/${mon.maxHp} ${types[mon.status] || '状态良好'}</p><div class="stat-grid">${[['atk', '攻击'], ['def', '防御'], ['spa', '特攻'], ['spd', '特防'], ['spe', '速度']].map(([k, label]) => `<span>${label}<b>${st[k]}</b></span>`).join('')}</div><div class="mon-moves">${mon.moves.map(slot => `<span>${C.MOVES[slot.id].name}<small>${slot.pp}/${slot.maxPp}</small></span>`).join('')}</div></div>`;
      if (!field()) body += `<p class="x-note">${B.isAssigned(state.profile, mon.uid) ? '这位伙伴正在执行营地任务。' : '可以在训练场培养，或加入下一次探索。'}</p>`;
    } else if (m.type === 'bag' || m.type === 'balls') {
      title = field() ? '随身行囊' : '营地物资'; const bag = field() ? state.expedition.bag : state.profile.bag;
      body = `<div class="bag-grid">${Object.keys(C.ITEMS).filter(id => bag[id] > 0 && (m.type !== 'balls' || C.ITEMS[id].kind === 'ball')).map(id => `<article class="bag-item"><span class="item-art">${icon(id)}</span><div><h3>${item(id).name} ×${bag[id]}</h3><p>${item(id).description}</p></div>${field() ? btn(C.ITEMS[id].kind === 'ball' ? '投掷' : '使用', C.ITEMS[id].kind === 'ball' ? 'throw' : 'item-target', `data-id="${id}" ${C.ITEMS[id].kind === 'ball' && (state.expedition.phase !== 'battle' || !state.expedition.battle.catchable) ? 'disabled' : ''}`) : ''}</article>`).join('')}</div>`;
      if (field()) body += `<h3>未带出的战利品</h3><p>金币 ¥${state.expedition.pendingLoot.money} · 新伙伴 ${state.expedition.cargo.length}只</p><div class="x-cargo-mons">${state.expedition.cargo.map(mon => img(mon.id)).join('')}</div><p class="x-note">成功撤离后才能使用搜到的物资。</p>`;
      else body += `<h3>采购补给</h3><div class="x-shop-list">${Object.keys(C.ITEMS).map(id => btn(`${icon(id)} ${item(id).name} ¥${item(id).price}`, 'buy', `data-id="${id}"`)).join('')}</div>`;
    } else if (m.type === 'item-target') {
      title = '对谁使用' + item(m.id).name + '？'; body = `<div class="x-roster">${state.expedition.party.map((mon, index) => monCard(mon, 'use-item', `data-index="${index}" data-id="${m.id}"`)).join('')}</div>`;
    } else if (m.type === 'battle-log') {
      title = '对战记录'; body = `<ol class="battle-log">${(playback || state.expedition.battle).log.slice(-50).map(event => `<li>${esc(typeof event === 'string' ? event : event.text)}</li>`).join('')}</ol>`;
    } else if (m.type === 'dex') {
      title = `精灵图鉴 ${state.profile.caught.length}/${Object.keys(D.species).length}`;
      body = `<input class="journal-input" id="dex-search" aria-label="搜索精灵" placeholder="名称或编号" value="${esc(dexQuery)}"><div class="dex-grid">${dexEntries()}</div>`;
    } else if (m.type === 'missions') {
      title = '营地手册';
      body = `<div class="x-mission-list"><article><strong>把收获带回家</strong><p>从林地入口出发，搜索附近物资，再前往任一已解锁的撤离点。</p></article><article><strong>经营你的营地</strong><p>建造工坊制作补给，安排伙伴照看树果园，升级仓库增加携带空间。</p></article><article><strong>培养新伙伴</strong><p>成功带出的精灵进入仓库。训练场可以帮助伙伴升级与进化。</p></article><article><strong>深入未知地带</strong><p>越深入，稀有资源越多，敌人也更强。及时判断是否应该撤离。</p></article></div>`;
    } else if (m.type === 'settings') {
      title = '设置与存档'; body = `<div class="settings-grid">${[['music', '背景音乐'], ['sound', '游戏音效'], ['reducedMotion', '减少动态效果']].map(([key, label]) => `<label><span>${label}</span><input type="checkbox" data-setting="${key}" ${state.settings[key] ? 'checked' : ''}></label>`).join('')}<label><span>战斗速度</span><select data-setting="speed" aria-label="战斗速度">${[1, 2, 3].map(n => `<option value="${n}" ${state.settings.speed === n ? 'selected' : ''}>${n}倍</option>`).join('')}</select></label></div><div class="screen-actions">${btn('保存进度', 'save')}${btn('导出存档', 'export')}<label class="pixel-button file-button">导入存档<input id="import-save" type="file" accept=".json,application/json" hidden></label>${btn('恢复备份', 'restore')}</div><p class="x-note">存档属于当前浏览器和访问地址。换设备之前请导出备份。</p>${loadError ? `<p>${esc(loadError)}</p>` : ''}<p class="x-note">精灵与地形图片来源：PokeAPI / Pokémon Showdown / pret。角色与素材权利属于各自权利人。</p>`;
      if (field()) actions = btn('放弃本次探索', 'abort-confirm', '', 'is-danger');
    } else if (m.type === 'confirm') {
      title = m.title; body = `<p>${esc(m.text)}</p>`; actions = btn('取消', 'close', '', 'is-light') + btn('确认', m.action, '', 'is-primary');
    }
    overlay.innerHTML = `<div class="modal-backdrop x-modal"><section class="journal-modal x-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><header class="modal-heading"><h2 id="sheet-title">${esc(title)}</h2>${m.forced ? '' : '<button class="icon-button" data-action="close" aria-label="关闭面板">×</button>'}</header><div class="modal-body">${body}</div><footer class="modal-actions">${actions || (m.forced ? '' : btn('返回', 'close', '', 'is-primary'))}</footer></section></div>`;
  }
  function dexEntries() { return Object.values(D.species).filter(mon => !dexQuery || mon.name.includes(dexQuery) || String(mon.id) === dexQuery).map(mon => `<article class="dex-entry ${state.profile.caught.includes(mon.id) ? 'is-caught' : state.profile.seen.includes(mon.id) ? 'is-seen' : 'is-unknown'}"><small>NO.${String(mon.id).padStart(3, '0')}</small>${img(mon.id)}<strong>${mon.name}</strong><span>${state.profile.caught.includes(mon.id) ? '已带回' : state.profile.seen.includes(mon.id) ? '已遇见' : '未遇见'}</span></article>`).join(''); }
  async function transition() {
    if (state.settings.reducedMotion) return;
    const veil = document.createElement('div'); veil.className = 'x-transition'; document.body.appendChild(veil);
    if (veil.animate) veil.animate([{ clipPath: 'circle(0% at 50% 55%)' }, { clipPath: 'circle(150% at 50% 55%)' }], { duration: 160, fill: 'forwards' });
    setTimeout(() => { if (veil.animate) veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); }, 190);
    setTimeout(() => veil.remove(), 430); await new Promise(resolve => setTimeout(resolve, 170));
  }
  function applyEvent(event) {
    if (!playback) return;
    const side = event.side === 'enemy' ? 'enemy' : 'player', team = side === 'enemy' ? playback.enemies : playback.player;
    const mon = event.uid ? team.find(m => m.uid === event.uid) : team[event.targetIndex ?? (side === 'enemy' ? playback.ei : playback.pi)];
    if (event.type === 'switch') { if (side === 'enemy') playback.ei = event.index; else playback.pi = event.index; render(); return; }
    if (!mon) return;
    if (event.type === 'damage') mon.hp = Math.max(0, mon.hp - event.amount);
    if (event.type === 'heal') mon.hp = Math.min(mon.maxHp, mon.hp + event.amount);
    if (event.type === 'faint') mon.hp = 0;
    if (event.type === 'status' && (event.status === null || types[event.status])) mon.status = event.status;
    const active = side === 'enemy' ? playback.enemies[playback.ei] : playback.player[playback.pi];
    if (active.uid === mon.uid && ['damage', 'heal', 'faint'].includes(event.type)) {
      const hud = root.querySelector('.battle-hud--' + side), bar = hud?.querySelector('.hp-track');
      if (bar) { const n = mon.hp / mon.maxHp * 100; bar.setAttribute('aria-valuenow', mon.hp); bar.querySelector('span').style.width = n + '%'; bar.classList.toggle('is-critical', n < 25); bar.classList.toggle('is-low', n >= 25 && n < 50); hud.querySelector('.hud-footer > span').textContent = `HP ${mon.hp} / ${mon.maxHp}`; }
    }
  }
  async function fight(command) {
    if (busy || state.expedition?.phase !== 'battle') return;
    const before = clone(state.expedition.battle);
    try {
      const events = E.combatAction(state.profile, state.expedition, command);
      modal = null; busy = true; playback = before; save(); render();
      for (const event of events) {
        applyEvent(event); if (event.text) { battleMessage = event.text; const line = document.getElementById('battle-message'); if (line) line.textContent = event.text; }
        if (event.type === 'attack') A.play(event.moveType); else if (['heal', 'capture'].includes(event.type)) A.play(event.type); else if (event.type === 'damage') A.play('hit');
        const wait = MistFX.play(event); await new Promise(resolve => setTimeout(resolve, Math.max(wait, state.settings.reducedMotion ? 20 : 110 / state.settings.speed)));
      }
    } catch (error) { toast(error.message, true); }
    finally { busy = false; playback = null; battleMessage = ''; render(); }
  }
  function cancelHold() { if (!holding) return; clearTimeout(holding.timer); holding = null; const fill = overlay.querySelector('.hold-fill'); if (fill) { fill.style.transition = 'none'; fill.style.width = '0'; } const text = overlay.querySelector('.hold-text'); if (text) text.textContent = '按住撤离'; }
  function beginHold(event) {
    const target = event.target.closest('#extract-hold'); if (!target || target.disabled || busy || modal?.type !== 'extract') return;
    event.preventDefault(); cancelHold(); const id = modal.id, started = performance.now();
    holding = { id, started, timer: setTimeout(() => {
      if (!holding || modal?.type !== 'extract' || modal.id !== id) return;
      try { const duration = performance.now() - started; E.extract(state.profile, state.expedition, { holdMs: duration }); holding = null; save(); A.play('victory'); render(); }
      catch (error) { cancelHold(); toast(error.message, true); }
    }, 3050) };
    const fill = target.querySelector('.hold-fill'); fill.style.transition = 'width 3s linear'; fill.style.width = '100%';
  }
  async function dispatch(action, data = {}) {
    if (busy && !['battle-log', 'close'].includes(action)) return;
    A.unlock();
    try {
      if (action === 'close') { close(); return; }
      if (action === 'starter') { E.chooseStarter(state.profile, Number(data.id)); B.ensureProfile(state.profile); modal = null; save(); render(); return; }
      if (action === 'step') { world?.step?.(Number(data.dx), Number(data.dy)); return; }
      if (action === 'interact-near') { const p = pointNear(); if (p) openPoint(p.id); return; }
      if (action === 'deploy-menu') { prepareDeploy(); return; }
      if (action === 'select-mon') { if (selected.includes(data.uid)) selected = selected.filter(id => id !== data.uid); else if (selected.length < 3) selected.push(data.uid); else throw new Error('最多选择3只伙伴。'); renderModal(); return; }
      if (action === 'carry') { const id = data.id, value = (carried[id] || 0) + Number(data.delta); if (value < 0 || value > (state.profile.bag[id] || 0)) return; if (Number(data.delta) > 0 && Object.values(carried).reduce((a, b) => a + b, 0) >= (E.capacity(state.profile))) throw new Error('随身补给已满。'); carried[id] = value; renderModal(); return; }
      if (action === 'deploy') { const ex = E.createExpedition(state.profile, { seed: 'FIELD-' + Date.now().toString(36), partyUids: selected, bag: carried }); state.expedition = ex; modal = null; save(); await transition(); render(); return; }
      if (action === 'move') return fight({ type: 'move', index: Number(data.index) });
      if (action === 'switch') return fight({ type: 'switch', index: Number(data.index) });
      if (action === 'throw') return fight({ type: 'ball', ball: data.id });
      if (action === 'flee') return fight({ type: 'run' });
      if (action === 'switch-menu') { show('switch'); return; }
      if (action === 'inspect-mon') { show('inspect-mon', { uid: data.uid }); return; }
      if (action === 'item-target') { show('item-target', { id: data.id }); return; }
      if (action === 'use-item') { if (state.expedition.phase === 'battle') return fight({ type: 'item', item: data.id, target: Number(data.index) }); notify(E.useItem(state.profile, state.expedition, data.id, Number(data.index))); modal = null; save(); render(); return; }
      if (action === 'search') {
        busy = true; const target = state.expedition.points.find(p => p.id === data.id); overlay.querySelector('.modal-body').innerHTML = '<div class="x-searching"><span>▣</span><strong>正在搜寻…</strong><div class="x-progress"><i></i></div></div>';
        await new Promise(resolve => setTimeout(resolve, state.settings.reducedMotion ? 40 : 1100));
        try { notify(['nest', 'elite'].includes(target.type) ? E.interact(state.profile, state.expedition, target.id) : E.search(state.profile, state.expedition, target.id)); modal = null; save(); if (state.expedition.phase === 'battle') await transition(); } finally { busy = false; }
        render(); return;
      }
      if (action === 'keep-capture' || action === 'release-capture') { notify(E.resolveCapture(state.profile, state.expedition, { choice: action === 'keep-capture' ? 'keep' : 'release' })); modal = null; save(); render(); return; }
      if (action === 'return-base') { notify(E.returnToBase(state.profile, state.expedition)); state.expedition = null; modal = null; save(); await transition(); render(); return; }
      if (action === 'building-info') { show('building', { id: data.id }); return; }
      if (action === 'build') { B.build(state.profile, data.id); toast('设施建造完成。'); A.play('reward'); }
      else if (action === 'upgrade') { B.upgrade(state.profile, data.id); toast('设施升级完成。'); A.play('reward'); }
      else if (action === 'harvest') { const result = B.collect(state.profile, 'garden'); toast('收获树果 ×' + result.amount); A.play('reward'); }
      else if (action === 'worker') { B.assignWorker(state.profile, 'garden', data.uid); toast('伙伴开始照看树果园。'); }
      else if (action === 'unassign') { B.assignWorker(state.profile, 'garden', null); toast('伙伴回到了队伍。'); }
      else if (action === 'craft') { B.craft(state.profile, data.id); toast('制作已经开始。'); }
      else if (action === 'train') { B.train(state.profile, data.uid); toast('训练已经开始。'); }
      else if (action === 'collect-job') { const result = B.collectJob(state.profile, data.id); toast(result.type === 'train' ? '训练完成，伙伴成长了！' : '制作完成，道具已经存入仓库。'); A.play('reward'); }
      else if (action === 'heal-base') { const result = B.heal(state.profile); toast('伙伴们恢复了状态，花费 ¥' + result.cost); A.play('heal'); }
      else if (action === 'buy') { notify(E.buyItem(state.profile, data.id, 1)); A.play('confirm'); }
      else if (['party', 'bag', 'balls', 'dex', 'buildings', 'missions', 'settings', 'exit-guide', 'battle-log'].includes(action)) { if (action === 'exit-guide' && !field()) return; show(action); return; }
      else if (action === 'save') { save(true); return; }
      else if (action === 'export') { const url = URL.createObjectURL(new Blob([encode()], { type: 'application/json' })), link = document.createElement('a'); link.href = url; link.download = 'pokemon-field-' + new Date().toISOString().slice(0, 10) + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
      else if (action === 'restore') { const value = localStorage.getItem(BACKUP); if (!value) throw new Error('没有可恢复的备份。'); show('confirm', { title: '恢复上一份存档？', text: '这会替换当前进度。', action: 'import-confirm', imported: decode(value) }); return; }
      else if (action === 'import-confirm') { state = modal.imported; modal = null; save(); A.configure(state.settings); render(); return; }
      else if (action === 'abort-confirm') { show('confirm', { title: '放弃本次探索？', text: '未带出的物资与新捕获精灵会失去，原有伙伴重伤返回。', action: 'abort' }); return; }
      else if (action === 'abort') { notify(E.returnToBase(state.profile, state.expedition)); save(); render(); return; }
      else if (action === 'fullscreen') { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); else toast('可在浏览器菜单中选择“添加到主屏幕”获得全屏体验。'); return; }
      save(); updateHUD(); world?.refresh?.({ position: campPosition(), points: basePoints(), party: activeParty() }); renderModal();
    } catch (error) { busy = false; toast(error.message || '操作未完成。', true); console.error(error); if (modal) renderModal(); }
  }
  document.addEventListener('click', event => { const target = event.target.closest('[data-action]'); if (target?.dataset.action === 'step' && performance.now() - lastDirectionPointerAt < 600) return; if (target && !target.disabled) dispatch(target.dataset.action, target.dataset); });
  document.addEventListener('pointerdown', directionDown);
  document.addEventListener('pointerup', directionUp);
  document.addEventListener('pointercancel', directionUp);
  document.addEventListener('lostpointercapture', directionUp);
  window.addEventListener('blur', stopWalkingInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stopWalkingInput(); cancelHold(); } });
  document.addEventListener('pointerdown', beginHold);
  document.addEventListener('pointerup', cancelHold);
  document.addEventListener('pointercancel', cancelHold);
  document.addEventListener('change', event => {
    const key = event.target.dataset.setting;
    if (key) { state.settings[key] = event.target.type === 'checkbox' ? event.target.checked : Number(event.target.value); A.configure(state.settings); if (root.querySelector('.battle-stage')) MistFX.ambient('forest', state.settings); save(); }
    if (event.target.id === 'import-save' && event.target.files[0]) {
      const file = event.target.files[0]; if (file.size > 2500000) { toast('文件过大。', true); return; }
      file.text().then(text => show('confirm', { title: '导入存档？', text: '这会替换当前营地与探索记录。', action: 'import-confirm', imported: decode(text) })).catch(error => toast(error.message, true));
    }
  });
  document.addEventListener('input', event => { if (event.target.id === 'dex-search') { dexQuery = event.target.value.trim(); overlay.querySelector('.dex-grid').innerHTML = dexEntries(); } });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && modal) { const list = [...overlay.querySelectorAll('button:not(:disabled),input:not([hidden]),select,a[href]')], first = list[0], last = list[list.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } return; }
    if (/INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.target.id === 'extract-hold' && ['Enter', ' '].includes(event.key)) { if (!event.repeat && !holding) beginHold(event); return; }
    if (event.key === 'Escape') { close(); return; }
    if (modal || busy) return;
    if (directionMap[event.key]) { event.preventDefault(); if (!directionKeys.includes(event.key)) directionKeys.push(event.key); walkingInput(...directionMap[directionKeys[directionKeys.length - 1]]); }
    if (event.key === 'Enter' || event.key === 'e') { const point = pointNear(); if (point) openPoint(point.id); }
    if (/^[1-4]$/.test(event.key) && state.expedition?.phase === 'battle') fight({ type: 'move', index: Number(event.key) - 1 });
  });
  document.addEventListener('keyup', event => {
    if (['Enter', ' '].includes(event.key) && holding) cancelHold();
    if (!directionMap[event.key]) return;
    directionKeys = directionKeys.filter(key => key !== event.key);
    if (directionKeys.length) walkingInput(...directionMap[directionKeys[directionKeys.length - 1]]); else stopWalkingInput();
  });
  window.addEventListener('pagehide', () => { stopWalkingInput(); cancelHold(); save(); });
  setInterval(() => {
    if (document.hidden) return;
    if (modal?.type === 'building' && !busy) { const focused = document.activeElement?.getAttribute('data-id'); renderModal(); if (focused) overlay.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus(); }
    if (!field() && world && state.profile.starterChosen) { const points = basePoints(), stamp = points.map(p => p.id + p.level + p.ready).join(); if (stamp !== lastPointStamp) { lastPointStamp = stamp; world.refresh?.({ position: campPosition(), points, party: activeParty() }); } }
    if (holding) { const text = overlay.querySelector('.hold-text'); if (text) text.textContent = '正在撤离 ' + Math.max(0, 3 - Math.floor((performance.now() - holding.started) / 1000)); }
  }, 1000);
  window.ExpeditionGame = { get state() { return state; }, get busy() { return busy; }, dispatch, render, get world() { return world; } };
  load(); render();
}());
