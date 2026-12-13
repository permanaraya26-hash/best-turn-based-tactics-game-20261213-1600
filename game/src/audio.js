// Tiny WebAudio synth: tide bell, strikes, splashes. No audio files.
let ctx = null;
function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type, gain, slideTo) {
  const ac = ensure(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination);
  o.start(); o.stop(ac.currentTime + dur);
}
export const sfx = {
  select() { tone(660, 0.07, 'sine', 0.05); },
  move() { tone(220, 0.12, 'sine', 0.04, 160); },
  hit() { tone(140, 0.16, 'square', 0.08, 60); },
  miss() { tone(900, 0.1, 'sine', 0.03, 500); },
  heal() { tone(520, 0.25, 'sine', 0.05, 880); },
  bell() { tone(392, 0.9, 'sine', 0.09); tone(587, 0.7, 'sine', 0.04); },
  tide() { tone(98, 1.1, 'sine', 0.1, 65); },
  win() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.07), i * 140)); },
  lose() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'sine', 0.07), i * 160)); },
};
