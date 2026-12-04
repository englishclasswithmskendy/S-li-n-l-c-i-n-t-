import React, { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  ImagePlus,
  PencilLine,
  Save,
  StickyNote,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { compressImageFile } from '../core/imageCompress';
import {
  StudyPlanDay,
  StudyPlanIllustration,
  WeeklyStudyPlanRecord,
} from '../core/studyPlanParser';

interface WeeklyStudyPlanBoardProps {
  plans: WeeklyStudyPlanRecord[];
  classId: string;
  editable?: boolean;
  onUpdateDayEnrichment?: (payload: {
    planId: string;
    dayOfWeek: 2 | 3 | 4 | 5 | 6;
    teacherNote: string;
    illustrations: StudyPlanIllustration[];
  }) => { ok: boolean; message?: string };
  onDeletePlan?: (planId: string) => { ok: boolean; message?: string };
  onDeleteLesson?: (payload: {
    planId: string;
    dayOfWeek: 2 | 3 | 4 | 5 | 6;
    lessonId: string;
  }) => { ok: boolean; message?: string };
  onFeedback?: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  excel: 'Tệp Excel',
  pdf: 'Tệp PDF',
  image: 'Hình ảnh',
  manual: 'Nhập trực tiếp',
};

export const WeeklyStudyPlanBoard: React.FC<WeeklyStudyPlanBoardProps> = ({
  plans,
  classId,
  editable = false,
  onUpdateDayEnrichment,
  onDeletePlan,
  onDeleteLesson,
  onFeedback,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string>(plans[0]?.id || '');
  const [mobileDayFilter, setMobileDayFilter] = useState<'all' | 2 | 3 | 4 | 5 | 6>('all');
  const [lightbox, setLightbox] = useState<{ url: string; caption: string; dayLabel: string } | null>(
    null
  );

  // Modal chỉnh sửa Ghi chú bài học & Ảnh minh họa cho 1 ngày (chế độ Giáo viên)
  const [editingDay, setEditingDay] = useState<{
    planId: string;
    day: StudyPlanDay;
    note: string;
    illustrations: StudyPlanIllustration[];
  } | null>(null);
  const [uploadingImages, setUploadingImages] = useState(false);

  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(plans[0].id);
    }
  }, [plans, selectedPlanId]);

  const activePlan = plans.find((p) => p.id === selectedPlanId) || plans[0] || null;

  const openDayEditor = (planId: string, day: StudyPlanDay) => {
    setEditingDay({
      planId,
      day,
      note: day.teacherNote || '',
      illustrations: (day.illustrations || []).map((img) => ({ ...img })),
    });
  };

  const handleAddIllustrationFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !editingDay) return;
    setUploadingImages(true);
    try {
      const remainingSlots = Math.max(0, 6 - editingDay.illustrations.length);
      const selected = Array.from(files).slice(0, remainingSlots);
      const compressed = await Promise.all(
        selected.map((f) => compressImageFile(f, 1280, 0.84))
      );
      const additions: StudyPlanIllustration[] = compressed.map((c, idx) => ({
        id: `ill_${Date.now()}_${idx}`,
        caption: c.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        dataUrl: c.base64,
        fileName: c.name,
      }));
      setEditingDay((prev) =>
        prev
          ? { ...prev, illustrations: [...prev.illustrations, ...additions] }
          : null
      );
    } catch (err) {
      onFeedback?.({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể nén hình ảnh minh họa.',
      });
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSaveDayEnrichment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDay || !onUpdateDayEnrichment) return;
    const res = onUpdateDayEnrichment({
      planId: editingDay.planId,
      dayOfWeek: editingDay.day.dayOfWeek,
      teacherNote: editingDay.note,
      illustrations: editingDay.illustrations,
    });
    if (res.ok) {
      setEditingDay(null);
      onFeedback?.({
        type: 'ok',
        text: res.message || 'Đã lưu ghi chú và ảnh minh họa cho ngày học.',
      });
    } else {
      onFeedback?.({
        type: 'err',
        text: res.message || 'Không thể lưu cập nhật.',
      });
    }
  };

  if (plans.length === 0 || !activePlan) {
    return (
      <section className="rounded-3xl bg-white border border-pink-200 p-8 text-center shadow-[0_8px_24px_rgba(219,39,119,0.06)]">
        <BookOpenCheck className="w-10 h-10 text-pink-400 mx-auto mb-2.5" aria-hidden="true" />
        <h3 className="text-base font-bold text-[#3b1d2e]">
          Chưa có kế hoạch học tập tuần nào cho lớp {classId}
        </h3>
        <p className="mt-1 text-sm font-medium text-[#7c5268]">
          {editable
            ? 'Cô hãy tải lên file Excel, PDF hoặc Ảnh kế hoạch học tập ở khung phía trên để quét tự động nhé.'
            : 'Giáo viên sẽ cập nhật kế hoạch học tập từng ngày của lớp tại đây.'}
        </p>
      </section>
    );
  }

  const visibleDays =
    mobileDayFilter === 'all'
      ? activePlan.days
      : activePlan.days.filter((d) => d.dayOfWeek === mobileDayFilter);

  return (
    <section
      aria-label="Bảng kế hoạch học tập tuần"
      className="space-y-4"
    >
      {/* Bộ chọn Tuần học & nút xóa kế hoạch đang xem */}
      {(plans.length > 1 || (editable && onDeletePlan)) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Chọn tuần kế hoạch học tập"
          >
            {plans.length > 1 ? (
              plans.map((p) => {
                const isSelected = p.id === activePlan.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(p.id);
                      setMobileDayFilter('all');
                    }}
                    aria-pressed={isSelected}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                      isSelected
                        ? 'bg-[#1e334f] text-white shadow-xs'
                        : 'bg-white border border-pink-200 text-[#4a2b3d] hover:bg-pink-50'
                    }`}
                  >
                    Tuần {p.weekNumber} · Kỳ {p.termNumber}
                    {p.dateRangeLabel ? ` (${p.dateRangeLabel})` : ''}
                  </button>
                );
              })
            ) : (
              <span className="text-xs font-bold text-[#7c5268] tabular-nums">
                Đang hiển thị: Tuần {activePlan.weekNumber} · Kỳ {activePlan.termNumber}
              </span>
            )}
          </div>
          {editable && onDeletePlan && (
            <button
              type="button"
              onClick={() => {
                const res = onDeletePlan(activePlan.id);
                onFeedback?.({
                  type: res.ok ? 'ok' : 'err',
                  text: res.message || (res.ok ? 'Đã xóa kế hoạch tuần.' : 'Không xóa được.'),
                });
              }}
              aria-label={`Xóa kế hoạch ${activePlan.title}`}
              className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl border border-rose-200 bg-white hover:bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Xóa kế hoạch này
            </button>
          )}
        </div>
      )}

      {/* Khung chính của Bảng Kế hoạch học tập tuần (Lấy cảm hứng trực tiếp từ mẫu 5 cột trực quan) */}
      <div className="rounded-3xl bg-white border border-pink-200/90 shadow-[0_12px_32px_rgba(30,51,79,0.08)] overflow-hidden">
        {/* Header Navy đậm tương phản cao (theo chuẩn WCAG AA) */}
        <div className="bg-[#1c314e] text-white px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-wider text-teal-200 tabular-nums">
                Tuần {activePlan.weekNumber} · Kỳ học {activePlan.termNumber} · Lớp {classId}
              </div>
              <h2 className="mt-1 text-xl sm:text-2xl font-bold text-white leading-tight [text-wrap:balance]">
                {activePlan.title}
              </h2>
              <div className="mt-1 text-xs sm:text-sm font-medium text-slate-200/95">
                {activePlan.subtitle}
                {activePlan.dateRangeLabel ? ` · ${activePlan.dateRangeLabel}` : ''}
              </div>
            </div>

            <div className="md:text-right text-xs font-semibold text-slate-200 space-y-1 shrink-0 tabular-nums">
              <div className="inline-flex items-center gap-1.5 text-white font-bold">
                <CalendarDays className="w-4 h-4 text-teal-300" aria-hidden="true" />
                Thứ 2 – Thứ 6 · Monday – Friday
              </div>
              {activePlan.holidayBanner && (
                <div className="text-amber-200 font-semibold">{activePlan.holidayBanner}</div>
              )}
              <div className="text-[11px] text-slate-300">
                Nguồn: {SOURCE_LABELS[activePlan.sourceType] || activePlan.sourceType} ·{' '}
                {activePlan.authorName}
              </div>
            </div>
          </div>
        </div>

        {/* Bộ lọc ngày nhanh trên di động / máy tính bảng */}
        <div className="xl:hidden px-4 pt-3.5 pb-1 border-b border-pink-100 bg-[#fffafd]">
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-2"
            role="group"
            aria-label="Chọn ngày xem nhanh"
          >
            <button
              type="button"
              onClick={() => setMobileDayFilter('all')}
              aria-pressed={mobileDayFilter === 'all'}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                mobileDayFilter === 'all'
                  ? 'bg-[#1d7066] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Cả tuần (T2–T6)
            </button>
            {activePlan.days.map((d) => {
              const active = mobileDayFilter === d.dayOfWeek;
              return (
                <button
                  key={d.dayOfWeek}
                  type="button"
                  onClick={() => setMobileDayFilter(d.dayOfWeek)}
                  aria-pressed={active}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                    active
                      ? d.isHoliday
                        ? 'bg-[#9a5b0d] text-white'
                        : 'bg-[#1d7066] text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {d.dayLabelVi}
                  {d.dateLabel ? ` · ${d.dateLabel}` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lưới 5 ngày học (Thứ 2 -> Thứ 6) */}
        <div className="p-4 sm:p-5 bg-[#f8fafc]">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5 items-stretch">
            {visibleDays.map((day) => {
              const isHoliday = day.isHoliday;
              const hasEnrichment =
                Boolean(day.teacherNote?.trim()) || (day.illustrations?.length || 0) > 0;

              return (
                <article
                  key={day.dayOfWeek}
                  data-testid={`study-day-${day.dayOfWeek}`}
                  className={`rounded-2xl border overflow-hidden flex flex-col ${
                    isHoliday
                      ? 'bg-[#fef7e6] border-amber-300/90'
                      : 'bg-white border-slate-200/90'
                  }`}
                >
                  {/* Tiêu đề cột ngày */}
                  <div
                    className={`px-3.5 py-2.5 ${
                      isHoliday ? 'bg-[#9a5b0d] text-white' : 'bg-[#1d7066] text-white'
                    }`}
                  >
                    <div className="text-sm font-bold tracking-wide">
                      {day.dayLabelVi.toUpperCase()}
                    </div>
                    <div className="text-xs font-medium text-white/90 tabular-nums">
                      {day.dayLabelEn}
                      {day.dateLabel ? ` · ${day.dateLabel}` : ''}
                    </div>
                  </div>

                  {/* Nội dung bài học của ngày */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    {isHoliday ? (
                      <div className="py-6 text-center space-y-2 my-auto">
                        <div className="text-xl font-bold text-[#7c3f05] tracking-wide">
                          {day.holidayTitle || 'NGHỈ LỄ'}
                        </div>
                        <div className="text-xs font-bold text-[#9a5b0d]">School closed</div>
                        <div className="mx-auto w-10 h-0.5 bg-amber-400/80" />
                        {day.holidaySubtitle && (
                          <p className="text-xs font-semibold text-[#5c360c] leading-relaxed">
                            {day.holidaySubtitle}
                          </p>
                        )}
                      </div>
                    ) : day.lessons.length === 0 ? (
                      <div className="py-6 text-center text-xs font-semibold text-slate-400 my-auto">
                        Chưa có tiết học nào được ghi cho {day.dayLabelVi}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 space-y-3">
                        {day.lessons.map((lesson, idx) => (
                          <div key={lesson.id || idx} className={idx > 0 ? 'pt-3' : ''}>
                            {/* Môn học + Tiết học + nút xóa hàng tiết học */}
                            <div className="flex items-start justify-between gap-1.5">
                              <h3 className="text-sm font-bold text-[#14534c] leading-snug">
                                {lesson.subject}
                              </h3>
                              <div className="flex items-center gap-1 shrink-0">
                                {lesson.period && (
                                  <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap tabular-nums">
                                    {lesson.period}
                                  </span>
                                )}
                                {editable && onDeleteLesson && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = onDeleteLesson({
                                        planId: activePlan.id,
                                        dayOfWeek: day.dayOfWeek,
                                        lessonId: lesson.id,
                                      });
                                      onFeedback?.({
                                        type: res.ok ? 'ok' : 'err',
                                        text:
                                          res.message ||
                                          (res.ok ? 'Đã xóa tiết học.' : 'Không xóa được tiết học.'),
                                      });
                                    }}
                                    aria-label={`Xóa tiết ${lesson.subject} (${day.dayLabelVi})`}
                                    title="Xóa tiết học này"
                                    className="min-h-[28px] min-w-[28px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                            {lesson.subjectVi && (
                              <div className="text-[11px] font-medium text-slate-500">
                                {lesson.subjectVi}
                              </div>
                            )}

                            {/* Đánh dấu Kiểm tra định kỳ (màu + chữ rõ ràng) */}
                            {lesson.isSummativeTest && (
                              <div className="mt-1 text-[11px] font-bold text-rose-700">
                                ★ Kiểm tra định kỳ / Summative Test
                              </div>
                            )}

                            {/* Nội dung học song ngữ */}
                            <p
                              className={`mt-1.5 text-xs leading-relaxed whitespace-pre-line ${
                                lesson.isSummativeTest
                                  ? 'font-bold text-rose-900'
                                  : 'font-semibold text-slate-800'
                              }`}
                            >
                              {lesson.contentEn}
                            </p>
                            {lesson.contentVi && (
                              <p className="mt-1 text-xs italic text-slate-600 leading-relaxed whitespace-pre-line">
                                {lesson.contentVi}
                              </p>
                            )}

                            {/* Bài tập về nhà & Hỗ trợ phụ huynh */}
                            {lesson.assignments && (
                              <div className="mt-2 text-[11px] text-slate-700 leading-snug bg-teal-50/70 rounded-lg px-2.5 py-1.5">
                                <span className="font-bold text-teal-900">Bài tập về nhà: </span>
                                {lesson.assignments}
                              </div>
                            )}
                            {lesson.parentsSupport && (
                              <div className="mt-1.5 text-[11px] text-[#6b4258] leading-snug bg-pink-50/70 rounded-lg px-2.5 py-1.5">
                                <span className="font-bold text-[#9d174d]">Phụ huynh hỗ trợ: </span>
                                {lesson.parentsSupport}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* PHẦN HÌNH ẢNH MINH HỌA & GHI CHÚ NHỎ DƯỚI NỘI DUNG HỌC TẬP */}
                    {(hasEnrichment || editable) && (
                      <div className="pt-3 mt-auto border-t border-dashed border-pink-200/90 space-y-2.5">
                        {day.teacherNote && (
                          <div className="rounded-xl bg-[#fff7fa] border border-pink-200/80 px-2.5 py-2 space-y-0.5">
                            <div className="flex items-center gap-1 text-[11px] font-bold text-[#9d174d]">
                              <StickyNote className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              Ghi chú bài học của cô
                            </div>
                            <p className="text-xs font-medium text-[#4a2b3d] leading-relaxed whitespace-pre-line">
                              {day.teacherNote}
                            </p>
                          </div>
                        )}

                        {day.illustrations && day.illustrations.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-bold text-slate-600">
                              Hình ảnh minh họa ({day.illustrations.length})
                            </div>
                            <div
                              className={`grid gap-1.5 ${
                                day.illustrations.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                              }`}
                            >
                              {day.illustrations.map((img) => (
                                <button
                                  key={img.id}
                                  type="button"
                                  onClick={() =>
                                    setLightbox({
                                      url: img.dataUrl,
                                      caption: img.caption || `Ảnh minh họa ${day.dayLabelVi}`,
                                      dayLabel: `${day.dayLabelVi}${day.dateLabel ? ` (${day.dateLabel})` : ''}`,
                                    })
                                  }
                                  aria-label={`Phóng to ảnh minh họa ${img.caption || day.dayLabelVi}`}
                                  className="group relative rounded-xl overflow-hidden border border-pink-200/80 bg-slate-100 text-left focus-visible:outline-2 focus-visible:outline-pink-600"
                                >
                                  <img
                                    src={img.dataUrl}
                                    alt={img.caption || `Minh họa bài học ${day.dayLabelVi}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-24 object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                  />
                                  <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center opacity-85 group-hover:opacity-100">
                                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                                  </span>
                                  {img.caption && (
                                    <div className="px-2 py-1 text-[10px] font-semibold text-slate-700 bg-white truncate">
                                      {img.caption}
                                    </div>
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {editable && onUpdateDayEnrichment && (
                          <button
                            type="button"
                            onClick={() => openDayEditor(activePlan.id, day)}
                            aria-label={`Cập nhật ghi chú và ảnh minh họa ${day.dayLabelVi}`}
                            className="w-full min-h-[40px] rounded-xl border border-dashed border-pink-300 bg-white hover:bg-pink-50 px-2.5 py-2 text-xs font-bold text-[#9d174d] inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <PencilLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {hasEnrichment ? 'Sửa ghi chú / Ảnh' : 'Thêm ghi chú / Ảnh minh họa'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Chân bảng gọn gàng */}
        <div className="px-5 py-2.5 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
          <span>Phụ huynh vui lòng theo dõi kế hoạch học tập từng ngày cùng con</span>
          {activePlan.dateRangeLabel && (
            <span className="tabular-nums">{activePlan.dateRangeLabel}</span>
          )}
        </div>
      </div>

      {/* Modal cập nhật Ghi chú & Hình ảnh minh họa cho từng ngày (Giáo viên) */}
      {editingDay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Cập nhật ghi chú và ảnh minh họa ${editingDay.day.dayLabelVi}`}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingDay(null)}
        >
          <form
            onSubmit={handleSaveDayEnrichment}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-pink-200 shadow-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#1d7066]">
                  {editingDay.day.dayLabelVi} · {editingDay.day.dayLabelEn}
                  {editingDay.day.dateLabel ? ` (${editingDay.day.dateLabel})` : ''}
                </div>
                <h3 className="text-lg font-bold text-[#3b1d2e]">
                  Cập nhật ghi chú & hình ảnh minh họa bài học
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                aria-label="Đóng hộp cập nhật ghi chú và ảnh"
                className="min-h-[40px] min-w-[40px] rounded-full bg-pink-50 hover:bg-pink-100 text-[#9d174d] flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="day-enrichment-note"
                className="block text-xs font-bold text-[#7c5268] mb-1.5"
              >
                Ghi chú nhỏ dưới nội dung học tập (dặn dò từ vựng, bài tập, chuẩn bị đồ dùng)
              </label>
              <textarea
                id="day-enrichment-note"
                rows={3}
                value={editingDay.note}
                onChange={(e) =>
                  setEditingDay((prev) => (prev ? { ...prev, note: e.target.value } : null))
                }
                placeholder="Ví dụ: Các con ôn kỹ phần từ vựng Unit 4 và xem sơ đồ tư duy cô đính kèm bên dưới nhé!"
                className="w-full rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2.5 text-sm font-medium text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#7c5268]">
                  Hình ảnh minh họa bài học ({editingDay.illustrations.length}/6 ảnh)
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 min-h-[38px] rounded-full bg-pink-100 hover:bg-pink-200 px-3.5 py-1.5 text-xs font-bold text-pink-800 transition-colors">
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  {uploadingImages ? 'Đang nén ảnh...' : 'Tải thêm ảnh'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingImages || editingDay.illustrations.length >= 6}
                    className="sr-only"
                    onChange={(e) => {
                      handleAddIllustrationFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {editingDay.illustrations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-pink-200 bg-[#fffafd] p-4 text-center text-xs font-semibold text-[#7c5268]">
                  Chưa có ảnh minh họa nào cho ngày này. Cô có thể tải ảnh chụp bảng, sơ đồ bài học hoặc phiếu ôn tập.
                </div>
              ) : (
                <div className="space-y-2">
                  {editingDay.illustrations.map((img, idx) => (
                    <div
                      key={img.id}
                      className="rounded-2xl border border-pink-200 bg-[#fffafd] p-2.5 flex items-center gap-3"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.caption || `Ảnh ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-pink-100"
                      />
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor={`ill-cap-${img.id}`}
                          className="block text-[10px] font-bold text-[#7c5268] mb-1"
                        >
                          Chú thích ảnh
                        </label>
                        <input
                          id={`ill-cap-${img.id}`}
                          type="text"
                          value={img.caption}
                          onChange={(e) =>
                            setEditingDay((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    illustrations: prev.illustrations.map((it) =>
                                      it.id === img.id ? { ...it, caption: e.target.value } : it
                                    ),
                                  }
                                : null
                            )
                          }
                          placeholder="Mô tả ngắn nội dung ảnh..."
                          className="w-full min-h-[36px] rounded-xl border border-pink-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingDay((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  illustrations: prev.illustrations.filter((it) => it.id !== img.id),
                                }
                              : null
                          )
                        }
                        aria-label={`Xóa ảnh minh họa ${idx + 1}`}
                        className="min-h-[38px] min-w-[38px] rounded-full text-rose-600 hover:bg-rose-100 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="submit"
                disabled={uploadingImages}
                className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 disabled:opacity-50 px-5 py-2.5 text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                Lưu ghi chú & ảnh minh họa
              </button>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="min-h-[46px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2.5 text-sm font-bold text-pink-800 transition-colors"
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox phóng to ảnh minh họa bài học */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem phóng to hình ảnh minh họa bài học"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-w-3xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-950 flex items-center justify-center">
              <img
                src={lightbox.url}
                alt={lightbox.caption}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng xem ảnh phóng to"
                className="absolute top-3 right-3 w-11 h-11 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#3b1d2e]">{lightbox.caption}</div>
                <div className="text-xs font-semibold text-[#7c5268]">{lightbox.dayLabel}</div>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="min-h-[40px] rounded-full bg-pink-100 hover:bg-pink-200 px-4 py-1.5 text-xs font-bold text-pink-800"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
