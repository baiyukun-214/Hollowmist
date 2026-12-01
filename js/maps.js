// ===== 世界地图数据 =====
'use strict';
var MAPS={};
function mkMap(id,name,rows,opts){
  var w=0;rows.forEach(function(r){w=Math.max(w,r.length);});
  var grid=rows.map(function(r){while(r.length<w)r+='G';return r;});
  var m=Object.assign({id:id,name:name,w:w,h:grid.length,grid:grid,
    warps:[],npcs:[],grass:[],trainers:[],triggers:[],music:'route',bg:'grass',items:[],snow:false},opts||{});
  MAPS[id]=m;return m;
}
function W(m,x,y,to,tx,ty,dir){m.warps.push({x:x,y:y,to:to,tx:tx,ty:ty,dir:dir||'up'});}
function NPC(m,x,y,dir,sprite,lines,type,extra){
  m.npcs.push(Object.assign({x:x,y:y,dir:dir||'down',sprite:sprite||'man',lines:lines||[],type:type||'talk'},extra||{}));
}
function TRN(m,x,y,dir,sprite,sight,name,cls,team,money,lines){
  m.trainers.push({x:x,y:y,dir:dir||'down',sprite:sprite||'man',sight:sight===undefined?4:sight,name:name,cls:cls||'',
    team:team,money:money||100,lines:lines||null,beat:false,id:name+'@'+m.id});
}
function GRASS(m,x,y,w,h,list){m.grass.push({x:x,y:y,w:w,h:h,list:list});}
function TRIG(m,x,y,w,h,flag,fn){m.triggers.push({x:x,y:y,w:w||1,h:h||1,flag:flag,fn:fn});}
function nm(n){return SP_BY_NAME[n]?SP_BY_NAME[n].id:'m1';}

// ---------- 起风镇 ----------
(function(){
var m=mkMap('home_town','起风镇',[
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGRRRRRGPPGRRRRRGGT',
'TTGBBDBBGPPGBBDBBBGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGGRRRRRRRRRGGGGGGT',
'TTGGBBBBDBBBGGGGGGGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGGGGSSPPGGGGGGGGGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTGGGGGGPPGGGGGGGGGT',
'TTTTTTTTTTTTTTTTTTTT'
],{music:'town',town:true});
W(m,8,0,'route1',10,25,'up');W(m,9,0,'route1',10,25,'up');
W(m,5,5,'home_home',5,7,'up');
W(m,14,5,'home_home2',5,7,'up');
W(m,9,9,'lab',7,8,'up');
NPC(m,12,7,'down','woman',['听说草丛里藏着野生萌兽，别忘带精灵球哦。']);
NPC(m,4,12,'down','boy',['研究所的博士正在等你呢！就在南边。']);
NPC(m,15,11,'down','oldman',['这片大陆叫诺瓦大陆，栖息着156种萌兽。']);
NPC(m,7,12,'down','girl',['妈妈说山道危险，要带上萌兽才能去。']);
})();
// ---------- 玩家家 ----------
(function(){
var m=mkMap('home_home','家',[
'wwwwwwwwwwww',
'w_kk___kk__w',
'w__________w',
'w__bb___q__w',
'w__bb______w',
'w__________w',
'w____t_____w',
'wwww_m_wwwww'
],{music:'town',indoor:true,bg:'gym'});
W(m,5,7,'home_town',6,5,'down');
NPC(m,2,4,'right','woman',['妈妈：路上小心！记得常回来看看。']);
})();
// ---------- 对门邻居家 ----------
(function(){
var m=mkMap('home_home2','邻居家',[
'wwwwwwwwwwww',
'w_kk_____k_w',
'w__________w',
'w____q___bbw',
'w________bbw',
'w__________w',
'w_______t__w',
'wwww_m_wwwww'
],{music:'town',indoor:true,bg:'gym'});
W(m,5,7,'home_town',7,5,'down');
NPC(m,3,4,'down','girl',['小蕾总是一个人往森林里跑，真让人担心。']);
})();
// ---------- 研究所 ----------
(function(){
var m=mkMap('lab','研究所',[
'wwwwwwwwwwwwww',
'w_kk_____kk___w',
'w_____________w',
'w__p______p___w',
'w_____________w',
'w__xxxxxxxxx__w',
'w_____________w',
'w_____________w',
'wwwww__m__wwwww'
],{music:'center',indoor:true,bg:'gym'});
W(m,6,8,'home_town',8,11,'down');
NPC(m,6,4,'down','prof',['欢迎来到萌兽研究所！'],null,{id:'prof'});
NPC(m,3,6,'down','grunt',['（助手）所长的草系萌兽今天格外精神。']);
})();

// ---------- 1号道路 ----------
(function(){
var m=mkMap('route1','1号道路',[
'TTTTTTTTTTPPTTTTTTTT',
'TTTTTTTTTTPPTTTTTTTT',
'TTTTTGGGGGPPGGGTTTTT',
'TTTTTGGGGGPPGGGTTTTT',
'TTTTTTGGGGPPGGTTTTTT',
'TTTTTGGGGGPPGGGGTTTT',
'TTTTTGGGGGPPGGGGTTTT',
'TTTTTTTTTTPPTTTTTTTT',
'TTTTGGGGGPPPGGTTTTTT',
'TTTTGGGGGPPPGGTTTTTT',
'TTTTTTTTTPPTTTTTTTTT',
'TTTGGGGGPPPPGGTTTTTT',
'TTTGGGGGPPPPGGTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTGGGGGGPPGGGGTTTTTT',
'TTGGGGGGPPGGGGTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTPPTTTTTTTTTT',
'TTTTTTTTGPGTTTTTTTTT'
],{music:'route'});
W(m,9,25,'home_town',8,2,'down');
W(m,9,0,'town1',13,21,'up');
GRASS(m,5,2,5,5,[['啾啾鼠',2,4],['绒绒雀',2,4],['城市鸽',2,4],['绿毛虫',2,4]]);
GRASS(m,3,8,4,2,[['啾啾鼠',2,4],['绒绒雀',3,5],['果冻怪',3,5]]);
GRASS(m,3,11,4,3,[['绒绒雀',2,5],['啾啾鼠',2,4],['果冻怪',3,5],['城市鸽',2,4]]);
GRASS(m,2,14,6,3,[['绒绒雀',3,5],['绿毛虫',2,4],['花苞精',3,5]]);
NPC(m,11,16,'down','boy',['草丛会沙沙作响，那是萌兽在靠近！']);
TRN(m,7,18,'left','boy',3,'小捷','捕虫少年',[['绿毛虫',4],['蜂仔',4]],80);
TRN(m,12,10,'right','girl',3,'小梦','爱鸟少女',[['绒绒雀',4],['城市鸽',5]],80);
})();

// ---------- 萌兽中心模板 ----------
function centerMap(id,townId,backX,backY){
  var m=mkMap(id,'萌兽中心',[
  'wwwwwwwwwwwwwww',
  'w_k___________w',
  'w_____________w',
  'w_____________w',
  'w___xxx___xxx_w',
  'w_____________w',
  'w_____________w',
  'w_____________w',
  'w__________p__w',
  'wwwww__m__wwwww'
  ],{music:'center',indoor:true,bg:'gym',center:true,town:townId,_back:{to:townId,tx:backX,ty:backY}});
  NPC(m,5,3,'down','nurse',['欢迎光临萌兽中心！要我帮你的萌兽恢复体力吗？'],'heal');
  NPC(m,11,3,'down','prof',['欢迎光临！需要买点什么吗？'],'shop');
  return m;
}
centerMap('center1','town1',7,7);
centerMap('center2','town2',6,7);
centerMap('center3','town3',7,7);
centerMap('center4','town4',6,7);
centerMap('center5','town5',7,7);
centerMap('center6','town6',6,7);
centerMap('center7','town7',6,7);
centerMap('center8','town8',7,7);

// ---------- 道馆模板 ----------
function gymMap(id,townName,leaderName,badge,sprite,bgT,team,money,intro,win,trainers,gymType){
  var rows=[
  'wwwwwwwwwwwww',
  'w_____Z_____w',
  'w___________w',
  'w___________w',
  'w___________w',
  'w___________w',
  'w___________w',
  'w_____m_____w',
  'wwwwwwwwwwwww'];
  var m=mkMap(id,townName+'道馆',rows,{music:'gym',indoor:true,bg:'gym',gymType:gymType});
  m._back={to:id.replace('gym','town'),tx:17,ty:4};
  m.npcs.push({x:6,y:2,dir:'down',sprite:sprite,lines:[intro],type:'gym',
    leaderName:leaderName,badge:badge,team:team,money:money,winLine:win});
  trainers.forEach(function(t,i){
    m.npcs.push({x:2+i*4,y:4,dir:'down',sprite:t.sprite||'man',lines:[t.line],type:'gymtrainer',
      name:t.name,team:t.team,money:60});
  });
  return m;
}
// 各道馆（warp回城坐标稍后修正）
gymMap('gym1','晨叶市','大岩','岩','hiker','rock',
  [['岩皮犬',11],['岩壳蟹',13]],600,
  '我的岩石防守固若金汤！来试试吧！','岩石也会被水磨圆……收下岩徽章吧。',
  [{name:'石田',sprite:'hiker',line:'岩石的硬汉从不退缩！',team:[['石丸',10]]}],'岩石');
gymMap('gym2','湖畔镇','澜心','水','beauty','water',
  [['气泡鱼',17],['灯笼鱼',18],['涡涡龟',19]],900,
  '水无常形，随我的节奏起舞吧。','流水不争先，水徽章属于你了。',
  [{name:'浪花',sprite:'beauty',line:'想见馆主，先过我这关！',team:[['泥洼蛙',16]]}],'水');
gymMap('gym3','闪电市','雷哲','电','rocker','electric',
  [['电电鼠',22],['雷雏鸟',23],['电纹鳗',25]],1200,
  '雷霆就是我的节拍！嗨起来！','输得心服口服，电徽章拿去吧！',
  [{name:'伏特',sprite:'rocker',line:'感受十万伏特的震撼吧！',team:[['浮云灵',21]]}],'电');
gymMap('gym4','矿山镇','铁拳','拳','hiker','fighting',
  [['拳拳猴',27],['虎纹猫',28],['武斗猴',30]],1600,
  '我的拳头就是通行证！','好拳法！格斗徽章授予你！',
  [{name:'铁山',sprite:'hiker',line:'以拳会友！',team:[['拳拳猴',26]]}],'格斗');
gymMap('gym5','百花市','花语','花','beauty','grass',
  [['花苞精',32],['芽角鹿',33],['藤王蛇',35]],2000,
  '与花朵一起绽放吧！','你的实力像盛开的鲜花，花徽章给你。',
  [{name:'叶芽',sprite:'girl',line:'花草需要呵护，也需要战斗！',team:[['花苞精',31],['飘絮芽',31]]}],'草');
gymMap('gym6','迷心镇','灵莎','心','psychic','psychic',
  [['冥想猫',38],['铃铛灵',39],['梦魇偶',41]],2400,
  '我能看见你内心的迷茫……战胜它！','你的意志比我的心眼更清澈。心徽章收下。',
  [{name:'镜明',sprite:'psychic',line:'命运的丝线将我们相连。',team:[['冥想猫',37],['梦偶',37]]}],'超能');
gymMap('gym7','龙脊镇','龙渊','龙','champ','dragon',
  [['幼鳞龙',43],['云翔龙',44],['鳞甲龙',46],['暴鳞龙',48]],3000,
  '龙是大陆的脊梁，你有胆量挑战吗？','后生可畏！龙徽章是你的了。',
  [{name:'云隐',sprite:'psychic',line:'龙之怒火，你能承受吗？',team:[['云幼龙',43],['雪枭雏',43]]}],'龙');
gymMap('gym8','暮影市','夜刃','暗','boss','dark',
  [['暗影狼',47],['厄夜鸦',48],['月嚎狼',49],['暗夜魔影',51]],3600,
  '在黑暗中，一切伪装都将剥落。','黎明总会到来……暗徽章授予你。',
  [{name:'影卫',sprite:'grunt',line:'黑暗即将吞噬一切！',team:[['暗影狼',46],['小影魅',46]]}],'恶');
// 修正道馆回城 warp
MAPS['gym1'].warps=[{x:6,y:7,to:'town1',tx:17,ty:5,dir:'down'}];
MAPS['gym2'].warps=[{x:6,y:7,to:'town2',tx:17,ty:5,dir:'down'}];
MAPS['gym3'].warps=[{x:6,y:7,to:'town3',tx:17,ty:5,dir:'down'}];
MAPS['gym4'].warps=[{x:6,y:7,to:'town4',tx:17,ty:5,dir:'down'}];
MAPS['gym5'].warps=[{x:6,y:7,to:'town5',tx:17,ty:5,dir:'down'}];
MAPS['gym6'].warps=[{x:6,y:7,to:'town6',tx:17,ty:5,dir:'down'}];
MAPS['gym7'].warps=[{x:6,y:7,to:'town7',tx:17,ty:5,dir:'down'}];
MAPS['gym8'].warps=[{x:6,y:7,to:'town8',tx:17,ty:5,dir:'down'}];

// ---------- 晨叶市 ----------
(function(){
var m=makeTown('town1','晨叶市',{south:true,east:true});
// makeTown 在下方定义，这里补充出口与NPC（warp在文件尾统一追加）
NPC(m,7,13,'down','oldman',['东边穿过缭乱森林就是湖畔镇。听说森林里有可疑的人出没……']);
NPC(m,19,7,'down','woman',['萌兽中心免费治疗，柜台还能购物，电脑可以存取萌兽。']);
NPC(m,4,14,'down','boy',['大岩馆主的岩石系怕水怕草！']);
})();
// ---------- 通用民居 ----------
function houseMap(id,townId,backX,backY,npcSprite,npcLines){
  var m=mkMap(id,'民居',[
  'wwwwwwwwwwww',
  'w_kk_____k_w',
  'w__________w',
  'w___bb___q_w',
  'w___bb_____w',
  'w__________w',
  'w____t_____w',
  'wwwww_m_wwww'
  ],{music:'town',indoor:true,bg:'gym',_back:{to:townId,tx:backX,ty:backY}});
  NPC(m,3,4,'down',npcSprite,npcLines);
  return m;
}
var HOUSE_NPCS=[
 ['woman',['我们家孩子天天嚷着要当冠军。']],
 ['oldman',['诺瓦大陆有156种萌兽，你见过多少了？']],
 ['boy',['听说联盟四天王的实力深不可测！']],
 ['girl',['集齐8枚徽章才能挑战联盟哦。']],
 ['man',['传说古老的神社深处封印着一条龙……']],
 ['woman',['雪山的萌兽都穿着"冰外套"，可爱吧？']],
 ['oldman',['年轻时的我在胜利之路迷了三天三夜。']],
 ['boy',['暗属性馆主夜刃，眼神好吓人……']],
 ['man',['听说有的训练师见过会发光的不死鸟。']],
 ['girl',['许愿精灵只出现在心怀愿望的人面前。']],
 ['oldman',['电气系萌兽雨天特别兴奋，小心静电！']],
 ['woman',['听说矿山的洞穴深处住着圣兽。']]
];
(function(){
 var towns=['town1','town2','town3','town4','town5','town6','town7','town8'];
 for(var t=0;t<8;t++){
   houseMap('house'+(t+1)+'a',towns[t],5,10,HOUSE_NPCS[(t*2)%12][0],HOUSE_NPCS[(t*2)%12][1]);
   houseMap('house'+(t+1)+'b',towns[t],17,10,HOUSE_NPCS[(t*2+1)%12][0],HOUSE_NPCS[(t*2+1)%12][1]);
 }
 // 晨叶市用别名
 MAPS['house1a'].warps=[{x:5,y:7,to:'town1',tx:5,ty:10,dir:'down'}];
 MAPS['house1b'].warps=[{x:5,y:7,to:'town1',tx:17,ty:10,dir:'down'}];
})();

// ---------- 通用城镇生成 ----------
function makeTown(id,name,opts){
  opts=opts||{};
  var G1=opts.snow?'N':'G',T1=opts.snow?'Y':'T';
  var rows=[];
  for(var y=0;y<20;y++){
    var r='';
    for(var x=0;x<26;x++){
      var c=G1;
      if(x<2||x>23||y===0||y===19)c=T1;
      if((x===10||x===11)&&(y===0||y===19))c='P';
      if(y>=2&&y<=18&&(x===10||x===11))c='P';
      if(y===2&&x>=3&&x<=7)c='C';
      if(y===3&&x>=3&&x<=7)c=(x===5)?'D':'B';
      if(y===2&&x>=15&&x<=21)c='V';
      if(y===3&&x>=15&&x<=21)c=(x===17)?'D':'B';
      if(y===8&&x>=3&&x<=8)c='R';
      if(y===9&&x>=3&&x<=8)c=(x===5)?'D':'B';
      if(y===8&&x>=15&&x<=20)c='R';
      if(y===9&&x>=15&&x<=20)c=(x===17)?'D':'B';
      if(y===11&&x>=5&&x<=6)c='S';
      r+=c;
    }
    rows.push(r);
  }
  if(opts.lake){ // 东侧湖
    for(y=13;y<=17;y++)for(var x2=19;x2<=22;x2++){if(rows[y][x2]===G1)rows[y]=rows[y].substring(0,x2)+'W'+rows[y].substring(x2+1);}
  }
  if(opts.north){rows[0]=rows[0].substring(0,10)+'PP'+rows[0].substring(12);}
  if(!opts.south){rows[19]=Array(27).join(T1);}
  if(!opts.north){rows[0]=Array(27).join(T1);}
  if(opts.east){for(y=9;y<=11;y++){rows[y]=rows[y].substring(0,25)+'P';}}
  if(opts.west){for(y=9;y<=11;y++){rows[y]='P'+rows[y].substring(1);}}
  var m=mkMap(id,name,rows,{music:'town',town:true,snow:!!opts.snow,bg:opts.snow?'snow':'grass'});
  W(m,5,3,'center'+id.slice(4),6,9,'up');
  W(m,17,3,'gym'+id.slice(4),6,7,'up');
  W(m,5,9,'house'+id.slice(4)+'a',5,7,'up');
  W(m,17,9,'house'+id.slice(4)+'b',5,7,'up');
  return m;
}
// ---------- 湖畔镇 ----------
(function(){
var m=makeTown('town2','湖畔镇',{lake:true,west:true,north:true});
W(m,0,10,'forest1',23,10,'left');W(m,0,11,'forest1',23,10,'left');
W(m,10,0,'route3',10,24,'up');W(m,11,0,'route3',10,24,'up');
NPC(m,7,13,'down','fisher',['湖里的须鲶胡须特别长，力气也大。']);
NPC(m,20,12,'down','beauty',['澜心馆主的水系又快又滑，用电或草属性应对！']);
TRN(m,13,15,'up','fisher',3,'老钓','钓鱼翁',[['须鲶',14],['河鲨',15]],240);
})();
// ---------- 闪电市 ----------
(function(){
var m=makeTown('town3','闪电市',{west:true,south:true});
W(m,0,10,'route4',22,10,'left');W(m,0,11,'route4',22,10,'left');
W(m,10,19,'route3',10,1,'down');W(m,11,19,'route3',10,1,'down');
NPC(m,6,14,'down','rocker',['城里最近有暗蚀队的人捣乱，电塔都被他们动了手脚！']);
NPC(m,21,13,'down','man',['雷哲馆主的打雷准得吓人，带个地面属性的萌兽吧。']);
TRIG(m,8,5,8,6,'evil1',function(){Overworld.evilEvent1();});
})();
// ---------- 矿山镇 ----------
(function(){
var m=makeTown('town4','矿山镇',{east:true,north:true});
W(m,25,10,'cave1',23,11,'right');W(m,25,11,'cave1',23,11,'right');
W(m,10,0,'route5',10,24,'up');W(m,11,0,'route5',10,24,'up');
NPC(m,7,13,'down','hiker',['山麓洞窟直通闪电市。矿脉里偶尔能捡到好东西。']);
NPC(m,19,14,'down','man',['铁拳馆主每天凌晨四点起来练拳……']);
m.items.push({x:22,y:16,item:'greatball',qty:2,flag:'it_t4_1'});
})();
// ---------- 百花市 ----------
(function(){
var m=makeTown('town5','百花市',{south:true,east:true});
W(m,10,19,'route5',10,1,'down');W(m,11,19,'route5',10,1,'down');
W(m,25,10,'route6',1,10,'right');W(m,25,11,'route6',1,10,'right');
NPC(m,7,13,'down','girl',['全城的花都是花语馆主种的哦。']);
NPC(m,20,13,'down','oldman',['北边迷心镇的居民都有点……神秘。']);
TRIG(m,11,15,3,3,'rival3',function(){Overworld.rivalBattle3();});
})();
// ---------- 迷心镇 ----------
(function(){
var m=makeTown('town6','迷心镇',{west:true,north:true});
W(m,0,10,'route6',23,10,'left');W(m,0,11,'route6',23,10,'left');
W(m,10,0,'route7',10,26,'up');W(m,11,0,'route7',10,26,'up');
NPC(m,6,13,'down','psychic',['古神社在东北方的山坳里，最近有黑衣人出没……']);
NPC(m,19,13,'down','woman',['灵莎馆主能看穿心思，别想骗她。']);
})();
// ---------- 龙脊镇 ----------
(function(){
var m=makeTown('town7','龙脊镇',{south:true,west:true,snow:true});
W(m,10,19,'route7',10,1,'down');W(m,11,19,'route7',10,1,'down');
W(m,0,10,'route8',23,10,'left');W(m,0,11,'route8',23,10,'left');
NPC(m,6,13,'down','champ',['龙系是最强属性！……吗？']);
NPC(m,20,13,'down','oldman',['翻过西边的山就是暮影市，天黑得早，小心赶路。']);
m.items.push({x:4,y:16,item:'maxpotion',qty:1,flag:'it_t7_1'});
})();
// ---------- 暮影市 ----------
(function(){
var m=makeTown('town8','暮影市',{east:true,north:true});
W(m,25,10,'route8',1,10,'right');W(m,25,11,'route8',1,10,'right');
W(m,10,0,'cave2',12,23,'up');W(m,11,0,'cave2',12,23,'up');
NPC(m,6,13,'down','grunt',['……什么？我不是暗蚀队的！只是穿得像而已！']);
NPC(m,20,13,'down','man',['北边的胜利之路通向萌兽联盟。8枚徽章，你有了吗？']);
NPC(m,12,16,'down','oldman',['夜刃馆主的黑暗属性怕虫、怕格斗、怕妖精。']);
})();

// ---------- 2号道路（森林西侧） ----------
(function(){
var m=mkMap('route2','缭乱森林外道',[
'TTTTTTTTTTTTTTTTTTTTTTTTTTT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT',
'TTGGGGGGGGGPPGGGGGGGGGGGGGT'
],{music:'route'});
// 添加草丛与树木纹理
for(var y=1;y<20;y+=1)for(var x=2;x<25;x++){
  if((x%7===3||x%7===4)&&y%3!==0&&x!==10&&x!==11){var r=m.grid[y];
    if(r[x]==='G')m.grid[y]=r.substring(0,x)+'g'+r.substring(x+1);}
}
W(m,1,10,'town1',24,10,'right');
W(m,24,10,'forest1',1,11,'left');
GRASS(m,3,2,6,5,[['绿毛虫',4,6],['啾啾鼠',4,6],['花苞精',4,6],['淘气狸',5,7]]);
GRASS(m,13,12,9,6,[['毒菇宝',5,7],['蜂仔',5,7],['独角蛉',5,8],['淘气狸',5,7]]);
TRN(m,16,4,'down','boy',4,'阿虫','捕虫少年',[['绿毛虫',6],['蜂仔',6],['独角蛉',7]],120);
TRN(m,6,15,'down','girl',4,'小花','花匠',[['花苞精',7],['飘絮芽',7]],140);
NPC(m,14,8,'down','oldman',['森林深处的雾气越来越浓了……']);
})();

// ---------- 缭乱森林 ----------
(function(){
var m=mkMap('forest1','缭乱森林',[
'TTTTTTTTTTTTTTTTTTTTTTTTTT',
'TTGGTGGGGTGGGGGTGGGTGGGGGT',
'TTGGGTGGTGGGGTGGGTGGGTGGGT',
'TTGTGGGGGTGGGGGGGTGGGGTGGT',
'TTGGGTGGGGTGGTGGGGGTGGGGGT',
'TTGGGGGTGGGGGGGTGGGGGTGGGT',
'TTGTGGTGGGTGGGGGGGTGGTGGGT',
'TTGGGGGGGTGGGGTGGGGGGGGGGT',
'TTGGTGGGGGGTGGGGGTGGTGGGGT',
'TTGGGGGTGGGGGGGTGGGGGTGGGT',
'TTGGTGGGGTGGTGGGGGGTGGTGGT',
'TTGGGGGGGGGGGGGGGGGGGGGGGT',
'TTGTGGGTGGGGTGGGGTGGGGTGGT',
'TTGGGGGTGGTGGGGGGGTGGTGGGT',
'TTGGTGGGGGGGTGGTGGGGGGTGGT',
'TTGGGGTGGGGGGGGGGGGTGGGGGT',
'TTGTGGGTGGTGGGGTGGGGGTGGGT',
'TTGGGGGGGGGGGGGGGGGGGGGGGT',
'TTGGTGGGTGGGGGGGTGGTGGGGGT',
'TTTTTTTTTTTTTTTTTTTTTTTTTT'
],{music:'route',forest:true});
for(var y=1;y<19;y++)for(var x=2;x<24;x++){
  if(m.grid[y][x]==='G'&&((x*7+y*13)%10<6))m.grid[y]=m.grid[y].substring(0,x)+'g'+m.grid[y].substring(x+1);
}
W(m,0,11,'route2',23,10,'left');
W(m,23,10,'town2',1,10,'right');
GRASS(m,2,1,21,18,[['绿毛虫',5,8],['毒菇宝',5,8],['独角蛉',6,9],['芽角鹿',7,9],['蜂仔',5,8],['果冻怪',6,8],['小影魅',7,9]]);
TRN(m,6,4,'right','boy',4,'虫太','捕虫少年',[['绿毛虫',8],['毒菇宝',8]],160);
TRN(m,18,8,'down','man',4,'守林','护林员',[['芽角鹿',9],['松果刺猬',9]],180);
TRN(m,9,14,'up','girl',4,'叶叶','植物迷',[['花苞精',8],['毒菇宝',8],['藤纹蛇',9]],200);
TRIG(m,11,5,3,2,'rival2',function(){Overworld.rivalBattle2();});
m.items.push({x:3,y:17,item:'potion',qty:2,flag:'it_f1_1'});
})();

// ---------- 3号道路（湖区） ----------
(function(){
var m=mkMap('route3','3号道路',[
'TTTTTTTTTTPPTTTTTTTTTT',
'TTGGGGGGGGPPGGGGGGGGGT',
'TTWWWWGGGGPPGGGGGGGGGT',
'TTWWWWWGGGPPGGGggGGGT',
'TTWWWWWWWGPPGGgggggGT',
'TTWWWWWWWWPGGgggggggT',
'TTWWWWWWWWPPGGgggggGT',
'TTWWWWWWWWWPGGggggGT',
'TTWWWWWWWWWPPGGGggGGT',
'TTWWWWWWWWWWPPGGGGGGT',
'TTWWWWWWWWWWPPGGGGGGT',
'TTWWWWWWWWWWPPGGGGGgT',
'TTWWWWWWWWWWPPGGGGGGT',
'TTWWWWWWWWWWPPGGGGGGT',
'TTWWWWWWWWWWPPGGGGGGT',
'TTWWWWWWWWWWPPGGGGGGT',
'TTsWWWWWWWWWPPGGGGGGT',
'TTssWWWWWWWWPPGGGGGGT',
'TTsssGGGGGGGPPGGGGGGT',
'TTGGGGGGGGGGPPGGGGGGT',
'TTGGGGGGGGGGPPGGGGGGT',
'TTTTTTTTTTTTPPTTTTTTT',
'TTTTTTTTTTTTPPTTTTTTT'
],{music:'route'});
W(m,10,22,'town2',10,1,'down');
W(m,11,22,'town2',10,1,'down');
W(m,10,0,'town3',10,18,'up');
W(m,11,0,'town3',10,18,'up');
GRASS(m,13,3,7,6,[['浪尖鸥',9,12],['气泡鱼',9,11],['泥洼蛙',10,12],['沙沙鼠',9,11]]);
GRASS(m,14,11,5,6,[['洞穴蝠',10,12],['浪尖鸥',10,12],['须鲶',10,12],['河鲨',11,13]]);
TRN(m,16,8,'down','fisher',3,'河伯','钓鱼翁',[['须鲶',12],['灯笼鱼',12],['河鲨',13]],260);
TRN(m,5,18,'right','boy',3,'小沙','玩沙少年',[['沙沙鼠',11],['泥洼蛙',12]],240);
NPC(m,3,2,'down','fisher',['钓鱼要耐心……啊，又跑了！']);
})();

// ---------- 4号道路 ----------
(function(){
var m=mkMap('route4','4号道路',[
'TTTTTTTTTTTTTTTTTTTTTTTT',
'TTGGGGGGGGGGGGGGGGGGGGGT',
'TTGGGGGggGGGGGGGggGGGGT',
'TTGGGGggggGGGGGggggGGGT',
'TTGGGGGggGGGGGGGggGGGGT',
'TTGGGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGMT',
'TTMMGGGGGGGGGGGGGGGggGT',
'TTMMGGGGGGGGGGGGGGgggGT',
'TTMMGGGGGGGGGGGGGGGggGT',
'TTMMGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGT',
'TTMMGGGgggGGGGGGGGGGGGT',
'TTMMGGgggggGGGGGGGGGGGT',
'TTMMGGGgggGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGT',
'TTMMMMMMMMMMMMMMMMMMMMT'
],{music:'route'});
W(m,22,10,'town3',1,10,'right');
W(m,2,19,'cave1',22,11,'left');
NPC(m,20,6,'down','hiker',['前面的山体挡路，得钻洞窟过去。']);
TRN(m,13,9,'left','hiker',4,'石锤','登山男',[['岩蜥',13],['钻地鼹',14]],280);
TRN(m,6,15,'right','boy',4,'土行','挖洞少年',[['钻地鼹',14],['沙沙鼠',13],['松果刺猬',14]],280);
GRASS(m,5,2,5,3,[['沙沙鼠',11,13],['岩蜥',11,14],['小火蜥',12,14]]);
GRASS(m,15,2,5,3,[['钻地鼹',12,14],['松果刺猬',12,14],['小火蜥',12,14]]);
GRASS(m,5,14,5,3,[['岩蜥',12,14],['钻地鼹',12,15],['磁浮球',13,15]]);
m.items.push({x:21,y:18,item:'superpotion',qty:1,flag:'it_r4_1'});
// 徽章闸门守卫
NPC(m,21,9,'left','guard',['（需要2枚徽章才能通过）'],'gate',{gateBadges:2});
})();

// ---------- 山麓洞窟 ----------
(function(){
var m=mkMap('cave1','山麓洞窟',[
'##########################',
'###....####...#####...####',
'##......##.......###....##',
'#..##.....###....##.....##',
'#..###......##....#....###',
'#....##.....###.......####',
'##....###....##...##....##',
'###....##.....#...###...##',
'##.....###........##....##',
'#...##........###.......##',
'#..###...##......##..##..#',
'#....#...###.....##..##..#',
'##...#....##..........#..#',
'###....##....####...##...#',
'##....####...####...##...#',
'#.....####........##.....#',
'#..##......####....##....#',
'#..###.....####....###...#',
'#........................#',
'##########################'
],{music:'cave',bg:'cave',cave:true});
W(m,23,18,'town4',24,11,'right');
W(m,3,18,'route4',3,18,'left');
// 统一改洞口位置：东口连矿山镇，西口连4号道路
MAPS['cave1'].warps=[{x:25,y:18,to:'town4',tx:24,ty:11,dir:'right'},{x:3,y:19,to:'route4',tx:3,ty:18,dir:'left'}];
m.grid[18]='##......................E#';
m.grid[19]='##########################';
GRASS(m,2,1,22,17,[['洞穴蝠',11,14],['石丸',11,14],['岩蜥',12,15],['钻地鼹',12,15],['磁浮球',13,15],['岩壳蟹',12,15]]);
TRN(m,8,4,'down','hiker',4,'矿工老铁','矿工',[['石丸',14],['岩壳蟹',15],['巨石丸',15]],320);
TRN(m,17,10,'up','grunt',4,'暗蚀队小卒','暗蚀队',[['毒丝蛛',14],['小影魅',14]],200);
NPC(m,20,3,'down','hiker',['深处好像有雷声……不，是蹄声？']);
TRIG(m,5,16,2,2,'legend_raiki',function(){Overworld.legendaryEvent('雷麒',45,'legend_raiki');});
})();

// ---------- 5号道路 ----------
(function(){
var m=mkMap('route5','5号道路',[
'TTTTTTTTTTPPTTTTTTTTT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGggGGGPPGGgggGGGT',
'TTGGggggGGPPGGgggGGGT',
'TTGGGggGGGPPGGgggGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGggggGPPGggggGGGT',
'TTGGGggggGPPGggggGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGggGGGPPGGgggGGGT',
'TTGGGggGGGPPGGgggGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTGGGGGGGGPPGGGGGGGGT',
'TTTTTTTTTTPPTTTTTTTTT'
],{music:'route'});
W(m,10,24,'town4',10,1,'down');
W(m,11,24,'town4',10,1,'down');
W(m,10,0,'town5',10,18,'up');
W(m,11,0,'town5',10,18,'up');
GRASS(m,3,2,7,3,[['拳拳猴',22,25],['虎纹猫',23,25],['猫大使',23,25]]);
GRASS(m,13,2,6,3,[['飘絮灵',22,24],['毒箭蛙',22,24],['果冻怪',22,24]]);
GRASS(m,3,8,6,3,[['铃铛灵',23,25],['猫大使',23,26],['城市鸽',22,24]]);
GRASS(m,3,12,5,3,[['拳拳猴',23,25],['毒箭蛙',23,25],['风铃铃',23,25]]);
TRN(m,5,6,'down','man',4,'拳志','格斗家',[['拳拳猴',24],['武斗猴',25]],480);
TRN(m,16,10,'left','beauty',4,'铃兰','淑女',[['铃铛灵',24],['咪咪猫',24],['猫大使',25]],480);
TRN(m,7,18,'right','rocker',4,'振夫','健身教练',[['虎纹猫',25],['铁掌熊',26]],520);
NPC(m,15,15,'down','hiker',['前面就是百花市，一年四季花香不断。']);
})();

// ---------- 6号道路 ----------
(function(){
var m=mkMap('route6','6号道路',[
'TTTTTTTTTTPPPPTTTTTTTTTTT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGggGGGPPPPPPGGggGGGGT',
'TTGGggggGGPPPPPPGggggGGGT',
'TTGGGggGGGPPPPPPGGggGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGgggGGGPPPPPPGGGggGGGT',
'TTGGgggGGGPPPPPPGGGggGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGggGGGPPPPPPGGGggGGGT',
'TTGGGggGGGPPPPPPGGGggGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTGGGGGGGGPPPPPPGGGGGGGGT',
'TTTTTTTTTTTPPTTTTTTTTTTTT'
],{music:'route'});
W(m,1,10,'town5',24,10,'right');
W(m,22,10,'town6',1,10,'left');
W(m,11,0,'shrine',9,15,'up');
GRASS(m,2,2,6,4,[['冥想猫',26,29],['梦偶',27,29],['风铃铃',27,29]]);
GRASS(m,15,2,6,4,[['独眼小魔',27,30],['毒箭蛙',26,29],['独角蛉',26,28]]);
GRASS(m,2,8,5,3,[['风铃铃',27,30],['铃铛灵',28,30],['梦偶',28,30]]);
GRASS(m,14,13,6,3,[['冥犬',28,30],['小影魅',27,29],['提灯灵',28,30]]);
TRN(m,17,6,'down','psychic',4,'心灵','超能力者',[['冥想猫',28],['梦偶',29],['灵瞳猫',30]],560);
TRN(m,4,14,'right','grunt',4,'暗蚀队小卒','暗蚀队',[['毒丝蛛',28],['暗影狼',29]],240);
TRN(m,8,18,'up','woman',4,'蝶迷','昆虫研究者',[['彩翼蝶',29],['镰刀螳',29],['独角仙蛉',30]],560);
NPC(m,12,3,'down','psychic',['北边的神社……最近能听到奇怪的低鸣。']);
// 神社闸门守卫
NPC(m,10,1,'down','guard',['（北边的古神社，需要6枚徽章才被允许进入）'],'gate',{gateBadges:6});
})();

// ---------- 古神社 ----------
(function(){
var m=mkMap('shrine','古神社',[
'TTTTTTTTTTTTTTTTTTTT',
'TTGGGZZZZZZZGGGGGGT',
'TTGGGZ______ZGGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGG___Z___GGGGGT',
'TTGGGGG__Z__GGGGGGT',
'TTGGGGGG_PP_GGGGGGT',
'TTGGGGGGGPPGGGGGGGT',
'TTTTTTTTTTPTTTTTTTT'
],{music:'shrine',bg:'evil'});
W(m,10,16,'route6',11,1,'down');
NPC(m,9,3,'down','oldman',['这座神社供奉着掌管昼夜的玄龙……']);
TRIG(m,9,4,3,2,'evil_shrine',function(){Overworld.evilShrineEvent();});
TRIG(m,9,6,3,2,'legend_xuanlong',function(){Overworld.xuanlongEvent();});
TRIG(m,9,9,3,1,'legend_star',function(){Overworld.legendaryEvent('星愿兽',60,'legend_star',true);});
GRASS(m,2,10,15,4,[['提灯灵',30,33],['小影魅',30,33],['冥犬',31,33]]);
})();

// ---------- 7号道路（雪道） ----------
(function(){
var m=mkMap('route7','7号道路·雪岭',[
'TTTTTTTTTTPPTTTTTTTTT',
'TTNNNNNNNNPPNNNNNNNNT',
'TTNNNnnNNNPPNNnnnNNNT',
'TTNNnnnnNNPPNNnnnNNNT',
'TTNNNnnNNNPPNNnnnNNNT',
'TTNNNNNNNNPPNNNNNNNNT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNnnnNPPNnnnNNYYT',
'TTYYNNnnnNPPNnnnNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNnnnNPPNnnnNNYYT',
'TTYYNNnnnNPPNnnnNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNnnnPPnnnNNNYYT',
'TTYYNNNnnnPPnnnNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT',
'TTYYNNNNNNPPNNNNNNYYT'
],{music:'snow',bg:'snow',snow:true});
// 雪草丛：把小写n换成g但保留雪色——用enc标记
for(var y=1;y<25;y++)for(var x=2;x<19;x++){
  if(m.grid[y]&&m.grid[y][x]==='n')m.grid[y]=m.grid[y].substring(0,x)+'g'+m.grid[y].substring(x+1);
}
W(m,10,25,'town6',10,1,'down');
W(m,11,25,'town6',10,1,'down');
W(m,10,0,'town7',10,18,'up');
W(m,11,0,'town7',10,18,'up');
GRASS(m,3,2,7,3,[['雪绒兔',32,35],['雪枭雏',32,35],['雪小子',33,35]]);
GRASS(m,13,2,5,3,[['冰晶兔',34,36],['霜绒狐',34,36],['雪枭雏',33,35]]);
GRASS(m,3,7,6,5,[['雪绒兔',33,35],['雪小子',33,36],['果冻怪',33,35]]);
GRASS(m,13,11,5,2,[['冰晶兔',34,37],['雪枭雏',34,36],['冰霜巨人',35,37]]);
GRASS(m,3,16,6,2,[['霜绒狐',35,37],['雪绒兔',34,36],['果冻怪',34,36]]);
TRN(m,16,5,'down','beauty',4,'雪莉','滑雪教练',[['雪绒兔',35],['雪枭雏',35],['极夜枭',36]],700);
TRN(m,5,12,'right','hiker',4,'雪峰','登山男',[['雪小子',36],['冰霜巨人',36]],720);
TRN(m,15,18,'left','oldman',4,'霜翁','隐居老人',[['冰晶兔',36],['霜绒狐',37],['冰霜巨人',37]],760);
TRIG(m,10,3,3,2,'legend_binglin',function(){Overworld.legendaryEvent('冰麟',50,'legend_binglin');});
NPC(m,14,9,'down','woman',['听！山顶传来龙吟……']);
// 雪山闸门
NPC(m,10,1,'left','guard',['（风雪太大，5枚徽章以上才允许通过）'],'gate',{gateBadges:5});
})();

// ---------- 8号道路（暮色谷） ----------
(function(){
var m=mkMap('route8','8号道路·暮色谷',[
'TTTTTTTTTTTTTTTTTTTTTTTTT',
'TTGGGGGGGGGGGGGGGGGGGGGGT',
'TTGGGGGGggGGGGGGGggGGGGT',
'TTGGGGGggggGGGGGggggGGGT',
'TTGGGGGGggGGGGGGGggGGGGT',
'TTGGGGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGZZGT',
'TTMMGGGGGGGGGGGGGGGGZZGT',
'TTMMGGGGGggGGGGGGGGGGGGT',
'TTMMGGGGggggGGGGGGGggGGT',
'TTMMGGGGGggGGGGGGGgggGT',
'TTMMGGGGGGGGGGGGGGGggGT',
'TTMMGGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGgggGGGGGGGGGGGGT',
'TTMMGGGgggggGGGGGGGGGGGT',
'TTMMGGGGgggGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGGT',
'TTMMGGGGGGGGGGGGGGGGGGGT',
'TTMMMMMMMMMMMMMMMMMMMMMM'
],{music:'evil',bg:'evil'});
W(m,23,10,'town7',1,10,'left');
W(m,21,6,'town8',24,11,'right');
GRASS(m,6,2,6,3,[['暗影狼',38,41],['暗羽鸦',38,41],['疾风蝠',39,41]]);
GRASS(m,15,2,6,3,[['独眼小魔',39,42],['千目魔',40,42],['冥犬',40,42]]);
GRASS(m,6,8,6,3,[['暗羽鸦',39,41],['淘气狸',38,40],['小影魅',39,41]]);
GRASS(m,5,14,6,3,[['冥犬',40,42],['月嚎狼',41,43],['千目魔',40,42]]);
TRN(m,17,9,'left','grunt',4,'暗蚀队干部','暗蚀队',[['暗影狼',41],['月嚎狼',42]],820);
TRN(m,8,17,'right','rocker',4,'夜弦','摇滚歌手',[['暗羽鸦',41],['厄夜鸦',42]],820);
TRN(m,13,12,'down','psychic',4,'月读','占卜师',[['千目魔',42],['梦魇偶',42],['冥犬',41]],840);
TRIG(m,22,7,2,2,'legend_yanhuang',function(){Overworld.legendaryEvent('焰凰',50,'legend_yanhuang');});
NPC(m,4,6,'down','oldman',['那块石碑后面据说藏着不死鸟……']);
// 闸门守卫
NPC(m,22,10,'left','guard',['（前往暮影市需要7枚徽章）'],'gate',{gateBadges:7});
})();

// ---------- 胜利之路 ----------
(function(){
var m=mkMap('cave2','胜利之路',[
'############################',
'####.....######.....########',
'###..##........##........###',
'##..####..####...####..##..#',
'#....##....##.....##...#..#',
'##...###...###...###...##.#',
'###...##.....##...##.....##',
'##.....###...###...###..###',
'#..##....#....#.....#....##',
'#..###...##...##...##...###',
'#....#...###..###..##....##',
'##...#....#....#...##...###',
'###...##...##..##...##..###',
'##.....#....#..#.....#..###',
'#..##..##...#..#..##.....##',
'#..##...#...#..#...#..##..#',
'#.....###...#..#...#...#..#',
'##..##.....##..##..##..#..#',
'#..........................#',
'############################'
],{music:'cave',bg:'cave',cave:true});
W(m,12,18,'town8',10,1,'down');
W(m,13,18,'town8',10,1,'down');
MAPS['cave2'].warps=[{x:12,y:18,to:'town8',tx:10,ty:1,dir:'down'},{x:13,y:18,to:'town8',tx:10,ty:1,dir:'down'},{x:13,y:0,to:'league',tx:7,ty:16,dir:'up'},{x:14,y:0,to:'league',tx:7,ty:16,dir:'up'}];
m.grid[0]='#############EE#############';
GRASS(m,2,2,22,16,[['云幼龙',44,47],['盾甲兽',44,47],['峭壁蜥',45,47],['化石翼龙',45,47],['巨石丸',44,46],['齿轮偶',44,46],['雪枭雏',44,46]]);
TRN(m,8,4,'down','hiker',4,'岩斗','登山男',[['磐岩龟',45],['巨石丸',46],['峭壁蜥',46]],900);
TRN(m,18,8,'left','champ',4,'龙套','精英训练师',[['鳞甲龙',46],['云翔龙',46],['暴鳞龙',47]],1000);
TRN(m,5,13,'right','beauty',4,'星野','精英训练师',[['极夜枭',46],['灵瞳猫',46],['梦魇偶',47]],1000);
NPC(m,22,15,'down','man',['穿过这里就是萌兽联盟了！加油！']);
// 联盟闸门守卫
NPC(m,12,17,'down','guard',['（挑战联盟需要集齐8枚徽章）'],'gate',{gateBadges:8});
})();

// ---------- 萌兽联盟 ----------
(function(){
var m=mkMap('league','萌兽联盟',[
'wwwwwwwwwwwwwww',
'w____Z_____Z__w',
'w_____________w',
'w_____________w',
'w_____________w',
'w____Z_____Z__w',
'w_____________w',
'w_____________w',
'w_____________w',
'w_____________w',
'w_____C_______w',
'w_____________w',
'w_____________w',
'w_____________w',
'w_____________w',
'wwwww__m__wwwww'
],{music:'league',bg:'league',indoor:true,league:true,_back:{to:'cave2',tx:13,ty:1}});
NPC(m,5,2,'down','oldman',['我是四天王凛冬。冰之意志，永不动摇！'],'e4',{e4:1,name:'凛冬',team:[['冰晶兔',51],['极夜枭',52],['雪小子',52],['冰霜巨人',54]],money:3000});
NPC(m,11,2,'down','grunt',['四天王蚀骨。毒牙之下，众生平等。'],'e4',{e4:2,name:'蚀骨',team:[['剧毒蛛',51],['魅色毒蛙',52],['瘴气球',52],['疾风蝠',54]],money:3000});
NPC(m,5,5,'down','prof',['四天王铁澜。钢铁之心，坚不可摧。'],'e4',{e4:3,name:'铁澜',team:[['合金甲虫',52],['磁暴球',52],['齿轮巨兵',53],['堡垒兽',55]],money:3000});
NPC(m,11,5,'down','psychic',['我是四天王渡星。星轨之下，命运已定。'],'e4',{e4:4,name:'渡星',team:[['梦魇偶',52],['灵瞳猫',53],['摄心铃',53],['千目魔',55]],money:3000});
NPC(m,8,12,'down','nurse',['挑战四天王前，让我帮你恢复一下状态吧。'],'heal');
TRIG(m,7,7,1,1,'champion',function(){Overworld.championBattle();});
})();
// 孤儿中心地图补登记（town2~town8 warp 已通过模板）
// 修正各镇出口 warp 细节
MAPS['town2'].warps.push({x:0,y:9,to:'forest1',tx:23,ty:11,dir:'left'});
MAPS['town4'].warps.push({x:25,y:9,to:'cave1',tx:24,ty:18,dir:'right'});
MAPS['town3'].warps.push({x:0,y:9,to:'route4',tx:23,ty:10,dir:'left'});
MAPS['town5'].warps.push({x:25,y:9,to:'route6',tx:2,ty:10,dir:'right'});
MAPS['town6'].warps.push({x:0,y:9,to:'route6',tx:21,ty:10,dir:'left'});
MAPS['town7'].warps.push({x:0,y:9,to:'route8',tx:22,ty:10,dir:'right'});
MAPS['town8'].warps.push({x:25,y:9,to:'route8',tx:21,ty:7,dir:'left'});

// 晨叶市出口
(function(){
 var m=MAPS['town1'];
 W(m,10,19,'route1',10,24,'down');W(m,11,19,'route1',10,24,'down');
 W(m,25,10,'route2',2,10,'right');
})();
// ---------- 世界自动修复器 ----------
(function fixWorld(){
  function cl(v,a,b){return v<a?a:v>b?b:v;}
  function findTile(m,ch){for(var y=0;y<m.h;y++)for(var x=0;x<m.w;x++)if(m.grid[y][x]===ch)return{x:x,y:y};return null;}
  function walkable(m,x,y){if(x<0||y<0||x>=m.w||y>=m.h)return false;var d=TILE_DEFS[m.grid[y][x]];return d&&!d.solid;}
  function setTile(m,x,y,ch){m.grid[y]=m.grid[y].substring(0,x)+ch+m.grid[y].substring(x+1);}
  function isWarp(m,x,y){return m.warps.some(function(w){return w.x===x&&w.y===y;});}
  function spiral(m,cx,cy,r,test){
    for(var r2=1;r2<=r;r2++)for(var dy=-r2;dy<=r2;dy++)for(var dx=-r2;dx<=r2;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r2)continue;
      var x=cx+dx,y=cy+dy;
      if(walkable(m,x,y)&&test(m,x,y))return{x:x,y:y};
    }return null;}
  // 回城表
  var BACKS={'home_home':{to:'home_town',tx:5,ty:6},'home_home2':{to:'home_town',tx:14,ty:6},'lab':{to:'home_town',tx:9,ty:10}};
  Object.keys(MAPS).forEach(function(id){
    if(/^house\d[ab]$/.test(id)){
      var n=id.replace(/[^\d]/g,'');
      BACKS[id]={to:'town'+n,tx:id.charAt(id.length-1)==='a'?5:17,ty:10};
    }
  });
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    if(m._back)BACKS[id]=m._back;
  });
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    if(!m.indoor)return;
    var mt=findTile(m,'m');
    if(mt&&BACKS[id]){
      m.warps=m.warps.filter(function(w){return w.x!==mt.x||w.y!==mt.y;});
      m.warps.push({x:mt.x,y:mt.y,to:BACKS[id].to,tx:BACKS[id].tx,ty:BACKS[id].ty,dir:'down'});
    }
  });
  // warp源在实体tile上 → 挖路或挪移
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    m.warps.forEach(function(w){
      if(w.x<0||w.y<0||w.x>=m.w||w.y>=m.h){var mv=spiral(m,Math.max(0,Math.min(m.w-1,w.x)),Math.max(0,Math.min(m.h-1,w.y)),4,function(){return true;});if(mv){w.x=mv.x;w.y=mv.y;}}
      var ch=m.grid[w.y]&&m.grid[w.y][w.x];
      if(!ch)return;
      var d=TILE_DEFS[ch];
      if(!d||d.solid){
        if(ch==='T'||ch==='Y'||ch==='M'||ch==='G'||ch==='N'||ch==='w')setTile(m,w.x,w.y,(ch==='w'||ch==='#')?'m':'P');
        else if(ch==='#')setTile(m,w.x,w.y,'E');
        else{
          var alt=spiral(m,w.x,w.y,3,function(mm,x,y){return !isWarp(mm,x,y)||((x===w.x)&&(y===w.y));});
          if(alt){w.x=alt.x;w.y=alt.y;}
        }
      }
    });
  });
  // warp落点：不可走或落在对方warp源上 → 螺旋找安全落点
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    m.warps.forEach(function(w){
      var t=MAPS[w.to];if(!t)return;
      if(w.tx<0||w.ty<0||w.tx>=t.w||w.ty>=t.h||!walkable(t,w.tx,w.ty)||isWarp(t,w.tx,w.ty)){
        var ok=spiral(t,cl(w.tx,0,t.w-1),cl(w.ty,0,t.h-1),4,function(tt,x,y){return !isWarp(tt,x,y);});
        if(ok){w.tx=ok.x;w.ty=ok.y;}
      }
    });
  });
  // NPC/训练师/道具 站到实体tile上 → 挪开
  function fixChar(m,c){
    if(!c)return;
    if(c.x>=m.w||c.y>=m.h||!walkable(m,c.x,c.y)){
      var alt=spiral(m,cl(c.x,0,m.w-1),cl(c.y,0,m.h-1),3,function(mm,x,y){return !isWarp(mm,x,y);});
      if(alt){c.x=alt.x;c.y=alt.y;}
    }
  }
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    m.npcs.forEach(function(n){fixChar(m,n);});
    m.trainers.forEach(function(t){fixChar(m,t);});
    (m.items||[]).forEach(function(i2){fixChar(m,i2);});
  });
  // 遇敌区内确保是高草tile（可遇敌）
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    (m.grass||[]).forEach(function(g){
      for(var yy=g.y;yy<g.y+g.h;yy++)for(var xx=g.x;xx<g.x+g.w;xx++){
        if(yy<0||yy>=m.h||xx<0||xx>=m.w)continue;
        var ch=m.grid[yy][xx];
        if(ch==='G'||ch==='N'||ch==='.'||ch==='s'||ch==='Q')setTile(m,xx,yy,'g');
      }
    });
  });
  // 孤儿D/E/m tile（无warp的门）改为普通地板，避免视觉误导
  Object.keys(MAPS).forEach(function(id){
    var m=MAPS[id];
    for(var y=0;y<m.h;y++)for(var x=0;x<m.w;x++){
      var ch=m.grid[y][x];
      if((ch==='D'||ch==='E')&&!isWarp(m,x,y))setTile(m,x,y,'B'===ch?'B':'P');
    }
  });
})();
