import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Link2Off,
  Loader2,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ACCOUNTS_SHEET_HEADERS,
  AccountSheetExportRow,
  appendAccountsToSpreadsheet,
  DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL,
  DEFAULT_ACCOUNTS_SHEET_TITLE,
  extractDriveFolderId,
  findOrCreateAccountsSpreadsheet,
  formatAccountsForSheetValues,
  getGoogleWorkspaceAccessToken,
  initGoogleWorkspaceAuth,
  LinkedSpreadsheetInfo,
  loadSavedLinkedSpreadsheet,
  saveLinkedSpreadsheetMeta,
  signInGoogleWorkspace,
  signOutGoogleWorkspace,
  WorkspaceUserProfile,
} from '../core/googleWorkspace';
import { triggerBlobDownload, XLSX_MIME_TYPE } from '../core/gradeParser';

interface GoogleSheetsSyncPanelProps {
  pendingAccounts: AccountSheetExportRow[];
  onClearPendingAccounts: () => void;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
  linkedSheet?: LinkedSpreadsheetInfo | null;
  onLinkedSheetChange?: (info: LinkedSpreadsheetInfo | null) => void;
}

export const GoogleSheetsSyncPanel: React.FC<GoogleSheetsSyncPanelProps> = ({
  pendingAccounts,
  onClearPendingAccounts,
  onFeedback,
  linkedSheet: controlledLinkedSheet,
  onLinkedSheetChange,
}) => {
  const [googleUser, setGoogleUser] = useState<WorkspaceUserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getGoogleWorkspaceAccessToken());
  const [authBusy, setAuthBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);

  const [folderUrlInput, setFolderUrlInput] = useState(DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL);
  const [sheetTitleInput, setSheetTitleInput] = useState(DEFAULT_ACCOUNTS_SHEET_TITLE);
  const [existingSheetInput, setExistingSheetInput] = useState('');
  const [internalLinkedSheet, setInternalLinkedSheet] = useState<LinkedSpreadsheetInfo | null>(() =>
    loadSavedLinkedSpreadsheet()
  );
  const [copiedLink, setCopiedLink] = useState(false);

  const linkedSheet =
    controlledLinkedSheet !== undefined ? controlledLinkedSheet : internalLinkedSheet;

  const updateLinkedSheet = (next: LinkedSpreadsheetInfo | null) => {
    setInternalLinkedSheet(next);
    saveLinkedSpreadsheetMeta(next);
    onLinkedSheetChange?.(next);
  };

  // Xác nhận tường minh trước mọi thao tác ghi/tạo trên Google Drive & Google Sheets
  const [pendingAction, setPendingAction] = useState<'CREATE_SHEET' | 'APPEND_ROWS' | null>(null);
  const [lastSyncNote, setLastSyncNote] = useState('');

  useEffect(() => {
    const unsub = initGoogleWorkspaceAuth(
      (profile, token) => {
        setGoogleUser(profile);
        setAccessToken(token);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
      }
    );
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async (): Promise<string | null> => {
    setAuthBusy(true);
    try {
      const { user, accessToken: token } = await signInGoogleWorkspace();
      setGoogleUser(user);
      setAccessToken(token);
      onFeedback({
        type: 'ok',
        text: `Đã kết nối Google Drive & Google Sheets với tài khoản ${user.email}.`,
      });
      return token;
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Chưa thể kết nối Google Workspace. Vui lòng thử lại.',
      });
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRequestWorkspaceAction = async (action: 'CREATE_SHEET' | 'APPEND_ROWS') => {
    const existingToken = accessToken || getGoogleWorkspaceAccessToken();
    if (!existingToken) {
      const token = await handleGoogleSignIn();
      if (!token) return;
    }
    setPendingAction(action);
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleWorkspace();
    setGoogleUser(null);
    setAccessToken(null);
    onFeedback({ type: 'ok', text: 'Đã ngắt kết nối phiên Google Workspace.' });
  };

  const executeConfirmedAction = async () => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;

    const token = accessToken || getGoogleWorkspaceAccessToken();
    if (!token) {
      onFeedback({
        type: 'err',
        text: 'Vui lòng nhấn "Sign in with Google" để cấp quyền Google Drive & Sheets trước.',
      });
      return;
    }

    setSyncBusy(true);
    try {
      if (action === 'CREATE_SHEET') {
        const info = await findOrCreateAccountsSpreadsheet(token, {
          folderId: folderUrlInput,
          title: sheetTitleInput,
          existingSpreadsheetId: existingSheetInput,
        });
        updateLinkedSheet(info);
        const msg = info.createdNew
          ? info.placedInTargetFolder === false
            ? `Đã tạo mới file Google Sheet "${info.title}" trong Google Drive của cô! Cô có thể mở ngay ở nút bên dưới.`
            : `Đã tạo mới file Google Sheet "${info.title}" trong đúng thư mục Drive đích thành công!`
          : `Đã kết nối file Google Sheet "${info.title}" thành công!`;
        setLastSyncNote(msg);
        onFeedback({ type: 'ok', text: msg });
      } else if (action === 'APPEND_ROWS') {
        let targetSheet = linkedSheet;
        if (!targetSheet) {
          targetSheet = await findOrCreateAccountsSpreadsheet(token, {
            folderId: folderUrlInput,
            title: sheetTitleInput,
            existingSpreadsheetId: existingSheetInput,
          });
          updateLinkedSheet(targetSheet);
        }

        const result = await appendAccountsToSpreadsheet(
          token,
          targetSheet.spreadsheetId,
          targetSheet.sheetTitle,
          pendingAccounts
        );
        const msg = `Đã ghi thành công ${result.updatedRows} tài khoản & mật khẩu vào file Google Sheet "${targetSheet.title}"!`;
        setLastSyncNote(msg);
        onClearPendingAccounts();
        onFeedback({ type: 'ok', text: msg });
      }
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Thao tác với Google Sheets gặp lỗi.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCopySheetLink = () => {
    if (!linkedSheet?.spreadsheetUrl) return;
    navigator.clipboard?.writeText(linkedSheet.spreadsheetUrl).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleDownloadBackupExcel = () => {
    if (pendingAccounts.length === 0) return;
    const wb = XLSX.utils.book_new();
    const aoa = [ACCOUNTS_SHEET_HEADERS, ...formatAccountsForSheetValues(pendingAccounts)];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 10 },
      { wch: 14 },
      { wch: 28 },
      { wch: 22 },
      { wch: 16 },
      { wch: 16 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'TaiKhoanMoi');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
    triggerBlobDownload(new Uint8Array(buf), 'Tai_khoan_so_lien_lac_dien_tu.xlsx', XLSX_MIME_TYPE);
  };

  const resolvedFolderId = extractDriveFolderId(folderUrlInput);
  const resolvedFolderHref = resolvedFolderId
    ? `https://drive.google.com/drive/folders/${resolvedFolderId}`
    : DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL;

  return (
    <section
      data-testid="google-sheets-sync-panel"
      className="rounded-3xl bg-white border-2 border-emerald-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(16,185,129,0.08)] space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-emerald-950 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            Google Sheet “{DEFAULT_ACCOUNTS_SHEET_TITLE}”
          </h3>
          <p className="text-xs sm:text-sm font-medium text-[#5c364b] mt-0.5">
            Tạo file Google Sheet trong Google Drive của cô và trả kết quả tài khoản + mật khẩu vừa tạo của Học sinh, Giáo viên &amp; admin về đúng file này.
          </p>
        </div>

        {/* Nút Sign in with Google chuẩn nhận diện Google */}
        {googleUser && accessToken ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              {googleUser.email}
            </span>
            <button
              type="button"
              onClick={handleGoogleSignOut}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-full border border-pink-200 bg-[#fff7fa] hover:bg-pink-100 px-3.5 py-1.5 text-xs font-bold text-[#9d174d]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Ngắt Google
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="google-signin-btn"
            disabled={authBusy}
            onClick={() => void handleGoogleSignIn()}
            className="inline-flex items-center justify-center gap-3 min-h-[44px] rounded-full border border-[#747775] bg-white hover:bg-[#f8fafd] hover:shadow-sm disabled:opacity-60 px-4 py-2 text-sm font-semibold text-[#1f1f1f] transition-all shrink-0 cursor-pointer"
          >
            {authBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" aria-hidden="true" />
            ) : (
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
            )}
            <span>Sign in with Google</span>
          </button>
        )}
      </div>

      {/* Thẻ trạng thái file Google Sheet đã liên kết HOẶC hướng dẫn 2 bước tạo file */}
      {linkedSheet ? (
        <div
          data-testid="linked-sheet-card"
          className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                File Google Sheet đang liên kết
              </div>
              <div className="text-sm sm:text-base font-bold text-emerald-950 truncate mt-0.5">
                {linkedSheet.title}
              </div>
              <div className="text-[11px] font-mono text-emerald-800 truncate mt-0.5">
                {linkedSheet.spreadsheetUrl}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={linkedSheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="open-linked-sheet-link"
                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                Mở Google Sheet
              </a>
              <button
                type="button"
                onClick={handleCopySheetLink}
                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full bg-white border border-emerald-300 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                {copiedLink ? 'Đã sao chép!' : 'Sao chép link'}
              </button>
              <button
                type="button"
                onClick={() => updateLinkedSheet(null)}
                title="Gỡ liên kết file này để chọn hoặc tạo file khác"
                className="inline-flex items-center gap-1 min-h-[42px] rounded-full bg-white border border-rose-200 hover:bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition-colors"
              >
                <Link2Off className="w-3.5 h-3.5" aria-hidden="true" />
                Đổi file
              </button>
            </div>
          </div>

          {linkedSheet.placedInTargetFolder === false && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-medium text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                File <strong>“{linkedSheet.title}”</strong> đã được tạo sẵn trong Google Drive của cô (do giới hạn quyền bảo mật <code>drive.file</code> với thư mục tạo sẵn ngoài ứng dụng). Cô có thể bấm <strong>Di chuyển</strong> trong Google Sheets để đưa vào thư mục đích nếu muốn.
              </span>
              <a
                href={resolvedFolderHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-white border border-amber-300 hover:bg-amber-100 px-3 py-1.5 text-[11px] font-bold text-amber-900 whitespace-nowrap self-start sm:self-center"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Mở thư mục Drive đích
              </a>
            </div>
          )}
        </div>
      ) : (
        <div
          data-testid="google-sheet-setup-guide"
          className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 space-y-2.5"
        >
          <div className="text-xs sm:text-sm font-bold text-amber-950">
            Hướng dẫn 2 bước để tạo file “{DEFAULT_ACCOUNTS_SHEET_TITLE}” trên Google Drive của cô:
          </div>
          <p className="text-xs font-medium text-amber-900 leading-relaxed">
            Vì bảo mật tài khoản Google cá nhân, hệ thống chỉ có thể tạo file trên Google Drive sau khi cô đăng nhập Google trực tiếp ngay trên trình duyệt:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-white border border-amber-200 p-3 flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                1
              </span>
              <div>
                <div className="font-bold text-[#3b1d2e]">
                  {accessToken ? 'Đã đăng nhập Google ✓' : 'Nhấn “Sign in with Google”'}
                </div>
                <div className="text-[11px] text-[#5c364b] mt-0.5">
                  Chọn đúng tài khoản Google có quyền chỉnh sửa thư mục Drive đích.
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-white border border-amber-200 p-3 flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                2
              </span>
              <div>
                <div className="font-bold text-[#3b1d2e]">Nhấn “Tạo Google Sheet trong Drive”</div>
                <div className="text-[11px] text-[#5c364b] mt-0.5">
                  Hệ thống tự tạo file <strong>{DEFAULT_ACCOUNTS_SHEET_TITLE}</strong>, kẻ sẵn 8 cột và hiển thị link mở trực tiếp.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cấu hình thư mục Drive đích & tên Google Sheet */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl bg-emerald-50/50 border border-emerald-200 p-4">
        <div>
          <label htmlFor="gdrive-folder-url" className="block text-xs font-bold text-emerald-950 mb-1">
            Thư mục Google Drive lưu file Sheet
          </label>
          <div className="flex items-center gap-2">
            <input
              id="gdrive-folder-url"
              data-testid="gdrive-folder-input"
              type="text"
              value={folderUrlInput}
              onChange={(e) => setFolderUrlInput(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-mono text-[#3b1d2e] focus:border-emerald-600 focus:outline-none"
            />
            <a
              href={resolvedFolderHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Mở thư mục Google Drive đích"
              data-testid="open-drive-folder-link"
              className="min-h-[42px] px-3 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
              Mở Drive
            </a>
          </div>
          <p className="text-[11px] font-medium text-emerald-800 mt-1">
            Folder ID: <span className="font-mono font-bold">{resolvedFolderId || 'Chưa hợp lệ'}</span>
          </p>
        </div>

        <div>
          <label htmlFor="gsheet-title-input" className="block text-xs font-bold text-emerald-950 mb-1">
            Tên file Google Sheet
          </label>
          <input
            id="gsheet-title-input"
            data-testid="gsheet-title-input"
            type="text"
            value={sheetTitleInput}
            onChange={(e) => setSheetTitleInput(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-[#3b1d2e] focus:border-emerald-600 focus:outline-none"
          />
          <input
            type="text"
            aria-label="Hoặc dán link Google Sheet có sẵn (tùy chọn)"
            value={existingSheetInput}
            onChange={(e) => setExistingSheetInput(e.target.value)}
            placeholder="Tùy chọn: dán link/ID Google Sheet có sẵn để nối trực tiếp"
            className="mt-2 w-full min-h-[38px] rounded-xl border border-emerald-200 bg-white px-3 py-1 text-[11px] font-medium text-[#5c364b] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <button
            type="button"
            data-testid="create-connect-sheet-btn"
            disabled={syncBusy || authBusy}
            onClick={() => void handleRequestWorkspaceAction('CREATE_SHEET')}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 text-xs sm:text-sm font-bold text-white transition-colors shadow-xs"
          >
            {syncBusy || authBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            )}
            {linkedSheet
              ? 'Kiểm tra / Tạo lại Google Sheet'
              : accessToken
              ? 'Tạo Google Sheet trong Drive ngay'
              : 'Đăng nhập Google & Tạo Google Sheet trong Drive'}
          </button>

          {linkedSheet && (
            <a
              href={linkedSheet.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full bg-white border border-emerald-300 hover:bg-emerald-100 px-4 py-2 text-xs font-bold text-emerald-900"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Mở file “{linkedSheet.title}”
            </a>
          )}
        </div>
      </div>

      {lastSyncNote && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{lastSyncNote}</span>
        </div>
      )}

      {/* Hàng đợi các tài khoản & mật khẩu vừa tạo chờ đẩy về Google Sheet */}
      <div className="rounded-2xl border border-pink-200 bg-[#fffafd] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#9d174d]">
              Danh sách tài khoản mới chờ ghi về Google Sheet ({pendingAccounts.length})
            </div>
            <p className="text-[11px] font-medium text-[#7c5268]">
              Mỗi khi tạo tài khoản Học sinh, Giáo viên hoặc admin (lẻ hoặc hàng loạt), kết quả tài khoản &amp; mật khẩu tự động xếp vào đây để cô xác nhận đẩy lên Google Sheet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="sync-pending-to-sheet-btn"
              disabled={syncBusy || authBusy || pendingAccounts.length === 0}
              onClick={() => void handleRequestWorkspaceAction('APPEND_ROWS')}
              className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2 text-xs font-bold text-white shadow-xs"
            >
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
              Ghi {pendingAccounts.length} tài khoản lên Google Sheet
            </button>
            {pendingAccounts.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadBackupExcel}
                  className="inline-flex items-center gap-1.5 min-h-[42px] rounded-full border border-pink-200 bg-white hover:bg-pink-50 px-3.5 py-2 text-xs font-bold text-[#9d174d]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Tải Excel
                </button>
                <button
                  type="button"
                  onClick={onClearPendingAccounts}
                  aria-label="Xóa hàng đợi tài khoản chờ đồng bộ"
                  className="min-h-[42px] min-w-[42px] rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {pendingAccounts.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-pink-100 bg-white">
            <table className="w-full min-w-[520px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-pink-50/90 text-[#9d174d] border-b border-pink-100">
                  <th className="py-2 px-3 font-bold whitespace-nowrap">Lớp</th>
                  <th className="py-2 px-3 font-bold whitespace-nowrap">Phân quyền</th>
                  <th className="py-2 px-3 font-bold">Họ và tên</th>
                  <th className="py-2 px-3 font-bold whitespace-nowrap">Tài khoản</th>
                  <th className="py-2 px-3 font-bold whitespace-nowrap">Mật khẩu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pink-100">
                {pendingAccounts.map((acc, idx) => (
                  <tr key={`${acc.classId}-${acc.loginId}-${idx}`}>
                    <td className="py-2 px-3 font-bold text-[#3b1d2e] whitespace-nowrap">{acc.classId}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="inline-flex rounded-full bg-pink-50 border border-pink-200 px-2.5 py-0.5 text-[11px] font-bold text-[#9d174d] whitespace-nowrap">
                        {acc.roleLabel}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-semibold text-[#3b1d2e]">{acc.fullName}</td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">{acc.loginId}</td>
                    <td className="py-2 px-3 font-mono font-bold text-emerald-800 whitespace-nowrap">{acc.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-xs font-medium text-[#7c5268] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              Chưa có tài khoản mới nào trong phiên này. Hãy thêm học sinh, tạo tài khoản quản trị hoặc upload danh sách hàng loạt để đồng bộ về Google Sheet.
            </span>
          </div>
        )}
      </div>

      {/* Hộp thoại xác nhận tường minh trước khi tạo hoặc ghi dữ liệu lên Google Drive / Sheets */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gsheet-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-emerald-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              </div>
              <div>
                <h4 id="gsheet-confirm-title" className="text-base font-bold text-emerald-950">
                  {pendingAction === 'CREATE_SHEET'
                    ? 'Xác nhận tạo / kết nối Google Sheet'
                    : `Xác nhận ghi ${pendingAccounts.length} tài khoản lên Google Sheet`}
                </h4>
                <p className="mt-1 text-xs sm:text-sm font-medium text-[#5c364b] leading-relaxed">
                  {pendingAction === 'CREATE_SHEET' ? (
                    <>
                      Hệ thống sẽ tìm hoặc tạo mới file Google Sheet tên{' '}
                      <strong>“{sheetTitleInput || DEFAULT_ACCOUNTS_SHEET_TITLE}”</strong> trong thư mục Google Drive{' '}
                      <span className="font-mono">{resolvedFolderId}</span> bằng tài khoản{' '}
                      <strong>{googleUser?.email}</strong>.
                    </>
                  ) : (
                    <>
                      Hệ thống sẽ ghi thêm <strong>{pendingAccounts.length} dòng tài khoản &amp; mật khẩu</strong> vào file Google Sheet{' '}
                      <strong>“{linkedSheet?.title || sheetTitleInput}”</strong> (chế độ RAW an toàn, không thực thi công thức).
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                data-testid="gsheet-confirm-proceed-btn"
                onClick={executeConfirmedAction}
                className="flex-1 min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xác nhận thực hiện
              </button>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
