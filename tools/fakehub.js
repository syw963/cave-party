// 시험용 가짜 허브: 계정 기록을 허브 없이 시험해 볼 때 씀.
// 진짜 허브(party-hub)처럼 /api/who?t=표 에 답함. 표가 'faketoken-아이디' 꼴이면 그 아이디로 로그인한 것으로 침.
//   node tools/fakehub.js            (포트 3990, PORT로 바꿈)
//   HUB_URL=http://127.0.0.1:3990 HUB_PORT=3990 HUB_DIR=../party-hub DATA_DIR=/tmp/caverec node server.js
//   폰: http://<주소>:3005/#hub=faketoken-jw&name=정우  (HUB_DIR이 있으면 폰이 이 표로 로그인)
'use strict';
const http = require('http');
const port = Number(process.env.PORT) || 3990;
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/who') {
    const t = u.searchParams.get('t') || '', m = /^faketoken-([A-Za-z0-9_\-가-힣]{1,20})$/.exec(t);
    res.writeHead(m ? 200 : 404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ id: m ? m[1] : null }));
  }
  res.writeHead(404); res.end();
}).listen(port, () => console.log(`가짜 허브: http://127.0.0.1:${port}/api/who?t=faketoken-아이디`));
