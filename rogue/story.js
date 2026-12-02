/* Storylines, dialogues and 5-chapter main quest progression for Hollowmist. Zero DOM dependency. */
(function (root) {
  'use strict';

  const E = () => root.PokemonExtraction;
  const C = () => root.RogueCombat;
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
  const clone = value => JSON.parse(JSON.stringify(value));

  const CAST = Object.freeze({
    oak: { id: 'oak', name: '大木博士', role: '营地总负责人', portrait: 'rogue/assets/objects/portraits/oak.png' },
    brock: { id: 'brock', name: '小刚', role: '前线防务队长', portrait: 'rogue/assets/objects/portraits/brock.png' },
    nurse: { id: 'nurse', name: '乔伊小姐', role: '营地诊所', portrait: 'rogue/assets/objects/portraits/nurse.png' },
    misty: { id: 'misty', name: '小霞', role: '河岸侦察员', portrait: 'rogue/assets/objects/portraits/misty.png' },
    rocket: { id: 'rocket', name: '火箭队巡逻兵', role: '林地侵入者', portrait: 'rogue/assets/objects/portraits/rocket.png' },
    giovanni: { id: 'giovanni', name: '坂木', role: '火箭队首领', portrait: 'rogue/assets/objects/portraits/giovanni.png' }
  });

  const DIALOGUES = Object.freeze({
    'intro-opening': {
      id: 'intro-opening',
      title: '迷雾降临之森',
      lines: [
        { speaker: 'oak', text: '白雾笼罩了常青林地！林中游荡着大量野生灵兽和遗落宝箱，还有许多宝可梦等待收服。' },
        { speaker: 'oak', text: '快选一只初始伙伴吧——进林地滑动摇杆就能自动放技能战斗，残血直接抛球收服带回营地！' }
      ]
    },
    'intro-after-starter': {
      id: 'intro-after-starter',
      title: '整备出发',
      lines: [
        { speaker: 'brock', text: '干脆利落！现在走向北门发光的「林地入口」，带它去林地大显身手吧！' }
      ]
    },
    'intro-returning': {
      id: 'intro-returning',
      title: '战地简报同步',
      lines: [
        { speaker: 'oak', text: '欢迎回来！我们刚为营地接入了「雾境调查主线」和实时任务罗盘，帮你标明下一步的关键目标。' },
        { speaker: 'oak', text: '之前的探索战绩都已经同步保留，点一点左上角追踪条就能继续推进或直接领取阶段奖励！' }
      ]
    },
    'field-first-enter': {
      id: 'field-first-enter',
      title: '踏入雾林',
      lines: [
        { speaker: 'oak', text: '【无线电】别着急，入口附近是安全区，可以先拖动左下角摇杆四处走走、熟悉视野与按键。' },
        { speaker: 'oak', text: '往前走靠近野生精灵时，伙伴会自动协助战斗；等对手血量降下来、脚下亮起金圈，点右下角「收服」就能把它收入队里！随时可安全回营，不会丢东西。' }
      ]
    },
    'field-first-loot': {
      id: 'field-first-loot',
      title: '首次收获',
      lines: [
        { speaker: 'brock', text: '【无线电】干得好！这次探索搜到的素材与抓到的伙伴都会完整保留，体力见底或想回营时点右上角「地图」就能随时安全返回！' }
      ]
    },
    'field-coast-unlock': {
      id: 'field-coast-unlock',
      title: '河岸信号上线',
      lines: [
        { speaker: 'misty', text: '【无线电】干得漂亮！你已经深入到海岸浅滩地带，我已经帮你点亮了「河岸接应点」的撤离信标。' },
        { speaker: 'misty', text: '这片区域的调查样本里经常能摸到稀有的战斗护符，如果背包还空着可以顺路搜搜看！' }
      ]
    },
    'field-rocket-meet': {
      id: 'field-rocket-meet',
      title: '林地拦截者',
      lines: [
        { speaker: 'rocket', text: '站住！这片雾林的遗迹样本已经被我们火箭队包场了，无关人员赶紧滚出常青林地！' },
        { speaker: 'rocket', text: '既然你不肯退让，就让你尝尝我们为坂木老大守卫巡逻区的厉害！' }
      ]
    },
    'field-summit-unlock': {
      id: 'field-summit-unlock',
      title: '山巅共鸣',
      lines: [
        { speaker: 'giovanni', text: '【截获频道】居然能突破外围的警戒来到山顶……不过古代核心的共鸣很快就要完成了，你阻止不了我们。' },
        { speaker: 'oak', text: '【无线电】别被他动摇！「山顶接应点」已经为你激活，稳住节奏，带着情报和战利品安全撤离！' }
      ]
    },
    'ch1-complete': {
      id: 'ch1-complete',
      title: '站稳脚跟',
      lines: [
        { speaker: 'oak', text: '太好了，第一次完整地从迷雾里安全撤离！这批材料正好能用来扩建营地。' },
        { speaker: 'nurse', text: '伙伴们辛苦啦！如果体力或招式 PP 消耗了，随时来诊所找我恢复，然后去建造「补给工坊」吧。' }
      ]
    },
    'ch2-complete': {
      id: 'ch2-complete',
      title: '补给线贯通',
      lines: [
        { speaker: 'brock', text: '工坊运转起来了！以后在营地就能自己合成伤药和精灵球，再也不用担心补给断档。' },
        { speaker: 'brock', text: '对了，小霞刚刚在深处河岸发现了异常信号，是时候捕捉更多野生伙伴，往深度 14 的海岸进发了！' }
      ]
    },
    'ch3-complete': {
      id: 'ch3-complete',
      title: '河岸的赠礼',
      lines: [
        { speaker: 'misty', text: '果然没看错你！既带着新伙伴平安归来，又成功激活了河岸信标。' },
        { speaker: 'misty', text: '这件护符送给你作为助力——出征前可以佩戴最多 2 件护符进场，不过切记：如果撤离失败，佩戴的护符也会遗失哦！' }
      ]
    },
    'ch4-complete': {
      id: 'ch4-complete',
      title: '截获加密频段',
      lines: [
        { speaker: 'brock', text: '火箭队巡逻队被你击溃了！我们从他们身上缴获了一份加密通讯记录……' },
        { speaker: 'oak', text: '发信人是火箭队首领坂木，信号源就在林地最北端深度 28 的山巅。去点亮山顶接应点并平安回来，揭开最后的谜团！' }
      ]
    },
    'ch5-complete': {
      id: 'ch5-complete',
      title: '迷雾终章 · 自由远征',
      lines: [
        { speaker: 'oak', text: '山顶的信标已经稳定运行！原来这片白雾源自古代遗迹的能量共鸣，多亏你一路摸清规律、击退了火箭队的图谋。' },
        { speaker: 'misty', text: '现在整片常青林地的三条撤离航线全部畅通了，营地的伙伴们都对你赞不绝口！' },
        { speaker: 'brock', text: '主线调查暂告一段落——接下来就去冲击更全的图鉴、收集全部 11 件传奇护符，创造属于你的最高纪录吧！' }
      ]
    }
  });

  function nearestPoint(expedition, filter) {
    if (!expedition || !Array.isArray(expedition.points)) return null;
    const pos = expedition.position || { x: 12, y: 33 };
    const candidates = expedition.points.filter(filter);
    if (!candidates.length) return null;
    candidates.sort((a, b) => (Math.abs(a.x - pos.x) + Math.abs(a.y - pos.y)) - (Math.abs(b.x - pos.x) + Math.abs(b.y - pos.y)));
    return candidates[0];
  }

  function bestUnlockedExit(expedition) {
    return nearestPoint(expedition, p => p.type === 'exit' && !p.locked) || { id: 'exit-base', label: '南侧接应点' };
  }

  const CHAPTERS = Object.freeze([
    {
      id: 'ch1-first-run',
      chapterLabel: '第1章',
      title: '初入雾林',
      summary: '进入常青林地搜寻物资，并从接应点成功撤离 1 次。',
      targetHint: '进入林地搜刮后安全撤离',
      progress(profile) {
        const cur = Math.min(1, profile.stats?.extractions || 0);
        return { cur, max: 1, done: cur >= 1 };
      },
      guideTarget(profile, expedition) {
        if (!expedition || expedition.settled) return { scene: 'base', pointId: 'gate', label: '前往林地入口' };
        if ((expedition.lootUnits || 0) === 0) {
          const lootPoi = nearestPoint(expedition, p => ['cache', 'supply', 'research'].includes(p.type) && !p.searched);
          if (lootPoi) return { scene: 'field', pointId: lootPoi.id, label: '搜索附近物资' };
        }
        const exit = bestUnlockedExit(expedition);
        return { scene: 'field', pointId: exit.id, label: '前往接应点撤离' };
      },
      rewards: { money: 300, materials: { scrap: 4, herb: 4 } },
      claimDialogueId: 'ch1-complete'
    },
    {
      id: 'ch2-build-camp',
      chapterLabel: '第2章',
      title: '营地筑基',
      summary: '在常青营地建造「补给工坊」，建立自己的补给生产线。',
      targetHint: '在营地建造补给工坊',
      progress(profile) {
        const cur = (profile.buildings?.workshop || 0) >= 1 ? 1 : 0;
        return { cur, max: 1, done: cur >= 1 };
      },
      guideTarget(profile, expedition) {
        if (expedition && !expedition.settled) {
          const exit = bestUnlockedExit(expedition);
          return { scene: 'field', pointId: exit.id, label: '撤离返回营地' };
        }
        return { scene: 'base', pointId: 'workshop', label: '前往补给工坊' };
      },
      rewards: { money: 400, materials: { crystal: 2 }, items: { greatball: 2 } },
      claimDialogueId: 'ch2-complete'
    },
    {
      id: 'ch3-partner-and-coast',
      chapterLabel: '第3章',
      title: '伙伴与河岸',
      summary: '在野外捕捉并带回至少 1 只新伙伴，且探索深度达到 14 激活河岸接应点。',
      targetHint: '带回 1 只新伙伴且深度达到 14',
      progress(profile, expedition) {
        const hasCapture = (profile.stats?.captures || 0) >= 1 || (profile.storage?.length || 0) >= 1;
        const depth = Math.max(profile.story?.maxDepthReached || 0, expedition && !expedition.settled ? (expedition.maxDepth || 0) : 0);
        const hasDepth = depth >= 14;
        const cur = (hasCapture ? 1 : 0) + (hasDepth ? 1 : 0);
        return { cur, max: 2, done: hasCapture && hasDepth };
      },
      guideTarget(profile, expedition) {
        if (!expedition || expedition.settled) return { scene: 'base', pointId: 'gate', label: '出征林地' };
        const hasCapture = (profile.stats?.captures || 0) >= 1 || (profile.storage?.length || 0) >= 1 || (expedition.cargo?.length || 0) >= 1;
        const depth = Math.max(profile.story?.maxDepthReached || 0, expedition.maxDepth || 0);
        if (depth < 14) return { scene: 'field', pointId: 'exit-ridge', label: '深入海岸线 (深度14)' };
        if (!hasCapture) {
          const nest = nearestPoint(expedition, p => p.type === 'nest' && !p.searched);
          if (nest) return { scene: 'field', pointId: nest.id, label: '捕捉野生宝可梦' };
        }
        const exit = bestUnlockedExit(expedition);
        return { scene: 'field', pointId: exit.id, label: '前往接应点撤离' };
      },
      rewards: { money: 500, relic: 'mystic-water' },
      claimDialogueId: 'ch3-complete'
    },
    {
      id: 'ch4-rocket-patrol',
      chapterLabel: '第4章',
      title: '截击火箭队',
      summary: '深入林地北部，在「火箭队巡逻区」击败守卫的火箭队。',
      targetHint: '击败林地中的火箭队巡逻队',
      progress(profile) {
        const cur = Math.min(1, profile.story?.elitesDefeated || 0);
        return { cur, max: 1, done: cur >= 1 };
      },
      guideTarget(profile, expedition) {
        if (!expedition || expedition.settled) return { scene: 'base', pointId: 'gate', label: '出征截击' };
        const elite = nearestPoint(expedition, p => p.type === 'elite' && !p.encounterDone);
        if (elite) return { scene: 'field', pointId: elite.id, label: '前往火箭队巡逻区' };
        const exit = bestUnlockedExit(expedition);
        return { scene: 'field', pointId: exit.id, label: '返回营地汇报' };
      },
      rewards: { money: 800, materials: { crystal: 3 }, items: { ultraball: 2 } },
      claimDialogueId: 'ch4-complete'
    },
    {
      id: 'ch5-summit-beacon',
      chapterLabel: '第5章',
      title: '山巅信标',
      summary: '深入林地至深度 28 激活「山顶接应点」，并完成一次安全撤离。',
      targetHint: '达到深度 28 并安全撤离',
      progress(profile, expedition) {
        const depth = Math.max(profile.story?.maxDepthReached || 0, expedition && !expedition.settled ? (expedition.maxDepth || 0) : 0);
        const cur = Math.min(28, depth);
        const done = (profile.story?.maxDepthReached || 0) >= 28 && (profile.stats?.extractions || 0) >= 1;
        return { cur, max: 28, done };
      },
      guideTarget(profile, expedition) {
        if (!expedition || expedition.settled) return { scene: 'base', pointId: 'gate', label: '向山顶进发' };
        return { scene: 'field', pointId: 'exit-deep', label: '前往山顶接应点' };
      },
      rewards: { money: 1500, relic: 'leftovers', fallbackRelics: ['focus-band', 'lucky-egg'] },
      claimDialogueId: 'ch5-complete'
    }
  ]);

  function defaultStory() {
    return { chapter: 0, claimed: [], seenEvents: [], maxDepthReached: 0, elitesDefeated: 0 };
  }

  function ensureStory(profile) {
    assert(profile && typeof profile === 'object' && !Array.isArray(profile), '营地存档无效。');
    const hasObj = profile.story && typeof profile.story === 'object' && !Array.isArray(profile.story);
    const raw = hasObj ? profile.story : {};
    const claimed = Array.isArray(raw.claimed) ? Array.from(new Set(raw.claimed.filter(x => typeof x === 'string'))) : [];
    const seenEvents = Array.isArray(raw.seenEvents) ? Array.from(new Set(raw.seenEvents.filter(x => typeof x === 'string'))) : [];
    const maxDepthReached = Number.isInteger(raw.maxDepthReached) && raw.maxDepthReached >= 0 ? raw.maxDepthReached : 0;
    const elitesDefeated = Number.isInteger(raw.elitesDefeated) && raw.elitesDefeated >= 0 ? raw.elitesDefeated : 0;
    const chapter = Number.isInteger(raw.chapter) && raw.chapter >= 0 ? Math.max(raw.chapter, claimed.length) : claimed.length;
    const target = hasObj ? profile.story : (profile.story = {});
    target.chapter = chapter;
    target.claimed = claimed;
    target.seenEvents = seenEvents;
    target.maxDepthReached = maxDepthReached;
    target.elitesDefeated = elitesDefeated;
    return target;
  }

  function currentChapter(profile) {
    const story = ensureStory(profile);
    for (let i = 0; i < CHAPTERS.length; i++) {
      if (!story.claimed.includes(CHAPTERS[i].id)) return { chapter: CHAPTERS[i], index: i };
    }
    return null;
  }

  function getQuestView(profile, expedition) {
    ensureStory(profile);
    const active = currentChapter(profile);
    if (!active) {
      return { chapter: null, index: CHAPTERS.length, total: CHAPTERS.length, progress: { cur: CHAPTERS.length, max: CHAPTERS.length, done: true }, canClaim: false, guide: null, allDone: true };
    }
    const { chapter, index } = active;
    const progress = chapter.progress(profile, expedition || null);
    const guide = chapter.guideTarget(profile, expedition || null);
    return {
      chapter,
      index,
      total: CHAPTERS.length,
      progress,
      canClaim: !!progress.done,
      guide,
      allDone: false
    };
  }

  function grantRelic(profile, preferred, fallbacks = []) {
    const ext = E();
    const relicCatalog = ext && ext.RELICS ? ext.RELICS : {};
    if (!Array.isArray(profile.relics)) profile.relics = [];
    const candidates = [preferred].concat(fallbacks || [], Object.keys(relicCatalog)).filter(Boolean);
    for (const id of candidates) {
      if (own(relicCatalog, id) && !profile.relics.includes(id)) {
        profile.relics.push(id);
        return { granted: id, name: relicCatalog[id].name, convertedMoney: 0 };
      }
    }
    profile.money += 250;
    return { granted: null, name: null, convertedMoney: 250 };
  }

  function claimChapter(profile, chapterId) {
    const active = currentChapter(profile);
    const story = ensureStory(profile);
    assert(active && active.chapter.id === chapterId, '当前没有可领取的该章节任务。');
    assert(!story.claimed.includes(chapterId), '该章节奖励已经领取过了。');
    const ch = active.chapter;
    const prog = ch.progress(profile, null);
    assert(prog.done, '章节目标尚未达成。');

    const rw = ch.rewards || {};
    const parts = [];
    if (rw.money) { profile.money += rw.money; parts.push(`¥${rw.money}`); }
    if (rw.materials) {
      const mNames = { scrap: '零件', crystal: '晶石', herb: '树果' };
      for (const [k, v] of Object.entries(rw.materials)) {
        if (v > 0) { profile.materials[k] = (profile.materials[k] || 0) + v; parts.push(`${mNames[k] || k}×${v}`); }
      }
    }
    if (rw.items) {
      const combatItems = C() && C().ITEMS ? C().ITEMS : {};
      for (const [k, v] of Object.entries(rw.items)) {
        if (v > 0) { profile.bag[k] = (profile.bag[k] || 0) + v; parts.push(`${combatItems[k]?.name || k}×${v}`); }
      }
    }
    if (rw.relic) {
      const res = grantRelic(profile, rw.relic, rw.fallbackRelics);
      if (res.granted) parts.push(`护符【${res.name}】`);
      else if (res.convertedMoney) parts.push(`折算资金 ¥${res.convertedMoney}`);
    }

    story.claimed.push(chapterId);
    story.chapter = Math.min(CHAPTERS.length, story.claimed.length);
    return {
      chapter: ch,
      rewardSummary: parts.join(' · '),
      dialogue: getDialogue(ch.claimDialogueId)
    };
  }

  function hasSeenEvent(profile, eventId) {
    const story = ensureStory(profile);
    return story.seenEvents.includes(eventId);
  }

  function markEventSeen(profile, eventId) {
    assert(typeof eventId === 'string' && eventId.length > 0 && eventId.length <= 80, '剧情事件标识无效。');
    const story = ensureStory(profile);
    if (!story.seenEvents.includes(eventId)) story.seenEvents.push(eventId);
    return story;
  }

  function getDialogue(eventId) {
    const dlg = DIALOGUES[eventId];
    if (!dlg) return null;
    return {
      id: dlg.id,
      title: dlg.title,
      lines: dlg.lines.map(line => {
        const actor = CAST[line.speaker] || CAST.oak;
        return {
          speaker: actor.id,
          name: actor.name,
          role: actor.role,
          portrait: actor.portrait,
          text: line.text
        };
      })
    };
  }

  const api = Object.freeze({
    CAST,
    CHAPTERS,
    DIALOGUES,
    defaultStory,
    ensureStory,
    currentChapter,
    getQuestView,
    claimChapter,
    hasSeenEvent,
    markEventSeen,
    getDialogue
  });

  root.MistStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
