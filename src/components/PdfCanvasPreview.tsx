import React, { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, FileText, ZoomIn, ZoomOut } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasPreviewProps {
  src: string;
  title: string;
  compact?: boolean;
  allowZoom?: boolean;
  onClickPreview?: () => void;
}

function decodeDataUrlToBytes(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const base64 = dataUrl.slice(commaIdx + 1);
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

export const PdfCanvasPreview: React.FC<PdfCanvasPreviewProps> = ({
  src,
  title,
  compact = false,
  allowZoom = false,
  onClickPreview,
}) => {
  const [pageDataUrls, setPageDataUrls] = useState<string[]>([]);
  const [activePage, setActivePage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setActivePage(0);
    setZoom(1);

    async function renderPdf() {
      try {
        const sourceParam = src.startsWith('data:')
          ? { data: decodeDataUrlToBytes(src) || new Uint8Array() }
          : { url: src };

        const loadingTask = pdfjsLib.getDocument(sourceParam);
        const pdfDoc = await loadingTask.promise;
        const maxPages = Math.min(pdfDoc.numPages, 6);
        const targetWidth = compact ? 1100 : 1800;
        const rendered: string[] = [];

        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(2.4, Math.max(1.2, targetWidth / baseViewport.width));
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          rendered.push(canvas.toDataURL('image/png'));
        }

        if (!cancelled) {
          setPageDataUrls(rendered);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Không thể hiển thị trực tiếp tệp PDF này.'
          );
          setLoading(false);
        }
      }
    }

    renderPdf();
    return () => {
      cancelled = true;
    };
  }, [src, compact]);

  if (loading) {
    return (
      <div className="bg-[#fff7fa] px-4 py-10 text-center">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-pink-700">
          <FileText className="w-4 h-4 animate-pulse" aria-hidden="true" />
          Đang hiển thị trang lịch PDF...
        </div>
      </div>
    );
  }

  if (errorMsg || pageDataUrls.length === 0) {
    return (
      <div className="bg-[#fff7fa] px-4 py-8 text-center space-y-2">
        <div className="text-xs font-bold text-[#7c5268]">
          📄 Tệp PDF sẵn sàng — bấm “Tải về” ở góc trên để mở tệp đầy đủ.
        </div>
      </div>
    );
  }

  const currentUrl = pageDataUrls[activePage] || pageDataUrls[0];

  return (
    <div className={allowZoom ? 'w-full h-full flex flex-col bg-slate-100' : 'bg-[#fff5f8]'}>
      {(pageDataUrls.length > 1 || allowZoom) && (
        <div className="px-3 py-2 bg-pink-50/90 border-b border-pink-100 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#9d174d]">
          <div className="flex items-center gap-1.5 tabular-nums">
            {pageDataUrls.length > 1 ? (
              <>
                <button
                  type="button"
                  disabled={activePage === 0}
                  onClick={() => setActivePage((p) => Math.max(0, p - 1))}
                  aria-label="Trang trước"
                  className="min-h-[34px] min-w-[34px] rounded-full bg-white border border-pink-200 disabled:opacity-40 flex items-center justify-center hover:bg-pink-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span>
                  Trang {activePage + 1}/{pageDataUrls.length}
                </span>
                <button
                  type="button"
                  disabled={activePage >= pageDataUrls.length - 1}
                  onClick={() => setActivePage((p) => Math.min(pageDataUrls.length - 1, p + 1))}
                  aria-label="Trang sau"
                  className="min-h-[34px] min-w-[34px] rounded-full bg-white border border-pink-200 disabled:opacity-40 flex items-center justify-center hover:bg-pink-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <span>1 trang · Nhấn nút phóng to để xem chi tiết</span>
            )}
          </div>

          {allowZoom && (
            <div className="flex items-center gap-1.5 tabular-nums">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                aria-label="Thu nhỏ"
                className="min-h-[34px] min-w-[34px] rounded-full bg-white border border-pink-200 flex items-center justify-center hover:bg-pink-100"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                aria-label="Phóng to"
                className="min-h-[34px] min-w-[34px] rounded-full bg-white border border-pink-200 flex items-center justify-center hover:bg-pink-100"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {allowZoom ? (
        <div className="flex-1 overflow-auto p-3 sm:p-4 flex items-start justify-center">
          <img
            src={currentUrl}
            alt={`${title} - Trang ${activePage + 1}`}
            style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: 'none' }}
            className="rounded-xl shadow-md bg-white"
          />
        </div>
      ) : onClickPreview ? (
        <button
          type="button"
          onClick={onClickPreview}
          aria-label={`Phóng to lịch PDF: ${title}`}
          className="block w-full p-2.5 sm:p-3 text-center hover:bg-pink-50/70 transition-colors cursor-zoom-in"
        >
          <img
            src={currentUrl}
            alt={title}
            className="mx-auto w-full max-h-[520px] rounded-xl object-contain bg-white shadow-xs border border-pink-100"
          />
          <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-pink-700">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            Bấm vào tờ lịch để phóng to xem chi tiết từng ngày
          </span>
        </button>
      ) : (
        <div className="p-2.5 sm:p-3 text-center">
          <img
            src={currentUrl}
            alt={title}
            className="mx-auto w-full max-h-[420px] rounded-xl object-contain bg-white shadow-xs border border-pink-100"
          />
        </div>
      )}
    </div>
  );
};
