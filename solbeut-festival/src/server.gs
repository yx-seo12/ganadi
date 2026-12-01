/**
 * 🌸 솔벚 축제 부스 인증제 — 올인원 Apps Script
 *
 * 이 파일 하나에 학생 제출 화면과 저장 기능이 모두 들어 있어요.
 * 아무것도 고칠 필요 없어요. 붙여 넣고 → 저장 → 배포하면 끝!
 * 학생이 제출하면 이 스프레드시트의 「제출내역」 시트에 한 줄씩 저장됩니다.
 */

// (선택) 부스 목록 — 비워 두면 학생이 부스 이름을 직접 입력해요.
// 예) var BOOTHS = ['1-1 벚꽃 포토존', '2-1 봄꽃 방탈출'];
var BOOTHS = [];

var SHEET_NAME = '제출내역';
var MIN_REVIEW_LENGTH = 20;
var MAX_REVIEW_LENGTH = 2000;
var HEADERS = ['제출 시간', '학번', '이름', '부스 이름', '감상문'];
var TIMEZONE = 'Asia/Seoul';

/* ---------- 웹페이지 보여주기 ---------- */
function doGet() {
  var boot = { booths: BOOTHS, minLength: MIN_REVIEW_LENGTH };
  var html = PAGES.index.join('\n')
    .replace('/*__BOOT__*/', 'window.SOLBEUT_BOOT = ' + JSON.stringify(boot).replace(/</g, '\\u003c') + ';');
  return HtmlService.createHtmlOutput(html)
    .setTitle('솔벚 축제 부스 인증제')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 학생 제출 (웹페이지가 google.script.run.api 로 부름) ---------- */
function api(body) {
  try {
    return submit_(body || {});
  } catch (err) {
    return fail_('SERVER_ERROR', '저장 중 오류가 발생했어요: ' + (err && err.message ? err.message : err));
  }
}

function submit_(body) {
  var studentId = clean_(body.studentId);
  var name = clean_(body.name);
  var booth = clean_(body.booth);
  var review = String(body.review == null ? '' : body.review).trim();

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
        if (r[1] === studentId && normalize_(r[3]) === normalize_(booth)) {
          // 똑같은 내용이 다시 들어온 경우(연결이 끊겨 다시 누름 등) → 이미 저장됨
          if (r[4] === safe_(review) || r[4] === review) return { ok: true, duplicate: true, submittedAt: r[0] };
          return fail_('ALREADY_DONE', '이미 「' + booth + '」 부스를 인증했어요! 다른 부스를 체험해 보세요 🌸');
        }
      }
    }
    var now = new Date();
    var range = sheet.getRange(lastRow + 1, 1, 1, HEADERS.length);
    range.setNumberFormats([['yyyy-mm-dd hh:mm:ss', '@', '@', '@', '@']]);
    range.setValues([[now, studentId, safe_(name), safe_(booth), safe_(review)]]);
    SpreadsheetApp.flush();
    return { ok: true, submittedAt: Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss') };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 도우미 ---------- */
function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('스프레드시트의 [확장 프로그램 → Apps Script]에서 이 코드를 붙여 넣어 주세요.');
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      .setFontWeight('bold').setBackground('#ffd6e3').setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    [160, 90, 90, 160, 480].forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
  }
  return sheet;
}

function clean_(v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim(); }
function normalize_(s) { return String(s).replace(/\s+/g, '').toLowerCase(); }
// =, +, -, @ 로 시작하는 글이 수식으로 실행되지 않도록 글자로 저장
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function fail_(code, message) { return { ok: false, code: code, message: message }; }
