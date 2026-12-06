// 동굴 탐험대 서버: 컴퓨터는 큰 화면(서버 · 판정), 폰은 조작기.
// - 메인 화면(이 컴퓨터): http://localhost:PORT/host
// - 폰: http://<컴퓨터 주소>:PORT/  (터치만 쓰니까 웹소켓으로 주고받음. HTTPS 경고 없음)
// - 판정은 전부 서버가 함. 폰은 스틱 방향과 '점프를 눌렀다'만 보냄. 규칙 · 물리 숫자는 sim.js에 모여 있어요.
// 지금은 1단계: 고정된 시험 동굴에서 걷기 · 점프 · 사다리만 해 봐요 (밧줄 · 빛 · 보석은 다음 단계).
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { exec } = require('child_process');
const { WebSocketServer } = require('ws');
const qrcode = require('qrcode-generator');
const S = require('./sim.js');
const TestCave = require('./testcave.js');
const Pilot = require('./pilot.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
let port = Number(process.env.PORT) || 3005;
const MAX_PLAYERS = 8;
const LOOP_MS = 4;          // 이 간격으로 깨어나 밀린 계산(초당 120번)을 함
const GONE_MS = 30000;      // 끊긴 폰을 이만큼 기다렸다가 뺌
const COLORS = ['#ff5a4f', '#ffa53a', '#ffe14a', '#62dd6c', '#3ed2d6', '#5b9bff', '#b47dff', '#ff7ccb'];

// ---------- 허브(party-hub) ----------
// 허브로 켜지면 HUB_URL이 넘어옴. 로그인은 허브에서 하고, 여기는 폰이 가져온 표(token)를 허브에 물어 누구인지 앎.
const HUB_URL = process.env.HUB_URL || null, HUB_PORT = Number(process.env.HUB_PORT) || 0, HUB_DIR = process.env.HUB_DIR || null;
function hubWho(token, cb) {
  if (!HUB_URL || typeof token !== 'string' || token.length < 10 || token.length > 100) return cb(null);
  let done = false; const fin = (v) => { if (!done) { done = true; cb(v); } };
  const req = http.get(HUB_URL + '/api/who?t=' + encodeURIComponent(token), (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => { try { const j = JSON.parse(b); fin(typeof j.id === 'string' ? j.id : null); } catch { fin(null); } }); });
  req.on('error', () => fin(null)); req.setTimeout(3000, () => { req.destroy(); fin(null); });
}

// ---------- 네트워크 주소 ----------
const isV4 = (a) => a.family === 'IPv4' || a.family === 4;
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces() || {})) for (const a of list || []) if (isV4(a) && !a.internal && !a.address.startsWith('169.254.')) out.push({ name, address: a.address });
  const rank = (n) => (n === 'en0' ? 0 : /^en\d+$/.test(n) ? 1 : /^(eth|wl)/.test(n) ? 2 : 3);
  return out.sort((a, b) => rank(a.name) - rank(b.name));
}
function joinUrl() {
  const lan = lanAddresses();
  return `http://${process.env.HOST_IP || (lan[0] && lan[0].address) || 'localhost'}:${HUB_PORT || port}/`; // (허브로 켰으면 QR은 허브 주소)
}
function isLocal(addr) {
  const a = String(addr || '').replace(/^::ffff:/, '');
  if (!a) return false;
  if (a === '127.0.0.1' || a === '::1') return true;
  for (const list of Object.values(os.networkInterfaces() || {})) for (const i of list || []) if (i.address === a) return true;
  return false;
}

// ---------- 사람 · 시범 봇 ----------
// 사람도 봇도 참가자 목록에 똑같이 들어가요 (봇은 연결만 없음). 참가자 id = 동굴 안 탐험가 id.
const players = new Map(); // key(폰이 만든 비밀 값) → { key, id, name, color, ws, up, acct, bot, pilot, lostAt, rtt }
const world = S.createWorld(TestCave);
const settings = { bots: Math.max(0, Math.min(MAX_PLAYERS - 1, Number(process.env.BOTS) || 0)) };
const hosts = new Set();
let nextId = 1, botSeq = 0;
const byId = (id) => { for (const p of players.values()) if (p.id === id) return p; return null; };
const cleanName = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
const validKey = (k) => typeof k === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(k);
const humans = () => { let n = 0; for (const p of players.values()) if (!p.bot) n++; return n; };
function freeColor() { const used = new Set([...players.values()].map((p) => p.color)); return COLORS.find((c) => !used.has(c)) || COLORS[nextId % COLORS.length]; }
function send(ws, m) { if (ws && ws.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }

// 시범 봇: 시험 동굴을 정해진 길로 계속 도는 길잡이 봇. 사람이 들어와 자리가 모자라면 봇이 빠져요.
function syncBots() {
  const bots = [...players.values()].filter((p) => p.bot);
  const want = Math.max(0, Math.min(settings.bots, MAX_PLAYERS - humans()));
  while (bots.length > want) { const b = bots.pop(); players.delete(b.key); S.removePlayer(world, b.id); }
  while (bots.length < want) {
    const id = nextId++; botSeq++;
    const b = { key: 'bot:' + id, id, name: '시범 봇 ' + botSeq, color: freeColor(), ws: null, up: true, acct: null, bot: true, lostAt: 0, rtt: 0,
      pilot: Pilot.createPilot([['wait', bots.length * 1.3], ...Pilot.TEST_ROUTE], { loop: true }) };
    players.set(b.key, b); bots.push(b);
    S.addPlayer(world, id);
  }
  if (!bots.length) botSeq = 0;
}
function dropPlayer(p) {
  players.delete(p.key); S.removePlayer(world, p.id);
  if (p.ws) { p.ws.player = null; send(p.ws, { t: 'you', id: null }); }
  syncBots(); pushAll();
}

// ---------- 진행 ----------
let lastReal = performance.now(), acc = 0;
function tick() {
  const now = performance.now();
  acc += Math.min(0.1, (now - lastReal) / 1000); lastReal = now;
  let n = 0;
  while (acc >= S.P.H) {
    acc -= S.P.H; n++;
    for (const p of players.values()) if (p.bot) { const sp = S.getPlayer(world, p.id); if (sp) Pilot.drive(world, sp, p.pilot, S.P.H); }
    S.step(world);
  }
  if (!n) return;
  if (world.ev.length) { events(world.ev); world.ev.length = 0; }
  hostFrame();
  for (const p of players.values()) if (p.ws) phoneState(p);
}
setInterval(tick, LOOP_MS);

// 동굴에서 일어난 일을 큰 화면(연출 · 소리)과 해당 폰(번쩍임)에 알림
function events(list) {
  for (const e of list) {
    const p = byId(e.id);
    if (e.k === 'stun') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'stun' }); }
    else if (e.k === 'wake') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'wake' }); }
    else if (e.k === 'flag') {
      if (p && p.ws) send(p.ws, { t: 'fx', k: 'flag' });
      if (p) console.log(`  ${p.name} 도착: ${e.t.toFixed(2)}초`);
      pushAll();
    }
  }
  if (hosts.size) { const s = JSON.stringify({ t: 'ev', e: list }); for (const ws of hosts) send(ws, s); }
}

// ---------- 화면에 보낼 것 ----------
function hostFrame() { // 계산할 때마다 (큰 화면은 같은 컴퓨터라 부담 없음)
  if (!hosts.size) return;
  const s = JSON.stringify({ t: 'f', T: Math.round(world.t * 1e4) / 1e4, p: S.snapshot(world) });
  for (const ws of hosts) send(ws, s);
}
function tuneOut() { const o = {}; for (const k of Object.keys(S.TUNE)) o[k] = S.P[k]; return o; }
function hostState() {
  return { t: 'state', max: MAX_PLAYERS, url: joinUrl(), bots: settings.bots, tune: tuneOut(), jump: S.jumpInfo(),
    players: [...players.values()].map((p) => { const sp = S.getPlayer(world, p.id); return { id: p.id, name: p.name, color: p.color, bot: !!p.bot, up: !!p.up, acct: p.acct, rtt: p.rtt || 0, best: sp ? sp.best : 0 }; }) };
}
let pushTimer = null;
function pushAll() { // 참가자가 바뀌었을 때 (모아서)
  if (pushTimer) return;
  pushTimer = setTimeout(() => { pushTimer = null; const s = JSON.stringify(hostState()); for (const ws of hosts) send(ws, s); }, 30);
}
// 폰: 바뀐 게 있을 때만 보냄
function phoneState(p) {
  const sp = S.getPlayer(world, p.id); if (!sp) return;
  const m = { t: 'me', n: players.size, stun: sp.stun > 0 ? Math.ceil(sp.stun) : 0, rev: sp.stun > 0 && sp.revive > 0,
    done: sp.done, time: sp.done ? Math.round(sp.runT * 10) / 10 : 0, best: Math.round(sp.best * 10) / 10 };
  const s = JSON.stringify(m);
  if (s !== p.lastSent) { p.lastSent = s; send(p.ws, s); }
}

// ---------- 메시지 ----------
const NEAR = []; // 찍은 자리에서 가까운 순서로 살펴볼 자리들 (0.1m 간격, 1m 안)
for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) NEAR.push([dx / 10, dy / 10]);
NEAR.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
function onHost(ws, m) {
  if (m.t === 'bots') { if (Number.isInteger(m.n) && m.n >= 0 && m.n < MAX_PLAYERS) { settings.bots = m.n; syncBots(); pushAll(); } return; }
  if (m.t === 'kick') { const p = byId(m.id); if (p && !p.bot) dropPlayer(p); return; }
  if (m.t === 'reset') { // 모두 처음 자리로
    for (const p of players.values()) { const sp = S.getPlayer(world, p.id); if (sp) S.respawn(world, sp); if (p.pilot) Object.assign(p.pilot, { i: 0, t: 0, phase: 0, done: false, failed: null, rest: 0 }); }
    return;
  }
  if (m.t === 'place') { // 시험용: 큰 화면에서 찍은 자리로 옮김. 딱 그 자리가 바위면 가까운 빈자리를 찾음
    const p = byId(m.id), sp = p && !p.bot ? S.getPlayer(world, p.id) : null, x = Number(m.x), y = Number(m.y);
    if (sp && isFinite(x) && isFinite(y)) for (const [dx, dy] of NEAR) if (S.place(world, sp, x + dx, y + dy)) break;
    return;
  }
  if (m.t === 'tune') { if (typeof m.k === 'string' && S.tune(m.k, Number(m.v))) pushAll(); return; }
  if (m.t === 'tuneReset') { S.tuneReset(); pushAll(); }
}
function onPhone(ws, m) {
  if (m.t === 'auth' && HUB_URL) return hubWho(m.hub, (id) => { ws.acct = id || null; if (ws.player) ws.player.acct = ws.acct; send(ws, { t: 'acct', ok: !!id, id: id || null }); pushAll(); });
  if (m.t === 'ping') { // 지연 재기: 폰이 보낸 시각을 그대로 돌려줌. 폰이 잰 값은 큰 화면에도 보여 줌
    send(ws, { t: 'pong', c: m.c });
    if (ws.player && isFinite(m.rtt)) { const v = Math.max(0, Math.min(9999, Math.round(m.rtt))); if (v !== ws.player.rtt) { ws.player.rtt = v; pushAll(); } }
    return;
  }
  if (m.t === 'hello') {
    const p = validKey(m.key) ? players.get(m.key) : null;
    if (p && !p.bot) attach(ws, p); else send(ws, { t: 'you', id: null, full: humans() >= MAX_PLAYERS });
    return;
  }
  if (m.t === 'join') {
    if (!validKey(m.key) || m.key.startsWith('bot')) return;
    const name = cleanName(m.name);
    if (!name) return send(ws, { t: 'error', code: 'bad_name' });
    let p = players.get(m.key);
    if (!p) {
      if (humans() >= MAX_PLAYERS) return send(ws, { t: 'error', code: 'full' });
      if (ws.acct) for (const q of players.values()) if (q.acct === ws.acct && q.up) return send(ws, { t: 'error', code: 'acct_in_use' });
      p = { key: m.key, id: nextId++, name, color: '', ws: null, up: false, acct: ws.acct || null, bot: false, lostAt: 0, rtt: 0 };
      players.set(m.key, p);
      syncBots();                 // (자리가 모자라면 봇이 빠짐)
      p.color = freeColor();
      S.addPlayer(world, p.id);
      console.log(`  + ${name}`);
    } else p.name = name;
    attach(ws, p); return;
  }
  const p = ws.player; if (!p) return;
  const sp = S.getPlayer(world, p.id); if (!sp) return;
  if (m.t === 'in') { S.setInput(sp, Number(m.x), Number(m.y)); return; }
  if (m.t === 'j') { S.pressJump(sp); return; }
  if (m.t === 're') { S.respawn(world, sp); return; }
  if (m.t === 'leave') { console.log(`  - ${p.name}`); dropPlayer(p); }
}
function attach(ws, p) {
  if (p.ws && p.ws !== ws) { p.ws.player = null; try { p.ws.close(); } catch { /* 무시 */ } }
  p.ws = ws; p.up = true; p.lastSent = ''; ws.player = p;
  if (ws.acct) p.acct = ws.acct;
  const sp = S.getPlayer(world, p.id); if (sp) sp.away = false;
  send(ws, { t: 'you', id: p.id, name: p.name, color: p.color });
  pushAll();
}

// ---------- HTTP ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
function sendFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p.includes('\0')) { res.writeHead(400); return res.end(); }
  if (p === '/') return sendFile(res, path.join(PUBLIC_DIR, 'play.html'));
  if (p === '/host') {
    if (!isLocal(req.socket.remoteAddress)) { res.writeHead(302, { Location: '/' }); return res.end(); }
    return sendFile(res, path.join(PUBLIC_DIR, 'host.html'));
  }
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (p === '/sim.js') return sendFile(res, path.join(__dirname, 'sim.js')); // 큰 화면도 같은 규칙 파일로 지형을 읽음
  if (p === '/hub.js') { // 허브 연결 스크립트 (허브 없이 켰으면 window.HUB = null)
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' });
    if (!HUB_URL) return res.end('window.HUB = null;');
    let boot = ''; try { boot = fs.readFileSync(path.join(HUB_DIR || '', 'public', 'hubboot.js'), 'utf8'); } catch { /* 허브 파일을 못 찾음 */ }
    return res.end('window.HUB_CFG = ' + JSON.stringify({ port: HUB_PORT, game: process.env.HUB_GAME || 'cave' }) + ';\n' + (boot || 'window.HUB = null;'));
  }
  if (p === '/qr.svg') {
    const qr = qrcode(0, 'M'); qr.addData(joinUrl()); qr.make();
    res.writeHead(200, { 'Content-Type': TYPES['.svg'], 'Cache-Control': 'no-store' });
    return res.end(qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true }));
  }
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  sendFile(res, file);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
wss.on('error', () => {});
wss.on('connection', (ws, req) => {
  ws.local = isLocal(req.socket.remoteAddress); ws.isAlive = true; ws.player = null; ws.role = null; ws.acct = null;
  try { req.socket.setNoDelay(true); } catch { /* 무시 */ }
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'host') {
      if (!ws.local) return send(ws, { t: 'error', code: 'host_local_only' });
      ws.role = 'host'; hosts.add(ws);
      send(ws, { t: 'cave', cave: TestCave, tuneRange: S.TUNE, tuneDef: S.DEFAULTS });
      send(ws, hostState()); return;
    }
    if (ws.role === 'host') return onHost(ws, m);
    onPhone(ws, m);
  });
  ws.on('close', () => {
    hosts.delete(ws);
    const p = ws.player;
    if (!p || p.ws !== ws) return;
    p.ws = null; p.up = false; p.lostAt = Date.now();
    const sp = S.getPlayer(world, p.id); if (sp) { sp.away = true; S.setInput(sp, 0, 0); } // 그 자리에 멈춰 서 있음
    setTimeout(() => { // 계속 끊겨 있으면 뺌
      if (p.up || players.get(p.key) !== p) return;
      console.log(`  - ${p.name} (연결 끊김)`); dropPlayer(p);
    }, GONE_MS);
    pushAll();
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; try { ws.ping(); } catch { /* 무시 */ } } }, 5000).unref();

// ---------- 시작 ----------
let tries = 0;
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && tries < 10) { tries++; port++; server.listen(port, '0.0.0.0'); }
  else { console.error('서버를 켤 수 없어요:', err.message); process.exit(1); }
});
server.on('listening', () => {
  const hostUrl = `http://localhost:${port}/host`;
  console.log('');
  console.log('  동굴 탐험대 서버가 켜졌어요 (1단계: 걷기 · 점프 · 사다리)');
  console.log('');
  console.log(`  메인 화면 (이 컴퓨터) : ${hostUrl}`);
  console.log(`  폰 접속 주소          : ${joinUrl()}`);
  if (!lanAddresses().length) console.log('  ! 와이파이 주소를 찾지 못했어요. 와이파이에 연결돼 있는지 확인해 주세요.');
  console.log('  끄려면 Ctrl + C');
  console.log('');
  syncBots();
  if (process.platform === 'darwin' && !process.env.NO_OPEN) exec(`open "${hostUrl}"`);
});
server.listen(port, '0.0.0.0');
