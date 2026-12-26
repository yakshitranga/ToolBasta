import React, { useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../../utils/fileHelpers';

export default function ImageToPdf() {
  const [files, setFiles] = useState<File[]>([]);
  const [fitA4, setFitA4] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const cancelRef = useRef(false);

  const run = async () => {
    if (files.length === 0) return;
    cancelRef.current = false;
    setError('');
    setDone('');
    setProgress(5);
    try {
      const doc = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        if (cancelRef.current) return;
        const f = files[i];
        const imgEl = await loadImageFromFile(f);
        const c = document.createElement('canvas');
        c.width = imgEl.naturalWidth;
        c.height = imgEl.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(imgEl, 0, 0);
        const jpgBlob = await canvasToBlob(c, 'image/jpeg', 0.92);
        const embedded = await doc.embedJpg(await jpgBlob.arrayBuffer());

        if (fitA4) {
          const page = doc.addPage([595.28, 841.89]);
          const margin = 24;
          const scale = Math.min((595.28 - margin * 2) / embedded.width, (841.89 - margin * 2) / embedded.height);
          const w = embedded.width * scale;
          const h = embedded.height * scale;
          page.drawImage(embedded, { x: (595.28 - w) / 2, y: (841.89 - h) / 2, width: w, height: h });
        } else {
          const page = doc.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
        }
        setProgress(Math.round(5 + ((i + 1) / files.length) * 85));
      }
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), 'images.pdf');
      setDone(`Created PDF with ${files.length} page(s).`);
    } catch {
      if (!cancelRef.current) setError('One of those images could not be added.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="JPG / PNG / HEIC to PDF" summary="Turn one or many photos (including iPhone HEIC) into a single crisp PDF.">
      <StepSection step={1} title="Add photos">
        <DropZone multiple accept="image/*,.heic,.heif" label="Drop JPG, PNG, WEBP, or iPhone HEIC photos here" onFiles={(fs) => setFiles((p) => [...p, ...fs])} />
        <FileSummaryList files={files} onRemove={(i) => setFiles((p) => p.filter((_, idx) => idx !== i))} />
      </StepSection>

      <StepSection step={2} title="Page size">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFitA4(true)} className={`sketch-btn ${fitA4 ? 'sketch-btn-primary' : ''}`}>Fit on A4 pages</button>
          <button type="button" onClick={() => setFitA4(false)} className={`sketch-btn ${!fitA4 ? 'sketch-btn-primary' : ''}`}>Match photo size</button>
        </div>
      </StepSection>

      <StepSection step={3} title="Download PDF">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Building PDF pages..." onCancel={() => { cancelRef.current = true; }} /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={files.length === 0 || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Make & Download PDF
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
