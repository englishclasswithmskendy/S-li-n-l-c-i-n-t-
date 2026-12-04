import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  Camera,
  CheckCheck,
  ChevronRight,
  FileText,
  MessageCircleHeart,
  X,
} from 'lucide-react';
import {
  NotificationCategory,
  ParentNotificationItem,
  ParentNotificationTargetTab,
} from '../core/contactBookEngine';

interface ParentNotificationBannerProps {
  notifications: ParentNotificationItem[];
  unreadCount: number;
  isPreviewMode?: boolean;
  onSelectNotification: (item: ParentNotificationItem) => void;
  onOpenCenter: () => void;
  onMarkAllRead?: () => void;
}

interface ParentNotificationModalProps {
  open: boolean;
  studentName: string;
  classId: string;
  notifications: ParentNotificationItem[];
  unreadCount: number;
  isPreviewMode?: boolean;
  onClose: () => void;
  onSelectNotification: (item: ParentNotificationItem) => void;
  onMarkAllRead?: () => void;
}

function getCategoryMeta(category: NotificationCategory): {
  label: string;
  icon: React.ReactNode;
  badgeClass: string;
} {
  switch (category) {
    case 'grade':
      return {
        label: 'Bảng điểm',
        icon: <BookOpen className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-emerald-100 text-emerald-800',
      };
    case 'comment':
      return {
        label: 'Nhận xét',
        icon: <MessageCircleHeart className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-pink-100 text-pink-800',
      };
    case 'studyPlan':
      return {
        label: 'Kế hoạch tuần',
        icon: <BookOpenCheck className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-indigo-100 text-indigo-800',
      };
    case 'task':
      return {
        label: 'Nhiệm vụ',
        icon: <CalendarClock className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-amber-100 text-amber-900',
      };
    case 'activity':
      return {
        label: 'Lịch hoạt động',
        icon: <CalendarClock className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-sky-100 text-sky-900',
      };
    case 'calendarDoc':
      return {
        label: 'File lịch',
        icon: <FileText className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-teal-100 text-teal-900',
      };
    case 'photo':
      return {
        label: 'Ảnh của bé',
        icon: <Camera className="w-4 h-4" aria-hidden="true" />,
        badgeClass: 'bg-violet-100 text-violet-900',
      };
  }
}

function formatNotifTimestamp(iso: string): string {
  if (!iso) return '';
  const datePart = iso.slice(0, 10);
  const timePart = iso.length >= 16 ? iso.slice(11, 16) : '';
  const parts = datePart.split('-');
  if (parts.length !== 3) return datePart;
  return timePart ? `${parts[2]}/${parts[1]}/${parts[0]} · ${timePart}` : `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getTargetTabLabel(tab: ParentNotificationTargetTab): string {
  switch (tab) {
    case 'grades':
      return 'Xem bảng điểm';
    case 'comments':
      return 'Xem nhận xét';
    case 'studyPlan':
      return 'Xem KH tuần';
    case 'tasks':
      return 'Xem Lịch & Ảnh';
    default:
      return 'Xem chi tiết';
  }
}

export const ParentNotificationBanner: React.FC<ParentNotificationBannerProps> = ({
  notifications,
  unreadCount,
  isPreviewMode,
  onSelectNotification,
  onOpenCenter,
  onMarkAllRead,
}) => {
  const unreadPreview = useMemo(
    () => notifications.filter((n) => !n.isRead).slice(0, 2),
    [notifications]
  );

  if (unreadCount <= 0 || unreadPreview.length === 0) return null;

  return (
    <section
      data-testid="parent-unread-banner"
      aria-label="Thông báo cập nhật mới cho phụ huynh"
      className="rounded-3xl bg-gradient-to-br from-[#fff5f9] via-white to-[#fff9ec] border-2 border-pink-300/90 p-4 sm:p-5 shadow-[0_10px_28px_rgba(219,39,119,0.1)] space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-pink-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <BellRing className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#9d174d]">
              Có {unreadCount} cập nhật mới cho bé!
            </h2>
            <p className="text-xs font-medium text-[#7c5268]">
              Bấm vào thông báo bên dưới để mở thẳng mục vừa được giáo viên cập nhật.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isPreviewMode && onMarkAllRead && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-pink-200 hover:bg-pink-50 px-3 py-1.5 text-xs font-bold text-pink-700 min-h-[36px] transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Đã đọc hết
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCenter}
            className="inline-flex items-center gap-1 rounded-full bg-pink-600 hover:bg-pink-700 px-3.5 py-1.5 text-xs font-bold text-white min-h-[36px] transition-colors"
          >
            Xem tất cả ({notifications.length})
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {unreadPreview.map((item) => {
          const meta = getCategoryMeta(item.category);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNotification(item)}
              className="w-full text-left rounded-2xl bg-white hover:bg-pink-50/70 border border-pink-200 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}
                >
                  {meta.icon}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-[#3b1d2e] truncate">
                      {item.title}
                    </span>
                    <span className="text-[11px] font-semibold text-[#7c5268] tabular-nums">
                      · {formatNotifTimestamp(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-[#5c364b] line-clamp-2">
                    {item.body}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-pink-700 shrink-0 whitespace-nowrap">
                {getTargetTabLabel(item.targetTab)}
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export const ParentNotificationModal: React.FC<ParentNotificationModalProps> = ({
  open,
  studentName,
  classId,
  notifications,
  unreadCount,
  isPreviewMode,
  onClose,
  onSelectNotification,
  onMarkAllRead,
}) => {
  const [browserNotifStatus, setBrowserNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });

  if (!open) return null;

  const handleEnableBrowserNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserNotifStatus(perm);
    } catch {
      // Ignore permission prompt cancellation inside sandboxed iframes
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="parent-notif-modal-title"
      data-testid="parent-notification-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white border-2 border-pink-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-pink-100 bg-[#fff7fa] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="parent-notif-modal-title"
              className="text-base sm:text-lg font-bold text-[#9d174d] flex items-center gap-2"
            >
              <Bell className="w-5 h-5 text-pink-600 shrink-0" aria-hidden="true" />
              Thông báo cập nhật mới
            </h2>
            <p className="text-xs font-semibold text-[#7c5268] truncate">
              {studentName} · Lớp {classId} · {unreadCount} chưa đọc
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thông báo"
            className="w-9 h-9 rounded-full bg-white border border-pink-200 hover:bg-pink-100 text-[#7c5268] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Thanh thao tác nhanh */}
        <div className="px-5 py-3 border-b border-pink-100 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="text-xs font-semibold text-[#6b4258]">
            {isPreviewMode
              ? 'Đang ở chế độ xem trước của giáo viên (trạng thái chưa đọc của phụ huynh được giữ nguyên).'
              : 'Mỗi khi giáo viên cập nhật điểm, nhận xét, lịch, ảnh... hệ thống sẽ báo ngay tại đây.'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isPreviewMode && unreadCount > 0 && onMarkAllRead && (
              <button
                type="button"
                data-testid="mark-all-notifications-read-btn"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 rounded-full bg-pink-600 hover:bg-pink-700 px-3.5 py-1.5 text-xs font-bold text-white min-h-[34px] transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Đánh dấu tất cả đã đọc
              </button>
            )}
            {!isPreviewMode && browserNotifStatus === 'default' && (
              <button
                type="button"
                onClick={handleEnableBrowserNotif}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 hover:bg-amber-200 px-3 py-1.5 text-xs font-bold text-amber-900 min-h-[34px] transition-colors"
              >
                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                Bật thông báo thiết bị
              </button>
            )}
            {!isPreviewMode && browserNotifStatus === 'granted' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                ✓ Đã bật thông báo trình duyệt
              </span>
            )}
          </div>
        </div>

        {/* Danh sách thông báo */}
        <div className="overflow-y-auto p-4 space-y-2.5 flex-1">
          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-pink-200 bg-[#fffafd] p-8 text-center">
              <div className="text-2xl mb-1" aria-hidden="true">🔔</div>
              <div className="text-sm font-bold text-[#3b1d2e]">
                Chưa có thông báo mới nào
              </div>
              <p className="mt-1 text-xs font-medium text-[#7c5268]">
                Khi giáo viên cập nhật điểm, nhận xét, kế hoạch tuần, nhiệm vụ hoặc ảnh gắn thẻ bé, thông báo sẽ hiện ngay tại đây.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const meta = getCategoryMeta(item.category);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`notification-item-${item.id}`}
                  onClick={() => onSelectNotification(item)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-colors flex items-start gap-3 ${
                    item.isRead
                      ? 'bg-white border-pink-100 hover:bg-pink-50/40'
                      : 'bg-[#fff5f9] border-pink-300 hover:bg-pink-50'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}
                  >
                    {meta.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {!item.isRead && (
                          <span
                            className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                            aria-label="Chưa đọc"
                          />
                        )}
                        <span className="text-sm font-bold text-[#3b1d2e]">
                          {item.title}
                        </span>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#5c364b] leading-relaxed">
                      {item.body}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#7c5268]">
                      <span className="tabular-nums">{formatNotifTimestamp(item.createdAt)}</span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-pink-700">
                        {getTargetTabLabel(item.targetTab)}
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
