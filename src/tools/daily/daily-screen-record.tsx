import React, { useRef, useState } from 'react';
import { Download, Square, Video } from 'lucide-react';
import { NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatDuration } from '../../utils/fileHelpers';

export default function DailyScreenRecord() {
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia) && typeof MediaRecorder !== 'undefined';
  const [recording, setRecording] = useState(false);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const start = async () => {
    setError('');
    setVideoUrl('');
    setBlob(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: includeAudio,
      });
      streamRef.current = stream;
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const out = new Blob(chunksRef.current, { type: 'video/webm' });
        setBlob(out);
        setVideoUrl(URL.createObjectURL(out));
        setRecording(false);
        if (timerRef.current) window.clearInterval(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
      };
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (rec.state !== 'inactive') rec.stop();
      });
      rec.start();
      setElapsed(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    } catch {
      setError('Screen recording was cancelled or blocked by this browser.');
    }
  };

  const stop = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  return (
    <ToolLayout title="Screen Recorder" summary="Record your screen or a browser tab and save it straight to your computer as WEBM.">
      {!supported && (
        <NoticeBox tone="error">
          This browser or phone does not support screen recording inside web pages. Try Chrome, Edge, or Firefox on a computer.
        </NoticeBox>
      )}
      <StepSection step={1} title="Choose sound">
        <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
          <input type="checkbox" checked={includeAudio} onChange={(e) => setIncludeAudio(e.target.checked)} className="w-5 h-5" disabled={recording} />
          Include tab/system audio if available
        </label>
      </StepSection>

      <StepSection step={2} title="Record">
        <div className="flex flex-wrap items-center gap-3">
          {!recording ? (
            <button type="button" onClick={start} disabled={!supported} className="sketch-btn sketch-btn-primary">
              <Video className="w-5 h-5" aria-hidden="true" />
              Start recording
            </button>
          ) : (
            <button type="button" onClick={stop} className="sketch-btn">
              <Square className="w-5 h-5 text-[var(--tb-danger)]" aria-hidden="true" />
              Stop recording ({formatDuration(elapsed)})
            </button>
          )}
        </div>
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={3} title="Save video">
        {videoUrl && blob ? (
          <div className="space-y-4">
            <SuccessBanner message="Recording ready to save." />
            <video src={videoUrl} controls className="w-full max-w-xl rounded-xl border-2 border-[var(--tb-border)]" />
            <button type="button" onClick={() => downloadBlob(blob, 'screen-recording.webm')} className="sketch-btn sketch-btn-primary">
              <Download className="w-5 h-5" aria-hidden="true" />
              Download WEBM
            </button>
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Your recording preview will appear here after you press Stop.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
