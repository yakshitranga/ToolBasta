import React, { useMemo, useState } from 'react';
import { NoticeBox, StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { calculateAge } from '../../utils/calculators';

export default function DailyAge() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [birth, setBirth] = useState('1995-06-15');
  const [ref, setRef] = useState(todayStr);

  const computed = useMemo(() => {
    try {
      return { data: calculateAge(new Date(`${birth}T00:00:00`), new Date(`${ref}T00:00:00`)), error: '' };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Check the dates.' };
    }
  }, [birth, ref]);

  return (
    <ToolLayout title="Age Calculator" summary="Find exact age in years, months, days, and days until the next birthday.">
      <StepSection step={1} title="Birth date">
        <label htmlFor="age-birth" className="block font-bold mb-2">
          Date of birth
        </label>
        <input id="age-birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} className="sketch-input max-w-xs" />
      </StepSection>

      <StepSection step={2} title="Compare date">
        <label htmlFor="age-ref" className="block font-bold mb-2">
          Age on this date
        </label>
        <input id="age-ref" type="date" value={ref} onChange={(e) => setRef(e.target.value)} className="sketch-input max-w-xs" />
      </StepSection>

      <StepSection step={3} title="Your age">
        {computed.error ? (
          <NoticeBox tone="error">{computed.error}</NoticeBox>
        ) : (
          computed.data && (
            <div className="space-y-3">
              <p className="text-4xl font-sketch font-bold m-0 tabular-nums">
                {computed.data.years} years, {computed.data.months} months, {computed.data.days} days
              </p>
              <p className="m-0 text-[var(--tb-ink-muted)] tabular-nums">
                Total days lived: <strong>{computed.data.totalDays.toLocaleString()}</strong> · Next birthday in{' '}
                <strong>{computed.data.nextBirthdayDays}</strong> days
              </p>
            </div>
          )
        )}
      </StepSection>
    </ToolLayout>
  );
}
