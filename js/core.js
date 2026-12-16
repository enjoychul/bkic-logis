/* PC 화면과 휴대폰 화면이 함께 쓰는 부분: 값 가공, 그래프, 기록 줄. 화면 배치는 여기에 두지 않는다. */
(function () {
  'use strict';
  var CFG = window.LOGIS_CONFIG, L = CFG.limits, MIN = 60000;
  var ST = { ok: '정상', warn: '주의', alarm: '경보', info: '기록' };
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
    var W = o.w || 640, H = o.h || 180, X0 = 44, X1 = W - 44, Y0 = H - 30, Y1 = 14, t0 = o.t0, t1 = o.t1;
    var x = function (ts) { return X0 + (ts - t0) / (t1 - t0) * (X1 - X0); };
    var y = function (v, r) { v = Math.max(r[0], Math.min(r[1], v)); return Y0 - (v - r[0]) / (r[1] - r[0]) * (Y0 - Y1); };
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label) + '">';
    s += '<g stroke="' + (o.gridColor || '#E6EBF2') + '">';
    for (var i = 0; i < 4; i++) { var gy = Y0 - i * (Y0 - Y1) / 3; s += '<line x1="' + X0 + '" y1="' + gy.toFixed(1) + '" x2="' + X1 + '" y2="' + gy.toFixed(1) + '"/>'; }
    s += '</g><g font-size="11" fill="' + (o.textColor || '#4A5B70') + '">';
    for (i = 0; i < 4; i++) {
      var ly = (Y0 - i * (Y0 - Y1) / 3 + 4).toFixed(1);
      s += '<text x="36" y="' + ly + '" text-anchor="end">' + Math.round(o.L[0] + i * (o.L[1] - o.L[0]) / 3) + o.Lunit + '</text>';
      if (o.R) s += '<text x="' + (W - 36) + '" y="' + ly + '">' + Math.round(o.R[0] + i * (o.R[1] - o.R[0]) / 3) + o.Runit + '</text>';
    }
    for (i = 0; i <= 4; i++) {
      var tt = t0 + i * (t1 - t0) / 4;
      s += '<text x="' + x(tt).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (i === 0 ? 'start' : i === 4 ? 'end' : 'middle') + '">' + (i === 4 ? '지금' : hm(tt)) + '</text>';
    }
    s += '</g>';
    (o.marks || []).forEach(function (m) {
      var my = y(m.v, o.L).toFixed(1);
      s += '<line x1="' + X0 + '" y1="' + my + '" x2="' + X1 + '" y2="' + my + '" stroke="' + m.color + '" stroke-dasharray="5 4"/>';
      s += '<text x="' + (W - 38) + '" y="' + (Number(my) + 4) + '" font-size="11" fill="' + m.color + '">' + m.text + '</text>';
    });
    o.lines.forEach(function (ln) {
      var r = ln.axis === 'R' ? o.R : o.L;
      var p = ln.pts.map(function (q) { return x(q[0]).toFixed(1) + ',' + y(q[1], r).toFixed(1); }).join(' ');
      if (ln.fill) s += areaFill(ln.color, p + ' ' + X1 + ',' + Y0 + ' ' + X0 + ',' + Y0);
      s += '<polyline points="' + p + '" fill="none" stroke="' + ln.color + '" stroke-width="' + (ln.width || 2) + '"' + (ln.dash ? ' stroke-dasharray="' + ln.dash + '"' : '') + ' stroke-linejoin="round"/>';
    });
    return s + '</svg>';
  }
  var gradSeq = 0;
  function areaFill(color, points) { // 선 아래를 위에서 아래로 옅어지게 채움
    var id = 'lg' + (++gradSeq);
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity="0.32"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs><polygon points="' + points + '" fill="url(#' + id + ')"/>';
  }
  function spark(w, area) {
    var a = w.history.map(function (p) { return p.h; }), lo = Math.min.apply(null, a), hi = Math.max.apply(null, a);
    var p = a.map(function (v, i) { return (i * 120 / (a.length - 1)).toFixed(1) + ',' + (28 - (v - lo) / ((hi - lo) || 1) * 24).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true">' + (area ? areaFill(w.color, p + ' 120,32 0,32') : '') + '<polyline points="' + p + '" fill="none" stroke="' + w.color + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }
  function swatch(color, dash) { return '<svg class="sw" viewBox="0 0 18 4" aria-hidden="true"><line x1="0" y1="2" x2="18" y2="2" stroke="' + color + '" stroke-width="3"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/></svg>'; }

  function eventRows(list) {
    if (!list.length) return '<p class="empty">해당하는 기록이 없습니다.</p>';
    return list.map(function (e) {
      return '<div class="ev"><span class="ev-t">' + hm(e.ts) + '</span><span class="chip sm ' + e.level + '">' + ST[e.level] + '</span><span class="ev-x"><b>' + esc(e.whName) + '</b> · ' + esc(e.text) + '</span></div>';
    }).join('');
  }


  window.LogisCore = { CFG: CFG, L: L, ST: ST, esc: esc, hm: hm, mean: mean, f1: f1, chip: chip, zoneClass: zoneClass, derive: derive, chart: chart, spark: spark, swatch: swatch, eventRows: eventRows };
})();
