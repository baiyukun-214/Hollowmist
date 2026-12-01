/* Map-driven Emerald scene. Movement, encounters and rewards belong to the controller. */
(function () {
  'use strict';
  var script = document.currentScript && document.currentScript.src || new URL('rogue/world.js', document.baseURI).href;
  var base = new URL('.', script), cache = {}, live = null, TILE = 16, PAD = 192;
  function url(path) { return new URL(path, base).href; }
  function image(path) { if (!cache[path]) { var img = new Image(); img.decoding = 'async'; img.src = url(path); cache[path] = img; } return cache[path]; }
  function loaded(img) { return img && img.complete && img.naturalWidth > 0; }
  function el(tag, cls, parent) { var node = document.createElement(tag); node.className = cls; if (parent) parent.appendChild(node); return node; }
  function hash(text) { var n = 2166136261; for (var i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619); return n >>> 0; }
  function copy(p) { return { x: p.x, y: p.y }; }
  function pixel(p) { return { x: (p.x + .5) * TILE, y: (p.y + 1) * TILE }; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function mount(host, options) {
    destroy();
    if (!host) throw new Error('MistWorld.mount requires a host');
    var opts = options || {}, map = opts.map;
    if (!map || !map.w || !map.h || !Array.isArray(map.tiles)) throw new Error('MistWorld requires {w,h,tiles}');
    var W = map.w * TILE, H = map.h * TILE, mode = opts.mode === 'field' ? 'field' : 'base';
    var reduced = !!opts.reducedMotion || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var alive = true, ready = false, halted = false, frame = 0, timer = 0, lastFrame = 0, start = performance.now();
    var position = copy(opts.position || { x: 12, y: mode === 'field' ? 33 : 18 }), actor = pixel(position), facing = 0;
    var points = opts.points || [], party = [], followers = [], queue = [], target = null, motion = null;
    var history = [copy(actor)];
    var distance = 0, gait = 0, trail = [{ x: actor.x, y: actor.y, d: 0 }], held = null, lastHorizontal = -1;
    var scale = 3, width = 1, height = 1, camera = { x: 0, y: 0, vx: 0, vy: 0, ready: false }, view = { x: 0, y: 0 }, drawTime = start;
    var bindings = [], watched = new Set(), stamp = '', groundStamp = '', tap = null, forest = [], lightLayers = [];
    var root = el('div', 'x-scene x-scene--' + mode, host), viewport = el('div', 'x-map-viewport', root);
    root.setAttribute('aria-label', mode === 'field' ? '常青林地探索地图' : '常青营地');
    viewport.tabIndex = 0; viewport.setAttribute('aria-label', '点击地面移动，点击地点前往；方向键移动');
    var ground = el('canvas', 'x-map-ground', viewport), actors = el('canvas', 'x-map-actors', viewport), locations = el('div', 'x-map-locations', viewport);
    ground.setAttribute('aria-hidden', 'true'); actors.setAttribute('aria-hidden', 'true');
    var status = el('span', 'x-world-status', root); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    el('div', 'x-map-vignette', root);
    var atlas = image('assets/scenes/emerald-metatiles/atlas.png'), trees = [image('assets/scenes/emerald-metatiles/tree-a.png'), image('assets/scenes/emerald-metatiles/tree-b.png')];
    var house = image('assets/scenes/emerald-metatiles/house.png'), plant = image('assets/scenes/emerald-tree/sprite.png');
    var trainer = image('assets/trainers/overworld-leaf/sprite.png'), camper = image('assets/trainers/overworld-camper/sprite.png'), rocket = image('assets/trainers/overworld-rocket/sprite.png');
    var bag = image('assets/scenes/emerald-loot-bag/sprite.png'), ball = image('assets/scenes/emerald-loot-ball/sprite.png');
    var icons = { clinic: 'potion', storage: 'coin-case', workshop: 'magnet', garden: 'miracle-seed', training: 'focus-band', cache: 'coin-case', supply: 'potion', research: 'scope-lens', nest: 'ball', elite: 'focus-band', exit: 'escape' };
    var itemImages = {}; Object.keys(icons).forEach(function (key) { if (key !== 'exit') itemImages[key] = image('assets/objects/items/' + icons[key] + '.png'); });
    var terrain = document.createElement('canvas'); terrain.width = W + PAD * 2; terrain.height = H + PAD * 2;
    var g = terrain.getContext('2d'), bg = ground.getContext('2d'), c = actors.getContext('2d');
    // Soft light is rasterized once. Sprites and map edges retain nearest-neighbour pixels.
    var shade = document.createElement('canvas'); shade.width = 96; shade.height = 48;
    var sc = shade.getContext('2d'), falloff = sc.createRadialGradient(48, 24, 2, 48, 24, 46);
    falloff.addColorStop(0, '#173f3cd9'); falloff.addColorStop(.4, '#173f3c75'); falloff.addColorStop(1, '#173f3c00');
    sc.scale(1, .5); sc.fillStyle = falloff; sc.fillRect(0, 0, 96, 96);
    var foregroundTrees = [];
    function makeLighting() {
      foregroundTrees = trees.map(function (img) {
        var layer = document.createElement('canvas'); layer.width = 80; layer.height = 112;
        var ctx = layer.getContext('2d'); if (loaded(img)) { ctx.imageSmoothingEnabled = false; ctx.filter = 'blur(.65px)'; ctx.drawImage(img, 8, 12, 64, (img.naturalHeight || 32) * 2); ctx.filter = 'none'; }
        return layer;
      });
      lightLayers = [];
      for (var i = 0; i < 2; i++) {
        var layer = document.createElement('canvas'); layer.width = 320; layer.height = 320;
        var ctx = layer.getContext('2d'), light = ctx.createRadialGradient(160, 160, 0, 160, 160, 160);
        light.addColorStop(0, i ? '#fff2ba40' : '#ffeaa86b'); light.addColorStop(.45, i ? '#fff2ba20' : '#ffeaa82e'); light.addColorStop(1, '#fff2ba00');
        ctx.fillStyle = light; ctx.fillRect(0, 0, 320, 320); lightLayers.push(layer);
      }
    }
    function cell(x, y) { return x >= 0 && x < map.w && y >= 0 && y < map.h ? (map.tiles[y] || '')[x] : '#'; }
    function walkable(x, y) { return cell(x, y) === '.' || cell(x, y) === ','; }
    function noise(x, y) { return hash(String(opts.seed || 'camp') + ':' + x + ':' + y) / 4294967296; }
    function tile(ctx, id, x, y, w, h) { if (loaded(atlas)) ctx.drawImage(atlas, id % 16 * 16, Math.floor(id / 16) * 16, 16, 16, Math.round(x), Math.round(y), w || 16, h || 16); }
    function shadow(ctx, x, y, radius) {
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha *= .65;
      ctx.drawImage(shade, x - radius * 1.5 + 3, y - radius * .55 + 2, radius * 3, radius * 1.25);
      ctx.globalAlpha *= .8; ctx.fillStyle = '#123e36'; ctx.beginPath(); ctx.ellipse(x, y, radius * .65, radius * .18, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    function sprite(ctx, img, x, y, w, h) { if (loaded(img)) ctx.drawImage(img, x, y, w, h); }
    function castShadow(ctx, x, y, w, h) {
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.translate(x, y); ctx.rotate(.48); ctx.globalAlpha = .57;
      ctx.drawImage(shade, -w * .32, -h * .12, w, h); ctx.restore();
    }
    function rebuildGround() {
      if (!alive) return;
      g.setTransform(1, 0, 0, 1, PAD, PAD); g.imageSmoothingEnabled = false; g.fillStyle = '#73bc91'; g.fillRect(-PAD, -PAD, terrain.width, terrain.height);
      for (var y = -PAD / TILE; y < map.h + PAD / TILE; y++) for (var x = -PAD / TILE; x < map.w + PAD / TILE; x++) {
        var type = cell(x, y), n = noise(x, y), px = x * TILE, py = y * TILE;
        tile(g, type === '~' ? 177 : type === ',' ? 281 : 1, px, py);
        if (type === '.' && n > .88 && !points.some(function (p) { return Math.abs(p.x - x) < 3 && Math.abs(p.y - y) < 3; })) tile(g, n > .96 ? 4 : 21, px, py);
        if (type === ',') { g.fillStyle = '#c0ad6e'; g.fillRect(px + 3 + Math.floor(n * 8), py + 5, 2, 1); }
        if (type === '~') {
          g.fillStyle = '#c3c38d';
          if (cell(x - 1, y) !== '~') g.fillRect(px, py, 2, 16);
          if (cell(x + 1, y) !== '~') g.fillRect(px + 14, py, 2, 16);
          if (cell(x, y - 1) !== '~') g.fillRect(px, py, 16, 2);
          if (cell(x, y + 1) !== '~') g.fillRect(px, py + 14, 16, 2);
        }
      }
      // Dense real tree canopies continue outside the authored collision boundary.
      for (var ty = -PAD / TILE; ty < map.h + PAD / TILE; ty++) for (var tx = -PAD / TILE; tx < map.w + PAD / TILE; tx++) {
        if (cell(tx, ty) !== '#') continue;
        var isolated = cell(tx - 1, ty) !== '#' && cell(tx + 1, ty) !== '#';
        if (tx % 2 && !isolated && cell(tx + 1, ty) === '#') continue;
        var tree = trees[noise(tx, ty) > .64 ? 1 : 0];
        shadow(g, tx * 16 + 8, ty * 16 + 16, 13);
        sprite(g, tree, tx * 16 - 8, ty * 16 + 16 - (tree.naturalHeight || 32), 32, tree.naturalHeight || 32);
      }
      if (mode === 'base') points.forEach(function (p) {
        if (p.type !== 'building') return;
        var q = pixel(p); g.fillStyle = '#4b795750'; g.fillRect(q.x - 28, q.y - 17, 56, 25);
        for (var ix = -1; ix <= 1; ix++) tile(g, 281, q.x + ix * 16 - 8, q.y - 12);
      });
      ready = loaded(atlas) && loaded(trainer) && (mode !== 'base' || loaded(house));
      root.classList.toggle('ready', ready); root.dataset.ready = String(ready);
    }
    function watch(img) {
      if (watched.has(img)) return; watched.add(img);
      if (!img.complete) { img.addEventListener('load', assetsChanged); img.addEventListener('error', assetsChanged); }
    }
    function assetsChanged() { if (alive) { rebuildGround(); draw(performance.now()); } }
    function updateParty(next) {
      party = (next || []).slice(0, 3); followers = party.map(function (mon, i) {
        var old = followers[i], id = Number(mon.id || mon.speciesId || mon.species) || 1, img = image('assets/pokemon/front/' + id + '.png'); watch(img);
        return { img: img, x: old ? old.x : actor.x + (i % 2 ? -9 : 9), y: old ? old.y : actor.y + 10 + i * 9 };
      });
    }
    function visible(p) { return mode === 'base' || p.discovered === true; }
    function syncPoints() {
      var nextStamp = points.map(function (p) { return [p.id, p.type, p.x, p.y, p.label, p.description, p.discovered, p.searched, p.locked, p.level, p.ready, p.encounterDone].join(':'); }).join('|');
      if (stamp === nextStamp) return; stamp = nextStamp;
      locations.replaceChildren(); bindings = [];
      points.filter(visible).forEach(function (p) {
        var button = el('button', 'x-poi x-poi--' + p.type + (p.searched ? ' is-searched' : '') + (p.locked ? ' is-locked' : '') + (p.ready ? ' is-ready' : '') + (p.type === 'building' && !p.level ? ' is-unbuilt' : ''), locations);
        button.type = 'button'; button.dataset.pointId = p.id;
        button.setAttribute('aria-label', p.label + (p.searched ? '，已搜索' : p.locked ? '，尚未激活' : p.ready ? '，可领取' : '') + (p.description ? '。' + p.description : ''));
        var mark = el('span', 'x-poi-mark', button); mark.setAttribute('aria-hidden', 'true');
        if (p.type === 'exit') mark.textContent = '↗';
        else { var img = el('img', '', mark); img.alt = ''; img.draggable = false; img.src = p.searched ? bag.src : (itemImages[p.buildingId || p.type] || bag).src; }
        if (p.type === 'building') { var level = el('small', 'x-poi-level', button); level.textContent = p.level ? 'Lv.' + p.level : '+'; }
        if (p.ready) { var dot = el('i', 'x-poi-ready', button); dot.setAttribute('aria-hidden', 'true'); }
        var label = el('span', 'x-poi-label', button); label.textContent = p.label;
        button.addEventListener('click', function (event) { event.stopPropagation(); approach(p.id); });
        bindings.push({ point: p, node: button });
      });
      rebuildGround();
    }
    function pathTo(goals) {
      var startKey = position.y * map.w + position.x, previous = new Map([[startKey, -1]]), todo = [copy(position)], found = null;
      var destinations = new Set(goals.filter(function (p) { return walkable(p.x, p.y); }).map(function (p) { return p.y * map.w + p.x; }));
      for (var i = 0; i < todo.length; i++) {
        var p = todo[i], key = p.y * map.w + p.x;
        if (destinations.has(key)) { found = key; break; }
        [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(function (d) { var x = p.x + d[0], y = p.y + d[1], k = y * map.w + x; if (walkable(x, y) && !previous.has(k)) { previous.set(k, key); todo.push({ x: x, y: y }); } });
      }
      if (found === null) return null;
      var result = []; while (found !== startKey) { result.push({ x: found % map.w, y: Math.floor(found / map.w) }); found = previous.get(found); } return result.reverse();
    }
    function stopPath() { queue = []; target = null; tap = null; }
    function walkTo(x, y) {
      if (!alive || halted || !Number.isInteger(x) || !Number.isInteger(y)) return false;
      var point = points.find(function (p) { return p.x === x && p.y === y && visible(p); });
      if (point) return approach(point.id);
      stopPath(); var route = pathTo([{ x: x, y: y }]); if (!route) { status.textContent = '这里无法到达'; return false; }
      queue = route; tap = pixel({ x: x, y: y }); advance(); return true;
    }
    function approach(id) {
      if (!alive || halted) return false;
      stopPath(); var p = points.find(function (n) { return n.id === id && visible(n); }); if (!p) return false;
      var goals = p.type === 'exit' ? [p] : Math.abs(p.x - position.x) + Math.abs(p.y - position.y) <= 1 ? [position] : [[0, 1], [-1, 0], [1, 0], [0, -1]].map(function (d) { return { x: p.x + d[0], y: p.y + d[1] }; });
      var route = pathTo(goals); if (!route) { status.textContent = '暂时没有可通行的小径'; return false; }
      queue = route; target = id; status.textContent = '前往' + p.label; advance(); return true;
    }
    function advance() {
      if (!alive || halted || motion) return;
      if (queue.length) { var next = queue.shift(); perform(next.x - position.x, next.y - position.y); return; }
      tap = null;
      if (target !== null) { var id = target; target = null; var p = points.find(function (n) { return n.id === id && visible(n); }); if (p && Math.abs(p.x - position.x) + Math.abs(p.y - position.y) <= (p.type === 'exit' ? 0 : 1) && alive && typeof opts.onInteract === 'function') opts.onInteract(id); }
    }
    function perform(dx, dy) {
      if (!alive || halted || Math.abs(dx) + Math.abs(dy) !== 1) { stopPath(); return false; }
      var before = copy(position), result = typeof opts.onStep === 'function' ? opts.onStep(dx, dy) : null;
      if (!alive) return false; // The callback can synchronously destroy or replace this world.
      if (result && result.points) { points = result.points; syncPoints(); }
      if (result && result.phase && result.phase !== 'base' && result.phase !== 'field') { halted = true; stopPath(); }
      if (!result || result.blocked || !result.position || result.position.x === before.x && result.position.y === before.y) { stopPath(); return false; }
      position = copy(result.position); facing = dy > 0 ? 0 : dy < 0 ? 1 : 2;
      var destination = pixel(position); history.unshift(copy(actor)); history = history.slice(0, 12);
      motion = { from: copy(actor), to: destination, start: performance.now(), duration: reduced ? 45 : 110, dx: dx,
        followers: followers.map(function (f, i) { return { from: copy(f), to: history[Math.min(i + 1, history.length - 1)] }; }) };
      root.classList.add('is-walking'); clearTimeout(timer); timer = setTimeout(finishStep, motion.duration + 24); draw(performance.now()); return true;
    }
    function finishStep() {
      if (!alive || !motion) return; clearTimeout(timer); timer = 0;
      actor = copy(motion.to); followers.forEach(function (f, i) { if (motion.followers[i]) Object.assign(f, motion.followers[i].to); }); motion = null;
      root.classList.remove('is-walking'); draw(performance.now()); advance();
    }
    function step(dx, dy) {
      if (!alive || halted || !Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx) + Math.abs(dy) !== 1) return false;
      stopPath(); if (motion) { queue = [{ x: position.x + dx, y: position.y + dy }]; return true; } return perform(dx, dy);
    }
    function resize() {
      if (!alive) return; var rect = viewport.getBoundingClientRect();
      scale = Math.max(Math.ceil(rect.width / (W + PAD * 2)), mode === 'base' && rect.width < 800 ? 2 : rect.width >= 1800 ? 4 : 3); width = Math.max(1, Math.ceil(rect.width / scale)); height = Math.max(1, Math.ceil(rect.height / scale));
      ground.width = actors.width = width; ground.height = actors.height = height;
      root.style.setProperty('--world-scale', scale); bg.imageSmoothingEnabled = c.imageSmoothingEnabled = false; draw(performance.now());
    }
    function center() {
      camera.x = Math.round(width >= W ? (W - width) / 2 : clamp(actor.x - width / 2, -12, W - width + 12));
      camera.y = Math.round(height >= H ? (H - height) / 2 : clamp(actor.y - height * .55, -20, H - height + 28));
      bindings.forEach(function (b) {
        var p = pixel(b.point), lift = b.point.type === 'building' && b.point.level && b.point.buildingId !== 'garden' && b.point.buildingId !== 'training' ? 60 : 25;
        var x = (p.x - camera.x) * scale, y = (p.y - lift - camera.y) * scale;
        b.node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
        b.node.hidden = x < -90 || x > width * scale + 90 || y < -80 || y > height * scale + 80;
        b.node.classList.toggle('is-near', Math.abs(b.point.x - position.x) + Math.abs(b.point.y - position.y) <= 2);
      });
    }
    function actorFrame(img, x, y, dir, walk, flip) {
      if (!loaded(img)) return; shadow(c, x, y, 6); c.save(); c.translate(Math.round(x), Math.round(y)); if (flip) c.scale(-1, 1);
      var index = walk ? (dir === 0 ? 3 : dir === 1 ? 5 : 7) + walk % 2 : dir;
      c.drawImage(img, index * 16, 0, 16, 32, -8, -28, 16, 32); c.restore();
    }
    function building(p, time) {
      var q = pixel(p), x = q.x, y = q.y, id = p.buildingId;
      shadow(c, x, y, 24);
      if (!p.level) {
        c.strokeStyle = '#bca579'; c.lineWidth = 2; c.setLineDash([4, 3]); c.strokeRect(x - 23, y - 24, 46, 27); c.setLineDash([]);
        for (var k = -1; k <= 1; k += 2) { c.fillStyle = '#775b3d'; c.fillRect(x + k * 22 - 1, y - 28, 3, 31); c.fillStyle = '#dfc490'; c.fillRect(x + k * 22 - 2, y - 28, 5, 3); }
        sprite(c, bag, x - 8, y - 15, 16, 16); return;
      }
      if (id === 'garden') {
        c.fillStyle = '#805d3b'; c.fillRect(x - 27, y - 31, 54, 34);
        for (var row = 0; row < 2; row++) for (var col = 0; col < 4; col++) { c.fillStyle = '#ba8e58'; c.fillRect(x - 25 + col * 13, y - 27 + row * 16, 11, 12); if (loaded(plant)) c.drawImage(plant, 0, 0, 16, 16, x - 27 + col * 13, y - 34 + row * 16, 16, 16); if (p.ready) { c.fillStyle = '#ef746b'; c.fillRect(x - 20 + col * 13, y - 24 + row * 16, 2, 2); } }
      } else if (id === 'training') {
        c.strokeStyle = '#e6d398'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y - 9, 24, 12, 0, 0, Math.PI * 2); c.stroke();
        for (var n = -1; n <= 1; n += 2) { c.fillStyle = '#6d543a'; c.fillRect(x + n * 24 - 2, y - 30, 3, 28); c.fillStyle = '#e6ab66'; c.fillRect(x + n * 24 - 5, y - 25, 9, 12); }
        actorFrame(camper, x + Math.sin(time * .8) * 8, y - 8, 2, reduced ? 0 : 1 + Math.floor(time * 3) % 2, false);
      } else {
        sprite(c, house, x - 24, y - 61, 48, 64);
        c.fillStyle = id === 'clinic' ? '#f6e4c5' : id === 'workshop' ? '#334d53' : '#6b6751'; c.fillRect(x + 11, y - 24, 10, 10);
        sprite(c, itemImages[id], x + 9, y - 26, 14, 14);
        if (p.level > 1) { tile(c, 4, x - 31, y - 8, 12, 12); tile(c, 4, x + 21, y - 8, 12, 12); }
        if (id === 'workshop' && !reduced) { c.fillStyle = '#f0efcf38'; for (var s = 0; s < 3; s++) { var rise = (time * 7 + s * 8) % 23; c.fillRect(x + 13 + Math.sin(rise * .3) * 2, y - 59 - rise, 4 + rise * .12, 3); } }
      }
    }
    function pointVisual(p, time) {
      var q = pixel(p); if (p.type === 'building') { building(p, time); return; }
      if (p.type === 'exit') {
        shadow(c, q.x, q.y, 16); c.strokeStyle = p.locked ? '#b8b78a' : '#b6f4d4'; c.lineWidth = 1; c.beginPath(); c.ellipse(q.x, q.y - 2, 13, 6, 0, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#65775b'; c.fillRect(q.x - 2, q.y - 27, 4, 25); c.fillStyle = p.locked ? '#d4bb7a' : '#b7f5c7'; c.fillRect(q.x - 5, q.y - 31, 10, 7);
        if (!p.locked) { var beam = c.createLinearGradient(0, q.y - 105, 0, q.y); beam.addColorStop(0, '#b5ffe600'); beam.addColorStop(1, '#b5ffe645'); c.fillStyle = beam; c.fillRect(q.x - 7, q.y - 105, 14, 105); }
      } else if (p.type === 'elite' && !p.encounterDone) actorFrame(rocket, q.x, q.y, 0, 0, false);
      else if (p.type === 'nest') { for (var i = -1; i <= 1; i++) tile(c, 21, q.x + i * 12 - 8, q.y - 12); if (!p.searched) sprite(c, ball, q.x - 8, q.y - 18, 16, 16); }
      else { shadow(c, q.x, q.y, 8); c.save(); if (p.searched) c.globalAlpha = .55; sprite(c, p.type === 'cache' || p.searched ? bag : itemImages[p.type] || bag, q.x - 9, q.y - 18, 18, 18); c.restore(); }
    }
    var npcRoutes = [];
    if (mode === 'base') [[12, 10], [10, 15], [15, 20]].forEach(function (p) {
      var route = [{ x: p[0], y: p[1] }]; if (!walkable(p[0], p[1])) return;
      [[0, 1], [1, 0], [0, -1], [-1, 0]].some(function (d) { if (!walkable(p[0] + d[0] * 2, p[1] + d[1] * 2) || !walkable(p[0] + d[0], p[1] + d[1])) return false; route.push({ x: p[0] + d[0], y: p[1] + d[1] }, { x: p[0] + d[0] * 2, y: p[1] + d[1] * 2 }, { x: p[0] + d[0], y: p[1] + d[1] }); return true; }); npcRoutes.push(route);
    });
    function draw(now) {
      if (!alive) return; var time = reduced ? 0 : Math.max(0, now - start) / 1000, progress = motion ? clamp((now - motion.start) / motion.duration, 0, 1) : 1;
      if (motion) { actor.x = motion.from.x + (motion.to.x - motion.from.x) * progress; actor.y = motion.from.y + (motion.to.y - motion.from.y) * progress; followers.forEach(function (f, i) { var m = motion.followers[i]; if (m) { f.x = m.from.x + (m.to.x - m.from.x) * progress; f.y = m.from.y + (m.to.y - m.from.y) * progress; } }); }
      center(); bg.imageSmoothingEnabled = c.imageSmoothingEnabled = false; bg.clearRect(0, 0, width, height);
      bg.drawImage(terrain, camera.x + PAD, camera.y + PAD, width, height, 0, 0, width, height);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, width, height); c.translate(-camera.x, -camera.y);
      for (var y = Math.max(0, Math.floor(camera.y / 16)); y < Math.min(map.h, (camera.y + height) / 16); y++) for (var x = Math.max(0, Math.floor(camera.x / 16)); x < Math.min(map.w, (camera.x + width) / 16); x++) if (cell(x, y) === '~') { c.fillStyle = '#e0fff077'; c.fillRect(x * 16 + 3 + Math.floor((time * 2 + y) % 5), y * 16 + 5 + x % 4, 5, 1); }
      if (tap) { c.strokeStyle = '#fcf0ae'; c.lineWidth = 1; c.strokeRect(tap.x - 6, tap.y - 12, 12, 10); }
      var things = points.filter(visible).map(function (p) { return { y: pixel(p).y, draw: function () { pointVisual(p, time); } }; });
      followers.forEach(function (f, i) { things.push({ y: f.y, draw: function () { shadow(c, f.x, f.y, 6); sprite(c, f.img, f.x - 14, f.y - 24 + (reduced ? 0 : Math.sin(time * 3 + i) * .6), 28, 28); } }); });
      npcRoutes.forEach(function (route, i) { var segment = time * .65 + i, index = Math.floor(segment) % route.length, a = pixel(route[index]), b = pixel(route[(index + 1) % route.length]), t = segment % 1, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; things.push({ y: y, draw: function () { actorFrame(camper, x, y, b.y > a.y ? 0 : b.y < a.y ? 1 : 2, reduced ? 0 : 1 + Math.floor(time * 5) % 2, b.x > a.x); } }); });
      things.push({ y: actor.y, draw: function () { actorFrame(trainer, actor.x, actor.y, facing, motion ? 1 + Math.floor(progress * 3) % 2 : 0, motion ? motion.dx > 0 : facing === 2 && lastHorizontal > 0); } });
      things.sort(function (a, b) { return a.y - b.y; }).forEach(function (thing) { if (thing.y > camera.y - 50 && thing.y < camera.y + height + 75) thing.draw(); });
      if (motion && motion.dx) lastHorizontal = motion.dx;
      for (var k = 0; k < 28; k++) { var mx = camera.x + (noise(k, 99) * width + Math.sin(time * .25 + k) * 8 + width) % width, my = camera.y + (noise(k, 88) * height + time * (k % 3 + 1)) % height; c.fillStyle = k % 3 ? '#fff1b865' : '#e6dc9390'; c.fillRect(Math.round(mx), Math.round(my), k % 3 ? 1 : 3, 1); }
      c.fillStyle = '#f0ffe0'; c.globalAlpha = .035; for (var m = 0; m < 3; m++) { c.beginPath(); c.ellipse(camera.x + width * .5 + Math.sin(time * .08 + m) * width * .4, camera.y + height * (m + .5) / 3, width * .6, 8, -.12, 0, Math.PI * 2); c.fill(); } c.globalAlpha = 1;
      if (mode === 'field') { var fog = c.createRadialGradient(actor.x, actor.y - 15, 70, actor.x, actor.y - 15, Math.max(180, width * .7)); fog.addColorStop(0, '#142e2600'); fog.addColorStop(1, '#142e2659'); c.fillStyle = fog; c.fillRect(camera.x, camera.y, width, height); }
    }
    var lastHorizontal = -1;
    function tick(now) { if (!alive) return; frame = requestAnimationFrame(tick); if (document.hidden || now - lastFrame < (reduced && !motion ? 180 : 30)) return; lastFrame = now; draw(now); if (motion && now - motion.start >= motion.duration) finishStep(); }
    function groundTap(event) { if (!alive || event.target.closest('button')) return; var rect = viewport.getBoundingClientRect(); walkTo(Math.floor(((event.clientX - rect.left) / scale + camera.x) / 16), Math.floor(((event.clientY - rect.top) / scale + camera.y) / 16)); }
    viewport.addEventListener('click', groundTap);
    var observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(viewport); else window.addEventListener('resize', resize);
    var instance = {
      destroy: function () { if (!alive) return; alive = false; halted = true; stopPath(); motion = null; clearTimeout(timer); cancelAnimationFrame(frame); if (observer) observer.disconnect(); else window.removeEventListener('resize', resize); watched.forEach(function (img) { img.removeEventListener('load', assetsChanged); img.removeEventListener('error', assetsChanged); }); viewport.removeEventListener('click', groundTap); root.remove(); if (live === instance) live = null; },
      refresh: function (next) { if (!alive || !next) return; if (next.position && (next.position.x !== position.x || next.position.y !== position.y)) { stopPath(); clearTimeout(timer); motion = null; position = copy(next.position); actor = pixel(position); history = [copy(actor)]; } if (next.points) { points = next.points; syncPoints(); } if (next.party) updateParty(next.party); draw(performance.now()); },
      focus: function () { if (alive) { viewport.focus({ preventScroll: true }); draw(performance.now()); } },
      step: step, walkTo: walkTo, goToPoint: approach, get ready() { return alive && ready; }
    };
    [atlas, house, plant, trainer, camper, rocket, bag, ball].concat(trees, Object.values(itemImages)).forEach(watch);
    updateParty(opts.party); syncPoints(); resize(); rebuildGround(); draw(performance.now()); frame = requestAnimationFrame(tick); live = instance; return instance;
  }
  function destroy() { if (live) live.destroy(); }
  window.MistWorld = { mount: mount, destroy: destroy };
}());
