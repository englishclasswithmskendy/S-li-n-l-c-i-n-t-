import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';

interface TeacherFirstPasswordModalProps {
  displayName: string;
  onChangePassword: (currentPassword: string, newPassword: string) => { ok: boolean; message?: string };
  onLogout: () => void;
}

export const TeacherFirstPasswordModal: React.FC<TeacherFirstPasswordModalProps> = ({
  displayName,
  onChangePassword,
  onLogout,
}) => {
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (newPwd.trim().length < 6) {
      setErrorMsg('Mật khẩu mới cần có ít nhất 6 ký tự.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setErrorMsg('Hai lần nhập mật khẩu mới chưa khớp nhau.');
      return;
    }
    const res = onChangePassword(currentPwd, newPwd);
    if (!res.ok) {
      setErrorMsg(res.message || 'Không thể đổi mật khẩu.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-3xl bg-white border-2 border-pink-200 p-6 sm:p-7 shadow-[0_14px_36px_rgba(219,39,119,0.10)]">
        <div className="w-12 h-12 rounded-2xl bg-pink-100 text-pink-700 flex items-center justify-center mb-4">
          <LockKeyhole className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-[#9d174d]">
          Đổi mật khẩu lần đầu
        </h1>
        <p className="mt-1.5 text-sm font-medium text-[#6b4258] leading-relaxed">
          Chào <strong>{displayName}</strong>! Vì đây là lần đăng nhập đầu tiên bằng mật khẩu tạm, cô vui lòng đặt mật khẩu riêng để bảo vệ dữ liệu lớp học nhé.
        </p>

        {errorMsg && (
          <div role="alert" className="mt-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="cp-current" className="block text-xs font-bold text-[#7c5268] mb-1.5">
              Mật khẩu tạm hiện tại
            </label>
            <input
              id="cp-current"
              type="password"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              placeholder="Ví dụ: GV5I399"
              required
              className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cp-new" className="block text-xs font-bold text-[#7c5268] mb-1.5">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <input
              id="cp-new"
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Nhập mật khẩu mới của cô"
              required
              className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cp-confirm" className="block text-xs font-bold text-[#7c5268] mb-1.5">
              Nhập lại mật khẩu mới
            </label>
            <input
              id="cp-confirm"
              type="password"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              placeholder="Gõ lại giống mật khẩu mới"
              required
              className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:from-pink-600 hover:to-rose-700 transition-colors"
            >
              Lưu mật khẩu & Tiếp tục
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[46px] rounded-full bg-pink-100 px-5 py-2.5 text-sm font-bold text-pink-800 hover:bg-pink-200 transition-colors"
            >
              Đăng xuất
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
