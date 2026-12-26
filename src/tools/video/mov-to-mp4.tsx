import React, { useEffect, useRef, useState } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, formatBytes, getExtension, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

const FFMPEG_CACHE_NAME = 'toolbook-ffmpeg-v1';

function isValidWasm(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength > 1024 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x61 &&
    bytes[2] === 0x73 &&
    bytes[3] === 0x6d
  );
}

async function fetchGzippedWasm(
  url: string,
  onProgress: (pct: number, label: string) => void
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser is too old to unpack the video engine. Please update Chrome, Safari, or Firefox.');
  }

  let compressedBytes: Uint8Array | null = null;

  // Try browser Cache API first so it only downloads once (~11.6 MB) and works offline
  try {
    if ('caches' in window) {
      const cache = await caches.open(FFMPEG_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const buf = new Uint8Array(await cached.arrayBuffer());
        if (buf.byteLength > 1024 * 1024 && buf[0] === 0x1f && buf[1] === 0x8b) {
          compressedBytes = buf;
          onProgress(10, 'Loaded cached video engine...');
        } else {
          await cache.delete(url);
        }
      }
    }
  } catch {
    // Ignore storage errors (private mode, restricted iframe, etc.)
  }

  if (!compressedBytes) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) {
      throw new Error(`Could not load the local video engine (HTTP ${res.status}). Please refresh and try again.`);
    }

    const total = Number(res.headers.get('content-length')) || 12_200_000;
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const pct = Math.max(3, Math.min(11, Math.round(3 + (received / total) * 8)));
          onProgress(pct, `Loading local video engine... ${formatBytes(received)}`);
        }
      }
      compressedBytes = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        compressedBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else {
      compressedBytes = new Uint8Array(await res.arrayBuffer());
    }

    if (compressedBytes.byteLength === 0) {
      throw new Error('The video engine file came back empty. Please check your connection and try again.');
    }

    // Save compressed file into Cache API for instant offline reuse
    try {
      if (
        'caches' in window &&
        compressedBytes.byteLength > 1024 * 1024 &&
        compressedBytes[0] === 0x1f &&
        compressedBytes[1] === 0x8b
      ) {
        const cache = await caches.open(FFMPEG_CACHE_NAME);
        await cache.put(url, new Response(compressedBytes.slice(), { headers: { 'Content-Type': 'application/octet-stream' } }));
      }
    } catch {
      // Cache quota or iframe storage restriction — non-fatal
    }
  }

  onProgress(11, 'Preparing video engine...');

  // If the server already transparently decompressed gzip, use raw bytes directly
  let wasmBytes: Uint8Array;
  if (isValidWasm(compressedBytes)) {
    wasmBytes = compressedBytes;
  } else if (compressedBytes[0] === 0x1f && compressedBytes[1] === 0x8b) {
    const ds = new DecompressionStream('gzip');
    const decompressedStream = new Response(compressedBytes.slice()).body!.pipeThrough(ds);
    wasmBytes = new Uint8Array(await new Response(decompressedStream).arrayBuffer());
  } else {
    throw new Error('The local video engine file could not be read. Please refresh the page and try again.');
  }

  if (!isValidWasm(wasmBytes)) {
    throw new Error('The video engine could not be prepared (empty or invalid WebAssembly data). Please refresh and try again.');
  }

  return wasmBytes;
}

export default function MovToMp4() {
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState<'fast720' | 'original'>('fast720');
  const [progress, setProgress] = useState<number | null>(null);
  const [statusLabel, setStatusLabel] = useState('');
  const [result, setResult] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (!result) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(result);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      try { ffmpegRef.current?.terminate(); } catch { /* ignore */ }
      ffmpegRef.current = null;
    };
  }, []);

  const cancel = () => {
    cancelledRef.current = true;
    try { ffmpegRef.current?.terminate(); } catch { /* ignore */ }
    ffmpegRef.current = null;
    setProgress(null);
    setStatusLabel('');
  };

  const run = async () => {
    if (!file) return;
    cancelledRef.current = false;
    setError('');
    setResult(null);
    setProgress(3);
    setStatusLabel('Loading local video engine (~12 MB, cached once)...');

    let wasmBlobUrl = '';

    try {
      const origin = window.location.origin;
      const wasmBytes = await fetchGzippedWasm(`${origin}/ffmpeg/ffmpeg-core.wgz`, (pct, label) => {
        if (!cancelledRef.current) {
          setProgress(pct);
          setStatusLabel(label);
        }
      });
      if (cancelledRef.current) return;

      wasmBlobUrl = URL.createObjectURL(new Blob([wasmBytes.slice()], { type: 'application/wasm' }));

      const ff = new FFmpeg();
      ffmpegRef.current = ff;
      ff.on('progress', ({ progress: p }) => {
        if (cancelledRef.current) return;
        const pct = Math.max(15, Math.min(96, Math.round(15 + (p || 0) * 80)));
        setProgress(pct);
      });

      setStatusLabel('Starting video engine...');
      setProgress(12);
      await ff.load({
        coreURL: `${origin}/ffmpeg/ffmpeg-core.js`,
        wasmURL: wasmBlobUrl,
      });
      if (cancelledRef.current) return;

      setStatusLabel('Reading video file...');
      setProgress(14);
      const ext = getExtension(file.name) || 'mov';
      const inName = `input.${ext}`;
      const outName = 'output.mp4';
      const data = new Uint8Array(await readFileAsArrayBuffer(file));
      if (cancelledRef.current) return;

      await ff.writeFile(inName, data);
      setStatusLabel(
        quality === 'fast720'
          ? 'Converting fast to compatible MP4 (H.264 / AAC)...'
          : 'Converting full-size compatible MP4 (H.264 / AAC)...'
      );
      setProgress(16);

      const scaleFilter =
        "scale='if(gte(iw,ih),trunc(min(1280,iw)/2)*2,-2)':'if(gte(iw,ih),-2,trunc(min(1280,ih)/2)*2)'";

      const args =
        quality === 'fast720'
          ? [
              '-i', inName,
              '-vf', scaleFilter,
              '-r', '30',
              '-c:v', 'libx264',
              '-preset', 'ultrafast',
              '-tune', 'fastdecode',
              '-crf', '26',
              '-pix_fmt', 'yuv420p',
              '-c:a', 'aac',
              '-b:a', '128k',
              '-movflags', '+faststart',
              '-y',
              outName,
            ]
          : [
              '-i', inName,
              '-c:v', 'libx264',
              '-preset', 'ultrafast',
              '-tune', 'fastdecode',
              '-crf', '25',
              '-pix_fmt', 'yuv420p',
              '-c:a', 'aac',
              '-b:a', '128k',
              '-movflags', '+faststart',
              '-y',
              outName,
            ];

      const exitCode = await ff.exec(args);
      if (cancelledRef.current) return;

      if (exitCode !== 0) {
        throw new Error('Could not convert this video codec in the browser.');
      }

      const outData = (await ff.readFile(outName)) as Uint8Array;
      const outBlob = new Blob([new Uint8Array(outData)], { type: 'video/mp4' });
      if (outBlob.size === 0) throw new Error('Converted MP4 file was empty.');

      setProgress(100);
      setResult(outBlob);
    } catch (e) {
      if (!cancelledRef.current) {
        setError(e instanceof Error ? e.message : 'MOV to MP4 conversion failed.');
      }
    } finally {
      if (wasmBlobUrl) URL.revokeObjectURL(wasmBlobUrl);
      try { ffmpegRef.current?.terminate(); } catch { /* ignore */ }
      ffmpegRef.current = null;
      setProgress(null);
      setStatusLabel('');
    }
  };

  return (
    <ToolLayout
      title="MOV to MP4 Converter"
      summary="Convert iPhone .MOV (and .MKV/.WEBM/.AVI) videos into widely-compatible .MP4 right inside your browser."
    >
      <NoticeBox tone="info">
        <strong>Runs 100% locally:</strong> The built-in video engine (~<strong>12 MB</strong> compressed) downloads once inside your browser and stays cached offline. Large videos take longer on phones.
      </NoticeBox>

      <StepSection step={1} title="Add video">
        <DropZone accept=".mov,.mkv,.avi,.webm,.mp4,video/quicktime,video/*" label="Drop an iPhone .MOV or video file" onFiles={(fs) => { setFile(fs[0] ?? null); setResult(null); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setResult(null); setError(''); }} />}
      </StepSection>

      <StepSection step={2} title="Compatible MP4 speed">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setQuality('fast720')}
            className={`sketch-btn ${quality === 'fast720' ? 'sketch-btn-primary' : ''}`}
          >
            Fast 720p (Recommended)
          </button>
          <button
            type="button"
            onClick={() => setQuality('original')}
            className={`sketch-btn ${quality === 'original' ? 'sketch-btn-primary' : ''}`}
          >
            Original size (slower)
          </button>
        </div>
        <p className="mt-2 mb-0 text-sm text-[var(--tb-ink-muted)]">
          Always saves universal H.264 / AAC MP4 that plays on every phone, TV, and browser. Fast 720p caps large 4K/60fps clips to 720p at 30fps so conversion finishes much faster.
        </p>
      </StepSection>

      <StepSection step={3} title="Convert & download MP4">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress progress={progress} label={statusLabel || 'Converting video...'} onCancel={cancel} />
          </div>
        )}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Convert to MP4
        </button>

        {result && previewUrl && file && (
          <div className="mt-4 space-y-3">
            <SuccessBanner message={`MP4 ready! Size: ${formatBytes(result.size)}`} />
            <video controls src={previewUrl} className="w-full max-w-lg rounded-xl border-2 border-[var(--tb-border)]" />
            <button type="button" className="sketch-btn sketch-btn-primary" onClick={() => downloadBlob(result, `${stripExtension(file.name)}.mp4`)}>
              <Download className="w-5 h-5" aria-hidden="true" />
              Download MP4
            </button>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
