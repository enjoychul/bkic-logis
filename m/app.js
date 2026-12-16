/* 휴대폰 화면 (logis.bkic.kr/m/). PC 화면과 따로 고친다. 값 가공·그래프는 ../js/core.js, 데이터는 ../js/data-mock.js */
(function () {
  'use strict';
  var C = window.LogisCore, CFG = C.CFG, L = C.L, ST = C.ST;
  var esc = C.esc, hm = C.hm, mean = C.mean, f1 = C.f1, chip = C.chip, zoneClass = C.zoneClass, derive = C.derive, chart = C.chart, spark = C.spark, swatch = C.swatch, eventRows = C.eventRows;
  var $ = function (s) { return document.querySelector(s); };
  var data = null, evFilter = 'all';

  // 어두운 바탕에서 잘 보이는 창고별 선 색 (PC 화면과 따로 정함)
  var PALETTE = { la: '#38BDF8', lb: '#F5B942', ma: '#2DD4BF', mb: '#B79CFF' };
  var DARK = { gridColor: '#1E3350', textColor: '#8FA3BA' };
  var ICON = {
    temp: '<path d="M10 3a2 2 0 0 0-2 2v6.5a3.5 3.5 0 1 0 4 0V5a2 2 0 0 0-2-2z"/>',
    hum: '<path d="M10 3s5 5.2 5 8.6A5 5 0 0 1 5 11.6C5 8.2 10 3 10 3z"/>',
    door: '<path d="M5 17V4h10v13M3 17h14M12 10.5v1"/>',
    alarm: '<path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 17.5a1.6 1.6 0 0 0 3 0"/>'
  };
  function recolor(d) { d.warehouses.forEach(function (w) { w.color = PALETTE[w.id] || w.color; }); return d; }

  /* ---------- 조각 ---------- */
  function head(title, sub) {
    return '<div class="head"><div><h1>' + esc(title) + '</h1><p class="sub">' + esc(sub) + '</p></div>' +
      '<div class="meta"><span>' + hm(data.now) + ' 갱신</span></div></div>';
  }
  function kpi(label, value, unit, sub, cls, icon) {
    var ic = icon ? '<svg class="k-ic" viewBox="0 0 20 20" aria-hidden="true">' + ICON[icon] + '</svg>' : '';
    return '<div class="panel kpi"><div class="k-label">' + ic + label + '</div><div class="k-val ' + (cls || '') + '">' + value + '<span class="k-unit">' + unit + '</span></div><div class="k-sub">' + sub + '</div></div>';
  }
  function whCard(w) {
    return '<a class="panel wh" href="#wh-' + w.id + '">' +
      '<div class="wh-top"><div><div class="wh-name">' + esc(w.name) + '</div><div class="k-sub">' + w.kind + ' · ' + w.zones.length + '구역</div></div>' + chip(w.level) + '</div>' +
      '<div class="wh-nums"><div><div class="k-label">온도</div><div class="wh-num c-temp">' + f1(w.avgT) + '℃</div></div>' +
      '<div><div class="k-label">습도</div><div class="wh-num c-hum">' + w.avgH + '%</div></div>' +
      '<div><div class="k-label">문</div><div class="wh-door">' + w.doorText + '</div></div></div>' +
      spark(w, true) + '<div class="k-sub">' + esc(w.note) + '</div></a>';
  }
  /* ---------- 화면 ---------- */
  function viewAll() {
    var ws = data.warehouses, zones = [], doors = 0, open = 0, long = 0;
    ws.forEach(function (w) { zones = zones.concat(w.zones); doors += w.doors.length; open += w.openN; if (w.longDoor) long += w.doors.filter(function (x) { return x.long; }).length; });
    var alarm = ws.filter(function (w) { return w.level === 'alarm'; }).length, warn = ws.filter(function (w) { return w.level === 'warn'; }).length;
    var h0 = ws[0].history;
    return head('전체 현황', '창고 ' + ws.length + '곳 · 센서 노드 ' + zones.length + '대 · 문 ' + doors + '개') +
      '<div class="grid kpis">' +
      kpi('평균 온도', f1(mean(ws.map(function (w) { return w.avgT; }))), '℃', '관리 범위 ' + L.tempMin + '~' + L.tempMax + '℃', 'c-temp', 'temp') +
      kpi('평균 습도', Math.round(mean(zones.map(function (z) { return z.h; }))), '%', '주의 ' + L.humWarn + '% · 경보 ' + L.humAlarm + '%', 'c-hum', 'hum') +
      kpi('열린 문', open, ' / ' + doors + '개', L.doorWarnMin + '분 넘게 열린 문 ' + long + '개', '', 'door') +
      kpi('지금 경보', alarm, '건', '주의 ' + warn + '건', alarm ? 'c-alarm' : '', 'alarm') +
      '</div><div class="grid cards">' + ws.map(whCard).join('') + '</div>' +
      '<div class="row"><div class="panel grow2"><div class="p-head"><h2>24시간 습도 추이</h2><div class="legend">' +
      ws.map(function (w) { return '<span>' + swatch(w.color, w.dash) + w.short + '</span>'; }).join('') + '</div></div>' +
      chart({
        label: '창고 ' + ws.length + '곳의 지난 24시간 평균 습도', w: 400, h: 210, gridColor: DARK.gridColor, textColor: DARK.textColor, t0: h0[0].ts, t1: h0[h0.length - 1].ts, L: [30, 90], Lunit: '%',
        marks: [{ v: L.humWarn, color: '#FBBF24', text: '주의' }, { v: L.humAlarm, color: '#FF8A7E', text: '경보' }],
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
      kpi('온도 (평균)', f1(w.avgT), '℃', '구역별 ' + f1(w.minT) + '~' + f1(w.maxT) + '℃', 'c-temp', 'temp') +
      kpi('습도 (평균)', w.avgH, '%', '최고 ' + w.maxZ.name + ' ' + w.maxZ.h + '%', 'c-hum', 'hum') +
      kpi('열린 문', w.openN, ' / ' + w.doors.length + '개', L.doorWarnMin + '분 넘으면 주의', '', 'door') +
      '</div><div class="row"><div class="panel grow2"><div class="p-head"><h2>구역별 습도 지도</h2></div><div class="zmap">' +
      w.zones.map(function (z) { return '<div class="zone ' + zoneClass(z.h) + '"><div class="z-n">' + z.name + '</div><div class="z-h">' + z.h + '%</div><div class="z-t">' + f1(z.t) + '℃</div></div>'; }).join('') +
      '</div><div class="legend zl"><span><i class="z1"></i>50% 미만</span><span><i class="z2"></i>50~57%</span><span><i class="z3"></i>58~' + (L.humWarn - 1) + '%</span><span><i class="z4"></i>' + L.humWarn + '~' + (L.humAlarm - 1) + '% 주의</span><span><i class="z5"></i>' + L.humAlarm + '% 이상 경보</span></div></div>' +
      '<div class="panel grow1"><div class="p-head"><h2>문 개폐</h2></div>' + doors + '</div></div>' +
      '<div class="row"><div class="panel grow2"><div class="p-head"><h2>24시간 추이</h2><div class="legend"><span>' + swatch('#38BDF8', '') + '습도 % (왼쪽 눈금)</span><span>' + swatch('#F5B942', '6 4') + '온도 ℃ (오른쪽 눈금)</span></div></div>' +
      chart({
        label: w.name + '의 지난 24시간 평균 습도와 온도', w: 400, h: 210, gridColor: DARK.gridColor, textColor: DARK.textColor, t0: h[0].ts, t1: h[h.length - 1].ts, L: [30, 90], Lunit: '%', R: [0, 30], Runit: '℃',
        lines: [{ pts: h.map(function (p) { return [p.ts, p.h]; }), color: '#38BDF8', width: 2.5, fill: true }, { pts: h.map(function (p) { return [p.ts, p.t]; }), color: '#F5B942', dash: '6 4', axis: 'R' }]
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

  /* ---------- 아래 탭 ---------- */
  function route() { return (location.hash || '#all').slice(1); }
  function renderNav() {
    var r = route();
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
    $('#main').innerHTML = html + '<p class="foot"><a href="../" data-view="pc">PC 화면 보기</a> · BKIC · 문의 jcgu99@bkic.kr</p>';
    renderNav();
    document.title = (w ? w.name : r === 'events' ? '경보 이력' : r === 'list' ? '창고' : r === 'settings' ? '설정' : '전체 현황') + ' · 창고 모니터';
  }

  function refresh() {
    return window.LogisData.load().then(function (d) { data = recolor(derive(d)); render(); })
      .catch(function (err) { $('#main').innerHTML = '<div class="panel soon"><h2>데이터를 불러오지 못했습니다</h2><p>잠시 뒤 자동으로 다시 시도합니다.</p></div>'; if (window.console) console.error(err); });
  }

  window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.fbtn') : null;
    if (b) { evFilter = b.getAttribute('data-f'); render(); return; }
    var v = e.target.closest ? e.target.closest('[data-view]') : null;
    if (v) { try { if (v.getAttribute('data-view') === 'pc') localStorage.setItem('logis-view', 'pc'); else localStorage.removeItem('logis-view'); } catch (err) {} }
  });
  refresh();
  setInterval(refresh, CFG.refreshSec * 1000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('../sw.js').catch(function () {}); });
  }
})();
