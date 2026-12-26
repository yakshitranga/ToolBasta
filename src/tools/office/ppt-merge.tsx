import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes } from '../../utils/fileHelpers';
import { mergePptxFiles } from '../../utils/officeMerge';

export default function PptMerge() {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [sizeWarn, setSizeWarn] = useState(false);
  const cancelRef = useRef(false);

  const move = (idx: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const run = async () => {
    if (files.length < 2) return;
    cancelRef.current = false;
    setError('');
    setDone('');
    setSizeWarn(false);
    setProgress(5);
    try {
      const result = await mergePptxFiles(files, setProgress, () => cancelRef.current);
      if (cancelRef.current) return;
      downloadBlob(result.blob, 'merged-presentation.pptx');
      setSizeWarn(result.sizeMismatch);
      setDone(`Merged ${files.length} decks into ${result.slideCount} slides (${formatBytes(result.blob.size)}).`);
    } catch (e) {
      if (!cancelRef.current) {
        setError(e instanceof Error ? e.message : 'Could not merge those PowerPoint files.');
      }
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout
      title="Merge PPT"
      summary="Combine multiple .pptx decks into one while preserving each slide's theme, backgrounds, shapes, and tables."
    >
      <StepSection step={1} title="Add PowerPoint files">
        <DropZone
          multiple
          accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          label="Drop 2 or more .pptx files here"
          onFiles={(fs) => {
            setFiles((p) => [...p, ...fs]);
            setDone('');
            setError('');
          }}
        />
        {files.length > 0 && (
          <div className="mt-4 space-y-2">
            <FileSummaryList files={files} onRemove={(i) => setFiles((p) => p.filter((_, idx) => idx !== i))} />
            {files.length > 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {files.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="inline-flex items-center gap-1 rounded-xl border border-[var(--tb-border)] bg-[var(--tb-paper-soft)] px-2 py-1 text-sm">
                    <span className="max-w-[140px] truncate font-bold">{i + 1}. {f.name}</span>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="p-1 cursor-pointer disabled:opacity-30" aria-label={`Move ${f.name} up`}><ArrowUp className="w-4 h-4" /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === files.length - 1} className="p-1 cursor-pointer disabled:opacity-30" aria-label={`Move ${f.name} down`}><ArrowDown className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </StepSection>

      <StepSection step={2} title="Merge decks">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label="Merging slides & themes..." onCancel={() => { cancelRef.current = true; }} />
          </div>
        )}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={files.length < 2 || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Merge & Download .pptx
        </button>
      </StepSection>

      <StepSection step={3} title="Result">
        {sizeWarn && (
          <div className="mb-3">
            <NoticeBox tone="warn">Decks had different slide ratios (e.g., 16:9 vs 4:3); the first deck&apos;s size was used.</NoticeBox>
          </div>
        )}
        {done ? <SuccessBanner message={done} /> : <p className="m-0 text-[var(--tb-ink-muted)]">Each deck keeps its original theme, layouts, images, and colors.</p>}
      </StepSection>
    </ToolLayout>
  );
}
