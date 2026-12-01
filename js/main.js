// ===== 主程序 =====
'use strict';
var Main={
  resize:function(){
    var dpr=window.devicePixelRatio||1;
    var cw=window.innerWidth,ch=window.innerHeight;
    var devW=Math.max(320,Math.round(cw*dpr)),devH=Math.max(240,Math.round(ch*dpr));
    var devScale=Math.max(1,Math.round(Math.min(devW/340,devH/260)));
    G.W=Math.ceil(devW/devScale);G.H=Math.ceil(devH/devScale);
    G.canvas.width=devW;G.canvas.height=devH;
    G.canvas.style.width=cw+'px';G.canvas.style.height=ch+'px';
    G.buf.width=G.W;G.buf.height=G.H;
    G.ctx=G.buf.getContext('2d');
    G.ctx.imageSmoothingEnabled=false;
  },
  starterIdx:0,titleIdx:0,nameBuf:'',phase:'title',
  boot:function(){
    G.canvas=document.getElementById('game');
    G.buf=document.createElement('canvas');
    G.sctx=G.canvas.getContext('2d');
    G.sctx.imageSmoothingEnabled=false;
    this.resize();
    var self2=this;
    window.addEventListener('resize',function(){self2.resize();});
    // 预渲染
    SPECIES.forEach(function(sp){monSprite(sp.id);});
    var last=0;
    var self=this;
    function loop(ts){
      var dt=Math.min(50,ts-last);last=ts;
      G.frame++;G.time+=dt;
      self.tick(dt);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    Skins.init();
    // 开始键
    window.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&G.mode==='overworld'&&!G.dialog&&!G.menu&&!Overworld.moving){
        if(G.menu)Menu.close();else Menu.open('start',{});
        queueKey('Escape');G.keyPresses=G.keyPresses.filter(function(k){return k!=='Escape';});
      }
    });
  },
  tick:function(dt){
    var ctx=G.ctx;
    // 更新
    if(G.transition){updateTransition(dt);}
    if(!G.transition||G.transition.phase===1){
      if(G.mode==='title')this.updTitle();
      else if(G.mode==='intro')this.updIntro(dt);
      else if(G.mode==='overworld'){
        if(G.menu)Menu.update(dt);else Overworld.update(dt);
      }
      else if(G.mode==='battle'){
        if(G.menu)Menu.update(dt);else Battle.update(dt);
      }
    }
    // 绘制
    ctx.fillStyle='#000';ctx.fillRect(0,0,G.W,G.H);
    if(G.mode==='title')this.drawTitle(ctx);
    else if(G.mode==='intro')this.drawIntro(ctx);
    else if(G.mode==='overworld')Overworld.draw(ctx);
    else if(G.mode==='battle')Battle.draw(ctx);
    if(G.menu)Menu.draw(ctx);
    drawTransition(ctx);
    if(G.debug){
      drawTextShadow(ctx,'DBG '+G.mode+' '+G.mapId+' '+G.player.x+','+G.player.y+' fps~'+Math.round(1000/Math.max(1,dt)),4,G.H-12,'#8f8',9);
    }
    G.sctx.imageSmoothingEnabled=false;
    G.sctx.drawImage(G.buf,0,0,G.W,G.H,0,0,G.canvas.width,G.canvas.height);
  },
  // ---------- 标题 ----------
  updTitle:function(){
    var opts=hasSave()?2:1;
    if(consumeKey('ArrowUp')||consumeKey('ArrowDown')){this.titleIdx=(this.titleIdx+1)%opts;AudioSys.sfx('menu');}
    if(consumeConfirm()){
      AudioSys.sfx('confirm');
      if(this.titleIdx===0&&hasSave()){
        loadGame();G.mode='overworld';Overworld.refreshMusic();
      }else{
        this.phase='intro';this.introStep=0;this.nameBuf='';this.startIntro();
      }
    }
  },
  drawTitle:function(ctx){
    var t=G.time;
    var W=G.W,H=G.H;
    // ===== 晨曦天空 =====
    var sky=ctx.createLinearGradient(0,0,0,H*.75);
    sky.addColorStop(0,'#2b3a6e');sky.addColorStop(.45,'#7a5fa8');sky.addColorStop(.8,'#e88870');sky.addColorStop(1,'#f8b878');
    ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    // 太阳光晕
    var sunX=W*.78,sunY=H*.30;
    var sg=ctx.createRadialGradient(sunX,sunY,4,sunX,sunY,H*.5);
    sg.addColorStop(0,'rgba(255,240,200,.95)');sg.addColorStop(.25,'rgba(255,210,150,.5)');sg.addColorStop(1,'rgba(255,200,140,0)');
    ctx.fillStyle=sg;ctx.fillRect(0,0,W,H);
    // 漂浮云带
    ctx.fillStyle='rgba(255,235,220,.30)';
    for(var cl=0;cl<5;cl++){
      var cy=H*.14+cl*H*.075;
      var cx=((t/90+cl*W/2.7)%(W+300))-150;
      ctx.beginPath();
      ctx.ellipse(cx,cy,110,13+cl*3,0,0,Math.PI*2);
      ctx.ellipse(cx+70,cy+6,70,9,0,0,Math.PI*2);
      ctx.fill();
    }
    // 星星（上半）
    for(var i=0;i<26;i++){
      var sx=(i*97+13)%W,sy=(i*53)%(H*.4);
      var tw=.35+.6*Math.abs(Math.sin(t/800+i));
      ctx.fillStyle='rgba(255,255,255,'+tw*.7+')';
      ctx.fillRect(sx,sy,2,2);
    }
    // 远山剪影两层
    ctx.fillStyle='rgba(52,42,84,.85)';
    ctx.beginPath();ctx.moveTo(0,H*.78);
    for(i=0;i<=W;i+=60)ctx.lineTo(i,H*.78-((i/60)%2)*H*.06-((i/120)%3)*H*.025);
    ctx.lineTo(W,H*.78);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(34,28,58,.95)';
    ctx.beginPath();ctx.moveTo(0,H*.84);
    for(i=40;i<=W;i+=56)ctx.lineTo(i,H*.84-((i/56)%2)*H*.05);
    ctx.lineTo(W,H*.84);ctx.closePath();ctx.fill();
    // 前景草地剪影 + 风粒
    ctx.fillStyle='#1c1830';
    ctx.beginPath();ctx.moveTo(0,H);
    ctx.lineTo(0,H*.94);
    for(i=0;i<=W;i+=24)ctx.lineTo(i,H*.94-((i/24)%2)*H*.012-Math.sin(i*.05)*2);
    ctx.lineTo(W,H);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(255,220,180,.5)';
    for(i=0;i<14;i++){
      var fx=((t*.06+i*97)%(W+40))-20,fy=H*.9+((i*37)%Math.max(1,H*.08));
      ctx.fillRect(fx,fy,2,2);
    }
    // ===== 神兽剪影展示（暮色剪影+轮廓光+月轮） =====
    var art=legendaryArt();
    var artS=Math.min(H*.62,W*.44);
    var bob=Math.sin(t/500)*4;
    var ax=W*.72-artS/2,ay=H*.26-artS/2+bob;
    var ccx=W*.72,ccy=H*.26;
    // 月轮
    var mr=artS*.52;
    var mg=ctx.createRadialGradient(ccx,ccy,mr*.55,ccx,ccy,mr*1.25);
    mg.addColorStop(0,'rgba(255,236,200,.5)');mg.addColorStop(.62,'rgba(255,220,170,.28)');mg.addColorStop(1,'rgba(255,210,160,0)');
    ctx.fillStyle=mg;ctx.fillRect(ccx-mr*1.4,ccy-mr*1.4,mr*2.8,mr*2.8);
    ctx.fillStyle='#ffeec8';ctx.beginPath();ctx.arc(ccx,ccy,mr*.62,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(230,190,150,.35)';
    ctx.beginPath();ctx.arc(ccx-mr*.18,ccy-mr*.1,mr*.1,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(ccx+mr*.15,ccy+mr*.16,mr*.07,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(ccx+mr*.05,ccy-mr*.25,mr*.05,0,Math.PI*2);ctx.fill();
    // 剪影+轮廓光（用缓存，避免每帧合成）
    if(!window.__silCache||window.__silCacheSrc!==art){
      function tint(cv2,color){var t2=document.createElement('canvas');t2.width=cv2.width;t2.height=cv2.height;var tx2=t2.getContext('2d');tx2.drawImage(cv2,0,0);tx2.globalCompositeOperation='source-in';tx2.fillStyle=color;tx2.fillRect(0,0,t2.width,t2.height);return t2;}
      var sil=tint(art,'#33203f');
      var rim=tint(art,'#ffb050');
      var glow=tint(art,'#ff8830');
      window.__silCache={sil:sil,rim:rim,glow:glow,src:art};
    }
    var sc=window.__silCache;
    // 外圈光晕（多层偏移）
    ctx.globalAlpha=.16;
    [[7,0],[-7,0],[0,7],[0,-7],[5,5],[-5,5],[5,-5],[-5,-5]].forEach(function(o){
      ctx.drawImage(sc.glow,ax+o[0]*artS/96,ay+o[1]*artS/96,artS,artS);
    });
    ctx.globalAlpha=.4;
    [[3.5,0],[-3.5,0],[0,3.5],[0,-3.5]].forEach(function(o){
      ctx.drawImage(sc.rim,ax+o[0]*artS/96,ay+o[1]*artS/96,artS,artS);
    });
    ctx.globalAlpha=1;
    // 本体剪影
    ctx.drawImage(sc.sil,ax,ay,artS,artS);
    // 剪影上的暖色描边感（上部偏移亮色低透明）
    ctx.globalAlpha=.22;
    ctx.drawImage(sc.rim,ax-artS*.012,ay-artS*.016,artS,artS);
    ctx.globalAlpha=.12;
    ctx.drawImage(sc.glow,ax-artS*.02,ay-artS*.028,artS,artS);
    ctx.globalAlpha=1;
    // 外发光
    var gl=ctx.createRadialGradient(W*.72,H*.34,artS*.1,W*.72,H*.34,artS*.72);
    gl.addColorStop(0,'rgba(255,170,80,.4)');gl.addColorStop(.55,'rgba(255,130,60,.18)');gl.addColorStop(1,'rgba(255,120,50,0)');
    ctx.fillStyle=gl;ctx.fillRect(0,0,W,H);
    // 地面光环
    ctx.strokeStyle='rgba(255,210,140,'+(0.4+0.25*Math.sin(t/300))+')';
    ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(W*.72,H*.62,artS*.4+Math.sin(t/500)*5,artS*.08,0,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='rgba(255,240,200,.25)';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(W*.72,H*.62,artS*.5,artS*.1,0,0,Math.PI*2);ctx.stroke();
    // 余烬粒子上升
    for(var em=0;em<14;em++){
      var ex2=W*.72+Math.sin(t/520+em*1.7)*artS*.34;
      var ey2=H*.58-((t*.028+em*36)%(artS*.72));
      var ea=clamp(1-((t*.028+em*36)%(artS*.72))/(artS*.72),0,1)*.9;
      ctx.globalAlpha=ea;
      ctx.fillStyle=em%3?'#f8b848':'#f86838';
      var es=(em%3===0)?3:2;
      ctx.fillRect(ex2,ey2,es,es);
    }
    ctx.globalAlpha=1;
    // ===== 御三家小图（右下） =====
    var starters=['叶苗鼠','焰尾狐','泡泡蛙'];
    starters.forEach(function(n,i){
      var s2=Math.max(22,artS*.13);
      var x=W*.72-(s2*1.7)+i*(s2*1.7),y=H*.66;
      ctx.drawImage(monSprite(SP_BY_NAME[n].id),x-s2/2,y,s2,s2);
    });
    // ===== LOGO 区（左） =====
    var lx=Math.max(18,W*.07),ly=H*.16;
    // 精灵球徽记
    var bx2=lx+22,by2=ly-24;
    ctx.fillStyle='#20242e';ctx.beginPath();ctx.arc(bx2,by2,12,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f07038';ctx.beginPath();ctx.arc(bx2,by2,10,Math.PI,0);ctx.fill();
    ctx.fillStyle='#f8f4ec';ctx.beginPath();ctx.arc(bx2,by2,10,0,Math.PI);ctx.fill();
    ctx.fillStyle='#20242e';ctx.fillRect(bx2-10,by2-1.5,20,3);
    ctx.fillStyle='#f8f4ec';ctx.beginPath();ctx.arc(bx2,by2,4,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f8d048';ctx.beginPath();ctx.arc(bx2,by2,2,0,Math.PI*2);ctx.fill();
    // 主标题
    var fs=Math.min(64,W*.11);
    ctx.font='bold '+fs+'px "PingFang SC","Hiragino Sans GB",sans-serif';
    ctx.textAlign='left';ctx.textBaseline='top';
    ctx.lineWidth=Math.max(5,fs*.11);ctx.lineJoin='round';
    ctx.strokeStyle='rgba(30,20,40,.9)';ctx.strokeText('萌兽纪元',lx,ly);
    var lg2=ctx.createLinearGradient(0,ly,0,ly+fs);
    lg2.addColorStop(0,'#fff3c8');lg2.addColorStop(.45,'#f8c848');lg2.addColorStop(1,'#e87830');
    ctx.fillStyle=lg2;ctx.fillText('萌兽纪元',lx,ly);
    // 英文副标 + 分隔线
    ctx.font='bold '+Math.max(11,fs*.16)+'px sans-serif';
    ctx.fillStyle='rgba(255,255,255,.92)';
    var spaced='MONSTER ERA'.split('').join(' ');
    ctx.fillText(spaced,lx+2,ly+fs+10);
    ctx.fillStyle='#f8d048';
    ctx.fillRect(lx+2,ly+fs+Math.max(11,fs*.16)+26,fs*3.6,3);
    ctx.fillStyle='rgba(255,255,255,.65)';
    ctx.font='11px sans-serif';
    ctx.fillText('像素萌兽RPG · v1.0',lx+2,ly+fs+Math.max(11,fs*.16)+38);
    // ===== 菜单（左下） =====
    var opts=hasSave()?['继续游戏','新游戏']:['新游戏'];
    var my0=H*.80;
    opts.forEach(function(o,i){
      var sel=i===Main.titleIdx;
      var y=my0+i*34;
      if(sel){
        var pulse=1+Math.sin(t/180)*.05;
        ctx.fillStyle='rgba(255,255,255,.12)';
        roundRect(ctx,lx-4,y-5,(fs*.32)*pulse+o.length*fs*.42+40,28,6);ctx.fill();
      }
      ctx.font='bold 20px "PingFang SC","Hiragino Sans GB",sans-serif';
      if(sel){
        ctx.fillStyle='#f8d048';
        var ax=lx+6+Math.sin(t/200)*2;
        ctx.beginPath();ctx.moveTo(ax,y+3);ctx.lineTo(ax+10,y+10);ctx.lineTo(ax,y+17);ctx.closePath();ctx.fill();
        drawTextShadow(ctx,o,lx+22,y+3,'#fff3c0',20);
      }else drawTextShadow(ctx,o,lx+22,y+3,'rgba(255,255,255,.75)',20);
    });
    // 页脚
    ctx.font='10px sans-serif';
    ctx.fillStyle='rgba(255,255,255,.5)';
    ctx.fillText('原创致敬作品 · Original Fan Work · 不含任何任天堂素材',lx,H-16);
    ctx.textAlign='left';
  },
  // ---------- 开局 ----------
  introSteps:[
    '大木博士：欢迎来到萌兽的世界！',
    '大木博士：这个世界住着名为"萌兽"的神奇生物。',
    '大木博士：人们与萌兽为伴、共同冒险。',
    '大木博士：你叫什么名字？（输入后按回车，直接回车用默认名）'
  ],
  updIntro:function(dt){
    var self=this;
    if(G.dialog){
      if(consumeConfirm()||consumeCancel()){
        G.dialog.i++;
        if(G.dialog.i>=G.dialog.lines.length){
          var cb=G.dialog.cb,dg=G.dialog;
          G.dialog=null;
          if(dg.battleCb){dg.battleCb();return;}
          if(cb)cb();
        }
      }
      return;
    }
    if(this._phase==='name'){
      // 名字输入由全局keydown记录
      return;
    }
    if(this._phase==='starter'){
      if(consumeKey('ArrowLeft')){this.starterIdx=(this.starterIdx+2)%3;AudioSys.sfx('menu');}
      if(consumeKey('ArrowRight')){this.starterIdx=(this.starterIdx+1)%3;AudioSys.sfx('menu');}
      if(consumeConfirm()){this._phase='picked';this.pickStarter(this.starterIdx);}
      return;
    }
    if(this._phase==='picked')return;
  },
  startIntro:function(){
    G.mode='intro';this._phase='talk';this.introStep=0;
    AudioSys.playMusic('title');
    this.nextIntroTalk();
  },
  nextIntroTalk:function(){
    var self=this;
    if(this.introStep<this.introSteps.length){
      var line=this.introSteps[this.introStep];
      this.introStep++;
      G.dialog={lines:[line],i:0,cb:function(){
        if(self.introStep>=self.introSteps.length){
          self._phase='name';G.dialog=null;
          window.addEventListener('keydown',self._nameHandler=function(e){
            if(e.key==='Backspace')self.nameBuf=self.nameBuf.slice(0,-1);
            else if(e.key==='Enter'){
              window.removeEventListener('keydown',self._nameHandler);
              self._nameHandler=null;
              if(!self.nameBuf)self.nameBuf='小风';
              self.confirmName();
            }
            else if(e.key.length===1&&self.nameBuf.length<6)self.nameBuf+=e.key;
          });
        }else self.nextIntroTalk();
      }};
    }
  },
  confirmName:function(){
    var self=this;
    G.keyPresses.length=0; // 防止确认名的回车泄入选宠界面
    G.player=makePlayer();
    G.player.name=this.nameBuf;
    G.mapId='home_town';G.player.x=8;G.player.y=12;
    G.flags={};
    this._phase='starter';this.starterIdx=0;
  },
  pickStarter:function(idx){
    var starters=['叶苗鼠','焰尾狐','泡泡蛙'];
    var counter=[['焰尾狐','赤焰狐','烈焰灵狐'],['泡泡蛙','浪花蛙','涡流武蛙'],['叶苗鼠','叶铠鼠','丛林鼠王']];
    var pick=starters[idx],cv=counter[idx];
    G.player.rivalStarter2=cv[1];G.player.rivalStarter3=cv[2];G.player.rivalStarterFinal=cv[2];
    var mon=makeMon(SP_BY_NAME[pick].id,5);
    G.player.party.push(mon);
    dexRegister(mon.sp.id,'caught');
    G.flags.gotStarter=1;
    G.player.bag.ball=5;G.player.bag.potion=3;
    var self=this;
    AudioSys.sfx('confirm');
    G.dialog={lines:['你选择了'+pick+'！','小蕾：那我拿'+cv[0]+'！属性可是克制你的哦～','小蕾：走，出去练练！'],i:0,cb:function(){
      G.dialog={lines:['小蕾发起了对战！'],i:0,battleCb:function(){
        startTrainerBattle({name:'小蕾',cls:'宿敌',team:[[cv[0],5]],money:100,sprite:'rival',
          lines:['小蕾：哇，居然输了……你好厉害啊！','大木博士：哈哈，未来可期！去挑战道馆吧！','（获得萌兽球×5、伤药×3）'],id:'rival1@lab'},MAPS['lab'],false,function(){
            self.toOverworld();
          });
      }};
    }};
  },
  toOverworld:function(){
    G.mode='overworld';
    G.mapId='lab';G.player.x=6;G.player.y=7;
    Overworld.refreshMusic();
    saveGame();
  },
  drawIntro:function(ctx){
    // 研究所背景（居中）
    ctx.fillStyle='#241f1c';ctx.fillRect(0,0,G.W,G.H);
    var m=MAPS['lab'];
    var tw=16;
    var ox=Math.round((G.W-m.w*tw)/2),oy=Math.round((G.H-m.h*tw)/2);
    for(var y=0;y<m.h;y++)for(var x=0;x<m.w;x++){
      ctx.drawImage(tileSprite(m.grid[y][x],0,0.5),ox+x*tw,oy+y*tw);
    }
    ctx.drawImage(charSprite('prof','down',0),ox+6*tw,oy+3*tw);
    var self=this;
    if(this._phase==='name'||this._phase==='starter'||G.dialog){
      if(this._phase==='name'){
        var nx=(G.W-360)/2,ny=G.H*0.36;
        ctx.fillStyle='rgba(28,30,44,.95)';roundRect(ctx,nx,ny,360,80,10);ctx.fill();
        ctx.strokeStyle='rgba(255,255,255,.4)';ctx.stroke();
        drawTextShadow(ctx,'输入你的名字：',nx+20,ny+14,'#f8e858',13);
        var nm=this.nameBuf||'';
        drawTextShadow(ctx,nm+(Math.floor(G.time/300)%2?'_':''),nx+20,ny+38,'#f8f8f8',16);
        drawTextShadow(ctx,'（打字输入，回车确认）',nx+20,ny+62,'#8890a8',10);
      }
      if(this._phase==='starter'){
        var starters=['叶苗鼠','焰尾狐','泡泡蛙'];
        ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(0,0,G.W,G.H);
        drawTextShadow(ctx,'选择你的初始伙伴！',G.W/2,G.H*0.10,'#f8e858',16,'center');
        ctx.textAlign='left';
        var cardW=118,gap=12,x0=Math.round((G.W-(cardW*3+gap*2))/2);
        var sprS=Math.min(90,G.H*0.3);
        for(var i=0;i<3;i++){
          var x=x0+i*(cardW+gap),sel=i===this.starterIdx;
          var cy2=G.H*0.16;
          if(sel){
            ctx.fillStyle='rgba(248,208,72,.15)';
            roundRect(ctx,x-4,cy2,cardW,sprS+70,10);ctx.fill();
            ctx.strokeStyle='#f8d048';ctx.stroke();
          }
          ctx.drawImage(monSprite(SP_BY_NAME[starters[i]].id),x+(cardW-sprS)/2,cy2+6,sprS,sprS);
          drawTextShadow(ctx,starters[i],x+cardW/2,cy2+sprS+12,sel?'#f8e858':'#e8e8f0',14,'center');
          var ty=SP_BY_NAME[starters[i]].types[0];
          ctx.fillStyle=TYPE_COLORS[ty];roundRect(ctx,x+cardW/2-17,cy2+sprS+30,34,15,3);ctx.fill();
          drawTextShadow(ctx,ty,x+cardW/2-15,cy2+sprS+32,'#fff',11);
          ctx.textAlign='left';
        }
        drawTextShadow(ctx,'←→选择  Enter/A确认',G.W/2,cy2+sprS+56,'#a8b8d8',12,'center');
        ctx.textAlign='left';
      }
      if(G.dialog)drawDialogBox(ctx,G.dialog);
    }
  },
  starterScene:function(){
    // 走到研究所再次对话（不会发生：开局已给）——保险
    showDialog(['博士：你的冒险已经开始了！']);
  }
};
// ===== skins 自定义素材加载 =====
// 用法：在游戏目录建 skins/index.json：
// {
//   "title": "skins/title.png",          // 标题神兽插画（任意尺寸，会被缩放绘制）
//   "mons": { "焰尾狐": "skins/mons/fox.png", "m4": "skins/mons/fox.png" }
// }  键支持图鉴编号(m1~m156)或名字。图片为任意像素图，自动适配。
var Skins={
  init:function(){
    if(location.protocol==='file:')return; // file:// 下跳过
    fetch('skins/index.json',{cache:'no-store'}).then(function(r){
      if(!r.ok)throw 0;return r.json();
    }).then(function(cfg){
      var jobs=[];
      if(cfg.title){
        jobs.push(new Promise(function(res){
          var im=new Image();
          im.onload=function(){
            var c=document.createElement('canvas');c.width=288;c.height=288;
            var x=c.getContext('2d');x.imageSmoothingEnabled=false;
            var s=Math.min(288/im.width,288/im.height);
            var w=im.width*s,h=im.height*s;
            x.drawImage(im,(288-w)/2,(288-h)/2,w,h);
            SPR.monCache['_legend']=c;
            window.__silCache=null;
            res();
          };
          im.onerror=res;im.src=cfg.title;
        }));
      }
      Object.keys(cfg.mons||{}).forEach(function(key){
        jobs.push(new Promise(function(res){
          var sp=/^m\d+$/.test(key)?spById(key):SP_BY_NAME[key];
          if(!sp){res();return;}
          var im=new Image();
          im.onload=function(){
            var c=document.createElement('canvas');c.width=96;c.height=96;
            var x=c.getContext('2d');x.imageSmoothingEnabled=false;
            var s=Math.min(88/im.width,88/im.height);
            var w=im.width*s,h=im.height*s;
            x.drawImage(im,(96-w)/2,(96-h)/2,w,h);
            SPR.monCache[sp.id]=c;
            delete SPR.monCache['i'+sp.id];
            delete SPR.monCache[sp.id+'_b'];
            res();
          };
          im.onerror=res;im.src=cfg.mons[key];
        }));
      });
      Promise.all(jobs).then(function(){
        window.__skinsLoaded=true;
        if(window.console)console.log('[MonEra] skins loaded:',Object.keys(cfg.mons||{}).length+' mons'+(cfg.title?', title':''));
      });
    }).catch(function(){/* 无 skins 目录，跳过 */});
  }
};
function drawDialogBox(ctx,dg){
  var y=G.H-64;
  ctx.fillStyle='rgba(24,26,38,.94)';
  roundRect(ctx,4,y,G.W-8,60,8);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=2;ctx.stroke();
  var line=dg.lines[dg.i]||'';
  drawTextShadow(ctx,line,18,y+12,'#f8f8f8',14);
  if(Math.floor(G.time/300)%2===0){
    ctx.fillStyle='#f8d048';
    ctx.beginPath();ctx.moveTo(G.W-24,y+46);ctx.lineTo(G.W-12,y+46);ctx.lineTo(G.W-18,y+55);ctx.closePath();ctx.fill();
  }
}
// ---------- 启动 ----------
window.addEventListener('load',function(){
  Main.boot();
  G.mode='title';
  Main.titleIdx=0;
  AudioSys.playMusic&&0;
});
// 全局暴露（调试）
window.G=G;window.Main=Main;window.Menu=Menu;window.Battle=Battle;window.Overworld=Overworld;
window.startWildBattle=startWildBattle;window.makeMon=makeMon;window.saveGame=saveGame;window.loadGame=loadGame;
