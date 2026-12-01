/* 🌸 공통 기능: 설정 불러오기, 서버 통신, 벚꽃 애니메이션 */
(function () {
  'use strict';

  var BOOT = window.SOLBEUT_BOOT || {};

  var Solbeut = {
    minLength: BOOT.minLength || 20,
    booths: Array.isArray(BOOT.booths) ? BOOT.booths.filter(Boolean) : [],
    appUrl: BOOT.appUrl || '',

    /** 공백 포함 글자 수 (앞뒤 공백 제외, 이모지도 1자로) */
    countChars: function (s) { return Array.from(String(s || '').trim()).length; },

    /** 구글 Apps Script 서버 함수 호출. 항상 {ok, ...} 형태로 돌려줌 */
    call: function (payload, opts) {
      var timeoutMs = (opts && opts.timeout) || 30000;
      return new Promise(function (resolve) {
        var done = false;
        var finish = function (v) { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
        var timer = setTimeout(function () {
          finish({ ok: false, code: 'TIMEOUT', message: '서버 응답이 너무 늦어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' });
        }, timeoutMs);
        if (!(window.google && google.script && google.script.run)) {
          finish({ ok: false, code: 'NO_SERVER', message: '구글 Apps Script 웹 앱 주소로 접속해야 제출할 수 있어요.' });
          return;
        }
        google.script.run
          .withSuccessHandler(function (res) {
            finish(res && typeof res === 'object' ? res : { ok: false, code: 'BAD_RESPONSE', message: '서버 응답이 올바르지 않아요.' });
          })
          .withFailureHandler(function (err) {
            finish({ ok: false, code: 'NETWORK', message: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' + (err && err.message ? ' (' + err.message + ')' : '') });
          })
          .api(payload);
      });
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
