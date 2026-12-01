/* 🌸 관리자 화면 */
(function () {
  'use strict';
  var S = window.Solbeut;
  var $ = function (id) { return document.getElementById(id); };
  var SS_PW = 'solbeut.adminPw';

  var password = '';
  var items = [];
  var sortKey = 'no', sortDir = -1; // 최신순
  var busy = false;

  function ssGet() { try { return sessionStorage.getItem(SS_PW) || ''; } catch (e) { return ''; } }
  function ssSet(v) { try { if (v) sessionStorage.setItem(SS_PW, v); else sessionStorage.removeItem(SS_PW); } catch (e) {} }

  function showAlert(el, type, html) { el.className = 'alert alert-' + type; el.innerHTML = html; el.hidden = false; }
  function show(id) { ['checkingCard', 'setupCard', 'loginCard', 'dash'].forEach(function (c) { $(c).classList.toggle('hidden', c !== id); }); }
  function btnLoading(btn, label, on, text) {
    btn.disabled = on;
    label.innerHTML = on ? '<span class="spinner"></span> ' + text : text;
  }

  if (S.appUrl) $('studentLinkBtn').href = S.appUrl;

  /* ---------- 처음 설정 ---------- */
  $('setupForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var a = $('newPw').value, b = $('newPw2').value;
    if (a.length < 4) { $('setupErrMsg').textContent = '비밀번호는 4자 이상으로 정해 주세요.'; $('setupErr').hidden = false; return; }
    if (a !== b) { $('setupErrMsg').textContent = '두 비밀번호가 서로 달라요.'; $('setupErr').hidden = false; return; }
    busy = true; $('setupErr').hidden = true;
    btnLoading($('setupBtn'), $('setupLabel'), true, '설정하는 중…');
    S.call({ action: 'setup', newPassword: a }).then(function (res) {
      busy = false;
      btnLoading($('setupBtn'), $('setupLabel'), false, '비밀번호 정하고 시작하기');
      if (res.ok) { enter(a, res); S.toast('설정 완료! 이제 학생들에게 주소를 나눠 주세요 🌸', 'ok'); S.burst(); }
      else if (res.code === 'ALREADY_SET') { show('loginCard'); }
      else { $('setupErrMsg').textContent = res.message; $('setupErr').hidden = false; }
    });
  });

  /* ---------- 로그인 ---------- */
  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy || !$('pw').value) return;
    login($('pw').value, true);
  });

  function login(pw, manual) {
    busy = true;
    btnLoading($('loginBtn'), $('loginLabel'), true, '확인 중…');
    $('loginErr').hidden = true;
    S.call({ action: 'list', password: pw }).then(function (res) {
      busy = false;
      btnLoading($('loginBtn'), $('loginLabel'), false, '로그인');
      if (res.ok) {
        enter(pw, res);
        if (manual) S.toast('환영해요, 관리자님 🌸', 'ok');
      } else {
        ssSet('');
        show('loginCard');
        if (manual || res.code !== 'UNAUTHORIZED') { $('loginErrMsg').textContent = res.message || '로그인에 실패했어요.'; $('loginErr').hidden = false; }
      }
    });
  }

  function enter(pw, res) {
    password = pw; ssSet(pw);
    $('pw').value = ''; $('newPw').value = ''; $('newPw2').value = '';
    show('dash');
    $('logoutBtn').classList.remove('hidden');
    $('studentUrl').textContent = S.appUrl || '(웹 앱 주소)';
    $('qrBtn').href = 'https://quickchart.io/qr?size=500&margin=2&text=' + encodeURIComponent(S.appUrl || '');
    applyData(res);
  }

  $('logoutBtn').addEventListener('click', function () {
    password = ''; items = []; ssSet('');
    $('tbody').innerHTML = '';
    $('logoutBtn').classList.add('hidden');
    show('loginCard');
    $('pw').focus();
  });

  /* ---------- 데이터 ---------- */
  function refresh(silent) {
    if (!password || busy) return;
    busy = true;
    $('refreshBtn').disabled = true; $('refreshBtn').textContent = '⏳ 불러오는 중';
    S.call({ action: 'list', password: password }).then(function (res) {
      busy = false;
      $('refreshBtn').disabled = false; $('refreshBtn').textContent = '🔄 새로고침';
      if (res.ok) { applyData(res); if (!silent) S.toast('최신 내역을 불러왔어요', 'ok'); }
      else S.toast(res.message || '불러오지 못했어요', 'error');
    });
  }
  $('refreshBtn').addEventListener('click', function () { refresh(false); });

  function applyData(res) {
    items = Array.isArray(res.items) ? res.items : [];
    var students = {}, booths = {};
    items.forEach(function (it) { students[it.studentId] = true; booths[it.booth] = (booths[it.booth] || 0) + 1; });
    animateNumber($('statTotal'), typeof res.total === 'number' ? res.total : items.length);
    animateNumber($('statStudents'), Object.keys(students).length);
    animateNumber($('statBooths'), Object.keys(booths).length);
    $('updatedAt').textContent = '마지막 업데이트: ' + new Date().toLocaleString('ko-KR');

    var list = Object.keys(booths).map(function (k) { return [k, booths[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var max = list.length ? list[0][1] : 1;
    $('boothBars').innerHTML = list.length ? list.map(function (b) {
      return '<div class="booth-bar"><span class="name" title="' + S.escapeHtml(b[0]) + '">' + S.escapeHtml(b[0]) +
        '</span><span class="track"><span class="fill" style="display:block;width:' + (b[1] / max * 100) + '%"></span></span><span class="cnt">' + b[1] + '</span></div>';
    }).join('') : '<div class="empty">아직 제출된 내역이 없어요 🌱</div>';

    var cur = $('boothFilter').value;
    $('boothFilter').innerHTML = '<option value="">전체 부스</option>' + list.map(function (b) {
      return '<option value="' + S.escapeHtml(b[0]) + '">' + S.escapeHtml(b[0]) + ' (' + b[1] + ')</option>';
    }).join('');
    if (booths[cur]) $('boothFilter').value = cur;

    if (res.spreadsheetUrl) {
      $('openSheetBtn').href = res.spreadsheetUrl;
      $('openSheetBtn').classList.remove('hidden');
      $('sheetHint').textContent = '지금 저장되는 곳: 「' + (res.spreadsheetName || '') + '」 스프레드시트. 다른 시트에 저장하고 싶을 때만 주소를 넣고 바꾸세요. (비우고 저장하면 기본값)';
    }
    if (Array.isArray(res.booths) && document.activeElement !== $('boothList')) $('boothList').value = res.booths.join('\n');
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
    var cell = function (v) {
      var s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var csv = [['번호', '제출 시간', '학번', '이름', '부스 이름', '감상문']].concat(filtered().map(function (it) {
      return [it.no, it.submittedAt, it.studentId, it.name, it.booth, it.review];
    })).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = '솔벚축제_부스인증_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  /* ---------- 설정 ---------- */
  $('saveBoothsBtn').addEventListener('click', function () {
    var list = $('boothList').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    showAlert($('boothResult'), 'warn', '<span>⏳</span><div>저장하는 중…</div>');
    S.call({ action: 'setBooths', password: password, booths: list }).then(function (res) {
      if (res.ok) {
        $('boothList').value = res.booths.join('\n');
        showAlert($('boothResult'), 'ok', '<span>🎪</span><div><b>저장 완료!</b>' + (res.booths.length ? '부스 ' + res.booths.length + '곳이 학생 화면에 나타나요. (학생 화면 새로고침 시 반영)' : '학생이 부스 이름을 직접 입력해요.') + '</div>');
      } else showAlert($('boothResult'), 'error', '<span>🥀</span><div>' + S.escapeHtml(res.message) + '</div>');
    });
  });

  $('saveSheetBtn').addEventListener('click', function () {
    var box = $('sheetResult'), url = $('sheetUrl').value.trim();
    if (url && !/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+/.test(url)) {
      showAlert(box, 'error', '<span>🥀</span><div>구글 스프레드시트 주소 형식이 아니에요.</div>'); return;
    }
    showAlert(box, 'warn', '<span>⏳</span><div>저장하는 중…</div>');
    S.call({ action: 'setSheet', password: password, spreadsheetUrl: url }).then(function (res) {
      if (res.ok) {
        showAlert(box, 'ok', '<span>📗</span><div><b>변경 완료!</b>이제부터 「' + S.escapeHtml(res.spreadsheetName) + '」에 저장돼요.</div>');
        refresh(true);
      } else showAlert(box, 'error', '<span>🥀</span><div>' + S.escapeHtml(res.message || '저장하지 못했어요.') + '</div>');
    });
  });

  $('changePwBtn').addEventListener('click', function () {
    var box = $('pwResult'), np = $('changePw').value;
    if (np.length < 4) { showAlert(box, 'error', '<span>🥀</span><div>새 비밀번호는 4자 이상이어야 해요.</div>'); return; }
    S.call({ action: 'changePw', password: password, newPassword: np }).then(function (res) {
      if (res.ok) { password = np; ssSet(np); $('changePw').value = ''; showAlert(box, 'ok', '<span>🔐</span><div>비밀번호를 바꿨어요.</div>'); }
      else showAlert(box, 'error', '<span>🥀</span><div>' + S.escapeHtml(res.message) + '</div>');
    });
  });

  $('copyLinkBtn').addEventListener('click', function () {
    var text = $('studentUrl').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
      S.toast('주소를 복사했어요 📋', 'ok');
    }).catch(function () {
      var r = document.createRange(); r.selectNodeContents($('studentUrl'));
      var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      S.toast('선택된 주소를 길게 눌러 복사해 주세요');
    });
  });

  /* ---------- 시작 ---------- */
  S.initPetals(10);
  var saved = ssGet();
  if (saved) { login(saved, false); }
  else {
    S.call({ action: 'status' }).then(function (res) {
      if (res.ok && res.needsSetup) show('setupCard');
      else {
        show('loginCard');
        if (!res.ok) { $('loginErrMsg').textContent = res.message; $('loginErr').hidden = false; }
      }
    });
  }
})();
