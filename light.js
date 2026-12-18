// 등불 빛 계산 (3단계). 큰 화면(public/host.html)이 그림자를 그릴 때 쓰고, 시험 도구(tools/check.js)와
// 나중의 박쥐("빛 밖에 3초 있으면")도 같은 계산을 써요. 통신 없이 계산만 있어요.
//
// 빛은 바위에만 막혀요 (발판 · 사다리는 얇아서 빛이 지나감). 바위의 겉은 칸 테두리 그대로 잡아요:
// 그림(caveart.js)은 모서리를 둥글게 다듬지만 차이는 모서리에서 0.3m 안쪽이라, 그리는 쪽에서 벽 겉을 조금 더 밝혀 메워요.
// 좌표는 sim.js와 같아요: x 오른쪽, y 아래쪽, 한 칸 1m.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CaveLight = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ROCK = 1;  // sim.js의 T.ROCK
  const B = 4;     // 벽 조각을 찾기 쉽게 4m 칸으로 묶어 둠
  const EPS_A = 1e-4;

  // 동굴 지도에서 바위와 빈 곳 사이의 경계선을 뽑음 (가로 · 세로로 이어지는 것은 하나로 합침). 동굴 밖은 바위로 침
  function build(cave) {
    const W = cave.w, H = cave.h;
    const gone = cave.hzOpen; // (8단계) 무너지는 바닥: 멀쩡하면 바위처럼 빛을 막고, 꺼진 칸(큰 화면이 cave.hzOpen에 적고 다시 build)은 빛이 지나감
    const rock = (x, y) => x < 0 || y < 0 || x >= W || y >= H || (cave.tiles[y * W + x] === ROCK && !(gone && gone[y * W + x]));
    const segs = [];
    // 가로 경계: y줄 위(y-1)와 아래(y) 중 하나만 바위
    for (let y = 0; y <= H; y++) {
      let x0 = -1;
      for (let x = 0; x <= W; x++) {
        const edge = x < W && rock(x, y - 1) !== rock(x, y);
        if (edge && x0 < 0) x0 = x;
        if (!edge && x0 >= 0) { segs.push(x0, y, x, y); x0 = -1; }
      }
    }
    // 세로 경계: x줄 왼쪽(x-1)과 오른쪽(x) 중 하나만 바위
    for (let x = 0; x <= W; x++) {
      let y0 = -1;
      for (let y = 0; y <= H; y++) {
        const edge = y < H && rock(x - 1, y) !== rock(x, y);
        if (edge && y0 < 0) y0 = y;
        if (!edge && y0 >= 0) { segs.push(x, y0, x, y); y0 = -1; }
      }
    }
    const s = new Float64Array(segs), n = s.length / 4;
    const bw = Math.ceil((W + 2) / B) + 1, bh = Math.ceil((H + 2) / B) + 1, bins = [];
    for (let i = 0; i < bw * bh; i++) bins.push([]);
    for (let i = 0; i < n; i++) {
      const x0 = Math.min(s[i * 4], s[i * 4 + 2]), x1 = Math.max(s[i * 4], s[i * 4 + 2]), y0 = Math.min(s[i * 4 + 1], s[i * 4 + 3]), y1 = Math.max(s[i * 4 + 1], s[i * 4 + 3]);
      for (let by = binOf(y0); by <= binOf(y1); by++) for (let bx = binOf(x0); bx <= binOf(x1); bx++) if (bx >= 0 && by >= 0 && bx < bw && by < bh) bins[by * bw + bx].push(i);
    }
    return { cave, s, n, bins, bw, bh, mark: new Uint32Array(n), stamp: 0, rock };
  }
  const binOf = (v) => Math.floor((v + 1) / B);
  // (x0, y0)~(x1, y1) 네모에 걸친 경계선 번호들
  function near(geo, x0, y0, x1, y1) {
    const out = []; geo.stamp++;
    const bx0 = Math.max(0, binOf(x0)), bx1 = Math.min(geo.bw - 1, binOf(x1)), by0 = Math.max(0, binOf(y0)), by1 = Math.min(geo.bh - 1, binOf(y1));
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) for (const i of geo.bins[by * geo.bw + bx]) if (geo.mark[i] !== geo.stamp) { geo.mark[i] = geo.stamp; out.push(i); }
    return out;
  }
  // (ox, oy)에서 (dx, dy) 쪽으로 쏜 빛이 처음 닿는 거리 (max까지)
  function cast(s, list, ox, oy, dx, dy, max) {
    let best = max;
    for (let k = 0; k < list.length; k++) {
      const i = list[k] * 4, ax = s[i], ay = s[i + 1], ex = s[i + 2] - ax, ey = s[i + 3] - ay;
      const den = dx * ey - dy * ex; if (den > -1e-12 && den < 1e-12) continue;
      const px = ax - ox, py = ay - oy, t = (px * ey - py * ex) / den; if (t < 1e-9 || t >= best) continue;
      const u = (px * dy - py * dx) / den; if (u < -1e-9 || u > 1 + 1e-9) continue;
      best = t;
    }
    return best;
  }

  // 등불 하나가 비추는 곳: (lx, ly)에서 r까지 바위에 막히지 않고 보이는 영역의 테두리 점들 [x0, y0, x1, y1, ...] (각도 순)
  // 반지름 밖은 r보다 조금 크게 잘라 둠 (그리는 쪽에서 둥근 빛으로 흐려짐)
  // push: 바위에 닿은 곳을 이만큼 더 들어가게 (등불을 마주한 바위 겉이 밝게 보이도록. 그림의 둥근 테두리도 메움)
  function visible(geo, lx, ly, r, ring, push) {
    const R = r + 0.3, list = near(geo, lx - R, ly - R, lx + R, ly + R), s = geo.s, angs = [];
    const RING = ring || 40;
    for (let k = 0; k < RING; k++) angs.push(k / RING * Math.PI * 2 - Math.PI);
    for (const i of list) for (let e = 0; e < 2; e++) {
      const x = s[i * 4 + e * 2], y = s[i * 4 + e * 2 + 1], dx = x - lx, dy = y - ly;
      if (dx * dx + dy * dy > R * R * 2.1) continue;
      const a = Math.atan2(dy, dx); angs.push(a - EPS_A, a, a + EPS_A);
    }
    // 벽이 빛의 둘레(반지름 R)를 가로지르는 곳에도 빛을 쏨 (둘레 근처에서 벽을 따라 비스듬히 잘리지 않게)
    for (const i of list) {
      const ax = s[i * 4] - lx, ay = s[i * 4 + 1] - ly, ex = s[i * 4 + 2] - s[i * 4], ey = s[i * 4 + 3] - s[i * 4 + 1];
      const A = ex * ex + ey * ey, Bq = 2 * (ax * ex + ay * ey), C = ax * ax + ay * ay - R * R, D = Bq * Bq - 4 * A * C;
      if (D < 0 || A < 1e-12) continue;
      for (const sg of [-1, 1]) { const u = (-Bq + sg * Math.sqrt(D)) / (2 * A); if (u < 0 || u > 1) continue; const a = Math.atan2(ay + ey * u, ax + ex * u); angs.push(a - EPS_A, a + EPS_A); }
    }
    angs.sort((a, b) => a - b);
    const pts = []; let la = -9;
    for (const a of angs) {
      if (a - la < 1e-6) continue; la = a;
      const dx = Math.cos(a), dy = Math.sin(a); let t = cast(s, list, lx, ly, dx, dy, R);
      if (push && t < R) t = Math.min(R, t + push);
      pts.push(lx + dx * t, ly + dy * t);
    }
    return pts;
  }

  // (x, y)가 등불(lx, ly, r) 빛 안인지: 반지름 안이고 둘 사이를 바위가 막지 않음
  function lit(geo, lx, ly, r, x, y) {
    const dx = x - lx, dy = y - ly, d = Math.hypot(dx, dy);
    if (d > r) return false; if (d < 1e-6) return true;
    const list = near(geo, Math.min(lx, x) - 0.1, Math.min(ly, y) - 0.1, Math.max(lx, x) + 0.1, Math.max(ly, y) + 0.1);
    return cast(geo.s, list, lx, ly, dx / d, dy / d, d) >= d - 1e-6;
  }

  // 헬멧 등불 자리 (발바닥 기준). 쓰러져 누우면 낮아짐. 죽었으면 등불이 꺼짐(null). 반지름은 sim.js lampR(남은 기름)
  function lampAt(x, y, face, mode) {
    if (mode === 'dead') return null;
    if (mode === 'stun') return { x: x + face * 0.3, y: y - 0.28 };
    if (mode === 'climb') return { x, y: y - 0.74 };
    return { x: x + face * 0.2, y: y - 0.74 };
  }

  return { build, near, cast, visible, lit, lampAt };
});
