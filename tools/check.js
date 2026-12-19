// 화면 없이 계산만으로 하는 자동 시험. 숫자가 기획대로인지, 조작 보정이 먹는지, 시험 동굴을 끝까지 갈 수 있는지,
// 아무렇게나 눌러도 바위에 끼거나 튀지 않는지를 봐요. 밧줄로 이었을 때도 같은 것을 봐요.
// 4단계: 보석 · 낙석 · 승강기 · 결과, 1층을 봇으로 끝까지, 1층에서 마구 누르기 (보석 수가 안 맞는 일이 없는지)
// 5단계: 밧줄 아이템 (상자 · 묶기 · 시간 · 풀기 · 한 줄), 1층 밧줄 방 넷 (혼자는 기절 · 둘이면 건넘), 둘이 누르는 문, 사람 + 봇 짝, 동료 곁으로
// 7단계: 도구 넷 (곡괭이 · 큰 등불 섬광 · 방패 · 산소 주머니), 금 간 바위 · 숨은 것 · 낙석 골짜기 · 짙은 독가스
// 8단계: 원정 (층 넘어가기 · 투표 · 원정 점수), 붕괴 (기름이 바닥나면 머리 위로 돌), 완급 (위험 빠르기 0.5~1.5배), 인원별 기름. 원정 수천 번은 cavecheck --trip
// 6단계: 무작위 동굴 (방 조각 검사 · 같은 번호는 같은 동굴 · 밧줄 · 열쇠 없이는 못 감 · 봇이 끝까지). 수천 개는 tools/cavecheck.js
//        봇이 쓰러진 동료 구하기 ('동료 곁으로' · 혼자 남아 더 못 가면 실패). 수천 번은 tools/rescuecheck.js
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
const Gen = require('../cavegen.js');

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
  // 산소 구역: 들어서면 가득 참. 없어지지 않아서 몇 번이든. 서 있는 동안은 줄지 않고, 알림은 들어설 때 한 번
  const rows = flat(30); rows[7] = '#S    O' + rows[7].slice(7);
  const w = S.createWorld({ rows }); const p = S.addPlayer(w, 1); w.ev.length = 0;
  p.go = true; p.o2 = 10; S.setInput(p, 1, 0); run(w, 1.2);
  ok(near(p.o2, S.P.O2_MAX, 0.01) && evs(w, 'air') === 1 && !p.low, '산소 구역에 들어서면 산소가 가득 참', `10초 → ${p.o2.toFixed(0)}초`);
  run(w, 1.5); const out = p.o2; p.o2 = 20; S.setInput(p, -1, 0); run(w, 1.5);
  ok(out < S.P.O2_MAX && near(p.o2, S.P.O2_MAX, 0.01) && evs(w, 'air') === 2, '산소 구역은 없어지지 않아서 다시 지나가도 또 가득 참');
  S.setInput(p, 0, 0); run(w, 3);
  ok(near(p.o2, S.P.O2_MAX, 0.01) && evs(w, 'air') === 2, '산소 구역 안에 서 있으면 산소가 줄지 않고, 알림은 들어설 때 한 번');
  const q = S.addPlayer(w, 2); S.place(w, q, 6.5, 8); q.o2 = 30; q.dead = true; run(w, 0.5);
  ok(q.o2 === 30, '사망한 사람은 산소 구역에서도 채워지지 않음');
}

console.log('\n등불 기름');
{
  const { w, p } = mk(flat(40));
  run(w, 5);
  ok(w.oil === S.P.OIL_MAX, '아무도 움직이기 전에는 기름이 줄지 않음');
  S.setInput(p, 0.5, 0); run(w, 10);
  // (8단계: 탐험대가 4명보다 적으면 처음 움직이는 순간 기름을 더 받음. 여기는 혼자라 3명 몫)
  ok(w.oilBonus === Math.round(S.P.OIL_MAX * S.P.OIL_FEW * 3) && near(w.oil, S.P.OIL_MAX + w.oilBonus - 10, 0.05), '누구든 움직이기 시작하면 1초에 1초씩 줆 (탐험대가 함께 씀)', `10초 뒤 ${w.oil.toFixed(1)}초 남음 (혼자라 처음에 ${w.oilBonus}초 더)`);
  ok(near(S.lampR(S.P.OIL_MAX), S.P.LAMP_MAX, 1e-9) && near(S.lampR(S.P.OIL_MAX / 2), (S.P.LAMP_MAX + S.P.LAMP_MIN) / 2, 1e-9) && near(S.lampR(0), S.P.LAMP_MIN, 1e-9) && near(S.lampR(S.P.OIL_MAX * 3), S.P.LAMP_MAX, 1e-9),
    `등불 반지름: 가득 ${S.P.LAMP_MAX}m → 반 ${(S.P.LAMP_MAX + S.P.LAMP_MIN) / 2}m → 바닥 ${S.P.LAMP_MIN}m (넘쳐도 가득일 때 크기)`);
  S.setInput(p, 0, 0); w.ev.length = 0;
  run(w, S.P.OIL_MAX + w.oilBonus, () => { p.o2 = S.P.O2_MAX; }); // (산소는 따로 시험)
  ok(w.oil === 0 && evs(w, 'oilLow') === 1 && evs(w, 'oilOut') === 1 && !(p.stun > 0), `${S.P.OIL_LOW}초 남으면 한 번, 바닥나면 한 번 알림 (등불이 작아질 뿐 쓰러지지는 않음)`);
}
{
  const rows = flat(30); rows[7] = '#S    J     J' + rows[7].slice(13);
  const w = S.createWorld({ rows, jarBack: 5 }); const p = S.addPlayer(w, 1); w.ev.length = 0;
  p.go = true; S.setInput(p, 1, 0); run(w, 2.5);
  ok(near(w.oil, S.P.OIL_MAX + w.oilBonus - 2.5 + S.P.OIL_JAR * 2, 0.05) && w.jars[0].taken && w.jars[1].taken && evs(w, 'jar') === 2, '기름 항아리에 닿으면 탐험대 기름이 늘어남 (가득 찬 것보다 많아져도 됨)', `${w.oil.toFixed(1)}초`);
  run(w, 4);
  ok(!w.jars[0].taken && evs(w, 'jarBack') === 1, '시험 동굴에서는 가져간 항아리가 정해진 시간 뒤 다시 생김');
  w.oil = 3; w.oilLow = w.oilOut = true; w.jars[1].taken = true; S.resetFloor(w);
  ok(w.oil === S.P.OIL_MAX && !w.oilLow && !w.oilOut && !w.jars[1].taken, '모두 처음 자리로 돌아가면 기름이 가득 차고 항아리도 다시 놓임');
}
{
  const { w, p } = mk(flat(40)); p.go = true; p.done = true; run(w, 0.1); const o = w.oil; run(w, 3);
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
  // (8단계: 서 있는 사람이 모두 그 밑인 자리에는 안 떨어짐. 그래서 멀리 선 동료를 하나 더 세우고, 돌은 첫 사람을 노리게 rnd를 고정)
  const w = rockCave(), p = S.addPlayer(w, 1), far = S.addPlayer(w, 2); S.place(w, p, 9.5, 8); S.place(w, far, 17.5, 8); p.go = true; w.goT = 0; w.rockT = 0.01; w.rnd = () => 0; w.ev.length = 0;
  run(w, 0.1);
  const warn = w.ev.find((e) => e.k === 'rockWarn');
  ok(warn && warn.x === 9.5 && w.rocks.length === 1 && w.rocks[0].st === 0, '움직이는 사람 가까이의 낙석 자리(!)에서 예고 (천장이 흔들림)');
  let fallAt = 0, t = 0; run(w, 2, () => { t += H; if (!fallAt && w.ev.some((e) => e.k === 'rockFall')) fallAt = t; });
  ok(near(fallAt + 0.1, S.P.ROCK_WARN, 0.03) && p.stun > 0 && w.ev.some((e) => e.k === 'stun' && e.rock && e.id === 1), `${S.P.ROCK_WARN}초 예고 뒤 떨어지고, 밑에 있으면 맞아 기절`, `${(fallAt + 0.1).toFixed(2)}초에 떨어짐`);
  const w2 = rockCave(), q = S.addPlayer(w2, 1), far2 = S.addPlayer(w2, 2); S.place(w2, q, 9.5, 8); S.place(w2, far2, 17.5, 8); q.go = true; w2.goT = 0; w2.rockT = 0.01; w2.rnd = () => 0;
  run(w2, 0.3); S.setInput(q, 1, 0); run(w2, 2);
  ok(!(q.stun > 0) && w2.ev.some((e) => e.k === 'rockLand' && !e.hit), '예고를 보고 비키면 안 맞음');
  const w3 = rockCave(), a = S.addPlayer(w3, 1), b = S.addPlayer(w3, 2), c3 = S.addPlayer(w3, 3);
  for (const z of [a, b, c3]) { S.place(w3, z, z === c3 ? 12.5 : 9.5, 8); z.go = true; } w3.goT = 0; a.stun = b.stun = 30; w3.rockT = 0.01; run(w3, 1.5); // (셋째는 떨어져 있어 일으키지 않음)
  ok(!w3.ev.some((e) => e.k === 'rockWarn'), '두 사람 이상 쓰러져 있으면 새 낙석이 안 생김 (숨 돌릴 틈)');
  const w4 = rockCave(), s1 = S.addPlayer(w4, 1); S.place(w4, s1, 9.5, 8); s1.go = true; w4.goT = 0; w4.rockT = 0.01; run(w4, 3);
  ok(!w4.ev.some((e) => e.k === 'rockWarn'), '(8단계) 서 있는 사람이 모두 그 밑인 자리에는 안 떨어짐 (돌 하나에 탐험대가 모두 쓰러져 바로 실패하지 않게)');
  Object.assign(S.P, keep);
}

console.log('\n1층 · 승강기 · 결과 (4단계)');
{
  const c = S.parseCave(Floor1), big = c.gems.filter((g) => g.big).length;
  const w = S.createWorld(Floor1);
  ok(c.lift && c.gems.length === 7 && big === 1 && S.gemTotal(w) === 11 && c.rockSpots.length >= 12, '1층: 보석은 덤 (작은 보석 6 · 큰 보석 1, 모두 11), 낙석 자리, 승강기', `낙석 자리 ${c.rockSpots.length}곳, 승강기 x ${c.lift.x0}~${c.lift.x1}`);
  ok(!w.rope && c.rooms.length === 4 && c.boxes.length === 4 && c.boxes.every((b, i) => b.room === i) && c.doors.filter((d) => d.plates.length).length === 1 && c.plates.length === 2, '1층: 밧줄 방 넷(입구마다 상자) · 둘이 누르는 문 하나 · 평소엔 줄 없음');
  const locks = c.doors.filter((d) => d.lock);
  ok(c.keys.length === 2 && locks.length === 2 && locks.every((d) => d.keys.length === 1) && c.zones.some((z) => z.kind === 'gas') && c.zones.some((z) => z.kind === 'thin'), '1층: 열쇠 수정 둘 · 잠긴 쇠창살 둘 (열쇠마다 가장 가까운 쇠창살) · 독가스 굴 · 숨 가쁜 구역');
  ok(!c.rockSpots.some((s) => s.land === c.lift.y && s.x > c.lift.x0 - 1 && s.x < c.lift.x1 + 1), '승강기 위에는 낙석 자리가 없음');
}
function liftTeam(n) {
  const w = S.createWorld(Floor1), ps = []; for (let i = 0; i < n; i++) ps.push(S.addPlayer(w, i + 1));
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
  S.moveTo(w, ps[1], L.x0 - 5, L.y); // (몸만 승강기 밖으로)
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
  w.oil = 40; w.carried = 5; w.cart = 5; ps[0].st = { mined: 3, revives: 2, falls: 1, stuns: 1, chokes: 0 }; ps[1].st = { mined: 2, revives: 2, falls: 0, stuns: 1, chokes: 0 };
  w.phase = 'lift'; w.liftT = S.P.LIFT_T; run(w, 0.02);
  const r = w.result;
  ok(r.ok && r.stars.join() === 'true,true,true' && r.score === S.P.CLEAR_PTS + 3 * S.P.STAR_PTS + 5 + 4 && r.clearPts === S.P.CLEAR_PTS && r.goal === undefined, `목표는 승강기 도착. 별 셋: 아무도 사망하지 않음 · 기절이 인원 수 이하 · 숨 막혀 쓰러진 사람 없음. 점수 = 도착 ${S.P.CLEAR_PTS} + 별마다 ${S.P.STAR_PTS} + 보석(덤) + 기름 10초마다 1`, `점수 ${r.score}`);
  const rescue = r.titles.find((x) => x.k === 'rescue'), miner = r.titles.find((x) => x.k === 'miner');
  ok(rescue && rescue.ids.length === 2 && miner && miner.ids.join() === '1' && r.titles.find((x) => x.k === 'faller').ids.join() === '1', '칭호: 구조왕 · 보석왕 · 낙하왕 (같으면 같이 받음)');
  const s1 = liftTeam(1); s1.w.oil = 10; s1.ps[0].st.stuns = 2; s1.ps[0].st.chokes = 1; s1.w.phase = 'lift'; s1.w.liftT = S.P.LIFT_T; run(s1.w, 0.02);
  ok(s1.w.result.stars.join() === 'true,false,false' && s1.w.result.score === S.P.CLEAR_PTS + S.P.STAR_PTS + 1 && s1.w.result.chokes === 1, '보석 · 기름이 없어도 도착하면 100점대. 기절이 많거나 숨이 막혀 쓰러졌으면 그 별은 없음', `점수 ${s1.w.result.score}`);
  const s2 = liftTeam(2); s2.ps[1].stun = 0.01; s2.ps[1].go = true; run(s2.w, 0.1); s2.w.phase = 'lift'; s2.w.liftT = S.P.LIFT_T; run(s2.w, 0.02);
  ok(s2.ps[1].dead && s2.w.result.ok && s2.w.result.stars[0] === false, '누가 사망하면 첫 별이 없음 (그래도 도착하면 성공)');
}

console.log('\n밧줄 아이템 (5단계)');
// 시험 방: 30m 평지, 왼쪽 20m가 밧줄 방, x 4.5에 밧줄 상자
function itemWorld(n) {
  const rows = flat(30); rows[7] = '#S  R' + ' '.repeat(24) + '#';
  const w = S.createWorld({ rows, rooms: [{ x0: 0, y0: 0, x1: 20, y1: 9, kind: 'test', name: '시험 방' }] }), ps = [];
  for (let i = 0; i < n; i++) ps.push(S.addPlayer(w, i + 1));
  return { w, ps };
}
const ropeOk = (w) => w.ropes.every((r) => r.a.rn === r && r.b.rp === r && !Rope.check(w.cave, r.g));
const holding = (w, i) => w.players.filter((p) => p.coil === i).length + w.ropes.filter((r) => r.box === i).length; // 상자 밖에 나가 있는 밧줄
{
  const { w, ps } = itemWorld(3), [A, B, C] = ps;
  ok(!w.rope && w.ropes.length === 0 && w.cave.boxes.length === 1 && w.cave.boxes[0].room === 0, '평소에는 줄 없이 흩어져 다님 (밧줄 상자 · 밧줄 방을 지도에서 읽음)');
  S.place(w, A, 2, 8); S.place(w, B, 2.5, 8); S.place(w, C, 1.5, 8); w.ev.length = 0;
  S.setInput(A, 1, 0); run(w, 0.6); S.setInput(A, 0, 0);
  ok(A.coil === 0 && w.boxes[0].out === 1 && evs(w, 'coil') === 1, '상자 가까이 가면 밧줄을 하나 집음');
  S.setInput(B, 1, 0); S.setInput(C, 1, 0); run(w, 0.6); S.setInput(B, 0, 0); S.setInput(C, 0, 0);
  ok(B.coil === 0 && C.coil === -1 && w.boxes[0].out === 2, `상자 하나에 ${S.P.BOX_N}묶음, 다 가져가면 더 못 집음`);
  S.place(w, A, 6, 8); S.place(w, B, 12, 8); S.place(w, C, 17, 8); run(w, 0.1); w.ev.length = 0;
  ok(!S.useRope(w, A) && !w.ropes.length, `${S.P.TIE_R}m 안에 동료가 없으면 못 묶음`);
  S.place(w, B, 9, 8); run(w, 0.1); w.ev.length = 0;
  ok(S.useRope(w, A) && w.ropes.length === 1 && A.coil === -1 && w.boxes[0].out === 2 && w.ropes[0].t === S.P.ROPE_TIME && evs(w, 'tie') === 1 && ropeOk(w), `도구 버튼: ${S.P.TIE_R}m 안의 가장 가까운 동료와 묶임 (${S.P.ROPE_TIME}초)`);
  let warnAt = 0, t = 0; run(w, S.P.ROPE_TIME + 0.1, () => { t += H; if (!warnAt && w.ev.some((e) => e.k === 'ropeWarn')) warnAt = t; });
  const un = w.ev.find((e) => e.k === 'untie');
  ok(near(warnAt, S.P.ROPE_TIME - S.P.ROPE_WARN, 0.02) && un && un.why === 'time' && !w.ropes.length && !A.rn && !B.rp && w.boxes[0].out === 1, `${S.P.ROPE_WARN}초 남으면 알리고, 시간이 끝나면 풀려 밧줄이 상자로 돌아감`, `알림 ${warnAt.toFixed(2)}초`);
  w.ev.length = 0; S.useRope(w, B); ok(w.ropes.length === 1 && w.boxes[0].out === 1, '들고 있던 사람이 또 묶을 수 있음');
  S.untieAll(w, A, 'self'); ok(!w.ropes.length && w.ev.some((e) => e.k === 'untie' && e.why === 'self') && w.boxes[0].out === 0, '길게 눌러 풀면 밧줄이 상자로 돌아감');
}
{
  const { w, ps } = itemWorld(2), [A, B] = ps;
  S.place(w, A, 17, 8); S.place(w, B, 18.5, 8); A.coil = 0; w.boxes[0].out = 1; run(w, 0.1); S.useRope(w, A); w.ev.length = 0;
  S.setInput(A, 1, 0); run(w, 0.9); S.setInput(A, 0, 0); run(w, 0.3);
  ok(w.ropes.length === 1 && S.roomAt(w.cave, A.x, A.y - 0.45) < 0, '한 사람만 방 밖이면 안 풀림');
  S.setInput(B, 1, 0); run(w, 0.9); S.setInput(B, 0, 0); run(w, 0.1);
  ok(!w.ropes.length && w.ev.some((e) => e.k === 'untie' && e.why === 'exit') && w.boxes[0].out === 0, '묶인 둘이 모두 방 밖에서 땅을 디디면 풀리고 밧줄은 상자로');
  S.place(w, A, 18, 8); A.coil = 0; w.boxes[0].out = 1; run(w, 0.05); w.ev.length = 0;
  S.setInput(A, 1, 0); run(w, 0.6); S.setInput(A, 0, 0);
  ok(A.coil === -1 && w.boxes[0].out === 0 && w.ev.some((e) => e.k === 'coilBack' && e.why === 'out'), '밧줄을 든 채 방을 나가면 상자로 돌아감');
  S.place(w, B, 25, 8); A.coil = 0; w.boxes[0].out = 1; ok(!S.useRope(w, A), '방 밖에서는 못 묶음'); A.coil = -1; w.boxes[0].out = 0;
}
{
  // 세 사람 · 네 사람이 한 줄: 빈 쪽끼리 잇도록 동료 쪽 줄을 뒤집음. 줄 가운데 사람은 더 못 묶음
  const { w, ps } = itemWorld(4), [A, B, C, D] = ps;
  S.place(w, A, 6, 8); S.place(w, B, 8, 8); S.place(w, D, 10, 8); S.place(w, C, 12.5, 8); run(w, 0.1);
  A.coil = 0; C.coil = 0; B.coil = 0; w.boxes[0].out = 3;
  S.useRope(w, A); S.useRope(w, C); // A-B, C-D
  const fl = S.useRope(w, B); // B는 앞이 비었고, 가장 가까운 D는 뒤가 비어 있음 → C-D 줄을 뒤집어 B-D로 이음
  const ch = S.chains(w);
  ok(fl && ch.length === 1 && ch[0].ps.map((p) => p.id).join() === '1,2,4,3' && ropeOk(w), '이미 묶인 사람끼리 또 묶으면 한 줄이 됨 (필요하면 동료 쪽 줄을 뒤집음)', ch.map((c) => c.ps.map((p) => p.id).join('→')).join(' / '));
  B.coil = 0; ok(!S.tieTarget(w, B), '줄 가운데 사람은 더 못 묶음'); B.coil = -1;
  S.setInput(A, -1, 0); S.setInput(C, 1, 0); run(w, 1.5); S.setInput(A, 0, 0); S.setInput(C, 0, 0); run(w, 0.5);
  ok(ropeOk(w) && w.ropes.every((r) => Rope.length(r.g) <= S.limitOf(r) + 0.05), '네 사람이 양쪽으로 끌어도 줄 모양이 맞음');
  D.stun = 0.01; D.go = true; run(w, 0.1);
  ok(D.dead && !D.rp && !D.rn && w.ropes.length === 1 && S.chains(w).length === 1 && w.ev.some((e) => e.k === 'untie' && e.why === 'die') && holding(w, 0) === w.boxes[0].out, '사망하면 그 사람 줄이 풀림 (밧줄은 상자로)');
  S.respawn(w, A); ok(!w.ropes.length && w.boxes[0].out === 0, '처음 자리로 가면 줄이 풀림');
}
console.log('\n밧줄 방 (1층): 혼자는 못 건너고, 둘이 묶이면 건넘');
// 두 사람을 대본대로 움직임: [[이름, 끝났나(w,p,o), 입력(w,p,o) → [ix, iy, 점프]], ...]
function script(w, ps, scripts, T) {
  const at = ps.map(() => 0);
  for (let f = 0; f < T * 120; f++) {
    ps.forEach((p, k) => {
      const sc = scripts[k]; let i = at[k];
      while (i < sc.length && sc[i][1](w, p, ps[1 - k])) i++;
      at[k] = i;
      if (i >= sc.length) { S.setInput(p, 0, 0); return; }
      const [ix, iy, j] = sc[i][2](w, p, ps[1 - k]); S.setInput(p, ix, iy); if (j) S.pressJump(p);
    });
    S.step(w); w.ev.length = 0;
    if (at.every((i, k) => i >= scripts[k].length)) return { ok: true, t: w.t };
  }
  return { ok: false, at };
}
function roomPair(ri, coil) {
  const w = S.createWorld(Floor1, { seed: 7 }), R = w.cave.rooms[ri], b = R.bot, d = b.dir;
  const A = S.addPlayer(w, 1), B = S.addPlayer(w, 2);
  S.place(w, A, b.edge - d * 0.8, b.top); S.place(w, B, b.edge - d * 0.35, b.top); run(w, 0.25);
  w.rocks = []; w.rockT = 1e9; // (낙석은 빼고)
  if (coil) { A.coil = w.cave.boxes.findIndex((x) => x.room === ri); w.boxes[A.coil].out = 1; S.useRope(w, A); }
  w.ev.length = 0; return { w, R, b, d, A, B };
}
for (const ri of [0, 2, 3]) {
  const { w, R, b, d, A, B } = roomPair(ri, true), isLow = (p) => p.ground && Math.abs(p.y - b.low) < 0.01;
  // B: 끝으로 걸어 나가 매달림 → 내려감 (틈은 흔들어 건넘) → 버티는 자리. A: B가 서면 멀리 뛰어내려 줄에 매달렸다 올라섬
  const scB = [
    ['떨어지기', (w, p) => !p.ground, () => [d * 0.5, 0, 0]],
    ['붙잡기', (w, p) => p.hang || p.ground, () => [0, 0, 0]],
    R.kind === 'gap' ? ['건너기', (w, p) => p.ground, (w, p) => [p.vx >= 0 ? 1 : -1, p.y < b.low + 0.3 ? 1 : 0, 0]] : ['내려가기', (w, p) => p.ground, () => [0, 1, 0]],
    ['자리로', (w, p) => Math.abs(p.x - b.lowX) < 0.35, (w, p) => [Math.sign(b.lowX - p.x) * 0.4, 0, 0]],
    ['기다리기', (w, p, o) => isLow(o), () => [0, 0, 0]],
  ];
  const scA = [
    ['B가 설 때까지', (w, p, o) => isLow(o) && Math.abs(o.x - b.lowX) < 0.35, () => [0, 0, 0]],
    ['달려 뛰어내리기', (w, p) => p.hang || (p.ground && p.y > b.top + 0.5), () => [d, 0, 0]],
    ['줄 타고 오르기', (w, p) => p.ground, () => [d * 0.3, -1, 0]],
  ];
  const r = script(w, [A, B], [scA, scB], 25);
  ok(r.ok && isLow(A) && isLow(B) && !(A.stun > 0) && !(B.stun > 0) && w.ropes.length === 1, `${R.name} (${ri === 2 ? '틈' : d > 0 ? '오른쪽' : '왼쪽'}): 한 사람이 먼저 내려가 버티고, 남은 사람은 달려 뛰어내려 줄에 매달렸다 올라섬`, r.ok ? `${(r.t - 0.25).toFixed(1)}초` : `대본 ${r.at}에서 멈춤, A (${A.x.toFixed(1)}, ${A.y.toFixed(1)}) B (${B.x.toFixed(1)}, ${B.y.toFixed(1)})`);
  // 혼자 (줄 없이) 같은 곳을 달려 뛰어내리면 기절
  const s = roomPair(ri, false); S.setInput(s.A, d, 0); run(s.w, 3);
  ok(s.A.stun > 0, `${R.name}: 줄 없이 뛰어내리면 기절`, `${(s.A.y - b.top).toFixed(0)}m 떨어짐`);
}
{
  // 구덩이 열쇠: 줄로 내려가 열쇠 수정을 줍고, 줄을 잡고(위) 올라옴 → 왼쪽 잠긴 쇠창살이 열림
  const { w, b, d, A, B } = roomPair(1, true), c = w.cave, di = c.keys[0].door, D = c.doors[di];
  const scB = [
    ['떨어지기', (w, p) => !p.ground, () => [d * 0.5, 0, 0]],
    ['붙잡기', (w, p) => p.hang || p.ground, () => [0, 0, 0]],
    ['내려가기', (w, p) => p.ground, () => [0, 1, 0]],
    ...b.mine.map((x) => ['열쇠 쪽으로', (w, p) => Math.abs(p.x - x) < 0.12, (w, p) => [Math.sign(x - p.x) * 0.4, 0, 0]]),
    ['줄 아래로', (w, p) => Math.abs(p.x - b.lowX) < 0.15, (w, p) => [Math.sign(b.lowX - p.x) * 0.4, 0, 0]],
    ['줄 잡고 오르기', (w, p) => p.ground && Math.abs(p.y - b.top) < 0.01, () => [0, -1, 0]],
  ];
  const shut0 = S.solid(c, D.x0, D.y1 - 1);
  const r = script(w, [A, B], [[['버티기', (w, p, o) => o.ground && Math.abs(o.y - b.top) < 0.01 && w.keys[0].taken, () => [0, 0, 0]]], scB], 30);
  ok(r.ok && w.keys[0].taken && !(B.stun > 0) && shut0 && w.doors[di].open && !S.solid(c, D.x0, D.y1 - 1), '구덩이 열쇠: 줄로 내려가 열쇠 수정을 줍고 줄을 타고 올라옴 → 잠긴 쇠창살이 열림', r.ok ? `${(r.t - 0.25).toFixed(1)}초` : `대본 ${r.at}, B (${B.x.toFixed(1)}, ${B.y.toFixed(1)})`);
  const s = roomPair(1, false); S.setInput(s.A, d * 0.5, 0); run(s.w, 2);
  ok(s.A.stun > 0, '구덩이: 줄 없이 뛰어들면 기절');
}
{
  // 매달려 있는데 시간이 끝나면 떨어짐
  const { w, b, d, A, B } = roomPair(0, true);
  S.setInput(B, d * 0.5, 0); run(w, 1.2); S.setInput(B, 0, 0);
  const hung = B.hang; w.ropes[0].t = 0.05; run(w, 0.1);
  const fell = !B.hang && !w.ropes.length; run(w, 2);
  ok(hung && fell && B.ground && B.y > b.top + 1, '매달려 있을 때 밧줄 시간이 끝나면 그대로 떨어짐', `${(B.y - b.top).toFixed(1)}m 아래`);
}
console.log('\n둘이 누르는 문 (1층)');
{
  const w = S.createWorld(Floor1, { seed: 3 }), c = w.cave, di = c.doors.findIndex((x) => x.plates.length), d = c.doors[di], [p0, p1] = d.plates.map((k) => c.plates[k]);
  const A = S.addPlayer(w, 1), B = S.addPlayer(w, 2); w.rockT = 1e9;
  ok(!d.lock && d.plates.length === 2 && S.solid(c, d.x0, d.y0 + 1), '문 하나에 발판 둘, 처음엔 닫혀 있음');
  S.place(w, A, d.x0 - 1.2, d.y1); S.setInput(A, 1, 0); run(w, 1); S.setInput(A, 0, 0);
  ok(A.x < d.x0 - S.D.HW + 0.01, '닫힌 문은 못 지나감 (쇠창살)', `x ${A.x.toFixed(2)}`);
  const L = Light.build(c), poly = Light.visible(L, d.x0 - 1, d.y1 - 1, 6, 40, 0.22); let far = 0; for (let i = 0; i < poly.length; i += 2) far = Math.max(far, poly[i]);
  ok(far > d.x1 + 1, '빛은 쇠창살 사이로 지나감', `빛이 닿는 가장 먼 x ${far.toFixed(1)}`);
  S.place(w, A, p0.x, p0.y); run(w, 1.5);
  ok(!w.doors[di].open && w.doors[di].n === 1, '발판 하나만 밟으면 안 열림');
  S.place(w, B, p1.x, p1.y); w.ev.length = 0; let t = 0; run(w, 1, () => { if (w.doors[di].open) return false; t += H; });
  ok(w.doors[di].open && near(t, S.P.PLATE_T, 0.05) && !S.solid(c, d.x0, d.y0 + 1) && evs(w, 'door') === 1, `둘이 같이 ${S.P.PLATE_T}초 밟으면 열림`, `${t.toFixed(2)}초`);
  S.place(w, A, d.x0 - 1.2, d.y1); S.place(w, B, 10, 24); S.setInput(A, 1, 0); run(w, 1); S.setInput(A, 0, 0);
  ok(w.doors[di].open && A.x > d.x1, '한 번 열리면 그 층 동안 열려 있음');
  S.resetRun(w); ok(!w.doors[di].open && S.solid(c, d.x0, d.y0 + 1), '다시 하기면 다시 닫힘');
}

console.log('\n열쇠 수정 · 잠긴 쇠창살 · 독가스 · 숨 가쁜 구역 (1층)');
{
  const w = S.createWorld(Floor1, { seed: 4 }), c = w.cave, ki = 1, k = c.keys[ki], di = k.door, D = c.doors[di];
  const A = S.addPlayer(w, 1), B = S.addPlayer(w, 2); w.rockT = 1e9;
  ok(D.lock && !D.plates.length && S.solid(c, D.x0, D.y1 - 1) && !w.doors[di].open, '잠긴 쇠창살: 처음엔 닫혀 있음 (발판 없음)');
  S.place(w, A, D.x0 - 1.2, D.y1); S.setInput(A, 1, 0); run(w, 1); S.setInput(A, 0, 0);
  ok(A.x < D.x0 - S.D.HW + 0.01, '열쇠 수정 없이는 못 지나감', `x ${A.x.toFixed(2)}`);
  S.place(w, B, k.x + 3, k.y); B.stun = 5; S.moveTo(w, B, k.x, k.y); run(w, 0.2);
  ok(!w.keys[ki].taken, '쓰러진 사람은 열쇠 수정을 못 주움');
  B.stun = 0; w.ev.length = 0; run(w, 0.1);
  const e = w.ev.find((x) => x.k === 'key'), de = w.ev.find((x) => x.k === 'door');
  ok(w.keys[ki].taken && e && e.id === 2 && e.door === di && de && de.lock === 1 && w.doors[di].open && !S.solid(c, D.x0, D.y1 - 1), `열쇠 수정에 닿으면 (${S.P.KEY_R}m 안) 주움 → 그 쇠창살이 바로 열림 (누가 주웠든)`);
  S.setInput(A, 1, 0); run(w, 1); S.setInput(A, 0, 0);
  ok(A.x > D.x1 && !w.doors[0].open && !w.keys[0].taken, '열린 쇠창살은 지나감. 다른 쇠창살은 그 열쇠로 안 열림');
  S.resetRun(w); ok(!w.keys[ki].taken && !w.doors[di].open && S.solid(c, D.x0, D.y1 - 1), '다시 하기면 열쇠 수정은 제자리, 쇠창살은 다시 잠김');
}
{
  const w = S.createWorld(Floor1, { seed: 4 }), A = S.addPlayer(w, 1), B = S.addPlayer(w, 2), C = S.addPlayer(w, 3); w.rockT = 1e9;
  S.place(w, A, 7, 48); S.place(w, B, 27, 38); S.place(w, C, 6, 24); for (const p of [A, B, C]) p.go = true; w.ev.length = 0;
  run(w, 2);
  const used = (p) => S.P.O2_MAX - p.o2;
  ok(near(used(A), 2 * S.P.GAS_RATE, 0.05) && near(used(B), 2 * S.P.THIN_RATE, 0.05) && near(used(C), 2, 0.05) && evs(w, 'gas') === 1 && evs(w, 'thin') === 1,
    `독가스 굴에서는 산소가 ${S.P.GAS_RATE}배, 숨 가쁜 구역에서는 ${S.P.THIN_RATE}배로 빨리 줆 (들어서면 알림)`, `2초에 ${used(A).toFixed(1)} · ${used(B).toFixed(1)} · ${used(C).toFixed(1)}초`);
  const fl = (p) => S.snapshot(w).find((q) => q[0] === p.id)[5];
  ok(fl(A) & 65536 && fl(B) & 32768 && !(fl(C) & (32768 | 65536)), '화면에 보내는 모습에 구역 표시 (독가스 · 숨 가쁜 구역)');
  A.o2 = 0.1; w.ev.length = 0; run(w, 0.1);
  const st = w.ev.find((x) => x.k === 'stun' && x.id === 1);
  ok(A.stun > 0 && st && st.o2 && st.gas && A.st.chokes === 1, '가스 속에서 산소가 다 떨어지면 숨이 막혀 쓰러짐 (숨 막힘으로 셈)');
  S.place(w, B, 16.5, 38); run(w, 0.1);
  ok(B.o2 === S.P.O2_MAX, '숨 가쁜 구역 안에도 산소 구역이 있으면 가득 참');
}

console.log('\n1층 끝까지 가기 (봇, 낙석 켬)');
// 봇마다 자기 길(FLOOR1_ROUTE)을 감. 밧줄 방에서는 거기 온 동료와 짝을 짓고, 문에서는 발판을 나눠 밟음.
// 막히면(같이 건널 동료가 다 앞서 감 등) 서버처럼 동료 곁으로 옮겨 가장 가까운 데부터 이어서
function botFloor(n, seed, opt) {
  opt = opt || {};
  const w = S.createWorld(Floor1, { seed }), bots = [];
  for (let i = 0; i < n; i++) bots.push({ p: S.addPlayer(w, i + 1), b: Pilot.createPilot(Pilot.FLOOR1_ROUTE) });
  let t = 0, rocks = 0, stuns = 0, moved = 0, ties = 0;
  for (; t < 300 && w.phase !== 'done' && w.phase !== 'fail'; t += H) {
    if (opt.leaveAt && Math.abs(t - opt.leaveAt) < H / 2) { S.removePlayer(w, 1); bots.shift(); }
    for (const x of bots) {
      if (x.b.failed) { const q = S.joinNear(w, x.p); if (!q) S.respawn(w, x.p); x.b = Pilot.createPilot(Pilot.FLOOR1_ROUTE); if (q) Pilot.resume(x.b, w, x.p); moved++; }
      Pilot.drive(w, x.p, x.b, H);
    }
    S.step(w);
    for (const e of w.ev) { if (e.k === 'rockWarn') rocks++; else if (e.k === 'stun') stuns++; else if (e.k === 'tie') ties++; }
    w.ev.length = 0;
  }
  return { w, t, rocks, stuns, moved, ties };
}
{
  let all = true; const times = [], gems = []; let stuns = 0, moved = 0;
  for (const n of [2, 3, 4]) for (const seed of [1, 5, 9]) {
    const r = botFloor(n, seed), w = r.w;
    if (w.phase !== 'done' || !w.result.ok || !w.keys.every((k) => k.taken) || w.result.chokes) { all = false; console.log(`    ${n}명 씨앗 ${seed}: ${w.phase}, 열쇠 ${w.keys.filter((k) => k.taken).length}, 숨 막힘 ${w.result ? w.result.chokes : '-'}`); }
    times.push(r.t); gems.push(w.cart); stuns += r.stuns; moved += r.moved;
    if (n === 4 && seed === 1) console.log(`    (4명 씨앗 1: 낙석 ${r.rocks}번, 묶기 ${r.ties}번, ${r.t.toFixed(1)}초, 보석 ${w.cart}, 별 ${w.result ? w.result.starN : 0}개)`);
  }
  ok(all && !moved, '봇 2~4명이 밧줄 방에서 짝지어 건너고, 구덩이 · 독가스 굴의 열쇠 수정을 가져와 쇠창살을 열고, 숨 막히지 않고 승강기까지 감', `${Math.min(...times).toFixed(0)}~${Math.max(...times).toFixed(0)}초, 보석 ${Math.min(...gems)}~${Math.max(...gems)}개, 기절 ${stuns}번`);
}
{
  // 가는 도중에 봇 하나가 나감 (사람이 봇 자리를 차지할 때처럼): 남은 봇들이 이어서. 같이 건널 동료가 다 앞서 갔으면 동료 곁으로
  let all = true, moved = 0; const res = [];
  for (const at of [20, 45, 75]) for (const n of [3, 4]) {
    const r = botFloor(n, 3, { leaveAt: at }); moved += r.moved;
    if (r.w.phase !== 'done') { all = false; console.log(`    ${at}초에 나감, ${n}명: ${r.w.phase}`); }
    res.push(r.t);
  }
  ok(all, '가는 도중에 봇 하나가 나가도 남은 봇들이 승강기까지 (혼자 남으면 동료 곁으로)', `${Math.min(...res).toFixed(0)}~${Math.max(...res).toFixed(0)}초, 동료 곁으로 ${moved}번`);
}
{
  // 사람 + 봇: 사람이 먼저 내려가거나, 버티고 있다가 나중에 뛰어내리거나
  const hb = (first) => {
    const w = S.createWorld(Floor1, { seed: 11 }), R = w.cave.rooms[0], b = R.bot, d = b.dir;
    const P = S.addPlayer(w, 1), Q = S.addPlayer(w, 2); // P 사람(대본), Q 봇
    S.place(w, P, first ? b.edge - d * 0.3 : b.edge - d * 0.8, b.top); S.place(w, Q, R.x0 + 2, b.top); run(w, 0.25);
    w.rocks = []; w.rockT = 1e9;
    const bi = w.cave.boxes.findIndex((x) => x.room === 0); P.coil = bi; w.boxes[bi].out++;
    const pilot = Pilot.createPilot([['room', 0]]), isLow = (p) => p.ground && Math.abs(p.y - b.low) < 0.01;
    let st = 0, t = 0;
    for (; t < 40 && !(pilot.done && P.ground && P.y >= b.low - 0.01 && st >= 3); t += H) {
      Pilot.drive(w, Q, pilot, H);
      if (st === 0) { S.setInput(P, 0, 0); if (Q.want === 0 && Math.abs(Q.x - P.x) < 3 && Q.ground && S.useRope(w, P)) st = 1; } // 봇이 오면 묶음
      else if (st === 1 && first) { S.setInput(P, d * 0.5, 0); if (!P.ground) st = 2; }                                         // 끝으로 걸어 나가
      else if (st === 1) { S.setInput(P, 0, 0); if (isLow(Q) && Math.abs(Q.x - b.lowX) < 0.4) st = 5; }                          // (버팀) 봇이 아래에 서면
      else if (st === 2) { S.setInput(P, 0, P.hang ? 1 : 0); if (P.ground) st = 3; }                                              // 매달려 내려감
      else if (st === 3) { const dx = b.lowX - P.x; S.setInput(P, Math.abs(dx) < 0.3 ? 0 : Math.sign(dx) * 0.4, 0); }               // 버티는 자리
      else if (st === 5) { S.setInput(P, d, 0); if (P.hang) st = 6; }                                                             // 달려 뛰어내림
      else if (st === 6) { S.setInput(P, d * 0.3, -1); if (P.ground) st = 3; }                                                     // 줄 타고 올라섬
      S.step(w); w.ev.length = 0;
    }
    return { ok: pilot.done && P.ground && P.y >= b.low - 0.01 && !(P.stun > 0) && !(Q.stun > 0) && !w.ropes.length, t };
  };
  const a = hb(true), b2 = hb(false);
  ok(a.ok, '사람이 봇과 묶어 먼저 내려가면, 봇이 버티다가 뛰어내려 따라옴', `${a.t.toFixed(1)}초`);
  ok(b2.ok, '사람이 버티고 있으면 봇이 먼저 내려가 받쳐 주고, 사람이 뛰어내리면 줄이 받침', `${b2.t.toFixed(1)}초`);
}
{
  // 동료 곁으로: 혼자 떨어져 있을 때만, 기름을 씀. 늦게 들어온 사람도 같은 곳
  const w = S.createWorld(Floor1, { seed: 2 }), A = S.addPlayer(w, 1), B = S.addPlayer(w, 2);
  S.place(w, A, 6, 8); S.place(w, B, 8, 8); run(w, 0.2);
  ok(!S.rejoin(w, A), `${S.P.REJOIN_R}m 안에 동료가 있으면 '동료 곁으로'를 못 씀`);
  S.place(w, B, 24, 27); run(w, 0.2); const oil = w.oil; w.ev.length = 0;
  ok(S.rejoin(w, A) && Math.abs(A.y - 27) < 0.01 && Math.abs(A.x - B.x) < 1.5 && A.ground && near(oil - w.oil, S.P.REJOIN_OIL, 0.01) && evs(w, 'rejoin') === 1, `혼자 떨어져 있으면 동료 곁으로 옮기고 기름 ${S.P.REJOIN_OIL}초를 씀`);
  B.stun = 30; S.place(w, A, 6, 8); ok(!S.joinNear(w, A), '쓰러진 동료 곁으로는 안 옮김');
}

console.log('\n무작위 동굴 (6단계)');
// 방 조각을 이어 붙여 만든 동굴: 번호가 같으면 같은 동굴, 승강기까지 길이 있고 밧줄 · 열쇠 없이는 못 감, 봇이 끝까지 감.
// 수천 개는 tools/cavecheck.js (여기는 빨리 보는 것만)
{
  const Gen = require('../cavegen.js'), Plan = require('../caveplan.js'), PCS = require('../pieces/floor1.js').pieces;
  const bad = PCS.filter((pc) => { const r = Gen.checkPiece(pc); return !r.length || r.some((x) => !x.ok); });
  ok(!bad.length, `방 조각 ${PCS.length}개 모두 혼자 검사 통과 (출입구마다 짧은 굴을 붙여 길 찾기)`, bad.map((pc) => pc.id).join(', '));
  let made = 0, same = 0, rope = 0, keys = 0, gems = 0; const N = 40;
  for (let s = 1; s <= N; s++) {
    const g = Gen.generate(s); if (!g.ok) continue; made++;
    if (Gen.generate(s).src.rows.join('') === g.src.rows.join('')) same++;
    const pl = Plan.plan(g.src);
    if (pl.ok && pl.needRope) rope++;
    if (pl.ok && pl.needKeys.length === 2 && pl.needKeys.every(Boolean)) keys++;
    if (S.parseCave(g.src).gems.length === 7) gems++;
  }
  ok(made === N && same === N, `동굴 ${N}개 모두 만들어지고, 같은 번호는 같은 동굴`);
  ok(rope === N && keys === N, '모두 밧줄 방 없이는 못 가고, 열쇠 수정 둘 다 없으면 못 감');
  ok(gems === N, '보석은 동굴마다 7개 (덤)');
  const a = Gen.generate(1).src.rows.join(''), b = Gen.generate(2).src.rows.join('');
  ok(a !== b, '번호가 다르면 다른 동굴');
  let fin = 0, worst = 0; const runs = [];
  for (const [s, n] of [[1, 2], [2, 3], [3, 4], [4, 2], [5, 3]]) {
    const g = Gen.generate(s), w = S.createWorld(g.src, { seed: s }), bots = [];
    for (let i = 0; i < n; i++) bots.push({ p: S.addPlayer(w, i + 1), b: Pilot.createPilot(g.route) });
    let t = 0;
    for (; t < 300 && w.phase !== 'done' && w.phase !== 'fail' && !bots.some((x) => x.b.failed); t += H) { for (const x of bots) Pilot.drive(w, x.p, x.b, H); S.step(w); w.ev.length = 0; }
    if (w.phase === 'done') fin++;
    worst = Math.max(worst, t); runs.push(`${s}번 ${n}명 ${t.toFixed(0)}초`);
  }
  ok(fin === 5, '봇 2~4명이 무작위 동굴 다섯 개를 승강기까지 (낙석 켬)', runs.join(', '));
}

console.log('\n봇이 쓰러진 동료 구하기 (6단계 고침)');
// 사람 하나(봇 길을 따라 걷지만 봇이 아님, 늦게 출발)를 아무 때나 쓰러뜨려 봇이 사망 전에 와서 일으키는지. 수천 번은 tools/rescuecheck.js
{
  const Gen = require('../cavegen.js'), { scene } = require('./rescuecheck.js');
  let n = 0, woke = 0, fin = 0, jumps = 0; const slow = [];
  for (const [s, bots, at, lag] of [[4, 1, 5.72, 14.7], [14, 1, 41.74, 2.28], [26, 1, 13.44, 13.28], [61, 3, 8.47, 0.07], [205, 1, 30.69, 18.26], [252, 2, 36.77, 5.56], [329, 1, 13.78, 12.9], [7, 1, 62.78, 12.58], [90, 1, 32.49, 9.36], [57, 1, 24.05, 13.38]]) {
    const g = Gen.generate(s), o = scene(g.src, g.route, bots, at, lag, s * 10 + bots);
    if (!o.stunned) continue;
    n++; if (o.woke && !o.died) woke++; if (o.end === 'done') fin++; else slow.push(`${s}번 ${o.end}`);
  }
  ok(n >= 9 && woke === n && fin === n, `예전에 봇이 안 와서 사망하던 장면 ${n}개: 모두 사망 전에 일으키고 승강기까지`, slow.join(', '));
  // '동료 곁으로' 구하기: 걸어서는 못 가는 곳에 쓰러진 동료 곁으로 옮기고 기름 15초를 씀
  const g = Gen.generate(4), w = S.createWorld(g.src, { seed: 1 }), A = S.addPlayer(w, 1), B = S.addPlayer(w, 2);
  const sp = w.cave.spawns[0], oil0 = w.oil;
  S.place(w, A, sp.x, sp.y); S.place(w, B, (w.cave.lift.x0 + w.cave.lift.x1) / 2, w.cave.lift.y);
  for (let i = 0; i < 30; i++) S.step(w);
  A.stun = S.P.DIE_T; w.ev.length = 0;
  const moved = S.rescueTo(w, B, A);
  ok(moved && Math.abs(B.x - A.x) <= S.P.REVIVE_R && Math.abs(B.y - A.y) < 0.05 && Math.abs(w.oil - (oil0 - S.P.REJOIN_OIL)) < 0.01 && w.ev.some((e) => e.k === 'saveJump' && e.id === 2 && e.near === 1), "봇이 걸어서 못 가면 '동료 곁으로'처럼 쓰러진 동료 곁으로 옮김 (기름 15초)");
  for (let i = 0; i < 2.2 / H; i++) S.step(w);
  ok(!(A.stun > 0), '옮겨 간 곁에 2초 서 있으면 일어남');
  // 혼자 남아 더 갈 수 없음: 나머지는 사망, 밧줄 방 없이는 승강기까지 못 감 → 실패 (판이 멈추지 않게)
  const w2 = S.createWorld(g.src, { seed: 1 }), H1 = S.addPlayer(w2, 1), B2 = S.addPlayer(w2, 2);
  S.place(w2, B2, (w2.cave.lift.x0 + w2.cave.lift.x1) / 2, w2.cave.lift.y); // (곁에 있으면 일으켜 주니 멀리)
  for (let i = 0; i < 30; i++) S.step(w2);
  ok(!Pilot.stranded(w2), '둘 다 멀쩡하면 더 갈 수 있음');
  B2.stun = S.P.DIE_T; ok(!Pilot.stranded(w2), '동료가 쓰러져 있기만 하면 (일으킬 수 있음) 아직 아님');
  B2.stun = 0.01; for (let i = 0; i < 3; i++) S.step(w2);
  ok(B2.dead && Pilot.stranded(w2), '동료가 사망하고 혼자 남아 밧줄 방을 건널 수 없으면 더 갈 수 없음');
  ok(S.failFloor(w2, 'alone') && w2.phase === 'fail' && w2.result && w2.result.why === 'alone' && !w2.result.ok, '그러면 그 층은 실패 (결과에 까닭)');
  const w3 = S.createWorld(g.src, { seed: 1 }), H3 = S.addPlayer(w3, 1), B3 = S.addPlayer(w3, 2);
  S.place(w3, H3, (w3.cave.lift.x0 + w3.cave.lift.x1) / 2 - 3, w3.cave.lift.y);
  for (let i = 0; i < 30; i++) S.step(w3);
  B3.stun = 0.01; for (let i = 0; i < 3; i++) S.step(w3);
  ok(B3.dead && !Pilot.stranded(w3), '혼자 남아도 밧줄 방 없이 승강기까지 갈 수 있으면 계속');
}

console.log('\n도구 (7단계): 곡괭이 · 큰 등불 · 방패 · 산소 주머니 · 낙석 골짜기');
{ // 곡괭이: 벽에 낀 금 간 바위 (3칸 높이)
  const rows = flat(20); for (let y = 1; y <= 4; y++) rows[y] = rows[y].slice(0, 11) + '#' + rows[y].slice(12); for (let y = 5; y <= 7; y++) rows[y] = rows[y].slice(0, 11) + 'X' + rows[y].slice(12);
  const { w, p } = mk(rows), c = w.cave;
  ok(c.cracks.length === 1 && c.cracks[0].cells.length === 3 && !c.cracks[0].hidden && S.tileAt(c, 11, 6) === S.T.ROCK && w.cracks[0].seen, '지도 글자 X: 붙은 칸이 한 덩어리 (부서지기 전에는 바위)');
  S.place(w, p, 5, 8); run(w, 0.3); w.ev.length = 0;
  ok(!S.toolDown(w, p), '도구가 없으면 버튼이 아무것도 안 함');
  S.setTool(w, p, 'pick'); w.ev.length = 0;
  ok(!S.toolDown(w, p) && evs(w, 'toolMiss') === 1, '곡괭이: 손이 닿는 금 간 바위가 없으면 toolMiss (폰이 알려 줌)');
  S.toolUp(w, p); S.setInput(p, 1, 0); run(w, 1.5); S.setInput(p, 0, 0); run(w, 0.2); w.ev.length = 0;
  let t = 0; const ok1 = S.toolDown(w, p); S.toolUp(w, p);
  run(w, 3, () => { if (w.cracks[0].broken) return false; t += H; });
  ok(ok1 && w.cracks[0].broken && near(t, S.P.PICK_T, 0.05) && S.tileAt(c, 11, 6) === S.T.AIR && evs(w, 'mineRock') >= 3 && evs(w, 'rockBreak') === 1 && p.st.digs === 1, `한 번 누르면 붙어 있는 동안 계속 쪼아 ${S.P.PICK_T}초에 부서짐 (쪼는 소리 여러 번)`, `${t.toFixed(2)}초, 쪼는 소리 ${evs(w, 'mineRock')}번`);
  S.setInput(p, 1, 0); run(w, 1.5);
  ok(p.x > 13, '부서진 자리로 지나감', `x ${p.x.toFixed(2)}`);
  S.resetFloor(w);
  ok(!w.cracks[0].broken && S.tileAt(c, 11, 6) === S.T.ROCK, '층을 처음부터 하면 다시 바위');
  // 둘이 양쪽에서 쪼면 두 배로 빨리 · 떠나면 멈추고 천천히 되돌아옴
  const w2 = S.createWorld({ rows }), a = S.addPlayer(w2, 1), b = S.addPlayer(w2, 2);
  S.setTool(w2, a, 'pick'); S.setTool(w2, b, 'pick'); S.place(w2, a, 10.4, 8); S.place(w2, b, 12.6, 8); run(w2, 0.3); a.face = 1; b.face = -1;
  S.toolDown(w2, a); S.toolDown(w2, b); let t2 = 0; run(w2, 2, () => { if (w2.cracks[0].broken) return false; t2 += H; });
  ok(near(t2, S.P.PICK_T / 2, 0.05), '두 사람이 같이 쪼면 두 배로 빨리', `${t2.toFixed(2)}초`);
  const w3 = S.createWorld({ rows }), q = S.addPlayer(w3, 1); S.setTool(w3, q, 'pick'); S.place(w3, q, 10.4, 8); run(w3, 0.3); q.face = 1;
  S.toolDown(w3, q); run(w3, 0.9); S.setInput(q, -1, 0); run(w3, 0.4); const pr = w3.cracks[0].prog; run(w3, 1);
  ok(q.dig < 0 && pr > 0.4 && w3.cracks[0].prog < pr && !w3.cracks[0].broken, '떠나면 쪼기를 멈추고 쪼던 것은 천천히 되돌아옴', `${Math.round(pr * 100)}% → ${Math.round(w3.cracks[0].prog * 100)}%`);
}
{ // 바닥 뚜껑: 부수면 밑의 사다리가 이어짐 (위에서 · 아래에서)
  const rows = ['############', ...Array(6).fill('#          #'), '#S         #', '#####X######', ...Array(4).fill('#    H     #'), '############'];
  const { w, p } = mk(rows), c = w.cave;
  ok(c.crackAfter[8 * c.w + 5] === S.T.LADDER, '바닥의 금 간 바위 밑이 사다리면 부서진 뒤 사다리가 됨');
  S.setTool(w, p, 'pick'); S.place(w, p, 5.5, 8); run(w, 0.3);
  S.toolDown(w, p); S.toolUp(w, p); run(w, 2);
  ok(w.cracks[0].broken && p.ground && near(p.y, 8, 0.01), '발밑을 쪼아 부숨 (서 있던 자리는 사다리 꼭대기라 안 떨어짐)');
  S.setInput(p, 0, 1); run(w, 3); S.setInput(p, 0, 0);
  ok(near(p.y, 13, 0.05) && !(p.stun > 0), '사다리로 아래층에 내려감', `y ${p.y.toFixed(2)}`);
  const w2 = S.createWorld({ rows }), q = S.addPlayer(w2, 1); S.setTool(w2, q, 'pick'); S.place(w2, q, 5.5, 13); run(w2, 0.2);
  S.setInput(q, 0, -1); run(w2, 2.5); S.setInput(q, 0, 0);
  const stuck = q.climb && q.y > 9.5; S.toolDown(w2, q); S.toolUp(w2, q); run(w2, 2); S.setInput(q, 0, -1); run(w2, 2.5);
  ok(stuck && w2.cracks[0].broken && q.ground && near(q.y, 8, 0.05), '아래에서 사다리를 타고 올라가 머리 위를 쪼아 부수고 위로 올라섬', `y ${q.y.toFixed(2)}`);
}
{ // 숨은 금 간 바위 Q · 숨은 보석 & · 큰 등불 섬광
  const rows = flat(30); for (let y = 1; y <= 4; y++) rows[y] = rows[y].slice(0, 15) + '#' + rows[y].slice(16); for (let y = 5; y <= 7; y++) rows[y] = rows[y].slice(0, 15) + 'Q' + rows[y].slice(16);
  rows[7] = rows[7].slice(0, 10) + '&' + rows[7].slice(11);
  rows[7] = rows[7].slice(0, 25) + '&' + rows[7].slice(26); // (Q 너머: 바위에 가려 안 보임)
  const w = S.createWorld({ rows }), L = S.addPlayer(w, 1), K = S.addPlayer(w, 2);
  S.setTool(w, L, 'lamp'); S.setTool(w, K, 'pick'); S.place(w, L, 6, 8); S.place(w, K, 14.4, 8); run(w, 0.3); K.face = 1; w.ev.length = 0;
  ok(w.cave.cracks[0].hidden && !w.cracks[0].seen && w.gems.every((g) => !g.seen) && S.digTarget(w, K) < 0, 'Q는 숨은 금 간 바위: 곡괭이로도 안 보여서 못 쪼음 (그냥 바위처럼 보임)');
  S.place(w, K, 10.6, 8); run(w, 2);
  ok(!w.gems[0].taken && w.gems[0].prog === 0, '숨은 보석(&) 옆에 서 있어도 안 캐짐');
  S.place(w, K, 14.4, 8); run(w, 0.2); K.face = 1;
  ok(S.hiddenNear(w, L) === 2, '큰 등불을 든 사람 둘레에 드러낼 수 있는 숨은 것 수 (폰 귀띔)', `${S.hiddenNear(w, L)}개`);
  const f1 = S.toolDown(w, L); S.toolUp(w, L);
  ok(f1 && w.cracks[0].seen && w.gems[0].seen && !w.gems[1].seen && evs(w, 'reveal') === 2 && L.st.finds === 2, `섬광: ${S.P.FLASH_R}m 안의 바위에 가리지 않은 숨은 것만 드러남 (바위 너머 보석은 그대로)`);
  w.ev.length = 0;
  ok(!S.toolDown(w, L) && w.ev.some((e) => e.k === 'toolMiss' && e.t > 8), `섬광은 ${S.P.FLASH_CD}초마다`);
  S.toolUp(w, L);
  S.toolDown(w, K); S.toolUp(w, K); run(w, 2);
  S.place(w, K, 10.6, 8); run(w, 1.5);
  ok(w.cracks[0].broken && w.gems[0].taken, '드러난 뒤에는 곡괭이로 부수고 보석도 캠');
  let ready = 0, tt = 0; run(w, 12, () => { tt += H; if (!ready && w.ev.some((e) => e.k === 'flashReady')) ready = tt; });
  ok(ready > 0 && L.flashCd === 0 && L.flashT === 0, '섬광을 다시 쓸 수 있으면 알림 (flashReady)');
  S.setTool(w, L, 'shield'); S.toolDown(w, L);
  ok(L.flashT === 0, '큰 등불이 아니면 섬광 없음');
}
{ // 방패
  const rows = flat(30); rows[1] = rows[1].slice(0, 9) + '!' + rows[1].slice(10);
  const keep = { ROCK_START: S.P.ROCK_START }; S.P.ROCK_START = 0;
  const fallOn = (shX, mateX) => {
    const w = S.createWorld({ rows }), s = S.addPlayer(w, 1), m = S.addPlayer(w, 2);
    S.setTool(w, s, 'shield'); S.place(w, s, shX, 8); S.place(w, m, mateX, 8); s.go = m.go = true; w.goT = 0; run(w, 0.3);
    S.toolDown(w, s); w.rockT = 0.01; w.ev.length = 0; run(w, 3);
    return { w, s, m };
  };
  const a = fallOn(9.5, 20);
  ok(a.s.shield && !(a.s.stun > 0) && evs(a.w, 'shieldBlock') === 1 && a.s.st.blocks === 1, '방패를 들면 머리 위로 떨어지는 돌이 막힘');
  const b = fallOn(11.3, 9.5);
  ok(!(b.m.stun > 0) && evs(b.w, 'shieldBlock') === 1, `옆 ${S.P.SHIELD_R}m 안 동료 머리 위의 돌도 막음`, '1.8m');
  const d = fallOn(12.6, 9.5);
  ok(d.m.stun > 0 && !evs(d.w, 'shieldBlock'), '그보다 멀면 못 막음', '3.1m');
  Object.assign(S.P, keep);
  const { w, p } = mk(flat(40)); S.setTool(w, p, 'shield'); S.toolDown(w, p); S.setInput(p, 1, 0); run(w, 1); const x0 = p.x; run(w, 1);
  ok(near(p.x - x0, S.P.WALK * S.P.SHIELD_WALK, 0.05), '방패를 든 채로는 느리게 걸음', `초당 ${(p.x - x0).toFixed(2)} m`);
  S.toolUp(w, p); run(w, 0.1);
  ok(!p.shield && w.ev.some((e) => e.k === 'shield' && e.on === 0), '버튼을 떼면 내림');
  const L2 = mk(['####', '#H #', '#H #', '#H #', '#H #', '#H #', '#H #', '#HS#', '####']); S.setTool(L2.w, L2.p, 'shield');
  S.setInput(L2.p, -1, 0); run(L2.w, 0.3); S.setInput(L2.p, 0, -1); run(L2.w, 0.5); S.toolDown(L2.w, L2.p); run(L2.w, 0.2);
  ok(L2.p.climb && !L2.p.shield, '사다리를 탈 때는 방패를 못 듦 (두 손)');
}
{ // 낙석 골짜기
  const zones = [{ kind: 'fall', name: '낙석 골짜기', x0: 10, y0: 1, x1: 20, y1: 8 }];
  const w = S.createWorld({ rows: flat(30), zones }), p = S.addPlayer(w, 1); S.place(w, p, 5, 8); p.go = true; w.goT = 0; w.ev.length = 0;
  run(w, 6);
  ok(!evs(w, 'rockWarn') && S.zoneAt(w.cave, 15, 7) === 0 && S.fallAt(w.cave, 15, 7) === 0, '골짜기 밖에 있으면 안 떨어짐 (골짜기는 산소와 상관없음)');
  const mate = S.addPlayer(w, 2); S.place(w, mate, 4, 8); mate.go = true; // (골짜기 밖에 서 있는 동료: 맞아도 탐험대가 모두 쓰러지지는 않음)
  S.place(w, p, 15, 8); let n = 0, hits = 0; run(w, 20, () => { n += w.ev.filter((e) => e.k === 'rockWarn' && e.gully).length; if (p.stun > 0) { hits++; p.stun = 0; } w.ev.length = 0; });
  ok(n >= 20 / S.P.FALL_EVERY * 0.6 && hits > 0, `안에 있으면 평균 ${S.P.FALL_EVERY}초마다 근처 천장에서 돌 (가만히 있으면 맞음)`, `20초에 ${n}개, ${hits}번 맞음`);
  // 돌 하나에 탐험대가 모두 쓰러지지는 않음: 서 있는 사람이 모두 그 밑이면 옆으로 비켜 떨어짐 (혼자 · 둘이 붙어 서 있을 때)
  const w3 = S.createWorld({ rows: flat(30), zones }), a3 = S.addPlayer(w3, 1), b3 = S.addPlayer(w3, 2); S.place(w3, a3, 15, 8); S.place(w3, b3, 15.4, 8); a3.go = b3.go = true; w3.goT = 0;
  let n3 = 0, both = 0, any3 = 0; run(w3, 30, () => { n3 += w3.ev.filter((e) => e.k === 'rockWarn' && e.gully).length; w3.ev.length = 0; if (a3.stun > 0 || b3.stun > 0) any3++; if (a3.stun > 0 && b3.stun > 0) both++; a3.stun = b3.stun = 0; });
  ok(n3 >= 5 && !both, '서 있는 사람이 모두 돌 밑이면 옆으로 비켜 떨어짐 (돌 하나에 모두 쓰러져 바로 실패하지 않게)', `30초에 ${n3}개, 한 사람만 맞음 ${any3}번 · 둘 다 ${both}번`);
  // 사다리를 타는 사람은 비킬 수 없어서 안 노리고, 그 사다리 굴 위로도 안 떨어뜨림
  const lad = flat(30).map((r, y) => (y >= 2 && y <= 7 ? r.slice(0, 15) + 'H' + r.slice(16) : r));
  const w4 = S.createWorld({ rows: lad, zones }), c4 = S.addPlayer(w4, 1), o4 = S.addPlayer(w4, 2); S.place(w4, o4, 4, 8); S.place(w4, c4, 15.5, 8); c4.go = o4.go = true; w4.goT = 0;
  S.setInput(c4, 0, -1); run(w4, 0.6); S.setInput(c4, 0, 0); const on = c4.climb;
  let n4 = 0; run(w4, 15, () => { n4 += w4.ev.filter((e) => e.k === 'rockWarn' && e.gully).length; w4.ev.length = 0; });
  ok(on && c4.climb && !n4 && !c4.stun, '사다리를 타는 사람은 안 노림 (비킬 수 없어서)', `사다리 위 ${c4.climb}, 15초에 돌 ${n4}개`);
  const w2 = S.createWorld({ rows: flat(30), zones }), s = S.addPlayer(w2, 1); S.setTool(w2, s, 'shield'); S.place(w2, s, 15, 8); s.go = true; w2.goT = 0; S.toolDown(w2, s);
  let hit2 = 0; run(w2, 20, () => { if (s.stun > 0) hit2++; });
  ok(!hit2 && s.st.blocks >= 5, '방패를 들고 있으면 다 막음', `${s.st.blocks}개 막음`);
}
{ // 산소 주머니 · 짙은 독가스
  const zones = [{ kind: 'deep', name: '짙은 독가스', x0: 20, y0: 1, x1: 28, y1: 8 }];
  const rows = flat(30); rows[7] = rows[7].slice(0, 3) + 'O' + rows[7].slice(4);
  const w = S.createWorld({ rows, zones }), a = S.addPlayer(w, 1), b = S.addPlayer(w, 2), c3 = S.addPlayer(w, 3);
  S.setTool(w, a, 'bag'); S.place(w, a, 10, 8); S.place(w, b, 11.5, 8); S.place(w, c3, 15, 8); run(w, 0.2);
  a.o2 = 20; b.o2 = 10; c3.o2 = 10; w.ev.length = 0;
  const used = S.toolDown(w, a); S.toolUp(w, a);
  ok(used && a.bag < 0.5 && near(a.o2 + b.o2, 30 + S.P.BAG_MAX, 0.5) && b.o2 > 45 && c3.o2 === 10 && evs(w, 'bag') === 1, `산소 주머니: 나와 옆 ${S.P.BAG_R}m 안 동료에게 모자란 만큼 나눠 줌 (주머니에 든 만큼)`, `나 ${a.o2.toFixed(0)}초 · 옆 ${b.o2.toFixed(0)}초 · 먼 동료 ${c3.o2}초`);
  w.ev.length = 0; run(w, 1.2);
  ok(!S.toolDown(w, a) && w.ev.some((e) => e.k === 'toolMiss' && e.why === 'empty'), '비었으면 toolMiss');
  S.place(w, a, 3.5, 8); run(w, 0.3);
  ok(a.bag === S.P.BAG_MAX && w.ev.some((e) => e.k === 'bagFill'), '산소 구역에서 주머니가 가득 참');
  ok(S.zoneAt(w.cave, 24, 7.5) === 3 && S.zoneRate(3) === S.P.DEEP_RATE, `짙은 독가스: 산소가 ${S.P.DEEP_RATE}배로 줆`);
  const w2 = S.createWorld({ rows, zones }), q = S.addPlayer(w2, 1); S.place(w2, q, 24, 8); q.go = true; run(w2, 0.2); const o0 = q.o2; run(w2, 1);
  ok(near(o0 - q.o2, S.P.DEEP_RATE, 0.3) && (S.snapshot(w2)[0][5] & 1048576) && w2.ev.some((e) => e.k === 'deep'), '짙은 독가스 안: 1초에 ' + S.P.DEEP_RATE + '초씩 (모습 · 알림)', `${(o0 - q.o2).toFixed(1)}초`);
}
{ // 모습 · 도구 고르기
  const { w, p } = mk(flat(20)); S.setTool(w, p, 'lamp'); S.toolDown(w, p);
  const sn = S.snapshot(w)[0];
  ok(sn[10] === 2 && sn[11] > 9 && (sn[5] & 524288), '모습에 든 도구 · 섬광 · 다시 쓰기까지 남은 초가 실림');
  ok(!S.setTool(w, p, 'hook') && p.tool === 'lamp' && S.TOOLS.length === 4, '도구는 넷 (곡괭이 · 큰 등불 · 방패 · 산소 주머니)');
}

console.log('\n원정 · 붕괴 · 완급 · 인원별 기름 (8단계)');
{
  const Trip = require('../trip.js');
  // 인원별 기름: 4명보다 적으면 모자란 사람마다 OIL_FEW 만큼 더 (처음 움직이는 순간 한 번)
  const bonusOf = (n) => { const w = S.createWorld({ rows: flat(30) }); const ps = []; for (let i = 0; i < n; i++) ps.push(S.addPlayer(w, i + 1)); ps[0].go = true; run(w, 0.05); return w.oilBonus; };
  const b = [1, 2, 3, 4].map(bonusOf);
  ok(b[0] === Math.round(S.P.OIL_MAX * S.P.OIL_FEW * 3) && b[1] === Math.round(S.P.OIL_MAX * S.P.OIL_FEW * 2) && b[2] === Math.round(S.P.OIL_MAX * S.P.OIL_FEW) && b[3] === 0, '탐험대가 4명보다 적으면 처음 기름을 더 받음 (모자란 사람마다 10%)', `1명 +${b[0]} · 2명 +${b[1]} · 3명 +${b[2]} · 4명 +${b[3]}초`);
}
{
  // 완급: 아무도 안 쓰러진 채 움직이면 빨라지고, 쓰러지면 느려짐 (0.5 ~ 1.5배)
  const w = S.createWorld({ rows: flat(40) }), a = S.addPlayer(w, 1), b = S.addPlayer(w, 2); a.go = true; w.oil = 1e4; // (기름이 바닥나 붕괴 돌에 맞지 않게)
  ok(w.pace === 1, '완급: 처음은 1배');
  const air = () => { a.o2 = b.o2 = S.P.O2_MAX; }; // (산소는 따로 시험)
  run(w, 20, air);
  ok(near(w.pace, 1 + S.P.PACE_UP * 20, 0.02), `움직이는 동안 1초에 ${S.P.PACE_UP}배씩 빨라짐`, `20초 뒤 ${w.pace.toFixed(2)}배`);
  run(w, 200, air);
  ok(w.pace === S.P.PACE_MAX, `가장 빨라도 ${S.P.PACE_MAX}배`);
  S.place(w, a, 30.5, 7); b.fallFrom = b.y - 5; b.ground = false; b.vy = 12; run(w, 0.3); // (5m에서 떨어져 기절. 동료는 멀리 있어 안 일으킴)
  ok(b.stun > 0 && near(w.pace, S.P.PACE_MAX - S.P.PACE_STUN, 1e-9), `쓰러지면 ${S.P.PACE_STUN}배 느려지고`, `${w.pace.toFixed(2)}배`);
  const p0 = w.pace; run(w, 2);
  ok(w.pace === p0, '쓰러진 사람이 있는 동안은 안 빨라짐');
  for (let i = 0; i < 6; i++) { b.stun = 0; b.dead = false; b.fallFrom = b.y - 5; b.ground = false; b.vy = 12; run(w, 0.3); }
  ok(w.pace === S.P.PACE_MIN, `가장 느려도 ${S.P.PACE_MIN}배`);
  // 낙석은 완급만큼 빨리, 골짜기 돌은 그대로
  const keep = { ROCK_START: S.P.ROCK_START }; S.P.ROCK_START = 0;
  const gap = (pace) => { const w2 = S.createWorld({ rows: (() => { const r = flat(30); r[1] = '#   !       !        !     #'.padEnd(29) + '#'; return r; })() }); const p = S.addPlayer(w2, 1), q = S.addPlayer(w2, 2); S.place(w2, p, 4.5, 8); S.place(w2, q, 25.5, 8); p.go = true; w2.goT = 0; w2.pace = pace; w2.rockT = 6; let t = 0; run(w2, 10, () => { t += H; w2.pace = pace; if (w2.ev.some((e) => e.k === 'rockWarn')) return false; }); return t; };
  const g1 = gap(1), g15 = gap(1.5);
  ok(near(g1, 6, 0.05) && near(g15, 4, 0.05), '낙석은 완급만큼 빨리 옴 (1.5배면 6초 → 4초)', `1배 ${g1.toFixed(2)}초 · 1.5배 ${g15.toFixed(2)}초`);
  Object.assign(S.P, keep);
}
{
  // 붕괴: 기름이 바닥나 있는 동안 땅에 선 사람 근처 천장에서 돌 (시간제한 없음: 판을 끝내지는 않음). 항아리로 기름이 생기면 멈춤
  const rows = ['#'.repeat(40), ...Array(9).fill('#' + ' '.repeat(38) + '#'), '#S' + ' '.repeat(37) + '#', '#'.repeat(40)];
  const w = S.createWorld({ rows }), a = S.addPlayer(w, 1), b = S.addPlayer(w, 2); S.place(w, a, 8.5, 10); S.place(w, b, 28.5, 10); a.go = true;
  run(w, 0.1); w.oil = 0.05; w.ev.length = 0;
  let first = -1, warns = 0, hitAll = false, t = 0;
  run(w, 30, () => { t += H; a.o2 = b.o2 = S.P.O2_MAX; for (const e of w.ev) { if (e.k === 'rockWarn' && e.quake) { warns++; if (first < 0) first = t; } if (e.k === 'fail' || e.k === 'wipe') hitAll = true; } w.ev.length = 0; if (a.stun > 0) { a.stun = 0; } if (b.stun > 0) { b.stun = 0; } });
  ok(w.quake > 25 && first > 0 && first < 2, '기름이 바닥나면 붕괴: 곧 천장에서 돌이 떨어지기 시작함', `처음 돌 ${first.toFixed(1)}초`);
  const expect = 30 / ((S.P.QUAKE_EVERY + S.P.QUAKE_MIN) / 2);
  ok(warns >= expect * 0.6 && warns <= 30 / S.P.QUAKE_MIN * 1.3 + 2, `돌 간격은 ${S.P.QUAKE_EVERY}초에서 ${S.P.QUAKE_MIN}초까지 차츰 짧아짐`, `30초에 ${warns}개`);
  ok(!hitAll, '붕괴 돌 하나에 탐험대가 모두 쓰러져 판이 끝나는 일은 없음');
  const keep = w.jars.length; w.oil = 20; run(w, 0.1);
  ok(w.quake < 0, '기름이 생기면 (항아리) 붕괴가 멈춤', keep ? '' : '기름을 넣어 봄');
  // 혼자면 머리 위로는 안 떨어뜨림
  const w2 = S.createWorld({ rows }), s1 = S.addPlayer(w2, 1); S.place(w2, s1, 8.5, 10); s1.go = true; run(w2, 0.1); w2.oil = 0;
  let over = 0; run(w2, 20, () => { s1.o2 = S.P.O2_MAX; s1.stun = 0; for (const e of w2.ev) if (e.k === 'rockWarn' && Math.abs(e.x - s1.x) < S.P.ROCK_W / 2 + S.D.HW + 0.35) over++; w2.ev.length = 0; });
  ok(over === 0, '혼자 남은 사람 머리 위로는 붕괴 돌이 안 떨어짐 (옆으로 비켜 떨어짐)');
}
{
  // 원정 점수: 앞 층 점수 + 이 층 + 수레, 마지막 층이면 완주 보너스
  const w = S.createWorld(Floor1, { trip: { prev: 250, last: true } }); S.addPlayer(w, 1); w.cart = 40; w.carried = 0; w.goT = 0; w.oil = 100;
  const r = S.makeResult(w, true, 0, 0);
  ok(r.trip === 1 && r.prev === 250 && r.bonus === Math.round(40 * S.P.TRIP_BONUS) && r.score === 250 + r.floorPts + 40 + r.bonus, '원정 점수 = 앞 층들 점수 + 이 층(도착 · 별 · 기름) + 수레 보석, 3층까지 마치면 수레의 반만큼 완주 보너스', `점수 ${r.score} = 250 + ${r.floorPts} + 40 + ${r.bonus}`);
  const w2 = S.createWorld(Floor1, { trip: { prev: 120, last: false } }); S.addPlayer(w2, 1); w2.cart = 30; w2.goT = 0;
  const r2 = S.makeResult(w2, false, 3, 15);
  ok(r2.score === 120 + 30 && r2.bonus === 0 && r2.floorPts === 0, '실패한 층은 점수가 없고 앞 층 점수와 남은 수레만', `점수 ${r2.score}`);
}
{
  const Trip = require('../trip.js');
  const t = Trip.create(77, 1), res = (floor, ok, floorPts, cart, score) => ({ floor, ok, floorPts, cart, score, starN: 3, gems: 5, time: 80, bonus: 0 });
  ok(t.floor === 1 && !t.end && !Trip.canGoDown(t), '원정은 1층부터 (층을 마치기 전에는 투표 없음)');
  Trip.addFloor(t, res(1, true, 150, 20, 170));
  ok(!t.end && Trip.canGoDown(t) && Trip.info(t).prev === 150 && !Trip.info(t).last, '1층을 마치면 투표할 수 있고, 다음 층은 앞 층 점수를 이어받음');
  let v = Trip.openVote(t, 0);
  Trip.cast(t, 1, true); Trip.cast(t, 2, false);
  ok(Trip.step(t, 5000, [1, 2, 3]) === '' && t.vote, '투표 중에는 아직 안 정함');
  ok(Trip.step(t, Trip.P.VOTE_T * 1000, [1, 2, 3]) === 'up' && t.end === 'up', '동률(1:1)이면 올라감 (누르지 않은 사람은 세지 않음)');
  const t2 = Trip.create(77, 1); Trip.addFloor(t2, res(1, true, 150, 20, 170)); Trip.openVote(t2, 0);
  Trip.cast(t2, 1, true); Trip.cast(t2, 2, true); Trip.cast(t2, 3, false);
  ok(Trip.step(t2, 1000, [1, 2, 3]) === '' && t2.vote.until === 1000 + Trip.P.VOTE_QUICK * 1000, `모두 누르면 ${Trip.P.VOTE_QUICK}초만 더 기다림 (마음 바꿀 틈)`);
  Trip.cast(t2, 3, true);
  ok(Trip.step(t2, 3000, [1, 2, 3]) === 'down' && t2.floor === 2 && !t2.end, '과반이 "더 내려간다"면 다음 층');
  Trip.addFloor(t2, res(2, true, 140, 60, 370));
  ok(Trip.info(t2).prev === 290 && Trip.addFloor(t2, res(2, true, 999, 0, 0)) === '' && t2.floors.length === 2, '같은 층 결과는 두 번 안 들어감');
  Trip.openVote(t2, 0); ok(Trip.step(t2, Trip.P.VOTE_T * 1000, [1]) === 'up', '아무도 안 누르면 올라감 (원정 끝)');
  const t3 = Trip.create(5, 1); Trip.addFloor(t3, res(1, true, 150, 20, 170)); Trip.openVote(t3, 0); Trip.cast(t3, 1, true); Trip.step(t3, 99999, [1]);
  Trip.addFloor(t3, res(2, false, 0, 10, 160));
  ok(t3.end === 'fail' && !Trip.canGoDown(t3), '어느 층이든 실패하면 원정 끝');
  const t4 = Trip.create(5, 3); Trip.addFloor(t4, res(3, true, 150, 20, 180));
  ok(t4.end === 'clear' && Trip.info(t4).last, '3층까지 마치면 원정 완주');
  const t5 = Trip.create(5, 1); Trip.addFloor(t5, res(1, true, 150, 20, 170)); Trip.openVote(t5, 0); Trip.cast(t5, 1, true); Trip.cast(t5, 2, false); Trip.drop(t5, 2);
  ok(Trip.decide(t5) === 'down', '나간 사람의 표는 뺌');
}

console.log('\n스테이지 (정해진 동굴을 차례로 깸)');
{
  const St = require('../stages.js'), fs = require('fs'), os = require('os'), path = require('path');
  const SS = St.load(), Z1 = SS.zones[0];
  ok(SS.zones.length === 3 && SS.zones.every((Z, zi) => Z.n === zi + 1 && Z.stages.length === 10 && Z.stages.every((s, i) => s.id === `${Z.n}-${i + 1}` && s.cave && s.cave.route && !s.why)) && SS.all.length === 30,
    '3구역(수정 동굴 · 버섯 호수 · 용암굴) × 10 = 스테이지 30개가 모두 지도 · 봇 길과 함께 읽힘', SS.all.filter((s) => !s.cave).map((s) => `${s.id} ${s.why}`).join(', '));
  const Fl = require('../floors.js'), lettersOf = (s, re) => s.cave.rows.join('').replace(re, '').length;
  ok(SS.zones.every((Z) => Z.stages.every((s) => (Z.floor === 1) === !/[~$CYB]/.test(s.cave.rows.join('')))) && SS.zones[2].stages.every((s) => lettersOf(s, /[^$]/g) > 0),
    '2 · 3구역 스테이지는 그 층의 방 조각 · 위험(물 · 무너지는 발판 · 박쥐 / 용암 · 증기)으로, 1구역은 위험 글자 없음');
  ok(SS.all.every((s) => !s.cave || Object.values(s.cave.signs).some((t) => t.startsWith(`스테이지 ${s.id} `)) && !Object.values(s.cave.signs).some((t) => t.includes('번호마다'))), '출발 안내판은 "동굴은 번호마다 달라요" 대신 스테이지 이름');
  const area = (s) => s.cave.rows.length * s.cave.rows[0].length, defs = St.ZONES[0].stages;
  ok(Z1.stages.every((s, i) => !i || area(s) >= area(Z1.stages[i - 1]) * 0.74) && area(Z1.stages[9]) >= area(Z1.stages[0]) * 3, '뒤로 갈수록 동굴이 커짐 (끝판은 첫 스테이지의 3배 넘게)', Z1.stages.map(area).join(' · '));
  ok(SS.zones.slice(1).every((Z) => Z.stages.every((s, i) => !i || area(s) >= area(Z.stages[i - 1])) && area(Z.stages[9]) >= area(Z.stages[0]) * 2), '2 · 3구역도 뒤로 갈수록 동굴이 커짐 (끝판은 첫 스테이지의 2배 넘게)', SS.zones.slice(1).map((Z) => Z.stages.map(area).join(' · ')).join(' / '));
  ok(St.ZONES.every((Z) => Z.stages.every((d, i, a) => !i || (d.oil <= a[i - 1].oil && d.target > a[i - 1].target)) && Z.stages[9].prof.air.human < Z.stages[0].prof.air.human),
    '구역마다 뒤로 갈수록 처음 기름은 같거나 줄고 봇 목표 시간은 늘어남, 끝판은 산소 구역도 적음', St.ZONES.map((Z) => Z.stages.map((d) => d.target).join(' · ')).join(' / '));
  ok(St.ZONES.every((Z, zi) => !zi || (Z.stages[0].target < St.ZONES[zi - 1].stages[9].target && Z.stages[9].target > St.ZONES[zi - 1].stages[9].target && Z.stages[9].prof.air.human < St.ZONES[zi - 1].stages[9].prof.air.human && Z.stages[9].oil <= St.ZONES[zi - 1].stages[9].oil)),
    '새 구역 첫 스테이지는 앞 구역 끝판보다 쉽게 시작하고, 끝판은 앞 구역 끝판보다 어려움');
  ok(SS.all.every((s) => s.made && s.made.minO2 >= 15), '모든 스테이지에서 봇이 가장 숨 가빴을 때도 산소가 15초 넘게 남음 (사람은 봇보다 느려서)', SS.all.filter((s) => !(s.made && s.made.minO2 >= 15)).map((s) => `${s.id} ${s.made && s.made.minO2}초`).join(', '));
  // 처음 기름 (스테이지마다)
  const wo = S.createWorld(SS.byId.get('1-10').cave, { seed: 1, oil: 0.8 }); S.addPlayer(wo, 1);
  ok(wo.oil === Math.round(S.P.OIL_MAX * 0.8) && S.createWorld(SS.byId.get('1-1').cave, { seed: 1 }).oil === S.P.OIL_MAX, '처음 기름을 스테이지마다 줄일 수 있음 (없으면 가득)', `${wo.oil}초 / ${S.P.OIL_MAX}초`);
  // 진행: 열림 · 저장 · 다시 읽기
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cave-stg-')), quiet = { log: () => {} };
  const pr = St.progress(dir, quiet);
  ok(St.unlocked(SS, pr, '1-1') && !St.unlocked(SS, pr, '1-2') && St.unlocked(SS, pr, '1-5', true) && St.firstToPlay(SS, pr).id === '1-1', '처음에는 1-1만 열림 (시험용 모두 열기는 따로)');
  const c1 = pr.clear('1-1', { starN: 2, score: 140 }, 40.04, 1000);
  ok(c1.first && c1.star && St.unlocked(SS, pr, '1-2') && !St.unlocked(SS, pr, '1-3') && St.firstToPlay(SS, pr).id === '1-2', '1-1을 깨면 1-2가 열리고, 처음 켤 때는 안 깬 첫 스테이지부터');
  const c2 = pr.clear('1-1', { starN: 3, score: 120 }, 35, 2000), d1 = pr.done('1-1');
  ok(!c2.first && c2.star && c2.fast === 40 && !c2.best && d1.stars === 3 && d1.t === 35 && d1.score === 140 && d1.n === 2, '다시 깨면 별 · 시간은 더 좋은 것만, 점수는 가장 높은 것, 깬 횟수', JSON.stringify(d1));
  pr.flush();
  const pr2 = St.progress(dir, quiet);
  ok(pr2.done('1-1') && pr2.done('1-1').t === 35 && !pr2.done('1-2'), '꺼도 진행이 남음 (DATA_DIR/stages.json)');
  fs.writeFileSync(path.join(dir, 'stages.json'), '{"done":{"1-1":{"stars":9,"t":"x"},"__proto__":{"stars":3},"bad":{}}}');
  const pr3 = St.progress(dir, quiet);
  ok(pr3.done('1-1').stars === 3 && pr3.done('1-1').t === 0 && !pr3.done('bad') && Object.keys(pr3.view()).length === 1, '이상한 진행 파일은 고쳐 읽음 (별은 3개까지, 모르는 칸은 버림)');
  const L = St.listOf(SS, pr2, false)[0].stages;
  ok(L[0].open && L[0].stars === 3 && L[1].open && !L[1].stars && !L[2].open && L.every((s) => s.ready), '고르기 화면 목록: 열림 · 별 · 준비됨');
  // 다음 / 한 번 더 투표
  let v = St.openVote(0); St.cast(v, 1, 1); St.cast(v, 2, 0);
  ok(St.step(v, 1000, [1, 2, 3]) === '' && St.step(v, St.P.VOTE_T * 1000, [1, 2, 3]) === 'next', '투표 동률이면 다음 스테이지');
  v = St.openVote(0); St.cast(v, 1, 0); St.cast(v, 2, 0); St.cast(v, 3, 1);
  ok(St.step(v, 500, [1, 2, 3]) === '' && v.until === 500 + St.P.VOTE_QUICK * 1000 && St.step(v, 3000, [1, 2, 3]) === 'again', `"한 번 더"가 더 많으면 같은 스테이지, 모두 누르면 ${St.P.VOTE_QUICK}초 뒤 바로`);
  v = St.openVote(0);
  ok(St.step(v, St.P.VOTE_T * 1000, [1]) === 'next', '아무도 안 누르면 다음 스테이지');
  ok(St.nextOf(SS, '1-10').id === '2-1' && St.nextOf(SS, '2-10').id === '3-1' && St.nextOf(SS, '3-10') === null && St.nextOf(SS, '1-3').id === '1-4' && St.prevOf(SS, '1-1') === null && St.prevOf(SS, '2-1').id === '1-10', '다음 · 앞 스테이지 (1-10 다음은 2-1, 3-10이 마지막)');
  const dz = fs.mkdtempSync(path.join(os.tmpdir(), 'cave-stg-')), pz = St.progress(dz, quiet);
  for (let i = 1; i <= 9; i++) pz.clear(`1-${i}`, { starN: 1, score: 10 }, 30, i);
  const before = St.unlocked(SS, pz, '2-1'); pz.clear('1-10', { starN: 1, score: 10 }, 30, 10);
  ok(!before && St.unlocked(SS, pz, '2-1') && !St.unlocked(SS, pz, '2-2') && !St.unlocked(SS, pz, '3-1'), '1-10을 깨면 2구역 첫 스테이지가 열림 (3구역은 아직)');
  pz.flush(); fs.rmSync(dz, { recursive: true, force: true });
  // 난이도 다이얼: 스테이지 정의로 무작위 동굴을 만들면 격자 크기 · 밧줄 방이 정의대로
  let gen = 0, genBad = '';
  for (const d of defs) for (let seed = 1; seed <= 3; seed++) {
    const g = Gen.generate(seed * 7 + d.n, { prof: d.prof }); if (!g.ok) continue; gen++;
    if (g.src.rows.length !== d.prof.gh * Gen.CH || g.src.rows[0].length !== d.prof.gw * Gen.CW) genBad = `${d.id}: ${g.src.rows[0].length}×${g.src.rows.length}`;
  }
  ok(gen >= 24 && !genBad, '스테이지 난이도(prof)로 동굴을 만들면 격자 크기가 정의대로', genBad || `30번 가운데 ${gen}번 만들어짐`);
  let gen23 = 0, bad23 = '';
  for (const Z of St.ZONES.slice(1)) for (const d of Z.stages) for (let seed = 1; seed <= 2; seed++) {
    const g = Fl.generate(seed * 11 + d.n, Z.floor, { prof: d.prof }); if (!g.ok) continue; gen23++;
    if (g.src.rows.length !== d.prof.gh * Gen.CH || g.src.rows[0].length !== d.prof.gw * Gen.CW) bad23 = `${d.id}: ${g.src.rows[0].length}×${g.src.rows.length}`;
  }
  ok(gen23 >= 30 && !bad23, '2 · 3구역 난이도로 그 층 동굴을 만들면 격자 크기가 정의대로', bad23 || `40번 가운데 ${gen23}번 만들어짐`);
  // 위험 비중(hz): 길 조각을 위험 글자로 고름. 0이면 그 글자가 든 길 조각은 안 씀
  const cnt = (hz, ch) => { let n = 0; for (let seed = 1; seed <= 12; seed++) { const g = Fl.generate(seed, 2, { prof: { gw: 4, gh: 5, hz } }); if (g.ok) n += g.src.rows.join('').split(ch).length - 1; } return n; };
  const c0 = cnt({ C: 0 }, 'C'), c4 = cnt({ C: 4 }, 'C'), b0 = cnt({ B: 0 }, 'B'), b4 = cnt({ B: 4 }, 'B');
  ok(c4 > c0 * 2 && b4 > b0 * 2, '위험 비중(hz): 무너지는 발판 · 박쥐를 늘리면 많이, 0이면 적게 (길 조각만)', `발판 ${c0} → ${c4} · 박쥐 ${b0} → ${b4}`);
  ok(Gen.generate(5).src.rows.length === 5 * Gen.CH && Gen.generate(5).src.rows[0].length === 4 * Gen.CW, '난이도 없이 만들면 예전 무작위 동굴 그대로 (4×5칸)');
  // 편집 화면 저장 (임시 파일)
  const zf = path.join(dir, 'zone1.json'); fs.copyFileSync(St.zoneFile(1), zf);
  const raw = JSON.parse(fs.readFileSync(zf, 'utf8')).stages.find((s) => s.id === '1-2').cave;
  const rows = raw.rows.slice(), y = rows.findIndex((r) => r.includes('S')), x = rows[y].indexOf('S');
  rows[y - 1] = rows[y - 1].slice(0, x + 1) + '*' + rows[y - 1].slice(x + 2);
  const e1 = St.saveEdit('1-2', Object.assign({}, raw, { rows }), zf), back = JSON.parse(fs.readFileSync(zf, 'utf8')).stages.find((s) => s.id === '1-2');
  ok(e1.ok && back.edited === 1 && back.cave.rows[y - 1] === rows[y - 1] && back.seed === JSON.parse(fs.readFileSync(St.zoneFile(1), 'utf8')).stages[1].seed, '편집 화면에서 고친 지도를 저장 (손본 횟수 +1, 다른 스테이지는 그대로)', e1.why);
  const e2 = St.saveEdit('1-2', Object.assign({}, raw, { rows: raw.rows.map((r) => r.replace(/E/g, '#')) }), zf);
  const e3 = St.saveEdit('1-2', Object.assign({}, raw, { rows: raw.rows.map((r, i) => (i ? r : r + '#')) }), zf);
  const e4 = St.saveEdit('9-9', raw, zf);
  ok(!e2.ok && !e3.ok && !e4.ok && JSON.parse(fs.readFileSync(zf, 'utf8')).stages.find((s) => s.id === '1-2').edited === 1, '승강기까지 길이 없거나 · 줄 길이가 다르거나 · 없는 스테이지면 저장 안 함', [e2.why, e3.why, e4.why].join(' / '));
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log('\n1층에서 마구 누르기 (보석 · 낙석 · 승강기 · 밧줄 아이템 포함)');
{
  const games = Math.ceil((Number(process.argv[2]) || 200) / 10), SEC = 60;
  let bad = null, steps = 0; const count = { gem: 0, gemDrop: 0, pick: 0, rockWarn: 0, rockLand: 0, stun: 0, lift: 0, fail: 0, coil: 0, tie: 0, untie: 0, door: 0 };
  const keep = { DIE_T: S.P.DIE_T, O2_MAX: S.P.O2_MAX, ROCK_EVERY: S.P.ROCK_EVERY, ROCK_START: S.P.ROCK_START }; S.P.DIE_T = 8; S.P.O2_MAX = 25; S.P.ROCK_EVERY = 2; S.P.ROCK_START = 0;
  const val = (w) => { let s = 0; w.gems.forEach((g, i) => { if (g.taken) s += w.cave.gems[i].big ? S.P.GEM_BIG : 1; }); return s; };
  for (let g = 0; g < games && !bad; g++) {
    let seed = 4242 + g * 7919; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const w = S.createWorld(Floor1, { seed: g + 1 }), c = w.cave, ps = [], nextAt = [], n = 2 + (g % 3);
    for (let i = 0; i < n; i++) { ps.push(S.addPlayer(w, i + 1)); nextAt.push(0); }
    // 판마다 탐험대를 1층 여기저기(밧줄 방 · 문 · 보석 · 낙석 · 승강기 근처)에 놓고 시작
    const spots = [[3, 8], [26, 8], [17, 14], [12, 24], [28, 27], [26, 38], [14, 38], [33, 44], [8, 48], [14, 17]], at = spots[g % spots.length];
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
        if (rnd() < 0.2) S.useRope(w, ps[k]); else if (rnd() < 0.03) S.untieAll(w, ps[k], 'self'); // 밧줄 버튼 · 길게 눌러 풀기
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
      // 밧줄: 줄 모양 · 앞뒤 잇기가 맞고, 죽은 사람은 안 묶여 있고, 상자 밖에 나간 밧줄 수가 맞음
      for (const r of w.ropes) { const e = Rope.check(c, r.g); if (!bad && (e || r.a.rn !== r || r.b.rp !== r || r.a.dead || r.b.dead)) bad = `밧줄이 이상함 (${e || '잇기'})`; }
      for (let i = 0; i < c.boxes.length && !bad; i++) if (holding(w, i) !== w.boxes[i].out || w.boxes[i].out > S.P.BOX_N) bad = `${i}번 상자 밧줄 수가 안 맞음 (나간 ${w.boxes[i].out}, 든 사람 + 줄 ${holding(w, i)})`;
      if (bad) bad += ` [${g}번째 판 ${t.toFixed(2)}초]`;
      if (w.phase === 'done' || w.phase === 'fail') { S.resetRun(w); lost = 0; for (const p of ps) S.respawn(w, p); for (const p of ps) S.place(w, p, at[0], at[1]); }
    }
  }
  Object.assign(S.P, keep);
  ok(!bad, `2~4명이 1층에서 ${SEC}초씩 ${games}판 아무렇게나 눌러도 (밧줄 버튼까지) 끼거나 보석 · 밧줄 수가 틀리지 않음 (낙석 2초마다)`, bad || `${(steps / 1e6).toFixed(2)}백만 번 계산`);
  console.log('    일어난 일: ' + Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', '));
}

console.log('\n무작위 동굴에서 도구 들고 마구 누르기 (7단계)');
{
  const games = Math.ceil((Number(process.argv[2]) || 200) / 10), SEC = 60;
  let bad = null, steps = 0, made = 0; const count = { mineRock: 0, rockBreak: 0, flash: 0, reveal: 0, shieldBlock: 0, bag: 0, toolMiss: 0, gem: 0, rockLand: 0, stun: 0, fail: 0 };
  const val = (w) => { let s = 0; w.gems.forEach((g, i) => { if (g.taken) s += w.cave.gems[i].big ? S.P.GEM_BIG : 1; }); return s; };
  const caves = []; // (동굴은 원래 숫자로 만듦: 산소를 줄이면 산소 구역을 못 놓음)
  for (let g = 0; caves.length < games && g < games * 4; g++) { const gen = Gen.generate(300 + g * 41); if (gen.ok && (/[XQ]/.test(gen.src.rows.join('')) || gen.src.zones.some((z) => z.kind === 'fall'))) caves.push([g, gen.src]); }
  const keep = { DIE_T: S.P.DIE_T }; S.P.DIE_T = 8;
  for (const [g, src] of caves) {
    if (bad) break;
    const w = S.createWorld(src, { seed: g + 1 }), c = w.cave;
    made++;
    let seed = 777 + g * 7919; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const n = 2 + (g % 3), ps = [], nextAt = [];
    for (let i = 0; i < n; i++) { const p = S.addPlayer(w, i + 1); S.setTool(w, p, S.TOOLS[(g + i) % S.TOOLS.length]); ps.push(p); nextAt.push(0); }
    // 판마다 도구 지형(금 간 바위 · 낙석 골짜기 · 짙은 독가스 · 숨은 보석) 곁에 놓고 시작
    const spots = [];
    for (const k of c.cracks) spots.push([k.cx, k.cy]);
    for (const z of c.zones) if (z.kind === 'fall') spots.push([(z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2]); else if (z.kind === 'deep') spots.push([z.x0 - 1, z.y1]); // (짙은 독가스는 어귀에)
    for (const q of c.gems) if (q.hidden) spots.push([q.x, q.y]);
    const placeNear = (p, sx, sy) => { for (let r = 0; r < 6; r += 0.5) for (let k = 0; k < 16; k++) { const x = sx + Math.cos(k * 0.39) * r, y = Math.round(sy + Math.sin(k * 0.39) * r); if (x > 1 && y > 1 && x < c.w - 1 && y < c.h && S.fits(c, x, y)) { S.place(w, p, x, y); return; } } };
    const at = spots.length ? spots[Math.floor(rnd() * spots.length)] : null;
    if (at) for (const p of ps) placeNear(p, at[0] + (rnd() - 0.5) * 2, at[1]);
    for (const p of ps) p.go = true; w.goT = 0;
    let lost = 0;
    for (let i = 0; i < SEC * 120 && !bad; i++) {
      const t = i * H;
      for (let k = 0; k < n; k++) {
        if (t < nextAt[k]) continue;
        nextAt[k] = t + 0.05 + rnd() * 0.7;
        const r = rnd(); let ix = 0, iy = 0;
        if (r < 0.35) ix = rnd() < 0.5 ? -1 : 1; else if (r < 0.5) iy = rnd() < 0.5 ? -1 : 1; else if (r < 0.9) { ix = rnd() * 2 - 1; iy = rnd() * 2 - 1; }
        S.setInput(ps[k], ix, iy); if (rnd() < 0.3) S.pressJump(ps[k]);
        if (rnd() < 0.3) S.toolDown(w, ps[k]); else if (rnd() < (ps[k].tool === 'pick' ? 0.1 : 0.4)) S.toolUp(w, ps[k]); // 도구 버튼: 누름 · 뗌 (곡괭이 · 방패는 누르고 있는 동안)
      }
      S.step(w); steps++;
      for (const e of w.ev) if (count[e.k] != null) count[e.k]++;
      if (w.ev.some((e) => e.k === 'fail')) lost += w.result.lost;
      w.ev.length = 0;
      if (w.phase === 'play' && val(w) !== w.bag + w.loose.length + w.cart + lost) bad = `보석 수가 안 맞음 (캔 ${val(w)}, 탐험대 ${w.bag}, 흘린 ${w.loose.length}, 수레 ${w.cart})`;
      for (const p of ps) {
        if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.o2)) bad = '숫자가 깨짐';
        else if (!S.fits(c, p.x, p.y)) bad = `바위에 낌 (x ${p.x.toFixed(3)}, y ${p.y.toFixed(3)}, ${p.tool})`;
      }
      // 금 간 바위: 부서진 덩어리는 칸이 모두 비고, 안 부서진 것은 모두 바위. 숨은 보석은 드러난 뒤에만 캠
      for (let k = 0; k < c.cracks.length && !bad; k++) { const s = w.cracks[k]; for (const cell of c.cracks[k].cells) if ((c.tiles[cell] === 1) === s.broken) { bad = `${k}번 금 간 바위 칸이 상태와 다름 (부서짐 ${s.broken})`; break; } }
      w.gems.forEach((q, k) => { if (!bad && q.taken && !q.seen) bad = `${k}번 숨은 보석을 안 보이는 채로 캠`; });
      if (bad) bad += ` [동굴 ${300 + g * 41}번 ${t.toFixed(2)}초]`;
      if (w.phase === 'done' || w.phase === 'fail') { S.resetRun(w); lost = 0; for (const p of ps) S.respawn(w, p); if (at) for (const p of ps) placeNear(p, at[0], at[1]); for (const p of ps) p.go = true; }
    }
  }
  Object.assign(S.P, keep);
  ok(!bad && made >= Math.min(games, 5) && count.rockBreak > 0 && count.shieldBlock > 0 && count.reveal > 0, `2~4명이 도구를 하나씩 들고 무작위 동굴 ${made}개에서 ${SEC}초씩 아무렇게나 눌러도 끼거나 보석 수 · 금 간 바위가 틀리지 않음 (부수기 · 막기 · 드러내기가 일어남)`, bad || `${(steps / 1e6).toFixed(2)}백만 번 계산`);
  console.log('    일어난 일: ' + Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', '));
}

console.log('\n마구 누르기');
{
  const games = Number(process.argv[2]) || 200, SEC = 60;
  let bad = null, steps = 0; const count = { jump: 0, land: 0, stun: 0, wake: 0, die: 0, wipe: 0, air: 0, grab: 0, top: 0, ledge: 0, bump: 0, drop: 0, flag: 0 };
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
