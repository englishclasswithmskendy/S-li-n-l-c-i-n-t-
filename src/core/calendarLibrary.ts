import { ActivityCategory } from './config';

export type CalendarDocScope = 'SCHOOL' | 'CLASS';

export interface CalendarDocumentRecord {
  id: string;
  classId: string;
  scope: CalendarDocScope;
  title: string;
  academicYear: string;
  note: string;
  fileName: string;
  mimeType: string;
  privateAssetUrl: string; // PDF/Image data URL hoặc đường dẫn nội bộ được cấp qua getCalendarDocData
  fileSizeBytes: number;
  authorName: string;
  createdAt: string;
}

export interface CalendarDocumentSummary {
  id: string;
  scope: CalendarDocScope;
  title: string;
  academicYear: string;
  note: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  authorName: string;
  createdAt: string;
}

export interface PresetCalendarMilestone {
  title: string;
  eventDate: string; // YYYY-MM-DD
  timeLabel: string;
  category: ActivityCategory;
  location: string;
  note: string;
  isDeadline: boolean;
}

export const SAMPLE_SCHOOL_CALENDAR_PDF_PATH =
  '/assets/aistudio/School_Year_Calendar_2026_-_2027_1_61837ebb.pdf';

export const ALLOWED_CALENDAR_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_CALENDAR_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

export function isSupportedCalendarFile(fileName: string, mimeType: string): {
  ok: boolean;
  normalizedMime: string;
  isPdf: boolean;
  isImage: boolean;
  message?: string;
} {
  const mime = String(mimeType || '').trim().toLowerCase();
  const name = String(fileName || '').trim().toLowerCase();

  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    return { ok: true, normalizedMime: 'application/pdf', isPdf: true, isImage: false };
  }
  if (mime === 'image/png' || name.endsWith('.png')) {
    return { ok: true, normalizedMime: 'image/png', isPdf: false, isImage: true };
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg' || name.endsWith('.jpg') || name.endsWith('.jpeg')) {
    return { ok: true, normalizedMime: 'image/jpeg', isPdf: false, isImage: true };
  }
  if (mime === 'image/webp' || name.endsWith('.webp')) {
    return { ok: true, normalizedMime: 'image/webp', isPdf: false, isImage: true };
  }
  return {
    ok: false,
    normalizedMime: mime,
    isPdf: false,
    isImage: false,
    message: 'Vui lòng chọn file lịch định dạng PDF (.pdf) hoặc Hình ảnh (.png, .jpg, .webp).',
  };
}

export function formatFileSizeVi(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Tệp đính kèm';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Các mốc tiêu biểu trích từ Lịch năm học 2026-2027 (IGC Thái Bình Dương - Khối Tiểu học & Toàn trường).
 * Giáo viên có thể nạp nhanh vào lịch hoạt động lớp để phụ huynh xem đếm ngược & deadline.
 */
export const SCHOOL_YEAR_2026_2027_MILESTONES: PresetCalendarMilestone[] = [
  {
    title: 'Lễ Khai giảng Năm học mới 2026–2027 (Opening Ceremony)',
    eventDate: '2026-09-05',
    timeLabel: '07:30 – 10:30',
    category: 'su_kien',
    location: 'Sân trường IGC Thái Bình Dương',
    note: 'Học sinh mặc đồng phục lễ phục chỉnh tề, có mặt trước 07:15.',
    isDeadline: false,
  },
  {
    title: 'Vui hội Trăng rằm (Mid-Autumn Festival)',
    eventDate: '2026-09-25',
    timeLabel: 'Cả ngày',
    category: 'ngoai_khoa',
    location: 'Khuôn viên trường',
    note: 'Các con tham gia rước đèn, phá cỗ và trò chơi dân gian cùng lớp.',
    isDeadline: false,
  },
  {
    title: 'Tuần lễ Kiểm tra Kỳ 1 – Chương trình Quốc tế (05/10 – 09/10)',
    eventDate: '2026-10-05',
    timeLabel: '05/10 – 09/10',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Kiểm tra đánh giá định kỳ Term 1 (International Program). Ba mẹ nhắc bé ngủ sớm và ôn bài.',
    isDeadline: true,
  },
  {
    title: 'Hội thao truyền thống – Giải Bóng đá (Football Tournament)',
    eventDate: '2026-10-10',
    timeLabel: '07:30 – 11:30',
    category: 'ngoai_khoa',
    location: 'Sân vận động trường',
    note: 'Học sinh mang giày thể thao, bình nước cá nhân và mặc áo thể dục.',
    isDeadline: false,
  },
  {
    title: 'Kiểm tra Giữa Học kỳ 1 (Mid-Semester 1 Exams · 19/10 – 23/10)',
    eventDate: '2026-10-19',
    timeLabel: '19/10 – 23/10',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Tuần kiểm tra giữa kỳ 1 theo lịch chung của trường.',
    isDeadline: true,
  },
  {
    title: 'Lễ hội Hóa trang (Costume Festival)',
    eventDate: '2026-10-30',
    timeLabel: '08:00 – 15:00',
    category: 'su_kien',
    location: 'Khuôn viên trường',
    note: 'Ba mẹ chuẩn bị trang phục hóa trang thân thiện, thoải mái cho bé tham gia diễu hành.',
    isDeadline: false,
  },
  {
    title: 'Hoạt động chào mừng Ngày Nhà giáo Việt Nam & Nghỉ lễ 20/11',
    eventDate: '2026-11-19',
    timeLabel: '19/11 · Nghỉ 20/11 & 24/11',
    category: 'su_kien',
    location: 'Hội trường & Lớp học',
    note: 'Trường tổ chức lễ tri ân ngày 19/11; toàn trường nghỉ ngày 20/11 và Ngày Văn hóa VN 24/11.',
    isDeadline: false,
  },
  {
    title: 'Tuần lễ Kiểm tra Kỳ 2 – Chương trình Quốc tế (30/11 – 04/12)',
    eventDate: '2026-11-30',
    timeLabel: '30/11 – 04/12',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Tuần đánh giá Term 2 cho các môn English ESL, Flyers và Science ESL.',
    isDeadline: true,
  },
  {
    title: 'Kiểm tra Học kỳ 1 – Khối Tiểu học (15/12 – 18/12)',
    eventDate: '2026-12-15',
    timeLabel: '15/12 – 18/12',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Kỳ thi Semester 1 Exams dành cho Khối Tiểu học. Bé mang đủ bút chì 2B, thước và gôm.',
    isDeadline: true,
  },
  {
    title: 'Kỳ nghỉ Đông & Tết Dương lịch (24/12 – 01/01)',
    eventDate: '2026-12-24',
    timeLabel: '24/12/2026 – 01/01/2027',
    category: 'su_kien',
    location: 'Toàn trường nghỉ',
    note: 'Học sinh nghỉ Đông từ 24/12 đến hết 31/12 và nghỉ Tết Dương lịch 01/01/2027.',
    isDeadline: false,
  },
  {
    title: 'Tuần lễ Kiểm tra Kỳ 3 – Chương trình Quốc tế (18/01 – 22/01)',
    eventDate: '2027-01-18',
    timeLabel: '18/01 – 22/01',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Đánh giá định kỳ Term 3 (International Program).',
    isDeadline: true,
  },
  {
    title: 'Lễ Sơ kết Học kỳ 1 (25/01) & Hội Xuân (29/01)',
    eventDate: '2027-01-25',
    timeLabel: '25/01 & 29/01/2027',
    category: 'su_kien',
    location: 'Sân trường IGC Thái Bình Dương',
    note: 'Sơ kết HK1 ngày 25/01 và trải nghiệm Hội Xuân truyền thống ngày 29/01.',
    isDeadline: false,
  },
  {
    title: 'Kỳ nghỉ Tết Nguyên Đán 2027 (01/02 – 12/02)',
    eventDate: '2027-02-01',
    timeLabel: '01/02 – 12/02/2027',
    category: 'su_kien',
    location: 'Toàn trường nghỉ',
    note: 'Kính chúc gia đình năm mới an khang, học sinh trở lại trường sau kỳ nghỉ Tết.',
    isDeadline: false,
  },
  {
    title: 'Hội thao truyền thống – Giải Bơi lội (Swimming Tournament)',
    eventDate: '2027-02-27',
    timeLabel: '08:00 – 11:30',
    category: 'ngoai_khoa',
    location: 'Hồ bơi trường',
    note: 'Học sinh đăng ký thi đấu mang đồ bơi, kính bơi và khăn tắm cá nhân.',
    isDeadline: false,
  },
  {
    title: 'Kiểm tra Giữa Học kỳ 2 (15/03 – 19/03) & Leadership Day (20/03)',
    eventDate: '2027-03-15',
    timeLabel: '15/03 – 20/03/2027',
    category: 'kiem_tra',
    location: 'Phòng học & Hội trường',
    note: 'Mid-Semester 2 Exams từ 15/03 – 19/03; Ngày hội Leadership Day (LiM) vào 20/03.',
    isDeadline: true,
  },
  {
    title: 'Tuần lễ Kiểm tra Kỳ 4 – Chương trình Quốc tế (12/04 – 15/04)',
    eventDate: '2027-04-12',
    timeLabel: '12/04 – 15/04 · Nghỉ Giỗ Tổ 16/04',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Kiểm tra Term 4 (International Program). Toàn trường nghỉ Giỗ Tổ Hùng Vương 16/04.',
    isDeadline: true,
  },
  {
    title: 'Kiểm tra Học kỳ 2 (Semester 2 Exams · 22/04 – 28/04)',
    eventDate: '2027-04-22',
    timeLabel: '22/04 – 28/04 · Nghỉ 30/04',
    category: 'kiem_tra',
    location: 'Phòng học lớp',
    note: 'Kỳ thi cuối học kỳ 2. Toàn trường nghỉ lễ 30/04 – 01/05.',
    isDeadline: true,
  },
  {
    title: 'Kỳ thi Cambridge Primary Checkpoint (12/05 – 21/05)',
    eventDate: '2027-05-12',
    timeLabel: '12/05 – 21/05/2027',
    category: 'kiem_tra',
    location: 'Phòng thi Cambridge',
    note: 'Kỳ thi đánh giá chuẩn quốc tế Cambridge Primary Checkpoint. Chúc các con bình tĩnh, tự tin!',
    isDeadline: true,
  },
  {
    title: 'Lễ Tổng kết Năm học 2026–2027 & Tri ân Trưởng thành (24/05 – 25/05)',
    eventDate: '2027-05-24',
    timeLabel: '24/05 – 25/05/2027',
    category: 'su_kien',
    location: 'Hội trường lớn IGC Thái Bình Dương',
    note: 'Trân trọng kính mời Quý Phụ huynh tham dự lễ tổng kết cùng các con. Chương trình Hè bắt đầu 07/06.',
    isDeadline: false,
  },
];
