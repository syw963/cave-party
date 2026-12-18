// 소리 (8단계): 큰 화면(host.html)이 부르는 단 하나의 창구.
// 소리를 만드는 곳은 sound/ 폴더예요:
//   sound/core.js      바탕 (버스 · 층별 동굴 울림 · 나눠 보기 칸별 좌우 · 거리감 · 압축 · 기본 악기)
//   sound/effects.js   효과음 fx   (지금 있는 동작 · 일)
//   sound/effects2.js  효과음 fx2  (나중 단계: 도구 · 2·3층 위험 · 붕괴 · 투표)
//   sound/music.js     음악 music  (층마다, 기름이 줄수록 긴박하게)
//   sound/ambience.js  분위기음 amb (층마다: 물방울 · 호수 · 용암)
// 소리 모듈 하나가 고장 나도 게임 화면은 멈추지 않게, 넷은 따로 불러오고 부를 때마다 있는지 확인해요.
//
// 큰 화면이 하는 일은 셋뿐:
//   sfx.ev(e, a, cave)   일어난 일을 하나 처리하기 전에 (그 일이 어디서 났는지 기억 → 바로 뒤의 sfx.jump() 같은 소리가 그 자리에서 남)
//   sfx.frame({...})     그릴 때마다 한 번 (칸 · 기름 · 층 · 쓰러진 사람 · 밧줄 · 캐는 중인 보석 → 음악 · 분위기음 · 이어지는 소리)
//   sfx.mountSettings(el) 안내판에 소리 크기 막대를 붙임
//
// 나중 단계에서 새 일(이벤트)을 만들면 아래 EV 표에 한 줄을 더하면 소리가 나요. host.html은 고칠 필요 없어요.
// 이미 이름을 정해 둔 것 (sim.js가 이 이름으로 w.ev.push 하면 됨, 자리는 e.x · e.y 또는 e.id의 탐험가):
//   도구      mineRock(곡괭이로 금 간 바위를 칠 때마다) · rockBreak(바위가 부서짐) · flash(큰 등불 섬광) · flashReady(섬광 다시 쓸 수 있음)
//             (7단계에서 더함) reveal(섬광으로 드러남, e.what 'gem'|'crack') · bag(산소 주머니) · bagFill(주머니가 가득 참) · deep(짙은 독가스) · tool(도구 고름, e.tool에 'bag'도)
//             hook(갈고리 던짐) · hookCatch(고리에 걸림) · hookMiss(빗나감) · shield(방패 듦, e.on 0이면 내림) · shieldBlock(방패에 막힘)
//   2층       crumbleWarn(바닥에 금이 감) · crumble(바닥이 꺼짐) · crumbleBack(다시 생김) · batBack(박쥐가 돌아옴) · bats(박쥐 떼 날갯짓, e.k2 세기 0~1) · batSteal(보석을 채 감) · batScatter(빛에 흩어짐) · bubble · splash(e.v)
//   3층       lavaWarn(틈이 붉어짐) · lava(불기둥) · lavaHit(용암에 닿음) · lavaBubble
//   5단계     coil · tie · untie(e.why) · ropeWarn · plate(e.n · e.need) · door(e.lock) · key · gas · thin (아래 EV 표에 이미 있음)
//   봇 구하기 saveJump(봇이 쓰러진 동료 곁으로 달려감, e.id 봇 · e.near 쓰러진 사람. 아래 EV 표에 있음)
//   붕괴      collapse(붕괴 시작, 자리 없음) · debris(붕괴 구역 끝에서 돌무더기, 0.3초쯤마다)
//   층 · 투표 voteOpen · voteTick(e.left 남은 초) · vote(누가 누름, e.down 1/0) · voteEnd(e.down 1/0) · floor(새 층 도착, e.n) · tool(대기실에서 도구 고름, e.tool 'pick'|'lamp'|'hook'|'shield') · count(e.n 3·2·1·0)
// 붕괴 음악은 frame({ collapse: true })로 켜요.
import * as C from './sound/core.js';

let fx = {}, fx2 = {}, music = {}, amb = {};
const broken = new Set();
function load(path, key, put) {
  return import(path).then((m) => put(m[key] || {})).catch((err) => console.warn(`[소리] ${path}를 못 불러옴: ${err && err.message}`));
}
const loaded = Promise.all([
  load('./sound/effects.js', 'fx', (v) => { fx = v; }),
  load('./sound/effects2.js', 'fx2', (v) => { fx2 = v; }),
  load('./sound/music.js', 'music', (v) => { music = v; }),
  load('./sound/ambience.js', 'amb', (v) => { amb = v; }),
]);
// 모듈의 함수를 안전하게 부름 (없으면 넘어감, 처음 고장 난 것만 한 번 알림)
function call(o, name, ...args) {
  if (!C.audio()) return;
  const f = o && o[name]; if (typeof f !== 'function') return;
  try { return f.apply(o, args); } catch (err) { const k = name; if (!broken.has(k)) { broken.add(k); console.warn(`[소리] ${name} 고장: ${err && err.message}`); } }
}

// ---------- 일어난 일의 자리 ----------
// ev()가 정한 자리는 지금 처리 중인 일에만 쓰이고, 그 처리가 끝나면(마이크로태스크) 저절로 지워져요.
// 그래서 결과 화면처럼 나중에 타이머로 나는 소리는 가운데에서 나요.
let here = null, cur = null, clearing = false;
function setHere(p, e) {
  here = p; cur = e;
  if (!clearing) { clearing = true; queueMicrotask(() => { here = null; cur = null; clearing = false; }); }
}
const rockAt = new Map(); // 낙석 번호 → 자리 (rockFall에는 자리가 없어서 예고 때 기억)
const itemAt = (cave, e) => {
  if (!cave || e.i == null) return null;
  const list = e.k === 'gem' ? cave.gems : e.k === 'jar' || e.k === 'jarBack' ? cave.jars : null;
  const it = list && list[e.i]; return it ? { x: it.x, y: it.y - 0.3 } : null;
};
const posOf = (a) => (a && a.x != null ? { x: a.x, y: a.y - 0.5 } : null);

// host.html이 따로 소리를 내지 않는 일들. 한 줄 = 일 이름: (자리, 일) => 소리
const EV = {
  rockFall: (p, e) => call(fx, 'rockFall', rockAt.get(e.rid) || p),
  drop: (p) => call(fx, 'drop', p),
  spawn: (p) => call(fx, 'spawn', p),
  saveJump: (p) => call(fx, 'spawn', p),                                           // 봇이 쓰러진 동료 곁으로 달려감 ('동료 곁으로'와 같음)
  jarBack: (p) => call(fx, 'jarBack', p),
  floorDone: () => call(fx, 'liftArrive', null),
  // 5단계 밧줄 아이템 · 둘이 누르는 문 (갈고리 도구가 밧줄로 합쳐져서 갈고리 소리를 씀)
  coil: (p) => call(fx2, 'toolPick', p, 'hook'),                                  // 상자에서 밧줄을 집음
  tie: (p) => call(fx2, 'hookCatch', p),                                          // 동료와 묶임
  untie: (p, e) => (e.why === 'time' ? call(fx2, 'hookMiss', p) : e.why === 'exit' || e.why === 'self' ? call(fx, 'drop', p) : null), // 시간이 끝나 풀림 · 방을 나와 풀림
  ropeWarn: (p) => call(fx2, 'voteTick', p, 0.85),                                // 밧줄 10초 남음
  plate: (p, e) => (e.n > 0 ? call(fx, 'liftIn', p, e.n, e.need) : null),          // 발판을 밟음 (e.n / e.need)
  door: (p) => call(fx2, 'rockBreak', p),                                          // 문이 열림
  // 5단계 목표 바꾸기: 열쇠 수정 · 잠긴 쇠창살 · 독가스 · 숨 가쁜 구역 (잠긴 쇠창살이 열릴 때는 위 door, e.lock 1)
  key: (p) => call(fx, 'gemBig', p),                                              // 열쇠 수정을 주움
  gas: (p) => { call(fx2, 'bubble', p); call(fx2, 'bubble', p); },                // 독가스 굴에 들어섬 (보글보글)
  thin: (p) => call(fx, 'heartbeat', p, 0.35),                                    // 숨 가쁜 구역에 들어섬 (두근)
  // 7단계 도구 (곡괭이 · 큰 등불 · 방패는 아래 '나중 단계' 줄. 여기는 새로 생긴 일을 있는 소리로)
  deep: (p) => { call(fx2, 'bubble', p); call(fx2, 'bubble', p); call(fx, 'heartbeat', p, 0.6); }, // 짙은 독가스에 들어섬
  reveal: (p, e) => call(fx, e.what === 'gem' ? 'gem' : 'pick', p),                // 섬광으로 숨은 보석 · 금 간 바위가 드러남
  bag: (p) => call(fx, 'tank', p),                                                // 산소 주머니로 산소를 나눠 줌
  bagFill: (p) => call(fx2, 'bubble', p),                                         // 산소 구역에서 주머니가 가득 참
  // 나중 단계 (위 머리 주석의 이름)
  mineRock: (p) => call(fx2, 'pickSwing', p),
  rockBreak: (p) => call(fx2, 'rockBreak', p),
  flash: (p) => call(fx2, 'flash', p),
  flashReady: (p) => call(fx2, 'flashReady', p),
  hook: (p) => call(fx2, 'hookThrow', p),
  hookCatch: (p) => call(fx2, 'hookCatch', p),
  hookMiss: (p) => call(fx2, 'hookMiss', p),
  shield: (p, e) => call(fx2, e.on === 0 ? 'shieldDown' : 'shieldUp', p),
  shieldBlock: (p) => call(fx2, 'shieldBlock', p),
  crumbleWarn: (p) => call(fx2, 'crumbleWarn', p),
  crumble: (p) => call(fx2, 'crumble', p),
  crumbleBack: (p) => call(fx2, 'crumbleBack', p),                                // (8단계) 꺼졌던 바닥이 다시 생김
  bats: (p, e) => call(fx2, 'bats', p, e.k2 == null ? 0.7 : e.k2),
  batSteal: (p) => call(fx2, 'batSteal', p),
  batScatter: (p) => call(fx2, 'batScatter', p),
  batBack: (p) => call(fx2, 'bats', p, 0.2),                                      // (8단계) 흩어진 박쥐 떼가 둥지로 돌아옴 (작은 날갯짓)
  bubble: (p) => call(fx2, 'bubble', p),
  splash: (p, e) => call(fx2, 'splash', p, e.v || 5),
  lavaWarn: (p) => call(fx2, 'lavaWarn', p),
  lava: (p) => call(fx2, 'lavaBurst', p),
  lavaHit: (p) => call(fx2, 'lavaHit', p),
  lavaBubble: (p) => call(fx2, 'lavaBubble', p),
  collapse: () => call(fx2, 'collapseStart', null),
  debris: (p) => call(fx2, 'collapseDebris', p),
  voteOpen: () => call(fx2, 'voteOpen', null),
  voteTick: (p, e) => call(fx2, 'voteTick', null, e.left == null ? 0.5 : Math.max(0, Math.min(1, 1 - e.left / 5))),
  vote: (p, e) => call(fx2, 'voteCast', null, !!e.down),
  voteEnd: (p, e) => call(fx2, 'voteResult', null, !!e.down),
  floor: (p, e) => call(fx2, 'floorEnter', null, e.n || 1),
  tool: (p, e) => call(fx2, 'toolPick', null, e.tool),
  count: (p, e) => call(fx2, 'countdown', null, e.n == null ? 0 : e.n),
};

// ---------- 그릴 때마다 ----------
// 자리 소리: 산소 구역(cave.airs, 바람이 숨 쉬듯) + 나중 층이 cave.emitters로 주는 물 · 용암 · 버섯
let emCave = null, emList = [];
function emittersOf(cave) {
  if (cave === emCave) return emList;
  emCave = cave; emList = [];
  if (cave) { for (const k of cave.airs || []) emList.push({ x: k.x, y: k.y - 1, kind: 'air' }); for (const e of cave.emitters || []) emList.push(e); }
  return emList;
}
let caveNow = null, Sim = null;
let lastFloor = -1, lastMode = '', lastCollapse = null, lastAmbFloor = -1, coreViews = [];
const beatAt = new Map(), revAt = new Map(), ropeAt = new Map(), mineAt = new Map();
// 기름 → 음악의 긴박함 (0 느긋함 ~ 1 아주 급함). 가득 0.1, 절반 0.4, 얼마 안 남음(OIL_LOW) 0.75, 바닥 0.9, 쓰러진 사람 하나마다 +0.05 (최대 +0.15)
export function intensityFor(oil, oilMax, oilLow, stunned) {
  let k;
  if (oil <= 0) k = 0.9;
  else if (oil <= oilLow) k = 0.75 + (1 - oil / oilLow) * 0.15;
  else { const u = Math.min(1, (oil - oilLow) / Math.max(1, oilMax - oilLow)); k = 0.1 + 0.65 * Math.pow(1 - u, 1.5); }
  return Math.min(1, k + Math.min(0.15, 0.05 * (stunned || 0)));
}
function modeFor(I) {
  if (I.result) return I.result.ok ? 'result-ok' : 'result-fail';
  if (I.phase === 3 || I.wiped) return 'wipe';
  if (I.phase === 1 || I.phase === 2) return 'lift';
  return 'play';
}
function frame(I) {
  caveNow = I.cave || caveNow; Sim = I.S || Sim;
  if (chip) chipShow(!C.ready());
  if (!C.audio()) return;
  const VW = I.VW || 1;
  coreViews = (I.views || []).map((v) => ({ x0: v.x, y0: v.y, x1: v.x + v.w / v.s, y1: v.y + v.h / v.s, sx: v.rect.x / VW, sw: v.rect.w / VW }));
  C.setViews(coreViews);
  const floor = I.floor != null ? I.floor : (caveNow && caveNow.floor) || 0;
  C.setRoom(floor);
  const t = I.t, actors = I.actors ? [...I.actors.values()] : [];
  let stunned = 0;
  // 쓰러진 사람: 사망까지 15초 아래면 심장 소리 (가까울수록 빨리), 동료가 일으키는 중이면 차오르는 소리
  for (const a of actors) {
    const down = a.fl & 4 && !(a.fl & 256);
    if (!down) { beatAt.delete(a.id); revAt.delete(a.id); continue; }
    stunned++;
    const left = a.stun || 0;
    if (left > 0 && left < 15) {
      const nx = beatAt.get(a.id) || 0;
      if (t >= nx) { const k = 1 - left / 15; beatAt.set(a.id, t + 0.4 + (left / 15) * 0.8); call(fx, 'heartbeat', posOf(a), k); }
    }
    const rv = revAt.get(a.id) || { v: 0, at: 0 };
    if (a.rev > rv.v + 0.001 && t >= rv.at) { call(fx, 'reviveTick', posOf(a), a.rev); rv.at = t + 0.25; }
    rv.v = a.rev || 0; revAt.set(a.id, rv);
  }
  // 팽팽한 밧줄: 0.5초쯤마다 삐걱 (줄 가운데에서)
  if (I.ropes && I.actors) {
    const seen = new Set();
    for (const r of I.ropes) {
      if (!r[3]) continue;
      const A = I.actors.get(r[0]), B = I.actors.get(r[1]); if (!A || !B) continue;
      const key = r[0] + '-' + r[1]; seen.add(key);
      const nx = ropeAt.get(key); if (nx == null) { ropeAt.set(key, t + Math.random() * 0.3); continue; }
      if (t < nx) continue;
      ropeAt.set(key, t + 0.45 + Math.random() * 0.3);
      const p = r.length > 5 ? { x: r[4], y: r[5] } : { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 - 0.45 };
      call(fx, 'ropeStrain', p, Math.max(A.strain || 0, B.strain || 0, 0.4));
    }
    for (const k of [...ropeAt.keys()]) if (!seen.has(k)) ropeAt.delete(k);
  }
  // 캐는 중인 보석: 진행이 늘 때마다 0.12초쯤 간격으로 톡톡
  if (I.gp && caveNow) {
    for (const [i, e] of I.gp) {
      const g = caveNow.gems[i], prog = e[1] / 100, m = mineAt.get(i) || { v: 0, at: 0 };
      if (g && prog > m.v + 0.001 && t >= m.at) { call(fx, 'mine', { x: g.x, y: g.y - 0.3 }, prog, !!g.big); m.at = t + (g.big ? 0.16 : 0.12); }
      m.v = prog; mineAt.set(i, m);
    }
    for (const k of [...mineAt.keys()]) if (!I.gp.has(k)) mineAt.delete(k);
  }
  // 음악
  const mode = modeFor(I);
  if (floor !== lastFloor) { lastFloor = floor; call(music, 'setFloor', floor); }
  if (mode !== lastMode) { lastMode = mode; call(music, 'setMode', mode); }
  const col = !!I.collapse; if (col !== lastCollapse) { lastCollapse = col; call(music, 'setCollapse', col); }
  const oilMax = I.oilMax || 180, oilLow = I.oilLow || 30, oil = I.oil == null ? oilMax : I.oil;
  call(music, 'setIntensity', intensityFor(oil, oilMax, oilLow, stunned));
  call(music, 'update', C.now());
  // 분위기음
  if (floor !== lastAmbFloor) { lastAmbFloor = floor; call(amb, 'setFloor', floor); }
  call(amb, 'update', C.now(), { floor, views: coreViews, drips: I.art ? I.art.drips : [], crystals: I.art ? I.art.crystals : [], clock: t, active: mode === 'play' || mode === 'lift', collapse: col, oilK: Math.max(0, Math.min(1, oil / oilMax)), emitters: emittersOf(caveNow) });
}

// ---------- 켜기 · 끄기 ----------
let ticker = 0;
function on() {
  if (!C.audio()) {
    if (!C.init()) return;
    // 그리기가 느려지거나 다른 탭으로 가도 음악이 끊기지 않게 따로 50ms마다 앞을 채움
    if (!ticker) ticker = setInterval(() => { if (C.ready()) call(music, 'update', C.now()); }, 50);
  } else C.resume();
  if (chip) chipShow(!C.ready());
}

// ---------- "화면을 한 번 누르면 소리가 나요" 알림 ----------
let chip = null;
function chipShow(v) { if (!chip || chip.on === v) return; chip.on = v; chip.el.style.display = v ? 'flex' : 'none'; }
function makeChip() {
  if (chip || typeof document === 'undefined' || !document.body) return;
  const el = document.createElement('div'); el.id = 'sndChip';
  el.innerHTML = '<span>🔈</span>화면을 한 번 누르면 소리가 나요';
  el.addEventListener('pointerdown', () => on());
  document.body.appendChild(el); chip = { el, on: true };
}
const CSS = `
#sndChip { position: fixed; right: 14px; bottom: 14px; z-index: 20; display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; background: rgba(14,17,30,.86); color: #fff; font-size: 14px; font-weight: 700; cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.4); animation: sndPulse 2.2s ease-in-out infinite; }
#sndChip span { font-size: 16px; }
@keyframes sndPulse { 50% { box-shadow: 0 0 0 4px rgba(255,210,58,.25); } }
.sndSet { margin: 2px 0 6px; padding: 8px 9px 4px; border-radius: 10px; background: rgba(255,255,255,.07); }
.sndSet .h { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; font-size: 12.5px; font-weight: 800; color: rgba(255,255,255,.75); }
.sndSet .h button { padding: 3px 9px; font-size: 12px; font-weight: 700; background: rgba(255,255,255,.14); color: #fff; border: 0; border-radius: 8px; cursor: pointer; }
.sndSet .h button.off { background: #ff4d5e; }
.sndSet label { display: flex; align-items: center; gap: 6px; font-size: 12.5px; margin-bottom: 3px; }
.sndSet label span { width: 52px; flex: none; color: rgba(255,255,255,.8); }
.sndSet label input { flex: 1; min-width: 0; accent-color: #ffd23a; height: 18px; }
.sndSet label b { width: 26px; text-align: right; font-size: 12px; font-variant-numeric: tabular-nums; color: rgba(255,255,255,.7); font-weight: 700; }
.sndSet.muted label { opacity: .4; }
`;
let cssOn = false;
function css() { if (cssOn || typeof document === 'undefined') return; cssOn = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
if (typeof document !== 'undefined') { css(); if (document.body) makeChip(); else addEventListener('DOMContentLoaded', makeChip); }

// ---------- 소리 크기 막대 (이 컴퓨터에 저장) ----------
const ROWS = [['master', '전체'], ['music', '음악'], ['sfx', '효과음'], ['amb', '분위기음']];
const setters = new Set();
function paintAll() { for (const f of setters) f(); }
function mountSettings(el) {
  if (!el) return; css();
  const box = document.createElement('div'); box.className = 'sndSet';
  box.innerHTML = `<div class="h">소리<button type="button"></button></div>` + ROWS.map(([k, n]) => `<label data-k="${k}"><span>${n}</span><input type="range" min="0" max="1" step="0.05"><b></b></label>`).join('');
  const btn = box.querySelector('button');
  const paint = () => {
    const v = C.volumes(); btn.textContent = v.muted ? '소리 켜기' : '소리 끄기'; btn.classList.toggle('off', v.muted); box.classList.toggle('muted', v.muted);
    for (const row of box.querySelectorAll('label')) { const k = row.dataset.k, inp = row.querySelector('input'); if (document.activeElement !== inp) inp.value = v[k]; row.querySelector('b').textContent = Math.round(v[k] * 100); }
  };
  btn.onclick = () => { sfx.mute(!C.volumes().muted); };
  for (const row of box.querySelectorAll('label')) { const inp = row.querySelector('input'); inp.oninput = () => { on(); C.setVolume(row.dataset.k, Number(inp.value)); paintAll(); }; }
  setters.add(paint); paint();
  el.appendChild(box); return box;
}

// ---------- 큰 화면이 부르는 이름들 (예전 이름 그대로) ----------
// 자리가 있는 소리는 ev()가 기억한 자리에서, 나머지는 가운데에서 나요.
const P = () => here;
export const sfx = {
  on,
  mute(v) { C.setVolume('muted', !!v); paintAll(); },
  get muted() { return C.volumes().muted; },
  get ready() { return C.ready(); },
  loaded,
  mods: () => ({ fx, fx2, music, amb }),
  intensityFor,
  // 일 하나를 처리하기 전에: 자리 기억 + host.html이 소리를 안 내는 일은 여기서 냄
  ev(e, a, cave) {
    if (!e) { here = null; cur = null; return; }
    if (cave) caveNow = cave;
    let p = null;
    if (e.x != null && e.y != null) p = { x: e.x, y: e.y };
    else if (a) p = posOf(a);
    else p = itemAt(cave || caveNow, e);
    if (e.k === 'rockWarn' && e.rid != null) { rockAt.set(e.rid, { x: e.x, y: e.y + 0.5 }); if (rockAt.size > 40) rockAt.delete(rockAt.keys().next().value); }
    setHere(p, e);
    const h = EV[e.k]; if (h) h(p, e);
  },
  frame,
  mountSettings,
  // 움직임
  jump() { call(fx, 'jump', P()); },
  land(v) { call(fx, 'land', P(), v); },
  step(a) {
    let p = P(), surf = 'rock';
    if (a && a.x != null) {
      p = { x: a.x, y: a.y };
      if (caveNow && Sim) { const tl = caveNow.tiles[Math.round(a.y) * caveNow.w + Math.floor(a.x)]; if (tl === Sim.T.PLANK) surf = 'plank'; }
    }
    call(fx, 'step', p, surf);
  },
  rung(a) { call(fx, 'rung', a && a.x != null ? posOf(a) : P()); },
  bump() { call(fx, 'bump', P()); },
  ledge() { call(fx, 'ledge', P()); },
  // 기절 · 일으킴 · 사망
  stun() { call(fx, 'stun', P(), cur && cur.o2 ? 'o2' : cur && cur.rock ? 'rock' : 'fall'); },
  wake() { call(fx, 'wake', P()); },
  die() { call(fx, 'die', P()); },
  wipe() { call(fx, 'wipe', null); },
  flag() { call(fx, 'flag', P()); },
  join() { call(fx, 'join', null); },
  // 밧줄
  creak(k) { if (cur && cur.k === 'hold') call(fx, 'hold', P()); else call(fx, 'creak', P(), k); },
  slip() { call(fx, 'slip', P()); },
  drip() { call(fx, 'drip', P(), false); },
  // 산소 · 기름
  alarm() { call(fx, 'o2low', P()); },
  tank() { call(fx, 'tank', P()); }, // 산소 구역에 들어서서 산소가 가득 참 (host.html의 'air')
  jar() { call(fx, 'jar', P()); },
  oilLow() { call(fx, 'oilLow', null); },
  oilOut() { call(fx, 'oilOut', null); },
  // 보석
  gem() { call(fx, 'gem', P()); },
  gemBig() { call(fx, 'gemBig', P()); },
  gemDrop() { call(fx, 'gemDrop', P(), cur && cur.g ? cur.g.length : 3); },
  pick() { call(fx, 'pick', P()); },
  mine(k) { call(fx, 'mine', P(), k == null ? 0.5 : k, false); },
  // 낙석
  rumble() { call(fx, 'rumble', P()); },
  crash() { call(fx, 'crash', P(), cur && cur.hit ? cur.hit : 0); },
  // 승강기 · 결과
  liftIn() { call(fx, 'liftIn', null, cur ? cur.n : 1, cur ? cur.need : 1); },
  lift() { call(fx, 'lift', null); },
  tick(k) { call(fx, 'tick', null, k); },
  star(v) { call(fx, 'star', null, !!v); },
  title() { call(fx, 'title', null); },
  fail() { call(fx, 'fail', null); },
  clear() { call(fx, 'clear', null); },
};
