// 층별 위험 (8단계: 2층 버섯 호수 · 3층 용암굴). 규칙 · 계산만 있고 통신은 없어요.
// sim.js가 네 곳에서 불러요: parseCave(지도 글자 읽기) · resetFloor(층을 처음부터) · step(1/120초마다) · land(떨어져 닿을 때 물이면 안 다침).
// 서버(server.js)는 snap()으로 큰 화면에 상태를 보내고, 봇(pilot.js)은 threats() · crumbleAhead()로 피해 가요.
//
// 지도 글자 (방 조각 · 고정 동굴 모두):
//   ~  물 (2층 호수). 빈칸과 같지만 물에 떨어지면 높이 떨어져도 기절하지 않음 (물이 받아 줌). 들어설 때 첨벙
//   $  용암 웅덩이 (3층). 빈칸과 같지만 몸이 LAVA_SINK만큼 잠기면 기절하고 튀겨 나감 (마지막으로 딛고 섰던 곳 쪽으로)
//   C  무너지는 바닥 (2층, 3층에도 가끔). 바위처럼 딛지만 밟고 CRUMBLE_T 뒤 꺼지고, CRUMBLE_BACK 뒤 다시 생김 (그 자리에 몸이 있으면 비킬 때까지)
//   Y  용암 틈 (3층). 바닥 바로 위 칸에 적음. 움직이는 사람 가까이의 틈이 VENT_WARN 동안 붉어진 뒤 불기둥(VENT_H)이 솟음. 맞으면 기절하고 튀겨 나감
//   B  박쥐 둥지 (2층, 3층에도 가끔). 천장 바로 밑 칸에 적음. 둥지에서 BAT_R 안에 사람이 있는데 둥지에 등불 빛이 안 닿은 채 BAT_T가 지나면
//      박쥐 떼가 가장 가까운 사람에게 달려들어 보석 하나를 채 감 (보석이 없으면 등불 기름 BAT_OIL초). 빛이 닿으면 흩어졌다가 BAT_BACK 뒤 돌아옴
// 쓰러진 사람이 둘 이상이면 새 분출 · 박쥐 습격이 생기지 않아요 (낙석과 같은 완급 조절 한 줄).
// 방패(7단계 도구)를 든 사람 · 그 옆 SHIELD_R 안의 동료는 불기둥에 안 맞고, 큰 등불 섬광은 FLASH_R 안의 박쥐를 흩어요 (도구가 없는 판에서는 그냥 넘어감).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CaveHaz = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- 숫자 (해 보면서 여기만 고치면 돼요) ----------
  const P = {
    CRUMBLE_T: 0.6,    // 무너지는 바닥: 밟고 이만큼 뒤에 꺼짐 (기획서)
    CRUMBLE_BACK: 4,   // 꺼진 바닥이 다시 생기기까지
    BAT_R: 8,          // 박쥐 떼: 둥지에서 이만큼 안에 (바위에 안 가린) 사람이 있는데. 등불(기름 가득 6m)보다 넓어서 높은 천장 둥지 밑에 머물면 달려듦
    BAT_T: 3,          // 둥지에 빛이 안 닿은 채 이만큼 지나면 달려듦 (기획서 "빛 밖에 3초")
    BAT_FLY: 0.7,      // 둥지에서 사람에게 날아가는 시간
    BAT_BACK: 20,      // 흩어지거나 훔쳐 간 박쥐 떼가 둥지로 돌아오기까지 (밧줄 방에서 오래 기다려도 너무 자주 털리지 않게)
    BAT_OIL: 6,        // 채 갈 보석이 없으면 등불 기름을 이만큼 (초)
    BAT_PUSH: 3,       // 달려들 때 사람을 밀치는 빠르기 (기절은 안 함)
    VENT_EVERY: 7,     // 용암 분출 평균 간격 (이 값의 2/3 ~ 4/3)
    VENT_WARN: 1,      // 틈이 붉어진 뒤 불기둥이 솟기까지 (기획서)
    VENT_BURST: 0.9,   // 불기둥이 서 있는 시간
    VENT_H: 4,         // 불기둥 높이 (기획서). 천장이 낮으면 천장까지
    VENT_W: 0.9,       // 불기둥 너비
    VENT_NEAR: 5,      // 움직이는 탐험가에게서 가로로 이만큼 안의 틈에서
    VENT_START: 6,     // 처음 움직이고 이만큼은 분출 없음
    LAVA_SINK: 0.3,    // 용암 웅덩이: 발이 칸 윗면에서 이만큼 잠기면 닿음 (그림의 용암 겉면 높이)
    TOSS_H: 1.2,       // 튀겨 나갈 때 솟는 높이 (마지막으로 딛고 섰던 곳 쪽으로. 닿지 못하면 TOSS_GIVEUP초 뒤 그 자리로 옮김)
    TOSS_GIVEUP: 1.6,
    SPLASH_V: 1,       // 이 빠르기보다 빨리 물에 들어서면 첨벙
    SHIELD_R: 2,       // (7단계 도구가 없는 판에서 쓰는 값. 있으면 sim.js 값)
    FLASH_R: 10,
    LAMP_BIG: 1.5,
  };
  const GLYPH = /[~$CYB]/;
  let A = null; // sim.js가 넘겨준 것 (bind)

  // ---------- 지도 읽기 (sim.js parseCave가 칸 배열을 만든 바로 뒤에 부름) ----------
  // c.hz: { water, lava, crumb (무너지는 바닥 칸), crumbles[{x, y}], crumbleAt, vents[{x, y, top}], roosts[{x, y}], pools[{kind, x0, x1, y}] }
  // c.emitters: 소리 자리 (물 · 용암 웅덩이마다 하나. sfx.js가 그 자리에서 찰랑 · 꿀렁)
  function parse(src, c) {
    const rows = src.rows; if (!rows || !rows.some((r) => GLYPH.test(r))) return;
    const W = c.w, H = c.h, n = W * H, T = A.T;
    const hz = { water: new Uint8Array(n), lava: new Uint8Array(n), crumb: new Uint8Array(n), crumbles: [], crumbleAt: new Int16Array(n).fill(-1), vents: [], roosts: [], pools: [] };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = rows[y][x], i = y * W + x;
      if (ch === '~') hz.water[i] = 1;
      else if (ch === '$') hz.lava[i] = 1;
      else if (ch === 'C') { c.tiles[i] = T.ROCK; hz.crumb[i] = 1; hz.crumbleAt[i] = hz.crumbles.length; hz.crumbles.push({ x, y }); }
      else if (ch === 'Y') hz.vents.push({ x: x + 0.5, y: y + 1, cx: x });
      else if (ch === 'B') hz.roosts.push({ x: x + 0.5, y: y + 0.25, cx: x, cy: y });
    }
    // 불기둥 꼭대기: 틈 위로 천장까지 (VENT_H 넘게는 안 올라감)
    for (const v of hz.vents) { let top = v.y - 1; while (top > v.y - P.VENT_H && c.tiles[(top - 1) * W + v.cx] !== T.ROCK && top > 0) top--; v.top = Math.max(v.y - P.VENT_H, top); }
    // 웅덩이: 가로로 이어진 물 · 용암 칸 (맨 윗줄만. 그림과 소리 자리)
    for (const [kind, mask] of [['water', hz.water], ['lava', hz.lava]]) {
      for (let y = 0; y < H; y++) {
        let x0 = -1;
        for (let x = 0; x <= W; x++) {
          const on = x < W && mask[y * W + x] && !(y > 0 && mask[(y - 1) * W + x]);
          if (on && x0 < 0) x0 = x;
          if (!on && x0 >= 0) { let deep = 1; while (y + deep < H && mask[(y + deep) * W + x0]) deep++; hz.pools.push({ kind, x0, x1: x, y, deep }); x0 = -1; }
        }
      }
    }
    c.hz = hz;
    c.emitters = (c.emitters || []).concat(hz.pools.filter((q) => q.x1 - q.x0 >= (q.kind === 'lava' ? 1 : 2)).map((q) => ({ x: (q.x0 + q.x1) / 2, y: q.y + 0.4, kind: q.kind })));
  }

  // ---------- 층을 처음부터 ----------
  function reset(w) {
    const c = w.cave, hz = c.hz;
    if (!hz) { w.hz = null; return; }
    let changed = false;
    if (w.hz) for (let k = 0; k < hz.crumbles.length; k++) { const q = hz.crumbles[k], i = q.y * c.w + q.x; if (c.tiles[i] !== A.T.ROCK) { c.tiles[i] = A.T.ROCK; changed = true; } }
    if (changed) retile(w);
    w.hz = {
      cr: hz.crumbles.map(() => ({ st: 0, t: 0 })),                // 0 멀쩡 · 1 금이 감(t초째) · 2 꺼짐(t초째)
      vents: hz.vents.map(() => ({ st: -1, t: 0, hit: [] })),     // -1 잠잠 · 0 붉어짐 · 1 불기둥
      bats: hz.roosts.map((r) => ({ st: 0, agit: 0, t: 0, x: r.x, y: r.y, tid: 0, fx: r.x, fy: r.y })), // 0 둥지 · 1 달려듦 · 2 흩어짐/떠남
      ventT: P.VENT_EVERY, safe: new Map(), wet: new Map(), toss: new Map(), ver: 0,
    };
  }

  // ---------- 1/120초마다 (낙석 바로 뒤) ----------
  function step(w, h) {
    const c = w.cave; if (!c.hz || !w.hz) return;
    crumbleStep(w, h);
    liquidStep(w, h);
    if (c.hz.vents.length) ventStep(w, h);
    if (c.hz.roosts.length) batStep(w, h);
  }
  const down = (p) => p.dead || p.stun > 0;
  const calm = (w) => w.players.filter((p) => p.stun > 0 && !p.dead).length < 2; // (두 사람 이상 쓰러져 있으면 새 위험 없음)
  // 몸 상자와 칸 (x, y)가 겹침
  const overlaps = (p, x, y, D) => p.x - D.HW < x + 1 && p.x + D.HW > x && p.y - D.HT < y + 1 && p.y > y;

  // ---------- 무너지는 바닥 ----------
  function crumbleStep(w, h) {
    const c = w.cave, hz = c.hz, S = w.hz, D = A.D, T = A.T, W = c.w;
    if (!hz.crumbles.length) return;
    // 딛고 선 사람(쓰러진 몸도)이 있으면 금이 가기 시작
    for (const p of w.players) {
      if (!p.ground) continue;
      const r = Math.round(p.y), c0 = Math.floor(p.x - D.HW + 1e-7), c1 = Math.floor(p.x + D.HW - 1e-7);
      for (let x = c0; x <= c1; x++) {
        const k = x >= 0 && x < W && r >= 0 && r < c.h ? hz.crumbleAt[r * W + x] : -1;
        if (k < 0 || S.cr[k].st !== 0) continue;
        S.cr[k].st = 1; S.cr[k].t = 0; S.ver++;
        w.ev.push({ k: 'crumbleWarn', x: x + 0.5, y: r, i: k });
      }
    }
    let changed = false;
    for (let k = 0; k < hz.crumbles.length; k++) {
      const s = S.cr[k]; if (!s.st) continue;
      if (s.st === 2) { const q = hz.crumbles[k]; for (const p of w.players) if (!p.ground && !p.climb && p.vy > 0 && p.y > q.y + 0.05 && p.y < q.y + 1 && p.x > q.x && p.x < q.x + 1) p.hzFell = true; } // (꺼진 구멍으로 빠짐: 봇은 닿은 뒤 길 찾기로)
      s.t += h;
      const q = hz.crumbles[k], i = q.y * W + q.x;
      if (s.st === 1 && s.t >= P.CRUMBLE_T) {
        s.st = 2; s.t = 0; c.tiles[i] = T.AIR; changed = true; S.ver++;
        for (const p of w.players) {
          if (!p.ground || Math.round(p.y) !== q.y || p.x + D.HW <= q.x || p.x - D.HW >= q.x + 1) continue;
          // (8단계) 다른 발이 옆 바닥 · 사다리 위를 딛고 있으면 그대로 섬 (꺼진 칸에 몸이 조금 걸쳤을 뿐인데 사다리 굴로 떨어지던 것)
          const xs = [Math.floor(p.x - D.HW + 0.05), Math.floor(p.x + D.HW - 0.05)];
          if (xs.some((x) => x !== q.x && A.stand(c, x, q.y, -1))) continue;
          p.ground = false; p.coyote = A.P.COYOTE || 0; p.hzFell = true; // (발밑이 꺼짐: 막 떨어진 순간이라 잠깐은 뛸 수 있음. 봇은 닿은 뒤 길 찾기로 돌아감)
        }
        w.ev.push({ k: 'crumble', x: q.x + 0.5, y: q.y + 0.5, i: k });
      } else if (s.st === 2 && s.t >= P.CRUMBLE_BACK && !w.players.some((p) => overlaps(p, q.x, q.y, D))) {
        s.st = 0; s.t = 0; c.tiles[i] = T.ROCK; changed = true; S.ver++;
        w.ev.push({ k: 'crumbleBack', x: q.x + 0.5, y: q.y + 0.5, i: k });
      }
    }
    if (changed) retile(w);
  }
  // 칸이 바뀐 뒤: 밧줄이 걸리는 모서리를 다시 셈
  function retile(w) {
    const c = w.cave; c.corners = null;
    if (A.Rope) for (const r of w.ropes || []) A.Rope.route(c, r.g);
  }

  // ---------- 물 · 용암 웅덩이 ----------
  const cellOf = (c, mask, x, y) => x >= 0 && y >= 0 && x < c.w && y < c.h && mask[y * c.w + x] === 1;
  // 발이 물 칸 안 (물 겉면은 칸 윗면에서 0.4m 아래로 그림)
  function inWater(c, p) {
    const hz = c.hz, r = Math.floor(p.y - 0.02), D = A.D;
    if (p.y - r < 0.4) return false;
    for (let x = Math.floor(p.x - D.HW * 0.5); x <= Math.floor(p.x + D.HW * 0.5); x++) if (cellOf(c, hz.water, x, r)) return true;
    return false;
  }
  function lavaUnder(c, p) {
    const hz = c.hz, D = A.D, r = Math.floor(p.y - 0.02);
    if (p.y - r < P.LAVA_SINK) return false;
    for (let x = Math.floor(p.x - D.HW + 0.12); x <= Math.floor(p.x + D.HW - 0.12); x++) if (cellOf(c, hz.lava, x, r)) return true;
    return false;
  }
  function liquidStep(w, h) {
    const c = w.cave, hz = c.hz, S = w.hz;
    for (const p of w.players) {
      // 마지막으로 딛고 섰던 안전한 곳 (튀겨 나갈 곳)
      if (p.ground && !p.dead && !lavaUnder(c, p) && !nearLava(c, p)) S.safe.set(p.id, { x: p.x, y: p.y });
      // 물: 들어설 때 첨벙
      const wet = inWater(c, p), was = S.wet.get(p.id) || false;
      if (wet && !was && Math.abs(p.vy) + Math.abs(p.vx) * 0.3 > P.SPLASH_V) w.ev.push({ k: 'splash', id: p.id, x: Math.round(p.x * 100) / 100, y: Math.floor(p.y - 0.02) + 0.4, v: Math.round(Math.max(p.vy, 2) * 10) / 10 });
      S.wet.set(p.id, wet);
      // 튀겨 나가는 중: 가로 빠르기를 붙잡아 둠 (기절한 몸은 공중에서 느려지니까). 닿으면 끝, 너무 오래면 그 자리로 옮김
      const tz = S.toss.get(p.id);
      if (tz) {
        tz.t += h;
        if (p.ground && tz.t > 0.1 && !lavaUnder(c, p)) S.toss.delete(p.id);
        else if (tz.t > P.TOSS_GIVEUP) { S.toss.delete(p.id); place(w, p, tz.x, tz.y); }
        else if (!p.ground) p.vx = tz.vx;
      }
      if (p.dead || !hz.pools.length || !lavaUnder(c, p) || (tz && tz.t < 0.25)) continue;
      // 용암에 닿음: 기절 + 마지막으로 섰던 곳 쪽으로 튀겨 나감
      const sf = S.safe.get(p.id) || nearestSafe(c, p);
      if (!(p.stun > 0)) {
        w.ev.push({ k: 'lavaHit', id: p.id, x: Math.round(p.x * 100) / 100, y: Math.floor(p.y - 0.02) + P.LAVA_SINK });
        w.ev.push({ k: 'stun', id: p.id, lava: 1 });
        A.faint(w, p);
      }
      toss(w, p, sf);
    }
  }
  // 용암 칸 바로 옆 칸 (가장자리에 서 있으면 안전한 곳으로 치지 않음: 튀겨 나가서 다시 빠지지 않게 조금 물러난 자리)
  function nearLava(c, p) { const r = Math.round(p.y), x = Math.floor(p.x); return cellOf(c, c.hz.lava, x - 1, r) || cellOf(c, c.hz.lava, x + 1, r) || cellOf(c, c.hz.lava, x, r); }
  function nearestSafe(c, p) {
    const r = Math.round(p.y);
    for (let d = 1; d < 12; d++) for (const s of [-1, 1]) for (let y = r - 2; y <= r + 1; y++) {
      const x = Math.floor(p.x) + s * d;
      if (A.stand(c, x, y, -1) && !A.solid(c, x, y - 1) && !A.solid(c, x, y - 2) && !cellOf(c, c.hz.lava, x, y - 1)) return { x: x + 0.5, y };
    }
    return { x: c.spawns[0].x, y: c.spawns[0].y };
  }
  // 튀겨 내기: 그 자리(to)에 닿게 포물선으로 날려 보냄 (기절한 몸이라 스틱은 안 먹음). 올라갈 때는 G_UP, 내려올 때는 FALL_G (sim.js와 같음)
  function toss(w, p, to) {
    const D = A.D, Pm = A.P;
    const dx = to.x - p.x, dy = to.y - p.y;                 // dy < 0: 위쪽
    const top = Math.max(P.TOSS_H, -dy + 0.8);              // 지금 자리에서 꼭대기까지
    const vy = Math.sqrt(2 * D.G_UP * top), tUp = vy / D.G_UP, tDown = Math.sqrt(2 * Math.max(0.05, top + dy) / Pm.FALL_G);
    p.vy = -vy; p.vx = dx / (tUp + tDown); p.ground = false; p.climb = false; p.coyote = 0;
    w.hz.toss.set(p.id, { vx: p.vx, x: to.x, y: to.y, t: 0 });
  }
  function place(w, p, x, y) {
    if (!A.fits(w.cave, x, y)) return;
    p.x = x; p.y = y; p.vx = p.vy = 0; p.fallFrom = y; p.ground = true;
    w.ev.push({ k: 'spawn', id: p.id });
  }

  // ---------- 용암 분출 ----------
  function ventStep(w, h) {
    const c = w.cave, hz = c.hz, S = w.hz, D = A.D;
    const going = w.goT >= 0 && w.t - w.goT >= P.VENT_START;
    if (going && calm(w)) {
      S.ventT -= h * (w.pace || 1); // (8단계 완급 조절: 0.5 ~ 1.5배)
      if (S.ventT <= 0) S.ventT = spawnVent(w) ? P.VENT_EVERY * (2 / 3 + w.rnd() * 2 / 3) : 0.8;
    }
    for (let i = 0; i < hz.vents.length; i++) {
      const v = hz.vents[i], s = S.vents[i]; if (s.st < 0) continue;
      s.t += h;
      if (s.st === 0) { if (s.t >= P.VENT_WARN) { s.st = 1; s.t = 0; s.hit = []; S.ver++; w.ev.push({ k: 'lava', x: v.x, y: v.y, top: v.top, i }); } continue; }
      if (s.t >= P.VENT_BURST) { s.st = -1; s.t = 0; S.ver++; continue; }
      // 불기둥 안의 몸: 기절 + 옆으로 튀겨 나감 (방패 아래면 막힘)
      for (const p of w.players) {
        if (p.dead || s.hit.includes(p.id)) continue;
        if (Math.abs(p.x - v.x) >= P.VENT_W / 2 + D.HW || p.y - D.HT >= v.y || p.y <= v.top) continue;
        s.hit.push(p.id);
        if (shielded(w, p)) { w.ev.push({ k: 'shieldBlock', id: p.id, x: v.x, y: p.y - 1, lava: 1 }); continue; }
        if (!(p.stun > 0)) { w.ev.push({ k: 'lavaHit', id: p.id, x: Math.round(p.x * 100) / 100, y: Math.round((p.y - 0.4) * 100) / 100, vent: 1 }); w.ev.push({ k: 'stun', id: p.id, lava: 1, vent: 1 }); A.faint(w, p); }
        const dir = p.x >= v.x ? 1 : -1, to = sideSpot(c, p, v, dir);
        toss(w, p, to);
      }
    }
  }
  // 불기둥에 맞으면 옆으로 1.5m쯤 (그쪽이 막혔으면 반대쪽, 둘 다 막히면 그 자리)
  function sideSpot(c, p, v, dir) {
    const r = Math.round(v.y);
    for (const d of [dir, -dir]) for (const k of [2, 1]) {
      const x = Math.floor(v.x) + d * k;
      if (A.stand(c, x, r, -1) && !A.solid(c, x, r - 1) && !cellOf(c, c.hz.lava, x, r - 1)) {
        let blocked = false; for (let q = Math.min(x, Math.floor(v.x)); q <= Math.max(x, Math.floor(v.x)); q++) if (A.solid(c, q, r - 1)) blocked = true;
        if (!blocked) return { x: x + 0.5, y: r };
      }
    }
    return { x: p.x, y: r };
  }
  function shielded(w, p) {
    const R = A.P.SHIELD_R != null ? A.P.SHIELD_R : P.SHIELD_R;
    for (const q of w.players) if (q.shield && !down(q) && Math.abs(q.x - p.x) <= (q === p ? 0 : R) + 0.01 && Math.abs(q.y - p.y) < 1.2) return true;
    return false;
  }
  function spawnVent(w) {
    const c = w.cave, hz = c.hz, S = w.hz, L = c.lift;
    const who = w.players.filter((p) => !down(p) && !p.away && !p.inLift && (p.ground || p.climb));
    if (!who.length) return false;
    const p = who[Math.floor(w.rnd() * who.length)];
    const near = [];
    hz.vents.forEach((v, i) => {
      if (S.vents[i].st >= 0 || Math.abs(v.x - p.x) > P.VENT_NEAR || v.y < p.y - 2.5 || v.y > p.y + 1.5) return;
      if (L && v.x > L.x0 - 1 && v.x < L.x1 + 1 && Math.abs(v.y - L.y) < 2) return;
      if (c.rooms.some((r) => v.x >= r.x0 - 0.5 && v.x <= r.x1 + 0.5 && v.y - 0.5 >= r.y0 && v.y - 0.5 <= r.y1 + 0.5)) return; // (밧줄 방 안은 묶여 못 피하니까 뺌)
      near.push(i);
    });
    if (!near.length) return false;
    const i = near[Math.floor(w.rnd() * near.length)], v = hz.vents[i];
    S.vents[i].st = 0; S.vents[i].t = 0; S.ver++;
    w.ev.push({ k: 'lavaWarn', x: v.x, y: v.y, i });
    return true;
  }

  // ---------- 박쥐 떼 ----------
  // 둥지에 빛이 닿는지: 살아 있는 사람의 등불(반지름은 남은 기름 · 큰 등불)에서 둥지까지 바위에 안 막히고 반지름 안
  function litBy(w, x, y) {
    const c = w.cave, R0 = A.lampR(w.oil), LB = A.P.LAMP_BIG || P.LAMP_BIG, FR = A.P.FLASH_R || P.FLASH_R;
    for (const p of w.players) {
      if (p.dead) continue;
      const lx = p.x, ly = p.y - (p.stun > 0 ? 0.28 : 0.74);
      const R = p.flashT > 0 ? Math.max(FR, R0) : R0 * (p.tool === 'lamp' ? LB : 1);
      const d2 = (lx - x) * (lx - x) + (ly - y) * (ly - y);
      if (d2 <= R * R && sees(c, lx, ly, x, y)) return p.flashT > 0 ? 2 : 1;
    }
    return 0;
  }
  // 두 점 사이에 바위 칸이 없음 (무너지는 바닥도 멀쩡할 때는 바위처럼 가림: 큰 화면 빛 · 그림자와 같게)
  function sees(c, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3);
    for (let k = 1; k < n; k++) {
      const x = Math.floor(x0 + dx * k / n), y = Math.floor(y0 + dy * k / n), i = y * c.w + x;
      if (x < 0 || y < 0 || x >= c.w || y >= c.h) return false;
      if (c.tiles[i] === A.T.ROCK) return false;
    }
    return true;
  }
  function batStep(w, h) {
    const c = w.cave, hz = c.hz, S = w.hz, D = A.D;
    const going = w.goT >= 0 && w.phase === 'play';
    for (let i = 0; i < hz.roosts.length; i++) {
      const r = hz.roosts[i], b = S.bats[i];
      if (b.st === 2) { b.t += h; if (b.t >= P.BAT_BACK) { b.st = 0; b.t = 0; b.agit = 0; S.ver++; w.ev.push({ k: 'batBack', i, x: r.x, y: r.y }); } continue; }
      if (b.st === 1) { // 달려드는 중
        const q = w.players.find((p) => p.id === b.tid);
        b.t += h;
        if (!q || q.dead) { b.st = 2; b.t = 0; S.ver++; continue; }
        const k = Math.min(1, b.t / P.BAT_FLY), tx = q.x, ty = q.y - 0.7;
        b.fx = r.x + (tx - r.x) * k; b.fy = r.y + (ty - r.y) * k - Math.sin(k * Math.PI) * 1.2;
        if (k >= 1) steal(w, q, b, i);
        continue;
      }
      // 둥지: 빛이 닿으면 흩어짐. 빛이 안 닿는데 가까이 사람이 있으면 점점 들썩이다 달려듦 (아무도 안 움직였으면 가만히)
      if (!going) continue;
      if (litBy(w, r.x, r.y)) { b.st = 2; b.t = 0; b.agit = 0; S.ver++; w.ev.push({ k: 'batScatter', i, x: r.x, y: r.y }); continue; }
      let near = null, nd = P.BAT_R;
      for (const p of w.players) {
        if (down(p) || p.away || p.inLift) continue;
        const d = Math.hypot(p.x - r.x, p.y - 0.5 - r.y);
        if (d < nd && sees(c, r.x, r.y, p.x, p.y - 0.7)) { nd = d; near = p; } // (바위 너머의 사람에게는 못 감)
      }
      if (!near) { b.agit = Math.max(0, b.agit - h * 0.5); continue; }
      const was = b.agit;
      b.agit = Math.min(1, b.agit + h / P.BAT_T);
      if (was < 0.34 && b.agit >= 0.34) w.ev.push({ k: 'bats', i, x: r.x, y: r.y, k2: 0.4 }); // 들썩임 (소리)
      if (b.agit >= 1 && calm(w)) { b.st = 1; b.t = 0; b.tid = near.id; b.fx = r.x; b.fy = r.y; S.ver++; w.ev.push({ k: 'bats', i, x: r.x, y: r.y, k2: 1, id: near.id }); }
    }
  }
  function steal(w, q, b, i) {
    const S = w.hz;
    let what = 'oil', n = 0;
    if (w.bag >= 1 && w.phase === 'play') { w.bag -= 1; what = 'gem'; n = 1; }
    else { n = Math.min(w.oil, P.BAT_OIL); w.oil = Math.max(0, w.oil - P.BAT_OIL); }
    if (!(q.stun > 0) && q.ground && !q.rp && !q.rn) { // 움찔 뛰며 밀려남 (밀려날 쪽이 같은 높이의 바닥일 때만 옆으로: 낭떠러지로 떠밀지는 않음)
      const dir = q.x >= w.cave.hz.roosts[i].x ? 1 : -1, c = w.cave, r = Math.round(q.y);
      let flat = true; for (let k = 0; k <= 2 && flat; k++) { const x = Math.floor(q.x + dir * k * 0.75); if (!A.stand(c, x, r, -1) || A.solid(c, x, r - 1)) flat = false; }
      q.vx = flat ? dir * P.BAT_PUSH : 0; q.vy = -2.5; q.ground = false; q.coyote = 0;
    }
    b.st = 2; b.t = 0; b.agit = 0; S.ver++;
    w.ev.push({ k: 'batSteal', i, id: q.id, what, n: Math.round(n * 10) / 10, x: Math.round(q.x * 100) / 100, y: Math.round((q.y - 0.7) * 100) / 100 });
  }

  // ---------- 떨어져 닿을 때: 물이면 안 다침 ----------
  function soft(w, p) { return !!(w.cave.hz && inWater(w.cave, p)); }

  // ---------- 큰 화면에 보낼 상태 (바뀐 것만 짧게) ----------
  // { v: 바뀔 때마다 느는 번호, cr: [[번호, 상태, 남은 시간(0.1초)]] (멀쩡한 것은 뺌), vt: [[틈, 0 붉어짐 · 1 불기둥, 지난 시간]],
  //   bt: [[둥지, 상태, 들썩임 0~100, x, y]] (둥지에서 가만히 있는 것은 뺌) }
  function snap(w) {
    const S = w.hz; if (!S) return null;
    const o = { v: S.ver };
    const cr = []; S.cr.forEach((s, i) => { if (s.st) cr.push([i, s.st, Math.round(s.t * 10) / 10]); }); if (cr.length) o.cr = cr;
    const vt = []; S.vents.forEach((s, i) => { if (s.st >= 0) vt.push([i, s.st, Math.round(s.t * 100) / 100]); }); if (vt.length) o.vt = vt;
    const bt = []; S.bats.forEach((b, i) => { if (b.st || b.agit > 0.02) bt.push([i, b.st, Math.round(b.agit * 100), Math.round(b.fx * 100) / 100, Math.round(b.fy * 100) / 100]); }); if (bt.length) o.bt = bt;
    return o;
  }

  // ---------- 봇이 피할 것 ----------
  // 낙석(world.rocks)과 같은 모양 { x, y(위 끝), land(아래 끝), st, w }: 붉어진 틈 · 서 있는 불기둥
  function threats(w) {
    const c = w.cave; if (!c.hz || !w.hz) return [];
    const out = [];
    w.hz.vents.forEach((s, i) => { if (s.st >= 0) { const v = c.hz.vents[i]; out.push({ x: v.x, y: v.top, land: v.y, st: s.st, w: P.VENT_W, vent: true }); } });
    return out;
  }
  // 봇: dir 쪽 앞의 무너지는 바닥을 지금 건너면 안 되는지 (꺼졌거나, 금이 가서 다 건너기 전에 꺼질 것) → 다시 생길 때까지 기다림.
  // 앞사람이 막 밟아 금이 간 바닥은 꺼지기 전에 건너갈 수 있으면 바로 따라 건넘 (둘이 붙어 건너는 것처럼). 이미 밟고 있으면 멈추지 않음
  const CROSS_V = 4; // 건너는 빠르기 (어림, 걷기 5m/s보다 조금 느리게)
  // 반환: 0 앞에 없음 (또는 이미 밟고 있음) · 1 기다림 · 2 지금 바로 건너야 함 (금이 갔지만 꺼지기 전에 건너감: 앞사람 바로 뒤라도 붙어서)
  function crumbleAhead(w, p, dir) {
    const c = w.cave, hz = c.hz; if (!hz || !w.hz || !hz.crumbles.length || !p.ground) return 0;
    const D = A.D, r = Math.round(p.y), W = c.w;
    const at = (x) => (x >= 0 && x < W && r >= 0 && r < c.h ? hz.crumbleAt[r * W + x] : -1);
    for (let x = Math.floor(p.x - D.HW + 1e-7); x <= Math.floor(p.x + D.HW - 1e-7); x++) if (at(x) >= 0) return 0; // (밟고 있으면 멈추지 말고 건너감)
    let x = Math.floor(p.x + dir * (D.HW + 0.3)), hurry = false;
    if (at(x) < 0) return 0;
    for (let k = 0; k < 12; k++, x += dir) {
      const i = at(x); if (i < 0) break;
      const s = w.hz.cr[i];
      if (s.st === 2) return 1;
      if (s.st === 1) { const far = dir > 0 ? x + 1 : x, dist = Math.abs(far - p.x) + D.HW; if (dist / CROSS_V + 0.1 > P.CRUMBLE_T - s.t) return 1; hurry = true; }
    }
    return hurry ? 2 : 0;
  }
  // 앞의 꺼진(곧 꺼질) 무너지는 바닥이 뛰어 건널 만한 틈인지: 1~3칸이고 그 너머가 디딜 땅 (봇이 숨이 모자랄 때 다시 생기길 기다리지 않고 뜀)
  function crumbleGap(w, p, dir) {
    const c = w.cave, hz = c.hz; if (!hz || !w.hz || !hz.crumbles.length || !p.ground) return false;
    const r = Math.round(p.y), W = c.w, at = (x) => (x >= 0 && x < W && r >= 0 && r < c.h ? hz.crumbleAt[r * W + x] : -1);
    let x = Math.floor(p.x + dir * (A.D.HW + 0.3)), n = 0;
    for (; n < 4; n++, x += dir) { const i = at(x); if (i < 0 || w.hz.cr[i].st === 0) break; if (A.solid(c, x, r - 1) || A.solid(c, x, r - 2)) return false; }
    return n >= 1 && n <= 3 && A.stand(c, x, r, -1) && !A.solid(c, x, r - 1) && !A.solid(c, x, r - 2);
  }
  // 지금 무너지는 바닥 위에 서 있음 (봇이 그 위에서 기다리지 않게)
  function onCrumble(w, p) {
    const c = w.cave, hz = c.hz; if (!hz || !hz.crumbles.length || !p.ground) return false;
    const D = A.D, r = Math.round(p.y);
    for (let x = Math.floor(p.x - D.HW + 1e-7); x <= Math.floor(p.x + D.HW - 1e-7); x++) if (x >= 0 && x < c.w && r >= 0 && r < c.h && hz.crumbleAt[r * c.w + x] >= 0) return true;
    return false;
  }

  // 칸 (x, y)가 무너지는 바닥 (봇이 낙석 · 불기둥을 피할 때 그 위로는 안 감)
  function crumbleCell(c, x, y) { const hz = c.hz; return !!hz && hz.crumbles.length > 0 && x >= 0 && y >= 0 && x < c.w && y < c.h && hz.crumbleAt[y * c.w + x] >= 0; }

  // sim.js가 자기 함수들을 넘겨줌: { P, D, T, solid, stand, fits, faint, lampR, Rope }
  function bind(api) { A = api; return HZ; }
  const HZ = { P, GLYPH, bind, parse, reset, step, soft, snap, threats, crumbleAhead, crumbleGap, onCrumble, crumbleCell, inWater: (c, p) => !!c.hz && inWater(c, p), lavaUnder: (c, p) => !!c.hz && lavaUnder(c, p), lavaAt: (c, x, y) => !!c.hz && cellOf(c, c.hz.lava, x, y), sees };
  return HZ;
});
