import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../../utils/fileHelpers';

const SIZES = [
  { id: 'in', label: 'India / EU Passport (35 × 45 mm — 413 × 531 px)', w: 413, h: 531 },
  { id: 'us', label: 'US Passport (2 × 2 inch — 600 × 600 px)', w: 600, h: 600 },
  { id: 'sheet', label: '4×6 Print Sheet (8 India photos)', w: 1800, h: 1200 },
];

export default function ImagePassport() {
  const [file, setFile] = useState<File | null>(null);
  const [size, setSize] = useState(SIZES[0]);
  const [bg, setBg] = useState('#ffffff');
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
      c.width = size.w;
      c.height = size.h;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, c.width, c.height);

      const drawCenterCover = (dx: number, dy: number, dw: number, dh: number) => {
        const ratio = Math.max(dw / img.naturalWidth, dh / img.naturalHeight);
        const sw = dw / ratio;
        const sh = dh / ratio;
        const sx = (img.naturalWidth - sw) / 2;
        const sy = Math.max(0, (img.naturalHeight - sh) * 0.25);
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      };

      if (size.id === 'sheet') {
        const pw = 413, ph = 531;
        const gapX = (c.width - pw * 4) / 5;
        const gapY = (c.height - ph * 2) / 3;
        for (let r = 0; r < 2; r++) {
          for (let col = 0; col < 4; col++) {
            const x = gapX + col * (pw + gapX);
            const y = gapY + r * (ph + gapY);
            drawCenterCover(x, y, pw, ph);
            ctx.strokeStyle = '#cbd5e1';
            ctx.strokeRect(x, y, pw, ph);
          }
        }
      } else {
        drawCenterCover(0, 0, c.width, c.height);
      }

      setResult(await canvasToBlob(c, 'image/jpeg', 0.95));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create passport photo.');
    }
  };

  return (
    <ToolLayout title="Passport Photo Maker" summary="Crop a portrait into standard passport dimensions or an 8-photo print sheet.">
      <StepSection step={1} title="Add portrait">
        <DropZone accept="image/*" label="Drop a front-facing portrait photo" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Pick size">
        <div className="space-y-2">
          {SIZES.map((s) => (
            <button key={s.id} type="button" onClick={() => setSize(s)} className={`sketch-btn w-full justify-start ${size.id === s.id ? 'sketch-btn-primary' : ''}`}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 mt-4">
          <label htmlFor="pp-bg" className="font-bold">Sheet / padding colour</label>
          <input id="pp-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="w-16 h-12 rounded-lg border-2 border-[var(--tb-border)]" />
        </div>
      </StepSection>

      <StepSection step={3} title="Get passport photo">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">Create photo</button>
        {result && previewUrl && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message="Passport photo ready!" />
            <img src={previewUrl} alt="Passport preview" className="max-h-72 border-2 border-[var(--tb-border)] rounded-xl" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `passport-${size.id}.jpg`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download JPG
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
