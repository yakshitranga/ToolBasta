import React, { useMemo, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { DropZone, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadText, readFileAsText } from '../../utils/fileHelpers';
import { summarizeText } from '../../utils/smartUtils';

export default function SmartSummarize() {
  const [text, setText] = useState('');
  const [sentences, setSentences] = useState(3);
  const [copied, setCopied] = useState(false);

  const summary = useMemo(() => (text.trim() ? summarizeText(text, sentences) : ''), [text, sentences]);
  const origWords = useMemo(() => (text.trim() ? text.trim().split(/\s+/).length : 0), [text]);
  const sumWords = useMemo(() => (summary.trim() ? summary.trim().split(/\s+/).length : 0), [summary]);

  return (
    <ToolLayout title="Summarize Text" summary="Pull out the most important sentences from a long article or note — instant and 100% offline.">
      <StepSection step={1} title="Paste text or add a .txt file">
        <DropZone accept=".txt,.md,text/plain,text/markdown" label="Optional: drop a .txt or .md note" onFiles={async (fs) => { if (fs[0]) setText(await readFileAsText(fs[0])); }} />
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste an article, essay, or meeting notes..." className="sketch-input mt-3" aria-label="Text to summarize" />
      </StepSection>

      <StepSection step={2} title="Summary length">
        <label className="block font-bold max-w-xs">Key sentences: {sentences}<input type="range" min={1} max={7} value={sentences} onChange={(e) => setSentences(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
      </StepSection>

      <StepSection step={3} title="Short summary">
        {summary ? (
          <div className="space-y-3">
            <p className="m-0 text-sm font-bold text-[var(--tb-ink-muted)] tabular-nums">
              Shortened from {origWords} words to {sumWords} words.
            </p>
            <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">{summary}</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="sketch-btn sketch-btn-primary" onClick={async () => { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
                <Copy className="w-5 h-5" aria-hidden="true" /> Copy summary
              </button>
              <button type="button" className="sketch-btn" onClick={() => downloadText(summary, 'summary.txt')}>
                <Download className="w-5 h-5" aria-hidden="true" /> Download .txt
              </button>
            </div>
            {copied && <SuccessBanner message="Summary copied!" />}
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Your short summary will appear here as soon as you paste text.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
