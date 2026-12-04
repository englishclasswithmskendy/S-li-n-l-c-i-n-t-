import React, { useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Crown,
  Lock,
  PlusCircle,
  School,
  UserCog,
} from 'lucide-react';
import { ClassSummary, TeacherBootstrapResponse } from '../core/contactBookEngine';

interface TeacherClassesPanelProps {
  data: TeacherBootstrapResponse;
  onCreateClass: (payload: {
    classId: string;
    className?: string;
    schoolYearStart?: string;
    copySchoolCalendar?: boolean;
    switchToNewClass?: boolean;
  }) => { ok: boolean; classInfo?: ClassSummary; message: string };
  onSwitchClass: (targetClassId: string) => { ok: boolean; message: string };
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

export const TeacherClassesPanel: React.FC<TeacherClassesPanelProps> = ({
  data,
  onCreateClass,
  onSwitchClass,
  onFeedback,
}) => {
  const isOwner = data.teacher.adminRole === 'OWNER';
  const [classIdInput, setClassIdInput] = useState('');
  const [classNameInput, setClassNameInput] = useState('');
  const [schoolYearStart, setSchoolYearStart] = useState(
    data.schoolYearStart || '2026-09-07'
  );
  const [copySchoolCalendar, setCopySchoolCalendar] = useState(true);
  const [switchAfterCreate, setSwitchAfterCreate] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateClass({
      classId: classIdInput,
      className: classNameInput,
      schoolYearStart,
      copySchoolCalendar,
      switchToNewClass: switchAfterCreate,
    });
    if (!res.ok) {
      onFeedback({ type: 'err', text: res.message });
      return;
    }
    setClassIdInput('');
    setClassNameInput('');
    onFeedback({ type: 'ok', text: res.message });
  };

  const handleSwitch = (targetClassId: string) => {
    if (targetClassId === data.teacher.classId) return;
    const res = onSwitchClass(targetClassId);
    onFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  return (
    <div className="space-y-5">
      {/* Danh sách các lớp học giáo viên đang quản lý */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-2">
              <School className="w-5 h-5 text-pink-600" aria-hidden="true" />
              Danh sách lớp học của cô ({data.classes.length})
            </h2>
            <p className="text-xs font-medium text-[#7c5268] mt-0.5">
              Ở mọi lớp học, giáo viên đều có đầy đủ công cụ nhập điểm, kế hoạch tuần, nhận xét, lịch hoạt động, ảnh và học sinh mỗi lớp được xem giao diện sổ liên lạc đầy đủ, riêng tư như nhau.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {data.classes.map((cls) => {
            const isActive = cls.classId === data.teacher.classId;
            return (
              <div
                key={cls.classId}
                data-testid={`class-card-${cls.classId}`}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isActive
                    ? 'border-pink-400 bg-[#fff5f9]'
                    : 'border-pink-200 bg-[#fffafd]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-base font-bold text-[#3b1d2e]">
                          {cls.className || `Lớp ${cls.classId}`}
                        </span>
                        <span className="rounded-full bg-pink-100 text-pink-800 px-2 py-0.5 text-[11px] font-bold font-mono">
                          {cls.classId}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        {cls.adminRole === 'OWNER' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5">
                            <Crown className="w-3 h-3" aria-hidden="true" />
                            Owner · Toàn quyền
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-900 border border-sky-200 px-2 py-0.5">
                            <UserCog className="w-3 h-3" aria-hidden="true" />
                            Admin
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-2 py-0.5">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Đang mở
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-semibold text-[#6b4258] tabular-nums">
                    {cls.studentCount} học sinh · {cls.gradeCount} bảng điểm môn · {cls.studyPlanCount} kế hoạch tuần
                  </div>
                  <div className="text-[11px] font-medium text-[#7c5268] tabular-nums">
                    Khai giảng năm học: {cls.schoolYearStart}
                  </div>
                </div>

                <div>
                  {isActive ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-pink-700">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      Cô đang thao tác trên lớp này
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid={`switch-class-btn-${cls.classId}`}
                      onClick={() => handleSwitch(cls.classId)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1c314e] hover:bg-[#14253c] text-white px-4 py-2 text-xs font-bold min-h-[40px] transition-colors"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      Chuyển sang lớp {cls.classId}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tạo thêm lớp học mới (Chỉ Owner) */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[#9d174d] flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-pink-600" aria-hidden="true" />
            Tạo thêm lớp học mới
          </h3>
          <p className="text-xs font-medium text-[#7c5268] mt-1 leading-relaxed">
            Lớp mới sẽ được cấp đầy đủ toàn bộ chức năng (Điểm, Kế hoạch tuần, Nhận xét, Lịch & Nhiệm vụ, Ảnh, Thông báo phụ huynh, Quản trị). Tài khoản Owner của cô tự động có toàn quyền trên lớp mới, và phụ huynh lớp mới đăng nhập bằng mã lớp mới sẽ thấy giao diện đầy đủ y hệt lớp {data.teacher.classId}.
          </p>
        </div>

        {!isOwner ? (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-2.5 text-xs font-semibold text-amber-900">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>
              Chỉ tài khoản <strong>Owner (Chủ sở hữu)</strong> mới được tạo thêm lớp học mới.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="new-class-id"
                  className="block text-xs font-bold text-[#7c5268] mb-1.5"
                >
                  Mã lớp * (2–16 ký tự)
                </label>
                <input
                  id="new-class-id"
                  data-testid="new-class-id-input"
                  type="text"
                  required
                  value={classIdInput}
                  onChange={(e) => setClassIdInput(e.target.value.toUpperCase())}
                  placeholder="Ví dụ: 5I4, 4A1, 3B2"
                  className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-bold uppercase text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-class-name"
                  className="block text-xs font-bold text-[#7c5268] mb-1.5"
                >
                  Tên hiển thị lớp (tùy chọn)
                </label>
                <input
                  id="new-class-name"
                  data-testid="new-class-name-input"
                  type="text"
                  value={classNameInput}
                  onChange={(e) => setClassNameInput(e.target.value)}
                  placeholder="Ví dụ: Lớp 5I4 · Quốc tế"
                  className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-class-year-start"
                  className="block text-xs font-bold text-[#7c5268] mb-1.5"
                >
                  Ngày bắt đầu năm học
                </label>
                <input
                  id="new-class-year-start"
                  type="date"
                  value={schoolYearStart}
                  onChange={(e) => setSchoolYearStart(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 text-xs font-semibold text-[#5c364b]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={copySchoolCalendar}
                  onChange={(e) => setCopySchoolCalendar(e.target.checked)}
                  className="w-4 h-4 accent-pink-600 rounded"
                />
                <span>Tự động sao chép Lịch năm học toàn trường sang lớp mới</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={switchAfterCreate}
                  onChange={(e) => setSwitchAfterCreate(e.target.checked)}
                  className="w-4 h-4 accent-pink-600 rounded"
                />
                <span>Chuyển sang lớp mới ngay sau khi tạo</span>
              </label>
            </div>

            <button
              type="submit"
              data-testid="create-class-submit-btn"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-6 py-2.5 text-sm font-bold text-white min-h-[46px] transition-all shadow-sm"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              Tạo lớp học mới
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
