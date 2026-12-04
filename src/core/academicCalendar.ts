export const TERMS_PER_YEAR = 4;
export const WEEKS_PER_TERM = 8;

export interface SchoolDayInfo {
  weekdayLabel: string; // 'T2' | 'T3' | 'T4' | 'T5' | 'T6'
  isoDate: string; // YYYY-MM-DD
  shortDate: string; // dd/MM
}

export interface AcademicWeek {
  globalWeek: number; // 1..32
  termNumber: number; // 1..4
  weekInTerm: number; // 1..8
  mondayIso: string;
  fridayIso: string;
  shortRange: string; // dd/MM – dd/MM
  fullRange: string; // T2 dd/MM – T6 dd/MM/yyyy
  days: SchoolDayInfo[];
}

export interface AcademicTerm {
  termNumber: number; // 1..4
  termKey: string; // e.g. '2026-2027 HK1'
  label: string; // e.g. 'Kỳ 1'
  fullLabel: string; // e.g. '2026-2027 · Kỳ 1'
  startDateIso: string;
  endDateIso: string;
  shortRange: string; // dd/MM – dd/MM
  weeks: AcademicWeek[];
}

export interface AcademicSchedule {
  rawStartDateIso: string;
  week1MondayIso: string;
  academicYearLabel: string; // e.g. '2026-2027'
  adjustedNotice: string; // explains adjustment if chosen date wasn't Monday
  terms: AcademicTerm[];
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6'];

export function parseIsoLocalDate(iso: string): Date | null {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function formatIsoLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortViDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

export function formatFullViDate(date: Date): string {
  return `${formatShortViDate(date)}/${date.getFullYear()}`;
}

function addDays(base: Date, days: number): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

/**
 * Chuẩn hóa ngày bắt đầu năm học về Thứ 2 của Tuần 1:
 * - Thứ 2 (1): giữ nguyên.
 * - Thứ 3..Thứ 6 (2..5): lùi về Thứ 2 đầu tuần đó.
 * - Thứ 7 (6) hoặc Chủ nhật (0): tiến sang Thứ 2 tuần kế tiếp.
 */
export function resolveWeek1Monday(startDate: Date): { monday: Date; adjustedNotice: string } {
  const dow = startDate.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  if (dow === 1) {
    return { monday: startDate, adjustedNotice: '' };
  }
  if (dow >= 2 && dow <= 5) {
    const mon = addDays(startDate, -(dow - 1));
    return {
      monday: mon,
      adjustedNotice: `Tuần 1 được căn theo khung Thứ 2 – Thứ 6 (bắt đầu từ T2 ${formatFullViDate(mon)}).`,
    };
  }
  const offset = dow === 6 ? 2 : 1;
  const mon = addDays(startDate, offset);
  return {
    monday: mon,
    adjustedNotice: `Ngày chọn rơi vào cuối tuần nên Tuần 1 tự động bắt đầu từ Thứ 2 kế tiếp (${formatFullViDate(mon)}).`,
  };
}

export function inferAcademicYearLabel(week1Monday: Date): string {
  const y = week1Monday.getFullYear();
  const m = week1Monday.getMonth() + 1;
  return m >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

/**
 * Tạo lịch năm học chuẩn gồm 4 Kỳ học × 8 Tuần = 32 tuần (mỗi tuần Thứ 2 → Thứ 6).
 */
export function buildAcademicSchedule(startDateIso: string): AcademicSchedule {
  const parsed = parseIsoLocalDate(startDateIso) ?? new Date(2026, 8, 7); // Mặc định T2 07/09/2026
  const rawIso = formatIsoLocalDate(parsed);
  const { monday: week1Monday, adjustedNotice } = resolveWeek1Monday(parsed);
  const academicYearLabel = inferAcademicYearLabel(week1Monday);

  const terms: AcademicTerm[] = [];

  for (let t = 0; t < TERMS_PER_YEAR; t++) {
    const termNumber = t + 1;
    const weeks: AcademicWeek[] = [];

    for (let w = 0; w < WEEKS_PER_TERM; w++) {
      const globalIndex = t * WEEKS_PER_TERM + w;
      const mon = addDays(week1Monday, globalIndex * 7);
      const fri = addDays(mon, 4);
      const days: SchoolDayInfo[] = WEEKDAY_LABELS.map((weekdayLabel, idx) => {
        const d = addDays(mon, idx);
        return {
          weekdayLabel,
          isoDate: formatIsoLocalDate(d),
          shortDate: formatShortViDate(d),
        };
      });

      weeks.push({
        globalWeek: globalIndex + 1,
        termNumber,
        weekInTerm: w + 1,
        mondayIso: formatIsoLocalDate(mon),
        fridayIso: formatIsoLocalDate(fri),
        shortRange: `${formatShortViDate(mon)} – ${formatShortViDate(fri)}`,
        fullRange: `T2 ${formatShortViDate(mon)} – T6 ${formatFullViDate(fri)}`,
        days,
      });
    }

    const firstWeek = weeks[0];
    const lastWeek = weeks[weeks.length - 1];
    const firstDate = parseIsoLocalDate(firstWeek.mondayIso)!;
    const lastDate = parseIsoLocalDate(lastWeek.fridayIso)!;

    terms.push({
      termNumber,
      termKey: `${academicYearLabel} HK${termNumber}`,
      label: `Kỳ ${termNumber}`,
      fullLabel: `${academicYearLabel} · Kỳ ${termNumber}`,
      startDateIso: firstWeek.mondayIso,
      endDateIso: lastWeek.fridayIso,
      shortRange: `${formatShortViDate(firstDate)} – ${formatShortViDate(lastDate)}`,
      weeks,
    });
  }

  return {
    rawStartDateIso: rawIso,
    week1MondayIso: formatIsoLocalDate(week1Monday),
    academicYearLabel,
    adjustedNotice,
    terms,
  };
}

/**
 * Xác định Kỳ & Tuần đang diễn ra dựa trên ngày hôm nay (nếu nằm trong khung năm học).
 */
export function findCurrentTermAndWeek(
  schedule: AcademicSchedule,
  today: Date = new Date()
): { termNumber: number; weekInTerm: number; globalWeek: number } | null {
  const todayIso = formatIsoLocalDate(today);
  for (const term of schedule.terms) {
    for (const wk of term.weeks) {
      // Cho phép Thứ 7/CN vẫn gắn với tuần học vừa kết thúc để phụ huynh dễ theo dõi cuối tuần
      const sunIso = formatIsoLocalDate(addDays(parseIsoLocalDate(wk.mondayIso)!, 6));
      if (todayIso >= wk.mondayIso && todayIso <= sunIso) {
        return {
          termNumber: term.termNumber,
          weekInTerm: wk.weekInTerm,
          globalWeek: wk.globalWeek,
        };
      }
    }
  }
  return null;
}

/**
 * Khớp mã học kỳ của bảng điểm (ví dụ "2026-2027 HK2" hoặc "HK2" hoặc "Kỳ 2") về số kỳ 1..4.
 */
export function extractTermNumber(termStr: string): number | null {
  const m = String(termStr || '').match(/(?:hk|kỳ|ky|term|semester)\s*([1-4])/i);
  return m ? Number(m[1]) : null;
}
