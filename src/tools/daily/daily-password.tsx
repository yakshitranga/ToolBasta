import React, { useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { generatePassword } from '../../utils/calculators';

export default function DailyPassword() {
  const [length, setLength] = useState(16);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [password, setPassword] = useState(() => generatePassword(16, { upper: true, lower: true, numbers: true, symbols: true }));
  const [copied, setCopied] = useState(false);

  const regen = () => {
    setPassword(generatePassword(length, { upper, lower, numbers, symbols }));
    setCopied(false);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const strength = length >= 16 && [upper, lower, numbers, symbols].filter(Boolean).length >= 3 ? 'Strong' : length >= 10 ? 'Good' : 'Short';

  return (
    <ToolLayout title="Password Generator" summary="Make a strong random password right on your device. Nothing is saved or sent anywhere.">
      <StepSection step={1} title="Pick length">
        <label htmlFor="pw-len" className="block font-bold mb-2">
          Length: <span className="tabular-nums">{length}</span> characters
        </label>
        <input id="pw-len" type="range" min={8} max={40} value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full min-h-[48px]" />
      </StepSection>

      <StepSection step={2} title="Choose characters">
        <div className="grid sm:grid-cols-2 gap-3">
          {[
            ['Uppercase (A-Z)', upper, setUpper],
            ['Lowercase (a-z)', lower, setLower],
            ['Numbers (2-9)', numbers, setNumbers],
            ['Symbols (!@#$)', symbols, setSymbols],
          ].map(([label, val, setter]) => (
            <label key={label as string} className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={val as boolean}
                onChange={(e) => (setter as React.Dispatch<React.SetStateAction<boolean>>)(e.target.checked)}
                className="w-5 h-5"
              />
              {label as string}
            </label>
          ))}
        </div>
      </StepSection>

      <StepSection step={3} title="Get password">
        <div className="space-y-4">
          <div className="p-4 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] font-mono text-xl break-all select-all">
            {password}
          </div>
          <p className="m-0 font-bold">
            Strength: <span>{strength}</span>
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={regen} className="sketch-btn sketch-btn-primary">
              <RefreshCw className="w-5 h-5" aria-hidden="true" />
              Make another
            </button>
            <button type="button" onClick={copy} className="sketch-btn">
              <Copy className="w-5 h-5" aria-hidden="true" />
              Copy password
            </button>
          </div>
          {copied && <SuccessBanner message="Password copied." />}
        </div>
      </StepSection>
    </ToolLayout>
  );
}
