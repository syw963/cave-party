// 효과음 2 (8단계): 나중 단계(도구 · 2~3층 위험 · 붕괴 · 투표 · 층 이동 · 대기실)가 쓸 소리를 미리 만들어 둠.
// 지금 1층에서 나는 소리(뛰기 · 착지 · 보석 · 낙석 등)는 effects.js에 있어요. 여기는 아직 없는 일들의 소리예요.
//
// 쓰는 법: import { fx2 } from './sound/effects2.js';  fx2.이름(p, ...)
//   p = 소리가 나는 곳 { x, y } (동굴 좌표 m, y는 아래로 커짐). 화면 전체에 나는 소리(투표 · 층 · 대기실)는 null.
//   소리를 켜기 전에 불러도 괜찮아요 (아무것도 안 함). 매번 높이 · 걸러내기 · 박자가 조금씩 달라서 같은 소리가 되풀이돼도 덜 지겨워요.
//
// [도구]
//   pickSwing(p)            곡괭이로 금 간 바위를 칠 때. 부수는 1.5초 동안 0.35초마다 불러요 (이어 칠수록 금 가는 소리가 커짐)
//   rockBreak(p)            바위가 부서져 길이 열릴 때 (와르르 + 반짝)
//   flash(p)                큰 등불 3초 섬광을 터뜨릴 때
//   flashReady(p)           섬광이 다시 찼을 때 (10초마다, 작게 띠링)
//   hookThrow(p)            갈고리 밧줄을 던질 때 (p = 던지는 사람)
//   hookCatch(p)            갈고리가 천장 고리에 걸렸을 때 (p = 고리 자리)
//   hookMiss(p)             갈고리가 못 걸고 떨어질 때 (p = 떨어지는 자리)
//   shieldUp(p)             방패를 머리 위로 들 때
//   shieldDown(p)           방패를 내릴 때
//   shieldBlock(p)          방패가 낙석이나 용암을 막았을 때
// [2층 버섯 호수]
//   crumbleWarn(p)          밟은 바닥이 꺼지기 0.6초 전 (금 가는 소리)
//   crumble(p)              바닥이 꺼져 떨어질 때
//   crumbleBack(p)          꺼졌던 바닥이 다시 생길 때 (돌이 갈리며 맞물림, 작게)
//   bats(p, k)              박쥐 떼가 날 때. 한 번에 1.2초쯤이라 떼가 있는 동안 1.2초마다 다시 불러요 (앞뒤가 겹쳐 이어짐). k = 세기 0~1
//   batSteal(p)             박쥐가 보석을 채 갈 때
//   batScatter(p)           빛(섬광)에 박쥐 떼가 흩어질 때
//   bubble(p)               호수 거품 (가끔, 여기저기서)
//   splash(p, v)            무엇이 물에 빠질 때. v = 빠르기 (m/s, 14쯤이면 가장 큼)
// [3층 용암굴]
//   lavaWarn(p)             용암이 솟기 1초 전 (틈이 빛날 때). 끝나는 때에 lavaBurst를 부르면 이어져요
//   lavaBurst(p)            4m 불기둥이 솟을 때 (1.2초)
//   lavaHit(p)              누가 용암에 닿았을 때 (치익 + 앗 뜨거 + 튕겨 나감)
//   lavaBubble(p)           용암 웅덩이 거품
// [붕괴 (기름이 0)]
//   collapseStart(null)     붕괴가 시작될 때 (2.5초, 음악을 잠깐 줄임)
//   collapseDebris(p)       붕괴 구역 끝에서 돌이 쏟아짐. 0.3초마다 불러요 (p = 구역 끝 가운데쯤, 좌우로 조금씩 흩어 냄)
// [투표 (층을 마친 뒤 15초)]
//   voteOpen(null)          투표 시작
//   voteTick(null, k)       마지막 5초 째깍 (1초마다). k = 급함 0~1 (5초 남음 0 → 1초 남음 1)
//   voteCast(null, down)    누가 골랐을 때. down = true "더 내려간다"(내려가는 둥-둠) / false "올라간다"(올라가는 띠-링)
//   voteResult(null, down)  결과. down = 용감하게 내려가는 가락, 아니면 안도하며 올라가는 가락 (1.5초, 음악을 잠깐 줄임)
// [층 · 대기실]
//   floorEnter(null, n)     n층에 들어설 때 (1 수정 반짝 · 2 물빛 신비 · 3 불길한 용암, 2초, 음악을 잠깐 줄임)
//   toolPick(null, tool)    대기실에서 도구를 고를 때. tool = 'pick' | 'lamp' | 'hook' | 'shield'
//   countdown(null, n)      3 · 2 · 1 (n = 3, 2, 1: 도 · 레 · 미), 출발 (n = 0: 밝은 화음)
import * as C from './core.js';

const { rnd, vary, pick, mtof } = C;
const cl = (v) => Math.max(0, Math.min(1, v));
const cf = (f) => Math.max(10, Math.min(20000, f));
const near = (p, dx, dy) => (p ? { x: p.x + rnd(-dx, dx), y: p.y + rnd(-dy, dy) } : null);

// ---------- 이 파일에서만 쓰는 작은 악기 ----------
// 목소리 만들기 (효과음 버스)
function vo(p, o) { return C.voice(Object.assign({ bus: 'sfx', at: p || null }, o)); }
// 크기 조절 마디
function amp(V, v, to) { const g = C.audio().createGain(); g.gain.value = v; g.connect(to || V.in); return g; }
// 목소리 안에서 좌우를 따로 줌 (박쥐 떼를 넓게 퍼뜨리거나, 멀어지며 한쪽으로 빠질 때). a → b로 d초에 걸쳐 움직임
function panTo(V, a, b, d, to) {
  const ac = C.audio(), dest = to || V.in;
  if (!ac.createStereoPanner) return dest;
  const p = ac.createStereoPanner();
  p.pan.setValueAtTime(a, V.t0); if (b != null) p.pan.linearRampToValueAtTime(b, V.t0 + (d || 1));
  p.connect(dest); return p;
}
// 크기를 빠르게 출렁이게 함 (휘휘 돌리는 소리, 불꽃 펄럭임, 땅 흔들림). 돌려준 마디에 악기를 연결해요
// { f, f1(끝 빠르기), d, depth 0~1, type, at, inv(톱니를 뒤집어 '확 커졌다 줄어드는' 모양) }
function am(V, o) {
  const ac = C.audio(), t = V.t0 + (o.at || 0), d = o.d || 1, depth = o.depth == null ? 1 : o.depth;
  const g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
  g.gain.value = 1 - depth / 2; l.type = o.type || 'sine';
  l.frequency.setValueAtTime(o.f, t); if (o.f1) l.frequency.exponentialRampToValueAtTime(o.f1, t + d);
  lg.gain.value = (depth / 2) * (o.inv ? -1 : 1);
  l.connect(lg); lg.connect(g.gain); l.start(t); l.stop(t + d + 0.05); V.srcs.push(l);
  g.connect(o.to || V.in); return g;
}
// 잡음 하나로 여러 번 톡톡 (자갈 · 돌 조각 · 날갯짓 · 불똥). 악기 하나로 수십 번 낼 수 있어서 가벼워요
// list: [{ t, v(크기), f(거르는 높이, 매번 바뀜), tau(줄어드는 빠르기), atk }]
function grains(V, o) {
  if (!o.list.length) return null;
  const ac = C.audio(), t0 = V.t0 + (o.at || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = C.nb[o.color || 'white']; s.loop = true; s.playbackRate.value = o.rate || 1;
  f.type = o.filter || 'bandpass'; f.Q.value = o.q == null ? 1.5 : o.q;
  const L = o.list.slice().sort((a, b) => a.t - b.t);
  f.frequency.setValueAtTime(cf(L[0].f || o.f || 1000), t0); g.gain.setValueAtTime(0, t0);
  let end = t0;
  for (const e of L) {
    const t = t0 + Math.max(0, e.t), atk = e.atk || o.atk || 0.0012, tau = e.tau || o.tau || 0.02;
    if (e.f) f.frequency.setValueAtTime(cf(e.f), t);
    g.gain.setTargetAtTime(e.v, t, atk); g.gain.setTargetAtTime(0, t + atk * 3, tau);
    end = Math.max(end, t + atk * 3 + tau * 7);
  }
  s.connect(f); f.connect(g); g.connect(o.to || V.in); s.start(t0, Math.random() * 1.5); s.stop(end + 0.05); V.srcs.push(s);
  return { s, f, g };
}
// 음 하나로 여러 번 삑삑 (박쥐 울음 · 거품 · 물방울 · 짧은 가락). 겹치지 않게 순서대로 줘야 해요
// list: [{ t, f, f1(미끄러짐), d, v, a(올라가는 빠르기), hold(줄기 시작까지), tau(줄어드는 빠르기) }]
function chirps(V, o) {
  if (!o.list.length) return null;
  const ac = C.audio(), t0 = V.t0 + (o.at || 0), os = ac.createOscillator(), g = ac.createGain();
  if (o.wave) os.setPeriodicWave(o.wave); else os.type = o.type || 'sine';
  if (o.detune) os.detune.value = o.detune;
  const L = o.list.slice().sort((a, b) => a.t - b.t);
  os.frequency.setValueAtTime(cf(L[0].f), t0); g.gain.setValueAtTime(0, t0);
  let end = t0;
  for (const e of L) {
    const t = t0 + e.t, d = e.d || 0.08, atk = e.a || 0.002, hold = Math.max(atk * 3, e.hold == null ? d * 0.5 : e.hold), tau = e.tau || d * 0.2;
    os.frequency.setValueAtTime(cf(e.f), t);
    if (e.f1) os.frequency.exponentialRampToValueAtTime(cf(e.f1), t + d);
    g.gain.setTargetAtTime(e.v, t, atk); g.gain.setTargetAtTime(0, t + hold, tau);
    end = Math.max(end, t + hold + tau * 7);
  }
  if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(os.detune); l.start(t0); l.stop(end + 0.05); V.srcs.push(l); }
  os.connect(g); g.connect(o.to || V.in); os.start(t0); os.stop(end + 0.05); V.srcs.push(os);
  return { os, g };
}
// 다시 치는 쇳소리 (FM): 튕길 때마다 다시 울림 (갈고리가 바닥에 짤그랑, 찰칵-칭). 악기 둘로 여러 번
// { f, ratio, index, bright(밝음이 줄어드는 빠르기 비율), list: [{ t, v, tau, df(높이 배수), i(세기 배수) }] }
function ring(V, o) {
  if (!o.list.length) return null;
  const ac = C.audio(), t0 = V.t0 + (o.at || 0), car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  const f = o.f, r = o.ratio || 2, I = (o.index == null ? 2 : o.index) * f;
  car.frequency.setValueAtTime(cf(f), t0); mod.frequency.setValueAtTime(cf(f * r), t0);
  mg.gain.setValueAtTime(0, t0); g.gain.setValueAtTime(0, t0);
  let end = t0;
  for (const e of o.list.slice().sort((a, b) => a.t - b.t)) {
    const t = t0 + e.t, tau = e.tau || o.tau || 0.08;
    if (e.df) { car.frequency.setValueAtTime(cf(f * e.df), t); mod.frequency.setValueAtTime(cf(f * e.df * r), t); }
    g.gain.setTargetAtTime(e.v, t, 0.0008); g.gain.setTargetAtTime(0, t + 0.003, tau);
    mg.gain.setTargetAtTime(I * (e.i == null ? 1 : e.i), t, 0.0008); mg.gain.setTargetAtTime(I * 0.04, t + 0.003, tau * (o.bright || 0.45));
    end = Math.max(end, t + tau * 7);
  }
  mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(o.to || V.in);
  car.start(t0); mod.start(t0); car.stop(end + 0.05); mod.stop(end + 0.05); V.srcs.push(car, mod);
  return { car, mod, g };
}
// 나무 채로 친 음 (마림바 비슷, 투표 · 대기실 소리)
function mallet(V, f, at, vol, d, to) { return C.fm(V, { f, ratio: 4, index: 1.3, index1: 0.02, bright: 0.12, a: 0.0015, d: d || 0.4, vol, at, to }); }
// 맑은 종 (수정 · 반짝임)
function bell(V, f, at, vol, d, to) { return C.fm(V, { f, ratio: 3.5, index: 1.1, index1: 0.04, bright: 0.5, a: 0.001, d: d || 0.8, vol, at, to }); }
// 필터 높이를 시간표대로 움직임: [[초, 높이, 바뀌는 빠르기]]
function sweep(V, param, pts) { for (const [t, v, tc] of pts) param.setTargetAtTime(cf(v), V.t0 + t, tc || 0.05); }
// 자갈 · 부스러기 목록 만들기: n개를 t0~t1 사이에 (뒤로 갈수록 작고 낮게)
function pebbles(n, t0, t1, f0, f1, v0, v1, tau0, tau1, curve) {
  const L = [];
  for (let i = 0; i < n; i++) {
    const u = Math.pow(Math.random(), curve || 1), t = t0 + u * (t1 - t0);
    L.push({ t, v: rnd(v0, v1) * (1 - u * 0.6), f: rnd(f0, f1) * (1 - u * 0.25), tau: rnd(tau0, tau1) });
  }
  return L;
}

// ---------- 소리 ----------
let pickRun = 0, pickLast = -9;   // 곡괭이: 이어 치는 중인지 (칠수록 금이 커짐)
let debLast = -1;                 // 붕괴 부스러기: 같은 모양이 두 번 이어지지 않게
let tickFlip = false;             // 투표 째깍: 똑 · 딱 번갈아

export const fx2 = {
  // ===== 도구 =====
  // 곡괭이로 침: 쇠끝 딱 + 돌 몸통 톡 + 곡괭이 쇠 울림 + 금 가는 바스락 + 튀는 돌 조각. 이어 칠수록 몸통이 둔해지고 금 소리가 커져요
  pickSwing(p) {
    const tn = C.now(); pickRun = tn - pickLast < 0.65 ? Math.min(pickRun + 1, 4) : 0; pickLast = tn;
    const V = vo(p, { key: 'pickaxe', max: 3, life: 0.55, rev: 0.3, vol: rnd(0.85, 1) });
    if (!V) return;
    const k = pickRun / 4;
    C.noise(V, { color: 'white', filter: 'bandpass', f: vary(2900, 250), q: 1.1, a: 0.0008, d: 0.045, vol: 0.6 });
    C.tone(V, { type: 'triangle', f: vary(330 - k * 80, 90), f1: vary(125, 60), d: 0.08, vol: 0.32, a: 0.001 });
    C.tone(V, { type: 'sine', f: vary(150 - k * 25, 60), f1: 62, d: 0.11, vol: 0.32, a: 0.001 });
    C.fm(V, { f: vary(1870, 110), ratio: 2.76, index: 1.4, index1: 0.05, d: 0.2, vol: 0.045, a: 0.0008 });
    C.noise(V, { color: 'white', filter: 'highpass', f: vary(3600, 300), d: 0.06 + k * 0.1, vol: 0.12 + k * 0.14, a: 0.001 });
    grains(V, { color: 'white', filter: 'bandpass', q: 7, list: pebbles(3 + Math.round(rnd(0, 2) + k * 3), 0.03, 0.3, 2600, 6400, 0.22, 0.5, 0.005, 0.012) });
    if (k > 0.2) C.noise(V, { color: 'pink', filter: 'lowpass', f: 1500, f1: 600, at: 0.04, a: 0.02, d: 0.3, vol: 0.1 * k });
  },
  // 바위가 부서져 길이 열림: 쩍 + 쿵 + 와르르(점점 먹먹) + 굴러떨어지는 돌 + 길이 열리는 반짝(오르는 맑은 음, 메아리)
  rockBreak(p) {
    pickRun = 0;
    const V = vo(p, { key: 'rockBreak', max: 2, life: 2.2, rev: 0.45 });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'highpass', f: vary(1700, 200), a: 0.0008, d: 0.15, vol: 0.5 });
    C.noise(V, { color: 'white', filter: 'bandpass', f: vary(850, 150), q: 1.4, a: 0.001, d: 0.1, vol: 0.45 });
    C.tone(V, { type: 'sine', f: vary(120, 80), f1: 40, d: 0.4, vol: 0.6, a: 0.002 });
    C.noise(V, { color: 'pink', filter: 'lowpass', f: 2600, f1: 380, slide: 0.9, a: 0.02, hold: 0.12, d: 1.0, vol: 0.5 });
    grains(V, { color: 'white', filter: 'bandpass', q: 2.5, list: pebbles(16, 0.04, 0.9, 500, 2300, 0.18, 0.42, 0.012, 0.03, 1.4) });
    grains(V, { color: 'brown', filter: 'lowpass', q: 0.9, list: pebbles(3, 0.12, 0.6, 280, 520, 0.6, 0.9, 0.04, 0.07) });
    // 반짝: 길이 열렸다는 상 (밝은 다섯음 가락, 매번 조금 다르게)
    const e = C.echo(V, { time: rnd(0.12, 0.15), fb: 0.35, wet: 0.35, lp: 8000 }), r = pick([95, 96, 98]);
    const steps = pick([[0, 4, 7, 12], [0, 7, 9, 12], [0, 4, 9, 14]]);
    steps.forEach((s, i) => C.tone(V, { type: i % 2 ? 'sine' : 'triangle', f: vary(mtof(r + s), 6), at: 0.32 + i * 0.075, a: 0.002, d: 0.45 + i * 0.12, vol: 0.06, to: e }));
    C.noise(V, { color: 'white', filter: 'highpass', f: 6500, at: 0.3, a: 0.15, d: 0.8, vol: 0.05 });
  },
  // 큰 등불 섬광: 화악 바람 + 따뜻한 웅 + 반짝이는 장조 화음(열렸다 닫히는 밝기, 살짝 떨림) + 반짝반짝 공기 + 흩어지는 별빛
  flash(p) {
    const V = vo(p, { key: 'flash', max: 2, life: 3.2, rev: 0.5 });
    if (!V) return;
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 450, f1: vary(4200, 200), slide: 0.3, q: 0.9, a: 0.04, d: 0.75, vol: 0.5 });
    C.tone(V, { type: 'sine', f: vary(115, 40), f1: 62, a: 0.008, d: 0.6, vol: 0.32 });
    const lp = C.filter(V, { type: 'lowpass', f: 900, q: 0.9 });
    sweep(V, lp.frequency, [[0, 5400, 0.08], [0.45, 1500, 0.8]]);
    const r = pick([62, 64, 65]);
    [[12, 0.09], [19, 0.07], [28, 0.05]].forEach(([s, v]) => C.tone(V, { type: 'triangle', f: mtof(r + s), detune: rnd(-7, 7), a: 0.06, hold: 0.35, d: 2.8, vol: v, vib: [rnd(4.5, 6.5), 9], to: lp }));
    const tw = am(V, { f: rnd(9, 12), d: 2.4, depth: 0.8 });
    C.noise(V, { color: 'white', filter: 'highpass', f: 6500, a: 0.12, hold: 0.2, d: 2.4, vol: 0.09, to: tw });
    const S = []; let t = 0.12;
    while (t < 1.7) { S.push({ t, f: rnd(2400, 5200), d: 0.07, v: 0.045 * (1 - t / 2.2), hold: 0.004, tau: 0.03, a: 0.001 }); t += rnd(0.11, 0.24); }
    chirps(V, { type: 'sine', list: S });
  },
  // 섬광이 다시 참: 딸깍 + 띠링 (작게)
  flashReady(p) {
    const V = vo(p, { key: 'flashReady', max: 2, life: 0.7, rev: 0.3 });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'highpass', f: 4500, d: 0.014, vol: 0.2, a: 0.0005 });
    C.tone(V, { type: 'triangle', f: vary(1300, 40), d: 0.018, vol: 0.05, a: 0.0005 });
    const f = vary(1760, 12);
    C.fm(V, { f, ratio: 3.01, index: 0.9, a: 0.001, d: 0.22, vol: 0.075, at: 0.035 });
    C.fm(V, { f: f * 1.498, ratio: 3.01, index: 0.8, a: 0.001, d: 0.42, vol: 0.065, at: 0.105 });
  },
  // 갈고리 던짐: 머리 위로 휘휘(점점 빨라짐) + 쉭 던짐 + 지이잉 줄 풀림 + 쇠갈고리 찰랑
  hookThrow(p) {
    const V = vo(p, { key: 'hook', max: 3, life: 0.85, rev: 0.25 });
    if (!V) return;
    const w = am(V, { f: rnd(6.5, 8), f1: rnd(13, 16), d: 0.36, depth: 0.95 });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 650, f1: 1500, q: 2.2, a: 0.05, d: 0.36, vol: 0.85, to: w });
    C.noise(V, { color: 'white', filter: 'bandpass', f: 900, f1: vary(3300, 150), slide: 0.22, q: 1.3, at: 0.22, a: 0.04, d: 0.42, vol: 0.5 });
    const z = am(V, { f: rnd(52, 60), f1: 36, at: 0.26, d: 0.45, depth: 0.75, type: 'sawtooth', inv: true });
    C.noise(V, { color: 'white', filter: 'bandpass', f: vary(3600, 200), f1: 2300, q: 3, at: 0.26, a: 0.02, d: 0.45, vol: 0.2, to: z });
    ring(V, { f: vary(2300, 60), ratio: 1.47, index: 1.2, list: [{ t: 0, v: 0.05, tau: 0.03 }, { t: rnd(0.1, 0.15), v: 0.035, tau: 0.025, df: 1.02 }, { t: 0.24, v: 0.055, tau: 0.045, df: 0.99 }] });
  },
  // 갈고리가 고리에 걸림: 탁 + 챙(어긋난 쇳소리 둘) + 딸깍 잠김 + 팽팽한 줄이 튕겨 떨림
  hookCatch(p) {
    const V = vo(p, { key: 'hookCatch', max: 2, life: 0.95, rev: 0.4 });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'bandpass', f: vary(3200, 200), q: 1, a: 0.0008, d: 0.04, vol: 0.45 });
    C.fm(V, { f: vary(820, 60), ratio: 2.41, index: 3.5, index1: 0.2, d: 0.45, vol: 0.2, a: 0.0008 });
    C.fm(V, { f: vary(1730, 60), ratio: 1.83, index: 1.5, index1: 0.1, d: 0.25, vol: 0.09, a: 0.0008 });
    C.tone(V, { type: 'square', f: vary(2400, 80), at: 0.07, d: 0.014, vol: 0.05, a: 0.0005 });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: vary(1300, 200), f1: 700, q: 1.5, at: 0.045, a: 0.004, d: 0.09, vol: 0.2 });
    const lp = C.filter(V, { type: 'lowpass', f: 2800, f1: 380, at: 0.05, d: 0.55, q: 2.2 }), f0 = vary(98, 40);
    C.tone(V, { type: 'sawtooth', f: f0 * 0.9, f1: f0, slide: 0.06, at: 0.05, a: 0.003, d: 0.62, vol: 0.26, vib: [rnd(6, 8), 14], to: lp });
    C.tone(V, { type: 'triangle', f: f0 * 2.01, at: 0.05, a: 0.003, d: 0.35, vol: 0.09, to: lp });
  },
  // 갈고리가 못 걸고 떨어짐: 힘없는 휘잉 + 바닥에 짤그랑 탕탕(점점 빨라지고 작아짐) + 밧줄 털썩
  hookMiss(p) {
    const V = vo(p, { key: 'hookMiss', max: 2, life: 1.1, rev: 0.3 });
    if (!V) return;
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 1800, f1: 500, q: 1.4, a: 0.03, d: 0.3, vol: 0.25 });
    const t0 = rnd(0.2, 0.25), L = []; let t = t0, gap = rnd(0.14, 0.18), v = 0.24;
    for (let i = 0; i < 5; i++) { L.push({ t, v, tau: 0.03 + v * 0.18, df: rnd(0.96, 1.04), i: 0.5 + v * 3 }); t += gap; gap *= rnd(0.55, 0.7); v *= rnd(0.5, 0.62); }
    ring(V, { f: vary(1240, 80), ratio: 2.76, index: 2, bright: 0.5, list: L });
    ring(V, { f: vary(2950, 80), ratio: 1.41, index: 1, list: L.map((e) => Object.assign({}, e, { v: e.v * 0.4, tau: e.tau * 0.6 })) });
    grains(V, { color: 'white', filter: 'bandpass', q: 1.2, list: L.map((e) => ({ t: e.t, v: e.v * 1.6, f: rnd(1500, 2600), tau: 0.008 })) });
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 600, at: t0 + 0.02, a: 0.005, d: 0.2, vol: 0.3 });
  },
  // 방패를 듦: 위로 휙 + 나무 덜컥 + 쇠 테두리 챙(살짝)
  shieldUp(p) { shieldMove(p, true); },
  // 방패를 내림: 아래로 휙 + 조금 낮은 덜컥
  shieldDown(p) { shieldMove(p, false); },
  // 방패로 막음: 퉁(둥근 부딪침) + 와앙(방패 쇠판이 떨며 울림) + 팅(막아냈다는 반짝) + 튕겨 나가는 휙
  shieldBlock(p) {
    const V = vo(p, { key: 'block', max: 3, life: 1.1, rev: 0.35 });
    if (!V) return;
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 1300, a: 0.001, d: 0.1, vol: 0.6 });
    C.tone(V, { type: 'sine', f: vary(340, 70), f1: 150, d: 0.13, vol: 0.42, a: 0.001 });
    const wob = am(V, { f: rnd(6, 8), d: 1.0, depth: 0.35 }), f = vary(560, 60);
    C.fm(V, { f, ratio: 1.73, index: 2.2, index1: 0.15, d: 0.95, vol: 0.13, a: 0.001, to: wob });
    C.fm(V, { f: f * 2.32, ratio: 1.41, index: 1, d: 0.45, vol: 0.055, a: 0.001, to: wob });
    C.tone(V, { type: 'sine', f: vary(2350, 40), at: 0.02, d: 0.25, vol: 0.055 });
    C.noise(V, { color: 'white', filter: 'bandpass', f: 2200, f1: 700, q: 1.2, at: 0.03, a: 0.01, d: 0.22, vol: 0.15 });
  },

  // ===== 2층 버섯 호수 =====
  // 바닥이 곧 꺼짐 (0.6초): 낮게 차오르는 우르르 + 돌이 비틀리는 끼기긱 + 점점 촘촘해지는 바직바직 + 자갈 몇 개 + 아주 작게 오르는 긴장음
  crumbleWarn(p) {
    const V = vo(p, { key: 'crumbleWarn', max: 3, life: 0.75, rev: 0.3 });
    if (!V) return;
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 170, f1: 330, a: 0.45, d: 0.68, vol: 0.55 });
    const bp = C.filter(V, { type: 'bandpass', f: vary(420, 100), q: 3 });
    C.tone(V, { type: 'sawtooth', f: vary(62, 100), f1: 86, a: 0.22, d: 0.62, vol: 0.3, vib: [rnd(15, 22), 70], to: bp });
    const L = []; for (let t = rnd(0.01, 0.04); t < 0.6;) { const u = t / 0.6; L.push({ t, v: rnd(0.12, 0.3) * (0.45 + u), f: rnd(1800, 5000), tau: rnd(0.003, 0.008) }); t += rnd(0.05, 0.11) * (1 - u * 0.7); }
    grains(V, { color: 'white', filter: 'bandpass', q: 1.5, list: L });
    grains(V, { color: 'pink', filter: 'bandpass', q: 2, list: pebbles(4, 0.22, 0.58, 700, 1500, 0.15, 0.3, 0.015, 0.03) });
    C.tone(V, { type: 'triangle', f: vary(196, 20), f1: 290, a: 0.3, d: 0.6, vol: 0.035, vib: [9, 25] });
  },
  // 바닥이 꺼짐: 와직 + 쿵 + 와르르 무너져 내림(어둠 속으로 점점 먹먹) + 부서진 조각들 + 한참 아래에서 쿵 쿵
  crumble(p) {
    const V = vo(p, { key: 'crumble', max: 3, life: 2.3, rev: 0.5 });
    if (!V) return;
    const far = C.filter(V, { type: 'lowpass', f: 7000, f1: 650, at: 0.15, d: 1.3 });
    C.noise(V, { color: 'white', filter: 'bandpass', f: vary(2200, 200), q: 0.9, d: 0.1, vol: 0.55, a: 0.0008 });
    C.tone(V, { type: 'sine', f: vary(95, 60), f1: 40, d: 0.35, vol: 0.55, a: 0.002 });
    C.noise(V, { color: 'pink', filter: 'lowpass', f: 2200, a: 0.03, hold: 0.25, d: 1.5, vol: 0.5, to: far });
    grains(V, { color: 'white', filter: 'bandpass', q: 2.2, list: pebbles(22, 0.03, 1.3, 600, 2600, 0.15, 0.4, 0.01, 0.03, 1.2), to: far });
    const t1 = rnd(1.0, 1.12);
    grains(V, { color: 'brown', filter: 'lowpass', q: 0.7, list: [{ t: t1, v: 0.7, f: 380, tau: 0.06 }, { t: t1 + rnd(0.25, 0.4), v: 0.45, f: 300, tau: 0.07 }, { t: t1 + rnd(0.55, 0.75), v: 0.25, f: 260, tau: 0.08 }] });
  },
  // 꺼졌던 바닥이 다시 생김 (0.6초): 낮게 돌 갈리는 소리가 차오르다 딱 맞물림 + 자갈 몇 개 (꺼질 때보다 훨씬 작게)
  crumbleBack(p) {
    const V = vo(p, { key: 'crumbleBack', max: 3, life: 0.8, rev: 0.35, vol: 0.6 });
    if (!V) return;
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 140, f1: 260, a: 0.3, d: 0.5, vol: 0.4 });
    grains(V, { color: 'pink', filter: 'bandpass', q: 2, list: pebbles(5, 0.05, 0.45, 600, 1400, 0.1, 0.22, 0.012, 0.025) });
    grains(V, { color: 'brown', filter: 'lowpass', q: 0.8, list: [{ t: 0.48, v: 0.45, f: vary(320, 40), tau: 0.04 }] });
  },
  // 박쥐 떼 (1.2초쯤, 이어 불러도 매끄럽게 겹침): 박쥐마다 날갯짓 빠르기 · 크기가 다르고 왼쪽 · 가운데 · 오른쪽에 나눠 펼침
  //   + 낮은 바람 소리 + 가끔 끽끽 울음. k가 클수록 박쥐 수 · 울음 · 크기가 늘어요
  bats(p, k) {
    k = cl(k == null ? 0.6 : k);
    const V = vo(p, { key: 'bats', max: 3, life: 1.75, rev: 0.35, vol: 0.5 + 0.5 * k });
    if (!V) return;
    const D = 1.5, nb = Math.round(3 + k * 9), layers = [[], [], []];
    for (let b = 0; b < nb; b++) {
      const rate = rnd(8.5, 14), f = rnd(650, 1900), s = rnd(0, D * 0.55), e = Math.min(D, s + rnd(0.45, 1.0)), L = layers[b % 3], lead = b < 3 ? 1 : 0.6;
      for (let t = s + rnd(0, 1 / rate); t < e; t += (1 / rate) * rnd(0.88, 1.12)) {
        const u = (t - s) / (e - s), a = Math.sin(Math.PI * u) * Math.min(1, t / 0.2, (D - t) / 0.25);
        L.push({ t, v: rnd(0.32, 0.62) * a * lead, f: f * rnd(0.88, 1.14), tau: rnd(0.012, 0.022), atk: 0.004 });
      }
    }
    const pans = [-0.6, 0.05, 0.6];
    layers.forEach((L, i) => grains(V, { color: 'pink', filter: 'bandpass', q: 1.3, list: L, to: panTo(V, pans[i] * rnd(0.6, 1), pans[i] * rnd(0.6, 1) + rnd(-0.3, 0.3), D) }));
    const fl = am(V, { f: rnd(10, 13), d: D, depth: 0.6 });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 600, q: 0.7, a: 0.35, hold: 0.5, d: D, vol: 0.2 + 0.14 * k, to: fl });
    const S = []; let t = rnd(0.1, 0.35);
    for (let i = 0; i < Math.round(1 + k * 3) && t < D - 0.2; i++) {
      S.push({ t, f: rnd(3600, 5200), f1: rnd(2400, 3200), d: rnd(0.035, 0.055), v: rnd(0.04, 0.07) });
      if (Math.random() < 0.4) { t += rnd(0.07, 0.09); S.push({ t, f: rnd(3800, 5400), f1: rnd(2600, 3300), d: 0.04, v: rnd(0.03, 0.05) }); }
      t += rnd(0.2, 0.45);
    }
    if (S.length) chirps(V, { type: 'triangle', list: S, vib: [rnd(40, 60), 80] });
  },
  // 박쥐가 보석을 채 감: 휙 덮침 + 빠른 날갯짓(멀어짐) + 끽끽! + 보석 띵~이 메아리로 흐려지며 한쪽으로 멀어짐
  batSteal(p) {
    const V = vo(p, { key: 'batSteal', max: 2, life: 1.4, rev: 0.4 });
    if (!V) return;
    const dir = Math.random() < 0.5 ? -1 : 1, away = panTo(V, 0, dir * 0.8, 0.9);
    const lp = C.filter(V, { type: 'lowpass', f: 9000, f1: 1400, at: 0.15, d: 0.9, to: away });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 1600, f1: 600, q: 1.2, a: 0.02, d: 0.25, vol: 0.32, to: lp });
    const F = [], rate = rnd(12, 15), ff = rnd(900, 1400);
    for (let t = 0.02; t < 0.75; t += (1 / rate) * rnd(0.9, 1.1)) F.push({ t, v: 0.65 * (1 - t / 0.85), f: ff * rnd(0.9, 1.1), tau: 0.016, atk: 0.004 });
    grains(V, { color: 'pink', filter: 'bandpass', q: 1.3, list: F, to: lp });
    chirps(V, { type: 'triangle', list: [{ t: 0.04, f: vary(4600, 60), f1: 3000, d: 0.05, v: 0.08 }, { t: 0.13, f: vary(5000, 60), f1: 3300, d: 0.06, v: 0.07 }], vib: [50, 70], to: lp });
    const e = C.echo(V, { time: rnd(0.11, 0.14), fb: 0.5, wet: 0.55, lp: 4000, to: lp }), g = vary(1760, 30);
    C.fm(V, { f: g, f1: g * 0.94, ratio: 3.5, index: 1.2, at: 0.06, d: 0.35, vol: 0.18, to: e });
    C.tone(V, { type: 'sine', f: g * 1.5, at: 0.09, d: 0.3, vol: 0.06, to: e });
  },
  // 빛에 박쥐가 흩어짐: 한꺼번에 화들짝(촘촘한 날갯짓이 양쪽으로 흩어지며 멀어지고 먹먹해짐) + 공기 쉭 + 놀란 끽끽
  batScatter(p) {
    const V = vo(p, { key: 'batScatter', max: 2, life: 1.55, rev: 0.45 });
    if (!V) return;
    for (const side of [-1, 1]) {
      const lp = C.filter(V, { type: 'lowpass', f: 7000, f1: 900, at: 0.1, d: 1.1, to: panTo(V, side * 0.15, side * 0.95, 1.1) }), L = [];
      for (let b = 0; b < 4; b++) {
        const rate = rnd(13, 17), f = rnd(800, 2000), e = rnd(0.7, 1.2);
        for (let t = rnd(0, 0.06); t < e; t += (1 / rate) * rnd(0.9, 1.1)) L.push({ t, v: rnd(0.5, 0.8) * Math.pow(1 - t / e, 1.4), f: f * rnd(0.9, 1.1), tau: rnd(0.012, 0.02), atk: 0.003 });
      }
      grains(V, { color: 'pink', filter: 'bandpass', q: 1.3, list: L, to: lp });
    }
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 900, f1: 2400, q: 0.9, a: 0.01, d: 0.35, vol: 0.22 });
    const S = []; let t = rnd(0, 0.03);
    for (let i = 0; i < 4; i++) { S.push({ t, f: rnd(4500, 6000), f1: rnd(3000, 3800), d: rnd(0.035, 0.05), v: 0.1 * (1 - i * 0.18) }); t += rnd(0.06, 0.11); }
    chirps(V, { type: 'triangle', list: S, vib: [rnd(45, 60), 90] });
  },
  // 호수 거품: 올라가는 퐁 (가끔 두 번 블럽) + 표면이 터지는 아주 짧은 톡
  bubble(p) {
    const V = vo(p, { key: 'bubble', max: 4, life: 0.5, rev: 0.5, vol: rnd(0.4, 0.7) });
    if (!V) return;
    const S = []; let t = 0;
    for (let i = 0, n = Math.random() < 0.35 ? 2 : 1; i < n; i++) { const f = rnd(380, 900) * (i ? 1.35 : 1), d = rnd(0.05, 0.09); S.push({ t, f, f1: f * rnd(1.7, 2.4), d, v: i ? 0.09 : 0.15, a: 0.003, hold: d * 0.3, tau: d * 0.3 }); t += rnd(0.09, 0.14); }
    chirps(V, { type: 'sine', list: S });
    grains(V, { color: 'white', filter: 'bandpass', q: 2.5, list: S.map((s) => ({ t: s.t + s.d * 0.8, v: 0.07, f: Math.min(9000, s.f1 * 2), tau: 0.005 })) });
  },
  // 물에 빠짐: 철썩 + 풍덩(낮게) + 촤아 물보라 + 후두둑 물방울 + (빠르면) 꼬르륵 거품
  splash(p, v) {
    const k = cl((v == null ? 6 : v) / 14);
    const V = vo(p, { key: 'splash', max: 3, life: 1.3, rev: 0.45, vol: 0.55 + 0.45 * k });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'bandpass', f: vary(1300 + 700 * k, 150), q: 0.8, a: 0.002, d: 0.05 + 0.07 * k, vol: 0.55 });
    C.tone(V, { type: 'sine', f: vary(230 - 70 * k, 60), f1: 80, d: 0.14 + 0.1 * k, vol: 0.22 + 0.25 * k, a: 0.004 });
    C.noise(V, { color: 'white', filter: 'highpass', f: 2400, f1: 1300, a: 0.01, d: 0.3 + 0.45 * k, vol: 0.2 + 0.16 * k });
    const D = []; let t = rnd(0.12, 0.18);
    for (let i = 0, n = Math.round(4 + 8 * k); i < n && t < 0.85; i++) { const f = rnd(1100, 3200), d = rnd(0.025, 0.045); D.push({ t, f, f1: f * rnd(1.3, 1.8), d, v: rnd(0.05, 0.1) * (1 - t), a: 0.001, hold: 0.004, tau: d * 0.35 }); t += rnd(0.04, 0.1); }
    chirps(V, { type: 'sine', list: D });
    if (k > 0.3) {
      const B = []; let tb = rnd(0.2, 0.28);
      for (let i = 0; i < 3; i++) { const f = rnd(300, 620); B.push({ t: tb, f, f1: f * 2, d: 0.07, v: 0.15 * k, a: 0.003, hold: 0.02, tau: 0.02 }); tb += rnd(0.1, 0.18); }
      chirps(V, { type: 'sine', list: B });
    }
  },

  // ===== 3층 용암굴 =====
  // 용암이 곧 솟음 (1초): 틈에서 김 쉬이이(점점) + 아래에서 차오르는 우르르(거칠게) + 점점 촘촘한 타닥타닥 + 낮게 올라가는 긴장음 + 꿀렁
  lavaWarn(p) {
    const V = vo(p, { key: 'lavaWarn', max: 3, life: 1.15, rev: 0.3 });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'highpass', f: 2500, f1: 5200, a: 0.7, d: 1.05, vol: 0.1 });
    const dv = C.drive(V, 0.25, amp(V, 0.17));
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 110, f1: 300, a: 0.8, d: 1.08, vol: 0.9, to: dv });
    const L = []; for (let t = rnd(0.02, 0.06); t < 1.0;) { const u = t; L.push({ t, v: rnd(0.08, 0.22) * (0.3 + u), f: rnd(1500, 4800), tau: rnd(0.003, 0.009) }); t += rnd(0.06, 0.13) * (1 - u * 0.75); }
    grains(V, { color: 'white', filter: 'bandpass', q: 1.2, list: L });
    const lp = C.filter(V, { type: 'lowpass', f: 300, f1: 1300, d: 1.0, q: 3 });
    C.tone(V, { type: 'sawtooth', f: vary(46, 40), f1: 92, a: 0.6, d: 1.05, vol: 0.1, to: lp });
    chirps(V, { type: 'sine', list: [{ t: rnd(0.15, 0.3), f: 85, f1: 160, d: 0.1, v: 0.22, a: 0.01, hold: 0.04, tau: 0.03 }, { t: rnd(0.5, 0.65), f: 105, f1: 190, d: 0.09, v: 0.25, a: 0.01, hold: 0.04, tau: 0.03 }] });
  },
  // 불기둥 (1.2초): 퍼엉 + 화르르르(찌그러뜨린 불꽃 덩어리가 펄럭임) + 위로 치솟는 쏴아 + 낮은 그르렁 + 불똥 탁탁 + 떨어지는 용암 덩이 철퍽
  lavaBurst(p) {
    const V = vo(p, { key: 'lavaBurst', max: 3, life: 1.75, rev: 0.35 });
    if (!V) return;
    C.tone(V, { type: 'sine', f: vary(75, 60), f1: 34, d: 0.45, vol: 0.65, a: 0.003 });
    C.noise(V, { color: 'white', filter: 'bandpass', f: 1100, q: 0.7, d: 0.08, vol: 0.45, a: 0.001 });
    const dv = C.drive(V, 0.55, amp(V, 0.3));
    const flick = am(V, { f: rnd(16, 22), f1: rnd(8, 12), d: 1.3, depth: 0.45, type: 'triangle', to: dv });
    const bp = C.filter(V, { type: 'bandpass', f: 350, q: 0.6, to: flick });
    sweep(V, bp.frequency, [[0, vary(1400, 150), 0.08], [0.5, 500, 0.35]]);
    C.noise(V, { color: 'pink', filter: 'none', a: 0.05, hold: 0.45, d: 1.3, vol: 1.2, to: bp });
    C.noise(V, { color: 'white', filter: 'bandpass', f: 500, f1: vary(3500, 200), slide: 0.35, q: 0.9, a: 0.03, d: 0.9, vol: 0.3 });
    const glp = C.filter(V, { type: 'lowpass', f: 500, q: 1, to: dv });
    C.tone(V, { type: 'sawtooth', f: vary(52, 60), f1: 40, a: 0.04, hold: 0.3, d: 1.2, vol: 0.35, vib: [11, 40], to: glp });
    grains(V, { color: 'white', filter: 'bandpass', q: 1.4, list: pebbles(18, 0.05, 1.2, 2500, 6000, 0.12, 0.3, 0.003, 0.009) });
    grains(V, { color: 'brown', filter: 'lowpass', q: 1, list: pebbles(3, 0.75, 1.3, 400, 700, 0.5, 0.8, 0.04, 0.06) });
  },
  // 용암에 닿음: 치익 데는 소리 + 지글지글 + 앗뜨! 귀여운 비명(빠르게 올랐다 내려옴, 목소리 비슷하게 거름) + 튕겨 나가는 휙
  lavaHit(p) {
    const V = vo(p, { key: 'lavaHit', max: 3, life: 0.95, rev: 0.3 });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'highpass', f: 3800, f1: 2200, a: 0.003, d: 0.55, vol: 0.3 });
    grains(V, { color: 'white', filter: 'highpass', q: 0.7, list: pebbles(22, 0, 0.5, 3000, 7000, 0.15, 0.35, 0.002, 0.005, 1.6) });
    const sp = amp(V, 1, C.filter(V, { type: 'bandpass', f: 800, f1: 520, d: 0.35, q: 4 }));
    sp.connect(C.filter(V, { type: 'bandpass', f: 1500, f1: 950, d: 0.35, q: 5 }));
    const b = vary(520, 60), y = C.tone(V, { type: 'sawtooth', f: b, f1: b * 2.1, slide: 0.05, at: 0.02, a: 0.006, d: 0.32, vol: 0.5, vib: [14, 35], to: sp });
    if (y) y.os.frequency.exponentialRampToValueAtTime(b * 1.1, V.t0 + 0.34);
    C.tone(V, { type: 'triangle', f: b * 2, f1: b * 4.2, slide: 0.05, at: 0.02, a: 0.006, d: 0.22, vol: 0.05 });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 1800, f1: 500, q: 1.1, at: 0.06, a: 0.02, d: 0.35, vol: 0.32 });
  },
  // 용암 거품: 부풀며 올라가는 낮은 소리 + 뽁 터짐 + 블럭 + 튀는 방울
  lavaBubble(p) {
    const V = vo(p, { key: 'lavaBubble', max: 4, life: 0.7, rev: 0.3, vol: rnd(0.65, 1) });
    if (!V) return;
    const s = rnd(0.8, 1.25), tp = 0.15 * s;
    C.tone(V, { type: 'sine', f: 60 * s, f1: 130 * s, a: 0.06, d: tp + 0.02, vol: 0.35 });
    C.tone(V, { type: 'triangle', f: 120 * s, f1: 260 * s, a: 0.06, d: tp + 0.02, vol: 0.06 });
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 900, at: tp, a: 0.001, d: 0.09, vol: 0.55 });
    C.tone(V, { type: 'sine', f: 190 / s, f1: 65, at: tp, d: 0.13, vol: 0.3, a: 0.001 });
    grains(V, { color: 'white', filter: 'bandpass', q: 1.5, list: pebbles(Math.round(rnd(2, 4)), tp + 0.03, tp + 0.3, 800, 2000, 0.1, 0.2, 0.008, 0.014) });
  },

  // ===== 붕괴 =====
  // 붕괴 시작 (2.5초, 가운데): 쿠웅 + 흔들리는 땅울림 + 거친 중간 울림 + 바위 신음 + 크게 쩌억 갈라짐 + 우수수 부스러기. 음악을 잠깐 줄여요
  collapseStart(p) {
    const V = vo(p, { key: 'collapse', max: 2, life: 3.1, rev: 0.6 });
    if (!V) return;
    C.duck(0.5, 1.4, 1.2);
    C.tone(V, { type: 'sine', f: 58, f1: 26, a: 0.01, d: 1.7, vol: 0.75 });
    const sh = am(V, { f: 6, f1: 9.5, d: 2.6, depth: 0.5, type: 'triangle' });
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 140, f1: 230, slide: 1.2, a: 0.12, hold: 1.1, d: 2.6, vol: 1.0, to: sh });
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 320, f1: 150, q: 0.8, a: 0.3, hold: 0.8, d: 2.5, vol: 0.9, to: C.drive(V, 0.4, amp(V, 0.35)) });
    C.tone(V, { type: 'sawtooth', f: 41, f1: 33, a: 0.4, d: 2.3, vol: 0.28, vib: [7, 50], to: C.filter(V, { type: 'lowpass', f: 260, q: 1.5 }) });
    const K = [{ t: 0, v: 0.9, f: 2600, tau: 0.04 }, { t: rnd(0.07, 0.1), v: 0.6, f: 1700, tau: 0.05 }];
    for (let t = rnd(0.3, 0.4); t < 2.2; t += rnd(0.18, 0.4)) K.push({ t, v: rnd(0.25, 0.6) * (1 - t / 3), f: rnd(1400, 4200), tau: rnd(0.015, 0.045) });
    grains(V, { color: 'white', filter: 'bandpass', q: 0.8, list: K });
    grains(V, { color: 'pink', filter: 'bandpass', q: 2, list: pebbles(30, 0.3, 2.4, 600, 2000, 0.15, 0.38, 0.012, 0.03, 0.8) });
  },
  // 붕괴 부스러기 (0.3초마다): 넷 중 하나를 고름 (같은 모양이 이어지지 않게) + 자리 · 크기 · 박자를 흩음
  //   자갈 우수수 / 큰 덩이 쿵 / 모래 쏟아짐 / 딱 + 부스러기
  collapseDebris(p) {
    let kind = Math.floor(Math.random() * 4); if (kind === debLast) kind = (kind + 1 + Math.floor(Math.random() * 3)) % 4; debLast = kind;
    const V = vo(near(p, 2.5, 0.5), { key: 'debris', max: 5, life: 0.8, rev: 0.4, vol: rnd(0.55, 0.85), t: rnd(0, 0.06) });
    if (!V) return;
    if (kind === 0) {
      grains(V, { color: 'white', filter: 'bandpass', q: 2.2, list: pebbles(Math.round(rnd(6, 10)), 0, 0.4, 900, 3000, 0.2, 0.45, 0.008, 0.02) });
      C.noise(V, { color: 'pink', filter: 'bandpass', f: vary(1800, 300), q: 1, a: 0.01, d: 0.25, vol: 0.12 });
    } else if (kind === 1) {
      C.tone(V, { type: 'sine', f: vary(85, 80), f1: 42, d: 0.25, vol: 0.45, a: 0.002 });
      C.noise(V, { color: 'brown', filter: 'lowpass', f: vary(500, 150), a: 0.002, d: 0.22, vol: 0.55 });
      grains(V, { color: 'white', filter: 'bandpass', q: 2.2, list: pebbles(Math.round(rnd(3, 5)), 0.05, 0.35, 800, 2400, 0.15, 0.35, 0.01, 0.02) });
    } else if (kind === 2) {
      C.noise(V, { color: 'pink', filter: 'bandpass', f: vary(1500, 300), f1: 600, q: 0.9, a: 0.02, d: 0.45, vol: 0.32 });
      grains(V, { color: 'white', filter: 'bandpass', q: 2, list: pebbles(Math.round(rnd(4, 7)), 0.02, 0.4, 1200, 3500, 0.1, 0.25, 0.006, 0.014) });
    } else {
      C.noise(V, { color: 'white', filter: 'highpass', f: vary(2500, 300), a: 0.0008, d: 0.05, vol: 0.4 });
      C.tone(V, { type: 'triangle', f: vary(170, 80), f1: 90, d: 0.09, vol: 0.25, a: 0.001 });
      grains(V, { color: 'white', filter: 'bandpass', q: 2.2, list: pebbles(Math.round(rnd(4, 7)), 0.04, 0.4, 700, 2600, 0.15, 0.35, 0.01, 0.025) });
    }
  },

  // ===== 투표 =====
  // 투표 시작: 판이 열리는 쉭 + 묻는 가락 미-라-시(끝이 열려 있음) + 부드러운 받침
  voteOpen(p) {
    const V = vo(p, { key: 'voteOpen', max: 1, life: 1.5, rev: 0.4 });
    if (!V) return;
    C.noise(V, { color: 'pink', filter: 'bandpass', f: 500, f1: 2800, q: 1, a: 0.1, d: 0.3, vol: 0.2 });
    mallet(V, mtof(76), 0.06, 0.16, 0.35); mallet(V, mtof(81), 0.18, 0.16, 0.35); mallet(V, mtof(83), 0.3, 0.17, 0.9);
    C.tone(V, { type: 'triangle', f: mtof(57), at: 0.3, a: 0.04, hold: 0.25, d: 1.15, vol: 0.12 });
    C.tone(V, { type: 'sine', f: mtof(88), at: 0.32, a: 0.12, d: 1.0, vol: 0.035, vib: [5, 10] });
  },
  // 마지막 5초 째깍: 똑 · 딱 번갈아 + 삐(급할수록 높고 크게, 1초 남으면 두 번) + 급할수록 쿵 심장
  voteTick(p, k) {
    k = cl(k || 0);
    const V = vo(p, { key: 'voteTick', max: 2, life: 0.35, rev: 0.15 });
    if (!V) return;
    tickFlip = !tickFlip;
    C.noise(V, { color: 'white', filter: 'bandpass', f: tickFlip ? 1900 : 1500, q: 5, a: 0.0006, d: 0.035, vol: 0.55 });
    C.tone(V, { type: 'sine', f: tickFlip ? 1050 : 880, d: 0.05, vol: 0.1, a: 0.0008 });
    const f = mtof(81 + Math.round(k * 7));
    C.tone(V, { type: 'triangle', f, at: 0.005, a: 0.002, d: 0.09 + 0.04 * k, vol: 0.05 + 0.08 * k });
    if (k > 0.75) C.tone(V, { type: 'triangle', f, at: 0.14, a: 0.002, d: 0.07, vol: 0.06 * k });
    if (k > 0.2) C.tone(V, { type: 'sine', f: 95, f1: 55, d: 0.12, vol: 0.25 * k, a: 0.002 });
  },
  // 누가 골랐음: down(더 내려간다) = 둥-둠 아래로 둥근 소리 / up(올라간다) = 띠-링 위로 밝은 소리
  voteCast(p, down) {
    const V = vo(p, { key: 'voteCast', max: 4, life: 0.5, rev: 0.25 });
    if (!V) return;
    C.noise(V, { color: 'white', filter: 'bandpass', f: down ? 1800 : 3000, q: 1, a: 0.0006, d: 0.015, vol: 0.15 });
    const c = rnd(-8, 8);
    if (down) {
      C.tone(V, { type: 'triangle', f: mtof(67), detune: c, a: 0.002, d: 0.12, vol: 0.22 });
      C.tone(V, { type: 'triangle', f: mtof(60), f1: mtof(59.6), detune: c, at: 0.09, a: 0.002, d: 0.26, vol: 0.22 });
      C.tone(V, { type: 'sine', f: mtof(48), at: 0.09, a: 0.004, d: 0.22, vol: 0.2 });
    } else {
      C.fm(V, { f: mtof(76), ratio: 3, index: 0.8, a: 0.001, d: 0.12, vol: 0.13 });
      C.fm(V, { f: mtof(83), f1: mtof(83.4), ratio: 3, index: 0.8, at: 0.08, a: 0.001, d: 0.3, vol: 0.13 });
    }
  },
  // 투표 결과 (1.5초). down: 금관 같은 소리로 레-라-파 내려가다 용감한 장조 화음 + 북 둥둥둥 쿵
  //   up: 나무 채 소리로 솔-도-미-솔 올라가 맑은 종 + 걸림음이 풀리는 '휴~' 화음 + 숨소리 + 반짝
  voteResult(p, down) {
    const V = vo(p, { key: 'voteResult', max: 1, life: 2.1, rev: 0.45 });
    if (!V) return;
    C.duck(0.45, 1.2, 0.9);
    if (down) {
      const lp = C.filter(V, { type: 'lowpass', f: 900, q: 1.6 }), H = [0, 0.14, 0.28], N = [74, 69, 65];
      const pts = []; for (const h of H) pts.push([h, 2600, 0.008], [h + 0.03, 1000, 0.07]);
      pts.push([0.44, 3400, 0.015], [0.5, 1100, 0.35]); sweep(V, lp.frequency, pts);
      chirps(V, { type: 'sawtooth', list: N.map((m, i) => ({ t: H[i], f: mtof(m), d: 0.13, v: 0.16, a: 0.006, hold: 0.08, tau: 0.03 })), to: lp });
      chirps(V, { type: 'sawtooth', detune: 8, list: N.map((m, i) => ({ t: H[i], f: mtof(m - 12), d: 0.13, v: 0.11, a: 0.006, hold: 0.08, tau: 0.03 })), to: lp });
      for (const [m, v] of [[62, 0.1], [66, 0.08], [69, 0.09]]) C.tone(V, { type: 'sawtooth', f: mtof(m), detune: rnd(-7, 7), at: 0.44, a: 0.015, hold: 0.35, d: 1.45, vol: v, to: lp });
      C.tone(V, { type: 'sine', f: mtof(38), at: 0.44, a: 0.01, hold: 0.3, d: 1.3, vol: 0.2 });
      chirps(V, { type: 'sine', list: H.map((h) => ({ t: h, f: 150, f1: 85, d: 0.12, v: 0.3, a: 0.001, hold: 0.01, tau: 0.04 })) });
      C.tone(V, { type: 'sine', f: 95, f1: 48, at: 0.44, d: 0.8, vol: 0.3, a: 0.002 });
      C.noise(V, { color: 'brown', filter: 'lowpass', f: 500, at: 0.44, a: 0.002, d: 0.5, vol: 0.35 });
    } else {
      const H = [0, 0.1, 0.2, 0.3], N = [67, 72, 76, 79];
      chirps(V, { type: 'triangle', list: N.map((m, i) => ({ t: H[i], f: mtof(m), d: 0.22, v: 0.16, a: 0.002, hold: 0.01, tau: 0.07 })) });
      bell(V, mtof(84), 0.42, 0.11, 1.3);
      C.tone(V, { type: 'sine', f: mtof(72), at: 0.4, a: 0.12, hold: 0.5, d: 1.5, vol: 0.09 });
      const s = C.tone(V, { type: 'sine', f: mtof(77), at: 0.4, a: 0.12, hold: 0.5, d: 1.5, vol: 0.07 });
      if (s) { s.os.frequency.setValueAtTime(mtof(77), V.t0 + 0.75); s.os.frequency.exponentialRampToValueAtTime(mtof(76), V.t0 + 0.95); }
      C.tone(V, { type: 'triangle', f: mtof(60), at: 0.4, a: 0.08, hold: 0.4, d: 1.4, vol: 0.13 });
      C.noise(V, { color: 'pink', filter: 'bandpass', f: 1500, f1: 650, q: 1.2, at: 0.55, a: 0.15, d: 0.75, vol: 0.09 });
      chirps(V, { type: 'sine', list: [[0.48, 2093], [0.62, 2637], [0.8, 3136]].map(([t, f]) => ({ t, f, d: 0.1, v: 0.04, a: 0.001, hold: 0.005, tau: 0.04 })) });
    }
  },

  // ===== 층 · 대기실 =====
  // 층에 들어섬 (2초쯤). 1 수정: 맑은 종이 흩뿌려지고 반짝이는 공기 + 물방울 / 2 호수: 물결치는 신비한 화음 + 징 같은 종 + 올라오는 거품
  //   3 용암: 쿵 + 찌그러진 낮은 불협 소리가 부풀었다 가라앉음 + 불길의 숨 + 타닥타닥. 음악을 잠깐 줄여요
  floorEnter(p, n) {
    n = Math.max(1, Math.min(3, Math.round(n || 1)));
    const V = vo(p, { key: 'floorEnter', max: 1, life: 2.6, rev: 0.55 });
    if (!V) return;
    C.duck(0.45, 1.2, 1.0);
    if (n === 1) {
      const e = C.echo(V, { time: 0.19, fb: 0.42, wet: 0.4, lp: 7000 }), sc = [88, 92, 95, 97, 100, 104];
      for (let i = sc.length - 1; i > 0; i--) { if (Math.random() < 0.35) { const j = i - 1; [sc[i], sc[j]] = [sc[j], sc[i]]; } }
      const A = [], B = []; let t = 0.05;
      sc.forEach((m, i) => { (i % 2 ? B : A).push({ t, f: vary(mtof(m), 5), d: 0.9, v: 0.1, a: 0.001, hold: 0.005, tau: 0.25 }); t += rnd(0.08, 0.11); });
      chirps(V, { type: 'sine', list: A, to: e }); chirps(V, { type: 'triangle', list: B, to: e });
      bell(V, mtof(76), 0, 0.14, 1.9); bell(V, mtof(83), 0.5, 0.1, 1.6, e);
      const tw = am(V, { f: 13, d: 2.1, depth: 0.7 });
      C.noise(V, { color: 'white', filter: 'highpass', f: 7000, a: 0.4, d: 2.0, vol: 0.07, to: tw });
      C.tone(V, { type: 'sine', f: mtof(64), a: 0.4, hold: 0.6, d: 2.1, vol: 0.06 }); C.tone(V, { type: 'sine', f: mtof(71), a: 0.5, hold: 0.5, d: 2.1, vol: 0.045 });
      chirps(V, { type: 'sine', list: [{ t: 1.2, f: 1400, f1: 2600, d: 0.05, v: 0.08, a: 0.002, hold: 0.01, tau: 0.015 }], to: e });
    } else if (n === 2) {
      const lp = C.filter(V, { type: 'lowpass', f: 350, q: 2.5 });
      sweep(V, lp.frequency, [[0, 1900, 0.35], [1.0, 500, 0.5]]);
      const wob = am(V, { f: 3.2, d: 2.3, depth: 0.35, to: lp });
      [[57, 0.09], [64, 0.07], [67, 0.06], [71, 0.05]].forEach(([m, v]) => C.tone(V, { type: 'triangle', f: mtof(m), detune: rnd(-9, 9), a: 0.35, hold: 0.6, d: 2.3, vol: v, to: wob }));
      C.tone(V, { type: 'sine', f: mtof(45), a: 0.4, hold: 0.5, d: 2.2, vol: 0.2 });
      const e = C.echo(V, { time: 0.27, fb: 0.4, wet: 0.4, lp: 3000 });
      C.fm(V, { f: mtof(76), ratio: 1.41, index: 1.6, index1: 0.05, a: 0.002, d: 1.6, vol: 0.08, at: 0.15, to: e });
      C.fm(V, { f: mtof(83), ratio: 1.41, index: 1.4, index1: 0.05, a: 0.002, d: 1.4, vol: 0.06, at: 0.6, to: e });
      const S = []; let t = 0.25;
      while (t < 1.9) { const f = rnd(300, 800); S.push({ t, f, f1: f * rnd(1.8, 2.3), d: rnd(0.06, 0.09), v: 0.11, a: 0.003, hold: 0.02, tau: 0.02 }); t += rnd(0.15, 0.35); }
      chirps(V, { type: 'sine', list: S });
    } else {
      C.tone(V, { type: 'sine', f: 60, f1: 28, a: 0.005, d: 1.5, vol: 0.34 });
      C.noise(V, { color: 'brown', filter: 'lowpass', f: 300, a: 0.003, d: 0.6, vol: 0.28 });
      const dv = C.drive(V, 0.5, amp(V, 0.13)), lp = C.filter(V, { type: 'lowpass', f: 200, q: 2, to: dv });
      sweep(V, lp.frequency, [[0.05, 1200, 0.25], [0.9, 280, 0.45]]);
      [[40, 0.2], [41, 0.17], [46, 0.15]].forEach(([m, v]) => C.tone(V, { type: 'sawtooth', f: mtof(m), detune: rnd(-5, 5), a: 0.3, hold: 0.6, d: 2.2, vol: v, to: lp }));
      C.noise(V, { color: 'pink', filter: 'bandpass', f: 300, f1: 900, slide: 0.7, q: 0.8, a: 0.5, d: 2.0, vol: 0.26 });
      grains(V, { color: 'white', filter: 'bandpass', q: 1.4, list: pebbles(14, 0.3, 1.9, 2000, 5500, 0.1, 0.25, 0.003, 0.009) });
      C.noise(V, { color: 'white', filter: 'highpass', f: 4500, a: 0.9, d: 2.0, vol: 0.05 });
    }
  },
  // 대기실에서 도구 고름 (도구마다 다른 소리, 끝에 도 · 미 · 솔 · 라 중 하나로 고른 느낌)
  //   pick: 돌 톡 + 쇠 칭 / lamp: 딸깍 + 따뜻한 화아 + 반짝 / hook: 휙 + 찰칵-칭 / shield: 나무 퉁 + 쇠판 와앙
  toolPick(p, tool) {
    const V = vo(p, { key: 'toolPick', max: 2, life: 0.95, rev: 0.3 });
    if (!V) return;
    if (tool === 'pick') {
      C.noise(V, { color: 'white', filter: 'bandpass', f: 3000, q: 1, a: 0.0008, d: 0.03, vol: 0.4 });
      C.tone(V, { type: 'triangle', f: 330, f1: 160, a: 0.001, d: 0.07, vol: 0.28 });
      C.fm(V, { f: vary(1980, 20), ratio: 2.76, index: 1.8, index1: 0.05, a: 0.001, d: 0.45, vol: 0.08 });
      mallet(V, mtof(84), 0.09, 0.13, 0.35);
    } else if (tool === 'lamp') {
      C.noise(V, { color: 'white', filter: 'highpass', f: 4500, a: 0.0005, d: 0.012, vol: 0.22 });
      C.noise(V, { color: 'pink', filter: 'bandpass', f: 400, f1: 2400, q: 1, a: 0.05, d: 0.4, vol: 0.22 });
      C.tone(V, { type: 'triangle', f: mtof(76), a: 0.03, hold: 0.1, d: 0.6, vol: 0.08 });
      C.tone(V, { type: 'sine', f: mtof(83), a: 0.05, hold: 0.1, d: 0.6, vol: 0.06 });
      bell(V, mtof(88), 0.1, 0.075, 0.5);
    } else if (tool === 'hook') {
      C.noise(V, { color: 'white', filter: 'bandpass', f: 700, f1: 3600, q: 1.2, a: 0.03, d: 0.18, vol: 0.28 });
      ring(V, { f: 2350, ratio: 1.47, index: 1.4, list: [{ t: 0.11, v: 0.09, tau: 0.025 }, { t: 0.165, v: 0.075, tau: 0.08, df: 1.06 }] });
      mallet(V, mtof(91), 0.17, 0.11, 0.3);
    } else if (tool === 'shield') {
      C.tone(V, { type: 'sine', f: 210, f1: 120, a: 0.001, d: 0.12, vol: 0.38 });
      C.noise(V, { color: 'white', filter: 'bandpass', f: 900, q: 2, a: 0.0008, d: 0.05, vol: 0.32 });
      C.fm(V, { f: vary(590, 15), ratio: 1.73, index: 2, index1: 0.1, a: 0.001, d: 0.8, vol: 0.09, to: am(V, { f: 6.5, d: 0.85, depth: 0.4 }) });
      mallet(V, mtof(81), 0.08, 0.13, 0.35);
    } else {
      mallet(V, mtof(79), 0, 0.13, 0.3);
    }
  },
  // 3 · 2 · 1: 똑 + 둥 + 띵 (도 · 레 · 미로 올라감) / 출발(0): 밝은 솔-도-미 화음 + 위로 쉭 + 쿵 + 반짝
  countdown(p, n) {
    const V = vo(p, { key: 'countdown', max: 2, life: n ? 0.6 : 1.3, rev: 0.3 });
    if (!V) return;
    if (n > 0) {
      const m = { 3: 72, 2: 74, 1: 76 }[n] || 72;
      C.noise(V, { color: 'white', filter: 'bandpass', f: 1700, q: 5, a: 0.0006, d: 0.04, vol: 0.5 });
      C.tone(V, { type: 'sine', f: 160, f1: 80, a: 0.001, d: 0.14, vol: 0.35 });
      C.fm(V, { f: mtof(m), ratio: 2, index: 1.1, index1: 0.1, a: 0.001, d: 0.42, vol: 0.16 });
      C.tone(V, { type: 'triangle', f: mtof(m + 12), a: 0.001, d: 0.18, vol: 0.05 });
    } else {
      [79, 84, 88].forEach((m, i) => C.fm(V, { f: mtof(m), ratio: 2, index: 1, index1: 0.1, a: 0.002, d: 0.95, vol: 0.1, at: i * 0.012 }));
      C.tone(V, { type: 'triangle', f: mtof(48), a: 0.002, hold: 0.1, d: 0.6, vol: 0.16 });
      C.noise(V, { color: 'white', filter: 'bandpass', f: 500, f1: 5000, slide: 0.35, q: 1, a: 0.03, d: 0.45, vol: 0.22 });
      C.tone(V, { type: 'sine', f: 120, f1: 50, a: 0.002, d: 0.35, vol: 0.45 });
      chirps(V, { type: 'sine', list: [[0.12, 3136], [0.22, 3951], [0.34, 4186]].map(([t, f]) => ({ t, f, d: 0.1, v: 0.04, a: 0.001, hold: 0.005, tau: 0.04 })) });
    }
  },
};

// 방패 들기 · 내리기 (방향만 다름)
function shieldMove(p, up) {
  const V = vo(p, { key: 'shield', max: 2, life: 0.5, rev: 0.2 });
  if (!V) return;
  const tk = up ? 0.1 : 0.12;
  C.noise(V, { color: 'pink', filter: 'bandpass', f: up ? 500 : 1500, f1: up ? 1600 : 500, q: 1.6, a: 0.025, d: 0.16, vol: 0.32 });
  C.tone(V, { type: 'triangle', f: vary(up ? 240 : 200, 60), f1: up ? 170 : 135, at: tk, d: 0.07, vol: 0.3, a: 0.001 });
  C.noise(V, { color: 'white', filter: 'bandpass', f: vary(1100, 150), q: 2.5, at: tk, d: 0.05, vol: 0.3, a: 0.0008 });
  C.fm(V, { f: vary(up ? 1320 : 1100, 60), ratio: 2.76, index: 1.2, at: tk + 0.005, d: 0.22, vol: up ? 0.05 : 0.035, a: 0.001 });
}
