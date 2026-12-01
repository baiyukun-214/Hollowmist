// ===== 技能数据 =====
'use strict';
var MOVES={};
// M(id,名,属性,类别,威力,命中,PP,优先度,特效,说明)
function M(id,name,type,cat,pow,acc,pp,pri,eff,desc){
  MOVES[id]={id:id,name:name,type:type,cat:cat,pow:pow||0,acc:(acc===0?acc:(acc||100)),pp:pp||20,pri:pri||0,eff:eff||null,desc:desc||''};
}
// ---- 一般 ----
M('slap','拍击','一般','phy',40,100,35,0,null,'用尾巴或手掌拍打。');
M('quick','电光石火','一般','phy',40,100,30,1,null,'以迅雷之势突袭，必定先手。');
M('thrust','突刺','一般','phy',70,100,20,0,null,'用角或利爪突刺对手。');
M('ram','猛撞击','一般','phy',90,85,20,0,null,'用整个身体猛烈撞击。');
M('ultimatum','终极冲击','一般','phy',120,100,5,0,{recoil:.33},'倾尽全力的冲击，自己也会受反作用力伤害。');
M('bodyslam','泰山压顶','一般','phy',85,100,15,0,{st:{status:'par',chance:.3}},'用庞大的身躯压住对手，有时会麻痹。');
M('swiftstar','流星群','一般','spe',60,0,20,0,{always:true},'发射无数光芒，必定命中。');
M('agility','高速移动','一般','sta',0,0,30,0,{selfstat:[{s:'spe',v:2}]},'放松身体高速移动，大幅提升速度。');
M('swordsdance','蓄力','一般','sta',0,0,20,0,{selfstat:[{s:'atk',v:2}]},'集中力量，大幅提升攻击。');
M('harden','变硬','一般','sta',0,0,30,0,{selfstat:[{s:'def',v:1}]},'绷紧肌肉，提升防御。');
M('growl','咆哮','一般','sta',0,100,40,0,{stat:{tgt:'foe',s:'atk',v:-1},chance:1},'发出可爱的叫声，降低对手攻击。');
M('tailwhip','摇尾巴','一般','sta',0,100,30,0,{stat:{tgt:'foe',s:'def',v:-1},chance:1},'摇晃尾巴降低对手防御。');
M('doubleteam','残影','一般','sta',0,0,15,0,{selfstat:[{s:'eva',v:1}]},'制造残影提升闪避率。');
M('focusenergy','聚气','一般','sta',0,0,30,0,{selfstat:[{s:'crit',v:1}]},'凝聚气息，更容易击中要害。');
M('recover','自我再生','一般','sta',0,0,10,0,{heal:.5},'让细胞再生，回复一半体力。');
M('protect','绝对防御','一般','sta',0,0,10,4,{protect:true},'完全抵挡一次攻击，连续使用容易失败。');
M('rest','睡觉','一般','sta',0,0,10,0,{heal:1,sleepself:true},'睡上两回合，回复全部体力并治疗异常。');
M('swiftslash','迅捷斩','一般','phy',75,100,15,0,{crit:1},'迅捷的斩击，容易击中要害。');
// ---- 火 ----
M('spark','火花','火','spe',40,100,25,0,{st:{status:'brn',chance:.1}},'喷出小火苗，有时会灼伤。');
M('flamewheel','火焰轮','火','phy',60,100,25,0,{st:{status:'brn',chance:.1}},'缠绕火焰冲撞对手。');
M('flamethrower','喷射火焰','火','spe',90,100,15,0,{st:{status:'brn',chance:.1}},'喷出猛烈的火焰。');
M('fireblast','爆焰轰击','火','spe',110,85,5,0,{st:{status:'brn',chance:.3}},'释放大字形的烈焰。');
M('firefang','烈焰牙','火','phy',65,95,15,0,{st:{status:'brn',chance:.1}},'用燃烧的牙齿咬住对手。');
M('blazerush','炽焰冲锋','火','phy',120,100,10,0,{recoil:.33},'全身燃烧着突进，自己也会受伤。');
M('willowisp','鬼火','火','sta',0,85,15,0,{status:'brn'},'释放幽蓝色火焰让对手灼伤。');
M('firespin','火焰漩涡','火','spe',35,85,15,0,null,'用火焰漩涡困住对手。');
// ---- 水 ----
M('bubble','水泡','水','spe',40,100,35,0,null,'射出大量水泡。');
M('watergun','水枪','水','spe',40,100,25,0,null,'射出强劲的水流。');
M('bubblebeam','泡沫光线','水','spe',65,100,20,0,{stat:{tgt:'foe',s:'spe',v:-1},chance:.1},'射出泡沫光束，有时降低速度。');
M('surf','冲浪','水','spe',90,100,15,0,null,'掀起巨浪冲击对手。');
M('hydropump','水炮','水','spe',110,80,5,0,null,'喷出猛烈的水柱。');
M('aquajet','水流喷射','水','phy',40,100,20,1,null,'以水流推动突袭，必定先手。');
M('dive','潜水','水','phy',80,100,10,0,null,'潜入水中再猛地撞向对手。');
M('steamblast','蒸汽爆发','水','spe',95,90,10,0,{st:{status:'par',chance:.2}},'喷出高温蒸汽，有时使对手麻痹。');
M('refreshspring','治愈之泉','水','sta',0,0,10,0,{heal:.5},'引用治愈之泉回复体力。');
// ---- 草 ----
M('vinewhip','藤鞭','草','phy',45,100,25,0,null,'用细藤抽打对手。');
M('razorleaf','飞叶快刀','草','phy',55,95,25,0,{crit:1},'射出锋利的叶片，容易击中要害。');
M('energysphere','能量球','草','spe',90,100,10,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.1},'凝聚自然能量攻击。');
M('solarbeam','阳光烈焰','草','spe',120,85,5,0,null,'聚集阳光放出毁灭性光束。');
M('megadrain','吸取','草','spe',75,100,10,0,{drain:.5},'吸取对手的养分，回复造成伤害的一半。');
M('sleeppowder','催眠粉','草','sta',0,75,15,0,{status:'slp'},'撒出催眠粉末让对手睡着。');
M('stunspore','麻痹粉','草','sta',0,75,15,0,{status:'par'},'撒出麻痹粉末让对手麻痹。');
M('poisonpowder','毒粉','草','sta',0,75,15,0,{status:'psn'},'撒出毒粉让对手中毒。');
M('synthesis','光合作用','草','sta',0,0,10,0,{heal:.5},'沐浴阳光回复体力。');
M('seedbomb','种子炸弹','草','phy',80,100,15,0,null,'射出坚硬的种子炸弹。');
M('leaftornado','绿叶风暴','草','spe',130,90,5,0,null,'掀起裹挟绿叶的暴风。');
// ---- 电 ----
M('shock','电击','电','spe',40,100,30,0,{st:{status:'par',chance:.1}},'释放细小电流。');
M('thunderbolt','十万伏特','电','spe',90,100,15,0,{st:{status:'par',chance:.1}},'放出强烈电流。');
M('thunder','打雷','电','spe',110,70,10,0,{st:{status:'par',chance:.3}},'召唤落雷劈向对手。');
M('sparkcharge','电花突袭','电','phy',65,100,20,0,{st:{status:'par',chance:.3}},'带着电花撞向对手。');
M('discharge','放电','电','spe',80,100,15,0,{st:{status:'par',chance:.3}},'释放耀眼的电光。');
M('thunderwave','电磁波','电','sta',0,90,20,0,{status:'par'},'释放微弱电流让对手麻痹。');
M('chargebeam','充电光束','电','spe',50,90,10,0,{stat:{tgt:'self',s:'spa',v:1},chance:.7},'放出充电光束，有时提升特攻。');
M('voltcrash','雷霆万钧','电','phy',120,100,10,0,{recoil:.33},'化作雷电突进，自己也会受伤。');
// ---- 冰 ----
M('powdersnow','细雪','冰','spe',40,100,25,0,{st:{status:'frz',chance:.1}},'吹出冰冷的细雪。');
M('icebeam','冰冻光束','冰','spe',90,100,10,0,{st:{status:'frz',chance:.1}},'射出冷冻光线。');
M('blizzard','暴风雪','冰','spe',110,70,5,0,{st:{status:'frz',chance:.1}},'召唤猛烈的暴风雪。');
M('iceshard','冰砾','冰','phy',40,100,30,1,null,'投掷冰块，必定先手。');
M('icepunch','冰冻拳','冰','phy',75,100,15,0,{st:{status:'frz',chance:.1}},'用冰冻的拳头殴打。');
M('frostbreath','冰霜吐息','冰','spe',60,95,10,0,{crit:2},'呼出寒气，必定击中要害。');
M('auroraveil','极光幕','冰','sta',0,0,20,0,{selfstat:[{s:'def',v:1},{s:'spd',v:1}]},'架起极光之幕，提升双防。');
// ---- 格斗 ----
M('karatechop','空手劈','格斗','phy',50,100,25,0,{crit:1},'锋利的手刀，容易击中要害。');
M('forcepalm','发劲','格斗','phy',60,100,10,0,{flinch:.3},'向对手的穴位发出冲击。');
M('brickbreak','瓦解劈','格斗','phy',75,100,15,0,null,'用手刀劈开对手。');
M('dragonupper','升龙拳','格斗','phy',80,90,15,0,null,'从下往上挥出重拳。');
M('dynamicpunch','爆裂拳','格斗','phy',100,80,5,0,{st:{status:'cnf',chance:.5}},'威力巨大但不易命中，命中后会使对手混乱。');
M('throwdown','摔投','格斗','phy',80,80,15,0,null,'猛烈地将对手摔向地面。');
M('bulkup','蓄力怒吼','格斗','sta',0,0,20,0,{selfstat:[{s:'atk',v:1},{s:'def',v:1}]},'积蓄力量，提升攻击与防御。');
M('seismictoss','地狱投','格斗','phy',1,100,20,0,{fixed:'lvl'},'将对手摔飞，伤害等于自己的等级。');
// ---- 毒 ----
M('poisonsting','毒针','毒','phy',25,100,35,0,{st:{status:'psn',chance:.3}},'用毒针刺穿对手。');
M('acidspray','溶解液','毒','spe',40,100,20,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.2},'喷出强酸，有时降低特防。');
M('poisonfang','毒牙','毒','phy',65,100,15,0,{st:{status:'tox',chance:.5}},'用剧毒的尖牙咬住对手。');
M('sludgewave','淤泥波','毒','spe',95,100,10,0,{st:{status:'psn',chance:.2}},'掀起有毒的泥浪。');
M('sludgebomb','污泥炸弹','毒','spe',90,100,10,0,{st:{status:'psn',chance:.3}},'扔出肮脏的污泥。');
M('poisonstab','淬毒突刺','毒','phy',70,100,20,0,{st:{status:'psn',chance:.3}},'用淬毒的利爪突刺。');
M('toxic','剧毒','毒','sta',0,90,10,0,{status:'tox'},'让对手陷入剧毒，伤害会逐渐增加。');
M('poisongas','毒雾','毒','sta',0,80,40,0,{status:'psn'},'喷出毒雾让对手中毒。');
// ---- 地面 ----
M('mudshot','泥巴射击','地面','spe',55,95,15,0,{stat:{tgt:'foe',s:'spe',v:-1},chance:1},'射出泥巴，必定降低对手速度。');
M('dig','挖地洞','地面','phy',80,100,10,0,null,'钻入地下再从脚下攻击。');
M('earthpower','大地之力','地面','spe',90,100,10,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.1},'借用大地的力量攻击。');
M('earthquake','地震','地面','phy',100,100,10,0,null,'引发剧烈的地震。');
M('bulldoze','重踏','地面','phy',60,100,20,0,{stat:{tgt:'foe',s:'spe',v:-1},chance:1},'用力踩踏地面，必定降低对手速度。');
M('sandtomb','沙地狱','地面','spe',35,85,15,0,null,'用沙漩涡困住对手。');
M('mudbomb','泥巴炸弹','地面','spe',65,85,10,0,null,'扔出泥团攻击。');
// ---- 飞行 ----
M('peck','啄','飞行','phy',40,100,35,0,null,'用喙或尖嘴啄刺。');
M('wingattack','翅膀拍击','飞行','phy',60,100,35,0,null,'用大大的翅膀拍击。');
M('aerialace','燕返','飞行','phy',60,0,20,0,{always:true},'以敏捷动作翻腾，必定命中。');
M('airslash','空气斩','飞行','spe',75,95,15,0,{flinch:.3},'用真空之刃切裂对手。');
M('bravebird','勇鸟猛冲','飞行','phy',120,100,15,0,{recoil:.33},'收拢翅膀俯冲，自己也会受伤。');
M('hurricane','暴风','飞行','spe',110,70,10,0,{st:{status:'cnf',chance:.3}},'掀起狂暴的旋风。');
M('tailwind','顺风','飞行','sta',0,0,15,0,{selfstat:[{s:'spe',v:2}]},'掀起顺风，大幅提升速度。');
// ---- 超能 ----
M('confusion','念力','超能','spe',50,100,25,0,{st:{status:'cnf',chance:.1}},'发送微弱的念力。');
M('psybeam','幻象光线','超能','spe',65,100,20,0,{st:{status:'cnf',chance:.2}},'发射神奇的射线。');
M('psychic','精神强念','超能','spe',90,100,10,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.1},'用强大的意志力攻击。');
M('psyshot','精神冲击','超能','spe',80,100,10,0,null,'释放神奇的精神波。');
M('hypnosis','催眠术','超能','sta',0,60,20,0,{status:'slp'},'施加暗示让对手睡着。');
M('meditate','冥想','超能','sta',0,0,20,0,{selfstat:[{s:'spa',v:1},{s:'spd',v:1}]},'静心冥想，提升特攻与特防。');
M('futuresight','预知未来','超能','spe',120,100,5,0,null,'预知对手的行动并放出念力。');
M('barrier','屏障','超能','sta',0,0,20,0,{selfstat:[{s:'def',v:2}]},'制造坚固屏障，大幅提升防御。');
// ---- 虫 ----
M('bugbite','虫咬','虫','phy',60,100,20,0,null,'用小颚咬住对手。');
M('furycutter','连斩','虫','phy',45,95,20,0,{crit:1},'用镰刀连斩，容易击中要害。');
M('xscissor','十字剪','虫','phy',80,100,15,0,null,'交叉镰刀剪切对手。');
M('bugbuzz','虫鸣','虫','spe',90,100,10,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.1},'用振动发出音波。');
M('strugglebug', '挣扎突袭','虫','spe',50,100,20,0,{stat:{tgt:'foe',s:'spa',v:-1},chance:1},'挣扎着攻击，必定降低对手特攻。');
M('leechlife','吸血','虫','phy',60,100,10,0,{drain:.5},'吸取对手的血液回复体力。');
M('stringshot','吐丝','虫','sta',0,95,40,0,{stat:{tgt:'foe',s:'spe',v:-2},chance:1},'吐出丝大幅降低对手速度。');
// ---- 岩石 ----
M('rockthrow','掷石','岩石','phy',50,90,15,0,null,'捡起石头投掷。');
M('rocktomb','岩石封锁','岩石','spe',60,95,15,0,{stat:{tgt:'foe',s:'spe',v:-1},chance:1},'投掷岩石封住行动，必定降低速度。');
M('rockslide','岩崩','岩石','phy',75,90,10,0,{flinch:.3},'投掷大岩石。');
M('rockblade','岩石利刃','岩石','phy',95,80,10,0,{crit:1},'锋利的岩刃容易击中要害。');
M('stoneedge','尖石攻击','岩石','phy',100,80,5,0,{crit:1},'尖锐的岩石刺向对手，容易击中要害。');
M('powerrock','巨岩冲击','岩石','phy',120,85,5,0,null,'抱起巨岩砸向对手。');
// ---- 幽灵 ----
M('lick','舔舌头','幽灵','phy',30,100,30,0,{st:{status:'par',chance:.3}},'用舌头舔对手使其麻痹。');
M('shadowclaw','暗影爪','幽灵','phy',70,100,15,0,{crit:1},'用影之利爪撕裂，容易击中要害。');
M('shadowball','暗影球','幽灵','spe',80,100,15,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.2},'投掷黑影之球。');
M('phantomforce','灵骚','幽灵','spe',85,100,10,0,null,'释放愤怒的怨念。');
M('confuseray','奇异之光','幽灵','sta',0,100,10,0,{status:'cnf'},'用奇怪的光线让对手混乱。');
M('nightshade','暗影诅咒','幽灵','spe',1,100,15,0,{fixed:'lvl'},'放出怨念，伤害等于自己的等级。');
M('hexdrain','怨念汲取','幽灵','spe',75,100,10,0,{drain:.5},'汲取怨念回复体力。');
// ---- 龙 ----
M('dragonclaw','龙爪','龙','phy',80,100,15,0,null,'用巨大的利爪撕裂。');
M('dragonbreath','龙息','龙','spe',65,100,20,0,{st:{status:'par',chance:.3}},'吐出强烈的气息。');
M('dragonpulse','龙之波动','龙','spe',85,100,10,0,null,'释放冲击波攻击。');
M('outrage','逆鳞','龙','phy',120,95,5,0,{st:{status:'cnf',chance:1},selfstatcnf:true},'狂暴地乱打一气，之后自己会混乱。');
M('dragonrush','龙之冲锋','龙','phy',100,90,10,0,null,'用庞大的身躯冲撞。');
// ---- 恶 ----
M('bite','咬住','恶','phy',60,100,25,0,{flinch:.3},'用尖锐的牙齿咬住。');
M('crunch','咬碎','恶','phy',80,100,15,0,{stat:{tgt:'foe',s:'def',v:-1},chance:.2},'用利牙咬碎对手。');
M('darkpulse','恶之波动','恶','spe',80,100,15,0,{flinch:.2},'释放充满恶念的波动。');
M('snarl','大声咆哮','恶','spe',55,95,15,0,{stat:{tgt:'foe',s:'spa',v:-1},chance:1},'放声咆哮，必定降低对手特攻。');
M('nightdaze','黑夜爆裂','恶','spe',95,95,10,0,null,'释放黑色冲击波。');
M('faketears','假哭','恶','sta',0,100,20,0,{stat:{tgt:'foe',s:'spd',v:-2},chance:1},'假哭降低对手特防。');
// ---- 钢 ----
M('metalclaw','金属爪','钢','phy',50,95,35,0,{stat:{tgt:'self',s:'atk',v:1},chance:.3},'用金属之爪攻击，有时提升攻击。');
M('ironhead','铁头','钢','phy',80,100,15,0,{flinch:.3},'用钢铁般的头撞击。');
M('irontail','铁尾','钢','phy',100,75,15,0,{stat:{tgt:'foe',s:'def',v:-1},chance:.3},'用坚硬的尾巴甩打。');
M('flashcannon','光泽闪炮','钢','spe',80,100,10,0,{stat:{tgt:'foe',s:'spd',v:-1},chance:.2},'聚集光束发射。');
M('geargrind','齿轮飞转','钢','phy',85,90,10,0,null,'投掷锋利的齿轮。');
M('metalsound','金属音','钢','sta',0,85,40,0,{stat:{tgt:'foe',s:'spd',v:-2},chance:1},'发出刺耳声音大幅降低特防。');
// ---- 妖精 ----
M('fairywind','妖精之风','妖精','spe',40,100,30,0,null,'掀起妖精之风。');
M('drainingkiss','吸取之吻','妖精','spe',50,100,10,0,{drain:.75},'用亲吻吸取对手体力。');
M('dazzlinggleam','魔法闪耀','妖精','spe',80,100,10,0,null,'发出强烈光芒。');
M('moonblast','月亮之力','妖精','spe',95,100,15,0,{stat:{tgt:'foe',s:'spa',v:-1},chance:.3},'借用月亮的力量攻击。');
M('playrough','嬉闹','妖精','phy',90,90,10,0,{stat:{tgt:'foe',s:'atk',v:-1},chance:.1},'粗暴地嬉闹攻击。');
M('charmgaze','魅惑凝视','妖精','sta',0,100,20,0,{stat:{tgt:'foe',s:'atk',v:-2},chance:1},'魅惑的凝视大幅降低攻击。');
// ---- 传说专属 ----
M('hellfire','不灭炎狱','火','spe',130,90,5,0,{st:{status:'brn',chance:.3}},'焰凰的禁忌之炎，焚烧一切。');
M('thunderheaven','万雷天引','电','spe',130,90,5,0,{st:{status:'par',chance:.3}},'雷麒召唤的天罚之雷。');
M('iceworld','极冰封世','冰','spe',130,90,5,0,{st:{status:'frz',chance:.3}},'冰麟吐出的极寒吐息。');
M('dragonvoid','幽冥龙息','龙','spe',130,90,5,0,{st:{status:'cnf',chance:.3}},'玄龙掌管的幽冥之力。');
// ---- 应急技（无PP时） ----
M('struggle','挣扎','一般','phy',50,100,1,0,{recoil:.25},'无技可用时的最后手段。');
