// 분위기음 (8단계). 층마다 다른 동굴 공기 소리를 파일 없이 웹 오디오로만 만들어요. 버스는 'amb' 하나.
// 큰 화면이 매 장면 amb.update(C.now(), info)를 부르면, 이 파일이 알아서 켜고 · 바꾸고 · 줄여요.
//
// 겹 (아래로 갈수록 드물고 짧음):
//  1) 바닥 소리: 층마다 한 번 만들어 계속 도는 소리. 잡음을 거르고 천천히 흔들어서 같은 모양이 되풀이되지 않게 함.
//     층이 바뀌면 TUNE.fade초(2초)에 걸쳐 엇갈려 바꾸고, active가 꺼지면 천천히 줄여요 (8초 넘게 꺼져 있으면 아예 끔).
//       0층 연습 동굴 = 1층을 옅게: 낮은 굴 울림 · 서늘한 공기 · 아주 먼 물소리
//       1층 수정 동굴 = 낮은 굴 울림(웅~) · 서늘한 공기(스~) · 수정 사이 바람(휘~) · 먼 곳 졸졸 물 흐름
//       2층 버섯 호수 = 깊은 호수 울림 · 물가에 찰랑이는 물결(2~4초마다 하나씩 미리 잡음) · 먼 꼴깍 물소리
//       3층 용암굴   = 낮은 우르릉 · 화로 같은 불길(일렁임) · 먼 곳 끓는 용암 꿀렁 · 열기 쉬익(아주 작게)
//  2) 가끔 나는 소리: 칸 안이나 조금 바깥 아무 데서 (멀수록 작고 먹먹함 = core.place가 해 줌). 빈도는 SHOTS 표.
//       0층: 먼 물방울 · 자갈   1층: 먼 물방울 · 자갈 구름 · 먼 수정 종소리 · 아주 가끔 먼 우르릉
//       2층: 물거품 · 물방울 · 포자 반짝 · 귀뚜라미 · 먼 박쥐   3층: 용암 거품 터짐 · 불똥 탁탁 · 김 쉬익 · 먼 쿵
//  3) 그림과 맞춘 물방울: art.drips가 바닥에 닿는 순간을 host.html drawDrips와 똑같은 식으로 계산해서 바로 그때 '퐁'.
//     칸에서 TUNE.dripNear(3m) 안의 것만, TUNE.ahead초 앞까지 미리 잡아 두고 (장면이 조금 끊겨도 안 빠짐), 1초에 TUNE.dripRate개까지.
//     물방울마다 자기 높이가 정해져 있어서 같은 물방울은 늘 비슷한 소리 (떨어지는 높이가 높을수록 조금 큼).
//  4) 큰 수정 노래: 화면에 보이는 큰 수정 하나가 가끔 아주 작게 '우웅~' (한 번에 하나만).
//  5) 자리 소리 (산소 구역 'air', 2·3층에서 쓸 물 · 용암 · 버섯): info.emitters 중 칸에 가장 가까운 TUNE.emitMax(3)곳만
//     물 찰랑 · 용암 꿀렁 · 버섯 웅웅을 그 자리에서 계속 냄. 멀어지면 작아지고, 범위를 벗어나면 끔.
//  6) 무너짐: info.collapse가 켜지면 낮은 우르릉 · 갈리는 소리 · 흙 쏟아짐 + 돌 부스러기 · 쩍 갈라짐.
//
// 고칠 숫자 (모두 이 파일 위쪽 표):
//   TUNE  = 전체 크기 · 빈도 · 물방울 맞춤 (몇 m 안, 1초에 몇 개, 몇 초 앞) · 큰 수정 노래 간격 · 층 바꿈 시간
//   LEVEL = 바닥 소리 · 무너짐 · 자리 소리의 겹마다 크기 (흔들림 폭은 이 값을 따라감). 지금 값은 미리 그려 재서 맞춘 것:
//           바닥 소리만 0층 -41, 1층 -38, 2층 -38, 3층 -38dBFS. 자리 소리 하나는 칸 안에서 -41 ~ -47dBFS.
//   SHOTS = 층마다 가끔 소리가 평균 몇 초마다 나나. 무너질 때는 SHOTS_FALL을 더함.
//   SHIM_HZ · CHIME_HZ · SPORE_HZ = 큰 수정 노래 · 먼 종소리 · 포자 반짝의 높이 (도 장조 5음. 음악 조가 다르면 바꾸기)
//   물방울 '퐁'의 높이 · 모양은 dripSound · dripHz (같은 물방울은 늘 같은 높이).
// 시간은 언제나 C.now() 기준 (미리 그려 보기는 가짜 시계). 매 장면 하는 일은 물방울 계산뿐이고, 나머지는 0.1초마다.
import * as C from './core.js';

export const TUNE = {
  bed: [1, 1, 1, 1],   // 층(0~3)별 바닥 소리 크기 배수 (1이면 바닥 소리만 약 -38dBFS, 0층은 원래 옅게 -42dBFS)
  shots: 1,            // 가끔 나는 소리 크기 (0이면 안 남)
  often: 1,            // 가끔 나는 소리 빈도 (2면 두 배 자주)
  drip: 1,             // 그림과 맞춘 물방울 크기
  dripRate: 3,         // 그림과 맞춘 물방울: 1초에 최대 몇 개
  dripNear: 3,         // 칸에서 이만큼(m) 안의 물방울만 소리 냄
  ahead: 0.3,          // 물방울을 몇 초 앞까지 미리 잡나
  shimmer: 1,          // 큰 수정 노래 크기 (0이면 안 남)
  shimmerEvery: 10,    // 큰 수정 노래 평균 간격(초)
  emit: 1,             // 자리 소리(물 · 용암 · 버섯) 크기
  emitMax: 3,          // 자리 소리 최대 몇 곳
  emitNear: 14,        // 칸에서 이만큼(m) 안의 자리만
  collapse: 1,         // 무너짐 우르릉 크기
  fade: 2,             // 층 바꿀 때 엇갈리는 시간(초)
};

// 바닥 소리 겹마다 크기 (흔들림은 이 값의 몇 할로 정해져 있어서 이것만 바꾸면 됨). 바닥 소리만 -40 ~ -36dBFS가 되게 맞춤
export const LEVEL = {
  cave: { low: 0.042, air: 0.036, wind: 0.055, water: 0.062 },   // 0 · 1층 (0층은 0.75배, 바람 없음, 물 절반)
  lake: { deep: 0.03, wave: 0.15, fizz: 0.18, water: 0.039 },  // 2층 (wave: 물결 몸통 크기 배수)
  lava: { roar: 0.05, fire: 0.06, boil: 0.023, hiss: 0.026 },  // 3층
  fall: { deep: 0.11, grind: 0.14, sand: 0.063 },            // 무너짐
  emit: { water: 0.09, lava: 0.045, mushroom: 0.5, air: 0.07 },         // 자리 소리 (칸 안에 있을 때)
};

// 가끔 나는 소리: 이름 → 평균 몇 초마다 (실제로는 0.45~1.55배 사이에서 아무렇게나)
export const SHOTS = {
  0: { drip: 11, pebble: 40 },
  1: { drip: 7, pebble: 19, chime: 17, rumble: 95 },
  2: { bubble: 6, drip: 10, spore: 14, cricket: 26, bat: 50 },
  3: { pop: 4.5, crackle: 6.5, steam: 16, thud: 30 },
};
export const SHOTS_FALL = { debris: 2.2, crack: 7.5 }; // 무너지는 동안 더함

// 큰 수정 노래 높이 (Hz, 수정마다 자기 높이를 하나 고름) · 먼 수정 종소리 높이
const SHIM_HZ = [1568, 1760, 2093, 2349, 2637, 3136];
const CHIME_HZ = [2093, 2349, 2637, 3136, 3520, 4186];
const SPORE_HZ = [2637, 3136, 3520, 3951, 4699, 5274];

const LIFE = 3600; // 오래 가는 목소리 길이(초). 끝나기 1분 전에 새로 만들어 엇갈려 바꿈
const rnd = C.rnd, pick = C.pick;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (x, y, s) => { const v = Math.sin(x * 12.9898 + y * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v); };

let ac = null;
const BUF = {}; // 이 파일 전용 잡음: pink · brown (6초 넘는 스테레오라 되풀이가 안 들림), deep (갈색을 더 낮게, 물 흐름 재료), mod (느린 흔들림 한 줄)

const S = {
  floor: 0, seen: null,   // 지금 바닥 소리 층 · update로 받은 마지막 층 (바뀔 때만 따라감)
  bed: null,              // { V, mix, floor, lap }
  on: false, offAt: 0,    // active · 꺼진 시각
  fall: null, fallOn: false,
  emit: [], tick: 0, last: 0, lat: 0,
  next: {},               // 가끔 소리: 이름 → 다음 시각
  tokens: 2,              // 맞춘 물방울 표 (1초에 dripRate개씩 참)
  shimAt: 0,
};
const done = new WeakMap(); // 물방울 → 소리를 잡아 둔 마지막 튐 시각 (두 번 잡지 않게)
const recent = new Array(20).fill(null); let ri = 0; // 막 만든 짧은 소리들 (stop()이 아직 안 난 것도 끌 수 있게)

// ---------- 재료 ----------
// 처음 켤 때 잡음 버퍼를 만드는데, 한 장면에 다 만들면 화면이 잠깐 멈추니 장면마다 한 줄씩 (여섯 장면, 한 장면에 0.012초쯤)
const MAKE = [
  () => { ac = C.audio(); BUF.mod = modBuf(); },
  () => { BUF.pink = ac.createBuffer(2, Math.floor(ac.sampleRate * 6.7), ac.sampleRate); fillNoise(BUF.pink, 'pink', 0); },
  () => fillNoise(BUF.pink, 'pink', 1),
  () => { BUF.brown = ac.createBuffer(2, Math.floor(ac.sampleRate * 6.3), ac.sampleRate); fillNoise(BUF.brown, 'brown', 0); },
  () => fillNoise(BUF.brown, 'brown', 1),
  () => { BUF.deep = ac.createBuffer(1, Math.floor(ac.sampleRate * 5.9), ac.sampleRate); fillNoise(BUF.deep, 'deep', 0); },
];
let made = 0;
// 잡음 한 줄 채우기. 이어 붙여 돌려도 이음매가 안 들리게 끝에 조금 더 만들어 처음과 겹쳐 섞음
function fillNoise(b, kind, ch) {
  const sr = ac.sampleRate, n = b.length, F = Math.floor(sr * 0.25), tmp = new Float32Array(n + F);
  const p = Math.exp(-2 * Math.PI * 78 / sr); // deep: 78Hz 한 극 거르개 (6dB씩 부드럽게 깎음)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, y = 0;
  for (let i = 0; i < n + F; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; tmp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    else { last = (last + 0.02 * w) / 1.02; y = (1 - p) * last * 3.5 + p * y; tmp[i] = kind === 'deep' ? y : last * 3.5; }
  }
  const d = b.getChannelData(ch);
  for (let i = 0; i < n; i++) d[i] = tmp[i];
  for (let i = 0; i < F; i++) { const k = i / F; d[i] = tmp[i] * Math.sqrt(k) + tmp[n + i] * Math.sqrt(1 - k); }
}
// 느린 흔들림: 0.25초마다 아무 값(-1~1)을 부드럽게 이은 40초짜리 한 줄. 빠르기(playbackRate)를 바꿔 여러 빠르기로 씀
function modBuf() {
  const P = 160, per = 0.25; let sr = 4000, b;
  try { b = ac.createBuffer(1, P * per * sr, sr); } catch { sr = ac.sampleRate; b = ac.createBuffer(1, P * per * sr, sr); }
  const p = new Float32Array(P); for (let i = 0; i < P; i++) p[i] = Math.random() * 2 - 1;
  const d = b.getChannelData(0), step = per * sr; let pk = 0;
  for (let i = 0; i < d.length; i++) {
    const x = i / step, k = Math.floor(x), u = x - k, u2 = u * u, u3 = u2 * u;
    const a = p[(k + P - 1) % P], q = p[k % P], c = p[(k + 1) % P], e = p[(k + 2) % P];
    d[i] = ((1 - u) * (1 - u) * (1 - u) * a + (3 * u3 - 6 * u2 + 4) * q + (-3 * u3 + 3 * u2 + 3 * u + 1) * c + u3 * e) / 6;
    pk = Math.max(pk, Math.abs(d[i]));
  }
  for (let i = 0; i < d.length; i++) d[i] /= pk;
  return b;
}
function src(V, buf, rate) {
  const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate || 1;
  s.start(V.t0, Math.random() * buf.duration * 0.98); V.srcs.push(s); return s;
}
// 거르개. 낮은 · 높은 거르개의 q는 dB(웹 오디오 규칙): -3이면 밋밋, 20~30이면 그 높이에서 뾰족하게 울림
function flt(type, f, q) { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
function gn(v) { const n = ac.createGain(); n.gain.value = v; return n; }
function mono(v) { const n = gn(v); n.channelCount = 1; n.channelCountMode = 'explicit'; return n; }
function line(...ns) { for (let i = 1; i < ns.length; i++) ns[i - 1].connect(ns[i]); return ns[0]; }
// param을 원래 값 둘레로 ±depth만큼 아무렇게나 흔듦. hz = 1초에 새 값을 몇 번 향하나 (0.1이면 10초에 한 번)
function wob(V, param, depth, hz) { const s = src(V, BUF.mod, hz * 0.25), g = gn(depth); s.connect(g); g.connect(param); return s; }
// 끊겼다 이어졌다: 흔들림이 0.05보다 클 때만 0~depth로 열림 (꼴깍 소리가 쉬었다 나게, 대략 절반은 쉼). hz = 얼마나 자주 바뀌나
let gateCurve = null;
function gate(V, param, depth, hz) {
  if (!gateCurve) { gateCurve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; gateCurve[i] = x > 0.05 ? Math.min(1, (x - 0.05) * 2.2) : 0; } }
  const w = ac.createWaveShaper(), g = gn(depth); w.curve = gateCurve; src(V, BUF.mod, hz * 0.25).connect(w); w.connect(g); g.connect(param);
}

// 졸졸 · 꼴깍 물 흐름: 아주 낮게 거른 갈색 잡음이 높이가 빠르게 흔들리는 뾰족한 거르개를 울려요 (거품이 꼴깍꼴깍).
// o: { f (낮은 겹 높이, 높은 겹은 두 배), q (뾰족함 dB), hz (흔들림 빠르기), vol, lp (먹먹하게), swell (크기 오르내림 0~1), gate (숫자면 그 빠르기로 쉬었다 남), pan (좌우로 떠돎 0~1) }
function trickle(V, out, o) {
  const m = mono(o.vol);
  for (let i = 0; i < 2; i++) {
    const f = o.f * (i ? 2 : 1), hp = flt('highpass', f, o.q || 30), g = gn(i ? 1.6 : 1);
    wob(V, hp.frequency, f * 0.45, o.hz || 24);
    line(src(V, BUF.deep, rnd(0.9, 1.1)), hp, g, m);
  }
  const lp = flt('lowpass', o.lp || 2600, -3), lv = gn(o.gate ? 0 : 1);
  if (o.gate) gate(V, lv.gain, 1.6, o.gate); else wob(V, lv.gain, o.swell == null ? 0.6 : o.swell, 0.15);
  line(m, lp, lv);
  if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); wob(V, p.pan, o.pan, 0.03); lv.connect(p); p.connect(out); }
  else lv.connect(out);
}

// ---------- 바닥 소리 ----------
function bedCave(B, light) {
  const { V, mix } = B, k = light ? 0.75 : 1, L = LEVEL.cave;
  // 낮은 굴 울림 (웅~): 갈색 잡음 → 210Hz 아래 → 숨 쉬듯 천천히 커졌다 작아짐
  const low = gn(L.low * k); wob(V, low.gain, L.low * k * 0.4, 0.12);
  line(src(V, BUF.brown, 0.8), flt('lowpass', 210, -3), flt('highpass', 38, -3), low, mix);
  // 서늘한 공기 (스~): 분홍 잡음 → 400~1400Hz 넓은 띠, 아주 작게
  const air = gn(L.air * k); wob(V, air.gain, L.air * k * 0.4, 0.1);
  line(src(V, BUF.pink, 1), flt('bandpass', 900, 0.5), air, mix);
  // 수정 사이로 스치는 바람 (휘~): 거르는 높이가 천천히 오르내림. 왔다 갔다 함
  if (!light) {
    const wf = flt('bandpass', 1500, 2.2), wind = gn(L.wind);
    wob(V, wf.frequency, 650, 0.07); wob(V, wind.gain, L.wind * 0.93, 0.09);
    line(src(V, BUF.pink, 1.02), wf, wind, mix);
  }
  // 먼 곳 졸졸 물 흐름 (먹먹하게, 좌우로 천천히 떠돎)
  trickle(V, mix, { f: 540, vol: L.water * (light ? 0.55 : 1), lp: 2300, pan: 0.6 });
}
function bedLake(B) {
  const { V, mix } = B, L = LEVEL.lake;
  // 깊은 호수 울림: 아주 낮고 넓게
  const deep = gn(L.deep); wob(V, deep.gain, L.deep * 0.4, 0.08);
  line(src(V, BUF.brown, 0.7), flt('lowpass', 150, -3), flt('highpass', 32, -3), deep, mix);
  // 물결 몸통 (철썩): 낮게 거른 분홍 잡음. 물결마다 크기 · 밝기가 오르내림 (lakeLaps가 미리 잡음)
  const bodyF = flt('lowpass', 240, 1.5), body = gn(0.12), bw = gn(L.wave);
  line(src(V, BUF.pink, 0.9), bodyF, body, bw, mix);
  // 물결 끝 쏴~: 밀려온 물이 자갈 사이로 빠질 때
  const fizz = gn(0), fw = gn(L.fizz);
  line(src(V, BUF.pink, 1.1), flt('bandpass', 2600, 0.9), flt('lowpass', 5500, -3), fizz, fw, mix);
  // 먼 꼴깍 물소리
  trickle(V, mix, { f: 330, vol: L.water, lp: 1500, pan: 0.5, gate: 0.6, hz: 18 });
  B.lap = { body, bodyF, fizz, next: V.t0 + rnd(0.3, 1.2) };
}
function bedLava(B) {
  const { V, mix } = B, L = LEVEL.lava;
  // 낮은 우르릉 (땅속 열기)
  const roar = gn(L.roar); wob(V, roar.gain, L.roar * 0.4, 0.1);
  line(src(V, BUF.brown, 0.6), flt('lowpass', 140, -3), flt('highpass', 30, -3), roar, mix);
  // 화로 불길 (후오~): 300Hz 둘레 넓은 띠, 천천히 + 빠르게 일렁임 (불꽃 흔들림)
  const fur = gn(L.fire); wob(V, fur.gain, L.fire * 0.4, 0.15); wob(V, fur.gain, L.fire * 0.25, 7);
  line(src(V, BUF.pink, 0.95), flt('bandpass', 320, 0.7), fur, mix);
  // 먼 곳 끓는 용암 (꿀렁꿀렁): 물 흐름과 같은 방법을 아주 낮고 느리게
  trickle(V, mix, { f: 150, q: 22, hz: 9, vol: L.boil, lp: 700, pan: 0.4, gate: 1.2 });
  // 열기 쉬익 (아주 작게, 지치지 않게 높은 곳은 깎음)
  const hiss = gn(L.hiss); wob(V, hiss.gain, L.hiss * 0.65, 0.2);
  line(src(V, BUF.pink, 1), flt('highpass', 5000, -3), flt('lowpass', 10000, -3), hiss, mix);
}
const BED_REV = [0.45, 0.5, 0.55, 0.3];
function makeBed(n, fin) {
  const V = C.voice({ bus: 'amb', life: LIFE, rev: BED_REV[n] == null ? 0.45 : BED_REV[n], vol: TUNE.bed[n] == null ? 1 : TUNE.bed[n] });
  if (!V) return null;
  const mix = gn(0); mix.connect(V.in);
  mix.gain.setValueAtTime(0, V.t0); mix.gain.setTargetAtTime(1, V.t0, Math.max(0.05, fin / 4));
  const B = { V, mix, floor: n, lap: null };
  if (n === 2) bedLake(B); else if (n === 3) bedLava(B); else bedCave(B, n === 0);
  return B;
}
// 호수 물결: 2~4초마다 하나씩 0.5초 앞까지 미리 잡음 (밀려옴 → 쏴 빠짐, 가끔 작은 물결이 하나 더)
function lakeLaps(t) {
  const L = S.bed && S.bed.lap; if (!L) return;
  if (L.next < t) L.next = t + 0.05;
  while (L.next < t + 0.5) {
    const a = L.next, s = rnd(0.4, 1), up = rnd(0.35, 0.65), g = L.body.gain, f = L.bodyF.frequency, z = L.fizz.gain;
    g.setTargetAtTime(0.12 + 0.55 * s, a, up / 2.5); g.setTargetAtTime(0.1, a + up, rnd(0.45, 0.8));
    f.setTargetAtTime(260 + 560 * s, a, up / 2.5); f.setTargetAtTime(230, a + up, 0.6);
    z.setTargetAtTime(s, a + up * 0.8, 0.1); z.setTargetAtTime(0, a + up * 0.8 + 0.22, rnd(0.35, 0.6));
    let end = a + up + 1.2;
    if (Math.random() < 0.35) { // 뒤따르는 작은 물결
      const b = a + up + rnd(0.5, 0.8), s2 = s * rnd(0.3, 0.55);
      g.setTargetAtTime(0.12 + 0.55 * s2, b, 0.12); g.setTargetAtTime(0.1, b + 0.3, 0.5);
      f.setTargetAtTime(260 + 560 * s2, b, 0.12); f.setTargetAtTime(230, b + 0.3, 0.5);
      end = b + 1;
    }
    L.next = Math.max(end, a + rnd(2, 4.2));
  }
}

// ---------- 무너짐 ----------
function makeFall() {
  const V = C.voice({ bus: 'amb', life: LIFE, rev: 0.35, vol: TUNE.collapse });
  if (!V) return null;
  const mix = gn(0); mix.connect(V.in); mix.gain.setValueAtTime(0, V.t0); mix.gain.setTargetAtTime(1, V.t0, 0.5);
  const L = LEVEL.fall;
  // 깊은 우르릉: 큰 덩어리가 천천히 밀리는 소리
  const deep = gn(L.deep); wob(V, deep.gain, L.deep * 0.5, 0.8);
  line(src(V, BUF.brown, 0.55), flt('lowpass', 105, -3), deep, mix);
  // 갈리는 소리: 230Hz 둘레, 빠르게 덜컥거림 (작은 스피커에도 들리게)
  const grind = gn(L.grind); wob(V, grind.gain, L.grind * 0.9, 9);
  line(src(V, BUF.pink, 0.8), flt('bandpass', 230, 1.1), grind, mix);
  // 위에서 흙이 흘러내리는 쏴~
  const sand = gn(L.sand); wob(V, sand.gain, L.sand * 0.85, 2);
  line(src(V, BUF.pink, 1.05), flt('bandpass', 1800, 0.8), sand, mix);
  return { V, mix };
}

// ---------- 자리 소리 (물 · 용암 · 버섯) ----------
function makeEmit(kind, x, y) {
  const V = C.voice({ bus: 'amb', at: { x, y }, life: LIFE, rev: kind === 'lava' ? 0.3 : 0.5, vol: TUNE.emit, key: 'amb.emit', max: 8 });
  if (!V) return null;
  const out = mono(0); out.connect(V.in); out.gain.setValueAtTime(0, V.t0); out.gain.setTargetAtTime(1, V.t0, 0.35);
  const h = hash(x, y, 3);
  if (kind === 'lava') {
    // 꿀렁꿀렁 끓음 + 낮은 우르릉
    trickle(V, out, { f: 120 + h * 50, q: 20, hz: 8, vol: LEVEL.emit.lava, lp: 900, gate: 1.5 });
    const r = gn(LEVEL.emit.lava * 0.17); wob(V, r.gain, LEVEL.emit.lava * 0.1, 0.3);
    line(src(V, BUF.brown, 0.7), flt('lowpass', 170, -3), r, out);
  } else if (kind === 'mushroom') {
    // 버섯 웅웅: 분홍 잡음을 아주 좁게 걸러 숨소리 같은 맑은 음 셋 (버섯마다 높이가 다름)
    const f = 260 + h * 220;
    for (const [r, v] of [[1, 1], [1.5, 0.55], [2.01, 0.3]]) {
      const bp = flt('bandpass', f * r, 45), g = gn(v * LEVEL.emit.mushroom);
      wob(V, g.gain, v * LEVEL.emit.mushroom * 0.95, 0.25);
      line(src(V, BUF.pink, rnd(0.95, 1.05)), bp, g, out);
    }
  } else if (kind === 'air') {
    // 산소 구역: 바위 틈에서 맑은 바람이 숨 쉬듯 나옴 (쉬이~ 하고 4초쯤마다 커졌다 작아짐) + 아주 작은 보글거림
    const br = gn(LEVEL.emit.air * 0.5), bp = flt('bandpass', 1300 + h * 500, 0.8);
    wob(V, br.gain, LEVEL.emit.air * 0.45, 0.25);
    line(src(V, BUF.pink, 1), bp, br, out);
    trickle(V, out, { f: 700 + h * 300, vol: LEVEL.emit.air * 0.2, lp: 3400, gate: 0.5, hz: 16 });
  } else {
    // 물 찰랑: 낮게 거른 잡음이 2초쯤마다 밝아지며 커졌다 작아짐 (한 흔들림으로 크기 · 밝기를 같이) + 쉬었다 나는 꼴깍
    const lap = gn(LEVEL.emit.water * 0.5), lf = flt('lowpass', 450, 2);
    const s = wob(V, lap.gain, LEVEL.emit.water * 0.45, 0.6), g2 = gn(220); s.connect(g2); g2.connect(lf.frequency);
    line(src(V, BUF.pink, 0.9), lf, lap, out);
    trickle(V, out, { f: 380 + h * 160, vol: LEVEL.emit.water * 0.5, lp: 2400, gate: 0.8, hz: 20 });
  }
  return { V, out, kind, x, y, g: -1, pan: 9 };
}
const near3 = [-1, -1, -1, -1, -1, -1], nearD = [0, 0, 0, 0, 0, 0];
function emitters(t, info) {
  const em = info.emitters, vs = info.views, M = Math.min(6, TUNE.emitMax | 0);
  for (let j = 0; j < M; j++) near3[j] = -1;
  if (em && em.length && vs && vs.length) {
    for (let i = 0; i < em.length; i++) { // 가장 가까운 M곳
      const e = em[i], d = vdist(e.x, e.y, vs); if (d > TUNE.emitNear) continue;
      for (let j = 0; j < M; j++) {
        if (near3[j] < 0 || d < nearD[j]) { for (let k = M - 1; k > j; k--) { near3[k] = near3[k - 1]; nearD[k] = nearD[k - 1]; } near3[j] = i; nearD[j] = d; break; }
      }
    }
  }
  // 고른 곳에 없는 소리는 끔
  for (let s = S.emit.length - 1; s >= 0; s--) {
    const q = S.emit[s]; let keep = false;
    for (let j = 0; j < M && !keep; j++) { const e = near3[j] >= 0 && em[near3[j]]; if (e && e.kind === q.kind && Math.abs(e.x - q.x) < 0.01 && Math.abs(e.y - q.y) < 0.01) keep = true; }
    if (!keep || q.V.end - t < 5) { q.V.stop(1.2); S.emit.splice(s, 1); }
  }
  // 새로 고른 곳은 켬, 있던 곳은 칸이 움직인 만큼 크기 · 좌우를 옮김
  for (let j = 0; j < M; j++) {
    if (near3[j] < 0) continue;
    const e = em[near3[j]]; let q = null;
    for (const z of S.emit) if (z.kind === e.kind && Math.abs(e.x - z.x) < 0.01 && Math.abs(e.y - z.y) < 0.01) { q = z; break; }
    if (!q) { q = makeEmit(e.kind, e.x, e.y); if (q) S.emit.push(q); continue; }
    const p = C.place(q.x, q.y);
    if (Math.abs(p.g - q.g) > 0.01 || Math.abs(p.pan - q.pan) > 0.01) { q.V.move(q.x, q.y, 0.25); q.g = p.g; q.pan = p.pan; }
  }
}
function emitOff(f) { for (const q of S.emit) q.V.stop(f); S.emit.length = 0; }

// ---------- 짧은 소리들 ----------
function shot(o, at, far) { // 가끔 소리 목소리. at이 없으면(칸을 모름) 가운데 근처에서 작게
  o.bus = 'amb'; o.at = at || null;
  if (!at) { o.pan = rnd(-0.5, 0.5); if (far) o.vol = (o.vol == null ? 1 : o.vol) * 0.5; }
  const V = C.voice(o); if (V) { recent[ri] = V; ri = (ri + 1) % recent.length; } return V;
}
const P = { x: 0, y: 0 }; // 자리 (C.voice가 바로 읽고 버리므로 하나를 돌려 씀)
// 칸 하나를 골라 그 안(inside 확률) 또는 테두리 바깥 o0~o1m 아무 데
function spot(info, inside, o0, o1) {
  const vs = info.views; if (!vs || !vs.length) return null;
  const v = vs[(Math.random() * vs.length) | 0]; let x, y;
  if (Math.random() < inside) { x = rnd(v.x0, v.x1); y = rnd(v.y0, v.y1); }
  else {
    const r = rnd(o0, o1), w = v.x1 - v.x0, h = v.y1 - v.y0, s = Math.random() * 2 * (w + h);
    if (s < w) { x = v.x0 + s; y = v.y0 - r; } else if (s < w + h) { x = v.x1 + r; y = v.y0 + s - w; }
    else if (s < 2 * w + h) { x = v.x0 + s - w - h; y = v.y1 + r; } else { x = v.x0 - r; y = v.y0 + s - 2 * w - h; }
  }
  const cv = info.cave; if (cv && cv.w) { x = clamp(x, 0.5, cv.w - 0.5); y = clamp(y, 0.5, cv.h - 0.5); }
  P.x = x; P.y = y; return P;
}
// 그 종류 자리 소리가 칸 가까이 있으면 그 둘레, 없으면 아무 데
function spotNear(info, kind, inside, o0, o1) {
  const em = info.emitters, vs = info.views;
  if (em && vs && vs.length) {
    let best = null, bd = 9;
    for (let i = 0; i < em.length; i++) { const e = em[i]; if (e.kind !== kind) continue; const d = vdist(e.x, e.y, vs); if (d < bd) { bd = d; best = e; } }
    if (best && Math.random() < 0.7) { P.x = best.x + rnd(-1.5, 1.5); P.y = best.y + rnd(-0.3, 0.2); return P; }
  }
  return spot(info, inside, o0, o1);
}
// 칸들까지 가장 가까운 거리 (m, 안이면 0)
function vdist(x, y, vs) {
  let m = Infinity;
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i], dx = x < v.x0 ? v.x0 - x : x > v.x1 ? x - v.x1 : 0, dy = y < v.y0 ? v.y0 - y : y > v.y1 ? y - v.y1 : 0;
    const d = dx && dy ? Math.hypot(dx, dy) : dx + dy; if (d < m) m = d;
  }
  return m;
}

// 물방울 '퐁'. style: plink(맑게 내려감, 수정 동굴) · bloop(뽀록 올라감, 물웅덩이) · sizzle(뜨거운 돌에 치익)
function dripSound(at, tOff, f0, k, style, far) {
  const V = shot({ t: tOff, vol: 0.28 * k * TUNE.drip, rev: far ? 0.9 : 0.7, key: 'amb.drip', max: 8, life: 0.45 }, at, far);
  if (!V) return;
  f0 = C.vary(f0, 30);
  if (style === 'sizzle') {
    C.noise(V, { color: 'white', filter: 'bandpass', f: rnd(4200, 6500), q: 1.2, a: 0.004, d: rnd(0.16, 0.28), vol: 0.07 });
    C.tone(V, { f: f0, f1: f0 * 0.75, d: 0.035, vol: 0.03 });
    return;
  }
  C.noise(V, { color: 'white', filter: 'highpass', f: 3500, a: 0.0005, d: 0.008, vol: 0.04 }); // 닿는 순간 '톡'
  if (style === 'bloop') C.tone(V, { f: f0 * 0.55, f1: f0 * 1.05, slide: 0.045, a: 0.002, d: 0.11, vol: 0.15 });
  else C.tone(V, { f: f0, f1: f0 * 0.6, slide: 0.075, a: 0.0015, d: 0.17, vol: 0.14 });
  C.tone(V, { f: f0 * 2.03, f1: f0 * 1.4, slide: 0.03, a: 0.001, d: 0.045, vol: 0.028 }); // 반짝이는 윗소리
  if (Math.random() < 0.35) { const g = f0 * rnd(1.2, 1.45); C.tone(V, { at: rnd(0.05, 0.09), f: g, f1: g * 0.7, slide: 0.05, a: 0.002, d: 0.08, vol: 0.04 }); } // 튄 물방울 하나 더
}
function dripStyle(floor, h) { return floor === 3 ? 'sizzle' : floor === 2 ? (h < 0.7 ? 'bloop' : 'plink') : h < 0.28 ? 'bloop' : 'plink'; }
function dripHz(floor, h) { return floor === 2 ? 700 + h * 700 : 1150 + h * 1300; }

// 그림과 맞춘 물방울: drawDrips와 같은 식. u = (clock + off) % every 가 0.7 + √(2·높이/14)를 넘는 순간 (d.x, d.floor)에서 튐
function syncDrips(t, info) {
  const ds = info.drips, vs = info.views; if (!vs || !vs.length) return;
  const clock = info.clock == null ? t : info.clock, look = TUNE.ahead + S.lat, near = TUNE.dripNear;
  for (let i = 0; i < ds.length; i++) {
    const d = ds[i], hit = 0.7 + Math.sqrt(2 * (d.floor - d.y) / 14);
    if (!(hit < d.every)) continue; // 다 떨어지기 전에 다시 맺힘 (그림에서도 안 튐)
    let w = hit - (clock + d.off) % d.every; if (w < 0) w += d.every;
    if (w > look) continue;
    const tS = clock + w, prev = done.get(d);
    if (prev !== undefined && Math.abs(prev - tS) < 0.05) continue; // 이미 잡음
    const dist = vdist(d.x, d.floor, vs); if (dist > near) continue;
    if (S.tokens < (dist > 0 ? 2 : 1)) continue; // 칸 안 물방울을 먼저 (바깥 것은 표가 넉넉할 때만)
    done.set(d, tS);
    const aT = t + w - S.lat; if (aT < t - 0.03) continue; // 너무 늦음
    S.tokens -= 1;
    const h = hash(d.x, d.y, 1), fl = S.floor, k = clamp(0.55 + (d.floor - d.y) / 14, 0.55, 1);
    P.x = d.x; P.y = d.floor;
    dripSound(P, Math.max(0, aT - t), dripHz(fl, h), k, dripStyle(fl, hash(d.x, d.y, 2)), false);
    if (amb.onDrip) amb.onDrip(tS, Math.max(t, aT), d);
  }
}

// 큰 수정 노래: 유리잔을 문지른 듯 천천히 커졌다 사라지는 높은 음 (살짝 어긋난 두 음이 일렁임)
function shimmer(at, h) {
  const V = shot({ vol: 0.5 * TUNE.shimmer, rev: 0.7, key: 'amb.shim', max: 1, life: 4.6 }, at, false);
  if (!V) return;
  const f = SHIM_HZ[Math.floor(h * SHIM_HZ.length) % SHIM_HZ.length];
  C.tone(V, { f, a: 0.9, d: 3.6, vol: 0.03 });
  C.tone(V, { f: f * 1.0042, a: 1.2, d: 3.9, vol: 0.022 });
  C.tone(V, { f: f * 2.756, a: 0.6, d: 2.2, vol: 0.007 });
}
function crystalTick(t, info) {
  const cs = info.crystals, vs = info.views;
  if (!(TUNE.shimmer > 0) || !cs || !cs.length || !vs || !vs.length) return;
  if (t < S.shimAt) return;
  S.shimAt = t + TUNE.shimmerEvery * rnd(0.6, 1.4);
  let pickC = null, n = 0; // 칸 안의 큰 수정 중 아무거나 하나 (하나씩 세며 고름)
  for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (c.big < 1.1 || vdist(c.x, c.y, vs) > 0) continue; n++; if (Math.random() * n < 1) pickC = c; }
  if (pickC) { P.x = pickC.x; P.y = pickC.y; shimmer(P, hash(pickC.x, pickC.y, 5)); }
}

const FIRE = {
  // 먼 물방울 (칸 바깥 2~9m, 먹먹하게)
  drip(info) { const at = spot(info, 0, 2, 9), h = Math.random(); dripSound(at, 0.02, dripHz(S.floor, h), rnd(0.45, 0.8), dripStyle(S.floor, Math.random()), true); },
  // 자갈 구름: 작은 돌 2~5개가 또르르 (튈수록 간격이 좁아짐). 그림에 없는 소리라 대개 칸 바깥에서
  pebble(info) { pebbles(spot(info, 0.1, 1, 7), 2 + Math.floor(Math.random() * 4), 0.4); },
  // 아주 가끔 먼 우르릉 (낙석 예고와 헷갈리지 않게 길고 부드럽고 작게)
  rumble() {
    const V = shot({ vol: 0.3 * TUNE.shots, rev: 0.6, key: 'amb.rum', max: 1, life: 6.5 }, null, false); if (!V) return;
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 80, f1: 150, slide: 2, a: 1.6, d: 5.5, vol: 0.4 });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 170, q: 0.9, a: 1.8, d: 5, vol: 0.05 });
  },
  // 먼 수정 종소리: 맑은 쇳소리 1~3개 (먼 곳이라 먹먹하고 울림 많게)
  chime(info) {
    const V = shot({ vol: 0.45 * TUNE.shots, rev: 0.85, key: 'amb.os', max: 6, life: 3.4 }, spot(info, 0.1, 3, 8), true); if (!V) return;
    const n = 1 + Math.floor(Math.random() * 3); let tt = 0;
    for (let i = 0; i < n; i++) { C.fm(V, { at: tt, f: pick(CHIME_HZ), ratio: 3.51, index: 0.9, index1: 0.05, a: 0.003, d: rnd(1.4, 2.3), vol: 0.05 * (1 - i * 0.22) }); tt += rnd(0.1, 0.24); }
  },
  // 물거품: 낮은 데서 보글 올라와 퐁 (1~4개)
  bubble(info) {
    const V = shot({ vol: 0.4 * TUNE.shots, rev: 0.6, key: 'amb.os', max: 6, life: 1.6 }, spotNear(info, 'water', 0.5, 1, 6), true); if (!V) return;
    const n = 1 + Math.floor(Math.random() * 4); let tt = 0;
    for (let i = 0; i < n; i++) { const f = rnd(260, 700); C.tone(V, { at: tt, f, f1: f * rnd(1.6, 2.4), slide: rnd(0.04, 0.08), a: 0.003, d: rnd(0.07, 0.12), vol: 0.1 * rnd(0.6, 1) }); tt += rnd(0.06, 0.3); }
    C.noise(V, { at: tt, color: 'pink', filter: 'lowpass', f: 900, d: 0.05, vol: 0.04 });
  },
  // 포자 반짝: 아주 작은 높은 음 2~4개가 흩어짐
  spore(info) {
    const V = shot({ vol: 0.4 * TUNE.shots, rev: 0.85, key: 'amb.os', max: 6, life: 2 }, spotNear(info, 'mushroom', 0.7, 1, 5), true); if (!V) return;
    const n = 2 + Math.floor(Math.random() * 3); let tt = 0;
    for (let i = 0; i < n; i++) { const f = pick(SPORE_HZ); C.tone(V, { at: tt, f, a: 0.02, d: rnd(0.5, 0.9), vol: 0.035 }); C.tone(V, { at: tt, f: f * 3.01, a: 0.005, d: 0.2, vol: 0.006 }); tt += rnd(0.08, 0.26); }
  },
  // 귀뚜라미: 높은 음이 빠르게 떨리는 '찌르르' 2~4번
  cricket(info) {
    const n = 2 + Math.floor(Math.random() * 3), len = rnd(0.22, 0.45), gap = rnd(0.35, 0.7), dur = n * (len + gap);
    const V = shot({ vol: 0.3 * TUNE.shots, rev: 0.4, key: 'amb.os', max: 6, life: dur + 0.3 }, spot(info, 0.2, 2, 8), true); if (!V) return;
    const t0 = V.t0, car = ac.createOscillator(), am = ac.createOscillator(), amG = gn(0.5), g = gn(0.5), e = gn(0);
    car.frequency.value = rnd(4300, 5200); am.frequency.value = rnd(24, 34);
    am.connect(amG); amG.connect(g.gain); car.connect(g); g.connect(e); e.connect(V.in);
    for (let i = 0; i < n; i++) { const a = t0 + i * (len + gap), v = 0.05 * rnd(0.6, 1); e.gain.setValueAtTime(0, a); e.gain.linearRampToValueAtTime(v, a + 0.03); e.gain.setValueAtTime(v, a + len - 0.04); e.gain.linearRampToValueAtTime(0, a + len); }
    car.start(t0); am.start(t0); car.stop(t0 + dur + 0.05); am.stop(t0 + dur + 0.05); V.srcs.push(car, am);
  },
  // 먼 박쥐: 작게 '찍찍' 2~4번 (박쥐 떼 위험 소리와 헷갈리지 않게 멀고 드물게)
  bat(info) {
    const V = shot({ vol: 0.4 * TUNE.shots, rev: 0.55, key: 'amb.os', max: 6, life: 1.2 }, spot(info, 0, 3, 7), true); if (!V) return;
    const n = 2 + Math.floor(Math.random() * 3); let tt = 0;
    for (let i = 0; i < n; i++) { const f = rnd(2800, 4000); C.tone(V, { at: tt, f, f1: f * 0.72, slide: 0.03, a: 0.003, d: 0.045, vol: 0.05, vib: [70, 90] }); tt += rnd(0.07, 0.16); }
  },
  // 용암 거품: 낮게 부풀다 '폭' (1~2개)
  pop(info) {
    const V = shot({ vol: 0.12 * TUNE.shots, rev: 0.3, key: 'amb.os', max: 6, life: 1 }, spotNear(info, 'lava', 0.4, 1, 6), true); if (!V) return;
    const post = gn(0.35), dr = C.drive(V, 0.15, post); post.connect(V.in); // 부푸는 소리만 살짝 찌그러뜨려 작은 스피커에도 들리게
    const n = 1 + (Math.random() < 0.35 ? 1 : 0); let tt = 0;
    for (let i = 0; i < n; i++) {
      const f = rnd(80, 140), p = tt + 0.09;
      C.tone(V, { at: tt, f, f1: f * 1.7, slide: 0.09, a: 0.03, d: 0.13, vol: 0.25, to: dr });                                  // 부풂
      C.noise(V, { at: p, color: 'white', filter: 'bandpass', f: rnd(650, 1100), q: 1.6, a: 0.002, d: 0.06, vol: 0.2 });         // 폭
      C.noise(V, { at: p, color: 'brown', filter: 'lowpass', f: 500, d: 0.12, vol: 0.3 });                                       // 몸통
      if (Math.random() < 0.6) C.noise(V, { at: p + rnd(0.03, 0.09), color: 'white', filter: 'highpass', f: 2500, a: 0.001, d: 0.012, vol: 0.06 }); // 튄 방울
      tt += rnd(0.15, 0.35);
    }
  },
  // 불똥 탁탁: 잡음 하나를 아주 짧게 여러 번 열었다 닫음 (작은 딱딱 소리 5~13번)
  crackle(info) {
    const n = 5 + Math.floor(Math.random() * 9), dur = rnd(0.3, 1.1);
    const V = shot({ vol: 0.35 * TUNE.shots, rev: 0.25, key: 'amb.os', max: 6, life: dur * 1.8 + 0.3 }, spotNear(info, 'lava', 0.5, 1, 5), true); if (!V) return;
    const s = ac.createBufferSource(), hp = flt('highpass', rnd(1800, 3500), -3), g = gn(0);
    s.buffer = C.nb.white; s.loop = true; line(s, hp, g, V.in);
    let tt = V.t0 + 0.01;
    for (let i = 0; i < n; i++) { const v = 0.12 * rnd(0.25, 1); g.gain.setValueAtTime(v, tt); g.gain.setTargetAtTime(0, tt + 0.0004, rnd(0.0015, 0.004)); tt += rnd(0.012, dur / n * 1.7); }
    s.start(V.t0, rnd(0, 1.5)); s.stop(tt + 0.05); V.srcs.push(s);
  },
  // 김 쉬익: 바위 틈에서 뜨거운 김이 잠깐
  steam(info) {
    const hold = rnd(0.3, 1);
    const V = shot({ vol: 0.3 * TUNE.shots, rev: 0.35, key: 'amb.os', max: 6, life: hold + 1.4 }, spot(info, 0.4, 1, 6), true); if (!V) return;
    C.noise(V, { color: 'white', filter: 'bandpass', f: rnd(3500, 5500), f1: rnd(2400, 3300), slide: hold + 0.6, q: 0.8, a: 0.12, hold, d: hold + 0.9, vol: 0.1 });
    C.noise(V, { color: 'white', filter: 'highpass', f: 7000, a: 0.06, hold: hold * 0.7, d: hold + 0.5, vol: 0.025 });
  },
  // 먼 쿵: 어딘가 큰 바위가 내려앉음 (낮고 먹먹하게)
  thud(info) {
    const V = shot({ vol: 0.14 * TUNE.shots, rev: 0.55, key: 'amb.os', max: 6, life: 2.4 }, spot(info, 0, 5, 12), true); if (!V) return;
    C.tone(V, { f: rnd(48, 62), f1: 34, d: 0.9, a: 0.008, vol: 0.35 });
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 280, f1: 90, d: 0.8, a: 0.005, vol: 0.45 });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 170, q: 1, d: 0.45, vol: 0.1 });
  },
  // 무너지는 동안: 돌 부스러기가 후드득
  debris(info) { pebbles(spot(info, 0.6, 1, 5), 3 + Math.floor(Math.random() * 4), 0.75, true); },
  // 무너지는 동안: 바위가 쩍 갈라짐 (멀리)
  crack(info) {
    const V = shot({ vol: 0.22 * TUNE.collapse, rev: 0.5, key: 'amb.os', max: 6, life: 2 }, spot(info, 0, 3, 9), false); if (!V) return;
    C.noise(V, { color: 'white', filter: 'bandpass', f: rnd(700, 1200), q: 0.9, a: 0.002, d: 0.18, vol: 0.2 });
    C.noise(V, { at: 0.02, color: 'brown', filter: 'lowpass', f: 300, f1: 80, a: 0.01, d: 1.1, vol: 0.5 });
    C.tone(V, { at: 0.02, f: rnd(45, 60), f1: 32, a: 0.01, d: 0.9, vol: 0.3 });
  },
};
// 작은 돌 n개가 또르르 (heavy면 낮고 굵게)
function pebbles(at, n, vol, heavy) {
  const V = shot({ vol: vol * TUNE.shots, rev: 0.55, key: 'amb.os', max: 6, life: 1.8 }, at, true); if (!V) return;
  let tt = 0, gap = rnd(0.09, 0.2);
  for (let i = 0; i < n; i++) {
    const f = heavy ? rnd(900, 2400) : rnd(1800, 4200), v = (1 - i / (n + 1) * 0.6) * rnd(0.6, 1);
    C.noise(V, { at: tt, color: 'white', filter: 'bandpass', f, q: 4, a: 0.0008, d: rnd(0.02, 0.05), vol: 0.13 * v });
    if (i === 0) C.tone(V, { at: tt, f: heavy ? rnd(260, 420) : rnd(500, 900), f1: heavy ? 180 : 420, d: 0.05, vol: 0.05 });
    tt += gap * rnd(0.7, 1.3); gap *= heavy ? 0.95 : 0.8;
  }
}
function runShots(tab, t, info) {
  for (const k in tab) {
    const m = tab[k] / Math.max(0.05, TUNE.often), n = S.next[k];
    if (n === undefined || n < t - 5) { S.next[k] = t + m * rnd(0.25, 1); continue; } // 처음 · 오래 멈췄다 다시
    if (t < n) continue;
    S.next[k] = t + m * rnd(0.45, 1.55);
    if (TUNE.shots > 0 && FIRE[k]) FIRE[k](info);
  }
}

// ---------- 켜고 끄기 ----------
function bedUp(t) {
  if (S.bed) { const g = S.bed.mix.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1, t, 0.5); }
  else S.bed = makeBed(S.floor, 1.6);
}
function bedDown(t) {
  S.offAt = t;
  if (S.bed) { const g = S.bed.mix.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.5); }
  fallSet(false); emitOff(1.2);
}
function fallSet(on) {
  if (on === S.fallOn) return; S.fallOn = on;
  if (on) { S.fall = makeFall(); S.next.debris = undefined; S.next.crack = undefined; }
  else if (S.fall) { S.fall.V.stop(2.5); S.fall = null; }
}

const EMPTY = { floor: 0, views: [], drips: [], crystals: [], active: false };
export const amb = {
  onDrip: null, // 검사용: 그림과 맞춘 물방울을 잡을 때마다 (튀는 그림 시각, 소리 시각, 물방울) 으로 불림
  update(t, info) {
    if (!C.ready()) return;
    if (made < MAKE.length) { MAKE[made++](); return; }
    if (t == null) t = C.now();
    info = info || EMPTY;
    const f = info.floor | 0;
    if (f !== S.seen) { S.seen = f; if (f !== S.floor || !S.bed) amb.setFloor(f); }
    const dt = clamp(t - S.last, 0, 0.25); S.last = t;
    const active = info.active !== false;
    if (active !== S.on) { S.on = active; if (active) bedUp(t); else bedDown(t); }
    if (!active) { if (S.bed && t - S.offAt > 8) { S.bed.V.stop(0.3); S.bed = null; } return; }
    if (!!info.collapse !== S.fallOn) fallSet(!!info.collapse);
    // 매 장면: 그림과 맞춘 물방울
    S.tokens = Math.min(2, S.tokens + dt * TUNE.dripRate); // 한꺼번에는 2개까지
    if (info.drips && info.drips.length) syncDrips(t, info);
    // 나머지는 0.1초마다
    if (t < S.tick && S.tick - t < 1) return;
    S.tick = t + 0.1;
    const o = ac.outputLatency; S.lat = o > 0 ? clamp(o + 0.012 - 0.03, 0, 0.25) : 0; // 소리가 스피커까지 늦는 만큼 당김 (압축 둘이 0.012초 늦춤, 그림도 한 장면쯤 늦으니 0.03초 빼고)
    if (!S.bed || S.bed.V.end - t < 60) { const old = S.bed; S.bed = makeBed(S.floor, old ? 3 : 1.6); if (old) old.V.stop(3); } // 다 되어 가거나 누가 끊었으면 새로
    if (S.fall && S.fall.V.end - t < 60) { const old = S.fall; S.fall = makeFall(); old.V.stop(2); }
    lakeLaps(t);
    runShots(SHOTS[S.floor] || SHOTS[1], t, info);
    if (S.fallOn) runShots(SHOTS_FALL, t, info);
    crystalTick(t, info);
    emitters(t, info);
  },
  // 층 바꾸기: 바닥 소리를 엇갈려 바꾸고 가끔 소리 시계를 새로
  setFloor(n) {
    n = n | 0;
    if (made < MAKE.length) { S.floor = n; return; }
    if (n === S.floor && S.bed) return;
    S.floor = n; S.next = {}; S.shimAt = 0;
    const old = S.bed; S.bed = null;
    if (old) old.V.stop(TUNE.fade);
    if (S.on) S.bed = makeBed(n, TUNE.fade);
    emitOff(TUNE.fade * 0.6);
  },
  // 모두 천천히 끔. 그 뒤에 update가 active로 오면 다시 켜짐
  stop() {
    if (made < MAKE.length) return;
    const t = C.now();
    if (S.bed) { S.bed.V.stop(1.2); S.bed = null; }
    if (S.fall) { S.fall.V.stop(1.2); S.fall = null; } S.fallOn = false;
    emitOff(0.8);
    for (let i = 0; i < recent.length; i++) { const V = recent[i]; if (V && V.end > t) V.stop(0.2); recent[i] = null; }
    S.on = false; S.seen = null; S.next = {};
  },
};
