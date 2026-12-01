// ===== 大世界引擎 =====
'use strict';
var Overworld={
  cam:{x:0,y:0},walkT:0,moving:false,fromX:0,fromY:0,grassT:0,snowP:[],
  init:function(){
    this.refreshMusic();
  },
  refreshMusic:function(){
    var m=MAPS[G.mapId];if(!m)return;
    AudioSys.playMusic(m.music||'route');
  },
  cur:function(){return MAPS[G.mapId];},
  tileAt:function(m,x,y){
    if(x<0||y<0||x>=m.w||y>=m.h)return 'T';
    return m.grid[y][x];
  },
  solid:function(m,x,y,dir){
    var ch=this.tileAt(m,x,y);
    var d=TILE_DEFS[ch];
    if(!d)return true;
    if(d.solid){
      // NPC占位
      var occ=this.occupied(m,x,y);
      return true;
    }
    if(d.ledge&&dir==='up')return true; // 台地只能跳下
    var occ2=this.occupied(m,x,y);
    if(occ2)return true;
    return false;
  },
  occupied:function(m,x,y){
    var r=false;
    m.npcs.forEach(function(n){if(n.x===x&&n.y===y&&!n.gone)r=true;});
    m.trainers.forEach(function(t){if(t.x===x&&t.y===y&&!t.beat)r=true;});
    if(G.player&&G.player.followerFake){} // 无跟随者
    return r;
  },
  update:function(dt){
    var m=this.cur();if(!m)return;
    // 雪花粒子
    if(m.snow){
      if(this.snowP.length<60)this.snowP.push({x:Math.random()*G.W,y:-5,v:.02+Math.random()*.03,ph:Math.random()*6});
      this.snowP.forEach(function(p){p.y+=p.v*dt;p.x+=Math.sin(p.ph+G.frame/40)*.3;});
      this.snowP=this.snowP.filter(function(p){return p.y<G.H+5;});
    }else this.snowP=[];
    // 对话推进
    if(G.dialog){
      if(consumeConfirm()||consumeCancel()){
        G.dialog.i++;
        if(G.dialog.i>=G.dialog.lines.length){
          var cb=G.dialog.cb;var dg=G.dialog;G.dialog=null;
          if(dg.battleCb){dg.battleCb();return;}
          if(cb)cb();
        }
      }
      return;
    }
    if(this.moving){
      this.walkT+=dt;
      if(this.walkT>=130){
        this.moving=false;
        G.player.x=this.toX;G.player.y=this.toY;
        this.afterStep(m);
      }
      return;
    }
    if(G.menu)return;
    // 互动键
    if(consumeConfirm()){
      if(this.tryInteract(m))return;
    }
    var dx=0,dy=0,dir=null;
    if(G.keys['ArrowUp']||G.keys['w']){dy=-1;dir='up';}
    else if(G.keys['ArrowDown']||G.keys['s']){dy=1;dir='down';}
    else if(G.keys['ArrowLeft']||G.keys['a']){dx=-1;dir='left';}
    else if(G.keys['ArrowRight']||G.keys['d']){dx=1;dir='right';}
    if(dir){
      G.player.dir=dir;
      var nx=G.player.x+dx,ny=G.player.y+dy;
      var tch=this.tileAt(m,nx,ny);
      var td=TILE_DEFS[tch];
      if(td&&td.ledge&&dir==='down'){ // 跳下台地
        this.moving=true;this.walkT=0;this.fromX=G.player.x;this.fromY=G.player.y;
        this.toX=nx;this.toY=ny+1;this.hop=true;AudioSys.sfx('bump');
        return;
      }
      if(!this.solid(m,nx,ny,dir)){
        this.moving=true;this.walkT=0;this.fromX=G.player.x;this.fromY=G.player.y;
        this.toX=nx;this.toY=ny;
      }else{
        if(!this._bumpT||G.time-this._bumpT>400){AudioSys.sfx('bump');this._bumpT=G.time;}
      }
    }
  },
  afterStep:function(m){
    this.hop=false;
    // 传送门
    var wx=G.player.x,wy=G.player.y;
    var warp=null;
    m.warps.forEach(function(w){if(w.x===wx&&w.y===wy)warp=w;});
    if(warp){
      if(!G.flags.gotStarter&&warp.to==='route1'){
        G.player.y+=1;
        showDialog('（先去研究所领取初始萌兽吧！）');
        return;
      }
      AudioSys.sfx('door');
      var self=this;
      startTransition(function(){
        G.mapId=warp.to;G.player.x=warp.tx;G.player.y=warp.ty;G.player.dir=warp.dir||'down';
        self._skipWarp=true;self.refreshMusic();
        // 记录最后到访中心
        var m2=MAPS[warp.to];
        if(m2&&m2.center)G.player.lastCenter={map:warp.to,x:warp.tx,y:warp.ty+1};
        if(m2&&m2.town)G.visitedTowns[warp.to]=1;
      },600);
      return;
    }
    if(this._skipWarp){this._skipWarp=false;return;}
    // 道具拾取
    m.items&&m.items.forEach(function(it){
      if(!G.flags[it.flag]&&it.x===wx&&it.y===wy){
        G.flags[it.flag]=1;
        G.player.bag[it.item]=(G.player.bag[it.item]||0)+it.qty;
        AudioSys.sfx('confirm');
        showDialog('捡到了'+ITEMS[it.item].name+'×'+it.qty+'！');
      }
    });
    // 遇敌
    if(!G.player.party.length)return;
    var tch=this.tileAt(m,wx,wy);
    if(isGrass(tch)&&Math.random()<.11){
      var zone=null;
      m.grass.forEach(function(g){
        if(wx>=g.x&&wx<g.x+g.w&&wy>=g.y&&wy<g.y+g.h)zone=g;
      });
      if(zone){
        var e=pick(zone.list);
        var lvl=irange(e[1],e[2]);
        this.grassT=300;
        startWildBattle(nm(e[0]),lvl,m.bg);
      }
    }
    // 训练师视线
    this.checkTrainerSight(m);
    // 触发器
    var self2=this;
    m.triggers&&m.triggers.forEach(function(tg){
      if(G.flags[tg.flag])return;
      if(wx>=tg.x&&wx<tg.x+tg.w&&wy>=tg.y&&wy<tg.y+tg.h){
        tg.fn(self2);
      }
    });
  },
  checkTrainerSight:function(m){
    var p=G.player,self=this;
    if(!G.player.party.length)return;
    m.trainers.forEach(function(t){
      if(t.beat)return;
      var dx=[0,0,-1,1],dy=[-1,1,0,0],di={up:0,down:1,left:2,right:3};
      var di_=di[t.dir];
      for(var i=1;i<=(t.sight||0);i++){
        var sx=t.x+dx[di_]*i,sy=t.y+dy[di_]*i;
        if(isSolid(self.tileAt(m,sx,sy)))break;
        if(sx===p.x&&sy===p.y){
          self.startTrainer(t,m);
          return;
        }
      }
    });
  },
  startTrainer:function(t,m){
    var self=this;
    G.player.dir={up:'down',down:'up',left:'right',right:'left'}[t.dir];
    showDialog([t.name+(t.cls?'（'+t.cls+'）':'')+'发起了对战！'],function(){});
    var lines=t.lines||['就决定是你了！'];
    G.dialog={lines:lines,i:0,cb:null,battleCb:function(){
      startTrainerBattle(t,m);
    }};
  },
  tryInteract:function(m){
    var p=G.player;
    var dx={up:0,down:0,left:-1,right:1}[p.dir],dy={up:-1,down:1,left:0,right:0}[p.dir];
    var tx=p.x+dx,ty=p.y+dy;
    // NPC
    var hit=null;
    m.npcs.forEach(function(n){if(!n.gone&&n.x===tx&&n.y===ty)hit=n;});
    m.trainers.forEach(function(t){if(!t.beat&&t.x===tx&&t.y===ty)hit=t;});
    if(hit){
      hit.dir={up:'down',down:'up',left:'right',right:'left'}[p.dir]||'down';
      this.talkTo(hit,m);
      return true;
    }
    // 告示牌
    var ch=this.tileAt(m,tx,ty);
    if(ch==='S'){
      var signText='「'+(m.name||'未知地点')+'」';
      if(m.id==='home_town')signText='「起风镇」被微风眷顾的小镇，冒险的起点。';
      else if(m.id==='town1')signText='「晨叶市」东行穿林，湖畔在望。';
      else if(m.id==='town2')signText='「湖畔镇」临水而居，渔歌阵阵。';
      else if(m.id==='town3')signText='「闪电市」不夜之城，电流涌动。';
      else if(m.id==='town4')signText='「矿山镇」大地深处的脉搏。';
      else if(m.id==='town5')signText='「百花市」四季花开，香气满城。';
      else if(m.id==='town6')signText='「迷心镇」心之所向，迷雾所至。';
      else if(m.id==='town7')signText='「龙脊镇」雪岭之巅，龙吟回荡。';
      else if(m.id==='town8')signText='「暮影市」暮色永驻，暗影潜行。向北：胜利之路。';
      else if(m.id==='route1')signText='「1号道路」北通晨叶市。';
      else signText='「'+m.name+'」';
      showDialog(signText);
      return true;
    }
    // 电脑
    if(ch==='p'){
      Menu.open('box',{});
      return true;
    }
    // 石碑/祭坛
    if(ch==='Z'){
      if(m.id==='shrine')showDialog('古老的石碑：昼夜轮转，玄龙长眠。');
      else showDialog('一座古老的石碑，字迹已经模糊。');
      return true;
    }
    return false;
  },
  talkTo:function(n,m){
    var self=this;
    if(n.type==='heal'){
      healAll();
      AudioSys.sfx('heal');
      showDialog(['欢迎下次光临～','你的萌兽已经生龙活虎了！']);
      return;
    }
    if(n.type==='shop'){
      Menu.open('shop',{});
      return;
    }
    if(n.type==='pc'){Menu.open('box',{});return;}
    if(n.type==='gate'){
      if(G.player.badges.length>=n.gateBadges){
        showDialog(['你已经收集了'+n.gateBadges+'枚徽章，请通过吧！']);
        n.gone=true; // 让开
      }else{
        showDialog(n.lines);
      }
      return;
    }
    if(n.type==='trainer'||n.type==='gymtrainer'){
      if(n.beat){showDialog(n.afterLine||['打得很不错！继续加油！']);return;}
      var lines=n.lines||['来战斗吧！'];
      G.dialog={lines:lines,i:0,battleCb:function(){
        startTrainerBattle(n,m);
      }};
      return;
    }
    if(n.type==='gym'){
      if(G.flags['gym_'+m.id]){showDialog(['你的实力我已经见证了，去吧，更强的对手在前方。']);return;}
      G.dialog={lines:[n.lines[0]],i:0,battleCb:function(){
        startGymBattle(n,m);
      }};
      return;
    }
    if(n.type==='e4'){
      if(G.flags['e4_'+n.e4]){showDialog(['输了就要服气……快去挑战下一位吧。']);return;}
      // 顺序挑战
      if(n.e4>1&&!G.flags['e4_'+(n.e4-1)]){
        showDialog(['（请先按顺序挑战其他天王）']);return;
      }
      G.dialog={lines:[n.lines[0]],i:0,battleCb:function(){
        startTrainerBattle({name:n.name,cls:'四天王',team:n.team,money:n.money,sprite:n.sprite,
          lines:['我叫'+n.name+'！'],badge:null,id:'e4'+n.e4+'@'+m.id,e4:n.e4},m,true);
      }};
      return;
    }
    if(n.type==='story'){n.fn&&n.fn(self);return;}
    // 教授（初始剧情）
    if(n.id==='prof'&&!G.flags.gotStarter){
      Main.starterScene();
      return;
    }
    if(n.id==='prof'&&G.flags.gotStarter){
      showDialog(['图鉴完成度：'+dexCount()+'／'+SPECIES.length+'。','去吧，成为冠军！']);
      return;
    }
    showDialog(n.lines&&n.lines.length?n.lines:['……']);
  },
  // ---------- 剧情事件 ----------
  evilEvent1:function(){
    G.flags.evil1=1;
    showDialog(['暗蚀队小卒：这座城市的电塔归我们了！','暗蚀队小卒：想多管闲事？先尝尝我们的厉害！'],function(){});
    G.dialog.battleCb=function(){
      startTrainerBattle({name:'暗蚀队小卒',cls:'暗蚀队',team:[['毒丝蛛',20],['毒气球',20]],money:300,sprite:'grunt',
        lines:['可恶……'],id:'evil1a@town3'},MAPS['town3']);
    };
  },
  rivalBattle2:function(){
    G.flags.rival2=1;
    var rivalStarter=G.player.rivalStarter2||'藤纹蛇';
    showDialog(['小蕾：哟，这不是'+G.player.name+'吗？','小蕾：我的萌兽又变强了，来试试！'],function(){});
    G.dialog.battleCb=function(){
      startTrainerBattle({name:'小蕾',cls:'宿敌',team:[['啾啾鼠',8],[rivalStarter,10]],money:300,sprite:'rival',
        lines:['哼，又输了……下次不会了！'],win:'小蕾：为什么你会变得这么强……',id:'rival2@forest1'},MAPS['forest1']);
    };
  },
  rivalBattle3:function(){
    G.flags.rival3=1;
    var st=G.player.rivalStarter3||'藤王蛇';
    showDialog(['小蕾：百花市的道馆我刚刚打完，你也来试试？','小蕾：不过在之前——先和我打一场！'],function(){});
    G.dialog.battleCb=function(){
      startTrainerBattle({name:'小蕾',cls:'宿敌',team:[['大颊鼠',30],['灵瞳猫',31],[st,33]],money:1500,sprite:'rival',
        lines:['小蕾：好！你已经超过我了……'],win:'小蕾：联盟见，别输给别人啊！',id:'rival3@town5'},MAPS['town5']);
    };
  },
  evilShrineEvent:function(){
    if(G.flags.evil_shrine)return;
    showDialog(['暗蚀队干部：仪式已经完成！','暗蚀队干部：玄龙大人即将苏醒，世界将陷入永夜！','暗蚀队老大·夜枭：谁在打扰我们的仪式？','夜枭：既然来了，就成为永夜的祭品吧！'],function(){});
    G.dialog.battleCb=function(){
      startTrainerBattle({name:'夜枭',cls:'暗蚀队老大',team:[['小影魅',46],['冥犬',47],['暗夜魔影',49]],money:4000,sprite:'boss',
        lines:['夜枭：不可能……仪式被破坏了……','暗蚀队灰溜溜地逃走了。'],win:'夜枭：玄龙啊……把它留给你们，我还会回来的！',id:'evilboss@shrine'},MAPS['shrine'],false,function(){
          G.flags.evil_shrine=1;
          showDialog(['封印松动，玄龙从神社深处现身了！'],function(){Overworld.xuanlongEvent();});
        });
    };
  },
  xuanlongEvent:function(){
    if(G.flags.legend_xuanlong)return;
    G.flags.legend_xuanlong=1;
    showDialog(['幽冥之龙·玄龙（Lv50）出现了！','（可以捕捉它！这是千载难逢的机会）'],function(){});
    G.dialog.battleCb=function(){
      startWildBattle(nm('玄龙'),50,'evil');
    };
  },
  legendaryEvent:function(name,lvl,flag,afterChampion){
    if(G.flags[flag])return;
    if(name==='星愿兽'&&!G.flags.champion){showDialog(['（一个温柔的声音：等你能守护这个世界时，再来见我吧）']);return;}
    G.flags[flag]=1;
    showDialog(['传说中的'+name+'（Lv'+lvl+'）出现了！'],function(){});
    G.dialog.battleCb=function(){
      startWildBattle(nm(name),lvl,name==='冰麟'?'snow':'grass');
    };
  },
  championBattle:function(){
    if(!G.flags.e4_1||!G.flags.e4_2||!G.flags.e4_3||!G.flags.e4_4)return;
    if(G.flags.champion){showDialog(['你已经是冠军了。为守卫联盟而战吧！']);G.dialog.battleCb=null;return;}
    var st=G.player.rivalStarterFinal||'丛林鼠王';
    showDialog(['小蕾：等你很久了，'+G.player.name+'。','小蕾：我一路看着你变强，也一路追着你的背影。','小蕾：现在，让我看看谁才配站在顶点！'],function(){});
    G.dialog.battleCb=function(){
      startTrainerBattle({name:'冠军·小蕾',cls:'联盟冠军',team:[['灵瞳猫',55],['巨洋鲸',56],['极夜枭',56],[st,58]],money:12000,sprite:'champ',
        lines:['小蕾：…我输了。真心为你高兴。','大木博士：恭喜！新的冠军诞生了！','★ 你被载入联盟名人堂！ ★'],win:'小蕾：接下来轮到我追上你了！',id:'champion@league'},MAPS['league'],false,function(){
          G.flags.champion=1;
          AudioSys.playMusic('ending');
          showDialog(['★ 感谢游玩《萌兽纪元》！ ★','已解锁：全国图鉴继续收集、传说萌兽星愿兽（古神社）、联盟再挑战。','接下来就交给你了，冠军！']);
        });
    };
  },
  // ---------- 绘制 ----------
  draw:function(ctx){
    var m=this.cur();if(!m)return;
    var p=G.player;
    // 摄影机
    var tw=16,viewW=G.W/tw,viewH=G.H/tw;
    var px_=p.x,py_=p.y;
    if(this.moving){
      var pr=Math.min(1,this.walkT/130);
      px_=this.fromX+(this.toX-this.fromX)*pr;
      py_=this.fromY+(this.toY-this.fromY)*pr;
      if(this.hop)py_-=Math.sin(pr*Math.PI)*.5;
    }
    var camX=m.w<viewW?(m.w-viewW)/2:clamp(px_-viewW/2,0,m.w-viewW);
    var camY=m.h<viewH?(m.h-viewH)/2:clamp(py_-viewH/2,0,m.h-viewH);
    this.cam.x=camX;this.cam.y=camY;
    var frame=Math.floor(G.time/500)%2;
    var startX=Math.floor(camX),startY=Math.floor(camY);
    var endX=Math.min(m.w-1,Math.ceil(camX+viewW)),endY=Math.min(m.h-1,Math.ceil(camY+viewH));
    // tiles
    for(var y=startY;y<=endY;y++)for(var x=startX;x<=endX;x++){
      var ch=this.tileAt(m,x,y);
      var sx=Math.round((x-camX)*tw),sy=Math.round((y-camY)*tw);
      ctx.drawImage(tileSprite(ch,frame,hashV(x,y,1)),sx,sy);
    }
    // ===== 装饰层：路缘/野花/草簇/水岸 =====
    var NATURAL={'G':1,'g':1,'F':1,'N':1,'Y':1,'T':1,'o':1,'s':1};
    for(var dy2=startY;dy2<=endY;dy2++)for(var dx2=startX;dx2<=endX;dx2++){
      var dch=this.tileAt(m,dx2,dy2);
      var dsx=Math.round((dx2-camX)*tw),dsy=Math.round((dy2-camY)*tw);
      if(dch==='P'){
        ctx.fillStyle='#c0a26a';
        if(NATURAL[this.tileAt(m,dx2,dy2-1)])ctx.fillRect(dsx,dsy,16,2);
        if(NATURAL[this.tileAt(m,dx2,dy2+1)])ctx.fillRect(dsx,dsy+14,16,2);
        if(NATURAL[this.tileAt(m,dx2-1,dy2)])ctx.fillRect(dsx,dsy,2,16);
        if(NATURAL[this.tileAt(m,dx2+1,dy2)])ctx.fillRect(dsx+14,dsy,2,16);
      }else if(dch==='G'){
        var fv=hashV(dx2,dy2,7);
        if(fv>0.94){ // 野花
          ctx.fillStyle=fv>0.97?'#f49ac0':'#f8f0f8';
          ctx.fillRect(dsx+6,dsy+6,3,3);
          ctx.fillStyle=fv>0.97?'#fff':'#f8d048';ctx.fillRect(dsx+7,dsy+7,1,1);
          ctx.fillStyle='#4c9030';ctx.fillRect(dsx+7,dsy+9,1,3);ctx.fillRect(dsx+5,dsy+10,2,1);
        }else if(fv<0.1){ // 草簇
          ctx.fillStyle='#64a83c';
          ctx.fillRect(dsx+4,dsy+8,1,4);ctx.fillRect(dsx+6,dsy+6,1,6);ctx.fillRect(dsx+8,dsy+9,1,3);
        }
      }else if(dch==='W'){
        var land=function(xx,yy){var t=Overworld.tileAt(m,xx,yy);return t!=='W'&&t!=='b';};
        ctx.fillStyle='rgba(220,240,255,.55)';
        if(land(dx2,dy2-1))ctx.fillRect(dsx,dsy,16,2);
        if(land(dx2,dy2+1))ctx.fillRect(dsx,dsy+14,16,2);
        if(land(dx2-1,dy2))ctx.fillRect(dsx,dsy,2,16);
        if(land(dx2+1,dy2))ctx.fillRect(dsx+14,dsy,2,16);
      }
    }
    // 地图物件绘制列表（y排序）
    var draws=[];
    m.items&&m.items.forEach(function(it){
      if(!G.flags[it.flag])draws.push({y:it.y,fn:function(){
        ctx.drawImage(tileSprite('o',0),it.x*0,0);// no-op占位
        var bx=Math.round((it.x-camX)*tw),by=Math.round((it.y-camY)*tw);
        // 物品球
        ctx.fillStyle='#c83028';ctx.beginPath();ctx.arc(bx+8,by+6,5,Math.PI,0);ctx.fill();
        ctx.fillStyle='#f0f0f0';ctx.beginPath();ctx.arc(bx+8,by+6,5,0,Math.PI);ctx.fill();
        ctx.fillStyle='#222';ctx.fillRect(bx+3,by+5,10,2);
      }});
    });
    // NPC与训练师
    m.npcs.forEach(function(n){
      if(n.gone)return;
      draws.push({y:n.y,fn:function(){
        var sx=Math.round((n.x-camX)*tw),sy=Math.round((n.y-camY)*tw);
        var img=charSprite(n.sprite,n.dir,0);
        ctx.fillStyle='rgba(20,20,30,.25)';
        ctx.beginPath();ctx.ellipse(sx+8,sy+14,6,2.4,0,0,Math.PI*2);ctx.fill();
        ctx.drawImage(img,sx+(16-img.width)/2,sy+16-img.height+2);
        if(n.type==='gate'||n.type==='e4'||n.type==='gym'){
          ctx.fillStyle='rgba(255,80,80,'+(0.5+0.4*Math.sin(G.time/300))+')';
          ctx.font='10px sans-serif';ctx.textAlign='center';ctx.fillText('!',sx+8,sy-2);
        }
      }});
    });
    m.trainers.forEach(function(t){
      if(t.beat)return;
      draws.push({y:t.y,fn:function(){
        var sx=Math.round((t.x-camX)*tw),sy=Math.round((t.y-camY)*tw);
        var img=charSprite(t.sprite,t.dir,0);
        ctx.fillStyle='rgba(20,20,30,.25)';
        ctx.beginPath();ctx.ellipse(sx+8,sy+14,6,2.4,0,0,Math.PI*2);ctx.fill();
        ctx.drawImage(img,sx+(16-img.width)/2,sy+16-img.height+2);
      }});
    });
    // 玩家
    draws.push({y:py_,fn:function(){
      var sx=Math.round((px_-camX)*tw),sy=Math.round((py_-camY)*tw);
      var wf=Overworld.moving?(Math.floor(Overworld.walkT/65)%2):0;
      var himg=charSprite('hero',p.dir,wf);
      ctx.fillStyle='rgba(20,20,30,.3)';
      ctx.beginPath();ctx.ellipse(sx+8,sy+14,6.5,2.6,0,0,Math.PI*2);ctx.fill();
      ctx.drawImage(himg,sx+(16-himg.width)/2,sy+16-himg.height+2);
      // 草丛扰动
      if(Overworld.grassT>0){
        Overworld.grassT-=16;
        ctx.fillStyle='rgba(60,120,40,.7)';
        for(var i=0;i<4;i++){
          var a=G.time/50+i*1.57;
          ctx.fillRect(sx+8+Math.cos(a)*7,sy+12+Math.sin(a)*3,2,2);
        }
      }
    }});
    draws.sort(function(a,b){return a.y-b.y;});
    draws.forEach(function(d){d.fn();});
    // 雪
    this.snowP.forEach(function(p2){
      ctx.fillStyle='rgba(255,255,255,.85)';
      ctx.fillRect(p2.x,p2.y,2,2);
    });
    // 室内暗角
    if(m.indoor){
      var g=ctx.createRadialGradient(G.W/2,G.H/2,120,G.W/2,G.H/2,320);
      g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,20,.28)');
      ctx.fillStyle=g;ctx.fillRect(0,0,G.W,G.H);
    }
    // 位置标签
    drawTextShadow(ctx,m.name,8,6,'rgba(255,255,255,.85)',11);
    // 徽章
    if(G.player.badges.length>0){
      ctx.fillStyle='rgba(20,22,32,.6)';
      roundRect(ctx,G.W-14-G.player.badges.length*16,4,G.player.badges.length*16+8,18,5);ctx.fill();
      G.player.badges.forEach(function(b,i){
        ctx.fillStyle='#f8d048';ctx.beginPath();
        ctx.arc(G.W-20-i*16,13,5,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#a08020';ctx.stroke();
      });
    }
    // 对话框
    if(G.dialog)drawDialogBox(ctx,G.dialog);
  }
};
// ---------- 战斗启动 ----------
function startWildBattle(spId,lvl,bg){
  AudioSys.stopMusic();
  dexRegister(spId,'seen');
  Battle.start({kind:'wild',enemies:[{id:spId,lvl:lvl}],bg:bg||'grass',music:'battle'});
}
function startTrainerBattle(t,m,isE4,afterCb){
  AudioSys.stopMusic();
  t.team.forEach(function(e){dexRegister(nm(e[0]),'seen');});
  Battle.start({kind:'trainer',trainer:{name:t.name,cls:t.cls,lines:{intro:t.lines?t.lines[0]:null,win:t.win},
    money:t.money,sprite:t.sprite},
    enemies:t.team.map(function(e){return {id:nm(e[0]),lvl:e[1]};}),
    bg:(m&&m.gymType)?('gym'):((m&&m.bg)||'grass'),music:'gym',
    onEnd:function(result){
      if(result==='win'){
        t.beat=true;
        if(t.badge){G.flags['gym_'+m.id]=1;}
        if(t.e4)G.flags['e4_'+t.e4]=1;
      }
      if(afterCb)afterCb(result);
    }});
}
function startGymBattle(n,m){
  AudioSys.stopMusic();
  n.team.forEach(function(e){dexRegister(nm(e[0]),'seen');});
  Battle.start({kind:'trainer',trainer:{name:'馆主'+n.leaderName,cls:'道馆馆主',
    lines:{intro:n.lines[0],win:n.winLine},money:n.money,sprite:n.sprite,badge:n.badge+'徽章'},
    enemies:n.team.map(function(e){return {id:nm(e[0]),lvl:e[1]};}),
    bg:'gym',music:'gym',
    onEnd:function(result){
      if(result==='win')G.flags['gym_'+m.id]=1;
    }});
}
function healAll(){G.player.party.forEach(healMonFull);}
function dexCount(){var n=0;for(var k in G.player.dex.caught)n++;return n;}
function dexRegister(spId,kind){
  var d=G.player.dex;
  if(!d.seen[spId]){d.seen[spId]=1;}
  if(kind==='caught')d.caught[spId]=1;
}
function showDialog(lines,cb){
  G.dialog={lines:Array.isArray(lines)?lines:[lines],i:0,cb:cb||null};
}
