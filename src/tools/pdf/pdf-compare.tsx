import React, { useState } from 'react';
import { DropZone, NoticeBox, StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { readFileAsArrayBuffer } from '../../utils/fileHelpers';
import { loadPdfJsDocument } from '../../utils/pdfjs';

async function extractText(file: File): Promise<string[]> {
  const doc = await loadPdfJsDocument(await readFileAsArrayBuffer(file));
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
  }
  return pages;
}

export default function PdfCompare() {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [diffs, setDiffs] = useState<Array<{ page: number; same: boolean; a: string; b: string }>>([]);
  const [error, setError] = useState('');

  const thumbsA = usePdfThumbnails(fileA);
  const thumbsB = usePdfThumbnails(fileB);

  const compare = async () => {
    if (!fileA || !fileB) return;
    setError('');
    try {
      const [pagesA, pagesB] = await Promise.all([extractText(fileA), extractText(fileB)]);
      const max = Math.max(pagesA.length, pagesB.length);
      const out = [];
      for (let i = 0; i < max; i++) {
        const a = pagesA[i] ?? '(missing page)';
        const b = pagesB[i] ?? '(missing page)';
        out.push({ page: i + 1, same: a === b, a, b });
      }
      setDiffs(out);
    } catch {
      setError('Could not read one of the PDFs.');
    }
  };

  return (
    <ToolLayout title="Compare Two PDFs" summary="Compare the text and pages of two PDF files side by side to spot what changed.">
      <StepSection step={1} title="Add both PDFs">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="min-w-0">
            <p className="font-bold mt-0 mb-2 truncate">First PDF {fileA ? `(${fileA.name})` : ''}</p>
            <DropZone accept="application/pdf,.pdf" label="Drop first PDF" onFiles={(fs) => { setFileA(fs[0] ?? null); setDiffs([]); }} />
            <PdfThumbStrip thumbs={thumbsA.thumbs} pageCount={thumbsA.pageCount} progress={thumbsA.progress} label="First PDF pages" />
          </div>
          <div className="min-w-0">
            <p className="font-bold mt-0 mb-2 truncate">Second PDF {fileB ? `(${fileB.name})` : ''}</p>
            <DropZone accept="application/pdf,.pdf" label="Drop second PDF" onFiles={(fs) => { setFileB(fs[0] ?? null); setDiffs([]); }} />
            <PdfThumbStrip thumbs={thumbsB.thumbs} pageCount={thumbsB.pageCount} progress={thumbsB.progress} label="Second PDF pages" />
          </div>
        </div>
      </StepSection>

      <StepSection step={2} title="Run comparison">
        <button type="button" onClick={compare} disabled={!fileA || !fileB} className="sketch-btn sketch-btn-primary">Compare PDFs</button>
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={3} title="Page-by-page differences">
        {diffs.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Results will appear here.</p>
        ) : (
          <div className="space-y-3">
            {diffs.map((d) => {
              const tA = thumbsA.thumbs.find((t) => t.pageNum === d.page);
              const tB = thumbsB.thumbs.find((t) => t.pageNum === d.page);
              return (
                <div key={d.page} className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
                  <p className="font-bold m-0 mb-2">Page {d.page}: {d.same ? 'Identical text' : 'Different text'}</p>
                  <div className="grid sm:grid-cols-2 gap-3 text-sm">
                    <div className="flex gap-3 items-start">
                      {tA ? (
                        <img src={tA.url} alt={`First PDF page ${d.page}`} className="w-16 h-auto shrink-0 rounded border border-[var(--tb-border)]/40 bg-white" />
                      ) : (
                        <div className="w-16 h-20 shrink-0 rounded border border-dashed border-[var(--tb-border)]/50 flex items-center justify-center text-xs text-[var(--tb-ink-muted)]">None</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <strong>First PDF:</strong>
                        {!d.same && <p className="m-0 mt-1 break-words max-h-32 overflow-y-auto">{d.a || '(blank)'}</p>}
                      </div>
                    </div>
                    <div className="flex gap-3 items-start">
                      {tB ? (
                        <img src={tB.url} alt={`Second PDF page ${d.page}`} className="w-16 h-auto shrink-0 rounded border border-[var(--tb-border)]/40 bg-white" />
                      ) : (
                        <div className="w-16 h-20 shrink-0 rounded border border-dashed border-[var(--tb-border)]/50 flex items-center justify-center text-xs text-[var(--tb-ink-muted)]">None</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <strong>Second PDF:</strong>
                        {!d.same && <p className="m-0 mt-1 break-words max-h-32 overflow-y-auto">{d.b || '(blank)'}</p>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
