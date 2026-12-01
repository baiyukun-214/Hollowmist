/* Presentation only: event data is read, never changed. All randomness is local to this renderer. */
(function (root) {
  'use strict';
  const COLORS = {
    fire: ['#ff7544', '#ffe49a'], water: ['#4dbeec', '#d4ffff'], grass: ['#7ace5f', '#e2ffb6'],
    electric: ['#ffd458', '#ffffd8'], psychic: ['#ed83d7', '#ffe0ff'], ice: ['#8bdce9', '#efffff'],
    poison: ['#b873ce', '#e3b2f3'], ghost: ['#937cca', '#d8d4ff'], normal: ['#dbc7a3', '#fff3d4'],
    fighting: ['#e69068', '#fff0c0'], ground: ['#c9a06a', '#ffe0a2'], rock: ['#c4ad82', '#f5e5bc'],
    flying: ['#abcbe2', '#f2ffff'], bug: ['#aac95b', '#efffa4'], steel: ['#a3becb', '#efffff'],
    dragon: ['#9879ef', '#dbd2ff'], dark: ['#8b789f', '#dbc6eb'], fairy: ['#f7a2cc', '#fff0fc']
  };
  const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const BALL = ['  kkkkk  ', ' krrrrrk ', 'krrrrrrrk', 'krrrrrrrk', 'kkkwwwkkk', 'kwwkwkwwk', 'kwwwwwwwk', ' kwwwwwk ', '  kkkkk  '];
  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n)), mix = (a, b, t) => a + (b - a) * t;
  const raf = root.requestAnimationFrame ? f => root.requestAnimationFrame(f) : f => setTimeout(() => f(Date.now()), 33);
  const caf = root.cancelAnimationFrame ? id => root.cancelAnimationFrame(id) : id => clearTimeout(id);
  let current = null;
  function random(seed) {
    let n = 2166136261; for (const c of String(seed)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return () => { n += 0x6D2B79F5; let t = Math.imul(n ^ n >>> 15, 1 | n); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function pixel(s, x, y, color, size = 1) { s.ctx.fillStyle = color; s.ctx.fillRect(Math.round(x), Math.round(y), size, size); }
  function line(s, x, y, ex, ey, color, size = 1) {
    x = Math.round(x); y = Math.round(y); ex = Math.round(ex); ey = Math.round(ey);
    const dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1; let err = dx + dy;
    for (;;) { pixel(s, x, y, color, size); if (x === ex && y === ey) break; const e = err * 2; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; } }
  }
  function ring(s, x, y, rx, ry, color) {
    let px = x + rx, py = y;
    for (let i = 1; i <= 32; i++) { const a = i * Math.PI / 16, nx = x + Math.cos(a) * rx, ny = y + Math.sin(a) * ry; line(s, px, py, nx, ny, color); px = nx; py = ny; }
  }
  function mark(s, kind, x, y, color, light, size = 2, phase = 0) {
    if (kind === 'bubble') { ring(s, x, y, size + 1, size + 1, color); pixel(s, x - 1, y - size, light); }
    else if (kind === 'leaf') { const d = Math.sin(phase) < 0 ? -1 : 1; line(s, x - 3, y + d, x + 2, y - d, '#375e43', 2); line(s, x - 2, y + d, x + 2, y - d, color); pixel(s, x, y, light); }
    else if (kind === 'shard') { line(s, x - 2, y + 4, x + 2, y - 4, color, 2); line(s, x, y + 2, x + 2, y - 4, light); }
    else if (kind === 'wisp') { pixel(s, x - 3, y - 2, color, 5); pixel(s, x - 1, y - 1, light, 3); pixel(s, x - 5, y + 2, color, 2); }
    else if (kind === 'drop') { line(s, x - 2, y - 3, x, y, color, 2); pixel(s, x, y, light); }
    else if (kind === 'spark') { line(s, x - size, y, x + size, y, color); line(s, x, y - size, x, y + size, color); pixel(s, x, y, light); }
    else { pixel(s, x - 1, y - 1, color, size + 1); pixel(s, x, y, light); }
  }
  function particle(s, p) { if (s.particles.length < 284) s.particles.push(Object.assign({ age: 0, life: .4, vx: 0, vy: 0, g: 0, size: 1, kind: 'ember', color: '#fff1c7', light: '#ffffff', phase: 0 }, p)); }
  function burst(s, at, color, light, count, rng, kind = 'spark', delay = 0, rise = false) {
    if (s.reduced) return;
    for (let i = 0; i < count; i++) { const a = rng() * Math.PI * 2, v = 12 + rng() * 30; particle(s, { x: at.x, y: at.y + (rise ? 10 : 0), vx: Math.cos(a) * v, vy: rise ? -12 - rng() * 25 : Math.sin(a) * v, g: rise ? -5 : 22, color, light, kind, age: -delay - rng() * .08, life: .25 + rng() * .22, phase: rng() * 6 }); }
  }
  function point(s, side) {
    const el = s.stage.querySelector('.battle-sprite--' + side), image = el && (el.querySelector('.animated-pokemon') || el), r = image && image.getBoundingClientRect();
    return r && r.width ? { x: clamp((r.left + r.width / 2 - s.box.left) * s.w / s.box.width, 5, s.w - 5), y: clamp((r.top + r.height * .55 - s.box.top) * s.h / s.box.height, 8, s.h - 8), r: clamp(r.width * s.w / s.box.width * .35, 8, 22) } : { x: s.w * (side === 'enemy' ? .73 : .25), y: s.h * (side === 'enemy' ? .38 : .72), r: 13 };
  }
  function motion(s, side, frames, ms, hold = false, easing = 'ease-out') {
    const el = s.stage.querySelector('.battle-sprite--' + side); if (!el || !el.animate || (s.reduced && !hold)) return;
    for (const a of s.animations) if (a.effect && a.effect.target === el) {
      a.onfinish = a.oncancel = null; s.animations.delete(a); a.cancel();
    }
    const style = s.win.getComputedStyle(el), base = style.transform === 'none' ? '' : style.transform;
    const filter = style.filter === 'none' ? '' : style.filter;
    const keys = s.reduced ? [{ opacity: 1 }, { opacity: 0 }] : frames.map(f => Object.assign({}, f,
      f.transform === undefined ? {} : { transform: base + ' ' + f.transform },
      f.filter === undefined ? {} : { filter: filter + ' ' + f.filter }));
    try {
      const a = el.animate(keys, { duration: s.reduced ? 120 / s.speed : ms, easing, fill: hold ? 'forwards' : 'none' }); s.animations.add(a);
      a.onfinish = () => { if (!hold) { s.animations.delete(a); a.cancel(); } }; a.oncancel = () => s.animations.delete(a);
      if (s.doc.hidden) a.pause();
    } catch (_) { /* Canvas still supplies the complete visual cue. */ }
  }
  function resize(s) {
    if (current !== s) return;
    const r = s.canvas.getBoundingClientRect(), w = r.width || s.stage.clientWidth || 640, h = r.height || s.stage.clientHeight || 320;
    const oldW = s.w || (w < 500 ? 192 : 256), oldH = s.h || Math.round(oldW * h / w);
    s.w = w < 500 ? 192 : 256; s.h = Math.max(1, Math.round(s.w * h / w)); s.box = { left: r.left, top: r.top, width: w, height: h };
    const sx = s.w / oldW, sy = s.h / oldH, dpr = clamp(s.win.devicePixelRatio || 1, 1, 2);
    s.canvas.width = Math.round(s.w * dpr); s.canvas.height = Math.round(s.h * dpr); s.ctx.setTransform(s.canvas.width / s.w, 0, 0, s.canvas.height / s.h, 0, 0); s.ctx.imageSmoothingEnabled = false;
    for (const p of s.particles.concat(s.motes)) { p.x *= sx; p.y *= sy; p.vx *= sx; p.vy *= sy; p.g *= sy; }
    for (const j of s.jobs) for (const p of [j.from, j.to]) if (p) { p.x *= sx; p.y *= sy; }
    s.huds = Array.from(s.stage.querySelectorAll('.battle-hud'), el => { const b = el.getBoundingClientRect(); return [(b.left - r.left) * s.w / w - 1, (b.top - r.top) * s.h / h - 1, b.width * s.w / w + 2, b.height * s.h / h + 2]; });
    draw(s); wake(s);
  }
  function ambient(type, settings) {
    const s = current; if (!s) return api;
    Object.assign(s.settings, settings || {}); s.speed = clamp(Number(s.settings.speed) || 1, .5, 3);
    const reduced = !!s.settings.reducedMotion || !!(s.media && s.media.matches), biome = type || s.stage.dataset.biome || 'forest';
    if (s.reduced !== reduced || s.biome !== biome) {
      s.reduced = reduced; s.biome = biome; s.motes = [];
      if (reduced) {
        s.particles.length = 0; s.jobs.length = 0;
        for (const a of s.animations) { a.onfinish = a.oncancel = null; a.cancel(); } s.animations.clear();
      }
      else { const rng = random(biome); for (let i = 0; i < 12; i++) s.motes.push({ x: rng() * s.w, y: rng() * s.h, vx: biome === 'coast' ? 5 : 1 + rng() * 3, vy: biome === 'summit' ? 4 + rng() * 4 : 1 + rng() * 2, g: 0, phase: rng() * 7 }); }
    }
    draw(s); wake(s); return api;
  }
  function mount(stage, settings) {
    if (current && current.stage === stage && current.canvas.parentNode === stage) { ambient(stage.dataset.biome, settings); resize(current); return api; }
    destroy(); if (!stage || !stage.ownerDocument) return api;
    const doc = stage.ownerDocument, canvas = doc.createElement('canvas'); let ctx;
    try { ctx = canvas.getContext('2d', { alpha: true }); } catch (_) { return api; } if (!ctx) return api;
    canvas.className = 'mist-fx'; canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;z-index:6;'; stage.appendChild(canvas);
    const s = current = { stage, doc, win: doc.defaultView || root, canvas, ctx, settings: {}, particles: [], motes: [], jobs: [], animations: new Set(), huds: [], serial: 0, time: 0, last: null, raf: null };
    s.media = s.win.matchMedia ? s.win.matchMedia('(prefers-reduced-motion: reduce)') : null;
    s.onResize = () => resize(s); s.onMotion = () => { if (current === s) ambient(s.biome); };
    s.onVisibility = () => {
      if (current !== s) return; s.last = null;
      if (s.doc.hidden) {
        if (s.raf !== null) caf(s.raf); s.raf = null;
        for (const a of s.animations) if (a.playState === 'running' || a.pending) a.pause();
      } else {
        for (const a of s.animations) if (a.playState === 'paused') a.play(); draw(s); wake(s);
      }
    };
    doc.addEventListener('visibilitychange', s.onVisibility); s.win.addEventListener('resize', s.onResize);
    if (s.media && s.media.addEventListener) s.media.addEventListener('change', s.onMotion);
    if (s.win.ResizeObserver) { s.observer = new s.win.ResizeObserver(s.onResize); s.observer.observe(stage); }
    resize(s); ambient(stage.dataset.biome, settings); return api;
  }
  function destroy() {
    const s = current; current = null; if (!s) return;
    if (s.raf !== null) caf(s.raf); if (s.observer) s.observer.disconnect();
    s.doc.removeEventListener('visibilitychange', s.onVisibility); s.win.removeEventListener('resize', s.onResize);
    if (s.media && s.media.removeEventListener) s.media.removeEventListener('change', s.onMotion);
    for (const a of s.animations) { a.onfinish = a.oncancel = null; a.cancel(); } s.animations.clear();
    s.canvas.remove(); s.jobs.length = s.particles.length = s.motes.length = 0;
  }
  function wake(s) { if (current === s && !s.doc.hidden && s.raf === null && (s.motes.length || s.particles.length || s.jobs.length)) s.raf = raf(t => tick(s, t)); }
  function tick(s, now) {
    if (current !== s) return; s.raf = null; if (!s.stage.isConnected || s.canvas.parentNode !== s.stage) { destroy(); return; } if (s.doc.hidden) { s.last = null; return; }
    const dt = s.last === null ? 0 : clamp((now - s.last) / 1000, 0, .1); s.last = now; s.time += dt;
    for (const j of s.jobs) j.age += dt * s.speed; s.jobs = s.jobs.filter(j => j.age < j.life);
    for (const p of s.particles) { const old = p.age; p.age += dt * s.speed; const step = Math.max(0, p.age) - Math.max(0, old); p.x += p.vx * step; p.y += p.vy * step; p.vy += p.g * step; }
    s.particles = s.particles.filter(p => p.age < p.life);
    for (const p of s.motes) { p.x = (p.x + (p.vx + Math.sin(s.time + p.phase) * 2) * dt + s.w) % s.w; p.y = (p.y + p.vy * dt) % s.h; }
    draw(s); if (!s.jobs.length && !s.particles.length && !s.motes.length) s.last = null; wake(s);
  }
  function label(s, j) {
    const scale = j.critical ? 2 : 1, text = j.text, width = text.length * 4 * scale - scale;
    const x = clamp(j.to.x - width / 2, 2, s.w - width - 2), y = clamp(j.to.y - j.to.r - 6 - (s.reduced ? 0 : j.age * 12), 3, s.h - 12);
    const glyphs = text.split('').map(c => DIGITS[Number(c)] || ({ '+': '000010111010000', '-': '000000111000000', '!': '010010010000010' }[c] || '000000000000000'));
    for (const [dx, dy, color] of [[-1, 0, '#20362e'], [1, 0, '#20362e'], [0, -1, '#20362e'], [0, 1, '#20362e'], [0, 0, j.color]]) glyphs.forEach((g, n) => { for (let i = 0; i < 15; i++) if (g[i] === '1') pixel(s, x + n * 4 * scale + i % 3 * scale + dx, y + Math.floor(i / 3) * scale + dy, color, scale); });
  }
  function ball(s, x, y, id, angle = 0, open = 0) {
    const top = id === 'greatball' ? '#4d97d7' : id === 'ultraball' ? '#414857' : id === 'masterball' ? '#a15bc5' : '#ef6058', c = Math.cos(angle), sn = Math.sin(angle);
    BALL.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) { const k = row[xx]; if (k === ' ') continue; const px = xx - 4, py = yy - 4 - (yy < 4 ? open : 0); let color = k === 'k' ? '#263b43' : k === 'w' ? '#fff6dc' : top; if (k === 'r' && (id === 'ultraball' || id === 'greatball') && (xx === 2 || xx === 6)) color = id === 'ultraball' ? '#ffcf63' : '#ee7765'; pixel(s, x + px * c - py * sn, y + px * sn + py * c, color); } });
  }
  function drawJob(s, j) {
    const u = clamp(j.age / j.life), a = j.from || j.to, b = j.to, c = j.color, light = j.light || '#fff7db'; s.ctx.globalAlpha = clamp((1 - u) * 4);
    if (j.kind === 'label') { label(s, j); return; }
    if (j.kind === 'capture') {
      const t = s.reduced ? 1.35 : j.age, flight = clamp(t / .42), settle = clamp((t - .42) / .18), end = clamp((t - 1.28) / .36);
      const x = mix(a.x, b.x, flight), y = mix(a.y, b.y, flight) - Math.sin(flight * Math.PI) * 25 + 15 * settle;
      const shake = t > .6 && t < 1.26 ? Math.sin((t - .6) / .22 * Math.PI * 2) * Math.sin(((t - .6) % .22) / .22 * Math.PI) : 0;
      if (t >= .42) { s.ctx.globalAlpha *= .45; ring(s, b.x, b.y + 17, 9 + end * 13, 3 + end * 5, c); s.ctx.globalAlpha = clamp((1 - u) * 4); }
      if (end > 0) { ring(s, x, y, 5 + end * 15, 5 + end * 15, c); if (j.success) for (let i = 0; i < 3; i++) mark(s, 'spark', x + (i - 1) * 12, y - 12 - Math.sin(end * Math.PI) * 5, c, light, 2); }
      ball(s, x + shake * 2, y, j.ball, shake * .28, !j.success ? end * 7 : 0); return;
    }
    if (j.kind === 'shield') {
      const r = b.r * (.8 + Math.sin(u * Math.PI) * .15), points = [[0, -1], [.8, -.6], [.7, .5], [0, 1], [-.7, .5], [-.8, -.6], [0, -1]];
      for (let i = 1; i < points.length; i++) line(s, b.x + points[i - 1][0] * r, b.y + points[i - 1][1] * r, b.x + points[i][0] * r, b.y + points[i][1] * r, c, 2);
      line(s, b.x, b.y - r * .6, b.x, b.y + r * .5, light); line(s, b.x - r * .4, b.y - 2, b.x + r * .4, b.y - 2, light); return;
    }
    if (j.kind === 'aura' || j.kind === 'impact') {
      const r = s.reduced ? 9 : 3 + u * (j.kind === 'impact' ? 17 : 23); ring(s, b.x, b.y + (j.kind === 'aura' ? 11 : 0), r, r * (j.kind === 'aura' ? .3 : .7), c);
      if (j.kind === 'impact') { s.ctx.globalAlpha *= (1 - u) * .75; mark(s, 'spark', b.x, b.y, light, light, 4 + u * 4); }
      if (j.arrow) for (let i = 0; i < 2; i++) { const y = b.y - j.arrow * (u * 8 + i * 6); line(s, b.x - 3, y + j.arrow * 3, b.x, y, light); line(s, b.x, y, b.x + 3, y + j.arrow * 3, light); } return;
    }
    const t = s.reduced ? 1 : clamp(j.age / .32), x = mix(a.x, b.x, t), y = mix(a.y, b.y, t), dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1, nx = -dy / length, ny = dx / length;
    if (j.type === 'electric') {
      s.ctx.globalAlpha *= .3 + Math.sin(u * Math.PI) * .7;
      for (let i = 1; i < j.bolt.length; i++) { const p = j.bolt[i - 1], q = j.bolt[i]; if (p.t > t) break; const px = a.x + dx * p.t + nx * p.z, py = a.y + dy * p.t + ny * p.z, qx = a.x + dx * q.t + nx * q.z, qy = a.y + dy * q.t + ny * q.z; line(s, px, py, qx, qy, c, 3); line(s, px, py, qx, qy, light); if (i % 2 === 0) { line(s, qx, qy, qx + nx * 8 - dx / length * 4, qy + ny * 8 - dy / length * 4, c); line(s, qx + nx * 8 - dx / length * 4, qy + ny * 8 - dy / length * 4, qx + nx * 12, qy + ny * 12, light); } }
    } else if (j.type === 'psychic') {
      for (let i = 0; i < 3; i++) ring(s, x + nx * i * 3, y + ny * i * 3, 5 + i * 4 + u * 3, 3 + i * 3, i === 1 ? light : c);
    } else if (j.type === 'water') { for (let i = 0; i < 3; i++) mark(s, 'drop', x + nx * (i - 1) * 5, y + ny * (i - 1) * 5, c, light); if (t === 1) ring(s, b.x, b.y + 9, 4 + u * 17, 2 + u * 5, light); }
    else if (j.type === 'grass' || j.type === 'ice') { for (let i = -1; i <= 1; i++) mark(s, j.type === 'grass' ? 'leaf' : 'shard', x + nx * i * 7 - dx / length * Math.abs(i) * 5, y + ny * i * 7 - dy / length * Math.abs(i) * 5, c, light, 2, j.age * 20 + i); }
    else if (j.type === 'poison' || j.type === 'ghost') { for (let i = 0; i < 3; i++) mark(s, j.type === 'poison' ? 'bubble' : 'wisp', x - dx / length * i * 6, y - dy / length * i * 6 + Math.sin(j.age * 11 + i) * 4, c, light, 2 + i % 2); }
    else if (j.type === 'fire') { for (let i = 0; i < 5; i++) { const ang = i * Math.PI * .4; line(s, x, y, x + Math.cos(ang) * (7 + u * 4), y + Math.sin(ang) * 6 - 4, c, 2); } mark(s, 'spark', x, y, light, '#fffbe9', 3); }
    else { for (let i = -1; i <= 1; i++) line(s, x + nx * i * 4 - dx / length * 12, y + ny * i * 4 - dy / length * 12, x + nx * i * 4, y + ny * i * 4, i ? c : light, i ? 1 : 2); }
  }
  function draw(s) {
    if (current !== s || !s.w) return; const ctx = s.ctx; ctx.clearRect(0, 0, s.w, s.h); ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, s.w, s.h); for (const r of s.huds) ctx.rect(...r); ctx.clip('evenodd');
    for (const p of s.motes) { ctx.globalAlpha = s.biome === 'summit' ? .5 : .35; if (s.biome === 'forest') mark(s, 'leaf', p.x, p.y, '#bfd38a', '#e2e8b3', 1, s.time + p.phase); else pixel(s, p.x, p.y, s.biome === 'summit' ? '#f0f7ee' : '#ffebbc', 1); }
    for (const p of s.particles) { if (p.age < 0) continue; ctx.globalAlpha = clamp((1 - p.age / p.life) * 2) * .9; mark(s, p.kind, p.x, p.y, p.color, p.light, p.size, p.phase + p.age * 12); }
    for (const j of s.jobs) if (j.kind !== 'label') drawJob(s, j);
    for (const j of s.jobs) if (j.kind === 'label') drawJob(s, j); ctx.restore();
  }
  // Returns the suggested wall-clock wait, already divided by settings.speed; the caller owns sequencing/audio.
  function play(event) {
    const s = current, e = event || {}; if (!s || !s.stage.isConnected) { if (s) destroy(); return 0; }
    if (!['attack', 'damage', 'heal', 'status', 'faint', 'switch', 'capture'].includes(e.type)) return 0;
    const viewport = s.canvas.getBoundingClientRect(); s.box.left = viewport.left; s.box.top = viewport.top;
    const side = e.side === 'enemy' ? 'enemy' : 'player', target = e.target === 'player' || e.target === 'enemy' ? e.target : e.type === 'attack' ? (side === 'player' ? 'enemy' : 'player') : side;
    const from = point(s, side), to = point(s, e.type === 'capture' ? 'enemy' : target), type = COLORS[e.moveType] ? e.moveType : 'normal', palette = COLORS[type], rng = random([++s.serial, e.uid, e.moveId, e.type].join(':'));
    const meta = root.RogueCombat && root.RogueCombat.MOVES && root.RogueCombat.MOVES[e.moveId], effect = meta && meta.effect || {};
    let duration = .6;
    const add = (kind, at, life, extras) => { if (s.jobs.length >= 24) s.jobs.shift(); s.jobs.push(Object.assign({ kind, to: Object.assign({}, at), age: 0, life, color: palette[0], light: palette[1] }, extras)); };
    if (e.type === 'attack') {
      if (e.moveId === 'protect' || effect.protect) { add('shield', from, .55, { color: '#a5efd1', light: '#f1ffde' }); duration = .55; }
      else if (effect.heal || effect.stats) { add('aura', from, .45, { color: '#b6e5bb', arrow: effect.stats ? 1 : 0 }); burst(s, from, '#9be0b3', '#f0ffe2', 16, rng, 'spark', 0, true); }
      else {
        const bolt = Array.from({ length: 9 }, (_, i) => ({ t: i / 8, z: i && i < 8 ? (rng() - .5) * 14 : 0 }));
        add(s.reduced ? 'impact' : 'attack', to, s.reduced ? .24 : .5, { from, type, bolt });
        if (!s.reduced) {
          const kind = { fire: 'ember', water: 'drop', grass: 'leaf', ice: 'shard', poison: 'bubble', ghost: 'wisp', psychic: 'spark' }[type] || 'spark';
          for (let i = 0; i < 24; i++) { const t = i / 23, spread = (rng() - .5) * 9; particle(s, { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) + spread, vx: (rng() - .5) * 14, vy: type === 'fire' || type === 'ghost' ? -16 : (rng() - .5) * 14, color: palette[0], light: palette[1], kind, age: -t * .32, life: .17 + rng() * .1, phase: rng() * 7 }); }
          burst(s, to, palette[0], palette[1], 10, rng, kind, .31);
        }
        if ((meta && meta.category === 'physical') || (!meta && /normal|fighting|steel|rock|ground|flying|bug/.test(type))) motion(s, side, [{ transform: 'translate(0,0)' }, { transform: 'translate(' + (target === 'enemy' ? 12 : -12) + 'px,-3px)', offset: .45 }, { transform: 'translate(0,0)' }], clamp(190 / s.speed, 100, 250));
        // Damage follows on contact; the remaining trail can decay underneath its hit reaction.
        duration = .36;
      }
    } else if (e.type === 'damage') {
      const color = e.critical ? '#ffe49a' : e.effectiveness >= 2 ? '#ffc391' : e.effectiveness < 1 ? '#dae2de' : '#fff5db';
      add('impact', to, .27, { color: palette[1] }); burst(s, to, palette[0], '#fff9df', e.critical ? 22 : 12, rng);
      if (Number.isFinite(e.amount)) add('label', to, .66, { text: '-' + Math.abs(Math.round(e.amount)) + (e.critical ? '!' : ''), color, critical: !!e.critical });
      motion(s, target, [
        { transform: 'translate(0,0)', opacity: 1, filter: 'brightness(1)' },
        { transform: 'translate(' + (target === 'enemy' ? 7 : -7) + 'px,2px)', opacity: .55, filter: 'brightness(1.55)', offset: .3 },
        { transform: 'translate(0,0)', opacity: 1, filter: 'brightness(1)' }
      ], 220 / s.speed); duration = .68;
    } else if (e.type === 'heal') {
      add('aura', to, .6, { color: '#91e6b2' }); burst(s, to, '#80dca1', '#eaffbf', 25, rng, 'spark', 0, true);
      if (Number.isFinite(e.amount)) add('label', to, .66, { text: '+' + Math.abs(Math.round(e.amount)), color: '#b7ffb7' }); duration = .68;
    } else if (e.type === 'status') {
      const status = { burn: 'fire', poison: 'poison', toxic: 'poison', paralysis: 'electric', freeze: 'ice', sleep: 'ghost', confusion: 'psychic' }[e.status], p = COLORS[status] || ['#a2ddbd', '#e4ffe2'];
      add('aura', to, .48, { color: p[0], light: p[1], arrow: e.stat ? (e.amount < 0 ? -1 : 1) : 0 }); burst(s, to, p[0], p[1], 14, rng, status === 'poison' ? 'bubble' : status === 'ice' ? 'shard' : 'spark', 0, true);
    } else if (e.type === 'capture') {
      const origin = point(s, 'player'), color = e.success ? '#ffdf8c' : '#ffa18b'; duration = s.reduced ? .38 : 1.84;
      add('capture', to, duration, { from: origin, color, light: '#fffad7', success: !!e.success, ball: e.ball });
      burst(s, { x: to.x, y: to.y + 15 }, color, '#fffbdc', 24, rng, 'spark', 1.28);
      motion(s, 'enemy', [
        { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)', offset: 0 },
        { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)', offset: .23 },
        { transform: 'scale(.45)', opacity: .75, filter: 'brightness(1.8) drop-shadow(0 0 6px #fff1b4)', offset: .28 },
        { transform: 'scale(.08)', opacity: 0, filter: 'brightness(1)', offset: .34 },
        { transform: 'scale(.08)', opacity: 0, filter: 'brightness(1)', offset: .7 },
        { transform: e.success ? 'scale(.08)' : 'scale(1)', opacity: e.success ? 0 : 1, filter: 'brightness(1)', offset: 1 }
      ], duration * 1000 / s.speed, !!e.success, 'linear');
    } else {
      const entering = e.type === 'switch'; add('aura', to, .4, { color: entering ? '#e4f7d4' : '#bfcfd1' }); burst(s, to, '#b5d5d1', '#f3ffe8', 20, rng, 'spark', 0, entering);
      motion(s, side, entering ? [{ transform: 'scale(.65)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }] : [{ transform: 'translateY(0) scale(1)', opacity: 1 }, { transform: 'translateY(16px) scale(.85)', opacity: 0 }], 360 / s.speed, !entering); duration = .56;
    }
    if (s.reduced) duration = e.type === 'damage' || e.type === 'heal' ? .68 : .38;
    draw(s); wake(s); return Math.ceil(duration * 1000 / s.speed);
  }
  const api = { mount, play, destroy, ambient };
  root.MistFX = api; if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
