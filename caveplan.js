// 동굴 길 찾기 (6단계). 글자 지도(동굴 src)를 읽어 탐험가가 실제로 갈 수 있는 길을 칸 단위로 찾아요.
// 쓰는 곳: 무작위 동굴을 만들 때의 자동 검사(cavegen.js), 봇 길 만들기(pilot.js가 그대로 따라감), 방 조각 편집 화면의 검사.
//
// 갈 수 있다고 보는 움직임 (길잡이 봇이 실제로 할 수 있는 것만. 숫자는 sim.js와 같은 규칙):
//   걷기 (머리 위 한 칸이 비어 있어야), 1m 턱 뛰어오르기 (바위 턱만. 발판은 못 올라감), 2m까지 내려서기 (3m부터 기절),
//   같은 높이의 틈 1~3칸 뛰어 건너기, 사다리 오르내리기 (꼭대기 · 바닥 · 중간에 옆 바닥으로 내려서기),
//   밧줄 방 (rooms의 bot 자리: 위 바닥 → 나가는 자리. 구덩이는 들어갔다 나오며 열쇠 수정을 가져옴)
// 잠긴 쇠창살은 딸린 열쇠 수정을 가진 뒤에만, 둘이 누르는 문은 길에서는 닫힌 것으로 봄 (보물방은 덤이라 따로 찾음).
// 내려서기는 몸이 앞으로 날아가는 것까지 셈: 다음 두 칸 중 어디에 떨어져도 2m 안이어야 함.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sim.js'));
  else root.CavePlan = factory(root.CaveSim);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S) {
  'use strict';
  const T = S.T;
  const MAX_DROP = 2;          // 이 높이까지만 내려섬 (STUN_FALL 3m부터 기절)
  const SOFT_DROP = 7;         // (8단계 2층) 물(호수)로는 이만큼 높이에서도 뛰어내림 (물이 받아 줘서 안 다침)
  const COST = { crumble: 2, walk: 0.2, step: 0.45, drop: 0.35, gap: 0.6, grab: 0.15, climb: 0.34, top: 0.3, side: 0.25, shaft: 22, gap_room: 22, pit: 26, dig: 2.1 }; // dig: 곡괭이로 금 간 바위를 부수는 데 (7단계)

  // 동굴 하나의 길 찾기 판. mask: 가진 열쇠 수정 (비트), plates: 둘이 누르는 문을 열린 것으로 볼지
  // src: 글자 지도, 또는 이미 읽은 동굴(sim.js parseCave, 봇이 게임 중에 쓸 때). isOpen(문 번호): 지금 열려 있는 문 (게임 중)
  // (7단계 도구) tools.dig(덩어리 번호): 곡괭이로 부술 수 있다고 볼 금 간 바위 (부순 뒤 모양으로 보고, 지나가는 움직임에 COST.dig를 더함)
  //              tools.bag: 산소 주머니가 있음 (없으면 짙은 독가스 안으로는 안 감)
  function board(src, isOpen, tools) {
    const c = src && src.tiles ? src : S.parseCave(src), W = c.w, H = c.h;
    const doorAt = new Int16Array(W * H).fill(-1);
    c.doors.forEach((d, i) => { for (const k of d.cells) doorAt[k] = i; });
    const dig = tools && tools.dig && c.cracks && c.cracks.length ? tools.dig : null;
    const raw = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.ROCK : c.tiles[y * W + x]);
    // 부술 수 있는 금 간 바위 덩어리 (지금 바위인 칸만). 없으면 -1
    const digAt = (x, y) => { if (!dig || raw(x, y) !== T.ROCK) return -1; const g = c.crackAt[y * W + x]; return g >= 0 && dig(g, c) ? g : -1; };
    const tile = !dig ? raw : (x, y) => (digAt(x, y) >= 0 ? c.crackAfter[y * W + x] : raw(x, y));
    // 짙은 독가스 칸 (노드 자리: 몸 가운데 높이로 봄). 산소 주머니가 없으면 안 들어감
    //   (isDeep: 짙은 독가스 칸인지. 봇 길에 ['deep', 드는 산소]를 넣을 때 씀)
    let deep = null;
    if (c.zones.some((z) => z.kind === 'deep')) { deep = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (S.zoneAt(c, x + 0.5, y - 0.45) === 3) deep[y * W + x] = 1; }
    const isDeep = (x, y) => !!deep && x >= 0 && y >= 0 && x < W && y < H && deep[y * W + x] === 1;
    const deepAt = tools && tools.bag ? () => false : isDeep;
    // 문이 막는지: 잠긴 쇠창살은 딸린 열쇠를 모두 가졌으면 열림. 둘이 누르는 문은 plates일 때만 열림
    const doorShut = (i, mask, plates) => { const d = c.doors[i]; if (isOpen && isOpen(i)) return false; if (d.lock) return !d.keys.length || d.keys.some((k) => !(mask >> k & 1)); return !plates; };
    const solid = (x, y, mask, plates) => { const t = tile(x, y); if (t === T.ROCK) return true; if (t === T.DOOR) return doorShut(doorAt[y * W + x], mask, plates); return false; };
    const thin = (x, y) => { const t = tile(x, y); return t === T.PLANK || (t === T.LADDER && tile(x, y - 1) !== T.LADDER); };
    const stand = (x, y, m, pl) => solid(x, y, m, pl) || thin(x, y);
    const ladder = (x, y) => tile(x, y) === T.LADDER;
    return { c, W, H, tile, solid, thin, stand, ladder, doorAt, digAt: dig ? digAt : null, deepAt, isDeep };
  }
  // 움직임 하나가 부숴야 하는 금 간 바위 덩어리 (몸이 지나가는 칸으로 봄). 없으면 -1
  function digOf(B, x, y, mv) {
    const at = (xx, yy) => B.digAt(xx, yy);
    let g = -1;
    if (mv.kind === 'step') { g = at(mv.x, mv.y - 1); if (g < 0) g = at(x, mv.y - 1); }
    else if (mv.kind === 'drop') { for (let yy = y - 1; yy <= mv.y - 1 && g < 0; yy++) g = at(mv.x, yy); }
    else if (mv.kind === 'gap') { for (let xx = x + mv.d; xx !== mv.x + mv.d && g < 0; xx += mv.d) { g = at(xx, y - 1); if (g < 0) g = at(xx, y - 2); } }
    else g = at(mv.x, mv.y - 1);
    return g;
  }

  // 칸 하나에서 갈 수 있는 곳들. 노드: (x, y, 사다리 여부). y는 발 높이 (그 칸 윗면)
  // 반환: [{ x, y, cl, kind, cost, d }]
  function moves(B, x, y, cl, mask, plates) {
    const out = [], { solid, stand, ladder } = B;
    const S_ = (xx, yy) => solid(xx, yy, mask, plates), ST = (xx, yy) => stand(xx, yy, mask, plates);
    const canStand = (xx, yy) => ST(xx, yy) && !S_(xx, yy - 1);
    const stops = (xx, yy, d) => canStand(xx + d, yy) || S_(xx + d, yy - 1); // 내려선 칸 다음도 디딜 곳이거나 벽
    // (8단계 층별 위험) 용암 웅덩이 칸에는 몸을 두지 않음 · 물 위로는 SOFT_DROP까지 떨어져도 됨 (그 옆 칸도 물이어야: 몸이 더 날아가도 물)
    const hz = B.c.hz, liq = (m, xx, yy) => !!hz && xx >= 0 && yy >= 0 && xx < B.W && yy < B.H && m[yy * B.W + xx] === 1;
    const wet = (xx, yy, d) => !!hz && liq(hz.water, xx, yy - 1) && liq(hz.water, xx + d, yy - 1);
    if (!cl) {
      for (const d of [-1, 1]) {
        const nx = x + d;
        if (canStand(nx, y)) { out.push({ x: nx, y, cl: 0, kind: 'walk', cost: COST.walk, d }); continue; }
        // 1m 턱: 앞이 바위 턱이고 그 위와 내 머리 위 두 칸이 비어 있으면
        // (뛰어오르면 몸이 2m쯤 앞으로 날아감: 올라선 곳이 두 칸 이상이거나 바로 앞이 벽 · 다음 턱이어야 멈출 수 있음)
        if (B.tile(nx, y - 1) === T.ROCK && !S_(nx, y - 2) && !S_(x, y - 2)) { if (stops(nx, y - 1, d)) out.push({ x: nx, y: y - 1, cl: 0, kind: 'step', cost: COST.step, d }); continue; }
        if (S_(nx, y - 1) || S_(nx, y)) continue; // 벽
        // 내려서기: 그 칸에서 처음 디디는 곳. 몸이 한 칸 더 날아가도 안전해야 함
        const land = (xx) => { for (let k = 1; k <= 12; k++) if (ST(xx, y + k)) return k; return 99; };
        const k = land(nx);
        let ok = k <= MAX_DROP || (k <= SOFT_DROP && wet(nx, y + k, d));
        if (ok && !S_(nx + d, y - 1) && !S_(nx + d, y)) { const k2 = ST(nx + d, y) ? 0 : land(nx + d); if ((k2 > MAX_DROP && !(k2 <= SOFT_DROP && wet(nx + d, y + k2, d))) || (hz && liq(hz.lava, nx + d, y + k2 - 1))) ok = false; }
        if (ok && !S_(nx, y + k - 1)) out.push({ x: nx, y: y + k, cl: 0, kind: 'drop', cost: COST.drop + k * 0.1, d });
        // 같은 높이의 틈 (1~3칸) 뛰어 건너기
        for (let g = 1; g <= 3; g++) {
          const gx = x + d * g; if (ST(gx, y) || S_(gx, y - 1) || S_(gx, y - 2) || S_(gx, y)) break;
          const lx = x + d * (g + 1);
          if (canStand(lx, y) && !S_(lx, y - 2) && !S_(x, y - 2)) { if (stops(lx, y, d)) out.push({ x: lx, y, cl: 0, kind: 'gap', cost: COST.gap + g * 0.15, d }); break; }
        }
      }
      if (ladder(x, y - 1)) out.push({ x, y, cl: 1, kind: 'grab', cost: COST.grab, d: 0 });            // 몸 앞의 사다리를 잡음
      if (ladder(x, y) && !ladder(x, y - 1)) out.push({ x, y: y + 1, cl: 1, kind: 'grab', cost: COST.grab, d: 0 }); // 사다리 꼭대기에서 아래로
    } else {
      // 사다리 위 (몸이 (x, y-1) 사다리 칸에 있음)
      if (ladder(x, y - 2)) out.push({ x, y: y - 1, cl: 1, kind: 'climb', cost: COST.climb, d: 0 });
      else if (!S_(x, y - 2)) out.push({ x, y: y - 1, cl: 0, kind: 'top', cost: COST.top, d: 0 }); // 꼭대기에 올라섬
      if (ladder(x, y)) out.push({ x, y: y + 1, cl: 1, kind: 'climb', cost: COST.climb, d: 0 });
      else if (ST(x, y)) out.push({ x, y, cl: 0, kind: 'bottom', cost: COST.grab, d: 0 });
      for (const d of [-1, 1]) if (canStand(x + d, y) && !ladder(x + d, y - 1)) out.push({ x: x + d, y, cl: 0, kind: 'side', cost: COST.side, d });
    }
    if (!hz) return out;
    for (const m of out) if (!m.cl && liq(hz.crumb, m.x, m.y)) m.cost += COST.crumble; // (무너지는 바닥: 앞사람 뒤에서 기다리는 때가 있어 산소 셈에 넉넉히)
    return out.filter((m) => !liq(hz.lava, m.x, m.y - 1));
  }

  // 밧줄 방: 위 바닥의 끝 칸 → 나가는 자리. 구덩이는 제자리로 돌아오며 그 방의 열쇠 수정을 가져옴
  function roomEdges(B) {
    const c = B.c, list = [];
    c.rooms.forEach((r, i) => {
      const b = r.bot; if (!b) return;
      const top = { x: b.dir > 0 ? Math.ceil(b.edge) - 1 : Math.floor(b.edge), y: b.top };
      if (r.kind === 'pit') {
        let keys = 0;
        c.keys.forEach((k, j) => { if (k.x >= r.x0 && k.x <= r.x1 && k.y - 0.5 >= r.y0 && k.y - 0.5 <= r.y1) keys |= 1 << j; });
        list.push({ i, kind: 'pit', from: top, to: top, keys, cost: COST.pit });
      } else if (b.out) list.push({ i, kind: r.kind || 'shaft', from: top, to: { x: Math.floor(b.out[0]), y: Math.round(b.out[1]) }, keys: 0, cost: r.kind === 'gap' ? COST.gap_room : COST.shaft });
    });
    return list;
  }

  // 열쇠 수정을 줍는 자리 (그 칸에 서면 주움). 구덩이 안의 열쇠는 밧줄 방으로만
  function keySpots(B) {
    const c = B.c, m = new Map();
    c.keys.forEach((k, j) => {
      const inPit = c.rooms.some((r) => r.kind === 'pit' && k.x >= r.x0 && k.x <= r.x1 && k.y - 0.5 >= r.y0 && k.y - 0.5 <= r.y1);
      if (inPit) return;
      const x = Math.floor(k.x), y = Math.round(k.y);
      const id = key(x, y, 0); m.set(id, (m.get(id) || 0) | 1 << j); // (KEY_R 0.8: 그 칸 가운데에 서야 닿음)
    });
    return m;
  }
  const key = (x, y, cl) => (y * 4096 + x) * 2 + cl;
  const unkey = (id) => { const cl = id & 1, v = id >> 1; return { x: v % 4096, y: Math.floor(v / 4096), cl }; };

  // 가장 싼 길 (다익스트라). from: [{x,y}], goal(x, y, cl, mask) → true면 끝. opts.noRooms: 밧줄 방 없이, opts.mask0: 처음 가진 열쇠
  function search(B, from, goal, opts) {
    opts = opts || {};
    const rooms = opts.noRooms ? [] : roomEdges(B), kspots = keySpots(B), plates = !!opts.plates;
    const roomAt = new Map(); for (const r of rooms) { const id = key(r.from.x, r.from.y, 0); if (!roomAt.has(id)) roomAt.set(id, []); roomAt.get(id).push(r); }
    const dist = new Map(), prev = new Map(), heap = [];
    const push = (s, d) => { heap.push([d, s]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const st = (id, mask) => id * 64 + mask;
    const m0 = opts.mask0 || 0;
    for (const f of from) {
      const id = key(f.x, f.y, f.cl || 0), mask = m0 | (kspots.get(id) || 0), s = st(id, mask);
      if (!dist.has(s)) { dist.set(s, 0); push(s, 0); }
    }
    while (heap.length) {
      const [d, s] = pop();
      if (d > dist.get(s)) continue;
      const id = Math.floor(s / 64), mask = s % 64, n = unkey(id);
      if (goal(n.x, n.y, n.cl, mask)) return { end: s, dist, prev, cost: d };
      const step = (nx, ny, ncl, nmask, cost, info) => {
        const nid = key(nx, ny, ncl), m2 = nmask | (ncl ? 0 : kspots.get(nid) || 0), ns = st(nid, m2), nd = d + cost;
        if (nd < (dist.has(ns) ? dist.get(ns) : Infinity)) { dist.set(ns, nd); prev.set(ns, [s, info]); push(ns, nd); }
      };
      for (const mv of moves(B, n.x, n.y, n.cl, mask, plates)) {
        if (B.deepAt(mv.x, mv.y)) continue; // (짙은 독가스: 산소 주머니가 있을 때만)
        const g = B.digAt ? digOf(B, n.x, n.y, mv) : -1;
        if (g >= 0) step(mv.x, mv.y, mv.cl, mask, mv.cost + COST.dig, { kind: mv.kind, d: mv.d, dig: g });
        else step(mv.x, mv.y, mv.cl, mask, mv.cost, { kind: mv.kind, d: mv.d });
      }
      if (!n.cl && roomAt.has(id)) for (const r of roomAt.get(id)) {
        if (r.kind === 'pit') { if ((mask & r.keys) !== r.keys) step(r.to.x, r.to.y, 0, mask | r.keys, r.cost, { kind: 'room', room: r.i, pit: true }); }
        else step(r.to.x, r.to.y, 0, mask, r.cost, { kind: 'room', room: r.i });
      }
    }
    return null;
  }
  function pathOf(res) {
    const out = []; let s = res.end;
    for (;;) { const id = Math.floor(s / 64), mask = s % 64, n = unkey(id), p = res.prev.get(s); out.push({ x: n.x, y: n.y, cl: n.cl, mask, how: p ? p[1] : null }); if (!p) break; s = p[0]; }
    return out.reverse();
  }

  const starts = (B) => B.c.spawns.map((s) => ({ x: Math.floor(s.x), y: Math.round(s.y) }));
  const atLift = (B) => (x, y, cl) => !cl && B.c.lift && y === B.c.lift.y && x >= B.c.lift.x0 && x < B.c.lift.x1;

  // ---------- 봇 길 만들기 ----------
  // 칸 길을 pilot.js의 동작으로: 같은 쪽으로 이어 걷는 것은 ['walk', x, 도착 높이] 하나 (높이는 봇이 길로 돌아갈 자리를 찾을 때 씀), 사다리는 ['walk', 사다리] + ['climb', y],
  // 밧줄 방은 ['room', i], 열쇠 수정을 가지러 갔다 오는 곁길은 ['need', 열쇠, n] (누가 이미 가져갔으면 n개 건너뜀)
  // 칸 길 → 동작 목록. cut: 이 칸에서 걷기를 끊고 그 자리(동작 번호)를 marks에 적음
  // 짙은 독가스로 들어가기 전에는 ['deep', 드는 산소] (산소 주머니를 든 봇이 산소 + 주머니가 모자라면 다른 길로: pilot.js deepStep)
  function core(path, B, cut) {
    const ops = [], marks = [];
    let walk = null; // { d, x, y }
    const flush = () => { if (walk) { ops.push(['walk', walk.x, walk.y]); walk = null; } };
    const isDeep = (n) => B.isDeep(n.x, n.y);
    let inDeep = path.length > 0 && isDeep(path[0]);
    const deepGate = (k0, k1) => { // path[k0..k1]로 가기 전에
      if (!inDeep) for (let j = k0; j <= k1; j++) if (isDeep(path[j])) {
        let use = 0; for (let i = j; i < path.length && isDeep(path[i]); i++) use += stepCost(path[i]) * rateAt(B.c, path[i]);
        flush(); ops.push(['deep', Math.ceil(use * 1.3 + 8)]); break;
      }
      inDeep = isDeep(path[k1]);
    };
    const curX = () => { for (let k = ops.length - 1; k >= 0; k--) if (ops[k][0] === 'walk') return ops[k][1]; return null; };
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1], b = path[k], h = b.how || {};
      if (cut.has(k - 1)) { flush(); marks.push({ k: k - 1, at: ops.length }); }
      if (h.dig != null) { flush(); if (!ops.some((o) => o[0] === 'dig' && o[1] === h.dig)) ops.push(['dig', h.dig]); } // 곡괭이로 부수고 지나감 (7단계)
      if (h.kind === 'walk' || h.kind === 'step' || h.kind === 'gap' || h.kind === 'side' || h.kind === 'drop') {
        deepGate(k, k);
        if (walk && walk.d !== h.d) flush();
        if (!walk) walk = { d: h.d, x: 0, y: 0 };
        walk.x = b.x + 0.5; walk.y = b.y;
        if (h.kind === 'drop') flush();       // 내려선 데서 끊음 (그 너머 같은 높이로 뛰어 버리지 않게)
      } else if (h.kind === 'grab' || h.kind === 'climb' || h.kind === 'top' || h.kind === 'bottom') {
        flush();
        if (h.kind === 'grab' && curX() !== a.x + 0.5) ops.push(['walk', a.x + 0.5, a.y]);
        // 사다리를 떠날 때까지 모아서 climb 하나로
        let e = k; while (e + 1 < path.length && path[e + 1].cl && !cut.has(e) && path[e + 1].how.dig == null) e++;
        const nxt = path[e + 1]; let yEnd = path[e].y;
        if (path[e].cl && nxt && (nxt.how.kind === 'top' || nxt.how.kind === 'bottom') && nxt.how.dig == null) { yEnd = nxt.y; e++; }
        deepGate(k, e);
        ops.push(['climb', yEnd]);
        k = e;
      } else if (h.kind === 'room') {
        flush(); inDeep = isDeep(b);
        const R = B.c.rooms[h.room];
        if (!h.pit && R.bot) { // 끝에서 1.6m 앞까지만 걸어가고 나머지는 밧줄 방 동작이 함
          const bx = R.bot.edge - R.bot.dir * 1.6, last = ops[ops.length - 1];
          if (last && last[0] === 'walk' && marks.every((q) => q.at !== ops.length)) last[1] = bx;
          else if (Math.abs((curX() == null ? bx : curX()) - bx) > 0.3) ops.push(['walk', bx, a.y]);
        }
        ops.push(['room', h.room]);
      }
      if (cut.has(k)) { flush(); marks.push({ k, at: ops.length }); }
    }
    flush();
    return { ops, marks };
  }

  // 길에서 가까운 보석 곁길 (봇이 들렀다 옴): 길의 어느 칸(곁길 입구)에서 출발해 보석들을 차례로 캐고 그 칸으로 돌아오는 길.
  // 입구가 같은 보석은 한 번에 들름 (문 밖 보석 먼저, 둘이 누르는 문 안 보석은 나중에). 밧줄 방은 안 씀.
  // 문 안으로 가는 길은 문이 열린다고 보고 찾되 그 앞에서 ['door', 문, n]
  const ALL = (B) => (1 << B.c.keys.length) - 1;
  function gemTours(B, path, opts) {
    const c = B.c, limit = opts.gemCost == null ? 16 : opts.gemCost;
    const from = [];
    const lift = atLift(B); // (승강기 안에서는 곁길로 안 나감: 다 탄 줄 알고 승강기가 떠날 수 있어서)
    path.forEach((n, k) => { if (!n.cl && !lift(n.x, n.y, 0) && !from.some((f) => f.x === n.x && f.y === n.y)) from.push({ x: n.x, y: n.y, k }); });
    const doorOf = (x, y) => { const i = B.doorAt[(y - 1) * B.W + x]; return i >= 0 && !c.doors[i].lock ? i : -1; };
    const at = (x, y) => (xx, yy, cl) => !cl && xx === x && yy === y;
    const reachG = (g) => (x, y, cl) => !cl && S.reach({ x: x + 0.5, y }, g);
    const go = (a, goal, plates) => { const r = search(B, [a], goal, { plates, noRooms: true, mask0: ALL(B) }); return r ? { cost: r.cost, nodes: pathOf(r) } : null; };
    // 보석마다: 가장 싼 입구, 문을 지나는지
    const one = [];
    c.gems.forEach((g, gi) => {
      if (g.hidden) return; // (숨은 보석은 섬광으로 드러나야 보임)
      const res = search(B, from, reachG(g), { plates: true, noRooms: true, mask0: ALL(B) });
      if (!res || res.cost > limit) return;
      const fwd = pathOf(res), src = fwd[0], k = path.findIndex((n) => !n.cl && n.x === src.x && n.y === src.y);
      if (k < 0) return;
      const end = fwd[fwd.length - 1];
      const back = fwd.length > 1 ? go(end, at(src.x, src.y), true) : { cost: 0 };
      if (!back || res.cost + back.cost > limit * 1.6) return;
      const d = fwd.findIndex((n, i) => i > 0 && doorOf(n.x, n.y) >= 0);
      one.push({ gi, g, k, end, d: d > 0 ? { di: doorOf(fwd[d].x, fwd[d].y), front: fwd[d - 1] } : null });
    });
    // 입구마다 한 번에
    const tours = [];
    for (const k of [...new Set(one.map((o) => o.k))]) {
      const list = one.filter((o) => o.k === k), anchor = { x: path[k].x, y: path[k].y };
      const door = (list.find((o) => o.d) || {}).d || null;
      const outs = list.filter((o) => !o.d), ins = door ? list.filter((o) => o.d && o.d.di === door.di) : [];
      const legs = []; let cur = anchor, ok = true, cost = 0;
      const leg = (to, goal, plates, kind) => { const r = go(cur, goal, plates); if (!r) return false; legs.push({ kind, nodes: r.nodes }); cost += r.cost; cur = to || r.nodes[r.nodes.length - 1]; return true; };
      // 가까운 순서로 (지금 자리에서 길이 가장 싼 보석)
      const order = (arr, plates) => {
        const left = arr.slice(), out = [];
        while (left.length) {
          let bi = -1, br = null;
          left.forEach((o, i) => { const r = go(cur, reachG(o.g), plates); if (r && (!br || r.cost < br.cost)) { bi = i; br = r; } });
          if (bi < 0) break;
          const o = left.splice(bi, 1)[0]; out.push(o);
          legs.push({ kind: 'gem', gi: o.gi, nodes: br.nodes }); cost += br.cost; cur = br.nodes[br.nodes.length - 1];
        }
        return out;
      };
      const got = order(outs, false);
      let inGot = [];
      if (ins.length) {
        if (!leg(door.front, at(door.front.x, door.front.y), false, 'front')) ok = false;
        else {
          const mark = legs.length;
          inGot = order(ins, true);
          if (inGot.length && leg(door.front, at(door.front.x, door.front.y), true, 'out')) legs[mark].door = door.di;
          else { legs.length = mark; inGot = []; cur = door.front; }
        }
      }
      if (!ok || !(got.length + inGot.length)) continue;
      if (!leg(anchor, at(anchor.x, anchor.y), false, 'back') && !leg(anchor, at(anchor.x, anchor.y), true, 'back')) continue;
      tours.push({ k, legs, gems: [...got, ...inGot].map((o) => o.gi), cost });
    }
    return tours;
  }
  // 산소: 칸 길의 한 칸이 독가스 · 숨 가쁜 구역이면 몇 배로 주는지, 산소 구역 안인지
  const rateAt = (c, n) => S.zoneRate(S.zoneAt(c, n.x + 0.5, n.y - 0.45));
  const airAt = (c, n) => c.airs.some((a) => Math.abs(n.x + 0.5 - a.x) <= S.P.AIR_W / 2 && n.y <= a.y + 0.4 && n.y >= a.y - S.P.AIR_H);
  const stepCost = (n) => { const h = n.how; if (!h) return 0; if (h.kind === 'room') return COST[h.pit ? 'pit' : 'shaft']; return (COST[h.kind] || 0.3) + (h.dig != null ? COST.dig : 0); };
  // 곁길에 드는 산소 + 곁길에서 돌아와 다음 산소 구역까지 드는 산소 (봇 걸음 기준, 넉넉히)
  function tourAir(B, path, t) {
    const c = B.c; let use = 0;
    for (const L of t.legs) for (let i = 1; i < L.nodes.length; i++) use += stepCost(L.nodes[i]) * rateAt(c, L.nodes[i]);
    for (const gi of t.gems) { const g = c.gems[gi]; use += (g.big ? S.P.GEM_BIG_T + 3 : S.P.GEM_T + 0.5) * rateAt(c, { x: Math.floor(g.x), y: Math.round(g.y + 0.5) }); }
    if (t.legs.some((L) => L.door != null)) use += 4 * rateAt(c, path[t.k]);
    let rest = 0;
    for (let k = t.k + 1; k < path.length && !airAt(c, path[k]); k++) rest += stepCost(path[k]) * rateAt(c, path[k]);
    return Math.ceil(use * 1.4 + rest * 1.25 + 12);
  }
  function tourOps(B, path, t) {
    const none = new Set(), ops = [];
    for (let i = 0; i < t.legs.length; i++) {
      const L = t.legs[i];
      if (L.door != null) { // 문 안: 들어가서 캐고 문 앞으로 나올 때까지를 ['door', 문, n]으로 (같이 밟을 동료가 없으면 건너뜀)
        const sub = [];
        let j = i;
        for (; j < t.legs.length && t.legs[j].kind !== 'back'; j++) { sub.push(...core(t.legs[j].nodes, B, none).ops); if (t.legs[j].kind === 'gem') sub.push(['mine']); if (t.legs[j].kind === 'out') { j++; break; } }
        ops.push(['door', L.door, sub.length], ...sub);
        i = j - 1; continue;
      }
      ops.push(...core(L.nodes, B, none).ops);
      if (L.kind === 'gem') ops.push(['mine']);
    }
    return [['gems', t.gems, ops.length, tourAir(B, path, t)], ...ops];
  }

  // 칸 길 → 봇 동작 (pilot.js). 곁길: 열쇠 수정을 가지러 갔다 오는 길은 ['need', 열쇠, n], 보석은 ['gems', [보석들], n, 드는 산소]
  // (다 캤거나 산소가 모자라면 건너뜀)
  function emit(path, B, opts) {
    opts = opts || {};
    // 열쇠 곁길: 열쇠를 얻은 뒤 다시 지나가는 칸이 있으면 그 사이가 곁길
    const sameNode = (a, b) => a.x === b.x && a.y === b.y && a.cl === b.cl;
    const detours = [];
    for (let j = 1; j < path.length; j++) {
      const gained = path[j].mask & ~path[j - 1].mask; if (!gained) continue;
      let best = null;
      for (let i = 0; i < j && !best; i++) for (let k = path.length - 1; k >= j; k--) if (sameNode(path[i], path[k])) { best = [i, k]; break; }
      if (best) detours.push({ i: best[0], j: best[1], keys: gained, pit: !!(path[j].how && path[j].how.pit) });
    }
    const cut = new Set(); for (const dt of detours) { cut.add(dt.i); cut.add(dt.j); }
    // 보석 곁길 (열쇠 곁길의 끝 칸과 겹치지 않는 곳만)
    const gems = opts.gems === false ? [] : gemTours(B, path, opts).filter((d) => !cut.has(d.k));
    for (const d of gems) cut.add(d.k);
    const { ops, marks } = core(path, B, cut);
    const at = (k) => { const m = marks.find((q) => q.k === k); return m ? m.at : null; };
    // 보석 곁길 넣기 (뒤에서부터)
    const ins = gems.map((d) => ({ d, pos: at(d.k) })).filter((q) => q.pos != null).sort((p, q) => q.pos - p.pos || q.d.k - p.d.k);
    for (const q of ins) {
      const add = tourOps(B, path, q.d);
      ops.splice(q.pos, 0, ...add);
      for (const m of marks) if (m.at > q.pos || (m.at === q.pos && m.k > q.d.k)) m.at += add.length;
    }
    // 열쇠 곁길을 ['need', 열쇠 번호, n]으로 감쌈 (뒤에서부터 넣어야 앞의 자리가 안 밀림)
    const wraps = detours.map((dt) => ({ s: at(dt.i), e: at(dt.j), dt })).filter((q) => q.s != null && q.e != null && q.e > q.s).sort((p, q) => q.s - p.s);
    for (const w of wraps) {
      const kIdx = Math.log2(w.dt.keys & -w.dt.keys);
      ops.splice(w.s, 0, ['need', kIdx, w.e - w.s, w.dt.pit ? 1 : 0]);
    }
    return ops;
  }

  // 동굴 하나 검사 + 봇 길. 반환 { ok, why, route, cost, path, needRope, needKeys }
  // opts.pick: 곡괭이로 보이는 금 간 바위(X)를 부수고 감 · opts.hidden: 숨은 금 간 바위(Q)도 · opts.bag: 산소 주머니로 짙은 독가스로도 감 (7단계)
  function plan(src, opts) {
    opts = opts || {};
    const B = board(src, null, toolsOf(src, opts));
    const st = starts(B);
    if (!B.c.lift) return { ok: false, why: '승강기(E)가 없어요' };
    if (!st.length) return { ok: false, why: '출발 자리(S)가 없어요' };
    const res = search(B, st, atLift(B));
    if (!res) return { ok: false, why: '승강기까지 가는 길이 없어요' };
    const path = pathOf(res);
    const route = emit(path, B, opts);
    const out = { ok: true, cost: Math.round(res.cost * 10) / 10, path, route, board: B };
    // 난이도가 지켜지는지: 밧줄 방 없이는 못 가야 하고 (밧줄 방이 있다면), 열쇠 수정 없이는 못 가야 함 (쇠창살이 있다면)
    if (B.c.rooms.some((r) => r.bot && r.kind !== 'pit')) out.needRope = !search(B, st, atLift(B), { noRooms: true });
    out.needKeys = B.c.keys.map((k, j) => !search(B, st, (x, y, cl, mask) => atLift(B)(x, y, cl) && !(mask >> j & 1)));
    return out;
  }

  // plan의 도구 설정 → board의 tools
  function toolsOf(src, opts) {
    if (!opts.pick && !opts.bag) return null;
    return { dig: opts.pick ? (g, c) => !!opts.hidden || !c.cracks[g].hidden : null, bag: !!opts.bag };
  }
  // 어느 칸들에 갈 수 있는지 (편집 화면 · 검사용). 열쇠를 모두 가졌다고 보고, 밧줄 방도 씀
  function reachable(src, from, opts) {
    const B = board(src), seen = new Set(), q = [];
    for (const f of from) { const id = key(f.x, f.y, 0); seen.add(id); q.push([f.x, f.y, 0]); }
    const all = (1 << B.c.keys.length) - 1, rooms = (opts && opts.noRooms) ? [] : roomEdges(B);
    while (q.length) {
      const [x, y, cl] = q.pop();
      const nx = moves(B, x, y, cl, all, !!(opts && opts.plates));
      for (const r of rooms) if (!cl && r.from.x === x && r.from.y === y) nx.push({ x: r.to.x, y: r.to.y, cl: 0 });
      for (const m of nx) { const id = key(m.x, m.y, m.cl); if (!seen.has(id)) { seen.add(id); q.push([m.x, m.y, m.cl]); } }
    }
    return { board: B, has: (x, y, cl) => seen.has(key(x, y, cl || 0)), size: seen.size, nodes: () => [...seen].map(unkey) };
  }

  return { plan, search, pathOf, emit, board, moves, reachable, roomEdges, starts, atLift, key, unkey, COST, MAX_DROP, rateAt, airAt, stepCost, digOf };
});
