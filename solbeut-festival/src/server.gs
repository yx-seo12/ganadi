/**
 * 🌸 솔벚 축제 부스 인증제 — 올인원 Apps Script
 *
 * 이 파일 하나에 웹사이트(학생 화면 + 관리자 화면)와 저장 기능이 모두 들어 있어요.
 * 아무것도 고칠 필요 없어요. 붙여 넣고 → 저장 → 배포하면 끝!
 * (관리자 비밀번호와 부스 목록은 관리자 화면에서 설정합니다.)
 */

var SHEET_NAME = '제출내역';
var MIN_REVIEW_LENGTH = 20;
var MAX_REVIEW_LENGTH = 2000;
var HEADERS = ['제출 시간', '학번', '이름', '부스 이름', '감상문', '제출ID'];
var TIMEZONE = 'Asia/Seoul';

/* ---------- 웹페이지 보여주기 ---------- */
function doGet(e) {
  var page = e && e.parameter && e.parameter.page === 'admin' ? 'admin' : 'index';
  var boot = {
    page: page,
    appUrl: ScriptApp.getService().getUrl(),
    booths: getBooths_(),
    minLength: MIN_REVIEW_LENGTH
  };
  var html = PAGES[page].join('\n')
    .replace('/*__BOOT__*/', 'window.SOLBEUT_BOOT = ' + JSON.stringify(boot).replace(/</g, '\\u003c') + ';');
  return HtmlService.createHtmlOutput(html)
    .setTitle(page === 'admin' ? '솔벚 인증제 관리자' : '솔벚 축제 부스 인증제')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 웹페이지가 부르는 함수 (google.script.run.api) ---------- */
function api(body) {
  try {
    body = body || {};
    switch (body.action) {
      case 'submit':    return handleSubmit_(body);
      case 'status':    return { ok: true, needsSetup: !getProp_('ADMIN_PW_HASH') };
      case 'setup':     return handleSetup_(body);
      case 'list':      return handleList_(body);
      case 'setSheet':  return handleSetSheet_(body);
      case 'setBooths': return handleSetBooths_(body);
      case 'changePw':  return handleChangePw_(body);
      default:          return fail_('BAD_ACTION', '알 수 없는 요청입니다.');
    }
  } catch (err) {
    return fail_('SERVER_ERROR', '서버 오류가 발생했어요: ' + (err && err.message ? err.message : err));
  }
}

/* ---------- 학생 제출 ---------- */
function handleSubmit_(body) {
  var studentId = clean_(body.studentId);
  var name = clean_(body.name);
  var booth = clean_(body.booth);
  var review = String(body.review == null ? '' : body.review).trim();
  var submissionId = clean_(body.submissionId).slice(0, 64);

  if (!/^[0-9]{4,10}$/.test(studentId)) return fail_('INVALID', '학번은 숫자 4~10자리로 입력해 주세요.');
  if (name.length < 1 || name.length > 20) return fail_('INVALID', '이름을 1~20자로 입력해 주세요.');
  if (booth.length < 1 || booth.length > 50) return fail_('INVALID', '부스 이름을 입력해 주세요.');
  var len = Array.from(review).length;
  if (len < MIN_REVIEW_LENGTH) return fail_('TOO_SHORT', '감상문은 공백 포함 ' + MIN_REVIEW_LENGTH + '자 이상이어야 해요. (현재 ' + len + '자)');
  if (len > MAX_REVIEW_LENGTH) return fail_('TOO_LONG', '감상문은 ' + MAX_REVIEW_LENGTH + '자 이하로 써 주세요.');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('BUSY', '지금 제출하는 친구들이 많아요. 잠시 후 다시 시도해 주세요.');
  try {
    var sheet = getSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (submissionId && r[5] === submissionId) {
          return { ok: true, duplicate: true, submittedAt: r[0], message: '이미 제출이 완료되었어요.' };
        }
        if (r[1] === studentId && normalize_(r[3]) === normalize_(booth)) {
          return fail_('ALREADY_DONE', '이미 「' + booth + '」 부스를 인증했어요! 다른 부스를 체험해 보세요 🌸');
        }
      }
    }
    var now = new Date();
    var range = sheet.getRange(lastRow + 1, 1, 1, HEADERS.length);
    range.setNumberFormats([['yyyy-mm-dd hh:mm:ss', '@', '@', '@', '@', '@']]);
    range.setValues([[now, studentId, safe_(name), safe_(booth), safe_(review), submissionId]]);
    SpreadsheetApp.flush();
    return { ok: true, submittedAt: Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss') };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 관리자 ---------- */
function handleSetup_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (getProp_('ADMIN_PW_HASH')) return fail_('ALREADY_SET', '관리자 비밀번호가 이미 설정되어 있어요. 로그인해 주세요.');
    var pw = String(body.newPassword || '');
    if (pw.length < 4) return fail_('INVALID', '비밀번호는 4자 이상으로 정해 주세요.');
    setProp_('ADMIN_PW_HASH', hash_(pw));
    return handleList_({ password: pw });
  } finally {
    lock.releaseLock();
  }
}

function handleChangePw_(body) {
  if (!checkPassword_(body.password)) return fail_('UNAUTHORIZED', '현재 비밀번호가 올바르지 않아요.');
  var pw = String(body.newPassword || '');
  if (pw.length < 4) return fail_('INVALID', '새 비밀번호는 4자 이상으로 정해 주세요.');
  setProp_('ADMIN_PW_HASH', hash_(pw));
  return { ok: true, message: '비밀번호를 바꿨어요.' };
}

function handleList_(body) {
  if (!checkPassword_(body.password)) return fail_('UNAUTHORIZED', '관리자 비밀번호가 올바르지 않아요.');
  var sheet = getSheet_();
  var lastRow = sheet.getLastRow();
  var items = [];
  if (lastRow >= 2) {
    var values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (v[0] === '' && v[1] === '') continue;
      var t = v[0] instanceof Date ? Utilities.formatDate(v[0], TIMEZONE, 'yyyy-MM-dd HH:mm:ss') : String(v[0]);
      items.push({ no: i + 1, submittedAt: t, studentId: String(v[1]), name: String(v[2]), booth: String(v[3]), review: String(v[4]) });
    }
  }
  var ss = sheet.getParent();
  return { ok: true, total: items.length, items: items, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName(), booths: getBooths_() };
}

function handleSetSheet_(body) {
  if (!checkPassword_(body.password)) return fail_('UNAUTHORIZED', '관리자 비밀번호가 올바르지 않아요.');
  var url = clean_(body.spreadsheetUrl);
  if (!url) {
    deleteProp_('SPREADSHEET_URL');
  } else {
    if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+/.test(url)) {
      return fail_('INVALID', '구글 스프레드시트 주소 형식이 아니에요. (https://docs.google.com/spreadsheets/d/... )');
    }
    try { SpreadsheetApp.openByUrl(url); } catch (err) {
      return fail_('NO_ACCESS', '이 스프레드시트를 열 수 없어요. 내 구글 계정에 편집 권한이 있는지 확인해 주세요.');
    }
    setProp_('SPREADSHEET_URL', url);
  }
  var ss = getSheet_().getParent();
  return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName() };
}

function handleSetBooths_(body) {
  if (!checkPassword_(body.password)) return fail_('UNAUTHORIZED', '관리자 비밀번호가 올바르지 않아요.');
  var list = (Array.isArray(body.booths) ? body.booths : [])
    .map(clean_).filter(function (b) { return b && b.length <= 50; }).slice(0, 200);
  setProp_('BOOTHS', JSON.stringify(list));
  return { ok: true, booths: list };
}

/* ---------- 도우미 ---------- */
function getBooths_() {
  try { var v = JSON.parse(getProp_('BOOTHS') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}

function getSpreadsheet_() {
  var url = getProp_('SPREADSHEET_URL');
  if (url) return SpreadsheetApp.openByUrl(url);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('연결된 스프레드시트가 없어요. 스프레드시트의 [확장 프로그램 → Apps Script]에서 이 코드를 붙여 넣었는지 확인해 주세요.');
  return active;
}

function getSheet_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      .setFontWeight('bold').setBackground('#ffd6e3').setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    [160, 90, 90, 160, 420, 120].forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
  }
  return sheet;
}

function checkPassword_(pw) {
  var saved = getProp_('ADMIN_PW_HASH');
  var ok = !!saved && typeof pw === 'string' && pw.length > 0 && hash_(pw) === saved;
  if (!ok) Utilities.sleep(800);
  return ok;
}

function hash_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'solbeut:' + s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function getProp_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function deleteProp_(k) { PropertiesService.getScriptProperties().deleteProperty(k); }
function clean_(v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim(); }
function normalize_(s) { return String(s).replace(/\s+/g, '').toLowerCase(); }
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function fail_(code, message) { return { ok: false, code: code, message: message }; }

/** 관리자 비밀번호를 잊어버렸을 때: 편집기에서 이 함수를 골라 ▶실행하면 초기화돼요. */
function resetAdminPassword() {
  deleteProp_('ADMIN_PW_HASH');
  Logger.log('관리자 비밀번호를 초기화했어요. 관리자 화면에서 새로 정해 주세요.');
}
