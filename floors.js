// 층마다 무작위 동굴 (8단계). cavegen.js에 그 층의 방 조각(pieces/floor1 · 2 · 3.js)을 넘겨 만들고, 층 번호 · 이름을 붙여요.
// 같은 번호라도 층이 다르면 다른 동굴이에요 (조각이 다르니까). 층 넘어가기(투표 · 붕괴 · 완급)는 아직 없어서
// 시험할 때는 FLOOR=2 · 3이나 큰 화면의 층 단추로 그 층의 무작위 동굴을 바로 켜요.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cavegen.js'), [require('./pieces/floor1.js'), require('./pieces/floor2.js'), require('./pieces/floor3.js')]);
  else root.CaveFloors = factory(root.CaveGen, [root.CavePieces, root.CavePieces2, root.CavePieces3]);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Gen, sets) {
  'use strict';
  // 층마다: 이름 · 숨 가쁜 줄 이름 (3층은 뜨거운 굴)
  const INFO = {
    1: { name: '수정 동굴', thin: '숨 가쁜 구역' },
    2: { name: '버섯 호수', thin: '숨 가쁜 구역' },
    3: { name: '용암굴', thin: '뜨거운 구역' },
  };
  const FLOORS = [1, 2, 3];
  const setOf = (n) => sets.find((s) => s && s.floor === n) || sets[0];
  // 그 층의 방 조각 (more: 편집 화면에서 만든 조각 중 그 층 것. 층을 적지 않은 조각은 1층)
  function piecesOf(n, more) {
    const base = setOf(n).pieces;
    const mine = (more || []).filter((pc) => (pc.floor || 1) === n);
    return mine.length ? [...base, ...mine] : base;
  }
  function generate(seed, n, opts) {
    n = FLOORS.includes(n) ? n : 1;
    opts = Object.assign({}, opts || {});
    const more = opts.more; delete opts.more;
    const info = INFO[n];
    const g = Gen.generate(seed, Object.assign({ pieces: piecesOf(n, more), name: `${info.name} ${n}층` }, opts));
    if (g.ok) {
      g.src.floor = n;
      for (const z of g.src.zones || []) if (z.kind === 'thin' && z.name === '숨 가쁜 구역') z.name = info.thin;
    }
    return g;
  }
  // 무너지는 바닥 검사 (시험 도구가 씀): 봇이 디딜 수 있는 바닥마다 꺼져 떨어진 곳이 2m 안 · 물인지, 거기서 승강기까지 갈 수 있는지 (바닥이 다시 생긴 뒤로 봄)
  // 반환: 문제 목록 (없으면 빈 배열)
  function traps(src, Plan) {
    const rows = src.rows, out = [];
    const B = Plan.board(src), lift = Plan.atLift(B), R = Plan.reachable(src, Plan.starts(B), { plates: true, mask0: 63 });
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++) {
      if (rows[y][x] !== 'C' || !R.has(x, y, 0)) continue;
      const opts = { plates: true, mask0: 63 };
      if (!Plan.search(B, [{ x, y, cl: 0 }], lift, opts)) continue; // (그 바닥에서도 승강기로 못 가는 곳: 봇이 가지 않는 막다른 곳)
      let y2 = y + 1; while (y2 < rows.length && !'#=HCL'.includes(rows[y2][x])) y2++;
      const drop = y2 - y, under = rows[y2 - 1][x];
      if (drop > 2 && under !== '~') out.push(`무너지는 바닥 (${x}, ${y}) 밑으로 ${drop}m`);
      if (under === '$') out.push(`무너지는 바닥 (${x}, ${y}) 밑이 용암`);
      if (!Plan.search(B, [{ x, y: y2, cl: 0 }], lift, opts)) out.push(`무너지는 바닥 (${x}, ${y}) 밑에 갇힘`);
    }
    return out;
  }
  return { FLOORS, INFO, piecesOf, generate, traps };
});
