// 무작위 동굴 (6단계). 방 조각(pieces/floor1.js)을 4칸 × 5칸 격자에 이어 붙여 판마다 새 동굴을 만들어요.
// 같은 동굴 번호(씨앗)를 넣으면 같은 동굴이 다시 나와요 (방 조각이 같을 때).
//
// 만드는 순서
//   1. 길: 맨 위 출발 칸에서 맨 아래 승강기 칸까지, 옆으로 가다가 아래로 내려가기를 되풀이하는 길 하나
//   2. 밧줄 방: 아래로 내려가는 곳 하나 · 둘을 깊은 굴(1×2 조각), 옆으로 가는 곳 하나를 틈 건너기(2×1 조각)로 바꿈
//   3. 열쇠 수정 둘: 구덩이(밧줄로 내려가 가져옴) · 독가스 방(옆방). 각자 그 뒤 길목에 잠긴 쇠창살.
//      열쇠와 쇠창살 사이에는 되돌아올 수 없는 곳(깊은 굴 · 틈)이 없게 해서, 열쇠를 지나쳐도 걸어서 돌아갈 수 있음
//   4. 옆방: 보물방(둘이 누르는 문) 하나, 보석 · 기름 막다른 굴 몇 개. 나머지 칸은 바위
//   5. 숨 가쁜 줄: 가운데 줄(3 · 4번째) 하나 전체
//   6. 조각 넣기: 칸마다 출입구(왼쪽 · 오른쪽 · 위 사다리 · 아래 사다리)가 맞는 조각을 고름 (좌우 뒤집기 포함)
//      위아래 칸은 사다리 자리(조각의 ^ · v 표시)가 같은 줄이어야 하고, 쓰지 않는 출입구는 바위로 막음
//   7. 보석 7개 · 기름 항아리 3개 · 낙석 자리를 조각에 표시한 후보 중에서 고름
//   8. 자동 검사 (caveplan.js): 승강기까지 갈 수 있는지, 밧줄 · 열쇠 없이는 못 가는지. 안 되면 같은 씨앗으로 이어서 다시
//   9. 산소 구역: 봇 길을 따라 사람 걸음(봇의 1.6배 시간)으로 산소를 셈해서 모자라기 전에 길 위에 놓음 (독가스 방 앞에는 꼭)
//   (7단계) 도구 지형 (toolTerrain, 8번 검사 앞): 길은 도구 없이도 지나가고, 도구는 지름길 · 숨은 보석 · 안전을 열어 줌
//      곡괭이: 바닥 뚜껑 (길이 옆으로 돌아가는 위아래 칸 사이를 금 간 바위 + 사다리로 바로 이음), 금 간 바위로 막힌 막다른 굴
//      큰 등불: 숨은 금 간 바위(뚜껑 · 막힌 굴 입구 가운데 몇) · 숨은 보석 (막힌 굴이 숨어 있으면 안에 큰 보석: 등불 + 곡괭이 + 둘이 캠)
//      방패: 낙석 골짜기 (돌이 자주 떨어지는 길 칸)
//      산소 주머니: 짙은 독가스 굴 (뚜껑 자리에 뚫린 사다리 굴인데 짙은 독가스가 차 있음) · 짙은 독가스가 찬 막다른 굴 (안에 보석)
//      지름길은 같은 구간 안에서만 (밧줄 방 · 잠긴 쇠창살 · 열쇠 곁길을 건너뛰지 않음). 도구를 다 써도 밧줄 · 열쇠 없이는 못 가는지 검사
//
// 조각 글자: 동굴 지도 글자(testcave.js · floor1.js)에 더해
//   ^ (맨 윗줄) 위 칸에서 사다리가 내려올 수 있는 자리   v (맨 아랫줄) 아래 칸으로 사다리가 내려갈 수 있는 자리
//   o 산소 구역 후보   % 반쯤은 바위 (작은 변화)   * @ J ! 는 후보 (그중에서 고름)
//   왼쪽 · 오른쪽 출입구: 맨 왼쪽 · 오른쪽 열의 6~8번째 줄(칸마다)이 비어 있으면 그쪽으로 이어질 수 있음
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sim.js'), require('./caveplan.js'));
  else root.CaveGen = factory(root.CaveSim, root.CavePlan);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S, Plan) {
  'use strict';
  const CW = 10, CH = 10;
  let GW = 4, GH = 5, W = GW * CW, H = GH * CH; // (스테이지) 격자 크기는 동굴마다 바뀔 수 있음 (generate가 prof.gw · gh로 잠깐 바꿈)
  const setDims = (gw, gh) => { GW = gw; GH = gh; W = GW * CW; H = GH * CH; };
  const N = { gems: 7, jars: 3, rockKeep: 0.6, tries: 60, hatch: 2, gasHatchP: 0.5, deepNookP: 0.5, sealP: 0.6, hiddenSealP: 0.45, hiddenHatchP: 0.25, gullyP: 0.6, hiddenGems: 1 };
  // 산소: 사람은 봇 길 시간의 human배로 셈. 산소가 low초 남기 전에 산소 구역, 독가스에는 가득(O2_MAX)의 full 이상 채우고 들어감.
  // 2026-12-18 정우 "난이도 살짝 올리기": 2배 · 30초 → 1.6배 · 20초 (동굴마다 산소 구역 평균 5.2곳 → 4.1곳, 산소 90초 → 75초와 함께)
  const AIR = { human: 1.6, low: 20, full: 0.88 };
  // 지금 만드는 동굴의 수 (보통은 N · AIR 그대로. 스테이지는 prof로 바꿈 → generate가 잠깐 NC · AC를 바꿔 끼움)
  let NC = N, AC = AIR;
  // (스테이지) 난이도 조절 prof: 스테이지 정의(stages/defs.js)가 넘김. 없으면 무작위 동굴 그대로 (같은 번호 → 같은 동굴)
  //   gw · gh 격자 (칸 수, 기본 4 × 5) · shafts 깊은 굴 수 · gaps 틈 건너기 수 · keys 열쇠 수정 ['pit' 구덩이, 'gas' 독가스 방]
  //   vault 보물방(둘이 누르는 문) 수 · nooks [최소, 최대] 막다른 굴 · thin 숨 가쁜 줄 · gems 보석 · jars 기름 항아리 · rockKeep 낙석 자리 남기는 몫
  //   tools 도구 지형 (false면 없음, 아니면 N의 hatch · gasHatchP · sealP · hiddenSealP · hiddenHatchP · deepNookP · gullyP · hiddenGems를 바꿈)
  //   air { human, low } 산소 구역을 셀 때 사람 걸음 배수 · 이만큼 남기 전에 · minPath 길 칸 수 최소
  //   hz { 글자: 배수 } (2 · 3층) 그 위험 글자(~ 물 · C 무너지는 바닥 · B 박쥐 · $ 용암 · Y 용암 틈)가 든 길 조각이 나오는 정도.
  //      0이면 그 조각을 안 씀 (길 조각이 다 빠지면 그대로 둠). 스테이지마다 위험을 하나씩 처음 보여 주려고
  const DIRS = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
  const OPP = { L: 'R', R: 'L', T: 'B', B: 'T' };

  // 씨앗 난수 (sim.js와 같은 방식)
  function rng(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const ri = (r, n) => Math.floor(r() * n);
  const pick = (r, a) => a[ri(r, a.length)];
  function wpick(r, a) { let t = 0; for (const x of a) t += x.weight || 1; let v = r() * t; for (const x of a) { v -= x.weight || 1; if (v < 0) return x; } return a[a.length - 1]; }
  function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(r, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- 방 조각 ----------
  // 조각 하나를 그대로 · 좌우로 뒤집어서 두 가지로. 출입구를 읽어 둠
  //   exits.L[j] / R[j]: 칸 줄 j의 왼쪽 · 오른쪽이 열려 있는지, exits.T[i] / B[i]: 칸 열 i의 사다리 자리 (칸 안의 열 번호들)
  function variants(pc) {
    const out = [];
    for (const flip of pc.noFlip ? [false] : [false, true]) {
      const w = pc.w || 1, h = pc.h || 1, PW = w * CW;
      const rows = pc.rows.map((r) => (flip ? r.split('').reverse().join('') : r));
      if (rows.length !== h * CH || rows.some((r) => r.length !== PW)) throw new Error(`방 조각 ${pc.id}의 크기가 ${PW}×${h * CH}가 아니에요`);
      const fx = (x) => (flip ? PW - x : x);
      // 흐름 표시 뒤집기: L0 ↔ R0 (칸 줄은 그대로), T1 ↔ T0 (칸 열은 거꾸로)
      const mir = (e) => (!flip ? e : e[0] === 'L' ? 'R' + e.slice(1) : e[0] === 'R' ? 'L' + e.slice(1) : e[0] + (w - 1 - Number(e.slice(1))));
      const exits = { L: [], R: [], T: [], B: [] };
      for (let j = 0; j < h; j++) {
        exits.L[j] = [6, 7, 8].every((y) => rows[j * CH + y][0] !== '#');
        exits.R[j] = [6, 7, 8].every((y) => rows[j * CH + y][PW - 1] !== '#');
      }
      for (let i = 0; i < w; i++) {
        exits.T[i] = []; exits.B[i] = [];
        for (let x = 0; x < CW; x++) { if (rows[0][i * CW + x] === '^') exits.T[i].push(x); if (rows[h * CH - 1][i * CW + x] === 'v') exits.B[i].push(x); }
      }
      const flow = pc.flow ? { in: pc.flow.in.map(mir), out: pc.flow.out.map(mir) } : null;
      const tx = (o) => { const r = Object.assign({}, o); if ('x0' in o) { r.x0 = Math.min(fx(o.x0), fx(o.x1)); r.x1 = Math.max(fx(o.x0), fx(o.x1)); } return r; };
      const rooms = (pc.rooms || []).map((rm) => {
        const r = tx(rm);
        if (rm.bot) {
          const b = Object.assign({}, rm.bot);
          for (const k of ['edge', 'lowX', 'wall']) if (k in b) b[k] = fx(b[k]);
          if ('dir' in b) b.dir = flip ? -b.dir : b.dir;
          if (b.out) b.out = [fx(b.out[0]), b.out[1]];
          if (b.mine) b.mine = b.mine.map(fx);
          r.bot = b;
        }
        return r;
      });
      out.push({ id: pc.id, name: pc.name || pc.id, flip, w, h, rows, exits, flow, rooms, zones: (pc.zones || []).map(tx), signs: pc.signs || {}, tags: pc.tags || ['path'], weight: pc.weight || 1 });
    }
    return out;
  }
  function library(pieces) {
    const all = [];
    for (const pc of pieces) { try { all.push(...variants(pc)); } catch (e) { /* 크기가 틀린 조각은 뺌 */ } }
    const by = (tag) => all.filter((v) => v.tags.includes(tag));
    return { all, by };
  }

  // ---------- 1. 길 ----------
  function makePath(r) {
    let c = ri(r, GW);
    const path = [{ c, r: 0 }];
    for (let row = 0; row < GH; row++) {
      let target = ri(r, GW);
      if (target === c && r() < 0.75) target = (c + 1 + ri(r, GW - 1)) % GW; // 대부분은 옆으로 감
      while (c !== target) { c += Math.sign(target - c); path.push({ c, r: row }); }
      if (row < GH - 1) path.push({ c, r: row + 1 });
    }
    for (let k = 0; k < path.length; k++) {
      const a = path[k], p = path[k - 1], n = path[k + 1];
      a.k = k;
      a.in = p ? (p.r < a.r ? 'T' : p.c < a.c ? 'L' : 'R') : null;
      a.out = n ? (n.r > a.r ? 'B' : n.c > a.c ? 'R' : 'L') : null;
    }
    return path;
  }

  // ---------- 2~5. 길 위의 특별한 곳 · 옆방 ----------
  function plan(r, path, lib, opts) {
    const at = new Map(); path.forEach((p) => at.set(p.c + ',' + p.r, p));
    const units = []; // 조각 하나가 차지하는 칸들: { role, c0, r0, cells: [{c, r, i, j, need: Set}] , tag }
    const owner = new Map();
    const free = (c, r) => c >= 0 && r >= 0 && c < GW && r < GH && !at.has(c + ',' + r) && !owner.has(c + ',' + r);
    const take = (u) => { for (const q of u.cells) owner.set(q.c + ',' + q.r, u); units.push(u); return u; };
    const cell = (c, r, i, j) => ({ c, r, i: i || 0, j: j || 0, need: new Set() });
    const last = path.length - 1;
    const special = new Set([0, last]); // 길 번호 (다른 특별한 곳과 겹치지 않게)
    const oneWay = new Set(); // 되돌아올 수 없는 이음 (k → k+1)
    // 밧줄 방: 깊은 굴 (k → k+1이 아래로)
    const shafts = [], pf = opts && opts.prof;
    const nShaft = pf ? pf.shafts | 0 : r() < 0.45 ? 2 : 1;
    for (const k of shuffle(r, path.map((p, k) => k))) {
      if (shafts.length >= nShaft) break;
      const a = path[k], b = path[k + 1];
      if (!b || b.r !== a.r + 1 || special.has(k) || special.has(k + 1)) continue;
      if (a.in === 'T' || b.out === 'T') continue;
      shafts.push(k); special.add(k); special.add(k + 1); oneWay.add(k);
    }
    // 틈 건너기 (k → k+1이 옆으로)
    const gaps = [];
    if (pf ? (pf.gaps | 0) > 0 : r() < 0.7) for (const k of shuffle(r, path.map((p, k) => k))) {
      const a = path[k], b = path[k + 1];
      if (!b || b.r !== a.r || special.has(k) || special.has(k + 1)) continue;
      if (a.in === OPP[a.out] || a.in === 'T') { gaps.push(k); special.add(k); special.add(k + 1); oneWay.add(k); break; }
    }
    // 구간: 되돌아올 수 없는 이음으로 나눔. seg[k] = 구간 번호
    const seg = []; let s = 0; for (let k = 0; k <= last; k++) { seg[k] = s; if (oneWay.has(k)) s++; }
    // 쇠창살을 둘 수 있는 이음: 옆으로 가는 이음 (k → k+1). 두 칸 모두 같은 구간
    const gateOk = (k) => path[k + 1] && path[k + 1].r === path[k].r && !oneWay.has(k) && seg[k] === seg[k + 1];
    const gates = []; // { k, key: { kind, ... } }
    const usedGate = new Set();
    const chooseGate = (from) => { const ks = []; for (let k = from; k < last; k++) if (gateOk(k) && !usedGate.has(k) && seg[k] === seg[from]) ks.push(k); return ks.length ? ks[ri(r, ks.length)] : -1; };
    // 열쇠 1: 길 위의 구덩이 (옆으로 지나가는 칸)
    const keys = [], wantKey = (kind) => !pf || (pf.keys || []).includes(kind);
    if (wantKey('pit')) for (const k of shuffle(r, path.map((p, k) => k))) {
      const a = path[k];
      if (special.has(k) || !a.in || !a.out || a.in === 'T' || a.out === 'B' || a.in !== OPP[a.out]) continue;
      const g = chooseGate(k); if (g < 0) continue;
      special.add(k); usedGate.add(g); keys.push({ kind: 'pit', k }); gates.push({ k: g, key: keys.length - 1 });
      break;
    }
    // 열쇠 2: 독가스 방 (길 옆 · 아래 칸)
    const sideSpots = (k) => { const a = path[k], out = []; for (const d of ['L', 'R', 'B', 'T']) { const [dx, dy] = DIRS[d]; if (free(a.c + dx, a.r + dy)) out.push(d); } return out; };
    if (wantKey('gas')) for (const k of shuffle(r, path.map((p, k) => k))) {
      if (special.has(k)) continue;
      const a = path[k];
      const ds = sideSpots(k).filter((d) => d !== 'T' && d !== a.in && d !== a.out);
      if (!ds.length) continue;
      const g = chooseGate(k); if (g < 0) continue;
      const d = ds.includes('B') && r() < 0.6 ? 'B' : pick(r, ds);
      usedGate.add(g); keys.push({ kind: 'gas', k, d }); gates.push({ k: g, key: keys.length - 1 });
      take({ role: 'gas', tag: 'gas', cells: [Object.assign(cell(a.c + DIRS[d][0], a.r + DIRS[d][1]), { need: new Set([OPP[d]]) })], attach: { k, d } });
      break;
    }
    // 길 칸 조각
    const pathUnit = new Map();
    for (let k = 0; k <= last; k++) {
      if (pathUnit.has(k)) continue;
      const a = path[k];
      if (shafts.includes(k)) {
        const b = path[k + 1];
        const u = take({ role: 'shaft', tag: 'shaft', cells: [cell(a.c, a.r, 0, 0), cell(b.c, b.r, 0, 1)], flow: { in: a.in + '0', out: b.out === 'B' ? 'B0' : b.out + '1' } });
        u.cells[0].need.add(a.in); if (b.out) u.cells[1].need.add(b.out);
        pathUnit.set(k, u); pathUnit.set(k + 1, u); continue;
      }
      if (gaps.includes(k)) {
        const b = path[k + 1], left = Math.min(a.c, b.c), right = a.c > b.c; // right: 오른쪽에서 왼쪽으로 건넘
        const ca = cell(a.c, a.r, a.c - left, 0), cb = cell(b.c, b.r, b.c - left, 0);
        const u = take({ role: 'gap', tag: 'gap', cells: left === a.c ? [ca, cb] : [cb, ca], flow: { in: (a.in === 'T' ? 'T' : a.in) + (a.in === 'T' ? a.c - left : 0), out: (b.out === 'B' ? 'B' + (b.c - left) : b.out + '0') } });
        ca.need.add(a.in); if (b.out) cb.need.add(b.out);
        u.c0 = left; u.r0 = a.r; pathUnit.set(k, u); pathUnit.set(k + 1, u); continue;
      }
      const role = k === 0 ? 'start' : k === last ? 'end' : keys.some((q) => q.kind === 'pit' && q.k === k) ? 'pit' : 'path';
      const u = take({ role, tag: role, cells: [cell(a.c, a.r)] });
      if (a.in) u.cells[0].need.add(a.in); if (a.out) u.cells[0].need.add(a.out);
      pathUnit.set(k, u);
    }
    for (const u of units) if (u.c0 == null) { u.c0 = Math.min(...u.cells.map((q) => q.c)); u.r0 = Math.min(...u.cells.map((q) => q.r)); }
    // 독가스 방이 붙은 길 칸에 출입구 더하기
    for (const u of units) if (u.attach) { const a = path[u.attach.k], pu = pathUnit.get(u.attach.k), q = pu.cells.find((x) => x.c === a.c && x.r === a.r); q.need.add(u.attach.d); }
    // (7단계) 길 k1 → k2를 건너뛰는 지름길을 내도 되는지: 같은 구간 (밧줄 방을 안 건너뜀), 사이에 잠긴 쇠창살 · 열쇠 곁길이 없음
    const bypassOk = (k1, k2) => seg[k1] === seg[k2] && !gates.some((q) => q.k >= k1 && q.k < k2) && !keys.some((q) => q.k >= k1 && q.k <= k2);
    // 옆방: 보물방 하나, 막다른 굴 몇 개
    const sides = pf ? [['vault', pf.vault | 0], ['nook', (pf.nooks || [2, 3])[0] + ri(r, (pf.nooks || [2, 3])[1] - (pf.nooks || [2, 3])[0] + 1)]] : [['vault', 1], ['nook', 2 + ri(r, 2)]];
    const sideGot = {};
    for (const [tag, n] of sides) {
      let got = 0;
      for (const k of shuffle(r, path.map((p, k) => k))) {
        if (got >= n) break;
        const a = path[k], pu = pathUnit.get(k), q = pu.cells.find((x) => x.c === a.c && x.r === a.r);
        const ds = sideSpots(k).filter((d) => !q.need.has(d) && (d === 'L' || d === 'R' || (tag === 'nook' && d === 'T' && pu.role !== 'start')));
        if (!ds.length || pu.role === 'shaft' || pu.role === 'gap') continue;
        const d = pick(r, ds);
        take({ role: tag, tag, cells: [Object.assign(cell(a.c + DIRS[d][0], a.r + DIRS[d][1]), { need: new Set([OPP[d]]) })], attach: { k, d } });
        q.need.add(d); got++;
      }
      sideGot[tag] = got;
    }
    for (const u of units) if (u.c0 == null) { u.c0 = Math.min(...u.cells.map((q) => q.c)); u.r0 = Math.min(...u.cells.map((q) => q.r)); }
    const thinRow = !pf ? 2 + ri(r, 2) : pf.thin ? Math.max(1, Math.min(GH - 2, Math.floor((GH - 1) / 2) + ri(r, 2))) : -1; // (-1: 숨 가쁜 줄 없음)
    return { path, units, owner, pathUnit, shafts, gaps, keys, gates, thinRow, seg, bypassOk, sideGot };
  }

  // ---------- 6. 조각 고르기 ----------
  // 칸마다 필요한 출입구(need)를 모두 가진 조각. 흐름이 정해진 조각(밧줄 방)은 들어오는 곳 · 나가는 곳까지 맞아야 함
  function fits(v, u) {
    if (v.w !== Math.max(...u.cells.map((q) => q.i)) + 1 || v.h !== Math.max(...u.cells.map((q) => q.j)) + 1) return false;
    for (const q of u.cells) for (const d of q.need) {
      if (d === 'L' && !v.exits.L[q.j]) return false;
      if (d === 'R' && !v.exits.R[q.j]) return false;
      if (d === 'T' && (q.j !== 0 || !v.exits.T[q.i].length)) return false;
      if (d === 'B' && (q.j !== v.h - 1 || !v.exits.B[q.i].length)) return false;
    }
    if (u.flow && v.flow && (!v.flow.in.includes(u.flow.in) || !v.flow.out.includes(u.flow.out))) return false;
    return true;
  }
  function choose(r, L, units) {
    const pickFor = (u) => { const c = L.by(u.tag).filter((v) => fits(v, u)); return c.length ? wpick(r, c) : null; };
    for (const u of units) { u.v = pickFor(u); if (!u.v) return `${u.tag} 조각이 없어요 (${[...u.cells[0].need].join('')})`; }
    // 위아래로 이어지는 칸: 사다리 자리가 겹쳐야 함
    const cellUnit = new Map(); for (const u of units) for (const q of u.cells) cellUnit.set(q.c + ',' + q.r, [u, q]);
    const links = [];
    for (const u of units) for (const q of u.cells) if (q.need.has('B')) { const lo = cellUnit.get(q.c + ',' + (q.r + 1)); if (lo) links.push({ up: [u, q], lo }); }
    for (let round = 0; round < 40; round++) {
      let bad = null;
      for (const ln of links) {
        const [uu, uq] = ln.up, [lu, lq] = ln.lo;
        const both = uu.v.exits.B[uq.i].filter((x) => lu.v.exits.T[lq.i].includes(x));
        if (!both.length) { bad = ln; break; }
        ln.col = pick(r, both);
      }
      if (!bad) return { links };
      const u = r() < 0.5 ? bad.up[0] : bad.lo[0];
      u.v = pickFor(u);
    }
    return '사다리 자리가 맞는 조각을 못 찾았어요';
  }

  // ---------- 7. 붙이기 ----------
  const AIRLIKE = ' o!*@J%^';
  function assemble(r, L, P, ch) {
    const g = Array.from({ length: H }, () => Array(W).fill('#'));
    const set = (x, y, c) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) g[y][x] = c; };
    const rooms = [], zones = [], signs = {}, links = [], cand = { gem: [], big: [], jar: [], rock: [], air: [] }, fixed = { gems: [] };
    let letter = 0; const LETTERS = 'abcdefghijklmnpqrstuwxyz';
    for (const u of P.units) {
      const v = u.v, ox = u.c0 * CW, oy = u.r0 * CH;
      const local = {};
      for (let y = 0; y < v.h * CH; y++) for (let x = 0; x < v.w * CW; x++) {
        let c = v.rows[y][x];
        if (c >= 'a' && c <= 'z' && c !== 'o' && c !== 'v') { if (!(c in local)) { local[c] = LETTERS[letter++ % LETTERS.length]; signs[local[c]] = v.signs[c] || ''; } c = local[c]; }
        g[oy + y][ox + x] = c;
      }
      for (const rm of v.rooms) { const q = Object.assign({}, rm, { x0: rm.x0 + ox, x1: rm.x1 + ox, y0: rm.y0 + oy, y1: rm.y1 + oy }); if (rm.bot) { const b = q.bot = Object.assign({}, rm.bot); for (const k of ['edge', 'lowX', 'wall']) if (k in b) b[k] += ox; for (const k of ['top', 'low', 'bottom']) if (k in b) b[k] += oy; if (b.out) b.out = [b.out[0] + ox, b.out[1] + oy]; if (b.mine) b.mine = b.mine.map((m) => m + ox); } rooms.push(q); }
      for (const z of v.zones) zones.push(Object.assign({}, z, { x0: z.x0 + ox, x1: z.x1 + ox, y0: z.y0 + oy, y1: z.y1 + oy }));
      // 쓰지 않는 옆 출입구는 막음
      for (const q of u.cells) {
        const bx = ox + q.i * CW, by = oy + q.j * CH;
        if (q.i === 0 && v.exits.L[q.j] && !q.need.has('L')) for (const y of [6, 7, 8]) g[by + y][bx] = '#';
        if (q.i === v.w - 1 && v.exits.R[q.j] && !q.need.has('R')) for (const y of [6, 7, 8]) g[by + y][bx + CW - 1] = '#';
      }
    }
    // 사다리: 위 칸 바닥의 v부터 아래 칸 바닥까지
    for (const ln of ch.links) {
      const [, uq] = ln.up, x = uq.c * CW + ln.col;
      g[uq.r * CH + CH - 1][x] = 'H';
      let y = (uq.r + 1) * CH; g[y][x] = 'H';
      while (y + 1 < H && AIRLIKE.includes(g[y + 1][x])) { y++; g[y][x] = 'H'; }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === '^' || g[y][x] === 'v') g[y][x] = '#';
    // 잠긴 쇠창살 · 열쇠 이음
    const keyAt = [];
    P.keys.forEach((kq, i) => { // 열쇠 수정이 있는 조각에서 K 자리
      const u = kq.kind === 'pit' ? P.pathUnit.get(kq.k) : P.units.find((x) => x.role === 'gas');
      const ox = u.c0 * CW, oy = u.r0 * CH; let pos = null;
      for (let y = 0; y < u.v.h * CH && !pos; y++) for (let x = 0; x < u.v.w * CW; x++) if (u.v.rows[y][x] === 'K') { pos = [ox + x, oy + y]; break; }
      keyAt[i] = pos;
    });
    for (const gt of P.gates) {
      const a = P.path[gt.k], b = P.path[gt.k + 1], x = b.c > a.c ? b.c * CW : b.c * CW + CW - 1, y0 = b.r * CH;
      for (const y of [6, 7, 8]) g[y0 + y][x] = 'L';
      if (keyAt[gt.key]) links.push({ from: keyAt[gt.key], to: [x, y0 + 7] });
    }
    // 안내판이 옆 조각의 안내판과 겹치면 덜 중요한 쪽을 뺌 (큰 화면은 긴 글을 8.6m 너비로 나눠 그림)
    {
      const RANK = { shaft: 0, gap: 0, pit: 0, gas: 1, vault: 2, end: 3, start: 4, path: 5, nook: 6 };
      const list = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const ch = g[y][x]; if (!(ch in signs)) continue;
        const u = P.owner.get(Math.floor(x / CW) + ',' + Math.floor(y / CH)), len = signs[ch].length * 0.3;
        list.push({ x: x + 0.5, y: y + 0.5, ch, w: Math.min(8.6, len) + 0.46, h: 0.58 + (Math.ceil(len / 8.6) - 1) * 0.4, rank: u ? (RANK[u.role] ?? 5) : 5 });
      }
      list.sort((a, b) => a.rank - b.rank || a.y - b.y || a.x - b.x);
      const kept = [];
      for (const sg of list) {
        if (kept.some((k) => Math.abs(k.x - sg.x) < (k.w + sg.w) / 2 + 0.3 && Math.abs(k.y - sg.y) < (k.h + sg.h) / 2 + 0.2)) g[Math.floor(sg.y)][Math.floor(sg.x)] = ' ';
        else kept.push(sg);
      }
    }
    // 열쇠가 없는 K는 지움 (쓰지 않는 구덩이 조각 등)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === 'K' && !keyAt.some((p) => p && p[0] === x && p[1] === y)) g[y][x] = ' ';
    // 후보 모으기
    const roleAt = (x, y) => { const u = P.owner.get(Math.floor(x / CW) + ',' + Math.floor(y / CH)); return u ? u.role : ''; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = g[y][x], role = roleAt(x, y);
      if (c === '*' || c === '@') { if (role === 'vault') fixed.gems.push([x, y, c]); else (c === '@' ? cand.big : cand.gem).push({ x, y, side: !['path', 'start', 'end', 'pit'].includes(role) }); g[y][x] = ' '; }
      else if (c === 'J') { cand.jar.push({ x, y }); g[y][x] = ' '; }
      else if (c === '!') { cand.rock.push({ x, y }); g[y][x] = ' '; }
      else if (c === 'o') { cand.air.push({ x, y }); g[y][x] = ' '; }
      else if (c === '%') g[y][x] = r() < 0.5 ? '#' : ' ';
    }
    // 보석: 보물방 것은 그대로, 나머지는 옆방 쪽을 먼저 (모두 7개)
    for (const [x, y, c] of fixed.gems) g[y][x] = c;
    let left = NC.gems - fixed.gems.length;
    const gemPool = shuffle(r, cand.gem.slice()).sort((a, b) => (b.side ? 1 : 0) - (a.side ? 1 : 0));
    for (const q of gemPool) { if (left <= 0) break; g[q.y][q.x] = '*'; left--; }
    for (const q of shuffle(r, cand.jar.slice()).slice(0, NC.jars)) g[q.y][q.x] = 'J';
    // 낙석 자리: 밧줄 방 안은 뺌 (묶여 버티는 동안은 피할 수 없어서)
    const inRope = (x, y) => rooms.some((rm) => x + 0.5 >= rm.x0 - 1 && x + 0.5 <= rm.x1 + 1 && y >= rm.y0 - 1 && y <= rm.y1);
    for (const q of cand.rock) if (!inRope(q.x, q.y) && r() < NC.rockKeep) g[q.y][q.x] = '!';
    // 숨 가쁜 줄
    if (P.thinRow >= 0) zones.push({ kind: 'thin', name: '숨 가쁜 구역', x0: 1, y0: P.thinRow * CH + 0.3, x1: W - 1, y1: P.thinRow * CH + CH - 0.6 });
    // 바깥 테두리는 바위
    for (let x = 0; x < W; x++) { g[0][x] = '#'; g[H - 1][x] = '#'; }
    for (let y = 0; y < H; y++) { g[y][0] = '#'; g[y][W - 1] = '#'; }
    return { grid: g, rooms, zones, signs, links, cand, gemShort: left };
  }


  // ---------- (7단계) 도구 지형 ----------
  // 붙인 동굴(A)의 사본에 도구 지형을 넣어 돌려줌: { grid, zones, signs, info }. 검사에 걸리면 generate가 도구 지형 없는 동굴을 씀
  function toolTerrain(r, P, A) {
    const g = A.grid.map((row) => row.slice()), zones = A.zones.slice(), signs = Object.assign({}, A.signs);
    const info = { hatch: 0, gasHatch: 0, sealed: 0, deepNook: 0, hidden: 0, hiddenGems: 0, big: 0, gully: 0 };
    const roleOf = (c, rr) => { const u = P.owner.get(c + ',' + rr); return u ? u.role : ''; };
    const kOf = new Map(); P.path.forEach((p, k) => kOf.set(p.c + ',' + p.r, k));
    const PATHY = ['path', 'start', 'end'];
    const used = new Set(); // 이미 쓴 열 (칸마다)
    // 칸의 x열에서 맨 아래 바위 덩어리의 윗면 (디디는 바닥). 그 위 두 칸이 비어 있어야
    const floorTop = (x, top) => {
      let y = top + CH - 1; if (g[y][x] !== '#') return -1;
      while (y - 1 > top && g[y - 1][x] === '#') y--;
      return y - 1 > top && g[y - 1][x] === ' ' && g[y - 2][x] === ' ' ? y : -1;
    };
    // F줄(바닥)부터 아래로: 바위 rock줄 → 빈칸 → 디딜 바닥. 조건이 맞으면 { rock, air, land }
    const shaft = (x, F, minRock, maxRock, yLimit) => {
      let y = F; while (y < H - 1 && g[y][x] === '#') y++;
      const rock = y - F; if (rock < minRock || rock > maxRock) return null;
      const air = y; while (y < H - 1 && (g[y][x] === ' ' || g[y][x] === '!')) y++; // (사다리 자리의 낙석 자리는 뺌)
      if (y - air < 2 || y >= yLimit || (g[y][x] !== '#' && g[y][x] !== '=')) return null;
      for (let k = air; k < y; k++) if (g[k][x - 1] === 'H' || g[k][x + 1] === 'H') return null; // (사다리 옆 사다리는 헷갈림)
      return { rock, air, land: y };
    };
    const floorSide = (x, F) => g[F][x - 1] === '#' && g[F][x + 1] === '#' && g[F - 1][x - 1] !== 'H' && g[F - 1][x + 1] !== 'H';
    const freeLetter = () => { for (const ch of 'abcdefghijklmnpqrstuwxyz') if (!(ch in signs)) return ch; return null; };
    const signNear = (x, y, text) => { // 안내판 (가까이에 다른 안내판이 없을 때만)
      for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (g[yy][xx] in signs && Math.abs(xx - x) < 6 && Math.abs(yy - y) < 3) return;
      const ch = freeLetter(); if (!ch || g[y][x] !== ' ') return;
      signs[ch] = text; g[y][x] = ch;
    };
    // 1. 지름길 (위아래로 붙은 두 길 칸인데 길로는 3칸 넘게 돌아가는 곳. 동굴마다 둘까지)
    //    곡괭이: 바닥 뚜껑 (금 간 바위, 밑은 사다리) · 산소 주머니: 짙은 독가스 굴 (뚫린 사다리 굴. 사다리 둘레와 내려선 자리까지 짙은 독가스)
    const hc = [];
    P.path.forEach((a, k1) => {
      const k2 = kOf.get(a.c + ',' + (a.r + 1));
      if (k2 == null || k2 - k1 < 3 || !P.bypassOk(k1, k2) || !PATHY.includes(roleOf(a.c, a.r)) || !PATHY.includes(roleOf(a.c, a.r + 1))) return;
      hc.push({ c: a.c, r: a.r });
    });
    for (const h of shuffle(r, hc)) {
      if (info.hatch + info.gasHatch >= NC.hatch) break;
      for (const x of shuffle(r, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => h.c * CW + i))) {
        if (used.has(x) || used.has(x - 1) || used.has(x + 1)) continue;
        const F = floorTop(x, h.r * CH); if (F < 0 || !floorSide(x, F)) continue;
        const s = shaft(x, F, 1, 4, (h.r + 2) * CH); if (!s || s.air < (h.r + 1) * CH) continue;
        if (!info.gasHatch && r() < NC.gasHatchP) { // 산소 주머니: 짙은 독가스 굴 (숨 한 번(DEEP_RATE)으로는 다 못 내려감)
          for (let y = F; y < s.land; y++) g[y][x] = 'H';
          zones.push({ kind: 'deep', name: '짙은 독가스', x0: x - 0.1, x1: x + 1.1, y0: F + 0.6, y1: s.land - 1.5 }); // (사다리 칸만. 위 · 아래 바닥을 지나가는 길은 안 막음)
          signNear(x + (x % CW < 5 ? 2 : -2), F - 2, '짙은 독가스 굴: 산소 주머니로 숨 쉬며 내려가요');
          info.gasHatch++;
        } else {
          const hid = r() < NC.hiddenHatchP;
          g[F][x] = hid ? 'Q' : 'X'; for (let y = F + 1; y < s.land; y++) g[y][x] = 'H';
          info.hatch++; if (hid) info.hidden++;
        }
        used.add(x);
        break;
      }
    }
    // 3. 곡괭이: 막힌 막다른 굴 (입구를 금 간 바위로). 숨은 입구면 안의 보석 하나를 큰 보석으로 (큰 등불 + 곡괭이 + 둘이 캠)
    let sealedCell = null, deepCell = null;
    if (r() < NC.sealP) for (const u of shuffle(r, P.units.filter((x) => x.role === 'nook'))) {
      const d = u.attach.d, q = u.cells[0], ox = q.c * CW, oy = q.r * CH, hid = r() < NC.hiddenSealP, ch = hid ? 'Q' : 'X';
      let cells = [];
      if (d === 'L' || d === 'R') { const x = d === 'R' ? ox : ox + CW - 1; cells = [6, 7, 8].map((y) => [x, oy + y]); if (g[oy + 9][x] !== '#' || cells.some(([cx, cy]) => g[cy][cx] !== ' ')) continue; }
      else if (d === 'T') { const y = oy + CH - 1; for (let x = ox + 1; x < ox + CW - 1; x++) if (g[y][x] === 'H') cells = [[x, y]]; if (!cells.length) continue; }
      else continue;
      for (const [cx, cy] of cells) g[cy][cx] = ch;
      info.sealed++; if (hid) info.hidden++; sealedCell = q;
      if (hid) { // 안의 보석 하나를 큰 보석으로
        const gems = []; for (let y = oy; y < oy + CH; y++) for (let x = ox; x < ox + CW; x++) if (g[y][x] === '*') gems.push([x, y]);
        if (gems.length) { const [gx, gy] = pick(r, gems); g[gy][gx] = '@'; info.big++; }
      }
      break;
    }
    // 3-2. 산소 주머니: 짙은 독가스가 찬 막다른 굴 (안의 보석은 산소 주머니로 숨 쉬며 캠)
    if (r() < NC.deepNookP) for (const u of shuffle(r, P.units.filter((x) => x.role === 'nook'))) {
      const q = u.cells[0]; if (sealedCell && sealedCell.c === q.c && sealedCell.r === q.r) continue;
      const ox = q.c * CW, oy = q.r * CH;
      let gems = 0; for (let y = oy; y < oy + CH; y++) for (let x = ox; x < ox + CW; x++) if (g[y][x] === '*') gems++;
      if (!gems) continue;
      zones.push({ kind: 'deep', name: '짙은 독가스', x0: ox + 1, x1: ox + CW - 1, y0: oy + 1, y1: oy + CH - 0.5 });
      signNear(ox + (u.attach.d === 'R' ? -2 : u.attach.d === 'L' ? CW + 1 : 4), oy + (u.attach.d === 'T' ? CH + 3 : 5), '짙은 독가스 굴: 산소 주머니가 있어야 들어가요');
      deepCell = q; info.deepNook = 1;
      break;
    }
    // 4. 큰 등불: 숨은 보석 1~2개 (보물방 · 막힌 굴 밖의 작은 보석 가운데)
    {
      const gems = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (g[y][x] !== '*') continue;
        const cc = Math.floor(x / CW), cr = Math.floor(y / CH);
        if (roleOf(cc, cr) === 'vault' || (sealedCell && sealedCell.c === cc && sealedCell.r === cr) || (deepCell && deepCell.c === cc && deepCell.r === cr)) continue;
        gems.push([x, y]);
      }
      const n = Math.min(gems.length, r() < 0.35 ? 2 * NC.hiddenGems : NC.hiddenGems);
      for (const [x, y] of shuffle(r, gems).slice(0, n)) { g[y][x] = '&'; info.hiddenGems++; }
    }
    // 5. 방패: 낙석 골짜기 (옆으로 지나가는 길 칸 하나. 숨 가쁜 줄 · 출발 · 승강기 칸은 뺌)
    //    (8단계) 용암 틈 Y · 무너지는 바닥 C · 용암 $가 있는 칸도 뺌: 불기둥 · 꺼진 바닥을 피하는 자리에 돌까지 떨어지면 피할 데가 없음
    //    금 간 바위 X · Q가 있는 칸도 뺌: 곡괭이로 쪼는 동안 돌이 자꾸 떨어지면 피하느라 못 부숨 (옆 칸 막다른 굴 입구가 칸 끝에 붙은 것까지 보려고 좌우 한 줄 더)
    const hazCell = (a) => { for (let y = a.r * CH; y < (a.r + 1) * CH; y++) for (let x = Math.max(0, a.c * CW - 1); x <= Math.min(W - 1, (a.c + 1) * CW); x++) if ('YC$XQ'.includes(g[y][x])) return true; return false; };
    if (r() < NC.gullyP) {
      const cand = P.path.filter((a, k) => roleOf(a.c, a.r) === 'path' && a.r !== P.thinRow && (a.in === 'L' || a.in === 'R' || a.out === 'L' || a.out === 'R') && !hazCell(a));
      if (cand.length) {
        const a = pick(r, cand), ox = a.c * CW, oy = a.r * CH;
        zones.push({ kind: 'fall', name: '낙석 골짜기', x0: ox + 0.5, x1: ox + CW - 0.5, y0: oy + 0.5, y1: oy + CH - 0.4 });
        for (let y = oy; y < oy + CH; y++) for (let x = ox; x < ox + CW; x++) if (g[y][x] === '!') g[y][x] = ' '; // (낙석 자리는 겹치지 않게 뺌)
        info.gully = 1;
      }
    }
    return { grid: g, zones, signs, info };
  }

  const toSrc = (A, seed, name) => ({ name, floor: 1, seed, rows: A.grid.map((r) => r.join('')), rooms: A.rooms, zones: A.zones, signs: A.signs, links: A.links });

  // ---------- 9. 산소 구역 ----------
  // 봇 길(칸 단위)을 따라 사람 걸음으로 산소를 셈. 모자라기 전에, 그리고 독가스에 들어가기 전에 길 위에 산소 구역(O)을 둠
  function placeAir(src, pl, cand) {
    const c = pl.board.c, path = pl.path, rows = src.rows.map((r) => r.split(''));
    const zoneRate = (x, y) => S.zoneRate(S.zoneAt(c, x + 0.5, y - 0.45));
    const inRoom = (x, y) => c.rooms.some((rm) => x + 0.5 >= rm.x0 && x + 0.5 <= rm.x1 && y - 0.45 >= rm.y0 && y - 0.45 <= rm.y1);
    const airs = [];
    const okSpot = (n) => !n.cl && zoneRate(n.x, n.y) < S.P.GAS_RATE && !inRoom(n.x, n.y) && rows[n.y - 1] && rows[n.y - 1][n.x] === ' ' && !airs.some((a) => Math.abs(a.x - n.x) < 6 && Math.abs(a.y - n.y) < 3);
    const covers = (a, n) => Math.abs(n.x + 0.5 - (a.x + 0.5)) <= S.P.AIR_W / 2 && n.y <= a.y + 0.4 && n.y >= a.y - S.P.AIR_H;
    let o2 = S.P.O2_MAX, since = 0;
    const cost = (k) => { const h = path[k].how; if (!h) return 0; if (h.kind === 'room') return Plan.COST[h.pit ? 'pit' : 'shaft']; return Plan.COST[h.kind] || 0.3; };
    for (let k = 1; k < path.length; k++) {
      const n = path[k], rate = zoneRate(n.x, n.y), use = cost(k) * AC.human * rate;
      // 독가스에 처음 들어가는 곳: 바로 앞에서 가득 채워야 함
      const gasIn = rate >= S.P.GAS_RATE && zoneRate(path[k - 1].x, path[k - 1].y) < S.P.GAS_RATE;
      if ((gasIn && o2 < AC.full * S.P.O2_MAX) || o2 - use < AC.low) {
        let best = -1;
        for (let q = k - 1; q > since; q--) if (okSpot(path[q])) { best = q; break; }
        if (best < 0) for (let q = k - 1; q > since; q--) if (!path[q].cl && rows[path[q].y - 1][path[q].x] === ' ') { best = q; break; }
        if (best >= 0) {
          const a = { x: path[best].x, y: path[best].y };
          airs.push(a); rows[a.y - 1][a.x] = 'O';
          // 그 자리부터 다시 셈
          o2 = S.P.O2_MAX; since = best;
          for (let q = best + 1; q < k; q++) { const m = path[q]; if (airs.some((x) => covers(x, m))) o2 = S.P.O2_MAX; else o2 -= cost(q) * AC.human * zoneRate(m.x, m.y); }
        }
      }
      if (airs.some((a) => covers(a, n))) { o2 = S.P.O2_MAX; since = k; } else o2 -= use;
      if (o2 < 0) return { ok: false, why: '산소 구역을 둘 자리가 없어요' };
    }
    src.rows = rows.map((r) => r.join(''));
    return { ok: true, airs };
  }

  // ---------- 동굴 하나 ----------
  // seed: 동굴 번호. pieces: 방 조각 목록 (없으면 pieces/floor1.js). 반환: { ok, src (동굴 지도), route (봇 길), info }
  // (스테이지) opts.prof: 난이도 조절 (위 NC · AC 설명). 없으면 무작위 동굴 그대로
  // (스테이지) prof.hz로 길 조각의 자주 나옴을 바꾼 조각 목록
  function hzPieces(pieces, hz) {
    const mult = (pc) => { const t = pc.rows.join(''); let m = 1; for (const [ch, k] of Object.entries(hz)) if (t.includes(ch)) m *= k; return m; };
    const out = [], byTag = {};
    for (const pc of pieces) {
      const tag = (pc.tags || ['path'])[0];
      if (tag !== 'path') { out.push(pc); continue; } // (옆방 · 밧줄 방 · 출발 · 승강기는 그대로: 출입구 모양이 몇 개 없어서)
      (byTag[tag] = byTag[tag] || []).push([pc, mult(pc)]);
    }
    for (const list of Object.values(byTag)) {
      const keep = list.filter(([, m]) => m > 0);
      for (const [pc, m] of keep.length ? keep : list.map(([p]) => [p, 1])) out.push(m === 1 ? pc : Object.assign({}, pc, { weight: (pc.weight || 1) * m }));
    }
    return out;
  }
  function generate(seed, opts) {
    opts = opts || {};
    const pf = opts.prof || null;
    if (!pf) return make(seed, opts, null);
    if (pf.hz && opts.pieces) opts = Object.assign({}, opts, { pieces: hzPieces(opts.pieces, pf.hz) });
    const was = [GW, GH, NC, AC];
    setDims(pf.gw || 4, pf.gh || 5);
    NC = Object.assign({}, N, pf.tools || {}, { gems: pf.gems != null ? pf.gems : N.gems, jars: pf.jars != null ? pf.jars : N.jars, rockKeep: pf.rockKeep != null ? pf.rockKeep : N.rockKeep });
    AC = Object.assign({}, AIR, pf.air || {});
    try { return make(seed, Object.assign({}, opts, { tools: pf.tools === false ? false : opts.tools, minPath: pf.minPath || opts.minPath, minKeys: (pf.keys || []).length }), pf); }
    finally { setDims(was[0], was[1]); NC = was[2]; AC = was[3]; }
  }
  function make(seed, opts, pf) {
    const pieces = opts.pieces || (typeof require === 'function' ? require('./pieces/floor1.js').pieces : (globalThis.CavePieces || {}).pieces);
    const L = library(pieces), r = rng((seed | 0) * 7919 + 17);
    const fails = {};
    const bump = (k) => { fails[k] = (fails[k] || 0) + 1; };
    for (let t = 0; t < (opts.tries || N.tries); t++) {
      const path = makePath(r);
      if (path.length < (opts.minPath || 9)) { bump('short'); continue; }
      const P = plan(r, path, L, opts);
      if (P.keys.length < (opts.minKeys != null ? opts.minKeys : 2) || (!pf && !P.keys.length)) { bump('keys'); continue; }
      // (스테이지) 정한 밧줄 방 · 옆방 수가 다 들어갔는지 (길 모양 때문에 못 넣었으면 다시)
      if (pf && (P.shafts.length < (pf.shafts | 0) || P.gaps.length < (pf.gaps | 0) || (P.sideGot.vault || 0) < (pf.vault | 0) || (P.sideGot.nook || 0) < (pf.nooks || [0])[0])) { bump('rooms'); continue; }
      const ch = choose(r, L, P.units);
      if (typeof ch === 'string') { bump(ch); continue; }
      const A = assemble(r, L, P, ch);
      if (A.gemShort > 0) { bump('gems'); continue; } // (보석 자리가 7개보다 적음: 옆방이 너무 적은 동굴)
      let src = toSrc(A, seed, opts.name || '수정 동굴 1층');
      let pl = Plan.plan(src);
      if (!pl.ok) { bump(pl.why); if (opts.debug) return { ok: false, src, why: pl.why, P }; continue; }
      if (pl.needRope === false) { bump('rope'); continue; }
      if (pl.needKeys.some((x) => !x)) { bump('keyless'); continue; }
      // (7단계) 도구 지형: 도구 없이 가는 길은 그대로인지, 도구를 다 써도 밧줄 · 열쇠 없이는 못 가는지
      let tools = { hatch: 0, gasHatch: 0, sealed: 0, deepNook: 0, hidden: 0, hiddenGems: 0, big: 0, gully: 0 };
      if (opts.tools !== false) {
        const TT = toolTerrain(r, P, A), srcT = toSrc(Object.assign({}, A, TT), seed, src.name);
        const p0 = Plan.plan(srcT), pT = p0.ok && Plan.plan(srcT, { pick: true, hidden: true, bag: true });
        if (p0.ok && pT.ok && pT.needRope !== false && pT.needKeys.every((x) => x)) { src = srcT; pl = p0; tools = TT.info; }
        else bump('tools');
      }
      const air = placeAir(src, pl, A.cand);
      if (!air.ok) { bump('air'); continue; }
      pl = Plan.plan(src);
      if (!pl.ok) { bump('air2'); continue; }
      const info = { tries: t + 1, path: path.map((p) => [p.c, p.r]), pieces: P.units.map((u) => ({ id: u.v.id, flip: u.v.flip, role: u.role, c: u.c0, r: u.r0 })), shafts: P.shafts.length, gaps: P.gaps.length, keys: P.keys.map((k) => k.kind), thinRow: P.thinRow, airs: air.airs.length, cost: pl.cost, tools, fails,
        sides: Object.assign({}, P.sideGot), grid: [GW, GH] };
      const br = botRoutes(src, pl, { pick: tools.hatch || tools.sealed, bag: tools.gasHatch });
      src.route = pl.route;
      if (br.costPick != null) info.costPick = br.costPick;
      if (br.costBag != null) info.costBag = br.costBag;
      if (Object.keys(br.routes).length) src.routes = br.routes;
      return { ok: true, src, route: pl.route, routes: br.routes, info };
    }
    return { ok: false, why: '동굴을 못 만들었어요', fails };
  }
  // 봇 길: 도구 없이 가는 길(pl, 없으면 셈) + 도구를 든 봇의 길 (도구로 더 빨리 가는 길이 있을 때만): 곡괭이는 보이는 금 간 바위를 부수고,
  //   산소 주머니는 짙은 독가스 굴뚝으로. (봇 길에 처음부터 넣으면 같은 번호의 동굴 모양은 그대로고 봇 길만 바뀜)
  //   want: { pick, bag } 어느 도구의 길을 셀지. 없으면 지도를 보고 (금 간 바위가 있으면 곡괭이, 짙은 독가스가 있으면 주머니) — 굳힌 스테이지 지도 · 편집 화면에서 고친 지도
  function botRoutes(src, pl, want) {
    pl = pl || Plan.plan(src);
    if (!pl.ok) return { ok: false, why: pl.why, routes: {} };
    if (!want) { const txt = src.rows.join(''); want = { pick: /[XQ]/.test(txt), bag: (src.zones || []).some((z) => z.kind === 'deep') }; }
    const out = { ok: true, route: pl.route, cost: pl.cost, routes: {}, needRope: pl.needRope, needKeys: pl.needKeys };
    //   (곡괭이는 길이 같아도 막힌 방의 보석을 캐러 들르는 곁길이 생기면 그 길)
    if (want.pick) { const q = Plan.plan(src, { pick: true }); if (q.ok && (q.cost < pl.cost - 0.5 || q.route.some((op) => op[0] === 'dig'))) { out.routes.pick = q.route; out.costPick = q.cost; } }
    if (want.bag) { const q = Plan.plan(src, { bag: true }); if (q.ok && q.cost < pl.cost - 0.5) { out.routes.bag = q.route; out.costBag = q.cost; } }
    return out;
  }

  // ---------- 조각 하나 검사 (편집 화면 · 시험) ----------
  // 조각을 둘레 한 칸씩 더 큰 틀 가운데에 놓고, 출입구마다 짧은 굴(출발 · 승강기)을 붙여서 길 찾기로 가 봄.
  // 반환: [{ flip, from, to, ok, why, src }]. 밧줄 방은 밧줄 없이는 못 가는지도, 열쇠 방은 열쇠까지 가는지도 봄
  function frame(v, from, to) {
    const FW = (v.w + 2) * CW, FH = (v.h + 2) * CH, g = Array.from({ length: FH }, () => Array(FW).fill('#'));
    const ox = CW, oy = CH;
    for (let y = 0; y < v.h * CH; y++) for (let x = 0; x < v.w * CW; x++) g[oy + y][ox + x] = v.rows[y][x];
    const used = [from, to].filter(Boolean);
    // 짧은 굴: 옆이면 가로 굴, 위면 사다리가 내려오는 방, 아래면 사다리로 내려가는 방
    const stub = (e, role) => {
      const d = e.d, i = e.i;
      if (d === 'L' || d === 'R') {
        const cx = d === 'L' ? 0 : (v.w + 1) * CW, cy = (1 + i) * CH;
        for (let y = 6; y <= 8; y++) for (let x = 0; x < CW; x++) g[cy + y][cx + x] = ' ';
        if (d === 'L') for (let y = 6; y <= 8; y++) g[cy + y][cx] = '#'; else for (let y = 6; y <= 8; y++) g[cy + y][cx + CW - 1] = '#';
        if (role === 'S') g[cy + 8][cx + (d === 'L' ? 3 : 6)] = 'S'; else for (let x = 2; x <= 7; x++) g[cy + 8][cx + x] = 'E';
      } else {
        const cx = (1 + i) * CW, X = cx + e.col;
        if (d === 'T') {
          for (let y = 5; y <= 8; y++) for (let x = 1; x < CW - 1; x++) g[y][cx + x] = ' ';
          g[9][X] = 'H'; let y = CH; g[y][X] = 'H'; while (y + 1 < FH && AIRLIKE.includes(g[y + 1][X])) { y++; g[y][X] = 'H'; }
          if (role === 'S') g[8][X === cx + 2 ? cx + 4 : cx + 2] = 'S'; else for (let x = 1; x <= 8; x++) if (cx + x !== X) g[8][cx + x] = 'E';
        } else {
          const cy = (v.h + 1) * CH;
          for (let y = 1; y <= 8; y++) for (let x = 1; x < CW - 1; x++) g[cy + y][cx + x] = ' ';
          g[cy - 1][X] = 'H'; for (let y = cy; y <= cy + 8; y++) g[y][X] = 'H';
          if (role === 'E') { for (let x = 1; x <= 8; x++) if (cx + x !== X && Math.abs(cx + x - X) > 1) g[cy + 8][cx + x] = 'E'; } else g[cy + 8][X === cx + 2 ? cx + 4 : cx + 2] = 'S';
        }
      }
    };
    if (from) stub(from, 'S'); if (to) stub(to, 'E');
    // 쓰지 않는 출입구는 막고, 후보는 지움
    for (let j = 0; j < v.h; j++) {
      if (v.exits.L[j] && !used.some((e) => e.d === 'L' && e.i === j)) for (const y of [6, 7, 8]) g[oy + j * CH + y][ox] = '#';
      if (v.exits.R[j] && !used.some((e) => e.d === 'R' && e.i === j)) for (const y of [6, 7, 8]) g[oy + j * CH + y][ox + v.w * CW - 1] = '#';
    }
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const c = g[y][x]; if (c === '^' || c === 'v') g[y][x] = '#'; else if ('o!*@J%&'.includes(c)) g[y][x] = c === '%' ? '#' : ' '; }
    const rooms = v.rooms.map((rm) => { const q = Object.assign({}, rm, { x0: rm.x0 + ox, x1: rm.x1 + ox, y0: rm.y0 + oy, y1: rm.y1 + oy }); if (rm.bot) { const b = q.bot = Object.assign({}, rm.bot); for (const k of ['edge', 'lowX', 'wall']) if (k in b) b[k] += ox; for (const k of ['top', 'low', 'bottom']) if (k in b) b[k] += oy; if (b.out) b.out = [b.out[0] + ox, b.out[1] + oy]; if (b.mine) b.mine = b.mine.map((m) => m + ox); } return q; });
    const zones = v.zones.map((z) => Object.assign({}, z, { x0: z.x0 + ox, x1: z.x1 + ox, y0: z.y0 + oy, y1: z.y1 + oy }));
    return { name: '조각 시험: ' + v.name, rows: g.map((r) => r.join('')), rooms, zones, signs: v.signs };
  }
  function exitList(v) {
    const out = [];
    for (let j = 0; j < v.h; j++) { if (v.exits.L[j]) out.push({ d: 'L', i: j }); if (v.exits.R[j]) out.push({ d: 'R', i: j }); }
    for (let i = 0; i < v.w; i++) { for (const col of v.exits.T[i]) out.push({ d: 'T', i, col }); for (const col of v.exits.B[i]) out.push({ d: 'B', i, col }); }
    return out;
  }
  const exName = (e) => e.d + e.i + (e.col != null ? '@' + e.col : '');
  function checkPiece(pc) {
    const res = [];
    let vs; try { vs = variants(pc); } catch (e) { return [{ ok: false, why: e.message }]; }
    for (const v of vs.slice(0, 1)) { // (뒤집은 것은 같은 모양이라 한 번만)
      const ex = exitList(v), tags = v.tags;
      const flowOk = (a, b) => !v.flow || (v.flow.in.includes(a.d + a.i) && v.flow.out.includes(b.d + b.i));
      if (tags.some((t) => ['gas', 'vault', 'nook'].includes(t))) { // 옆방: 출입구에서 들어가 열쇠 · 보석 · 발판까지
        for (const a of ex) {
          const src = frame(v, a, null), B = Plan.board(src), st = Plan.starts(B);
          const keyGoal = (x, y, cl, mask) => mask !== 0;
          let ok = true, why = '';
          if (tags.includes('gas')) { const r = Plan.search(B, st, keyGoal); if (!r) { ok = false; why = '열쇠 수정까지 못 가요'; } }
          if (tags.includes('vault')) { const plates = B.c.plates.length; if (plates < 2) { ok = false; why = '발판이 둘 있어야 해요'; } const r = Plan.reachable(src, st, { plates: true }); if (!B.c.gems.every((g) => r.nodes().some((n) => S.reach({ x: n.x + 0.5, y: n.y }, g)))) { ok = false; why = '보석까지 못 가요'; } }
          res.push({ flip: v.flip, from: exName(a), to: '-', ok, why, src });
        }
        continue;
      }
      for (const a of ex) for (const b of ex) {
        if (a === b || (a.d === b.d && a.i === b.i)) continue;
        if (!flowOk(a, b)) continue;
        if (a.d === 'B' || b.d === 'T') continue; // (길은 아래로만 내려감)
        const src = frame(v, a, b), pl = Plan.plan(src);
        let ok = pl.ok, why = pl.why || '';
        if (ok && tags.some((t) => t === 'shaft' || t === 'gap') && pl.needRope === false) { ok = false; why = '밧줄 없이도 건너가져요'; }
        if (ok && tags.includes('pit')) { const B = Plan.board(src); if (!Plan.search(B, Plan.starts(B), (x, y, cl, mask) => mask !== 0)) { ok = false; why = '구덩이 열쇠를 못 가져와요'; } }
        res.push({ flip: v.flip, from: exName(a), to: exName(b), ok, why, src, route: pl.route });
      }
    }
    return res;
  }

  // 동굴 번호 새로 뽑기 (1 ~ 999999)
  const newSeed = () => 1 + Math.floor(Math.random() * 999999);

  return { generate, botRoutes, library, variants, makePath, newSeed, checkPiece, frame, exitList, toolTerrain, GW, GH, CW, CH, W, H, N, AIR, rng };
});
