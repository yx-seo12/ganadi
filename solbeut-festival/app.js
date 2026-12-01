/* 🌸 학생 제출 화면 */
(function () {
  'use strict';
  var S = window.Solbeut;
  var MIN = S.minLength;
  var OTHER = '__other__';

  var $ = function (id) { return document.getElementById(id); };
  var form = $('form'), studentId = $('studentId'), nameEl = $('name');
  var boothSelect = $('boothSelect'), boothInput = $('booth'), review = $('review');
  var submitBtn = $('submitBtn'), submitLabel = $('submitLabel');
  var counter = $('counter'), counterFill = $('counterFill'), counterNum = $('counterNum'), counterMsg = $('counterMsg');
  var errorBox = $('errorBox'), errorTitle = $('errorTitle'), errorMsg = $('errorMsg');
  var formCard = $('formCard'), successCard = $('successCard');

  var submitting = false;      // 중복 제출 방지 (요청 진행 중)
  var submissionId = S.uuid(); // 같은 제출이 두 번 저장되지 않도록 서버에 함께 보냄
  var touched = {};

  S.initPetals();
  Array.prototype.forEach.call(document.querySelectorAll('.min-len'), function (el) { el.textContent = MIN; });
  if (!S.getApiUrl()) $('configWarn').hidden = false;

  /* ----- 부스 목록 ----- */
  if (S.booths.length) {
    var opts = '<option value="">부스를 선택해 주세요 🌷</option>';
    S.booths.forEach(function (b) { opts += '<option value="' + S.escapeHtml(b) + '">' + S.escapeHtml(b) + '</option>'; });
    opts += '<option value="' + OTHER + '">✏️ 목록에 없어요 (직접 입력)</option>';
    boothSelect.innerHTML = opts;
    boothSelect.classList.remove('hidden');
    boothSelect.id = 'boothSelect';
    document.querySelector('label[for="booth"]').setAttribute('for', 'boothSelect');
    boothInput.classList.add('hidden', 'other-booth');
    boothInput.placeholder = '부스 이름을 직접 입력해 주세요';
    boothSelect.addEventListener('change', function () {
      var other = boothSelect.value === OTHER;
      boothInput.classList.toggle('hidden', !other);
      if (other) boothInput.focus();
      touched.booth = true;
      update();
    });
  }

  function boothValue() {
    if (S.booths.length && boothSelect.value !== OTHER) return boothSelect.value.trim();
    return boothInput.value.trim();
  }

  /* ----- 검사 ----- */
  function validate() {
    var e = {};
    var id = studentId.value.trim();
    if (!id) e.studentId = '학번을 입력해 주세요.';
    else if (!/^[0-9]{4,10}$/.test(id)) e.studentId = '학번은 숫자 4~10자리로 입력해 주세요.';
    if (!nameEl.value.trim()) e.name = '이름을 입력해 주세요.';
    if (!boothValue()) e.booth = '체험한 부스를 선택하거나 입력해 주세요.';
    if (S.countChars(review.value) < MIN) e.review = '감상문을 ' + MIN + '자 이상 써 주세요.';
    return e;
  }

  function showFieldErrors(e, all) {
    [['studentId', studentId], ['name', nameEl], ['booth', S.booths.length && boothSelect.value !== OTHER ? boothSelect : boothInput]].forEach(function (pair) {
      var key = pair[0], el = pair[1];
      var show = (all || touched[key]) && e[key];
      $(key + 'Err').textContent = show ? e[key] : '';
      el.classList.toggle('invalid', !!show);
    });
  }

  function update() {
    var n = S.countChars(review.value);
    var ok = n >= MIN;
    counterNum.textContent = n;
    counterFill.style.width = Math.min(100, (n / MIN) * 100) + '%';
    counter.classList.toggle('ok', ok);
    counterMsg.textContent = ok ? '✅ 제출할 수 있어요!' : (n === 0 ? MIN + '자 이상 써 주세요' : (MIN - n) + '자 더 써 주세요');
    review.classList.toggle('invalid', touched.review && !ok);

    var e = validate();
    showFieldErrors(e, false);
    var ready = Object.keys(e).length === 0;
    if (submitting) return;
    submitBtn.disabled = !ready;
    submitBtn.classList.toggle('ready', ready);
    if (ready) submitLabel.textContent = '🌸 인증 제출하기';
    else if (!ok) submitLabel.textContent = '감상문을 ' + MIN + '자 이상 써 주세요';
    else submitLabel.textContent = '빈 칸을 모두 채워 주세요';
  }

  studentId.addEventListener('input', function () {
    var digits = studentId.value.replace(/[^0-9]/g, '');
    if (digits !== studentId.value) studentId.value = digits;
    update();
  });
  [studentId, nameEl, boothInput, review].forEach(function (el) {
    el.addEventListener('input', function () { submissionId = S.uuid(); update(); });
    el.addEventListener('blur', function () { touched[el.id] = true; update(); });
  });
  boothSelect.addEventListener('change', function () { submissionId = S.uuid(); });
  review.addEventListener('compositionend', update);

  /* ----- 제출 ----- */
  function setLoading(on) {
    submitting = on;
    submitBtn.disabled = on;
    submitBtn.classList.remove('ready');
    submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
    if (on) submitLabel.innerHTML = '<span class="spinner" aria-hidden="true"></span> 제출하는 중… 잠시만요';
    [studentId, nameEl, boothInput, boothSelect, review].forEach(function (el) { el.readOnly = on; if (el.tagName === 'SELECT') el.disabled = on; });
  }

  function showError(title, msg) {
    errorTitle.textContent = title;
    errorMsg.textContent = msg;
    errorBox.hidden = false;
    errorBox.classList.remove('shake'); void errorBox.offsetWidth; errorBox.classList.add('shake');
    errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (submitting) return; // 여러 번 눌러도 한 번만
    touched = { studentId: true, name: true, booth: true, review: true };
    var e = validate();
    showFieldErrors(e, true);
    update();
    if (Object.keys(e).length) { form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); return; }
    if (!S.getApiUrl()) { showError('제출 서버가 연결되지 않았어요', '관리자(선생님)께 연동 URL 설정을 요청해 주세요.'); return; }

    errorBox.hidden = true;
    var payload = {
      action: 'submit',
      submissionId: submissionId,
      studentId: studentId.value.trim(),
      name: nameEl.value.trim(),
      booth: boothValue(),
      review: review.value.trim()
    };
    setLoading(true);

    S.call(payload).then(function (res) {
      setLoading(false);
      if (res && res.ok) {
        onSuccess(payload, res);
      } else {
        var title = res && res.code === 'ALREADY_DONE' ? '이미 인증한 부스예요' : '제출하지 못했어요';
        showError(title, (res && res.message) || '알 수 없는 오류가 발생했어요. 다시 시도해 주세요.');
        update();
      }
    });
  });

  function onSuccess(p, res) {
    var rows = [
      ['학번', p.studentId], ['이름', p.name], ['부스', p.booth], ['제출 시간', res.submittedAt || new Date().toLocaleString('ko-KR')]
    ];
    $('receipt').innerHTML = rows.map(function (r) {
      return '<div><span class="k">' + r[0] + '</span><span class="v">' + S.escapeHtml(r[1]) + '</span></div>';
    }).join('');
    $('successMsg').innerHTML = S.escapeHtml(p.name) + ' 학생, <b>「' + S.escapeHtml(p.booth) + '」</b> 부스 인증이 완료되었어요!<br>봄꽃처럼 즐거운 축제 보내세요 🌸';
    formCard.hidden = true;
    successCard.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(function () {
      var r = successCard.getBoundingClientRect();
      S.burst(r.left + r.width / 2, Math.max(120, r.top + 80), 110);
    }, 250);
  }

  $('againBtn').addEventListener('click', function () {
    // 학번·이름은 그대로 두고 부스와 감상문만 비움
    review.value = '';
    boothInput.value = '';
    if (S.booths.length) { boothSelect.value = ''; boothInput.classList.add('hidden'); }
    submissionId = S.uuid();
    touched = {};
    successCard.hidden = true;
    formCard.hidden = false;
    formCard.style.animation = 'none'; void formCard.offsetWidth; formCard.style.animation = '';
    update();
    (S.booths.length ? boothSelect : boothInput).focus();
  });

  update();
})();
