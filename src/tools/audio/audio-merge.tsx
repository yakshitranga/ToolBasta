import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { resampleAudioBuffer } from '../../utils/audioUtils';
import { downloadBlob, encodeWavFromAudioBuffer, formatDuration, readFileAsArrayBuffer } from '../../utils/fileHelpers';

export default function AudioMerge() {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [totalDur, setTotalDur] = useState(0);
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

  const run = async () => {
    if (files.length < 2) return;
    setError('');
    setResult(null);
    setProgress(5);
    try {
      const ctx = new AudioContext();
      try {
        const decoded: AudioBuffer[] = [];
        for (let i = 0; i < files.length; i++) {
          const ab = await readFileAsArrayBuffer(files[i]);
          decoded.push(await ctx.decodeAudioData(ab));
          setProgress(Math.round(10 + ((i + 1) / files.length) * 45));
        }
        const targetRate = Math.max(...decoded.map((b) => b.sampleRate));
        const targetChannels = Math.max(...decoded.map((b) => b.numberOfChannels));

        // Resample every clip to the same sample rate and channel count so pitch/speed never drift
        const normalized: AudioBuffer[] = [];
        for (let i = 0; i < decoded.length; i++) {
          normalized.push(await resampleAudioBuffer(decoded[i], targetRate, targetChannels));
          setProgress(Math.round(55 + ((i + 1) / decoded.length) * 30));
        }

        const totalLen = normalized.reduce((sum, b) => sum + b.length, 0);
        const merged = ctx.createBuffer(targetChannels, totalLen, targetRate);
        let offset = 0;
        for (const b of normalized) {
          for (let c = 0; c < targetChannels; c++) {
            const data = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
            merged.getChannelData(c).set(data, offset);
          }
          offset += b.length;
        }
        setTotalDur(merged.duration);
        setProgress(95);
        setResult(encodeWavFromAudioBuffer(merged));
      } finally {
        await ctx.close();
      }
    } catch {
      setError('Could not join those audio files. Make sure they are browser-supported formats (MP3, WAV, M4A, OGG).');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Merge Audio" summary="Join two or more audio clips end-to-end into one WAV recording.">
      <StepSection step={1} title="Add audio clips">
        <DropZone multiple accept="audio/*" label="Drop 2 or more audio files" onFiles={(fs) => { setFiles((p) => [...p, ...fs]); setResult(null); setError(''); }} />
        <FileSummaryList files={files} onRemove={(i) => { setFiles((p) => p.filter((_, idx) => idx !== i)); setResult(null); }} />
      </StepSection>

      <StepSection step={2} title="Ready to join">
        <p className="m-0 text-[var(--tb-ink-muted)]">Clips are automatically matched to the same sample rate and played back-to-back in order.</p>
      </StepSection>

      <StepSection step={3} title="Download merged WAV">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Joining and matching audio clips..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={files.length < 2 || progress !== null} className="sketch-btn sketch-btn-primary">Join clips</button>
        {result && previewUrl && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Merged ${files.length} clips (${formatDuration(totalDur)}).`} />
            <audio controls src={previewUrl} className="w-full max-w-md" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, 'merged-audio.wav')}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download WAV
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
