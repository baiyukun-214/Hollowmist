'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.ROGUE_DATA = require('../rogue/data.js');
globalThis.RogueCombat = require('../rogue/combat.js');
const E = require('../rogue/extraction.js');
globalThis.PokemonExtraction = E;
const RT = require('../rogue/realtime.js');

const NOW = 1800000000000;

function makeSetup(starterId = 4, levelBoost = 0) {
  const profile = E.createProfile(NOW);
  E.chooseStarter(profile, starterId);
  if (levelBoost > 0) {
    globalThis.RogueCombat.levelUp(profile.roster[0], levelBoost, () => 0.5);
  }
  const expedition = E.createExpedition(profile, {
    seed: 'RT-TEST-SEED',
    partyUids: [profile.roster[0].uid],
    bag: { ball: 5, potion: 2 },
    relics: []
  });
  const actor = {
    x: (expedition.position.x + 0.5) * 16,
    y: (expedition.position.y + 1) * 16
  };
  const walkable = (tx, ty) => {
    const ch = expedition.map.tiles[ty]?.[tx];
    return !!ch && E.TILE_TYPES[ch]?.walkable;
  };
  return { profile, expedition, actor, walkable };
}

test('zero-DOM MistRealtime creates session with starter mobs', () => {
  assert.equal(typeof document, 'undefined');
  const { profile, expedition, actor } = makeSetup(1);
  const session = RT.createSession({
    map: expedition.map,
    expedition,
    profile,
    actor
  });
  assert.ok(session.mobs.length >= 2, 'should spawn starter mobs near entry');
  assert.equal(session.burstCd, 0);
  assert.equal(session.exp, 0);
});

test('E.move with noEncounter never triggers turn-based encounter', () => {
  const { profile, expedition, walkable } = makeSetup(4);
  const dirs = [[0, -1], [1, 0], [-1, 0], [0, 1]];
  let moved = 0;
  for (let i = 0; i < 40; i++) {
    for (const [dx, dy] of dirs) {
      const nx = expedition.position.x + dx;
      const ny = expedition.position.y + dy;
      if (walkable(nx, ny)) {
        E.move(profile, expedition, dx, dy, { noEncounter: true });
        moved++;
        break;
      }
    }
    assert.equal(expedition.phase, 'field');
    assert.equal(expedition.battle, null);
  }
  assert.ok(moved >= 20, 'should step smoothly in field without battle interrupts');
  E.validateSave({ profile, expedition });
});

test('squad auto-attacks mobs, drops orbs, and levels/evolves party via magnetic pickup', () => {
  const { profile, expedition, actor, walkable } = makeSetup(4, 10); // Lv.15 Charmander -> evolves at Lv.16
  const startLv = expedition.party[0].level;
  let kills = 0;
  let levelUps = 0;
  let orbsMoney = 0;
  const session = RT.createSession({
    map: expedition.map,
    expedition,
    profile,
    actor,
    callbacks: {
      onKill(mob) {
        kills++;
        E.bankRealtimeReward(profile, expedition, { kills: 1, eliteKill: !!mob.elite });
      },
      onOrbPickup(orb) {
        if (orb.kind === 'money') {
          orbsMoney += orb.amount;
          E.bankRealtimeReward(profile, expedition, { money: orb.amount });
        } else if (orb.kind === 'material') {
          E.bankRealtimeReward(profile, expedition, { materials: { [orb.material]: orb.amount } });
        }
      },
      onLevelUp() {
        levelUps++;
        E.bankRealtimeReward(profile, expedition, { levelUps: 1 });
      }
    }
  });

  // Put starter mobs close to squad so combat resolves deterministically
  session.mobs.forEach((mob, idx) => {
    mob.x = actor.x + (idx === 0 ? 28 : -28);
    mob.y = actor.y - 16;
    mob.hp = 20;
    mob.maxHp = 40;
  });
  session.exp = session.expToNext - 5; // guarantee a level-up on first EXP orb

  const followers = [{ x: actor.x - 10, y: actor.y + 4 }];
  for (let i = 0; i < 80; i++) {
    RT.step(session, 0.1, actor, followers, expedition.party, [], walkable);
    if (kills >= 2 && levelUps >= 1) break;
  }

  assert.ok(kills >= 2, 'auto-attacks should defeat close mobs and drop orbs');
  assert.ok(levelUps >= 1, 'picking up EXP orbs should trigger levelUp callback');
  assert.ok(orbsMoney > 0, 'money orbs should bank to profile.money');
  assert.ok(expedition.party[0].level > startLv, 'party lead should gain level');
  assert.equal(expedition.party[0].id, 5, 'Lv.15 Charmander leveling up should evolve into Charmeleon (5)');
  assert.ok(profile.caught.includes(5), 'evolved form should be registered in caught dex');
  E.validateSave({ profile, expedition });
});

test('live throwBall captures weakened wild mob and banks directly to profile storage', () => {
  const { profile, expedition, actor, walkable } = makeSetup(7);
  let capturedMob = null;
  const session = RT.createSession({
    map: expedition.map,
    expedition,
    profile,
    actor,
    callbacks: {
      onCapture(mob) {
        capturedMob = mob;
        E.bankRealtimeCapture(profile, expedition, mob.speciesId, mob.level);
      }
    }
  });

  const target = session.mobs[0];
  target.x = actor.x + 24;
  target.y = actor.y;
  target.hp = 1; // critically low HP -> capture succeeds cleanly
  session.rng = () => 0.1;

  const found = RT.findCatchTarget(session, actor);
  assert.equal(found.id, target.id);
  const thrown = RT.throwBall(session, actor, found, 'ball');
  assert.equal(thrown, true);

  for (let i = 0; i < 20; i++) {
    RT.step(session, 0.08, actor, [actor], expedition.party, [], walkable);
    if (capturedMob) break;
  }

  assert.ok(capturedMob, 'ultra ball on 1 HP mob should succeed capture');
  assert.equal(profile.storage.length, 1, 'captured mon should enter storage immediately');
  assert.equal(profile.storage[0].id, capturedMob.speciesId);
  assert.ok(profile.caught.includes(capturedMob.speciesId));
  E.validateSave({ profile, expedition });
});

test('triggerBurst enters 8s cooldown and deals AoE burst damage', () => {
  const { profile, expedition, actor, walkable } = makeSetup(1, 15);
  const session = RT.createSession({ map: expedition.map, expedition, profile, actor });
  session.mobs[0].x = actor.x + 20;
  session.mobs[0].y = actor.y;
  const targetId = session.mobs[0].id;
  const hpBefore = session.mobs[0].hp;

  const triggered = RT.triggerBurst(session, actor, [actor], expedition.party, []);
  assert.equal(triggered, true);
  assert.equal(session.burstCd, 8);
  assert.equal(RT.triggerBurst(session, actor, [actor], expedition.party, []), false, 'cannot burst while cooling');

  for (let i = 0; i < 25; i++) {
    RT.step(session, 0.05, actor, [actor], expedition.party, [], walkable);
  }
  const mobAfter = session.mobs.find(m => m.id === targetId);
  assert.ok(!mobAfter || mobAfter.hp < hpBefore, 'burst projectiles should hit nearby mob');

  // Step remaining cooldown (delta is capped at 0.05s per frame, so step enough frames to clear 8s)
  for (let i = 0; i < 150; i++) {
    session.mobs = [];
    RT.step(session, 0.05, actor, [actor], expedition.party, [], walkable);
  }
  assert.equal(session.burstCd, 0);
  assert.equal(RT.triggerBurst(session, actor, [actor], expedition.party, []), true, 'burst should be ready again after 8s');
});

test('safeReturnToBase heals fainted squad and keeps all realtime captures, money and materials', () => {
  const { profile, expedition } = makeSetup(1);
  const scrapBefore = profile.materials.scrap;
  const crystalBefore = profile.materials.crystal;
  E.bankRealtimeCapture(profile, expedition, 25, 6);
  E.bankRealtimeReward(profile, expedition, { money: 150, materials: { scrap: 3, crystal: 1 }, kills: 4, eliteKill: true });

  const moneyAfterLoot = profile.money;
  // Simulate full-party KO
  expedition.party[0].hp = 0;

  const events = E.safeReturnToBase(profile, expedition, false);
  assert.equal(events.length, 1);
  assert.equal(profile.activeExpeditionId, null);
  assert.equal(expedition.settled, true);
  assert.equal(expedition.phase, 'lost');
  assert.equal(profile.roster[0].hp, profile.roster[0].maxHp, 'KO return must still heal party cleanly at base');
  assert.equal(profile.money, moneyAfterLoot, 'no money lost on KO return');
  assert.equal(profile.materials.scrap, scrapBefore + 3);
  assert.equal(profile.materials.crystal, crystalBefore + 1);
  assert.equal(profile.storage.length, 1);
  assert.equal(profile.story.elitesDefeated, 1);
  E.validateSave({ profile, expedition });
});
