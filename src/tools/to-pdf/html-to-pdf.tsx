import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, readFileAsText } from '../../utils/fileHelpers';
import { renderElementPagesToPdf } from '../../utils/htmlToPdfHelper';

export default function HtmlToPdf() {
  const [html, setHtml] = useState('<h1>Hello</h1><p>Your styled HTML renders into a PDF preserving layout and colours.</p>');
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState('');

  const run = async () => {
    if (!html.trim()) return;
    setProgress(10);
    setDone('');
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-10000px';
    host.style.top = '0';
    host.style.width = '794px';
    host.style.padding = '40px';
    host.style.background = '#ffffff';
    host.style.color = '#111827';
    host.style.fontFamily = 'Arial, sans-serif';
    // Strip scripts safely via DOMParser before attaching
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    parsed.querySelectorAll('script,iframe,object,embed').forEach((n) => n.remove());
    parsed.head.querySelectorAll('style').forEach((s) => host.appendChild(document.importNode(s, true)));
    Array.from(parsed.body.childNodes).forEach((node) => host.appendChild(document.importNode(node, true)));
    document.body.appendChild(host);
    try {
      const bytes = await renderElementPagesToPdf(host, undefined, setProgress);
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), 'webpage.pdf');
      setDone('PDF downloaded with selectable text.');
    } finally {
      document.body.removeChild(host);
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="HTML to PDF" summary="Convert HTML keeping headings, lists, tables, and CSS styles.">
      <StepSection step={1} title="Add HTML">
        <DropZone accept=".html,.htm,text/html" label="Drop an .html file" onFiles={async (fs) => { if (fs[0]) setHtml(await readFileAsText(fs[0])); }} />
        <textarea rows={6} value={html} onChange={(e) => setHtml(e.target.value)} className="sketch-input font-mono text-base mt-3" aria-label="HTML code" />
      </StepSection>

      <StepSection step={2} title="Convert">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Rendering HTML..." /></div>}
        <button type="button" onClick={run} disabled={!html.trim() || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Convert to PDF
        </button>
      </StepSection>

      <StepSection step={3} title="Result">
        {done ? <SuccessBanner message={done} /> : <p className="m-0 text-[var(--tb-ink-muted)]">PDF downloads automatically.</p>}
      </StepSection>
    </ToolLayout>
  );
}
