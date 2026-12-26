import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, formatBytes, loadImageFromFile } from '../../utils/fileHelpers';

const PRESETS = [
  { id: 'std', label: 'Standard Form (140 × 60 px, < 20 KB)', w: 140, h: 60, kb: 20 },
  { id: 'wide', label: 'Wide Form (300 × 100 px, < 50 KB)', w: 300, h: 100, kb: 50 },
  { id: 'square', label: 'Square (200 × 200 px, < 30 KB)', w: 200, h: 200, kb: 30 },
];

export default function ImageSignature() {
  const [file, setFile] = useState<File | null>(null);
  const [preset, setPreset] = useState(PRESETS[0]);
  const [cleanBg, setCleanBg] = useState(true);
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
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
    setError('');
    setResult(null);
    try {
      const img = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      c.width = preset.w;
      c.height = preset.h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      const scale = Math.min(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);

      if (cleanBg) {
        const id = ctx.getImageData(0, 0, c.width, c.height);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum > 180) {
            d[i] = 255; d[i + 1] = 255; d[i + 2] = 255;
          }
        }
        ctx.putImageData(id, 0, 0);
      }

      let blob = await canvasToBlob(c, 'image/jpeg', 0.9);
      let q = 0.85;
      while (blob.size > preset.kb * 1024 && q > 0.2) {
        blob = await canvasToBlob(c, 'image/jpeg', q);
        q -= 0.1;
      }
      setResult(blob);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resize signature.');
    }
  };

  return (
    <ToolLayout title="Signature Resize" summary="Clean up a photo of your signature and shrink it for online forms.">
      <StepSection step={1} title="Add signature photo">
        <DropZone accept="image/*" label="Drop a clear photo of your signature on white paper" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Pick form size">
        <div className="space-y-2">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => setPreset(p)} className={`sketch-btn w-full justify-start ${preset.id === p.id ? 'sketch-btn-primary' : ''}`}>
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 min-h-[48px] font-bold mt-3 cursor-pointer">
          <input type="checkbox" checked={cleanBg} onChange={(e) => setCleanBg(e.target.checked)} className="w-5 h-5" />
          Whiten grey paper background
        </label>
      </StepSection>

      <StepSection step={3} title="Download signature">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">Make signature JPG</button>
        {result && previewUrl && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Ready: ${preset.w}×${preset.h} px, ${formatBytes(result.size)}`} />
            <img src={previewUrl} alt="Signature preview" className="bg-white p-2 border-2 border-[var(--tb-border)] rounded-xl block" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, 'signature.jpg')}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download JPG
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
