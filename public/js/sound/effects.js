// 효과음 (8단계). 파일 없이 core.js의 목소리 · 악기로 만들어요.
// 모든 소리는 fx.이름(p, ...)으로 불러요. p는 그 일이 난 동굴 자리 { x, y }(m)이고, 화면 전체 소리(안내 · 결과 화면)는 null.
// 같은 소리도 부를 때마다 높이 · 거르기 · 박자를 조금씩 바꿔서 여러 번 들어도 똑같지 않아요.
// 소리를 켜기 전(audio 없음)에 불러도 괜찮아요: core의 voice()가 null을 주면 아무것도 안 함.
//
// 움직임
//   jump(p)              뛰어오름: 가벼운 휙 + 작은 "훕"
//   land(p, v)           내려앉음: v(부딪힌 빠르기 m/s, 2~20)가 클수록 톡 → 쿵 + 자갈 튐
//   step(p, surface)     발소리: 'rock'(돌, 사각) · 'plank'(얇은 나무 판, 통). 아주 짧고 작게
//   rung(p)              사다리 칸 · 밧줄을 잡음: 나무 딱 + 가끔 밧줄 삐걱
//   bump(p)              천장에 머리 콩: 헬멧 통 + 아래로 떨어지는 "뽕"
//   ledge(p)             턱을 짚고 올라감: 손 짚음 + 바위 긁힘 + "끙"
//   drop(p)              얇은 판 아래로 내려감: 판이 휘청 + 아래로 휙
// 기절 · 살아남
//   stun(p, cause)       기절: 'fall'(떨어져 쿵) · 'rock'(돌에 퍽) · 'o2'(숨이 막혀 헉…) + 머리 위 새 지저귐
//   wake(p)              일어남: 위로 오르는 맑은 종 (일으키는 소리 reviveTick의 끝음과 이어짐)
//   reviveTick(p, k)     동료가 일으키는 중 (0.25초마다): k(0~1)만큼 음이 한 칸씩 올라가요
//   heartbeat(p, k)      기절해서 죽어 가는 중 (한 박마다): k(0~1)가 클수록 크고 빠른 두근
//   die(p)               사망: 슬프지만 귀여운 내림 음 + 유령이 스르르 떠오름
//   wipe(null)           모두 쓰러짐: 낮게 무너지는 어두운 화음
//   spawn(p)             시작 자리에 나타남: 퐁 + 반짝
//   join(null) · leave(null)  사람이 들어옴 · 나감 (안내 소리)
//   flag(p)              시험 동굴 깃발 도착: 짧은 나팔
// 밧줄
//   creak(p, k)          떨어지던 사람을 밧줄이 잡음: 탁 + 둥 떨림 + 삐걱 (k 0~1 세기)
//   ropeStrain(p, k)     밧줄이 무게로 팽팽함 (0.5초마다): 섬유가 끼익 · 바스락. 가끔 쉬어서 귀찮지 않게
//   slip(p)              밧줄에 끌려 미끄러짐: 바닥 긁힘 + 자갈 + "어어"
//   hold(p)              다시 버팀: 발 딛음 + 짧은 삐걱 + "휴"
// 산소 · 기름
//   o2low(p)             내 산소가 얼마 안 남음: 가쁜 숨 + 높은 "삐-뽀" + 공기방울
//   tank(p)              산소 구역에 들어서서 산소가 가득 참 (예전 산소통 주움과 같은 소리): 칙 + 밝게 오름
//   tankBack(p) · jarBack(p)  (산소통 · ) 기름 항아리가 다시 생김: 아주 작은 반짝 (산소는 차갑게, 기름은 따뜻하게). 산소통은 산소 구역으로 바뀌어 지금은 jarBack만 씀
//   jar(p)               기름 항아리 주움: 꿀렁꿀렁 + 등불이 화르륵 밝아짐
//   oilLow(null)         탐험대 기름이 얼마 안 남음: 등불이 푸득 + 낮은 경고 셋
//   oilOut(null)         기름이 바닥남: 불꽃이 떨리며 꺼짐 + 어둠이 내려앉는 낮은 소리
// 보석
//   gem(p)               작은 보석 캠: 딱 + 수정 띵띵
//   gemBig(p)            큰 보석을 같이 캠: 쩍 + 빠른 오름 + 반짝 화음
//   gemDrop(p, n)        보석 n개를 흘림: 돌바닥에 튀며 짤랑짤랑
//   pick(p)              흘린 보석을 주움: 작게 띵
//   mine(p, k)           캐는 중 (0.12초마다): 곡괭이 딱. k(0~1)가 클수록 돌 소리는 줄고 수정 울림이 높고 밝아짐
// 낙석
//   rumble(p)            낙석 예고 (1초 전): 천장이 우르르 + 돌가루가 사르르
//   rockFall(p)          돌이 떨어지기 시작: 딱 + 휘잉
//   crash(p, hit)        돌이 바닥에 쿵. hit이면 누가 맞아서 헬멧 "콩"이 더해짐
// 승강기 · 결과 화면
//   liftIn(null, n, need)  승강기에 한 명 탐 (need 명 중 n 명): 딸깍 + 사람이 찰수록 높아지는 종
//   lift(null)           승강기 출발: 딩-동 + 모터 웅 + 사슬 덜그럭 (3초쯤)
//   liftArrive(null)     승강기가 바닥에 닿음: 쿵 철컹 + 딩
//   tick(null, k)        결과 화면 보석 세기 (아주 자주): k(0~1)만큼 음계를 따라 올라감
//   star(null, on)       별: on이면 반짝 (연달아 나오면 한 칸씩 높아짐), 아니면 둔하게 툭
//   title(null)          칭호 붙음: 짧은 나팔 "따-단"
//   clear(null)          층 통과 노래 (2초쯤, 밝게)
//   fail(null)           층 실패 노래 (2초쯤, 슬프지만 웃기게)
// 물
//   drip(p, big, bus)    물방울: 맑은 "똑"(높이가 뚝 떨어짐). big이면 크고 낮게 + 튄 물방울. bus를 'amb'로 주면 분위기음 크기를 따라감
import * as C from './core.js';

const R = C.rnd, vary = C.vary, pick = C.pick, mt = C.mtof;
const cl = (v, a, b) => (v > b ? b : v >= a ? v : a); // 숫자가 아니면(NaN) a

// 효과음 목소리 하나 (p가 없으면 가운데)
function V(p, o) { return C.voice(Object.assign({ bus: 'sfx', at: p || null }, o)); }

// ---------- 공용 악기 ----------
// 손으로 만든 크기 조절 하나 (떨림 · 흔들림에 씀). 목소리가 있을 때만 불러요.
function gainNode(v, value, to) { const g = C.audio().createGain(); g.gain.value = value; g.connect(to || v.in); return g; }

// 삐걱: 끊겼다 미끄러지는 떨림(톱니)을 나무 · 밧줄 공명(거르기 둘)에 통과시킴.
// 높이를 낮은 잡음으로 흔들어서 끽끽이 매번 불규칙해요. { f(떨림 빠르기 Hz), f1, jit(흔들림, 센트쯤), res(공명 높이), q, a, d, hold, vol, at, to }
function creakT(v, o) {
  const at = o.at || 0, d = o.d || 0.3, res = o.res || 900, q = o.q || 4;
  const b1 = C.filter(v, { type: 'bandpass', f: res, q, at, to: o.to });
  const b2 = C.filter(v, { type: 'bandpass', f: res * R(2.1, 2.7), q: q * 1.4, at, to: o.to });
  const lift = Math.sqrt(q * res / ((o.f + (o.f1 || o.f)) / 2)); // 좁은 거르기에서 줄어드는 만큼 키움 (vol이 들리는 크기와 비슷하게)
  const t = C.tone(v, { type: 'sawtooth', f: o.f, f1: o.f1, glide: 'lin', a: o.a || 0.02, d, hold: o.hold == null ? d * 0.45 : o.hold, vol: o.vol * lift, at, to: b1 });
  t.g.connect(b2);
  if (o.jit) C.noise(v, { color: 'brown', filter: 'lowpass', f: o.jf || 45, vol: o.jit * 11, a: 0.004, d, hold: d * 0.8, at, to: t.os.detune }); // 갈색 잡음을 낮게 거르면 크기가 1/11쯤
}
// 톡톡 튀는 잔소리 (자갈 · 밧줄 섬유 · 사슬): 낮은 톱니가 꺾이는 순간만 남기고,
// 하나의 잡음으로 간격과 세기를 함께 흔들어 불규칙하게 함. { rate, rate1, jit, f, q, a, d, hold, vol, at, to }
function crackle(v, o) {
  const at = o.at || 0, d = o.d || 0.3;
  const bp = C.filter(v, { type: 'bandpass', f: o.f || 3000, q: o.q || 2, at, to: o.to });
  const am = gainNode(v, 0.25, bp);
  const t = C.tone(v, { type: 'sawtooth', f: o.rate || 20, f1: o.rate1, glide: 'lin', a: o.a || 0.01, d, hold: o.hold == null ? d * 0.5 : o.hold, vol: o.vol * 8, at, to: am });
  const n = C.noise(v, { color: 'brown', filter: 'lowpass', f: (o.rate1 || o.rate || 20) * 1.5, vol: 12, a: 0.004, d, hold: d * 0.8, at, to: am.gain }); // 세기: 0.25 ± 0.9쯤 (가끔 빠짐)
  const jg = gainNode(v, (o.jit || 700) / 0.9, t.os.detune); n.g.connect(jg); // 간격: ± jit 센트쯤
}
// 작은 목소리 느낌 (말은 없음): 톱니를 입모양 거르기 둘에 통과 + 앞에 숨소리. { f, f1, form:[첫째, 둘째], a, d, vol, vib, breath, at }
function vox(v, o) {
  const at = o.at || 0, F = o.form || [700, 1150], d = o.d || 0.15;
  const f1 = C.filter(v, { type: 'bandpass', f: F[0], q: 3.5, at }), f2 = C.filter(v, { type: 'bandpass', f: F[1], q: 5, at });
  const t = C.tone(v, { type: 'sawtooth', f: o.f, f1: o.f1, slide: o.slide, a: o.a || 0.012, d, vol: o.vol, at, vib: o.vib, to: f1 });
  t.g.connect(f2);
  if (o.breath !== 0) C.noise(v, { color: 'pink', filter: 'bandpass', f: F[1] * 1.6, q: 1.2, a: 0.006, d: Math.min(0.12, d * 0.6), vol: o.vol * (o.breath || 0.5), at: Math.max(0, at - 0.015) });
}
// 수정 띵: 맑은 종(FM, 어긋난 배음) + 더 높은 어긋난 울림이 빨리 사라짐
function ting(v, o) {
  const at = o.at || 0;
  C.fm(v, { f: o.f, ratio: o.ratio || R(3.46, 3.54), index: o.index || 1.3, index1: 0.02, bright: 0.2, a: 0.0015, d: o.d, vol: o.vol, at });
  C.tone(v, { type: 'sine', f: o.f * R(2.74, 2.79), a: 0.001, d: o.d * 0.3, vol: o.vol * 0.4, at });
}
// 쇠종 (승강기 · 결과): 둥근 종 + 위 소리
function bell(v, f, at, d, vol) {
  C.fm(v, { f, ratio: 1.4, index: 2.4, index1: 0.08, bright: 0.45, a: 0.002, d, vol, at });
  C.tone(v, { type: 'sine', f: f * 2.01, a: 0.002, d: d * 0.45, vol: vol * 0.35, at });
}
// 나팔 · 노래 소리 모양 (배음 세기)
const brass = () => C.wave('fx-brass', [1, 0.72, 0.5, 0.36, 0.25, 0.17, 0.11, 0.07, 0.04]);
const lead = () => C.wave('fx-lead', [1, 0.28, 0.42, 0.12, 0.18, 0.05, 0.08]);
const box = () => C.wave('fx-box', [1, 0.04, 0.3, 0.02, 0.1, 0, 0.04]);

// 다섯 음계 (도레미솔라)
const PENTA = [0, 2, 4, 7, 9];
const penta = (base, i) => base + Math.floor(i / 5) * 12 + PENTA[((i % 5) + 5) % 5];
const REVIVE = [67, 69, 72, 74, 76, 79, 81, 84]; // 일으키는 동안 오르는 음 (솔4 → 도6), wake가 도로 이어받음

let starAt = -9, starN = 0; // 별이 연달아 나오면 한 칸씩 높게

export const fx = {
  // ================= 움직임 =================
  jump(p) {
    const v = V(p, { key: 'jump', max: 4, life: 0.32, rev: 0.12, vol: R(0.85, 1) }); if (!v) return;
    const f = vary(470, 110);
    C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(650, 120), f1: vary(2600, 250), q: 1.3, a: 0.025, d: 0.2, vol: 0.32 }); // 휙
    vox(v, { f, f1: f * R(1.18, 1.32), a: 0.01, d: 0.1, vol: 0.5, form: [vary(720, 70), vary(1180, 90)], at: 0.012, breath: 0.4 }); // 훕
    C.tone(v, { type: 'sine', f: vary(240, 70), f1: vary(560, 70), a: 0.003, d: 0.09, vol: 0.13 }); // 통 (몸이 튀어 오름)
  },
  land(p, sp) {
    const k = cl(((sp == null ? 4 : sp) - 2) / 14, 0, 1);
    const v = V(p, { key: 'land', max: 4, life: 0.3 + k * 0.5, rev: 0.1 + k * 0.12, vol: 0.5 + k * 0.5 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'lowpass', f: vary(900 + k * 900, 200), f1: 260, slide: 0.08, q: 1.1, a: 0.002, d: 0.06 + k * 0.12, vol: 0.4 + k * 0.25 }); // 톡 (발 닿음)
    C.tone(v, { type: 'sine', f: vary(150 - k * 45, 90), f1: 58, a: 0.003, d: 0.08 + k * 0.22, vol: 0.16 + k * 0.38 }); // 몸통 쿵
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(2700, 350), q: 2.5, a: 0.002, d: 0.03, vol: 0.06 + k * 0.08, at: R(0.012, 0.03) }); // 장비 달그락
    if (k > 0.3) {
      C.noise(v, { color: 'brown', filter: 'lowpass', f: vary(420, 150), a: 0.003, d: 0.18 + k * 0.3, vol: 0.55 * k }); // 무거운 흙 쿵
      const n = Math.round(1 + k * 3);
      for (let i = 0; i < n; i++) C.noise(v, { color: 'white', filter: 'bandpass', f: R(2200, 5500), q: R(4, 10), a: 0.001, d: R(0.015, 0.045), vol: R(0.1, 0.22) * k, at: 0.03 + R(0.01, 0.06 + k * 0.2) * (1 + i * 0.5) }); // 자갈 튐
    }
  },
  step(p, surface) {
    const v = V(p, { key: 'step', max: 6, life: 0.16, rev: 0.05, vol: R(0.7, 1) }); if (!v) return;
    if (surface === 'plank') {
      C.tone(v, { type: 'triangle', f: vary(230, 160), f1: vary(185, 120), a: 0.0015, d: 0.07, vol: 0.1 }); // 속 빈 통
      C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(1150, 300), q: 2, a: 0.001, d: 0.03, vol: 0.13 }); // 판 톡
      if (Math.random() < 0.2) creakT(v, { f: R(60, 90), f1: R(40, 60), jit: 60, res: vary(700, 150), q: 3, a: 0.01, d: 0.08, vol: 0.03, at: 0.015 }); // 가끔 낮은 끽
    } else {
      C.noise(v, { color: 'white', filter: 'bandpass', f: vary(1800, 450), q: R(1.2, 2.4), a: R(0.002, 0.008), d: R(0.045, 0.07), vol: 0.3 }); // 사각 (자갈)
      C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(650, 250), q: 0.9, a: 0.001, d: 0.05, vol: 0.7 }); // 둔한 톡
      if (Math.random() < 0.15) C.noise(v, { color: 'white', filter: 'bandpass', f: R(3000, 5000), q: 8, a: 0.001, d: 0.02, vol: 0.06, at: R(0.03, 0.07) }); // 작은 돌 하나
    }
  },
  rung(p) {
    const v = V(p, { key: 'rung', max: 4, life: 0.26, rev: 0.08, vol: R(0.65, 0.95) }); if (!v) return;
    const f = vary(700, 180);
    C.tone(v, { type: 'triangle', f, f1: f * 0.95, a: 0.001, d: 0.05, vol: 0.13 }); // 나무 딱
    C.tone(v, { type: 'sine', f: f * R(2.3, 2.7), a: 0.001, d: 0.022, vol: 0.05 });
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(2400, 400), q: 2, a: 0.001, d: 0.016, vol: 0.1 }); // 손 닿음
    if (Math.random() < 0.45) creakT(v, { f: R(55, 90), f1: R(70, 130), jit: 90, res: vary(950, 250), q: 4, a: 0.02, d: R(0.08, 0.18), vol: R(0.025, 0.05), at: R(0.01, 0.03) }); // 밧줄 삐걱
  },
  bump(p) {
    const v = V(p, { key: 'bump', max: 2, life: 0.4, rev: 0.15 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'lowpass', f: 1500, a: 0.001, d: 0.04, vol: 0.21 }); // 콩 (부딪힘)
    C.fm(v, { f: vary(330, 70), f1: vary(250, 70), ratio: 1.47, index: 1.6, index1: 0.2, a: 0.001, d: 0.16, vol: 0.16 }); // 헬멧이 통
    C.tone(v, { type: 'sine', f: vary(640, 60), f1: vary(300, 60), a: 0.003, d: 0.17, vol: 0.08, at: 0.012 }); // 뽕 (아래로)
    C.noise(v, { color: 'white', filter: 'highpass', f: 3800, a: 0.01, d: 0.13, vol: 0.035, at: R(0.05, 0.1) }); // 천장 부스러기
  },
  ledge(p) {
    const v = V(p, { key: 'ledge', max: 3, life: 0.36, rev: 0.12 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(1300, 250), q: 1.2, a: 0.001, d: 0.045, vol: 0.28 }); // 손 짚음
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(1900, 300), f1: vary(1100, 200), q: 3, a: 0.025, d: 0.2, vol: 0.12, at: 0.02 }); // 바위 긁힘
    vox(v, { f: vary(380, 90), f1: vary(480, 90), a: 0.03, d: 0.15, vol: 0.32, form: [vary(600, 60), vary(1000, 90)], at: 0.05, breath: 0.6 }); // 끙
  },
  drop(p) {
    const v = V(p, { key: 'drop', max: 3, life: 0.4, rev: 0.15 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(950, 200), q: 2, a: 0.001, d: 0.03, vol: 0.2 }); // 판 톡
    C.tone(v, { type: 'triangle', f: vary(150, 90), f1: vary(118, 90), vib: [R(14, 19), 70], a: 0.004, d: 0.22, vol: 0.2 }); // 판이 휘청
    creakT(v, { f: R(40, 60), f1: R(85, 120), jit: 80, res: vary(700, 150), q: 3.5, a: 0.03, d: 0.22, vol: 0.06 }); // 끼익
    C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(1900, 250), f1: 600, q: 1.2, a: 0.05, d: 0.28, vol: 0.14, at: 0.05 }); // 아래로 휙
  },

  // ================= 기절 · 살아남 =================
  stun(p, cause) {
    const v = V(p, { key: 'stun', max: 3, life: 1.2, rev: 0.22 }); if (!v) return;
    if (cause === 'o2') {
      // 헉 (들이켜다 막힘) → 후우… (기운이 빠짐) → 털썩
      C.noise(v, { color: 'pink', filter: 'bandpass', f: 900, f1: 2300, q: 2.2, a: 0.14, d: 0.26, vol: 0.2 });
      vox(v, { f: vary(520, 50), f1: vary(600, 50), a: 0.01, d: 0.07, vol: 0.18, form: [800, 1300], at: 0.22, breath: 0 }); // 컥
      vox(v, { f: vary(360, 40), f1: vary(150, 30), a: 0.06, d: 0.75, vol: 0.32, form: [620, 1000], vib: [5.5, 35], at: 0.36, breath: 0.6 });
      C.tone(v, { type: 'sine', f: 120, f1: 50, a: 0.004, d: 0.2, vol: 0.25, at: 0.95 });
    } else {
      if (cause === 'rock') {
        C.noise(v, { color: 'white', filter: 'bandpass', f: vary(2100, 250), q: 1.4, a: 0.001, d: 0.07, vol: 0.4 }); // 돌 퍽
        C.fm(v, { f: vary(240, 60), ratio: 2.31, index: 4, index1: 0.2, a: 0.001, d: 0.12, vol: 0.22 }); // 돌끼리 딱
        C.fm(v, { f: vary(310, 50), f1: 230, ratio: 1.47, index: 1.6, index1: 0.2, a: 0.001, d: 0.2, vol: 0.2, at: 0.01 }); // 헬멧 콩
      } else {
        C.noise(v, { color: 'brown', filter: 'lowpass', f: 520, f1: 160, a: 0.002, d: 0.32, vol: 0.85 }); // 털썩
        C.noise(v, { color: 'pink', filter: 'bandpass', f: vary(1500, 200), q: 1, a: 0.001, d: 0.05, vol: 0.2 });
      }
      C.tone(v, { type: 'sine', f: vary(115, 60), f1: 58, a: 0.002, d: 0.3, vol: 0.4 }); // 쿵
      C.tone(v, { type: 'triangle', f: vary(720, 60), f1: 210, a: 0.02, d: 0.65, vol: 0.09, vib: [7, 60], at: 0.08 }); // 휘유~ (어질)
    }
    // 머리 위를 도는 새 지저귐: 가까워졌다 멀어지며 작아짐
    const b = V(p, { key: 'birds', max: 3, life: 1.4, rev: 0.32, t: cause === 'o2' ? 0.9 : 0.25 }); if (!b) return;
    const base = mt(pick([88, 89, 91])) * vary(1, 10), steps = [1, 1.335, 1.122, 1.5, 1.26];
    const amp = [0.65, 1, 0.75, 0.5, 0.3], gap = R(0.17, 0.21);
    for (let i = 0; i < 5; i++) C.tone(b, { type: 'sine', f: base * steps[i], f1: base * steps[i] * R(1.18, 1.3), slide: 0.035, a: 0.004, d: 0.09, vol: 0.09 * amp[i], at: i * gap + R(-0.01, 0.01) });
  },
  wake(p) {
    const v = V(p, { key: 'wake', max: 2, life: 1.05, rev: 0.32 }); if (!v) return;
    const tr = vary(1, 6), up = [72, 76, 79, 84], g = R(0.05, 0.065);
    C.tone(v, { type: 'sine', f: 300, f1: 1200, a: 0.04, d: 0.25, vol: 0.06 }); // 슈욱 (일어섬)
    up.forEach((m, i) => C.tone(v, { type: 'triangle', f: mt(m) * tr, a: 0.003, d: 0.26 + i * 0.06, vol: 0.13, at: 0.03 + i * g }));
    C.fm(v, { f: mt(88) * tr, ratio: 3.5, index: 1, index1: 0.02, bright: 0.25, a: 0.002, d: 0.7, vol: 0.08, at: 0.03 + 4 * g }); // 위에서 반짝
  },
  reviveTick(p, k) {
    k = cl(k || 0, 0, 1);
    const v = V(p, { key: 'revive', max: 3, life: 0.36, rev: 0.22, vol: 0.55 + 0.45 * k }); if (!v) return;
    const f = mt(REVIVE[Math.min(REVIVE.length - 1, Math.floor(k * REVIVE.length))]) * vary(1, 4);
    C.tone(v, { type: 'sine', f: f * 0.97, f1: f, slide: 0.03, a: 0.006, d: 0.3, vol: 0.17 }); // 퐁
    C.tone(v, { type: 'triangle', f: f * 2, a: 0.002, d: 0.06, vol: 0.04 });
    C.noise(v, { color: 'white', filter: 'bandpass', f: Math.min(14000, f * 4), q: 5, a: 0.01, d: 0.12, vol: 0.03 + 0.05 * k }); // 반짝 숨
  },
  heartbeat(p, k) {
    k = cl(k || 0, 0, 1);
    const v = V(p, { key: 'heart', max: 2, life: 0.55, rev: 0.06, vol: 0.4 + 0.6 * k }); if (!v) return;
    const gap = 0.26 - 0.1 * k, d = 0.17 - 0.05 * k;
    [[0, 1], [gap, 0.72]].forEach(([at, s]) => {
      C.tone(v, { type: 'sine', f: vary(64, 40), f1: 40, a: 0.006, d, vol: 0.6 * s, at }); // 두
      C.noise(v, { color: 'pink', filter: 'lowpass', f: 260 + 140 * k, a: 0.003, d: d * 0.6, vol: 0.4 * s, at }); // 둔한 쿵 (작은 스피커에서도 들리게)
    });
    C.tone(v, { type: 'triangle', f: 118, f1: 70, a: 0.004, d: 0.08, vol: 0.12 });
  },
  die(p) {
    const v = V(p, { key: 'die', max: 2, life: 2.5, rev: 0.45 }); if (!v) return;
    const w = box(), tr = vary(1, 10), lp = C.filter(v, { type: 'lowpass', f: 3200, q: 0.7 });
    // 오르골처럼 슬픈 내림 (미 도 라 미)
    [[76, 0, 0.5], [72, 0.24, 0.5], [69, 0.48, 0.55], [64, 0.76, 1.1]].forEach(([m, at, d]) => C.tone(v, { wave: w, f: mt(m) * tr, a: 0.004, d, vol: 0.1, at: at + R(0, 0.015), to: lp }));
    // 유령이 스르르 떠오름: 숨 같은 바람 + "우우" (위로)
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 500, f1: 2600, slide: 1.3, q: 7, a: 0.45, d: 1.5, vol: 0.25, at: 0.9 });
    C.tone(v, { type: 'sine', f: mt(64) * tr, f1: mt(76) * tr, slide: 1.2, a: 0.45, d: 1.4, vol: 0.06, vib: [5, 22], at: 0.95 });
    C.tone(v, { type: 'sine', f: mt(100) * tr, a: 0.002, d: 0.5, vol: 0.035, at: 1.75 }); // 마지막 반짝
  },
  wipe() {
    C.duck(0.6, 0.8, 1.6);
    const v = V(null, { key: 'wipe', max: 1, life: 2.7, rev: 0.5 }); if (!v) return;
    C.tone(v, { type: 'sine', f: 78, f1: 28, a: 0.004, d: 1.3, vol: 0.55 }); // 쿠웅
    C.noise(v, { color: 'brown', filter: 'lowpass', f: 800, f1: 130, slide: 1.6, a: 0.008, d: 2.2, vol: 0.85 }); // 무너짐
    C.noise(v, { color: 'white', filter: 'bandpass', f: 2600, f1: 1200, q: 0.9, a: 0.002, d: 0.6, vol: 0.12 }); // 파편
    const lp = C.filter(v, { type: 'lowpass', f: 2400, f1: 260, d: 2.2, q: 2.5 });
    for (const m of [55, 58, 61]) { const f = mt(m); C.tone(v, { type: 'sawtooth', f, f1: f * 0.89, slide: 2.2, a: 0.012, d: 2.5, vol: 0.12, detune: R(-9, 9), to: lp, at: 0.03 }); } // 어두운 화음이 내려앉음
  },
  spawn(p) {
    const v = V(p, { key: 'spawn', max: 4, life: 0.6, rev: 0.28 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'lowpass', f: vary(1700, 250), f1: 300, q: 0.8, a: 0.012, d: 0.3, vol: 0.3 }); // 퐁 (연기)
    C.tone(v, { type: 'sine', f: vary(300, 90), f1: vary(720, 90), a: 0.004, d: 0.12, vol: 0.14 }); // 뽁
    const r = mt(pick([84, 86, 88, 91])), st = [1, 1.335, 1.5, 2];
    for (let i = 0; i < 3; i++) C.tone(v, { type: 'sine', f: r * st[i + (Math.random() < 0.5 ? 1 : 0)] * vary(1, 8), a: 0.002, d: 0.24, vol: 0.05, at: 0.05 + i * R(0.04, 0.06) }); // 반짝
  },
  join() {
    const v = V(null, { key: 'ui', max: 4, life: 0.62, rev: 0.1 }); if (!v) return;
    C.tone(v, { type: 'sine', f: vary(480, 30), f1: 1000, slide: 0.05, a: 0.003, d: 0.08, vol: 0.14 }); // 뽀
    C.fm(v, { f: mt(81), ratio: 2, index: 0.7, index1: 0.05, a: 0.003, d: 0.3, vol: 0.12, at: 0.07 }); // 라
    C.fm(v, { f: mt(88), ratio: 2, index: 0.6, index1: 0.05, a: 0.003, d: 0.4, vol: 0.11, at: 0.15 }); // 미
  },
  leave() {
    const v = V(null, { key: 'ui', max: 4, life: 0.5, rev: 0.1 }); if (!v) return;
    C.fm(v, { f: mt(81), ratio: 2, index: 0.6, index1: 0.05, a: 0.003, d: 0.22, vol: 0.1 });
    C.fm(v, { f: mt(74), ratio: 2, index: 0.5, index1: 0.05, a: 0.003, d: 0.35, vol: 0.1, at: 0.1 });
    C.tone(v, { type: 'sine', f: vary(800, 30), f1: 380, slide: 0.08, a: 0.003, d: 0.1, vol: 0.08, at: 0.2 }); // 뿅 (나감)
  },
  flag(p) {
    C.duck(0.4, 0.6, 0.8);
    const v = V(p, { key: 'flag', max: 2, life: 1.3, rev: 0.28 }); if (!v) return;
    const w = brass(), lp = C.filter(v, { type: 'lowpass', f: vary(1600, 100), f1: 4200, d: 0.45, q: 1.4 });
    const r = pick([0, 2]) + 72, g = R(0.085, 0.1), tr = vary(1, 6); // 사람마다 조금 다른 높이 · 빠르기
    [[0, 0], [4, 1], [7, 2]].forEach(([m, i]) => C.tone(v, { wave: w, f: mt(r + m) * tr, a: 0.006, d: 0.11, vol: 0.12, at: i * g, to: lp }));
    C.tone(v, { wave: w, f: mt(r + 12) * tr, a: 0.01, d: 0.9, hold: 0.15, vol: 0.12, vib: [5.5, 14], at: 3 * g + 0.02, to: lp }); // 따-
    C.tone(v, { wave: w, f: mt(r + 16) * tr, a: 0.012, d: 0.85, hold: 0.12, vol: 0.07, at: 3 * g + 0.02, to: lp }); // 화음
    C.noise(v, { color: 'white', filter: 'highpass', f: 6500, a: 0.04, d: 0.6, vol: 0.05, at: 0.3 }); // 반짝
  },

  // ================= 밧줄 =================
  creak(p, k) {
    k = cl(k == null ? 0.5 : k, 0, 1);
    const v = V(p, { key: 'creak', max: 3, life: 0.4 + k * 0.3, rev: 0.16, vol: 0.5 + 0.5 * k }); if (!v) return;
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(1500, 250), q: 1.5, a: 0.001, d: 0.025, vol: 0.25 }); // 탁 (팽팽해짐)
    const lp = C.filter(v, { type: 'lowpass', f: 2600, f1: 260, d: 0.3, q: 3 }), f = vary(95 + 35 * k, 90);
    C.tone(v, { type: 'sawtooth', f: f * 1.06, f1: f, slide: 0.05, a: 0.002, d: 0.3 + k * 0.2, vol: 0.2, to: lp }); // 둥 (줄이 떨림)
    C.tone(v, { type: 'sine', f: f * 0.5, a: 0.003, d: 0.22, vol: 0.25 * k });
    creakT(v, { f: R(60, 95), f1: R(30, 50), jit: 110, res: vary(850, 200), q: 4, a: 0.03, d: 0.25 + k * 0.25, vol: 0.04 + k * 0.06, at: 0.03 }); // 끼이익
  },
  ropeStrain(p, k) {
    k = cl(k || 0, 0, 1);
    if (Math.random() > 0.4 + 0.45 * k) return; // 가끔 쉼: 매번 나면 귀찮음
    const v = V(p, { key: 'strain', max: 2, life: 0.55, rev: 0.14, vol: 0.3 + 0.5 * k, t: R(0, 0.25) }); if (!v) return;
    const c = Math.random();
    if (c < 0.5) creakT(v, { f: R(26, 45), f1: R(40, 70), jit: 120, res: vary(600 + 300 * k, 200), q: R(3, 5), a: R(0.05, 0.12), d: R(0.25, 0.45), vol: 0.05 }); // 낮게 끼이익
    else if (c < 0.82) crackle(v, { rate: R(14, 24), jit: 900, f: vary(2600, 500), q: 4, a: 0.03, d: R(0.2, 0.35), vol: 0.045 }); // 섬유가 바스락
    else creakT(v, { f: R(90, 140), f1: R(70, 110), jit: 60, res: vary(1400, 300), q: 6, a: 0.02, d: R(0.1, 0.18), vol: 0.035 }); // 짧게 끽
  },
  slip(p) {
    const v = V(p, { key: 'slip', max: 3, life: 0.65, rev: 0.14, vol: 0.8 }); if (!v) return;
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(1400, 250), f1: vary(800, 150), q: 1.6, a: 0.03, d: 0.55, hold: 0.18, vol: 0.18 }); // 쓰윽 (끌림)
    C.noise(v, { color: 'brown', filter: 'lowpass', f: 520, a: 0.04, d: 0.5, hold: 0.15, vol: 0.35 });
    crackle(v, { rate: R(15, 22), jit: 800, f: vary(3000, 600), q: 3, a: 0.02, d: 0.5, hold: 0.2, vol: 0.1 }); // 자갈 톡톡
    vox(v, { f: vary(560, 70), f1: vary(390, 60), a: 0.02, d: 0.28, vol: 0.24, form: [720, 1180], vib: [6, 25], at: 0.03, breath: 0.3 }); // 어어
  },
  hold(p) {
    const v = V(p, { key: 'hold', max: 2, life: 0.5, rev: 0.12 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'lowpass', f: 900, a: 0.002, d: 0.08, vol: 0.55 }); // 발 딛음
    creakT(v, { f: R(45, 65), f1: R(70, 95), jit: 80, res: vary(820, 150), q: 4, a: 0.02, d: 0.2, vol: 0.05, at: 0.02 }); // 삐걱
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 1900, f1: 700, q: 1.6, a: 0.06, d: 0.32, vol: 0.25, at: 0.13 }); // 휴
  },

  // ================= 산소 · 기름 =================
  o2low(p) {
    const v = V(p, { key: 'o2low', max: 2, life: 0.8, rev: 0.18 }); if (!v) return;
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 1200, f1: 2500, q: 1.6, a: 0.07, d: 0.2, hold: 0.03, vol: 0.45 }); // 헉
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 1350, f1: 2700, q: 1.6, a: 0.06, d: 0.17, hold: 0.02, vol: 0.4, at: 0.19 }); // 헉
    const tr = vary(1, 10), g = R(0.13, 0.15);
    [[88, 0.36], [83, 0.36 + g]].forEach(([m, at]) => { // 삐-뽀 (높고 맑게: 기름 경고는 낮음)
      C.tone(v, { type: 'triangle', f: mt(m) * tr, a: 0.003, d: 0.12, vol: 0.2, at });
      C.tone(v, { type: 'sine', f: mt(m) * 2 * tr, a: 0.002, d: 0.05, vol: 0.06, at });
    });
    C.tone(v, { type: 'sine', f: vary(520, 80), f1: vary(1500, 80), slide: 0.05, a: 0.003, d: 0.07, vol: 0.1, at: 0.52 + g }); // 뽀글
  },
  tank(p) {
    const v = V(p, { key: 'tank', max: 2, life: 0.68, rev: 0.22 }); if (!v) return;
    C.noise(v, { color: 'white', filter: 'highpass', f: 3200, f1: 6500, a: 0.004, d: 0.4, vol: 0.12 }); // 칙 (공기)
    C.noise(v, { color: 'white', filter: 'bandpass', f: 4500, f1: 1800, q: 1, a: 0.01, d: 0.28, vol: 0.06 });
    const r = mt(pick([79, 81])) * vary(1, 6);
    [1, 1.26, 1.5].forEach((x, i) => C.tone(v, { type: 'sine', f: r * x, a: 0.002, d: 0.2, vol: 0.12, at: 0.03 + i * 0.045 }));
    C.fm(v, { f: r * 2, ratio: 3.5, index: 0.9, index1: 0.02, a: 0.002, d: 0.45, vol: 0.07, at: 0.165 }); // 반짝
  },
  tankBack(p) {
    const v = V(p, { key: 'back', max: 3, life: 0.75, rev: 0.5, vol: 0.6 }); if (!v) return;
    const r = mt(pick([91, 93, 96]));
    for (let i = 0; i < 3; i++) C.tone(v, { type: 'sine', f: mt(penta(91, i * 2 + (Math.random() < 0.5 ? 1 : 0))) * (r / mt(91)) * vary(1, 6), a: 0.03, d: 0.45, vol: 0.035, at: i * R(0.06, 0.08) });
    C.noise(v, { color: 'white', filter: 'highpass', f: 6000, a: 0.12, d: 0.5, vol: 0.025 }); // 사르르
  },
  jarBack(p) {
    const v = V(p, { key: 'back', max: 3, life: 0.85, rev: 0.5, vol: 0.6 }); if (!v) return;
    const r = mt(pick([69, 72])) * vary(1, 6);
    C.fm(v, { f: r * 2, ratio: 2, index: 0.8, index1: 0.05, a: 0.03, d: 0.6, vol: 0.05 }); // 따뜻한 반짝
    C.tone(v, { type: 'sine', f: r * 3, a: 0.04, d: 0.5, vol: 0.025, at: 0.08 });
    C.tone(v, { type: 'sine', f: r * 4, a: 0.04, d: 0.45, vol: 0.02, at: 0.15 });
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 400, f1: 900, q: 1, a: 0.15, d: 0.4, vol: 0.05 }); // 작은 화르
  },
  jar(p) {
    const v = V(p, { key: 'jar', max: 2, life: 0.95, rev: 0.22 }); if (!v) return;
    const lp = C.filter(v, { type: 'lowpass', f: 1400, q: 1 });
    for (let i = 0; i < 3; i++) { const f = vary(165 + i * 45, 70); C.tone(v, { type: 'sine', f, f1: f * R(2, 2.6), slide: 0.055, a: 0.005, d: 0.1, vol: 0.32, at: i * R(0.075, 0.1), to: lp }); } // 꿀렁꿀렁
    C.noise(v, { color: 'brown', filter: 'lowpass', f: 650, a: 0.02, d: 0.26, vol: 0.3 }); // 출렁
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 300, f1: 1700, q: 0.9, a: 0.16, d: 0.55, vol: 0.2, at: 0.22 }); // 화르륵 (등불이 커짐)
    C.tone(v, { type: 'triangle', f: mt(57), f1: mt(57) * 1.012, a: 0.18, d: 0.6, vol: 0.07, at: 0.26 }); // 따뜻한 화음
    C.tone(v, { type: 'sine', f: mt(64), a: 0.2, d: 0.6, vol: 0.06, at: 0.28 });
  },
  oilLow() {
    const v = V(null, { key: 'oil', max: 2, life: 1.4, rev: 0.25, vol: 1.25 }); if (!v) return;
    for (let i = 0; i < 4; i++) C.noise(v, { color: 'pink', filter: 'bandpass', f: R(500, 1400), q: 1, a: 0.002, d: R(0.03, 0.07), vol: R(0.12, 0.25), at: i * 0.065 + R(0, 0.04) }); // 푸득푸득
    const lp = C.filter(v, { type: 'lowpass', f: 950, q: 2 });
    [[57, 0.3, 0.2], [57, 0.56, 0.2], [53, 0.82, 0.5]].forEach(([m, at, d]) => C.tone(v, { type: 'square', f: mt(m), a: 0.01, d, vol: 0.12, at, to: lp })); // 둥 둥 둥-
  },
  oilOut() {
    C.duck(0.35, 0.5, 1.4);
    const v = V(null, { key: 'oil', max: 2, life: 2.6, rev: 0.4 }); if (!v) return;
    const tr = gainNode(v, 0.55);
    C.tone(v, { type: 'sine', f: 13, f1: 4, glide: 'lin', a: 0.01, d: 0.9, hold: 0.7, vol: 0.45, to: tr.gain }); // 떨림이 느려짐
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 1300, f1: 170, q: 1.2, a: 0.01, d: 0.95, vol: 0.5, to: tr }); // 푸르르… (꺼져 감)
    C.noise(v, { color: 'white', filter: 'highpass', f: 2600, a: 0.002, d: 0.22, vol: 0.1 }); // 치익
    C.noise(v, { color: 'pink', filter: 'lowpass', f: 650, f1: 200, a: 0.03, d: 0.5, vol: 0.18, at: 0.82 }); // 퓨 (연기)
    const lp = C.filter(v, { type: 'lowpass', f: 280, f1: 720, d: 0.9, q: 1 });
    C.tone(v, { type: 'sawtooth', f: mt(38), a: 0.5, d: 2.2, vol: 0.16, at: 0.3, to: lp, detune: -6 }); // 어둠이 내려앉음
    C.tone(v, { type: 'sawtooth', f: mt(44), a: 0.6, d: 2.2, vol: 0.11, at: 0.35, to: lp, detune: 7 });
  },

  // ================= 보석 =================
  gem(p) {
    const v = V(p, { key: 'gem', max: 3, life: 1.05, rev: 0.38 }); if (!v) return;
    const r = mt(pick([88, 90, 91, 93])) * vary(1, 6);
    C.noise(v, { color: 'white', filter: 'highpass', f: 4800, a: 0.001, d: 0.03, vol: 0.16 }); // 딱 (떨어져 나옴)
    C.tone(v, { type: 'sine', f: 420, f1: 240, a: 0.002, d: 0.06, vol: 0.12 }); // 톡
    ting(v, { f: r, d: 0.7, vol: 0.16 });
    ting(v, { f: r * pick([1.335, 1.5]), d: 0.9, vol: 0.13, at: 0.07 });
  },
  gemBig(p) {
    const v = V(p, { key: 'gemBig', max: 2, life: 0.7, rev: 0.42 }); if (!v) return;
    const r = mt(pick([74, 76])) * vary(1, 5);
    C.noise(v, { color: 'white', filter: 'bandpass', f: 3200, q: 0.8, a: 0.001, d: 0.08, vol: 0.28 }); // 쩍
    C.tone(v, { type: 'sine', f: 220, f1: 100, a: 0.002, d: 0.2, vol: 0.32 }); // 덩어리 쿵
    [1, 1.26, 1.5, 2, 2.52].forEach((x, i) => C.tone(v, { type: 'triangle', f: r * x, a: 0.003, d: 0.3, vol: 0.1, at: 0.04 + i * 0.055 })); // 빠른 오름
    const w = V(p, { key: 'gemBig2', max: 2, life: 1.5, rev: 0.6, t: 0.3 }); if (!w) return;
    ting(w, { f: r * 2, d: 1.4, vol: 0.12 }); ting(w, { f: r * 3, d: 1.2, vol: 0.09, at: 0.03 }); // 반짝 화음
    C.noise(w, { color: 'white', filter: 'highpass', f: 7000, a: 0.03, d: 1.0, vol: 0.05 });
  },
  gemDrop(p, n) {
    n = Math.max(1, Math.round(n || 3));
    const v = V(p, { key: 'gemDrop', max: 2, life: 0.9, rev: 0.3 }); if (!v) return;
    C.noise(v, { color: 'white', filter: 'bandpass', f: 3500, q: 1, a: 0.002, d: 0.08, vol: 0.18 }); // 와르르
    if (n >= 4) crackle(v, { rate: R(22, 30), jit: 900, f: vary(4200, 500), q: 6, a: 0.01, d: 0.35, vol: 0.05, at: 0.03 }); // 많으면 우르르 흩어짐
    const g = Math.min(n, n >= 4 ? 5 : 7), per = Math.max(1, Math.min(3, Math.floor(6 / g)));
    for (let i = 0; i < g; i++) {
      const f = R(2200, 4600); let t = R(0.01, 0.06 + g * 0.02), dt = R(0.09, 0.15), vol = R(0.11, 0.17);
      for (let b = 0; b < per; b++) { C.tone(v, { type: 'triangle', f: f * vary(1, 8), a: 0.001, d: R(0.06, 0.11), vol, at: t }); t += dt; dt *= 0.6; vol *= 0.55; } // 짤랑 (튈수록 작고 빨리)
    }
  },
  pick(p) {
    const v = V(p, { key: 'pick', max: 3, life: 0.36, rev: 0.22 }); if (!v) return;
    const r = mt(pick([91, 93, 96])) * vary(1, 8);
    C.tone(v, { type: 'sine', f: r * 0.5, f1: r * 0.75, slide: 0.03, a: 0.002, d: 0.05, vol: 0.08 }); // 뽁
    C.tone(v, { type: 'sine', f: r, a: 0.002, d: 0.17, vol: 0.12, at: 0.02 }); // 띵
    C.tone(v, { type: 'sine', f: r * 1.5, a: 0.002, d: 0.24, vol: 0.09, at: 0.065 });
  },
  mine(p, k) {
    k = cl(k || 0, 0, 1);
    const v = V(p, { key: 'mine', max: 6, life: 0.34, rev: 0.22 + 0.15 * k, vol: R(0.8, 1) }); if (!v) return;
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(2600 + 2400 * k, 200), q: 3, a: 0.001, d: 0.025, vol: 0.2 }); // 딱 (곡괭이)
    C.noise(v, { color: 'pink', filter: 'lowpass', f: vary(900, 200), a: 0.001, d: 0.04, vol: 0.22 * (1 - 0.7 * k) }); // 돌 툭 (처음에 큼)
    C.fm(v, { f: mt(penta(79, Math.round(k * 8))) * vary(1, 8), ratio: R(3.46, 3.54), index: 0.8 + k, index1: 0.03, bright: 0.25, a: 0.001, d: 0.1 + 0.18 * k, vol: 0.05 + 0.07 * k, at: 0.003 }); // 수정 울림
  },

  // ================= 낙석 =================
  rumble(p) {
    const v = V(p, { key: 'rumble', max: 3, life: 1.36, rev: 0.42 }); if (!v) return;
    C.noise(v, { color: 'brown', filter: 'lowpass', f: 220, f1: 450, q: 1.2, a: 0.5, d: 1.2, hold: 0.1, vol: 0.9 }); // 우르르 (점점 커짐)
    creakT(v, { f: R(18, 26), f1: R(28, 38), jit: 140, res: 260, q: 2, a: 0.4, d: 1.1, vol: 0.09 }); // 바위가 끄윽
    crackle(v, { rate: 9, rate1: 32, jit: 1000, f: 3400, q: 3, a: 0.4, d: 1.2, vol: 0.09, at: 0.1 }); // 돌가루 톡톡 (점점 많이)
    C.noise(v, { color: 'white', filter: 'bandpass', f: 4200, q: 0.8, a: 0.5, d: 1.05, vol: 0.05, at: 0.15 }); // 사르르
  },
  rockFall(p) {
    const v = V(p, { key: 'rockFall', max: 3, life: 0.55, rev: 0.3 }); if (!v) return;
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(1800, 250), q: 2, a: 0.001, d: 0.04, vol: 0.6 }); // 딱 (떨어져 나옴)
    C.noise(v, { color: 'pink', filter: 'bandpass', f: 450, f1: 1500, q: 1.5, a: 0.12, d: 0.5, vol: 0.85 }); // 휘잉
    C.noise(v, { color: 'white', filter: 'highpass', f: 3000, a: 0.05, d: 0.3, vol: 0.1 }); // 따라 떨어지는 가루
  },
  crash(p, hit) {
    const v = V(p, { key: 'crash', max: 3, life: 0.9, rev: 0.38, vol: 0.6 }); if (!v) return;
    const dr = C.drive(v, 0.25);
    C.tone(v, { type: 'sine', f: vary(88, 90), f1: 40, a: 0.002, d: 0.45, vol: 0.35, to: dr }); // 쿵
    C.noise(v, { color: 'brown', filter: 'lowpass', f: 950, f1: 200, a: 0.002, d: 0.5, vol: 0.5, to: dr }); // 와장
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(1800, 250), q: 1, a: 0.001, d: 0.12, vol: 0.3 }); // 깨짐
    for (let i = 0; i < 4; i++) C.noise(v, { color: 'white', filter: 'bandpass', f: R(1500, 4500), q: R(3, 8), a: 0.001, d: R(0.02, 0.05), vol: R(0.12, 0.22), at: R(0.08, 0.5) }); // 조각 튐
    if (!hit) return;
    const h = V(p, { key: 'crashHit', max: 2, life: 0.4, rev: 0.2 }); if (!h) return;
    C.fm(h, { f: vary(320, 50), f1: 240, ratio: 1.47, index: 1.8, index1: 0.2, a: 0.001, d: 0.2, vol: 0.28 }); // 헬멧 콩
    C.tone(h, { type: 'sine', f: vary(700, 50), f1: 280, a: 0.003, d: 0.2, vol: 0.12, at: 0.015 }); // 뽕
  },

  // ================= 승강기 · 결과 =================
  liftIn(p, n, need) {
    const v = V(p, { key: 'liftIn', max: 3, life: 0.58, rev: 0.14 }); if (!v) return;
    const u = cl((n || 1) / Math.max(1, need || 4), 0, 1), m = 72 + [0, 2, 4, 5, 7, 9, 11, 12][Math.round(u * 7)];
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(3200, 150), q: 3, a: 0.001, d: 0.012, vol: 0.25 }); // 딸깍
    C.tone(v, { type: 'square', f: 190, f1: 120, a: 0.001, d: 0.03, vol: 0.05 }); // 걸쇠
    C.fm(v, { f: mt(m) * vary(1, 5), ratio: 2, index: 1, index1: 0.05, a: 0.002, d: 0.32, vol: 0.12, at: 0.03 }); // 사람이 찰수록 높게
    if (u >= 1) C.fm(v, { f: mt(m + 7), ratio: 2, index: 0.8, index1: 0.05, a: 0.002, d: 0.42, vol: 0.09, at: 0.09 }); // 다 탐
  },
  lift() {
    const b = V(null, { key: 'lift', max: 1, life: 1.45, rev: 0.38 });
    if (b) { bell(b, mt(84), 0, 0.9, 0.13); bell(b, mt(79), 0.28, 1.1, 0.12); } // 딩-동
    const m = V(null, { key: 'liftMotor', max: 1, life: 3.3, rev: 0.22, t: 0.25 }); if (!m) return;
    C.noise(m, { color: 'pink', filter: 'lowpass', f: 1200, a: 0.001, d: 0.12, vol: 0.45 }); // 철컥 (브레이크 풀림)
    const lp = C.filter(m, { type: 'lowpass', f: 420, q: 2 });
    C.tone(m, { type: 'sawtooth', f: 38, f1: 62, slide: 1.0, a: 0.35, d: 3.0, hold: 1.8, vol: 0.21, to: lp }); // 모터 웅
    C.tone(m, { type: 'sawtooth', f: 57.5, f1: 93.5, slide: 1.0, a: 0.4, d: 3.0, hold: 1.8, vol: 0.1, detune: 9, to: lp });
    C.tone(m, { type: 'sine', f: 300, f1: 560, slide: 1.2, a: 0.5, d: 2.9, hold: 1.5, vol: 0.018 }); // 기어 윙
    crackle(m, { rate: 8, rate1: 17, jit: 300, f: 2400, q: 8, a: 0.3, d: 3.0, hold: 1.8, vol: 0.12, at: 0.15 }); // 사슬 덜그럭
  },
  liftArrive() {
    const v = V(null, { key: 'liftArr', max: 1, life: 1.4, rev: 0.38 }); if (!v) return;
    C.tone(v, { type: 'sine', f: 92, f1: 40, a: 0.002, d: 0.35, vol: 0.5 }); // 쿵
    C.noise(v, { color: 'brown', filter: 'lowpass', f: 750, a: 0.001, d: 0.25, vol: 0.6 });
    C.fm(v, { f: 210, ratio: 1.41, index: 5, index1: 0.3, a: 0.001, d: 0.3, vol: 0.13 }); // 철컹
    C.noise(v, { color: 'white', filter: 'bandpass', f: 2600, q: 2, a: 0.001, d: 0.06, vol: 0.12, at: 0.05 }); // 사슬 흔들
    bell(v, mt(84), 0.32, 1.0, 0.14); // 딩
  },
  tick(p, k) {
    const v = V(p, { key: 'tick', max: 3, life: 0.11, rev: 0.07 }); if (!v) return;
    const f = mt(penta(72, Math.round(cl(k || 0, 0, 1) * 12))) * vary(1, 5);
    C.tone(v, { type: 'triangle', f, a: 0.001, d: 0.06, vol: 0.12 });
    C.noise(v, { color: 'white', filter: 'bandpass', f: vary(5200, 300), q: 2, a: 0.001, d: 0.01, vol: 0.07 });
  },
  star(p, on) {
    const t = C.now(); starN = t - starAt < 0.8 ? starN + 1 : 0; starAt = t;
    const v = V(p, { key: 'star', max: 3, life: 0.9, rev: on ? 0.32 : 0.12 }); if (!v) return;
    if (on) {
      const r = mt([76, 79, 84][Math.min(2, starN)]);
      C.noise(v, { color: 'white', filter: 'highpass', f: 5000, a: 0.001, d: 0.04, vol: 0.12 }); // 착
      bell(v, r, 0, 0.7, 0.14);
      C.tone(v, { type: 'sine', f: r * 2, a: 0.002, d: 0.16, vol: 0.06, at: 0.06 });
      C.tone(v, { type: 'sine', f: r * 3, a: 0.002, d: 0.2, vol: 0.04, at: 0.11 });
      C.noise(v, { color: 'white', filter: 'highpass', f: 7500, a: 0.04, d: 0.5, vol: 0.04, at: 0.05 }); // 반짝
    } else {
      C.tone(v, { type: 'triangle', f: 210, f1: 170, a: 0.003, d: 0.16, vol: 0.13 }); // 툭
      C.noise(v, { color: 'pink', filter: 'lowpass', f: 600, a: 0.002, d: 0.06, vol: 0.14 });
    }
  },
  title(p) {
    const v = V(p, { key: 'title', max: 3, life: 0.5, rev: 0.22 }); if (!v) return;
    const w = brass(), r = mt(pick([67, 69, 72])), lp = C.filter(v, { type: 'lowpass', f: 1500, f1: 3800, d: 0.15, q: 2 });
    C.tone(v, { wave: w, f: r, a: 0.008, d: 0.1, vol: 0.12, to: lp }); // 따
    C.tone(v, { wave: w, f: r * 1.335, a: 0.01, d: 0.36, hold: 0.06, vol: 0.12, vib: [6, 10], at: 0.09, to: lp }); // 단
  },
  clear() {
    C.duck(0.7, 1.6, 1.0);
    // 노래: 솔도미 레미솔 파미레 → 도미솔 (한 칸 0.12초)
    const a = V(null, { key: 'jingle', max: 3, life: 2.5, rev: 0.25 }); if (!a) return;
    const u = 0.12, w = lead();
    const lp = C.filter(a, { type: 'lowpass', f: 3800, q: 0.8 });
    [[79, 0, 1], [84, 1, 1], [88, 2, 2], [86, 4, 1], [88, 5, 1], [91, 6, 2], [89, 8, 1], [88, 9, 1]].forEach(([m, s, l]) => C.tone(a, { wave: w, f: mt(m), a: 0.006, d: l * u * 1.5, vol: 0.12, at: s * u, to: lp }));
    const b = V(null, { key: 'jingle', max: 3, life: 2.4, rev: 0.25 });
    if (b) {
      [[48, 0], [55, 4], [53, 8]].forEach(([m, s]) => C.tone(b, { type: 'triangle', f: mt(m), a: 0.005, d: 0.4, vol: 0.2, at: s * u })); // 베이스
      C.tone(b, { type: 'triangle', f: mt(86), a: 0.006, d: 0.2, vol: 0.12, at: 10 * u }); // 레 (마지막 앞)
      [[48, 0.2], [55, 0.13]].forEach(([m, vol]) => C.tone(b, { type: 'triangle', f: mt(m), a: 0.006, d: 1.0, vol, at: 11 * u }));
      [3, 7].forEach((s) => C.noise(b, { color: 'white', filter: 'highpass', f: 7000, a: 0.001, d: 0.05, vol: 0.05, at: s * u })); // 칫
    }
    const c = V(null, { key: 'jingle', max: 3, life: 2.5, rev: 0.32 });
    if (c) {
      [[72, 0.065], [76, 0.06], [79, 0.06], [84, 0.075]].forEach(([m, vol], i) => C.tone(c, { wave: w, f: mt(m), a: 0.008, d: 1.1, hold: 0.15, vol, vib: i === 3 ? [5.5, 9] : null, detune: [0, -4, 4, 0][i], at: 11 * u + i * 0.012 })); // 도미솔도
      C.fm(c, { f: mt(96), ratio: 1.4, index: 2.4, index1: 0.08, bright: 0.45, a: 0.002, d: 0.9, vol: 0.06, at: 11 * u + 0.05 }); // 맨 위 종
      C.noise(c, { color: 'white', filter: 'highpass', f: 7000, a: 0.08, d: 0.9, vol: 0.05, at: 11 * u }); // 반짝
    }
  },
  fail() {
    C.duck(0.7, 1.6, 1.0);
    // 노래: 솔 미♭ 도 → 시가 처지며 떨림 … 퐁 (슬프지만 웃기게)
    const a = V(null, { key: 'jingle', max: 3, life: 2.4, rev: 0.25 }); if (!a) return;
    const lp = C.filter(a, { type: 'lowpass', f: 1500, f1: 650, d: 2.0, q: 3 });
    [[67, 0, 0.22], [63, 0.2, 0.22], [60, 0.4, 0.3]].forEach(([m, at, d]) => C.tone(a, { type: 'sawtooth', f: mt(m), a: 0.012, d, vol: 0.13, at, to: lp }));
    C.tone(a, { type: 'sawtooth', f: mt(59), f1: mt(57.6), slide: 0.9, a: 0.02, d: 1.15, hold: 0.4, vol: 0.13, vib: [5, 28], at: 0.66, to: lp }); // 시-이이 (처짐)
    C.tone(a, { type: 'triangle', f: mt(43), f1: mt(41.6), slide: 0.9, a: 0.02, d: 1.1, hold: 0.3, vol: 0.16, at: 0.66 }); // 낮게 받침
    const b = V(null, { key: 'jingle', max: 3, life: 2.4, rev: 0.2 }); if (!b) return;
    [[48, 0], [44, 0.4]].forEach(([m, at]) => C.tone(b, { type: 'triangle', f: mt(m), a: 0.005, d: 0.24, vol: 0.18, at })); // 둥 둥
    C.tone(b, { type: 'sine', f: 950, f1: 330, slide: 0.45, a: 0.02, d: 0.5, vol: 0.05, at: 1.35 }); // 휘유 (김빠짐)
    C.tone(b, { type: 'sine', f: 190, f1: 70, a: 0.002, d: 0.22, vol: 0.3, at: 1.9 }); // 퐁
    C.noise(b, { color: 'pink', filter: 'lowpass', f: 500, a: 0.002, d: 0.08, vol: 0.2, at: 1.9 });
  },

  // ================= 물 =================
  drip(p, big, bus) {
    const v = C.voice({ bus: bus === 'amb' ? 'amb' : 'sfx', at: p || null, key: 'drip', max: 5, life: big ? 0.4 : 0.22, rev: 0.7, vol: big ? 1 : R(0.55, 0.9) }); if (!v) return;
    const f = big ? R(650, 1150) : R(1300, 2600);
    C.noise(v, { color: 'white', filter: 'highpass', f: 4500, a: 0.0005, d: 0.006, vol: 0.055 }); // 톡 (닿는 순간)
    C.tone(v, { type: 'sine', f: f * R(1.6, 2.1), f1: f, slide: R(0.012, 0.025), a: 0.0008, d: R(0.05, 0.09) * (big ? 1.6 : 1), vol: big ? 0.17 : 0.11 }); // 똑 (높이가 뚝)
    C.tone(v, { type: 'sine', f: f * 0.82, f1: f * 1.3, slide: 0.035, a: 0.002, d: 0.05, vol: 0.035, at: R(0.012, 0.02) }); // 물속 공기 (살짝 위로)
    if (big) {
      C.noise(v, { color: 'pink', filter: 'bandpass', f: 1500, q: 1, a: 0.001, d: 0.06, vol: 0.08 }); // 철벙
      C.tone(v, { type: 'sine', f: f * 1.7, f1: f * 1.25, slide: 0.015, a: 0.001, d: 0.045, vol: 0.07, at: R(0.08, 0.12) }); // 튄 물이 다시 똑
    }
  },
};
