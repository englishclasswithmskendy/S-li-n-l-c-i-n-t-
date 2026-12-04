import * as XLSX from 'xlsx';
import { normalizeKey } from './security';

function stripParenthetical(raw: string): string {
  return String(raw || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface CommentStudentRef {
  studentId: string;
  fullName: string;
}

export interface ParsedCommentRecord {
  rowNum: number;
  studentId: string;
  studentName: string;
  commentDate: string; // YYYY-MM-DD
  content: string;
}

export interface CommentParseIssueRow {
  rowNum: number;
  studentRef: string;
  reason: string;
}

export interface CommentWorkbookPreview {
  fileName: string;
  sheetName: string;
  validRecords: ParsedCommentRecord[];
  skippedEmptyCount: number;
  errorRows: CommentParseIssueRow[];
  missingAccountRows: CommentParseIssueRow[];
}

function normalizeHeaderKey(cell: unknown): string {
  return normalizeKey(String(cell ?? '')).replace(/[^a-z0-9]+/g, '');
}

function formatLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseFlexibleDateCell(raw: unknown, fallbackIso: string): string {
  if (raw === null || raw === undefined || raw === '') return fallbackIso;

  // Excel serial date number (e.g. 46359)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 25000 && raw < 80000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const s = String(raw).trim();
  if (!s) return fallbackIso;

  const isoMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const vnMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (vnMatch) {
    const d = Number(vnMatch[1]);
    const m = Number(vnMatch[2]);
    const y = Number(vnMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return fallbackIso;
}

/**
 * Đọc file Excel nhận xét đồng loạt (mỗi hàng ứng với 1 học sinh).
 * Đọc cột linh hoạt theo tên tiêu đề, tự bỏ qua học sinh để trống nhận xét và báo lỗi nếu thiếu tài khoản hoặc trùng tên.
 */
export function parseCommentWorkbookBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
  classStudents: CommentStudentRef[],
  fallbackDateIso?: string
): CommentWorkbookPreview {
  const defaultDate = fallbackDateIso || formatLocalTodayIso();
  const wb = XLSX.read(buffer, { type: 'array' });

  const byId = new Map<string, CommentStudentRef>();
  for (const s of classStudents) {
    byId.set(s.studentId.trim().toLowerCase(), s);
  }

  let matchedSheetName = wb.SheetNames[0] || 'NhanXet';
  let rows: unknown[][] = [];
  let headerIdx = -1;
  let col = {
    id: -1,
    name: -1,
    date: -1,
    comment: -1,
  };

  // Ưu tiên sheet có tên liên quan đến nhận xét, sau đó quét các sheet còn lại
  const orderedSheets = [...wb.SheetNames].sort((a, b) => {
    const aHit = /nhan\s*xet|nhận\s*xét|comment|note/i.test(a) ? 0 : 1;
    const bHit = /nhan\s*xet|nhận\s*xét|comment|note/i.test(b) ? 0 : 1;
    return aHit - bHit;
  });

  for (const sName of orderedSheets) {
    const ws = wb.Sheets[sName];
    const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (!sheetRows || sheetRows.length < 2) continue;

    for (let r = 0; r < Math.min(sheetRows.length, 15); r++) {
      const rowMap: Record<string, number> = {};
      sheetRows[r].forEach((cell, idx) => {
        const k = normalizeHeaderKey(cell);
        if (k && rowMap[k] === undefined) rowMap[k] = idx;
      });

      const idIdx =
        rowMap['mahocsinh'] ??
        rowMap['mahs'] ??
        rowMap['studentid'] ??
        rowMap['email'] ??
        rowMap['id'] ??
        rowMap['code'] ??
        -1;
      const nameIdx =
        rowMap['hovaten'] ??
        rowMap['hoten'] ??
        rowMap['tenhocsinh'] ??
        rowMap['tenbe'] ??
        rowMap['tencuabe'] ??
        rowMap['fullname'] ??
        rowMap['studentname'] ??
        rowMap['name'] ??
        -1;
      const commentIdx =
        rowMap['nhanxetchobe'] ??
        rowMap['nhanxet'] ??
        rowMap['noidungnhanxet'] ??
        rowMap['noidung'] ??
        rowMap['comment'] ??
        rowMap['comments'] ??
        rowMap['note'] ??
        rowMap['notes'] ??
        rowMap['feedback'] ??
        -1;
      const dateIdx =
        rowMap['ngaynhanxet'] ??
        rowMap['ngay'] ??
        rowMap['date'] ??
        rowMap['createdat'] ??
        -1;

      if (commentIdx >= 0 && (idIdx >= 0 || nameIdx >= 0)) {
        matchedSheetName = sName;
        rows = sheetRows;
        headerIdx = r;
        col = { id: idIdx, name: nameIdx, date: dateIdx, comment: commentIdx };
        break;
      }
    }
    if (headerIdx >= 0) break;
  }

  if (headerIdx === -1) {
    return {
      fileName,
      sheetName: matchedSheetName,
      validRecords: [],
      skippedEmptyCount: 0,
      errorRows: [
        {
          rowNum: 1,
          studentRef: 'Tiêu đề file',
          reason:
            'Không tìm thấy cột "Mã học sinh" (hoặc "Họ và tên") và cột "Nhận xét cho bé". Cô hãy tải file Excel mẫu ở nút bên trên để điền đúng chuẩn nhé.',
        },
      ],
      missingAccountRows: [],
    };
  }

  const validRecords: ParsedCommentRecord[] = [];
  const errorRows: CommentParseIssueRow[] = [];
  const missingAccountRows: CommentParseIssueRow[] = [];
  let skippedEmptyCount = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    const rawId = col.id >= 0 ? String(row[col.id] ?? '').trim() : '';
    const rawName = col.name >= 0 ? String(row[col.name] ?? '').trim() : '';
    const rawContent = col.comment >= 0 ? String(row[col.comment] ?? '').trim() : '';

    // Dòng hoàn toàn trống -> bỏ qua im lặng
    if (!rawId && !rawName && !rawContent) continue;

    // Học sinh có tên/mã nhưng cô chưa điền nhận xét -> bỏ qua sạch sẽ
    if (!rawContent) {
      skippedEmptyCount++;
      continue;
    }

    // Xác định học sinh tương ứng trong lớp
    let matchedStudent: CommentStudentRef | undefined;

    if (rawId) {
      const normalizedId = (rawId.includes('@') ? rawId.split('@')[0] : rawId)
        .trim()
        .toLowerCase();
      matchedStudent = byId.get(normalizedId);
      if (!matchedStudent) {
        missingAccountRows.push({
          rowNum: i + 1,
          studentRef: rawName ? `${rawName} (${normalizedId})` : normalizedId,
          reason: 'Chưa có tài khoản học sinh này trong lớp',
        });
        continue;
      }
    } else if (rawName) {
      const targetNorm = normalizeKey(rawName);
      const targetBase = normalizeKey(stripParenthetical(rawName));
      const candidates = classStudents.filter((s) => {
        const fullNorm = normalizeKey(s.fullName);
        const baseNorm = normalizeKey(stripParenthetical(s.fullName));
        return fullNorm === targetNorm || baseNorm === targetNorm || baseNorm === targetBase;
      });
      if (candidates.length === 1) {
        matchedStudent = candidates[0];
      } else if (candidates.length > 1) {
        errorRows.push({
          rowNum: i + 1,
          studentRef: rawName,
          reason: 'Có nhiều bé trùng tên — cô vui lòng điền thêm cột "Mã học sinh" để phân biệt chính xác.',
        });
        continue;
      } else {
        missingAccountRows.push({
          rowNum: i + 1,
          studentRef: rawName,
          reason: 'Không tìm thấy bé này trong danh sách lớp',
        });
        continue;
      }
    } else {
      errorRows.push({
        rowNum: i + 1,
        studentRef: `Dòng ${i + 1}`,
        reason: 'Có nội dung nhận xét nhưng thiếu cả Mã học sinh và Họ và tên.',
      });
      continue;
    }

    if (rawContent.length > 1200) {
      errorRows.push({
        rowNum: i + 1,
        studentRef: matchedStudent.fullName,
        reason: 'Nội dung nhận xét quá dài (tối đa 1200 ký tự).',
      });
      continue;
    }

    const commentDate =
      col.date >= 0
        ? parseFlexibleDateCell(row[col.date], defaultDate)
        : defaultDate;

    validRecords.push({
      rowNum: i + 1,
      studentId: matchedStudent.studentId,
      studentName: matchedStudent.fullName,
      commentDate,
      content: rawContent,
    });
  }

  return {
    fileName,
    sheetName: matchedSheetName,
    validRecords,
    skippedEmptyCount,
    errorRows,
    missingAccountRows,
  };
}

const SAMPLE_COMMENTS_BY_INDEX = [
  'Hôm nay con phát âm tiếng Anh rất tự tin, chủ động giơ tay phát biểu và giúp bạn sửa lỗi chính tả 🌟',
  'Con tập trung tốt trong giờ Science ESL, vẽ sơ đồ thí nghiệm rõ ràng và gọn gàng 👏',
  'Con tiến bộ rõ ở phần đọc hiểu Flyers, ba mẹ nhắc con đọc thêm 10 phút mỗi tối để giữ nhịp nhé 💛',
  'Con tích cực thảo luận nhóm, trình bày ý tưởng mạch lạc và lễ phép với thầy cô 🌸',
  'Hôm nay con hơi mệt nên làm bài chậm hơn một chút, cô đã hướng dẫn thêm phần từ vựng Unit 6.',
  'Con hoàn thành bài tập nhanh, chữ viết sạch đẹp và biết chia sẻ đồ dùng học tập với bạn ✨',
];

/**
 * Tạo file Excel mẫu nhận xét đồng loạt chuẩn OpenXML (.xlsx, compression: true)
 * đã điền sẵn danh sách học sinh của lớp để cô giáo chỉ việc gõ nhận xét từng hàng rồi tải lên.
 */
export function buildCommentTemplateWorkbookBuffer(
  classId: string,
  students: CommentStudentRef[],
  defaultDateIso?: string,
  prefillSampleComments = false
): ArrayBuffer {
  const dateStr = defaultDateIso || formatLocalTodayIso();
  const wb = XLSX.utils.book_new();

  const sheetRows: unknown[][] = [
    [
      `MẪU NHẬN XÉT ĐỒNG LOẠT LỚP ${classId}`,
      '',
      '',
      '',
      'Cô điền cột "Nhận xét cho bé" cho từng em rồi tải file lên. Em nào để trống sẽ tự bỏ qua.',
    ],
    [],
    ['STT', 'Mã học sinh', 'Họ và tên', 'Ngày nhận xét', 'Nhận xét cho bé'],
  ];

  students.forEach((s, idx) => {
    const sampleText =
      prefillSampleComments && idx < SAMPLE_COMMENTS_BY_INDEX.length
        ? SAMPLE_COMMENTS_BY_INDEX[idx]
        : '';
    sheetRows.push([idx + 1, s.studentId, s.fullName, dateStr, sampleText]);
  });

  if (prefillSampleComments) {
    // Thêm 1 học sinh chưa có tài khoản để minh họa màn hình xem trước tự báo & bỏ qua
    sheetRows.push([
      students.length + 1,
      'vanmoi.5i3',
      'Nguyễn Văn Mới (Chưa tạo TK)',
      dateStr,
      'Con hòa đồng và tích cực tham gia hoạt động nhóm.',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 30 },
    { wch: 16 },
    { wch: 62 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'NhanXet');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
  return out as ArrayBuffer;
}
