import React, { useEffect, useRef, useState } from 'react';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes, formatDuration, stripExtension } from '../../utils/fileHelpers';
import { safeSeekVideo, waitForVideoReady } from '../../utils/videoUtils';

export default function VideoToGif() {
  const [file, setFile] = useState<File | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [durationSec, setDurationSec] = useState(3);
  const [fps, setFps] = useState(8);
  const [width, setWidth] = useState(360);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const cancelRef = useRef(false);

  useEffect(() => {
    if (!result) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(result);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const onFilePick = async (files: File[]) => {
    const f = files[0] ?? null;
    setFile(f);
    setResult(null);
    setError('');
    setVideoDuration(0);
    if (!f) return;
    const url = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.preload = 'metadata';
    try {
      const dur = await waitForVideoReady(v, 10000);
      setVideoDuration(dur);
      setStartSec(0);
      if (dur > 0) setDurationSec(Math.min(3, Math.max(1, Math.floor(dur))));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not inspect video.');
    } finally {
      v.pause();
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    }
  };

  const run = async () => {
    if (!file) return;
    cancelRef.current = false;
    setError('');
    setResult(null);
    setProgress(2);
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    try {
      const vidDur = await waitForVideoReady(video);
      if (vidDur <= 0) {
        throw new Error('Could not read the length of this video. Try converting it to MP4 first.');
      }
      if (startSec >= vidDur) {
        throw new Error(`Start time must be less than ${vidDur.toFixed(1)}s.`);
      }

      const scale = Math.min(1, width / video.videoWidth);
      const w = Math.max(80, Math.round(video.videoWidth * scale));
      const h = Math.max(60, Math.round(video.videoHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable.');

      const end = Math.min(vidDur, startSec + durationSec);
      const clipLen = Math.max(0.2, end - startSec);
      const totalFrames = Math.max(2, Math.min(120, Math.floor(clipLen * fps)));
      const delayMs = Math.max(20, Math.round(1000 / fps));
      const gif = GIFEncoder();

      for (let i = 0; i < totalFrames; i++) {
        if (cancelRef.current) { setProgress(null); return; }
        const t = Math.min(end - 0.02, startSec + (clipLen * i) / Math.max(1, totalFrames - 1));
        await safeSeekVideo(video, t);
        ctx.drawImage(video, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        const palette = quantize(data, 128);
        const index = applyPalette(data, palette);
        gif.writeFrame(index, w, h, { palette, delay: delayMs });
        setProgress(Math.round(((i + 1) / totalFrames) * 95));
      }
      gif.finish();
      const bytes = gif.bytes();
      setResult(new Blob([new Uint8Array(bytes)], { type: 'image/gif' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'GIF conversion failed.');
    } finally {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      setProgress(null);
    }
  };

  return (
    <ToolLayout
      title="Video to GIF"
      summary="Turn a short clip from an MP4 or WEBM video into an animated GIF right in your browser."
      qualityWarning="GIF files use 128 colours and work best for short 2–8 second clips."
    >
      <StepSection step={1} title="Add video">
        <DropZone accept="video/*" label="Drop an MP4, WEBM, or MOV video clip" onFiles={onFilePick} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); setVideoDuration(0); setError(''); }} />}
        {videoDuration > 0 && <p className="mt-2 mb-0 font-bold tabular-nums">Video length: {formatDuration(videoDuration)} ({videoDuration.toFixed(1)}s)</p>}
      </StepSection>

      <StepSection step={2} title="Pick clip options">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="font-bold">Start (sec)<input type="number" min={0} max={videoDuration || undefined} step={0.5} value={startSec} onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))} className="sketch-input mt-1 tabular-nums" /></label>
          <label className="font-bold">Length (sec)<input type="number" min={1} max={12} value={durationSec} onChange={(e) => setDurationSec(Math.max(1, Math.min(12, Number(e.target.value) || 3)))} className="sketch-input mt-1 tabular-nums" /></label>
          <label className="font-bold">Smoothness (FPS)<input type="number" min={4} max={15} value={fps} onChange={(e) => setFps(Math.max(4, Math.min(15, Number(e.target.value) || 8)))} className="sketch-input mt-1 tabular-nums" /></label>
          <label className="font-bold">Width (px)<input type="number" min={160} max={640} value={width} onChange={(e) => setWidth(Math.max(160, Math.min(640, Number(e.target.value) || 360)))} className="sketch-input mt-1 tabular-nums" /></label>
        </div>
      </StepSection>

      <StepSection step={3} title="Download GIF">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Creating animated GIF..." onCancel={() => { cancelRef.current = true; }} /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">Create GIF</button>
        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`GIF ready! Size: ${formatBytes(result.size)}`} />
            <img src={previewUrl} alt="Animated GIF preview" className="max-h-72 rounded-xl border-2 border-[var(--tb-border)] block" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}.gif`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download GIF
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
