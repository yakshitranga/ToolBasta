import React, { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { convertUnit, UNIT_GROUPS } from '../../utils/calculators';

type GroupKey = keyof typeof UNIT_GROUPS;

export default function DailyUnit() {
  const [group, setGroup] = useState<GroupKey>('length');
  const unitEntries = Object.entries(UNIT_GROUPS[group].units);
  const [fromUnit, setFromUnit] = useState<string>('m');
  const [toUnit, setToUnit] = useState<string>('ft');
  const [value, setValue] = useState<string>('1');

  const handleGroupChange = (next: GroupKey) => {
    setGroup(next);
    const keys = Object.keys(UNIT_GROUPS[next].units);
    setFromUnit(keys[0]);
    setToUnit(keys[1] ?? keys[0]);
  };

  const result = useMemo(() => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    const out = convertUnit(group, n, fromUnit, toUnit);
    return Number.isFinite(out) ? Number(out.toPrecision(8)).toString() : '—';
  }, [group, value, fromUnit, toUnit]);

  const swap = () => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
  };

  return (
    <ToolLayout title="Unit Converter" summary="Convert length, weight, volume, file size, and temperature offline.">
      <StepSection step={1} title="Enter number">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="unit-group" className="block font-bold mb-2">
              Category
            </label>
            <select id="unit-group" value={group} onChange={(e) => handleGroupChange(e.target.value as GroupKey)} className="sketch-input">
              {Object.entries(UNIT_GROUPS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="unit-val" className="block font-bold mb-2">
              Amount
            </label>
            <input id="unit-val" type="number" value={value} onChange={(e) => setValue(e.target.value)} className="sketch-input tabular-nums" />
          </div>
        </div>
      </StepSection>

      <StepSection step={2} title="Pick units">
        <div className="grid sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <div>
            <label htmlFor="unit-from" className="block font-bold mb-2">
              From
            </label>
            <select id="unit-from" value={fromUnit} onChange={(e) => setFromUnit(e.target.value)} className="sketch-input">
              {unitEntries.map(([k, u]) => (
                <option key={k} value={k}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={swap} className="sketch-btn" aria-label="Swap units">
            <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
          </button>
          <div>
            <label htmlFor="unit-to" className="block font-bold mb-2">
              To
            </label>
            <select id="unit-to" value={toUnit} onChange={(e) => setToUnit(e.target.value)} className="sketch-input">
              {unitEntries.map(([k, u]) => (
                <option key={k} value={k}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title="Answer">
        <p className="text-4xl font-sketch font-bold tabular-nums m-0">
          {value || 0} {fromUnit.toUpperCase()} = {result} {toUnit.toUpperCase()}
        </p>
      </StepSection>
    </ToolLayout>
  );
}
