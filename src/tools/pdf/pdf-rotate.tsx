import React, { useState } from 'react';
import { degrees, PDFDocument } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { usePdfThumbnails } from '../../components/PdfPagePreviews';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function PdfRotate() {
  const [file, setFile] = useState<File | null>(null);
  const [angle, setAngle] = useState(90);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const { thumbs, pageCount, progress, error: previewError } = usePdfThumbnails(file);

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    try {
      const doc = await PDFDocument.load(await readFileAsArrayBuffer(file));
      doc.getPages().forEach((page) => {
        const cur = page.getRotation().angle;
        page.setRotation(degrees((cur + angle) % 360));
      });
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-rotated.pdf`);
      setDone(`Rotated all ${doc.getPageCount()} pages by ${angle}°.`);
    } catch {
      setError('Could not open that PDF.');
    }
  };

  return (
    <ToolLayout title="Rotate PDF" summary="Turn upside-down or sideways PDF pages upright.">
      <StepSection step={1} title="Add PDF">
        <DropZone accept="application/pdf,.pdf" label="Drop a PDF to rotate" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setDone(''); }} />}
        {previewError && <div className="mt-3"><NoticeBox tone="info">{previewError}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Pick turn angle & preview">
        <div className="flex flex-wrap gap-2 mb-4">
          {[90, 180, 270].map((a) => (
            <button key={a} type="button" onClick={() => setAngle(a)} className={`sketch-btn ${angle === a ? 'sketch-btn-primary' : ''}`}>{a}° clockwise</button>
          ))}
        </div>

        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label="Creating page previews..." />
          </div>
        )}

        {thumbs.length > 0 ? (
          <div>
            <div className="text-xs font-bold text-[var(--tb-ink-muted)] mb-2 tabular-nums">
              Live preview rotated {angle}° clockwise ({pageCount} {pageCount === 1 ? 'page' : 'pages'}
              {thumbs.length < pageCount ? `, showing first ${thumbs.length}` : ''})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {thumbs.map((t) => (
                <div
                  key={t.pageNum}
                  className="rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] p-2 flex flex-col items-center"
                >
                  <div className="w-full aspect-square bg-white rounded-lg border border-[var(--tb-border)]/25 flex items-center justify-center overflow-hidden p-1.5">
                    <img
                      src={t.url}
                      alt={`Page ${t.pageNum} rotated ${angle} degrees`}
                      style={{ transform: `rotate(${angle}deg)` }}
                      className="max-w-full max-h-full object-contain transition-transform duration-200"
                    />
                  </div>
                  <span className="mt-1.5 text-sm font-bold tabular-nums">Page {t.pageNum}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Add a PDF above to preview how every page will turn.</p>
        )}
      </StepSection>

      <StepSection step={3} title="Save rotated PDF">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Rotate & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
