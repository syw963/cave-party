// 스테이지 봇 검사: 굳혀 둔 스테이지 지도(stages/zone*.json)마다 봇 2 · 3 · 4명이 끝까지 가는지.
//   node tools/stagecheck.js [판수=3] [--only 1-3,1-4]
// 판수만큼 봇 수마다 다른 seed(도구 나누기 · 낙석 차례가 바뀜)로 돌려서, 스테이지마다 걸린 시간(가장 빠름 · 가운데 · 가장 느림)과
// 목표 시간(stages/defs.js target), 가장 적었던 산소를 보여 줘요. 한 판이라도 못 가면 실패 (끝 코드 1).
// 편집 화면에서 지도를 손봤거나 생성기 · 봇을 고쳤으면 돌려 보세요.
'use strict';
const St = require('../stages.js');
const { botRun } = require('./botrun.js');

const args = process.argv.slice(2);
let N = 3, only = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--only') only = String(args[++i] || '');
  else if (/^\d+$/.test(args[i])) N = Math.max(1, Number(args[i]));
}
const want = only ? new Set(only.split(',').map((s) => s.trim())) : null;
const S = St.load({ log: console.log });
const defs = new Map(St.ZONES.flatMap((z) => z.stages.map((d) => [d.id, d])));
const fmt = (t) => (t >= 60 ? `${Math.floor(t / 60)}분 ${(t % 60).toFixed(0).padStart(2, '0')}초` : `${t.toFixed(0)}초`);
const t0 = Date.now();
let fails = 0, runs = 0;
console.log(`\n스테이지 봇 검사: 스테이지마다 봇 2 · 3 · 4명 × ${N}판\n`);
for (const st of S.all) {
  if (want && !want.has(st.id)) continue;
  if (!st.cave) { console.log(`  ${st.id} ${st.name}: 지도 없음 (${st.why})`); if (st.why !== '아직 안 만들었어요') fails++; continue; }
  const times = [], bad = []; let minO2 = Infinity;
  for (const n of [2, 3, 4]) for (let k = 0; k < N; k++) {
    const seed = 1 + k * 4 + n; runs++;
    const r = botRun(st.cave, st.cave.route, n, seed, { routes: st.cave.routes, oil: st.oil });
    if (!r.ok) { bad.push(`봇 ${n}명 seed ${seed}: ${r.why}`); continue; }
    times.push(r.t); minO2 = Math.min(minO2, r.minO2);
  }
  times.sort((a, b) => a - b);
  const d = defs.get(st.id), mid = times.length ? times[Math.floor(times.length / 2)] : 0;
  const line = times.length ? `${fmt(times[0])} · ${fmt(mid)} · ${fmt(times[times.length - 1])}` : '-';
  console.log(`  ${bad.length ? '✗' : '✓'} ${st.id.padEnd(5)} ${st.name.padEnd(8)} ${String(st.cave.rows[0].length + '×' + st.cave.rows.length).padEnd(6)} 봇 시간 ${line}  (목표 ${d ? fmt(d.target) : '-'}) · 가장 적었던 산소 ${times.length ? Math.round(minO2) + '초' : '-'}${st.edited ? ' · 손본 지도' : ''}`);
  for (const b of bad) console.log(`      ${b}`);
  fails += bad.length;
}
console.log(fails ? `\n✗ ${fails}판 실패 (${runs}판, ${((Date.now() - t0) / 1000).toFixed(0)}초)\n` : `\n모두 도착 (${runs}판, ${((Date.now() - t0) / 1000).toFixed(0)}초)\n`);
process.exit(fails ? 1 : 0);
