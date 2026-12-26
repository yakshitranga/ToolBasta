import React, { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, renderSinglePdfPagePreview, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfCrop() {
  const [file, setFile] = useState<File | null>(null);
  const [top, setTop] = useState(20);
  const [right, setRight] = useState(20);
  const [bottom, setBottom] = useState(20);
  const [left, setLeft] = useState(20);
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
      doc.getPages().forEach((page) => {
        const { width, height } = page.getSize();
        const nw = Math.max(50, width - left - right);
        const nh = Math.max(50, height - top - bottom);
        page.setCropBox(left, bottom, nw, nh);
      });
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-cropped.pdf`);
      setDone('Cropped margins on all pages.');
    } catch {
      setError('Could not crop that PDF.');
    }
  };

  const pct = (val: number, max: number) => `${Math.max(0, Math.min(48, (val / Math.max(1, max)) * 100))}%`;

  return (
    <ToolLayout title="Crop PDF" summary="Trim extra white margins from every page of a PDF (in points; 72 pt = 1 inch).">
      <StepSection step={1} title="Add PDF">
        <DropZone
          accept="application/pdf,.pdf"
          label="Drop a PDF to trim margins"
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
          label="Tap a page to preview crop"
        />
      </StepSection>

      <StepSection step={2} title="Trim amounts (points) & live preview">
        <div className="grid lg:grid-cols-[1fr_auto] gap-5 items-start">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <label className="font-bold">Top<input type="number" min={0} value={top} onChange={(e) => setTop(Math.max(0, Number(e.target.value) || 0))} className="sketch-input mt-1 tabular-nums" /></label>
              <label className="font-bold">Right<input type="number" min={0} value={right} onChange={(e) => setRight(Math.max(0, Number(e.target.value) || 0))} className="sketch-input mt-1 tabular-nums" /></label>
              <label className="font-bold">Bottom<input type="number" min={0} value={bottom} onChange={(e) => setBottom(Math.max(0, Number(e.target.value) || 0))} className="sketch-input mt-1 tabular-nums" /></label>
              <label className="font-bold">Left<input type="number" min={0} value={left} onChange={(e) => setLeft(Math.max(0, Number(e.target.value) || 0))} className="sketch-input mt-1 tabular-nums" /></label>
            </div>
            {preview && (
              <p className="text-sm text-[var(--tb-ink-muted)] m-0 tabular-nums">
                Page {previewPage} size: {Math.round(preview.widthPt)} × {Math.round(preview.heightPt)} pt → kept area:{' '}
                <strong>
                  {Math.round(Math.max(50, preview.widthPt - left - right))} × {Math.round(Math.max(50, preview.heightPt - top - bottom))} pt
                </strong>
              </p>
            )}
          </div>

          {preview && (
            <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-2.5 inline-block max-w-[300px]">
              <div className="text-xs font-bold text-[var(--tb-ink-muted)] mb-1.5 tabular-nums">
                Page {previewPage} crop guide
              </div>
              <div className="relative bg-white overflow-hidden border border-[var(--tb-border)]/40">
                <img src={preview.url} alt={`Page ${previewPage} preview`} className="block w-full h-auto max-h-[360px] object-contain" />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute border-2 border-dashed border-[var(--tb-accent)]"
                  style={{
                    top: pct(top, preview.heightPt),
                    right: pct(right, preview.widthPt),
                    bottom: pct(bottom, preview.heightPt),
                    left: pct(left, preview.widthPt),
                    boxShadow: '0 0 0 9999px rgba(17, 24, 39, 0.32)',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </StepSection>

      <StepSection step={3} title="Download cropped PDF">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Crop & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
