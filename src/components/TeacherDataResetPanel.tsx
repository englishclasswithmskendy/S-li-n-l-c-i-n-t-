import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import {
  buildUpcomingDeadlines,
  ResetAllMode,
  ResetAllResult,
  ResetSectionKey,
  ResetSectionResult,
  TeacherBootstrapResponse,
} from '../core/contactBookEngine';

export type ResetJumpTab = 'grades' | 'studyPlan' | 'comments' | 'calendar' | 'passwords';

interface TeacherDataResetPanelProps {
  data: TeacherBootstrapResponse;
  onResetSection: (section: ResetSectionKey) => ResetSectionResult;
  onResetAll: (payload: { mode: ResetAllMode; password: string }) => ResetAllResult;
  onNavigateTab?: (tab: ResetJumpTab, subTab?: 'school' | 'tasks') => void;
}

interface SectionConfig {
  key: ResetSectionKey;
  label: string;
  unit: string;
  count: number;
  description: string;
  warningDetail: string;
  dangerNote?: string;
  jumpTab: ResetJumpTab;
  jumpSubTab?: 'school' | 'tasks';
  jumpLabel: string;
  icon: React.ReactNode;
}

export const TeacherDataResetPanel: React.FC<TeacherDataResetPanelProps> = ({
  data,
  onResetSection,
  onResetAll,
  onNavigateTab,
}) => {
  const [confirmSection, setConfirmSection] = useState<SectionConfig | null>(null);
  const [confirmBulkMode, setConfirmBulkMode] = useState<ResetAllMode | null>(null);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmSection(null);
        setConfirmBulkMode(null);
        setConfirmPassword('');
        setShowConfirmPassword(false);
        setModalError('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isOwner = data.teacher.adminRole === 'OWNER';
  const upcomingDeadlinesCount = useMemo(
    () => buildUpcomingDeadlines(data.tasks, data.activities).length,
    [data.tasks, data.activities]
  );

  const sections: SectionConfig[] = useMemo(
    () => [
      {
        key: 'grades',
        label: 'Điểm các môn học',
        unit: 'bảng điểm môn',
        count: data.gradeCount,
        description: 'Xóa toàn bộ bảng điểm đã tải lên để nhập lại file Excel điểm mới.',
        warningDetail: `Xóa toàn bộ ${data.gradeCount} bảng điểm môn của lớp ${data.teacher.classId}. Danh sách học sinh và các mục khác vẫn được giữ nguyên.`,
        jumpTab: 'grades',
        jumpLabel: 'Nhập điểm mới',
        icon: <FileSpreadsheet className="w-5 h-5 text-pink-600" aria-hidden="true" />,
      },
      {
        key: 'studyPlans',
        label: 'Kế hoạch học tập tuần',
        unit: 'kế hoạch tuần',
        count: data.studyPlans.length,
        description: 'Xóa các phiếu kế hoạch tuần cũ (kèm ghi chú & ảnh minh họa bài học) để quét tuần mới.',
        warningDetail: `Xóa toàn bộ ${data.studyPlans.length} kế hoạch học tập tuần của lớp ${data.teacher.classId}.`,
        jumpTab: 'studyPlan',
        jumpLabel: 'Tải KH tuần mới',
        icon: <BookOpenCheck className="w-5 h-5 text-[#1d7066]" aria-hidden="true" />,
      },
      {
        key: 'comments',
        label: 'Nhận xét học sinh',
        unit: 'nhận xét',
        count: data.comments.length,
        description: 'Xóa toàn bộ nhận xét chung và nhận xét riêng của lớp để bắt đầu đợt nhận xét mới.',
        warningDetail: `Xóa toàn bộ ${data.comments.length} nhận xét đã đăng của lớp ${data.teacher.classId}.`,
        jumpTab: 'comments',
        jumpLabel: 'Viết nhận xét mới',
        icon: <MessageSquarePlus className="w-5 h-5 text-rose-600" aria-hidden="true" />,
      },
      {
        key: 'deadlines',
        label: 'Ghi chú deadline sắp tới',
        unit: 'mốc deadline',
        count: upcomingDeadlinesCount,
        description: 'Xóa toàn bộ các mốc ghi chú deadline sắp tới (gồm nhiệm vụ tuần và lịch kiểm tra/deadline).',
        warningDetail: `Xóa toàn bộ ${upcomingDeadlinesCount} mục ghi chú deadline sắp tới của lớp ${data.teacher.classId} (xóa nhiệm vụ tuần và các sự kiện đánh dấu deadline).`,
        jumpTab: 'calendar',
        jumpSubTab: 'school',
        jumpLabel: 'Xem & thêm deadline',
        icon: <Clock className="w-5 h-5 text-rose-600" aria-hidden="true" />,
      },
      {
        key: 'activities',
        label: 'Lịch hoạt động lớp ' + data.teacher.classId,
        unit: 'sự kiện',
        count: data.activities.length,
        description: 'Xóa các mốc sự kiện, lịch kiểm tra và nhắc deadline để lập lịch mới.',
        warningDetail: `Xóa toàn bộ ${data.activities.length} sự kiện trong lịch hoạt động lớp ${data.teacher.classId}.`,
        jumpTab: 'calendar',
        jumpSubTab: 'school',
        jumpLabel: 'Thêm sự kiện mới',
        icon: <CalendarClock className="w-5 h-5 text-amber-600" aria-hidden="true" />,
      },
      {
        key: 'tasks',
        label: 'Nhiệm vụ tuần',
        unit: 'nhiệm vụ',
        count: data.tasks.length,
        description: 'Xóa toàn bộ thẻ bài tập / ghi chú hạn nộp cũ để tạo danh sách nhiệm vụ tuần mới.',
        warningDetail: `Xóa toàn bộ ${data.tasks.length} nhiệm vụ tuần của lớp ${data.teacher.classId}.`,
        jumpTab: 'calendar',
        jumpSubTab: 'tasks',
        jumpLabel: 'Tạo nhiệm vụ mới',
        icon: <ClipboardList className="w-5 h-5 text-violet-600" aria-hidden="true" />,
      },
      {
        key: 'calendarDocs',
        label: 'File lịch Trường / Lớp (PDF & Ảnh)',
        unit: 'tài liệu lịch',
        count: data.calendarDocs.length,
        description: 'Xóa toàn bộ tệp PDF hoặc ảnh lịch năm học đã tải lên để thay bằng tệp mới.',
        warningDetail: `Xóa toàn bộ ${data.calendarDocs.length} tài liệu lịch PDF/Ảnh của lớp ${data.teacher.classId}.`,
        jumpTab: 'calendar',
        jumpSubTab: 'school',
        jumpLabel: 'Tải file lịch mới',
        icon: <FileText className="w-5 h-5 text-sky-600" aria-hidden="true" />,
      },
      {
        key: 'photos',
        label: 'Thư viện ảnh lớp học',
        unit: 'ảnh lớp',
        count: data.photos.length,
        description: 'Xóa toàn bộ ảnh hoạt động lớp học đã đăng để làm mới album ảnh.',
        warningDetail: `Xóa toàn bộ ${data.photos.length} ảnh lớp học đã lưu của lớp ${data.teacher.classId}.`,
        jumpTab: 'calendar',
        jumpSubTab: 'tasks',
        jumpLabel: 'Đăng ảnh mới',
        icon: <ImageIcon className="w-5 h-5 text-emerald-600" aria-hidden="true" />,
      },
      {
        key: 'students',
        label: 'Danh sách học sinh & Password',
        unit: 'học sinh',
        count: data.students.length,
        description: 'Xóa danh sách học sinh cũ để nhập danh sách lớp mới qua file Excel điểm.',
        warningDetail: `Xóa toàn bộ ${data.students.length} tài khoản học sinh lớp ${data.teacher.classId}.`,
        dangerNote:
          'Đồng thời xóa bảng điểm, nhận xét riêng, ảnh gắn thẻ của học sinh cũ và đăng xuất phụ huynh lớp này. Tài khoản giáo viên vẫn giữ nguyên.',
        jumpTab: 'grades',
        jumpLabel: 'Tải Excel tạo lớp mới',
        icon: <Users className="w-5 h-5 text-rose-700" aria-hidden="true" />,
      },
    ],
    [data, upcomingDeadlinesCount]
  );

  const totalContentCount =
    data.gradeCount +
    data.studyPlans.length +
    data.comments.length +
    data.activities.length +
    data.tasks.length +
    data.calendarDocs.length +
    data.photos.length;

  const totalAllCount = totalContentCount + data.students.length;

  const handleConfirmSectionReset = () => {
    if (!confirmSection) return;
    const res = onResetSection(confirmSection.key);
    if (!res.ok) {
      setModalError(res.message);
      return;
    }
    setConfirmSection(null);
    setModalError('');
  };

  const handleConfirmBulkReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmBulkMode) return;
    if (!confirmPassword) {
      setModalError('Vui lòng nhập mật khẩu tài khoản Owner để xác nhận.');
      return;
    }
    const res = onResetAll({
      mode: confirmBulkMode,
      password: confirmPassword,
    });
    if (!res.ok) {
      setModalError(res.message);
      return;
    }
    setConfirmBulkMode(null);
    setConfirmPassword('');
    setShowConfirmPassword(false);
    setModalError('');
  };

  return (
    <div className="space-y-5">
      {!isOwner && (
        <div
          role="status"
          className="rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm font-semibold text-amber-950"
        >
          <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            Tài khoản <strong>Giáo viên quản trị (Admin)</strong> chỉ được xóa từng hàng lẻ không cần thiết trong từng mục. Chức năng <strong>Reset / Xóa toàn mục</strong> và <strong>Xóa tổng toàn bộ dữ liệu trên website</strong> được bảo vệ và chỉ dành riêng cho tài khoản <strong>Owner (Chủ sở hữu)</strong>.
          </div>
        </div>
      )}

      {/* PHẦN 1: RESET / XÓA TỪNG PHẦN */}
      <section
        aria-labelledby="section-reset-heading"
        className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 id="section-reset-heading" className="text-lg font-bold text-[#9d174d] flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-pink-600" aria-hidden="true" />
              Reset & Xóa từng phần · Lớp {data.teacher.classId}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#6b4258] mt-1">
              Chọn đúng mục muốn làm trống để tạo dữ liệu mới từ đầu mà không làm mất các mục khác.
            </p>
          </div>
          <div className="rounded-2xl bg-[#fff7fa] border border-pink-200 px-3.5 py-2 text-xs font-bold text-[#9d174d] tabular-nums whitespace-nowrap shrink-0 self-start sm:self-center">
            Tổng đang lưu: {totalAllCount} bản ghi
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {sections.map((item) => {
            const isEmpty = item.count === 0;
            const isStudentSection = item.key === 'students';
            return (
              <div
                key={item.key}
                data-testid={`reset-card-${item.key}`}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isStudentSection
                    ? 'bg-rose-50/45 border-rose-200'
                    : 'bg-[#fffafd] border-pink-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-white border border-pink-100 flex items-center justify-center shrink-0 shadow-xs">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#3b1d2e]">{item.label}</h3>
                      <p className="text-xs font-medium text-[#6b4258] mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      data-testid={`reset-count-${item.key}`}
                      className={`text-lg font-extrabold tabular-nums leading-none ${
                        isEmpty ? 'text-[#a37d92]' : 'text-[#9d174d]'
                      }`}
                    >
                      {item.count}
                    </div>
                    <div className="text-[11px] font-semibold text-[#7c5268] mt-1">{item.unit}</div>
                  </div>
                </div>

                {item.dangerNote && (
                  <p className="text-[11px] font-semibold text-rose-800 bg-rose-100/70 rounded-xl px-3 py-2 leading-relaxed">
                    Lưu ý: {item.dangerNote}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-pink-100/80">
                  {onNavigateTab ? (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(item.jumpTab, item.jumpSubTab)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1d7066] hover:text-[#14554d] min-h-[38px] px-2"
                    >
                      <span>{item.jumpLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    disabled={isEmpty || !isOwner}
                    onClick={() => {
                      setModalError('');
                      setConfirmSection(item);
                    }}
                    aria-label={`Xóa & làm mới ${item.label}`}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold min-h-[40px] whitespace-nowrap transition-colors ${
                      isEmpty || !isOwner
                        ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                        : isStudentSection
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                    }`}
                  >
                    {!isOwner ? (
                      <>
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        Chỉ Owner
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {isEmpty ? 'Đã trống' : 'Xóa & làm mới'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* PHẦN 2: RESET / DELETE TỔNG */}
      <section
        aria-labelledby="bulk-wipe-heading"
        className="rounded-3xl bg-white border-2 border-rose-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(225,29,72,0.08)] space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-rose-700" aria-hidden="true" />
          </div>
          <div>
            <h2 id="bulk-wipe-heading" className="text-lg font-bold text-rose-900">
              Reset & Xóa tổng toàn bộ dữ liệu cũ
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#6b4258] mt-0.5 leading-relaxed">
              Dùng khi chuyển sang học kỳ mới hoặc nhận lớp mới. Tài khoản giáo viên ({data.teacher.displayName}) luôn được giữ nguyên sau khi xóa.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Option A: Reset nội dung, giữ danh sách học sinh */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wide text-amber-800">
                Chuyển kỳ học mới · Giữ sĩ số lớp
              </div>
              <h3 className="text-base font-bold text-[#3b1d2e]">
                Reset nội dung (giữ danh sách học sinh)
              </h3>
              <p className="text-xs font-medium text-[#5c364b] leading-relaxed">
                Xóa sạch <strong>{totalContentCount} bản ghi</strong> nội dung học tập (điểm số, kế hoạch tuần, nhận xét, lịch hoạt động, nhiệm vụ, file lịch PDF/Ảnh, ảnh lớp) nhưng <strong>giữ nguyên {data.students.length} học sinh và Password</strong> hiện tại.
              </p>
            </div>
            <button
              type="button"
              disabled={totalContentCount === 0 || !isOwner}
              onClick={() => {
                setModalError('');
                setConfirmPassword('');
                setShowConfirmPassword(false);
                setConfirmBulkMode('content_only');
              }}
              className="w-full min-h-[44px] rounded-full bg-amber-600 hover:bg-amber-700 disabled:bg-amber-200 disabled:text-amber-700/60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition-colors"
            >
              {!isOwner ? <Lock className="w-4 h-4" aria-hidden="true" /> : <RotateCcw className="w-4 h-4" aria-hidden="true" />}
              {!isOwner
                ? 'Chỉ Owner được phép'
                : totalContentCount === 0
                  ? 'Nội dung đã trống'
                  : 'Reset toàn bộ nội dung'}
            </button>
          </div>

          {/* Option B: Xóa tổng toàn bộ dữ liệu cũ */}
          <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/70 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wide text-rose-800">
                Làm mới hoàn toàn từ đầu · Năm học mới
              </div>
              <h3 className="text-base font-bold text-rose-950">
                Xóa tổng toàn bộ dữ liệu lớp {data.teacher.classId}
              </h3>
              <p className="text-xs font-medium text-rose-900/90 leading-relaxed">
                Xóa sạch toàn bộ <strong>{totalAllCount} bản ghi cũ</strong> bao gồm cả <strong>{data.students.length} học sinh</strong>, toàn bộ điểm số, kế hoạch tuần, nhận xét, lịch, nhiệm vụ, ảnh và đặt lại ngày bắt đầu năm học về mặc định.
              </p>
            </div>
            <button
              type="button"
              disabled={totalAllCount === 0 || !isOwner}
              onClick={() => {
                setModalError('');
                setConfirmPassword('');
                setShowConfirmPassword(false);
                setConfirmBulkMode('all');
              }}
              className="w-full min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 disabled:bg-rose-200 disabled:text-rose-700/60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition-colors"
            >
              {!isOwner ? <Lock className="w-4 h-4" aria-hidden="true" /> : <Trash2 className="w-4 h-4" aria-hidden="true" />}
              {!isOwner
                ? 'Chỉ Owner được phép'
                : totalAllCount === 0
                  ? 'Toàn bộ dữ liệu đã trống'
                  : 'Xóa tổng toàn bộ dữ liệu cũ'}
            </button>
          </div>
        </div>
      </section>

      {/* MODAL XÁC NHẬN RESET TỪNG PHẦN */}
      {confirmSection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-section-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="reset-section-modal-title" className="text-lg font-bold text-rose-900">
                  Xác nhận xóa mục "{confirmSection.label}"
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  {confirmSection.warningDetail}
                </p>
              </div>
            </div>

            {confirmSection.dangerNote && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-900 leading-relaxed">
                {confirmSection.dangerNote}
              </div>
            )}

            <p className="text-xs font-semibold text-[#7c5268]">
              Thao tác này không thể hoàn tác. Sau khi xóa, cô có thể tải lên hoặc tạo mới dữ liệu ngay.
            </p>

            {modalError && (
              <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-800">
                {modalError}
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleConfirmSectionReset}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xóa ngay ({confirmSection.count})
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmSection(null);
                  setModalError('');
                }}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN RESET / DELETE TỔNG */}
      {confirmBulkMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-all-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/70 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleConfirmBulkReset}
            className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-300 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="reset-all-modal-title" className="text-lg font-bold text-rose-900">
                  {confirmBulkMode === 'all'
                    ? `Xác nhận xóa tổng lớp ${data.teacher.classId}`
                    : `Xác nhận reset nội dung lớp ${data.teacher.classId}`}
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  {confirmBulkMode === 'all' ? (
                    <>
                      Toàn bộ <strong>{totalAllCount} bản ghi cũ</strong> (kể cả{' '}
                      <strong>{data.students.length} học sinh</strong>) sẽ bị xóa sạch để cô tạo lớp mới từ đầu. Tài khoản giáo viên vẫn được giữ nguyên.
                    </>
                  ) : (
                    <>
                      Toàn bộ <strong>{totalContentCount} bản ghi nội dung</strong> (điểm, kế hoạch tuần, nhận xét, lịch, nhiệm vụ, file lịch, ảnh lớp) sẽ được làm trống. Danh sách <strong>{data.students.length} học sinh & Password</strong> vẫn giữ nguyên.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="reset-all-password-input" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                Nhập mật khẩu tài khoản Owner ({data.teacher.username}) để xác nhận:
              </label>
              <div className="relative">
                <input
                  id="reset-all-password-input"
                  data-testid="reset-all-password-input"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (modalError) setModalError('');
                  }}
                  placeholder="Nhập mật khẩu đăng nhập của cô"
                  className="w-full min-h-[44px] rounded-2xl border-2 border-rose-200 pl-4 pr-12 py-2 text-sm font-bold text-[#3b1d2e] focus:border-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#8c4b6a] hover:bg-rose-50"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {modalError && (
              <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-800">
                {modalError}
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="submit"
                className={`flex-1 min-h-[44px] rounded-full px-4 py-2 text-sm font-bold text-white ${
                  confirmBulkMode === 'all'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {confirmBulkMode === 'all' ? 'Xóa toàn bộ ngay' : 'Reset nội dung ngay'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmBulkMode(null);
                  setConfirmPassword('');
                  setShowConfirmPassword(false);
                  setModalError('');
                }}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
