/* 화면 그리기. 데이터는 window.LogisData.load() 로만 받는다. */
(function () {
  'use strict';
  var CFG = window.LOGIS_CONFIG, L = CFG.limits, MIN = 60000;
  var ST = { ok: '정상', warn: '주의', alarm: '경보', info: '기록' };
  var data = null, evFilter = 'all';

  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var hm = function (ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  var mean = function (a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; };
  var f1 = function (v) { return v.toFixed(1); };
  var chip = function (level, big) { return '<span class="chip ' + level + (big ? ' big' : '') + '">' + ST[level] + '</span>'; };

  /* ---------- 데이터 가공 ---------- */
  function humLevel(h) { return h >= L.humAlarm ? 'alarm' : h >= L.humWarn ? 'warn' : 'ok'; }
  function zoneClass(h) { return h >= L.humAlarm ? 'z5' : h >= L.humWarn ? 'z4' : h >= 58 ? 'z3' : h >= 50 ? 'z2' : 'z1'; }

  function derive(d) {
    d.warehouses.forEach(function (w) {
      var c = CFG.warehouses.find(function (x) { return x.id === w.id; });
      w.name = c.name; w.short = c.short; w.kind = c.kind; w.color = c.color; w.dash = c.dash;
      w.zones.forEach(function (z) { z.h = Math.round(z.h); z.level = humLevel(z.h); });
      w.doors.forEach(function (x) { x.openMin = x.open ? Math.max(0, Math.round((d.now - x.since) / MIN)) : 0; x.long = x.open && x.openMin >= L.doorWarnMin; });
      var ts = w.zones.map(function (z) { return z.t; });
      w.avgT = mean(ts); w.minT = Math.min.apply(null, ts); w.maxT = Math.max.apply(null, ts);
      w.avgH = Math.round(mean(w.zones.map(function (z) { return z.h; })));
      w.maxZ = w.zones.reduce(function (a, z) { return z.h > a.h ? z : a; });
      w.openN = w.doors.filter(function (x) { return x.open; }).length;
      w.longDoor = w.doors.find(function (x) { return x.long; });
      var tempOut = w.minT < L.tempMin || w.maxT > L.tempMax;
      w.level = w.maxZ.level === 'alarm' ? 'alarm' : (w.maxZ.level === 'warn' || w.longDoor || tempOut) ? 'warn' : 'ok';
      w.note = w.maxZ.level === 'alarm' ? w.maxZ.name + ' 습도 ' + w.maxZ.h + '% · 경보 기준 넘음'
        : w.maxZ.level === 'warn' ? w.maxZ.name + ' 습도 ' + w.maxZ.h + '% · 주의 기준 넘음'
        : w.longDoor ? w.longDoor.name + ' ' + w.longDoor.openMin + '분째 열림'
        : tempOut ? '온도가 관리 범위를 벗어남'
        : '모든 값이 기준 안에 있음';
      w.doorText = w.openN ? w.openN + '/' + w.doors.length + ' 열림' : '모두 닫힘';
    });
    d.events.forEach(function (e) {
      var w = d.warehouses.find(function (x) { return x.id === e.wh; });
      e.whName = w ? w.name : e.wh;
    });
    return d;
  }

  /* ---------- 그래프 ---------- */
  // lines: [{ pts:[[ts,v]], color, dash, width, axis:'L'|'R' }]
  function chart(o) {
    var X0 = 44, X1 = 596, Y0 = 150, Y1 = 14, t0 = o.t0, t1 = o.t1;
    var x = function (ts) { return X0 + (ts - t0) / (t1 - t0) * (X1 - X0); };
    var y = function (v, r) { v = Math.max(r[0], Math.min(r[1], v)); return Y0 - (v - r[0]) / (r[1] - r[0]) * (Y0 - Y1); };
    var s = '<svg class="chart" viewBox="0 0 640 180" role="img" aria-label="' + esc(o.label) + '">';
    s += '<g stroke="#E6EBF2">';
    for (var i = 0; i < 4; i++) { var gy = Y0 - i * (Y0 - Y1) / 3; s += '<line x1="' + X0 + '" y1="' + gy.toFixed(1) + '" x2="' + X1 + '" y2="' + gy.toFixed(1) + '"/>'; }
    s += '</g><g font-size="11" fill="#4A5B70">';
    for (i = 0; i < 4; i++) {
      var ly = (Y0 - i * (Y0 - Y1) / 3 + 4).toFixed(1);
      s += '<text x="36" y="' + ly + '" text-anchor="end">' + Math.round(o.L[0] + i * (o.L[1] - o.L[0]) / 3) + o.Lunit + '</text>';
      if (o.R) s += '<text x="604" y="' + ly + '">' + Math.round(o.R[0] + i * (o.R[1] - o.R[0]) / 3) + o.Runit + '</text>';
    }
    for (i = 0; i <= 4; i++) {
      var tt = t0 + i * (t1 - t0) / 4;
      s += '<text x="' + x(tt).toFixed(1) + '" y="172" text-anchor="' + (i === 0 ? 'start' : i === 4 ? 'end' : 'middle') + '">' + (i === 4 ? '지금' : hm(tt)) + '</text>';
    }
    s += '</g>';
    (o.marks || []).forEach(function (m) {
      var my = y(m.v, o.L).toFixed(1);
      s += '<line x1="' + X0 + '" y1="' + my + '" x2="' + X1 + '" y2="' + my + '" stroke="' + m.color + '" stroke-dasharray="5 4"/>';
      s += '<text x="602" y="' + (Number(my) + 4) + '" font-size="11" fill="' + m.color + '">' + m.text + '</text>';
    });
    o.lines.forEach(function (ln) {
      var r = ln.axis === 'R' ? o.R : o.L;
      var p = ln.pts.map(function (q) { return x(q[0]).toFixed(1) + ',' + y(q[1], r).toFixed(1); }).join(' ');
      s += '<polyline points="' + p + '" fill="none" stroke="' + ln.color + '" stroke-width="' + (ln.width || 2) + '"' + (ln.dash ? ' stroke-dasharray="' + ln.dash + '"' : '') + ' stroke-linejoin="round"/>';
    });
    return s + '</svg>';
  }
  function spark(w) {
    var a = w.history.map(function (p) { return p.h; }), lo = Math.min.apply(null, a), hi = Math.max.apply(null, a);
    var p = a.map(function (v, i) { return (i * 120 / (a.length - 1)).toFixed(1) + ',' + (28 - (v - lo) / ((hi - lo) || 1) * 24).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + p + '" fill="none" stroke="' + w.color + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }
  function swatch(color, dash) { return '<svg class="sw" viewBox="0 0 18 4" aria-hidden="true"><line x1="0" y1="2" x2="18" y2="2" stroke="' + color + '" stroke-width="3"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/></svg>'; }

  /* ---------- 조각 ---------- */
  function head(title, sub) {
    return '<div class="head"><div><h1>' + esc(title) + '</h1><p class="sub">' + esc(sub) + '</p></div>' +
      '<div class="meta"><span class="chip demo">데모 · 가상 데이터</span><span>' + hm(data.now) + ' 갱신</span></div></div>';
  }
  function kpi(label, value, unit, sub, cls) {
    return '<div class="panel kpi"><div class="k-label">' + label + '</div><div class="k-val ' + (cls || '') + '">' + value + '<span class="k-unit">' + unit + '</span></div><div class="k-sub">' + sub + '</div></div>';
  }
  function whCard(w) {
    return '<a class="panel wh" href="#wh-' + w.id + '">' +
      '<div class="wh-top"><div><div class="wh-name">' + esc(w.name) + '</div><div class="k-sub">' + w.kind + ' · ' + w.zones.length + '구역</div></div>' + chip(w.level) + '</div>' +
      '<div class="wh-nums"><div><div class="k-label">온도</div><div class="wh-num">' + f1(w.avgT) + '℃</div></div>' +
      '<div><div class="k-label">습도</div><div class="wh-num">' + w.avgH + '%</div></div>' +
      '<div><div class="k-label">문</div><div class="wh-door">' + w.doorText + '</div></div></div>' +
      spark(w) + '<div class="k-sub">' + esc(w.note) + '</div></a>';
  }
  function eventRows(list) {
    if (!list.length) return '<p class="empty">해당하는 기록이 없습니다.</p>';
    return list.map(function (e) {
      return '<div class="ev"><span class="ev-t">' + hm(e.ts) + '</span><span class="chip sm ' + e.level + '">' + ST[e.level] + '</span><span class="ev-x"><b>' + esc(e.whName) + '</b> · ' + esc(e.text) + '</span></div>';
    }).join('');
  }

  /* ---------- 화면 ---------- */
  function viewAll() {
    var ws = data.warehouses, zones = [], doors = 0, open = 0, long = 0;
    ws.forEach(function (w) { zones = zones.concat(w.zones); doors += w.doors.length; open += w.openN; if (w.longDoor) long += w.doors.filter(function (x) { return x.long; }).length; });
    var alarm = ws.filter(function (w) { return w.level === 'alarm'; }).length, warn = ws.filter(function (w) { return w.level === 'warn'; }).length;
    var h0 = ws[0].history;
    return head('전체 현황', '창고 ' + ws.length + '곳 · 센서 노드 ' + zones.length + '대 · 문 ' + doors + '개') +
      '<div class="grid kpis">' +
      kpi('평균 온도', f1(mean(ws.map(function (w) { return w.avgT; }))), '℃', '관리 범위 ' + L.tempMin + '~' + L.tempMax + '℃') +
      kpi('평균 습도', Math.round(mean(zones.map(function (z) { return z.h; }))), '%', '주의 ' + L.humWarn + '% · 경보 ' + L.humAlarm + '%') +
      kpi('열린 문', open, ' / ' + doors + '개', L.doorWarnMin + '분 넘게 열린 문 ' + long + '개') +
      kpi('지금 경보', alarm, '건', '주의 ' + warn + '건', alarm ? 'c-alarm' : '') +
      '</div><div class="grid cards">' + ws.map(whCard).join('') + '</div>' +
      '<div class="row"><div class="panel grow2"><div class="p-head"><h2>24시간 습도 추이</h2><div class="legend">' +
      ws.map(function (w) { return '<span>' + swatch(w.color, w.dash) + w.short + '</span>'; }).join('') + '</div></div>' +
      chart({
        label: '창고 ' + ws.length + '곳의 지난 24시간 평균 습도', t0: h0[0].ts, t1: h0[h0.length - 1].ts, L: [30, 90], Lunit: '%',
        marks: [{ v: L.humWarn, color: '#8A5200', text: '주의' }, { v: L.humAlarm, color: '#A8231C', text: '경보' }],
        lines: ws.map(function (w) { return { pts: w.history.map(function (p) { return [p.ts, p.h]; }), color: w.color, dash: w.dash, width: w.level === 'alarm' ? 2.5 : 2 }; })
      }) + '</div><div class="panel grow1"><div class="p-head"><h2>최근 기록</h2><a class="more" href="#events">모두 보기</a></div>' + eventRows(data.events.slice(0, 6)) + '</div></div>';
  }

  function viewList() {
    return head('창고', '창고를 누르면 구역별 현황을 볼 수 있습니다') + '<div class="grid cards">' + data.warehouses.map(whCard).join('') + '</div>';
  }

  function viewWh(w) {
    var h = w.history;
    var doors = w.doors.map(function (d) {
      var cls = d.long ? 'warn' : d.open ? 'open' : 'closed';
      var note = d.open ? d.openMin + '분째 열림 · ' + hm(d.since) + '부터' : d.since ? '마지막으로 닫힌 시각 ' + hm(d.since) : '24시간 동안 열린 적 없음';
      return '<div class="door"><svg class="door-i ' + cls + '" viewBox="0 0 22 22" aria-hidden="true"><path d="M5 19V4h12v15M3 19h16M13.5 11.5v1"/></svg>' +
        '<div class="door-x"><div class="door-n">' + esc(d.name) + '</div><div class="k-sub">' + note + '</div></div><span class="chip ' + cls + '">' + (d.open ? '열림' : '닫힘') + '</span></div>';
    }).join('');
    var rows = w.zones.map(function (z) {
      var n = z.node;
      return '<tr><th scope="row">' + n.id + '</th><td>' + z.name + ' 랙 상단</td><td>' + f1(z.t) + '℃</td><td class="h-' + z.level + '">' + z.h + '%</td><td>' + n.bat + '%</td><td>' + n.rssi + ' dBm</td><td>' + (n.seenMin ? n.seenMin + '분 전' : '방금') + '</td></tr>';
    }).join('');
    return head(w.name, w.kind + ' · 센서 노드 ' + w.zones.length + '대 · 문 ' + w.doors.length + '개') +
      '<div class="grid kpis">' +
      '<div class="panel kpi"><div class="k-label">상태</div><div class="k-state">' + chip(w.level, true) + '</div><div class="k-sub">' + esc(w.note) + '</div></div>' +
      kpi('온도 (평균)', f1(w.avgT), '℃', '구역별 ' + f1(w.minT) + '~' + f1(w.maxT) + '℃') +
      kpi('습도 (평균)', w.avgH, '%', '최고 ' + w.maxZ.name + ' ' + w.maxZ.h + '%') +
      kpi('열린 문', w.openN, ' / ' + w.doors.length + '개', L.doorWarnMin + '분 넘으면 주의') +
      '</div><div class="row"><div class="panel grow2"><div class="p-head"><h2>구역별 습도 지도</h2></div><div class="zmap">' +
      w.zones.map(function (z) { return '<div class="zone ' + zoneClass(z.h) + '"><div class="z-n">' + z.name + '</div><div class="z-h">' + z.h + '%</div><div class="z-t">' + f1(z.t) + '℃</div></div>'; }).join('') +
      '</div><div class="legend zl"><span><i class="z1"></i>50% 미만</span><span><i class="z2"></i>50~57%</span><span><i class="z3"></i>58~' + (L.humWarn - 1) + '%</span><span><i class="z4"></i>' + L.humWarn + '~' + (L.humAlarm - 1) + '% 주의</span><span><i class="z5"></i>' + L.humAlarm + '% 이상 경보</span></div></div>' +
      '<div class="panel grow1"><div class="p-head"><h2>문 개폐</h2></div>' + doors + '</div></div>' +
      '<div class="row"><div class="panel grow2"><div class="p-head"><h2>24시간 추이</h2><div class="legend"><span>' + swatch('#1F5EFF', '') + '습도 % (왼쪽 눈금)</span><span>' + swatch('#C2410C', '6 4') + '온도 ℃ (오른쪽 눈금)</span></div></div>' +
      chart({
        label: w.name + '의 지난 24시간 평균 습도와 온도', t0: h[0].ts, t1: h[h.length - 1].ts, L: [30, 90], Lunit: '%', R: [0, 30], Runit: '℃',
        lines: [{ pts: h.map(function (p) { return [p.ts, p.h]; }), color: '#1F5EFF', width: 2.5 }, { pts: h.map(function (p) { return [p.ts, p.t]; }), color: '#C2410C', dash: '6 4', axis: 'R' }]
      }) + '</div><div class="panel grow1"><div class="p-head"><h2>경보 기준</h2></div>' +
      '<div class="lim"><span>습도 주의</span><b class="c-warn">' + L.humWarn + '% 이상</b></div><div class="lim"><span>습도 경보</span><b class="c-alarm">' + L.humAlarm + '% 이상</b></div>' +
      '<div class="lim"><span>온도 관리 범위</span><b>' + L.tempMin + '~' + L.tempMax + '℃</b></div><div class="lim"><span>문 열림 주의</span><b>' + L.doorWarnMin + '분 넘게 열림</b></div></div></div>' +
      '<div class="panel"><div class="p-head"><h2>센서 노드</h2></div><div class="tscroll"><table class="t"><thead><tr><th scope="col">노드</th><th scope="col">위치</th><th scope="col">온도</th><th scope="col">습도</th><th scope="col">배터리</th><th scope="col">신호</th><th scope="col">마지막 수신</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<div class="panel"><div class="p-head"><h2>이 창고의 최근 기록</h2></div>' + eventRows(data.events.filter(function (e) { return e.wh === w.id; }).slice(0, 8)) + '</div>';
  }

  function viewEvents() {
    var list = data.events.filter(function (e) { return evFilter === 'all' || e.level === evFilter; });
    var btn = function (id, label) { return '<button class="fbtn" data-f="' + id + '" aria-pressed="' + (evFilter === id) + '">' + label + '</button>'; };
    return head('경보 이력', '지난 24시간 · ' + list.length + '건') +
      '<div class="filters">' + btn('all', '전체') + btn('alarm', '경보') + btn('warn', '주의') + btn('info', '기록') + '</div>' +
      '<div class="panel">' + eventRows(list.slice(0, 120)) + '</div>';
  }

  function viewSoon(title) {
    return head(title, '다음 단계에서 만들 화면입니다') +
      '<div class="panel soon"><h2>준비 중</h2><p>이 화면은 아직 만들지 않았습니다. 예정된 내용은 다음과 같습니다.</p><ul>' +
      '<li>센서 관리: 노드 주소·설치 위치 표, 신호 세기 지도</li><li>리포트: 월간 온습도·경보 요약</li><li>설정: 창고별 경보 기준값, 알림 받는 사람</li></ul></div>';
  }

  /* ---------- 메뉴 ---------- */
  function route() { return (location.hash || '#all').slice(1); }
  function renderNav() {
    var r = route(), ws = data.warehouses;
    var item = function (href, label, level) {
      var cur = r === href ? ' aria-current="page"' : '';
      var badge = level && level !== 'ok' ? '<span class="n-badge">' + ST[level] + '</span>' : '';
      return '<a class="n-item" href="#' + href + '"' + cur + '><span class="n-dot ' + (level || 'all') + '"></span><span class="n-label">' + esc(label) + '</span>' + badge + '</a>';
    };
    $('#side').innerHTML =
      '<div class="brand"><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M4 13 15 5l11 8v12H4zM11 19a5.5 5.5 0 0 1 8 0M13.4 21.6a2.2 2.2 0 0 1 3.2 0"/></svg><div><div class="b-name">창고 환경 모니터링</div><div class="b-sub">온도 · 습도 · 문 개폐</div></div></div>' +
      '<div class="n-group"><div class="n-title">현황</div>' + item('all', '전체 현황') + ws.map(function (w) { return item('wh-' + w.id, w.name, w.level); }).join('') + '</div>' +
      '<div class="n-group"><div class="n-title">기록</div>' + item('events', '경보 이력') + '</div>' +
      '<div class="n-group"><div class="n-title">다음 단계 (예정)</div><span class="n-off">센서 관리</span><span class="n-off">리포트</span><span class="n-off">설정</span></div>' +
      '<div class="n-foot">BKIC · 문의 jcgu99@bkic.kr</div>';
    var tab = function (href, label, icon, on) {
      return '<a class="tab" href="#' + href + '"' + (on ? ' aria-current="page"' : '') + '><svg viewBox="0 0 20 20" aria-hidden="true">' + icon + '</svg>' + label + '</a>';
    };
    $('#tabs').innerHTML =
      tab('all', '전체', '<path d="M3 9 10 3.5 17 9v8H3z"/>', r === 'all') +
      tab('list', '창고', '<path d="M3 4h6v6H3zM11 4h6v6h-6zM3 12h6v5H3zM11 12h6v5h-6z"/>', r === 'list' || r.indexOf('wh-') === 0) +
      tab('events', '경보', '<path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 17.5a1.6 1.6 0 0 0 3 0"/>', r === 'events') +
      tab('settings', '설정', '<circle cx="10" cy="10" r="2.5"/><path d="M10 3v2M10 15v2M3 10h2M15 10h2M5 5l1.5 1.5M13.5 13.5 15 15M15 5l-1.5 1.5M6.5 13.5 5 15"/>', r === 'settings');
  }

  function render() {
    if (!data) return;
    var r = route(), html;
    var w = r.indexOf('wh-') === 0 ? data.warehouses.find(function (x) { return x.id === r.slice(3); }) : null;
    if (w) html = viewWh(w);
    else if (r === 'list') html = viewList();
    else if (r === 'events') html = viewEvents();
    else if (r === 'settings') html = viewSoon('설정');
    else html = viewAll();
    $('#main').innerHTML = html;
    renderNav();
    document.title = (w ? w.name : r === 'events' ? '경보 이력' : r === 'list' ? '창고' : '전체 현황') + ' · 창고 환경 모니터링';
  }

  function refresh() {
    return window.LogisData.load().then(function (d) { data = derive(d); render(); })
      .catch(function (err) { $('#main').innerHTML = '<div class="panel soon"><h2>데이터를 불러오지 못했습니다</h2><p>잠시 뒤 자동으로 다시 시도합니다.</p></div>'; if (window.console) console.error(err); });
  }

  window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.fbtn') : null;
    if (b) { evFilter = b.getAttribute('data-f'); render(); }
  });
  refresh();
  setInterval(refresh, CFG.refreshSec * 1000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
