// 동굴 탐험대 규칙 · 물리. 서버(server.js), 시험 도구(tools/), 큰 화면(public/host.html)이 같이 써요.
// 여기에는 통신이 없고 계산만 있어요. 동굴(world) 하나에 탐험가(player)들이 있고, step()을 부르면 1/120초씩 흘러가요.
// 좌표: x는 오른쪽, y는 아래쪽(깊이). 한 칸은 가로세로 1m. 탐험가의 (x, y)는 발바닥 가운데. 거리는 m, 시간은 초.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CaveSim = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- 숫자 (해 보면서 여기만 고치면 돼요. 큰 화면의 '조작감 조절'로 켜 둔 채 바꿔 볼 수도 있어요) ----------
  const DEFAULTS = {
    H: 1 / 120,        // 계산 간격 (초당 120번. 누른 점프가 늦게 먹히지 않게 범퍼 파티처럼 촘촘하게)
    BODY_W: 0.6,       // 몸 너비
    BODY_H: 0.9,       // 키
    WALK: 5,           // 걷는 속도 (m/s)
    ACC: 60,           // 땅에서 빨라지는 정도
    DEC: 70,           // 스틱을 놓았을 때 멈추는 정도
    TURN: 110,         // 반대쪽으로 꺾을 때
    AIR_ACC: 45,       // 공중에서 방향을 바꾸는 정도
    AIR_DEC: 8,        // 공중에서 스틱을 놓았을 때 느려지는 정도 (작을수록 가던 대로 날아감)
    JUMP_H: 1.6,       // 점프 높이. 1m 턱은 넘고 2m 턱은 못 넘는 값
    JUMP_T: 0.32,      // 꼭대기까지 올라가는 시간
    FALL_G: 40,        // 내려올 때의 중력 (올라갈 때보다 조금 세서 붕 뜨는 느낌이 없음)
    VY_MAX: 20,        // 떨어지는 속도 한도
    COYOTE: 0.15,      // 늦게 눌러도 뛴다: 발판을 벗어난 뒤 이 시간 안에 누르면 점프
    BUFFER: 0.15,      // 미리 눌러도 뛴다: 착지 전 이 시간 안에 누른 점프는 착지하자마자 나감
    LEDGE: 0.3,        // 모서리에 닿으면 올라선다: 턱 윗면에 이만큼 못 미쳐도 올려 줌
    NUDGE: 0.25,       // 뛰어오르다 머리가 모서리에 이만큼 걸리면 옆으로 비켜 줌
    CLIMB: 3,          // 사다리 오르내리는 속도
    LADDER_JUMP: 0.85, // 사다리에서 뛸 때의 점프 세기 (땅에서의 비율)
    LADDER_SNAP: 8,    // 사다리 가운데로 붙는 빠르기
    REGRAB: 0.3,       // 사다리에서 뛴 뒤 다시 잡을 수 있을 때까지
    SAFE_FALL: 4,      // 이 높이까지는 떨어져도 괜찮음. 넘으면 기절 (딛고 있던 곳과 떨어진 곳의 높이 차로 잼)
    STUN: 8,           // 기절이 저절로 풀리는 시간
    REVIVE: 2,         // 동료가 옆에 이만큼 서 있으면 일어남
    REVIVE_R: 1.0,     // 일으켜 줄 수 있는 거리
    DEAD: 0.2,         // 스틱을 이만큼은 밀어야 먹힘
    FULL: 0.75,        // 이만큼 밀면 최고 속도 (그 사이는 천천히 걷기)
    UPDOWN: 0.5,       // 사다리를 잡으려면 위아래로 이만큼
    DROP_HOLD: 0.12,   // 발판에서 내려가려면 스틱을 아래로 이만큼 누르고 있기
    DROP_T: 0.25,      // 그 뒤 이 시간 동안 딛고 있던 발판을 통과 (바로 아래 발판에는 다시 섬)
  };
  const P = Object.assign({}, DEFAULTS);
  // 큰 화면에서 켜 둔 채 바꿔 볼 수 있는 값: [가장 작게, 가장 크게, 한 칸]
  const TUNE = {
    WALK: [3, 8, 0.1], JUMP_H: [1.1, 1.9, 0.05], JUMP_T: [0.2, 0.5, 0.01], FALL_G: [20, 70, 1],
    COYOTE: [0, 0.3, 0.01], BUFFER: [0, 0.3, 0.01], LEDGE: [0, 0.45, 0.05], AIR_ACC: [10, 80, 1], CLIMB: [2, 5, 0.1],
  };
  // 위 숫자에서 따라 나오는 값
  const D = { G_UP: 0, JUMP_V: 0, HW: 0, HT: 0 };
  function derive() {
    D.G_UP = 2 * P.JUMP_H / (P.JUMP_T * P.JUMP_T); // 올라갈 때의 중력
    D.JUMP_V = D.G_UP * P.JUMP_T;                  // 뛰는 순간의 속도
    D.HW = P.BODY_W / 2; D.HT = P.BODY_H;
  }
  derive();
  function tune(key, value) {
    const r = TUNE[key]; if (!r || !isFinite(value)) return false;
    P[key] = Math.max(r[0], Math.min(r[1], Number(value))); derive(); return true;
  }
  function tuneReset() { for (const k of Object.keys(TUNE)) P[k] = DEFAULTS[k]; derive(); }
  // 숫자로 본 점프: 높이, 떠 있는 시간, 스틱을 끝까지 밀었을 때 가는 거리
  function jumpInfo() {
    const down = Math.sqrt(2 * P.JUMP_H / P.FALL_G);
    return { height: P.JUMP_H, time: P.JUMP_T + down, dist: (P.JUMP_T + down) * P.WALK };
  }

  const EPS = 1e-7;
  const T = { AIR: 0, ROCK: 1, LADDER: 2, PLANK: 3 };

  // ---------- 동굴 ----------
  // 글자 지도(testcave.js 맨 위 설명)를 읽어 칸 배열로 바꿈
  function parseCave(src) {
    const rows = src.rows, h = rows.length, w = rows[0].length;
    const tiles = new Uint8Array(w * h), spawns = [], flags = [], signs = [];
    for (let y = 0; y < h; y++) {
      if (rows[y].length !== w) throw new Error('동굴 지도의 ' + y + '번째 줄 길이가 달라요');
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch === '#') tiles[y * w + x] = T.ROCK;
        else if (ch === 'H') tiles[y * w + x] = T.LADDER;
        else if (ch === '=') tiles[y * w + x] = T.PLANK;
        else if (ch === 'S') spawns.push({ x: x + 0.5, y: y + 1 });
        else if (ch === 'F') flags.push({ x: x + 0.5, y: y + 1 });
        else if (ch >= 'a' && ch <= 'z') signs.push({ x: x + 0.5, y: y + 0.5, text: (src.signs && src.signs[ch]) || '' });
      }
    }
    if (!spawns.length) spawns.push({ x: 1.5, y: 2 });
    return { name: src.name || '', w, h, tiles, spawns, flags, signs };
  }
  // 동굴 밖은 전부 바위로 침
  function tileAt(c, x, y) { return x < 0 || y < 0 || x >= c.w || y >= c.h ? T.ROCK : c.tiles[y * c.w + x]; }
  function solid(c, x, y) { return tileAt(c, x, y) === T.ROCK; }
  // 위에서 내려올 때만 딛는 것: 발판, 사다리 꼭대기
  function thin(c, x, y) { const t = tileAt(c, x, y); return t === T.PLANK || (t === T.LADDER && tileAt(c, x, y - 1) !== T.LADDER); }
  // (x, y) 칸의 윗면을 딛을 수 있는지. skip: 지금 통과하는 중인 발판 줄 (없으면 -1). 그 줄의 발판만 지나가고 아래 발판에는 다시 섬
  function stand(c, x, y, skip) { return solid(c, x, y) || (y !== skip && thin(c, x, y)); }
  // 몸이 (x, y)에 있을 때 바위와 겹치지 않는지
  function fits(c, x, y) {
    const c0 = Math.floor(x - D.HW + EPS), c1 = Math.floor(x + D.HW - EPS), r0 = Math.floor(y - D.HT + EPS), r1 = Math.floor(y - EPS);
    for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) if (solid(c, q, r)) return false;
    return true;
  }

  function createWorld(caveSrc) { return { cave: parseCave(caveSrc), t: 0, players: [], ev: [] }; }

  // ---------- 탐험가 ----------
  function addPlayer(w, id) {
    const used = new Set(w.players.map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const p = {
      id, slot,
      x: 0, y: 0, vx: 0, vy: 0, face: 1,
      ground: false,   // 딛고 서 있음
      climb: false,    // 사다리에 매달려 있음
      lcx: 0,          // 잡고 있는 사다리가 있는 칸
      stun: 0,         // 기절이 풀리기까지 남은 시간 (0이면 멀쩡함)
      revive: 0,       // 동료가 일으켜 주는 중 (0 → REVIVE)
      coyote: 0, buf: 0, regrab: 0, dropT: 0, dropRow: -1, downHold: 0,
      fallFrom: 0,     // 마지막으로 딛고 있던 높이 (낙하 높이를 재는 기준)
      ix: 0, iy: 0,    // 스틱 (-1 ~ 1, 위가 -)
      away: false,     // 폰이 끊김: 조작이 안 먹힘
      running: false, done: false, runT: 0, best: 0, noRun: false, // 시험 코스 시간 재기
    };
    w.players.push(p);
    respawn(w, p);
    return p;
  }
  function removePlayer(w, id) { const i = w.players.findIndex((p) => p.id === id); if (i >= 0) w.players.splice(i, 1); }
  function getPlayer(w, id) { for (const p of w.players) if (p.id === id) return p; return null; }
  // 출발 자리로
  function respawn(w, p) {
    const s = w.cave.spawns[p.slot % w.cave.spawns.length];
    p.x = s.x; p.y = s.y; p.vx = p.vy = 0; p.face = 1;
    p.ground = true; p.climb = false; p.stun = 0; p.revive = 0;
    p.coyote = p.buf = p.regrab = p.dropT = p.downHold = 0; p.fallFrom = p.y;
    p.running = false; p.done = false; p.runT = 0; p.noRun = false;
    w.ev.push({ k: 'spawn', id: p.id });
  }
  // 시험용: 원하는 자리에 옮겨 놓기 (몸이 바위에 끼는 자리면 안 옮김).
  // 옮긴 뒤에는 처음 자리로 돌아가기 전까지 코스 시간을 재지 않음
  function place(w, p, x, y) {
    if (!isFinite(x) || !isFinite(y) || !fits(w.cave, x, y)) return false;
    p.x = x; p.y = y; p.vx = p.vy = 0;
    p.ground = false; p.climb = false; p.stun = 0; p.revive = 0;
    p.coyote = p.buf = p.regrab = p.dropT = p.downHold = 0; p.fallFrom = p.y;
    p.running = false; p.done = false; p.runT = 0; p.noRun = true;
    w.ev.push({ k: 'spawn', id: p.id });
    return true;
  }
  function setInput(p, ix, iy) {
    p.ix = isFinite(ix) ? Math.max(-1, Math.min(1, ix)) : 0;
    p.iy = isFinite(iy) ? Math.max(-1, Math.min(1, iy)) : 0;
  }
  // 점프 버튼을 누른 순간. 바로 못 뛰어도 BUFFER 동안 기억해 둠
  function pressJump(p) { if (!(p.stun > 0) && !p.away) p.buf = P.BUFFER; }

  const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
  // 스틱 좌우: DEAD까지는 0, FULL부터는 1
  function axis(v) {
    const a = Math.abs(v); if (a <= P.DEAD) return 0;
    const k = Math.min(1, (a - P.DEAD) / (P.FULL - P.DEAD)); return v > 0 ? k : -k;
  }

  // 발밑을 딛고 있는지 (바닥은 늘 칸의 윗변, 곧 y가 정수인 곳)
  function support(c, p) {
    const r = Math.round(p.y); if (Math.abs(p.y - r) > 1e-6) return false;
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS), skip = p.dropT > 0 ? p.dropRow : -1;
    for (let x = c0; x <= c1; x++) if (stand(c, x, r, skip)) return true;
    return false;
  }
  // 발밑이 발판 · 사다리 꼭대기뿐인지 (바위를 같이 딛고 있으면 내려갈 수 없음)
  function onlyThin(c, p) {
    const r = Math.round(p.y), c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS);
    let any = false;
    for (let x = c0; x <= c1; x++) { if (solid(c, x, r)) return false; if (thin(c, x, r)) any = true; }
    return any;
  }
  // 손이 닿는 사다리: 몸 가운데 높이에서 좌우 0.25m 안. 없으면 -1
  function ladderNear(c, p) {
    const r = Math.floor(p.y - D.HT / 2); let best = -1, bd = 9;
    for (const x of [Math.floor(p.x), Math.floor(p.x - 0.25), Math.floor(p.x + 0.25)]) {
      if (tileAt(c, x, r) !== T.LADDER) continue;
      const d = Math.abs(x + 0.5 - p.x); if (d < bd) { bd = d; best = x; }
    }
    return best;
  }
  // 딛고 선 사다리 꼭대기 (아래로 내려갈 때)
  function ladderUnder(c, p) {
    const r = Math.round(p.y); let best = -1, bd = 9;
    for (const x of [Math.floor(p.x), Math.floor(p.x - 0.2), Math.floor(p.x + 0.2)]) {
      if (tileAt(c, x, r) !== T.LADDER) continue;
      const d = Math.abs(x + 0.5 - p.x); if (d < bd) { bd = d; best = x; }
    }
    return best;
  }
  // 지금 잡고 있는 사다리의 맨 위 칸과 맨 아래 칸
  function ladderSpan(c, cx, y) {
    // 손(몸 가운데) → 발 → 발 바로 밑(꼭대기에 서서 막 잡았을 때) 순서로 찾음
    let r = Math.floor(y - D.HT / 2);
    if (tileAt(c, cx, r) !== T.LADDER) r = Math.floor(y - EPS);
    if (tileAt(c, cx, r) !== T.LADDER) r = Math.floor(y + EPS);
    if (tileAt(c, cx, r) !== T.LADDER) return null;
    let top = r, bot = r;
    while (tileAt(c, cx, top - 1) === T.LADDER) top--;
    while (tileAt(c, cx, bot + 1) === T.LADDER) bot++;
    return { top, bot };
  }

  function land(w, p) {
    const drop = p.y - p.fallFrom, v = p.vy;
    p.ground = true; p.vy = 0; p.coyote = 0; p.fallFrom = p.y;
    if (drop > P.SAFE_FALL + 0.01 && !(p.stun > 0)) {
      p.stun = P.STUN; p.revive = 0; p.buf = 0; p.vx *= 0.3;
      w.ev.push({ k: 'stun', id: p.id, drop: Math.round(drop * 10) / 10 });
    } else w.ev.push({ k: 'land', id: p.id, v: Math.round(v * 10) / 10 });
  }
  function wake(w, p, by) { p.stun = 0; p.revive = 0; w.ev.push({ k: 'wake', id: p.id, by: by || 0 }); }

  // 옆으로 움직이기. 벽에 막히면 멈추고, 턱 윗면에 조금 못 미친 채 밀고 있으면 올려 줌
  function moveX(w, p, dx, push) {
    if (!dx) return;
    const c = w.cave, dir = dx > 0 ? 1 : -1, nx = p.x + dx;
    const col = Math.floor(dir > 0 ? nx + D.HW - EPS : nx - D.HW + EPS);
    const was = Math.floor(dir > 0 ? p.x + D.HW - EPS : p.x - D.HW + EPS);
    if (col === was) { p.x = nx; return; } // 새 칸에 들어가지 않음
    const r0 = Math.floor(p.y - D.HT + EPS), r1 = Math.floor(p.y - EPS);
    let hit = false, lowOnly = true;
    for (let r = r0; r <= r1; r++) if (solid(c, col, r)) { hit = true; if (r !== r1) lowOnly = false; }
    if (!hit) { p.x = nx; return; }
    const wallX = dir > 0 ? col - D.HW : col + 1 + D.HW; // 벽에 딱 붙은 자리
    if (!p.ground && lowOnly && push * dir > 0 && p.vy >= -1 && p.y - r1 <= P.LEDGE + EPS) {
      const up = wallX + dir * 0.1; // 턱 위로 한 뼘 올라선 자리
      if (!solid(c, col, r1 - 1) && fits(c, wallX, r1) && fits(c, up, r1)) {
        p.x = up; p.y = r1; land(w, p);
        w.ev.push({ k: 'ledge', id: p.id });
        return;
      }
    }
    p.x = wallX; p.vx = 0;
  }
  // 위아래로 움직이기 (한 번에 한 칸보다 적게 움직임)
  function moveY(w, p, dy) {
    const c = w.cave;
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS);
    if (dy > 0) {
      const ny = p.y + dy, rOld = Math.floor(p.y - EPS), rNew = Math.floor(ny - EPS), skip = p.dropT > 0 ? p.dropRow : -1;
      for (let r = rOld + 1; r <= rNew; r++) for (let x = c0; x <= c1; x++) if (stand(c, x, r, skip)) { p.y = r; land(w, p); return; }
      p.y = ny;
    } else if (dy < 0) {
      const ny = p.y + dy, hOld = Math.floor(p.y - D.HT + EPS), hNew = Math.floor(ny - D.HT + EPS);
      if (hNew < hOld) { // 머리가 윗칸으로 들어감
        let L = -1, R = -1;
        for (let x = c0; x <= c1; x++) if (solid(c, x, hNew)) { if (L < 0) L = x; R = x; }
        if (L >= 0) {
          // 모서리에 조금 걸렸으면 옆으로 비켜 주고 계속 올라감
          const toR = R + 1 - (p.x - D.HW), toL = p.x + D.HW - L;
          const tries = toR <= toL ? [toR, -toL] : [-toL, toR];
          for (const s of tries) {
            if (Math.abs(s) > P.NUDGE) continue;
            const x2 = p.x + s + (s > 0 ? EPS : -EPS) * 10;
            if (fits(c, x2, ny)) { p.x = x2; p.y = ny; return; }
          }
          p.y = hOld + D.HT; p.vy = 0;
          w.ev.push({ k: 'bump', id: p.id });
          return;
        }
      }
      p.y = ny;
    }
  }

  function grab(w, p, cx) {
    p.climb = true; p.lcx = cx; p.ground = false; p.vx = 0; p.vy = 0; p.coyote = 0; p.fallFrom = p.y;
    w.ev.push({ k: 'grab', id: p.id });
  }

  // 걷기 · 점프 · 떨어지기 (기절해 있을 때도 여기서 떨어지고 미끄러짐)
  function stepFree(w, p, h, ix, iy) {
    const c = w.cave, out = p.stun > 0, mx = out ? 0 : axis(ix);
    if (p.ground && !support(c, p)) { p.ground = false; p.coyote = out ? 0 : P.COYOTE; }
    if (p.ground) p.fallFrom = p.y; else if (p.coyote > 0) p.coyote -= h;

    if (!out) {
      // 사다리 잡기 · 발판에서 내려가기
      if (p.regrab <= 0) {
        if (iy < -P.UPDOWN) { const lx = ladderNear(c, p); if (lx >= 0) { grab(w, p, lx); return stepClimb(w, p, h, ix, iy); } }
        else if (iy > P.UPDOWN) {
          if (p.ground) { const lx = ladderUnder(c, p); if (lx >= 0) { grab(w, p, lx); return stepClimb(w, p, h, ix, iy); } }
          else { const lx = ladderNear(c, p); if (lx >= 0) { grab(w, p, lx); return stepClimb(w, p, h, ix, iy); } }
        }
      }
      if (p.ground && iy > 0.7 && Math.abs(ix) < 0.5 && onlyThin(c, p)) {
        p.downHold += h;
        if (p.downHold >= P.DROP_HOLD) { p.dropT = P.DROP_T; p.dropRow = Math.round(p.y); p.ground = false; p.coyote = 0; p.downHold = 0; w.ev.push({ k: 'drop', id: p.id }); }
      } else p.downHold = 0;
    }

    // 좌우
    const target = mx * P.WALK;
    let a;
    if (p.ground) a = mx === 0 ? P.DEC : (target * p.vx < 0 ? P.TURN : P.ACC);
    else a = mx === 0 ? P.AIR_DEC : P.AIR_ACC;
    p.vx = approach(p.vx, target, a * h);
    if (mx) p.face = mx > 0 ? 1 : -1;

    // 점프: 딛고 있거나, 발판을 벗어난 지 얼마 안 됐으면
    if (p.buf > 0 && (p.ground || p.coyote > 0)) {
      p.vy = -D.JUMP_V; p.ground = false; p.coyote = 0; p.buf = 0;
      w.ev.push({ k: 'jump', id: p.id });
    }

    let dy = 0;
    if (!p.ground) {
      const g = p.vy < 0 ? D.G_UP : P.FALL_G;
      dy = p.vy * h + 0.5 * g * h * h;
      p.vy = Math.min(P.VY_MAX, p.vy + g * h);
    } else p.vy = 0;

    moveX(w, p, p.vx * h, mx);
    if (!p.ground) moveY(w, p, dy);
  }

  // 사다리
  function stepClimb(w, p, h, ix, iy) {
    const c = w.cave, cx = p.lcx, mx = axis(ix);
    const span = ladderSpan(c, cx, p.y);
    if (!span) { p.climb = false; return; } // (사다리가 없어짐)
    p.fallFrom = p.y;
    // 점프 버튼: 스틱 쪽으로 뛰어내림. 스틱을 아래로만 하고 있으면 그냥 놓음
    if (p.buf > 0) {
      p.buf = 0; p.climb = false; p.regrab = P.REGRAB;
      if (iy > P.UPDOWN && !mx) p.vy = 0;
      else { p.vy = -D.JUMP_V * P.LADDER_JUMP; p.vx = mx * P.WALK; w.ev.push({ k: 'jump', id: p.id }); }
      if (mx) p.face = mx > 0 ? 1 : -1;
      return;
    }
    // 옆으로 세게 밀면: 바로 옆에 디딜 바닥이 있을 때만 내려섬 (없으면 매달린 채로. 떨어지려면 점프)
    if (Math.abs(ix) > 0.6 && Math.abs(ix) > Math.abs(iy)) {
      const dir = ix > 0 ? 1 : -1, nx = cx + dir;
      const below = Math.ceil(p.y - 1e-6), above = below - 1; // 발보다 아래 · 위에 있는 바닥 높이
      let to = -1;
      if (below - p.y <= 0.4 && stand(c, nx, below, -1) && !solid(c, nx, below - 1)) to = below;
      else if (p.y - above <= P.LEDGE && stand(c, nx, above, -1) && !solid(c, nx, above - 1) && fits(c, p.x, above)) to = above;
      if (to >= 0) {
        if (to < p.y) p.y = to;
        p.climb = false; p.regrab = P.REGRAB; p.vx = dir * P.WALK * 0.7; p.vy = 0; p.face = dir;
        return;
      }
    }
    // 사다리 가운데로 붙으면서 오르내림
    p.x = approach(p.x, cx + 0.5, P.LADDER_SNAP * h);
    const a = Math.abs(iy), my = a <= 0.25 ? 0 : Math.min(1, (a - 0.25) / 0.45) * (iy > 0 ? 1 : -1);
    p.vx = 0; p.vy = my * P.CLIMB;
    if (!my) return;
    if (Math.abs(p.x - (cx + 0.5)) > 0.2 + EPS) { p.vy = 0; return; } // 몸이 사다리 칸 안에 들어온 뒤에 오르내림 (옆 칸 바위에 끼지 않게)
    const c0 = Math.floor(p.x - D.HW + EPS), c1 = Math.floor(p.x + D.HW - EPS);
    let ny = p.y + p.vy * h;
    if (my < 0) {
      if (ny <= span.top) { // 꼭대기: 사다리 위에 올라섬
        if (fits(c, p.x, span.top)) {
          p.y = span.top; p.climb = false; p.ground = true; p.vy = 0; p.fallFrom = p.y;
          w.ev.push({ k: 'top', id: p.id });
          return;
        }
      }
      const hr = Math.floor(ny - D.HT + EPS); // 머리가 천장에 닿으면 멈춤
      for (let x = c0; x <= c1; x++) if (solid(c, x, hr)) { ny = hr + 1 + D.HT; p.vy = 0; break; }
      p.y = Math.min(p.y, ny);
    } else {
      const rOld = Math.floor(p.y - EPS), rNew = Math.floor(ny - EPS);
      for (let r = rOld + 1; r <= rNew; r++) for (let x = c0; x <= c1; x++) if (solid(c, x, r)) { // 바닥에 닿음
        p.y = r; p.climb = false; p.ground = true; p.vy = 0; p.fallFrom = p.y;
        return;
      }
      const end = span.bot + 1 + D.HT / 2 - 0.02; // 맨 아래 가로대에 손이 걸리는 데까지
      if (ny > end) { ny = Math.max(p.y, end); p.vy = 0; }
      p.y = ny;
    }
  }

  function stepPlayer(w, p, h) {
    if (p.buf > 0) p.buf -= h;
    if (p.regrab > 0) p.regrab -= h;
    if (p.dropT > 0) p.dropT -= h;
    const ix = p.away ? 0 : p.ix, iy = p.away ? 0 : p.iy;
    if (p.stun > 0) {
      p.climb = false;
      p.stun -= h;
      if (p.stun <= 0) wake(w, p, 0);
    } else if (!p.running && !p.done && !p.noRun && (axis(ix) || Math.abs(iy) > P.UPDOWN || p.buf > 0)) p.running = true; // 처음 움직인 순간부터 시간을 잼
    if (p.running && !p.done) p.runT += h;
    if (p.climb) stepClimb(w, p, h, ix, iy);
    else stepFree(w, p, h, ix, iy);
  }

  // ---------- 한 번 계산 ----------
  function step(w) {
    const h = P.H, c = w.cave;
    w.t += h;
    for (const p of w.players) stepPlayer(w, p, h);
    // 일으키기: 멀쩡한 동료가 옆에 서 있으면 차오르고, 떠나면 천천히 줄어듦
    for (const p of w.players) {
      if (!(p.stun > 0)) continue;
      let by = 0;
      for (const q of w.players) if (q !== p && !(q.stun > 0) && !q.away && Math.abs(q.x - p.x) <= P.REVIVE_R && Math.abs(q.y - p.y) <= 1) { by = q.id; break; }
      if (by) { p.revive += h; if (p.revive >= P.REVIVE) wake(w, p, by); }
      else p.revive = Math.max(0, p.revive - h);
    }
    // 도착 깃발
    for (const f of c.flags) for (const p of w.players) {
      if (p.done || !p.running || p.stun > 0) continue;
      if (Math.abs(p.x - f.x) < 0.9 && p.y > f.y - 1.6 && p.y < f.y + 0.5) {
        p.done = true; p.running = false;
        if (!p.best || p.runT < p.best) p.best = p.runT;
        w.ev.push({ k: 'flag', id: p.id, t: Math.round(p.runT * 100) / 100 });
      }
    }
  }

  // 화면에 보낼 모습. 탐험가 한 명: [id, x, y, vx, vy, 상태, 기절 남은 시간, 일으키기 0~1]
  // 상태(더한 값): 1 딛고 섬, 2 사다리, 4 기절, 8 오른쪽을 봄, 16 폰 끊김, 32 도착함
  const r3 = (v) => Math.round(v * 1000) / 1000;
  function snapshot(w) {
    return w.players.map((p) => [p.id, r3(p.x), r3(p.y), r3(p.vx), r3(p.vy),
      (p.ground ? 1 : 0) | (p.climb ? 2 : 0) | (p.stun > 0 ? 4 : 0) | (p.face > 0 ? 8 : 0) | (p.away ? 16 : 0) | (p.done ? 32 : 0),
      p.stun > 0 ? Math.round(p.stun * 10) / 10 : 0, p.stun > 0 ? Math.round(p.revive / P.REVIVE * 100) / 100 : 0]);
  }

  return { P, D, DEFAULTS, TUNE, T, tune, tuneReset, jumpInfo, parseCave, tileAt, solid, thin, stand, fits, support, createWorld, addPlayer, removePlayer, getPlayer, respawn, place, setInput, pressJump, step, snapshot };
});
