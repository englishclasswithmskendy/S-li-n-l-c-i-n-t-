import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  CalendarDocScope,
  CalendarDocumentSummary,
  formatFileSizeVi,
  isSupportedCalendarFile,
  MAX_CALENDAR_FILE_BYTES,
  PresetCalendarMilestone,
  SAMPLE_SCHOOL_CALENDAR_PDF_PATH,
  SCHOOL_YEAR_2026_2027_MILESTONES,
} from '../core/calendarLibrary';
import { ACTIVITY_CATEGORY_STYLES, ActivityCategory } from '../core/config';
import {
  ActivityRecord,
  buildUpcomingDeadlines,
  formatDueCountdown,
  TaskRecord,
} from '../core/contactBookEngine';
import { compressImageFile } from '../core/imageCompress';
import { CalendarDocumentViewer } from './CalendarDocumentViewer';
import { PdfCanvasPreview } from './PdfCanvasPreview';

interface TeacherCalendarTabProps {
  classId: string;
  calendarDocs: CalendarDocumentSummary[];
  activities: ActivityRecord[];
  tasks: TaskRecord[];
  isOwner: boolean;
  resolveDocUrl: (docId: string) => string | null;
  onUploadCalendarDoc: (payload: {
    scope: CalendarDocScope;
    title: string;
    academicYear: string;
    note: string;
    fileName: string;
    mimeType: string;
    dataUrl: string;
    fileSizeBytes?: number;
  }) => { ok: boolean; message?: string };
  onDeleteCalendarDoc: (docId: string) => { ok: boolean; message?: string };
  onCreateActivity: (payload: {
    title: string;
    eventDate: string;
    timeLabel: string;
    category: ActivityCategory;
    location: string;
    note: string;
    isDeadline: boolean;
  }) => { ok: boolean; message?: string };
  onImportPresetMilestones: (
    items: PresetCalendarMilestone[]
  ) => { ok: boolean; message?: string };
  onDeleteActivity: (activityId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onResetSection: (
    section: 'deadlines' | 'activities' | 'calendarDocs'
  ) => { ok: boolean; message: string };
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

export const TeacherCalendarTab: React.FC<TeacherCalendarTabProps> = ({
  classId,
  calendarDocs,
  activities,
  tasks,
  isOwner,
  resolveDocUrl,
  onUploadCalendarDoc,
  onDeleteCalendarDoc,
  onCreateActivity,
  onImportPresetMilestones,
  onDeleteActivity,
  onDeleteTask,
  onResetSection,
  onFeedback,
}) => {
  const [confirmReset, setConfirmReset] = useState<{
    section: 'deadlines' | 'activities' | 'calendarDocs';
    title: string;
    detail: string;
    count: number;
  } | null>(null);

  const upcomingDeadlines = useMemo(
    () => buildUpcomingDeadlines(tasks, activities),
    [tasks, activities]
  );
  // Form upload file lịch (PDF hoặc Ảnh)
  const [scope, setScope] = useState<CalendarDocScope>('SCHOOL');
  const [title, setTitle] = useState('');
  const [academicYear, setAcademicYear] = useState('2026–2027');
  const [note, setNote] = useState('');
  const [pendingFile, setPendingFile] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
    fileSizeBytes: number;
  } | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  // Form thêm mốc hoạt động lẻ / deadline
  const [actTitle, setActTitle] = useState('');
  const [actDate, setActDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [actTime, setActTime] = useState('08:30 – 10:00');
  const [actCategory, setActCategory] = useState<ActivityCategory>('hoc_tap');
  const [actLocation, setActLocation] = useState(`Phòng học ${classId}`);
  const [actNote, setActNote] = useState('');
  const [actIsDeadline, setActIsDeadline] = useState(true);

  const handleSelectCalendarFile = async (file: File | null) => {
    if (!file) return;
    const check = isSupportedCalendarFile(file.name, file.type);
    if (!check.ok) {
      onFeedback({ type: 'err', text: check.message! });
      return;
    }
    if (file.size > MAX_CALENDAR_FILE_BYTES) {
      onFeedback({
        type: 'err',
        text: 'File lịch vượt quá 8 MB. Cô vui lòng nén nhẹ file PDF hoặc ảnh rồi thử lại nhé.',
      });
      return;
    }

    setReadingFile(true);
    try {
      if (check.isImage) {
        // Giữ độ phân giải cao 1800px để chữ lịch đọc thật rõ
        const compressed = await compressImageFile(file, 1800, 0.88);
        setPendingFile({
          fileName: compressed.name,
          mimeType: 'image/jpeg',
          dataUrl: compressed.base64,
          fileSizeBytes: Math.round((compressed.base64.length * 3) / 4),
        });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Không đọc được file PDF.'));
          reader.readAsDataURL(file);
        });
        setPendingFile({
          fileName: file.name,
          mimeType: 'application/pdf',
          dataUrl,
          fileSizeBytes: file.size,
        });
      }
      if (!title.trim()) {
        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setTitle(baseName);
      }
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi khi đọc tệp lịch.',
      });
    } finally {
      setReadingFile(false);
    }
  };

  const handleLoadSampleSchoolPdf = () => {
    setScope('SCHOOL');
    setTitle('Lịch năm học 2026–2027 · IGC Thái Bình Dương (Bản cập nhật)');
    setAcademicYear('2026–2027');
    setNote(
      'Bao gồm đầy đủ ngày nghỉ lễ toàn trường, tuần lễ kiểm tra Term 1–4, thi Học kỳ Tiểu học, Cambridge Primary Checkpoint và các lễ hội lớn.'
    );
    setPendingFile({
      fileName: 'School_Year_Calendar_2026-2027.pdf',
      mimeType: 'application/pdf',
      dataUrl: SAMPLE_SCHOOL_CALENDAR_PDF_PATH,
      fileSizeBytes: 540000,
    });
    onFeedback({
      type: 'ok',
      text: 'Đã nạp sẵn file mẫu Lịch năm học 2026–2027.pdf vào khung xem trước. Cô có thể sửa tiêu đề rồi bấm “Đăng lịch lên sổ phụ huynh”!',
    });
  };

  const handleSubmitCalendarDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile) {
      onFeedback({
        type: 'err',
        text: 'Cô vui lòng chọn file PDF hoặc ảnh lịch hoạt động trước khi đăng nhé.',
      });
      return;
    }
    const res = onUploadCalendarDoc({
      scope,
      title,
      academicYear,
      note,
      fileName: pendingFile.fileName,
      mimeType: pendingFile.mimeType,
      dataUrl: pendingFile.dataUrl,
      fileSizeBytes: pendingFile.fileSizeBytes,
    });
    if (!res.ok) {
      onFeedback({ type: 'err', text: res.message || 'Không đăng được tài liệu lịch.' });
      return;
    }
    setTitle('');
    setNote('');
    setPendingFile(null);
    onFeedback({ type: 'ok', text: res.message || 'Đã đăng file lịch hoạt động thành công!' });
  };

  const handleDeleteDoc = (docId: string) => {
    const res = onDeleteCalendarDoc(docId);
    onFeedback({
      type: res.ok ? 'ok' : 'err',
      text: res.message || (res.ok ? 'Đã xóa tài liệu lịch.' : 'Không xóa được tài liệu lịch.'),
    });
  };

  const handleImportSchoolMilestones = () => {
    const res = onImportPresetMilestones(SCHOOL_YEAR_2026_2027_MILESTONES);
    onFeedback({
      type: res.ok ? 'ok' : 'err',
      text: res.message || 'Đã nạp các mốc sự kiện năm học 2026–2027.',
    });
  };

  const handleSubmitActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateActivity({
      title: actTitle,
      eventDate: actDate,
      timeLabel: actTime,
      category: actCategory,
      location: actLocation,
      note: actNote,
      isDeadline: actIsDeadline,
    });
    if (!res.ok) {
      onFeedback({ type: 'err', text: res.message || 'Không đăng được lịch hoạt động.' });
      return;
    }
    setActTitle('');
    setActNote('');
    onFeedback({
      type: 'ok',
      text: 'Đã đăng mốc hoạt động & cập nhật ghi chú deadline cho cả lớp! 📅',
    });
  };

  const handleDeleteDeadlineRow = (item: { id: string; source: 'task' | 'activity'; title: string }) => {
    if (item.source === 'task') {
      onDeleteTask(item.id.replace(/^task-/, ''));
    } else {
      onDeleteActivity(item.id.replace(/^act-/, ''));
    }
    onFeedback({ type: 'ok', text: `Đã xóa mục deadline "${item.title}".` });
  };

  return (
    <div className="space-y-5">
      {/* PHẦN 0: GHI CHÚ DEADLINE SẮP TỚI (XÓA TỪNG HÀNG + RESET / XÓA TẤT CẢ) */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-2">
              <Clock className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
              Ghi chú deadline sắp tới · Lớp {classId} ({upcomingDeadlines.length})
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#7c5268]">
              Tổng hợp các mốc hạn nộp nhiệm vụ và lịch kiểm tra/deadline đang hiện trên Trang chủ phụ huynh. Bấm nút xóa cạnh từng hàng không cần thiết.
            </p>
          </div>
          <button
            type="button"
            disabled={!isOwner || upcomingDeadlines.length === 0}
            onClick={() =>
              setConfirmReset({
                section: 'deadlines',
                title: 'Reset & Xóa tất cả Ghi chú deadline sắp tới',
                detail: `Xóa toàn bộ ${upcomingDeadlines.length} mục deadline sắp tới (nhiệm vụ tuần và các sự kiện đánh dấu deadline) của lớp ${classId}?`,
                count: upcomingDeadlines.length,
              })
            }
            aria-label={`Reset và xóa tất cả ghi chú deadline sắp tới lớp ${classId}`}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              !isOwner || upcomingDeadlines.length === 0
                ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
            }`}
          >
            {!isOwner ? (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Reset deadline (Chỉ Owner)
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset / Xóa tất cả deadline
              </>
            )}
          </button>
        </div>

        {upcomingDeadlines.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-pink-200 bg-[#fffafd] px-4 py-5 text-center text-xs font-semibold text-[#7c5268]">
            Chưa có ghi chú deadline sắp tới nào cho lớp {classId}. Cô có thể thêm mới ở khung Lịch hoạt động hoặc Nhiệm vụ tuần.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {upcomingDeadlines.map((item) => {
              const badgeClass =
                item.urgency === 'today'
                  ? 'bg-rose-100 text-rose-800'
                  : item.urgency === 'urgent'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-emerald-100 text-emerald-800';
              return (
                <div
                  key={item.id}
                  data-testid={`deadline-row-${item.id}`}
                  className="rounded-2xl bg-[#fff7fa] border border-pink-100 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[#3b1d2e] truncate">
                        {item.title}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${badgeClass}`}>
                        {item.countdownLabel}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#7c5268] tabular-nums mt-0.5">
                      Hạn {item.dueDate} · {item.source === 'task' ? 'Nhiệm vụ tuần' : 'Lịch hoạt động'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDeadlineRow(item)}
                    aria-label={`Xóa ghi chú deadline ${item.title}`}
                    title="Xóa hàng này"
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 shrink-0 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PHẦN 1: TẢI LÊN FILE LỊCH HOẠT ĐỘNG CỦA TRƯỜNG HOẶC LỚP (PDF / ẢNH) */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#9d174d]">
              🗓️ Tải lên Lịch hoạt động Trường hoặc Lớp (PDF / Ảnh)
            </h2>
            <p className="mt-1 text-sm font-medium text-[#6b4258]">
              Đăng trực tiếp tờ lịch năm học của trường (như file PDF Lịch năm học 2026–2027) hoặc thời khóa biểu / kế hoạch tháng của lớp {classId}. Phụ huynh xem trực tiếp, phóng to hoặc tải về ngay trên điện thoại.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadSampleSchoolPdf}
            className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-4 py-2 text-xs font-bold text-pink-800 whitespace-nowrap shrink-0 transition-colors"
          >
            Thử file mẫu: Lịch năm học 2026–2027.pdf
          </button>
        </div>

        <form onSubmit={handleSubmitCalendarDoc} className="space-y-4">
          {/* Chọn phạm vi: Lịch toàn trường hoặc Lịch lớp */}
          <div>
            <div className="text-xs font-bold text-[#7c5268] mb-1.5">Phạm vi áp dụng:</div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn phạm vi lịch">
              <button
                type="button"
                onClick={() => setScope('SCHOOL')}
                aria-pressed={scope === 'SCHOOL'}
                className={`min-h-[42px] rounded-full px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors ${
                  scope === 'SCHOOL'
                    ? 'bg-pink-600 text-white'
                    : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
                }`}
              >
                <Building2 className="w-4 h-4" aria-hidden="true" />
                Lịch toàn trường
              </button>
              <button
                type="button"
                onClick={() => setScope('CLASS')}
                aria-pressed={scope === 'CLASS'}
                className={`min-h-[42px] rounded-full px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors ${
                  scope === 'CLASS'
                    ? 'bg-pink-600 text-white'
                    : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
                }`}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                Lịch riêng lớp {classId}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="md:col-span-2">
              <label htmlFor="cal-doc-title" className="block text-xs font-bold text-[#7c5268] mb-1">
                Tiêu đề lịch hoạt động
              </label>
              <input
                id="cal-doc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Lịch năm học 2026–2027 hoặc Kế hoạch tháng 12 lớp 5I3"
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cal-doc-year" className="block text-xs font-bold text-[#7c5268] mb-1">
                Năm học / Học kỳ
              </label>
              <input
                id="cal-doc-year"
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2026–2027"
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-bold tabular-nums focus:border-pink-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="cal-doc-note" className="block text-xs font-bold text-[#7c5268] mb-1">
                Ghi chú tóm tắt cho phụ huynh (không bắt buộc)
              </label>
              <textarea
                id="cal-doc-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Ba mẹ lưu ý các tuần kiểm tra chương trình Quốc tế, lịch nghỉ lễ và ngày hội sự kiện của trường..."
                className="w-full rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-medium focus:border-pink-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Khu vực chọn file PDF hoặc Ảnh */}
          <div>
            <label
              htmlFor="cal-doc-file"
              className="cursor-pointer rounded-2xl border-2 border-dashed border-pink-300 bg-[#fff7fa] hover:bg-pink-50 px-5 py-5 flex flex-col sm:flex-row items-center justify-center gap-2.5 text-sm font-bold text-pink-700 transition-colors min-h-[68px]"
            >
              <Upload className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {readingFile
                  ? 'Đang xử lý tệp lịch...'
                  : pendingFile
                    ? `Đã chọn: ${pendingFile.fileName} (${formatFileSizeVi(pendingFile.fileSizeBytes)}) · Bấm để đổi tệp`
                    : 'Chọn tệp PDF (.pdf) hoặc Ảnh lịch (.png, .jpg, .webp · tối đa 8MB)'}
              </span>
              <input
                id="cal-doc-file"
                type="file"
                accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  handleSelectCalendarFile(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {/* Xem trước file đã chọn */}
          {pendingFile && (
            <div className="rounded-2xl border border-pink-200 bg-[#fffafd] overflow-hidden">
              <div className="px-4 py-2.5 bg-pink-50/70 border-b border-pink-100 flex items-center justify-between gap-2 text-xs font-bold text-[#9d174d]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  {pendingFile.mimeType === 'application/pdf' ? (
                    <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  Xem trước: {pendingFile.fileName}
                </span>
                <button
                  type="button"
                  onClick={() => setPendingFile(null)}
                  className="text-rose-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Bỏ chọn
                </button>
              </div>
              {pendingFile.mimeType === 'application/pdf' ? (
                <PdfCanvasPreview
                  src={pendingFile.dataUrl}
                  title={pendingFile.fileName}
                  compact
                />
              ) : (
                <div className="p-3 text-center bg-white">
                  <img
                    src={pendingFile.dataUrl}
                    alt="Xem trước ảnh lịch sắp đăng"
                    className="mx-auto max-h-[300px] rounded-xl object-contain"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={readingFile}
              className="min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 disabled:opacity-50 px-6 py-2.5 text-sm font-bold text-white transition-colors"
            >
              Đăng lịch lên sổ phụ huynh 🗓️
            </button>

            <button
              type="button"
              onClick={handleImportSchoolMilestones}
              className="min-h-[44px] rounded-full bg-white border-2 border-pink-200 hover:bg-pink-50 px-4 py-2 text-xs font-bold text-pink-800 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-pink-600 shrink-0" aria-hidden="true" />
              Nạp {SCHOOL_YEAR_2026_2027_MILESTONES.length} mốc sự kiện năm học 2026–2027 vào lịch đếm ngược
            </button>
          </div>
        </form>
      </section>

      {/* PHẦN 2: DANH SÁCH FILE LỊCH TRƯỜNG & LỚP ĐÃ ĐĂNG */}
      <div className="space-y-2.5">
        <div className="px-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#7c5268]">
            Quản lý tài liệu lịch PDF / Ảnh đã đăng ({calendarDocs.length} file)
          </span>
          <button
            type="button"
            disabled={!isOwner || calendarDocs.length === 0}
            onClick={() =>
              setConfirmReset({
                section: 'calendarDocs',
                title: 'Reset & Xóa tất cả File lịch Trường / Lớp',
                detail: `Xóa toàn bộ ${calendarDocs.length} tài liệu lịch PDF / Ảnh đã đăng của lớp ${classId}?`,
                count: calendarDocs.length,
              })
            }
            aria-label={`Reset và xóa tất cả file lịch lớp ${classId}`}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              !isOwner || calendarDocs.length === 0
                ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
            }`}
          >
            {!isOwner ? (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Reset file lịch (Chỉ Owner)
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset / Xóa tất cả file lịch
              </>
            )}
          </button>
        </div>
        <CalendarDocumentViewer
          docs={calendarDocs}
          classId={classId}
          resolveDocUrl={resolveDocUrl}
          onDelete={handleDeleteDoc}
          heading={`📂 Tài liệu lịch đã đăng cho lớp ${classId}`}
          subtitle="Phụ huynh lớp đang nhìn thấy toàn bộ tài liệu lịch bên dưới trong mục Lịch & NV."
        />
      </div>

      {/* PHẦN 3: THÊM TỪNG MỐC SỰ KIỆN / DEADLINE CỤ THỂ CHO LỚP */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-1.5">
              <CalendarPlus className="w-5 h-5 text-pink-600 shrink-0" aria-hidden="true" />
              Lịch hoạt động lớp {classId} ({activities.length})
            </h2>
            <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
              Các mốc có đánh dấu deadline sẽ tự động hiện đếm ngược ở mục “Ghi chú deadline sắp tới” ngay trên Trang chủ phụ huynh.
            </p>
          </div>
          <button
            type="button"
            disabled={!isOwner || activities.length === 0}
            onClick={() =>
              setConfirmReset({
                section: 'activities',
                title: `Reset & Xóa tất cả Lịch hoạt động lớp ${classId}`,
                detail: `Xóa sạch toàn bộ ${activities.length} mốc sự kiện trong Lịch hoạt động lớp ${classId}?`,
                count: activities.length,
              })
            }
            aria-label={`Reset và xóa tất cả lịch hoạt động lớp ${classId}`}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              !isOwner || activities.length === 0
                ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
            }`}
          >
            {!isOwner ? (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Reset lịch hoạt động (Chỉ Owner)
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset / Xóa tất cả lịch hoạt động
              </>
            )}
          </button>
        </div>

        <form onSubmit={handleSubmitActivity} className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="md:col-span-2">
            <label htmlFor="act-title" className="block text-xs font-bold text-[#7c5268] mb-1">
              Tên hoạt động / Lịch kiểm tra / Mốc sự kiện
            </label>
            <input
              id="act-title"
              type="text"
              value={actTitle}
              onChange={(e) => setActTitle(e.target.value)}
              placeholder="Ví dụ: Lễ hội Trung Thu hoặc Kiểm tra Speaking giữa kỳ"
              className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="act-date" className="block text-xs font-bold text-[#7c5268] mb-1">
                Ngày diễn ra / Hạn chót
              </label>
              <input
                id="act-date"
                type="date"
                value={actDate}
                onChange={(e) => setActDate(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3 py-2 text-sm font-bold tabular-nums focus:border-pink-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="act-time" className="block text-xs font-bold text-[#7c5268] mb-1">
                Khung giờ
              </label>
              <input
                id="act-time"
                type="text"
                value={actTime}
                onChange={(e) => setActTime(e.target.value)}
                placeholder="08:30 – 10:00"
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="act-cat" className="block text-xs font-bold text-[#7c5268] mb-1">
                Nhóm hoạt động
              </label>
              <select
                id="act-cat"
                value={actCategory}
                onChange={(e) => setActCategory(e.target.value as ActivityCategory)}
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3 py-2 text-sm font-bold focus:border-pink-500 focus:outline-none"
              >
                {(Object.keys(ACTIVITY_CATEGORY_STYLES) as ActivityCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {ACTIVITY_CATEGORY_STYLES[k].icon} {ACTIVITY_CATEGORY_STYLES[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="act-loc" className="block text-xs font-bold text-[#7c5268] mb-1">
                Địa điểm
              </label>
              <input
                id="act-loc"
                type="text"
                value={actLocation}
                onChange={(e) => setActLocation(e.target.value)}
                placeholder={`Phòng học ${classId}`}
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="act-note" className="block text-xs font-bold text-[#7c5268] mb-1">
              Ghi chú dặn dò phụ huynh & bé
            </label>
            <textarea
              id="act-note"
              rows={2}
              value={actNote}
              onChange={(e) => setActNote(e.target.value)}
              placeholder="Ví dụ: Bé mặc đồng phục lớp, mang bút màu và bình nước cá nhân..."
              className="w-full rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-medium focus:border-pink-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#5c364b] cursor-pointer">
              <input
                type="checkbox"
                checked={actIsDeadline}
                onChange={(e) => setActIsDeadline(e.target.checked)}
                className="w-4 h-4 accent-pink-600 rounded"
              />
              Đánh dấu là mốc deadline sắp tới (hiện nổi bật trên Trang chủ phụ huynh)
            </label>
            <button
              type="submit"
              className="min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-6 py-2.5 text-sm font-bold text-white whitespace-nowrap"
            >
              Đăng mốc hoạt động 📅
            </button>
          </div>
        </form>

        {activities.length > 0 && (
          <div className="pt-3 border-t border-pink-100 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activities.map((a) => {
              const cat = ACTIVITY_CATEGORY_STYLES[a.category] || ACTIVITY_CATEGORY_STYLES.hoc_tap;
              const due = formatDueCountdown(a.eventDate);
              return (
                <div
                  key={a.id}
                  className="rounded-2xl bg-[#fff7fa] border border-pink-100 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#3b1d2e] truncate">
                      {cat.icon} {a.title}
                    </div>
                    <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
                      {a.eventDate} · {a.timeLabel} · {a.isDeadline ? '⏰ Deadline · ' : ''}
                      {due.label}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteActivity(a.id)}
                    aria-label={`Xóa lịch hoạt động ${a.title}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal xác nhận Reset mục Lịch / Deadline / File lịch */}
      {confirmReset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-reset-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="calendar-reset-modal-title" className="text-lg font-bold text-rose-900">
                  {confirmReset.title}
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  {confirmReset.detail}
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const res = onResetSection(confirmReset.section);
                  onFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
                  setConfirmReset(null);
                }}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xóa ngay ({confirmReset.count})
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(null)}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
