import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, RotateCcw, Trash2, X } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '../../utils/pdfjs';

interface PageThumb {
  pageNum: number;
  url: string;
}

export default function PdfDelete() {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(0);
  const [thumbs, setThumbs] = useState<PageThumb[]>([]);
  const [thumbProgress, setThumbProgress] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const loadGenRef = useRef(0);

  useEffect(() => {
    return () => {
      loadGenRef.current++;
    };
  }, []);

  const clearFile = () => {
    loadGenRef.current++;
    setFile(null);
    setCount(0);
    setThumbs([]);
    setThumbProgress(null);
    setSelected(new Set());
    setError('');
    setDone('');
  };

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const gen = ++loadGenRef.current;
    setError('');
    setDone('');
    setSelected(new Set());
    setThumbs([]);
    setThumbProgress(5);
    try {
      const buf = await readFileAsArrayBuffer(f);
      if (gen !== loadGenRef.current) return;
      const pdf = await loadPdfJsDocument(buf.slice(0));
      if (gen !== loadGenRef.current) return;

      const total = pdf.numPages;
      setFile(f);
      setCount(total);

      const scale = total > 40 ? 0.24 : 0.36;
      const built: PageThumb[] = [];
      for (let i = 1; i <= total; i++) {
        if (gen !== loadGenRef.current) return;
        const canvas = await renderPdfPageToCanvas(pdf, i, scale);
        built.push({ pageNum: i, url: canvas.toDataURL('image/jpeg', 0.78) });
        setThumbs([...built]);
        setThumbProgress(Math.round((i / total) * 100));
      }
      setThumbProgress(null);
    } catch {
      if (gen === loadGenRef.current) {
        setThumbProgress(null);
        setError('Could not read that PDF. Make sure it is not password-locked.');
      }
    }
  };

  const togglePage = (pageNum: number) => {
    setError('');
    setDone('');
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) {
        next.delete(pageNum);
      } else {
        if (next.size >= count - 1) {
          setError('You must keep at least 1 page.');
          return prev;
        }
        next.add(pageNum);
      }
      return next;
    });
  };

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    try {
      if (selected.size === 0) throw new Error('Tap at least one page to remove.');
      if (selected.size >= count) throw new Error('You must keep at least 1 page.');
      const src = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const keepIndices: number[] = [];
      for (let i = 0; i < count; i++) {
        if (!selected.has(i + 1)) keepIndices.push(i);
      }
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, keepIndices);
      copied.forEach((p) => out.addPage(p));
      const bytes = await out.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-trimmed.pdf`);
      setDone(`Removed ${selected.size} page(s). Kept ${keepIndices.length} page(s).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed.');
    }
  };

  return (
    <ToolLayout title="Delete PDF Pages" summary="Tap the page previews you want to remove, then download the trimmed PDF.">
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={load} />
        {file && <FileSummaryList files={[file]} onRemove={clearFile} />}
        {thumbProgress !== null && (
          <div className="mt-3">
            <PencilProgress progress={thumbProgress} label="Creating page previews..." />
          </div>
        )}
      </StepSection>

      <StepSection step={2} title="Tap pages to remove">
        {thumbs.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Upload a PDF above to see previews of every page.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 font-bold tabular-nums">
                {selected.size === 0
                  ? `${count} page(s) — tap any page to mark it for removal`
                  : `Removing ${selected.size} of ${count} page(s) · Keeping ${count - selected.size}`}
              </p>
              {selected.size > 0 && (
                <button
                  type="button"
                  onClick={() => { setSelected(new Set()); setError(''); setDone(''); }}
                  className="sketch-btn text-sm py-1.5 px-3"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Clear selection
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {thumbs.map((t) => {
                const isRemoved = selected.has(t.pageNum);
                return (
                  <button
                    key={t.pageNum}
                    type="button"
                    aria-pressed={isRemoved}
                    aria-label={isRemoved ? `Page ${t.pageNum} marked to delete. Tap to keep.` : `Page ${t.pageNum}. Tap to delete.`}
                    onClick={() => togglePage(t.pageNum)}
                    className={`relative rounded-xl border-2 p-2 text-center cursor-pointer transition-all ${
                      isRemoved
                        ? 'border-[var(--tb-danger)] bg-[var(--tb-paper-soft)] shadow-none'
                        : 'border-[var(--tb-border)] bg-[var(--tb-paper-card)] hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-white border border-[var(--tb-border)]/30 flex items-center justify-center">
                      <img
                        src={t.url}
                        alt={`Page ${t.pageNum}`}
                        className={`max-h-full max-w-full object-contain transition-opacity ${
                          isRemoved ? 'opacity-30 grayscale' : 'opacity-100'
                        }`}
                      />
                      {isRemoved && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[var(--tb-danger)]/15">
                          <span className="w-10 h-10 rounded-full bg-[var(--tb-danger)] text-white flex items-center justify-center shadow">
                            <X className="w-6 h-6" aria-hidden="true" />
                          </span>
                          <span className="text-xs font-bold text-[var(--tb-danger)] bg-white/90 px-2 py-0.5 rounded-full">
                            Removing
                          </span>
                        </div>
                      )}
                    </div>
                    <span className={`mt-1.5 inline-flex items-center gap-1 text-sm font-bold tabular-nums ${isRemoved ? 'text-[var(--tb-danger)] line-through' : ''}`}>
                      {isRemoved && <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      Page {t.pageNum}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </StepSection>

      <StepSection step={3} title="Download">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button
          type="button"
          onClick={run}
          disabled={!file || selected.size === 0}
          className="sketch-btn sketch-btn-primary"
        >
          <Download className="w-5 h-5" aria-hidden="true" />
          {selected.size > 0
            ? `Delete ${selected.size} page${selected.size === 1 ? '' : 's'} & Download`
            : 'Delete selected pages & Download'}
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
