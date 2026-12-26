import React, { useEffect, useRef, useState } from 'react';
import heic2any from 'heic2any';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/fileHelpers';

interface ConvertedItem {
  name: string;
  blob: Blob;
  url: string;
}

export default function HeicToJpg() {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<'jpg' | 'png'>('jpg');
  const [quality, setQuality] = useState(92);
  const [progress, setProgress] = useState<number | null>(null);
  const [results, setResults] = useState<ConvertedItem[]>([]);
  const [error, setError] = useState('');
  const cancelRef = useRef(false);

  useEffect(() => {
    return () => {
      results.forEach((r) => URL.revokeObjectURL(r.url));
    };
  }, [results]);

  const clearResults = () => {
    results.forEach((r) => URL.revokeObjectURL(r.url));
    setResults([]);
  };

  const run = async () => {
    if (files.length === 0) return;
    cancelRef.current = false;
    setError('');
    clearResults();
    setProgress(5);
    const mime = target === 'jpg' ? 'image/jpeg' : 'image/png';
    const next: ConvertedItem[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        if (cancelRef.current) {
          next.forEach((r) => URL.revokeObjectURL(r.url));
          setProgress(null);
          return;
        }
        const f = files[i];
        const lower = f.name.toLowerCase();
        const isHeic = lower.endsWith('.heic') || lower.endsWith('.heif') || f.type === 'image/heic' || f.type === 'image/heif';
        let outBlob: Blob;
        if (isHeic) {
          const converted = await heic2any({
            blob: f,
            toType: mime,
            quality: target === 'jpg' ? quality / 100 : 1,
          });
          outBlob = Array.isArray(converted) ? converted[0] : converted;
        } else {
          // Also handle standard photos cleanly if dropped together
          const url = URL.createObjectURL(f);
          try {
            const img = await new Promise<HTMLImageElement>((res, rej) => {
              const el = new Image();
              el.onload = () => res(el);
              el.onerror = () => rej(new Error(`Could not open ${f.name}.`));
              el.src = url;
            });
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const ctx = c.getContext('2d');
            if (!ctx) throw new Error('Canvas unavailable.');
            if (target === 'jpg') {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
            }
            ctx.drawImage(img, 0, 0);
            outBlob = await new Promise<Blob>((res, rej) =>
              c.toBlob((b) => (b ? res(b) : rej(new Error('Export failed.'))), mime, target === 'jpg' ? quality / 100 : 1)
            );
          } finally {
            URL.revokeObjectURL(url);
          }
        }
        next.push({
          name: `${stripExtension(f.name)}.${target}`,
          blob: outBlob,
          url: URL.createObjectURL(outBlob),
        });
        setProgress(Math.round(((i + 1) / files.length) * 95));
      }
      setResults(next);
    } catch (e) {
      next.forEach((r) => URL.revokeObjectURL(r.url));
      setError(e instanceof Error ? e.message : 'Could not convert one of these iPhone photos.');
    } finally {
      setProgress(null);
    }
  };

  const downloadAllZip = async () => {
    const zip = new JSZip();
    results.forEach((r) => zip.file(r.name, r.blob));
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `iphone-photos-${target}.zip`);
  };

  return (
    <ToolLayout
      title="iPhone Photo (HEIC) to JPG / PNG"
      summary="Convert single or multiple iPhone HEIC/HEIF photos into standard JPG or PNG files privately."
    >
      <StepSection step={1} title="Add iPhone photos">
        <DropZone
          multiple
          accept=".heic,.heif,image/heic,image/heif,image/*"
          label="Drop one or more iPhone .HEIC / .HEIF photos"
          onFiles={(fs) => {
            setFiles((p) => [...p, ...fs]);
            clearResults();
            setError('');
          }}
        />
        <FileSummaryList
          files={files}
          onRemove={(i) => {
            setFiles((p) => p.filter((_, idx) => idx !== i));
            clearResults();
          }}
        />
      </StepSection>

      <StepSection step={2} title="Pick format">
        <div className="flex flex-wrap gap-2 mb-3">
          <button type="button" onClick={() => setTarget('jpg')} className={`sketch-btn uppercase ${target === 'jpg' ? 'sketch-btn-primary' : ''}`}>JPG (smaller)</button>
          <button type="button" onClick={() => setTarget('png')} className={`sketch-btn uppercase ${target === 'png' ? 'sketch-btn-primary' : ''}`}>PNG (lossless)</button>
        </div>
        {target === 'jpg' && (
          <label className="block font-bold max-w-md">
            JPG Quality: {quality}%
            <input type="range" min={60} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full min-h-[48px]" />
          </label>
        )}
      </StepSection>

      <StepSection step={3} title="Convert & download">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label="Converting iPhone photos..." onCancel={() => { cancelRef.current = true; }} />
          </div>
        )}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={files.length === 0 || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Convert to {target.toUpperCase()}
        </button>

        {results.length > 0 && (
          <div className="mt-4 space-y-4">
            <SuccessBanner message={`Converted ${results.length} photo${results.length === 1 ? '' : 's'} to ${target.toUpperCase()}!`} />
            {results.length > 1 && (
              <button type="button" onClick={downloadAllZip} className="sketch-btn sketch-btn-primary">
                <Download className="w-5 h-5" aria-hidden="true" />
                Download all as ZIP
              </button>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {results.map((r) => (
                <div key={r.name + r.url} className="p-3 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] space-y-2">
                  <img src={r.url} alt={r.name} className="w-full h-36 object-cover rounded-lg border border-[var(--tb-border)]" />
                  <p className="m-0 font-bold text-sm truncate">{r.name}</p>
                  <p className="m-0 text-xs text-[var(--tb-ink-muted)] tabular-nums">{formatBytes(r.blob.size)}</p>
                  <button type="button" className="sketch-btn w-full text-base" onClick={() => downloadBlob(r.blob, r.name)}>
                    <Download className="w-4 h-4" aria-hidden="true" /> Download
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
