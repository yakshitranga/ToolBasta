import React, { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { PdfThumbStrip, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';
import { autoCompressPdf, AutoCompressResult } from '../../utils/pdfCompressUtils';

function describeMethod(res: AutoCompressResult): string {
  if (res.method === 'in-place-images') {
    return `Compressed ${res.replacedImages} embedded image${res.replacedImages === 1 ? '' : 's'} in place — original vector text stays razor-sharp.`;
  }
  if (res.method === 'smart-raster') {
    return 'Optimized pages to the smallest crisp size with selectable text preserved.';
  }
  if (res.method === 'lossless') {
    return 'Cleaned up internal streams and metadata with zero quality loss.';
  }
  return 'This PDF is already tightly compressed — original quality kept untouched.';
}

export default function PdfCompress() {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [statusLabel, setStatusLabel] = useState('');
  const [result, setResult] = useState<AutoCompressResult | null>(null);
  const [error, setError] = useState('');
  const cancelRef = useRef(false);

  const preview = usePdfThumbnails(file);

  const run = async () => {
    if (!file) return;
    cancelRef.current = false;
    setError('');
    setResult(null);
    setProgress(5);
    setStatusLabel('Starting automatic compression...');
    try {
      const buf = await readFileAsArrayBuffer(file);
      const res = await autoCompressPdf(
        buf,
        (pct, label) => {
          if (!cancelRef.current) {
            setProgress(pct);
            setStatusLabel(label);
          }
        },
        () => cancelRef.current
      );
      if (cancelRef.current) return;
      setResult(res);
      const blob = new Blob([res.bytes.slice()], { type: 'application/pdf' });
      downloadBlob(blob, `${stripExtension(file.name)}-compressed.pdf`);
    } catch (e) {
      if (!cancelRef.current) {
        setError(e instanceof Error ? e.message : 'Could not compress PDF.');
      }
    } finally {
      setProgress(null);
      setStatusLabel('');
    }
  };

  return (
    <ToolLayout
      title="Compress PDF"
      summary="Automatically shrinks your PDF to the lowest possible size while keeping quality crisp and text selectable."
    >
      <StepSection step={1} title="Add PDF">
        <DropZone
          accept="application/pdf,.pdf"
          label="Drop a PDF to compress automatically"
          onFiles={(fs) => {
            setFile(fs[0] ?? null);
            setResult(null);
            setError('');
          }}
        />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); setError(''); }} />}
        <PdfThumbStrip thumbs={preview.thumbs} pageCount={preview.pageCount} progress={preview.progress} />
      </StepSection>

      <StepSection step={2} title="Automatic best-size optimization">
        <p className="m-0 text-[var(--tb-ink-muted)]">
          No sliders to guess — ToolBasta automatically cleans internal streams, shrinks embedded images in place to keep vector text razor-sharp, and applies balanced page compression when needed, always picking the smallest crisp file.
        </p>
      </StepSection>

      <StepSection step={3} title="Compress & download PDF">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress
              progress={progress}
              label={statusLabel || 'Shrinking PDF...'}
              onCancel={() => {
                cancelRef.current = true;
                setProgress(null);
              }}
            />
          </div>
        )}
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Compress to Smallest Size & Download
        </button>

        {result && (
          <div className="mt-4 space-y-3">
            <SuccessBanner
              message={
                result.savedPct > 0
                  ? `Reduced by ${result.savedPct}% — ${formatBytes(result.compressedSize)} (was ${formatBytes(result.originalSize)})`
                  : `Already compact! Saved at ${formatBytes(result.compressedSize)}`
              }
            />
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-3">
                <div className="text-xs font-bold text-[var(--tb-ink-muted)]">Original</div>
                <div className="font-bold tabular-nums">{formatBytes(result.originalSize)}</div>
              </div>
              <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-3">
                <div className="text-xs font-bold text-[var(--tb-ink-muted)]">Compressed</div>
                <div className="font-bold tabular-nums text-[var(--tb-success)]">{formatBytes(result.compressedSize)}</div>
              </div>
              <div className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-3">
                <div className="text-xs font-bold text-[var(--tb-ink-muted)]">Saved</div>
                <div className="font-bold tabular-nums">{result.savedPct}%</div>
              </div>
            </div>
            <p className="m-0 text-sm text-[var(--tb-ink-muted)]">{describeMethod(result)}</p>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
