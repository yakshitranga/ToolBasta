import React, { useState } from 'react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';

export default function DailyCurrency() {
  const [amount, setAmount] = useState('100');
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('INR');
  const [rate, setRate] = useState('84.50');

  const nAmount = Number(amount);
  const nRate = Number(rate);
  const valid = Number.isFinite(nAmount) && Number.isFinite(nRate) && nRate > 0;
  const converted = valid ? nAmount * nRate : 0;

  return (
    <ToolLayout
      title="Currency Converter"
      summary="Convert money offline using the exchange rate you type. ToolBasta never fetches live rates from the internet."
    >
      <StepSection step={1} title="Add amount">
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cur-amt" className="block font-bold mb-2">
              Amount
            </label>
            <input id="cur-amt" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="sketch-input tabular-nums" />
          </div>
          <div>
            <label htmlFor="cur-from" className="block font-bold mb-2">
              From currency
            </label>
            <input id="cur-from" value={fromCode} onChange={(e) => setFromCode(e.target.value.toUpperCase())} className="sketch-input" maxLength={6} />
          </div>
          <div>
            <label htmlFor="cur-to" className="block font-bold mb-2">
              To currency
            </label>
            <input id="cur-to" value={toCode} onChange={(e) => setToCode(e.target.value.toUpperCase())} className="sketch-input" maxLength={6} />
          </div>
        </div>
      </StepSection>

      <StepSection step={2} title="Type your rate">
        <label htmlFor="cur-rate" className="block font-bold mb-2">
          1 {fromCode || 'FROM'} equals how many {toCode || 'TO'}?
        </label>
        <input id="cur-rate" type="number" min="0" step="any" value={rate} onChange={(e) => setRate(e.target.value)} className="sketch-input tabular-nums max-w-xs" />
      </StepSection>

      <StepSection step={3} title="Converted amount">
        <p className="text-4xl font-sketch font-bold tabular-nums m-0">
          {valid ? `${converted.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${toCode}` : 'Enter a valid amount and rate'}
        </p>
      </StepSection>
    </ToolLayout>
  );
}
