import React, { useState } from 'react';
import { marked } from 'marked';
import { Download } from 'lucide-react';
import { PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob } from '../../utils/fileHelpers';
import { renderElementPagesToPdf } from '../../utils/htmlToPdfHelper';

export default function MarkdownToPdf() {
  const [md, setMd] = useState('# Notes\n\nWrite **Markdown** with lists, tables, and headings.\n\n- Fast\n- Private');
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState('');

  const run = async () => {
    if (!md.trim()) return;
    setProgress(10);
    setDone('');
    const html = await marked.parse(md);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    parsed.querySelectorAll('script,iframe,object,embed').forEach((n) => n.remove());

    const host = document.createElement('div');
    host.className = 'tb-md-pdf';
    host.style.position = 'fixed';
    host.style.left = '-10000px';
    host.style.top = '0';
    host.style.width = '794px';
    host.style.padding = '48px';
    host.style.background = '#ffffff';
    host.style.color = '#111827';
    host.style.fontFamily = 'Arial, sans-serif';
    host.style.lineHeight = '1.6';
    const style = document.createElement('style');
    style.textContent = `
      .tb-md-pdf h1 { font-size: 28px; font-weight: 700; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin: 0 0 14px; }
      .tb-md-pdf h2 { font-size: 22px; font-weight: 700; margin: 20px 0 10px; }
      .tb-md-pdf h3 { font-size: 18px; font-weight: 700; margin: 16px 0 8px; }
      .tb-md-pdf p { margin: 0 0 12px; }
      .tb-md-pdf ul, .tb-md-pdf ol { padding-left: 24px; margin: 0 0 12px; }
      .tb-md-pdf pre { background: #f1f5f9; padding: 12px; border-radius: 6px; overflow: hidden; font-family: monospace; font-size: 13px; }
      .tb-md-pdf code { background: #f1f5f9; padding: 1px 4px; border-radius: 4px; font-family: monospace; font-size: 0.92em; }
      .tb-md-pdf table { width: 100%; border-collapse: collapse; margin: 12px 0; }
      .tb-md-pdf th, .tb-md-pdf td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
      .tb-md-pdf th { background: #f1f5f9; font-weight: 700; }
      .tb-md-pdf blockquote { border-left: 4px solid #cbd5e1; padding-left: 14px; color: #475569; margin: 12px 0; }
    `;
    host.appendChild(style);
    Array.from(parsed.body.childNodes).forEach((node) => host.appendChild(document.importNode(node, true)));
    document.body.appendChild(host);
    try {
      const bytes = await renderElementPagesToPdf(host, undefined, setProgress);
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), 'markdown.pdf');
      setDone('PDF downloaded with selectable text.');
    } finally {
      document.body.removeChild(host);
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Markdown to PDF" summary="Convert Markdown keeping headings, bold, lists, tables, and code blocks.">
      <StepSection step={1} title="Add Markdown">
        <textarea rows={7} value={md} onChange={(e) => setMd(e.target.value)} className="sketch-input font-mono text-base" aria-label="Markdown input" />
      </StepSection>

      <StepSection step={2} title="Convert">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Rendering Markdown..." /></div>}
        <button type="button" onClick={run} disabled={!md.trim() || progress !== null} className="sketch-btn sketch-btn-primary">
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
