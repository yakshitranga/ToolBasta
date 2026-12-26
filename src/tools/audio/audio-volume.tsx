import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { applySoftGain } from '../../utils/audioUtils';
import { downloadBlob, encodeWavFromAudioBuffer, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

export default function AudioVolume() {
  const [file, setFile] = useState<File | null>(null);
  const [boostPct, setBoostPct] = useState(150);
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
    setProgress(15);
    try {
      const ctx = new AudioContext();
      try {
        const ab = await readFileAsArrayBuffer(file, (p) => setProgress(Math.round(15 + p * 0.35)));
        const buf = await ctx.decodeAudioData(ab);
        setProgress(65);
        const gain = boostPct / 100;
        for (let c = 0; c < buf.numberOfChannels; c++) {
          const boosted = applySoftGain(buf.getChannelData(c), gain);
          buf.copyToChannel(new Float32Array(boosted), c);
        }
        setProgress(92);
        setResult(encodeWavFromAudioBuffer(buf));
      } finally {
        await ctx.close();
      }
    } catch {
      setError('Could not process that audio file.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Volume Boost" summary="Make a quiet voice note or song louder (or softer) without harsh distortion.">
      <StepSection step={1} title="Add audio">
        <DropZone accept="audio/*" label="Drop an audio file here" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); }} />}
      </StepSection>

      <StepSection step={2} title="Pick volume">
        <label className="block font-bold max-w-md">Volume: {boostPct}%<input type="range" min={25} max={300} step={5} value={boostPct} onChange={(e) => setBoostPct(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
      </StepSection>

      <StepSection step={3} title="Download WAV">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Adjusting volume..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">Apply volume change</button>
        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`Volume updated to ${boostPct}% with soft limiting.`} />
            <audio controls src={previewUrl} className="w-full max-w-md" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}-vol.wav`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download WAV
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
