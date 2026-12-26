import React, { useEffect, useState } from 'react';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, renderSinglePdfPagePreview, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfPageNumbers() {
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] = useState<'bottom-center' | 'bottom-right' | 'top-right'>('bottom-center');
  const [startAt, setStartAt] = useState(1);
  const [previewPage, setPreviewPage] = useState(1);
  const [preview, setPreview] = useState<{ url: string; widthPt: number; heightPt: number } | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const { thumbs, pageCount, progress } = usePdfThumbnails(file);

  useEffect(() => {
    let active = true;
    if (!file) {
      setPreview(null);
      return;
    }
    renderSinglePdfPagePreview(file, previewPage, 0.9)
      .then((res) => { if (active) setPreview(res); })
      .catch(() => { if (active) setPreview(null); });
    return () => { active = false; };
  }, [file, previewPage]);

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    try {
      const doc = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      pages.forEach((p, idx) => {
        const label = `Page ${idx + startAt} of ${pages.length + startAt - 1}`;
        const { width, height } = p.getSize();
        const tw = font.widthOfTextAtSize(label, 11);
        const x = position === 'bottom-center' ? (width - tw) / 2 : width - tw - 28;
        const y = position.startsWith('top') ? height - 28 : 22;
        p.drawText(label, { x, y, size: 11, font, color: rgb(0.2, 0.2, 0.2) });
      });
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-numbered.pdf`);
      setDone(`Added page numbers to ${pages.length} pages.`);
    } catch {
      setError('Could not add page numbers to that PDF.');
    }
  };

  const sampleLabel = `Page ${previewPage - 1 + startAt} of ${Math.max(1, pageCount) + startAt - 1}`;
  const posClass =
    position === 'top-right'
      ? 'top-2 right-3'
      : position === 'bottom-right'
      ? 'bottom-2 right-3'
      : 'bottom-2 left-1/2 -translate-x-1/2';

  return (
    <ToolLayout title="Add Page Numbers" summary="Stamp neat page numbers on every page of your PDF.">
      <StepSection step={1} title="Add PDF">
        <DropZone
          accept="application/pdf,.pdf"
          label="Drop a PDF here"
          onFiles={(fs) => {
            setFile(fs[0] ?? null);
            setPreviewPage(1);
            setDone('');
            setError('');
          }}
        />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setPreview(null); setDone(''); }} />}
        <PdfThumbStrip
          thumbs={thumbs}
          pageCount={pageCount}
          progress={progress}
          selectedPage={previewPage}
          onSelectPage={setPreviewPage}
          label="Tap a page to preview numbering"
        />
      </StepSection>

      <StepSection step={2} title="Pick position & live preview">
        <div className="grid lg:grid-cols-[1fr_auto] gap-5 items-start">
          <div>
            <div className="flex flex-wrap gap-2 mb-4">
              <button type="button" onClick={() => setPosition('bottom-center')} className={`sketch-btn ${position === 'bottom-center' ? 'sketch-btn-primary' : ''}`}>Bottom center</button>
              <button type="button" onClick={() => setPosition('bottom-right')} className={`sketch-btn ${position === 'bottom-right' ? 'sketch-btn-primary' : ''}`}>Bottom right</button>
              <button type="button" onClick={() => setPosition('top-right')} className={`sketch-btn ${position === 'top-right' ? 'sketch-btn-primary' : ''}`}>Top right</button>
            </div>
            <label className="block font-bold max-w-xs">
              Start counting at
              <input type="number" min={1} value={startAt} onChange={(e) => setStartAt(Math.max(1, Number(e.target.value) || 1))} className="sketch-input mt-1 tabular-nums" />
            </label>
          </div>

          {preview && (
            <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-2.5 inline-block w-[280px] max-w-full">
              <div className="text-xs font-bold text-[var(--tb-ink-muted)] mb-1.5 tabular-nums">
                Page {previewPage} stamp preview
              </div>
              <div className="relative bg-white overflow-hidden border border-[var(--tb-border)]/40">
                <img src={preview.url} alt={`Page ${previewPage} preview`} className="block w-full h-auto max-h-[360px] object-contain" />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${posClass} text-[10px] leading-none px-1.5 py-0.5 rounded bg-white/85 border border-[var(--tb-accent)]/60 text-neutral-800 whitespace-nowrap`}
                  style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
                >
                  {sampleLabel}
                </span>
              </div>
            </div>
          )}
        </div>
      </StepSection>

      <StepSection step={3} title="Download">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Add numbers & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
