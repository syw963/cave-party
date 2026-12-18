// 봇 n명이 동굴 하나를 처음부터 끝까지 (시험 도구가 같이 씀: cavecheck.js · stagegen.js · stagecheck.js)
// 도구(7단계): 봇마다 도구 하나씩 (서버처럼 곡괭이 → 방패 → 큰 등불 → 산소 주머니 차례를 seed만큼 돌려서 앞에서부터 n개).
//   곡괭이 · 산소 주머니를 든 봇은 그 도구로 가는 길이 더 빠르면 그 길 (서버와 같음)
'use strict';
const S = require('../sim.js');
const Pilot = require('../pilot.js');

const GEAR_ORDER = ['pick', 'shield', 'lamp', 'bag'];
const gearOf = (seed, n, notools) => (notools ? [] : GEAR_ORDER.map((_, k) => GEAR_ORDER[(k + seed) % 4]).slice(0, n));
const T_MAX = 400; // 한 판 최대 (초)

// opts: { routes 도구별 봇 길, trip { prev, last, cart } (8단계 원정), oil 처음 기름 몫 (스테이지), notools, log, dump(초), routesLog, tMax }
// 반환 { ok, why, t, cnt(일어난 일 수), minO2, cart, tools, result, pace, quakeT }
function botRun(src, route, n, seed, opts) {
  opts = opts || {};
  const LOG = !!opts.log, trip = opts.trip, routes = opts.routes;
  const w = S.createWorld(src, { seed, trip: trip ? { prev: trip.prev, last: trip.last } : null, oil: opts.oil });
  if (trip) w.cart = trip.cart;
  const bots = [], gear = gearOf(seed, n, opts.notools);
  for (let i = 0; i < n; i++) {
    const p = S.addPlayer(w, i + 1), t = gear[i] || '';
    if (t) S.setTool(w, p, t);
    bots.push({ p, b: Pilot.createPilot((routes && routes[t]) || route) });
  }
  w.ev.length = 0;
  const cnt = {}; let minO2 = Infinity, lastI = bots.map(() => -1), lastChange = 0;
  const end = (ok, why) => ({ ok, why, t: w.t, cnt, minO2: minO2 === Infinity ? 0 : minO2, cart: w.result ? w.result.cart : w.cart || 0, tools: gear.join(','), result: w.result, pace: w.pace, quakeT: w.quake >= 0 ? w.quake : 0 });
  const tMax = opts.tMax || T_MAX;
  for (let f = 0; f < tMax / S.P.H; f++) {
    for (const x of bots) Pilot.drive(w, x.p, x.b, S.P.H);
    S.step(w);
    for (const e of w.ev) { cnt[e.k] = (cnt[e.k] || 0) + 1; if (e.k === 'stun' && e.o2) cnt.choke = (cnt.choke || 0) + 1; if (LOG && /stun|tie|untie|die|door|lift|fail|key|wake|rockBreak|rockWarn|collapse|reveal|flash|shieldBlock|bag$|toolMiss|crumble$|lavaHit|batSteal/.test(e.k)) console.log(`    ${w.t.toFixed(1)} ${JSON.stringify(e)}`); }
    w.ev.length = 0;
    if (LOG && opts.dump && f % Math.max(1, Math.round(Number(opts.dump) / S.P.H)) === 0) console.log(`    ${w.t.toFixed(1)}   ` + bots.map((x) => `봇${x.p.id} (${x.p.x.toFixed(2)}, ${x.p.y.toFixed(2)}) in(${x.p.ix.toFixed(1)}, ${x.p.iy}) o2 ${x.p.o2.toFixed(0)}${x.p.ground ? ' 땅' : x.p.climb ? ' 사다리' : ' 공중'}${x.p.stun > 0 ? ' 기절' : ''}`).join(' · ')); // (DUMP=0.5면 0.5초마다 자리)
    for (const x of bots) if (!x.p.dead && x.p.go) minO2 = Math.min(minO2, x.p.o2);
    if (LOG && opts.routesLog) bots.forEach((x) => { if (x.lr !== x.b.route) { x.lr = x.b.route; console.log(`    ${w.t.toFixed(1)} 봇${x.p.id} 새 길${x.b.save ? ' (구하러)' : ''}: ${JSON.stringify(x.b.route.slice(0, 5))}`); } }); // (ROUTES=1이면 길이 바뀔 때마다)
    bots.forEach((x, k) => { if (x.b.i !== lastI[k]) { lastI[k] = x.b.i; lastChange = w.t; if (LOG) console.log(`    ${w.t.toFixed(1)} 봇${x.p.id} ${x.b.i} ${JSON.stringify(x.b.route[x.b.i] || '끝')} (${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)})`); } });
    const bad = bots.find((x) => x.b.failed);
    if (bad) return end(false, bad.b.failed);
    if (w.phase === 'done') return end(true, '');
    if (w.phase === 'fail') return end(false, '모두 쓰러짐');
    if (w.t - lastChange > 60) return end(false, '60초 동안 진행 없음: ' + bots.map((x) => `봇${x.p.id} ${x.b.i}번째 ${JSON.stringify(x.b.route[x.b.i])} (${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)})${x.p.stun > 0 ? ' 기절' : ''}`).join(' · '));
  }
  return end(false, `${tMax}초 안에 못 끝냄`);
}

module.exports = { botRun, gearOf, GEAR_ORDER, T_MAX };
