// 쓰러진 동료 구하기 검사. 무작위 동굴에 '사람'(봇 길을 따라 걷지만 봇이 아닌 탐험가, 봇보다 늦게 출발) 하나와 봇 1~3명을 넣고,
// 아무 때나 그 사람을 그 자리에 쓰러뜨려(낙석에 맞은 것처럼) 봇이 사망 전에 와서 일으키는지 봐요. 일어난 뒤 끝까지 가는지도.
//   node tools/rescuecheck.js                 → 동굴 300개 × 봇 1 · 2 · 3명 × 쓰러지는 때 2번
//   node tools/rescuecheck.js 1000 --from 5   → 5번부터 1000개
//   node tools/rescuecheck.js 1 --from 37 --bots 1 --at 52 --lag 9 --log → 그 장면 하나를 자세히
// 사람이 사망하는 경우(--dead): 남은 봇이 끝까지 가는지, 혼자 남아 밧줄 방을 못 건너면 그 층이 실패로 끝나는지 (판이 멈추지 않는지)
'use strict';
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const S = require('../sim.js');
const Pilot = require('../pilot.js');
const Gen = require('../cavegen.js');

const argv = require.main === module || process.env.RESCUECHECK_CHILD ? process.argv.slice(2) : [];
const opt = { count: 300, from: 1, bots: '1,2,3', jobs: 0, log: false, at: null, lag: null, per: 2, dead: false };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (['--from', '--bots', '--jobs', '--at', '--lag', '--per'].includes(a)) opt[a.slice(2)] = argv[++i];
  else if (a === '--log' || a === '--dead') opt[a.slice(2)] = true;
  else if (/^\d+$/.test(a)) opt.count = Number(a);
}
const COUNT = Math.max(1, Number(opt.count) | 0), FROM = Math.max(1, Number(opt.from) | 0);
const BOTS = String(opt.bots).split(',').map(Number).filter((n) => n >= 1 && n <= 3);
const LOG = opt.log, PER = Math.max(1, Number(opt.per) | 0), DEAD = opt.dead;
const JOBS = Math.max(1, Math.min(Number(opt.jobs) || os.cpus().length || 1, COUNT));
const T_MAX = 420;

const isT = (p) => !!(p.rp || p.rn);
function rng(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 한 장면: 사람 1 + 봇 n. lag초 늦게 출발한 사람이 움직인 지 at초에 쓰러짐 (땅에 있을 때. 승강기에 탔으면 안 쓰러짐)
// 반환 { stunned, woke, wakeT(쓰러지고 몇 초 뒤), died, end: 'done' | 'fail' | 'stall' | 'time', t, why, where }
function scene(src, route, n, at, lag, seed) {
  const w = S.createWorld(src, { seed });
  const hum = { p: S.addPlayer(w, 1), b: Pilot.createPilot(route), human: true };
  const all = [hum];
  for (let i = 0; i < n; i++) all.push({ p: S.addPlayer(w, i + 2), b: Pilot.createPilot(route) });
  const out = { stunned: false, woke: false, wakeT: 0, died: false, end: 'time', t: 0, why: '', where: '' };
  let stunAt = 0, goT = -1, lastProg = 0, prog = '';
  const log = (s) => { if (LOG) console.log(`    ${w.t.toFixed(1)} ${s}`); };
  for (let f = 0; f < T_MAX / S.P.H; f++) {
    for (const x of all) {
      if (x.human && w.t < lag) { S.setInput(x.p, 0, 0); continue; }
      if (x.b.failed && w.phase === 'play') { // (서버와 같이: 막히면 동료 곁으로, 곁에 설 동료가 없으면 처음 자리에서)
        const q = S.joinNear(w, x.p);
        log(`${x.human ? '사람' : '봇' + x.p.id}: ${x.b.failed} → ${q ? '동료 곁으로' : '처음 자리'}`);
        if (!q) S.respawn(w, x.p);
        x.b = Pilot.createPilot(route); if (q) Pilot.resume(x.b, w, x.p);
      }
      if (DEAD && x.human && x.p.dead) { S.setInput(x.p, 0, 0); continue; }
      Pilot.drive(w, x.p, x.b, S.P.H);
      if (x.human) x.p.isBot = false;
    }
    S.step(w);
    if (f % 120 === 0 && Pilot.stranded(w)) { S.failFloor(w, 'alone'); out.why = '혼자 남아 더 못 감'; log('혼자 남아 더 못 감 → 실패'); } // (서버와 같이)
    const hp = hum.p;
    if (hp.go && goT < 0) goT = w.t;
    for (const e of w.ev) {
      if (process.env.ALLEV || (/stun|wake|die|tie|lift|fail|key|spawn|rejoin|saveJump/.test(e.k) && (e.id === 1 || e.near === 1 || e.k === 'lift' || e.k === 'fail' || e.k === 'die'))) log(JSON.stringify(e)); // (ALLEV=1이면 모든 일)
      if (e.k === 'saveJump' && e.near === 1) out.jump = true;
      if (e.k === 'wake' && e.id === 1 && out.stunned && !out.woke) { out.woke = true; out.wakeT = w.t - stunAt; }
      if (e.k === 'die' && e.id === 1) out.died = true;
    }
    w.ev.length = 0;
    // 쓰러뜨리기
    if (!out.stunned && goT >= 0 && w.t - goT >= at && hp.ground && !hp.inLift && !hp.done && !(hp.stun > 0) && !hp.dead && w.phase === 'play') {
      out.stunned = true; stunAt = w.t;
      hp.stun = DEAD ? 0.01 : S.P.DIE_T; hp.revive = 0; hp.rescuer = 0; hp.st.stuns++;
      out.where = `(${hp.x.toFixed(1)}, ${hp.y.toFixed(1)}) ${JSON.stringify(hum.b.route[hum.b.i] || '끝')}`;
      log(`사람 쓰러짐 ${out.where} · 봇: ${all.slice(1).map((x) => `${x.p.id}(${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)}) ${JSON.stringify(x.b.route[x.b.i] || '끝')}`).join(' · ')}`);
    }
    if (LOG && process.env.DUMP && f % (120 * Number(process.env.DUMP)) === 0) log('  ' + all.map((x) => `${x.human ? '사람' : '봇' + x.p.id} (${x.p.x.toFixed(2)}, ${x.p.y.toFixed(2)}) v(${x.p.vx.toFixed(1)}, ${x.p.vy.toFixed(1)})${x.p.hang ? ' 매달림' : ''}${x.p.ground ? ' 땅' : ''}${x.p.climb ? ' 사다리' : ''} in(${x.p.ix}, ${x.p.iy}) o2 ${x.p.o2.toFixed(0)} ${x.b.rm ? x.b.rm.st : ''} 짝 ${(x.p.rp ? x.p.rp.a.id : '') + (x.p.rn ? x.p.rn.b.id : '')} 줄 ${x.p.coil}`).join(' · ') + ' 맡음 ' + JSON.stringify([...(w.botClaims || new Map())]));
    if (LOG) all.forEach((x) => { const k = x.b.i + '/' + x.b.route.length + (x.b.rm ? ' ' + x.b.rm.st : '') + (x.b.save ? ' 구하러' : '') + (x.p.stun > 0 ? ' 기절' : '') + (x.p.dead ? ' 사망' : ''); if (x.lk !== k) { x.lk = k; log(`${x.human ? '사람' : '봇' + x.p.id} ${k} ${JSON.stringify(x.b.route[x.b.i] || '끝')} (${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)})${x.p.hang ? ' 매달림' : x.p.ground ? '' : ' 공중'}${isT(x.p) ? ' 묶임' : ''}`); } });
    const sig = all.map((x) => `${x.b.i}/${x.b.route.length}/${Math.round(x.p.x)}/${Math.round(x.p.y)}`).join('|');
    if (sig !== prog) { prog = sig; lastProg = w.t; }
    if (w.phase === 'done') { out.end = 'done'; break; }
    if (w.phase === 'fail') { out.end = 'fail'; break; }
    if (w.t - lastProg > 90) { out.end = 'stall'; out.why = all.map((x) => `${x.human ? '사람' : '봇' + x.p.id} ${JSON.stringify(x.b.route[x.b.i] || '끝')} (${x.p.x.toFixed(1)}, ${x.p.y.toFixed(1)})${x.p.dead ? ' 사망' : x.p.stun > 0 ? ' 기절' : ''}`).join(' · '); break; }
    if (out.stunned && !hp.dead && !(hp.stun > 0) && out.woke && w.t - stunAt > 0 && !LOG && opt.quick) break;
  }
  out.t = w.t;
  return out;
}

function checkSeed(seed) {
  const g = Gen.generate(seed);
  const res = { seed, ok: g.ok, runs: [] };
  if (!g.ok) return res;
  const r = rng(seed * 7919 + 13);
  for (const n of BOTS) for (let k = 0; k < PER; k++) {
    const at = opt.at != null ? Number(opt.at) : 3 + r() * 95, lag = opt.lag != null ? Number(opt.lag) : r() * 20;
    if (LOG) console.log(`  동굴 ${seed} · 봇 ${n}명 · ${lag.toFixed(1)}초 늦게 출발 · 움직이고 ${at.toFixed(1)}초에 쓰러짐`);
    const o = scene(g.src, g.route, n, at, lag, seed * 10 + n);
    res.runs.push(Object.assign({ n, at, lag }, o));
  }
  return res;
}

if (process.env.RESCUECHECK_CHILD) {
  process.on('message', (m) => { if (m.seeds) { for (const s of m.seeds) process.send({ r: checkSeed(s) }); process.send({ end: 1 }); } });
} else if (require.main === module) main();
module.exports = { scene }; // (tools/check.js가 몇 장면만 씀)

function main() {
  console.log(`\n쓰러진 사람 구하기 검사${DEAD ? ' (사망한 사람)' : ''}: ${FROM}번부터 ${COUNT}개 · 봇 ${BOTS.join('·')}명 · 판마다 ${PER}번 · ${JOBS}개로 나눠서`);
  const seeds = []; for (let s = FROM; s < FROM + COUNT; s++) seeds.push(s);
  const results = []; let doneJobs = 0; const t0 = Date.now();
  const finish = () => report(results, (Date.now() - t0) / 1000);
  if (JOBS === 1 || LOG) { for (const s of seeds) results.push(checkSeed(s)); return finish(); }
  for (let j = 0; j < JOBS; j++) {
    const part = seeds.filter((_, i) => i % JOBS === j);
    const ch = fork(path.join(__dirname, 'rescuecheck.js'), argv, { env: Object.assign({}, process.env, { RESCUECHECK_CHILD: '1' }) });
    ch.on('message', (m) => { if (m.r) results.push(m.r); if (m.end) { ch.kill(); if (++doneJobs === JOBS) finish(); } });
    ch.send({ seeds: part });
  }
}

function report(results, sec) {
  results.sort((a, b) => a.seed - b.seed);
  const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
  let failed = 0; const probs = [];
  for (const n of BOTS) {
    const runs = []; for (const r of results) for (const x of r.runs) if (x.n === n) runs.push(Object.assign({ seed: r.seed }, x));
    const st = opt.at === '1e9' ? runs : runs.filter((x) => x.stunned); // (--at 1e9: 쓰러뜨리지 않고 늦게 출발한 사람만)
    const bad = opt.at === '1e9' ? st.filter((x) => x.end !== 'done') : DEAD ? st.filter((x) => x.end !== 'done' && !(x.end === 'fail' && (x.why || n === 1))) : st.filter((x) => x.died || x.end !== 'done'); // (쓰러진 채 승강기에 실려 내려간 것도 됨)
    const ts = st.filter((x) => x.woke).map((x) => x.wakeT);
    console.log(`\n봇 ${n}명: 쓰러진 장면 ${st.length}번`);
    console.log(`  걸어서 못 가 '동료 곁으로' 간 때 ${st.filter((x) => x.jump).length}번`);
    if (DEAD) console.log(`  ${bad.length ? '✗' : '✓'} 멈추지 않고 끝남 ${st.length - bad.length}번 · 멈추거나 엉뚱하게 실패 ${bad.length}번 (혼자 남아 실패로 끝남 ${st.filter((x) => x.end === 'fail' && x.why).length}번${n === 1 ? ` · 남은 봇 하나도 쓰러져 실패 ${st.filter((x) => x.end === 'fail' && !x.why).length}번` : ''})`); // (봇 하나면 사람이 죽은 뒤엔 어차피 못 건넘: 실패로 끝나기만 하면 됨)
    else console.log(`  ${bad.length ? '✗' : '✓'} 사망 전에 일으킴 ${st.filter((x) => x.woke).length}번 · 사망 ${st.filter((x) => x.died).length}번 · 끝까지 못 감 ${st.filter((x) => x.end !== 'done').length}번 · 일으키기까지 ${pct(ts, 0).toFixed(0)}~${pct(ts, 1).toFixed(0)}초 (가운데 ${pct(ts, 0.5).toFixed(0)}초, 90%는 ${pct(ts, 0.9).toFixed(0)}초 안)`);
    if (bad.length) failed++;
    for (const x of bad) probs.push(`  동굴 ${x.seed} · 봇 ${n}명: ${x.died ? '사망' : x.woke ? '' : '못 일으킴'} 끝 ${x.end}${x.why ? ' ' + x.why : ''} · 쓰러진 곳 ${x.where}  → node tools/rescuecheck.js 1 --from ${x.seed} --bots ${n} --per 1 --at ${x.at.toFixed(6)} --lag ${x.lag.toFixed(6)}${DEAD ? ' --dead' : ''} --log`);
  }
  if (probs.length) { console.log('\n문제'); console.log(probs.slice(0, 30).join('\n')); if (probs.length > 30) console.log(`  … 그 밖에 ${probs.length - 30}개`); }
  console.log(`\n${failed ? '✗ 문제 있음' : '✓ 모두 통과'} (${sec.toFixed(0)}초)\n`);
  process.exitCode = failed ? 1 : 0;
}
