import React, { useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { ArrowDown, ArrowUp, Download, FileText, Trash2 } from 'lucide-react';
import { renderPdfFirstPageThumb } from '../../components/PdfPagePreviews';
import { DropZone, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes, readFileAsArrayBuffer } from '../../utils/fileHelpers';

interface MergeItem {
  id: string;
  file: File;
  thumbUrl: string;
  pageCount: number | null;
}

let mergeSeq = 0;

export default function PdfMerge() {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const cancelRef = useRef(false);

  const addFiles = async (fs: File[]) => {
    setError('');
    setDone('');
    const newItems: MergeItem[] = fs.map((file) => ({
      id: `m-${++mergeSeq}`,
      file,
      thumbUrl: '',
      pageCount: null,
    }));
    setItems((prev) => [...prev, ...newItems]);

    for (const item of newItems) {
      try {
        const info = await renderPdfFirstPageThumb(item.file);
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id ? { ...x, thumbUrl: info.thumbUrl, pageCount: info.pageCount } : x
          )
        );
      } catch {
        // Keep item in list; merge step surfaces any password/corrupt PDF error clearly
      }
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const merge = async () => {
    if (items.length < 2) return;
    cancelRef.current = false;
    setError('');
    setDone('');
    setProgress(5);
    try {
      const merged = await PDFDocument.create();
      for (let i = 0; i < items.length; i++) {
        if (cancelRef.current) {
          setProgress(null);
          return;
        }
        const buf = await readFileAsArrayBuffer(items[i].file);
        const src = await PDFDocument.load(buf);
        const pages = await merged.copyPages(src, src.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
        setProgress(Math.round(((i + 1) / items.length) * 90));
      }
      const outBytes = await merged.save();
      const blob = new Blob([outBytes.slice()], { type: 'application/pdf' });
      downloadBlob(blob, 'merged.pdf');
      setDone(`Merged ${items.length} PDFs (${merged.getPageCount()} pages, ${formatBytes(blob.size)}).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'One of the PDFs could not be read (it may be password-protected).');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Merge PDF" summary="Join two or more PDF files into one single PDF in the order you want, with cover previews.">
      <StepSection step={1} title="Add PDF files">
        <DropZone multiple accept="application/pdf,.pdf" label="Drop 2 or more PDF files here" onFiles={addFiles} />
      </StepSection>

      <StepSection step={2} title="Put them in order">
        {items.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Your chosen PDFs will appear here with previews so you can reorder them.</p>
        ) : (
          <ul className="space-y-2.5 list-none p-0 m-0">
            {items.map((item, i) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-[54px] h-[72px] shrink-0 rounded-lg border border-[var(--tb-border)]/40 bg-white overflow-hidden flex items-center justify-center">
                    {item.thumbUrl ? (
                      <img
                        src={item.thumbUrl}
                        alt={`First page preview of ${item.file.name}`}
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <FileText className="w-5 h-5 text-[var(--tb-ink-muted)]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold truncate m-0">
                      {i + 1}. {item.file.name}
                    </p>
                    <p className="text-sm text-[var(--tb-ink-muted)] tabular-nums m-0">
                      {formatBytes(item.file.size)}
                      {item.pageCount !== null
                        ? ` · ${item.pageCount} ${item.pageCount === 1 ? 'page' : 'pages'}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    className="sketch-btn min-h-[42px] min-w-[42px] px-2.5"
                    aria-label={`Move ${item.file.name} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="sketch-btn min-h-[42px] min-w-[42px] px-2.5"
                    aria-label={`Move ${item.file.name} down`}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="sketch-btn min-h-[42px] min-w-[42px] px-2.5 text-[var(--tb-danger)]"
                    aria-label={`Remove ${item.file.name}`}
                    onClick={() => setItems((p) => p.filter((x) => x.id !== item.id))}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </StepSection>

      <StepSection step={3} title="Get merged PDF">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label="Joining PDFs..." onCancel={() => { cancelRef.current = true; }} />
          </div>
        )}
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <button type="button" onClick={merge} disabled={items.length < 2 || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Merge & Download PDF
        </button>
        {done && (
          <div className="mt-3">
            <SuccessBanner message={done} />
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
