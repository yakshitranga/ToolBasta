import React, { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Check, Download, RotateCcw } from 'lucide-react';
import { usePdfThumbnails } from '../../components/PdfPagePreviews';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatRangeSummary, parsePageRanges, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfExtract() {
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [keepInput, setKeepInput] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const { thumbs, pageCount, progress: thumbProgress, error: thumbError } = usePdfThumbnails(file);

  const load = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setSelected(new Set());
    setKeepInput('');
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
      setKeepInput(formatRangeSummary(Array.from(next)));
      return next;
    });
  };

  const onInputChange = (val: string) => {
    setKeepInput(val);
    setError('');
    setDone('');
    if (!val.trim()) {
      setSelected(new Set());
      return;
    }
    try {
      if (pageCount > 0) setSelected(new Set(parsePageRanges(val, pageCount)));
    } catch {
      // Allow partial typing
    }
  };

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    try {
      const pages = keepInput.trim()
        ? parsePageRanges(keepInput, pageCount)
        : Array.from(selected).sort((a, b) => a - b);
      if (pages.length === 0) throw new Error('Tap at least one page preview to keep.');
      const src = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, pages.map((p) => p - 1));
      copied.forEach((p) => out.addPage(p));
      const bytes = await out.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-extracted.pdf`);
      setDone(`Extracted ${pages.length} page${pages.length === 1 ? '' : 's'}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Extract failed.');
    }
  };

  return (
    <ToolLayout title="Extract PDF Pages" summary="Tap the page previews you want to keep and save them as a fresh new PDF.">
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF here" onFiles={load} />
        {file && (
          <FileSummaryList
            files={[file]}
            onRemove={() => {
              setFile(null);
              setSelected(new Set());
              setKeepInput('');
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

      <StepSection step={2} title="Tap pages to keep">
        <div className="flex flex-wrap items-end gap-3 mb-4">
          <label className="block font-bold max-w-xs flex-1">
            Page numbers (optional, e.g. 1, 3-5)
            <input
              value={keepInput}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder="Tap pages below or type 1, 3-5"
              className="sketch-input mt-1"
            />
          </label>
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelected(new Set());
                setKeepInput('');
              }}
              className="sketch-btn text-sm py-1.5 px-3"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>

        {thumbs.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Upload a PDF above to see previews of every page.</p>
        ) : (
          <div className="space-y-2.5">
            <p className="m-0 text-sm font-bold text-[var(--tb-ink-muted)] tabular-nums">
              {selected.size === 0
                ? `${pageCount} page(s) — tap any page you want to save`
                : `Keeping ${selected.size} of ${pageCount} page(s)`}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {thumbs.map((t) => {
                const isPicked = selected.has(t.pageNum);
                return (
                  <button
                    key={t.pageNum}
                    type="button"
                    aria-pressed={isPicked}
                    aria-label={isPicked ? `Page ${t.pageNum} selected to keep. Tap to unselect.` : `Page ${t.pageNum}. Tap to keep.`}
                    onClick={() => togglePage(t.pageNum)}
                    className={`relative rounded-xl border-2 p-2 text-center cursor-pointer transition-all ${
                      isPicked
                        ? 'border-[var(--tb-success)] bg-[var(--tb-paper-card)] ring-2 ring-[var(--tb-success)]/25'
                        : 'border-[var(--tb-border)] bg-[var(--tb-paper-soft)] hover:-translate-y-0.5'
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-white border border-[var(--tb-border)]/30 flex items-center justify-center">
                      <img src={t.url} alt={`Page ${t.pageNum}`} className="max-h-full max-w-full object-contain" />
                      {isPicked && (
                        <span className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[var(--tb-success)] text-white flex items-center justify-center shadow">
                          <Check className="w-4 h-4" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <span className={`mt-1.5 block text-sm font-bold tabular-nums ${isPicked ? 'text-[var(--tb-success)]' : ''}`}>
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
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <button
          type="button"
          onClick={run}
          disabled={!file || (selected.size === 0 && !keepInput.trim())}
          className="sketch-btn sketch-btn-primary"
        >
          <Download className="w-5 h-5" aria-hidden="true" />
          Extract & Download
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
