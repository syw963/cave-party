// 동굴 탐험대 규칙 · 물리. 서버(server.js), 시험 도구(tools/), 큰 화면(public/host.html)이 같이 써요.
// 여기에는 통신이 없고 계산만 있어요. 동굴(world) 하나에 탐험가(player)들이 있고, step()을 부르면 1/120초씩 흘러가요.
// 좌표: x는 오른쪽, y는 아래쪽(깊이). 한 칸은 가로세로 1m. 탐험가의 (x, y)는 발바닥 가운데. 거리는 m, 시간은 초.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rope.js'), require('./hazards.js'));
  else root.CaveSim = factory(root.CaveRope, root.CaveHaz);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rope, Haz) {
  'use strict';

  // ---------- 숫자 (해 보면서 여기만 고치면 돼요. 큰 화면의 '조작감 조절'로 켜 둔 채 바꿔 볼 수도 있어요) ----------
  const DEFAULTS = {
    H: 1 / 120,        // 계산 간격 (초당 120번. 누른 점프가 늦게 먹히지 않게 범퍼 파티처럼 촘촘하게)
    BODY_W: 0.6,       // 몸 너비
    BODY_H: 0.9,       // 키
    WALK: 5,           // 걷는 속도 (m/s)
    ACC: 60,           // 땅에서 빨라지는 정도
    DEC: 70,           // 스틱을 놓았을 때 멈추는 정도
    TURN: 110,         // 반대쪽으로 꺾을 때
    AIR_ACC: 45,       // 공중에서 방향을 바꾸는 정도
    AIR_DEC: 8,        // 공중에서 스틱을 놓았을 때 느려지는 정도 (작을수록 가던 대로 날아감)
    JUMP_H: 1.6,       // 점프 높이. 1m 턱은 넘고 2m 턱은 못 넘는 값
    JUMP_T: 0.32,      // 꼭대기까지 올라가는 시간
    FALL_G: 40,        // 내려올 때의 중력 (올라갈 때보다 조금 세서 붕 뜨는 느낌이 없음)
    VY_MAX: 20,        // 떨어지는 속도 한도
    COYOTE: 0.15,      // 늦게 눌러도 뛴다: 발판을 벗어난 뒤 이 시간 안에 누르면 점프
    BUFFER: 0.15,      // 미리 눌러도 뛴다: 착지 전 이 시간 안에 누른 점프는 착지하자마자 나감
    LEDGE: 0.3,        // 모서리에 닿으면 올라선다: 턱 윗면에 이만큼 못 미쳐도 올려 줌
    NUDGE: 0.25,       // 뛰어오르다 머리가 모서리에 이만큼 걸리면 옆으로 비켜 줌
    CLIMB: 3,          // 사다리 오르내리는 속도
    LADDER_JUMP: 0.85, // 사다리에서 뛸 때의 점프 세기 (땅에서의 비율)
    LADDER_SNAP: 8,    // 사다리 가운데로 붙는 빠르기
    REGRAB: 0.3,       // 사다리에서 뛴 뒤 다시 잡을 수 있을 때까지
    STUN_FALL: 3,      // 이 높이부터 떨어지면 기절 (3m에서 떨어지면 기절, 그보다 낮으면 괜찮음. 딛고 있던 곳과 떨어진 곳의 높이 차로 잼)
    DIE_T: 60,         // 기절은 저절로 풀리지 않음. 이 시간 안에 동료가 일으켜 주지 않으면 사망 (일으켜 주는 동안은 멈춤)
    REVIVE: 2,         // 동료가 옆에 이만큼 서 있으면 일어남
    REVIVE_R: 1.0,     // 일으켜 줄 수 있는 거리
    DEAD: 0.2,         // 스틱을 이만큼은 밀어야 먹힘
    FULL: 0.75,        // 이만큼 밀면 최고 속도 (그 사이는 천천히 걷기)
    UPDOWN: 0.5,       // 사다리를 잡으려면 위아래로 이만큼
    DROP_HOLD: 0.12,   // 발판에서 내려가려면 스틱을 아래로 이만큼 누르고 있기
    DROP_T: 0.25,      // 그 뒤 이 시간 동안 딛고 있던 발판을 통과 (바로 아래 발판에는 다시 섬)
    // ---- 밧줄 (2단계) ----
    ROPE_LEN: 5,       // 두 사람 사이 줄 길이 한도 (꺾인 길을 따라 잼). 기절하는 높이(3m)보다 길어야 매달리는 장면이 나옴
    ROPE_MIN: 0.7,     // 줄을 타고 올라가 줄일 수 있는 가장 짧은 길이
    ROPE_ITER: 6,      // 줄 계산을 한 번에 몇 번 되풀이할지 (많을수록 덜 늘어나 보임)
    HOLD: 1,           // 땅에 선(또는 사다리를 잡은) 한 사람이 버티는 매달린 사람 수
    SLIP_T: 1,         // 버틸 수 있는 수를 넘으면 이만큼 버티다 미끄러짐
    ROPE_VMAX: 5,      // 줄이 사람을 잡아당겨 낼 수 있는 가장 빠른 속도 (갑자기 당겨져도 튕겨 날아가지 않게)
    SLIP_OFF: 0.25,    // 미끄러지다가 다시 버틸 만해진 뒤 이만큼 지나야 멈춤 (멈췄다 미끄러졌다 깜빡이지 않게)
    SLIP_V: 1.5,       // 못 버티고 끌려갈 때의 빠르기 (그동안 매달린 사람은 그만큼 내려감)
    HAUL: 0.5,         // 매달린 사람을 끌어올리며 걸을 때 속도 비율
    DRAG: 0.75,        // 누운 사람을 끌며 걸을 때 속도 비율
    SWING: 10,         // 매달려 좌우로 흔드는 힘
    HANG_LEDGE: 0.75,  // 줄을 타고 올라 걸린 모서리 윗면이 발에서 이만큼 안이면 올라섬
    HANG_REACH: 1.2,   // 매달린 채 흔들어 벽에 닿았을 때 턱 윗면이 발에서 이만큼 안이면 손으로 잡고 올라섬 (5단계 틈 건너기)
    GRAB_STEEP: 0.6,   // 줄이 이보다 가파르게 위로 가면 스틱을 위로 밀어 줄을 잡을 수 있음 (위쪽 성분)
    // ---- 밧줄 아이템 (5단계). 평소에는 흩어져 다니고, 밧줄 방 입구의 상자에서 집은 밧줄로 동료와 잠깐 묶임 ----
    ROPE_TIME: 40,     // 묶인 뒤 저절로 풀리기까지 (초). 풀리는 순간 매달려 있던 사람은 그냥 떨어짐
    ROPE_WARN: 10,     // 이만큼 남으면 줄이 깜빡이고 알림
    TIE_R: 5,          // 줄로 잰 거리(바위 모서리를 돌아서)가 이 안인 가장 가까운 동료와 묶임
    BOX_R: 0.8,        // 밧줄 상자 가운데에서 이만큼 안에 서면 밧줄을 집음 (한 사람에 하나)
    BOX_N: 2,          // 상자 하나에 든 밧줄 묶음 (4명이면 두 쌍). 풀리면 상자로 돌아옴
    PLATE_T: 0.4,      // 둘이 누르는 문: 문에 딸린 발판을 모두 동시에 이만큼 밟고 있으면 열림 (그 층 동안 열려 있음)
    KEY_R: 0.8,        // 열쇠 수정(지도 글자 K): 몸 가운데에서 이만큼 안에 닿으면 주움 → 가장 가까운 잠긴 쇠창살(L)이 열림 (그 층 동안)
    GAS_RATE: 6,       // 가스 구역 안에서는 산소가 이만큼 배로 빨리 줆 (75초 산소면 12.5초)
    THIN_RATE: 2.5,    // 숨 가쁜 구역 (공기가 희박함): 산소가 이만큼 배로 빨리 줆
    REJOIN_R: 6,       // 폰의 '동료 곁으로': 이 안에 멀쩡한 동료가 없을 때만 (혼자 갇혔을 때)
    REJOIN_OIL: 15,    // '동료 곁으로'에 드는 탐험대 등불 기름 (초)
    // ---- 산소 ----
    O2_MAX: 75,        // 산소가 가득 찼을 때 버티는 시간 (초). 처음 움직인 순간부터 줄고, 다 쓰면 숨이 막혀 쓰러짐 (기절과 같음). 2026-12-18 정우 "난이도 살짝 올리기"로 90 → 75
    AIR_W: 3,          // 산소 구역(지도 글자 O)의 너비 (m). 이 안에 들어서면 산소가 가득 참. 몇 번이든 (없어지지 않음)
    AIR_H: 2.5,        // 산소 구역의 높이 (바닥에서 m)
    O2_LOW: 20,        // 이만큼 남으면 폰과 큰 화면이 알려 줌
    O2_SHARE: 0.5,     // 산소가 떨어져 쓰러진 동료를 일으키면 일으킨 사람의 산소를 이만큼 나눠 줌
    // ---- 등불 기름 (3단계). 탐험대가 함께 씀 ----
    OIL_MAX: 180,      // 층마다 처음 기름 (초). 누구든 처음 움직인 순간부터 줆
    OIL_JAR: 20,       // 기름 항아리 하나로 늘어나는 양 (초)
    OIL_LOW: 30,       // 이만큼 남으면 큰 화면과 폰이 알려 줌
    LAMP_MAX: 6,       // 기름이 가득일 때 등불이 비추는 반지름 (m)
    LAMP_MIN: 2,       // 기름이 바닥났을 때 반지름. 그 사이는 남은 기름에 비례해 줄어듦
    // ---- 보석 · 낙석 · 승강기 (4단계) ----
    GEM_T: 1,          // 작은 보석 옆에 이만큼 서 있으면 캠 (떠나면 캐던 것이 천천히 줄어듦)
    GEM_BIG_T: 2,      // 큰 보석: 두 사람이 같이 옆에 이만큼 서 있으면 캠
    GEM_R: 0.9,        // 보석을 캘 수 있는 가로 거리 (몸 가운데에서)
    GEM_BIG_R: 1.5,    // 큰 보석은 둘이 같이 서야 해서 조금 넓게
    GEM_BIG: 5,        // 큰 보석 하나의 값 (작은 보석은 1)
    GEM_DROP: 3,       // 기절하면 그 자리에 흘리는 보석 수 (탐험대가 이번 층에서 캔 보석에서 빠짐. 다시 주울 수 있음)
    ROCK_EVERY: 12,    // 낙석 평균 간격 (초). 이 값의 2/3 ~ 4/3 사이에서 무작위
    ROCK_WARN: 1,      // 천장이 흔들리고 먼지가 떨어진 뒤 돌이 떨어지기까지
    ROCK_NEAR: 4,      // 움직이는 탐험가에게서 가로로 이만큼 안의 낙석 자리에서 떨어짐
    ROCK_W: 0.8,       // 돌의 너비
    ROCK_G: 30,        // 돌이 떨어지는 세기
    ROCK_START: 8,     // 처음 움직인 뒤 이만큼은 낙석이 없음
    LIFT_WAIT: 1.5,    // 승강기에 모두 탄 채 이만큼 지나면 내려감
    LIFT_T: 3,         // 승강기가 내려가는 시간
    OIL_PTS: 10,       // 남긴 기름 이만큼(초)마다 1점
    CLEAR_PTS: 100,    // 승강기까지 도착하면 (목표). 별 하나에 STAR_PTS, 보석은 덤 (값만큼)
    STAR_PTS: 10,
    // ---- 도구 (7단계). 한 사람이 도구 하나를 들고 다님 (판을 시작하기 전에 폰에서 고름). 폰의 도구 버튼으로 씀 ----
    PICK_T: 1.5,       // 곡괭이: 금 간 바위(지도 글자 X)를 이만큼 쪼면 부서짐 (둘이 같이 쪼면 두 배로 빨리)
    PICK_R: 0.55,      // 곡괭이가 닿는 거리 (몸 가장자리에서)
    LAMP_BIG: 1.5,     // 큰 등불: 평소 등불이 이만큼 넓음 (큰 화면)
    FLASH_T: 3,        // 큰 등불 섬광이 터져 있는 시간. 이 동안 FLASH_R 안에서 바위에 가리지 않은 숨은 것(Q 숨은 금 간 바위 · & 숨은 보석)이 드러남
    FLASH_CD: 10,      // 섬광을 다시 쓸 수 있기까지 (터뜨린 때부터)
    FLASH_R: 10,
    SHIELD_WALK: 0.5,  // 방패를 들면 걷는 속도 비율 (5 → 2.5m/s)
    SHIELD_R: 2,       // 방패를 든 사람 옆 이만큼 안의 동료도 지킴 (머리 위로 둥근 빛막이 둘러져 떨어지는 돌이 막힘)
    BAG_MAX: 75,       // 산소 주머니에 드는 산소 (초). 산소 구역에 들어서면 가득 참
    BAG_R: 2,          // 산소 주머니를 누르면 나와 옆 이만큼 안의 동료에게 모자란 산소를 나눠 줌 (주머니에 든 만큼)
    BAG_CD: 1,         // 산소 주머니를 한 번 누르고 다시 누를 수 있기까지
    DEEP_RATE: 30,     // 짙은 독가스 (산소 주머니로 지나가는 사다리 굴 · 막다른 굴): 산소가 이만큼 배로 빨리 줆 (75초 산소면 2.5초: 9m 사다리 굴을 숨 한 번으로는 못 내려감)
    FALL_EVERY: 2.6,   // 낙석 골짜기: 안에 사람이 있으면 평균 이 간격으로 그 사람 근처 천장에서 돌이 떨어짐
    // ---- 8단계: 붕괴 · 완급 조절 · 원정 ----
    // 붕괴: 기름이 바닥나면 동굴이 무너지기 시작함. 위에서 쫓아 내려오는 벽은 없음 (2026-12-07 정우 "시간제한은 하지마").
    //   대신 서 있는 사람 머리 근처 천장에서 돌이 쉼 없이 떨어짐 (1초 예고 · 방패로 막힘). 기름 항아리를 주우면 멈춤
    QUAKE_EVERY: 5,    // 붕괴가 막 시작됐을 때 돌 간격 (초)
    QUAKE_MIN: 2,      // 기름 없이 오래 버틸수록 짧아져 QUAKE_RAMP초 뒤에는 이 간격
    QUAKE_RAMP: 60,
    // 완급 조절: 낙석 · 골짜기 돌 · 용암 분출이 나오는 빠르기 배율 (층마다 1에서 시작). 낙석은 12초 → 8 ~ 24초
    PACE_MIN: 0.5,
    PACE_MAX: 1.5,
    PACE_UP: 0.01,     // 아무도 쓰러져 있지 않은 채 움직이는 동안 초마다 이만큼 빨라짐 (1 → 1.5까지 50초)
    PACE_STUN: 0.25,   // 누가 쓰러질 때마다 이만큼 느려짐
    OIL_FEW: 0.1,      // 탐험대가 4명보다 적으면 한 명 모자랄 때마다 처음 기름이 이만큼 더 (3명 1.1배 · 2명 1.2배 · 1명 1.3배. 봇도 한 명)
    TRIP_BONUS: 0.5,   // 원정: 3층까지 마치면 수레 보석의 이만큼을 더 줌 (완주 보너스. 기획서 '1.5배')
  };
  const P = Object.assign({}, DEFAULTS);
  // 큰 화면에서 켜 둔 채 바꿔 볼 수 있는 값: [가장 작게, 가장 크게, 한 칸]
  const TUNE = {
    WALK: [3, 8, 0.1], JUMP_H: [1.1, 1.9, 0.05], JUMP_T: [0.2, 0.5, 0.01], FALL_G: [20, 70, 1],
    COYOTE: [0, 0.3, 0.01], BUFFER: [0, 0.3, 0.01], LEDGE: [0, 0.45, 0.05], AIR_ACC: [10, 80, 1], CLIMB: [2, 5, 0.1],
    ROPE_LEN: [3, 8, 0.5], HOLD: [1, 3, 1], HAUL: [0.2, 1, 0.05], SWING: [0, 30, 1], ROPE_TIME: [10, 120, 5],
    STUN_FALL: [2, 6, 0.5], DIE_T: [10, 120, 5], O2_MAX: [30, 300, 10],
    OIL_MAX: [30, 600, 10], OIL_JAR: [5, 60, 5], LAMP_MAX: [3, 10, 0.5], LAMP_MIN: [1, 4, 0.5],
    GEM_T: [0.2, 3, 0.1], GEM_BIG_T: [0.5, 5, 0.1], ROCK_EVERY: [3, 60, 1], ROCK_WARN: [0.3, 2, 0.1],
    PICK_T: [0.5, 4, 0.1], FLASH_CD: [3, 30, 1], FLASH_R: [4, 16, 0.5], SHIELD_WALK: [0.2, 1, 0.05], BAG_MAX: [20, 200, 5], DEEP_RATE: [5, 40, 1], FALL_EVERY: [1, 10, 0.2],
    QUAKE_EVERY: [1, 20, 0.5], QUAKE_MIN: [0.5, 10, 0.5], PACE_UP: [0, 0.05, 0.005], PACE_STUN: [0, 1, 0.05], OIL_FEW: [0, 0.5, 0.05],
  };
  // 위 숫자에서 따라 나오는 값
  const D = { G_UP: 0, JUMP_V: 0, HW: 0, HT: 0 };
  function derive() {
    D.G_UP = 2 * P.JUMP_H / (P.JUMP_T * P.JUMP_T); // 올라갈 때의 중력
    D.JUMP_V = D.G_UP * P.JUMP_T;                  // 뛰는 순간의 속도
    D.HW = P.BODY_W / 2; D.HT = P.BODY_H;
  }
  derive();
  function tune(key, value) {
    const r = TUNE[key]; if (!r || !isFinite(value)) return false;
    P[key] = Math.max(r[0], Math.min(r[1], Number(value))); derive(); return true;
  }
  function tuneReset() { for (const k of Object.keys(TUNE)) P[k] = DEFAULTS[k]; derive(); }
  // 숫자로 본 점프: 높이, 떠 있는 시간, 스틱을 끝까지 밀었을 때 가는 거리
  function jumpInfo() {
    const down = Math.sqrt(2 * P.JUMP_H / P.FALL_G);
    return { height: P.JUMP_H, time: P.JUMP_T + down, dist: (P.JUMP_T + down) * P.WALK };
  }

  const EPS = 1e-7;
  const T = { AIR: 0, ROCK: 1, LADDER: 2, PLANK: 3, DOOR: 4 }; // DOOR: 둘이 누르는 문 · 잠긴 문의 쇠창살 (닫혀 있으면 몸은 막고, 빛과 줄은 지나감)

  // ---------- 동굴 ----------
  // 글자 지도(testcave.js 맨 위 설명)를 읽어 칸 배열로 바꿈
  function parseCave(src) {
    const rows = src.rows, h = rows.length, w = rows[0].length;
    const tiles = new Uint8Array(w * h), spawns = [], flags = [], signs = [], airs = [], jars = [], gemAt = [], rockSpots = [], liftAt = [], boxes = [], plates = [], keys = [], lockAt = new Set(), crackCells = [];
    for (let y = 0; y < h; y++) {
      if (rows[y].length !== w) throw new Error('동굴 지도의 ' + y + '번째 줄 길이가 달라요');
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch === '#') tiles[y * w + x] = T.ROCK;
        else if (ch === 'H') tiles[y * w + x] = T.LADDER;
        else if (ch === '=') tiles[y * w + x] = T.PLANK;
        else if (ch === 'D') tiles[y * w + x] = T.DOOR;
        else if (ch === 'L') { tiles[y * w + x] = T.DOOR; lockAt.add(y * w + x); } // 잠긴 문: 열쇠 수정(K)을 주우면 열림
        else if (ch === 'X' || ch === 'Q') { tiles[y * w + x] = T.ROCK; crackCells.push({ x, y, hidden: ch === 'Q' }); } // 금 간 바위 (7단계 곡괭이). Q는 큰 등불 섬광으로 드러나야 보임
        else if (ch === '&') gemAt.push({ cx: x, cy: y, big: false, hidden: true }); // 숨은 보석: 큰 등불 섬광으로 드러나야 보이고 캘 수 있음
        else if (ch === 'K') keys.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'R') boxes.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'P') plates.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'S') spawns.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'F') flags.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'O') airs.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'J') jars.push({ x: x + 0.5, y: y + 1 });
        else if (ch === '*' || ch === '@') gemAt.push({ cx: x, cy: y, big: ch === '@' });
        else if (ch === '!') rockSpots.push({ cx: x, cy: y });
        else if (ch === 'E') liftAt.push({ cx: x, cy: y });
        else if (ch >= 'a' && ch <= 'z') signs.push({ x: x + 0.5, y: y + 0.5, text: (src.signs && src.signs[ch]) || '' });
      }
    }
    if (!spawns.length) spawns.push({ x: 1.5, y: 2 });
    const c = { name: src.name || '', w, h, tiles, spawns, flags, signs, airs, jars, jarBack: src.jarBack || 0,
      floor: src.floor || 0, gems: [], rockSpots: [], lift: null, boxes, plates, keys, doors: [], shut: new Uint8Array(w * h), rooms: [], zones: [] };
    if (HZ) HZ.parse(src, c); // (8단계 층별 위험: 물 ~ · 용암 $ · 무너지는 바닥 C · 용암 틈 Y · 박쥐 둥지 B. hazards.js)
    // 가스 구역 · 숨 가쁜 구역: 지도 옆에 적은 네모 (m, 몸 가운데 높이로 잼). 안에서는 산소가 GAS_RATE · THIN_RATE 배로 빨리 줆
    // (7단계) 짙은 독가스 deep: 산소 주머니로 가는 지름길 (DEEP_RATE). 낙석 골짜기 fall: 안에 사람이 있으면 돌이 자주 떨어짐 (산소와는 상관없음)
    for (const z of src.zones || []) c.zones.push({ kind: ['gas', 'deep', 'fall'].includes(z.kind) ? z.kind : 'thin', x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1, name: z.name || '' });
    c.falls = c.zones.filter((z) => z.kind === 'fall');
    // 밧줄 방: 지도 옆에 적은 네모 (x0 ~ x1, y0 ~ y1, m). 밧줄은 이 안에서만 묶고, 묶인 둘이 모두 방 밖으로 나가 땅을 디디면 풀림
    for (const r of src.rooms || []) c.rooms.push({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, kind: r.kind || '', name: r.name || '', bot: r.bot || null });
    for (const b of boxes) b.room = c.rooms.findIndex((r) => b.x >= r.x0 && b.x <= r.x1 && b.y - 0.5 >= r.y0 && b.y - 0.5 <= r.y1);
    // 둘이 누르는 문: 붙어 있는 'D' 칸들이 문 하나. 발판('P')은 가장 가까운 문에 딸림
    const seen = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (tiles[i] !== T.DOOR || seen[i]) continue;
      const cells = [], st = [i]; seen[i] = 1;
      while (st.length) {
        const k = st.pop(), x = k % w, y = (k - x) / w; cells.push(k);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, n = ny * w + nx;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[n] === T.DOOR && !seen[n]) { seen[n] = 1; st.push(n); }
        }
      }
      let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      for (const k of cells) { const x = k % w, y = (k - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      c.doors.push({ cells, x0, x1, y0, y1, plates: [], keys: [], lock: cells.some((k) => lockAt.has(k)) });
    }
    plates.forEach((pl, i) => {
      let best = -1, bd = Infinity;
      c.doors.forEach((d, k) => { const dd = Math.abs(pl.x - (d.x0 + d.x1) / 2) + Math.abs(pl.y - (d.y0 + d.y1) / 2); if (dd < bd) { bd = dd; best = k; } });
      pl.door = best; if (best >= 0) c.doors[best].plates.push(i);
    });
    keys.forEach((k, i) => { // 열쇠 수정은 가장 가까운 잠긴 문에 딸림
      let best = -1, bd = Infinity;
      c.doors.forEach((d, j) => { if (!d.lock) return; const dd = Math.abs(k.x - (d.x0 + d.x1) / 2) + Math.abs(k.y - (d.y0 + d.y1) / 2); if (dd < bd) { bd = dd; best = j; } });
      k.door = best; if (best >= 0) c.doors[best].keys.push(i);
    });
    // 지도 옆에 적은 이음 (6단계 무작위 동굴): { from: [x, y] 열쇠 수정 · 발판 칸, to: [x, y] 문 칸 }. 가장 가까운 문 대신 이 문에 딸림
    for (const ln of src.links || []) {
      const di = c.doors.findIndex((d) => d.cells.includes(ln.to[1] * w + ln.to[0])); if (di < 0) continue;
      const at = (q) => Math.floor(q.x) === ln.from[0] && Math.round(q.y) - 1 === ln.from[1];
      for (const list of [[keys, 'keys'], [plates, 'plates']]) list[0].forEach((q, i) => {
        if (!at(q) || q.door === di) return;
        if (q.door >= 0) { const old = c.doors[q.door][list[1]]; old.splice(old.indexOf(i), 1); }
        q.door = di; c.doors[di][list[1]].push(i);
      });
    }
    shutDoors(c);
    // 금 간 바위: 붙어 있는 X · Q 칸들이 한 덩어리 (하나라도 Q면 숨은 덩어리). 부서지면 그 칸들은 빈칸이 되는데,
    // 바로 밑이 사다리면 사다리가 위로 이어짐 (바닥에 난 뚜껑: 부수면 아래로 내려가는 사다리 지름길)
    c.cracks = []; c.crackAt = new Int16Array(w * h).fill(-1); c.crackAfter = new Uint8Array(w * h);
    const crackSet = new Map(); for (const q of crackCells) crackSet.set(q.y * w + q.x, q);
    for (const q0 of crackCells) {
      const i0 = q0.y * w + q0.x; if (c.crackAt[i0] >= 0) continue;
      const gi = c.cracks.length, cells = [], st = [i0]; let hidden = false; c.crackAt[i0] = gi;
      while (st.length) {
        const k = st.pop(), x = k % w, y = (k - x) / w; cells.push(k); if (crackSet.get(k).hidden) hidden = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, n = ny * w + nx;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && crackSet.has(n) && c.crackAt[n] < 0) { c.crackAt[n] = gi; st.push(n); }
        }
      }
      cells.sort((a, b) => b - a); // 아랫줄부터 (밑이 사다리가 될 칸이면 그 위도 사다리)
      let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      for (const k of cells) {
        const x = k % w, y = (k - x) / w, below = k + w;
        const t = y + 1 >= h ? T.ROCK : c.crackAt[below] === gi ? c.crackAfter[below] : tiles[below];
        c.crackAfter[k] = t === T.LADDER ? T.LADDER : T.AIR;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
      }
      c.cracks.push({ cells, hidden, x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    }
    // 보석: 옆 칸이 바위면 그 벽에, 아니면 바닥 · 천장에 박힌 자리 (캐는 거리도 이 자리로 잼)
    for (const g of gemAt) {
      const { cx: x, cy: y } = g; let side = 'b', gx = x + 0.5, gy = y + 0.5;
      if (solid(c, x - 1, y)) { side = 'l'; gx = x + 0.16; gy = y + 0.62; }
      else if (solid(c, x + 1, y)) { side = 'r'; gx = x + 0.84; gy = y + 0.62; }
      else if (solid(c, x, y + 1)) { side = 'd'; gy = y + 0.86; }
      else if (solid(c, x, y - 1)) { side = 'u'; gy = y + 0.14; }
      c.gems.push({ x: gx, y: gy, big: g.big, side, hidden: !!g.hidden });
    }
    // 낙석 자리: 천장 바로 아래 칸. 돌은 천장에서 떨어져 아래로 처음 딛는 곳에 닿음
    for (const s of rockSpots) c.rockSpots.push({ x: s.cx + 0.5, top: s.cy, land: landRow(c, s.cx, s.cy) });
    // 승강기: 'E' 칸들 (한 줄). 그 아래 바위 윗면이 승강기 바닥
    if (liftAt.length) {
      const y = liftAt[0].cy; let x0 = 1e9, x1 = -1;
      for (const e of liftAt) if (e.cy === y) { x0 = Math.min(x0, e.cx); x1 = Math.max(x1, e.cx + 1); }
      c.lift = { x0, x1, y: y + 1 };
    }
    return c;
  }
  // 동굴 밖은 전부 바위로 침
  function tileAt(c, x, y) { return x < 0 || y < 0 || x >= c.w || y >= c.h ? T.ROCK : c.tiles[y * c.w + x]; }
  // 몸이 못 지나가는 칸: 바위와 닫힌 문
  function solid(c, x, y) { const t = tileAt(c, x, y); return t === T.ROCK || (t === T.DOOR && c.shut[y * c.w + x] === 1); }
  // 문을 모두 닫음 (층을 처음부터) · 문 하나를 엶. 문이 열렸는지는 world.doors[i]에 둠 (큰 화면은 cave.shut으로 그림)
  function shutDoors(c) { for (const d of c.doors) for (const k of d.cells) c.shut[k] = 1; }
  function setDoor(c, i, open) { const d = c.doors[i]; if (d) for (const k of d.cells) c.shut[k] = open ? 0 : 1; }
  // 위에서 내려올 때만 딛는 것: 발판, 사다리 꼭대기
  function thin(c, x, y) { const t = tileAt(c, x, y); return t === T.PLANK || (t === T.LADDER && tileAt(c, x, y - 1) !== T.LADDER); }
  // (x, y) 칸의 윗면을 딛을 수 있는지. skip: 지금 통과하는 중인 발판 줄 (없으면 -1). 그 줄의 발판만 지나가고 아래 발판에는 다시 섬
  function stand(c, x, y, skip) { return solid(c, x, y) || (y !== skip && thin(c, x, y)); }
  // 몸이 (x, y)에 있을 때 바위와 겹치지 않는지
  // col 열에서 from 줄부터 아래로 처음 딛는 줄 (떨어지는 돌이 닿는 곳)
  function landRow(c, col, from) { let fy = from; while (fy < c.h && !stand(c, col, fy, -1)) fy++; return fy; }
  function fits(c, x, y) {
    const c0 = Math.floor(x - D.HW + EPS), c1 = Math.floor(x + D.HW - EPS), r0 = Math.floor(y - D.HT + EPS), r1 = Math.floor(y - EPS);
    for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) if (solid(c, q, r)) return false;
    return true;
  }

  // opts.rope: 모두를 들어온 순서대로 밧줄 한 줄로 늘 이음 (2단계의 밧줄 연습 동굴). 없으면 밧줄은 상자에서 집는 아이템 (5단계)
  // boxes: 밧줄 상자마다 나가 있는 밧줄 수 (집어 든 것 + 묶여 있는 것). doors: 둘이 누르는 문 (open: 열림, t: 발판을 모두 밟은 시간, n: 밟힌 발판 수)
  // cave.airs: 산소 구역 (x: 가운데, y: 바닥 높이). 없어지지 않아서 world에 따로 상태가 없음
  // wiped: 탐험대가 모두 쓰러짐 (서버가 잠깐 뒤 모두 처음 자리로 돌림)
  // oil: 탐험대가 함께 쓰는 등불 기름 (초). jars: 기름 항아리 (taken: 누가 가져감, back: 다시 생기기까지 남은 시간). oilLow · oilOut: 알렸는지
  // 층(4단계): phase 'play' 하는 중 → 'lift' 모두 승강기에 타서 내려가는 중 → 'done' 층을 마침. 모두 쓰러지면 'fail'
  //   (승강기가 없는 연습 동굴은 늘 'play'이고, 모두 쓰러지면 예전처럼 wiped만 켜짐)
  // gems: 보석 (taken: 캠, prog: 캐는 중 0~1). bag: 이번 층에서 캔 보석 값 (승강기에 타면 cart로 옮겨 실음)
  // loose: 기절해서 흘린 보석 (다시 주울 수 있음). rocks: 떨어지는 중인 낙석
  // opts.seed: 낙석 자리 · 간격을 고르는 난수의 씨앗 (같은 씨앗이면 같은 판이 나옴. 시험용)
  function createWorld(caveSrc, opts) {
    const cave = parseCave(caveSrc);
    const w = { cave, t: 0, players: [], ev: [], rope: !!(opts && opts.rope), ropes: [], wiped: false,
      jars: cave.jars.map((t) => ({ x: t.x, y: t.y, taken: false, back: 0 })), oil: 0, oilLow: false, oilOut: false,
      gems: cave.gems.map((g) => ({ x: g.x, y: g.y, big: g.big, hidden: g.hidden, seen: !g.hidden, taken: false, prog: 0, n: 0 })), loose: [], looseId: 1, rocks: [], rockId: 1, rockT: 0,
      phase: 'play', bag: 0, cart: 0, carried: 0, liftWait: 0, liftT: 0, liftIn: 0, liftNeed: 0, goT: -1, mined: { small: 0, big: 0 }, result: null,
      boxes: cave.boxes.map(() => ({ out: 0 })), doors: cave.doors.map(() => ({ open: false, t: 0, n: 0 })), keys: cave.keys.map(() => ({ taken: false })),
      cracks: cave.cracks.map((k) => ({ broken: false, seen: !k.hidden, prog: 0, n: 0 })), falls: cave.falls.map(() => ({ t: 0 })), toolVer: 0,
      pace: 1, quake: -1, quakeT: 0, oilBonus: 0,
      oilStart: Math.max(0.1, Math.min(1, Number(opts && opts.oil) || 1)), // (스테이지) 처음 기름: 가득(OIL_MAX)의 몇 배. 뒤 스테이지일수록 적게
      trip: (opts && opts.trip) || null, // (8단계 원정) { prev: 앞 층들에서 받은 점수, last: 원정의 마지막 층인지 } · 서버가 넣음
      rnd: rng((opts && opts.seed) || 12345) };
    resetRun(w);
    return w;
  }
  // 씨앗이 있는 난수 (0 ~ 1)
  function rng(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // 층을 처음부터: 기름 항아리 · 보석을 다시 놓고 기름을 가득 채움
  function resetFloor(w) {
    for (const j of w.jars) { j.taken = false; j.back = 0; }
    w.oil = Math.round(P.OIL_MAX * (w.oilStart || 1)); w.oilLow = false; w.oilOut = false;
    for (const g of w.gems) { g.taken = false; g.prog = 0; g.n = 0; g.seen = !g.hidden; }
    w.loose = []; w.rocks = []; w.rockT = P.ROCK_EVERY; w.goT = -1;
    w.pace = 1; w.quake = -1; w.quakeT = P.QUAKE_EVERY; w.oilBonus = 0; // (8단계) 완급 · 붕괴 · 인원별 기름
    w.phase = 'play'; w.bag = 0; w.carried = 0; w.liftWait = 0; w.liftT = 0; w.liftIn = 0; w.liftNeed = 0; w.result = null; w.wiped = false;
    w.mined = { small: 0, big: 0 };
    if (!w.rope) for (const r of w.ropes.slice()) untie(w, r, 'reset', true);
    for (const p of w.players) p.coil = -1;
    for (const b of w.boxes) b.out = 0;
    for (const d of w.doors) { d.open = false; d.t = 0; d.n = 0; }
    for (const k of w.keys) k.taken = false;
    shutDoors(w.cave);
    if (HZ) HZ.reset(w); // (8단계 층별 위험)
    // 도구 (7단계): 부순 금 간 바위는 다시 바위로, 드러난 숨은 것은 다시 숨음
    for (let i = 0; i < w.cracks.length; i++) { const s = w.cracks[i]; if (s.broken) setCrack(w.cave, i, false); s.broken = false; s.seen = !w.cave.cracks[i].hidden; s.prog = 0; s.n = 0; }
    if (w.cracks.length) relandRocks(w);
    for (const f of w.falls) f.t = P.FALL_EVERY;
    w.toolVer++;
    for (const p of w.players) resetTool(p);
  }
  // 한 판을 처음부터 (수레 · 사람마다 센 것까지 비움). 서버가 '다시 하기' · '모두 처음 자리로'에서 부름
  function resetRun(w) {
    resetFloor(w); w.cart = 0;
    for (const p of w.players) p.st = newStats();
  }
  // 결과 화면에서 쓰는 사람마다 센 것: 캔 보석 값, 일으켜 준 횟수, 떨어진 횟수(높이 떨어져 기절 + 떨어지다 줄에 걸림), 쓰러진 횟수
  // chokes: 산소가 떨어져 쓰러진 횟수. 도구 (7단계): digs 부순 금 간 바위, flashes 섬광, finds 섬광으로 찾아낸 것, blocks 방패로 막은 돌, gives 산소 주머니로 나눠 준 횟수
  function newStats() { return { mined: 0, revives: 0, falls: 0, stuns: 0, chokes: 0, digs: 0, flashes: 0, finds: 0, blocks: 0, gives: 0 }; }
  // 남은 기름이 oil초일 때 등불 반지름 (m): 가득이면 LAMP_MAX, 바닥나면 LAMP_MIN, 그 사이는 비례
  function lampR(oil) { return P.LAMP_MIN + (P.LAMP_MAX - P.LAMP_MIN) * Math.max(0, Math.min(1, oil / P.OIL_MAX)); }
  const alive = (p) => !p.dead;
  const down = (p) => p.dead || p.stun > 0;

  // ---------- 탐험가 ----------
  // at: 줄에서 몇 번째에 넣을지 (없으면 맨 끝). 밧줄이 있으면 줄 바로 앞사람 자리에서 시작
  function addPlayer(w, id, at) {
    const used = new Set(w.players.map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const p = {
      id, slot,
      x: 0, y: 0, vx: 0, vy: 0, face: 1,
      ground: false,   // 딛고 서 있음
      climb: false,    // 사다리에 매달려 있음
      lcx: 0,          // 잡고 있는 사다리가 있는 칸
      stun: 0,         // 기절해 있으면 사망까지 남은 시간 (0이면 멀쩡함)
      revive: 0,       // 동료가 일으켜 주는 중 (0 → REVIVE)
      rescuer: 0,      // 지금 일으켜 주는 동료 (그동안은 사망까지 남은 시간이 멈춤)
      dead: false,     // 사망: 줄에서 빠지고 움직이지 못함. 처음 자리로 돌아가야 다시 살아남
      o2: 0, go: false, low: false, // 남은 산소(초), 처음 움직였는지 (그때부터 산소가 줆), 산소가 얼마 안 남았다고 알렸는지
      air: -1,         // 지금 서 있는 산소 구역 번호 (-1: 밖). 들어설 때 한 번만 알리려고
      coyote: 0, buf: 0, regrab: 0, dropT: 0, dropRow: -1, downHold: 0,
      fallFrom: 0,     // 마지막으로 딛고 있던 높이 (낙하 높이를 재는 기준)
      ix: 0, iy: 0,    // 스틱 (-1 ~ 1, 위가 -)
      away: false,     // 폰이 끊김: 조작이 안 먹힘
      running: false, done: false, runT: 0, best: 0, noRun: false, // 시험 코스 시간 재기
      // 밧줄
      rp: null, rn: null, // 앞사람과 잇는 줄, 뒷사람과 잇는 줄
      hang: false,     // 줄에 매달려 있음 (공중에서 줄이 받쳐 줌)
      anchor: false,   // 버티는 사람 (땅에 섰거나 사다리를 잡음)
      load: 0,         // 버티고 있는 매달린 사람 수
      strain: 0, slip: false, calm: 0, // 버틸 수를 넘긴 시간, 미끄러지는 중, 다시 버틸 만해진 시간
      side: 0,         // 무게가 걸린 쪽 (-1 앞사람 줄, 1 뒷사람 줄, 2 양쪽)
      limp: false,     // 몸을 맡김: 버티지 않고 줄에 끌려감 (따라오는 봇이 막혔을 때)
      haulK: 1, pullX: 0, pullY: 0, // 끌며 걸을 때 속도 비율과 줄이 당기는 쪽
      px: 0, py: 0, rdx: 0, rdy: 0, // 이번 계산을 시작한 자리, 줄에 끌려 움직인 양
      // 4단계
      st: newStats(),  // 결과 화면에서 쓰는 사람마다 센 것
      inLift: false,   // 승강기 안에 서 있음
      mine: -1,        // 지금 캐고 있는 보석 번호 (없으면 -1). 큰 보석을 혼자 붙잡고 있으면 mineAlone
      mineAlone: false,
      // 5단계
      coil: -1,        // 들고 있는 밧줄이 나온 상자 번호 (없으면 -1)
      grip: false,     // 떨어지다 줄을 저절로 붙잡음 (그 뒤 스틱 아래로 내려가기 · 위로 오르기)
      zone: 0,         // 지금 서 있는 구역: 0 보통 · 1 숨 가쁜 구역 · 2 가스 구역 · 3 짙은 독가스
      // 7단계 도구
      tool: '',        // 든 도구: pick 곡괭이 · lamp 큰 등불 · shield 방패 · bag 산소 주머니 ('' 없음)
      toolHeld: false, // 도구 버튼을 누르고 있음 (방패)
      dig: -1,         // 쪼고 있는 금 간 바위 덩어리 번호 (-1: 안 쪼는 중)
      digT: 0,         // 다음 '쪼는 소리'까지
      flashT: 0, flashCd: 0, // 섬광이 터져 있는 남은 시간, 다시 쓸 수 있기까지 남은 시간
      shield: false,   // 방패를 들고 있음
      bag: P.BAG_MAX, bagCd: 0, // 산소 주머니에 든 산소(초), 다시 누를 수 있기까지
    };
    const n = w.players.length, i = at == null ? n : Math.max(0, Math.min(n, at));
    w.players.splice(i, 0, p);
    respawn(w, p);
    if (w.rope) { const q = w.players[i - 1] || w.players[i + 1]; if (q) moveTo(w, p, q.x, q.y); }
    relink(w);
    return p;
  }
  function removePlayer(w, id) {
    const i = w.players.findIndex((p) => p.id === id); if (i < 0) return;
    const p = w.players[i];
    if (!w.rope) { untieAll(w, p, 'gone'); dropCoil(w, p); }
    w.players.splice(i, 1); relink(w);
  }
  function getPlayer(w, id) { for (const p of w.players) if (p.id === id) return p; return null; }
  // 출발 자리로
  function respawn(w, p) {
    const s = w.cave.spawns[p.slot % w.cave.spawns.length], wasDead = p.dead;
    p.x = s.x; p.y = s.y; p.vx = p.vy = 0; p.face = 1;
    p.ground = true; p.climb = false; p.stun = 0; p.revive = 0; p.rescuer = 0;
    p.dead = false; p.o2 = P.O2_MAX; p.go = false; p.low = false; w.wiped = false;
    p.coyote = p.buf = p.regrab = p.dropT = p.downHold = 0; p.fallFrom = p.y;
    p.running = false; p.done = false; p.runT = 0; p.noRun = false;
    loose(p); resetTool(p);
    w.ev.push({ k: 'spawn', id: p.id });
    if (!w.rope) { untieAll(w, p, 'spawn'); dropCoil(w, p); }
    if (wasDead) relink(w);
    resetRopes(w, p);
  }
  function loose(p) { p.hang = false; p.slip = false; p.strain = 0; p.calm = 0; p.load = 0; p.side = 0; p.haulK = 1; p.grip = false; p.pullX = 0; p.pullY = 0; }
  // (x, y)로 옮김. 그 자리가 딛고 설 수 있는 곳이면 선 채로
  function moveTo(w, p, x, y) {
    if (!fits(w.cave, x, y)) return false;
    p.x = x; p.y = y; p.vx = p.vy = 0; p.climb = false; p.fallFrom = y;
    p.ground = support(w.cave, p);
    resetRopes(w, p);
    return true;
  }
  // 시험용: 원하는 자리에 옮겨 놓기 (몸이 바위에 끼는 자리면 안 옮김).
  // 옮긴 뒤에는 처음 자리로 돌아가기 전까지 코스 시간을 재지 않음
  function place(w, p, x, y) {
    if (!isFinite(x) || !isFinite(y) || !fits(w.cave, x, y)) return false;
    const wasDead = p.dead;
    p.x = x; p.y = y; p.vx = p.vy = 0;
    p.ground = false; p.climb = false; p.stun = 0; p.revive = 0; p.rescuer = 0; p.dead = false; w.wiped = false;
    p.coyote = p.buf = p.regrab = p.dropT = p.downHold = 0; p.fallFrom = p.y;
    p.running = false; p.done = false; p.runT = 0; p.noRun = true;
    loose(p);
    w.ev.push({ k: 'spawn', id: p.id });
    if (wasDead) relink(w);
    resetRopes(w, p);
    return true;
  }
  function setInput(p, ix, iy) {
    p.ix = isFinite(ix) ? Math.max(-1, Math.min(1, ix)) : 0;
    p.iy = isFinite(iy) ? Math.max(-1, Math.min(1, iy)) : 0;
  }
  // 점프 버튼을 누른 순간. 바로 못 뛰어도 BUFFER 동안 기억해 둠
  function pressJump(p) { if (!(p.stun > 0) && !p.away && !p.dead) p.buf = P.BUFFER; }

  const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
  // 스틱 좌우: DEAD까지는 0, FULL부터는 1
  function axis(v) {
    const a = Math.abs(v); if (a <= P.DEAD) return 0;
    const k = Math.min(1, (a - P.DEAD) / (P.FULL - P.DEAD)); return v > 0 ? k : -k;
  }

  // 발밑을 딛고 있는지 (바닥은 늘 칸의 윗변, 곧 y가 정수인 곳)
  function support(c, p) {
    const r = Math.round(p.y); if (Math.abs(p.y - r) > 1e-6) return false;
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS), skip = p.dropT > 0 ? p.dropRow : -1;
    for (let x = c0; x <= c1; x++) if (stand(c, x, r, skip)) return true;
    return false;
  }
  // 발밑이 발판 · 사다리 꼭대기뿐인지 (바위를 같이 딛고 있으면 내려갈 수 없음)
  function onlyThin(c, p) {
    const r = Math.round(p.y), c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS);
    let any = false;
    for (let x = c0; x <= c1; x++) { if (solid(c, x, r)) return false; if (thin(c, x, r)) any = true; }
    return any;
  }
  // 손이 닿는 사다리: 몸 가운데 높이에서 좌우 0.25m 안. 없으면 -1
  function ladderNear(c, p) {
    const r = Math.floor(p.y - D.HT / 2); let best = -1, bd = 9;
    for (const x of [Math.floor(p.x), Math.floor(p.x - 0.25), Math.floor(p.x + 0.25)]) {
      if (tileAt(c, x, r) !== T.LADDER) continue;
      const d = Math.abs(x + 0.5 - p.x); if (d < bd) { bd = d; best = x; }
    }
    return best;
  }
  // 딛고 선 사다리 꼭대기 (아래로 내려갈 때)
  function ladderUnder(c, p) {
    const r = Math.round(p.y); let best = -1, bd = 9;
    for (const x of [Math.floor(p.x), Math.floor(p.x - 0.2), Math.floor(p.x + 0.2)]) {
      if (tileAt(c, x, r) !== T.LADDER) continue;
      const d = Math.abs(x + 0.5 - p.x); if (d < bd) { bd = d; best = x; }
    }
    return best;
  }
  // 지금 잡고 있는 사다리의 맨 위 칸과 맨 아래 칸
  function ladderSpan(c, cx, y) {
    // 손(몸 가운데) → 발 → 발 바로 밑(꼭대기에 서서 막 잡았을 때) 순서로 찾음
    let r = Math.floor(y - D.HT / 2);
    if (tileAt(c, cx, r) !== T.LADDER) r = Math.floor(y - EPS);
    if (tileAt(c, cx, r) !== T.LADDER) r = Math.floor(y + EPS);
    if (tileAt(c, cx, r) !== T.LADDER) return null;
    let top = r, bot = r;
    while (tileAt(c, cx, top - 1) === T.LADDER) top--;
    while (tileAt(c, cx, bot + 1) === T.LADDER) bot++;
    return { top, bot };
  }

  function land(w, p) {
    const drop = p.y - p.fallFrom, v = p.vy;
    p.ground = true; p.vy = 0; p.coyote = 0; p.fallFrom = p.y;
    if (drop > P.STUN_FALL - 0.01 && !(p.stun > 0) && !p.dead && !(HZ && HZ.soft(w, p))) { // (2층 호수: 물에 떨어지면 안 다침)
      p.st.falls++;
      w.ev.push({ k: 'stun', id: p.id, drop: Math.round(drop * 10) / 10 });
      faint(w, p); p.vx *= 0.3;
    } else if (!p.dead) w.ev.push({ k: 'land', id: p.id, v: Math.round(v * 10) / 10 });
  }
  // 쓰러짐 (높이 떨어짐 · 산소 떨어짐 · 낙석): DIE_T 안에 동료가 일으켜 주지 않으면 사망. 탐험대가 캔 보석을 몇 개 흘림
  function faint(w, p) { p.stun = P.DIE_T; p.revive = 0; p.rescuer = 0; p.buf = 0; p.st.stuns++; dropGems(w, p); w.pace = Math.max(P.PACE_MIN, (w.pace || 1) - P.PACE_STUN); } // (8단계 완급: 쓰러지면 위험이 느려짐)
  // 흘린 보석: 쓰러진 자리 양옆 바닥에 흩어짐. 멀쩡한 사람이 닿으면 다시 주움
  function dropGems(w, p) {
    const n = Math.min(P.GEM_DROP, Math.floor(w.bag)); if (n <= 0 || w.phase !== 'play') return;
    const c = w.cave, out = [];
    w.bag -= n;
    for (let k = 0; k < n; k++) {
      let x = p.x + (k - (n - 1) / 2) * 0.6;
      const r0 = Math.floor(p.y - 0.5);
      if (solid(c, Math.floor(x), r0)) x = p.x; // 벽 속이면 몸 자리에
      const col = Math.floor(x); let y = r0;
      while (y < c.h && y < r0 + 16 && !stand(c, col, y, -1)) y++;
      const l = { id: w.looseId++, x, y, age: 0 };
      w.loose.push(l); out.push([l.id, Math.round(x * 100) / 100, y]);
    }
    w.ev.push({ k: 'gemDrop', id: p.id, x: Math.round(p.x * 100) / 100, y: Math.round((p.y - 0.5) * 100) / 100, g: out });
  }
  // 일으켜 줌. 산소가 떨어져 쓰러진 사람이면 일으킨 사람(q)이 자기 산소를 나눠 줌
  function wake(w, p, q) {
    p.stun = 0; p.revive = 0; p.rescuer = 0;
    let give = 0;
    if (p.o2 <= 0 && q) { give = q.o2 * P.O2_SHARE; q.o2 -= give; p.o2 = give; p.low = false; }
    if (q) q.st.revives++;
    w.ev.push({ k: 'wake', id: p.id, by: q ? q.id : 0, o2: Math.round(give) });
  }
  // 사망: 줄에서 빠지고(앞뒤 사람을 바로 이음) 그 자리에 쓰러져 있음
  function die(w, p) {
    p.dead = true; p.stun = 0; p.revive = 0; p.rescuer = 0; p.climb = false; p.buf = 0; p.limp = false;
    loose(p); p.anchor = false;
    w.ev.push({ k: 'die', id: p.id });
    if (!w.rope) dropCoil(w, p);
    relink(w);
  }

  // 옆으로 움직이기. 벽에 막히면 멈추고, 턱 윗면에 조금 못 미친 채 밀고 있으면 올려 줌
  function moveX(w, p, dx, push) {
    if (!dx) return;
    const c = w.cave, dir = dx > 0 ? 1 : -1, nx = p.x + dx;
    const col = Math.floor(dir > 0 ? nx + D.HW - EPS : nx - D.HW + EPS);
    const was = Math.floor(dir > 0 ? p.x + D.HW - EPS : p.x - D.HW + EPS);
    if (col === was) { p.x = nx; return; } // 새 칸에 들어가지 않음
    const r0 = Math.floor(p.y - D.HT + EPS), r1 = Math.floor(p.y - EPS);
    let top = -1; // 몸 높이에서 벽이 시작하는 줄 (그 위로는 비어 있음)
    for (let r = r0; r <= r1; r++) if (solid(c, col, r)) { top = r; break; }
    if (top < 0) { p.x = nx; return; }
    const wallX = dir > 0 ? col - D.HW : col + 1 + D.HW; // 벽에 딱 붙은 자리
    // 턱 윗면이 발에서 조금 위면 올라섬 (걷다가 · 뛰다가는 LEDGE, 줄에 매달려서는 손이 닿는 HANG_REACH)
    if (!p.ground && push * dir > 0 && (p.vy >= -1 || p.hang) && p.y - top <= (p.hang ? P.HANG_REACH : P.LEDGE) + EPS) {
      const up = wallX + dir * 0.1; // 턱 위로 한 뼘 올라선 자리
      if (!solid(c, col, top - 1) && fits(c, wallX, top) && fits(c, up, top)) {
        p.x = up; p.y = top; land(w, p);
        w.ev.push({ k: 'ledge', id: p.id });
        return;
      }
    }
    p.x = wallX; p.vx = 0;
  }
  // 위아래로 움직이기 (한 번에 한 칸보다 적게 움직임)
  function moveY(w, p, dy, quiet) {
    const c = w.cave;
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS);
    if (dy > 0) {
      const ny = p.y + dy, rOld = Math.floor(p.y - EPS), rNew = Math.floor(ny - EPS), skip = p.dropT > 0 ? p.dropRow : -1;
      for (let r = rOld + 1; r <= rNew; r++) for (let x = c0; x <= c1; x++) if (stand(c, x, r, skip)) { p.y = r; land(w, p); return; }
      p.y = ny;
    } else if (dy < 0) {
      const ny = p.y + dy, hOld = Math.floor(p.y - D.HT + EPS), hNew = Math.floor(ny - D.HT + EPS);
      if (hNew < hOld) { // 머리가 윗칸으로 들어감
        let L = -1, R = -1;
        for (let x = c0; x <= c1; x++) if (solid(c, x, hNew)) { if (L < 0) L = x; R = x; }
        if (L >= 0) {
          // 모서리에 조금 걸렸으면 옆으로 비켜 주고 계속 올라감
          const toR = R + 1 - (p.x - D.HW), toL = p.x + D.HW - L;
          const tries = toR <= toL ? [toR, -toL] : [-toL, toR];
          for (const s of tries) {
            if (Math.abs(s) > P.NUDGE) continue;
            const x2 = p.x + s + (s > 0 ? EPS : -EPS) * 10;
            if (fits(c, x2, ny)) { p.x = x2; p.y = ny; return; }
          }
          p.y = hOld + D.HT; p.vy = 0;
          if (!quiet) w.ev.push({ k: 'bump', id: p.id });
          return;
        }
      }
      p.y = ny;
    }
  }

  function grab(w, p, cx) {
    p.climb = true; p.lcx = cx; p.ground = false; p.vx = 0; p.vy = 0; p.coyote = 0; p.fallFrom = p.y;
    w.ev.push({ k: 'grab', id: p.id });
  }

  // 걷기 · 점프 · 떨어지기 (기절해 있을 때도 여기서 떨어지고 미끄러짐)
  function stepFree(w, p, h, ix, iy) {
    const c = w.cave, out = p.stun > 0 || p.dead, mx = out ? 0 : axis(ix);
    if (p.ground && !support(c, p)) { p.ground = false; p.coyote = out ? 0 : P.COYOTE; }
    if (p.ground) p.fallFrom = p.y; else if (p.coyote > 0) p.coyote -= h;

    if (!out) {
      // 사다리 잡기 · 발판에서 내려가기
      if (p.regrab <= 0) {
        if (iy < -P.UPDOWN) { const lx = ladderNear(c, p); if (lx >= 0) { grab(w, p, lx); return stepClimb(w, p, h, ix, iy); } }
        else if (iy > P.UPDOWN) {
          if (p.ground) { const lx = ladderUnder(c, p); if (lx >= 0) { grab(w, p, lx); return stepClimb(w, p, h, ix, iy); } }
          else { const lx = ladderNear(c, p); if (lx >= 0) { grab(w, p, lx); return stepClimb(w, p, h, ix, iy); } }
        }
      }
      if (p.ground && iy > 0.7 && Math.abs(ix) < 0.5 && onlyThin(c, p)) {
        p.downHold += h;
        if (p.downHold >= P.DROP_HOLD) { p.dropT = P.DROP_T; p.dropRow = Math.round(p.y); p.ground = false; p.coyote = 0; p.downHold = 0; w.ev.push({ k: 'drop', id: p.id }); }
      } else p.downHold = 0;
    }

    // 좌우. 매달려 있으면 약하게 흔들기만, 미끄러지는 중이면 끌려감, 무거운 사람을 끌고 있으면 느리게
    const hang = p.hang && !p.ground, slip = p.slip && p.ground;
    const mx2 = slip ? 0 : mx;
    const target = mx2 * P.WALK * (p.shield && p.ground ? P.SHIELD_WALK : 1) * (mx2 * p.pullX < 0 ? p.haulK : 1); // (방패를 들면 땅에서 느리게. 공중에서는 그대로라 뛰어 건너는 거리는 조금만 줆)
    let a;
    if (p.ground) a = mx2 === 0 ? P.DEC : (target * p.vx < 0 ? P.TURN : P.ACC);
    else if (hang) a = mx2 === 0 || (p.vx * mx2 > 0 && Math.abs(p.vx) >= Math.abs(target)) ? 0 : P.SWING; // 흔드는 쪽으로 이미 빠르면 더 밀지도 막지도 않음 (번갈아 밀면 점점 크게 흔들림)
    else a = mx2 === 0 ? P.AIR_DEC : P.AIR_ACC;
    p.vx = approach(p.vx, target, a * h);
    if (mx) p.face = mx > 0 ? 1 : -1;

    // 점프: 딛고 있거나, 발판을 벗어난 지 얼마 안 됐으면. 줄에 매달려 있으면 사다리에서처럼 조금 약하게
    if (p.buf > 0 && (p.ground || p.coyote > 0)) {
      p.vy = -D.JUMP_V; p.ground = false; p.coyote = 0; p.buf = 0; p.slip = false;
      w.ev.push({ k: 'jump', id: p.id });
    } else if (p.buf > 0 && hang) {
      p.vy = -D.JUMP_V * P.LADDER_JUMP; p.buf = 0;
      w.ev.push({ k: 'jump', id: p.id });
    }

    let dy = 0;
    if (!p.ground) {
      const g = p.vy < 0 ? D.G_UP : P.FALL_G;
      dy = p.vy * h + 0.5 * g * h * h;
      p.vy = Math.min(P.VY_MAX, p.vy + g * h);
    } else p.vy = 0;

    moveX(w, p, p.vx * h, mx);
    if (!p.ground) moveY(w, p, dy);
  }

  // 사다리
  function stepClimb(w, p, h, ix, iy) {
    const c = w.cave, cx = p.lcx, mx = axis(ix);
    const span = ladderSpan(c, cx, p.y);
    if (!span) { p.climb = false; return; } // (사다리가 없어짐)
    p.fallFrom = p.y;
    // 점프 버튼: 스틱 쪽으로 뛰어내림. 스틱을 아래로만 하고 있으면 그냥 놓음
    if (p.buf > 0) {
      p.buf = 0; p.climb = false; p.regrab = P.REGRAB;
      if (iy > P.UPDOWN && !mx) p.vy = 0;
      else { p.vy = -D.JUMP_V * P.LADDER_JUMP; p.vx = mx * P.WALK; w.ev.push({ k: 'jump', id: p.id }); }
      if (mx) p.face = mx > 0 ? 1 : -1;
      return;
    }
    // 옆으로 세게 밀면: 바로 옆에 디딜 바닥이 있을 때만 내려섬 (없으면 매달린 채로. 떨어지려면 점프)
    if (Math.abs(ix) > 0.6 && Math.abs(ix) > Math.abs(iy)) {
      const dir = ix > 0 ? 1 : -1, nx = cx + dir;
      const below = Math.ceil(p.y - 1e-6), above = below - 1; // 발보다 아래 · 위에 있는 바닥 높이
      let to = -1;
      if (below - p.y <= 0.4 && stand(c, nx, below, -1) && !solid(c, nx, below - 1)) to = below;
      else if (p.y - above <= P.LEDGE && stand(c, nx, above, -1) && !solid(c, nx, above - 1) && fits(c, p.x, above)) to = above;
      if (to >= 0) {
        if (to < p.y) p.y = to;
        p.climb = false; p.regrab = P.REGRAB; p.vx = dir * P.WALK * 0.7; p.vy = 0; p.face = dir;
        return;
      }
    }
    // 사다리 가운데로 붙으면서 오르내림
    p.x = approach(p.x, cx + 0.5, P.LADDER_SNAP * h);
    const a = Math.abs(iy), my = a <= 0.25 ? 0 : Math.min(1, (a - 0.25) / 0.45) * (iy > 0 ? 1 : -1);
    p.vx = 0; p.vy = my * P.CLIMB * (my * p.pullY < 0 ? p.haulK : 1); // 매달린 사람을 끌어올리면 느리게
    if (!my) return;
    if (Math.abs(p.x - (cx + 0.5)) > 0.2 + EPS) { p.vy = 0; return; } // 몸이 사다리 칸 안에 들어온 뒤에 오르내림 (옆 칸 바위에 끼지 않게)
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS);
    let ny = p.y + p.vy * h;
    if (my < 0) {
      if (ny <= span.top) { // 꼭대기: 사다리 위에 올라섬
        if (fits(c, p.x, span.top)) {
          p.y = span.top; p.climb = false; p.ground = true; p.vy = 0; p.fallFrom = p.y;
          w.ev.push({ k: 'top', id: p.id });
          return;
        }
      }
      const hr = Math.floor(ny - D.HT + EPS); // 머리가 천장에 닿으면 멈춤
      for (let x = c0; x <= c1; x++) if (solid(c, x, hr)) { ny = hr + 1 + D.HT; p.vy = 0; break; }
      p.y = Math.min(p.y, ny);
    } else {
      const rOld = Math.floor(p.y - EPS), rNew = Math.floor(ny - EPS);
      for (let r = rOld + 1; r <= rNew; r++) for (let x = c0; x <= c1; x++) if (solid(c, x, r)) { // 바닥에 닿음
        p.y = r; p.climb = false; p.ground = true; p.vy = 0; p.fallFrom = p.y;
        return;
      }
      const end = span.bot + 1 + D.HT / 2 - 0.02; // 맨 아래 가로대에 손이 걸리는 데까지
      if (ny > end) { ny = Math.max(p.y, end); p.vy = 0; }
      p.y = ny;
    }
  }

  function stepPlayer(w, p, h) {
    if (p.buf > 0) p.buf -= h;
    if (p.regrab > 0) p.regrab -= h;
    if (p.dropT > 0) p.dropT -= h;
    const ix = p.away ? 0 : p.ix, iy = p.away ? 0 : p.iy;
    if (p.dead) { p.climb = false; stepFree(w, p, h, 0, 0); return; }
    if (!p.go && (axis(ix) || Math.abs(iy) > P.UPDOWN || p.buf > 0)) p.go = true; // 처음 움직인 순간부터 산소가 줆
    if (p.stun > 0) {
      p.climb = false;
      if (!p.rescuer) { p.stun -= h; if (p.stun <= 0) { die(w, p); stepFree(w, p, h, 0, 0); return; } }
    } else if (!p.running && !p.done && !p.noRun && (axis(ix) || Math.abs(iy) > P.UPDOWN || p.buf > 0)) p.running = true; // 처음 움직인 순간부터 시간을 잼
    if (p.running && !p.done) p.runT += h;
    if (p.climb) stepClimb(w, p, h, ix, iy);
    else stepFree(w, p, h, ix, iy);
  }


  // ---------- 밧줄 ----------
  // 줄 하나 = 앞사람(a)과 뒷사람(b)의 허리를 잇는 rope.js의 꺾은선(g) + 길이 한도.
  //   len: 줄 길이 한도. 매달린 사람이 줄을 타고 오르면 줄어들고(climber), 땅에 서면 다시 ROPE_LEN
  //   lim: 순간이동 뒤처럼 처음부터 한도보다 길게 놓인 줄의 임시 한도 (가까워질수록 줄어 ROPE_LEN으로 돌아옴)
  // 버티는 사람(땅에 섰거나 사다리를 잡음)은 줄에 끌려가지 않고, 매달린 사람 · 누운 사람 · 끊긴 사람은 끌려와요.
  // 둘 다 버티고 서 있는데 줄이 넘치면 이번에 걸어서 당긴 사람이 되돌아가요 (더 못 감).
  const waist = (p) => p.y - D.HT / 2;
  function limitOf(r) { return Math.max(Math.min(r.len, P.ROPE_LEN), r.lim); }
  function relink(w) {
    if (!w.rope) { // 밧줄 아이템: 묶인 줄은 그대로. 빠졌거나 사망한 사람의 줄만 풂
      for (const r of w.ropes.slice()) if (r.a.dead || r.b.dead || !w.players.includes(r.a) || !w.players.includes(r.b)) untie(w, r, 'die');
      return;
    }
    const old = w.ropes || []; w.ropes = [];
    for (const p of w.players) { p.rp = null; p.rn = null; }
    if (!w.rope) return;
    const live = w.players.filter(alive);
    for (let i = 0; i + 1 < live.length; i++) {
      const a = live[i], b = live[i + 1];
      let r = old.find((q) => q.a === a && q.b === b);
      if (!r) {
        r = { a, b, g: Rope.create(a.x, waist(a), b.x, waist(b)), len: P.ROPE_LEN, lim: 0, climber: 0, taut: false, heavy: false, up: false, t: Infinity, warn: false, box: -1 };
        Rope.route(w.cave, r.g);
        const now = Rope.length(r.g); r.lim = now > P.ROPE_LEN ? now : 0;
      }
      a.rn = r; b.rp = r;
      w.ropes.push(r);
    }
  }
  // 이 사람에게 이어진 줄을 지금 자리에서 다시 걸침 (순간이동 뒤)
  function resetRopes(w, p) {
    for (const r of [p.rp, p.rn]) {
      if (!r) continue;
      Rope.reset(w.cave, r.g, r.a.x, waist(r.a), r.b.x, waist(r.b));
      const now = Rope.length(r.g); r.lim = now > P.ROPE_LEN ? now : 0;
      r.len = P.ROPE_LEN; r.climber = 0;
    }
  }
  // 줄 끝을 사람의 지금 허리로 옮김. 계산이 어긋나 줄이 바위를 지나게 되면 가장 짧은 길로 다시 걸침
  function syncEnd(c, r, end, p) {
    Rope.moveEnd(c, r.g, end, p.x, waist(p));
    const q = Rope.near(r.g, end), x = end ? r.g.bx : r.g.ax, y = end ? r.g.by : r.g.ay;
    if (!Rope.clear(c, x, y, q.x, q.y)) Rope.route(c, r.g);
  }
  function syncPlayer(c, p) { if (p.rp) syncEnd(c, p.rp, 1, p); if (p.rn) syncEnd(c, p.rn, 0, p); }
  // 줄 끝에서 줄을 따라 처음 만나는 점 쪽의 단위 벡터
  function dirTo(g, end) {
    const q = Rope.near(g, end), x = end ? g.bx : g.ax, y = end ? g.by : g.ay;
    const dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy);
    return d > 1e-9 ? { x: dx / d, y: dy / d } : { x: 0, y: 0 };
  }
  // 몸을 받쳐 주는 줄: 이어진 줄 가운데 위로 가장 가파르게 올라가는 것
  function supportRope(p) {
    let best = null;
    for (const [r, end] of [[p.rp, 1], [p.rn, 0]]) {
      if (!r) continue;
      const u = dirTo(r.g, end);
      if (!best || u.y < best.u.y) best = { r, end, u };
    }
    return best;
  }
  // 버티는 사람: 땅에 섰거나 사다리를 잡음. 못 버티고 끌려가는 중이어도 줄을 놓지는 않음 (정해진 빠르기로만 끌려감)
  // limp: 봇이 못 따라가겠을 때 몸을 맡김 (끌려감)
  const isAnchor = (p) => p.climb || (!p.limp && p.ground && !(p.stun > 0) && !p.away);

  // 줄이 넘친 만큼(amt) 이 사람을 줄 쪽(u)으로 끌어당김. 바위에는 막힘
  function pull(w, p, u, amt) {
    const c = w.cave, x0 = p.x, y0 = p.y;
    if (p.anchor) { // 버티는 사람이 걸어서(사다리로) 당긴 경우: 이번에 움직인 만큼 안에서 되돌아감
      const mx = p.x - p.px, my = p.y - p.py, m = Math.hypot(mx, my);
      if (m < 1e-9) return 0;
      const k = -(mx * u.x + my * u.y) / m; // 되돌아가는 1m마다 줄어드는 길이
      if (k <= 1e-6) return 0;
      const back = Math.min(m, amt / k);
      const nx = p.x - mx / m * back, ny = p.y - my / m * back;
      if (fits(c, nx, ny)) { p.x = nx; p.y = ny; } else { p.x = p.px; p.y = p.py; }
    } else if (p.ground && !(u.y < -0.75)) { // 누운 사람 · 미끄러지는 사람: 바닥을 따라 옆으로 끌림
      if (Math.abs(u.x) >= 0.3) moveX(w, p, Math.sign(u.x) * Math.min(amt / Math.abs(u.x), amt * 3), 0); // 줄이 거의 바닥 쪽으로 가면 바닥이 막아 줌
      if (Math.abs(p.x - x0) < amt * 0.25 && u.y < -0.3) { p.ground = false; moveY(w, p, u.y * amt, true); } // 벽에 막혔고 줄이 위로 가면 들림
    } else { // 공중: 줄 쪽으로 곧장
      p.ground = false;
      moveX(w, p, u.x * amt, 0);
      if (!p.ground) moveY(w, p, u.y * amt, true);
    }
    p.rdx += p.x - x0; p.rdy += p.y - y0;
    syncPlayer(c, p);
    return Math.hypot(p.x - x0, p.y - y0);
  }
  // 줄 하나를 한도 안으로 되돌림
  function fix(w, r) {
    const g = r.g, ex = Rope.length(g) - limitOf(r);
    if (ex <= 1e-6) return ex;
    const A = r.a, B = r.b, ua = dirTo(g, 0), ub = dirTo(g, 1);
    let wa = A.anchor ? 0 : 1, wb = B.anchor ? 0 : 1;
    if (!wa && !wb) { // 버티는 사람끼리 (또는 끌려올 사람이 막혀서 못 옴): 이번에 걸어서 당긴 사람이 되돌아감
      wa = A.anchor ? Math.max(0, -((A.x - A.px) * ua.x + (A.y - A.py) * ua.y)) : 0;
      wb = B.anchor ? Math.max(0, -((B.x - B.px) * ub.x + (B.y - B.py) * ub.y)) : 0;
      if (wa + wb < 1e-9) return ex;
    }
    const sum = wa + wb;
    if (wa) pull(w, A, ua, ex * wa / sum);
    if (wb) pull(w, B, ub, ex * wb / sum);
    return Rope.length(g) - limitOf(r);
  }
  // 매달린 채 줄을 타고 꼭대기 모서리까지 오면 턱 위로 올라섬
  function topOut(w, p, s) {
    const c = w.cave, o = s.r.g.pts.length ? Rope.near(s.r.g, s.end) : null;
    if (!o || !(o.vy > o.y)) return false; // 바위 윗면의 모서리에 걸린 줄만
    const sx = o.vx > o.x ? 1 : -1, rx = sx > 0 ? o.vx : o.vx - 1, top = o.vy;
    if (!(p.y > top && p.y - top <= P.HANG_LEDGE + 0.05) || Math.abs(p.x - o.vx) > D.HW + 0.4) return false;
    const nx = o.vx + sx * 0.4;
    if (!solid(c, rx, top) || !fits(c, nx, top)) return false;
    p.x = nx; p.y = top; p.vx = 0; p.vy = 0; p.fallFrom = top; p.hang = false;
    land(w, p);
    w.ev.push({ k: 'ledge', id: p.id });
    syncPlayer(c, p);
    // 올라서며 한 번에 옮겨진 만큼 뒤쪽 줄이 갑자기 당겨지지 않게, 늘어난 길이를 임시 한도로 둠 (가까워지면 원래대로)
    for (const r of [p.rp, p.rn]) if (r && r !== s.r) { const L = Rope.length(r.g); if (L > limitOf(r)) r.lim = L; }
    return true;
  }

  // ---------- 밧줄 아이템 (5단계) ----------
  // 평소에는 줄이 없어 흩어져 다님. 밧줄 방 입구의 상자(지도 글자 R) 가까이 서면 밧줄을 하나 집고, 밧줄 방 안에서 도구 버튼(useRope)을 누르면
  // 줄로 잰 거리가 TIE_R 안인 가장 가까운 동료와 묶임 (쓰러진 동료도 묶어서 끌어낼 수 있음). 줄 하나는 두 사람이고,
  // 이미 묶인 사람이 새 밧줄로 또 묶으면 세 사람이 한 줄이 됨. 묶인 뒤 계산(걸림 · 매달림 · 버티기 · 끌기 · 흔들기)은 2단계 그대로.
  // 풀리는 때: ROPE_TIME이 다 됨 · 묶인 둘이 모두 밧줄 방 밖에서 땅을 디딤 · 누구든 길게 눌러 풂 · 사망 · 처음 자리로. 풀린 밧줄은 상자로 돌아감
  // 짙은 독가스(3) · 가스 구역(2) · 숨 가쁜 구역(1) · 보통(0). 겹치면 더 짙은 쪽. (낙석 골짜기는 산소와 상관없어서 fallAt으로 따로 봄)
  const ZONE = { thin: 1, gas: 2, deep: 3 };
  function zoneAt(c, x, y) { let z = 0; for (const r of c.zones) { const k = ZONE[r.kind] || 0; if (k > z && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) z = k; } return z; }
  // 그 구역에서 산소가 몇 배로 빨리 주는지
  const zoneRate = (z) => (z === 3 ? P.DEEP_RATE : z === 2 ? P.GAS_RATE : z === 1 ? P.THIN_RATE : 1);
  // 낙석 골짜기 번호 (cave.falls에서, 없으면 -1)
  function fallAt(c, x, y) { for (let i = 0; i < c.falls.length; i++) { const r = c.falls[i]; if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return i; } return -1; }
  // 열쇠 수정: 멀쩡한 사람(매달려 있어도)이 닿으면 탐험대가 주움 → 딸린 잠긴 문이 열림 (stepDoors)
  function stepKeys(w) {
    const c = w.cave;
    for (let i = 0; i < c.keys.length; i++) {
      if (w.keys[i].taken) continue;
      const k = c.keys[i], p = w.players.find((q) => !down(q) && !q.away && Math.abs(q.x - k.x) <= P.KEY_R && k.y - 0.5 >= q.y - P.BODY_H - 0.3 && k.y - 0.5 <= q.y + 0.3);
      if (!p) continue;
      w.keys[i].taken = true;
      w.ev.push({ k: 'key', i, id: p.id, door: k.door, x: k.x, y: k.y - 0.5 });
    }
  }
  function roomAt(c, x, y) { for (let i = 0; i < c.rooms.length; i++) { const r = c.rooms[i]; if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return i; } return -1; }
  const roomOf = (c, p) => roomAt(c, p.x, waist(p));
  const tied = (p) => !!(p.rp || p.rn);
  function headOf(p) { let q = p; while (q.rp) q = q.rp.a; return q; }
  // 줄로 이어진 사람들을 한 줄씩: [{ ps: [맨 앞, ..., 맨 뒤], rs: [ps[0]-ps[1] 줄, ps[1]-ps[2] 줄, ...] }]
  function chains(w) {
    const out = [];
    for (const p of w.players) {
      if (p.rp || !p.rn) continue;
      const ps = [p], rs = []; let q = p;
      while (q.rn) { rs.push(q.rn); q = q.rn.b; ps.push(q); }
      out.push({ ps, rs });
    }
    return out;
  }
  // 줄 한 줄의 앞뒤를 통째로 뒤집음 (새로 묶을 때 빈 쪽끼리 잇도록). 걸린 모서리는 순서와 꺾인 방향만 바뀜
  function flip(head) {
    const ps = [head], rs = []; let q = head;
    while (q.rn) { rs.push(q.rn); q = q.rn.b; ps.push(q); }
    for (const r of rs) {
      const t = r.a; r.a = r.b; r.b = t;
      const g = r.g, ax = g.ax, ay = g.ay; g.ax = g.bx; g.ay = g.by; g.bx = ax; g.by = ay;
      g.pts.reverse(); for (const o of g.pts) o.s = -o.s;
    }
    for (const x of ps) { const t = x.rp; x.rp = x.rn; x.rn = t; }
  }
  // 지금 묶을 수 있는 동료: { q, len }. 없으면 null
  //   나: 밧줄을 들고, 멀쩡하고, 밧줄 방 안이고, 줄이 둘 다 차 있지 않음 (줄 한가운데 사람은 더 못 묶음)
  //   동료: 살아 있고, 줄이 둘 다 차 있지 않고, 이미 나와 같은 줄이 아니고, 줄로 잰 거리가 TIE_R 안
  function tieTarget(w, p) {
    if (w.rope || p.coil < 0 || down(p) || p.away || (p.rp && p.rn) || roomOf(w.cave, p) < 0) return null;
    const head = headOf(p); let best = null;
    for (const q of w.players) {
      if (q === p || q.dead || (q.rp && q.rn) || headOf(q) === head) continue;
      if (Math.hypot(q.x - p.x, q.y - p.y) > P.TIE_R + 0.01) continue;
      const g = Rope.create(p.x, waist(p), q.x, waist(q)); Rope.route(w.cave, g);
      const L = Rope.length(g); if (L > P.TIE_R + 0.01 || (best && L >= best.len)) continue;
      best = { q, len: L };
    }
    return best;
  }
  // 도구 버튼: 들고 있는 밧줄로 가장 가까운 동료와 묶음. 묶었으면 true
  function useRope(w, p) {
    const t = tieTarget(w, p); if (!t) return false;
    const q = t.q;
    // 줄은 앞사람(a)의 rn → 뒷사람(b)의 rp. 빈 쪽끼리 안 맞으면 동료 쪽 줄을 통째로 뒤집음
    if (!((!p.rn && !q.rp) || (!p.rp && !q.rn))) flip(headOf(q));
    const a = !p.rn && !q.rp ? p : q, b = a === p ? q : p;
    const g = Rope.create(a.x, waist(a), b.x, waist(b)); Rope.route(w.cave, g);
    const L = Rope.length(g);
    const r = { a, b, g, len: P.ROPE_LEN, lim: L > P.ROPE_LEN ? L : 0, climber: 0, taut: false, heavy: false, up: false, t: P.ROPE_TIME, warn: false, box: p.coil };
    a.rn = r; b.rp = r; w.ropes.push(r); p.coil = -1;
    w.ev.push({ k: 'tie', id: p.id, to: q.id, t: P.ROPE_TIME });
    return true;
  }
  // 줄 하나를 풂. why: time (시간 끝) · exit (둘 다 방 밖) · self (길게 눌러 풂) · die · spawn · gone · reset. 매달려 있던 사람은 그냥 떨어짐
  function untie(w, r, why, quiet) {
    const i = w.ropes.indexOf(r); if (i < 0) return;
    w.ropes.splice(i, 1);
    if (r.a.rn === r) r.a.rn = null;
    if (r.b.rp === r) r.b.rp = null;
    for (const p of [r.a, r.b]) if (!tied(p)) { loose(p); p.anchor = false; p.limp = false; }
    if (r.box >= 0 && w.boxes[r.box]) w.boxes[r.box].out = Math.max(0, w.boxes[r.box].out - 1);
    if (!quiet) w.ev.push({ k: 'untie', a: r.a.id, b: r.b.id, why, x: Math.round((r.a.x + r.b.x) * 50) / 100, y: Math.round((waist(r.a) + waist(r.b)) * 50) / 100 });
  }
  function untieAll(w, p, why) { for (const r of [p.rp, p.rn]) if (r) untie(w, r, why); }
  // 들고 있던 밧줄을 상자로 돌려보냄 (방을 나감 · 사망 · 처음 자리로)
  function dropCoil(w, p, why) {
    if (p.coil < 0) return;
    const b = w.boxes[p.coil]; if (b) b.out = Math.max(0, b.out - 1);
    if (why) w.ev.push({ k: 'coilBack', id: p.id, box: p.coil, why });
    p.coil = -1;
  }
  // 동료 곁으로 (늦게 들어온 사람 · 혼자 남아 밧줄 방을 못 건너는 사람). 내려가는 길은 되돌아올 수 없어서, 같이 건널 동료가 다 앞서 가면 갇힘.
  // 밧줄 방 밖에서 딛고 선 동료를 먼저, 그 가운데 가장 깊이 내려간 사람 옆으로 옮김. 옮겼으면 그 동료, 못 옮겼으면 null
  function joinNear(w, p) {
    const c = w.cave; let best = null, bs = -Infinity;
    for (const q of w.players) {
      if (q === p || q.dead || q.stun > 0 || q.away || !q.ground || q.hang) continue;
      const sc = q.y - (roomOf(c, q) >= 0 ? 1000 : 0); if (sc > bs) { bs = sc; best = q; }
    }
    if (!best) return null;
    for (const dx of [-0.7, 0.7, -1.3, 1.3, 0]) {
      const x = best.x + dx;
      if (!fits(c, x, best.y) || !stand(c, Math.floor(x), Math.round(best.y), -1)) continue;
      if (!w.rope) { untieAll(w, p, 'spawn'); dropCoil(w, p); }
      loose(p); p.stun = 0; p.revive = 0; p.rescuer = 0; p.dropT = 0; p.coyote = p.buf = 0;
      moveTo(w, p, x, best.y); p.face = best.face; p.noRun = true;
      w.ev.push({ k: 'spawn', id: p.id, near: best.id });
      return best;
    }
    return null;
  }
  // 쓰러진 동료 곁으로 (봇이 구하러 갈 때. 걸어서는 사망 전에 못 가는 곳: 이미 아래로 내려왔거나, 밧줄 방 위 등)
  // '동료 곁으로'와 같이 탐험대 기름 REJOIN_OIL초를 씀. 옮겼으면 true
  function rescueTo(w, p, q) {
    if (w.rope || w.phase !== 'play' || !q || q === p || q.dead || !(q.stun > 0) || !q.ground || p.dead || p.stun > 0) return false;
    const c = w.cave;
    const rockOver = (x) => w.rocks.some((r) => Math.abs(r.x - x) < P.ROCK_W / 2 + D.HW + 0.3 && r.y - P.ROCK_W < q.y + 0.2 && r.land > q.y - D.HT - 0.5); // (떨어지는 · 예고된 돌에 맞을 자리로는 안 옮김)
    for (const dx of [-0.6, 0.6, -0.9, 0.9, 0]) {
      const x = q.x + dx;
      if (!fits(c, x, q.y) || !stand(c, Math.floor(x), Math.round(q.y), -1) || rockOver(x)) continue;
      untieAll(w, p, 'spawn'); dropCoil(w, p);
      loose(p); p.dropT = 0; p.coyote = p.buf = 0;
      moveTo(w, p, x, q.y); p.face = dx > 0 ? -1 : 1;
      w.oil = Math.max(0, w.oil - P.REJOIN_OIL);
      w.ev.push({ k: 'saveJump', id: p.id, near: q.id, oil: P.REJOIN_OIL });
      return true;
    }
    return false;
  }
  // 이 층을 더 갈 수 없어서 실패 (모두 쓰러짐과 같은 처리. why: 결과 화면에 보일 까닭)
  function failFloor(w, why) {
    if (!w.cave.lift || w.phase !== 'play') return false;
    const lost = w.bag + w.loose.length, cartLost = Math.ceil(w.cart / 2);
    w.bag = 0; w.cart -= cartLost; w.loose = []; w.rocks = []; w.phase = 'fail';
    w.result = makeResult(w, false, lost, cartLost); w.result.why = why || '';
    w.ev.push({ k: 'fail', why: why || '' });
    return true;
  }
  // 폰의 '동료 곁으로' (1층): 멀쩡한데 REJOIN_R 안에 멀쩡한 동료가 없을 때만. 탐험대 기름 REJOIN_OIL초를 씀
  const canRejoin = (w, p) => !w.rope && w.cave.rooms.length > 0 && w.phase === 'play' && !p.dead && !(p.stun > 0) && !p.inLift &&
    !w.players.some((q) => q !== p && !q.dead && !(q.stun > 0) && Math.hypot(q.x - p.x, q.y - p.y) < P.REJOIN_R);
  function rejoin(w, p) {
    if (!canRejoin(w, p)) return false;
    const q = joinNear(w, p); if (!q) return false;
    w.oil = Math.max(0, w.oil - P.REJOIN_OIL);
    w.ev.push({ k: 'rejoin', id: p.id, near: q.id, oil: P.REJOIN_OIL });
    return true;
  }
  // 상자에서 집기 · 방을 나가면 돌려보내기 · 줄 시간 · 둘 다 방 밖이면 풀기
  function stepItems(w, h) {
    const c = w.cave;
    for (const p of w.players) {
      if (p.coil >= 0) { // 들고 있던 밧줄: 그 상자의 방을 벗어나면 상자로 돌아감
        const b = c.boxes[p.coil];
        if (b && b.room >= 0 && roomOf(c, p) !== b.room) dropCoil(w, p, 'out');
        continue;
      }
      if (down(p) || p.away || (p.rp && p.rn) || !(p.ground || p.climb)) continue;
      for (let i = 0; i < c.boxes.length; i++) {
        const b = c.boxes[i];
        if (Math.abs(p.x - b.x) > P.BOX_R || Math.abs(p.y - b.y) > 0.6 || w.boxes[i].out >= P.BOX_N) continue;
        p.coil = i; w.boxes[i].out++;
        w.ev.push({ k: 'coil', id: p.id, box: i, left: P.BOX_N - w.boxes[i].out });
        break;
      }
    }
    for (const r of w.ropes.slice()) {
      r.t -= h;
      if (r.t <= P.ROPE_WARN && !r.warn) { r.warn = true; w.ev.push({ k: 'ropeWarn', a: r.a.id, b: r.b.id }); }
      if (r.t <= 0) { untie(w, r, 'time'); continue; }
      const out = (p) => roomOf(c, p) < 0 && (p.ground || p.climb) && !p.hang;
      if (c.rooms.length && out(r.a) && out(r.b)) untie(w, r, 'exit');
    }
  }
  // 둘이 누르는 문: 문에 딸린 발판(P)을 모두 서로 다른 사람이 동시에 PLATE_T 동안 밟으면 열림. 한 번 열리면 그 층 동안 열려 있음
  function stepDoors(w, h) {
    const c = w.cave;
    for (let i = 0; i < c.doors.length; i++) {
      const d = c.doors[i], s = w.doors[i]; if (s.open) continue;
      if (d.keys.length && d.keys.some((k) => !w.keys[k].taken)) continue; // 잠긴 문: 열쇠 수정을 아직 못 주움
      if (!d.plates.length) { s.open = true; setDoor(c, i, true); w.ev.push({ k: 'door', door: i, x: (d.x0 + d.x1) / 2, y: d.y1, lock: 1 }); continue; }
      let n = 0;
      for (const k of d.plates) { const pl = c.plates[k]; if (w.players.some((p) => !p.dead && p.ground && Math.abs(p.y - pl.y) < 0.05 && Math.abs(p.x - pl.x) < 0.65)) n++; }
      if (n !== s.n) { w.ev.push({ k: 'plate', door: i, n, need: d.plates.length }); s.n = n; }
      if (d.plates.length && n >= d.plates.length) s.t += h; else s.t = 0;
      if (s.t >= P.PLATE_T) { s.open = true; setDoor(c, i, true); w.ev.push({ k: 'door', door: i, x: (d.x0 + d.x1) / 2, y: d.y1 }); }
    }
  }

  function solveRopes(w, h) {
    const c = w.cave, R = w.ropes, ps = w.players.filter(alive); // (줄에 안 묶인 사람도 넣어서 매달림 · 버티기 표시를 지움)
    // 1) 이번 계산에서 사람이 움직인 만큼 줄 끝을 옮김 (스친 모서리에 걸고, 펴지면 풂)
    for (const p of ps) syncPlayer(c, p);
    for (const p of ps) { p.rdx = 0; p.rdy = 0; p.anchor = isAnchor(p); p.wasHang = p.hang; p.vyIn = p.vy; if (p.ground || p.climb) p.hang = false; if (p.ground || p.climb || p.stun > 0) p.grip = false; }
    // 2) 줄 길이 한도: 탄 사람이 줄에서 내려왔으면 다시 원래 길이. 순간이동으로 늘어난 줄은 가까워진 만큼 줄어듦
    for (const r of R) {
      const cl = r.climber === r.a.id ? r.a : r.climber === r.b.id ? r.b : null;
      if (!cl || cl.ground || cl.climb || cl.stun > 0 || cl.away) { r.len = P.ROPE_LEN; r.climber = 0; r.up = false; if (cl) cl.grip = false; }
      r.len = Math.min(r.len, P.ROPE_LEN);
      if (r.lim > 0) { r.lim = Math.min(r.lim, Rope.length(r.g)); if (r.lim <= r.len) r.lim = 0; }
      // 턱에 올려 주기처럼 한 번에 훌쩍 옮겨진 사람의 줄은 갑자기 당기지 않고 늘어난 길이를 임시 한도로 둠
      const jump = (p) => Math.hypot(p.x - p.px, p.y - p.py) > 0.25;
      if (jump(r.a) || jump(r.b)) { const L = Rope.length(r.g); if (L > limitOf(r)) r.lim = L; }
    }
    // 3) 줄 잡기 · 줄 타기 (스틱 위: 오르기, 아래: 내려가기)
    //    밧줄 아이템(5단계)에서는 떨어지다가 줄이 위로 가파르게 가면 저절로 붙잡음. 그 자리에 매달려 스틱 아래로 내려가고 위로 오름
    for (const p of ps) {
      if (p.stun > 0 || p.away || p.climb || p.slip) continue;
      const s = supportRope(p); if (!s) continue;
      const up = p.iy < -P.UPDOWN, down = p.iy > P.UPDOWN;
      if (!p.hang) {
        if (p.grip && !p.ground) continue; // 이미 붙잡은 채 줄이 잠깐 느슨해짐 (흔들다 올라감): 다시 붙잡으며 줄을 줄이지 않음
        const auto = !w.rope && !p.ground && p.vy > 2 && s.u.y < -P.GRAB_STEEP;
        if (!auto && !(up && p.regrab <= 0 && s.u.y < -P.GRAB_STEEP)) continue;
        s.r.len = Math.min(s.r.len, Rope.length(s.r.g)); s.r.climber = p.id;
        if (p.ground) { p.ground = false; p.vy = 0; p.anchor = false; }
        p.hang = true; p.grip = auto; w.ev.push({ k: 'rope', id: p.id, auto: auto ? 1 : 0 });
      }
      if (up) { s.r.len = Math.max(P.ROPE_MIN, s.r.len - P.CLIMB * h); s.r.climber = p.id; s.r.up = true; }
      else if (down && s.r.climber === p.id) s.r.len = Math.min(P.ROPE_LEN, s.r.len + P.CLIMB * h);
    }
    // 끌려가는 사람: 줄이 당기는 쪽으로 정해진 빠르기만큼 미끄러짐 (사다리였다면 이미 손을 놓쳐 떨어지는 중)
    for (const p of ps) {
      if (!p.slip || !p.ground) continue;
      if (p.pullY > 0.7 && onlyThin(c, p)) { p.dropT = P.DROP_T; p.dropRow = Math.round(p.y); p.ground = false; p.coyote = 0; p.anchor = false; continue; } // 발판 · 사다리 꼭대기에서는 아래로 끌려 떨어짐
      if (p.pullX) { moveX(w, p, Math.sign(p.pullX) * P.SLIP_V * h, 0); syncPlayer(c, p); }
    }
    // 4) 넘친 줄을 되돌림 (앞뒤로 번갈아 여러 번). 끌려올 사람이 막혀 남은 것은 당긴 사람이 되돌아감
    const sweep = (n) => { for (let it = 0; it < n; it++) for (let k = 0; k < R.length; k++) fix(w, R[it % 2 ? R.length - 1 - k : k]); };
    sweep(P.ROPE_ITER);
    //    그래도 넘친 줄: 매달린 사람들을 사이에 두고 양쪽에서 버티는 사람이 당기는 경우. 줄을 따라 가장 가까운 버티는 사람을 찾아
    //    이번에 걸어서(사다리로) 멀어진 사람을 되돌림
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const r of R) {
        const ex = Rope.length(r.g) - limitOf(r);
        if (ex <= 0.01) continue;
        for (const side of [0, 1]) {
          let q = side ? r.b : r.a, rr = r, e = side;
          while (!q.anchor) {
            const nr = side ? q.rn : q.rp;
            if (!nr || Rope.length(nr.g) < limitOf(nr) - 0.03) { q = null; break; }
            rr = nr; q = side ? nr.b : nr.a; e = side;
          }
          if (q && pull(w, q, dirTo(rr.g, e), ex) > 0) any = true;
        }
      }
      if (!any) break;
      sweep(2);
    }
    //    그래도 못 맞춘 줄(바위에 막혀 끌려오지도 되돌아가지도 못함)은 지금 길이를 임시 한도로 둠.
    //    억지로 맞추려고 다음 계산에서 사람을 몇 m씩 끌어당기지 않게 (가까워지면 원래 길이로 돌아옴)
    for (const r of R) { const L = Rope.length(r.g); if (L - limitOf(r) > 0.02) { r.lim = L; w.give = (w.give || 0) + 1; } }
    // 5) 끌려 움직인 만큼 속도에 더함 (줄이 받쳐 주면 흔들리는 진자가 됨)
    //    매달림: 이번에 줄이 위로 받쳐 줬거나, 매달려 있던 사람의 위쪽 줄이 아직 거의 팽팽함
    //    (가운데 사람은 아래 사람에게 끌려 내려가기도 하고, 버티던 사람이 한 칸 미끄러지면 잠깐 느슨해지므로)
    const cap = 25;
    for (const p of ps) {
      if (p.rdx || p.rdy) {
        let vx = p.vx + p.rdx / h, vy = p.ground || p.climb ? p.vy : p.vy + p.rdy / h;
        const m = Math.hypot(p.rdx, p.rdy), dx = p.rdx / m, dy = p.rdy / m, vn = vx * dx + vy * dy;
        if (vn > P.ROPE_VMAX) { vx -= (vn - P.ROPE_VMAX) * dx; vy -= (vn - P.ROPE_VMAX) * dy; }
        p.vx = Math.max(-cap, Math.min(cap, vx));
        if (!p.ground && !p.climb) p.vy = Math.max(-cap, Math.min(cap, vy));
      }
      if (p.ground || p.climb) { p.hang = false; continue; }
      let hang = p.rdy < -1e-6;
      if (!hang && p.wasHang) { const s = supportRope(p); hang = !!s && s.u.y < 0 && limitOf(s.r) - Rope.length(s.r.g) < 0.05; }
      p.hang = hang;
      if (hang) {
        p.fallFrom = p.y; p.coyote = 0;
        if (!p.wasHang && p.vyIn > 6) { w.ev.push({ k: 'catch', id: p.id, v: Math.round(p.vyIn * 10) / 10 }); if (p.vyIn >= 9) p.st.falls++; } // (떨어지다 줄에 걸린 것도 '떨어진 횟수')
      }
    }
    // 6) 꼭대기 모서리까지 왔으면 올라섬 (스틱 위로 타고 왔거나, 기절해서 끌려왔거나, 위에서 끌어당겨 막혔을 때)
    for (const p of ps) {
      if (!p.hang || p.ground) continue;
      const s = supportRope(p); if (!s) continue;
      if (p.iy < -P.UPDOWN || p.stun > 0 || p.away || Rope.length(s.r.g) - limitOf(s.r) > 0.002 || s.r.up) topOut(w, p, s);
    }
    // 7) 버티기: 공중에 매달린 사람 무리(팽팽한 줄로 이어진)를 무리 양쪽 끝의 버티는 사람이 나눠 짊
    for (const r of R) { r.taut = Rope.length(r.g) >= limitOf(r) - 0.03; r.heavy = false; }
    for (const p of ps) { p.load = 0; p.side = 0; p.haulK = 1; p.pullX = 0; p.pullY = 0; }
    const hanging = (p) => p.hang && !p.ground && !p.climb;
    const holder = (p) => p.anchor;
    const mark = (q, r, end, k) => { q.haulK = Math.min(q.haulK, k); const u = dirTo(r.g, end); q.pullX = u.x; q.pullY = u.y; r.heavy = true; };
    const addLoad = (q, amt, side) => { q.load += amt; q.side = q.side && q.side !== side ? 2 : side; };
    for (const ch of chains(w)) { // 줄 한 줄씩 (CR[i]가 cp[i]와 cp[i + 1]을 이음)
      const cp = ch.ps, CR = ch.rs;
      for (let i = 0; i < cp.length;) {
        if (!hanging(cp[i])) { i++; continue; }
        let j = i; while (j + 1 < cp.length && hanging(cp[j + 1]) && CR[j].taut) j++;
        const L = i > 0 && CR[i - 1].taut && holder(cp[i - 1]) ? cp[i - 1] : null;
        const Rt = j + 1 < cp.length && CR[j].taut && holder(cp[j + 1]) ? cp[j + 1] : null;
        const n = (L ? 1 : 0) + (Rt ? 1 : 0), cnt = j - i + 1;
        if (L) { addLoad(L, cnt / n, 1); mark(L, CR[i - 1], 0, P.HAUL); }
        if (Rt) { addLoad(Rt, cnt / n, -1); mark(Rt, CR[j], 1, P.HAUL); }
        for (let k = i; k < j; k++) CR[k].heavy = true;
        i = j + 1;
      }
      // 같이 버티기: 버틸 수를 넘긴 사람 뒤로 팽팽한 줄에 버티는 사람이 이어져 있으면 넘친 만큼 넘겨 줌
      for (let i = 0; i < cp.length; i++) {
        const p = cp[i];
        if (!(p.load > P.HOLD + 1e-6) || (p.side !== 1 && p.side !== -1)) continue;
        for (let k = i, d = -p.side; ; k += d) { // 무게 반대쪽으로 차례로
          const a = cp[k], b = cp[k + d], r = d < 0 ? a.rp : a.rn;
          if (!b || !r || !r.taut || !holder(b) || !(a.load > P.HOLD + 1e-6)) break;
          const ex = a.load - P.HOLD; a.load = P.HOLD;
          addLoad(b, ex, p.side); mark(b, r, d < 0 ? 0 : 1, P.HAUL);
        }
      }
    }
    // 누운 사람을 끄는 중이면 조금 느리게
    for (let i = 0; i < R.length; i++) {
      const r = R[i]; if (!r.taut) continue;
      const lying = (p) => p.ground && (p.stun > 0 || p.away || p.limp);
      if (holder(r.a) && lying(r.b)) mark(r.a, r, 0, P.DRAG);
      if (holder(r.b) && lying(r.a)) mark(r.b, r, 1, P.DRAG);
    }
    // 버틸 수를 넘긴 채 SLIP_T가 지나면 미끄러짐. 다시 버틸 만해진 채 SLIP_OFF가 지나야 멈춤
    for (const p of ps) {
      if (p.slip && !p.ground && !p.climb) { p.slip = false; p.strain = 0; p.calm = 0; continue; } // 끌려가다 떨어짐: 이제 그냥 떨어지는 사람
      if (holder(p) && p.load > P.HOLD + 1e-6) {
        p.calm = 0;
        p.strain = Math.min(P.SLIP_T, p.strain + h);
        if (p.strain >= P.SLIP_T && !p.slip) {
          p.slip = true; w.ev.push({ k: 'slip', id: p.id });
          if (p.climb) { p.climb = false; p.regrab = P.REGRAB; } // 사다리에서는 손을 놓침
        }
      } else if (p.slip) {
        p.calm += h;
        if (p.calm >= P.SLIP_OFF || !p.rp && !p.rn) { p.slip = false; p.calm = 0; p.strain = P.SLIP_T * 0.5; w.ev.push({ k: 'hold', id: p.id }); }
      } else p.strain = Math.max(0, p.strain - 2 * h);
    }
  }


  // ---------- 도구 (7단계) ----------
  // 한 사람이 도구 하나 (p.tool). 폰의 도구 버튼을 누르면 toolDown, 떼면 toolUp (밧줄을 들었거나 묶였으면 그 버튼은 밧줄이 먼저)
  //   곡괭이 pick:     손이 닿는 금 간 바위를 쪼기 시작 → PICK_T 뒤 부서짐. 닿아 있는 동안 저절로 계속 쪼고, 떠나면 멈춤 (쪼던 것은 천천히 되돌아옴)
  //   큰 등불 lamp:    섬광 FLASH_T초 (FLASH_CD마다). 그동안 FLASH_R 안에서 바위에 가리지 않은 숨은 금 간 바위 · 숨은 보석이 드러남. 평소 등불도 LAMP_BIG배
  //   방패 shield:     누르고 있는 동안 머리 위로 듦 (걸음 SHIELD_WALK배). 옆 SHIELD_R까지 덮는 둥근 빛막에 떨어지는 돌이 막힘
  //   산소 주머니 bag: 누르면 나와 옆 BAG_R 안 동료에게 주머니의 산소를 모자란 만큼 나눠 줌. 주머니는 산소 구역에서 가득 참
  const TOOLS = ['pick', 'lamp', 'shield', 'bag'];
  const TOOL_CODE = { pick: 1, lamp: 2, shield: 3, bag: 4 };
  function resetTool(p) { p.toolHeld = false; p.dig = -1; p.digT = 0; p.flashT = 0; p.flashCd = 0; p.shield = false; p.bag = P.BAG_MAX; p.bagCd = 0; }
  // 도구 고르기 (서버가 부름. 판을 시작하기 전에만). 바꿨으면 true
  function setTool(w, p, tool) {
    tool = tool || '';
    if (tool && !TOOLS.includes(tool)) return false;
    if (p.tool === tool) return false;
    p.tool = tool; resetTool(p);
    w.ev.push({ k: 'tool', id: p.id, tool });
    return true;
  }
  const crackOf = (c, x, y) => (x < 0 || y < 0 || x >= c.w || y >= c.h || !c.crackAt ? -1 : c.crackAt[y * c.w + x]);
  // 곡괭이가 닿는 칸들 [x, y, x, y, ...]: 앞 (몸 · 머리 높이) → 발밑 · 앞 발밑 → 머리 위 → 뒤
  function digCells(p) {
    const out = [], fx = Math.floor(p.x + p.face * (D.HW + P.PICK_R)), bx = Math.floor(p.x - p.face * (D.HW + P.PICK_R));
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS), r0 = Math.floor(p.y - D.HT + EPS), r1 = Math.floor(p.y - EPS), fy = Math.round(p.y);
    for (let r = r1; r >= r0 - 1; r--) out.push(fx, r);
    if (p.ground) { for (let x = c0; x <= c1; x++) out.push(x, fy); out.push(fx, fy); }
    const hr = Math.floor(p.y - D.HT - P.PICK_R); for (let x = c0; x <= c1; x++) out.push(x, hr);
    for (let r = r1; r >= r0 - 1; r--) out.push(bx, r);
    return out;
  }
  // 지금 쪼을 수 있는 금 간 바위 덩어리 (보이고 아직 안 부서진 것). 없으면 -1
  function digTarget(w, p) {
    const c = w.cave; if (!c.cracks.length) return -1;
    const L = digCells(p);
    for (let k = 0; k < L.length; k += 2) { const g = crackOf(c, L[k], L[k + 1]); if (g >= 0 && !w.cracks[g].broken && w.cracks[g].seen) return g; }
    return -1;
  }
  function touches(w, p, g) { const L = digCells(p); for (let k = 0; k < L.length; k += 2) if (crackOf(w.cave, L[k], L[k + 1]) === g) return true; return false; }
  // 금 간 바위 덩어리 i를 부숨 (open) · 다시 바위로 (층을 처음부터). 동굴 칸만 바꿈 (큰 화면도 이걸로 맞춤)
  function setCrack(c, i, open) { const k = c.cracks[i]; if (!k) return; for (const cell of k.cells) c.tiles[cell] = open ? c.crackAfter[cell] : T.ROCK; if (c.corners) c.corners = null; }
  function breakCrack(w, i, p) {
    const c = w.cave, s = w.cracks[i]; if (!s || s.broken) return;
    s.broken = true; s.seen = true; s.prog = 0;
    setCrack(c, i, true);
    relandRocks(w);
    for (const r of w.ropes) Rope.route(c, r.g); // (부서진 바위에 걸려 있던 줄은 새로 걸침)
    for (const q of w.players) if (q.dig === i) { q.dig = -1; q.digT = 0; }
    if (p) p.st.digs++;
    w.toolVer++;
    const k = c.cracks[i];
    w.ev.push({ k: 'rockBreak', i, id: p ? p.id : 0, x: k.cx, y: k.cy, n: k.cells.length });
  }
  // 낙석 자리 · 떨어지는 중인 돌이 닿는 높이를 다시 셈 (바닥이 부서졌을 때)
  function relandRocks(w) {
    const c = w.cave;
    for (const s of c.rockSpots) s.land = landRow(c, Math.floor(s.x), s.top);
    for (const r of w.rocks) r.land = landRow(c, Math.floor(r.x), Math.max(r.top0 == null ? 0 : r.top0, Math.ceil(r.y - 1e-6)));
  }
  // (x0, y0)에서 (x1, y1)까지 바위(ROCK)에 가리지 않음 (문 · 사다리 · 발판은 빛이 지나감)
  function los(c, x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.15);
    for (let k = 1; k < n; k++) { const t = k / n; if (tileAt(c, Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t)) === T.ROCK) return false; }
    return true;
  }
  // 등불(lx, ly)에서 칸 하나의 겉면이 FLASH_R 안에서 보이는지
  function seesCell(c, lx, ly, cell) {
    const cx = cell % c.w, cy = (cell - cx) / c.w;
    let tx = Math.max(cx, Math.min(cx + 1, lx)), ty = Math.max(cy, Math.min(cy + 1, ly));
    const d = Math.hypot(tx - lx, ty - ly);
    if (d < 1e-6) return true;
    if (d > P.FLASH_R) return false;
    tx += (lx - tx) / d * 0.08; ty += (ly - ty) / d * 0.08;
    return los(c, lx, ly, tx, ty);
  }
  const lampAt = (p) => [p.x, p.y - D.HT * 0.75];
  // 등불(lx, ly)에서 보이는, 아직 숨어 있는 것마다 fn('crack' | 'gem', 번호)
  function eachHidden(w, lx, ly, fn) {
    const c = w.cave;
    for (let i = 0; i < c.cracks.length; i++) { const s = w.cracks[i]; if (s.seen || s.broken) continue; if (c.cracks[i].cells.some((k) => seesCell(c, lx, ly, k))) fn('crack', i); }
    for (let i = 0; i < w.gems.length; i++) { const g = w.gems[i]; if (g.seen || g.taken) continue; if (Math.hypot(g.x - lx, g.y - ly) <= P.FLASH_R && los(c, lx, ly, g.x, g.y)) fn('gem', i); }
  }
  function revealFrom(w, p) {
    const [lx, ly] = lampAt(p);
    eachHidden(w, lx, ly, (what, i) => {
      let x, y;
      if (what === 'crack') { w.cracks[i].seen = true; w.toolVer++; const k = w.cave.cracks[i]; x = k.cx; y = k.cy; }
      else { const g = w.gems[i]; g.seen = true; x = r3(g.x); y = r3(g.y); }
      p.st.finds++;
      w.ev.push({ k: 'reveal', what, i, id: p.id, x, y });
    });
  }
  // 큰 등불을 든 사람 둘레에서 섬광으로 드러낼 수 있는 숨은 것의 수 (폰 귀띔 · 봇이 섬광을 쓸 때)
  function hiddenNear(w, p) { const [lx, ly] = lampAt(p); let n = 0; eachHidden(w, lx, ly, () => { n++; }); return n; }
  // 방패 빛막: 든 사람 머리 위에서 옆 SHIELD_R까지 둥글게 내려옴. 가운데에서 dx만큼 옆의 빛막 높이
  function domeY(s, dx) { const k = Math.min(1, Math.abs(dx) / P.SHIELD_R); return s.y - D.HT - 0.55 + 0.4 * k * k; }
  // 이 사람을 덮어 주는 방패 (같은 바닥에서 SHIELD_R 안. 자기 방패도). 없으면 null
  function coverOf(w, p) { for (const s of w.players) if (s.shield && Math.abs(s.x - p.x) <= P.SHIELD_R && Math.abs(s.y - p.y) < 0.6) return s; return null; }
  // 산소 주머니: 나와 옆 BAG_R 안의 살아 있는 사람에게 모자란 만큼을 나눠 줌 (주머니가 모자라면 모자란 비율대로)
  function useBag(w, p) {
    if (p.bagCd > 0) return false;
    const who = w.players.filter((q) => !q.dead && !q.away && Math.hypot(q.x - p.x, q.y - p.y) <= P.BAG_R + 0.01);
    let need = 0; for (const q of who) need += Math.max(0, P.O2_MAX - q.o2);
    const give = Math.min(p.bag, need);
    if (give < 1) { w.ev.push({ k: 'toolMiss', id: p.id, tool: 'bag', why: p.bag < 1 ? 'empty' : 'full' }); return false; }
    for (const q of who) { q.o2 = Math.min(P.O2_MAX, q.o2 + Math.max(0, P.O2_MAX - q.o2) * give / need); if (q.o2 > P.O2_LOW) q.low = false; }
    p.bag -= give; p.bagCd = P.BAG_CD; p.st.gives++;
    w.ev.push({ k: 'bag', id: p.id, x: r3(p.x), y: r3(waist(p)), give: Math.round(give), ids: who.map((q) => q.id) });
    return true;
  }
  // 도구 버튼을 누름. 무언가 했으면 true (못 했으면 폰에 까닭을 알리는 toolMiss)
  function toolDown(w, p) {
    if (!p.tool || down(p) || p.away || w.phase !== 'play') return false;
    p.toolHeld = true;
    if (p.tool === 'pick') {
      if (p.dig >= 0) return true;
      const g = digTarget(w, p);
      if (g < 0) { w.ev.push({ k: 'toolMiss', id: p.id, tool: 'pick' }); return false; }
      p.dig = g; p.digT = 0.42;
      return true;
    }
    if (p.tool === 'lamp') {
      if (p.flashCd > 0) { w.ev.push({ k: 'toolMiss', id: p.id, tool: 'lamp', t: Math.ceil(p.flashCd) }); return false; }
      p.flashT = P.FLASH_T; p.flashCd = P.FLASH_CD; p.st.flashes++;
      w.ev.push({ k: 'flash', id: p.id, x: r3(p.x), y: r3(waist(p)) });
      revealFrom(w, p);
      return true;
    }
    if (p.tool === 'bag') return useBag(w, p);
    return p.tool === 'shield'; // (방패는 누르고 있는 동안: stepTools)
  }
  function toolUp(w, p) { p.toolHeld = false; }
  function stepTools(w, h) {
    for (const s of w.cracks) s.n = 0;
    for (const p of w.players) {
      if (!p.tool) continue;
      const ok = !down(p) && !p.away && w.phase === 'play';
      const on = p.tool === 'shield' && ok && p.toolHeld && !p.climb; // (사다리를 탈 때는 두 손이 필요해서 내림)
      if (on !== p.shield) { p.shield = on; w.ev.push({ k: 'shield', id: p.id, on: on ? 1 : 0 }); }
      if (p.flashT > 0) { p.flashT = Math.max(0, p.flashT - h); if (ok) revealFrom(w, p); }
      if (p.flashCd > 0) { p.flashCd -= h; if (p.flashCd <= 0) { p.flashCd = 0; w.ev.push({ k: 'flashReady', id: p.id }); } }
      if (p.tool === 'bag') {
        if (p.bagCd > 0) p.bagCd -= h;
        if (p.bag > P.BAG_MAX) p.bag = P.BAG_MAX;
        if (p.air >= 0 && !p.dead && p.bag < P.BAG_MAX) { if (p.bag < P.BAG_MAX - 3) w.ev.push({ k: 'bagFill', id: p.id }); p.bag = P.BAG_MAX; } // 산소 구역에서 가득
      }
      if (p.dig < 0) continue;
      const g = p.dig, s = w.cracks[g];
      if (!s || s.broken || p.tool !== 'pick' || !ok || !(p.ground || p.climb) || !touches(w, p, g)) { p.dig = -1; p.digT = 0; continue; }
      s.n++; s.prog += h / P.PICK_T; p.digT += h;
      if (p.digT >= 0.42) { p.digT -= 0.42; const k = w.cave.cracks[g]; w.ev.push({ k: 'mineRock', id: p.id, i: g, x: k.cx, y: k.cy }); }
      if (s.prog >= 1) breakCrack(w, g, p);
    }
    for (const s of w.cracks) if (!s.broken && !s.n && s.prog > 0) s.prog = Math.max(0, s.prog - h * 0.25);
  }
  // 낙석 골짜기 (zones의 fall): 안에 멀쩡한 사람이 있으면 평균 FALL_EVERY초마다 그 사람 근처 천장에서 돌이 떨어짐 (골짜기 하나에 한 번에 하나).
  // 처음 들어서고 FALL_EVERY의 절반쯤 뒤에 첫 돌. 두 사람 이상 쓰러져 있으면 안 떨어짐. 방패를 든 사람 곁에 붙어 가면 막힘
  function stepFalls(w, h, stunned) {
    const c = w.cave;
    for (let i = 0; i < c.falls.length; i++) {
      const z = c.falls[i], s = w.falls[i];
      const inside = w.goT < 0 ? [] : w.players.filter((p) => !down(p) && !p.away && !p.inLift && p.x >= z.x0 && p.x <= z.x1 && waist(p) >= z.y0 && waist(p) <= z.y1);
      if (!inside.length) { s.t = Math.max(s.t, P.FALL_EVERY * 0.5); continue; }
      s.t -= h; // (8단계 완급은 골짜기에 안 씀: 방패로 넘게 7단계에서 맞춘 빠르기 그대로. 빨라지면 돌이 한 사람을 붙잡아 둠)
      if (s.t > 0 || stunned >= 2 || w.rocks.some((r) => r.gully === i)) continue;
      const aim = inside.filter((p) => !p.climb && !p.hang); // (사다리 · 줄에 매달린 사람은 비킬 수 없어서 안 노림)
      s.t = aim.length && spawnFall(w, i, aim[Math.floor(w.rnd() * aim.length)]) ? P.FALL_EVERY * (0.7 + w.rnd() * 0.6) : 0.25;
    }
  }
  // 골짜기 돌은 맞으면 탐험대가 모두 쓰러질 자리(서 있는 사람이 모두 그 밑)에는 안 떨어짐: 옆으로 비켜 스치게 떨어뜨림.
  //   (둘이 붙어 걷다 돌 하나에 둘 다 쓰러져 그 층이 바로 실패하지 않게. 쓰러진 동료를 일으키러 온 마지막 사람도)
  function spawnFall(w, i, p) {
    const c = w.cave, z = c.falls[i], L = c.lift;
    let x = Math.max(z.x0 + 0.5, Math.min(z.x1 - 0.5, p.x + p.vx * 0.4 + (w.rnd() * 2 - 1) * 1.2));
    const standing = w.players.filter((q) => !down(q) && !q.away), reachX = P.ROCK_W / 2 + D.HW + 0.35;
    const allUnder = (v) => { const cx = Math.floor(v) + 0.5; return standing.length > 0 && standing.every((q) => Math.abs(q.x - cx) < reachX && q.y > z.y0 - 1 && q.y < z.y1 + 1.5); }; // (돌은 칸 가운데로 떨어짐)
    if (allUnder(x)) {
      const side = x >= p.x ? 1 : -1;
      x = p.x + side * (reachX + 0.5); if (x < z.x0 + 0.5 || x > z.x1 - 0.5) x = p.x - side * (reachX + 0.5);
      if (x < z.x0 + 0.5 || x > z.x1 - 0.5 || allUnder(x)) return false;
    }
    if (w.players.some((q) => (q.climb || q.hang) && !down(q) && Math.abs(q.x - (Math.floor(x) + 0.5)) < reachX && q.y > z.y0 - 1)) return false; // (사다리 굴 위로는 안 떨어뜨림: 타는 사람은 못 비킴)
    const col = Math.floor(x);
    if (L && x > L.x0 - 1 && x < L.x1 + 1) return false;
    let y = Math.floor(p.y - 0.5); if (solid(c, col, y)) return false;
    while (y > 0 && !solid(c, col, y - 1) && p.y - y < 12) y--;
    if (!solid(c, col, y - 1) || p.y - y < 2.2) return false; // 천장이 없거나 너무 낮음
    const r = { id: w.rockId++, x: col + 0.5, y, top0: y, land: landRow(c, col, y), st: 0, t: 0, vy: 0, hit: [], gully: i };
    w.rocks.push(r);
    w.ev.push({ k: 'rockWarn', rid: r.id, x: r.x, y, land: r.land, gully: 1 });
    return true;
  }

  // ---------- 보석 · 낙석 · 승강기 (4단계) ----------
  const mult = (w) => Math.max(1, w.cave.floor || 1); // 보석 값 배수: 1층 1배, 2층 2배, 3층 3배
  // 캘 수 있는 사람: 멀쩡하고 폰이 붙어 있고, 땅에 섰거나 사다리를 잡음 (공중 · 줄에 매달림은 안 됨)
  const canMine = (p) => !down(p) && !p.away && (p.ground || p.climb);
  const reach = (p, g) => Math.abs(p.x - g.x) <= (g.big ? P.GEM_BIG_R : P.GEM_R) && g.y >= p.y - 1.5 && g.y <= p.y + 0.5;
  // 보석 캐기: 작은 보석은 한 사람이 GEM_T, 큰 보석은 두 사람이 같이 GEM_BIG_T 동안 옆에 서 있으면 캠.
  // 떠나면 캐던 것이 천천히 줄어듦. 캔 값은 같이 캔 사람들이 나눠 가짐 (결과 화면의 '캔 보석')
  function stepGems(w, h) {
    for (const p of w.players) { p.mine = -1; p.mineAlone = false; }
    for (let i = 0; i < w.gems.length; i++) {
      const g = w.gems[i]; if (g.taken || !g.seen) continue; // (숨은 보석은 섬광으로 드러나야 캠)
      const who = []; for (const p of w.players) if (canMine(p) && reach(p, g)) who.push(p);
      const need = g.big ? 2 : 1; g.n = who.length;
      for (const p of who) if (p.mine < 0) { p.mine = i; p.mineAlone = who.length < need; }
      if (who.length < need) { g.prog = Math.max(0, g.prog - h * 0.5); continue; }
      g.prog += h / (g.big ? P.GEM_BIG_T : P.GEM_T);
      if (g.prog < 1) continue;
      const v = g.big ? P.GEM_BIG : 1;
      g.taken = true; g.prog = 0; w.bag += v; if (g.big) w.mined.big++; else w.mined.small++;
      for (const p of who) { p.st.mined += v / who.length; p.mine = -1; }
      w.ev.push({ k: 'gem', i, v, big: g.big ? 1 : 0, ids: who.map((p) => p.id) });
    }
    // 흘린 보석: 흩어지고(0.6초) 나서 멀쩡한 사람이 닿으면 다시 주움
    for (let k = w.loose.length - 1; k >= 0; k--) {
      const l = w.loose[k]; l.age += h; if (l.age < 0.6) continue;
      for (const p of w.players) {
        if (down(p) || p.away || Math.abs(p.x - l.x) > 0.55 || p.y < l.y - 1.3 || p.y > l.y + 0.4) continue;
        w.bag += 1; w.loose.splice(k, 1);
        w.ev.push({ k: 'pick', id: p.id, lid: l.id });
        break;
      }
    }
  }
  // 낙석: 처음 움직이고 ROCK_START가 지난 뒤, 평균 ROCK_EVERY초마다 움직이는 탐험가 가까이의 낙석 자리('!')에서 하나.
  // ROCK_WARN 동안 천장이 흔들리고 먼지가 떨어진 뒤 돌이 떨어짐. 맞으면 기절. 떨어지는 돌은 한 번에 하나.
  // 두 사람 이상 쓰러져 있으면 새 낙석이 생기지 않음 (기획서 '완급 조절'의 한 줄을 먼저 넣음)
  // (7단계) 낙석 골짜기의 돌(gully)은 따로 셈. 방패 빛막에 닿은 돌은 거기서 부서짐
  function stepRocks(w, h) {
    const c = w.cave, stunned = w.players.filter((p) => p.stun > 0).length;
    if (c.rockSpots.length && w.goT >= 0 && w.t - w.goT >= P.ROCK_START && !w.rocks.some((r) => !(r.gully >= 0) && !r.quake) && stunned < 2) {
      w.rockT -= h * (w.pace || 1); // (8단계 완급 조절: 0.5 ~ 1.5배)
      if (w.rockT <= 0) w.rockT = spawnRock(w) ? P.ROCK_EVERY * (2 / 3 + w.rnd() * 2 / 3) : 1;
    }
    if (c.falls.length) stepFalls(w, h, stunned);
    // 붕괴 (8단계): 기름이 바닥난 동안. 두 사람 이상 쓰러져 있으면 쉼 (기획서는 붕괴만 예외였지만, 시간제한 없이 하기로 해서 붕괴가 판을 강제로 끝내지 않게)
    if (w.quake >= 0 && stunned < 2) {
      w.quakeT -= h;
      if (w.quakeT <= 0) w.quakeT = spawnQuake(w) ? quakeGap(w) * (0.75 + w.rnd() * 0.5) : 0.4;
    }
    const shields = w.players.filter((p) => p.shield);
    for (let k = w.rocks.length - 1; k >= 0; k--) {
      const r = w.rocks[k]; r.t += h;
      if (r.st === 0) { if (r.t >= P.ROCK_WARN) { r.st = 1; r.t = 0; w.ev.push({ k: 'rockFall', rid: r.id }); } continue; }
      r.vy += P.ROCK_G * h; r.y = Math.min(r.land, r.y + r.vy * h);
      let blk = null;
      for (const s of shields) {
        const dx = Math.abs(r.x - s.x); if (dx > P.SHIELD_R + P.ROCK_W / 2 || r.top0 > s.y - 1) continue;
        if (r.y >= domeY(s, Math.max(0, dx - P.ROCK_W / 2)) && r.y - P.ROCK_W < s.y) { blk = s; break; }
      }
      if (blk) {
        blk.st.blocks++;
        w.ev.push({ k: 'shieldBlock', id: blk.id, rid: r.id, x: r3(r.x), y: r3(r.y) });
        w.rocks.splice(k, 1); continue;
      }
      for (const p of w.players) { // 몸 상자와 돌이 겹치면 맞음 (한 사람은 한 번만)
        if (down(p) || r.hit.includes(p.id)) continue;
        if (Math.abs(p.x - r.x) < P.ROCK_W / 2 + D.HW && r.y > p.y - D.HT && r.y - P.ROCK_W < p.y) {
          r.hit.push(p.id); w.ev.push({ k: 'stun', id: p.id, rock: 1 }); faint(w, p); p.vx *= 0.3;
        }
      }
      if (r.y >= r.land) { w.ev.push({ k: 'rockLand', rid: r.id, x: r.x, y: r.land, hit: r.hit.length }); w.rocks.splice(k, 1); }
    }
  }
  // 붕괴 돌 간격: 시작할 때 QUAKE_EVERY에서 QUAKE_RAMP초에 걸쳐 QUAKE_MIN까지
  function quakeGap(w) { return P.QUAKE_EVERY + (P.QUAKE_MIN - P.QUAKE_EVERY) * Math.min(1, Math.max(0, w.quake) / P.QUAKE_RAMP); }
  // 붕괴 돌: 땅에 선 사람 하나를 골라 그 근처(가는 쪽으로 조금 앞) 천장에서. 골짜기 돌과 같은 공정 규칙:
  //   서 있는 사람이 모두 그 밑이면 안 떨어뜨림 (돌 하나에 탐험대가 모두 쓰러지지 않게. 혼자면 머리 위로는 안 떨어짐), 사다리 · 줄에 매달린 사람 위로도 안 떨어뜨림
  function spawnQuake(w) {
    const c = w.cave, L = c.lift;
    // (밧줄 방 안 · 밧줄에 묶인 사람은 안 노림: 구덩이 · 틈에서는 비킬 데가 없고, 묶인 짝까지 같이 무너짐)
    const inRoom = (x, y) => roomAt(c, x, y) >= 0;
    const who = w.players.filter((p) => !down(p) && !p.away && !p.inLift && p.ground && !p.climb && !p.hang && !p.rp && !p.rn && !inRoom(p.x, p.y - 0.5) && !(HZ && HZ.onCrumble(w, p))); // (무너지는 바닥 위에서도 안 노림: 기다리면 꺼짐)
    if (!who.length) return false;
    const p = who[Math.floor(w.rnd() * who.length)];
    const standing = w.players.filter((q) => !down(q) && !q.away), reachX = P.ROCK_W / 2 + D.HW + 0.35;
    for (let k = 0; k < 4; k++) {
      const col = Math.floor(p.x + p.vx * 0.5 + (w.rnd() * 2 - 1) * 1.5), cx = col + 0.5;
      if (L && cx > L.x0 - 1 && cx < L.x1 + 1) continue;
      if (inRoom(cx, p.y - 0.5)) continue;
      let y = Math.floor(p.y - 0.5); if (solid(c, col, y)) continue;
      while (y > 0 && !solid(c, col, y - 1) && p.y - y < 10) y--;
      if (!solid(c, col, y - 1) || p.y - y < 2.2) continue; // 천장이 없거나 너무 낮음
      const land = landRow(c, col, y);
      if (standing.length && standing.every((q) => Math.abs(q.x - cx) < reachX && q.y > y && q.y <= land + 0.05)) continue;
      if (w.players.some((q) => (q.climb || q.hang) && !down(q) && Math.abs(q.x - cx) < reachX && q.y > y - 1 && q.y <= land + 1)) continue;
      if (w.rocks.some((r) => Math.abs(r.x - cx) < 1)) continue;
      const r = { id: w.rockId++, x: cx, y, top0: y, land, st: 0, t: 0, vy: 0, hit: [], gully: -1, quake: 1 };
      w.rocks.push(r);
      w.ev.push({ k: 'rockWarn', rid: r.id, x: r.x, y, land, quake: 1 });
      return true;
    }
    return false;
  }
  function spawnRock(w) {
    const c = w.cave, who = w.players.filter((p) => !down(p) && !p.away && !p.inLift && (p.ground || p.climb || p.hang));
    if (!who.length) return false;
    const p = who[Math.floor(w.rnd() * who.length)], L = c.lift;
    // (8단계) 골짜기 · 붕괴 돌과 같은 공정 규칙: 서 있는 사람이 모두 그 밑인 자리는 빼고 (둘이 붙어 사다리를 타려다 돌 하나에 같이 쓰러져 바로 실패하지 않게)
    const standing = w.players.filter((q) => !down(q) && !q.away), reachX = P.ROCK_W / 2 + D.HW + 0.35;
    const allUnder = (s) => standing.length > 0 && standing.every((q) => Math.abs(q.x - s.x) < reachX && q.y > s.top && q.y <= s.land + 0.05);
    const near = c.rockSpots.filter((s) => Math.abs(s.x - p.x) <= P.ROCK_NEAR && s.land >= p.y - 1.2 && s.land <= p.y + 1.2 && s.top < p.y - D.HT - 0.5 && !(L && s.x > L.x0 - 1 && s.x < L.x1 + 1) && !allUnder(s));
    if (!near.length) return false;
    const s = near[Math.floor(w.rnd() * near.length)];
    const r = { id: w.rockId++, x: s.x, y: s.top, top0: s.top, land: s.land, st: 0, t: 0, vy: 0, hit: [], gully: -1 };
    w.rocks.push(r);
    w.ev.push({ k: 'rockWarn', rid: r.id, x: r.x, y: s.top, land: s.land });
    return true;
  }
  // 승강기: 멀쩡하든 쓰러졌든 살아 있는 사람(끊긴 폰은 빼고)이 모두 승강기 바닥에 있으면 LIFT_WAIT 뒤 내려감.
  // 내려가면 이번 층에서 캔 보석이 수레에 실리고 (흘린 채 못 주운 보석은 두고 감), 사망한 사람도 같이 실려 가서 다음 층에서 살아남
  function stepLift(w, h) {
    const L = w.cave.lift; if (!L) return;
    let need = 0, inn = 0;
    for (const p of w.players) {
      p.inLift = !p.dead && p.ground && Math.abs(p.y - L.y) < 0.01 && p.x >= L.x0 + 0.2 && p.x <= L.x1 - 0.2;
      if (p.dead || p.away) continue;
      need++; if (p.inLift) inn++;
    }
    if (inn !== w.liftIn) w.ev.push({ k: 'liftIn', n: inn, need });
    w.liftIn = inn; w.liftNeed = need;
    if (!need || inn < need) { w.liftWait = 0; return; }
    w.liftWait += h;
    if (w.liftWait < P.LIFT_WAIT) return;
    w.phase = 'lift'; w.liftT = 0; w.carried = w.bag; w.cart += w.bag * mult(w); w.bag = 0; w.loose = []; w.rocks = [];
    w.ev.push({ k: 'lift', gems: w.carried });
  }
  // 결과: 수레의 보석 · 남긴 기름 · 기절 횟수로 별 셋, 사람마다 센 것으로 칭호 셋
  //   별: 보석 (그 층 보석 값의 STAR_GEMS 이상. 혼자면 큰 보석을 못 캐니 작은 보석만 셈), 기름 (OIL_LOW초 이상 남김), 기절 (탐험대 인원 수 이하)
  //   칭호: 구조왕 (가장 많이 일으켜 줌), 보석왕 (가장 많이 캠), 낙하왕 (가장 많이 떨어짐). 같으면 같이 받음
  function gemTotal(w) { let s = 0; for (const g of w.cave.gems) s += g.big ? P.GEM_BIG : 1; return s * mult(w); }
  function makeResult(w, ok, lost, cartLost) {
    const ps = w.players, total = gemTotal(w);
    const gems = ok ? w.carried * mult(w) : 0, oil = ok ? Math.max(0, Math.floor(w.oil)) : 0, oilPts = ok ? Math.floor(oil / P.OIL_PTS) : 0;
    const stuns = ps.reduce((s, p) => s + p.st.stuns, 0), deaths = ps.filter((p) => p.dead).length;
    const chokes = ps.reduce((s, p) => s + (p.st.chokes || 0), 0);
    // 목표는 승강기까지 도착. 별: 아무도 사망하지 않음 · 기절이 인원 수 이하 · 숨 막혀 쓰러진 사람 없음. 보석은 덤
    const stars = ok ? [deaths === 0, stuns <= ps.length, chokes === 0] : [false, false, false], starN = stars.filter(Boolean).length;
    // (8단계 원정) 점수는 원정 전체: 앞 층들에서 받은 점수(도착 · 별 · 기름) + 이 층 + 수레 보석 (실패해도 앞 층 점수와 남은 수레는 그대로).
    //   원정의 마지막 층(3층)까지 마치면 완주 보너스로 수레 보석의 TRIP_BONUS를 더함
    const prev = (w.trip && w.trip.prev) || 0, floorPts = ok ? P.CLEAR_PTS + starN * P.STAR_PTS + oilPts : 0;
    const bonus = ok && w.trip && w.trip.last ? Math.round(w.cart * P.TRIP_BONUS) : 0;
    const score = w.trip ? prev + floorPts + w.cart + bonus : ok ? floorPts + w.cart : 0;
    const titles = [];
    for (const [k, key] of [['rescue', 'revives'], ['miner', 'mined'], ['faller', 'falls']]) {
      let best = 0; for (const p of ps) best = Math.max(best, p.st[key]);
      if (best > 0.001) titles.push({ k, n: Math.round(best * 10) / 10, ids: ps.filter((p) => Math.abs(p.st[key] - best) < 1e-6).map((p) => p.id) });
    }
    return { ok, floor: w.cave.floor || 1, name: w.cave.name, mult: mult(w), gems, small: w.mined.small, big: w.mined.big, total,
      lost: lost || 0, cartLost: cartLost || 0, cart: w.cart, oil, oilPts, clearPts: ok ? P.CLEAR_PTS : 0, starPts: starN * P.STAR_PTS, score, stuns, deaths, chokes, n: ps.length, stars, starN, titles,
      prev, floorPts, bonus, trip: w.trip ? 1 : 0,
      time: w.goT >= 0 ? Math.round((w.t - w.goT) * 10) / 10 : 0,
      players: ps.map((p) => ({ id: p.id, mined: Math.round(p.st.mined * 10) / 10, revives: p.st.revives, falls: p.st.falls, stuns: p.st.stuns, dead: p.dead ? 1 : 0,
        tool: p.tool || '', digs: p.st.digs || 0, finds: p.st.finds || 0, blocks: p.st.blocks || 0, gives: p.st.gives || 0 })) };
  }

  // ---------- 한 번 계산 ----------
  function step(w) {
    const h = P.H, c = w.cave;
    w.t += h;
    // 승강기가 내려가는 중: 모두 멈춰 있고(산소 · 기름도 그대로), 다 내려가면 층을 마침
    if (w.phase === 'lift') { w.liftT += h; if (w.liftT >= P.LIFT_T) { w.phase = 'done'; w.result = makeResult(w, true); w.ev.push({ k: 'floorDone' }); } return; }
    if (w.phase !== 'play') return; // 층을 마쳤거나 실패: 서버가 결과를 보여 주고 다시 시작할 때까지 멈춤
    for (const p of w.players) { p.px = p.x; p.py = p.y; }
    for (const p of w.players) stepPlayer(w, p, h);
    if (w.ropes.length) solveRopes(w, h);
    if (!w.rope) stepItems(w, h);
    if (c.keys.length) stepKeys(w);
    if (w.doors.length) stepDoors(w, h);
    // 일으키기: 멀쩡한 동료가 옆에 서 있으면 차오르고, 떠나면 천천히 줄어듦
    for (const p of w.players) {
      if (!(p.stun > 0) || p.dead) continue;
      let by = null;
      for (const q of w.players) if (q !== p && !down(q) && !q.away && Math.abs(q.x - p.x) <= P.REVIVE_R && Math.abs(q.y - p.y) <= 1) { by = q; break; }
      p.rescuer = by ? by.id : 0;
      if (by) { p.revive += h; if (p.revive >= P.REVIVE) wake(w, p, by); }
      else p.revive = Math.max(0, p.revive - h);
    }
    // 산소: 처음 움직인 뒤로 줄어듦 (쓰러져 있거나 · 폰이 끊겼거나 · 도착했거나 · 승강기 안이면 멈춤). 다 쓰면 숨이 막혀 쓰러짐
    // (승강기 안은 바깥 공기가 들어오는 곳: 동료를 기다리다 숨이 막히지 않게)
    for (const p of w.players) {
      if (p.o2 > P.O2_MAX) p.o2 = P.O2_MAX; // (조작감 조절로 산소 한도를 줄였을 때)
      const z = p.dead ? 0 : zoneAt(c, p.x, waist(p));
      if (z !== p.zone) { if (z && p.go) w.ev.push({ k: z === 3 ? 'deep' : z === 2 ? 'gas' : 'thin', id: p.id, rate: zoneRate(z) }); p.zone = z; }
      if (!p.go || down(p) || p.away || p.done || p.inLift) continue;
      p.o2 = Math.max(0, p.o2 - h * zoneRate(z));
      if (p.o2 <= P.O2_LOW && !p.low) { p.low = true; w.ev.push({ k: 'o2low', id: p.id }); }
      if (p.o2 <= 0) { w.ev.push({ k: 'stun', id: p.id, o2: 1, gas: z >= 2 ? 1 : 0 }); faint(w, p); p.st.chokes++; p.vx *= 0.3; }
    }
    // 산소 구역: 안에 들어서면 산소가 가득 참. 없어지지 않아서 몇 번이든, 누구든 (사망한 사람만 빼고). 들어설 때 한 번 알림
    for (const p of w.players) {
      let at = -1;
      if (!p.dead) for (let i = 0; i < c.airs.length; i++) { const a = c.airs[i]; if (Math.abs(p.x - a.x) <= P.AIR_W / 2 && p.y <= a.y + 0.4 && p.y >= a.y - P.AIR_H) { at = i; break; } }
      if (at >= 0) {
        const add = P.O2_MAX - p.o2;
        if (p.air !== at && add > 3) w.ev.push({ k: 'air', id: p.id, i: at, add: Math.round(add) });
        p.o2 = P.O2_MAX; p.low = false;
      }
      p.air = at;
    }
    stepTools(w, h); // 도구 (7단계): 곡괭이 · 섬광 · 방패 · 산소 주머니 (산소 구역에서 주머니를 채우므로 그 뒤에)
    // 등불 기름: 누구든 처음 움직인 뒤로 줄어듦 (움직일 수 있는 사람이 아무도 없으면 멈춤: 모두 도착 · 쓰러짐 · 끊김)
    // 바닥나도 등불은 꺼지지 않고 가장 작아짐 (붕괴는 7단계)
    if (w.oil > 0 && w.players.some((p) => p.go) && w.players.some((p) => !down(p) && !p.away && !p.done)) {
      w.oil = Math.max(0, w.oil - h);
      if (w.oil <= P.OIL_LOW && !w.oilLow) { w.oilLow = true; w.ev.push({ k: 'oilLow' }); }
      if (w.oil <= 0 && !w.oilOut) { w.oilOut = true; w.ev.push({ k: 'oilOut' }); }
    }
    // 붕괴 (8단계): 기름이 바닥나 있는 동안. 항아리를 주워 기름이 생기면 멈춤
    if (w.goT >= 0 && w.oil <= 0) { if (w.quake < 0) { w.quake = 0; w.quakeT = 1.5; w.ev.push({ k: 'collapse' }); } else w.quake += h; }
    else if (w.quake >= 0) { w.quake = -1; w.ev.push({ k: 'collapseEnd' }); }
    // 완급 조절 (8단계): 아무도 쓰러져 있지 않은 채 움직이는 동안 위험이 조금씩 빨라짐 (쓰러지면 faint에서 느려짐)
    if (w.goT >= 0 && !w.players.some((p) => p.stun > 0 && !p.dead) && w.players.some((p) => !down(p) && !p.away && !p.done && !p.inLift)) w.pace = Math.min(P.PACE_MAX, w.pace + P.PACE_UP * h);
    // 기름 항아리: 닿으면 탐험대 기름에 더함 (가득 찬 것보다 많아져도 됨. 남긴 기름은 나중에 점수가 됨)
    for (let i = 0; i < w.jars.length; i++) {
      const j = w.jars[i];
      if (j.taken) { if (j.back > 0) { j.back -= h; if (j.back <= 0) { j.taken = false; w.ev.push({ k: 'jarBack', i }); } } continue; }
      for (const p of w.players) {
        if (down(p) || Math.abs(p.x - j.x) > 0.6 || p.y < j.y - 1.3 || p.y > j.y + 0.4) continue;
        w.oil += P.OIL_JAR; if (w.oil > P.OIL_LOW) w.oilLow = false; w.oilOut = false;
        j.taken = true; j.back = c.jarBack;
        w.ev.push({ k: 'jar', id: p.id, i, add: P.OIL_JAR });
        break;
      }
    }
    if (w.goT < 0 && w.players.some((p) => p.go)) {
      w.goT = w.t;
      // (8단계) 사람 수에 따라 기름: 탐험대가 4명보다 적으면 처음 기름을 더 줌 (판이 벌어지는 순간의 인원, 봇 포함)
      const n = w.players.filter((p) => !p.away).length;
      w.oilBonus = Math.round(P.OIL_MAX * P.OIL_FEW * Math.max(0, 4 - n)); w.oil += w.oilBonus;
    }
    stepGems(w, h);
    stepRocks(w, h);
    if (c.hz) HZ.step(w, h); // (8단계 층별 위험: 무너지는 바닥 · 물 · 용암 · 분출 · 박쥐)
    stepLift(w, h);
    // 모두 쓰러지거나 죽음: 실패 (한 번만 알림)
    //   승강기가 있는 층: 이번 층에서 캔 보석은 사라지고 수레의 보석도 절반을 잃음 → 서버가 결과를 보여 주고 다시 시작
    //   연습 동굴: 누가 처음 자리로 돌아가면 풀림 (서버가 잠깐 뒤 모두 처음 자리로)
    if (w.players.length && w.players.every(down)) {
      if (!w.wiped) {
        w.wiped = true; w.ev.push({ k: 'wipe' });
        if (c.lift && w.phase === 'play') {
          const lost = w.bag + w.loose.length, cartLost = Math.ceil(w.cart / 2); // (흘린 채 못 주운 보석도 잃음)
          w.bag = 0; w.cart -= cartLost; w.loose = []; w.rocks = []; w.phase = 'fail';
          w.result = makeResult(w, false, lost, cartLost); w.ev.push({ k: 'fail' });
        }
      }
    } else w.wiped = false;
    // 도착 깃발
    for (const f of c.flags) for (const p of w.players) {
      if (p.done || !p.running || down(p)) continue;
      if (Math.abs(p.x - f.x) < 0.9 && p.y > f.y - 1.6 && p.y < f.y + 0.5) {
        p.done = true; p.running = false;
        if (!p.best || p.runT < p.best) p.best = p.runT;
        w.ev.push({ k: 'flag', id: p.id, t: Math.round(p.runT * 100) / 100 });
      }
    }
  }

  // 화면에 보낼 모습. 탐험가 한 명: [id, x, y, vx, vy, 상태, 사망까지 남은 시간(기절 중), 일으키기 0~1, 버티기 0~1, 남은 산소(초)]
  // 상태(더한 값): 1 딛고 섬, 2 사다리, 4 기절, 8 오른쪽을 봄, 16 폰 끊김, 32 도착함, 64 줄에 매달림, 128 미끄러지는 중, 256 사망, 512 산소가 얼마 안 남음,
  //               1024 승강기 안, 2048 보석을 캐는 중, 4096 큰 보석 옆에 혼자 (한 명 더 와야 캠), 8192 밧줄을 들고 있음, 16384 밧줄에 묶여 있음, 32768 숨 가쁜 구역 안, 65536 독가스 안
  const r3 = (v) => Math.round(v * 1000) / 1000;
  function snapshot(w) {
    return w.players.map((p) => [p.id, r3(p.x), r3(p.y), r3(p.vx), r3(p.vy),
      (p.ground ? 1 : 0) | (p.climb ? 2 : 0) | (p.stun > 0 ? 4 : 0) | (p.face > 0 ? 8 : 0) | (p.away ? 16 : 0) | (p.done ? 32 : 0) | (p.hang ? 64 : 0) | (p.slip ? 128 : 0) | (p.dead ? 256 : 0) | (p.low && !p.dead ? 512 : 0)
        | (p.inLift ? 1024 : 0) | (p.mine >= 0 && !p.mineAlone ? 2048 : 0) | (p.mine >= 0 && p.mineAlone ? 4096 : 0) | (p.coil >= 0 ? 8192 : 0) | (p.rp || p.rn ? 16384 : 0) | (p.zone === 1 ? 32768 : p.zone >= 2 ? 65536 : 0)
        | (p.shield ? 131072 : 0) | (p.dig >= 0 ? 262144 : 0) | (p.flashT > 0 ? 524288 : 0) | (p.zone === 3 ? 1048576 : 0),
      p.stun > 0 ? Math.round(p.stun * 10) / 10 : 0, p.stun > 0 ? Math.round(p.revive / P.REVIVE * 100) / 100 : 0,
      p.slip ? 1 : Math.round(Math.min(1, p.strain / P.SLIP_T) * 100) / 100, Math.round(p.o2 * 10) / 10,
      TOOL_CODE[p.tool] || 0, toolAct(w, p)]);
  }
  // 도구 상태 하나 (모습의 마지막 값): 곡괭이 쪼는 바위가 부서지기까지 0~1 · 큰 등불 섬광을 다시 쓰기까지 남은 초 · 산소 주머니에 든 산소(초)
  function toolAct(w, p) {
    if (p.tool === 'pick') return p.dig >= 0 && w.cracks[p.dig] ? Math.round(w.cracks[p.dig].prog * 100) / 100 : 0;
    if (p.tool === 'lamp') return Math.round(p.flashCd * 10) / 10;
    if (p.tool === 'bag') return Math.round(p.bag);
    return 0;
  }
  // 30개씩 끊은 비트 묶음 (보석 · 금 간 바위처럼 많을 수 있는 것)
  function bitList(n, f) { const out = []; for (let i = 0; i < n; i += 30) { let m = 0; for (let k = 0; k < 30 && i + k < n; k++) if (f(i + k)) m |= 1 << k; out.push(m); } return out; }
  // 금 간 바위: { b: 부서진 덩어리 (비트), s: 보이는 덩어리 (비트), p: 쪼는 중 [[번호, 0~100]] }
  function crackSnap(w) { const p = []; w.cracks.forEach((s, i) => { if (s.prog > 0 && !s.broken) p.push([i, Math.round(s.prog * 100)]); }); return { b: bitList(w.cracks.length, (i) => w.cracks[i].broken), s: bitList(w.cracks.length, (i) => w.cracks[i].seen), p }; }
  // 보석 가운데 보이는 것 (숨은 보석이 있을 때만 씀)
  function gemSeen(w) { return bitList(w.gems.length, (i) => w.gems[i].seen); }
  // 기름 항아리 모습: 가져간 것의 번호를 비트로 (0번이 1)
  function takenMask(list) { let m = 0; for (let i = 0; i < list.length && i < 30; i++) if (list[i].taken) m |= 1 << i; return m; }
  function jarMask(w) { return takenMask(w.jars); }
  function keyMask(w) { return takenMask(w.keys); } // 열쇠 수정: 누가 주운 것
  // 보석은 많아서 30개씩 끊어 여러 수로: [0~29번, 30~59번, ...]
  function gemMask(w) { const out = []; for (let i = 0; i < w.gems.length; i += 30) { let m = 0; for (let k = 0; k < 30 && i + k < w.gems.length; k++) if (w.gems[i + k].taken) m |= 1 << k; out.push(m); } return out; }
  // 캐는 중인 보석: [번호, 0~100, 옆에 선 사람 수]
  function gemProg(w) { const out = []; for (let i = 0; i < w.gems.length; i++) { const g = w.gems[i]; if (!g.taken && (g.prog > 0 || g.n > 0)) out.push([i, Math.round(g.prog * 100), g.n]); } return out; }
  // 흘린 보석: [번호, x, y]. 낙석: [번호, x, y(돌 아랫면), 0 예고 · 1 떨어지는 중, 닿는 높이]
  function looseSnap(w) { return w.loose.map((l) => [l.id, r3(l.x), l.y]); }
  function rockSnap(w) { return w.rocks.map((r) => [r.id, r.x, r3(r.y), r.st, r.land]); }
  // 밧줄 모습. 줄 하나: [앞사람 id, 뒷사람 id, 남는 길이(m, 0이면 팽팽), 무게가 걸림(0/1), 걸린 모서리 x, y, ...]
  function ropeSnap(w) {
    return w.ropes.map((r) => {
      const o = [r.a.id, r.b.id, Math.round(Math.max(0, limitOf(r) - Rope.length(r.g)) * 100) / 100, r.heavy ? 1 : 0];
      for (const q of r.g.pts) o.push(r3(q.x), r3(q.y));
      return o;
    });
  }

  // 밧줄 아이템: 줄마다 남은 시간 (0.1초, ropeSnap과 같은 순서. 늘 묶인 줄이면 -1) · 상자마다 남은 밧줄 수 · 열린 문 (비트)
  function ropeTimes(w) { return w.ropes.map((r) => (isFinite(r.t) ? Math.max(0, Math.round(r.t * 10) / 10) : -1)); }
  function boxSnap(w) { return w.boxes.map((b) => Math.max(0, P.BOX_N - b.out)); }
  function doorMask(w) { let m = 0; for (let i = 0; i < w.doors.length && i < 30; i++) if (w.doors[i].open) m |= 1 << i; return m; }
  function plateSnap(w) { return w.doors.map((d) => d.n); }

  // 층별 위험(hazards.js)에 이 파일의 규칙을 넘겨줌
  const HZ = Haz ? Haz.bind({ P, D, T, solid, stand, fits, faint, lampR, Rope }) : null;

  return { P, D, DEFAULTS, TUNE, T, HZ, tune, tuneReset, jumpInfo, makeResult, parseCave, tileAt, solid, thin, stand, fits, support, createWorld, addPlayer, removePlayer, getPlayer, respawn, place, moveTo, setInput, pressJump, step, snapshot, ropeSnap, jarMask, keyMask, resetFloor, resetRun, lampR, limitOf, supportRope, waist,
    gemMask, gemProg, looseSnap, rockSnap, gemTotal, mult, reach,
    useRope, tieTarget, untie, untieAll, chains, roomAt, zoneAt, joinNear, rejoin, canRejoin, rescueTo, failFloor, ropeTimes, boxSnap, doorMask, plateSnap, setDoor, shutDoors,
    quakeGap, spawnQuake,
    TOOLS, TOOL_CODE, setTool, toolDown, toolUp, digTarget, crackOf, setCrack, breakCrack, crackSnap, gemSeen, hiddenNear, coverOf, domeY, zoneRate, fallAt, landRow, los };
});
