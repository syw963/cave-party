// 기록 · 칭호 검사: node tools/check-records.js [--unit]
// 1) records.js만 따로 (임시 폴더): 기록에 남는 조건, 칭호 얻기 · 진행, 칭호 수집가 이어 얻기, 대표 칭호, 명예의 전당 순서 · 개수 · 전설,
//    같은 계정 두 번, 깨진 파일은 옆에 옮겨 둠, 다시 켜도 그대로, 꺼질 때 마저 저장, 이상한 계정 이름, 계정 수 한도
// 2) 진짜 서버 + 가짜 허브(tools/fakehub.js): 봇 셋(둘은 시험용 계정, REC_TEST_BOTS)이 1층을 끝까지 → 결과에 rec이 붙고 기록됨,
//    결과 직후 끄기(SIGTERM)에도 파일에 남음, 다시 켜서 로그인한 폰이 'rec'을 받음, 명예의 전당 판,
//    조작감을 바꾼 판 · G로 옮긴 판은 기록 안 함, 대표 칭호 고르기. 2분쯤 걸림 (--unit이면 1만, 1초)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn, spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const Records = require(path.join(ROOT, 'records.js'));

let pass = 0, fail = 0;
function ok(c, what, info) { if (c) pass++; else fail++; console.log(`  ${c ? '통과' : '실패'}  ${what}${info ? `  (${info})` : ''}`); }
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 'cave-rec-' + n + '-'));
const quiet = { log: () => {} };

// 결과 하나 (sim.makeResult 모양)
function R(o) {
  return Object.assign({ ok: true, floor: 1, name: '수정 동굴 1층', mult: 1, gems: 30, small: 20, big: 2, total: 35, goal: 21, lost: 0, cartLost: 0, cart: 30,
    oil: 60, oilPts: 6, score: 36, stuns: 1, deaths: 0, n: 2, stars: [true, true, false], starN: 2, titles: [], players: [] }, o);
}
// 사람 (계정 · 움직였는지) — players에 결과 숫자도 같이
function team(list, r) {
  const members = [], players = [];
  list.forEach((x, i) => {
    const id = i + 1;
    members.push({ id, name: x.name || ('사람' + id), acct: x.acct || null, bot: !!x.bot, moved: x.moved !== false, big: x.big || 0, airs: x.airs || 0, jars: x.jars || 0, died: x.died || 0 });
    players.push({ id, mined: x.mined || 0, revives: x.revives || 0, falls: x.falls || 0, stuns: x.stuns || 0, dead: x.dead ? 1 : 0 });
  });
  r.players = players; r.n = list.length;
  return members;
}
const info = (r, members, o) => Object.assign({ r, members, time: 80, at: Date.now(), hub: true, tuned: false, moved: false }, o);
const has = (rec, id, t) => rec.p[id] && rec.p[id].got.some((g) => g.id === t);
const titleOf = (v, id) => v.titles.find((t) => t.id === id);

function unit() {
  console.log('\nrecords.js');
  { // 기록에 남는 조건 (안 남는 이유)
    const B = Records.create(tmp('why'), quiet);
    let r = R(); let m = team([{ acct: 'a' }], r);
    ok(B.recordRun(info(r, m, { hub: false })).why === 'nohub', '허브 없이 켜면 기록 안 함 (nohub)');
    r = R(); m = team([{ bot: 1 }, { bot: 1 }], r);
    ok(B.recordRun(info(r, m)).why === 'bots', '봇만 있으면 기록 안 함 (bots)');
    r = R(); m = team([{ acct: 'a' }], r);
    ok(B.recordRun(info(r, m, { tuned: true })).why === 'tuned', '조작감을 바꾼 판은 기록 안 함 (tuned)');
    ok(B.recordRun(info(r, m, { moved: true })).why === 'moved', 'G로 옮긴 판은 기록 안 함 (moved)');
    r = R(); m = team([{ name: '손님' }, { bot: 1 }], r);
    ok(B.recordRun(info(r, m)).why === 'nologin', '로그인한 사람이 없으면 기록 안 함 (nologin)');
    r = R(); m = team([{ acct: 'idle', moved: false }, { bot: 1 }], r);
    const x = B.recordRun(info(r, m));
    ok(x.why === 'nologin' && !x.kept && B.view('idle').sum.runs === 0, '로그인했어도 한 번도 안 움직였으면 안 셈');
    ok(B.view(null) === null && B.view('새사람').sum.runs === 0 && B.view('새사람').titles.length === Records.TITLES.length && Records.TITLES.length === 37, `로그인 안 했으면 null, 기록 없는 계정은 0과 칭호 ${Records.TITLES.length}개(모두 잠김)`);
  }
  { // 첫 판: 칭호 · 개인 최고 · 명예의 전당
    const B = Records.create(tmp('first'), quiet);
    const r = R({ score: 36, starN: 3, stars: [true, true, true], oil: 95, stuns: 1, deaths: 0, titles: [{ k: 'rescue', n: 1, ids: [1] }, { k: 'miner', n: 12, ids: [2] }, { k: 'faller', n: 2, ids: [1, 2] }] });
    const m = team([{ acct: 'jw', mined: 8.5, revives: 1, falls: 2, stuns: 0, big: 1, airs: 2, jars: 1 }, { acct: 'ms', mined: 12, falls: 2, stuns: 1 }, { bot: 1, name: '시범 봇 1' }], r);
    const rec = B.recordRun(info(r, m, { time: 70.04 }));
    ok(rec.kept === 1 && rec.why === '' && rec.time === 70 && Object.keys(rec.p).join() === '1,2', '기록됨: 계정 둘만 (봇은 빠짐), 통과 시간 소수 한 자리');
    ok(has(rec, 1, 'first') && has(rec, 1, 'clear1') && has(rec, 1, 'star3') && has(rec, 1, 'helper') && has(rec, 1, 'clean') && has(rec, 1, 'frugal') && has(rec, 1, 'lightning'),
      '정우: 첫 발자국 · 수정 동굴 통과 · 별 셋 · 내민 손 · 무사고 · 기름 아끼미 · 번개 탐험대', rec.p[1].got.map((g) => g.name).join(', '));
    ok(!has(rec, 2, 'helper') && !has(rec, 2, 'clean') && has(rec, 2, 'first'), '민수: 안 일으켰고 쓰러졌으니 내민 손 · 무사고는 없음');
    ok(!has(rec, 1, 'legend') && rec.team && rec.team.rank === 1 && rec.team.of === 1 && rec.team.prev === 0, '명예의 전당 1위지만 첫 판이라 전설은 아님');
    ok(rec.p[1].best === 1 && rec.p[1].prevBest === null && rec.p[1].fast === 1 && rec.p[1].prevFast === null, '개인 최고 점수 · 시간 (처음)');
    const v = B.view('jw');
    ok(v.sum.runs === 1 && v.sum.clears === 1 && v.sum.stars === 3 && v.sum.star3 === 1 && v.sum.mined === 8.5 && v.sum.big === 1 && v.sum.airs === 2 && v.sum.jars === 1 && v.sum.kings.rescue === 1 && v.sum.kings.faller === 1 && v.sum.mates === 1,
      '정우 기록 합계 (판 · 별 · 보석 · 큰 보석 · 산소 채움 · 항아리 · 이번 판 칭호 · 같이 한 계정)');
    ok(v.sum.best.score === 36 && v.sum.best.n === 3 && v.sum.fast.t === 70 && v.sum.fast.n === 3, '최고 점수 판 · 가장 빠른 통과');
    const reg = titleOf(v, 'regular'), mi = titleOf(v, 'miner');
    ok(reg.cur === 1 && reg.goal === 30 && !reg.got && mi.cur === 8 && mi.goal === 50, '진행: 동굴 단골 1/30, 곡괭이 손 8/50');
    ok(v.shown && v.shown.id === 'lightning' && v.wear === '', '자동 대표 칭호: 등급이 가장 높은 것 (번개 탐험대, 금)', v.shown && v.shown.name);
    ok(v.groups.length === 7 && v.titles.every((t) => t.group && t.name && t.desc && t.rank >= 1 && t.rank <= 4), '칭호마다 묶음 · 이름 · 얻는 법 · 등급');
  }
  { // 같은 계정이 두 번 + 대표 칭호
    const B = Records.create(tmp('dup'), quiet);
    const r = R(); const m = team([{ acct: 'jw', revives: 1 }, { acct: 'jw', revives: 3 }], r);
    const rec = B.recordRun(info(r, m));
    ok(Object.keys(rec.p).length === 1 && B.view('jw').sum.runs === 1 && B.view('jw').sum.mates === 0, '같은 계정은 한 판에 한 번만 셈');
    ok(B.wear('jw', 'nothing') === false && B.wear('jw', 'veteran') === false && B.wear('nobody', 'first') === false, '없는 칭호 · 안 얻은 칭호 · 기록 없는 계정은 못 닮');
    ok(B.wear('jw', 'first') === true && B.view('jw').wear === 'first' && B.shown('jw').id === 'first', '얻은 칭호는 골라 닮');
    ok(B.wear('jw', '') === true && B.view('jw').wear === '' && B.shown('jw').id !== 'first', "''이면 다시 자동", B.shown('jw').name);
  }
  { // 개수 칭호 · 칭호 수집가 이어 얻기
    const B = Records.create(tmp('count'), quiet);
    let rec; for (let i = 0; i < 30; i++) { const r = R({ ok: i % 3 !== 2, starN: i % 3 !== 2 ? 2 : 0, score: i % 3 !== 2 ? 30 : 0 }); rec = B.recordRun(info(r, team([{ acct: 'k', revives: 2 }], r))); }
    const v = B.view('k');
    ok(has(rec, 1, 'regular') && v.sum.runs === 30 && v.sum.fails === 10 && v.sum.clears === 20 && titleOf(v, 'rescuer').cur === 50 && titleOf(v, 'rescuer').got > 0, '30판째에 동굴 단골, 일으킴 50번째에 구조대원', `실패 ${v.sum.fails}`);
    const D = B._data().acc.k, now = Date.now();
    for (const id of ['star3', 'stars', 'miner', 'digger', 'bigpair', 'cartfull', 'lifeline', 'together', 'ironman', 'faller', 'diver', 'tumbler']) D.titles[id] = now - 1000;
    const before = Object.keys(D.titles).filter((k) => k !== 'collector').length;
    const r = R({ deaths: 1, score: 1 }); rec = B.recordRun(info(r, team([{ acct: 'k', dead: 1 }], r)));
    ok(before === 19 && has(rec, 1, 'ghost') && has(rec, 1, 'collector') && rec.p[1].got.map((g) => g.id).join() === 'ghost,collector', '20번째 칭호(유령 체험)를 얻은 판에 칭호 수집가도 이어서 얻음', rec.p[1].got.map((g) => g.name).join(' → '));
    ok(B.shown('k').id === 'collector', '자동 대표 칭호: 같은 등급이면 최근 것 (칭호 수집가)');
  }
  { // 명예의 전당 순서 · 개수 · 전설
    const B = Records.create(tmp('hall'), quiet);
    const run = (score, stars, time, acct) => { const r = R({ score, starN: stars, ok: time > 0 }); return B.recordRun(info(r, team([{ acct: acct || 'h' }], r), { time })); };
    const a = run(30, 2, 90), b = run(30, 3, 95), c = run(30, 3, 80), d = run(20, 1, 70);
    let h = B.hall(); ok(h.map((x) => x.time).join() === '80,95,90,70' && c.team.rank === 1 && b.team.rank === 1 && a.team.rank === 1 && d.team.rank === 4, '같은 점수면 별 많은 판, 그다음 빠른 판이 위', h.map((x) => `${x.score}/${x.stars}/${x.time}`).join(' '));
    ok(!has(c, 1, 'legend') && !has(b, 1, 'legend'), '쌓인 판이 다섯이 안 되면 1위여도 전설 아님');
    const e = run(50, 3, 85, 'champ');
    ok(e.team.rank === 1 && e.team.prev === 30 && has(e, 1, 'legend'), '다섯째 판이 1위면 전설 (전 1위 점수 30)');
    for (let i = 0; i < 8; i++) run(25 + i, 2, 100);
    h = B.hall(); const low = run(5, 0, 100);
    ok(h.length === 10 && B.hall().length === 10 && low.team === null && low.kept === 1, '명예의 전당은 10판까지, 밖이면 team = null (기록은 남음)');
    ok(B.recordRun(info(R({ ok: false, score: 0, starN: 0 }), team([{ acct: 'h' }], R()), { time: 0 })).team === null, '점수 0인 판(실패)은 명예의 전당에 안 들어감');
    const f = B.hallFull();
    ok(f.runs.length === 10 && f.top.clears[0][0] === 'h' && f.top.titles.length >= 2 && f.runs[0].who[0][1] === 'champ', "명예의 전당 판: 상위 판 + 계정 순위 (통과 · 일으킴 · 캔 보석 · 칭호 수)");
  }
  { // (8단계) 원정: 층마다는 층 기록만, 끝날 때 명예의 전당 · 개인 최고 · 완주
    const B = Records.create(tmp('trip'), quiet);
    const fl = (floor, score, o) => { const r = R(Object.assign({ floor, score, starN: 2, ok: true }, o)); return B.recordRun(info(r, team([{ acct: 'jw' }, { acct: 'ms' }, { bot: 1 }], r), { trip: 1, time: 90 })); };
    const a = fl(1, 150), b = fl(2, 320, { starN: 3 });
    ok(a.kept && b.kept && a.team === null && b.team === null && !a.p[1].best && B.hall().length === 0, '원정의 층 기록은 명예의 전당 · 최고 점수에 안 넣음');
    ok(has(a, 1, 'clear1') && has(b, 1, 'clear2') && B.view('jw').sum.clears === 2 && B._data().acc.jw.fast['2'].t === 90, '층마다 통과 · 층별 가장 빠름 · 버섯 호수 통과 칭호');
    const c = fl(3, 600);
    const trip = { total: 600, stars: 7, time: 270, end: 'clear', floors: [{ floor: 1, ok: 1 }, { floor: 2, ok: 1 }, { floor: 3, ok: 1 }] };
    const members = team([{ acct: 'jw' }, { acct: 'ms' }, { bot: 1 }], R());
    const t = B.recordTrip({ trip, at: Date.now(), hub: true, members });
    const h = B.hall();
    ok(has(c, 1, 'clear3') && t.kept && t.team && t.team.rank === 1 && h.length === 1 && h[0].score === 600 && h[0].stars === 7 && h[0].floors === 3 && h[0].deep === 3 && h[0].end === 'clear' && h[0].trip === 1 && h[0].bots === 1,
      '원정이 끝나면 명예의 전당 한 판 (원정 점수 · 별 합 · 통과한 층 수)', JSON.stringify(h[0]).slice(0, 120));
    ok(t.p[1].best === 1 && B.view('jw').sum.best.score === 600 && B._data().acc.jw.feats.trip === 1, '개인 최고 점수는 원정 점수, 완주 1번');
    const up = B.recordTrip({ trip: { total: 120, stars: 2, time: 80, end: 'up', floors: [{ floor: 1, ok: 1 }] }, hub: true, members });
    ok(up.team && up.team.rank === 2 && B._data().acc.jw.feats.trip === 1 && !up.p[1].best && up.p[1].prevBest === 600, '1층에서 올라간 원정: 명예의 전당 2위, 완주는 안 셈');
    ok(B.recordTrip({ trip, hub: true, tuned: true, members }).why === 'tuned' && B.hall().length === 2, '조작감을 바꾼 원정은 안 남김');
    for (let i = 0; i < 9; i++) B.recordTrip({ trip, hub: true, members });
    ok(B._data().acc.jw.feats.trip === 10 && titleOf(B.view('jw'), 'abyss').got > 0, '원정 완주 10번째에 심연의 단골');
    B.flush();
    const D = Records.create(path.dirname(B.file), quiet);
    ok(D.hall()[0].trip === 1 && D.hall()[0].floors === 3 && D.hall()[0].end === 'clear', '다시 열어도 원정 칸(통과한 층 수 · 끝난 까닭)이 그대로');
  }
  { // (스테이지) 스테이지마다 명예의 전당 (빠른 순) · 내 기록 · 구역 칭호. 스테이지 판은 전체 명예의 전당 · 개인 최고에 안 들어감
    const B = Records.create(tmp('stage'), quiet), Z = require(path.join(ROOT, 'stages', 'defs.js')).ZONES[0];
    let r = R({ score: 150, starN: 3 }), m = team([{ acct: 's1' }, { bot: 1 }], r);
    const a = B.recordRun(info(r, m, { time: 60, stage: { id: '1-1', n: 1, zone: 1 } }));
    ok(a.kept && a.team && a.team.rank === 1 && a.team.stage === '1-1' && B.hall(5).length === 0 && B.stageHall('1-1').length === 1, '스테이지 판은 그 스테이지의 명예의 전당에만 (전체 명예의 전당 · 개인 최고 점수는 그대로)', a.team && `${a.team.rank}위`);
    r = R({ score: 999, starN: 1 }); m = team([{ acct: 's1' }], r);
    const b = B.recordRun(info(r, m, { time: 75, stage: { id: '1-1', n: 1, zone: 1 } }));
    ok(b.team && b.team.rank === 2 && b.team.prev === 60, '스테이지 명예의 전당은 점수가 아니라 가장 빠른 순', b.team && `75초는 ${b.team.rank}위`);
    const v = B.view('s1');
    ok(v.stg['1-1'] && v.stg['1-1'].t === 60 && v.stg['1-1'].stars === 3 && v.stg['1-1'].n === 2 && v.stg['1-1'].score === 999 && !v.sum.best, '내 스테이지 기록: 가장 빠른 시간 · 가장 많은 별 · 가장 높은 점수 · 깬 횟수', JSON.stringify(v.stg['1-1']));
    r = R({ ok: false, score: 10 }); m = team([{ acct: 's1' }], r);
    ok(!B.recordRun(info(r, m, { time: 0, stage: { id: '1-2', n: 2, zone: 1 } })).team && !B.stageHall('1-2').length, '실패한 스테이지 판은 명예의 전당에 안 들어감');
    for (const d of Z.stages) { r = R({ score: 100, starN: 3 }); m = team([{ acct: 's2' }], r); B.recordRun(info(r, m, { time: 50, stage: { id: d.id, n: d.n, zone: 1 } })); }
    const v2 = B.view('s2'), t1 = titleOf(v2, 'zone1'), t2 = titleOf(v2, 'zone1star');
    ok(t1 && t1.got && t2 && t2.got, `1구역 ${Z.stages.length}개를 별 셋으로 다 깨면 "${t1 && t1.name}" · "${t2 && t2.name}"`);
    const v3 = B.view('s1');
    ok(!titleOf(v3, 'zone1').got && titleOf(v3, 'zone1').cur === 1 && titleOf(v3, 'zone1').goal === Z.stages.length, `한 개만 깨면 1구역 정복은 1/${Z.stages.length}`, `${titleOf(v3, 'zone1').cur}/${titleOf(v3, 'zone1').goal}`);
  }
  { // 다시 켜도 그대로 · 깨진 파일 · 이상한 이름 · 한도
    const dir = tmp('disk'), B = Records.create(dir, quiet);
    const r = R(); B.recordRun(info(r, team([{ acct: 'p', revives: 4 }, { acct: '__proto__' }, { acct: 'constructor' }], r)));
    B.wear('p', 'helper'); B.flush();
    const C = Records.create(dir, quiet);
    ok(JSON.stringify(C.view('p')) === JSON.stringify(B.view('p')) && C.hall().length === 1 && C.view('p').wear === 'helper', '저장하고 다시 열어도 같은 기록 · 대표 칭호');
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8'));
    ok(Object.keys(j.acc).join() === 'p' && j.v === 1 && ({}).revives === undefined, "'__proto__' · 'constructor' 같은 계정 이름은 안 씀");
    fs.writeFileSync(path.join(dir, 'records.json'), '{"v":1,"acc":{"p":{"runs":3,"titles":{"__proto__":{"x":1},"first":5}}},"hall":[{"score":"x"}]}');
    const E = Records.create(dir, quiet);
    ok(E.view('p').sum.runs === 3 && titleOf(E.view('p'), 'first').got === 5 && E.hall().length === 0 && ({}).x === undefined, '이상한 칸(__proto__ · 숫자 아닌 점수)은 버리고 읽음');
    fs.writeFileSync(path.join(dir, 'records.json'), '{"v":1,"acc":{"p":');
    const logs = []; const F = Records.create(dir, { log: (s) => logs.push(s) });
    const aside = fs.readdirSync(dir).filter((n) => n.startsWith('records.json.broken-'));
    ok(aside.length === 1 && !fs.existsSync(path.join(dir, 'records.json')) && F.view('p').sum.runs === 0 && logs.some((s) => s.includes('깨져')), '깨진 파일은 덮어쓰지 않고 옆에 옮겨 둠', aside[0]);
    const G = Records.create(tmp('cap'), { log: () => {} });
    for (let i = 0; i < Records.MAX_ACC; i++) G._data().acc['u' + i] = JSON.parse(JSON.stringify(G._data().acc['u0'] || { runs: 0 }));
    const r2 = R(); const x = G.recordRun(info(r2, team([{ acct: 'late' }], r2)));
    ok(Object.keys(G._data().acc).length === Records.MAX_ACC && !x.p[1], `계정이 ${Records.MAX_ACC}개면 새 계정은 기록하지 않음`);
  }
  { // 꺼질 때 마저 저장 (300ms 모으기 전에 끝나도)
    const dir = tmp('exit');
    const code = `const B = require(${JSON.stringify(path.join(ROOT, 'records.js'))}).create(${JSON.stringify(dir)}, { log() {} });
      const r = { ok: true, floor: 1, gems: 10, total: 35, oil: 10, score: 11, stuns: 0, deaths: 0, starN: 1, titles: [], players: [{ id: 1, mined: 3, revives: 0, falls: 0, stuns: 0, dead: 0 }] };
      B.recordRun({ r, time: 99, hub: true, members: [{ id: 1, name: 'x', acct: 'quick', bot: false, moved: true }] }); process.exit(0);`;
    spawnSync(process.execPath, ['-e', code]);
    let j = null; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8')); } catch { /* 없음 */ }
    ok(j && j.acc.quick && j.acc.quick.runs === 1, '기록하자마자 꺼져도 파일에 남음');
  }
}

// ---------- 진짜 서버 ----------
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(port) {
  const WebSocket = require(path.join(ROOT, 'node_modules', 'ws'));
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), box = { ws, msgs: [], waits: [] };
  ws.on('message', (d) => { let m; try { m = JSON.parse(String(d)); } catch { return; } if (m.t === 'f') return; box.msgs.push(m); for (const w of box.waits.slice()) if (w.f(m)) { box.waits.splice(box.waits.indexOf(w), 1); w.res(m); } });
  box.send = (m) => ws.send(JSON.stringify(m));
  box.wait = (f, ms, what) => new Promise((res, rej) => { const w = { f, res }; box.waits.push(w); setTimeout(() => { const i = box.waits.indexOf(w); if (i >= 0) { box.waits.splice(i, 1); rej(new Error('기다리다 시간 초과: ' + what)); } }, ms); });
  box.open = new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
  return box;
}
function startServer(env) {
  const out = [];
  const ch = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env: Object.assign({}, process.env, env), stdio: ['ignore', 'pipe', 'pipe'] });
  ch.stdout.on('data', (d) => out.push(String(d))); ch.stderr.on('data', (d) => out.push(String(d)));
  ch.out = out;
  ch.ready = new Promise((res) => { const t = setInterval(() => { if (out.join('').includes('켜졌어요')) { clearInterval(t); res(); } }, 50); });
  return ch;
}
const stop = (ch) => new Promise((res) => { if (ch.exitCode !== null) return res(); ch.once('exit', res); ch.kill('SIGTERM'); });

async function e2e() {
  console.log('\n진짜 서버 + 가짜 허브 (봇 셋이 1층을 끝까지, 1분 40초쯤)');
  // (8단계 원정: 층을 마치면 투표가 열리고, 원정이 끝나야 명예의 전당 · 최고 점수에 올라감.
  //  여기서는 1층 결과가 뜨면 큰 화면 시험용 { t: 'decide', down: 0 }으로 바로 올라가게 해서 원정을 1층에서 끝냄)
  const S = require(path.join(ROOT, 'sim.js'));
  const hubPort = await freePort(), port = await freePort(), dir = tmp('e2e');
  const hub = spawn(process.execPath, [path.join(__dirname, 'fakehub.js')], { env: Object.assign({}, process.env, { PORT: String(hubPort) }), stdio: 'ignore' });
  const env = { PORT: String(port), NO_OPEN: '1', BOTS: '3', CAVE: 'random', HUB_URL: `http://127.0.0.1:${hubPort}`, HUB_PORT: String(hubPort), DATA_DIR: dir, REC_TEST_BOTS: 'botA,botB' };
  let srv = startServer(env), host, phone, phone2;
  try {
    await srv.ready;
    host = client(port); await host.open; host.send({ t: 'host' });
    const first = await host.wait((m) => m.t === 'result' && m.r, 200000, '1층 결과');
    ok(first.next === 'vote' && first.trip && first.trip.vote && first.trip.vote.next === 2 && first.rec && !first.rec.team, '(8단계) 1층을 마치면 투표가 열리고, 명예의 전당은 원정이 끝날 때', first.trip && `투표 ${first.trip.vote && first.trip.vote.left}초`);
    host.send({ t: 'decide', down: 0 });
    const res = await host.wait((m) => m.t === 'result' && m.r && m.key === first.key && m.trip && m.trip.end === 'up', 10000, '원정 끝 결과');
    ok(res.next === 'new' && res.trip.total === res.r.score && res.again > 0, '투표로 올라가면 같은 결과 화면에 원정 끝 · 다시 하기 (다음은 새 원정)', `원정 점수 ${res.trip.total}`);
    const rec = res.rec, ids = rec ? Object.keys(rec.p) : [];
    ok(rec && rec.kept === 1 && rec.why === '' && ids.length === 2, '봇만 한 판이라도 시험용 계정 둘은 기록됨 (셋째 봇은 안 셈)', rec && `통과 ${rec.time}초, 점수 ${res.r.score}`);
    ok(rec && rec.time > 20 && rec.time < 150 && rec.team && rec.team.rank === 1, '통과 시간 · 명예의 전당 1위');
    ok(rec && ids.every((id) => ['botA', 'botB'].includes(rec.p[id].acct) && rec.p[id].got.some((g) => g.id === 'first')), '둘 다 첫 발자국을 얻음', rec && rec.p[ids[0]].got.map((g) => g.name).join(', '));
    await stop(srv); // 결과 바로 뒤에 끄기 (300ms 모으기 전)
    let j = null; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8')); } catch { /* 없음 */ }
    ok(j && j.acc.botA && j.acc.botA.runs === 1 && j.acc.botB.runs === 1 && j.hall.length === 1 && j.hall[0].bots === 1 && j.hall[0].who.length === 3 && j.hall[0].trip === 1 && j.hall[0].floors === 1 && j.hall[0].end === 'up', '결과 바로 뒤에 꺼도 records.json에 남음 (명예의 전당: 원정 하나, 3명 중 봇 1)');
    // 다시 켜기: 로그인한 폰이 내 기록을 받음
    srv = startServer(Object.assign({}, env, { REC_TEST_BOTS: '', BOTS: '0' })); await srv.ready;
    host = client(port); await host.open; host.send({ t: 'host' });
    const st = await host.wait((m) => m.t === 'state', 5000, '큰 화면 상태');
    ok(Array.isArray(st.hall) && st.hall.length === 1 && st.hall[0].who.some((w) => w[1] === 'botA'), '다시 켜도 큰 화면 상태에 명예의 전당');
    phone = client(port); await phone.open;
    phone.send({ t: 'rec' });
    const guest = await phone.wait((m) => m.t === 'rec', 3000, '손님 rec');
    ok(guest.r === null && guest.hub === 1, '로그인 전에는 r = null, hub = 1');
    phone.send({ t: 'auth', hub: 'faketoken-botA' });
    const mine = await phone.wait((m) => m.t === 'rec' && m.r, 5000, '로그인 rec');
    ok(mine.r.id === 'botA' && mine.r.sum.runs === 1 && mine.r.titles.length === Records.TITLES.length && mine.r.shown, '로그인하면 내 기록 (판 1 · 칭호 모두 · 대표 칭호)', mine.r.shown && mine.r.shown.name);
    phone.send({ t: 'wear', id: 'first' });
    const worn = await phone.wait((m) => m.t === 'rec' && m.r && m.r.wear === 'first', 3000, '대표 칭호');
    ok(worn.r.shown.id === 'first', "대표 칭호 고르기 → 새 'rec'");
    phone.send({ t: 'join', key: 'checkrecphone01', name: '시험폰' });
    const you = await phone.wait((m) => m.t === 'you' && m.id, 3000, '참가');
    const st2 = await host.wait((m) => m.t === 'state' && m.players.some((p) => p.id === you.id && p.title), 3000, '큰 화면 칭호');
    ok(st2.players.find((p) => p.id === you.id).title.id === 'first', '큰 화면 참가자 목록에 대표 칭호');
    host.send({ t: 'hall' });
    const hall = await host.wait((m) => m.t === 'hall', 3000, '명예의 전당 판');
    ok(hall.runs.length === 1 && hall.top.clears.some((x) => x[0] === 'botA') && hall.top.titles.length === 2, "큰 화면 { t: 'hall' } → 상위 판 + 계정 순위");
    // 조작감을 바꾼 판: 탐험대를 승강기에 옮겨 바로 끝냄 (G와 같음. 승강기 자리는 지금 동굴에서: 6단계부터 기본은 무작위 동굴)
    // (손님 폰을 하나 더 넣어 사람 둘로. 5단계에는 혼자면 봇이 저절로 붙었는데 2026-12-08부터는 시범 봇 +로 넣을 때만. 둘이어도 그대로 시험됨)
    phone2 = client(port); await phone2.open; phone2.send({ t: 'join', key: 'checkrecphone02', name: '손님폰' });
    const you2 = await phone2.wait((m) => m.t === 'you' && m.id, 3000, '둘째 폰 참가');
    // (층을 마치고 '다시 하기'를 하면 무작위 동굴은 새 동굴이 되니까 옮길 때마다 지금 동굴의 승강기 자리를 봄)
    const place = () => { const L = S.parseCave(host.msgs.filter((m) => m.t === 'cave').pop().cave).lift; for (const id of [you.id, you2.id]) host.send({ t: 'place', id, x: (L.x0 + L.x1) / 2, y: L.y - 0.3 }); };
    phone.send({ t: 'in', x: 1, y: 0 }); await sleep(300); phone.send({ t: 'in', x: 0, y: 0 });
    host.send({ t: 'tune', k: 'WALK', v: 7 }); place();
    const r2 = await host.wait((m) => m.t === 'result' && m.r, 15000, '조작감 바꾼 판 결과');
    ok(r2.rec && r2.rec.kept === 0 && r2.rec.why === 'tuned', '조작감을 바꾼 판은 기록 안 함 (why tuned)');
    host.send({ t: 'again' }); await sleep(200); // (투표 중에는 '다시 하기'가 안 먹음)
    ok(!host.msgs.slice(host.msgs.indexOf(r2) + 1).some((m) => m.t === 'result' && m.r === null), "투표 중에는 큰 화면 '다시 하기'가 안 먹음");
    phone.send({ t: 'vote', down: 0 }); phone2.send({ t: 'vote', down: 1 }); // 1:1 동률 → 둘 다 눌러서 2초 뒤 올라감
    const v2 = await host.wait((m) => m.t === 'result' && m.r && m.key === r2.key && m.trip && m.trip.end, 6000, '동률 투표 끝');
    ok(v2.trip.end === 'up' && v2.rec.why === 'tuned', '동률이면 올라감 (원정 끝, 조작감을 바꿔서 원정 기록도 안 함)');
    host.send({ t: 'tuneReset' }); host.send({ t: 'again' }); await sleep(300);
    phone.send({ t: 'in', x: 1, y: 0 }); await sleep(300); phone.send({ t: 'in', x: 0, y: 0 }); place();
    const r3 = await host.wait((m) => m.t === 'result' && m.r && m.key !== r2.key, 15000, 'G로 옮긴 판 결과');
    ok(r3.rec && r3.rec.kept === 0 && r3.rec.why === 'moved', '기본값으로 되돌린 다음 판에서 G로 옮기면 기록 안 함 (why moved)');
    phone.send({ t: 'hello', key: 'checkrecphone01' });
    const again = await phone.wait((m) => m.t === 'result' && m.r && m.rec, 3000, '다시 붙은 폰 결과');
    ok(again.rec.why === 'moved', '다시 붙은 폰도 같은 rec을 받음');
    await stop(srv);
    j = JSON.parse(fs.readFileSync(path.join(dir, 'records.json'), 'utf8'));
    ok(j.acc.botA.runs === 1 && j.acc.botA.wear === 'first' && !j.acc.checkrec && j.hall.length === 1, '기록 안 한 판은 파일에도 없음, 대표 칭호는 저장됨');
  } catch (e) {
    ok(false, '진짜 서버 시험', e.message);
    console.log(srv.out.join('').split('\n').slice(-15).join('\n'));
  } finally {
    for (const c of [host, phone, phone2]) if (c) try { c.ws.close(); } catch { /* 무시 */ }
    await stop(srv); hub.kill();
  }
}

(async () => {
  const t0 = Date.now();
  unit();
  if (!process.argv.includes('--unit')) await e2e();
  console.log(`\n${fail ? '실패 있음' : '모두 통과'}: 통과 ${pass} · 실패 ${fail} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  process.exit(fail ? 1 : 0);
})();
