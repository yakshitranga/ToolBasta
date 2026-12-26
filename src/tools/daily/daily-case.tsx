import React, { useState } from 'react';
import { Copy } from 'lucide-react';
import { StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { convertCase } from '../../utils/calculators';

const MODES = [
  { id: 'upper', label: 'UPPERCASE' },
  { id: 'lower', label: 'lowercase' },
  { id: 'title', label: 'Title Case' },
  { id: 'sentence', label: 'Sentence case' },
  { id: 'camel', label: 'camelCase' },
  { id: 'snake', label: 'snake_case' },
  { id: 'kebab', label: 'kebab-case' },
  { id: 'invert', label: 'iNVERT cASE' },
] as const;

export default function DailyCase() {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('title');
  const [copied, setCopied] = useState(false);

  const output = convertCase(text, mode);

  const copy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ToolLayout title="Case Converter" summary="Change text to UPPERCASE, lowercase, Title Case, and more in one click.">
      <StepSection step={1} title="Add text">
        <label htmlFor="case-in" className="block font-bold mb-2">
          Your text
        </label>
        <textarea id="case-in" rows={5} value={text} onChange={(e) => setText(e.target.value)} className="sketch-input" placeholder="Paste your text here..." />
      </StepSection>

      <StepSection step={2} title="Pick style">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`sketch-btn ${mode === m.id ? 'sketch-btn-primary' : ''}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </StepSection>

      <StepSection step={3} title="Get result">
        <div className="space-y-3">
          <textarea readOnly rows={5} value={output} className="sketch-input" aria-label="Converted text" />
          <button type="button" onClick={copy} disabled={!output} className="sketch-btn sketch-btn-primary">
            <Copy className="w-5 h-5" aria-hidden="true" />
            Copy result
          </button>
          {copied && <SuccessBanner message="Copied converted text." />}
        </div>
      </StepSection>
    </ToolLayout>
  );
}
