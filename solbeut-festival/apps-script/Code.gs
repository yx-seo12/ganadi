/**
 * 🌸 솔벚 축제 부스 인증제 — Google Apps Script 웹 앱 (서버 코드)
 *
 * 이 코드는 구글 스프레드시트에 학생 제출 내용을 저장하고,
 * 관리자에게 전체 제출 내역을 돌려주는 역할을 합니다.
 *
 * ▶ 설치 방법은 README.md 의 「2단계」를 그대로 따라 하세요.
 * ▶ 아래 [설정] 부분만 바꾸면 됩니다. 나머지는 건드리지 않아도 돼요.
 */

/* ===================== [설정] ===================== */

// 관리자 비밀번호 — 반드시 나만 아는 값으로 바꾸세요! (관리자 페이지 로그인에 사용)
var ADMIN_PASSWORD = 'change-me-1234';

// 데이터를 저장할 스프레드시트 주소
//  - 스프레드시트에서 [확장 프로그램 → Apps Script]로 이 코드를 열었다면 비워 둬도 됩니다.
//  - 관리자 페이지의 [연동 설정]에서 주소를 입력해 바꿀 수도 있어요. (그 값이 우선 적용됨)
var SPREADSHEET_URL = '';

// 제출 내용을 저장할 시트(탭) 이름 — 없으면 자동으로 만들어집니다.
var SHEET_NAME = '제출내역';

// true 이면 같은 학번이 같은 부스를 두 번 인증할 수 없습니다.
var BLOCK_SAME_BOOTH = true;

// 감상문 최소 글자 수 (공백 포함, 앞뒤 공백 제외)
var MIN_REVIEW_LENGTH = 20;
var MAX_REVIEW_LENGTH = 2000;

/* ================================================== */

var HEADERS = ['제출 시간', '학번', '이름', '부스 이름', '감상문', '제출ID'];
var TIMEZONE = 'Asia/Seoul';

/** 연결 확인용 (브라우저에서 웹 앱 주소를 열면 보이는 화면) */
function doGet(e) {
  return json_({ ok: true, app: 'solbeut-booth', message: '솔벚 축제 부스 인증제 서버가 정상 작동 중입니다 🌸' });
}

/** 웹사이트가 보내는 모든 요청은 POST 로 들어옵니다. */
function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    switch (body.action) {
      case 'submit':    return json_(handleSubmit_(body));
      case 'list':      return json_(handleList_(body));
      case 'getConfig': return json_(handleGetConfig_(body));
      case 'setSheet':  return json_(handleSetSheet_(body));
      case 'ping':      return json_({ ok: true, app: 'solbeut-booth' });
      default:          return json_({ ok: false, code: 'BAD_ACTION', message: '알 수 없는 요청입니다.' });
    }
  } catch (err) {
    return json_({ ok: false, code: 'SERVER_ERROR', message: '서버 오류가 발생했어요: ' + (err && err.message ? err.message : err) });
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
  var len = charLength_(review);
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
        // 같은 요청이 두 번 들어온 경우(네트워크 재전송 등) → 이미 저장된 것으로 처리
        if (submissionId && r[5] === submissionId) {
          return { ok: true, duplicate: true, submittedAt: r[0], message: '이미 제출이 완료되었어요.' };
        }
        if (BLOCK_SAME_BOOTH && r[1] === studentId && normalize_(r[3]) === normalize_(booth)) {
          return fail_('ALREADY_DONE', '이미 「' + booth + '」 부스를 인증했어요! 다른 부스를 체험해 보세요 🌸');
        }
      }
    }

    var now = new Date();
    var row = lastRow + 1;
    var range = sheet.getRange(row, 1, 1, HEADERS.length);
    range.setNumberFormats([['yyyy-mm-dd hh:mm:ss', '@', '@', '@', '@', '@']]);
    range.setValues([[now, studentId, safe_(name), safe_(booth), safe_(review), submissionId]]);
    SpreadsheetApp.flush();

    return { ok: true, submittedAt: Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss'), message: '제출 완료!' };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 관리자: 전체 내역 ---------- */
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
  return { ok: true, total: items.length, items: items, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName() };
}

/* ---------- 관리자: 현재 연동 정보 ---------- */
function handleGetConfig_(body) {
  if (!checkPassword_(body.password)) return fail_('UNAUTHORIZED', '관리자 비밀번호가 올바르지 않아요.');
  var ss = getSpreadsheet_();
  return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName(), sheetName: SHEET_NAME };
}

/* ---------- 관리자: 저장할 스프레드시트 주소 변경 ---------- */
function handleSetSheet_(body) {
  if (!checkPassword_(body.password)) return fail_('UNAUTHORIZED', '관리자 비밀번호가 올바르지 않아요.');
  var url = clean_(body.spreadsheetUrl);
  var props = PropertiesService.getScriptProperties();
  if (!url) {
    props.deleteProperty('SPREADSHEET_URL');
  } else {
    if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+/.test(url)) {
      return fail_('INVALID', '구글 스프레드시트 주소 형식이 아니에요. (https://docs.google.com/spreadsheets/d/... )');
    }
    try {
      SpreadsheetApp.openByUrl(url);
    } catch (err) {
      return fail_('NO_ACCESS', '이 스프레드시트를 열 수 없어요. 웹 앱을 배포한 구글 계정에 편집 권한이 있는지 확인해 주세요.');
    }
    props.setProperty('SPREADSHEET_URL', url);
  }
  var sheet = getSheet_();
  var ss = sheet.getParent();
  return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName(), message: '스프레드시트 연동이 저장되었어요.' };
}

/* ---------- 도우미 함수 ---------- */
function getSpreadsheet_() {
  var url = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_URL') || SPREADSHEET_URL;
  if (url) return SpreadsheetApp.openByUrl(url);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('연동할 스프레드시트가 없어요. Code.gs 의 SPREADSHEET_URL 에 주소를 넣어 주세요.');
  return active;
}

function getSheet_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      .setFontWeight('bold').setBackground('#ffd6e3').setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 160); sheet.setColumnWidth(2, 90); sheet.setColumnWidth(3, 90);
    sheet.setColumnWidth(4, 160); sheet.setColumnWidth(5, 420); sheet.setColumnWidth(6, 120);
  }
  return sheet;
}

function checkPassword_(pw) {
  var ok = typeof pw === 'string' && pw.length > 0 && pw === ADMIN_PASSWORD;
  if (!ok) Utilities.sleep(800); // 비밀번호 무작위 대입을 느리게
  return ok;
}

function clean_(v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim(); }
function normalize_(s) { return String(s).replace(/\s+/g, '').toLowerCase(); }
function charLength_(s) { return Array.from ? Array.from(s).length : s.length; }

// 스프레드시트 수식 주입 방지: =, +, -, @ 로 시작하면 앞에 ' 를 붙여 글자로 저장
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

function fail_(code, message) { return { ok: false, code: code, message: message }; }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** (선택) Apps Script 편집기에서 직접 실행해 연결을 시험해 볼 수 있는 함수 */
function testSetup() {
  var sheet = getSheet_();
  Logger.log('연동된 스프레드시트: ' + sheet.getParent().getUrl() + ' / 시트: ' + sheet.getName());
}
