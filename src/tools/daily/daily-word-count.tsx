import React, { useMemo, useState } from 'react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { countTextStats } from '../../utils/calculators';

export default function DailyWordCount() {
  const [text, setText] = useState('');
  const stats = useMemo(() => countTextStats(text), [text]);

  return (
    <ToolLayout title="Word Counter" summary="Count words, letters, sentences, paragraphs, and reading time as you type.">
      <StepSection step={1} title="Add text">
        <label htmlFor="wc-input" className="block font-bold mb-2">
          Paste or type your writing
        </label>
        <textarea
          id="wc-input"
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="sketch-input"
          placeholder="Start typing here..."
        />
      </StepSection>

      <StepSection step={2} title="Quick clear">
        <button type="button" onClick={() => setText('')} disabled={!text} className="sketch-btn">
          Clear text
        </button>
      </StepSection>

      <StepSection step={3} title="Your counts">
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 m-0">
          {[
            ['Words', stats.words],
            ['Characters', stats.characters],
            ['No spaces', stats.charactersNoSpaces],
            ['Sentences', stats.sentences],
            ['Paragraphs', stats.paragraphs],
            ['Read time (min)', stats.readingMinutes],
          ].map(([label, value]) => (
            <div key={label as string} className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
              <dt className="text-sm text-[var(--tb-ink-muted)] font-bold">{label}</dt>
              <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{value}</dd>
            </div>
          ))}
        </dl>
      </StepSection>
    </ToolLayout>
  );
}
