import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RefreshCw } from 'lucide-react';
import { NoticeBox } from './SketchPrimitives';

export type MicStatus = 'off' | 'on' | 'denied' | 'missing' | 'unsupported';

interface MicPermissionPromptProps {
  onReady?: () => void;
  onStatusChange?: (status: MicStatus) => void;
  /** Passes the live MediaStream when toggled ON (or null when OFF / unmounted). */
  onStreamChange?: (stream: MediaStream | null) => void;
  /** Optional external request count to trigger turning the mic ON from a parent button (e.g. Record). */
  forceEnableSignal?: number;
}

/**
 * Interactive Microphone ON/OFF toggle with live volume meter.
 * Directly requests browser mic access on tap, keeps the stream live while ON so
 * recording/dictation starts instantaneously, and gives clear recovery steps if blocked.
 */
export function MicPermissionPrompt({
  onReady,
  onStatusChange,
  onStreamChange,
  forceEnableSignal = 0,
}: MicPermissionPromptProps) {
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const [status, setStatus] = useState<MicStatus>(supported ? 'off' : 'unsupported');
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(0);
  const [detailError, setDetailError] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const prevSignalRef = useRef(forceEnableSignal);

  const setMicStatus = (next: MicStatus) => {
    setStatus(next);
    onStatusChange?.(next);
    if (next === 'on') onReady?.();
  };

  const stopMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLevel(0);
  };

  const turnOff = () => {
    stopMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    onStreamChange?.(null);
    setDetailError('');
    setMicStatus(supported ? 'off' : 'unsupported');
  };

  const startMeter = (stream: MediaStream) => {
    stopMeter();
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = Math.abs(data[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setLevel(Math.min(100, Math.round(peak * 180)));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Non-fatal: mic still works without live bar
    }
  };

  const turnOn = async (): Promise<MediaStream | null> => {
    if (!supported) {
      setMicStatus('unsupported');
      return null;
    }
    if (streamRef.current && streamRef.current.active) {
      setMicStatus('on');
      return streamRef.current;
    }
    setBusy(true);
    setDetailError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      onStreamChange?.(stream);
      setMicStatus('on');
      startMeter(stream);
      return stream;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicStatus('missing');
        setDetailError('No microphone was detected on this device. Connect a headset or mic and toggle ON again.');
      } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        setMicStatus('denied');
        setDetailError(
          'Your browser blocked microphone access. Click the lock or tune icon beside the address bar, set Microphone to Allow, then toggle ON again.'
        );
      } else {
        setMicStatus('denied');
        setDetailError('Could not open the microphone. Close other apps using it and toggle ON again.');
      }
      return null;
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    if (busy) return;
    if (status === 'on') {
      turnOff();
    } else {
      turnOn();
    }
  };

  useEffect(() => {
    if (forceEnableSignal !== prevSignalRef.current) {
      prevSignalRef.current = forceEnableSignal;
      if (status !== 'on') {
        turnOn();
      }
    }
  }, [forceEnableSignal]);

  useEffect(() => {
    return () => {
      stopMeter();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  if (status === 'unsupported') {
    return (
      <NoticeBox tone="warn">
        <strong>Microphone not available here:</strong> This browser or embedded view does not expose microphone access. Open ToolBasta directly in Chrome, Edge, or Safari over HTTPS.
      </NoticeBox>
    );
  }

  const isOn = status === 'on';

  return (
    <div
      className={`p-4 rounded-xl border-2 border-[var(--tb-border)] space-y-3 ${
        isOn
          ? 'bg-[var(--tb-paper-card)]'
          : status === 'denied' || status === 'missing'
            ? 'bg-[var(--tb-warn-bg)] text-[var(--tb-warn-ink)]'
            : 'bg-[var(--tb-paper-soft)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-10 h-10 rounded-full border-2 border-[var(--tb-border)] flex items-center justify-center shrink-0 ${
              isOn ? 'bg-[var(--tb-success)] text-white' : 'bg-[var(--tb-paper-card)] text-[var(--tb-ink)]'
            }`}
            aria-hidden="true"
          >
            {isOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </span>
          <div className="min-w-0">
            <p className="m-0 font-bold text-lg leading-tight">
              {isOn ? 'Microphone is ON' : 'Microphone is OFF'}
            </p>
            <p className="m-0 text-sm opacity-85">
              {isOn
                ? 'Ready — speak normally and check the level bar below.'
                : 'Flip the switch to allow and test your microphone.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-label={isOn ? 'Turn microphone off' : 'Turn microphone on'}
          onClick={toggle}
          disabled={busy}
          className={`sketch-btn min-w-[116px] ${isOn ? 'bg-[var(--tb-success)] text-white' : 'sketch-btn-primary'}`}
        >
          {busy ? (
            'Starting...'
          ) : status === 'denied' || status === 'missing' ? (
            <>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Try again
            </>
          ) : isOn ? (
            'Mic ON'
          ) : (
            'Turn ON'
          )}
        </button>
      </div>

      {isOn && (
        <div className="space-y-1">
          <div className="h-3 w-full rounded-full border-2 border-[var(--tb-border)] bg-[var(--tb-paper-soft)] overflow-hidden">
            <div
              className="h-full bg-[var(--tb-success)] transition-[width] duration-75"
              style={{ width: `${level}%` }}
            />
          </div>
          <p className="m-0 text-xs text-[var(--tb-ink-muted)]">
            {level > 5 ? 'Sound detected!' : 'Live microphone level — say "hello" to test.'}
          </p>
        </div>
      )}

      {detailError && (
        <p className="m-0 text-sm font-bold">
          {detailError}
        </p>
      )}
    </div>
  );
}
