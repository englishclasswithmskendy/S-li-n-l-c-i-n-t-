import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  Image as ImageIcon,
  Maximize2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CalendarDocScope,
  CalendarDocumentSummary,
  formatFileSizeVi,
} from '../core/calendarLibrary';
import { PdfCanvasPreview } from './PdfCanvasPreview';

interface CalendarDocumentViewerProps {
  docs: CalendarDocumentSummary[];
  classId: string;
  resolveDocUrl: (docId: string) => string | null;
  onDelete?: (docId: string) => void;
  heading?: string;
  subtitle?: string;
}

function formatViDate(iso: string): string {
  if (!iso) return '';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso.slice(0, 10);
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const CalendarDocumentViewer: React.FC<CalendarDocumentViewerProps> = ({
  docs,
  classId,
  resolveDocUrl,
  onDelete,
  heading = '🗓️ Lịch hoạt động Trường & Lớp (PDF / Ảnh)',
  subtitle = 'Xem trực tiếp hoặc phóng to lịch năm học của trường và lịch hoạt động riêng của lớp.',
}) => {
  const [scopeFilter, setScopeFilter] = useState<'ALL' | CalendarDocScope>('ALL');
  const [fullscreenDoc, setFullscreenDoc] = useState<{
    doc: CalendarDocumentSummary;
    url: string;
  } | null>(null);

  const filtered = useMemo(() => {
    if (scopeFilter === 'ALL') return docs;
    return docs.filter((d) => d.scope === scopeFilter);
  }, [docs, scopeFilter]);

  const schoolCount = useMemo(() => docs.filter((d) => d.scope === 'SCHOOL').length, [docs]);
  const classCount = useMemo(() => docs.filter((d) => d.scope === 'CLASS').length, [docs]);

  return (
    <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_22px_rgba(219,39,119,0.06)] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#9d174d]">{heading}</h2>
          <p className="text-xs font-semibold text-[#7c5268] mt-0.5">{subtitle}</p>
        </div>

        <div
          className="flex flex-wrap gap-1.5 shrink-0"
          role="group"
          aria-label="Lọc tài liệu lịch theo phạm vi"
        >
          <button
            type="button"
            onClick={() => setScopeFilter('ALL')}
            aria-pressed={scopeFilter === 'ALL'}
            className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              scopeFilter === 'ALL'
                ? 'bg-pink-600 text-white'
                : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
            }`}
          >
            Tất cả ({docs.length})
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter('SCHOOL')}
            aria-pressed={scopeFilter === 'SCHOOL'}
            className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
              scopeFilter === 'SCHOOL'
                ? 'bg-pink-600 text-white'
                : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            Lịch trường ({schoolCount})
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter('CLASS')}
            aria-pressed={scopeFilter === 'CLASS'}
            className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
              scopeFilter === 'CLASS'
                ? 'bg-pink-600 text-white'
                : 'bg-pink-50 text-pink-800 hover:bg-pink-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            Lịch lớp {classId} ({classCount})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#fff7fa] border border-pink-100 p-6 text-center text-sm font-semibold text-[#7c5268]">
          {docs.length === 0
            ? 'Chưa có file lịch hoạt động nào được đăng.'
            : 'Chưa có tài liệu lịch nào thuộc mục này.'}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((doc) => {
            const url = resolveDocUrl(doc.id);
            const isPdf = doc.mimeType === 'application/pdf';
            const isSchool = doc.scope === 'SCHOOL';

            return (
              <article
                key={doc.id}
                className="rounded-2xl border border-pink-200 bg-[#fffafd] overflow-hidden"
              >
                <div className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-pink-100">
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs font-bold text-pink-700 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{isSchool ? '🏫 Lịch toàn trường' : `🎒 Lịch riêng lớp ${classId}`}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Năm học {doc.academicYear}</span>
                      <span aria-hidden="true">·</span>
                      <span>{isPdf ? 'Tệp PDF' : 'Hình ảnh'} ({formatFileSizeVi(doc.fileSizeBytes)})</span>
                    </div>
                    <h3 className="text-base font-bold text-[#3b1d2e]">{doc.title}</h3>
                    {doc.note && (
                      <p className="text-xs sm:text-sm font-medium text-[#5c364b] leading-relaxed">
                        {doc.note}
                      </p>
                    )}
                    <div className="text-[11px] font-semibold text-[#7c5268] tabular-nums">
                      {doc.authorName} đăng ngày {formatViDate(doc.createdAt)} · {doc.fileName}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {url && (
                      <>
                        <button
                          type="button"
                          onClick={() => setFullscreenDoc({ doc, url })}
                          className="min-h-[40px] rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Xem toàn màn hình
                        </button>
                        <a
                          href={url}
                          download={doc.fileName}
                          className="min-h-[40px] rounded-full bg-pink-100 hover:bg-pink-200 px-3.5 py-1.5 text-xs font-bold text-pink-800 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          Tải về
                        </a>
                      </>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(doc.id)}
                        aria-label={`Xóa tài liệu lịch ${doc.title}`}
                        className="min-h-[40px] min-w-[40px] rounded-full text-rose-600 hover:bg-rose-100 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Preview */}
                {url ? (
                  isPdf ? (
                    <PdfCanvasPreview
                      src={url}
                      title={doc.title}
                      compact
                      onClickPreview={() => setFullscreenDoc({ doc, url })}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFullscreenDoc({ doc, url })}
                      className="block w-full bg-[#fff5f8] p-3 text-center hover:bg-pink-50/80 transition-colors cursor-zoom-in"
                      aria-label={`Phóng to ảnh lịch ${doc.title}`}
                    >
                      <img
                        src={url}
                        alt={doc.title}
                        referrerPolicy="no-referrer"
                        className="mx-auto max-h-[420px] w-auto max-w-full rounded-xl object-contain shadow-xs"
                      />
                      <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-pink-700">
                        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        Bấm vào ảnh để phóng to xem chi tiết
                      </span>
                    </button>
                  )
                ) : (
                  <div className="p-5 text-center text-xs font-semibold text-[#7c5268]">
                    Không thể tải tệp lịch này.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Viewer Modal */}
      {fullscreenDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem toàn màn hình: ${fullscreenDoc.doc.title}`}
          className="fixed inset-0 z-50 flex flex-col bg-[#2a1220]/90 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div className="mx-auto w-full max-w-6xl flex items-center justify-between gap-3 pb-3 text-white">
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold truncate">
                {fullscreenDoc.doc.title}
              </div>
              <div className="text-xs text-pink-200 truncate">
                {fullscreenDoc.doc.scope === 'SCHOOL' ? 'Lịch toàn trường' : `Lịch lớp ${classId}`} · Năm học {fullscreenDoc.doc.academicYear}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={fullscreenDoc.url}
                download={fullscreenDoc.doc.fileName}
                className="min-h-[42px] rounded-full bg-white/15 hover:bg-white/25 px-4 py-2 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Tải về
              </a>
              <button
                type="button"
                onClick={() => setFullscreenDoc(null)}
                aria-label="Đóng xem toàn màn hình"
                className="min-h-[42px] min-w-[42px] rounded-full bg-white text-[#9d174d] hover:bg-pink-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="mx-auto w-full max-w-6xl flex-1 rounded-2xl bg-white overflow-hidden shadow-2xl flex items-center justify-center">
            {fullscreenDoc.doc.mimeType === 'application/pdf' ? (
              <PdfCanvasPreview
                src={fullscreenDoc.url}
                title={fullscreenDoc.doc.title}
                allowZoom
              />
            ) : (
              <div className="w-full h-full overflow-auto p-3 flex items-center justify-center bg-slate-50">
                <img
                  src={fullscreenDoc.url}
                  alt={fullscreenDoc.doc.title}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain rounded-xl"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
