import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  BookOpen,
  BookOpenCheck,
  Calendar,
  CalendarClock,
  Camera,
  ChevronRight,
  Clock,
  Eye,
  Home,
  LogOut,
  MapPin,
  MessageCircleHeart,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  buildAcademicSchedule,
  extractTermNumber,
  findCurrentTermAndWeek,
  formatIsoLocalDate,
} from '../core/academicCalendar';
import {
  ACTIVITY_CATEGORY_STYLES,
  ActivityCategory,
  getSubjectVisual,
  NOTE_COLOR_STYLES,
} from '../core/config';
import {
  buildUpcomingDeadlines,
  formatDueCountdown,
  ParentDashboardResponse,
  ParentNotificationItem,
} from '../core/contactBookEngine';
import { ScoreValue } from '../core/gradeParser';
import { getNameInitial } from '../core/security';
import { CalendarDocumentViewer } from './CalendarDocumentViewer';
import {
  ParentNotificationBanner,
  ParentNotificationModal,
} from './ParentNotificationCenter';
import { WeeklyStudyPlanBoard } from './WeeklyStudyPlanBoard';

type ParentTab = 'home' | 'studyPlan' | 'grades' | 'comments' | 'tasks';

interface TeacherPreviewContext {
  teacherDisplayName: string;
  students: Array<{ studentId: string; fullName: string }>;
  selectedStudentId: string;
  onSelectStudent: (studentId: string) => void;
  onExitPreview: () => void;
}

interface ParentPortalProps {
  data: ParentDashboardResponse;
  resolvePhotoUrl: (photoId: string) => string | null;
  resolveCalendarDocUrl: (docId: string) => string | null;
  onMarkNotificationRead?: (notificationId: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onLogout: () => void;
  teacherPreview?: TeacherPreviewContext;
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Chào buổi sáng ☀️';
  if (h < 14) return 'Chào buổi trưa 🌤️';
  if (h < 18) return 'Chào buổi chiều 🌷';
  return 'Chào buổi tối 🌙';
}

function formatViDate(iso: string): string {
  if (!iso) return '';
  const datePart = iso.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return datePart;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const ScoreCell: React.FC<{
  label: string;
  topic?: string;
  value: ScoreValue;
  eMeaning: string;
}> = ({ label, topic, value, eMeaning }) => {
  if (value === '') {
    return (
      <div className="rounded-2xl bg-white/85 border border-dashed border-slate-300 px-2.5 py-2.5 text-center tabular-nums flex flex-col justify-between">
        <div>
          <div className="text-[11px] font-bold text-slate-500">{label}</div>
          {topic && (
            <div className="mt-0.5 text-[10px] font-semibold text-slate-500 leading-snug line-clamp-2">
              {topic}
            </div>
          )}
        </div>
        <div className="mt-1.5 text-base font-bold text-slate-400" aria-label={`${label}: Chưa có điểm`}>
          –
        </div>
      </div>
    );
  }

  if (value === 'E') {
    return (
      <div
        title={`E: ${eMeaning}`}
        className="rounded-2xl bg-violet-100 border border-violet-200 px-2.5 py-2.5 text-center tabular-nums flex flex-col justify-between"
      >
        <div>
          <div className="text-[11px] font-bold text-violet-700">{label}</div>
          {topic && (
            <div className="mt-0.5 text-[10px] font-semibold text-violet-800/90 leading-snug line-clamp-2">
              {topic}
            </div>
          )}
        </div>
        <div className="mt-1">
          <div className="text-base font-bold text-violet-900">E</div>
          <div className="text-[10px] font-semibold text-violet-700 truncate">Miễn/CP</div>
        </div>
      </div>
    );
  }

  const isGreen = value >= 8;
  const isYellow = value >= 5 && value < 8;
  const hasStar = value >= 9;

  const boxStyle = isGreen
    ? 'bg-emerald-100 border-emerald-200 text-emerald-900'
    : isYellow
      ? 'bg-amber-100 border-amber-200 text-amber-900'
      : 'bg-rose-100 border-rose-200 text-rose-900';

  const levelText = isGreen ? 'Tốt' : isYellow ? 'Đạt' : 'Cần cố gắng';

  return (
    <div className={`rounded-2xl border px-2.5 py-2.5 text-center tabular-nums flex flex-col justify-between ${boxStyle}`}>
      <div>
        <div className="text-[11px] font-bold opacity-80">{label}</div>
        {topic && (
          <div className="mt-0.5 text-[10px] font-semibold opacity-90 leading-snug line-clamp-2">
            {topic}
          </div>
        )}
      </div>
      <div className="mt-1">
        <div className="text-base font-bold">
          {value}
          {hasStar && <span aria-label="Điểm xuất sắc"> ⭐</span>}
        </div>
        <div className="text-[10px] font-semibold opacity-80">{levelText}</div>
      </div>
    </div>
  );
};

export const ParentPortal: React.FC<ParentPortalProps> = ({
  data,
  resolvePhotoUrl,
  resolveCalendarDocUrl,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onLogout,
  teacherPreview,
}) => {
  const [activeTab, setActiveTab] = useState<ParentTab>('home');
  const [tasksSubView, setTasksSubView] = useState<'schedule' | 'photos'>('schedule');
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [calendarStartDate, setCalendarStartDate] = useState<string>(
    data.schoolYearStart || '2026-09-07'
  );

  const handleSelectNotification = (item: ParentNotificationItem) => {
    if (!teacherPreview && !item.isRead && onMarkNotificationRead) {
      onMarkNotificationRead(item.id);
    }
    if (item.targetTab === 'tasks') {
      setTasksSubView(item.category === 'photo' ? 'photos' : 'schedule');
    }
    setActiveTab(item.targetTab);
    setShowNotifModal(false);
  };

  useEffect(() => {
    if (data.schoolYearStart) {
      setCalendarStartDate(data.schoolYearStart);
    }
  }, [data.schoolYearStart]);

  const schedule = useMemo(
    () => buildAcademicSchedule(calendarStartDate),
    [calendarStartDate]
  );

  const todayIso = useMemo(() => formatIsoLocalDate(new Date()), []);
  const currentPosition = useMemo(() => findCurrentTermAndWeek(schedule), [schedule]);

  const defaultTermNumber = useMemo(() => {
    if (currentPosition) return currentPosition.termNumber;
    const termNums = data.grades
      .map((g) => extractTermNumber(g.term))
      .filter((n): n is number => n !== null);
    if (termNums.includes(2)) return 2;
    if (termNums.length > 0) return Math.max(...termNums);
    return 1;
  }, [currentPosition, data.grades]);

  const [selectedTermNumber, setSelectedTermNumber] = useState<number>(defaultTermNumber);
  const [selectedWeekInTerm, setSelectedWeekInTerm] = useState<number>(
    currentPosition?.weekInTerm || 1
  );

  useEffect(() => {
    setSelectedTermNumber(defaultTermNumber);
  }, [data.student.studentId, defaultTermNumber]);

  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    caption: string;
    date: string;
  } | null>(null);

  const activeTerm = schedule.terms[selectedTermNumber - 1] || schedule.terms[0];
  const activeWeek = activeTerm.weeks[selectedWeekInTerm - 1] || activeTerm.weeks[0];

  const handleSelectTerm = (termNum: number) => {
    setSelectedTermNumber(termNum);
    if (currentPosition && currentPosition.termNumber === termNum) {
      setSelectedWeekInTerm(currentPosition.weekInTerm);
    } else {
      setSelectedWeekInTerm(1);
    }
  };

  const gradeCountByTerm = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const g of data.grades) {
      const n = extractTermNumber(g.term);
      if (n && counts[n] !== undefined) counts[n]++;
    }
    return counts;
  }, [data.grades]);

  const gradesForTerm = useMemo(
    () =>
      data.grades.filter((g) => {
        const n = extractTermNumber(g.term);
        if (n !== null) return n === selectedTermNumber;
        return g.term === activeTerm.termKey;
      }),
    [data.grades, selectedTermNumber, activeTerm.termKey]
  );

  const starCount = useMemo(() => {
    let count = 0;
    for (const g of gradesForTerm) {
      for (const s of [g.cw1, g.cw2, g.cw3, g.cw4, g.midTerm, g.finalScore]) {
        if (typeof s === 'number' && s >= 9) count++;
      }
    }
    return count;
  }, [gradesForTerm]);

  const upcomingTaskCount = useMemo(
    () =>
      data.tasks.filter((t) => formatDueCountdown(t.dueDate).status !== 'overdue').length,
    [data.tasks]
  );

  const [activityFilter, setActivityFilter] = useState<'all' | ActivityCategory>('all');

  const upcomingDeadlines = useMemo(
    () => buildUpcomingDeadlines(data.tasks, data.activities),
    [data.tasks, data.activities]
  );

  const filteredActivities = useMemo(
    () =>
      activityFilter === 'all'
        ? data.activities
        : data.activities.filter((a) => a.category === activityFilter),
    [data.activities, activityFilter]
  );

  const navItems: Array<{ id: ParentTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Trang chủ', icon: <Home className="w-5 h-5" /> },
    { id: 'studyPlan', label: 'KH tuần', icon: <BookOpenCheck className="w-5 h-5" /> },
    { id: 'grades', label: 'Điểm', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'comments', label: 'Nhận xét', icon: <MessageCircleHeart className="w-5 h-5" /> },
    { id: 'tasks', label: 'Lịch & Ảnh', icon: <CalendarClock className="w-5 h-5" /> },
  ];

  const isCustomPreviewDate =
    Boolean(data.schoolYearStart) && calendarStartDate !== data.schoolYearStart;

  return (
    <div
      className={`mx-auto px-4 pt-5 pb-28 ${
        activeTab === 'studyPlan' ? 'max-w-6xl' : 'max-w-5xl'
      }`}
    >
      {/* Thanh điều khiển chế độ xem trước tài khoản học sinh dành cho Giáo viên */}
      {teacherPreview && (
        <section
          aria-label="Thanh chuyển tài khoản học sinh của giáo viên"
          className="mb-4 rounded-3xl bg-[#1c314e] text-white p-4 shadow-[0_12px_28px_rgba(28,49,78,0.22)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#1d7066] text-white flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-200">
                Chế độ xem giao diện học sinh · {teacherPreview.teacherDisplayName}
              </div>
              <div className="text-xs font-medium text-white/85">
                Đang hiển thị chính xác những gì phụ huynh bé thấy trên tài khoản này.
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <select
              aria-label="Chọn học sinh để xem giao diện"
              value={teacherPreview.selectedStudentId}
              onChange={(e) => teacherPreview.onSelectStudent(e.target.value)}
              className="min-h-[42px] rounded-full bg-white text-[#1c314e] px-3.5 py-2 text-xs font-bold border border-white/30 focus:outline-none focus:ring-2 focus:ring-teal-300"
            >
              {teacherPreview.students.map((st) => (
                <option key={st.studentId} value={st.studentId}>
                  {st.fullName} ({st.studentId})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={teacherPreview.onExitPreview}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#1c314e] px-4 py-2 text-xs font-bold min-h-[42px] whitespace-nowrap transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Quay lại Giáo viên
            </button>
          </div>
        </section>
      )}

      {/* Banner thông tin bé */}
      <section className="rounded-3xl bg-white border border-pink-200 p-4 sm:p-5 shadow-[0_10px_28px_rgba(219,39,119,0.07)] mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-pink-400 to-rose-600 text-white font-bold text-lg sm:text-xl flex items-center justify-center shrink-0 shadow-sm"
            aria-hidden="true"
          >
            {getNameInitial(data.student.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-pink-600">{getTimeGreeting()}</div>
            <h1 className="text-lg sm:text-xl font-bold text-[#3b1d2e] truncate">
              {data.student.fullName}
            </h1>
            <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
              Lớp {data.student.classId} · {activeTerm.fullLabel} · Tuần {activeWeek.weekInTerm}/8
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            data-testid="parent-notif-bell"
            onClick={() => setShowNotifModal(true)}
            aria-label={`Thông báo cập nhật mới (${data.unreadNotificationCount} chưa đọc)`}
            className="relative inline-flex items-center justify-center gap-1.5 rounded-full bg-pink-50 border border-pink-200 hover:bg-pink-100 px-3.5 py-2 text-xs font-bold text-[#9d174d] transition-colors min-h-[42px] whitespace-nowrap"
          >
            <Bell className="w-4 h-4 text-pink-600" aria-hidden="true" />
            <span>Thông báo</span>
            {data.unreadNotificationCount > 0 && (
              <span
                data-testid="parent-notif-badge"
                className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums"
              >
                {data.unreadNotificationCount > 99 ? '99+' : data.unreadNotificationCount}
              </span>
            )}
          </button>

          {!teacherPreview && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-full bg-pink-100 px-3.5 py-2 text-xs font-bold text-pink-800 hover:bg-pink-200 transition-colors min-h-[42px] whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Thoát
            </button>
          )}
        </div>
      </section>

      {/* ==================== TAB 1: TRANG CHỦ ==================== */}
      {activeTab === 'home' && (
        <div className="space-y-5">
          {/* Thông báo cập nhật mới chưa đọc cho phụ huynh */}
          <ParentNotificationBanner
            notifications={data.notifications}
            unreadCount={data.unreadNotificationCount}
            isPreviewMode={Boolean(teacherPreview)}
            onSelectNotification={handleSelectNotification}
            onOpenCenter={() => setShowNotifModal(true)}
            onMarkAllRead={onMarkAllNotificationsRead}
          />

          {/* 4 ô thống kê bấm được */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('grades')}
              className="rounded-3xl bg-white border border-pink-200 p-4 text-left hover:border-pink-400 transition-colors shadow-[0_6px_18px_rgba(219,39,119,0.06)] min-h-[100px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-pink-600 tabular-nums">
                  {gradesForTerm.length}
                </span>
                <span className="text-lg" aria-hidden="true">📊</span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#3b1d2e]">Bảng điểm môn</div>
              <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
                {starCount} điểm từ 9 ⭐
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('comments')}
              className="rounded-3xl bg-white border border-pink-200 p-4 text-left hover:border-pink-400 transition-colors shadow-[0_6px_18px_rgba(219,39,119,0.06)] min-h-[100px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-pink-600 tabular-nums">
                  {data.comments.length}
                </span>
                <span className="text-lg" aria-hidden="true">💬</span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#3b1d2e]">Nhận xét từ cô</div>
              <div className="text-xs font-semibold text-[#7c5268]">Xem dòng thời gian</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setTasksSubView('schedule');
                setActiveTab('tasks');
              }}
              className="rounded-3xl bg-white border border-pink-200 p-4 text-left hover:border-pink-400 transition-colors shadow-[0_6px_18px_rgba(219,39,119,0.06)] min-h-[100px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-pink-600 tabular-nums">
                  {upcomingDeadlines.length}
                </span>
                <span className="text-lg" aria-hidden="true">⏰</span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#3b1d2e]">Deadline sắp tới</div>
              <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
                {data.activities.length} lịch hoạt động · {upcomingTaskCount} NV mở
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setTasksSubView('photos');
                setActiveTab('tasks');
              }}
              className="rounded-3xl bg-white border border-pink-200 p-4 text-left hover:border-pink-400 transition-colors shadow-[0_6px_18px_rgba(219,39,119,0.06)] min-h-[100px]"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-pink-600 tabular-nums">
                  {data.photos.length}
                </span>
                <span className="text-lg" aria-hidden="true">📷</span>
              </div>
              <div className="mt-1.5 text-sm font-bold text-[#3b1d2e]">Ảnh của bé</div>
              <div className="text-xs font-semibold text-[#7c5268]">Riêng tư theo thẻ tên</div>
            </button>
          </div>

          {/* Truy cập nhanh Kế hoạch học tập tuần trên Trang chủ */}
          {data.studyPlans.length > 0 && (
            <section className="rounded-3xl bg-[#1c314e] text-white p-5 shadow-[0_10px_28px_rgba(28,49,78,0.18)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-bold text-teal-200 tabular-nums">
                  Kế hoạch học tập tuần · {data.studyPlans.length} tuần đã đăng · Lớp {data.student.classId}
                </div>
                <h2 className="mt-0.5 text-base sm:text-lg font-bold text-white truncate">
                  {data.studyPlans[0].title}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-slate-200 line-clamp-2">
                  {data.studyPlans[0].dateRangeLabel
                    ? `${data.studyPlans[0].dateRangeLabel} · `
                    : ''}
                  Xem chi tiết bài học từng ngày (Thứ 2 – Thứ 6), ghi chú bài học và hình ảnh minh họa từ cô.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('studyPlan')}
                className="min-h-[44px] rounded-full bg-teal-500 hover:bg-teal-400 px-5 py-2 text-xs sm:text-sm font-bold text-[#0f2926] whitespace-nowrap shrink-0 transition-colors"
              >
                Xem kế hoạch tuần
              </button>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Nhận xét mới nhất */}
            <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_24px_rgba(219,39,119,0.06)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#9d174d]">💬 Nhận xét mới nhất</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('comments')}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-pink-700 hover:text-pink-900 min-h-[36px]"
                >
                  Xem tất cả <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              {data.comments[0] ? (
                <div className="rounded-2xl rounded-bl-sm bg-[#fff5f8] border border-pink-200 p-4">
                  <p className="text-sm font-medium text-[#3b1d2e] leading-relaxed">
                    {data.comments[0].content}
                  </p>
                  <div className="mt-2.5 text-xs font-semibold text-[#7c5268]">
                    {data.comments[0].authorName} · {formatViDate(data.comments[0].createdAt)} ·{' '}
                    {data.comments[0].isClassWide ? 'Gửi cả lớp' : 'Riêng bé'}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#7c5268]">Chưa có nhận xét nào gần đây.</p>
              )}
            </section>

            {/* Ghi chú deadline sắp tới */}
            <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_24px_rgba(219,39,119,0.06)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#9d174d]">⏰ Ghi chú deadline sắp tới</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('tasks')}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-pink-700 hover:text-pink-900 min-h-[36px]"
                >
                  Xem lịch đầy đủ <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                {upcomingDeadlines.slice(0, 3).map((item) => {
                  const boxStyle =
                    item.urgency === 'today'
                      ? 'bg-rose-50 border-rose-200'
                      : item.urgency === 'urgent'
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-[#fff7fa] border-pink-200';
                  const statusColor =
                    item.urgency === 'today'
                      ? 'text-rose-700'
                      : item.urgency === 'urgent'
                        ? 'text-amber-800'
                        : 'text-emerald-800';
                  return (
                    <div key={item.id} className={`rounded-2xl border p-3.5 ${boxStyle}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-[#3b1d2e]">{item.title}</div>
                        <span className={`text-xs font-bold whitespace-nowrap shrink-0 tabular-nums ${statusColor}`}>
                          {item.urgency === 'today' ? '🔴 ' : item.urgency === 'urgent' ? '🟠 ' : '🟢 '}
                          {item.countdownLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#5c364b] line-clamp-2">
                        📌 {item.note}
                      </p>
                      <div className="mt-1.5 text-[11px] font-semibold text-[#7c5268] tabular-nums">
                        Ngày {formatViDate(item.dueDate)} · {item.timeLabel} · {item.authorName}
                      </div>
                    </div>
                  );
                })}
                {upcomingDeadlines.length === 0 && (
                  <p className="text-sm text-[#7c5268]">Hiện chưa có deadline sắp tới nào.</p>
                )}
              </div>
            </section>
          </div>

          {/* Truy cập nhanh Lịch hoạt động Trường & Lớp trên Trang chủ */}
          {data.calendarDocs.length > 0 && (
            <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_24px_rgba(219,39,119,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-pink-600">
                  🗓️ Lịch năm học & kế hoạch trường/lớp ({data.calendarDocs.length} tài liệu)
                </div>
                <h2 className="mt-0.5 text-base font-bold text-[#3b1d2e] truncate">
                  {data.calendarDocs[0].title}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-[#6b4258] line-clamp-2">
                  {data.calendarDocs[0].note || 'Xem toàn bộ lịch nghỉ lễ, kỳ thi và hoạt động trong năm học.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('tasks')}
                className="min-h-[42px] rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                Mở lịch trường/lớp
              </button>
            </section>
          )}

          {/* Lịch hoạt động sắp diễn ra trên Trang chủ */}
          {data.activities.length > 0 && (
            <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_24px_rgba(219,39,119,0.06)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#9d174d]">📅 Lịch hoạt động lớp {data.student.classId}</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('tasks')}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-pink-700 hover:text-pink-900 min-h-[36px]"
                >
                  Xem tất cả <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.activities.slice(0, 2).map((act) => {
                  const cat = ACTIVITY_CATEGORY_STYLES[act.category] || ACTIVITY_CATEGORY_STYLES.hoc_tap;
                  const parts = act.eventDate.split('-');
                  return (
                    <div
                      key={act.id}
                      className={`rounded-2xl border p-3.5 flex items-start gap-3 ${cat.bg} ${cat.border}`}
                    >
                      <div className="w-12 rounded-xl bg-white/90 border border-black/5 py-1.5 text-center shrink-0 tabular-nums">
                        <div className="text-[10px] font-bold text-pink-600 uppercase">Thg {parts[1]}</div>
                        <div className="text-lg font-bold text-[#3b1d2e] leading-tight">{parts[2]}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-bold ${cat.text}`}>
                          <span aria-hidden="true">{cat.icon} </span>
                          {act.title}
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[#5c364b]">
                          {act.timeLabel} · {act.location}
                        </div>
                        {act.note && (
                          <div className="mt-1 text-xs font-medium text-[#6b4258] line-clamp-2">
                            Ghi chú: {act.note}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ==================== TAB 2: KẾ HOẠCH HỌC TẬP TUẦN ==================== */}
      {activeTab === 'studyPlan' && (
        <div className="space-y-4">
          <div className="px-1">
            <h2 className="text-lg font-bold text-[#9d174d]">
              Kế hoạch học tập tuần lớp {data.student.classId}
            </h2>
            <p className="text-xs font-semibold text-[#7c5268]">
              Theo dõi nội dung học từng ngày (Thứ 2 – Thứ 6), bài tập về nhà, ghi chú nhỏ và hình ảnh minh họa của cô giáo
            </p>
          </div>
          <WeeklyStudyPlanBoard
            plans={data.studyPlans}
            classId={data.student.classId}
          />
        </div>
      )}

      {/* ==================== TAB 3: ĐIỂM SỐ (4 KỲ × 8 TUẦN · T2–T6) ==================== */}
      {activeTab === 'grades' && (
        <div className="space-y-4">
          {/* Card lịch năm học & chọn Kỳ / Tuần */}
          <section className="rounded-3xl bg-white border border-pink-200 p-4 sm:p-5 shadow-[0_8px_22px_rgba(219,39,119,0.06)] space-y-4">
            {/* Header + Bộ lịch chọn ngày bắt đầu năm học */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#9d174d]">📊 Điểm các môn học</h2>
                <p className="mt-0.5 text-xs font-semibold text-[#7c5268] tabular-nums">
                  Năm học {schedule.academicYearLabel} · 4 Kỳ học × 8 Tuần (tự tính Thứ 2 – Thứ 6)
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label
                    htmlFor="parent-school-year-start"
                    className="flex items-center gap-1 text-[11px] font-bold text-[#7c5268] mb-1"
                  >
                    <Calendar className="w-3.5 h-3.5 text-pink-600" aria-hidden="true" />
                    Ngày bắt đầu năm học
                  </label>
                  <input
                    id="parent-school-year-start"
                    type="date"
                    value={calendarStartDate}
                    onChange={(e) => {
                      if (e.target.value) setCalendarStartDate(e.target.value);
                    }}
                    className="min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fff7fa] px-3.5 py-1.5 text-sm font-bold text-[#9d174d] tabular-nums focus:border-pink-500 focus:bg-white focus:outline-none"
                  />
                </div>
                {isCustomPreviewDate && (
                  <button
                    type="button"
                    onClick={() => setCalendarStartDate(data.schoolYearStart)}
                    className="inline-flex items-center gap-1 min-h-[44px] rounded-2xl bg-pink-100 hover:bg-pink-200 px-3 py-1.5 text-xs font-bold text-pink-800 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Lịch lớp {data.student.classId}
                  </button>
                )}
              </div>
            </div>

            {schedule.adjustedNotice && (
              <div className="rounded-2xl bg-pink-50 border border-pink-200 px-3.5 py-2 text-xs font-semibold text-pink-900">
                🗓️ {schedule.adjustedNotice}
              </div>
            )}

            {/* Chọn 4 Kỳ học */}
            <div>
              <div className="text-xs font-bold text-[#7c5268] mb-2">
                Chọn kỳ học (4 kỳ trong năm · mỗi kỳ 8 tuần):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Chọn kỳ học">
                {schedule.terms.map((t) => {
                  const isActive = t.termNumber === selectedTermNumber;
                  const subjectCount = gradeCountByTerm[t.termNumber] || 0;
                  const isCurrentTerm = currentPosition?.termNumber === t.termNumber;
                  return (
                    <button
                      key={t.termNumber}
                      type="button"
                      onClick={() => handleSelectTerm(t.termNumber)}
                      aria-pressed={isActive}
                      className={`min-h-[58px] rounded-2xl border-2 px-3 py-2 text-left transition-colors tabular-nums ${
                        isActive
                          ? 'bg-gradient-to-br from-pink-500 to-rose-600 border-pink-600 text-white shadow-sm'
                          : 'bg-[#fff7fa] border-pink-200 text-[#3b1d2e] hover:border-pink-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-bold">{t.label}</span>
                        <span
                          className={`text-[10px] font-bold ${
                            isActive ? 'text-pink-100' : 'text-pink-700'
                          }`}
                        >
                          {isCurrentTerm
                            ? 'Đang học'
                            : subjectCount > 0
                              ? `${subjectCount} môn`
                              : 'Chưa điểm'}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 text-[11px] font-semibold ${
                          isActive ? 'text-pink-50' : 'text-[#7c5268]'
                        }`}
                      >
                        {t.shortRange}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lịch 8 tuần (Thứ 2 – Thứ 6) của kỳ đang chọn */}
            <div className="pt-2 border-t border-pink-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#9d174d]">
                  🗓️ 8 tuần học của {activeTerm.label} (Thứ 2 – Thứ 6)
                </div>
                <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
                  {activeTerm.shortRange}
                </div>
              </div>

              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                role="group"
                aria-label={`Danh sách 8 tuần của ${activeTerm.label}`}
              >
                {activeTerm.weeks.map((wk) => {
                  const isSelected = wk.weekInTerm === activeWeek.weekInTerm;
                  const isTodayWeek = currentPosition?.globalWeek === wk.globalWeek;
                  return (
                    <button
                      key={wk.globalWeek}
                      type="button"
                      onClick={() => setSelectedWeekInTerm(wk.weekInTerm)}
                      aria-pressed={isSelected}
                      className={`min-h-[56px] rounded-2xl border px-3 py-2 text-left transition-colors tabular-nums ${
                        isSelected
                          ? 'bg-pink-100 border-pink-500 text-[#9d174d]'
                          : 'bg-white border-pink-200 text-[#3b1d2e] hover:bg-[#fff7fa]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold">Tuần {wk.weekInTerm}</span>
                        <span
                          className={`text-[10px] font-bold ${
                            isTodayWeek ? 'text-emerald-700' : 'text-[#7c5268]'
                          }`}
                        >
                          {isTodayWeek ? 'Tuần này' : `Tuần ${wk.globalWeek}/32`}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold text-[#6b4258]">
                        {wk.shortRange}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Dải 5 ngày học Thứ 2 -> Thứ 6 của tuần đang chọn */}
              <div className="rounded-2xl bg-[#fff7fa] border border-pink-200 p-3">
                <div className="text-xs font-bold text-[#9d174d] mb-2 tabular-nums">
                  Chi tiết {activeTerm.label} · Tuần {activeWeek.weekInTerm}/8 ({activeWeek.fullRange})
                </div>
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {activeWeek.days.map((day) => {
                    const isToday = day.isoDate === todayIso;
                    return (
                      <div
                        key={day.isoDate}
                        className={`rounded-xl border px-1.5 py-2 text-center tabular-nums ${
                          isToday
                            ? 'bg-pink-600 border-pink-600 text-white'
                            : 'bg-white border-pink-100 text-[#3b1d2e]'
                        }`}
                      >
                        <div
                          className={`text-[11px] font-bold ${
                            isToday ? 'text-pink-100' : 'text-pink-700'
                          }`}
                        >
                          {day.weekdayLabel}
                        </div>
                        <div className="mt-0.5 text-xs sm:text-sm font-bold">{day.shortDate}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-xs font-semibold text-[#7c5268] pt-1 border-t border-pink-100">
              Chú thích điểm: <strong>–</strong> Chưa có điểm · <strong>E</strong>: {data.scoreEMeaning} · <strong>⭐</strong> Điểm từ 9 trở lên
            </p>
          </section>

          {/* Danh sách thẻ điểm từng môn của kỳ đang chọn */}
          {gradesForTerm.length === 0 ? (
            <div className="rounded-3xl bg-white border border-pink-200 p-8 text-center text-sm font-semibold text-[#7c5268]">
              Chưa có bảng điểm nào cho {activeTerm.fullLabel} ({activeTerm.shortRange}).
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {gradesForTerm.map((g) => {
                const vis = getSubjectVisual(g.subject);
                return (
                  <article
                    key={`${g.subject}-${g.term}`}
                    className={`rounded-3xl border-2 p-5 shadow-[0_8px_22px_rgba(219,39,119,0.06)] ${vis.cardBg} ${vis.cardBorder}`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-3.5">
                      <div>
                        <h3 className={`text-base font-bold ${vis.titleColor}`}>
                          <span className="mr-1.5" aria-hidden="true">{vis.icon}</span>
                          {g.subject}
                        </h3>
                        <div className="text-xs font-semibold text-[#64748b] mt-0.5">
                          GV bộ môn: {g.teacherName || 'Đang cập nhật'} · {activeTerm.label} ({activeTerm.shortRange})
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <ScoreCell label="TX 1" topic={g.topics?.cw1} value={g.cw1} eMeaning={data.scoreEMeaning} />
                      <ScoreCell label="TX 2" topic={g.topics?.cw2} value={g.cw2} eMeaning={data.scoreEMeaning} />
                      <ScoreCell label="TX 3" topic={g.topics?.cw3} value={g.cw3} eMeaning={data.scoreEMeaning} />
                      <ScoreCell label="TX 4" topic={g.topics?.cw4} value={g.cw4} eMeaning={data.scoreEMeaning} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <ScoreCell label="Giữa kỳ" topic={g.topics?.midTerm} value={g.midTerm} eMeaning={data.scoreEMeaning} />
                      <ScoreCell label="Cuối kỳ" topic={g.topics?.finalScore} value={g.finalScore} eMeaning={data.scoreEMeaning} />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: NHẬN XÉT (CHAT BUBBLES) ==================== */}
      {activeTab === 'comments' && (
        <div className="space-y-3.5">
          <div className="px-1">
            <h2 className="text-lg font-bold text-[#9d174d]">💬 Nhận xét hằng ngày của cô</h2>
            <p className="text-xs font-semibold text-[#7c5268]">
              Hiển thị theo dòng thời gian mới nhất ở trên
            </p>
          </div>
          {data.comments.length === 0 ? (
            <div className="rounded-3xl bg-white border border-pink-200 p-8 text-center text-sm font-semibold text-[#7c5268]">
              Chưa có nhận xét nào dành cho bé.
            </div>
          ) : (
            data.comments.map((c) => (
              <article
                key={c.id}
                className="rounded-3xl rounded-bl-md bg-white border border-pink-200 p-5 shadow-[0_8px_22px_rgba(219,39,119,0.06)] max-w-3xl"
              >
                <p className="text-sm sm:text-base font-medium text-[#3b1d2e] leading-relaxed">
                  {c.content}
                </p>
                <div className="mt-3 text-xs font-semibold text-[#7c5268]">
                  {c.authorName} · {formatViDate(c.createdAt)} ·{' '}
                  {c.isClassWide ? 'Thông báo cả lớp' : 'Nhận xét riêng bé'}
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* ==================== TAB 5: LỊCH TRƯỜNG/LỚP, DEADLINE, NHIỆM VỤ & ẢNH CỦA BÉ ==================== */}
      {activeTab === 'tasks' && (
        <div className="space-y-5">
          {/* Bộ chuyển gọn Lịch & Nhiệm vụ / Ảnh của bé */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white border border-pink-200 shadow-2xs"
            role="tablist"
            aria-label="Chọn xem Lịch hoạt động hoặc Ảnh của bé"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tasksSubView === 'schedule'}
              onClick={() => setTasksSubView('schedule')}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                tasksSubView === 'schedule'
                  ? 'bg-pink-600 text-white'
                  : 'text-[#6b4258] hover:bg-pink-50'
              }`}
            >
              <CalendarClock className="w-4 h-4" aria-hidden="true" />
              Lịch & Nhiệm vụ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tasksSubView === 'photos'}
              onClick={() => setTasksSubView('photos')}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                tasksSubView === 'photos'
                  ? 'bg-pink-600 text-white'
                  : 'text-[#6b4258] hover:bg-pink-50'
              }`}
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              Ảnh của bé ({data.photos.length})
            </button>
          </div>

          {tasksSubView === 'schedule' && (
            <div className="space-y-5">
              {/* Phần 0: Lịch năm học Trường & Lớp (PDF / Ảnh cô giáo tải lên) */}
              <CalendarDocumentViewer
            docs={data.calendarDocs}
            classId={data.student.classId}
            resolveDocUrl={resolveCalendarDocUrl}
            heading="🗓️ Lịch hoạt động Trường & Lớp"
            subtitle="Tài liệu lịch năm học của trường và kế hoạch hoạt động lớp do giáo viên cập nhật"
          />

          {/* Phần 1: Ghi chú deadline sắp tới */}
          <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_22px_rgba(219,39,119,0.06)] space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-1.5">
                  <BellRing className="w-5 h-5 text-pink-600 shrink-0" aria-hidden="true" />
                  Ghi chú deadline sắp tới
                </h2>
                <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
                  Tổng hợp các hạn nộp bài tập, dự án và lịch kiểm tra gần nhất để ba mẹ nhắc bé kịp thời
                </p>
              </div>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <div className="rounded-2xl bg-[#fff7fa] border border-pink-100 p-5 text-center text-sm font-semibold text-[#7c5268]">
                Tuyệt vời! Hiện tại bé không có deadline gấp nào sắp tới.
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingDeadlines.map((item) => {
                  const boxStyle =
                    item.urgency === 'today'
                      ? 'bg-rose-50 border-rose-200'
                      : item.urgency === 'urgent'
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-[#fff7fa] border-pink-200';
                  const statusColor =
                    item.urgency === 'today'
                      ? 'text-rose-700'
                      : item.urgency === 'urgent'
                        ? 'text-amber-800'
                        : 'text-emerald-800';
                  return (
                    <article key={item.id} className={`rounded-2xl border p-4 ${boxStyle}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-[#3b1d2e]">
                            {item.title}
                          </h3>
                          <div className="mt-0.5 text-xs font-semibold text-[#7c5268] tabular-nums">
                            Hạn: {formatViDate(item.dueDate)} · {item.timeLabel} · {item.authorName}
                          </div>
                        </div>
                        <div className={`text-xs font-bold whitespace-nowrap tabular-nums ${statusColor}`}>
                          {item.urgency === 'today'
                            ? '🔴 Hạn hôm nay'
                            : item.urgency === 'urgent'
                              ? `🟠 Sắp đến hạn · ${item.countdownLabel}`
                              : `🟢 ${item.countdownLabel}`}
                        </div>
                      </div>
                      <div className="mt-2.5 rounded-xl bg-white/85 border border-black/5 px-3 py-2 text-xs sm:text-sm font-medium text-[#4a2b3d]">
                        <strong>📌 Ghi chú cho ba mẹ:</strong> {item.note}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Phần 2: Lịch hoạt động của lớp */}
          <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_22px_rgba(219,39,119,0.06)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#9d174d]">
                  📅 Lịch hoạt động lớp {data.student.classId}
                </h2>
                <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
                  Theo dõi lịch kiểm tra, ngoại khóa, dự án và dặn dò chuẩn bị cho từng buổi
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc lịch hoạt động">
                <button
                  type="button"
                  onClick={() => setActivityFilter('all')}
                  aria-pressed={activityFilter === 'all'}
                  className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    activityFilter === 'all'
                      ? 'bg-pink-600 text-white'
                      : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
                  }`}
                >
                  Tất cả ({data.activities.length})
                </button>
                {(Object.keys(ACTIVITY_CATEGORY_STYLES) as ActivityCategory[]).map((catKey) => {
                  const cfg = ACTIVITY_CATEGORY_STYLES[catKey];
                  const active = activityFilter === catKey;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => setActivityFilter(catKey)}
                      aria-pressed={active}
                      className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                        active
                          ? 'bg-pink-600 text-white'
                          : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
                      }`}
                    >
                      {cfg.icon} {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredActivities.length === 0 ? (
              <div className="rounded-2xl bg-[#fff7fa] border border-pink-100 p-6 text-center text-sm font-semibold text-[#7c5268]">
                Chưa có hoạt động nào thuộc nhóm này.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredActivities.map((act) => {
                  const cat = ACTIVITY_CATEGORY_STYLES[act.category] || ACTIVITY_CATEGORY_STYLES.hoc_tap;
                  const due = formatDueCountdown(act.eventDate);
                  const parts = act.eventDate.split('-');
                  return (
                    <article
                      key={act.id}
                      className={`rounded-2xl border p-4 flex items-start gap-3.5 ${cat.bg} ${cat.border}`}
                    >
                      <div className="w-14 rounded-2xl bg-white border border-black/5 py-2 text-center shrink-0 shadow-2xs tabular-nums">
                        <div className="text-[10px] font-bold text-pink-600 uppercase">Thg {parts[1]}</div>
                        <div className="text-xl font-bold text-[#3b1d2e] leading-tight">{parts[2]}</div>
                        <div className="text-[10px] font-semibold text-[#7c5268]">{parts[0]}</div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className={`text-sm sm:text-base font-bold ${cat.text}`}>
                            <span aria-hidden="true">{cat.icon} </span>
                            {act.title}
                          </h3>
                          <span
                            className={`text-xs font-bold tabular-nums whitespace-nowrap ${
                              due.status === 'overdue'
                                ? 'text-slate-500'
                                : due.status === 'today'
                                  ? 'text-rose-700'
                                  : 'text-emerald-800'
                            }`}
                          >
                            {act.isDeadline ? '⏰ Deadline · ' : ''}
                            {due.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#5c364b]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-pink-600" aria-hidden="true" />
                            {act.timeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-pink-600" aria-hidden="true" />
                            {act.location}
                          </span>
                          <span>Phụ trách: {act.authorName}</span>
                        </div>

                        {act.note && (
                          <div className="rounded-xl bg-white/85 border border-black/5 px-3 py-2 text-xs font-medium text-[#4a2b3d]">
                            📌 <strong>Ghi chú:</strong> {act.note}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Phần 3: Nhiệm vụ tuần (Sticky Notes) */}
          <div className="space-y-3">
            <div className="px-1">
              <h2 className="text-lg font-bold text-[#9d174d]">📝 Nhiệm vụ tuần của lớp {data.student.classId}</h2>
              <p className="text-xs font-semibold text-[#7c5268]">
                Ba mẹ cùng con theo dõi hạn hoàn thành bài tập trong tuần nhé
              </p>
            </div>
            {data.tasks.length === 0 ? (
              <div className="rounded-3xl bg-white border border-pink-200 p-8 text-center text-sm font-semibold text-[#7c5268]">
                Hiện tại lớp chưa có nhiệm vụ tuần nào.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.tasks.map((task) => {
                  const style = NOTE_COLOR_STYLES[task.noteColor] || NOTE_COLOR_STYLES.pink;
                  const due = formatDueCountdown(task.dueDate);
                  return (
                    <article
                      key={task.id}
                      className={`rounded-3xl border p-5 shadow-sm flex flex-col justify-between ${style.bg} ${style.border}`}
                    >
                      <div>
                        <h3 className={`text-base font-bold ${style.accent}`}>{task.title}</h3>
                        {task.description && (
                          <p className="mt-2 text-sm font-medium text-[#4a2b3d] leading-relaxed">
                            {task.description}
                          </p>
                        )}
                      </div>
                      <div className="mt-4 pt-3 border-t border-black/10 text-xs font-bold flex items-center justify-between gap-2">
                        <span className="text-[#5c364b]">Hạn: {formatViDate(task.dueDate)}</span>
                        <span
                          className={
                            due.status === 'overdue'
                              ? 'text-rose-700'
                              : due.status === 'today'
                                ? 'text-amber-800'
                                : 'text-emerald-800'
                          }
                        >
                          {due.label}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
            </div>
          )}

          {tasksSubView === 'photos' && (
            <div className="space-y-4">
              <div className="px-1">
                <h2 className="text-lg font-bold text-[#9d174d]">📷 Khoảnh khắc riêng tư của bé</h2>
                <p className="text-xs font-semibold text-[#7c5268]">
                  Chỉ hiển thị những ảnh được cô giáo gắn thẻ bé · Bấm vào ảnh để phóng to
                </p>
              </div>
          {data.photos.length === 0 ? (
            <div className="rounded-3xl bg-white border border-pink-200 p-8 text-center text-sm font-semibold text-[#7c5268]">
              Chưa có hình ảnh nào được gắn thẻ bé.
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {data.photos.map((photo) => {
                const url = resolvePhotoUrl(photo.id);
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() =>
                      url &&
                      setLightboxPhoto({
                        url,
                        caption: photo.caption,
                        date: formatViDate(photo.createdAt),
                      })
                    }
                    className="polaroid-card text-left rounded-2xl bg-white border-2 border-pink-200 p-2.5 pb-3.5 shadow-[0_8px_22px_rgba(219,39,119,0.09)]"
                  >
                    <div className="aspect-4/3 w-full overflow-hidden rounded-xl bg-pink-50">
                      {url ? (
                        <img
                          src={url}
                          alt={photo.caption}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs font-bold text-pink-500">
                          Ảnh riêng tư
                        </div>
                      )}
                    </div>
                    <div className="mt-2.5 text-xs sm:text-sm font-bold text-[#3b1d2e] line-clamp-2">
                      {photo.caption}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold text-[#7c5268]">
                      {photo.authorName} · {formatViDate(photo.createdAt)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
            </div>
          )}
        </div>
      )}

      {/* Lightbox phóng to ảnh */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2a1220]/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-white border border-pink-200 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="text-sm font-bold text-[#9d174d] truncate">
                {lightboxPhoto.caption}
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Đóng ảnh phóng to"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-pink-100 text-pink-800 hover:bg-pink-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption}
              referrerPolicy="no-referrer"
              className="w-full max-h-[68vh] object-contain rounded-2xl bg-pink-50"
            />
            <div className="mt-2.5 text-xs font-semibold text-[#7c5268] text-center">
              Ngày đăng: {lightboxPhoto.date}
            </div>
          </div>
        </div>
      )}

      {/* Hộp thông báo cập nhật mới cho phụ huynh */}
      <ParentNotificationModal
        open={showNotifModal}
        studentName={data.student.fullName}
        classId={data.student.classId}
        notifications={data.notifications}
        unreadCount={data.unreadNotificationCount}
        isPreviewMode={Boolean(teacherPreview)}
        onClose={() => setShowNotifModal(false)}
        onSelectNotification={handleSelectNotification}
        onMarkAllRead={onMarkAllNotificationsRead}
      />

      {/* Thanh điều hướng dưới màn hình dạng viên thuốc */}
      <nav
        aria-label="Điều hướng sổ liên lạc phụ huynh"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-lg rounded-full bg-white/95 backdrop-blur-md border-2 border-pink-200 p-1.5 shadow-[0_12px_32px_rgba(219,39,119,0.18)] flex items-center justify-around gap-1"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 min-h-[48px] rounded-full px-2 py-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-pink-100 text-pink-700'
                  : 'text-[#7c5268] hover:text-pink-700'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
