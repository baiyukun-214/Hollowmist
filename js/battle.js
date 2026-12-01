// ===== 战斗引擎 =====
'use strict';
var Battle={active:null};

function makeMon(spOrId,lvl){
  var sp=typeof spOrId==='string'?spById(spOrId):spOrId;
  var ivs={hp:irange(0,15),atk:irange(0,15),def:irange(0,15),spa:irange(0,15),spd:irange(0,15),spe:irange(0,15)};
  var mon={sp:sp,name:sp.name,lvl:lvl,exp:Math.pow(lvl,3),ivs:ivs,status:null,slp:0,toxN:0,cnf:false,
    moves:latestMoves(sp,lvl),stages:null};
  calcStats(mon);mon.hp=mon.maxhp;
  return mon;
}
function latestMoves(sp,lvl){
  var list=sp.learn.filter(function(e){return e.lv<=lvl;});
  var out=[],seen={};
  list.forEach(function(e){if(!seen[e.mv]){seen[e.mv]=1;out.push(e.mv);}});
  var last4=out.slice(-4);
  return last4.map(function(id){return {mv:id,pp:MOVES[id].pp,maxpp:MOVES[id].pp};});
}
function calcStats(m){
  var L=m.lvl,B=m.sp.base,V=m.ivs;
  m.maxhp=Math.floor((2*B.hp+V.hp)*L/100)+L+10;
  m.atk=Math.floor((2*B.atk+V.atk)*L/100)+5;
  m.def=Math.floor((2*B.def+V.def)*L/100)+5;
  m.spa=Math.floor((2*B.spa+V.spa)*L/100)+5;
  m.spd=Math.floor((2*B.spd+V.spd)*L/100)+5;
  m.spe=Math.floor((2*B.spe+V.spe)*L/100)+5;
}
function expToNext(m){return Math.pow(m.lvl+1,3)-Math.pow(m.lvl,3);}
function resetStages(m){m.stages={atk:0,def:0,spa:0,spd:0,spe:0,acc:0,eva:0,crit:0};}
function stageMult(s){return s>=0?(2+s)/2:2/(2-s);}
function battleAtk(m,cat){
  var v=cat==='phy'?m.atk:m.spa;
  var st=cat==='phy'?m.stages.atk:m.stages.spa;
  v=Math.floor(v*stageMult(st));
  if(cat==='phy'&&m.status==='brn')v=Math.floor(v/2);
  return Math.max(1,v);
}
function battleDef(m,cat){
  var v=cat==='phy'?m.def:m.spd;
  var st=cat==='phy'?m.stages.def:m.stages.spd;
  return Math.max(1,Math.floor(v*stageMult(st)));
}
function battleSpe(m){
  var v=Math.floor(m.spe*stageMult(m.stages.spe));
  if(m.status==='par')v=Math.floor(v/2);
  return Math.max(1,v);
}
function healMonFull(m){m.hp=m.maxhp;m.status=null;m.cnf=false;m.moves.forEach(function(s){s.pp=s.maxpp;});}
var STAT_CN={atk:'攻击',def:'防御',spa:'特攻',spd:'特防',spe:'速度',acc:'命中',eva:'闪避',crit:'要害'};

// ---------- 战斗流程 ----------
// cfg:{kind:'wild'|'trainer',trainer:{name,sprite,cls,money,music,lines:{intro,winLose?}},enemies:[{id,lvl}]或[mon],bg}
Battle.start=function(cfg){
  var enemies=cfg.enemies.map(function(e){return e.sp?e:makeMon(e.id,e.lvl);});
  var pm=G.player.party.filter(function(m){return m.hp>0;})[0]||G.player.party[0];
  resetStages(pm);
  var B={
    cfg:cfg,kind:cfg.kind,
    pmons:G.player.party,pi:0,
    emons:enemies,ei:0,
    pm:pm,em:enemies[0],
    q:[],phase:'q',msg:null,msgT:0,menuIdx:0,moveIdx:0,
    particles:[],shake:0,flash:0,flashC:'#fff',
    entryT:0,t:0,dispHp:{p:pm.hp,e:enemies[0].hp},dispExp:expFrac(pm),
    anim:null,ball:null,faint:null,learn:null,runTries:0,protect:{p:0,e:0},protN:{p:0,e:0},
    turn:0,expGainers:{},result:null,endCb:cfg.onEnd
  };
  resetStages(B.em);
  B.flash=.6;B.flashC='#ffffff';
  Battle.active=B;
  G.mode='battle';
  AudioSys.playMusic(cfg.music||(cfg.kind==='trainer'?'battle':'battle'));
  B.q=qMsg('与'+(cfg.kind==='trainer'?cfg.trainer.name+'展开了战斗！':'野生的'+enemies[0].name+'出现了！'));
  if(cfg.kind==='trainer'&&cfg.trainer&&cfg.trainer.lines&&cfg.trainer.lines.intro)
    B.q=qMsg(cfg.trainer.lines.intro).concat(B.q);
  B.q=B.q.concat([{t:'fn',fn:function(){B.phase='menu';}}]);
  if(cfg.kind==='trainer')sendOut(B,'e');
};
function sendOut(B,side){
  if(side==='e'){
    var m=B.emons[B.ei];B.em=m;resetStages(m);B.dispHp.e=m.hp;
  }else{
    var pm=B.pmons[B.pi];B.pm=pm;resetStages(pm);B.dispHp.p=pm.hp;B.dispExp=expFrac(pm);
  }
}
function expFrac(m){var cur=Math.pow(m.lvl,3),next=Math.pow(m.lvl+1,3);return clamp((m.exp-cur)/(next-cur),0,1);}
function qMsg(t){return [{t:'msg',text:t}];}
function qFn(fn){return [{t:'fn',fn:fn}];}
function qAnim(kind,dur,data){return [{t:'anim',kind:kind,dur:dur||400,data:data||{}}];}
function qWait(ms){return [{t:'wait',ms:ms}];}

Battle.update=function(dt){
  var B=Battle.active;if(!B)return;
  B.t+=dt;
  B.shake=Math.max(0,B.shake-dt*.02);
  B.flash=Math.max(0,B.flash-dt*.003);
  // HP条动画
  B.dispHp.p+=(B.pm.hp-B.dispHp.p)*Math.min(1,dt*.01);
  B.dispHp.e+=(B.em.hp-B.dispHp.e)*Math.min(1,dt*.01);
  B.dispExp+=(expFrac(B.pm)-B.dispExp)*Math.min(1,dt*.008);
  // 粒子
  B.particles=B.particles.filter(function(p){
    p.x+=p.vx*dt*.06;p.y+=p.vy*dt*.06;p.vy+=p.g*dt*.06;p.life-=dt;return p.life>0;});
  // 精灵待机/受击动画计时
  if(B.anim){
    B.anim.t+=dt;
    if(B.anim.t>=B.anim.dur){B.anim=null;advance(B);}
    return;
  }
  // 消息打字机
  if(B.phase==='msg'){
    B.msgT+=dt*(G.options.textSpeed>=2?1.7:1);
    B.msgShown=Math.min(B.msg.length,Math.floor(B.msgT/22));
    if(B.msgShown>=B.msg.length){
      if(B.msgT>B.msg.length*22+700)advance(B);
      else if(consumeConfirm()||consumeCancel())advance(B);
    }else if(consumeConfirm()){B.msgT=B.msg.length*22;}
    return;
  }
  if(B.phase==='wait'){B.waitT-=dt;if(B.waitT<=0||consumeConfirm()){B.phase='q';advance(B);}return;}
  if(B.phase==='menu'){battleMenuInput(B);return;}
  if(B.phase==='moves'){moveMenuInput(B);return;}
  if(B.phase==='learn'){learnInput(B);return;}
  if(B.phase==='q'){advance(B);}
};
function nCharBase(B){return 0;}
function advance(B){
  if(B.q.length===0){
    if(B.result){finishBattle(B);}
    else B.phase='menu';
    return;
  }
  var s=B.q.shift();
  if(s.t==='msg'){B.phase='msg';B.msg=s.text;B.msgT=0;B.msgShown=0;}
  else if(s.t==='fn'){s.fn(B);if(B.phase==='menu'||B.phase==='learn')return;advance(B);}
  else if(s.t==='wait'){B.phase='wait';B.waitT=s.ms;}
  else if(s.t==='anim'){B.phase='anim';B._hitSpawned=false;B.anim={kind:s.kind,t:0,dur:s.dur,data:s.data};}
  else if(s.t==='menu'){B.phase='menu';B.menuIdx=0;}
  else if(s.t==='moves'){B.phase='moves';B.moveIdx=0;}
  else if(s.t==='call'){var steps=s.fn(B)||[];B.q=steps.concat(B.q);advance(B);}
}
// ---------- 主菜单 ----------
var BATTLE_MENU=['战斗','背包','队伍','逃跑'];
function battleMenuInput(B){
  if(consumeKey('ArrowUp')){B.menuIdx=(B.menuIdx+2)%4;AudioSys.sfx('menu');}
  if(consumeKey('ArrowDown')){B.menuIdx=(B.menuIdx+1)%4;AudioSys.sfx('menu');}
  if(consumeConfirm()){
    AudioSys.sfx('confirm');
    if(B.menuIdx===0){B.phase='moves';B.moveIdx=0;}
    else if(B.menuIdx===1){openBagInBattle(B);}
    else if(B.menuIdx===2){openPartyInBattle(B);}
    else tryRun(B);
  }
}
function moveMenuInput(B){
  var mv=B.pm.moves;
  var allDry=mv.every(function(s){return s.pp<=0;});
  if(consumeKey('ArrowUp')){B.moveIdx=(B.moveIdx+mv.length-1)%mv.length;AudioSys.sfx('menu');}
  if(consumeKey('ArrowDown')){B.moveIdx=(B.moveIdx+1)%mv.length;AudioSys.sfx('menu');}
  if(consumeCancel()){B.phase='menu';AudioSys.sfx('cancel');}
  if(consumeConfirm()){
    if(allDry){AudioSys.sfx('confirm');beginTurn(B,{who:'p',slot:0,struggle:true});return;}
    var slot=mv[B.moveIdx];
    if(slot.pp<=0){B.q=qMsg('PP不足！');B.phase='q';return;}
    AudioSys.sfx('confirm');
    beginTurn(B,{who:'p',slot:B.moveIdx});
  }
}
// ---------- 回合处理 ----------
function beginTurn(B,pChoice){
  B.turn++;
  var eChoice={who:'e',slot:aiChoose(B)};
  var acts=[pChoice,eChoice];
  acts.sort(function(a,b){
    var ma=B.pm.moves[a.slot],mb=B.pm.moves[b.slot];
    var pa=ma?ma.pri||MOVES[ma.mv].pri:0,pb=mb?mb.pri||MOVES[mb.mv].pri:0;
    if(pa!==pb)return pb-pa;
    var sa=battleSpe(a.who==='p'?B.pm:B.em),sb=battleSpe(b.who==='p'?B.pm:B.em);
    if(sa!==sb)return sb-sa;
    return Math.random()<.5?1:-1;
  });
  var steps=[];
  acts.forEach(function(a){steps.push({t:'call',fn:function(B2){return actSteps(B2,a);}});});
  steps.push({t:'call',fn:endOfTurnSteps});
  steps.push({t:'call',fn:function(B2){ // 回合结束检查战况
    if(!B2.result&&B2.pm.hp<=0)B2.q=playerFaintSteps(B2).concat(B2.q);
    return null;
  }});
  B.phase='q';B.q=steps;
}
function actSteps(B,a){
  var atkM=a.who==='p'?B.pm:B.em,defM=a.who==='p'?B.em:B.pm;
  if(atkM.hp<=0)return null; // 已倒下
  B.expGainers[a.who==='p'?B.pm.sp.id:'-']=1;
  var slot=(a.who==='p'&&a.struggle)?{mv:'struggle',pp:9,maxpp:9}:atkM.moves[a.slot];if(!slot)return null;
  var mv=MOVES[slot.mv];
  var st=[];
  // 保护判定
  if(mv.eff&&mv.eff.protect){
    var key=a.who==='p'?'p':'e';
    B.protN[key]++;
    if(B.protN[key]===1||Math.random()<1/Math.pow(2,B.protN[key])){
      B.protect[key]=1;
      st=qMsg(atkM.name+'摆出了防御姿态！');
    }else st=qMsg(atkM.name+'的防御失败了！');
    return st.concat(qFn(function(){if(a.who!=='p')B.protect.e=1;}));
  }
  B.protN[a.who==='p'?'p':'e']=0;
  // 行动限制检查
  var pre=preCheck(B,atkM);
  if(pre)return pre;
  slot.pp--;
  st=qMsg(atkM.name+'使用了'+mv.name+'！');
  st=st.concat(qAnim('cast',mv.cat==='phy'?360:520,{side:a.who,type:mv.type,cat:mv.cat}));
  // 命中判定
  var accMult=stageMult(atkM.stages.acc)/stageMult(defM.stages.eva);
  var hitRoll=mv.acc===0?9999:mv.acc*accMult;
  if(!(mv.eff&&mv.eff.always)&&Math.random()*100>hitRoll){
    return st.concat(qMsg('但是没有命中…'));
  }
  // 对手保护
  var protKey=a.who==='p'?'e':'p';
  if(B.protect[protKey]){
    st=st.concat(qAnim('hit',300,{side:protKey,type:mv.type,prot:true}));
    st=st.concat(qMsg(defM.name+'防住了攻击！'));
    return st.concat(qFn(function(){B.protect[protKey]=0;}));
  }
  B.protect[protKey]=0;
  if(mv.cat==='sta'){
    return st.concat(statusMoveSteps(B,a,atkM,defM,mv));
  }
  // 伤害技
  return st.concat({t:'call',fn:function(){return damageSteps(B,a,atkM,defM,mv);}});
}
function preCheck(B,m){
  if(m.status==='slp'){
    if(m.slp>0){m.slp--;return qMsg(m.name+'睡得正香…');}
    m.status=null;return qMsg(m.name+'醒来了！');
  }
  if(m.status==='frz'){
    if(Math.random()<.2){m.status=null;return qMsg(m.name+'的冰冻解除了！');}
    return qMsg(m.name+'被冻住了，动弹不得！');
  }
  if(m.status==='par'&&Math.random()<.25)return qMsg(m.name+'麻痹了，无法动弹！');
  if(m.cnf){
    if(Math.random()<.5){
      var dmg=Math.max(1,Math.floor((((2*m.lvl/5+2)*40*m.atk/m.def)/50+2)));
      m.hp=Math.max(0,m.hp-dmg);
      return qMsg(m.name+'在混乱中撞向了自己！').concat(qAnim('hit',350,{side:m===B.pm?'p':'e',type:'超能',self:true}));
    }
  }
  return null;
}
function damageSteps(B,a,atkM,defM,mv){
  var L=atkM.lvl,P=mv.pow,A,D;
  if(mv.eff&&mv.eff.fixed==='lvl'){P=L;A=L;D=1;}
  if(mv.eff&&typeof mv.eff.fixed==='number'){P=mv.eff.fixed;}
  var dmg;
  if(mv.eff&&mv.eff.fixed==='lvl'){
    dmg=L;
  }else{
    A=battleAtk(atkM,mv.cat);D=battleDef(defM,mv.cat);
    dmg=Math.floor(Math.floor(Math.floor(2*L/5+2)*P*A/D/50)+2);
  }
  // 属性倍率
  var mult=typeMult(mv.type,defM.sp.types);
  if(mult>0)dmg=Math.floor(dmg*mult);
  // 本系加成
  var stab=atkM.sp.types.indexOf(mv.type)>=0?1.5:1;
  if(mult>0)dmg=Math.floor(dmg*stab);
  // 暴击
  var critRate=1/24*(atkM.stages.crit>=1?4:1);
  var crit=Math.random()<critRate;
  if(crit)dmg=Math.floor(dmg*1.5);
  // 随机
  dmg=Math.max(mult===0?0:1,Math.floor(dmg*(0.85+Math.random()*0.15)));
  var st=[];
  if(mult===0){
    st=st.concat(qMsg(defM.name+'不受'+mv.type+'属性攻击的影响…'));
    return st;
  }
  var effTxt=mult>=2?'效果绝佳！':(mult>=1.5?'效果不错！':(mult<=.5?'效果不太理想…':''));
  st=st.concat(qFn(function(){
    defM.hp=Math.max(0,defM.hp-dmg);
    if(effTxt==='效果绝佳！')AudioSys.sfx('superhit');
    else if(effTxt)AudioSys.sfx('weakhit');else AudioSys.sfx('hit');
  }));
  st=st.concat(qAnim('hit',380,{side:a.who==='p'?'e':'p',type:mv.type,dmg:dmg,crit:crit,mult:mult}));
  if(crit)st=st.concat(qMsg('击中了要害！'));
  if(effTxt)st=st.concat(qMsg(effTxt));
  // 特效：吸血/反伤/异常/能力/畏缩
  var eff=mv.eff||{};
  st=st.concat({t:'call',fn:function(){
    var s2=[];
    if(defM.hp>0){
      if(eff.st&&Math.random()<(eff.st.chance||1)&&canStatus(defM,eff.st.status)){
        applyStatus(B,defM,eff.st.status);
        s2=s2.concat(qMsg(defM.name+STATUS_NAMES[eff.st.status]+'了！'));
      }
      if(eff.stat&&Math.random()<(eff.stat.chance!==undefined?eff.stat.chance:1)){
        var tgt=eff.stat.tgt==='self'?atkM:defM;
        applyStat(B,tgt,eff.stat.s,eff.stat.v);
        var tname=tgt.name,change=(eff.stat.v>0?'提高':'降低')+Math.abs(eff.stat.v)!==''?'': '';
        s2=s2.concat(qMsg(tgt.name+'的'+STAT_CN[eff.stat.s]+(Math.abs(eff.stat.v)>=2?(eff.stat.v>0?'大幅':'大幅'):'')+(eff.stat.v>0?'提高了！':'降低了！')));
      }
      if(eff.flinch&&Math.random()<eff.flinch){
        defM._flinch=true;
      }
    }
    if(eff.drain&&dmg>0){
      var heal=Math.max(1,Math.floor(dmg*eff.drain));
      atkM.hp=Math.min(atkM.maxhp,atkM.hp+heal);
      s2=s2.concat(qMsg(atkM.name+'吸取了体力！'));
    }
    if(eff.recoil&&dmg>0){
      var rec=Math.max(1,Math.floor(dmg*eff.recoil));
      atkM.hp=Math.max(0,atkM.hp-rec);
      s2=s2.concat(qMsg(atkM.name+'受到了反作用力伤害！'));
    }
    if(eff.selfstatcnf&&atkM.hp>0&&Math.random()<.7){
      atkM.cnf=true;s2=s2.concat(qMsg(atkM.name+'混乱了！'));
    }
    return s2;
  }});
  st=st.concat({t:'call',fn:function(){
    if(defM.hp<=0)return faintSteps(B,defM);
    return null;}});
  return st;
}
function statusMoveSteps(B,a,atkM,defM,mv){
  var eff=mv.eff||{};
  var st=[];
  if(eff.selfstat){
    eff.selfstat.forEach(function(ss){
      applyStat(B,atkM,ss.s,ss.v);
      st=st.concat(qMsg(atkM.name+'的'+STAT_CN[ss.s]+(ss.v>0?'提高了！':'降低了！')));
    });
    return st;
  }
  if(eff.heal){
    if(eff.sleepself){
      atkM.hp=atkM.maxhp;atkM.status='slp';atkM.slp=2;
      st=st.concat(qMsg(atkM.name+'睡了一觉，回复了体力！'));
    }else{
      var before=atkM.hp;
      atkM.hp=Math.min(atkM.maxhp,atkM.hp+Math.floor(atkM.maxhp*eff.heal));
      if(atkM.hp===before)st=st.concat(qMsg('但是没有效果…'));
      else st=st.concat(qAnim('heal',400,{side:a.who})).concat(qMsg(atkM.name+'回复了体力！'));
    }
    return st;
  }
  if(eff.status){
    if(Math.random()*100<=(mv.acc||100)){
      if(canStatus(defM,eff.status)){
        applyStatus(B,defM,eff.status);
        st=st.concat(qAnim('statusfx',350,{side:a.who==='p'?'e':'p',status:eff.status}));
        st=st.concat(qMsg(defM.name+STATUS_NAMES[eff.status]+'了！'));
      }else st=st.concat(qMsg('对'+defM.name+'没有效果…'));
    }else st=st.concat(qMsg('但是没有命中…'));
    return st;
  }
  if(eff.stat){
    var tgt=eff.stat.tgt==='self'?atkM:defM;
    var ok=applyStat(B,tgt,eff.stat.s,eff.stat.v);
    if(ok)st=st.concat(qMsg(tgt.name+'的'+STAT_CN[eff.stat.s]+(Math.abs(eff.stat.v)>=2?'大幅':'')+(eff.stat.v>0?'提高了！':'降低了！')));
    else st=st.concat(qMsg('但是没有效果…'));
    return st;
  }
  return st.concat(qMsg('但是什么也没有发生…'));
}
function canStatus(m,st){
  if(st==='psn'||st==='tox')return m.sp.types.indexOf('毒')<0&&m.sp.types.indexOf('钢')<0&&!m.status;
  if(st==='brn')return m.sp.types.indexOf('火')<0&&!m.status;
  if(st==='par')return m.sp.types.indexOf('电')<0&&!m.status;
  if(st==='slp'||st==='frz')return !m.status;
  if(st==='cnf')return !m.cnf;
  return true;
}
function applyStatus(B,m,st){
  if(st==='slp')m.slp=irange(1,3);
  if(st==='tox')m.toxN=0;
  m.status=st;
}
function applyStat(B,m,s,v){
  var cur=m.stages[s]||0;
  var nv=clamp(cur+v,-6,6);
  m.stages[s]=nv;
  return nv!==cur;
}
function endOfTurnSteps(B){
  var st=[];
  [['p',B.pm],['e',B.em]].forEach(function(pair){
    var m=pair[1];if(m.hp<=0)return;
    var side=pair[0];
    if(m.status==='psn'||m.status==='tox'){
      var n=m.status==='tox'?++m.toxN:1;
      var d=Math.max(1,Math.floor(m.maxhp*n/16));
      m.hp=Math.max(0,m.hp-d);
      st=st.concat(qMsg(m.name+'受到了'+(m.status==='tox'?'剧毒':'毒')+'的伤害！'));
    }
    if(m.status==='brn'){
      var d2=Math.max(1,Math.floor(m.maxhp/16));
      m.hp=Math.max(0,m.hp-d2);
      st=st.concat(qMsg(m.name+'受到了灼伤的伤害！'));
    }
  });
  st=st.concat({t:'call',fn:function(B2){
    var s2=[];
    if(B2.pm.hp<=0&&B2.em.hp<=0)return playerFaintSteps(B2);
    if(B2.pm.hp<=0)return playerFaintSteps(B2);
    if(B2.em.hp<=0)return faintSteps(B2,B2.em);
    return s2;}});
  return st;
}
// ---------- 倒下与经验 ----------
function faintSteps(B,m){
  var st=[];
  var isEnemy=m===B.em||B.emons.indexOf(m)>=0;
  AudioSys.sfx('faint');
  st=st.concat(qAnim('faint',500,{side:isEnemy?'e':'p'}));
  st=st.concat(qFn(function(){m.hp=0;}));
  st=st.concat(qMsg((B.kind==='wild'&&isEnemy?'野生的':'')+m.name+'倒下了！'));
  if(isEnemy){
    // 经验
    var gain=Math.floor(m.sp.exp*m.lvl/7*(B.kind==='trainer'?1.5:1));
    var learners=B.pmons.filter(function(x){return x.hp>0&&!x._expd;});
    learners.forEach(function(x){x._expd=true;});
    st=st.concat({t:'call',fn:function(B2){return expSteps(B2,B2.pm,gain);}});
    st=st.concat({t:'call',fn:function(B2){
      // 敌方下一只或胜利
      if(B2.ei<B2.emons.length-1){
        B2.ei++;
        var nm=B2.emons[B2.ei];
        var s2=qMsg(B2.cfg.trainer?B2.cfg.trainer.name+'派出了'+nm.name+'！':'野生的'+nm.name+'出现了！');
        s2=s2.concat(qFn(function(){sendOut(B2,'e');}));
        s2=s2.concat(qAnim('send',400,{side:'e'}));
        return s2;
      }
      return victorySteps(B2);
    }});
  }
  return st;
}
function expSteps(B,m,gain){
  var st=[];
  st=st.concat(qFn(function(){B.expGain=gain;}));
  st=st.concat(qMsg(m.name+'获得了'+gain+'点经验值！'));
  st=st.concat({t:'call',fn:function(){return applyExp(B,B.pm,gain);}});
  return st;
}
function applyExp(B,m,gain){
  var st=[];
  m.exp+=gain;
  while(m.lvl<100&&m.exp>=Math.pow(m.lvl+1,3)){
    m.lvl++;
    var oldMax=m.maxhp;
    calcStats(m);
    m.hp=Math.min(m.maxhp,m.hp+(m.maxhp-oldMax));
    AudioSys.sfx('levelup');
    st=st.concat(qMsg(m.name+'升到了'+m.lvl+'级！'));
    // 学技能
    m.sp.learn.forEach(function(e){
      if(e.lv===m.lvl){
        var has=m.moves.some(function(s){return s.mv===e.mv;});
        if(!has){
          if(m.moves.length<4){
            m.moves.push({mv:e.mv,pp:MOVES[e.mv].pp,maxpp:MOVES[e.mv].pp});
            st=st.concat(qMsg(m.name+'学会了'+MOVES[e.mv].name+'！'));
          }else{
            st=st.concat({t:'call',fn:function(B2){
              B2.learn={mon:m,mv:e.mv,idx:0};
              return qMsg(m.name+'想要学习'+MOVES[e.mv].name+'，但要忘掉一个技能。').concat(qFn(function(B3){B3.phase='learn';}));
            }});
          }
        }
      }
    });
  }
  return st;
}
function learnInput(B){
  var lr=B.learn;if(!lr){B.phase='q';return;}
  var opts=lr.mon.moves.length+1; // 4旧+放弃
  if(consumeKey('ArrowUp')){lr.idx=(lr.idx+opts)%(opts);AudioSys.sfx('menu');}
  if(consumeKey('ArrowDown')){lr.idx=(lr.idx+1)%(opts);AudioSys.sfx('menu');}
  if(consumeConfirm()){
    AudioSys.sfx('confirm');
    if(lr.idx<lr.mon.moves.length){
      var old=MOVES[lr.mon.moves[lr.idx].mv].name;
      lr.mon.moves[lr.idx]={mv:lr.mv,pp:MOVES[lr.mv].pp,maxpp:MOVES[lr.mv].pp};
      B.q=qMsg(lr.mon.name+'忘掉了'+old+'，学会了'+MOVES[lr.mv].name+'！').concat(B.q);
    }else{
      B.q=qMsg(lr.mon.name+'没有学习'+MOVES[lr.mv].name+'。').concat(B.q);
    }
    B.learn=null;B.phase='q';
  }
}
function playerFaintSteps(B){
  var alive=B.pmons.filter(function(m){return m.hp>0;});
  if(alive.length>0){
    var st=[];
    st=st.concat(qMsg('接下来派谁上场？'));
    st=st.concat(qFn(function(){openPartyInBattle(B,true);}));
    return st;
  }
  // 全灭
  B.result='lose';
  return qMsg('你的萌兽全部倒下了……眼前一黑！').concat(
    qFn(function(){AudioSys.stopMusic();}));
}
function victorySteps(B){
  B.result='win';
  var st=[];
  AudioSys.playMusic('victory');
  if(B.kind==='trainer'&&B.cfg.trainer){
    var tr=B.cfg.trainer;
    st=st.concat(qMsg('你击败了'+tr.name+'！'));
    if(tr.lines&&tr.lines.win)st=st.concat(qMsg(tr.lines.win));
    var money=tr.money||Math.max(1,B.emons.length*80);
    G.player.money+=money;
    st=st.concat(qMsg('获得了'+money+'金币！'));
  }
  if(B.cfg.trainer&&B.cfg.trainer.badge){
    var bd=B.cfg.trainer.badge;
    if(G.player.badges.indexOf(bd)<0){
      G.player.badges.push(bd);
      st=st.concat(qWait(400));
      st=st.concat(qFn(function(){AudioSys.sfx('badge');}));
      st=st.concat(qMsg('获得了'+bd+'徽章！'));
    }
  }
  st=st.concat({t:'call',fn:function(B2){return evolutionSteps(B2);}});
  return st;
}
function evolutionSteps(B){
  var st=[];
  B.pmons.forEach(function(m){
    if(m.hp>0&&m.sp.evo&&m.lvl>=m.sp.evo.lv&&!m._noEvo){
      var oldName=m.name;
      var to=spById(m.sp.evo.to);
      m._evolved=to;
      st=st.concat(qMsg('咦？'+m.name+'的样子……'));
      st=st.concat(qAnim('evolve',1600,{mon:m,side:'p'}));
      st=st.concat(qFn(function(){
        m.sp=to;m.name=to.name;calcStats(m);m.hp=Math.min(m.maxhp,m.hp+20);
        dexRegister(to.id,'caught');
        m.moves.forEach(function(s){});
        // 进化后尝试学新技能
        var learned=[];
        to.learn.forEach(function(e){
          if(e.lv<=m.lvl&&!m.moves.some(function(s){return s.mv===e.mv;}))learned.push(e.mv);
        });
        learned.slice(-2).forEach(function(mvid){
          if(m.moves.length<4){m.moves.push({mv:mvid,pp:MOVES[mvid].pp,maxpp:MOVES[mvid].pp});
            st.splice(st.length-0,0,{t:'msg',text:m.name+'学会了'+MOVES[mvid].name+'！'});}
        });
      }));
      st=st.concat(qMsg('恭喜！'+oldName+'进化成了'+to.name+'！'));
    }
  });
  return st;
}
function tryRun(B){
  if(B.kind==='trainer'){B.q=qMsg('训练师对决中不能逃跑！');B.phase='q';return;}
  B.runTries++;
  var odds=(battleSpe(B.pm)*128/Math.max(1,battleSpe(B.em))+30*B.runTries)/256;
  if(Math.random()<odds){
    AudioSys.sfx('cancel');
    B.result='run';
    B.q=qMsg('成功逃走了！');
  }else{
    B.q=qMsg('没能逃掉！');
    B.q=B.q.concat({t:'call',fn:function(B2){return enemyFreeAct(B2);}});
  }
  B.phase='q';
}
function enemyFreeAct(B){
  return actSteps(B,{who:'e',slot:aiChoose(B)})||[];
}
// ---------- AI ----------
function aiChoose(B){
  var m=B.em,t=B.pm;
  var best=0,bestScore=-1;
  m.moves.forEach(function(slot,i){
    if(slot.pp<=0)return;
    var mv=MOVES[slot.mv],score=0;
    if(mv.cat==='phy'||mv.cat==='spe'){
      var A=battleAtk(m,mv.cat),D=battleDef(t,mv.cat);
      var est=(2*m.lvl/5+2)*mv.pow*A/D/50+2;
      est*=typeMult(mv.type,t.sp.types);
      est*=m.sp.types.indexOf(mv.type)>=0?1.5:1;
      score=est*(mv.acc===0?1:mv.acc/100);
      if(est>=t.hp)score+=200; // 可能击杀
    }else{
      score=35+Math.random()*20;
      if(mv.eff&&mv.eff.heal&&m.hp<m.maxhp*.5)score=120;
      if(mv.eff&&mv.eff.protect)score=20+Math.random()*15;
      if(B.turn>3)score*=.5;
    }
    score+=Math.random()*25;
    if(B.kind==='wild')score=Math.random()*100; // 野生随机
    if(score>bestScore){bestScore=score;best=i;}
  });
  return best;
}
// ---------- 战斗中背包/队伍 ----------
function openBagInBattle(B){
  Menu.open('bag',{inBattle:true,onUse:function(item,slotIdx){
    Menu.close();
    var it=ITEMS[item];
    var steps=[];
    steps=steps.concat(qMsg('使用了'+it.name+'！'));
    steps=steps.concat(qFn(function(){
      G.player.bag[item]--;
      if(G.player.bag[item]<=0)delete G.player.bag[item];
    }));
    if(it.kind==='ball'){
      if(B.kind==='trainer'){
        steps=steps.concat(qMsg('不能对别人的萌兽使用精灵球！'));
        steps=steps.concat({t:'fn',fn:function(){B.phase='menu';}});
        B.q=steps;B.phase='q';return;
      }
      steps=steps.concat({t:'call',fn:function(){return catchSteps(B,it);}});
    }else{
      steps=steps.concat({t:'call',fn:function(){
        var r=useItemOnMon(it,B.pm);
        var s2=[];
        if(r==='heal')s2=s2.concat(qAnim('heal',400,{side:'p'})).concat(qMsg(B.pm.name+'回复了体力！'));
        else if(r==='status')s2=s2.concat(qMsg(B.pm.name+'的状态恢复了！'));
        else if(r==='revive')s2=s2.concat(qMsg(B.pm.name+'振作了起来！'));
        else s2=s2.concat(qMsg('但是没有效果…'));
        s2=s2.concat({t:'call',fn:function(B2){return enemyFreeAct(B2);}});
        return s2;}});
    }
    B.q=steps;B.phase='q';
  },onClose:function(){Menu.close();B.phase='menu';}});
}
function openPartyInBattle(B,forced){
  Menu.open('party',{inBattle:true,onPick:function(idx){
    var m=G.player.party[idx];
    if(m.hp<=0){Menu.toast('它已经倒下了…');return;}
    if(m===B.pm&&!forced){Menu.toast('它已经在场上了！');return;}
    Menu.close();
    var steps=[];
    if(!forced){
      steps=steps.concat(qMsg('回来吧，'+B.pm.name+'！'));
      steps=steps.concat(qAnim('recall',300,{side:'p'}));
    }
    steps=steps.concat(qMsg('就决定是你了，'+m.name+'！'));
    steps=steps.concat(qFn(function(){B.pi=idx;sendOut(B,'p');}));
    steps=steps.concat(qAnim('send',400,{side:'p'}));
    if(!forced)steps=steps.concat({t:'call',fn:function(B2){return enemyFreeAct(B2);}});
    B.q=steps;B.phase='q';
  },onClose:function(){
    Menu.close();
    if(forced&&B.pm.hp<=0){openPartyInBattle(B,true);return;}
    B.phase='menu';
  }});
}
function formedDeadCheck(B){return false;}
// ---------- 捕捉 ----------
function catchSteps(B,ball){
  var m=B.em;
  var statusB=m.status==='slp'||m.status==='frz'?2:(m.status?1.5:1);
  var a=(3*m.maxhp-2*m.hp)*m.sp.catch*ball.rate/(3*m.maxhp)*statusB;
  var shakes;
  if(a>=255)shakes=4;
  else{
    var b=1048560/Math.sqrt(Math.sqrt(16711680/a));
    shakes=0;
    for(var i=0;i<4;i++){if(Math.random()*65536<b)shakes++;else break;}
  }
  var steps=[];
  steps=steps.concat(qFn(function(){AudioSys.sfx('throw');}));
  steps=steps.concat(qAnim('ball',700,{shakes:Math.min(shakes,3),caught:shakes>=4}));
  if(shakes>=4){
    steps=steps.concat(qFn(function(){
      AudioSys.sfx('catchclick');
      dexRegister(m.sp.id,'caught');
      m.hp=Math.max(1,m.hp);
      if(G.player.party.length<6){G.player.party.push(m);m.stages=null;}
      else{G.player.box.push(m);m.stages=null;}
      B.result='caught';
    }));
    steps=steps.concat(qMsg('太好了！成功捉到了'+m.name+'！'));
    if(G.player.party.length<=6)steps=steps.concat({t:'call',fn:function(B2){return expSteps(B2,B2.pm,Math.floor(m.sp.exp*m.lvl/7/2));}});
  }else{
    steps=steps.concat(qMsg('可恶！'+m.name+'挣脱了！'));
    steps=steps.concat({t:'call',fn:function(B2){return enemyFreeAct(B2);}});
  }
  return steps;
}
// ---------- 结束 ----------
function finishBattle(B){
  Battle.active=null;
  G.mode='overworld';
  AudioSys.stopMusic();
  G.player.party.forEach(function(m){delete m._expd;delete m._flinch;m.stages=null;});
  if(B.result==='lose'){
    // 传送回中心并治疗
    var home=G.player.lastCenter||{map:'town1',x:8,y:8};
    G.mapId=home.map;G.player.x=home.x;G.player.y=home.y;G.player.dir='down';
    G.player.party.forEach(healMonFull);
    G.player.money=Math.max(0,G.player.money-Math.floor(G.player.money*.1));
    G.dialog={text:'眼前一黑……醒来时已躺在萌兽中心。',i:0,cb:function(){
      G.dialog=null;Overworld.refreshMusic();
    }};
  }else{
    Overworld.refreshMusic();
  }
  if(B.endCb)B.endCb(B.result);
}
// ---------- 渲染 ----------
var BATTLE_BG={
 grass:{sky1:'#a8e0f8',sky2:'#d8f4e0',mtn:'#78b890',mtn2:'#5a9878',ground1:'#a8d878',ground2:'#88c058'},
 cave:{sky1:'#38302e',sky2:'#241f1e',mtn:'#584840',mtn2:'#42362f',ground1:'#6a5a50',ground2:'#55483f'},
 water:{sky1:'#98d8f0',sky2:'#e0f4f8',mtn:'#68a8c8',mtn2:'#4d8cad',ground1:'#88c8e8',ground2:'#68a8d8'},
 snow:{sky1:'#c8e4f4',sky2:'#f0f8fc',mtn:'#b8d0e0',mtn2:'#98b8cc',ground1:'#e8f2f8',ground2:'#d0e2ee'},
 gym:{sky1:'#403848',sky2:'#282430',mtn:'#504458',mtn2:'#403848',ground1:'#584858',ground2:'#483c48'},
 league:{sky1:'#28203c',sky2:'#181428',mtn:'#38305a',mtn2:'#2c2748',ground1:'#403860',ground2:'#342e50'},
 evil:{sky1:'#302838',sky2:'#201c28',mtn:'#453850',mtn2:'#383040',ground1:'#484050',ground2:'#3c3644'}
};
Battle.draw=function(ctx){
  var B=Battle.active;if(!B)return;
  ctx.save();
  if(B.shake>0)ctx.translate(irand(-3,3)*Math.min(1,B.shake/4),irand(-2,2)*Math.min(1,B.shake/4));
  var bgc=BATTLE_BG[B.cfg.bg]||BATTLE_BG.grass;
  var HZ=Math.round(G.H*0.44);
  var bp=battlePos();
  // 分层背景
  var sky=ctx.createLinearGradient(0,0,0,HZ);
  sky.addColorStop(0,bgc.sky1);sky.addColorStop(1,bgc.sky2);
  ctx.fillStyle=sky;ctx.fillRect(0,0,G.W,HZ);
  // 飘云
  ctx.fillStyle='rgba(255,255,255,.5)';
  for(var cl=0;cl<3;cl++){
    var cx2=((B.t/60+cl*260)%(G.W+180))-140,cy2=HZ*0.16+cl*HZ*0.18;
    ctx.beginPath();
    ctx.ellipse(cx2,cy2,30,8,0,0,Math.PI*2);ctx.ellipse(cx2+22,cy2-4,20,7,0,0,Math.PI*2);ctx.ellipse(cx2-20,cy2+2,16,6,0,0,Math.PI*2);
    ctx.fill();
  }
  // 远山两层
  ctx.fillStyle=bgc.mtn2;
  ctx.beginPath();ctx.moveTo(0,HZ);
  for(var x=0;x<=G.W;x+=40){ctx.lineTo(x,HZ-40-((x/40)%2)*18-((x/80)%3)*8);}
  ctx.lineTo(G.W,HZ);ctx.closePath();ctx.fill();
  ctx.fillStyle=bgc.mtn;
  ctx.beginPath();ctx.moveTo(0,HZ);
  for(x=40;x<=G.W;x+=48){ctx.lineTo(x,HZ-22-((x/48)%2)*14);}
  ctx.lineTo(G.W,HZ);ctx.closePath();ctx.fill();
  var gnd=ctx.createLinearGradient(0,HZ,0,G.H);
  gnd.addColorStop(0,bgc.ground1);gnd.addColorStop(1,bgc.ground2);
  ctx.fillStyle=gnd;ctx.fillRect(0,HZ,G.W,G.H-HZ);
  // 近景草簇
  ctx.fillStyle=shade(bgc.ground2,-14);
  for(x=6;x<G.W;x+=26){ctx.fillRect(x,HZ+3-((x/26)%2)*2,2,4);}
  ctx.globalAlpha=1;
  // 站台
  var pr=Math.min(G.W*0.22,105);
  platform(ctx,bp.ex,bp.ey+Math.round(G.H*0.06),pr,bgc.ground2,'rgba(0,0,0,.18)');
  platform(ctx,bp.px,bp.py+Math.round(G.H*0.055),Math.min(G.W*0.26,125),bgc.ground2,'rgba(0,0,0,.18)');
  // 精灵
  drawMonBattle(ctx,B,'e');
  drawMonBattle(ctx,B,'p');
  // 粒子
  B.particles.forEach(function(p){
    ctx.globalAlpha=clamp(p.life/300,0,1);
    ctx.fillStyle=p.c;ctx.fillRect(p.x,p.y,p.s,p.s);
  });
  ctx.globalAlpha=1;
  ctx.restore();
  // HP框
  drawHpBox(ctx,B,'e');
  drawHpBox(ctx,B,'p');
  // 消息框
  drawBattleUI(ctx,B);
  if(B.flash>0){ctx.fillStyle=B.flashC;ctx.globalAlpha=clamp(B.flash,0,.8);ctx.fillRect(0,0,G.W,G.H);ctx.globalAlpha=1;}
};
function platform(ctx,cx,cy,r,c,sh){
  ctx.fillStyle=sh;ctx.beginPath();ctx.ellipse(cx,cy+4,r,r*.32,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(cx,cy,r,r*.3,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.15)';ctx.beginPath();ctx.ellipse(cx,cy-2,r*.85,r*.22,0,0,Math.PI*2);ctx.fill();
}
function battlePos(){
  var ex=Math.round(G.W*0.68),ey=Math.round(G.H*0.40);
  var px=Math.round(G.W*0.32),py=Math.round(G.H*0.70);
  return {ex:ex,ey:ey,px:px,py:py};
}
function drawMonBattle(ctx,B,side){
  var m=side==='p'?B.pm:B.em;if(!m||m.hp<=0&&!B.anim)return;
  var img=monSprite(m.sp.id,side==='p');
  var bp=battlePos();
  var bx=side==='e'?bp.ex:bp.px,by=side==='e'?bp.ey:bp.py;
  var bob=Math.sin(B.t/340+(side==='p'?Math.PI:0))*4.2;
  var br=1+Math.sin(B.t/340+(side==='p'?Math.PI:0))*.015; // 呼吸缩放
  var stg=m.sp.stage||2;
  var sc=(side==='e'?0.95:1.28)+stg*0.06;
  var w=96*sc,h=96*sc;
  var x=bx-w/2,y=by-h/2-8+bob;
  var entryT=B.anim&&B.anim.kind==='send'&&((side==='e')||(side==='p'))?B.anim.t/B.anim.dur:1;
  if(B.anim&&B.anim.kind==='send'&&B.anim.data.side===side){
    var p2=B.anim.t/B.anim.dur;
    x+= (side==='e'?1-p2:0)*(side==='e'?200:0);
    if(side==='p')x-=(1-p2)*220;
  }
  if(B.anim&&B.anim.kind==='recall'&&B.anim.data.side===side){
    var p3=B.anim.t/B.anim.dur;ctx.globalAlpha=1-p3;
  }
  if(B.anim&&B.anim.kind==='faint'&&B.anim.data.side===side){
    var p4=B.anim.t/B.anim.dur;
    ctx.globalAlpha=clamp(1-p4*.9,0,1);
    y+=p4*54;
    ctx.save();ctx.beginPath();ctx.rect(x-10,y-10,w+20,h+10);ctx.clip();
  }
  // 受击闪白/位移
  if(B.anim&&B.anim.kind==='hit'&&B.anim.data.side===side){
    var p5=B.anim.t/B.anim.dur;
    if(B.anim.data.crit)B.shake=8;
    var kick=Math.sin(p5*Math.PI)*10;
    x+=(side==='e'?kick:-kick);
    ctx.save();
    ctx.drawImage(img,x,y,w,h);
    ctx.globalCompositeOperation='source-atop';
    if(Math.floor(p5*6)%2===0){ctx.fillStyle='rgba(255,255,255,.75)';ctx.fillRect(x-10,y-10,w+20,h+20);}
    ctx.restore();
    if(B.anim.data.dmg){
      var dy=y-14-Math.sin(p5*Math.PI)*22;
      drawTextShadow(ctx,'-'+B.anim.data.dmg,x+w/2,dy,B.anim.data.mult>=2?'#f86048':(B.anim.data.mult<=.5?'#98a8b8':'#f8e858'),16,'center');
    }
  }else{
    ctx.drawImage(img,x+(1-br)*w*.5,y,w*br,h*(2-br));
  }
  if(B.anim&&B.anim.kind==='faint'&&B.anim.data.side===side){ctx.restore();}
  ctx.globalAlpha=1;
  // 攻击动作：施法/突进
  if(B.anim&&B.anim.kind==='cast'&&B.anim.data.side===side){
    var pr=B.anim.t/B.anim.dur;
    var c=TYPE_COLORS[B.anim.data.type]||'#fff';
    var phy=B.anim.data.cat==='phy';
    // 突进位移（物理大幅、特殊小幅前倾）
    var lunge=Math.sin(Math.min(1,pr*1.15)*Math.PI)*(phy?26:8);
    if(side==='p')x+=lunge;else x-=lunge;
    if(phy){
      // 冲刺残影
      for(var g2=1;g2<=3;g2++){
        ctx.globalAlpha=.13*(4-g2);
        ctx.drawImage(img,x-(side==='p'?-1:1)*g2*10,y,w,h);
      }
      ctx.globalAlpha=1;
    }else{
      // 蓄能环
      for(var i=0;i<10;i++){
        var ang=pr*6+i*.6;
        var rr=30+Math.sin(ang)*14;
        ctx.globalAlpha=clamp(1-pr,0,1);
        ctx.fillStyle=c;
        ctx.fillRect(bx+Math.cos(ang)*rr,by-6+Math.sin(ang)*rr*.6,4,4);
      }
      ctx.globalAlpha=1;
    }
  }
  // 弹道：特殊技飞射光弹（攻击方→受击方）
  if(B.anim&&B.anim.kind==='cast'&&!B.anim.data.side2done&&B.anim.data.cat==='spe'){
    var pp2=B.anim.t/B.anim.dur;
    var from={p:[battlePos().px,battlePos().py],e:[battlePos().ex,battlePos().ey]};
    var shooter=B.anim.data.side;
    var sPos=from[shooter],tPos=shooter==='p'?from.e:from.p;
    var fl=clamp(pp2*1.5,0,1);
    var ox=sPos[0]+(tPos[0]-sPos[0])*fl;
    var oy=sPos[1]+(tPos[1]-sPos[1])*fl-Math.sin(fl*Math.PI)*46;
    var c3=TYPE_COLORS[B.anim.data.type]||'#fff';
    // 拖尾
    for(var tt=1;tt<=4;tt++){
      var ox2=sPos[0]+(tPos[0]-sPos[0])*Math.max(0,fl-tt*.06);
      var oy2=sPos[1]+(tPos[1]-sPos[1])*Math.max(0,fl-tt*.06)-Math.sin(Math.max(0,fl-tt*.06)*Math.PI)*46;
      ctx.globalAlpha=.5-tt*.1;
      ctx.fillStyle=c3;ctx.fillRect(ox2-6+tt,oy2-6+tt,12-tt*2,12-tt*2);
    }
    ctx.globalAlpha=1;
    ctx.fillStyle=c3;ctx.beginPath();ctx.arc(ox,oy,9,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.arc(ox-2,oy-2,4,0,Math.PI*2);ctx.fill();
  }
  if(B.anim&&B.anim.kind==='hit'&&B.anim.data.side===side&&!B.anim.data.prot){
    var p6=B.anim.t/B.anim.dur;
    var c2=TYPE_COLORS[B.anim.data.type]||'#fff';
    if(!B._hitSpawned){ // 只生成一次粒子
      for(var j=0;j<26;j++){
        B.particles.push({x:bx,y:by-10,vx:irand(-120,120),vy:irand(-160,40),g:220,life:irand(250,520),c:j%3?c2:'#ffffff',s:irand(2,5)});
      }
      B._hitSpawned=true;
    }
    // 冲击波圈
    ctx.strokeStyle=c2;ctx.globalAlpha=1-p6;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(bx,by-8,20+p6*44,(20+p6*44)*.5,0,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=1;
  }
  if(B.anim&&B.anim.kind==='heal'&&B.anim.data.side===side){
    for(var k=0;k<6;k++){
      var yy=by+20-((B.anim.t*.08+k*22)%70);
      ctx.fillStyle='rgba(120,240,140,.8)';ctx.fillRect(bx-24+k*10,yy,3,8);
    }
  }
  if(B.anim&&B.anim.kind==='statusfx'&&B.anim.data.side===side){
    var c3=STATUS_COLORS[B.anim.data.status];
    var p7=B.anim.t/B.anim.dur;
    ctx.globalAlpha=(1-p7)*.8;ctx.fillStyle=c3;
    for(k=0;k<8;k++)ctx.fillRect(bx-30+k*9,by-40+Math.sin(k+p7*8)*8,5,5);
    ctx.globalAlpha=1;
  }
  if(B.anim&&B.anim.kind==='evolve'&&B.anim.data.side===side){
    var p8=B.anim.t/B.anim.dur;
    ctx.save();
    var fl=Math.floor(p8*10)%2===0;
    ctx.globalAlpha=.5+Math.sin(p8*Math.PI)*.5;
    if(fl){ctx.globalCompositeOperation='source-atop';}
    ctx.drawImage(monSprite(B.anim.data.mon.sp.id),bx-w/2,by-h/2-8,w*(1+Math.sin(p8*Math.PI)*.15),h*(1+Math.sin(p8*Math.PI)*.15));
    ctx.restore();
    ctx.globalAlpha=1;
  }
  if(B.anim&&B.anim.kind==='ball'){drawBallAnim(ctx,B);}
}
function drawBallAnim(ctx,B){
  var a=B.anim,p=a.t/a.dur;
  var bp=battlePos();
  var m=B.em,bx=bp.ex,by=bp.ey;
  // 抛球弧线 0~0.35
  if(p<.35){
    var t2=p/.35;
    var x=bp.px+t2*(bp.ex-bp.px),y=G.H*0.62-Math.sin(t2*Math.PI)*G.H*0.42;
    drawBall(ctx,x,y,10);
  }else if(p<.5){
    drawBall(ctx,bx,by-10,10);
    // 吸入光
    ctx.globalAlpha=.6;ctx.fillStyle='#f83838';
    ctx.beginPath();ctx.arc(bx,by-8,26*(1-(p-.35)/.15),0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  }else{
    var n=a.data.shakes;
    var seg=(p-.5)/.5; // 0~1
    var shakeIdx=Math.floor(seg*(n+1));
    if(shakeIdx<n){ // 摇晃
      var wob=Math.sin(seg*(n+1)*Math.PI*2*n)*6;
      drawBall(ctx,bx+wob,by+8,10);
    }else{
      drawBall(ctx,bx,by+8,10);
      if(a.data.caught){ // 成功星星
        for(var i=0;i<8;i++){
          var ang=i*.785;
          ctx.fillStyle='#f8d048';
          ctx.fillRect(bx+Math.cos(ang)*(p*40),by+8+Math.sin(ang)*(p*30),4,4);
        }
      }
    }
  }
}
function drawBall(ctx,x,y,r){
  ctx.fillStyle='#222';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e83828';ctx.beginPath();ctx.arc(x,y,r,Math.PI,0);ctx.fill();
  ctx.fillStyle='#f8f8f8';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI);ctx.fill();
  ctx.fillStyle='#222';ctx.fillRect(x-r,y-1,r*2,2);
  ctx.fillStyle='#f8f8f8';ctx.beginPath();ctx.arc(x,y,3,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#222';ctx.lineWidth=1;ctx.stroke();
}
function drawHpBox(ctx,B,side){
  var m=side==='p'?B.pm:B.em;if(!m)return;
  var x=side==='e'?10:G.W-192,y=side==='e'?8:G.H-64-58;
  // 底板
  ctx.fillStyle='rgba(30,32,44,.88)';
  roundRect(ctx,x-4,y-4,182,side==='p'?56:46,7);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.5;ctx.stroke();
  drawTextShadow(ctx,m.name,x+4,y+2,'#f8f8f8',13);
  drawTextShadow(ctx,'Lv'+m.lvl,x+112,y+2,'#f8e858',12);
  // 属性色点
  m.sp.types.forEach(function(t,i){
    ctx.fillStyle=TYPE_COLORS[t];ctx.fillRect(x+152+i*12,y+4,10,10);
  });
  // HP条
  var hw=118,hx=x+40,hy=y+21;
  drawTextShadow(ctx,'HP',x+6,y+19,'#f8a848',11);
  ctx.fillStyle='#101018';roundRect(ctx,hx-2,hy-2,hw+4,10,4);ctx.fill();
  var frac=clamp((side==='e'?B.dispHp.e:B.dispHp.p)/m.maxhp,0,1);
  var col=frac>.5?'#48c860':(frac>.2?'#f0c030':'#e85040');
  var grad=ctx.createLinearGradient(hx,0,hx+hw,0);
  grad.addColorStop(0,col);grad.addColorStop(1,frac>.5?'#78e078':(frac>.2?'#f8e060':'#f87860'));
  ctx.fillStyle=grad;roundRect(ctx,hx,hy,Math.max(2,hw*frac),6,3);ctx.fill();
  if(side==='p'){
    drawTextShadow(ctx,m.hp+'/'+m.maxhp,x+142,y+18,'#f8f8f8',10);
    // EXP条
    ctx.fillStyle='#101018';roundRect(ctx,x+4,y+38,168,5,2);ctx.fill();
    ctx.fillStyle='#4890f0';roundRect(ctx,x+4,y+38,Math.max(0,168*clamp(B.dispExp,0,1)),5,2);ctx.fill();
    drawTextShadow(ctx,'EXP',x+4,y+28,'#88a8d8',8);
  }
  // 状态图标
  if(m.status){
    ctx.fillStyle=STATUS_COLORS[m.status];
    roundRect(ctx,x+92,y+30,34,12,3);ctx.fill();
    drawTextShadow(ctx,STATUS_NAMES[m.status],x+94,y+31,'#fff',9);
  }else if(m.cnf){
    ctx.fillStyle='#d878d8';roundRect(ctx,x+92,y+30,22,12,3);ctx.fill();
    drawTextShadow(ctx,'混乱',x+94,y+31,'#fff',9);
  }
}
function drawBattleUI(ctx,B){
  var my=G.H-64;
  ctx.fillStyle='rgba(28,30,42,.92)';
  roundRect(ctx,4,my,G.W-8,60,8);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.3)';ctx.lineWidth=1.5;ctx.stroke();
  if(B.msg){
    var shown=(B.phase==='msg')?B.msg.slice(0,B.msgShown):B.msg;
    wrapText(ctx,shown,16,my+12,G.W-40,15);
    if(!(B.phase==='msg'&&B.msgShown<B.msg.length)&&Math.floor(B.t/300)%2===0){
      ctx.fillStyle='#f8d048';ctx.beginPath();ctx.moveTo(G.W-22,my+48);ctx.lineTo(G.W-12,my+48);ctx.lineTo(G.W-17,my+55);ctx.closePath();ctx.fill();
    }
  }
  if(B.phase==='menu'){
    var mw=150,mx=G.W-mw-8,myy=my+2;
    ctx.fillStyle='rgba(40,44,60,.95)';roundRect(ctx,mx,myy,mw,56,6);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.3)';ctx.stroke();
    for(var i=0;i<4;i++){
      var sel=i===B.menuIdx;
      if(sel){ctx.fillStyle='rgba(248,208,72,.25)';roundRect(ctx,mx+4,myy+3+i*13,mw-8,12,3);ctx.fill();}
      drawTextShadow(ctx,BATTLE_MENU[i],mx+16,myy+4+i*13,sel?'#f8e858':'#e8e8f0',12);
      if(sel){ctx.fillStyle='#f8d048';ctx.beginPath();ctx.moveTo(mx+6,myy+6+i*13);ctx.lineTo(mx+12,myy+9+i*13);ctx.lineTo(mx+6,myy+12+i*13);ctx.closePath();ctx.fill();}
    }
    if(B.phase==='msg'){}
    // 提示文本
    drawTextShadow(ctx,B.pm.name+'要做什么？',16,my+14,'#f8f8f8',14);
  }
  if(B.phase==='moves'){
    var mwx=200,mwx2=G.W-8,mwy=my+2;
    ctx.fillStyle='rgba(40,44,60,.95)';roundRect(ctx,8,mwy,mwx-12,56,6);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.3)';ctx.stroke();
    B.pm.moves.forEach(function(s,i){
      var mv=MOVES[s.mv];
      var sel=i===B.moveIdx;
      if(sel){ctx.fillStyle='rgba(248,208,72,.25)';roundRect(ctx,12,mwy+3+i*13,mwx-20,12,3);ctx.fill();}
      drawTextShadow(ctx,mv.name,24,mwy+4+i*13,sel?'#f8e858':'#e8e8f0',12);
      drawTextShadow(ctx,s.pp+'/'+s.maxpp,mwx-46,mwy+4+i*13,'#a8d8f8',10);
    });
    var cur=B.pm.moves[B.moveIdx],cm=MOVES[cur.mv];
    ctx.fillStyle='rgba(40,44,60,.95)';roundRect(ctx,mwx,mwy,G.W-mwx-8,56,6);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.3)';ctx.stroke();
    ctx.fillStyle=TYPE_COLORS[cm.type];roundRect(ctx,mwx+8,mwy+6,44,14,3);ctx.fill();
    drawTextShadow(ctx,cm.type,mwx+10,mwy+8,'#fff',11);
    drawTextShadow(ctx,cm.cat==='phy'?'物理':(cm.cat==='spe'?'特殊':'变化'),mwx+60,mwy+8,'#c8c8d8',11);
    drawTextShadow(ctx,'威力 '+(cm.pow||'—'),mwx+8,mwy+26,'#f8f8f8',11);
    drawTextShadow(ctx,'命中 '+(cm.acc===0?'必中':cm.acc),mwx+80,mwy+26,'#f8f8f8',11);
  }
  if(B.phase==='learn'&&B.learn){
    drawTextShadow(ctx,'学会'+MOVES[B.learn.mv].name+'，忘掉哪个技能？',16,my-16,'#f8e858',12);
    B.learn.mon.moves.forEach(function(s,i){
      var sel=i===B.learn.idx;
      drawTextShadow(ctx,(sel?'▶ ':'　')+MOVES[s.mv].name,240,my+4+i*13,sel?'#f8e858':'#e8e8f0',11);
    });
    var sel2=B.learn.idx===B.learn.mon.moves.length;
    drawTextShadow(ctx,(sel2?'▶ ':'　')+'放弃学习',240,my+4+B.learn.mon.moves.length*13,sel2?'#f87858':'#e8e8f0',11);
  }
}
function wrapText(ctx,text,x,y,maxW,lineH){
  var line='',yy=y;
  for(var i=0;i<text.length;i++){
    var test=line+text[i];
    if(ctx.measureText(test).width>maxW){drawTextShadow(ctx,line,x,yy,'#f8f8f8',14);line=text[i];yy+=lineH;}
    else line=test;
  }
  drawTextShadow(ctx,line,x,yy,'#f8f8f8',14);
}
