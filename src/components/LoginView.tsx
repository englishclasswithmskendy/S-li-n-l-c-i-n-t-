import React, { useState } from 'react';
import { BookOpen, Eye, EyeOff, KeyRound, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { APP_TITLE, DEFAULT_CLASS_ID } from '../core/config';

interface LoginViewProps {
  onLoginParent: (classId: string, studentName: string, pin: string) => { ok: boolean; message?: string };
  onLoginTeacher: (classId: string, username: string, password: string) => { ok: boolean; message?: string };
  onOpenDeliverables: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onLoginParent,
  onLoginTeacher,
  onOpenDeliverables,
}) => {
  const [roleTab, setRoleTab] = useState<'PARENT' | 'TEACHER'>('PARENT');
  const [classId, setClassId] = useState(DEFAULT_CLASS_ID);
  const [studentName, setStudentName] = useState('');
  const [pin, setPin] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (roleTab === 'PARENT') {
      const res = onLoginParent(classId, studentName, pin);
      if (!res.ok) setErrorMsg(res.message || 'Đăng nhập chưa thành công.');
    } else {
      const res = onLoginTeacher(classId, username, password);
      if (!res.ok) setErrorMsg(res.message || 'Đăng nhập giáo viên chưa thành công.');
    }
  };

  const fillDemoParent = (nameVal: string, pinVal: string) => {
    setRoleTab('PARENT');
    setClassId('5I3');
    setStudentName(nameVal);
    setPin(pinVal);
    setErrorMsg('');
  };

  const fillDemoTeacher = () => {
    setRoleTab('TEACHER');
    setClassId('5I3');
    setUsername('msphung');
    setPassword('GV5I399');
    setErrorMsg('');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Cột trái: Giới thiệu thân thiện & Tài khoản thử nhanh */}
        <section className="lg:col-span-6 space-y-5 order-2 lg:order-1">
          <div className="rounded-3xl bg-white/90 border border-pink-200 p-6 sm:p-7 shadow-[0_12px_32px_rgba(219,39,119,0.08)]">
            <div className="text-4xl mb-2" aria-hidden="true">🌸</div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#9d174d] tracking-tight text-balance">
              {APP_TITLE}
            </h1>
            <p className="mt-2.5 text-sm sm:text-base font-medium text-[#6b4258] leading-relaxed">
              Không gian kết nối nhẹ nhàng giữa cô giáo và gia đình: xem điểm thường xuyên, nhận xét mỗi ngày, nhiệm vụ tuần và khoảnh khắc riêng tư của con.
            </p>

            <div className="mt-5 space-y-3 pt-4 border-t border-pink-100 text-sm text-[#563044]">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-bold text-[#3b1d2e]">Riêng tư từng gia đình</span> — Phụ huynh chỉ thấy điểm, nhận xét và ảnh có gắn thẻ đúng con mình.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-bold text-[#3b1d2e]">Đồng bộ trực tiếp Google Sheets</span> — Đọc file điểm Excel của trường theo tên cột, tự bỏ qua cột xếp hạng & GPA.
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-bold text-[#3b1d2e]">Hỗ trợ tên thân mật</span> — Phụ huynh có thể nhập họ tên có dấu, không dấu hoặc biệt danh (như “Annie”).
                </div>
              </div>
            </div>
          </div>

          {/* Khu vực điền nhanh tài khoản mẫu để cô trải nghiệm ngay */}
          <div className="rounded-3xl bg-white/85 border border-pink-200 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-[#9d174d]">
                Thử nhanh với dữ liệu mẫu lớp 5I3
              </h2>
              <button
                type="button"
                onClick={onOpenDeliverables}
                className="text-xs font-bold text-pink-700 hover:text-pink-900 underline underline-offset-2 whitespace-nowrap"
              >
                Lấy mã Apps Script
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemoParent('Annie', '482915')}
                className="rounded-2xl border border-pink-200 bg-[#fff7fa] hover:bg-pink-50 px-3 py-2.5 text-left transition-colors min-h-[44px]"
              >
                <div className="text-xs font-bold text-[#9d174d] whitespace-nowrap">PH · Minh Anh</div>
                <div className="text-[11px] font-medium text-[#7c5268] tabular-nums whitespace-nowrap">
                  Annie · 482915
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillDemoParent('Annie', '739204')}
                className="rounded-2xl border border-pink-200 bg-[#fff7fa] hover:bg-pink-50 px-3 py-2.5 text-left transition-colors min-h-[44px]"
              >
                <div className="text-xs font-bold text-[#9d174d] whitespace-nowrap">PH · Bảo Anh</div>
                <div className="text-[11px] font-medium text-[#7c5268] tabular-nums whitespace-nowrap">
                  Annie · 739204
                </div>
              </button>
              <button
                type="button"
                onClick={fillDemoTeacher}
                className="rounded-2xl border border-pink-200 bg-[#fff7fa] hover:bg-pink-50 px-3 py-2.5 text-left transition-colors min-h-[44px]"
              >
                <div className="text-xs font-bold text-[#9d174d] whitespace-nowrap">GV · Cô Phụng</div>
                <div className="text-[11px] font-medium text-[#7c5268] font-mono whitespace-nowrap">
                  msphung · GV5I399
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* Cột phải: Thẻ đăng nhập chính */}
        <section className="lg:col-span-6 order-1 lg:order-2">
          <div className="rounded-3xl bg-white border-2 border-pink-200 p-6 sm:p-7 shadow-[0_14px_38px_rgba(219,39,119,0.10)]">
            <div className="text-center mb-5 lg:text-left">
              <h2 className="text-xl font-bold text-[#3b1d2e]">
                Đăng nhập sổ liên lạc
              </h2>
              <p className="text-xs font-semibold text-[#7c5268] mt-1">
                Chọn vai trò Phụ huynh hoặc Giáo viên để bắt đầu
              </p>
            </div>

            {/* Chuyển đổi vai trò Phụ huynh / Giáo viên */}
            <div
              className="grid grid-cols-2 gap-1.5 rounded-full bg-pink-100/90 p-1.5 mb-5"
              role="tablist"
              aria-label="Chọn vai trò đăng nhập"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleTab === 'PARENT'}
                onClick={() => {
                  setRoleTab('PARENT');
                  setErrorMsg('');
                }}
                className={`rounded-full min-h-[44px] text-sm font-bold transition-all whitespace-nowrap ${
                  roleTab === 'PARENT'
                    ? 'bg-white text-pink-700 shadow-sm'
                    : 'text-[#8c4b6a] hover:text-pink-700'
                }`}
              >
                👨‍👩‍👧 Phụ huynh
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleTab === 'TEACHER'}
                onClick={() => {
                  setRoleTab('TEACHER');
                  setErrorMsg('');
                }}
                className={`rounded-full min-h-[44px] text-sm font-bold transition-all whitespace-nowrap ${
                  roleTab === 'TEACHER'
                    ? 'bg-white text-pink-700 shadow-sm'
                    : 'text-[#8c4b6a] hover:text-pink-700'
                }`}
              >
                👩‍🏫 Giáo viên
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-900 leading-relaxed"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-class" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                  Lớp
                </label>
                <input
                  id="login-class"
                  type="text"
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  placeholder="Ví dụ: 5I3"
                  autoComplete="off"
                  className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-bold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              {roleTab === 'PARENT' ? (
                <>
                  <div>
                    <label htmlFor="login-student" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                      Tên của bé
                    </label>
                    <input
                      id="login-student"
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Họ tên hoặc biệt danh (vd: Annie)"
                      autoComplete="off"
                      className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-pin" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-pin"
                        type={showSecret ? 'text' : 'password'}
                        inputMode="numeric"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Nhập 4–8 chữ số do cô cấp"
                        className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] pl-4 pr-12 py-2.5 text-sm font-bold tracking-wider text-[#3b1d2e] tabular-nums focus:border-pink-500 focus:bg-white focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret((s) => !s)}
                        aria-label={showSecret ? 'Ẩn Password' : 'Hiện Password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#8c4b6a] hover:bg-pink-50"
                      >
                        {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="login-username" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                      Tên đăng nhập
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Ví dụ: msphung"
                      autoComplete="username"
                      className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showSecret ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Nhập mật khẩu giáo viên"
                        autoComplete="current-password"
                        className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] pl-4 pr-12 py-2.5 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret((s) => !s)}
                        aria-label={showSecret ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#8c4b6a] hover:bg-pink-50"
                      >
                        {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-pink-500/20 hover:from-pink-600 hover:to-rose-700 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
              >
                {roleTab === 'PARENT' ? (
                  <>
                    <UserCheck className="w-4 h-4" aria-hidden="true" />
                    Mở sổ liên lạc của bé ✨
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    Vào trang quản lý giáo viên
                  </>
                )}
              </button>
            </form>

            <p className="mt-4 text-center text-xs font-medium text-[#8c6478]">
              Quên Password? Phụ huynh nhắn trực tiếp cho cô giáo để được cấp lại ngay nhé.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
