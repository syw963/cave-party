// 동굴 그림. 칸 지도(네모난 칸)를 그대로 그리지 않고, 바위 테두리를 둥글고 거칠게 다듬어 점 하나하나 칠해요.
// 한 번 칠한 그림은 8m × 8m 조각으로 보관해 두고, 매 장면에서는 보이는 조각만 붙여 그려요.
// 판정(sim.js)은 칸 그대로라서, 딛는 바닥 윗면만은 칸과 똑같이 반듯하게 남겨 둬요.
// 빛(3단계)은 host.html이 이 그림 위에 어둠을 덮어 그려요 (수정은 스스로 조금 빛나서 crystals를 내보냄). 편집 화면(5단계)도 이 파일을 같이 쓸 예정이에요.
// 8단계: 층마다 색과 꾸밈이 달라요 (cave.floor). 1층 수정 동굴은 그대로, 2층 버섯 호수는 이끼 낀 청록 바위 · 빛나는 버섯 · 늘어진 이끼,
// 3층 용암굴은 검은 현무암 · 붉게 달아오른 금 · 재 · 불씨 조각. 무너지는 바닥(cave.hz.crumbles)은 미리 칠하지 않고 장면마다 drawCrumble로 그려요
// (꺼지면 그 자리가 비어 보이게). 물 · 용암 웅덩이 · 용암 틈 · 박쥐는 host.html이 장면마다 그려요.

const CH = 8;    // 조각 한 변 (m)
const SUB = 8;   // 테두리 계산용 격자: 1m에 8점
const PAD = 9;   // 동굴 바깥도 이만큼은 바위로 보고 계산 (화면이 동굴 끝을 조금 넘어가도 이어져 보이게)

// 층마다의 색. 1층 수정 동굴 · 2층 버섯 호수 · 3층 용암굴
const PALS = {
  1: {
    wallA: [50, 60, 98], wallB: [30, 37, 66],     // 뒷벽: 밝은 곳 / 어두운 곳
    rockDeep: [13, 16, 29], rockMid: [33, 40, 68], rockRim: [90, 104, 150], // 바위: 한가운데 / 겉 가까이 / 테두리
    top: [178, 196, 232], topBand: [98, 114, 160], // 딛는 윗면
    crystal: [[126, 232, 255], [108, 168, 255], [176, 140, 255], [140, 255, 214]],
    stal: 'rgb(24,29,50)', stalHi: 'rgba(96,110,156,.8)', pebble: 'rgb(120,136,180)',
  },
  2: { // 축축한 청록 바위에 이끼. 버섯이 스스로 빛남
    wallA: [36, 72, 70], wallB: [18, 40, 42],
    rockDeep: [8, 19, 19], rockMid: [24, 50, 48], rockRim: [66, 116, 104],
    top: [150, 214, 150], topBand: [64, 122, 88],
    moss: [58, 124, 72],
    cap: [[96, 255, 206], [120, 226, 255], [186, 150, 255], [156, 255, 140]],
    stal: 'rgb(16,36,36)', stalHi: 'rgba(90,150,130,.7)', pebble: 'rgb(98,140,128)',
  },
  3: { // 검은 현무암 기둥. 금 사이로 붉은 불빛, 바닥엔 재
    wallA: [64, 34, 32], wallB: [34, 17, 18],
    rockDeep: [9, 6, 7], rockMid: [33, 25, 26], rockRim: [96, 70, 62],
    top: [200, 156, 134], topBand: [112, 74, 62],
    ember: [[255, 128, 44], [255, 86, 36], [255, 176, 70]],
    stal: 'rgb(18,12,12)', stalHi: 'rgba(170,90,60,.55)', pebble: 'rgb(90,74,70)',
  },
};

const mix = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, v) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t); };
// 칸 좌표로 정해지는 난수 (같은 동굴은 늘 같은 그림)
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }

// 흐리게 하기 (상자 흐림을 가로세로로 여러 번 → 부드러운 번짐)
function blur(src, w, h, r, times) {
  let a = src, b = new Float32Array(w * h); const n = 2 * r + 1;
  for (let t = 0; t < times; t++) {
    for (let y = 0; y < h; y++) {
      const row = y * w; let sum = 0;
      for (let i = -r; i <= r; i++) sum += a[row + (i < 0 ? 0 : i >= w ? w - 1 : i)];
      for (let x = 0; x < w; x++) { b[row + x] = sum / n; const o = x - r, q = x + r + 1; sum += a[row + (q < w ? q : w - 1)] - a[row + (o > 0 ? o : 0)]; }
    }
    const c = t === 0 ? new Float32Array(w * h) : a;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += b[(i < 0 ? 0 : i >= h ? h - 1 : i) * w + x];
      for (let y = 0; y < h; y++) { c[y * w + x] = sum / n; const o = y - r, q = y + r + 1; sum += b[(q < h ? q : h - 1) * w + x] - b[(o > 0 ? o : 0) * w + x]; }
    }
    a = c;
  }
  return a;
}

// 부드러운 얼룩 무늬
const NS = 256, ntab = new Float32Array(NS * NS);
{ let s = 20261206; for (let i = 0; i < ntab.length; i++) { s = (s * 1664525 + 1013904223) | 0; ntab[i] = (s >>> 8) / 16777216; } }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) * NS, y1 = ((yi + 1) & 255) * NS;
  const a = ntab[y0 + x0], b = ntab[y0 + x1], c = ntab[y1 + x0], d = ntab[y1 + x1];
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
const fbm = (x, y) => vnoise(x, y) * 0.5 + vnoise(x * 2.03 + 17.1, y * 2.03 + 31.7) * 0.3 + vnoise(x * 4.1 + 53.3, y * 4.1 + 7.9) * 0.2;

export function createCaveArt(cave, S, Q) {
  const T = S.T, W = cave.w, H = cave.h;
  const FL = cave.floor === 2 || cave.floor === 3 ? cave.floor : 1, PAL = PALS[FL];
  const hz = cave.hz || null;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const crumbAt = (x, y) => !!hz && inside(x, y) && hz.crumb[y * W + x] === 1;      // 무너지는 바닥 (그림에서는 빈 곳: 장면마다 따로 그림)
  const liqAt = (x, y) => !!hz && inside(x, y) && (hz.water[y * W + x] === 1 || hz.lava[y * W + x] === 1);
  const tile = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.ROCK : cave.tiles[y * W + x]);
  const rock = (x, y) => tile(x, y) === T.ROCK && !crumbAt(x, y);

  // 테두리: 바위 1, 빈 곳 0인 격자를 흐리게 해서 0.5가 되는 선을 바위의 겉으로 삼음 (모서리가 둥글어짐)
  const gw = (W + PAD * 2) * SUB, gh = (H + PAD * 2) * SUB;
  const occ = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) occ[gy * gw + gx] = rock(Math.floor(gx / SUB) - PAD, Math.floor(gy / SUB) - PAD) ? 1 : 0;
  const F1 = blur(occ, gw, gh, 1, 3);  // 좁게 번짐: 테두리 모양
  const F2 = blur(occ, gw, gh, 6, 3);  // 넓게 번짐: 바위 속 깊이, 뒷벽의 그늘
  function samp(F, wx, wy) {
    let gx = (wx + PAD) * SUB - 0.5, gy = (wy + PAD) * SUB - 0.5;
    if (gx < 0) gx = 0; else if (gx > gw - 1.001) gx = gw - 1.001;
    if (gy < 0) gy = 0; else if (gy > gh - 1.001) gy = gh - 1.001;
    const xi = gx | 0, yi = gy | 0, fx = gx - xi, fy = gy - yi, i = yi * gw + xi;
    const a = F[i], b = F[i + 1], c = F[i + gw], d = F[i + gw + 1];
    return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
  }

  // 천장 아래가 좁은 굴이면 종유석을 짧게 (길을 막은 것처럼 보이지 않게)
  const roomBelow = (x, y) => (rock(x, y + 2) ? 0.1 : rock(x, y + 3) ? 0.28 : 1);
  // 꾸밈: 수정, 종유석, 자갈, 물방울 떨어지는 자리 (칸마다 난수로 정함)
  const glints = [], drips = [], crystals = [], mushrooms = [], embers = [];
  const AIR = T.AIR;
  const open = (x, y) => tile(x, y) === AIR && !liqAt(x, y) && !crumbAt(x, y); // (물 · 용암 칸은 꾸미지 않음)
  if (FL === 1) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!rock(x, y)) continue;
    const r = (s) => hash(x, y, s);
    if (tile(x, y + 1) === AIR && tile(x, y + 2) === AIR && r(1) < 0.12) crystals.push({ x: x + 0.2 + r(2) * 0.6, y: y + 0.98, nx: 0, ny: 1, big: tile(x, y + 3) === AIR ? 1.25 : 0.7, seed: x * 131 + y * 17 });
    if (tile(x, y - 1) === AIR && tile(x, y - 2) === AIR && r(3) < 0.05) crystals.push({ x: x + 0.2 + r(4) * 0.6, y: y + 0.02, nx: 0, ny: -1, big: 0.6, seed: x * 137 + y * 19 });
    if (tile(x + 1, y) === AIR && tile(x + 1, y - 1) === AIR && r(5) < 0.06) crystals.push({ x: x + 0.98, y: y + 0.25 + r(6) * 0.5, nx: 1, ny: 0, big: 0.8, seed: x * 139 + y * 23 });
    if (tile(x - 1, y) === AIR && tile(x - 1, y - 1) === AIR && r(7) < 0.06) crystals.push({ x: x + 0.02, y: y + 0.25 + r(8) * 0.5, nx: -1, ny: 0, big: 0.8, seed: x * 149 + y * 29 });
    if (tile(x, y + 1) === AIR && tile(x, y + 2) === AIR && r(9) < 0.05) {
      let fy = y + 1; while (fy < H && !rock(x, fy) && tile(x, fy) !== T.PLANK) fy++;
      drips.push({ x: x + 0.3 + r(10) * 0.4, y: y + 1.05, floor: fy, every: 2.5 + r(11) * 5, off: r(12) * 7 });
    }
  }
  for (const c of crystals) { // 수정 조각들
    let s = c.seed | 0; const rnd = () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 8) / 16777216; };
    c.col = PAL.crystal[Math.floor(rnd() * PAL.crystal.length)];
    c.shards = [];
    const n = 2 + Math.floor(rnd() * 3), base = Math.atan2(c.ny, c.nx);
    for (let i = 0; i < n; i++) {
      const ang = base + (rnd() - 0.5) * 1.2, len = (0.2 + rnd() * 0.42) * c.big, wid = (0.06 + rnd() * 0.06) * (0.7 + c.big * 0.4), off = (rnd() - 0.5) * 0.26;
      const bx = c.x + -c.ny * off, by = c.y + c.nx * off;
      c.shards.push({ bx, by, ang, len, wid, lite: 0.75 + rnd() * 0.5 });
      if (rnd() < 0.6) glints.push({ x: bx + Math.cos(ang) * len * 0.8, y: by + Math.sin(ang) * len * 0.8, col: c.col, ph: rnd() * 6.28, sp: 0.5 + rnd() * 1.2 });
    }
  }
  // 2층: 바닥 · 턱 위의 버섯 무리 (빛나는 갓), 벽에 붙은 선반 버섯. 3층: 천장 · 벽의 불씨 조각 (흑요석 속이 달아오름), 바닥의 숯불
  if (FL === 2) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!rock(x, y)) continue;
    const r = (s) => hash(x, y, s + 300);
    if (open(x, y - 1) && open(x, y - 2) && r(1) < 0.15) {
      const tall = open(x, y - 3) ? 1 : 0.6, n = 1 + Math.floor(r(2) * 3), col = PAL.cap[Math.floor(r(3) * PAL.cap.length)], list = [];
      for (let k = 0; k < n; k++) {
        const h = (0.14 + r(4 + k) * 0.42) * tall * (k ? 0.7 : 1), cr = 0.07 + h * 0.32 + r(8 + k) * 0.05;
        list.push({ x: x + 0.2 + r(12 + k) * 0.6, h, cr, lean: (r(16 + k) - 0.5) * 0.5 });
      }
      mushrooms.push({ x: x + 0.5, y, col, list, big: Math.max(...list.map((m) => m.h)), ph: r(20) * 6.28 });
      for (const m of list) glints.push({ x: m.x + m.lean * m.h, y: y - m.h - m.cr * 0.4, col, ph: r(21) * 6.28 + m.x, sp: 0.4 + r(22) * 0.8 });
    }
    for (const sd of [1, -1]) if (open(x + sd, y) && open(x + sd, y - 1) && r(30 + sd) < 0.05) mushrooms.push({ x: x + (sd > 0 ? 1 : 0), y: y + 0.3 + r(33 + sd) * 0.45, col: PAL.cap[Math.floor(r(35 + sd) * PAL.cap.length)], shelf: sd, n: 1 + Math.floor(r(37 + sd) * 3), big: 0.25, ph: r(39 + sd) * 6.28 });
    if (open(x, y + 1) && open(x, y + 2) && r(9) < 0.05) { // 물방울 (호수 동굴이라 1층과 같게)
      let fy = y + 1; while (fy < H && !rock(x, fy) && tile(x, fy) !== T.PLANK && !liqAt(x, fy)) fy++;
      drips.push({ x: x + 0.3 + r(10) * 0.4, y: y + 1.05, floor: fy + (liqAt(x, fy) ? 0.4 : 0), every: 2.5 + r(11) * 5, off: r(12) * 7 });
    }
  }
  if (FL === 3) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!rock(x, y)) continue;
    const r = (s) => hash(x, y, s + 500);
    const shard = (cx, cy, nx, ny, big, seed) => {
      const c = { x: cx, y: cy, nx, ny, big, seed, ember: true, col: PAL.ember[Math.floor(r(60) * PAL.ember.length)], shards: [] };
      let s2 = seed | 0; const rnd = () => { s2 = (s2 * 1664525 + 1013904223) | 0; return (s2 >>> 8) / 16777216; };
      const n = 2 + Math.floor(rnd() * 2), base = Math.atan2(ny, nx);
      for (let i = 0; i < n; i++) {
        const ang = base + (rnd() - 0.5) * 1.1, len = (0.18 + rnd() * 0.36) * big, wid = (0.06 + rnd() * 0.05) * (0.7 + big * 0.4), off = (rnd() - 0.5) * 0.24;
        const bx = cx + -ny * off, by = cy + nx * off;
        c.shards.push({ bx, by, ang, len, wid, lite: 0.8 + rnd() * 0.4 });
        if (rnd() < 0.5) glints.push({ x: bx + Math.cos(ang) * len * 0.7, y: by + Math.sin(ang) * len * 0.7, col: c.col, ph: rnd() * 6.28, sp: 0.6 + rnd() * 1.4 });
      }
      embers.push(c);
    };
    if (open(x, y + 1) && open(x, y + 2) && r(1) < 0.06) shard(x + 0.2 + r(2) * 0.6, y + 0.98, 0, 1, open(x, y + 3) ? 1.1 : 0.65, x * 151 + y * 31);
    if (open(x + 1, y) && open(x + 1, y - 1) && r(5) < 0.035) shard(x + 0.98, y + 0.25 + r(6) * 0.5, 1, 0, 0.75, x * 157 + y * 37);
    if (open(x - 1, y) && open(x - 1, y - 1) && r(7) < 0.035) shard(x + 0.02, y + 0.25 + r(8) * 0.5, -1, 0, 0.75, x * 163 + y * 41);
    if (open(x, y - 1) && open(x, y - 2) && r(9) < 0.05) embers.push({ coal: true, x: x + 0.2 + r(10) * 0.6, y, n: 2 + Math.floor(r(11) * 3), seed: x * 7 + y * 13, col: PAL.ember[Math.floor(r(12) * PAL.ember.length)], big: 0.5 });
  }

  // ---------- 조각 하나를 칠함 ----------
  const chunks = new Map(); // "cx,cy" → 그림
  const cw = Math.ceil(W / CH), chh = Math.ceil(H / CH), size = Math.round(CH * Q); // (동굴 밖 한 줄씩: -1 ~ cw)
  function paintChunk(cx, cy) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d'), img = g.createImageData(size, size), d = img.data;
    const x0 = cx * CH, y0 = cy * CH;
    let i = 0;
    for (let py = 0; py < size; py++) {
      const wy = y0 + (py + 0.5) / Q, ty = Math.floor(wy), fy = wy - ty;
      for (let px = 0; px < size; px++, i += 4) {
        const wx = x0 + (px + 0.5) / Q, tx = Math.floor(wx);
        const here = rock(tx, ty);
        // 딛는 윗면까지의 거리 (그 가까이는 매끈하게 남김)
        let dTop = 1;
        if (here) { if (!rock(tx, ty - 1)) dTop = fy; } else if (rock(tx, ty + 1)) dTop = 1 - fy;
        const rough = dTop >= 0.35 ? 1 : dTop <= 0.05 ? 0 : (dTop - 0.05) / 0.3;
        const n1 = fbm(wx * 1.7, wy * 1.7), n2 = vnoise(wx * 9.3 + 3.1, wy * 9.3 + 8.7);
        const f = samp(F1, wx, wy) + ((n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.07) * rough;
        const deep = samp(F2, wx, wy);
        let r, gg, b;
        if (f >= 0.5) { // 바위
          const edge = Math.min(1, (f - 0.5) * 2.4);
          const k1 = sstep(0, 0.5, edge), k2 = sstep(0.62, 0.97, deep);
          r = mix(mix(PAL.rockRim[0], PAL.rockMid[0], k1), PAL.rockDeep[0], k2);
          gg = mix(mix(PAL.rockRim[1], PAL.rockMid[1], k1), PAL.rockDeep[1], k2);
          b = mix(mix(PAL.rockRim[2], PAL.rockMid[2], k1), PAL.rockDeep[2], k2);
          let tex = 0.8 + n1 * 0.4 + (n2 - 0.5) * 0.18 + Math.sin((wy + n1 * 0.9) * 7.3) * 0.05;
          const crack = Math.abs(vnoise(wx * 0.9 + 70.5, wy * 0.9 + 12.5) - 0.5); // 바위 속으로 뻗은 금
          if (FL === 3) { // 현무암: 세로로 갈라진 기둥 결. 겉 가까이의 금은 속이 붉게 달아오름
            const colm = Math.abs(((wx * 1.55 + vnoise(wx * 0.45 + 3, wy * 0.22 + 9) * 1.4) % 1 + 1) % 1 - 0.5);
            if (colm < 0.03) tex *= 0.68 + colm * 8;
            if (crack < 0.016 && k2 < 0.75) { const v = (1 - crack / 0.016) * (0.55 + n2 * 0.45) * (1 - k2 / 0.75); r = mix(r * tex, 255, v * 0.85); gg = mix(gg * tex, 104, v * 0.85); b = mix(b * tex, 38, v * 0.85); tex = 1; }
            else if (crack < 0.02) tex *= 0.62 + crack * 14;
          } else if (crack < 0.02) tex *= 0.62 + crack * 14; else if (crack < 0.035) tex *= 1.12;
          r *= tex; gg *= tex; b *= tex;
          if (FL === 2) { // 겉 가까이에 이끼가 얼룩덜룩
            const mk = sstep(0.5, 0.72, fbm(wx * 1.25 + 5.3, wy * 1.25 + 9.1)) * (1 - k1 * 0.85) * (1 - k2);
            if (mk > 0) { r = mix(r, PAL.moss[0] * tex, mk * 0.75); gg = mix(gg, PAL.moss[1] * tex, mk * 0.75); b = mix(b, PAL.moss[2] * tex, mk * 0.75); }
          }
          if (here && dTop < 0.17 && !rock(tx, ty - 1)) { // 윗면: 밝은 줄 + 그 아래 띠
            if (dTop < 0.04) { r = PAL.top[0]; gg = PAL.top[1]; b = PAL.top[2]; }
            else { const k = (dTop - 0.04) / 0.13; r = mix(PAL.topBand[0] * (0.9 + n2 * 0.2), r, k * k); gg = mix(PAL.topBand[1] * (0.9 + n2 * 0.2), gg, k * k); b = mix(PAL.topBand[2] * (0.9 + n2 * 0.2), b, k * k); }
          }
        } else { // 뒷벽
          const n = fbm(wx * 0.55 + 9.1, wy * 0.55 + 4.3);
          r = mix(PAL.wallB[0], PAL.wallA[0], n); gg = mix(PAL.wallB[1], PAL.wallA[1], n); b = mix(PAL.wallB[2], PAL.wallA[2], n);
          let k = 1 - 0.6 * sstep(0.1, 0.5, f) - 0.28 * sstep(0.18, 0.62, deep); // 바위 가까이는 그늘
          const line = Math.abs(Math.sin((wy * 1.25 + fbm(wx * 0.3, wy * 0.3 + 40) * 3.2) * 3.1)); // 가로로 흐르는 결
          if (line < 0.07) k *= 0.86 + line * 2;
          k *= 0.93 + n2 * 0.14;
          if (FL === 2) { const st = Math.abs(Math.sin(wx * 5.1 + fbm(wx * 0.8, wy * 0.15) * 6)); if (st < 0.06) k *= 0.84 + st * 2.6; } // 젖어 흘러내린 자국
          r *= k; gg *= k; b *= k;
          if (FL === 3) { const hot = sstep(0.55, 0.95, deep) * (1 - sstep(0.15, 0.5, f)) * 0.25; r += hot * 60; gg += hot * 12; } // 바위틈 그늘 속이 조금 붉음
        }
        const dz = (hash(px, py, cx * 31 + cy) - 0.5) * 2; // (색이 층져 보이지 않게 아주 조금 흩뜨림)
        d[i] = r + dz; d[i + 1] = gg + dz; d[i + 2] = b + dz; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // 그 위에 꾸밈과 사다리 · 발판을 그림 (m 단위)
    g.setTransform(Q, 0, 0, Q, -x0 * Q, -y0 * Q);
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (FL !== 1) decorate(g, x0, y0);
    else for (let y = y0 - 1; y <= y0 + CH; y++) for (let x = x0 - 1; x <= x0 + CH; x++) {
      if (!rock(x, y)) continue;
      const hr = (s) => hash(x, y, s);
      if (!rock(x, y + 1) && tile(x, y + 1) !== T.LADDER) { // 천장: 종유석
        const n = hr(20) < 0.32 ? 1 + (hr(21) < 0.35 ? 1 : 0) : 0, room = roomBelow(x, y);
        for (let k = 0; k < n; k++) {
          const sx = x + 0.15 + hr(22 + k) * 0.7, wd = 0.1 + hr(24 + k) * 0.14, ln = Math.min(room, 0.14 + hr(26 + k) * hr(27 + k) * 0.6);
          g.beginPath(); g.moveTo(sx - wd, y + 0.9); g.lineTo(sx + wd, y + 0.9); g.lineTo(sx + wd * 0.2, y + 1 + ln); g.closePath();
          g.fillStyle = 'rgb(24,29,50)'; g.fill();
          g.beginPath(); g.moveTo(sx - wd * 0.8, y + 0.98); g.lineTo(sx + wd * 0.1, y + 1 + ln);
          g.strokeStyle = 'rgba(96,110,156,.8)'; g.lineWidth = 0.025; g.stroke();
        }
      }
      if (!rock(x, y - 1) && hr(30) < 0.3) { // 바닥: 자갈
        const n = 1 + Math.floor(hr(31) * 3);
        for (let k = 0; k < n; k++) {
          const sx = x + 0.1 + hr(32 + k) * 0.8, rx = 0.035 + hr(35 + k) * 0.05;
          g.beginPath(); g.ellipse(sx, y, rx, rx * 0.7, 0, Math.PI, 0); g.closePath();
          g.fillStyle = 'rgb(120,136,180)'; g.fill();
        }
      }
    }
    for (const c of crystals) { if (c.x < x0 - 1.5 || c.x > x0 + CH + 1.5 || c.y < y0 - 1.5 || c.y > y0 + CH + 1.5) continue; drawCrystal(g, c); }
    for (const c of embers) { if (c.x < x0 - 1.5 || c.x > x0 + CH + 1.5 || c.y < y0 - 1.5 || c.y > y0 + CH + 1.5) continue; if (c.coal) drawCoals(g, c); else drawCrystal(g, c); }
    for (const m of mushrooms) { if (m.x < x0 - 1.5 || m.x > x0 + CH + 1.5 || m.y < y0 - 1.5 || m.y > y0 + CH + 1.5) continue; if (m.shelf) drawShelf(g, m); else drawMushrooms(g, m); }
    for (let y = y0 - 1; y <= y0 + CH; y++) for (let x = x0 - 1; x <= x0 + CH; x++) {
      const t = tile(x, y);
      if (t === T.LADDER) drawLadder(g, x, y, tile(x, y - 1) !== T.LADDER, tile(x, y + 1) !== T.LADDER, rock(x, y - 1));
      else if (t === T.PLANK) drawPlank(g, x, y, tile(x - 1, y) !== T.PLANK, tile(x + 1, y) !== T.PLANK);
    }
    return cv;
  }

  function drawCrystal(g, c) {
    if (c.ember) return drawEmberShard(g, c);
    const [cr, cg, cb] = c.col;
    // 은은한 빛
    g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(c.x + c.nx * 0.2, c.y + c.ny * 0.2, 0, c.x + c.nx * 0.2, c.y + c.ny * 0.2, 1.1 * c.big);
    glow.addColorStop(0, `rgba(${cr},${cg},${cb},.2)`); glow.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.fillStyle = glow; g.fillRect(c.x - 1.6, c.y - 1.6, 3.2, 3.2);
    g.globalCompositeOperation = 'source-over';
    for (const s of c.shards) {
      const ux = Math.cos(s.ang), uy = Math.sin(s.ang), vx = -uy, vy = ux, w = s.wid, L = s.len;
      const tipx = s.bx + ux * L, tipy = s.by + uy * L, shx = s.bx + ux * L * 0.72, shy = s.by + uy * L * 0.72;
      g.beginPath();
      g.moveTo(s.bx - vx * w - ux * 0.05, s.by - vy * w - uy * 0.05); g.lineTo(shx - vx * w, shy - vy * w); g.lineTo(tipx, tipy);
      g.lineTo(shx + vx * w, shy + vy * w); g.lineTo(s.bx + vx * w - ux * 0.05, s.by + vy * w - uy * 0.05); g.closePath();
      const gr = g.createLinearGradient(s.bx, s.by, tipx, tipy), l = s.lite;
      gr.addColorStop(0, `rgba(${Math.round(cr * 0.35)},${Math.round(cg * 0.4)},${Math.round(cb * 0.6)},.95)`);
      gr.addColorStop(0.6, `rgba(${Math.min(255, Math.round(cr * 0.8 * l))},${Math.min(255, Math.round(cg * 0.8 * l))},${Math.min(255, Math.round(cb * 0.9 * l))},.95)`);
      gr.addColorStop(1, `rgba(${Math.min(255, cr + 60)},${Math.min(255, cg + 40)},255,.98)`);
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(235,248,255,.5)'; g.lineWidth = 0.014; g.stroke();
      g.beginPath(); g.moveTo(s.bx + vx * w * 0.2, s.by + vy * w * 0.2); g.lineTo(shx + vx * w * 0.25, shy + vy * w * 0.25); g.lineTo(tipx, tipy); // 모서리 결
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 0.012; g.stroke();
    }
  }
  // 3층 불씨 조각: 겉은 검은 흑요석, 속에서 붉게 달아오름 (끝으로 갈수록 밝음)
  function drawEmberShard(g, c) {
    const [cr, cg, cb] = c.col;
    g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(c.x + c.nx * 0.15, c.y + c.ny * 0.15, 0, c.x + c.nx * 0.15, c.y + c.ny * 0.15, 0.9 * c.big);
    glow.addColorStop(0, `rgba(${cr},${cg},${cb},.28)`); glow.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.fillStyle = glow; g.fillRect(c.x - 1.4, c.y - 1.4, 2.8, 2.8);
    g.globalCompositeOperation = 'source-over';
    for (const s of c.shards) {
      const ux = Math.cos(s.ang), uy = Math.sin(s.ang), vx = -uy, vy = ux, w = s.wid, L = s.len;
      const tipx = s.bx + ux * L, tipy = s.by + uy * L, shx = s.bx + ux * L * 0.7, shy = s.by + uy * L * 0.7;
      g.beginPath();
      g.moveTo(s.bx - vx * w - ux * 0.05, s.by - vy * w - uy * 0.05); g.lineTo(shx - vx * w, shy - vy * w); g.lineTo(tipx, tipy);
      g.lineTo(shx + vx * w, shy + vy * w); g.lineTo(s.bx + vx * w - ux * 0.05, s.by + vy * w - uy * 0.05); g.closePath();
      const gr = g.createLinearGradient(s.bx, s.by, tipx, tipy);
      gr.addColorStop(0, 'rgba(14,8,8,.97)'); gr.addColorStop(0.55, 'rgba(40,16,12,.97)'); gr.addColorStop(1, `rgba(${Math.round(cr * 0.7 * s.lite)},${Math.round(cg * 0.5)},${Math.round(cb * 0.4)},.98)`);
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(160,120,110,.35)'; g.lineWidth = 0.014; g.stroke();
      // 속의 불빛 줄 (가운데 결을 따라)
      g.beginPath(); g.moveTo(s.bx + ux * L * 0.15, s.by + uy * L * 0.15); g.lineTo(shx, shy); g.lineTo(tipx - ux * 0.02, tipy - uy * 0.02);
      g.strokeStyle = `rgba(${cr},${cg},${cb},.85)`; g.lineWidth = 0.028; g.stroke();
      g.strokeStyle = 'rgba(255,236,180,.7)'; g.lineWidth = 0.01; g.stroke();
    }
  }
  // 3층 숯불: 바닥에 박힌 작은 숯덩이들 (갈라진 틈이 빛남)
  function drawCoals(g, c) {
    let s2 = c.seed | 0; const rnd = () => { s2 = (s2 * 1664525 + 1013904223) | 0; return (s2 >>> 8) / 16777216; };
    const [cr, cg, cb] = c.col;
    g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(c.x, c.y - 0.05, 0, c.x, c.y - 0.05, 0.6); gl.addColorStop(0, `rgba(${cr},${cg},${cb},.3)`); gl.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.fillStyle = gl; g.fillRect(c.x - 0.7, c.y - 0.7, 1.4, 0.8);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < c.n; i++) {
      const x = c.x + (rnd() - 0.5) * 0.5, rx = 0.05 + rnd() * 0.06, ry = rx * (0.55 + rnd() * 0.25);
      g.beginPath(); g.ellipse(x, c.y, rx, ry, 0, Math.PI, 0); g.closePath(); g.fillStyle = '#1b100e'; g.fill();
      g.strokeStyle = `rgba(${cr},${cg},${cb},.9)`; g.lineWidth = 0.016;
      g.beginPath(); g.moveTo(x - rx * 0.6, c.y - ry * 0.25); g.lineTo(x - rx * 0.1, c.y - ry * 0.6); g.lineTo(x + rx * 0.5, c.y - ry * 0.3); g.stroke();
    }
  }
  // 2층 버섯 무리: 하얀 대 위에 빛나는 갓 (갓 밑 주름 · 점무늬)
  function drawMushrooms(g, m) {
    const [cr, cg, cb] = m.col;
    g.globalCompositeOperation = 'lighter';
    const gy = m.y - m.big * 0.8, gl = g.createRadialGradient(m.x, gy, 0, m.x, gy, 0.5 + m.big * 1.3);
    gl.addColorStop(0, `rgba(${cr},${cg},${cb},.22)`); gl.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.fillStyle = gl; g.fillRect(m.x - 2, gy - 2, 4, 4);
    g.globalCompositeOperation = 'source-over';
    for (const q of m.list) {
      const tx = q.x + q.lean * q.h, ty = m.y - q.h, sw = 0.025 + q.cr * 0.22;
      // 대
      g.beginPath(); g.moveTo(q.x - sw * 1.3, m.y + 0.01); g.quadraticCurveTo(q.x + q.lean * q.h * 0.3 - sw, m.y - q.h * 0.5, tx - sw * 0.8, ty);
      g.lineTo(tx + sw * 0.8, ty); g.quadraticCurveTo(q.x + q.lean * q.h * 0.3 + sw, m.y - q.h * 0.5, q.x + sw * 1.3, m.y + 0.01); g.closePath();
      const sg = g.createLinearGradient(q.x - sw, 0, q.x + sw, 0); sg.addColorStop(0, '#9fb8b0'); sg.addColorStop(0.5, '#e8f4ee'); sg.addColorStop(1, '#7d958e');
      g.fillStyle = sg; g.fill();
      // 갓
      const R = q.cr, ang = q.lean * 0.5;
      g.save(); g.translate(tx, ty); g.rotate(ang);
      g.beginPath(); g.ellipse(0, 0.01, R, R * 0.26, 0, 0, Math.PI); g.fillStyle = `rgb(${Math.round(cr * 0.35)},${Math.round(cg * 0.35)},${Math.round(cb * 0.4)})`; g.fill(); // 갓 밑 주름
      g.beginPath(); g.moveTo(-R, 0.01); g.bezierCurveTo(-R * 0.95, -R * 0.85, R * 0.95, -R * 0.85, R, 0.01); g.closePath();
      const cg2 = g.createRadialGradient(-R * 0.25, -R * 0.45, R * 0.05, 0, -R * 0.2, R * 1.05);
      cg2.addColorStop(0, `rgb(${Math.min(255, cr + 90)},${Math.min(255, cg + 60)},${Math.min(255, cb + 60)})`); cg2.addColorStop(0.55, `rgb(${cr},${cg},${cb})`); cg2.addColorStop(1, `rgb(${Math.round(cr * 0.45)},${Math.round(cg * 0.5)},${Math.round(cb * 0.55)})`);
      g.fillStyle = cg2; g.fill();
      g.strokeStyle = 'rgba(8,20,20,.6)'; g.lineWidth = 0.014; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)';
      for (const [px, py, pr] of [[-0.45, -0.32, 0.11], [0.2, -0.46, 0.08], [0.55, -0.2, 0.07]]) { g.beginPath(); g.arc(R * px, R * py, R * pr, 0, 7); g.fill(); }
      g.restore();
    }
  }
  // 2층 선반 버섯: 벽에 붙어 반달처럼 튀어나옴
  function drawShelf(g, m) {
    const [cr, cg, cb] = m.col, d = m.shelf;
    for (let i = 0; i < m.n; i++) {
      const y = m.y + i * 0.17, R = 0.13 - i * 0.025;
      g.beginPath(); g.ellipse(m.x, y, R, R * 0.38, 0, d > 0 ? -Math.PI / 2 : Math.PI / 2, d > 0 ? Math.PI / 2 : Math.PI * 1.5); g.closePath();
      g.fillStyle = `rgb(${Math.round(cr * 0.55)},${Math.round(cg * 0.6)},${Math.round(cb * 0.6)})`; g.fill();
      g.strokeStyle = `rgba(${cr},${cg},${cb},.95)`; g.lineWidth = 0.022;
      g.beginPath(); g.ellipse(m.x, y, R, R * 0.38, 0, d > 0 ? -Math.PI / 2 : Math.PI / 2, d > 0 ? Math.PI / 2 : Math.PI * 1.5); g.stroke();
    }
  }
  // 2 · 3층 꾸밈: 천장 (종유석 · 늘어진 이끼 / 현무암 고드름), 바닥 (이끼 · 풀 · 자갈 / 재 더미)
  function decorate(g, x0, y0) {
    for (let y = y0 - 1; y <= y0 + CH; y++) for (let x = x0 - 1; x <= x0 + CH; x++) {
      if (!rock(x, y)) continue;
      const hr = (s) => hash(x, y, s + 700);
      if (open(x, y + 1) && tile(x, y + 1) !== T.LADDER) { // 천장
        const room = roomBelow(x, y);
        const n = hr(20) < (FL === 3 ? 0.36 : 0.22) ? 1 + (hr(21) < 0.35 ? 1 : 0) : 0;
        for (let k = 0; k < n; k++) {
          const sx = x + 0.15 + hr(22 + k) * 0.7, wd = (FL === 3 ? 0.08 : 0.1) + hr(24 + k) * 0.12, ln = Math.min(room, (FL === 3 ? 0.2 : 0.14) + hr(26 + k) * hr(27 + k) * (FL === 3 ? 0.8 : 0.5));
          g.beginPath(); g.moveTo(sx - wd, y + 0.9); g.lineTo(sx + wd, y + 0.9); g.lineTo(sx + wd * 0.15, y + 1 + ln); g.closePath();
          g.fillStyle = PAL.stal; g.fill();
          g.beginPath(); g.moveTo(sx - wd * 0.8, y + 0.98); g.lineTo(sx + wd * 0.1, y + 1 + ln);
          g.strokeStyle = PAL.stalHi; g.lineWidth = 0.025; g.stroke();
        }
        if (FL === 2 && hr(40) < 0.38) { // 늘어진 이끼 · 뿌리 (끝에 반딧불 같은 빛이 맺히기도)
          const m = 2 + Math.floor(hr(41) * 3);
          for (let k = 0; k < m; k++) {
            const sx = x + 0.1 + hr(42 + k) * 0.8, ln = Math.min(room * 0.9, 0.18 + hr(46 + k) * hr(47 + k) * 1.1), sway = (hr(50 + k) - 0.5) * 0.25;
            g.beginPath(); g.moveTo(sx, y + 0.94); g.quadraticCurveTo(sx + sway, y + 1 + ln * 0.5, sx + sway * 0.4, y + 1 + ln);
            g.strokeStyle = 'rgba(30,70,48,.95)'; g.lineWidth = 0.045; g.stroke();
            g.strokeStyle = 'rgba(96,160,110,.55)'; g.lineWidth = 0.016; g.stroke();
            if (hr(54 + k) < 0.22) { const col = PAL.cap[Math.floor(hr(58 + k) * 2)]; glints.push({ x: sx + sway * 0.4, y: y + 1 + ln + 0.02, col, ph: hr(60 + k) * 6.28, sp: 0.3 + hr(62 + k) * 0.6, worm: 1 }); }
          }
        }
      }
      if (open(x, y - 1)) { // 바닥 윗면
        if (FL === 2) {
          if (hr(30) < 0.45) { // 이끼 풀
            const n = 2 + Math.floor(hr(31) * 4);
            g.strokeStyle = 'rgba(80,150,92,.95)'; g.lineWidth = 0.022;
            for (let k = 0; k < n; k++) { const sx = x + 0.05 + hr(32 + k) * 0.9, h = 0.05 + hr(36 + k) * 0.12, lean = (hr(38 + k) - 0.5) * 0.1; g.beginPath(); g.moveTo(sx, y + 0.01); g.quadraticCurveTo(sx + lean * 0.3, y - h * 0.6, sx + lean, y - h); g.stroke(); }
          }
          if (hr(34) < 0.14) { const sx = x + 0.1 + hr(35) * 0.8, rx = 0.04 + hr(39) * 0.05; g.beginPath(); g.ellipse(sx, y, rx, rx * 0.7, 0, Math.PI, 0); g.closePath(); g.fillStyle = PAL.pebble; g.fill(); }
        } else {
          if (hr(30) < 0.3) { // 재 더미
            const sx = x + 0.15 + hr(31) * 0.7, rx = 0.12 + hr(32) * 0.22, ry = 0.04 + hr(33) * 0.06;
            g.beginPath(); g.ellipse(sx, y + 0.005, rx, ry, 0, Math.PI, 0); g.closePath();
            const ag = g.createLinearGradient(0, y - ry, 0, y); ag.addColorStop(0, 'rgb(122,110,106)'); ag.addColorStop(1, 'rgb(64,54,52)'); g.fillStyle = ag; g.fill();
          }
          if (hr(34) < 0.2) { const n = 1 + Math.floor(hr(35) * 3); for (let k = 0; k < n; k++) { const sx = x + 0.1 + hr(36 + k) * 0.8, rx = 0.035 + hr(39 + k) * 0.05; g.beginPath(); g.ellipse(sx, y, rx, rx * 0.65, 0, Math.PI, 0); g.closePath(); g.fillStyle = PAL.pebble; g.fill(); } }
        }
      }
    }
  }

  // ---------- 무너지는 바닥 (장면마다): 금 간 돌판. 칸 하나에 판 하나 ----------
  // st: 0 멀쩡 · 1 금이 가는 중(k 0~1, 흔들리고 금이 벌어짐) · 3 다시 생기는 중(k 0~1, 흐릿하게 나타남)
  const slabs = [];
  function slabSprite(v) {
    if (slabs[v]) return slabs[v];
    const pad = 0.12, px = Math.max(16, Math.round((1 + pad * 2) * Q)), cv = document.createElement('canvas'); cv.width = cv.height = px;
    const g = cv.getContext('2d'); g.setTransform(px / (1 + pad * 2), 0, 0, px / (1 + pad * 2), pad * px / (1 + pad * 2), pad * px / (1 + pad * 2));
    g.lineJoin = 'round'; g.lineCap = 'round';
    const r0 = (k) => hash(v, k, 911);
    // 아래쪽이 울퉁불퉁한 돌판
    g.beginPath(); g.moveTo(0.03, 0.02); g.lineTo(0.97, 0.02);
    g.lineTo(0.96, 0.5 + r0(1) * 0.15); g.lineTo(0.8, 0.72 + r0(2) * 0.12); g.lineTo(0.55, 0.62 + r0(3) * 0.2); g.lineTo(0.3, 0.75 + r0(4) * 0.12); g.lineTo(0.06, 0.55 + r0(5) * 0.18); g.closePath();
    const rim = PAL.rockRim, mid = PAL.rockMid, dp = PAL.rockDeep;
    const gr = g.createLinearGradient(0, 0, 0, 0.85); gr.addColorStop(0, `rgb(${rim})`); gr.addColorStop(0.35, `rgb(${mid})`); gr.addColorStop(1, `rgb(${dp.map((c) => c + 6)})`);
    g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.03; g.stroke();
    g.fillStyle = `rgb(${PAL.topBand})`; g.fillRect(0.03, 0.02, 0.94, 0.09);
    g.fillStyle = `rgb(${PAL.top})`; g.fillRect(0.03, 0, 0.94, 0.035);
    // 금 (이미 금 간 돌이라는 표시)
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.028;
    g.beginPath(); const cx = 0.3 + r0(6) * 0.4; g.moveTo(cx, 0.03); g.lineTo(cx + (r0(7) - 0.5) * 0.2, 0.22); g.lineTo(cx + (r0(8) - 0.5) * 0.3, 0.42); g.stroke();
    g.beginPath(); g.moveTo(cx + (r0(7) - 0.5) * 0.2, 0.22); g.lineTo(cx + 0.22, 0.3 + r0(9) * 0.1); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0.06, 0.12, 0.3, 0.02);
    slabs[v] = { cv, pad };
    return slabs[v];
  }
  // (m 단위 판에) 무너지는 바닥 칸 i 하나
  function drawCrumble(g, i, st, k, t) {
    const q = hz.crumbles[i], sp = slabSprite(Math.floor(hash(q.x, q.y, 77) * 4));
    let dx = 0, dy = 0;
    if (st === 1) { dx = Math.sin(t * 83 + i * 1.7) * 0.03 * (0.3 + k); dy = Math.abs(Math.sin(t * 61 + i)) * 0.015 * k + k * k * 0.06; }
    if (st === 3) g.globalAlpha = k;
    g.drawImage(sp.cv, q.x - sp.pad + dx, q.y - sp.pad + dy, 1 + sp.pad * 2, 1 + sp.pad * 2);
    g.globalAlpha = 1;
    if (st === 1) { // 금이 벌어짐 (밝은 가루가 새어 나옴)
      const x = q.x + dx, y = q.y + dy;
      g.strokeStyle = `rgba(10,6,4,${0.5 + k * 0.5})`; g.lineWidth = 0.02 + k * 0.05;
      g.beginPath(); g.moveTo(x + 0.15, y + 0.02); g.lineTo(x + 0.35, y + 0.25 + k * 0.1); g.lineTo(x + 0.5, y + 0.5); g.moveTo(x + 0.85, y + 0.02); g.lineTo(x + 0.62, y + 0.3); g.lineTo(x + 0.5, y + 0.5); g.lineTo(x + 0.45, y + 0.72); g.stroke();
      g.strokeStyle = `rgba(235,225,200,${0.35 * k})`; g.lineWidth = 0.015; g.stroke();
    }
  }

  // 사다리: 나무 기둥 둘에 가로대. 맨 위는 밧줄로 묶음 (천장에 달린 사다리는 바위에 박힌 고리에 묶음)
  function drawLadder(g, x, y, top, bottom, hung) {
    const y0 = top && !hung ? y - 0.12 : y, y1 = bottom ? y + 0.96 : y + 1;
    g.strokeStyle = '#1c130c'; g.lineWidth = 0.14;
    g.beginPath(); g.moveTo(x + 0.22, y0); g.lineTo(x + 0.22, y1); g.moveTo(x + 0.78, y0); g.lineTo(x + 0.78, y1); g.stroke();
    for (let k = 0; k < 4; k++) { const ry = y + 0.125 + k * 0.25; g.strokeStyle = '#1c130c'; g.lineWidth = 0.115; g.beginPath(); g.moveTo(x + 0.22, ry); g.lineTo(x + 0.78, ry); g.stroke(); g.strokeStyle = '#d2a468'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(x + 0.24, ry); g.lineTo(x + 0.76, ry); g.stroke(); }
    g.strokeStyle = '#9a6f43'; g.lineWidth = 0.09;
    g.beginPath(); g.moveTo(x + 0.22, y0 + 0.02); g.lineTo(x + 0.22, y1 - 0.02); g.moveTo(x + 0.78, y0 + 0.02); g.lineTo(x + 0.78, y1 - 0.02); g.stroke();
    g.strokeStyle = 'rgba(255,225,170,.35)'; g.lineWidth = 0.02;
    g.beginPath(); g.moveTo(x + 0.2, y0 + 0.03); g.lineTo(x + 0.2, y1 - 0.03); g.moveTo(x + 0.76, y0 + 0.03); g.lineTo(x + 0.76, y1 - 0.03); g.stroke();
    if (top) {
      g.strokeStyle = '#e9dcc0'; g.lineWidth = 0.035;
      for (const lx of [0.22, 0.78]) {
        if (hung) { g.beginPath(); g.moveTo(x + lx, y + 0.1); g.lineTo(x + lx, y - 0.12); g.stroke(); g.fillStyle = '#7d8aa8'; g.beginPath(); g.arc(x + lx, y - 0.1, 0.05, 0, 7); g.fill(); }
        else for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + lx - 0.07, y + 0.02 + k * 0.045); g.lineTo(x + lx + 0.07, y + 0.05 + k * 0.045); g.stroke(); }
      }
    }
  }
  // 발판: 널빤지. 아래로 옅은 그늘
  function drawPlank(g, x, y, left, right) {
    const sh = g.createLinearGradient(0, y + 0.16, 0, y + 0.5); sh.addColorStop(0, 'rgba(0,0,0,.3)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.fillRect(x, y + 0.16, 1, 0.34);
    const x0 = left ? x - 0.04 : x, x1 = right ? x + 1.04 : x + 1;
    g.fillStyle = '#1c130c'; g.fillRect(x0 - (left ? 0.02 : 0), y - 0.02, x1 - x0 + (left ? 0.02 : 0) + (right ? 0.02 : 0), 0.2);
    g.fillStyle = '#a97a47'; g.fillRect(x0, y, x1 - x0, 0.16);
    g.fillStyle = '#e3bb7c'; g.fillRect(x0, y, x1 - x0, 0.035);
    g.fillStyle = '#6b4a2a'; g.fillRect(x0, y + 0.125, x1 - x0, 0.035);
    g.fillStyle = 'rgba(28,19,12,.55)'; g.fillRect(x + 0.49, y + 0.03, 0.02, 0.13); // 널 사이
    g.fillStyle = '#3a2817';
    for (const nx of [0.12, 0.88]) { g.beginPath(); g.arc(x + nx, y + 0.085, 0.022, 0, 7); g.fill(); }
    if (left || right) { // 끝: 바위에 박은 받침
      g.strokeStyle = '#1c130c'; g.lineWidth = 0.09;
      if (left) { g.beginPath(); g.moveTo(x + 0.02, y + 0.16); g.lineTo(x + 0.3, y + 0.16); g.lineTo(x + 0.02, y + 0.42); g.stroke(); }
      if (right) { g.beginPath(); g.moveTo(x + 0.98, y + 0.16); g.lineTo(x + 0.7, y + 0.16); g.lineTo(x + 0.98, y + 0.42); g.stroke(); }
      g.strokeStyle = '#8a623c'; g.lineWidth = 0.05;
      if (left) { g.beginPath(); g.moveTo(x + 0.02, y + 0.16); g.lineTo(x + 0.3, y + 0.16); g.lineTo(x + 0.02, y + 0.42); g.stroke(); }
      if (right) { g.beginPath(); g.moveTo(x + 0.98, y + 0.16); g.lineTo(x + 0.7, y + 0.16); g.lineTo(x + 0.98, y + 0.42); g.stroke(); }
    }
  }

  // 아직 안 칠한 조각을 조금씩 칠해 둠 (한 번에 다 하면 화면이 멈칫하니까)
  const todo = [];
  for (let cy = 0; cy < chh; cy++) for (let cx = 0; cx < cw; cx++) todo.push([cx, cy]);
  function get(cx, cy) {
    const k = cx + ',' + cy; let c = chunks.get(k);
    if (!c) { c = paintChunk(cx, cy); chunks.set(k, c); const i = todo.findIndex((t) => t[0] === cx && t[1] === cy); if (i >= 0) todo.splice(i, 1); }
    return c;
  }
  function pump(ms) { const t0 = performance.now(); while (todo.length && performance.now() - t0 < ms) { const [cx, cy] = todo[0]; get(cx, cy); } return todo.length; }

  // 보이는 조각을 그림. view: { x, y (화면 왼쪽 위의 동굴 좌표), s (1m가 몇 픽셀인지), w, h (화면 크기) }
  function draw(ctx, view) {
    const cx0 = Math.max(-1, Math.floor(view.x / CH)), cx1 = Math.min(cw, Math.floor((view.x + view.w / view.s) / CH));
    const cy0 = Math.max(-1, Math.floor(view.y / CH)), cy1 = Math.min(chh, Math.floor((view.y + view.h / view.s) / CH));
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const px = Math.floor((cx * CH - view.x) * view.s), py = Math.floor((cy * CH - view.y) * view.s);
      const px1 = Math.floor(((cx + 1) * CH - view.x) * view.s), py1 = Math.floor(((cy + 1) * CH - view.y) * view.s);
      ctx.drawImage(get(cx, cy), px, py, px1 - px, py1 - py);
    }
  }
  // (8단계) 동굴 그림의 한 부분 [x0, x1] × [y0, y1] (m)을 가로로 ox px 밀어서 다시 그림 (3층 아지랑이).
  // 이미 그려 둔 조각 그림에서 바로 옮겨 그려서, 화면을 읽어 오는 일 없이 가벼움. 좌표 약속은 draw와 같음.
  function blit(ctx, view, x0, y0, x1, y1, ox) {
    const s = view.s;
    for (let cy = Math.max(0, Math.floor(y0 / CH)); cy <= Math.min(chh - 1, Math.floor((y1 - 1e-6) / CH)); cy++) {
      for (let cx = Math.max(0, Math.floor(x0 / CH)); cx <= Math.min(cw - 1, Math.floor((x1 - 1e-6) / CH)); cx++) {
        const ax0 = Math.max(x0, cx * CH), ax1 = Math.min(x1, (cx + 1) * CH), ay0 = Math.max(y0, cy * CH), ay1 = Math.min(y1, (cy + 1) * CH);
        if (ax1 - ax0 <= 0 || ay1 - ay0 <= 0) continue;
        ctx.drawImage(get(cx, cy), (ax0 - cx * CH) * Q, (ay0 - cy * CH) * Q, (ax1 - ax0) * Q, (ay1 - ay0) * Q,
          (ax0 - view.x) * s + ox, (ay0 - view.y) * s, (ax1 - ax0) * s, (ay1 - ay0) * s);
      }
    }
  }
  return { draw, blit, pump, glints, drips, crystals, mushrooms, embers, floor: FL, drawCrumble: hz && hz.crumbles.length ? drawCrumble : null, Q, size, total: cw * chh, left: () => todo.length };
}
