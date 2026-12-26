import React, { useState } from 'react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';

export default function DailyPercentage() {
  const [a1, setA1] = useState('15');
  const [b1, setB1] = useState('200');
  const [a2, setA2] = useState('45');
  const [b2, setB2] = useState('180');
  const [a3, setA3] = useState('100');
  const [b3, setB3] = useState('125');

  const r1 = (Number(a1) / 100) * Number(b1);
  const r2 = Number(b2) !== 0 ? (Number(a2) / Number(b2)) * 100 : 0;
  const r3 = Number(a3) !== 0 ? ((Number(b3) - Number(a3)) / Number(a3)) * 100 : 0;

  return (
    <ToolLayout title="Percentage Calculator" summary="Three quick everyday percentage checks on one page.">
      <StepSection step={1} title="What is X% of Y?">
        <div className="flex flex-wrap items-center gap-3">
          <span>What is</span>
          <input aria-label="Percent value" type="number" value={a1} onChange={(e) => setA1(e.target.value)} className="sketch-input w-28 tabular-nums" />
          <span>% of</span>
          <input aria-label="Total value" type="number" value={b1} onChange={(e) => setB1(e.target.value)} className="sketch-input w-32 tabular-nums" />
          <span className="font-sketch text-3xl font-bold tabular-nums">= {Number.isFinite(r1) ? r1.toFixed(2) : '—'}</span>
        </div>
      </StepSection>

      <StepSection step={2} title="X is what percent of Y?">
        <div className="flex flex-wrap items-center gap-3">
          <input aria-label="Part value" type="number" value={a2} onChange={(e) => setA2(e.target.value)} className="sketch-input w-28 tabular-nums" />
          <span>is what % of</span>
          <input aria-label="Whole value" type="number" value={b2} onChange={(e) => setB2(e.target.value)} className="sketch-input w-32 tabular-nums" />
          <span className="font-sketch text-3xl font-bold tabular-nums">= {Number.isFinite(r2) ? r2.toFixed(2) : '—'}%</span>
        </div>
      </StepSection>

      <StepSection step={3} title="Percentage change">
        <div className="flex flex-wrap items-center gap-3">
          <span>From</span>
          <input aria-label="Start value" type="number" value={a3} onChange={(e) => setA3(e.target.value)} className="sketch-input w-28 tabular-nums" />
          <span>to</span>
          <input aria-label="End value" type="number" value={b3} onChange={(e) => setB3(e.target.value)} className="sketch-input w-32 tabular-nums" />
          <span className="font-sketch text-3xl font-bold tabular-nums">
            = {r3 >= 0 ? '+' : ''}
            {Number.isFinite(r3) ? r3.toFixed(2) : '—'}%
          </span>
        </div>
      </StepSection>
    </ToolLayout>
  );
}
