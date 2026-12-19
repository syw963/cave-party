// 스테이지 진짜 서버 검사: node tools/check-stages.js   (1분쯤)
// 1) 봇 셋 (STAGE_BOTS_COUNT=1: 시험이라 봇만 한 판도 셈): 처음은 1-1, 잠긴 스테이지는 못 고름, 1-1을 깨면 진행 파일에 남고 1-2가 열림,
//    봇만이면 3초 뒤 다음 스테이지로, 시험용 모두 열기를 켜면 잠긴 스테이지도 고름
// 2) 다시 켜면 안 깬 첫 스테이지(1-2)부터. 폰 하나: G로 옮겨 깬 판은 진행에 안 셈, 폰으로 '한 번 더'를 고르면 같은 스테이지를 처음부터,
//    편집 화면 API로 지도를 고쳐 저장하면 다음 판부터 새 지도
// 3) 1구역을 다 깬 진행으로 켜서 1-10을 끝내면 "다음"이 2구역 첫 스테이지(2-1, 2층 버섯 호수), 고르기 목록은 3구역
// 4) 30개를 다 깬 진행으로 마지막 3-10을 끝내면 엔딩(모든 구역 진행)과 "별 모으기" 투표 (별이 모자란 첫 스테이지로)
// 진짜 stages/zone1.json은 안 건드림 (임시 폴더에 복사해서 STAGES_DIR로)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const S = require(path.join(ROOT, 'sim.js'));

let pass = 0, fail = 0;
function ok(c, what, info) { if (c) pass++; else fail++; console.log(`  ${c ? '통과' : '실패'}  ${what}${info ? `  (${info})` : ''}`); }
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(port) {
  const WebSocket = require(path.join(ROOT, 'node_modules', 'ws'));
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), box = { ws, msgs: [], waits: [] };
  ws.on('message', (d) => { let m; try { m = JSON.parse(String(d)); } catch { return; } if (m.t === 'f') return; box.msgs.push(m); for (const w of box.waits.slice()) if (w.f(m)) { box.waits.splice(box.waits.indexOf(w), 1); w.res(m); } });
  box.send = (m) => ws.send(JSON.stringify(m));
  box.wait = (f, ms, what) => new Promise((res, rej) => { const w = { f, res }; box.waits.push(w); setTimeout(() => { const i = box.waits.indexOf(w); if (i >= 0) { box.waits.splice(i, 1); rej(new Error('기다리다 시간 초과: ' + what)); } }, ms); });
  box.last = (t) => box.msgs.filter((m) => m.t === t).pop();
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
function post(port, p, body) {
  return new Promise((res, rej) => {
    const data = JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port, path: p, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); });
    req.on('error', rej); req.end(data);
  });
}
const readProg = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'stages.json'), 'utf8')).done; } catch { return {}; } };

async function main() {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cave-stg-e2e-')), sdir = path.join(dir, 'stages'), data = path.join(dir, 'data');
  fs.mkdirSync(sdir); fs.copyFileSync(path.join(ROOT, 'stages', 'zone1.json'), path.join(sdir, 'zone1.json'));
  const env = { PORT: String(port), NO_OPEN: '1', BOTS: '3', DATA_DIR: data, STAGES_DIR: sdir, STAGE_BOTS_COUNT: '1', CAVE: '', STAGE: '', STAGES_OPEN: '' };
  let srv = startServer(env), host, phone;
  try {
    console.log('\n1) 봇 셋이 1-1을 끝까지 (30초쯤)');
    await srv.ready;
    host = client(port); await host.open; host.send({ t: 'host' });
    const c0 = await host.wait((m) => m.t === 'cave', 5000, '동굴');
    const L0 = c0.stages[0].stages;
    ok(c0.id === 'stage' && c0.stage && c0.stage.id === '1-1' && c0.cave.stage === '1-1', '처음 켜면 스테이지 1-1 (기본이 스테이지)', c0.stage && `${c0.stage.id} ${c0.stage.name}`);
    ok(L0[0].open && !L0[1].open && L0.length === 10 && L0.every((s) => s.ready), '고르기 목록: 10개 모두 준비됨, 1-1만 열림');
    host.send({ t: 'stage', id: '1-4' }); await sleep(600);
    ok(host.last('cave').stage.id === '1-1', '잠긴 스테이지(1-4)는 고를 수 없음');
    const r1 = await host.wait((m) => m.t === 'result' && m.r && m.stage, 90000, '1-1 결과');
    ok(r1.r.ok && r1.stage.id === '1-1' && r1.stage.counted === 1 && r1.stage.prog && r1.stage.prog.first && r1.stage.prog.opened, '1-1을 깨면 처음 깸 · 1-2 열림 (진행에 셈)', `별 ${r1.r.starN}개`);
    ok(r1.next === 'vote' && r1.stage.vote && r1.stage.vote.to && r1.stage.vote.to.id === '1-2' && r1.stage.next.open, '결과에 "다음 스테이지 · 한 번 더" 투표', r1.stage.vote && `${r1.stage.vote.left}초`);
    const st = await host.wait((m) => m.t === 'stages', 3000, '목록 바뀜').catch(() => null);
    ok(st || host.msgs.some((m) => m.t === 'stages' && m.list[0].stages[1].open), '큰 화면 고르기 목록이 바로 바뀜 (1-2 열림)');
    await sleep(500);
    const p1 = readProg(data)['1-1'];
    ok(p1 && p1.n === 1 && p1.t > 10 && p1.stars === r1.r.starN, '진행 파일(DATA_DIR/stages.json)에 남음', p1 && `${p1.t}초 · 별 ${p1.stars}`);
    const c1 = await host.wait((m) => m.t === 'cave' && m.stage && m.stage.id === '1-2', 8000, '1-2로');
    ok(c1 && c1.cave.name.startsWith('1-2'), '봇만이면 3초 뒤 봇이 "다음 스테이지"를 골라 1-2로');
    host.send({ t: 'stageOpen', on: 1 }); await sleep(200); host.send({ t: 'stage', id: '1-7' });
    const c2 = await host.wait((m) => m.t === 'cave' && m.stage && m.stage.id === '1-7', 3000, '1-7로').catch(() => null);
    ok(c2 && c2.stageOpen === 1, '시험용 "잠긴 스테이지도 고를 수 있게"를 켜면 1-7도 고름');
    await stop(srv);

    console.log('\n2) 다시 켜서 폰 하나로');
    srv = startServer(Object.assign({}, env, { BOTS: '0', STAGE_BOTS_COUNT: '' })); await srv.ready;
    host = client(port); await host.open; host.send({ t: 'host' });
    const c3 = await host.wait((m) => m.t === 'cave', 5000, '동굴');
    ok(c3.stage.id === '1-2' && c3.stageOpen === 0, '다시 켜면 안 깬 첫 스테이지(1-2)부터 (모두 열기는 꺼짐)');
    phone = client(port); await phone.open;
    const key = 'stgtest' + Math.random().toString(36).slice(2, 10);
    phone.send({ t: 'hello', key }); phone.send({ t: 'join', key, name: '시험' });
    const you = await phone.wait((m) => m.t === 'you' && m.id, 3000, '참가');
    const me = await phone.wait((m) => m.t === 'me', 3000, '폰 상태');
    ok(me.sg === '1-2', '폰 위쪽에 스테이지 번호', me.sg);
    host.send({ t: 'stageOpen', on: 1 }); await sleep(200); // (옮긴 판은 진행에 안 세니까 투표가 열리게)
    const lift = S.parseCave(host.last('cave').cave).lift;
    host.send({ t: 'place', id: you.id, x: (lift.x0 + lift.x1) / 2, y: lift.y - 0.3 });
    const r2 = await phone.wait((m) => m.t === 'result' && m.r, 20000, '1-2 결과');
    ok(r2.r.ok && r2.stage.counted === 0 && !r2.stage.prog && !readProg(data)['1-2'], 'G로 옮겨서 깬 판은 진행에 안 셈');
    ok(r2.stage.vote, '폰 결과 화면에도 투표');
    // 편집 화면 API: 지도를 고쳐 저장 (다음 판부터)
    const raw = JSON.parse(fs.readFileSync(path.join(sdir, 'zone1.json'), 'utf8')).stages.find((s) => s.id === '1-2').cave;
    const rows = raw.rows.slice(), y = rows.findIndex((r) => r.includes('S')), x = rows[y].indexOf('S');
    rows[y - 1] = rows[y - 1].slice(0, x + 1) + '@' + rows[y - 1].slice(x + 2);
    const sv = await post(port, '/api/stages', { id: '1-2', cave: Object.assign({}, raw, { rows }), bots: false });
    const bad = await post(port, '/api/stages', { id: '1-2', cave: Object.assign({}, raw, { rows: raw.rows.map((r) => r.replace(/E/g, '#')) }), bots: false });
    ok(sv.ok && !bad.ok && /승강기/.test(bad.why), '편집 화면에서 고친 지도 저장 (승강기 가는 길이 없으면 거절)', bad.why);
    phone.send({ t: 'vote', down: 0 });
    const end = await host.wait((m) => m.t === 'ev' && m.e.some((e) => e.k === 'voteEnd'), 20000, '투표 끝');
    const ve = end.e.find((e) => e.k === 'voteEnd');
    await sleep(300);
    const c4 = host.last('cave');
    ok(ve.down === 0 && c4.stage.id === '1-2', '폰으로 "한 번 더"를 고르면 같은 스테이지를 처음부터');
    ok(c4.cave.rows[y - 1] === rows[y - 1], '다시 할 때 고쳐 저장한 지도로');
    for (const c of [host, phone]) try { c.ws.close(); } catch { /* 무시 */ }
    await stop(srv);

    console.log('\n3) 1구역을 다 깬 진행으로 1-10 → 2구역');
    for (const n of [2, 3]) fs.copyFileSync(path.join(ROOT, 'stages', `zone${n}.json`), path.join(sdir, `zone${n}.json`));
    const done = {}; for (let i = 1; i <= 10; i++) done[`1-${i}`] = { stars: 1, t: 60, score: 10, n: 1, at: i, last: i };
    fs.writeFileSync(path.join(data, 'stages.json'), JSON.stringify({ done }));
    srv = startServer(Object.assign({}, env, { BOTS: '0', STAGE_BOTS_COUNT: '', STAGE: '1-10' })); await srv.ready;
    host = client(port); await host.open; host.send({ t: 'host' });
    const c5 = await host.wait((m) => m.t === 'cave', 5000, '동굴');
    const Lz = c5.stages;
    ok(c5.stage.id === '1-10' && Lz.length === 3 && Lz.every((z) => z.stages.length === 10 && z.stages.every((s) => s.ready)) && Lz[1].stages[0].open && !Lz[1].stages[1].open && !Lz[2].stages[0].open,
      '고르기 목록이 3구역 30개 (1구역을 다 깨면 2-1만 열림)', Lz.map((z) => `${z.n}구역 ${z.stages.filter((s) => s.open).length}/${z.stages.length}`).join(' · '));
    phone = client(port); await phone.open;
    const key3 = 'stgtest' + Math.random().toString(36).slice(2, 10);
    phone.send({ t: 'hello', key: key3 }); phone.send({ t: 'join', key: key3, name: '시험' });
    const you3 = await phone.wait((m) => m.t === 'you' && m.id, 3000, '참가');
    await phone.wait((m) => m.t === 'me', 3000, '폰 상태');
    const lift3 = S.parseCave(c5.cave).lift;
    host.send({ t: 'place', id: you3.id, x: (lift3.x0 + lift3.x1) / 2, y: lift3.y - 0.3 });
    const r3 = await phone.wait((m) => m.t === 'result' && m.r, 20000, '1-10 결과');
    ok(r3.r.ok && r3.stage.zoneDone === 1 && r3.stage.n === r3.stage.of && r3.stage.vote && r3.stage.vote.to && r3.stage.vote.to.id === '2-1', '1-10 결과: 1구역 끝 표시 · 투표는 2-1로', r3.stage.vote && r3.stage.vote.to && r3.stage.vote.to.id);
    phone.send({ t: 'vote', down: 1 });
    const c6 = await host.wait((m) => m.t === 'cave' && m.stage && m.stage.id === '2-1', 8000, '2-1로');
    ok(c6.stage.zone === 2 && c6.stage.n === 1 && c6.cave.floor === 2 && /[~CB]/.test(c6.cave.rows.join('')), '"다음"을 고르면 2-1 호숫가 (2층 버섯 호수 지도 · 위험)', `${c6.stage.zname} · ${c6.cave.floor}층`);
    for (const c of [host, phone]) try { c.ws.close(); } catch { /* 무시 */ }
    await stop(srv);

    console.log('\n4) 30개를 다 깬 진행으로 마지막 3-10 → 엔딩 · 별 모으기');
    const all = {}; for (const z of [1, 2, 3]) for (let i = 1; i <= 10; i++) all[`${z}-${i}`] = { stars: `${z}-${i}` === '2-4' ? 1 : 3, t: 60, score: 10, n: 1, at: z * 10 + i, last: z * 10 + i };
    fs.writeFileSync(path.join(data, 'stages.json'), JSON.stringify({ done: all }));
    srv = startServer(Object.assign({}, env, { BOTS: '0', STAGE_BOTS_COUNT: '', STAGE: '3-10' })); await srv.ready;
    host = client(port); await host.open; host.send({ t: 'host' });
    const c7 = await host.wait((m) => m.t === 'cave', 5000, '동굴');
    phone = client(port); await phone.open;
    const key4 = 'stgtest' + Math.random().toString(36).slice(2, 10);
    phone.send({ t: 'hello', key: key4 }); phone.send({ t: 'join', key: key4, name: '시험' });
    const you4 = await phone.wait((m) => m.t === 'you' && m.id, 3000, '참가');
    await phone.wait((m) => m.t === 'me', 3000, '폰 상태');
    const lift4 = S.parseCave(c7.cave).lift;
    host.send({ t: 'place', id: you4.id, x: (lift4.x0 + lift4.x1) / 2, y: lift4.y - 0.3 });
    const r4 = await host.wait((m) => m.t === 'result' && m.r, 20000, '3-10 결과');
    const a4 = r4.stage.all || {};
    ok(r4.r.ok && r4.stage.final === 1 && !r4.stage.next && a4.cleared === 30 && a4.of === 30 && a4.stars === 88 && a4.zones.length === 3, '3-10 결과에 엔딩: 마지막 스테이지 · 30개 모두 깸 · 별 88/90', `${a4.cleared}/${a4.of} · 별 ${a4.stars}`);
    ok(r4.stage.vote && r4.stage.vote.loop === 1 && r4.stage.vote.to && r4.stage.vote.to.id === '2-4', '마지막 스테이지 뒤 투표는 "별 모으기": 별이 모자란 첫 스테이지(2-4)로', r4.stage.vote && r4.stage.vote.to && r4.stage.vote.to.id);
    phone.send({ t: 'vote', down: 1 });
    const c8 = await host.wait((m) => m.t === 'cave' && m.stage && m.stage.id === '2-4', 8000, '2-4로');
    ok(c8 && c8.stage.id === '2-4', '"별 모으기"를 고르면 2-4로');
  } catch (e) {
    fail++; console.log('  실패  ' + e.message);
    console.log(srv.out.join('').split('\n').slice(-25).join('\n'));
  } finally {
    for (const c of [host, phone]) if (c) try { c.ws.close(); } catch { /* 무시 */ }
    await stop(srv);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(fail ? `\n실패 있음: 통과 ${pass} · 실패 ${fail}\n` : `\n모두 통과: 통과 ${pass}\n`);
  process.exit(fail ? 1 : 0);
}
main();
