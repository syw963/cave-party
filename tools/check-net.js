// 폰 연결 검사 (진짜 서버로): node tools/check-net.js   (25초쯤)
// - 폰 전파가 끊기면 탐험가가 멈추는지: 스틱을 되풀이해 보내는 화면(hello의 beat)만 0.25초 조용하면 놓은 것으로. 되풀이하는 동안은 계속 걷고, 옛 화면 · 키보드는 예전처럼 계속
// - 점프: 확실한 길('j')과 스틱에 실린 횟수(j) 가운데 먼저 온 쪽으로 한 번만, 'j'가 늦어도 스틱이 메움, 누른 지 오래면 안 뜀, 다시 이으면 횟수도 처음부터
// - 끊기면 방패를 내림 · 상태 글자를 너무 자주 안 보냄 · 지연 재기 · 화면 파일 gzip과 ETag
// - 허브(../party-hub 또는 HUB_DIR)에 빠른 길(link/server.js)이 있으면 그것을 켠 서버로도 한 번 더 (웹소켓으로 가는 길만. WebRTC는 진짜 브라우저로)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const WebSocket = require(path.join(ROOT, 'node_modules', 'ws'));

let pass = 0, fail = 0;
function ok(c, what, info) { if (c) pass++; else fail++; console.log(`  ${c ? '통과' : '실패'}  ${what}${info ? `  (${info})` : ''}`); }
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (port, p, headers) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port, path: p, headers }, (r) => { const b = []; r.on('data', (c) => b.push(c)); r.on('end', () => res({ code: r.statusCode, h: r.headers, body: Buffer.concat(b) })); }).on('error', rej));
function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), box = { ws, msgs: [], f: null, id: 0 };
  ws.on('message', (d) => { let m; try { m = JSON.parse(String(d)); } catch { return; } m.at = performance.now(); if (m.t === 'f') { box.f = m; if (box.onF) box.onF(m); return; } box.msgs.push(m); if (m.t === 'you') box.id = m.id; });
  box.send = (m) => ws.send(JSON.stringify(m));
  box.open = new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
  return box;
}

async function run(hubDir) {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cave-net-'));
  const env = Object.assign({}, process.env, { PORT: String(port), NO_OPEN: '1', DATA_DIR: dir, STAGE: '1-1', CAVE: '', BOTS: '0' });
  for (const k of ['HUB_URL', 'HUB_PORT', 'HUB_DIR', 'NET_MS']) delete env[k]; if (hubDir) env.HUB_DIR = hubDir;
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] }); let out = ''; srv.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 200 && !out.includes('켜졌어요'); i++) await sleep(50);
  const all = [];
  try {
    const open = async () => { const c = client(port); all.push(c); await c.open; return c; };
    const host = await open(); host.send({ t: 'host' });
    const join = async (key, beat) => { const c = await open(); c.send({ t: 'hello', key, beat }); c.send({ t: 'join', key, name: key.slice(0, 5) }); await sleep(200); return c; };
    const P = (c) => host.f.p.find((q) => q[0] === c.id), vx = (c) => Math.abs(P(c)[3]);
    let jumps = null; host.onF = (m) => { if (!jumps) return; for (const q of m.p) { const up = q[4] < -1, j = jumps[q[0]] || (jumps[q[0]] = { n: 0, up: false }); if (up && !j.up) j.n++; j.up = up; } };
    const count = async (c, f, ms) => { jumps = {}; await f(); await sleep(ms || 900); const n = (jumps[c.id] || { n: 0 }).n; jumps = null; return n; };

    const a = await join('netphoneA', 1), b = await join('netphoneB');
    ok(a.id && b.id && a.msgs.some((m) => m.t === 'you' && m.net === 33), "'you'에 스틱 보내는 간격(net)");
    ok(a.msgs.some((m) => m.t === 'link') === !!hubDir, hubDir ? '빠른 길을 알리는 소식이 옴' : '허브 없이는 빠른 길 소식이 없음');
    // 스틱
    a.send({ t: 'in', x: 1, y: 0 }); b.send({ t: 'in', x: 1, y: 0 });
    await sleep(200); const v0 = vx(a); await sleep(400);
    ok(v0 > 3 && vx(a) < 0.01 && vx(b) > 3, '0.6초 조용하면 되풀이하는 화면의 탐험가만 멈춤 (옛 화면은 계속 걸음)', `0.2초 ${v0.toFixed(1)}, 0.6초 ${vx(a).toFixed(1)} · 옛 화면 ${vx(b).toFixed(1)} m/s`);
    b.send({ t: 'in', x: -1, y: 0 }); let low = 9; await sleep(300); // (둘 다 왼쪽으로 돌아감)
    a.send({ t: 'in', x: -1, y: 0 }); await sleep(150);
    for (let i = 0; i < 14; i++) { a.send({ t: 'in', x: i % 2 ? -1 : -0.99, y: 0 }); await sleep(66); if (i < 5) low = Math.min(low, vx(a)); }
    ok(low > 3, '되풀이해 보내는 동안은 멈칫하지 않음', `가장 느릴 때 ${low.toFixed(1)} m/s`);
    a.send({ t: 'in', x: 0, y: 0 }); b.send({ t: 'in', x: 0, y: 0 }); await sleep(400);
    // 점프
    ok(await count(a, () => { a.send({ t: 'in', x: 0, y: 0, j: 1, a: 3 }); a.send({ t: 'j', n: 1, x: 0, y: 0 }); }) === 1, "스틱에 실린 점프가 먼저, 'j'가 나중: 한 번만 뜀");
    ok(await count(a, async () => { a.send({ t: 'j', n: 2, x: 0, y: 0 }); await sleep(120); a.send({ t: 'in', x: 0, y: 0, j: 2, a: 120 }); }) === 1, "'j'가 먼저: 한 번만 뜀");
    ok(await count(a, async () => { a.send({ t: 'in', x: 0, y: 0, j: 3, a: 150 }); await sleep(700); a.send({ t: 'j', n: 3, x: 0, y: 0 }); }) === 1, "'j'가 0.7초 늦어도 스틱이 메우고, 늦게 온 'j'로 또 뛰지 않음");
    ok(await count(a, () => { a.send({ t: 'in', x: 0, y: 0, j: 4, a: 900 }); a.send({ t: 'j', n: 4, x: 0, y: 0 }); }) === 0, '누른 지 0.9초 지난 점프는 뛰지 않음 (끊겼다 이어졌을 때)');
    ok(await count(a, async () => { a.send({ t: 'j', n: 5, x: 0, y: 0 }); await sleep(10); a.send({ t: 'in', x: 0, y: 0, j: 5, a: 900 }); }) === 0, "조용하던 폰의 옛 'j'가 스틱보다 먼저 와도 뛰지 않음");
    ok(await count(a, () => a.send({ t: 'j', n: 6, x: 0, y: 0 })) === 1, "조용하던 폰에서 'j'만 오면 잠깐 기다렸다 뜀");
    ok(await count(b, () => b.send({ t: 'j' })) === 1, '옛 화면의 점프(번호 없음)도 그대로 뜀');
    const x0 = P(a)[1]; await count(a, () => { a.send({ t: 'in', x: 0, y: 0 }); a.send({ t: 'j', n: 7, x: 1, y: 0 }); }, 200);
    ok(P(a)[1] - x0 > 0.3, "'j'와 같이 온 스틱 방향으로 뜀", `${(P(a)[1] - x0).toFixed(2)}m`); await sleep(700);
    // 다시 잇기
    a.ws.terminate(); await sleep(300);
    const a2 = await open(); a2.send({ t: 'hello', key: 'netphoneA', beat: 1 }); await sleep(200);
    ok(a2.id === a.id && await count(a2, () => a2.send({ t: 'in', x: 0, y: 0, j: 1, a: 2 })) === 1, '다시 이으면 같은 탐험가 · 점프 횟수는 처음부터');
    // 모르는 소식 · 지연 재기
    for (const s of ['\u00020,0|', '\u0002x', '{"t":"rtc","id":1}', '{"t":"link","v":1}', '[]', 'null']) a2.ws.send(s);
    a2.msgs.length = 0; a2.send({ t: 'ping', c: 123, rtt: 7 }); await sleep(200);
    ok(a2.ws.readyState === 1, '모르는 소식이 와도 끊지 않음');
    if (!hubDir) ok(a2.msgs.some((m) => m.t === 'pong' && m.c === 123), '지연 재기(ping → pong)');
    // 상태 글자 · 방패 (둘째로 들어온 b가 방패를 듦)
    const me = b.msgs.filter((m) => m.t === 'me');
    ok(me.length > 5 && me.every((m, i) => !i || m.at - me[i - 1].at > 40), '상태 글자는 초당 15번까지', `${me.length}번`);
    const shield = () => !!(P(b)[5] & 131072); b.send({ t: 'use' }); await sleep(150); const up = shield(), id = b.id;
    b.ws.terminate(); await sleep(150); const b2 = await open(); b2.send({ t: 'hello', key: 'netphoneB', beat: 1 }); await sleep(200);
    ok(up && b2.id === id && !shield(), '방패를 든 채 끊기면 내리고, 다시 이어도 안 들려 있음 (손을 뗀 소식을 놓쳤을 수 있음)');
    // 화면 파일
    const r = await get(port, '/', { 'accept-encoding': 'gzip' }), r2 = await get(port, '/', { 'accept-encoding': 'gzip', 'if-none-match': r.h.etag }), r3 = await get(port, '/', {});
    ok(r.h['content-encoding'] === 'gzip' && r2.code === 304 && !r2.body.length && !r3.h['content-encoding'] && require('zlib').gunzipSync(r.body).equals(r3.body), '폰 화면은 gzip · 그대로면 다시 안 받음(304)', `${r3.body.length} → ${r.body.length}바이트`);
    ok((await get(port, '/none.js', {})).code === 404 && (await get(port, '/js/', {})).code === 404, '없는 파일 · 폴더는 404');
  } finally { for (const c of all) c.ws.terminate(); srv.kill(); }
}

(async () => {
  const hub = process.env.HUB_DIR || path.join(ROOT, '..', 'party-hub');
  console.log('\n허브 없이'); await run(null);
  if (fs.existsSync(path.join(hub, 'link', 'server.js'))) { console.log('\n허브의 빠른 길을 켠 서버'); await run(hub); } else console.log('\n(빠른 길은 건너뜀: ' + hub + '/link/server.js 없음)');
  console.log(`\n${fail ? '실패 있음' : '모두 통과'}: 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
