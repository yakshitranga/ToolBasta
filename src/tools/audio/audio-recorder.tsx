import React, { useEffect, useRef, useState } from 'react';
import { Download, Mic, Square } from 'lucide-react';
import { NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { MicPermissionPrompt, MicStatus } from '../../components/MicPermissionPrompt';
import { pickSupportedAudioMimeType } from '../../utils/audioUtils';
import { downloadBlob, formatDuration } from '../../utils/fileHelpers';

export default function AudioRecorder() {
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const [micStatus, setMicStatus] = useState<MicStatus>(supported ? 'off' : 'unsupported');
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [ext, setExt] = useState('webm');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<MediaRecorder | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const ownsStreamRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [blob]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recRef.current && recRef.current.state !== 'inactive') {
        try { recRef.current.stop(); } catch { /* ignore */ }
      }
      if (ownsStreamRef.current) {
        liveStreamRef.current?.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleStreamChange = (stream: MediaStream | null) => {
    if (!stream && recording) {
      try { recRef.current?.stop(); } catch { /* ignore */ }
    }
    liveStreamRef.current = stream;
    ownsStreamRef.current = false;
  };

  const start = async () => {
    setError('');
    setBlob(null);
    try {
      let stream = liveStreamRef.current && liveStreamRef.current.active ? liveStreamRef.current : null;
      if (!stream) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        liveStreamRef.current = stream;
        ownsStreamRef.current = true;
      }

      const picked = pickSupportedAudioMimeType();
      const rec = picked.mimeType
        ? new MediaRecorder(stream, { mimeType: picked.mimeType })
        : new MediaRecorder(stream);
      recRef.current = rec;
      chunksRef.current = [];
      setExt(picked.ext);

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onerror = () => {
        setError('Recording stopped unexpectedly. Please try again.');
        setRecording(false);
        if (timerRef.current) window.clearInterval(timerRef.current);
      };
      rec.onstop = () => {
        const mime = rec.mimeType || picked.mimeType || 'audio/webm';
        const out = new Blob(chunksRef.current, { type: mime });
        if (out.size === 0) {
          setError('No sound was heard. Make sure the microphone toggle is ON and unmuted, then try again.');
        } else {
          setBlob(out);
        }
        setRecording(false);
        if (timerRef.current) window.clearInterval(timerRef.current);
        if (ownsStreamRef.current) {
          stream?.getTracks().forEach((t) => t.stop());
          liveStreamRef.current = null;
          ownsStreamRef.current = false;
        }
      };

      rec.start(250);
      setSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError('Turn ON the microphone switch above first (or allow Microphone in your browser address bar), then tap Start recording.');
    }
  };

  const stop = () => {
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop();
  };

  return (
    <ToolLayout title="Voice Recorder" summary="Turn on your microphone, record a voice note, and save it privately.">
      <StepSection step={1} title="Microphone switch">
        {!supported ? (
          <NoticeBox tone="warn">Please open ToolBasta in Chrome, Edge, or Safari over HTTPS to record audio.</NoticeBox>
        ) : (
          <MicPermissionPrompt
            onReady={() => setError('')}
            onStatusChange={setMicStatus}
            onStreamChange={handleStreamChange}
          />
        )}
      </StepSection>

      <StepSection step={2} title="Record">
        {!recording ? (
          <button type="button" onClick={start} disabled={!supported} className="sketch-btn sketch-btn-primary">
            <Mic className="w-5 h-5" aria-hidden="true" />
            {micStatus === 'on' ? 'Start recording' : 'Turn ON mic & record'}
          </button>
        ) : (
          <button type="button" onClick={stop} className="sketch-btn">
            <Square className="w-5 h-5 text-[var(--tb-danger)]" aria-hidden="true" />
            Stop ({formatDuration(seconds)})
          </button>
        )}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={3} title="Listen and save">
        {blob && url ? (
          <div className="space-y-3">
            <SuccessBanner message={`Voice note ready (${formatDuration(seconds)})!`} />
            <audio controls src={url} className="w-full max-w-md" />
            <div>
              <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(blob, `voice-note.${ext}`)}>
                <Download className="w-5 h-5" aria-hidden="true" />
                Download .{ext}
              </button>
            </div>
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Your recording will appear here after you tap Stop.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
