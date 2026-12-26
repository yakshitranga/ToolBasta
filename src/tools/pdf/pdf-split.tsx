import React, { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { Check, Download, RotateCcw } from 'lucide-react';
import { usePdfThumbnails } from '../../components/PdfPagePreviews';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatRangeSummary, parsePageRanges, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfSplit() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'every' | 'range'>('range');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const { thumbs, pageCount, progress: thumbProgress, error: thumbError } = usePdfThumbnails(file);

  const load = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setSelected(new Set());
    setRangeText('');
    setError('');
    setDone('');
  };

  const togglePage = (pageNum: number) => {
    setError('');
    setDone('');
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) next.delete(pageNum);
      else next.add(pageNum);
      setRangeText(formatRangeSummary(Array.from(next)));
      return next;
    });
  };

  const onRangeChange = (val: string) => {
    setRangeText(val);
    setError('');
    setDone('');
    if (!val.trim()) {
      setSelected(new Set());
      return;
    }
    try {
      if (pageCount > 0) {
        const parsed = parsePageRanges(val, pageCount);
        setSelected(new Set(parsed));
      }
    } catch {
      // Let user keep typing partial range like "1-"
    }
  };

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    setProgress(10);
    try {
      const src = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const base = stripExtension(file.name);
      if (mode === 'every') {
        const zip = new JSZip();
        for (let i = 0; i < src.getPageCount(); i++) {
          const single = await PDFDocument.create();
          const [p] = await single.copyPages(src, [i]);
          single.addPage(p);
          const bytes = await single.save();
          zip.file(`${base}-page-${i + 1}.pdf`, bytes);
          setProgress(Math.round(((i + 1) / src.getPageCount()) * 85));
        }
        const blob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(blob, `${base}-split-pages.zip`);
        setDone(`Saved ${src.getPageCount()} separate PDFs inside a ZIP.`);
      } else {
        const chosen =
          rangeText.trim()
            ? parsePageRanges(rangeText, src.getPageCount())
            : Array.from(selected).sort((a, b) => a - b);
        if (chosen.length === 0) throw new Error('Tap at least one page preview or enter a page range.');
        const out = await PDFDocument.create();
        const copied = await out.copyPages(src, chosen.map((p) => p - 1));
        copied.forEach((p) => out.addPage(p));
        const bytes = await out.save();
        downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${base}-selected.pdf`);
        setDone(`Saved ${chosen.length} selected page${chosen.length === 1 ? '' : 's'}.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Split failed.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Split PDF" summary="Tap page previews to save chosen pages, or turn every page into its own PDF (ZIP).">
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF file here" onFiles={load} />
        {file && (
          <FileSummaryList
            files={[file]}
            onRemove={() => {
              setFile(null);
              setSelected(new Set());
              setRangeText('');
            }}
          />
        )}
        {thumbProgress !== null && (
          <div className="mt-3">
            <PencilProgress progress={thumbProgress} label="Creating page previews..." />
          </div>
        )}
        {thumbError && (
          <div className="mt-3">
            <NoticeBox tone="error">{thumbError}</NoticeBox>
          </div>
        )}
      </StepSection>

      <StepSection step={2} title="Pick how to split">
        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            onClick={() => setMode('range')}
            className={`sketch-btn ${mode === 'range' ? 'sketch-btn-primary' : ''}`}
          >
            Tap pages / chosen range
          </button>
          <button
            type="button"
            onClick={() => setMode('every')}
            className={`sketch-btn ${mode === 'every' ? 'sketch-btn-primary' : ''}`}
          >
            Every page separately (ZIP)
          </button>
        </div>

        {mode === 'range' && (
          <div className="flex flex-wrap items-end gap-3 mb-4">
            <label className="block font-bold max-w-xs flex-1">
              Pages (optional, e.g. 1-3, 5)
              <input
                value={rangeText}
                onChange={(e) => onRangeChange(e.target.value)}
                placeholder="Tap pages below or type 1-3, 5"
                className="sketch-input mt-1"
              />
            </label>
            {selected.size > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelected(new Set());
                  setRangeText('');
                }}
                className="sketch-btn text-sm py-1.5 px-3"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        )}

        {thumbs.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Upload a PDF above to see previews of every page.</p>
        ) : (
          <div className="space-y-2.5">
            <p className="m-0 text-sm font-bold text-[var(--tb-ink-muted)] tabular-nums">
              {mode === 'every'
                ? `All ${pageCount} page(s) will be saved as separate PDF files in one ZIP.`
                : selected.size === 0
                  ? `${pageCount} page(s) — tap any preview to include it`
                  : `Selected ${selected.size} of ${pageCount} page(s)`}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {thumbs.map((t) => {
                const isPicked = mode === 'range' && selected.has(t.pageNum);
                return mode === 'range' ? (
                  <button
                    key={t.pageNum}
                    type="button"
                    aria-pressed={isPicked}
                    aria-label={isPicked ? `Page ${t.pageNum} selected. Tap to remove.` : `Page ${t.pageNum}. Tap to select.`}
                    onClick={() => togglePage(t.pageNum)}
                    className={`relative rounded-xl border-2 p-2 text-center cursor-pointer transition-all ${
                      isPicked
                        ? 'border-[var(--tb-accent)] bg-[var(--tb-paper-card)] ring-2 ring-[var(--tb-accent)]/25'
                        : 'border-[var(--tb-border)] bg-[var(--tb-paper-soft)] hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-white border border-[var(--tb-border)]/30 flex items-center justify-center">
                      <img src={t.url} alt={`Page ${t.pageNum}`} className="max-h-full max-w-full object-contain" />
                      {isPicked && (
                        <span className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[var(--tb-accent)] text-[var(--tb-accent-ink)] flex items-center justify-center shadow">
                          <Check className="w-4 h-4" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <span className={`mt-1.5 block text-sm font-bold tabular-nums ${isPicked ? 'text-[var(--tb-accent)]' : ''}`}>
                      Page {t.pageNum}
                    </span>
                  </button>
                ) : (
                  <div
                    key={t.pageNum}
                    className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-2 text-center"
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-white border border-[var(--tb-border)]/30 flex items-center justify-center">
                      <img src={t.url} alt={`Page ${t.pageNum}`} className="max-h-full max-w-full object-contain" />
                    </div>
                    <span className="mt-1.5 block text-sm font-bold tabular-nums">Page {t.pageNum}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </StepSection>

      <StepSection step={3} title="Download">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label="Splitting PDF..." />
          </div>
        )}
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <button
          type="button"
          onClick={run}
          disabled={!file || progress !== null || (mode === 'range' && selected.size === 0 && !rangeText.trim())}
          className="sketch-btn sketch-btn-primary"
        >
          <Download className="w-5 h-5" aria-hidden="true" />
          Split & Download
        </button>
        {done && (
          <div className="mt-3">
            <SuccessBanner message={done} />
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
