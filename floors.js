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
  // 무너지는 바닥 검사 (시험 도구 · 편집 화면 · 서버가 씀): 봇이 디딜 수 있는 바닥마다 꺼져 떨어진 곳이 2m 안 · 물인지, 거기서 승강기까지 갈 수 있는지 (바닥이 다시 생긴 뒤로 봄)
  // side: 옆방 조각을 검사할 때 (승강기가 없으니 들어온 곳까지). 반환: 문제 목록 (없으면 빈 배열)
  function traps(src, Plan, side) {
    const rows = src.rows, out = [];
    const B = Plan.board(src), st = Plan.starts(B), R = Plan.reachable(src, st, { plates: true, mask0: 63 });
    const lift = side ? (x, y) => st.some((s) => s.x === x && s.y === y) : Plan.atLift(B);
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
  // 방 조각의 위험 글자 규칙 (pieces/floor2.js · floor3.js 머리 주석과 같음). 반환: 문제 목록
  //   ~ $  물 · 용암: 밑이 바위(또는 같은 글자), 사다리 줄 · 출입구 · 밧줄 방 안이 아님
  //   C    무너지는 바닥: 위가 비어 있고, 사다리 줄 · 사다리 바로 위아래가 아니고, 위에 출발 · 승강기 · 발판 · 열쇠 · 문 · 상자가 없음
  //   Y    용암 틈: 밑이 바위, 사다리 줄 · 출입구 · 밧줄 방 안이 아님, 옆 칸이 사다리 굴(밑으로 이어지는 사다리)이나 용암이 아님
  //   B    박쥐 둥지: 위가 바위, 사다리 줄이 아님
  function rules(pc) {
    const rows = pc.rows, H = rows.length, W = rows[0].length, out = [];
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : rows[y][x]);
    const ladCols = new Set();
    for (let x = 0; x < W; x++) { if (rows[0][x] === '^' || rows[H - 1][x] === 'v') ladCols.add(x); for (let y = 0; y < H; y++) if (rows[y][x] === 'H') ladCols.add(x); }
    // 사다리 굴: 그 칸부터 밑으로 사다리가 이어지는 자리
    const ladderBelow = (x, y) => { for (let yy = y; yy < H; yy++) { const c = at(x, yy); if (c === 'H' || (c === 'v' && yy === H - 1)) return true; if (c !== ' ' && c !== '^') return false; } return false; };
    const inRoom = (x, y) => (pc.rooms || []).some((r) => x + 0.5 >= r.x0 && x + 0.5 <= r.x1 && y + 0.5 >= r.y0 && y + 0.5 <= r.y1);
    const exitCell = (x, y) => (x === 0 || x === W - 1) && (y % 10) >= 6 && (y % 10) <= 8;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = rows[y][x], here = `${c}(${x},${y})`;
      if (c === '~' || c === '$') {
        const b = at(x, y + 1); if (!(b === '#' || b === c)) out.push(`${here} 밑이 바위가 아님`);
        if (ladCols.has(x)) out.push(`${here} 사다리 줄`);
        if (exitCell(x, y)) out.push(`${here} 출입구`);
        if (inRoom(x, y)) out.push(`${here} 밧줄 방 안`);
      } else if (c === 'C') {
        if ('#C'.includes(at(x, y - 1))) out.push(`${here} 위가 막힘`);
        if (ladCols.has(x)) out.push(`${here} 사다리 줄`);
        if (at(x, y + 1) === 'H' || at(x, y - 1) === 'H') out.push(`${here} 사다리 위 · 아래`);
        if ('SEPKDRL'.includes(at(x, y - 1))) out.push(`${here} 위에 ${at(x, y - 1)}`);
      } else if (c === 'Y') {
        if (at(x, y + 1) !== '#') out.push(`${here} 밑이 바위가 아님`);
        if (ladCols.has(x)) out.push(`${here} 사다리 줄`);
        if (inRoom(x, y)) out.push(`${here} 밧줄 방 안`);
        if (exitCell(x, y)) out.push(`${here} 출입구`);
        for (const d of [-1, 1]) {
          if (ladderBelow(x + d, y)) out.push(`${here} 옆이 사다리 굴`);
          if (at(x + d, y) === '$' || at(x + d, y + 1) === '$') out.push(`${here} 옆이 용암`);
        }
      } else if (c === 'B') {
        if (at(x, y - 1) !== '#') out.push(`${here} 위가 바위가 아님`);
        if (ladCols.has(x)) out.push(`${here} 사다리 줄`);
      }
    }
    return out;
  }
  // 조각 하나 검사 (편집 화면 · 서버 · tools/floorcheck.js): 출입구 사이 길(cavegen.checkPiece) + 위험 글자 규칙 + 무너지는 바닥 함정
  // 반환: { res (checkPiece 결과), probs (규칙 · 함정 문제 글), ok }
  function checkPiece(pc, Plan) {
    let res; try { res = Gen.checkPiece(pc); } catch (e) { res = [{ ok: false, why: e.message }]; }
    const probs = rules(pc);
    if (pc.rows.join('').includes('C')) {
      const seen = new Set();
      for (const r of res) if (r.ok && r.src) for (const t of traps(r.src, Plan, r.to === '-')) seen.add(`${r.from}${r.to !== '-' ? '→' + r.to : ''}: ${t}`);
      probs.push(...[...seen].slice(0, 4));
    }
    return { res, probs, ok: res.length > 0 && res.every((r) => r.ok) && !probs.length };
  }
  return { FLOORS, INFO, piecesOf, generate, traps, rules, checkPiece };
});
