'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

globalThis.ROGUE_DATA = require('../rogue/data.js');
const C = require('../rogue/combat.js');
const E = require('../rogue/extraction.js');
const S = require('../rogue/story.js');
const NOW = 1800000000000;

function makeProfile(id = 1) {
  const p = E.createProfile(NOW);
  E.chooseStarter(p, id);
  return p;
}

test('story module loads in isolation without DOM and all cast portraits exist on disk', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../rogue/story.js'), 'utf8');
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox);
  assert.equal(typeof sandbox.MistStory.getQuestView, 'function');
  assert.equal(S.CHAPTERS.length, 5);
  for (const actor of Object.values(S.CAST)) {
    const file = path.resolve(__dirname, '..', actor.portrait);
    assert.ok(fs.existsSync(file), `missing portrait: ${actor.portrait}`);
  }
  for (const dlg of Object.values(S.DIALOGUES)) {
    assert.ok(Array.isArray(dlg.lines) && dlg.lines.length > 0);
    for (const line of dlg.lines) assert.ok(S.CAST[line.speaker], `unknown speaker: ${line.speaker}`);
  }
});

test('5-chapter progression, atomic claimChapter, duplicate prevention and serialization round-trip', () => {
  const p = makeProfile();
  let view = S.getQuestView(p, null);
  assert.equal(view.chapter.id, 'ch1-first-run');
  assert.equal(view.canClaim, false);
  assert.equal(view.guide.pointId, 'gate');
  assert.throws(() => S.claimChapter(p, 'ch1-first-run'), Error);
  assert.throws(() => S.claimChapter(p, 'ch2-build-camp'), Error);

  // Ch1 complete
  p.stats.extractions = 1;
  view = S.getQuestView(p, null);
  assert.equal(view.canClaim, true);
  const beforeMoney = p.money;
  const r1 = S.claimChapter(p, 'ch1-first-run');
  assert.equal(p.money, beforeMoney + 300);
  assert.equal(p.story.chapter, 1);
  assert.ok(r1.dialogue && r1.dialogue.lines.length > 0);
  assert.throws(() => S.claimChapter(p, 'ch1-first-run'), Error);

  // Ch2 complete
  view = S.getQuestView(p, null);
  assert.equal(view.chapter.id, 'ch2-build-camp');
  assert.equal(view.guide.pointId, 'workshop');
  p.buildings.workshop = 1;
  assert.equal(S.getQuestView(p, null).canClaim, true);
  S.claimChapter(p, 'ch2-build-camp');
  assert.equal(p.story.chapter, 2);

  // Ch3 complete with duplicate mystic-water fallback
  p.relics.push('mystic-water');
  p.stats.captures = 1;
  p.story.maxDepthReached = 14;
  S.claimChapter(p, 'ch3-partner-and-coast');
  assert.equal(p.relics.length, 2);
  assert.equal(p.relics.includes('mystic-water'), true);

  // Ch4 complete
  p.story.elitesDefeated = 1;
  S.claimChapter(p, 'ch4-rocket-patrol');
  assert.equal(p.story.chapter, 4);

  // Ch5 complete when all relics already owned -> converts fallback relic to money
  p.relics = Object.keys(E.RELICS);
  p.story.maxDepthReached = 28;
  const preMoney = p.money;
  S.claimChapter(p, 'ch5-summit-beacon');
  assert.equal(p.money, preMoney + 1500 + 250);
  assert.equal(S.getQuestView(p, null).allDone, true);

  S.markEventSeen(p, 'intro-opening');
  assert.equal(S.hasSeenEvent(p, 'intro-opening'), true);
  const roundTrip = E.deserialize(E.serialize({ profile: p, expedition: null }));
  assert.deepEqual(roundTrip.profile.story, p.story);
});

test('ensureStory safely upgrades legacy profiles missing story field', () => {
  const p = makeProfile();
  delete p.story;
  const normalized = S.ensureStory(p);
  assert.deepEqual(normalized, S.defaultStory());
  const roundTrip = E.deserialize(E.serialize({ profile: p, expedition: null }));
  assert.deepEqual(roundTrip.profile.story, normalized);
});
