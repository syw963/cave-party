// 길잡이 봇: 정해진 길을 따라 동굴을 내려가 보는 봇. 사람처럼 스틱과 점프 버튼만 써요 (sim.js의 setInput · pressJump).
// - tools/check.js가 시험 동굴을 끝까지 갈 수 있는지 확인할 때 쓰고,
// - 큰 화면의 '시범 봇'으로 넣으면 길을 어떻게 가는지 보여 줘요.
// 8단계의 봇 동료와 5단계의 자동 검사는 이걸 바탕으로 넓혀 갈 예정이에요.
'use strict';
const S = require('./sim.js');

// 시험 동굴(testcave.js)을 출발에서 깃발까지 가는 길. 한 줄이 동작 하나:
//   ['walk', x]        x까지 걸어감 (1m 턱과 같은 높이의 틈은 알아서 뜀. 낮은 데로는 그냥 내려섬)
//   ['hop', 방향, y]   그 방향으로 뛰어서 높이 y인 곳에 내려섬
//   ['climb', y]       사다리를 타고 발 높이가 y가 될 때까지 오르내림
//   ['grab']           제자리에서 뛰어 머리 위 사다리를 잡음
//   ['off', 방향, y]   사다리에서 그 방향으로 뛰어 높이 y인 곳에 내려섬
//   ['wait', 초]
const TEST_ROUTE = [
  // 걷기와 점프: 계단 → 2m 틈 → 3m 틈 → 2m 턱은 사다리로
  ['walk', 33.4], ['climb', 5], ['walk', 37.5], ['climb', 17],
  // 발판과 사다리: 발판 → 낮은 굴 → 천장이 낮은 길
  ['walk', 33.4], ['hop', -1, 16], ['walk', 20.5], ['walk', 2.5], ['climb', 24],
  // 낙하 시험장: 돌기둥을 건너뛰고 3m를 내려섬 → 매달린 사다리 → 벽 넘기
  ['walk', 6.5], ['hop', 1, 25], ['walk', 10.5], ['hop', 1, 26], ['walk', 14.5], ['hop', 1, 27],
  ['walk', 25.5], ['grab'], ['climb', 23.9], ['off', 1, 24], ['walk', 29.5], ['climb', 30], ['walk', 37.5], ['climb', 38],
  // 마지막 코스
  ['walk', 33.4], ['hop', -1, 36], ['walk', 30.4], ['hop', -1, 35], ['walk', 26.4], ['hop', -1, 34],
  ['walk', 22.3], ['hop', -1, 35], ['walk', 18.3], ['hop', -1, 36], ['walk', 14.3], ['hop', -1, 37], ['walk', 3.5],
];

const OP_LIMIT = 12; // 동작 하나가 이만큼 걸리면 막힌 것으로 봄

function createPilot(route, opts) {
  return { route: route || TEST_ROUTE, i: 0, t: 0, phase: 0, done: false, failed: null, loop: !!(opts && opts.loop), rest: 0, runs: 0 };
}
function next(b) { b.i++; b.t = 0; b.phase = 0; if (b.i >= b.route.length) b.done = true; }
function fail(b, p, why) { b.failed = `${b.i + 1}번째 동작 ${JSON.stringify(b.route[b.i])}에서 ${why} (x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)})`; }

// 한 번 계산할 때마다 부름. 스틱을 정하고 필요하면 점프를 누름
function drive(w, p, b, h) {
  const c = w.cave;
  if (b.loop && (b.done || b.failed)) { // 시범 봇: 끝났거나 막혔으면 잠깐 쉬고 처음부터
    S.setInput(p, 0, 0);
    b.rest += h;
    if (b.rest > (b.failed ? 1.5 : 4)) { S.respawn(w, p); b.i = 0; b.t = 0; b.phase = 0; b.done = false; b.failed = null; b.rest = 0; b.runs++; }
    return;
  }
  if (b.done || b.failed) { S.setInput(p, 0, 0); return; }
  if (p.stun > 0) { S.setInput(p, 0, 0); return; } // 기절: 풀릴 때까지 기다림 (그 시간은 세지 않음)
  const op = b.route[b.i]; b.t += h;
  if (b.t > OP_LIMIT) return fail(b, p, '막힘');
  let ix = 0, iy = 0;
  if (op[0] === 'walk') {
    const dx = op[1] - p.x;
    if (Math.abs(dx) < 0.12 && p.ground) { S.setInput(p, 0, 0); return next(b); }
    ix = dx > 0 ? 1 : -1;
    if (Math.abs(dx) < 0.5) ix *= 0.6; // 다 와서는 천천히
    if (p.ground) {
      const row = Math.floor(p.y - 1e-6), fy = Math.round(p.y);
      const ahead = Math.floor(p.x + ix / Math.abs(ix) * (S.D.HW + 0.35));
      const dir = ix > 0 ? 1 : -1;
      if (S.solid(c, ahead, row) && !S.solid(c, ahead, row - 1) && !S.solid(c, Math.floor(p.x), row - 1)) S.pressJump(p); // 1m 턱
      else {
        const edge = Math.floor(p.x + dir * 0.08); // 몸 가운데가 끝에 다다랐을 때
        if (!S.stand(c, edge, fy, -1) && Math.abs(dx) > 1) {
          let far = false; for (let k = 1; k <= 3; k++) if (S.stand(c, edge + dir * k, fy, -1) && !S.solid(c, edge + dir * k, fy - 1)) far = true;
          if (far) S.pressJump(p); // 같은 높이의 틈
        }
      }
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
    if (Math.abs(dy) < 0.06 || (b.phase === 1 && p.ground)) { S.setInput(p, 0, 0); return next(b); }
    iy = dy > 0 ? 1 : -1;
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
  }
  S.setInput(p, ix, iy);
}

module.exports = { TEST_ROUTE, createPilot, drive };
