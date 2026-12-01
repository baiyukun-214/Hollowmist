/* Original, locally synthesized expedition music. No audio downloads. */
(function (root) {
  'use strict';
  var context, master, musicBus, fxBus, timer, nextAt = 0, step = 0, scene = 'home';
  var musicEnabled = true, soundEnabled = true, playing = [];
  var tracks = {
    home: { tempo: 104, notes: [72, 0, 76, 79, 74, 0, 72, 67, 69, 0, 72, 76, 74, 0, 67, 0, 72, 76, 79, 83, 81, 79, 76, 0, 74, 72, 69, 67, 64, 67, 72, 0], bass: [48, 45, 53, 55] },
    route: { tempo: 116, notes: [67, 72, 0, 76, 79, 76, 74, 72, 69, 72, 0, 76, 77, 76, 72, 0, 67, 69, 72, 74, 76, 0, 79, 76, 74, 72, 69, 67, 64, 67, 0, 0], bass: [48, 53, 45, 55] },
    battle: { tempo: 148, notes: [69, 69, 76, 72, 74, 76, 79, 76, 68, 68, 74, 71, 72, 74, 77, 74, 65, 69, 72, 76, 77, 76, 72, 69, 67, 71, 74, 77, 76, 74, 71, 68], bass: [45, 44, 41, 43] },
    boss: { tempo: 158, notes: [64, 67, 71, 76, 75, 71, 67, 64, 62, 65, 69, 74, 73, 69, 65, 62, 60, 64, 67, 72, 71, 67, 64, 60, 59, 63, 66, 71, 75, 78, 75, 71], bass: [40, 38, 36, 35] }
  };
  function note(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function tone(midi, at, duration, volume, wave, bus) {
    if (!context || !midi) return;
    var osc = context.createOscillator(), gain = context.createGain();
    osc.type = wave || 'triangle';
    osc.frequency.setValueAtTime(note(midi), at);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, at + Math.max(0.03, duration));
    osc.connect(gain); gain.connect(bus || fxBus);
    osc.start(at); osc.stop(at + duration + 0.025);
    playing.push(osc);
    osc.onended = function () { osc.disconnect(); gain.disconnect(); var i = playing.indexOf(osc); if (i >= 0) playing.splice(i, 1); };
  }
  function schedule() {
    if (!context || !musicEnabled || document.hidden || context.state !== 'running') return;
    var song = tracks[scene] || tracks.home, beat = 60 / song.tempo / 2;
    if (nextAt < context.currentTime) nextAt = context.currentTime + 0.03;
    while (nextAt < context.currentTime + 0.16) {
      var index = step % song.notes.length;
      tone(song.notes[index], nextAt, beat * 0.7, 0.11, 'triangle', musicBus);
      if (step % 4 === 0) tone(song.bass[Math.floor(index / 8)], nextAt, beat * 2.5, 0.14, 'triangle', musicBus);
      if (step % 2 === 1) tone(song.bass[Math.floor(index / 8)] + 19, nextAt, beat * 0.25, 0.025, 'square', musicBus);
      nextAt += beat; step++;
    }
  }
  function unlock() {
    try {
      if (!context) {
        var Audio = root.AudioContext || root.webkitAudioContext;
        if (!Audio) return;
        context = new Audio(); master = context.createGain(); musicBus = context.createGain(); fxBus = context.createGain();
        master.gain.value = 0.42; musicBus.gain.value = musicEnabled ? 0.45 : 0; fxBus.gain.value = soundEnabled ? 0.6 : 0;
        musicBus.connect(master); fxBus.connect(master); master.connect(context.destination);
        nextAt = context.currentTime + 0.05; timer = setInterval(schedule, 50);
      }
      if (context.state === 'suspended') context.resume().catch(function () {});
    } catch (_) { /* Audio is optional when the browser blocks it. */ }
  }
  function play(kind) {
    unlock(); if (!context || !soundEnabled) return;
    var now = context.currentTime;
    var melodies = {
      click: [76], confirm: [72, 79], cancel: [67, 60], heal: [72, 76, 79, 84],
      capture: [79, 76, 72, 84], victory: [72, 76, 79, 84, 79, 84], defeat: [64, 62, 59, 52],
      evolve: [60, 64, 67, 72, 76, 79, 84], reward: [79, 84, 88], save: [72, 79],
      fire: [48, 55, 60], water: [72, 67, 76], grass: [69, 76, 81], electric: [83, 71, 83],
      ice: [88, 83, 79], psychic: [76, 80, 84], ghost: [57, 61, 69], normal: [52, 48], hit: [48, 43]
    };
    var notes = melodies[kind] || melodies.hit;
    notes.forEach(function (midi, i) { tone(midi, now + i * 0.07, 0.14, 0.17, kind === 'hit' ? 'sawtooth' : 'square'); });
  }
  function setScene(value) {
    var next = tracks[value] ? value : 'home';
    if (next !== scene) { scene = next; step = 0; if (context) nextAt = context.currentTime + 0.12; }
  }
  function configure(settings) {
    musicEnabled = settings.music !== false; soundEnabled = settings.sound !== false;
    if (musicBus) musicBus.gain.setTargetAtTime(musicEnabled ? 0.45 : 0, context.currentTime, 0.08);
    if (fxBus) fxBus.gain.value = soundEnabled ? 0.6 : 0;
  }
  document.addEventListener('visibilitychange', function () {
    if (!context) return;
    if (document.hidden) context.suspend().catch(function () {});
    else { nextAt = context.currentTime + 0.05; context.resume().catch(function () {}); }
  });
  root.RogueAudio = { unlock: unlock, play: play, setScene: setScene, configure: configure };
}(globalThis));
