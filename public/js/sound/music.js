// 음악 (8단계). 파일 없이 웹 오디오로 그때그때 지어 내는 동굴 음악이에요. 모든 소리는 'music' 버스로 나가요.
//
// 쓰는 법 (큰 화면이 부름):
//   music.update(C.now())  매 프레임 + 50ms 타이머마다. 0.3초 앞까지만 음을 잡아 둠. 늦게 불리면(탭 숨김) 밀린 음을 몰아 내지 않고 다음 박으로 건너뜀.
//   music.setFloor(n)       0 연습 · 시험 동굴, 1 수정 동굴, 2 버섯 호수, 3 용암굴. 연주 중이면 다음 마디에서 겹쳐 바뀜.
//   music.setIntensity(k)   0~1 긴장도. 음악이 2~3초에 걸쳐 따라감.
//   music.setMode(m)        'off'(1초에 줄어듦) · 'play' · 'lift'(승강기) · 'result-ok' · 'result-fail' · 'wipe'(전멸)
//   music.setCollapse(on)   붕괴 구역: 1.3배 빠르게 + 경보 겹 (긴장도와 상관없이)
//   music.state()           { floor, mode, k, kk(절 보정 뒤 긴장도), bpm, bar, sec, chord, voices(만든 목소리 수), busy(목소리 길이 합, 초) } (소리 시험 화면용)
//   music.onNote            고치기용: 함수를 넣으면 가락 · 장식 · 깔개 음마다 (악기, 시각, MIDI 음, 크기)로 불림. 평소엔 null.
//   시간은 언제나 C.now() 기준 (미리 그려 보기의 가짜 시계와 맞음).
//   층 바꾸기: 'play' 중에 setFloor를 부르면 다음 마디에 새 층(처음 2마디는 깔개만)으로 바뀜. 승강기 뒤라면 'lift' 동안이나 'play'와 같은 때 부르면 됨.
//
// 짜임:
//   층 하나 = 스타일(STYLE): 으뜸음(root) · 선법(mode) · 박자(마디 칸 수 steps, 한 박 칸 수 beat; 한 칸 = 16분음표) · 빠르기(bpm) · 악기 · 화음 진행(prog) · 형식(form).
//     1층 수정 동굴: 레(D) 도리아, 4/4, 유리 종(FM) · 실로폰 비슷한 톡톡이 · 물방울, 맑은 깔개
//     2층 버섯 호수: 파(F) 리디아, 6/8 출렁임, 따뜻한 톱니 깔개 · 칼림바 · 오카리나 · 거품, 쉬는 곳은 온음 음계로 둥둥
//     3층 용암굴:   미(E) 프리지아, 4/4, 찌그린 낮은 드론 · 큰북(타이코) · 쇠 때리는 소리 · 낮은 나팔, B절은 Am-G-F-E 내려가기
//     0층 연습:     솔(G) 장조, 1층 악기로 밝고 가볍게
//   형식(form): I(처음 2마디, 깔개만) → A · A2 · B · B2(8마디씩) · X(4마디 쉼). 한 바퀴 돌면 A↔A2, B↔B2를 바꿔 또 돔(cyc).
//   가락: 절(A, B)마다 2마디 동기를 씨앗 있는 난수로 만들고, 8마디를 "동기 → 대답(뒤집기 · 꼬리 바꾸기) → 동기 변형(올리기 · 밀기) → 마침"으로 엮음.
//     음 높이는 그 마디 화음에 맞춤(센 박은 화음 음에 붙임). 두 바퀴마다 동기를 새로 만들어 3분 넘게 들어도 덜 지루함.
//   겹(긴장도 kk에 따라 쌓임, LV):
//     늘      화음 깔개(pad) · 드문 가락 · 층 장식(물방울 · 거품 · 불티)
//     0.35~  맥박 베이스 · 가벼운 타악기
//     0.6~   몰아치는 박자 · 빠른 가락(지나가는 음) · 펼침화음 되풀이(8분)
//     0.8~   16분 되풀이 · 심장 박동 북(쿵-쿵) · 긴장 화음(반음으로 부딪힘)
//     붕괴    1.3배 빠르기 + 반음 경보음 + 두 마디마다 솟는 잡음
//   B절은 조금 더 들뜨게(+), X · I는 조금 가라앉게(-) 긴장도를 살짝 옮김(긴장도가 높으면 거의 안 옮김).
//   빠르기는 마디가 바뀔 때만 바뀜(긴장도 1이면 +15%).
//   승강기('lift'): 연주를 줄이며 3초 동안 내려가는 반짝임 + 내려가는 바람 소리 → 낮고 부드러운 드론을 끌다가 다음 'play'에서 새 층 음악으로.
//   결과: 'result-ok' 따뜻한 3박자 고리, 'result-fail' 가라앉은 단조 고리 (둘 다 효과음 팡파르 뒤 1.5초에 조용히 시작). 'wipe'는 낮고 불안한 드론만.
//
// 성능: update()는 할 일이 없으면 숫자 몇 개만 보고 끝남(새 객체 없음). 마디 계획은 마디마다 한 번, 미리 만든 칸(EV)에 적어 둠.
//   깔개는 화음마다 목소리 하나(오실레이터 5개 이하). 타악기 · 펼침화음 · 베이스는 한 박의 음을 목소리 하나에 모음.
//   잦은 잡음 타악기(셰이커)는 한 박에 잡음 하나를 같이 씀(nh). FM은 비싸서 종소리 첫 반짝임에만 짧게 쓰고 꼬리는 사인으로.
//
// 손볼 숫자:
//   아래 "손볼 숫자" 묶음 — LOOK(미리 잡는 시간), K_TAU(긴장도 따라가기), TEMPO_UP, COLLAPSE_TEMPO, LV(겹 문턱), MIX(겹마다 크기).
//   층마다(F0~F3, OK, FAIL): bpm · root(MIDI 번호) · reg(가락 가운데 높이) · padC(깔개 가운데 높이) · pad(깔개 소리: 거르기 lp→lp1, 오르기 att, 사라짐 rel, 울림 rev)
//     prog: [으뜸음에서 반음 수, 화음 종류(Q), 마디 수] · perc: 타악기 무늬(한 칸에 한 글자, 0~9 세기, '.' 쉼)
//     bassPat: [칸, 음정(0 뿌리 · 7 다섯째 · 12 옥타브 · 3 셋째 · 1 / -1 음계 이웃음), 길이(칸), 세기] · accP(장식 나올 확률) · gain(전체 크기)
//   악기 소리 자체는 note() · play() · hit() 안의 숫자(FM ratio · index, 길이 d, 크기 vol).
//   층 장식 · 가락 악기를 바꾸려면 스타일의 mel(A절, B절) · arp · acc · bass · fill 이름을 note() 안의 다른 이름으로.
import * as C from './core.js';

// ---------- 손볼 숫자 ----------
const LOOK = 0.3;            // 몇 초 앞까지 음을 잡아 두나 (부름이 뜸하면 저절로 1.2초까지 늘어남)
const K_TAU = 0.9;           // 긴장도를 따라가는 빠르기(초). 0.9면 2~3초에 거의 다 따라감
const TEMPO_UP = 0.15;       // 긴장도 1일 때 빨라지는 비율
const COLLAPSE_TEMPO = 1.3;  // 붕괴 때 빠르기 배수
const LV = [0.35, 0.6, 0.8]; // 겹이 들어오는 긴장도: [맥박 베이스 · 가벼운 타악기, 몰아치는 박자 · 빠른 가락, 다급한 되풀이 · 심장 박동 · 긴장 화음]
const MIX = { pad: 0.13, mel: 0.2, arp: 0.09, bass: 0.2, perc: 0.5, acc: 0.12, ten: 0.035, alarm: 0.05, drone: 0.12 }; // 겹마다 크기
const DRONE_EVERY = 8;       // 승강기 · 전멸 드론을 몇 초마다 새로 이어 붙이나 (2.6초 겹치며 이어짐)

// ---------- 작은 도구 ----------
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let rs = 1; // 씨앗 있는 난수 (같은 씨앗이면 같은 가락)
const seed = (n) => { rs = (n >>> 0) || 1; };
function R() { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const ri = (n) => Math.floor(R() * n);
const hash = (a, b, c) => (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 3, 83492791)) >>> 0;

// ---------- 음계 · 화음 ----------
const SC = { ion: [0, 2, 4, 5, 7, 9, 11], dor: [0, 2, 3, 5, 7, 9, 10], phr: [0, 1, 3, 5, 7, 8, 10], lyd: [0, 2, 4, 6, 7, 9, 11], mix: [0, 2, 4, 5, 7, 9, 10], aeo: [0, 2, 3, 5, 7, 8, 10], pdom: [0, 1, 4, 5, 7, 8, 10], wt: [0, 2, 4, 6, 8, 10] };
// 화음 종류: [뿌리에서 반음들, 이 화음이 조 밖의 음을 쓸 때 가락이 따를 음계]
const Q = {
  m: [[0, 3, 7], 'aeo'], m7: [[0, 3, 7, 10], 'dor'], m9: [[0, 3, 7, 10, 14], 'dor'], m11: [[0, 3, 7, 10, 14, 17], 'dor'],
  M: [[0, 4, 7], 'ion'], M7: [[0, 4, 7, 11], 'lyd'], M9: [[0, 4, 7, 11, 14], 'lyd'], L9: [[0, 4, 7, 11, 14, 18], 'lyd'],
  add9: [[0, 4, 7, 14], 'lyd'], 6: [[0, 4, 7, 9], 'ion'], sus2: [[0, 2, 7], 'ion'], sus4: [[0, 5, 7], 'mix'],
  '7sus': [[0, 5, 7, 10], 'mix'], 7: [[0, 4, 7, 10], 'pdom'], 5: [[0, 7], 'phr'], Mp: [[0, 4, 7], 'pdom'], aug: [[0, 4, 8], 'wt'],
};
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const maskOf = (root, iv) => { let m = 0; for (let i = 0; i < iv.length; i++) m |= 1 << (((root + iv[i]) % 12 + 12) % 12); return m; };
const SWAP = { A: 'A2', A2: 'A', B: 'B2', B2: 'B' };          // 홀수 바퀴에서 바꿔 쓰는 진행
const SHAPES = [[0, 1, 2, 3, 2, 1], [0, 2, 1, 3], [0, 1, 2, 1, 3, 2, 1, 2], [3, 2, 1, 0, 1, 2]]; // 펼침화음 모양

// ---------- 층마다 스타일 ----------
// prog 화음: [으뜸음에서 반음 수, 화음 종류, 마디 수]. A · A2 · B · B2는 8마디로 맞춤(바꿔 쓰니까).
// perc: 겹(1 · 2 · 3)마다 악기 이름 → 무늬. bassPat: 겹마다 [칸, 음정, 길이(칸), 세기].
const BASS44 = {
  1: [[0, 0, 7, 1], [8, 7, 6, 0.7]],
  2: [[0, 0, 3, 1], [3, 0, 2, 0.55], [6, 12, 2, 0.7], [8, 7, 3, 0.9], [11, 0, 2, 0.55], [14, -1, 2, 0.7]],
  3: [[0, 0, 2, 1], [2, 0, 2, 0.6], [4, 12, 2, 0.8], [6, 0, 2, 0.6], [8, 7, 2, 0.9], [10, 0, 2, 0.6], [12, 12, 2, 0.8], [14, -1, 2, 0.7]],
};
const F1 = { // 수정 동굴: 푸른 수정과 물방울. 맑고 드문드문.
  sid: 1, root: 50, mode: 'dor', steps: 16, beat: 4, bpm: 84, reg: 74, padC: 62, bassLo: 36, gain: 1,
  pad: { wave: 'glass', lp: 1300, lp1: 2600, att: 1.2, rel: 2.0, rev: 0.8, det: 5, vol: 1 },
  mel: ['bell', 'mari'], arp: 'mari', acc: 'drop', accP: 0.75, bass: 'bsub', echo: true, fill: 'tom', kitRev: 0.22,
  prog: {
    I: [[0, 'm9', 2]],
    A: [[0, 'm9', 2], [10, 'add9', 2], [5, 'add9', 2], [0, 'm11', 2]],
    A2: [[0, 'm9', 2], [3, 'M7', 2], [5, '6', 2], [7, 'm7', 1], [10, 'add9', 1]],
    B: [[8, 'M9', 2], [5, 'add9', 2], [3, 'M7', 2], [7, '7sus', 2]],
    B2: [[10, 'add9', 2], [7, 'm7', 2], [8, 'M7', 2], [7, '7sus', 1], [7, '7', 1]],
    X: [[0, 'sus2', 2], [10, 'sus2', 2]],
  },
  form: ['I', 'A', 'A2', 'B', 'A', 'X', 'B2', 'A2'], loopTo: 1,
  bassPat: BASS44,
  perc: {
    1: { kick: '5.......3.......', shk: '..3...3...3...3.' },
    2: { kick: '7.....5...6.....', shk: '2.4.2.4.2.4.2.4.', rim: '....6.......6..3' },
    3: { shk: '3535353535353535', rim: '....7..3....7.43', kick: '......5.......5.' },
  },
};
const F0 = { // 연습 · 시험 동굴: 1층 악기로 밝고 가볍게
  sid: 0, root: 55, mode: 'ion', steps: 16, beat: 4, bpm: 96, reg: 76, padC: 64, bassLo: 36, gain: 0.9,
  pad: { wave: 'glass', lp: 1600, lp1: 2800, att: 0.9, rel: 1.6, rev: 0.7, det: 4, vol: 0.9 },
  mel: ['mari', 'bell'], arp: 'mari', acc: 'drop', accP: 0.5, bass: 'bsub', echo: true, fill: 'tom', kitRev: 0.2,
  prog: {
    I: [[0, 'add9', 2]],
    A: [[0, 'add9', 2], [9, 'm7', 2], [5, 'M7', 2], [7, '7sus', 2]],
    A2: [[0, 'M7', 2], [4, 'm7', 2], [5, 'add9', 2], [7, 'sus4', 1], [7, 'M', 1]],
    B: [[5, 'M7', 2], [7, 'add9', 2], [4, 'm7', 2], [9, 'm7', 2]],
    B2: [[2, 'm7', 2], [5, 'M7', 2], [9, 'm7', 2], [7, '7sus', 2]],
    X: [[0, 'sus2', 2], [5, 'sus2', 2]],
  },
  form: ['I', 'A', 'B', 'A2', 'X', 'B2', 'A'], loopTo: 1,
  bassPat: BASS44,
  perc: {
    1: { shk: '..3...3...3...3.', rim: '........4.......' },
    2: { kick: '6.......5.......', shk: '2.4.2.4.2.4.2.4.', rim: '....5.......5...' },
    3: { shk: '3535353535353535', rim: '....6..3....6.33', kick: '......4.......4.' },
  },
};
const F2 = { // 버섯 호수: 빛나는 버섯, 초록 호수. 6/8로 출렁, 꿈꾸듯.
  sid: 2, root: 53, mode: 'lyd', steps: 12, beat: 6, bpm: 96, reg: 77, padC: 65, bassLo: 36, gain: 1.1,
  pad: { type: 'sawtooth', lp: 650, lp1: 1150, att: 1.8, rel: 2.6, rev: 0.9, det: 9, vol: 0.95 },
  mel: ['kal', 'oca'], arp: 'kal', acc: 'bub', accP: 0.9, bass: 'bwarm', fill: 'hd', kitRev: 0.3,
  prog: {
    I: [[0, 'M9', 2]],
    A: [[0, 'M9', 2], [2, 'add9', 2], [4, 'm7', 2], [2, 'add9', 2]],
    A2: [[0, 'L9', 2], [11, 'm7', 2], [9, 'm9', 2], [2, 'add9', 2]],
    B: [[8, 'L9', 2], [10, 'add9', 2], [0, 'M9', 2], [7, 'M7', 2]],
    B2: [[9, 'm9', 2], [4, 'm7', 2], [8, 'L9', 2], [2, 'add9', 2]],
    X: [[0, 'aug', 2], [2, 'aug', 2]],
  },
  form: ['I', 'A', 'A2', 'B', 'X', 'A', 'B2', 'A2'], loopTo: 1,
  bassPat: {
    1: [[0, 0, 5, 1], [6, 7, 5, 0.7]],
    2: [[0, 0, 3, 1], [4, 7, 1, 0.5], [6, 12, 3, 0.8], [10, 7, 2, 0.6]],
    3: [[0, 0, 2, 1], [2, 7, 2, 0.6], [4, 12, 2, 0.7], [6, 0, 2, 0.9], [8, 7, 2, 0.6], [10, 12, 2, 0.7]],
  },
  perc: {
    1: { swish: '3..2..3..2..', hdl: '5.....3.....' },
    2: { swish: '4.24.24.24.2', hd: '..5..3..5.4.', hdl: '6.....5.....', kick: '4.....3.....' },
    3: { swish: '535353535353', hd: '.45.45.45.45', hdl: '7..5..7..5..' },
  },
};
const F3 = { // 용암굴: 붉은 열기. 어둡고 무겁게, 큰북과 쇳소리.
  sid: 3, root: 52, mode: 'phr', steps: 16, beat: 4, bpm: 76, reg: 64, padC: 57, bassLo: 33, gain: 0.85, drone: true,
  pad: { wave: 'glass', lp: 520, lp1: 850, att: 1.0, rel: 1.6, rev: 0.6, det: 7, vol: 0.85 }, droneVol: 0.4,
  mel: ['metalb', 'horn'], arp: 'plow', arpUp: 12, acc: 'spark', accP: 0.55, bass: 'bdrv', fill: 'tk', kitRev: 0.3,
  prog: {
    I: [[0, '5', 2]],
    A: [[0, 'm', 2], [1, 'M', 2], [10, 'm', 2], [0, 'm', 2]],
    A2: [[0, 'm', 2], [8, 'M', 2], [10, 'm', 2], [1, 'M7', 2]],
    B: [[5, 'm', 2], [3, 'M', 2], [1, 'M', 2], [0, 'Mp', 2]],
    B2: [[5, 'm', 1], [3, 'M', 1], [1, 'M', 2], [8, 'M', 2], [0, 'Mp', 2]],
    X: [[0, '5', 4]],
  },
  form: ['I', 'A', 'B', 'A2', 'X', 'B2', 'A', 'B'], loopTo: 1,
  bassPat: {
    1: [[0, 0, 6, 1], [6, 0, 2, 0.55], [8, 0, 6, 0.8], [14, 1, 2, 0.6]],
    2: [[0, 0, 2, 1], [2, 0, 2, 0.6], [4, 0, 2, 0.7], [6, 0, 1, 0.6], [7, 0, 1, 0.6], [8, 0, 2, 0.9], [10, 0, 2, 0.6], [12, 12, 2, 0.8], [14, 1, 2, 0.7]],
    3: [[0, 0, 1, 1], [1, 0, 1, 0.5], [2, 0, 1, 0.6], [3, 12, 1, 0.7], [4, 0, 1, 0.8], [5, 0, 1, 0.5], [6, 1, 1, 0.7], [7, 0, 1, 0.5],
      [8, 0, 1, 0.9], [9, 0, 1, 0.5], [10, 0, 1, 0.6], [11, 12, 1, 0.7], [12, 0, 1, 0.8], [13, 1, 1, 0.6], [14, 0, 1, 0.7], [15, -1, 1, 0.6]],
  },
  perc: {
    1: { T: '8.......5.......', tk: '............4.3.' },
    2: { T: '8..5..6.8..5....', tk: '....5.......6.54', metal: '....6.......6...', grit: '..3...3...3...3.' },
    3: { T: '8..6..7.8..6..7.', tk: '.4..4..4.4..4.44', metal: '....7.......7..5', grit: '3434343434343434' },
  },
};
const OK = { // 결과 (잘함): 따뜻한 3박자 고리
  sid: 7, root: 53, mode: 'ion', steps: 12, beat: 4, bpm: 72, reg: 77, padC: 64, bassLo: 36, gain: 0.75, kFix: 0.4,
  pad: { wave: 'glass', lp: 1000, lp1: 1700, att: 1.6, rel: 2.4, rev: 0.85, det: 6, vol: 0.9 },
  mel: ['box'], arp: 'kal', acc: 'drop', accP: 0.35, bass: 'bsub', echo: true,
  prog: {
    A: [[0, 'M9', 2], [9, 'm7', 2], [5, 'M9', 2], [7, '7sus', 2]],
    A2: [[0, 'add9', 2], [4, 'm7', 2], [5, 'M7', 2], [7, 'sus4', 1], [7, 'M', 1]],
  },
  form: ['A', 'A2'], loopTo: 0,
  bassPat: { 1: [[0, 0, 7, 0.9], [8, 7, 3, 0.45]] }, perc: {},
};
const FAIL = { // 결과 (못함): 가라앉은 단조 고리
  sid: 8, root: 57, mode: 'aeo', steps: 16, beat: 4, bpm: 60, reg: 69, padC: 60, bassLo: 33, gain: 0.7, kFix: 0.15,
  pad: { wave: 'glass', lp: 750, lp1: 1150, att: 2.0, rel: 2.8, rev: 0.85, det: 7, vol: 0.95 },
  mel: ['bell'], acc: null, bass: 'bsub', echo: true,
  prog: {
    A: [[0, 'm9', 2], [8, 'M7', 2], [5, 'm9', 2], [7, 'sus4', 1], [7, 'm7', 1]],
    A2: [[0, 'm9', 2], [3, 'M7', 2], [8, 'M7', 2], [7, '7sus', 2]],
  },
  form: ['A', 'A2'], loopTo: 0,
  bassPat: { 0: [[0, 0, 14, 0.7]] }, perc: {},
};
const FLOORS = [F0, F1, F2, F3];

// ---------- 상태 ----------
const S = {
  mode: 'off', floor: 1, pend: -1, kT: 0.1, k: 0.1, kk: 0.1, col: false, lastT: -1, look: LOOK,
  st: null, next: 0, step: 0, bar: 0, bpm: 84, sd: 60 / 84 / 4,
  si: 0, sb: 0, cyc: 0, line: [], lineKey: -1, mot: {}, motKey: {}, anc: 0, lastMel: 70, melI: 0, melD: 0, nChord: 0, chordName: '', secName: '',
  dr: null, drNext: 0, nv: 0, busy: 0, // nv 만든 목소리 수, busy 목소리 길이 합(초) — 동시에 몇 개 도는지 어림용
};

// 내가 만든 목소리를 기억해 둠 (끄기 · 층 바꾸기 때 부드럽게 줄이려고). RS: 긴 소리(깔개 · 드론), RN: 짧은 소리
const RS = new Array(24).fill(null), RN = new Array(128).fill(null); let rsI = 0, rnI = 0;
function vo(T, vol, rev, life, pan) {
  const d = T - C.now();
  const v = C.voice({ bus: 'music', vol, rev, life, pan, t: d > 0 ? d : 0 });
  if (v) { RN[rnI] = v; rnI = (rnI + 1) & 127; S.nv++; S.busy += life; }
  return v;
}
function voS(T, vol, rev, life, pan) {
  const d = T - C.now();
  const v = C.voice({ bus: 'music', vol, rev, life, pan, t: d > 0 ? d : 0 });
  if (v) { RS[rsI] = v; rsI = (rsI + 1) % RS.length; S.nv++; S.busy += life; }
  return v;
}
function fadeRing(A, f) { const t = C.now(); for (let i = 0; i < A.length; i++) { const v = A[i]; if (v && !v.dead && v.end > t) v.stop(f); A[i] = null; } }

let W = null; // 음악용 파형 (처음 쓸 때 만듦)
function waves() { if (!W) W = { glass: C.wave('mus-glass', [1, 0.32, 0.16, 0.08, 0.04, 0.02, 0.01]), pluck: C.wave('mus-pluck', [1, 0.5, 0.33, 0.22, 0.12, 0.07, 0.04]) }; return W; }

// ---------- 악기 ----------
// 음 하나를 목소리 V에 붙임: at 목소리 시작에서 몇 초 뒤, f 높이(Hz), g 세기, L 길이(초).
// 펼침화음 · 베이스는 한 박의 음들을 목소리 하나에 모아 붙임(목소리 수를 줄이려고).
const REV = { bell: 0.65, mari: 0.4, kal: 0.55, oca: 0.6, box: 0.65, metalb: 0.5, horn: 0.45, plow: 0.2, drop: 0.9, bub: 0.65, spark: 0.6, bsub: 0.06, bwarm: 0.1, bdrv: 0.08 };
function lifeOf(k, L) {
  switch (k) {
    case 'bell': return 2.5; case 'mari': return 0.9; case 'kal': return 1.3; case 'box': return 1.8; case 'metalb': return 2;
    case 'oca': return Math.max(0.08, L * 0.85) + 0.6; case 'horn': return Math.max(0.1, L * 0.8) + 0.5;
    case 'plow': return 0.35; case 'drop': return 0.3; case 'bub': return 0.35; case 'spark': return 0.6;
    default: return L + 0.6;
  }
}
function note(V, k, at, f, g, L) {
  let fl, h;
  switch (k) {
    case 'bell': // 유리 종: 어긋난 배음(FM 3.5배)이 처음에 반짝이고 맑은 사인이 길게 남음 (FM은 비싸서 짧게)
      C.fm(V, { at, f, ratio: 3.5, index: 1.4, index1: 0.05, bright: 0.6, d: 0.7, vol: 0.5 * g }); C.tone(V, { at, f, a: 0.003, d: 2.3, vol: 0.45 * g });
      C.tone(V, { at, f: f * 2.76, a: 0.002, d: 0.9, vol: 0.05 * g }); return;
    case 'mari': // 나무 톡톡이: 둥근 몸통 + 아주 짧은 4배 · 10배 배음(채로 때린 느낌)
      C.tone(V, { at, f, a: 0.002, d: 0.75, vol: 0.7 * g }); C.tone(V, { at, f: f * 4, a: 0.001, d: 0.07, vol: 0.22 * g }); C.tone(V, { at, f: Math.min(15000, f * 9.9), a: 0.001, d: 0.025, vol: 0.06 * g }); return;
    case 'kal': // 칼림바: 맑은 퉁김 + 아주 짧은 쇳소리
      C.tone(V, { at, f, a: 0.003, d: 1.2, vol: 0.7 * g }); C.tone(V, { at, f: f * 2, a: 0.002, d: 0.25, vol: 0.15 * g }); C.tone(V, { at, f: Math.min(15000, f * 5.4), d: 0.06, vol: 0.06 * g }); return;
    case 'oca': // 오카리나: 부드러운 사인 + 떨림 + 숨소리
      h = Math.max(0.08, L * 0.85);
      C.tone(V, { at, f, a: 0.05, hold: h, d: h + 0.4, vol: 0.75 * g, vib: L > 0.5 ? [5, 9] : null }); C.tone(V, { at, f: f * 2, a: 0.07, hold: h, d: h + 0.3, vol: 0.05 * g });
      C.noise(V, { at, color: 'pink', filter: 'bandpass', f: Math.min(9000, f * 2), q: 4, a: 0.02, d: 0.12, vol: 0.1 * g }); return;
    case 'box': // 오르골
      C.fm(V, { at, f, ratio: 5, index: 0.8, index1: 0.02, bright: 0.5, d: 0.5, vol: 0.35 * g }); C.tone(V, { at, f, a: 0.003, d: 1.7, vol: 0.4 * g }); C.tone(V, { at, f: f * 3, d: 0.1, vol: 0.04 * g }); return;
    case 'metalb': // 어두운 쇠 종 (용암굴)
      C.fm(V, { at, f, ratio: 1.41, index: 2.4, index1: 0.2, bright: 0.6, d: 0.7, vol: 0.4 * g }); C.tone(V, { at, f, a: 0.003, d: 1.8, vol: 0.35 * g }); C.tone(V, { at, f: f * 2.82, a: 0.003, d: 0.9, vol: 0.08 * g }); return;
    case 'horn': // 낮은 나팔: 톱니를 거르며 닫음
      h = Math.max(0.1, L * 0.8); fl = C.filter(V, { at, type: 'lowpass', f: 1500, f1: 520, d: h + 0.2, q: 1.1 });
      C.tone(V, { at, f, type: 'sawtooth', a: 0.05, hold: h, d: h + 0.3, vol: 0.4 * g, vib: L > 0.6 ? [4.5, 7] : null, to: fl }); C.tone(V, { at, f: f / 2, a: 0.05, hold: h, d: h + 0.3, vol: 0.25 * g }); return;
    case 'plow': // 낮은 퉁김 되풀이 (용암굴): 배음 몇 개만 넣은 파형이라 거르기가 필요 없음
      C.tone(V, { at, f, wave: waves().pluck, a: 0.003, d: 0.24, vol: 0.5 * g }); return;
    case 'drop': // 물방울: 짧게 위로 미끄러지는 사인
      C.tone(V, { at, f: f * 0.6, f1: f, slide: 0.03, a: 0.002, d: 0.16, vol: 0.9 * g }); C.tone(V, { at, f: f * 2.02, d: 0.04, vol: 0.1 * g }); return;
    case 'bub': // 거품
      C.tone(V, { at, f: f * 0.5, f1: f, slide: 0.06, a: 0.004, d: 0.2, vol: 0.9 * g }); return;
    case 'spark': // 불티
      C.fm(V, { at, f, ratio: 2.7, index: 3, index1: 0.1, bright: 0.3, d: 0.5, vol: 0.5 * g }); C.noise(V, { at, filter: 'highpass', f: 6000, d: 0.03, vol: 0.2 * g }); return;
    case 'bsub': // 둥근 베이스
      h = Math.max(0.05, L * 0.75);
      C.tone(V, { at, f, a: 0.008, hold: h, d: h + 0.25, vol: 0.85 * g }); C.tone(V, { at, f, type: 'triangle', a: 0.005, d: Math.min(0.3, h), vol: 0.22 * g }); return;
    case 'bwarm': // 부드럽게 부푸는 베이스 (호수)
      h = Math.max(0.05, L * 0.8);
      C.tone(V, { at, f, a: 0.03, hold: h, d: h + 0.35, vol: 0.8 * g }); C.tone(V, { at, f, type: 'triangle', a: 0.04, hold: h * 0.5, d: h + 0.2, vol: 0.25 * g }); return;
    case 'bdrv': // 찌그린 베이스 (용암): 톱니를 찌그려 낮게 거름 + 사인 몸통. 찌그리기 · 거르기는 목소리(한 박)에 하나씩, 찌그린 뒤 크기는 post로 맞춤
      h = Math.max(0.05, L * 0.7);
      if (!V.drv) { fl = C.filter(V, { type: 'lowpass', f: 420, q: 1.6, to: post(V, 0.3 * g) }); V.drv = C.drive(V, 0.4, fl); V.drv.oversample = 'none'; }
      C.tone(V, { at, f, type: 'sawtooth', a: 0.004, hold: h, d: h + 0.15, vol: 0.7, to: V.drv }); C.tone(V, { at, f, a: 0.004, hold: h, d: h + 0.2, vol: 0.6 * g }); return;
  }
}
// 크기 조절 마디 하나 (찌그린 소리는 들어온 크기와 상관없이 커지니 뒤에서 줄임)
function post(V, gv) { const n = C.audio().createGain(); n.gain.value = gv; n.connect(V.in); return n; }
// 목소리 하나에 음 하나 (가락 · 장식)
function play1(k, T, m, v, L, p) { const V = vo(T, v, REV[k] == null ? 0.4 : REV[k], lifeOf(k, L), p); if (V) note(V, k, 0, mtof(m), 1, L); }
// 오래 가는 것 · 한 번뿐인 것
function play(k, T, m, v, L, p, x) {
  const f = mtof(m); let V, fl, w, h;
  switch (k) {
    case 'pad': pad(T, x, L, v); return;
    case 'drone': // 용암굴 밑바닥 드론: 톱니 하나를 살짝 찌그려 낮게 거름 + 다섯째 · 아래 옥타브 사인
      h = Math.max(0, L - 0.9); V = voS(T, v, 0.3, L + 1.9, 0); if (!V) return;
      fl = C.filter(V, { type: 'lowpass', f: 130, f1: 260, d: L, q: 1.4 }); w = C.drive(V, 0.3, fl); w.oversample = 'none';
      C.tone(V, { f, type: 'sawtooth', a: 0.9, hold: h, d: L + 1.6, vol: 0.5, detune: -6, to: w });
      C.tone(V, { f: f * 1.5, a: 1.1, hold: h, d: L + 1.6, vol: 0.18, detune: 5 });
      C.tone(V, { f: f / 2, a: 0.9, hold: h, d: L + 1.6, vol: 0.5 }); return;
    case 'ten': // 긴장 화음: 높은 두 음이 반음으로 부딪히며 떨림 + 낮은 셋온음
      h = Math.max(0, L - 1.2); V = voS(T, v, 0.6, L + 1.8, 0); if (!V) return;
      C.tone(V, { f, a: 1.0, hold: h, d: L + 1.5, vol: 0.5, vib: [5.5, 14] }); C.tone(V, { f: mtof(m + 1), a: 1.2, hold: h, d: L + 1.5, vol: 0.4, vib: [4.3, 10] });
      C.tone(V, { f: mtof(m - 18), type: 'triangle', a: 1.5, hold: h, d: L + 1.2, vol: 0.5 }); return;
    case 'alarm': // 붕괴 경보: 짧은 네모파
      V = vo(T, v, 0.3, 0.25, p); if (!V) return;
      fl = C.filter(V, { type: 'lowpass', f: 2600, q: 1 }); C.tone(V, { f, type: 'square', a: 0.004, d: 0.13, vol: 0.5, to: fl }); return;
    case 'rise': // 솟는 잡음 (붕괴, 두 마디)
      V = vo(T, v, 0.5, L + 0.2, 0); if (!V) return;
      C.noise(V, { color: 'pink', filter: 'bandpass', f: 300, f1: 3500, slide: L, q: 2.5, a: L * 0.9, d: L + 0.05, vol: 1 }); return;
    default: play1(k, T, m, v, L, p);
  }
}
// 잡음 타악기 여러 번을 잡음 하나로: 목소리(한 박)마다 종류별로 잡음 · 거르기 · 크기를 하나씩 만들고, 칠 때마다 크기 모양만 더함
function nh(V, k, color, type, f, q, at, a, d, vol) {
  if (!V.nz) V.nz = {};
  let z = V.nz[k];
  if (!z) {
    const ctx = C.audio(), src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = C.nb[color]; src.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0;
    src.connect(fl); fl.connect(g); g.connect(V.in); src.start(V.t0 + at, Math.random() * 1.5); src.stop(V.end); V.srcs.push(src);
    z = V.nz[k] = g;
  }
  const t = V.t0 + at, p = z.gain; d = Math.min(d, S.sd * 0.95); // 다음 칸 전에 끝나게 (빠를 때 겹쳐 딸깍이지 않게)
  p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a); p.exponentialRampToValueAtTime(0.0001, t + d); p.setValueAtTime(0, t + d + 0.001);
}
// 화음 깔개: 화음 하나에 목소리 하나, 오실레이터 5개 이하. 거르기가 화음마다 열렸다 닫혔다 함.
function pad(T, notes, dur, v) {
  const P = S.st.pad, a = Math.min(P.att, dur * 0.6), rel = P.rel, ext = a * 0.8; // ext: 다음 화음이 차오를 때까지 조금 더 버팀 (사이가 비지 않게)
  const V = voS(T, v, P.rev, dur + ext + rel + 0.15, 0); if (!V) return;
  const up = (S.nChord & 1) === 0, wv = P.wave ? waves()[P.wave] : null;
  const fl = C.filter(V, { type: 'lowpass', f: up ? P.lp : P.lp1, f1: up ? P.lp1 : P.lp, d: dur, q: 0.7 });
  const n = Math.min(5, notes.length), g = 0.55 / Math.sqrt(n);
  for (let i = 0; i < n; i++) C.tone(V, { f: mtof(notes[i]), type: P.type, wave: wv, a, hold: Math.max(0, dur - a + ext), d: dur + ext + rel, vol: g, detune: (i & 1 ? 1 : -1) * P.det * (1 + i * 0.35), to: fl });
}
// 타악기: 한 박에 나는 것들을 목소리 하나(V)에 모아 붙임. g 세기, m 음(채우기용), at 박 시작에서 몇 초 뒤
function hit(V, k, g, m, at) {
  let f;
  switch (k) {
    case 'kick': C.tone(V, { at, f: 118, f1: 44, slide: 0.08, a: 0.002, d: 0.36, vol: g }); C.noise(V, { at, filter: 'lowpass', f: 2500, d: 0.014, vol: g * 0.2 }); return;
    case 'hb': // 심장 박동: 쿵-쿵
      C.tone(V, { at, f: 96, f1: 40, slide: 0.09, a: 0.003, d: 0.32, vol: g }); C.tone(V, { at: at + 0.17, f: 90, f1: 40, slide: 0.08, a: 0.003, d: 0.28, vol: g * 0.6 }); return;
    case 'shk': nh(V, k, 'white', 'highpass', 7000, 0.8, at, 0.006, 0.05, g * 0.35); return;
    case 'swish': nh(V, k, 'white', 'highpass', 5200, 0.7, at, 0.03, 0.13, g * 0.3); return;
    case 'grit': nh(V, k, 'pink', 'bandpass', 3200, 1.3, at, 0.003, 0.05, g * 0.5); return;
    case 'rim': C.noise(V, { at, filter: 'bandpass', f: 2100, q: 6, d: 0.035, vol: g * 1.2 }); C.tone(V, { at, f: 1650, d: 0.03, vol: g * 0.15 }); return;
    case 'tom': f = mtof(m || 50); C.tone(V, { at, f: f * 1.5, f1: f, slide: 0.06, d: 0.4, vol: g * 0.8 }); C.noise(V, { at, filter: 'lowpass', f: 900, d: 0.04, vol: g * 0.25 }); return;
    case 'hd': C.tone(V, { at, f: 260, f1: 205, slide: 0.03, d: 0.2, vol: g * 0.6 }); C.noise(V, { at, filter: 'bandpass', f: 1800, q: 2, d: 0.02, vol: g * 0.3 }); return;
    case 'hdl': C.tone(V, { at, f: 150, f1: 112, slide: 0.05, d: 0.32, vol: g * 0.75 }); C.noise(V, { at, filter: 'bandpass', f: 900, q: 2, d: 0.025, vol: g * 0.25 }); return;
    case 'T': // 큰 타이코
      C.tone(V, { at, f: 150, f1: 56, slide: 0.15, a: 0.003, d: 0.8, vol: g * 0.9 }); C.noise(V, { at, color: 'brown', filter: 'lowpass', f: 700, d: 0.22, vol: g * 0.8 }); return;
    case 'tk': f = m ? mtof(m) : 190; C.tone(V, { at, f: f * 1.6, f1: f, slide: 0.04, d: 0.3, vol: g * 0.6 }); C.noise(V, { at, filter: 'bandpass', f: 1400, q: 1.5, d: 0.03, vol: g * 0.3 }); return;
    case 'metal': C.fm(V, { at, f: m ? mtof(m) : 680, ratio: 1.414, index: 5, index1: 0.3, bright: 0.4, d: 0.5, vol: g * 0.22 }); C.noise(V, { at, filter: 'highpass', f: 5000, d: 0.06, vol: g * 0.15 }); return;
  }
}

// ---------- 승강기 · 전멸 ----------
// 승강기: 음계를 두 옥타브 내려오는 반짝임(점점 느리고 작게) + 내려가는 바람 소리 + 미끄러져 내려가는 두 음, 3초쯤
function liftFx(T) {
  const st = FLOORS[S.floor] || F1, sc = SC[st.mode], n = sc.length, r = st.root;
  const V = voS(T, MIX.mel * 0.7, 0.8, 4.4, 0);
  if (V) {
    let at = 0;
    for (let i = 0; i < 12; i++) {
      const deg = 2 * n - 1 - i, m = r + 12 + Math.floor(deg / n) * 12 + sc[deg % n];
      C.fm(V, { at, f: mtof(m), ratio: 3.5, index: 1, index1: 0.03, bright: 0.3, d: 1.1, vol: 0.55 * (1 - i / 16) });
      at += 0.17 + i * 0.012;
    }
  }
  const Wv = voS(T, MIX.drone * 1.4, 0.6, 3.8, 0);
  if (Wv) {
    C.noise(Wv, { color: 'pink', filter: 'bandpass', f: 2400, f1: 150, slide: 3.0, q: 1.8, a: 1.0, hold: 1.0, d: 3.4, vol: 0.35 });
    C.tone(Wv, { f: mtof(r + 7), f1: mtof(r - 17), slide: 3.2, a: 0.6, hold: 1.4, d: 3.5, vol: 0.18 });
    C.tone(Wv, { type: 'triangle', f: mtof(r + 12), f1: mtof(r - 12), slide: 3.2, a: 0.6, hold: 1.4, d: 3.5, vol: 0.12, detune: 9 });
  }
}
// 이어 붙이는 드론: 'hold' 승강기 뒤 부드러운 울림(뿌리 · 다섯째 · 옥타브), 'wipe' 낮고 불안한 울림(맥놀이 + 셋온음 + 낮은 바람)
function holdDrone(kind, T) {
  // 다음 드론이 D초 뒤에 오르기 시작해 다 오를 때(a초)까지 버틴 뒤 2.6초에 걸쳐 사라짐 → 사이가 비지 않음
  const st = FLOORS[S.floor] || F1, r = 36 + (((st.root - 36) % 12) + 12) % 12, D = DRONE_EVERY, h = D, life = D + 2.5 + 2.6;
  const wipe = kind === 'wipe';
  const V = voS(T, MIX.drone * (wipe ? 0.8 : 0.9), wipe ? 0.45 : 0.7, life + 0.1, 0); if (!V) return;
  const fl = C.filter(V, { type: 'lowpass', f: wipe ? 260 : 520, f1: wipe ? 420 : 800, d: D, q: 0.9 });
  if (!wipe) {
    C.tone(V, { f: mtof(r), a: 2.5, hold: h, d: life, vol: 0.6, to: fl });
    C.tone(V, { f: mtof(r + 7), type: 'triangle', a: 2.5, hold: h, d: life, vol: 0.22, detune: 4, to: fl });
    C.tone(V, { f: mtof(r + 12), wave: waves().glass, a: 2.5, hold: h, d: life, vol: 0.12, detune: -6, vib: [0.25, 8], to: fl });
  } else {
    C.tone(V, { f: mtof(r), a: 2.5, hold: h, d: life, vol: 0.6, to: fl });
    C.tone(V, { f: mtof(r), type: 'sawtooth', detune: 13, a: 2.5, hold: h, d: life, vol: 0.2, to: fl });
    C.tone(V, { f: mtof(r + 6), type: 'triangle', a: 2.5, hold: h, d: life, vol: 0.1, vib: [0.17, 30], to: fl });
    C.noise(V, { color: 'brown', filter: 'lowpass', f: 300, a: 2.5, hold: h, d: life, vol: 0.25 });
  }
}

// ---------- 화음 · 음계 (마디마다) ----------
const msc = new Int16Array(48), mct = new Uint8Array(48), arpN = new Int16Array(8); let mscN = 0;
let cMask = 0, sMask = 0, cRoot = 0, cQ = Q.m;
function setChord(st, ch) {
  cQ = Q[ch[1]] || Q.m; cRoot = st.root + ch[0];
  cMask = maskOf(cRoot, cQ[0]); const kMask = maskOf(st.root, SC[st.mode]);
  sMask = (cMask & ~kMask) ? (maskOf(cRoot, SC[cQ[1]]) | cMask) : kMask; // 조 밖 음을 쓰는 화음이면 그 화음의 음계를 따름
  mscN = 0;
  for (let n = st.reg - 9; n <= st.reg + 16 && mscN < 48; n++) { const pc = n % 12; if (sMask & (1 << pc)) { msc[mscN] = n; mct[mscN] = (cMask >> pc) & 1; mscN++; } }
  S.chordName = NAMES[cRoot % 12] + ch[1];
}
function ctNear(m) { let bi = 0, bd = 1e9; for (let i = 0; i < mscN; i++) if (mct[i]) { const d = Math.abs(msc[i] - m); if (d < bd) { bd = d; bi = i; } } return bi; }
function snap(i) { if (mct[i]) return i; if (i + 1 < mscN && mct[i + 1]) return i + 1; if (i > 0 && mct[i - 1]) return i - 1; return i; }
// 깔개 자리 잡기: 화음 음을 padC 근처 한 옥타브에 모으고(움직임이 작아짐), 넷이면 둘째 높은 음을 내려 펼침 + 아래 뿌리음
function voicing(st) {
  const iv = cQ[0], out = [], c = st.padC, skip5 = iv.length >= 5;
  for (let i = 1; i < iv.length; i++) { if (skip5 && iv[i] === 7) continue; let n = cRoot + iv[i]; while (n < c - 5) n += 12; while (n >= c + 7) n -= 12; if (out.indexOf(n) < 0) out.push(n); }
  if (out.length < 3) { let n = cRoot; while (n < c - 5) n += 12; while (n >= c + 7) n -= 12; if (out.indexOf(n) < 0) out.push(n); }
  out.sort((a, b) => a - b);
  if (out.length >= 4) out[out.length - 2] -= 12;
  let r = cRoot; while (r >= c - 5) r -= 12; while (r < c - 17) r += 12;
  out.push(r); out.sort((a, b) => a - b);
  return out.length > 5 ? out.slice(out.length - 5) : out;
}
// 베이스 음정 부호 → 반음 (화음 · 음계에 맞춤)
function bIv(code, br) {
  const has = (k) => (cMask >> ((br + k) % 12)) & 1, inS = (k) => (sMask >> (((br + k) % 12) + 12) % 12) & 1;
  if (code === 7) return has(7) ? 7 : has(8) ? 8 : has(6) ? 6 : 7;
  if (code === 3) return has(3) ? 3 : has(4) ? 4 : 7;
  if (code === 1) return inS(1) ? 1 : 2;
  if (code === -1) return inS(-1 + 12) ? -1 : -2;
  return code;
}

// ---------- 가락 만들기 ----------
// 2마디 동기: [칸, 음계 걸음(닻에서), 길이(칸), 세기]
function makeMotif(st) {
  const n2 = st.steps * 2, b = st.beat, out = [];
  for (let s = 0; s <= n2 - b; s++) { // 센 박일수록 음이 놓이기 쉬움, 16분 뒤칸(앞당김)은 가끔만
    const w = s % st.steps === 0 ? 0.85 : s % b === 0 ? 0.55 : s % 2 === 0 ? 0.28 : (s + 1) % b === 0 ? 0.1 : 0;
    if (R() < (s === 0 ? 0.8 : w)) { out.push([s, 0, 0, s % b === 0 ? 1 : 0.8]); if (s % 2) s++; }
  }
  while (out.length > 6) out.splice(1 + ri(out.length - 1), 1);
  for (let s = b; out.length < 3 && s < n2; s += b) if (!out.some((n) => n[0] === s)) out.push([s, 0, 0, 1]);
  out.sort((a, c) => a[0] - c[0]);
  const STEP = [-2, -1, -1, 1, 1, 2, 3, -3, 0, 1, -1];
  let d = 0;
  for (let i = 0; i < out.length; i++) {
    if (i > 0) { d += STEP[ri(STEP.length)]; if (d > 5) d -= 3; if (d < -4) d += 3; }
    out[i][1] = d; out[i][2] = (i + 1 < out.length ? out[i + 1][0] : n2) - out[i][0];
  }
  return out;
}
// 절 하나의 가락: 2마디씩 [동기, 대답, 변형, 마침]을 되풀이
function startSection(st, name, len) {
  const L = name[0]; S.line = []; S.lineKey = S.si + S.cyc * 1000;
  if (L === 'I' || L === 'X') return;
  const gen = S.cyc >> 1;
  if (!S.mot[L] || S.motKey[L] !== gen) { seed(hash(st.sid, L.charCodeAt(0), gen)); S.mot[L] = makeMotif(st); S.motKey[L] = gen; }
  const M = S.mot[L], n2 = st.steps * 2, half = st.steps;
  seed(hash(st.sid + 11, S.si, S.cyc));
  const put = (s, d, l, v, a, r, k) => S.line.push({ s, d, l, v, a, r, k });
  for (let seg = 0; seg * 2 < len; seg++) {
    const base = seg * n2, kind = seg % 4;
    if (kind === 0) { // 동기 그대로 (가끔 꾸밈음)
      const orn = R() < 0.35 ? 1 + ri(M.length - 1) : -1;
      for (let i = 0; i < M.length; i++) { const n = M[i]; if (i === orn && n[0] > 0) put(base + n[0] - 1, n[1] + 1, 1, 0.6, 0, 0, kind); put(base + n[0], n[1], n[2], n[3], 0, 0, kind); }
    } else if (kind === 1) { // 대답: 뒤집기 또는 꼬리 바꾸기, 끝은 화음 음으로 풀림
      if (R() < 0.55) { for (let i = 0; i < M.length; i++) { const n = M[i]; put(base + n[0], i ? -n[1] : 0, n[2], n[3], 0, i === M.length - 1, kind); } }
      else {
        let d = 0, last = 0; for (const n of M) if (n[0] < half) { put(base + n[0], n[1], n[2], n[3], 0, 0, kind); d = n[1]; last = n[0]; }
        const cnt = 1 + ri(3); let s = Math.max(half, last + 2);
        for (let j = 0; j < cnt && s < n2; j++) { d += [-2, -1, 1, 2][ri(4)]; const l = j === cnt - 1 ? n2 - s : st.beat; put(base + s, d, l, s % st.beat === 0 ? 1 : 0.8, 0, j === cnt - 1, kind); s += l; }
      }
    } else if (kind === 2) { // 변형: 위로 올리기 · 아래로 · 반 박 밀기
      const r = R(), a = r < 0.4 ? 2 : r < 0.6 ? -2 : r < 0.75 ? 4 : 0, sh = a === 0 ? 2 : 0;
      for (const n of M) { const s = n[0] + sh; if (s < n2) put(base + s, n[1], Math.max(1, Math.min(n[2], n2 - s)), n[3] * (sh ? 0.9 : 1), a, 0, kind); }
    } else { // 마침: 첫 마디 앞부분 + 둘째 마디 첫 박에 긴 화음 음
      for (const n of M) if (n[0] < half - st.beat) put(base + n[0], n[1], Math.min(n[2], half - n[0]), n[3], 0, 0, kind);
      put(base + half, 0, half, 1, 0, 1, kind);
    }
  }
}

// ---------- 마디 계획 ----------
// 마디 첫 칸 직전에 한 번: 화음 · 겹 · 가락을 정해 EV에 적어 둠. 칸마다 emit()이 그 칸 것만 소리 냄.
// g: 0 혼자 나는 음, 1 타악기 · 2 펼침화음 · 3 베이스 (이 셋은 한 박씩 목소리 하나로 묶음)
const EV = []; for (let i = 0; i < 200; i++) EV.push({ s: 0, k: '', m: 0, v: 0, l: 0, p: 0, x: null, g: 0 });
let nEv = 0;
function ev(s, k, m, v, l, p, x, g) { if (s < 0 || s >= S.st.steps || nEv >= EV.length || v <= 0.0005) return; const e = EV[nEv++]; e.s = s; e.k = k; e.m = m; e.v = v; e.l = l; e.p = p; e.x = x; e.g = g || 0; }
function evP(s, k, v, m) { if (v > 0.01) ev(s, k, m, v, 1, 0, null, 1); }
function progOf(st, name) { const n = (S.cyc & 1) && SWAP[name] && st.prog[SWAP[name]] ? SWAP[name] : name; return st.prog[n]; }
function lenOf(p) { let n = 0; for (let i = 0; i < p.length; i++) n += p[i][2]; return n; }
function advanceForm() { const st = S.st; S.sb++; if (S.sb >= lenOf(progOf(st, st.form[S.si]))) { S.sb = 0; S.si++; if (S.si >= st.form.length) { S.si = st.loopTo || 0; S.cyc++; } } }
function resetForm(st) { S.si = 0; S.sb = 0; S.cyc = 0; S.lineKey = -1; S.mot = {}; S.motKey = {}; S.lastMel = st.reg; S.nChord = 0; }
function startStyle(st, T0) { S.st = st; resetForm(st); S.step = 0; S.next = T0; S.bpm = st.bpm; S.sd = 60 / st.bpm / 4; nEv = 0; }

function planBar(from) {
  if (S.pend >= 0 && S.mode === 'play') { fadeRing(RS, 2.5); S.floor = S.pend; S.pend = -1; S.st = FLOORS[S.floor]; resetForm(S.st); } // 층 바뀜: 옛 깔개는 2.5초에 걸쳐 줄고 새 층이 첫 마디부터
  const st = S.st, steps = st.steps, beat = st.beat, fixed = st.kFix != null, gain = st.gain || 1;
  nEv = 0;
  const k0 = fixed ? st.kFix : S.col ? Math.max(S.k, 0.92) : S.k;
  S.bpm = st.bpm * (fixed ? 1 : (1 + TEMPO_UP * sm(0.3, 1, S.k)) * (S.col ? COLLAPSE_TEMPO : 1));
  S.sd = 60 / S.bpm / 4;
  const name = st.form[S.si], L = name[0], prog = progOf(st, name), secLen = lenOf(prog); S.secName = name;
  if (S.lineKey !== S.si + S.cyc * 1000) startSection(st, name, secLen);
  seed(hash(st.sid, S.si * 64 + S.sb, S.cyc + 17));
  let acc = 0, ci = 0; while (ci < prog.length - 1 && S.sb >= acc + prog[ci][2]) { acc += prog[ci][2]; ci++; }
  const ch = prog[ci], left = acc + ch[2] - S.sb, cStart = S.sb === acc || from > 0;
  setChord(st, ch);
  const boost = L === 'X' ? -0.3 : L === 'I' ? -0.35 : L === 'B' ? 0.12 : 0;
  const kk = clamp(k0 + boost * (1 - k0), 0, 1); S.kk = kk;
  const g1 = sm(LV[0] - 0.07, LV[0] + 0.07, kk), g2 = sm(LV[1] - 0.06, LV[1] + 0.06, kk), g3 = sm(LV[2] - 0.05, LV[2] + 0.05, kk);
  const lvl = kk >= LV[2] ? 3 : kk >= LV[1] ? 2 : kk >= LV[0] - 0.07 ? 1 : 0;

  // 깔개 · 드론 · 긴장 화음 (화음이 바뀔 때)
  if (cStart) {
    S.nChord++;
    ev(from, 'pad', 0, MIX.pad * st.pad.vol * gain * (1 + 0.1 * kk), left * steps - from, 0, voicing(st));
    if (g3 > 0.04 && L !== 'I') { let m = cRoot + 7; while (m < st.reg + 3) m += 12; while (m > st.reg + 15) m -= 12; ev(from, 'ten', m, MIX.ten * g3 * gain, left * steps - from, 0, null); }
  }
  if (st.drone && (S.sb % 2 === 0 || from > 0)) ev(from, 'drone', st.root - 12, MIX.drone * (st.droneVol || 1) * (0.7 + 0.5 * kk) * gain, (S.sb % 2 === 0 ? 2 : 1) * steps - from, 0, null);

  // 가락
  if (S.sb % 2 === 0 || from > 0) S.anc = ctNear(S.lastMel * 0.5 + st.reg * 0.5);
  if (S.line.length) {
    const ins = st.mel[L === 'B' && st.mel.length > 1 ? 1 : 0], lo = S.sb * steps, hi = lo + steps;
    const thin = kk < 0.22, dim = kk >= LV[1], dim2 = kk >= LV[2], mv = MIX.mel * gain * (0.8 + 0.25 * kk) * (L === 'B' ? 1.08 : 1);
    for (let j = 0; j < S.line.length; j++) {
      const n = S.line[j]; if (n.s < lo || n.s >= hi) continue;
      const s = n.s - lo;
      if (thin && ((n.k === 1 && !n.r && R() < 0.7) || (n.v < 0.9 && R() < 0.5))) continue; // 조용할 때는 드문드문
      let i = clamp(S.anc + n.d + n.a, 0, mscN - 1);
      if (n.r) i = ctNear(msc[i]); else if (s === 0 || s * 2 === steps) i = snap(i); // 마디 첫 박 · 가운데 박은 화음 음에 붙임
      if (j > 0 && i === S.melI && n.d !== S.melD) i = clamp(i + (n.d > S.melD ? 1 : -1), 0, mscN - 1); // 동기가 움직이려던 곳에서 같은 음이 되지 않게
      S.melI = i; S.melD = n.d;
      const m = msc[i], p = (R() - 0.5) * 0.5, v = mv * n.v; S.lastMel = m;
      ev(s, ins, m, v, n.l, p, null);
      if (st.echo && !dim && n.l >= 6 && R() < 0.6 && (ins === 'bell' || ins === 'box')) ev(s + 3, ins, m, v * 0.28, n.l, -p * 1.6, null); // 긴 음 뒤 빈자리에만 수정에 튕긴 메아리
      if (dim && n.l >= 4) { // 빠른 가락: 지나가는 음
        const half = n.l >> 1, j2 = clamp(i + (R() < 0.5 ? 1 : -1), 0, mscN - 1);
        ev(s + half, ins, msc[j2], v * 0.7, half, p, null);
        if (dim2 && n.l >= 6) ev(s + half + (half >> 1), ins, msc[clamp(j2 + (j2 > i ? 1 : -1), 0, mscN - 1)], v * 0.6, half >> 1, p, null);
      }
    }
  }

  // 펼침화음 되풀이 (0.6~ 8분, 0.8~ 16분)
  if (st.arp && g2 > 0.04 && L !== 'I') {
    let na = 0; for (let n = st.reg - 10 + (st.arpUp || 0); n <= st.reg + 3 + (st.arpUp || 0) && na < 8; n++) if (cMask & (1 << (n % 12))) arpN[na++] = n;
    const rate = kk >= LV[2] ? 1 : 2, sh = SHAPES[(S.si + S.cyc) % SHAPES.length];
    if (na) for (let s = 0, j = 0; s < steps; s += rate, j++) {
      const a = s % beat === 0 ? 1 : s % 2 === 0 ? 0.75 : 0.55;
      ev(s, st.arp, arpN[sh[j % sh.length] % na], MIX.arp * gain * a * g2 * (rate === 1 ? 0.8 : 1), rate, 0, null, 2);
    }
  }

  // 베이스
  let bl = lvl; while (bl >= 0 && !st.bassPat[bl]) bl--;
  if (bl >= 0 && L !== 'I') {
    const bp = st.bassPat[bl], br = st.bassLo + (((cRoot - st.bassLo) % 12) + 12) % 12, bg = MIX.bass * gain * (lvl === 1 ? g1 : 1) * (L === 'X' ? 0.7 : 1);
    for (let j = 0; j < bp.length; j++) { const b = bp[j]; ev(b[0], st.bass, br + bIv(b[1], br), bg * b[3], b[2], 0, null, 3); }
  }

  // 타악기
  let pl = lvl; if (L === 'X' || L === 'I') pl = Math.max(0, pl - 2);
  const pp = st.perc[pl], nextName = st.form[S.si + 1 < st.form.length ? S.si + 1 : st.loopTo || 0];
  const fillBar = pl >= 1 && st.fill && S.sb === secLen - 1 && nextName[0] !== 'X' && nextName[0] !== 'I', fs = steps - beat;
  if (pp) {
    const pg = pl === 1 ? g1 : 1;
    for (const key in pp) {
      const pat = pp[key];
      for (let s = 0; s < steps; s++) {
        if (fillBar && s >= fs) break;
        const c = pat.charCodeAt(s) - 48; if (c < 1 || c > 9) continue;
        if (c < 5 && R() < 0.06) continue; // 약한 것은 가끔 빠짐 (사람 손처럼)
        evP(s, key, (c / 9) * pg * (0.88 + 0.24 * R()), key === 'metal' ? st.root + 27 : 0);
      }
    }
  }
  if (fillBar) { let j = 0; for (let s = fs; s < steps; s++) { if (beat === 6 && (s - fs) % 2 === 1 && s !== steps - 1) continue; evP(s, st.fill, 0.5 + 0.1 * j, st.root + 7 - 3 * j); j++; } }
  // 심장 박동 (0.8~): 마디에 두 번, 붕괴 때는 박마다
  if (g3 > 0.04 && L !== 'I') { const every = S.col ? beat : steps / 2; for (let s = 0; s < steps; s += every) evP(s, 'hb', 0.85 * g3, 0); }
  // 붕괴 경보: 박마다 반음 오르내림 + 두 마디마다 솟는 잡음
  if (S.col && !fixed) {
    const hiN = st.root + 25; let j = 0;
    for (let s = 0; s < steps; s += beat, j++) ev(s, 'alarm', (j & 1) ? hiN - 1 : hiN, MIX.alarm * gain, 1, (j & 1) ? 0.35 : -0.35, null);
    if ((S.bar & 1) === 0) ev(0, 'rise', 0, MIX.alarm * 1.4 * gain, steps * 2, 0, null);
  }
  // 층 장식 (물방울 · 거품 · 불티): 쉬는 곳에서 더 자주, 긴장이 높으면 덜
  if (st.acc) {
    const pa = clamp((L === 'X' || L === 'I' ? 1.4 : 1) * st.accP * (1 - 0.5 * sm(0.5, 0.9, kk)), 0, 0.95);
    let n = R() < pa ? 1 : 0; if (n && R() < pa * 0.45) n++;
    for (let a = 0; a < n; a++) {
      const s = ri(steps); let ix = ri(mscN); if (!mct[ix]) ix = snap(ix);
      if (st.acc === 'bub') { const c = 2 + ri(2); for (let b = 0; b < c; b++) ev(s + b, 'bub', msc[clamp(ix + b * 2, 0, mscN - 1)], MIX.acc * gain * (0.5 + 0.4 * R()), 1, (R() - 0.5) * 1.2, null); }
      else ev(s, st.acc, msc[ix] + 12, MIX.acc * gain * (0.55 + 0.45 * R()), 1, (R() - 0.5) * 1.3, null);
    }
  }
  advanceForm();
}

// 이 칸에 적힌 것들을 소리 냄 (타악기는 목소리 하나로 묶음)
// 타악기 · 펼침화음 · 베이스는 박 첫 칸에서 그 박 것을 한꺼번에(목소리 하나씩) 잡음
function emit(T, s) {
  const st = S.st, b0 = s % st.beat === 0, bd = st.beat * S.sd;
  let kit = null, av = null, bv = null;
  for (let i = 0; i < nEv; i++) {
    const e = EV[i];
    if (e.g) {
      if (!b0 || e.s < s || e.s >= s + st.beat) continue;
      const at = (e.s - s) * S.sd, L = e.l * S.sd;
      if (e.g === 1) { if (!kit && !(kit = vo(T, MIX.perc * (st.gain || 1), st.kitRev || 0.2, bd + 1.3, 0))) continue; hit(kit, e.k, e.v, e.m, at); }
      else if (e.g === 2) { if (!av && !(av = vo(T, 1, REV[e.k], bd + lifeOf(e.k, L), (s / st.beat) & 1 ? 0.25 : -0.25))) continue; note(av, e.k, at, mtof(e.m), e.v, L); }
      else { if (!bv && !(bv = vo(T, 1, REV[e.k], st.steps * S.sd + 0.6, 0))) continue; note(bv, e.k, at, mtof(e.m), e.v, L); }
    } else if (e.s === s) { play(e.k, T, e.m, e.v, e.l * S.sd, e.p, e.x); if (music.onNote) music.onNote(e.k, T, e.m, e.v); }
  }
}

// 늦게 불렸을 때: 밀린 음은 버리고 다음 박부터 (마디를 건너뛰면 형식도 그만큼 넘김)
function resync(t) {
  const st = S.st, planned = S.step > 0;
  let n = Math.ceil((t + 0.03 - S.next) / S.sd); if (n < 1) n = 1;
  let abs = S.step + n; abs = Math.ceil(abs / st.beat) * st.beat;
  const bars = Math.floor(abs / st.steps), ns = abs - bars * st.steps;
  S.next += (abs - S.step) * S.sd;
  if (bars > 0) {
    for (let i = planned ? 1 : 0; i < bars && i < 64; i++) advanceForm(); // 아주 오래 멈췄어도 64마디까지만 넘김
    S.bar += bars; S.step = ns;
    if (ns > 0) planBar(ns);
  } else {
    S.step = ns;
    if (!planned && ns > 0) planBar(ns);
  }
}

// ---------- 밖에서 부르는 것 ----------
const MODES = ['off', 'play', 'lift', 'result-ok', 'result-fail', 'wipe'];
export const music = {
  onNote: null, // 고치기용: (악기, 시각, MIDI 음, 크기)를 받는 함수를 넣으면 가락 · 장식 · 깔개 음마다 불림
  update(t) {
    if (!C.audio()) return;
    let dt = S.lastT < 0 ? 0 : t - S.lastT; S.lastT = t;
    if (dt < 0 || dt > 4) { dt = 0; S.k = S.kT; } else if (dt > 0) S.k += (S.kT - S.k) * (1 - Math.exp(-dt / K_TAU));
    const want = dt > 0.2 ? Math.min(1.2, dt * 1.4) : LOOK; S.look = want > S.look ? want : S.look + (want - S.look) * 0.02;
    if (S.dr && S.drNext < t + S.look) { if (S.drNext < t) S.drNext = t + 0.02; holdDrone(S.dr, S.drNext); S.drNext += DRONE_EVERY; }
    if (!S.st) return;
    if (S.next < t + 0.005) resync(t);
    const end = t + S.look;
    while (S.next < end) {
      if (S.step === 0) planBar(0);
      emit(S.next, S.step);
      S.next += S.sd;
      if (++S.step >= S.st.steps) { S.step = 0; S.bar++; }
    }
  },
  setFloor(n) {
    n = clamp(n | 0, 0, 3);
    if (S.mode === 'play' && S.st && S.st.kFix == null) { S.pend = n === S.floor ? -1 : n; return; }
    S.floor = n; S.pend = -1;
  },
  setIntensity(k) { S.kT = clamp(+k || 0, 0, 1); },
  setCollapse(on) { S.col = !!on; },
  setMode(m) {
    if (MODES.indexOf(m) < 0) m = 'off';
    if (m === S.mode) return;
    const t = C.now(), prev = S.mode; S.mode = m; S.dr = null; nEv = 0;
    if (m === 'off') { fadeRing(RS, 1.0); fadeRing(RN, 0.8); S.st = null; return; }
    if (m === 'play') {
      if (S.pend >= 0) { S.floor = S.pend; S.pend = -1; }
      fadeRing(RS, prev === 'lift' || prev === 'wipe' ? 2.5 : 1.5); if (prev !== 'lift') fadeRing(RN, 0.6);
      if (prev !== 'lift') S.k = S.kT; // 처음 시작할 때는 지금 긴장도에서 바로
      startStyle(FLOORS[S.floor], t + 0.1); return;
    }
    if (m === 'lift') { fadeRing(RS, 1.6); fadeRing(RN, 1.2); S.st = null; if (C.audio()) liftFx(t + 0.05); S.dr = 'hold'; S.drNext = t + 2.2; return; }
    if (m === 'wipe') { fadeRing(RS, 1.5); fadeRing(RN, 1.0); S.st = null; S.dr = 'wipe'; S.drNext = t + 0.3; return; }
    fadeRing(RS, 1.2); fadeRing(RN, 0.8); // 결과: 효과음 팡파르 뒤 1.5초에 조용히
    startStyle(m === 'result-ok' ? OK : FAIL, t + 1.5);
  },
  state() { return { floor: S.floor, mode: S.mode, k: Math.round(S.k * 100) / 100, kk: Math.round(S.kk * 100) / 100, bpm: Math.round(S.bpm * 10) / 10, bar: S.bar, sec: S.st ? S.secName : '', chord: S.chordName, voices: S.nv, busy: Math.round(S.busy) }; },
};
