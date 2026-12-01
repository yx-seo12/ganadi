/* 🌸 관리자 화면 */
(function () {
  'use strict';
  var S = window.Solbeut;
  var $ = function (id) { return document.getElementById(id); };
  var SS_PW = 'solbeut.adminPw';

  var password = '';
  var items = [];
  var sortKey = 'no', sortDir = -1; // 최신순
  var loading = false;

  function ssGet() { try { return sessionStorage.getItem(SS_PW) || ''; } catch (e) { return ''; } }
  function ssSet(v) { try { if (v) sessionStorage.setItem(SS_PW, v); else sessionStorage.removeItem(SS_PW); } catch (e) {} }

  function showAlert(el, type, html) {
    el.className = 'alert alert-' + type;
    el.innerHTML = html;
    el.hidden = false;
  }

  /* ---------- 로그인 ---------- */
  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (loading) return;
    var pw = $('pw').value;
    if (!pw) return;
    login(pw, true);
  });

  function login(pw, manual) {
    if (!S.getApiUrl()) {
      $('loginErrMsg').textContent = '먼저 아래 [연동 설정]에서 Apps Script 웹 앱 URL을 입력하고 저장해 주세요.';
      $('loginErr').hidden = false;
      $('settings').open = true;
      return;
    }
    loading = true;
    $('loginBtn').disabled = true;
    $('loginLabel').innerHTML = '<span class="spinner"></span> 확인 중…';
    $('loginErr').hidden = true;
    S.call({ action: 'list', password: pw }).then(function (res) {
      loading = false;
      $('loginBtn').disabled = false;
      $('loginLabel').textContent = '로그인';
      if (res.ok) {
        password = pw;
        ssSet(pw);
        $('pw').value = '';
        $('loginCard').classList.add('hidden');
        $('dash').classList.remove('hidden');
        $('logoutBtn').classList.remove('hidden');
        $('settings').open = false;
        applyData(res);
        if (manual) S.toast('환영해요, 관리자님 🌸', 'ok');
      } else {
        ssSet('');
        if (manual || res.code !== 'UNAUTHORIZED') {
          $('loginErrMsg').textContent = res.message || '로그인에 실패했어요.';
          $('loginErr').hidden = false;
        }
      }
    });
  }

  $('logoutBtn').addEventListener('click', function () {
    password = ''; items = []; ssSet('');
    $('tbody').innerHTML = '';
    $('dash').classList.add('hidden');
    $('logoutBtn').classList.add('hidden');
    $('loginCard').classList.remove('hidden');
    $('pw').focus();
  });

  /* ---------- 데이터 ---------- */
  function refresh() {
    if (!password || loading) return;
    loading = true;
    $('refreshBtn').disabled = true;
    $('refreshBtn').textContent = '⏳ 불러오는 중';
    S.call({ action: 'list', password: password }).then(function (res) {
      loading = false;
      $('refreshBtn').disabled = false;
      $('refreshBtn').textContent = '🔄 새로고침';
      if (res.ok) { applyData(res); S.toast('최신 내역을 불러왔어요', 'ok'); }
      else S.toast(res.message || '불러오지 못했어요', 'error');
    });
  }
  $('refreshBtn').addEventListener('click', refresh);

  function applyData(res) {
    items = Array.isArray(res.items) ? res.items : [];
    var students = {}, booths = {};
    items.forEach(function (it) {
      students[it.studentId] = true;
      booths[it.booth] = (booths[it.booth] || 0) + 1;
    });
    animateNumber($('statTotal'), typeof res.total === 'number' ? res.total : items.length);
    animateNumber($('statStudents'), Object.keys(students).length);
    animateNumber($('statBooths'), Object.keys(booths).length);
    $('updatedAt').textContent = '마지막 업데이트: ' + new Date().toLocaleString('ko-KR');

    // 부스별 막대
    var list = Object.keys(booths).map(function (k) { return [k, booths[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var max = list.length ? list[0][1] : 1;
    $('boothBars').innerHTML = list.length ? list.map(function (b) {
      return '<div class="booth-bar"><span class="name" title="' + S.escapeHtml(b[0]) + '">' + S.escapeHtml(b[0]) +
        '</span><span class="track"><span class="fill" style="display:block;width:' + (b[1] / max * 100) + '%"></span></span><span class="cnt">' + b[1] + '</span></div>';
    }).join('') : '<div class="empty">아직 제출된 내역이 없어요 🌱</div>';

    // 부스 필터
    var cur = $('boothFilter').value;
    $('boothFilter').innerHTML = '<option value="">전체 부스</option>' + list.map(function (b) {
      return '<option value="' + S.escapeHtml(b[0]) + '">' + S.escapeHtml(b[0]) + ' (' + b[1] + ')</option>';
    }).join('');
    if (booths[cur]) $('boothFilter').value = cur;

    // 스프레드시트 링크
    if (res.spreadsheetUrl) {
      S.saveSheetUrl(res.spreadsheetUrl);
      $('openSheetBtn').href = res.spreadsheetUrl;
      $('openSheetBtn').classList.remove('hidden');
      $('sheetUrl').value = res.spreadsheetUrl;
      $('sheetHint').textContent = '현재 연동된 스프레드시트: ' + (res.spreadsheetName || res.spreadsheetUrl) +
        ' — 다른 스프레드시트로 바꾸려면 주소를 넣고 [서버에 저장]을 누르세요.';
    }
    renderTable();
  }

  function animateNumber(el, to) {
    var from = parseInt(el.textContent, 10) || 0, start = null, dur = 600;
    if (from === to) { el.textContent = to; return; }
    function step(t) {
      if (!start) start = t;
      var p = Math.min(1, (t - start) / dur);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function filtered() {
    var q = $('search').value.trim().toLowerCase();
    var booth = $('boothFilter').value;
    var rows = items.filter(function (it) {
      if (booth && it.booth !== booth) return false;
      if (!q) return true;
      return (it.studentId + ' ' + it.name + ' ' + it.booth + ' ' + it.review + ' ' + it.submittedAt).toLowerCase().indexOf(q) !== -1;
    });
    rows.sort(function (a, b) {
      var x = a[sortKey], y = b[sortKey];
      if (sortKey === 'no') return (x - y) * sortDir;
      return String(x).localeCompare(String(y), 'ko', { numeric: true }) * sortDir;
    });
    return rows;
  }

  function renderTable() {
    var rows = filtered();
    $('shownCount').textContent = '표시 중: ' + rows.length + '건 / 전체 ' + items.length + '건';
    Array.prototype.forEach.call(document.querySelectorAll('#table th'), function (th) {
      th.querySelector('.arrow').textContent = th.dataset.key === sortKey ? (sortDir > 0 ? '▲' : '▼') : '';
    });
    if (!rows.length) {
      $('tbody').innerHTML = '<tr><td colspan="6" class="empty">' + (items.length ? '검색 결과가 없어요.' : '아직 제출된 내역이 없어요 🌱') + '</td></tr>';
      return;
    }
    var e = S.escapeHtml;
    $('tbody').innerHTML = rows.map(function (it) {
      return '<tr>' +
        '<td class="num" data-label="번호">' + e(it.no) + '</td>' +
        '<td class="nowrap" data-label="제출 시간">' + e(it.submittedAt) + '</td>' +
        '<td class="nowrap" data-label="학번">' + e(it.studentId) + '</td>' +
        '<td class="nowrap" data-label="이름">' + e(it.name) + '</td>' +
        '<td data-label="부스"><span class="chip">' + e(it.booth) + '</span></td>' +
        '<td class="review" data-label="감상문">' + e(it.review) + '</td>' +
        '</tr>';
    }).join('');
  }

  $('search').addEventListener('input', renderTable);
  $('boothFilter').addEventListener('change', renderTable);
  Array.prototype.forEach.call(document.querySelectorAll('#table th'), function (th) {
    th.addEventListener('click', function () {
      var k = th.dataset.key;
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      renderTable();
    });
  });

  /* ---------- CSV ---------- */
  $('csvBtn').addEventListener('click', function () {
    var rows = filtered();
    var cell = function (v) {
      var s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var csv = [['번호', '제출 시간', '학번', '이름', '부스 이름', '감상문']].concat(rows.map(function (it) {
      return [it.no, it.submittedAt, it.studentId, it.name, it.booth, it.review];
    })).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    var blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '솔벚축제_부스인증_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  /* ---------- 연동 설정 ---------- */
  function renderSettings() {
    var url = S.getApiUrl();
    $('apiUrl').value = url;
    var src = S.apiSource();
    $('apiSource').textContent = src === 'browser' ? '✔ 이 기기(브라우저)에 저장된 주소를 사용 중이에요.'
      : src === 'config' ? '✔ config.js 에 적힌 주소를 사용 중이에요.'
      : '아직 주소가 설정되지 않았어요.';
    if (!$('sheetUrl').value) $('sheetUrl').value = S.getSheetUrl();
    var base = location.href.replace(/admin\.html.*$/, '').replace(/[?#].*$/, '');
    if (!/\/$/.test(base)) base = base.replace(/[^/]*$/, '');
    $('shareLink').textContent = url ? base + (src === 'config' ? '' : '?api=' + encodeURIComponent(url)) : '연동 URL을 먼저 저장해 주세요.';
  }

  $('testBtn').addEventListener('click', function () {
    var url = $('apiUrl').value.trim();
    var box = $('apiResult');
    if (!S.isValidApiUrl(url)) {
      showAlert(box, 'error', '<span>🥀</span><div>주소 형식이 올바르지 않아요. <b>https://script.google.com/macros/s/…/exec</b> 형태여야 해요.</div>');
      return;
    }
    showAlert(box, 'warn', '<span>⏳</span><div>연결을 확인하는 중…</div>');
    S.call({ action: 'ping' }, { url: url, timeout: 20000 }).then(function (res) {
      if (res.ok && res.app === 'solbeut-booth') showAlert(box, 'ok', '<span>🌸</span><div><b>연결 성공!</b>[이 기기에 저장]을 눌러 적용하세요.</div>');
      else showAlert(box, 'error', '<span>🥀</span><div><b>연결 실패</b>' + S.escapeHtml(res.message || '응답이 올바르지 않아요.') +
        '<br>· 배포 시 <b>액세스 권한: 모든 사용자</b>로 했는지 · 코드 수정 후 <b>새 버전으로 다시 배포</b>했는지 확인해 주세요.</div>');
    });
  });

  $('saveApiBtn').addEventListener('click', function () {
    var url = $('apiUrl').value.trim();
    if (!S.isValidApiUrl(url)) {
      showAlert($('apiResult'), 'error', '<span>🥀</span><div>주소 형식이 올바르지 않아요. …/exec 로 끝나는 웹 앱 URL을 넣어 주세요.</div>');
      return;
    }
    S.saveApiUrl(url);
    renderSettings();
    showAlert($('apiResult'), 'ok', '<span>💾</span><div>이 기기에 저장했어요. 이제 로그인할 수 있어요.</div>');
  });

  $('resetApiBtn').addEventListener('click', function () {
    S.saveApiUrl('');
    renderSettings();
    $('apiResult').hidden = true;
    S.toast('이 기기에 저장한 주소를 지웠어요');
  });

  $('saveSheetBtn').addEventListener('click', function () {
    var box = $('sheetResult');
    var url = $('sheetUrl').value.trim();
    if (!password) { showAlert(box, 'warn', '<span>🔐</span><div>먼저 관리자 로그인을 해 주세요.</div>'); return; }
    if (url && !/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+/.test(url)) {
      showAlert(box, 'error', '<span>🥀</span><div>구글 스프레드시트 주소 형식이 아니에요.</div>'); return;
    }
    showAlert(box, 'warn', '<span>⏳</span><div>저장하는 중…</div>');
    S.call({ action: 'setSheet', password: password, spreadsheetUrl: url }).then(function (res) {
      if (res.ok) {
        showAlert(box, 'ok', '<span>📗</span><div><b>연동 완료!</b>이제부터 「' + S.escapeHtml(res.spreadsheetName) + '」에 저장돼요.</div>');
        refresh();
      } else {
        showAlert(box, 'error', '<span>🥀</span><div>' + S.escapeHtml(res.message || '저장하지 못했어요.') + '</div>');
      }
    });
  });

  $('copyLinkBtn').addEventListener('click', function () {
    var text = $('shareLink').textContent;
    if (!/^https?:/.test(text)) return;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
      S.toast('링크를 복사했어요 📋', 'ok');
    }).catch(function () {
      var r = document.createRange(); r.selectNodeContents($('shareLink'));
      var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      S.toast('링크를 길게 눌러 복사해 주세요');
    });
  });

  /* ---------- 시작 ---------- */
  renderSettings();
  if (!S.getApiUrl()) $('settings').open = true;
  var saved = ssGet();
  if (saved && S.getApiUrl()) login(saved, false);
})();
