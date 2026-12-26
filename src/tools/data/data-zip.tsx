import React, { useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes, readFileAsArrayBuffer } from '../../utils/fileHelpers';

interface ZipItem {
  name: string;
  size: number;
  entry: JSZip.JSZipObject;
}

export default function DataZip() {
  const [mode, setMode] = useState<'zip' | 'unzip'>('zip');
  const [files, setFiles] = useState<File[]>([]);
  const [zipName, setZipName] = useState('my-files');
  const [entries, setEntries] = useState<ZipItem[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const createZip = async () => {
    if (files.length === 0) return;
    setError('');
    setDone('');
    setProgress(5);
    try {
      const zip = new JSZip();
      for (const f of files) {
        zip.file(f.name, await readFileAsArrayBuffer(f));
      }
      const blob = await zip.generateAsync({ type: 'blob' }, (meta) => setProgress(meta.percent));
      downloadBlob(blob, `${zipName || 'my-files'}.zip`);
      setDone(`Created ${zipName || 'my-files'}.zip (${formatBytes(blob.size)}).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create ZIP file.');
    } finally {
      setProgress(null);
    }
  };

  const openZip = async (picked: File[]) => {
    const file = picked[0];
    if (!file) return;
    setError('');
    setDone('');
    setEntries([]);
    try {
      const zip = await JSZip.loadAsync(await readFileAsArrayBuffer(file));
      const list: ZipItem[] = [];
      zip.forEach((relativePath, entry) => {
        if (!entry.dir) {
          const raw = entry as unknown as { _data?: { uncompressedSize?: number } };
          list.push({ name: relativePath, size: raw._data?.uncompressedSize ?? 0, entry });
        }
      });
      setEntries(list);
      setDone(`Opened ${file.name} with ${list.length} files.`);
    } catch {
      setError('Could not open that ZIP file. It may be damaged or password-protected.');
    }
  };

  return (
    <ToolLayout title="ZIP & Unzip" summary="Bundle multiple files into one ZIP archive, or pull files out of a ZIP.">
      <StepSection step={1} title="Pick mode">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setMode('zip'); setError(''); setDone(''); }} className={`sketch-btn ${mode === 'zip' ? 'sketch-btn-primary' : ''}`}>Make a ZIP</button>
          <button type="button" onClick={() => { setMode('unzip'); setError(''); setDone(''); }} className={`sketch-btn ${mode === 'unzip' ? 'sketch-btn-primary' : ''}`}>Open a ZIP</button>
        </div>
      </StepSection>

      <StepSection step={2} title={mode === 'zip' ? 'Add files to zip' : 'Add ZIP file'}>
        {mode === 'zip' ? (
          <>
            <DropZone multiple label="Drop files to pack together" onFiles={(picked) => setFiles((prev) => [...prev, ...picked])} />
            <FileSummaryList files={files} onRemove={(idx) => setFiles((prev) => prev.filter((_, i) => i !== idx))} />
            <label htmlFor="zip-name" className="block font-bold mt-4 mb-1">ZIP file name</label>
            <input id="zip-name" value={zipName} onChange={(e) => setZipName(e.target.value)} className="sketch-input max-w-xs" />
          </>
        ) : (
          <DropZone accept=".zip,application/zip" label="Drop a .zip file to see inside" onFiles={openZip} />
        )}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={3} title="Get result">
        {progress !== null && <PencilProgress progress={progress} label="Packing ZIP..." />}
        {mode === 'zip' ? (
          <button type="button" onClick={createZip} disabled={files.length === 0 || progress !== null} className="sketch-btn sketch-btn-primary">
            <Download className="w-5 h-5" aria-hidden="true" />
            Download ZIP ({files.length} files)
          </button>
        ) : entries.length > 0 ? (
          <ul className="space-y-2 list-none p-0 m-0">
            {entries.map((item) => (
              <li key={item.name} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
                <div className="min-w-0">
                  <p className="font-bold truncate m-0">{item.name}</p>
                  {item.size > 0 && <p className="text-sm text-[var(--tb-ink-muted)] tabular-nums m-0">{formatBytes(item.size)}</p>}
                </div>
                <button
                  type="button"
                  className="sketch-btn"
                  onClick={async () => {
                    const blob = await item.entry.async('blob');
                    const base = item.name.split('/').pop() || 'file';
                    downloadBlob(blob, base);
                  }}
                >
                  <Download className="w-5 h-5" aria-hidden="true" />
                  Save
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Files inside your ZIP will appear here.</p>
        )}
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
