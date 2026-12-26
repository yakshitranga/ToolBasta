import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, Eraser } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, renderSinglePdfPagePreview, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { canvasToBlob, downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfEsign() {
  const [file, setFile] = useState<File | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [corner, setCorner] = useState<'br' | 'bl' | 'bc'>('br');
  const [sigWidth, setSigWidth] = useState(160);
  const [hasStroke, setHasStroke] = useState(false);
  const [sigPreviewUrl, setSigPreviewUrl] = useState('');
  const [pagePreview, setPagePreview] = useState<{ url: string; widthPt: number; heightPt: number } | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const { thumbs, pageCount, progress } = usePdfThumbnails(file);

  useEffect(() => {
    let active = true;
    if (!file) {
      setPagePreview(null);
      return;
    }
    const clamped = pageCount > 0 ? Math.max(1, Math.min(pageCount, pageNum)) : pageNum;
    renderSinglePdfPagePreview(file, clamped, 0.9)
      .then((res) => { if (active) setPagePreview(res); })
      .catch(() => { if (active) setPagePreview(null); });
    return () => { active = false; };
  }, [file, pageNum, pageCount]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = padRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = padRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const endDraw = () => {
    if (drawingRef.current && padRef.current) {
      setSigPreviewUrl(padRef.current.toDataURL('image/png'));
    }
    drawingRef.current = false;
  };

  const clearPad = () => {
    const c = padRef.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setHasStroke(false);
    setSigPreviewUrl('');
  };

  const run = async () => {
    if (!file || !padRef.current || !hasStroke) return;
    setError('');
    setDone('');
    try {
      const doc = await PDFDocument.load(await readFileAsArrayBuffer(file));
      const idx = Math.max(0, Math.min(doc.getPageCount() - 1, pageNum - 1));
      const page = doc.getPage(idx);
      const sigBlob = await canvasToBlob(padRef.current, 'image/png', 1);
      const sigImg = await doc.embedPng(await sigBlob.arrayBuffer());
      const aspect = sigImg.height / sigImg.width;
      const h = sigWidth * aspect;
      const pw = page.getWidth();
      const x = corner === 'bl' ? 36 : corner === 'bc' ? (pw - sigWidth) / 2 : pw - sigWidth - 36;
      page.drawImage(sigImg, { x, y: 36, width: sigWidth, height: h });
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-signed.pdf`);
      setDone(`Signed page ${idx + 1} and downloaded.`);
    } catch {
      setError('Could not add signature to that PDF.');
    }
  };

  const safePageNum = pageCount > 0 ? Math.max(1, Math.min(pageCount, pageNum)) : pageNum;
  const sigWidthPct = pagePreview ? Math.min(60, Math.max(14, (sigWidth / Math.max(100, pagePreview.widthPt)) * 100)) : 28;
  const sigBottomPct = pagePreview ? Math.min(20, Math.max(3, (36 / Math.max(100, pagePreview.heightPt)) * 100)) : 5;
  const sigHorizPct = pagePreview ? Math.min(12, Math.max(3, (36 / Math.max(100, pagePreview.widthPt)) * 100)) : 6;
  const sigPosStyle: React.CSSProperties =
    corner === 'bl'
      ? { left: `${sigHorizPct}%`, bottom: `${sigBottomPct}%`, width: `${sigWidthPct}%` }
      : corner === 'bc'
      ? { left: '50%', transform: 'translateX(-50%)', bottom: `${sigBottomPct}%`, width: `${sigWidthPct}%` }
      : { right: `${sigHorizPct}%`, bottom: `${sigBottomPct}%`, width: `${sigWidthPct}%` };

  return (
    <ToolLayout title="E-Sign PDF" summary="Draw your signature with a mouse or finger and stamp it right onto your PDF.">
      <StepSection step={1} title="Add PDF">
        <DropZone
          accept="application/pdf,.pdf"
          label="Drop a PDF to sign"
          onFiles={(fs) => {
            setFile(fs[0] ?? null);
            setPageNum(1);
            setDone('');
            setError('');
          }}
        />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setPagePreview(null); setDone(''); }} />}
        <PdfThumbStrip
          thumbs={thumbs}
          pageCount={pageCount}
          progress={progress}
          selectedPage={safePageNum}
          onSelectPage={setPageNum}
          label="Tap a page to place signature"
        />
      </StepSection>

      <StepSection step={2} title="Draw signature & pick spot">
        <div className="grid lg:grid-cols-[1fr_auto] gap-5 items-start">
          <div className="space-y-4">
            <canvas
              ref={padRef}
              width={520}
              height={180}
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
              className="w-full max-w-lg bg-white border-2 border-[var(--tb-border)] rounded-xl touch-none cursor-crosshair"
              aria-label="Signature drawing pad"
            />
            <button type="button" onClick={clearPad} className="sketch-btn">
              <Eraser className="w-5 h-5" aria-hidden="true" />
              Clear drawing
            </button>
            <div className="grid sm:grid-cols-3 gap-4 max-w-xl">
              <label className="font-bold">Page number<input type="number" min={1} max={pageCount || undefined} value={pageNum} onChange={(e) => setPageNum(Math.max(1, Number(e.target.value) || 1))} className="sketch-input mt-1 tabular-nums" /></label>
              <label className="font-bold">Position
                <select value={corner} onChange={(e) => setCorner(e.target.value as 'br' | 'bl' | 'bc')} className="sketch-input mt-1">
                  <option value="br">Bottom right</option>
                  <option value="bc">Bottom center</option>
                  <option value="bl">Bottom left</option>
                </select>
              </label>
              <label className="font-bold">Size: {sigWidth}pt<input type="range" min={80} max={280} value={sigWidth} onChange={(e) => setSigWidth(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
            </div>
          </div>

          {pagePreview && (
            <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-2.5 inline-block w-[280px] max-w-full">
              <div className="text-xs font-bold text-[var(--tb-ink-muted)] mb-1.5 tabular-nums">
                Page {safePageNum} signature preview
              </div>
              <div className="relative bg-white overflow-hidden border border-[var(--tb-border)]/40">
                <img src={pagePreview.url} alt={`Page ${safePageNum} preview`} className="block w-full h-auto max-h-[360px] object-contain" />
                <div
                  aria-hidden="true"
                  style={sigPosStyle}
                  className="pointer-events-none absolute border-2 border-dashed border-[var(--tb-accent)] bg-[var(--tb-accent)]/10 rounded flex items-center justify-center min-h-[24px] p-0.5"
                >
                  {hasStroke && sigPreviewUrl ? (
                    <img src={sigPreviewUrl} alt="" className="w-full h-auto object-contain" />
                  ) : (
                    <span className="text-[9px] font-bold text-[var(--tb-accent)] whitespace-nowrap">Signature spot</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </StepSection>

      <StepSection step={3} title="Download signed PDF">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || !hasStroke} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Stamp signature & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
