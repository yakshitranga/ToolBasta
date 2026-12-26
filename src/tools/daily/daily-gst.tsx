import React, { useMemo, useState } from 'react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { calculateGst } from '../../utils/calculators';

const SLABS = [5, 12, 18, 28];

export default function DailyGst() {
  const [amount, setAmount] = useState('1000');
  const [rate, setRate] = useState(18);
  const [mode, setMode] = useState<'add' | 'remove'>('add');

  const res = useMemo(() => calculateGst(Number(amount), rate, mode), [amount, rate, mode]);
  const fmt = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <ToolLayout title="GST Calculator" summary="Add GST to a net price or pull GST out of a tax-inclusive bill.">
      <StepSection step={1} title="Enter amount">
        <label htmlFor="gst-amt" className="block font-bold mb-2">
          Amount
        </label>
        <input id="gst-amt" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="sketch-input tabular-nums max-w-sm" />
      </StepSection>

      <StepSection step={2} title="Pick GST rate and mode">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {SLABS.map((s) => (
              <button key={s} type="button" onClick={() => setRate(s)} className={`sketch-btn ${rate === s ? 'sketch-btn-primary' : ''}`}>
                {s}%
              </button>
            ))}
            <input
              type="number"
              min="0"
              max="100"
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
              aria-label="Custom GST rate percentage"
              className="sketch-input w-28 tabular-nums"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMode('add')} className={`sketch-btn ${mode === 'add' ? 'sketch-btn-primary' : ''}`}>
              Add GST
            </button>
            <button type="button" onClick={() => setMode('remove')} className={`sketch-btn ${mode === 'remove' ? 'sketch-btn-primary' : ''}`}>
              Remove GST
            </button>
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title="Breakdown">
        <dl className="grid sm:grid-cols-3 gap-4 m-0">
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
            <dt className="text-sm font-bold text-[var(--tb-ink-muted)]">Base Amount</dt>
            <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{fmt(res.baseAmount)}</dd>
          </div>
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
            <dt className="text-sm font-bold text-[var(--tb-ink-muted)]">GST ({rate}%)</dt>
            <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{fmt(res.gstAmount)}</dd>
          </div>
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
            <dt className="text-sm font-bold text-[var(--tb-ink-muted)]">Total</dt>
            <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{fmt(res.totalAmount)}</dd>
          </div>
        </dl>
        <p className="mt-3 mb-0 text-[var(--tb-ink-muted)] tabular-nums">
          CGST ({rate / 2}%): {fmt(res.halfGst)} · SGST ({rate / 2}%): {fmt(res.halfGst)}
        </p>
      </StepSection>
    </ToolLayout>
  );
}
