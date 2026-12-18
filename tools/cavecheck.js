// 무작위 동굴 자동 검사 (6단계). 동굴 번호(seed)를 차례로 만들어 보고, 만든 동굴마다 봇 2 · 3 · 4명이 승강기까지 가 봐요.
//   node tools/cavecheck.js              → 동굴 1000개 × 봇 2·3·4명 (컴퓨터 코어 수만큼 나눠서, 1분쯤)
//   node tools/cavecheck.js 5000         → 5000개
//   node tools/cavecheck.js 200 --from 901 --bots 4   → 901번부터 200개, 봇 4명만
//   node tools/cavecheck.js 5000 --static              → 만들기 · 길 찾기 검사만 (봇 없이, 몇 초)
//   node tools/cavecheck.js 1 --from 37 --bots 3 --log → 37번 동굴 하나를 봇 3명으로, 일어난 일을 전부 출력
//   node tools/cavecheck.js 1000 --notools             → 도구 없이 (7단계 전처럼)
//   node tools/cavecheck.js 300 --trip                 → (8단계) 원정: 같은 번호의 1 → 2 → 3층을 이어서 (수레 · 원정 점수를 넘겨 가며, 층마다 투표는 늘 내려감)
//   node tools/cavecheck.js 300 --oil 40               → (8단계) 기름을 40초로 줄여 붕괴(기름이 바닥나면 돌이 쉼 없이) 속에서도 가는지
// 도구(7단계): 봇마다 도구 하나씩 (서버처럼 곡괭이 → 방패 → 큰 등불 → 산소 주머니 차례를 동굴 번호만큼 돌려서 앞에서부터 n개).
//   곡괭이 · 산소 주머니를 든 봇은 그 도구로 가는 길이 더 빠르면 그 길 (서버와 같음)
// 만들 때 보는 것(cavegen.js): 출발 → 승강기 길이 있음, 밧줄 방 없이는 못 감, 열쇠 수정마다 그것 없이는 못 감, 산소 구역 자리.
// 봇이 보는 것: 모두 승강기 도착(낙석 켬), 숨 막힘 0, 사망 0, 같은 번호는 늘 같은 동굴.
// 문제가 있으면 마지막에 동굴 번호와 다시 보는 명령을 알려 줘요 (큰 화면에서 그 번호를 넣으면 같은 동굴).
'use strict';
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const S = require('../sim.js');
const Pilot = require('../pilot.js');
const Gen = require('../cavegen.js');

const argv = process.argv.slice(2);
const opt = { count: 1000, from: 1, bots: '2,3,4', jobs: 0, static: false, log: false, notools: false, floor: 1, trip: false, oil: 0, tune: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--from' || a === '--bots' || a === '--jobs' || a === '--floor' || a === '--oil') opt[a.slice(2)] = argv[++i];
  else if (a === '--tune') opt.tune.push(argv[++i]); // 예: --tune PACE_UP=0 (숫자 하나 바꿔 보기)
  else if (a === '--static' || a === '--log' || a === '--notools' || a === '--trip') opt[a.slice(2)] = true;
  else if (/^\d+$/.test(a)) opt.count = Number(a);
}
const COUNT = Math.max(1, Number(opt.count) | 0), FROM = Math.max(1, Number(opt.from) | 0);
const BOTS = String(opt.bots).split(',').map(Number).filter((n) => n >= 1 && n <= 4);
const STATIC = opt.static, LOG = opt.log;
const JOBS = Math.max(1, Math.min(Number(opt.jobs) || os.cpus().length || 1, COUNT));
const T_MAX = 400; // 한 판 최대 (초)
// 방 조각: 기본 + 편집 화면에서 만든 조각(pieces/custom.json, 서버와 같은 규칙: '무작위 동굴에 쓰기'가 켜져 있고 검사를 통과한 것)
const fs = require('fs');
const BASE = require('../pieces/floor1.js').pieces;
let CUSTOM = [];
try { CUSTOM = (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'pieces', 'custom.json'), 'utf8')).pieces || []).filter((pc) => pc && pc.use !== false && (() => { try { const r = Gen.checkPiece(pc); return r.length && r.every((x) => x.ok); } catch { return false; } })()); } catch { /* 없음 */ }
const PIECES = CUSTOM.length ? [...BASE, ...CUSTOM] : BASE;
// (8단계) --floor 2 · 3: 그 층의 방 조각으로 (floors.js). 무너지는 바닥 함정 · 층별 위험(기절 · 박쥐)도 셈
const Floors = require('../floors.js'), Plan = require('../caveplan.js');
const FLOOR = Floors.FLOORS.includes(Number(opt.floor)) ? Number(opt.floor) : 1;
const makeCave = (seed, fl) => ((fl || FLOOR) > 1 ? Floors.generate(seed, fl || FLOOR) : Gen.generate(seed, { pieces: PIECES }));
const TRIP = !!opt.trip; // (8단계) 원정: 1 → 2 → 3층
if (Number(opt.oil) > 0) S.tune('OIL_MAX', Number(opt.oil)); // (8단계) 기름을 줄여 붕괴 시험
for (const kv of opt.tune) { const [k, v] = kv.split('='); if (!(k in S.P)) { console.error('모르는 숫자: ' + k); process.exit(2); } S.P[k] = Number(v); }

const GEAR_ORDER = ['pick', 'shield', 'lamp', 'bag'];
const gearOf = (seed, n) => (opt.notools ? [] : GEAR_ORDER.map((_, k) => GEAR_ORDER[(k + seed) % 4]).slice(0, n));
// 봇 n명이 동굴을 처음부터 끝까지. 반환 { ok, why, t, cnt(일어난 일 수), minO2, cart, tools }
function botRun(src, route, n, seed, routes, trip) {
  const w = S.createWorld(src, { seed, trip: trip ? { prev: trip.prev, last: trip.last } : null });
  if (trip) w.cart = trip.cart;
  const bots = [], gear = gearOf(seed, n);
  for (let i = 0; i < n; i++) {
    const p = S.addPlayer(w, i + 1), t = gear[i] || '';
    if (t) S.setTool(w, p, t);
    bots.push({ p, b: Pilot.createPilot((routes && routes[t]) || route) });
  }
  w.ev.length = 0;
  const cnt = {}; let minO2 = Infinity, lastI = bots.map(() => -1), lastChange = 0;
  const end = (ok, why) => ({ ok, why, t: w.t, cnt, minO2: minO2 === Infinity ? 0 : minO2, cart: w.result ? w.result.cart : w.cart || 0, tools: gear.join(','), result: w.result, pace: w.pace, quakeT: w.quake >= 0 ? w.quake : 0 });
  for (let f = 0; f < T_MAX / S.P.H; f++) {
    for (const x of bots) Pilot.drive(w, x.p, x.b, S.P.H);
    S.step(w);
    for (const e of w.ev) { cnt[e.k] = (cnt[e.k] || 0) + 1; if (e.k === 'stun' && e.o2) cnt.choke = (cnt.choke || 0) + 1; if (LOG && /stun|tie|untie|die|door|lift|fail|key|wake|rockBreak|rockWarn|collapse|reveal|flash|shieldBlock|bag$|toolMiss|crumble$|lavaHit|batSteal/.test(e.k)) console.log(`    ${w.t.toFixed(1)} ${JSON.stringify(e)}`); }
    w.ev.length = 0;
    if (LOG && process.env.DUMP && f % Math.max(1, Math.round(Number(process.env.DUMP) / S.P.H)) === 0) console.log(`    ${w.t.toFixed(1)}   ` + bots.map((x) => `봇${x.p.id} (${x.p.x.toFixed(2)}, ${x.p.y.toFixed(2)}) in(${x.p.ix.toFixed(1)}, ${x.p.iy}) o2 ${x.p.o2.toFixed(0)}${x.p.ground ? ' 땅' : x.p.climb ? ' 사다리' : ' 공중'}${x.p.stun > 0 ? ' 기절' : ''}`).join(' · ')); // (DUMP=0.5면 0.5초마다 자리)
    for (const x of bots) if (!x.p.dead && x.p.go) minO2 = Math.min(minO2, x.p.o2);
    if (LOG && process.env.ROUTES) bots.forEach((x) => { if (x.lr !== x.b.route) { x.lr = x.b.route; console.log(`    ${w.t.toFixed(1)} 봇${x.p.id} 새 길${x.b.save ? ' (구하러)' : ''}: ${JSON.stringify(x.b.route.slice(0, 5))}`); } }); // (ROUTES=1이면 길이 바뀔 때마다)
    bots.forEach((x, k) => { if (x.b.i !== lastI[k]) { lastI[k] = x.b.i; lastChange = w.t; if (LOG) console.log(`    ${w.t.toFixed(1)} 봇${x.p.id} ${x.b.i} ${JSON.stringify(x.b.route[x.b.i] || '끝')} (${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)})`); } });
    const bad = bots.find((x) => x.b.failed);
    if (bad) return end(false, bad.b.failed);
    if (w.phase === 'done') return end(true, '');
    if (w.phase === 'fail') return end(false, '모두 쓰러짐');
    if (w.t - lastChange > 60) return end(false, '60초 동안 진행 없음: ' + bots.map((x) => `봇${x.p.id} ${x.b.i}번째 ${JSON.stringify(x.b.route[x.b.i])} (${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)})${x.p.stun > 0 ? ' 기절' : ''}`).join(' · '));
  }
  return end(false, `${T_MAX}초 안에 못 끝냄`);
}

// 동굴 번호 하나 검사
function checkSeed(seed) {
  const t0 = process.hrtime.bigint();
  const g = makeCave(seed);
  const genMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const out = { seed, ok: g.ok, genMs, why: g.ok ? '' : g.why, runs: [] };
  if (!g.ok) return out;
  out.tries = g.info.tries; out.cost = g.info.cost; out.gems = g.src.rows.join('').split('').filter((ch) => ch === '*' || ch === '@' || ch === '&').length;
  out.terrain = g.info.tools || {}; out.toolRoutes = Object.keys(g.routes || {});
  // 같은 번호 → 같은 동굴
  const again = makeCave(seed);
  if (!again.ok || again.src.rows.join('\n') !== g.src.rows.join('\n')) { out.ok = false; out.why = '같은 번호인데 다른 동굴이 나옴'; return out; }
  if (FLOOR > 1) { const tr = Floors.traps(g.src, Plan); if (tr.length) { out.ok = false; out.why = tr.slice(0, 3).join(' · '); return out; } }
  if (STATIC) return out;
  if (TRIP) return tripSeed(seed, g, out);
  for (const n of BOTS) {
    if (LOG) console.log(`  동굴 ${seed} · 봇 ${n}명`);
    const r = botRun(g.src, g.route, n, seed * 10 + n, g.routes);
    const c = r.cnt;
    out.runs.push({ n, ok: r.ok && !c.die && !c.choke, why: r.ok ? (c.die ? '사망' : c.choke ? '숨 막힘' : '') : r.why, t: r.t, stun: c.stun || 0, choke: c.choke || 0, minO2: r.minO2, cart: r.cart, quake: r.quakeT,
      tools: r.tools, digs: c.rockBreak || 0, finds: c.reveal || 0, flashes: c.flash || 0, blocks: c.shieldBlock || 0, gives: c.bag || 0, gullyRocks: 0,
      hz: { crumble: c.crumble || 0, lava: c.lavaHit || 0, vent: c.lava || 0, steal: c.batSteal || 0, scatter: c.batScatter || 0, splash: c.splash || 0 } });
  }
  return out;
}

// (8단계) 원정 하나: 같은 번호의 1 → 2 → 3층을 봇 n명이 이어서. 층마다 수레 · 앞 층 점수를 넘김 (서버의 trip.js와 같은 셈)
function tripSeed(seed, g1, out) {
  const caves = [g1];
  for (const fl of [2, 3]) { const g = makeCave(seed, fl); if (!g.ok) { out.ok = false; out.why = `${fl}층을 못 만듦: ${g.why}`; return out; } caves.push(g); }
  for (const n of BOTS) {
    let prev = 0, cart = 0, t = 0, stun = 0, ok = true, why = '', score = 0, bonus = 0, quake = 0, floors = 0;
    for (let k = 0; k < 3 && ok; k++) {
      const g = caves[k];
      if (LOG) console.log(`  동굴 ${seed} ${k + 1}층 · 봇 ${n}명`);
      const r = botRun(g.src, g.route, n, seed * 10 + n + k * 1000, g.routes, { prev, last: k === 2, cart });
      const c = r.cnt; t += r.t; stun += c.stun || 0; quake += r.quakeT;
      if (!r.ok || c.die || c.choke) { ok = false; why = `${k + 1}층: ${r.ok ? (c.die ? '사망' : '숨 막힘') : r.why}`; score = r.result ? r.result.score : prev + Math.floor(cart / 2); break; }
      floors++; prev += r.result.floorPts; cart = r.result.cart; score = r.result.score; bonus = r.result.bonus;
      if (r.result.floor !== k + 1 || r.result.prev !== prev - r.result.floorPts) { ok = false; why = `${k + 1}층 결과 셈이 이상함 (층 ${r.result.floor}, 앞 층 점수 ${r.result.prev})`; }
    }
    out.runs.push({ n, ok, why, t, stun, choke: 0, minO2: 0, cart, score, bonus, floors, quake, tools: gearOf(seed, n).join(','), hz: {} });
  }
  return out;
}

// ---------- 나눠서 돌리기 ----------
if (process.env.CAVECHECK_CHILD) {
  process.on('message', (m) => {
    if (m.seeds) { for (const s of m.seeds) process.send({ r: checkSeed(s) }); process.send({ end: 1 }); }
  });
} else main();

function main() {
  console.log(`\n무작위 동굴 검사${TRIP ? ' (원정: 1 → 2 → 3층)' : FLOOR > 1 ? ` (${FLOOR}층 ${Floors.INFO[FLOOR].name})` : ''}${Number(opt.oil) > 0 ? ` · 기름 ${S.P.OIL_MAX}초 (붕괴 시험)` : ''}: ${FROM}번부터 ${COUNT}개${STATIC ? ' (만들기 · 길 찾기만)' : ` · 봇 ${BOTS.join('·')}명 · 낙석 켬`} · ${JOBS}개로 나눠서${CUSTOM.length ? ` · 직접 만든 조각 ${CUSTOM.length}개 포함` : ''}`);
  const seeds = []; for (let s = FROM; s < FROM + COUNT; s++) seeds.push(s);
  const results = []; let doneJobs = 0; const t0 = Date.now(); let lastShow = 0;
  const show = () => {
    const now = Date.now(); if (now - lastShow < 2000 && results.length < COUNT) return; lastShow = now;
    if (process.stdout.isTTY) process.stdout.write(`\r  ${results.length}/${COUNT} (${((now - t0) / 1000).toFixed(0)}초)   `);
  };
  const finish = () => { if (process.stdout.isTTY) process.stdout.write('\n'); report(results, (Date.now() - t0) / 1000); };
  if (JOBS === 1 || LOG) { for (const s of seeds) { results.push(checkSeed(s)); show(); } return finish(); }
  for (let j = 0; j < JOBS; j++) {
    const part = seeds.filter((_, i) => i % JOBS === j);
    const ch = fork(path.join(__dirname, 'cavecheck.js'), argv, { env: Object.assign({}, process.env, { CAVECHECK_CHILD: '1' }) });
    ch.on('message', (m) => {
      if (m.r) { results.push(m.r); show(); }
      if (m.end) { ch.kill(); if (++doneJobs === JOBS) finish(); }
    });
    ch.on('exit', (code) => { if (code && doneJobs < JOBS) { console.log(`\n  ✗ 나눠 돌리던 것 하나가 멈춤 (코드 ${code})`); process.exitCode = 1; } });
    ch.send({ seeds: part });
  }
}

function report(results, sec) {
  results.sort((a, b) => a.seed - b.seed);
  const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const made = results.filter((r) => r.ok || r.runs.length);
  const genFail = results.filter((r) => !r.ok && !r.runs.length);
  let failed = 0;
  const ok = (cond, name, detail) => { if (!cond) failed++; console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? '  (' + detail + ')' : ''}`); };
  console.log('\n만들기');
  ok(!genFail.length, `동굴 ${results.length}개 모두 만들어짐`, genFail.length ? `못 만든 번호 ${genFail.slice(0, 10).map((r) => r.seed).join(', ')}${genFail.length > 10 ? ' …' : ''}` : `시도 평균 ${avg(made.map((r) => r.tries)).toFixed(1)}번 · 한 개 ${avg(made.map((r) => r.genMs)).toFixed(0)}ms (가장 오래 ${pct(made.map((r) => r.genMs), 1).toFixed(0)}ms)`);
  ok(made.every((r) => r.gems === 7), '보석은 동굴마다 7개', `보석 수 ${[...new Set(made.map((r) => r.gems))].join(', ')}`);
  if (TRIP && !STATIC) { // (8단계) 원정
    for (const n of BOTS) {
      const runs = made.map((r) => r.runs.find((x) => x.n === n)).filter(Boolean), good = runs.filter((x) => x.ok);
      console.log(`\n원정 · 봇 ${n}명`);
      ok(good.length === runs.length, `원정 ${runs.length}번 모두 3층까지 완주`, `${runs.length - good.length ? `못 마친 원정 ${runs.length - good.length}번 · ` : ''}세 층 합쳐 ${pct(good.map((x) => x.t), 0).toFixed(0)}~${pct(good.map((x) => x.t), 1).toFixed(0)}초 (가운데 ${pct(good.map((x) => x.t), 0.5).toFixed(0)}초)`);
      console.log(`    원정 점수 가운데 ${pct(good.map((x) => x.score), 0.5)}점 (${pct(good.map((x) => x.score), 0)}~${pct(good.map((x) => x.score), 1)}) · 수레 평균 ${avg(good.map((x) => x.cart)).toFixed(1)}개 · 완주 보너스 평균 ${avg(good.map((x) => x.bonus)).toFixed(1)} · 기절 있었던 원정 ${runs.filter((x) => x.stun).length}번 · 붕괴 속에 있던 시간 평균 ${avg(runs.map((x) => x.quake)).toFixed(1)}초`);
    }
  }
  if (!STATIC && !TRIP) {
    for (const n of BOTS) {
      const runs = made.map((r) => r.runs.find((x) => x.n === n)).filter(Boolean);
      const good = runs.filter((x) => x.ok), bad = runs.length - good.length;
      const ts = good.map((x) => x.t), carts = good.map((x) => x.cart);
      console.log(`\n봇 ${n}명`);
      ok(!bad, `${runs.length}번 모두 승강기 도착`, `${bad ? `못 간 판 ${bad}번 · ` : ''}걸린 시간 ${pct(ts, 0).toFixed(0)}~${pct(ts, 1).toFixed(0)}초 (가운데 ${pct(ts, 0.5).toFixed(0)}초)`);
      const stunned = runs.filter((x) => x.stun > 0).length;
      if (FLOOR > 1) { const sum = (k) => runs.reduce((a, x) => a + (x.hz ? x.hz[k] : 0), 0), per = (k) => (sum(k) / Math.max(1, runs.length)).toFixed(1); console.log(`    층별 위험 (판마다 평균): 꺼진 바닥 ${per('crumble')} · 불기둥 ${per('vent')} · 용암에 닿음 ${per('lava')} · 박쥐가 훔침 ${per('steal')} · 박쥐 흩어짐 ${per('scatter')} · 첨벙 ${per('splash')}`); }
      console.log(`    기절이 있었던 판 ${stunned}번 (${(stunned / Math.max(1, runs.length) * 100).toFixed(1)}%)${Number(opt.oil) > 0 ? ` · 붕괴 속에 있던 시간 평균 ${avg(runs.map((x) => x.quake || 0)).toFixed(1)}초` : ''} · 가장 적게 남은 산소 ${pct(runs.map((x) => x.minO2), 0).toFixed(0)}초 (가운데 ${pct(runs.map((x) => x.minO2), 0.5).toFixed(0)}초) · 캔 보석 평균 ${avg(carts).toFixed(1)}개`);
      if (!opt.notools) {
        const has = (t) => runs.filter((x) => (x.tools || '').split(',').includes(t)), sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
        const pk = has('pick'), lp = has('lamp'), sh = has('shield'), bg = has('bag');
        console.log(`    도구: 바위 부숨 ${sum(pk, 'digs')}번(곡괭이 든 판 ${pk.length}) · 섬광 ${sum(lp, 'flashes')}번으로 숨은 것 ${sum(lp, 'finds')}개 찾음(큰 등불 든 판 ${lp.length}) · 방패로 막은 돌 ${sum(sh, 'blocks')}개(방패 든 판 ${sh.length}) · 산소 나눠 줌 ${sum(bg, 'gives')}번(주머니 든 판 ${bg.length})`);
      }
    }
  }
  const probs = [];
  for (const r of results) {
    if (!r.ok && !r.runs.length) continue;
    if (!r.ok) probs.push(`  동굴 ${r.seed}: ${r.why}`);
    for (const x of r.runs) if (!x.ok) probs.push(`  동굴 ${r.seed} · 봇 ${x.n}명: ${x.why} (${x.t.toFixed(0)}초)  → node tools/cavecheck.js 1 --from ${r.seed} --bots ${x.n}${TRIP ? ' --trip' : FLOOR > 1 ? ' --floor ' + FLOOR : ''}${Number(opt.oil) > 0 ? ' --oil ' + opt.oil : ''} --log`);
  }
  if (probs.length) { console.log('\n문제가 있었던 동굴'); console.log(probs.slice(0, 40).join('\n')); if (probs.length > 40) console.log(`  … 그 밖에 ${probs.length - 40}개`); }
  console.log(`\n${failed ? `✗ ${failed}가지 문제` : '✓ 모두 통과'} (${sec.toFixed(0)}초)\n`);
  process.exitCode = failed ? 1 : 0;
}
