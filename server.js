// 동굴 탐험대 서버: 컴퓨터는 큰 화면(서버 · 판정), 폰은 조작기.
// - 메인 화면(이 컴퓨터): http://localhost:PORT/host
// - 폰: http://<컴퓨터 주소>:PORT/  (터치만 쓰니까 웹소켓으로 주고받음. HTTPS 경고 없음. 허브로 켜면 스틱은 허브의 빠른 길로, 아래 LINK)
// - 판정은 전부 서버가 함. 폰은 스틱 방향(되풀이해서)과 '점프를 눌렀다'만 보냄. 규칙 · 물리 숫자는 sim.js에 모여 있어요.
// 지금은 5단계: 수정 동굴 1층을 처음부터 끝까지 해요. 평소에는 줄 없이 흩어져 다니고, 밧줄 방 입구의 상자에서 밧줄을 집어
// 폰의 밧줄 버튼으로 가까운 동료와 40초 동안 묶여 밧줄 방(내려가기 · 틈 건너기 · 구덩이)을 건너요. 목표는 모두 승강기까지 도착하는 것:
// 구덩이 밑 · 독가스 굴 끝의 열쇠 수정을 가져와야 잠긴 쇠창살이 열리고, 독가스 굴 · 숨 가쁜 구역에서는 산소가 빨리 줄어요.
// 보석은 덤(캐면 점수에 더해짐, 큰 보석은 둘이). 떨어지는 돌을 피하고, 모두 승강기에 타면 층을 마치고 결과 화면이 나와요.
// 모두 쓰러지면 실패(캔 보석을 잃음). 결과가 나오고 30초 뒤(또는 '다시 하기') 처음부터 다시 해요.
// 최대 4명. 큰 화면은 사람마다 자기 화면을 하나씩 보여 줘요 (1명이면 통째로, 2명이면 좌우 반, 3~4명이면 4분할).
// 6단계: 기본 동굴은 무작위 동굴. 방 조각(pieces/)을 이어 붙여 판마다 새 1층을 만들어요(cavegen.js). 동굴마다 번호가 있어서
// 큰 화면에서 번호를 넣으면 같은 동굴을 다시 할 수 있어요. 층을 마치면 다음 판은 새 동굴, 실패하면 같은 동굴을 다시.
// 처음 켤 때의 동굴은 CAVE=floor1 (손으로 그린 1층) · CAVE=rope (밧줄 연습 동굴) · CAVE=test (걷기 시험 동굴)로,
// 무작위 동굴 번호는 SEED=123으로 정할 수 있어요.
// 8단계: 무작위 동굴은 원정이에요. 같은 번호의 1층 수정 동굴 → 2층 버섯 호수 → 3층 용암굴을 이어 내려가고, 층을 마칠 때마다
// 폰으로 15초 투표("더 내려간다" 과반이면 다음 층, 아니면 올라가서 끝). 수레의 보석은 층을 넘어 이어지고(층마다 1 · 2 · 3배),
// 실패하면 그 층 보석은 사라지고 수레도 절반을 잃고 원정이 끝나요 (trip.js). 원정을 시작할 층은 FLOOR=2 · 3 (큰 화면 층 단추로도),
// 층별 위험 연습장은 CAVE=lake · lava (한 층짜리). 기름이 바닥나면 붕괴(돌이 쉼 없이), 위험 빈도는 완급 조절 (sim.js).
// 스테이지 (2026-12-19 정우 "맵이 할때마다 생성되는게 아니라 스테이지를 깨는 방식이고 점점 어려워지게"): 이제 기본은 스테이지예요.
// 구역마다 스테이지 10개 (stages/defs.js · 굳힌 지도 stages/zone1.json, stages.js). 깬 스테이지 · 별은 data/stages.json에 남고,
// 깨면 다음 스테이지가 열려요. 마치면 폰으로 15초 "▶ 다음 스테이지 · ↺ 한 번 더" 투표. 큰 화면의 스테이지 고르기(T)로 열린 스테이지를 골라요.
// 처음 켤 때 스테이지는 STAGE=1-3, 잠긴 스테이지까지 고를 수 있게 하려면 STAGES_OPEN=1 (시험용). 무작위 동굴 원정은 CAVE=random (큰 화면 '무작위 원정').
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { exec } = require('child_process');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { WebSocketServer } = require('ws');
const qrcode = require('qrcode-generator');
const S = require('./sim.js');
const TestCave = require('./testcave.js');
const RopeCave = require('./ropecave.js');
const Floor1 = require('./floor1.js');
const HazCave = require('./hazcave.js');
const Floors = require('./floors.js');
const Plan = require('./caveplan.js');
const Pilot = require('./pilot.js');
const CaveGen = require('./cavegen.js');
const Records = require('./records.js');
const Trip = require('./trip.js');
const Stages = require('./stages.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
let port = Number(process.env.PORT) || 3005;
const MAX_PLAYERS = 4;       // 큰 화면을 사람마다 나눠 보여 주므로 4명까지
const WIPE_MS = 4000;       // 연습 동굴(승강기 없음): 모두 쓰러지면 이만큼 보여 준 뒤 모두 처음 자리로
const FAIL_MS = 2500;       // 1층: 모두 쓰러지면 이만큼 보여 준 뒤 결과 화면 (실패)
const AGAIN_MS = 30000;     // 결과 화면을 이만큼 보여 준 뒤 처음부터 다시 (사람이 없고 봇만 있으면 AGAIN_BOT_MS)
const AGAIN_BOT_MS = 12000;
const AGAIN_PHONE_MS = 4000; // 결과가 나오고 이만큼 지나야 폰의 '다시 하기'가 먹힘 (결과를 볼 틈)
const LOOP_MS = 4;          // 이 간격으로 깨어나 밀린 계산(초당 120번)을 함
const GONE_MS = 30000;      // 끊긴 폰을 이만큼 기다렸다가 뺌
// 폰과 주고받는 박자
const NET_MS = Math.max(10, Number(process.env.NET_MS) || 33); // 폰이 스틱을 보내는 간격(바뀌는 동안). 그대로 밀고 있으면 0.066초마다 (play.html HOLD). 견줘 보려면 NET_MS=50
const QUIET_MS = 250;       // 스틱 소식이 이만큼 끊기면 놓은 것으로 봄: 폰 전파가 잠깐 끊겨도 탐험가가 혼자 계속 걸어가지 않게 (스틱을 되풀이해 보내는 폰만)
const QUIET_OUT = 800;      // 다른 네트워크에서 멀리 돌아오는 폰은 한 번 사라지면 0.3~0.6초쯤 멈춤
const QUIET_WS = 450;       // 빠른 길이 안 열린 폰은 이만큼: 웹소켓은 하나만 사라져도 다시 보내느라 0.2~0.3초쯤 멈추므로, 그때마다 멈칫하지 않게
const JUMP_OLD_MS = 400;    // 끊겼다 이어진 폰이 '아까 점프를 눌렀다'고 할 때, 누른 지 이보다 오래면 뛰지 않음 (이미 지나간 자리라서)
const JUMP_WAIT_MS = 100;   // 조용하던 폰의 점프는 같이 보낸 스틱을 이만큼까지 기다려 봄 (보통 0.001초 안에 옴)
const ME_MS = 66;           // 폰의 상태 글자(산소 · 도구)는 이보다 자주 안 보냄 (곡괭이로 부수는 동안 초당 60번 넘게 바뀜)
// 게임 이름 비밀코드: 폰에서 한 명이라도 비밀코드를 맞게 넣으면 그 판은 게임 이름이 바뀜 (큰 화면 · 모든 폰).
// 사람이 모두 나가면 원래 이름으로. 코드는 저장소에 그대로 적지 않고 해시만 둠. 바꾸려면 CAVE_CODE=새코드 로 켜기 (허브로 켜도 넘어감)
const GAME_NAME = ['동굴', '탐험대'], ALT_NAME = ['동굴', '보지 탐험']; // (앞 · 뒤: 뒤쪽이 금색)
const codeKey = (s) => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, '').toLowerCase();
const codeHash = (s) => crypto.createHash('sha256').update('cave:' + codeKey(s)).digest('hex');
const CODE_HASH = process.env.CAVE_CODE ? codeHash(process.env.CAVE_CODE) : 'c0658c9c2124eef2eec52f1c635015df6da0aaba1cfecad70e2ccd27d052c513';
const COLORS = ['#ff5a4f', '#5b9bff', '#ffe14a', '#62dd6c', '#ffa53a', '#3ed2d6', '#b47dff', '#ff7ccb']; // 앞의 넷이 한 판의 색 (서로 잘 구별되게)

// ---------- 기록 · 칭호 (허브 계정별, records.js) ----------
// 허브로 로그인한 사람만 계정 아이디로 data/records.json에 쌓여요. 결과 화면이 뜰 때 한 번 기록.
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const REC = Records.create(DATA_DIR);
// 시험용 (평소에는 꺼져 있음): REC_TEST_BOTS=아이디1,아이디2 로 켜면 앞쪽 봇들을 그 계정으로 로그인한 사람처럼 기록함 (tools/check-records.js가 씀)
const TEST_BOT_ACCTS = String(process.env.REC_TEST_BOTS || '').split(',').map((s) => s.trim()).filter(Records.okAcct);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0)); // (끌 때 records.js가 남은 기록을 마저 저장)

// ---------- 허브(party-hub) ----------
// 허브로 켜지면 HUB_URL이 넘어옴. 로그인은 허브에서 하고, 여기는 폰이 가져온 표(token)를 허브에 물어 누구인지 앎.
const HUB_URL = process.env.HUB_URL || null, HUB_PORT = Number(process.env.HUB_PORT) || 0, HUB_DIR = process.env.HUB_DIR || null;
// 빠른 길 (허브의 link/server.js): 스틱 · 지연 재기처럼 새것이 오면 옛것은 쓸모없는 소식을, 하나가 사라져도 뒤의 것이 기다리지 않게 주고받음.
// 허브 없이 켰거나 옛 허브면 null → 예전처럼 웹소켓으로만
const LINK = (() => { try { return require(path.join(HUB_DIR, 'link', 'server.js')); } catch { return null; } })();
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
  // 맥이 인터넷 공유로 와이파이를 직접 만들면 폰들은 bridge100(보통 192.168.2.1) 쪽에 있음 → 맨 앞. (192.168.64부터는 가상 컴퓨터가 쓰는 자리라 뺌)
  // 아이폰을 USB로 꽂은 쪽(172.20.10.x)은 다른 폰이 닿을 수 없으니 뒤로. 단, en0이면 맥이 아이폰 핫스팟에 붙은 것이라 그대로
  const rank = ({ name: n, address: a }) => (/^bridge1\d\d$/.test(n) && /^192\.168\.([2-9]|[1-5]\d|6[0-3])\./.test(a) ? 0 : n === 'en0' ? 1 : a.startsWith('172.20.10.') ? 4 : /^en\d+$/.test(n) ? 2 : /^(eth|wl)/.test(n) ? 3 : 5);
  return out.sort((a, b) => rank(a) - rank(b));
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
// 밧줄 동굴에서는 줄 순서가 사람 먼저(들어온 차례), 그 뒤에 봇이에요.
const players = new Map(); // key(폰이 만든 비밀 값) → { key, id, name, color, ws, up, acct, bot, pilot, follower, lostAt, rtt }
const CAVES = { stage: null, random: null, floor1: Floor1, rope: RopeCave, test: TestCave, lake: HazCave.lake, lava: HazCave.lava }; // stage: 스테이지 (지금 스테이지는 stg). random: 무작위 동굴 (지금 번호의 동굴은 rnd). lake · lava: 2 · 3층 위험 연습장 (8단계)
const CAVE_NAMES = { stage: '스테이지', random: '무작위 원정' };
const settings = { bots: Math.max(0, Math.min(MAX_PLAYERS - 1, Number(process.env.BOTS) || 0)), cave: process.env.CAVE in CAVES ? process.env.CAVE : 'stage', floor: Floors.FLOORS.includes(Number(process.env.FLOOR)) ? Number(process.env.FLOOR) : 1 }; // floor: 무작위 동굴의 층 (8단계)
let rnd = null; // 무작위 동굴: { seed, src, route }
// 방 조각: 기본(pieces/floor1.js) + 편집 화면(/edit)에서 만든 조각(pieces/custom.json, '무작위 동굴에 쓰기'를 켜고 검사를 통과한 것만)
const BasePieces = require('./pieces/floor1.js');
const CUSTOM_FILE = path.join(__dirname, 'pieces', 'custom.json');
let custom = { all: [], used: [] };
function loadCustom() {
  let all = [];
  try { const j = JSON.parse(fs.readFileSync(CUSTOM_FILE, 'utf8')); if (Array.isArray(j.pieces)) all = j.pieces; } catch { /* 아직 없음 */ }
  const used = all.filter((pc) => pc && pc.use !== false && pieceOk(pc));
  custom = { all, used };
  if (all.length) console.log(`  직접 만든 방 조각 ${all.length}개 (무작위 동굴에 쓰는 것 ${used.length}개)`);
}
function pieceOk(pc) { try { return Floors.checkPiece(pc, Plan).ok; } catch { return false; } } // (8단계) 길 + 2 · 3층 위험 글자 규칙 · 무너지는 바닥 함정까지
const piecesNow = () => { const mine = custom.used.filter((pc) => (pc.floor || 1) === 1); return mine.length ? [...BasePieces.pieces, ...mine] : BasePieces.pieces; };
const floorPieces = (n) => Floors.piecesOf(n, custom.used); // (8단계) 그 층의 조각 + 편집 화면에서 그 층으로 만든 조각
loadCustom();
// 번호로 무작위 동굴 만들기: floor층 (못 만드는 번호면 다음 번호로. 6000개 시험에서 못 만든 번호는 없음)
function makeRandom(seed, floor) {
  floor = floor || settings.floor;
  seed = Math.max(1, Math.min(999999, Math.floor(Number(seed)) || CaveGen.newSeed()));
  for (let k = 0; k < 20; k++, seed = seed % 999999 + 1) {
    const g = floor === 1 ? CaveGen.generate(seed, { pieces: piecesNow() }) : Floors.generate(seed, floor, { more: custom.used }); // (1층은 층을 안 적은 내 조각도 섞음)
    if (g.ok) { rnd = { seed, floor, src: g.src, route: g.route }; return rnd; }
    console.log(`  동굴 ${seed}번 ${floor}층은 못 만들어서 다음 번호로`);
  }
  settings.cave = 'floor1'; rnd = null; return null;
}
// ---------- 스테이지 ----------
// STG: 스테이지 모두 (stages.js load: 구역 · 스테이지 · 굳힌 지도 · 봇 길). PROG: 깬 스테이지 · 별 (이 컴퓨터, data/stages.json)
// stg: 지금 스테이지 { st (스테이지), vote (마치고 나서 다음 · 한 번 더 투표) }. stageOpen: 잠긴 스테이지도 고를 수 있음 (시험용)
let STG = Stages.load({ log: console.log });
const PROG = Stages.progress(DATA_DIR);
let stageOpen = !!process.env.STAGES_OPEN, stg = null;
const STAGE_BOTS_COUNT = !!process.env.STAGE_BOTS_COUNT; // (시험용, tools/check-stages.js) 봇만 한 판도 진행에 셈
for (const st of STG.all) if (st.why && st.why !== '아직 안 만들었어요') console.log(`  ! 스테이지 ${st.id}: ${st.why}`);
function stageStart() { // 처음 켤 때 스테이지: STAGE=1-3 (지도가 있으면), 아니면 열려 있고 아직 안 깬 첫 스테이지
  const want = STG.byId.get(String(process.env.STAGE || ''));
  return want && want.cave ? want : Stages.firstToPlay(STG, PROG);
}
if (settings.cave === 'stage') { const st = stageStart(); if (st) stg = { st, vote: null }; else { console.log('  ! 쓸 수 있는 스테이지가 없어서 무작위 원정으로 켜요'); settings.cave = 'random'; } }
// (8단계) 원정: 무작위 동굴일 때만 (trip.js). tripFlags: 원정 가운데 조작감을 바꿨거나 G로 옮긴 층이 있었는지 (원정 기록용)
let trip = null, tripFlags = { tuned: false, moved: false };
if (settings.cave === 'random' && makeRandom(process.env.SEED)) trip = Trip.create(rnd.seed, settings.floor);
const caveSrc = () => (settings.cave === 'random' ? rnd.src : settings.cave === 'stage' ? stg.st.cave : CAVES[settings.cave]);
const caveName = () => (settings.cave === 'random' ? `${rnd.src.name} · ${rnd.seed}번` : caveSrc().name);
let world = newWorld();
function newWorld() { // (낙석 자리 · 때는 판마다 다르게)
  const src = caveSrc(), w = S.createWorld(src, { rope: !!src.rope, seed: (Date.now() % 2147483647) || 1, trip: trip ? Trip.info(trip) : null, oil: stg && settings.cave === 'stage' ? stg.st.oil : 1 });
  if (trip) w.cart = trip.cart; // (원정: 앞 층에서 실어 온 수레)
  return w;
}
const hosts = new Set();
let nextId = 1, botSeq = 0;
const byId = (id) => { for (const p of players.values()) if (p.id === id) return p; return null; };
const cleanName = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
const validKey = (k) => typeof k === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(k);
const humans = () => { let n = 0; for (const p of players.values()) if (!p.bot) n++; return n; };
function freeColor() { const used = new Set([...players.values()].map((p) => p.color)); return COLORS.find((c) => !used.has(c)) || COLORS[nextId % COLORS.length]; }
function send(ws, m) { if (ws && ws.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
// 늦거나 사라져도 되는 소식 (참가 · 점수 · 결과처럼 빠지면 안 되는 것은 send)
function fast(ws, m) {
  const s = JSON.stringify(m); if (LINK) return LINK.fast(ws, s);
  if (!ws || ws.readyState !== 1 || ws.bufferedAmount > 4096) return false; // (폰이 못 받고 있으면 새로 안 쌓음)
  ws.send(s); return true;
}
let altName = false; // 비밀코드로 바뀐 이름인지 (사람이 모두 나가면 원래대로)
const nameMsg = () => ({ t: 'gname', n: altName ? ALT_NAME : GAME_NAME });
function setAltName(on) { if (altName === on) return; altName = on; const s = JSON.stringify(nameMsg()); for (const ws of wss.clients) send(ws, s); }

// 시범 봇. 사람이 들어와 자리가 모자라면 봇이 빠져요.
// - 시험 동굴: 정해진 길을 계속 도는 길잡이 봇
// - 1층: 봇마다 1층 길을 따라가며 보석을 캐고, 밧줄 방에서는 그 자리에 온 동료(봇이든 사람이든)와 짝을 지어 건너요 (pilot.js '밧줄 방')
// - 밧줄 동굴 (모두 한 줄로 늘 묶임): 줄 맨 앞이면 길잡이, 아니면 앞사람을 따라오는 봇
// - 무작위 동굴: 동굴을 만들 때 길 찾기(caveplan.js)가 만든 봇 길 (열쇠 수정 · 가까운 보석 곁길 포함)
//   (7단계 도구) 곡괭이 · 산소 주머니를 든 봇은 그 도구로 가는 길이 더 빠르면 그 길 (동굴을 만들 때 셈한 rnd.src.routes)
const ROUTES = { floor1: Pilot.FLOOR1_ROUTE, rope: Pilot.ROPE_ROUTE, lake: Plan.plan(HazCave.lake).route, lava: Plan.plan(HazCave.lava).route };
function botBrain(n, gear) {
  const gen = settings.cave === 'random' ? rnd.src : settings.cave === 'stage' ? stg.st.cave : null; // (무작위 동굴 · 스테이지: 지도를 만들 때 · 읽을 때 셈한 봇 길)
  let r = gen ? gen.route : ROUTES[settings.cave];
  if (gen && gear && gen.routes && gen.routes[gear]) r = gen.routes[gear];
  return { pilot: Pilot.createPilot(r || [['wait', n * 1.3], ...Pilot.TEST_ROUTE], { loop: !r }), follower: Pilot.createFollower(), rest: 0, wasLead: false };
}
function resetBots() { let n = 0; for (const p of players.values()) if (p.bot) Object.assign(p, botBrain(n++, p.gear)); world.botClaims = null; for (const sp of world.players) sp.want = -1; }

// ---------- 도구 (7단계) ----------
// 한 사람이 도구 하나씩, 서로 다르게 (4명까지라 넷이 하나씩). 들어오면 아무도 안 든 것 가운데 앞의 것 (곡괭이 → 방패 → 큰 등불 → 산소 주머니),
// 봇은 사람이 안 든 것. 사람은 폰에서 바꿈 (내가 움직이기 전에만). 봇이 든 것을 고르면 봇과 맞바꿈. 밧줄 동굴에서는 도구 없음.
// 고른 도구는 p.gear에 두고 동굴이 바뀌어도 그대로
const GEAR_ORDER = ['pick', 'shield', 'lamp', 'bag'];
const toolsOn = () => !world.rope;
function freeGear(except) { const used = new Set([...players.values()].filter((q) => q !== except).map((q) => q.gear)); return GEAR_ORDER.find((t) => !used.has(t)) || ''; }
// 모두의 도구를 동굴 속 탐험가에 맞춤 (겹치면 사람 먼저, 봇은 남은 것). 봇 도구가 바뀌었고 아직 안 움직였으면 그 도구의 길로
function applyGear() {
  const list = [...players.values()].sort((a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0)), used = new Set();
  for (const p of list) { if (p.gear && !used.has(p.gear)) used.add(p.gear); else p.gear = ''; }
  for (const p of list) if (!p.gear) { p.gear = GEAR_ORDER.find((t) => !used.has(t)) || ''; used.add(p.gear); }
  for (const p of list) {
    const sp = S.getPlayer(world, p.id); if (!sp) continue;
    if (S.setTool(world, sp, toolsOn() ? p.gear : '') && p.bot && !sp.go) Object.assign(p, botBrain(0, p.gear));
  }
}
// 폰에서 도구 고르기: 판이 벌어지기 전 · 내가 아직 안 움직였을 때만
const canGear = (sp) => toolsOn() && !sp.go && world.phase === 'play';
function chooseGear(p, sp, tool) {
  if (!S.TOOLS.includes(tool) || p.gear === tool || !canGear(sp)) return;
  const q = [...players.values()].find((x) => x !== p && x.gear === tool);
  if (q && !q.bot) return; // (다른 사람이 든 것은 못 고름)
  if (q) q.gear = p.gear;
  p.gear = tool;
  applyGear();
  pushAll();
}
// 사람은 줄에서 마지막 사람 뒤(봇 앞)에 섬
const humanSlot = () => world.players.filter((sp) => { const p = byId(sp.id); return p && !p.bot; }).length;
// (봇은 큰 화면의 시범 봇 +로 넣을 때만. 2026-12-08 정우: 혼자 들어와도 저절로 봇이 붙지 않게. 혼자면 밧줄 방에서 폰이 안내함)
// 판이 벌어진 뒤(누가 움직임)에 들어온 사람 · 봇은 처음 자리가 아니라 동료 곁에서 시작 (내려간 길은 되돌아올 수 없어서)
const midGame = () => !world.rope && world.cave.rooms.length && world.phase === 'play' && world.players.some((q) => q.go);
function syncBots() {
  const bots = [...players.values()].filter((p) => p.bot);
  const want = Math.max(0, Math.min(settings.bots, MAX_PLAYERS - humans()));
  while (bots.length > want) { const b = bots.pop(); players.delete(b.key); S.removePlayer(world, b.id); }
  while (bots.length < want) {
    const id = nextId++; botSeq++;
    const gear = freeGear();
    const b = { key: 'bot:' + id, id, name: '시범 봇 ' + botSeq, color: freeColor(), ws: null, up: true, acct: null, bot: true, lostAt: 0, rtt: 0, gear, ...botBrain(bots.length, gear) };
    if (TEST_BOT_ACCTS[bots.length]) b.testAcct = TEST_BOT_ACCTS[bots.length]; // (시험용 REC_TEST_BOTS)
    players.set(b.key, b); bots.push(b);
    const sp = S.addPlayer(world, id);
    if (toolsOn()) S.setTool(world, sp, gear);
    if (midGame() && S.joinNear(world, sp)) Pilot.resume(b.pilot, world, sp);
  }
  if (!bots.length) botSeq = 0;
}
// 동굴 바꾸기: 새 동굴에 같은 사람들을 같은 줄 순서로 다시 세움. 무작위 동굴은 seed 번호의 원정을 floor층부터 (번호가 없으면 새 번호)
function setCave(id, seed, floor) {
  if (!(id in CAVES)) return;
  if (id === 'stage') { if (settings.cave !== 'stage') { const st = stg ? stg.st : Stages.firstToPlay(STG, PROG); if (st) setStage(st.id, true); } return; }
  if (id !== 'random' && id === settings.cave) return;
  if (id === 'random') {
    const f = Floors.FLOORS.includes(floor) ? floor : settings.floor;
    // (같은 번호 · 같은 층을 다시 넣었는데 원정이 아직 그 층에서 아무것도 안 했으면 그대로)
    if (settings.cave === 'random' && trip && seed != null && Number(seed) === trip.seed && f === trip.start && trip.floor === trip.start && !trip.floors.length) return;
    startTrip(seed, f); return;
  }
  settings.cave = id; trip = null; stg = null;
  rebuild();
  console.log(`  동굴: ${caveName()}`);
}
// 스테이지 바꾸기 (고르기 화면 · 투표로 다음 스테이지). 열린 스테이지만 (force: 서버가 정한 것 · 시험용 stageOpen)
function setStage(id, force) {
  const st = STG.byId.get(id);
  if (!st || !st.cave) return false;
  if (!force && !Stages.unlocked(STG, PROG, id, stageOpen)) return false;
  settings.cave = 'stage'; trip = null; stg = { st, vote: null };
  rebuild();
  hostEv({ k: 'stage', id: st.id });
  console.log(`  스테이지 ${st.id} ${st.name}`);
  return true;
}
// (8단계) 새 원정: seed 번호(없으면 새 번호)의 start층부터
function startTrip(seed, start) {
  settings.floor = start || settings.floor; stg = null;
  if (makeRandom(seed, settings.floor)) { settings.cave = 'random'; trip = Trip.create(rnd.seed, settings.floor); }
  else trip = null; // (못 만듦: 손으로 그린 1층으로)
  tripFlags = { tuned: false, moved: false };
  rebuild();
  console.log(trip ? `  원정 시작: ${caveName()}` : `  동굴: ${caveName()}`);
}
// (8단계) 투표로 다음 층: 같은 원정 번호의 다음 층 동굴을 만들고 모두 그 층 출발 자리에서 (사망한 사람도 살아남, 수레는 그대로)
function nextFloor() {
  if (!makeRandom(trip.seed, trip.floor)) { console.log('  다음 층을 못 만들어서 원정을 끝냄'); trip.floor--; trip.end = 'up'; endTrip(); return; }
  rebuild();
  hostEv({ k: 'floor', n: trip.floor });
  console.log(`  ${trip.floor}층으로 내려감: ${caveName()} · 수레 ${trip.cart}`);
}
// 지금 동굴을 새로 세움: 같은 사람들을 같은 줄 순서로 각자 출발 자리에 (도구 · 봇 길도 새 동굴에 맞춤)
function rebuild() {
  const order = world.players.map((sp) => sp.id);
  clearResult(); run = newRun();
  world = newWorld();
  for (const pid of order) S.addPlayer(world, pid);
  for (const sp of world.players) S.respawn(world, sp); // 각자 출발 자리로
  applyGear(); resetBots(); syncBots(); world.ev.length = 0;
  frameSeq++;
  const s = JSON.stringify(caveMsg()); for (const ws of hosts) send(ws, s);
  for (const p of players.values()) if (p.ws) { p.lastSent = ''; phoneState(p); }
  pushAll();
}
// 결과 화면 뒤 처음부터.
//   원정(무작위 동굴): 끝났으면 새 원정 (실패했으면 같은 번호를 처음 층부터 다시, 마쳤거나 올라왔으면 새 번호). 투표 중에는 안 함
//   한 층짜리 동굴: 같은 동굴을 처음부터
function again() {
  if (stg && stg.vote) return; // (스테이지: 투표 중에는 안 함)
  if (trip) {
    if (trip.vote) return;
    if (!trip.end) { resetAll(); return; } // (결과 없이 '다시 하기': 지금 층을 처음부터)
    const same = trip.end === 'fail';
    startTrip(same ? trip.seed : null, trip.start);
    console.log(same ? '  실패해서 같은 원정을 처음부터' : '  원정을 마쳐서 새 원정으로');
    return;
  }
  resetAll();
}
// 이번 판에서 센 것 (기록용): 탐험가 id → 같이 캔 큰 보석 · 산소 구역에서 산소를 채운 횟수 · 주운 기름 항아리 · 사망했는지,
// 승강기가 출발한 시각(동굴 시계), 조작감을 바꿨는지 · G로 옮겼는지, 기록한 결과와 그 결과 메시지에 붙일 rec
let run = newRun();
function newRun() { return { by: new Map(), liftAt: -1, tuned: !tuneDefault(), moved: false, result: null, rec: null, people: humans() > 0 }; } // (people: 이 판에 사람이 있었음)
function tally(id) { let t = run.by.get(id); if (!t) run.by.set(id, (t = { big: 0, airs: 0, jars: 0, died: 0 })); return t; }
function tuneDefault() { for (const k of Object.keys(S.TUNE)) if (S.P[k] !== S.DEFAULTS[k]) return false; return true; }
let wipeAt = 0;   // (연습 동굴) 모두 쓰러진 뒤 처음 자리로 돌아갈 시각
let resultAt = 0; // (1층) 실패를 보여 준 뒤 결과 화면을 띄울 시각
let againAt = 0, shownAt = 0, shown = null; // 결과 화면: 처음부터 다시 할 시각, 띄운 시각, 띄운 결과
// 처음부터 다시: 1층이면 수레 · 사람마다 센 것까지 비우고, 연습 동굴이면 기름 항아리 · 기름만 처음처럼
// (원정이면 지금 층을 처음부터: 수레는 이 층에 들어올 때의 수레로)
function resetAll() {
  if ((trip && trip.vote) || (stg && stg.vote)) return; // (투표 중에는 다시 하지 않음)
  if (stg && stg.edit) { stg.edit = false; rebuild(); return; } // (편집 화면에서 이 스테이지 지도를 고쳐 저장했으면 새 지도로)
  clearResult(); run = newRun();
  if (world.cave.lift) S.resetRun(world); else S.resetFloor(world); // 기름 항아리 · 기름 · 보석을 처음처럼 (죽은 사람도 다시 살아남)
  if (trip) world.cart = trip.cart;
  for (const sp of world.players) S.respawn(world, sp);
  world.ev.push({ k: 'reset' }); // (큰 화면: 다녀간 곳 지도를 지움)
  resetBots(); for (const p of players.values()) if (p.follower) Pilot.resetFollower(p.follower);
}
function dropPlayer(p) {
  players.delete(p.key); S.removePlayer(world, p.id);
  if (trip) Trip.drop(trip, p.id);
  if (stg && stg.vote) stg.vote.votes.delete(p.id);
  if (!world.players.length) { if (trip && (trip.floors.length || trip.vote)) startTrip(trip.seed, trip.start); else resetAll(); } // 모두 나갔으면 다음에 올 사람은 처음부터 (원정도 처음 층부터)
  if (p.ws) { p.ws.player = null; send(p.ws, { t: 'you', id: null }); }
  if (!humans()) setAltName(false); // (그 판이 끝났으니 게임 이름은 원래대로)
  syncBots(); pushAll();
}

// ---------- 진행 ----------
let lastReal = performance.now(), acc = 0;
let strandT = 0;
function tick() {
  const now = performance.now();
  quietSticks(Math.min(20, now - lastReal)); // (서버가 잠깐 멈췄던 시간은 폰이 조용했던 것으로 안 침: 그동안 온 소식은 이 다음에 읽음)
  acc += Math.min(0.1, (now - lastReal) / 1000); lastReal = now;
  let n = 0;
  while (acc >= S.P.H) {
    acc -= S.P.H; n++;
    driveBots();
    S.step(world);
    // 혼자 남아 더 갈 수 없음 (나머지는 사망, 밧줄 방은 둘이 건넘): 판이 멈추지 않게 그 층을 실패로 끝냄 (1초마다 봄)
    if ((strandT += S.P.H) >= 1) { strandT = 0; if (Pilot.stranded(world)) { S.failFloor(world, 'alone'); console.log('  혼자 남아 밧줄 방을 건널 수 없음: 1층 실패'); } }
  }
  if (!n) return;
  if (world.ev.length) { events(world.ev); world.ev.length = 0; }
  if (wipeAt && now >= wipeAt) { wipeAt = 0; if (world.wiped) { console.log('  탐험대가 모두 쓰러짐: 처음 자리로'); resetAll(); } }
  if (resultAt && now >= resultAt) { resultAt = 0; showResult(); }
  if (againAt && now >= againAt) { console.log('  처음부터 다시'); again(); }
  if (trip && trip.vote) stepVote(now);
  if (stg && stg.vote) stepStageVote(now);
  hostFrame();
  for (const p of players.values()) if (p.ws) phoneState(p);
}
setInterval(tick, LOOP_MS);
const quietMs = (ws) => (LINK && LINK.path(ws) === 'fast' ? QUIET_MS : ws.link && ws.link.out ? QUIET_OUT : QUIET_WS);
// 스틱을 되풀이해 보내기로 한 폰(ws.beat)이 QUIET_MS 동안 조용하면 스틱을 놓은 것으로. 이어지면 다음 스틱 소식부터 다시 걸음
function quietSticks(dt) {
  for (const p of players.values()) {
    const c = p.ws; if (!c || !c.beat || (c.quiet += dt) <= quietMs(c)) continue;
    const sp = S.getPlayer(world, p.id); if (!sp) continue;
    if (sp.ix || sp.iy) S.setInput(sp, 0, 0);
    if (c.late && (c.lateT += dt) > JUMP_WAIT_MS) jumpNow(c, sp, c.late); // (점프만 오고 스틱은 안 옴: 그냥 뜀)
  }
}
// 사람이 들어와 있는데 아직 아무도 움직이지 않음: 봇은 출발 자리에서 기다림 (봇이 먼저 멀리 가 버려 사람이 혼자 남지 않게).
// 사람이 없으면(봇만) 그냥 감
function waitPeople() {
  let any = false;
  for (const p of players.values()) { if (p.bot) continue; any = true; const sp = S.getPlayer(world, p.id); if (sp && sp.go) return false; }
  return any;
}
function driveBots() {
  const h = S.P.H;
  for (const p of players.values()) {
    if (!p.bot) continue;
    const sp = S.getPlayer(world, p.id); if (!sp) continue;
    if (!world.rope) { // 1층 (밧줄 아이템) · 시험 동굴: 봇마다 자기 길
      if (world.cave.lift) {
        if (world.phase !== 'play' || waitPeople()) { S.setInput(sp, 0, 0); continue; } // (사람이 있으면 사람이 움직이기 시작할 때까지 출발 자리에서 기다림)
        if (p.pilot.failed) { // 막힘: 동료 곁으로 옮겨 가장 가까운 데부터 이어서 (같이 건널 동료가 다 앞서 갔을 때 등). 곁에 설 동료가 없으면 처음 자리에서
          const q = world.cave.rooms.length ? S.joinNear(world, sp) : null;
          console.log(`  ${p.name}: ${p.pilot.failed} → ${q ? '동료 곁으로' : '처음 자리에서 다시'}`);
          if (!q) S.respawn(world, sp);
          Object.assign(p, botBrain(0, p.gear)); if (q) Pilot.resume(p.pilot, world, sp);
          continue;
        }
        if (p.pilot.done) p.rest += h; else p.rest = 0;
        if (!humans() && p.rest > 60) { console.log('  봇만 있는데 승강기에서 너무 오래 기다림 → 처음부터'); resetAll(); return; }
      }
      Pilot.drive(world, sp, p.pilot, h); continue;
    }
    if (world.players.find((q) => !q.dead) !== sp) { Pilot.follow(world, sp, p.follower, h); p.wasLead = false; continue; } // (죽은 사람은 줄에서 빠짐)
    // 줄 맨 앞의 봇 (사람이 없음): 그 동굴의 길을 감. 가는 도중에 맨 앞이 됐으면(앞사람이 나감 · 죽음) 가장 가까운 데부터 이어서
    sp.limp = false;
    if (!p.wasLead) { p.wasLead = true; if (sp.go) { Pilot.resume(p.pilot, world, sp); p.rest = 0; } }
    if (world.cave.lift) { // 1층: 다 오면 승강기에서 기다림 (Pilot이 쓰러진 동료를 일으키러 갔다 옴). 막혔거나 너무 오래 못 내려가면 처음부터
      if (world.phase !== 'play') { S.setInput(sp, 0, 0); continue; }
      if (p.pilot.failed || p.pilot.done) p.rest += h; else p.rest = 0;
      if ((p.pilot.failed && p.rest > 3) || p.rest > 60) { console.log(`  길잡이 봇: ${p.pilot.failed || '승강기에서 너무 오래 기다림'} → 처음부터`); resetAll(); return; }
      Pilot.drive(world, sp, p.pilot, h); continue;
    }
    // 밧줄 동굴: 끝나거나 막히면 잠깐 쉬었다가 모두 처음 자리로
    if (p.pilot.done || p.pilot.failed) {
      S.setInput(sp, 0, 0); p.rest += h;
      const all = world.players.every((q) => q.done || q.dead);
      if ((p.pilot.failed && p.rest > 3) || (all && p.rest > 4) || p.rest > 20) { resetAll(); return; }
    } else Pilot.drive(world, sp, p.pilot, h);
  }
}

// 동굴에서 일어난 일을 큰 화면(연출 · 소리)과 해당 폰(번쩍임)에 알림
function events(list) {
  for (const e of list) {
    const p = byId(e.id);
    if (e.k === 'gem' && e.big) for (const id of e.ids) tally(id).big++; // (기록: 같이 캔 큰 보석)
    else if (e.k === 'air' || e.k === 'jar') tally(e.id)[e.k === 'air' ? 'airs' : 'jars']++;
    else if (e.k === 'die') tally(e.id).died = 1;
    else if (e.k === 'lift') run.liftAt = world.t - world.liftT; // (승강기가 출발한 순간. 통과 시간 = 첫 움직임부터 여기까지)
    if (e.k === 'stun') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'stun' }); }
    else if (e.k === 'wake') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'wake' }); const q = byId(e.by); if (e.o2 && q && q.ws) send(q.ws, { t: 'fx', k: 'share', o2: e.o2 }); }
    else if (e.k === 'die') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'die' }); if (p) console.log(`  ${p.name} 사망`); }
    else if (e.k === 'wipe') { if (!world.cave.lift) wipeAt = performance.now() + WIPE_MS; for (const q of players.values()) if (q.ws) send(q.ws, { t: 'fx', k: 'wipe' }); }
    else if (e.k === 'fail') { resultAt = performance.now() + FAIL_MS; if (!e.why) console.log(`  탐험대가 모두 쓰러짐: 1층 실패 (캔 보석 ${world.result.lost}개를 잃음)`); }
    else if (e.k === 'saveJump') { const q = byId(e.near); if (q && q.ws) send(q.ws, { t: 'fx', k: 'saved' }); if (p) console.log(`  ${p.name}: 쓰러진 ${q ? q.name : '?'} 곁으로 (기름 -${e.oil}초)`); }
    else if (e.k === 'floorDone') showResult();
    else if (e.k === 'gem') { for (const id of e.ids) { const q = byId(id); if (q && q.ws) send(q.ws, { t: 'fx', k: e.big ? 'gemBig' : 'gem' }); } }
    else if (e.k === 'lift') { for (const q of players.values()) if (q.ws) send(q.ws, { t: 'fx', k: 'lift' }); console.log(`  승강기 출발: 보석 ${e.gems}개`); }
    else if (e.k === 'oilLow' || e.k === 'oilOut') { for (const q of players.values()) if (q.ws) send(q.ws, { t: 'fx', k: e.k === 'oilLow' ? 'oillow' : 'oilout' }); console.log(e.k === 'oilLow' ? '  기름이 얼마 안 남음' : '  기름이 바닥남'); }
    else if (e.k === 'tie' || e.k === 'untie' || e.k === 'ropeWarn') { // 밧줄: 묶인 두 사람의 폰에
      for (const id of e.k === 'tie' ? [e.id, e.to] : [e.a, e.b]) { const q = byId(id); if (q && q.ws) send(q.ws, { t: 'fx', k: e.k, why: e.why || '' }); }
    }
    else if (e.k === 'door') { for (const q of players.values()) if (q.ws) send(q.ws, { t: 'fx', k: 'door', lock: e.lock ? 1 : 0 }); console.log(e.lock ? '  잠긴 쇠창살이 열림' : '  둘이 누르는 문이 열림'); }
    else if (e.k === 'key') { for (const q of players.values()) if (q.ws) send(q.ws, { t: 'fx', k: 'key', me: q.id === e.id ? 1 : 0, by: p ? p.name : '' }); if (p) console.log(`  ${p.name}: 열쇠 수정을 주움`); }
    else if (e.k === 'toolMiss') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'miss', tool: e.tool, why: e.why || '', s: e.t || 0 }); }
    else if (e.k === 'reveal') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'found', what: e.what }); }
    else if (e.k === 'rockBreak') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'break' }); if (p) console.log(`  ${p.name}: 금 간 바위를 부숨`); }
    else if (e.k === 'shieldBlock') { if (p && p.ws) send(p.ws, { t: 'fx', k: 'block' }); }
    else if (e.k === 'bag') { // 산소 주머니: 준 사람 · 받은 사람
      if (p && p.ws) send(p.ws, { t: 'fx', k: 'give', o2: e.give });
      for (const id of e.ids) { if (id === e.id) continue; const q = byId(id); if (q && q.ws) send(q.ws, { t: 'fx', k: 'got', by: p ? p.name : '' }); }
    }
    else if (PHONE_FX[e.k]) { if (p && p.ws) send(p.ws, { t: 'fx', k: PHONE_FX[e.k] }); }
    else if (e.k === 'flag') {
      if (p && p.ws) send(p.ws, { t: 'fx', k: 'flag' });
      if (p) console.log(`  ${p.name} 도착: ${e.t.toFixed(2)}초`);
      pushAll();
    }
  }
  if (hosts.size) { const s = JSON.stringify({ t: 'ev', e: list }); for (const ws of hosts) send(ws, s); }
}
// 서버가 만든 일(투표 · 새 층)을 큰 화면 소리 · 알림으로
function hostEv(e) { if (hosts.size) { const s = JSON.stringify({ t: 'ev', e: [e] }); for (const ws of hosts) send(ws, s); } }
// 폰을 떨게 할 일 (밧줄): 줄에 걸려 멈춤, 버티다 끌려가기 시작. 밧줄 아이템: 밧줄을 집음 (묶임 · 풀림 · 10초 남음은 위에서 두 사람에게)
// 산소: 얼마 안 남음, 산소 구역에서 가득 참, 독가스 · 숨 가쁜 구역에 들어섬. 기름 항아리를 주움 (기름이 얼마 안 남음 · 바닥남은 모든 폰에)
// 보석: 캔 사람에게(위에서), 흘린 보석을 주운 사람에게
// 도구 (7단계): 섬광을 다시 쓸 수 있음, 산소 주머니가 가득 참, 짙은 독가스에 들어섬
const PHONE_FX = { catch: 'catch', slip: 'slip', hold: 'hold', o2low: 'o2low', air: 'air', jar: 'jar', pick: 'pick', coil: 'coil', rejoin: 'rejoin', gas: 'gas', thin: 'thin', deep: 'deep', flashReady: 'flashok', bagFill: 'bagfill' };
// 결과 화면 메시지: 결과 + 사람마다 이름 · 색 · 봇인지 + 몇 초 뒤 처음부터 하는지
function resultMsg() {
  const who = {}; for (const p of players.values()) who[p.id] = [p.name, p.color, p.bot ? 1 : 0];
  // next: 다음 판이 새 동굴('new')인지 같은 동굴('same')인지 (무작위 동굴만), seed: 이 동굴 번호
  //   (8단계 원정) next: 'vote' 투표 중 · 'new' 새 원정 · 'same' 같은 원정을 처음 층부터. trip: 원정 요약 (trip.js summary, 투표 중이면 vote)
  //   (스테이지) next: 'vote' 다음 · 한 번 더 투표 중 · 'same' 같은 스테이지를 처음부터. stage: 스테이지 요약 (stageSummary)
  const now = performance.now(), voting = (trip && trip.vote) || (stg && stg.vote);
  const next = stg ? (stg.vote ? 'vote' : 'same') : trip ? (trip.vote ? 'vote' : trip.end === 'fail' ? 'same' : 'new') : settings.cave === 'random' ? (shown && shown.ok ? 'new' : 'same') : '';
  return { t: 'result', r: shown, who, again: voting ? 0 : Math.max(0, Math.round((againAt - now) / 1000)), rec: shown && run.result === shown ? run.rec : null, next,
    seed: trip ? trip.seed : settings.cave === 'random' ? rnd.seed : 0, trip: trip && shown && run.result === shown ? Trip.summary(trip, now) : null, stage: stg ? stageSummary(now) : null, key: run.key || 0 };
}
function clearResult() {
  wipeAt = 0; resultAt = 0; againAt = 0;
  if (!shown) return;
  shown = null; const s = JSON.stringify({ t: 'result', r: null });
  for (const ws of hosts) send(ws, s); for (const p of players.values()) if (p.ws) send(p.ws, s);
}
// 결과 화면 띄우기: 큰 화면과 모든 폰에 같은 결과 (이름 · 색을 붙여서). AGAIN_MS 뒤 처음부터
let resultKey = 0; // (결과마다 하나씩 늘어나는 번호: 원정이 끝나 같은 결과를 다시 보낼 때 화면이 처음부터 다시 그리지 않게)
function showResult() {
  const r = world.result; if (!r) return;
  shown = r; shownAt = performance.now(); againAt = shownAt + (humans() ? AGAIN_MS : AGAIN_BOT_MS);
  if (run.result !== r) { // (한 결과에 한 번만 기록)
    run.result = r; run.key = ++resultKey; run.rec = recordRun(r);
    if (stg) stageDone(r);
    else if (trip) { // (8단계 원정) 층 결과를 쌓고, 끝났으면 원정 기록 · 이어지면 투표
      Trip.addFloor(trip, r);
      tripFlags.tuned = tripFlags.tuned || run.tuned || !tuneDefault(); tripFlags.moved = tripFlags.moved || run.moved;
      if (trip.end) endTrip(true);
      else if (Trip.canGoDown(trip)) openVote();
    }
  }
  if ((trip && trip.vote) || (stg && stg.vote)) againAt = 0;
  sendResult();
  console.log(`  ${r.ok ? (stg ? `스테이지 ${stg.st.id} 마침` : '층을 마침') : '실패'}: 수레 ${r.cart} · 기름 ${r.oil}초 · 점수 ${r.score} · 별 ${r.starN}개${(trip && trip.vote) || (stg && stg.vote) ? ' · 투표 시작' : ''}`);
  if (run.rec && run.rec.kept) { // 기록이 바뀐 폰 · 큰 화면(대표 칭호 · 명예의 전당)에 알림
    for (const p of players.values()) if (p.ws && run.rec.p[p.id]) sendRec(p.ws);
    pushAll();
  }
}
function sendResult() {
  const s = JSON.stringify(resultMsg());
  for (const ws of hosts) send(ws, s);
  for (const p of players.values()) if (p.ws) send(p.ws, s);
}

// ---------- 원정 투표 (8단계) ----------
// 층을 마치면 15초 동안 폰에 "더 내려간다" · "올라간다". 사람만 투표 (봇은 안 셈). 사람이 없는 판(봇만)은 봇들이 3초 뒤 내려가자고 누름
let voteLeft = -1;
function openVote() {
  Trip.openVote(trip, performance.now()); voteLeft = -1;
  hostEv({ k: 'voteOpen', next: trip.floor + 1 });
  for (const p of players.values()) if (p.ws) send(p.ws, { t: 'fx', k: 'vote' });
}
const voters = () => [...players.values()].filter((p) => !p.bot && p.up && S.getPlayer(world, p.id)).map((p) => p.id);
function stepVote(now) {
  const v = trip.vote, who = voters();
  if (!who.length && !humans() && now - v.at >= Trip.P.BOT_VOTE * 1000 && !v.votes.size) { // 봇만: 봇들이 내려가자고
    for (const p of players.values()) if (p.bot) Trip.cast(trip, p.id, 1);
    voteSent(1);
  }
  const left = Math.ceil((v.until - now) / 1000);
  if (left !== voteLeft) { voteLeft = left; if (left <= 5 && left > 0) hostEv({ k: 'voteTick', left }); }
  const bots = !humans() ? [...players.values()].filter((p) => p.bot).map((p) => p.id) : [];
  const d = Trip.step(trip, now, who.length ? who : bots);
  if (!d) return;
  hostEv({ k: 'voteEnd', down: d === 'down' ? 1 : 0 });
  console.log(`  투표: ${d === 'down' ? '더 내려감' : '올라감'}`);
  if (d === 'down') nextFloor();
  else endTrip(false);
}
// 투표가 바뀜: 큰 화면 · 폰에 지금 표 (결과 메시지를 다시 보내지 않고 작은 메시지로). 스테이지면 다음 · 한 번 더 투표
function voteSent(down, id) {
  const m = JSON.stringify({ t: 'vote', v: stg && stg.vote ? stageVoteView(performance.now()) : Trip.summary(trip, performance.now()).vote });
  for (const ws of hosts) send(ws, m); for (const p of players.values()) if (p.ws) send(p.ws, m);
  hostEv({ k: 'vote', down: down ? 1 : 0, id: id || 0 });
}
// ---------- 스테이지를 마침 ----------
// 사람이 있던 판(G로 옮기지 않음)을 깨면 진행에 남김 (별 · 가장 빠른 시간 · 다음 스테이지 열림). 다음 스테이지가 열려 있으면 투표,
// 아니면(마지막 스테이지 · 봇만 한 판이라 아직 잠김) 결과 화면 뒤 같은 스테이지를 처음부터. 실패도 같은 스테이지를 처음부터
function stageDone(r) {
  const st = stg.st, time = r.ok && run.liftAt >= 0 && world.goT >= 0 ? run.liftAt - world.goT : 0;
  run.prog = null; run.counted = (run.people || STAGE_BOTS_COUNT) && !run.moved;
  if (r.ok && run.counted) {
    run.prog = PROG.clear(st.id, r, time);
    const nx = Stages.nextOf(STG, st.id); run.prog.opened = !!(nx && nx.cave && run.prog.first); // (이번에 처음 깨서 다음 스테이지가 열림)
    pushStages();
    console.log(`  진행: ${st.id} 별 ${PROG.done(st.id).stars}개 · 가장 빠른 ${PROG.done(st.id).t}초${run.prog.opened ? ` · ${nx.id} 열림` : ''}`);
  }
  if (!r.ok) return;
  const nx = afterOf(st);
  if (nx && nx.cave && Stages.unlocked(STG, PROG, nx.id, stageOpen)) openStageVote();
}
// 투표의 "다음": 다음 스테이지. 마지막 스테이지(3-10) 뒤에는 별 모으기 = 별이 셋이 안 되는 첫 열린 스테이지 (모두 별 셋이면 1-1)
function afterOf(st) {
  const nx = Stages.nextOf(STG, st.id); if (nx) return nx;
  return STG.all.find((s) => s.cave && Stages.unlocked(STG, PROG, s.id, stageOpen) && !((PROG.done(s.id) || {}).stars >= 3)) || STG.all.find((s) => s.cave) || null;
}
// 모든 구역 진행 (마지막 스테이지 결과의 엔딩에)
function allSummary() {
  const zones = STG.zones.map((z) => { const zd = z.stages.filter((q) => PROG.done(q.id)); return { n: z.n, name: z.name, of: z.stages.length, cleared: zd.length, stars: zd.reduce((a, q) => a + PROG.done(q.id).stars, 0) }; });
  const sum = (k) => zones.reduce((a, z) => a + z[k], 0);
  return { zones, of: sum('of'), cleared: sum('cleared'), stars: sum('stars'), t: Math.round(STG.all.reduce((a, s) => a + ((PROG.done(s.id) || {}).t || 0), 0)) };
}
function stageSummary(now) {
  const st = stg.st, nx = Stages.nextOf(STG, st.id), d = PROG.done(st.id), z = STG.zones.find((q) => q.n === st.zone);
  const zd = z.stages.filter((q) => PROG.done(q.id));
  return { id: st.id, n: st.n, zone: st.zone, zname: z.name, name: st.name, learn: st.learn, of: z.stages.length,
    best: d ? { stars: d.stars, t: d.t, score: d.score, n: d.n } : null,
    prog: shown && run.result === shown ? run.prog || null : null, counted: shown && run.result === shown ? (run.counted ? 1 : 0) : 0,
    next: nx ? { id: nx.id, name: nx.name, ready: nx.cave ? 1 : 0, open: nx.cave && Stages.unlocked(STG, PROG, nx.id, stageOpen) ? 1 : 0 } : null,
    zoneDone: zd.length === z.stages.length ? 1 : 0, cleared: zd.length, stars: zd.reduce((a, q) => a + PROG.done(q.id).stars, 0),
    final: nx ? 0 : 1, all: nx ? null : allSummary(),
    vote: stg.vote ? stageVoteView(now) : null };
}
function stageVoteView(now) { const nx = afterOf(stg.st); return Object.assign({ mode: 'stage', loop: Stages.nextOf(STG, stg.st.id) ? 0 : 1 }, Stages.voteView(stg.vote, now, nx)); }
function openStageVote() {
  stg.vote = Stages.openVote(performance.now()); voteLeft = -1;
  hostEv({ k: 'voteOpen', stage: 1 });
  for (const p of players.values()) if (p.ws) send(p.ws, { t: 'fx', k: 'vote' });
}
function stepStageVote(now) {
  const v = stg.vote, who = voters();
  if (!who.length && !humans() && now - v.at >= Stages.P.BOT_VOTE * 1000 && !v.votes.size) { // 봇만: 봇들이 다음 스테이지로
    for (const p of players.values()) if (p.bot) Stages.cast(v, p.id, 1);
    voteSent(1);
  }
  const left = Math.ceil((v.until - now) / 1000);
  if (left !== voteLeft) { voteLeft = left; if (left <= 5 && left > 0) hostEv({ k: 'voteTick', left }); }
  const bots = !humans() ? [...players.values()].filter((p) => p.bot).map((p) => p.id) : [];
  const d = Stages.step(v, now, who.length ? who : bots);
  if (!d) return;
  stg.vote = null;
  hostEv({ k: 'voteEnd', down: d === 'next' ? 1 : 0, stage: 1 });
  const nx = afterOf(stg.st);
  console.log(`  투표: ${d === 'next' ? `다음 스테이지 ${nx ? nx.id : ''}` : '한 번 더'}`);
  if (d === 'next' && nx && setStage(nx.id, true)) return;
  resetAll();
}
// 고르기 화면 목록이 바뀜 (스테이지를 깸 · 시험용 모두 열기)
function pushStages() { const s = JSON.stringify({ t: 'stages', list: Stages.listOf(STG, PROG, stageOpen), open: stageOpen ? 1 : 0 }); for (const ws of hosts) send(ws, s); }

// 원정이 끝남 (실패 · 3층 마침 · 올라감): 원정 기록 (명예의 전당 · 개인 최고) → 층 기록과 합쳐 결과에 붙임. 처음부터 다시까지 30초
function endTrip(atResult) {
  const rec = recordTrip();
  if (run.rec && rec) run.rec = mergeRec(run.rec, rec);
  console.log(`  원정 끝 (${trip.end === 'clear' ? '3층까지 완주' : trip.end === 'up' ? '올라감' : '실패'}): 원정 점수 ${trip.total} · 수레 ${trip.cart}${trip.bonus ? ` (완주 보너스 +${trip.bonus})` : ''}`);
  if (!atResult) { // (투표로 올라감: 같은 결과 화면에 원정 기록 · 다시 하기를 붙여 다시 보냄)
    againAt = performance.now() + (humans() ? AGAIN_MS : AGAIN_BOT_MS);
    sendResult();
    if (run.rec && run.rec.kept) { for (const p of players.values()) if (p.ws && run.rec.p[p.id]) sendRec(p.ws); pushAll(); }
  }
}
function recordTrip() {
  const members = recMembers();
  const rec = REC.recordTrip({ trip: Trip.summary(trip, 0), at: Date.now(), hub: !!HUB_URL, tuned: tripFlags.tuned || !tuneDefault(), moved: tripFlags.moved, members });
  if (rec.kept && rec.team) console.log(`  원정 기록: 명예의 전당 ${rec.team.rank}위`);
  return rec;
}
// 층 기록 + 원정 기록: 사람마다 새 칭호를 합치고, 최고 점수는 원정 것, 명예의 전당은 원정 것
function mergeRec(a, b) {
  const out = Object.assign({}, a, { team: b.team || a.team || null, trip: 1, p: {} });
  for (const id of new Set([...Object.keys(a.p || {}), ...Object.keys(b.p || {})])) {
    const x = (a.p || {})[id], y = (b.p || {})[id];
    out.p[id] = Object.assign({}, x || {}, y ? { best: y.best, prevBest: y.prevBest, shown: y.shown } : {}, { got: [...((x && x.got) || []), ...((y && y.got) || [])] });
  }
  return out;
}
// 기록에 남길 사람: 결과가 뜰 때 동굴에 있던 모두 (봇 · 손님 · 안 움직인 사람은 records.js가 뺌)
const recAcct = (p) => (!p ? null : p.bot ? p.testAcct || null : p.acct);
function recMembers() {
  return world.players.map((sp) => {
    const p = byId(sp.id), t = tally(sp.id);
    return { id: sp.id, name: p ? p.name : '?', acct: recAcct(p), bot: !p || (p.bot && !p.testAcct), moved: !!sp.go, big: t.big, airs: t.airs, jars: t.jars, died: t.died };
  });
}
function recordRun(r) {
  const members = recMembers();
  const time = r.ok && run.liftAt >= 0 && world.goT >= 0 ? run.liftAt - world.goT : 0;
  const rec = REC.recordRun({ r, time, at: Date.now(), hub: !!HUB_URL, tuned: run.tuned || !tuneDefault(), moved: run.moved, members, trip: trip ? 1 : 0, stage: stg ? { id: stg.st.id, n: stg.st.n, zone: stg.st.zone } : null });
  const WHY = { nohub: '허브 없이 켬', bots: '봇만 있음', tuned: '조작감을 바꿈', moved: 'G로 옮김', nologin: '로그인한 사람이 없음' };
  if (!rec.kept) console.log(`  기록 안 함: ${WHY[rec.why] || rec.why}`);
  else {
    const names = Object.keys(rec.p).map((id) => { const x = rec.p[id]; return x.acct + (x.got.length ? ` (새 칭호 ${x.got.map((g) => g.name).join(' · ')})` : ''); });
    console.log(`  기록: ${names.join(', ')}${rec.team ? ` · 명예의 전당 ${rec.team.rank}위` : ''}${rec.time ? ` · ${rec.time}초` : ''}`);
  }
  return rec;
}
// 폰에 내 기록 (로그인 안 했으면 r = null. hub = 허브로 켰는지)
function sendRec(ws) { send(ws, { t: 'rec', r: ws.acct ? REC.view(ws.acct) : null, hub: HUB_URL ? 1 : 0 }); }

// ---------- 화면에 보낼 것 ----------
let frameSeq = 1; // 동굴을 바꾸면 늘어남 (큰 화면이 시계를 새로 맞춤)
function hostFrame() { // 계산할 때마다 (큰 화면은 같은 컴퓨터라 부담 없음)
  if (!hosts.size) return;
  const m = { t: 'f', T: Math.round(world.t * 1e4) / 1e4, s: frameSeq, p: S.snapshot(world), r: world.ropes.length ? S.ropeSnap(world) : null, j: S.jarMask(world), o: Math.round(world.oil * 10) / 10, w: world.wiped ? 1 : 0 };
  if (!world.rope && world.ropes.length) m.rt = S.ropeTimes(world); // 밧줄 아이템: 줄마다 남은 시간
  if (world.boxes.length) m.bx = S.boxSnap(world);                   // 상자마다 남은 밧줄
  if (world.doors.length) { m.dr = S.doorMask(world); m.pl = S.plateSnap(world); } // 열린 문, 문마다 밟힌 발판 수
  if (world.keys.length) m.ky = S.keyMask(world);                        // 주운 열쇠 수정
  if (world.gems.length) { m.g = S.gemMask(world); m.gp = S.gemProg(world); if (world.gems.some((g) => g.hidden)) m.gs = S.gemSeen(world); } // (gs: 숨은 보석이 있으면 보이는 것)
  if (world.cracks.length) m.ck = S.crackSnap(world);                  // 금 간 바위 (7단계): 부서진 것 · 보이는 것 · 쪼는 중
  if (world.loose.length) m.lg = S.looseSnap(world);
  if (world.rocks.length) m.rk = S.rockSnap(world);
  if (world.hz) m.hz = S.HZ.snap(world);                                // (8단계) 층별 위험: 무너지는 바닥 · 용암 틈 · 박쥐
  if (world.quake >= 0) m.qk = Math.round(world.quake * 10) / 10;        // (8단계) 붕괴 중: 시작한 지 몇 초
  if (world.goT >= 0) m.pc = Math.round(world.pace * 100) / 100;        // (8단계) 완급 조절: 위험 빈도 배율
  if (world.cave.lift) { m.ph = PHASE[world.phase]; m.bag = world.bag; m.cart = world.cart; m.li = [world.liftIn, world.liftNeed, Math.round(world.liftWait * 100) / 100, Math.round(world.liftT * 100) / 100]; }
  const s = JSON.stringify(m);
  for (const ws of hosts) send(ws, s);
}
const PHASE = { play: 0, lift: 1, done: 2, fail: 3 };
function caveMsg() {
  const st = stg && settings.cave === 'stage' ? stg.st : null, d = st && PROG.done(st.id);
  return { t: 'cave', id: settings.cave, cave: caveSrc(), seed: settings.cave === 'random' ? rnd.seed : 0, floor: settings.cave === 'random' ? rnd.floor : world.cave.floor || 0, start: trip ? trip.start : 0, trip: trip ? { seed: trip.seed, cart: trip.cart, pts: trip.pts, floors: trip.floors.length } : null, floors: Floors.FLOORS, caves: Object.keys(CAVES).map((id) => ({ id, name: CAVE_NAMES[id] || CAVES[id].name })), tuneRange: S.TUNE, tuneDef: S.DEFAULTS,
    stage: st ? { id: st.id, n: st.n, zone: st.zone, zname: (STG.zones.find((z) => z.n === st.zone) || {}).name || '', name: st.name, learn: st.learn, oil: st.oil, best: d ? { stars: d.stars, t: d.t } : null } : null,
    stages: Stages.listOf(STG, PROG, stageOpen), stageOpen: stageOpen ? 1 : 0 };
}
function tuneOut() { const o = {}; for (const k of Object.keys(S.TUNE)) o[k] = S.P[k]; return o; }
function hostState() {
  return { t: 'state', max: MAX_PLAYERS, url: joinUrl(), bots: settings.bots, cave: settings.cave, seed: settings.cave === 'random' ? rnd.seed : 0, rope: !!world.rope, tune: tuneOut(), jump: S.jumpInfo(),
    players: [...players.values()].map((p) => { const sp = S.getPlayer(world, p.id), a = recAcct(p); return { id: p.id, name: p.name, color: p.color, bot: !!p.bot, up: !!p.up, acct: p.acct, rtt: p.rtt || 0, best: sp ? sp.best : 0, title: a ? REC.shown(a) : null, tool: sp ? sp.tool : '' }; }),
    hall: REC.hall(5) };
}
let pushTimer = null;
function pushAll() { // 참가자가 바뀌었을 때 (모아서)
  if (pushTimer) return;
  pushTimer = setTimeout(() => { pushTimer = null; const s = JSON.stringify(hostState()); for (const ws of hosts) send(ws, s); }, 30);
}
// 큰 화면에서 이 사람의 화면 자리: 사람(봇 빼고) 들어온 차례. 큰 화면도 같은 차례로 나눔
function viewOf(p) { let i = 0, n = 0; for (const q of players.values()) { if (q.bot) continue; if (q === p) i = n; n++; } return { v: i, nv: n }; }
// 폰: 바뀐 게 있을 때만 보냄. 너무 자주거나(ME_MS) 폰이 못 받고 있으면 지금은 건너뛰고, 다음에 그때의 것으로 (lastSent가 비었으면 = 막 붙었거나 새 동굴이면 바로)
function phoneState(p) {
  const sp = S.getPlayer(world, p.id); if (!sp) return;
  const at = performance.now(); if (p.lastSent && (at - p.meAt < ME_MS || p.ws.bufferedAmount > 4096)) return;
  const view = viewOf(p);
  const m = { t: 'me', n: players.size, v: view.v, nv: view.nv, stun: sp.stun > 0 ? Math.ceil(sp.stun) : 0, rev: sp.stun > 0 && sp.revive > 0,
    dead: sp.dead ? 1 : 0, wiped: world.wiped ? 1 : 0, o2: Math.ceil(sp.o2), o2m: S.P.O2_MAX, low: sp.low && !sp.dead ? 1 : 0, go: sp.go ? 1 : 0,
    fl: world.cave.floor || 1, sg: stg && settings.cave === 'stage' ? stg.st.id : '', oil: Math.ceil(world.oil), oilm: S.P.OIL_MAX + (world.oilBonus || 0), oilLow: world.oilLow ? 1 : 0, qk: world.quake >= 0 ? 1 : 0,
    done: sp.done, time: sp.done ? Math.round(sp.runT * 10) / 10 : 0, best: Math.round(sp.best * 10) / 10,
    rope: world.rope ? 1 : 0, hang: sp.hang && !sp.ground ? 1 : 0, slip: sp.slip ? 1 : 0, strain: sp.strain > 0 && !sp.slip ? 1 : 0, load: Math.round(sp.load * 10) / 10 };
  if (!world.rope && world.cave.boxes.length) { // 밧줄 아이템: 들고 있는지, 지금 묶을 수 있는 동료, 묶인 동료와 남은 시간
    m.item = 1; m.coil = sp.coil >= 0 ? 1 : 0; m.rtm = Math.round(S.P.ROPE_TIME);
    if (world.cave.rooms.length) { m.rj = S.canRejoin(world, sp) ? 1 : 0; m.rjo = Math.round(S.P.REJOIN_OIL); } // '동료 곁으로'를 쓸 수 있음 (혼자 떨어져 있음)
    const now = performance.now();
    if (sp.coil >= 0 && (!p.tieAt || now - p.tieAt > 200)) { p.tieAt = now; const t = S.tieTarget(world, sp), q = t && byId(t.q.id); p.tieTo = q ? q.name : ''; }
    if (sp.coil < 0) p.tieTo = '';
    m.to = p.tieTo || '';
    const r = sp.rp || sp.rn;
    if (r) { const q = byId((r.a === sp ? r.b : r.a).id); m.tied = Math.ceil(r.t); m.tw = q ? q.name : ''; m.tn = (sp.rp ? 1 : 0) + (sp.rn ? 1 : 0); }
    // 혼자 밧줄 방에 옴 (같이 건널 동료가 아무도 없음): 봇을 넣거나 친구를 부르라고
    if (S.roomAt(world.cave, sp.x, sp.y - 0.5) >= 0 && !sp.dead && !world.players.some((q) => q !== sp && !q.dead && !q.away)) m.solo = 1;
  }
  { // 쓰러진 동료 가운데 가장 가까운 사람: 이름 · 거리(m) · 사망까지 남은 초
    let best = null, bd = Infinity;
    for (const q of world.players) { if (q === sp || !(q.stun > 0) || q.dead) continue; const d = Math.hypot(q.x - sp.x, q.y - sp.y); if (d < bd) { bd = d; best = q; } }
    if (best && !sp.dead) { const q = byId(best.id); m.dn = [q ? q.name : '?', Math.round(bd), Math.ceil(best.stun), best.rescuer ? 1 : 0]; }
  }
  if (world.cave.lift) { // 1층: 보석 (캔 것 · 수레), 캐는 중 (1 캐는 중 · 2 큰 보석인데 혼자), 승강기 (탔는지 · 몇 명 탔는지), 진행 (PHASE)
    m.lift = 1; m.ph = PHASE[world.phase]; m.bag = world.bag; m.cart = world.cart;
    const g = sp.mine >= 0 ? world.gems[sp.mine] : null;
    m.mine = g ? (sp.mineAlone ? 2 : 1) : 0; m.mp = g ? Math.round(g.prog * 20) * 5 : 0;
    m.lin = sp.inLift ? 1 : 0; m.ln = world.liftIn; m.lnd = world.liftNeed;
  }
  if (sp.zone && !sp.dead) { m.zn = sp.zone; m.zr = S.zoneRate(sp.zone); } // 짙은 독가스(3) · 독가스(2) · 숨 가쁜 구역(1): 산소가 몇 배로 빨리 주는지
  if (toolsOn()) gearState(p, sp, m);
  if (world.keys.length) { m.ky = world.keys.filter((k) => k.taken).length; m.kyn = world.keys.length; }
  const s = JSON.stringify(m);
  if (s !== p.lastSent) { p.lastSent = s; p.meAt = at; send(p.ws, s); }
}

// 폰의 도구 (7단계): tl 든 도구, ta · tk 도구마다 (아래), tc 지금 고를 수 있음, th 고르기 칸에 보일 도구마다 든 사람 [이름, 0 없음 · 1 나 · 2 사람 · 3 봇]
//   곡괭이: ta 부수는 중이면 1~100 (%), tk 손이 닿는 금 간 바위가 있음
//   큰 등불: ta 섬광 중이면 -1, 아니면 다시 쓰기까지 초, tk 섬광으로 드러날 숨은 것이 둘레에 있음 (0.3초마다 셈)
//   방패: ta 들고 있음, tk 낙석 골짜기 안이거나 둘레에 돌이 떨어지려 함
//   산소 주머니: ta 주머니의 산소(초), tk 나나 옆 동료가 산소가 모자람 (주면 좋음)
function gearState(p, sp, m) {
  m.tl = sp.tool || '';
  if (canGear(sp)) {
    m.tc = 1;
    m.th = S.TOOLS.map((t) => { const q = [...players.values()].find((x) => x.gear === t); return q ? [q.name, q === p ? 1 : q.bot ? 3 : 2] : ['', 0]; });
  }
  if (sp.dead) return;
  const t = sp.tool;
  if (t === 'pick') { const s = sp.dig >= 0 && world.cracks[sp.dig]; m.ta = s ? Math.max(1, Math.round(s.prog * 100)) : 0; m.tk = S.digTarget(world, sp) >= 0 ? 1 : 0; }
  else if (t === 'lamp') {
    m.ta = sp.flashT > 0 ? -1 : Math.ceil(sp.flashCd);
    const now = performance.now();
    if (!p.hintAt || now - p.hintAt > 300) { p.hintAt = now; p.hint = S.hiddenNear(world, sp) > 0 ? 1 : 0; }
    m.tk = p.hint || 0;
  } else if (t === 'shield') {
    m.ta = sp.shield ? 1 : 0;
    m.tk = S.fallAt(world.cave, sp.x, sp.y - S.D.HT / 2) >= 0 || world.rocks.some((r) => r.land > sp.y - S.D.HT && r.y < sp.y && Math.abs(r.x - sp.x) < 3) ? 1 : 0;
  } else if (t === 'bag') {
    m.ta = Math.floor(sp.bag);
    m.tk = sp.bag >= 1 && world.players.some((q) => !q.dead && !q.away && Math.hypot(q.x - sp.x, q.y - sp.y) <= S.P.BAG_R && q.o2 < S.P.O2_MAX * 0.5) ? 1 : 0;
  }
}

// ---------- 메시지 ----------
const NEAR = []; // 찍은 자리에서 가까운 순서로 살펴볼 자리들 (0.1m 간격, 1m 안)
for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) NEAR.push([dx / 10, dy / 10]);
NEAR.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
function onHost(ws, m) {
  if (m.t === 'bots') { if (Number.isInteger(m.n) && m.n >= 0 && m.n < MAX_PLAYERS) { settings.bots = m.n; syncBots(); pushAll(); } return; }
  if (m.t === 'kick') { const p = byId(m.id); if (p && !p.bot) dropPlayer(p); return; }
  if (m.t === 'reset') { resetAll(); return; }  // 모두 처음 자리로 (1층은 처음부터, 같은 동굴)
  if (m.t === 'again') { again(); return; }     // 결과 화면의 '다시 하기' (무작위 동굴을 마쳤으면 새 동굴)
  if (m.t === 'cave') { if (typeof m.id === 'string') setCave(m.id, m.seed != null && isFinite(m.seed) ? Number(m.seed) : null, Number(m.floor) || 0); return; } // 동굴 바꾸기 · 새 무작위 동굴 · 번호로
  if (m.t === 'place') { // 시험용: 큰 화면에서 찍은 자리로 옮김. 딱 그 자리가 바위면 가까운 빈자리를 찾음. 밧줄 동굴에서는 탐험대 전체를 옮김
    const p = byId(m.id), sp = p && !p.bot ? S.getPlayer(world, p.id) : null, x = Number(m.x), y = Number(m.y);
    if (!sp || !isFinite(x) || !isFinite(y)) return;
    if (!world.rope) S.untieAll(world, sp, 'self'); // 밧줄 아이템: 묶여 있었으면 풀고 옮김
    for (const [dx, dy] of NEAR) {
      if (!S.fits(world.cave, x + dx, y + dy)) continue;
      for (const q of world.rope ? world.players : [sp]) S.place(world, q, x + dx, y + dy);
      run.moved = true; // (옮긴 판은 기록하지 않음)
      if (world.rope) { resetBots(); for (const b of players.values()) if (b.follower) Pilot.resetFollower(b.follower); }
      break;
    }
    return;
  }
  if (m.t === 'tune') { if (typeof m.k === 'string' && S.tune(m.k, Number(m.v))) { if (!tuneDefault()) run.tuned = true; pushAll(); } return; } // (기본값과 다르게 한 판은 기록하지 않음)
  if (m.t === 'tuneReset') { S.tuneReset(); pushAll(); return; }
  if (m.t === 'hall') { send(ws, Object.assign({ t: 'hall' }, REC.hallFull())); return; } // 명예의 전당 판
  if (m.t === 'decide') { const v = stg && stg.vote ? stg.vote : trip && trip.vote; if (v) { v.forced = m.down ? 1 : 0; v.until = 0; } return; } // (8단계 시험용) 투표를 바로 정함 (스테이지: down 1 다음 · 0 한 번 더)
  if (m.t === 'stage') { if (typeof m.id === 'string') setStage(m.id); return; } // 스테이지 고르기 (열린 것만)
  if (m.t === 'stageOpen') { stageOpen = !!m.on; pushStages(); return; } // (시험용) 잠긴 스테이지도 고를 수 있게
}
function onPhone(ws, m) {
  if (m.t === 'auth' && HUB_URL) return hubWho(m.hub, (id) => { ws.acct = id || null; if (ws.player) ws.player.acct = ws.acct; send(ws, { t: 'acct', ok: !!id, id: id || null }); sendRec(ws); pushAll(); });
  if (m.t === 'rec') { sendRec(ws); return; } // 내 기록 다시 보내 줘
  if (m.t === 'wear') { if (ws.acct && typeof m.id === 'string' && REC.wear(ws.acct, m.id)) pushAll(); sendRec(ws); return; } // 대표 칭호 고르기 ('' = 자동)
  if (m.t === 'ping') { // 지연 재기: 폰이 보낸 시각을 그대로 돌려줌. 폰이 잰 값은 큰 화면에도 보여 줌
    fast(ws, { t: 'pong', c: m.c });
    if (ws.player && isFinite(m.rtt)) { const v = Math.max(0, Math.min(9999, Math.round(m.rtt))); if (v !== ws.player.rtt) { ws.player.rtt = v; pushAll(); } }
    return;
  }
  if (m.t === 'code') { // 게임 이름 비밀코드 (참가 전 첫 화면에서도). 너무 빨리 거듭 넣으면 무시
    const now = Date.now(); if (now - (ws.codeAt || 0) < 500) return send(ws, { t: 'codeAns', ok: 0, wait: 1 }); ws.codeAt = now;
    const ok = typeof m.c === 'string' && m.c.length <= 40 && codeHash(m.c) === CODE_HASH;
    send(ws, { t: 'codeAns', ok: ok ? 1 : 0 });
    if (ok && !altName) { console.log('  비밀코드: 게임 이름이 바뀌었어요'); setAltName(true); }
    return;
  }
  if (m.t === 'hello') {
    ws.beat = !!m.beat; ws.quiet = 0; // (beat: 스틱을 밀고 있는 동안 되풀이해 보내는 화면. 옛 화면 · 큰 화면의 키보드는 바뀔 때만 보내니 QUIET_MS를 안 씀)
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
      const sp = S.addPlayer(world, p.id, humanSlot()); // 밧줄 동굴: 마지막 사람 뒤에 이어 섬 (그 사람 자리에서 시작)
      p.gear = freeGear(p); if (toolsOn()) S.setTool(world, sp, p.gear); // (도구: 아무도 안 든 것 가운데 앞의 것)
      if (midGame() && !run.people) { // (봇이 먼저 멀리 가 있지 않게. 원정이 이미 다음 층까지 갔으면 원정을 처음 층부터)
        console.log('  봇만 하던 판에 사람이 들어옴 → 처음부터 같이');
        if (trip && trip.floors.length) startTrip(trip.seed, trip.start); else resetAll();
      }
      else if (midGame()) S.joinNear(world, sp);          // 1층: 판이 벌어졌으면 동료 곁에서
      run.people = true;
      console.log(`  + ${name}`);
    } else p.name = name;
    attach(ws, p); return;
  }
  const p = ws.player; if (!p) return;
  const sp = S.getPlayer(world, p.id); if (!sp) return;
  // 스틱과 점프. 스틱은 빠른 길로 와서 빠질 수 있으니, 폰은 '지금 스틱 + 지금까지 점프를 누른 횟수(j) + 마지막으로 누른 지 몇 ms(a)'를 되풀이해 보냄.
  // 점프는 확실한 길('j', n = 몇 번째)로도 옴 → 먼저 온 쪽으로 한 번만 뜀. 'j'가 먼저 왔으면 같이 온 스틱이 가장 새것 (사다리에서 옆으로 뛸 때 방향이 맞게)
  // 조용하던 폰의 'j'는 끊긴 동안 밀려 있던 옛 점프일 수도 있으니, 같이 보낸 스틱(누른 지 몇 ms인지 앎)이 올 때까지 잠깐(JUMP_WAIT_MS) 기다림
  if (m.t === 'in') {
    ws.quiet = 0; S.setInput(sp, Number(m.x), Number(m.y)); if (ws.late && m.j >= ws.late.n) ws.late = null;
    if (m.j > ws.jumps) { ws.jumps = m.j; if (!(m.a > JUMP_OLD_MS)) S.pressJump(sp); }
    return;
  }
  if (m.t === 'j') {
    if (m.n == null) { S.pressJump(sp); return; } // (옛 화면 · 큰 화면의 키보드)
    if (!(m.n > ws.jumps)) return;
    if (ws.beat && ws.quiet > quietMs(ws)) { ws.late = m; ws.lateT = 0; } else jumpNow(ws, sp, m);
    return;
  }
  if (m.t === 'tool') { S.useRope(world, sp); return; }          // 밧줄 버튼: 들고 있는 밧줄로 가장 가까운 동료와 묶기
  if (m.t === 'untie') { S.untieAll(world, sp, 'self'); return; } // 밧줄 버튼 길게: 내 줄을 풂
  if (m.t === 'use') { if (toolsOn()) S.toolDown(world, sp); return; } // 도구 버튼 (7단계): 누름 · 뗌 (방패는 누르고 있는 동안)
  if (m.t === 'unuse') { S.toolUp(world, sp); return; }
  if (m.t === 'gear') { chooseGear(p, sp, String(m.tool || '')); return; } // 도구 고르기
  if (m.t === 're') { // 밧줄 동굴에서는 혼자 처음 자리로 못 감 (큰 화면의 '모두 처음 자리로')
    if (world.rope) return;
    if (world.cave.rooms.length) { S.rejoin(world, sp); return; } // 1층: '동료 곁으로' (혼자 갇혔을 때만, 기름을 씀)
    if (world.cave.lift && (sp.dead || sp.stun > 0 || world.phase !== 'play')) return;
    S.respawn(world, sp); return;
  }
  if (m.t === 'again') { if (shown && performance.now() - shownAt >= AGAIN_PHONE_MS) again(); return; } // 결과 화면에서 '다시 하기'
  if (m.t === 'vote') { // (8단계) 층 사이 투표: down 1 더 내려간다 · 0 올라간다. (스테이지) down 1 다음 스테이지 · 0 한 번 더
    if (stg && stg.vote) { if (Stages.cast(stg.vote, p.id, !!m.down)) voteSent(m.down, p.id); return; }
    if (trip && trip.vote && Trip.cast(trip, p.id, !!m.down)) voteSent(m.down, p.id);
    return;
  }
  if (m.t === 'leave') { console.log(`  - ${p.name}`); dropPlayer(p); }
}
function jumpNow(ws, sp, m) { ws.jumps = m.n; ws.quiet = 0; ws.late = null; S.setInput(sp, Number(m.x), Number(m.y)); S.pressJump(sp); }
function attach(ws, p) {
  const sp = S.getPlayer(world, p.id);
  if (p.ws && p.ws !== ws) { p.ws.player = null; try { p.ws.close(4001); } catch { /* 무시 */ } if (sp) S.toolUp(world, sp); } // (4001: 같은 폰의 다른 화면이 이어받음. 방패는 내림: 끊긴 동안 손을 뗐을 수 있고, 아직 누르고 있으면 폰이 'you'를 받고 다시 듦)
  p.ws = ws; p.up = true; p.lastSent = ''; ws.player = p;
  if (ws.acct) p.acct = ws.acct;
  if (sp) sp.away = false;
  send(ws, { t: 'you', id: p.id, name: p.name, color: p.color, net: NET_MS });
  sendRec(ws);
  if (shown) send(ws, resultMsg());
  pushAll();
}

// ---------- HTTP ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
// 글자 파일은 gzip으로 줄여 보내고(폰 화면 90KB → 30KB), 폰은 받은 것을 갖고 있다가 다음에 열 때 '그대로인지'만 물어봄(ETag).
// no-cache = 늘 물어보고 쓰라는 뜻이라, 파일을 고치면 바로 새것이 나감 (Paintball-party와 같은 방식)
const zipped = new Map(); // 파일 → { tag, gz: 줄인 것(Promise) }
const ZIP = /^(text|application\/json)|svg/;
function sendFile(req, res, file) {
  const no = () => { res.writeHead(404); res.end(); };
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) return no();
    const type = TYPES[path.extname(file)] || 'application/octet-stream', tag = '"' + st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36) + '"';
    const head = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: tag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
    const plain = () => fs.readFile(file, (err, buf) => { if (err) return no(); res.writeHead(200, head); res.end(buf); });
    if (!ZIP.test(type) || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return plain();
    let z = zipped.get(file);
    if (!z && zipped.size >= 100) zipped.clear(); // (대소문자를 안 가리는 컴퓨터에서 이름을 이리저리 바꿔 불러도 끝없이 쌓이지 않게)
    if (!z || z.tag !== tag) zipped.set(file, z = { tag, gz: new Promise((ok, bad) => fs.readFile(file, (err, buf) => (err ? bad(err) : zlib.gzip(buf, (er, gz) => (er ? bad(er) : ok(gz)))))) });
    z.gz.then((gz) => { res.writeHead(200, Object.assign({ 'Content-Encoding': 'gzip' }, head)); res.end(gz); }, () => { zipped.delete(file); plain(); });
  });
}
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p.includes('\0')) { res.writeHead(400); return res.end(); }
  if (p === '/') return sendFile(req, res, path.join(PUBLIC_DIR, 'play.html'));
  if (p === '/host') {
    if (!isLocal(req.socket.remoteAddress)) { res.writeHead(302, { Location: '/' }); return res.end(); }
    return sendFile(req, res, path.join(PUBLIC_DIR, 'host.html'));
  }
  if (p === '/edit') { // 방 조각 편집 화면 (이 컴퓨터에서만)
    if (!isLocal(req.socket.remoteAddress)) { res.writeHead(302, { Location: '/' }); return res.end(); }
    return sendFile(req, res, path.join(PUBLIC_DIR, 'edit.html'));
  }
  if (p === '/api/pieces') return apiPieces(req, res);
  if (p === '/api/stages') return apiStages(req, res);
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (p === '/sim.js') return sendFile(req, res, path.join(__dirname, 'sim.js')); // 큰 화면도 같은 규칙 파일로 지형을 읽음
  if (p === '/rope.js') return sendFile(req, res, path.join(__dirname, 'rope.js')); // (sim.js가 씀)
  if (p === '/light.js') return sendFile(req, res, path.join(__dirname, 'light.js')); // 등불 빛 · 그림자 계산
  if (p === '/caveplan.js' || p === '/cavegen.js') return sendFile(req, res, path.join(__dirname, p.slice(1))); // 길 찾기 · 동굴 만들기 (조각 편집 화면이 씀)
  if (p === '/pieces/floor1.js' || p === '/pieces/floor2.js' || p === '/pieces/floor3.js') return sendFile(req, res, path.join(__dirname, p.slice(1)));
  if (p === '/hazards.js' || p === '/floors.js') return sendFile(req, res, path.join(__dirname, p.slice(1))); // (8단계) 층별 위험 규칙 (sim.js가 씀) · 층마다 무작위 동굴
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
  sendFile(req, res, file);
});

// 방 조각 읽기 · 저장 (편집 화면). 저장은 이 컴퓨터에서만, pieces/custom.json에. 저장하면 다음 무작위 동굴부터 씀
function apiPieces(req, res) {
  const out = (code, o) => { res.writeHead(code, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (!isLocal(req.socket.remoteAddress)) return out(403, { ok: false, why: '이 컴퓨터에서만 돼요' });
  if (req.method === 'GET') return out(200, { ok: true, pieces: custom.all, used: custom.used.map((pc) => pc.id) });
  if (req.method !== 'POST') return out(405, { ok: false });
  let body = '', big = false;
  req.on('data', (c) => { body += c; if (body.length > 512 * 1024) { big = true; req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    let j; try { j = JSON.parse(body); } catch { return out(400, { ok: false, why: '읽을 수 없는 내용' }); }
    const list = Array.isArray(j && j.pieces) ? j.pieces : null;
    if (!list || list.length > 200) return out(400, { ok: false, why: '조각 목록이 아니에요' });
    const clean = [];
    for (const pc of list) {
      if (!pc || typeof pc.id !== 'string' || !/^[\w가-힣-]{1,40}$/.test(pc.id) || !Array.isArray(pc.rows) || pc.rows.some((r) => typeof r !== 'string')) return out(400, { ok: false, why: '조각 형식이 틀렸어요' });
      const keep = { id: pc.id, name: String(pc.name || pc.id).slice(0, 40), tags: Array.isArray(pc.tags) ? pc.tags.filter((t) => typeof t === 'string').slice(0, 4) : ['path'], rows: pc.rows.slice(0, 40).map((r) => r.slice(0, 40)), use: pc.use !== false };
      for (const k of ['w', 'h', 'weight']) if (Number.isFinite(pc[k])) keep[k] = pc[k];
      if (Floors.FLOORS.includes(pc.floor) && pc.floor !== 1) keep.floor = pc.floor; // (8단계) 어느 층 조각인지 (적지 않으면 1층)
      for (const k of ['flow', 'rooms', 'zones', 'signs', 'noFlip']) if (pc[k] != null) keep[k] = pc[k];
      clean.push(keep);
    }
    try { fs.writeFileSync(CUSTOM_FILE, JSON.stringify({ pieces: clean }, null, 1)); } catch (e) { return out(500, { ok: false, why: '저장 못 함: ' + e.message }); }
    loadCustom();
    out(200, { ok: true, used: custom.used.map((pc) => pc.id) });
  });
}

// 편집 화면의 스테이지 지도 통째로 고치기: GET 구역 파일 그대로, POST { id, cave } 저장 (길 찾기를 통과해야).
//   저장하면 스테이지를 다시 읽고 (지금 하는 판은 그대로, 다음 판부터 새 지도), 봇 2 · 3 · 4명이 끝까지 가 보는지 따로 돌려 봄 (게임이 안 멈추게 worker)
function stageBots(id, cb) {
  const code = `const { parentPort, workerData } = require('worker_threads');
const St = require(workerData.dir + '/stages.js'), { botRun } = require(workerData.dir + '/tools/botrun.js');
const st = St.load().byId.get(workerData.id), out = [];
if (st && st.cave) for (const n of [2, 3, 4]) { const r = botRun(st.cave, st.cave.route, n, n, { routes: st.cave.routes, oil: st.oil }); out.push({ n, ok: r.ok, why: r.why || '', t: Math.round(r.t * 10) / 10, minO2: Math.round(r.minO2) }); }
parentPort.postMessage(out);`;
  let done = false; const fin = (v) => { if (!done) { done = true; cb(v); } };
  try {
    const w = new Worker(code, { eval: true, workerData: { dir: __dirname, id } });
    w.once('message', fin); w.once('error', () => fin(null)); w.once('exit', () => fin(null));
  } catch { fin(null); }
}
function apiStages(req, res) {
  const out = (code, o) => { res.writeHead(code, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (!isLocal(req.socket.remoteAddress)) return out(403, { ok: false, why: '이 컴퓨터에서만 돼요' });
  if (req.method === 'GET') return out(200, { ok: true, zones: Stages.rawZones(), max: Stages.EDIT_MAX, now: stg ? stg.st.id : '' });
  if (req.method !== 'POST') return out(405, { ok: false });
  let body = '', big = false;
  req.on('data', (c) => { body += c; if (body.length > 1024 * 1024) { big = true; req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    let j; try { j = JSON.parse(body); } catch { return out(400, { ok: false, why: '읽을 수 없는 내용' }); }
    const id = j && typeof j.id === 'string' ? j.id : '';
    let r; try { r = Stages.saveEdit(id, j.cave); } catch (e) { r = { ok: false, why: '저장 못 함: ' + e.message }; }
    if (!r.ok) return out(400, r);
    STG = Stages.load({ log: console.log });
    if (stg && stg.st.id === id) { stg.st = STG.byId.get(id); stg.edit = true; }
    console.log(`  편집 화면: 스테이지 ${id} 지도를 고쳐 저장 (다음 판부터)`);
    pushStages();
    if (j.bots === false) return out(200, { ok: true, bots: null });
    stageBots(id, (bots) => out(200, { ok: true, bots }));
  });
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
wss.on('error', () => {});
wss.on('connection', (ws, req) => {
  if (LINK) LINK.attach(ws, req); // (폰이 빠른 길로 보낸 것도 아래 'message'로 똑같이 옴. 큰 화면은 대답을 안 해서 예전 그대로)
  ws.local = isLocal(req.socket.remoteAddress); ws.isAlive = true; ws.player = null; ws.role = null; ws.acct = null;
  ws.beat = false; ws.quiet = 0; ws.jumps = 0; ws.late = null; ws.lateT = 0; // 스틱을 되풀이해 보내는 폰인지 · 조용한 지 몇 ms · 이 연결에서 받은 점프 횟수 · 스틱을 기다리는 점프
  try { req.socket.setNoDelay(true); } catch { /* 무시 */ }
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  send(ws, nameMsg()); // 지금 게임 이름 (큰 화면 · 폰 모두)
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'host') {
      if (!ws.local) return send(ws, { t: 'error', code: 'host_local_only' });
      ws.role = 'host'; hosts.add(ws);
      send(ws, caveMsg());
      send(ws, hostState());
      if (shown) send(ws, resultMsg());
      return;
    }
    try { if (ws.role === 'host') onHost(ws, m); else onPhone(ws, m); } catch (e) { console.error('메시지 처리 오류:', e && e.message); } // 메시지 하나가 잘못돼도 서버는 계속
  });
  ws.on('close', () => {
    hosts.delete(ws);
    const p = ws.player;
    if (!p || p.ws !== ws) return;
    p.ws = null; p.up = false; p.lostAt = Date.now();
    const sp = S.getPlayer(world, p.id); if (sp) { sp.away = true; S.setInput(sp, 0, 0); S.toolUp(world, sp); } // 그 자리에 멈춰 서 있음 (방패도 내림: 끊긴 동안 손을 뗀 소식은 못 오니까)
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
  console.log(`  동굴 탐험대 서버가 켜졌어요 (스테이지: ${STG.zones.map((z) => `${z.n}구역 ${z.name} ${z.stages.filter((q) => q.cave).length}개`).join(' · ')} · 깬 스테이지 ${STG.all.filter((q) => PROG.done(q.id)).length}개) · 지금 동굴: ${caveName()}`);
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
