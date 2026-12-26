import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile, normalizeImageFile, stripExtension } from '../../utils/fileHelpers';

export default function ImageCrop() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [leftPct, setLeftPct] = useState(10);
  const [topPct, setTopPct] = useState(10);
  const [widthPct, setWidthPct] = useState(80);
  const [heightPct, setHeightPct] = useState(80);
  const [result, setResult] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    if (!result) {
      setResultUrl('');
      return;
    }
    const url = URL.createObjectURL(result);
    setResultUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const onFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setResult(null);
    try {
      const ready = await normalizeImageFile(f);
      const img = await loadImageFromFile(ready);
      setFile(ready);
      setDims({ w: img.naturalWidth, h: img.naturalHeight });
      setPreview(URL.createObjectURL(ready));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open this picture.');
    }
  };

  const run = async () => {
    if (!file) return;
    setError('');
    try {
      const img = await loadImageFromFile(file);
      const sx = Math.round((leftPct / 100) * img.naturalWidth);
      const sy = Math.round((topPct / 100) * img.naturalHeight);
      const sw = Math.max(1, Math.round((widthPct / 100) * img.naturalWidth));
      const sh = Math.max(1, Math.round((heightPct / 100) * img.naturalHeight));
      const clampedW = Math.max(1, Math.min(sw, img.naturalWidth - sx));
      const clampedH = Math.max(1, Math.min(sh, img.naturalHeight - sy));
      const c = document.createElement('canvas');
      c.width = clampedW;
      c.height = clampedH;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, sx, sy, clampedW, clampedH, 0, 0, clampedW, clampedH);
      setResult(await canvasToBlob(c, 'image/png', 1));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Crop failed.');
    }
  };

  const outW = dims.w ? Math.max(1, Math.min(Math.round((widthPct / 100) * dims.w), dims.w - Math.round((leftPct / 100) * dims.w))) : 0;
  const outH = dims.h ? Math.max(1, Math.min(Math.round((heightPct / 100) * dims.h), dims.h - Math.round((topPct / 100) * dims.h))) : 0;

  return (
    <ToolLayout title="Crop Image" summary="Trim the edges of any photo using simple percentage sliders.">
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a photo to crop" onFiles={onFile} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setPreview(''); setDims({ w: 0, h: 0 }); setResult(null); }} />}
        {dims.w > 0 && <p className="mt-2 mb-0 text-[var(--tb-ink-muted)] tabular-nums">Image: {dims.w} × {dims.h} px → Crop: {outW} × {outH} px</p>}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Adjust crop box">
        {preview && (
          <div className="relative inline-block max-w-full mb-4 border-2 border-[var(--tb-border)] overflow-hidden rounded-xl">
            <img src={preview} alt="Crop preview" className="block max-h-80 w-auto" />
            <div
              className="absolute border-4 border-[var(--tb-highlight)] bg-transparent pointer-events-none"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${Math.min(widthPct, 100 - leftPct)}%`,
                height: `${Math.min(heightPct, 100 - topPct)}%`,
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
              }}
            />
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-4 max-w-lg">
          <label className="font-bold">Left: {leftPct}%<input type="range" min={0} max={90} value={leftPct} onChange={(e) => setLeftPct(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
          <label className="font-bold">Top: {topPct}%<input type="range" min={0} max={90} value={topPct} onChange={(e) => setTopPct(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
          <label className="font-bold">Width: {widthPct}%<input type="range" min={10} max={100} value={widthPct} onChange={(e) => setWidthPct(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
          <label className="font-bold">Height: {heightPct}%<input type="range" min={10} max={100} value={heightPct} onChange={(e) => setHeightPct(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
        </div>
      </StepSection>

      <StepSection step={3} title="Download cropped picture">
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">Crop picture</button>
        {result && resultUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Cropped picture ready (${outW} × ${outH} px)!`} />
            <img src={resultUrl} alt="Cropped result preview" className="max-h-72 rounded-xl border-2 border-[var(--tb-border)] block" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-cropped.png`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download PNG
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
