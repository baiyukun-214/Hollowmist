// ===== 精灵图鉴数据：155只原创萌兽 =====
'use strict';
var SPECIES=[]; var SP_BY_NAME={};
var ROLES={ // [hp,atk,def,spa,spd,spe] 权重
 bal:[1,1,1,1,1,1], atk:[.9,1.5,.9,.8,.9,1], spa:[.9,.8,.9,1.5,.9,1],
 def:[1.1,.9,1.5,.8,1,.7], spd:[1.1,.8,1,.9,1.5,.7], spe:[.85,1,.8,1,.85,1.5],
 tank:[1.5,.8,1.3,.7,.9,.6], glass:[.8,1.4,.7,.7,.8,1.6], wall:[1.6,.7,1.1,.7,1.1,.6],
 mixatk:[1,1.4,.8,.8,.9,1.1], mixspa:[1,.8,.8,1.4,.9,1.1]
};
// 各属性技能池（按强度分级 tier1-4）
var TYPE_POOL={
 '一般':[['slap',1],['quick',1],['growl',1],['thrust',2],['swiftslash',2],['bodyslam',2],['ram',3],['swordsdance',2],['agility',2],['ultimatum',4],['recover',3]],
 '火':[['spark',1],['firespin',1],['flamewheel',2],['firefang',2],['willowisp',2],['flamethrower',3],['fireblast',4],['blazerush',4]],
 '水':[['bubble',1],['watergun',1],['aquajet',1],['bubblebeam',2],['dive',2],['refreshspring',2],['surf',3],['steamblast',3],['hydropump',4]],
 '草':[['vinewhip',1],['sleeppowder',1],['stunspore',1],['razorleaf',2],['seedbomb',2],['megadrain',2],['synthesis',2],['energysphere',3],['solarbeam',4],['leaftornado',4]],
 '电':[['shock',1],['thunderwave',1],['sparkcharge',2],['chargebeam',2],['discharge',2],['thunderbolt',3],['thunder',4],['voltcrash',4]],
 '冰':[['powdersnow',1],['iceshard',1],['frostbreath',2],['icepunch',2],['auroraveil',2],['icebeam',3],['blizzard',4]],
 '格斗':[['karatechop',1],['forcepalm',2],['seismictoss',2],['bulkup',2],['brickbreak',3],['throwdown',3],['dynamicpunch',4]],
 '毒':[['poisonsting',1],['acidspray',1],['poisongas',1],['poisonstab',2],['toxic',2],['poisonfang',3],['sludgebomb',3],['sludgewave',3]],
 '地面':[['sandtomb',1],['mudshot',1],['mudbomb',2],['bulldoze',2],['dig',3],['earthpower',3],['earthquake',4]],
 '飞行':[['peck',1],['wingattack',2],['aerialace',2],['tailwind',2],['airslash',3],['bravebird',4],['hurricane',4]],
 '超能':[['confusion',1],['hypnosis',1],['psybeam',2],['psyshot',2],['meditate',2],['barrier',2],['psychic',3],['futuresight',4]],
 '虫':[['bugbite',1],['furycutter',1],['stringshot',1],['strugglebug',1],['leechlife',2],['xscissor',3],['bugbuzz',3]],
 '岩石':[['rockthrow',1],['rocktomb',1],['rockslide',2],['rockblade',3],['stoneedge',4],['powerrock',4]],
 '幽灵':[['lick',1],['confuseray',1],['shadowclaw',2],['hexdrain',2],['nightshade',2],['shadowball',3],['phantomforce',3]],
 '龙':[['dragonbreath',2],['dragonclaw',3],['dragonpulse',3],['dragonrush',4],['outrage',4]],
 '恶':[['bite',1],['snarl',2],['faketears',1],['crunch',3],['darkpulse',3],['nightdaze',4]],
 '钢':[['metalclaw',1],['geargrind',2],['metalsound',2],['ironhead',3],['flashcannon',3],['irontail',4]],
 '妖精':[['fairywind',1],['drainingkiss',1],['charmgaze',1],['dazzlinggleam',3],['playrough',3],['moonblast',4]]
};
function statBase(total,w){
  var sum=w.reduce(function(a,b){return a+b;},0);
  var st=w.map(function(x){return Math.max(15,Math.round(x/sum*total));});
  var diff=total-st.reduce(function(a,b){return a+b;},0);
  st[0]+=diff; // 误差给HP
  return {hp:st[0],atk:st[1],def:st[2],spa:st[3],spd:st[4],spe:st[5]};
}
function buildLearnset(sp){
  var pool=[];
  var p1=TYPE_POOL[sp.types[0]]||[],p2=sp.types[1]?TYPE_POOL[sp.types[1]]:[];
  p1.forEach(function(e){pool.push(e);});
  for(var i=0;i<p2.length;i+=1){if(i%2===1)pool.push(p2[i]);}
  pool.sort(function(a,b){return a[1]-b[1]||a[0]<b[0]?-1:1;});
  // 物理向角色优先物理技，特殊向优先特殊技
  var prefersPhy=sp.role==='atk'||sp.role==='glass'||sp.role==='mixatk'||sp.role==='tank';
  pool.sort(function(a,b){var pa=MOVES[a[0]].cat==='sta'?1:(MOVES[a[0]].cat==='phy')===(prefersPhy)?0:2;
    var pb=MOVES[b[0]].cat==='sta'?1:(MOVES[b[0]].cat==='phy')===(prefersPhy)?0:2;return pa-pb;});
  var lvls=[1,1,4,8,13,19,25,31,37,43,49,55];
  var out=[],pi=0;
  for(var i=1;i<lvls.length;i++){
    if(pi>=pool.length)break;
    out.push({lv:lvls[i],mv:pool[pi][0]});pi++;
  }
  return [{lv:1,mv:'slap'}].concat(out);
}
var _dexNo=0;
function addSp(name,types,arch,acc,stage,base,role,evo,catchR,desc,pal){
  _dexNo++;
  var sp={id:'m'+_dexNo,no:_dexNo,name:name,types:types,arch:arch,acc:acc,stage:stage,
    base:base,role:role,evo:evo||null,catch:catchR,exp:Math.round(Object.keys(base).reduce(function(a,k){return a+base[k];},0)/5),
    desc:desc,pal:pal||null};
  sp.learn=buildLearnset(sp);
  SPECIES.push(sp);SP_BY_NAME[name]=sp;return sp;
}
// FAM(名字数组, 属性, 原型, 定位, 每阶段配件, 进化等级数组, 捕获率数组, 描述, 配色覆盖)
function FAM(names,types,arch,role,accs,evos,crs,descs,pal){
  var n=names.length;
  var totals=n===3?[290,405,520]:(n===2?[320,470]:[455]);
  var stages=[];
  for(var i=0;i<n;i++){
    stages.push({name:names[i],acc:accs[i],base:statBase(totals[i],ROLES[role]||ROLES.bal),catch:crs[i],desc:descs[i]});
  }
  for(var j=0;j<n;j++){
    stages[j].sp=addSp(stages[j].name,types,arch,stages[j].acc,j+1,stages[j].base,role,null,stages[j].catch,stages[j].desc,pal);
  }
  for(var k=0;k<n-1;k++){stages[k].sp.evo={to:stages[k+1].sp.id,lv:evos[k]};}
}
// ---------- 分家族录入 ----------
// 御三家
FAM(['叶苗鼠','叶铠鼠','丛林鼠王'],['草'],'quad','atk',[['leaf','flower'],['bigleaf','spikes'],['bigleaf','spikes','crown']],[16,34],[190,110,45],
 ['头顶的嫩叶能感知空气湿度。','铠甲般的叶片可挡下利爪。','丛林深处公认的王者，气质威严。']);
FAM(['焰尾狐','赤焰狐','烈焰灵狐'],['火'],'quad','spe',[['flametuft'],['flametuft','tailflame'],['flametuft','tailflame','bighorn']],[15,34],[190,110,45],
 ['尾巴会在兴奋时窜出火苗。','尾焰温度随心情起伏。','九缕尾焰炽烈燃烧，传说能烧穿钢铁。']);
FAM(['泡泡蛙','浪花蛙','涡流武蛙'],['水','格斗'],'biped','mixatk',[['bubblecrown'],['bubblecrown'],['bubblecrown','fangs']],[16,36],[190,110,45],
 ['头顶的泡泡储存着淡水。','水性极佳，浪里穿梭如飞。','旋涡拳法大开大合，弟子遍布武馆。']);
// 早期常见
FAM(['啾啾鼠','大颊鼠'],['一般'],'cat','bal',[[],['fangs']],[18],[220,130],
 ['脸颊储物袋里塞满树果。','颊袋大到能藏进一整个瓜。']);
FAM(['绒绒雀','烈风雀'],['一般','飞行'],'bird','spe',[[],['wings','crest']],[20],[220,130],
 ['绒毛蓬松，跌跌撞撞地学飞。','振翅掀起的小旋风能吹跑草帽。']);
FAM(['熊仔','铁掌熊'],['一般','格斗'],'biped','atk',[['fangs'],['fangs','spikes']],[22],[190,120],
 ['总爱抱着蜂蜜罐打瞌睡。','一巴掌能拍裂磨盘。']);
FAM(['熔岩犬','喷火犬'],['火'],'quad','atk',[[],['fangs']],[24],[190,120],
 ['皮毛摸起来暖暖的。','喷嚏都是一小团火苗。']);
FAM(['赤焰马'],['火'],'quad','spe',[['tailflame','spikes']],[],[190],
 ['鬃毛燃烧着永不熄灭的火焰。']);
FAM(['气泡鱼','珊瑚仙鱼'],['水'],'fish','spa',[['bubbles'],['bubbles','fin']],[22],[220,130],
 ['吐出的泡泡五颜六色。','鳞片折射出珊瑚般的虹彩。']);
FAM(['涡涡龟','磐岩龟'],['水','岩石'],'quad','wall',[['shell'],['shell','horns']],[25],[190,110],
 ['背上漩涡图案会慢慢旋转。','龟壳坚硬如磐岩，刀枪不入。']);
FAM(['花苞精','盛放仙灵'],['草','妖精'],'blob','spa',[['leaf'],['flower','leaf']],[26],[200,110],
 ['花苞里传出细小的哼唱。','盛开时散发的香气令人幸福。']);
FAM(['藤纹蛇','藤王蛇'],['草'],'serpent','spe',[['leaf'],['bigleaf','crest']],[28],[190,110],
 ['身体上的藤纹会缓缓蠕动。','目光所及之处藤蔓疯长。']);
FAM(['毒菇宝','孢子弹'],['草','毒'],'blob','spa',[['flower'],['spikes','flower']],[30],[200,120],
 ['头顶毒菇伞夜里发着微光。','喷射的孢子让整片草地昏睡。']);
FAM(['电电鼠','雷霆鼠'],['电'],'cat','spe',[['spark'],['spark','bolt']],[26],[190,120],
 ['摸起来麻麻的，静电满格。','生气时胡须会放电。']);
FAM(['雷雏鸟','雷鸣鸟'],['电','飞行'],'bird','spa',[['spark'],['spark','wings','bolt']],[28],[190,110],
 ['绒毛里噼啪作响。','啼鸣伴随雷声回荡山谷。']);
FAM(['电纹鳗','雷狂鳗'],['电'],'serpent','spa',[[],['bolt']],[30],[190,110],
 ['细看身上有电纹游走。','放电时整条河都亮了。']);
FAM(['雪绒兔','冰晶兔'],['冰'],'cat','spe',[['icecrystal'],['icecrystal','aura']],[28],[190,120],
 ['抱起来像一团凉丝丝的雪。','耳尖的冰晶永不融化。']);
FAM(['霜绒狐','冰岚狐'],['冰'],'quad','spa',[['icecrystal'],['icecrystal','horns']],[33],[180,100],
 ['呼出的气凝成冰花。','奔跑过处卷起细小冰岚。']);
// 格斗/毒
FAM(['拳拳猴','武斗猴'],['格斗'],'biped','atk',[[],['mask']],[26],[190,120],
 ['对着树桩一天挥拳三千次。','红面具是它尊严的象征。']);
FAM(['虎纹猫','虎拳宗师'],['格斗'],'cat','atk',[['fangs'],['fangs','mask']],[30],[170,90],
 ['虎纹是天生自带的段位。','一记猫拳曾击碎瀑布。']);
FAM(['毒丝蛛','剧毒蛛'],['毒'],'insect','atk',[[],['spikes','fangs']],[28],[190,110],
 ['蛛丝带着微弱的毒性。','毒牙能放倒一头大熊。']);
FAM(['毒气球','瘴气球'],['毒'],'blob','wall',[[],['aura']],[32],[190,110],
 ['鼓鼓囊囊，一戳就喷毒雾。','膨胀到极限会爆炸出瘴气。']);
// 地面/飞行
FAM(['沙沙鼠','沙暴鼠'],['地面'],'cat','spe',[[],['spikes']],[27],[190,120],
 ['最爱在沙丘里打滚。','卷起的沙暴是它的恶作剧。']);
FAM(['泥沼兽','沙岩兽'],['地面','岩石'],'quad','tank',[[],['shell','horns']],[30],[180,110],
 ['背上驮着一片小泥沼。','沉睡时会被误认为岩石。']);
FAM(['镰翅鹰','裂空鹰'],['飞行'],'bird','atk',[['wings'],['bigwings','crest']],[32],[180,100],
 ['翅膀边缘锋利如镰刀。','俯冲时速可达两百公里。']);
FAM(['浪尖鸥','信风鸥'],['水','飞行'],'bird','spe',[['wings'],['bigwings']],[30],[190,120],
 ['贴着浪尖滑翔。','翅膀一挥就能召唤信风。']);
FAM(['芽角鹿','花角鹿'],['草'],'quad','bal',[['leaf'],['flower','leaf']],[31],[170,90],
 ['鹿角春天会发芽。','花开满角时百鸟环绕。']);
// 超能/幽灵
FAM(['冥想猫','灵瞳猫'],['超能'],'cat','spa',[['gem'],['gem','aura']],[30],[160,90],
 ['盯着的勺子会悄悄弯曲。','第三只眼藏在额前宝石里。']);
FAM(['梦偶','梦魇偶'],['超能','幽灵'],'biped','mixspa',[['gem'],['mask','aura']],[34],[170,90],
 ['出现在孩子的梦境边缘。','被它凝视会坠入噩梦。']);
// 虫
FAM(['绿毛虫','绿茧','彩翼蝶'],['虫'],'insect','bal',[[],[],['bigwings','flower']],[10,24],[240,140,70],
 ['贪吃嫩叶，日渐圆润。','茧壳里做着破茧的梦。','翅膀鳞粉在阳光下七彩变幻。']);
FAM(['独角蛉','铁角蛉'],['虫'],'insect','atk',[['horns'],['horns','wings']],[26],[200,120],
 ['独角是午睡的枕头。','铁角一击能洞穿树干。']);
FAM(['镰刀螳','双刃螳'],['虫','格斗'],'insect','atk',[[],['spikes']],[34],[170,90],
 ['双臂镰刀寒光凛凛。','两把镰刀交叉可斩断钢铁。']);
// 岩石
FAM(['石丸','巨石丸','磐石魔像'],['岩石'],'golem','wall',[[],[],['spikes','horns']],[18,36],[220,130,60],
 ['路边的圆石头，翻过来有眼睛。','长出了手脚，学会了打滚。','古老文明雕刻的守卫，沉睡千年。']);
FAM(['岩壳蟹','断岩蟹'],['岩石','水'],'insect','atk',[['pincers'],['pincers','horns']],[32],[180,100],
 ['钳子是在礁石上磕硬的。','一钳夹碎花岗岩。']);
FAM(['岩皮犬','磐岩犬'],['岩石'],'quad','def',[[],['horns']],[28],[190,110],
 ['石皮挡雨又挡咬，爱睡岩石堆。','跃下山崖也毫发无伤。']);
// 幽灵
FAM(['烛火灵','幽焰灵'],['幽灵','火'],'ghost','spa',[[],['tailflame']],[33],[170,90],
 ['引路的鬼火忽明忽暗。','幽蓝火焰烧灼的不是身体是记忆。']);
FAM(['小影魅','暗夜魔影'],['幽灵','恶'],'ghost','mixspa',[[],['mask']],[36],[160,80],
 ['墙角的影子多出来一块。','月圆之夜才显出真身。']);
FAM(['提灯灵','引魂灯'],['幽灵'],'ghost','spa',[['gem'],['gem','aura']],[35],[170,80],
 ['灯芯里住着好奇的灵魂。','灯光所照之处亡魂安息。']);
// 龙
FAM(['幼鳞龙','鳞甲龙','暴鳞龙'],['龙'],'serpent','atk',[[],[],['horns','wings']],[30,50],[120,70,35],
 ['刚破壳，鳞片还软软的。','鳞甲在月光下泛着金属光。','一声龙啸，风云变色。']);
// 恶
FAM(['暗影狼','月嚎狼'],['恶'],'quad','atk',[[],['fangs','aura']],[32],[170,90],
 ['夜晚眼睛泛着红光。','对月长嚎召集同伴。']);
FAM(['淘气狸','欺诈狸'],['恶'],'cat','spe',[[],['mask']],[30],[190,110],
 ['专门偷走晾晒的鱼干。','演技高超，装死无人识破。']);
FAM(['暗羽鸦','厄夜鸦'],['恶','飞行'],'bird','mixatk',[[],['bigwings','mask']],[36],[160,80],
 ['乌鸦都是它的粉丝。','翅膀遮住月亮的夜晚诸事不宜。']);
// 钢
FAM(['铁甲虫','合金甲虫'],['虫','钢'],'insect','def',[[],['shell']],[30],[180,100],
 ['壳比铁锅还硬。','合金甲壳反射着冷光。']);
FAM(['齿轮偶','齿轮巨兵'],['钢'],'golem','atk',[['gem'],['horns','spikes']],[35],[170,80],
 ['肚子里有个小齿轮在转。','全身三百个齿轮同步轰鸣。']);
FAM(['磁浮球','磁暴球'],['钢','电'],'blob','spa',[['gem'],['gem','bolt']],[33],[180,90],
 ['总是悬浮在半空打转。','磁场紊乱时贴在电塔上撒娇。']);
// 妖精
FAM(['糖果仙','甜梦仙'],['妖精'],'blob','spa',[['flower'],['halo','flower']],[32],[180,90],
 ['空气都是甜甜的。','睡前许愿会得到一个美梦。']);
FAM(['咪咪猫','猫大使'],['一般','妖精'],'cat','bal',[[],['halo']],[30],[190,110],
 ['撒娇功力炉火纯青。','外交官般的猫步优雅从容。']);
// 水边
FAM(['须鲶','巨须鲶'],['水','地面'],'fish','wall',[['mustache'],['mustache','spikes']],[34],[170,90],
 ['胡须用来品鉴水质。','六根长须能感知三公里外的雨滴。']);
FAM(['灯笼鱼','深渊灯鱼'],['水'],'fish','spa',[['gem'],['gem','aura']],[32],[180,100],
 ['小灯泡一闪一闪交朋友。','深海里成群游动如星河。']);
FAM(['浪仔鲸','巨洋鲸'],['水'],'fish','wall',[[],['bubbles','spikes']],[40],[160,70],
 ['喜欢顶着浪花跳跃。','一次喷泉能灌满一个池塘。']);
FAM(['河鲨','狂暴鲨'],['水','地面'],'fish','atk',[[],['fangs','spikes']],[36],[160,80],
 ['在河里横着走。','咬住就不松口，外号"铁齿"。']);
// 洞窟
FAM(['洞穴蝠','疾风蝠'],['毒','飞行'],'bird','spe',[['wings'],['bigwings','fangs']],[28],[200,120],
 ['倒挂着睡觉会流口水。','超声波定位，夜路无忧。']);
FAM(['岩蜥','峭壁蜥'],['岩石'],'serpent','def',[[],['spikes']],[30],[190,110],
 ['趴在岩壁上纹丝不动。','攀爬垂直悬崖如履平地。']);
FAM(['钻地鼹','深掘鼹'],['地面'],'quad','atk',[[],['spikes']],[29],[190,110],
 ['拱起一路小土丘。','掘进速度让工程队汗颜。']);
FAM(['果冻怪','水晶怪'],['一般'],'blob','wall',[[],['gem']],[33],[190,100],
 ['软软弹弹，抓不住。','身体如水晶般透明坚硬。']);
FAM(['盾甲兽','堡垒兽'],['岩石','钢'],'golem','wall',[['shell'],['shell','horns']],[38],[150,70],
 ['史前化石复原的萌兽。','防御姿态下被称为移动堡垒。']);
FAM(['化石翼龙','苍穹翼龙'],['岩石','飞行'],'bird','spe',[['wings'],['bigwings','horns']],[40],[140,60],
 ['琥珀里孵化的惊喜。','一声长啸穿越亿年时光。']);
// 雪山
FAM(['雪枭雏','极夜枭'],['冰','飞行'],'bird','spa',[['icecrystal'],['icecrystal','bigwings']],[36],[160,80],
 ['雪地里滚成一团。','极夜的眼睛能看穿暴风雪。']);
FAM(['雪小子','冰霜巨人'],['冰','格斗'],'golem','atk',[['icecrystal'],['icecrystal','spikes']],[38],[150,70],
 ['雪人是它堆的。','拳头冻得梆硬，一拳一个雪坑。']);
// 其他
FAM(['城市鸽','信使鸽'],['一般','飞行'],'bird','spe',[[],[]],[21],[220,140],
 ['广场一霸，讨食小能手。','认路本领一流，送信从不迟到。']);
FAM(['飘絮芽','飘絮灵'],['草','飞行'],'blob','spa',[['leaf'],['bigwings','leaf']],[30],[180,100],
 ['风一吹就飘起来。','乘着柳絮环游世界。']);
FAM(['云幼龙','云翔龙'],['龙','飞行'],'serpent','spe',[[],['bigwings','crest']],[42],[120,60],
 ['在云朵里捉迷藏。','化作一道云痕掠过天际。']);
FAM(['毒箭蛙','魅色毒蛙'],['毒'],'biped','mixspa',[[],['aura']],[34],[170,90],
 ['配色越美毒性越强。','皮肤分泌的毒素能麻痹猛兽。']);
FAM(['铃铛灵','摄心铃'],['超能','钢'],'blob','mixspa',[['gem'],['gem','halo']],[36],[160,80],
 ['铃声让人莫名想家。','摇响的瞬间万籁俱寂。']);
FAM(['冥犬','狱啸犬'],['幽灵'],'quad','atk',[[],['fangs','aura']],[40],[140,60],
 ['坟墓边巡逻的忠犬。','啸声能震碎胆小鬼的勇气。']);
FAM(['浮云灵','雷云灵'],['电'],'blob','spa',[[],['bolt']],[35],[170,90],
 ['一朵懒洋洋的小云。','积攒怒气最终炸成雷云。']);
FAM(['火山蜗','熔核蜗'],['火','岩石'],'serpent','tank',[['shell'],['shell','tailflame']],[36],[160,80],
 ['壳里咕嘟咕嘟冒泡。','壳内核心温度堪比岩浆。']);
FAM(['泥洼蛙','沼泽蛙'],['水','地面'],'biped','hp',[[],['spikes']],[32],[190,110],
 ['一身泥巴是它的勋章。','沼泽里没人跑得过它。']);
FAM(['松果刺猬','铁刺猬兽'],['一般','钢'],'quad','def',[['spikes'],['spikes','shell']],[33],[180,100],
 ['缩成一团就是个刺球。','卷成球能滚下山坡撞开门。']);
FAM(['小火蜥','熔岩蜥蜴'],['火'],'serpent','spe',[[],['tailflame']],[31],[190,110],
 ['尾巴上的火苗随音乐摇摆。','在熔岩里泡澡最享受。']);
FAM(['风铃铃','风暴铃'],['超能','飞行'],'blob','mixspa',[['gem'],['gem','bigwings']],[35],[170,80],
 ['风中传来叮铃声。','狂怒时铃声化作风暴。']);
FAM(['独眼小魔','千目魔'],['恶','超能'],'ghost','mixspa',[['gem','mask'],['gem','mask','aura']],[38],[150,70],
 ['独眼眨呀眨在催眠你。','传说它睁眼时能看穿谎言。']);
FAM(['蜂仔','毒针蜂'],['虫','毒'],'insect','spe',[['wings'],['wings','spikes']],[27],[200,120],
 ['勤勤恳恳采蜜忙。','尾针淬毒保卫蜂巢。']);
// 传说（编号排在最后）
FAM(['焰凰'],['火','飞行'],'bird','spa',[['bigwings','crest','tailflame','crown']],[],[8],
 ['浴火重生的不死神鸟，翼展遮天。']);
FAM(['雷麒'],['电'],'quad','atk',[['horns','bolt','aura']],[],[8],
 ['踏雷而行的圣兽，所过之处雷霆万钧。']);
FAM(['冰麟'],['冰','龙'],'quad','tank',[['icecrystal','horns','aura']],[],[8],
 ['雪山之巅的守望者，呼吸成霜。']);
FAM(['玄龙'],['龙','幽灵'],'serpent','mixspa',[['horns','mask','aura']],[],[6],
 ['古神社封印的幽冥之龙，掌管昼夜。']);
FAM(['星愿兽'],['妖精'],'blob','spa',[['halo','gem','aura']],[],[3],
 ['集齐千个愿望诞生的许愿精灵。']);
// 校正传说种族值到600档
[SP_BY_NAME['焰凰'],SP_BY_NAME['雷麒'],SP_BY_NAME['冰麟'],SP_BY_NAME['玄龙']].forEach(function(sp){
  sp.base=statBase(600,ROLES[sp.role]);sp.exp=Math.round(600/5);});
SP_BY_NAME['星愿兽'].base=statBase(600,ROLES.spa);SP_BY_NAME['星愿兽'].exp=120;
// 工具
function spById(id){for(var i=0;i<SPECIES.length;i++)if(SPECIES[i].id===id)return SPECIES[i];return SPECIES[0];}
