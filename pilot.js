// 봇 두 가지. 둘 다 사람처럼 스틱과 점프 버튼만 써요 (sim.js의 setInput · pressJump).
// - 길잡이 봇: 정해진 길을 따라 동굴을 가 보는 봇. tools/check.js가 시험 동굴을 끝까지 갈 수 있는지 볼 때 쓰고,
//   큰 화면의 '시범 봇'으로 넣으면 길을 어떻게 가는지 보여 줘요.
// - 따라오는 봇 (밧줄 동굴): 줄로 이어진 앞사람이 지나간 자취를 따라와요. 혼자서도 밧줄을 시험해 볼 수 있게.
// 8단계의 봇 동료와 5단계의 자동 검사는 이걸 바탕으로 넓혀 갈 예정이에요.
'use strict';
const S = require('./sim.js');
const Rope = require('./rope.js');

// 시험 동굴(testcave.js)을 출발에서 깃발까지 가는 길. 한 줄이 동작 하나:
//   ['walk', x]        x까지 걸어감 (1m 턱과 같은 높이의 틈은 알아서 뜀. 낮은 데로는 그냥 내려섬)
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
  if (p.stun > 0 || p.dead) { S.setInput(p, 0, 0); return; } // 기절: 동료가 일으켜 줄 때까지 기다림 (그 시간은 세지 않음)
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
  } else if (op[0] === 'drop') {
    if (b.phase === 0) { ix = op[1]; if (!p.ground && !p.climb) b.phase = 1; }
    else if (p.hang || p.ground) { S.setInput(p, 0, 0); return next(b); }
  }
  S.setInput(p, ix, iy);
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
  if (!lead || p.stun > 0 || p.away || p.dead) { S.setInput(p, 0, 0); return; }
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
    const nx = T[1] ? T[1].x : T[0].x; T.shift();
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
  if (!(lower && p.climb) && (risky || (!lead.ground && !lead.climb && !lead.hang) || (lead.stun > 0 && !lying) || (gap < 1.6 && !lead.done && !lying))) { S.setInput(p, 0, 0); f.stuck = 0; return; } // 버텨 주기 · 너무 붙지 않기 (사다리에서 내려 주는 중이면 계속 내려감)
  if (p.climb) { // 사다리: 자취를 따라 오르내림. 자취가 사다리를 벗어났으면 위로 올라서거나 아래로 내려감
    if (q.c) iy = Math.abs(q.y - p.y) < 0.05 ? 0 : q.y < p.y ? -1 : 1;
    else iy = q.y > p.y + 0.02 ? 1 : -1;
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
  S.setInput(p, ix, iy);
}

module.exports = { TEST_ROUTE, ROPE_ROUTE, createPilot, drive, createFollower, resetFollower, follow };
