/* 창고 3D 보기 (/v4/). 화면 틀과 오른쪽 목록·LCD 는 v3 와 같고, 창고 그림만 three.js(three-scene.js) 로 그린다.
   아래는 v3/app.js 에서 가져온 내용 (2D 그림 함수는 쓰지 않음). 각도를 고정한 입체 그림을 SVG 로 그린다. 값은 다른 화면과 같은 데이터를 쓴다. */
(function () {
  'use strict';
  var C = window.LogisCore, CFG = C.CFG, L = C.L, ST = C.ST, esc = C.esc, hm = C.hm, f1 = C.f1, derive = C.derive;
  var $ = function (s) { return document.querySelector(s); };
  var data = null, sel = -1, lastWh = '';
  var COL = { ok: '#35D6FF', warn: '#FFD23F', alarm: '#FF5FA2' }, GREEN = '#39E58C', RACK = '#9FB8FF';
  var GLOW = { ok: 'glow-c', warn: 'glow-y', alarm: 'glow-p' };

  /* 입체 좌표 → 화면 좌표. x 는 오른쪽 아래, y 는 왼쪽 아래, z 는 위 */
  var S = 10, CX = Math.cos(Math.PI / 6), SY = Math.sin(Math.PI / 6);
  var ZX = 12, ZY = 10, HW = 8, HR = 5; // 구역 크기, 벽 높이, 랙 높이
  function P(x, y, z) { return [(x - y) * CX * S, (x + y) * SY * S - (z || 0) * S]; }
  function p(x, y, z) { var q = P(x, y, z); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }
  function seg(a, b, stroke, op, w, dash) {
    var A = P(a[0], a[1], a[2]), B = P(b[0], b[1], b[2]);
    return '<line x1="' + A[0].toFixed(1) + '" y1="' + A[1].toFixed(1) + '" x2="' + B[0].toFixed(1) + '" y2="' + B[1].toFixed(1) + '" stroke="' + stroke + '" stroke-opacity="' + op + '" stroke-width="' + (w || 1) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
  }
  function face(pts, col, fo, so, w) {
    return '<polygon points="' + pts.map(function (q) { return p(q[0], q[1], q[2]); }).join(' ') + '" fill="' + col + '" fill-opacity="' + fo + '" stroke="' + col + '" stroke-opacity="' + so + '" stroke-width="' + (w || 1) + '" stroke-linejoin="round"/>';
  }
  /* 선으로 된 상자: 보이는 세 면은 옅게 채우고, 가려진 모서리는 흐리게 */
  function box(x1, y1, z1, x2, y2, z2, col, fo, cls) {
    return '<g' + (cls ? ' class="' + cls + '"' : '') + '>' +
      seg([x1, y1, z1], [x2, y1, z1], col, 0.3) + seg([x1, y1, z1], [x1, y2, z1], col, 0.3) + seg([x1, y1, z1], [x1, y1, z2], col, 0.3) +
      face([[x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2]], col, fo * 0.6, 0.9) +
      face([[x2, y1, z1], [x2, y2, z1], [x2, y2, z2], [x2, y1, z2]], col, fo, 0.9) +
      face([[x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]], col, fo * 1.5, 0.9) + '</g>';
  }
  function textW(t) { var w = 14; for (var i = 0; i < t.length; i++) w += t.charCodeAt(i) > 0x2E7F ? 11.6 : 6.6; return w; }
  /* 이름표: 상자 없이 글자만. 기준점 위(up=true)나 아래에 붙인다 */
  function label(q, text, col, up, strong, zi) {
    var y = up ? q[1] - 16 : q[1] + 22;
    return '<text class="lbl' + (zi >= 0 ? ' zone' : '') + (strong ? ' on' : '') + '"' + (zi >= 0 ? ' data-z="' + zi + '"' : ' pointer-events="none"') + ' x="' + q[0].toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle" fill="' + col + '">' + esc(text) + '</text>';
  }
  /* 솔리드 면: 윗면은 밝게, 옆면은 어둡게 칠해 덩어리로 보이게 */
  function mix(hex, f) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255], bg = [6, 10, 22];
    return 'rgb(' + c.map(function (v, i) { return Math.round(bg[i] + (v - bg[i]) * f); }).join(',') + ')';
  }
  function sface(pts, fill, stroke) {
    return '<polygon points="' + pts.map(function (q) { return p(q[0], q[1], q[2]); }).join(' ') + '" fill="' + fill + '" stroke="' + stroke + '" stroke-opacity="0.9" stroke-width="0.8" stroke-linejoin="round"/>';
  }
  function solid(x1, y1, z1, x2, y2, z2, col, cls) {
    return '<g' + (cls ? ' class="' + cls + '"' : '') + '>' +
      sface([[x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2]], mix(col, 0.42), col) +
      sface([[x2, y1, z1], [x2, y2, z1], [x2, y2, z2], [x2, y1, z2]], mix(col, 0.62), col) +
      sface([[x1, y1, z2], [x2, y1, z2], [x2, y2, z2], [x1, y2, z2]], mix(col, 0.92), col) + '</g>';
  }
  /* 센서: 기둥 위 원통. 깜빡이고 둥근 물결이 퍼져서 작동 중임을 보여 준다 */
  function sensor(q, col, level, k) {
    var x = q[0].toFixed(1), y = q[1], cls = level !== 'ok' ? ' fast' : '', delay = ' style="animation-delay:' + ((k * 0.37) % 2.4).toFixed(2) + 's"';
    return '<g class="' + GLOW[level] + '">' +
      '<ellipse class="ping' + cls + '"' + delay + ' cx="' + x + '" cy="' + (y - 5).toFixed(1) + '" rx="6" ry="3.4" fill="none" stroke="' + col + '" stroke-width="1.2"/>' +
      '<g class="blink' + cls + '"' + delay + '><path d="M' + (q[0] - 6).toFixed(1) + ' ' + (y - 5).toFixed(1) + 'v5a6 3.4 0 0 0 12 0v-5z" fill="' + mix(col, 0.6) + '"/>' +
      '<ellipse cx="' + x + '" cy="' + (y - 5).toFixed(1) + '" rx="6" ry="3.4" fill="' + col + '"/></g></g>';
  }

  function scene(w) {
    var cols = w.zones.length > 4 ? 4 : 2, rows = Math.ceil(w.zones.length / cols), W = cols * ZX, D = rows * ZY, M = 4, i, W0 = 4 * ZX, D0 = 2 * ZY, off = P((W0 - W) / 2, (D0 - D) / 2, 0);
    var s = '', objs = [], labels = '', grid = '';

    // 바닥 눈금
    for (i = -M; i <= W0 + M; i += 2) grid += seg([i, -M, 0], [i, D0 + M + 9, 0], '#1B2B5E', i % 6 === 0 ? 0.75 : 0.4);
    for (i = -M; i <= D0 + M + 9; i += 2) grid += seg([-M, i, 0], [W0 + M, i, 0], '#1B2B5E', i % 6 === 0 ? 0.75 : 0.4);

    // 바닥 받침: 솔리드 면
    s += sface([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]], mix(COL.ok, 0.1), GREEN) +
      sface([[0, D, -0.9], [W, D, -0.9], [W, D, 0], [0, D, 0]], mix(GREEN, 0.24), GREEN) + sface([[W, 0, -0.9], [W, D, -0.9], [W, D, 0], [W, 0, 0]], mix(GREEN, 0.36), GREEN);

    // 구역 바닥: 습도에 따라 색
    w.zones.forEach(function (z, k) {
      var x0 = (k % cols) * ZX, y0 = Math.floor(k / cols) * ZY, col = COL[z.level], on = k === sel;
      var fo = z.level === 'alarm' ? 0.4 : z.level === 'warn' ? 0.3 : Math.max(0.14, Math.min(0.36, 0.14 + (z.h - 40) / 25 * 0.22));
      s += '<g class="zone ' + (z.level !== 'ok' ? GLOW[z.level] : '') + (z.level === 'alarm' ? ' pulse' : '') + '" data-z="' + k + '"><title>' + z.name + ' 습도 ' + z.h + '%</title>' +
        face([[x0, y0, 0], [x0 + ZX, y0, 0], [x0 + ZX, y0 + ZY, 0], [x0, y0 + ZY, 0]], on ? '#FFFFFF' : col, on ? 0.16 : fo, on ? 1 : 0.85, on ? 2.4 : 1.1) + '</g>';
      var rk = z.level === 'ok' ? RACK : col, lc = z.level === 'ok' ? '#3D63C8' : z.level === 'warn' ? '#D6A51F' : '#E0508F', seed = w.id.charCodeAt(0) + w.id.charCodeAt(1) + k * 3;
      objs.push({ k: x0 + ZX / 2 + y0 + 2.5, svg: rack(x0 + 1.5, y0 + 1.6, x0 + ZX - 1.5, y0 + 3.4, rk, seed % 4, lc) });
      objs.push({ k: x0 + ZX / 2 + y0 + 7.5, svg: rack(x0 + 1.5, y0 + 6.6, x0 + ZX - 1.5, y0 + 8.4, rk, (seed + 2 + k) % 4, lc) });
      // 센서: 랙 사이 기둥 위 점
      var cx = x0 + ZX / 2, cy = y0 + ZY / 2, top = P(cx, cy, HR + 1.6);
      objs.push({ k: cx + cy, svg: seg([cx, cy, 0], [cx, cy, HR + 1.6], col, 0.85, 1.2) + sensor(top, col, z.level, k) });
      labels += label(top, on ? z.name + ' ' + z.h + '% · ' + f1(z.t) + '℃' : z.name + ' ' + z.h + '%', on ? '#FFFFFF' : col, true, on, k);
    });

    // 뒤쪽 벽 두 면
    s += '<g class="glow-g" pointer-events="none">' + face([[0, 0, 0], [0, D, 0], [0, D, HW], [0, 0, HW]], GREEN, 0.05, 0.7) + face([[0, 0, 0], [W, 0, 0], [W, 0, HW], [0, 0, HW]], GREEN, 0.05, 0.7) + '</g>';

    // 랙과 센서를 뒤에서 앞 순서로
    objs.sort(function (a, b) { return a.k - b.k; });
    s += '<g pointer-events="none">' + objs.map(function (o) { return o.svg; }).join('') + '</g>';

    // 앞쪽 벽은 안이 보이게 선만
    s += '<g class="glow-g" pointer-events="none">' + seg([0, D, 0], [W, D, 0], GREEN, 0.8, 1.4) + seg([W, 0, 0], [W, D, 0], GREEN, 0.8, 1.4) +
      seg([0, D, HW], [W, D, HW], GREEN, 0.7) + seg([W, 0, HW], [W, D, HW], GREEN, 0.7) +
      seg([0, D, 0], [0, D, HW], GREEN, 0.7) + seg([W, D, 0], [W, D, HW], GREEN, 0.7) + seg([W, 0, 0], [W, 0, HW], GREEN, 0.7) + '</g>';

    // 문: 도크는 왼쪽 앞 벽, 출입문은 오른쪽 앞 벽
    var docks = w.doors.filter(function (x) { return x.id !== 'en'; });
    w.doors.forEach(function (x) {
      var col = x.long ? COL.warn : x.open ? COL.ok : '#7E90C2', cls = x.long ? 'glow-y' : x.open ? 'glow-c' : '';
      var txt = x.name + (x.open ? ' 열림 ' + x.openMin + '분' : ' 닫힘'), fo = x.open ? 0.38 : 0.1;
      if (x.id === 'en') {
        var ym = D / 2;
        s += '<g class="' + cls + '">' + face([[W, ym - 1.7, 0], [W, ym + 1.7, 0], [W, ym + 1.7, 3.6], [W, ym - 1.7, 3.6]], col, fo, 1, x.open ? 1.8 : 1.2) + '</g>';
        labels += label(P(W + 2.4, ym + 1.2, 0), txt, col, false);
      } else {
        var n = docks.indexOf(x), xm = W * (n + 1) / (docks.length + 1);
        s += '<g class="' + cls + '">' + face([[xm - 2.5, D, 0], [xm + 2.5, D, 0], [xm + 2.5, D, 4.4], [xm - 2.5, D, 4.4]], col, fo, 1, x.open ? 1.8 : 1.2) + '</g>';
        if (x.open) s += solid(xm - 2.1, D + 0.9, 0, xm + 2.1, D + 9.2, 3.6, col, cls); // 열린 도크에는 차량
        labels += label(P(xm, D + (x.open ? 10.4 : 1.8), 0), txt, col, false);
      }
    });

    // 그림 크기에 맞춘 보기 영역
    var pts = [P(-M, -M, 0), P(W0 + M, -M, 0), P(-M, D0 + M + 9, 0), P(W0 + M, D0 + M + 9, 0), P(0, 0, HW + 5)];
    var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
    var x1 = Math.min.apply(null, xs), x2 = Math.max.apply(null, xs), sh = (x2 - x1) * 0.065, y1 = Math.min.apply(null, ys) - 70, y2 = Math.max.apply(null, ys);
    x1 += sh; x2 += sh; // 그림을 조금 왼쪽으로: 오른쪽 위 LCD 와 겹치지 않게
    return '<svg viewBox="' + x1.toFixed(0) + ' ' + y1.toFixed(0) + ' ' + (x2 - x1).toFixed(0) + ' ' + (y2 - y1).toFixed(0) + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(w.name) + ' 입체 그림: 구역 ' + w.zones.length + '곳의 습도와 문 ' + w.doors.length + '개의 상태">' + grid + '<g transform="translate(' + off[0].toFixed(1) + ' ' + off[1].toFixed(1) + ')">' + s + labels + '</g></svg>';
  }
  function rack(x1, y1, x2, y2, col, load, lcol) {
    var g = '', i = 0.18, xm = x1 + (x2 - x1) * 0.58;
    if (load === 1) g = solid(x1 + i, y1 + i, 0, x2 - i, y2 - i, HR / 2 - 0.2, lcol);          // 아래 단만
    else if (load === 2) g = solid(x1 + i, y1 + i, 0, xm, y2 - i, HR - 0.3, lcol);              // 한쪽만
    else if (load === 3) g = solid(x1 + i, y1 + i, 0, x2 - i, y2 - i, HR - 0.3, lcol);          // 가득
    return g + box(x1, y1, 0, x2, y2, HR, col, load ? 0.04 : 0.09) + seg([x1, y2, HR / 2], [x2, y2, HR / 2], col, 0.6) + seg([x2, y1, HR / 2], [x2, y2, HR / 2], col, 0.6);
  }

  /* ---------- LCD 화면: 보드 LCD 의 색과 배치를 따르되, 값은 물류용 ---------- */
  var LC = { ok: '#3FE0A0', warn: '#FFC23C', alarm: '#FF5670', cyan: '#4FE3F5' };
  function aiModel(w) { // 시안용 가상 계산: 지금 값과 최근 1시간 흐름으로 점수와 2시간 뒤 습도를 낸다
    var h = w.history, n = h.length, slope = h[n - 1].h - h[n - 5].h;
    var fc = Math.round(Math.max(20, Math.min(98, w.avgH + slope * 2)));
    var score = 100 - Math.max(0, w.maxZ.h - 55) * 2.2 - Math.max(0, fc - 60) - w.doors.reduce(function (a, x) { return a + (x.long ? 12 : x.openMin >= 10 ? 6 : 0); }, 0);
    score = Math.round(Math.max(5, Math.min(100, score)));
    var lv = score >= 80 ? 'ok' : score >= 60 ? 'warn' : 'alarm';
    var cause = w.maxZ.h >= 60 ? w.maxZ.name + ' 습도 높음' : w.longDoor ? w.longDoor.name + ' 오래 열림' : slope >= 2 ? '습도 오르는 중' : '이상 징후 없음';
    return { score: score, lv: lv, name: { ok: '정상', warn: '관찰', alarm: '점검 권장' }[lv], cause: cause, fc: fc, up: fc > w.avgH, same: fc === w.avgH };
  }
  function lcd(w) {
    var ai = aiModel(w), d = new Date(data.now), h = w.history, last = h.slice(-25);
    var hs = h.map(function (q) { return q.h; }), lo = Math.round(Math.min.apply(null, hs)), hi = Math.round(Math.max.apply(null, hs));
    var mn = Math.min.apply(null, last.map(function (q) { return q.h; })) - 1, mx = Math.max.apply(null, last.map(function (q) { return q.h; })) + 1;
    var pts = last.map(function (q, i) { return (i * 150 / (last.length - 1)).toFixed(1) + ',' + (40 - (q.h - mn) / (mx - mn) * 34).toFixed(1); }).join(' ');
    var col = LC[w.maxZ.level], C2 = 2 * Math.PI * 17, open = w.doors.filter(function (x) { return x.open; }), od = open[0];
    var na = w.zones.filter(function (z) { return z.level === 'alarm'; }).length, nw = w.zones.filter(function (z) { return z.level === 'warn'; }).length + (w.longDoor ? 1 : 0);
    var alarmOn = na + nw > 0, acol = na ? LC.alarm : LC.warn;
    var ico = function (path, c) { return '<svg viewBox="0 0 20 20" aria-hidden="true" style="stroke:' + c + '">' + path + '</svg>'; };
    return '<div class="lcd" role="group" aria-label="Edge AI 게이트웨이 화면">' +
      '<div class="l-top"><span class="l-time">' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(data.now) + '</span><span class="l-name">' + esc(w.name) + '</span><span class="l-gw">Edge AI GW</span><span class="l-ic">' +
      ico('<path d="M10 3v5M5 12v-2h10v2M3.5 12h3v3h-3zM8.5 12h3v3h-3zM13.5 12h3v3h-3zM8.5 3h3v3h-3z"/>', LC.cyan) +
      ico('<path d="M6 15a3.5 3.5 0 0 1-.4-7A4.5 4.5 0 0 1 14.3 7 3.6 3.6 0 0 1 14 15z"/>', LC.cyan) +
      '<span class="l-chip" style="color:' + LC[ai.lv] + ';border-color:' + LC[ai.lv] + '">AI</span>' +
      ico('<path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 17.5a1.6 1.6 0 0 0 3 0"/>', alarmOn ? acol : '#7C7AB8') + '</span></div>' +
      '<div class="l-grid"><div class="l-left">' +
      '<div class="l-card l-big" style="border-color:' + (w.maxZ.level === 'ok' ? '#3A3880' : col) + '"><div class="l-row"><span class="l-k">습도 %</span><span class="l-out">온도 ' + f1(w.avgT) + '°</span></div>' +
      '<div class="l-num" style="color:' + (w.maxZ.level === 'ok' ? '#FFFFFF' : col) + '">' + w.avgH + '<small>%</small></div>' +
      '<div class="l-row"><span class="l-pill" style="color:' + col + ';border-color:' + col + '">' + ST[w.maxZ.level] + '</span><span class="l-k">기준 ' + L.humWarn + ' / ' + L.humAlarm + '%</span></div></div>' +
      '<div class="l-card l-trend"><div><div class="l-k">24시간 최저</div><div class="l-mm" style="color:#7FB6FF">' + lo + '%</div><div class="l-k">24시간 최고</div><div class="l-mm" style="color:' + (hi >= L.humAlarm ? LC.alarm : hi >= L.humWarn ? LC.warn : '#FFC23C') + '">' + hi + '%</div></div>' +
      '<div class="l-tr"><div class="l-k">6시간 흐름</div><svg viewBox="0 0 154 44" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,44 ' + pts + ' 150,44" fill="rgba(79,227,245,0.18)"/><polyline points="' + pts + '" fill="none" stroke="' + LC.cyan + '" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg></div></div>' +
      '</div><div class="l-right">' +
      '<div class="l-card"><div class="l-row"><b>문</b><span class="l-tog' + (od ? ' on' : '') + '" style="' + (od ? 'background:' + (w.longDoor ? LC.alarm : LC.warn) + ';border-color:transparent;color:#1A1440' : '') + '">' + (od ? '열림' : '닫힘') + '</span></div><div class="l-s" style="' + (od ? 'color:' + LC.warn : '') + '">' + (od ? esc(od.name) + ' ' + od.openMin + '분째' + (open.length > 1 ? ' 외 ' + (open.length - 1) : '') : '모두 닫힘 · ' + w.doors.length + '개') + '</div></div>' +
      '<div class="l-card"><div class="l-row"><b>AI 예측</b><span class="l-v" style="color:' + (ai.fc >= L.humAlarm ? LC.alarm : ai.fc >= L.humWarn ? LC.warn : LC.cyan) + '">' + ai.fc + '%</span></div><div class="l-s">2시간 뒤 습도 · ' + (ai.same ? '그대로' : ai.up ? '오름' : '내림') + '</div><div class="l-bar"><i style="width:' + Math.max(4, Math.min(100, (ai.fc - 30) / 60 * 100)).toFixed(0) + '%"></i></div></div>' +
      '<div class="l-card" style="' + (ai.lv === 'ok' ? '' : 'border-color:' + LC[ai.lv]) + '"><div class="l-row"><div><b>AI 건강</b><div class="l-lv" style="color:' + LC[ai.lv] + '">' + ai.name + '</div></div>' +
      '<svg class="l-ring" viewBox="0 0 44 44" role="img" aria-label="AI 건강 점수 ' + ai.score + '점"><circle cx="22" cy="22" r="17" fill="none" stroke="#3A3880" stroke-width="4"/><circle cx="22" cy="22" r="17" fill="none" stroke="' + LC[ai.lv] + '" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (C2 * ai.score / 100).toFixed(1) + ' ' + C2.toFixed(1) + '" transform="rotate(-90 22 22)"/><text x="22" y="27" text-anchor="middle">' + ai.score + '</text></svg></div><div class="l-s">' + esc(ai.cause) + '</div></div>' +
      '<div class="l-card" style="' + (alarmOn ? 'border-color:' + acol : '') + '"><div class="l-row"><b>경보</b><span class="l-tog' + (alarmOn ? ' on' : '') + '" style="' + (alarmOn ? 'background:' + acol + ';border-color:transparent;color:#1A1440' : '') + '">' + (alarmOn ? 'ON' : 'OFF') + '</span></div><div class="l-s" style="' + (alarmOn ? 'color:' + acol : '') + '">' + (na ? '경보 ' + na + '건' + (nw ? ' · 주의 ' + nw + '건' : '') : nw ? '주의 ' + nw + '건' : '경보 없음') + '</div></div>' +
      '</div></div><div class="l-cap">Edge AI 게이트웨이 화면 · AI 값은 시안용 가상 계산</div></div>';
  }

  /* ---------- 화면 ---------- */
  function current() {
    var r = (location.hash || '').slice(1), ws = data.warehouses;
    var w = r.indexOf('wh-') === 0 ? ws.find(function (x) { return x.id === r.slice(3); }) : null;
    if (w) return w;
    return ws.find(function (x) { return x.level === 'alarm'; }) || ws.find(function (x) { return x.level === 'warn'; }) || ws[0];
  }
  function render() {
    if (!data) return;
    var w = current(), d = new Date(data.now);
    if (w.id !== lastWh) { sel = -1; lastWh = w.id; }
    $('#bar').innerHTML = '<span class="b-name">창고 환경 모니터링</span><nav class="whs" aria-label="창고">' +
      data.warehouses.map(function (x) { return '<a class="wh-t" href="#wh-' + x.id + '"' + (x.id === w.id ? ' aria-current="page"' : '') + '><span class="dot ' + (x.level === 'ok' ? '' : x.level) + '"></span>' + esc(x.name) + '</a>'; }).join('') +
      '</nav><span class="bar-r"><span>' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + hm(data.now) + ' · 데모 · 가상 데이터</span><span class="tag3">3D 시안</span><a href="../v3/">기본 화면</a><a href="../m/">휴대폰 화면</a></span>';
    if (window.Wh3D) window.Wh3D.update(w, sel); else window.Wh3DPending = [w, sel];
    $('#overlay').innerHTML = lcd(w) +
      '<div class="s-title"><h1>' + esc(w.name) + '</h1><p><span class="st ' + w.level + '">' + ST[w.level] + '</span> · ' + esc(w.note) + '</p></div>' +
      '<div class="key"><span><i style="border-color:#35D6FF;background:rgba(53,214,255,.18)"></i>습도 정상 (진할수록 습함)</span><span><i style="border-color:#FFD23F;background:rgba(255,210,63,.3)"></i>주의 ' + L.humWarn + '% 이상</span><span><i style="border-color:#FF5FA2;background:rgba(255,95,162,.4)"></i>경보 ' + L.humAlarm + '% 이상</span><span><i style="border-color:#9FB8FF"></i>랙</span><span><i style="border-color:#3D63C8;background:#2B468F"></i>짐</span><span><i style="border-color:#35D6FF;border-radius:50%;background:#35D6FF"></i>센서 (깜빡임 = 작동 중)</span><span><i style="border-color:#39E58C"></i>벽</span><span>끌어서 돌려 보기 · 휠로 확대 · 구역을 누르면 값</span></div>' +
      '<div class="k-btns"><button data-spin aria-pressed="' + (window.Wh3D ? window.Wh3D.spinning() : true) + '">천천히 돌리기</button><button data-home>처음 시점</button></div>';
    var zrows = w.zones.map(function (z, k) {
      var pc = Math.max(3, Math.min(100, (z.h - 30) / 60 * 100));
      return '<button class="row" data-z="' + k + '" aria-pressed="' + (k === sel) + '"><span>' + z.name + '</span><span class="bar-t"><i class="' + (z.level === 'ok' ? '' : z.level) + '" style="width:' + pc.toFixed(0) + '%"></i><u style="left:' + ((L.humWarn - 30) / 60 * 100).toFixed(1) + '%"></u><u style="left:' + ((L.humAlarm - 30) / 60 * 100).toFixed(1) + '%"></u></span><span class="v ' + (z.level === 'ok' ? '' : z.level) + '">' + z.h + '% · ' + f1(z.t) + '℃</span></button>';
    }).join('');
    var drows = w.doors.map(function (x) {
      return '<div class="row"><span>' + esc(x.name) + '</span><span class="v dim" style="text-align:left">' + (x.open ? hm(x.since) + '부터' : x.since ? hm(x.since) + '에 닫음' : '24시간 동안 안 열림') + '</span><span class="v ' + (x.long ? 'warn' : x.open ? 'open' : 'dim') + '">' + (x.open ? '열림 ' + x.openMin + '분째' : '닫힘') + '</span></div>';
    }).join('');
    var nrows = w.zones.map(function (z) {
      return '<div class="row"><span>' + z.node.id + '</span><span class="bar-t"><i class="c" style="width:' + z.node.bat + '%"></i></span><span class="v dim">' + z.node.bat + '% · ' + z.node.rssi + 'dBm</span></div>';
    }).join('');
    var hist = w.history;
    var trend = C.chart({
      label: w.name + ' 지난 24시간 평균 습도', w: 440, h: 180, t0: hist[0].ts, t1: hist[hist.length - 1].ts, L: [30, 90], Lunit: '', gridColor: '#1A2850', textColor: '#8496C4',
      marks: [{ v: L.humWarn, color: '#FFD23F', text: '주의' }, { v: L.humAlarm, color: '#FF5FA2', text: '경보' }],
      lines: [{ pts: hist.map(function (q) { return [q.ts, q.h]; }), color: '#35D6FF', width: 2, fill: true }]
    });
    var evs = data.events.filter(function (e) { return e.wh === w.id; }).slice(0, 7).map(function (e) {
      return '<div class="erow"><span class="et">' + hm(e.ts) + '</span><span class="edot ' + (e.level === 'info' ? '' : e.level) + '"></span><span class="ex">' + esc(e.text) + '</span></div>';
    }).join('') || '<p class="note">기록이 없습니다.</p>';
    $('#panel').innerHTML =
      '<div class="pcol">' +
      '<div class="sec-h"><b>지금 값</b><span>' + w.kind + ' · 센서 ' + w.zones.length + '대</span></div>' +
      '<div class="sum"><div><b class="c-hum">' + w.avgH + '<small>%</small></b><span>습도 평균</span></div><div><b class="c-temp">' + f1(w.avgT) + '<small>℃</small></b><span>온도 평균</span></div><div><b>' + w.openN + '<small>/' + w.doors.length + '</small></b><span>열린 문</span></div></div>' +
      '<div class="sec-h"><b>구역 습도</b><span>눈금선: 주의 ' + L.humWarn + ' · 경보 ' + L.humAlarm + '</span></div>' + zrows +
      '<div class="sec-h"><b>24시간 습도</b><span>평균, %</span></div><div class="tr">' + trend + '</div>' +
      '</div><div class="pcol">' +
      '<div class="sec-h"><b>문</b><span>' + L.doorWarnMin + '분 넘으면 주의</span></div>' + drows +
      '<div class="sec-h"><b>센서 노드</b><span>배터리 · 신호</span></div>' + nrows +
      '<div class="sec-h"><b>최근 기록</b><span>이 창고</span></div>' + evs +
      '<p class="note">건물 크기와 랙·문 위치는 시안용으로 임의로 놓았습니다.</p></div>';
    document.title = w.name + ' · 창고 3D 보기';
  }
  function refresh() {
    return window.LogisData.load().then(function (d) { data = derive(d); render(); })
      .catch(function (err) { $('#overlay').innerHTML = '<p class="loading">데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도합니다.</p>'; if (window.console) console.error(err); });
  }
  window.Wh3DPick = function (k) { sel = sel === k ? -1 : k; render(); };
  window.addEventListener('hashchange', render);
  document.addEventListener('click', function (e) {
    var sp = e.target.closest ? e.target.closest('[data-spin]') : null;
    if (sp && window.Wh3D) { window.Wh3D.spin(); return; }
    var hb = e.target.closest ? e.target.closest('[data-home]') : null;
    if (hb && window.Wh3D) { window.Wh3D.reset(); return; }
    var z = e.target.closest ? e.target.closest('[data-z]') : null;
    if (!z || z.closest('#gl')) return;   // 3D 그림 안의 이름표는 three-scene.js 가 처리
    var k = Number(z.getAttribute('data-z')); sel = sel === k ? -1 : k; render();
  });
  refresh();
  setInterval(refresh, CFG.refreshSec * 1000);
})();
