// 밧줄의 모양 계산. 두 사람 사이의 줄이 바위를 통과하지 않고 모서리에 걸려 꺾이는 것을 여기서 다뤄요.
// 줄 하나는 "A 끝 → 걸린 모서리들 → B 끝"으로 이어지는 꺾은선이에요. 끝이 움직일 때마다
// 그 사이에 스친 모서리가 있으면 걸고(wrap), 줄이 다시 펴지면 풀어요(unwrap). 줄 길이는 이 꺾인 길을 따라 재요.
// 줄은 바위만 피해요. 나무 발판과 사다리는 그냥 지나가요 (사람이 아래에서 뚫고 올라가는 곳이라서).
// sim.js가 쓰고, 여기에는 사람이나 힘 계산이 없어요.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CaveRope = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const OFF = 0.05; // 줄이 모서리에서 떨어져 지나가는 거리 (가로세로 각각). 줄 굵기만큼 띄워 그려지고, 계산도 깔끔해져요
  const TIE = 1e-9; // 계산 오차로 생기는 아주 작은 넘침은 같은 것으로 침
  const rock = (c, x, y) => x < 0 || y < 0 || x >= c.w || y >= c.h || c.tiles[y * c.w + x] === 1;

  // 줄이 걸릴 수 있는 모서리: 격자점 둘레 네 칸 가운데 바위가 딱 하나인 곳 (튀어나온 모서리).
  // 걸리는 점은 모서리에서 바위 반대쪽으로 OFF만큼 띄운 자리.
  function corners(c) {
    if (c.corners) return c.corners;
    const W = c.w + 1, list = new Array(W * (c.h + 1)).fill(null);
    for (let vy = 0; vy <= c.h; vy++) for (let vx = 0; vx <= c.w; vx++) {
      const a = rock(c, vx - 1, vy - 1), b = rock(c, vx, vy - 1), d = rock(c, vx - 1, vy), e = rock(c, vx, vy);
      if (a + b + d + e !== 1) continue;
      const sx = b || e ? 1 : -1, sy = d || e ? 1 : -1; // 바위가 있는 쪽
      list[vy * W + vx] = { x: vx - sx * OFF, y: vy - sy * OFF, vx, vy };
    }
    c.corners = list;
    return list;
  }

  // (x0, y0)에서 (x1, y1)까지 곧게 이었을 때 바위를 지나지 않는지.
  // 바위를 OFF만큼 부풀린 모양으로 봐요. 그러면 걸리는 점(corners)이 부풀린 바위의 꼭짓점과 딱 맞아서,
  // 줄이 꼭짓점을 스치는 순간이 곧 바위에 닿는 순간이 돼요 (띄운 점과 진짜 모서리 사이로 줄이 새지 않음).
  const IN = OFF - 1e-6; // 꼭짓점을 정확히 지나는 줄은 닿지 않은 것으로 침
  function clear(c, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const cx0 = Math.floor(Math.min(x0, x1) - OFF), cx1 = Math.floor(Math.max(x0, x1) + OFF);
    const cy0 = Math.floor(Math.min(y0, y1) - OFF), cy1 = Math.floor(Math.max(y0, y1) + OFF);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      if (!rock(c, cx, cy)) continue;
      // 마디가 부풀린 칸 [cx-IN, cx+1+IN] × [cy-IN, cy+1+IN] 안을 지나는지 (판 자르기)
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < 1e-12) { if (x0 <= cx - IN || x0 >= cx + 1 + IN) continue; }
      else { let a = (cx - IN - x0) / dx, b = (cx + 1 + IN - x0) / dx; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (Math.abs(dy) < 1e-12) { if (y0 <= cy - IN || y0 >= cy + 1 + IN) continue; }
      else { let a = (cy - IN - y0) / dy, b = (cy + 1 + IN - y0) / dy; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (t1 - t0 > 1e-12) return false;
    }
    return true;
  }

  // 새 줄: 두 끝이 서로 보이는 자리에 있을 때
  function create(ax, ay, bx, by) { return { ax, ay, bx, by, pts: [] }; }

  // 꺾인 길을 따라 잰 길이
  function length(r) {
    let x = r.ax, y = r.ay, s = 0;
    for (const p of r.pts) { s += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; }
    return s + Math.hypot(r.bx - x, r.by - y);
  }
  // 끝(end: 0은 A, 1은 B)에서 줄을 따라 처음 만나는 점: 걸린 모서리가 있으면 그 점, 없으면 반대쪽 끝
  function near(r, end) {
    const n = r.pts.length;
    if (n) return r.pts[end ? n - 1 : 0];
    return end ? { x: r.ax, y: r.ay } : { x: r.bx, y: r.by };
  }

  // 줄의 한쪽 끝을 (x1, y1)로 옮김. 옮겨 가는 동안 줄이 스친 모서리는 걸고, 펴진 모서리는 풀어요.
  // 끝이 곧게 움직인다고 보고, 일어난 순서대로 하나씩 처리해요.
  function moveEnd(c, r, end, x1, y1) {
    const cs = corners(c), W = c.w + 1, pts = r.pts;
    let x0 = end ? r.bx : r.ax, y0 = end ? r.by : r.ay;
    const fx = end ? r.ax : r.bx, fy = end ? r.ay : r.by; // 반대쪽 끝 (이번에는 가만히 있음)
    for (let guard = 0; guard < 32; guard++) {
      const dx = x1 - x0, dy = y1 - y0;
      if (dx === 0 && dy === 0) break;
      const n = pts.length, adj = n ? pts[end ? n - 1 : 0] : null;
      const qx = adj ? adj.x : fx, qy = adj ? adj.y : fy;
      // 풀림: 끝에서 가장 가까운 모서리에서 줄이 꺾인 방향이 반대로 넘어가는 순간
      let tu = 2;
      if (adj) {
        const q2 = n > 1 ? pts[end ? n - 2 : 1] : null;
        const ex = qx - (q2 ? q2.x : fx), ey = qy - (q2 ? q2.y : fy);
        const k = end ? adj.s : -adj.s;
        const g0 = k * (ex * (y0 - qy) - ey * (x0 - qx)), g1 = k * (ex * (y1 - qy) - ey * (x1 - qx));
        if (g1 <= 0) tu = g0 <= 0 ? 0 : g0 / (g0 - g1);
      }
      // 걸림: 줄(q → 끝)이 모서리 점을 바위 쪽으로 넘어가는 순간. 가장 먼저 닿는 것.
      // 같은 순간에 여러 모서리에 닿으면 (q에서 보아 한 줄로 늘어선 모서리들) 가까운 것부터 한꺼번에 걺
      let tw = 2, hits = null;
      const vx0 = Math.max(0, Math.ceil(Math.min(qx, x0, x1) - OFF)), vx1 = Math.min(c.w, Math.floor(Math.max(qx, x0, x1) + OFF));
      const vy0 = Math.max(0, Math.ceil(Math.min(qy, y0, y1) - OFF)), vy1 = Math.min(c.h, Math.floor(Math.max(qy, y0, y1) + OFF));
      for (let vy = vy0; vy <= vy1; vy++) for (let vx = vx0; vx <= vx1; vx++) {
        const o = cs[vy * W + vx]; if (!o || o === adj) continue;
        const ox = o.x - qx, oy = o.y - qy;
        const a0 = ox * (y0 - qy) - oy * (x0 - qx), a1 = ox * (y1 - qy) - oy * (x1 - qx);
        // 줄이 어느 쪽으로 넘어가야 바위에 닿는지: 바위는 모서리에서 (vx - o.x, vy - o.y) 쪽.
        // 줄이 바위 한가운데를 곧장 향하면 어느 쪽으로 넘어가도 닿음
        const sr = ox * (vy - o.y) - oy * (vx - o.x);
        const dir = Math.abs(sr) > 1e-12 ? (sr > 0 ? 1 : -1) : (a1 > 0 ? 1 : -1);
        if (!(dir * a1 > 0 && dir * a0 <= TIE)) continue; // 바위 쪽으로 넘어감 (머리카락만큼 넘어가 있던 것도 침)
        const t = dir * a0 <= 0 ? a0 / (a0 - a1) : 0;
        const px = x0 + dx * t - qx, py = y0 + dy * t - qy;
        const od = ox * ox + oy * oy;
        if (ox * px + oy * py <= 0 || od >= px * px + py * py) continue; // 줄이 닿지 않는 자리 (뒤쪽이거나 끝보다 멀리)
        if (t < tw - 1e-9) { tw = t; hits = [[od, o, dir]]; }
        else if (t <= tw + 1e-9) hits.push([od, o, dir]);
      }
      if (tu > 1 && !hits) break;
      if (tu <= 1 && (!hits || tu <= tw)) {
        x0 += dx * tu; y0 += dy * tu;
        if (end) pts.pop(); else pts.shift();
      } else {
        x0 += dx * tw; y0 += dy * tw;
        hits.sort((p, q) => p[0] - q[0]);
        for (const [, o, dir] of hits) {
          const p = { x: o.x, y: o.y, vx: o.vx, vy: o.vy, s: end ? dir : -dir, o };
          if (end) pts.push(p); else pts.unshift(p);
        }
      }
    }
    if (end) { r.bx = x1; r.by = y1; } else { r.ax = x1; r.ay = y1; }
  }

  // 줄을 새로 놓음: 두 끝 사이의 가장 짧은 길을 찾아 그 길로 걸쳐 놓아요.
  // (사람이 빠져서 앞뒤 사람을 다시 이을 때, 순간이동 뒤, 계산이 어긋났을 때 쓰는 복구용)
  // 가까운 둘레(7m)에서 먼저 찾고, 없으면 동굴 전체에서 찾음
  function route(c, r) {
    r.pts.length = 0;
    if (clear(c, r.ax, r.ay, r.bx, r.by)) return true;
    return routeIn(c, r, 7) || routeIn(c, r, Math.max(c.w, c.h));
  }
  function routeIn(c, r, M) {
    const cs = corners(c), W = c.w + 1;
    const x0 = Math.max(0, Math.floor(Math.min(r.ax, r.bx)) - M), x1 = Math.min(c.w, Math.ceil(Math.max(r.ax, r.bx)) + M);
    const y0 = Math.max(0, Math.floor(Math.min(r.ay, r.by)) - M), y1 = Math.min(c.h, Math.ceil(Math.max(r.ay, r.by)) + M);
    const nodes = [{ x: r.ax, y: r.ay }, { x: r.bx, y: r.by }];
    for (let vy = y0; vy <= y1; vy++) for (let vx = x0; vx <= x1; vx++) { const o = cs[vy * W + vx]; if (o) nodes.push(o); }
    const N = nodes.length, dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
    dist[0] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === 1) break;
      done[u] = true;
      for (let v = 0; v < N; v++) {
        if (done[v]) continue;
        const d = best + Math.hypot(nodes[v].x - nodes[u].x, nodes[v].y - nodes[u].y);
        if (d < dist[v] && clear(c, nodes[u].x, nodes[u].y, nodes[v].x, nodes[v].y)) { dist[v] = d; prev[v] = u; }
      }
    }
    if (prev[1] < 0) return false; // 길을 못 찾음 (곧게 이어 둠)
    const path = [];
    for (let v = prev[1]; v > 0; v = prev[v]) path.unshift(nodes[v]);
    let px = r.ax, py = r.ay;
    for (let i = 0; i < path.length; i++) {
      const o = path[i], nx = i + 1 < path.length ? path[i + 1].x : r.bx, ny = i + 1 < path.length ? path[i + 1].y : r.by;
      const turn = (o.x - px) * (ny - o.y) - (o.y - py) * (nx - o.x);
      if (Math.abs(turn) < 1e-9) continue; // 꺾이지 않는 점은 뺌
      r.pts.push({ x: o.x, y: o.y, vx: o.vx, vy: o.vy, s: turn > 0 ? 1 : -1, o });
      px = o.x; py = o.y;
    }
    return true;
  }
  // 두 끝을 새 자리에 놓고 줄을 다시 걸침 (순간이동)
  function reset(c, r, ax, ay, bx, by) { r.ax = ax; r.ay = ay; r.bx = bx; r.by = by; return route(c, r); }

  // 시험용: 줄의 모든 마디가 바위를 지나지 않는지. 문제가 있으면 무엇이 틀렸는지 글로 돌려줌
  function check(c, r) {
    let x = r.ax, y = r.ay;
    const all = r.pts.concat([{ x: r.bx, y: r.by }]);
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (!(isFinite(p.x) && isFinite(p.y))) return '줄의 점이 숫자가 아님';
      if (!clear(c, x, y, p.x, p.y)) return `줄이 바위를 지남 (${x.toFixed(2)}, ${y.toFixed(2)}) → (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`;
      x = p.x; y = p.y;
    }
    if (r.pts.length > 40) return '걸린 모서리가 너무 많음';
    // 걸린 모서리마다 줄이 정말 그쪽으로 꺾여 있는지 (펴진 줄이 모서리에 남아 있지 않은지)
    let px = r.ax, py = r.ay;
    for (let i = 0; i < r.pts.length; i++) {
      const p = r.pts[i], n = i + 1 < r.pts.length ? r.pts[i + 1] : { x: r.bx, y: r.by };
      const turn = (p.x - px) * (n.y - p.y) - (p.y - py) * (n.x - p.x);
      if (turn * p.s < -1e-6) return `모서리 (${p.vx}, ${p.vy})에서 줄이 반대로 꺾임`;
      px = p.x; py = p.y;
    }
    return null;
  }

  return { OFF, corners, clear, create, length, near, moveEnd, route, reset, check };
});
