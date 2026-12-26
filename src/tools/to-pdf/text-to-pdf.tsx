import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, readFileAsText } from '../../utils/fileHelpers';
import { createPdfFromTextLines } from '../../utils/pdfTextWriter';

export default function TextToPdf() {
  const [title, setTitle] = useState('My Notes');
  const [text, setText] = useState('');
  const [fontSize, setFontSize] = useState(11);
  const [done, setDone] = useState('');

  const run = async () => {
    if (!text.trim()) return;
    const bytes = await createPdfFromTextLines(text, { title: title.trim() || undefined, fontSize });
    downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${title.trim() || 'notes'}.pdf`);
    setDone('PDF created and downloaded.');
  };

  return (
    <ToolLayout title="Text to PDF" summary="Turn typed notes or a .txt file into a clean printable A4 PDF.">
      <StepSection step={1} title="Add text or .txt file">
        <div className="space-y-3">
          <DropZone accept=".txt,text/plain" label="Optionally drop a .txt file" onFiles={async (fs) => { if (fs[0]) setText(await readFileAsText(fs[0])); }} />
          <label className="block font-bold">Title (optional)<input value={title} onChange={(e) => setTitle(e.target.value)} className="sketch-input mt-1" /></label>
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write or paste your text..." className="sketch-input" aria-label="Text content" />
        </div>
      </StepSection>

      <StepSection step={2} title="Pick font size">
        <label className="block font-bold max-w-xs">Font size: {fontSize} pt<input type="range" min={9} max={18} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
      </StepSection>

      <StepSection step={3} title="Download PDF">
        <button type="button" onClick={run} disabled={!text.trim()} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Download PDF
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
