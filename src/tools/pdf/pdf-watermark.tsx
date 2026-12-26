import React, { useEffect, useState } from 'react';
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, renderSinglePdfPagePreview, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfWatermark() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('DRAFT');
  const [opacity, setOpacity] = useState(25);
  const [size, setSize] = useState(52);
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
    if (!file || !text.trim()) return;
    setError('');
    setDone('');
    try {
      const doc = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      doc.getPages().forEach((page) => {
        const { width, height } = page.getSize();
        const tw = font.widthOfTextAtSize(text, size);
        page.drawText(text, {
          x: Math.max(20, (width - tw) / 2),
          y: height / 2,
          size,
          font,
          color: rgb(0.45, 0.45, 0.45),
          opacity: opacity / 100,
          rotate: degrees(35),
        });
      });
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-watermarked.pdf`);
      setDone('Watermark stamped on every page.');
    } catch {
      setError('Could not watermark that PDF.');
    }
  };

  // Approximate preview font size scaled to the ~260px preview card relative to actual page widthPt
  const previewFontPx = preview ? Math.max(10, Math.round((size / Math.max(200, preview.widthPt)) * 260)) : 24;

  return (
    <ToolLayout title="Watermark PDF" summary="Add a light diagonal text stamp (like DRAFT or CONFIDENTIAL) on every page.">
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
          label="Tap a page to preview watermark"
        />
      </StepSection>

      <StepSection step={2} title="Pick watermark options & live preview">
        <div className="grid lg:grid-cols-[1fr_auto] gap-5 items-start">
          <div className="space-y-3 max-w-md">
            <label className="block font-bold">Text<input value={text} onChange={(e) => setText(e.target.value)} className="sketch-input mt-1" /></label>
            <label className="block font-bold">Darkness: {opacity}%<input type="range" min={10} max={80} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
            <label className="block font-bold">Size: {size} pt<input type="range" min={20} max={96} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
          </div>

          {preview && (
            <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-2.5 inline-block w-[280px] max-w-full">
              <div className="text-xs font-bold text-[var(--tb-ink-muted)] mb-1.5 tabular-nums">
                Page {previewPage} watermark preview
              </div>
              <div className="relative bg-white overflow-hidden border border-[var(--tb-border)]/40 flex items-center justify-center">
                <img src={preview.url} alt={`Page ${previewPage} preview`} className="block w-full h-auto max-h-[360px] object-contain" />
                {text.trim() && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute whitespace-nowrap font-bold select-none"
                    style={{
                      fontFamily: 'Helvetica, Arial, sans-serif',
                      fontSize: `${previewFontPx}px`,
                      color: 'rgb(115, 115, 115)',
                      opacity: opacity / 100,
                      transform: 'rotate(-35deg)',
                    }}
                  >
                    {text}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </StepSection>

      <StepSection step={3} title="Download">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || !text.trim()} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Apply & Download PDF
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
