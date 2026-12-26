import React, { useRef, useState } from 'react';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, stripExtension, readFileAsArrayBuffer } from '../../utils/fileHelpers';
import { renderPptxToCanvases } from '../../utils/pptxRenderer';
import { drawInvisibleTextLayer, registerFontOnPage } from '../../utils/pdfTextLayer';

export default function PptToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const cancelRef = useRef(false);

  const run = async () => {
    if (!file) return;
    cancelRef.current = false;
    setError('');
    setDone('');
    setProgress(5);
    try {
      const buf = await readFileAsArrayBuffer(file);
      const slides = await renderPptxToCanvases(
        buf,
        (pct) => setProgress(pct),
        () => cancelRef.current
      );
      if (cancelRef.current) return;
      if (slides.length === 0) throw new Error('No slides found.');

      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);

      for (let i = 0; i < slides.length; i++) {
        if (cancelRef.current) return;
        const slide = slides[i];
        const jpg = await canvasToBlob(slide.canvas, 'image/jpeg', 0.93);
        const img = await pdf.embedJpg(await jpg.arrayBuffer());
        const page = pdf.addPage([slide.widthPt, slide.heightPt]);
        page.drawImage(img, { x: 0, y: 0, width: slide.widthPt, height: slide.heightPt });

        if (slide.textItems.length > 0) {
          const fontKey = registerFontOnPage(page, font);
          drawInvisibleTextLayer(page, font, fontKey, slide.textItems);
        }
        // Release raster memory immediately on large decks
        slide.canvas.width = 0;
        slide.canvas.height = 0;
        setProgress(Math.round(90 + ((i + 1) / slides.length) * 9));
      }
      const bytes = await pdf.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}.pdf`);
      setDone(`Saved ${slides.length} slide(s) with selectable text.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not convert this .pptx file.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="PPT to PDF" summary="Convert .pptx slides to PDF keeping designs, charts, tables, SmartArt, and copyable text.">
      <StepSection step={1} title="Add PowerPoint">
        <DropZone accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" label="Drop a .pptx file" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => setFile(null)} />}
      </StepSection>

      <StepSection step={2} title="Convert">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Rendering slides..." onCancel={() => { cancelRef.current = true; }} /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Convert to PDF
        </button>
      </StepSection>

      <StepSection step={3} title="Result">
        {done ? <SuccessBanner message={done} /> : <p className="m-0 text-[var(--tb-ink-muted)]">Slides keep charts, SmartArt, shapes, and selectable text.</p>}
      </StepSection>
    </ToolLayout>
  );
}
