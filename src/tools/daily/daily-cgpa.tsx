import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';
import { calculateCgpa } from '../../utils/calculators';

interface SubjectRow {
  id: number;
  name: string;
  credits: string;
  gradePoint: string;
}

export default function DailyCgpa() {
  const [rows, setRows] = useState<SubjectRow[]>([
    { id: 1, name: 'Math', credits: '4', gradePoint: '9' },
    { id: 2, name: 'Science', credits: '3', gradePoint: '8' },
    { id: 3, name: 'English', credits: '3', gradePoint: '9' },
  ]);

  const result = useMemo(
    () =>
      calculateCgpa(
        rows.map((r) => ({ credits: Number(r.credits), gradePoint: Number(r.gradePoint) }))
      ),
    [rows]
  );

  const updateRow = (id: number, patch: Partial<SubjectRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  return (
    <ToolLayout title="CGPA Calculator" summary="Add your subjects, credits, and grade points to find your CGPA and estimated percentage.">
      <StepSection step={1} title="Add subjects">
        <div className="space-y-3">
          {rows.map((row, idx) => (
            <div key={row.id} className="grid sm:grid-cols-[1fr_110px_130px_auto] gap-2 items-center">
              <input
                aria-label={`Subject ${idx + 1} name`}
                placeholder="Subject"
                value={row.name}
                onChange={(e) => updateRow(row.id, { name: e.target.value })}
                className="sketch-input"
              />
              <input
                aria-label={`Subject ${idx + 1} credits`}
                type="number"
                min="0"
                step="0.5"
                placeholder="Credits"
                value={row.credits}
                onChange={(e) => updateRow(row.id, { credits: e.target.value })}
                className="sketch-input tabular-nums"
              />
              <input
                aria-label={`Subject ${idx + 1} grade point`}
                type="number"
                min="0"
                max="10"
                step="0.1"
                placeholder="Grade (0-10)"
                value={row.gradePoint}
                onChange={(e) => updateRow(row.id, { gradePoint: e.target.value })}
                className="sketch-input tabular-nums"
              />
              <button
                type="button"
                className="sketch-btn px-3"
                aria-label={`Remove ${row.name || `subject ${idx + 1}`}`}
                onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                disabled={rows.length <= 1}
              >
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </StepSection>

      <StepSection step={2} title="Add another row">
        <button
          type="button"
          className="sketch-btn"
          onClick={() => setRows((prev) => [...prev, { id: Date.now(), name: '', credits: '3', gradePoint: '8' }])}
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          Add subject
        </button>
      </StepSection>

      <StepSection step={3} title="Your CGPA">
        <p className="text-4xl font-sketch font-bold tabular-nums m-0">
          CGPA: {result.cgpa.toFixed(2)}
        </p>
        <p className="m-0 mt-2 text-[var(--tb-ink-muted)] tabular-nums">
          Total credits: <strong>{result.totalCredits}</strong> · Approx. percentage (×9.5):{' '}
          <strong>{result.percentApprox.toFixed(1)}%</strong>
        </p>
      </StepSection>
    </ToolLayout>
  );
}
