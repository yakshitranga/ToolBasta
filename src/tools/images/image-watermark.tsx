import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile, stripExtension } from '../../utils/fileHelpers';

export default function ImageWatermark() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('© ToolBasta');
  const [opacity, setOpacity] = useState(40);
  const [fontSize, setFontSize] = useState(42);
  const [color, setColor] = useState('#ffffff');
  const [tile, setTile] = useState(true);
  const [result, setResult] = useState<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!result) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(result);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const run = async () => {
    if (!file || !text.trim()) return;
    setError('');
    setResult(null);
    try {
      const img = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0);
      ctx.globalAlpha = opacity / 100;
      ctx.fillStyle = color;
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (tile) {
        const step = Math.max(180, fontSize * 6);
        for (let y = 0; y < c.height + step; y += step) {
          for (let x = 0; x < c.width + step; x += step) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate((-25 * Math.PI) / 180);
            ctx.fillText(text, 0, 0);
            ctx.restore();
          }
        }
      } else {
        ctx.fillText(text, c.width / 2, c.height - fontSize * 1.5);
      }

      setResult(await canvasToBlob(c, 'image/png', 1));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not apply watermark.');
    }
  };

  return (
    <ToolLayout title="Watermark Image" summary="Stamp a text watermark across a photo to protect your work.">
      <StepSection step={1} title="Add photo">
        <DropZone accept="image/*" label="Drop a photo to watermark" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Watermark text and look">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="font-bold sm:col-span-2">Text<input value={text} onChange={(e) => setText(e.target.value)} className="sketch-input mt-1" /></label>
          <label className="font-bold">See-through strength: {opacity}%<input type="range" min={10} max={90} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
          <label className="font-bold">Text size: {fontSize}px<input type="range" min={16} max={120} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
          <label className="font-bold">Text colour<input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="sketch-input p-1 mt-1" /></label>
          <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
            <input type="checkbox" checked={tile} onChange={(e) => setTile(e.target.checked)} className="w-5 h-5" />
            Repeat diagonally across photo
          </label>
        </div>
      </StepSection>

      <StepSection step={3} title="Download watermarked image">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || !text.trim()} className="sketch-btn sketch-btn-primary">Apply watermark</button>
        {result && preview && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message="Watermark applied." />
            <img src={preview} alt="Watermarked preview" className="max-h-72 border-2 border-[var(--tb-border)] rounded-xl" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-watermarked.png`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download PNG
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
