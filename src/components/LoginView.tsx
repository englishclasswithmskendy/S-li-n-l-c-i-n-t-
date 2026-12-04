import React, { useState } from 'react';
import {
  BookOpen,
  Crown,
  Dices,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { APP_TITLE, DEFAULT_CLASS_ID } from '../core/config';
import {
  generateStrongTeacherPassword,
  OWNER_CANONICAL_USERNAME,
} from '../core/contactBookEngine';

interface LoginViewProps {
  availableClasses: string[];
  initialOwnerPassword: string | null;
  onLoginParent: (classId: string, studentName: string, pin: string) => { ok: boolean; message?: string };
  onLoginTeacher: (classId: string, username: string, password: string) => { ok: boolean; message?: string };
  onSetupInitialOwnerPassword: (classId: string, newPassword: string) => { ok: boolean; message?: string };
}

export const LoginView: React.FC<LoginViewProps> = ({
  availableClasses,
  initialOwnerPassword,
  onLoginParent,
  onLoginTeacher,
  onSetupInitialOwnerPassword,
}) => {
  const [roleTab, setRoleTab] = useState<'PARENT' | 'TEACHER'>('PARENT');
  const [classId, setClassId] = useState(DEFAULT_CLASS_ID);
  const [studentName, setStudentName] = useState('');
  const [pin, setPin] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Thiết lập mật khẩu tự tạo lần đầu cho Owner ("ms phung")
  const [showOwnerSetup, setShowOwnerSetup] = useState(false);
  const [ownerSetupPwd, setOwnerSetupPwd] = useState('');
  const [ownerSetupConfirm, setOwnerSetupConfirm] = useState('');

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

  const handleOwnerSetupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (ownerSetupPwd.trim().length < 6) {
      setErrorMsg('Mật khẩu tự tạo cho Owner cần có ít nhất 6 ký tự.');
      return;
    }
    if (ownerSetupPwd !== ownerSetupConfirm) {
      setErrorMsg('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    const res = onSetupInitialOwnerPassword(classId, ownerSetupPwd);
    if (!res.ok) {
      setErrorMsg(res.message || 'Không thể thiết lập mật khẩu Owner.');
    }
  };

  const handleGenerateRandomOwnerPwd = () => {
    const generated = generateStrongTeacherPassword('MP');
    setOwnerSetupPwd(generated);
    setOwnerSetupConfirm(generated);
    setShowSecret(true);
    setErrorMsg('');
  };

  const fillDemoParent = (nameVal: string, pinVal: string) => {
    setRoleTab('PARENT');
    setShowOwnerSetup(false);
    setClassId('5I3');
    setStudentName(nameVal);
    setPin(pinVal);
    setErrorMsg('');
  };

  const fillDemoTeacher = (u: string, p: string) => {
    setRoleTab('TEACHER');
    setShowOwnerSetup(false);
    setClassId('5I3');
    setUsername(u);
    setPassword(p);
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
                  <span className="font-bold text-[#3b1d2e]">Đồng bộ trực tiếp Google Sheets</span> — Đọc file điểm Excel của trường và xuất tài khoản mới về Google Sheet trên Drive.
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
                Truy cập nhanh lớp 5I3
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                data-testid="quick-fill-owner-btn"
                onClick={() =>
                  fillDemoTeacher(OWNER_CANONICAL_USERNAME, initialOwnerPassword || '')
                }
                className="rounded-2xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100/70 px-3 py-2.5 text-left transition-colors min-h-[44px]"
              >
                <div className="text-xs font-bold text-amber-950 whitespace-nowrap">👑 Owner · Cô Phụng</div>
                <div className="text-[11px] font-medium text-amber-800 font-mono whitespace-nowrap">
                  {initialOwnerPassword
                    ? `${OWNER_CANONICAL_USERNAME} · ${initialOwnerPassword}`
                    : `${OWNER_CANONICAL_USERNAME} · Đã lưu mật khẩu riêng`}
                </div>
              </button>
              <button
                type="button"
                data-testid="quick-fill-admin-btn"
                onClick={() => fillDemoTeacher('trogiang', 'Admin5I3!')}
                className="rounded-2xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 px-3 py-2.5 text-left transition-colors min-h-[44px]"
              >
                <div className="text-xs font-bold text-sky-950 whitespace-nowrap">🛡️ admin · Cô Lan Anh</div>
                <div className="text-[11px] font-medium text-sky-800 font-mono whitespace-nowrap">
                  trogiang · Admin5I3!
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
                Chọn vai trò Phụ huynh hoặc Giáo viên / Owner / admin để bắt đầu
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
                  setShowOwnerSetup(false);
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

            {/* Khung tự tạo & lưu mật khẩu Owner lần đầu */}
            {roleTab === 'TEACHER' && initialOwnerPassword !== null && showOwnerSetup ? (
              <form onSubmit={handleOwnerSetupSubmit} className="space-y-3.5" noValidate>
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    Tự tạo &amp; lưu mật khẩu cho Owner (“{OWNER_CANONICAL_USERNAME}”)
                  </div>
                  <p className="text-[#6b4258]">
                    Mật khẩu mới được mã hóa an toàn và lưu lâu dài trên trình duyệt. Cô cũng có thể đổi lại bất cứ lúc nào sau khi đăng nhập.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#7c5268] mb-1">
                    Tên đăng nhập Owner
                  </label>
                  <input
                    type="text"
                    value={OWNER_CANONICAL_USERNAME}
                    readOnly
                    className="w-full min-h-[44px] rounded-2xl border-2 border-amber-200 bg-amber-50/50 px-4 py-2 text-sm font-mono font-bold text-amber-950"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="owner-setup-pwd" className="text-xs font-bold text-[#7c5268]">
                      Mật khẩu tự tạo (tối thiểu 6 ký tự)
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateRandomOwnerPwd}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-pink-700 hover:underline"
                    >
                      <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                      Tạo ngẫu nhiên
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="owner-setup-pwd"
                      data-testid="owner-setup-pwd-input"
                      type={showSecret ? 'text' : 'password'}
                      value={ownerSetupPwd}
                      onChange={(e) => setOwnerSetupPwd(e.target.value)}
                      placeholder="Nhập mật khẩu Owner muốn lưu"
                      autoComplete="new-password"
                      className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] pl-4 pr-12 py-2.5 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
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

                <div>
                  <label htmlFor="owner-setup-confirm" className="block text-xs font-bold text-[#7c5268] mb-1">
                    Nhập lại mật khẩu
                  </label>
                  <input
                    id="owner-setup-confirm"
                    data-testid="owner-setup-confirm-input"
                    type={showSecret ? 'text' : 'password'}
                    value={ownerSetupConfirm}
                    onChange={(e) => setOwnerSetupConfirm(e.target.value)}
                    placeholder="Nhập lại giống mật khẩu ở trên"
                    autoComplete="new-password"
                    className="w-full min-h-[46px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    data-testid="owner-setup-submit-btn"
                    className="flex-1 min-h-[48px] rounded-full bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-600 hover:to-rose-700 px-5 py-3 text-sm font-bold text-white shadow-md"
                  >
                    Lưu mật khẩu &amp; Vào trang Owner
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowOwnerSetup(false);
                      setErrorMsg('');
                    }}
                    className="min-h-[48px] rounded-full bg-pink-100 hover:bg-pink-200 px-4 py-3 text-xs font-bold text-pink-800"
                  >
                    Quay lại
                  </button>
                </div>
              </form>
            ) : (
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
                  {availableClasses.length > 1 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#7c5268]">Chọn nhanh lớp:</span>
                      {availableClasses.map((cid) => (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => {
                            setClassId(cid);
                            setErrorMsg('');
                          }}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                            classId.trim().toUpperCase() === cid
                              ? 'bg-pink-600 border-pink-600 text-white'
                              : 'bg-pink-50 border-pink-200 text-pink-800 hover:bg-pink-100'
                          }`}
                        >
                          {cid}
                        </button>
                      ))}
                    </div>
                  )}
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
                        placeholder={`Ví dụ: ${OWNER_CANONICAL_USERNAME}`}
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
                          placeholder="Nhập mật khẩu Owner / admin / Giáo viên"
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

                    {initialOwnerPassword !== null && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-amber-950">
                          Lần đầu dùng tài khoản Owner <strong className="font-mono">{OWNER_CANONICAL_USERNAME}</strong>?
                        </span>
                        <button
                          type="button"
                          data-testid="open-owner-setup-btn"
                          onClick={() => {
                            setShowOwnerSetup(true);
                            setErrorMsg('');
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-full bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-[11px] font-bold text-white whitespace-nowrap shrink-0"
                        >
                          <Crown className="w-3 h-3" aria-hidden="true" />
                          Tự tạo &amp; lưu mật khẩu
                        </button>
                      </div>
                    )}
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
            )}

            <p className="mt-4 text-center text-xs font-medium text-[#8c6478]">
              Quên Password? Phụ huynh nhắn trực tiếp cho cô giáo để được cấp lại ngay nhé.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
