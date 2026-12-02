/* Map-driven Emerald scene with HD-2D light. Movement, encounters and rewards belong to the controller. */
(function () {
  'use strict';
  var script = document.currentScript && document.currentScript.src || new URL('rogue/world-hd.js', document.baseURI).href;
  var base = new URL('.', script), cache = {}, live = null, TILE = 16, PAD = 192;
  function url(path) { return new URL(path, base).href; }
  function image(path) { if (!cache[path]) { var img = new Image(); img.decoding = 'async'; img.src = url(path); cache[path] = img; } return cache[path]; }
  function loaded(img) { return img && img.complete && img.naturalWidth > 0; }
  function el(tag, cls, parent) { var node = document.createElement(tag); node.className = cls; if (parent) parent.appendChild(node); return node; }
  function hash(text) { var n = 2166136261; for (var i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619); return n >>> 0; }
  function copy(p) { return { x: p.x, y: p.y }; }
  function pixel(p) { return { x: (p.x + .5) * TILE, y: (p.y + 1) * TILE }; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function canvas(w, h) { var node = document.createElement('canvas'); node.width = Math.max(1, Math.round(w)); node.height = Math.max(1, Math.round(h)); return node; }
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
    var explored = mode === 'field' && Array.isArray(opts.explored) ? new Set(opts.explored) : null;
    var threat = Number(opts.threat) || 0;
    var distance = 0, gait = 0, trail = [{ x: actor.x, y: actor.y + 72, d: -72 }, { x: actor.x, y: actor.y, d: 0 }], held = null, lastHorizontal = -1;
    var analog = null, analogMoving = false, analogClock = 0, realtime = opts.realtime || null, rtClock = start;
    var scale = 3, ratio = 1, unit = 3, width = 1, height = 1, camera = { x: 0, y: 0, vx: 0, vy: 0, ready: false }, view = { x: 0, y: 0 }, drawTime = start;
    var bindings = [], watched = new Set(), stamp = '', groundStamp = '', tap = null, forest = [], canopy = [], leaves = [], silhouettes = new Map();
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
    var terrain = canvas(W + PAD * 2, H + PAD * 2), g = terrain.getContext('2d'), bg = ground.getContext('2d'), c = actors.getContext('2d');
    // Soft light is rasterized once at map resolution. Sprites and map edges keep nearest-neighbour pixels.
    var shade = canvas(96, 48), sc = shade.getContext('2d'), falloff = sc.createRadialGradient(48, 24, 2, 48, 24, 46);
    falloff.addColorStop(0, '#173f3cd9'); falloff.addColorStop(.4, '#173f3c75'); falloff.addColorStop(1, '#173f3c00');
    sc.scale(1, .5); sc.fillStyle = falloff; sc.fillRect(0, 0, 96, 96);
    var canopyShade = canvas(256, 160), cc = canopyShade.getContext('2d'), cloud = cc.createRadialGradient(128, 128, 8, 128, 128, 128);
    cloud.addColorStop(0, 'rgba(58,92,112,.4)'); cloud.addColorStop(.55, 'rgba(58,92,112,.22)'); cloud.addColorStop(1, 'rgba(58,92,112,0)');
    cc.scale(1, .625); cc.fillStyle = cloud; cc.fillRect(0, 0, 256, 256);
    for (var ci = 0; ci < 3; ci++) canopy.push({ x: noise(ci, 401) * (W + 400) - 200, y: noise(ci, 402) * (H + 300) - 150, w: 280 + noise(ci, 403) * 160 });
    for (var li = 0; li < 6; li++) leaves.push({ born: -1, x: 0, y: 0, speed: 7 + noise(li, 63) * 6 });
    var foregroundTrees = [];
    function makeLighting() {
      // A one-pixel soften without ctx.filter keeps the near canopy out of focus on every engine.
      foregroundTrees = trees.map(function (img) {
        var layer = canvas(80, 112), ctx = layer.getContext('2d'), sharp = canvas(64, 96), ink = sharp.getContext('2d');
        if (loaded(img)) {
          ink.imageSmoothingEnabled = false; ink.drawImage(img, 0, 0, 64, (img.naturalHeight || 32) * 2);
          [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].forEach(function (o) { ctx.globalAlpha = o[0] || o[1] ? .22 : .7; ctx.drawImage(sharp, 8 + o[0], 12 + o[1]); });
        }
        return layer;
      });
    }
    function cell(x, y) { return x >= 0 && x < map.w && y >= 0 && y < map.h ? (map.tiles[y] || '')[x] : '#'; }
    function walkable(x, y) { return cell(x, y) === '.' || cell(x, y) === ','; }
    function noise(x, y) { return hash(String(opts.seed || 'camp') + ':' + x + ':' + y) / 4294967296; }
    function tile(ctx, id, x, y, w, h) { if (loaded(atlas)) ctx.drawImage(atlas, id % 16 * 16, Math.floor(id / 16) * 16, 16, 16, Math.round(x), Math.round(y), w || 16, h || 16); }
    function shadow(ctx, x, y, radius) { ctx.save(); ctx.globalAlpha = .65; ctx.drawImage(shade, x - radius, y - radius * .24, radius * 2, radius * .7); ctx.restore(); }
    function silhouette(img) {
      var layer = silhouettes.get(img);
      if (!layer) {
        var ink = canvas(img.naturalWidth, img.naturalHeight).getContext('2d');
        ink.drawImage(img, 0, 0); ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#143d2c'; ink.fillRect(0, 0, img.naturalWidth, img.naturalHeight);
        layer = canvas(img.naturalWidth + 4, img.naturalHeight + 4); var soft = layer.getContext('2d');
        [[2, 2], [0, 2], [4, 2], [2, 0], [2, 4], [1, 1], [3, 1], [1, 3], [3, 3]].forEach(function (o) { soft.globalAlpha = o[0] === 2 && o[1] === 2 ? .34 : .2; soft.drawImage(ink.canvas, o[0], o[1]); });
        silhouettes.set(img, layer);
      }
      return layer;
    }
    // Shadows fall to the lower right from a sun above the left shoulder, squashed onto the ground.
    function castShadow(ctx, img, x, y, w, h) {
      if (!loaded(img)) return;
      var layer = silhouette(img), k = w / img.naturalWidth;
      ctx.save(); ctx.translate(x - w / 2, y); ctx.transform(1, 0, -.58, -.24, 0, 0); ctx.globalAlpha = .9;
      ctx.drawImage(layer, -2 * k, -h - 2 * h / img.naturalHeight, layer.width * k, layer.height * h / img.naturalHeight); ctx.restore();
    }
    function sprite(ctx, img, x, y, w, h) { if (loaded(img)) ctx.drawImage(img, Math.round(x * unit) / unit, Math.round(y * unit) / unit, w, h); }
    // Water cells become rounded ponds with a bank shadow, a dark rim and a cooler far edge.
    function pond(bx, by, bw, bh) {
      var rx = bx + 2, ry = by + 2, rw = bw - 4, rh = bh - 4, r = Math.max(2, Math.min(4, Math.min(rw, rh) / 2 - 1));
      function inside(X, Y) {
        if (X < rx || Y < ry || X >= rx + rw || Y >= ry + rh || cell(Math.floor(X / TILE), Math.floor(Y / TILE)) !== '~') return false;
        var dx = Math.max(rx + r - X, X - (rx + rw - 1 - r), 0), dy = Math.max(ry + r - Y, Y - (ry + rh - 1 - r), 0);
        return dx * dx + dy * dy <= r * r - 1;
      }
      var depth = ['#4a73ac', '#4f80bd', '#5a94d2', '#68aae8'], X, Y, big = rw > 20 && rh > 20;
      for (Y = ry - 2; Y < ry + rh + 2; Y++) for (X = rx - 2; X < rx + rw + 2; X++) {
        if (inside(X, Y)) continue;
        if (inside(X + 1, Y) || inside(X - 1, Y) || inside(X, Y + 1) || inside(X, Y - 1)) { g.fillStyle = 'rgba(31,92,70,.55)'; g.fillRect(X, Y, 1, 1); }
        else if (inside(X + 2, Y) || inside(X - 2, Y) || inside(X, Y + 2) || inside(X, Y - 2)) { g.fillStyle = 'rgba(31,92,70,.22)'; g.fillRect(X, Y, 1, 1); }
      }
      for (Y = ry; Y < ry + rh; Y++) for (X = rx; X < rx + rw; X++) {
        if (!inside(X, Y)) continue;
        var rim = !(inside(X + 1, Y) && inside(X - 1, Y) && inside(X, Y + 1) && inside(X, Y - 1)), deep = Y - ry;
        // Wide water gets a shallow band along the near banks and scattered ripple dashes so it does not read as a flat fill.
        if (rim) g.fillStyle = '#3f6a9e';
        else if (deep < 4) g.fillStyle = depth[deep];
        else if (big && deep > 5 && (!inside(X + 2, Y) || !inside(X - 2, Y) || !inside(X, Y + 2))) g.fillStyle = '#8fd4f7';
        else if (big && deep % 5 === 3 && noise(X, Y) > .68) g.fillStyle = '#a9e2fb';
        else if (Y === ry + rh - 2 && X > rx + 1 && X < rx + rw - 2) g.fillStyle = '#a9dcf8';
        else g.fillStyle = '#73bdf6';
        g.fillRect(X, Y, 1, 1);
      }
      if (rh >= 10) { g.fillStyle = '#c9ebfb'; g.fillRect(rx + 3, ry + rh - 4, 2, 1); }
    }
    function rebuildGround() {
      if (!alive) return;
      g.setTransform(1, 0, 0, 1, PAD, PAD); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.fillStyle = '#73bc91'; g.fillRect(-PAD, -PAD, terrain.width, terrain.height);
      for (var y = -PAD / TILE; y < map.h + PAD / TILE; y++) for (var x = -PAD / TILE; x < map.w + PAD / TILE; x++) {
        var type = cell(x, y), n = noise(x, y), px = x * TILE, py = y * TILE;
        if (type === '~') { g.fillStyle = '#73bdf6'; g.fillRect(px, py, TILE, TILE); continue; }
        tile(g, type === ',' ? 281 : 1, px, py);
        if (type === '.' && n > .9 && !points.some(function (p) { return Math.abs(p.x - x) < 3 && Math.abs(p.y - y) < 3; })) tile(g, n > .97 ? 4 : 21, px, py);
        if (type === ',') { g.fillStyle = '#c0ad6e'; g.fillRect(px + 3 + Math.floor(n * 8), py + 5, 2, 1); }
      }
      var seen = new Set();
      for (var wy = 0; wy < map.h; wy++) for (var wx = 0; wx < map.w; wx++) {
        if (cell(wx, wy) !== '~' || seen.has(wy * map.w + wx)) continue;
        var box = { x0: wx, y0: wy, x1: wx, y1: wy }, todo = [[wx, wy]]; seen.add(wy * map.w + wx);
        while (todo.length) {
          var p = todo.pop(); box.x0 = Math.min(box.x0, p[0]); box.y0 = Math.min(box.y0, p[1]); box.x1 = Math.max(box.x1, p[0]); box.y1 = Math.max(box.y1, p[1]);
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = p[0] + d[0], ny = p[1] + d[1], k = ny * map.w + nx; if (cell(nx, ny) === '~' && !seen.has(k)) { seen.add(k); todo.push([nx, ny]); } });
        }
        pond(box.x0 * TILE, box.y0 * TILE, (box.x1 - box.x0 + 1) * TILE, (box.y1 - box.y0 + 1) * TILE);
      }
      for (var ry = 0; ry < map.h; ry++) for (var rx = 0; rx < map.w; rx++) {
        var kind = cell(rx, ry), qx = rx * TILE, qy = ry * TILE;
        if (kind === ',') {
          // Trodden dirt sits a little below the grass: the far lip is shaded, the near one catches light.
          if (cell(rx, ry - 1) !== ',' && cell(rx, ry - 1) !== '~') { var lip = g.createLinearGradient(0, qy, 0, qy + 4); lip.addColorStop(0, 'rgba(70,50,30,.3)'); lip.addColorStop(1, 'rgba(70,50,30,0)'); g.fillStyle = lip; g.fillRect(qx, qy, TILE, 4); }
          if (cell(rx - 1, ry) !== ',' && cell(rx - 1, ry) !== '~') { g.fillStyle = 'rgba(70,50,30,.16)'; g.fillRect(qx, qy, 1, TILE); }
          if (cell(rx, ry + 1) !== ',' && cell(rx, ry + 1) !== '~') { g.fillStyle = 'rgba(255,240,200,.24)'; g.fillRect(qx, qy + TILE - 1, TILE, 1); }
        }
        if (kind === '.' || kind === ',') {
          // Grass next to the tree wall darkens toward it so the forest sits on the ground instead of on top of it.
          var ink = '20,61,44';
          if (cell(rx, ry - 1) === '#') { var top = g.createLinearGradient(0, qy, 0, qy + 8); top.addColorStop(0, 'rgba(' + ink + ',.36)'); top.addColorStop(1, 'rgba(' + ink + ',0)'); g.fillStyle = top; g.fillRect(qx, qy, TILE, 8); }
          if (cell(rx, ry + 1) === '#') { var bottom = g.createLinearGradient(0, qy + TILE, 0, qy + TILE - 6); bottom.addColorStop(0, 'rgba(' + ink + ',.28)'); bottom.addColorStop(1, 'rgba(' + ink + ',0)'); g.fillStyle = bottom; g.fillRect(qx, qy + TILE - 6, TILE, 6); }
          if (cell(rx - 1, ry) === '#') { var left = g.createLinearGradient(qx, 0, qx + 6, 0); left.addColorStop(0, 'rgba(' + ink + ',.24)'); left.addColorStop(1, 'rgba(' + ink + ',0)'); g.fillStyle = left; g.fillRect(qx, qy, 6, TILE); }
          if (cell(rx + 1, ry) === '#') { var right = g.createLinearGradient(qx + TILE, 0, qx + TILE - 5, 0); right.addColorStop(0, 'rgba(' + ink + ',.2)'); right.addColorStop(1, 'rgba(' + ink + ',0)'); g.fillStyle = right; g.fillRect(qx + TILE - 5, qy, 5, TILE); }
        }
      }
      // Dense real tree canopies continue outside the authored collision boundary.
      forest = [];
      for (var ty = -PAD / TILE; ty < map.h + PAD / TILE; ty++) for (var tx = -PAD / TILE; tx < map.w + PAD / TILE; tx++) {
        if (cell(tx, ty) !== '#') continue;
        var isolated = cell(tx - 1, ty) !== '#' && cell(tx + 1, ty) !== '#';
        if (tx % 2 && !isolated && cell(tx + 1, ty) === '#') continue;
        var tree = trees[noise(tx, ty) > .64 ? 1 : 0], foot = { x: tx * 16 + 8, y: ty * 16 + 16 }, th = tree.naturalHeight || 32;
        castShadow(g, tree, foot.x, foot.y, 32, th); shadow(g, foot.x, foot.y, 13);
        if (tx >= -1 && tx <= map.w && ty >= -1 && ty <= map.h) forest.push({ img: tree, x: foot.x, y: foot.y, h: th });
        else sprite(g, tree, foot.x - 16, foot.y - th, 32, th);
      }
      if (mode === 'base') points.forEach(function (p) {
        if (p.type !== 'building') return;
        var q = pixel(p); castShadow(g, house, q.x, q.y, 48, p.level ? 64 : 20); g.fillStyle = '#4b795750'; g.fillRect(q.x - 28, q.y - 17, 56, 25);
        for (var ix = -1; ix <= 1; ix++) tile(g, 281, q.x + ix * 16 - 8, q.y - 12);
      });
      // Sun, cloud shade and grading are baked in world space, so light scrolls with the ground instead of with the screen.
      g.globalCompositeOperation = 'screen'; var sun = g.createRadialGradient(W * .2, H * .1, 30, W * .2, H * .1, Math.max(W, H) * .95);
      sun.addColorStop(0, 'rgba(255,236,170,.3)'); sun.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = sun; g.fillRect(-PAD, -PAD, terrain.width, terrain.height);
      g.globalCompositeOperation = 'multiply'; var cool = g.createLinearGradient(0, 0, W * .75, H);
      cool.addColorStop(0, 'rgba(255,255,255,0)'); cool.addColorStop(1, 'rgba(196,220,226,.38)'); g.fillStyle = cool; g.fillRect(-PAD, -PAD, terrain.width, terrain.height);
      canopy.forEach(function (p) { var s = g.createRadialGradient(p.x, p.y, p.w * .12, p.x, p.y, p.w * .62); s.addColorStop(0, 'rgba(132,164,178,.2)'); s.addColorStop(1, 'rgba(132,164,178,0)'); g.fillStyle = s; g.fillRect(p.x - p.w, p.y - p.w, p.w * 2, p.w * 2); });
      g.globalCompositeOperation = 'source-over';
      var graded = canvas(terrain.width, terrain.height), gc = graded.getContext('2d');
      gc.filter = 'saturate(1.02) contrast(1.03)'; gc.drawImage(terrain, 0, 0); gc.filter = 'none';
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(graded, 0, 0);
      ready = loaded(atlas) && loaded(trainer) && (mode !== 'base' || loaded(house));
      root.classList.toggle('ready', ready); root.dataset.ready = String(ready);
    }
    function watch(img) {
      if (watched.has(img)) return; watched.add(img);
      if (!img.complete) { img.addEventListener('load', assetsChanged); img.addEventListener('error', assetsChanged); }
    }
    function assetsChanged() { if (alive) { makeLighting(); rebuildGround(); draw(performance.now()); } }
    function updateParty(next) {
      party = (next || []).slice(0, 3); followers = party.map(function (mon, i) {
        var old = followers[i], id = Number(mon.id || mon.speciesId || mon.species) || 1, img = image('assets/pokemon/front/' + id + '.png'); watch(img);
        var behind = sampleTrail(gait - (i + 1) * 22);
        return { img: img, x: old ? old.x : behind.x, y: old ? old.y : behind.y };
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
    function stopPath() { queue = []; target = null; tap = null; held = null; analog = null; analogMoving = false; }
    function tileOf(px, py) { return { x: Math.floor(px / TILE), y: Math.floor((py - 8) / TILE) }; }
    function canStand(px, py) {
      var r = 4, cy = py - 8;
      return walkable(Math.floor((px - r) / TILE), Math.floor((cy - r) / TILE)) &&
        walkable(Math.floor((px + r) / TILE), Math.floor((cy - r) / TILE)) &&
        walkable(Math.floor((px - r) / TILE), Math.floor((cy + r) / TILE)) &&
        walkable(Math.floor((px + r) / TILE), Math.floor((cy + r) / TILE));
    }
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
    function advance(clock) {
      if (!alive || halted || motion) return;
      if (held) { if (held.retry && performance.now() < held.retry) return; held.retry = 0; perform(held.x, held.y, clock); return; }
      if (queue.length) { var next = queue.shift(); perform(next.x - position.x, next.y - position.y, clock); return; }
      tap = null; root.classList.remove('is-walking');
      if (target !== null) { var id = target; target = null; var p = points.find(function (n) { return n.id === id && visible(n); }); if (p && Math.abs(p.x - position.x) + Math.abs(p.y - position.y) <= (p.type === 'exit' ? 0 : 1) && alive && typeof opts.onInteract === 'function') opts.onInteract(id); }
    }
    function sampleTrail(d) {
      for (var i = trail.length - 1; i > 0; i--) {
        var a = trail[i - 1], b = trail[i];
        if (d >= a.d) { var t = clamp((d - a.d) / Math.max(.01, b.d - a.d), 0, 1); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
      }
      return trail[0];
    }
    function pose(now) {
      if (!motion) return;
      var t = clamp((now - motion.start) / motion.duration, 0, 1);
      actor.x = motion.from.x + (motion.to.x - motion.from.x) * t;
      actor.y = motion.from.y + (motion.to.y - motion.from.y) * t;
      gait = motion.distance + Math.hypot(motion.to.x - motion.from.x, motion.to.y - motion.from.y) * t;
      var last = trail[trail.length - 1];
      if (gait - last.d >= .5 || t === 1) trail.push({ x: actor.x, y: actor.y, d: gait });
      while (trail.length > 3 && trail[1].d < gait - 100) trail.shift();
      followers.forEach(function (f, i) { var p = sampleTrail(gait - (i + 1) * 22); f.x = p.x; f.y = p.y; });
    }
    function perform(dx, dy, clock) {
      if (!alive || halted || Math.abs(dx) + Math.abs(dy) !== 1) { stopPath(); return false; }
      var before = copy(position), result = typeof opts.onStep === 'function' ? opts.onStep(dx, dy) : null;
      if (!alive) return false;
      if (result && result.points) { points = result.points; syncPoints(); }
      if (result && Array.isArray(result.explored)) explored = new Set(result.explored);
      if (result && typeof result.threat === 'number') threat = result.threat;
      if (result && result.phase && result.phase !== 'base' && result.phase !== 'field') { halted = true; stopPath(); }
      if (!result || result.blocked || !result.position || result.position.x === before.x && result.position.y === before.y) {
        // A held direction keeps trying at a walking cadence, so the player moves on as soon as the way opens.
        queue = []; target = null; tap = null; if (held) held.retry = performance.now() + 150; root.classList.remove('is-walking'); return false;
      }
      position = copy(result.position); facing = dy > 0 ? 0 : dy < 0 ? 1 : 2; if (dx) lastHorizontal = dx;
      var now = performance.now(), duration = reduced ? 65 : 160;
      motion = { from: copy(actor), to: pixel(position), start: Math.max(now - duration, Number.isFinite(clock) ? clock : now), duration: duration, dx: dx, distance: distance };
      if (held) held.retry = 0;
      root.classList.add('is-walking'); clearTimeout(timer);
      timer = setTimeout(finishStep, Math.max(1, motion.start + duration - now)); return true;
    }
    function finishStep() {
      if (!alive || !motion) return; clearTimeout(timer); timer = 0;
      var boundary = motion.start + motion.duration; pose(boundary); distance = gait; motion = null;
      if (halted) root.classList.remove('is-walking'); else advance(boundary);
      if (alive) draw(performance.now());
    }
    function step(dx, dy) {
      if (!alive || halted || !Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx) + Math.abs(dy) !== 1) return false;
      stopPath(); if (motion) { queue = [{ x: position.x + dx, y: position.y + dy }]; return true; } return perform(dx, dy);
    }
    function setDirection(dx, dy) {
      if (!alive || halted || !Number.isInteger(dx) || !Number.isInteger(dy)) return false;
      analog = null; analogMoving = false;
      if (dx === 0 && dy === 0) { held = null; return true; }
      if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
      queue = []; target = null; tap = null; held = { x: dx, y: dy, retry: 0 }; advance(); return true;
    }
    function setAnalog(vx, vy) {
      if (!alive || halted) return false;
      var mag = Math.hypot(vx || 0, vy || 0);
      if (mag < .01) {
        analog = null; analogMoving = false;
        if (!motion) root.classList.remove('is-walking');
        return true;
      }
      if (mag > 1) { vx /= mag; vy /= mag; mag = 1; }
      queue = []; target = null; tap = null; held = null;
      if (motion) { pose(performance.now()); distance = gait; clearTimeout(timer); timer = 0; motion = null; }
      if (!analog) analogClock = performance.now();
      analog = { x: vx, y: vy, mag: mag };
      return true;
    }
    function stepAnalog(now) {
      if (!alive || halted || motion || !analog) return;
      var dt = clamp((now - analogClock) / 1000, 0, .05); analogClock = now;
      if (dt <= 0) return;
      var speed = reduced ? 160 : 88, stepX = analog.x * speed * dt, stepY = analog.y * speed * dt;
      if (Math.abs(analog.x) > Math.abs(analog.y)) { facing = 2; lastHorizontal = analog.x > 0 ? 1 : -1; }
      else { facing = analog.y > 0 ? 0 : 1; }
      var nx = actor.x, ny = actor.y;
      if (stepX && canStand(nx + stepX, ny)) nx += stepX;
      if (stepY && canStand(nx, ny + stepY)) ny += stepY;
      var moved = Math.hypot(nx - actor.x, ny - actor.y);
      if (moved <= .001) { analogMoving = false; root.classList.remove('is-walking'); return; }
      var nextTile = tileOf(nx, ny), guard = 0;
      while ((position.x !== nextTile.x || position.y !== nextTile.y) && guard++ < 4) {
        var sdx = nextTile.x > position.x ? 1 : nextTile.x < position.x ? -1 : 0;
        var sdy = nextTile.y > position.y ? 1 : nextTile.y < position.y ? -1 : 0;
        var dx = 0, dy = 0;
        if (sdx && walkable(position.x + sdx, position.y)) dx = sdx;
        else if (sdy && walkable(position.x, position.y + sdy)) dy = sdy;
        else break;
        var before = copy(position), result = typeof opts.onStep === 'function' ? opts.onStep(dx, dy) : null;
        if (!alive) return;
        if (result && result.points) { points = result.points; syncPoints(); }
        if (result && Array.isArray(result.explored)) explored = new Set(result.explored);
        if (result && typeof result.threat === 'number') threat = result.threat;
        if (!result || result.blocked || !result.position || (result.position.x === before.x && result.position.y === before.y)) {
          analogMoving = false; root.classList.remove('is-walking'); return;
        }
        position = copy(result.position);
        if (result.phase && result.phase !== 'base' && result.phase !== 'field') {
          actor.x = nx; actor.y = ny; halted = true; stopPath(); root.classList.remove('is-walking'); return;
        }
      }
      actor.x = nx; actor.y = ny; gait += moved; distance = gait;
      var last = trail[trail.length - 1];
      if (gait - last.d >= .5) trail.push({ x: actor.x, y: actor.y, d: gait });
      while (trail.length > 3 && trail[1].d < gait - 100) trail.shift();
      followers.forEach(function (f, i) { var p = sampleTrail(gait - (i + 1) * 22); f.x = p.x; f.y = p.y; });
      analogMoving = true; root.classList.add('is-walking');
    }
    function resize() {
      if (!alive) return; var rect = viewport.getBoundingClientRect();
      scale = Math.max(Math.ceil(rect.width / (W + PAD * 2)), rect.width < 1100 ? 2 : rect.width >= 1800 ? 4 : 3);
      // Soft light renders at device resolution while every map pixel stays a whole number of device pixels.
      ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2400000 / Math.max(1, rect.width * rect.height)));
      unit = Math.max(scale, Math.floor(scale * ratio + 1e-6)); ratio = unit / scale;
      ground.width = actors.width = Math.max(1, Math.round(rect.width * ratio)); ground.height = actors.height = Math.max(1, Math.round(rect.height * ratio));
      width = ground.width / unit; height = ground.height / unit;
      root.style.setProperty('--world-scale', scale); bg.imageSmoothingEnabled = c.imageSmoothingEnabled = false; camera.ready = false; draw(performance.now());
    }
    function center(now) {
      var tx = width >= W ? (W - width) / 2 : clamp(actor.x - width / 2, -12, W - width + 12);
      var ty = height >= H ? (H - height) / 2 : clamp(actor.y - height * .55, -20, H - height + 28);
      var dt = clamp((now - drawTime) / 1000, 0, .08), smooth = 1 - Math.exp(-dt * 13); drawTime = now;
      if (!camera.ready || reduced) { camera.x = tx; camera.y = ty; camera.ready = true; }
      else { camera.x += (tx - camera.x) * smooth; camera.y += (ty - camera.y) * smooth; }
      view.x = Math.round(camera.x * unit) / unit; view.y = Math.round(camera.y * unit) / unit;
      bindings.forEach(function (b) {
        var p = pixel(b.point), lift = b.point.type === 'building' && b.point.level && b.point.buildingId !== 'garden' && b.point.buildingId !== 'training' ? 60 : 25;
        var x = (p.x - view.x) * scale, y = (p.y - lift - view.y) * scale;
        b.node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
        b.node.hidden = x < -90 || x > width * scale + 90 || y < -80 || y > height * scale + 80;
        b.node.classList.toggle('is-near', Math.abs(b.point.x - position.x) + Math.abs(b.point.y - position.y) <= 2);
      });
    }
    function actorFrame(img, x, y, dir, walk, flip) {
      if (!loaded(img)) return; shadow(c, x, y, 6); c.save(); c.translate(Math.round(x * unit) / unit, Math.round(y * unit) / unit); if (flip) c.scale(-1, 1);
      var index = walk ? (dir === 0 ? 3 : dir === 1 ? 5 : 7) + walk % 2 : dir;
      c.drawImage(img, index * 16, 0, 16, 32, -8, -28, 16, 32); c.restore();
    }
    function building(p, time) {
      var q = pixel(p), x = q.x, y = q.y, id = p.buildingId;
      if (p.level && id !== 'garden' && id !== 'training') castShadow(c, house, x, y, 48, 64);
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
      if (!alive) return;
      var time = reduced ? 0 : Math.max(0, now - start) / 1000; pose(now); center(now);
      bg.setTransform(unit, 0, 0, unit, 0, 0); bg.imageSmoothingEnabled = c.imageSmoothingEnabled = false;
      bg.clearRect(0, 0, width, height); bg.drawImage(terrain, view.x + PAD, view.y + PAD, width, height, 0, 0, width, height);
      c.setTransform(unit, 0, 0, unit, 0, 0); c.clearRect(0, 0, width, height); c.translate(-view.x, -view.y);
      if (!reduced) {
        // Canopy shade lives above the ground, so it slides a little slower than the map and gives the scene depth.
        c.save(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true;
        canopy.forEach(function (p, i) { var w = p.w * 1.3; if (Math.abs(p.x - view.x * .12 + time * 2.4 - view.x - width / 2) < width / 2 + w) c.drawImage(canopyShade, p.x - view.x * .12 + time * 2.4 - w / 2, p.y - view.y * .12 + Math.sin(time * .07 + i) * 6 - w * .31, w, w * .625); });
        c.restore(); c.imageSmoothingEnabled = false;
      }
      for (var y = Math.max(0, Math.floor(view.y / 16)); y < Math.min(map.h, (view.y + height) / 16); y++) for (var x = Math.max(0, Math.floor(view.x / 16)); x < Math.min(map.w, (view.x + width) / 16); x++) if (cell(x, y) === '~') {
        c.fillStyle = reduced ? '#dcfff08a' : '#e8f9ffcc'; c.fillRect(x * 16 + 4 + (time * 3 + y) % 7, y * 16 + 7 + x % 4, 3, .8);
        if (!reduced && ((time * .8 + x * .37 + y * .61) % 1) < .45) { c.fillStyle = '#ffffffb0'; c.fillRect(x * 16 + 9 - (time * 2 + x) % 5, y * 16 + 9, 1.5, .8); }
      }
      if (tap) { c.strokeStyle = '#fcf0ae'; c.lineWidth = 1; c.beginPath(); c.ellipse(tap.x, tap.y - 3, 6 + Math.sin(time * 6) * .6, 3, 0, 0, Math.PI * 2); c.stroke(); }
      var things = points.filter(visible).map(function (p) { return { y: pixel(p).y, draw: function () { pointVisual(p, time); } }; });
      forest.forEach(function (tree) { if (tree.x > view.x - 40 && tree.x < view.x + width + 40) things.push({ y: tree.y, draw: function () { sprite(c, tree.img, tree.x - 16, tree.y - tree.h, 32, tree.h); } }); });
      var walking = !!(motion || analogMoving);
      followers.forEach(function (f, i) { things.push({ y: f.y, draw: function () { shadow(c, f.x, f.y, 5); sprite(c, f.img, f.x - 12, f.y - 21 + (reduced ? 0 : Math.sin((walking ? gait * .3 : time * 2) + i) * .4), 24, 24); } }); });
      npcRoutes.forEach(function (route, i) { var segment = Math.max(0, time * .55 + i), index = Math.floor(segment) % route.length, a = pixel(route[index]), b = pixel(route[(index + 1) % route.length]), t = segment % 1, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; things.push({ y: y, draw: function () { actorFrame(camper, x, y, b.y > a.y ? 0 : b.y < a.y ? 1 : 2, reduced ? 0 : 1 + Math.floor(time * 5) % 2, b.x > a.x); } }); });
      things.push({ y: actor.y, draw: function () { actorFrame(trainer, actor.x, actor.y, facing, walking ? 1 + Math.floor(gait / 12) % 2 : 0, facing === 2 && lastHorizontal > 0); } });
      things.sort(function (a, b) { return a.y - b.y; }).forEach(function (thing) { if (thing.y > view.y - 50 && thing.y < view.y + height + 75) thing.draw(); });
      if (mode === 'field' && realtime && typeof realtime.draw === 'function') {
        realtime.draw(c, time, function (id) { var im = image('assets/pokemon/front/' + id + '.png'); watch(im); return im; }, reduced);
      }
      if (!reduced) {
        // Drifting leaves and pollen keep the air moving.
        leaves.forEach(function (leaf, i) {
          var age = time - leaf.born;
          if (leaf.born < 0 || age > 13) { leaf.born = time; leaf.x = view.x + noise(i, 61) * width; leaf.y = view.y - 8 + noise(i, 62) * height * .7; }
          var lx = leaf.x + Math.sin(time * 1.4 + i * 2.1) * 7 + age * 2.4, ly = leaf.y + age * leaf.speed;
          if (ly > view.y + height + 8) { leaf.born = time; leaf.x = view.x + noise(i, 61) * width; leaf.y = view.y - 8; return; }
          c.save(); c.translate(lx, ly); c.rotate(Math.sin(time * 1.1 + i) * .9 + i); c.fillStyle = i % 3 ? '#b9dc6a' : '#e6e08a'; c.fillRect(-1.5, -.7, 3, 1.4); c.restore();
        });
      }
      for (var k = 0; k < 14; k++) { var mx = view.x + (noise(k, 99) * width + Math.sin(time * .25 + k) * 8 + width) % width, my = view.y + (noise(k, 88) * height + time * (k % 3 + 1)) % height; c.fillStyle = k % 3 ? '#fff1b875' : '#e6dc93ad'; c.fillRect(mx, my, k % 3 ? .7 : 2, .6); }
      if (!reduced && foregroundTrees.length) {
        // Where the forest continues below the view, its near canopy slips out of focus along the bottom edge.
        var below = view.y + height + 8, dense = 0;
        for (var fx = 0; fx < 6; fx++) if (cell(Math.floor((view.x + width * (fx + .5) / 6) / 16), Math.floor(below / 16)) === '#') dense++;
        if (dense >= 4) { c.save(); c.globalAlpha = .5; c.imageSmoothingEnabled = true; for (var ox = -40 - ((view.x * .3) % 80 + 80) % 80; ox < width + 40; ox += 80) c.drawImage(foregroundTrees[0], view.x + ox, view.y + height - 36, 80, 112); c.restore(); c.imageSmoothingEnabled = false; }
      }
      var haze = c.createLinearGradient(0, view.y, 0, view.y + height * .5); haze.addColorStop(0, '#c9e7de26'); haze.addColorStop(1, '#c9e7de00'); c.fillStyle = haze; c.fillRect(view.x, view.y, width, height * .5);
      if (mode === 'field' && explored) {
        var minY = Math.max(0, Math.floor(view.y / 16) - 1), maxY = Math.min(map.h - 1, Math.floor((view.y + height) / 16) + 1);
        var minX = Math.max(0, Math.floor(view.x / 16) - 1), maxX = Math.min(map.w - 1, Math.floor((view.x + width) / 16) + 1);
        c.save();
        for (var fy = minY; fy <= maxY; fy++) for (var fx = minX; fx <= maxX; fx++) {
          if (explored.has(fy * map.w + fx)) continue;
          var near = (fx > 0 && explored.has(fy * map.w + fx - 1)) || (fx + 1 < map.w && explored.has(fy * map.w + fx + 1)) || (fy > 0 && explored.has((fy - 1) * map.w + fx)) || (fy + 1 < map.h && explored.has((fy + 1) * map.w + fx));
          var cx = fx * 16 + 8, cy = fy * 16 + 8, mr = near ? 13 : 16;
          var mist = c.createRadialGradient(cx, cy, 2, cx, cy, mr);
          mist.addColorStop(0, near ? 'rgba(20, 48, 38, .28)' : 'rgba(16, 40, 32, .46)');
          mist.addColorStop(1, 'rgba(16, 40, 32, 0)');
          c.fillStyle = mist;
          c.beginPath(); c.arc(cx, cy, mr, 0, Math.PI * 2); c.fill();
        }
        c.restore();
      }
      if (mode === 'field') {
        var pulse = threat >= 70 ? (.34 + (reduced ? 0 : Math.sin(time * 3.5) * .08)) : threat >= 35 ? .28 : .25;
        var edgeColor = threat >= 70 ? 'rgba(154, 48, 36, ' + pulse.toFixed(2) + ')' : 'rgba(20, 46, 38, ' + pulse.toFixed(2) + ')';
        var fog = c.createRadialGradient(actor.x, actor.y - 15, 85, actor.x, actor.y - 15, Math.max(200, width * .7));
        fog.addColorStop(0, '#142e2600'); fog.addColorStop(1, edgeColor); c.fillStyle = fog; c.fillRect(view.x, view.y, width, height);
      }
    }
    // Motion renders on every animation frame, so 120 Hz screens get 120 Hz movement instead of a held 60 Hz pose.
    function tick(now) {
      if (!alive) return; frame = requestAnimationFrame(tick); if (document.hidden || now - lastFrame < (reduced && !motion && !analogMoving && !realtime ? 180 : 7)) return; lastFrame = now;
      if (motion) { if (now - motion.start >= motion.duration) finishStep(); }
      else {
        if (analog && !halted) stepAnalog(now);
        if (held && held.retry && now >= held.retry) { held.retry = 0; advance(now); }
      }
      if (mode === 'field' && realtime && !halted && typeof realtime.tick === 'function') {
        var rdt = clamp((now - rtClock) / 1000, 0, .05); rtClock = now;
        realtime.tick(rdt, actor, followers, walkable);
      } else rtClock = now;
      draw(now);
    }
    function groundTap(event) { if (!alive || event.target.closest('button')) return; var rect = viewport.getBoundingClientRect(); walkTo(Math.floor(((event.clientX - rect.left) / scale + view.x) / 16), Math.floor(((event.clientY - rect.top) / scale + view.y) / 16)); }
    viewport.addEventListener('click', groundTap);
    var observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(viewport); else window.addEventListener('resize', resize);
    var instance = {
      destroy: function () { if (!alive) return; alive = false; halted = true; stopPath(); motion = null; clearTimeout(timer); cancelAnimationFrame(frame); if (observer) observer.disconnect(); else window.removeEventListener('resize', resize); watched.forEach(function (img) { img.removeEventListener('load', assetsChanged); img.removeEventListener('error', assetsChanged); }); viewport.removeEventListener('click', groundTap); root.remove(); if (live === instance) live = null; },
      refresh: function (next) { if (!alive || !next) return; if (next.position && (next.position.x !== position.x || next.position.y !== position.y)) { stopPath(); clearTimeout(timer); motion = null; position = copy(next.position); actor = pixel(position); distance = gait = 0; trail = [{ x: actor.x, y: actor.y + 72, d: -72 }, { x: actor.x, y: actor.y, d: 0 }]; camera.ready = false; } if (next.points) { points = next.points; syncPoints(); } if (Array.isArray(next.explored)) explored = new Set(next.explored); if (typeof next.threat === 'number') threat = next.threat; if (next.party) updateParty(next.party); draw(performance.now()); },
      focus: function () { if (alive) { viewport.focus({ preventScroll: true }); camera.ready = false; draw(performance.now()); } },
      step: step, setDirection: setDirection, setAnalog: setAnalog, walkTo: walkTo, goToPoint: approach,
      setRealtime: function (rt) { realtime = rt || null; rtClock = performance.now(); },
      getActor: function () { return { actor: copy(actor), followers: followers.map(function (f) { return { x: f.x, y: f.y }; }) }; },
      get ready() { return alive && ready; },
      get motionState() { return { moving: !!(motion || analogMoving), position: copy(position), actor: copy(actor), distance: gait, facing: facing, camera: copy(view), queueLength: queue.length }; }
    };
    [atlas, house, plant, trainer, camper, rocket, bag, ball].concat(trees, Object.values(itemImages)).forEach(watch);
    makeLighting(); updateParty(opts.party); syncPoints(); resize(); rebuildGround(); draw(performance.now()); frame = requestAnimationFrame(tick); live = instance; return instance;
  }
  function destroy() { if (live) live.destroy(); }
  window.MistWorld = { mount: mount, destroy: destroy };
}());
