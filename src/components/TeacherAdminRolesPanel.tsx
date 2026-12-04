import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  KeyRound,
  Lock,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
} from 'lucide-react';
import {
  ADMIN_ROLE_LABELS,
  AdminAccountView,
  AdminRole,
  TeacherBootstrapResponse,
} from '../core/contactBookEngine';

type AccountCreateChoice = 'STUDENT' | 'TEACHER' | 'TEACHER_ADMIN' | 'OWNER';

interface TeacherAdminRolesPanelProps {
  data: TeacherBootstrapResponse;
  onAddStudent: (payload: {
    fullName: string;
    customPin?: string;
  }) => {
    ok: boolean;
    studentId?: string;
    fullName?: string;
    oneTimePin?: string;
    message: string;
  };
  onCreateAdminAccount: (payload: {
    username: string;
    displayName: string;
    adminRole: AdminRole;
    tempPassword?: string;
  }) => { ok: boolean; message: string; oneTimePassword?: string };
  onUpdateAdminRole: (payload: {
    username: string;
    adminRole: AdminRole;
  }) => { ok: boolean; message: string };
  onDeleteAdminAccount: (username: string) => { ok: boolean; message: string };
  onOpenSelfPasswordModal: () => void;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

export const TeacherAdminRolesPanel: React.FC<TeacherAdminRolesPanelProps> = ({
  data,
  onAddStudent,
  onCreateAdminAccount,
  onUpdateAdminRole,
  onDeleteAdminAccount,
  onOpenSelfPasswordModal,
  onFeedback,
}) => {
  const isOwner = data.teacher.adminRole === 'OWNER';
  const [roleChoice, setRoleChoice] = useState<AccountCreateChoice>('TEACHER');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [createdBanner, setCreatedBanner] = useState<{
    loginId: string;
    displayName: string;
    password: string;
    roleLabel: string;
  } | null>(null);
  const [confirmDeleteAdmin, setConfirmDeleteAdmin] = useState<AdminAccountView | null>(null);

  const ownerCount = data.admins.filter((a) => a.adminRole === 'OWNER').length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (roleChoice === 'STUDENT') {
      const res = onAddStudent({
        fullName: displayName,
        customPin: tempPassword.trim() || undefined,
      });
      if (!res.ok) {
        onFeedback({ type: 'err', text: res.message });
        return;
      }
      setCreatedBanner({
        loginId: res.studentId || '',
        displayName: res.fullName || displayName.trim(),
        password: res.oneTimePin || '',
        roleLabel: 'Học sinh',
      });
      setUsername('');
      setDisplayName('');
      setTempPassword('');
      onFeedback({ type: 'ok', text: res.message });
      return;
    }

    const res = onCreateAdminAccount({
      username,
      displayName,
      adminRole: roleChoice,
      tempPassword: tempPassword.trim() || undefined,
    });
    if (!res.ok) {
      onFeedback({ type: 'err', text: res.message });
      return;
    }
    setCreatedBanner({
      loginId: username.trim().replace(/\s+/g, ' ').toLowerCase(),
      displayName: displayName.trim(),
      password: res.oneTimePassword || '',
      roleLabel: ADMIN_ROLE_LABELS[roleChoice],
    });
    setUsername('');
    setDisplayName('');
    setTempPassword('');
    setRoleChoice('TEACHER');
    onFeedback({ type: 'ok', text: res.message });
  };

  const handleRoleChange = (admin: AdminAccountView, nextRole: AdminRole) => {
    if (nextRole === admin.adminRole) return;
    const res = onUpdateAdminRole({ username: admin.username, adminRole: nextRole });
    onFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteAdmin) return;
    const res = onDeleteAdminAccount(confirmDeleteAdmin.username);
    onFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    setConfirmDeleteAdmin(null);
  };

  const renderRoleBadge = (role: AdminRole) => {
    if (role === 'OWNER') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
          👑 Owner
        </span>
      );
    }
    if (role === 'TEACHER_ADMIN') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-sky-100 text-sky-900 border border-sky-200">
          🛡️ admin
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-teal-100 text-teal-900 border border-teal-200">
        👩‍🏫 Giáo viên
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Bảng mô tả phân cấp quyền: Owner / admin / Giáo viên / Học sinh */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" aria-hidden="true" />
              Phân quyền tài khoản · Lớp {data.teacher.classId}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#6b4258] mt-0.5">
              Hỗ trợ phân loại rõ ràng: <strong>Owner</strong>, <strong>admin</strong>, <strong>Giáo viên</strong> và <strong>Học sinh</strong>. Owner &amp; admin đều có thể tự đổi mật khẩu bất cứ lúc nào.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                isOwner
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : data.teacher.adminRole === 'TEACHER_ADMIN'
                  ? 'bg-sky-100 text-sky-900 border border-sky-200'
                  : 'bg-teal-100 text-teal-900 border border-teal-200'
              }`}
            >
              {isOwner ? (
                <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {ADMIN_ROLE_LABELS[data.teacher.adminRole]} · {data.teacher.username}
            </span>
            <button
              type="button"
              onClick={onOpenSelfPasswordModal}
              className="inline-flex items-center gap-1.5 min-h-[38px] rounded-full bg-pink-600 hover:bg-pink-700 px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              Đổi mật khẩu của tôi
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
              <Crown className="w-4 h-4 text-amber-600" aria-hidden="true" />
              Owner ({data.admins.filter((a) => a.adminRole === 'OWNER').length})
            </div>
            <ul className="text-xs font-medium text-[#5c364b] space-y-1.5">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Toàn quyền giảng dạy, tạo lớp mới, xem mã Apps Script &amp; đổi mật khẩu</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Reset/xóa từng phần, xóa tổng &amp; phân quyền Giáo viên / admin / Học sinh</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-sky-950">
              <ShieldCheck className="w-4 h-4 text-sky-600" aria-hidden="true" />
              admin ({data.admins.filter((a) => a.adminRole === 'TEACHER_ADMIN').length})
            </div>
            <ul className="text-xs font-medium text-[#5c364b] space-y-1.5">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Nhập điểm, kế hoạch tuần, nhận xét, lịch, ảnh, tạo tài khoản HS &amp; tự đổi mật khẩu</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Không được xóa tổng, xem mã Apps Script hoặc chỉnh quyền Owner</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-teal-950">
              <UserCog className="w-4 h-4 text-teal-600" aria-hidden="true" />
              Giáo viên ({data.admins.filter((a) => a.adminRole === 'TEACHER').length}) &amp; Học sinh ({data.students.length})
            </div>
            <ul className="text-xs font-medium text-[#5c364b] space-y-1.5">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span><strong>Giáo viên</strong>: cập nhật điểm, bài học, nhận xét, lịch, ảnh &amp; đổi mật khẩu</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span><strong>Học sinh</strong>: phụ huynh đăng nhập xem riêng thông tin &amp; thông báo của con</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Danh sách tài khoản Giáo viên / admin / Owner hiện có */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#9d174d]">
            Danh sách tài khoản Owner / admin / Giáo viên lớp {data.teacher.classId} ({data.admins.length})
          </h3>
        </div>

        <div className="divide-y divide-pink-100">
          {data.admins.map((admin) => {
            const isSelf = admin.username === data.teacher.username;
            const isLastOwner = admin.adminRole === 'OWNER' && ownerCount <= 1;
            return (
              <div
                key={admin.username}
                data-testid={`admin-row-${admin.username}`}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#3b1d2e]">{admin.displayName}</span>
                    {renderRoleBadge(admin.adminRole)}
                    {isSelf && (
                      <span className="text-[11px] font-bold text-pink-700">(Đang đăng nhập)</span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-[#7c5268] font-mono mt-0.5">
                    {admin.username} · Lớp {admin.classId}
                  </div>
                </div>

                {isOwner && (
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Đổi phân quyền cho ${admin.displayName}`}
                      disabled={isLastOwner}
                      value={admin.adminRole}
                      onChange={(e) => handleRoleChange(admin, e.target.value as AdminRole)}
                      className="min-h-[40px] rounded-full border border-pink-200 bg-[#fff7fa] disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                    >
                      <option value="TEACHER">Giáo viên</option>
                      <option value="TEACHER_ADMIN">admin</option>
                      <option value="OWNER">Owner</option>
                    </select>

                    <button
                      type="button"
                      disabled={isSelf || isLastOwner}
                      onClick={() => setConfirmDeleteAdmin(admin)}
                      aria-label={`Xóa tài khoản ${admin.displayName}`}
                      className="min-h-[40px] min-w-[40px] rounded-full bg-rose-50 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed text-rose-700 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Form thêm tài khoản mới (hỗ trợ đủ lựa chọn: Học sinh, Giáo viên, admin, Owner) */}
      {isOwner ? (
        <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
          <h3 className="text-base font-bold text-[#9d174d] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-pink-600" aria-hidden="true" />
            Tạo tài khoản mới cho lớp {data.teacher.classId} (tự động đưa vào hàng đợi Google Sheet)
          </h3>

          {createdBanner && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs sm:text-sm font-semibold text-emerald-950 space-y-1"
            >
              <div className="font-bold">
                Đã tạo tài khoản {createdBanner.roleLabel}: {createdBanner.displayName}
              </div>
              <div className="font-mono">
                Tài khoản: <strong>{createdBanner.loginId}</strong> · Mật khẩu: <strong>{createdBanner.password}</strong>
              </div>
            </div>
          )}

          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="admin-new-role" className="block text-xs font-bold text-[#7c5268] mb-1">
                Phân quyền vai trò
              </label>
              <select
                id="admin-new-role"
                data-testid="create-account-role-select"
                value={roleChoice}
                onChange={(e) => setRoleChoice(e.target.value as AccountCreateChoice)}
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-bold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
              >
                <option value="TEACHER">Giáo viên</option>
                <option value="STUDENT">Học sinh</option>
                <option value="TEACHER_ADMIN">admin</option>
                <option value="OWNER">Owner (Chủ sở hữu)</option>
              </select>
            </div>

            <div>
              <label htmlFor="admin-new-name" className="block text-xs font-bold text-[#7c5268] mb-1">
                {roleChoice === 'STUDENT' ? 'Họ và tên học sinh (kèm biệt danh nếu có)' : 'Tên hiển thị'}
              </label>
              <input
                id="admin-new-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={
                  roleChoice === 'STUDENT'
                    ? 'Ví dụ: Trần Gia Huy (Lucas)'
                    : 'Ví dụ: Cô Minh Châu (GV Tiếng Anh)'
                }
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
              />
            </div>

            {roleChoice !== 'STUDENT' && (
              <div>
                <label htmlFor="admin-new-username" className="block text-xs font-bold text-[#7c5268] mb-1">
                  Tên đăng nhập (không dấu, có thể có khoảng trắng)
                </label>
                <input
                  id="admin-new-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ví dụ: co minh chau hoặc gv.minhchau"
                  className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
                />
              </div>
            )}

            <div className={roleChoice === 'STUDENT' ? 'md:col-span-2' : ''}>
              <label htmlFor="admin-new-pass" className="block text-xs font-bold text-[#7c5268] mb-1">
                {roleChoice === 'STUDENT'
                  ? 'Password học sinh (4–8 số, để trống = tự tạo 6 số)'
                  : 'Mật khẩu khởi tạo (để trống = tự tạo ngẫu nhiên)'}
              </label>
              <input
                id="admin-new-pass"
                type="text"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                placeholder={roleChoice === 'STUDENT' ? 'Trống = tự tạo PIN 6 chữ số' : 'Trống = tự tạo mật khẩu mạnh'}
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-6 py-2.5 text-sm font-bold text-white transition-colors"
              >
                Tạo tài khoản mới
              </button>
            </div>
          </form>
        </section>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs sm:text-sm font-semibold text-amber-950">
          <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            Bạn đang đăng nhập bằng tài khoản <strong>{ADMIN_ROLE_LABELS[data.teacher.adminRole]}</strong>. Bạn có thể tự đổi mật khẩu của mình bằng nút <strong>Đổi mật khẩu của tôi</strong> ở trên. Chỉ tài khoản <strong>Owner</strong> mới có quyền thêm hoặc phân quyền tài khoản Giáo viên / admin.
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa tài khoản */}
      {confirmDeleteAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-admin-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="delete-admin-modal-title" className="text-lg font-bold text-rose-900">
                  Xóa tài khoản
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  Xóa tài khoản <strong>{confirmDeleteAdmin.displayName}</strong> ({confirmDeleteAdmin.username}) khỏi lớp {data.teacher.classId}? Phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi ngay.
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xóa tài khoản
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAdmin(null)}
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
