import React, { useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, formatBytes, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function OfficeCompress() {
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState(60);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const run = async () => {
    if (!file) return;
    setError('');
    setDone('');
    setProgress(10);
    try {
      const zip = await JSZip.loadAsync(await readFileAsArrayBuffer(file));
      const mediaKeys = Object.keys(zip.files).filter((k) => /\/media\/.+\.(jpe?g|png)$/i.test(k));
      for (let i = 0; i < mediaKeys.length; i++) {
        const key = mediaKeys[i];
        const isPng = key.toLowerCase().endsWith('.png');
        const origBlob = await zip.files[key].async('blob');
        const url = URL.createObjectURL(origBlob);
        const img = new Image();
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej();
          img.src = url;
        });
        URL.revokeObjectURL(url);
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0, c.width, c.height);
        const nextBlob = await canvasToBlob(c, isPng ? 'image/png' : 'image/jpeg', quality / 100);
        if (nextBlob.size < origBlob.size) {
          zip.file(key, await nextBlob.arrayBuffer());
        }
        setProgress(Math.round(10 + ((i + 1) / Math.max(1, mediaKeys.length)) * 70));
      }
      const out = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 } });
      const ext = file.name.toLowerCase().endsWith('.pptx') ? 'pptx' : 'docx';
      downloadBlob(out, `${stripExtension(file.name)}-smaller.${ext}`);
      setDone(`Done! New size: ${formatBytes(out.size)} (was ${formatBytes(file.size)}). Recompressed ${mediaKeys.length} embedded picture(s).`);
    } catch {
      setError('Could not compress that Office file. Make sure it is a .docx or .pptx file.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout
      title="Compress Word & PPT"
      summary="Shrink big .docx and .pptx files by gently compressing their embedded photos and re-packing the document."
      qualityWarning="Embedded pictures are scaled down up to 1280 px if larger; text and layout stay untouched."
    >
      <StepSection step={1} title="Add Word or PPT file">
        <DropZone accept=".docx,.pptx" label="Drop a .docx or .pptx file here" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => setFile(null)} />}
      </StepSection>

      <StepSection step={2} title="Photo quality">
        <label className="block font-bold max-w-md">JPG quality: {quality}%<input type="range" min={30} max={90} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
      </StepSection>

      <StepSection step={3} title="Download smaller file">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Shrinking embedded images..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Compress & Download
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
