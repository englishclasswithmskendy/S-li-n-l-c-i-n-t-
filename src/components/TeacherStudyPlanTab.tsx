import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { triggerBlobDownload, XLSX_MIME_TYPE } from '../core/gradeParser';
import { compressImageFile } from '../core/imageCompress';
import {
  buildSampleStudyPlanWorkbookBuffer,
  classifyStudyPlanFile,
  createEmptyFiveDays,
  MAX_STUDY_PLAN_FILE_BYTES,
  normalizeScannedStudyPlan,
  parseStudyPlanWorkbookBuffer,
  ScannedStudyPlanDraft,
  StudyPlanDay,
  StudyPlanIllustration,
  StudyPlanSourceType,
  WeeklyStudyPlanRecord,
} from '../core/studyPlanParser';
import { WeeklyStudyPlanBoard } from './WeeklyStudyPlanBoard';

interface TeacherStudyPlanTabProps {
  classId: string;
  studyPlans: WeeklyStudyPlanRecord[];
  isOwner: boolean;
  onSaveStudyPlan: (payload: {
    id?: string;
    title: string;
    subtitle?: string;
    termNumber: number;
    weekNumber: number;
    dateRangeLabel: string;
    holidayBanner?: string;
    sourceType: StudyPlanSourceType;
    sourceFileName: string;
    days: StudyPlanDay[];
  }) => { ok: boolean; message?: string };
  onUpdateDayEnrichment: (payload: {
    planId: string;
    dayOfWeek: 2 | 3 | 4 | 5 | 6;
    teacherNote: string;
    illustrations: StudyPlanIllustration[];
  }) => { ok: boolean; message?: string };
  onDeleteStudyPlan: (planId: string) => { ok: boolean; message?: string };
  onDeleteStudyPlanLesson: (payload: {
    planId: string;
    dayOfWeek: 2 | 3 | 4 | 5 | 6;
    lessonId: string;
  }) => { ok: boolean; message?: string };
  onResetStudyPlans: () => { ok: boolean; message: string };
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

export const TeacherStudyPlanTab: React.FC<TeacherStudyPlanTabProps> = ({
  classId,
  studyPlans,
  isOwner,
  onSaveStudyPlan,
  onUpdateDayEnrichment,
  onDeleteStudyPlan,
  onDeleteStudyPlanLesson,
  onResetStudyPlans,
  onFeedback,
}) => {
  const [scanning, setScanning] = useState(false);
  const [scanStatusText, setScanStatusText] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ScannedStudyPlanDraft | null>(null);
  const [activeDraftDay, setActiveDraftDay] = useState<2 | 3 | 4 | 5 | 6>(2);
  const [uploadingDraftImg, setUploadingDraftImg] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const handleDownloadSampleExcel = () => {
    const buf = buildSampleStudyPlanWorkbookBuffer();
    triggerBlobDownload(
      new Uint8Array(buf),
      `KeHoachHocTap_Tuan8_${classId}.xlsx`,
      XLSX_MIME_TYPE
    );
    onFeedback({
      type: 'ok',
      text: `Đã tải file Excel mẫu KeHoachHocTap_Tuan8_${classId}.xlsx. Cô có thể điền nội dung học tập từng ngày rồi tải lên quét tự động!`,
    });
  };

  const handleLoadSampleExcelDraft = () => {
    setScanError(null);
    const buf = buildSampleStudyPlanWorkbookBuffer();
    const parsed = parseStudyPlanWorkbookBuffer(buf, `KeHoachHocTap_Tuan8_${classId}.xlsx`);
    setDraft(parsed);
    setActiveDraftDay(2);
    onFeedback({
      type: 'ok',
      text: 'Đã quét xong file Excel mẫu (Tuần 8 · Kỳ 2)! Cô kiểm tra từng ngày, bổ sung ghi chú/ảnh minh họa rồi bấm Đăng lên sổ phụ huynh.',
    });
  };

  const handleStartBlankDraft = () => {
    setScanError(null);
    setDraft({
      title: `Kế hoạch học tập tuần mới · Lớp ${classId}`,
      subtitle: `Phiếu báo bài & Kế hoạch học tập tuần · Lớp ${classId}`,
      termNumber: 2,
      weekNumber: 8,
      dateRangeLabel: '',
      holidayBanner: '',
      sourceType: 'manual',
      sourceFileName: 'NhapThuCong',
      days: createEmptyFiveDays(),
      warnings: [],
    });
    setActiveDraftDay(2);
  };

  const handleSelectPlanFile = async (file: File | null) => {
    if (!file) return;
    setScanError(null);

    const check = classifyStudyPlanFile(file.name, file.type);
    if (!check.ok) {
      setScanError(check.message || 'Định dạng tệp chưa được hỗ trợ.');
      onFeedback({ type: 'err', text: check.message || 'Định dạng tệp chưa được hỗ trợ.' });
      return;
    }

    if (file.size > MAX_STUDY_PLAN_FILE_BYTES) {
      const msg = 'Tệp vượt quá 10 MB. Cô vui lòng nén nhẹ tệp trước khi tải lên nhé.';
      setScanError(msg);
      onFeedback({ type: 'err', text: msg });
      return;
    }

    setScanning(true);
    try {
      if (check.kind === 'excel') {
        setScanStatusText('Đang đọc bảng kế hoạch học tập từ file Excel...');
        const buf = await file.arrayBuffer();
        const parsed = parseStudyPlanWorkbookBuffer(buf, file.name);
        setDraft(parsed);
        setActiveDraftDay(2);
        onFeedback({
          type: 'ok',
          text: `Đã quét xong file Excel "${file.name}"! Cô kiểm tra lại các ngày học rồi bấm Đăng nhé.`,
        });
        return;
      }

      // PDF hoặc Hình ảnh -> Gửi lên máy chủ quét AI đa phương thức (/api/study-plan/scan)
      setScanStatusText(
        check.kind === 'pdf'
          ? 'Đang quét nội dung kế hoạch học tập từ tệp PDF...'
          : 'Đang nén ảnh và quét kế hoạch học tập từ hình ảnh...'
      );

      let base64Data = '';
      let mimeToSend = check.normalizedMime;

      if (check.kind === 'image') {
        const compressed = await compressImageFile(file, 1600, 0.88);
        base64Data = compressed.base64;
        mimeToSend = 'image/jpeg';
      } else {
        base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Không thể đọc tệp PDF từ máy.'));
          reader.readAsDataURL(file);
        });
      }

      const resp = await fetch('/api/study-plan/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: mimeToSend,
          base64Data,
        }),
      });

      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok || !json?.plan) {
        const errMsg =
          json?.message ||
          `Máy chủ không thể quét tệp (mã lỗi ${resp.status}). Cô vui lòng thử lại hoặc dùng file Excel.`;
        setScanError(errMsg);
        onFeedback({ type: 'err', text: errMsg });
        return;
      }

      const sourceKind: 'pdf' | 'image' = check.kind === 'pdf' ? 'pdf' : 'image';
      const normalized = normalizeScannedStudyPlan(json.plan, sourceKind, file.name);
      setDraft(normalized);
      setActiveDraftDay(2);
      onFeedback({
        type: 'ok',
        text: `Đã quét thành công kế hoạch học tập từng ngày từ "${file.name}"! Cô rà soát lại và thêm ảnh minh họa hoặc ghi chú bài học nếu cần.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Lỗi không xác định khi quét tệp kế hoạch.';
      setScanError(msg);
      onFeedback({ type: 'err', text: msg });
    } finally {
      setScanning(false);
      setScanStatusText('');
    }
  };

  const updateDraftDay = (
    dow: 2 | 3 | 4 | 5 | 6,
    updater: (day: StudyPlanDay) => StudyPlanDay
  ) => {
    setDraft((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        days: prev.days.map((d) => (d.dayOfWeek === dow ? updater(d) : d)),
      };
    });
  };

  const handleAddDraftIllustrations = async (dow: 2 | 3 | 4 | 5 | 6, files: FileList | null) => {
    if (!files || files.length === 0 || !draft) return;
    const currentDay = draft.days.find((d) => d.dayOfWeek === dow);
    if (!currentDay) return;
    setUploadingDraftImg(true);
    try {
      const slots = Math.max(0, 6 - currentDay.illustrations.length);
      const compressed = await Promise.all(
        Array.from(files)
          .slice(0, slots)
          .map((f) => compressImageFile(f, 1280, 0.84))
      );
      const nextImgs: StudyPlanIllustration[] = compressed.map((c, idx) => ({
        id: `d_ill_${dow}_${Date.now()}_${idx}`,
        caption: c.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        dataUrl: c.base64,
        fileName: c.name,
      }));
      updateDraftDay(dow, (d) => ({
        ...d,
        illustrations: [...d.illustrations, ...nextImgs],
      }));
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi nén ảnh minh họa.',
      });
    } finally {
      setUploadingDraftImg(false);
    }
  };

  const handlePublishDraft = () => {
    if (!draft) return;
    const res = onSaveStudyPlan({
      title: draft.title,
      subtitle: draft.subtitle,
      termNumber: draft.termNumber,
      weekNumber: draft.weekNumber,
      dateRangeLabel: draft.dateRangeLabel,
      holidayBanner: draft.holidayBanner,
      sourceType: draft.sourceType,
      sourceFileName: draft.sourceFileName,
      days: draft.days,
    });
    onFeedback({
      type: res.ok ? 'ok' : 'err',
      text: res.message || (res.ok ? 'Đã đăng kế hoạch học tập tuần!' : 'Không thể đăng kế hoạch.'),
    });
    if (res.ok) {
      setDraft(null);
    }
  };

  const activeDayObj = draft?.days.find((d) => d.dayOfWeek === activeDraftDay) || null;

  return (
    <div className="space-y-5">
      {/* PHẦN 1: TẢI LÊN & QUÉT KẾ HOẠCH HỌC TẬP TUẦN (EXCEL / PDF / HÌNH ẢNH) */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-2">
              <ScanSearch className="w-5 h-5 text-pink-600 shrink-0" aria-hidden="true" />
              Tải lên & Quét Kế hoạch học tập tuần (Excel / PDF / Hình ảnh)
            </h2>
            <p className="mt-1 text-sm font-medium text-[#6b4258]">
              Hỗ trợ tải tệp <strong>Excel (.xlsx, .xls)</strong>, <strong>PDF (.pdf)</strong> hoặc{' '}
              <strong>Hình ảnh (.png, .jpg, .webp)</strong> phiếu báo bài tuần. Hệ thống tự tách lịch
              từng ngày (Thứ 2 – Thứ 6) kèm vùng cập nhật hình ảnh minh họa và ghi chú bài học bên dưới.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadSampleExcel}
              className="min-h-[42px] rounded-full bg-white border border-pink-300 hover:bg-pink-50 px-3.5 py-2 text-xs font-bold text-pink-800 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Tải Excel mẫu
            </button>
            <button
              type="button"
              onClick={handleLoadSampleExcelDraft}
              className="min-h-[42px] rounded-full bg-pink-100 hover:bg-pink-200 px-3.5 py-2 text-xs font-bold text-pink-900 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Thử quét Excel mẫu (Tuần 8)
            </button>
          </div>
        </div>

        {/* Khung chọn file */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          <label
            htmlFor="study-plan-file-input"
            className={`lg:col-span-3 cursor-pointer rounded-2xl border-2 border-dashed px-5 py-5 flex flex-col sm:flex-row items-center justify-center gap-3 text-sm font-bold transition-colors min-h-[76px] ${
              scanning
                ? 'border-teal-400 bg-teal-50/70 text-teal-900 cursor-wait'
                : 'border-pink-300 bg-[#fff7fa] hover:bg-pink-50 text-pink-800'
            }`}
          >
            {scanning ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0 text-teal-700" aria-hidden="true" />
                <span>{scanStatusText || 'Đang quét thông tin kế hoạch học tập...'}</span>
              </>
            ) : (
              <>
                <Upload className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-center sm:text-left">
                  Chọn tệp Kế hoạch tuần: Excel (.xlsx), PDF (.pdf) hoặc Hình ảnh (.png, .jpg) · tối đa 10 MB
                </span>
              </>
            )}
            <input
              id="study-plan-file-input"
              type="file"
              disabled={scanning}
              accept=".xlsx,.xls,application/pdf,.pdf,image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                handleSelectPlanFile(f);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            onClick={handleStartBlankDraft}
            className="min-h-[76px] rounded-2xl border border-pink-200 bg-white hover:bg-[#fff7fa] px-4 py-3 text-xs font-bold text-[#6b4258] flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <Plus className="w-4 h-4 text-pink-600" aria-hidden="true" />
            <span>Tạo khung tuần trống</span>
          </button>
        </div>

        {/* Ghi chú định dạng ngắn gọn */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#7c5268]">
          <span className="inline-flex items-center gap-1">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            Excel: Quét bảng tức thì
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
            PDF & Hình ảnh: Tự nhận diện môn học, ngày lễ & bài kiểm tra
          </span>
        </div>

        {scanError && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{scanError}</span>
          </div>
        )}

        {/* PHẦN 2: BẢN NHÁP SAU KHI QUÉT — CHỈNH SỬA TỪNG NGÀY, THÊM GHI CHÚ & ẢNH MINH HỌA TRƯỚC KHI ĐĂNG */}
        {draft && (
          <div className="pt-4 border-t border-pink-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#1c314e]">
                  Kết quả quét kế hoạch học tập ({draft.sourceFileName})
                </h3>
                <p className="text-xs font-semibold text-[#7c5268]">
                  Cô rà soát nội dung từng ngày, bổ sung ghi chú bài học hoặc ảnh minh họa rồi bấm Đăng lên sổ phụ huynh.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="min-h-[38px] rounded-full bg-slate-100 hover:bg-slate-200 px-3.5 py-1.5 text-xs font-bold text-slate-700"
              >
                Hủy bản nháp
              </button>
            </div>

            {draft.warnings.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
                {draft.warnings.join(' ')}
              </div>
            )}

            {/* Thông tin chung của tuần */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label htmlFor="draft-plan-title" className="block text-xs font-bold text-[#7c5268] mb-1">
                  Tiêu đề kế hoạch tuần
                </label>
                <input
                  id="draft-plan-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-pink-200 bg-[#fffafd] px-3 py-2 text-sm font-bold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="draft-plan-term" className="block text-xs font-bold text-[#7c5268] mb-1">
                    Kỳ học
                  </label>
                  <select
                    id="draft-plan-term"
                    value={draft.termNumber}
                    onChange={(e) => setDraft({ ...draft, termNumber: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-xl border border-pink-200 bg-[#fffafd] px-2.5 py-2 text-sm font-bold text-[#3b1d2e]"
                  >
                    {[1, 2, 3, 4].map((t) => (
                      <option key={t} value={t}>
                        Kỳ {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="draft-plan-week" className="block text-xs font-bold text-[#7c5268] mb-1">
                    Tuần
                  </label>
                  <select
                    id="draft-plan-week"
                    value={draft.weekNumber}
                    onChange={(e) => setDraft({ ...draft, weekNumber: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-xl border border-pink-200 bg-[#fffafd] px-2.5 py-2 text-sm font-bold text-[#3b1d2e]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((w) => (
                      <option key={w} value={w}>
                        Tuần {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="draft-plan-range" className="block text-xs font-bold text-[#7c5268] mb-1">
                  Từ ngày – Đến ngày
                </label>
                <input
                  id="draft-plan-range"
                  type="text"
                  value={draft.dateRangeLabel}
                  onChange={(e) => setDraft({ ...draft, dateRangeLabel: e.target.value })}
                  placeholder="30/11/2026 – 04/12/2026"
                  className="w-full min-h-[42px] rounded-xl border border-pink-200 bg-[#fffafd] px-3 py-2 text-sm font-semibold tabular-nums focus:border-pink-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Thanh chọn ngày Thứ 2 -> Thứ 6 trong bản nháp */}
            <div
              className="grid grid-cols-5 gap-1.5 sm:gap-2"
              role="tablist"
              aria-label="Chọn ngày chỉnh sửa trong bản nháp"
            >
              {draft.days.map((d) => {
                const active = d.dayOfWeek === activeDraftDay;
                return (
                  <button
                    key={d.dayOfWeek}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveDraftDay(d.dayOfWeek)}
                    className={`min-h-[54px] rounded-2xl border px-2 py-2 text-center transition-colors tabular-nums ${
                      active
                        ? d.isHoliday
                          ? 'bg-[#9a5b0d] border-[#9a5b0d] text-white'
                          : 'bg-[#1d7066] border-[#1d7066] text-white'
                        : 'bg-white border-pink-200 text-[#3b1d2e] hover:bg-pink-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{d.dayLabelVi}</div>
                    <div
                      className={`text-[10px] font-semibold mt-0.5 ${
                        active ? 'text-white/90' : 'text-[#7c5268]'
                      }`}
                    >
                      {d.isHoliday ? 'Nghỉ lễ' : `${d.lessons.length} tiết`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Trình chỉnh sửa chi tiết cho ngày đang chọn trong bản nháp */}
            {activeDayObj && (
              <div className="rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-bold text-[#1c314e]">
                      {activeDayObj.dayLabelVi} · {activeDayObj.dayLabelEn}
                    </span>
                    <input
                      type="text"
                      aria-label={`Ngày tháng của ${activeDayObj.dayLabelVi}`}
                      value={activeDayObj.dateLabel}
                      onChange={(e) =>
                        updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                          ...d,
                          dateLabel: e.target.value,
                        }))
                      }
                      placeholder="vd 30/11"
                      className="w-24 min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold tabular-nums"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#7c3f05] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeDayObj.isHoliday}
                      onChange={(e) =>
                        updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                          ...d,
                          isHoliday: e.target.checked,
                          holidayTitle: e.target.checked ? d.holidayTitle || 'NGHỈ LỄ' : '',
                        }))
                      }
                      className="w-4 h-4 accent-amber-600 rounded"
                    />
                    Đánh dấu ngày Nghỉ lễ (School closed)
                  </label>
                </div>

                {activeDayObj.isHoliday ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#7c3f05] mb-1">
                        Tiêu đề ngày nghỉ
                      </label>
                      <input
                        type="text"
                        value={activeDayObj.holidayTitle || ''}
                        onChange={(e) =>
                          updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                            ...d,
                            holidayTitle: e.target.value,
                          }))
                        }
                        placeholder="NGHỈ LỄ"
                        className="w-full min-h-[40px] rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#7c3f05] mb-1">
                        Mô tả ngày lễ
                      </label>
                      <input
                        type="text"
                        value={activeDayObj.holidaySubtitle || ''}
                        onChange={(e) =>
                          updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                            ...d,
                            holidaySubtitle: e.target.value,
                          }))
                        }
                        placeholder="Ngày Văn hóa Việt Nam · Vietnamese Culture Day"
                        className="w-full min-h-[40px] rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeDayObj.lessons.map((lesson, idx) => (
                      <div
                        key={lesson.id}
                        className="rounded-xl bg-white border border-slate-200 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            aria-label={`Môn học tiết ${idx + 1}`}
                            value={lesson.subject}
                            onChange={(e) =>
                              updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                ...d,
                                lessons: d.lessons.map((l) =>
                                  l.id === lesson.id ? { ...l, subject: e.target.value } : l
                                ),
                              }))
                            }
                            placeholder="Môn học (vd English ESL+)"
                            className="flex-1 min-w-[140px] min-h-[36px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-[#14534c]"
                          />
                          <input
                            type="text"
                            aria-label={`Tiết học ${idx + 1}`}
                            value={lesson.period}
                            onChange={(e) =>
                              updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                ...d,
                                lessons: d.lessons.map((l) =>
                                  l.id === lesson.id ? { ...l, period: e.target.value } : l
                                ),
                              }))
                            }
                            placeholder="Tiết (vd 4 - 5)"
                            className="w-28 min-h-[36px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                          />
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(lesson.isSummativeTest)}
                              onChange={(e) =>
                                updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                  ...d,
                                  lessons: d.lessons.map((l) =>
                                    l.id === lesson.id
                                      ? { ...l, isSummativeTest: e.target.checked }
                                      : l
                                  ),
                                }))
                              }
                              className="w-3.5 h-3.5 accent-rose-600"
                            />
                            Kiểm tra định kỳ
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                ...d,
                                lessons: d.lessons.filter((l) => l.id !== lesson.id),
                              }))
                            }
                            aria-label={`Xóa môn ${lesson.subject}`}
                            className="min-h-[34px] min-w-[34px] rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <textarea
                            rows={2}
                            aria-label={`Nội dung tiếng Anh môn ${lesson.subject}`}
                            value={lesson.contentEn}
                            onChange={(e) =>
                              updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                ...d,
                                lessons: d.lessons.map((l) =>
                                  l.id === lesson.id ? { ...l, contentEn: e.target.value } : l
                                ),
                              }))
                            }
                            placeholder="Nội dung học chính (English / Tiếng Việt)..."
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
                          />
                          <textarea
                            rows={2}
                            aria-label={`Dịch tiếng Việt môn ${lesson.subject}`}
                            value={lesson.contentVi || ''}
                            onChange={(e) =>
                              updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                ...d,
                                lessons: d.lessons.map((l) =>
                                  l.id === lesson.id ? { ...l, contentVi: e.target.value } : l
                                ),
                              }))
                            }
                            placeholder="Giải thích / bản dịch tiếng Việt (nếu có)..."
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
                          />
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                          ...d,
                          lessons: [
                            ...d.lessons,
                            {
                              id: `lsn_new_${Date.now()}`,
                              period: '',
                              subject: 'English ESL',
                              contentEn: '',
                              contentVi: '',
                              isSummativeTest: false,
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl border border-dashed border-teal-400 bg-white hover:bg-teal-50 px-3 py-1.5 text-xs font-bold text-[#14534c]"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Thêm tiết học cho {activeDayObj.dayLabelVi}
                    </button>
                  </div>
                )}

                {/* Ghi chú bài học & Ảnh minh họa ngay dưới nội dung ngày của bản nháp */}
                <div className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`draft-note-${activeDayObj.dayOfWeek}`}
                      className="block text-xs font-bold text-[#9d174d] mb-1"
                    >
                      Ghi chú nhỏ bài học ({activeDayObj.dayLabelVi})
                    </label>
                    <textarea
                      id={`draft-note-${activeDayObj.dayOfWeek}`}
                      rows={2}
                      value={activeDayObj.teacherNote}
                      onChange={(e) =>
                        updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                          ...d,
                          teacherNote: e.target.value,
                        }))
                      }
                      placeholder="Nhập dặn dò nhỏ dưới nội dung học tập ngày này..."
                      className="w-full rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-[#9d174d]">
                        Ảnh minh họa ({activeDayObj.illustrations.length}/6)
                      </span>
                      <label className="cursor-pointer inline-flex items-center gap-1 rounded-full bg-pink-100 hover:bg-pink-200 px-3 py-1 text-[11px] font-bold text-pink-800">
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        {uploadingDraftImg ? 'Đang nén...' : 'Thêm ảnh'}
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="sr-only"
                          onChange={(e) => {
                            handleAddDraftIllustrations(activeDayObj.dayOfWeek, e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    {activeDayObj.illustrations.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-pink-200 bg-white px-3 py-3 text-xs font-medium text-[#7c5268] text-center">
                        Chưa đính kèm ảnh minh họa cho {activeDayObj.dayLabelVi}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {activeDayObj.illustrations.map((img) => (
                          <div
                            key={img.id}
                            className="relative w-16 h-16 rounded-xl overflow-hidden border border-pink-200"
                          >
                            <img
                              src={img.dataUrl}
                              alt={img.caption}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftDay(activeDayObj.dayOfWeek, (d) => ({
                                  ...d,
                                  illustrations: d.illustrations.filter((x) => x.id !== img.id),
                                }))
                              }
                              aria-label="Gỡ ảnh minh họa"
                              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center text-[10px]"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handlePublishDraft}
                className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-6 py-2.5 text-sm font-bold text-white transition-colors"
              >
                Đăng kế hoạch học tập tuần lên sổ phụ huynh
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="min-h-[46px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2.5 text-sm font-bold text-pink-800"
              >
                Đóng bản nháp
              </button>
            </div>
          </div>
        )}
      </section>

      {/* PHẦN 3: BẢNG KẾ HOẠCH HỌC TẬP TUẦN ĐÃ ĐĂNG (GIÁO VIÊN CẬP NHẬT TRỰC TIẾP GHI CHÚ & ẢNH MINH HỌA TỪNG NGÀY) */}
      <div className="space-y-3">
        <div className="px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-base font-bold text-[#9d174d]">
              Kế hoạch học tập tuần lớp {classId} ({studyPlans.length})
            </h3>
            <p className="text-xs font-semibold text-[#7c5268]">
              Bấm “Sửa ghi chú / Ảnh” dưới mỗi ngày hoặc bấm biểu tượng thùng rác cạnh từng tiết học không cần thiết.
            </p>
          </div>
          <button
            type="button"
            disabled={!isOwner || studyPlans.length === 0}
            onClick={() => setConfirmResetAll(true)}
            aria-label={`Reset và xóa tất cả kế hoạch học tập tuần lớp ${classId}`}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              !isOwner || studyPlans.length === 0
                ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
            }`}
          >
            {!isOwner ? (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Reset KH tuần (Chỉ Owner)
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset / Xóa tất cả KH tuần
              </>
            )}
          </button>
        </div>

        <WeeklyStudyPlanBoard
          plans={studyPlans}
          classId={classId}
          editable
          onUpdateDayEnrichment={onUpdateDayEnrichment}
          onDeletePlan={onDeleteStudyPlan}
          onDeleteLesson={onDeleteStudyPlanLesson}
          onFeedback={onFeedback}
        />
      </div>

      {/* Modal xác nhận Reset & Xóa toàn bộ kế hoạch học tập tuần */}
      {confirmResetAll && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-study-plans-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="reset-study-plans-title" className="text-lg font-bold text-rose-900">
                  Reset & Xóa toàn bộ Kế hoạch học tập tuần
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  Xóa sạch toàn bộ <strong>{studyPlans.length} kế hoạch học tập tuần</strong> (gồm ghi chú và ảnh minh họa bài học) của lớp {classId} để tạo mới từ đầu?
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const res = onResetStudyPlans();
                  onFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
                  setConfirmResetAll(false);
                }}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xóa tất cả ({studyPlans.length})
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetAll(false)}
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
