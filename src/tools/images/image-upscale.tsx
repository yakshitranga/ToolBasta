import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile, stripExtension } from '../../utils/fileHelpers';
import { applyEdgeSharpen, computeAspectFitSize } from '../../utils/imageUtils';

export default function ImageUpscale() {
  const [file, setFile] = useState<File | null>(null);
  const [factor, setFactor] = useState(2);
  const [sharpen, setSharpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dims, setDims] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!result) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(result);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const img = await loadImageFromFile(file);
      const { width: w, height: h } = computeAspectFitSize(img.naturalWidth, img.naturalHeight, factor, 4096);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      if (sharpen && w * h <= 4096 * 4096) {
        await new Promise((r) => requestAnimationFrame(r));
        const src = ctx.getImageData(0, 0, w, h);
        const sharpened = applyEdgeSharpen(src.data, w, h);
        ctx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), w, h), 0, 0);
      }

      setDims(`${w} × ${h} px`);
      setResult(await canvasToBlob(c, 'image/png', 1));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upscale failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout title="Upscale Image" summary="Enlarge small pictures with smooth scaling and gentle edge sharpening (max 4096 px).">
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a small image to enlarge" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Pick scale">
        <div className="flex flex-wrap gap-2 mb-3">
          {[2, 3, 4].map((f) => (
            <button key={f} type="button" onClick={() => setFactor(f)} className={`sketch-btn ${factor === f ? 'sketch-btn-primary' : ''}`}>{f}× bigger</button>
          ))}
        </div>
        <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
          <input type="checkbox" checked={sharpen} onChange={(e) => setSharpen(e.target.checked)} className="w-5 h-5" />
          Apply light edge sharpening
        </label>
      </StepSection>

      <StepSection step={3} title="Download upscaled PNG">
        {busy && <div className="mb-3"><PencilProgress progress={65} label="Enlarging and sharpening..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || busy} className="sketch-btn sketch-btn-primary">Upscale image</button>
        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Upscaled to ${dims}`} />
            <img src={previewUrl} alt="Upscaled preview" className="max-h-72 rounded-xl border-2 border-[var(--tb-border)] block" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-${factor}x.png`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download PNG
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
