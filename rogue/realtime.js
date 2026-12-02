/* 360-degree real-time squad auto-combat, orb pickup and live ball-throw capture engine. Zero DOM dependency. */
(function (root) {
  'use strict';

  const C = () => root.RogueCombat;
  const D = () => root.ROGUE_DATA;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  const TYPE_COLORS = {
    normal: '#d8d5b8', fire: '#ff8b54', water: '#5ebbff', grass: '#72df7c',
    electric: '#ffe057', ice: '#98f0ff', fighting: '#e5684d', poison: '#c77dff',
    ground: '#e2bd6d', flying: '#a8c7ff', psychic: '#ff7ec4', bug: '#b4dd55',
    rock: '#cbb37d', ghost: '#9d8df2', dragon: '#7d8eff', dark: '#94869e',
    steel: '#b7c7d6', fairy: '#ffb3dd'
  };

  const RELIC_BOOST = {
    fire: 'charcoal', water: 'mystic-water', grass: 'miracle-seed',
    electric: 'magnet', normal: 'silk-scarf'
  };

  function makeRng(seed) {
    let state = (Number(seed) || 1234567) >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length)];
  }

  function attackTypeOf(mon) {
    const data = D();
    const sp = data && data.species && data.species[mon.id];
    const combat = C();
    if (mon.moves && mon.moves.length && combat && combat.MOVES) {
      for (let i = 0; i < mon.moves.length; i++) {
        const mv = combat.MOVES[mon.moves[i].id];
        if (mv && mv.category !== 'status') return mv.type;
      }
    }
    return (sp && sp.types && sp.types[0]) || 'normal';
  }

  function pickSpeciesForDepth(rng, depth, level, elite) {
    const data = D();
    const speciesMap = data && data.species ? data.species : {};
    if (elite) return rng() < 0.5 ? 23 : 109;
    const biome = depth < 12 ? 'forest' : depth < 24 ? 'coast' : 'summit';
    let pool = Object.values(speciesMap).filter(sp =>
      !sp.legendary && sp.biomes && sp.biomes.includes(biome) &&
      (level >= 30 || sp.stage <= (level >= 16 ? 2 : 1))
    );
    if (depth < 10) {
      pool = pool.filter(sp => sp.catchRate >= 90 && sp.base.reduce((a, b) => a + b, 0) <= 400);
    }
    if (depth >= 24 && rng() < 0.08) {
      const legends = Object.values(speciesMap).filter(sp => sp.legendary);
      if (legends.length) pool = legends;
    }
    if (!pool.length) pool = Object.values(speciesMap).filter(sp => sp.stage === 1 && !sp.legendary);
    if (!pool.length) return 19;
    return pick(rng, pool).id;
  }

  function createMob(session, x, y, depth, party, forceElite = false) {
    const rng = session.rng;
    const data = D();
    const avgLv = party && party.length
      ? party.reduce((s, m) => s + (m.level || 5), 0) / party.length
      : 8;
    const elite = forceElite || (depth >= 8 && rng() < 0.14);
    const level = clamp(Math.floor(avgLv - 2 + depth / 5 + (elite ? 3 : 0) + (rng() * 2 - 1)), 2, 100);
    const speciesId = pickSpeciesForDepth(rng, depth, level, elite);
    const sp = data && data.species && data.species[speciesId] ? data.species[speciesId] : { id: speciesId, name: '野生精灵', types: ['normal'], base: [45, 45, 45, 45, 45, 45] };
    const maxHp = Math.max(18, Math.round((sp.base[0] * 0.45 + level * 2.8 + 14) * (elite ? 1.85 : 1)));
    return {
      id: session.nextId++,
      speciesId,
      name: sp.name,
      types: (sp.types || ['normal']).slice(),
      level,
      hp: maxHp,
      maxHp,
      x,
      y,
      vx: 0,
      vy: 0,
      elite,
      flash: 0,
      capturing: false,
      wanderDir: { x: 0, y: 0 },
      wanderTimer: 0.4 + rng() * 1.4
    };
  }

  function spawnStarterMobs(session, actor, map, party) {
    if (!map) return;
    // Place starter mobs outside the entrance safe zone (y <= 28) so players can orient first
    const candidates = [
      { tx: 12, ty: 27 }, { tx: 10, ty: 25 }, { tx: 14, ty: 25 }, { tx: 12, ty: 26 }
    ];
    let spawned = 0;
    for (const c of candidates) {
      if (spawned >= 2) break;
      const row = map.tiles[c.ty];
      const ch = row && row[c.tx];
      if (ch === '.' || ch === ',') {
        const mob = createMob(session, (c.tx + 0.5) * 16, (c.ty + 1) * 16, 4, party, false);
        mob.maxHp = Math.max(18, Math.round(mob.maxHp * 0.72));
        mob.hp = mob.maxHp;
        session.mobs.push(mob);
        spawned++;
      }
    }
  }

  function createSession(options = {}) {
    const ex = options.expedition || {};
    const profile = options.profile || {};
    const map = options.map || ex.map;
    const rng = makeRng((ex.rngState || 98765) ^ 0x51a7f3);
    const session = {
      expeditionId: ex.id || 'rt-1',
      map,
      points: ex.points || [],
      callbacks: options.callbacks || {},
      rng,
      mobs: [],
      projectiles: [],
      orbs: [],
      balls: [],
      popups: [],
      rings: [],
      sparks: [],
      exp: 0,
      expToNext: 80,
      burstCd: 0,
      burstMaxCd: 8,
      burstGlow: 0,
      spawnTimer: 4.0,
      playerInvuln: 0,
      attackCds: [0, 0, 0],
      partyAttackAnims: [0, 0, 0],
      regenTimer: 0,
      nextId: 1,
      killCount: 0,
      captureCount: 0,
      partyKoTriggered: false
    };
    const startActor = options.actor || { x: ((ex.position?.x || 12) + 0.5) * 16, y: ((ex.position?.y || 33) + 1) * 16 };
    spawnStarterMobs(session, startActor, map, ex.party || profile.roster || []);
    return session;
  }

  function popup(session, x, y, text, color, big = false) {
    session.popups.push({ x, y, text, color: color || '#ffffff', age: 0, life: big ? 0.88 : 0.52, big });
  }

  function addRing(session, x, y, maxR, color) {
    session.rings.push({ x, y, r: 4, maxR, color, age: 0, life: 0.42 });
  }

  function findCatchTarget(session, actor) {
    if (!session || !actor || !session.mobs.length) return null;
    let best = null, bestScore = Infinity;
    for (const mob of session.mobs) {
      if (mob.capturing || mob.hp <= 0) continue;
      const dist = Math.hypot(mob.x - actor.x, mob.y - actor.y);
      if (dist > 92) continue;
      const ratio = mob.hp / mob.maxHp;
      // Strongly prefer weakened mobs within catch window
      const score = (ratio <= 0.55 ? 0 : 120) + ratio * 40 + dist;
      if (score < bestScore) { bestScore = score; best = mob; }
    }
    return best;
  }

  function throwBall(session, actor, target, ballId = 'ball') {
    if (!session || !actor || !target || target.capturing || target.hp <= 0) return false;
    target.capturing = true;
    const mult = ballId === 'ultraball' ? 2.0 : ballId === 'greatball' ? 1.5 : 1.0;
    session.balls.push({
      id: session.nextId++,
      ballId,
      mult,
      targetId: target.id,
      sx: actor.x,
      sy: actor.y - 10,
      x: actor.x,
      y: actor.y - 10,
      tx: target.x,
      ty: target.y - 8,
      state: 'fly',
      t: 0
    });
    if (session.callbacks.onSound) session.callbacks.onSound('click');
    return true;
  }

  function fireProjectile(session, sx, sy, mob, mon, relics, powerMult = 1) {
    const combat = C();
    const atkType = attackTypeOf(mon);
    const st = combat ? combat.stats(mon) : { atk: 20, spa: 20, spe: 20 };
    const atkStat = Math.max(st.atk || 20, st.spa || 20);
    const mult = combat ? combat.effectiveness(atkType, mob.types) : 1;
    const relicList = Array.isArray(relics) ? relics : [];
    const typeBoost = RELIC_BOOST[atkType] && relicList.includes(RELIC_BOOST[atkType]) ? 1.2 : 1;
    const critChance = relicList.includes('scope-lens') ? 0.25 : 0.08;
    const crit = session.rng() < critChance;
    const raw = (8 + atkStat * 0.42 + (mon.level || 5) * 0.9) * 1.28 * Math.max(0.4, mult) * typeBoost * (crit ? 1.5 : 1) * powerMult;
    const damage = Math.max(2, Math.round(raw * (0.9 + session.rng() * 0.2)));
    session.projectiles.push({
      x: sx,
      y: sy,
      targetId: mob.id,
      vx: 0,
      vy: 0,
      speed: 145,
      type: atkType,
      color: TYPE_COLORS[atkType] || '#f6e7a9',
      damage,
      mult,
      crit,
      attackerMon: mon,
      trail: [{ x: sx, y: sy }]
    });
  }

  function triggerBurst(session, actor, followers, party, relics) {
    if (!session || !actor || session.burstCd > 0) return false;
    const aliveParty = (party || []).filter(m => m && m.hp > 0);
    if (!aliveParty.length) return false;
    session.burstCd = session.burstMaxCd;
    session.burstGlow = 0.85;
    session.partyAttackAnims = [1, 1, 1];
    const leadType = attackTypeOf(aliveParty[0]);
    const burstColor = TYPE_COLORS[leadType] || '#ffe58f';
    addRing(session, actor.x, actor.y - 8, 126, burstColor);
    popup(session, actor.x, actor.y - 26, '小队合击！', burstColor, true);
    if (session.callbacks.onSound) session.callbacks.onSound(leadType);

    let hitAny = false;
    for (const mob of session.mobs) {
      if (mob.hp <= 0) continue;
      if (Math.hypot(mob.x - actor.x, mob.y - actor.y) > 128) continue;
      hitAny = true;
      for (let i = 0; i < aliveParty.length; i++) {
        const f = followers && followers[i];
        fireProjectile(session, f ? f.x : actor.x, (f ? f.y : actor.y) - 10, mob, aliveParty[i], relics, 1.35);
      }
    }
    if (!hitAny && session.mobs.length) {
      // Even if out of range, unleash a visual shockwave toward nearest mob
      const nearest = session.mobs.slice().sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y))[0];
      if (nearest && Math.hypot(nearest.x - actor.x, nearest.y - actor.y) < 170) {
        fireProjectile(session, actor.x, actor.y - 10, nearest, aliveParty[0], relics, 1.5);
      }
    }
    return true;
  }

  function dropLootOrbs(session, mob) {
    const rng = session.rng;
    const baseExp = Math.round((24 + mob.level * 5) * (mob.elite ? 2.2 : 1));
    const baseMoney = Math.round((16 + mob.level * 3 + rng() * 12) * (mob.elite ? 2.5 : 1));
    const scatter = () => ({ x: (rng() - 0.5) * 14, y: (rng() - 0.5) * 10 });
    const o1 = scatter();
    session.orbs.push({ kind: 'exp', amount: baseExp, x: mob.x + o1.x, y: mob.y - 6 + o1.y, age: 0 });
    const o2 = scatter();
    session.orbs.push({ kind: 'money', amount: baseMoney, x: mob.x + o2.x, y: mob.y - 6 + o2.y, age: 0 });
    if (mob.elite || rng() < 0.28) {
      const o3 = scatter();
      const depth = Math.max(1, 34 - Math.floor(mob.y / 16));
      const mat = mob.elite || (depth >= 16 && rng() < 0.35) ? 'crystal' : (rng() < 0.55 ? 'scrap' : 'herb');
      session.orbs.push({ kind: 'material', material: mat, amount: mob.elite ? 2 : 1, x: mob.x + o3.x, y: mob.y - 6 + o3.y, age: 0 });
    }
  }

  function damageMob(session, mob, dmg, mult, crit, attackerMon, relics, walkableFn) {
    if (mob.hp <= 0) return;
    mob.hp = Math.max(0, mob.hp - dmg);
    mob.flash = 0.16;
    const sparkCol = crit ? '#ffae52' : mult >= 2 ? '#ffe96b' : '#ffffff';
    if (Array.isArray(session.sparks)) {
      for (let s = 0; s < 4; s++) {
        const ang = session.rng() * Math.PI * 2;
        const spd = 28 + session.rng() * 34;
        session.sparks.push({ x: mob.x, y: mob.y - 8, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 10, color: sparkCol, age: 0, life: 0.28 });
      }
    }
    const color = crit ? '#ffae52' : mult >= 2 ? '#ffe96b' : mult < 1 ? '#b2c7ba' : '#ffffff';
    const label = (crit ? '暴击 ' : '') + dmg + (mult >= 2 ? '!' : '');
    const jx = (session.rng() - 0.5) * 10;
    popup(session, mob.x + jx, mob.y - 22, label, color, crit || mult >= 2);
    if (Array.isArray(relics) && relics.includes('shell-bell') && attackerMon && attackerMon.hp > 0 && attackerMon.hp < attackerMon.maxHp) {
      const healAmt = Math.max(1, Math.floor(dmg / 8));
      attackerMon.hp = Math.min(attackerMon.maxHp, attackerMon.hp + healAmt);
    }
    if (mob.hp <= 0) {
      session.killCount++;
      addRing(session, mob.x, mob.y - 8, 22, '#f5e496');
      dropLootOrbs(session, mob);
      if (session.callbacks.onKill) session.callbacks.onKill(mob);
    } else if (walkableFn) {
      // Tiny hit knockback if tile remains walkable
      const kx = mob.vx * 0.04, ky = mob.vy * 0.04;
      if (walkableFn(Math.floor((mob.x + kx) / 16), Math.floor((mob.y - 8 + ky) / 16))) {
        mob.x += kx; mob.y += ky;
      }
    }
  }

  function trySpawnMob(session, actor, party, walkableFn) {
    if (!session.map) return;
    const { w, h } = session.map;
    const actorDepth = Math.max(1, h - 2 - Math.floor((actor.y - 8) / 16));
    const maxMobs = actorDepth >= 18 ? 4 : 3;
    if (session.mobs.length >= maxMobs) return;
    const rng = session.rng;
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = rng() * Math.PI * 2;
      const dist = 96 + rng() * 52;
      const px = actor.x + Math.cos(angle) * dist;
      const py = actor.y + Math.sin(angle) * dist;
      const tx = Math.floor(px / 16), ty = Math.floor((py - 8) / 16);
      if (tx <= 0 || ty <= 0 || tx >= w - 1 || ty >= h - 1 || ty >= 29) continue;
      if (!walkableFn(tx, ty)) continue;
      // Keep safe breathing room right on unlocked exit beacons
      const onExit = session.points.some(p => p.type === 'exit' && Math.abs(p.x - tx) + Math.abs(p.y - ty) <= 1);
      if (onExit) continue;
      const nearElitePoint = session.points.some(p => p.type === 'elite' && !p.encounterDone && Math.abs(p.x - tx) + Math.abs(p.y - ty) <= 2);
      const depth = Math.max(1, h - 2 - ty);
      const mob = createMob(session, (tx + 0.5) * 16, (ty + 1) * 16, depth, party, nearElitePoint);
      session.mobs.push(mob);
      return;
    }
  }

  function step(session, dt, actor, followers, party, relics, walkableFn) {
    if (!session || !actor || session.partyKoTriggered) return;
    const delta = clamp(Number(dt) || 0, 0, 0.05);
    if (delta <= 0) return;

    const relicList = Array.isArray(relics) ? relics : [];
    const safeWalk = walkableFn || ((tx, ty) => {
      const row = session.map && session.map.tiles && session.map.tiles[ty];
      const ch = row && row[tx];
      return ch === '.' || ch === ',';
    });

    if (session.burstCd > 0) session.burstCd = Math.max(0, session.burstCd - delta);
    if (session.burstGlow > 0) session.burstGlow = Math.max(0, session.burstGlow - delta);
    if (session.playerInvuln > 0) session.playerInvuln = Math.max(0, session.playerInvuln - delta);
    if (Array.isArray(session.partyAttackAnims)) {
      for (let i = 0; i < session.partyAttackAnims.length; i++) {
        if (session.partyAttackAnims[i] > 0) session.partyAttackAnims[i] = Math.max(0, session.partyAttackAnims[i] - delta * 2.6);
      }
    }

    // Leftovers passive healing
    if (relicList.includes('leftovers')) {
      session.regenTimer += delta;
      if (session.regenTimer >= 3.0) {
        session.regenTimer = 0;
        const injured = (party || []).find(m => m && m.hp > 0 && m.hp < m.maxHp);
        if (injured) {
          const amt = Math.max(1, Math.floor(injured.maxHp / 16));
          injured.hp = Math.min(injured.maxHp, injured.hp + amt);
          popup(session, actor.x, actor.y - 24, `+${amt}`, '#8df08d');
        }
      }
    }

    // Dynamic mob spawning & far-away cleanup
    session.spawnTimer -= delta;
    if (session.spawnTimer <= 0) {
      session.spawnTimer = 4.5;
      trySpawnMob(session, actor, party, safeWalk);
    }
    session.mobs = session.mobs.filter(m => {
      if (m.hp <= 0) return false;
      if (!m.capturing && m.hp === m.maxHp && Math.hypot(m.x - actor.x, m.y - actor.y) > 235) return false;
      return true;
    });

    // Update mobs (chase or wander + contact damage)
    for (const mob of session.mobs) {
      if (mob.flash > 0) mob.flash = Math.max(0, mob.flash - delta);
      if (mob.capturing) continue;
      const dx = actor.x - mob.x, dy = actor.y - mob.y;
      const dist = Math.hypot(dx, dy);
      const speed = mob.elite ? 23 : 17;
      let mx = 0, my = 0;
      if (dist > 10 && dist < 72) {
        mx = (dx / dist) * speed;
        my = (dy / dist) * speed;
      } else {
        mob.wanderTimer -= delta;
        if (mob.wanderTimer <= 0) {
          mob.wanderTimer = 1.4 + session.rng() * 2.0;
          const a = session.rng() * Math.PI * 2;
          mob.wanderDir = session.rng() < 0.42 ? { x: 0, y: 0 } : { x: Math.cos(a) * 10, y: Math.sin(a) * 10 };
        }
        mx = mob.wanderDir.x; my = mob.wanderDir.y;
      }
      mob.vx = mx; mob.vy = my;
      const nx = mob.x + mx * delta, ny = mob.y + my * delta;
      if (mx && safeWalk(Math.floor(nx / 16), Math.floor((mob.y - 8) / 16))) mob.x = nx;
      if (my && safeWalk(Math.floor(mob.x / 16), Math.floor((ny - 8) / 16))) mob.y = ny;

      if (dist < 16 && session.playerInvuln <= 0) {
        const lead = (party || []).find(m => m && m.hp > 0);
        if (lead) {
          let hit = Math.max(1, Math.floor((mob.level * 0.45 + 1.5) * (mob.elite ? 1.55 : 1)));
          if (hit >= lead.hp && relicList.includes('focus-band') && !session.focusBandUsed) {
            session.focusBandUsed = true;
            hit = Math.max(0, lead.hp - 1);
            popup(session, actor.x, actor.y - 34, '气势头带撑住了!', '#ffe680', true);
          }
          lead.hp = Math.max(0, lead.hp - hit);
          session.playerInvuln = 1.15;
          popup(session, actor.x, actor.y - 24, `-${hit}`, '#ff7868');
          if (session.callbacks.onSound) session.callbacks.onSound('hit');
          if (session.callbacks.onDamageParty) session.callbacks.onDamageParty(lead, hit);
          if (!(party || []).some(m => m && m.hp > 0)) {
            session.partyKoTriggered = true;
            if (session.callbacks.onPartyKO) session.callbacks.onPartyKO();
            return;
          }
        }
      }
    }

    // Squad auto-attacks
    const haste = relicList.includes('quick-claw') ? 0.8 : 1.0;
    const aliveList = (party || []);
    for (let i = 0; i < aliveList.length && i < 3; i++) {
      const mon = aliveList[i];
      if (!mon || mon.hp <= 0) continue;
      session.attackCds[i] = Math.max(0, (session.attackCds[i] || 0) - delta);
      if (session.attackCds[i] > 0) continue;
      const origin = (followers && followers[i]) ? followers[i] : actor;
      let nearest = null, bestD = 82;
      for (const mob of session.mobs) {
        if (mob.hp <= 0 || mob.capturing) continue;
        const d = Math.hypot(mob.x - origin.x, mob.y - origin.y);
        if (d < bestD) { bestD = d; nearest = mob; }
      }
      if (nearest) {
        const weakened = nearest.hp / nearest.maxHp <= 0.35 ? 1.25 : 1.0;
        session.attackCds[i] = 1.35 * haste * weakened;
        if (Array.isArray(session.partyAttackAnims)) session.partyAttackAnims[i] = 1.0;
        fireProjectile(session, origin.x, origin.y - 10, nearest, mon, relicList, 1.0);
        if (session.callbacks.onSound) session.callbacks.onSound(attackTypeOf(mon));
      }
    }

    // Update projectiles & comet trails
    const nextProjectiles = [];
    for (const p of session.projectiles) {
      const target = session.mobs.find(m => m.id === p.targetId && m.hp > 0);
      if (!target) continue;
      if (Array.isArray(p.trail)) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.shift();
      }
      const tx = target.x, ty = target.y - 8;
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      const stepDist = p.speed * delta;
      if (d <= stepDist + 6) {
        damageMob(session, target, p.damage, p.mult, p.crit, p.attackerMon, relicList, safeWalk);
      } else {
        p.x += (dx / d) * stepDist;
        p.y += (dy / d) * stepDist;
        nextProjectiles.push(p);
      }
    }
    session.projectiles = nextProjectiles;
    if (Array.isArray(session.sparks)) {
      session.sparks = session.sparks.filter(sp => {
        sp.age += delta;
        sp.x += sp.vx * delta;
        sp.y += sp.vy * delta;
        sp.vy += 45 * delta;
        return sp.age < sp.life;
      });
    }

    // Update orbs (magnetic pull & pickup)
    const nextOrbs = [];
    for (const orb of session.orbs) {
      orb.age += delta;
      const dx = actor.x - orb.x, dy = (actor.y - 8) - orb.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 64 && dist > 1) {
        const pull = (130 + (64 - dist) * 2.5) * delta;
        orb.x += (dx / dist) * pull;
        orb.y += (dy / dist) * pull;
      }
      if (dist <= 13) {
        if (orb.kind === 'exp') {
          session.exp += orb.amount;
          while (session.exp >= session.expToNext) {
            session.exp -= session.expToNext;
            session.expToNext = Math.round(session.expToNext * 1.2);
            addRing(session, actor.x, actor.y - 8, 64, '#ffe678');
            popup(session, actor.x, actor.y - 34, '小队升级!', '#fff08a', true);
            if (session.callbacks.onLevelUp) session.callbacks.onLevelUp();
          }
        } else {
          if (orb.kind === 'material') {
            const mName = { scrap: '零件', crystal: '晶石', herb: '树果' }[orb.material] || orb.material;
            popup(session, actor.x, actor.y - 22, `+${mName}×${orb.amount}`, '#9ae7ff');
          }
          if (session.callbacks.onOrbPickup) session.callbacks.onOrbPickup(orb);
        }
      } else if (orb.age < 35) {
        nextOrbs.push(orb);
      }
    }
    session.orbs = nextOrbs;

    // Update capture balls
    const nextBalls = [];
    for (const b of session.balls) {
      b.t += delta;
      const mob = session.mobs.find(m => m.id === b.targetId);
      if (b.state === 'fly') {
        const u = clamp(b.t / 0.36, 0, 1);
        b.x = b.sx + (b.tx - b.sx) * u;
        b.y = b.sy + (b.ty - b.sy) * u - Math.sin(u * Math.PI) * 18;
        if (u >= 1) { b.state = 'wobble'; b.t = 0; }
        nextBalls.push(b);
      } else if (b.state === 'wobble') {
        if (b.t >= 0.55) {
          if (mob && mob.hp > 0) {
            const ratio = mob.hp / mob.maxHp;
            const rate = clamp((0.32 + (1 - ratio) * 0.58) * b.mult, 0.24, 0.98);
            if (session.rng() < rate) {
              mob.hp = 0;
              session.captureCount++;
              addRing(session, b.tx, b.ty, 36, '#7df5aa');
              popup(session, b.tx, b.ty - 14, '收服成功!', '#96ffbb', true);
              if (session.callbacks.onCapture) session.callbacks.onCapture(mob);
            } else {
              mob.capturing = false;
              popup(session, b.tx, b.ty - 12, '差一点!', '#ffd0b0');
              if (session.callbacks.onSound) session.callbacks.onSound('cancel');
            }
          }
        } else {
          nextBalls.push(b);
        }
      }
    }
    session.balls = nextBalls;
    session.mobs = session.mobs.filter(m => m.hp > 0);

    // Update rings and popups
    session.rings = session.rings.filter(r => {
      r.age += delta;
      r.r = r.maxR * clamp(r.age / r.life, 0, 1);
      return r.age < r.life;
    });
    session.popups = session.popups.filter(p => {
      p.age += delta;
      p.y -= 20 * delta;
      return p.age < p.life;
    });
  }

  function draw(ctx, session, time, getSprite, reduced) {
    if (!ctx || !session) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Loot & EXP orbs
    for (const orb of session.orbs) {
      const bob = reduced ? 0 : Math.sin(time * 5 + orb.x) * 1.4;
      const color = orb.kind === 'exp' ? '#8ff298' : orb.kind === 'money' ? '#ffe074' : '#7ae3ff';
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.34;
      ctx.beginPath(); ctx.arc(orb.x, orb.y + bob, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(orb.x, orb.y + bob, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(orb.x - 0.6, orb.y + bob - 0.6, 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 2. Wild mobs
    for (const mob of session.mobs) {
      if (mob.capturing && session.balls.some(b => b.targetId === mob.id && b.state === 'wobble')) continue;
      const ratio = mob.hp / mob.maxHp;
      const catchReady = ratio <= 0.5;
      ctx.save();
      // Soft ground shadow
      ctx.fillStyle = 'rgba(22, 54, 40, 0.34)';
      ctx.beginPath(); ctx.ellipse(mob.x, mob.y - 1, 7, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      // Double cozy pulse ring when elite or catch-ready
      if (mob.elite || catchReady) {
        ctx.strokeStyle = mob.elite ? '#ff9c75' : '#ffe97a';
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = reduced ? 0.8 : (0.55 + Math.sin(time * 6 + mob.id) * 0.35);
        ctx.beginPath();
        ctx.ellipse(mob.x, mob.y - 2, 10, 4.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 0.8;
        ctx.globalAlpha *= 0.5;
        ctx.beginPath();
        ctx.ellipse(mob.x, mob.y - 2, 12.5, 5.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Crisp pixel sprite with subtle step bounce & hit flash
      const img = getSprite ? getSprite(mob.speciesId) : null;
      const moving = Math.hypot(mob.vx || 0, mob.vy || 0) > 1;
      const bob = reduced ? 0 : Math.sin(time * (moving ? 5.5 : 3.2) + mob.id) * 1.1;
      if (img && img.complete && img.naturalWidth > 0) {
        const size = mob.elite ? 26 : 22;
        if (mob.flash > 0) ctx.filter = 'brightness(2.2) contrast(1.2)';
        ctx.drawImage(img, Math.round(mob.x - size / 2), Math.round(mob.y - size + 2 + bob), size, size);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = TYPE_COLORS[mob.types[0]] || '#e5df99';
        ctx.beginPath(); ctx.arc(mob.x, mob.y - 9 + bob, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      // Rounded pill HP bar shown only after engaging or for elite monsters
      if (mob.hp < mob.maxHp || mob.elite) {
        const bw = 20, bx = mob.x - bw / 2, by = mob.y - (mob.elite ? 31 : 27);
        ctx.fillStyle = 'rgba(32, 22, 18, 0.72)';
        if (ctx.roundRect) {
          ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, 4.5, 2.2); ctx.fill();
          ctx.fillStyle = catchReady ? '#ffd369' : (mob.elite ? '#ff856e' : '#8ce874');
          ctx.beginPath(); ctx.roundRect(bx, by, Math.max(2, bw * ratio), 2.5, 1.2); ctx.fill();
        } else {
          ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
          ctx.fillStyle = catchReady ? '#ffd369' : (mob.elite ? '#ff856e' : '#8ce876');
          ctx.fillRect(bx, by, Math.max(1, bw * ratio), 2);
        }
      }
      ctx.restore();
    }

    // 3. Soft watercolor magic projectiles with comet trails & impact sparks
    for (const p of session.projectiles) {
      ctx.save();
      if (Array.isArray(p.trail)) {
        for (let ti = 0; ti < p.trail.length; ti++) {
          const pt = p.trail[ti];
          const k = (ti + 1) / (p.trail.length + 1);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = 0.25 * k;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 1.2 + k * 1.4, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.30;
      ctx.beginPath(); ctx.arc(p.x, p.y, 5.8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.94;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath(); ctx.arc(p.x - 0.5, p.y - 0.5, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (Array.isArray(session.sparks)) {
      for (const sp of session.sparks) {
        ctx.save();
        ctx.globalAlpha = clamp(1 - sp.age / sp.life, 0, 1);
        ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // 4. Capture balls
    for (const b of session.balls) {
      const wobble = b.state === 'wobble' && !reduced ? Math.sin(b.t * 24) * 2.2 : 0;
      const bx = b.x + wobble, by = b.y;
      ctx.save();
      ctx.fillStyle = b.ballId === 'ultraball' ? '#3d4554' : b.ballId === 'greatball' ? '#4a85e8' : '#ea5e52';
      ctx.beginPath(); ctx.arc(bx, by, 4.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f8f8f0';
      ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = '#1b2c25'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx - 4.5, by); ctx.lineTo(bx + 4.5, by); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(bx, by, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 5. Expansion rings
    for (const r of session.rings) {
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = clamp(1 - r.age / r.life, 0, 1) * 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // 6. Floating damage / loot popups
    for (const pop of session.popups) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - (pop.age / pop.life) * 0.85, 0, 1);
      ctx.font = (pop.big ? 'bold 8px ' : 'bold 7px ') + 'sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(10, 28, 22, 0.9)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
    ctx.restore();
  }

  const api = Object.freeze({
    createSession,
    step,
    draw,
    findCatchTarget,
    throwBall,
    triggerBurst
  });

  root.MistRealtime = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
