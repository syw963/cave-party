// 소리 바탕 (8단계). 파일 없이 웹 오디오로 만들어요.
// 이 파일은 소리를 "어떻게" 내는지만 알아요: 오디오 연결(버스 · 동굴 울림 · 압축), 어디서 들리는지(나눠 보기 칸), 목소리 수 관리, 기본 악기.
// 무슨 소리를 낼지는 effects.js(효과음) · music.js(음악) · ambience.js(분위기음)가 정하고, 큰 화면은 ../sfx.js 하나만 불러요.
//
// 연결:  목소리 → (멀면 먹먹하게) → 좌우 → 버스(효과음 · 음악 · 분위기음) → 섞기 → 압축 → 한계 → 전체 크기 → 스피커
//                                    └→ 울림 보내기 → 층마다 다른 동굴 울림(두 개를 바꿔 가며) ┘
// 시간: 모든 소리는 now()부터 잡아요. 미리 그려 보기(OfflineAudioContext)에서는 setClock으로 가짜 시계를 씀.

let ctx = null, offline = false, fake = null;
export const bus = {};          // sfx · music · amb (크기 조절) · mix · master · revIn{sfx,music,amb}
export const nb = {};           // 잡음 버퍼: white · pink · brown (2초, 이어 붙여 돌림)
const vol = { master: 0.85, music: 0.55, sfx: 0.9, amb: 0.8, muted: false };
const KEY = 'cave.sound';
try { Object.assign(vol, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* 저장된 값 없음 */ }

export const ready = () => !!ctx && (offline || ctx.state === 'running');
export const audio = () => ctx;
export const isOffline = () => offline;
export const now = () => (fake != null ? fake : ctx ? ctx.currentTime : 0);
export function setClock(t) { fake = t; }

// ---------- 켜기 ----------
// c를 주면 그 문맥으로(미리 그려 보기), 없으면 진짜 스피커로. 브라우저 규칙 때문에 화면을 한 번 누른 뒤에 불러야 소리가 나요.
export function init(c) {
  if (ctx) return ctx;
  if (c) { ctx = c; offline = typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext; }
  else { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC({ latencyHint: 'interactive' }); }
  const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  bus.master = g(vol.muted ? 0 : vol.master);
  bus.limit = ctx.createDynamicsCompressor(); // 마지막 한계: 아무리 겹쳐도 찢어지지 않게
  set(bus.limit, { threshold: -2, knee: 0, ratio: 20, attack: 0.002, release: 0.12 });
  bus.comp = ctx.createDynamicsCompressor();  // 부드러운 압축: 큰 소리와 작은 소리 사이를 좁혀 TV 스피커에서도 잘 들리게
  set(bus.comp, { threshold: -20, knee: 14, ratio: 3, attack: 0.006, release: 0.25 });
  bus.mix = g(1);
  bus.mix.connect(bus.comp); bus.comp.connect(bus.limit); bus.limit.connect(bus.master); bus.master.connect(ctx.destination);
  bus.duck = g(1);                            // 큰 일이 날 때 음악을 잠깐 줄임
  bus.music = g(vol.music); bus.music.connect(bus.duck); bus.duck.connect(bus.mix);
  bus.sfx = g(vol.sfx); bus.sfx.connect(bus.mix);
  bus.amb = g(vol.amb); bus.amb.connect(bus.mix);
  // 동굴 울림: 버스마다 보내는 입구(크기 조절을 따라감) → 울림 둘(층 바꿀 때 엇갈려 바꿈) → 섞기
  bus.revSum = g(1); bus.revIn = { sfx: g(vol.sfx), music: g(vol.music), amb: g(vol.amb) };
  for (const k in bus.revIn) bus.revIn[k].connect(bus.revSum);
  bus.revOut = g(1); bus.revOut.connect(bus.mix);
  bus.revHp = ctx.createBiquadFilter(); bus.revHp.type = 'highpass'; bus.revHp.frequency.value = 160; bus.revHp.Q.value = 0.6; // 낮은 쿵 소리가 울림에서 오래 웅웅거리지 않게
  bus.revSum.connect(bus.revHp);
  room.a = makeRoomSlot(); room.b = makeRoomSlot();
  // 잡음 버퍼
  const N = ctx.sampleRate * 2;
  for (const kind of ['white', 'pink', 'brown']) {
    const b = ctx.createBuffer(2, N, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < N; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w;
        else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
        else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
    }
    nb[kind] = b;
  }
  setRoom(0, true);
  return ctx;
}
function set(node, o) { for (const k in o) node[k].value = o[k]; }
export function resume() { if (ctx && !offline && ctx.state === 'suspended') ctx.resume(); }

// ---------- 크기 조절 (큰 화면 안내판의 막대들이 씀, 이 컴퓨터에 저장) ----------
export const volumes = () => Object.assign({}, vol);
export function setVolume(k, v) {
  if (k === 'muted') vol.muted = !!v; else vol[k] = Math.max(0, Math.min(1, v));
  try { localStorage.setItem(KEY, JSON.stringify(vol)); } catch { /* 저장 못 함 */ }
  if (!ctx) return;
  const t = ctx.currentTime;
  bus.master.gain.setTargetAtTime(vol.muted ? 0 : vol.master, t, 0.03);
  for (const b of ['music', 'sfx', 'amb']) { bus[b].gain.setTargetAtTime(vol[b], t, 0.03); bus.revIn[b].gain.setTargetAtTime(vol[b], t, 0.03); }
}
// 음악을 잠깐 줄임 (amount 0~1만큼, hold초 유지, back초에 걸쳐 돌아옴)
export function duck(amount, hold, back) {
  if (!ctx) return; const t = now(), p = bus.duck.gain;
  p.cancelScheduledValues(t); p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(1 - amount, t + 0.04); p.setValueAtTime(1 - amount, t + 0.04 + (hold || 0.2));
  p.linearRampToValueAtTime(1, t + 0.04 + (hold || 0.2) + (back || 0.8));
}

// ---------- 동굴 울림 (층마다 다름) ----------
// 울림 소리는 잡음을 점점 줄여 만든 가짜 동굴 응답이에요. 층: 0 대기 · 시험 동굴, 1 수정 동굴(밝고 긴 울림, 물방울이 맑게 퍼짐), 2 버섯 호수(넓고 어둡고 아주 긴 울림), 3 용암굴(짧고 탁한 울림)
export const ROOMS = {
  0: { dur: 1.6, decay: 2.6, lp0: 9000, lp1: 2500, pre: 0.012, early: 5, width: 0.7, wet: 0.32 },
  1: { dur: 3.2, decay: 2.2, lp0: 11000, lp1: 3800, pre: 0.022, early: 7, width: 0.9, wet: 0.42 },
  2: { dur: 4.4, decay: 2.0, lp0: 6500, lp1: 1500, pre: 0.035, early: 6, width: 1.0, wet: 0.46 },
  3: { dur: 1.9, decay: 3.0, lp0: 5000, lp1: 1200, pre: 0.008, early: 4, width: 0.6, wet: 0.3 },
};
const room = { a: null, b: null, on: 'a', floor: -1, prev: 0, off: 0, cache: new Map() };
function makeRoomSlot() { const c = ctx.createConvolver(), g = ctx.createGain(); g.gain.value = 0; c.connect(g); g.connect(bus.revOut); return { c, g, on: false }; }
// 안 쓰는 울림은 입구를 끊어 계산을 쉼 (울림 계산이 소리 쪽에서 가장 무거움)
function slotIn(S, v) { if (S.on === v) return; S.on = v; if (v) bus.revHp.connect(S.c); else { try { bus.revHp.disconnect(S.c); } catch { /* 이미 끊김 */ } } }
function roomBuffer(f) {
  if (room.cache.has(f)) return room.cache.get(f);
  const R = ROOMS[f] || ROOMS[0], sr = ctx.sampleRate, n = Math.floor(R.dur * sr), b = ctx.createBuffer(2, n, sr);
  const pre = Math.floor(R.pre * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let lp = 0;
    for (let i = pre; i < n; i++) {
      const u = (i - pre) / (n - pre), env = Math.exp(-u * R.decay * 3.2) * (1 - Math.exp(-(i - pre) / (sr * 0.004)));
      const cut = R.lp0 * Math.pow(R.lp1 / R.lp0, u), k = 1 - Math.exp(-2 * Math.PI * cut / sr); // 뒤로 갈수록 먹먹하게
      lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * env;
    }
    for (let e = 0; e < R.early; e++) { // 가까운 벽에서 먼저 오는 메아리 몇 개
      const at = pre + Math.floor((0.006 + Math.random() * 0.07) * sr), amp = (0.5 + Math.random() * 0.5) * (1 - e / R.early) * 0.8 * (ch ? R.width : 1);
      for (let j = 0; j < 40 && at + j < n; j++) d[at + j] += amp * Math.exp(-j / 6) * (j % 2 ? -1 : 1);
    }
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
    const sc = 0.5 / (pk || 1); for (let i = 0; i < n; i++) d[i] *= sc;
  }
  room.cache.set(f, b); return b;
}
// 층이 바뀌면 새 울림으로 1.5초에 걸쳐 엇갈려 바꿈
export function setRoom(f, instant) {
  if (!ctx || f === room.floor) return; room.floor = f;
  const from = room[room.on], toK = room.on === 'a' ? 'b' : 'a', to = room[toK], t = now(), R = ROOMS[f] || ROOMS[0];
  to.c.buffer = roomBuffer(f);
  const T = instant ? 0.01 : 1.5;
  slotIn(to, true);
  to.g.gain.cancelScheduledValues(t); to.g.gain.setValueAtTime(to.g.gain.value, t); to.g.gain.linearRampToValueAtTime(R.wet, t + T);
  from.g.gain.cancelScheduledValues(t); from.g.gain.setValueAtTime(from.g.gain.value, t); from.g.gain.linearRampToValueAtTime(0, t + T);
  room.on = toK;
  // 바뀐 뒤 옛 울림이 다 사라지면(바꾸는 시간 + 울림 길이) 입구를 끊음
  clearTimeout(room.off);
  if (!offline) room.off = setTimeout(() => { if (room[room.on] !== from) slotIn(from, false); }, (T + ((ROOMS[room.prev] || ROOMS[0]).dur) + 0.5) * 1000);
  else slotIn(from, false);
  room.prev = f;
}
export const roomNow = () => room.floor;

// ---------- 어디서 들리나 (나눠 보기) ----------
// 큰 화면을 사람마다 칸으로 나눠 보여 줘요. 소리는 그 자리가 보이는 칸 쪽(왼쪽 칸이면 왼쪽 스피커)에서 나고,
// 어느 칸에도 안 보이면 거리만큼 작고 먹먹해져요. 여러 칸에 보여도 한 번 크기(가장 큰 값)로만 나요.
// views: [{ x0, y0, x1, y1 (그 칸에 보이는 동굴 범위, m), sx, sw (화면 가로에서 그 칸의 왼쪽 끝 · 너비, 0~1) }]. 비우면 모두 가운데.
let views = [];
export function setViews(v) { views = v || []; }
export const FALL = 5.5;           // 칸 밖으로 이만큼(m) 벗어나면 크기 절반
export function place(x, y) {
  if (x == null || !views.length) return { g: 1, pan: 0, lp: 20000, d: 0 };
  let best = 0, sumG = 0, sumP = 0, minD = Infinity;
  for (const v of views) {
    const dx = x < v.x0 ? v.x0 - x : x > v.x1 ? x - v.x1 : 0, dy = y < v.y0 ? v.y0 - y : y > v.y1 ? y - v.y1 : 0, d = Math.hypot(dx, dy);
    const g = d <= 0 ? 1 : 1 / (1 + (d / FALL) * (d / FALL));
    const u = (x - v.x0) / Math.max(1e-6, v.x1 - v.x0), uc = Math.max(0, Math.min(1, u));
    const pan = Math.max(-1, Math.min(1, (v.sx + uc * v.sw) * 2 - 1 + (u < 0 ? u : u > 1 ? u - 1 : 0) * 0.6));
    sumG += g; sumP += g * pan; best = Math.max(best, g); minD = Math.min(minD, d);
  }
  return { g: best, pan: sumG > 0 ? (sumP / sumG) * 0.8 : 0, lp: minD <= 0 ? 20000 : Math.max(700, 20000 * Math.exp(-minD / 5)), d: minD };
}
export const QUIET = 0.03;           // 이보다 작게 들릴 소리는 아예 안 만듦

// ---------- 목소리 ----------
// 소리 하나 = 목소리 하나. 목소리 입구(v.in)에 악기들을 연결하면 자리 · 버스 · 울림이 알아서 붙어요.
// o: { bus: 'sfx'|'music'|'amb', at: {x,y} 또는 null(가운데), vol, rev(울림 보내는 양 0~1), key(같은 종류 이름), max(그 종류 동시에 몇 개까지), life(최대 길이 초), t(몇 초 뒤 시작) }
// 너무 멀어서 안 들리거나 그 종류가 꽉 찼으면 null을 돌려줘요 (그때는 아무것도 안 함).
const live = []; const MAX_ALL = 72;
export function voice(o) {
  if (!ctx) return null;
  o = o || {};
  const b = o.bus || 'sfx', t0 = now() + (o.t || 0), life = o.life || 2;
  let pl = o.at ? place(o.at.x, o.at.y) : { g: 1, pan: o.pan || 0, lp: 20000 };
  if (pl.g < QUIET) return null;
  // 같은 종류가 꽉 찼으면 가장 오래된 것을 빨리 줄여 자리를 내줌
  if (o.key) { const same = live.filter((q) => q.key === o.key); if (o.max && same.length >= o.max) { const old = same[0]; if (t0 - old.t0 < 0.03) return null; old.stop(0.03); } }
  if (live.length >= MAX_ALL) { // 너무 많으면 가장 오래된 짧은 소리를 끊음 (오래 도는 바닥 소리 · 음악 바탕은 안 끊음). 짧은 게 없으면 새 소리를 안 냄
    const old = live.find((q) => !q.long && !q.dead); if (!old) return null; old.stop(0.03);
  }
  const inp = ctx.createGain(); inp.gain.value = (o.vol == null ? 1 : o.vol);
  const pos = ctx.createGain(); pos.gain.value = pl.g;
  let head = inp;
  let lp = null; if (o.at) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = pl.lp; lp.Q.value = 0.5; inp.connect(lp); head = lp; }
  head.connect(pos);
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) { pan.pan.value = pl.pan; pos.connect(pan); pan.connect(bus[b]); } else pos.connect(bus[b]);
  let send = null; const rv = o.rev == null ? 0.25 : o.rev;
  if (rv > 0) { send = ctx.createGain(); send.gain.value = rv * (o.at ? 0.6 + 0.4 * (1 - pl.g) : 1); (pan || pos).connect(send); send.connect(bus.revIn[b]); } // 멀수록 울림 비율이 커짐
  const V = {
    in: inp, t0, key: o.key, end: t0 + life, out: pos, srcs: [], long: life > 8,
    // 이어지는 소리(밧줄 삐걱임, 분위기음)가 자리를 옮길 때
    move(x, y, tc) { const q = place(x, y), t = now(); pos.gain.setTargetAtTime(q.g, t, tc || 0.08); if (pan) pan.pan.setTargetAtTime(q.pan, t, tc || 0.08); if (lp) lp.frequency.setTargetAtTime(q.lp, t, tc || 0.08); return q; },
    // 빨리 줄여 끝냄
    stop(fade) { if (V.dead) return; const t = now(), f = fade == null ? 0.05 : fade; inp.gain.cancelScheduledValues(t); inp.gain.setValueAtTime(inp.gain.value, t); inp.gain.linearRampToValueAtTime(0, t + f); V.end = Math.min(V.end, t + f + 0.02); for (const s of V.srcs) { try { s.stop(t + f + 0.02); } catch { /* 이미 멈춤 */ } } drop(V, f + 0.1); },
    dead: false,
  };
  live.push(V);
  drop(V, (t0 - now()) + life + 0.1);
  return V;
}
function drop(V, after) {
  if (offline) { setTimeoutLess(V); return; }
  clearTimeout(V.timer);
  V.timer = setTimeout(() => { V.dead = true; const i = live.indexOf(V); if (i >= 0) live.splice(i, 1); try { V.in.disconnect(); V.out.disconnect(); } catch { /* 이미 끊김 */ } }, Math.max(0, after) * 1000 + 50);
}
function setTimeoutLess(V) { const i = live.indexOf(V); if (i >= 0 && live.length > MAX_ALL / 2) live.splice(i, 1); } // 미리 그려 보기: 끊지 않음 (그리기 전에 끊으면 소리가 사라짐)
export const liveCount = () => live.length;

// ---------- 기본 악기 ----------
// 모두 목소리(V)에 붙고, at은 목소리 시작에서 몇 초 뒤인지예요. 크기는 vol(최대), 모양은 a(올라가는 시간) · d(전체 길이).
// 길이가 목소리 life보다 길면 잘려요.
const clampF = (f) => Math.max(10, Math.min(20000, f));
// 크기 모양: 0에서 a초 동안 peak까지, 그 뒤 d초까지 지수로 줄어듦 (hold초만큼 버팀, lin이면 올라갈 때 곧게)
export function env(p, t, a, d, peak, hold, lin) {
  a = Math.max(0.001, a || 0.005); hold = hold || 0;
  p.setValueAtTime(0.0001, t);
  if (lin) p.linearRampToValueAtTime(Math.max(0.0002, peak), t + a); else p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); // lin: 천천히 차오르는 바탕(패드)용
  if (hold) p.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
  p.exponentialRampToValueAtTime(0.0001, t + Math.max(a + hold + 0.005, d)); p.setValueAtTime(0, t + Math.max(a + hold + 0.005, d) + 0.001);
}
// 음 하나: { f, f1(끝 높이, 미끄러짐), type, a, d, vol, at, hold, lin(곧게 차오름), detune, vib:[빠르기, 폭(센트)], glide:'exp'|'lin', to(연결할 곳, 기본 v.in) }
export function tone(V, o) {
  if (!V) return null;
  const t = V.t0 + (o.at || 0), d = o.d || 0.2, os = ctx.createOscillator(), g = ctx.createGain();
  if (o.wave) os.setPeriodicWave(o.wave); else os.type = o.type || 'sine';
  os.frequency.setValueAtTime(clampF(o.f), t);
  if (o.f1) { if (o.glide === 'lin') os.frequency.linearRampToValueAtTime(clampF(o.f1), t + (o.slide || d)); else os.frequency.exponentialRampToValueAtTime(clampF(o.f1), t + (o.slide || d)); }
  if (o.detune) os.detune.value = o.detune;
  if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(os.detune); l.start(t); l.stop(t + d + 0.05); V.srcs.push(l); }
  env(g.gain, t, o.a, d, o.vol == null ? 0.2 : o.vol, o.hold, o.lin);
  os.connect(g); g.connect(o.to || V.in); os.start(t); os.stop(t + d + 0.05); V.srcs.push(os);
  return { os, g };
}
// 잡음: { color: 'white'|'pink'|'brown', filter: 'lowpass'|'bandpass'|'highpass'|..., f, f1(거르는 높이가 움직임), q, a, d, vol, at, hold, to }
export function noise(V, o) {
  if (!V) return null;
  const t = V.t0 + (o.at || 0), d = o.d || 0.2, s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = nb[o.color || 'white']; s.loop = true; s.playbackRate.value = o.rate || 1;
  const off = Math.random() * 1.5;
  let head = s;
  if (o.filter !== 'none') {
    const f = ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.setValueAtTime(clampF(o.f || 1000), t); f.Q.value = o.q == null ? (f.type === 'bandpass' ? 1.2 : 0.7) : o.q;
    if (o.f1) f.frequency.exponentialRampToValueAtTime(clampF(o.f1), t + (o.slide || d));
    s.connect(f); head = f;
  }
  env(g.gain, t, o.a || 0.002, d, o.vol == null ? 0.2 : o.vol, o.hold);
  head.connect(g); g.connect(o.to || V.in); s.start(t, off); s.stop(t + d + 0.05); V.srcs.push(s);
  return { s, g };
}
// 두 개를 곱한 맑은 쇳소리 · 종소리 (FM): { f, ratio(곱하는 쪽 높이 비), index(세기), index1(끝 세기), d, a, vol, at, type }
export function fm(V, o) {
  if (!V) return null;
  const t = V.t0 + (o.at || 0), d = o.d || 0.5, car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
  car.type = o.type || 'sine'; car.frequency.setValueAtTime(clampF(o.f), t); if (o.f1) car.frequency.exponentialRampToValueAtTime(clampF(o.f1), t + d);
  mod.frequency.setValueAtTime(clampF(o.f * (o.ratio || 2)), t); if (o.f1) mod.frequency.exponentialRampToValueAtTime(clampF(o.f1 * (o.ratio || 2)), t + d);
  const I = (o.index == null ? 2 : o.index) * o.f;
  mg.gain.setValueAtTime(I, t); mg.gain.exponentialRampToValueAtTime(Math.max(0.01, (o.index1 == null ? 0.1 : o.index1) * o.f), t + d * (o.bright || 0.6));
  mod.connect(mg); mg.connect(car.frequency);
  env(g.gain, t, o.a || 0.002, d, o.vol == null ? 0.2 : o.vol, o.hold);
  car.connect(g); g.connect(o.to || V.in); car.start(t); mod.start(t); car.stop(t + d + 0.05); mod.stop(t + d + 0.05); V.srcs.push(car, mod);
  return { car, mod, g };
}
// 걸러내기 하나를 끼움: 목소리 입구 앞에 두고 악기들을 여기에 연결 ({ type, f, f1, q, at, d })
export function filter(V, o) {
  const f = ctx.createBiquadFilter(), t = V.t0 + (o.at || 0);
  f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(clampF(o.f || 1000), t); f.Q.value = o.q == null ? 0.7 : o.q;
  if (o.gain != null) f.gain.value = o.gain;
  if (o.f1) f.frequency.exponentialRampToValueAtTime(clampF(o.f1), t + (o.d || 0.3));
  f.connect(o.to || V.in); return f;
}
// 찌그러뜨리기 (용암 · 큰 충격): amount 0~1
const curves = new Map();
export function drive(V, amount, to) {
  const k = Math.round(amount * 20) / 20; let c = curves.get(k);
  if (!c) { c = new Float32Array(1024); const K = 1 + k * 40; for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * K) / Math.tanh(K); } curves.set(k, c); }
  const w = ctx.createWaveShaper(); w.curve = c; w.oversample = '2x'; w.connect(to || V.in); return w;
}
// 메아리 (짧은 되울림): { time, fb(되먹임 0~0.9), wet, lp } → 연결할 입구를 돌려줌
export function echo(V, o) {
  const inp = ctx.createGain(), dl = ctx.createDelay(2), fb = ctx.createGain(), wet = ctx.createGain(), f = ctx.createBiquadFilter();
  dl.delayTime.value = o.time || 0.18; fb.gain.value = o.fb == null ? 0.35 : o.fb; wet.gain.value = o.wet == null ? 0.35 : o.wet; f.type = 'lowpass'; f.frequency.value = o.lp || 3000;
  inp.connect(o.to || V.in); inp.connect(dl); dl.connect(f); f.connect(fb); fb.connect(dl); f.connect(wet); wet.connect(o.to || V.in);
  return inp;
}
// 크기 조절 하나를 끼움 (흔들림 · 따로 줄이기): value, 연결할 곳(기본 v.in)
export function gain(V, value, to) { const g = ctx.createGain(); g.gain.value = value == null ? 1 : value; g.connect(to || V.in); return g; }
// 같은 모양 파형 (음악 악기용): 배음 세기 목록으로 만듦. 한 번 만든 것은 다시 씀
const waves = new Map();
export function wave(name, harmonics) {
  if (!ctx) return null; // 켜기 전 (tone은 wave가 없으면 type으로 냄)
  if (waves.has(name)) return waves.get(name);
  const n = harmonics.length + 1, re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < harmonics.length; i++) im[i + 1] = harmonics[i];
  const w = ctx.createPeriodicWave(re, im); waves.set(name, w); return w;
}

// ---------- 작은 도구 ----------
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const vary = (f, cents) => f * Math.pow(2, rnd(-cents, cents) / 1200); // 매번 조금씩 다르게
