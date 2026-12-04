import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  buildSampleBulkAccountsWorkbookBuffer,
  BULK_ROLE_LABELS,
  BulkAccountRole,
  BulkAccountWorkbookPreview,
  parseBulkAccountsWorkbookBuffer,
  ParsedBulkAccountRow,
} from '../core/accountBulkParser';
import { CreatedAccountSummary } from '../core/contactBookEngine';
import { triggerBlobDownload, XLSX_MIME_TYPE } from '../core/gradeParser';

interface BulkAccountUploadPanelProps {
  classId: string;
  isOwner: boolean;
  onBulkCreateAccounts: (rows: ParsedBulkAccountRow[]) => {
    ok: boolean;
    createdAccounts: CreatedAccountSummary[];
    skippedCount: number;
    errors: string[];
    message: string;
  };
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

export const BulkAccountUploadPanel: React.FC<BulkAccountUploadPanelProps> = ({
  classId,
  isOwner,
  onBulkCreateAccounts,
  onFeedback,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultRole, setDefaultRole] = useState<BulkAccountRole>('STUDENT');
  const [preview, setPreview] = useState<BulkAccountWorkbookPreview | null>(null);
  const [editableRows, setEditableRows] = useState<ParsedBulkAccountRow[]>([]);
  const [lastCreated, setLastCreated] = useState<CreatedAccountSummary[] | null>(null);

  const handleDownloadTemplate = () => {
    const buf = buildSampleBulkAccountsWorkbookBuffer(classId);
    triggerBlobDownload(
      new Uint8Array(buf),
      `Mau_Tao_Tai_Khoan_Hang_Loat_${classId}.xlsx`,
      XLSX_MIME_TYPE
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseBulkAccountsWorkbookBuffer(buf, file.name, classId, defaultRole);
      setPreview(parsed);
      setEditableRows(parsed.validRows);
      setLastCreated(null);
      if (parsed.validRows.length === 0) {
        onFeedback({
          type: 'err',
          text: parsed.errors[0]?.reason || 'Không tìm thấy dòng tài khoản hợp lệ nào trong file.',
        });
      }
    } catch {
      onFeedback({
        type: 'err',
        text: 'Không đọc được file danh sách. Vui lòng dùng định dạng .xlsx, .xls hoặc .csv.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRowRoleChange = (idx: number, nextRole: BulkAccountRole) => {
    setEditableRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, role: nextRole } : row))
    );
  };

  const handleRemoveRow = (idx: number) => {
    setEditableRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirmCreate = () => {
    if (editableRows.length === 0) return;
    const res = onBulkCreateAccounts(editableRows);
    onFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    if (res.createdAccounts.length > 0) {
      setLastCreated(res.createdAccounts);
      setPreview(null);
      setEditableRows([]);
    }
  };

  const studentCount = editableRows.filter((r) => r.role === 'STUDENT').length;
  const teacherCount = editableRows.filter((r) => r.role === 'TEACHER').length;
  const adminCount = editableRows.filter((r) => r.role === 'ADMIN').length;

  return (
    <section
      data-testid="bulk-account-upload-panel"
      className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[#9d174d] flex items-center gap-2">
            <Users className="w-5 h-5 text-pink-600 shrink-0" aria-hidden="true" />
            Tải lên danh sách tạo tài khoản &amp; mật khẩu đồng loạt
          </h3>
          <p className="text-xs sm:text-sm font-medium text-[#6b4258] mt-0.5">
            Upload file Excel / CSV để tự động tạo tài khoản &amp; mật khẩu cho <strong>Học sinh</strong>, <strong>Giáo viên</strong> hoặc <strong>admin</strong> cùng lúc, sau đó đẩy thẳng về Google Sheet.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-full border border-pink-200 bg-[#fff7fa] hover:bg-pink-100 px-4 py-2 text-xs font-bold text-[#9d174d] whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Tải file Excel mẫu
        </button>
      </div>

      {/* Bộ chọn phân quyền mặc định & nút upload danh sách */}
      <div className="rounded-2xl bg-[#fff7fa] border border-pink-200 p-4 flex flex-col md:flex-row md:items-end gap-3">
        <div className="md:w-64">
          <label htmlFor="bulk-default-role" className="block text-xs font-bold text-[#7c5268] mb-1">
            Phân quyền mặc định (khi file không ghi cột Phân quyền)
          </label>
          <select
            id="bulk-default-role"
            data-testid="bulk-default-role-select"
            value={defaultRole}
            onChange={(e) => setDefaultRole(e.target.value as BulkAccountRole)}
            className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-white px-3.5 py-2 text-sm font-bold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
          >
            <option value="STUDENT">Học sinh</option>
            <option value="TEACHER" disabled={!isOwner}>
              Giáo viên{!isOwner ? ' (chỉ Owner)' : ''}
            </option>
            <option value="ADMIN" disabled={!isOwner}>
              admin{!isOwner ? ' (chỉ Owner)' : ''}
            </option>
          </select>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            ref={fileInputRef}
            id="bulk-account-file-input"
            data-testid="bulk-account-file-input"
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="sr-only"
          />
          <label
            htmlFor="bulk-account-file-input"
            data-testid="bulk-account-upload-btn"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-5 py-2.5 text-xs sm:text-sm font-bold text-white cursor-pointer shadow-xs whitespace-nowrap"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Upload danh sách (.xlsx / .csv)
          </label>
          <span className="text-[11px] font-semibold text-[#7c5268]">
            Hỗ trợ cột: Lớp · Họ và tên · Phân quyền (Học sinh / Giáo viên / admin) · Tài khoản · Mật khẩu
          </span>
        </div>
      </div>

      {!isOwner && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          <span>
            Tài khoản hiện tại được tạo đồng loạt tài khoản <strong>Học sinh</strong>. Để tạo đồng loạt tài khoản <strong>Giáo viên</strong> và <strong>admin</strong>, vui lòng dùng tài khoản Owner.
          </span>
        </div>
      )}

      {/* Bảng xem trước file vừa upload */}
      {preview && editableRows.length > 0 && (
        <div className="rounded-2xl border-2 border-pink-200 bg-white p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#3b1d2e]">
              <FileSpreadsheet className="w-4 h-4 text-pink-600" aria-hidden="true" />
              <span>
                Xem trước: {preview.fileName} ({editableRows.length} tài khoản)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-pink-50 border border-pink-200 px-2.5 py-0.5 text-pink-800">
                Học sinh: {studentCount}
              </span>
              <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-teal-800">
                Giáo viên: {teacherCount}
              </span>
              <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-sky-800">
                admin: {adminCount}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-pink-100">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-pink-50/90 text-[#9d174d] border-b border-pink-100">
                  <th className="py-2 px-3 font-bold">Lớp</th>
                  <th className="py-2 px-3 font-bold">Họ và tên</th>
                  <th className="py-2 px-3 font-bold">Phân quyền</th>
                  <th className="py-2 px-3 font-bold">Tài khoản</th>
                  <th className="py-2 px-3 font-bold">Mật khẩu</th>
                  <th className="py-2 px-2 font-bold text-right">Bỏ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pink-100">
                {editableRows.map((row, idx) => (
                  <tr key={`${row.rowNumber}-${idx}`}>
                    <td className="py-2 px-3 font-bold text-[#3b1d2e]">{row.classId}</td>
                    <td className="py-2 px-3 font-semibold text-[#3b1d2e]">{row.fullName}</td>
                    <td className="py-2 px-3">
                      <select
                        aria-label={`Phân quyền cho ${row.fullName}`}
                        value={row.role}
                        onChange={(e) => handleRowRoleChange(idx, e.target.value as BulkAccountRole)}
                        className="rounded-xl border border-pink-200 bg-[#fffafd] px-2.5 py-1 text-xs font-bold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                      >
                        <option value="STUDENT">{BULK_ROLE_LABELS.STUDENT}</option>
                        <option value="TEACHER" disabled={!isOwner}>
                          {BULK_ROLE_LABELS.TEACHER}
                        </option>
                        <option value="ADMIN" disabled={!isOwner}>
                          {BULK_ROLE_LABELS.ADMIN}
                        </option>
                      </select>
                    </td>
                    <td className="py-2 px-3 font-mono text-[#6b4258]">
                      {row.loginId || <span className="italic text-pink-600">Tự tạo</span>}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#6b4258]">
                      {row.customPassword || <span className="italic text-emerald-700">Tự tạo ngẫu nhiên</span>}
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        aria-label={`Bỏ dòng ${row.fullName}`}
                        className="p-1 rounded-lg hover:bg-rose-50 text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="confirm-bulk-create-accounts-btn"
              onClick={handleConfirmCreate}
              className="min-h-[44px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-6 py-2 text-xs sm:text-sm font-bold text-white shadow-sm"
            >
              Tạo đồng loạt {editableRows.length} tài khoản &amp; mật khẩu
            </button>
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setEditableRows([]);
              }}
              className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-4 py-2 text-xs font-bold text-pink-800"
            >
              Hủy danh sách
            </button>
          </div>
        </div>
      )}

      {/* Kết quả hiển thị 1 lần sau khi tạo đồng loạt */}
      {lastCreated && lastCreated.length > 0 && (
        <div
          data-testid="bulk-created-result-banner"
          role="status"
          className="rounded-2xl bg-emerald-50 border-2 border-emerald-200 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                Đã tạo thành công {lastCreated.length} tài khoản! Danh sách đã được đưa vào khung Google Sheet phía trên để lưu về Drive.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLastCreated(null)}
              aria-label="Đóng bảng kết quả"
              className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-emerald-200 bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-50 text-emerald-950 border-b border-emerald-200">
                  <th className="py-1.5 px-3 font-bold">Lớp</th>
                  <th className="py-1.5 px-3 font-bold">Phân quyền</th>
                  <th className="py-1.5 px-3 font-bold">Họ và tên</th>
                  <th className="py-1.5 px-3 font-bold">Tài khoản</th>
                  <th className="py-1.5 px-3 font-bold">Mật khẩu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-100">
                {lastCreated.map((acc, idx) => (
                  <tr key={`${acc.classId}-${acc.loginId}-${idx}`}>
                    <td className="py-1.5 px-3 font-bold">{acc.classId}</td>
                    <td className="py-1.5 px-3 font-bold text-[#9d174d]">{acc.roleLabel}</td>
                    <td className="py-1.5 px-3 font-semibold">{acc.fullName}</td>
                    <td className="py-1.5 px-3 font-mono font-bold">{acc.loginId}</td>
                    <td className="py-1.5 px-3 font-mono font-bold text-emerald-800">{acc.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
