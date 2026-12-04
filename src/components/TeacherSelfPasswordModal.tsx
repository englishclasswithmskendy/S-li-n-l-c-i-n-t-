import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck, X } from 'lucide-react';
import { ADMIN_ROLE_LABELS, AdminRole } from '../core/contactBookEngine';

interface TeacherSelfPasswordModalProps {
  username: string;
  displayName: string;
  adminRole: AdminRole;
  onChangePassword: (currentPassword: string, newPassword: string) => { ok: boolean; message: string };
  onClose: () => void;
}

export const TeacherSelfPasswordModal: React.FC<TeacherSelfPasswordModalProps> = ({
  username,
  displayName,
  adminRole,
  onChangePassword,
  onClose,
}) => {
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!currentPwd) {
      setErrorMsg('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPwd.trim().length < 6) {
      setErrorMsg('Mật khẩu mới cần có ít nhất 6 ký tự.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setErrorMsg('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    const res = onChangePassword(currentPwd, newPwd);
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    setSuccessMsg(res.message);
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="self-change-pwd-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border-2 border-pink-200 p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-pink-100 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-pink-700" aria-hidden="true" />
            </div>
            <div>
              <h2 id="self-change-pwd-title" className="text-lg font-bold text-[#9d174d]">
                Đổi mật khẩu tài khoản
              </h2>
              <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
                {displayName} · <span className="font-mono">{username}</span> ({ADMIN_ROLE_LABELS[adminRole]})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ đổi mật khẩu"
            className="min-h-[38px] min-w-[38px] rounded-full bg-pink-50 hover:bg-pink-100 text-[#8c4b6a] flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-900"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            data-testid="self-pwd-success"
            className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-3 text-xs font-bold text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="self-pwd-current" className="block text-xs font-bold text-[#7c5268] mb-1">
              Mật khẩu hiện tại
            </label>
            <div className="relative">
              <input
                id="self-pwd-current"
                data-testid="self-pwd-current-input"
                type={showPwd ? 'text' : 'password'}
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                autoComplete="current-password"
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] pl-3.5 pr-11 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#8c4b6a] hover:bg-pink-50"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="self-pwd-new" className="block text-xs font-bold text-[#7c5268] mb-1">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <input
              id="self-pwd-new"
              data-testid="self-pwd-new-input"
              type={showPwd ? 'text' : 'password'}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="self-pwd-confirm" className="block text-xs font-bold text-[#7c5268] mb-1">
              Nhập lại mật khẩu mới
            </label>
            <input
              id="self-pwd-confirm"
              data-testid="self-pwd-confirm-input"
              type={showPwd ? 'text' : 'password'}
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-semibold focus:border-pink-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="rounded-2xl bg-pink-50/80 border border-pink-200 px-3.5 py-2.5 text-[11px] font-semibold text-[#6b4258] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-pink-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Mật khẩu mới được mã hóa an toàn (băm kèm muối ngẫu nhiên) và đồng bộ trên toàn bộ các lớp tài khoản này phụ trách.
            </span>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="submit"
              data-testid="self-pwd-submit-btn"
              className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm"
            >
              Lưu mật khẩu mới
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2.5 text-sm font-bold text-pink-800"
            >
              Đóng
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
