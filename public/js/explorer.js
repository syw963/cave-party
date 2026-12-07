// 탐험가 그림: 헬멧을 쓴 둥근 탐험가. 색으로 누구인지 구분해요.
// 그리는 쪽에서 발바닥 가운데를 (0, 0), 1 = 1m로 맞춰 놓고 부르면 돼요 (위쪽이 -y). 키 0.9m, 너비 0.6m.
// 편집 화면(5단계)에서도 같은 그림을 써요.

const OUT = '#11121d';            // 테두리 선
const SKIN = '#ffeeda', BOOT = '#3a2a24', PACK = '#8d5c36', HELM = '#f4efe1', HELM_D = '#c9c2ad';

function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
const shades = new Map();
function shade(hex) { // 색 하나에서 어두운 색 · 밝은 색을 만들어 둠
  let s = shades.get(hex);
  if (!s) { const [r, g, b] = rgb(hex); const f = (k, a) => `rgb(${Math.round(r * k + a)},${Math.round(g * k + a)},${Math.round(b * k + a)})`; s = { base: hex, dark: f(0.62, 0), deep: f(0.42, 0), lite: f(0.75, 64) }; shades.set(hex, s); }
  return s;
}
function capsule(g, x0, y0, x1, y1, w, fill) {
  g.lineCap = 'round';
  g.strokeStyle = OUT; g.lineWidth = w + 0.05; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.strokeStyle = fill; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
function boot(g, x, y, tilt) {
  g.save(); g.translate(x, y); g.rotate(tilt || 0);
  g.beginPath(); g.ellipse(0.02, -0.045, 0.105, 0.06, 0, 0, Math.PI * 2);
  g.fillStyle = BOOT; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.025; g.stroke();
  g.restore();
}
function bodyPath(g) {
  g.beginPath();
  g.moveTo(-0.22, -0.13);
  g.bezierCurveTo(-0.3, -0.3, -0.27, -0.62, 0, -0.67);
  g.bezierCurveTo(0.27, -0.62, 0.3, -0.3, 0.22, -0.13);
  g.bezierCurveTo(0.15, -0.055, -0.15, -0.055, -0.22, -0.13);
  g.closePath();
}
function helmet(g, c, lamp, t) {
  // 둥근 헬멧 + 챙
  g.beginPath(); g.moveTo(-0.255, -0.6); g.bezierCurveTo(-0.28, -0.97, 0.28, -0.97, 0.255, -0.6); g.closePath();
  const gr = g.createLinearGradient(-0.2, -0.9, 0.2, -0.6); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, HELM); gr.addColorStop(1, HELM_D);
  g.fillStyle = gr; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.03; g.stroke();
  g.beginPath(); g.moveTo(-0.02, -0.87); g.bezierCurveTo(0.03, -0.8, 0.04, -0.7, 0.03, -0.61); // 가운데 줄 (내 색)
  g.strokeStyle = c.base; g.lineWidth = 0.06; g.lineCap = 'butt'; g.stroke();
  g.beginPath(); g.roundRect(-0.285, -0.63, lamp ? 0.62 : 0.57, 0.065, 0.03);
  g.fillStyle = HELM_D; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.025; g.stroke();
  if (lamp) { // 이마의 등불
    g.beginPath(); g.arc(0.215, -0.735, 0.075, 0, Math.PI * 2); g.fillStyle = '#3b3f52'; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.025; g.stroke();
    g.beginPath(); g.arc(0.225, -0.735, 0.05, 0, Math.PI * 2); g.fillStyle = '#fff6b8'; g.fill();
    const k = 0.85 + Math.sin(t * 7) * 0.05;
    g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(0.24, -0.735, 0, 0.24, -0.735, 0.42 * k); gl.addColorStop(0, 'rgba(255,240,170,.5)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = gl; g.fillRect(-0.3, -1.2, 1.1, 0.95);
    g.globalCompositeOperation = 'source-over';
  }
}

// e: { color, face(1 | -1), mode('idle' | 'walk' | 'air' | 'climb' | 'stun' | 'dead' | 'hang' | 'slip'), phase(걸음), vx, vy, squash(-1 길쭉 ~ 1 납작), blink(0~1), t(시계), away,
//      strain(0~1 버티는 중), pull(줄이 당기는 쪽 -1 | 1 | 0) }
// hang: 줄에 매달림 (두 손으로 위의 줄을 잡고 발이 대롱대롱), slip: 버티다 끌려감 (줄 쪽을 보고 뒤로 기댄 채 미끄러짐)
export function drawExplorer(g, e) {
  const c = shade(e.color), t = e.t || 0;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (e.away) g.globalAlpha = 0.45;
  if (e.mode === 'stun') { stunned(g, c, e, t); g.restore(); return; }
  if (e.mode === 'dead') { g.globalAlpha *= 0.8; stunned(g, shade('#7d8296'), e, t, true); g.restore(); ghost(g, e, t); return; }
  const sq = e.squash || 0;
  g.scale(1 + sq * 0.2, 1 - sq * 0.2);
  if (e.mode === 'climb') { climbing(g, c, e, t); g.restore(); return; }
  const hang = e.mode === 'hang', slip = e.mode === 'slip', hold = !slip && (e.strain || 0) > 0 && (e.mode === 'idle' || e.mode === 'walk');
  const face = (slip || hold) && e.pull ? e.pull : e.face; // 버틸 때는 줄 쪽을 봄
  g.scale(face < 0 ? -1 : 1, 1);
  const walk = e.mode === 'walk', air = e.mode === 'air' || hang, ph = e.phase || 0;
  const bob = walk ? -Math.abs(Math.sin(ph)) * 0.035 : air ? 0 : Math.sin(t * 2.2) * 0.008;
  let lean = walk ? 0.07 : air ? Math.max(-0.12, Math.min(0.12, (e.vy || 0) * -0.008)) : 0;
  if (hang) lean = Math.max(-0.25, Math.min(0.25, -(e.vx || 0) * 0.05 * face)) + Math.sin(t * 2) * 0.03; // 흔들림
  if (slip) lean = -0.32 + Math.sin(t * 30) * 0.03; else if (hold) lean = -0.12 - (e.strain || 0) * 0.12 + Math.sin(t * 25) * 0.01 * (e.strain || 0);
  // 발
  if (hang) { const k = Math.sin(t * 3.1); boot(g, -0.1, 0.05 + k * 0.02, -0.2); boot(g, 0.1, 0.07 - k * 0.02, 0.25); }
  else if (slip) { boot(g, 0.08, 0, -0.25); boot(g, 0.24, -0.01, -0.3); }
  else if (air) { const up = (e.vy || 0) < 0; boot(g, -0.1, up ? -0.02 : 0.03, up ? 0.35 : -0.25); boot(g, 0.1, up ? -0.06 : 0.02, up ? 0.5 : 0.2); }
  else if (walk) { const s = Math.sin(ph), k = Math.cos(ph); boot(g, -0.02 + s * 0.13, -Math.max(0, k) * 0.06, s * 0.2); boot(g, 0.04 - s * 0.13, -Math.max(0, -k) * 0.06, -s * 0.2); }
  else { boot(g, -0.11, 0, 0); boot(g, 0.1, 0, 0); }
  g.translate(0, bob); g.rotate(lean);
  // 배낭 (등 쪽)
  g.beginPath(); g.roundRect(-0.36, -0.52, 0.2, 0.32, 0.07); g.fillStyle = PACK; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.028; g.stroke();
  g.beginPath(); g.roundRect(-0.345, -0.56, 0.17, 0.09, 0.04); g.fillStyle = '#c9a26a'; g.fill(); g.stroke(); // 말아 올린 깔개
  // 뒤쪽 팔
  const sw = walk ? Math.sin(ph) * 0.7 : 0, rising = (e.vy || 0) < 0; // 팔 각도: 0은 앞, 1.57은 아래, -1.57은 위
  arm(g, c.deep, -0.06, -0.37, hang ? -1.75 : (slip || hold) ? -0.15 : air ? (rising ? -2.1 : -2.5) : 1.45 - sw, 0.16);
  // 몸
  bodyPath(g);
  const bg = g.createLinearGradient(-0.2, -0.65, 0.2, -0.1); bg.addColorStop(0, c.lite); bg.addColorStop(0.45, c.base); bg.addColorStop(1, c.dark);
  g.fillStyle = bg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.03; g.stroke();
  g.beginPath(); g.moveTo(-0.245, -0.22); g.quadraticCurveTo(0, -0.17, 0.245, -0.22); g.strokeStyle = c.deep; g.lineWidth = 0.045; g.stroke(); // 허리띠
  g.beginPath(); g.roundRect(-0.045, -0.235, 0.09, 0.07, 0.02); g.fillStyle = '#f0d27a'; g.fill();
  // 얼굴
  g.beginPath(); g.ellipse(0.075, -0.445, 0.172, 0.128, 0, 0, Math.PI * 2); g.fillStyle = SKIN; g.fill(); g.strokeStyle = 'rgba(17,18,29,.55)'; g.lineWidth = 0.018; g.stroke();
  const eh = 0.05 * (1 - (e.blink || 0) * 0.9);
  g.fillStyle = '#1c1a2a';
  g.beginPath(); g.ellipse(0.04, -0.46, 0.031, eh, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(0.158, -0.46, 0.031, eh, 0, 0, Math.PI * 2); g.fill();
  if (eh > 0.02) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0.05, -0.478, 0.012, 0, 7); g.fill(); g.beginPath(); g.arc(0.168, -0.478, 0.012, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,140,140,.45)'; g.beginPath(); g.ellipse(-0.035, -0.4, 0.03, 0.02, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0.215, -0.4, 0.025, 0.02, 0, 0, 7); g.fill();
  g.strokeStyle = '#1c1a2a'; g.lineWidth = 0.018;
  if (air || slip) { g.beginPath(); g.ellipse(0.1, -0.385, 0.022, 0.028, 0, 0, 7); g.fillStyle = '#7a2f3a'; g.fill(); g.stroke(); } // 뛸 때 · 끌려갈 때는 입이 동그래짐
  else if (hold) { g.beginPath(); g.moveTo(0.065, -0.4); g.lineTo(0.135, -0.4); g.stroke(); } // 버틸 때는 입을 꽉 다묾
  else { g.beginPath(); g.arc(0.1, -0.41, 0.035, 0.25, Math.PI - 0.25); g.stroke(); }
  helmet(g, c, true, t);
  // 앞쪽 팔
  arm(g, c.dark, 0.1, -0.36, hang ? -1.4 : (slip || hold) ? 0.05 : air ? (rising ? -1.0 : -0.55) : 1.45 + sw, 0.17);
  g.restore();
}
function arm(g, col, x, y, ang, len) {
  const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
  capsule(g, x, y, x1, y1, 0.085, col);
  g.beginPath(); g.arc(x1, y1, 0.052, 0, Math.PI * 2); g.fillStyle = SKIN; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.022; g.stroke();
}
// 사다리: 뒷모습. 손과 발이 번갈아 움직임
function climbing(g, c, e, t) {
  const s = Math.sin(e.phase || 0), sway = s * 0.02;
  boot(g, -0.14, -0.02 - Math.max(0, s) * 0.09, 0); g.save(); g.scale(-1, 1); boot(g, -0.14, -0.02 - Math.max(0, -s) * 0.09, 0); g.restore();
  g.translate(sway, 0);
  bodyPath(g);
  const bg = g.createLinearGradient(-0.2, -0.65, 0.2, -0.1); bg.addColorStop(0, c.base); bg.addColorStop(1, c.deep);
  g.fillStyle = bg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.03; g.stroke();
  g.beginPath(); g.roundRect(-0.15, -0.53, 0.3, 0.33, 0.08); g.fillStyle = PACK; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.028; g.stroke();
  g.beginPath(); g.roundRect(-0.17, -0.585, 0.34, 0.09, 0.045); g.fillStyle = '#c9a26a'; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-0.15, -0.36); g.lineTo(0.15, -0.36); g.strokeStyle = '#5e3b21'; g.lineWidth = 0.025; g.stroke();
  helmet(g, c, false, t);
  capsule(g, -0.17, -0.42, -0.25, -0.6 - Math.max(0, -s) * 0.12, 0.085, c.dark);
  capsule(g, 0.17, -0.42, 0.25, -0.6 - Math.max(0, s) * 0.12, 0.085, c.dark);
  g.fillStyle = SKIN; g.strokeStyle = OUT; g.lineWidth = 0.022;
  g.beginPath(); g.arc(-0.25, -0.62 - Math.max(0, -s) * 0.12, 0.052, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.arc(0.25, -0.62 - Math.max(0, s) * 0.12, 0.052, 0, 7); g.fill(); g.stroke();
}
// 사망: 몸 위로 작은 혼이 떠서 흔들림
function ghost(g, e, t) {
  const f = e.face < 0 ? -1 : 1, x = -f * 0.05 + Math.sin(t * 1.7) * 0.06, y = -1.05 + Math.sin(t * 2.3) * 0.05;
  g.save(); g.translate(x, y);
  g.beginPath(); g.moveTo(-0.17, 0.12); g.lineTo(-0.17, -0.05); g.arc(0, -0.05, 0.17, Math.PI, 0); g.lineTo(0.17, 0.12);
  for (let i = 0; i < 3; i++) { const x0 = 0.17 - i * 0.113; g.quadraticCurveTo(x0 - 0.028, 0.06 + Math.sin(t * 6 + i) * 0.02, x0 - 0.057, 0.12); g.quadraticCurveTo(x0 - 0.085, 0.18, x0 - 0.113, 0.12); }
  g.closePath(); g.fillStyle = 'rgba(235,244,255,.78)'; g.fill(); g.strokeStyle = 'rgba(160,180,220,.6)'; g.lineWidth = 0.02; g.stroke();
  g.fillStyle = '#2a2f45'; for (const ex of [-0.06, 0.06]) { g.beginPath(); g.ellipse(ex, -0.05, 0.025, 0.035, 0, 0, 7); g.fill(); }
  g.restore();
}
// 기절: 벌렁 누워서 눈이 뱅글, 머리 위로 별이 돎 (dead: 별 없이 등불이 꺼진 채)
function stunned(g, c, e, t, dead) {
  const f = e.face < 0 ? -1 : 1;
  g.save();
  g.scale(f, 1); g.translate(0.45, -0.25); g.rotate(-Math.PI / 2); g.scale(0.94, 1.06);
  boot(g, -0.11, 0, -0.5); boot(g, 0.12, 0.01, 0.4);
  g.beginPath(); g.roundRect(-0.36, -0.52, 0.2, 0.32, 0.07); g.fillStyle = PACK; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.028; g.stroke();
  bodyPath(g);
  const bg = g.createLinearGradient(-0.2, -0.65, 0.2, -0.1); bg.addColorStop(0, c.lite); bg.addColorStop(0.45, c.base); bg.addColorStop(1, c.dark);
  g.fillStyle = bg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.03; g.stroke();
  g.beginPath(); g.ellipse(0.075, -0.445, 0.172, 0.128, 0, 0, Math.PI * 2); g.fillStyle = SKIN; g.fill(); g.strokeStyle = 'rgba(17,18,29,.55)'; g.lineWidth = 0.018; g.stroke();
  g.strokeStyle = '#1c1a2a'; g.lineWidth = 0.022;
  for (const ex of [0.04, 0.158]) { g.beginPath(); g.moveTo(ex - 0.03, -0.49); g.lineTo(ex + 0.03, -0.43); g.moveTo(ex + 0.03, -0.49); g.lineTo(ex - 0.03, -0.43); g.stroke(); }
  g.beginPath(); g.ellipse(0.1, -0.375, 0.03, 0.02, 0, 0, 7); g.stroke();
  helmet(g, c, !dead, t);
  arm(g, c.dark, 0.1, -0.36, 0.2, 0.17);
  g.restore();
  if (dead) return;
  // 별
  for (let i = 0; i < 3; i++) {
    const a = t * 3.2 + i * 2.094, sx = -f * 0.28 + Math.cos(a) * 0.3, sy = -0.72 + Math.sin(a) * 0.09, back = Math.sin(a) < 0;
    star(g, sx, sy, back ? 0.05 : 0.07, back ? 'rgba(255,220,90,.55)' : '#ffe066');
  }
}
export function star(g, x, y, r, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = fill; g.fill();
}
