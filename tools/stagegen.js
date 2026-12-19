// 스테이지 지도 만들기 (굳히기). stages/defs.js의 난이도(prof)로 무작위 동굴을 번호 1번부터 여러 개 만들어 보고,
// 꼭 있어야 하는 것(need)이 다 들어간 후보 가운데 봇 길 비용이 목표(target)에 가까운 것부터 봇 검사를 해서,
// 봇 2 · 3 · 4명이 여러 번 해도 모두 승강기에 도착하는(사망 · 숨 막힘 없이) 동굴을 그 스테이지 지도로 stages/zone(구역).json에 써요.
//   node tools/stagegen.js --zone 2        → 2구역 (기본 1구역)
//   node tools/stagegen.js                 → 아직 지도가 없는 스테이지만
//   node tools/stagegen.js --redo          → 모두 새로 (편집 화면에서 손본 스테이지는 빼고. 그것까지면 --force)
//   node tools/stagegen.js --only 1-3,1-4  → 그 스테이지만 새로
//   node tools/stagegen.js --scan 400 --top 16 --runs 3   → 번호 400개를 보고, 후보 16개까지 봇 검사, 봇 인원마다 3번
//   node tools/stagegen.js --dry           → 고르기만 하고 파일은 안 씀
// 한 스테이지에 1분쯤 (컴퓨터 코어 수만큼 스테이지를 나눠서).
'use strict';
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const Gen = require('../cavegen.js');
const Floors = require('../floors.js');
const St = require('../stages.js');
const BR = require('./botrun.js');

const argv = process.argv.slice(2);
const opt = { zone: 1, only: '', scan: 300, top: 14, runs: 2, redo: false, force: false, dry: false, jobs: 0 };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (['--zone', '--only', '--scan', '--top', '--runs', '--jobs'].includes(a)) opt[a.slice(2)] = argv[++i];
  else if (['--redo', '--force', '--dry'].includes(a)) opt[a.slice(2)] = true;
}
const ZN = Number(opt.zone) || 1, Z = St.ZONES.find((z) => z.n === ZN);
if (!Z) { console.error('없는 구역: ' + opt.zone); process.exit(2); }
const SCAN = Math.max(10, Number(opt.scan) | 0), TOP = Math.max(1, Number(opt.top) | 0), RUNS = Math.max(1, Number(opt.runs) | 0);
const BOTS = [2, 3, 4];
// 봇이 가장 숨 가빴을 때도 산소가 이만큼(초)은 남아야 해요. 사람은 봇보다 느려서, 이보다 빠듯하면 사람이 숨이 막혀요.
const MIN_O2 = 15;

// 만든 동굴이 need를 다 채우는지. 안 채우면 빠진 것 이름
function lacks(info, need) {
  for (const k of ['shafts', 'gaps']) if ((need[k] || 0) > info[k]) return k;
  if ((need.keys || 0) > info.keys.length) return 'keys';
  if ((need.vault || 0) > ((info.sides && info.sides.vault) || 0)) return 'vault';
  for (const [k, v] of Object.entries(need.tools || {})) if ((info.tools[k] || 0) < v) return 'tools.' + k;
  return '';
}
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

// 후보 하나를 봇 2 · 3 · 4명이 RUNS번씩. 반환 { ok, why, tm: {n: 가운데 시간}, mid (모두의 가운데), minO2, stuns }
function trial(c, d) {
  const g = c.g, times = {}, all = [];
  let minO2 = Infinity, stuns = 0;
  for (const n of BOTS) {
    times[n] = [];
    for (let k = 0; k < RUNS; k++) {
      const r = BR.botRun(g.src, g.route, n, c.seed * 100 + n * 10 + k, { routes: g.routes, oil: d.oil });
      const cn = r.cnt;
      if (!r.ok || cn.die || cn.choke) return { ok: false, why: `봇 ${n}명: ${r.ok ? (cn.die ? '사망' : '숨 막힘') : r.why}` };
      times[n].push(Math.round(r.t)); all.push(r.t); minO2 = Math.min(minO2, r.minO2); stuns += cn.stun || 0;
    }
  }
  if (minO2 < MIN_O2) return { ok: false, why: `산소가 너무 빠듯해요 (가장 적게 남은 산소 ${Math.round(minO2)}초, ${MIN_O2}초는 남아야 해요)` };
  const tm = {}; for (const n of BOTS) tm[n] = median(times[n]);
  return { ok: true, tm, mid: median(all), minO2, stuns };
}
// 스테이지 하나 고르기. target은 봇 걸린 시간(초). 봇 길 비용이 가운데쯤인 후보 셋을 먼저 재서 비용 → 시간 비율을 어림하고,
// 그 비율로 목표 시간에 가까울 후보부터 TOP개까지 재서 봇 시간이 목표에 가장 가까운 것. 반환 { id, ok, why, rec (파일에 쓸 것), log: [] }
function pickStage(d) {
  const log = [], t0 = Date.now();
  const cands = []; let made = 0;
  for (let seed = 1; seed <= SCAN; seed++) {
    // (1구역은 cavegen 그대로, 2 · 3구역은 그 층의 방 조각 · 위험으로)
    const g = Z.floor === 1 ? Gen.generate(seed, { prof: d.prof, name: `${d.id} ${d.name}` }) : Floors.generate(seed, Z.floor, { prof: d.prof, name: `${d.id} ${d.name}` });
    if (!g.ok) continue;
    made++;
    if (lacks(g.info, d.need || {})) continue;
    cands.push({ seed, g, cost: g.info.cost });
  }
  log.push(`${d.id} ${d.name}: 번호 ${SCAN}개 가운데 만들어짐 ${made} · 맞는 후보 ${cands.length} (봇 시간 목표 ${d.target}초)`);
  if (!cands.length) return { id: d.id, ok: false, why: '맞는 후보가 없어요', log };
  const byCost = cands.slice().sort((a, b) => a.cost - b.cost || a.seed - b.seed), mid = byCost.length >> 1;
  const tried = new Set(), good = [];
  let ratio = 0, rs = [];
  const tryOne = (c) => {
    tried.add(c);
    const r = trial(c, d);
    if (!r.ok) { log.push(`  ✗ ${c.seed}번 (비용 ${c.cost.toFixed(0)}): ${r.why}`); return; }
    rs.push(r.mid / c.cost); ratio = rs.reduce((x, y) => x + y, 0) / rs.length;
    good.push(Object.assign({ c }, r));
  };
  for (const c of byCost.slice(Math.max(0, mid - 1), mid + 2)) tryOne(c);
  while (tried.size < Math.min(TOP, cands.length)) {
    const rest = cands.filter((c) => !tried.has(c));
    if (!rest.length) break;
    const est = ratio || 1;
    rest.sort((a, b) => Math.abs(a.cost * est - d.target) - Math.abs(b.cost * est - d.target) || a.seed - b.seed);
    tryOne(rest[0]);
  }
  if (!good.length) return { id: d.id, ok: false, why: '봇 검사를 통과한 후보가 없어요', log };
  good.sort((a, b) => Math.abs(a.mid - d.target) - Math.abs(b.mid - d.target) || a.c.seed - b.c.seed);
  const best = good[0], c = best.c, i = c.g.info, src = c.g.src, tm = best.tm;
  const rec = { id: d.id, seed: c.seed, edited: 0,
    made: { at: new Date().toISOString().slice(0, 10), cost: Math.round(i.cost), grid: i.grid, shafts: i.shafts, gaps: i.gaps, keys: i.keys, vault: (i.sides && i.sides.vault) || 0, nooks: (i.sides && i.sides.nook) || 0,
      airs: i.airs, tools: Object.fromEntries(Object.entries(i.tools).filter(([, v]) => v)), bot: tm, minO2: Math.round(best.minO2), stuns: best.stuns },
    cave: { rows: src.rows, rooms: src.rooms, zones: src.zones, signs: src.signs, links: src.links } };
  log.push(`  ✓ ${c.seed}번 (잰 후보 ${tried.size}개 가운데): ${i.grid.join('×')}칸 · 봇 길 비용 ${i.cost.toFixed(0)} · 봇 2 · 3 · 4명 ${tm[2]} · ${tm[3]} · ${tm[4]}초 · 가장 적게 남은 산소 ${Math.round(best.minO2)}초 · 산소 구역 ${i.airs} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  return { id: d.id, ok: true, rec, log };
}

if (process.env.STAGEGEN_CHILD) {
  process.on('message', (m) => { for (const id of m.ids) process.send({ r: pickStage(Z.stages.find((s) => s.id === id)) }); process.send({ end: 1 }); });
} else main();

function main() {
  const S = St.load(), have = new Set(S.all.filter((s) => s.cave).map((s) => s.id));
  let ids;
  if (opt.only) ids = String(opt.only).split(',').map((x) => x.trim()).filter((id) => Z.stages.some((s) => s.id === id));
  else ids = Z.stages.filter((s) => {
    const cur = S.byId.get(s.id);
    if (!have.has(s.id)) return true;
    if (!opt.redo) return false;
    return !(cur && cur.edited) || opt.force;
  }).map((s) => s.id);
  if (!ids.length) { console.log('새로 만들 스테이지가 없어요 (모두 새로: --redo)'); return; }
  const JOBS = Math.max(1, Math.min(Number(opt.jobs) || os.cpus().length || 1, ids.length));
  console.log(`\n${Z.n}구역 ${Z.name} 스테이지 만들기: ${ids.join(', ')} · 번호 ${SCAN}개씩 · 후보 ${TOP}개까지 봇 ${BOTS.join('·')}명 × ${RUNS}번 · ${JOBS}개로 나눠서\n`);
  const out = []; let done = 0;
  const finish = () => {
    out.sort((a, b) => Z.stages.findIndex((s) => s.id === a.id) - Z.stages.findIndex((s) => s.id === b.id));
    for (const r of out) console.log(r.log.join('\n'));
    const good = out.filter((r) => r.ok);
    if (!opt.dry && good.length) { const n = St.saveZone(Z.n, good.map((r) => r.rec)); console.log(`\n${St.zoneFile(Z.n)}에 썼어요 (스테이지 ${n}개)`); }
    const bad = out.filter((r) => !r.ok);
    if (bad.length) { console.log(`\n✗ 못 만든 스테이지: ${bad.map((r) => r.id).join(', ')} (--scan · --top을 늘리거나 stages/defs.js의 난이도를 고쳐 보세요)`); process.exitCode = 1; }
  };
  if (JOBS === 1) { for (const id of ids) out.push(pickStage(Z.stages.find((s) => s.id === id))); return finish(); }
  for (let j = 0; j < JOBS; j++) {
    const part = ids.filter((_, i) => i % JOBS === j);
    const ch = fork(path.join(__dirname, 'stagegen.js'), argv, { env: Object.assign({}, process.env, { STAGEGEN_CHILD: '1' }) });
    ch.on('message', (m) => { if (m.r) { out.push(m.r); if (process.stdout.isTTY) process.stdout.write(`\r  ${out.length}/${ids.length}   `); } if (m.end) { ch.kill(); if (++done === JOBS) { if (process.stdout.isTTY) process.stdout.write('\n'); finish(); } } });
    ch.send({ ids: part });
  }
}
