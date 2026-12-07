// 화면 없이 계산만으로 하는 자동 시험. 숫자가 기획대로인지, 조작 보정이 먹는지, 시험 동굴을 끝까지 갈 수 있는지,
// 아무렇게나 눌러도 바위에 끼거나 튀지 않는지를 봐요. 밧줄로 이었을 때도 같은 것을 봐요.
// 4단계: 보석 · 낙석 · 승강기 · 결과, 1층을 봇으로 끝까지, 1층에서 마구 누르기 (보석 수가 안 맞는 일이 없는지)
//   node tools/check.js          → 전부 (40초쯤). 등불 기름 · 빛과 그림자 계산도 봐요
//   node tools/check.js 1000     → 마구 누르기를 1000판으로 (기본 200판, 밧줄로 이은 마구 누르기는 그 1/3)
// 밧줄 모양 계산만 따로 오래 돌려 보려면 node tools/ropegeo.js
'use strict';
const S = require('../sim.js');
const Rope = require('../rope.js');
const TestCave = require('../testcave.js');
const RopeCave = require('../ropecave.js');
const Floor1 = require('../floor1.js');
const Pilot = require('../pilot.js');
const Light = require('../light.js');

const H = S.P.H;
let failed = 0;
function ok(cond, name, detail) { if (!cond) failed++; console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? '  (' + detail + ')' : ''}`); }
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// 작은 시험용 동굴: 글자 지도로 만들고, 'S' 자리에 한 명을 세움
function mk(rows) { const w = S.createWorld({ rows }); const p = S.addPlayer(w, 1); w.ev.length = 0; return { w, p }; }
function run(w, sec, each) { const n = Math.round(sec / H); for (let i = 0; i < n; i++) { if (each && each(i * H) === false) return; S.step(w); } }
const evs = (w, k) => w.ev.filter((e) => e.k === k).length;
function flat(wd) { return ['#'.repeat(wd), ...Array(6).fill('#' + ' '.repeat(wd - 2) + '#'), '#S' + ' '.repeat(wd - 3) + '#', '#'.repeat(wd)]; }

console.log('\n숫자');
{
  const { w, p } = mk(flat(30));
  const y0 = p.y; S.pressJump(p); let top = y0; run(w, 1, () => { top = Math.min(top, p.y); });
  ok(near(y0 - top, 1.6, 0.01), '점프 높이 1.6 m', (y0 - top).toFixed(3) + ' m');
}
{
  const { w, p } = mk(flat(30));
  S.setInput(p, 1, 0); run(w, 1);
  const v = p.vx, x0 = p.x; run(w, 1);
  ok(near(v, 5, 1e-6) && near(p.x - x0, 5, 0.01), '걷는 속도 초당 5 m', `${(p.x - x0).toFixed(2)} m`);
  const xj = p.x; S.pressJump(p); S.step(w); let air = 0; run(w, 2, () => { if (p.ground) return false; air += H; });
  ok(near(p.x - xj, 3.0, 0.1), '달리며 뛴 거리 약 3 m', `${(p.x - xj).toFixed(2)} m, 떠 있는 시간 ${air.toFixed(2)}초`);
  S.setInput(p, 0.4, 0); run(w, 1);
  ok(p.vx > 1 && p.vx < 4, '스틱을 조금만 밀면 천천히', `초당 ${p.vx.toFixed(1)} m`);
}
{
  const { w, p } = mk(['####', '#H #', '#H #', '#H #', '#H #', '#H #', '#H #', '#HS#', '####']);
  S.setInput(p, -1, 0); run(w, 0.3); S.setInput(p, 0, -1); run(w, 0.3);
  const y0 = p.y; run(w, 1);
  ok(p.climb && near(y0 - p.y, 3, 0.01), '사다리 속도 초당 3 m', `${(y0 - p.y).toFixed(2)} m`);
}

console.log('\n넘는 것과 못 넘는 것');
// 턱 높이 k m 앞에서, 떨어진 거리를 바꿔 가며 뛰어 봄
function stepTry(k, startX) {
  const rows = ['#'.repeat(16), ...Array(7).fill('#' + ' '.repeat(14) + '#'), '#'.repeat(16)];
  for (let i = 0; i < k; i++) rows[7 - i] = '#' + ' '.repeat(8) + '######' + '#';
  const w = S.createWorld({ rows }); const p = S.addPlayer(w, 1);
  p.x = startX; p.y = 8; S.setInput(p, 1, 0);
  let jumped = false;
  run(w, 3, (t) => { if (!jumped && t >= 0.2) { S.pressJump(p); jumped = true; } });
  return p.ground && p.y <= 8 - k + 1e-6 && p.x > 9;
}
{
  let ok1 = 0, n = 0, ok2 = 0;
  for (let x = 4; x <= 8.6; x += 0.05) { n++; if (stepTry(1, x)) ok1++; if (stepTry(2, x)) ok2++; }
  ok(ok1 >= n * 0.6, '1m 턱은 점프로 올라감', `뛰는 자리 ${n}곳 가운데 ${ok1}곳에서 성공`);
  ok(ok2 === 0, '2m 턱은 어디서 뛰어도 못 올라감', `${n}곳 가운데 ${ok2}곳`);
}
// 같은 높이의 틈: 끝에서 뛰는 순간을 바꿔 가며, 가장 넓게 건너는 폭
function gapTry(gap, late) {
  const wd = 14 + gap;
  const rows = ['#'.repeat(wd), ...Array(6).fill('#' + ' '.repeat(wd - 2) + '#')];
  rows.push('#######' + ' '.repeat(gap) + '#'.repeat(wd - 7 - gap), ...Array(6).fill('#######' + ' '.repeat(gap) + '#'.repeat(wd - 7 - gap)), '#'.repeat(wd));
  const w = S.createWorld({ rows }); const p = S.addPlayer(w, 1);
  p.x = 2; p.y = 7; S.setInput(p, 1, 0);
  let jumped = false;
  run(w, 4, () => { if (!jumped && p.x >= 7 + late) { S.pressJump(p); jumped = true; } });
  return p.ground && near(p.y, 7, 1e-6) && p.x > 7 + gap;
}
{
  const wide = (g) => { for (let late = -0.3; late <= 1.2; late += 0.05) if (gapTry(g, late)) return true; return false; };
  const span = (g) => { let n = 0; for (let late = -1.5; late <= 1.2; late += 0.05) if (gapTry(g, late)) n++; return n * 0.05; };
  ok(span(2) >= 1, '2m 틈: 뛰는 자리에 여유가 넉넉함', `끝에서 앞뒤 ${span(2).toFixed(2)} m 안 어디서 뛰어도 건넘`);
  ok(gapTry(3, 0) && span(3) >= 0.5, '3m 틈: 끝에서 뛰면 건넘', `여유 ${span(3).toFixed(2)} m`);
  let max = 0; for (let g = 1; g <= 7; g++) if (wide(g)) max = g;
  ok(max >= 3 && max <= 4, '건널 수 있는 가장 넓은 틈', `${max} m (가장 늦게 뛰었을 때)`);
}

console.log('\n조작 보정');
function coyote(delay) {
  const { w, p } = mk(['##########', '#        #', '#        #', '#S       #', '####     #', '####     #', '####     #', '####     #', '##########']);
  S.setInput(p, 1, 0); let left = -1, jumped = false;
  run(w, 2, () => { if (left < 0 && !p.ground) left = 0; else if (left >= 0) left += H; if (!jumped && left >= delay) { S.pressJump(p); jumped = true; } });
  return evs(w, 'jump') === 1;
}
ok(coyote(0.12) && !coyote(0.18), '늦게 눌러도 뛴다: 발판을 벗어나고 0.15초까지', '0.12초 뒤 ○, 0.18초 뒤 ✗');
function buffer(early) {
  const { w, p } = mk(flat(12));
  S.pressJump(p); S.step(w); let t = 0, pressed = false, jumps = 0;
  const total = S.jumpInfo().time;
  run(w, 2, () => { t += H; if (!pressed && t >= total - early) { S.pressJump(p); pressed = true; } });
  jumps = evs(w, 'jump');
  return jumps === 2;
}
ok(buffer(0.12) && !buffer(0.18), '미리 눌러도 뛴다: 착지 0.15초 전부터', '0.12초 전 ○, 0.18초 전 ✗');
// 턱 윗면에 short만큼 못 미치는 높이에서 벽으로 밀며 떨어짐
function ledge(short) {
  const { w, p } = mk(['########', '#      #', '#      #', '#      #', '#   ####', '#   ####', '#S  ####', '########']);
  p.x = 3.6; p.y = 4 + short - 0.2; p.ground = false; p.vy = 2; p.fallFrom = p.y; S.setInput(p, 1, 0);
  run(w, 0.5);
  return p.ground && near(p.y, 4, 1e-6) && evs(w, 'ledge') === 1;
}
ok(ledge(0.25) && !ledge(0.4), '모서리에 닿으면 올라선다: 0.3 m 못 미쳐도', '0.25 m ○, 0.40 m ✗');
// 머리 위 모서리에 over만큼 걸린 채 뛰어오름
function nudge(over) {
  const { w, p } = mk(['########', '#      #', '#      #', '####   #', '#      #', '#S     #', '########']);
  p.x = 4 + 0.3 - over; S.pressJump(p);
  let top = p.y; run(w, 0.6, () => { top = Math.min(top, p.y); });
  return 6 - top > 1.5;
}
ok(nudge(0.2) && !nudge(0.35), '머리가 모서리에 걸리면 비켜 준다: 0.25 m까지', '0.20 m ○, 0.35 m ✗');

console.log('\n사다리와 발판');
{
  const { w, p } = mk(['#######', '#     #', '#     #', '#  H###', '#  H###', '#  H###', '#S H###', '#######']);
  S.setInput(p, 1, 0); run(w, 0.32); S.setInput(p, 0, -1); run(w, 2);
  ok(!p.climb && p.ground && near(p.y, 3, 1e-6) && evs(w, 'top') === 1, '사다리 끝까지 오르면 위에 올라섬', `y ${p.y}`);
  S.setInput(p, 1, 0); run(w, 0.4);
  ok(p.ground && near(p.y, 3, 1e-6) && p.x > 4.5, '사다리 꼭대기에서 옆 바닥으로 걸어 나감');
  S.setInput(p, -1, 0); run(w, 0.25); S.setInput(p, 0, 0); run(w, 0.2); p.x = 3.5; S.setInput(p, 0, 1); run(w, 0.5);
  ok(p.climb && p.y > 3.5, '사다리 꼭대기에 서서 스틱을 아래로 하면 내려감', `y ${p.y.toFixed(2)}`);
  run(w, 2);
  ok(!p.climb && p.ground && near(p.y, 7, 1e-6), '바닥에 닿으면 내려섬');
  S.setInput(p, 0, -1); run(w, 0.5); S.setInput(p, -1, 0); run(w, 0.3);
  ok(p.climb, '디딜 곳이 없으면 옆으로 밀어도 매달려 있음');
  const yb = p.y; S.pressJump(p); run(w, 0.05);
  ok(!p.climb && p.vx < 0 && p.y < yb, '사다리에서 점프하면 스틱 쪽으로 뛰어내림');
}
{
  const { w, p } = mk(['#####', '# H #', '# H #', '# H #', '#   #', '#S  #', '#####']);
  p.x = 2.5; S.setInput(p, 0, -1); run(w, 0.1);
  ok(!p.climb, '머리 위로 떨어져 있는 사다리는 서서는 못 잡음');
  S.pressJump(p); run(w, 0.4);
  ok(p.climb, '뛰어서 스틱을 위로 하면 공중에서 잡음', `y ${p.y.toFixed(2)}`);
  run(w, 2);
  ok(p.climb && near(p.y, 1.9, 0.01), '천장에 닿으면 멈춤', `y ${p.y.toFixed(2)}`);
  S.setInput(p, 0, 1); run(w, 3);
  ok(p.climb && near(p.y, 4.45, 0.03), '사다리 맨 아래에서는 손이 걸린 채 매달림', `y ${p.y.toFixed(2)}`);
  S.pressJump(p); run(w, 0.5);
  ok(!p.climb && p.ground, '아래로 + 점프면 그냥 놓고 내려옴');
}
{
  const { w, p } = mk(['######', '#    #', '#    #', '#    #', '#    #', '#S== #', '######']);
  p.x = 2.5; S.pressJump(p); run(w, 0.3); const through = p.y < 5; run(w, 0.5);
  ok(through && p.ground && near(p.y, 5, 1e-6), '발판은 아래에서 뚫고 올라가 위에 내려섬', `y ${p.y}`);
  S.setInput(p, 1, 0); run(w, 0.1); S.setInput(p, -1, 0); run(w, 0.1); S.setInput(p, 0, 0); run(w, 0.2);
  ok(p.ground && near(p.y, 5, 1e-6), '발판 위를 걸어 다님');
  S.setInput(p, 0, 1); run(w, 0.6);
  ok(p.ground && near(p.y, 6, 1e-6) && evs(w, 'drop') === 1, '발판 위에서 스틱을 아래로 하면 내려감', `y ${p.y}`);
}
{
  // 발판이 1m 간격으로 세 겹: 한 번 내려가면 바로 아래 발판에 다시 서야 함
  const { w, p } = mk(['#####', '#   #', '# S #', '#===#', '#   #', '#===#', '#   #', '#===#', '#   #', '#####']);
  S.setInput(p, 0, 1); run(w, 0.5);
  ok(p.ground && near(p.y, 5, 1e-6), '겹친 발판에서는 한 번에 한 겹씩 내려감', `y ${p.y}`);
  run(w, 0.4); S.setInput(p, 0, 0); run(w, 0.5);
  ok(p.ground && near(p.y, 7, 1e-6) && evs(w, 'drop') === 2, '계속 누르고 있으면 다음 겹으로', `y ${p.y}`);
}

console.log('\n낙하와 기절');
function fall(hgt, jump) {
  const rows = ['#'.repeat(10), '#        #', '#        #', '#S       #'];
  for (let i = 0; i < hgt; i++) rows.push('####     #');
  rows.push('#'.repeat(10));
  const w = S.createWorld({ rows }); const p = S.addPlayer(w, 1); w.ev.length = 0;
  S.setInput(p, 1, 0); let j = false;
  run(w, 3, () => { if (jump && !j && p.x > 3.6) { S.pressJump(p); j = true; } });
  return p.stun > 0;
}
ok(!fall(1) && !fall(2), '1 m, 2 m에서 떨어지면 멀쩡함');
ok(fall(3) && fall(4), '3 m, 4 m에서 떨어지면 기절');
ok(!fall(2, true) && fall(3, true), '2 m 턱에서는 뛰어내려도 멀쩡하고 3 m 턱은 기절 (딛고 있던 높이에서 잼)');
{
  const rows = ['#'.repeat(12), '#          #', '#          #', '#SS        #', '####       #', '####       #', '####       #', '####       #', '####       #', '#'.repeat(12)];
  const w = S.createWorld({ rows }); const a = S.addPlayer(w, 1), b = S.addPlayer(w, 2); w.ev.length = 0;
  S.setInput(a, 1, 0); run(w, 1.2); S.setInput(a, 1, 0); S.pressJump(a);
  const x0 = a.x; run(w, 1);
  ok(a.stun > 0 && near(a.x, x0, 0.3) && evs(w, 'jump') === 0, '기절한 동안에는 조작이 안 먹힘');
  let t = 1; w.ev.length = 0; run(w, 70, () => { if (a.dead) return false; t += H; });
  ok(a.dead && evs(w, 'die') === 1 && evs(w, 'wake') === 0 && near(t, S.P.DIE_T, 0.7), `기절은 저절로 풀리지 않고, ${S.P.DIE_T}초 안에 아무도 안 오면 사망`, `기절하고 ${t.toFixed(1)}초쯤`);
  b.x = a.x + 0.4; b.y = a.y; b.ground = true; b.fallFrom = b.y; run(w, 3);
  ok(a.dead && !(a.stun > 0) && evs(w, 'wake') === 0, '죽은 사람은 동료가 옆에 와도 일어나지 않음');
  S.respawn(w, a);
  ok(!a.dead && a.o2 === S.P.O2_MAX, '처음 자리로 돌아가면 다시 살아나고 산소도 가득');
  // 다시 떨어뜨리고 동료가 옆에 감
  S.respawn(w, b); S.setInput(a, 1, 0); run(w, 1.2); S.setInput(a, 0, 0);
  b.x = a.x + 0.6; b.y = a.y; b.ground = true; b.fallFrom = b.y; // 동료가 옆에 옴
  let t2 = 0, by = 0; run(w, 6, () => { for (const e of w.ev) if (e.k === 'wake') by = e.by; if (!(a.stun > 0)) return false; t2 += H; });
  for (const e of w.ev) if (e.k === 'wake') by = e.by;
  ok(by === 2 && near(t2, 2, 0.05), '동료가 옆에 2초 서 있으면 일어남', `동료가 온 뒤 ${t2.toFixed(1)}초, 일으킨 사람 ${by}번`);
  // 사망 1초 전에 동료가 와도, 일으켜 주는 동안은 시간이 멈춰서 살아남
  S.respawn(w, a); S.respawn(w, b); S.setInput(a, 1, 0); run(w, 1.2); S.setInput(a, 0, 0);
  run(w, S.P.DIE_T - 1.5); const left = a.stun;
  b.x = a.x + 0.6; b.y = a.y; b.ground = true; b.fallFrom = b.y; run(w, 3);
  ok(!a.dead && !(a.stun > 0), '사망 직전에 와도 일으켜 주는 동안은 시간이 멈춤', `동료가 왔을 때 ${left.toFixed(1)}초 남음`);
  S.respawn(w, a); S.respawn(w, b); w.ev.length = 0;
  S.setInput(a, 1, 0); S.setInput(b, 1, 0); run(w, 2);
  ok(a.stun > 0 && b.stun > 0 && evs(w, 'wipe') === 1, '모두 쓰러지면 실패를 한 번 알림');
  S.respawn(w, a); run(w, 0.1);
  ok(!w.wiped, '누가 다시 일어서면 실패가 풀림');
}

console.log('\n산소');
{
  const { w, p } = mk(flat(40));
  run(w, 5);
  ok(p.o2 === S.P.O2_MAX, '처음 움직이기 전에는 산소가 줄지 않음 (출발 자리에서 기다리는 동안)');
  S.setInput(p, 0.5, 0); run(w, 10);
  ok(near(p.o2, S.P.O2_MAX - 10, 0.05), '움직이기 시작하면 1초에 1초씩 줆', `10초 뒤 ${p.o2.toFixed(1)}초 남음`);
  S.setInput(p, 0, 0); w.ev.length = 0; let t = 0; run(w, S.P.O2_MAX, () => { if (p.stun > 0) return false; t += H; });
  ok(p.stun > 0 && p.o2 === 0 && w.ev.some((e) => e.k === 'stun' && e.o2) && evs(w, 'o2low') === 1, '산소를 다 쓰면 숨이 막혀 쓰러짐 (얼마 안 남으면 한 번 알림)', `${(t + 10).toFixed(1)}초에 쓰러짐`);
}
{
  const { w, p: A } = mk(flat(40)); const B = S.addPlayer(w, 2);
  A.go = true; A.o2 = 0.05; run(w, 0.2);
  B.x = A.x + 0.5; B.y = A.y; B.o2 = 40; let by = 0; w.ev.length = 0;
  run(w, 3, () => { for (const e of w.ev) if (e.k === 'wake') by = e; if (!(A.stun > 0)) return false; });
  for (const e of w.ev) if (e.k === 'wake') by = e;
  ok(!(A.stun > 0) && near(A.o2, B.o2, 0.05) && near(A.o2 + B.o2, 40, 0.01) && by && by.o2 > 0, '산소가 떨어져 쓰러진 동료를 일으키면 내 산소를 반 나눠 줌', `둘 다 ${A.o2.toFixed(1)}초`);
}
{
  const rows = flat(30); rows[7] = '#S    O     O' + rows[7].slice(13);
  const w = S.createWorld({ rows, tankBack: 5 }); const p = S.addPlayer(w, 1); w.ev.length = 0;
  p.go = true; p.o2 = 10; S.setInput(p, 1, 0); run(w, 1.2);
  ok(near(p.o2, 10 - 1.2 + S.P.O2_TANK, 0.05) && w.tanks[0].taken && evs(w, 'tank') === 1, '산소통에 닿으면 산소가 차오름', `${p.o2.toFixed(1)}초`);
  S.respawn(w, p); p.go = true; S.setInput(p, 1, 0); run(w, 2.5);
  ok(!w.tanks[1].taken, '산소가 거의 가득 찼으면 산소통을 남겨 둠 (동료 몫)');
  run(w, 4);
  ok(!w.tanks[0].taken && evs(w, 'tankBack') === 1, '시험 동굴에서는 가져간 산소통이 정해진 시간 뒤 다시 생김');
}
{
  // 사람은 절반 넘게 남았어도 주움. 봇(spare)은 절반 넘게 남았으면 사람 몫으로 남겨 둠
  const rows = flat(30); rows[7] = '#S    O' + rows[7].slice(7);
  const w = S.createWorld({ rows }); const p = S.addPlayer(w, 1);
  p.go = true; p.o2 = 70; S.setInput(p, 1, 0); run(w, 1.2);
  ok(w.tanks[0].taken && p.o2 > S.P.O2_MAX - 2 && p.o2 <= S.P.O2_MAX, '사람은 산소가 절반 넘게 남았어도 산소통을 주움 (가득까지만 참)', `70초 → ${p.o2.toFixed(0)}초`);
  const w2 = S.createWorld({ rows }); const b = S.addPlayer(w2, 1); b.spare = true;
  b.go = true; b.o2 = 70; S.setInput(b, 1, 0); run(w2, 1.2); const kept = !w2.tanks[0].taken;
  b.o2 = S.P.O2_MAX * S.P.O2_SPARE - 1; S.setInput(b, -1, 0); run(w2, 0.4);
  ok(kept && w2.tanks[0].taken, `봇은 산소가 절반(${S.P.O2_MAX * S.P.O2_SPARE}초) 넘게 남았으면 사람 몫으로 남기고, 그 아래면 주움`);
}

console.log('\n등불 기름');
{
  const { w, p } = mk(flat(40));
  run(w, 5);
  ok(w.oil === S.P.OIL_MAX, '아무도 움직이기 전에는 기름이 줄지 않음');
  S.setInput(p, 0.5, 0); run(w, 10);
  ok(near(w.oil, S.P.OIL_MAX - 10, 0.05), '누구든 움직이기 시작하면 1초에 1초씩 줆 (탐험대가 함께 씀)', `10초 뒤 ${w.oil.toFixed(1)}초 남음`);
  ok(near(S.lampR(S.P.OIL_MAX), S.P.LAMP_MAX, 1e-9) && near(S.lampR(S.P.OIL_MAX / 2), (S.P.LAMP_MAX + S.P.LAMP_MIN) / 2, 1e-9) && near(S.lampR(0), S.P.LAMP_MIN, 1e-9) && near(S.lampR(S.P.OIL_MAX * 3), S.P.LAMP_MAX, 1e-9),
    `등불 반지름: 가득 ${S.P.LAMP_MAX}m → 반 ${(S.P.LAMP_MAX + S.P.LAMP_MIN) / 2}m → 바닥 ${S.P.LAMP_MIN}m (넘쳐도 가득일 때 크기)`);
  S.setInput(p, 0, 0); w.ev.length = 0;
  run(w, S.P.OIL_MAX, () => { p.o2 = S.P.O2_MAX; }); // (산소는 따로 시험)
  ok(w.oil === 0 && evs(w, 'oilLow') === 1 && evs(w, 'oilOut') === 1 && !(p.stun > 0), `${S.P.OIL_LOW}초 남으면 한 번, 바닥나면 한 번 알림 (등불이 작아질 뿐 쓰러지지는 않음)`);
}
{
  const rows = flat(30); rows[7] = '#S    J     J' + rows[7].slice(13);
  const w = S.createWorld({ rows, jarBack: 5 }); const p = S.addPlayer(w, 1); w.ev.length = 0;
  p.go = true; S.setInput(p, 1, 0); run(w, 2.5);
  ok(near(w.oil, S.P.OIL_MAX - 2.5 + S.P.OIL_JAR * 2, 0.05) && w.jars[0].taken && w.jars[1].taken && evs(w, 'jar') === 2, '기름 항아리에 닿으면 탐험대 기름이 늘어남 (가득 찬 것보다 많아져도 됨)', `${w.oil.toFixed(1)}초`);
  run(w, 4);
  ok(!w.jars[0].taken && evs(w, 'jarBack') === 1, '시험 동굴에서는 가져간 항아리가 정해진 시간 뒤 다시 생김');
  w.oil = 3; w.oilLow = w.oilOut = true; w.jars[1].taken = true; S.resetFloor(w);
  ok(w.oil === S.P.OIL_MAX && !w.oilLow && !w.oilOut && !w.jars[1].taken, '모두 처음 자리로 돌아가면 기름이 가득 차고 항아리도 다시 놓임');
}
{
  const { w, p } = mk(flat(40)); p.go = true; p.done = true; const o = w.oil; run(w, 3);
  ok(w.oil === o, '움직일 수 있는 사람이 없으면 (모두 도착 · 쓰러짐 · 끊김) 기름이 멈춤');
}

console.log('\n빛과 그림자');
{
  // 빛이 닿는 모양(light.js)을 칸 하나하나 따라가 본 것과 맞춰 봄: 반지름 안에서 바위에 막히지 않은 점만 밝아야 함
  let tests = 0, wrong = 0, worst = '';
  const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) { const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 8) / 16777216; };
  for (const src of [TestCave, RopeCave]) {
    const c = S.parseCave(src), geo = Light.build(c), R = 6;
    const clear = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.01); for (let i = 0; i <= n; i++) { const u = i / n; if (S.solid(c, Math.floor(x0 + (x1 - x0) * u), Math.floor(y0 + (y1 - y0) * u))) return false; } return true; };
    for (let k = 0; k < 120; k++) {
      let lx, ly; do { lx = 1 + rnd() * (c.w - 2); ly = 1 + rnd() * (c.h - 2); } while (S.solid(c, Math.floor(lx), Math.floor(ly)));
      const pts = Light.visible(geo, lx, ly, R);
      for (let q = 0; q < 60; q++) {
        const a = rnd() * 6.283, d = rnd() * (R - 0.05), x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d;
        if (S.solid(c, Math.floor(x), Math.floor(y))) continue;
        const fx = x - Math.floor(x), fy = y - Math.floor(y); if (fx < 0.03 || fx > 0.97 || fy < 0.03 || fy > 0.97) continue; // (칸 경계 바로 위는 따지지 않음)
        const want = clear(lx, ly, x, y), got = inPoly(pts, x, y), got2 = Light.lit(geo, lx, ly, R, x, y);
        tests++; if (want !== got || want !== got2) { wrong++; if (!worst) worst = `${src.name} 등불 (${lx.toFixed(2)}, ${ly.toFixed(2)}) → (${x.toFixed(2)}, ${y.toFixed(2)}) 칸으로는 ${want ? '밝음' : '그림자'}`; }
      }
    }
  }
  ok(wrong <= tests * 0.002, '등불 빛은 바위에 막혀 그림자가 짐 (칸으로 따라가 본 것과 같음)', `${tests}곳 중 ${wrong}곳 다름${worst ? ': ' + worst : ''}`);
  const c = S.parseCave(TestCave), geo = Light.build(c), t0 = Date.now(); let pts;
  for (let i = 0; i < 2000; i++) pts = Light.visible(geo, 3 + (i % 20) * 0.5, 5.2, 6);
  const ms = (Date.now() - t0) / 2000;
  ok(ms < 0.5, '빛 모양 계산이 가벼움 (4분할에 4명이어도 한 장면에 몇 번 안 됨)', `한 번에 ${(ms * 1000).toFixed(0)}µs, 경계선 ${geo.n}개`);
  ok(Light.lampAt(5, 5, 1, 'dead') === null && Light.lampAt(5, 5, 1, 'walk').y < 5, '죽으면 등불이 꺼짐');
}

console.log('\n시험용 옮기기');
{
  const w = S.createWorld(TestCave); const p = S.addPlayer(w, 1); w.ev.length = 0;
  const x0 = p.x, y0 = p.y;
  ok(!S.place(w, p, 12.5, 9.5) && p.x === x0 && p.y === y0, '바위 속으로는 못 옮김');
  ok(!S.place(w, p, 5.2, 0.5) && !S.place(w, p, NaN, 3) && !S.place(w, p, -3, 5), '동굴 밖이나 이상한 값도 거절');
  const f = w.cave.flags[0];
  ok(S.place(w, p, f.x + 2, f.y) && p.x === f.x + 2 && p.y === f.y, '빈자리로는 옮김');
  S.setInput(p, -1, 0); run(w, 1.5);
  ok(!p.done && !p.best && evs(w, 'flag') === 0, '옮긴 뒤에는 깃발에 닿아도 기록을 재지 않음 (처음 자리로 가면 다시 잼)');
  S.respawn(w, p); S.setInput(p, 1, 0); run(w, 0.5);
  ok(p.running && p.runT > 0.4, '처음 자리로 돌아가면 다시 시간을 잼', `${p.runT.toFixed(2)}초`);
}

console.log('\n시험 동굴 끝까지 가기 (길잡이 봇)');
{
  let all = true, times = [];
  for (let slot = 0; slot < 4; slot++) {
    const w = S.createWorld(TestCave); let p; for (let i = 0; i <= slot; i++) p = S.addPlayer(w, i + 1);
    const b = Pilot.createPilot(); let n = 0, stuns = 0;
    while (!b.done && !b.failed && n < 120 * 300) { Pilot.drive(w, p, b, H); S.step(w); for (const e of w.ev) if (e.k === 'stun' && e.id === p.id) stuns++; w.ev.length = 0; n++; }
    if (b.failed || !p.done || stuns) { all = false; console.log(`    출발 자리 ${slot + 1}: ${b.failed || (stuns ? '기절함' : '깃발에 못 닿음')}`); }
    times.push(p.best);
  }
  ok(all, '출발 자리 4곳 모두에서 깃발까지 감 (기절 없이)', `${Math.min(...times).toFixed(1)}~${Math.max(...times).toFixed(1)}초`);
}


console.log('\n밧줄');
// 밧줄 시험용 지도: 왼쪽 높은 바닥(폭 lw, 높이 4) + 오른쪽 깊이 depth인 구덩이
function cliff(depth, lw, wd) { const rows = ['#'.repeat(wd)]; for (let i = 0; i < 3; i++) rows.push('#' + ' '.repeat(wd - 2) + '#'); for (let i = 0; i < depth; i++) rows.push('#'.repeat(lw) + ' '.repeat(wd - lw - 1) + '#'); rows.push('#'.repeat(wd)); return rows; }
function team(rows, at) { const w = S.createWorld({ rows }, { rope: true }); const ps = at.map((xy, i) => { const p = S.addPlayer(w, i + 1); return p; }); at.forEach((xy, i) => S.moveTo(w, ps[i], xy[0], xy[1])); w.ev.length = 0; return { w, ps }; }
const ropeLen = (r) => Rope.length(r.g);
const RL = S.P.ROPE_LEN;
{
  const { w, ps: [A, B] } = team(flat(20), [[2.5, 7], [3.5, 7]]);
  S.setInput(B, 1, 0); run(w, 3);
  ok(near(ropeLen(w.ropes[0]), RL, 0.02) && near(B.x - A.x, RL, 0.05) && A.x === 2.5, `줄 길이(${RL}m)만큼 가면 더 못 감, 서 있는 앞사람은 안 끌려옴`, `둘 사이 ${(B.x - A.x).toFixed(2)}m`);
}
{
  // 기둥 둘레로 걸으면 줄이 감기고, 감긴 길이로 잼
  const rows = ['#'.repeat(20), ...Array(5).fill('#' + ' '.repeat(18) + '#'), '#' + ' '.repeat(6) + '##' + ' '.repeat(10) + '#', '#'.repeat(20)];
  const { w, ps: [A, B] } = team(rows, [[6.4, 7], [5.5, 7]]);
  S.setInput(B, 1, 0); let maxPts = 0, jumped = false;
  run(w, 3, () => { if (!jumped && B.x > 6.1) { S.pressJump(B); jumped = true; } maxPts = Math.max(maxPts, w.ropes[0].g.pts.length); });
  const r = w.ropes[0];
  ok(maxPts >= 1 && near(ropeLen(r), RL, 0.05) && Math.hypot(B.x - A.x, B.y - A.y) < RL - 0.2 && !Rope.check(w.cave, r.g), '턱을 넘어가면 줄이 모서리에 걸리고, 걸린 길이로 막힘', `걸린 점 ${maxPts}개, 곧게 잰 거리 ${Math.hypot(B.x - A.x, B.y - A.y).toFixed(2)}m, 줄 길이 ${ropeLen(r).toFixed(2)}m, B (${B.x.toFixed(2)}, ${B.y.toFixed(2)})`);
}
{
  const { w, ps: [A, B] } = team(cliff(8, 5, 16), [[2.5, 4], [4.0, 4]]);
  S.setInput(B, 1, 0); run(w, 0.4); S.setInput(B, 0, 0);
  let fell = 0; run(w, 2);
  ok(B.hang && !(B.stun > 0) && evs(w, 'catch') === 1 && B.y > 5.5 && B.y < 8, '구덩이로 떨어지면 줄이 받쳐 주고 기절하지 않음', `발 높이 ${(B.y - 4).toFixed(2)}m 아래에 매달림`);
  const y0 = B.y; let mv = 0; run(w, 1, () => { mv = Math.max(mv, Math.abs(B.y - y0), Math.abs(B.vx)); });
  ok(mv < 0.01, '매달려 가만히 있으면 떨리지 않음', `가장 크게 움직인 것 ${mv.toFixed(4)}`);
  w.ev.length = 0; S.setInput(B, 0, -1); let t = 0; run(w, 4, () => { t += H; if (B.ground) return false; });
  ok(B.ground && B.y === 4 && evs(w, 'ledge') === 1, '스틱을 위로 밀면 줄을 타고 올라 턱 위로 올라섬', `${t.toFixed(2)}초`);
}
{
  const { w, ps: [A, B] } = team(cliff(8, 14, 24), [[12.5, 4], [13.0, 4]]);
  S.setInput(B, 1, 0); run(w, 0.4); S.setInput(B, 0, 0); run(w, 2);
  S.setInput(A, -1, 0); const ax = A.x; let t = 0, v = 0; run(w, 8, () => { t += H; if (t > 0.3 && t < 0.8) v = Math.max(v, Math.abs(A.vx)); if (B.ground) return false; });
  ok(B.ground && near(v, S.P.WALK * S.P.HAUL, 0.15), '뒤로 걸어서 매달린 사람을 끌어올림 (걷는 속도가 줄어듦)', `끄는 속도 초당 ${v.toFixed(2)}m, ${t.toFixed(2)}초 만에 올라옴`);
}
{
  const { w, ps: [A, B, C] } = team(cliff(10, 5, 16), [[2, 4], [4.2, 4], [4.4, 4]]);
  S.setInput(B, 1, 0); S.setInput(C, 1, 0); run(w, 0.3); S.setInput(B, 0, 0); S.setInput(C, 0, 0);
  run(w, 1.4); w.ev.length = 0;
  const x0 = A.x; let firstSlip = -1, t = 0; run(w, 3, () => { t += H; if (firstSlip < 0 && A.slip) firstSlip = t; });
  const slips = evs(w, 'slip'), holds = evs(w, 'hold');
  ok(A.load === 0 && slips === 1 && holds === 0 && A.x > x0 + 1, `혼자 ${S.P.HOLD}명보다 많이 버티면 ${S.P.SLIP_T}초 뒤 끌려감 (멈췄다 끌렸다 깜빡이지 않음)`, `끌려간 거리 ${(A.x - x0).toFixed(2)}m, slip ${slips}번`);
}
{
  const { w, ps: [D, A, B, C] } = team(cliff(10, 12, 24), [[5, 4], [9.5, 4], [11.2, 4], [11.4, 4]]);
  S.setInput(B, 1, 0); S.setInput(C, 1, 0); run(w, 0.3); S.setInput(B, 0, 0); S.setInput(C, 0, 0);
  run(w, 4); const ax = A.x; run(w, 1);
  ok(!A.slip && near(A.load, 1, 1e-6) && near(D.load, 1, 1e-6) && A.x === ax, '뒤에서 팽팽하게 잡아 준 사람과 나눠 버티면 멈춤', `A ${A.load}명, 뒷사람 ${D.load}명`);
  S.setInput(D, -1, 0); S.setInput(A, -1, 0); let t = 0; run(w, 6, () => { t += H; if (B.ground) return false; });
  ok(B.ground && C.hang, '둘이 같이 걸어 끌어올림', `${t.toFixed(2)}초 만에 첫 사람이 올라옴`);
}
{
  const W = 16, rows = ['#'.repeat(W), '#' + ' '.repeat(W - 2) + '#', '#' + ' '.repeat(W - 2) + '#', '#' + ' '.repeat(W - 2) + '#'];
  for (let i = 0; i < 9; i++) rows.push('#####   ########');
  rows.push('#'.repeat(W));
  const { w, ps: [A, B, C] } = team(rows, [[3.5, 4], [6.5, 2], [9.5, 4]]);
  run(w, 3);
  ok(B.hang && near(A.load, 0.5, 1e-6) && near(C.load, 0.5, 1e-6) && !(B.stun > 0), '양쪽에서 잡은 사람이 한 명을 반씩 나눠 버팀', `발 높이 ${(B.y - 4).toFixed(2)}m 아래`);
}
{
  const { w, ps: [A, B] } = team(flat(24), [[8, 7], [3.5, 7]]);
  B.stun = 30; S.setInput(A, 1, 0); let v = 0, t = 0; run(w, 2, () => { t += H; if (t > 0.5) v = Math.max(v, A.vx); });
  ok(near(v, S.P.WALK * S.P.DRAG, 0.15) && B.x > 4.5 && B.ground, '기절한 사람은 바닥을 따라 끌려옴 (걷는 속도가 조금 줄어듦)', `초당 ${v.toFixed(2)}m`);
}
{
  const { w, ps: [A, B] } = team(cliff(8, 5, 16), [[2.5, 4], [4.0, 4]]);
  S.setInput(B, 1, 0); run(w, 0.4); S.setInput(B, 0, 0); run(w, 2.5);
  let lo = B.x, hi = B.x; S.setInput(B, -1, 0); run(w, 0.6); S.setInput(B, 1, 0); run(w, 0.6, () => { lo = Math.min(lo, B.x); hi = Math.max(hi, B.x); });
  S.setInput(B, -1, 0); run(w, 0.6, () => { lo = Math.min(lo, B.x); hi = Math.max(hi, B.x); }); S.setInput(B, 0, 0);
  ok(hi - lo > 0.5 && B.hang, '매달린 채 스틱을 좌우로 밀면 흔들림', `흔들린 폭 ${(hi - lo).toFixed(2)}m`);
}
{
  // 2m 턱 아래 선 사람: 위에 있는 동료와 이은 줄이 가파르게 올라가면, 스틱 위로 줄을 잡고 오름
  const rows = ['#'.repeat(14), ...Array(3).fill('#' + ' '.repeat(12) + '#'), '#' + ' '.repeat(5) + '#'.repeat(8), '#' + ' '.repeat(5) + '#'.repeat(8), '#'.repeat(14)];
  const { w, ps: [A, B] } = team(rows, [[9, 4], [5.6, 6]]);
  S.setInput(B, 0, -1); let t = 0; run(w, 4, () => { t += H; if (B.ground && B.y === 4) return false; });
  ok(B.y === 4 && evs(w, 'rope') === 1 && evs(w, 'ledge') === 1, '턱 아래에서 스틱을 위로 밀어 줄을 잡고 타고 올라감', `${t.toFixed(2)}초`);
}
{
  // 끊긴 사람(폰이 끊김)도 누운 사람처럼 끌려옴. 다시 들어온 자리 (줄 맨 끝 사람 옆)
  const { w, ps: [A, B] } = team(flat(24), [[8, 7], [3.5, 7]]);
  B.away = true; S.setInput(A, 1, 0); run(w, 1.5);
  ok(B.x > 4.5, '폰이 끊긴 사람도 끌려옴', `${(B.x - 3.5).toFixed(2)}m 끌려옴`);
  S.setInput(A, 0, 0); const C = S.addPlayer(w, 3);
  ok(near(C.x, B.x, 0.01) && near(C.y, B.y, 0.01) && w.ropes.length === 2 && w.ropes[1].a === B, '새로 들어온 사람은 줄 맨 끝 사람 자리에서 시작');
  S.removePlayer(w, 2);
  ok(w.ropes.length === 1 && w.ropes[0].a === A && w.ropes[0].b === C, '가운데 사람이 나가면 앞뒤 사람을 바로 이음');
}
{
  // 가운데 사람이 죽으면 줄에서 빠지고 앞뒤 사람을 이음. 처음 자리로 돌아가면 다시 이어짐
  const { w, ps: [A, B, C] } = team(flat(24), [[3, 7], [6, 7], [9, 7]]);
  B.stun = 0.5; run(w, 1);
  ok(B.dead && w.ropes.length === 1 && w.ropes[0].a === A && w.ropes[0].b === C && !B.rp && !B.rn, '가운데 사람이 죽으면 줄에서 빠지고 앞뒤 사람을 바로 이음');
  S.setInput(C, -1, 0); run(w, 0.5); S.setInput(C, 1, 0); run(w, 3); S.setInput(C, 0, 0);
  ok(near(Rope.length(w.ropes[0].g), RL, 0.05) && near(B.x, 6, 0.01), '그 뒤로는 앞뒤 사람 사이가 줄 한 마디', `둘 사이 ${(C.x - A.x).toFixed(2)}m`);
  for (const p of [A, B, C]) S.respawn(w, p);
  ok(!B.dead && w.ropes.length === 2 && w.ropes[0].b === B && w.ropes[1].a === B, '처음 자리로 돌아가면 원래 순서대로 다시 이어짐');
}


console.log('\n밧줄 동굴 끝까지 가기 (길잡이 봇 + 따라오는 봇)');
{
  let all = true; const times = [];
  for (let n = 2; n <= 4; n++) {
    const w = S.createWorld(RopeCave, { rope: true }), ps = []; for (let i = 0; i < n; i++) ps.push(S.addPlayer(w, i + 1));
    const lead = Pilot.createPilot(Pilot.ROPE_ROUTE), fol = ps.map(() => Pilot.createFollower());
    let t = 0, stuns = 0;
    for (; t < 120 && !lead.failed && !ps.every((p) => p.done); t += H) {
      Pilot.drive(w, ps[0], lead, H); for (let i = 1; i < n; i++) Pilot.follow(w, ps[i], fol[i], H);
      S.step(w); for (const e of w.ev) if (e.k === 'stun') stuns++; w.ev.length = 0;
    }
    const arrived = ps.filter((p) => p.done).length;
    if (lead.failed || arrived < n || stuns) { all = false; console.log(`    ${n}명: ${lead.failed || `${arrived}명만 도착`}${stuns ? `, 기절 ${stuns}번` : ''}`); }
    times.push(t);
  }
  ok(all, '2~4명 모두 깃발까지 감 (기절 없이)', `${Math.min(...times).toFixed(1)}~${Math.max(...times).toFixed(1)}초`);
}

console.log('\n보석 (4단계)');
// 작은 시험 동굴: 왼쪽 벽에 작은 보석(*), 바닥에 큰 보석(@)
function gemCave() {
  const rows = flat(20); rows[7] = '#*S        @      #'; rows[8] = '####################';
  rows[7] = rows[7].slice(0, 19) + '#';
  const w = S.createWorld({ rows, floor: 1 }); return w;
}
{
  const w = gemCave(), p = S.addPlayer(w, 1), g = w.cave.gems[0]; w.ev.length = 0;
  ok(w.cave.gems.length === 2 && g.side === 'l' && !g.big && w.cave.gems[1].big, '지도의 * 는 작은 보석, @ 는 큰 보석 (박힌 쪽도 읽음)', `${w.cave.gems.length}개, 첫 보석 ${g.side}`);
  S.place(w, p, 1.9, 8);
  let t = 0; run(w, 3, () => { if (w.gems[0].taken) return false; t += H; });
  ok(w.gems[0].taken && w.bag === 1 && near(t, S.P.GEM_T, 0.02) && p.st.mined === 1 && evs(w, 'gem') === 1, `작은 보석 옆에 ${S.P.GEM_T}초 서 있으면 캠 (탐험대 보석 +1)`, `${t.toFixed(2)}초`);
}
{
  const w = gemCave(), p = S.addPlayer(w, 1); S.place(w, p, 1.9, 8);
  run(w, S.P.GEM_T * 0.6); const k0 = w.gems[0].prog;
  S.place(w, p, 6, 8); run(w, 0.4);
  ok(!w.gems[0].taken && w.gems[0].prog < k0 && w.gems[0].prog > 0, '캐다가 떠나면 진행이 천천히 줄어듦 (금방 돌아오면 이어서)', `${Math.round(k0 * 100)}% → ${Math.round(w.gems[0].prog * 100)}%`);
}
{
  const w = gemCave(), A = S.addPlayer(w, 1), B = S.addPlayer(w, 2), gi = 1, G = w.cave.gems[gi];
  S.place(w, A, G.x - 0.6, 8); S.place(w, B, 3, 8); run(w, 4);
  ok(!w.gems[gi].taken && A.mine === gi && A.mineAlone, '큰 보석은 혼자서는 못 캠 (혼자 붙잡고 있다고 알려 줌)');
  S.place(w, B, G.x + 0.6, 8); w.ev.length = 0; let t = 0; run(w, 5, () => { if (w.gems[gi].taken) return false; t += H; });
  ok(w.gems[gi].taken && w.bag === S.P.GEM_BIG && near(t, S.P.GEM_BIG_T, 0.05) && near(A.st.mined, S.P.GEM_BIG / 2, 1e-6) && near(B.st.mined, S.P.GEM_BIG / 2, 1e-6), `둘이 같이 서면 ${S.P.GEM_BIG_T}초에 캠 (+${S.P.GEM_BIG}, 캔 몫은 나눠 셈)`, `${t.toFixed(2)}초`);
}
{
  const w = gemCave(), A = S.addPlayer(w, 1), B = S.addPlayer(w, 2);
  S.place(w, A, 8, 8); S.place(w, B, 14, 8); w.bag = 5; w.ev.length = 0;
  A.stun = 0; A.go = true; A.vyIn = 0;
  // 기절: 보석 3개를 흘림
  A.fallFrom = A.y - 5; A.ground = false; A.vy = 12; run(w, 0.5);
  const drop = w.ev.find((e) => e.k === 'gemDrop');
  ok(A.stun > 0 && w.bag === 5 - S.P.GEM_DROP && w.loose.length === S.P.GEM_DROP && drop && drop.g.length === S.P.GEM_DROP, `기절하면 보석 ${S.P.GEM_DROP}개를 그 자리에 흘림`, `흘린 ${w.loose.length}개, 남은 ${w.bag}개`);
  ok(w.loose.every((l) => S.stand(w.cave, Math.floor(l.x), Math.round(l.y), -1) || l.y === 8), '흘린 보석은 바닥에 떨어져 있음');
  const keep = A.stun; run(w, 0.2);
  ok(w.loose.length === S.P.GEM_DROP && A.stun > 0, '쓰러진 사람은 못 주움', `${keep.toFixed(1)}초 남음`);
  B.x = w.loose[0].x - 1.5; S.setInput(B, 1, 0); run(w, 1.2); S.setInput(B, 0, 0);
  ok(w.loose.length < S.P.GEM_DROP && w.bag > 5 - S.P.GEM_DROP && evs(w, 'pick') >= 1, '동료가 지나가며 닿으면 다시 주움 (탐험대 보석으로)', `남은 흘린 보석 ${w.loose.length}개, 탐험대 ${w.bag}개`);
  const w2 = gemCave(), C = S.addPlayer(w2, 1); S.place(w2, C, 8, 8); w2.bag = 1; C.fallFrom = C.y - 5; C.ground = false; C.vy = 12; run(w2, 0.5);
  ok(w2.loose.length === 1 && w2.bag === 0, '가진 보석이 3개보다 적으면 있는 만큼만 흘림');
}

console.log('\n낙석 (4단계)');
function rockCave() {
  const rows = flat(20); rows[1] = '#        !         #';
  return S.createWorld({ rows });
}
{
  const keep = { ROCK_START: S.P.ROCK_START, ROCK_EVERY: S.P.ROCK_EVERY }; S.P.ROCK_START = 0; S.P.ROCK_EVERY = 0.5;
  const w = rockCave(), p = S.addPlayer(w, 1); S.place(w, p, 9.5, 8); p.go = true; w.goT = 0; w.rockT = 0.01; w.ev.length = 0;
  run(w, 0.1);
  const warn = w.ev.find((e) => e.k === 'rockWarn');
  ok(warn && warn.x === 9.5 && w.rocks.length === 1 && w.rocks[0].st === 0, '움직이는 사람 가까이의 낙석 자리(!)에서 예고 (천장이 흔들림)');
  let fallAt = 0, t = 0; run(w, 2, () => { t += H; if (!fallAt && w.ev.some((e) => e.k === 'rockFall')) fallAt = t; });
  ok(near(fallAt + 0.1, S.P.ROCK_WARN, 0.03) && p.stun > 0 && w.ev.some((e) => e.k === 'stun' && e.rock && e.id === 1), `${S.P.ROCK_WARN}초 예고 뒤 떨어지고, 밑에 있으면 맞아 기절`, `${(fallAt + 0.1).toFixed(2)}초에 떨어짐`);
  const w2 = rockCave(), q = S.addPlayer(w2, 1); S.place(w2, q, 9.5, 8); q.go = true; w2.goT = 0; w2.rockT = 0.01;
  run(w2, 0.3); S.setInput(q, 1, 0); run(w2, 2);
  ok(!(q.stun > 0) && w2.ev.some((e) => e.k === 'rockLand' && !e.hit), '예고를 보고 비키면 안 맞음');
  const w3 = rockCave(), a = S.addPlayer(w3, 1), b = S.addPlayer(w3, 2), c3 = S.addPlayer(w3, 3);
  for (const z of [a, b, c3]) { S.place(w3, z, z === c3 ? 12.5 : 9.5, 8); z.go = true; } w3.goT = 0; a.stun = b.stun = 30; w3.rockT = 0.01; run(w3, 1.5); // (셋째는 떨어져 있어 일으키지 않음)
  ok(!w3.ev.some((e) => e.k === 'rockWarn'), '두 사람 이상 쓰러져 있으면 새 낙석이 안 생김 (숨 돌릴 틈)');
  Object.assign(S.P, keep);
}

console.log('\n1층 · 승강기 · 결과 (4단계)');
{
  const c = S.parseCave(Floor1), big = c.gems.filter((g) => g.big).length;
  const w = S.createWorld(Floor1, { rope: true });
  ok(c.lift && c.gems.length === 23 && big === 3 && S.gemTotal(w) === 35 && c.rockSpots.length >= 15, '1층: 작은 보석 20 · 큰 보석 3 (모두 35), 낙석 자리, 승강기', `낙석 자리 ${c.rockSpots.length}곳, 승강기 x ${c.lift.x0}~${c.lift.x1}`);
  ok(!c.rockSpots.some((s) => s.land === c.lift.y && s.x > c.lift.x0 - 1 && s.x < c.lift.x1 + 1), '승강기 위에는 낙석 자리가 없음');
}
function liftTeam(n) {
  const w = S.createWorld(Floor1, { rope: true }), ps = []; for (let i = 0; i < n; i++) ps.push(S.addPlayer(w, i + 1));
  const L = w.cave.lift; ps.forEach((p, i) => S.place(w, p, L.x0 + 1 + i * 1.2, L.y)); w.ev.length = 0; return { w, ps, L };
}
{
  const { w, ps, L } = liftTeam(3);
  S.place(w, ps[2], L.x0 - 1.5, L.y); w.bag = 12; w.loose.push({ id: 99, x: 20, y: 47, age: 5 });
  run(w, 3);
  ok(w.phase === 'play' && w.liftIn === 2 && w.liftNeed === 3, '한 명이라도 안 탔으면 기다림', `${w.liftIn}/${w.liftNeed}명`);
  S.place(w, ps[2], L.x1 - 1, L.y); ps[2].stun = 20; let t = 0;
  run(w, 3, () => { if (w.phase !== 'play') return false; t += H; });
  ok(w.phase === 'lift' && near(t, S.P.LIFT_WAIT, 0.05) && w.cart === 12 && w.bag === 0 && !w.loose.length, `쓰러진 사람도 승강기 바닥에 있으면 탄 것. 모두 타고 ${S.P.LIFT_WAIT}초 뒤 출발 (보석은 수레로, 못 주운 흘린 보석은 두고 감)`, `${t.toFixed(2)}초`);
  const x0 = ps[0].x; run(w, S.P.LIFT_T + 0.1);
  ok(w.phase === 'done' && w.result && w.result.ok && w.result.cart === 12 && near(ps[0].x, x0, 1e-9) && evs(w, 'floorDone') === 1, `내려가는 ${S.P.LIFT_T}초 동안은 모두 멈춤, 다 내려가면 층을 마치고 결과`);
}
{
  const { w, ps, L } = liftTeam(3);
  ps[1].stun = 0.01; ps[1].go = true; run(w, 0.1); // 사망
  S.place(w, ps[1], L.x0 - 5, L.y);
  let t = 0; run(w, 3, () => { if (w.phase !== 'play') return false; t += H; });
  ok(ps[1].dead && w.phase === 'lift' && w.liftNeed === 2, '죽은 사람은 기다리지 않음 (같이 실려 가 다음 층에서 살아남)', `${w.liftIn}/${w.liftNeed}명`);
  run(w, S.P.LIFT_T + 0.1);
  ok(w.result.deaths === 1, '결과에 사망자 수');
}
{
  const { w, ps } = liftTeam(2);
  w.bag = 7; w.cart = 9; w.loose.push({ id: 1, x: 10, y: 47, age: 5 }, { id: 2, x: 11, y: 47, age: 5 });
  for (const p of ps) { p.go = true; p.stun = 30; } run(w, 0.1);
  ok(w.phase === 'fail' && w.result && !w.result.ok && w.result.lost === 9 && w.result.cartLost === 5 && w.cart === 4 && w.bag === 0 && evs(w, 'fail') === 1, '모두 쓰러지면 실패: 이 층에서 캔 보석(흘린 것까지)을 잃고 수레의 절반을 잃음', `잃은 ${w.result.lost} + 수레 ${w.result.cartLost}`);
  run(w, 2); ok(w.phase === 'fail' && ps.every((p) => p.stun > 0), '실패하면 결과를 보여 주는 동안 멈춤');
  S.resetRun(w); for (const p of ps) S.respawn(w, p);
  ok(w.phase === 'play' && w.cart === 0 && w.bag === 0 && w.gems.every((g) => !g.taken) && ps.every((p) => p.st.stuns === 0 && !(p.stun > 0)), '다시 하기: 보석 · 수레 · 사람마다 센 것까지 처음부터');
}
{
  // 별 · 칭호
  const { w, ps } = liftTeam(2);
  w.oil = 40; w.carried = 21; w.cart = 21; ps[0].st = { mined: 12, revives: 2, falls: 1, stuns: 1 }; ps[1].st = { mined: 9, revives: 2, falls: 0, stuns: 1 };
  w.phase = 'lift'; w.liftT = S.P.LIFT_T; run(w, 0.02);
  const r = w.result;
  ok(r.goal === 21 && r.stars.join() === 'true,true,true' && r.score === 21 + 4, '별 셋: 보석 60% 이상 · 기름 30초 이상 · 기절이 인원 수 이하. 점수 = 수레 + 기름 10초마다 1', `목표 ${r.goal}개, 점수 ${r.score}`);
  const rescue = r.titles.find((x) => x.k === 'rescue'), miner = r.titles.find((x) => x.k === 'miner');
  ok(rescue && rescue.ids.length === 2 && miner && miner.ids.join() === '1' && r.titles.find((x) => x.k === 'faller').ids.join() === '1', '칭호: 구조왕 · 보석왕 · 낙하왕 (같으면 같이 받음)');
  const s1 = liftTeam(1); s1.w.carried = 12; s1.w.cart = 12; s1.w.oil = 10; s1.ps[0].st.stuns = 2; s1.w.phase = 'lift'; s1.w.liftT = S.P.LIFT_T; run(s1.w, 0.02);
  ok(s1.w.result.goal === 12 && s1.w.result.stars.join() === 'true,false,false', '혼자면 큰 보석을 못 캐니 작은 보석만으로 목표를 셈', `목표 ${s1.w.result.goal}개`);
}

console.log('\n1층 끝까지 가기 (봇, 낙석 켬)');
{
  let all = true; const times = [], gems = [];
  for (const n of [2, 3, 4]) for (const seed of [1, 5, 9]) {
    const w = S.createWorld(Floor1, { rope: true, seed }), ps = []; for (let i = 0; i < n; i++) { const p = S.addPlayer(w, i + 1); p.spare = true; ps.push(p); } // (봇은 서버에서처럼 spare)
    const lead = Pilot.createPilot(Pilot.FLOOR1_ROUTE), fol = ps.map(() => Pilot.createFollower());
    let t = 0, rocks = 0;
    for (; t < 200 && w.phase !== 'done' && w.phase !== 'fail' && !lead.failed; t += H) {
      const L = w.players.find((q) => !q.dead);
      for (let i = 0; i < n; i++) { if (ps[i] === L) Pilot.drive(w, ps[i], lead, H); else Pilot.follow(w, ps[i], fol[i], H); }
      S.step(w); for (const e of w.ev) if (e.k === 'rockWarn') rocks++; w.ev.length = 0;
    }
    if (w.phase !== 'done' || w.cart < 30) { all = false; console.log(`    ${n}명 씨앗 ${seed}: ${lead.failed || w.phase}, 보석 ${w.cart}`); }
    times.push(t); gems.push(w.cart);
    if (n === 4 && seed === 1) console.log(`    (4명 씨앗 1: 낙석 ${rocks}번, ${t.toFixed(1)}초, 보석 ${w.cart}, 별 ${w.result ? w.result.starN : 0}개)`);
  }
  ok(all, '봇 2~4명이 보석을 캐며 승강기까지 감 (모두 30개 이상)', `${Math.min(...times).toFixed(0)}~${Math.max(...times).toFixed(0)}초, 보석 ${Math.min(...gems)}~${Math.max(...gems)}개`);
}
{
  // 가는 도중에 맨 앞사람이 나가면 다음 봇이 가장 가까운 데부터 이어서 길잡이
  const n = 3, w = S.createWorld(Floor1, { rope: true, seed: 3 }), ps = []; for (let i = 0; i < n; i++) { const p = S.addPlayer(w, i + 1); p.spare = true; ps.push(p); }
  const brains = ps.map(() => ({ pilot: Pilot.createPilot(Pilot.FLOOR1_ROUTE), fol: Pilot.createFollower(), lead: false }));
  let t = 0;
  for (; t < 220 && w.phase !== 'done' && w.phase !== 'fail'; t += H) {
    if (Math.abs(t - 45) < H / 2) S.removePlayer(w, 1);
    const L = w.players.find((q) => !q.dead);
    for (let i = 0; i < n; i++) {
      const p = ps[i]; if (!w.players.includes(p)) continue; const b = brains[i];
      if (p === L) { if (!b.lead) { b.lead = true; if (p.go) Pilot.resume(b.pilot, w, p); } Pilot.drive(w, p, b.pilot, H); }
      else { b.lead = false; Pilot.follow(w, p, b.fol, H); }
    }
    S.step(w); w.ev.length = 0;
  }
  ok(w.phase === 'done' && w.cart >= 20, '가는 도중에 맨 앞사람이 나가도 다음 봇이 이어서 승강기까지', `${t.toFixed(0)}초, 보석 ${w.cart}`);
}

console.log('\n1층에서 마구 누르기 (보석 · 낙석 · 승강기 포함)');
{
  const games = Math.ceil((Number(process.argv[2]) || 200) / 10), SEC = 60;
  let bad = null, steps = 0; const count = { gem: 0, gemDrop: 0, pick: 0, rockWarn: 0, rockLand: 0, stun: 0, lift: 0, fail: 0 };
  const keep = { DIE_T: S.P.DIE_T, O2_MAX: S.P.O2_MAX, ROCK_EVERY: S.P.ROCK_EVERY, ROCK_START: S.P.ROCK_START }; S.P.DIE_T = 8; S.P.O2_MAX = 25; S.P.ROCK_EVERY = 2; S.P.ROCK_START = 0;
  const val = (w) => { let s = 0; w.gems.forEach((g, i) => { if (g.taken) s += w.cave.gems[i].big ? S.P.GEM_BIG : 1; }); return s; };
  for (let g = 0; g < games && !bad; g++) {
    let seed = 4242 + g * 7919; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const w = S.createWorld(Floor1, { rope: true, seed: g + 1 }), c = w.cave, ps = [], nextAt = [], n = 2 + (g % 3);
    for (let i = 0; i < n; i++) { ps.push(S.addPlayer(w, i + 1)); nextAt.push(0); }
    // 판마다 탐험대를 1층 여기저기(보석 · 낙석 · 승강기 근처)에 놓고 시작
    const spots = [[3, 7], [20, 6], [30, 17], [11, 22], [25, 28], [30, 35], [15, 35], [33, 48]], at = spots[g % spots.length];
    for (const p of ps) S.place(w, p, at[0], at[1]);
    let lost = 0;
    for (let i = 0; i < SEC * 120 && !bad; i++) {
      const t = i * H;
      for (let k = 0; k < n; k++) {
        if (t < nextAt[k]) continue;
        nextAt[k] = t + 0.05 + rnd() * 0.7;
        const r = rnd(); let ix = 0, iy = 0;
        if (r < 0.35) ix = rnd() < 0.5 ? -1 : 1; else if (r < 0.5) iy = rnd() < 0.5 ? -1 : 1; else if (r < 0.9) { ix = rnd() * 2 - 1; iy = rnd() * 2 - 1; }
        S.setInput(ps[k], ix, iy); if (rnd() < 0.4) S.pressJump(ps[k]);
      }
      S.step(w); steps++;
      for (const e of w.ev) if (count[e.k] != null) count[e.k]++;
      if (w.ev.some((e) => e.k === 'fail')) lost += w.result.lost;
      w.ev.length = 0;
      // 보석은 생기거나 사라지지 않음: 캔 값 = 탐험대 + 흘린 것 + 수레 + 실패로 잃은 것
      if (w.phase === 'play' && val(w) !== w.bag + w.loose.length + w.cart + lost) bad = `보석 수가 안 맞음 (캔 ${val(w)}, 탐험대 ${w.bag}, 흘린 ${w.loose.length}, 수레 ${w.cart}) [${g}번째 판 ${t.toFixed(2)}초]`;
      for (const p of ps) {
        if (!isFinite(p.x) || !isFinite(p.y)) bad = '숫자가 깨짐';
        else if (!S.fits(c, p.x, p.y)) bad = `바위에 낌 (x ${p.x.toFixed(3)}, y ${p.y.toFixed(3)})`;
      }
      for (const l of w.loose) if ((S.solid(c, Math.floor(l.x), Math.floor(l.y - 0.15)) || !S.stand(c, Math.floor(l.x), Math.round(l.y), -1)) && !bad) bad = `흘린 보석이 바위 속이거나 떠 있음 (x ${l.x.toFixed(2)}, y ${l.y.toFixed(2)})`;
      if (bad) bad += ` [${g}번째 판 ${t.toFixed(2)}초]`;
      if (w.phase === 'done' || w.phase === 'fail') { S.resetRun(w); lost = 0; for (const p of ps) S.respawn(w, p); for (const p of ps) S.place(w, p, at[0], at[1]); }
    }
  }
  Object.assign(S.P, keep);
  ok(!bad, `2~4명이 1층에서 ${SEC}초씩 ${games}판 아무렇게나 눌러도 끼거나 보석 수가 틀리지 않음 (낙석 2초마다)`, bad || `${(steps / 1e6).toFixed(2)}백만 번 계산`);
  console.log('    일어난 일: ' + Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', '));
}

console.log('\n마구 누르기');
{
  const games = Number(process.argv[2]) || 200, SEC = 60;
  let bad = null, steps = 0; const count = { jump: 0, land: 0, stun: 0, wake: 0, die: 0, wipe: 0, tank: 0, grab: 0, top: 0, ledge: 0, bump: 0, drop: 0, flag: 0 };
  const seen = new Set(), NP = 4;
  // 기절 · 사망 · 산소도 판마다 일어나게 시간을 줄여서 돌림 (끝나면 원래대로)
  const keep = { DIE_T: S.P.DIE_T, O2_MAX: S.P.O2_MAX }; S.P.DIE_T = 8; S.P.O2_MAX = 25;
  for (let g = 0; g < games && !bad; g++) {
    let seed = 1234567 + g * 7919; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const w = S.createWorld(TestCave), c = w.cave, ps = [], nextAt = [];
    for (let i = 0; i < NP; i++) { ps.push(S.addPlayer(w, i + 1)); nextAt.push(0); }
    // 여기저기서 시작하게: 빈 곳 아무 데나 놓음
    for (const p of ps) { for (let k = 0; k < 200; k++) { const x = 1 + rnd() * (c.w - 2), y = 2 + Math.floor(rnd() * (c.h - 3)); if (S.fits(c, x, y)) { p.x = x; p.y = y; p.ground = false; p.fallFrom = y; break; } } }
    for (let i = 0; i < SEC * 120 && !bad; i++) {
      const t = i * H;
      for (let k = 0; k < NP; k++) {
        if (t < nextAt[k]) continue;
        nextAt[k] = t + 0.05 + rnd() * 0.7;
        const r = rnd(); let ix = 0, iy = 0;
        if (r < 0.35) ix = rnd() < 0.5 ? -1 : 1; else if (r < 0.5) iy = rnd() < 0.5 ? -1 : 1; else if (r < 0.9) { ix = rnd() * 2 - 1; iy = rnd() * 2 - 1; }
        S.setInput(ps[k], ix, iy);
        if (rnd() < 0.45) S.pressJump(ps[k]);
        if (rnd() < 0.002) ps[k].away = !ps[k].away;
      }
      const before = ps.map((p) => p.y);
      S.step(w); steps++;
      for (const e of w.ev) if (count[e.k] != null) count[e.k]++;
      for (const e of w.ev) if (e.k === 'stun' && e.drop != null && e.drop < S.P.STUN_FALL - 0.01) bad = `${e.drop}m 낙하에 기절`;
      const moved = new Set(w.ev.filter((e) => e.k === 'spawn').map((e) => e.id));
      if (w.ev.some((e) => e.k === 'wipe')) for (const p of ps) S.respawn(w, p); // (서버는 모두 쓰러지면 처음 자리로 돌림)
      for (const e of w.ev) if (e.k === 'spawn') moved.add(e.id);
      w.ev.length = 0;
      for (let k = 0; k < NP; k++) {
        const p = ps[k];
        if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.vx) || !isFinite(p.vy)) bad = '숫자가 깨짐';
        else if (!S.fits(c, p.x, p.y)) bad = `바위에 낌 (x ${p.x.toFixed(3)}, y ${p.y.toFixed(3)}, ${p.climb ? '사다리' : p.ground ? '땅' : '공중'})`;
        else if (Math.abs(p.y - before[k]) > 0.5 && !moved.has(p.id)) bad = `한 번에 ${Math.abs(p.y - before[k]).toFixed(2)}m 튐`;
        else if (p.ground && !p.climb && !S.support(c, p) && !(p.dropT > 0)) { /* 다음 계산에서 떨어지기 시작 */ }
        if (bad) bad += ` [${g}번째 판 ${t.toFixed(2)}초, ${k + 1}번]`;
        seen.add(Math.floor(p.x) + Math.floor(p.y - 0.01) * c.w);
      }
    }
  }
  let open = 0; { const c = S.parseCave(TestCave); for (let i = 0; i < c.tiles.length; i++) if (c.tiles[i] !== S.T.ROCK) open++; }
  Object.assign(S.P, keep);
  ok(!bad, `${NP}명이 ${SEC}초씩 ${games}판 아무렇게나 눌러도 바위에 끼거나 튀지 않음`, bad || `${(steps * NP / 1e6).toFixed(1)}백만 번 계산, 빈 칸 ${open}개 가운데 ${seen.size}개를 밟음`);
  console.log('    일어난 일: ' + Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', '));
}


console.log('\n밧줄로 이은 채 마구 누르기');
{
  const games = Math.ceil((Number(process.argv[2]) || 200) / 3), SEC = 60;
  let bad = null, steps = 0, gives = 0, maxEx = 0, maxStep = 0; const count = { rope: 0, catch: 0, ledge: 0, slip: 0, hold: 0, stun: 0, die: 0, wipe: 0, flag: 0 };
  const keep = { DIE_T: S.P.DIE_T, O2_MAX: S.P.O2_MAX }; S.P.DIE_T = 8; S.P.O2_MAX = 25; // 사망으로 줄이 다시 이어지는 것도 판마다 일어나게
  for (let g = 0; g < games && !bad; g++) {
    let seed = 99991 + g * 7919; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const w = S.createWorld(TestCave, { rope: true }), c = w.cave, ps = [], nextAt = [], n = 2 + (g % 3);
    for (let i = 0; i < n; i++) { ps.push(S.addPlayer(w, i + 1)); nextAt.push(0); }
    // 홀수 판은 여기저기 흩어 놓고 시작 (처음부터 줄보다 멀리 떨어진 경우)
    if (g % 2) for (const p of ps) for (let k = 0; k < 200; k++) { const x = 1 + rnd() * (c.w - 2), y = 2 + Math.floor(rnd() * (c.h - 3)); if (S.fits(c, x, y)) { S.moveTo(w, p, x, y); break; } }
    for (let i = 0; i < SEC * 120 && !bad; i++) {
      const t = i * H;
      for (let k = 0; k < n; k++) {
        if (t < nextAt[k]) continue;
        nextAt[k] = t + 0.05 + rnd() * 0.9;
        const r = rnd(); let ix = 0, iy = 0;
        if (r < 0.35) ix = rnd() < 0.5 ? -1 : 1; else if (r < 0.55) iy = rnd() < 0.5 ? -1 : 1; else if (r < 0.9) { ix = rnd() * 2 - 1; iy = rnd() * 2 - 1; }
        S.setInput(ps[k], ix, iy);
        if (rnd() < 0.4) S.pressJump(ps[k]);
        if (rnd() < 0.002) ps[k].away = !ps[k].away;
      }
      const bx = ps.map((p) => p.x), by = ps.map((p) => p.y);
      S.step(w); steps++;
      if (g % 2 === 0 && w.give) gives += w.give; w.give = 0;
      const snap = new Set(w.ev.filter((e) => e.k === 'ledge').map((e) => e.id));
      for (const e of w.ev) if (count[e.k] != null) count[e.k]++;
      for (const e of w.ev) if (e.k === 'stun' && e.drop != null && e.drop < S.P.STUN_FALL - 0.01) bad = `${e.drop}m 낙하에 기절`;
      if (w.ev.some((e) => e.k === 'wipe')) for (const p of ps) S.respawn(w, p); // (서버는 모두 쓰러지면 처음 자리로 돌림)
      for (const e of w.ev) if (e.k === 'spawn') snap.add(e.id);
      w.ev.length = 0;
      for (let k = 0; k < n && !bad; k++) {
        const p = ps[k], d = Math.hypot(p.x - bx[k], p.y - by[k]);
        if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.vx) || !isFinite(p.vy)) bad = '숫자가 깨짐';
        else if (!S.fits(c, p.x, p.y)) bad = `바위에 낌 (x ${p.x.toFixed(3)}, y ${p.y.toFixed(3)})`;
        else if (d > 0.35 && !snap.has(p.id)) bad = `한 번에 ${d.toFixed(2)}m 튐`;
        if (!snap.has(p.id)) maxStep = Math.max(maxStep, d);
        if (bad) bad += ` [${g}번째 판 ${t.toFixed(2)}초, ${p.id}번]`;
      }
      for (const r of w.ropes) {
        const e = Rope.check(c, r.g); if (e && !bad) bad = `줄 모양: ${e} [${g}번째 판 ${t.toFixed(2)}초]`;
        maxEx = Math.max(maxEx, Rope.length(r.g) - S.limitOf(r));
      }
      if (maxEx > 0.3 && !bad) bad = `줄이 한도보다 ${maxEx.toFixed(2)}m 늘어남 [${g}번째 판 ${t.toFixed(2)}초]`;
    }
  }
  Object.assign(S.P, keep);
  ok(!bad, `2~4명이 줄로 이은 채 ${SEC}초씩 ${games}판 아무렇게나 눌러도 바위에 끼거나 튀거나 줄이 바위를 지나지 않음 (기절 · 사망 · 산소 포함)`, bad || `${(steps / 1e6).toFixed(2)}백만 번 계산, 한 번에 가장 크게 움직인 것 ${maxStep.toFixed(2)}m`);
  ok(gives < games * 2, '함께 출발한 판에서 줄을 못 맞춰 임시로 늘린 일이 드묾', `${gives}번`);
  console.log('    일어난 일: ' + Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', '));
}

console.log(failed ? `\n✗ ${failed}개 실패\n` : '\n모두 통과\n');
process.exit(failed ? 1 : 0);
