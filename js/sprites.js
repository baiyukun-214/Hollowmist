// ===== 像素引擎 v2：高精度精灵 + 变体tile =====
'use strict';
var SPR={monCache:{},tileCache:{},charCache:{}};

// ---------- 颜色工具 ----------
function hexToRgb(h){var n=parseInt(h.slice(1),16);return[(n>>16)&255,(n>>8)&255,n&255];}
function rgbToHex(r,g,b){return '#'+((1<<24)+(clamp(Math.round(r),0,255)<<16)+(clamp(Math.round(g),0,255)<<8)+clamp(Math.round(b),0,255)).toString(16).slice(1);}
function shade(hex,amt){var c=hexToRgb(hex);return rgbToHex(c[0]+amt,c[1]+amt,c[2]+amt);}
function blendHex(a,b,r){var x=hexToRgb(a),y=hexToRgb(b);return rgbToHex(x[0]+(y[0]-x[0])*r,x[1]+(y[1]-x[1])*r,x[2]+(y[2]-x[2])*r);}

// ---------- 精灵引擎 v3：形状合成 + 超采样量化 + 光照 ----------
// 形状指令: e椭圆 r圆角矩形 t三角 l线段；c色槽 b/l/d/a/A/q/k；坐标为48格
var SHAPES={};
SHAPES.blob=[
 {t:'e',x:24,y:26,rx:16,ry:14,c:'b'},
 {t:'e',x:24,y:12,rx:4,ry:3,c:'b'},{t:'e',x:19,y:13,rx:2,ry:2,c:'b'},
 {t:'e',x:24,y:33,rx:10,ry:6,c:'l'}];
SHAPES.quad=[
 {t:'e',x:38,y:30,rx:8,ry:6,c:'b'},{t:'e',x:41,y:26,rx:5,ry:5,c:'l'},
 {t:'t',x1:12,y1:7,x2:8,y2:2,x3:17,y3:15,c:'b'},{t:'t',x1:36,y1:7,x2:40,y2:2,x3:31,y3:15,c:'b'},
 {t:'t',x1:12.5,y1:7,x2:10,y2:4,x3:15.5,y3:12,c:'a'},{t:'t',x1:35.5,y1:7,x2:38,y2:4,x3:32.5,y3:12,c:'a'},
 {t:'e',x:24,y:36,rx:11,ry:8,c:'b'},
 {t:'e',x:24,y:18,rx:14.5,ry:12.5,c:'b'},
 {t:'e',x:24,y:23,rx:6,ry:4,c:'l'},
 {t:'e',x:24,y:34,rx:6,ry:5,c:'l'},
 {t:'r',x:16,y:40,w:4,h:5,c:'b'},{t:'r',x:28,y:40,w:4,h:5,c:'b'},
 {t:'e',x:18,y:44,rx:2.5,ry:1.5,c:'d'},{t:'e',x:30,y:44,rx:2.5,ry:1.5,c:'d'}];
SHAPES.cat=[
 {t:'e',x:40,y:36,rx:4,ry:6,c:'b'},{t:'e',x:42,y:31,rx:3,ry:3,c:'l'},
 {t:'t',x1:14,y1:8,x2:10,y2:3,x3:19,y3:16,c:'b'},{t:'t',x1:34,y1:8,x2:38,y2:3,x3:29,y3:16,c:'b'},
 {t:'t',x1:14.5,y1:8,x2:12,y2:5,x3:17.5,y3:13,c:'a'},{t:'t',x1:33.5,y1:8,x2:36,y2:5,x3:30.5,y3:13,c:'a'},
 {t:'e',x:24,y:35,rx:10,ry:8,c:'b'},
 {t:'e',x:24,y:18,rx:13.5,ry:11.5,c:'b'},
 {t:'e',x:24,y:33,rx:5,ry:4,c:'l'},
 {t:'r',x:17,y:39,w:4,h:6,c:'b'},{t:'r',x:27,y:39,w:4,h:6,c:'b'},
 {t:'e',x:19,y:44,rx:2.5,ry:1.5,c:'d'},{t:'e',x:29,y:44,rx:2.5,ry:1.5,c:'d'}];
SHAPES.biped=[
 {t:'r',x:15,y:24,w:18,h:16,c:'b',rr:6},
 {t:'r',x:19,y:28,w:10,h:10,c:'l',rr:4},
 {t:'e',x:24,y:15,rx:11.5,ry:10.5,c:'b'},
 {t:'e',x:13,y:30,rx:3,ry:5,c:'b'},{t:'e',x:35,y:30,rx:3,ry:5,c:'b'},
 {t:'r',x:17,y:40,w:5,h:5,c:'b',rr:2},{t:'r',x:26,y:40,w:5,h:5,c:'b',rr:2}];
SHAPES.serpent=[
 {t:'e',x:24,y:41,rx:7,ry:5,c:'b'},
 {t:'e',x:20,y:35,rx:7,ry:5,c:'b'},{t:'e',x:20,y:35,rx:3,ry:3,c:'l'},
 {t:'e',x:27,y:28,rx:7,ry:5,c:'b'},{t:'e',x:27,y:28,rx:3,ry:3,c:'l'},
 {t:'e',x:20,y:21,rx:7,ry:5,c:'b'},{t:'e',x:20,y:21,rx:3,ry:3,c:'l'},
 {t:'e',x:24,y:10,rx:9,ry:7,c:'b'},
 {t:'e',x:24,y:14,rx:4,ry:2.5,c:'l'}];
SHAPES.bird=[
 {t:'e',x:12,y:27,rx:5,ry:9,c:'l'},{t:'e',x:36,y:27,rx:5,ry:9,c:'l'},
 {t:'t',x1:18,y1:40,x2:24,y2:46,x3:26,y3:40,c:'a'},
 {t:'e',x:24,y:26,rx:12,ry:13,c:'b'},
 {t:'t',x1:22,y1:9,x2:26,y2:3,x3:28,y3:11,c:'a'},
 {t:'t',x1:20,y1:21,x2:28,y2:21,x3:24,y3:27,c:'a'},
 {t:'e',x:24,y:31,rx:7,ry:6,c:'l'},
 {t:'r',x:20,y:39,w:2,h:4,c:'a'},{t:'r',x:26,y:39,w:2,h:4,c:'a'}];
SHAPES.fish=[
 {t:'t',x1:32,y1:19,x2:40,y2:13,x3:40,y3:29,c:'a'},
 {t:'t',x1:16,y1:14,x2:24,y2:9,x3:26,y3:16,c:'a'},
 {t:'e',x:21,y:24,rx:13,ry:9,c:'b'},
 {t:'e',x:21,y:28,rx:9,ry:4,c:'l'},
 {t:'e',x:22,y:18,rx:6,ry:3,c:'l'},
 {t:'e',x:20,y:28,rx:4,ry:3,c:'l'}];
SHAPES.insect=[
 {t:'l',x1:20,y1:9,x2:15,y2:2,w:1.5,c:'a'},{t:'l',x1:28,y1:9,x2:33,y2:2,w:1.5,c:'a'},
 {t:'e',x:13,y:19,rx:6,ry:9,c:'l'},{t:'e',x:35,y:19,rx:6,ry:9,c:'l'},
 {t:'e',x:24,y:32,rx:7,ry:9,c:'b'},
 {t:'e',x:24,y:20,rx:7,ry:6,c:'b'},
 {t:'e',x:24,y:11,rx:7,ry:6,c:'b'},
 {t:'e',x:24,y:27,rx:6.5,ry:1.5,c:'d'},{t:'e',x:24,y:34,rx:6.5,ry:1.5,c:'d'},
 {t:'l',x1:17,y1:20,x2:11,y2:26,w:1.5,c:'b'},{t:'l',x1:31,y1:20,x2:37,y2:26,w:1.5,c:'b'}];
SHAPES.ghost=[
 {t:'e',x:24,y:22,rx:13,ry:12,c:'b'},
 {t:'r',x:11,y:22,w:26,h:10,c:'b',rr:5},
 {t:'e',x:15,y:33,rx:4,ry:3,c:'b'},{t:'e',x:24,y:35,rx:4,ry:3,c:'b'},{t:'e',x:33,y:33,rx:4,ry:3,c:'b'},
 {t:'e',x:9,y:27,rx:3,ry:4,c:'b'},{t:'e',x:39,y:27,rx:3,ry:4,c:'b'},
 {t:'e',x:24,y:20,rx:7,ry:6,c:'l'}];
SHAPES.golem=[
 {t:'r',x:12,y:16,w:24,h:24,c:'b',rr:5},
 {t:'r',x:16,y:7,w:16,h:11,c:'b',rr:4},
 {t:'r',x:5,y:18,w:6,h:13,c:'b',rr:3},{t:'r',x:37,y:18,w:6,h:13,c:'b',rr:3},
 {t:'r',x:15,y:40,w:6,h:5,c:'b',rr:2},{t:'r',x:27,y:40,w:6,h:5,c:'b',rr:2},
 {t:'t',x1:24,y1:21,x2:29,y2:27,x3:24,y3:33,c:'a'},
 {t:'t',x1:24,y1:21,x2:19,y2:27,x3:24,y3:33,c:'a'},
 {t:'l',x1:15,y1:19,x2:20,y2:24,w:1,c:'d'},{t:'l',x1:33,y1:20,x2:29,y2:26,w:1,c:'d'}];
// 五官锚点 [左眼,右眼],眼尺寸,嘴,腮红对
var FACE={
 blob:{eyes:[[17,23],[31,23]],s:3,mouth:[24,30],blush:[[13,28],[35,28]]},
 quad:{eyes:[[18,16],[30,16]],s:3,mouth:[24,25],blush:[[12,22],[36,22]]},
 cat:{eyes:[[18,16],[30,16]],s:3,mouth:[24,23],blush:[[12,21],[36,21]]},
 biped:{eyes:[[19,13],[29,13]],s:3,mouth:[24,19],blush:[[14,17],[34,17]]},
 serpent:{eyes:[[19,9],[29,9]],s:3,mouth:[24,14],blush:null},
 bird:{eyes:[[18,19],[30,19]],s:3,mouth:null,blush:[[13,24],[35,24]]},
 fish:{eyes:[[13,21]],s:4,mouth:[9,26],blush:null},
 insect:{eyes:[[20,10],[28,10]],s:2,mouth:[24,15],blush:null},
 ghost:{eyes:[[17,20],[31,20]],s:4,mouth:[24,28],blush:null},
 golem:{eyes:[[19,11],[29,11]],s:2,mouth:[20,15],blush:null}
};
// 配件（48格网格绘制）
var ACC={
  horns:function(g){g.tl(11,3,15,8,7,8,'a');g.tl(37,3,33,8,41,8,'a');},
  bighorn:function(g){g.tl(21,1,24,7,18,7,'a');g.tl(27,1,24,7,30,7,'a');},
  wings:function(g){g.tl(6,16,1,22,8,28,'l');g.tl(42,16,47,22,40,28,'l');g.r(2,20,5,4,'l');g.r(41,20,5,4,'l');},
  bigwings:function(g){g.tl(4,10,0,18,9,26,'l');g.tl(10,12,4,22,13,30,'l');g.tl(44,10,48,18,39,26,'l');g.tl(38,12,44,22,35,30,'l');},
  leaf:function(g){g.r(23,3,3,3,'a');g.r(26,2,4,2,'l');g.r(22,6,1,3,'a');},
  bigleaf:function(g){g.r(21,0,4,4,'a');g.r(25,0,5,3,'l');g.tl(20,4,25,4,22,8,'a');},
  flower:function(g){g.r(23,2,2,2,'a');g.r(21,4,2,2,'a');g.r(25,4,2,2,'a');g.r(23,6,2,2,'a');g.p(23,4,'t');g.p(24,4,'t');},
  fin:function(g){g.tl(21,2,24,7,18,7,'a');g.tl(27,2,24,7,30,7,'a');},
  tailflame:function(g){g.r(40,26,5,5,'#f89838');g.r(41,24,3,3,'#f8d030');g.p(42,23,'#f8f8c0');g.r(40,31,4,3,'#f85828');},
  spark:function(g){g.r(9,20,3,3,'a');g.p(9,20,'t');g.r(36,20,3,3,'a');g.p(36,20,'t');},
  gem:function(g){g.r(23,9,3,3,'a');g.p(23,9,'t');},
  spikes:function(g){for(var i=0;i<4;i++)g.tl(8+i*9,6,11+i*9,11,14+i*9,6,'a');},
  crest:function(g){g.tl(17,4,20,0,23,4,'a');g.r(22,0,4,3,'a');g.tl(31,4,28,0,25,4,'a');},
  shell:function(g){g.e(24,28,15,9,'#c8a870');g.e(24,28,11,6,'#a88850');g.e(19,26,4,2,'#e8d8a8');g.e(29,30,4,2,'#e8d8a8');},
  pincers:function(g){g.r(3,22,6,6,'a');g.p(3,22,'l');g.r(39,22,6,6,'a');g.p(44,22,'l');},
  fangs:function(g){g.p(22,26,'t');g.p(26,26,'t');g.p(22,27,'t');g.p(26,27,'t');},
  halo:function(g){g.r(18,1,12,2,'#f8e878');g.r(16,2,2,2,'#f8e878');g.r(30,2,2,2,'#f8e878');},
  mustache:function(g){g.r(13,24,5,2,'l');g.r(30,24,5,2,'l');g.r(12,26,3,2,'l');g.r(33,26,3,2,'l');},
  icecrystal:function(g){g.r(21,0,5,3,'#c8ecf8');g.r(19,3,9,4,'#a8d8ee');g.r(21,7,5,2,'#c8ecf8');g.r(23,1,1,7,'#ffffff');},
  bolt:function(g){g.r(41,10,4,2,'#f8e858');g.r(40,12,3,3,'#f8e858');g.r(3,12,3,3,'#f8e858');g.r(4,15,3,2,'#f8a838');},
  mask:function(g){g.r(15,17,18,4,'d');g.r(16,17,4,2,'a');g.r(28,17,4,2,'a');},
  crown:function(g){g.r(17,2,2,4,'#f8d030');g.r(22,0,2,6,'#f8d030');g.r(27,0,2,6,'#f8d030');g.r(32,2,2,4,'#f8d030');g.r(17,5,17,2,'#e8b820');g.p(22,1,'#ffffff');},
  flametuft:function(g){g.r(21,1,2,3,'#f89838');g.r(23,0,2,2,'#f8d030');g.r(25,1,2,3,'#f85828');g.p(22,1,'#f8f8c0');},
  bubblecrown:function(g){g.e(21,3,2,2,'#b8e0f8');g.e(25,1,2.5,2.5,'#b8e0f8');g.e(28,3,2,2,'#b8e0f8');g.p(25,1,'#e8f8ff');},
  tailtip:function(g){g.r(40,24,4,4,'a');g.p(41,25,'t');},
  bubbles:function(g){g.e(6,12,3,3,'#b8e0f8');g.p(6,11,'#e8f8ff');g.e(41,14,3,3,'#b8e0f8');g.p(41,13,'#e8f8ff');},
  aura:function(g){for(var i=0;i<6;i++){g.p(3,12+i*4,'a');g.p(44,14+i*4,'a');}g.p(5,8,'a');g.p(42,10,'a');}
};
// 48格网格工具
function Grid48(){
  var g=[];
  for(var y=0;y<50;y++){g.push(new Array(51).join('.').split(''));}
  return {
    grid:g,
    p:function(x,y,c){x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<50&&y<50)this.grid[y][x]=c;},
    r:function(x,y,w,h,c){x=Math.round(x);y=Math.round(y);w=Math.round(w);h=Math.round(h);
      for(var j=0;j<h;j++)for(var i=0;i<w;i++)this.p(x+i,y+j,c);},
    tl:function(x1,y1,x2,y2,x3,y3,c){ // 三角形填充（重心符号法）
      var minx=Math.floor(Math.min(x1,x2,x3)),maxx=Math.ceil(Math.max(x1,x2,x3));
      var miny=Math.floor(Math.min(y1,y2,y3)),maxy=Math.ceil(Math.max(y1,y2,y3));
      for(var yy=miny;yy<=maxy;yy++)for(var xx=minx;xx<=maxx;xx++){
        var px=xx+.5,py=yy+.5;
        var s1=(x1-x3)*(py-y1)-(y1-y3)*(px-x1);
        var s2=(x2-x1)*(py-y2)-(y2-y1)*(px-x2);
        var s3=(x3-x2)*(py-y3)-(y3-y2)*(px-x3);
        var hasNeg=(s1<0)||(s2<0)||(s3<0),hasPos=(s1>0)||(s2>0)||(s3>0);
        if(!(hasNeg&&hasPos))this.p(xx,yy,c);
      }
    },
    e:function(x,y,rx,ry,c){ // 椭圆填充
      for(var yy=Math.ceil(y-ry);yy<=Math.floor(y+ry);yy++)
        for(var xx=Math.ceil(x-rx);xx<=Math.floor(x+rx);xx++){
          var dx=(xx+.5-x)/rx,dy=(yy+.5-y)/ry;
          if(dx*dx+dy*dy<=1.05)this.p(xx,yy,c);
        }
    },
    get:function(x,y){if(x<0||y<0||x>=50||y>=50)return '.';var c=this.grid[y][x];return (c===undefined||c==='')?'.':c;}
  };
}
// 形状绘制（超采样渲染→量化到色槽网格）
function renderShapeGrid(sp){
  var pal=sp.pal||(TYPE_PALETTES[sp.types[0]]||TYPE_PALETTES['一般']);
  var shapes=SHAPES[sp.arch]||SHAPES.blob;
  var stg=sp.stage===1?0.82:(sp.stage===2?1.0:1.14);
  var SS=4,GR=48;
  var ss=document.createElement('canvas');ss.width=GR*SS;ss.height=GR*SS;
  var sc=ss.getContext('2d');
  function C(slot){
    if(slot==='b')return pal[0];
    if(slot==='l')return shade(pal[2],8);
    if(slot==='d')return shade(pal[1],6);
    if(slot==='a')return pal[3];
    if(slot==='A')return shade(pal[3],-24);
    return pal[0];
  }
  function tx(v){return (v-24)*stg+24;}
  shapes.forEach(function(s){
    sc.fillStyle=C(s.c);
    if(s.t==='e'){sc.beginPath();sc.ellipse(tx(s.x)*SS,((s.y-24)*stg+24)*SS,Math.max(1,s.rx*stg)*SS,Math.max(1,s.ry*stg)*SS,0,0,Math.PI*2);sc.fill();}
    else if(s.t==='r'){
      var x=tx(s.x),y=(s.y-24)*stg+24,w=s.w*stg,h=s.h*stg,rr=(s.rr||1)*stg;
      sc.beginPath();
      var X=x*SS,Y=y*SS,W=w*SS,H=h*SS,R=rr*SS;
      sc.moveTo(X+R,Y);sc.arcTo(X+W,Y,X+W,Y+H,R);sc.arcTo(X+W,Y+H,X,Y+H,R);sc.arcTo(X,Y+H,X,Y,R);sc.arcTo(X,Y,X+W,Y,R);sc.closePath();sc.fill();
    }
    else if(s.t==='t'){
      sc.beginPath();sc.moveTo(tx(s.x1)*SS,((s.y1-24)*stg+24)*SS);sc.lineTo(tx(s.x2)*SS,((s.y2-24)*stg+24)*SS);sc.lineTo(tx(s.x3)*SS,((s.y3-24)*stg+24)*SS);sc.closePath();sc.fill();
    }
    else if(s.t==='l'){
      sc.strokeStyle=C(s.c);sc.lineWidth=(s.w||1.5)*stg*SS;sc.lineCap='round';
      sc.beginPath();sc.moveTo(tx(s.x1)*SS,((s.y1-24)*stg+24)*SS);sc.lineTo(tx(s.x2)*SS,((s.y2-24)*stg+24)*SS);sc.stroke();
    }
  });
  // 体积光照（左上高光/右下阴影）
  sc.globalCompositeOperation='source-atop';
  var hl=sc.createRadialGradient(17*SS,15*SS,2*SS,17*SS,15*SS,26*SS);
  hl.addColorStop(0,'rgba(255,255,255,.34)');hl.addColorStop(1,'rgba(255,255,255,0)');
  sc.fillStyle=hl;sc.fillRect(0,0,GR*SS,GR*SS);
  var sh=sc.createRadialGradient(31*SS,34*SS,2*SS,31*SS,34*SS,28*SS);
  sh.addColorStop(0,'rgba(10,10,30,.30)');sh.addColorStop(1,'rgba(10,10,30,0)');
  sc.fillStyle=sh;sc.fillRect(0,0,GR*SS,GR*SS);
  sc.globalCompositeOperation='source-over';
  // 降采样量化到色槽
  var small=document.createElement('canvas');small.width=GR;small.height=GR;
  var sm=small.getContext('2d');sm.imageSmoothingEnabled=true;
  sm.drawImage(ss,0,0,GR,GR);
  var ramp=[ // 候选色阶
    ['d',shade(pal[0],-34)],['b',pal[0]],['l',shade(pal[0],26)],['L',shade(pal[2],16)],
    ['A',shade(pal[3],-24)],['a',pal[3]],['Y',shade(pal[3],22)]];
  var img=sm.getImageData(0,0,GR,GR).data;
  var grid=Grid48();
  function findSlot(r,g2,b2){
    var best='b',bd=1e9;
    for(var i=0;i<ramp.length;i++){var c=hexToRgb(ramp[i][1]);
      var d=(c[0]-r)*(c[0]-r)+(c[1]-g2)*(c[1]-g2)+(c[2]-b2)*(c[2]-b2);
      if(d<bd){bd=d;best=ramp[i][0];}}
    return best;
  }
  for(var y=0;y<GR;y++)for(var x=0;x<GR;x++){
    var i=(y*GR+x)*4;
    if(!(img[i+3]>=60))continue;
    grid.p(x,y,findSlot(img[i],img[i+1],img[i+2]));
  }
  return grid;
}
// 五官绘制（像素级，清晰，含眼型变化）
function paintFace(grid,sp){
  var f=FACE[sp.arch]||FACE.blob;
  var stg=sp.stage===1?0.82:(sp.stage===2?1.0:1.14);
  var seed=sp.no,style=seed%4;
  function tx(v){return Math.round((v-24)*stg+24);}
  (f.eyes||[]).forEach(function(e,idx){
    var ex=tx(e[0]),ey=Math.round((e[1]-24)*stg+24);
    var s=f.s+(sp.stage===1?1:0)+(style===1?1:0);
    grid.r(ex-s,ey-s+1,s*2+2,s*2,'q');          // 眼白
    if(s>=3){
      grid.r(ex-s+1,ey-s+2,s*2,s*2-2,'I');      // 虹彩
      grid.r(ex-s+2,ey-s+3,s+1,s*2-4,'k');      // 瞳孔
    }else{
      grid.r(ex-s+1,ey-s+2,s+1,s*2-2,'k');
    }
    grid.p(ex-s+1,ey-s+2,'h');                  // 上高光
    grid.p(ex+s-1,ey+s-2,'h');                  // 下反光
    if(style===2){ // 睡眼：上眼睑
      grid.r(ex-s-1,ey-s,s*2+3,2,'b');
      grid.r(ex-s,ey-s-1,2,2,'b');
    }
    if(style===3){ // 锐利：斜眉
      grid.r(ex-s-1,ey-s-2,s+2,2,'A');
      grid.p(ex-s,ey-s-3,'A');
    }
  });
  if(f.mouth){
    var mx=tx(f.mouth[0]),my=Math.round((f.mouth[1]-24)*stg+24);
    grid.r(mx-2,my,5,2,'m');grid.p(mx,my+1,'t');
  }
  (f.blush||[]).forEach(function(bl){
    var bx=tx(bl[0]),by=Math.round((bl[1]-24)*stg+24);
    grid.r(bx-2,by,4,2,'c');
  });
}
// 生成精灵正面图（描边+体积明暗收尾）
function makeMonCanvas(sp){
  var c=document.createElement('canvas');c.width=96;c.height=96;
  var ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
  var pal=sp.pal||(TYPE_PALETTES[sp.types[0]]||TYPE_PALETTES['一般']);
  var grid=renderShapeGrid(sp);
  // 身体花纹（按编号变化，打破千人一面）
  var seed=sp.no,pm=seed%3;
  var xx2,yy2;
  if(pm===0){ // 斑点
    var n=5+(seed%4);
    for(var i2=0;i2<n;i2++){
      xx2=6+((seed*7+i2*13)%36);yy2=8+((seed*11+i2*17)%32);
      if(grid.get(xx2,yy2)==='b'){grid.p(xx2,yy2,'A');grid.p(xx2+1,yy2,'A');}
    }
  }else if(pm===1){ // 竖条纹
    for(yy2=6;yy2<44;yy2++)for(xx2=8+seed%3;xx2<42;xx2+=4){
      if(grid.get(xx2,yy2)==='b')grid.p(xx2,yy2,'A');
    }
  }
  (sp.acc||[]).forEach(function(a){if(ACC[a])ACC[a](grid);});
  paintFace(grid,sp);
  function colFor(ch,amt){
    switch(ch){
      case 'b':return shade(pal[0],amt);
      case 'l':return shade(pal[0],26+amt);
      case 'L':return shade(pal[2],16+amt);
      case 'd':return shade(pal[0],-34+amt);
      case 'a':return shade(pal[3],amt);
      case 'A':return shade(pal[3],-24+amt);
      case 'Y':return shade(pal[3],22+amt);
      case 'q':return shade('#f2f5f8',amt*.3);
      case 'I':return blendHex('#2c3244',shade(pal[3],-10),0.45);
      case 'k':return shade('#262b38',amt*.3);
      case 'h':return '#ffffff';
      case 'm':return shade(pal[4],20);
      case 'c':return shade('#f89890',amt*.4);
      case 't':return '#f8f8f8';
      default:return null;
    }
  }
  var px=2,outline=blendHex(pal[4],pal[0],0.32);
  for(var yy=0;yy<50;yy++)for(var xx=0;xx<50;xx++){
    var ch=grid.get(xx,yy);
    var empty=(ch==='.'||ch===' ');
    if(empty){
      var near=false;
      if(grid.get(xx-1,yy)!=='.'&&grid.get(xx-1,yy)!==' ')near=true;
      if(grid.get(xx+1,yy)!=='.'&&grid.get(xx+1,yy)!==' ')near=true;
      if(grid.get(xx,yy-1)!=='.'&&grid.get(xx,yy-1)!==' ')near=true;
      if(grid.get(xx,yy+1)!=='.'&&grid.get(xx,yy+1)!==' ')near=true;
      if(near){ctx.fillStyle=outline;ctx.fillRect(xx*px,yy*px,px,px);}
      continue;
    }
    var up=grid.get(xx,yy-1),dn=grid.get(xx,yy+1);
    var amt=0;
    if(up==='.'||up===' ')amt=10;
    if(dn==='.'||dn===' ')amt=-16;
    var col=ch.charAt(0)==='#'?shade(ch,amt):(colFor(ch,amt)||pal[0]);
    ctx.fillStyle=col;ctx.fillRect(xx*px,yy*px,px,px);
  }
  return c;
}
function monSprite(id,back){
  var key=id+(back?'_b':'');
  if(SPR.monCache[key])return SPR.monCache[key];
  var sp=spById(id);var c=makeMonCanvas(sp);
  if(back){var c2=document.createElement('canvas');c2.width=96;c2.height=96;
    var cx=c2.getContext('2d');cx.imageSmoothingEnabled=false;
    cx.translate(96,0);cx.scale(-1,1);cx.drawImage(c,0,0);
    cx.globalCompositeOperation='source-atop';cx.fillStyle='rgba(20,20,40,.14)';cx.fillRect(0,0,96,96);
    c=c2;}
  SPR.monCache[key]=c;return c;
}
function monIcon(id){
  if(SPR.monCache['i'+id])return SPR.monCache['i'+id];
  var c=document.createElement('canvas');c.width=28;c.height=28;
  var cx=c.getContext('2d');cx.imageSmoothingEnabled=false;
  cx.drawImage(monSprite(id),4,4,88,88,0,0,28,28);
  SPR.monCache['i'+id]=c;return c;
}

// ---------- 标题专用神兽插画 v3：实心羽形焰凰 ----------
function makeLegendaryArt(){
  var c=document.createElement('canvas');c.width=288;c.height=288;
  var x=c.getContext('2d');
  var P=3;
  function px(v){return v*P;}
  // 两端尖的实心叶形（羽毛基元）
  function leaf(bx,by,tx,ty,w,fill){
    var dx=tx-bx,dy=ty-by;
    var L=Math.sqrt(dx*dx+dy*dy)||1;
    var nx=-dy/L,ny=dx/L;
    x.fillStyle=fill;
    x.beginPath();
    x.moveTo(px(bx),px(by));
    x.quadraticCurveTo(px(bx+dx*.32+nx*w),px(by+dy*.32+ny*w),px(tx),px(ty));
    x.quadraticCurveTo(px(bx+dx*.32-nx*w),px(by+dy*.32-ny*w),px(bx),px(by));
    x.closePath();x.fill();
  }
  function feather(bx,by,angDeg,len,w){ // 三层渐变羽毛
    var a=angDeg*Math.PI/180;
    var tx=bx+Math.cos(a)*len,ty=by-Math.sin(a)*len;
    leaf(bx,by,tx,ty,w,'#b83c12');                       // 深底
    leaf(bx,by,bx+Math.cos(a)*len*.72,by-Math.sin(a)*len*.72,w*.72,'#f06828'); // 中段
    leaf(bx+Math.cos(a)*len*.4,by-Math.sin(a)*len*.4,tx,ty,w*.5,'#f8a040');    // 外段
    leaf(bx+Math.cos(a)*len*.78,by-Math.sin(a)*len*.78,tx,ty,w*.26,'#f8d060'); // 金尖
  }
  // ===== 背景火光 =====
  var g=x.createRadialGradient(px(48),px(44),px(6),px(48),px(44),px(50));
  g.addColorStop(0,'rgba(255,190,90,.42)');g.addColorStop(.6,'rgba(255,140,60,.18)');g.addColorStop(1,'rgba(255,120,50,0)');
  x.fillStyle=g;x.fillRect(0,0,288,288);
  // ===== 尾羽：三条整幅火带向左下扫（S形弯曲） =====
  var plumes=[
    {a:198,L:42,w:5.2,c:'#f8b838',core:'#fce8a0'},
    {a:214,L:48,w:6,c:'#f88030',core:'#f8c860'},
    {a:230,L:44,w:5,c:'#e05018',core:'#f88038'}
  ];
  plumes.forEach(function(pl){
    var a=pl.a*Math.PI/180;
    var tx=48+Math.cos(a)*pl.L,ty=56-Math.sin(a)*pl.L+10; // 略下垂
    // 主体（带弯：控制点外推）
    var mx=(48+tx)/2-6,my=(56+ty)/2;
    x.fillStyle=pl.c;
    x.beginPath();
    x.moveTo(px(48),px(56));
    x.quadraticCurveTo(px(mx-4),px(my-pl.w),px(tx),px(ty));
    x.quadraticCurveTo(px(mx+4),px(my+pl.w),px(48),px(56));
    x.closePath();x.fill();
    // 内芯亮条
    x.fillStyle=pl.core;
    x.beginPath();
    x.moveTo(px(48),px(56));
    x.quadraticCurveTo(px(mx-2),px(my-pl.w*.4),px(48+Math.cos(a)*pl.L*.8),px(56-Math.sin(a)*pl.L*.8+8));
    x.quadraticCurveTo(px(mx+2),px(my+pl.w*.4),px(48),px(56));
    x.closePath();x.fill();
    // 焰尖分叉
    for(var ft=0;ft<3;ft++){
      var fa=a+(ft-1)*.22;
      leaf(tx,ty,tx+Math.cos(fa)*7,ty-Math.sin(fa)*7+2,1.6,pl.c);
    }
  });
  // ===== 双翼：高举展开（翼膜+羽列），左侧角度修复 =====
  function wing(dir){
    var sx=48+dir*6,sy=40;
    var angs=[18,34,50,64,77,88];
    var lens=[28,34,38,35,30,24];
    // 1) 整片翼膜（扇形实体，消除羽毛间隙）
    x.fillStyle='#b83c12';
    x.beginPath();
    x.moveTo(px(sx),px(sy));
    angs.forEach(function(ag,i){
      var a=(dir===1?ag:180-ag)*Math.PI/180;
      x.lineTo(px(sx+Math.cos(a)*lens[i]*.82),px(sy-Math.sin(a)*lens[i]*.82));
    });
    x.closePath();x.fill();
    // 2) 六根实心长羽（角度取 180-ag 使左翼朝左上）
    angs.forEach(function(ag,i){
      feather(sx,sy,dir===1?ag:180-ag,lens[i],7.2-i*.5);
    });
    // 3) 翼根覆羽
    x.fillStyle='#e86028';
    x.beginPath();x.ellipse(px(sx),px(sy),px(8),px(6),0,0,Math.PI*2);x.fill();
    x.fillStyle='#f89048';
    x.beginPath();x.ellipse(px(sx+dir*2),px(sy-1),px(5),px(3.6),0,0,Math.PI*2);x.fill();
  }
  wing(-1);wing(1);
  // ===== 躯干：流线（深色为主，无企鹅肚） =====
  x.fillStyle='#e86828';
  x.beginPath();x.ellipse(px(48),px(46),px(7),px(11.5),0,0,Math.PI*2);x.fill();
  x.fillStyle='#f07830';
  x.beginPath();x.ellipse(px(48),px(43),px(5.4),px(7.5),0,0,Math.PI*2);x.fill();
  // 胸口焰纹（代替浅肚）
  x.strokeStyle='rgba(255,200,120,.55)';x.lineWidth=P;
  x.beginPath();x.moveTo(px(45),px(41));x.quadraticCurveTo(px(48),px(44),px(51),px(41));x.stroke();
  x.beginPath();x.moveTo(px(45.6),px(45));x.quadraticCurveTo(px(48),px(48),px(50.4),px(45));x.stroke();
  // ===== 头颈 =====
  x.fillStyle='#e86828';
  x.beginPath();x.ellipse(px(48),px(30),px(5.6),px(6.4),0,0,Math.PI*2);x.fill();
  x.fillStyle='#f08038';
  x.beginPath();x.ellipse(px(48),px(23),px(7),px(5.8),0,0,Math.PI*2);x.fill();
  // 火冠：三簇后掠
  function T2(x1,y1,x2,y2,x3,y3,fill){x.fillStyle=fill;x.beginPath();x.moveTo(px(x1),px(y1));x.lineTo(px(x2),px(y2));x.lineTo(px(x3),px(y3));x.closePath();x.fill();}
  T2(45,20,40,10,48,19,'#f08038');
  T2(47.5,19,47,6,52.5,18,'#f8a848');
  T2(51.5,19,57,10,53.5,20,'#f07030');
  T2(47.4,18.6,46.6,11.5,49.8,18.2,'#fcd080');
  T2(50.4,18.4,52.6,12.5,51.4,18.8,'#fcd080');
  // 喙（钩状）
  T2(44.6,24.4,53.4,24.4,49,30.5,'#f8c838');
  T2(47.6,25,51.8,25,49,28.2,'#e8a028');
  // 锐利眼
  x.fillStyle='#f8f4ec';
  x.beginPath();x.ellipse(px(44.6),px(22.6),px(2.3),px(1.25),-.32,0,Math.PI*2);x.fill();
  x.beginPath();x.ellipse(px(51.4),px(22.6),px(2.3),px(1.25),.32,0,Math.PI*2);x.fill();
  x.fillStyle='#b03020';
  x.beginPath();x.ellipse(px(45.1),px(22.9),px(1.35),px(1.15),0,0,Math.PI*2);x.fill();
  x.beginPath();x.ellipse(px(50.9),px(22.9),px(1.35),px(1.15),0,0,Math.PI*2);x.fill();
  x.fillStyle='#1c1826';
  x.beginPath();x.ellipse(px(44.9),px(23.1),px(.55),px(.8),0,0,Math.PI*2);x.fill();
  x.beginPath();x.ellipse(px(51.1),px(23.1),px(.55),px(.8),0,0,Math.PI*2);x.fill();
  x.fillStyle='#fff';x.fillRect(px(44.1),px(21.9),px(.7),px(.6));x.fillRect(px(50.7),px(21.9),px(.7),px(.6));
  // 眉焰
  x.strokeStyle='#f8b838';x.lineWidth=P*1.5;x.lineCap='round';
  x.beginPath();x.moveTo(px(42.2),px(19.8));x.lineTo(px(47),px(18.8));x.stroke();
  x.beginPath();x.moveTo(px(53.8),px(19.8));x.lineTo(px(49),px(18.8));x.stroke();
  // ===== 爪 =====
  x.strokeStyle='#e8a828';x.lineWidth=P;x.lineCap='round';
  [45,51].forEach(function(fx){
    x.beginPath();x.moveTo(px(fx),px(57));x.lineTo(px(fx),px(61));x.stroke();
    for(var toe=0;toe<3;toe++){x.beginPath();x.moveTo(px(fx),px(61));x.lineTo(px(fx-2+toe*2),px(63.5));x.stroke();}
  });
  // ===== 体积光照 =====
  x.globalCompositeOperation='source-atop';
  var hl=x.createRadialGradient(px(42),px(26),px(3),px(42),px(26),px(44));
  hl.addColorStop(0,'rgba(255,240,200,.28)');hl.addColorStop(1,'rgba(255,240,200,0)');
  x.fillStyle=hl;x.fillRect(0,0,288,288);
  x.globalCompositeOperation='source-over';
  return c;
}
function legendaryArt(){
  if(!SPR.monCache['_legend'])SPR.monCache['_legend']=makeLegendaryArt();
  return SPR.monCache['_legend'];
}

// ---------- 地图tile v2（16×16，frame动画，v变体） ----------
function hashV(a,b,c){var n=(a*73856093)^(b*19349663)^(c*83492791);n=(n^(n>>13))*1274126177;return ((n^(n>>16))>>>0)%1000/1000;}
var TILE_DEFS={
 'G':{solid:0,draw:function(c,f,v){
   c.fillStyle=v>.66?'#74b846':'#7ec850';c.fillRect(0,0,16,16);
   c.fillStyle='#8ed860';c.fillRect(2+((v*7)|0),1,2,2);c.fillRect(11,9-((v*4)|0),2,2);
   c.fillStyle='#64a83c';
   c.fillRect(4,12,1,3);c.fillRect(5,13,1,1);c.fillRect(12,4,1,3);
   if(v>.5){c.fillRect(8,7,1,3);c.fillRect(13,12,1,3);}
 }},
 'g':{solid:0,enc:1,draw:function(c,f,v){
   c.fillStyle='#58a038';c.fillRect(0,0,16,16);
   c.fillStyle='#4c9030';c.fillRect(0,13,16,3);
   var o=f?1:0;
   c.fillStyle='#3e8028';
   for(var i=0;i<4;i++){var x=1+i*4+((v*2)|0);var h=6+((v*3)|0)-(i%2)+o;
     c.fillRect(x,16-h,2,h);c.fillRect(x-1,16-h+2,4,2);}
   c.fillStyle='#6cb840';c.fillRect(2+((v*5)|0),3-o,2,4);c.fillRect(10,5+o,2,4);
 }},
 'T':{solid:1,draw:function(c,f,v){
   c.fillStyle='#7ec850';c.fillRect(0,0,16,16);
   c.fillStyle='rgba(20,50,10,.25)';c.fillRect(2,14,12,2);
   c.fillStyle='#6a4830';c.fillRect(6,10,4,5);
   c.fillStyle='#8a6240';c.fillRect(7,10,1,5);
   c.fillStyle='#1e6024';c.fillRect(1,1,14,10);
   c.fillStyle='#28742c';c.fillRect(2,1,12,7);
   c.fillStyle='#3a9440';c.fillRect(2,1,6,3);if(v>.5)c.fillRect(9,3,4,3);
   c.fillStyle='#18561e';c.fillRect(1,8,14,3);
   if(v>.4){c.fillStyle='#124a18';c.fillRect(4,8,2,2);c.fillRect(11,7,2,2);}
 }},
 'W':{solid:1,draw:function(c,f,v){
   c.fillStyle='#4880d8';c.fillRect(0,0,16,16);
   c.fillStyle='#3c70c4';c.fillRect(0,14,16,2);
   var o=f?2:0;
   c.fillStyle='#68a0e8';
   c.fillRect(1,3+o,6,2);c.fillRect(9,9-o,6,2);c.fillRect(3,13+o,4,1);
   c.fillStyle='#9cc8f4';c.fillRect(2,3+o,2,1);c.fillRect(10,9-o,2,1);
   if(v>.7){c.fillStyle='#e8f6ff';c.fillRect(12,4+o,2,1);}
 }},
 'P':{solid:0,draw:function(c,f,v){
   c.fillStyle='#e0c890';c.fillRect(0,0,16,16);
   c.fillStyle='#d4b878';c.fillRect(2,3+((v*3)|0),3,2);c.fillRect(10,8,3,2);c.fillRect(5,12,2,2);
   c.fillStyle='#eccfa0';c.fillRect(12,2,2,2);c.fillRect(4,7,2,2);
 }},
 'F':{solid:0,draw:function(c,f,v){
   TILE_DEFS.G.draw(c,f,v);
   var col=f?'#e85868':'#f8d048',col2=f?'#f8d048':'#e85868';
   c.fillStyle=col;c.fillRect(4,5,3,3);c.fillRect(10,9,3,3);
   c.fillStyle='#fff';c.fillRect(5,6,1,1);c.fillRect(11,10,1,1);
   c.fillStyle=col2;c.fillRect(5,6,1,1);c.fillRect(11,10,1,1);
 }},
 'S':{solid:1,talk:1,draw:function(c,f,v){
   TILE_DEFS.G.draw(c,f,v);
   c.fillStyle='rgba(20,50,10,.25)';c.fillRect(3,14,10,2);
   c.fillStyle='#6a4830';c.fillRect(7,9,2,6);
   c.fillStyle='#8a6240';c.fillRect(2,3,12,7);
   c.fillStyle='#a87c50';c.fillRect(3,4,10,5);
   c.fillStyle='#6a4830';c.fillRect(4,5,8,1);c.fillRect(4,7,6,1);
 }},
 'f':{solid:1,draw:function(c,f,v){
   TILE_DEFS.G.draw(c,f,v);
   c.fillStyle='#a8845c';c.fillRect(1,6,14,2);
   c.fillStyle='#8a6a48';c.fillRect(1,7,14,1);
   c.fillStyle='#b8946a';c.fillRect(2,4,2,8);c.fillRect(12,4,2,8);
   c.fillStyle='#6a5038';c.fillRect(2,11,2,1);c.fillRect(12,11,2,1);
 }},
 'L':{solid:0,ledge:1,draw:function(c,f,v){
   TILE_DEFS.G.draw(c,f,v);
   c.fillStyle='#b09468';c.fillRect(0,9,16,3);
   c.fillStyle='#d4b884';c.fillRect(0,9,16,1);
   c.fillStyle='#8a7048';c.fillRect(0,12,16,4);
   c.fillStyle='#7a6240';c.fillRect(2+((v*4)|0),13,3,2);c.fillRect(10,14,3,1);
 }},
 's':{solid:0,draw:function(c,f,v){
   c.fillStyle='#e8d8a8';c.fillRect(0,0,16,16);
   c.fillStyle='#dcc890';c.fillRect(3,4,2,2);c.fillRect(11,9,2,2);c.fillRect(6,13,2,1);
   c.fillStyle='#f4e8c0';c.fillRect(8,3,2,1);c.fillRect(4,10,2,1);
 }},
 'M':{solid:1,draw:function(c,f,v){
   c.fillStyle='#8a8a96';c.fillRect(0,0,16,16);
   c.fillStyle='#76768a';c.fillRect(0,0,16,2);c.fillRect(0,7,16,2);c.fillRect(0,14,16,2);
   c.fillStyle='#a0a0ae';c.fillRect(2,3,4,3);c.fillRect(10,10,4,3);
   c.fillStyle='#68687a';c.fillRect(7,4,2,2);if(v>.5)c.fillRect(12,2,2,2);
   c.fillStyle='#b4b4c0';c.fillRect(4,9,2,1);
 }},
 '#':{solid:1,draw:function(c,f,v){
   c.fillStyle='#4a4038';c.fillRect(0,0,16,16);
   c.fillStyle='#3c332c';c.fillRect(0,7,16,2);c.fillRect(7,0,2,7);c.fillRect(12,9,2,7);
   c.fillStyle='#584c42';c.fillRect(1,1,5,5);c.fillRect(9,10,5,5);
   if(v>.5){c.fillStyle='#332b24';c.fillRect(3,3,2,1);}
 }},
 '.':{solid:0,draw:function(c,f,v){
   c.fillStyle='#5c544a';c.fillRect(0,0,16,16);
   c.fillStyle='#524a40';c.fillRect(2,3,3,2);c.fillRect(10,9,2,2);c.fillRect(5,12,2,2);
   c.fillStyle='#685f52';c.fillRect(8,5,2,2);
   if(v>.75){c.fillStyle='#4a4238';c.fillRect(12,3,2,2);}
 }},
 'E':{solid:0,draw:function(c,f,v){
   c.fillStyle='#4a4038';c.fillRect(0,0,16,16);
   c.fillStyle='#3c332c';c.fillRect(0,0,16,2);c.fillRect(0,7,16,2);
   c.fillStyle='#0e0c0a';c.fillRect(3,2,10,14);
   c.fillStyle='#241f1b';c.fillRect(4,3,8,12);
   c.fillStyle='#584c42';c.fillRect(2,3,1,12);c.fillRect(13,3,1,12);
 }},
 'N':{solid:0,draw:function(c,f,v){
   c.fillStyle='#e8f0f4';c.fillRect(0,0,16,16);
   c.fillStyle='#d8e4ec';c.fillRect(2,3,3,2);c.fillRect(10,8,3,2);c.fillRect(5,12,3,2);
   if(v>.5){c.fillStyle='#f8ffff';c.fillRect(12,4,1,1);c.fillRect(4,10,1,1);}
   c.fillStyle='#c8d8e4';c.fillRect(7,6,2,1);
 }},
 'Y':{solid:1,draw:function(c,f,v){
   c.fillStyle='#e8f0f4';c.fillRect(0,0,16,16);
   c.fillStyle='rgba(120,140,170,.3)';c.fillRect(2,14,12,2);
   c.fillStyle='#6a4830';c.fillRect(7,11,3,4);
   c.fillStyle='#2c5c44';c.fillRect(2,2,12,10);
   c.fillStyle='#387050';c.fillRect(3,2,10,6);
   c.fillStyle='#e8f4f8';c.fillRect(3,1,10,3);if(v>.4)c.fillRect(9,4,4,3);
   c.fillStyle='#1e4a36';c.fillRect(2,9,12,3);
 }},
 'B':{solid:1,draw:function(c,f,v){wallBase2(c);}},
 'O':{solid:1,draw:function(c,f,v){
   wallBase2(c);
   c.fillStyle='#4a4038';c.fillRect(2,3,12,10);
   c.fillStyle='#78c8e8';c.fillRect(3,4,10,8);
   c.fillStyle='#a8e4f8';c.fillRect(4,5,3,3);
   c.fillStyle='#5aa8d0';c.fillRect(8,8,4,3);
   c.fillStyle='#4a4038';c.fillRect(7,4,1,8);c.fillRect(3,7,10,1);
 }},
 'R':{solid:1,roof:1,draw:function(c,f,v){roofTile(c,'#c05848');}},
 'D':{solid:0,door:1,draw:function(c,f,v){
   wallBase2(c);
   c.fillStyle='#4a3826';c.fillRect(2,1,12,15);
   c.fillStyle='#6a4c32';c.fillRect(3,2,10,14);
   c.fillStyle='#7c5c3e';c.fillRect(4,3,8,5);
   c.fillStyle='#f8d048';c.fillRect(11,9,1,2);
   c.fillStyle='#54402c';c.fillRect(3,9,10,1);
 }},
 'C':{solid:1,roof:1,draw:function(c,f,v){roofTile(c,'#e05858');c.fillStyle='#fff';c.fillRect(6,5,4,5);c.fillRect(5,6,6,3);}},
 'U':{solid:1,roof:1,draw:function(c,f,v){roofTile(c,'#4878c0');}},
 'V':{solid:1,roof:1,draw:function(c,f,v){roofTile(c,'#a888c8');}},
 'w':{solid:1,draw:function(c,f,v){
   c.fillStyle='#d8ccbc';c.fillRect(0,0,16,16);
   c.fillStyle='#c4b8a6';c.fillRect(0,12,16,4);
   c.fillStyle='#e8e0d2';c.fillRect(0,0,16,3);
   c.fillStyle='#b8ac9a';c.fillRect(0,3,16,1);
 }},
 '_':{solid:0,draw:function(c,f,v){
   c.fillStyle='#c8a068';c.fillRect(0,0,16,16);
   c.fillStyle='#b89058';c.fillRect(0,0,16,1);c.fillRect(0,8,16,1);
   c.fillRect(5,0,1,8);c.fillRect(11,8,1,8);
   if(v>.5){c.fillStyle='#d4ac74';c.fillRect(2,3,3,1);}
 }},
 'x':{solid:1,talk:1,draw:function(c,f,v){
   c.fillStyle='#c8a068';c.fillRect(0,0,16,16);
   c.fillStyle='#7c5c3e';c.fillRect(0,3,16,11);
   c.fillStyle='#96744e';c.fillRect(0,3,16,2);
   c.fillStyle='#644c34';c.fillRect(0,12,16,2);
 }},
 'm':{solid:0,mat:1,draw:function(c,f,v){
   c.fillStyle='#c8a068';c.fillRect(0,0,16,16);
   c.fillStyle='#a84038';c.fillRect(1,1,14,14);
   c.fillStyle='#c85848';c.fillRect(2,2,12,12);
   c.fillStyle='#e8d8b8';c.fillRect(4,4,8,8);
   c.fillStyle='#c85848';c.fillRect(6,6,4,4);
 }},
 'p':{solid:1,talk:1,draw:function(c,f,v){
   c.fillStyle='#c8a068';c.fillRect(0,0,16,16);
   c.fillStyle='#34343e';c.fillRect(1,1,14,12);
   c.fillStyle='#20202a';c.fillRect(1,11,14,2);
   c.fillStyle='#58c8e8';c.fillRect(2,2,12,8);
   c.fillStyle='#a0e4f8';c.fillRect(3,3,5,5);
   c.fillStyle='#e8f8ff';c.fillRect(2,2,2,1);
 }},
 'k':{solid:1,draw:function(c,f,v){
   c.fillStyle='#c8a068';c.fillRect(0,0,16,16);
   c.fillStyle='#5c4430';c.fillRect(1,1,14,14);
   c.fillStyle='#785c42';c.fillRect(2,2,12,5);c.fillRect(2,9,12,5);
   c.fillStyle='#8c6c50';c.fillRect(3,3,4,2);c.fillRect(3,10,4,2);
   c.fillStyle='#483828';c.fillRect(2,7,12,1);
 }},
 'b':{solid:0,draw:function(c,f,v){
   c.fillStyle='#4880d8';c.fillRect(0,0,16,16);
   c.fillStyle='#b08a58';c.fillRect(0,2,16,12);
   c.fillStyle='#c8a068';c.fillRect(0,2,16,2);
   c.fillStyle='#8a6a40';c.fillRect(0,7,16,2);c.fillRect(7,2,2,12);
 }},
 'o':{solid:1,draw:function(c,f,v){
   TILE_DEFS.G.draw(c,f,v);
   c.fillStyle='rgba(20,50,10,.25)';c.fillRect(3,13,10,2);
   c.fillStyle='#8a8a96';c.fillRect(3,4,10,10);
   c.fillStyle='#a4a4b0';c.fillRect(4,5,4,3);
   c.fillStyle='#767686';c.fillRect(3,11,10,3);
   if(v>.5){c.fillStyle='#68687a';c.fillRect(9,7,2,2);}
 }},
 'Z':{solid:1,draw:function(c,f,v){
   TILE_DEFS.G.draw(c,f,v);
   c.fillStyle='rgba(20,50,10,.25)';c.fillRect(3,14,10,2);
   c.fillStyle='#9a9284';c.fillRect(3,3,10,12);
   c.fillStyle='#b8b0a0';c.fillRect(4,2,8,2);
   c.fillStyle='#80786a';c.fillRect(5,6,6,2);
   c.fillStyle='#f8d048';c.fillRect(7,8,2,2);c.fillStyle='#fce8a0';c.fillRect(7,8,1,1);
   c.fillStyle='#6a6258';c.fillRect(3,13,10,2);
 }},
 'Q':{solid:0,grav:1,draw:function(c,f,v){
   c.fillStyle='#b09890';c.fillRect(0,0,16,16);
   c.fillStyle='#a08878';c.fillRect(2,3,3,2);c.fillRect(10,8,2,2);
   c.fillStyle='#c0a8a0';c.fillRect(6,11,3,2);
 }}
};
function roofTile(c,base){
  c.fillStyle=base;c.fillRect(0,0,16,16);
  c.fillStyle=shade(base,-28);c.fillRect(0,5,16,2);c.fillRect(0,12,16,2);
  c.fillStyle=shade(base,26);c.fillRect(0,0,16,2);
  c.fillStyle=shade(base,-46);c.fillRect(0,14,16,2);
  c.fillStyle=shade(base,40);c.fillRect(2,2,4,1);c.fillRect(9,8,4,1);
}
function wallBase2(c){
  c.fillStyle='#ece2ce';c.fillRect(0,0,16,16);
  c.fillStyle='#d8ccb4';c.fillRect(0,4,16,1);c.fillRect(0,11,16,1);
  c.fillStyle='#f8f0dc';c.fillRect(0,0,16,1);
  c.fillStyle='#c8bca4';c.fillRect(8,0,1,4);c.fillRect(4,5,1,6);c.fillRect(12,12,1,4);
}
function tileSprite(ch,frame,vari){
  var v=vari===undefined?0.5:vari;
  var key=ch+'_'+(frame||0)+'_'+(v*10|0);
  if(SPR.tileCache[key])return SPR.tileCache[key];
  var def=TILE_DEFS[ch];var c=document.createElement('canvas');c.width=16;c.height=16;
  var cx=c.getContext('2d');
  if(def)def.draw(cx,frame||0,v);else{cx.fillStyle='#f0f';cx.fillRect(0,0,16,16);}
  SPR.tileCache[key]=c;return c;
}
function isSolid(ch){var d=TILE_DEFS[ch];return d?!!d.solid:true;}
function isGrass(ch){var d=TILE_DEFS[ch];return d?!!d.enc:false;}

// ---------- 人物 v2（24×24，四方向两帧，带描边） ----------
// ---------- 人物 v3：程序化绘制（24×24，零破相） ----------
var CHAR_PALETTES={
 hero:{h:'#4a3828',H:'#6a5440',s:'#f0c8a0',c:'#d04838',C:'#a03020',p:'#384878',o:'#241d18'},
 rival:{h:'#c8a050',H:'#e0c070',s:'#f0c8a0',c:'#4878c0',C:'#305898',p:'#b8b8c4',o:'#2c2418'},
 nurse:{h:'#e888a8',H:'#f4b0c8',s:'#f0c8a0',c:'#f8f8f8',C:'#d0d0da',p:'#f8f8f8',o:'#3c2830'},
 prof:{h:'#b8b8b8',H:'#d8d8d8',s:'#f0c8a0',c:'#f8f8f8',C:'#d0d0da',p:'#585868',o:'#282828'},
 man:{h:'#3a3028',H:'#5a4a38',s:'#f0c8a0',c:'#48a058',C:'#337840',p:'#705840',o:'#241d18'},
 woman:{h:'#7a4828',H:'#9a6840',s:'#f0c8a0',c:'#e87898',C:'#c05878',p:'#f0e8d8',o:'#2c1c14'},
 boy:{h:'#3a3028',H:'#5a4a38',s:'#f0c8a0',c:'#f8c848',C:'#d0a030',p:'#3858a8',o:'#241d18'},
 girl:{h:'#583818',H:'#785838',s:'#f0c8a0',c:'#f090b0',C:'#c87090',p:'#5878c8',o:'#241812'},
 oldman:{h:'#d8d8d8',H:'#f0f0f0',s:'#e0b890',c:'#786858',C:'#5a4c40',p:'#484848',o:'#282828'},
 oldwoman:{h:'#d8d8d8',H:'#f0f0f0',s:'#e0b890',c:'#8878a8',C:'#6a5a88',p:'#585858',o:'#282828'},
 grunt:{h:'#282830',H:'#40404c',s:'#d8b088',c:'#404050',C:'#30303e',p:'#282830',o:'#141418'},
 boss:{h:'#181820',H:'#30303c',s:'#d8b088',c:'#582838',C:'#3e1c28',p:'#282830',o:'#141418'},
 champ:{h:'#785838',H:'#987850',s:'#f0c8a0',c:'#5828c0',C:'#3e1c90',p:'#282838',o:'#1c1818'},
 fisher:{h:'#485838',H:'#647850',s:'#e0b890',c:'#3880a8',C:'#286088',p:'#c89838',o:'#1c2014'},
 rocker:{h:'#882828',H:'#a84444',s:'#e0b890',c:'#282828',C:'#1a1a1e',p:'#582838',o:'#141414'},
 guard:{h:'#3a3028',H:'#5a4a38',s:'#e0b890',c:'#5878a8',C:'#405c88',p:'#283038',o:'#1c2024'},
 hiker:{h:'#584830',H:'#786448',s:'#e0b890',c:'#c87838',C:'#a05c26',p:'#586848',o:'#241c10'},
 psychic:{h:'#705038',H:'#8e6c4c',s:'#e0b890',c:'#e8e858',C:'#c0c040',p:'#7858a8',o:'#282418'},
 beauty:{h:'#385868',H:'#50768a',s:'#f0c8a0',c:'#78d0e0',C:'#58a8bc',p:'#e8e8e8',o:'#1c2830'},
 pilot:{h:'#283038',H:'#404c58',s:'#e0b890',c:'#9098a8',C:'#707886',p:'#283038',o:'#1c2024'}
};
function drawCharFrame(cx,pal,dir,frame){
  var o=pal.o;
  function E(x,y,rx,ry,c){cx.fillStyle=c;cx.beginPath();cx.ellipse(x,y,rx,ry,0,0,Math.PI*2);cx.fill();}
  function R2(x,y,w,h,c){cx.fillStyle=c;cx.fillRect(x,y,w,h);}
  var step=frame===1;
  if(dir==='up'){
    // 后视：全头发+背包
    E(12,8,6.5,6.5,o);E(12,8,5.5,5.5,pal.h);
    R2(8,7,8,2,pal.H);
    R2(9,14,6,6,pal.C); // 背包
    E(12,19,5.5,3.5,pal.c);E(12,19,4.5,2.6,pal.C);
    if(!step){R2(9,21,2,2,pal.p);R2(13,21,2,2,pal.p);R2(9,22,2,1,o);R2(13,22,2,1,o);}
    else{R2(12,21,2,2,pal.p);R2(10,21,2,1,pal.p);R2(12,22,2,1,o);}
  }else if(dir==='left'||dir==='right'){
    E(12,8,6,6.5,o);E(12,8,5,5.5,pal.h);
    R2(9,6,6,2,pal.H);
    R2(14,8,3,3,pal.s); // 侧脸
    E(12,17,5,4.5,pal.c);E(12,17,4,3.6,pal.C?pal.c:pal.c);
    R2(8,14,3,5,pal.c); // 后臂
    R2(8,14,3,2,pal.C);
    // 侧眼
    R2(15,8,2,2,'#f8f8f8');R2(16,8,1,2,'#20242c');
    if(!step){R2(10,21,2,2,pal.p);R2(13,21,2,2,pal.p);R2(10,22,3,1,o);R2(13,22,2,1,o);}
    else{R2(11,21,3,2,pal.p);R2(13,21,2,1,pal.p);R2(11,22,2,1,o);R2(14,21,1,1,o);}
  }else{
    // 正面
    E(12,8,6.5,6.5,o);E(12,8,5.5,5.5,pal.h);
    R2(7,8,3,3,pal.h);R2(14,8,3,3,pal.h); // 侧发
    R2(8,6,8,2,pal.H); // 发光
    R2(8,10,8,3,pal.s); // 脸
    R2(7,11,1,2,pal.s);R2(16,11,1,2,pal.s);
    // 大眼睛
    R2(9,10,3,3,'#f8f8f8');R2(13,10,3,3,'#f8f8f8');
    R2(10,10,1,3,'#20242c');R2(14,10,1,3,'#20242c');
    R2(9,10,1,1,'#fff');R2(13,10,1,1,'#fff');
    R2(11,13,2,1,pal.C===''?'#a05848':'#a05848'); // 嘴
    // 身体
    E(12,17,5.5,4.5,pal.c);
    R2(7,15,3,5,pal.c);R2(15,15,3,5,pal.c); // 手臂
    R2(7,19,3,2,pal.s);R2(15,19,3,2,pal.s); // 手
    R2(10,16,4,3,pal.C); // 衣领阴影
    if(!step){R2(9,20,2,2,pal.p);R2(13,20,2,2,pal.p);R2(9,22,3,1,o);R2(13,22,2,1,o);}
    else{R2(10,20,2,2,pal.p);R2(13,20,2,1,pal.p);R2(12,22,3,1,o);R2(9,21,2,1,pal.p);}
  }
}
function charSprite(kind,dir,frame){
  var key=kind+'_'+dir+'_'+frame;
  if(SPR.charCache[key])return SPR.charCache[key];
  var pal=CHAR_PALETTES[kind]||CHAR_PALETTES.man;
  var c=document.createElement('canvas');c.width=24;c.height=24;
  var cx=c.getContext('2d');
  drawCharFrame(cx,pal,dir,frame);
  if(dir==='left'){var c2=document.createElement('canvas');c2.width=24;c2.height=24;
    var cx2=c2.getContext('2d');cx2.imageSmoothingEnabled=false;
    cx2.translate(24,0);cx2.scale(-1,1);cx2.drawImage(c,0,0);c=c2;}
  SPR.charCache[key]=c;return c;
}
