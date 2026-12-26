import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, encodeWavFromAudioBuffer, formatDuration, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function AudioCut() {
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(10);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!result) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(result);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setResult(null);
    setProgress(20);
    try {
      const ctx = new AudioContext();
      try {
        const ab = await readFileAsArrayBuffer(f, (p) => setProgress(Math.round(10 + p * 0.6)));
        const buf = await ctx.decodeAudioData(ab);
        setFile(f);
        setDuration(buf.duration);
        setStart(0);
        setEnd(Number(Math.min(10, buf.duration).toFixed(1)));
      } finally {
        await ctx.close();
      }
    } catch {
      setFile(null);
      setDuration(0);
      setError('Could not decode that audio file in this browser. Try MP3, WAV, M4A, or OGG.');
    } finally {
      setProgress(null);
    }
  };

  const run = async () => {
    if (!file) return;
    if (start >= end) {
      setError('End time must be greater than start time.');
      return;
    }
    if (duration > 0 && start >= duration) {
      setError(`Start time must be less than ${duration.toFixed(1)}s.`);
      return;
    }
    setError('');
    setResult(null);
    setProgress(15);
    try {
      const ctx = new AudioContext();
      try {
        const ab = await readFileAsArrayBuffer(file, (p) => setProgress(Math.round(15 + p * 0.35)));
        const src = await ctx.decodeAudioData(ab);
        setProgress(65);
        const s = Math.max(0, Math.min(src.duration - 0.1, start));
        const e = Math.max(s + 0.1, Math.min(src.duration, end));
        const startSample = Math.floor(s * src.sampleRate);
        const length = Math.max(1, Math.min(src.length - startSample, Math.floor((e - s) * src.sampleRate)));
        const out = ctx.createBuffer(src.numberOfChannels, length, src.sampleRate);
        for (let c = 0; c < src.numberOfChannels; c++) {
          out.copyToChannel(src.getChannelData(c).slice(startSample, startSample + length), c);
        }
        setProgress(90);
        setResult(encodeWavFromAudioBuffer(out));
      } finally {
        await ctx.close();
      }
    } catch {
      setError('Could not trim that audio clip.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Cut Audio" summary="Trim the start and end of a song or voice recording and save it as WAV.">
      <StepSection step={1} title="Add audio file">
        <DropZone accept="audio/*" label="Drop an MP3, WAV, M4A, or OGG file" onFiles={load} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setDuration(0); setResult(null); setError(''); }} />}
        {duration > 0 && <p className="mt-2 mb-0 font-bold tabular-nums">Total length: {formatDuration(duration)} ({duration.toFixed(1)}s)</p>}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Pick start and end">
        <div className="grid sm:grid-cols-2 gap-4 max-w-md">
          <label className="font-bold">Start (seconds)<input type="number" min={0} max={duration || undefined} step={0.1} value={start} onChange={(e) => setStart(Math.max(0, Number(e.target.value) || 0))} className="sketch-input mt-1 tabular-nums" /></label>
          <label className="font-bold">End (seconds)<input type="number" min={0.1} max={duration || undefined} step={0.1} value={end} onChange={(e) => setEnd(Math.max(0.1, Number(e.target.value) || 0.1))} className="sketch-input mt-1 tabular-nums" /></label>
        </div>
      </StepSection>

      <StepSection step={3} title="Download trimmed WAV">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Processing audio..." /></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">Cut audio</button>
        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Trimmed audio ready (${formatDuration(Math.max(0.1, Math.min(duration, end) - start))}).`} />
            <audio controls src={previewUrl} className="w-full max-w-md" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-cut.wav`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download WAV
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
