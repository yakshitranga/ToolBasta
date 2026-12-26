import React, { useEffect, useRef, useState } from 'react';
import { createWorker, Worker as TesseractWorker } from 'tesseract.js';
import { Copy, Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadText, normalizeImageFile } from '../../utils/fileHelpers';

export default function SmartOcr() {
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState<'eng' | 'hin' | 'eng+hin'>('eng');
  const [progress, setProgress] = useState<number | null>(null);
  const [statusText, setStatusText] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const workerRef = useRef<TesseractWorker | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      workerRef.current?.terminate().catch(() => {});
      workerRef.current = null;
    };
  }, []);

  const cancel = async () => {
    cancelledRef.current = true;
    const w = workerRef.current;
    workerRef.current = null;
    if (w) {
      await w.terminate().catch(() => {});
    }
    setProgress(null);
    setStatusText('');
  };

  const run = async () => {
    if (!file) return;
    cancelledRef.current = false;
    setError('');
    setOutput('');
    setProgress(5);
    setStatusText('Preparing image...');
    try {
      const readyFile = await normalizeImageFile(file);
      if (cancelledRef.current) return;

      const origin = window.location.origin;
      setStatusText('Starting local OCR engine...');
      const worker = await createWorker(lang, 1, {
        workerPath: `${origin}/tesseract/worker.min.js`,
        corePath: `${origin}/tesseract/tesseract-core-lstm.wasm.js`,
        workerBlobURL: false,
        logger: (m) => {
          if (cancelledRef.current) return;
          if (typeof m.progress === 'number') setProgress(Math.max(5, Math.round(m.progress * 100)));
          if (m.status) setStatusText(m.status);
        },
      });
      if (cancelledRef.current) {
        await worker.terminate().catch(() => {});
        return;
      }
      workerRef.current = worker;

      const res = await worker.recognize(readyFile);
      await worker.terminate().catch(() => {});
      workerRef.current = null;

      if (cancelledRef.current) return;
      const text = (res.data.text || '').trim();
      setOutput(text);
      if (!text) {
        setError('No readable text was found in this picture. Try a clearer, higher-contrast photo.');
      }
    } catch (e) {
      if (!cancelledRef.current) {
        const msg = e instanceof Error ? e.message : '';
        setError(
          msg && !msg.includes('undefined')
            ? `OCR could not finish: ${msg}. The language pack (~10–15 MB) needs internet once the first time, then stays cached offline.`
            : 'Could not read text from this image. Language data (~15 MB) needs internet once the first time, then stays cached offline.'
        );
      }
    } finally {
      if (workerRef.current) {
        await workerRef.current.terminate().catch(() => {});
        workerRef.current = null;
      }
      setProgress(null);
      setStatusText('');
    }
  };

  return (
    <ToolLayout title="OCR — Text from Picture" summary="Copy printed words out of screenshots, photos (including iPhone HEIC), or scanned pages right inside your browser.">
      <NoticeBox tone="info">
        <strong>Runs locally:</strong> The OCR engine is bundled with ToolBasta. English language data (~<strong>15 MB</strong>) or Hindi (~<strong>10 MB</strong>) downloads once inside your browser on first use and stays cached offline. Your picture never leaves your device.
      </NoticeBox>

      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a clear photo of printed text (JPG, PNG, WEBP, HEIC)" onFiles={(fs) => { setFile(fs[0] ?? null); setOutput(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setOutput(''); setError(''); }} />}
      </StepSection>

      <StepSection step={2} title="Pick language">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setLang('eng')} className={`sketch-btn ${lang === 'eng' ? 'sketch-btn-primary' : ''}`}>English (~15 MB once)</button>
          <button type="button" onClick={() => setLang('hin')} className={`sketch-btn ${lang === 'hin' ? 'sketch-btn-primary' : ''}`}>Hindi (~10 MB once)</button>
          <button type="button" onClick={() => setLang('eng+hin')} className={`sketch-btn ${lang === 'eng+hin' ? 'sketch-btn-primary' : ''}`}>English + Hindi</button>
        </div>
      </StepSection>

      <StepSection step={3} title="Extract text">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label={statusText || 'Reading words...'} onCancel={cancel} /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">Extract text</button>
        {output && (
          <div className="mt-4 space-y-3">
            <textarea readOnly rows={7} value={output} className="sketch-input" aria-label="Recognized text" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadText(output, 'ocr-text.txt')}>
                <Download className="w-5 h-5" aria-hidden="true" /> Download .txt
              </button>
              <button type="button" className="sketch-btn" onClick={async () => { await navigator.clipboard.writeText(output); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
                <Copy className="w-5 h-5" aria-hidden="true" /> Copy text
              </button>
            </div>
            {copied && <SuccessBanner message="Copied text!" />}
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
