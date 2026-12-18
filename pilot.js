// 봇 두 가지. 둘 다 사람처럼 스틱과 점프 버튼만 써요 (sim.js의 setInput · pressJump).
// - 길잡이 봇: 정해진 길을 따라 동굴을 가 보는 봇. tools/check.js가 시험 동굴을 끝까지 갈 수 있는지 볼 때 쓰고,
//   큰 화면의 '시범 봇'으로 넣으면 길을 어떻게 가는지 보여 줘요.
// - 따라오는 봇 (밧줄 동굴): 줄로 이어진 앞사람이 지나간 자취를 따라와요. 혼자서도 밧줄을 시험해 볼 수 있게.
// 8단계의 봇 동료와 5단계의 자동 검사는 이걸 바탕으로 넓혀 갈 예정이에요.
'use strict';
const S = require('./sim.js');
const Rope = require('./rope.js');
const Plan = require('./caveplan.js');

// 시험 동굴(testcave.js)을 출발에서 깃발까지 가는 길. 한 줄이 동작 하나:
//   ['walk', x, y?]    x까지 걸어감 (1m 턱과 같은 높이의 틈은 알아서 뜀. 낮은 데로는 그냥 내려섬). y: 도착 높이 (길 찾기가 만든 길에만, 길로 돌아갈 때 씀)
//   ['hop', 방향, y]   그 방향으로 뛰어서 높이 y인 곳에 내려섬
//   ['climb', y]       사다리를 타고 발 높이가 y가 될 때까지 오르내림
//   ['grab']           제자리에서 뛰어 머리 위 사다리를 잡음
//   ['off', 방향, y]   사다리에서 그 방향으로 뛰어 높이 y인 곳에 내려섬
//   ['wait', 초]
//   ['drop', 방향]     그 방향으로 걸어 끝에서 떨어짐 (줄에 매달리거나 바닥에 닿으면 끝)
const TEST_ROUTE = [
  // 걷기와 점프: 계단 → 2m 틈 → 3m 틈 → 2m 턱은 사다리로
  ['walk', 33.4], ['climb', 5], ['walk', 37.5], ['climb', 17],
  // 발판과 사다리: 발판 → 낮은 굴 → 천장이 낮은 길
  ['walk', 33.4], ['hop', -1, 16], ['walk', 20.5], ['walk', 2.5], ['climb', 24],
  // 낙하 시험장: 돌기둥을 건너뛰고 2m를 내려섬 → 매달린 사다리 → 벽 넘기
  ['walk', 6.5], ['hop', 1, 25], ['walk', 10.5], ['hop', 1, 26], ['walk', 14.5], ['hop', 1, 27], ['walk', 18.5], ['hop', 1, 28],
  ['walk', 25.5], ['grab'], ['climb', 23.9], ['off', 1, 24], ['walk', 29.5], ['climb', 30], ['walk', 37.5], ['climb', 38],
  // 마지막 코스
  ['walk', 33.4], ['hop', -1, 36], ['walk', 30.4], ['hop', -1, 35], ['walk', 26.4], ['hop', -1, 34],
  ['walk', 22.3], ['hop', -1, 35], ['walk', 18.3], ['hop', -1, 36], ['walk', 14.3], ['hop', -1, 37], ['walk', 3.5],
];

// 밧줄 동굴(ropecave.js): 구덩이에 일부러 떨어져 줄에 매달렸다가 옆 사다리를 잡고 내려가서, 사다리로 올라가 끝까지
const ROPE_ROUTE = [
  ['walk', 12.5], ['drop', 1], ['climb', 16], ['walk', 18.5], ['climb', 9],
  ['walk', 27.5], ['climb', 6], ['walk', 30.6], ['hop', 1, 5], ['walk', 33.5], ['walk', 43.5], ['climb', 13], ['walk', 23.5],
];

// 1층 수정 동굴(floor1.js, 5단계에서 다시 그림): 보석을 캐며 내려가다 밧줄 방에서 짝을 지어 건너고, 둘이 누르는 문을 열고, 승강기까지.
//   ['mine']           손이 닿는 보석을 다 캘 때까지 기다림 (큰 보석은 동료와 같이. 혼자면 8초 뒤 포기)
//   ['room', 방 번호]  밧줄 방 (아래 '밧줄 방' 설명). 구덩이는 안의 열쇠 수정을 누가 이미 가져갔으면 건너뜀
//   ['key', 열쇠 번호]  그 열쇠 수정까지 걸어감 (누가 이미 가져갔으면 건너뜀)
//   ['door', 문, n]    둘이 누르는 문의 발판에 섬. 같이 밟아 줄 동료가 없으면 뒤의 n개 동작(문 안의 보석)을 건너뜀
// 무작위 동굴(6단계)은 caveplan.js가 길을 만들고 두 가지를 더 씀:
//   ['need', 열쇠, n, 구덩이]  열쇠 수정을 가지러 가는 곁길 n개 (아래 needStep)
//   ['gems', [보석들], n, 산소] 보석을 들렀다 오는 곁길 n개. 다 캤거나 내 산소가 그 숫자보다 적으면 건너뜀
// 도구(7단계)를 든 봇의 길에는 두 가지가 더 있음:
//   ['dig', 덩어리]    곡괭이로 그 금 간 바위를 부술 때까지 쪼음 (누가 이미 부쉈으면 건너뜀)
//   ['deep', 산소]     짙은 독가스로 들어가기 전: 산소 + 산소 주머니가 그만큼 없으면 주머니 없이 가는 길로 다시 찾음
const FLOOR1_ROUTE = [
  // 1구간 (바닥 8): 1m 턱 옆 보석 → 다락(사다리) 보석 · 항아리 → 밧줄 방 1 (내려가기)
  ['walk', 12.5], ['mine'], ['walk', 14.5], ['climb', 4], ['walk', 19.5], ['mine'], ['walk', 21.5],
  ['walk', 14.5], ['climb', 8], ['walk', 25.5], ['room', 0],
  // 2구간 (바닥 14): 산소 구역 → 구덩이 열쇠 (줄로 내려가 가져와야 왼쪽 쇠창살이 열림) → 구덩이를 뛰어 건너 왼쪽 → 사다리
  ['walk', 24.5], ['walk', 18.5], ['room', 1], ['walk', 3.5], ['climb', 24],
  // 3구간 (바닥 24): 밧줄 방 2 (틈 건너기) → 건너편 (바닥 27) 산소 구역 → 둘이 누르는 문 → 보물방 보석 셋 → 사다리
  ['walk', 10.5], ['room', 2],
  ['walk', 25.5], ['door', 1, 6], ['walk', 34.5], ['mine'], ['walk', 36.5], ['mine'], ['walk', 38.2], ['mine'], ['walk', 30.5], ['climb', 38],
  // 4구간 (바닥 38, 숨 가쁜 구역): 오른쪽 막다른 곳은 건너뜀 → 2m 턱(사다리) → 산소 구역 → 밧줄 방 3 (내려가기, 왼쪽으로)
  ['walk', 23.5], ['climb', 36], ['walk', 16.5], ['room', 3],
  // 5구간 (바닥 44): 산소 구역에서 가득 채우고 → 6구간 독가스 굴 (사다리 밑): 보석 → 끝의 열쇠 수정 (누가 이미 가져갔으면 건너뜀) → 사다리 → 쇠창살 지나 승강기
  ['walk', 12.5], ['walk', 15.5], ['climb', 48], ['walk', 8.5], ['mine'], ['key', 1], ['walk', 15.5], ['climb', 44], ['walk', 33.0],
];

const OP_LIMIT = 12; // 동작 하나가 이만큼 걸리면 막힌 것으로 봄

function createPilot(route, opts) {
  return { route: route || TEST_ROUTE, i: 0, t: 0, phase: 0, done: false, failed: null, loop: !!(opts && opts.loop), rest: 0, runs: 0 };
}
function next(b) { b.i++; b.t = 0; b.phase = 0; b.rm = null; b.dm = null; if (b.p) b.p.want = -1; if (b.i >= b.route.length) b.done = true; }
function fail(b, p, why) { b.failed = `${b.i + 1}번째 동작 ${JSON.stringify(b.route[b.i])}에서 ${why} (x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)})`; }

// 한 번 계산할 때마다 부름. 스틱을 정하고 필요하면 점프를 누름
function drive(w, p, b, h) {
  const c = w.cave;
  p.botI = b.done ? 1e9 : b.i; p.botB = b; p.botR = b.route; // (길에서 몇 번째 동작인지 · 그 길: 동료 봇이 뒤에 오는지 볼 때 씀)
  // (8단계) 방금 1.5m 넘게 떨어져 내려섬 (딛거나 사다리를 잡고 있던 마지막 높이에서): 걷기 동작이 길에서 밀려났는지 볼 때 씀
  b.fell = p.ground && b.gy != null && p.y - b.gy > 1.5; if (p.ground || p.climb) b.gy = p.y;
  if (b.loop && (b.done || b.failed)) { // 시범 봇: 끝났거나 막혔으면 잠깐 쉬고 처음부터
    S.setInput(p, 0, 0);
    b.rest += h;
    if (b.rest > (b.failed ? 1.5 : 4)) { S.respawn(w, p); b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rest = 0; b.runs++; }
    return;
  }
  if (p.stun > 0 || p.dead) { S.setInput(p, 0, 0); b.down = true; return; } // 기절: 동료가 일으켜 줄 때까지 기다림 (그 시간은 세지 않음)
  useTools(w, p, b, h);
  if (b.down) { // 일어남: 떨어져서 길에서 벗어났을 수 있으니 길 찾기로 돌아감 (밧줄 방 안 · 문 앞은 그 동작이 알아서)
    b.down = false;
    const op0 = b.route[b.i];
    if (!b.loop && c.lift && p.ground && !b.done && !(op0 && (op0[0] === 'room' || op0[0] === 'door'))) backOnTrack(w, p, b);
  }
  if (b.lost) { // 사다리 위에서 길로 돌아가야 함: 땅에 설 때까지 가던 쪽으로 (rejoin)
    if (p.ground) { const at = b.lost.at; b.lost = null; rejoin(w, p, b, at); }
    else if (p.climb && (b.lost.t += h) < 8) { S.setInput(p, 0, b.lost.dir); return; }
    else b.lost = null;
  }
  if (p.hzFell && (p.ground || p.climb)) { // (8단계) 무너지는 바닥이 꺼지거나 박쥐에 밀려 길에서 떨어짐 (기절은 안 함): 길 찾기로 돌아감
    p.hzFell = false;
    const op0 = b.route[b.i];
    if (!b.loop && c.lift && p.ground && !b.done && !b.save && !(op0 && (op0[0] === 'room' || op0[0] === 'door'))) backOnTrack(w, p, b);
  }
  if (b.save) { // 구하러 가는 중: 막혔거나, 동료가 일어났거나 죽었으면 원래 길로
    const q = w.players.find((x) => x.id === b.save.q);
    if (b.failed || b.done || !q || q.dead || !(q.stun > 0)) endSave(w, p, b);
  } else if (!b.loop && c.lift) startSave(w, p, b, h);               // 멀리 쓰러진 동료가 있으면 길을 찾아 일으키러 감
  if (b.done || b.failed) { // 다 왔으면 (승강기 안) 기다리다가, 가까이 쓰러진 동료가 있으면 일으키러 갔다가 다시 승강기로
    let tx = p.ground ? rescueX(w, p) : null;
    if (tx == null && b.done && c.lift && p.ground && !p.inLift && Math.abs(p.y - c.lift.y) < 0.5) tx = (c.lift.x0 + c.lift.x1) / 2;
    S.setInput(p, tx != null && Math.abs(tx - p.x) > 0.3 ? toward(tx - p.x) : 0, 0); return;
  }
  let op = b.route[b.i];
  p.isBot = true; b.p = p;
  if (toolReplan(w, p, b, op)) op = b.route[b.i];
  if (op[0] === 'key') { // 열쇠 수정을 가지러 감. 누가 이미 가져갔으면 건너뜀
    const k = c.keys && c.keys[op[1]];
    if (!k || !w.keys[op[1]] || w.keys[op[1]].taken) { S.setInput(p, 0, 0); return next(b); }
    op = ['walk', k.x];
  }
  if (op[0] === 'save') return saveStep(w, p, b, h, op);
  if (op[0] === 'rejoin') { b.route = b.back || b.route; b.back = null; b.i = op[1] - 1; return next(b); } // 원래 길로 돌아옴
  if (op[0] === 'replan') { b.route = b.back || b.route; b.back = null; S.setInput(p, 0, 0); return rejoin(w, p, b, op[1]); } // 열쇠를 줍고 나서 다시 길 찾기
  if (op[0] === 'need') return needStep(w, p, b, h, op);
  if (op[0] === 'gems') { // 곁길의 보석들: 다 캤거나, 갔다 와서 다음 산소 구역까지 갈 산소(op[3])가 모자라면 곁길(n개)을 건너뜀
    const left = (op[1] || []).some((gi) => w.gems && w.gems[gi] && !w.gems[gi].taken);
    if (!left || (op[3] && airOf(p) < op[3])) b.i += op[2] || 0;
    S.setInput(p, 0, 0); return next(b);
  }
  // (밧줄 아이템) 지나가다 누가 묶었는데 그 사람이 매달렸거나 떨어지는 중이면 버텨 줌
  if (op[0] !== 'room' && holdFor(p)) { S.setInput(p, 0, 0); return; }
  if (op[0] === 'deep') { // (짙은 독가스를 지나는 동안은 주머니를 내 몫으로 아껴 둠: useTools)
    // (주머니는 곁 2m 동료와 나눠 쓰게 되니까, 곁에 산소가 모자란 동료가 있으면 그만큼 더 있어야 함)
    const share = w.players.reduce((s, q) => (q !== p && !q.dead && !q.away && Math.hypot(q.x - p.x, q.y - p.y) <= S.P.BAG_R + 1 ? s + (S.P.O2_MAX - q.o2) : s), 0);
    if (p.tool === 'bag' && airOf(p) >= op[1] + share) { b.keep = { t: 30, inside: false }; return next(b); }
    S.setInput(p, 0, 0); return replan(w, p, b, boardOf(w));
  }
  if (op[0] === 'dig') return digStep(w, p, b, h, op);
  if (op[0] === 'room') return roomStep(w, p, b, h);
  if (op[0] === 'door') return doorStep(w, p, b, h);
  // 걷거나 기다리는 중이면: 떨어지는 돌을 피하고, 가까이 쓰러진 동료가 있으면 가서 일으켜 줌 (그 시간은 세지 않음)
  if (p.ground && (op[0] === 'walk' || op[0] === 'mine' || op[0] === 'wait')) {
    if (dodgeStep(w, p, b)) return;
    const tx = rescueX(w, p); if (tx != null) { S.setInput(p, toward(tx - p.x), 0); return; }
  }
  b.t += h;
  if (b.t > OP_LIMIT) return fail(b, p, '막힘');
  let ix = 0, iy = 0;
  if (op[0] === 'mine') { // 손이 닿는 보석을 다 캘 때까지 (큰 보석을 혼자 붙잡고 있으면 8초 뒤 포기)
    if (!w.gems || !w.gems.some((g) => !g.taken && g.seen !== false && S.reach(p, g)) || b.t > 8) { S.setInput(p, 0, 0); return next(b); }
    S.setInput(p, 0, 0); return;
  }
  if (op[0] === 'walk') {
    const dx = op[1] - p.x;
    // (8단계) 걷다가 떨어져 가려는 바닥보다 1.5m 넘게 아래로 내려섬: 걸어서는 못 돌아감 (돌을 피하다 밀려서 턱 아래로 떨어짐 등) → 길 찾기로 돌아감
    //   (층계를 올라가는 걷기는 목표가 몇 m 위일 수 있어서, 높이만 보지 않고 방금 떨어졌을 때만)
    if (b.fell && op[2] != null && p.y > op[2] + 1.5 && c.lift && !b.loop) { S.setInput(p, 0, 0); return backOnTrack(w, p, b); }
    if (Math.abs(dx) < 0.12 && p.ground) {
      // (8단계) 다 왔는데 내려섰어야 할 바닥보다 1.5m 넘게 위: 뚫려 있던 무너지는 바닥이 그새 다시 생김.
      //   그 바닥 위면 다시 꺼질 때까지 기다렸다 내려가고, 아니면 길 찾기로 (안 그러면 다음 걷기가 엉뚱한 턱에서 떨어짐)
      if (op[2] != null && p.y < op[2] - 1.5 && c.lift && !b.loop) {
        if (S.HZ && S.HZ.onCrumble(w, p)) { b.t -= h; S.setInput(p, 0, 0); return; }
        S.setInput(p, 0, 0); return backOnTrack(w, p, b);
      }
      S.setInput(p, 0, 0); return next(b);
    }
    // 뒤따라오는 동료가 줄 끝까지 처졌으면 잠깐 기다림 (팽팽한 줄을 끌고 턱을 뛰어오르다 뒤로 당겨지지 않게)
    const rb = p.rn, back = rb && rb.b;
    if (p.ground && back && !back.limp && !(back.stun > 0) && !back.away && (back.ground || back.climb) && Rope.length(rb.g) >= S.limitOf(rb) - 0.4) {
      // 뒷사람이 쓰러진 동료를 일으키러 반대쪽으로 가려 하면 줄을 늦춰 주러 그쪽으로 감 (서로 기다리며 멈추지 않게)
      const back2 = back.ix && Math.sign(back.ix) !== Math.sign(p.x - back.x) && w.players.some((q) => q.stun > 0 && !q.dead);
      b.t -= h; S.setInput(p, back2 ? toward(back.x - p.x) : 0, 0); return;
    }
    ix = dx > 0 ? 1 : -1; p.wdir = ix; // (가려는 쪽: 마주 오는 봇끼리 서로 기다리지 않게 crowded가 봄)
    const cr = S.HZ ? S.HZ.crumbleAhead(w, p, ix) : 0; // (8단계) 앞의 무너지는 바닥: 1 꺼졌거나 곧 꺼짐 → 다시 생길 때까지 기다림 · 2 금 갔지만 지금 건너면 됨 → 앞사람에 붙어 바로 건넘
    // (8단계) 숨이 모자라면 꺼진 바닥이 다시 생기길 기다리지 않고, 3칸 이하 틈이면 뛰어 건넘 (아래 '같은 높이의 틈' 뛰기. 앞에서 기다리는 봇 뒤에 서 있지도 않음. 기다리다 숨 가쁜 구역에서 쓰러지던 것)
    const gapJump = cr === 1 && p.o2 < 25 && S.HZ.crumbleGap(w, p, ix);
    if (p.ground && cr !== 2 && !gapJump && crowded(w, p, ix, op[1]) && !(S.HZ && S.HZ.onCrumble(w, p))) { b.t -= h; S.setInput(p, 0, 0); return; } // 같은 길을 가는 봇 바로 뒤면 조금 떨어져서 (돌 하나에 둘이 같이 맞지 않게)
    if (cr === 1 && !gapJump) { b.t -= h; S.setInput(p, 0, 0); return; }
    if (rockAhead(w, p, ix) && (p.ground || !overHole(c, p))) { // 앞에 돌이 떨어지는 중: 기다림 (사다리에서 막 옆으로 내려선 공중이면 멈추지 않음: 사다리 굴로 떨어짐)
      b.t -= h; S.setInput(p, S.HZ && S.HZ.onCrumble(w, p) ? -ix : 0, 0); return; // (8단계: 무너지는 바닥 위면 거기서 기다리지 않고 뒤로 물러나서)
    }
    if (Math.abs(dx) < 0.5) ix *= 0.6; // 다 와서는 천천히
    if (p.ground) {
      const row = Math.floor(p.y - 1e-6), fy = Math.round(p.y);
      const ahead = Math.floor(p.x + ix / Math.abs(ix) * (S.D.HW + 0.35));
      const dir = ix > 0 ? 1 : -1;
      let jump = 0; // 뛸 일: 1 = 1m 턱, 2 = 같은 높이의 틈
      // (목표 바로 옆에서 살짝 지나쳤을 때는 안 뜀: 같은 높이 목표면 옆 1m 턱으로 뛰어올랐다 내려오기를 되풀이함 — 8단계 시험에서 짙은 독가스 밑에서)
      if (S.solid(c, ahead, row) && !S.solid(c, ahead, row - 1) && !S.solid(c, Math.floor(p.x), row - 1) && (Math.abs(dx) > 0.45 || op[1] < p.y - 0.5)) jump = 1;
      else {
        const edge = Math.floor(p.x + dir * 0.08); // 몸 가운데가 끝에 다다랐을 때
        const back = Math.floor(p.x - dir * (S.D.HW - 0.02)); // 디디고 있는 쪽이 뒤여야 함 (앞쪽 발판에 막 올라서는 중이면 뛰지 않음)
        if (!S.stand(c, edge, fy, -1) && S.stand(c, back, fy, -1) && Math.abs(dx) > 1) {
          let far = false; for (let k = 1; k <= 3; k++) if (S.stand(c, edge + dir * k, fy, -1) && !S.solid(c, edge + dir * k, fy - 1)) far = true;
          if (far) jump = 2;
        }
      }
      // 뛰기 전에 뒤 줄이 넉넉한지 (뒷사람이 아직 구덩이 밑에 있는데 틈을 뛰면 줄에 당겨져 구덩이로 떨어짐)
      if (jump && back && !back.limp && !(back.stun > 0) && !back.away && Rope.length(rb.g) > S.limitOf(rb) - (jump === 2 ? 3.2 : 1.5)) { b.t -= h; S.setInput(p, 0, 0); return; }
      if (jump && rockAhead(w, p, dir, 4.5)) { b.t -= h; S.setInput(p, 0, 0); return; } // 뛰면 3m쯤 날아가니까 그 너머에 돌이 떨어지는 중이면 기다렸다가
      if (jump && p.shield) { b.t -= h; S.setInput(p, 0, 0); return; } // 방패를 들고는 천천히 걸어서 멀리 못 뜀: 돌이 다 떨어져 내릴 때까지
      if (jump) S.pressJump(p);
    }
  } else if (op[0] === 'hop') {
    ix = op[1];
    if (b.phase === 0) { if (p.ground) { S.pressJump(p); b.phase = 1; b.t0 = 0; } }
    else {
      b.t0 += h;
      if (p.ground && b.t0 > 0.15) {
        if (Math.abs(p.y - op[2]) < 0.05) { S.setInput(p, 0, 0); return next(b); }
        return fail(b, p, '뛰었는데 다른 데 떨어짐');
      }
    }
  } else if (op[0] === 'climb') {
    const dy = op[1] - p.y;
    const topOut = p.climb && dy < 0.06 && S.tileAt(c, p.lcx, op[1]) === S.T.LADDER && S.tileAt(c, p.lcx, op[1] - 1) !== S.T.LADDER; // 목표가 사다리 꼭대기면 올라설 때까지
    const botOut = p.climb && dy > -0.06 && Number.isInteger(op[1]) && S.solid(c, p.lcx, op[1]); // 목표가 사다리 밑 바닥이면 디딜 때까지
    if ((Math.abs(dy) < 0.06 && !topOut && !botOut) || (b.phase === 1 && p.ground)) { S.setInput(p, 0, 0); return next(b); }
    iy = botOut ? 1 : dy > 0 ? 1 : -1;
    if (!p.climb && b.phase === 0 && p.ground) { // 사다리 옆에 비켜서 있으면 (돌을 피했거나, 곁길을 건너뛰었을 때) 가까운 사다리 앞으로
      const lx = ladderNear(c, p, dy > 0);
      if (lx != null && Math.abs(lx - p.x) > 0.25) { S.setInput(p, toward(lx - p.x) || Math.sign(lx - p.x) * 0.4, 0); return; }
      // 사다리 굴로 돌이 떨어지는 중이거나 곧 떨어짐: 사다리를 타면 못 비키니까 다 떨어질 때까지 기다림
      const lo = Math.min(op[1], p.y) - S.D.HT;
      // (방패 빛막 밑이어도 기다림: 사다리를 타면 방패 든 사람도 방패를 내리고, 내려가면 빛막 밖이라. 8단계 원정 시험에서 둘이 같이 맞음)
      const rk = (w.rocks || []).filter((r) => Math.abs(r.x - p.x) < S.P.ROCK_W / 2 + S.D.HW + 0.2 && r.land > lo && r.y < Math.max(op[1], p.y));
      // (단, 내려가는 길이고 돌이 모두 이 높이(사다리 위)에 멈추면 기다리지 않고 바로 내려가서 피함: 사다리 앞에서 기다리면 그 돌 밑이라 맞음)
      if (rk.length && !(dy > 0 && rk.every((r) => r.land <= p.y + 0.05))) { b.t -= h; S.setInput(p, 0, 0); return; }
    }
    if (p.climb) b.phase = 1;
    else if (b.t > 1.5 && b.phase === 0) return fail(b, p, '사다리를 못 잡음');
  } else if (op[0] === 'grab') {
    iy = -1;
    if (p.climb) { S.setInput(p, 0, 0); return next(b); }
    if (p.ground && b.phase === 0) { S.pressJump(p); b.phase = 1; }
    else if (p.ground && b.t > 1) return fail(b, p, '사다리를 못 잡음');
  } else if (op[0] === 'off') {
    ix = op[1];
    if (b.phase === 0) { if (p.climb) { S.setInput(p, ix, 0); S.pressJump(p); b.phase = 1; b.t0 = 0; } else return fail(b, p, '사다리에 없음'); }
    else {
      b.t0 += h;
      if (p.ground && b.t0 > 0.15) {
        if (Math.abs(p.y - op[2]) < 0.05) { S.setInput(p, 0, 0); return next(b); }
        return fail(b, p, '뛰었는데 다른 데 떨어짐');
      }
    }
  } else if (op[0] === 'wait') {
    if (b.t >= op[1]) return next(b);
  } else if (op[0] === 'drop') {
    if (b.phase === 0) { ix = op[1]; if (!p.ground && !p.climb) b.phase = 1; }
    else if (p.hang || p.ground) { S.setInput(p, 0, 0); return next(b); }
  }
  S.setInput(p, ix, iy);
}

// ---------- 밧줄 방 · 둘이 누르는 문 (5단계) ----------
// 밧줄 방: 위에서 둘이 짝을 지어 묶고, 끝에 더 가까운 사람이 먼저 내려감 (먼저 온 봇은 버티는 자리, 다음 사람은 끝 바로 앞에 섬).
//   먼저 내려간 사람이 아래 바닥(선반 · 건너편)에 서서 받쳐 주면, 위에 남은 사람은 그 사람과 묶여 멀리 뛰어내리고 줄을 타고 올라섬.
//   다 건넌 봇 하나는 뒤에 올 동료(그 방 위 높이에 아직 있는 사람)가 있으면 아래 바닥에서 기다렸다가 받쳐 줌. 사람과 짝이어도 같은 규칙.
//   묶인 채 건너는 짝이 있으면 다른 사람은 끝에서 5.6m 뒤(묶이는 거리 밖)에서 기다림
// 구덩이 열쇠: 짝(봇 · 사람)과 묶여 끝에 가까운 쪽이 내려가 열쇠 수정을 줍고 줄을 타고 올라옴. 열쇠를 누가 이미 가져갔으면 건너뜀 (안 가져가면 쇠창살이 안 열려서 꼭 해야 함)
// 둘이 누르는 문: 비어 있는 발판에 가서 섬. 같이 밟아 줄 동료가 없으면 문 안의 보석은 건너뜀
const able = (q) => !q.dead && !(q.stun > 0) && !q.away;
const partnerOf = (p) => (p.rp ? p.rp.a : p.rn ? p.rn.b : null);
const isTied = (p) => !!(p.rp || p.rn);
// 그 방 안에 아직 아무도 안 가져간 열쇠 수정이 있음
const keysIn = (w, R) => !!w.cave.keys && w.cave.keys.some((k, i) => w.keys[i] && !w.keys[i].taken && k.x >= R.x0 && k.x <= R.x1 && k.y - 0.5 >= R.y0 && k.y - 0.5 <= R.y1);
function roomInfo(w, i) { const r = w.cave.rooms && w.cave.rooms[i]; return r && r.bot ? Object.assign({ i, kind: r.kind, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }, r.bot) : null; }
const inRect = (R, q) => q.x >= R.x0 && q.x <= R.x1 && q.y - 0.45 >= R.y0 && q.y - 0.45 <= R.y1;
const onTop = (R, q) => q.ground && Math.abs(q.y - R.top) < 0.05 && inRect(R, q) && (q.x - R.edge) * R.dir < 0.35;
const onLow = (R, q) => q.ground && Math.abs(q.y - R.low) < 0.05 && inRect(R, q);
const airborne = (q) => !q.ground && !q.climb;
// 밧줄 방 안인데 위 바닥 · 아래 바닥(선반 · 건너편 · 구덩이 밑) · 나가는 자리 · 굴 바닥 어느 높이도 아님
const lostIn = (R, q) => inRect(R, q) && [R.top, R.low, R.bottom, R.out && R.out[1]].every((y) => y == null || Math.abs(q.y - y) > 0.6);
// 아직 이 방을 안 건넌 동료가 있음 (그 방 위 바닥 높이 이상에 있는 사람)
//  봇끼리는 같은 길을 따라가니까 높이 대신 길에서 몇 번째 동작인지로 봄 (곁길로 그 방보다 아래에 다녀오는 중일 수 있어서)
// (봇은 남은 길에 이 방이 있는지로 봄: 도구를 든 봇은 길이 달라서 몇 번째 동작인지로는 못 견줌)
const behindOf = (R, me, q) => (q.isBot && q.botB ? comesTo(q.botB, R, q) : q.y <= R.top + 0.5);
// 봇 b가 앞으로 밧줄 방 R을 지나가는지 (지금 그 방 동작이면 아직 위에 있을 때만). 돌아가는 길 · 구하러 가는 길이면 원래 길에서
function comesTo(b, R, q) {
  if (b.done || b.failed) return false;
  const look = (route, from) => { for (let i = Math.max(0, from); i < route.length; i++) if (route[i][0] === 'room' && route[i][1] === R.i) return i; return -1; };
  const k = look(b.route, b.i);
  if (k === b.i) return q.y <= R.top + 0.5;
  if (k > b.i) return true;
  const last = b.route[b.route.length - 1];
  if (b.back && last && (last[0] === 'rejoin' || last[0] === 'replan') && look(b.back, last[1] - 2) >= 0) return true;
  return !!(b.save && look(b.save.route, b.save.i) >= 0);
}
const behind = (w, R, me) => w.players.some((q) => q !== me && !q.dead && !q.away && behindOf(R, me, q));
// 지나가다 묶인 봇: 묶인 동료가 매달렸거나 공중에 있으면 버텨 줌
function holdFor(p) { const m = partnerOf(p); return !!m && (p.ground || p.climb) && (m.hang || (airborne(m) && m.y > p.y - 0.5)); }
// 봇끼리 나눠 맡은 자리 (버티는 자리 · 뛰어내리는 차례 · 발판). 나간 사람이 맡았던 것은 지움
function claimsOf(w) {
  const cl = w.botClaims || (w.botClaims = new Map());
  for (const [k, id] of cl) if (!w.players.some((q) => q.id === id)) cl.delete(k);
  return cl;
}
function roomStep(w, p, b, h) {
  const R = roomInfo(w, b.route[b.i][1]);
  claimsOf(w);
  if (!R) { b.rm = null; return next(b); }
  const s = b.rm || (b.rm = { st: 'enter', t: 0, wait: 0 });
  const c = w.cave, d = R.dir, mate = partnerOf(p);
  const anchorX = R.edge - d * 0.6, goX = R.edge - d * 0.25, queueX = Math.max(R.x0 + 0.6, Math.min(R.x1 - 0.6, R.edge - d * 6));
  const bi = c.boxes ? c.boxes.findIndex((x) => x.room === R.i) : -1, box = bi >= 0 ? c.boxes[bi] : null;
  const boxLeft = box && w.boxes ? S.P.BOX_N - w.boxes[bi].out : 0;
  const go = (st) => { s.st = st; s.t = 0; };
  const stand = () => S.setInput(p, 0, 0);
  const walk = (x, k) => { const dx = x - p.x; S.setInput(p, Math.abs(dx) < 0.12 ? 0 : Math.sign(dx) * (Math.abs(dx) < 0.6 ? 0.4 : (k || 1)), 0); return Math.abs(dx) < 0.15; };
  const leave = () => { b.rm = null; if (isTied(p)) S.untieAll(w, p, 'self'); const cl = w.botClaims; if (cl && cl.get('room' + R.i) === p.id) cl.delete('room' + R.i); next(b); };
  s.t += h;
  if (p.stun > 0 || p.dead) { stand(); return; }
  // 방 안의 엉뚱한 바닥에 떨어짐 (틈 밑 구덩이 등. 쓰러진 짝에 끌려 떨어졌을 때): 길 찾기로 원래 길에 돌아가서 이 방을 처음부터
  s.lost = p.ground && !p.climb && !isTied(p) && lostIn(R, p) ? (s.lost || 0) + h : 0;
  if (s.lost > 0.6) { b.rm = null; const cl = w.botClaims; if (cl) for (const [k, id] of cl) if (id === p.id) cl.delete(k); rejoin(w, p, b, b.i); return; }
  // 짝과 묶였지만 아직 둘 다 위 바닥에 서 있는데(내려가기 전) 가까이 쓰러진 동료가 있거나, 25초 넘게 그대로면: 줄을 풀고 처음부터
  if (mate && (s.st === 'paired' || s.st === 'go') && p.ground && mate.ground && !mate.hang && (rescueX(w, p) != null || s.t > 25)) { S.untieAll(w, p, 'self'); return go('enter'); }
  // 줄에 안 묶였고 땅에 섰으면: 떨어지는 돌 피하기, 가까이 쓰러진 동료 일으키기
  if (p.ground && (!mate || !able(mate))) {
    const esc = dodge(w, p); if (esc) { S.setInput(p, esc, 0); return; }
    const tx = rescueX(w, p); if (tx != null) { S.setInput(p, toward(tx - p.x), 0); return; }
  }
  const pit = R.kind === 'pit';
  if (pit && s.st === 'enter' && !mate && !keysIn(w, R)) { b.rm = null; return next(b); } // 열쇠를 누가 이미 가져감: 건너뜀
  // (8단계) 숨 가쁜 · 뜨거운 구역 안에서 짝을 기다리다 산소가 산소 구역까지 갈 만큼만 남으면: 산소부터 채우고 이 방으로 돌아옴
  if (s.st === 'enter' && !mate && p.zone && airBack(w, p, b)) { const cl = w.botClaims; if (cl && cl.get('room' + R.i) === p.id) cl.delete('room' + R.i); return; }
  // 묶인 채 건너는 중인 짝 (나 말고): 그 방 안에서 묶인 사람이 위에 있거나 공중에 있음
  const crossing = w.players.some((q) => q !== p && q !== mate && isTied(q) && inRect(R, q) && !(onLow(R, q) && onLow(R, partnerOf(q))));
  const catcher = () => w.players.find((q) => q !== p && able(q) && onLow(R, q) && !(isTied(q) && partnerOf(q) !== p && !onLow(R, partnerOf(q))));
  switch (s.st) {
    case 'enter': { // 상자에서 밧줄을 집고, 받쳐 줄 사람이 아래에 있으면 뛰어내릴 준비, 아니면 짝 짓기
      if (mate) return go('paired');
      if (p.coil < 0 && boxLeft > 0 && !onLow(R, p) && Math.abs(box.y - p.y) < 0.5) { walk(box.x); return; }
      // 아래에서 받쳐 줄 사람이 있어도, 위에 아직 같이 건널 동료가 바로 옆(묶이는 거리 안)에 있으면 그 동료와 처음처럼 짝을 지음
      //  (내가 묶으려 할 때 받쳐 줄 사람보다 옆 동료가 더 가까워서 엉뚱한 사람과 묶이지 않게. 위 바닥이 짧은 방 조각)
      const shortTop = Math.abs(goX - queueX) < S.P.TIE_R + 0.3; // 기다리는 자리가 묶이는 거리 안 (위 바닥이 짧음)
      const nearTop = shortTop && w.players.some((q) => q !== p && able(q) && onTop(R, q) && !isTied(q) && Math.abs(q.x - p.x) < S.P.TIE_R + 0.5);
      if (!pit && catcher() && !crossing && !nearTop) return go('jump');
      if (crossing) { walk(queueX); return; }
      // 첫 짝: 버티는 자리가 비었으면 거기, 누가 섰으면 끝 바로 앞
      const claims = w.botClaims || (w.botClaims = new Map()), key = 'room' + R.i;
      const owner = claims.get(key), ownerP = owner != null && w.players.find((q) => q.id === owner);
      if (owner != null && (!ownerP || !able(ownerP) || ownerP.y > R.top + 0.5 || (ownerP.want !== R.i && !isTied(ownerP)))) claims.delete(key); // (버티는 자리를 맡은 봇이 떠났거나 쓰러짐)
      const taken = (claims.has(key) && claims.get(key) !== p.id) || w.players.some((q) => q !== p && !q.isBot && able(q) && onTop(R, q) && Math.abs(q.x - anchorX) < 0.45);
      if (!taken) claims.set(key, p.id);
      const spot = taken ? goX : anchorX;
      if (!walk(spot, 0.8)) return;
      s.wait += h;
      p.want = R.i; // (다른 봇이 짝으로 고를 수 있게: 이 방을 건너려고 기다리는 중)
      const cand = w.players.find((q) => q !== p && able(q) && onTop(R, q) && !isTied(q) && Math.abs(q.x - p.x) < 2.6 && (q.isBot ? q.want === R.i : true));
      if (cand && p.coil >= 0 && (cand.coil < 0 || w.players.indexOf(p) < w.players.indexOf(cand))) S.useRope(w, p);
      // 같이 건널 동료가 올 수 없음 (모두 이 방보다 아래로 내려갔거나 나감. 내려간 길은 되돌아올 수 없음): 막힘 → 서버가 동료 곁으로 옮김
      s.lone = w.players.some((q) => q !== p && !q.dead && !q.away && (inRect(R, q) || behindOf(R, p, q))) ? 0 : (s.lone || 0) + h; // (쓰러진 동료도 셈: 일으키면 옴)
      if (s.lone > 6) { b.rm = null; return fail(b, p, '같이 건널 동료가 없음'); }
      return;
    }
    case 'paired': { // 묶임. 끝에 더 가까운 사람이 먼저 내려감
      if (!mate) return go('enter');
      if (!pit && onLow(R, mate) && able(mate)) return go('jump');
      if (airborne(mate) || mate.hang || mate.y > p.y + 0.5) return go('hold');
      const mine = (R.edge - p.x) * d, his = (R.edge - mate.x) * d;
      if (mine < his - 0.05 || (Math.abs(mine - his) <= 0.05 && w.players.indexOf(p) > w.players.indexOf(mate))) return go('go');
      // 짝이 사람이고 8초 동안 안 내려가면 내가 끝 앞으로 가서 먼저 내려감
      if (!mate.isBot && s.t > 8) { walk(R.edge - d * 0.2, 0.5); return; }
      if (Math.abs(p.x - anchorX) > 0.3 && (mate.x - anchorX) * d > -0.1) { walk(anchorX, 0.5); return; } // 버티는 자리로
      stand(); return;
    }
    case 'hold': { // 버티기. 줄이 다 풀렸는데 짝이 아직 매달려 있으면 끝 쪽으로 조금씩 내려 줌
      if (!mate) return go('enter');
      if (mate.stun > 0 && mate.y > p.y + 1) { // 짝이 아래에서 쓰러짐: 줄로 끌어올림
        if (s.t < 8) { S.setInput(p, -d * 0.6, 0); return; }
        stand(); return;
      }
      // 짝이 꼭대기 바로 밑에 매달렸는데 내가 끝에 붙어 서 있음 (쓰러져 끝까지 끌려갔다 일어남 등): 줄이 모서리에 걸려야 올라서니까 뒤로 물러남
      if (mate.hang && mate.y < p.y + 0.9 && p.ground && (p.x - anchorX) * d > 0.15) { S.setInput(p, -d * 0.5, 0); return; }
      if (onLow(R, mate) && able(mate) && !mate.hang) return pit ? stand() : go('jump');
      if (pit && onTop(R, mate) && able(mate) && s.t > 0.5) return leave();
      if (onTop(R, mate) && !mate.hang && s.t > 0.5) return go('paired');
      const r = p.rp || p.rn, L = r ? Rope.length(r.g) : 0;
      if ((mate.hang || mate.y > p.y + 1) && r && L >= S.limitOf(r) - 0.05 && (p.x - R.edge) * d < -0.38 && s.t > 0.8) { S.setInput(p, d * 0.3, 0); return; } // 줄이 다 풀렸는데 더 내려가야 함: 끝 쪽으로 조금씩
      stand(); return;
    }
    case 'go': { // 먼저 내려가기: 짝이 버티고 서 있으면 끝으로 걸어 나감
      if (!mate) return go('enter');
      if (!p.ground && !p.climb) return go('go2');
      if (airborne(mate) || mate.hang || mate.y > p.y + 0.5) return go('hold'); // (둘이 같이 먼저 가려다 짝이 먼저 내려감: 내가 버팀)
      if (mate.ground && able(mate) && Math.abs(mate.vx) < 0.6 && (!mate.isBot || Math.abs(mate.x - anchorX) < 0.4)) { S.setInput(p, d * 0.5, 0); return; }
      if (p.ground && (p.x - goX) * d < -0.1) { walk(goX, 0.5); return; } // 내가 버티는 자리에 서 있으면 끝 쪽으로 비켜 줌 (짝이 버티는 자리로 오게)
      stand(); return;
    }
    case 'go2': { // 매달려 내려가기 (틈은 흔들어 건너편으로)
      if (p.ground) {
        if (onLow(R, p)) return go(pit ? 'mine' : 'catch');
        if (onTop(R, p)) return go('paired');
        return go('done'); // 다른 데 내려섬 (굴 바닥 등)
      }
      if (s.t > 20) { S.setInput(p, 0, -1); return; } // 너무 오래 걸림: 줄을 타고 다시 올라감
      if (R.kind === 'gap') { S.setInput(p, Math.abs(p.vx) < 0.3 ? d : Math.sign(p.vx), p.y < R.low + 0.3 ? 1 : 0); return; }
      S.setInput(p, 0, 1); return;
    }
    case 'mine': { // 구덩이 바닥: 보석 자리를 차례로 → 줄 아래로 가서 타고 올라감
      const spots = R.mine || [];
      s.k = s.k || 0;
      if (s.k < spots.length) {
        if (!walk(spots[s.k], 0.6)) return;
        if (!w.gems.some((g) => !g.taken && g.seen !== false && S.reach(p, g)) || s.t > 5) { s.k++; s.t = 0; }
        return;
      }
      if (onTop(R, p)) return leave();
      // 끌어올려 줄 짝이 없음 (짝이 사망 · 나감 · 줄 시간이 끝남): 위에 사람이 있으면 묶어 주길 20초, 아니면 6초 기다리다 막힘 → 서버가 동료 곁으로 옮김
      if (!mate && p.ground && onLow(R, p)) {
        s.alone = (s.alone || 0) + h;
        const humanTop = w.players.some((q) => q !== p && !q.isBot && able(q) && onTop(R, q));
        if (s.alone > (humanTop ? 20 : 6)) { b.rm = null; return fail(b, p, '구덩이에서 끌어올려 줄 짝이 없음'); }
      } else s.alone = 0;
      if (p.ground && !p.hang && Math.abs(p.x - R.lowX) > 0.15 && s.t < 6) { walk(R.lowX, 0.6); return; }
      S.setInput(p, 0, -1); return;
    }
    case 'catch': { // 아래 바닥에서 받쳐 주기
      if (p.ground && Math.abs(p.x - R.lowX) > 0.35 && !(mate && (mate.hang || airborne(mate)))) { walk(R.lowX, 0.4); return; }
      if (!mate) return go(behind(w, R, p) ? 'done' : 'done');
      if (onLow(R, mate) && able(mate) && !mate.hang) return go('done');
      stand(); return;
    }
    case 'jump': { // 아래에서 받쳐 주는 사람과 묶여 멀리 뛰어내리기 (한 번에 한 사람. 나머지는 묶이는 거리 밖에서 기다림)
      const dropClaim = () => { const cl = w.botClaims; if (cl && cl.get('jump' + R.i) === p.id) cl.delete('jump' + R.i); };
      // 위에 남은 동료가 나와 묶었으면 (위 바닥이 짧아 옆 동료가 더 가까움) 그 동료와 처음 짝처럼 건넘
      if (mate && able(mate) && onTop(R, mate) && !onLow(R, mate)) { dropClaim(); return go('paired'); }
      const k = mate && onLow(R, mate) && able(mate) ? mate : catcher();
      if (!k) { if (mate && !onLow(R, mate)) S.untieAll(w, p, 'self'); return go('enter'); }
      const claims = w.botClaims || (w.botClaims = new Map()), key = 'jump' + R.i, who = claims.get(key), whoP = who != null && w.players.find((q) => q.id === who);
      if (whoP && whoP !== p && (!able(whoP) || !onTop(R, whoP) && whoP.ground)) claims.delete(key);
      if (claims.has(key) && claims.get(key) !== p.id) { if (mate) S.untieAll(w, p, 'self'); walk(queueX); return; }
      // 상자가 비었고 나는 밧줄이 없는데, 위에서 기다리는 다른 동료가 밧줄을 들고 있으면 그 동료가 먼저 (서로 기다리다 멈추지 않게)
      if (!mate && p.coil < 0 && boxLeft <= 0 && w.players.some((q) => q !== p && able(q) && onTop(R, q) && q.coil >= 0 && !isTied(q))) { dropClaim(); walk(queueX); return; }
      claims.set(key, p.id);
      if (mate !== k) {
        if (mate) { S.untieAll(w, p, 'self'); return; }
        if (p.coil < 0) { if (boxLeft > 0) walk(box.x); else walk(goX, 0.6); return; } // (상자가 비었으면 끝에서 기다림: 아래에서 밧줄을 든 동료가 묶어 줌)
        if (!walk(goX, 0.6)) return;
        const tg = S.tieTarget(w, p); // 묶으면 받쳐 줄 사람 대신 옆 동료와 묶일 것 같으면 그 동료와 짝을 지음
        if (tg && tg.q !== k && able(tg.q) && onTop(R, tg.q)) { dropClaim(); return go('enter'); }
        S.useRope(w, p); return;
      }
      if (!p.ground && !p.climb) return go('jump2');
      if (k.ground && able(k)) { S.setInput(p, d, 0); return; }
      stand(); return;
    }
    case 'jump2': { // 떨어지다 줄이 받치면 타고 올라섬
      if (p.ground) {
        if (onTop(R, p)) return go('jump');
        const cl = w.botClaims; if (cl && cl.get('jump' + R.i) === p.id) cl.delete('jump' + R.i);
        return go('done');
      }
      if (p.hang) { S.setInput(p, d * 0.3, -1); return; }
      S.setInput(p, d, 0); return;
    }
    case 'done': { // 다 건넘: 줄을 풀고, 뒤에 올 동료가 있으면 (봇 하나만) 아래 바닥에서 받쳐 주려고 기다림. 아니면 나가는 자리로
      if (mate && (onLow(R, mate) || !inRect(R, mate)) && !mate.hang) S.untieAll(w, p, 'self');
      if (mate && (mate.hang || airborne(mate))) { stand(); return; } // 누가 나와 묶여 뛰어내리는 중
      const keeper = w.players.find((q) => q.isBot && able(q) && onLow(R, q) && !(q.rp && q.rn));
      if (!pit && onLow(R, p) && behind(w, R, p) && keeper === p) {
        if (Math.abs(p.x - R.lowX) > 0.35) { walk(R.lowX, 0.4); return; }
        stand();
        // 내가 밧줄을 들고 있고 상자는 비었는데, 뛰어내릴 차례인 동료가 밧줄 없이 끝에서 기다리면 아래에서 묶어 줌
        const jw = w.botClaims && w.botClaims.get('jump' + R.i), J = jw != null && w.players.find((q) => q.id === jw);
        if (p.coil >= 0 && !mate && J && able(J) && onTop(R, J) && J.coil < 0 && !isTied(J) && boxLeft <= 0) { const tg = S.tieTarget(w, p); if (tg && tg.q === J) S.useRope(w, p); }
        return;
      }
      if (!R.out) return leave();
      const [ox, oy] = R.out;
      if (Math.abs(p.x - ox) < 0.3 && Math.abs(p.y - oy) < 0.6 && p.ground) return leave();
      if (p.ground && !mate) { const esc = dodge(w, p); if (esc) { S.setInput(p, esc, 0); return; } }
      walk(ox); return;
    }
  }
}
function doorStep(w, p, b, h) {
  const op = b.route[b.i], di = op[1], c = w.cave, D = c.doors && c.doors[di];
  const claims = claimsOf(w);
  const done = (skip) => { for (const [k, id] of claims) if (id === p.id) claims.delete(k); b.dm = null; if (skip) b.i += op[2] || 0; next(b); };
  if (!D || !w.doors[di] || w.doors[di].open) return done(false);
  const s = b.dm || (b.dm = { plate: -1, wait: 0 });
  if (p.stun > 0) { S.setInput(p, 0, 0); return; }
  if (p.ground) { const esc = dodge(w, p); if (esc) { S.setInput(p, esc, 0); return; } const tx = rescueX(w, p); if (tx != null) { S.setInput(p, toward(tx - p.x), 0); return; } }
  const busy = (k) => w.players.some((q) => q !== p && !q.isBot && !q.dead && q.ground && Math.abs(q.x - c.plates[k].x) < 0.65 && Math.abs(q.y - c.plates[k].y) < 0.05); // (사람이 서 있는 발판. 봇끼리는 claims로 나눔)
  if (s.plate < 0 || busy(s.plate)) {
    const free = D.plates.filter((k) => (!claims.has(k) || claims.get(k) === p.id) && !busy(k)).sort((a, z) => Math.abs(c.plates[a].x - p.x) - Math.abs(c.plates[z].x - p.x));
    if (!free.length) return done(true);
    if (s.plate >= 0 && claims.get(s.plate) === p.id) claims.delete(s.plate);
    s.plate = free[0]; claims.set(s.plate, p.id);
  }
  const pl = c.plates[s.plate], dx = pl.x - p.x;
  if (Math.abs(dx) > 0.2) { S.setInput(p, toward(dx) || Math.sign(dx) * 0.4, 0); return; }
  S.setInput(p, 0, 0);
  s.wait += h;
  const others = w.players.some((q) => q !== p && able(q) && Math.abs(q.y - p.y) < 4 && Math.abs(q.x - p.x) < 14);
  if (s.wait > (others ? 12 : 2.5)) done(true); // 같이 밟을 사람이 안 옴: 문 안은 건너뜀
}

// 열쇠 수정 곁길 (6단계 무작위 동굴): ['need', 열쇠, n, 구덩이]
//   누가 이미 가져갔으면 곁길 n개를 건너뜀. 구덩이(짝이 필요)는 모두 감. 아니면 봇 하나만 가지러 가고 (먼저 온 봇),
//   나머지는 여기서 기다렸다가 열쇠를 가져오면 건너뜀 (가지러 간 봇이 쓰러지면 다음 봇이 감. 45초 넘게 안 오면 직접 감.
//   독가스 · 숨 가쁜 구역 안이거나 산소가 35초도 안 남았으면 기다리지 않고 같이 감)
function needStep(w, p, b, h, op) {
  const k = op[1], c = w.cave, claims = claimsOf(w), ck = 'need' + k;
  if (!b.nAt || b.nAt.i !== b.i || b.nAt.r !== b.route) b.nAt = { i: b.i, r: b.route, x: p.x, y: p.y }; // (기다리기 시작한 자리)
  if (!c.keys || !c.keys[k] || !w.keys[k] || w.keys[k].taken) {
    if (claims.get(ck) === p.id) claims.delete(ck);
    // (8단계) 기다리는 동안 불기둥 · 낙석을 피하느라 자리를 떴으면 건너뛴 다음 동작이 엉뚱한 사다리를 잡을 수 있음: 길 찾기로 돌아감
    const moved = Math.abs(p.x - b.nAt.x) > 0.6 || Math.abs(p.y - b.nAt.y) > 0.3;
    b.i += op[2] || 0; b.wn = 0; S.setInput(p, 0, 0); next(b);
    if (moved && !b.done && !b.loop && p.ground && c.lift) return rejoin(w, p, b, b.i);
    // (8단계) 건너뛴 곁길에 산소 구역이 있었으면 산소가 모자랄 수 있음: 모자라 보이면 산소 구역부터
    if (!b.done && p.ground && c.lift) airFirst(w, p, b, b.i, boardOf(w), (w.keys || []).reduce((m, q, i) => (q.taken ? m | (1 << i) : m), 0));
    return;
  }
  if (op[3]) { b.wn = 0; return next(b); }
  const who = claims.get(ck), whoP = who != null && w.players.find((q) => q.id === who);
  // (독가스 · 숨 가쁜 구역이거나 산소가 얼마 없으면 서서 기다리지 않고 같이 감: 곁길에는 산소 구역이 있음)
  if (whoP && whoP !== p && able(whoP) && !p.zone && p.o2 > 35 && (b.wn = (b.wn || 0) + h) < 45) {
    if (p.ground) { const esc = dodge(w, p); if (esc) { S.setInput(p, esc, 0); return; } const tx = rescueX(w, p); if (tx != null) { S.setInput(p, toward(tx - p.x), 0); return; } }
    S.setInput(p, 0, 0); return;
  }
  if (!whoP || whoP === p || !able(whoP)) claims.set(ck, p.id);
  b.wn = 0; next(b);
}

// ---------- 쓰러진 동료 구하러 가기 ----------
// 같은 높이 8m 안이 아니라서 rescueX로는 못 가는 곳(아래층으로 떨어짐 등)에 쓰러진 동료(사람이든 봇이든)가 있으면,
// 맡은 봇이 없을 때 길 찾기(caveplan.js)로 그 옆까지 가는 길을 만들어 감. 사망까지 남은 시간 안에 갈 수 있을 때만.
// 걸어서는 못 가거나 늦으면(이미 아래로 내려왔음 · 밧줄 방 위 · 승강기 안 등) 쓰러지고 SAVE_WAIT초 뒤 '동료 곁으로'(기름 15초)로 곁에 가서 일으킴.
//   (가까이 멀쩡한 사람이 있으면 그 사람이 일으키게 조금 더 기다림)
// 일으키고 나면 원래 길에서 지금 자리와 가장 가까운 데부터 이어서 감 (rejoin). 다른 동료와 묶여 건너는 중에는 안 감 (그 동료가 떨어지니까)
const SAVE_WAIT = 4, SAVE_HUMAN = 20;
function startSave(w, p, b, h) {
  b.sq = (b.sq || 0) - h; if (b.sq > 0) return;
  b.sq = 0.5;
  if (w.phase !== 'play' || !able(p)) return;
  const mate = partnerOf(p), claims = claimsOf(w);
  for (const q of w.players) {
    if (q === p || q.dead || !(q.stun > 0) || !q.ground) continue;
    if (mate && mate !== q) return;                                       // 다른 동료와 묶여 건너는 중
    const who = claims.get('save' + q.id), whoP = who != null && w.players.find((x) => x.id === who);
    if (whoP && whoP !== p && able(whoP)) continue;                      // 다른 봇이 가는 중
    if (w.players.some((x) => x !== q && able(x) && Math.abs(x.x - q.x) <= S.P.REVIVE_R && Math.abs(x.y - q.y) <= 1)) continue; // 누가 옆에 있음
    let ops = null;
    if (p.ground && !p.climb) {
      if (Math.abs(q.y - p.y) < 0.6 && rescueX(w, p) === q.x && walksTo(b)) continue; // 같은 바닥: 그냥 걸어감
      const B = boardOf(w, p), taken = takenOf(w);
      const qx = q.x, qy = Math.round(q.y);
      const res = Plan.search(B, [here(w, p)], (x, y, cl) => !cl && y === qy && Math.abs(x + 0.5 - qx) <= 0.8, { noRooms: true, mask0: taken });
      if (res && res.cost * 1.3 + 4 < q.stun) ops = Plan.emit(Plan.pathOf(res), B, { gems: false });
    }
    if (!ops) { // 걸어서는 못 감: 조금 기다렸다가 '동료 곁으로'
      const downFor = S.P.DIE_T - q.stun;
      const human = w.players.some((x) => x !== q && x !== p && !x.isBot && able(x) && Math.hypot(x.x - q.x, x.y - q.y) < S.P.REJOIN_R);
      if (downFor < SAVE_WAIT || (human && q.stun > SAVE_HUMAN)) continue;
      if (!S.rescueTo(w, p, q)) continue;
      ops = [];
    }
    if (b.back) { const last = b.route[b.route.length - 1]; b.i = last && last[0] === 'rejoin' ? last[1] - 1 : 0; b.route = b.back; b.back = null; } // (돌아가던 길은 원래 길로 되돌려 둠)
    for (const [k, id] of claims) if (id === p.id) claims.delete(k);
    claims.set('save' + q.id, p.id);
    b.save = { route: b.route, i: b.i, done: b.done, q: q.id };
    b.route = [...ops, ['save', q.id]]; b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
    return;
  }
}
// 지금 동작이 걷다가 가까이 쓰러진 동료를 보면 일으키러 가는 동작인지 (rescueX를 봄)
function walksTo(b) { const op = b.route[b.i]; return !!op && ['walk', 'mine', 'wait', 'room', 'door', 'need'].includes(op[0]); }
// 쓰러진 동료 옆에 서서 일어날 때까지 (죽었거나 다른 사람이 일으켰으면 끝). 끝나면 원래 길로
function saveStep(w, p, b, h, op) {
  const q = w.players.find((x) => x.id === op[1]);
  if (q && !q.dead && q.stun > 0 && b.t < 20) {
    b.t += h;
    if (p.ground && dodgeStep(w, p, b)) return; // (일으키다가도 떨어지는 돌은 피함. 피하다 턱 아래로 내려서면 구하러 가는 길을 다시 찾음: endSave 뒤 startSave)
    if (p.ground && !p.climb && Math.abs(p.y - q.y) > 0.6) return endSave(w, p, b); // (곁에 왔는데 높이가 다름: 다시 찾아서 감)
    const dx = q.x - p.x;
    S.setInput(p, p.ground && Math.abs(dx) > 0.5 ? toward(dx) : 0, 0); return;
  }
  endSave(w, p, b);
}
function endSave(w, p, b) {
  const s = b.save; if (!s) return;
  const claims = claimsOf(w); if (claims.get('save' + s.q) === p.id) claims.delete('save' + s.q);
  b.save = null; b.route = s.route; S.setInput(p, 0, 0);
  rejoin(w, p, b, s.i);
}
// 길에서 벗어났을 때 (떨어져 기절했다 일어남 · 돌을 피하다 떨어짐): 구하러 가던 중이면 원래 길로, 돌아가던 중이면 그 원래 길로
function backOnTrack(w, p, b) {
  if (b.save) return endSave(w, p, b);
  if (b.back) { const last = b.route[b.route.length - 1]; b.route = b.back; b.back = null; return rejoin(w, p, b, last[1] - 1); }
  rejoin(w, p, b, b.i);
}
// 원래 길로 돌아가는 길 (구하고 났을 때 · 떨어져 기절했다 일어났을 때): 원래 길의 걷기 끝 자리 가운데
// (떠난 곳 조금 앞부터 먼저) 갈 수 있는 가장 가까운 곳으로 가서 거기부터 이어 감. 못 찾으면 resume
function rejoin(w, p, b, at) {
  if (!p.ground && p.climb) { b.lost = { at, dir: p.iy >= 0 ? 1 : -1, t: 0 }; S.setInput(p, 0, b.lost.dir); return; } // 사다리 위: 내려서거나 올라설 때까지 가던 쪽으로 타고 나서
  const pts = routePoints(w, b.route), B = boardOf(w, p), taken = takenOf(w);
  if (airFirst(w, p, b, at, B, taken)) return;
  // 열쇠 수정 곁길 도중에 끊겼고 그 열쇠를 아직 아무도 안 가져갔으면: 먼저 열쇠까지 가서 줍고, 거기서 다시 길 찾기 (replan)
  if (p.ground) for (let j = 0; j < at && j < b.route.length; j++) {
    const op = b.route[j];
    if (op[0] !== 'need' || op[3] || j + (op[2] || 0) < at || (taken >> op[1] & 1)) continue;
    const k = op[1], res = Plan.search(B, [here(w, p)], (x, y, cl, mask) => !!(mask >> k & 1), { noRooms: true, mask0: taken });
    if (!res) break;
    b.back = b.route;
    b.route = [...Plan.emit(Plan.pathOf(res), B, { gems: false }), ['replan', j]];
    b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
    return;
  }
  // 아직 아무도 안 가져간 열쇠 수정을 가지러 가는 동작(key · need)은 건너뛰지 않음 (안 가져가면 잠긴 쇠창살 앞에서 막힘)
  let lim = Infinity;
  for (let i = Math.max(0, at - 2); i < b.route.length; i++) { const op = b.route[i]; if ((op[0] === 'key' || op[0] === 'need') && !(taken >> op[1] & 1)) { lim = i; break; } }
  for (const [from, to] of [[Math.max(0, at - 2), lim], [0, lim], [Math.max(0, at - 2), Infinity], [0, Infinity]]) {
    const want = new Map(); for (const pt of pts) if (pt.i >= from && pt.i < to && !want.has(pt.x + ',' + pt.y)) want.set(pt.x + ',' + pt.y, pt.i);
    if (!want.size || !p.ground) break;
    const res = Plan.search(B, [here(w, p)], (x, y, cl) => !cl && want.has(x + ',' + y), { noRooms: true, mask0: taken });
    if (!res) continue;
    const path = Plan.pathOf(res), end = path[path.length - 1];
    b.back = b.route;
    b.route = [...Plan.emit(path, B, { gems: false }), ['rejoin', want.get(end.x + ',' + end.y) + 1]];
    b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
    return;
  }
  resume(b, w, p);
}
// 산소가 모자라 보이면 산소 구역부터 (2026-12-18 산소를 75초로 줄이며 넣음). 길에서 벗어났던 봇(동료를 구하러 갔다 옴 · 쓰러졌다 일어남)은
// 동굴을 만들 때 셈한 산소 예산 밖이라, 여기서 승강기까지 가는 길을 따라 다음 산소 구역까지 드는 산소(봇 걸음 × 1.3 + 8초)를 셈해 봄.
// 모자라면 가장 가까운 산소 구역(걸어서 가는 곳만)에 들렀다가 거기서 다시 길 찾기. 그래서 들른 뒤에는 산소가 가득이라 다시 들르지 않음
function airFirst(w, p, b, at, B, taken) {
  const c = w.cave;
  if (!p.ground || !c.airs || !c.airs.length || !c.lift || p.o2 >= S.P.O2_MAX - 1) return false;
  const lift = Plan.atLift(B), res = Plan.search(B, [here(w, p)], lift, { mask0: taken });
  if (!res) return false;
  const path = Plan.pathOf(res); let need = 0;
  for (let k = 1; k < path.length && !Plan.airAt(c, path[k]); k++) need += Plan.stepCost(path[k]) * Plan.rateAt(c, path[k]);
  if (p.o2 >= need * 1.3 + 8) return false;
  const air = Plan.search(B, [here(w, p)], (x, y, cl) => !cl && Plan.airAt(c, { x, y }), { noRooms: true, mask0: taken });
  if (!air) return false;
  const ap = Plan.pathOf(air); let use = 0;
  for (let k = 1; k < ap.length; k++) use += Plan.stepCost(ap[k]) * Plan.rateAt(c, ap[k]);
  if (use * 1.2 > p.o2) return false; // (거기까지도 못 감: 그냥 길로)
  b.back = b.route;
  b.route = [...Plan.emit(ap, B, { gems: false }), ['wait', 0.3], ['replan', at]];
  b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
  return true;
}
// (8단계) 구역 안에서 기다리는 중 (밧줄 방 짝): 가장 가까운 산소 구역까지 갈 산소에 여유가 얼마 없으면 거기 다녀와서 지금 동작부터 다시 (1초마다 봄)
function airBack(w, p, b) {
  const c = w.cave;
  if (!p.ground || p.climb || !c.airs || !c.airs.length || !c.lift || b.back || b.save || b.loop) return false;
  if (b.abT > w.t) return false;
  b.abT = w.t + 1;
  const B = boardOf(w, p), taken = takenOf(w);
  const air = Plan.search(B, [here(w, p)], (x, y, cl) => !cl && Plan.airAt(c, { x, y }), { noRooms: true, mask0: taken });
  if (!air) return false;
  const ap = Plan.pathOf(air); let use = 0;
  for (let k = 1; k < ap.length; k++) use += Plan.stepCost(ap[k]) * Plan.rateAt(c, ap[k]);
  if (p.o2 > use * 1.3 + 12 || use > p.o2) return false;
  const at = b.i;
  b.back = b.route;
  b.route = [...Plan.emit(ap, B, { gems: false }), ['wait', 0.3], ['replan', at]];
  b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
  return true;
}
// 길 찾기를 시작할 칸: 몸 가운데 칸이 딛고 설 수 없으면 (사다리 굴 위에 걸쳐 섬 등) 몸이 걸친 옆 칸
function here(w, p) {
  const c = w.cave, y = Math.round(p.y);
  for (const x of [Math.floor(p.x), Math.floor(p.x - S.D.HW + 0.02), Math.floor(p.x + S.D.HW - 0.02)]) if (S.stand(c, x, y, -1) && !S.solid(c, x, y - 1)) return { x, y };
  return { x: Math.floor(p.x), y };
}
// 원래 길의 걷기 동작마다 끝 자리 (칸): [{ i, x, y }]
function routePoints(w, route) {
  let y = w.cave.spawns[0] ? Math.round(w.cave.spawns[0].y) : 0; const out = [];
  for (let i = 0; i < route.length; i++) {
    const op = route[i];
    if (op[0] === 'walk') { if (op[2] != null) y = Math.round(op[2]); out.push({ i, x: Math.floor(op[1]), y }); } // (무작위 동굴의 걷기에는 도착 높이가 있음)
    else if (op[0] === 'climb') y = Math.round(op[1]);
    else if (op[0] === 'room') { const R = roomInfo(w, op[1]); if (R && R.kind !== 'pit') y = Math.round(R.bottom || (R.out ? R.out[1] : R.low)); }
  }
  return out;
}
// 더 갈 수 없음: 멀쩡한 사람이 하나만 남았고(쓰러진 사람은 없고 나머지는 사망), 그 사람이 밧줄 방 없이는 승강기까지 못 감
// (밧줄 방은 둘이어야 건너요). 서버가 이걸 보고 그 층을 실패로 끝냄 (같은 동굴을 다시)
function stranded(w) {
  const c = w.cave;
  if (w.rope || !c.lift || !c.rooms || !c.rooms.length || w.phase !== 'play') return false;
  const inGame = w.players.filter((q) => !q.away);
  if (inGame.length < 2 || inGame.some((q) => q.stun > 0 && !q.dead)) return false;
  const alive = inGame.filter((q) => !q.dead);
  if (alive.length !== 1) return false;
  const p = alive[0];
  if (p.inLift || !p.ground) return false;
  const B = boardOf(w, p), taken = takenOf(w);
  const ly = Math.round(c.lift.y);
  return !Plan.search(B, [here(w, p)], (x, y, cl) => !cl && y === ly && x + 0.5 >= c.lift.x0 && x + 0.5 <= c.lift.x1, { noRooms: true, mask0: taken });
}
// 길 찾기 판 (게임 중의 동굴 그대로, 지금 열린 문은 열린 것으로. 부서진 금 간 바위는 동굴 칸이 바뀌어서 저절로 길이 됨)
// p를 주면 그 사람의 도구로: 곡괭이는 보이는 금 간 바위를 부수고 가는 길도, 산소 주머니는 짙은 독가스로도
function boardOf(w, p) {
  const key = p && (p.tool === 'pick' || p.tool === 'bag') ? p.tool : '';
  if (!w.planB || w.planB.c !== w.cave) w.planB = { c: w.cave };
  const open = (i) => !!(w.doors[i] && w.doors[i].open);
  if (!w.planB[key]) w.planB[key] = Plan.board(w.cave, open, key === 'pick' ? { dig: (g) => !!(w.cracks[g] && w.cracks[g].seen && !w.cracks[g].broken) } : key === 'bag' ? { bag: true } : null);
  return w.planB[key];
}
const takenOf = (w) => (w.keys || []).reduce((m, k, i) => (k.taken ? m | (1 << i) : m), 0);
// 쓸 수 있는 산소 (산소 주머니를 들었으면 주머니까지)
const airOf = (p) => p.o2 + (p.tool === 'bag' ? p.bag || 0 : 0);

// ---------- 도구 (7단계) ----------
// 봇이 도구를 쓰는 때:
//   방패: 나나 곁의 동료 위로 돌이 떨어지려 하면 듦 (땅에 서 있을 때. 사다리에서는 못 듦). 다 떨어지면 내림
//   큰 등불: 섬광이 준비됐고 둘레에 드러낼 숨은 것이 있으면 섬광
//   산소 주머니: 나나 옆 동료의 산소가 모자라면 (35% 아래, 독가스 안이면 1.3초어치 아래) 나눠 줌
//   곡괭이: 길의 ['dig'] 동작에서 (digStep)
function useTools(w, p, b, h) {
  if (!p.tool || w.phase !== 'play') return;
  if (p.tool === 'shield') {
    const want = !p.climb && !p.hang && (p.ground || p.shield) && (w.rocks || []).some((r) => crosses(r, p) && Math.abs(r.x - p.x) <= S.P.SHIELD_R + 0.8);
    if (want && !p.toolHeld) S.toolDown(w, p); else if (!want && p.toolHeld) S.toolUp(w, p);
    return;
  }
  b.tq = (b.tq || 0) - h; if (b.tq > 0) return;
  b.tq = 0.25;
  if (p.tool === 'lamp') { if (p.flashCd <= 0 && S.hiddenNear(w, p) > 0) { S.toolDown(w, p); S.toolUp(w, p); } return; }
  if (p.tool === 'bag') {
    const k = b.keep; // 짙은 독가스를 지나는 중 (['deep']부터 빠져나올 때까지): 내 산소가 모자랄 때만 씀 (곁의 동료도 같이 받음)
    if (k) { k.t -= 0.25; if (p.zone === 3) k.inside = true; else if (k.inside || k.t <= 0) b.keep = null; }
    if (p.bag < 5 || p.bagCd > 0) return;
    const short = (q) => !q.dead && !q.away && Math.hypot(q.x - p.x, q.y - p.y) <= S.P.BAG_R && q.o2 < Math.max(S.P.O2_MAX * 0.35, S.zoneRate(q.zone || 0) * 1.3);
    if (b.keep ? short(p) : w.players.some(short)) { S.toolDown(w, p); S.toolUp(w, p); }
  }
}
// ['dig', 덩어리]: 그 금 간 바위에 곡괭이가 닿으면 쪼기 시작 (닿아 있는 동안 저절로 계속). 안 닿으면 그쪽으로 조금씩.
// 곡괭이가 없거나 (도구를 바꿈) 안 보이면 (숨은 것) 곡괭이 없이 가는 길로 다시 찾음
function digStep(w, p, b, h, op) {
  const g = op[1], s = w.cracks && w.cracks[g], k = w.cave.cracks && w.cave.cracks[g];
  if (!s || !k || s.broken) { S.setInput(p, 0, 0); return next(b); }
  if (p.tool !== 'pick' || !s.seen) { S.setInput(p, 0, 0); return replan(w, p, b, boardOf(w)); }
  if (p.ground && dodgeStep(w, p, b)) return;
  b.t += h;
  if (b.t > OP_LIMIT) return fail(b, p, '바위를 못 부숨');
  if (p.dig === g) { S.setInput(p, 0, 0); return; }
  if (S.digTarget(w, p) === g) { S.setInput(p, 0, 0); S.toolDown(w, p); S.toolUp(w, p); return; }
  if (p.climb) { S.setInput(p, 0, k.cy < p.y - S.D.HT ? -1 : 1); return; }
  const dx = k.cx - p.x;
  S.setInput(p, Math.abs(dx) > 0.15 ? Math.sign(dx) * 0.4 : 0, 0);
}
// 지금 자리에서 승강기까지 길을 새로 찾아 그 길로 (B: 길 찾기 판). 못 찾으면 막힘
function replan(w, p, b, B) {
  if (b.save) return endSave(w, p, b);
  const res = p.ground && !p.climb ? Plan.search(B, [here(w, p)], Plan.atLift(B), { mask0: takenOf(w) }) : null;
  if (!res) return fail(b, p, '갈 길이 없음');
  b.route = Plan.emit(Plan.pathOf(res), B, {}); b.back = null;
  b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
  if (!b.route.length) b.done = true;
}
// 금 간 바위가 부서졌거나 드러났으면 (w.toolVer가 바뀜): 걷는 중일 때 지금 자리에서 길을 다시 찾아 봐서,
// 새로 열린 데(부서진 바위 자리 · 내 곡괭이로 부술 바위)로 가는 게 가장 싸면 그 길로 바꿈
function toolReplan(w, p, b, op) {
  if (b.cv == null) b.cv = w.toolVer || 0;
  if (b.cv === (w.toolVer || 0) || b.loop || !w.cave.lift || !p.ground || p.climb || isTied(p) || b.save || b.back || p.inLift) return false;
  if (!['walk', 'mine', 'wait', 'gems', 'dig', 'climb'].includes(op[0]) || (op[0] === 'climb' && b.phase)) return false;
  b.cv = w.toolVer || 0;
  const B = boardOf(w, p), res = Plan.search(B, [here(w, p)], Plan.atLift(B), { mask0: takenOf(w) });
  if (!res) return false;
  const path = Plan.pathOf(res), c = w.cave;
  const opened = (n) => { const g = S.crackOf(c, n.x, n.y - 1); return g >= 0 && w.cracks[g].broken; };
  if (!path.some((n) => (n.how && n.how.dig != null) || opened(n))) return false;
  const ops = Plan.emit(path, B, {});
  if (!ops.length) return false;
  b.route = ops; b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
  return true;
}

// ---------- 두 봇이 같이 쓰는 것 (4단계) ----------
// 떨어지려는 돌(예고 중이거나 떨어지는 중) 밑에 서 있으면 피할 쪽 (-1 | 1). 아니면 0
// (8단계) 붉어진 용암 틈 · 솟은 불기둥도 낙석처럼 피함 (hazards.js threats: 같은 모양 { x, y, land, st, w, vent })
function dangers(w) { const t = S.HZ && w.hz ? S.HZ.threats(w) : null; return t && t.length ? (w.rocks || []).concat(t) : w.rocks; }
function dodge(w, p, b) {
  const rocks = dangers(w);
  if (!rocks || !rocks.length) return 0;
  if (p.shield) return 0; // (방패를 들었으면 그대로: 돌도 불기둥도 막아 줌)
  const c = w.cave, row = Math.round(p.y);
  // 그쪽으로 이 바닥을 따라 어디까지 갈 수 있는지 (벽이나 다칠 낭떠러지 앞까지. 내려서면 길로 돌아감: drive의 dodgeY)
  // 피하다 턱 아래로 내려선 지 8초가 안 됐으면 턱 끝 앞까지만 (구덩이에 내려섰다 올라오기를 되풀이하지 않게)
  const maxDrop = b && b.noDrop > w.t ? 0.6 : S.P.STUN_FALL - 1;
  // (8단계) 몸 한쪽이라도 디디고 있으면 서 있는 것으로 봄 (사다리 굴 바로 옆 바닥에 막 내려섰을 때 갈 곳이 없다고 보지 않게)
  //   · 용암 웅덩이 앞에서도 멈춤 (한 칸 낮은 웅덩이라 낭떠러지로는 안 보임)
  const fall = (x) => Math.min(dropAt(c, x - S.D.HW + 0.02, row), dropAt(c, x + S.D.HW - 0.02, row));
  const lava = (x) => S.HZ && fall(x) > 0 && S.HZ.lavaAt(c, Math.floor(x), row + Math.min(fall(x), 12) - 1);
  //   · 다른 돌 · 불기둥 밑으로 다가가지도 않음 (돌을 피하다 옆 틈의 불기둥에 맞지 않게)
  const needOf = (r) => (r.w || S.P.ROCK_W) / 2 + S.D.HW + 0.15;
  //   · 무너지는 바닥으로 비켜 들어가지도 않음 (돌을 피하다 둘이 같이 꺼진 바닥으로 떨어지지 않게. 이미 그 위면 그 위에서는 움직임)
  const onCr = S.HZ && S.HZ.onCrumble(w, p), crumb = (nx, dir) => !onCr && S.HZ && S.HZ.crumbleCell(c, Math.floor(nx + dir * S.D.HW), row);
  const room = (dir, r) => {
    let x = p.x;
    for (let k = 0; k < 30; k++) {
      const nx = x + dir * 0.1;
      if (S.solid(c, Math.floor(nx + dir * S.D.HW), row - 1) || fall(nx) > maxDrop || lava(nx) || crumb(nx, dir)) break;
      const drift = fall(nx) > 0 ? 0.5 : 0; // (턱에서 내려서면 공중이라 멈추지 못하고 더 밀려감)
      if (rocks.some((q) => q !== r && crosses(q, p) && !covered(w, q, p) && Math.abs(q.x - nx) < needOf(q) + drift && Math.abs(q.x - nx) < Math.abs(q.x - x))) break;
      x = nx;
    }
    return x;
  };
  for (const r of rocks) {
    const need = needOf(r);
    if (!crosses(r, p) || Math.abs(r.x - p.x) > need + 0.2 || covered(w, r, p)) continue;
    const okL = r.x - room(-1, r) >= need, okR = room(1, r) - r.x >= need;
    const away = p.x >= r.x ? 1 : -1;
    if (away > 0 ? okR : okL) return Math.abs(room(away, r) - p.x) < 0.15 ? 0 : away; // 돌에서 먼 쪽으로 (벽 · 낭떠러지 · 다른 불기둥 앞까지 가면 그 자리에서 버팀)
    if (away > 0 ? okL : okR) return -away;    // 그쪽이 막혔으면 돌 밑을 지나 반대쪽으로
    if (Math.abs(room(away, r) - p.x) < 0.05) return 0; // 둘 다 모자라면 먼 쪽 끝까지만 (턱 끝 · 낭떠러지 · 용암 바로 앞이면 그 자리에서 버팀)
    return away;
  }
  return 0;
}
// 땅에서 걷거나 기다리는 동작: 떨어지는 돌을 피함 (피하는 중이면 true). 피하다가 턱 아래로 내려섰으면 (낙석 골짜기에서 잦음) 길 찾기로 돌아감
function dodgeStep(w, p, b) {
  const esc = dodge(w, p, b);
  if (esc) { if (b.dodgeY == null) b.dodgeY = p.y; S.setInput(p, esc, 0); return true; }
  if (b.dodgeY == null) return false;
  const off = Math.abs(p.y - b.dodgeY) > 0.5; b.dodgeY = null;
  if (!off || !w.cave.lift || b.loop) return false;
  b.noDrop = w.t + 8; S.setInput(p, 0, 0); backOnTrack(w, p, b);
  return true;
}
// 돌이 이 사람의 몸 높이를 지나가는지 (아직 위에 있고, 몸보다 아래에 닿음)
const crosses = (r, p) => r.land > p.y - S.D.HT && r.y < p.y;
// 같은 바닥의 누가 든 방패가 그 돌을 막아 줌 (sim.js stepRocks의 막는 조건과 같게)
const shielded = (w, r, p) => w.players.some((s) => s.shield && Math.abs(s.y - p.y) < 0.6 && Math.abs(r.x - s.x) <= S.P.SHIELD_R + S.P.ROCK_W / 2 && (r.top0 == null || r.top0 <= s.y - 1) && r.y < S.domeY(s, r.x - s.x));
// (8단계) 불기둥은 방패를 든 동료 옆 SHIELD_R 안이면 안 맞음 (hazards.js shielded와 같게). 돌은 위의 shielded
const covered = (w, r, p) => (r.vent ? w.players.some((s) => s !== p && s.shield && !(s.stun > 0) && !s.dead && Math.abs(s.x - p.x) <= S.P.SHIELD_R + 0.01 && Math.abs(s.y - p.y) < 1.2) : shielded(w, r, p));
// dir 쪽으로 2.5m 안에 돌이 떨어지는 중이거나 곧 떨어짐 (그 밑으로 걸어 들어가거나 뛰어 지나가지 않게)
function rockAhead(w, p, dir, far) {
  const rocks = dangers(w);
  if (!rocks) return false;
  for (const r of rocks) { const d = (r.x - p.x) * dir; if (d > 0 && d < (far || 2.5) && crosses(r, p) && !covered(w, r, p)) return true; }
  return false;
}
// 같은 높이, 8m 안, 평평하게 이어진 바닥에 쓰러진 동료가 있으면 그 x. 없으면 null
function rescueX(w, p) {
  const c = w.cave, row = Math.round(p.y); let best = null, bd = 8;
  for (const q of w.players) {
    if (q === p || !(q.stun > 0) || q.dead || !q.ground || Math.abs(q.y - p.y) > 0.6) continue;
    const d = Math.abs(q.x - p.x); if (d >= bd) continue;
    let flat = true;
    for (let x = Math.floor(Math.min(p.x, q.x)); x <= Math.floor(Math.max(p.x, q.x)) && flat; x++) if (!S.stand(c, x, row, -1) || S.solid(c, x, row - 1)) flat = false;
    if (flat) { best = q.x; bd = d; }
  }
  return best;
}
// 같은 동작으로 같은 쪽(tx)을 향해 걷는 봇이 가는 쪽 1.2m 안 앞에 있음 (맨 앞 봇은 안 기다림)
const GAP = 1.2;
function crowded(w, p, dir, tx) {
  for (const q of w.players) {
    if (q === p || !q.isBot || q.botI !== p.botI || q.botR !== p.botR || !able(q) || !q.ground || Math.abs(q.y - p.y) > 0.3) continue;
    if ((tx - q.x) * dir <= 0.12) continue; // (그 봇은 다 왔거나 반대쪽으로 감)
    if (q.wdir === -dir) continue;          // (8단계) 마주 오는 봇 (다시 짠 길이 서로 반대쪽: 둘 다 기다리면 안 움직임. 탐험가끼리는 부딪치지 않음)
    const d = (q.x - p.x) * dir; // (앞뒤는 자리로만 정함: 서로 기다리는 일이 없게. 딱 같은 자리면 번호가 작은 쪽이 앞)
    if ((d > 1e-9 || (d > -1e-9 && q.id < p.id)) && d < GAP) return true;
  }
  return false;
}
// 공중에서 몸 아래 1.5m 안에 디딜 데가 없음 (사다리 굴 · 구덩이 위)
function overHole(c, p) {
  const c0 = Math.floor(p.x - S.D.HW + 0.01), c1 = Math.floor(p.x + S.D.HW - 0.01), r0 = Math.ceil(p.y - 1e-6);
  for (let y = r0; y <= r0 + 1; y++) for (let x = c0; x <= c1; x++) if (S.stand(c, x, y, -1)) return false;
  return true;
}
// 발밑 높이에서 2m 안의 사다리 (아래로 갈 거면 발밑 칸, 위로 갈 거면 몸 칸). 가는 사이가 평평한 것만
function ladderNear(c, p, down) {
  const fy = Math.round(p.y), row = down ? fy : fy - 1, px = Math.floor(p.x);
  let best = null, bd = 2.01;
  for (let x = px - 2; x <= px + 2; x++) {
    if (S.tileAt(c, x, row) !== S.T.LADDER || Math.abs(x + 0.5 - p.x) >= bd) continue;
    let flat = true;
    for (let k = Math.min(x, px); k <= Math.max(x, px) && flat; k++) if (k !== x && (!S.stand(c, k, fy, -1) || S.solid(c, k, fy - 1))) flat = false;
    if (flat) { best = x + 0.5; bd = Math.abs(x + 0.5 - p.x); }
  }
  return best;
}
const toward = (dx) => (Math.abs(dx) < 0.3 ? 0 : Math.sign(dx) * (Math.abs(dx) < 0.8 ? 0.5 : 1));
// 줄 맨 앞이 된 봇(앞의 사람이 죽거나 나감)이 지금 자리에서 길을 이어 가게: 길을 따라 지날 자리를 어림해 가장 가까운 걷기부터
function resume(b, w, p) {
  let x = w.cave.spawns[0].x, y = w.cave.spawns[0].y, best = 0, bd = Infinity;
  for (let i = 0; i < b.route.length; i++) {
    const op = b.route[i];
    if (op[0] === 'walk') { if (op[2] != null) y = op[2]; const d = Math.abs(op[1] - p.x) + Math.abs(y - p.y) * 3; if (d < bd) { bd = d; best = i; } x = op[1]; }
    else if (op[0] === 'climb') y = op[1]; else if (op[0] === 'hop' || op[0] === 'off') y = op[2];
    else if (op[0] === 'room') { const R = roomInfo(w, op[1]); if (R && R.kind !== 'pit') y = R.bottom || (R.out ? R.out[1] : R.low); } // 밧줄 방을 건너면 아래층
  }
  b.i = best; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rm = null; b.dm = null;
}

// ---------- 따라오는 봇 ----------
// 앞사람(줄로 이어진 바로 앞 사람)이 딛고 지나간 자리(땅 · 사다리)를 0.25m마다 적어 두고 차례로 따라감.
// - 앞사람이 매달렸거나 공중에 있으면 멈춰서 버텨 줌. 앞사람이 아래에 매달려 있으면 끝까지 천천히 걸어가 내려 줌
// - 앞사람이 바닥에 쓰러져 있으면 자취를 따라 옆까지 가서 일으켜 줌
// - 앞사람이 사다리를 탔으면 같은 사다리를 탐
// - 뒤에서 아무도 안 잡아 주는데 기절할 높이(3m)의 낭떠러지로 가야 하면 가까운 사다리로 내려감
// - 매달리면 자취가 위면 줄을 타고 오르고, 아래면 사다리를 잡으려 함
// - 막혔는데 뒷사람이 못 따라와 줄이 팽팽하면 잠깐 뒷사람 쪽으로 가 줌
// - 그 밖에 막혀서 못 가면 몸을 맡겨 끌려감 (limp). 사다리 아래쪽이면 뛰어내림
function createFollower() { return { trail: [], stuck: 0, limp: 0, give: 0, lx: 0, ly: 0 }; }
function resetFollower(f) { f.trail.length = 0; f.stuck = 0; f.limp = 0; f.give = 0; }
// 발밑(y)에서 아래로 떨어지면 얼마나 떨어지는지
function dropAt(c, x, y) { const col = Math.floor(x); for (let r = Math.round(y); r < c.h; r++) if (S.stand(c, col, r, -1)) return r - y; return 99; }
function ladderTop(c, x, row) { return S.tileAt(c, x, row) === S.T.LADDER && S.tileAt(c, x, row - 1) !== S.T.LADDER; }
function follow(w, p, f, h) {
  const c = w.cave, lead = p.rp ? p.rp.a : null, back = p.rn ? p.rn.b : null; // 줄로 이어진 앞뒤 사람 (죽은 사람은 줄에서 빠짐)
  p.limp = false;
  if (p.stun > 0 || p.away || p.dead) { S.setInput(p, 0, 0); return; }
  if (p.ground) { // 떨어지는 돌 피하기, 가까이 쓰러진 동료(뒷사람도) 일으키기
    const esc = dodge(w, p); if (esc) { S.setInput(p, esc, 0); return; }
    const tx = rescueX(w, p); if (tx != null) { S.setInput(p, toward(tx - p.x), 0); f.stuck = 0; return; }
  }
  if (!lead) { S.setInput(p, 0, 0); return; }
  // 앞사람 자취 적기: 딛고 섰거나 사다리를 잡은 자리만 (순간이동했으면 새로 시작)
  const T = f.trail, last = T[T.length - 1];
  if (last && Math.hypot(lead.x - last.x, lead.y - last.y) > 6 && (lead.ground || lead.climb)) T.length = 0;
  if (lead.ground || lead.climb) {
    const L = T[T.length - 1];
    if (!L || Math.hypot(lead.x - L.x, lead.y - L.y) >= 0.25 || !!lead.climb !== L.c) T.push({ x: lead.climb ? lead.lcx + 0.5 : lead.x, y: lead.y, c: !!lead.climb, j: false }); // 사다리는 가운데 자리로
  } else if (lead.vy < -2 && T.length && !lead.hang) T[T.length - 1].j = true; // 여기서 뜀
  if (T.length > 600) T.splice(0, T.length - 600);
  if (!T.length) { S.setInput(p, 0, 0); return; }
  const reached = (q) => Math.abs(q.x - p.x) < (q.c ? 0.65 : 0.3) && Math.abs(q.y - p.y) < (q.c ? 0.15 : 0.6);
  while (T.length > 1 && reached(T[0]) && !T[0].j) T.shift();
  { // 끌려가서 자취를 건너뛰었으면 가장 가까운 데부터 다시
    let best = 0, bd = Math.hypot(T[0].x - p.x, T[0].y - p.y);
    for (let k = 1; k < Math.min(T.length, 80); k++) { const d = Math.hypot(T[k].x - p.x, T[k].y - p.y); if (d < bd - 0.3 && d < 1) { bd = d; best = k; } }
    if (best) T.splice(0, best);
  }
  if (T[0].j && reached(T[0]) && (p.ground || p.climb)) { // 앞사람이 뛴 자리: 같이 뜀 (사다리에서는 다음 자리 쪽으로)
    const nx = T[1] ? T[1].x : T[0].x; if (T.length > 1) T.shift(); else T[0].j = false;
    if (p.climb) { S.setInput(p, nx > p.x ? 1 : -1, 0); S.pressJump(p); return; }
    S.pressJump(p);
  }
  let gap = Math.hypot(T[0].x - p.x, T[0].y - p.y); for (let k = 0; k + 1 < T.length; k++) gap += Math.hypot(T[k + 1].x - T[k].x, T[k + 1].y - T[k].y);
  const q = T[0], row = Math.round(p.y);
  let ix = 0, iy = 0;
  if (p.hang) { // 줄에 매달림: 위로는 줄 타기, 아래로는 사다리 잡기, 옆으로는 흔들기
    if (q.y < p.y - 0.3) iy = -1; else if (q.y > p.y + 0.3) iy = 1; else ix = q.x > p.x ? 1 : -1;
    S.setInput(p, ix, iy); return;
  }
  const risky = lead.hang && dropAt(c, lead.x, lead.y) > S.P.STUN_FALL - 0.5; // 놓치면 다칠 높이에 매달림 (낮게 매달렸으면 그냥 따라가 내려놓음)
  const lower = risky && lead.y > p.y + 0.5; // 앞사람이 아래에 매달림: 내려 줌
  if (lower && p.ground) { // 땅: 끝까지 천천히 걸어감 (떨어지지는 않게)
    const dir = lead.x > p.x ? 1 : -1, edge = Math.floor(p.x + dir * (S.D.HW + 0.05));
    S.setInput(p, S.stand(c, edge, row, -1) ? dir * 0.35 : 0, 0); f.stuck = 0; return;
  }
  const lying = lead.stun > 0 && lead.ground; // 앞사람이 바닥에 쓰러짐: 옆까지 가서 일으켜 줌
  if (lying && Math.abs(lead.x - p.x) < S.P.REVIVE_R * 0.6 && Math.abs(lead.y - p.y) < 0.5 && (p.ground || p.climb)) { S.setInput(p, 0, 0); f.stuck = 0; return; }
  if (!(lower && p.climb) && (risky || (!lead.ground && !lead.climb && !lead.hang) || (lead.stun > 0 && !lying) || (gap < (lead.mine >= 0 && lead.mineAlone ? 0.6 : 1.6) && !lead.done && !lead.inLift && !lying))) { S.setInput(p, 0, 0); f.stuck = 0; return; } // 버텨 주기 · 너무 붙지 않기 (앞사람이 큰 보석을 혼자 캐고 있으면 바짝 붙어 같이 캠. 사다리에서 내려 주는 중이면 계속 내려감. 앞사람이 승강기에 탔으면 끝까지 따라 탐)
  if (p.climb) { // 사다리: 자취를 따라 오르내림. 자취가 사다리를 벗어났으면 위로 올라서거나 아래로 내려감
    if (q.c) iy = Math.abs(q.y - p.y) < 0.05 ? 0 : q.y < p.y ? -1 : 1;
    else { // 자취가 사다리를 떠난 곳이 꼭대기 쪽인지 바닥 쪽인지 (바닥에 거의 다 와서 위로 되돌아가지 않게)
      let top = Math.floor(p.y - 0.45), bot = top;
      while (S.tileAt(c, p.lcx, top - 1) === S.T.LADDER) top--;
      while (S.tileAt(c, p.lcx, bot + 1) === S.T.LADDER) bot++;
      if (q.y <= top + 0.05) iy = -1; else if (q.y >= bot + 0.95) iy = 1;
      else if (Math.abs(q.y - p.y) < 0.35 && Math.abs(q.x - p.x) > 0.2) ix = q.x > p.x ? 1 : -1; // 사다리 중간에서 옆 바닥으로 나간 자취: 그 높이에서 옆으로 내려섬
      else iy = q.y > p.y + 0.02 ? 1 : -1;
    }
  } else if (q.c && Math.abs(q.x - p.x) < 0.35) iy = q.y < p.y ? -1 : 1; // 사다리 잡기
  else {
    const dir = q.x > p.x ? 1 : -1;
    ix = Math.abs(q.x - p.x) < 0.4 ? dir * 0.6 : dir;
    if (p.ground) {
      const ahead = Math.floor(p.x + dir * (S.D.HW + 0.35));
      if (S.solid(c, ahead, row - 1) && !S.solid(c, ahead, row - 2) && !S.solid(c, Math.floor(p.x), row - 2) && q.y < p.y - 0.4) S.pressJump(p); // 1m 턱
      // 앞이 기절할 높이의 낭떠러지인데 뒤에서 잡아 줄 사람이 없으면 가까운 사다리로
      const edge = Math.floor(p.x + dir * (S.D.HW + 0.1));
      if (!S.stand(c, edge, row, -1) && q.y > p.y + 0.5 && dropAt(c, edge + 0.5, row) > S.P.STUN_FALL - 0.05) {
        const held = back && !back.limp && (back.ground || back.climb) && !(back.stun > 0) && !back.away && Math.abs(back.y - p.y) < 0.6;
        if (!held) {
          let lx = -1; for (let d = 0; d <= 4 && lx < 0; d++) for (const x of [Math.floor(p.x) + d, Math.floor(p.x) - d]) if (ladderTop(c, x, row)) { lx = x; break; }
          if (lx >= 0) { const dx = lx + 0.5 - p.x; ix = Math.abs(dx) < 0.15 ? 0 : Math.sign(dx) * 0.5; iy = ix ? 0 : 1; }
          else ix = 0; // 사다리도 없음: 앞사람이 끌어 줄 때까지 기다림
        }
      }
    }
  }
  // 막힘: 가려는데 제자리면 몸을 맡겨 끌려감
  const moved = Math.hypot(p.x - f.lx, p.y - f.ly); f.lx = p.x; f.ly = p.y;
  f.stuck = (ix || iy) && moved < 0.002 ? f.stuck + h : Math.max(0, f.stuck - h * 2);
  if (f.stuck > 0.6) { // 막힘: 뒷사람이 못 따라와 줄이 팽팽하면 잠깐 뒤로 가 줌. 아니면 사다리에서는 (낮은 데서만) 자취 쪽으로 뛰어내리고, 땅에서는 몸을 맡김
    f.stuck = 0;
    const rb = p.rn, taut = rb && Rope.length(rb.g) >= S.limitOf(rb) - 0.05;
    if (taut && back && (back.ground || back.climb) && !back.limp) f.give = 0.8;
    else if (p.climb) { if (dropAt(c, p.x, p.y) < S.P.STUN_FALL - 1) { ix = q.x > p.x ? 1 : -1; S.setInput(p, ix, 0); S.pressJump(p); return; } }
    else f.limp = 1.2;
  }
  if (f.give > 0) { // 뒷사람 쪽으로 가 줌
    f.give -= h;
    if (p.climb) { ix = 0; iy = back.y > p.y + 0.1 ? 1 : back.y < p.y - 0.1 ? -1 : 0; } else { iy = 0; ix = back.x > p.x ? 0.6 : -0.6; }
  }
  if (f.limp > 0) { f.limp -= h; p.limp = !p.climb; }
  if (p.ground && ix && rockAhead(w, p, Math.sign(ix))) { ix = 0; p.buf = 0; } // 앞에 돌이 떨어지는 중: 멈춤 (뛰려던 것도 취소)
  S.setInput(p, ix, iy);
}

module.exports = { TEST_ROUTE, ROPE_ROUTE, FLOOR1_ROUTE, createPilot, drive, createFollower, resetFollower, follow, resume, stranded };
