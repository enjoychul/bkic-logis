/*
 * 가상 데이터 공급기.
 * 화면(app.js)은 window.LogisData.load() 하나만 부른다.
 * 실제 신호를 붙일 때는 이 파일 대신 같은 모양의 값을 돌려주는 파일(예: data-api.js)로 바꾸면 된다.
 *
 * load() 가 돌려주는 모양:
 * {
 *   now: 1765871280000,                       // 기준 시각(ms)
 *   warehouses: [{
 *     id: 'la',
 *     zones:  [{ id, name, t, h, node: { id, bat, rssi, seenMin } }],
 *     doors:  [{ id, name, open, since }],    // since: 열린 시각 또는 마지막으로 닫힌 시각(ms), 없으면 null
 *     history:[{ ts, h, t }]                  // 지난 24시간, 15분 간격 평균
 *   }],
 *   events: [{ ts, wh, level, text }]         // level: 'alarm' | 'warn' | 'info', 최신순
 * }
 */
(function () {
  'use strict';
  var CFG = window.LOGIS_CONFIG;
  var MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

  // 창고별 기준값(가상). h: 구역별 기준 습도, t: 기준 온도
  var PARAM = {
    la: { t: 18.4, h: [52, 49, 55, 51, 53, 50, 54, 52] },
    lb: { t: 17.1, h: [61, 63, 74, 64, 59, 61, 63, 60] },
    ma: { t: 15.8, h: [48, 47, 50, 46] },
    mb: { t: 14.2, h: [58, 56, 60, 57] }
  };
  var T_OFF = [0.3, -0.2, 0.5, -0.4, 0.1, -0.1, 0.4, -0.3];

  // 같은 입력이면 항상 같은 값이 나오는 난수 (새로 고쳐도 값이 튀지 않게)
  function rnd(seed, i) {
    var x = Math.imul(seed * 374761393 + i * 668265263, 1274126177);
    x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13;
    x = Math.imul(x, 3266489917); x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  function smooth(seed, x) { // -1 ~ 1 사이로 천천히 변하는 값
    var i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
    var a = rnd(seed, i), b = rnd(seed, i + 1);
    return (a + (b - a) * s) * 2 - 1;
  }
  function hourOf(ts) { var d = new Date(ts); return d.getHours() + d.getMinutes() / 60; }

  function zoneValue(wi, zi, ts) {
    var w = CFG.warehouses[wi], p = PARAM[w.id], hr = hourOf(ts), seed = wi * 100 + zi;
    var h = p.h[zi] + 5 * Math.sin(2 * Math.PI * (hr - 22) / 24) + 3 * smooth(seed + 1, ts / (40 * MIN));
    var t = p.t + T_OFF[zi] + 1.5 * Math.sin(2 * Math.PI * (hr - 9) / 24) + 0.3 * smooth(seed + 7, ts / HOUR);
    return { h: Math.max(20, Math.min(98, h)), t: t };
  }

  // 문이 열려 있던 구간 목록 [열림, 닫힘]
  function doorIntervals(wi, di, from, to) {
    var w = CFG.warehouses[wi], id = w.doors[di][0], seed = 5000 + wi * 50 + di, out = [];
    var longDoor = (w.id === 'mb' && id === 'en'); // 오래 열어 두는 문 (가상 시나리오)
    var slot = longDoor ? 120 * MIN : 10 * MIN;
    for (var k = Math.floor((from - slot) / slot); k * slot <= to; k++) {
      var s = k * slot, hr = hourOf(s), work = hr >= 7 && hr < 19, a, d;
      if (longDoor) {
        if (!(hr >= 8 && hr < 18) || rnd(seed, k) > 0.6) continue;
        a = 15 * MIN; d = (35 + rnd(seed + 2, k) * 20) * MIN;
      } else {
        var p = work ? (id === 'en' ? 0.15 : 0.10) : 0.015;
        if (rnd(seed, k) > p) continue;
        a = rnd(seed + 1, k) * 3 * MIN; d = (1 + rnd(seed + 2, k) * 6) * MIN;
      }
      var o = Math.floor((s + a) / MIN) * MIN, c = Math.floor((s + a + d) / MIN) * MIN + MIN;
      if (c >= from && o <= to) out.push([o, c]);
    }
    return out;
  }

  function build(now) {
    var L = CFG.limits, events = [], warehouses = [];
    var from = now - DAY;

    CFG.warehouses.forEach(function (w, wi) {
      // 구역 현재 값
      var zones = [];
      for (var zi = 0; zi < w.zones; zi++) {
        var v = zoneValue(wi, zi, now), seed = wi * 100 + zi;
        zones.push({
          id: 'z' + (zi + 1), name: (zi + 1) + '구역', t: v.t, h: v.h,
          node: {
            id: 'N-' + w.id.toUpperCase() + '-' + String(zi + 1).padStart(2, '0'),
            bat: Math.round(78 + rnd(seed + 11, 1) * 20),
            rssi: Math.round(-68 - rnd(seed + 12, 1) * 26 + 2 * smooth(seed + 13, now / (20 * MIN))),
            seenMin: (Math.floor(now / MIN) + zi * 2 + wi) % 5
          }
        });

        // 습도 기준 넘나든 기록 (5분 간격으로 훑음, 2%p 여유를 두어 잦은 반복 방지)
        var state = 'ok';
        for (var ts = Math.floor(from / (5 * MIN)) * 5 * MIN; ts <= now; ts += 5 * MIN) {
          var h = Math.round(zoneValue(wi, zi, ts).h), next = state;
          if (h >= L.humAlarm) next = 'alarm';
          else if (state === 'alarm') next = h < L.humAlarm - 2 ? (h >= L.humWarn ? 'warn' : 'ok') : 'alarm';
          else if (h >= L.humWarn) next = 'warn';
          else if (state === 'warn') next = h < L.humWarn - 2 ? 'ok' : 'warn';
          if (next !== state && ts > from) {
            var zn = (zi + 1) + '구역 습도 ' + h + '%';
            if (next === 'alarm') events.push({ ts: ts, wh: w.id, level: 'alarm', text: zn + ' · 경보 기준 ' + L.humAlarm + '% 넘음' });
            else if (next === 'warn' && state === 'ok') events.push({ ts: ts, wh: w.id, level: 'warn', text: zn + ' · 주의 기준 ' + L.humWarn + '% 넘음' });
            else if (next === 'warn') events.push({ ts: ts, wh: w.id, level: 'info', text: zn + ' · 경보 해제' });
            else events.push({ ts: ts, wh: w.id, level: 'info', text: zn + ' · 정상으로 돌아옴' });
          }
          state = next;
        }
      }

      // 문
      var doors = w.doors.map(function (d, di) {
        var iv = doorIntervals(wi, di, from, now), open = false, since = null;
        iv.forEach(function (x) {
          var o = x[0], c = x[1];
          if (o > now) return;
          if (o >= from) events.push({ ts: o, wh: w.id, level: 'info', text: d[1] + ' 열림' });
          if (o + L.doorWarnMin * MIN <= Math.min(c, now)) events.push({ ts: o + L.doorWarnMin * MIN, wh: w.id, level: 'warn', text: d[1] + ' ' + L.doorWarnMin + '분 넘게 열려 있음' });
          if (c <= now) {
            events.push({ ts: c, wh: w.id, level: 'info', text: d[1] + ' 닫힘 (' + Math.round((c - o) / MIN) + '분 열림)' });
            if (!open && (since === null || c > since)) since = c;
          } else { open = true; since = o; }
        });
        return { id: d[0], name: d[1], open: open, since: since };
      });

      // 지난 24시간 평균 (15분 간격)
      var history = [];
      for (var t = now - DAY; t <= now + 1; t += 15 * MIN) {
        var sh = 0, st = 0;
        for (var z = 0; z < w.zones; z++) { var hv = zoneValue(wi, z, t); sh += hv.h; st += hv.t; }
        history.push({ ts: t, h: sh / w.zones, t: st / w.zones });
      }

      warehouses.push({ id: w.id, zones: zones, doors: doors, history: history });
    });

    events.sort(function (a, b) { return b.ts - a.ts; });
    return { now: now, warehouses: warehouses, events: events };
  }

  window.LogisData = {
    kind: 'mock',
    load: function () {
      var now = Math.floor(Date.now() / MIN) * MIN; // 1분 단위 측정
      return Promise.resolve(build(now));
    }
  };
})();
