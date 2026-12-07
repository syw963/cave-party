// 소리 (파일 없이 웹 오디오로 만듦. 브라우저 규칙 때문에 화면을 한 번 누르거나 키를 눌러야 켜짐)
// 지금은 움직임을 느끼는 데 필요한 효과음만 있어요. 분위기음과 음악은 8단계.
let ac = null, master = null, noiseBuf = null, muted = false;
function on() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function tone(freq, dur, type, vol, at, slide) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (at || 0);
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, type, freq, at) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + (at || 0);
  s.buffer = noiseBuf; f.type = type || 'lowpass'; f.frequency.value = freq || 800;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
export const sfx = {
  on,
  mute(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.5; },
  get muted() { return muted; },
  get ready() { return !!ac && ac.state === 'running'; },
  jump() { if (!ac) return; tone(300, 0.13, 'triangle', 0.16, 0, 620); },
  land(v) { if (!ac) return; const k = Math.min(1, v / 18); noise(0.06 + k * 0.1, 0.12 + k * 0.5, 'lowpass', 300 + k * 500); if (k > 0.5) tone(90, 0.12, 'sine', 0.3 * k, 0, 50); },
  step() { if (!ac) return; noise(0.03, 0.05, 'bandpass', 900 + Math.random() * 500); },
  rung() { if (!ac) return; tone(520 + Math.random() * 80, 0.04, 'triangle', 0.06); noise(0.02, 0.04, 'highpass', 2000); },
  bump() { if (!ac) return; tone(140, 0.08, 'square', 0.08, 0, 90); },
  ledge() { if (!ac) return; noise(0.05, 0.1, 'bandpass', 1400); },
  stun() { if (!ac) return; noise(0.22, 0.6, 'lowpass', 260); tone(420, 0.5, 'triangle', 0.22, 0.03, 110); [0, 1, 2].forEach((i) => tone(1300 + i * 240, 0.1, 'sine', 0.07, 0.25 + i * 0.12)); },
  wake() { if (!ac) return; [392, 523, 659].forEach((f, i) => tone(f, 0.14, 'triangle', 0.16, i * 0.07)); },
  flag() { if (!ac) return; [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i === 4 ? 0.5 : 0.16, 'triangle', 0.22, i * 0.1)); },
  join() { if (!ac) return; tone(660, 0.1, 'sine', 0.12); tone(880, 0.14, 'sine', 0.12, 0.09); },
  creak(k) { if (!ac) return; k = k || 0.5; tone(95 + k * 40, 0.16 + k * 0.1, 'sawtooth', 0.05 + k * 0.08, 0, 70); noise(0.08, 0.06 + k * 0.1, 'bandpass', 500); },
  slip() { if (!ac) return; noise(0.5, 0.25, 'bandpass', 1100); tone(300, 0.4, 'triangle', 0.1, 0, 180); },
  drip() { if (!ac) return; tone(1500 + Math.random() * 500, 0.06, 'sine', 0.03, 0, 800); },
  die() { if (!ac) return; [523, 466, 392, 311].forEach((f, i) => tone(f, i === 3 ? 0.7 : 0.22, 'triangle', 0.18, i * 0.2, i === 3 ? 220 : 0)); },
  wipe() { if (!ac) return; noise(0.6, 0.4, 'lowpass', 200); [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'sawtooth', 0.07, 0.1 + i * 0.26)); },
  tank() { if (!ac) return; [0, 1, 2, 3].forEach((i) => tone(500 + i * 170, 0.07, 'sine', 0.1, i * 0.05, 700 + i * 200)); noise(0.18, 0.08, 'highpass', 3000); },
  alarm() { if (!ac) return; [0, 0.22].forEach((at) => tone(880, 0.13, 'square', 0.07, at)); },
  // 기름: 항아리를 주움 (꿀렁꿀렁), 얼마 안 남음 (낮은 경고), 바닥남 (등불이 푸슉 줄어듦)
  jar() { if (!ac) return; [0, 1, 2].forEach((i) => tone(180 + i * 40, 0.12, 'sine', 0.22, i * 0.09, 120 + i * 50)); noise(0.2, 0.06, 'lowpass', 600, 0.05); },
  oilLow() { if (!ac) return; [0, 0.3, 0.6].forEach((at) => tone(330, 0.2, 'triangle', 0.12, at, 300)); },
  oilOut() { if (!ac) return; noise(0.5, 0.3, 'bandpass', 700); tone(260, 0.6, 'sawtooth', 0.06, 0, 90); },
};
