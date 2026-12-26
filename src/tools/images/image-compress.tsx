import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, formatBytes, loadImageFromFile, stripExtension } from '../../utils/fileHelpers';

export default function ImageCompress() {
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState(72);
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp'>('image/jpeg');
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
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);
      setResult(await canvasToBlob(canvas, format, quality / 100));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Compression failed.');
    }
  };

  const sizeMessage =
    result && file
      ? result.size < file.size
        ? `Shrunk from ${formatBytes(file.size)} to ${formatBytes(result.size)} (${Math.round((1 - result.size / file.size) * 100)}% smaller).`
        : `Saved as ${formatBytes(result.size)} (original was ${formatBytes(file.size)} — try lowering quality or WEBP for a smaller size).`
      : '';

  return (
    <ToolLayout
      title="Compress Image"
      summary="Shrink photo file size so it uploads faster and fits email limits."
      qualityWarning="Lower quality makes the file smaller, but may make fine details look softer."
    >
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a picture to compress" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Pick compression">
        <label htmlFor="ic-q" className="block font-bold mb-1">Quality: {quality}%</label>
        <input id="ic-q" type="range" min={15} max={95} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full max-w-md min-h-[48px]" />
        <div className="flex flex-wrap gap-2 mt-2">
          <button type="button" onClick={() => setFormat('image/jpeg')} className={`sketch-btn ${format === 'image/jpeg' ? 'sketch-btn-primary' : ''}`}>Save as JPG</button>
          <button type="button" onClick={() => setFormat('image/webp')} className={`sketch-btn ${format === 'image/webp' ? 'sketch-btn-primary' : ''}`}>Save as WEBP</button>
        </div>
      </StepSection>

      <StepSection step={3} title="Get result">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">Compress picture</button>
        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={sizeMessage} />
            <img src={previewUrl} alt="Compressed preview" className="max-h-72 rounded-xl border-2 border-[var(--tb-border)] block" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-compressed.${format === 'image/webp' ? 'webp' : 'jpg'}`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
