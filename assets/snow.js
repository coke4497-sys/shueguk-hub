/* 겨울 눈 효과 — 티쳐스 페이지(teacher-gate.js·teacher-auth.js가 불러옴)와 슈스 페이지(s.html)
 * · 한국 날짜 END(포함)까지만 내린다. 다음 해에 다시 켜려면 START·END 만 바꾼다.
 * · 화면 위 투명한 캔버스(pointer-events:none) — 눌러도 아래 버튼이 그대로 눌린다. 인쇄에는 안 나온다.
 * · 왼쪽 아래 작은 버튼으로 끄고 켠다(이 기기 localStorage).
 * · '동작 줄이기'를 켠 기기, 전자칠판 대기 화면, 로그인 화면은 내리지 않는다.
 * · 카드 위에 쌓인 눈: 불러오는 script 에 data-caps="CSS 선택자"(예 '#menu > .card')를 주면 그 상자 윗변에 눈 더미(::before). 끄면 함께 사라진다.
 * · github.io 에서만(검증 스크립트·로컬 미리보기는 꺼짐 — 검사용 data-force="on" 또는 window.__shuegukSnowForce).
 */
(function (global) {
  'use strict';
  var doc = global.document;
  if (global.__shuegukSnow) return;
  global.__shuegukSnow = true;

  var START = '2026-12-04', END = '2026-12-25';
  var KEY = 'shueguk_snow_off';
  var SKIP = /(question_board|login)\.html$/;

  var me = doc.currentScript;
  var CAPS = (me && me.getAttribute('data-caps')) || global.__shuegukSnowCaps || '';
  var force = global.__shuegukSnowForce || (me && me.getAttribute('data-force') === 'on');
  if (!force && !/\.github\.io$/.test(location.hostname)) return;
  if (SKIP.test(location.pathname)) return;

  function kstYmd() {
    var d = new Date(Date.now() + 9 * 3600e3);
    return d.toISOString().slice(0, 10);
  }
  var today = global.__shuegukSnowToday || kstYmd();
  if (today < START || today > END) return;
  try { if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}

  function isOff() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setOff(v) { try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) {} }

  var cv, ctx, btn, flakes = [], W = 0, H = 0, DPR = 1, raf = 0, last = 0, running = false;

  var FLAKE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">'
    + '<path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10"/><path d="M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2"/></svg>';

  // 눈 더미 그림 세 가지(가로로 늘려 씀) — 흰 바탕 + 아래로 처진 덩이, 옅은 회녹 테
  function mound(d) {
    return "url(\"data:image/svg+xml," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 24" preserveAspectRatio="none">' +
      '<path d="' + d + '" fill="#fff" stroke="#C6D3CE" stroke-width="1.1" vector-effect="non-scaling-stroke"/></svg>') + "\")";
  }
  var MOUNDS = [
    'M2 16 C8 6 22 5 34 8 C48 2 66 3 80 7 C96 1 116 3 130 8 C146 2 166 4 178 9 C188 6 196 10 198 16 C199 20 196 22 190 21 C170 23 150 24 128 22 C116 26 104 23 92 22 C70 24 44 24 24 21 C14 22 3 21 2 16 Z',
    'M2 15 C10 8 26 9 40 6 C56 2 74 5 86 9 C100 4 122 2 138 7 C154 3 172 6 184 8 C194 9 199 13 198 17 C196 21 186 22 176 21 C154 24 136 22 118 24 C98 22 80 25 60 22 C40 24 20 23 8 21 C3 20 1 18 2 15 Z',
    'M2 17 C6 9 18 7 28 9 C40 4 58 6 70 9 C84 3 104 5 116 9 C132 4 150 2 164 7 C178 5 192 8 197 14 C200 18 196 21 188 21 C166 23 148 22 130 24 C110 22 92 24 72 22 C52 24 30 23 12 21 C5 21 1 20 2 17 Z'
  ];
  function capCss() {
    if (!CAPS) return '';
    var sel = CAPS.split(',').map(function (x) { return 'html.sg-snow-on ' + x.trim(); });
    var out = sel.join(',') + '{position:relative}';
    for (var i = 0; i < 3; i++) {
      var pre = sel.map(function (x) { return x + ':nth-child(3n+' + (i + 1) + ')::before'; }).join(',');
      out += pre + '{content:"";position:absolute;left:' + (8 + i * 4) + 'px;right:' + (14 - i * 3) + 'px;top:-11px;height:' + (21 - i * 2) + 'px;' +
        'background:' + mound(MOUNDS[i]) + ' center/100% 100% no-repeat;pointer-events:none;z-index:1;' +
        'filter:drop-shadow(0 1px 1px rgba(70,95,88,.18))}';
    }
    return out + '@media print{' + sel.map(function (x) { return x + '::before'; }).join(',') + '{display:none!important}}';
  }

  function css() {
    var st = doc.createElement('style');
    st.id = 'shuegukSnowStyle';
    st.textContent =
      '#shuegukSnow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998}' +
      '#shuegukSnowBtn{position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:9999;width:32px;height:32px;' +
      'border-radius:50%;border:0;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;' +
      'background:rgba(255,255,255,.72);color:#5A6B65;opacity:.6;transition:opacity .2s}' +
      '#shuegukSnowBtn:hover{opacity:1}#shuegukSnowBtn.off{color:#9AA6A0}' +
      '#shuegukSnowBtn.off svg{opacity:.55}' +
      '@media print{#shuegukSnow,#shuegukSnowBtn{display:none!important}}' + capCss();
    doc.head.appendChild(st);
  }

  function count() { return W < 700 ? 20 : 40; }
  function mk(y) {
    var r = 1.8 + Math.random() * 2.8;
    return {
      x: Math.random() * W, y: y == null ? Math.random() * H : y, r: r,
      vy: 18 + r * 9 + Math.random() * 10,          // 초당 px
      sway: 10 + Math.random() * 18, ph: Math.random() * 6.28, fq: .4 + Math.random() * .6,
      star: r > 3.6 && Math.random() < .6, rot: Math.random() * 6.28, vr: (Math.random() - .5) * .6,
      a: .65 + Math.random() * .3
    };
  }
  function resize() {
    DPR = Math.min(global.devicePixelRatio || 1, 2);
    W = global.innerWidth; H = global.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var n = count();
    while (flakes.length < n) flakes.push(mk());
    flakes.length = n;
  }
  function drawStar(f) {
    var s = f.r * 2.2;
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
    ctx.beginPath();
    for (var i = 0; i < 3; i++) {
      var t = i * Math.PI / 3, c = Math.cos(t) * s, d = Math.sin(t) * s;
      ctx.moveTo(-c, -d); ctx.lineTo(c, d);
    }
    ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(110,130,124,' + (f.a * .28) + ')'; ctx.stroke();   // 흰 바탕에서도 보이게 옅은 테
    ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(255,255,255,' + f.a + ')'; ctx.stroke();
    ctx.restore();
  }
  function frame(t) {
    raf = 0;
    if (!running) return;
    var dt = last ? Math.min((t - last) / 1000, .05) : 0; last = t;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.vy * dt; f.ph += f.fq * dt; f.rot += f.vr * dt;
      var x = f.x + Math.sin(f.ph) * f.sway;
      if (f.y - f.r * 3 > H) { flakes[i] = mk(-10); continue; }
      if (f.star) { var ox = f.x; f.x = x; drawStar(f); f.x = ox; continue; }
      ctx.beginPath(); ctx.arc(x, f.y, f.r + .8, 0, 6.2832);
      ctx.fillStyle = 'rgba(110,130,124,' + (f.a * .22) + ')'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.2832);
      ctx.fillStyle = 'rgba(255,255,255,' + f.a + ')'; ctx.fill();
    }
    raf = global.requestAnimationFrame(frame);
  }
  function start() {
    if (running) return;
    running = true; cv.style.display = ''; last = 0;
    doc.documentElement.classList.add('sg-snow-on');
    if (!raf) raf = global.requestAnimationFrame(frame);
  }
  function stop(clear) {
    running = false;
    if (raf) { global.cancelAnimationFrame(raf); raf = 0; }
    if (clear) { ctx.clearRect(0, 0, W, H); cv.style.display = 'none'; doc.documentElement.classList.remove('sg-snow-on'); }
  }
  function paintBtn() {
    var off = isOff();
    btn.classList.toggle('off', off);
    btn.title = off ? '눈 켜기' : '눈 끄기';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', off ? 'false' : 'true');
  }

  function init() {
    if (!doc.body || doc.getElementById('shuegukSnow')) return;
    css();
    cv = doc.createElement('canvas'); cv.id = 'shuegukSnow'; cv.setAttribute('aria-hidden', 'true');
    ctx = cv.getContext('2d');
    btn = doc.createElement('button'); btn.type = 'button'; btn.id = 'shuegukSnowBtn'; btn.innerHTML = FLAKE;
    doc.body.appendChild(cv); doc.body.appendChild(btn);
    resize(); paintBtn();
    btn.addEventListener('click', function () {
      var off = !isOff(); setOff(off); paintBtn();
      off ? stop(true) : start();
    });
    global.addEventListener('resize', resize);
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) stop(false); else if (!isOff()) start();
    });
    if (isOff()) cv.style.display = 'none'; else start();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})(window);
