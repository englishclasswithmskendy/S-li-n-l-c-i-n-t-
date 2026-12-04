import * as XLSX from 'xlsx';
import { DEMO_PHOTO_ASSETS } from './config';
import { normalizeText } from './security';

export type StudyPlanSourceType = 'excel' | 'pdf' | 'image' | 'manual';

export interface StudyPlanLessonItem {
  id: string;
  period: string; // e.g. '4 - 5', '8 - 9'
  subject: string; // e.g. 'English ESL+', 'Science ESL', 'Academic English'
  subjectVi?: string; // e.g. 'Tiếng Anh học thuật'
  contentEn: string; // Nội dung tiếng Anh hoặc nội dung chính
  contentVi?: string; // Phần dịch / giải thích tiếng Việt
  assignments?: string; // Bài tập về nhà
  parentsSupport?: string; // Hỗ trợ từ phụ huynh
  isSummativeTest?: boolean; // Đánh dấu kiểm tra định kỳ / Summative Test
}

export interface StudyPlanIllustration {
  id: string;
  caption: string;
  dataUrl: string; // Ảnh minh họa (base64 nén hoặc đường dẫn nội bộ)
  fileName?: string;
}

export interface StudyPlanDay {
  dayOfWeek: 2 | 3 | 4 | 5 | 6; // Thứ 2 .. Thứ 6
  dayLabelVi: string; // 'Thứ 2' .. 'Thứ 6'
  dayLabelEn: string; // 'Monday' .. 'Friday'
  dateLabel: string; // e.g. '30/11' hoặc '30/11/26'
  isHoliday: boolean;
  holidayTitle?: string; // e.g. 'NGHỈ LỄ'
  holidaySubtitle?: string; // e.g. 'Ngày Văn hóa Việt Nam · Vietnamese Culture Day'
  lessons: StudyPlanLessonItem[];
  teacherNote: string; // Ghi chú nhỏ dưới nội dung học tập của ngày
  illustrations: StudyPlanIllustration[]; // Hình ảnh minh họa bài học cho ngày
}

export interface WeeklyStudyPlanRecord {
  id: string;
  classId: string;
  title: string; // e.g. 'Kế hoạch học tập tuần 8 · Kỳ học 2'
  subtitle: string; // e.g. 'Phiếu báo bài chương trình Quốc tế · Lớp 5I3'
  termNumber: number; // 1..4
  weekNumber: number; // 1..8
  dateRangeLabel: string; // e.g. '30/11/2026 – 04/12/2026'
  holidayBanner?: string; // e.g. 'Nghỉ lễ 24/11 · Holiday on 24/11'
  sourceType: StudyPlanSourceType;
  sourceFileName: string;
  days: StudyPlanDay[];
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScannedStudyPlanDraft {
  title: string;
  subtitle: string;
  termNumber: number;
  weekNumber: number;
  dateRangeLabel: string;
  holidayBanner: string;
  sourceType: StudyPlanSourceType;
  sourceFileName: string;
  days: StudyPlanDay[];
  warnings: string[];
}

export const DAY_META: Record<
  2 | 3 | 4 | 5 | 6,
  { dayLabelVi: string; dayLabelEn: string; shortVi: string }
> = {
  2: { dayLabelVi: 'Thứ 2', dayLabelEn: 'Monday', shortVi: 'T2' },
  3: { dayLabelVi: 'Thứ 3', dayLabelEn: 'Tuesday', shortVi: 'T3' },
  4: { dayLabelVi: 'Thứ 4', dayLabelEn: 'Wednesday', shortVi: 'T4' },
  5: { dayLabelVi: 'Thứ 5', dayLabelEn: 'Thursday', shortVi: 'T5' },
  6: { dayLabelVi: 'Thứ 6', dayLabelEn: 'Friday', shortVi: 'T6' },
};

export const SUPPORTED_STUDY_PLAN_EXTENSIONS = [
  '.xlsx',
  '.xls',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
] as const;

export const MAX_STUDY_PLAN_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function classifyStudyPlanFile(fileName: string, mimeType: string): {
  ok: boolean;
  kind: 'excel' | 'pdf' | 'image' | 'unknown';
  normalizedMime: string;
  message?: string;
} {
  const name = String(fileName || '').trim().toLowerCase();
  const mime = String(mimeType || '').trim().toLowerCase();

  if (
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    mime.includes('spreadsheet') ||
    mime.includes('excel')
  ) {
    return {
      ok: true,
      kind: 'excel',
      normalizedMime:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }
  if (name.endsWith('.pdf') || mime === 'application/pdf') {
    return { ok: true, kind: 'pdf', normalizedMime: 'application/pdf' };
  }
  if (
    name.endsWith('.png') ||
    mime === 'image/png'
  ) {
    return { ok: true, kind: 'image', normalizedMime: 'image/png' };
  }
  if (
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg'
  ) {
    return { ok: true, kind: 'image', normalizedMime: 'image/jpeg' };
  }
  if (name.endsWith('.webp') || mime === 'image/webp') {
    return { ok: true, kind: 'image', normalizedMime: 'image/webp' };
  }

  return {
    ok: false,
    kind: 'unknown',
    normalizedMime: mime,
    message:
      'Vui lòng chọn tệp Kế hoạch học tập định dạng Excel (.xlsx, .xls), PDF (.pdf) hoặc Hình ảnh (.png, .jpg, .webp).',
  };
}

export function createEmptyFiveDays(): StudyPlanDay[] {
  return ([2, 3, 4, 5, 6] as const).map((d) => ({
    dayOfWeek: d,
    dayLabelVi: DAY_META[d].dayLabelVi,
    dayLabelEn: DAY_META[d].dayLabelEn,
    dateLabel: '',
    isHoliday: false,
    holidayTitle: '',
    holidaySubtitle: '',
    lessons: [],
    teacherNote: '',
    illustrations: [],
  }));
}

export function detectDayOfWeek(raw: string): (2 | 3 | 4 | 5 | 6) | null {
  const norm = normalizeText(raw);
  if (!norm) return null;
  if (/\b(thu\s*hai|thu\s*2|t2|monday|mon)\b/.test(norm)) return 2;
  if (/\b(thu\s*ba|thu\s*3|t3|tuesday|tue)\b/.test(norm)) return 3;
  if (/\b(thu\s*tu|thu\s*4|t4|wednesday|wed)\b/.test(norm)) return 4;
  if (/\b(thu\s*nam|thu\s*5|t5|thursday|thu)\b/.test(norm)) return 5;
  if (/\b(thu\s*sau|thu\s*6|t6|friday|fri)\b/.test(norm)) return 6;
  return null;
}

export function detectSummativeTest(text: string): boolean {
  const norm = normalizeText(text);
  return (
    norm.includes('summative') ||
    norm.includes('kiem tra dinh ky') ||
    norm.includes('speaking test') ||
    norm.includes('listening and speaking test') ||
    norm.includes('final exam') ||
    norm.includes('mid-term') ||
    norm.includes('giua ky') ||
    norm.includes('cuoi ky')
  );
}

export function detectHolidayText(text: string): boolean {
  const norm = normalizeText(text);
  return (
    norm.includes('nghi le') ||
    norm.includes('school closed') ||
    norm.includes('holiday') ||
    norm.includes('ngay nghi')
  );
}

function makeLessonId(day: number, idx: number): string {
  return `lsn_d${day}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Chuẩn hóa dữ liệu kế hoạch tuần từ kết quả quét AI hoặc parser bất kỳ
 * để đảm bảo luôn đủ 5 ngày (Thứ 2 → Thứ 6) và an toàn kiểu dữ liệu.
 */
export function normalizeScannedStudyPlan(
  raw: Partial<ScannedStudyPlanDraft>,
  sourceType: StudyPlanSourceType,
  sourceFileName: string
): ScannedStudyPlanDraft {
  const baseDays = createEmptyFiveDays();
  const byDow = new Map<2 | 3 | 4 | 5 | 6, StudyPlanDay>();
  for (const d of baseDays) byDow.set(d.dayOfWeek, d);

  if (Array.isArray(raw.days)) {
    for (const incoming of raw.days) {
      if (!incoming) continue;
      let dow: (2 | 3 | 4 | 5 | 6) | null = null;
      const numDow = Number(incoming.dayOfWeek);
      if (numDow >= 2 && numDow <= 6) {
        dow = numDow as 2 | 3 | 4 | 5 | 6;
      } else {
        dow = detectDayOfWeek(`${incoming.dayLabelVi || ''} ${incoming.dayLabelEn || ''}`);
      }
      if (!dow) continue;

      const target = byDow.get(dow)!;
      if (incoming.dateLabel) target.dateLabel = String(incoming.dateLabel).trim();
      if (incoming.isHoliday) {
        target.isHoliday = true;
        target.holidayTitle = String(incoming.holidayTitle || 'NGHỈ LỄ').trim();
        target.holidaySubtitle = String(incoming.holidaySubtitle || '').trim();
      }
      if (incoming.teacherNote) {
        target.teacherNote = String(incoming.teacherNote).trim();
      }
      if (Array.isArray(incoming.illustrations)) {
        target.illustrations = incoming.illustrations
          .filter((img) => img && img.dataUrl)
          .map((img, idx) => ({
            id: img.id || `ill_${dow}_${idx}`,
            caption: String(img.caption || '').trim(),
            dataUrl: String(img.dataUrl),
            fileName: img.fileName ? String(img.fileName) : undefined,
          }));
      }
      if (Array.isArray(incoming.lessons)) {
        for (let i = 0; i < incoming.lessons.length; i++) {
          const item = incoming.lessons[i];
          if (!item) continue;
          const subject = String(item.subject || '').trim();
          const contentEn = String(item.contentEn || '').trim();
          const contentVi = String(item.contentVi || '').trim();
          if (!subject && !contentEn && !contentVi) continue;
          target.lessons.push({
            id: item.id || makeLessonId(dow, target.lessons.length + 1),
            period: String(item.period || '').trim(),
            subject: subject || 'Bài học',
            subjectVi: String(item.subjectVi || '').trim() || undefined,
            contentEn: contentEn || contentVi,
            contentVi: contentEn && contentVi && contentVi !== contentEn ? contentVi : undefined,
            assignments: String(item.assignments || '').trim() || undefined,
            parentsSupport: String(item.parentsSupport || '').trim() || undefined,
            isSummativeTest:
              typeof item.isSummativeTest === 'boolean'
                ? item.isSummativeTest
                : detectSummativeTest(`${subject} ${contentEn} ${contentVi}`),
          });
        }
      }
    }
  }

  const termNumber = Math.min(4, Math.max(1, Number(raw.termNumber) || 2));
  const weekNumber = Math.min(8, Math.max(1, Number(raw.weekNumber) || 8));
  const defaultTitle = `Kế hoạch học tập tuần ${weekNumber} · Kỳ học ${termNumber}`;

  const days = ([2, 3, 4, 5, 6] as const).map((d) => byDow.get(d)!);
  const holidayDays = days.filter((d) => d.isHoliday);
  const inferredHolidayBanner =
    String(raw.holidayBanner || '').trim() ||
    (holidayDays.length > 0
      ? holidayDays
          .map((d) => `Nghỉ lễ ${d.dateLabel || d.dayLabelVi}${d.holidaySubtitle ? ` (${d.holidaySubtitle})` : ''}`)
          .join(' · ')
      : '');

  return {
    title: String(raw.title || '').trim() || defaultTitle,
    subtitle:
      String(raw.subtitle || '').trim() ||
      'Phiếu báo bài & Kế hoạch học tập tuần (Thứ 2 – Thứ 6)',
    termNumber,
    weekNumber,
    dateRangeLabel: String(raw.dateRangeLabel || '').trim(),
    holidayBanner: inferredHolidayBanner,
    sourceType,
    sourceFileName,
    days,
    warnings: Array.isArray(raw.warnings) ? raw.warnings.map(String) : [],
  };
}

function extractTermAndWeekFromText(text: string): { termNumber: number; weekNumber: number } {
  let termNumber = 2;
  let weekNumber = 8;
  const termMatch = text.match(/(?:term|semester|ky\s*hoc|kỳ\s*học|ky|kỳ|hk)\s*[_:\-]?\s*([1-4])/i);
  if (termMatch) termNumber = Number(termMatch[1]);
  const weekMatch = text.match(/(?:week|tuan|tuần)\s*[_:\-]?\s*([1-8])/i);
  if (weekMatch) weekNumber = Number(weekMatch[1]);
  return { termNumber, weekNumber };
}

function extractDateToken(text: string): string {
  const m = text.match(/(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/);
  return m ? m[1] : '';
}

function splitBilingualContent(raw: string): { contentEn: string; contentVi?: string } {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { contentEn: '' };
  if (lines.length === 1) {
    // Tách dạng "Revision (Ôn tập)" hoặc "EN — VI"
    const parenVi = lines[0].match(/^(.+?)\s*\(([^()]*[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ][^()]*)\)\s*$/i);
    if (parenVi) {
      return { contentEn: parenVi[1].trim(), contentVi: parenVi[2].trim() };
    }
    return { contentEn: lines[0] };
  }

  const viRegex = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;
  const enLines: string[] = [];
  const viLines: string[] = [];
  for (const line of lines) {
    if (viRegex.test(line)) {
      viLines.push(line.replace(/^\((.*)\)$/, '$1').trim());
    } else {
      enLines.push(line);
    }
  }
  if (enLines.length > 0 && viLines.length > 0) {
    return { contentEn: enLines.join('\n'), contentVi: viLines.join('\n') };
  }
  return { contentEn: lines.join('\n') };
}

/**
 * Quét trực tiếp file Excel (.xlsx / .xls) Kế hoạch học tập tuần
 * Hỗ trợ cả 2 cấu trúc phổ biến:
 * 1. Bảng Phiếu báo bài theo ngày (như mẫu IGC: dòng tiêu đề Thứ Hai 30/11/26 + các dòng Tiết / Môn / Nội dung / Bài tập / Hỗ trợ PH)
 * 2. Bảng có cột Thứ/Ngày ở cột đầu tiên trên từng dòng
 */
export function parseStudyPlanWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string
): ScannedStudyPlanDraft {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return normalizeScannedStudyPlan(
      { warnings: ['File Excel không có trang tính (sheet) nào.'] },
      'excel',
      fileName
    );
  }

  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const warnings: string[] = [];

  // Quét phần đầu file để lấy tiêu đề, Kỳ, Tuần, Khoảng ngày
  let headerRowIdx = -1;
  let colDay = -1;
  let colDate = -1;
  let colPeriod = -1;
  let colSubject = -1;
  let colContent = -1;
  let colContentVi = -1;
  let colAssignments = -1;
  let colParents = -1;
  let colNote = -1;

  const metaLines: string[] = [];

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const row = rows[r].map((c) => String(c ?? '').trim());
    const joined = row.filter(Boolean).join(' ');
    const normRow = row.map((c) => normalizeText(c));

    const hasSubject = normRow.some(
      (c) => c.includes('subject') || c.includes('mon hoc') || c === 'mon'
    );
    const hasContent = normRow.some(
      (c) => c.includes('content') || c.includes('noi dung') || c.includes('bai hoc')
    );

    if (hasSubject && hasContent) {
      headerRowIdx = r;
      normRow.forEach((cell, idx) => {
        if (colDay < 0 && (cell.includes('thu') || cell === 'day' || cell.includes('weekday'))) {
          colDay = idx;
        }
        if (colDate < 0 && (cell.includes('ngay') || cell === 'date')) {
          colDate = idx;
        }
        if (colPeriod < 0 && (cell.includes('period') || cell.includes('tiet'))) {
          colPeriod = idx;
        }
        if (colSubject < 0 && (cell.includes('subject') || cell.includes('mon'))) {
          colSubject = idx;
        }
        if (
          colContentVi < 0 &&
          (cell.includes('tieng viet') || cell.includes('vietnamese') || cell.includes('noi dung vi'))
        ) {
          colContentVi = idx;
        } else if (
          colContent < 0 &&
          (cell.includes('content') || cell.includes('noi dung') || cell.includes('bai hoc'))
        ) {
          colContent = idx;
        }
        if (
          colAssignments < 0 &&
          (cell.includes('assignment') || cell.includes('bai tap') || cell.includes('homework'))
        ) {
          colAssignments = idx;
        }
        if (
          colParents < 0 &&
          (cell.includes('parent') || cell.includes('phu huynh') || cell.includes('ho tro'))
        ) {
          colParents = idx;
        }
        if (colNote < 0 && (cell.includes('ghi chu') || cell.includes('note'))) {
          colNote = idx;
        }
      });
      break;
    }

    if (joined) metaLines.push(joined);
  }

  const metaBlob = `${fileName} ${metaLines.join(' ')}`;
  const { termNumber, weekNumber } = extractTermAndWeekFromText(metaBlob);

  // Tìm khoảng ngày từ metadata (vd 30/11/26 ... 4/12/26)
  const allDatesInMeta = metaBlob.match(/\d{1,2}\/\d{1,2}(?:\/\d{2,4})?/g) || [];
  let dateRangeLabel = '';
  if (allDatesInMeta.length >= 2) {
    dateRangeLabel = `${allDatesInMeta[0]} – ${allDatesInMeta[1]}`;
  }

  if (headerRowIdx < 0) {
    warnings.push(
      'Không tìm thấy dòng tiêu đề chuẩn (Môn học / Subject & Nội dung / Content). Hệ thống đã thử đọc dữ liệu theo cột mặc định.'
    );
    headerRowIdx = 0;
    colPeriod = 0;
    colSubject = 1;
    colContent = 2;
    colAssignments = 3;
    colParents = 4;
  }

  const days = createEmptyFiveDays();
  const dayMap = new Map<2 | 3 | 4 | 5 | 6, StudyPlanDay>();
  for (const d of days) dayMap.set(d.dayOfWeek, d);

  let currentDow: (2 | 3 | 4 | 5 | 6) | null = null;
  let totalLessons = 0;

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const cells = rows[r].map((c) => String(c ?? '').trim());
    if (cells.every((c) => !c)) continue;

    // Bỏ qua dòng phụ đề song ngữ ngay dưới header (ví dụ "(Tiết học) | (Môn học) | (Nội dung học)")
    const firstNonEmpty = cells.find(Boolean) || '';
    if (
      r === headerRowIdx + 1 &&
      (normalizeText(firstNonEmpty).includes('tiet hoc') ||
        normalizeText(firstNonEmpty).includes('mon hoc') ||
        normalizeText(cells.join(' ')).includes('bai tap ve nha'))
    ) {
      continue;
    }

    // Trường hợp 1: Có cột Thứ riêng biệt
    if (colDay >= 0 && cells[colDay]) {
      const detected = detectDayOfWeek(cells[colDay]);
      if (detected) {
        currentDow = detected;
        const target = dayMap.get(detected)!;
        const dateFromCell =
          (colDate >= 0 && cells[colDate]) || extractDateToken(cells[colDay]);
        if (dateFromCell && !target.dateLabel) {
          target.dateLabel = dateFromCell;
        }
      }
    }

    // Trường hợp 2: Dòng ngăn cách ngày (như mẫu IGC: cột 0 là "Thứ Hai", cột 1 là "30/11/26", các cột còn lại trống)
    const rowDayDetect = detectDayOfWeek(cells[0] || '');
    const subjectVal = colSubject >= 0 ? cells[colSubject] || '' : '';
    const contentVal = colContent >= 0 ? cells[colContent] || '' : '';
    if (rowDayDetect && !contentVal && (!subjectVal || extractDateToken(subjectVal))) {
      currentDow = rowDayDetect;
      const target = dayMap.get(rowDayDetect)!;
      const dt = extractDateToken(cells.join(' '));
      if (dt) target.dateLabel = dt;
      continue;
    }

    if (!currentDow) {
      // Nếu chưa xác định được Thứ, thử dò trên toàn dòng
      const anyDow = detectDayOfWeek(cells.join(' '));
      if (anyDow) currentDow = anyDow;
      else continue;
    }

    const dayObj = dayMap.get(currentDow)!;
    const period = colPeriod >= 0 ? cells[colPeriod] || '' : '';
    const subject = colSubject >= 0 ? cells[colSubject] || '' : '';
    const rawContent = colContent >= 0 ? cells[colContent] || '' : '';
    const rawContentVi = colContentVi >= 0 ? cells[colContentVi] || '' : '';
    const assignments = colAssignments >= 0 ? cells[colAssignments] || '' : '';
    const parentsSupport = colParents >= 0 ? cells[colParents] || '' : '';
    const note = colNote >= 0 ? cells[colNote] || '' : '';

    if (note) {
      dayObj.teacherNote = dayObj.teacherNote
        ? `${dayObj.teacherNote}\n${note}`
        : note;
    }

    // Kiểm tra dòng Nghỉ lễ
    if (detectHolidayText(`${subject} ${rawContent} ${rawContentVi}`)) {
      dayObj.isHoliday = true;
      dayObj.holidayTitle = 'NGHỈ LỄ';
      dayObj.holidaySubtitle =
        [rawContent, rawContentVi].filter(Boolean).join(' · ') || subject || 'School closed';
      continue;
    }

    if (!subject && !rawContent && !rawContentVi) continue;

    const split = rawContentVi
      ? { contentEn: rawContent, contentVi: rawContentVi }
      : splitBilingualContent(rawContent);

    dayObj.lessons.push({
      id: makeLessonId(currentDow, dayObj.lessons.length + 1),
      period,
      subject: subject || 'Bài học',
      contentEn: split.contentEn,
      contentVi: split.contentVi,
      assignments: assignments || undefined,
      parentsSupport: parentsSupport || undefined,
      isSummativeTest: detectSummativeTest(`${subject} ${rawContent} ${rawContentVi}`),
    });
    totalLessons++;
  }

  if (!dateRangeLabel) {
    const foundDates = days.map((d) => d.dateLabel).filter(Boolean);
    if (foundDates.length >= 2) {
      dateRangeLabel = `${foundDates[0]} – ${foundDates[foundDates.length - 1]}`;
    }
  }

  if (totalLessons === 0 && !days.some((d) => d.isHoliday)) {
    warnings.push(
      'Chưa trích xuất được tiết học nào từ bảng Excel. Cô có thể tải file Excel mẫu kế hoạch tuần hoặc chỉnh sửa trực tiếp từng ngày bên dưới.'
    );
  }

  return normalizeScannedStudyPlan(
    {
      title: `Kế hoạch học tập tuần ${weekNumber} · Kỳ học ${termNumber}`,
      subtitle: 'Phiếu báo bài & Kế hoạch học tập tuần (đọc từ file Excel)',
      termNumber,
      weekNumber,
      dateRangeLabel,
      days,
      warnings,
    },
    'excel',
    fileName
  );
}

/**
 * Bộ phân tích văn bản thuần trích từ file PDF (fallback cục bộ chuẩn cho mẫu Phiếu báo bài IGC)
 * giúp xử lý nhanh và có thể unit-test hoàn toàn xác định.
 */
export function parseStudyPlanPlainText(
  plainText: string,
  fileName: string
): ScannedStudyPlanDraft {
  const text = String(plainText || '').replace(/\r/g, '\n');
  const { termNumber, weekNumber } = extractTermAndWeekFromText(`${fileName} ${text}`);
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const days = createEmptyFiveDays();
  const byDow = new Map<2 | 3 | 4 | 5 | 6, StudyPlanDay>();
  for (const d of days) byDow.set(d.dayOfWeek, d);

  const datesInText = text.match(/\d{1,2}\/\d{1,2}(?:\/\d{2,4})?/g) || [];
  const dateRangeLabel =
    datesInText.length >= 2 ? `${datesInText[0]} – ${datesInText[1]}` : '';

  let currentDow: (2 | 3 | 4 | 5 | 6) | null = null;
  let currentLesson: StudyPlanLessonItem | null = null;

  const flushLesson = () => {
    if (currentDow && currentLesson) {
      const target = byDow.get(currentDow)!;
      const split = splitBilingualContent(currentLesson.contentEn);
      currentLesson.contentEn = split.contentEn;
      currentLesson.contentVi = split.contentVi;
      currentLesson.isSummativeTest = detectSummativeTest(
        `${currentLesson.subject} ${currentLesson.contentEn} ${currentLesson.contentVi || ''}`
      );
      target.lessons.push(currentLesson);
    }
    currentLesson = null;
  };

  for (const line of lines) {
    const norm = normalizeText(line);
    if (
      norm.startsWith('lesson report') ||
      norm.startsWith('(phieu bao bai') ||
      norm.startsWith('gvcn:') ||
      norm.startsWith('period') ||
      norm.startsWith('(tiet hoc)')
    ) {
      continue;
    }

    const dow = detectDayOfWeek(line);
    if (dow && line.length < 48) {
      flushLesson();
      currentDow = dow;
      const dt = extractDateToken(line);
      if (dt) byDow.get(dow)!.dateLabel = dt;
      continue;
    }

    if (!currentDow) continue;

    // Nếu dòng chỉ là ngày dd/mm/yy ngay sau dòng Thứ
    if (/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(line) && !byDow.get(currentDow)!.dateLabel) {
      byDow.get(currentDow)!.dateLabel = line;
      continue;
    }

    if (detectHolidayText(line)) {
      flushLesson();
      const target = byDow.get(currentDow)!;
      target.isHoliday = true;
      target.holidayTitle = 'NGHỈ LỄ';
      target.holidaySubtitle = line;
      continue;
    }

    // Dòng bắt đầu bằng tiết học: "4 - 5 Review ..." hoặc "8 - 9 English ESL+ ..."
    const periodMatch = line.match(/^(\d+\s*[-–]\s*\d+)\s+([A-Za-zÀ-ỹ0-9+ ]{2,24}?)(?:\s{2,}|:\s*|\s+-\s+|\s+(?=(?:SUMMATIVE|Revision|Review|Summative|Unit|Take|Before|Read)))?(.*)$/i);
    if (periodMatch) {
      flushLesson();
      const period = periodMatch[1].replace(/\s+/g, ' ').trim();
      const rest = line.slice(periodMatch[1].length).trim();
      const knownSubjects = [
        'English ESL+',
        'English ESL',
        'Science ESL',
        'Academic English',
        'Social Studies',
        'Flyers',
        'Review',
        'Grammar',
        'IELTS',
        'Math ESL',
      ];
      let subject = '';
      let content = rest;
      for (const ks of knownSubjects) {
        if (rest.toLowerCase().startsWith(ks.toLowerCase())) {
          subject = ks;
          content = rest.slice(ks.length).trim();
          break;
        }
      }
      if (!subject) {
        const parts = rest.split(/\s+/);
        subject = parts[0] || 'Bài học';
        content = parts.slice(1).join(' ');
      }
      currentLesson = {
        id: makeLessonId(currentDow, byDow.get(currentDow)!.lessons.length + 1),
        period,
        subject,
        contentEn: content,
        isSummativeTest: false,
      };
      continue;
    }

    if (currentLesson) {
      currentLesson.contentEn = currentLesson.contentEn
        ? `${currentLesson.contentEn}\n${line}`
        : line;
    }
  }
  flushLesson();

  return normalizeScannedStudyPlan(
    {
      title: `Kế hoạch học tập tuần ${weekNumber} · Kỳ học ${termNumber}`,
      subtitle: 'Phiếu báo bài & Kế hoạch học tập tuần (trích từ PDF)',
      termNumber,
      weekNumber,
      dateRangeLabel,
      days,
      warnings: [],
    },
    'pdf',
    fileName
  );
}

/**
 * Tạo file Excel mẫu Kế hoạch học tập tuần (.xlsx nén chuẩn OpenXML)
 * mô phỏng đúng cấu trúc Phiếu báo bài IGC Lớp 5I3 (Tuần 8 · Kỳ 2) để giáo viên tải về dùng hoặc thử quét ngay.
 */
export function buildSampleStudyPlanWorkbookBuffer(): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const rows: unknown[][] = [
    ['LESSON REPORT FOR PARENTS — PHIẾU BÁO BÀI CHƯƠNG TRÌNH QUỐC TẾ (LỚP 5I3)'],
    ['GVCN: Nguyễn Lê Kim Phụng · Term 2_Week 8 · Từ ngày 30/11/2026 đến ngày 04/12/2026'],
    [],
    [
      'Thứ',
      'Ngày',
      'Tiết học (Period)',
      'Môn học (Subject)',
      'Nội dung học (Content)',
      'Bài tập về nhà (Assignments)',
      'Hỗ trợ từ Phụ huynh (Parents Support)',
      'Ghi chú GV',
    ],
    [
      'Thứ Hai',
      '30/11/26',
      '4 - 5',
      'Review',
      'Revision for Flyers test\n(Ôn tập cho bài kiểm tra môn Flyers)',
      'Xem lại từ vựng Unit 3 & Unit 4 trong sổ tay',
      'Ba mẹ nhắc bé nghe lại file audio 10 phút tối nay',
      'Cô đã đính kèm phiếu ôn tập mẫu Flyers cho bé xem thêm.',
    ],
    [
      'Thứ Hai',
      '30/11/26',
      '8 - 9',
      'English ESL+',
      'Review for Reading, Listening and Writing - Take Speaking Test\nÔn tập: Kỹ năng Đọc, Nghe và Viết. - Kiểm tra: Kỹ năng Nói.',
      'Luyện nói 3 câu giới thiệu chủ đề yêu thích',
      'Khuyến khích bé tự tin nói to, rõ ràng',
      '',
    ],
    [
      'Thứ Ba',
      '01/12/26',
      '4 - 5',
      'English ESL+',
      'SUMMATIVE TEST: Review for Reading, Listening and Writing - Take Speaking Test\nÔn tập: Kỹ năng Đọc, Nghe và Viết. - Kiểm tra: Kỹ năng Nói.',
      '',
      'Nhắc bé ngủ sớm, ăn sáng đầy đủ và mang bút chì 2B',
      'Ngày kiểm tra Summative Test ESL+ — các con bình tĩnh đọc kỹ đề nhé!',
    ],
    [
      'Thứ Ba',
      '01/12/26',
      '8 - 9',
      'English ESL+',
      'SUMMATIVE TEST: Take Reading, Listening and Writing, Take Speaking Test\nLàm bài kiểm tra kỹ năng Nghe, Nói, Đọc, Viết',
      '',
      '',
      '',
    ],
    [
      'Thứ Tư',
      '02/12/26',
      '4 - 5',
      'Science ESL',
      'Review Unit 4 key content and practise reading and vocabulary questions.\nÔn tập nội dung chính Unit 4 và luyện tập câu hỏi đọc hiểu, từ vựng.',
      'Đọc lại sơ đồ tóm tắt Unit 4 (trang 52–54)',
      'Hỏi bé giải thích lại 3 từ khóa Science bằng lời của bé',
      'Cô gửi hình sơ đồ tư duy Unit 4 bên dưới để bé ôn nhanh.',
    ],
    [
      'Thứ Tư',
      '02/12/26',
      '8 - 9',
      'Flyers',
      'Revision for Flyers test and take Listening and Speaking test\nÔn tập cho bài kiểm tra môn Flyers và làm bài kiểm tra kỹ năng Nghe và Nói',
      '',
      '',
      '',
    ],
    [
      'Thứ Năm',
      '03/12/26',
      '4 - 5',
      'Science ESL',
      'Summative Test 2 Term 2\nBài kiểm tra định kỳ số 2 – kỳ học 2',
      '',
      'Chuẩn bị đầy đủ dụng cụ học tập cho bé',
      'Kiểm tra định kỳ 2 môn Science ESL + Flyers.',
    ],
    [
      'Thứ Năm',
      '03/12/26',
      '8 - 9',
      'Flyers',
      'SUMMATIVE TEST: Revision for Flyers test and take Reading, Writing and Speaking test\nÔn tập cho bài kiểm tra môn Flyers và làm bài kiểm tra kỹ năng Đọc, Viết và Nói',
      '',
      '',
      '',
    ],
    [
      'Thứ Sáu',
      '04/12/26',
      '4 - 5',
      'Grammar',
      'Revision\nÔn tập tổng hợp ngữ pháp cuối kỳ',
      'Hoàn thành phiếu bài tập cuối tuần (2 trang)',
      'Ký xác nhận phiếu ôn tập cuối tuần giúp cô',
      'Cuối tuần các con thư giãn và đọc thêm truyện tiếng Anh yêu thích nhé!',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
    { wch: 16 },
    { wch: 52 },
    { wch: 30 },
    { wch: 32 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'KeHoachTuan');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
}

/**
 * Hai kế hoạch học tập tuần mẫu khớp chính xác với 2 tệp ví dụ thực tế của lớp 5I3 (Tuần 8 & Tuần 7 · Kỳ 2)
 */
export function createSeededWeeklyStudyPlans(classId = '5I3'): WeeklyStudyPlanRecord[] {
  return [
    {
      id: 'WSP_T2W8',
      classId,
      title: 'Kế hoạch học tập tuần 8 · Kỳ học 2',
      subtitle: 'Phiếu báo bài Chương trình Quốc tế · GVCN Nguyễn Lê Kim Phụng',
      termNumber: 2,
      weekNumber: 8,
      dateRangeLabel: '30/11/2026 – 04/12/2026',
      holidayBanner: 'Tuần kiểm tra định kỳ Term 2 (Summative Test)',
      sourceType: 'pdf',
      sourceFileName: 'Lesson_Report_5I3_Term2_Week8.pdf',
      authorName: 'Cô Phụng',
      createdAt: '2026-11-29T08:00:00.000Z',
      updatedAt: '2026-11-29T08:30:00.000Z',
      days: [
        {
          dayOfWeek: 2,
          dayLabelVi: 'Thứ 2',
          dayLabelEn: 'Monday',
          dateLabel: '30/11',
          isHoliday: false,
          lessons: [
            {
              id: 'w8_d2_1',
              period: 'Tiết 4 - 5',
              subject: 'Review',
              subjectVi: 'Ôn tập Flyers',
              contentEn: 'Revision for Flyers test',
              contentVi: 'Ôn tập cho bài kiểm tra môn Flyers',
              assignments: 'Ôn bảng từ vựng Unit 3–4',
              isSummativeTest: false,
            },
            {
              id: 'w8_d2_2',
              period: 'Tiết 8 - 9',
              subject: 'English ESL+',
              subjectVi: 'Tiếng Anh tăng cường',
              contentEn: 'Review for Reading, Listening and Writing - Take Speaking Test',
              contentVi: 'Ôn tập: Kỹ năng Đọc, Nghe và Viết. - Kiểm tra: Kỹ năng Nói.',
              parentsSupport: 'Động viên con luyện nói to, rõ câu trước gương 5 phút',
              isSummativeTest: true,
            },
          ],
          teacherNote:
            'Các con tập trung luyện nói phần kể chuyện tranh Flyers rất tự tin! Ba mẹ xem ảnh hoạt động ôn tập trên lớp của các con nhé.',
          illustrations: [
            {
              id: 'ill_w8_d2_1',
              caption: 'Hoạt động luyện nói & kể chuyện tranh trên lớp',
              dataUrl: DEMO_PHOTO_ASSETS.storytelling,
              fileName: 'on_tap_speaking.jpg',
            },
          ],
        },
        {
          dayOfWeek: 3,
          dayLabelVi: 'Thứ 3',
          dayLabelEn: 'Tuesday',
          dateLabel: '01/12',
          isHoliday: false,
          lessons: [
            {
              id: 'w8_d3_1',
              period: 'Tiết 4 - 5',
              subject: 'English ESL+',
              contentEn: 'SUMMATIVE TEST: Review for Reading, Listening and Writing - Take Speaking Test',
              contentVi: 'Ôn tập: Kỹ năng Đọc, Nghe và Viết. - Kiểm tra: Kỹ năng Nói.',
              isSummativeTest: true,
            },
            {
              id: 'w8_d3_2',
              period: 'Tiết 8 - 9',
              subject: 'English ESL+',
              contentEn: 'SUMMATIVE TEST: Take Reading, Listening and Writing, Take Speaking Test',
              contentVi: 'Làm bài kiểm tra kỹ năng Nghe, Nói, Đọc, Viết',
              parentsSupport: 'Bé ngủ sớm trước 21:30 và mang đủ bút chì 2B, gôm tẩy',
              isSummativeTest: true,
            },
          ],
          teacherNote:
            'Lưu ý ngày kiểm tra Summative Test 4 kỹ năng ESL+. Ba mẹ nhắc bé ăn sáng đầy đủ và đến lớp đúng giờ 7:30 nhé!',
          illustrations: [],
        },
        {
          dayOfWeek: 4,
          dayLabelVi: 'Thứ 4',
          dayLabelEn: 'Wednesday',
          dateLabel: '02/12',
          isHoliday: false,
          lessons: [
            {
              id: 'w8_d4_1',
              period: 'Tiết 4 - 5',
              subject: 'Science ESL',
              subjectVi: 'Khoa học Tiếng Anh',
              contentEn: 'Review Unit 4 key content and practise reading and vocabulary questions.',
              contentVi: 'Ôn tập nội dung chính Unit 4 và luyện tập câu hỏi đọc hiểu, từ vựng.',
              isSummativeTest: false,
            },
            {
              id: 'w8_d4_2',
              period: 'Tiết 8 - 9',
              subject: 'Flyers',
              contentEn: 'Revision for Flyers test and take Listening and Speaking test',
              contentVi: 'Ôn tập cho bài kiểm tra môn Flyers và làm bài kiểm tra kỹ năng Nghe và Nói',
              isSummativeTest: true,
            },
          ],
          teacherNote:
            'Các con vừa ôn thí nghiệm thực hành Unit 4 vừa củng cố từ khóa Science ESL rất hào hứng.',
          illustrations: [
            {
              id: 'ill_w8_d4_1',
              caption: 'Ôn tập thí nghiệm Unit 4 môn Science ESL',
              dataUrl: DEMO_PHOTO_ASSETS.science,
              fileName: 'science_unit4.jpg',
            },
          ],
        },
        {
          dayOfWeek: 5,
          dayLabelVi: 'Thứ 5',
          dayLabelEn: 'Thursday',
          dateLabel: '03/12',
          isHoliday: false,
          lessons: [
            {
              id: 'w8_d5_1',
              period: 'Tiết 4 - 5',
              subject: 'Science ESL',
              contentEn: 'Summative Test 2 Term 2',
              contentVi: 'Bài kiểm tra định kỳ số 2 – kỳ học 2',
              isSummativeTest: true,
            },
            {
              id: 'w8_d5_2',
              period: 'Tiết 8 - 9',
              subject: 'Flyers',
              contentEn: 'SUMMATIVE TEST: Revision for Flyers test and take Reading, Writing and Speaking test',
              contentVi: 'Ôn tập cho bài kiểm tra môn Flyers và làm bài kiểm tra kỹ năng Đọc, Viết và Nói',
              isSummativeTest: true,
            },
          ],
          teacherNote:
            'Chúc các con hoàn thành thật tốt bài kiểm tra định kỳ Science ESL & Flyers!',
          illustrations: [],
        },
        {
          dayOfWeek: 6,
          dayLabelVi: 'Thứ 6',
          dayLabelEn: 'Friday',
          dateLabel: '04/12',
          isHoliday: false,
          lessons: [
            {
              id: 'w8_d6_1',
              period: 'Tiết 4 - 5',
              subject: 'Grammar',
              subjectVi: 'Ngữ pháp',
              contentEn: 'Revision',
              contentVi: 'Ôn tập tổng hợp ngữ pháp',
              assignments: 'Hoàn thành phiếu tổng kết nhẹ cuối tuần',
              isSummativeTest: false,
            },
          ],
          teacherNote:
            'Kết thúc tuần kiểm tra, cả lớp có tiết vẽ poster ôn từ vựng vui vẻ. Ba mẹ khen ngợi sự cố gắng của con nhé!',
          illustrations: [
            {
              id: 'ill_w8_d6_1',
              caption: 'Góc trưng bày poster ôn tập ngữ pháp cuối tuần',
              dataUrl: DEMO_PHOTO_ASSETS.posters,
              fileName: 'grammar_posters.jpg',
            },
          ],
        },
      ],
    },
    {
      id: 'WSP_T2W7',
      classId,
      title: 'Kế hoạch học tập tuần 7 · Kỳ học 2',
      subtitle: 'Weekly Study Plan · Lớp 5I3',
      termNumber: 2,
      weekNumber: 7,
      dateRangeLabel: '23/11/2026 – 27/11/2026',
      holidayBanner: 'Nghỉ lễ 24/11 · Ngày Văn hóa Việt Nam (Vietnamese Culture Day)',
      sourceType: 'image',
      sourceFileName: 'KeHoachHocTap_Tuan7_Ky2.png',
      authorName: 'Cô Phụng',
      createdAt: '2026-11-22T08:00:00.000Z',
      updatedAt: '2026-11-22T08:00:00.000Z',
      days: [
        {
          dayOfWeek: 2,
          dayLabelVi: 'Thứ 2',
          dayLabelEn: 'Monday',
          dateLabel: '23/11',
          isHoliday: false,
          lessons: [
            {
              id: 'w7_d2_1',
              period: 'Sáng',
              subject: 'Academic English',
              subjectVi: 'Tiếng Anh học thuật',
              contentEn:
                'Unit 4: Grammar 2 · Modals (shouldn’t have + P2, could have + P2, should/could + V0) & Revision for Unit 4: Fashion Footprints',
              contentVi:
                'Ngữ pháp Unit 4 (phần 2) · Động từ khuyết thiếu đưa ra gợi ý và lời khuyên · Ôn tập Unit 4: Fashion Footprints',
              isSummativeTest: false,
            },
          ],
          teacherNote:
            'Con nhớ phân biệt 4 cấu trúc Modals: shouldn’t have + P2 / could have + P2 (quá khứ) và should / could + V0 (hiện tại).',
          illustrations: [],
        },
        {
          dayOfWeek: 3,
          dayLabelVi: 'Thứ 3',
          dayLabelEn: 'Tuesday',
          dateLabel: '24/11',
          isHoliday: true,
          holidayTitle: 'NGHỈ LỄ',
          holidaySubtitle: 'School closed · Ngày Văn hóa Việt Nam (Vietnamese Culture Day)',
          lessons: [],
          teacherNote: 'Toàn trường nghỉ lễ Ngày Văn hóa Việt Nam. Chúc gia đình có ngày nghỉ thật vui!',
          illustrations: [],
        },
        {
          dayOfWeek: 4,
          dayLabelVi: 'Thứ 4',
          dayLabelEn: 'Wednesday',
          dateLabel: '25/11',
          isHoliday: false,
          lessons: [
            {
              id: 'w7_d4_1',
              period: 'Chiều',
              subject: 'Social Studies',
              subjectVi: 'Khoa học xã hội',
              contentEn:
                'Before Next Class: Read “The battle for biotech?” (pp. 52–55) & discuss 3 key questions with a partner.',
              contentVi:
                'Đọc trước bài “The battle for biotech?” (trang 52–55) và thảo luận 3 câu hỏi về thực phẩm biotech.',
              assignments: 'Đọc trang 52–55 & chuẩn bị ý kiến cho 3 câu hỏi thảo luận',
              isSummativeTest: false,
            },
          ],
          teacherNote:
            '3 câu hỏi thảo luận: (1) Thực phẩm biotech có an toàn không? (2) Có hại môi trường không? (3) Có giúp nuôi sống thế giới không?',
          illustrations: [],
        },
        {
          dayOfWeek: 5,
          dayLabelVi: 'Thứ 5',
          dayLabelEn: 'Thursday',
          dateLabel: '26/11',
          isHoliday: false,
          lessons: [
            {
              id: 'w7_d5_1',
              period: 'Sáng',
              subject: 'IELTS',
              subjectVi: 'Luyện thi IELTS',
              contentEn: 'Unit 4: Food and Drink · Listening and Speaking skills',
              contentVi: 'Unit 4: Đồ ăn và đồ uống · Luyện kỹ năng Listening và Speaking',
              isSummativeTest: false,
            },
          ],
          teacherNote: 'Bé chuẩn bị 5 từ vựng mô tả món ăn yêu thích để thực hành nói cặp.',
          illustrations: [],
        },
        {
          dayOfWeek: 6,
          dayLabelVi: 'Thứ 6',
          dayLabelEn: 'Friday',
          dateLabel: '27/11',
          isHoliday: false,
          lessons: [
            {
              id: 'w7_d6_1',
              period: 'Sáng',
              subject: 'Grammar',
              subjectVi: 'Ngữ pháp',
              contentEn: 'Revision for MOET Final examination term 1',
              contentVi: 'Ôn tập cho kỳ thi cuối kỳ 1 (MOET)',
              isSummativeTest: true,
            },
          ],
          teacherNote: 'Hoàn thành bộ đề ôn tập cuối kỳ 1 và mang đầy đủ vở ngữ pháp.',
          illustrations: [],
        },
      ],
    },
  ];
}
