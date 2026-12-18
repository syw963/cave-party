// 스테이지 정의. 구역마다 스테이지 10개, 뒤로 갈수록 어려워져요 (2026-12-19 정우: "맵이 할때마다 생성되는게 아니라 스테이지를 깨는 방식이고 점점 어려워지게").
// 스테이지 지도는 여기 적힌 난이도(prof)로 무작위 동굴 만들기(cavegen.js)를 돌려 후보 수백 개 가운데 봇 검사로 고른 것을
// 지도째 stages/zone1.json에 굳혀 둔 거예요 (node tools/stagegen.js). 그래서 생성기나 방 조각을 나중에 고쳐도 스테이지는 그대로이고,
// 편집 화면(/edit의 '스테이지')에서 지도를 손으로 다듬을 수도 있어요.
//
// 스테이지 하나:
//   id '1-3' · name 이름 · learn 큰 화면 소개에 나오는 이 스테이지에서 처음 나오는 것
//   prof 난이도 (cavegen.js 머리 주석 'prof'): 격자 크기 · 밧줄 방 · 열쇠 · 옆방 · 숨 가쁜 줄 · 보석 · 기름 항아리 · 낙석 · 도구 지형 · 산소 구역
//   oil 처음 기름 (가득 OIL_MAX의 몇 배. 기름이 바닥나면 붕괴가 시작되니까 줄이면 서둘러야 함)
//   need 고를 때 꼭 있어야 하는 것 (만든 동굴의 info에서): shafts · gaps · keys · vault · tools.{hatch, sealed, gully, gasHatch, deepNook, hidden, hiddenGems} 최소 수
//   target 봇 2 · 3 · 4명이 걸린 시간 가운데의 목표 (초). 후보 가운데 봇 시간이 이 시간에 가장 가까운 동굴을 고름 (사람은 봇보다 1.5 ~ 2배 걸림)
'use strict';

const NO_TOOLS = false;
// 도구 지형 하나씩 켜기 (나머지는 0)
const only = (o) => Object.assign({ hatch: 0, gasHatchP: 0, sealP: 0, hiddenSealP: 0, hiddenHatchP: 0, deepNookP: 0, gullyP: 0, hiddenGems: 0 }, o);

const ZONES = [
  {
    n: 1, name: '수정 동굴', floor: 1,
    stages: [
      { name: '첫 걸음', learn: '걷기 · 점프 · 사다리, 보석 캐기, 기름 항아리',
        prof: { gw: 3, gh: 3, shafts: 0, gaps: 0, keys: [], vault: 0, nooks: [1, 2], thin: false, gems: 3, jars: 1, rockKeep: 0, tools: NO_TOOLS, air: { human: 2.6, low: 30 }, minPath: 5 },
        oil: 1, need: {}, target: 25 },
      { name: '깊은 굴', learn: '밧줄 상자 · 동료와 묶여 깊은 굴 내려가기, 떨어지는 돌',
        prof: { gw: 3, gh: 3, shafts: 1, gaps: 0, keys: [], vault: 0, nooks: [1, 2], thin: false, gems: 4, jars: 1, rockKeep: 0.25, tools: NO_TOOLS, air: { human: 2.4, low: 28 }, minPath: 5 },
        oil: 1, need: { shafts: 1 }, target: 35 },
      { name: '독가스 방', learn: '열쇠 수정 · 잠긴 쇠창살, 독가스 방 · 산소 구역 · 숨 가쁜 구역',
        prof: { gw: 4, gh: 4, shafts: 1, gaps: 0, keys: ['gas'], vault: 0, nooks: [1, 2], thin: true, gems: 5, jars: 2, rockKeep: 0.35, tools: NO_TOOLS, air: { human: 2.1, low: 25 }, minPath: 7 },
        oil: 1, need: { shafts: 1, keys: 1 }, target: 50 },
      { name: '구덩이 열쇠', learn: '밧줄로 구덩이 밑에 내려가 열쇠 수정 가져오기',
        prof: { gw: 3, gh: 4, shafts: 1, gaps: 0, keys: ['pit'], vault: 0, nooks: [1, 2], thin: false, gems: 4, jars: 2, rockKeep: 0.3, tools: NO_TOOLS, air: { human: 2.2, low: 26 }, minPath: 6 },
        oil: 1, need: { shafts: 1, keys: 1 }, target: 60 },
      { name: '틈 건너기', learn: '틈 건너기 밧줄 방 · 둘이 누르는 문의 보물방',
        prof: { gw: 4, gh: 4, shafts: 1, gaps: 1, keys: ['pit'], vault: 1, nooks: [1, 2], thin: false, gems: 6, jars: 2, rockKeep: 0.4, tools: NO_TOOLS, air: { human: 2, low: 24 }, minPath: 7 },
        oil: 1, need: { shafts: 1, gaps: 1, keys: 1, vault: 1 }, target: 72 },
      { name: '곡괭이와 등불', learn: '곡괭이로 금 간 바위 부수기 · 큰 등불 섬광으로 숨은 것 찾기',
        prof: { gw: 4, gh: 4, shafts: 1, gaps: 1, keys: ['pit', 'gas'], vault: 0, nooks: [2, 3], thin: true, gems: 6, jars: 2, rockKeep: 0.45, tools: only({ hatch: 2, sealP: 1, hiddenSealP: 0.5, hiddenHatchP: 0.35, hiddenGems: 1 }), air: { human: 1.9, low: 23 }, minPath: 7 },
        oil: 0.95, need: { shafts: 1, keys: 1, tools: { sealed: 1, hiddenGems: 1 } }, target: 82 },
      { name: '낙석 골짜기', learn: '방패로 돌 막기 (낙석 골짜기)',
        prof: { gw: 4, gh: 5, shafts: 1, gaps: 1, keys: ['pit', 'gas'], vault: 0, nooks: [2, 3], thin: true, gems: 6, jars: 3, rockKeep: 0.55, tools: only({ hatch: 1, sealP: 0.5, hiddenSealP: 0.4, hiddenHatchP: 0.25, gullyP: 1, hiddenGems: 1 }), air: { human: 1.8, low: 22 }, minPath: 9 },
        oil: 0.95, need: { shafts: 1, gaps: 1, keys: 2, tools: { gully: 1 } }, target: 92 },
      { name: '짙은 독가스', learn: '산소 주머니로 나와 옆 동료 숨 채우기 (짙은 독가스 굴)',
        prof: { gw: 4, gh: 6, shafts: 2, gaps: 0, keys: ['pit', 'gas'], vault: 1, nooks: [2, 3], thin: true, gems: 7, jars: 3, rockKeep: 0.6, tools: only({ hatch: 2, gasHatchP: 1, deepNookP: 1, sealP: 0.5, hiddenSealP: 0.45, hiddenHatchP: 0.25, gullyP: 0.5, hiddenGems: 1 }), air: { human: 1.7, low: 21 }, minPath: 9 },
        oil: 0.9, need: { shafts: 2, keys: 2, vault: 1, tools: { gasHatch: 1 } }, target: 102 },
      { name: '깊은 갱도', learn: '지금까지 나온 것 모두, 더 빠듯한 산소',
        prof: { gw: 4, gh: 6, shafts: 2, gaps: 1, keys: ['pit', 'gas'], vault: 1, nooks: [2, 3], thin: true, gems: 7, jars: 3, rockKeep: 0.65, tools: only({ hatch: 2, gasHatchP: 0.5, deepNookP: 0.5, sealP: 0.6, hiddenSealP: 0.45, hiddenHatchP: 0.25, gullyP: 0.7, hiddenGems: 1 }), air: { human: 1.55, low: 20 }, minPath: 11 },
        oil: 0.85, need: { shafts: 2, gaps: 1, keys: 2, vault: 1 }, target: 115 },
      { name: '수정 심장부', learn: '1구역 끝판: 가장 큰 동굴 · 적은 산소 · 적은 기름',
        prof: { gw: 5, gh: 6, shafts: 2, gaps: 1, keys: ['pit', 'gas'], vault: 1, nooks: [3, 4], thin: true, gems: 8, jars: 3, rockKeep: 0.75, tools: only({ hatch: 2, gasHatchP: 0.5, deepNookP: 0.5, sealP: 0.7, hiddenSealP: 0.5, hiddenHatchP: 0.3, gullyP: 1, hiddenGems: 1 }), air: { human: 1.45, low: 18 }, minPath: 13 },
        oil: 0.8, need: { shafts: 2, gaps: 1, keys: 2, vault: 1, tools: { gully: 1 } }, target: 135 },
    ],
  },
];
for (const z of ZONES) z.stages.forEach((s, i) => { s.n = i + 1; s.id = `${z.n}-${i + 1}`; s.zone = z.n; });

module.exports = { ZONES };
