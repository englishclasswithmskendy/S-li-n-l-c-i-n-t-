import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildAcademicSchedule,
  extractTermNumber,
  parseIsoLocalDate,
} from './academicCalendar';
import {
  isSupportedCalendarFile,
  SCHOOL_YEAR_2026_2027_MILESTONES,
} from './calendarLibrary';
import {
  buildSampleBulkAccountsWorkbookBuffer,
  parseBulkAccountsWorkbookBuffer,
  parseBulkRoleValue,
} from './accountBulkParser';
import {
  buildUpcomingDeadlines,
  ContactBookEngine,
  createSeededDemoEngine,
  formatDueCountdown,
  OWNER_CANONICAL_USERNAME,
} from './contactBookEngine';
import {
  DEFAULT_ACCOUNTS_DRIVE_FOLDER_ID,
  DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL,
  DEFAULT_ACCOUNTS_SHEET_TITLE,
  extractDriveFolderId,
  extractSpreadsheetId,
  formatAccountsForSheetValues,
} from './googleWorkspace';
import * as XLSX from 'xlsx';
import {
  buildCommentTemplateWorkbookBuffer,
  parseCommentWorkbookBuffer,
  parseFlexibleDateCell,
} from './commentParser';
import { generateAutoFeedbackForStudents } from './gradeFeedback';
import {
  buildSampleGradeWorkbookBuffer,
  buildSampleRosterWorkbookBuffer,
  inferTermFromFilename,
  parseGradeWorkbookBuffer,
} from './gradeParser';
import { escapeHtml, generateStrongPin, isWeakPin, validatePin } from './security';
import {
  buildSampleStudyPlanWorkbookBuffer,
  classifyStudyPlanFile,
  parseStudyPlanPlainText,
  parseStudyPlanWorkbookBuffer,
} from './studyPlanParser';

// ==================== PART 1: CORE ENGINE & EXCEL PARSER TESTS ====================

test('PIN validation rejects weak codes and generator produces strong 6-digit PINs', () => {
  assert.equal(isWeakPin('123456'), true);
  assert.equal(isWeakPin('654321'), true);
  assert.equal(isWeakPin('111111'), true);
  assert.equal(isWeakPin('121212'), true);
  assert.equal(isWeakPin('112233'), true);
  assert.equal(validatePin('123').ok, false);
  assert.equal(validatePin('123456789').ok, false);
  assert.equal(validatePin('12ab56').ok, false);
  assert.equal(validatePin('482915').ok, true);

  for (let i = 0; i < 40; i++) {
    const pin = generateStrongPin();
    assert.match(pin, /^\d{6}$/);
    assert.equal(isWeakPin(pin), false);
  }
});

test('Parent login supports full name, diacritic-free, no-nickname, and nickname-only', () => {
  const engine = createSeededDemoEngine();

  // Full name with diacritics & nickname
  const r1 = engine.loginParent('5I3', 'Nguyễn Minh Anh (Annie)', '482915');
  assert.equal(r1.ok, true);
  assert.equal(r1.user.studentId, 'minhanh.5i3');

  // Lowercase, no diacritics, no nickname
  const r2 = engine.loginParent('5i3', 'nguyen minh anh', '482915');
  assert.equal(r2.ok, true);
  assert.equal(r2.user.studentId, 'minhanh.5i3');

  // Duplicate nickname "Annie": Password distinguishes Minh Anh vs Bảo Anh
  const r3 = engine.loginParent('5I3', 'annie', '482915');
  assert.equal(r3.ok, true);
  assert.equal(r3.user.studentId, 'minhanh.5i3');

  const r4 = engine.loginParent('5I3', 'ANNIE', '739204');
  assert.equal(r4.ok, true);
  assert.equal(r4.user.studentId, 'baoanh.5i3');
});

test('Duplicate nickname + identical Password prompts parent to enter full name', () => {
  const engine = new ContactBookEngine();
  engine.addStudentInternal('5I3', 'minhanh.5i3', 'Nguyễn Minh Anh (Annie)', '482915');
  engine.addStudentInternal('5I3', 'baoanh.5i3', 'Trần Bảo Anh (Annie)', '482915');

  const ambiguous = engine.loginParent('5I3', 'Annie', '482915');
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.code, 'AMBIGUOUS_NAME');

  // Entering full name resolves it unambiguously
  const exact = engine.loginParent('5I3', 'Tran Bao Anh', '482915');
  assert.equal(exact.ok, true);
  assert.equal(exact.user.studentId, 'baoanh.5i3');
});

test('5 failed attempts lock ONLY that student for 15 minutes; teacher reset unlocks immediately', () => {
  let fakeNow = Date.parse('2026-12-03T08:00:00.000Z');
  const engine = new ContactBookEngine(() => fakeNow);
  engine.addStudentInternal('5I3', 'giabao.5i3', 'Lê Gia Bảo (Ben)', '518392');
  engine.addStudentInternal('5I3', 'ducminh.5i3', 'Hoàng Đức Minh (Leo)', '640827');
  engine.addTeacherInternal('5I3', 'msphung', 'Cô Phụng', 'StrongPass99', false);

  for (let i = 0; i < 4; i++) {
    const res = engine.loginParent('5I3', 'Ben', '999999');
    assert.equal(res.ok, false);
    assert.equal(res.code, 'INVALID_CREDENTIALS');
  }

  // 5th fail locks Ben
  const fifth = engine.loginParent('5I3', 'Ben', '999999');
  assert.equal(fifth.ok, false);
  assert.equal(fifth.code, 'LOCKED');

  // Even with right PIN, Ben stays locked during 15 mins
  const blocked = engine.loginParent('5I3', 'Ben', '518392');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'LOCKED');

  // Another student (Leo) is NOT locked!
  const leo = engine.loginParent('5I3', 'Leo', '640827');
  assert.equal(leo.ok, true);

  // Teacher resets Ben's password -> immediately unlocks Ben!
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'StrongPass99');
  assert.equal(tLogin.ok, true);
  const resetRes = engine.resetStudentPassword(tLogin.token, 'giabao.5i3', '839201');
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.oneTimePin, '839201');

  const benUnlocked = engine.loginParent('5I3', 'Ben', '839201');
  assert.equal(benUnlocked.ok, true);

  // Advance time past 6h session TTL -> session expires
  fakeNow += 6 * 3600 * 1000 + 1000;
  assert.throws(() => engine.getParentDashboard(benUnlocked.token));
});

test('Excel parser skips Summary sheet, maps columns by header name, extracts StudentId from Email, and upserts without duplicates', () => {
  assert.equal(inferTermFromFilename('2026-2027_5I3_term_2.xlsx'), '2026-2027 HK2');

  const engine = createSeededDemoEngine();
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  assert.equal(tLogin.mustChangePassword, true);

  // Blocked from saving grades before first-time password change!
  assert.throws(() => engine.getTeacherBootstrap(tLogin.token));

  const changed = engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!');
  assert.equal(changed.ok, true);

  const boot = engine.getTeacherBootstrap(tLogin.token);
  const studentMap: Record<string, string> = {};
  boot.students.forEach((s) => {
    studentMap[s.studentId] = s.fullName;
  });

  const buf = buildSampleGradeWorkbookBuffer(true);
  const preview = parseGradeWorkbookBuffer(buf, '2026-2027_5I3_term_2.xlsx', studentMap);

  assert.equal(preview.term, '2026-2027 HK2');
  assert.ok(preview.skippedSheets.includes('Summary'));
  assert.deepEqual(preview.subjectsFound, ['English ESL', 'Flyers', 'Science ESL']);
  // 1 unknown student (vanmoi.5i3) skipped
  assert.equal(preview.missingAccountRows.length, 1);
  assert.equal(preview.missingAccountRows[0].studentId, 'vanmoi.5i3');
  // 1 invalid score row (12.5 in Science ESL) flagged
  assert.equal(preview.errorRows.length, 1);

  // Verify reversed Flyers header columns mapped accurately for Minh Anh
  const flyersMinhAnh = preview.validRecords.find(
    (r) => r.studentId === 'minhanh.5i3' && r.subject === 'Flyers'
  );
  assert.ok(flyersMinhAnh);
  assert.equal(flyersMinhAnh.cw1, 9);
  assert.equal(flyersMinhAnh.cw2, 10);
  assert.equal(flyersMinhAnh.finalScore, 9.5);

  // Save once, then save again -> second save MUST overwrite without increasing total grade count!
  const save1 = engine.saveGradesBatch(tLogin.token, {
    term: preview.term,
    records: preview.validRecords,
  });
  assert.equal(save1.ok, true);
  const countAfter1 = engine.getTeacherBootstrap(tLogin.token).gradeCount;

  const save2 = engine.saveGradesBatch(tLogin.token, {
    term: preview.term,
    records: preview.validRecords,
  });
  assert.equal(save2.ok, true);
  assert.equal(save2.inserted, 0);
  assert.equal(save2.updated, preview.validRecords.length);
  const countAfter2 = engine.getTeacherBootstrap(tLogin.token).gradeCount;
  assert.equal(countAfter2, countAfter1);
});

test('Strict server-side RBAC: Parent A cannot view Parent B data or call teacher endpoints', () => {
  const engine = createSeededDemoEngine();
  const pMinhAnh = engine.loginParent('5I3', 'Annie', '482915');
  const pBaoAnh = engine.loginParent('5I3', 'Annie', '739204');
  assert.equal(pMinhAnh.ok, true);
  assert.equal(pBaoAnh.ok, true);

  const dashMinhAnh = engine.getParentDashboard(pMinhAnh.token);
  const dashBaoAnh = engine.getParentDashboard(pBaoAnh.token);

  // Minh Anh should NOT see Bao Anh's private comment CMT_1002
  assert.equal(dashMinhAnh.comments.some((c) => c.id === 'CMT_1002'), false);
  assert.equal(dashBaoAnh.comments.some((c) => c.id === 'CMT_1001'), false);

  // Minh Anh is NOT tagged in PHT_3003 -> server rejects direct getPhotoData(token, 'PHT_3003')
  assert.equal(dashMinhAnh.photos.some((p) => p.id === 'PHT_3003'), false);
  const photoAttempt = engine.getPhotoData(pMinhAnh.token, 'PHT_3003');
  assert.equal(photoAttempt.ok, false);

  // Minh Anh IS tagged in PHT_3001 -> server returns photo
  const photoAllowed = engine.getPhotoData(pMinhAnh.token, 'PHT_3001');
  assert.equal(photoAllowed.ok, true);

  // Parent CANNOT invoke ANY teacher endpoint
  assert.throws(() => engine.getTeacherBootstrap(pMinhAnh.token));
  assert.throws(() =>
    engine.addComment(pMinhAnh.token, { content: 'hack', targetType: 'ALL', studentIds: [] })
  );
  assert.throws(() => engine.resetStudentPassword(pMinhAnh.token, 'baoanh.5i3', '948271'));
  assert.throws(() => engine.bulkResetClassPasswords(pMinhAnh.token, 'XAC NHAN'));
});

test('XSS escape & due date countdown helpers behave accurately', () => {
  assert.equal(
    escapeHtml('<script>alert("xss")</script>'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
  );
  const base = new Date(2026, 11, 3); // 2026-12-03
  assert.equal(formatDueCountdown('2026-12-06', base).label, 'Còn 3 ngày');
  assert.equal(formatDueCountdown('2026-12-03', base).label, 'Hạn hôm nay');
  assert.equal(formatDueCountdown('2026-12-01', base).label, 'Đã quá hạn 2 ngày');
});

test('Generated downloadable Excel buffers are valid compressed OpenXML ZIP archives', () => {
  const rosterBytes = new Uint8Array(buildSampleRosterWorkbookBuffer());
  assert.equal(rosterBytes[0], 0x50); // 'P'
  assert.equal(rosterBytes[1], 0x4b); // 'K'
  assert.equal(rosterBytes[2], 0x03);
  assert.equal(rosterBytes[3], 0x04);
  const rosterWb = XLSX.read(rosterBytes, { type: 'array' });
  assert.deepEqual(rosterWb.SheetNames, ['DanhSach']);
  const rosterRows = XLSX.utils.sheet_to_json<string[]>(rosterWb.Sheets['DanhSach'], { header: 1 });
  assert.deepEqual(rosterRows[0], ['ClassId', 'StudentId', 'FullName', 'Password']);
  assert.equal(rosterRows.length, 9);

  const gradeBytes = new Uint8Array(buildSampleGradeWorkbookBuffer(false));
  assert.equal(gradeBytes[0], 0x50);
  assert.equal(gradeBytes[1], 0x4b);
  assert.equal(gradeBytes[2], 0x03);
  assert.equal(gradeBytes[3], 0x04);
  const gradeWb = XLSX.read(gradeBytes, { type: 'array' });
  assert.deepEqual(gradeWb.SheetNames, ['Summary', 'English ESL', 'Flyers', 'Science ESL']);
});

test('Academic calendar computes exactly 4 terms x 8 weeks (Mon–Fri) and normalizes non-Monday starts', () => {
  // Exact Monday start: 2026-09-07
  const sched = buildAcademicSchedule('2026-09-07');
  assert.equal(sched.academicYearLabel, '2026-2027');
  assert.equal(sched.adjustedNotice, '');
  assert.equal(sched.terms.length, 4);

  let expectedGlobal = 1;
  for (let t = 0; t < 4; t++) {
    const term = sched.terms[t];
    assert.equal(term.termNumber, t + 1);
    assert.equal(term.termKey, `2026-2027 HK${t + 1}`);
    assert.equal(term.weeks.length, 8);
    for (let w = 0; w < 8; w++) {
      const wk = term.weeks[w];
      assert.equal(wk.globalWeek, expectedGlobal++);
      assert.equal(wk.weekInTerm, w + 1);
      assert.equal(wk.days.length, 5);
      const monDate = parseIsoLocalDate(wk.mondayIso)!;
      const friDate = parseIsoLocalDate(wk.fridayIso)!;
      assert.equal(monDate.getDay(), 1); // Monday
      assert.equal(friDate.getDay(), 5); // Friday
      assert.equal(Math.round((friDate.getTime() - monDate.getTime()) / 86400000), 4);
    }
  }
  assert.equal(sched.terms[0].weeks[0].shortRange, '07/09 – 11/09');
  assert.equal(sched.terms[1].weeks[0].shortRange, '02/11 – 06/11');

  // Mid-week start (Wednesday 2026-09-09) -> snaps Week 1 Monday to 2026-09-07
  const wedSched = buildAcademicSchedule('2026-09-09');
  assert.equal(wedSched.week1MondayIso, '2026-09-07');
  assert.ok(wedSched.adjustedNotice.includes('07/09/2026'));

  // Weekend start (Saturday 2026-09-05) -> snaps forward to Monday 2026-09-07
  const satSched = buildAcademicSchedule('2026-09-05');
  assert.equal(satSched.week1MondayIso, '2026-09-07');
  assert.ok(satSched.adjustedNotice.includes('cuối tuần'));

  assert.equal(extractTermNumber('2026-2027 HK3'), 3);
  assert.equal(extractTermNumber('Kỳ 4'), 4);
});

test('Activity calendar, upcoming deadlines sorting, and teacher-only RBAC work end-to-end', () => {
  const engine = createSeededDemoEngine();
  const pLogin = engine.loginParent('5I3', 'Annie', '482915');
  assert.equal(pLogin.ok, true);

  // Parent CANNOT change school year start or create/delete activities
  assert.throws(() => engine.setSchoolYearStart(pLogin.token, '2026-08-31'));
  assert.throws(() =>
    engine.createActivity(pLogin.token, {
      title: 'Unauthorized',
      eventDate: '2026-12-10',
      timeLabel: '08:00',
      category: 'su_kien',
      location: '5I3',
      note: '',
      isDeadline: true,
    })
  );

  // Teacher changes password, updates school year start, creates & deletes an activity
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  assert.equal(engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!').ok, true);

  const setStart = engine.setSchoolYearStart(tLogin.token, '2026-08-31');
  assert.equal(setStart.ok, true);
  assert.equal(engine.getParentDashboard(pLogin.token).schoolYearStart, '2026-08-31');

  const created = engine.createActivity(tLogin.token, {
    title: 'Nộp bài thuyết trình Unit 8',
    eventDate: '2026-12-05',
    timeLabel: 'Trước 16:00',
    category: 'hoc_tap',
    location: 'Phòng 5I3',
    note: 'Nhớ mang theo giấy A4',
    isDeadline: true,
  });
  assert.equal(created.ok, true);

  const dash = engine.getParentDashboard(pLogin.token);
  assert.ok(dash.activities.some((a) => a.id === created.activity.id));

  // Verify buildUpcomingDeadlines merges tasks + deadline/exam activities chronologically & excludes past dates
  const baseNow = new Date(2026, 11, 3); // 2026-12-03
  const deadlines = buildUpcomingDeadlines(
    [
      {
        id: 't_past',
        classId: '5I3',
        title: 'Past task',
        description: '',
        dueDate: '2026-12-01',
        noteColor: 'pink',
        authorName: 'Cô',
        createdAt: '',
      },
      {
        id: 't_future',
        classId: '5I3',
        title: 'Task in 4 days',
        description: 'Làm bài tập',
        dueDate: '2026-12-07',
        noteColor: 'pink',
        authorName: 'Cô',
        createdAt: '',
      },
    ],
    [
      {
        id: 'a_non_deadline',
        classId: '5I3',
        title: 'Picnic',
        eventDate: '2026-12-04',
        timeLabel: '08:00',
        category: 'ngoai_khoa',
        location: 'Park',
        note: 'Mang nón',
        isDeadline: false,
        authorName: 'Cô',
        createdAt: '',
      },
      {
        id: 'a_today_exam',
        classId: '5I3',
        title: 'Exam today',
        eventDate: '2026-12-03',
        timeLabel: '09:00',
        category: 'kiem_tra',
        location: '5I3',
        note: 'Mang bút chì',
        isDeadline: false,
        authorName: 'Cô',
        createdAt: '',
      },
      created.activity,
    ],
    baseNow
  );
  assert.deepEqual(
    deadlines.map((d) => d.title),
    ['Exam today', 'Nộp bài thuyết trình Unit 8', 'Task in 4 days']
  );
  assert.equal(deadlines[0].urgency, 'today');
  assert.equal(deadlines[1].urgency, 'urgent');
  assert.equal(deadlines[2].urgency, 'upcoming');

  assert.equal(engine.deleteActivity(tLogin.token, created.activity.id).ok, true);
  assert.equal(
    engine.getParentDashboard(pLogin.token).activities.some((a) => a.id === created.activity.id),
    false
  );
});

test('Bulk Excel comment template & parser map each row to its exact student and isolate parent views', () => {
  const engine = createSeededDemoEngine();
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  assert.equal(engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!').ok, true);

  const boot = engine.getTeacherBootstrap(tLogin.token);
  const refs = boot.students.map((s) => ({ studentId: s.studentId, fullName: s.fullName }));

  // 1. Generated template is a valid OpenXML ZIP archive
  const tplBuf = buildCommentTemplateWorkbookBuffer('5I3', refs, '2026-12-03', true);
  const bytes = new Uint8Array(tplBuf);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);

  // 2. Parse prefilled sample workbook (6 filled, 2 blank skipped, 1 unknown account)
  const preview = parseCommentWorkbookBuffer(tplBuf, 'MauNhanXet_5I3.xlsx', refs, '2026-12-03');
  assert.equal(preview.validRecords.length, 6);
  assert.equal(preview.skippedEmptyCount, 2);
  assert.equal(preview.missingAccountRows.length, 1);
  assert.equal(preview.errorRows.length, 0);

  // 3. Flexible header & date parsing (DD/MM/YYYY, Excel serial, name-only lookup)
  assert.equal(parseFlexibleDateCell('05/12/2026', '2026-12-03'), '2026-12-05');
  assert.equal(parseFlexibleDateCell('2026-12-06', '2026-12-03'), '2026-12-06');

  const customWb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    customWb,
    XLSX.utils.aoa_to_sheet([
      ['Nhận xét', 'Họ tên', 'Email', 'Ngày'],
      ['Riêng Minh Anh từ Excel', '', 'minhanh.5i3@school.edu.vn', '04/12/2026'],
      ['Riêng Bảo Anh từ Excel', 'Tran Bao Anh', '', '2026-12-04'],
      ['Trùng tên không mã', 'Annie', '', '2026-12-04'],
    ]),
    'Sheet1'
  );
  const customBuf = XLSX.write(customWb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
  const parsedCustom = parseCommentWorkbookBuffer(customBuf, 'custom.xlsx', refs, '2026-12-03');
  assert.equal(parsedCustom.validRecords.length, 2);
  assert.equal(parsedCustom.validRecords[0].studentId, 'minhanh.5i3');
  assert.equal(parsedCustom.validRecords[0].commentDate, '2026-12-04');
  assert.equal(parsedCustom.validRecords[1].studentId, 'baoanh.5i3');
  assert.equal(parsedCustom.missingAccountRows.length, 1); // 'Annie' alone without full name or ID

  // 4. Save batch and verify strict parent-to-parent isolation
  const batchRes = engine.addCommentsBatch(
    tLogin.token,
    parsedCustom.validRecords.map((r) => ({
      studentId: r.studentId,
      content: r.content,
      commentDate: r.commentDate,
    }))
  );
  assert.equal(batchRes.ok, true);
  assert.equal(batchRes.savedCount, 2);

  const loginA = engine.loginParent('5I3', 'annie', '482915');
  const loginB = engine.loginParent('5I3', 'annie', '739204');
  assert.equal(loginA.ok, true);
  assert.equal(loginB.ok, true);

  // Parent CANNOT call addCommentsBatch
  assert.throws(
    () => engine.addCommentsBatch(loginA.token, [{ studentId: 'minhanh.5i3', content: 'Hack' }]),
    /không có quyền/
  );

  const dashA = engine.getParentDashboard(loginA.token);
  const dashB = engine.getParentDashboard(loginB.token);
  assert.ok(dashA.comments.some((c) => c.content === 'Riêng Minh Anh từ Excel'));
  assert.ok(!dashA.comments.some((c) => c.content === 'Riêng Bảo Anh từ Excel'));
  assert.ok(dashB.comments.some((c) => c.content === 'Riêng Bảo Anh từ Excel'));
  assert.ok(!dashB.comments.some((c) => c.content === 'Riêng Minh Anh từ Excel'));
});

test('Grade parser extracts per-column assessment topics and auto-feedback targets weak areas for teacher approval', () => {
  const engine = createSeededDemoEngine();
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  assert.equal(engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!').ok, true);

  const boot = engine.getTeacherBootstrap(tLogin.token);
  const byId: Record<string, string> = {};
  for (const s of boot.students) byId[s.studentId] = s.fullName;

  const buf = buildSampleGradeWorkbookBuffer(false);
  const preview = parseGradeWorkbookBuffer(buf, '2026-2027_5I3_term_2.xlsx', byId);

  // Sub-header topic row (English ESL & Science ESL) + inline header topics (Flyers)
  assert.equal(preview.subjectTopics['English ESL'].cw1, 'Từ vựng & Phát âm Unit 5');
  assert.equal(preview.subjectTopics['Flyers'].cw1, 'Listening Part 1–3');
  assert.equal(preview.subjectTopics['Flyers'].cw3, 'Speaking · Kể chuyện tranh');
  assert.equal(preview.subjectTopics['Science ESL'].cw1, 'Thực hành Hạt nảy mầm');

  // Auto-feedback prioritizes students with weak scores (< 7) and names the exact assessment topics (includes newly synced student vanmoi.5i3)
  const drafts = generateAutoFeedbackForStudents(preview.validRecords, '2026-2027 HK2');
  assert.equal(drafts.length, 9);
  assert.equal(drafts[0].studentId, 'nhatnam.5i3');
  assert.equal(drafts[0].level, 'needs_focus');
  assert.ok(drafts[0].suggestedComment.includes('Từ vựng & Phát âm Unit 5'));
  assert.ok(drafts[0].suggestedComment.includes('Listening Part 1–3'));

  const minhAnhDraft = drafts.find((d) => d.studentId === 'minhanh.5i3');
  assert.ok(minhAnhDraft);
  assert.equal(minhAnhDraft.level, 'excellent');
  assert.ok(minhAnhDraft.suggestedComment.includes('miễn/vắng có phép'));

  // Save grades with custom edited topic -> parent sees exact topic on their dashboard
  preview.validRecords.forEach((r) => {
    if (r.subject === 'English ESL') {
      r.topics = { ...r.topics, cw1: 'Phát âm Unit 5 (Đã sửa)' };
    }
  });
  const saveRes = engine.saveGradesBatch(tLogin.token, {
    term: '2026-2027 HK2',
    records: preview.validRecords,
  });
  assert.equal(saveRes.ok, true);

  // Teacher submits auto-feedback for Nhật Nam (single) and remaining students (Submit All)
  const submitOne = engine.addComment(tLogin.token, {
    content: drafts[0].suggestedComment,
    targetType: 'SELECTED',
    studentIds: [drafts[0].studentId],
  });
  assert.equal(submitOne.ok, true);

  const submitAll = engine.addCommentsBatch(
    tLogin.token,
    drafts.slice(1).map((d) => ({ studentId: d.studentId, content: d.suggestedComment }))
  );
  assert.equal(submitAll.ok, true);

  // Parent Minh Anh sees updated topic & her own feedback, NOT Nhật Nam's feedback
  const pLogin = engine.loginParent('5I3', 'annie', '482915');
  assert.equal(pLogin.ok, true);
  const dash = engine.getParentDashboard(pLogin.token);
  const esl = dash.grades.find((g) => g.subject === 'English ESL' && g.term === '2026-2027 HK2');
  assert.equal(esl?.topics.cw1, 'Phát âm Unit 5 (Đã sửa)');
  assert.ok(dash.comments.some((c) => c.content === minhAnhDraft.suggestedComment));
  assert.ok(!dash.comments.some((c) => c.content === drafts[0].suggestedComment));
});

test('School/Class calendar upload (PDF/Image), RBAC isolation, and deduplicated milestone import', () => {
  const engine = createSeededDemoEngine();

  // File type validation
  assert.equal(isSupportedCalendarFile('School_Year_Calendar.pdf', 'application/pdf').ok, true);
  assert.equal(isSupportedCalendarFile('LichLop5I3.png', 'image/png').ok, true);
  assert.equal(isSupportedCalendarFile('malware.exe', 'application/octet-stream').ok, false);

  // Teacher login + first password change
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!');

  // Seeded School Calendar PDF exists
  const boot0 = engine.getTeacherBootstrap(tLogin.token);
  assert.equal(boot0.calendarDocs.length, 1);
  assert.equal(boot0.calendarDocs[0].scope, 'SCHOOL');
  assert.equal(boot0.calendarDocs[0].mimeType, 'application/pdf');

  // Teacher uploads a Class Calendar image
  const uploadRes = engine.uploadCalendarDocument(tLogin.token, {
    scope: 'CLASS',
    title: 'Kế hoạch hoạt động tháng 12 lớp 5I3',
    academicYear: '2026–2027',
    note: 'Lịch tập văn nghệ Giáng sinh và kiểm tra Flyers.',
    fileName: 'KeHoach_Thang12_5I3.png',
    mimeType: 'image/png',
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    fileSizeBytes: 68,
  });
  assert.equal(uploadRes.ok, true);

  // Teacher rejects invalid file extension
  const badUpload = engine.uploadCalendarDocument(tLogin.token, {
    scope: 'CLASS',
    title: 'Invalid file',
    academicYear: '2026–2027',
    note: '',
    fileName: 'script.sh',
    mimeType: 'text/plain',
    dataUrl: 'data:text/plain;base64,YWJj',
  });
  assert.equal(badUpload.ok, false);

  // Teacher imports 2026-2027 school year milestones twice -> second import skips all duplicates
  const import1 = engine.addActivitiesBatch(tLogin.token, SCHOOL_YEAR_2026_2027_MILESTONES);
  assert.equal(import1.ok, true);
  assert.equal(import1.inserted, SCHOOL_YEAR_2026_2027_MILESTONES.length);
  const import2 = engine.addActivitiesBatch(tLogin.token, SCHOOL_YEAR_2026_2027_MILESTONES);
  assert.equal(import2.ok, true);
  assert.equal(import2.inserted, 0);
  assert.equal(import2.skipped, SCHOOL_YEAR_2026_2027_MILESTONES.length);

  // Parent sees both SCHOOL and CLASS calendar docs and can fetch file data
  const pLogin = engine.loginParent('5I3', 'annie', '482915');
  assert.equal(pLogin.ok, true);
  const pDash = engine.getParentDashboard(pLogin.token);
  assert.equal(pDash.calendarDocs.length, 2);
  const classDoc = pDash.calendarDocs.find((d) => d.scope === 'CLASS');
  assert.ok(classDoc);
  const docData = engine.getCalendarDocData(pLogin.token, classDoc.id);
  assert.equal(docData.ok, true);
  assert.equal(docData.mimeType, 'image/png');

  // Strict RBAC: Parent cannot upload/delete calendar docs or import batch activities
  assert.throws(() => {
    engine.uploadCalendarDocument(pLogin.token, {
      scope: 'CLASS',
      title: 'Hack',
      academicYear: '2026–2027',
      note: '',
      fileName: 'a.pdf',
      mimeType: 'application/pdf',
      dataUrl: 'data:application/pdf;base64,JVBERi0=',
    });
  }, /không có quyền/);
  assert.throws(() => engine.deleteCalendarDocument(pLogin.token, classDoc.id), /không có quyền/);
  assert.throws(() => engine.addActivitiesBatch(pLogin.token, SCHOOL_YEAR_2026_2027_MILESTONES), /không có quyền/);

  // Teacher deletes the uploaded Class calendar doc -> disappears from Parent dashboard
  const delRes = engine.deleteCalendarDocument(tLogin.token, classDoc.id);
  assert.equal(delRes.ok, true);
  assert.equal(engine.getParentDashboard(pLogin.token).calendarDocs.length, 1);
});

// ==================== PART 2: DIRECT EXECUTION OF deliverables/apps-script/Code.gs ====================

function createGasSandbox(allowUi: boolean) {
  const sheetsMap = new Map<string, unknown[][]>();
  const cacheMap = new Map<string, string>();
  const driveFiles = new Map<string, { bytes: Buffer; mime: string }>();

  function makeRange(data: unknown[][], row: number, col: number, numRows: number, numCols: number) {
    return {
      setValues(vals: unknown[][]) {
        for (let r = 0; r < numRows; r++) {
          const ri = row - 1 + r;
          while (data.length <= ri) data.push([]);
          for (let c = 0; c < numCols; c++) {
            data[ri][col - 1 + c] = vals[r][c];
          }
        }
        return this;
      },
      setValue(val: unknown) {
        const ri = row - 1;
        while (data.length <= ri) data.push([]);
        data[ri][col - 1] = val;
        return this;
      },
      setFontWeight() { return this; },
      setBackground() { return this; },
      clearContent() {
        for (let r = 0; r < numRows; r++) {
          const ri = row - 1 + r;
          if (!data[ri]) continue;
          for (let c = 0; c < numCols; c++) {
            data[ri][col - 1 + c] = '';
          }
        }
      },
      getValues() {
        return data.map((r) => [...r]);
      },
    };
  }

  function makeSheet(name: string) {
    if (!sheetsMap.has(name)) sheetsMap.set(name, []);
    const data = sheetsMap.get(name)!;
    return {
      getLastRow: () => data.length,
      setFrozenRows: () => {},
      getRange: (r: number, c: number, nr = 1, nc = 1) => makeRange(data, r, c, nr, nc),
      getDataRange: () => ({
        getValues: () => data.map((r) => [...r]),
      }),
      appendRow: (row: unknown[]) => {
        data.push([...row]);
      },
      deleteRow: (rowNum: number) => {
        data.splice(rowNum - 1, 1);
      },
    };
  }

  let uiAlertCount = 0;
  let uiDialogHtml = '';

  const sandbox: Record<string, unknown> = {
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    isNaN,
    SpreadsheetApp: {
      getUi() {
        if (!allowUi) {
          throw new Error('Cannot call SpreadsheetApp.getUi() from this context.');
        }
        return {
          Button: { OK: 'OK', CANCEL: 'CANCEL' },
          ButtonSet: { OK: 'OK' },
          alert: () => { uiAlertCount++; },
          showModalDialog: (out: { html: string }) => { uiDialogHtml = out.html; },
          createMenu: () => ({
            addItem() { return this; },
            addSeparator() { return this; },
            addToUi() {},
          }),
        };
      },
      getActiveSpreadsheet() {
        return {
          getSheetByName: (name: string) => (sheetsMap.has(name) ? makeSheet(name) : null),
          insertSheet: (name: string) => makeSheet(name),
        };
      },
    },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
      createHtmlOutput: (html: string) => ({
        html,
        setWidth() { return this; },
        setHeight() { return this; },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cacheMap.get(k) ?? null,
        put: (k: string, v: string) => { cacheMap.set(k, v); },
        remove: (k: string) => { cacheMap.delete(k); },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE' },
      Permission: { NONE: 'NONE' },
      getFoldersByName: () => ({ hasNext: () => false }),
      createFolder: () => ({
        setSharing: () => {},
        getFoldersByName: () => ({ hasNext: () => false }),
        createFolder: () => ({
          setSharing: () => {},
          createFile: (blob: { bytes: Buffer; mime: string }) => {
            const id = 'DRV_' + crypto.randomUUID().slice(0, 8);
            driveFiles.set(id, blob);
            return { getId: () => id, setSharing: () => {} };
          },
        }),
      }),
      getFileById: (id: string) => {
        const f = driveFiles.get(id);
        if (!f) throw new Error('File not found');
        return {
          getBlob: () => ({
            getContentType: () => f.mime,
            getBytes: () => Array.from(f.bytes),
          }),
        };
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg: string, input: string) => {
        const buf = crypto.createHash('sha256').update(input, 'utf8').digest();
        return Array.from(buf);
      },
      base64Decode: (s: string) => Buffer.from(s, 'base64'),
      base64Encode: (arr: number[]) => Buffer.from(arr).toString('base64'),
      newBlob: (bytes: Buffer, mime: string) => ({ bytes, mime }),
    },
  };

  const code = fs.readFileSync(path.resolve('deliverables/apps-script/Code.gs'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  return {
    api: sandbox as Record<string, (...args: unknown[]) => unknown>,
    sheetsMap,
    getUiStats: () => ({ uiAlertCount, uiDialogHtml }),
  };
}

test('Weekly Study Plan parser (Excel + Lesson Report text) and engine CRUD + RBAC', () => {
  // 1. File classifier accepts Excel, PDF, and images, rejects executables
  assert.equal(classifyStudyPlanFile('KeHoach_Tuan8.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').kind, 'excel');
  assert.equal(classifyStudyPlanFile('LR_5I3_Term2_W8.pdf', 'application/pdf').kind, 'pdf');
  assert.equal(classifyStudyPlanFile('Weekly_Study_Plan.png', 'image/png').kind, 'image');
  assert.equal(classifyStudyPlanFile('photo.webp', 'image/webp').kind, 'image');
  assert.equal(classifyStudyPlanFile('virus.exe', 'application/octet-stream').ok, false);

  // 2. Sample Excel generator emits valid compressed OpenXML ZIP and round-trips cleanly
  const sampleBuf = buildSampleStudyPlanWorkbookBuffer();
  const bytes = new Uint8Array(sampleBuf);
  assert.equal(bytes[0], 0x50); // 'P'
  assert.equal(bytes[1], 0x4b); // 'K'
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);

  const parsedExcel = parseStudyPlanWorkbookBuffer(sampleBuf, 'KeHoachHocTap_5I3_T2W8.xlsx');
  assert.equal(parsedExcel.termNumber, 2);
  assert.equal(parsedExcel.weekNumber, 8);
  assert.equal(parsedExcel.days.length, 5);
  assert.equal(parsedExcel.days[0].dayOfWeek, 2);
  assert.ok(parsedExcel.days[0].lessons.length >= 2);
  assert.equal(parsedExcel.days[1].lessons.some((l) => l.isSummativeTest), true);
  assert.equal(parsedExcel.days[3].lessons.some((l) => l.subject.includes('Science')), true);
  assert.ok(parsedExcel.days[0].teacherNote.length > 0);

  // 3. Plain-text Lesson Report parser extracts Mon–Fri lessons & Summative Tests
  const sampleOcr = [
    'LESSON REPORT FOR PARENTS',
    'LỚP 5I3',
    'Term 2_Week 8 From (Từ ngày) 30/11/26 To (Đến ngày) 4/12/26',
    'Thứ Hai 30/11/26',
    '4 - 5 Review Revision for Flyers test (Ôn tập cho bài kiểm tra môn Flyers)',
    'Thứ Ba 1/12/26',
    '4 - 5 English ESL+ SUMMATIVE TEST: Review for Reading, Listening and Writing',
    'Thứ Tư 2/12/26',
    '4 - 5 Science ESL Review Unit 4 key content',
    'Thứ Năm 3/12/26',
    '8 - 9 Flyers SUMMATIVE TEST: Flyers Reading, Writing and Speaking',
    'Thứ Sáu 4/12/26',
    '4 - 5 Grammar Revision (Ôn tập)',
  ].join('\n');
  const parsedText = parseStudyPlanPlainText(sampleOcr, 'LR_5I3_T2W8.pdf');
  assert.equal(parsedText.termNumber, 2);
  assert.equal(parsedText.weekNumber, 8);
  assert.equal(parsedText.days[0].lessons.length, 1);
  assert.equal(parsedText.days[1].lessons[0].isSummativeTest, true);
  assert.equal(parsedText.days[3].lessons[0].isSummativeTest, true);

  // 4. Engine seeding, save, day enrichment, delete, and strict Parent RBAC
  const engine = createSeededDemoEngine();
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!');

  const pLogin = engine.loginParent('5I3', 'Annie', '482915');
  assert.equal(pLogin.ok, true);

  const initialDash = engine.getParentDashboard(pLogin.token);
  assert.equal(initialDash.studyPlans.length, 2);
  assert.ok(initialDash.studyPlans.some((p) => p.id === 'WSP_T2W8'));
  assert.ok(initialDash.studyPlans.some((p) => p.id === 'WSP_T2W7'));

  // Teacher saves a new plan from parsed Excel
  const saved = engine.saveWeeklyStudyPlan(tLogin.token, {
    title: 'Kế hoạch học tập tuần 9 · Kỳ học 2',
    subtitle: 'Weekly Study Plan · 07/12/2026 – 11/12/2026',
    termNumber: 2,
    weekNumber: 9,
    dateRangeLabel: '07/12/2026 – 11/12/2026',
    holidayBanner: 'Thứ 2 – Thứ 6 · Tuần ôn tập tổng hợp',
    sourceType: 'excel',
    sourceFileName: 'KeHoach_T2W9.xlsx',
    days: parsedExcel.days,
  });
  assert.equal(saved.ok, true);

  // Teacher updates Thứ 2 note & illustration directly underneath learning content
  const enriched = engine.updateStudyPlanDayEnrichment(tLogin.token, {
    planId: saved.plan.id,
    dayOfWeek: 2,
    teacherNote: 'Các con mang thêm từ điển hình ảnh cho tiết Review nhé!',
    illustrations: [
      {
        id: 'ILL_TEST_1',
        dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64'),
        caption: 'Phiếu ôn tập Flyers mẫu',
        fileName: 'flyers.svg',
      },
    ],
  });
  assert.equal(enriched.ok, true);
  assert.equal(enriched.plan.days[0].teacherNote, 'Các con mang thêm từ điển hình ảnh cho tiết Review nhé!');
  assert.equal(enriched.plan.days[0].illustrations.length, 1);

  // Parent immediately sees the new plan and updated day note + illustration
  const parentAfter = engine.getParentDashboard(pLogin.token);
  const foundPlan = parentAfter.studyPlans.find((p) => p.id === saved.plan.id);
  assert.ok(foundPlan);
  assert.equal(foundPlan.days[0].teacherNote, 'Các con mang thêm từ điển hình ảnh cho tiết Review nhé!');
  assert.equal(foundPlan.days[0].illustrations[0].caption, 'Phiếu ôn tập Flyers mẫu');

  // Parent CANNOT save, enrich, or delete study plans
  assert.throws(() => engine.saveWeeklyStudyPlan(pLogin.token, {
    title: 'Hack plan',
    termNumber: 2,
    weekNumber: 10,
    dateRangeLabel: '14/12 – 18/12',
    sourceType: 'manual',
    sourceFileName: '',
    days: parsedExcel.days,
  }), /không có quyền/);
  assert.throws(() => engine.updateStudyPlanDayEnrichment(pLogin.token, {
    planId: saved.plan.id,
    dayOfWeek: 2,
    teacherNote: 'Hack note',
    illustrations: [],
  }), /không có quyền/);
  assert.throws(() => engine.deleteWeeklyStudyPlan(pLogin.token, saved.plan.id), /không có quyền/);

  // Teacher deletes the newly created plan
  const del = engine.deleteWeeklyStudyPlan(tLogin.token, saved.plan.id);
  assert.equal(del.ok, true);
  assert.equal(engine.getParentDashboard(pLogin.token).studyPlans.length, 2);
});

test('Uploading grade Excel auto-syncs new & renamed students to roster/comments and teacher can preview any student portal', () => {
  const engine = createSeededDemoEngine();
  const tLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(tLogin.ok, true);
  engine.changeTeacherPassword(tLogin.token, 'GV5I399', 'MsPhung2026!');

  const bootBefore = engine.getTeacherBootstrap(tLogin.token);
  const initialCount = bootBefore.students.length;
  const studentMap: Record<string, string> = {};
  bootBefore.students.forEach((s) => {
    studentMap[s.studentId] = s.fullName;
  });

  // Build an Excel workbook with Vietnamese headers ("Họ và tên"), 1 brand-new student with email,
  // 1 brand-new student without email, and 1 existing student with an updated full name
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Subject: English ESL+', 'Teacher: Ms. Phụng'],
    ['STT', 'Họ và tên', 'Email', 'Coursework 1', 'Mid-term', 'Final'],
    [1, 'Nguyễn Minh Anh (Annie - Lớp trưởng)', 'minhanh.5i3@school.edu.vn', 9.5, 9.5, 10],
    [2, 'Trần Gia Huy (Kevin)', 'giahuy.5i3@school.edu.vn', 8.5, 9, 9.5],
    [3, 'Lê Ngọc Hân (Hannah)', '', 9, 8.5, 9],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'English ESL+');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;

  const preview = parseGradeWorkbookBuffer(buf, '2026-2027_5I3_term_2.xlsx', studentMap);
  assert.equal(preview.validRecords.length, 3);
  assert.equal(preview.missingAccountRows.length, 2);

  const saveRes = engine.saveGradesBatch(tLogin.token, {
    term: '2026-2027 HK2',
    records: preview.validRecords,
  });
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.syncedStudentsCount, 2);
  assert.equal(saveRes.createdStudents.length, 2);

  // Immediately reflected in TeacherBootstrap.students (used by Nhận xét, Password, Ảnh, Preview)
  const bootAfter = engine.getTeacherBootstrap(tLogin.token);
  assert.equal(bootAfter.students.length, initialCount + 2);
  const kevin = bootAfter.students.find((s) => s.studentId === 'giahuy.5i3');
  const hannah = bootAfter.students.find((s) => s.fullName === 'Lê Ngọc Hân (Hannah)');
  const minhAnh = bootAfter.students.find((s) => s.studentId === 'minhanh.5i3');
  assert.ok(kevin);
  assert.equal(kevin.fullName, 'Trần Gia Huy (Kevin)');
  assert.ok(hannah);
  assert.equal(minhAnh?.fullName, 'Nguyễn Minh Anh (Annie - Lớp trưởng)');

  // Teacher can send a private comment specifically to the newly synced student (Kevin)
  const cmtRes = engine.addComment(tLogin.token, {
    content: 'Kevin hôm nay phát biểu rất tự tin!',
    targetType: 'SELECTED',
    studentIds: [kevin.studentId],
  });
  assert.equal(cmtRes.ok, true);

  // Teacher previews Kevin's exact student interface directly from teacher account
  const previewKevin = engine.getStudentDashboardForTeacher(tLogin.token, kevin.studentId);
  assert.equal(previewKevin.student.fullName, 'Trần Gia Huy (Kevin)');
  assert.ok(previewKevin.grades.some((g) => g.subject === 'English ESL+' && g.finalScore === 9.5));
  assert.ok(previewKevin.comments.some((c) => c.content === 'Kevin hôm nay phát biểu rất tự tin!'));

  // Newly synced student's parent can also log in with the auto-generated PIN
  const kevinCreated = saveRes.createdStudents.find((s) => s.studentId === 'giahuy.5i3')!;
  const kevinParentLogin = engine.loginParent('5I3', 'Kevin', kevinCreated.oneTimePin);
  assert.equal(kevinParentLogin.ok, true);
  const kevinParentDash = engine.getParentDashboard(kevinParentLogin.token);
  assert.deepEqual(kevinParentDash.comments, previewKevin.comments);

  // Strict RBAC: Parent CANNOT call getStudentDashboardForTeacher
  assert.throws(
    () => engine.getStudentDashboardForTeacher(kevinParentLogin.token, 'minhanh.5i3'),
    /không có quyền/
  );
});

test('Real deliverables/apps-script/Code.gs passes end-to-end GAS server & security tests', () => {
  // 1. Web context CANNOT invoke Sheets-only admin functions!
  const webEnv = createGasSandbox(false);
  assert.throws(() => webEnv.api.initSheets(), /menu trong Google Sheets/);
  assert.throws(() => webEnv.api.createStudentsFromRoster(), /menu trong Google Sheets/);
  assert.throws(() => webEnv.api.createTeacherAccount(), /menu trong Google Sheets/);
  assert.throws(() => webEnv.api.resetTeacherPassword(), /menu trong Google Sheets/);

  // 2. Sheets UI context initializes all 13 sheets & creates hashed student accounts while clearing plaintext passwords!
  const env = createGasSandbox(true);
  env.api.initSheets();
  assert.equal(env.sheetsMap.size, 13);

  const roster = env.sheetsMap.get('DanhSach')!;
  roster.push(['5I3', 'minhanh.5i3', 'Nguyễn Minh Anh (Annie)', '482915']);
  roster.push(['5I3', 'baoanh.5i3', 'Trần Bảo Anh (Annie)', '739204']);
  roster.push(['5I3', 'giabao.5i3', 'Lê Gia Bảo (Ben)', '']);

  env.api.createStudentsFromRoster();
  // Verify plaintext passwords were WIPED from DanhSach!
  assert.equal(roster[1][3], '');
  assert.equal(roster[2][3], '');
  // Verify one-time dialog rendered
  assert.ok(env.getUiStats().uiDialogHtml.includes('482915'));

  // 3. Test login variations, duplicate nickname disambiguation, lockout & RBAC directly in Code.gs
  const loginA = env.api.loginParent('5I3', 'annie', '482915') as { ok: boolean; token: string; user: { studentId: string } };
  assert.equal(loginA.ok, true);
  assert.equal(loginA.user.studentId, 'minhanh.5i3');

  const loginB = env.api.loginParent('5I3', 'Tran Bao Anh', '739204') as { ok: boolean; token: string; user: { studentId: string } };
  assert.equal(loginB.ok, true);
  assert.equal(loginB.user.studentId, 'baoanh.5i3');

  // Seed teacher directly into Teachers sheet & test first-time password change + grade upsert + photo isolation
  const teachers = env.sheetsMap.get('Teachers')!;
  const salt = 'testsalt123456';
  const hash = env.api.hashPassword_('TempPass1', salt);
  teachers.push(['5I3', 'msphung', 'Cô Phụng', hash, salt, true, 0, '', new Date().toISOString()]);

  const tRes = env.api.loginTeacher('5I3', 'msphung', 'TempPass1') as { ok: boolean; token: string; mustChangePassword: boolean };
  assert.equal(tRes.ok, true);
  assert.equal(tRes.mustChangePassword, true);
  assert.throws(() => env.api.getTeacherBootstrap(tRes.token), /đổi mật khẩu lần đầu/);

  const chg = env.api.changeTeacherPassword(tRes.token, 'TempPass1', 'NewSecret2026') as { ok: boolean };
  assert.equal(chg.ok, true);

  // Teacher uploads a photo tagged ONLY for Minh Anh
  const up = env.api.uploadPhotosBatch(tRes.token, {
    caption: 'Minh Anh học bài',
    taggedStudentIds: ['minhanh.5i3'],
    images: [{ name: 'test.jpg', base64: 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64') }],
  }) as { ok: boolean; photos: Array<{ id: string }> };
  assert.equal(up.ok, true);
  const photoId = up.photos[0].id;

  // Minh Anh CAN load photo; Bao Anh CANNOT!
  const pOk = env.api.getPhotoData(loginA.token, photoId) as { ok: boolean };
  const pDeny = env.api.getPhotoData(loginB.token, photoId) as { ok: boolean };
  assert.equal(pOk.ok, true);
  assert.equal(pDeny.ok, false);

  // Teacher updates school year start & creates an activity in Code.gs; Parent sees both in getParentDashboard
  const setSy = env.api.setSchoolYearStart(tRes.token, '2026-08-31') as { ok: boolean; schoolYearStart: string };
  assert.equal(setSy.ok, true);
  const actRes = env.api.createActivity(tRes.token, {
    title: 'Kiểm tra giữa kỳ 2',
    eventDate: '2026-12-10',
    timeLabel: '08:30 – 09:30',
    category: 'kiem_tra',
    location: 'Phòng 5I3',
    note: 'Mang bút chì 2B',
    isDeadline: true,
  }) as { ok: boolean; activity: { id: string } };
  assert.equal(actRes.ok, true);

  const pDash = env.api.getParentDashboard(loginA.token) as {
    schoolYearStart: string;
    activities: Array<{ id: string; title: string }>;
  };
  assert.equal(pDash.schoolYearStart, '2026-08-31');
  assert.ok(pDash.activities.some((a) => a.id === actRes.activity.id));

  // Teacher uploads bulk per-student comments in Code.gs; Minh Anh & Bao Anh only see their own row
  const bulkCmtRes = env.api.addCommentsBatch(tRes.token, [
    { studentId: 'minhanh.5i3', content: 'GAS Excel Minh Anh', commentDate: '2026-12-04' },
    { studentId: 'baoanh.5i3', content: 'GAS Excel Bao Anh', commentDate: '2026-12-04' },
    { studentId: 'unknown.5i3', content: 'Ignored', commentDate: '2026-12-04' },
  ]) as { ok: boolean; savedCount: number; skippedUnknown: number };
  assert.equal(bulkCmtRes.ok, true);
  assert.equal(bulkCmtRes.savedCount, 2);
  assert.equal(bulkCmtRes.skippedUnknown, 1);

  const pDashA2 = env.api.getParentDashboard(loginA.token) as { comments: Array<{ content: string }> };
  const pDashB2 = env.api.getParentDashboard(loginB.token) as { comments: Array<{ content: string }> };
  assert.ok(pDashA2.comments.some((c) => c.content === 'GAS Excel Minh Anh'));
  assert.ok(!pDashA2.comments.some((c) => c.content === 'GAS Excel Bao Anh'));
  assert.ok(pDashB2.comments.some((c) => c.content === 'GAS Excel Bao Anh'));
  assert.ok(!pDashB2.comments.some((c) => c.content === 'GAS Excel Minh Anh'));

  // Teacher uploads a School Year Calendar PDF in Code.gs; Parent can fetch it via getCalendarDocData; Parent cannot upload/delete
  const calUp = env.api.uploadCalendarDocument(tRes.token, {
    scope: 'SCHOOL',
    title: 'Lịch năm học 2026-2027',
    academicYear: '2026-2027',
    note: 'Lịch chung toàn trường',
    fileName: 'School_Year_Calendar_2026-2027.pdf',
    mimeType: 'application/pdf',
    dataUrl: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 sample').toString('base64'),
  }) as { ok: boolean; document: { id: string } };
  assert.equal(calUp.ok, true);
  const calData = env.api.getCalendarDocData(loginA.token, calUp.document.id) as { ok: boolean; mimeType: string };
  assert.equal(calData.ok, true);
  assert.equal(calData.mimeType, 'application/pdf');

  // Teacher saves & enriches a Weekly Study Plan in Code.gs; Parent reads it in getParentDashboard; Parent cannot write/delete
  const gasPlanRes = env.api.saveWeeklyStudyPlan(tRes.token, {
    title: 'Kế hoạch học tập tuần 8 · Kỳ học 2',
    subtitle: 'Weekly Study Plan · 30/11/2026 – 04/12/2026',
    termNumber: 2,
    weekNumber: 8,
    dateRangeLabel: '30/11/2026 – 04/12/2026',
    holidayBanner: 'Thứ 2 – Thứ 6 · Tuần kiểm tra định kỳ',
    sourceType: 'pdf',
    sourceFileName: 'LR_5I3_T2W8.pdf',
    days: [
      {
        dayOfWeek: 2,
        dayLabelVi: 'Thứ 2',
        dayLabelEn: 'Monday',
        dateLabel: '30/11/26',
        isHoliday: false,
        holidayTitleVi: '',
        holidayTitleEn: '',
        lessons: [{ id: 'L1', period: '4 - 5', subject: 'Review', contentEn: 'Revision for Flyers test', contentVi: 'Ôn tập Flyers', assignments: '', parentSupport: '', isSummativeTest: false }],
        teacherNote: 'Ghi chú ban đầu',
        illustrations: [],
      },
    ],
  }) as { ok: boolean; id: string };
  assert.equal(gasPlanRes.ok, true);
  assert.ok(gasPlanRes.id);

  const gasEnrichRes = env.api.updateStudyPlanDayEnrichment(tRes.token, {
    planId: gasPlanRes.id,
    dayOfWeek: 2,
    teacherNote: 'Cô cập nhật hình ảnh bài học Thứ 2',
    illustrations: [{ id: 'IMG1', dataUrl: 'data:image/png;base64,iVBORw0KGgo=', caption: 'Ảnh bảng lớp', fileName: 'board.png' }],
  }) as { ok: boolean };
  assert.equal(gasEnrichRes.ok, true);

  const pDashPlan = env.api.getParentDashboard(loginA.token) as {
    studyPlans: Array<{ id: string; days: Array<{ teacherNote: string; illustrations: unknown[] }> }>;
  };
  const gasMatched = pDashPlan.studyPlans.find((p) => p.id === gasPlanRes.id);
  assert.ok(gasMatched);
  assert.equal(gasMatched.days[0].teacherNote, 'Cô cập nhật hình ảnh bài học Thứ 2');
  assert.equal(gasMatched.days[0].illustrations.length, 1);

  // Teacher uploads grades with a brand-new student in Code.gs -> auto-synced to Students & previewable via getStudentDashboardForTeacher
  const gasGradeSync = env.api.saveGradesBatch(tRes.token, {
    term: '2026-2027 HK2',
    records: [
      {
        studentId: 'giahuy.5i3',
        studentName: 'Trần Gia Huy (Kevin)',
        subject: 'English ESL',
        teacherName: 'Ms. Phụng',
        cw1: 9,
        cw2: 8.5,
        cw3: 9,
        cw4: 9.5,
        midTerm: 9,
        finalScore: 9.5,
        topics: {},
      },
    ],
  }) as { ok: boolean; syncedStudentsCount: number };
  assert.equal(gasGradeSync.ok, true);
  assert.equal(gasGradeSync.syncedStudentsCount, 1);

  const gasPreviewKevin = env.api.getStudentDashboardForTeacher(tRes.token, 'giahuy.5i3') as {
    student: { fullName: string };
    grades: Array<{ subject: string; finalScore: number }>;
  };
  assert.equal(gasPreviewKevin.student.fullName, 'Trần Gia Huy (Kevin)');
  assert.ok(gasPreviewKevin.grades.some((g) => g.subject === 'English ESL' && g.finalScore === 9.5));

  // Parent CANNOT invoke teacher functions in Code.gs
  assert.throws(() => env.api.resetStudentPassword(loginA.token, 'baoanh.5i3', '918273'), /không có quyền/);
  assert.throws(() => env.api.setSchoolYearStart(loginA.token, '2026-09-01'), /không có quyền/);
  assert.throws(() => env.api.createActivity(loginA.token, { title: 'Hack', eventDate: '2026-12-10' }), /không có quyền/);
  assert.throws(() => env.api.addCommentsBatch(loginA.token, [{ studentId: 'minhanh.5i3', content: 'Hack' }]), /không có quyền/);
  assert.throws(() => env.api.uploadCalendarDocument(loginA.token, { title: 'Hack', fileName: 'a.pdf', dataUrl: 'abc' }), /không có quyền/);
  assert.throws(() => env.api.deleteCalendarDocument(loginA.token, calUp.document.id), /không có quyền/);
  assert.throws(() => env.api.saveWeeklyStudyPlan(loginA.token, { title: 'Hack', days: [] }), /không có quyền/);
  assert.throws(() => env.api.updateStudyPlanDayEnrichment(loginA.token, { planId: gasPlanRes.id, dayOfWeek: 2, teacherNote: 'Hack' }), /không có quyền/);
  assert.throws(() => env.api.deleteWeeklyStudyPlan(loginA.token, gasPlanRes.id), /không có quyền/);
  assert.throws(() => env.api.getStudentDashboardForTeacher(loginA.token, 'baoanh.5i3'), /không có quyền/);
  assert.throws(() => env.api.resetClassSection(loginA.token, 'comments'), /không có quyền/);
  assert.throws(() => env.api.resetAllClassData(loginA.token, { mode: 'all', password: 'NewSecret2026' }), /không có quyền/);

  // Test Code.gs section reset (comments) & password-verified full wipe (content_only + all) while keeping teacher alive
  const gasResetCmt = env.api.resetClassSection(tRes.token, 'comments') as { ok: boolean; deletedCount: number };
  assert.equal(gasResetCmt.ok, true);
  assert.equal(gasResetCmt.deletedCount, 2);

  const gasWrongPwd = env.api.resetAllClassData(tRes.token, { mode: 'all', password: 'WrongPassword!' }) as { ok: boolean };
  assert.equal(gasWrongPwd.ok, false);

  const gasResetContent = env.api.resetAllClassData(tRes.token, { mode: 'content_only', password: 'NewSecret2026' }) as {
    ok: boolean;
    deletedSummary: { grades: number; studyPlans: number; activities: number; calendarDocs: number; photos: number; students: number };
  };
  assert.equal(gasResetContent.ok, true);
  assert.equal(gasResetContent.deletedSummary.students, 0);
  assert.ok(gasResetContent.deletedSummary.grades >= 1);
  assert.ok(gasResetContent.deletedSummary.studyPlans >= 1);

  const gasResetAll = env.api.resetAllClassData(tRes.token, { mode: 'all', password: 'NewSecret2026' }) as {
    ok: boolean;
    deletedSummary: { students: number };
  };
  assert.equal(gasResetAll.ok, true);
  assert.equal(gasResetAll.deletedSummary.students, 4);

  // Teacher session and account remain intact after full wipe
  const bootAfterGasWipe = env.api.getTeacherBootstrap(tRes.token) as { ok: boolean; students: unknown[]; gradeCount: number };
  assert.equal(bootAfterGasWipe.ok, true);
  assert.equal(bootAfterGasWipe.students.length, 0);
  assert.equal(bootAfterGasWipe.gradeCount, 0);
});

test('Teacher section-by-section reset, content-only reset, and full class delete with strict RBAC', () => {
  // 1. Section-by-section reset clears ONLY the targeted section
  const engine1 = createSeededDemoEngine();
  const t1 = engine1.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(t1.ok, true);
  engine1.changeTeacherPassword(t1.token, 'GV5I399', 'MsPhung2026!');

  const p1 = engine1.loginParent('5I3', 'Annie', '482915');
  assert.equal(p1.ok, true);

  // Parent CANNOT invoke resetClassSection or resetAllClassData
  assert.throws(() => engine1.resetClassSection(p1.token, 'grades'), /không có quyền/);
  assert.throws(
    () => engine1.resetAllClassData(p1.token, { mode: 'all', password: 'MsPhung2026!' }),
    /không có quyền/
  );

  const before = engine1.getTeacherBootstrap(t1.token);
  assert.ok(before.gradeCount > 0);
  assert.ok(before.studyPlans.length > 0);
  assert.ok(before.comments.length > 0);
  assert.ok(before.activities.length > 0);
  assert.ok(before.tasks.length > 0);
  assert.ok(before.calendarDocs.length > 0);
  assert.ok(before.photos.length > 0);
  assert.ok(before.students.length > 0);

  // Reset grades only -> grades = 0, studyPlans/comments/students untouched
  const rGrades = engine1.resetClassSection(t1.token, 'grades');
  assert.equal(rGrades.ok, true);
  assert.equal(rGrades.deletedCount, before.gradeCount);
  assert.equal(engine1.getTeacherBootstrap(t1.token).gradeCount, 0);
  assert.equal(engine1.getTeacherBootstrap(t1.token).studyPlans.length, before.studyPlans.length);

  // Reset studyPlans, comments, activities, tasks, calendarDocs, photos individually
  assert.equal(engine1.resetClassSection(t1.token, 'studyPlans').ok, true);
  assert.equal(engine1.getTeacherBootstrap(t1.token).studyPlans.length, 0);

  assert.equal(engine1.resetClassSection(t1.token, 'comments').ok, true);
  assert.equal(engine1.getTeacherBootstrap(t1.token).comments.length, 0);

  assert.equal(engine1.resetClassSection(t1.token, 'activities').ok, true);
  assert.equal(engine1.getTeacherBootstrap(t1.token).activities.length, 0);

  assert.equal(engine1.resetClassSection(t1.token, 'tasks').ok, true);
  assert.equal(engine1.getTeacherBootstrap(t1.token).tasks.length, 0);

  assert.equal(engine1.resetClassSection(t1.token, 'calendarDocs').ok, true);
  assert.equal(engine1.getTeacherBootstrap(t1.token).calendarDocs.length, 0);

  assert.equal(engine1.resetClassSection(t1.token, 'photos').ok, true);
  assert.equal(engine1.getTeacherBootstrap(t1.token).photos.length, 0);

  // Students still intact until specifically reset
  assert.equal(engine1.getTeacherBootstrap(t1.token).students.length, before.students.length);

  // Reset students -> wipes students and revokes parent sessions, teacher remains logged in
  const rStudents = engine1.resetClassSection(t1.token, 'students');
  assert.equal(rStudents.ok, true);
  assert.equal(rStudents.deletedCount, before.students.length);
  assert.equal(engine1.getTeacherBootstrap(t1.token).students.length, 0);
  assert.throws(() => engine1.getParentDashboard(p1.token), /hết hạn/);

  // 2. Content-only reset preserves students & parent login while clearing all 7 content types
  const engine2 = createSeededDemoEngine();
  const t2 = engine2.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(t2.ok, true);
  engine2.changeTeacherPassword(t2.token, 'GV5I399', 'MsPhung2026!');

  const badConfirm = engine2.resetAllClassData(t2.token, { mode: 'content_only', password: 'WrongPassword!' });
  assert.equal(badConfirm.ok, false);
  const emptyConfirm = engine2.resetAllClassData(t2.token, { mode: 'content_only', password: '' });
  assert.equal(emptyConfirm.ok, false);

  const rContent = engine2.resetAllClassData(t2.token, { mode: 'content_only', password: 'MsPhung2026!' });
  assert.equal(rContent.ok, true);
  assert.equal(rContent.deletedSummary?.students, 0);
  assert.ok((rContent.deletedSummary?.totalDeleted || 0) > 0);

  const boot2 = engine2.getTeacherBootstrap(t2.token);
  assert.equal(boot2.gradeCount, 0);
  assert.equal(boot2.studyPlans.length, 0);
  assert.equal(boot2.comments.length, 0);
  assert.equal(boot2.activities.length, 0);
  assert.equal(boot2.tasks.length, 0);
  assert.equal(boot2.calendarDocs.length, 0);
  assert.equal(boot2.photos.length, 0);
  assert.ok(boot2.students.length > 0);

  // Existing parent can still log in after content_only reset
  const p2 = engine2.loginParent('5I3', 'Annie', '482915');
  assert.equal(p2.ok, true);

  // 3. Full delete ('all') wipes everything including students, resets schoolYearStart, revokes parent sessions, and allows fresh creation
  engine2.setSchoolYearStart(t2.token, '2026-08-24');
  assert.equal(engine2.getTeacherBootstrap(t2.token).schoolYearStart, '2026-08-24');

  const badAll = engine2.resetAllClassData(t2.token, { mode: 'all', password: 'NotMyPassword' });
  assert.equal(badAll.ok, false);

  const rAll = engine2.resetAllClassData(t2.token, { mode: 'all', password: 'MsPhung2026!' });
  assert.equal(rAll.ok, true);
  assert.ok((rAll.deletedSummary?.students || 0) > 0);

  const bootAll = engine2.getTeacherBootstrap(t2.token);
  assert.equal(bootAll.students.length, 0);
  assert.equal(bootAll.gradeCount, 0);
  assert.equal(bootAll.schoolYearStart, '2026-09-07');
  assert.throws(() => engine2.getParentDashboard(p2.token), /hết hạn/);

  // Teacher can immediately create brand-new students via grade upload right after full wipe
  const freshSave = engine2.saveGradesBatch(t2.token, {
    term: '2026-2027 HK1',
    records: [
      {
        studentId: 'khoi.5i3',
        studentName: 'Phạm Minh Khôi (Leo)',
        subject: 'Math ESL',
        teacherName: 'Ms. Phụng',
        cw1: 9.5,
        cw2: 9,
        cw3: '',
        cw4: '',
        midTerm: 9.5,
        finalScore: 10,
        topics: { cw1: '', cw2: '', cw3: '', cw4: '', midTerm: '', finalScore: '' },
      },
    ],
  });
  assert.equal(freshSave.ok, true);
  assert.equal(engine2.getTeacherBootstrap(t2.token).students.length, 1);
  assert.equal(engine2.getTeacherBootstrap(t2.token).gradeCount, 1);
});

test('Owner vs TEACHER_ADMIN RBAC, row-level deletes, deadlines reset, and admin account management', () => {
  const engine = createSeededDemoEngine();

  // Seeded Owner (Cô Phụng) & Admin (Cô Lan Anh)
  const ownerLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(ownerLogin.ok, true);
  assert.equal(ownerLogin.user.adminRole, 'OWNER');
  engine.changeTeacherPassword(ownerLogin.token, 'GV5I399', 'MsPhung2026!');

  const adminLogin = engine.loginTeacher('5I3', 'trogiang', 'Admin5I3!');
  assert.equal(adminLogin.ok, true);
  assert.equal(adminLogin.mustChangePassword, false);
  assert.equal(adminLogin.user.adminRole, 'TEACHER_ADMIN');

  const bootBefore = engine.getTeacherBootstrap(adminLogin.token);
  assert.equal(bootBefore.teacher.adminRole, 'TEACHER_ADMIN');
  assert.equal(bootBefore.admins.length, 2);

  // 1. TEACHER_ADMIN CAN delete individual rows (comment, grade row, photo, study plan lesson)
  const firstCommentId = bootBefore.comments[0].id;
  assert.equal(engine.deleteComment(adminLogin.token, firstCommentId).ok, true);
  assert.equal(
    engine.getTeacherBootstrap(adminLogin.token).comments.length,
    bootBefore.comments.length - 1
  );

  const firstGradeKey = bootBefore.grades[0].recordKey;
  assert.equal(engine.deleteGradeRecord(adminLogin.token, firstGradeKey).ok, true);
  assert.equal(
    engine.getTeacherBootstrap(adminLogin.token).gradeCount,
    bootBefore.gradeCount - 1
  );

  const firstPhotoId = bootBefore.photos[0].id;
  assert.equal(engine.deletePhoto(adminLogin.token, firstPhotoId).ok, true);
  assert.equal(
    engine.getTeacherBootstrap(adminLogin.token).photos.length,
    bootBefore.photos.length - 1
  );

  const planWithLesson = bootBefore.studyPlans.find((p) =>
    p.days.some((d) => d.lessons.length > 0)
  )!;
  const dayWithLesson = planWithLesson.days.find((d) => d.lessons.length > 0)!;
  const lessonsBefore = dayWithLesson.lessons.length;
  assert.equal(
    engine.deleteStudyPlanLesson(adminLogin.token, {
      planId: planWithLesson.id,
      dayOfWeek: dayWithLesson.dayOfWeek,
      lessonId: dayWithLesson.lessons[0].id,
    }).ok,
    true
  );
  const updatedPlan = engine
    .getTeacherBootstrap(adminLogin.token)
    .studyPlans.find((p) => p.id === planWithLesson.id)!;
  const updatedDay = updatedPlan.days.find((d) => d.dayOfWeek === dayWithLesson.dayOfWeek)!;
  assert.equal(updatedDay.lessons.length, lessonsBefore - 1);

  // 2. TEACHER_ADMIN CANNOT perform Owner-only bulk resets, full wipes, student deletes, or admin management
  assert.throws(
    () => engine.resetClassSection(adminLogin.token, 'comments'),
    /Chỉ tài khoản Owner/
  );
  assert.throws(
    () => engine.resetClassSection(adminLogin.token, 'deadlines'),
    /Chỉ tài khoản Owner/
  );
  assert.throws(
    () => engine.resetAllClassData(adminLogin.token, { mode: 'content_only', password: 'Admin5I3!' }),
    /Chỉ tài khoản Owner/
  );
  assert.throws(
    () => engine.resetAllClassData(adminLogin.token, { mode: 'all', password: 'Admin5I3!' }),
    /Chỉ tài khoản Owner/
  );
  assert.throws(() => engine.deleteStudent(adminLogin.token, 'minhanh.5i3'), /Chỉ tài khoản Owner/);
  assert.throws(
    () =>
      engine.createAdminAccount(adminLogin.token, {
        username: 'hacker',
        displayName: 'Hacker',
        adminRole: 'OWNER',
        tempPassword: 'Password123',
      }),
    /Chỉ tài khoản Owner/
  );
  assert.throws(
    () => engine.updateAdminRole(adminLogin.token, { username: 'trogiang', adminRole: 'OWNER' }),
    /Chỉ tài khoản Owner/
  );
  assert.throws(() => engine.deleteAdminAccount(adminLogin.token, 'msphung'), /Chỉ tài khoản Owner/);

  // 3. OWNER CAN reset 'deadlines' (clears tasks & deadline-flagged activities, preserves non-deadline activities)
  engine.createActivity(ownerLogin.token, {
    title: 'Sinh hoạt ngoại khóa không deadline',
    eventDate: '2026-12-20',
    timeLabel: '14:00 – 16:00',
    category: 'ngoai_khoa',
    location: 'Sân trường',
    note: 'Không có deadline',
    isDeadline: false,
  });
  const dlReset = engine.resetClassSection(ownerLogin.token, 'deadlines');
  assert.equal(dlReset.ok, true);
  assert.ok((dlReset.deletedCount || 0) > 0);
  const bootAfterDl = engine.getTeacherBootstrap(ownerLogin.token);
  assert.equal(bootAfterDl.tasks.length, 0);
  assert.equal(bootAfterDl.activities.some((a) => a.isDeadline), false);
  assert.equal(
    bootAfterDl.activities.some((a) => a.title === 'Sinh hoạt ngoại khóa không deadline'),
    true
  );

  // 4. OWNER CAN delete a single student (revokes ONLY that student's session)
  const pMinhAnh = engine.loginParent('5I3', 'Annie', '482915');
  const pBaoAnh = engine.loginParent('5I3', 'Tran Bao Anh', '739204');
  assert.equal(pMinhAnh.ok, true);
  assert.equal(pBaoAnh.ok, true);

  const delStudent = engine.deleteStudent(ownerLogin.token, 'minhanh.5i3');
  assert.equal(delStudent.ok, true);
  assert.throws(() => engine.getParentDashboard(pMinhAnh.token), /hết hạn/);
  assert.equal(engine.getParentDashboard(pBaoAnh.token).ok, true);
  assert.equal(
    engine.getTeacherBootstrap(ownerLogin.token).students.some((s) => s.studentId === 'minhanh.5i3'),
    false
  );

  // 5. OWNER admin account CRUD + last-Owner & self-delete protection
  const demoteLast = engine.updateAdminRole(ownerLogin.token, {
    username: 'msphung',
    adminRole: 'TEACHER_ADMIN',
  });
  assert.equal(demoteLast.ok, false);
  assert.equal(engine.deleteAdminAccount(ownerLogin.token, 'msphung').ok, false);

  const createdAdmin = engine.createAdminAccount(ownerLogin.token, {
    username: 'gv.minhchau',
    displayName: 'Cô Minh Châu',
    adminRole: 'TEACHER_ADMIN',
    tempPassword: 'Chau2026!',
  });
  assert.equal(createdAdmin.ok, true);

  // Promote trogiang to OWNER -> trogiang can now reset sections; demote back -> blocked again!
  assert.equal(
    engine.updateAdminRole(ownerLogin.token, { username: 'trogiang', adminRole: 'OWNER' }).ok,
    true
  );
  assert.equal(engine.resetClassSection(adminLogin.token, 'activities').ok, true);
  assert.equal(
    engine.updateAdminRole(ownerLogin.token, { username: 'trogiang', adminRole: 'TEACHER_ADMIN' }).ok,
    true
  );
  assert.throws(
    () => engine.resetClassSection(adminLogin.token, 'activities'),
    /Chỉ tài khoản Owner/
  );

  // Delete newly created admin & confirm their session is revoked
  const newAdminLogin = engine.loginTeacher('5I3', 'gv.minhchau', 'Chau2026!');
  assert.equal(newAdminLogin.ok, true);
  assert.equal(engine.deleteAdminAccount(ownerLogin.token, 'gv.minhchau').ok, true);
  assert.throws(() => engine.getTeacherBootstrap(newAdminLogin.token), /hết hạn/);
});

test('Code.gs VM enforces Owner vs TEACHER_ADMIN RBAC and supports row deletes & admin CRUD', () => {
  const env = createGasSandbox(true);
  env.api.initSheets();

  const roster = env.sheetsMap.get('DanhSach')!;
  roster.push(['5I3', 'minhanh.5i3', 'Nguyễn Minh Anh (Annie)', '482915']);
  roster.push(['5I3', 'baoanh.5i3', 'Trần Bảo Anh (Annie)', '739204']);
  env.api.createStudentsFromRoster();

  const teachers = env.sheetsMap.get('Teachers')!;
  const salt = 'ownersalt1234';
  const hash = env.api.hashPassword_('OwnerPass1!', salt);
  teachers.push(['5I3', 'msphung', 'Cô Phụng', hash, salt, false, 0, '', new Date().toISOString(), 'OWNER']);

  const ownerRes = env.api.loginTeacher('5I3', 'msphung', 'OwnerPass1!') as {
    ok: boolean;
    token: string;
    user: { adminRole: string };
  };
  assert.equal(ownerRes.ok, true);
  assert.equal(ownerRes.user.adminRole, 'OWNER');

  // Owner creates a TEACHER_ADMIN in Code.gs
  const mkAdmin = env.api.createAdminAccount(ownerRes.token, {
    username: 'trogiang',
    displayName: 'Cô Lan Anh',
    adminRole: 'TEACHER_ADMIN',
    tempPassword: 'AdminPass1!',
  }) as { ok: boolean };
  assert.equal(mkAdmin.ok, true);

  const adminRes = env.api.loginTeacher('5I3', 'trogiang', 'AdminPass1!') as {
    ok: boolean;
    token: string;
    user: { adminRole: string };
  };
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.user.adminRole, 'TEACHER_ADMIN');

  // Admin creates & deletes a single comment row
  const cmt = env.api.addComment(adminRes.token, {
    content: 'Nhận xét thử xóa lẻ',
    targetType: 'ALL',
    studentIds: [],
  }) as { ok: boolean; comment: { id: string } };
  assert.equal(cmt.ok, true);
  const delCmt = env.api.deleteComment(adminRes.token, cmt.comment.id) as { ok: boolean };
  assert.equal(delCmt.ok, true);

  // Admin CANNOT call Owner-only functions in Code.gs
  assert.throws(() => env.api.resetClassSection(adminRes.token, 'deadlines'), /Chỉ tài khoản Owner/);
  assert.throws(
    () => env.api.resetAllClassData(adminRes.token, { mode: 'all', password: 'AdminPass1!' }),
    /Chỉ tài khoản Owner/
  );
  assert.throws(() => env.api.deleteStudent(adminRes.token, 'minhanh.5i3'), /Chỉ tài khoản Owner/);
  assert.throws(
    () => env.api.updateAdminRole(adminRes.token, { username: 'trogiang', adminRole: 'OWNER' }),
    /Chỉ tài khoản Owner/
  );
  assert.throws(() => env.api.deleteAdminAccount(adminRes.token, 'msphung'), /Chỉ tài khoản Owner/);

  // Owner deletes a student, resets deadlines, updates role, and deletes admin in Code.gs
  env.api.createTask(ownerRes.token, {
    title: 'Bài tập hạn ngày mai',
    description: 'Làm trang 12',
    dueDate: '2026-12-10',
    noteColor: 'pink',
  });
  const dlReset = env.api.resetClassSection(ownerRes.token, 'deadlines') as { ok: boolean; deletedCount: number };
  assert.equal(dlReset.ok, true);
  assert.equal(dlReset.deletedCount, 1);

  const delStu = env.api.deleteStudent(ownerRes.token, 'minhanh.5i3') as { ok: boolean };
  assert.equal(delStu.ok, true);
  assert.equal(
    (env.api.getTeacherBootstrap(ownerRes.token) as { students: unknown[] }).students.length,
    1
  );

  const delAdmin = env.api.deleteAdminAccount(ownerRes.token, 'trogiang') as { ok: boolean };
  assert.equal(delAdmin.ok, true);
  assert.throws(() => env.api.getTeacherBootstrap(adminRes.token), /hết hạn/);
});

test('Multi-class creation, switching, equal teacher permissions, identical student views, and strict class isolation', () => {
  const engine = createSeededDemoEngine();
  const ownerLogin = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(ownerLogin.ok, true);
  engine.changeTeacherPassword(ownerLogin.token, 'GV5I399', 'MsPhung2026!');

  const adminLogin = engine.loginTeacher('5I3', 'trogiang', 'Admin5I3!');
  assert.equal(adminLogin.ok, true);

  // TEACHER_ADMIN cannot create new classes
  assert.throws(
    () => engine.createClass(adminLogin.token, { classId: '5I4', className: 'Lớp 5I4' }),
    /Chỉ tài khoản Owner/
  );

  // OWNER creates class 5I4 with copied school calendar and auto-switch
  const mkClass = engine.createClass(ownerLogin.token, {
    classId: '5I4',
    className: 'Lớp 5I4 · Quốc tế',
    copySchoolCalendar: true,
    switchToNewClass: true,
  });
  assert.equal(mkClass.ok, true);
  assert.equal(mkClass.classInfo?.classId, '5I4');
  assert.equal(mkClass.classInfo?.adminRole, 'OWNER');

  // Available classes now lists both 5I3 and 5I4
  const classIds = engine.listAvailableClassIds();
  assert.ok(classIds.includes('5I3'));
  assert.ok(classIds.includes('5I4'));

  // Session automatically switched to 5I4 with full OWNER rights & copied SCHOOL calendar doc
  const boot5I4 = engine.getTeacherBootstrap(ownerLogin.token);
  assert.equal(boot5I4.teacher.classId, '5I4');
  assert.equal(boot5I4.teacher.adminRole, 'OWNER');
  assert.equal(boot5I4.classes.length, 2);
  assert.ok(boot5I4.calendarDocs.some((d) => d.scope === 'SCHOOL'));
  assert.equal(boot5I4.students.length, 0);

  // Teacher adds a student manually into 5I4 and posts grades + comment + task
  const addSt = engine.addStudent(ownerLogin.token, {
    fullName: 'Lê Hoàng Nam (Leo)',
    customPin: '567812',
  });
  assert.equal(addSt.ok, true);
  const leoId = addSt.studentId!;

  const saveGrade = engine.saveGradesBatch(ownerLogin.token, {
    term: '2026-2027 HK2',
    records: [
      {
        studentId: leoId,
        studentName: 'Lê Hoàng Nam (Leo)',
        subject: 'Math ESL',
        teacherName: 'Ms. Phụng',
        cw1: 9.5,
        cw2: 9,
        cw3: '',
        cw4: '',
        midTerm: 9.5,
        finalScore: 10,
        topics: { cw1: 'Fractions', cw2: 'Decimals', cw3: '', cw4: '', midTerm: 'Unit 1-4', finalScore: 'Term 2' },
      },
    ],
  });
  assert.equal(saveGrade.ok, true);

  engine.addComment(ownerLogin.token, {
    content: 'Leo làm bài Toán lớp 5I4 rất tốt!',
    targetType: 'ALL',
    studentIds: [],
  });
  engine.createTask(ownerLogin.token, {
    title: 'Ôn tập dự án lớp 5I4',
    description: 'Chuẩn bị poster',
    dueDate: '2026-12-18',
    noteColor: 'mint',
  });

  // Student in 5I4 logs in and sees identical full dashboard with 5I4 data ONLY
  const leoLogin = engine.loginParent('5I4', 'Leo', '567812');
  assert.equal(leoLogin.ok, true);
  const leoDash = engine.getParentDashboard(leoLogin.token);
  assert.equal(leoDash.student.classId, '5I4');
  assert.equal(leoDash.grades.length, 1);
  assert.equal(leoDash.comments.length, 1);
  assert.equal(leoDash.tasks.length, 1);
  assert.ok(leoDash.calendarDocs.length >= 1);
  // Notifications generated for grade, comment, and task!
  assert.equal(leoDash.unreadNotificationCount, 3);

  // Strict class isolation: 5I3 student does NOT see 5I4 data
  const annieLogin = engine.loginParent('5I3', 'Annie', '482915');
  assert.equal(annieLogin.ok, true);
  const annieDash = engine.getParentDashboard(annieLogin.token);
  assert.equal(annieDash.comments.some((c) => c.content.includes('5I4')), false);
  assert.equal(annieDash.tasks.some((t) => t.title.includes('5I4')), false);

  // TEACHER_ADMIN on 5I3 cannot switch into 5I4 without access
  const badSwitch = engine.switchTeacherClass(adminLogin.token, '5I4');
  assert.equal(badSwitch.ok, false);

  // Owner switches back to 5I3 and changes password -> synced across BOTH 5I3 and 5I4!
  const swBack = engine.switchTeacherClass(ownerLogin.token, '5I3');
  assert.equal(swBack.ok, true);
  assert.equal(engine.getTeacherBootstrap(ownerLogin.token).teacher.classId, '5I3');

  const pwdSync = engine.changeTeacherPassword(ownerLogin.token, 'MsPhung2026!', 'SyncedPass99!');
  assert.equal(pwdSync.ok, true);
  const directLogin5I4 = engine.loginTeacher('5I4', 'msphung', 'SyncedPass99!');
  assert.equal(directLogin5I4.ok, true);
});

test('Parent notifications trigger on all updates with privacy scoping, read tracking, and Code.gs parity', () => {
  const engine = createSeededDemoEngine();
  const owner = engine.loginTeacher('5I3', 'msphung', 'GV5I399');
  assert.equal(owner.ok, true);
  engine.changeTeacherPassword(owner.token, 'GV5I399', 'MsPhung2026!');

  const pAnnie = engine.loginParent('5I3', 'Annie', '482915');
  const pBaoAnh = engine.loginParent('5I3', 'Tran Bao Anh', '739204');
  assert.equal(pAnnie.ok, true);
  assert.equal(pBaoAnh.ok, true);

  // Seeded unread notifications exist
  const initialAnnie = engine.getParentDashboard(pAnnie.token);
  assert.equal(initialAnnie.unreadNotificationCount, 3);
  const initialBaoAnh = engine.getParentDashboard(pBaoAnh.token);
  assert.equal(initialBaoAnh.unreadNotificationCount, 1);

  // Mark one notification read -> decrements ONLY for Annie
  const firstNotifId = initialAnnie.notifications[0].id;
  assert.equal(engine.markNotificationRead(pAnnie.token, firstNotifId).ok, true);
  assert.equal(engine.getParentDashboard(pAnnie.token).unreadNotificationCount, 2);

  // Bao Anh CANNOT mark Annie's notification read
  assert.equal(engine.markNotificationRead(pBaoAnh.token, initialAnnie.notifications[1].id).ok, false);

  // Mark all read for Annie -> unread becomes 0
  assert.equal(engine.markAllNotificationsRead(pAnnie.token).ok, true);
  assert.equal(engine.getParentDashboard(pAnnie.token).unreadNotificationCount, 0);

  // Teacher posts a PRIVATE comment & tagged photo ONLY for Annie -> Annie gets 2 new unread, Bao Anh stays at 1!
  engine.addComment(owner.token, {
    content: 'Nhận xét riêng cho Minh Anh',
    targetType: 'SELECTED',
    studentIds: ['minhanh.5i3'],
  });
  engine.uploadPhotosBatch(owner.token, {
    caption: 'Minh Anh nhận phần thưởng',
    taggedStudentIds: ['minhanh.5i3'],
    images: [{ name: 'a.jpg', base64: 'data:image/jpeg;base64,/9j/4AAQ' }],
  });

  const annieAfterPrivate = engine.getParentDashboard(pAnnie.token);
  const baoAnhAfterPrivate = engine.getParentDashboard(pBaoAnh.token);
  assert.equal(annieAfterPrivate.unreadNotificationCount, 2);
  assert.equal(baoAnhAfterPrivate.unreadNotificationCount, 1);
  assert.equal(
    baoAnhAfterPrivate.notifications.some((n) => n.body.includes('Minh Anh')),
    false
  );

  // Teacher posts a class-wide task -> BOTH Annie and Bao Anh get notified
  engine.createTask(owner.token, {
    title: 'Mang sách Science ngày mai',
    description: 'Unit 5',
    dueDate: '2026-12-19',
    noteColor: 'yellow',
  });
  assert.equal(engine.getParentDashboard(pAnnie.token).unreadNotificationCount, 3);
  assert.equal(engine.getParentDashboard(pBaoAnh.token).unreadNotificationCount, 2);

  // Verify Code.gs VM parity for createClass + notifications + markAllNotificationsRead
  const env = createGasSandbox(true);
  env.api.initSheets();
  const teachers = env.sheetsMap.get('Teachers')!;
  const salt = 'somesalt9999';
  const hash = env.api.hashPassword_('OwnerPass1!', salt);
  teachers.push(['5I3', 'msphung', 'Cô Phụng', hash, salt, false, 0, '', new Date().toISOString(), 'OWNER']);

  const gasOwner = env.api.loginTeacher('5I3', 'msphung', 'OwnerPass1!') as { ok: boolean; token: string };
  assert.equal(gasOwner.ok, true);

  const gasCls = env.api.createClass(gasOwner.token, {
    classId: '5I5',
    className: 'Lớp 5I5',
    switchToNewClass: true,
  }) as { ok: boolean; classInfo: { classId: string } };
  assert.equal(gasCls.ok, true);
  assert.equal(gasCls.classInfo.classId, '5I5');

  const gasStu = env.api.addStudent(gasOwner.token, {
    fullName: 'Phạm Gia Bảo (Ben)',
    customPin: '847291',
  }) as { ok: boolean; studentId: string };
  assert.equal(gasStu.ok, true);

  env.api.addComment(gasOwner.token, {
    content: 'Ben học rất chăm ngoan ở lớp 5I5!',
    targetType: 'ALL',
    studentIds: [],
  });

  const gasParent = env.api.loginParent('5I5', 'Ben', '847291') as { ok: boolean; token: string };
  assert.equal(gasParent.ok, true);
  const gasDash1 = env.api.getParentDashboard(gasParent.token) as {
    unreadNotificationCount: number;
    notifications: Array<{ id: string; isRead: boolean }>;
  };
  assert.equal(gasDash1.unreadNotificationCount, 1);

  const gasRead = env.api.markAllNotificationsRead(gasParent.token) as { ok: boolean };
  assert.equal(gasRead.ok, true);
  const gasDash2 = env.api.getParentDashboard(gasParent.token) as { unreadNotificationCount: number };
  assert.equal(gasDash2.unreadNotificationCount, 0);
});

test('Owner username "ms phung" supports self-created persisted password and self-service password change for Owner & Admin', () => {
  const engine1 = createSeededDemoEngine({ autoGenerateOwnerPassword: true });
  const initialPwd = engine1.getInitialOwnerPassword();
  assert.ok(initialPwd && initialPwd.length >= 8);

  const setupRes = engine1.setupInitialOwnerPassword('5I3', 'MsPhungCustom#2026');
  assert.equal(setupRes.ok, true);
  assert.equal(setupRes.user.username, OWNER_CANONICAL_USERNAME);
  assert.equal(engine1.getInitialOwnerPassword(), null);

  const blockedRetry = engine1.setupInitialOwnerPassword('5I3', 'HackerPass123!');
  assert.equal(blockedRetry.ok, false);

  const adminLogin = engine1.loginTeacher('5I3', 'trogiang', 'Admin5I3!');
  assert.equal(adminLogin.ok, true);
  const adminPwdChange = engine1.changeTeacherPassword(adminLogin.token, 'Admin5I3!', 'AdminNew#2026');
  assert.equal(adminPwdChange.ok, true);

  const snapshot = engine1.exportPersistedTeacherCredentials();
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('MsPhungCustom#2026'), false);
  assert.equal(serialized.includes('AdminNew#2026'), false);

  const engine2 = createSeededDemoEngine({
    autoGenerateOwnerPassword: true,
    persistedTeachers: snapshot,
  });
  assert.equal(engine2.getInitialOwnerPassword(), null);

  const reloadedOwner = engine2.loginTeacher('5I3', '  MS   PHUNG ', 'MsPhungCustom#2026');
  assert.equal(reloadedOwner.ok, true);
  assert.equal(reloadedOwner.mustChangePassword, false);
  assert.equal(reloadedOwner.user.username, 'ms phung');

  const ownerSelfChange = engine2.changeTeacherPassword(
    reloadedOwner.token,
    'MsPhungCustom#2026',
    'MsPhungUpdated#2027'
  );
  assert.equal(ownerSelfChange.ok, true);
  const verifyOwnerNew = engine2.loginTeacher('5I3', 'ms phung', 'MsPhungUpdated#2027');
  assert.equal(verifyOwnerNew.ok, true);

  const reloadedAdmin = engine2.loginTeacher('5I3', 'trogiang', 'AdminNew#2026');
  assert.equal(reloadedAdmin.ok, true);
});

test('Bulk upload parser & engine create Học sinh, Giáo viên, and admin accounts with RBAC enforcement', () => {
  assert.equal(parseBulkRoleValue('Học sinh'), 'STUDENT');
  assert.equal(parseBulkRoleValue('Giáo viên'), 'TEACHER');
  assert.equal(parseBulkRoleValue('admin'), 'ADMIN');

  const sampleBuf = buildSampleBulkAccountsWorkbookBuffer('5I3');
  const parsed = parseBulkAccountsWorkbookBuffer(sampleBuf, 'DanhSach.xlsx', '5I3', 'STUDENT');
  assert.equal(parsed.validRows.length, 4);
  assert.equal(parsed.summaryByRole.students, 2);
  assert.equal(parsed.summaryByRole.teachers, 1);
  assert.equal(parsed.summaryByRole.admins, 1);

  const engine = createSeededDemoEngine();
  const owner = engine.loginTeacher('5I3', 'ms phung', 'GV5I399');
  assert.equal(owner.ok, true);
  engine.changeTeacherPassword(owner.token, 'GV5I399', 'MsPhungOwner#2026');

  const admin = engine.loginTeacher('5I3', 'trogiang', 'Admin5I3!');
  assert.equal(admin.ok, true);
  const adminBulk = engine.bulkCreateAccounts(admin.token, parsed.validRows);
  assert.equal(adminBulk.ok, true);
  assert.equal(adminBulk.createdAccounts.length, 2);
  assert.equal(adminBulk.skippedCount, 2);

  const staffOnlyRows = parsed.validRows.filter((r) => r.role !== 'STUDENT');
  const ownerBulk = engine.bulkCreateAccounts(owner.token, staffOnlyRows);
  assert.equal(ownerBulk.ok, true);
  assert.equal(ownerBulk.createdAccounts.length, 2);

  const createdTeacher = ownerBulk.createdAccounts.find((a) => a.role === 'TEACHER');
  const createdAdmin = ownerBulk.createdAccounts.find((a) => a.role === 'ADMIN');
  assert.ok(createdTeacher);
  assert.ok(createdAdmin);
  assert.equal(createdTeacher.roleLabel, 'Giáo viên');
  assert.equal(createdAdmin.roleLabel, 'admin');

  const gvLogin = engine.loginTeacher('5I3', createdTeacher.loginId, createdTeacher.password);
  assert.equal(gvLogin.ok, true);
  assert.equal(gvLogin.adminRole, 'TEACHER');

  const admLogin = engine.loginTeacher('5I3', createdAdmin.loginId, createdAdmin.password);
  assert.equal(admLogin.ok, true);
  assert.equal(admLogin.adminRole, 'TEACHER_ADMIN');
});

test('Google Drive folder ID extraction and Google Sheets account export formatting work accurately', () => {
  assert.equal(
    extractDriveFolderId(DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL),
    DEFAULT_ACCOUNTS_DRIVE_FOLDER_ID
  );
  assert.equal(
    extractDriveFolderId('https://drive.google.com/drive/folders/1FgQkj3EBxT3KkghQRF6Vg5NRWCKS4jkK?usp=sharing'),
    '1FgQkj3EBxT3KkghQRF6Vg5NRWCKS4jkK'
  );
  assert.equal(DEFAULT_ACCOUNTS_SHEET_TITLE, 'Tài khoản sổ liên lạc điện tử');
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#gid=0'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz'
  );

  const formatted = formatAccountsForSheetValues([
    {
      createdAt: '2026-12-04T02:00:00.000Z',
      classId: '5I3',
      roleLabel: 'Học sinh',
      fullName: 'Nguyễn Gia Hân (Chloe)',
      loginId: 'nguyengiahan.5i3',
      password: '847291',
      status: 'Tạo đồng loạt',
      createdBy: 'Cô Phụng',
    },
  ]);
  assert.equal(formatted.length, 1);
  assert.deepEqual(formatted[0], [
    '2026-12-04T02:00:00.000Z',
    '5I3',
    'Học sinh',
    'Nguyễn Gia Hân (Chloe)',
    'nguyengiahan.5i3',
    '847291',
    'Tạo đồng loạt',
    'Cô Phụng',
  ]);
});




