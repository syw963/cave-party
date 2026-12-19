// 동굴 탐험대 기록 · 칭호 (허브 계정별). 서버(server.js)만 씀.
// - 허브로 로그인한 사람만 계정 아이디로 쌓여요 (손님 · 봇은 안 쌓임). 저장은 DATA_DIR/records.json 하나.
// - 한 판이 끝나 결과 화면이 뜰 때 서버가 recordRun을 한 번 불러요. 그 판에서 한 번이라도 움직인 사람만 셈.
// - 칭호는 모으는 칭호예요: 조건을 채우면 영구히 얻고, 얻은 것 중 하나를 폰에서 골라 달고 다녀요(대표 칭호).
//   결과 화면의 구조왕 · 보석왕 · 낙하왕은 '이번 판 칭호'라서 여기서는 받은 횟수만 세요.
// - 명예의 전당: 기록에 남은 판의 점수 순위 상위 HALL_N판.
// - (8단계 원정) 무작위 동굴은 1 → 2 → 3층을 이어 가는 원정이라: 층마다 recordRun(info.trip = 1)으로 층 기록(통과 · 층별 가장 빠름 · 칭호)을 쌓고,
//   원정이 끝나면 recordTrip으로 명예의 전당 · 개인 최고 점수(원정 점수)를 남겨요. 한 층짜리 동굴(손으로 그린 1층 등)은 recordRun 하나로 다.
// - (스테이지) 스테이지 판은 recordRun(info.stage = { id, n, zone })으로: 스테이지마다 개인 기록(가장 빠른 시간 · 별 · 점수, a.stg)과
//   스테이지별 명예의 전당(가장 빠른 통과 STAGE_HALL_N판)에 남아요. 스테이지 판은 점수로 겨루는 명예의 전당 · 개인 최고 점수 · 가장 빠른 1층 · 번개 탐험대에는
//   안 셈 (스테이지마다 크기가 달라서). 기름 아끼미는 6번째 스테이지부터 (앞쪽은 작아서 저절로 남음).
// 칭호를 고치거나 더하려면 아래 TITLES에 한 줄 (모든 칭호는 '계정 기록에서 센 수 ≥ 목표'로 정해짐).
'use strict';
const fs = require('fs');
const path = require('path');
const { ZONES } = require('./stages/defs.js');

const LIGHTNING_S = 75;  // 번개 탐험대: 1층을 이 초 안에 통과 (첫 움직임 ~ 승강기 출발). 봇은 보석을 다 캐면 90~98초, 보석을 안 캐고 달리면 혼자 65초쯤
const FRUGAL_S = 90;     // 기름 아끼미: 기름을 이 초 이상 남기고 통과
const MAX_ACC = 500;     // 계정 수 한도 (허브와 같음)
const HALL_N = 10;       // 명예의 전당에 남기는 판 수
const MATES_MAX = 200;   // 같이 한 계정을 기억하는 수 한도
const TOP_N = 5;         // 명예의 전당 판의 계정 순위 줄 수
const LEGEND_MIN = 5;    // 동굴의 전설: 명예의 전당에 이만큼(이 판 포함) 쌓였을 때의 1위부터
const STAGE_HALL_N = 5;  // 스테이지마다 명예의 전당에 남기는 판 수 (가장 빠른 통과)
const FRUGAL_STAGE = 6;  // 1구역 스테이지 판은 이 번째 스테이지부터 기름 아끼미를 셈 (2구역부터는 모두)
// 구역마다 스테이지 id (구역 정복 · 별 칭호)
const ZONE_IDS = ZONES.map((z) => ({ n: z.n, name: z.name, ids: z.stages.map((d) => d.id) }));
const zoneClears = (a, zn) => { const z = ZONE_IDS.find((q) => q.n === zn); return z ? z.ids.filter((id) => a.stg[id] && a.stg[id].n > 0).length : 0; };
const zoneStars = (a, zn) => { const z = ZONE_IDS.find((q) => q.n === zn); return z ? z.ids.reduce((x, id) => x + (a.stg[id] ? a.stg[id].stars : 0), 0) : 0; };
// 구역마다 칭호 둘: '○○ 정복'(그 구역 스테이지를 모두 깸, 금) · '○○의 별'(그 구역 별을 모두, 전설)
const zoneTitles = () => ZONE_IDS.flatMap((z) => [
  [`zone${z.n}`, `${z.name} 정복`, `${z.n}구역 스테이지 ${z.ids.length}개를 모두 깸`, 3, 'explore', z.ids.length, (a) => zoneClears(a, z.n)],
  [`zone${z.n}star`, `${z.name}의 별`, `${z.n}구역 스테이지마다 별 셋 (별 ${z.ids.length * 3}개)`, 4, 'star', z.ids.length * 3, (a) => zoneStars(a, z.n)],
]);

const GROUPS = [['explore', '탐험'], ['star', '별'], ['gem', '보석'], ['rescue', '구조'], ['survive', '생존'], ['fun', '웃음'], ['team', '함께']];
// [id, 이름, 얻는 법, 등급(1 동 · 2 은 · 3 금 · 4 전설), 묶음, 목표, 센 수(계정 기록 a → 수)]
const ft = (k) => (a) => a.feats[k] || 0;
const TITLES = [
  ['first', '첫 발자국', '동굴 탐험을 처음 끝까지 함', 1, 'explore', 1, (a) => a.runs],
  ['clear1', '수정 동굴 통과', '1층을 처음 통과함', 1, 'explore', 1, (a) => a.cl['1'] || 0],
  ['clear2', '버섯 호수 통과', '2층을 처음 통과함', 2, 'explore', 1, (a) => a.cl['2'] || 0],
  ['clear3', '용암굴 통과', '3층을 처음 통과함', 3, 'explore', 1, (a) => a.cl['3'] || 0],
  ['abyss', '심연의 단골', '세 층 원정을 10번 완주함', 3, 'explore', 10, ft('trip')],
  ...zoneTitles(),
  ['regular', '동굴 단골', '30판 탐험함', 2, 'explore', 30, (a) => a.runs],
  ['veteran', '베테랑 탐험가', '100번 통과함', 3, 'explore', 100, (a) => a.clears],
  ['star3', '별 셋', '한 판에 별 셋', 2, 'star', 1, (a) => a.star3],
  ['stars', '별 사냥꾼', '별 100개 모음', 3, 'star', 100, (a) => a.stars],
  ['perfect', '완벽한 탐험', '별 셋 · 보석 하나도 안 남김 · 아무도 안 쓰러짐', 4, 'star', 1, ft('perfect')],
  ['miner', '곡괭이 손', '보석 50개 캠', 1, 'gem', 50, (a) => Math.floor(a.mined + 1e-6)],
  ['digger', '보석 광부', '보석 500개 캠', 3, 'gem', 500, (a) => Math.floor(a.mined + 1e-6)],
  ['bigpair', '큰 보석 단짝', '큰 보석 20개를 같이 캠', 2, 'gem', 20, (a) => a.big],
  ['cartfull', '수레 가득', '그 층 보석을 하나도 안 남기고 통과', 3, 'gem', 1, ft('cartfull')],
  ['helper', '내민 손', '처음으로 동료를 일으킴', 1, 'rescue', 1, (a) => a.revives],
  ['rescuer', '구조대원', '동료를 50번 일으킴', 2, 'rescue', 50, (a) => a.revives],
  ['lifeline', '생명줄', '구조왕을 15번 받음', 3, 'rescue', 15, (a) => a.kings.rescue],
  ['together', '두고 가지 않아', '아무도 사망하지 않고 10번 통과', 2, 'rescue', 10, ft('safe')],
  ['clean', '무사고', '한 번도 안 쓰러지고 통과', 2, 'survive', 1, ft('clean')],
  ['ironman', '무쇠 탐험가', '무사고 통과 20번', 3, 'survive', 20, ft('clean')],
  ['frugal', '기름 아끼미', `기름 ${FRUGAL_S}초 이상 남기고 통과`, 2, 'survive', 1, ft('frugal')],
  ['lightning', '번개 탐험대', `1층을 ${LIGHTNING_S}초 안에 통과`, 3, 'survive', 1, ft('lightning')],
  ['ghost', '유령 체험', '처음으로 사망함', 1, 'fun', 1, (a) => a.deaths],
  ['faller', '낙하 전문가', '낙하왕을 10번 받음', 2, 'fun', 10, (a) => a.kings.faller],
  ['diver', '동굴 다이버', '200번 떨어짐', 3, 'fun', 200, (a) => a.falls],
  ['tumbler', '오뚝이', '한 판에 3번 넘게 쓰러지고도 통과', 2, 'fun', 1, ft('tumbler')],
  ['full', '넷이 함께', '사람 넷이서 통과', 2, 'team', 1, ft('full')],
  ['friends', '발 넓은 탐험가', '서로 다른 계정 10명과 탐험', 3, 'team', 10, (a) => a.mates.length],
  ['solo', '나 홀로 탐험', '봇 없이 혼자 통과', 3, 'team', 1, ft('solo')],
  ['legend', '동굴의 전설', `명예의 전당 1위 판에 함께함 (${LEGEND_MIN}판 쌓인 뒤부터)`, 4, 'team', 1, ft('legend')],
  ['collector', '칭호 수집가', '칭호 20개를 모음', 4, 'team', 20, (a) => Object.keys(a.titles).filter((k) => k !== 'collector' && BY_ID[k]).length],
].map(([id, name, desc, rank, group, goal, cnt]) => ({ id, name, desc, rank, group, goal, cnt }));
const BY_ID = Object.create(null); for (const t of TITLES) BY_ID[t.id] = t;

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const okAcct = (id) => typeof id === 'string' && id.length > 0 && id.length <= 40 && id !== '__proto__' && id !== 'constructor' && id !== 'prototype';
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const r1 = (v) => Math.round(v * 10) / 10;

// 계정 기록 한 칸 (옛 파일에 빠진 칸이 있어도 채워 줌)
function blank() {
  return { runs: 0, clears: 0, fails: 0, deaths: 0, stars: 0, star3: 0, mined: 0, big: 0, revives: 0, falls: 0, stuns: 0, airs: 0, jars: 0,
    kings: { rescue: 0, miner: 0, faller: 0 }, best: null, fast: {}, cl: {}, feats: {}, stg: {}, mates: [], titles: {}, wear: '', first: 0, last: 0 };
}
function fix(a) {
  const b = blank();
  if (!a || typeof a !== 'object') return b;
  for (const k of Object.keys(b)) {
    if (typeof b[k] === 'number') b[k] = num(a[k]);
    else if (k === 'wear') b.wear = typeof a.wear === 'string' ? a.wear : '';
    else if (k === 'best') b.best = a.best && typeof a.best === 'object' ? a.best : null;
    else if (k === 'mates') b.mates = Array.isArray(a.mates) ? a.mates.filter(okAcct).slice(0, MATES_MAX) : [];
    else if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) {
      for (const j of Object.keys(a[k])) { // (이상한 이름 · 값은 버림)
        if (j === '__proto__' || j === 'constructor' || j === 'prototype') continue;
        const v = a[k][j];
        if (k === 'fast') { if (v && typeof v === 'object' && num(v.t) > 0) b.fast[j] = { t: num(v.t), n: num(v.n), at: num(v.at), score: num(v.score) }; }
        else if (k === 'stg') { if (v && typeof v === 'object' && /^\d+-\d+$/.test(j)) b.stg[j] = { t: num(v.t), stars: Math.max(0, Math.min(3, num(v.stars))), score: num(v.score), n: num(v.n) }; }
        else if (typeof v === 'number' && isFinite(v)) b[k][j] = v;
      }
    }
  }
  return b;
}
const cleanHall = (h) => h && typeof h === 'object' && isFinite(h.score) && Array.isArray(h.who)
  ? { score: num(h.score), stars: num(h.stars), floor: num(h.floor) || 1, n: num(h.n), bots: num(h.bots), time: num(h.time), at: num(h.at),
      ...(h.trip ? { trip: 1, floors: num(h.floors), deep: num(h.deep), end: ['clear', 'up', 'fail'].includes(h.end) ? h.end : '' } : {}),
      who: h.who.filter(Array.isArray).map((w) => [String(w[0] == null ? '' : w[0]).slice(0, 12), okAcct(w[1]) ? w[1] : null, w[2] ? 1 : 0]) }
  : null;

// 기록 장부 하나 열기. dataDir 안의 records.json을 읽고, 바뀌면 조금 모았다가(300ms) 저장, 꺼질 때 마저 저장.
function create(dataDir, opts) {
  opts = opts || {};
  const file = path.join(dataDir, 'records.json'), log = opts.log || ((s) => console.log(s));
  let data = { v: 1, acc: Object.create(null), hall: [], sh: Object.create(null) }; // sh: 스테이지별 명예의 전당 { '1-3': [판…] }
  try {
    const txt = fs.readFileSync(file, 'utf8');
    try {
      const v = JSON.parse(txt);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('모양이 이상함');
      if (v.acc && typeof v.acc === 'object') for (const k of Object.keys(v.acc)) if (okAcct(k)) data.acc[k] = fix(v.acc[k]);
      if (Array.isArray(v.hall)) data.hall = v.hall.map(cleanHall).filter(Boolean).slice(0, HALL_N);
      if (v.sh && typeof v.sh === 'object') for (const k of Object.keys(v.sh)) if (/^\d+-\d+$/.test(k) && Array.isArray(v.sh[k])) data.sh[k] = v.sh[k].map(cleanHall).filter((h) => h && h.time > 0).slice(0, STAGE_HALL_N);
    } catch (e) { // 깨진 파일: 덮어쓰지 않고 옆에 옮겨 둠
      const aside = file + '.broken-' + Date.now();
      try { fs.renameSync(file, aside); log(`  ! 기록 파일이 깨져 있어서 옮겨 두고 새로 시작해요: ${aside} (${e.message})`); } catch (e2) { log('  ! 기록 파일을 옮기지 못했어요: ' + e2.message); }
    }
  } catch { /* 처음 */ }

  let timer = null, dirty = false;
  function flush() {
    clearTimeout(timer); timer = null;
    if (!dirty) return;
    dirty = false;
    const out = { v: 1, acc: data.acc, hall: data.hall, sh: data.sh };
    try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(out, null, 1)); fs.renameSync(file + '.tmp', file); }
    catch (e) { log('  ! 기록 저장 실패: ' + e.message); }
  }
  function save() { dirty = true; clearTimeout(timer); timer = setTimeout(flush, 300); if (timer.unref) timer.unref(); }
  process.on('exit', flush); // (Ctrl+C · 허브가 끌 때는 server.js가 process.exit을 불러 여기로 옴)

  const get = (acct) => (okAcct(acct) && own(data.acc, acct) ? data.acc[acct] : null);
  function make(acct) {
    if (!okAcct(acct)) return null;
    if (own(data.acc, acct)) return data.acc[acct];
    if (Object.keys(data.acc).length >= MAX_ACC) { log(`  ! 기록 계정이 ${MAX_ACC}개라 ${acct}는 기록하지 않아요`); return null; }
    return (data.acc[acct] = blank());
  }
  const tInfo = (t) => ({ id: t.id, name: t.name, rank: t.rank });
  // 달려 있는 칭호: 직접 고른 것, 아니면 등급이 가장 높은 것 (같으면 최근에 얻은 것)
  function shownOf(a) {
    if (!a) return null;
    if (a.wear && BY_ID[a.wear] && a.titles[a.wear]) return tInfo(BY_ID[a.wear]);
    let best = null;
    for (const id of Object.keys(a.titles)) { const t = BY_ID[id]; if (!t) continue; if (!best || t.rank > best.rank || (t.rank === best.rank && a.titles[id] > a.titles[best.id])) best = t; }
    return best ? tInfo(best) : null;
  }
  // 조건을 채운 칭호를 얻음 (칭호 수집가는 다른 칭호를 다 본 뒤에). 새로 얻은 것을 돌려줌
  function unlock(a, now) {
    const got = [];
    for (const pass of [0, 1]) for (const t of TITLES) {
      if ((t.id === 'collector') !== (pass === 1) || a.titles[t.id]) continue;
      if (t.cnt(a) >= t.goal) { a.titles[t.id] = now; got.push({ id: t.id, name: t.name, rank: t.rank, desc: t.desc }); }
    }
    return got;
  }
  const hallOrder = (x, y) => y.score - x.score || y.stars - x.stars || (x.time || Infinity) - (y.time || Infinity) || x.at - y.at;

  // 한 판 기록. info = {
  //   r: 결과(sim.makeResult), time: 통과 시간(초, 실패 0), at: 시각(ms),
  //   hub: 허브로 켰는지, tuned: 조작감을 바꿨는지, moved: G로 옮겼는지,
  //   members: [{ id, name, acct, bot, moved(그 판에서 움직였는지), big, airs(산소 구역에서 산소를 채운 횟수), jars, died }] (결과가 뜰 때 동굴에 있던 모두)
  // }
  // 돌려줌: 결과 메시지의 rec ({ kept, why, time, team, p }). p는 기록에 남은 사람만 (탐험가 id → 그 사람 것)
  // 기록에 남을 사람: 로그인했고 · 봇이 아니고 · 움직였고 · 같은 계정은 한 번만. why: 안 남는 이유 ('' = 남음)
  function gate(info) {
    const ms = info.members || [], humans = ms.filter((m) => !m.bot);
    const seen = new Set(), cred = [];
    for (const m of humans) if (m.moved && okAcct(m.acct) && !seen.has(m.acct)) { seen.add(m.acct); cred.push(m); }
    const why = !info.hub ? 'nohub' : !humans.length ? 'bots' : info.tuned ? 'tuned' : info.moved ? 'moved' : !cred.length ? 'nologin' : '';
    return { ms, humans, cred, why };
  }
  // 명예의 전당에 한 판 넣기 → [순위(밖이면 0), 전 1위 점수, 전설인지]
  function toHall(entry) {
    const prev = data.hall.length ? data.hall[0].score : 0, before = data.hall.length;
    data.hall.push(entry); data.hall.sort(hallOrder);
    const i = data.hall.indexOf(entry);
    data.hall = data.hall.slice(0, HALL_N);
    const rank = i >= 0 && i < HALL_N ? i + 1 : 0;
    return [rank, prev, rank === 1 && before >= LEGEND_MIN - 1]; // (전설은 명예의 전당에 LEGEND_MIN판 넘게 쌓인 뒤의 1위만. 첫 판이 저절로 1위가 되지 않게)
  }
  const whoOf = (ms) => ms.map((m) => [String(m.name || ''), okAcct(m.acct) && !m.bot ? m.acct : null, m.bot ? 1 : 0]);
  // (스테이지) 스테이지별 명예의 전당: 가장 빠른 통과 순 (같으면 별 · 점수 · 먼저). → [순위(밖이면 0), 전 1위 시간]
  const stageOrder = (x, y) => x.time - y.time || y.stars - x.stars || y.score - x.score || x.at - y.at;
  function toStageHall(id, entry) {
    const list = data.sh[id] || (data.sh[id] = []), prev = list.length ? list[0].time : 0;
    list.push(entry); list.sort(stageOrder);
    const i = list.indexOf(entry);
    data.sh[id] = list.slice(0, STAGE_HALL_N);
    return [i >= 0 && i < STAGE_HALL_N ? i + 1 : 0, prev];
  }
  function recordRun(info) {
    const r = info.r, at = info.at || Date.now(), floor = String(r.floor || 1), time = r.ok && info.time > 0 ? r1(info.time) : 0;
    const stg = info.stage && typeof info.stage.id === 'string' && /^\d+-\d+$/.test(info.stage.id) ? info.stage : null; // (스테이지 판)
    const out = { kept: 0, why: '', time, team: null, p: {} };
    const { ms, humans, cred, why } = gate(info);
    out.why = why;
    if (out.why) return out;
    // 명예의 전당 (점수가 있는 판만). 원정의 한 층이면 여기서 안 넣음 (원정이 끝날 때 recordTrip)
    let teamRank = 0, legend = false;
    if (stg) { // 스테이지: 그 스테이지의 명예의 전당 (통과한 판만, 가장 빠른 순)
      if (r.ok && time > 0) { const [rank, prev] = toStageHall(stg.id, { score: r.score, stars: r.starN || 0, floor: Number(floor), n: ms.length, bots: ms.length - humans.length, time, at, who: whoOf(ms) }); if (rank) out.team = { rank, of: data.sh[stg.id].length, prev, stage: stg.id }; }
    } else if (r.score > 0 && !info.trip) {
      const [rank, prev, leg] = toHall({ score: r.score, stars: r.starN || 0, floor: Number(floor), n: ms.length, bots: ms.length - humans.length, time, at, who: whoOf(ms) });
      teamRank = rank; legend = leg; if (rank) out.team = { rank, of: data.hall.length, prev };
    }
    const perP = new Map(); for (const pp of r.players || []) perP.set(pp.id, pp);
    const kingOf = {}; for (const t of r.titles || []) for (const id of t.ids) (kingOf[id] = kingOf[id] || []).push(t.k);
    const accts = cred.map((m) => m.acct);
    for (const m of cred) {
      const a = make(m.acct); if (!a) continue;
      const pp = perP.get(m.id) || { mined: 0, revives: 0, falls: 0, stuns: 0, dead: 0 };
      const dead = !!(pp.dead || m.died);
      a.runs++; if (r.ok) { a.clears++; a.cl[floor] = (a.cl[floor] || 0) + 1; } else a.fails++;
      if (dead) a.deaths++;
      a.stars += r.ok ? (r.starN || 0) : 0; if (r.ok && r.starN === 3) a.star3++;
      a.mined = r1(a.mined + num(pp.mined)); a.big += num(m.big); a.revives += num(pp.revives); a.falls += num(pp.falls); a.stuns += num(pp.stuns);
      a.airs += num(m.airs); a.jars += num(m.jars);
      for (const k of kingOf[m.id] || []) if (own(a.kings, k)) a.kings[k]++;
      const feat = (k) => { a.feats[k] = (a.feats[k] || 0) + 1; };
      const allGems = r.ok && r.gems >= r.total && r.total > 0;
      if (allGems) feat('cartfull');
      if (allGems && r.starN === 3 && r.stuns === 0) feat('perfect');
      if (r.ok && !r.deaths) feat('safe');
      if (r.ok && !dead && !pp.stuns) feat('clean');
      if (r.ok && r.oil >= FRUGAL_S && (!stg || stg.zone > 1 || stg.n >= FRUGAL_STAGE)) feat('frugal'); // (1구역 앞 스테이지는 작아서 기름이 저절로 남음)
      if (r.ok && floor === '1' && !stg && time > 0 && time <= LIGHTNING_S) feat('lightning');
      if (r.ok && !dead && pp.stuns > 3) feat('tumbler');
      if (r.ok && humans.length === 4) feat('full');
      if (r.ok && ms.length === 1) feat('solo');
      if (legend) feat('legend');
      for (const o of accts) if (o !== m.acct && !a.mates.includes(o) && a.mates.length < MATES_MAX) a.mates.push(o);
      // 개인 최고
      const pr = { acct: m.acct, got: [], best: 0, prevBest: a.best ? a.best.score : null, fast: 0, prevFast: a.fast[floor] ? a.fast[floor].t : null, shown: null };
      if (stg) { // 스테이지: 그 스테이지의 내 기록 (가장 빠른 시간 · 별 · 점수)
        const g = a.stg[stg.id];
        pr.prevFast = g && g.t ? g.t : null; pr.stage = stg.id;
        if (r.ok) {
          const q = a.stg[stg.id] || (a.stg[stg.id] = { t: 0, stars: 0, score: 0, n: 0 });
          q.n++; q.stars = Math.max(q.stars, r.starN || 0); q.score = Math.max(q.score, r.score);
          if (time > 0 && (!q.t || time < q.t)) { q.t = time; pr.fast = 1; }
        }
      } else {
        if (r.score > 0 && !info.trip && (!a.best || r.score > a.best.score)) { a.best = { score: r.score, stars: r.starN || 0, n: ms.length, at }; pr.best = 1; }
        if (time > 0 && (!a.fast[floor] || time < a.fast[floor].t)) { a.fast[floor] = { t: time, n: ms.length, at, score: r.score }; pr.fast = 1; }
      }
      if (!a.first) a.first = at; a.last = at;
      pr.got = unlock(a, at);
      pr.shown = shownOf(a);
      out.p[m.id] = pr;
    }
    out.kept = 1;
    save();
    return out;
  }

  // 원정이 끝남 (8단계). info = {
  //   trip: 원정 요약 (trip.js summary: total 원정 점수 · stars 별 합 · floors [{ floor, ok, ... }] · end 'clear' 완주 · 'up' 올라감 · 'fail' 실패 · time 통과 시간 합),
  //   at, hub, tuned, moved (원정 가운데 한 번이라도), members (끝날 때 있던 모두, recordRun과 같은 모양)
  // }
  // 명예의 전당(원정 점수) · 개인 최고 점수 · 완주 횟수. 돌려줌: { kept, why, team, p: { id → { got, best, prevBest, shown } } }
  function recordTrip(info) {
    const t = info.trip || {}, at = info.at || Date.now(), out = { kept: 0, why: '', team: null, p: {} };
    const { ms, humans, cred, why } = gate(info);
    out.why = why;
    if (why) return out;
    const fl = Array.isArray(t.floors) ? t.floors : [], done = fl.filter((f) => f.ok), score = num(t.total);
    let legend = false;
    if (score > 0) {
      const [rank, prev, leg] = toHall({ score, stars: num(t.stars), floor: done.length ? Math.max(...done.map((f) => num(f.floor))) : 0, n: ms.length, bots: ms.length - humans.length, time: r1(num(t.time)), at,
        who: whoOf(ms), trip: 1, floors: done.length, deep: fl.length ? Math.max(...fl.map((f) => num(f.floor))) : 0, end: t.end || '' });
      legend = leg; if (rank) out.team = { rank, of: data.hall.length, prev };
    }
    for (const m of cred) {
      const a = make(m.acct); if (!a) continue;
      if (t.end === 'clear') a.feats.trip = (a.feats.trip || 0) + 1;
      if (legend) a.feats.legend = (a.feats.legend || 0) + 1;
      const pr = { acct: m.acct, got: [], best: 0, prevBest: a.best ? a.best.score : null, shown: null };
      if (score > 0 && (!a.best || score > a.best.score)) { a.best = { score, stars: num(t.stars), n: ms.length, at, floors: done.length }; pr.best = 1; }
      if (!a.first) a.first = at; a.last = at;
      pr.got = unlock(a, at);
      pr.shown = shownOf(a);
      out.p[m.id] = pr;
    }
    out.kept = 1;
    save();
    return out;
  }

  // 폰에 보낼 내 기록
  function view(acct) {
    const a = get(acct); if (!a) return okAcct(acct) ? viewOf(acct, blank()) : null;
    return viewOf(acct, a);
  }
  function viewOf(acct, a) {
    return {
      id: acct,
      sum: { runs: a.runs, clears: a.clears, fails: a.fails, deaths: a.deaths, stars: a.stars, star3: a.star3, mined: r1(a.mined), big: a.big,
        revives: a.revives, falls: a.falls, stuns: a.stuns, airs: a.airs, jars: a.jars, kings: Object.assign({}, a.kings),
        best: a.best ? Object.assign({}, a.best) : null, fast: a.fast['1'] ? Object.assign({ score: 0 }, a.fast['1']) : null,
        mates: a.mates.length, first: a.first, last: a.last,
        zones: ZONE_IDS.map((z) => ({ n: z.n, name: z.name, of: z.ids.length, cleared: zoneClears(a, z.n), stars: zoneStars(a, z.n) })) },
      stg: Object.fromEntries(Object.entries(a.stg).map(([k, v]) => [k, Object.assign({}, v)])),
      titles: TITLES.map((t) => ({ id: t.id, name: t.name, desc: t.desc, rank: t.rank, group: t.group, got: a.titles[t.id] || 0, cur: Math.min(t.goal, Math.floor(t.cnt(a))), goal: t.goal })),
      groups: GROUPS.map((g) => g.slice()),
      wear: a.wear && a.titles[a.wear] ? a.wear : '',
      shown: shownOf(a),
    };
  }
  // 대표 칭호 고르기 ('' = 자동). 얻지 않은 칭호면 false
  function wear(acct, id) {
    const a = get(acct); if (!a || typeof id !== 'string') return false;
    if (id && !(BY_ID[id] && a.titles[id])) return false;
    if (a.wear === id) return true;
    a.wear = id; save(); return true;
  }
  const hall = (n) => data.hall.slice(0, n || HALL_N).map((h) => Object.assign({}, h, { who: h.who.map((w) => w.slice()) }));
  // 명예의 전당 판: 상위 판 + 계정 순위 (통과 · 일으킴 · 캔 보석 · 얻은 칭호 수, 0은 빼고 5명까지)
  function hallFull() {
    const ks = Object.keys(data.acc), top = (f) => ks.map((k) => [k, f(data.acc[k])]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, TOP_N);
    return { runs: hall(HALL_N), stages: stageHalls(), top: { clears: top((a) => a.clears), revives: top((a) => a.revives), mined: top((a) => r1(a.mined)), titles: top((a) => Object.keys(a.titles).filter((k) => BY_ID[k]).length) } };
  }
  // (스테이지) 스테이지별 명예의 전당: { '1-3': [판…] } (n판까지)
  const stageHall = (id, n) => (data.sh[id] || []).slice(0, n || STAGE_HALL_N).map((h) => Object.assign({}, h, { who: h.who.map((w) => w.slice()) }));
  function stageHalls(n) { const o = {}; for (const k of Object.keys(data.sh)) if (data.sh[k].length) o[k] = stageHall(k, n); return o; }
  return { recordRun, recordTrip, view, wear, shown: (acct) => shownOf(get(acct)), hall, hallFull, stageHall, stageHalls, flush, file, _data: () => data };
}

module.exports = { create, TITLES, GROUPS, LIGHTNING_S, FRUGAL_S, FRUGAL_STAGE, HALL_N, STAGE_HALL_N, MAX_ACC, okAcct };
