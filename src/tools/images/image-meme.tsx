import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, RotateCcw } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile } from '../../utils/fileHelpers';
import { clampMemeYPercent, computeMemeTextBlockY, wrapCanvasText } from '../../utils/imageUtils';

const DEFAULT_TOP_Y = 2;
const DEFAULT_BOTTOM_Y = 98;
const NUDGE_STEP = 5;

interface TextBand {
  topPx: number;
  bottomPx: number;
  maxTopPx: number;
}

type CaptionId = 'top' | 'bottom';

export default function ImageMeme() {
  const [file, setFile] = useState<File | null>(null);
  const [imgObj, setImgObj] = useState<HTMLImageElement | null>(null);
  const [topText, setTopText] = useState('WHEN ALL TOOLS WORK');
  const [bottomText, setBottomText] = useState('WITHOUT UPLOADING A SINGLE FILE');
  const [fontSize, setFontSize] = useState(44);
  const [topY, setTopY] = useState(DEFAULT_TOP_Y);
  const [bottomY, setBottomY] = useState(DEFAULT_BOTTOM_Y);
  const [dragging, setDragging] = useState<CaptionId | null>(null);
  const [hoverBand, setHoverBand] = useState<CaptionId | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bandsRef = useRef<{ top: TextBand | null; bottom: TextBand | null }>({ top: null, bottom: null });
  const dragStateRef = useRef<{ id: CaptionId; startClientY: number; startPct: number; canvasH: number; maxTopPx: number } | null>(null);

  const onFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setSaved(false);
    try {
      setImgObj(await loadImageFromFile(f));
      setFile(f);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open this picture.');
    }
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !imgObj) return;
    const maxW = 800;
    const scale = Math.min(1, maxW / imgObj.naturalWidth);
    c.width = Math.round(imgObj.naturalWidth * scale);
    c.height = Math.round(imgObj.naturalHeight * scale);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(imgObj, 0, 0, c.width, c.height);

    const effSize = Math.max(16, Math.min(fontSize, Math.round(c.width * 0.12)));
    ctx.font = `900 ${effSize}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(3, effSize * 0.14);
    ctx.lineJoin = 'round';
    const maxLineW = Math.max(100, c.width - 36);
    const lineH = effSize * 1.15;
    const padPx = 12;

    if (topText.trim()) {
      const lines = wrapCanvasText((s) => ctx.measureText(s).width, topText.toUpperCase(), maxLineW);
      const blockTop = computeMemeTextBlockY(topY, c.height, lines.length, lineH, padPx);
      const blockH = lines.length * lineH;
      lines.forEach((line, i) => {
        const y = blockTop + i * lineH;
        ctx.strokeText(line, c.width / 2, y);
        ctx.fillText(line, c.width / 2, y);
      });
      bandsRef.current.top = {
        topPx: blockTop,
        bottomPx: blockTop + blockH,
        maxTopPx: Math.max(1, c.height - padPx * 2 - blockH),
      };
    } else {
      bandsRef.current.top = null;
    }

    if (bottomText.trim()) {
      const lines = wrapCanvasText((s) => ctx.measureText(s).width, bottomText.toUpperCase(), maxLineW);
      const blockTop = computeMemeTextBlockY(bottomY, c.height, lines.length, lineH, padPx);
      const blockH = lines.length * lineH;
      lines.forEach((line, i) => {
        const y = blockTop + i * lineH;
        ctx.strokeText(line, c.width / 2, y);
        ctx.fillText(line, c.width / 2, y);
      });
      bandsRef.current.bottom = {
        topPx: blockTop,
        bottomPx: blockTop + blockH,
        maxTopPx: Math.max(1, c.height - padPx * 2 - blockH),
      };
    } else {
      bandsRef.current.bottom = null;
    }
  }, [imgObj, topText, bottomText, fontSize, topY, bottomY]);

  const hitTestCaption = (clientY: number): CaptionId | null => {
    const c = canvasRef.current;
    if (!c) return null;
    const rect = c.getBoundingClientRect();
    if (rect.height <= 0) return null;
    const yCanvas = ((clientY - rect.top) / rect.height) * c.height;
    const hitPad = 14;
    const bottom = bandsRef.current.bottom;
    if (bottom && yCanvas >= bottom.topPx - hitPad && yCanvas <= bottom.bottomPx + hitPad) return 'bottom';
    const top = bandsRef.current.top;
    if (top && yCanvas >= top.topPx - hitPad && yCanvas <= top.bottomPx + hitPad) return 'top';
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const hit = hitTestCaption(e.clientY);
    if (!hit) return;
    const band = bandsRef.current[hit];
    if (!band) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(hit);
    setSaved(false);
    dragStateRef.current = {
      id: hit,
      startClientY: e.clientY,
      startPct: hit === 'top' ? topY : bottomY,
      canvasH: c.height,
      maxTopPx: band.maxTopPx,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    const c = canvasRef.current;
    if (!drag || !c) {
      setHoverBand(hitTestCaption(e.clientY));
      return;
    }
    const rect = c.getBoundingClientRect();
    if (rect.height <= 0) return;
    const deltaCanvasPx = ((e.clientY - drag.startClientY) / rect.height) * drag.canvasH;
    const deltaPct = (deltaCanvasPx / Math.max(1, drag.maxTopPx)) * 100;
    const nextPct = clampMemeYPercent(drag.startPct + deltaPct);
    if (drag.id === 'top') setTopY(nextPct);
    else setBottomY(nextPct);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if capture already released
      }
      dragStateRef.current = null;
      setDragging(null);
    }
  };

  const resetPositions = () => {
    setTopY(DEFAULT_TOP_Y);
    setBottomY(DEFAULT_BOTTOM_Y);
    setSaved(false);
  };

  const positionsChanged = topY !== DEFAULT_TOP_Y || bottomY !== DEFAULT_BOTTOM_Y;

  const download = async () => {
    if (!canvasRef.current || !imgObj) return;
    setError('');
    try {
      downloadBlob(await canvasToBlob(canvasRef.current, 'image/png', 1), 'meme.png');
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save meme.');
    }
  };

  return (
    <ToolLayout title="Meme Maker" summary="Add bold classic captions and slide them up or down anywhere on your photo.">
      <StepSection step={1} title="Add picture">
        <DropZone accept="image/*" label="Drop a funny photo here" onFiles={onFile} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setImgObj(null); setSaved(false); }} />}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Add and position captions">
        <div className="space-y-5 max-w-xl">
          <div className="space-y-2">
            <label className="block font-bold">
              Top text
              <input value={topText} onChange={(e) => { setTopText(e.target.value); setSaved(false); }} className="sketch-input mt-1" />
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="flex-1 min-w-0 text-sm font-semibold text-[var(--tb-ink-muted)]">
                Top position: {topY}%
                <input
                  type="range"
                  aria-label="Top text vertical position"
                  min={0}
                  max={100}
                  value={topY}
                  onChange={(e) => { setTopY(clampMemeYPercent(Number(e.target.value))); setSaved(false); }}
                  className="w-full min-h-[40px]"
                />
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Move top text up"
                  onClick={() => { setTopY((v) => clampMemeYPercent(v - NUDGE_STEP)); setSaved(false); }}
                  className="sketch-btn px-3 min-h-[44px]"
                  disabled={topY <= 0}
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  Up
                </button>
                <button
                  type="button"
                  aria-label="Move top text down"
                  onClick={() => { setTopY((v) => clampMemeYPercent(v + NUDGE_STEP)); setSaved(false); }}
                  className="sketch-btn px-3 min-h-[44px]"
                  disabled={topY >= 100}
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  Down
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-bold">
              Bottom text
              <input value={bottomText} onChange={(e) => { setBottomText(e.target.value); setSaved(false); }} className="sketch-input mt-1" />
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="flex-1 min-w-0 text-sm font-semibold text-[var(--tb-ink-muted)]">
                Bottom position: {bottomY}%
                <input
                  type="range"
                  aria-label="Bottom text vertical position"
                  min={0}
                  max={100}
                  value={bottomY}
                  onChange={(e) => { setBottomY(clampMemeYPercent(Number(e.target.value))); setSaved(false); }}
                  className="w-full min-h-[40px]"
                />
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Move bottom text up"
                  onClick={() => { setBottomY((v) => clampMemeYPercent(v - NUDGE_STEP)); setSaved(false); }}
                  className="sketch-btn px-3 min-h-[44px]"
                  disabled={bottomY <= 0}
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  Up
                </button>
                <button
                  type="button"
                  aria-label="Move bottom text down"
                  onClick={() => { setBottomY((v) => clampMemeYPercent(v + NUDGE_STEP)); setSaved(false); }}
                  className="sketch-btn px-3 min-h-[44px]"
                  disabled={bottomY >= 100}
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  Down
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <label className="block flex-1 min-w-[200px] font-bold">
              Text size: {fontSize}px
              <input type="range" min={20} max={90} value={fontSize} onChange={(e) => { setFontSize(Number(e.target.value)); setSaved(false); }} className="w-full min-h-[44px]" />
            </label>
            {positionsChanged && (
              <button type="button" onClick={resetPositions} className="sketch-btn min-h-[44px]">
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset positions
              </button>
            )}
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title="Preview and save">
        {imgObj ? (
          <div className="space-y-4">
            <p className="m-0 text-sm text-[var(--tb-ink-muted)]">
              Tip: drag either caption up or down directly on the preview, or use the controls above.
            </p>
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={() => { if (!dragging) setHoverBand(null); }}
              className={`max-w-full rounded-xl border-2 border-[var(--tb-border)] touch-none ${dragging ? 'cursor-grabbing' : hoverBand ? 'cursor-grab' : 'cursor-default'}`}
            />
            <div>
              <button type="button" onClick={download} className="sketch-btn sketch-btn-primary">
                <Download className="w-5 h-5" aria-hidden="true" />
                Download Meme PNG
              </button>
            </div>
            {saved && <SuccessBanner message="Meme saved!" />}
          </div>
        ) : (
          <p className="m-0 text-[var(--tb-ink-muted)]">Add a picture above to see your live meme preview.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
