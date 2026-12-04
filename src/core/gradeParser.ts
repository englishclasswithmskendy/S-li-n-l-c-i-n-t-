import * as XLSX from 'xlsx';
import { GradeTopics, resolveGradeTopics } from './gradeFeedback';

export type ScoreValue = number | '' | 'E';

export interface ParsedGradeRecord {
  studentId: string;
  studentName: string;
  subject: string;
  teacherName: string;
  cw1: ScoreValue;
  cw2: ScoreValue;
  cw3: ScoreValue;
  cw4: ScoreValue;
  midTerm: ScoreValue;
  finalScore: ScoreValue;
  topics: GradeTopics;
  isNewStudent?: boolean;
}

export interface GradeParseErrorRow {
  sheet: string;
  rowNum: number;
  studentName: string;
  reason: string;
}

export interface GradeMissingAccountRow {
  sheet: string;
  rowNum: number;
  studentId: string;
  fullName: string;
}

export interface GradeWorkbookPreview {
  fileName: string;
  term: string;
  subjectsFound: string[];
  subjectTopics: Record<string, GradeTopics>;
  skippedSheets: string[];
  validRecords: ParsedGradeRecord[];
  errorRows: GradeParseErrorRow[];
  missingAccountRows: GradeMissingAccountRow[];
}

export function inferTermFromFilename(fileName: string): string {
  const m = String(fileName || '').match(/(\d{4}\s*-\s*\d{4}).*?(?:term|hk|semester)[_\s-]*(\d+)/i);
  if (m) {
    return `${m[1].replace(/\s+/g, '')} HK${m[2]}`;
  }
  const m2 = String(fileName || '').match(/(?:term|hk)[_\s-]*(\d+)/i);
  if (m2) {
    return `HK${m2[1]}`;
  }
  return '';
}

export function parseScoreCell(raw: unknown): { ok: true; value: ScoreValue } | { ok: false; raw: string } {
  const s = String(raw ?? '').trim();
  if (!s || /^n\/a$/i.test(s) || s === '-' || s === '–') {
    return { ok: true, value: '' };
  }
  if (/^e$/i.test(s)) {
    return { ok: true, value: 'E' };
  }
  const num = Number(s.replace(',', '.'));
  if (Number.isNaN(num) || num < 0 || num > 10) {
    return { ok: false, raw: s };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

type ScoreColKey = keyof GradeTopics;

/**
 * Nhận diện cột điểm từ tiêu đề (kể cả khi tiêu đề có kèm tên nội dung kiểm tra như
 * "Coursework 1 - Từ vựng Unit 5" hoặc "Mid-term (Nghe & Nói)").
 */
function matchScoreHeaderCell(rawCell: unknown): { key: ScoreColKey; inlineTopic: string } | null {
  const text = String(rawCell ?? '').trim();
  if (!text) return null;

  const patterns: Array<{ key: ScoreColKey; re: RegExp }> = [
    { key: 'cw1', re: /^(?:coursework|cw|tx|thuong\s*xuyen|thường\s*xuyên)[\s._-]*1\b/i },
    { key: 'cw2', re: /^(?:coursework|cw|tx|thuong\s*xuyen|thường\s*xuyên)[\s._-]*2\b/i },
    { key: 'cw3', re: /^(?:coursework|cw|tx|thuong\s*xuyen|thường\s*xuyên)[\s._-]*3\b/i },
    { key: 'cw4', re: /^(?:coursework|cw|tx|thuong\s*xuyen|thường\s*xuyên)[\s._-]*4\b/i },
    { key: 'midTerm', re: /^(?:mid[\s._-]*term|mid|giua\s*ky|giữa\s*kỳ)\b/i },
    { key: 'finalScore', re: /^(?:final(?:\s*exam)?|cuoi\s*ky|cuối\s*kỳ)\b/i },
  ];

  for (const p of patterns) {
    const m = text.match(p.re);
    if (m) {
      let rest = text.slice(m[0].length).trim();
      rest = rest.replace(/^[:\-–—|]+\s*/, '').trim();
      const paren = rest.match(/^\((.+)\)$/);
      if (paren) rest = paren[1].trim();
      return { key: p.key, inlineTopic: rest };
    }
  }
  return null;
}

function isLikelyTopicCell(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  if (!s || s.length < 2) return false;
  if (/^(?:n\/a|e|-|–)$/i.test(s)) return false;
  const num = Number(s.replace(',', '.'));
  if (!Number.isNaN(num)) return false;
  return true;
}

function normalizeHeaderKey(cell: unknown): string {
  return String(cell ?? '')
    .trim()
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function slugifyStudentName(fullName: string): string {
  const base = String(fullName || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return base.slice(0, 32);
}

function isNonStudentRowLabel(label: string): boolean {
  const key = normalizeHeaderKey(label);
  if (!key) return false;
  return /^(?:noidungkiemtra|total|average|classaverage|trungbinh|tongcong|summary|max|min|ghichu|note)$/.test(
    key
  );
}

export function parseGradeWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
  registeredStudentsById: Record<string, string>
): GradeWorkbookPreview {
  const wb = XLSX.read(buffer, { type: 'array' });
  const validRecords: ParsedGradeRecord[] = [];
  const errorRows: GradeParseErrorRow[] = [];
  const missingAccountRows: GradeMissingAccountRow[] = [];
  const skippedSheets: string[] = [];
  const subjectsFound: string[] = [];
  const subjectTopics: Record<string, GradeTopics> = {};

  for (const sheetName of wb.SheetNames) {
    if (/summary|tong\s*hop|tổng\s*hợp|overview|gpa|ranking|danh\s*sach|danh\s*sách|info/i.test(sheetName)) {
      skippedSheets.push(sheetName);
      continue;
    }

    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (!rows || rows.length < 2) {
      skippedSheets.push(sheetName);
      continue;
    }

    let headerIdx = -1;
    let col = {
      email: -1,
      code: -1,
      name: -1,
      firstName: -1,
      lastName: -1,
      cw1: -1,
      cw2: -1,
      cw3: -1,
      cw4: -1,
      mid: -1,
      fin: -1,
    };
    let inlineTopics: Partial<GradeTopics> = {};

    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      const rowMap: Record<string, number> = {};
      const foundScoreCols: Partial<Record<ScoreColKey, number>> = {};
      const foundInline: Partial<GradeTopics> = {};

      rows[r].forEach((cell, idx) => {
        const k = normalizeHeaderKey(cell);
        if (k && rowMap[k] === undefined) rowMap[k] = idx;

        const scoreMatch = matchScoreHeaderCell(cell);
        if (scoreMatch && foundScoreCols[scoreMatch.key] === undefined) {
          foundScoreCols[scoreMatch.key] = idx;
          if (scoreMatch.inlineTopic) {
            foundInline[scoreMatch.key] = scoreMatch.inlineTopic;
          }
        }
      });

      const emailIdx = rowMap['email'] ?? rowMap['studentemail'] ?? rowMap['mail'] ?? -1;
      const codeIdx =
        rowMap['studentid'] ??
        rowMap['mahs'] ??
        rowMap['mahocsinh'] ??
        rowMap['mshs'] ??
        rowMap['code'] ??
        -1;
      const nameIdx =
        rowMap['fullname'] ??
        rowMap['hovaten'] ??
        rowMap['hoten'] ??
        rowMap['studentname'] ??
        rowMap['tenhocsinh'] ??
        rowMap['name'] ??
        rowMap['student'] ??
        rowMap['ten'] ??
        -1;
      const firstNameIdx = rowMap['firstname'] ?? rowMap['tenrieng'] ?? -1;
      const lastNameIdx = rowMap['lastname'] ?? rowMap['hodem'] ?? rowMap['ho'] ?? -1;
      const hasScoreCol =
        foundScoreCols.cw1 !== undefined ||
        foundScoreCols.cw2 !== undefined ||
        foundScoreCols.midTerm !== undefined ||
        foundScoreCols.finalScore !== undefined;

      if ((emailIdx >= 0 || codeIdx >= 0 || nameIdx >= 0 || firstNameIdx >= 0) && hasScoreCol) {
        headerIdx = r;
        col = {
          email: emailIdx,
          code: codeIdx,
          name: nameIdx,
          firstName: firstNameIdx,
          lastName: lastNameIdx,
          cw1: foundScoreCols.cw1 ?? -1,
          cw2: foundScoreCols.cw2 ?? -1,
          cw3: foundScoreCols.cw3 ?? -1,
          cw4: foundScoreCols.cw4 ?? -1,
          mid: foundScoreCols.midTerm ?? -1,
          fin: foundScoreCols.finalScore ?? -1,
        };
        inlineTopics = foundInline;
        break;
      }
    }

    if (headerIdx === -1) {
      skippedSheets.push(sheetName);
      continue;
    }

    let subjectName = sheetName;
    let teacherName = '';
    for (let h = 0; h < headerIdx; h++) {
      const cells = rows[h].map((v) => String(v ?? '').trim()).filter(Boolean);
      for (const cell of cells) {
        const sm = cell.match(/(?:subject|môn(?:\s*học)?)\s*[:\-]\s*(.+)$/i);
        if (sm) subjectName = sm[1].trim();
        const tm = cell.match(/(?:teacher|giáo\s*viên)\s*[:\-]\s*(.+)$/i);
        if (tm) teacherName = tm[1].trim();
      }
    }
    subjectsFound.push(subjectName);

    // Kiểm tra dòng phụ ngay dưới dòng tiêu đề xem có chứa tên nội dung kiểm tra không
    // (Ô Email trống nhưng các cột điểm có chữ mô tả nội dung bài kiểm tra)
    let dataStartIdx = headerIdx + 1;
    const subRowTopics: Partial<GradeTopics> = {};
    if (headerIdx + 1 < rows.length) {
      const subRow = rows[headerIdx + 1];
      const subEmail = col.email >= 0 ? String(subRow[col.email] ?? '').trim() : '';
      const subName = col.name >= 0 ? String(subRow[col.name] ?? '').trim() : '';
      const scoreColEntries: Array<[ScoreColKey, number]> = [
        ['cw1', col.cw1],
        ['cw2', col.cw2],
        ['cw3', col.cw3],
        ['cw4', col.cw4],
        ['midTerm', col.mid],
        ['finalScore', col.fin],
      ];
      if (!subEmail && (!subName || isNonStudentRowLabel(subName))) {
        let topicHits = 0;
        for (const [key, idx] of scoreColEntries) {
          if (idx >= 0 && isLikelyTopicCell(subRow[idx])) {
            subRowTopics[key] = String(subRow[idx]).trim();
            topicHits++;
          }
        }
        if (topicHits >= 2) {
          dataStartIdx = headerIdx + 2;
        }
      }
    }

    const resolvedTopics = resolveGradeTopics(subjectName, {
      ...inlineTopics,
      ...subRowTopics,
    });
    subjectTopics[subjectName] = resolvedTopics;

    for (let i = dataStartIdx; i < rows.length; i++) {
      const row = rows[i];
      const email = col.email >= 0 ? String(row[col.email] ?? '').trim() : '';
      const code = col.code >= 0 ? String(row[col.code] ?? '').trim() : '';
      let rowName = col.name >= 0 ? String(row[col.name] ?? '').trim() : '';
      if (!rowName && (col.lastName >= 0 || col.firstName >= 0)) {
        const last = col.lastName >= 0 ? String(row[col.lastName] ?? '').trim() : '';
        const first = col.firstName >= 0 ? String(row[col.firstName] ?? '').trim() : '';
        rowName = `${last} ${first}`.trim();
      }

      if (!email && !code && !rowName) continue;
      if (isNonStudentRowLabel(rowName) || isNonStudentRowLabel(email)) continue;

      const rawId = email
        ? (email.includes('@') ? email.split('@')[0] : email)
        : code || slugifyStudentName(rowName);
      const sid = rawId.trim().toLowerCase();
      if (!sid) continue;

      const isRegistered = Boolean(registeredStudentsById[sid]);
      const resolvedDisplayName =
        rowName && rowName.toLowerCase() !== sid
          ? rowName
          : registeredStudentsById[sid] || rowName || sid;

      const c1 = parseScoreCell(col.cw1 >= 0 ? row[col.cw1] : '');
      const c2 = parseScoreCell(col.cw2 >= 0 ? row[col.cw2] : '');
      const c3 = parseScoreCell(col.cw3 >= 0 ? row[col.cw3] : '');
      const c4 = parseScoreCell(col.cw4 >= 0 ? row[col.cw4] : '');
      const mid = parseScoreCell(col.mid >= 0 ? row[col.mid] : '');
      const fin = parseScoreCell(col.fin >= 0 ? row[col.fin] : '');

      const bad = [c1, c2, c3, c4, mid, fin].filter(
        (x): x is { ok: false; raw: string } => !x.ok
      );
      if (bad.length > 0) {
        errorRows.push({
          sheet: sheetName,
          rowNum: i + 1,
          studentName: resolvedDisplayName,
          reason: `Giá trị điểm không hợp lệ (chỉ nhận 0–10, E, N/A): ${bad.map((b) => b.raw).join(', ')}`,
        });
        continue;
      }

      if (!isRegistered) {
        missingAccountRows.push({
          sheet: sheetName,
          rowNum: i + 1,
          studentId: sid,
          fullName: resolvedDisplayName,
        });
      }

      validRecords.push({
        studentId: sid,
        studentName: resolvedDisplayName,
        subject: subjectName,
        teacherName,
        cw1: c1.ok ? c1.value : '',
        cw2: c2.ok ? c2.value : '',
        cw3: c3.ok ? c3.value : '',
        cw4: c4.ok ? c4.value : '',
        midTerm: mid.ok ? mid.value : '',
        finalScore: fin.ok ? fin.value : '',
        topics: { ...resolvedTopics },
        isNewStudent: !isRegistered,
      });
    }
  }

  return {
    fileName,
    term: inferTermFromFilename(fileName),
    subjectsFound,
    subjectTopics,
    skippedSheets,
    validRecords,
    errorRows,
    missingAccountRows,
  };
}

/**
 * Tạo nhanh ArrayBuffer file điểm mẫu 2026-2027_5I3_term_2.xlsx ngay tại trình duyệt để giáo viên bấm thử 1 chạm!
 * Có đủ tên nội dung kiểm tra của từng cột (cả dạng dòng phụ dưới tiêu đề lẫn dạng tiêu đề gộp),
 * 1 sheet Summary (bỏ qua), 1 sheet Flyers bị đảo thứ tự cột, 1 học sinh chưa có tài khoản, và 1 ô điểm lỗi.
 */
export function buildSampleGradeWorkbookBuffer(includeErrorRow = true, classIdInput = '5I3'): ArrayBuffer {
  const cid = String(classIdInput || '5I3').trim().toUpperCase() || '5I3';
  const cidLower = cid.toLowerCase();
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['SCHOOL GRADEBOOK SUMMARY — 2026-2027 TERM 2'],
      [`Class: ${cid}`, 'Homeroom: Ms. Phụng'],
      [],
      ['Student', 'Email', 'GPA', 'Rank'],
      ['Nguyễn Minh Anh (Annie)', `minhanh.${cidLower}@school.edu.vn`, 9.4, 1],
    ]),
    'Summary'
  );

  // Kiểu 1: Dòng phụ ngay dưới dòng tiêu đề chứa tên nội dung kiểm tra
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Subject: English ESL', 'Teacher: Ms. Phụng', `Class: ${cid}`],
      [],
      ['No.', 'Code', 'Full Name', 'Email', 'Coursework 1', 'Coursework 2', 'Coursework 3', 'Coursework 4', 'Mid-term', 'Final', 'Total', 'Grade', 'GPA', 'Rank'],
      ['', '', 'Nội dung kiểm tra', '', 'Từ vựng & Phát âm Unit 5', 'Ngữ pháp Thì quá khứ', 'Đọc hiểu truyện ngắn', 'Viết đoạn văn miêu tả', 'Nghe – Đọc – Viết Giữa kỳ', 'Tổng hợp 4 kỹ năng Cuối kỳ', '', '', '', ''],
      [1, '', 'Nguyễn Minh Anh (Annie)', `minhanh.${cidLower}@school.edu.vn`, 9.5, 9, 10, 9.5, 9.5, 10, 9.6, 'A+', 4.0, 1],
      [2, '', 'Trần Bảo Anh (Annie)', `baoanh.${cidLower}@school.edu.vn`, 8.5, 8, 'E', 9, 8.5, 9, 8.6, 'A', 3.7, 2],
      [3, '', 'Lê Gia Bảo (Ben)', `giabao.${cidLower}@school.edu.vn`, 7.5, 8, 7, 8.5, 7.5, 8, 7.8, 'B+', 3.3, 4],
      [4, '', 'Phạm Khánh Linh (Chloe)', `khanhlinh.${cidLower}@school.edu.vn`, 9, 9.5, 9, 'N/A', 9.5, 9, 9.2, 'A+', 4.0, 1],
      [5, '', 'Hoàng Đức Minh (Leo)', `ducminh.${cidLower}@school.edu.vn`, 6.5, 7, 6, 7.5, 6.5, 7, 6.8, 'B', 2.8, 6],
      [6, '', 'Vũ Thảo Chi (Mia)', `thaochi.${cidLower}@school.edu.vn`, 8, 8.5, 9, 8.5, 8, 8.5, 8.4, 'A', 3.6, 3],
      [7, '', 'Đặng Nhật Nam (Noah)', `nhatnam.${cidLower}@school.edu.vn`, 4.5, 5.5, 6, 6.5, 5, 6, 5.6, 'C', 2.2, 8],
      [8, '', 'Bùi Hải Anh (Sophie)', `haianh.${cidLower}@school.edu.vn`, 9, 8.5, 9.5, 9, 9, 9.5, 9.1, 'A+', 3.9, 2],
      [9, '', 'Nguyễn Văn Mới (New)', `vanmoi.${cidLower}@school.edu.vn`, 8, 8, 8, 8, 8, 8, 8.0, 'A', 3.5, 5],
    ]),
    'English ESL'
  );

  // Kiểu 2: Cột đảo vị trí + tên nội dung kiểm tra gộp trực tiếp trong ô tiêu đề
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Subject: Flyers', 'Teacher: Mr. David Thompson'],
      [],
      [
        'Email',
        'Full Name',
        'Final - Thi thử Flyers 3 kỹ năng',
        'Mid-term - Thi thử Flyers Giữa kỳ',
        'Coursework 4 - Từ vựng Weather & Travel',
        'Coursework 3 - Speaking · Kể chuyện tranh',
        'Coursework 2 - Reading & Writing Part 1–4',
        'Coursework 1 - Listening Part 1–3',
        'Total',
        'Grade',
      ],
      [`minhanh.${cidLower}@school.edu.vn`, 'Nguyễn Minh Anh (Annie)', 9.5, 9, 9.5, 9, 10, 9, 9.3, 'A+'],
      [`baoanh.${cidLower}@school.edu.vn`, 'Trần Bảo Anh (Annie)', 8.5, 8, 8.5, 8, 8.5, 9, 8.4, 'A'],
      [`giabao.${cidLower}@school.edu.vn`, 'Lê Gia Bảo (Ben)', 8, 7.5, 8, 'N/A', 7.5, 7, 7.6, 'B+'],
      [`khanhlinh.${cidLower}@school.edu.vn`, 'Phạm Khánh Linh (Chloe)', 9, 9.5, 9, 9, 9.5, 9, 9.2, 'A+'],
      [`ducminh.${cidLower}@school.edu.vn`, 'Hoàng Đức Minh (Leo)', 7, 6.5, 7, 6.5, 7, 6, 6.7, 'B'],
      [`thaochi.${cidLower}@school.edu.vn`, 'Vũ Thảo Chi (Mia)', 8.5, 8, 8, 8.5, 'E', 8.5, 8.3, 'A'],
      [`nhatnam.${cidLower}@school.edu.vn`, 'Đặng Nhật Nam (Noah)', 6, 5.5, 6, 5, 5.5, 4.5, 5.5, 'C'],
      [`haianh.${cidLower}@school.edu.vn`, 'Bùi Hải Anh (Sophie)', 9, 8.5, 9, 9.5, 9, 8.5, 8.9, 'A'],
    ]),
    'Flyers'
  );

  const scienceRows: unknown[][] = [
    ['Subject: Science ESL', 'Teacher: Ms. Lan Anh'],
    [],
    ['No.', 'Code', 'Full Name', 'Email', 'Coursework 1', 'Coursework 2', 'Coursework 3', 'Coursework 4', 'Mid-term', 'Final', 'GPA'],
    ['', '', 'Nội dung kiểm tra', '', 'Thực hành Hạt nảy mầm', 'Từ vựng Khoa học Tự nhiên', 'Báo cáo Quan sát thực địa', 'Poster Dự án nhóm STEM', 'Lý thuyết & Thí nghiệm GK', 'Đánh giá Dự án & Kiến thức CK', ''],
    [1, '', 'Nguyễn Minh Anh (Annie)', `minhanh.${cidLower}@school.edu.vn`, 9, 9.5, 'E', 9, 9, 9.5, 3.9],
    [2, '', 'Trần Bảo Anh (Annie)', `baoanh.${cidLower}@school.edu.vn`, 8, 8.5, 8, 8.5, 8, 8.5, 3.6],
    [3, '', 'Lê Gia Bảo (Ben)', `giabao.${cidLower}@school.edu.vn`, 8.5, 8, 9, 8.5, 8, 8.5, 3.7],
    [4, '', 'Phạm Khánh Linh (Chloe)', `khanhlinh.${cidLower}@school.edu.vn`, 9.5, 9, 9.5, 9, 9.5, '', 3.9],
    [5, '', 'Hoàng Đức Minh (Leo)', `ducminh.${cidLower}@school.edu.vn`, 7, 7.5, 8, 7, 7.5, 7.5, 3.1],
    [6, '', 'Vũ Thảo Chi (Mia)', `thaochi.${cidLower}@school.edu.vn`, 9, 8.5, 9, 9.5, 9, 9, 3.9],
    [7, '', 'Đặng Nhật Nam (Noah)', `nhatnam.${cidLower}@school.edu.vn`, includeErrorRow ? 12.5 : 5.5, 6, 6.5, 6, 5.5, 6.5, 2.5],
    [8, '', 'Bùi Hải Anh (Sophie)', `haianh.${cidLower}@school.edu.vn`, 8.5, 9, 8.5, 9, 8.5, 9, 3.8],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(scienceRows), 'Science ESL');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
  return out as ArrayBuffer;
}

/**
 * Tạo ArrayBuffer chuẩn OpenXML (.xlsx) cho file mẫu DanhSach_<CLASS>.xlsx ngay tại trình duyệt.
 */
export function buildSampleRosterWorkbookBuffer(classIdInput = '5I3'): ArrayBuffer {
  const cid = String(classIdInput || '5I3').trim().toUpperCase() || '5I3';
  const cidLower = cid.toLowerCase();
  const wb = XLSX.utils.book_new();
  const rosterRows = [
    ['ClassId', 'StudentId', 'FullName', 'Password'],
    [cid, `minhanh.${cidLower}`, 'Nguyễn Minh Anh (Annie)', '482915'],
    [cid, `baoanh.${cidLower}`, 'Trần Bảo Anh (Annie)', '739204'],
    [cid, `giabao.${cidLower}`, 'Lê Gia Bảo (Ben)', '518392'],
    [cid, `khanhlinh.${cidLower}`, 'Phạm Khánh Linh (Chloe)', ''],
    [cid, `ducminh.${cidLower}`, 'Hoàng Đức Minh (Leo)', '640827'],
    [cid, `thaochi.${cidLower}`, 'Vũ Thảo Chi (Mia)', ''],
    [cid, `nhatnam.${cidLower}`, 'Đặng Nhật Nam (Noah)', '904716'],
    [cid, `haianh.${cidLower}`, 'Bùi Hải Anh (Sophie)', '357148'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rosterRows);
  ws['!cols'] = [{ wch: 10 }, { wch: 18 }, { wch: 30 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSach');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
  return out as ArrayBuffer;
}

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function triggerBlobDownload(data: BlobPart, filename: string, mimeType: string): void {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

