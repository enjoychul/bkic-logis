/* PC 화면 새 디자인 (미리보기 /v2/). 값 가공은 ../js/core.js, 데이터는 ../js/data-mock.js 를 그대로 쓴다. */
(function () {
  'use strict';
  var C = window.LogisCore, CFG = C.CFG, L = C.L, ST = C.ST, esc = C.esc, hm = C.hm, mean = C.mean, f1 = C.f1, derive = C.derive;
  var $ = function (s) { return document.querySelector(s); };
  var data = null, evTab = 'main';
  var LINE = { la: '#1F4E79', lb: '#B4501E', ma: '#2E7D5B', mb: '#6B4FA0' };
  var WD = ['일', '월', '화', '수', '목', '금', '토'];

  function stamp(ts) { var d = new Date(ts); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ') ' + hm(ts) + ' 기준'; }
  function st(level) { return '<span class="st ' + level + '">' + ST[level] + '</span>'; }
  function isDoorEv(e) { return e.level === 'info' && /(열림|닫힘)/.test(e.text) && !/습도/.test(e.text); }

  /* 화면에 필요한 값 보태기 */
  function extend(d) {
    d.warehouses.forEach(function (w) {
      var hs = w.zones.map(function (z) { return z.h; });
      w.minH = Math.min.apply(null, hs); w.maxH = Math.max.apply(null, hs);
      w.line = LINE[w.id] || '#16181B';
      w.issues = [];
      w.zones.forEach(function (z) {
        if (z.level === 'alarm') w.issues.push({ level: 'alarm', text: z.name + ' 습도 ' + z.h + '%', why: '경보 기준 ' + L.humAlarm + '% 넘음' });
        else if (z.level === 'warn') w.issues.push({ level: 'warn', text: z.name + ' 습도 ' + z.h + '%', why: '주의 기준 ' + L.humWarn + '% 넘음' });
      });
      w.doors.forEach(function (x) { if (x.long) w.issues.push({ level: 'warn', text: x.name + ' ' + x.openMin + '분째 열림', why: L.doorWarnMin + '분 넘음' }); });
      if (w.minT < L.tempMin || w.maxT > L.tempMax) w.issues.push({ level: 'warn', text: '온도 ' + f1(w.minT) + '~' + f1(w.maxT) + '℃', why: '관리 범위 ' + L.tempMin + '~' + L.tempMax + '℃ 벗어남' });
      w.issues.sort(function (a, b) { return (a.level === 'alarm' ? 0 : 1) - (b.level === 'alarm' ? 0 : 1); });
    });
    return d;
  }

  /* 기준 대비 막대 */
  function bar(lo, hi, min, max, avg, bands, wide) {
    var p = function (v) { return Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)); };
    var s = '<div class="rb' + (wide ? ' wide' : '') + '" aria-hidden="true">';
    bands.forEach(function (b) { s += '<i class="' + b[2] + '" style="left:' + p(b[0]).toFixed(1) + '%;width:' + (p(b[1]) - p(b[0])).toFixed(1) + '%"></i>'; });
    s += '<i class="sp" style="left:' + p(min).toFixed(1) + '%;width:' + (p(max) - p(min)).toFixed(1) + '%"></i>';
    return s + '<i class="av" style="left:calc(' + p(avg).toFixed(1) + '% - 1px)"></i></div>';
  }
  function humBar(w, wide) { return bar(30, 90, w.minH, w.maxH, w.avgH, [[L.humWarn, L.humAlarm, 'zw'], [L.humAlarm, 90, 'za']], wide); }
  function tempBar(w, wide) { return bar(5, 30, w.minT, w.maxT, w.avgT, [[5, L.tempMin, 'zo'], [L.tempMax, 30, 'zo']], wide); }

  /* 줄마다 같은 눈금(30~90%)으로 그리는 작은 그래프: 줄끼리 높이를 바로 비교할 수 있다 */
  function spark(w) {
    var a = w.history, n = a.length, y = function (v) { return 38 - (Math.max(30, Math.min(90, v)) - 30) / 60 * 36; };
    var p = a.map(function (q, i) { return (i * 160 / (n - 1) + 2).toFixed(1) + ',' + y(q.h).toFixed(1); }).join(' ');
    var end = a[n - 1].h, dot = w.maxZ.level === 'alarm' ? '#D3261A' : w.maxZ.level === 'warn' ? '#F5B800' : '#16181B';
    return '<svg class="spark" viewBox="0 0 170 40" role="img" aria-label="지난 24시간 평균 습도, 지금 ' + Math.round(end) + '%">' +
      '<line x1="2" y1="' + y(L.humWarn) + '" x2="162" y2="' + y(L.humWarn) + '" stroke="#C99700" stroke-dasharray="3 3"/>' +
      '<polyline points="' + p + '" fill="none" stroke="#3A3F45" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<circle cx="162" cy="' + y(end).toFixed(1) + '" r="3.2" fill="' + dot + '" stroke="#16181B" stroke-width="1"/></svg>';
  }

  /* 큰 그래프: 범례 대신 선 끝에 이름을 붙인다 */
  function trend(o) {
    var W = o.w || 760, H = o.h || 250, X0 = 38, X1 = W - (o.padR || 104), Y1 = 12, Y0 = H - 26, t0 = o.t0, t1 = o.t1, r = o.range;
    var x = function (ts) { return X0 + (ts - t0) / (t1 - t0) * (X1 - X0); };
    var y = function (v) { v = Math.max(r[0], Math.min(r[1], v)); return Y0 - (v - r[0]) / (r[1] - r[0]) * (Y0 - Y1); };
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label) + '">', i;
    for (i = 0; i <= o.steps; i++) {
      var v = r[0] + i * (r[1] - r[0]) / o.steps, gy = y(v).toFixed(1);
      s += '<line x1="' + X0 + '" y1="' + gy + '" x2="' + X1 + '" y2="' + gy + '" stroke="' + (i === 0 ? '#9AA0A6' : '#E4E6E9') + '"/>';
      s += '<text x="' + (X0 - 8) + '" y="' + (Number(gy) + 4) + '" text-anchor="end" font-size="12" fill="#5E646B">' + Math.round(v) + '</text>';
    }
    for (i = 0; i <= 4; i++) {
      var tt = t0 + i * (t1 - t0) / 4;
      s += '<text x="' + x(tt).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === 4 ? 'end' : 'middle') + '" font-size="12" fill="#5E646B">' + (i === 4 ? '지금' : hm(tt)) + '</text>';
    }
    (o.marks || []).forEach(function (m) {
      var my = y(m.v).toFixed(1);
      s += '<line x1="' + X0 + '" y1="' + my + '" x2="' + X1 + '" y2="' + my + '" stroke="' + m.color + '" stroke-width="1.2" stroke-dasharray="6 4"/>';
      s += '<text x="' + (X0 + 6) + '" y="' + (Number(my) - 5) + '" font-size="12" font-weight="600" fill="' + m.text + '">' + m.label + '</text>';
    });
    var ends = [];
    o.lines.forEach(function (ln) {
      var p = ln.pts.map(function (q) { return x(q[0]).toFixed(1) + ',' + y(q[1]).toFixed(1); }).join(' ');
      s += '<polyline points="' + p + '" fill="none" stroke="' + ln.color + '" stroke-width="' + (ln.width || 1.8) + '" stroke-linejoin="round"/>';
      ends.push({ y: y(ln.pts[ln.pts.length - 1][1]), ln: ln });
    });
    ends.sort(function (a, b) { return a.y - b.y; });
    for (i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    ends.forEach(function (e) {
      s += '<text x="' + (X1 + 8) + '" y="' + (e.y + 4).toFixed(1) + '" font-size="13" font-weight="' + (e.ln.bold ? 700 : 500) + '" fill="' + e.ln.color + '">' + esc(e.ln.label) + '</text>';
    });
    return s + '</svg>';
  }

  function logRows(list, withWh) {
    if (!list.length) return '<li><span class="empty">해당하는 기록이 없습니다.</span></li>';
    return list.map(function (e) {
      return '<li><span class="t">' + hm(e.ts) + '</span><span class="sq ' + (e.level === 'info' ? '' : e.level) + '"></span><span>' + (withWh ? '<b>' + esc(e.whName) + '</b> ' : '') + esc(e.text) + '</span></li>';
    }).join('');
  }

  /* ---------- 전체 현황 ---------- */
  function viewAll() {
    var ws = data.warehouses, na = 0, nw = 0, doors = 0, open = 0, zones = 0, rows = '';
    ws.forEach(function (w) {
      doors += w.doors.length; open += w.openN; zones += w.zones.length;
      w.issues.forEach(function (it) {
        if (it.level === 'alarm') na++; else nw++;
        rows += '<li><a href="#wh-' + w.id + '"><span class="sq ' + it.level + '"></span><b>' + esc(w.name) + '</b><span>' + esc(it.text) + '</span><span class="why">' + esc(it.why) + '</span></a></li>';
      });
    });
    var lead = na ? '경보 ' + na + '건' + (nw ? ' · 주의 ' + nw + '건' : '') : nw ? '주의 ' + nw + '건' : '모든 창고가 기준 안에 있습니다';
    var h0 = ws[0].history;
    var board = ws.map(function (w) {
      return '<tr><th scope="row"><a class="bw-name" href="#wh-' + w.id + '">' + esc(w.name) + '</a><div class="bw-kind">' + w.kind + ' · ' + w.zones.length + '구역</div></th>' +
        '<td>' + st(w.level) + '</td>' +
        '<td><div class="val">' + f1(w.avgT) + '<small>℃</small></div>' + tempBar(w) + '<div class="rng">' + f1(w.minT) + '~' + f1(w.maxT) + '</div></td>' +
        '<td><div class="val">' + w.avgH + '<small>%</small></div>' + humBar(w) + '<div class="rng">' + w.minH + '~' + w.maxH + '</div></td>' +
        '<td><div class="dms">' + w.doors.map(function (x) { return '<i class="dm ' + (x.long ? 'long' : x.open ? 'open' : '') + '" title="' + esc(x.name) + (x.open ? ' 열림 ' + x.openMin + '분째' : ' 닫힘') + '"></i>'; }).join('') + '</div><div class="bnote">' + (w.openN ? w.openN + '개 열림' : '모두 닫힘') + '</div></td>' +
        '<td>' + spark(w) + '</td></tr>';
    }).join('');
    var main = data.events.filter(function (e) { return e.level !== 'info'; }).slice(0, 5);
    var door = data.events.filter(isDoorEv).slice(0, 5);
    return '<div class="stamp">' + stamp(data.now) + '<span class="tag">데모 · 가상 데이터</span></div>' +
      '<h1 class="lead">' + lead + '</h1>' +
      (rows ? '<ul class="issues">' + rows + '</ul>' : '') +
      '<p class="lead-sub">창고 ' + ws.length + '곳 · 센서 노드 ' + zones + '대 · 문 ' + doors + '개 중 ' + open + '개 열림</p>' +
      '<section class="sec"><div class="sec-h"><h2>창고별 지금 상태</h2><span class="sec-note">검은 막대는 구역별 최저~최고, 세로 눈금은 평균 · 노란 띠는 주의 구간, 빨간 띠는 경보 구간</span></div>' +
      '<table class="board"><thead><tr><th scope="col">창고</th><th scope="col">상태</th><th scope="col">온도</th><th scope="col">습도</th><th scope="col">문</th><th scope="col">24시간 습도</th></tr></thead><tbody>' + board + '</tbody></table></section>' +
      '<div class="two"><section class="sec"><div class="sec-h"><h2>24시간 습도</h2><span class="sec-note">창고별 평균, %</span></div>' +
      trend({
        label: '창고 ' + ws.length + '곳의 지난 24시간 평균 습도', t0: h0[0].ts, t1: h0[h0.length - 1].ts, range: [30, 90], steps: 3, h: 270,
        marks: [{ v: L.humWarn, color: '#C99700', text: '#7A5B00', label: '주의 ' + L.humWarn }, { v: L.humAlarm, color: '#D3261A', text: '#B01F15', label: '경보 ' + L.humAlarm }],
        lines: ws.map(function (w) { var ab = w.maxZ.level !== 'ok'; return { pts: w.history.map(function (p) { return [p.ts, p.h]; }), color: w.line, width: ab ? 2.8 : 1.6, bold: ab, label: w.short + ' ' + w.avgH + '%' }; })
      }) + '</section>' +
      '<section class="sec"><div class="sec-h"><h2>최근 기록</h2><a class="sec-note" href="#events">모두 보기</a></div>' +
      '<p class="sub-h">주의 · 경보</p><ul class="log">' + logRows(main, true) + '</ul>' +
      '<p class="sub-h">문 개폐</p><ul class="log">' + logRows(door, true) + '</ul></section></div>';
  }

  /* ---------- 창고별 현황 ---------- */
  function viewWh(w) {
    var h = w.history, t0 = h[0].ts, t1 = h[h.length - 1].ts;
    var lead = w.issues.length ? '확인할 곳 ' + w.issues.length + '건' : '모든 값이 기준 안에 있습니다';
    var issueRows = w.issues.map(function (it) { return '<li><div class="is-row"><span class="sq ' + it.level + '"></span><b>' + esc(it.text) + '</b><span class="why">' + esc(it.why) + '</span></div></li>'; }).join('');
    var zones = w.zones.map(function (z) {
      var cls = z.level !== 'ok' ? z.level : z.h >= 58 ? 'h3' : z.h >= 50 ? 'h2' : 'h1';
      return '<div class="zone ' + cls + '"><div class="z-n">' + z.name + '</div><div class="z-h">' + z.h + '<small>%</small></div><div class="z-t">' + f1(z.t) + '℃</div></div>';
    }).join('');
    var dtag = function (x) {
      var c = x.long ? 'long' : x.open ? 'open' : '';
      return '<div class="dtag ' + c + '"><i class="gap ' + c + '"></i><b>' + esc(x.name) + '</b><span>' + (x.open ? '열림 ' + x.openMin + '분째' : '닫힘') + '</span></div>';
    };
    var sideD = w.doors.filter(function (x) { return x.id === 'en'; }).map(dtag).join('');
    var botD = w.doors.filter(function (x) { return x.id !== 'en'; }).map(dtag).join('');
    var dlist = w.doors.map(function (x) {
      var s2 = x.open ? (x.long ? '<span class="mark">' + x.openMin + '분째 열림</span>' : x.openMin + '분째 열림') + ' · ' + hm(x.since) + '부터' : x.since ? '닫힘 · ' + hm(x.since) + '에 닫음' : '닫힘 · 24시간 동안 안 열림';
      return '<li class="' + (x.open ? 'open' : '') + '"><b>' + esc(x.name) + '</b><span class="d-s">' + s2 + '</span></li>';
    }).join('');
    var rows = w.zones.map(function (z) {
      var n = z.node, g = n.rssi >= -80 ? '좋음' : n.rssi >= -90 ? '보통' : '약함';
      return '<tr><th scope="row">' + n.id + '</th><td>' + z.name + ' 랙 상단</td><td class="num">' + f1(z.t) + '℃</td><td class="num ' + (z.level !== 'ok' ? z.level : '') + '"><b>' + z.h + '%</b></td>' +
        '<td><span class="bat"><i style="width:' + n.bat + '%"></i></span>' + n.bat + '%</td><td>' + n.rssi + ' dBm · ' + g + '</td><td>' + (n.seenMin ? n.seenMin + '분 전' : '방금') + '</td></tr>';
    }).join('');
    var evs = data.events.filter(function (e) { return e.wh === w.id; });
    return '<div class="stamp"><a href="#all">전체 현황</a>' + stamp(data.now) + '<span class="tag">데모 · 가상 데이터</span></div>' +
      '<h1 class="lead">' + esc(w.name) + '</h1>' +
      '<p class="lead-sub">' + st(w.level) + '&nbsp;&nbsp;' + esc(lead) + '</p>' +
      (issueRows ? '<ul class="issues">' + issueRows + '</ul>' : '') +
      '<div class="two"><section class="sec"><div class="sec-h"><h2>구역별 습도</h2><span class="sec-note">굵은 테두리는 벽, 바깥 표시는 문</span></div>' +
      '<div class="plan"><div class="zones' + (w.zones.length <= 4 ? ' c2' : '') + '">' + zones + '</div><div class="side-doors">' + sideD + '</div><div class="bottom-doors">' + botD + '</div><div></div></div>' +
      '<div class="plan-key"><span><i style="background:#fff"></i>50% 미만</span><span><i style="background:#EEF0F2"></i>50~57%</span><span><i style="background:#DDE1E5"></i>58~' + (L.humWarn - 1) + '%</span><span><i style="background:#FFE9A6;border-color:#F5B800"></i>주의 ' + L.humWarn + '% 이상</span><span><i style="background:#D3261A;border-color:#D3261A"></i>경보 ' + L.humAlarm + '% 이상</span></div></section>' +
      '<section class="sec"><div class="sec-h"><h2>지금 값</h2><span class="sec-note">' + w.kind + ' · 센서 노드 ' + w.zones.length + '대</span></div><div class="now">' +
      '<div class="now-row"><div class="now-top"><span class="now-l">습도 평균</span><span class="now-v">' + w.avgH + '<small>%</small></span></div>' + humBar(w, true) + '<div class="scale"><span>30</span><span>구역별 ' + w.minH + '~' + w.maxH + '% · 주의 ' + L.humWarn + ' · 경보 ' + L.humAlarm + '</span><span>90</span></div></div>' +
      '<div class="now-row"><div class="now-top"><span class="now-l">온도 평균</span><span class="now-v">' + f1(w.avgT) + '<small>℃</small></span></div>' + tempBar(w, true) + '<div class="scale"><span>5</span><span>구역별 ' + f1(w.minT) + '~' + f1(w.maxT) + '℃ · 관리 범위 ' + L.tempMin + '~' + L.tempMax + '</span><span>30</span></div></div>' +
      '</div><p class="sub-h">문 ' + w.doors.length + '개 중 ' + w.openN + '개 열림 · ' + L.doorWarnMin + '분 넘으면 주의</p><ul class="dlist">' + dlist + '</ul></section></div>' +
      '<section class="sec"><div class="sec-h"><h2>24시간 흐름</h2><span class="sec-note">위는 습도(%), 아래는 온도(℃)</span></div>' +
      trend({ label: w.name + ' 지난 24시간 평균 습도', t0: t0, t1: t1, range: [30, 90], steps: 3, h: 230, w: 1120,
        marks: [{ v: L.humWarn, color: '#C99700', text: '#7A5B00', label: '주의 ' + L.humWarn }, { v: L.humAlarm, color: '#D3261A', text: '#B01F15', label: '경보 ' + L.humAlarm }],
        lines: [{ pts: h.map(function (p) { return [p.ts, p.h]; }), color: '#16181B', width: 2.2, bold: true, label: '습도 ' + w.avgH + '%' }] }) +
      trend({ label: w.name + ' 지난 24시간 평균 온도', t0: t0, t1: t1, range: [0, 30], steps: 3, h: 150, w: 1120,
        lines: [{ pts: h.map(function (p) { return [p.ts, p.t]; }), color: '#B4501E', width: 2, bold: true, label: '온도 ' + f1(w.avgT) + '℃' }] }) + '</section>' +
      '<section class="sec"><div class="sec-h"><h2>센서 노드</h2><span class="sec-note">1분마다 측정, 5분마다 수신</span></div>' +
      '<table class="t"><thead><tr><th scope="col">노드</th><th scope="col">위치</th><th scope="col" class="num">온도</th><th scope="col" class="num">습도</th><th scope="col">배터리</th><th scope="col">신호</th><th scope="col">마지막 수신</th></tr></thead><tbody>' + rows + '</tbody></table></section>' +
      '<div class="two"><section class="sec"><div class="sec-h"><h2>주의 · 경보 기록</h2><span class="sec-note">지난 24시간</span></div><ul class="log">' + logRows(evs.filter(function (e) { return e.level !== 'info'; }).slice(0, 6), false) + '</ul></section>' +
      '<section class="sec"><div class="sec-h"><h2>문 개폐 기록</h2><span class="sec-note">최근 6건</span></div><ul class="log">' + logRows(evs.filter(isDoorEv).slice(0, 6), false) + '</ul></section></div>';
  }

  /* ---------- 경보 이력 ---------- */
  function viewEvents() {
    var main = data.events.filter(function (e) { return e.level !== 'info'; }), door = data.events.filter(isDoorEv);
    var list = evTab === 'main' ? main : evTab === 'door' ? door : data.events;
    var b = function (id, label, n) { return '<button class="tbtn" data-tab="' + id + '" aria-pressed="' + (evTab === id) + '">' + label + ' ' + n + '</button>'; };
    return '<div class="stamp"><a href="#all">전체 현황</a>' + stamp(data.now) + '<span class="tag">데모 · 가상 데이터</span></div>' +
      '<h1 class="lead">경보 이력</h1><p class="lead-sub">지난 24시간 동안 주의·경보 ' + main.length + '건, 문 개폐 ' + door.length + '건</p>' +
      '<div class="tabsline">' + b('main', '주의 · 경보', main.length) + b('door', '문 개폐', door.length) + b('all', '전체', data.events.length) + '</div>' +
      '<ul class="log">' + logRows(list.slice(0, 150), true) + '</ul>';
  }

  /* ---------- 메뉴 ---------- */
  function route() { return (location.hash || '#all').slice(1); }
  function renderNav() {
    var r = route();
    var item = function (href, label, level) {
      return '<a class="n-item" href="#' + href + '"' + (r === href ? ' aria-current="page"' : '') + '><span class="n-label">' + esc(label) + '</span>' + (level && level !== 'ok' ? '<span class="sq ' + level + '" title="' + ST[level] + '"></span>' : '') + '</a>';
    };
    $('#side').innerHTML =
      '<div class="brand"><div class="b-name">창고 환경<br>모니터링</div><div class="b-sub">온도 · 습도 · 문 개폐</div></div>' +
      '<div class="n-title">현황</div>' + item('all', '전체 현황') + data.warehouses.map(function (w) { return item('wh-' + w.id, w.name, w.level); }).join('') +
      '<div class="n-title">기록</div>' + item('events', '경보 이력') +
      '<div class="n-title">다음 단계 (예정)</div><span class="n-off">센서 관리</span><span class="n-off">리포트</span><span class="n-off">설정</span>' +
      '<div class="n-foot"><a href="../">지금 쓰는 PC 화면</a><br><a href="../m/" data-view="m">휴대폰 화면</a><br>BKIC · jcgu99@bkic.kr</div>';
  }
  function render() {
    if (!data) return;
    var r = route();
    var w = r.indexOf('wh-') === 0 ? data.warehouses.find(function (x) { return x.id === r.slice(3); }) : null;
    $('#main').innerHTML = w ? viewWh(w) : r === 'events' ? viewEvents() : viewAll();
    renderNav();
    document.title = (w ? w.name : r === 'events' ? '경보 이력' : '전체 현황') + ' · 창고 환경 모니터링';
  }
  function refresh() {
    return window.LogisData.load().then(function (d) { data = extend(derive(d)); render(); })
      .catch(function (err) { $('#main').innerHTML = '<h1 class="lead">데이터를 불러오지 못했습니다</h1><p class="lead-sub">잠시 뒤 자동으로 다시 시도합니다.</p>'; if (window.console) console.error(err); });
  }

  window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.tbtn') : null;
    if (b) { evTab = b.getAttribute('data-tab'); render(); return; }
    var v = e.target.closest ? e.target.closest('[data-view]') : null;
    if (v) { try { localStorage.removeItem('logis-view'); } catch (err) {} }
  });
  refresh();
  setInterval(refresh, CFG.refreshSec * 1000);
})();
