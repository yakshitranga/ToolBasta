import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes } from '../../utils/fileHelpers';
import { mergeDocxFiles } from '../../utils/officeMerge';

export default function WordMerge() {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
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
    setProgress(5);
    try {
      const merged = await mergeDocxFiles(files, setProgress, () => cancelRef.current);
      if (cancelRef.current) return;
      downloadBlob(merged, 'merged-document.docx');
      setDone(`Merged ${files.length} Word files (${formatBytes(merged.size)}).`);
    } catch (e) {
      if (!cancelRef.current) {
        setError(e instanceof Error ? e.message : 'Could not merge those Word files.');
      }
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout
      title="Merge Word"
      summary="Join multiple .docx files into one document while keeping fonts, tables, images, and layout."
    >
      <StepSection step={1} title="Add Word files">
        <DropZone
          multiple
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          label="Drop 2 or more .docx files here"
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

      <StepSection step={2} title="Merge documents">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label="Merging Word files..." onCancel={() => { cancelRef.current = true; }} />
          </div>
        )}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={files.length < 2 || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Merge & Download .docx
        </button>
      </StepSection>

      <StepSection step={3} title="Result">
        {done ? <SuccessBanner message={done} /> : <p className="m-0 text-[var(--tb-ink-muted)]">Each file starts on a new page with its original formatting.</p>}
      </StepSection>
    </ToolLayout>
  );
}
