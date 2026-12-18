// 층별 방 조각 검사 (8단계). 조각마다 출입구 사이를 봇 길 찾기로 지나갈 수 있는지(cavegen.checkPiece)와
// 2 · 3층 위험 글자 규칙, 무너지는 바닥 함정(꺼져서 떨어진 곳에서 다시 길로 나올 수 있는지)을 봐요.
//
//   node tools/floorcheck.js            → 1 · 2 · 3층 조각 모두
//   node tools/floorcheck.js 3          → 3층 조각만
//   node tools/floorcheck.js 2 lake-bridge → 2층 조각 하나 (지나간 출입구 쌍도 보여 줌)
//
// 위험 글자 규칙 · 함정 검사는 floors.js의 rules · traps (편집 화면 · 서버도 같은 것을 써요)
// 무작위 동굴 전체(봇이 실제로 끝까지 가는지)는 tools/cavecheck.js --floor N 으로 봐요.
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
const Floors = require(path.join(ROOT, 'floors.js')), Plan = require(path.join(ROOT, 'caveplan.js'));

const args = process.argv.slice(2);
const floors = args.filter((a) => /^[123]$/.test(a)).map(Number);
const only = args.find((a) => !/^[123]$/.test(a));
const list = floors.length ? floors : [1, 2, 3];

let bad = 0, total = 0;
for (const n of list) {
  const set = require(path.join(ROOT, 'pieces', `floor${n}.js`));
  const tags = {};
  console.log(`\n${n}층 ${set.name} (조각 ${set.pieces.length}개)`);
  for (const pc of set.pieces) {
    for (const t of pc.tags || ['path']) tags[t] = (tags[t] || 0) + 1;
    if (only && pc.id !== only) continue;
    total++;
    const { res, probs, ok } = Floors.checkPiece(pc, Plan);
    const all = res.filter((r) => !r.ok).map((r) => `${r.from || ''}${r.to ? '→' + r.to : ''}: ${r.why}`).concat(probs);
    if (!res.length) all.push('검사할 출입구가 없어요');
    if (!ok) { bad++; console.log(`  ✗ ${pc.id} (${pc.name}): ${all.join(' | ')}`); }
    else console.log(`  ✓ ${pc.id} (${pc.name})${only ? ': ' + res.map((r) => r.from + (r.to !== '-' ? '→' + r.to : '')).join(' ') : ''}`);
  }
  console.log('  ' + Object.entries(tags).map(([k, v]) => `${k} ${v}`).join(' · '));
}
console.log(bad ? `\n✗ ${bad}개 조각에 문제 (${total}개 중)` : `\n✓ 조각 ${total}개 모두 통과`);
process.exit(bad ? 1 : 0);
