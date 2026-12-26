import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, formatBytes, getExtension, loadImageFromFile, stripExtension } from '../../utils/fileHelpers';

export default function ImageStripMeta() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [outExt, setOutExt] = useState<'png' | 'jpg'>('jpg');
  const [error, setError] = useState('');

  const run = async () => {
    if (!file) return;
    setError('');
    setResult(null);
    try {
      const img = await loadImageFromFile(file);
      const ext = getExtension(file.name);
      const keepAlpha =
        file.type === 'image/png' ||
        file.type === 'image/webp' ||
        file.type === 'image/svg+xml' ||
        file.type === 'image/gif' ||
        ext === 'png' ||
        ext === 'webp' ||
        ext === 'svg' ||
        ext === 'heic' ||
        ext === 'heif';
      const mime = keepAlpha ? 'image/png' : 'image/jpeg';
      setOutExt(keepAlpha ? 'png' : 'jpg');

      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      if (!keepAlpha) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(img, 0, 0);
      setResult(await canvasToBlob(c, mime, 0.94));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clean this image.');
    }
  };

  return (
    <ToolLayout
      title="Remove Image Metadata"
      summary="Strip hidden GPS location, camera model, and date tags from photos by redrawing clean pixels."
    >
      <StepSection step={1} title="Add photo">
        <DropZone accept="image/*" label="Drop a photo to clean" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Clean hidden details">
        <p className="m-0 mb-3 text-[var(--tb-ink-muted)]">
          ToolBasta draws the visible image onto a fresh canvas so EXIF, GPS location, camera serial, and editing tags are completely left behind.
        </p>
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">Remove metadata</button>
      </StepSection>

      <StepSection step={3} title="Download clean photo">
        {result && file ? (
          <div className="space-y-3">
            <SuccessBanner message={`Clean file ready (${formatBytes(result.size)}). All hidden EXIF/GPS tags removed.`} />
            <button
              type="button"
              className="sketch-btn sketch-btn-primary"
              onClick={() => downloadBlob(result, `${stripExtension(file.name)}-clean.${outExt}`)}
            >
              <Download className="w-5 h-5" aria-hidden="true" />
              Download clean image
            </button>
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Your cleaned download will appear here.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
