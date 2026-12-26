import React, { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfRepair() {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const { thumbs, pageCount, progress } = usePdfThumbnails(file);

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    try {
      const buf = await readFileAsArrayBuffer(file);
      const src = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: true });
      const clean = await PDFDocument.create();
      const pages = await clean.copyPages(src, src.getPageIndices());
      pages.forEach((p) => clean.addPage(p));
      const bytes = await clean.save({ useObjectStreams: true });
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-repaired.pdf`);
      setDone(`Rebuilt PDF structure cleanly (${clean.getPageCount()} pages).`);
    } catch {
      setError('This PDF is too damaged to rebuild in the browser.');
    }
  };

  return (
    <ToolLayout title="Repair PDF" summary="Rebuild a glitchy or poorly-saved PDF by copying every page into a fresh, clean document.">
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF to rebuild" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setDone(''); }} />}
        <PdfThumbStrip thumbs={thumbs} pageCount={pageCount} progress={progress} label="Readable pages detected" />
      </StepSection>

      <StepSection step={2} title="Rebuild PDF">
        <p className="m-0 text-[var(--tb-ink-muted)]">ToolBasta copies every readable page into a brand new PDF cross-reference table.</p>
      </StepSection>

      <StepSection step={3} title="Download repaired PDF">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Repair & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
