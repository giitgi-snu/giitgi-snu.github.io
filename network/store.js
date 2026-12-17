/* 저장소 어댑터 — 화면 코드(app.js)는 load() · add() 만 안다. 2026-12-17
 *
 *   load() -> { total, counts: { 'PATH-001': n, … }, recent: [ { t: 밀리초, path }, … 최신부터 30 건까지 ] }
 *   add(pathId) -> 같은 모양(방금 것 포함)
 *
 * 종류
 *   mock   이 브라우저 안(localStorage)에만 쌓인다. 처음 열 때 '임시' 씨앗 기록을 넣어 다른 사람 기록을 흉내 낸다. 로컬 확인 전용.
 *   sheet  구글 시트 + Apps Script 웹 앱(apps_script/Code.gs). url 이 있어야 한다.
 *   none   저장소 주소가 없는 게시본. 기록을 보내지도 보여 주지도 않는다.
 * 저장하는 것은 길 id 와 시각뿐이다. 이름 · 기기 정보는 보내지도 저장하지도 않는다.
 */
(function () {
  'use strict';
  var OK = /^PATH-(\d{3})$/;
  function valid(p) { var m = OK.exec(p || ''); return !!m && +m[1] >= 1 && +m[1] <= 108; }
  function pid(i) { return 'PATH-' + ('00' + i).slice(-3); }

  function summarize(rows) {
    var counts = {}, recent = rows.slice().sort(function (a, b) { return b.t - a.t; });
    rows.forEach(function (r) { counts[r.path] = (counts[r.path] || 0) + 1; });
    return { total: rows.length, counts: counts, recent: recent.slice(0, 30).map(function (r) { return { t: r.t, path: r.path }; }) };
  }

  // ───── mock: 임시 씨앗(씨앗 7 고정 — 열 때마다 같은 기록)
  function seedRows() {
    var s = 7, rows = [];
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    var order = [];
    for (var i = 1; i <= 108; i++) order.push([rnd(), i]);
    order.sort(function (a, b) { return a[0] - b[0]; });                 // 인기 순서를 섞어 둔다
    var base = Date.UTC(2026, 11, 17, 3, 0, 0);
    for (var n = 0; n < 127; n++) {
      var k = Math.floor(108 * Math.pow(rnd(), 2.2));                    // 몇몇 길에 몰리게
      rows.push({ t: base - Math.floor(rnd() * 4 * 86400000), path: pid(order[k][1]), seed: 1 });
    }
    return rows;
  }
  function mock() {
    var KEY = 'gyu_web_network_mock_v1';
    function read() {
      try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(v)) return v; } catch (e) { /* 못 읽으면 새로 */ }
      var rows = seedRows();
      try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) { /* 저장 못 해도 화면은 돈다 */ }
      return rows;
    }
    return {
      kind: 'mock',
      load: function () { return Promise.resolve(summarize(read())); },
      add: function (p) {
        if (!valid(p)) return Promise.reject(new Error('길 id 가 아니다: ' + p));
        var rows = read();
        rows.push({ t: Date.now(), path: p });
        try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) { /* 위와 같음 */ }
        return Promise.resolve(summarize(rows));
      },
      reset: function () { localStorage.removeItem(KEY); }
    };
  }

  // ───── sheet: Apps Script 웹 앱
  function sheet(url) {
    function check(j) {
      if (!j || typeof j.total !== 'number' || !j.counts) throw new Error('저장소 응답 모양이 다르다');
      return { total: j.total, counts: j.counts, recent: j.recent || [] };
    }
    return {
      kind: 'sheet',
      load: function () { return fetch(url, { method: 'GET', redirect: 'follow' }).then(function (r) { return r.json(); }).then(check); },
      add: function (p) {
        if (!valid(p)) return Promise.reject(new Error('길 id 가 아니다: ' + p));
        // text/plain 으로 보내 사전 요청(preflight)을 피한다
        return fetch(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ path: p }) })
          .then(function (r) { return r.json(); }).then(check);
      }
    };
  }

  // ───── none: 저장소가 정해지지 않았을 때. 아무것도 보내지 않고 아무것도 보여 주지 않는다
  function none() {
    var empty = function () { return Promise.resolve({ total: 0, counts: {}, recent: [] }); };
    return { kind: 'none', load: empty, add: empty };
  }

  window.makeStore = function (kind, opt) {
    if (kind === 'sheet' && opt && opt.url) return sheet(opt.url);
    if (kind === 'mock') return mock();                                  // 임시 씨앗 기록은 로컬 확인에서만
    return none();
  };
  window.makeStore.valid = valid;
})();
