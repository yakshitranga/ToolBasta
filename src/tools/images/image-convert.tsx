import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile, stripExtension } from '../../utils/fileHelpers';

type TargetFmt = 'png' | 'jpg' | 'webp';

export default function ImageConvert() {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<TargetFmt>('png');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      const img = await loadImageFromFile(file);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1000;
      canvas.height = img.naturalHeight || 1000;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      if (target === 'jpg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const mime = target === 'jpg' ? 'image/jpeg' : target === 'webp' ? 'image/webp' : 'image/png';
      const out = await canvasToBlob(canvas, mime, 0.92);
      const outName = `${stripExtension(file.name)}.${target}`;
      downloadBlob(out, outName);
      setDone(`Saved ${outName}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not convert that picture.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      title="Image Format Converter"
      summary="Convert JPG, PNG, WEBP, SVG, or iPhone HEIC photos to JPG, PNG, or WEBP."
      qualityWarning="Converting transparent PNG or SVG to JPG fills the background with white."
    >
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*,.heic,.heif,.svg" label="Drop JPG, PNG, WEBP, HEIC, or SVG here" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => setFile(null)} />}
      </StepSection>

      <StepSection step={2} title="Pick new format">
        <div className="flex flex-wrap gap-2">
          {(['png', 'jpg', 'webp'] as TargetFmt[]).map((f) => (
            <button key={f} type="button" onClick={() => setTarget(f)} className={`sketch-btn uppercase ${target === f ? 'sketch-btn-primary' : ''}`}>
              {f}
            </button>
          ))}
        </div>
      </StepSection>

      <StepSection step={3} title="Download converted image">
        {busy && <div className="mb-3"><PencilProgress progress={65} label="Converting picture..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || busy} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Convert & Download .{target}
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
