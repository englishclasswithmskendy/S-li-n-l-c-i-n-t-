import * as XLSX from 'xlsx';
import { normalizeText } from './security';

export type BulkAccountRole = 'STUDENT' | 'TEACHER' | 'ADMIN';

export const BULK_ROLE_LABELS: Record<BulkAccountRole, string> = {
  STUDENT: 'Học sinh',
  TEACHER: 'Giáo viên',
  ADMIN: 'admin',
};

export interface ParsedBulkAccountRow {
  rowNumber: number;
  classId: string;
  fullName: string;
  role: BulkAccountRole;
  loginId: string; // Optional username / studentId from file; blank = auto-generate
  customPassword: string; // Optional password / PIN from file; blank = auto-generate
}

export interface BulkAccountParseError {
  rowNumber: number;
  reason: string;
}

export interface BulkAccountWorkbookPreview {
  fileName: string;
  validRows: ParsedBulkAccountRow[];
  errors: BulkAccountParseError[];
  summaryByRole: {
    students: number;
    teachers: number;
    admins: number;
  };
}

export function parseBulkRoleValue(
  rawValue: unknown,
  fallbackRole: BulkAccountRole = 'STUDENT'
): BulkAccountRole {
  const norm = normalizeText(String(rawValue ?? '')).trim();
  if (!norm) return fallbackRole;
  if (
    norm === 'admin' ||
    norm === 'quan tri' ||
    norm === 'quan tri vien' ||
    norm === 'teacher_admin' ||
    norm === 'teacher admin' ||
    norm.includes('admin')
  ) {
    return 'ADMIN';
  }
  if (
    norm === 'giao vien' ||
    norm === 'gv' ||
    norm === 'gvcn' ||
    norm === 'teacher' ||
    norm === 'co giao' ||
    norm === 'thay giao' ||
    norm.includes('giao vien')
  ) {
    return 'TEACHER';
  }
  if (
    norm === 'hoc sinh' ||
    norm === 'hs' ||
    norm === 'student' ||
    norm === 'phu huynh' ||
    norm === 'ph' ||
    norm === 'parent' ||
    norm.includes('hoc sinh')
  ) {
    return 'STUDENT';
  }
  return fallbackRole;
}

function detectColumnIndex(headers: string[], candidates: string[]): number {
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (!h) continue;
    for (const c of candidates) {
      if (h === c || h.includes(c)) return i;
    }
  }
  return -1;
}

export function parseBulkAccountsWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  defaultClassId = '5I3',
  defaultRole: BulkAccountRole = 'STUDENT'
): BulkAccountWorkbookPreview {
  const wb = XLSX.read(buffer, { type: 'array' });
  const validRows: ParsedBulkAccountRow[] = [];
  const errors: BulkAccountParseError[] = [];
  const cleanDefaultClass = String(defaultClassId || '5I3').trim().toUpperCase() || '5I3';

  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {
      fileName,
      validRows: [],
      errors: [{ rowNumber: 1, reason: 'File không có sheet dữ liệu nào.' }],
      summaryByRole: { students: 0, teachers: 0, admins: 0 },
    };
  }

  const ws = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  let headerRowIdx = -1;
  let nameCol = -1;
  let classCol = -1;
  let roleCol = -1;
  let loginCol = -1;
  let passwordCol = -1;

  const maxScan = Math.min(rows.length, 12);
  for (let r = 0; r < maxScan; r++) {
    const normalizedRow = (rows[r] || []).map((cell) => normalizeText(String(cell ?? '')));
    const foundName = detectColumnIndex(normalizedRow, [
      'ho va ten',
      'ho ten',
      'full name',
      'fullname',
      'ten hoc sinh',
      'ten giao vien',
      'ten hien thi',
      'ten',
      'name',
    ]);
    if (foundName !== -1) {
      headerRowIdx = r;
      nameCol = foundName;
      classCol = detectColumnIndex(normalizedRow, ['lop', 'class', 'ma lop', 'classid']);
      roleCol = detectColumnIndex(normalizedRow, ['phan quyen', 'vai tro', 'role', 'quyen', 'loai tai khoan']);
      loginCol = detectColumnIndex(normalizedRow, [
        'tai khoan',
        'ten dang nhap',
        'username',
        'ma hs',
        'studentid',
        'email',
        'login',
      ]);
      passwordCol = detectColumnIndex(normalizedRow, ['mat khau', 'password', 'pin', 'pass']);
      break;
    }
  }

  // Fallback nếu người dùng upload file 1–3 cột không có tiêu đề
  if (headerRowIdx === -1) {
    headerRowIdx = -1;
    nameCol = 0;
    roleCol = 1;
    loginCol = 2;
    passwordCol = 3;
  }

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const rawRow = rows[r] || [];
    const nonEmpty = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!nonEmpty) continue;

    const fullName = String(rawRow[nameCol] ?? '').trim();
    if (fullName.length < 2) {
      errors.push({
        rowNumber: r + 1,
        reason: 'Thiếu họ và tên (tối thiểu 2 ký tự).',
      });
      continue;
    }

    const rowClassRaw = classCol !== -1 ? String(rawRow[classCol] ?? '').trim().toUpperCase() : '';
    const classId = rowClassRaw || cleanDefaultClass;
    const roleRaw = roleCol !== -1 ? rawRow[roleCol] : '';
    const role = parseBulkRoleValue(roleRaw, defaultRole);

    let loginId = loginCol !== -1 ? String(rawRow[loginCol] ?? '').trim() : '';
    if (loginId.includes('@')) {
      loginId = loginId.split('@')[0].trim();
    }
    const customPassword = passwordCol !== -1 ? String(rawRow[passwordCol] ?? '').trim() : '';

    validRows.push({
      rowNumber: r + 1,
      classId,
      fullName,
      role,
      loginId,
      customPassword,
    });
  }

  const summaryByRole = {
    students: validRows.filter((r) => r.role === 'STUDENT').length,
    teachers: validRows.filter((r) => r.role === 'TEACHER').length,
    admins: validRows.filter((r) => r.role === 'ADMIN').length,
  };

  return {
    fileName,
    validRows,
    errors,
    summaryByRole,
  };
}

export function buildSampleBulkAccountsWorkbookBuffer(classIdInput = '5I3'): ArrayBuffer {
  const cls = String(classIdInput || '5I3').trim().toUpperCase() || '5I3';
  const wb = XLSX.utils.book_new();
  const sheetData: unknown[][] = [
    ['Lớp', 'Họ và tên', 'Phân quyền', 'Tài khoản (để trống = tự tạo)', 'Mật khẩu (để trống = tự tạo)'],
    [cls, 'Nguyễn Gia Hân (Chloe)', 'Học sinh', '', ''],
    [cls, 'Trần Nhật Minh (Max)', 'Học sinh', '', ''],
    [cls, 'Cô Thanh Thảo (GV Tiếng Anh)', 'Giáo viên', 'co thao', ''],
    [cls, 'Thầy Hoàng Nam (Quản trị khối)', 'admin', 'admin nam', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [{ wch: 10 }, { wch: 30 }, { wch: 16 }, { wch: 28 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSachTaiKhoan');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
}
