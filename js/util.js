// ===== 工具库 =====
'use strict';
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
var RNG=mulberry32(20261020);
function rand(n){return Math.floor(Math.random()*n);}
function randRange(a,b){return a+rand(b-a+1);}
function chance(p){return Math.random()<p;}
function pick(arr){return arr[rand(arr.length)];}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function irange(a,b){return Math.floor(a+Math.random()*(b-a+1));}
function irand(a,b){return irange(a,b);}

var G={ // 全局游戏状态
  mode:'boot', canvas:null, ctx:null, W:480, H:320,
  keys:{}, keyPresses:[], frame:0, time:0,
  player:null, mapId:null, weather:null,
  battle:null, menu:null, dialog:null,
  transition:null, msgQueue:null,
  options:{textSpeed:2, battleAnim:true, music:true, sound:true},
  visitedTowns:{}, debug:false
};
function queueKey(k){if(G.keyPresses.indexOf(k)<0)G.keyPresses.push(k);}
window.addEventListener('keydown',function(e){
  var k=e.key;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].indexOf(k)>=0)e.preventDefault();
  if(!G.keys[k])queueKey(k);
  G.keys[k]=true;
  if(e.key==='0'&&e.shiftKey)G.debug=!G.debug;
  AudioSys.unlock();
});
window.addEventListener('keyup',function(e){G.keys[e.key]=false;});
// 触屏
if('ontouchstart' in window){document.body.classList.add('touchmode');}
document.querySelectorAll('.dbtn,.abtn').forEach(function(el){
  var k=el.dataset.k;
  var dn=function(ev){ev.preventDefault();if(!G.keys[k])queueKey(k);G.keys[k]=true;AudioSys.unlock();};
  var up=function(ev){ev.preventDefault();G.keys[k]=false;};
  el.addEventListener('touchstart',dn,{passive:false});
  el.addEventListener('touchend',up,{passive:false});
  el.addEventListener('touchcancel',up,{passive:false});
  el.addEventListener('mousedown',dn);el.addEventListener('mouseup',up);
  el.addEventListener('mouseleave',up);
});
// 按键消费
function consumeKey(k){var i=G.keyPresses.indexOf(k);if(i>=0){G.keyPresses.splice(i,1);return true;}return false;}
var CONFIRM=['Enter','z','Z',' '], CANCEL=['Escape','x','X'], STARTKEY=['Escape'];
function pressedConfirm(){for(var i=0;i<CONFIRM.length;i++)if(G.keyPresses.indexOf(CONFIRM[i])>=0)return true;return false;}
function consumeConfirm(){var got=false;CONFIRM.forEach(function(k){if(consumeKey(k))got=true;});return got;}
function consumeCancel(){var got=false;CANCEL.forEach(function(k){if(consumeKey(k))got=true;});return got;}
function consumeStart(){return consumeKey('Escape')||consumeKey('Enter')&&false;}

// 画布像素绘制辅助
function px(ctx,x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
function drawText(ctx,s,x,y,c,size,align){
  ctx.font=(size||12)+'px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  ctx.textAlign=align||'left';ctx.textBaseline='top';ctx.fillStyle=c||'#fff';
  ctx.fillText(s,x,y);
}
function drawTextShadow(ctx,s,x,y,c,size,align){
  ctx.font=(size||12)+'px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  ctx.textAlign=align||'left';ctx.textBaseline='top';
  ctx.fillStyle='rgba(0,0,0,0.6)';ctx.fillText(s,x+1,y+1);
  ctx.fillStyle=c||'#fff';ctx.fillText(s,x,y);
}
function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
// 场景切换（淡入淡出）
function startTransition(midFn,ms){
  G.transition={t:0,ms:ms||500,mid:midFn,phase:0};
}
function updateTransition(dt){
  var tr=G.transition;if(!tr)return false;
  tr.t+=dt;
  var half=tr.ms/2;
  if(tr.phase===0&&tr.t>=half){tr.phase=1;if(tr.mid)tr.mid();}
  if(tr.t>=tr.ms){G.transition=null;}
  return true;
}
function drawTransition(ctx){
  var tr=G.transition;if(!tr)return;
  var half=tr.ms/2, a;
  if(tr.phase===0)a=tr.t/half;else a=1-(tr.t-half)/half;
  ctx.fillStyle='rgba(0,0,0,'+clamp(a,0,1)+')';ctx.fillRect(0,0,G.W,G.H);
}
