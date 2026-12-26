import React, { useMemo, useState } from 'react';
import { CheckCheck, Copy, RotateCcw } from 'lucide-react';
import { StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { applyAllGrammarFixes, applyGrammarFix, checkGrammar } from '../../utils/smartUtils';

export default function SmartGrammar() {
  const [text, setText] = useState('i think teh quick  brown fox jumped over over the fence .');
  const [previous, setPrevious] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const issues = useMemo(() => (text.trim() ? checkGrammar(text) : []), [text]);

  const applyOne = (index: number) => {
    const issue = issues[index];
    if (!issue) return;
    setPrevious(text);
    setText(applyGrammarFix(text, issue));
  };

  const fixAll = () => {
    if (issues.length === 0) return;
    setPrevious(text);
    setText(applyAllGrammarFixes(text, issues));
  };

  return (
    <ToolLayout title="Grammar & Spelling Check" summary="Quick offline check for common typos, repeated words, spacing, punctuation, and capitalization.">
      <StepSection step={1} title="Paste text">
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="sketch-input" aria-label="Text to check" />
      </StepSection>

      <StepSection step={2} title="Instant actions">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={fixAll} disabled={issues.length === 0} className="sketch-btn sketch-btn-primary">
            <CheckCheck className="w-5 h-5" aria-hidden="true" /> Fix all ({issues.length})
          </button>
          <button type="button" onClick={() => { if (previous !== null) { setText(previous); setPrevious(null); } }} disabled={previous === null} className="sketch-btn">
            <RotateCcw className="w-5 h-5" aria-hidden="true" /> Undo last fix
          </button>
          <button type="button" disabled={!text} className="sketch-btn" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            <Copy className="w-5 h-5" aria-hidden="true" /> Copy text
          </button>
        </div>
        {copied && <div className="mt-3"><SuccessBanner message="Copied corrected text!" /></div>}
      </StepSection>

      <StepSection step={3} title={`Suggestions (${issues.length})`}>
        {issues.length === 0 ? (
          <SuccessBanner message="Looks clean! No common mistakes spotted." />
        ) : (
          <ul className="space-y-2 list-none p-0 m-0">
            {issues.map((it, idx) => (
              <li key={it.id} className="p-3 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold m-0">{it.message}</p>
                  <p className="m-0 text-sm text-[var(--tb-ink-muted)]">
                    Found: <code>{it.excerpt}</code> → Try: <strong>{it.suggestion}</strong>
                  </p>
                </div>
                <button type="button" onClick={() => applyOne(idx)} className="sketch-btn text-base">Apply fix</button>
              </li>
            ))}
          </ul>
        )}
      </StepSection>
    </ToolLayout>
  );
}
