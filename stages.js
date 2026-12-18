// 스테이지 (2026-12-19 정우: "맵이 할때마다 생성되는게 아니라 스테이지를 깨는 방식이고 점점 어려워지게"). 서버(server.js) · 시험 도구가 씀.
// - 스테이지 정의(난이도)는 stages/defs.js, 굳힌 지도는 stages/zone1.json (tools/stagegen.js가 만들고, 편집 화면에서 손으로 고칠 수 있음).
// - 깬 스테이지 · 별 · 가장 빠른 시간은 이 컴퓨터(큰 화면)의 DATA_DIR/stages.json에 남아요 (누가 깼든 같이 씀). 깨면 다음 스테이지가 열려요.
//   봇만 한 판 · G로 옮긴 판은 안 셈 (봇을 켜 두기만 해서 다 열리지 않게).
// - 스테이지를 마치면 15초 동안 폰으로 "▶ 다음 스테이지" · "↺ 한 번 더" 투표. "한 번 더"가 더 많아야 다시 하고, 아니면(동률 · 아무도 안 누름) 다음 스테이지.
'use strict';
const fs = require('fs');
const path = require('path');
const Gen = require('./cavegen.js');
const { ZONES } = require('./stages/defs.js');

const DIR = process.env.STAGES_DIR || path.join(__dirname, 'stages'); // (시험: STAGES_DIR로 다른 곳의 지도 파일을 씀)
const P = {
  VOTE_T: 15,      // 투표 시간 (초)
  VOTE_QUICK: 2,   // 모두 누르면 이만큼 뒤 바로 정함
  BOT_VOTE: 3,     // 봇만 있으면 이만큼 뒤 "다음 스테이지"
};
const zoneFile = (n) => path.join(DIR, `zone${n}.json`);

// 출발 조각의 안내판 글자 ("동굴은 번호마다 달라요…"). 스테이지에서는 스테이지 이름으로 바꿔 보여 줌
const START_SIGNS = new Set();
for (const f of ['floor1', 'floor2', 'floor3']) {
  try { for (const pc of require(`./pieces/${f}.js`).pieces) if ((pc.tags || []).includes('start')) for (const v of Object.values(pc.signs || {})) START_SIGNS.add(v); } catch (e) { /* 조각 파일이 없으면 그대로 */ }
}

// 굳힌 지도 하나를 동굴 지도(sim.js가 읽는 모양)로 + 봇 길. 반환 { src, why }
function caveOf(st, z, cave) {
  if (!cave || !Array.isArray(cave.rows) || !cave.rows.length) return { src: null, why: '지도가 없어요' };
  const signs = Object.assign({}, cave.signs || {});
  for (const k of Object.keys(signs)) if (START_SIGNS.has(signs[k])) signs[k] = `스테이지 ${st.id} ${st.name}. 모두 승강기까지 가면 성공!`;
  const src = { name: `${st.id} ${st.name}`, floor: z.floor || 1, stage: st.id, rows: cave.rows.slice(), rooms: cave.rooms || [], zones: cave.zones || [], signs, links: cave.links || [] };
  let br; try { br = Gen.botRoutes(src); } catch (e) { return { src: null, why: '지도를 못 읽어요: ' + e.message }; }
  if (!br.ok) return { src: null, why: '승강기까지 가는 길이 없어요: ' + br.why };
  src.route = br.route;
  if (Object.keys(br.routes).length) src.routes = br.routes;
  return { src, why: '' };
}

// 스테이지 모두 읽기. 반환 { zones: [{ n, name, floor, stages: [...] }], all: [...], byId: Map }
//   스테이지 하나: { id, n, zone, name, learn, oil, seed, made, cave (동굴 지도 · 봇 길, 없으면 null: 준비 중), why (못 쓰는 이유) }
function load(opts) {
  opts = opts || {};
  const zones = [], all = [], byId = new Map();
  for (const z of ZONES) {
    let file = null;
    const fn = opts.file ? opts.file(z.n) : zoneFile(z.n);
    try { file = JSON.parse(fs.readFileSync(fn, 'utf8')); } catch (e) { if (e.code !== 'ENOENT' && opts.log) opts.log(`  ! 스테이지 파일을 못 읽어요: ${fn} (${e.message})`); }
    const saved = new Map(); for (const s of (file && Array.isArray(file.stages) ? file.stages : [])) if (s && typeof s.id === 'string') saved.set(s.id, s);
    const zz = { n: z.n, name: z.name, floor: z.floor, stages: [] };
    for (const d of z.stages) {
      const f = saved.get(d.id) || null;
      const st = { id: d.id, n: d.n, zone: z.n, name: d.name, learn: d.learn, oil: d.oil || 1, seed: f ? f.seed || 0 : 0, made: f ? f.made || null : null, edited: f ? f.edited || 0 : 0, cave: null, why: '' };
      if (f) { const c = caveOf(st, z, f.cave); st.cave = c.src; st.why = c.why; } else st.why = '아직 안 만들었어요';
      zz.stages.push(st); all.push(st); byId.set(st.id, st);
    }
    zones.push(zz);
  }
  return { zones, all, byId };
}

// 다음 스테이지 (같은 구역 다음 것, 구역 끝이면 다음 구역 첫 것). 없으면 null
function nextOf(S, id) { const i = S.all.findIndex((s) => s.id === id); return i >= 0 && i + 1 < S.all.length ? S.all[i + 1] : null; }
function prevOf(S, id) { const i = S.all.findIndex((s) => s.id === id); return i > 0 ? S.all[i - 1] : null; }

// ---------- 진행 (깬 스테이지 · 별) ----------
// DATA_DIR/stages.json: { v: 1, done: { '1-3': { stars 가장 많이 받은 별, t 가장 빠른 시간(초), score 가장 높은 점수, n 깬 횟수, at 처음 깬 시각, last } } }
function progress(dataDir, opts) {
  opts = opts || {};
  const file = path.join(dataDir, 'stages.json'), log = opts.log || ((s) => console.log(s));
  let data = { v: 1, done: Object.create(null) };
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (j && j.done && typeof j.done === 'object') for (const k of Object.keys(j.done)) {
      if (!/^\d+-\d+$/.test(k)) continue; const v = j.done[k]; if (!v || typeof v !== 'object') continue;
      data.done[k] = { stars: Math.max(0, Math.min(3, num(v.stars))), t: num(v.t), score: num(v.score), n: num(v.n), at: num(v.at), last: num(v.last) };
    }
  } catch (e) { if (e.code !== 'ENOENT') log(`  ! 스테이지 진행 파일을 못 읽어서 새로 시작해요: ${e.message}`); }
  let timer = null;
  function flush() {
    clearTimeout(timer); timer = null;
    try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 1)); fs.renameSync(file + '.tmp', file); }
    catch (e) { log('  ! 스테이지 진행 저장 실패: ' + e.message); }
  }
  function save() { clearTimeout(timer); timer = setTimeout(flush, 300); if (timer.unref) timer.unref(); }
  process.on('exit', () => { if (timer) flush(); });
  const done = (id) => data.done[id] || null;
  // 깬 스테이지 하나 (r: sim.js makeResult, time: 통과 시간). 반환 { first 처음 깸, stars 별 기록이 늘었으면 전 기록(없으면 0), fast 시간 기록을 깼으면 전 기록, prev 전 기록 }
  function clear(id, r, time, at) {
    at = at || Date.now();
    const prev = data.done[id] ? Object.assign({}, data.done[id]) : null, d = data.done[id] || (data.done[id] = { stars: 0, t: 0, score: 0, n: 0, at, last: at });
    const out = { first: !prev, star: 0, fast: 0, best: 0, prev };
    const stars = r.starN || 0, t = Math.round(time * 10) / 10;
    if (stars > d.stars || !prev) { out.star = prev ? prev.stars + 1 : 1; d.stars = Math.max(d.stars, stars); } // (star: 0이 아니면 별 기록이 늘었음)
    if (t > 0 && (!d.t || t < d.t)) { out.fast = prev && prev.t ? prev.t : -1; d.t = t; }
    if (r.score > d.score) { out.best = prev ? prev.score || -1 : -1; d.score = r.score; }
    d.n++; d.last = at;
    save();
    return out;
  }
  function view() { const o = {}; for (const k of Object.keys(data.done)) o[k] = Object.assign({}, data.done[k]); return o; }
  function reset() { data = { v: 1, done: Object.create(null) }; save(); }
  return { done, clear, view, reset, flush, file };
}
// 열렸는지: 맨 첫 스테이지, 또는 바로 앞 스테이지를 깼으면. open이 참이면 모두 열림 (시험용)
function unlocked(S, prog, id, open) {
  if (open) return true;
  const i = S.all.findIndex((s) => s.id === id);
  if (i < 0) return false;
  return i === 0 || !!prog.done(S.all[i - 1].id);
}
// 처음 켤 때 할 스테이지: 열려 있고 아직 안 깬 첫 스테이지 (다 깼으면 마지막)
function firstToPlay(S, prog) {
  const ready = S.all.filter((s) => s.cave);
  for (const s of ready) if (unlocked(S, prog, s.id) && !prog.done(s.id)) return s;
  return ready[ready.length - 1] || null;
}
// 고르기 화면에 보낼 목록
function listOf(S, prog, open) {
  return S.zones.map((z) => ({ n: z.n, name: z.name, stages: z.stages.map((s) => {
    const d = prog.done(s.id);
    return { id: s.id, n: s.n, name: s.name, learn: s.learn, ready: s.cave ? 1 : 0, open: s.cave && unlocked(S, prog, s.id, open) ? 1 : 0, stars: d ? d.stars : 0, t: d ? d.t : 0, score: d ? d.score : 0, cleared: d ? d.n : 0 };
  }) }));
}

// ---------- 다음 / 한 번 더 투표 ----------
// v = { at, until, votes: Map(id → 1 다음 · 0 한 번 더), quick }
function openVote(now) { return { at: now, until: now + P.VOTE_T * 1000, votes: new Map(), quick: false, forced: null }; }
function cast(v, id, next) { if (!v) return false; const was = v.votes.get(id), now = next ? 1 : 0; v.votes.set(id, now); return was !== now; }
function count(v) { let next = 0, again = 0; if (v) for (const d of v.votes.values()) { if (d) next++; else again++; } return { next, again }; }
// 정함: '' 아직 · 'next' · 'again'. "한 번 더"가 과반일 때만 다시
function step(v, now, voters) {
  if (!v) return '';
  if (!v.quick && voters.length && voters.every((id) => v.votes.has(id))) { v.quick = true; v.until = Math.min(v.until, now + P.VOTE_QUICK * 1000); }
  if (now < v.until) return '';
  if (v.forced != null) return v.forced ? 'next' : 'again';
  const c = count(v);
  return c.again > c.next ? 'again' : 'next';
}
function voteView(v, now, next) {
  const c = count(v), votes = {}; for (const [id, d] of v.votes) votes[id] = d;
  return { left: Math.max(0, Math.ceil((v.until - now) / 1000)), ms: Math.max(0, Math.round(v.until - now)), all: P.VOTE_T, next: c.next, again: c.again, votes, to: next ? { id: next.id, name: next.name } : null };
}

// ---------- 굳힌 지도 파일 쓰기 (tools/stagegen.js · 편집 화면) ----------
// list: [{ id, seed, made, edited, cave: { rows, rooms, zones, signs, links } }]. 지도 줄은 한 줄씩 (파일로 봐도 동굴 모양이 보이게)
function fmtZone(z, list) {
  const J = JSON.stringify, L = ['{', ` "zone": ${z.n}, "name": ${J(z.name)},`, ' "stages": ['];
  list.forEach((s, i) => {
    const c = s.cave;
    L.push('  {', `   "id": ${J(s.id)}, "seed": ${s.seed | 0}, "edited": ${s.edited || 0},`, `   "made": ${J(s.made || null)},`, '   "cave": {', '    "rows": [');
    c.rows.forEach((r, k) => L.push(`     ${J(r)}${k < c.rows.length - 1 ? ',' : ''}`));
    L.push('    ],', `    "rooms": ${J(c.rooms || [])},`, `    "zones": ${J(c.zones || [])},`, `    "signs": ${J(c.signs || {})},`, `    "links": ${J(c.links || [])}`, '   }', '  }' + (i < list.length - 1 ? ',' : ''));
  });
  L.push(' ]', '}');
  return L.join('\n') + '\n';
}
// 구역 파일의 스테이지를 바꿔 씀 (list에 없는 스테이지는 파일에 있던 그대로). 정의 차례대로
function saveZone(zn, list, file) {
  const z = ZONES.find((q) => q.n === zn); if (!z) throw new Error('없는 구역 ' + zn);
  file = file || zoneFile(zn);
  let old = []; try { old = JSON.parse(fs.readFileSync(file, 'utf8')).stages || []; } catch { /* 처음 */ }
  const by = new Map(old.map((s) => [s.id, s])); for (const s of list) by.set(s.id, s);
  const out = z.stages.map((d) => by.get(d.id)).filter((s) => s && s.cave && Array.isArray(s.cave.rows));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', fmtZone(z, out)); fs.renameSync(file + '.tmp', file);
  return out.length;
}

// ---------- 편집 화면 (/edit의 스테이지 지도 통째로 고치기) ----------
// 구역 파일 그대로 (스테이지 정의와 함께). 지도는 고치기 전 모양 (출발 안내판도 파일 글 그대로)
function rawZones() {
  return ZONES.map((z) => {
    let file = null; try { file = JSON.parse(fs.readFileSync(zoneFile(z.n), 'utf8')); } catch { /* 아직 없음 */ }
    const saved = new Map(((file && file.stages) || []).map((s) => [s.id, s]));
    return { n: z.n, name: z.name, floor: z.floor, stages: z.stages.map((d) => { const f = saved.get(d.id); return { id: d.id, n: d.n, name: d.name, learn: d.learn, oil: d.oil || 1, target: d.target || 0, seed: f ? f.seed || 0 : 0, edited: f ? f.edited || 0 : 0, made: f ? f.made || null : null, cave: f ? f.cave : null }; }) };
  });
}
const EDIT_MAX = 120; // 지도 가로 · 세로 최대 칸
// 고친 지도 저장: 모양 · 글자를 보고, 길 찾기로 승강기까지 가는 길이 있어야 저장. 반환 { ok, why }
function saveEdit(id, cave, file) {
  const z = ZONES.find((q) => q.stages.some((d) => d.id === id)); if (!z) return { ok: false, why: '없는 스테이지예요' };
  const d = z.stages.find((q) => q.id === id);
  const rows = cave && Array.isArray(cave.rows) ? cave.rows : null;
  if (!rows || rows.length < 5 || rows.length > EDIT_MAX || rows.some((r) => typeof r !== 'string')) return { ok: false, why: '지도 형식이 틀렸어요' };
  const W = rows[0].length;
  if (W < 5 || W > EDIT_MAX || rows.some((r) => r.length !== W)) return { ok: false, why: '줄마다 길이가 같아야 해요' };
  if (rows.some((r) => !/^[\x20-\x7e]*$/.test(r))) return { ok: false, why: '지도에 못 쓰는 글자가 있어요' };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const signs = {}; for (const [k, v] of Object.entries(cave.signs && typeof cave.signs === 'object' ? cave.signs : {})) if (/^[a-z]$/.test(k) && typeof v === 'string') signs[k] = v.slice(0, 120);
  const c = { rows: rows.slice(), rooms: arr(cave.rooms), zones: arr(cave.zones), signs, links: arr(cave.links) };
  const chk = caveOf({ id, name: d.name }, z, c);
  if (!chk.src) return { ok: false, why: chk.why };
  try { Gen.botRoutes(chk.src); require('./sim.js').createWorld(chk.src, { seed: 1 }); } catch (e) { return { ok: false, why: '지도를 못 읽어요: ' + e.message }; }
  let old = null; try { old = (JSON.parse(fs.readFileSync(file || zoneFile(z.n), 'utf8')).stages || []).find((s) => s.id === id) || null; } catch { /* 처음 */ }
  saveZone(z.n, [{ id, seed: old ? old.seed || 0 : 0, edited: (old ? old.edited || 0 : 0) + 1, made: old ? old.made || null : null, cave: c }], file);
  return { ok: true, why: '' };
}

module.exports = { P, DIR, ZONES, zoneFile, fmtZone, saveZone, rawZones, saveEdit, EDIT_MAX, load, caveOf, nextOf, prevOf, progress, unlocked, firstToPlay, listOf, openVote, cast, count, step, voteView };
