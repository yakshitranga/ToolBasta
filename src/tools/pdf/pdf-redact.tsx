import React, { useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, Undo2 } from 'lucide-react';
import { DropZone, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';
import { loadPdfJsDocument, renderPdfPageToCanvas } from '../../utils/pdfjs';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export default function PdfRedact() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [boxesByPage, setBoxesByPage] = useState<Record<number, Box[]>>({});
  const [pageImage, setPageImage] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const overlayRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const renderPreview = async (f: File, pageNum: number) => {
    const pdfJs = await loadPdfJsDocument(await readFileAsArrayBuffer(f));
    const canvas = await renderPdfPageToCanvas(pdfJs, pageNum, 1.2);
    setPageImage(canvas.toDataURL('image/png'));
  };

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setDone('');
    setBoxesByPage({});
    try {
      const pdfJs = await loadPdfJsDocument(await readFileAsArrayBuffer(f));
      setFile(f);
      setPageCount(pdfJs.numPages);
      setCurrentPage(1);
      await renderPreview(f, 1);
    } catch {
      setError('Could not open that PDF for redaction.');
    }
  };

  const changePage = async (p: number) => {
    if (!file || p < 1 || p > pageCount) return;
    setCurrentPage(p);
    await renderPreview(file, p);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    startRef.current = { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    const s = startRef.current;
    startRef.current = null;
    if (!rect || !s) return;
    const ex = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ey = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const box: Box = {
      x: Math.min(s.x, ex),
      y: Math.min(s.y, ey),
      w: Math.abs(ex - s.x),
      h: Math.abs(ey - s.y),
    };
    if (box.w < 0.01 || box.h < 0.01) return;
    setBoxesByPage((prev) => ({ ...prev, [currentPage]: [...(prev[currentPage] ?? []), box] }));
  };

  const saveRedacted = async () => {
    if (!file) return;
    setProgress(5);
    setError('');
    setDone('');
    try {
      const pdfJs = await loadPdfJsDocument(await readFileAsArrayBuffer(file));
      const out = await PDFDocument.create();
      for (let p = 1; p <= pdfJs.numPages; p++) {
        // Render page to a brand new flat bitmap so underlying text/vectors are PERMANENTLY removed
        const canvas = await renderPdfPageToCanvas(pdfJs, p, 2);
        const ctx = canvas.getContext('2d');
        const boxes = boxesByPage[p] ?? [];
        if (ctx && boxes.length > 0) {
          ctx.fillStyle = '#000000';
          for (const b of boxes) {
            ctx.fillRect(b.x * canvas.width, b.y * canvas.height, b.w * canvas.width, b.h * canvas.height);
          }
        }
        const png = await canvasToBlob(canvas, 'image/png', 1);
        const embedded = await out.embedPng(await png.arrayBuffer());
        const page = out.addPage([canvas.width * 0.5, canvas.height * 0.5]);
        page.drawImage(embedded, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
        setProgress(Math.round((p / pdfJs.numPages) * 90));
      }
      const bytes = await out.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-redacted.pdf`);
      setDone('Permanently redacted PDF downloaded. Underlying text was wiped and flattened.');
    } catch {
      setError('Could not finish redacting that PDF.');
    } finally {
      setProgress(null);
    }
  };

  const curBoxes = boxesByPage[currentPage] ?? [];
  const totalBoxes = Object.values(boxesByPage).reduce((sum, list) => sum + list.length, 0);

  return (
    <ToolLayout
      title="Redact PDF (Permanent)"
      summary="Drag boxes over private words or numbers. Every page is flattened into a brand-new picture so hidden text cannot be copied or recovered."
      qualityWarning="Because redaction permanently wipes hidden text by flattening pages into pictures, text will no longer be selectable in the saved PDF."
    >
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF to redact" onFiles={load} />
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Drag black boxes over private info">
        {!pageImage ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Your PDF page preview will appear here.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="sketch-btn" disabled={currentPage <= 1} onClick={() => changePage(currentPage - 1)}>Prev page</button>
              <span className="font-bold tabular-nums">Page {currentPage} of {pageCount}</span>
              <button type="button" className="sketch-btn" disabled={currentPage >= pageCount} onClick={() => changePage(currentPage + 1)}>Next page</button>
              <button
                type="button"
                className="sketch-btn"
                disabled={curBoxes.length === 0}
                onClick={() => setBoxesByPage((p) => ({ ...p, [currentPage]: curBoxes.slice(0, -1) }))}
              >
                <Undo2 className="w-5 h-5" aria-hidden="true" /> Undo last box
              </button>
            </div>
            <div
              ref={overlayRef}
              onPointerDown={onDown}
              onPointerUp={onUp}
              className="relative inline-block max-w-full border-2 border-[var(--tb-border)] select-none touch-none cursor-crosshair"
            >
              <img src={pageImage} alt={`PDF page ${currentPage}`} className="block max-h-[560px] w-auto pointer-events-none" />
              {curBoxes.map((b, i) => (
                <div
                  key={i}
                  className="absolute bg-black pointer-events-none"
                  style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
                />
              ))}
            </div>
            <p className="m-0 text-sm text-[var(--tb-ink-muted)] tabular-nums">Total redaction boxes drawn: {totalBoxes}</p>
          </div>
        )}
      </StepSection>

      <StepSection step={3} title="Download permanently redacted PDF">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Flattening & wiping redacted areas..." /></div>}
        <button type="button" onClick={saveRedacted} disabled={!file || progress !== null || totalBoxes === 0} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Permanently redact & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
