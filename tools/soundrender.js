// 소리를 미리 그려 보기 (8단계 소리 검사 도구). 스피커 없이 소리를 파일로 만들어 크기 · 찢어짐 · 조용함을 재요.
//
//   node tools/soundrender.js <장면 파일.mjs> [내보낼 이름]
//
// 장면 파일은 브라우저에서 돌아가는 모듈이에요:
//   export const dur = 6;                    // 몇 초를 그릴지
//   export default async function (C, at) {  // C = public/js/sound/core.js, at(t) = 가짜 시계를 t초로
//     const { fx } = await import('/js/sound/effects.js');
//     at(0.5); fx.jump({ x: 10, y: 5 });
//   }
// 결과: 내보낼 이름.wav (16비트 스테레오), .png (소리 그림: 위는 크기, 아래는 높낮이), 화면에 수치
//   peak (가장 큰 값, 1이면 찢어짐), rms (평균 크기, dB), clip (0.99를 넘은 점 수), nan, 조용한 끝 길이
// Playwright가 있어야 해요 (이 컴퓨터에는 미리 깔려 있음). 소리 파일은 저장소에 넣지 않아요.
const http = require('http'), fs = require('fs'), path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright')); }

const PUB = path.join(__dirname, '..', 'public');
const scn = process.argv[2], out = process.argv[3] || '/tmp/sound-render';
if (!scn) { console.log('쓰는 법: node tools/soundrender.js <장면.mjs> [내보낼 이름]'); process.exit(1); }
const SR = 48000;

function serve() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let f = p === '/__scene.mjs' ? path.resolve(scn) : path.normalize(path.join(PUB, p));
      if (p === '/' || p === '/__blank') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>render</title>'); }
      if (p === '/sim.js' || p === '/light.js' || p === '/rope.js') f = path.join(__dirname, '..', p);
      fs.readFile(f, (err, buf) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); res.end(buf); });
    });
    s.listen(0, () => ok(s));
  });
}
function wav(chs, file) {
  const n = chs[0].length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(chs[c][i] * 32767))), 44 + i * 4 + c * 2);
  fs.writeFileSync(file, b);
}
(async () => {
  const srv = await serve(), port = srv.address().port;
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), pg = await br.newPage({ viewport: { width: 1200, height: 520 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); else console.log('  (화면) ' + m.text()); });
  await pg.goto(`http://localhost:${port}/__blank`);
  const r = await pg.evaluate(async (SR) => {
    const C = await import('/js/sound/core.js'), S = await import('/__scene.mjs');
    const dur = S.dur || 4, oc = new OfflineAudioContext(2, Math.ceil(SR * dur), SR);
    C.init(oc); C.setClock(0);
    const t0 = performance.now();
    await S.default(C, (t) => C.setClock(t));
    const schedMs = performance.now() - t0, t1 = performance.now();
    const buf = await oc.startRendering(); const renderMs = performance.now() - t1;
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    let peak = 0, sum = 0, clip = 0, nan = 0, lastLoud = 0;
    for (let i = 0; i < L.length; i++) { const a = L[i], b = R[i]; if (a !== a || b !== b) { nan++; continue; } const m = Math.max(Math.abs(a), Math.abs(b)); peak = Math.max(peak, m); if (m > 0.99) clip++; if (m > 0.003) lastLoud = i; sum += a * a + b * b; }
    const rms = Math.sqrt(sum / (L.length * 2));
    // 소리 그림: 위 1/4은 50ms마다 크기, 아래는 높낮이(로그 눈금 40Hz~16kHz)
    const W = 1200, H = 520, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
    const N = 2048, hop = Math.max(64, Math.floor(L.length / W)), top = 110;
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const re = new Float32Array(N), im = new Float32Array(N);
    function fft() { for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
      for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < N; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } } }
    const img = g.createImageData(W, H - top);
    for (let x = 0; x < W; x++) {
      const s0 = Math.floor(x * L.length / W);
      for (let i = 0; i < N; i++) { const k = s0 + i - N / 2; re[i] = k >= 0 && k < L.length ? (L[k] + R[k]) * 0.5 * win[i] : 0; im[i] = 0; }
      fft();
      for (let y = 0; y < H - top; y++) {
        const fr = 40 * Math.pow(16000 / 40, 1 - y / (H - top)), bin = Math.min(N / 2 - 1, Math.round(fr / SR * N));
        const m = Math.hypot(re[bin], im[bin]) / (N / 4), db = 20 * Math.log10(m + 1e-9), v = Math.max(0, Math.min(1, (db + 84) / 78)); // 0dB = 가장 큰 사인파
        const o = (y * W + x) * 4; img.data[o] = 255 * Math.min(1, v * 1.8); img.data[o + 1] = 255 * Math.max(0, v * 1.6 - 0.5); img.data[o + 2] = 255 * Math.max(0, Math.min(1, v < 0.4 ? v * 2 : 1.6 - v * 1.6)) * 0.8 + v * 40; img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, top);
    g.strokeStyle = '#7cf'; g.beginPath();
    for (let x = 0; x < W; x++) { const s0 = Math.floor(x * L.length / W), s1 = Math.floor((x + 1) * L.length / W); let pk = 0; for (let i = s0; i < s1; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); const y = top - 4 - pk * (top - 10); x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke(); g.fillStyle = '#fff'; g.font = '12px monospace';
    for (let s = 0; s < dur; s += dur > 20 ? 5 : 1) { const x = s / dur * W; g.fillRect(x, top, 1, 6); g.fillText(s + 's', x + 2, top + 16); }
    for (const f of [100, 1000, 10000]) { const y = top + (1 - Math.log(f / 40) / Math.log(16000 / 40)) * (H - top); g.fillRect(W - 8, y, 8, 1); g.fillText(f >= 1000 ? f / 1000 + 'k' : f, W - 40, y - 2); }
    return { peak, rmsDb: 20 * Math.log10(rms + 1e-9), clip, nan, tailSilence: (L.length - lastLoud) / SR, dur, schedMs, renderMs, png: cv.toDataURL('image/png'), L: Array.from(L), R: Array.from(R) };
  }, SR);
  wav([r.L, r.R], out + '.wav'); fs.writeFileSync(out + '.png', Buffer.from(r.png.split(',')[1], 'base64'));
  console.log(JSON.stringify({ peak: +r.peak.toFixed(3), rmsDb: +r.rmsDb.toFixed(1), clip: r.clip, nan: r.nan, tailSilence: +r.tailSilence.toFixed(2), dur: r.dur, schedMs: Math.round(r.schedMs), renderMs: Math.round(r.renderMs), errors: errs }));
  console.log(`  → ${out}.wav · ${out}.png`);
  await br.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
