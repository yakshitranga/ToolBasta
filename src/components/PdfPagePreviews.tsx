import React, { useEffect, useRef, useState } from 'react';
import { PencilProgress } from './SketchPrimitives';
import { readFileAsArrayBuffer } from '../utils/fileHelpers';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '../utils/pdfjs';

export interface PdfThumbItem {
  pageNum: number;
  url: string;
  widthPt: number;
  heightPt: number;
}

/**
 * Loads page count + a crisp first-page thumbnail for a single PDF (ideal for Merge PDF queue).
 */
export async function renderPdfFirstPageThumb(
  file: File
): Promise<{ pageCount: number; thumbUrl: string }> {
  const buf = await readFileAsArrayBuffer(file);
  const pdf = await loadPdfJsDocument(buf);
  const canvas = await renderPdfPageToCanvas(pdf, 1, 0.34);
  const thumbUrl = canvas.toDataURL('image/jpeg', 0.78);
  canvas.width = 0;
  canvas.height = 0;
  return { pageCount: pdf.numPages, thumbUrl };
}

/**
 * Renders a crisp larger preview of one specific page of a PDF.
 */
export async function renderSinglePdfPagePreview(
  file: File,
  pageNum: number,
  scale = 0.85
): Promise<{ url: string; widthPt: number; heightPt: number }> {
  const buf = await readFileAsArrayBuffer(file);
  const pdf = await loadPdfJsDocument(buf);
  const safeNum = Math.max(1, Math.min(pdf.numPages, pageNum));
  const page = await pdf.getPage(safeNum);
  const vp = page.getViewport({ scale: 1 });
  const canvas = await renderPdfPageToCanvas(pdf, safeNum, scale);
  const url = canvas.toDataURL('image/jpeg', 0.84);
  canvas.width = 0;
  canvas.height = 0;
  return { url, widthPt: vp.width, heightPt: vp.height };
}

/**
 * Progressively renders thumbnail previews for every page of a PDF file.
 * Safely cancels stale loads when a new file is selected or component unmounts.
 */
export function usePdfThumbnails(file: File | null, maxThumbs = 60) {
  const [thumbs, setThumbs] = useState<PdfThumbItem[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const genRef = useRef(0);

  useEffect(() => {
    const gen = ++genRef.current;
    if (!file) {
      setThumbs([]);
      setPageCount(0);
      setProgress(null);
      setError('');
      return;
    }

    setThumbs([]);
    setPageCount(0);
    setProgress(5);
    setError('');

    (async () => {
      try {
        const buf = await readFileAsArrayBuffer(file);
        if (gen !== genRef.current) return;
        const pdf = await loadPdfJsDocument(buf);
        if (gen !== genRef.current) return;

        const total = pdf.numPages;
        setPageCount(total);

        const limit = Math.min(total, maxThumbs);
        const scale = limit > 30 ? 0.22 : limit > 12 ? 0.28 : 0.36;
        const built: PdfThumbItem[] = [];

        for (let i = 1; i <= limit; i++) {
          if (gen !== genRef.current) return;
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: 1 });
          const canvas = await renderPdfPageToCanvas(pdf, i, scale);
          const url = canvas.toDataURL('image/jpeg', 0.78);
          canvas.width = 0;
          canvas.height = 0;
          built.push({ pageNum: i, url, widthPt: vp.width, heightPt: vp.height });
          setThumbs([...built]);
          setProgress(Math.round((i / limit) * 100));
        }
        if (gen === genRef.current) setProgress(null);
      } catch {
        if (gen === genRef.current) {
          setProgress(null);
          setError('Could not load page previews for this PDF.');
        }
      }
    })();

    return () => {
      genRef.current++;
    };
  }, [file, maxThumbs]);

  return { thumbs, pageCount, progress, error };
}

/**
 * Compact horizontal thumbnail strip with optional click-to-select active page.
 */
export const PdfThumbStrip: React.FC<{
  thumbs: PdfThumbItem[];
  pageCount: number;
  progress: number | null;
  selectedPage?: number;
  onSelectPage?: (pageNum: number) => void;
  rotateDeg?: number;
  label?: string;
}> = ({
  thumbs,
  pageCount,
  progress,
  selectedPage,
  onSelectPage,
  rotateDeg = 0,
  label = 'Page previews',
}) => {
  if (progress === null && thumbs.length === 0) return null;

  return (
    <div className="mt-3 space-y-2">
      {progress !== null && (
        <PencilProgress progress={progress} label="Creating page previews..." />
      )}
      {thumbs.length > 0 && (
        <div>
          <div className="text-xs font-bold text-[var(--tb-ink-muted)] mb-1.5 tabular-nums">
            {label} ({pageCount} {pageCount === 1 ? 'page' : 'pages'}
            {thumbs.length < pageCount ? `, showing first ${thumbs.length}` : ''})
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-2">
            {thumbs.map((t) => {
              const active = selectedPage === t.pageNum;
              const inner = (
                <>
                  <div className="w-[74px] h-[98px] rounded-md bg-white border border-[var(--tb-border)]/30 flex items-center justify-center overflow-hidden">
                    <img
                      src={t.url}
                      alt={`Page ${t.pageNum}`}
                      style={rotateDeg ? { transform: `rotate(${rotateDeg}deg)` } : undefined}
                      className="max-w-full max-h-full object-contain transition-transform duration-200"
                    />
                  </div>
                  <span className="mt-1 block text-xs font-bold tabular-nums text-center">
                    p.{t.pageNum}
                  </span>
                </>
              );

              if (onSelectPage) {
                return (
                  <button
                    key={t.pageNum}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Preview page ${t.pageNum}`}
                    onClick={() => onSelectPage(t.pageNum)}
                    className={`shrink-0 rounded-xl border-2 p-1.5 cursor-pointer transition-all ${
                      active
                        ? 'border-[var(--tb-accent)] bg-[var(--tb-paper-card)] ring-2 ring-[var(--tb-accent)]/25'
                        : 'border-[var(--tb-border)] bg-[var(--tb-paper-soft)] hover:-translate-y-0.5'
                    }`}
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <div
                  key={t.pageNum}
                  className="shrink-0 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-1.5"
                >
                  {inner}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
