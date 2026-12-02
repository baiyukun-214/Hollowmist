/* Immersive camp / extraction controller. The rules live in extraction.js and management.js. */
(function () {
  'use strict';
  const E = PokemonExtraction, B = BaseManagement, C = RogueCombat, D = ROGUE_DATA, A = RogueAudio, S = MistStory, RT = MistRealtime;
  const KEY = 'mistbound_extraction_v1', BACKUP = KEY + '_backup';
  const root = document.getElementById('app'), overlay = document.getElementById('overlays'), dialogueLayer = document.getElementById('dialogue-layer');
  const defaults = { music: true, sound: true, speed: 1, reducedMotion: false };
  let state = { profile: E.createProfile(), expedition: null, settings: { ...defaults } };
  let world, modal, busy = false, playback, battleMessage = '', holding, saveTimer, toastTimer, loadError = '';
  let selected = [], carried = {}, selectedRelics = [], lastPointStamp = '', dexQuery = '', dexFilter = 'all';
  let directionPointer = null, directionKeys = [], activeDir = [0, 0], joyState = null;
  let dialogueState = null, questCollapsed = false, pendingIntroEvent = null, rtSession = null;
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
  function showLootBanner(title, text) {
    document.querySelector('.x-loot-banner')?.remove();
    const el = document.createElement('div');
    el.className = 'x-loot-banner';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span class="x-loot-icon">✦</span><div><strong>${esc(title)}</strong><small>${esc(text)}</small></div>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('is-leaving'), 2100);
    setTimeout(() => el.remove(), 2500);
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
    B.ensureProfile(game.profile); S.ensureStory(game.profile); return { ...game, settings };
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
    B.ensureProfile(state.profile); S.ensureStory(state.profile); A.configure(state.settings);
    if (!state.profile.starterChosen) {
      if (!S.hasSeenEvent(state.profile, 'intro-opening')) pendingIntroEvent = 'intro-opening';
      else modal = { type: 'starter', forced: true };
    } else if (!S.hasSeenEvent(state.profile, 'intro-opening') && !S.hasSeenEvent(state.profile, 'intro-returning')) {
      pendingIntroEvent = 'intro-returning';
    }
  }
  function basePoints() {
    const production = B.production(state.profile), jobs = B.jobs(state.profile);
    const points = Object.keys(buildingLocations).map(id => ({ id, type: 'building', buildingId: id, label: B.BUILDINGS[id].name, description: B.BUILDINGS[id].description, x: buildingLocations[id][0], y: buildingLocations[id][1], discovered: true, locked: false, level: state.profile.buildings[id], ready: id === 'garden' ? production.some(p => p.amount > 0) : jobs.some(j => j.buildingId === id && j.ready) }));
    points.push({ id: 'gate', type: 'exit', label: '林地入口', description: '准备物资，进入常青林地。', x: 12, y: 3, discovered: true, locked: false });
    return points;
  }
  function campPosition() { return state.profile.campPosition || (state.profile.campPosition = { x: 12, y: 18 }); }
  function pointList() { return field() ? state.expedition.points : basePoints(); }
  function viewPoints() {
    const q = S.getQuestView(state.profile, field() ? state.expedition : null);
    const guideId = q && !q.canClaim && q.guide && q.guide.scene === (field() ? 'field' : 'base') ? q.guide.pointId : null;
    return pointList().map(p => (guideId && p.id === guideId ? { ...p, guided: true } : p));
  }
  function pointNear() {
    const p = field() ? state.expedition.position : campPosition();
    return pointList().find(n => (n.discovered !== false) && Math.abs(n.x - p.x) + Math.abs(n.y - p.y) <= 1);
  }
  function tool(label, action, glyph, cls = '') {
    const art = { party: 'objects/items/ball.png', bag: 'scenes/emerald-loot-bag/sprite.png', dex: 'objects/items/scope-lens.png', buildings: 'scenes/emerald-metatiles/house.png', missions: 'objects/items/coin-case.png' }[action];
    return `<button class="x-tool ${cls}" data-action="${action}" aria-label="${label}"><span>${art ? `<img class="x-tool-art" src="rogue/assets/${art}" alt="">` : glyph}</span><small>${label}</small></button>`;
  }
  const RELICS = E.RELICS || {};
  const biomeOf = depth => depth < 12 ? 'forest' : depth < 24 ? 'coast' : 'summit';
  const biomeLabel = b => ({ forest: '外围密林', coast: '海岸浅滩', summit: '山巅险境' })[b] || '外围密林';
  const threatMeta = t => t >= 70 ? { label: '高危', cls: 'is-danger' } : t >= 35 ? { label: '警戒', cls: 'is-warn' } : { label: '安全', cls: 'is-safe' };
  const relicIcon = id => `<img class="item-sprite" src="rogue/assets/objects/items/${id}.png" alt="${esc(RELICS[id]?.name || id)}" draggable="false">`;
  function readyCampCount() {
    const prod = B.production(state.profile).filter(p => p.amount > 0).length;
    const jobs = B.jobs(state.profile).filter(j => j.ready).length;
    return prod + jobs;
  }
  function compassInfo() {
    if (!field()) return null;
    const pos = state.expedition.position;
    const exits = state.expedition.points.filter(p => p.type === 'exit' && !p.locked);
    if (!exits.length) return { arrow: '◎', label: '接应点未开', dist: 0 };
    const nearest = exits.slice().sort((a, b) => (Math.abs(a.x - pos.x) + Math.abs(a.y - pos.y)) - (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)))[0];
    const dx = nearest.x - pos.x, dy = nearest.y - pos.y, dist = Math.abs(dx) + Math.abs(dy);
    if (dist === 0) return { arrow: '✦', label: '已抵接应点', dist: 0 };
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const arrow = ax > ay * 2 ? (dx > 0 ? '→' : '←') : ay > ax * 2 ? (dy > 0 ? '↓' : '↑') : dx > 0 ? (dy > 0 ? '↘' : '↗') : (dy > 0 ? '↙' : '↖');
    return { arrow, label: nearest.label.replace('接应点', ''), dist };
  }
  function squadChips() {
    return activeParty().slice(0, 3).map(mon => {
      const pct = Math.max(0, Math.min(100, Math.round(mon.hp / mon.maxHp * 100)));
      return `<button class="x-squad-chip ${mon.hp <= 0 ? 'is-fainted' : ''}" data-action="inspect-mon" data-uid="${esc(mon.uid)}" aria-label="查看${sp(mon.id).name}">${img(mon.id)}<span class="x-mini-hp"><i style="width:${pct}%"></i></span></button>`;
    }).join('');
  }
  function subhudHTML() {
    const inside = field(), ex = state.expedition;
    if (inside) {
      const tm = threatMeta(ex.threat || 0), bio = biomeLabel(biomeOf(ex.maxDepth || 0)), comp = compassInfo();
      return `<div class="x-squad-chips" id="x-squad-chips">${squadChips()}</div><div class="x-status-pills" id="x-status-pills"><span class="x-pill">${bio}</span><span class="x-pill x-pill--threat ${tm.cls}">${tm.label} ${ex.threat || 0}</span><button class="x-pill x-pill--compass" data-action="exit-guide">${comp.arrow} ${comp.dist ? `${comp.label} ${comp.dist}m` : comp.label}</button></div>`;
    }
    const ready = readyCampCount();
    return `<div class="x-squad-chips" id="x-squad-chips">${squadChips()}</div><div class="x-status-pills" id="x-status-pills">${ready ? `<button class="x-pill is-ready" data-action="buildings">● ${ready}项可收获</button>` : ''}<button class="x-pill x-pill--link" data-action="missions">★ 履历 · 成就</button></div>`;
  }
  function questBarHTML() {
    if (!state.profile.starterChosen) return '';
    const q = S.getQuestView(state.profile, field() ? state.expedition : null);
    if (q.allDone) return `<div class="x-quest-bar is-done"><span class="x-quest-badge">终章完成</span><strong>自由远征探索中</strong><button class="x-quest-btn" data-action="missions">履历</button></div>`;
    const ch = q.chapter, prog = q.progress;
    const actionBtn = q.canClaim
      ? `<button class="x-quest-btn is-claim" data-action="claim-quest" data-id="${ch.id}">领取奖励</button>`
      : `<button class="x-quest-btn" data-action="guide-quest">${esc(q.guide?.label || '前往')}</button>`;
    return `<div class="x-quest-bar ${q.canClaim ? 'is-claimable' : ''} ${questCollapsed ? 'is-collapsed' : ''}"><div class="x-quest-head"><span class="x-quest-badge">${ch.chapterLabel}</span><strong>${esc(ch.title)}</strong><small>${prog.cur}/${prog.max}</small><button class="x-quest-toggle" data-action="toggle-quest" aria-label="折叠或展开任务">${questCollapsed ? '▸' : '▾'}</button></div>${questCollapsed ? '' : `<div class="x-quest-body"><p>${esc(ch.targetHint)}</p>${actionBtn}</div>`}</div>`;
  }
  function hud() {
    const ex = state.expedition, inside = field(), leader = activeParty().find(m => m.hp > 0) || activeParty()[0];
    return `<header class="x-hud"><button class="x-avatar" data-action="party" aria-label="查看队伍">${leader ? img(leader.id) : '<span class="brand-ball"></span>'}</button><div class="x-location"><strong>${inside ? '常青林地' : '常青营地'}</strong><small id="x-location-sub">${inside ? `深度 ${ex.maxDepth || 0} · 步数 ${ex.steps || 0}` : '小队探索 · 营地建舍'}</small></div><div class="x-wallet" id="x-wallet">¥ ${state.profile.money}</div>${tool('设置', 'settings', '☷')}</header><div class="x-subhud" id="x-subhud">${subhudHTML()}</div><div class="x-quest-wrap" id="x-quest-wrap">${questBarHTML()}</div><nav class="x-toolbar" aria-label="游戏功能">${tool('队伍', 'party', '◉')}${tool('背包', 'bag', '▣')}${inside ? tool('地图', 'exit-guide', '↗') : tool('建造', 'buildings', '⌂')}${tool('图鉴', 'dex', '▤')}</nav>`;
  }
  function statsHTML() {
    const inside = field(), ex = state.expedition;
    if (inside) {
      const rCount = (ex.relics?.length || 0) + (ex.pendingLoot.relics?.length || 0);
      const ballN = (ex.bag.ball || 0) + (ex.bag.greatball || 0) + (ex.bag.ultraball || 0);
      return `<span>捕获 ${ex.stats.captures}</span><span>击退 ${ex.stats.battles}</span><span>球 ×${ballN}</span>${rCount ? `<span>护符 ${rCount}</span>` : ''}`;
    }
    const relicsN = (state.profile.relics || []).length;
    return `<span>零件 ${state.profile.materials.scrap}</span><span>晶石 ${state.profile.materials.crystal}</span><span>树果 ${state.profile.materials.herb}</span>${relicsN ? `<span>护符 ${relicsN}/11</span>` : ''}`;
  }
  function bottom() {
    const inside = field();
    return `<div class="x-bottom"><div class="x-field-stats" id="x-field-stats">${statsHTML()}</div><div class="x-controls"><div class="x-joy-zone" id="x-joy-zone" aria-label="移动摇杆"><div class="x-joystick" id="x-joystick"><span class="x-joy-ring"></span><span class="x-joy-dir x-joy-dir--n">▲</span><span class="x-joy-dir x-joy-dir--w">◀</span><span class="x-joy-dir x-joy-dir--e">▶</span><span class="x-joy-dir x-joy-dir--s">▼</span><span class="x-joy-knob" id="x-joy-knob"></span></div></div><div class="x-context">${inside ? `<div class="x-exp-bar"><span>EXP</span><i><b id="x-exp-fill" style="width:${rtSession ? Math.min(100, Math.round(rtSession.exp / rtSession.expToNext * 100)) : 0}%"></b></i></div>` : ''}<span id="x-hint">滑动摇杆或点击地面移动</span><div class="x-action-row">${inside ? `<button class="x-burst-btn" id="x-burst" data-action="rt-burst">合击</button>` : ''}<button class="x-action" id="x-interact" data-action="interact-near">交互</button></div></div></div></div>`;
  }
  function battleHTML(b) {
    const player = b.player[b.pi], enemy = b.enemies[b.ei], command = b.phase === 'command' && !busy;
    const biome = field() ? biomeOf(state.expedition?.maxDepth || 0) : 'forest';
    const relicsBar = (b.relics || []).map(id => `<span class="x-battle-relic" title="${esc(RELICS[id]?.name || id)}">${relicIcon(id)}</span>`).join('');
    const highThreat = (state.expedition?.threat || 0) >= 70;
    function panel(mon, side) { return `<div class="battle-hud battle-hud--${side}"><div class="hud-name"><strong>${sp(mon.id).name}</strong><span>Lv.${mon.level}</span></div><div class="hud-types">${tags(mon.id)}${mon.status ? `<span class="status-tag">${types[mon.status]}</span>` : ''}</div>${hp(mon)}<div class="hud-footer"><span>HP ${mon.hp} / ${mon.maxHp}</span><small>${side === 'enemy' ? b.catchable ? '可捕捉' : '敌对训练家' : '同行伙伴'}</small></div></div>`; }
    return `<section class="x-battle-layer"><div class="battle-topline"><strong>${esc(b.trainer?.name || b.trainer || '野外遭遇')}${highThreat ? '<em class="x-threat-tag">高危</em>' : ''}</strong><div class="x-battle-relics">${relicsBar}</div><span>回合 ${b.turn + 1}</span></div><div class="battle-stage" data-biome="${biome}">${panel(enemy, 'enemy')}<div class="battle-platform battle-platform--enemy"></div>${img(enemy.id, 'battle-sprite battle-sprite--enemy', false, true)}<div class="battle-platform battle-platform--player"></div>${img(player.id, 'battle-sprite battle-sprite--player', true, true)}${panel(player, 'player')}</div><div class="battle-dialogue" role="status"><span>▶</span><p id="battle-message">${esc(battleMessage || (b.phase === 'switch' ? '选择下一位伙伴上场。' : sp(player.id).name + '等待你的指令。'))}</p>${btn('战报', 'battle-log', '', 'is-text')}</div>${b.phase === 'switch' ? `<div class="x-switch-grid">${b.player.map((m, index) => btn(img(m.id) + `<span>${sp(m.id).name}<small>${m.hp}/${m.maxHp}</small></span>`, 'switch', `data-index="${index}" ${index === b.pi || m.hp <= 0 || busy ? 'disabled' : ''}`)).join('')}</div>` : `<div class="move-grid">${player.moves.map((slot, index) => { const move = C.MOVES[slot.id], mult = C.effectiveness(move.type, sp(enemy.id).types); return `<button class="move-button" style="--type-color:${C.TYPES[move.type].color}" data-action="move" data-index="${index}" ${!command || (!slot.pp && player.moves.some(m => m.pp > 0)) ? 'disabled' : ''}><div class="move-main"><strong>${move.name}</strong><span>${C.TYPES[move.type].name} · ${move.category === 'status' ? '变化' : '威力 ' + move.power}</span></div><div class="move-meta"><strong>${slot.pp}/${slot.maxPp}</strong><small>${move.category === 'status' ? '状态招式' : mult >= 2 ? '效果绝佳 ×' + mult : mult < 1 ? '效果不佳 ×' + mult : 'PP'}</small></div></button>`; }).join('')}</div><div class="battle-actions">${btn('捕捉', 'balls', !command || !b.catchable ? 'disabled' : '')}${btn('换人', 'switch-menu', !command ? 'disabled' : '')}${btn('道具', 'bag', !command ? 'disabled' : '')}${btn('逃离', 'flee', !command || b.kind !== 'wild' ? 'disabled' : '')}</div>`}</section>`;
  }
  function updateJoyVisual(dx, dy, baseX = 0, baseY = 0, knobX = null, knobY = null, active = false, angle = null) {
    const zone = document.getElementById('x-joy-zone'), stick = document.getElementById('x-joystick'), knob = document.getElementById('x-joy-knob');
    if (!zone || !stick || !knob) return;
    zone.classList.toggle('is-active', active);
    const hasVec = Math.hypot(dx, dy) > .01;
    stick.classList.toggle('dir-n', hasVec && dy < -.25);
    stick.classList.toggle('dir-s', hasVec && dy > .25);
    stick.classList.toggle('dir-w', hasVec && dx < -.25);
    stick.classList.toggle('dir-e', hasVec && dx > .25);
    stick.classList.toggle('has-dir', angle !== null);
    if (angle !== null) stick.style.setProperty('--joy-angle', angle.toFixed(1) + 'deg');
    stick.style.transform = baseX || baseY ? `translate3d(${baseX.toFixed(1)}px, ${baseY.toFixed(1)}px, 0)` : '';
    const kx = knobX !== null ? knobX : dx * 22, ky = knobY !== null ? knobY : dy * 22;
    knob.style.transform = kx || ky ? `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)` : '';
  }
  function stopDialogueTyping() {
    if (dialogueState?.typingTimer) { clearInterval(dialogueState.typingTimer); dialogueState.typingTimer = null; }
  }
  function renderDialogue() {
    if (!dialogueLayer) return;
    if (!dialogueState) { dialogueLayer.innerHTML = ''; return; }
    const line = dialogueState.lines[dialogueState.index];
    const shown = line.text.slice(0, dialogueState.revealed);
    const done = dialogueState.revealed >= line.text.length;
    dialogueLayer.innerHTML = `<div class="x-dialogue-overlay" role="dialog" aria-modal="true" aria-label="${esc(dialogueState.title)}"><div class="x-dialogue-card" data-action="next-dialogue"><button type="button" class="x-dialogue-skip" data-action="skip-dialogue">跳过</button><div class="x-dialogue-portrait"><img src="${esc(line.portrait)}" alt="${esc(line.name)}" draggable="false"></div><div class="x-dialogue-content"><div class="x-dialogue-meta"><strong>${esc(line.name)}</strong><span>${esc(line.role)}</span><small>${dialogueState.index + 1}/${dialogueState.lines.length}</small></div><p>${esc(shown)}</p><span class="x-dialogue-next">${done ? (dialogueState.index + 1 < dialogueState.lines.length ? '▼ 点击继续' : '✦ 点击完成') : '…'}</span></div></div></div>`;
  }
  function startDialogueTyping() {
    stopDialogueTyping();
    if (!dialogueState) return;
    const line = dialogueState.lines[dialogueState.index];
    if (state.settings.reducedMotion) { dialogueState.revealed = line.text.length; renderDialogue(); return; }
    dialogueState.revealed = 0; renderDialogue();
    dialogueState.typingTimer = setInterval(() => {
      if (!dialogueState) return stopDialogueTyping();
      dialogueState.revealed = Math.min(line.text.length, dialogueState.revealed + 1);
      const p = dialogueLayer?.querySelector('.x-dialogue-content p');
      if (p) p.textContent = line.text.slice(0, dialogueState.revealed);
      if (dialogueState.revealed >= line.text.length) { stopDialogueTyping(); renderDialogue(); }
    }, 24);
  }
  function finishDialogue() {
    if (!dialogueState) return;
    const cb = dialogueState.onDone;
    stopDialogueTyping(); dialogueState = null; renderDialogue();
    if (typeof cb === 'function') cb();
  }
  function advanceDialogue() {
    if (!dialogueState) return;
    const line = dialogueState.lines[dialogueState.index];
    if (dialogueState.revealed < line.text.length) {
      stopDialogueTyping(); dialogueState.revealed = line.text.length; renderDialogue(); return;
    }
    A.play('confirm');
    if (dialogueState.index + 1 < dialogueState.lines.length) {
      dialogueState.index++; startDialogueTyping();
    } else finishDialogue();
  }
  function playDialogue(eventId, onDone, force = false) {
    const dlg = S.getDialogue(eventId);
    if (!dlg || (!force && S.hasSeenEvent(state.profile, eventId))) { if (typeof onDone === 'function') onDone(); return; }
    S.markEventSeen(state.profile, eventId); save();
    stopWalkingInput(); cancelHold();
    dialogueState = { id: dlg.id, title: dlg.title, lines: dlg.lines, index: 0, revealed: 0, typingTimer: null, onDone };
    startDialogueTyping();
  }
  function walkingInput(dx, dy) {
    if (modal || dialogueState || busy || !state.profile.starterChosen || !world) return;
    if (world.setAnalog) {
      activeDir = [dx, dy];
      world.setAnalog(dx, dy);
    } else if (dx !== activeDir[0] || dy !== activeDir[1]) {
      activeDir = [dx, dy];
      if (world.setDirection) world.setDirection(dx, dy); else world.step?.(dx, dy);
    }
    if (!joyState) {
      const deg = Math.hypot(dx, dy) > .01 ? Math.atan2(dy, dx) * 180 / Math.PI : null;
      updateJoyVisual(dx, dy, 0, 0, null, null, false, deg);
    }
  }
  function applyKeyboardAnalog() {
    let sx = 0, sy = 0;
    for (const key of directionKeys) {
      const vec = directionMap[key];
      if (vec) { sx += vec[0]; sy += vec[1]; }
    }
    sx = Math.max(-1, Math.min(1, sx));
    sy = Math.max(-1, Math.min(1, sy));
    const len = Math.hypot(sx, sy);
    if (len < .01) stopWalkingInput();
    else walkingInput(sx / len, sy / len);
  }
  function stopWalkingInput() {
    directionPointer = null; directionKeys = []; joyState = null; activeDir = [0, 0];
    world?.setAnalog?.(0, 0);
    world?.setDirection?.(0, 0);
    updateJoyVisual(0, 0);
  }
  function directionDown(event) {
    const zone = event.target.closest('#x-joy-zone');
    if (!zone || modal || dialogueState || busy || !state.profile.starterChosen || directionPointer !== null) return;
    event.preventDefault();
    const rect = zone.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    directionPointer = event.pointerId; directionKeys = [];
    joyState = { cx, cy, ox: event.clientX, oy: event.clientY };
    zone.setPointerCapture?.(event.pointerId);
    updateJoyVisual(0, 0, joyState.ox - cx, joyState.oy - cy, 0, 0, true, null);
  }
  function directionMove(event) {
    if (directionPointer !== event.pointerId || !joyState) return;
    if (modal || dialogueState || busy || !world) { stopWalkingInput(); return; }
    event.preventDefault();
    const R = 38, F = 54, D = 10, maxBase = 88;
    let vx = event.clientX - joyState.ox, vy = event.clientY - joyState.oy, dist = Math.hypot(vx, vy);
    if (dist > F) {
      const shift = (dist - F) / dist;
      const nx = joyState.ox + vx * shift, ny = joyState.oy + vy * shift;
      const bx = nx - joyState.cx, by = ny - joyState.cy, bd = Math.hypot(bx, by);
      if (bd > maxBase) { joyState.ox = joyState.cx + bx / bd * maxBase; joyState.oy = joyState.cy + by / bd * maxBase; }
      else { joyState.ox = nx; joyState.oy = ny; }
      vx = event.clientX - joyState.ox; vy = event.clientY - joyState.oy; dist = Math.hypot(vx, vy);
    }
    const k = dist > 0 ? Math.min(dist, R) / dist : 0, kx = vx * k, ky = vy * k;
    let ax = 0, ay = 0, deg = null;
    if (dist >= D) {
      const power = .45 + .55 * Math.min(1, (dist - D) / (R - D));
      ax = (vx / dist) * power; ay = (vy / dist) * power;
      deg = Math.atan2(vy, vx) * 180 / Math.PI;
      activeDir = [ax, ay];
      if (world.setAnalog) world.setAnalog(ax, ay);
      else {
        const gx = Math.abs(vx) >= Math.abs(vy) ? (vx > 0 ? 1 : -1) : 0;
        const gy = Math.abs(vy) > Math.abs(vx) ? (vy > 0 ? 1 : -1) : 0;
        world.setDirection?.(gx, gy);
      }
    } else if (activeDir[0] || activeDir[1]) {
      activeDir = [0, 0];
      world.setAnalog?.(0, 0);
      world.setDirection?.(0, 0);
    }
    updateJoyVisual(ax, ay, joyState.ox - joyState.cx, joyState.oy - joyState.cy, kx, ky, true, deg);
  }
  function directionUp(event) { if (directionPointer === event.pointerId) stopWalkingInput(); }
  function updateRtControls() {
    if (!field() || state.expedition?.phase !== 'field' || !rtSession) return;
    const expFill = document.getElementById('x-exp-fill');
    if (expFill) expFill.style.width = Math.min(100, Math.round(rtSession.exp / rtSession.expToNext * 100)) + '%';
    const burst = document.getElementById('x-burst');
    if (burst) {
      const cd = rtSession.burstCd || 0;
      burst.disabled = busy || cd > 0;
      burst.classList.toggle('is-cooling', cd > 0);
      burst.textContent = cd > 0 ? `合击 ${Math.ceil(cd)}s` : '合击 ✦';
    }
    if (!pointNear()) {
      const action = document.getElementById('x-interact'), hint = document.getElementById('x-hint');
      const actor = world?.getActor?.()?.actor;
      const target = RT.findCatchTarget(rtSession, actor);
      if (action) {
        action.classList.toggle('is-catch', !!target);
        action.disabled = busy || !target;
        action.textContent = target ? (target.hp / target.maxHp <= 0.5 ? '收服!' : '收服') : '交互';
      }
      if (hint) hint.textContent = target ? `靠近 ${sp(target.speciesId).name} · 点【收服】抛球` : '拖动摇杆向前探索';
    } else {
      const action = document.getElementById('x-interact');
      if (action) action.classList.remove('is-catch');
    }
  }
  function spawnPointMobs(point, elite) {
    if (!rtSession || !state.expedition) return;
    const map = state.expedition.map;
    const depth = Math.max(2, map.h - 2 - point.y);
    const party = state.expedition.party || [];
    const avgLv = party.length ? party.reduce((s, m) => s + (m.level || 5), 0) / party.length : 8;
    const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const eliteIds = [23, 109];
    let spawned = 0;
    for (const [ox, oy] of offsets) {
      if (spawned >= 2) break;
      const tx = point.x + ox, ty = point.y + oy;
      if (!['.', ','].includes(map.tiles[ty]?.[tx])) continue;
      const speciesId = elite ? eliteIds[spawned % eliteIds.length] : (spawned === 0 ? 19 : 25);
      const dataSp = D.species[speciesId] || { name: '野生精灵', types: ['normal'], base: [45, 45, 45, 45, 45, 45] };
      const level = Math.max(2, Math.min(100, Math.floor(avgLv + depth / 5 + (elite ? 3 : 0))));
      const maxHp = Math.max(22, Math.round((dataSp.base[0] * 0.45 + level * 2.8 + 14) * (elite ? 1.85 : 1.1)));
      rtSession.mobs.push({
        id: rtSession.nextId++,
        speciesId,
        name: dataSp.name,
        types: (dataSp.types || ['normal']).slice(),
        level,
        hp: maxHp,
        maxHp,
        x: (tx + 0.5) * 16,
        y: (ty + 1) * 16,
        vx: 0,
        vy: 0,
        elite: !!elite,
        flash: 0.25,
        capturing: false,
        wanderDir: { x: 0, y: 0 },
        wanderTimer: 0.4
      });
      spawned++;
    }
  }
  function throwBestBall(target) {
    if (!rtSession || !field() || !target) return false;
    const bag = state.expedition.bag;
    const actor = world?.getActor?.()?.actor;
    if (!actor) return false;
    let ballId = ['ultraball', 'greatball', 'ball'].find(id => (bag[id] || 0) > 0);
    if (ballId) bag[ballId]--;
    else { ballId = 'ball'; toast('随身精灵球已用尽，使用营地应急标准球！'); }
    const ok = RT.throwBall(rtSession, actor, target, ballId);
    if (ok) { queueSave(); updateHUD(); updateRtControls(); }
    return ok;
  }
  function ensureRtSession() {
    if (!field() || state.expedition?.phase !== 'field') { rtSession = null; return null; }
    const ex = state.expedition;
    if (!rtSession || rtSession.expeditionId !== ex.id) {
      let lastDamageHud = 0;
      rtSession = RT.createSession({
        map: ex.map,
        expedition: ex,
        profile: state.profile,
        callbacks: {
          onSound(kind) { if (A && typeof A.play === 'function') A.play(kind); },
          onKill(mob) {
            if (!state.expedition || state.expedition.settled) return;
            E.bankRealtimeReward(state.profile, state.expedition, { kills: 1, eliteKill: !!mob.elite });
            if (mob.elite) {
              const owned = new Set([...(state.profile.relics || []), ...(state.expedition.relics || []), ...(state.expedition.pendingLoot.relics || [])]);
              const missing = Object.keys(E.RELICS).filter(id => !owned.has(id));
              if (missing.length) {
                const drop = missing[Math.floor(Math.random() * missing.length)];
                if (!Array.isArray(state.expedition.pendingLoot.relics)) state.expedition.pendingLoot.relics = [];
                state.expedition.pendingLoot.relics.push(drop);
                toast(`击败领主 ${mob.name}！获得护符【${E.RELICS[drop].name}】！`, true);
              } else {
                E.bankRealtimeReward(state.profile, state.expedition, { money: 220 });
                toast(`击败领主 ${mob.name}！获得赏金 ¥220！`);
              }
            }
            const statsEl = document.getElementById('x-field-stats'); if (statsEl) statsEl.innerHTML = statsHTML();
            const questEl = document.getElementById('x-quest-wrap'); if (questEl) questEl.innerHTML = questBarHTML();
            queueSave();
          },
          onOrbPickup(orb) {
            if (!state.expedition || state.expedition.settled) return;
            if (orb.kind === 'money') E.bankRealtimeReward(state.profile, state.expedition, { money: orb.amount });
            else if (orb.kind === 'material') E.bankRealtimeReward(state.profile, state.expedition, { materials: { [orb.material]: orb.amount } });
            const wallet = document.getElementById('x-wallet'); if (wallet) wallet.textContent = '¥ ' + state.profile.money;
            const statsEl = document.getElementById('x-field-stats'); if (statsEl) statsEl.innerHTML = statsHTML();
            queueSave();
          },
          onLevelUp() {
            if (!state.expedition || state.expedition.settled) return;
            const evts = E.bankRealtimeReward(state.profile, state.expedition, { levelUps: 1 });
            A.play('evolve');
            const evo = evts.find(e => e.type === 'evolve');
            if (evo) toast(evo.text, true);
            const subhud = document.getElementById('x-subhud'); if (subhud) subhud.innerHTML = subhudHTML();
            world?.refresh?.({ party: activeParty() });
            queueSave();
          },
          onCapture(mob) {
            if (!state.expedition || state.expedition.settled) return;
            const res = E.bankRealtimeCapture(state.profile, state.expedition, mob.speciesId, mob.level);
            A.play('capture');
            toast(`已收服 ${sp(mob.speciesId).name} Lv.${mob.level}${res.isNew ? '（登录新图鉴！）' : '（已送回营地仓库）'}`);
            updateHUD();
            queueSave();
          },
          onDamageParty() {
            const now = performance.now();
            if (now - lastDamageHud < 180) return;
            lastDamageHud = now;
            const subhud = document.getElementById('x-subhud'); if (subhud) subhud.innerHTML = subhudHTML();
          },
          onPartyKO() {
            if (!state.expedition || state.expedition.settled) return;
            toast('伙伴体力耗尽，已安全护送回营地休整（宠物与收获全部保留）！', true);
            E.safeReturnToBase(state.profile, state.expedition, false);
            rtSession = null;
            save();
            setTimeout(() => { modal = { type: 'result', forced: true }; render(); }, 300);
          }
        }
      });
    }
    return {
      tick(dt, actor, followers, walkableFn) {
        if (!rtSession || modal || dialogueState || busy || !state.expedition || state.expedition.phase !== 'field') return;
        RT.step(rtSession, dt, actor, followers, state.expedition.party, state.expedition.relics || [], walkableFn);
        updateRtControls();
      },
      draw(ctx, time, getSprite, reduced) {
        if (rtSession) RT.draw(ctx, rtSession, time, getSprite, reduced);
      },
      getPartyAnim(i) {
        return rtSession?.partyAttackAnims?.[i] || 0;
      },
      isBursting() {
        return (rtSession?.burstGlow || 0) > 0;
      }
    };
  }
  function render() {
    stopWalkingInput();
    if (world) world.destroy(); world = null; if (window.MistFX) MistFX.destroy();
    if (!field()) rtSession = null;
    document.body.className = 'extraction-game' + (state.settings.reducedMotion ? ' reduced-motion' : '');
    document.body.dataset.screen = playback || state.expedition?.phase === 'battle' ? 'battle' : field() ? 'field' : 'base';
    const fighting = playback || (state.expedition?.phase === 'battle' && state.expedition.battle);
    root.innerHTML = `<div class="x-app">${hud()}<main class="x-world"><div id="world"></div>${fighting ? battleHTML(fighting) : ''}</main>${fighting ? '' : bottom()}</div>`;
    if (fighting) { MistFX.mount(root.querySelector('.battle-stage'), state.settings); A.setScene(fighting.kind === 'trainer' || fighting.kind === 'boss' || (state.expedition?.threat || 0) >= 70 ? 'boss' : 'battle'); }
    else {
      const inside = field(), ex = state.expedition;
      world = MistWorld.mount(document.getElementById('world'), { mode: inside ? 'field' : 'base', map: inside ? ex.map : baseMap, position: inside ? ex.position : campPosition(), points: viewPoints(), party: activeParty(), explored: inside ? ex.explored : null, threat: inside ? ex.threat : 0, seed: inside ? ex.seed : 'MISTBOUND-CAMP', biome: 'forest', reducedMotion: state.settings.reducedMotion, realtime: inside ? ensureRtSession() : null, onStep: step, onInteract: openPoint });
      updateHUD(); A.setScene(inside ? 'route' : 'home');
    }
    if (state.expedition?.phase === 'capture') modal = { type: 'capture', forced: true };
    if (state.expedition && ['extracted', 'lost'].includes(state.expedition.phase)) modal = { type: 'result', forced: true };
    renderModal();
    if (!modal && !fighting && pendingIntroEvent && !dialogueState) {
      const evt = pendingIntroEvent; pendingIntroEvent = null;
      if (evt === 'intro-opening') playDialogue('intro-opening', () => { modal = { type: 'starter', forced: true }; renderModal(); });
      else playDialogue(evt);
    }
  }
  function updateHUD() {
    const near = pointNear(), action = document.getElementById('x-interact'), hint = document.getElementById('x-hint');
    if (action) { action.disabled = !near || busy; action.textContent = near ? near.type === 'exit' ? field() ? '回营' : '出发' : field() ? '调查' : '进入' : '交互'; action.classList.remove('is-catch'); }
    if (hint) hint.textContent = near ? near.label : '滑动摇杆或点击地面移动';
    const wallet = document.getElementById('x-wallet'); if (wallet) wallet.textContent = '¥ ' + state.profile.money;
    const sub = document.getElementById('x-location-sub'); if (sub && field()) sub.textContent = `深度 ${state.expedition.maxDepth || 0} · 步数 ${state.expedition.steps || 0}`;
    const subhud = document.getElementById('x-subhud'); if (subhud) subhud.innerHTML = subhudHTML();
    const questWrap = document.getElementById('x-quest-wrap'); if (questWrap) questWrap.innerHTML = questBarHTML();
    const stats = document.getElementById('x-field-stats'); if (stats) stats.innerHTML = statsHTML();
    if (field()) updateRtControls();
  }
  function step(dx, dy) {
    const inside = field(), position = inside ? state.expedition.position : campPosition();
    if (modal || dialogueState || busy || !state.profile.starterChosen) return { position, phase: inside ? state.expedition.phase : 'base', blocked: true };
    try {
      if (inside) {
        const prevThreat = state.expedition.threat || 0;
        const result = E.move(state.profile, state.expedition, dx, dy, { noEncounter: true });
        const nowThreat = state.expedition.threat || 0;
        if (prevThreat < 35 && nowThreat >= 35) toast('林地气氛变得紧张，警戒度升至【警戒】。');
        else if (prevThreat < 70 && nowThreat >= 70) toast('警戒度达到【高危】！强敌巡逻已惊动！', true);
        queueSave(); updateHUD();
        if (state.expedition.phase !== 'field') { save(); setTimeout(render, 100); }
        else if (state.expedition.maxDepth >= 28 && !S.hasSeenEvent(state.profile, 'field-summit-unlock')) {
          setTimeout(() => playDialogue('field-summit-unlock'), 50);
        } else if (state.expedition.maxDepth >= 14 && !S.hasSeenEvent(state.profile, 'field-coast-unlock')) {
          setTimeout(() => playDialogue('field-coast-unlock'), 50);
        }
        if (messages(result).length) notify(result);
        return { position: state.expedition.position, phase: state.expedition.phase, points: viewPoints(), explored: state.expedition.explored, threat: state.expedition.threat };
      }
      const x = position.x + dx, y = position.y + dy, tile = baseMap.tiles[y]?.[x];
      if (!['.', ','].includes(tile)) return { position, phase: 'base', blocked: true };
      state.profile.campPosition = { x, y }; queueSave(); updateHUD(); return { position: { x, y }, phase: 'base', points: viewPoints() };
    } catch (_) { return { position, phase: inside ? state.expedition.phase : 'base', blocked: true }; }
  }
  function openPoint(id) {
    if (busy || modal || dialogueState || !state.profile.starterChosen || (field() && state.expedition.phase !== 'field')) return;
    const point = pointList().find(p => p.id === id); if (!point) return;
    const p = field() ? state.expedition.position : campPosition();
    if (Math.abs(point.x - p.x) + Math.abs(point.y - p.y) > 1) { toast('先走到附近再交互。'); return; }
    if (!field()) { if (id === 'gate') prepareDeploy(); else show('building', { id }); }
    else if (point.type === 'exit') { if (point.x !== p.x || point.y !== p.y) world?.walkTo?.(point.x, point.y); else show('extract', { id }); }
    else if (point.type === 'nest' && !point.searched) {
      point.searched = true; point.encounterDone = true;
      spawnPointMobs(point, false);
      toast('惊动了巢穴野生精灵！小队正在自动应战，残血时按【收服】！');
      A.play('confirm');
      save(); updateHUD(); world?.refresh?.({ points: viewPoints(), explored: state.expedition.explored, threat: state.expedition.threat, party: activeParty() });
    } else if (point.type === 'elite' && !point.searched) {
      const triggerElite = () => {
        point.searched = true; point.encounterDone = true;
        spawnPointMobs(point, true);
        toast('火箭队暗影小队现身！击败可掉落强力护符与大量奖励！', true);
        A.play('confirm');
        save(); updateHUD(); world?.refresh?.({ points: viewPoints(), explored: state.expedition.explored, threat: state.expedition.threat, party: activeParty() });
      };
      if (!S.hasSeenEvent(state.profile, 'field-rocket-meet')) playDialogue('field-rocket-meet', triggerElite);
      else triggerElite();
    } else if (['cache', 'supply', 'research'].includes(point.type)) {
      if (point.searched) { toast('这里已经搜寻过了。'); return; }
      try {
        const result = E.search(state.profile, state.expedition, point.id);
        const summary = messages(result).join(' · ') || '获得了探索收获！';
        A.play('reward');
        showLootBanner(point.label, summary);
        save(); updateHUD();
        world?.refresh?.({ points: viewPoints(), explored: state.expedition.explored, threat: state.expedition.threat, party: activeParty() });
        if ((state.expedition.lootUnits || 0) > 0 && !S.hasSeenEvent(state.profile, 'field-first-loot')) {
          setTimeout(() => playDialogue('field-first-loot'), 450);
        }
      } catch (err) {
        toast(err.message || '背包容量不足。', true);
      }
    } else show('point', { id });
  }
  function show(type, data = {}) { stopWalkingInput(); cancelHold(); modal = { type, ...data }; renderModal(); }
  function close() { if (modal?.forced) return; cancelHold(); modal = null; overlay.innerHTML = ''; updateHUD(); }
  function costLabel(cost) { return Object.keys(cost || {}).filter(k => cost[k] > 0).map(k => `${materialNames[k] || k} ${cost[k]}`).join(' · '); }
  function monCard(mon, action, extra = '') { return `<button class="x-mon-card" data-action="${action}" data-uid="${esc(mon.uid)}" ${extra}>${img(mon.id)}<div><strong>${sp(mon.id).name} <small>Lv.${mon.level}</small></strong><div>${tags(mon.id)}</div>${hp(mon)}<small>${mon.hp}/${mon.maxHp} ${types[mon.status] || ''}${mon.wounded ? ' · 重伤' : ''}</small></div></button>`; }
  function prepareDeploy() {
    selected = mons().filter(mon => mon.hp > 0 && !B.isAssigned(state.profile, mon.uid)).slice(0, 3).map(mon => mon.uid);
    carried = Object.fromEntries(Object.keys(C.ITEMS).map(id => [id, Math.min(state.profile.bag[id] || 0, ({ potion: 2, ball: 5, greatball: 1, ether: 1, revive: 1 })[id] || 0)]));
    const ownedRelics = state.profile.relics || [];
    selectedRelics = selectedRelics.filter(id => ownedRelics.includes(id)).slice(0, 2);
    if (!selectedRelics.length && ownedRelics.length) selectedRelics = ownedRelics.slice(0, 2);
    show('deploy');
  }
  function minimapHTML() {
    const ex = state.expedition, { w, h, tiles } = ex.map, seen = new Set(ex.explored || []), pos = ex.position;
    const poiMap = new Map();
    for (const p of ex.points) {
      if (p.type === 'exit' || p.discovered) poiMap.set(p.y * w + p.x, p);
    }
    let cells = '';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x, isPlayer = pos.x === x && pos.y === y, poi = poiMap.get(idx);
        let cls = seen.has(idx) ? ({ '.': 'is-grass', ',': 'is-road', '#': 'is-wall', '~': 'is-water' }[tiles[y][x]] || 'is-grass') : 'is-fog';
        if (poi) cls += ` has-poi poi-${poi.type}${poi.searched ? ' is-done' : ''}${poi.locked ? ' is-locked' : ''}`;
        if (isPlayer) cls += ' is-player';
        cells += `<i class="${cls}"></i>`;
      }
    }
    return `<div class="x-minimap" style="--mw:${w};--mh:${h}">${cells}</div><div class="x-map-legend"><span><i class="lg-player"></i>当前位置</span><span><i class="lg-exit"></i>接应点</span><span><i class="lg-loot"></i>物资/样本</span><span><i class="lg-nest"></i>踪迹/精英</span></div>`;
  }
  function achievementsHTML() {
    const st = state.profile.stats || {}, caughtN = state.profile.caught.length, relicsN = (state.profile.relics || []).length;
    const goals = [
      { name: '初出茅庐', desc: '完成首次成功撤离', cur: st.extractions || 0, max: 1 },
      { name: '满载而归', desc: '累计带回 ¥2,000 战利品', cur: st.lootValue || 0, max: 2000 },
      { name: '野外猎手', desc: '累计捕捉带回 10 只新伙伴', cur: st.captures || 0, max: 10 },
      { name: '图鉴学者', desc: '累计收集 25 种宝可梦图鉴', cur: caughtN, max: 25 },
      { name: '护符藏家', desc: '收集 4 件不同的遗物护符', cur: relicsN, max: 4 },
      { name: '百战不殆', desc: '累计赢得 20 场野外对决', cur: st.battles || 0, max: 20 }
    ];
    return goals.map(g => {
      const done = g.cur >= g.max, pct = Math.min(100, Math.round(g.cur / g.max * 100));
      return `<article class="x-ach ${done ? 'is-done' : ''}"><div><strong>${done ? '★ ' : ''}${g.name}</strong><small>${g.desc}</small></div><span>${Math.min(g.cur, g.max)}/${g.max}</span><div class="x-progress"><i style="width:${pct}%"></i></div></article>`;
    }).join('');
  }
  function renderModal() {
    if (!modal) { overlay.innerHTML = ''; return; }
    let title = '', body = '', actions = '', m = modal;
    if (m.type === 'starter') {
      title = '欢迎来到常青营地';
      body = `<div class="x-dialogue-person">${portrait('oak')}<p>森林深处出现了异常。挑一位伙伴，收集物资、带回新的精灵，也把这里建设成你们的家。</p></div><div class="x-starter-picks">${[1, 4, 7].map(id => btn(img(id) + `<strong>${sp(id).name}</strong><span>${tags(id)}</span>`, 'starter', `data-id="${id}"`)).join('')}</div>`;
    } else if (m.type === 'deploy') {
      title = '出发整备';
      const ownedRelics = state.profile.relics || [];
      body = `<p class="x-note" style="margin-top:0">选好随行伙伴与护符即可进林自动战斗、抓宠（全程零损失，随时安全回营）。</p><div class="x-section-head"><h3>同行伙伴 <small>已选 ${selected.length}/3</small></h3>${btn('一键满编', 'auto-party', '', 'is-light x-mini-btn')}</div><div class="x-roster">${mons().map(mon => monCard(mon, 'select-mon', `${selected.includes(mon.uid) ? 'aria-pressed="true"' : ''} ${mon.hp <= 0 || B.isAssigned(state.profile, mon.uid) ? 'disabled' : ''}`)).join('')}</div><h3>佩戴护符 <small>最多2件</small></h3>${ownedRelics.length ? `<div class="x-relic-picks">${ownedRelics.map(id => `<button class="x-relic-card" data-action="select-relic" data-id="${id}" aria-pressed="${selectedRelics.includes(id)}">${relicIcon(id)}<div><strong>${RELICS[id].name} <small>${RELICS[id].rarity}</small></strong><span>${RELICS[id].description}</span></div></button>`).join('')}</div>` : `<p class="x-note">暂无护符。在林地开箱调查或击败暗影领主即可获得！</p>`}<h3>携带补给 <small>${Object.values(carried).reduce((a, b) => a + b, 0)}/${E.capacity(state.profile)}</small></h3><div class="x-loadout">${Object.keys(C.ITEMS).map(id => `<div>${icon(id)}<span>${item(id).name}<small>仓库 ${state.profile.bag[id] || 0}</small></span><button data-action="carry" data-id="${id}" data-delta="-1" aria-label="减少${item(id).name}">−</button><b>${carried[id] || 0}</b><button data-action="carry" data-id="${id}" data-delta="1" aria-label="增加${item(id).name}">+</button></div>`).join('')}</div>`;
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
      body = `<div class="x-extraction-art">↗</div><h3>${point.locked ? '传送信标尚未激活' : '准备安全返回营地？'}</h3><p>${point.locked ? `继续深入探索，达到深度${point.unlockDepth}后解锁。` : `随时可安全回营，已收服的精灵、金币与材料均会完整保留。`}</p><p class="x-note">可点击一键回营，或长按信标撤离。</p>`;
      actions = (point.locked ? `<button class="x-extract-hold" id="extract-hold" disabled><span class="hold-fill"></span><span class="hold-text">需要深度 ${point.unlockDepth}</span></button>` : btn('立即安全回营 →', 'safe-extract', '', 'is-primary')) + btn('继续探索', 'close', '', 'is-light');
    } else if (m.type === 'exit-guide') {
      title = '林地地图与安全回营';
      const pos = state.expedition.position;
      const exits = state.expedition.points.filter(p => p.type === 'exit');
      const pois = state.expedition.points.filter(p => p.type !== 'exit' && p.discovered && !p.searched);
      body = `${minimapHTML()}<div class="x-note" style="margin-bottom:8px">${btn('随时安全回营 →', 'safe-extract', '', 'is-primary')}</div><h3>营地传送点 <small>点击可自动寻路前往</small></h3><div class="x-exit-list">${exits.map(p => `<button class="x-exit-btn ${p.locked ? 'is-locked' : ''}" data-action="goto-point" data-id="${p.id}" ${p.locked ? 'disabled' : ''}><strong>${p.label}</strong><span>${p.locked ? `深度${p.unlockDepth}解锁` : `距离 ${Math.abs(p.x - pos.x) + Math.abs(p.y - pos.y)}m · 前往`}</span><small>坐标 (${p.x}, ${p.y})${p.locked ? ` · 当前深度 ${state.expedition.maxDepth}` : ' · 抵达后回营'}</small></button>`).join('')}</div>${pois.length ? `<h3>已发现搜寻点</h3><div class="x-poi-chips">${pois.map(p => `<button class="x-poi-chip" data-action="goto-point" data-id="${p.id}">${p.label} · ${Math.abs(p.x - pos.x) + Math.abs(p.y - pos.y)}m</button>`).join('')}</div>` : ''}`;
    } else if (m.type === 'capture') {
      const mon = state.expedition.pendingCapture; title = '新的伙伴';
      body = `<div class="x-capture-reveal">${img(mon.id, 'captured-sprite', false, true)}<h3>${sp(mon.id).name} · Lv.${mon.level}</h3><div>${tags(mon.id)}</div></div><p>成功撤离后，才能把这位伙伴带回营地。占用3格背包容量。</p>`;
      actions = btn('放归野外', 'release-capture', '', 'is-light') + btn('带上它', 'keep-capture', '', 'is-primary');
    } else if (m.type === 'result') {
      const ex = state.expedition, success = ex.phase === 'extracted'; title = success ? '凯旋回营' : '护送回营';
      const relicN = (ex.result?.relics || []).length;
      body = `<div class="x-result-banner is-success"><span>${success ? '✦' : '♥'}</span><h3>${success ? '小队带着收获平安回营！' : '伙伴已在营地休整恢复，所有收获已保留！'}</h3></div><p>${success ? '本次收集的战利品、护符与新收服精灵已全部存入仓库。' : '体力耗尽时自动触发安全护送，捕获的新伙伴、金币、材料与护符无任何损失。'}</p><div class="x-result-team">${ex.party.map(mon => img(mon.id)).join('')}</div><div class="x-result-stats"><span>探索深度 <b>${ex.maxDepth}</b></span><span>收服伙伴 <b>${ex.result?.captures || ex.stats?.captures || 0}</b></span><span>带回金币 <b>¥${ex.result?.money || 0}</b></span><span>行动步数 <b>${ex.steps}</b></span><span>新获护符 <b>${relicN}</b></span><span>威胁峰值 <b>${ex.threat}</b></span></div>`;
      actions = btn('返回营地', 'return-base', '', 'is-light') + btn('回营补给并再出发 →', 'quick-redeploy', '', 'is-primary');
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
      if (field()) {
        const carriedRelics = state.expedition.relics || [], lootRelics = state.expedition.pendingLoot.relics || [];
        if (carriedRelics.length) body += `<h3>随身生效护符</h3><div class="x-relic-picks">${carriedRelics.map(id => `<article class="x-relic-card">${relicIcon(id)}<div><strong>${RELICS[id].name}</strong><span>${RELICS[id].description}</span></div></article>`).join('')}</div>`;
        body += `<h3>未带出的战利品</h3><p>金币 ¥${state.expedition.pendingLoot.money} · 新伙伴 ${state.expedition.cargo.length}只${lootRelics.length ? ` · 护符 ${lootRelics.map(id => RELICS[id]?.name || id).join('、')}` : ''}</p><div class="x-cargo-mons">${state.expedition.cargo.map(mon => img(mon.id)).join('')}</div><p class="x-note">成功撤离后才能使用搜到的物资与护符。</p>`;
      } else {
        const ownedRelics = state.profile.relics || [];
        body += `<h3>护符收藏 (${ownedRelics.length}/11)</h3>${ownedRelics.length ? `<div class="x-relic-picks">${ownedRelics.map(id => `<article class="x-relic-card">${relicIcon(id)}<div><strong>${RELICS[id].name} <small>${RELICS[id].rarity}</small></strong><span>${RELICS[id].description}</span></div></article>`).join('')}</div>` : `<p class="x-note">探索林地的调查样本或击败火箭队巡逻队即可获得遗物护符。</p>`}<h3>采购补给</h3><div class="x-shop-list">${Object.keys(C.ITEMS).map(id => btn(`${icon(id)} ${item(id).name} ¥${item(id).price}`, 'buy', `data-id="${id}"`)).join('')}</div>`;
      }
    } else if (m.type === 'item-target') {
      title = '对谁使用' + item(m.id).name + '？'; body = `<div class="x-roster">${state.expedition.party.map((mon, index) => monCard(mon, 'use-item', `data-index="${index}" data-id="${m.id}"`)).join('')}</div>`;
    } else if (m.type === 'battle-log') {
      title = '对战记录'; body = `<ol class="battle-log">${(playback || state.expedition.battle).log.slice(-50).map(event => `<li>${esc(typeof event === 'string' ? event : event.text)}</li>`).join('')}</ol>`;
    } else if (m.type === 'dex') {
      const total = Object.keys(D.species).length, caught = state.profile.caught.length, pct = Math.round(caught / total * 100);
      title = `精灵图鉴 ${caught}/${total}`;
      body = `<div class="x-dex-progress"><div><span>收集度 ${pct}%</span><small>已遇见 ${state.profile.seen.length} · 已带回 ${caught}</small></div><div class="x-progress"><i style="width:${pct}%"></i></div></div><input class="journal-input" id="dex-search" aria-label="搜索精灵" placeholder="名称或编号" value="${esc(dexQuery)}"><div class="x-filter-bar">${[['all', '全部'], ['caught', '已带回'], ['seen', '已遇见'], ['unknown', '未遇见']].map(([k, l]) => `<button class="x-filter-chip ${dexFilter === k ? 'is-active' : ''}" data-action="dex-filter" data-id="${k}">${l}</button>`).join('')}</div><div class="dex-grid">${dexEntries()}</div>`;
    } else if (m.type === 'missions') {
      const st = state.profile.stats || {}, qView = S.getQuestView(state.profile, field() ? state.expedition : null);
      title = '远征履历与里程碑';
      const storyList = S.CHAPTERS.map((ch, idx) => {
        const claimed = (state.profile.story?.claimed || []).includes(ch.id);
        const current = qView.chapter?.id === ch.id;
        const statusTxt = claimed ? '已完成' : current ? (qView.canClaim ? '可领奖' : '进行中') : '待解锁';
        return `<article class="x-story-item ${claimed ? 'is-done' : current ? 'is-current' : 'is-locked'}"><div><strong>${ch.chapterLabel} · ${ch.title}</strong><small>${ch.summary}</small></div><span>${statusTxt}</span></article>`;
      }).join('');
      body = `<h3>主线调查进度</h3><div class="x-story-list">${storyList}</div><h3>生涯战绩</h3><div class="x-career-grid"><span>出征次数<b>${st.deployments || 0}</b></span><span>成功撤离<b>${st.extractions || 0}</b></span><span>撤离失败<b>${st.failures || 0}</b></span><span>对战胜场<b>${st.battles || 0}</b></span><span>带回伙伴<b>${st.captures || 0}</b></span><span>累计收益<b>¥${st.lootValue || 0}</b></span></div><h3>里程碑勋章</h3><div class="x-ach-list">${achievementsHTML()}</div><h3>生存指南</h3><div class="x-mission-list"><article><strong>搜打撤要点</strong><p>林地深度越深，样本与秘宝价值越高；威胁 ≥70 会惊动强敌追击，注意适时在撤离信标按住 3 秒撤离。</p></article><article><strong>遗物护符</strong><p>调查样本与火箭队巡逻区有几率掉落战斗护符。出征前可佩戴 2 件提升战力，但撤离失败会遗失。</p></article></div>`;
    } else if (m.type === 'settings') {
      title = '设置与存档'; body = `<div class="settings-grid">${[['music', '背景音乐'], ['sound', '游戏音效'], ['reducedMotion', '减少动态效果']].map(([key, label]) => `<label><span>${label}</span><input type="checkbox" data-setting="${key}" ${state.settings[key] ? 'checked' : ''}></label>`).join('')}<label><span>战斗速度</span><select data-setting="speed" aria-label="战斗速度">${[1, 2, 3].map(n => `<option value="${n}" ${state.settings.speed === n ? 'selected' : ''}>${n}倍</option>`).join('')}</select></label></div><div class="screen-actions">${btn('全屏体验', 'fullscreen')}${btn('保存进度', 'save')}${btn('导出存档', 'export')}<label class="pixel-button file-button">导入存档<input id="import-save" type="file" accept=".json,application/json" hidden></label>${btn('恢复备份', 'restore')}</div><p class="x-note">存档属于当前浏览器和访问地址。换设备之前请导出备份。</p>${loadError ? `<p>${esc(loadError)}</p>` : ''}<p class="x-note">精灵与地形图片来源：PokeAPI / Pokémon Showdown / pret。角色与素材权利属于各自权利人。</p>`;
      if (field()) actions = btn('放弃本次探索', 'abort-confirm', '', 'is-danger');
    } else if (m.type === 'confirm') {
      title = m.title; body = `<p>${esc(m.text)}</p>`; actions = btn('取消', 'close', '', 'is-light') + btn('确认', m.action, '', 'is-primary');
    }
    const dockTypes = ['extract', 'confirm', 'point', 'item-target', 'capture', 'inspect-mon'];
    const tallTypes = ['dex', 'missions', 'starter'];
    const isDock = dockTypes.includes(m.type) || (m.type === 'building' && (m.id === 'clinic' || !state.profile.buildings[m.id]));
    const modeCls = isDock ? 'x-modal--dock' : tallTypes.includes(m.type) ? 'x-modal--tall' : 'x-modal--sheet';
    overlay.innerHTML = `<div class="modal-backdrop x-modal ${modeCls}"><section class="journal-modal x-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><span class="x-sheet-handle" aria-hidden="true"></span><header class="modal-heading"><h2 id="sheet-title">${esc(title)}</h2>${m.forced ? '' : '<button class="icon-button" data-action="close" aria-label="关闭面板">×</button>'}</header><div class="modal-body">${body}</div><footer class="modal-actions">${actions || (m.forced ? '' : btn('返回', 'close', '', 'is-primary'))}</footer></section></div>`;
  }
  function dexEntries() {
    return Object.values(D.species).filter(mon => {
      const caught = state.profile.caught.includes(mon.id), seen = state.profile.seen.includes(mon.id);
      if (dexFilter === 'caught' && !caught) return false;
      if (dexFilter === 'seen' && (!seen || caught)) return false;
      if (dexFilter === 'unknown' && seen) return false;
      return !dexQuery || mon.name.includes(dexQuery) || String(mon.id) === dexQuery;
    }).map(mon => `<article class="dex-entry ${state.profile.caught.includes(mon.id) ? 'is-caught' : state.profile.seen.includes(mon.id) ? 'is-seen' : 'is-unknown'}"><small>NO.${String(mon.id).padStart(3, '0')}</small>${img(mon.id)}<strong>${mon.name}</strong><span>${state.profile.caught.includes(mon.id) ? '已带回' : state.profile.seen.includes(mon.id) ? '已遇见' : '未遇见'}</span></article>`).join('');
  }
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
      if (action === 'next-dialogue') { advanceDialogue(); return; }
      if (action === 'skip-dialogue') { finishDialogue(); return; }
      if (action === 'toggle-quest') { questCollapsed = !questCollapsed; updateHUD(); return; }
      if (action === 'guide-quest') {
        const q = S.getQuestView(state.profile, field() ? state.expedition : null);
        if (q.canClaim && q.chapter) { dispatch('claim-quest', { id: q.chapter.id }); return; }
        const g = q.guide;
        if (!g) return;
        const target = pointList().find(p => p.id === g.pointId);
        if (target && (!field() || target.discovered || (target.type === 'exit' && !target.locked))) {
          world?.goToPoint?.(target.id);
          toast('正在前往：' + (target.label || g.label));
        } else if (field()) {
          show('exit-guide');
          toast(g.label + '（已打开林地地图查看位置）');
        }
        return;
      }
      if (action === 'claim-quest') {
        const res = S.claimChapter(state.profile, data.id);
        toast('完成【' + res.chapter.title + '】，获得：' + res.rewardSummary);
        A.play('reward'); save(); updateHUD();
        world?.refresh?.(field() ? { position: state.expedition.position, points: viewPoints(), explored: state.expedition.explored, threat: state.expedition.threat, party: activeParty() } : { position: campPosition(), points: viewPoints(), party: activeParty() });
        if (modal?.type === 'missions') renderModal();
        if (res.dialogue) playDialogue(res.dialogue.id, null, true);
        return;
      }
      if (action === 'starter') { E.chooseStarter(state.profile, Number(data.id)); B.ensureProfile(state.profile); S.ensureStory(state.profile); modal = null; save(); render(); playDialogue('intro-after-starter'); return; }
      if (action === 'step') { world?.step?.(Number(data.dx), Number(data.dy)); return; }
      if (action === 'interact-near') {
        const p = pointNear();
        if (p) { openPoint(p.id); return; }
        if (field() && rtSession) {
          const target = RT.findCatchTarget(rtSession, world?.getActor?.()?.actor);
          if (target) throwBestBall(target);
          else toast('附近没有可收服的野生精灵。');
        }
        return;
      }
      if (action === 'rt-burst') {
        if (!field() || !rtSession) return;
        const view = world?.getActor?.();
        if (!view?.actor) return;
        if (RT.triggerBurst(rtSession, view.actor, view.followers, state.expedition.party, state.expedition.relics || [])) {
          updateRtControls();
          toast('全队合击爆发！');
        }
        return;
      }
      if (action === 'safe-extract') {
        if (!field()) return;
        notify(E.safeReturnToBase(state.profile, state.expedition, true));
        rtSession = null; state.expedition = null; modal = null;
        A.play('victory'); save(); await transition(); render();
        return;
      }
      if (action === 'deploy-menu') { prepareDeploy(); return; }
      if (action === 'auto-party') { selected = mons().filter(mon => mon.hp > 0 && !B.isAssigned(state.profile, mon.uid)).slice(0, 3).map(mon => mon.uid); renderModal(); return; }
      if (action === 'select-mon') { if (selected.includes(data.uid)) selected = selected.filter(id => id !== data.uid); else if (selected.length < 3) selected.push(data.uid); else throw new Error('最多选择3只伙伴。'); renderModal(); return; }
      if (action === 'select-relic') { if (selectedRelics.includes(data.id)) selectedRelics = selectedRelics.filter(id => id !== data.id); else if (selectedRelics.length < 2) selectedRelics.push(data.id); else throw new Error('每次最多佩戴2件护符。'); renderModal(); return; }
      if (action === 'carry') { const id = data.id, value = (carried[id] || 0) + Number(data.delta); if (value < 0 || value > (state.profile.bag[id] || 0)) return; if (Number(data.delta) > 0 && Object.values(carried).reduce((a, b) => a + b, 0) >= (E.capacity(state.profile))) throw new Error('随身补给已满。'); carried[id] = value; renderModal(); return; }
      if (action === 'deploy') { rtSession = null; questCollapsed = true; const ex = E.createExpedition(state.profile, { seed: 'FIELD-' + Date.now().toString(36), partyUids: selected, bag: carried, relics: selectedRelics }); state.expedition = ex; modal = null; save(); await transition(); render(); if (!S.hasSeenEvent(state.profile, 'field-first-enter')) playDialogue('field-first-enter'); return; }
      if (action === 'goto-point') { close(); world?.goToPoint?.(data.id); return; }
      if (action === 'dex-filter') { dexFilter = data.id; renderModal(); return; }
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
        render();
        if (state.expedition?.phase === 'field' && (state.expedition.lootUnits || 0) > 0 && !S.hasSeenEvent(state.profile, 'field-first-loot')) playDialogue('field-first-loot');
        return;
      }
      if (action === 'keep-capture' || action === 'release-capture') { notify(E.resolveCapture(state.profile, state.expedition, { choice: action === 'keep-capture' ? 'keep' : 'release' })); modal = null; save(); render(); return; }
      if (action === 'return-base') { notify(E.returnToBase(state.profile, state.expedition)); rtSession = null; state.expedition = null; modal = null; save(); await transition(); render(); return; }
      if (action === 'quick-redeploy') {
        E.returnToBase(state.profile, state.expedition); rtSession = null; state.expedition = null; modal = null;
        try { const healed = B.heal(state.profile); if (healed.cost) toast('已支付 ¥' + healed.cost + ' 为伙伴恢复状态。'); A.play('heal'); } catch (_) {}
        save(); await transition(); render(); prepareDeploy(); return;
      }
      if (action === 'building-info') { show('building', { id: data.id }); return; }
      if (action === 'build') { B.build(state.profile, data.id); toast('设施建造完成。'); A.play('reward'); }
      else if (action === 'upgrade') { B.upgrade(state.profile, data.id); toast('设施升级完成。'); A.play('reward'); }
      else if (action === 'harvest') { const result = B.collect(state.profile, 'garden'); toast('收获树果 ×' + result.amount); A.play('reward'); }
      else if (action === 'worker') { B.assignWorker(state.profile, 'garden', data.uid); toast('伙伴开始照看树果园。'); }
      else if (action === 'unassign') { B.assignWorker(state.profile, 'garden', null); toast('伙伴回到了队伍。'); }
      else if (action === 'craft') { B.craft(state.profile, data.id); toast('制作已经开始。'); }
      else if (action === 'train') { B.train(state.profile, data.uid); toast('训练已经开始。'); }
      else if (action === 'collect-job') { const result = B.collectJob(state.profile, data.id); toast(result.type === 'train' ? '训练完成，伙伴成长了！' : '制作完成，道具已经存入仓库。'); A.play('reward'); }
      else if (action === 'heal-base') { const result = B.heal(state.profile); toast('伙伴们恢复了状态，花费 ¥' + result.cost); A.play('heal'); modal = null; }
      else if (action === 'buy') { notify(E.buyItem(state.profile, data.id, 1)); A.play('confirm'); }
      else if (['party', 'bag', 'balls', 'dex', 'buildings', 'missions', 'settings', 'exit-guide', 'battle-log'].includes(action)) { if (action === 'exit-guide' && !field()) return; show(action); return; }
      else if (action === 'save') { save(true); return; }
      else if (action === 'export') { const url = URL.createObjectURL(new Blob([encode()], { type: 'application/json' })), link = document.createElement('a'); link.href = url; link.download = 'pokemon-field-' + new Date().toISOString().slice(0, 10) + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
      else if (action === 'restore') { const value = localStorage.getItem(BACKUP); if (!value) throw new Error('没有可恢复的备份。'); show('confirm', { title: '恢复上一份存档？', text: '这会替换当前进度。', action: 'import-confirm', imported: decode(value) }); return; }
      else if (action === 'import-confirm') { state = modal.imported; modal = null; save(); A.configure(state.settings); render(); return; }
      else if (action === 'abort-confirm') { show('confirm', { title: '安全返回常青营地？', text: '小队将立刻安全撤回营地休整，本次收服的精灵、拾取的金币与材料会全部保留。', action: 'abort' }); return; }
      else if (action === 'abort') { notify(E.safeReturnToBase(state.profile, state.expedition, false)); rtSession = null; state.expedition = null; modal = null; save(); render(); return; }
      else if (action === 'fullscreen') { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); else toast('可在浏览器菜单中选择“添加到主屏幕”获得全屏体验。'); return; }
      save(); updateHUD(); world?.refresh?.(field() ? { position: state.expedition.position, points: viewPoints(), explored: state.expedition.explored, threat: state.expedition.threat, party: activeParty() } : { position: campPosition(), points: viewPoints(), party: activeParty() }); renderModal();
    } catch (error) { busy = false; toast(error.message || '操作未完成。', true); console.error(error); if (modal) renderModal(); }
  }
  document.addEventListener('click', event => { if (event.target.closest('#x-joy-zone')) return; if (event.target.classList.contains('x-modal') && !modal?.forced) { close(); return; } const target = event.target.closest('[data-action]'); if (target && !target.disabled) dispatch(target.dataset.action, target.dataset); });
  document.addEventListener('pointerdown', directionDown);
  document.addEventListener('pointermove', directionMove);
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
    if (dialogueState) {
      if (event.key === 'Escape') { event.preventDefault(); finishDialogue(); }
      else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); advanceDialogue(); }
      return;
    }
    if (event.key === 'Tab' && modal) { const list = [...overlay.querySelectorAll('button:not(:disabled),input:not([hidden]),select,a[href]')], first = list[0], last = list[list.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } return; }
    if (/INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.target.id === 'extract-hold' && ['Enter', ' '].includes(event.key)) { if (!event.repeat && !holding) beginHold(event); return; }
    if (event.key === 'Escape') { close(); return; }
    if (modal || busy) return;
    if (directionMap[event.key]) { event.preventDefault(); if (!directionKeys.includes(event.key)) directionKeys.push(event.key); applyKeyboardAnalog(); }
    if (event.key === 'Enter' || event.key === 'e') { const point = pointNear(); if (point) openPoint(point.id); }
    if (/^[1-4]$/.test(event.key) && state.expedition?.phase === 'battle') fight({ type: 'move', index: Number(event.key) - 1 });
  });
  document.addEventListener('keyup', event => {
    if (['Enter', ' '].includes(event.key) && holding) cancelHold();
    if (!directionMap[event.key]) return;
    directionKeys = directionKeys.filter(key => key !== event.key);
    if (directionKeys.length) applyKeyboardAnalog(); else stopWalkingInput();
  });
  window.addEventListener('pagehide', () => { stopWalkingInput(); cancelHold(); save(); });
  setInterval(() => {
    if (document.hidden) return;
    if (modal?.type === 'building' && !busy) { const focused = document.activeElement?.getAttribute('data-id'); renderModal(); if (focused) overlay.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus(); }
    if (!field() && world && state.profile.starterChosen) { const points = viewPoints(), stamp = points.map(p => p.id + p.level + p.ready + (p.guided ? 1 : 0)).join(); if (stamp !== lastPointStamp) { lastPointStamp = stamp; world.refresh?.({ position: campPosition(), points, party: activeParty() }); } }
    if (holding) { const text = overlay.querySelector('.hold-text'); if (text) text.textContent = '正在撤离 ' + Math.max(0, 3 - Math.floor((performance.now() - holding.started) / 1000)); }
  }, 1000);
  window.ExpeditionGame = { get state() { return state; }, get busy() { return busy; }, dispatch, render, get world() { return world; } };
  load(); render();
}());
