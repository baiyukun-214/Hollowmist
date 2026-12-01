// ===== 道具与菜单系统 =====
'use strict';
var ITEMS={
 potion:{name:'伤药',kind:'heal',val:20,price:200,desc:'回复萌兽20点体力。'},
 superpotion:{name:'好伤药',kind:'heal',val:60,price:700,desc:'回复萌兽60点体力。'},
 maxpotion:{name:'厉害伤药',kind:'heal',val:999,price:1500,desc:'回复萌兽全部体力。'},
 fullheal:{name:'全复药',kind:'heal',val:9999,price:3000,desc:'回复全部体力并治愈异常状态。'},
 antidote:{name:'解毒药',kind:'cure',status:['psn','tox'],price:200,desc:'治疗中毒状态。'},
 paralyzeheal:{name:'解麻药',kind:'cure',status:['par'],price:200,desc:'治疗麻痹状态。'},
 awakening:{name:'觉醒药',kind:'cure',status:['slp'],price:250,desc:'治疗睡眠状态。'},
 burnheal:{name:'灼伤药',kind:'cure',status:['brn'],price:250,desc:'治疗灼伤状态。'},
 iceheal:{name:'冰解药',kind:'cure',status:['frz'],price:250,desc:'治疗冰冻状态。'},
 fullcure:{name:'万灵药',kind:'cure',status:'all',price:600,desc:'治愈所有异常状态。'},
 revive:{name:'元气草',kind:'revive',val:.5,price:1500,desc:'让倒下的萌兽回复一半体力。'},
 ball:{name:'萌兽球',kind:'ball',rate:1,price:200,desc:'用于捕捉野生萌兽。'},
 superball:{name:'超级球',kind:'ball',rate:1.5,price:600,desc:'捕捉率更高的精灵球。'},
 ultraball:{name:'高级球',kind:'ball',rate:2,price:1200,desc:'捕捉率极高的精灵球。'},
 masterball:{name:'大师球',kind:'ball',rate:255,price:0,desc:'必定捕捉到萌兽的梦幻之球。'}
};
function useItemOnMon(it,mon){
  if(it.kind==='heal'){
    if(mon.hp<=0)return null;
    if(mon.hp>=mon.maxhp)return null;
    mon.hp=Math.min(mon.maxhp,mon.hp+it.val);
    if(it.val>=9999){mon.status=null;}
    AudioSys.sfx('heal');
    return 'heal';
  }
  if(it.kind==='cure'){
    if(mon.status===null)return null;
    if(it.status==='all'||it.status.indexOf(mon.status)>=0){mon.status=null;return 'status';}
    return null;
  }
  if(it.kind==='revive'){
    if(mon.hp>0)return null;
    mon.hp=Math.max(1,Math.floor(mon.maxhp*it.val));
    return 'revive';
  }
  return null;
}
var SHOP_STOCK={base:['ball','potion','antidote','paralyzeheal','awakening'],
 b2:['ball','superball','potion','superpotion','antidote','paralyzeheal','burnheal','iceheal','awakening','revive'],
 b5:['superball','ultraball','superpotion','maxpotion','fullcure','revive'],
 b8:['ultraball','maxpotion','fullheal','fullcure','revive']};
function currentStock(){
  var b=G.player.badges.length;
  if(b>=8)return SHOP_STOCK.b8;
  if(b>=5)return SHOP_STOCK.b5;
  if(b>=2)return SHOP_STOCK.b2;
  return SHOP_STOCK.base;
}

var Menu={
  open:function(name,opts){G.menu={name:name,opts:opts||{},idx:0,idx2:0,mode:0,msg:null,msgT:0};},
  close:function(){G.menu=null;},
  toast:function(t){if(!G.menu)return;G.menu.msg=t;G.menu.msgT=1600;},
  update:function(dt){
    var M=G.menu;if(!M)return;
    if(M.msgT>0){M.msgT-=dt;return;}
    if(M.msg!==null&&M.msgT<=0){M.msg=null;}
    var h=this['upd_'+M.name];if(h)h.call(this,M,dt);
  },
  draw:function(ctx){
    var M=G.menu;if(!M)return;
    var d=this['drw_'+M.name];
    if(d)d.call(this,M,ctx);
    if(M.msg){
      ctx.fillStyle='rgba(20,22,34,.92)';roundRect(ctx,90,140,300,40,8);ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,.4)';ctx.stroke();
      drawTextShadow(ctx,M.msg,240,154,'#f8e858',13,'center');
    }
  },
  nav:function(M,n,up,down){
    if(consumeKey('ArrowUp')){M.idx=(M.idx+n-1)%n;AudioSys.sfx('menu');}
    if(consumeKey('ArrowDown')){M.idx=(M.idx+1)%n;AudioSys.sfx('menu');}
    if(M.idx2!==undefined&&M.idx>=n)M.idx=0;
  },
  cancelOrClose:function(){if(consumeCancel()){this.close();AudioSys.sfx('cancel');return true;}return false;}
};
// ---------- 主菜单 ----------
Menu.upd_start=function(M){
  var b=G.player.badges.length;
  var items=['萌兽图鉴','队伍','背包','存档','设置','关闭'];
  if(b>=3)items.splice(3,0,'快速旅行');
  var n=items.length;
  this.nav(M,n);
  if(consumeConfirm()){
    AudioSys.sfx('confirm');
    var it=items[M.idx];
    if(it==='萌兽图鉴')Menu.open('dex',{});
    else if(it==='队伍')Menu.open('party',{});
    else if(it==='背包')Menu.open('bag',{});
    else if(it==='存档'){saveGame();this.toast('记录保存成功！');AudioSys.sfx('save');}
    else if(it==='设置')Menu.open('options',{});
    else if(it==='快速旅行')Menu.open('travel',{});
    else Menu.close();
  }
  if(this.cancelOrClose()){}
};
Menu.drw_start=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.55)';ctx.fillRect(0,0,G.W,G.H);
  var items=['萌兽图鉴','队伍','背包','存档','设置','关闭'];
  if(G.player.badges.length>=3)items.splice(3,0,'快速旅行');
  var w=140,x=G.W-w-10,y=8;
  ctx.fillStyle='rgba(28,30,44,.94)';roundRect(ctx,x,y,w,items.length*24+14,8);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1.5;ctx.stroke();
  items.forEach(function(t,i){
    var sel=i===M.idx;
    if(sel){ctx.fillStyle='rgba(248,208,72,.25)';roundRect(ctx,x+6,y+8+i*24,w-12,22,5);ctx.fill();}
    drawTextShadow(ctx,t,x+26,y+13+i*24,sel?'#f8e858':'#e8e8f0',14);
    if(sel){ctx.fillStyle='#f8d048';ctx.beginPath();ctx.moveTo(x+10,y+16+i*24);ctx.lineTo(x+18,y+22+i*24);ctx.lineTo(x+10,y+28+i*24);ctx.closePath();ctx.fill();}
  });
  // 概览
  ctx.fillStyle='rgba(28,30,44,.8)';roundRect(ctx,10,y,120,54,8);ctx.fill();ctx.stroke();
  drawTextShadow(ctx,G.player.name,20,y+8,'#f8f8f8',12);
  drawTextShadow(ctx,'金币 '+G.player.money,20,y+24,'#f8e858',11);
  drawTextShadow(ctx,'徽章 '+G.player.badges.length+'/8',20,y+38,'#f8a848',11);
};
// ---------- 图鉴 ----------
Menu.upd_dex=function(M){
  var n=SPECIES.length;
  var cols=8;
  if(M.mode===1){ // 详情
    if(consumeCancel()||consumeConfirm()){M.mode=0;AudioSys.sfx('cancel');}
    return;
  }
  if(consumeKey('ArrowLeft')){M.idx=(M.idx+n-1)%n;AudioSys.sfx('menu');}
  if(consumeKey('ArrowRight')){M.idx=(M.idx+1)%n;AudioSys.sfx('menu');}
  if(consumeKey('ArrowUp')){M.idx=(M.idx+n-cols)%n;AudioSys.sfx('menu');}
  if(consumeKey('ArrowDown')){M.idx=(M.idx+cols)%n;AudioSys.sfx('menu');}
  if(consumeConfirm()&&G.player.dex.seen[SPECIES[M.idx].id]){M.mode=1;AudioSys.sfx('confirm');}
  if(this.cancelOrClose()){}
};
Menu.drw_dex=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.96)';ctx.fillRect(0,0,G.W,G.H);
  var caught=G.player.dex.caught,seen=G.player.dex.seen;
  var cnt=0;for(var k in caught)cnt++;
  drawTextShadow(ctx,'萌兽图鉴  捕获 '+cnt+'／'+SPECIES.length,12,8,'#f8e858',14);
  var cols=8,rows=6,cw=54,ch=44;
  var gx=Math.max(6,Math.round((G.W-cols*cw)/2));
  for(var i=0;i<cols*rows;i++){
    var idx=(M.page||0)*cols*rows+i;
    if(M.mode===1)idx=(M.idx-((M.idx)%(cols*rows)))+i;
    if(idx>=SPECIES.length)break;
    var sp=SPECIES[idx];
    var x=gx+(i%cols)*cw, y=34+Math.max(8,((G.H-6*ch)/2)-6)+((i/cols)|0)*ch;
    var isSel=idx===M.idx&&M.mode===0;
    if(isSel){ctx.fillStyle='rgba(248,208,72,.3)';roundRect(ctx,x-2,y,cw-6,ch-4,5);ctx.fill();}
    if(seen[sp.id]){
      ctx.drawImage(monIcon(sp.id),x+8,y+2,32,32);
      if(!caught[sp.id]){ctx.fillStyle='rgba(40,44,60,.45)';ctx.fillRect(x+8,y+2,32,32);}
      drawTextShadow(ctx,''+sp.no,x+10,y+34,caught[sp.id]?'#a8e8a8':'#98a8b8',9);
    }else{
      ctx.fillStyle='#22262f';roundRect(ctx,x+8,y+2,32,32,4);ctx.fill();
      drawTextShadow(ctx,'???',x+14,y+34,'#586078',9);
    }
  }
  if(M.mode===1){
    var sp=SPECIES[M.idx];
    ctx.fillStyle='rgba(28,30,44,.95)';roundRect(ctx,(G.W-240)/2,Math.max(30,G.H*0.12),240,232,10);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.4)';ctx.stroke();
    ctx.save();ctx.translate((G.W-240)/2+71,Math.max(30,G.H*0.12)+10);ctx.scale(1.05,1.05);
    ctx.drawImage(monSprite(sp.id),0,0,100,100);ctx.restore();
    drawTextShadow(ctx,'No.'+sp.no+' '+sp.name,(G.W-240)/2+20,Math.max(30,G.H*0.12)+120,'#f8f8f8',14);
    var dy2=Math.max(30,G.H*0.12);
    sp.types.forEach(function(t,i){
      ctx.fillStyle=TYPE_COLORS[t];roundRect(ctx,(G.W-240)/2+20+i*56,dy2+138,50,16,4);ctx.fill();
      drawTextShadow(ctx,t,(G.W-240)/2+22+i*56,dy2+141,'#fff',12);
    });
    drawTextShadow(ctx,'分类：'+(caught[sp.id]?'已捕获':'已遇见'),(G.W-240)/2+20,dy2+162,'#a8d8f8',11);
    var desc=caught[sp.id]?sp.desc:'关于它的情报还需要进一步调查。';
    // 换行
    var line='',yy=dy2+182;
    for(var c=0;c<desc.length;c++){if((c%17)===0&&c>0){drawTextShadow(ctx,line,(G.W-240)/2+20,yy,'#d8d8e8',11);line='';yy+=15;}line+=desc[c];}
    if(line)drawTextShadow(ctx,line,(G.W-240)/2+20,yy,'#d8d8e8',11);
    if(sp.evo)drawTextShadow(ctx,'升级进化 → '+spById(sp.evo.to).name+'('+sp.evo.lv+'级)',(G.W-240)/2+20,dy2+226,'#f8a848',10);
  }else{
    var sp2=SPECIES[M.idx];
    if(seen[sp2.id])drawTextShadow(ctx,'No.'+sp2.no+' '+sp2.name,12,G.H-20,'#f8e858',12);
  }
};
// ---------- 队伍 ----------
Menu.upd_party=function(M){
  var n=G.player.party.length;
  if(M.mode===1){ // 详情
    if(consumeCancel()||consumeConfirm()){M.mode=0;}
    return;
  }
  if(M.mode===2){ // 战斗中选上场
    this.nav(M,n);
    if(consumeConfirm()){M.opts.onPick(M.idx);}
    if(consumeCancel()){M.opts.onClose&&M.opts.onClose();}
    return;
  }
  this.nav(M,n);
  if(consumeConfirm()){
    AudioSys.sfx('confirm');
    var mon=G.player.party[M.idx];
    M.sel=M.idx;
    if(M.opts.onPick){M.opts.onPick(M.idx);return;}
    // 详情/使用道具/移到首位
    M.sub=['详情','使用道具','移到队首','取消'];M.subIdx=0;M.mode=3;
  }
  if(M.mode===3){
    var sn=4;
    this.nav2(M,sn);
  }
  if(this.cancelOrClose()){}
};
Menu.nav2=function(M,n){
  if(consumeKey('ArrowUp')){M.subIdx=(M.subIdx+n-1)%n;AudioSys.sfx('menu');}
  if(consumeKey('ArrowDown')){M.subIdx=(M.subIdx+1)%n;AudioSys.sfx('menu');}
  if(consumeKey('ArrowRight')&&M.mode===3){}
  if(consumeConfirm()){
    var mon=G.player.party[M.sel];
    if(M.subIdx===0){M.mode=1;AudioSys.sfx('confirm');}
    else if(M.subIdx===1){Menu.open('bag',{giveTo:M.sel,from:'party'});}
    else if(M.subIdx===2){
      var p=G.player.party;p.splice(M.sel,1);p.unshift(mon);M.idx=0;
      this.toast('已移到队首！');AudioSys.sfx('confirm');
    }
  }
};
Menu.drw_party=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.75)';ctx.fillRect(0,0,G.W,G.H);
  var self=this;
  if(M.mode===1){ // 详情页
    var mon=G.player.party[M.sel];
    ctx.fillStyle='rgba(28,30,44,.95)';roundRect(ctx,(G.W-440)/2,16,440,288,10);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.4)';ctx.stroke();
    ctx.drawImage(monSprite(mon.sp.id),(G.W-440)/2+4,26,110,110);
    drawTextShadow(ctx,mon.name+'  Lv'+mon.lvl,(G.W-440)/2+130,30,'#f8f8f8',15);
    mon.sp.types.forEach(function(t,i){ctx.fillStyle=TYPE_COLORS[t];roundRect(ctx,(G.W-440)/2+130+i*54,50,48,16,4);ctx.fill();drawTextShadow(ctx,t,(G.W-440)/2+132+i*54,53,'#fff',12);});
    drawTextShadow(ctx,'EXP '+mon.exp+'／'+Math.pow(mon.lvl+1,3),(G.W-440)/2+130,74,'#a8d8f8',11);
    drawTextShadow(ctx,'体力 '+mon.hp+'／'+mon.maxhp+(mon.status?'  ['+STATUS_NAMES[mon.status]+']':''),(G.W-440)/2+130,92,mon.hp/mon.maxhp>.5?'#a8e8a8':'#f87858',12);
    var stats=[['攻击',mon.atk],['防御',mon.def],['特攻',mon.spa],['特防',mon.spd],['速度',mon.spe]];
    stats.forEach(function(s,i){
      drawTextShadow(ctx,s[0]+' '+s[1],(G.W-440)/2+130+(i%3)*100,112+((i/3)|0)*18,'#e8e8f0',11);
    });
    drawTextShadow(ctx,'技能',(G.W-440)/2+4,144,'#f8e858',12);
    mon.moves.forEach(function(s,i){
      var mv=MOVES[s.mv];
      ctx.fillStyle=TYPE_COLORS[mv.type];roundRect(ctx,(G.W-440)/2+4,160+i*34,16,16,3);ctx.fill();
      drawTextShadow(ctx,mv.name,(G.W-440)/2+28,162+i*34,'#f8f8f8',12);
      drawTextShadow(ctx,'PP '+s.pp+'/'+s.maxpp,(G.W-440)/2+140,162+i*34,'#a8d8f8',10);
      drawTextShadow(ctx,(mv.pow||'—')+'/'+(mv.acc===0?'必中':mv.acc),(G.W-440)/2+220,162+i*34,'#c8c8d8',10);
    });
    drawTextShadow(ctx,'特性性格等加成已并入数值',(G.W-440)/2+4,290,'#687090',9);
    return;
  }
  if(M.mode===3){
    // 子菜单
    ctx.fillStyle='rgba(16,18,28,.5)';ctx.fillRect(0,0,G.W,G.H);
  }
  var party=G.player.party;
  party.forEach(function(mon,i){
    var y=14+i*46,sel=i===M.idx;
    ctx.fillStyle=sel?'rgba(60,64,88,.95)':'rgba(28,30,44,.9)';
    roundRect(ctx,(G.W-400)/2,y,400,42,8);ctx.fill();
    if(sel){ctx.strokeStyle='#f8d048';ctx.lineWidth=2;ctx.stroke();}
    ctx.drawImage(monIcon(mon.sp.id),(G.W-400)/2+8,y+5,32,32);
    drawTextShadow(ctx,mon.name,(G.W-400)/2+50,y+4,'#f8f8f8',13);
    drawTextShadow(ctx,'Lv'+mon.lvl,(G.W-400)/2+50,y+22,'#f8e858',11);
    mon.sp.types.forEach(function(t,j){ctx.fillStyle=TYPE_COLORS[t];ctx.fillRect((G.W-400)/2+110+j*40,y+6,36,12);drawTextShadow(ctx,t,(G.W-400)/2+112+j*40,y+7,'#fff',9);});
    if(mon.hp<=0){drawTextShadow(ctx,'倒下',(G.W-400)/2+200,y+4,'#f87858',12);}
    else{
      var frac=mon.hp/mon.maxhp;
      ctx.fillStyle='#101018';roundRect(ctx,(G.W-400)/2+198,y+8,120,10,4);ctx.fill();
      ctx.fillStyle=frac>.5?'#48c860':(frac>.2?'#f0c030':'#e85040');
      roundRect(ctx,(G.W-400)/2+198,y+8,Math.max(3,120*frac),10,4);ctx.fill();
      drawTextShadow(ctx,mon.hp+'/'+mon.maxhp,(G.W-400)/2+324,y+6,'#e8e8f0',10);
      if(mon.status)drawTextShadow(ctx,STATUS_NAMES[mon.status],(G.W-400)/2+324,y+22,STATUS_COLORS[mon.status],10);
    }
  });
  if(M.mode===3){
    var x=G.W-130;
    ctx.fillStyle='rgba(40,44,60,.97)';roundRect(ctx,x,60,120,4*26+10,8);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.35)';ctx.stroke();
    M.sub.forEach(function(t,i){
      var sel=i===M.subIdx;
      if(sel){ctx.fillStyle='rgba(248,208,72,.25)';roundRect(ctx,x+4,66+i*26,112,24,5);ctx.fill();}
      drawTextShadow(ctx,(sel?'▶':'　')+t,x+10,70+i*26,sel?'#f8e858':'#e8e8f0',13);
    });
  }
};
// ---------- 背包 ----------
Menu.upd_bag=function(M){
  var bag=G.player.bag;
  var ids=Object.keys(bag).filter(function(k){return bag[k]>0;});
  M.list=ids;
  var n=Math.max(1,ids.length);
  if(M.idx>=n)M.idx=0;
  if(M.mode===1){ // 队伍目标
    var pn=Math.max(1,G.player.party.length);
    if(consumeKey('ArrowUp')){M.tIdx=(M.tIdx+pn-1)%pn;AudioSys.sfx('menu');}
    if(consumeKey('ArrowDown')){M.tIdx=(M.tIdx+1)%pn;AudioSys.sfx('menu');}
    if(consumeConfirm()){
      var it=ITEMS[ids[M.idx]];
      var mon=G.player.party[M.tIdx];
      var r=useItemOnMon(it,mon);
      if(r){bag[ids[M.idx]]--;if(bag[ids[M.idx]]<=0)delete bag[ids[M.idx]];
        AudioSys.sfx('heal');this.toast(mon.name+'恢复精神！');M.mode=0;}
      else this.toast('现在用不上…');
    }
    if(consumeCancel()){M.mode=0;}
    return;
  }
  this.nav(M,n);
  if(consumeConfirm()&&ids.length){
    var id2=ids[M.idx];var it2=ITEMS[id2];
    if(M.opts.inBattle){M.opts.onUse(id2,M.idx);}
    else if(it2.kind==='ball'){this.toast('训练师之间不能扔球！去野外捕捉吧。');}
    else if(it2.kind==='heal'||it2.kind==='cure'||it2.kind==='revive'){M.mode=1;M.tIdx=0;AudioSys.sfx('confirm');}
    else this.toast(it2.desc);
  }
  if(this.cancelOrClose()){}
};
Menu.drw_bag=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.85)';ctx.fillRect(0,0,G.W,G.H);
  var ids=M.list||[];
  drawTextShadow(ctx,'背包',16,10,'#f8e858',14);
  var start=Math.max(0,M.idx-5);
  ids.slice(start,start+7).forEach(function(id,i){
    var gi=start+i,sel=gi===M.idx;
    var y=32+i*36;
    ctx.fillStyle=sel?'rgba(60,64,88,.95)':'rgba(28,30,44,.85)';
    roundRect(ctx,(G.W-460)/2,y,200,32,7);ctx.fill();
    if(sel){ctx.strokeStyle='#f8d048';ctx.lineWidth=2;ctx.stroke();}
    drawTextShadow(ctx,ITEMS[id].name,(G.W-460)/2+12,y+3,'#f8f8f8',13);
    drawTextShadow(ctx,'×'+G.player.bag[id],(G.W-460)/2+156,y+4,'#a8d8f8',12);
  });
  if(!ids.length)drawTextShadow(ctx,'空空如也',(G.W-460)/2+40,60,'#8890a8',13);
  if(ids[M.idx]){
    var it=ITEMS[ids[M.idx]];
    ctx.fillStyle='rgba(28,30,44,.9)';roundRect(ctx,(G.W-460)/2+220,32,240,86,8);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.3)';ctx.stroke();
    drawTextShadow(ctx,it.name,(G.W-460)/2+232,40,'#f8e858',13);
    drawTextShadow(ctx,it.desc,(G.W-460)/2+232,60,'#d8d8e8',11);
    drawTextShadow(ctx,'持有 '+G.player.bag[ids[M.idx]]+' 个',(G.W-460)/2+232,96,'#a8d8f8',11);
  }
  if(M.mode===1){
    ctx.fillStyle='rgba(16,18,28,.6)';ctx.fillRect(0,0,G.W,G.H);
    G.player.party.forEach(function(mon,i){
      var y=40+i*42,sel=i===M.tIdx;
      ctx.fillStyle=sel?'rgba(60,64,88,.95)':'rgba(28,30,44,.9)';
      roundRect(ctx,(G.W-300)/2,y,300,38,8);ctx.fill();
      if(sel){ctx.strokeStyle='#f8d048';ctx.stroke();}
      drawTextShadow(ctx,mon.name+' Lv'+mon.lvl,(G.W-300)/2+20,y+4,'#f8f8f8',13);
      drawTextShadow(ctx,mon.hp+'/'+mon.maxhp,(G.W-300)/2+190,y+4,mon.hp>0?'#a8e8a8':'#f87858',12);
    });
    drawTextShadow(ctx,'对谁使用'+ITEMS[ids[M.idx]].name+'？',(G.W-300)/2,16,'#f8e858',12);
  }
};
// ---------- 商店 ----------
Menu.upd_shop=function(M){
  if(M.mode===1){ // 卖出
    var bag=G.player.bag;
    var ids=Object.keys(bag).filter(function(k){return bag[k]>0;});
    M.sellList=ids;
    var n=Math.max(1,ids.length);
    if(M.idx>=n)M.idx=0;
    this.nav(M,n);
    if(consumeConfirm()&&ids.length){
      var id=ids[M.idx];
      var price=Math.floor(ITEMS[id].price/2);
      bag[id]--;if(bag[id]<=0)delete bag[id];
      G.player.money+=price;
      AudioSys.sfx('confirm');this.toast('卖出'+ITEMS[id].name+'，得到'+price+'金币');
    }
    if(consumeCancel()){M.mode=0;}
    return;
  }
  var stock=currentStock();
  M.stock=stock;
  this.nav(M,stock.length);
  if(consumeConfirm()){
    var it=ITEMS[stock[M.idx]];
    if(G.player.money>=it.price){
      G.player.money-=it.price;
      G.player.bag[stock[M.idx]]=(G.player.bag[stock[M.idx]]||0)+1;
      AudioSys.sfx('confirm');this.toast('买到了'+it.name+'！');
    }else this.toast('金币不足…');
  }
  if(consumeKey('ArrowRight')){M.mode=1;M.idx=0;AudioSys.sfx('menu');}
  if(consumeKey('ArrowLeft')){M.mode=0;M.idx=0;AudioSys.sfx('menu');}
  if(this.cancelOrClose()){}
};
Menu.drw_shop=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.85)';ctx.fillRect(0,0,G.W,G.H);
  drawTextShadow(ctx,M.mode===1?'卖出（半价收购）':'购买（←→切换）',16,10,'#f8e858',13);
  drawTextShadow(ctx,'金币 '+G.player.money,G.W-16,10,'#f8e858',13,null,'right');
  ctx.textAlign='left';
  var list=M.mode===1?(M.sellList||[]):(M.stock||[]);
  list.forEach(function(id,i){
    var sel=i===M.idx;
    var y=32+i*32;
    ctx.fillStyle=sel?'rgba(60,64,88,.95)':'rgba(28,30,44,.85)';
    roundRect(ctx,(G.W-460)/2,y,240,28,6);ctx.fill();
    if(sel){ctx.strokeStyle='#f8d048';ctx.stroke();}
    drawTextShadow(ctx,ITEMS[id].name,(G.W-460)/2+12,y+3,'#f8f8f0',12);
    var p=M.mode===1?Math.floor(ITEMS[id].price/2):ITEMS[id].price;
    drawTextShadow(ctx,'¥'+p,(G.W-460)/2+186,y+3,'#a8d8f8',11);
  });
  if(!list.length)drawTextShadow(ctx,'（没有可卖的东西）',(G.W-460)/2+40,60,'#8890a8',12);
  if(list[M.idx]){
    ctx.fillStyle='rgba(28,30,44,.9)';roundRect(ctx,(G.W-460)/2+260,32,200,80,8);ctx.fill();
    drawTextShadow(ctx,ITEMS[list[M.idx]].desc,(G.W-460)/2+270,44,'#d8d8e8',11);
  }
};
// ---------- 电脑箱 ----------
Menu.upd_box=function(M){
  var box=G.player.box;
  var view=M.mode===0?'box':'party';
  var list=view==='box'?box:G.player.party;
  var n=Math.max(1,list.length);
  if(M.idx>=n)M.idx=0;
  this.nav(M,n);
  if(consumeKey('ArrowLeft')){M.mode=0;M.idx=0;AudioSys.sfx('menu');}
  if(consumeKey('ArrowRight')){M.mode=1;M.idx=0;AudioSys.sfx('menu');}
  if(consumeConfirm()){
    if(view==='box'){
      if(!box.length)return;
      if(G.player.party.length>=6){this.toast('队伍已满！先送回一只吧。');return;}
      G.player.party.push(box.splice(M.idx,1)[0]);
      this.toast('取出了'+G.player.party[G.player.party.length-1].name+'！');
    }else{
      if(G.player.party.length<=1){this.toast('至少要留一只萌兽！');return;}
      var mon=G.player.party.splice(M.idx,1)[0];
      box.push(mon);
      this.toast(mon.name+'进入了电脑。');
    }
    M.idx=0;AudioSys.sfx('confirm');
  }
  if(this.cancelOrClose()){}
};
Menu.drw_box=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.9)';ctx.fillRect(0,0,G.W,G.H);
  drawTextShadow(ctx,'萌兽储存系统（←→切换面板）',16,10,'#a8e8f8',12);
  var box=G.player.box,party=G.player.party;
  function drawList(list,x,w,label,mode){
    drawTextShadow(ctx,label+' '+list.length,x,32,'#f8e858',12);
    list.forEach(function(mon,i){
      var sel=mode===M.mode&&i===M.idx;
      var y=48+i*34;
      ctx.fillStyle=sel?'rgba(60,64,88,.95)':'rgba(28,30,44,.85)';
      roundRect(ctx,x,y,w,30,6);ctx.fill();
      if(sel){ctx.strokeStyle='#f8d048';ctx.stroke();}
      ctx.drawImage(monIcon(mon.sp.id),x+4,y+3,24,24);
      drawTextShadow(ctx,mon.name+' Lv'+mon.lvl,x+34,y+4,'#f8f8f0',12);
      drawTextShadow(ctx,mon.hp+'/'+mon.maxhp,x+w-70,y+5,mon.hp>0?'#a8e8a8':'#f87858',10);
    });
  }
  var x0=Math.round((G.W-460)/2);
  drawList(box,x0,210,'电脑箱',0);
  drawList(party,x0+250,210,'队伍',1);
};
// ---------- 设置 ----------
Menu.upd_options=function(M){
  this.nav(M,4);
  if(consumeConfirm()){
    var o=G.options;
    if(M.idx===0)o.textSpeed=o.textSpeed>=3?1:o.textSpeed+1;
    if(M.idx===1)o.battleAnim=!o.battleAnim;
    if(M.idx===2){o.music=!o.music;if(!o.music)AudioSys.stopMusic();else AudioSys.playMusic(MAPS[G.mapId].music);}
    if(M.idx===3){o.sound=!o.sound;}
    AudioSys.sfx('confirm');
  }
  if(this.cancelOrClose()){}
};
Menu.drw_options=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.8)';ctx.fillRect(0,0,G.W,G.H);
  ctx.fillStyle='rgba(28,30,44,.95)';roundRect(ctx,(G.W-200)/2,(G.H-140)/2,200,140,10);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.4)';ctx.stroke();
  var o=G.options;
  var rows=[['文字速度',['慢','中','快','极快'][o.textSpeed-1]],['战斗特效',o.battleAnim?'开':'关'],['音乐',o.music?'开':'关'],['音效',o.sound?'开':'关']];
  rows.forEach(function(r,i){
    var sel=i===M.idx;
    drawTextShadow(ctx,(sel?'▶ ':'　')+r[0],(G.W-200)/2+20,(G.H-140)/2+16+i*30,sel?'#f8e858':'#e8e8f0',13);
    drawTextShadow(ctx,r[1],(G.W-200)/2+150,(G.H-140)/2+16+i*30,'#a8d8f8',13);
  });
};
// ---------- 快速旅行 ----------
Menu.upd_travel=function(M){
  var towns=Object.keys(G.visitedTowns);
  M.towns=towns;
  var n=Math.max(1,towns.length);
  if(M.idx>=n)M.idx=0;
  this.nav(M,n);
  if(consumeConfirm()&&towns.length){
    var t=towns[M.idx];
    this.close();
    startTransition(function(){
      G.mapId=t;G.player.x=10;G.player.y=12;G.player.dir='down';
      var m=MAPS[t];
      // 找中心门口
      m.warps.forEach(function(w){if(w.to&&w.to.indexOf('center')===0){G.player.x=w.x;G.player.y=w.y+1;}});
      Overworld.refreshMusic();
    },700);
    AudioSys.sfx('confirm');
  }
  if(this.cancelOrClose()){}
};
Menu.drw_travel=function(M,ctx){
  ctx.fillStyle='rgba(16,18,28,.85)';ctx.fillRect(0,0,G.W,G.H);
  drawTextShadow(ctx,'快速旅行（回到去过的城镇中心）',16,14,'#f8e858',13);
  (M.towns||[]).forEach(function(t,i){
    var sel=i===M.idx;
    var y=44+i*30;
    ctx.fillStyle=sel?'rgba(60,64,88,.95)':'rgba(28,30,44,.85)';
    roundRect(ctx,(G.W-240)/2,y,240,26,6);ctx.fill();
    if(sel){ctx.strokeStyle='#f8d048';ctx.stroke();}
    drawTextShadow(ctx,MAPS[t]?MAPS[t].name:t,(G.W-240)/2+20,y+3,sel?'#f8e858':'#e8e8f0',13);
  });
};
// ---------- 存档 ----------
function serializeMon(m){
  return {id:m.sp.id,name:m.name,lvl:m.lvl,exp:m.exp,hp:m.hp,status:m.status,ivs:m.ivs,
    moves:m.moves.map(function(s){return {mv:s.mv,pp:s.pp,maxpp:s.maxpp};})};
}
function deserializeMon(d){
  var sp=spById(d.id);
  var m={sp:sp,name:d.name||sp.name,lvl:d.lvl,exp:d.exp,status:d.status||null,slp:0,toxN:0,cnf:false,
    ivs:d.ivs,moves:d.moves,stages:null};
  calcStats(m);
  m.hp=clamp(d.hp||m.maxhp,0,m.maxhp);
  return m;
}
function saveGame(){
  var data={v:1,mapId:G.mapId,x:G.player.x,y:G.player.y,dir:G.player.dir,
    player:{name:G.player.name,money:G.player.money,badges:G.player.badges,
      bag:G.player.bag,box:G.player.box.map(serializeMon),party:G.player.party.map(serializeMon),
      dex:G.player.dex,lastCenter:G.player.lastCenter,rivalStarter2:G.player.rivalStarter2,
      rivalStarter3:G.player.rivalStarter3,rivalStarterFinal:G.player.rivalStarterFinal},
    flags:G.flags,visitedTowns:G.visitedTowns,options:G.options};
  try{localStorage.setItem('monera_save1',JSON.stringify(data));}catch(e){}
}
function loadGame(){
  var raw=null;
  try{raw=localStorage.getItem('monera_save1');}catch(e){}
  if(!raw)return false;
  var d;
  try{d=JSON.parse(raw);}catch(e){return false;}
  G.options=Object.assign(G.options,d.options||{});
  G.flags=d.flags||{};
  G.visitedTowns=d.visitedTowns||{};
  G.player=makePlayer();
  var p=d.player;
  G.player.name=p.name;G.player.money=p.money;G.player.badges=p.badges;
  G.player.bag=p.bag;G.player.box=(p.box||[]).map(deserializeMon);
  G.player.party=p.party.map(deserializeMon);
  G.player.dex=p.dex;G.player.lastCenter=p.lastCenter;
  G.player.rivalStarter2=p.rivalStarter2;G.player.rivalStarter3=p.rivalStarter3;G.player.rivalStarterFinal=p.rivalStarterFinal;
  G.mapId=d.mapId;G.player.x=d.x;G.player.y=d.y;G.player.dir=d.dir;
  return true;
}
function hasSave(){
  try{return !!localStorage.getItem('monera_save1');}catch(e){return false;}
}
function makePlayer(){
  return {name:'小风',money:3000,badges:[],bag:{potion:3,ball:5},box:[],party:[],
    dex:{seen:{},caught:{}},lastCenter:null,x:8,y:12,dir:'down',rivalStarter2:null,rivalStarter3:null,rivalStarterFinal:null};
}
