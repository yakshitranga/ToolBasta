import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { applyNoiseGate } from '../../utils/audioUtils';
import { downloadBlob, encodeWavFromAudioBuffer, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function AudioDenoise() {
  const [file, setFile] = useState<File | null>(null);
  const [threshold, setThreshold] = useState(0.02);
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

  const run = async () => {
    if (!file) return;
    setError('');
    setResult(null);
    setProgress(10);
    try {
      const ctx = new AudioContext();
      try {
        const ab = await readFileAsArrayBuffer(file, (p) => setProgress(Math.round(10 + p * 0.25)));
        const src = await ctx.decodeAudioData(ab);
        setProgress(45);
        const offline = new OfflineAudioContext(src.numberOfChannels, src.length, src.sampleRate);
        const source = offline.createBufferSource();
        source.buffer = src;
        const hp = offline.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 100;
        const lp = offline.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 7800;
        source.connect(hp);
        hp.connect(lp);
        lp.connect(offline.destination);
        source.start();
        const filtered = await offline.startRendering();
        setProgress(75);

        // Smooth RMS envelope noise gate prevents crackling on quiet speech tails
        for (let c = 0; c < filtered.numberOfChannels; c++) {
          const cleaned = applyNoiseGate(filtered.getChannelData(c), threshold, filtered.sampleRate);
          filtered.copyToChannel(new Float32Array(cleaned), c);
        }
        setProgress(95);
        setResult(encodeWavFromAudioBuffer(filtered));
      } finally {
        await ctx.close();
      }
    } catch {
      setError('Could not clean noise from that audio file.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Noise Removal" summary="Reduce low rumble, hiss, and quiet background hum from voice recordings.">
      <StepSection step={1} title="Add recording">
        <DropZone accept="audio/*" label="Drop a voice recording here" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Noise gate strength">
        <label className="block font-bold max-w-md">
          Soften sounds quieter than: {threshold.toFixed(3)}
          <input type="range" min={0.005} max={0.08} step={0.005} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="w-full min-h-[48px]" />
        </label>
      </StepSection>

      <StepSection step={3} title="Download cleaned WAV">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Reducing background noise..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">Clean background noise</button>
        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message="Noise reduced smoothly! Listen below or download." />
            <audio controls src={previewUrl} className="w-full max-w-md" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-clean.wav`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download WAV
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
