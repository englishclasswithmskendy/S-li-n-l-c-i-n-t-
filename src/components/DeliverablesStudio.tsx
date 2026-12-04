import React, { useState } from 'react';
import { Check, Code2, Copy, Download, FileSpreadsheet, ShieldAlert, Smartphone } from 'lucide-react';
import {
  buildSampleGradeWorkbookBuffer,
  buildSampleRosterWorkbookBuffer,
  triggerBlobDownload,
  XLSX_MIME_TYPE,
} from '../core/gradeParser';
import codeGsRaw from '@/deliverables/apps-script/Code.gs?raw';
import indexHtmlRaw from '@/deliverables/apps-script/Index.html?raw';
import pwaIndexRaw from '@/deliverables/pwa-wrapper/index.html?raw';
import pwaManifestRaw from '@/deliverables/pwa-wrapper/manifest.json?raw';
import pwaSwRaw from '@/deliverables/pwa-wrapper/sw.js?raw';
import guideMdRaw from '@/deliverables/HUONG_DAN_CAI_DAT.md?raw';

type FileKey = 'codegs' | 'indexhtml' | 'pwaindex' | 'pwamanifest' | 'pwasw' | 'guide';

const FILE_META: Record<
  FileKey,
  { label: string; filename: string; content: string; mime: string; desc: string }
> = {
  codegs: {
    label: 'Code.gs',
    filename: 'Code.gs',
    content: codeGsRaw,
    mime: 'text/javascript;charset=utf-8',
    desc: 'Mã máy chủ Google Apps Script (bảo mật phiên CacheService 6 giờ, băm có muối, khóa 5 lần sai, ảnh riêng tư Drive, menu Google Sheets).',
  },
  indexhtml: {
    label: 'Index.html',
    filename: 'Index.html',
    content: indexHtmlRaw,
    mime: 'text/html;charset=utf-8',
    desc: 'Giao diện Web App dán vào Apps Script (chỉ dùng font Quicksand và SheetJS).',
  },
  pwaindex: {
    label: 'pwa-wrapper/index.html',
    filename: 'index.html',
    content: pwaIndexRaw,
    mime: 'text/html;charset=utf-8',
    desc: 'Lớp vỏ PWA cài lên màn hình chính điện thoại/laptop, nhúng URL Web App Apps Script.',
  },
  pwamanifest: {
    label: 'manifest.json',
    filename: 'manifest.json',
    content: pwaManifestRaw,
    mime: 'application/json;charset=utf-8',
    desc: 'Cấu hình tên ứng dụng, màu chủ đạo hồng pastel và biểu tượng 192px/512px/maskable.',
  },
  pwasw: {
    label: 'sw.js',
    filename: 'sw.js',
    content: pwaSwRaw,
    mime: 'text/javascript;charset=utf-8',
    desc: 'Service Worker chỉ lưu cache khung vỏ tĩnh, không lưu cache dữ liệu cá nhân của học sinh.',
  },
  guide: {
    label: 'Hướng dẫn cài đặt',
    filename: 'HUONG_DAN_CAI_DAT.md',
    content: guideMdRaw,
    mime: 'text/markdown;charset=utf-8',
    desc: 'Hướng dẫn từng bước bằng tiếng Việt cho người không rành kỹ thuật + mục Bảo mật & Giới hạn.',
  },
};

interface DeliverablesStudioProps {
  initialView?: 'code' | 'guide';
  canViewAppsScript?: boolean;
}

export const DeliverablesStudio: React.FC<DeliverablesStudioProps> = ({
  initialView = 'code',
  canViewAppsScript = false,
}) => {
  const allowedKeys: FileKey[] = canViewAppsScript
    ? (Object.keys(FILE_META) as FileKey[])
    : ['guide'];
  const defaultKey: FileKey =
    !canViewAppsScript || initialView === 'guide' ? 'guide' : 'codegs';
  const [selected, setSelected] = useState<FileKey>(defaultKey);
  const [copied, setCopied] = useState(false);

  const effectiveSelected: FileKey = allowedKeys.includes(selected) ? selected : 'guide';
  const active = FILE_META[effectiveSelected];

  const handleCopy = () => {
    navigator.clipboard?.writeText(active.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadText = (fileKey: FileKey) => {
    if (!allowedKeys.includes(fileKey)) return;
    const item = FILE_META[fileKey];
    triggerBlobDownload(item.content, item.filename, item.mime);
  };

  const handleDownloadRosterExcel = () => {
    const buf = buildSampleRosterWorkbookBuffer();
    triggerBlobDownload(new Uint8Array(buf), 'DanhSach_5I3.xlsx', XLSX_MIME_TYPE);
  };

  const handleDownloadGradeExcel = () => {
    const buf = buildSampleGradeWorkbookBuffer(false);
    triggerBlobDownload(new Uint8Array(buf), '2026-2027_5I3_term_2.xlsx', XLSX_MIME_TYPE);
  };

  const handleDownloadAsset = async (urlPath: string, filename: string) => {
    const res = await fetch(urlPath, { credentials: 'include' });
    const blob = await res.blob();
    triggerBlobDownload(blob, filename, blob.type || 'image/png');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-16 space-y-6">
      {/* Tải nhanh 2 file Excel mẫu & bộ icon PWA */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_10px_28px_rgba(219,39,119,0.07)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#9d174d]">
              {canViewAppsScript
                ? 'Gói bàn giao Google Apps Script, PWA Wrapper & Excel mẫu'
                : 'Hướng dẫn sử dụng & Biểu mẫu Excel'}
            </h1>
            <p className="mt-1 text-sm font-medium text-[#6b4258]">
              {canViewAppsScript
                ? 'Khu vực dành riêng cho tài khoản Owner: sao chép mã nguồn Google Apps Script, PWA Wrapper và tải file Excel mẫu.'
                : 'Hướng dẫn sử dụng sổ liên lạc điện tử và tải sẵn file Excel mẫu. Mã nguồn Google Apps Script được bảo vệ và chỉ hiển thị khi đăng nhập bằng tài khoản Owner.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadRosterExcel}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white min-h-[42px] whitespace-nowrap transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              Tải DanhSach_5I3.xlsx
            </button>
            <button
              type="button"
              onClick={handleDownloadGradeExcel}
              className="inline-flex items-center gap-2 rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-2.5 text-xs font-bold text-white min-h-[42px] whitespace-nowrap transition-colors"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Tải File điểm mẫu HK2 (.xlsx)
            </button>
          </div>
        </div>

        {canViewAppsScript && (
          <div className="mt-4 rounded-2xl bg-[#fff7fa] border border-pink-200 p-4 flex items-start gap-3 text-xs sm:text-sm font-medium text-[#5c364b]">
            <ShieldAlert className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong className="text-[#9d174d]">Giới hạn nền tảng Google Apps Script:</strong> Apps Script không thể tự phục vụ file <code className="font-mono">manifest.json</code> và Service Worker (<code className="font-mono">sw.js</code>) ở thư mục gốc. Vì vậy, bộ bàn giao kèm sẵn thư mục <code className="font-mono">pwa-wrapper</code> (cùng các icon PNG 192px, 512px, 180px) để cô thả lên Cloudflare Pages / Netlify / GitHub Pages miễn phí cho phụ huynh cài như ứng dụng gốc.
            </div>
          </div>
        )}
      </section>

      {/* Khung xem mã nguồn (chỉ Owner) & Hướng dẫn */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 rounded-3xl bg-white border border-pink-200 p-3 space-y-1.5">
          {allowedKeys.map((key) => {
            const activeTab = effectiveSelected === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelected(key);
                  setCopied(false);
                }}
                className={`w-full min-h-[44px] rounded-2xl px-3.5 py-2.5 text-left text-xs font-bold flex items-center gap-2 transition-colors ${
                  activeTab
                    ? 'bg-pink-600 text-white shadow-sm'
                    : 'text-[#5c364b] hover:bg-pink-50'
                }`}
              >
                {key === 'guide' ? (
                  <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Code2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{FILE_META[key].label}</span>
              </button>
            );
          })}

          {canViewAppsScript && (
            <div className="pt-3 mt-2 border-t border-pink-100 px-2 space-y-1.5">
              <div className="text-[11px] font-bold text-[#7c5268]">Biểu tượng PWA (PNG/SVG)</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { href: '/pwa-192x192.png', file: 'pwa-192x192.png', name: '192px' },
                  { href: '/pwa-512x512.png', file: 'pwa-512x512.png', name: '512px' },
                  { href: '/pwa-maskable-512x512.png', file: 'pwa-maskable-512x512.png', name: 'Maskable' },
                  { href: '/apple-touch-icon.png', file: 'apple-touch-icon.png', name: 'iOS 180px' },
                ].map((ic) => (
                  <button
                    key={ic.href}
                    type="button"
                    onClick={() => handleDownloadAsset(ic.href, ic.file)}
                    className="rounded-full bg-pink-50 hover:bg-pink-100 border border-pink-200 px-2.5 py-1 text-[11px] font-bold text-pink-800"
                  >
                    {ic.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <div className="lg:col-span-9 rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_24px_rgba(219,39,119,0.06)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-pink-100">
            <div>
              <h2 className="text-base font-bold text-[#3b1d2e]">{active.label}</h2>
              <p className="text-xs font-medium text-[#7c5268] mt-0.5">{active.desc}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-full bg-pink-100 hover:bg-pink-200 px-4 py-2 text-xs font-bold text-pink-800 min-h-[40px] whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Đã sao chép' : 'Sao chép'}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadText(selected)}
                className="inline-flex items-center gap-1.5 rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-2 text-xs font-bold text-white min-h-[40px] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Tải file
              </button>
            </div>
          </div>

          <pre className="mt-4 max-h-[60vh] overflow-auto rounded-2xl bg-[#2a1723] text-[#fdf2f8] p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-words">
            <code>{active.content}</code>
          </pre>
        </div>
      </section>
    </div>
  );
};
