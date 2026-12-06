// rope.js 모양 계산만 따로 시험
const S = require('../sim.js'), R = require('../rope.js');
let bad = 0; const ok = (c, m, d) => { if (!c) bad++; console.log(`  ${c ? '✓' : '✗'} ${m}${d ? '  (' + d + ')' : ''}`); };
// 1) 턱 너머로 내려가기: A는 턱 위에 서 있고 B가 턱 밖으로 나가 아래로
{
  const c = S.parseCave({ rows: ['##########', '#        #', '#        #', '####     #', '####     #', '####     #', '####     #', '##########'] });
  const r = R.create(2.5, 2.55, 3.0, 2.55);
  // B가 오른쪽으로 걸어 턱 밖으로 (x 4.5), 아래로 떨어짐 (y 6.5), 왼쪽 벽에 붙음 (x 4.3)
  for (let i = 0; i <= 30; i++) R.moveEnd(c, r, 1, 3 + i * 0.05, 2.55);
  ok(r.pts.length === 0, '턱 위에서는 걸리지 않음');
  for (let i = 0; i <= 80; i++) R.moveEnd(c, r, 1, 4.5, 2.55 + i * 0.05);
  ok(r.pts.length === 1 && r.pts[0].vx === 4 && r.pts[0].vy === 3, '턱 아래로 내려가면 턱 모서리에 걸림', JSON.stringify(r.pts.map((p) => [p.x, p.y, p.s])));
  ok(R.check(c, r) === null, '줄이 바위를 지나지 않음', `길이 ${R.length(r).toFixed(3)}`);
  for (let i = 0; i <= 4; i++) R.moveEnd(c, r, 1, 4.5 - i * 0.04, 6.55);
  ok(r.pts.length === 1 && R.check(c, r) === null, '벽 쪽으로 붙어도 그대로');
  // A가 턱 끝으로 걸어와 뛰어내림: 풀려야 함
  for (let i = 0; i <= 24; i++) R.moveEnd(c, r, 0, 2.5 + i * 0.05, 2.55);
  ok(r.pts.length === 1, 'A가 턱 끝(3.7)까지 와도 아직 걸려 있음', `A x ${r.ax.toFixed(2)}`);
  for (let i = 0; i <= 16; i++) R.moveEnd(c, r, 0, 3.7 + i * 0.05, 2.55);
  ok(r.pts.length === 0, 'A가 턱 밖으로 나가 줄이 곧게 펴지면 풀림', `A x ${r.ax.toFixed(2)}`);
  for (let i = 0; i <= 60; i++) R.moveEnd(c, r, 0, 4.5, 2.55 + i * 0.05);
  ok(r.pts.length === 0 && R.check(c, r) === null, 'A도 내려오면 풀림');
  // 다시 B가 올라가 턱 위로: 반대 방향으로 걸림
  for (let i = 0; i <= 80; i++) R.moveEnd(c, r, 1, 4.34, 6.55 - i * 0.05);
  for (let i = 0; i <= 40; i++) R.moveEnd(c, r, 1, 4.34 - i * 0.05, 2.55);
  ok(r.pts.length === 1 && r.pts[0].vx === 4 && R.check(c, r) === null, 'B가 올라가 턱 위로 가면 다시 걸림', JSON.stringify(r.pts.map((p) => [p.x, p.y, p.s])));
}
// 2) 기둥을 한 바퀴 돌기
{
  const rows = ['#########', '#       #', '#       #', '#       #', '#   #   #', '#       #', '#       #', '#       #', '#########'];
  const c = S.parseCave({ rows });
  const r = R.create(2.5, 4.5, 2.6, 4.5);
  const path = []; // 기둥(4,4) 둘레를 시계 방향으로 한 바퀴 반
  for (let k = 0; k <= 600; k++) { const a = Math.PI + k / 400 * 2 * Math.PI; path.push([4.5 + 2 * Math.cos(a), 4.5 + 2 * Math.sin(a)]); }
  let maxPts = 0, err = null;
  for (const [x, y] of path) { R.moveEnd(c, r, 1, x, y); maxPts = Math.max(maxPts, r.pts.length); err = err || R.check(c, r); }
  ok(!err && maxPts >= 4, '기둥을 돌면 모서리에 차례로 걸림', `가장 많이 걸렸을 때 ${maxPts}곳, 지금 ${r.pts.length}곳, 길이 ${R.length(r).toFixed(2)}`);
  // 되돌아가면 다 풀림
  for (let k = path.length - 1; k >= 0; k--) { R.moveEnd(c, r, 1, path[k][0], path[k][1]); err = err || R.check(c, r); }
  ok(!err && r.pts.length === 0, '되돌아가면 다 풀림', `${r.pts.length}곳`);
}
// 3) 마구 움직이기: 두 끝이 빈 곳을 아무렇게나 돌아다녀도 줄이 바위를 지나지 않는지 + 가장 짧은 길과 견줌
{
  const T = require('../testcave.js'); const c = S.parseCave(T);
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const free = (x, y) => { for (const [dx, dy] of [[0, 0], [0.3, 0.45], [-0.3, 0.45], [0.3, -0.45], [-0.3, -0.45]]) if (S.solid(c, Math.floor(x + dx), Math.floor(y + dy))) return false; return true; };
  let errs = 0, steps = 0, wraps = 0, first = null, worse = 0, cmp = 0;
  const GAMES = Number(process.argv[2]) || 300;
  for (let g = 0; g < GAMES; g++) {
    let ax, ay; do { ax = 1 + rnd() * 38; ay = 1 + rnd() * 38; } while (!free(ax, ay));
    const r = R.create(ax, ay, ax, ay); const e = [[ax, ay], [ax, ay]], v = [[0, 0], [0, 0]];
    for (let i = 0; i < 4000; i++) {
      for (let k = 0; k < 2; k++) {
        if (i % 40 === 0) { const a = rnd() * 6.283, sp = rnd() * (g % 3 ? 0.12 : 0.3); v[k] = [Math.cos(a) * sp, Math.sin(a) * sp]; }
        let nx = e[k][0] + v[k][0], ny = e[k][1] + v[k][1];
        if (!free(nx, e[k][1])) nx = e[k][0];
        R.moveEnd(c, r, k, nx, e[k][1]);
        if (!free(nx, ny)) ny = e[k][1];
        R.moveEnd(c, r, k, nx, ny); e[k] = [nx, ny];
      }
      steps++; wraps += r.pts.length;
      const er = R.check(c, r); if (er) { errs++; first = first || `${g}판 ${i}번째: ${er}`; break; }
      if (i % 500 === 499) { // 걸친 길이 ≥ 가장 짧은 길
        const q = R.create(0, 0, 0, 0); R.reset(c, q, r.ax, r.ay, r.bx, r.by); cmp++;
        if (R.length(q) > R.length(r) + 1e-6) worse++;
      }
    }
  }
  ok(errs === 0, `${GAMES}판 × 4000걸음 아무렇게나 움직여도 줄이 바위를 지나지 않음`, first || `걸음마다 평균 ${(wraps / steps).toFixed(2)}곳에 걸림`);
  ok(worse === 0, '걸친 줄이 가장 짧은 길보다 짧은 적 없음', `${cmp}번 견줌`);
}
console.log(bad ? `\n✗ ${bad}개 실패` : '\n모두 통과');
