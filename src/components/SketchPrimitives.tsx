import React, { useRef, useState } from 'react';
import { AlertTriangle, Check, ShieldCheck, Upload, X } from 'lucide-react';
import { ensureImageAccept, formatBytes, isHeicFile, isLargeFile, normalizeImageFile, readFileAsArrayBuffer } from '../utils/fileHelpers';

const PrivacyLine: React.FC = () => (
  <p className="flex items-center gap-2 text-sm font-medium text-[var(--tb-success)]">
    <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
    <span>Your files never leave your device.</span>
  </p>
);

export const StepSection: React.FC<{
  step: 1 | 2 | 3;
  title: string;
  children: React.ReactNode;
}> = ({ step, title, children }) => (
  <section className="sketch-card p-5 sm:p-6 relative" aria-label={`Step ${step}: ${title}`}>
    <div className="flex items-center gap-3 mb-4">
      <span
        className="w-9 h-9 rounded-full border-2 border-[var(--tb-border)] bg-[var(--tb-highlight)] text-[#22262b] font-sketch text-xl flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        {step}
      </span>
      <h2 className="text-2xl font-bold m-0 leading-tight">{title}</h2>
    </div>
    {children}
  </section>
);

export const NoticeBox: React.FC<{
  tone?: 'warn' | 'error' | 'info';
  children: React.ReactNode;
}> = ({ tone = 'warn', children }) => {
  const styles =
    tone === 'error'
      ? 'border-[var(--tb-danger)] bg-[var(--tb-paper-soft)] text-[var(--tb-danger)]'
      : tone === 'info'
        ? 'border-[var(--tb-accent)] bg-[var(--tb-paper-soft)] text-[var(--tb-ink)]'
        : 'border-[var(--tb-border)] bg-[var(--tb-warn-bg)] text-[var(--tb-warn-ink)]';
  return (
    <div role={tone === 'error' ? 'alert' : 'note'} className={`flex items-start gap-3 p-4 rounded-xl border-2 ${styles}`}>
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-base leading-snug">{children}</div>
    </div>
  );
};

export const PencilProgress: React.FC<{
  progress: number;
  label: string;
  onCancel?: () => void;
}> = ({ progress, label, onCancel }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold">{label}</span>
        <span className="tabular-nums font-bold">{clamped}%</span>
      </div>
      <div className="pencil-track" aria-label={`Progress ${clamped} percent`}>
        <div className="pencil-fill" style={{ width: `${clamped}%` }} />
      </div>
      {onCancel && (
        <button type="button" onClick={onCancel} className="sketch-btn">
          <X className="w-5 h-5" aria-hidden="true" />
          Cancel
        </button>
      )}
    </div>
  );
};

export const SuccessBanner: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="status"
    className="flex items-center gap-3 p-4 rounded-xl border-2 border-[var(--tb-success)] bg-[var(--tb-paper-soft)] text-[var(--tb-success)] font-bold animate-tick-pop"
  >
    <span className="w-8 h-8 rounded-full border-2 border-[var(--tb-success)] flex items-center justify-center shrink-0">
      <Check className="w-5 h-5" aria-hidden="true" />
    </span>
    <span>{message}</span>
  </div>
);

export const DropZone: React.FC<{
  accept?: string;
  multiple?: boolean;
  label: string;
  hint?: string;
  onFiles: (files: File[]) => void;
}> = ({ accept, multiple = false, label, hint, onFiles }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [uploadState, setUploadState] = useState<{ progress: number; label: string } | null>(null);
  const [uploadError, setUploadError] = useState('');

  const resolvedAccept = ensureImageAccept(accept);
  const acceptsImages = (accept ?? '').toLowerCase().includes('image/');

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const rawFiles = Array.from(list);
    cancelRef.current = false;
    setUploadError('');
    setUploadState({ progress: 5, label: `Loading ${rawFiles.length > 1 ? `${rawFiles.length} files` : rawFiles[0].name}...` });

    const ready: File[] = [];
    try {
      for (let i = 0; i < rawFiles.length; i++) {
        if (cancelRef.current) {
          setUploadState(null);
          return;
        }
        const f = rawFiles[i];
        const base = (i / rawFiles.length) * 100;
        const slice = 100 / rawFiles.length;

        if (acceptsImages && isHeicFile(f)) {
          setUploadState({ progress: Math.round(base + slice * 0.25), label: `Converting iPhone photo (${f.name})...` });
          const converted = await normalizeImageFile(f);
          if (cancelRef.current) {
            setUploadState(null);
            return;
          }
          ready.push(converted);
          setUploadState({ progress: Math.round(base + slice), label: `Ready: ${f.name}` });
        } else {
          await readFileAsArrayBuffer(f, (pct) => {
            if (!cancelRef.current) {
              setUploadState({
                progress: Math.round(base + (pct / 100) * slice),
                label: `Loading ${f.name}...`,
              });
            }
          });
          if (cancelRef.current) {
            setUploadState(null);
            return;
          }
          ready.push(f);
        }
      }
      setUploadState({ progress: 100, label: 'Loaded!' });
      await new Promise((r) => setTimeout(r, 140));
      setUploadState(null);
      onFiles(ready);
    } catch (e) {
      setUploadState(null);
      setUploadError(e instanceof Error ? e.message : 'Could not load that file.');
    }
  };

  return (
    <div className="space-y-3">
      <div
        data-drag={dragging ? 'true' : 'false'}
        className="sketch-dropzone p-6 text-center space-y-3"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
      >
        <Upload className="w-9 h-9 mx-auto text-[var(--tb-accent)]" aria-hidden="true" />
        <p className="font-bold text-lg m-0">{label}</p>
        {hint && <p className="text-[var(--tb-ink-muted)] text-base m-0">{hint}</p>}
        <input
          ref={inputRef}
          type="file"
          accept={resolvedAccept}
          multiple={multiple}
          className="sr-only"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="pt-1">
          <button
            type="button"
            disabled={uploadState !== null}
            onClick={() => inputRef.current?.click()}
            className="sketch-btn sketch-btn-primary"
          >
            {multiple ? 'Choose files' : 'Choose file'}
          </button>
        </div>
      </div>
      {uploadState && (
        <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
          <PencilProgress
            progress={uploadState.progress}
            label={uploadState.label}
            onCancel={() => {
              cancelRef.current = true;
              setUploadState(null);
            }}
          />
        </div>
      )}
      {uploadError && <NoticeBox tone="error">{uploadError}</NoticeBox>}
    </div>
  );
};

export const FileSummaryList: React.FC<{
  files: File[];
  onRemove?: (index: number) => void;
}> = ({ files, onRemove }) => {
  if (files.length === 0) return null;
  const hasLarge = files.some(isLargeFile);
  return (
    <div className="mt-4 space-y-2">
      {hasLarge && (
        <NoticeBox tone="warn">
          One or more files are over 25 MB. Working on big files in the browser may take a little longer or use more memory.
        </NoticeBox>
      )}
      <ul className="space-y-2 list-none p-0 m-0">
        {files.map((file, i) => (
          <li
            key={`${file.name}-${file.size}-${i}`}
            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--tb-border)] bg-[var(--tb-paper-soft)]"
          >
            <div className="min-w-0">
              <p className="font-bold truncate m-0">{file.name}</p>
              <p className="text-sm text-[var(--tb-ink-muted)] tabular-nums m-0">{formatBytes(file.size)}</p>
            </div>
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(i)}
                className="sketch-btn px-3"
                aria-label={`Remove ${file.name}`}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export const ToolLayout: React.FC<{
  title: string;
  summary?: string;
  qualityWarning?: string;
  children: React.ReactNode;
}> = ({ title, summary, qualityWarning, children }) => (
  <div className="space-y-5">
    <div className="space-y-1.5">
      <h1 className="text-4xl sm:text-5xl font-bold m-0 leading-tight">{title}</h1>
      {summary && <p className="m-0 text-base text-[var(--tb-ink-muted)]">{summary}</p>}
      <PrivacyLine />
      {qualityWarning && (
        <div className="pt-1">
          <NoticeBox tone="warn">{qualityWarning}</NoticeBox>
        </div>
      )}
    </div>
    <div className="space-y-5">{children}</div>
  </div>
);
