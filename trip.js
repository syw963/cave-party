// 동굴 탐험대 원정 (8단계). 서버(server.js)와 시험(tools/check.js)이 씀.
// 원정 하나 = 동굴 번호 하나의 1층 수정 동굴 → 2층 버섯 호수 → 3층 용암굴. 층을 마칠 때마다 15초 동안 폰으로 투표해요:
//   "더 내려간다"가 과반이면 다음 층, 동률이거나 아무도 안 누르면 올라감 (원정 끝). 누르지 않은 사람은 세지 않아요.
//   보석 값은 층마다 1 · 2 · 3배 (sim.js mult), 3층까지 마치면 수레 보석에 완주 보너스 (sim.js TRIP_BONUS).
//   어느 층에서든 실패하면 그 층에서 캔 보석은 사라지고 수레의 보석도 절반을 잃고 원정이 끝나요 (sim.js가 수레를 반으로).
// 점수: 층마다 받은 점수(승강기 도착 · 별 · 남긴 기름)를 더하고, 끝날 때 수레에 남은 보석(+ 완주 보너스)을 더함.
//   sim.js makeResult가 world.trip.prev(앞 층까지 받은 점수)로 '지금까지 원정 점수'를 셈 → 층 결과의 score가 곧 원정 점수.
'use strict';

const P = {
  VOTE_T: 15,       // 투표 시간 (초, 기획서)
  VOTE_QUICK: 2,    // 투표할 사람이 모두 누르면 이만큼만 더 보여 주고 바로 정함 (마음을 바꿀 틈)
  BOT_VOTE: 3,      // 사람이 없는 판(봇만): 봇들이 이만큼 뒤 "더 내려간다"를 누름 (시범으로 3층까지 가 보게)
  LAST: 3,          // 마지막 층
};
const NAMES = { 1: '수정 동굴', 2: '버섯 호수', 3: '용암굴' };

// 새 원정: seed 동굴 번호, start 시작 층 (보통 1. 큰 화면 층 단추로 2 · 3층부터 시험해 볼 수 있음)
function create(seed, start) {
  start = Math.max(1, Math.min(P.LAST, start | 0 || 1));
  return { seed, start, floor: start, floors: [], cart: 0, pts: 0, bonus: 0, total: 0, end: '', vote: null, time: 0, stars: 0 };
}
// 지금 층의 world.trip (sim.js createWorld opts.trip)
const info = (t) => ({ prev: t.pts, last: t.floor >= P.LAST });

// 층 결과(sim.js makeResult)를 넣음. 원정이 끝났으면 t.end: 'clear'(마지막 층까지 마침) · 'fail'(실패). 이어지면 ''
function addFloor(t, r) {
  if (t.floors.length && t.floors[t.floors.length - 1].floor === r.floor) return t.end; // (같은 층 결과를 두 번 넣지 않음)
  t.floors.push({ floor: r.floor, ok: r.ok ? 1 : 0, pts: r.floorPts || 0, stars: r.ok ? r.starN || 0 : 0, gems: r.gems || 0, time: r.time || 0, cartLost: r.cartLost || 0 });
  t.cart = r.cart; t.pts += r.floorPts || 0; t.bonus = r.bonus || 0; t.total = r.score;
  t.time = Math.round(t.floors.reduce((s, f) => s + (f.ok ? f.time : 0), 0) * 10) / 10;
  t.stars = t.floors.reduce((s, f) => s + f.stars, 0);
  if (!r.ok) t.end = 'fail'; else if (r.floor >= P.LAST) t.end = 'clear';
  return t.end;
}
const canGoDown = (t) => !t.end && t.floors.length > 0 && t.floor < P.LAST;

// ---------- 투표 ----------
// now: ms 시계. 투표는 t.vote = { at, until, votes: Map(id → 1 내려감 · 0 올라감), quick }
function openVote(t, now) { t.vote = { at: now, until: now + P.VOTE_T * 1000, votes: new Map(), quick: false }; return t.vote; }
// 한 사람의 표 (다시 누르면 바꿈). 투표 중이 아니면 false
function cast(t, id, down) {
  const v = t.vote; if (!v) return false;
  const was = v.votes.get(id), now = down ? 1 : 0;
  v.votes.set(id, now);
  return was !== now;
}
// 나간 사람의 표는 뺌
function drop(t, id) { if (t.vote) t.vote.votes.delete(id); }
function count(t) { let down = 0, up = 0; if (t.vote) for (const d of t.vote.votes.values()) { if (d) down++; else up++; } return { down, up }; }
// 과반이 "더 내려간다"면 'down', 아니면(동률 · 아무도 안 누름) 'up'
function decide(t) { const c = count(t); return c.down > c.up ? 'down' : 'up'; }
// 1/120초가 아니라 서버가 깨어날 때마다: voters 지금 투표할 수 있는 사람 id 목록 (붙어 있는 사람).
// 돌려줌: '' (아직) · 'down' · 'up'
function step(t, now, voters) {
  const v = t.vote; if (!v) return '';
  if (!v.quick && voters.length && voters.every((id) => v.votes.has(id))) { v.quick = true; v.until = Math.min(v.until, now + P.VOTE_QUICK * 1000); }
  if (now < v.until) return '';
  const d = v.forced != null ? (v.forced ? 'down' : 'up') : decide(t); // (forced: 큰 화면이 시험용으로 바로 정함)
  t.vote = null;
  if (d === 'down') t.floor++; else t.end = 'up';
  return d;
}

// 결과 · 투표 메시지에 붙일 원정 요약
function summary(t, now) {
  const v = t.vote, c = count(t);
  const out = { seed: t.seed, start: t.start, floor: t.floor, floors: t.floors.map((f) => Object.assign({}, f)), cart: t.cart, pts: t.pts, bonus: t.bonus, total: t.total, end: t.end, time: t.time, stars: t.stars, last: P.LAST };
  if (v) {
    const votes = {}; for (const [id, d] of v.votes) votes[id] = d;
    out.vote = { left: Math.max(0, Math.ceil((v.until - now) / 1000)), ms: Math.max(0, Math.round(v.until - now)), all: P.VOTE_T, down: c.down, up: c.up, votes, next: t.floor + 1, name: NAMES[t.floor + 1] || '', mult: t.floor + 1 };
  }
  return out;
}

module.exports = { P, NAMES, create, info, addFloor, canGoDown, openVote, cast, drop, count, decide, step, summary };
