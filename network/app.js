/* 기억을 잇는 기술 — 웹판 합류 · 관계망 (간소판, Canvas 2D). 2026-12-17
 *
 * 자리는 전부 network.json(전시본 net2d 가 계산한 1920×1080 좌표)에서 온다. 여기서 배치를 계산하지 않는다.
 * 흐름  시 끝 모습(웹 체험판 역사시 화면) → 관계망이 떠오름 → 내 길 선이 가운데서 바깥으로 켜짐 → '나의 역사시' 점 → 둘러보기
 * 주소  #path=PATH-077          고른 길(웹 체험판과 같은 규약). 없으면 내 길 없이 둘러보기만
 *       ?acc=a|b|c              쌓인 모습 시안(a 선 굵기 · b 방문마다 점 · c 최근 길 겹침)
 *       ?pl=g|b                 세로 화면 이름표 시안(g 관계망 위 · b 관계망 아래 글 칸)
 *       ?t=9                    그 초에서 멈춤(정지 시안용). 멈춘 동안은 기록하지 않는다
 *       ?store=mock|sheet&url=  저장소 — 로컬 확인에서만 듣는다(로컬 기본 mock = 임시). 게시본은 config.js 의 sheetUrl
 */
(async function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  let NET;
  try {
    NET = await (await fetch('network.json', { cache: 'no-cache' })).json();
  } catch (e) {
    $('#msg').textContent = '관계도 자료를 불러오지 못했습니다.';
    throw e;
  }
  const M = NET.meta, N = NET.nodes, EV = M.event;
  let COPY = null;                                                         // 이 화면의 문안(copy.json). 못 읽으면 설명 · 아래 한 줄 없이 돈다
  try { COPY = await (await fetch('copy.json', { cache: 'no-cache' })).json(); } catch (e) { /* 위와 같음 */ }

  // ───── 조절값 — 시간(초)은 전시 merge_s65 의 값에서 시작. 전부 임시
  const T = { poemOut: [2.2, 3.6], netIn: [2.6, 4.0],
              lit0: 5.8, litGap: .42, litDur: .45, refAt: 1.5, mine: [7.6, 8.6], end: 9 };
  const GOLD = [216, 192, 138], GOLD2 = [241, 223, 174], INK = [233, 224, 204], DIM = [168, 154, 126], DIM2 = [128, 117, 96], SILVER = [226, 232, 244];
  const SIZE = { person: 9, scene: 5, clue: 3.4, record: 3.2 };            // 전시 static_items 의 점 크기
  const RECENT_N = 12;                                                      // c안: 겹쳐 보일 최근 길 수(임시)
  const FONT = '"Gowun Batang","Batang",serif';
  // 인물 자리(원화 안, 가로 · 세로 가운데 · 폭) — 웹 체험판 play.js 의 REG 그대로. 바탕을 그 인물 쪽으로 잡는 데만 쓴다
  const REG = { '정조': [.5, .16, .62], '혜경궁': [.5, .165, .32], '악공': [.55, .475, .4], '여령': [.5, .33, .42] };
  const PW = 1600, PH = 3800;

  const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
  const c01 = u => Math.min(1, Math.max(0, u));
  const sst = (a, b, x) => { const u = c01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  // ───── 고른 길
  const want = (location.hash.match(/path=(PATH-\d{3})/) || [])[1] || Q.get('path');
  const PID = NET.paths[want] ? want : null;
  const P = PID ? NET.paths[PID] : null;
  const MY = P ? NET.clues[P.clue] : null;
  const myOn = new Set(MY ? MY.on : []);
  const ACC = (Q.get('acc') || 'a').toLowerCase();
  const PL = (Q.get('pl') || 'b').toLowerCase();                           // 세로 화면 이름표: b 관계망 아래 글 칸(12/17 선택) · g 관계망 위
  const FREEZE = Q.has('t') ? parseFloat(Q.get('t')) : null;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ───── 저장소
  //   게시본: config.js 의 sheetUrl 이 있으면 그 시트, 없으면 기록 없음. 주소 인자(?store · ?url)와 임시 기록(mock)은 로컬 확인에서만 듣는다
  const CFG = window.NET_CONFIG || {};
  const storeUrl = (LOCAL && Q.get('url')) || CFG.sheetUrl || '';
  const store = window.makeStore((LOCAL && Q.get('store')) || (storeUrl ? 'sheet' : LOCAL ? 'mock' : 'none'), { url: storeUrl });
  let REC = { total: 0, counts: {}, recent: [] };
  let clueCount = {}, nodeCount = {}, edgeCount = [{}, {}, {}], edgeMax = [1, 1, 1];
  // 가운데에서 그 점까지의 나무 선(인물 1 · 상황 2 · 단서 3 개). 선은 바깥쪽 끝 점과 같은 것으로 센다
  const chain = {};
  for (const ck in NET.clues) { const t = NET.clues[ck].tree; chain[t[0][1]] = [t[0]]; chain[t[1][1]] = [t[0], t[1]]; chain[ck] = t; }
  function digest() {
    clueCount = {}; nodeCount = {}; edgeCount = [{}, {}, {}];
    for (const id in REC.counts) {
      const p = NET.paths[id];
      if (!p) continue;
      const n = REC.counts[id];
      clueCount[p.clue] = (clueCount[p.clue] || 0) + n;
      NET.clues[p.clue].tree.forEach((e, lv) => { const k = e[0] + '>' + e[1]; edgeCount[lv][k] = (edgeCount[lv][k] || 0) + n; nodeCount[e[1]] = (nodeCount[e[1]] || 0) + n; });
    }
    edgeMax = edgeCount.map(m => Math.max(1, ...Object.values(m)));
    tally();
  }
  store.load().then(r => { REC = r; digest(); }).catch(() => { /* 기록을 못 읽어도 내 길은 보인다 */ });

  // ───── 역사시 끝 모습(웹 체험판 #poem 과 같은 짜임)
  const poemEl = $('#poem');
  if (P) {
    const path = el('div', 'path');
    M.ui.stage.forEach((k, i) => { const n = el('div', 'node'); n.append(el('b', '', k), el('span', '', P.labels[i])); path.append(n); });
    const right = el('div'), body = el('div', 'body');
    right.append(el('div', 'k', M.ui.result_label), el('h2', '', P.title), body, el('div', 'note', M.ui.source_boundary));
    P.lines.forEach(t => body.append(el('i', '', t)));
    poemEl.append(path, right);
    $('#sr').textContent = '나의 길: ' + P.labels.join(', ') + '. ' + M.ui.result_label + ' 「' + P.title + '」';
  } else {
    poemEl.classList.add('hide');
  }
  // 세로 b 안: 관계망 아래 글 칸(나의 역사시 · 제목 · 지나온 길)
  const mineEl = P ? $('#mine') : null;
  if (mineEl) mineEl.append(el('div', 'k', M.ui.result_label), el('h2', '', '「' + P.title + '」'), el('p', '', P.labels.join(' › ')));

  // ───── 화면 맞춤: 가로는 1920×1080 을 안에 맞추고, 세로(휴대폰)는 바깥 고리가 폭에 차게
  const cv = $('#net'), ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, port = false, s = 1, ox = 0, oy = 0;
  const X = x => ox + x * s, Y = y => oy + y * s;
  function fit() {
    DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; port = W < H * .95;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    if (port) { s = W / (2 * M.R2 * M.ring.record + 112); ox = W / 2 - M.cx * s; oy = Math.max(M.R2 * M.ring.record * s + 56, H * .38) - M.cy * s; }   // 키 작은 화면에서도 아래 글 칸 자리가 남게
    else { s = Math.min(W / M.W, H / M.H); ox = W / 2 - M.cx * s; oy = H / 2 - M.cy * s; }
    if (mineEl) mineEl.style.top = Math.round(Y(M.cy + M.R2 * M.ring.record) + 14) + 'px';
  }
  addEventListener('resize', fit);
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  // ───── 바탕: 원화를 웹 체험판의 먹빛(inkify)으로 한 번만 바꿔 둔다
  let ink = null;
  const im = new Image();
  im.onload = () => {
    const w = 800, h = Math.round(w * im.naturalHeight / im.naturalWidth), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const l = Math.pow((.3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2]) / 255, 1.25) * .32 * 255;      // play.js inkify(c, uDark .32)
      p[i] = l * .62; p[i + 1] = l * .5; p[i + 2] = l * .34;
    }
    x.putImageData(d, 0, 0);
    ink = c;
  };
  im.src = 'assets/painting.jpg';

  function background(aNet) {
    ctx.fillStyle = '#0a0806'; ctx.fillRect(0, 0, W, H);
    if (ink) {
      const r = (P && REG[P.labels[0]]) || [.5, .3, 1 / 1.3];
      let w = Math.min(1, r[2] * 1.3), h = w * PW * H / W / PH;                                   // play.js viewRect() 와 같은 식
      if (h > 1) { h = 1; w = PH * W / H / PW; }
      const x = Math.min(Math.max(r[0] - w / 2, 0), 1 - w), y = Math.min(Math.max(r[1] + .02 - h / 2, 0), 1 - h);
      ctx.globalAlpha = 1 - .55 * aNet;                                                           // 관계망이 뜨면 바탕을 45% 로(전시 합류와 같은 어둡기)
      ctx.drawImage(ink, x * ink.width, y * ink.height, w * ink.width, h * ink.height, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .25, W / 2, H / 2, Math.hypot(W, H) * .6);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // ───── 그리기 도구(자리는 설계 좌표, 굵기 · 크기는 설계 px × s, 너무 작아지지 않게 바닥값)
  function seg(a, b, col, w, u) {
    u = u == null ? 1 : u;
    ctx.beginPath(); ctx.moveTo(X(a.x), Y(a.y)); ctx.lineTo(X(a.x + (b.x - a.x) * u), Y(a.y + (b.y - a.y) * u));
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(w * s, .6); ctx.lineCap = 'round'; ctx.stroke();
  }
  function disc(x, y, r, col, glow, floor) {
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = Math.max(r * s * 2.4, 6); }
    ctx.beginPath(); ctx.arc(X(x), Y(y), Math.max(r * s, floor || 1.3), 0, 6.2832); ctx.fillStyle = col; ctx.fill();
    ctx.shadowBlur = 0;
  }
  function ring(x, y, r, col, w) {
    ctx.beginPath(); ctx.arc(X(x), Y(y), Math.max(r * s, 3), 0, 6.2832); ctx.strokeStyle = col; ctx.lineWidth = Math.max(w * s, 1); ctx.stroke();
  }
  // 이름표 겹침 풀기: 한 프레임 안에서 먼저 그린 글이 자리를 차지한다. how = 'move'(위아래로 비켜 감) · 'drop'(겹치면 안 그림) · 없음(그대로)
  // 12/17 안명균 '글자가 너무 가깝고 크다' → 이름표 크기 · 사이 띄움을 한곳에서 조절(임시값)
  const LAB = { scale: .8, gap: 8, dot: 5 };                                 // 글자 배율 · 글자끼리 띄움(px) · 점 둘레 여백(px)
  let placed = [];
  const hit = (l, t, w, h) => placed.some(b => l < b[0] + b[2] && l + w > b[0] && t < b[1] + b[3] && t + h > b[1]);
  const keep = (x, y, r) => placed.push([X(x) - r, Y(y) - r, 2 * r, 2 * r]);                    // 점 · 고리 자리를 비워 둔다(화면 px 반지름)
  function keepSeg(a, b) {                                                                       // 선을 따라 작은 칸을 비워 둔다
    const n = Math.max(1, Math.ceil(Math.hypot(X(N[b].x) - X(N[a].x), Y(N[b].y) - Y(N[a].y)) / 8));
    for (let i = 0; i <= n; i++) keep(N[a].x + (N[b].x - N[a].x) * i / n, N[a].y + (N[b].y - N[a].y) * i / n, 4);
  }
  function text(str, x, y, px, col, align, bold, floor, how, anchor) {
    const size = Math.max(px * s * LAB.scale, (floor || 11) - 1), G = LAB.gap;
    ctx.font = (bold ? '700 ' : '400 ') + size.toFixed(1) + 'px ' + FONT;
    ctx.textBaseline = 'middle'; ctx.fillStyle = col;
    const sx = X(x), tw = ctx.measureText(str).width, h = size * 1.25;
    const clamp = l => Math.min(Math.max(l, 8), W - 8 - tw);                                      // 화면 밖으로 나가지 않게
    let sy = Y(y), left = clamp(align === 'c' ? sx - tw / 2 : align === 'r' ? sx - tw : sx);
    const free = (l, t) => !hit(l - G / 2, t - h / 2 - G / 2, tw + G, h + G);                       // 둘레에 G 만큼 빈자리가 있어야 한다
    if (how && !free(left, sy)) {
      if (how === 'drop') return;
      let best = null, bd = 1e9;
      if (anchor) {                                                                              // 그 점 둘레에서 가장 가까운 빈자리(점 곁을 떠나지 않게)
        const ax = X(anchor[0]), ay = Y(anchor[1]), v = h / 2 + 6 + G / 2;
        const cols = [ax - tw / 2];
        for (const g of [14, 30, 46]) cols.push(ax + g, ax - g - tw);                              // 옆으로는 세 걸음까지(곁의 고리를 건너 설 수 있게)
        for (const l0 of cols) for (let j = -6; j <= 6; j++) {
          if (l0 === ax - tw / 2 && !j) continue;                                                // 점 위는 안 됨
          const l = clamp(l0), t = ay + (j ? Math.sign(j) * (v + (Math.abs(j) - 1) * h * .55) : 0);
          const d = Math.hypot(Math.max(l - ax, 0, ax - l - tw), t - ay) + (l0 === ax - tw / 2 ? 3 : 0);
          if (d < bd && free(l, t)) { bd = d; best = [l, t]; }
        }
      }
      if (!best) for (let i = 1; i <= 8 && !best; i++) {                                          // 없으면 위아래 빈 줄
        const t = sy + Math.ceil(i / 2) * (h + 2 + G) * (i % 2 ? -1 : 1);
        if (free(left, t)) best = [left, t];
      }
      if (best) { left = best[0]; sy = best[1]; }
    }
    placed.push([left - 3 - G / 2, sy - h / 2 - G / 2, tw + 6 + G, h + G]);
    ctx.textAlign = 'left';
    // 글 밑에 어두운 판을 깐다 — 글은 모든 선보다 나중에 그리므로, 선이 지나가도 글자가 가려지지 않는다
    const al = +((/,([\d.]+)\)$/.exec(col) || [0, 1])[1]);
    ctx.shadowColor = rgba([8, 6, 4], .85 * al); ctx.shadowBlur = 9;
    ctx.fillStyle = rgba([10, 8, 6], .8 * al);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left - 5, sy - h / 2 - 1, tw + 10, h + 2, 5); else ctx.rect(left - 5, sy - h / 2 - 1, tw + 10, h + 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.shadowColor = 'rgba(8,6,4,.9)'; ctx.shadowBlur = 4;
    ctx.fillText(str, left, sy);
    ctx.shadowBlur = 0;
    return [left + tw / 2, sy, h];                                                                // 놓인 자리(화면 px: 가운데 x · y · 줄 높이)
  }
  const out =(k, off) => { const n = N[k], a = Math.atan2(n.y - M.cy, n.x - M.cx); return [n.x + off * Math.cos(a), n.y + off * Math.sin(a), a]; };

  // ───── 관계망 바탕(전시 static_items 와 같은 것을 웹 색으로)
  function network(k) {
    for (const rr of ['person', 'scene', 'clue', 'record']) ring(M.cx, M.cy, M.ring[rr] * M.R2, rgba(INK, .12 * k), 1);
    for (const [a, b, kind] of NET.edges) {
      if (kind === 'spoke') seg(N[a], N[b], rgba(GOLD, .42 * k), 2);
      else seg(N[a], N[b], kind === 'tree' ? rgba(GOLD, .3 * k) : rgba(INK, .22 * k), 1);
    }
  }
  function dots(k) {
    for (const key in N) {
      if (key === EV) continue;
      const n = N[key];
      disc(n.x, n.y, n.doc ? 6 : SIZE[n.ring], rgba(n.ring === 'record' ? INK : GOLD2, .9 * k));
    }
  }

  // ───── 쌓인 모습(다른 방문자 기록) — 시안 3안
  function accumulated(k) {
    if (!REC.total || ACC === '0') return;                                // 0: 바탕에는 아무것도 얹지 않음(수는 올렸을 때만)
    if (ACC === 'a') {                                                    // a: 많이 지나간 길일수록 굵고 밝게
      ctx.globalCompositeOperation = 'lighter';
      edgeCount.forEach((m, lv) => {
        for (const key in m) {
          const [a, b] = key.split('>'), u = Math.sqrt(m[key] / edgeMax[lv]);
          seg(N[a], N[b], rgba(GOLD, (.10 + .42 * u) * k), 1 + 6 * u);
        }
      });
      ctx.globalCompositeOperation = 'source-over';
    } else if (ACC === 'b') {                                             // b: 방문 한 건 = 단서 점 둘레의 작은 점 하나
      for (const ck in clueCount) {
        const n = clueCount[ck], c = N[ck], step = Math.min(4.4, 26 / Math.sqrt(n));
        for (let i = 0; i < n; i++) {
          const r = step * Math.sqrt(i + 1.2) + 5, a = i * 2.39996 + c.x;
          disc(c.x + r * Math.cos(a), c.y + r * Math.sin(a), 1.7, rgba(GOLD2, .78 * k), null, 1.1);
        }
      }
    } else {                                                              // c: 최근 지나간 길들이 옅게 겹쳐 보임
      const list = REC.recent.slice(0, RECENT_N);
      list.forEach((r, i) => {
        const p = NET.paths[r.path];
        if (!p) return;
        const a = (.5 - .4 * i / Math.max(1, list.length - 1)) * k;
        NET.clues[p.clue].tree.forEach(e => seg(N[e[0]], N[e[1]], rgba(GOLD2, a), 1.6));
        const c = N[p.clue];
        disc(c.x, c.y, 5, rgba(GOLD2, a + .15 * k), rgba(GOLD2, .5));
      });
    }
  }

  // ───── 이름표 — 그리는 순서가 곧 자리 우선순위: 가운데 · 인물 → 켜진 내 길 → (나의 역사시) → 나머지 원전 이름
  function labelsFirst(k, lit, ts) {
    placed = [];
    const e = N[EV];
    // 글을 얹지 않을 자리부터: 가운데 큰 점, 내 길의 점 · 선(켜지기 전부터 비워 둬서 켜질 때 글이 움직이지 않게), 나의 역사시 점
    keep(e.x, e.y, Math.max(22 * s, 5) + 3 + LAB.dot);
    if (MY) {
      keep(MY.mydot[0], MY.mydot[1], Math.max(26 * s, 12));
      for (const [a, b] of MY.tree.concat(MY.refs)) { keepSeg(a, b); for (const q of [a, b]) if (q !== EV) keep(N[q].x, N[q].y, Math.max(7 * s, 4) + LAB.dot); }
    }
    const at = text(e.label, e.x, e.y + Math.max(40, 30 / s), 26, rgba(INK, k), 'c', true, 13, 'move', [e.x, e.y]);
    text('1795', (at[0] - ox) / s, (at[1] + at[2] * 1.05 - oy) / s, 18, rgba(DIM, k), 'c', false, 11);     // 전시 합류 화면의 표기 그대로, 제목 바로 아래
    for (const p of M.persons) {
      const [x, y, a] = out(p, 0), on = lit.has(p) || ts < T.lit0 || !P;
      text(N[p].label, x + Math.max(44, 26 / s) * Math.cos(a), y + Math.max(36, 24 / s) * Math.sin(a), 24, rgba(on ? INK : DIM, k), 'c', true, 12, 'move', [x, y]);
    }
    if (port && PL === 'b') return;                                        // 세로 b: 이름은 관계망 아래 글 칸(#mine)에
    poemLabels(ts);                                                        // 나의 역사시 글이 먼저 자리를 잡는다
    for (const key of lit) {
      const n = N[key];
      if (n && (n.ring === 'scene' || n.ring === 'clue' || n.doc) && n.lab) text(n.label, n.lab[0], n.lab[1], n.doc ? 17 : 18, rgba(GOLD2, k), n.lab[2], false, 11, 'move', [n.x, n.y]);
    }
  }
  function poemLabels(ts) {
    const am = MY ? sst(T.mine[0], T.mine[1], ts) : 0;
    if (am <= 0) return;
    const [x, y] = MY.mydot, right = x > M.cx, xx = x + (right ? 30 : -30), al = right ? 'l' : 'r';
    // '나의 역사시' 와 제목은 한 덩어리로(위가 작은 글, 아래가 제목). 점 아래가 막혀 있으면 덩어리째 점 위로 올린다
    const G = LAB.gap, lh = Math.max(18 * s * LAB.scale, 10) * 1.25, th = Math.max(26 * s * LAB.scale, 13) * 1.25;
    const D = v => (v - oy) / s, title = '「' + P.title + '」', ly = Y(y + Math.max(44, 26 / s));
    if (!hit(X(xx) - (right ? 0 : 80), ly - lh / 2 - G / 2, 80, lh + G)) {
      const at = text(M.ui.result_label, xx, D(ly), 18, rgba(DIM, am), al, false, 11, 'move');
      text(title, xx, D(at[1] + (at[2] + th) / 2 + G + 1), 26, rgba(INK, am), al, true, 14, 'move');
    } else {
      const at = text(title, xx, D(Y(y) - Math.max(26 * s, 12) - G - th / 2), 26, rgba(INK, am), al, true, 14, 'move');
      text(M.ui.result_label, xx, D(at[1] - (at[2] + lh) / 2 - G - 1), 18, rgba(DIM, am), al, false, 11, 'move');
    }
  }
  function labelsRest(k, lit) {
    if (port) return;                                                      // 세로 화면에서는 켜진 이름만
    for (const key in N) {
      const n = N[key];
      if (n.doc && n.lab && !lit.has(key)) text(n.label, n.lab[0], n.lab[1], 17, rgba(DIM2, k), n.lab[2], false, 11, 'drop');
    }
  }

  // ───── 내 길
  function mine(ts, aNet) {
    const lit = new Set();
    if (!MY) return lit;
    const seq = MY.tree.map(e => [e[0], e[1], 1]).concat(MY.refs.map(e => [e[0], e[1], 0]));
    seq.forEach(([a, b, tr], i) => {
      const s0 = T.lit0 + (tr ? i * T.litGap : T.refAt), u = sst(s0, s0 + T.litDur, ts);
      if (u <= 0) return;
      ctx.shadowColor = rgba(GOLD2, .8); ctx.shadowBlur = 8;
      seg(N[a], N[b], rgba(GOLD2, .95), tr ? 3 : 2, u);
      ctx.shadowBlur = 0;
      if (u > .95) { lit.add(a); lit.add(b); }
    });
    for (const key of lit) if (key !== EV) disc(N[key].x, N[key].y, 6, rgba(GOLD2, 1), rgba(GOLD2, .9), 2.2);
    return lit;
  }
  function myPoem(ts) {
    if (!MY) return;
    const am = sst(T.mine[0], T.mine[1], ts);
    if (mineEl) { const on = port && PL === 'b'; mineEl.style.opacity = on ? am.toFixed(3) : '0'; mineEl.style.visibility = on && am > 0 ? 'visible' : 'hidden'; }
    if (am <= 0) return;
    const [x, y] = MY.mydot;
    disc(x, y, 9, rgba(GOLD2, am), rgba(GOLD2, .9), 3);
    ring(x, y, 20 + 6 * (1 - am), rgba(INK, am), 2);
  }

  // ───── 둘러보기: 점이나 선에 머물면(누르면) 가운데에서 거기까지의 길이 은빛으로, 아래에 다녀간 수
  let hover = null, ptr = null, aboutOpen = false, cardOpen = false;
  function nearest(px, py) {
    let best = null, bd = Math.max(22 * s, 18);
    for (const k in chain) { const d = Math.hypot(X(N[k].x) - px, Y(N[k].y) - py); if (d < bd) { bd = d; best = k; } }
    if (best) return best;
    bd = 9;                                                                // 점이 없으면 가까운 선(그 선의 바깥쪽 끝 점으로 친다)
    for (const k in chain) {
      const e = chain[k][chain[k].length - 1], ax = X(N[e[0]].x), ay = Y(N[e[0]].y), bx = X(N[e[1]].x), by = Y(N[e[1]].y);
      const L = (bx - ax) * (bx - ax) + (by - ay) * (by - ay), u = L ? c01(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L) : 0;
      const d = Math.hypot(ax + (bx - ax) * u - px, ay + (by - ay) * u - py);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  function browseLines() {                                                 // 은빛 선 · 점은 글보다 먼저 그린다(글이 선에 가리지 않게)
    if (!hover) return;
    const ch = chain[hover], cl = NET.clues[hover], on = cl ? cl.on : [EV].concat(ch.map(e => e[1]));
    ch.forEach(e => seg(N[e[0]], N[e[1]], rgba(SILVER, .94), 3));
    if (cl) cl.refs.forEach(e => seg(N[e[0]], N[e[1]], rgba(SILVER, .94), 2));
    for (const k of on) {
      if (k !== EV) disc(N[k].x, N[k].y, 6, rgba(SILVER, 1), rgba(SILVER, .9), 2.2);
      if (myOn.has(k)) ring(N[k].x, N[k].y, 26, 'rgba(255,255,255,.95)', 2);                    // 내 길과 만나는 점
    }
  }
  function browse() {                                                      // 은빛 길의 이름은 맨 나중에
    if (!hover) return;
    const ch = chain[hover], cl = NET.clues[hover], c = { on: cl ? cl.on : [EV].concat(ch.map(e => e[1])) };
    ch.forEach(e => { keepSeg(e[0], e[1]); keep(N[e[1]].x, N[e[1]].y, Math.max(7 * s, 4) + LAB.dot); });   // 은빛 길 위에는 글을 얹지 않는다
    if (cl) cl.refs.forEach(e => keepSeg(e[0], e[1]));
    for (const k of c.on) {
      const n = N[k];
      if (n.ring === 'scene' || n.ring === 'clue') { const [x, y] = out(k, Math.max(18, 12 / s)); text(n.label, x, y - Math.max(30, 18 / s), 18, rgba(SILVER, 1), 'c', false, 11, 'move', [n.x, n.y]); }
    }
  }
  function point(e) {
    if (!done || aboutOpen || cardOpen) return;
    ptr = [e.clientX, e.clientY];
    const h = nearest(ptr[0], ptr[1]);
    if (e.type === 'pointermove' && e.pointerType !== 'mouse') return;
    if (h !== hover) { hover = h; tally(); }
  }
  addEventListener('pointermove', point);
  addEventListener('pointerdown', point);

  // ───── 아래 한 줄(쌓인 수): 평소에는 전체, 점 · 선에 올리면 그 길을 다녀간 수. 문구는 copy.json
  function tally() {
    const t = $('#tally');
    t.textContent = '';
    if (!REC.total || !COPY) return;
    const parts = (hover ? COPY.tally_hover : COPY.tally_total).split('{n}');
    t.append(parts[0], el('b', '', String(hover ? (nodeCount[hover] || 0) : REC.total)), parts[1] || '');
  }

  // ───── 이 관계망은? — 늘 보이는 한 줄 + 단추로 여는 글 칸
  if (COPY) {
    $('#aboutLine').textContent = COPY.about_line; $('#aboutBtn').textContent = COPY.about_button;
    $('#aboutTitle').textContent = COPY.about_title; $('#aboutClose').textContent = COPY.close;
    const REC_ON = store.kind !== 'none';                                  // 방문 기록 저장소가 없으면 쌓인다는 말을 하지 않는다
    COPY.about.forEach(a => $('#aboutBody').append(el('h3', '', REC_ON ? a.h : a.h_plain || a.h), el('p', '', [a.p, REC_ON ? a.p_records : a.p_plain].filter(Boolean).join(' '))));
    $('#aboutBody').append(el('p', 'note', M.ui.source_boundary));
    if (COPY.credit) $('#aboutBody').append(el('p', 'note', COPY.credit));   // 바탕 그림 · 원전의 출처 표시(웹 체험판 아래 줄과 같은 글)
    const openAbout = on => {
      aboutOpen = on; $('#about').classList.toggle('hide', !on);
      if (on) { hover = null; tally(); }
      (on ? $('#aboutClose') : $('#aboutBtn')).focus();
    };
    $('#aboutBtn').addEventListener('click', () => openAbout(true));
    $('#aboutClose').addEventListener('click', () => openAbout(false));
    $('#about').addEventListener('click', e => { if (e.target.id === 'about') openAbout(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && aboutOpen) openAbout(false); });
    if (Q.has('about')) openAbout(true);                                   // 시안용: 열린 채로
  } else {
    $('#aboutBtn').classList.add('hide');
  }

  // ───── 나의 엽서: 전시 인쇄용 엽서 그림(assets/postcards/<시 id>.jpg)을 보여 주고 저장 · 공유
  //   공유는 기기의 공유 창(Web Share)에 그림 파일을 넘긴다 — 인스타그램은 그 창에서 고른다. 웹에서 인스타그램에 바로 올리는 길은 없다
  if (COPY && P && COPY.card_button && CFG.postcards !== false) {
    const src = 'assets/postcards/' + P.poem + '.jpg', name = COPY.card_file.replace('{id}', P.poem);
    let file = null, loading = null;
    $('#cardBtn').textContent = COPY.card_button; $('#cardBtn').classList.remove('hide');
    $('#cardTitle').textContent = COPY.card_title; $('#cardClose').textContent = COPY.close;
    $('#cardImg').alt = COPY.card_alt.replace('{title}', P.title).replace('{path}', P.labels.join(', '));
    const save = $('#cardSave'); save.textContent = COPY.card_save; save.href = src; save.download = name;
    $('#cardShare').textContent = COPY.card_share; $('#cardHint').textContent = COPY.card_hint;
    const say = t => { $('#cardMsg').textContent = t || ''; };
    // 그림 파일은 칸을 열 때 미리 받아 둔다 — 공유 창은 누른 그 순간에 불러야 열린다(받느라 기다리면 막는 브라우저가 있다)
    const prepare = () => loading || (loading = fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(b => { file = new File([b], name, { type: 'image/jpeg' }); return file; }).catch(() => { loading = null; return null; }));
    const openCard = on => {
      cardOpen = on; $('#card').classList.toggle('hide', !on);
      if (on) { hover = null; tally(); say(''); if (!$('#cardImg').src) $('#cardImg').src = src; prepare(); }
      (on ? $('#cardClose') : $('#cardBtn')).focus();
    };
    const share = f => {
      if (!f || !navigator.canShare || !navigator.canShare({ files: [f] })) { say(COPY.card_share_unsupported); return; }
      navigator.share({ files: [f], title: COPY.card_share_title.replace('{title}', P.title) })
        .catch(e => { if (!e || e.name !== 'AbortError') say(COPY.card_share_unsupported); });   // 닫기만 한 것은 알리지 않는다
    };
    $('#cardBtn').addEventListener('click', () => openCard(true));
    $('#cardClose').addEventListener('click', () => openCard(false));
    $('#card').addEventListener('click', e => { if (e.target.id === 'card') openCard(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && cardOpen) openCard(false); });
    $('#cardShare').addEventListener('click', () => { say(''); if (file) share(file); else prepare().then(share); });
    $('#cardImg').addEventListener('error', () => say(COPY.card_missing));
    if (Q.has('card')) openCard(true);                                     // 시안용: 열린 채로
  }

  // ───── 기록: 합류가 시작될 때 한 번(한 번 들어와 한 길에 한 번). 멈춘 시안에서는 하지 않는다
  let added = false;
  function record() {
    if (added || !PID || FREEZE != null) return;
    added = true;
    const key = 'gyu_net_added_' + PID;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) { /* 저장 못 해도 기록은 보낸다 */ }
    store.add(PID).then(r => { REC = r; digest(); }).catch(() => { /* 기록 실패는 화면을 막지 않는다 */ });
  }

  // ───── 한 프레임
  let t0 = performance.now(), done = false;
  const SOAK = ['#tools', '#tally', '#aboutLine'];                         // 합류가 끝나면 스며 나오는 것
  function frame(now) {
    const ts = FREEZE != null ? FREEZE : (REDUCED || !P) ? T.end : (now - t0) / 1000;
    const aPoem = P ? 1 - sst(T.poemOut[0], T.poemOut[1], ts) : 0;
    const aNet = P ? sst(T.netIn[0], T.netIn[1], ts) : 1;
    const k = aNet * (P ? 1 - .45 * sst(T.lit0, T.lit0 + 1, ts) : 1);       // 내 길이 켜지면 바탕 관계망은 55% 로
    if (ts >= T.poemOut[0]) record();

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    background(aNet);
    if (aNet > 0) {
      network(k);
      accumulated(k);
      dots(k);
      const e = N[EV];
      disc(e.x, e.y, 22, rgba(GOLD2, aNet), rgba(GOLD2, .8), 5);
    }
    // 선 · 점을 다 그린 다음에 글을 그린다(글자가 선에 가리지 않게)
    const lit = mine(ts, aNet);
    if (done) browseLines();
    myPoem(ts);
    if (aNet > 0) { labelsFirst(aNet, lit, ts); labelsRest(aNet, lit); }
    if (done) browse();

    if (P) {
      poemEl.style.opacity = aPoem.toFixed(3);
      poemEl.style.filter = aPoem < 1 ? 'blur(' + (7 * (1 - aPoem)).toFixed(2) + 'px)' : '';
      poemEl.style.visibility = aPoem <= 0 ? 'hidden' : 'visible';
    }
    if (!done && ts >= T.end) { done = true; SOAK.forEach(q => $(q).classList.add('on')); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ───── 처음으로: 팀 사이트 안에서는 웹 체험판으로, 로컬에서는 이 화면을 다시
  $('#homeBtn').addEventListener('click', () => { if (LOCAL) { hover = null; done = false; t0 = performance.now(); SOAK.forEach(q => $(q).classList.remove('on')); } else location.href = CFG.home || '../play/'; });
  addEventListener('hashchange', () => location.reload());
  // 전시장 터치 모니터용: 아무도 만지지 않으면 처음으로(config.js 의 idleHomeSec, 기본 0 = 끔). 로컬 확인에서는 하지 않는다
  if (!LOCAL && CFG.idleHomeSec > 0) {
    let last = Date.now();
    ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(t => addEventListener(t, () => { last = Date.now(); }, { capture: true, passive: true }));
    setInterval(() => { if (Date.now() - last > CFG.idleHomeSec * 1000) location.href = CFG.home || '../play/'; }, 1000);
  }

  // ───── 로컬 확인용: 길 · 쌓인 모습 고르기(게시본에는 보이지 않는다)
  if (LOCAL && FREEZE == null) {
    const dev = $('#dev'), sel = el('select'), acc = el('select');
    sel.setAttribute('aria-label', '길 고르기(로컬 확인용)'); acc.setAttribute('aria-label', '쌓인 모습(로컬 확인용)');
    sel.append(new Option('길 없이 둘러보기', ''));
    Object.keys(NET.paths).sort().forEach(id => sel.append(new Option(id + '  ' + NET.paths[id].labels[0] + ' › ' + NET.paths[id].labels[3], id)));
    sel.value = PID || '';
    sel.addEventListener('change', () => { location.hash = sel.value ? 'path=' + sel.value : ''; if (!sel.value) location.reload(); });
    [['a', 'a 선 굵기'], ['b', 'b 방문마다 점'], ['c', 'c 최근 길 겹침']].forEach(([v, t]) => acc.append(new Option(t, v)));
    acc.value = ACC;
    acc.addEventListener('change', () => { Q.set('acc', acc.value); location.search = Q.toString(); });
    dev.append(sel, acc);
    dev.classList.remove('hide');
    ['pointerdown', 'pointermove'].forEach(t => dev.addEventListener(t, e => e.stopPropagation()));
  }
})();
