import React, { useEffect, useState } from 'react';
import { Download, FlipHorizontal, FlipVertical, RotateCcw, RotateCw } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile, normalizeImageFile, stripExtension } from '../../utils/fileHelpers';

export default function ImageRotate() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [angle, setAngle] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const onFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setSaved(false);
    try {
      const ready = await normalizeImageFile(f);
      setFile(ready);
      setPreview(URL.createObjectURL(ready));
      setAngle(0);
      setFlipH(false);
      setFlipV(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open this picture.');
    }
  };

  const download = async () => {
    if (!file) return;
    setError('');
    try {
      const img = await loadImageFromFile(file);
      const rad = (angle * Math.PI) / 180;
      const swapped = Math.abs(angle % 180) === 90;
      const c = document.createElement('canvas');
      c.width = swapped ? img.naturalHeight : img.naturalWidth;
      c.height = swapped ? img.naturalWidth : img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(rad);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      downloadBlob(await canvasToBlob(c, 'image/png', 1), `${stripExtension(file.name)}-rotated.png`);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save rotated picture.');
    }
  };

  return (
    <ToolLayout title="Rotate & Flip Image" summary="Turn a sideways photo upright or flip it left-to-right or upside down.">
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a photo to rotate" onFiles={onFile} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setPreview(''); setSaved(false); }} />}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Turn or flip">
        <div className="flex flex-wrap gap-2 mb-4">
          <button type="button" onClick={() => setAngle((a) => (a - 90 + 360) % 360)} className="sketch-btn">
            <RotateCcw className="w-5 h-5" aria-hidden="true" /> Left 90°
          </button>
          <button type="button" onClick={() => setAngle((a) => (a + 90) % 360)} className="sketch-btn">
            <RotateCw className="w-5 h-5" aria-hidden="true" /> Right 90°
          </button>
          <button type="button" onClick={() => setFlipH((v) => !v)} className={`sketch-btn ${flipH ? 'sketch-btn-primary' : ''}`}>
            <FlipHorizontal className="w-5 h-5" aria-hidden="true" /> Flip across
          </button>
          <button type="button" onClick={() => setFlipV((v) => !v)} className={`sketch-btn ${flipV ? 'sketch-btn-primary' : ''}`}>
            <FlipVertical className="w-5 h-5" aria-hidden="true" /> Flip up/down
          </button>
        </div>
        {preview && (
          <img
            src={preview}
            alt="Rotate preview"
            className="max-h-72 rounded-xl border-2 border-[var(--tb-border)]"
            style={{ transform: `rotate(${angle}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})` }}
          />
        )}
      </StepSection>

      <StepSection step={3} title="Save picture">
        <button type="button" onClick={download} disabled={!file} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Download PNG
        </button>
        {saved && <div className="mt-3"><SuccessBanner message="Saved rotated picture." /></div>}
      </StepSection>
    </ToolLayout>
  );
}
