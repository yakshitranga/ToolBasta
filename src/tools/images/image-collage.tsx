import React, { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, FileText } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../../utils/fileHelpers';
import { computeCollageLayout, PAPER_SIZES, PaperSize } from '../../utils/printLayout';

export default function ImageCollage() {
  const [files, setFiles] = useState<File[]>([]);
  const [paperId, setPaperId] = useState<string>('auto');
  const [cols, setCols] = useState(2);
  const [gap, setGap] = useState(16);
  const [bg, setBg] = useState('#ffffff');
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [result, setResult] = useState<Blob | null>(null);
  const [resultPaper, setResultPaper] = useState<PaperSize>(PAPER_SIZES[0]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const selectedPaper = PAPER_SIZES.find((p) => p.id === paperId) ?? PAPER_SIZES[0];

  useEffect(() => {
    if (!result) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(result);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const build = async () => {
    if (files.length === 0) return;
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const imgs = await Promise.all(files.map(loadImageFromFile));
      const layout = computeCollageLayout(imgs.length, cols, gap, selectedPaper);

      const c = document.createElement('canvas');
      c.width = layout.canvasWidth;
      c.height = layout.canvasHeight;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, c.width, c.height);

      imgs.forEach((img, i) => {
        const cell = layout.cells[i];
        if (!cell) return;
        if (fitMode === 'cover') {
          const scale = Math.max(cell.width / img.naturalWidth, cell.height / img.naturalHeight);
          const sw = cell.width / scale;
          const sh = cell.height / scale;
          const sx = (img.naturalWidth - sw) / 2;
          const sy = (img.naturalHeight - sh) / 2;
          ctx.drawImage(img, sx, sy, sw, sh, cell.x, cell.y, cell.width, cell.height);
        } else {
          const scale = Math.min(cell.width / img.naturalWidth, cell.height / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          const dx = cell.x + (cell.width - dw) / 2;
          const dy = cell.y + (cell.height - dh) / 2;
          ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, dx, dy, dw, dh);
        }
      });

      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      setResultPaper(selectedPaper);
      setResult(blob);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build collage.');
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    if (!result) return;
    try {
      const pdf = await PDFDocument.create();
      const jpgBytes = new Uint8Array(await result.arrayBuffer());
      const embedded = await pdf.embedJpg(jpgBytes);
      const pw = resultPaper.pdfWidthPt ?? embedded.width * 0.75;
      const ph = resultPaper.pdfHeightPt ?? embedded.height * 0.75;
      const page = pdf.addPage([pw, ph]);
      page.drawImage(embedded, { x: 0, y: 0, width: pw, height: ph });
      const pdfBytes = await pdf.save();
      downloadBlob(
        new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
        `collage-${resultPaper.id}.pdf`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create PDF.');
    }
  };

  return (
    <ToolLayout title="Photo Collage" summary="Join several pictures into one neat grid photo or print-ready paper sheet.">
      <StepSection step={1} title="Add photos">
        <DropZone
          multiple
          accept="image/*"
          label="Drop 2 or more photos here (JPG, PNG, HEIC)"
          onFiles={(fs) => {
            setFiles((p) => [...p, ...fs]);
            setResult(null);
            setError('');
          }}
        />
        <FileSummaryList
          files={files}
          onRemove={(i) => {
            setFiles((p) => p.filter((_, idx) => idx !== i));
            setResult(null);
          }}
        />
      </StepSection>

      <StepSection step={2} title="Pick paper size & grid style">
        <div className="space-y-4 max-w-2xl">
          <div>
            <label htmlFor="collage-paper" className="block font-bold mb-1">
              Paper / canvas size
            </label>
            <select
              id="collage-paper"
              value={paperId}
              onChange={(e) => {
                setPaperId(e.target.value);
                setResult(null);
              }}
              className="sketch-input"
            >
              {PAPER_SIZES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            {selectedPaper.id !== 'auto' && (
              <p className="mt-1 mb-0 text-sm text-[var(--tb-ink-muted)]">
                Output size: {selectedPaper.width} × {selectedPaper.height} px
                {selectedPaper.pdfWidthPt ? ' — ready to print at 100% scale.' : '.'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { setFitMode('cover'); setResult(null); }}
              className={`sketch-btn ${fitMode === 'cover' ? 'sketch-btn-primary' : ''}`}
            >
              Fill cells (neat crop)
            </button>
            <button
              type="button"
              onClick={() => { setFitMode('contain'); setResult(null); }}
              className={`sketch-btn ${fitMode === 'contain' ? 'sketch-btn-primary' : ''}`}
            >
              Show full photos
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="font-bold">
              Columns: {cols}
              <input
                type="range"
                min={1}
                max={4}
                value={cols}
                onChange={(e) => { setCols(Number(e.target.value)); setResult(null); }}
                className="w-full min-h-[48px]"
              />
            </label>
            <label className="font-bold">
              Spacing: {gap}px
              <input
                type="range"
                min={0}
                max={40}
                value={gap}
                onChange={(e) => { setGap(Number(e.target.value)); setResult(null); }}
                className="w-full min-h-[48px]"
              />
            </label>
            <label className="font-bold">
              Frame colour
              <input
                type="color"
                value={bg}
                onChange={(e) => { setBg(e.target.value); setResult(null); }}
                className="sketch-input p-1 mt-1"
              />
            </label>
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title="Download collage">
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <button type="button" onClick={build} disabled={files.length === 0 || busy} className="sketch-btn sketch-btn-primary">
          {busy ? 'Building...' : 'Build collage'}
        </button>
        {result && previewUrl && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Collage ready! (${resultPaper.label})`} />
            <img src={previewUrl} alt="Collage preview" className="max-h-96 border-2 border-[var(--tb-border)] rounded-xl bg-white" />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="sketch-btn sketch-btn-primary"
                onClick={() => downloadBlob(result, `collage-${resultPaper.id}.jpg`)}
              >
                <Download className="w-5 h-5" aria-hidden="true" />
                Download JPG
              </button>
              {resultPaper.pdfWidthPt && (
                <button type="button" className="sketch-btn" onClick={downloadPdf}>
                  <FileText className="w-5 h-5" aria-hidden="true" />
                  Download Print PDF
                </button>
              )}
            </div>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
