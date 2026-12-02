# 玩法与逻辑手册（GAMEPLAY.md）

> 面向通读代码前的读者（人或 AI）。目标是把「这个游戏现在怎么玩、规则写在哪、公式和常量是多少、有哪些坑」一次讲清。
> 所有数字和公式都来自代码本身（核对日期 2026-12-01），括号里标注了出处模块与函数名，方便对照源码。
> 玩法向的简短说明见 [README.md](README.md)；素材来源与许可见 [rogue/ASSETS.md](rogue/ASSETS.md)。

## 目录

1. [项目概览](#1-项目概览)
2. [文件地图与加载顺序](#2-文件地图与加载顺序)
3. [当前主线：搜打撤 + 营地经营](#3-当前主线搜打撤--营地经营)
4. [共享战斗规则（rogue/combat.js）](#4-共享战斗规则roguecombatjs)
5. [搜打撤规则（rogue/extraction.js）](#5-搜打撤规则rogueextractionjs)
6. [营地经营规则（rogue/management.js）](#6-营地经营规则roguemanagementjs)
7. [控制器与界面（rogue/extraction-app.js）](#7-控制器与界面rogueextraction-appjs)
8. [场景层（rogue/world-hd.js）](#8-场景层rogueworld-hdjs)
9. [表现层：特效与音频](#9-表现层特效与音频)
10. [数据与素材](#10-数据与素材)
11. [存档](#11-存档)
12. [测试](#12-测试)
13. [已知限制、不一致与待决事项](#13-已知限制不一致与待决事项)
14. [改动约定](#14-改动约定)

---

## 1. 项目概览

本地单人宝可梦同人像素游戏（**搜打撤 + 营地经营**，常青营地 / 常青林地），无构建步骤、无第三方依赖、无网络请求，用 `<script>` 直接加载 IIFE 模块，模块之间通过全局变量通信。

- 唯一入口：`index.html`
- 规则模块：`rogue/extraction.js`、`rogue/management.js`、`rogue/combat.js`
- 存档键：`mistbound_extraction_v1`

三条贯穿全部代码的设计约定：

- **规则层不依赖 DOM。** `combat.js`、`extraction.js`、`management.js` 都能在 Node 里 `require`，测试直接跑它们。
- **随机数可注入。** 规则函数接收 `rng` 或在存档里保存 `rngState`，同一种子 + 同一操作序列必然得到同一结果。表现层（特效）的随机数是独立的，不影响规则。
- **公开函数用 `assert` 自校验，失败即抛错且不留下半截修改。** 所有校验失败都是中文 `Error`，控制器捕获后直接当 toast 文案显示。

## 2. 文件地图与加载顺序

```
Hollowmist/
├─ index.html               唯一入口（搜打撤 + 营地经营）
├─ manifest.webmanifest     PWA 清单
├─ README.md / GAMEPLAY.md
├─ rogue/                   全部源码与素材
│  ├─ data.js               → 全局 ROGUE_DATA：207 只精灵、14 位初始伙伴、来源清单
│  ├─ combat.js             → 全局 RogueCombat：属性、招式、道具、战斗规则
│  ├─ extraction.js         → 全局 PokemonExtraction（别名 Extraction）：搜打撤规则 + 存档校验
│  ├─ management.js         → 全局 BaseManagement（别名 PokemonBase）：营地经营规则
│  ├─ story.js              → 全局 MistStory：5 章主线剧情、对话与目标追踪规则
│  ├─ audio.js              → 全局 RogueAudio：WebAudio 合成音乐与音效
│  ├─ effects.js            → 全局 MistFX：战斗特效（只读事件、不改数据）
│  ├─ world-hd.js           → 全局 MistWorld：营地/林地像素场景、移动、镜头、光照
│  ├─ extraction-app.js     → 控制器（IIFE，不导出；挂 window.ExpeditionGame 供调试）
│  ├─ style.css             → 基础样式（弹窗、按钮、战斗、图鉴）
│  ├─ extraction.css        → 专用样式（HUD、场景、面板、响应式）
│  └─ assets/               → 离线素材，见第 10 节
├─ tests/                   Node 内置测试，4 个文件
├─ tools/fetch-rogue-assets.py   素材下载脚本
└─ screenshots/             开发过程截图
```

**加载顺序**

`index.html`：`data → combat → extraction → management → story → audio → effects → world-hd → extraction-app`

依赖方向是单向的：控制器 → 场景/特效/音频 → 规则 → 数据。规则层不会反向引用界面。

**调试入口**：主线在浏览器控制台里可用 `ExpeditionGame.state`（只读 getter，返回 `{profile, expedition, settings}`）、`ExpeditionGame.world`（场景实例）、`ExpeditionGame.render()`、`ExpeditionGame.dispatch(action, data)`。规则对象被 `Object.freeze`，不能替换其方法。

## 3. 当前主线：搜打撤 + 营地经营

### 3.1 核心循环

```
 营地（常青营地）                      林地（常青林地，24×36 格）
 ┌──────────────────┐                ┌────────────────────────────┐
 │ 选伙伴(最多3只)   │   出发          │ 行走：威胁 +1/步，揭开周围  │
 │ 带补给(≤容量)     │ ─────────────▶ │ 搜索点位：战利品入"未入库"  │
 │                  │                │ 遭遇：野生 / 火箭队         │
 │ 治疗 / 建造 /    │ ◀───────────── │ 捕捉：占 3 格容量          │
 │ 制作 / 训练 /    │   按住撤离 3 秒 │ 越深：敌人越强、回报越高    │
 │ 种植 / 采购       │                │ 全队倒下 = 失败            │
 └──────────────────┘                └────────────────────────────┘
      ▲         │
      │ 成功撤离 │ 入库金币/材料/道具/新伙伴
      └─────────┘   失败则全部丢失，出战伙伴以 20% 体力、重伤状态回营地
```

关键体验是**「这趟已经装了多少，还要不要往里走」**：战利品只有成功撤离才真正属于玩家；威胁值随行动上涨，让停留有代价；三个接应点按探索深度解锁，越深的接应点离高价值区域越近。

### 3.2 一局的完整流程

1. **选初始伙伴**（只能一次）：妙蛙种子 / 小火龙 / 杰尼龟，Lv.8。初始资金 ¥1000。
2. **营地**：在全屏地图里走动。诊所、仓库、药圃初始已建 Lv.1；工坊、训练场需建造。
3. **出发**：走到「林地入口」→ 面板里勾选 1–3 只健康且没在干活的伙伴，调整携带补给 → 进入林地。
4. **林地**：出生在南侧接应点正上方 (12, 33)。地图北深南浅，深度 = 34 − y。
5. **搜索与战斗**：靠近点位交互；步行有概率遭遇。赢得战斗得赏金、全队 +1 级；野生精灵可捕捉。
6. **撤离**：站上已解锁的接应点，按住撤离按钮 3 秒。中途松开可取消。撤离过程中不会有新遭遇。
7. **结算**：成功 → 入库；失败（全队倒下，或设置里主动放弃）→ 丢失未入库收获。
8. **经营**：用带回的资源建造、制作、训练、治疗，准备下一趟。

---

## 4. 共享战斗规则（rogue/combat.js）

导出：`TYPES, MOVES, ITEMS, createMon, start, act, stats, effectiveness, heal, levelUp`。战斗对象 `battle` 是纯数据，`act(battle, command, rng)` 推进一步并返回**事件列表**，界面按事件播放。

### 4.1 属性与克制

18 个属性，`CHART` 只列出非 1 倍的组合，其余默认 1 倍，双属性相乘。克制表与正作一致（例如电对地面 0、幽灵对一般 0、龙对妖精 0）。

### 4.2 宝可梦数据模型（`createMon`）

```js
{ uid, id, name, types[], level, exp: level³,
  ivs[6],               // 个体值，随机 0–15
  moves: [{id, pp, maxPp}],  // 1–4 个
  hp, maxHp,
  status, sleepTurns,   // 持久异常
  stages{atk,def,spa,spd,spe,acc,eva},  // 能力阶段 −6…6
  confusionTurns, flinched, protected, protectStreak, toxic, toxicTurns }  // 易失状态
```

`uid` 格式 `{speciesId}-{rand36}-{rand36}`，是存档里伙伴的唯一身份，队伍、仓库、出战名单、任务全部靠它关联。

### 4.3 能力值（`stats`）

无努力值、无性格、无特性。

```
HP  = floor((2 × 种族值 + IV) × 等级 / 100) + 等级 + 10
其余 = floor((2 × 种族值 + IV) × 等级 / 100) + 5
```

`base` 的顺序为 `[hp, atk, def, spa, spd, spe]`（注意项目里 `spd` 是特防，`spe` 是速度）。

### 4.4 招式习得（`learnset` / `moveSlots`）

**不是官方招式表**，是按属性自动合成的：

- 候选 = 与该精灵任一属性相同的招式 + 撞击 + 守住，且 `learnLevel ≤ 当前等级`。
- 取攻击招式中 `learnLevel` 最高的 3 个 + 变化招式中最高的 1 个（没有变化招式时取 4 个攻击招式）。
- 升级时重新计算整套招式；仍在名单里的旧招式保留剩余 PP，新招式满 PP，并产生「学会了 X」事件。**玩家不能自选招式。**

### 4.5 道具（`ITEMS`）

| id | 名称 | 价格 | kind | 效果 |
|---|---|---|---|---|
| potion | 伤药 | 200 | heal | 回复 20 |
| superpotion | 好伤药 | 600 | heal | 回复 60 |
| revive | 活力碎片 | 1200 | revive | 倒下的伙伴回复一半体力并清异常 |
| fullheal | 万灵药 | 400 | cure | 清除异常状态与混乱 |
| ether | PP多项小补剂 | 500 | pp | 每个招式回复 10 PP |
| ball | 精灵球 | 200 | ball | 捕捉倍率 1 |
| greatball | 超级球 | 500 | ball | 倍率 1.5 |
| ultraball | 高级球 | 1000 | ball | 倍率 2 |

「没有效果」的使用会被拒绝（满血用伤药、没异常用万灵药等），战斗内外都一样。

### 4.6 战斗状态机

```
phase: command ──(指令)──▶ 一回合 ──▶ command
          │                              │
          ├─ 我方上场者倒下且还有替补 ──▶ switch（强制，只能下达 switch）
          └─ 终局：won / lost / caught / escaped（终局后任何指令返回空列表）
```

- `kind`：`wild`（可捕捉、可逃跑）| `trainer`（都不可）| `boss`（可捕捉需显式 `catchable: true`，不可逃跑）。
- **指令类型** `command.type`：`move{index}`、`switch{index}`、`item{item, target}`、`ball{ball}`、`run`。
- 非攻击指令（换人 / 道具 / 球 / 逃跑）**后对方都会行动一次**；换人先于对方行动。
- **出手顺序**：先比招式优先度，再比速度（麻痹减半），相同则各 50%。
- 全部招式 PP 为 0 时自动使用「挣扎」（威力 50、无属性、损失最大体力 1/4）。

### 4.7 伤害公式（`estimateDamage`）

```
基础 = (floor((2×等级/5 + 2) × 威力 × 攻 / 防) / 50 + 2)
     × 属性克制 × 本系加成 1.5（变化招式与挣扎不加）
     × 遗物加成（仅三幕路线，主线 relics 恒为空）
最终 = floor(基础 × 随机 0.85–1.00 × 要害 1.5)，至少 1
```

- 物理 = 攻击/防御，特殊 = 特攻/特防；要害忽略对攻击者不利的阶段、对防守者有利的阶段。
- **要害率**：普通 1/24，高要害招式（飞叶快刀、尖石攻击）1/8，冰息必定要害。
- 命中判定：`准确率 × 命中阶段 / 闪避阶段`。准确率为 0 的招式（自我强化、守住、撞击等）不判定；带准确率的变化招式（催眠粉 75、鬼火 85、电磁波 90）照常判定。
- 守住能挡住**一切以对方为目标的招式**，包括变化招式；只有挣扎和无视目标的自益招式不受影响。
- 克制为 0 时直接「没有效果」（变化招式里只有电磁波会被电对地面的免疫挡下，其余异常招式的免疫在施加时判定）。效果绝佳 / 不佳会出提示文本。

### 4.8 状态、阶段与回合末

| 项目 | 规则 |
|---|---|
| 中毒 | 每回合损失最大体力 1/8；剧毒为 `回合数/16`，逐回合递增。毒、钢属性免疫 |
| 灼伤 | 每回合 1/16，攻击减半。火属性免疫 |
| 麻痹 | 25% 无法行动，速度减半。电属性免疫 |
| 睡眠 | 1–3 回合（睡觉招式固定 2 回合），醒来当回合可行动 |
| 冰冻 | 每回合 20% 解冻，解冻当回合可行动。冰属性免疫 |
| 混乱（易失） | 2–4 回合，1/3 概率打自己（威力 40 的无属性物理伤害） |
| 畏缩（易失） | 本回合后手时无法行动，回合末清除 |
| 守住（易失） | 连续使用成功率 1/3^(n−1)；换人、道具、球、逃跑都会重置连击 |
| 能力阶段 | n ≥ 0：`(2+n)/2`；n < 0：`2/(2−n)`；命中/闪避基数为 3 |
| 同一目标 | 只能有一种持久异常；已有异常时新的异常招式无效 |

回合结束时依次结算：双方异常伤害 → 吃剩的东西回血（仅三幕）→ 宣告倒下 → 清除守住/畏缩 → 判断终局 → 对方自动换下一只 → 我方倒下则进入强制换人。

### 4.9 捕捉与逃跑

```
捕捉率 = clamp( (3×maxHp − 2×hp) / (3×maxHp) × (种族捕捉率/255) × 球倍率 × 状态加权, 0, 1 )
状态加权：睡眠 / 冰冻 2.0，其他异常 1.5
逃跑率 = clamp( 0.4 + 0.25 × 我方速度/对方速度 + 0.1 × 已尝试次数, 0.1, 1 )
```

捕捉成功 → `battle.phase = 'caught'`，`battle.caught` 指向被捕捉者，**不加入队伍**；是否入队由上层模式决定（主线进「救援箱」，三幕路线处理满队替换）。

### 4.10 敌方 AI（`chooseEnemy`）

对每个有 PP 的招式打分取最高，同分随机：

| 类别 | 评分 |
|---|---|
| 攻击招式 | 预估伤害 × 命中率；能击倒 +100 + 优先度×10；吸血招式且自身 <60% ×1.4；反伤招式且自身 <25% ×0.5 |
| 自我回复 | 自身 <55% 时 = 缺失体力，否则 −5 |
| 异常招式 | 对方可被施加时 18，否则 −5 |
| 混乱 | 对方未混乱时 14 |
| 自我强化 | 有任一项未 +2 时 15 |
| 守住 | 对方中毒/灼伤时 16/(连击+1)，否则 3 |

AI 只看当前回合，不预判换人。

### 4.11 升级与进化（`levelUp`）

- `levelUp(mon, levels, rng)`：等级直接相加（上限 100），`exp = level³` 仅作记录。**没有经验值公式**，升级由上层模式直接给。
- 进化：遍历 `species.evolutions`，取第一个 `level ≤ 新等级` 的分支；**多分支进化永远走数据里的第一项**（伊布固定进化为第一分支，奇鲁莉安 30 级进化为沙奈朵而非艾路雷朵）。可连续进化。
- 升级后重算最大体力，存活的伙伴当前体力等量增加；倒下的保持 0。
- 石头、交换等特殊条件在数据里已换算成等级门槛。

### 4.12 事件流（界面播放的依据）

| type | 含义 | 附加字段 |
|---|---|---|
| `attack` | 使用招式 | `moveId, moveType, target, uid, targetUid, side` |
| `damage` | 扣血 | `amount, target, uid, critical, effectiveness, source`，反伤带 `recoil` |
| `heal` | 回血 | `amount, target/targetIndex, uid` |
| `faint` | 倒下 | `target, uid` |
| `status` | 异常 / 能力变化 / 混乱 | `status`（为 `null` 表示解除），`stat, amount` |
| `switch` | 换人 | `side, index, uid, id` |
| `capture` | 投球结果 | `success, ball, id` |
| `text` | 纯文字 | `evolution, moveId` 等 |

事件是「规则已经算完」的结果流：`fight()` 先把整回合算出，再按事件逐条播放并同步一个战前快照里的 HP，所以**刷新页面不会丢失战斗结果**。

### 4.13 遗物（仅三幕路线使用）

`battle.relics` 支持的 id：`charcoal / mystic-water / miracle-seed / magnet / silk-scarf`（对应属性伤害 ×1.2）、`scope-lens`（要害率提升）、`shell-bell`（造成伤害的 1/8 回血）、`leftovers`（每回合 1/16）、`focus-band`（每场一次撑住致命一击）、`quick-claw`（20% 提升优先级）。主线 `start()` 时传 `relics: []`，这些全部不生效。

---

## 5. 搜打撤规则（rogue/extraction.js）

导出（`PokemonExtraction`）：`createProfile, chooseStarter, createExpedition(别名 deploy), move, interact, search, extract, combatAction, resolveCapture, returnToBase, useItem, healAtBase, buyItem, upgradeBase, validateSave, serialize, deserialize, random, capacity, cargoUsed` 及常量 `MAP_SIZE, TILE_TYPES, UPGRADES, STARTERS, CARRY_CAPACITY`。

> `healAtBase` 与 `upgradeBase` 是旧接口，**主线控制器不调用**（治疗和升级走 `management.js`），只有测试覆盖。`buyItem` 仍在用。

### 5.1 常量

| 常量 | 值 |
|---|---|
| 地图 | 24 × 36 格，每格 16 px |
| 地形 | `.` 草地（可走）、`,` 小径（可走）、`#` 岩壁（不可）、`~` 水域（不可） |
| 行动阶段 `phase` | `field` 探索 → `battle` 战斗 → `capture` 捕捉抉择；终态 `extracted` / `lost` |
| 点位类型 | `cache` 物资箱、`supply` 补给点、`research` 样本、`nest` 踪迹、`elite` 火箭队、`exit` 接应点 |
| 初始携带容量 | 12，物资仓库每升一级 +4（最高 20） |
| 起始位置 | (12, 33)，即南侧接应点上方一格 |

### 5.2 营地档案 `profile`（`createProfile`）

```
version 1, starterChosen, money 1000
roster[]        队伍里的伙伴（营地里能跟着走的）
storage[]       仓库里的伙伴
bag{}           营地道具库存：伤药8 好伤药2 活力碎片2 万灵药2 PP补剂2 精灵球12 超级球3 高级球1
materials{}     scrap 零件8, crystal 晶石2, herb 树果6
buildings{}     clinic 1, storage 1, garden 1, workshop 0, training 0
upgrades{}      cargo 0, infirmary 0（由 buildings 派生，见 15 节）
seen[] / caught[]  图鉴：遇见 / 带回
jobs[]          制作与训练任务账本（≤200 条）
workers{}       驻守分配，目前只有 workers.garden
production / productionAccrued / productionRates   药圃计时
campPosition    营地里站立位置 (12, 18)
activeExpeditionId / deployedUids / activeOriginUids   进行中的行动引用
stats{}         出征/撤离/失败/战斗/捕捉/战利品价值/步数（只累加，界面不展示）
```

### 5.3 地图生成（`makeField`）

- **随机地形**：非边界格各掷一次：`<7%` 水域，`<17%` 岩壁，其余草地；四周一圈岩壁。
- **主干道**：x = 11…13 三列贯通南北（y 1…34）。
- **点位布局基本固定**：y 坐标写死，x 只有 ±1 的随机抖动（第一个除外）。每个点位有一行横向小径连到主干道，并带 3 格竖向小径。因此所有点位**由构造保证可达**，随机性来自地形和后续 RNG。

| 点位 | 坐标 (x, y) | 深度 |
|---|---|---|
| 南侧接应点 `exit-base` | (12, 34) | 0，初始开放 |
| 遗留物资箱 | (12, 31) | 3 |
| 医疗补给点 | (9, 29) | 5 |
| 宝可梦踪迹 | (18, 28) | 6 |
| 遗留物资箱 | (15, 26) | 8 |
| 调查样本 | (6, 24) | 10 |
| 宝可梦踪迹 | (18, 23) | 11 |
| 遗留物资箱 | (3, 20) | 14 |
| 河岸接应点 `exit-ridge` | (3, 18) | 16，深度 ≥14 开放 |
| 医疗补给点 | (17, 17) | 17 |
| 宝可梦踪迹 | (7, 15) | 19 |
| 火箭队巡逻区 | (19, 12) | 22 |
| 调查样本 | (4, 10) | 24 |
| 遗留物资箱 | (13, 8) | 26 |
| 宝可梦踪迹 | (16, 5) | 29 |
| 山顶接应点 `exit-deep` | (20, 3) | 31，深度 ≥28 开放 |

- **种子**：`createExpedition({seed})` 接受 1–128 字符的种子，`rngState = hash(seed)`，之后用 mulberry32 风格的 RNG（`random(expedition)`）。`rngState` 存进存档，所以战斗、遭遇、战利品全部可复现。界面里种子固定为 `'FIELD-' + 当前时间36进制`，**玩家无法输入种子**。

### 5.4 探索、深度、威胁（`reveal`）

- 每走一步 / 搜索一次，把周围 7×7 格加入 `explored`（**只记录不渲染**，场景没有战争迷雾），曼哈顿距离 ≤3 的点位标记 `discovered`。
- **深度** `maxDepth = max(maxDepth, 34 − y)`，只增不减。用来解锁接应点、决定生物群系、敌人等级和过滤精灵。
- **威胁** 每步 +1，每次搜索 +4，上限 100。只增不减，影响遭遇率和敌人等级。

### 5.5 遭遇（`beginEncounter`）

```
步行遭遇率/步 = 2.5% + 威胁 × 0.06%（威胁 100 时 8.5%）
条件：不在接应点上、深度 ≥5、距上次遭遇 ≥5 步
搜索遭遇：踪迹/火箭队点位必定遭遇；其他点位在深度 ≥8 时 10% + 威胁 × 0.1%

敌人等级 = clamp( floor(队伍平均等级 − 2 + 深度/5 + 威胁/25 + 精英加成3), 3, 100 )
```

- **生物群系**按深度：`<12` 森林、`<24` 海岸、其余山顶。
- **精灵池**：非传说、属该群系；等级 <30 时只取一阶（等级 ≥16 起含二阶）；深度 <10 另要求捕捉率 ≥90 且种族值总和 ≤400。踪迹点位在深度 ≥24 时有 12% 改为传说精灵池。池为空则退回任意一阶。
- **火箭队巡逻区**是训练家战：固定阿柏蛇 (23) 与瓦斯弹 (109) 两只（等级、等级+1），不可捕捉、不可逃跑，胜利赏金更高。
- 敌人 `uid` 形如 `{行动id}:enc-{次数}-{序号}:...`，并立刻写入图鉴「遇见」。

### 5.6 战斗结算（`combatAction`）

`combatAction` 先调用 `RogueCombat.act`，若战斗进入终态则一次性结算（`extractionSettled` 防重复）：

| 结果 | 处理 |
|---|---|
| 胜利 / 捕捉成功 | 赏金 = 20 + Σ(敌人等级 × 4) 进未入库；**全队每只 +1 级**（含未出场、已倒下的）；回到探索 |
| 捕捉成功 | 额外进入 `capture` 阶段，玩家选「带上它（占 3 格）」或「放归」 |
| 逃跑成功 | 回到探索，无赏金 |
| 全队倒下 | 直接按失败结算，行动结束 |

### 5.7 战利品与容量

| 点位 | 金币 | 材料 | 道具 |
|---|---|---|---|
| 物资箱 `cache` | 45 + 深度×4 + 随机 0–39 | 零件 1–2；深度 >20 时 50% 晶石 1，否则树果 1 | — |
| 补给点 `supply` | 20 + 深度×2 | 树果 1 | 伤药/精灵球/好伤药/PP补剂 之一 ×2（深度 ≥15 为 ×3） |
| 样本 `research` | 50 + 深度×3 | 零件 1；晶石 深度 >18 ? 2 : 1 | — |

```
容量占用 = 已搜刮的战利品位点数（物资箱 / 补给点 / 样本各计 1）+ 救援箱里的伙伴数 × 3
```

容量满时不能再搜带战利品的点位，捕捉到的伙伴只能放归。赏金不占容量，踪迹与火箭队点位本身也不占。

出发面板默认携带：伤药 2、精灵球 5、超级球 1、PP补剂 1、活力碎片 1（共 10 件），可增减但不能超过容量和营地库存。

### 5.8 撤离与结算（`extract` / `settle`）

- 撤离条件：站在**已解锁**的接应点上，且界面按住 ≥3000 ms（规则层只校验 `holdMs`）。
- `settle` 是原子的，且成功、失败都把**没用完的携带补给**退回营地仓库。

| | 成功 | 失败 |
|---|---|---|
| 未入库金币/材料/道具 | 入库 | 全部丢失 |
| 救援箱伙伴 | 治疗后进 `storage`，登记「带回」 | 丢失 |
| 出战伙伴 | 保留当前等级/体力/PP，清能力阶段等易失状态 | 体力 = max(1, 20% 上限)，清异常，标记 `wounded` 重伤 |
| 统计 | extractions、captures、lootValue +1 / 累加 | failures +1 |

失败触发方式只有两种：战斗全队倒下（自动），或在设置里「放弃本次探索」（需确认）。

### 5.9 道具使用与采购

- 野外用道具走 `applyItem(expedition.bag, expedition.party, …)`，营地用走 `profile.bag` 和全部伙伴。效果与 4.5 一致，精灵球只能在战斗里用。
- `buyItem` 单价 × 数量（1–99），营地专用，行动期间不能买。

### 5.10 存档校验（`validateSave`）

`deserialize` 会拒绝：未知字段原型污染键、版本不是 1、重复 `uid`、体力/PP/阶段越界、背包「欠债」、出战名单与行动不一致、容量与内容不符、正在进行的行动缺少战斗记录等。任何一项失败整个存档作废，不做部分修复。

---

## 6. 营地经营规则（rogue/management.js）

导出（`BaseManagement`）：`BUILDINGS, RECIPES, build, upgrade, assignWorker, production, collect, craft, train, jobs, collectJob, heal, ensureProfile, isAssigned`。

设计要点：

- **时间由调用方传入**（默认 `Date.now()`），模块自己不读时钟，测试可完全确定性。
- 所有修改先在一份**分离的草稿** `stateFor()` 上进行，校验通过才 `commit` 回 `profile`，所以非法操作不会留下半截扣费。
- **行动进行中禁止一切经营操作**（`baseState` 断言 `!activeExpeditionId`），但预览类（`production`、`jobs`）照常可用。
- 正在驻守或训练中的伙伴视为「忙碌」（`isAssigned`），不能出征。

### 6.1 建筑

| id | 名称 | Lv1 建造 | Lv2 | Lv3 | 效果 |
|---|---|---|---|---|---|
| clinic | 宝可梦诊所 | 初始 Lv1 | 350金 6零件 2晶石 | 600金 10零件 3晶石 | 治疗费 Lv1/2/3 = 50/40/30 每只 |
| storage | 物资仓库 | 初始 Lv1 | 300金 6零件 1晶石 | 550金 10零件 3晶石 | 携带容量 12/16/20 |
| garden | 树果药圃 | 初始 Lv1 | 250金 4零件 1晶石 | 450金 8零件 2晶石 | 每分钟产 2/4/6 树果 |
| workshop | 补给工坊 | 200金 4零件 1晶石 | 350金 6零件 2晶石 | 600金 10零件 3晶石 | 同时进行 1/2/3 项制作 |
| training | 伙伴训练场 | 200金 4零件 1晶石 | 350金 6零件 2晶石 | 600金 10零件 3晶石 | 训练 +1 级；Lv3 起 +2 级 |

最高 3 级。诊所和仓库的升级同时同步到 `profile.upgrades.infirmary / cargo`。

### 6.2 药圃生产

```
速率（树果/分钟） = 药圃等级 × 2 × (驻守伙伴为草属性 ? 1.5 : 1)
未领取上限        = 6 + 等级 × 6   （超出部分直接丢弃，不能再收）
```

- 用 `production.garden`（上次结算时间）+ `productionAccrued.garden`（零头）连续累积，**离线也在产**，上限封顶。
- 改变速率的操作（升级、换驻守）先把旧速率下的产量结算进去，新速率只对之后生效。
- **系统时钟回拨**时不产出、不能收取、不能改驻守，等时钟追上为止。

### 6.3 工坊配方

| 配方 | 产物 | 耗时 | 成本 |
|---|---|---|---|
| potion | 伤药 ×1 | 30 秒 | 树果 2 + 零件 1 |
| ball | 精灵球 ×1 | 30 秒 | 零件 2 |
| superpotion | 好伤药 ×1 | 60 秒 | 树果 4 + 晶石 1 |
| greatball | 超级球 ×1 | 60 秒 | 零件 3 + 晶石 1 |

材料在排队时一次扣清；完成但未领取的任务继续占用工位。

### 6.4 训练场

- 每次 ¥100 + 树果 2，60 秒，+1 级（训练场 Lv3 起 +2 级，不超过 100 级）。**全局同一时间只能有一个训练任务。**
- 对象必须健康、在营地、未忙碌；排队前先用 `levelUp` 预演一遍，进化数据有问题就不收费。
- 领取时真正升级，可触发进化（走第一分支），新形态写入图鉴「带回」。

### 6.5 诊所治疗（`heal`）

```
每只费用 = max(10, round(50 × (1 − 0.2 × (诊所等级 − 1))))
只对"需要治疗"的伙伴收费：缺体力 / 有异常 / 重伤标记 / 缺 PP
远征中的伙伴不参与
```

治疗恢复全部体力、异常、PP，并清除行动失败留下的 `wounded` 标记。

### 6.6 任务账本

- 任务类型 `craft` / `train`，id 形如 `base-{时间36进制}-{计数36进制}`，全局计数器同时写进 `jobCounter` 和 `managementJobCounter`。
- 账本上限 200 条；超出时淘汰最早的**已领取**任务，未领取的不会被挤掉。
- `jobs()` 返回带 `ready / progress / remainingMs` 的只读视图。

---

## 7. 控制器与界面（rogue/extraction-app.js）

单文件 IIFE，负责：状态持有、输入、所有面板的 HTML 字符串模板、战斗播放、存档、设置。没有框架，所有面板都是「拼 HTML 字符串 → 写进 `#overlays` → 事件委托 `[data-action]`」。

### 7.1 全局状态

```js
state = { profile, expedition, settings: {music, sound, speed: 1|2|3, reducedMotion} }
modal    当前面板 {type, forced?, ...data}
busy     播放战斗 / 搜索动画期间为 true，屏蔽其他操作
playback 战斗播放用的"指令前快照"
world    MistWorld 场景实例
holding  撤离按住状态 {id, started, timer}
```

`field()` = 行动处于 `field / battle / capture` 任一阶段。`activeParty()` 在野外取行动队伍，在营地取 `roster`。

### 7.2 屏幕与面板

`document.body.dataset.screen` ∈ `base`（营地）| `field`（林地）| `battle`（战斗，此时 `#world` 隐藏）。

| 面板 type | 内容 | 触发 |
|---|---|---|
| `starter` | 选初始伙伴 | 首次进入，强制 |
| `deploy` | 选伙伴、调补给、进入林地 | 走到林地入口 |
| `building` | 单个设施：建造/升级/配方/训练/治疗/驻守/领取 | 营地点建筑 |
| `buildings` | 设施总览 | 工具栏「建造」 |
| `point` | 野外出发现场 | 靠近点位交互 |
| `extract` | 按住撤离 | 站上接应点 |
| `exit-guide` | 三个接应点状态与坐标 | 工具栏「撤离」 |
| `capture` | 带上 / 放归 | 捕捉成功，强制 |
| `result` | 成功 / 失败结算 | 行动结束，强制 |
| `party` / `switch` / `inspect-mon` | 队伍、强制换人、个体详情 | 工具栏 / 战斗 |
| `bag` / `balls` / `item-target` | 行囊、选球、选目标 | 工具栏 / 战斗 |
| `battle-log` | 最近 50 条战斗文本 | 战斗中「战报」 |
| `dex` | 图鉴（搜索名称或编号） | 工具栏 |
| `missions` | 营地手册（静态说明文字，**没有任务系统**） | 工具栏 |
| `settings` | 开关、战斗速度、保存/导出/导入/恢复、放弃行动 | 工具栏 |
| `confirm` | 通用确认 | 恢复备份、放弃行动 |

### 7.3 动作表（`dispatch`）

| 分组 | `data-action` |
|---|---|
| 流程 | `starter` `deploy` `search` `keep-capture` `release-capture` `return-base` `abort-confirm` → `abort` |
| 战斗 | `move` `switch` `switch-menu` `throw` `flee` `use-item` `item-target` `inspect-mon` `battle-log` |
| 移动 | `step`（虚拟方向键）`interact-near` |
| 经营 | `build` `upgrade` `harvest` `worker` `unassign` `craft` `train` `collect-job` `heal-base` `buy` `building-info` |
| 面板 | `party` `bag` `balls` `dex` `buildings` `missions` `settings` `exit-guide` `close` `select-mon` `carry` |
| 存档 | `save` `export` `restore` → `import-confirm` |
| 其他 | `fullscreen` |

任何动作抛错都被捕获并 toast 显示错误文案；`busy` 时除 `battle-log`、`close` 外全部忽略。

### 7.4 输入

| 输入 | 行为 |
|---|---|
| 方向键 / WASD | 移动，按住连续走；同时按多个取最后按下的；失焦或页面隐藏自动停 |
| 虚拟方向键 | `pointerdown` 开始、`pointerup` 结束，带指针捕获；按过方向键后 600 ms 内忽略其合成 click |
| 点击地面 | 场景层把点击位置换算成格坐标，BFS 寻路走过去（不可达时提示「这里无法到达」） |
| 点击地点图标 | 自动走到旁边（接应点则走上去） |
| `Enter` / `E` | 与身边点位交互 |
| 战斗中 `1`–`4` | 选择招式 |
| `Enter` / 空格（撤离按钮聚焦时） | 键盘按住撤离 |
| `Esc` | 关闭非强制面板 |
| `Tab` | 面板内焦点循环 |

### 7.5 战斗播放（`fight`）

```
指令前快照 → 规则层算完整回合 → 立即存档 → 逐事件：
   更新消息文字 / 同步快照 HP 到血条 / 音效 / MistFX.play(event)
   等待 max(特效时长, 110ms ÷ 战斗速度)   （减少动态效果时至少 20ms）
→ 播放结束渲染回合后的真实状态
```

因为结果先落盘，播放中途关页面再进来，战斗停在回合之间等待下一次指令。

### 7.6 其他节奏

- 搜索动画 1100 ms（减少动态效果 40 ms）。
- 场景切换：圆形展开遮罩 160 ms + 淡出 200 ms。
- 每秒的定时器：刷新建筑面板里的倒计时、营地设施状态变化时同步场景点位、更新撤离倒计时文字。
- 自动存档：每步移动后 450 ms 防抖；所有重要动作后立即保存。

### 7.7 营地地图与 HUD

营地 24×24：四周岩壁，x=12 的南北主路 + y=8/15/20 三条横路（x 4…20），右上角 (19…22, 1…4) 一片池塘，其余草地。设施坐标：诊所 (6,8)、仓库 (18,8)、工坊 (8,15)、药圃 (16,15)、训练场 (7,20)、林地入口 (12,3)。三名 NPC 在固定路线上来回走。

HUD 浮在场景之上：顶栏（上场伙伴头像、地点与深度/威胁、资金、设置）、右侧工具栏（队伍 / 背包 / 图鉴 / 建造或撤离 / 手册 / 全屏）、底部（战利品或材料统计、方向键、提示与交互按钮）。交互按钮文案随身边点位变化（出发 / 撤离 / 调查 / 进入）。

### 7.8 响应式（extraction.css）

竖屏优先。断点：`≥800px` 放大 HUD 与战斗精灵并把结算条贴底；`≤500px` 面板改为底部抽屉（最高 84dvh）、队伍单列、图鉴三列；`≤365px` 缩小 HUD；高度 `≤720px` 的手机压缩战斗界面；高度 `≤510px` 且宽 `≥600px` 的横屏把战斗做成左舞台右按钮的两栏。支持 `env(safe-area-inset-*)` 刘海与底部安全区。

---

## 8. 场景层（rogue/world-hd.js）

导出 `MistWorld.mount(host, options)` / `MistWorld.destroy()`。场景**只负责表现与输入**：移动前调用 `onStep(dx, dy)` 交给控制器决定能不能走，到达点位旁调用 `onInteract(id)`。

### 8.1 坐标与单位

- 地图格 16 px；实体坐标 `pixel(p) = ((x + .5) × 16, (y + 1) × 16)`，即脚底中心。
- 两层画布：地面层（整张地图预渲染一次，含全部光照）和角色层（每帧重绘），之上是 DOM 的地点图标层和暗角层。
- `scale` = 每个地图像素占多少 CSS 像素；`unit` = 每个地图像素占多少**设备**像素（整数）。画布按设备像素分配（最高 2 倍、总量封顶约 240 万像素），柔和光影在高分屏不发糊，像素画始终保持整数倍。

### 8.2 移动模型

- 一格 160 ms（减少动态效果 65 ms），线性插值；步态按累计位移计算，跨格不插入站立帧。
- `setDirection(dx, dy)` 按住方向：当前步结束后立即衔接下一步；撞墙时每 150 ms 重试，路一通就继续走。
- 伙伴跟随：记录走过的轨迹 `trail`，第 i 只伙伴取 22×(i+1) 像素之前的位置。
- `walkTo(x, y)` / `goToPoint(id)`：BFS 四向寻路；接近点位时以「下方、左、右、上」的顺序找可站格，接应点则直接站上去。
- 渲染循环在运动时按每一帧动画帧更新（高刷屏不被限到 60 Hz），静止时低频刷新。

### 8.3 镜头

目标位置让角色停在屏幕约 55% 高度处（略低于中线，前方留更多视野），镜头限制在地图范围内（左右留 12 px、上下留 20 / 28 px 余量），指数平滑（时间常数约 77 ms），最后对齐到设备像素避免闪烁。

### 8.4 地面烘焙（`rebuildGround`）

草地 / 小径 / 装饰 → 水域按连通区域画成圆角池塘（池沿、近岸浅水、波纹）→ 小径凹陷光影 → 树墙旁的环境遮蔽 → 树木剪影投影（统一来自左上方）→ 设施投影与地基 → 日光（screen）、冷色渐变与云影（multiply）→ 一次性调色 `saturate(1.02) contrast(1.03)`。点位状态变化或素材加载完成时重烘。

### 8.5 每帧绘制顺序

地面 → 视差树冠阴影（比地图慢 12%，制造纵深）→ 水面波光 → 点击标记 → 按脚底 y 排序绘制（设施、树、伙伴、NPC、玩家）→ 飘叶 → 花粉 → 底部失焦前景树冠 → 远景薄雾 → 野外径向暗角。减少动态效果时跳过所有环境动效。

---

## 9. 表现层：特效与音频

### 9.1 战斗特效（rogue/effects.js，`MistFX`）

- `mount(stage, settings)` 挂到 `.battle-stage`，`play(event)` 只认 `attack / damage / heal / status / faint / switch / capture` 七类事件，返回建议时长（毫秒，按战斗速度缩放），其余事件返回 0。
- 攻击：变化类为护盾或光环；攻击类沿施放者→目标的轨迹撒 24 颗属性粒子并在目标处爆裂，物理招式附带攻击方突进。
- 伤害：冲击环 + 粒子 + 飘字（颜色区分要害 / 克制 / 抵抗）+ 受击闪白位移。
- 捕捉：1.84 秒的投球弧线、目标缩小消失、成功或挣脱。
- 全部随机数来自事件内容派生的本地种子，**不触碰规则层 RNG**。

### 9.2 音频（rogue/audio.js，`RogueAudio`）

全部由 WebAudio 振荡器实时合成，无音频文件。四首循环：`home` 104、`route` 116、`battle` 148、`boss` 158 BPM，三角波旋律 + 低音 + 方波点缀。音效按名字索引短旋律：`click confirm cancel heal capture victory defeat evolve reward save` 以及按属性名的攻击音。首次交互时 `unlock()` 创建音频上下文（浏览器自动播放策略），页面隐藏时挂起。

主线场景对应：营地 `home`、林地 `route`、战斗 `battle`。`boss` 曲目在主线永远不会播放，因为切换逻辑只在战斗 `kind === 'boss'` 时选它，而主线的训练家战 `kind` 是 `trainer`。

---

## 10. 数据与素材

### 10.1 rogue/data.js（全局 `ROGUE_DATA`）

| 字段 | 内容 |
|---|---|
| `species{id: …}` | 207 只：关都 151 全部 + 后续世代 56 只（御三家、代表精灵、部分传说）。每只有 `name(简中)`、`types`、`base[6]`、`catchRate`、`evolutions[{id, level}]`、`stage`、`legendary`、`biomes[]`、动态图尺寸 |
| `starters[14]` | 三幕路线可选的 14 位初始伙伴 |
| `sources[4]` | 来源与字段说明（PokéAPI 元数据、 species 数据、第五世代素材、本地改编） |

统计：一阶 102 / 二阶 75 / 三阶 30；传说 13；群系归属 森林 132、山顶 89、海岸 42（可多属）；捕捉率 3–255。多分支进化只有伊布（7 分支，全部 24 级）与奇鲁莉安（30 / 36 级）。

### 10.2 rogue/assets/

| 目录 | 内容 |
|---|---|
| `pokemon/front` `back` `front-animated` `back-animated` | 各 207 张，正面 / 背面静态 PNG 与逐帧 GIF；另有 `manifest.json`、`UPSTREAM-LICENCE.txt` |
| `trainers/` | 玩家行走图（leaf）、露营少年 camper、火箭队 rocket 的行走图与对战立绘 |
| `objects/items` `objects/portraits` | 道具图标、人物头像 |
| `scenes/` | 战斗背景（森林、海岸、山道等）、绿宝石地形图集、树木、房屋、水、标题场景 |
| `interface/` | PWA 图标 |

规则层**不读取任何素材**，素材路径只出现在两个控制器和场景层里。

---

## 11. 存档

- 键：`mistbound_extraction_v1`，备份 `mistbound_extraction_v1_backup`（保存时若新内容与旧的不同且旧内容仍能通过校验，就把旧的写进备份）。
- 结构：`{version: 1, game: {profile, expedition}, settings}`，`expedition` 可为 `null`。
- 导出：浏览器下载 `pokemon-field-YYYY-MM-DD.json`；导入：同结构且 `version === 1`，否则提示「不是搜打撤模式的存档」。文件上限 2.5 MB。
- 读取时 `BaseManagement.ensureProfile` 做一次归一化（补缺失字段、同步建筑与升级计数）。
- **没有版本迁移**：`version` 不等于 1 直接拒绝。新增存档字段时必须同步 `checkProfile / checkExpedition` 的校验规则，否则会把自己写出的存档判为无效。
- 存档按**浏览器 + 访问地址**隔离，`localhost`、局域网 IP、不同端口互不相通。

---

## 12. 测试

```sh
node --test tests/rogue-combat.test.cjs tests/extraction.test.cjs tests/management.test.cjs tests/story.test.cjs
```

| 文件 | 覆盖 |
|---|---|
| `rogue-combat.test.cjs` | 伤害、状态、阶段、PP、换人、捕捉、逃跑、AI、遗物、升级进化、事件回放、种子复现、长时间对扫的不变量 |
| `extraction.test.cjs` | 出征原子性、地图复现与可达、无效移动不消耗资源、完整「出征→搜索→撤离」、捕捉未入库、失败结算、容量、遗物佩戴、存档恢复 |
| `management.test.cjs` | 建造扣费、药圃离线上限与时钟回拨、驻守、制作计时与工位、训练进化、治疗折扣、行动期间禁用、账本同步 |
| `story.test.cjs` | 5 章主线推进、发奖与防重复领取、立绘素材校验、旧存档补全与序列化往返 |

测试只覆盖规则层；**界面、触控、布局没有自动化测试**，靠实机截图检查。浏览器里的冒烟方式见第 14 节。

---

## 13. 已知限制、不一致与待决事项

以下是通读代码后确认的事实，不是推测；是否要改由你决定。

**设计层面的硬限制**

1. 点位布局每局几乎相同（y 写死，x 抖动 ±1），玩家不能输入种子；可复现性只在 API 层存在。
2. 遭遇与地形无关：走小径和走草地概率一样；`explored` 探索记录只写不画，没有战争迷雾。
3. 升级没有经验值：胜利全队 +1，训练直接给级；招式由属性自动合成且不能自选。
4. 没有特性、性格、努力值、携带道具；`combat.js` 中的遗物系统目前仅服务于战斗引擎兼容（主线 `relics` 为空）。
5. 「营地手册」是静态文字，没有任务 / 成就系统；`profile.stats` 只累加不展示。
6. 失败惩罚固定（丢失全部、伙伴 20% 体力 + 重伤），没有保险或其他缓解机制。

**代码里的不一致与冗余**

7. 治疗和设施升级各有两套实现：`extraction.js` 的 `healAtBase`（按缺失量计费）与 `upgradeBase`，以及 `management.js` 的 `heal`（按只计费）与 `build / upgrade`。**主线只用后者**，前者只有测试在调。`profile.upgrades` 是 `buildings` 的派生副本，两处会互相同步。
8. 材料命名不统一：`herb` 在 HUD、配方、收获提示里叫「树果」，在建筑描述与错误信息里叫「药草」；`money` 在 HUD 显示 `¥`，文案里混用「金币」「资金」。
9. 音频有四首曲子，但主线只会用到三首：`boss` 曲目要求战斗 `kind === 'boss'`，主线的火箭队战 `kind` 是 `trainer`。
10. 存档校验极严但没有迁移路径；`deserialize` 上限 4,000,000 字符而控制器导入上限 2,500,000 字符，两个数字不一致（以控制器为准）。

**界面观察（实机）**

11. 手机竖屏下右侧工具栏 6 个按钮占近半屏高，会遮住营地两侧建筑；林地里可视范围约 8 格宽。
12. 撤离成功后面板已列出全部结算信息，但没有「再出发」的快捷入口，需要走回林地入口。

---

## 14. 改动约定

- **改规则先加测试。** 三个规则模块都能在 Node 里直接 `require`（`rogue/management.js` 需要先加载 `rogue/combat.js` 和 `rogue/data.js` 到 `globalThis`）。测试文件里有现成的状态构造辅助函数可复用。
- **新增存档字段**：同时更新 `createProfile / createExpedition` 的默认值、`checkProfile / checkExpedition` 的校验，以及 `management.js` 的 `stateFor()` 归一化。
- **改了 JS / CSS 必须升版本号**：把 `index.html` 里所有 `?v=NN` 加一，否则浏览器会用缓存。
- **实机自测用独立端口**（例如 `python3 -m http.server 8767 --bind 127.0.0.1`），不要动玩家在 8766 上的存档；浏览器里可用 `ExpeditionGame.state`、`ExpeditionGame.dispatch()` 和 `world.goToPoint()` 快速到达场景。
- 素材只从 `rogue/assets/` 离线读取；新增素材要在 `rogue/ASSETS.md` 与对应目录的来源文件里登记。
