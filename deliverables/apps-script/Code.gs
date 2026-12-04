/**
 * ============================================================================
 * SỔ LIÊN LẠC ĐIỆN TỬ — GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Hướng dẫn nhanh:
 * 1. Mở Google Sheets -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Dán toàn bộ nội dung file này vào Code.gs.
 * 3. Tạo file HTML tên "Index" (Index.html) và dán nội dung Index.html.
 * 4. Tải lại Google Sheets -> chọn menu "Sổ liên lạc" -> "1. Khởi tạo các bảng".
 * 5. Triển khai -> Tùy chọn triển khai mới -> Ứng dụng web (Thực thi: Tôi; Quyền truy cập: Bất kỳ ai).
 * ============================================================================
 */

// ==================== CẤU HÌNH DỄ CHỈNH SỬA ====================
var APP_CONFIG = {
  APP_TITLE: 'Ms Phụng · Sổ liên lạc',
  SCORE_E_MEANING: 'Miễn / Vắng có phép',
  SESSION_TTL_SECONDS: 21600, // 6 giờ (tối đa theo CacheService)
  MAX_FAILED_ATTEMPTS: 5,
  LOCKOUT_MINUTES: 15,
  HASH_ITERATIONS: 200,
  PHOTO_FOLDER_NAME: 'SoLienLac_AnhRiengTu',
  MAX_PHOTO_BASE64_CHARS: 2400000, // ~1.8MB sau khi nén 1280px
  MAX_CALENDAR_BASE64_CHARS: 11000000 // ~8MB cho file lịch PDF hoặc ảnh chất lượng cao
};

var SHEETS = {
  ROSTER: 'DanhSach',
  STUDENTS: 'Students',
  TEACHERS: 'Teachers',
  GRADES: 'Grades',
  COMMENTS: 'Comments',
  TASKS: 'Tasks',
  ACTIVITIES: 'Activities',
  CALENDAR_DOCS: 'LichTruongLop',
  STUDY_PLANS: 'KeHoachTuan',
  PHOTOS: 'Photos',
  SETTINGS: 'Settings',
  CLASSES: 'Classes',
  NOTIFICATIONS: 'Notifications'
};

// ==================== KHỞI CHẠY WEB APP & MENU SHEETS ====================

function doGet() {
  var template = HtmlService.createTemplateFromFile('Index');
  template.APP_TITLE = APP_CONFIG.APP_TITLE;
  template.SCORE_E_MEANING = APP_CONFIG.SCORE_E_MEANING;
  return template
    .evaluate()
    .setTitle(APP_CONFIG.APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Tạo menu quản trị chỉ chạy trong Google Sheets.
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('📚 Sổ liên lạc')
    .addItem('1. Khởi tạo các bảng dữ liệu (Sheets)', 'initSheets')
    .addSeparator()
    .addItem('2. Tạo tài khoản học sinh từ sheet DanhSach', 'createStudentsFromRoster')
    .addItem('3. Tạo tài khoản giáo viên', 'createTeacherAccount')
    .addItem('4. Đặt lại mật khẩu giáo viên', 'resetTeacherPassword')
    .addToUi();
}

/**
 * Bảo vệ tuyệt đối: Chỉ cho phép hàm quản trị chạy từ giao diện Google Sheets.
 * Mọi lời gọi từ trình duyệt web (google.script.run) sẽ bị từ chối ngay lập tức.
 */
function requireSheetUi_() {
  try {
    var ui = SpreadsheetApp.getUi();
    if (!ui) {
      throw new Error('Không thể truy cập giao diện Google Sheets.');
    }
    return ui;
  } catch (err) {
    throw new Error('Hàm quản trị chỉ được phép chạy từ menu trong Google Sheets.');
  }
}

/**
 * [CHỈ CHẠY TỪ MENU SHEETS] Khởi tạo toàn bộ sheet và dòng tiêu đề chuẩn.
 */
function initSheets() {
  var ui = requireSheetUi_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var definitions = [
    {
      name: SHEETS.ROSTER,
      headers: ['ClassId', 'StudentId', 'FullName', 'Password']
    },
    {
      name: SHEETS.STUDENTS,
      headers: [
        'ClassId', 'StudentId', 'FullName', 'Nickname',
        'NormalizedFull', 'NormalizedNoNick', 'NormalizedNick',
        'PasswordHash', 'Salt', 'FailedAttempts', 'LockedUntil', 'UpdatedAt'
      ]
    },
    {
      name: SHEETS.TEACHERS,
      headers: [
        'ClassId', 'Username', 'DisplayName', 'PasswordHash', 'Salt',
        'MustChangePassword', 'FailedAttempts', 'LockedUntil', 'UpdatedAt', 'AdminRole'
      ]
    },
    {
      name: SHEETS.GRADES,
      headers: [
        'RecordKey', 'ClassId', 'StudentId', 'Subject', 'TeacherName', 'Term',
        'CW1', 'CW2', 'CW3', 'CW4', 'MidTerm', 'Final', 'UpdatedAt', 'TopicsJson'
      ]
    },
    {
      name: SHEETS.COMMENTS,
      headers: ['CommentId', 'ClassId', 'TargetType', 'StudentIdsJson', 'Content', 'AuthorName', 'CreatedAt']
    },
    {
      name: SHEETS.TASKS,
      headers: ['TaskId', 'ClassId', 'Title', 'Description', 'DueDate', 'NoteColor', 'AuthorName', 'CreatedAt']
    },
    {
      name: SHEETS.ACTIVITIES,
      headers: ['ActivityId', 'ClassId', 'Title', 'EventDate', 'TimeLabel', 'Category', 'Location', 'Note', 'IsDeadline', 'AuthorName', 'CreatedAt']
    },
    {
      name: SHEETS.CALENDAR_DOCS,
      headers: ['DocId', 'ClassId', 'Scope', 'Title', 'AcademicYear', 'Note', 'FileName', 'MimeType', 'DriveFileId', 'FileSizeBytes', 'AuthorName', 'CreatedAt']
    },
    {
      name: SHEETS.STUDY_PLANS,
      headers: ['PlanId', 'ClassId', 'Title', 'Subtitle', 'TermNumber', 'WeekNumber', 'DateRangeLabel', 'HolidayBanner', 'SourceType', 'SourceFileName', 'DaysJson', 'AuthorName', 'CreatedAt', 'UpdatedAt']
    },
    {
      name: SHEETS.PHOTOS,
      headers: ['PhotoId', 'ClassId', 'DriveFileId', 'Caption', 'TaggedStudentIdsJson', 'AuthorName', 'CreatedAt']
    },
    {
      name: SHEETS.SETTINGS,
      headers: ['ClassId', 'SchoolYearStart', 'UpdatedAt']
    },
    {
      name: SHEETS.CLASSES,
      headers: ['ClassId', 'ClassName', 'CreatedAt', 'CreatedBy']
    },
    {
      name: SHEETS.NOTIFICATIONS,
      headers: ['NotificationId', 'ClassId', 'StudentId', 'Category', 'Title', 'Body', 'TargetTab', 'CreatedAt', 'ReadAt']
    }
  ];

  definitions.forEach(function(def) {
    var sheet = ss.getSheetByName(def.name);
    if (!sheet) {
      sheet = ss.insertSheet(def.name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
      sheet.getRange(1, 1, 1, def.headers.length).setFontWeight('bold').setBackground('#FCE7F3');
      sheet.setFrozenRows(1);
    }
  });

  ui.alert(
    'Khởi tạo hoàn tất!',
    'Đã tạo đủ 11 bảng dữ liệu (bao gồm Kế hoạch học tập tuần, Lịch trường/lớp, Lịch hoạt động & Cài đặt năm học). Tiếp theo, cô hãy dán danh sách học sinh vào sheet "DanhSach" rồi chạy mục 2 trong menu.',
    ui.ButtonSet.OK
  );
}

/**
 * [CHỈ CHẠY TỪ MENU SHEETS] Tạo hoặc cập nhật tài khoản học sinh từ sheet DanhSach.
 * - Nếu cột Password có sẵn: kiểm tra hợp lệ, mã hóa băm có muối, rồi XÓA NGAY bản gốc khỏi sheet DanhSach.
 * - Nếu cột Password trống: tự sinh Password 6 chữ số ngẫu nhiên an toàn.
 * - Hiển thị bảng Password MỘT LẦN DUY NHẤT để giáo viên sao chép gửi phụ huynh.
 */
function createStudentsFromRoster() {
  var ui = requireSheetUi_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rosterSheet = ss.getSheetByName(SHEETS.ROSTER);
  var studentSheet = ss.getSheetByName(SHEETS.STUDENTS);

  if (!rosterSheet || !studentSheet) {
    ui.alert('Chưa khởi tạo bảng', 'Vui lòng chạy "1. Khởi tạo các bảng dữ liệu" trước.', ui.ButtonSet.OK);
    return;
  }

  var rosterValues = rosterSheet.getDataRange().getValues();
  if (rosterValues.length < 2) {
    ui.alert('Danh sách trống', 'Sheet "DanhSach" chưa có dữ liệu học sinh.', ui.ButtonSet.OK);
    return;
  }

  var headerMap = mapHeaders_(rosterValues[0]);
  var colClass = headerMap['classid'];
  var colId = headerMap['studentid'];
  var colName = headerMap['fullname'];
  var colPwd = headerMap['password'];

  if (colClass === undefined || colId === undefined || colName === undefined) {
    ui.alert('Thiếu cột tiêu đề', 'Sheet DanhSach cần có các cột: ClassId, StudentId, FullName, Password.', ui.ButtonSet.OK);
    return;
  }

  var existingRows = studentSheet.getDataRange().getValues();
  var existingIndex = {};
  for (var i = 1; i < existingRows.length; i++) {
    var eKey = normalizeKey_(existingRows[i][0]) + '|' + normalizeKey_(existingRows[i][1]);
    existingIndex[eKey] = i + 1; // 1-based row index
  }

  var createdReport = [];
  var skippedErrors = [];
  var nowIso = new Date().toISOString();

  for (var r = 1; r < rosterValues.length; r++) {
    var row = rosterValues[r];
    var classId = String(row[colClass] || '').trim().toUpperCase();
    var studentId = String(row[colId] || '').trim().toLowerCase();
    var fullName = String(row[colName] || '').trim();
    var rawPwd = colPwd !== undefined ? String(row[colPwd] || '').trim() : '';

    if (!classId && !studentId && !fullName) continue;
    if (!classId || !studentId || !fullName) {
      skippedErrors.push('Dòng ' + (r + 1) + ': thiếu ClassId, StudentId hoặc FullName.');
      continue;
    }

    var plainPin = '';
    if (rawPwd) {
      var pinCheck = validatePin_(rawPwd);
      if (!pinCheck.ok) {
        skippedErrors.push('Dòng ' + (r + 1) + ' (' + fullName + '): ' + pinCheck.message);
        continue;
      }
      plainPin = rawPwd;
    } else {
      plainPin = generateStrongPin_();
    }

    var parsedName = parseStudentName_(fullName);
    var salt = generateSalt_();
    var pwdHash = hashPassword_(plainPin, salt);

    var record = [
      classId,
      studentId,
      fullName,
      parsedName.nickname,
      parsedName.normalizedFull,
      parsedName.normalizedNoNick,
      parsedName.normalizedNick,
      pwdHash,
      salt,
      0,
      '',
      nowIso
    ];

    var key = normalizeKey_(classId) + '|' + normalizeKey_(studentId);
    if (existingIndex[key]) {
      studentSheet.getRange(existingIndex[key], 1, 1, record.length).setValues([record]);
    } else {
      studentSheet.appendRow(record);
      existingIndex[key] = studentSheet.getLastRow();
    }

    // Xóa mật khẩu gốc khỏi sheet DanhSach ngay sau khi mã hóa
    if (colPwd !== undefined && rawPwd) {
      rosterSheet.getRange(r + 1, colPwd + 1).clearContent();
    }

    createdReport.push({
      classId: classId,
      studentId: studentId,
      fullName: fullName,
      pin: plainPin
    });
  }

  var htmlLines = [
    '<div style="font-family:sans-serif;padding:12px;">',
    '<h3 style="color:#be185d;margin-top:0;">Đã tạo/cập nhật ' + createdReport.length + ' tài khoản học sinh</h3>',
    '<p style="color:#9f1239;font-size:13px;"><strong>Lưu ý bảo mật:</strong> Password dưới đây chỉ hiển thị MỘT LẦN DUY NHẤT và đã được xóa bản gốc khỏi sheet DanhSach. Hãy sao chép ngay để gửi cho phụ huynh.</p>',
    '<table style="width:100%;border-collapse:collapse;font-size:13px;">',
    '<thead><tr style="background:#fce7f3;"><th style="border:1px solid #f9a8d4;padding:6px;text-align:left;">Lớp</th><th style="border:1px solid #f9a8d4;padding:6px;text-align:left;">Mã HS</th><th style="border:1px solid #f9a8d4;padding:6px;text-align:left;">Họ tên</th><th style="border:1px solid #f9a8d4;padding:6px;text-align:left;">Password</th></tr></thead><tbody>'
  ];

  createdReport.forEach(function(item) {
    htmlLines.push(
      '<tr>' +
        '<td style="border:1px solid #fbcfe8;padding:6px;">' + escapeHtmlServer_(item.classId) + '</td>' +
        '<td style="border:1px solid #fbcfe8;padding:6px;">' + escapeHtmlServer_(item.studentId) + '</td>' +
        '<td style="border:1px solid #fbcfe8;padding:6px;">' + escapeHtmlServer_(item.fullName) + '</td>' +
        '<td style="border:1px solid #fbcfe8;padding:6px;font-family:monospace;font-weight:bold;">' + escapeHtmlServer_(item.pin) + '</td>' +
      '</tr>'
    );
  });
  htmlLines.push('</tbody></table>');

  if (skippedErrors.length > 0) {
    htmlLines.push('<div style="margin-top:12px;color:#b45309;font-size:12px;"><strong>Các dòng bỏ qua:</strong><ul>');
    skippedErrors.forEach(function(err) {
      htmlLines.push('<li>' + escapeHtmlServer_(err) + '</li>');
    });
    htmlLines.push('</ul></div>');
  }
  htmlLines.push('</div>');

  var modal = HtmlService.createHtmlOutput(htmlLines.join('')).setWidth(620).setHeight(480);
  ui.showModalDialog(modal, 'Danh sách Password (hiển thị 1 lần)');
}

/**
 * [CHỈ CHẠY TỪ MENU SHEETS] Tạo tài khoản giáo viên (bắt đổi mật khẩu lần đầu).
 */
function createTeacherAccount() {
  var ui = requireSheetUi_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.TEACHERS);
  if (!sheet) {
    ui.alert('Chưa khởi tạo bảng', 'Vui lòng chạy "1. Khởi tạo các bảng dữ liệu" trước.', ui.ButtonSet.OK);
    return;
  }

  var pClass = ui.prompt('Tạo tài khoản giáo viên (1/3)', 'Nhập mã lớp (ví dụ: 5I3):', ui.ButtonSet.OK_CANCEL);
  if (pClass.getSelectedButton() !== ui.Button.OK) return;
  var classId = String(pClass.getResponseText() || '').trim().toUpperCase();
  if (!classId) {
    ui.alert('Mã lớp không được để trống.');
    return;
  }

  var pUser = ui.prompt('Tạo tài khoản giáo viên (2/3)', 'Nhập tên đăng nhập (ví dụ: ms phung):', ui.ButtonSet.OK_CANCEL);
  if (pUser.getSelectedButton() !== ui.Button.OK) return;
  var username = String(pUser.getResponseText() || '').trim().toLowerCase();
  if (!username) {
    ui.alert('Tên đăng nhập không được để trống.');
    return;
  }

  var pDisplay = ui.prompt('Tạo tài khoản giáo viên (3/3)', 'Nhập tên hiển thị (ví dụ: Cô Phụng):', ui.ButtonSet.OK_CANCEL);
  if (pDisplay.getSelectedButton() !== ui.Button.OK) return;
  var displayName = String(pDisplay.getResponseText() || '').trim() || username;

  var tempPassword = generateTempTeacherPassword_();
  var salt = generateSalt_();
  var hash = hashPassword_(tempPassword, salt);
  var nowIso = new Date().toISOString();

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (normalizeKey_(rows[i][0]) === normalizeKey_(classId) && normalizeKey_(rows[i][1]) === normalizeKey_(username)) {
      ui.alert('Tài khoản đã tồn tại', 'Hãy dùng mục "4. Đặt lại mật khẩu giáo viên" nếu muốn cấp mật khẩu mới.', ui.ButtonSet.OK);
      return;
    }
  }

  sheet.appendRow([classId, username, displayName, hash, salt, true, 0, '', nowIso]);

  ui.alert(
    'Đã tạo tài khoản giáo viên!',
    'Lớp: ' + classId + '\nTên đăng nhập: ' + username + '\nMật khẩu tạm (chỉ hiện 1 lần): ' + tempPassword + '\n\nKhi đăng nhập lần đầu trên web, hệ thống sẽ yêu cầu đổi mật khẩu ngay.',
    ui.ButtonSet.OK
  );
}

/**
 * [CHỈ CHẠY TỪ MENU SHEETS] Đặt lại mật khẩu giáo viên và mở khóa ngay.
 */
function resetTeacherPassword() {
  var ui = requireSheetUi_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.TEACHERS);
  if (!sheet) {
    ui.alert('Chưa khởi tạo bảng', 'Vui lòng chạy "1. Khởi tạo các bảng dữ liệu" trước.', ui.ButtonSet.OK);
    return;
  }

  var pClass = ui.prompt('Đặt lại mật khẩu giáo viên (1/2)', 'Nhập mã lớp (ví dụ: 5I3):', ui.ButtonSet.OK_CANCEL);
  if (pClass.getSelectedButton() !== ui.Button.OK) return;
  var classId = String(pClass.getResponseText() || '').trim().toUpperCase();

  var pUser = ui.prompt('Đặt lại mật khẩu giáo viên (2/2)', 'Nhập tên đăng nhập giáo viên:', ui.ButtonSet.OK_CANCEL);
  if (pUser.getSelectedButton() !== ui.Button.OK) return;
  var username = String(pUser.getResponseText() || '').trim().toLowerCase();

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (normalizeKey_(rows[i][0]) === normalizeKey_(classId) && normalizeKey_(rows[i][1]) === normalizeKey_(username)) {
      var tempPassword = generateTempTeacherPassword_();
      var salt = generateSalt_();
      var hash = hashPassword_(tempPassword, salt);
      var rowNum = i + 1;
      sheet.getRange(rowNum, 4, 1, 6).setValues([[hash, salt, true, 0, '', new Date().toISOString()]]);
      ui.alert(
        'Đã đặt lại mật khẩu giáo viên!',
        'Mật khẩu tạm mới (chỉ hiện 1 lần): ' + tempPassword + '\nTài khoản đã được mở khóa và sẽ yêu cầu đổi mật khẩu khi đăng nhập.',
        ui.ButtonSet.OK
      );
      return;
    }
  }

  ui.alert('Không tìm thấy tài khoản giáo viên với lớp "' + classId + '" và tên đăng nhập "' + username + '".');
}

// ==================== API WEB CÔNG KHAI (ĐĂNG NHẬP / ĐĂNG XUẤT) ====================

function getPublicConfig() {
  return {
    ok: true,
    appTitle: APP_CONFIG.APP_TITLE,
    scoreEMeaning: APP_CONFIG.SCORE_E_MEANING
  };
}

/**
 * Đăng nhập phụ huynh: Lớp + Tên của bé + Password.
 */
function loginParent(classIdInput, studentNameInput, pinInput) {
  var classId = String(classIdInput || '').trim().toUpperCase();
  var nameQuery = normalizeText_(studentNameInput);
  var pin = String(pinInput || '').trim();

  if (!classId || !nameQuery || !pin) {
    return {
      ok: false,
      code: 'VALIDATION',
      message: 'Phụ huynh vui lòng nhập đủ Lớp, Tên của bé và Password nhé.'
    };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheetOrThrow_(SHEETS.STUDENTS);
    var rows = sheet.getDataRange().getValues();
    var candidates = [];

    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[0] || '').trim().toUpperCase() !== classId) continue;

      var normFull = String(r[4] || '');
      var normNoNick = String(r[5] || '');
      var normNick = String(r[6] || '');

      if (nameQuery === normFull || nameQuery === normNoNick || (normNick && nameQuery === normNick)) {
        candidates.push({
          rowNum: i + 1,
          classId: String(r[0]),
          studentId: String(r[1]),
          fullName: String(r[2]),
          nickname: String(r[3] || ''),
          hash: String(r[7] || ''),
          salt: String(r[8] || ''),
          failedAttempts: Number(r[9] || 0),
          lockedUntil: String(r[10] || '')
        });
      }
    }

    if (candidates.length === 0) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Chưa tìm thấy thông tin bé phù hợp trong lớp này. Phụ huynh kiểm tra lại Lớp và Tên của bé giúp cô nhé.'
      };
    }

    var nowMs = Date.now();
    var unlockedCandidates = [];
    var lockedCandidates = [];

    candidates.forEach(function(c) {
      var lockMs = c.lockedUntil ? new Date(c.lockedUntil).getTime() : 0;
      if (lockMs && lockMs > nowMs) {
        lockedCandidates.push({ candidate: c, remainingMin: Math.ceil((lockMs - nowMs) / 60000) });
      } else {
        unlockedCandidates.push(c);
      }
    });

    if (unlockedCandidates.length === 0 && lockedCandidates.length > 0) {
      var waitMin = lockedCandidates[0].remainingMin;
      return {
        ok: false,
        code: 'LOCKED',
        message: 'Tài khoản của bé đang tạm khóa do nhập sai nhiều lần. Phụ huynh thử lại sau ' + waitMin + ' phút hoặc nhắn cô đặt lại Password nhé.'
      };
    }

    var matched = [];
    unlockedCandidates.forEach(function(c) {
      if (verifyPassword_(pin, c.salt, c.hash)) {
        matched.push(c);
      }
    });

    if (matched.length === 1) {
      var student = matched[0];
      sheet.getRange(student.rowNum, 10, 1, 2).setValues([[0, '']]);
      var token = createSession_({
        role: 'PARENT',
        classId: student.classId,
        studentId: student.studentId,
        fullName: student.fullName,
        nickname: student.nickname,
        mustChangePassword: false
      });
      return {
        ok: true,
        token: token,
        role: 'PARENT',
        user: {
          classId: student.classId,
          studentId: student.studentId,
          fullName: student.fullName,
          nickname: student.nickname
        }
      };
    }

    if (matched.length > 1) {
      return {
        ok: false,
        code: 'AMBIGUOUS_NAME',
        message: 'Trong lớp có hai bé trùng biệt danh và Password. Phụ huynh vui lòng gõ đầy đủ Họ và tên của bé để đăng nhập chính xác nhé!'
      };
    }

    // Sai mật khẩu -> tăng bộ đếm cho ứng viên duy nhất (nếu có 1 bé khớp tên)
    // hoặc ghi nhận riêng khi nhập biệt danh trùng
    var maxLockedMessage = '';
    if (unlockedCandidates.length === 1) {
      var target = unlockedCandidates[0];
      var nextFails = target.failedAttempts + 1;
      if (nextFails >= APP_CONFIG.MAX_FAILED_ATTEMPTS) {
        var lockUntilIso = new Date(nowMs + APP_CONFIG.LOCKOUT_MINUTES * 60000).toISOString();
        sheet.getRange(target.rowNum, 10, 1, 2).setValues([[nextFails, lockUntilIso]]);
        maxLockedMessage = 'Phụ huynh đã nhập sai ' + APP_CONFIG.MAX_FAILED_ATTEMPTS + ' lần. Tài khoản của bé tạm khóa trong ' + APP_CONFIG.LOCKOUT_MINUTES + ' phút để bảo vệ thông tin. Nhắn cô để mở khóa ngay nhé.';
      } else {
        sheet.getRange(target.rowNum, 10, 1, 1).setValues([[nextFails]]);
        var left = APP_CONFIG.MAX_FAILED_ATTEMPTS - nextFails;
        maxLockedMessage = 'Password chưa đúng. Phụ huynh còn ' + left + ' lần thử trước khi tài khoản tạm khóa 15 phút.';
      }
    } else {
      // Trùng biệt danh và sai mật khẩu
      unlockedCandidates.forEach(function(c) {
        var nextF = c.failedAttempts + 1;
        if (nextF >= APP_CONFIG.MAX_FAILED_ATTEMPTS) {
          var lIso = new Date(nowMs + APP_CONFIG.LOCKOUT_MINUTES * 60000).toISOString();
          sheet.getRange(c.rowNum, 10, 1, 2).setValues([[nextF, lIso]]);
        } else {
          sheet.getRange(c.rowNum, 10, 1, 1).setValues([[nextF]]);
        }
      });
      maxLockedMessage = 'Password chưa khớp với bé nào có tên này. Phụ huynh kiểm tra lại Password hoặc gõ đầy đủ họ tên của bé nhé.';
    }

    return {
      ok: false,
      code: 'INVALID_CREDENTIALS',
      message: maxLockedMessage
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đăng nhập giáo viên: Lớp + Tên đăng nhập + Mật khẩu.
 */
function loginTeacher(classIdInput, usernameInput, passwordInput) {
  var classId = String(classIdInput || '').trim().toUpperCase();
  var username = String(usernameInput || '').trim().replace(/\s+/g, ' ').toLowerCase();
  var spaceless = username.replace(/\s+/g, '');
  var password = String(passwordInput || '');

  if (!classId || !username || !password) {
    return {
      ok: false,
      code: 'VALIDATION',
      message: 'Cô vui lòng nhập đủ Lớp, Tên đăng nhập và Mật khẩu nhé.'
    };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheetOrThrow_(SHEETS.TEACHERS);
    var rows = sheet.getDataRange().getValues();
    var nowMs = Date.now();

    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[0] || '').trim().toUpperCase() !== classId) continue;
      var rowUser = String(r[1] || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (rowUser !== username && rowUser.replace(/\s+/g, '') !== spaceless) continue;

      var rowNum = i + 1;
      var displayName = String(r[2] || username);
      var hash = String(r[3] || '');
      var salt = String(r[4] || '');
      var mustChange = r[5] === true || String(r[5]).toUpperCase() === 'TRUE';
      var fails = Number(r[6] || 0);
      var lockedUntil = String(r[7] || '');

      var lockMs = lockedUntil ? new Date(lockedUntil).getTime() : 0;
      if (lockMs && lockMs > nowMs) {
        var waitMin = Math.ceil((lockMs - nowMs) / 60000);
        return {
          ok: false,
          code: 'LOCKED',
          message: 'Tài khoản giáo viên tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ' + waitMin + ' phút hoặc đặt lại từ menu Google Sheets.'
        };
      }

      if (verifyPassword_(password, salt, hash)) {
        var adminRole = String(r[9] || '').trim().toUpperCase() === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : 'OWNER';
        sheet.getRange(rowNum, 7, 1, 2).setValues([[0, '']]);
        var token = createSession_({
          role: 'TEACHER',
          adminRole: adminRole,
          classId: classId,
          username: username,
          displayName: displayName,
          mustChangePassword: mustChange
        });
        return {
          ok: true,
          token: token,
          role: 'TEACHER',
          adminRole: adminRole,
          mustChangePassword: mustChange,
          user: {
            classId: classId,
            username: username,
            displayName: displayName,
            adminRole: adminRole
          }
        };
      }

      var nextFails = fails + 1;
      if (nextFails >= APP_CONFIG.MAX_FAILED_ATTEMPTS) {
        var lockIso = new Date(nowMs + APP_CONFIG.LOCKOUT_MINUTES * 60000).toISOString();
        sheet.getRange(rowNum, 7, 1, 2).setValues([[nextFails, lockIso]]);
        return {
          ok: false,
          code: 'LOCKED',
          message: 'Đã nhập sai ' + APP_CONFIG.MAX_FAILED_ATTEMPTS + ' lần. Tài khoản tạm khóa ' + APP_CONFIG.LOCKOUT_MINUTES + ' phút.'
        };
      }

      sheet.getRange(rowNum, 7, 1, 1).setValues([[nextFails]]);
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Mật khẩu giáo viên chưa đúng (còn ' + (APP_CONFIG.MAX_FAILED_ATTEMPTS - nextFails) + ' lần thử).'
      };
    }

    return {
      ok: false,
      code: 'INVALID_CREDENTIALS',
      message: 'Không tìm thấy tài khoản giáo viên cho lớp này.'
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đổi mật khẩu giáo viên (bắt buộc ở lần đăng nhập đầu tiên).
 */
function changeTeacherPassword(token, currentPassword, newPassword) {
  var session = requireSession_(token, 'TEACHER', true);
  var newPwd = String(newPassword || '').trim();
  if (newPwd.length < 6) {
    return { ok: false, message: 'Mật khẩu mới cần có ít nhất 6 ký tự.' };
  }
  if (newPwd === String(currentPassword || '')) {
    return { ok: false, message: 'Mật khẩu mới cần khác mật khẩu hiện tại.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheetOrThrow_(SHEETS.TEACHERS);
    var rows = sheet.getDataRange().getValues();
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      if (String(r[0]).toUpperCase() === session.classId && String(r[1]).toLowerCase() === session.username) {
        if (!verifyPassword_(String(currentPassword || ''), String(r[4]), String(r[3]))) {
          return { ok: false, message: 'Mật khẩu hiện tại không chính xác.' };
        }
        var newSalt = generateSalt_();
        var newHash = hashPassword_(newPwd, newSalt);
        var nowIso = new Date().toISOString();
        for (var j = 1; j < rows.length; j++) {
          if (String(rows[j][1]).toLowerCase() === session.username) {
            sheet.getRange(j + 1, 4, 1, 6).setValues([[newHash, newSalt, false, 0, '', nowIso]]);
          }
        }

        session.mustChangePassword = false;
        saveSession_(token, session);
        return { ok: true, message: 'Đổi mật khẩu thành công! Cô có thể bắt đầu sử dụng sổ liên lạc.' };
      }
    }
    return { ok: false, message: 'Không tìm thấy tài khoản giáo viên.' };
  } finally {
    lock.releaseLock();
  }
}

function logoutSession(token) {
  if (token) {
    CacheService.getScriptCache().remove('sess_' + String(token));
  }
  return { ok: true };
}

// ==================== API PHỤ HUYNH (PHÂN QUYỀN CHẶT Ở MÁY CHỦ) ====================

/**
 * Trả về toàn bộ dữ liệu CỦA ĐÚNG BÉ đang đăng nhập.
 * Tuyệt đối không nhận studentId từ trình duyệt.
 */
function buildStudentDashboard_(classId, studentObj) {
  var studentId = String(studentObj.studentId || '').toLowerCase();

  // 1. Điểm số của riêng bé
  var gradesSheet = getSheetOrThrow_(SHEETS.GRADES);
  var gradeRows = gradesSheet.getDataRange().getValues();
  var grades = [];
  var termsMap = {};
  for (var i = 1; i < gradeRows.length; i++) {
    var gr = gradeRows[i];
    if (String(gr[1]).toUpperCase() !== classId) continue;
    if (String(gr[2]).toLowerCase() !== studentId) continue;
    var term = String(gr[5] || '');
    if (term) termsMap[term] = true;
    grades.push({
      subject: String(gr[3] || ''),
      teacherName: String(gr[4] || ''),
      term: term,
      cw1: normalizeStoredScore_(gr[6]),
      cw2: normalizeStoredScore_(gr[7]),
      cw3: normalizeStoredScore_(gr[8]),
      cw4: normalizeStoredScore_(gr[9]),
      midTerm: normalizeStoredScore_(gr[10]),
      finalScore: normalizeStoredScore_(gr[11]),
      topics: parseGradeTopics_(gr[13]),
      updatedAt: String(gr[12] || '')
    });
  }

  // 2. Nhận xét gửi cho cả lớp HOẶC gắn đúng studentId này
  var commentSheet = getSheetOrThrow_(SHEETS.COMMENTS);
  var commentRows = commentSheet.getDataRange().getValues();
  var comments = [];
  for (var c = 1; c < commentRows.length; c++) {
    var cr = commentRows[c];
    if (String(cr[1]).toUpperCase() !== classId) continue;
    var targetType = String(cr[2] || 'SELECTED');
    var targetIds = safeJsonArray_(cr[3]);
    if (targetType === 'ALL' || targetIds.indexOf(studentId) !== -1) {
      comments.push({
        id: String(cr[0]),
        isClassWide: targetType === 'ALL',
        content: String(cr[4] || ''),
        authorName: String(cr[5] || 'Giáo viên'),
        createdAt: String(cr[6] || '')
      });
    }
  }
  comments.sort(function(a, b) { return b.createdAt.localeCompare(a.createdAt); });

  // 3. Nhiệm vụ tuần chung của lớp
  var taskSheet = getSheetOrThrow_(SHEETS.TASKS);
  var taskRows = taskSheet.getDataRange().getValues();
  var tasks = [];
  for (var t = 1; t < taskRows.length; t++) {
    var tr = taskRows[t];
    if (String(tr[1]).toUpperCase() !== classId) continue;
    tasks.push({
      id: String(tr[0]),
      title: String(tr[2] || ''),
      description: String(tr[3] || ''),
      dueDate: String(tr[4] || ''),
      noteColor: String(tr[5] || 'pink'),
      authorName: String(tr[6] || 'Giáo viên'),
      createdAt: String(tr[7] || '')
    });
  }
  tasks.sort(function(a, b) { return a.dueDate.localeCompare(b.dueDate); });

  // 4. Danh sách ảnh ĐƯỢC GẮN THẺ ĐÚNG BÉ NÀY (không trả về DriveFileId hay URL công khai)
  var photoSheet = getSheetOrThrow_(SHEETS.PHOTOS);
  var photoRows = photoSheet.getDataRange().getValues();
  var photos = [];
  for (var p = 1; p < photoRows.length; p++) {
    var pr = photoRows[p];
    if (String(pr[1]).toUpperCase() !== classId) continue;
    var tagged = safeJsonArray_(pr[4]);
    if (tagged.indexOf(studentId) !== -1) {
      photos.push({
        id: String(pr[0]),
        caption: String(pr[3] || ''),
        authorName: String(pr[5] || 'Giáo viên'),
        createdAt: String(pr[6] || '')
      });
    }
  }
  photos.sort(function(a, b) { return b.createdAt.localeCompare(a.createdAt); });

  var notifs = getNotificationsForStudent_(classId, studentId);
  var unreadCount = 0;
  for (var ni = 0; ni < notifs.length; ni++) {
    if (!notifs[ni].isRead) unreadCount++;
  }

  return {
    ok: true,
    student: {
      classId: classId,
      studentId: studentId,
      fullName: String(studentObj.fullName || studentId),
      nickname: String(studentObj.nickname || '')
    },
    terms: Object.keys(termsMap).sort().reverse(),
    grades: grades,
    comments: comments,
    tasks: tasks,
    activities: getActivitiesForClass_(classId),
    calendarDocs: getCalendarDocsForClass_(classId),
    studyPlans: getStudyPlansForClass_(classId),
    photos: photos,
    notifications: notifs,
    unreadNotificationCount: unreadCount,
    scoreEMeaning: APP_CONFIG.SCORE_E_MEANING,
    schoolYearStart: getSchoolYearStart_(classId)
  };
}

function getParentDashboard(token) {
  var session = requireSession_(token, 'PARENT');
  return buildStudentDashboard_(session.classId, {
    studentId: session.studentId,
    fullName: session.fullName,
    nickname: session.nickname
  });
}

function markNotificationRead(token, notificationId) {
  var session = requireSession_(token, 'PARENT');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet) return { ok: false, message: 'Không tìm thấy thông báo.' };
  var rows = sheet.getDataRange().getValues();
  var nowIso = new Date().toISOString();
  for (var i = 1; i < rows.length; i++) {
    if (
      String(rows[i][0]) === String(notificationId) &&
      String(rows[i][1]).toUpperCase() === session.classId &&
      String(rows[i][2]).toLowerCase() === session.studentId
    ) {
      if (!String(rows[i][8] || '').trim()) {
        sheet.getRange(i + 1, 9).setValue(nowIso);
      }
      return { ok: true };
    }
  }
  return { ok: false, message: 'Không tìm thấy thông báo cần cập nhật.' };
}

function markAllNotificationsRead(token) {
  var session = requireSession_(token, 'PARENT');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet) return { ok: true, updatedCount: 0 };
  var rows = sheet.getDataRange().getValues();
  var nowIso = new Date().toISOString();
  var updated = 0;
  for (var i = 1; i < rows.length; i++) {
    if (
      String(rows[i][1]).toUpperCase() === session.classId &&
      String(rows[i][2]).toLowerCase() === session.studentId &&
      !String(rows[i][8] || '').trim()
    ) {
      sheet.getRange(i + 1, 9).setValue(nowIso);
      updated++;
    }
  }
  return { ok: true, updatedCount: updated };
}

/**
 * Giáo viên xem đúng giao diện đang hiển thị trên tài khoản của một học sinh bất kỳ trong lớp.
 */
function getStudentDashboardForTeacher(token, studentIdInput) {
  var session = requireSession_(token, 'TEACHER');
  var sid = String(studentIdInput || '').trim().toLowerCase();
  var studentSheet = getSheetOrThrow_(SHEETS.STUDENTS);
  var rows = studentSheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).toUpperCase() === session.classId && String(rows[i][1]).toLowerCase() === sid) {
      return buildStudentDashboard_(session.classId, {
        studentId: String(rows[i][1]).toLowerCase(),
        fullName: String(rows[i][2] || sid),
        nickname: String(rows[i][3] || '')
      });
    }
  }
  throw new Error('Không tìm thấy học sinh này trong danh sách lớp.');
}

/**
 * Trả ảnh qua máy chủ dạng Data URI, kiểm tra chặt quyền theo thẻ học sinh.
 */
function getPhotoData(token, photoId) {
  var session = requireSession_(token, null);
  var pId = String(photoId || '').trim();
  if (!pId) {
    return { ok: false, message: 'Thiếu mã ảnh.' };
  }

  var photoSheet = getSheetOrThrow_(SHEETS.PHOTOS);
  var rows = photoSheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[0]) !== pId) continue;
    if (String(r[1]).toUpperCase() !== session.classId) {
      return { ok: false, message: 'Không có quyền xem ảnh này.' };
    }
    if (session.role === 'PARENT') {
      var tagged = safeJsonArray_(r[4]);
      if (tagged.indexOf(session.studentId) === -1) {
        return { ok: false, message: 'Ảnh này không gắn thẻ bé nên không thể truy cập.' };
      }
    }
    var driveFileId = String(r[2] || '');
    var file = DriveApp.getFileById(driveFileId);
    var blob = file.getBlob();
    var mime = blob.getContentType() || 'image/jpeg';
    var base64 = Utilities.base64Encode(blob.getBytes());
    return {
      ok: true,
      id: pId,
      dataUrl: 'data:' + mime + ';base64,' + base64
    };
  }

  return { ok: false, message: 'Không tìm thấy ảnh.' };
}

/**
 * Đọc danh sách tài liệu lịch trường/lớp theo classId (chỉ nội bộ).
 */
function getCalendarDocsForClass_(classId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.CALENDAR_DOCS);
  if (!sheet) return [];
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[1] || '').trim().toUpperCase() !== classId) continue;
    list.push({
      id: String(r[0] || ''),
      scope: String(r[2] || 'SCHOOL') === 'CLASS' ? 'CLASS' : 'SCHOOL',
      title: String(r[3] || ''),
      academicYear: String(r[4] || '2026-2027'),
      note: String(r[5] || ''),
      fileName: String(r[6] || ''),
      mimeType: String(r[7] || 'application/pdf'),
      fileSizeBytes: Number(r[9] || 0),
      authorName: String(r[10] || 'Giáo viên'),
      createdAt: String(r[11] || '')
    });
  }
  list.sort(function(a, b) { return b.createdAt.localeCompare(a.createdAt); });
  return list;
}

/**
 * Trả tệp lịch PDF/Ảnh qua máy chủ dạng Data URI sau khi xác thực đúng lớp (không để link Drive công khai).
 */
function getCalendarDocData(token, docId) {
  var session = requireSession_(token, null);
  var id = String(docId || '').trim();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.CALENDAR_DOCS);
  if (!sheet) return { ok: false, message: 'Không tìm thấy tài liệu lịch.' };

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[0]) !== id) continue;
    if (String(r[1]).toUpperCase() !== session.classId) {
      return { ok: false, message: 'Bạn không có quyền xem tài liệu lịch này.' };
    }
    var file = DriveApp.getFileById(String(r[8] || ''));
    var blob = file.getBlob();
    var mime = String(r[7] || blob.getContentType() || 'application/pdf');
    var base64 = Utilities.base64Encode(blob.getBytes());
    return {
      ok: true,
      id: id,
      fileName: String(r[6] || 'lich-hoat-dong.pdf'),
      mimeType: mime,
      dataUrl: 'data:' + mime + ';base64,' + base64
    };
  }
  return { ok: false, message: 'Không tìm thấy tài liệu lịch.' };
}

/**
 * Đọc danh sách Kế hoạch học tập tuần theo classId (chỉ nội bộ).
 */
function getStudyPlansForClass_(classId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.STUDY_PLANS);
  if (!sheet) return [];
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[1] || '').trim().toUpperCase() !== classId) continue;
    var days = [];
    try {
      days = JSON.parse(String(r[10] || '[]'));
    } catch (e) {
      days = [];
    }
    list.push({
      id: String(r[0] || ''),
      classId: classId,
      title: String(r[2] || ''),
      subtitle: String(r[3] || ''),
      termNumber: Number(r[4] || 1),
      weekNumber: Number(r[5] || 1),
      dateRangeLabel: String(r[6] || ''),
      holidayBanner: String(r[7] || ''),
      sourceType: String(r[8] || 'manual'),
      sourceFileName: String(r[9] || ''),
      days: days,
      authorName: String(r[11] || 'Giáo viên'),
      createdAt: String(r[12] || ''),
      updatedAt: String(r[13] || r[12] || '')
    });
  }
  list.sort(function(a, b) {
    return (b.termNumber - a.termNumber) || (b.weekNumber - a.weekNumber) || b.updatedAt.localeCompare(a.updatedAt);
  });
  return list;
}

// ==================== API GIÁO VIÊN (CHỈ ROLE === 'TEACHER') ====================

function getTeacherBootstrap(token) {
  var session = requireSession_(token, 'TEACHER');
  var classId = session.classId;

  var studentSheet = getSheetOrThrow_(SHEETS.STUDENTS);
  var sRows = studentSheet.getDataRange().getValues();
  var students = [];
  var nowMs = Date.now();
  for (var i = 1; i < sRows.length; i++) {
    var sr = sRows[i];
    if (String(sr[0]).toUpperCase() !== classId) continue;
    var lockMs = sr[10] ? new Date(String(sr[10])).getTime() : 0;
    students.push({
      studentId: String(sr[1]),
      fullName: String(sr[2]),
      nickname: String(sr[3] || ''),
      failedAttempts: Number(sr[9] || 0),
      isLocked: !!(lockMs && lockMs > nowMs),
      lockedUntil: String(sr[10] || '')
    });
  }

  var commentSheet = getSheetOrThrow_(SHEETS.COMMENTS);
  var cRows = commentSheet.getDataRange().getValues();
  var comments = [];
  for (var c = 1; c < cRows.length; c++) {
    var cr = cRows[c];
    if (String(cr[1]).toUpperCase() !== classId) continue;
    comments.push({
      id: String(cr[0]),
      targetType: String(cr[2]),
      studentIds: safeJsonArray_(cr[3]),
      content: String(cr[4]),
      authorName: String(cr[5]),
      createdAt: String(cr[6])
    });
  }
  comments.sort(function(a, b) { return b.createdAt.localeCompare(a.createdAt); });

  var taskSheet = getSheetOrThrow_(SHEETS.TASKS);
  var tRows = taskSheet.getDataRange().getValues();
  var tasks = [];
  for (var t = 1; t < tRows.length; t++) {
    var tr = tRows[t];
    if (String(tr[1]).toUpperCase() !== classId) continue;
    tasks.push({
      id: String(tr[0]),
      title: String(tr[2]),
      description: String(tr[3]),
      dueDate: String(tr[4]),
      noteColor: String(tr[5] || 'pink'),
      authorName: String(tr[6]),
      createdAt: String(tr[7])
    });
  }
  tasks.sort(function(a, b) { return a.dueDate.localeCompare(b.dueDate); });

  var photoSheet = getSheetOrThrow_(SHEETS.PHOTOS);
  var pRows = photoSheet.getDataRange().getValues();
  var photos = [];
  for (var p = 1; p < pRows.length; p++) {
    var pr = pRows[p];
    if (String(pr[1]).toUpperCase() !== classId) continue;
    photos.push({
      id: String(pr[0]),
      caption: String(pr[3]),
      taggedStudentIds: safeJsonArray_(pr[4]),
      authorName: String(pr[5]),
      createdAt: String(pr[6])
    });
  }
  photos.sort(function(a, b) { return b.createdAt.localeCompare(a.createdAt); });

  var gradeSheet = getSheetOrThrow_(SHEETS.GRADES);
  var gRows = gradeSheet.getDataRange().getValues();
  var gradeCount = 0;
  for (var g = 1; g < gRows.length; g++) {
    if (String(gRows[g][1] || '').toUpperCase() === classId) gradeCount++;
  }

  var teacherSheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var tRows = teacherSheet.getDataRange().getValues();
  var admins = [];
  var liveAdminRole = session.adminRole || 'OWNER';
  for (var t = 1; t < tRows.length; t++) {
    var tr2 = tRows[t];
    if (String(tr2[0] || '').toUpperCase() !== classId) continue;
    var tRole = String(tr2[9] || '').trim().toUpperCase() === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : 'OWNER';
    var tUser = String(tr2[1] || '').toLowerCase();
    if (tUser === session.username) liveAdminRole = tRole;
    var tLock = tr2[7] ? new Date(tr2[7]).getTime() : 0;
    admins.push({
      classId: classId,
      username: tUser,
      displayName: String(tr2[2] || ''),
      adminRole: tRole,
      mustChangePassword: tr2[5] === true || String(tr2[5]).toUpperCase() === 'TRUE',
      failedAttempts: Number(tr2[6] || 0),
      isLocked: !!(tLock && tLock > nowMs),
      lockedUntil: String(tr2[7] || ''),
      updatedAt: String(tr2[8] || '')
    });
  }

  var classMetaMap = getClassMetaMap_();
  var teacherClasses = [];
  for (var tc = 1; tc < tRows.length; tc++) {
    var tcr = tRows[tc];
    if (String(tcr[1] || '').toLowerCase() !== session.username) continue;
    var tCid = String(tcr[0] || '').trim().toUpperCase();
    var cRole = String(tcr[9] || '').trim().toUpperCase() === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : 'OWNER';
    var meta = classMetaMap[tCid] || { className: 'Lớp ' + tCid, createdAt: String(tcr[8] || '') };
    teacherClasses.push({
      classId: tCid,
      className: meta.className,
      schoolYearStart: getSchoolYearStart_(tCid),
      adminRole: cRole,
      studentCount: countClassRows_(SHEETS.STUDENTS, 0, tCid),
      gradeCount: countClassRows_(SHEETS.GRADES, 1, tCid),
      studyPlanCount: countClassRows_(SHEETS.STUDY_PLANS, 1, tCid),
      createdAt: meta.createdAt
    });
  }
  teacherClasses.sort(function(a, b) { return a.classId.localeCompare(b.classId); });
  var activeMeta = classMetaMap[classId] || { className: 'Lớp ' + classId };

  return {
    ok: true,
    teacher: {
      classId: session.classId,
      className: activeMeta.className,
      username: session.username,
      displayName: session.displayName,
      adminRole: liveAdminRole
    },
    classes: teacherClasses,
    admins: admins,
    students: students,
    comments: comments.slice(0, 50),
    tasks: tasks,
    activities: getActivitiesForClass_(classId),
    calendarDocs: getCalendarDocsForClass_(classId),
    studyPlans: getStudyPlansForClass_(classId),
    photos: photos.slice(0, 30),
    gradeCount: gradeCount,
    schoolYearStart: getSchoolYearStart_(classId)
  };
}

/**
 * Giáo viên lưu ngày bắt đầu năm học (tự chia 4 Kỳ × 8 Tuần T2–T6 cho cả lớp).
 */
function setSchoolYearStart(token, startDateIso) {
  var session = requireSession_(token, 'TEACHER');
  var clean = String(startDateIso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return { ok: false, message: 'Ngày bắt đầu năm học chưa hợp lệ (định dạng YYYY-MM-DD).' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.SETTINGS);
    sheet.getRange(1, 1, 1, 3).setValues([['ClassId', 'SchoolYearStart', 'UpdatedAt']]);
  }

  var rows = sheet.getDataRange().getValues();
  var nowIso = new Date().toISOString();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim().toUpperCase() === session.classId) {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[clean, nowIso]]);
      return {
        ok: true,
        schoolYearStart: clean,
        message: 'Đã lưu ngày bắt đầu năm học và tự tính 4 Kỳ × 8 Tuần (Thứ 2 – Thứ 6)!'
      };
    }
  }
  sheet.appendRow([session.classId, clean, nowIso]);
  return {
    ok: true,
    schoolYearStart: clean,
    message: 'Đã lưu ngày bắt đầu năm học và tự tính 4 Kỳ × 8 Tuần (Thứ 2 – Thứ 6)!'
  };
}

/**
 * Lưu điểm hàng loạt từ màn hình xem trước Excel.
 * Ghi đè theo khóa (ClassId + StudentId + Subject + Term), không tạo dòng trùng.
 */
function saveGradesBatch(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var classId = session.classId;
  var term = String((payload && payload.term) || '').trim();
  var records = (payload && payload.records) || [];

  if (!term) {
    return { ok: false, message: 'Vui lòng nhập tên Học kỳ trước khi lưu.' };
  }
  if (!Array.isArray(records) || records.length === 0) {
    return { ok: false, message: 'Không có dòng điểm hợp lệ để lưu.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    // Tải danh sách StudentId hiện có của lớp này và tự đồng bộ học sinh mới từ file điểm
    var studentSheet = getSheetOrThrow_(SHEETS.STUDENTS);
    var sRows = studentSheet.getDataRange().getValues();
    var studentRowMap = {};
    for (var s = 1; s < sRows.length; s++) {
      if (String(sRows[s][0]).toUpperCase() === classId) {
        studentRowMap[String(sRows[s][1]).toLowerCase()] = {
          rowNum: s + 1,
          fullName: String(sRows[s][2] || '')
        };
      }
    }

    var gradeSheet = getSheetOrThrow_(SHEETS.GRADES);
    var existing = gradeSheet.getDataRange().getValues();
    var keyToRow = {};
    for (var g = 1; g < existing.length; g++) {
      keyToRow[String(existing[g][0])] = g + 1;
    }

    var inserted = 0;
    var updated = 0;
    var skippedUnknown = 0;
    var createdStudents = [];
    var nowIso = new Date().toISOString();

    records.forEach(function(rec) {
      var sid = String(rec.studentId || '').trim().toLowerCase();
      var subject = String(rec.subject || '').trim();
      var teacherName = String(rec.teacherName || '').trim();
      var incomingName = String(rec.studentName || '').trim();
      if (!sid || !subject) {
        skippedUnknown++;
        return;
      }

      if (!studentRowMap[sid]) {
        var displayName = incomingName || sid;
        var parsedName = parseStudentName_(displayName);
        var oneTimePin = generateStrongPin_();
        var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
        var hash = hashPassword_(oneTimePin, salt);
        studentSheet.appendRow([
          classId,
          sid,
          displayName,
          parsedName.nickname,
          parsedName.normalizedFull,
          parsedName.normalizedNoNick,
          parsedName.normalizedNick,
          hash,
          salt,
          0,
          '',
          nowIso
        ]);
        studentRowMap[sid] = {
          rowNum: studentSheet.getLastRow(),
          fullName: displayName
        };
        createdStudents.push({
          studentId: sid,
          fullName: displayName,
          oneTimePin: oneTimePin
        });
      } else if (incomingName && incomingName.toLowerCase() !== sid && incomingName !== studentRowMap[sid].fullName) {
        var updName = parseStudentName_(incomingName);
        studentSheet.getRange(studentRowMap[sid].rowNum, 3, 1, 5).setValues([[
          incomingName,
          updName.nickname,
          updName.normalizedFull,
          updName.normalizedNoNick,
          updName.normalizedNick
        ]]);
        studentRowMap[sid].fullName = incomingName;
      }

      var cw1 = sanitizeScoreForSave_(rec.cw1);
      var cw2 = sanitizeScoreForSave_(rec.cw2);
      var cw3 = sanitizeScoreForSave_(rec.cw3);
      var cw4 = sanitizeScoreForSave_(rec.cw4);
      var midTerm = sanitizeScoreForSave_(rec.midTerm);
      var finalScore = sanitizeScoreForSave_(rec.finalScore);

      var recordKey = [classId, sid, normalizeKey_(subject), normalizeKey_(term)].join('|');
      var topicsJson = JSON.stringify(rec.topics || {});
      var rowData = [
        recordKey, classId, sid, subject, teacherName, term,
        cw1, cw2, cw3, cw4, midTerm, finalScore, nowIso, topicsJson
      ];

      if (keyToRow[recordKey]) {
        gradeSheet.getRange(keyToRow[recordKey], 1, 1, rowData.length).setValues([rowData]);
        updated++;
      } else {
        gradeSheet.appendRow(rowData);
        keyToRow[recordKey] = gradeSheet.getLastRow();
        inserted++;
      }
    });

    var notifSubjects = {};
    records.forEach(function(rec) {
      var sid = String((rec && rec.studentId) || '').trim().toLowerCase();
      if (!sid) return;
      if (!notifSubjects[sid]) notifSubjects[sid] = [];
      var subj = String(rec.subject || '').trim();
      if (subj && notifSubjects[sid].indexOf(subj) === -1) notifSubjects[sid].push(subj);
    });
    Object.keys(notifSubjects).forEach(function(sid) {
      pushNotificationsForClass_(session.classId, [sid], {
        category: 'grade',
        title: 'Cập nhật điểm ' + term,
        body: session.displayName + ' vừa cập nhật điểm môn ' + notifSubjects[sid].join(', ') + ' cho bé.',
        targetTab: 'grades'
      });
    });

    return {
      ok: true,
      inserted: inserted,
      updated: updated,
      skippedUnknown: skippedUnknown,
      syncedStudentsCount: createdStudents.length,
      createdStudents: createdStudents,
      message: 'Đã lưu điểm học kỳ "' + term + '": thêm mới ' + inserted + ', cập nhật đè ' + updated + (createdStudents.length ? ' (đã tự đồng bộ ' + createdStudents.length + ' học sinh mới vào danh sách lớp & mục Nhận xét)' : '') + '.'
    };
  } finally {
    lock.releaseLock();
  }
}

function addComment(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var content = String((payload && payload.content) || '').trim();
  var targetType = (payload && payload.targetType === 'ALL') ? 'ALL' : 'SELECTED';
  var studentIds = Array.isArray(payload && payload.studentIds) ? payload.studentIds : [];

  if (!content) {
    return { ok: false, message: 'Vui lòng nhập nội dung nhận xét.' };
  }
  if (targetType === 'SELECTED' && studentIds.length === 0) {
    return { ok: false, message: 'Vui lòng chọn ít nhất một bé hoặc chọn gửi Cả lớp.' };
  }

  var normalizedIds = studentIds.map(function(id) { return String(id).trim().toLowerCase(); });
  var commentId = 'CMT_' + Utilities.getUuid().slice(0, 8);
  var nowIso = new Date().toISOString();

  var sheet = getSheetOrThrow_(SHEETS.COMMENTS);
  sheet.appendRow([
    commentId,
    session.classId,
    targetType,
    JSON.stringify(targetType === 'ALL' ? [] : normalizedIds),
    content,
    session.displayName,
    nowIso
  ]);

  pushNotificationsForClass_(session.classId, targetType === 'ALL' ? 'ALL' : normalizedIds, {
    category: 'comment',
    title: targetType === 'ALL' ? ('Nhận xét chung mới cho lớp ' + session.classId) : ('Nhận xét mới từ ' + session.displayName),
    body: content.length > 110 ? (content.slice(0, 107) + '...') : content,
    targetTab: 'comments'
  });

  return {
    ok: true,
    comment: {
      id: commentId,
      targetType: targetType,
      studentIds: targetType === 'ALL' ? [] : normalizedIds,
      content: content,
      authorName: session.displayName,
      createdAt: nowIso
    }
  };
}

function addCommentsBatch(token, items) {
  var session = requireSession_(token, 'TEACHER');
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, message: 'Không có dòng nhận xét hợp lệ để gửi.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var stuSheet = getSheetOrThrow_(SHEETS.STUDENTS);
    var stuRows = stuSheet.getDataRange().getValues();
    var validSids = {};
    for (var i = 1; i < stuRows.length; i++) {
      if (String(stuRows[i][0] || '').trim().toUpperCase() === session.classId) {
        validSids[String(stuRows[i][1] || '').trim().toLowerCase()] = true;
      }
    }

    var nowIso = new Date().toISOString();
    var todayIso = nowIso.slice(0, 10);
    var nowTime = nowIso.slice(11);
    var rowsToAppend = [];
    var skippedUnknown = 0;

    items.forEach(function(item) {
      var sid = String((item && item.studentId) || '').trim().toLowerCase();
      var content = String((item && item.content) || '').trim();
      if (!content) return;
      if (!validSids[sid]) {
        skippedUnknown++;
        return;
      }
      var rawDate = String((item && item.commentDate) || '').trim();
      var cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayIso;
      var createdAt = cleanDate === todayIso ? nowIso : (cleanDate + 'T' + nowTime);
      rowsToAppend.push([
        'CMT_' + Utilities.getUuid().slice(0, 8),
        session.classId,
        'SELECTED',
        JSON.stringify([sid]),
        content,
        session.displayName,
        createdAt
      ]);
    });

    if (rowsToAppend.length === 0) {
      return { ok: false, message: 'Không tìm thấy học sinh hợp lệ nào trong lớp để lưu nhận xét.' };
    }

    var cmtSheet = getSheetOrThrow_(SHEETS.COMMENTS);
    var startRow = cmtSheet.getLastRow() + 1;
    cmtSheet.getRange(startRow, 1, rowsToAppend.length, 7).setValues(rowsToAppend);

    return {
      ok: true,
      savedCount: rowsToAppend.length,
      skippedUnknown: skippedUnknown,
      message: 'Đã gửi đồng loạt ' + rowsToAppend.length + ' nhận xét riêng cho từng bé' +
        (skippedUnknown ? ' (bỏ qua ' + skippedUnknown + ' dòng chưa có tài khoản)' : '') + '! 💌'
    };
  } finally {
    lock.releaseLock();
  }
}

function createTask(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var title = String((payload && payload.title) || '').trim();
  var description = String((payload && payload.description) || '').trim();
  var dueDate = String((payload && payload.dueDate) || '').trim();
  var noteColor = String((payload && payload.noteColor) || 'pink');

  if (!title || !dueDate) {
    return { ok: false, message: 'Vui lòng nhập tiêu đề và hạn nộp cho nhiệm vụ.' };
  }

  var taskId = 'TSK_' + Utilities.getUuid().slice(0, 8);
  var nowIso = new Date().toISOString();
  var sheet = getSheetOrThrow_(SHEETS.TASKS);
  sheet.appendRow([taskId, session.classId, title, description, dueDate, noteColor, session.displayName, nowIso]);
  pushNotificationsForClass_(session.classId, 'ALL', {
    category: 'task',
    title: 'Nhiệm vụ tuần mới: ' + title,
    body: 'Hạn nộp ' + dueDate + (description ? (' · ' + description.slice(0, 90)) : ''),
    targetTab: 'tasks'
  });

  return {
    ok: true,
    task: {
      id: taskId,
      title: title,
      description: description,
      dueDate: dueDate,
      noteColor: noteColor,
      authorName: session.displayName,
      createdAt: nowIso
    }
  };
}

function deleteTask(token, taskId) {
  var session = requireSession_(token, 'TEACHER');
  var sheet = getSheetOrThrow_(SHEETS.TASKS);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(taskId) && String(rows[i][1]).toUpperCase() === session.classId) {
      sheet.deleteRow(i + 1);
      return { ok: true };
    }
  }
  return { ok: false, message: 'Không tìm thấy nhiệm vụ cần xóa.' };
}

function createActivity(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var title = String((payload && payload.title) || '').trim();
  var eventDate = String((payload && payload.eventDate) || '').trim();
  var timeLabel = String((payload && payload.timeLabel) || '').trim() || 'Cả ngày';
  var category = String((payload && payload.category) || 'hoc_tap').trim();
  var location = String((payload && payload.location) || '').trim() || ('Lớp ' + session.classId);
  var note = String((payload && payload.note) || '').trim();
  var isDeadline = !!(payload && payload.isDeadline);

  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return { ok: false, message: 'Vui lòng nhập tên hoạt động và chọn ngày diễn ra hợp lệ.' };
  }

  var allowed = { hoc_tap: true, kiem_tra: true, ngoai_khoa: true, su_kien: true };
  if (!allowed[category]) category = 'hoc_tap';

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.ACTIVITIES);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.ACTIVITIES);
    sheet.getRange(1, 1, 1, 11).setValues([
      ['ActivityId', 'ClassId', 'Title', 'EventDate', 'TimeLabel', 'Category', 'Location', 'Note', 'IsDeadline', 'AuthorName', 'CreatedAt']
    ]);
  }

  var activityId = 'ACT_' + Utilities.getUuid().slice(0, 8);
  var nowIso = new Date().toISOString();
  sheet.appendRow([
    activityId, session.classId, title, eventDate, timeLabel, category, location, note, isDeadline, session.displayName, nowIso
  ]);

  return {
    ok: true,
    activity: {
      id: activityId,
      title: title,
      eventDate: eventDate,
      timeLabel: timeLabel,
      category: category,
      location: location,
      note: note,
      isDeadline: isDeadline,
      authorName: session.displayName,
      createdAt: nowIso
    }
  };
}

function deleteActivity(token, activityId) {
  var session = requireSession_(token, 'TEACHER');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.ACTIVITIES);
  if (!sheet) return { ok: false, message: 'Không tìm thấy lịch hoạt động cần xóa.' };
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(activityId) && String(rows[i][1]).toUpperCase() === session.classId) {
      sheet.deleteRow(i + 1);
      return { ok: true };
    }
  }
  return { ok: false, message: 'Không tìm thấy lịch hoạt động cần xóa.' };
}

function uploadPhotosBatch(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var caption = String((payload && payload.caption) || '').trim();
  var taggedIds = Array.isArray(payload && payload.taggedStudentIds) ? payload.taggedStudentIds : [];
  var images = Array.isArray(payload && payload.images) ? payload.images : [];

  if (taggedIds.length === 0) {
    return { ok: false, message: 'Vui lòng gắn thẻ ít nhất một bé có trong ảnh.' };
  }
  if (images.length === 0) {
    return { ok: false, message: 'Vui lòng chọn ít nhất một ảnh để tải lên.' };
  }

  var normalizedTags = taggedIds.map(function(id) { return String(id).trim().toLowerCase(); });
  var folder = findOrCreatePrivatePhotoFolder_(session.classId);
  var sheet = getSheetOrThrow_(SHEETS.PHOTOS);
  var created = [];

  images.forEach(function(img, idx) {
    var base64Data = String(img.base64 || '');
    if (!base64Data || base64Data.length > APP_CONFIG.MAX_PHOTO_BASE64_CHARS) {
      throw new Error('Ảnh thứ ' + (idx + 1) + ' vượt quá kích thước cho phép.');
    }
    var cleanB64 = base64Data.indexOf(',') !== -1 ? base64Data.split(',')[1] : base64Data;
    var bytes = Utilities.base64Decode(cleanB64);
    var fileName = session.classId + '_' + Date.now() + '_' + idx + '.jpg';
    var blob = Utilities.newBlob(bytes, 'image/jpeg', fileName);
    var file = folder.createFile(blob);
    // Đảm bảo tệp luôn ở chế độ riêng tư tuyệt đối
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

    var photoId = 'PHT_' + Utilities.getUuid().slice(0, 8);
    var nowIso = new Date().toISOString();
    sheet.appendRow([
      photoId,
      session.classId,
      file.getId(),
      caption || 'Khoảnh khắc lớp ' + session.classId,
      JSON.stringify(normalizedTags),
      session.displayName,
      nowIso
    ]);

    created.push({
      id: photoId,
      caption: caption || 'Khoảnh khắc lớp ' + session.classId,
      taggedStudentIds: normalizedTags,
      authorName: session.displayName,
      createdAt: nowIso
    });
  });

  return { ok: true, photos: created };
}

/**
 * Giáo viên tải lên tệp Lịch hoạt động Trường hoặc Lớp (PDF / PNG / JPG / WEBP) vào Drive riêng tư.
 */
function uploadCalendarDocument(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var scope = String((payload && payload.scope) || 'SCHOOL') === 'CLASS' ? 'CLASS' : 'SCHOOL';
  var title = String((payload && payload.title) || '').trim();
  var academicYear = String((payload && payload.academicYear) || '2026-2027').trim();
  var note = String((payload && payload.note) || '').trim();
  var fileName = String((payload && payload.fileName) || '').trim();
  var mimeType = String((payload && payload.mimeType) || '').trim().toLowerCase();
  var dataUrl = String((payload && payload.dataUrl) || '').trim();

  if (!title) return { ok: false, message: 'Vui lòng nhập tiêu đề lịch hoạt động.' };
  if (!fileName || !dataUrl) return { ok: false, message: 'Vui lòng chọn tệp PDF hoặc ảnh lịch.' };
  if (dataUrl.length > APP_CONFIG.MAX_CALENDAR_BASE64_CHARS) {
    return { ok: false, message: 'Tệp lịch vượt quá giới hạn 8MB.' };
  }

  var allowedMimes = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
  if (allowedMimes.indexOf(mimeType) === -1) {
    if (/\.pdf$/i.test(fileName)) mimeType = 'application/pdf';
    else if (/\.png$/i.test(fileName)) mimeType = 'image/png';
    else if (/\.jpe?g$/i.test(fileName)) mimeType = 'image/jpeg';
    else if (/\.webp$/i.test(fileName)) mimeType = 'image/webp';
    else return { ok: false, message: 'Chỉ hỗ trợ tệp PDF hoặc ảnh PNG/JPG/WEBP.' };
  }

  var cleanB64 = dataUrl.indexOf(',') !== -1 ? dataUrl.split(',')[1] : dataUrl;
  var bytes = Utilities.base64Decode(cleanB64);
  var folder = findOrCreatePrivatePhotoFolder_(session.classId);
  var blob = Utilities.newBlob(bytes, mimeType, session.classId + '_' + Date.now() + '_' + fileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.CALENDAR_DOCS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.CALENDAR_DOCS);
    sheet.getRange(1, 1, 1, 12).setValues([[
      'DocId', 'ClassId', 'Scope', 'Title', 'AcademicYear', 'Note',
      'FileName', 'MimeType', 'DriveFileId', 'FileSizeBytes', 'AuthorName', 'CreatedAt'
    ]]);
  }

  var docId = 'CAL_' + Utilities.getUuid().slice(0, 8);
  var nowIso = new Date().toISOString();
  sheet.appendRow([
    docId,
    session.classId,
    scope,
    title,
    academicYear,
    note,
    fileName,
    mimeType,
    file.getId(),
    bytes.length,
    session.displayName,
    nowIso
  ]);

  return {
    ok: true,
    document: {
      id: docId,
      scope: scope,
      title: title,
      academicYear: academicYear,
      note: note,
      fileName: fileName,
      mimeType: mimeType,
      fileSizeBytes: bytes.length,
      authorName: session.displayName,
      createdAt: nowIso
    },
    message: 'Đã đăng lịch "' + title + '" lên sổ liên lạc thành công!'
  };
}

/**
 * Giáo viên xóa tài liệu lịch trường/lớp.
 */
function deleteCalendarDocument(token, docId) {
  var session = requireSession_(token, 'TEACHER');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.CALENDAR_DOCS);
  if (!sheet) return { ok: false, message: 'Không tìm thấy tài liệu lịch.' };

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(docId) && String(rows[i][1]).toUpperCase() === session.classId) {
      try {
        if (rows[i][8]) DriveApp.getFileById(String(rows[i][8])).setTrashed(true);
      } catch (e) {}
      sheet.deleteRow(i + 1);
      return { ok: true, message: 'Đã xóa tài liệu lịch.' };
    }
  }
  return { ok: false, message: 'Không tìm thấy tài liệu lịch cần xóa.' };
}

/**
 * Giáo viên nạp đồng loạt nhiều mốc hoạt động vào lịch lớp (tự bỏ qua trùng lặp).
 */
function addActivitiesBatch(token, items) {
  var session = requireSession_(token, 'TEACHER');
  if (!items || !items.length) return { ok: false, message: 'Không có mốc hoạt động nào để nạp.' };

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.ACTIVITIES);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.ACTIVITIES);
    sheet.getRange(1, 1, 1, 11).setValues([[
      'ActivityId', 'ClassId', 'Title', 'EventDate', 'TimeLabel',
      'Category', 'Location', 'Note', 'IsDeadline', 'AuthorName', 'CreatedAt'
    ]]);
  }

  var existing = {};
  var rows = sheet.getDataRange().getValues();
  for (var r = 1; r < rows.length; r++) {
    if (String(rows[r][1] || '').toUpperCase() !== session.classId) continue;
    existing[String(rows[r][3] || '') + '|' + normalizeText_(rows[r][2] || '')] = true;
  }

  var inserted = 0;
  var nowIso = new Date().toISOString();
  items.forEach(function(item) {
    var title = String((item && item.title) || '').trim();
    var eventDate = String((item && item.eventDate) || '').trim();
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return;
    var key = eventDate + '|' + normalizeText_(title);
    if (existing[key]) return;
    existing[key] = true;
    sheet.appendRow([
      'ACT_' + Utilities.getUuid().slice(0, 8),
      session.classId,
      title,
      eventDate,
      String((item && item.timeLabel) || 'Cả ngày'),
      String((item && item.category) || 'su_kien'),
      String((item && item.location) || ('Lớp ' + session.classId)),
      String((item && item.note) || ''),
      !!(item && item.isDeadline),
      session.displayName,
      nowIso
    ]);
    inserted++;
  });

  return { ok: true, inserted: inserted, message: 'Đã nạp ' + inserted + ' mốc hoạt động vào lịch lớp!' };
}

/**
 * Giáo viên lưu hoặc cập nhật Kế hoạch học tập tuần (sau khi quét Excel/PDF/Ảnh).
 */
function saveWeeklyStudyPlan(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var title = String((payload && payload.title) || '').trim();
  var days = (payload && payload.days) || [];
  if (!title || !Array.isArray(days) || days.length === 0) {
    return { ok: false, message: 'Vui lòng nhập tiêu đề và nội dung kế hoạch học tập tuần.' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.STUDY_PLANS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.STUDY_PLANS);
    sheet.getRange(1, 1, 1, 14).setValues([[
      'PlanId', 'ClassId', 'Title', 'Subtitle', 'TermNumber', 'WeekNumber',
      'DateRangeLabel', 'HolidayBanner', 'SourceType', 'SourceFileName',
      'DaysJson', 'AuthorName', 'CreatedAt', 'UpdatedAt'
    ]]);
  }

  var nowIso = new Date().toISOString();
  var planId = String((payload && payload.id) || '').trim() || ('WSP_' + Utilities.getUuid().slice(0, 8));
  var rowData = [
    planId,
    session.classId,
    title,
    String((payload && payload.subtitle) || ''),
    Number((payload && payload.termNumber) || 1),
    Number((payload && payload.weekNumber) || 1),
    String((payload && payload.dateRangeLabel) || ''),
    String((payload && payload.holidayBanner) || ''),
    String((payload && payload.sourceType) || 'manual'),
    String((payload && payload.sourceFileName) || 'KeHoachTuan'),
    JSON.stringify(days),
    session.displayName,
    nowIso,
    nowIso
  ];

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === planId && String(rows[i][1]).toUpperCase() === session.classId) {
      rowData[12] = String(rows[i][12] || nowIso);
      sheet.getRange(i + 1, 1, 1, 14).setValues([rowData]);
      return { ok: true, id: planId, message: 'Đã cập nhật kế hoạch học tập tuần!' };
    }
  }

  sheet.appendRow(rowData);
  return { ok: true, id: planId, message: 'Đã đăng kế hoạch học tập tuần lên sổ liên lạc!' };
}

/**
 * Giáo viên cập nhật ghi chú nhỏ & hình ảnh minh họa cho một ngày trong kế hoạch tuần.
 */
function updateStudyPlanDayEnrichment(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var planId = String((payload && payload.planId) || '').trim();
  var dayOfWeek = Number((payload && payload.dayOfWeek) || 0);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.STUDY_PLANS);
  if (!sheet) return { ok: false, message: 'Không tìm thấy kế hoạch học tập tuần.' };

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === planId && String(rows[i][1]).toUpperCase() === session.classId) {
      var days = [];
      try {
        days = JSON.parse(String(rows[i][10] || '[]'));
      } catch (e) {
        days = [];
      }
      var updated = false;
      for (var d = 0; d < days.length; d++) {
        if (Number(days[d].dayOfWeek) === dayOfWeek) {
          days[d].teacherNote = String((payload && payload.teacherNote) || '').trim();
          days[d].illustrations = Array.isArray(payload && payload.illustrations) ? payload.illustrations : [];
          updated = true;
          break;
        }
      }
      if (!updated) return { ok: false, message: 'Không tìm thấy ngày học cần cập nhật.' };
      var nowIso = new Date().toISOString();
      sheet.getRange(i + 1, 11, 1, 1).setValues([[JSON.stringify(days)]]);
      sheet.getRange(i + 1, 14, 1, 1).setValues([[nowIso]]);
      return { ok: true, message: 'Đã cập nhật ghi chú & ảnh minh họa bài học!' };
    }
  }
  return { ok: false, message: 'Không tìm thấy kế hoạch học tập tuần.' };
}

/**
 * Giáo viên xóa một Kế hoạch học tập tuần.
 */
function deleteWeeklyStudyPlan(token, planId) {
  var session = requireSession_(token, 'TEACHER');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.STUDY_PLANS);
  if (!sheet) return { ok: false, message: 'Không tìm thấy kế hoạch học tập tuần.' };

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(planId) && String(rows[i][1]).toUpperCase() === session.classId) {
      sheet.deleteRow(i + 1);
      return { ok: true, message: 'Đã xóa kế hoạch học tập tuần.' };
    }
  }
  return { ok: false, message: 'Không tìm thấy kế hoạch học tập tuần cần xóa.' };
}

/**
 * Đặt lại Password cho 1 học sinh + mở khóa ngay lập tức.
 * Trả về Password MỘT LẦN DUY NHẤT.
 */
function resetStudentPassword(token, studentIdInput, customPinInput) {
  var session = requireSession_(token, 'TEACHER');
  var studentId = String(studentIdInput || '').trim().toLowerCase();
  var customPin = String(customPinInput || '').trim();

  var newPin = '';
  if (customPin) {
    var check = validatePin_(customPin);
    if (!check.ok) return { ok: false, message: check.message };
    newPin = customPin;
  } else {
    newPin = generateStrongPin_();
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheetOrThrow_(SHEETS.STUDENTS);
    var rows = sheet.getDataRange().getValues();
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toUpperCase() === session.classId && String(rows[i][1]).toLowerCase() === studentId) {
        var salt = generateSalt_();
        var hash = hashPassword_(newPin, salt);
        // Cập nhật PasswordHash, Salt, đồng thời reset FailedAttempts = 0, LockedUntil = '' (mở khóa ngay)
        sheet.getRange(i + 1, 8, 1, 5).setValues([[hash, salt, 0, '', new Date().toISOString()]]);
        return {
          ok: true,
          studentId: studentId,
          fullName: String(rows[i][2]),
          oneTimePin: newPin
        };
      }
    }
    return { ok: false, message: 'Không tìm thấy học sinh trong lớp này.' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Tạo lại Password mới cho CẢ LỚP (yêu cầu xác nhận từ giao diện).
 */
function bulkResetClassPasswords(token, confirmPhrase) {
  var session = requireSession_(token, 'TEACHER');
  if (String(confirmPhrase || '').trim().toUpperCase() !== 'XAC NHAN') {
    return { ok: false, message: 'Cần xác nhận trước khi đặt lại Password cho cả lớp.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheetOrThrow_(SHEETS.STUDENTS);
    var rows = sheet.getDataRange().getValues();
    var results = [];
    var nowIso = new Date().toISOString();

    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toUpperCase() !== session.classId) continue;
      var newPin = generateStrongPin_();
      var salt = generateSalt_();
      var hash = hashPassword_(newPin, salt);
      sheet.getRange(i + 1, 8, 1, 5).setValues([[hash, salt, 0, '', nowIso]]);
      results.push({
        studentId: String(rows[i][1]),
        fullName: String(rows[i][2]),
        oneTimePin: newPin
      });
    }

    return { ok: true, results: results };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xóa 1 nhận xét khỏi Google Sheets.
 */
function deleteComment(token, commentId) {
  var session = requireSession_(token, 'TEACHER');
  var sheet = getSheetOrThrow_(SHEETS.COMMENTS);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(commentId) && String(rows[i][1]).toUpperCase() === session.classId) {
      sheet.deleteRow(i + 1);
      return { ok: true, message: 'Đã xóa nhận xét khỏi sổ liên lạc.' };
    }
  }
  return { ok: false, message: 'Không tìm thấy nhận xét cần xóa.' };
}

/**
 * Xóa 1 dòng điểm khỏi Google Sheets.
 */
function deleteGradeRecord(token, recordKey) {
  var session = requireSession_(token, 'TEACHER');
  var sheet = getSheetOrThrow_(SHEETS.GRADES);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(recordKey) && String(rows[i][1]).toUpperCase() === session.classId) {
      sheet.deleteRow(i + 1);
      return { ok: true, message: 'Đã xóa dòng điểm đã chọn.' };
    }
  }
  return { ok: false, message: 'Không tìm thấy dòng điểm cần xóa.' };
}

/**
 * Xóa 1 ảnh lớp học khỏi Sheets và đưa tệp Drive vào thùng rác.
 */
function deletePhoto(token, photoId) {
  var session = requireSession_(token, 'TEACHER');
  var sheet = getSheetOrThrow_(SHEETS.PHOTOS);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(photoId) && String(rows[i][1]).toUpperCase() === session.classId) {
      try {
        if (rows[i][2]) DriveApp.getFileById(String(rows[i][2])).setTrashed(true);
      } catch (e) {}
      sheet.deleteRow(i + 1);
      return { ok: true, message: 'Đã xóa ảnh khỏi thư viện lớp.' };
    }
  }
  return { ok: false, message: 'Không tìm thấy ảnh cần xóa.' };
}

/**
 * Xóa 1 tiết học lẻ trong Kế hoạch học tập tuần.
 */
function deleteStudyPlanLesson(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var planId = String((payload && payload.planId) || '').trim();
  var dayOfWeek = Number((payload && payload.dayOfWeek) || 0);
  var lessonId = String((payload && payload.lessonId) || '').trim();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.STUDY_PLANS);
  if (!sheet) return { ok: false, message: 'Không tìm thấy kế hoạch học tập tuần.' };

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === planId && String(rows[i][1]).toUpperCase() === session.classId) {
      var days = [];
      try { days = JSON.parse(String(rows[i][10] || '[]')); } catch (e) { days = []; }
      var removed = false;
      for (var d = 0; d < days.length; d++) {
        if (Number(days[d].dayOfWeek) === dayOfWeek && Array.isArray(days[d].lessons)) {
          var beforeLen = days[d].lessons.length;
          days[d].lessons = days[d].lessons.filter(function(l) { return String(l.id) !== lessonId; });
          if (days[d].lessons.length < beforeLen) removed = true;
          break;
        }
      }
      if (!removed) return { ok: false, message: 'Không tìm thấy tiết học cần xóa.' };
      sheet.getRange(i + 1, 11, 1, 1).setValues([[JSON.stringify(days)]]);
      sheet.getRange(i + 1, 14, 1, 1).setValues([[new Date().toISOString()]]);
      return { ok: true, message: 'Đã xóa tiết học khỏi kế hoạch tuần.' };
    }
  }
  return { ok: false, message: 'Không tìm thấy kế hoạch học tập tuần.' };
}

/**
 * [CHỈ OWNER] Xóa 1 học sinh khỏi lớp (kèm điểm số riêng của bé).
 */
function deleteStudent(token, studentIdInput) {
  var session = requireOwnerSession_(token);
  var sid = String(studentIdInput || '').trim().toLowerCase();
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var delStu = deleteClassRows_(SHEETS.STUDENTS, 0, session.classId, {
      predicate: function(row) { return String(row[1] || '').trim().toLowerCase() === sid; }
    });
    if (delStu === 0) return { ok: false, message: 'Không tìm thấy học sinh cần xóa.' };
    deleteClassRows_(SHEETS.GRADES, 1, session.classId, {
      predicate: function(row) { return String(row[2] || '').trim().toLowerCase() === sid; }
    });
    return { ok: true, message: 'Đã xóa học sinh và bảng điểm của bé khỏi lớp ' + session.classId + '.' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * [CHỈ OWNER] Tạo tài khoản quản trị mới (Owner hoặc Giáo viên quản trị).
 */
function createAdminAccount(token, payload) {
  var session = requireOwnerSession_(token);
  var username = String((payload && payload.username) || '').trim().replace(/\s+/g, ' ').toLowerCase();
  var displayName = String((payload && payload.displayName) || '').trim();
  var rawRole = String((payload && payload.adminRole) || '').trim().toUpperCase();
  var adminRole = rawRole === 'OWNER' ? 'OWNER' : rawRole === 'TEACHER' ? 'TEACHER' : 'TEACHER_ADMIN';
  var rawPass = String((payload && payload.tempPassword) || '').trim();

  if (!/^[a-z0-9][a-z0-9._\-\s]{1,34}[a-z0-9]$/.test(username)) {
    return { ok: false, message: 'Tên đăng nhập dài 3–36 ký tự, chỉ gồm chữ thường không dấu, số, khoảng trắng và dấu chấm/gạch.' };
  }
  if (!displayName) return { ok: false, message: 'Vui lòng nhập tên hiển thị.' };
  if (rawPass && rawPass.length < 6) return { ok: false, message: 'Mật khẩu khởi tạo cần ít nhất 6 ký tự.' };

  var sheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var existingU = String(rows[i][1] || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (String(rows[i][0]).toUpperCase() === session.classId && (existingU === username || existingU.replace(/\s+/g, '') === username.replace(/\s+/g, ''))) {
      return { ok: false, message: 'Tên đăng nhập "' + username + '" đã tồn tại trong lớp.' };
    }
  }

  var oneTimePassword = rawPass || generateTempTeacherPassword_();
  var salt = generateSalt_();
  var hash = hashPassword_(oneTimePassword, salt);
  var nowIso = new Date().toISOString();
  sheet.appendRow([session.classId, username, displayName, hash, salt, false, 0, '', nowIso, adminRole]);

  var roleLabel = adminRole === 'OWNER' ? 'Owner' : adminRole === 'TEACHER' ? 'Giáo viên' : 'admin';
  return {
    ok: true,
    oneTimePassword: oneTimePassword,
    message: 'Đã tạo tài khoản ' + roleLabel + ' "' + displayName + '".'
  };
}

/**
 * [CHỈ OWNER] Phân quyền lại tài khoản quản trị giữa OWNER, TEACHER_ADMIN (admin) và TEACHER (Giáo viên).
 */
function updateAdminRole(token, payload) {
  var session = requireOwnerSession_(token);
  var targetUsername = String((payload && payload.username) || '').trim().replace(/\s+/g, ' ').toLowerCase();
  var rawNext = String((payload && payload.adminRole) || '').trim().toUpperCase();
  var nextRole = rawNext === 'OWNER' ? 'OWNER' : rawNext === 'TEACHER' ? 'TEACHER' : 'TEACHER_ADMIN';

  var sheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var rows = sheet.getDataRange().getValues();
  var ownerCount = 0;
  var targetIdx = -1;
  var currentRole = 'OWNER';

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).toUpperCase() !== session.classId) continue;
    var rawCellRole = String(rows[i][9] || '').trim().toUpperCase();
    var role = rawCellRole === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : rawCellRole === 'TEACHER' ? 'TEACHER' : 'OWNER';
    if (role === 'OWNER') ownerCount++;
    if (String(rows[i][1]).trim().replace(/\s+/g, ' ').toLowerCase() === targetUsername) {
      targetIdx = i;
      currentRole = role;
    }
  }
  if (targetIdx < 0) return { ok: false, message: 'Không tìm thấy tài khoản quản trị.' };
  if (currentRole === 'OWNER' && nextRole !== 'OWNER' && ownerCount <= 1) {
    return { ok: false, message: 'Lớp phải có ít nhất 1 tài khoản Owner.' };
  }
  sheet.getRange(targetIdx + 1, 10, 1, 1).setValues([[nextRole]]);
  sheet.getRange(targetIdx + 1, 9, 1, 1).setValues([[new Date().toISOString()]]);
  return { ok: true, message: 'Đã cập nhật phân quyền tài khoản thành ' + nextRole + '.' };
}

/**
 * [CHỈ OWNER] Xóa tài khoản quản trị không còn sử dụng.
 */
function deleteAdminAccount(token, usernameInput) {
  var session = requireOwnerSession_(token);
  var targetUsername = String(usernameInput || '').trim().toLowerCase();
  if (targetUsername === session.username) {
    return { ok: false, message: 'Không thể tự xóa tài khoản Owner đang đăng nhập.' };
  }
  var sheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var rows = sheet.getDataRange().getValues();
  var ownerCount = 0;
  var targetIdx = -1;
  var targetRole = 'TEACHER_ADMIN';
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).toUpperCase() !== session.classId) continue;
    var role = String(rows[i][9] || '').trim().toUpperCase() === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : 'OWNER';
    if (role === 'OWNER') ownerCount++;
    if (String(rows[i][1]).toLowerCase() === targetUsername) {
      targetIdx = i;
      targetRole = role;
    }
  }
  if (targetIdx < 0) return { ok: false, message: 'Không tìm thấy tài khoản quản trị cần xóa.' };
  if (targetRole === 'OWNER' && ownerCount <= 1) {
    return { ok: false, message: 'Không thể xóa tài khoản Owner duy nhất của lớp.' };
  }
  sheet.deleteRow(targetIdx + 1);
  return { ok: true, message: 'Đã xóa tài khoản quản trị "' + targetUsername + '".' };
}

/**
 * [CHỈ OWNER] Xóa & làm mới từng phần dữ liệu của lớp trên Google Sheets (giữ nguyên tài khoản giáo viên).
 */
function resetClassSection(token, section) {
  var session = requireOwnerSession_(token);
  var classId = session.classId;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var deleted = 0;
    if (section === 'grades') {
      deleted = deleteClassRows_(SHEETS.GRADES, 1, classId);
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' bảng điểm môn của lớp ' + classId + '.' };
    }
    if (section === 'studyPlans') {
      deleted = deleteClassRows_(SHEETS.STUDY_PLANS, 1, classId);
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' kế hoạch học tập tuần của lớp ' + classId + '.' };
    }
    if (section === 'comments') {
      deleted = deleteClassRows_(SHEETS.COMMENTS, 1, classId);
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' nhận xét của lớp ' + classId + '.' };
    }
    if (section === 'activities') {
      deleted = deleteClassRows_(SHEETS.ACTIVITIES, 1, classId);
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' sự kiện lịch hoạt động lớp ' + classId + '.' };
    }
    if (section === 'tasks') {
      deleted = deleteClassRows_(SHEETS.TASKS, 1, classId);
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' nhiệm vụ tuần của lớp ' + classId + '.' };
    }
    if (section === 'deadlines') {
      var delTasks = deleteClassRows_(SHEETS.TASKS, 1, classId);
      var delDeadlineActs = deleteClassRows_(SHEETS.ACTIVITIES, 1, classId, {
        predicate: function(row) {
          var isDl = row[8] === true || String(row[8] || '').toUpperCase() === 'TRUE';
          var cat = String(row[5] || '').trim().toLowerCase();
          return isDl || cat === 'kiem_tra';
        }
      });
      deleted = delTasks + delDeadlineActs;
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' mục ghi chú deadline sắp tới của lớp ' + classId + '.' };
    }
    if (section === 'calendarDocs') {
      deleted = deleteClassRows_(SHEETS.CALENDAR_DOCS, 1, classId, { driveFileColIndex: 8 });
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' tài liệu lịch PDF/Ảnh của lớp ' + classId + '.' };
    }
    if (section === 'photos') {
      deleted = deleteClassRows_(SHEETS.PHOTOS, 1, classId, { driveFileColIndex: 2 });
      return { ok: true, section: section, deletedCount: deleted, message: 'Đã xóa sạch ' + deleted + ' ảnh lớp học của lớp ' + classId + '.' };
    }
    if (section === 'students') {
      deleted = deleteClassRows_(SHEETS.STUDENTS, 0, classId);
      var delGrades = deleteClassRows_(SHEETS.GRADES, 1, classId);
      var delPhotos = deleteClassRows_(SHEETS.PHOTOS, 1, classId, { driveFileColIndex: 2 });
      var delSelectedComments = deleteClassRows_(SHEETS.COMMENTS, 1, classId, {
        predicate: function(row) { return String(row[2] || '').toUpperCase() === 'SELECTED'; }
      });
      deleteClassRows_(SHEETS.NOTIFICATIONS, 1, classId);
      return {
        ok: true,
        section: section,
        deletedCount: deleted,
        message: 'Đã xóa danh sách ' + deleted + ' học sinh lớp ' + classId + ' (kèm ' + delGrades + ' bảng điểm, ' + delSelectedComments + ' nhận xét riêng, ' + delPhotos + ' ảnh gắn thẻ).'
      };
    }
    return { ok: false, message: 'Mục dữ liệu cần reset không hợp lệ.' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * [CHỈ OWNER] Reset nội dung (giữ danh sách học sinh) hoặc Xóa tổng toàn bộ dữ liệu cũ của lớp.
 * Bắt buộc xác thực bằng mật khẩu đăng nhập tài khoản Owner.
 */
function resetAllClassData(token, payload) {
  var session = requireOwnerSession_(token);
  var classId = session.classId;
  var mode = (payload && payload.mode === 'all') ? 'all' : 'content_only';
  var rawPassword = String((payload && payload.password) || '');

  var tSheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var tRows = tSheet.getDataRange().getValues();
  var verified = false;
  for (var ti = 1; ti < tRows.length; ti++) {
    if (String(tRows[ti][0]).toUpperCase() === classId && String(tRows[ti][1]).toLowerCase() === session.username) {
      verified = !!rawPassword && verifyPassword_(rawPassword, String(tRows[ti][4] || ''), String(tRows[ti][3] || ''));
      break;
    }
  }
  if (!verified) {
    return {
      ok: false,
      message: 'Mật khẩu xác nhận chưa chính xác. Vui lòng nhập đúng mật khẩu đăng nhập tài khoản Owner của cô.'
    };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var summary = {
      grades: deleteClassRows_(SHEETS.GRADES, 1, classId),
      studyPlans: deleteClassRows_(SHEETS.STUDY_PLANS, 1, classId),
      comments: deleteClassRows_(SHEETS.COMMENTS, 1, classId),
      activities: deleteClassRows_(SHEETS.ACTIVITIES, 1, classId),
      tasks: deleteClassRows_(SHEETS.TASKS, 1, classId),
      calendarDocs: deleteClassRows_(SHEETS.CALENDAR_DOCS, 1, classId, { driveFileColIndex: 8 }),
      photos: deleteClassRows_(SHEETS.PHOTOS, 1, classId, { driveFileColIndex: 2 }),
      students: 0,
      totalDeleted: 0
    };
    deleteClassRows_(SHEETS.NOTIFICATIONS, 1, classId);

    if (mode === 'all') {
      summary.students = deleteClassRows_(SHEETS.STUDENTS, 0, classId);
      deleteClassRows_(SHEETS.SETTINGS, 0, classId);
    }

    summary.totalDeleted =
      summary.grades +
      summary.studyPlans +
      summary.comments +
      summary.activities +
      summary.tasks +
      summary.calendarDocs +
      summary.photos +
      summary.students;

    return {
      ok: true,
      mode: mode,
      deletedSummary: summary,
      message: mode === 'all'
        ? ('Đã xóa tổng toàn bộ ' + summary.totalDeleted + ' bản ghi dữ liệu cũ của lớp ' + classId + ' (bao gồm ' + summary.students + ' học sinh).')
        : ('Đã reset toàn bộ ' + summary.totalDeleted + ' bản ghi nội dung cũ của lớp ' + classId + ' và giữ nguyên danh sách học sinh!')
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * [CHỈ OWNER] Tạo thêm lớp học mới và cấp đầy đủ quyền Owner cho giáo viên hiện tại.
 */
function createClass(token, payload) {
  var session = requireOwnerSession_(token);
  var rawId = String((payload && payload.classId) || '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{1,19}$/.test(rawId)) {
    return {
      ok: false,
      message: 'Mã lớp dài 2–20 ký tự, chỉ gồm chữ cái không dấu, số và dấu gạch/chấm (ví dụ: 5I4, 4A1).'
    };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tSheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var tRows = tSheet.getDataRange().getValues();
  var currentOwnerRow = null;
  for (var i = 1; i < tRows.length; i++) {
    if (String(tRows[i][0]).toUpperCase() === rawId) {
      return { ok: false, message: 'Lớp "' + rawId + '" đã tồn tại trên hệ thống.' };
    }
    if (String(tRows[i][0]).toUpperCase() === session.classId && String(tRows[i][1]).toLowerCase() === session.username) {
      currentOwnerRow = tRows[i];
    }
  }
  if (!currentOwnerRow) {
    return { ok: false, message: 'Không tìm thấy tài khoản giáo viên hiện tại.' };
  }

  var nowIso = new Date().toISOString();
  var cleanName = String((payload && payload.className) || '').trim() || ('Lớp ' + rawId);
  var reqStart = String((payload && payload.schoolYearStart) || '').trim();
  var resolvedStart = /^\d{4}-\d{2}-\d{2}$/.test(reqStart) ? reqStart : getSchoolYearStart_(session.classId);

  var clsSheet = ss.getSheetByName(SHEETS.CLASSES);
  if (!clsSheet) {
    clsSheet = ss.insertSheet(SHEETS.CLASSES);
    clsSheet.getRange(1, 1, 1, 4).setValues([['ClassId', 'ClassName', 'CreatedAt', 'CreatedBy']]);
  }
  clsSheet.appendRow([rawId, cleanName, nowIso, session.username]);

  var setSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (!setSheet) {
    setSheet = ss.insertSheet(SHEETS.SETTINGS);
    setSheet.getRange(1, 1, 1, 3).setValues([['ClassId', 'SchoolYearStart', 'UpdatedAt']]);
  }
  setSheet.appendRow([rawId, resolvedStart, nowIso]);

  tSheet.appendRow([
    rawId,
    String(currentOwnerRow[1]).toLowerCase(),
    String(currentOwnerRow[2]),
    String(currentOwnerRow[3]),
    String(currentOwnerRow[4]),
    false,
    0,
    '',
    nowIso,
    'OWNER'
  ]);

  if (!payload || payload.switchToNewClass !== false) {
    session.classId = rawId;
    session.adminRole = 'OWNER';
    saveSession_(token, session);
  }

  return {
    ok: true,
    classInfo: {
      classId: rawId,
      className: cleanName,
      schoolYearStart: resolvedStart,
      adminRole: 'OWNER',
      studentCount: 0,
      gradeCount: 0,
      studyPlanCount: 0,
      createdAt: nowIso
    },
    message: 'Đã tạo thành công ' + cleanName + ' (' + rawId + ') với đầy đủ quyền quản trị Owner!'
  };
}

/**
 * Chuyển lớp đang quản lý cho giáo viên (kiểm tra chặt quyền sở hữu lớp).
 */
function switchTeacherClass(token, targetClassIdInput) {
  var session = requireSession_(token, 'TEACHER');
  var targetClassId = String(targetClassIdInput || '').trim().toUpperCase();
  var tSheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var tRows = tSheet.getDataRange().getValues();
  for (var i = 1; i < tRows.length; i++) {
    if (String(tRows[i][0]).toUpperCase() === targetClassId && String(tRows[i][1]).toLowerCase() === session.username) {
      var role = String(tRows[i][9] || '').trim().toUpperCase() === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : 'OWNER';
      session.classId = targetClassId;
      session.adminRole = role;
      saveSession_(token, session);
      return { ok: true, classId: targetClassId, adminRole: role, message: 'Đã chuyển sang quản lý lớp ' + targetClassId + '.' };
    }
  }
  return { ok: false, message: 'Tài khoản chưa được cấp quyền truy cập lớp ' + targetClassId + '.' };
}

/**
 * Giáo viên thêm thủ công 1 học sinh vào lớp hiện tại.
 */
function addStudent(token, payload) {
  var session = requireSession_(token, 'TEACHER');
  var fullName = String((payload && payload.fullName) || '').trim();
  if (fullName.length < 2) {
    return { ok: false, message: 'Vui lòng nhập họ tên đầy đủ của học sinh.' };
  }
  var customPin = String((payload && payload.customPin) || '').trim();
  var pin = '';
  if (customPin) {
    var check = validatePin_(customPin);
    if (!check.ok) return { ok: false, message: check.message };
    pin = customPin;
  } else {
    pin = generateStrongPin_();
  }

  var studentSheet = getSheetOrThrow_(SHEETS.STUDENTS);
  var rows = studentSheet.getDataRange().getValues();
  var existing = {};
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).toUpperCase() === session.classId) {
      existing[String(rows[i][1]).toLowerCase()] = true;
    }
  }

  var sid = String((payload && payload.studentId) || '').trim().toLowerCase();
  if (!sid) {
    var base = normalizeText_(fullName.replace(/\([^)]*\)/g, '')).replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'hocsinh';
    var suffix = session.classId.toLowerCase();
    sid = base + '.' + suffix;
    var counter = 2;
    while (existing[sid]) {
      sid = base + counter + '.' + suffix;
      counter++;
    }
  } else if (existing[sid]) {
    return { ok: false, message: 'Mã học sinh "' + sid + '" đã tồn tại trong lớp ' + session.classId + '.' };
  }

  var parsed = parseStudentName_(fullName);
  var salt = generateSalt_();
  var hash = hashPassword_(pin, salt);
  studentSheet.appendRow([
    session.classId,
    sid,
    fullName,
    parsed.nickname,
    parsed.normalizedFull,
    parsed.normalizedNoNick,
    parsed.normalizedNick,
    hash,
    salt,
    0,
    '',
    new Date().toISOString()
  ]);

  return {
    ok: true,
    studentId: sid,
    fullName: fullName,
    oneTimePin: pin,
    message: 'Đã thêm học sinh "' + fullName + '" (' + sid + ') vào lớp ' + session.classId + '!'
  };
}

function getClassMetaMap_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.CLASSES);
  var map = {};
  if (!sheet) return map;
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var cid = String(rows[i][0] || '').trim().toUpperCase();
    if (!cid) continue;
    map[cid] = {
      className: String(rows[i][1] || ('Lớp ' + cid)),
      createdAt: String(rows[i][2] || '')
    };
  }
  return map;
}

function countClassRows_(sheetName, classColIndex, classId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return 0;
  var rows = sheet.getDataRange().getValues();
  var target = String(classId || '').trim().toUpperCase();
  var count = 0;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][classColIndex] || '').trim().toUpperCase() === target) count++;
  }
  return count;
}

function getNotificationsForStudent_(classId, studentId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet) return [];
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[1] || '').toUpperCase() !== classId) continue;
    if (String(r[2] || '').toLowerCase() !== studentId) continue;
    var readAt = String(r[8] || '');
    list.push({
      id: String(r[0] || ''),
      classId: classId,
      studentId: studentId,
      category: String(r[3] || 'comment'),
      title: String(r[4] || ''),
      body: String(r[5] || ''),
      targetTab: String(r[6] || 'home'),
      createdAt: String(r[7] || ''),
      readAt: readAt,
      isRead: !!readAt
    });
  }
  list.sort(function(a, b) { return b.createdAt.localeCompare(a.createdAt); });
  return list;
}

function pushNotificationsForClass_(classId, targetStudentIds, payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.NOTIFICATIONS);
    sheet.getRange(1, 1, 1, 9).setValues([['NotificationId', 'ClassId', 'StudentId', 'Category', 'Title', 'Body', 'TargetTab', 'CreatedAt', 'ReadAt']]);
  }
  var studentSheet = ss.getSheetByName(SHEETS.STUDENTS);
  if (!studentSheet) return;
  var sRows = studentSheet.getDataRange().getValues();
  var classSids = [];
  var validMap = {};
  for (var i = 1; i < sRows.length; i++) {
    if (String(sRows[i][0] || '').toUpperCase() === classId) {
      var sid = String(sRows[i][1] || '').toLowerCase();
      if (sid) {
        classSids.push(sid);
        validMap[sid] = true;
      }
    }
  }
  var recipients = targetStudentIds === 'ALL'
    ? classSids
    : (Array.isArray(targetStudentIds) ? targetStudentIds.filter(function(id) { return !!validMap[String(id).toLowerCase()]; }) : []);
  if (recipients.length === 0) return;
  var nowIso = new Date().toISOString();
  var rows = recipients.map(function(sid) {
    return [
      'NTF_' + Utilities.getUuid().slice(0, 8),
      classId,
      String(sid).toLowerCase(),
      String((payload && payload.category) || 'comment'),
      String((payload && payload.title) || 'Cập nhật mới'),
      String((payload && payload.body) || ''),
      String((payload && payload.targetTab) || 'home'),
      nowIso,
      ''
    ];
  });
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
}

function requireOwnerSession_(token) {
  var session = requireSession_(token, 'TEACHER');
  var sheet = getSheetOrThrow_(SHEETS.TEACHERS);
  var rows = sheet.getDataRange().getValues();
  var liveRole = session.adminRole || 'OWNER';
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).toUpperCase() === session.classId && String(rows[i][1]).toLowerCase() === session.username) {
      liveRole = String(rows[i][9] || '').trim().toUpperCase() === 'TEACHER_ADMIN' ? 'TEACHER_ADMIN' : 'OWNER';
      break;
    }
  }
  if (liveRole !== 'OWNER') {
    throw new Error('Chỉ tài khoản Owner (Chủ sở hữu) mới có quyền thực hiện thao tác này.');
  }
  return session;
}

function deleteClassRows_(sheetName, classColIndex, classId, options) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return 0;
  var rows = sheet.getDataRange().getValues();
  var target = String(classId || '').trim().toUpperCase();
  var driveCol = options && typeof options.driveFileColIndex === 'number' ? options.driveFileColIndex : -1;
  var pred = options && typeof options.predicate === 'function' ? options.predicate : null;
  var deleted = 0;

  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][classColIndex] || '').trim().toUpperCase() !== target) continue;
    if (pred && !pred(rows[i])) continue;
    if (driveCol >= 0 && rows[i][driveCol]) {
      try {
        DriveApp.getFileById(String(rows[i][driveCol])).setTrashed(true);
      } catch (e) {}
    }
    sheet.deleteRow(i + 1);
    deleted++;
  }
  return deleted;
}

// ==================== HÀM NỘI BỘ (KẾT THÚC BẰNG DẤU "_") ====================

function createSession_(data) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  saveSession_(token, data);
  return token;
}

function saveSession_(token, data) {
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify(data), APP_CONFIG.SESSION_TTL_SECONDS);
}

function requireSession_(token, requiredRole, allowMustChangePassword) {
  if (!token) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại nhé.');
  }
  var raw = CacheService.getScriptCache().get('sess_' + String(token));
  if (!raw) {
    throw new Error('Phiên đăng nhập đã hết hạn (quá 6 giờ). Vui lòng đăng nhập lại nhé.');
  }
  var session = JSON.parse(raw);
  if (requiredRole && session.role !== requiredRole) {
    throw new Error('Bạn không có quyền truy cập chức năng này.');
  }
  if (session.role === 'TEACHER') {
    var tSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.TEACHERS);
    var teacherExists = false;
    if (tSheet) {
      var tRows = tSheet.getDataRange().getValues();
      for (var ti = 1; ti < tRows.length; ti++) {
        if (
          String(tRows[ti][0]).toUpperCase() === session.classId &&
          String(tRows[ti][1]).toLowerCase() === session.username
        ) {
          teacherExists = true;
          break;
        }
      }
    }
    if (!teacherExists) {
      CacheService.getScriptCache().remove('sess_' + String(token));
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại nhé.');
    }
  } else if (session.role === 'PARENT') {
    var sSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.STUDENTS);
    var studentExists = false;
    if (sSheet) {
      var sRows = sSheet.getDataRange().getValues();
      for (var si = 1; si < sRows.length; si++) {
        if (
          String(sRows[si][0]).toUpperCase() === session.classId &&
          String(sRows[si][1]).toLowerCase() === session.studentId
        ) {
          studentExists = true;
          break;
        }
      }
    }
    if (!studentExists) {
      CacheService.getScriptCache().remove('sess_' + String(token));
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại nhé.');
    }
  }
  if (session.role === 'TEACHER' && session.mustChangePassword && !allowMustChangePassword) {
    throw new Error('Cô cần đổi mật khẩu lần đầu trước khi sử dụng các chức năng khác.');
  }
  return session;
}

function getSchoolYearStart_(classId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (!sheet) return '2026-09-07';
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim().toUpperCase() === String(classId || '').toUpperCase()) {
      var val = String(rows[i][1] || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    }
  }
  return '2026-09-07';
}

function getActivitiesForClass_(classId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.ACTIVITIES);
  if (!sheet) return [];
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[1] || '').trim().toUpperCase() !== String(classId || '').toUpperCase()) continue;
    list.push({
      id: String(r[0]),
      title: String(r[2] || ''),
      eventDate: String(r[3] || ''),
      timeLabel: String(r[4] || 'Cả ngày'),
      category: String(r[5] || 'hoc_tap'),
      location: String(r[6] || ''),
      note: String(r[7] || ''),
      isDeadline: r[8] === true || String(r[8]).toUpperCase() === 'TRUE',
      authorName: String(r[9] || 'Giáo viên'),
      createdAt: String(r[10] || '')
    });
  }
  list.sort(function(a, b) { return a.eventDate.localeCompare(b.eventDate); });
  return list;
}

function getSheetOrThrow_(name) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) {
    throw new Error('Thiếu bảng dữ liệu "' + name + '". Vui lòng chạy menu Khởi tạo trong Google Sheets.');
  }
  return sheet;
}

function findOrCreatePrivatePhotoFolder_(classId) {
  var rootName = APP_CONFIG.PHOTO_FOLDER_NAME;
  var roots = DriveApp.getFoldersByName(rootName);
  var rootFolder = roots.hasNext() ? roots.next() : DriveApp.createFolder(rootName);
  rootFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

  var subName = 'Lop_' + classId;
  var subs = rootFolder.getFoldersByName(subName);
  var subFolder = subs.hasNext() ? subs.next() : rootFolder.createFolder(subName);
  subFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return subFolder;
}

function normalizeText_(str) {
  return String(str || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKey_(str) {
  return normalizeText_(str).replace(/[^a-z0-9]+/g, '_');
}

function parseStudentName_(fullName) {
  var raw = String(fullName || '').trim();
  var match = raw.match(/\(([^)]+)\)/);
  var nickname = match ? match[1].trim() : '';
  var noNick = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    nickname: nickname,
    normalizedFull: normalizeText_(raw),
    normalizedNoNick: normalizeText_(noNick),
    normalizedNick: nickname ? normalizeText_(nickname) : ''
  };
}

function validatePin_(pin) {
  var str = String(pin || '').trim();
  if (!/^\d{4,8}$/.test(str)) {
    return { ok: false, message: 'Password phải là chữ số từ 4 đến 8 ký tự.' };
  }
  if (isWeakPin_(str)) {
    return { ok: false, message: 'Password quá dễ đoán (như 123456, 111111...). Vui lòng chọn số khác an toàn hơn.' };
  }
  return { ok: true };
}

function isWeakPin_(pin) {
  if (/^(\d)\1+$/.test(pin)) return true; // 111111, 000000
  var asc = '01234567890123456789';
  var desc = '98765432109876543210';
  if (asc.indexOf(pin) !== -1 || desc.indexOf(pin) !== -1) return true; // 123456, 654321
  if (/^(\d{2})\1+$/.test(pin) || /^(\d{3})\1+$/.test(pin)) return true; // 121212, 123123
  if (/^(\d)\1(\d)\2(\d)\3$/.test(pin)) return true; // 112233
  var common = ['1234', '0000', '1111', '2024', '2025', '2026', '2027', '1122', '2580'];
  if (common.indexOf(pin) !== -1) return true;
  return false;
}

function generateStrongPin_() {
  for (var attempt = 0; attempt < 100; attempt++) {
    var digits = '';
    for (var i = 0; i < 6; i++) {
      digits += String(Math.floor(Math.random() * 10));
    }
    if (!isWeakPin_(digits)) return digits;
  }
  return '482915';
}

function generateTempTeacherPassword_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  var out = 'GV';
  for (var i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 24);
}

function hashPassword_(plain, salt) {
  var digest = salt + '|' + plain;
  for (var i = 0; i < APP_CONFIG.HASH_ITERATIONS; i++) {
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digest + '|' + i, Utilities.Charset.UTF_8);
    digest = bytesToHex_(bytes);
  }
  return digest;
}

function verifyPassword_(plain, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  var computed = hashPassword_(plain, salt);
  return constantTimeEqual_(computed, expectedHash);
}

function constantTimeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex_(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    hex.push(b.length === 1 ? '0' + b : b);
  }
  return hex.join('');
}

function sanitizeScoreForSave_(val) {
  if (val === null || val === undefined || val === '') return '';
  var str = String(val).trim().toUpperCase();
  if (str === '' || str === 'N/A' || str === '-' || str === '–') return '';
  if (str === 'E') return 'E';
  var num = Number(String(val).replace(',', '.'));
  if (isNaN(num) || num < 0 || num > 10) {
    throw new Error('Giá trị điểm không hợp lệ: ' + str);
  }
  return Math.round(num * 100) / 100;
}

function normalizeStoredScore_(val) {
  if (val === '' || val === null || val === undefined) return '';
  var str = String(val).trim().toUpperCase();
  if (str === 'E') return 'E';
  var num = Number(val);
  return isNaN(num) ? '' : num;
}

function parseGradeTopics_(rawJson) {
  if (!rawJson) return {};
  try {
    var parsed = JSON.parse(String(rawJson));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function safeJsonArray_(val) {
  try {
    var parsed = JSON.parse(String(val || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function mapHeaders_(row) {
  var map = {};
  for (var i = 0; i < row.length; i++) {
    map[normalizeKey_(row[i]).replace(/_/g, '')] = i;
  }
  return map;
}

function escapeHtmlServer_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
