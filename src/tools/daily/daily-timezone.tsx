import React, { useMemo, useState } from 'react';
import { StepSection, ToolLayout } from '../../components/SketchPrimitives';

const COMMON_ZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function formatInZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return 'Unknown time zone';
  }
}

export default function DailyTimezone() {
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const zones = useMemo(() => Array.from(new Set([localZone, ...COMMON_ZONES])), [localZone]);

  const now = new Date();
  const defaultLocalInput = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [dateTime, setDateTime] = useState(defaultLocalInput);
  const [toZone, setToZone] = useState(localZone === 'Asia/Kolkata' ? 'America/New_York' : 'Asia/Kolkata');

  const parsedDate = new Date(dateTime);
  const valid = !isNaN(parsedDate.getTime());

  return (
    <ToolLayout title="Time Zone Converter" summary="See what time a meeting or call is in another city around the world.">
      <StepSection step={1} title="Pick date and time">
        <label htmlFor="tz-dt" className="block font-bold mb-2">
          Your local date and time ({localZone})
        </label>
        <input id="tz-dt" type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} className="sketch-input max-w-md" />
      </StepSection>

      <StepSection step={2} title="Pick target city or zone">
        <label htmlFor="tz-to" className="block font-bold mb-2">
          Convert to
        </label>
        <select id="tz-to" value={toZone} onChange={(e) => setToZone(e.target.value)} className="sketch-input max-w-md">
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </StepSection>

      <StepSection step={3} title="Converted time">
        {valid ? (
          <div className="space-y-3">
            <p className="m-0 text-[var(--tb-ink-muted)]">
              Local ({localZone}): <strong className="text-[var(--tb-ink)]">{formatInZone(parsedDate, localZone)}</strong>
            </p>
            <p className="text-3xl sm:text-4xl font-sketch font-bold m-0">
              {toZone}: {formatInZone(parsedDate, toZone)}
            </p>
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-danger)] font-bold">Please pick a valid date and time.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
