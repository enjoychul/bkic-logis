/* 창고 환경 관제 화면 (/v5/). 값은 다른 화면과 같은 데이터(js/data-mock.js)를 쓴다.
   가운데 원 안의 3D 는 three-scene.js 가 그리고, 이 파일은 양옆 칸·지표·원 둘레를 그린다. */
(function () {
  'use strict';
  var C = window.LogisCore, CFG = C.CFG, L = C.L, ST = C.ST, esc = C.esc, hm = C.hm, f1 = C.f1, derive = C.derive;
  var $ = function (s) { return document.querySelector(s); };
  var data = null, sel = -1, lastWh = '';
  var S = { ok: '#3FD8F0', warn: '#F7B93E', alarm: '#FF5C93' };
  var WC = { la: '#3FD8F0', lb: '#A78BFA', ma: '#3DDC97', mb: '#F7B93E' };   // 창고별 선 색
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];


  /* 제목 앞 아이콘 (선으로 그린 작은 그림). ic('이름', '색') → 둥근 배지 */
  var ICON = {
    wh: '<path d="M3 10 12 4l9 6v10H3z"/><path d="M8 20v-6h8v6M8 17h8"/>',
    drop: '<path d="M12 3.5c3.2 4 5.5 6.9 5.5 10a5.5 5.5 0 0 1-11 0c0-3.1 2.3-6 5.5-10z"/>',
    temp: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 17v-6"/>',
    door: '<path d="M6 21V4h10v17M4 21h16"/><path d="M13 12.5h.01"/>',
    chart: '<path d="M4 19h16"/><path d="M4 15l5-5 4 3 7-8"/>',
    pie: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/>',
    ai: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    node: '<path d="M5 12.5a10 10 0 0 1 14 0M8 15.5a6 6 0 0 1 8 0"/><circle cx="12" cy="18.5" r="1.2"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
  };
  function ic(name, tone, small) { return '<span class="ic' + (tone ? ' ' + tone : '') + (small ? ' sm' : '') + '" aria-hidden="true"><svg viewBox="0 0 24 24">' + ICON[name] + '</svg></span>'; }

  /* ---------- 작은 그림 도구 ---------- */
  function spark(vals, col, lo, hi) {
    var n = vals.length, mn = lo != null ? lo : Math.min.apply(null, vals) - 0.5, mx = hi != null ? hi : Math.max.apply(null, vals) + 0.5;
    var pts = vals.map(function (v, i) { return (i * 140 / (n - 1)).toFixed(1) + ',' + (24 - (v - mn) / (mx - mn) * 21).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 140 26" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,26 ' + pts + ' 140,26" fill="' + col + '" fill-opacity="0.14"/><polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>';
  }
  function ringSvg(score, col, label) {
    var c = 2 * Math.PI * 38;
    return '<svg viewBox="0 0 92 92" role="img" aria-label="' + esc(label) + '"><circle cx="46" cy="46" r="38" fill="none" stroke="#143140" stroke-width="6"/>' +
      '<circle cx="46" cy="46" r="38" fill="none" stroke="' + col + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + (c * score / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 46 46)"/>' +
      '<text x="46" y="52" text-anchor="middle" font-size="26" font-weight="300" font-family="Outfit, sans-serif" fill="#fff">' + score + '</text><text x="46" y="68" text-anchor="middle" font-size="10" fill="#6C8A97">/ 100</text></svg>';
  }
  function arcPath(r, a0, a1) { // 각도: 12시 = 0, 시계 방향
    var p = function (a) { var t = (a - 90) * Math.PI / 180; return (500 + r * Math.cos(t)).toFixed(1) + ' ' + (500 + r * Math.sin(t)).toFixed(1); };
    return 'M' + p(a0) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + p(a1);
  }
  function polar(r, a) { var t = (a - 90) * Math.PI / 180; return [500 + r * Math.cos(t), 500 + r * Math.sin(t)]; }

  /* AI 계산 (시안용 가상): 지금 값과 최근 1시간 흐름으로 점수와 앞으로의 습도를 낸다 */
  function aiModel(w) {
    var h = w.history, n = h.length, slope = h[n - 1].h - h[n - 5].h;
    var f = function (k) { return Math.round(Math.max(20, Math.min(98, w.avgH + slope * k))); };
    var score = 100 - Math.max(0, w.maxZ.h - 55) * 2.2 - Math.max(0, f(2) - 60) - w.doors.reduce(function (a, x) { return a + (x.long ? 12 : x.openMin >= 10 ? 6 : 0); }, 0);
    score = Math.round(Math.max(5, Math.min(100, score)));
    var lv = score >= 80 ? 'ok' : score >= 60 ? 'warn' : 'alarm';
    var todo = w.maxZ.level !== 'ok' ? w.maxZ.name + ' 환기·제습 상태를 확인하세요. 같은 줄 구역도 함께 오르는 중인지 보세요.'
      : w.longDoor ? w.longDoor.name + '이(가) ' + w.longDoor.openMin + '분째 열려 있습니다. 작업이 끝났으면 닫아 주세요.'
      : '지금은 할 일이 없습니다. 다음 점검은 정해진 순회 때 하면 됩니다.';
    return { score: score, lv: lv, name: { ok: '정상', warn: '관찰', alarm: '점검 권장' }[lv], f1: f(1), f2: f(2), f4: f(4), slope: slope, todo: todo };
  }

  function current() {
    var r = (location.hash || '').slice(1), ws = data.warehouses;
    var w = r.indexOf('wh-') === 0 ? ws.find(function (x) { return x.id === r.slice(3); }) : null;
    return w || ws.find(function (x) { return x.level === 'alarm'; }) || ws.find(function (x) { return x.level === 'warn'; }) || ws[0];
  }

  /* ---------- 화면 ---------- */
  function render() {
    if (!data) return;
    var ws = data.warehouses, w = current(), d = new Date(data.now), ai = aiModel(w);
    if (w.id !== lastWh) { sel = -1; lastWh = w.id; }
    var zones = [], nodes = [], doorsAll = [];
    ws.forEach(function (x) { zones = zones.concat(x.zones); doorsAll = doorsAll.concat(x.doors); });
    zones.forEach(function (z) { nodes.push(z.node); });
    var cnt = { ok: 0, warn: 0, alarm: 0 }; zones.forEach(function (z) { cnt[z.level]++; });
    var longN = doorsAll.filter(function (x) { return x.long; }).length, openN = doorsAll.filter(function (x) { return x.open; }).length;
    var online = nodes.filter(function (n) { return n.seenMin <= 10; }).length;
    var allH = Math.round(C.mean(zones.map(function (z) { return z.h; }))), allT = C.mean(zones.map(function (z) { return z.t; }));
    var hist = ws[0].history.map(function (q, i) { return { ts: q.ts, h: C.mean(ws.map(function (x) { return x.history[i].h; })), t: C.mean(ws.map(function (x) { return x.history[i].t; })) }; });
    var last = hist.slice(-25);

    /* 위 막대 */
    $('#top').innerHTML =
      '<span class="brand"><svg viewBox="0 0 26 26" aria-hidden="true"><path d="M13 2 23 7.5v11L13 24 3 18.5v-11z" fill="none" stroke="#3FD8F0" stroke-width="1.8"/><path d="M8 11h10M8 15h10M10 11v8M16 11v8" stroke="#3FD8F0" stroke-width="1.4"/></svg>LOGIS <small>창고 환경 관제</small></span>' +
      '<nav class="menu" aria-label="화면"><a href="../" aria-current="page">관제 화면</a><a href="../v3/">창고별 보기</a><a href="../v4/">3D 보기</a><a href="../m/">휴대폰 화면</a></nav>' +
      '<span class="link"><i></i><span class="live">연결됨</span> LoRa 게이트웨이 · 노드 ' + online + '/' + nodes.length + ' 응답 · 가상 데이터</span>' +
      '<span class="clock"><b>' + hm(data.now) + '</b><span>' + d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + ' (' + DAYS[d.getDay()] + ')</span></span>';

    /* 왼쪽: 창고 메뉴 · 구역 습도 · 문 */
    var whs = ws.map(function (x) {
      return '<a class="wh" href="#wh-' + x.id + '"' + (x.id === w.id ? ' aria-current="page"' : '') + '><span class="dot ' + (x.level === 'ok' ? '' : x.level) + '"></span>' +
        '<span class="nm">' + esc(x.name) + '</span><span class="hv ' + (x.maxZ.level === 'ok' ? '' : x.maxZ.level) + '">' + x.avgH + '<small>%</small></span>' +
        '<span class="sub">' + f1(x.avgT) + '℃ · 문 ' + x.doorText + ' · ' + (x.level === 'ok' ? '정상' : ST[x.level]) + '</span></a>';
    }).join('');
    var zr = w.zones.map(function (z, k) {
      var pc = Math.max(3, Math.min(100, (z.h - 30) / 60 * 100));
      return '<button class="zr" data-z="' + k + '" aria-pressed="' + (k === sel) + '"><span>' + esc(z.name) + '</span><span class="bar"><i class="' + (z.level === 'ok' ? '' : z.level) + '" style="width:' + pc.toFixed(0) + '%"></i><u style="left:' + ((L.humWarn - 30) / 60 * 100).toFixed(1) + '%"></u><u style="left:' + ((L.humAlarm - 30) / 60 * 100).toFixed(1) + '%"></u></span><span class="v ' + (z.level === 'ok' ? '' : z.level) + '">' + z.h + '% · ' + f1(z.t) + '℃</span></button>';
    }).join('');
    var dr = w.doors.map(function (x) {
      return '<div class="dr"><span>' + esc(x.name) + '</span><span class="tagd ' + (x.long ? 'warn' : x.open ? 'ok' : 'dim') + '">' + (x.open ? '열림 ' + x.openMin + '분' : '닫힘') + '</span>' +
        '<span class="t">' + (x.open ? hm(x.since) + '부터 열려 있음' : x.since ? hm(x.since) + '에 닫음' : '오늘 안 열림') + '</span></div>';
    }).join('');
    $('#left').innerHTML =
      '<div class="card"><div class="hd">' + ic('wh') + '<b>창고</b><span>눌러서 가운데 그림 바꾸기</span></div>' + whs + '</div>' +
      '<div class="card"><div class="hd">' + ic('drop') + '<b>' + esc(w.short) + ' 구역 습도</b><span>눈금 ' + L.humWarn + ' · ' + L.humAlarm + '%</span></div>' + zr + '</div>' +
      '<div class="card grow"><div class="hd">' + ic('door', 'g') + '<b>문 개폐</b><span>' + L.doorWarnMin + '분 넘으면 주의</span></div><div class="body">' + dr + '</div></div>';

    /* 가운데: 원 둘레 · 지표 */
    // 원 둘레: 가는 선 하나와 천천히 도는 점선 하나만 (화려한 눈금·호는 뺌)
    $('#rings').innerHTML = '<svg viewBox="0 0 1000 1000" aria-hidden="true">' +
      '<circle cx="500" cy="500" r="438" fill="none" stroke="#1F5566" stroke-width="1.5"/>' +
      '<g class="spin"><circle cx="500" cy="500" r="462" fill="none" stroke="#2E8DA3" stroke-width="1.6" stroke-dasharray="3 14"/></g></svg>';

    var KI = { '전체 평균 습도': ic('drop', '', 1), '전체 평균 온도': ic('temp', 'g', 1), '지금 걸린 경보': ic('bell', 'p', 1), '열린 문': ic('door', 'g', 1), '2시간 뒤 습도 (AI)': ic('ai', 'v', 1), '센서 노드 응답': ic('node', 'g', 1) };
    var kpi = function (pos, k, n, unit, cls, sp, s) {
      return '<div class="kpi" style="' + pos + '"><div class="k">' + (KI[k] || '') + k + '</div><div class="n ' + (cls || '') + '">' + n + '<small>' + unit + '</small></div>' + (sp || '') + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
    };
    $('#stageInfo').innerHTML =
      '<div class="s-title"><h1>' + esc(w.name) + '</h1><p><span class="' + w.level + '">' + ST[w.level] + '</span> · ' + esc(w.note) + '</p></div>' +
      kpi('left:4px;bottom:120px', '전체 평균 습도', allH, '%', '', spark(last.map(function (q) { return q.h; }), '#3FD8F0')) +
      kpi('left:4px;bottom:0', '전체 평균 온도', f1(allT), '℃', '', spark(last.map(function (q) { return q.t; }), '#3DDC97')) +
      kpi('right:4px;top:0', '지금 걸린 경보', '<span class="lab">경보</span><span class="alarm">' + cnt.alarm + '</span><span class="sep">·</span><span class="lab">주의</span><span class="warn">' + (cnt.warn + longN) + '</span>', '', '', '', '구역 ' + zones.length + '곳 · 문 ' + doorsAll.length + '개 기준') +
      kpi('right:4px;top:102px', '열린 문', openN, '/' + doorsAll.length, longN ? 'warn' : '', '', longN ? longN + '개가 ' + L.doorWarnMin + '분 넘게 열림' : '오래 열린 문 없음') +
      kpi('right:4px;bottom:120px', '2시간 뒤 습도 (AI)', ai.f2, '%', ai.f2 >= L.humAlarm ? 'alarm' : ai.f2 >= L.humWarn ? 'warn' : '', spark(w.history.slice(-17).map(function (q) { return q.h; }).concat([ai.f1, ai.f2]), '#A78BFA'), esc(w.short) + ' 기준 · ' + (ai.slope > 0 ? '오르는 중' : ai.slope < 0 ? '내리는 중' : '그대로')) +
      kpi('right:4px;bottom:0', '센서 노드 응답', online, '/' + nodes.length, online < nodes.length ? 'warn' : '', '', 'LoRa · 5분마다 보고') +
      '<div class="k-btns"><button data-spin aria-pressed="' + (window.Wh3D ? window.Wh3D.spinning() : true) + '">천천히 돌리기</button><button data-home>처음 시점</button></div>';
    if (window.Wh3D) window.Wh3D.update(w, sel); else window.Wh3DPending = [w, sel];

    /* 가운데 아래: 창고별 24시간 · 구역 상태 비율 */
    trendArgs = {
      label: '창고별 지난 24시간 평균 습도', t0: ws[0].history[0].ts, t1: ws[0].history[ws[0].history.length - 1].ts, L: [30, 90], Lunit: '%', gridColor: '#143140', textColor: '#6C8A97',
      marks: [{ v: L.humWarn, color: '#F7B93E', text: '주의' }, { v: L.humAlarm, color: '#FF5C93', text: '경보' }],
      lines: ws.map(function (x) { return { pts: x.history.map(function (q) { return [q.ts, q.h]; }), color: WC[x.id], width: x.id === w.id ? 2.6 : 1.4, fill: x.id === w.id }; })
    };
    var tot = zones.length, C2 = 2 * Math.PI * 56, off = 0, segs = '';
    ['ok', 'warn', 'alarm'].forEach(function (k) {
      var len = C2 * cnt[k] / tot; if (!len) return;
      segs += '<circle cx="74" cy="74" r="56" fill="none" stroke="' + S[k] + '" stroke-width="16" stroke-dasharray="' + Math.max(0, len - 3).toFixed(1) + ' ' + C2.toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 74 74)"/>';
      off += len;
    });
    $('#lower').innerHTML =
      '<div class="card"><div class="hd">' + ic('chart') + '<b>창고별 습도 24시간</b><span>15분 평균</span></div><div class="legend">' +
      ws.map(function (x) { return '<span><i style="background:' + WC[x.id] + '"></i>' + esc(x.name) + '</span>'; }).join('') + '</div><div class="cbox" id="cbox"></div></div>' +
      '<div class="card"><div class="hd">' + ic('pie', 'g') + '<b>구역 상태</b><span>전체 ' + tot + '곳</span></div><div class="donut">' +
      '<svg viewBox="0 0 148 148" role="img" aria-label="구역 상태 비율: 정상 ' + cnt.ok + ', 주의 ' + cnt.warn + ', 경보 ' + cnt.alarm + '"><circle cx="74" cy="74" r="56" fill="none" stroke="#122C39" stroke-width="16"/>' + segs +
      '<text x="74" y="74" text-anchor="middle" font-size="31" font-weight="300" font-family="Outfit, sans-serif" fill="#fff">' + Math.round(cnt.ok / tot * 100) + '%</text><text x="74" y="94" text-anchor="middle" font-size="12" fill="#6C8A97">정상 구역</text></svg>' +
      '<div class="dl"><div><i style="background:' + S.ok + '"></i>정상<b>' + cnt.ok + '</b></div><div><i style="background:' + S.warn + '"></i>주의 (' + L.humWarn + '% 이상)<b class="warn">' + cnt.warn + '</b></div><div><i style="background:' + S.alarm + '"></i>경보 (' + L.humAlarm + '% 이상)<b class="alarm">' + cnt.alarm + '</b></div></div></div></div>';

    /* 오른쪽: AI 분석 · 경보 · 센서 노드 · 기록 */
    var alerts = data.events.filter(function (e) { return e.level !== 'info'; }).slice(0, 3).map(function (e) {
      return '<div class="al"><i class="' + e.level + '"></i><div><div class="x">' + esc(e.text) + '</div><div class="w">' + esc(e.whName) + ' · ' + ST[e.level] + '</div></div><time>' + hm(e.ts) + '</time></div>';
    }).join('') || '<p class="dim">경보가 없습니다.</p>';
    var nds = w.zones.map(function (z) {
      var n = z.node, bc = n.bat < 30 ? 'warn' : 'c';
      return '<div class="nd"><span>' + esc(n.id) + '</span><span class="bar"><i class="' + bc + '" style="width:' + n.bat + '%"></i></span><span class="v">' + n.bat + '% · ' + n.rssi + '</span></div>';
    }).join('');
    var logs = data.events.slice(0, 12).map(function (e) {
      return '<div class="lg"><time>' + hm(e.ts) + '</time><i class="' + (e.level === 'info' ? '' : e.level) + '"></i><span><span class="wn">' + esc(e.whName.replace('창고 ', '')) + '</span>' + esc(e.text) + '</span></div>';
    }).join('');
    $('#right').innerHTML =
      '<div class="card"><div class="hd">' + ic('ai', 'v') + '<b>AI 분석 · ' + esc(w.short) + '</b><span class="aiwork">Edge AI 게이트웨이<span class="aichip" role="img" aria-label="AI 작동 중"><svg viewBox="0 0 28 28" aria-hidden="true"><g class="pins"><path d="M9 2v4M14 2v4M19 2v4M9 22v4M14 22v4M19 22v4M2 9h4M2 14h4M2 19h4M22 9h4M22 14h4M22 19h4"/></g><rect class="body" x="6" y="6" width="16" height="16" rx="3.5"/><text x="14" y="17.6" text-anchor="middle">AI</text></svg></span></span></div>' +
      '<div class="ai">' + ringSvg(ai.score, S[ai.lv], 'AI 건강 점수 ' + ai.score + '점') + '<div><div class="lv ' + ai.lv + '">' + ai.name + '</div><p>가장 습한 곳 ' + esc(w.maxZ.name) + ' ' + w.maxZ.h + '%<br>최근 1시간 ' + (ai.slope > 0 ? '+' : '') + f1(ai.slope) + '%p</p></div></div>' +
      '<div class="fc"><div><span>1시간 뒤</span><b>' + ai.f1 + '%</b></div><div><span>2시간 뒤</span><b class="' + (ai.f2 >= L.humWarn ? 'warn' : '') + '">' + ai.f2 + '%</b></div><div><span>4시간 뒤</span><b class="' + (ai.f4 >= L.humAlarm ? 'alarm' : ai.f4 >= L.humWarn ? 'warn' : '') + '">' + ai.f4 + '%</b></div></div>' +
      '<p class="todo ' + (ai.lv === 'ok' ? 'ok' : '') + '">' + esc(ai.todo) + '</p></div>' +
      '<div class="card"><div class="hd">' + ic('bell', 'p') + '<b>경보</b><span>모든 창고 · 최근</span></div>' + alerts + '</div>' +
      '<div class="card"><div class="hd">' + ic('node', 'g') + '<b>센서 노드 · ' + esc(w.short) + '</b><span>배터리 · 신호 dBm</span></div>' + nds + '</div>' +
      '<div class="card grow"><div class="hd">' + ic('list', 'y') + '<b>실시간 기록</b><span>모든 창고</span></div><div class="body">' + logs + '</div></div>';
    document.title = w.name + ' · 창고 환경 관제';
    drawTrend();
  }
  /* 24시간 그래프를 칸 크기에 맞춰 그림 (글자 크기는 그대로, 그래프만 늘어남) */
  var trendArgs = null;
  function drawTrend() {
    var box = document.getElementById('cbox'); if (!box || !trendArgs) return;
    var r = box.getBoundingClientRect(); if (r.width < 50 || r.height < 50) return;
    trendArgs.w = Math.round(r.width); trendArgs.h = Math.round(r.height);
    box.innerHTML = C.chart(trendArgs);
  }
  var rt = null;
  new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(drawTrend, 80); }).observe(document.getElementById('lower'));

  function refresh() {
    return window.LogisData.load().then(function (d) { data = derive(d); render(); })
      .catch(function (err) { $('#stageInfo').innerHTML = '<p class="dim">데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도합니다.</p>'; if (window.console) console.error(err); });
  }
  window.Wh3DPick = function (k) { sel = sel === k ? -1 : k; render(); };
  window.addEventListener('hashchange', render);
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest('[data-spin]') && window.Wh3D) { window.Wh3D.spin(); return; }
    if (t.closest('[data-home]') && window.Wh3D) { window.Wh3D.reset(); return; }
    var z = t.closest('[data-z]');
    if (!z || z.closest('#gl')) return;
    var k = Number(z.getAttribute('data-z')); sel = sel === k ? -1 : k; render();
  });
  refresh();
  setInterval(refresh, CFG.refreshSec * 1000);
})();
