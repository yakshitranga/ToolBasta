import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { formatDuration } from '../../utils/fileHelpers';

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // ignore audio block
  }
}

export default function DailyTimer() {
  const [minutes, setMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      return;
    }
    intervalRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setFinished(true);
          playBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [running]);

  const applyPreset = (mins: number) => {
    setRunning(false);
    setFinished(false);
    setMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  return (
    <ToolLayout title="Timer" summary="A big, friendly kitchen and study countdown timer with a gentle sound alert.">
      <StepSection step={1} title="Pick time">
        <div className="flex flex-wrap gap-2 mb-4">
          {[1, 5, 10, 15, 25, 30].map((m) => (
            <button key={m} type="button" onClick={() => applyPreset(m)} className={`sketch-btn ${minutes === m ? 'sketch-btn-primary' : ''}`}>
              {m} min
            </button>
          ))}
        </div>
        <label htmlFor="tm-custom" className="block font-bold mb-1">
          Custom minutes
        </label>
        <input
          id="tm-custom"
          type="number"
          min="1"
          max="360"
          value={minutes}
          onChange={(e) => applyPreset(Math.max(1, Number(e.target.value) || 1))}
          className="sketch-input w-36 tabular-nums"
        />
      </StepSection>

      <StepSection step={2} title="Control timer">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setFinished(false);
              if (secondsLeft === 0) setSecondsLeft(minutes * 60);
              setRunning((r) => !r);
            }}
            className="sketch-btn sketch-btn-primary"
          >
            {running ? <Pause className="w-5 h-5" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button type="button" onClick={() => applyPreset(minutes)} className="sketch-btn">
            <RotateCcw className="w-5 h-5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </StepSection>

      <StepSection step={3} title="Time remaining">
        <p className="text-6xl sm:text-7xl font-sketch font-bold tabular-nums text-center my-4" role="timer" aria-live="off">
          {formatDuration(secondsLeft)}
        </p>
        {finished && <SuccessBanner message="Time is up!" />}
      </StepSection>
    </ToolLayout>
  );
}
