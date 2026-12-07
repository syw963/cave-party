// 동굴 그림. 칸 지도(네모난 칸)를 그대로 그리지 않고, 바위 테두리를 둥글고 거칠게 다듬어 점 하나하나 칠해요.
// 한 번 칠한 그림은 8m × 8m 조각으로 보관해 두고, 매 장면에서는 보이는 조각만 붙여 그려요.
// 판정(sim.js)은 칸 그대로라서, 딛는 바닥 윗면만은 칸과 똑같이 반듯하게 남겨 둬요.
// 빛(3단계)은 host.html이 이 그림 위에 어둠을 덮어 그려요 (수정은 스스로 조금 빛나서 crystals를 내보냄). 편집 화면(5단계)도 이 파일을 같이 쓸 예정이에요.

const CH = 8;    // 조각 한 변 (m)
const SUB = 8;   // 테두리 계산용 격자: 1m에 8점
const PAD = 9;   // 동굴 바깥도 이만큼은 바위로 보고 계산 (화면이 동굴 끝을 조금 넘어가도 이어져 보이게)

// 1층 수정 동굴의 색
const PAL = {
  wallA: [50, 60, 98], wallB: [30, 37, 66],     // 뒷벽: 밝은 곳 / 어두운 곳
  rockDeep: [13, 16, 29], rockMid: [33, 40, 68], rockRim: [90, 104, 150], // 바위: 한가운데 / 겉 가까이 / 테두리
  top: [178, 196, 232], topBand: [98, 114, 160], // 딛는 윗면
  crystal: [[126, 232, 255], [108, 168, 255], [176, 140, 255], [140, 255, 214]],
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
  const tile = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? T.ROCK : cave.tiles[y * W + x]);
  const rock = (x, y) => tile(x, y) === T.ROCK;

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
  const glints = [], drips = [], crystals = [];
  const AIR = T.AIR;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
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
          if (crack < 0.02) tex *= 0.62 + crack * 14; else if (crack < 0.035) tex *= 1.12;
          r *= tex; gg *= tex; b *= tex;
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
          r *= k; gg *= k; b *= k;
        }
        const dz = (hash(px, py, cx * 31 + cy) - 0.5) * 2; // (색이 층져 보이지 않게 아주 조금 흩뜨림)
        d[i] = r + dz; d[i + 1] = gg + dz; d[i + 2] = b + dz; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // 그 위에 꾸밈과 사다리 · 발판을 그림 (m 단위)
    g.setTransform(Q, 0, 0, Q, -x0 * Q, -y0 * Q);
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (let y = y0 - 1; y <= y0 + CH; y++) for (let x = x0 - 1; x <= x0 + CH; x++) {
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
    for (let y = y0 - 1; y <= y0 + CH; y++) for (let x = x0 - 1; x <= x0 + CH; x++) {
      const t = tile(x, y);
      if (t === T.LADDER) drawLadder(g, x, y, tile(x, y - 1) !== T.LADDER, tile(x, y + 1) !== T.LADDER, rock(x, y - 1));
      else if (t === T.PLANK) drawPlank(g, x, y, tile(x - 1, y) !== T.PLANK, tile(x + 1, y) !== T.PLANK);
    }
    return cv;
  }

  function drawCrystal(g, c) {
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
  return { draw, pump, glints, drips, crystals, Q, size, total: cw * chh, left: () => todo.length };
}
