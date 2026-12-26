import React, { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { ArrowLeft, ArrowRight, Download, GripVertical, RotateCcw } from 'lucide-react';
import { usePdfThumbnails } from '../../components/PdfPagePreviews';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfReorder() {
  const [file, setFile] = useState<File | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const { thumbs, pageCount, progress: thumbProgress, error: thumbError } = usePdfThumbnails(file);

  useEffect(() => {
    if (pageCount > 0) {
      setOrder(Array.from({ length: pageCount }, (_, i) => i + 1));
    } else {
      setOrder([]);
    }
  }, [pageCount]);

  const thumbByPage = new Map(thumbs.map((t) => [t.pageNum, t.url]));

  const load = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setError('');
    setDone('');
  };

  const move = (from: number, to: number) => {
    setOrder((prev) => {
      if (to < 0 || to >= prev.length || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDone('');
  };

  const save = async () => {
    if (!file || order.length === 0) return;
    setError('');
    setDone('');
    try {
      const src = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, order.map((p) => p - 1));
      pages.forEach((p) => out.addPage(p));
      const bytes = await out.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-reordered.pdf`);
      setDone('Saved PDF in your new page order.');
    } catch {
      setError('Could not save the reordered PDF.');
    }
  };

  return (
    <ToolLayout title="Reorder PDF Pages" summary="Drag page previews or use arrow buttons to arrange pages into the order you want.">
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF to reorder" onFiles={load} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setOrder([]); setDone(''); }} />}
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

      <StepSection step={2} title="Arrange pages">
        {order.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Upload a PDF above to see previews of every page.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="sketch-btn text-sm py-1.5 px-3" onClick={() => setOrder((p) => [...p].reverse())}>
                Reverse all pages
              </button>
              <button
                type="button"
                className="sketch-btn text-sm py-1.5 px-3"
                onClick={() => setOrder(Array.from({ length: pageCount }, (_, i) => i + 1))}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset order
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {order.map((pageNum, idx) => {
                const url = thumbByPage.get(pageNum);
                return (
                  <div
                    key={`${pageNum}-${idx}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverIdx !== idx) setDragOverIdx(idx);
                    }}
                    onDragLeave={() => setDragOverIdx(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragIdx !== null && dragIdx !== idx) move(dragIdx, idx);
                      setDragIdx(null);
                      setDragOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={`rounded-xl border-2 p-2 bg-[var(--tb-paper-soft)] transition-all cursor-grab active:cursor-grabbing ${
                      dragOverIdx === idx && dragIdx !== idx
                        ? 'border-[var(--tb-accent)] ring-2 ring-[var(--tb-accent)]/30'
                        : 'border-[var(--tb-border)]'
                    } ${dragIdx === idx ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold mb-1 tabular-nums">
                      <span className="inline-flex items-center gap-0.5 text-[var(--tb-accent)]">
                        <GripVertical className="w-3.5 h-3.5" aria-hidden="true" />#{idx + 1}
                      </span>
                      <span className="text-[var(--tb-ink-muted)]">p.{pageNum}</span>
                    </div>

                    <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-white border border-[var(--tb-border)]/30 flex items-center justify-center">
                      {url ? (
                        <img src={url} alt={`Original page ${pageNum}`} className="max-h-full max-w-full object-contain pointer-events-none" />
                      ) : (
                        <span className="text-xs font-bold text-[var(--tb-ink-muted)]">Page {pageNum}</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1.5 mt-2">
                      <button
                        type="button"
                        className="sketch-btn min-h-[36px] min-w-[36px] px-2 py-1 flex-1"
                        aria-label={`Move original page ${pageNum} earlier`}
                        disabled={idx === 0}
                        onClick={() => move(idx, idx - 1)}
                      >
                        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="sketch-btn min-h-[36px] min-w-[36px] px-2 py-1 flex-1"
                        aria-label={`Move original page ${pageNum} later`}
                        disabled={idx === order.length - 1}
                        onClick={() => move(idx, idx + 1)}
                      >
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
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
        <button type="button" onClick={save} disabled={!file || order.length === 0} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Save reordered PDF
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
