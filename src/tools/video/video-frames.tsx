import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, stripExtension } from '../../utils/fileHelpers';
import { safeSeekVideo, waitForVideoReady } from '../../utils/videoUtils';

export default function VideoFrames() {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(8);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [thumbs, setThumbs] = useState<string[]>([]);
  const cancelRef = useRef(false);

  useEffect(() => {
    return () => {
      thumbs.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [thumbs]);

  const run = async () => {
    if (!file) return;
    cancelRef.current = false;
    setError('');
    setDone('');
    setThumbs([]);
    setProgress(5);
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    try {
      const duration = await waitForVideoReady(video);
      if (duration <= 0) {
        throw new Error('Could not read the length of this video. Try converting it to MP4 first.');
      }
      if (video.videoWidth <= 0 || video.videoHeight <= 0) {
        throw new Error('This video has no readable picture frames in your browser.');
      }

      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');

      const zip = new JSZip();
      const base = stripExtension(file.name);
      const nextThumbs: string[] = [];
      const maxEnd = Math.max(0.05, duration - 0.05);

      for (let i = 0; i < count; i++) {
        if (cancelRef.current) {
          nextThumbs.forEach((u) => URL.revokeObjectURL(u));
          setProgress(null);
          return;
        }
        const t = count === 1 ? 0 : (maxEnd * i) / (count - 1);
        await safeSeekVideo(video, t);
        ctx.drawImage(video, 0, 0, c.width, c.height);
        const blob = await canvasToBlob(c, 'image/png', 1);
        zip.file(`${base}-frame-${String(i + 1).padStart(2, '0')}.png`, blob);
        if (nextThumbs.length < 6) {
          nextThumbs.push(URL.createObjectURL(blob));
        }
        setProgress(Math.round(((i + 1) / count) * 90));
      }

      setProgress(95);
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      setThumbs(nextThumbs);
      downloadBlob(zipBlob, `${base}-frames.zip`);
      setDone(`Saved ${count} still frames in a ZIP.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Frame extraction failed.');
    } finally {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Extract Video Frames" summary="Save evenly-spaced still snapshots from a video into one ZIP file.">
      <StepSection step={1} title="Add video">
        <DropZone accept="video/*" label="Drop an MP4, WEBM, or MOV video file" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); setThumbs([]); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setDone(''); setThumbs([]); }} />}
      </StepSection>

      <StepSection step={2} title="How many snapshots?">
        <label className="block font-bold max-w-xs">Frames: {count}<input type="range" min={2} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
      </StepSection>

      <StepSection step={3} title="Download ZIP">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Capturing frames..." onCancel={() => { cancelRef.current = true; }} /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Extract & Download ZIP
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
        {thumbs.length > 0 && (
          <div className="mt-4 grid grid-cols-3 sm:grid-cols-6 gap-2">
            {thumbs.map((u, idx) => (
              <img key={u} src={u} alt={`Extracted frame ${idx + 1}`} className="w-full aspect-video object-cover rounded-lg border-2 border-[var(--tb-border)]" />
            ))}
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
