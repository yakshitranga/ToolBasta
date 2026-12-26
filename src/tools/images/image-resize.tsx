import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, formatBytes, loadImageFromFile, stripExtension } from '../../utils/fileHelpers';

export default function ImageResize() {
  const [file, setFile] = useState<File | null>(null);
  const [origW, setOrigW] = useState(0);
  const [origH, setOrigH] = useState(0);
  const [mode, setMode] = useState<'pixels' | 'kb'>('pixels');
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [keepRatio, setKeepRatio] = useState(true);
  const [targetKb, setTargetKb] = useState(100);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!resultBlob) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(resultBlob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [resultBlob]);

  const handleFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setResultBlob(null);
    try {
      const img = await loadImageFromFile(f);
      setFile(f);
      setOrigW(img.naturalWidth);
      setOrigH(img.naturalHeight);
      setWidth(img.naturalWidth);
      setHeight(img.naturalHeight);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open picture.');
    }
  };

  const setW = (nextW: number) => {
    setWidth(nextW);
    if (keepRatio && origW > 0) setHeight(Math.max(1, Math.round((nextW / origW) * origH)));
  };

  const setH = (nextH: number) => {
    setHeight(nextH);
    if (keepRatio && origH > 0) setWidth(Math.max(1, Math.round((nextH / origH) * origW)));
  };

  const process = async () => {
    if (!file) return;
    setError('');
    try {
      const img = await loadImageFromFile(file);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');

      if (mode === 'pixels') {
        canvas.width = Math.max(1, Math.min(8192, width));
        canvas.height = Math.max(1, Math.min(8192, height));
        // Fill white before JPG export so transparent PNGs never turn solid black
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setResultBlob(await canvasToBlob(canvas, 'image/jpeg', 0.92));
      } else {
        const targetBytes = Math.max(10, targetKb) * 1024;
        let scale = 1;
        let best: Blob | null = null;
        for (let step = 0; step < 6; step++) {
          canvas.width = Math.max(16, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(16, Math.round(img.naturalHeight * scale));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          for (let q = 0.9; q >= 0.2; q -= 0.12) {
            const b = await canvasToBlob(canvas, 'image/jpeg', q);
            best = b;
            if (b.size <= targetBytes) break;
          }
          if (best && best.size <= targetBytes) break;
          scale *= 0.78;
        }
        setResultBlob(best);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Resize failed.');
    }
  };

  return (
    <ToolLayout
      title="Resize Image"
      summary="Make a photo bigger or smaller by exact pixels or to fit under a KB limit."
      qualityWarning="Saving as JPG fills transparent backgrounds with white and may slightly soften fine details."
    >
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a photo here" onFiles={handleFile} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResultBlob(null); setOrigW(0); setOrigH(0); }} />}
        {origW > 0 && <p className="mt-2 mb-0 text-[var(--tb-ink-muted)] tabular-nums">Original size: {origW} × {origH} px</p>}
      </StepSection>

      <StepSection step={2} title="Pick size option">
        <div className="flex flex-wrap gap-2 mb-4">
          <button type="button" onClick={() => setMode('pixels')} className={`sketch-btn ${mode === 'pixels' ? 'sketch-btn-primary' : ''}`}>By pixels</button>
          <button type="button" onClick={() => setMode('kb')} className={`sketch-btn ${mode === 'kb' ? 'sketch-btn-primary' : ''}`}>By target KB</button>
        </div>
        {mode === 'pixels' ? (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-4 max-w-md">
              <div>
                <label htmlFor="ir-w" className="block font-bold mb-1">Width (px)</label>
                <input id="ir-w" type="number" min="1" max="8192" value={width} onChange={(e) => setW(Number(e.target.value) || 1)} className="sketch-input tabular-nums" />
              </div>
              <div>
                <label htmlFor="ir-h" className="block font-bold mb-1">Height (px)</label>
                <input id="ir-h" type="number" min="1" max="8192" value={height} onChange={(e) => setH(Number(e.target.value) || 1)} className="sketch-input tabular-nums" />
              </div>
            </div>
            <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
              <input type="checkbox" checked={keepRatio} onChange={(e) => setKeepRatio(e.target.checked)} className="w-5 h-5" />
              Keep original shape
            </label>
          </div>
        ) : (
          <div className="max-w-xs">
            <label htmlFor="ir-kb" className="block font-bold mb-1">Maximum file size (KB)</label>
            <input id="ir-kb" type="number" min="10" value={targetKb} onChange={(e) => setTargetKb(Number(e.target.value) || 50)} className="sketch-input tabular-nums" />
          </div>
        )}
      </StepSection>

      <StepSection step={3} title="Get result">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={process} disabled={!file} className="sketch-btn sketch-btn-primary">
          Resize picture
        </button>
        {resultBlob && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Ready! New size: ${formatBytes(resultBlob.size)} (was ${formatBytes(file.size)})`} />
            <img src={previewUrl} alt="Resized preview" className="max-h-72 rounded-xl border-2 border-[var(--tb-border)] block" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(resultBlob, `${stripExtension(file.name)}-resized.jpg`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download JPG
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
