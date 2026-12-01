// ===== 8-bit 音频引擎 =====
'use strict';
var AudioSys={ctx:null,master:null,musicGain:null,sfxGain:null,cur:null,timer:null,
 unlock:function(){
  if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume();return;}
  try{
    var AC=window.AudioContext||window.webkitAudioContext;
    this.ctx=new AC();
    this.master=this.ctx.createGain();this.master.gain.value=.5;this.master.connect(this.ctx.destination);
    this.musicGain=this.ctx.createGain();this.musicGain.gain.value=.32;this.musicGain.connect(this.master);
    this.sfxGain=this.ctx.createGain();this.sfxGain.gain.value=.5;this.sfxGain.connect(this.master);
  }catch(e){}
 },
 freq:function(n){ // 'C4' 'D#5'
  if(!n||n==='-')return 0;
  var m=n.match(/^([A-G])(#?)(\d)$/);if(!m)return 0;
  var base={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]]+(m[2]?1:0);
  var midi=(parseInt(m[3])+1)*12+base;
  return 440*Math.pow(2,(midi-69)/12);
 },
 tone:function(freq,start,dur,wave,vol,dest,slide){
  if(!freq)return;
  var o=this.ctx.createOscillator(),g=this.ctx.createGain();
  o.type=wave||'square';o.frequency.setValueAtTime(freq,start);
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),start+dur);
  g.gain.setValueAtTime(vol||.2,start);
  g.gain.exponentialRampToValueAtTime(.001,start+dur);
  o.connect(g);g.connect(dest||this.sfxGain);
  o.start(start);o.stop(start+dur+.02);
 },
 noise:function(start,dur,vol,dest){
  if(!this.ctx)return;
  var len=this.ctx.sampleRate*dur,buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
  var d=buf.getChannelData(0);for(var i=0;i<len;i++)d[i]=Math.random()*2-1;
  var s=this.ctx.createBufferSource();s.buffer=buf;
  var g=this.ctx.createGain();g.gain.setValueAtTime(vol||.15,start);
  g.gain.exponentialRampToValueAtTime(.001,start+dur);
  s.connect(g);g.connect(dest||this.sfxGain);s.start(start);
 },
 sfx:function(name){
  if(!G.options.sound)return;this.unlock();if(!this.ctx)return;
  var t=this.ctx.currentTime;
  switch(name){
   case 'menu':this.tone(880,t,.05,'square',.12);break;
   case 'confirm':this.tone(660,t,.06,'square',.14);this.tone(990,t+.06,.08,'square',.12);break;
   case 'cancel':this.tone(440,t,.06,'square',.12);this.tone(330,t+.05,.07,'square',.1);break;
   case 'bump':this.tone(120,t,.09,'square',.18);break;
   case 'hit':this.tone(220,t,.08,'square',.2,null,-100);this.noise(t,.08,.12);break;
   case 'superhit':this.tone(160,t,.15,'square',.25,null,-80);this.noise(t,.15,.2);this.tone(520,t+.02,.1,'square',.15);break;
   case 'weakhit':this.tone(200,t,.06,'square',.12);break;
   case 'ball':this.tone(500,t,.1,'square',.15,null,300);break;
   case 'catchclick':this.tone(700,t,.05,'square',.18);break;
   case 'shake':this.tone(300,t,.05,'square',.1);break;
   case 'faint':this.tone(400,t,.4,'square',.2,null,-320);break;
   case 'heal':[523,659,784,1047].forEach(function(f,i){AudioSys.tone(f,t+i*.09,.1,'square',.13);});break;
   case 'levelup':[392,523,659,784,1047].forEach(function(f,i){AudioSys.tone(f,t+i*.07,.09,'square',.14);});break;
   case 'badge':this.tone(523,t,.12,'square',.15);this.tone(784,t+.12,.2,'square',.15);break;
   case 'crit':this.tone(1200,t,.05,'square',.15);this.tone(200,t+.03,.12,'square',.2);break;
   case 'throw':this.tone(300,t,.2,'square',.14,null,500);break;
   case 'roar':this.tone(90,t,.5,'sawtooth',.22,null,-30);this.noise(t,.4,.1);break;
   case 'door':this.tone(260,t,.08,'square',.12);break;
   case 'save':[660,880].forEach(function(f,i){AudioSys.tone(f,t+i*.1,.12,'triangle',.2);});break;
   case 'evolve':for(var i=0;i<8;i++)this.tone(300+i*90,t+i*.06,.08,'square',.12);break;
   case 'splash':this.noise(t,.15,.18);break;
  }
 },
 // ---- BGM 序列器 ----
 TRACKS:{
  title:{bpm:120,wave:'square',
   mel:'C5 E5 G5 E5 C5 E5 G5 - A4 C5 E5 C5 A4 C5 E5 - F5 E5 D5 E5 F5 G5 A5 G5 E5 C5 - G4 - C5 -',
   bass:'C3 - G3 - C3 - G3 - A2 - E3 - A2 - E3 - F3 - C3 - F3 - G3 - C3 - G3 -'},
  town:{bpm:104,wave:'square',
   mel:'E5 G5 C6 - G5 E5 G5 - A5 G5 E5 D5 E5 - - - F5 A5 C6 - A5 F5 A5 - G5 E5 D5 C5 D5 - - -',
   bass:'C3 - E3 - G3 - E3 - F3 - A3 - G3 - C3 - F3 - C3 - G3 - G2 - C3 - -'},
  route:{bpm:132,wave:'square',
   mel:'G5 E5 C5 E5 G5 A5 G5 - F5 D5 B4 D5 F5 G5 F5 - E5 C5 A4 C5 E5 F5 E5 - D5 B4 G4 B4 D5 E5 D5 -',
   bass:'C3 C3 G2 G2 A2 A2 E2 E2 F2 F2 C3 C3 G2 G2 G2 B2'},
  battle:{bpm:160,wave:'square',
   mel:'E5 E5 - E5 - C5 E5 - G5 - - - G4 - - - C5 - - G4 - - E4 - - A4 - B4 - A4 G#4 A4 - E4 - B4 A4 G#4',
   bass:'E2 E2 E2 E2 C2 C2 C2 C2 G1 G1 G1 G1 G1 G1 B1 B1 A1 A1 A1 A1 B1 B1 B1 B1 E2 E2 E2 E2'},
  gym:{bpm:150,wave:'square',
   mel:'A5 G5 F5 E5 F5 G5 A5 - D5 F5 A5 G5 F5 E5 D5 - E5 F5 G5 A5 B5 C6 B5 A5 G5 - F5 - E5 - - -',
   bass:'D2 D2 A2 A2 D2 D2 F2 F2 G2 G2 D3 D3 A2 A2 A2 A2'},
  cave:{bpm:96,wave:'triangle',
   mel:'A4 - C5 - E5 - D5 - C5 - A4 - G4 - - - F4 - A4 - C5 - B4 - A4 - G4 - E4 - - -',
   bass:'A2 - - - E2 - - - F2 - - - E2 - - -'},
  snow:{bpm:88,wave:'triangle',
   mel:'G5 - E5 - C5 - D5 - E5 - - - D5 - C5 - A4 - C5 - D5 - E5 - G5 - - - - - A5 - G5 - - -',
   bass:'C3 - G2 - A2 - E2 - F2 - C3 - G2 - G2 -'},
  evil:{bpm:140,wave:'sawtooth',
   mel:'E4 E4 F4 G4 - G4 F4 E4 D4 - D4 E4 F4 - F4 E4 D4 C4 - C4 D4 E4 - B3 - - - E4 - - -',
   bass:'E2 E2 E2 E2 D2 D2 D2 D2 C2 C2 C2 C2 B1 B1 B1 B1'},
  center:{bpm:100,wave:'triangle',
   mel:'C5 D5 E5 G5 E5 D5 C5 - D5 E5 F5 A5 G5 - - - E5 F5 G5 C6 A5 G5 F5 - E5 D5 C5 - - - - -',
   bass:'C3 - G2 - A2 - F2 - C3 - G2 - C3 - - -'},
  league:{bpm:144,wave:'square',
   mel:'C5 G5 E5 C6 - B5 A5 G5 - A5 G5 F5 E5 D5 C5 - D5 E5 F5 G5 A5 B5 C6 - G5 - C6 - - -',
   bass:'C2 G2 C3 G2 F2 C3 F2 C2 G2 D3 G2 D3 C3 G2 C2 C2'},
  victory:{bpm:130,wave:'square',
   mel:'C5 C5 C5 - C5 - A5 - G#5 A5 - F5 - G5 - C6 -',
   bass:'C2 - C2 - F2 - F2 - G2 - G2 - C2 -'},
  ending:{bpm:92,wave:'triangle',
   mel:'E5 - G5 - C6 - B5 A5 - G5 - E5 - D5 - C5 - D5 E5 F5 G5 A5 - G5 - - -',
   bass:'C3 - E3 - A2 - C3 - F2 - A2 - G2 - C3 - - -'},
  shrine:{bpm:110,wave:'triangle',
   mel:'A4 B4 C5 - E5 - D5 C5 B4 - A4 - E4 - A4 - - - B4 C5 D5 F5 - E5 D5 C5 B4 A4 - - - - -',
   bass:'A2 - E2 - A2 - G2 - F2 - E2 - A2 - A2 -'}
 },
 playMusic:function(name){
  if(!G.options.music)return;
  this.unlock();if(!this.ctx)return;
  if(this.cur===name)return;
  this.stopMusic();this.cur=name;
  var tr=this.TRACKS[name];if(!tr)return;
  var sixteenth=60/tr.bpm/4;
  var mel=tr.mel.split(' '),bass=(tr.bass||'').split(' ');
  var melLen=mel.length,bassLen=bass.length;
  var self=this,step=0;
  this._sched=setInterval(function(){
    if(!G.options.music){self.stopMusic();return;}
    var t=self.ctx.currentTime+.05;
    // 每拍调度一批（16步）
    for(var i=0;i<16;i++){
      var s=step+i;
      var mn=mel[s%melLen];var f1=self.freq(mn);
      if(f1)self.tone(f1,t+i*sixteenth,sixteenth*1.6,tr.wave,.16,self.musicGain);
      var bn=bass[s%bassLen];var f2=self.freq(bn);
      if(f2)self.tone(f2,t+i*sixteenth,sixteenth*1.2,'triangle',.22,self.musicGain);
      // 简单鼓点
      if(s%4===0)self.noise(t+i*sixteenth,.03,.05,self.musicGain);
      else if(s%4===2)self.noise(t+i*sixteenth,.02,.03,self.musicGain);
    }
    step+=16;
  },16*sixteenth*1000*0.9);
 },
 stopMusic:function(){
  this.cur=null;
  if(this._sched){clearInterval(this._sched);this._sched=null;}
 }
};
