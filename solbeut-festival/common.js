/* 🌸 공통 기능: 설정 불러오기, 서버 통신, 벚꽃 애니메이션 */
(function () {
  'use strict';

  var CFG = window.SOLBEUT_CONFIG || {};
  var LS_API = 'solbeut.apiUrl';
  var LS_SHEET = 'solbeut.sheetUrl';

  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }

  function isValidApiUrl(u) {
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(String(u || '').trim());
  }

  // 링크에 ?api=... 가 붙어 있으면 이 기기에 저장 (학생용 공유 링크)
  (function readQuery() {
    try {
      var p = new URLSearchParams(location.search);
      var api = p.get('api');
      if (api && isValidApiUrl(api)) lsSet(LS_API, api.trim());
    } catch (e) {}
  })();

  var Solbeut = {
    minLength: CFG.MIN_REVIEW_LENGTH || 20,
    booths: Array.isArray(CFG.BOOTHS) ? CFG.BOOTHS.filter(Boolean) : [],
    isValidApiUrl: isValidApiUrl,

    /** 우선순위: 이 기기에 저장한 값 → config.js */
    getApiUrl: function () { return (lsGet(LS_API) || CFG.APPS_SCRIPT_URL || '').trim(); },
    getSheetUrl: function () { return (lsGet(LS_SHEET) || CFG.SPREADSHEET_URL || '').trim(); },
    saveApiUrl: function (u) { lsSet(LS_API, (u || '').trim()); },
    saveSheetUrl: function (u) { lsSet(LS_SHEET, (u || '').trim()); },
    apiSource: function () { return lsGet(LS_API) ? 'browser' : (CFG.APPS_SCRIPT_URL ? 'config' : 'none'); },

    /** 공백 포함 글자 수 (앞뒤 공백 제외, 이모지도 1자로) */
    countChars: function (s) { return Array.from(String(s || '').trim()).length; },

    /** Apps Script 웹 앱 호출. 항상 {ok, ...} 형태로 돌려줌 */
    call: function (payload, opts) {
      var url = (opts && opts.url) || Solbeut.getApiUrl();
      if (!url) return Promise.resolve({ ok: false, code: 'NO_URL', message: '연동 URL이 설정되지 않았어요. 선생님(관리자)께 알려 주세요.' });
      var timeoutMs = (opts && opts.timeout) || 30000;
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
      // text/plain 으로 보내야 브라우저의 CORS 사전 요청 없이 Apps Script 로 전달됩니다.
      return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      }).then(function (text) {
        var data;
        try { data = JSON.parse(text); } catch (e) {
          return { ok: false, code: 'BAD_RESPONSE', message: '서버 응답을 읽을 수 없어요. 웹 앱 배포 설정(액세스 권한: 모든 사용자)을 확인해 주세요.' };
        }
        return data && typeof data === 'object' ? data : { ok: false, code: 'BAD_RESPONSE', message: '서버 응답이 올바르지 않아요.' };
      }).catch(function (err) {
        var aborted = err && err.name === 'AbortError';
        return {
          ok: false,
          code: aborted ? 'TIMEOUT' : 'NETWORK',
          message: aborted
            ? '서버 응답이 너무 늦어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
            : '서버에 연결하지 못했어요. 인터넷 연결 또는 연동 URL을 확인해 주세요.'
        };
      }).finally(function () { if (timer) clearTimeout(timer); });
    },

    uuid: function () {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    },

    escapeHtml: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },

    toast: function (msg, type) {
      var el = document.createElement('div');
      el.className = 'toast ' + (type || '');
      el.setAttribute('role', 'status');
      el.textContent = msg;
      document.body.appendChild(el);
      requestAnimationFrame(function () { el.classList.add('show'); });
      setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 400); }, 2600);
    }
  };

  /* ---------- 벚꽃 꽃잎 캔버스 ---------- */
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas, ctx, petals = [], W = 0, H = 0, DPR = 1, running = false;
  var COLORS = ['#ffc1d6', '#ffb3cb', '#ffd6e3', '#ffe4ec', '#f9a8c4', '#ffffff'];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function makePetal(burst, x, y) {
    var size = burst ? 7 + Math.random() * 9 : 6 + Math.random() * 7;
    var p = {
      x: x != null ? x : Math.random() * W,
      y: y != null ? y : -20 - Math.random() * H,
      s: size,
      vx: burst ? (Math.random() - 0.5) * 9 : -0.3 + Math.random() * 0.8,
      vy: burst ? -4 - Math.random() * 7 : 0.6 + Math.random() * 1.1,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.06,
      sway: Math.random() * Math.PI * 2,
      color: COLORS[(Math.random() * COLORS.length) | 0],
      burst: !!burst,
      life: burst ? 1 : 0
    };
    return p;
  }

  function drawPetal(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.burst ? Math.max(0, Math.min(1, p.life)) : 0.85;
    ctx.fillStyle = p.color;
    var s = p.s;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.9, -s * 0.9, s * 0.8, s * 0.5, 0, s);
    ctx.bezierCurveTo(-s * 0.8, s * 0.5, -s * 0.9, -s * 0.9, 0, -s);
    ctx.fill();
    // 벚꽃잎 끝의 갈라진 홈
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.55); ctx.lineTo(-s * 0.18, -s * 1.05); ctx.lineTo(s * 0.18, -s * 1.05);
    ctx.fill();
    ctx.restore();
  }

  function tick() {
    ctx.clearRect(0, 0, W, H);
    for (var i = petals.length - 1; i >= 0; i--) {
      var p = petals[i];
      p.sway += 0.02;
      if (p.burst) {
        p.vy += 0.18; p.vx *= 0.985; p.life -= 0.006;
        p.x += p.vx + Math.sin(p.sway) * 0.6; p.y += Math.min(p.vy, 3.2);
        if (p.life <= 0 || p.y > H + 30) { petals.splice(i, 1); continue; }
      } else {
        p.x += p.vx + Math.sin(p.sway) * 0.5; p.y += p.vy;
        if (p.y > H + 20 || p.x < -30 || p.x > W + 30) { petals[i] = makePetal(false, Math.random() * W, -20); }
      }
      p.rot += p.vr;
      drawPetal(p);
    }
    if (petals.length) requestAnimationFrame(tick); else running = false;
  }

  function start() { if (!running) { running = true; requestAnimationFrame(tick); } }

  Solbeut.initPetals = function (count) {
    canvas = document.createElement('canvas');
    canvas.className = 'petal-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    if (reduceMotion) return;
    var n = count != null ? count : (W < 600 ? 14 : 26);
    for (var i = 0; i < n; i++) petals.push(makePetal(false));
    start();
  };

  /** 제출 성공 시 꽃잎 폭죽 */
  Solbeut.burst = function (x, y, n) {
    if (!ctx) return;
    var cx = x != null ? x : W / 2, cy = y != null ? y : H * 0.45;
    var count = reduceMotion ? 0 : (n || 90);
    for (var i = 0; i < count; i++) petals.push(makePetal(true, cx + (Math.random() - 0.5) * 60, cy + (Math.random() - 0.5) * 30));
    // 화면 위에서도 꽃비
    for (var j = 0; j < count / 2; j++) {
      var p = makePetal(true, Math.random() * W, -10 - Math.random() * 80);
      p.vy = 1 + Math.random() * 2; p.vx = (Math.random() - 0.5) * 2; p.life = 1.6;
      petals.push(p);
    }
    start();
  };

  window.Solbeut = Solbeut;
})();
