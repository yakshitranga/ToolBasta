import React, { useMemo, useState } from 'react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { calculateEmi } from '../../utils/calculators';

export default function DailyEmi() {
  const [principal, setPrincipal] = useState('500000');
  const [rate, setRate] = useState('8.5');
  const [months, setMonths] = useState('60');

  const res = useMemo(() => calculateEmi(Number(principal), Number(rate), Number(months)), [principal, rate, months]);

  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 });

  return (
    <ToolLayout title="EMI Calculator" summary="Estimate monthly loan payment, total interest, and total amount paid.">
      <StepSection step={1} title="Loan amount">
        <label htmlFor="emi-p" className="block font-bold mb-2">
          Loan amount
        </label>
        <input id="emi-p" type="number" min="0" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="sketch-input tabular-nums max-w-sm" />
      </StepSection>

      <StepSection step={2} title="Interest and months">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="emi-r" className="block font-bold mb-2">
              Yearly interest rate (%)
            </label>
            <input id="emi-r" type="number" min="0" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="sketch-input tabular-nums" />
          </div>
          <div>
            <label htmlFor="emi-m" className="block font-bold mb-2">
              Length in months
            </label>
            <input id="emi-m" type="number" min="1" step="1" value={months} onChange={(e) => setMonths(e.target.value)} className="sketch-input tabular-nums" />
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title="Payment summary">
        <dl className="grid sm:grid-cols-3 gap-4 m-0">
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
            <dt className="text-sm font-bold text-[var(--tb-ink-muted)]">Monthly EMI</dt>
            <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{fmt(res.monthlyEmi)}</dd>
          </div>
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
            <dt className="text-sm font-bold text-[var(--tb-ink-muted)]">Total Interest</dt>
            <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{fmt(res.totalInterest)}</dd>
          </div>
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)]">
            <dt className="text-sm font-bold text-[var(--tb-ink-muted)]">Total Payment</dt>
            <dd className="text-3xl font-sketch font-bold tabular-nums m-0 mt-1">{fmt(res.totalPayment)}</dd>
          </div>
        </dl>
      </StepSection>
    </ToolLayout>
  );
}
