import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { ArrowDown, ArrowUp, Download, FileText, Trash2 } from 'lucide-react';
import { DropZone, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob, loadImageFromFile, normalizeImageFile } from '../../utils/fileHelpers';
import { wrapCanvasText } from '../../utils/imageUtils';
import { chunkIntoPages, computePolaroidA4Layout, computeSinglePolaroidLayout } from '../../utils/printLayout';

interface PolaroidPhoto {
  id: string;
  file: File;
  thumbUrl: string;
  caption: string;
}

interface GeneratedPage {
  blob: Blob;
  url: string;
  pageNumber: number;
  pdfWidthPt: number;
  pdfHeightPt: number;
}

let photoSeq = 0;

export default function ImagePolaroid() {
  const [items, setItems] = useState<PolaroidPhoto[]>([]);
  const [fontStyle, setFontStyle] = useState<'hand' | 'clean'>('hand');
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [showShadow, setShowShadow] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [pages, setPages] = useState<GeneratedPage[]>([]);
  const [error, setError] = useState('');
  const cancelledRef = useRef(false);
  const itemsRef = useRef<PolaroidPhoto[]>([]);
  const pagesRef = useRef<GeneratedPage[]>([]);

  itemsRef.current = items;
  pagesRef.current = pages;

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.thumbUrl));
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, []);

  const clearPages = () => {
    setPages((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.url));
      return [];
    });
  };

  const addFiles = async (incoming: File[]) => {
    if (incoming.length === 0) return;
    setError('');
    clearPages();
    const added: PolaroidPhoto[] = [];
    for (const raw of incoming) {
      let thumbFile = raw;
      try {
        thumbFile = await normalizeImageFile(raw);
      } catch {
        // Keep original file; error will surface clearly when rendering
      }
      added.push({
        id: `pol-${++photoSeq}`,
        file: raw,
        thumbUrl: URL.createObjectURL(thumbFile),
        caption: '',
      });
    }
    setItems((prev) => [...prev, ...added]);
  };

  const removeItem = (id: string) => {
    clearPages();
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.thumbUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    clearPages();
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const updateCaption = (id: string, caption: string) => {
    clearPages();
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, caption } : it)));
  };

  const generatePages = async () => {
    if (items.length === 0) return;
    cancelledRef.current = false;
    setError('');
    clearPages();
    setProgress(5);

    try {
      // Ensure bundled Patrick Hand / Atkinson fonts are loaded before drawing on canvas
      if (document.fonts && typeof document.fonts.ready === 'object') {
        try {
          await document.fonts.load('400 40px "Patrick Hand"');
          await document.fonts.ready;
        } catch {
          // Fallback to system font silently
        }
      }

      const isSingle = items.length === 1;
      const singleImg = isSingle ? await loadImageFromFile(items[0].file) : null;
      const layout = isSingle && singleImg
        ? computeSinglePolaroidLayout(singleImg.naturalWidth, singleImg.naturalHeight, fitMode)
        : computePolaroidA4Layout();
      const groups = isSingle ? [items] : chunkIntoPages(items, 4);
      const rendered: GeneratedPage[] = [];

      for (let pageIdx = 0; pageIdx < groups.length; pageIdx++) {
        if (cancelledRef.current) {
          rendered.forEach((p) => URL.revokeObjectURL(p.url));
          return;
        }

        const group = groups[pageIdx];
        const canvas = document.createElement('canvas');
        canvas.width = layout.pageWidth;
        canvas.height = layout.pageHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable on this device.');

        // Pure white sheet background leaving clean space on all sides
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let slotIdx = 0; slotIdx < group.length; slotIdx++) {
          const item = group[slotIdx];
          const slot = layout.slots[slotIdx];
          const img = isSingle && singleImg ? singleImg : await loadImageFromFile(item.file);
          if (cancelledRef.current) {
            rendered.forEach((p) => URL.revokeObjectURL(p.url));
            return;
          }

          // Optional gentle Polaroid paper drop shadow
          ctx.save();
          if (showShadow) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
            ctx.shadowBlur = 24;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 8;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(slot.card.x, slot.card.y, slot.card.width, slot.card.height);
          ctx.restore();

          // Optional light dashed cut guide around each Polaroid frame
          if (showCutGuides) {
            ctx.save();
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 2;
            ctx.setLineDash([10, 8]);
            ctx.strokeRect(slot.card.x, slot.card.y, slot.card.width, slot.card.height);
            ctx.restore();
          }

          // Draw photo inside frame (neutral light backing if 'contain' leaves bars)
          ctx.save();
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(slot.photo.x, slot.photo.y, slot.photo.width, slot.photo.height);
          ctx.beginPath();
          ctx.rect(slot.photo.x, slot.photo.y, slot.photo.width, slot.photo.height);
          ctx.clip();

          if (fitMode === 'cover') {
            const scale = Math.max(
              slot.photo.width / img.naturalWidth,
              slot.photo.height / img.naturalHeight
            );
            const sw = slot.photo.width / scale;
            const sh = slot.photo.height / scale;
            const sx = (img.naturalWidth - sw) / 2;
            const sy = (img.naturalHeight - sh) / 2;
            ctx.drawImage(
              img,
              sx, sy, sw, sh,
              slot.photo.x, slot.photo.y, slot.photo.width, slot.photo.height
            );
          } else {
            const scale = Math.min(
              slot.photo.width / img.naturalWidth,
              slot.photo.height / img.naturalHeight
            );
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            const dx = slot.photo.x + (slot.photo.width - dw) / 2;
            const dy = slot.photo.y + (slot.photo.height - dh) / 2;
            ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, dx, dy, dw, dh);
          }
          ctx.restore();

          // Very subtle inner edge border around photo window for classic Polaroid crispness
          ctx.save();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(slot.photo.x, slot.photo.y, slot.photo.width, slot.photo.height);
          ctx.restore();

          // Optional caption text centered in the white chin below the photo
          const text = item.caption.trim();
          if (text) {
            ctx.save();
            const family = fontStyle === 'hand'
              ? '"Patrick Hand", "Comic Sans MS", cursive, sans-serif'
              : '"Atkinson Hyperlegible", Arial, sans-serif';
            const fontSize = isSingle
              ? (fontStyle === 'hand' ? 66 : 52)
              : (fontStyle === 'hand' ? 42 : 34);
            ctx.font = `400 ${fontSize}px ${family}`;
            ctx.fillStyle = '#1f2937';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const maxW = slot.captionBox.width - 16;
            const lines = wrapCanvasText((s) => ctx.measureText(s).width, text, maxW).slice(0, 3);
            const lineHeight = Math.round(fontSize * 1.25);
            const totalTextH = lines.length * lineHeight;
            const centerX = slot.captionBox.x + slot.captionBox.width / 2;
            let curY = slot.captionBox.y + (slot.captionBox.height - totalTextH) / 2 + lineHeight / 2;
            for (const line of lines) {
              ctx.fillText(line, centerX, curY);
              curY += lineHeight;
            }
            ctx.restore();
          }
        }

        const blob = await canvasToBlob(canvas, 'image/png', 1);
        rendered.push({
          blob,
          url: URL.createObjectURL(blob),
          pageNumber: pageIdx + 1,
          pdfWidthPt: layout.pdfWidthPt,
          pdfHeightPt: layout.pdfHeightPt,
        });

        setProgress(Math.round(((pageIdx + 1) / groups.length) * 95));
      }

      setProgress(100);
      setPages(rendered);
    } catch (e) {
      if (!cancelledRef.current) {
        setError(e instanceof Error ? e.message : 'Could not create Polaroid sheets.');
      }
    } finally {
      setProgress(null);
    }
  };

  const downloadPdf = async () => {
    if (pages.length === 0) return;
    setError('');
    try {
      const pdf = await PDFDocument.create();
      for (const pageItem of pages) {
        const bytes = new Uint8Array(await pageItem.blob.arrayBuffer());
        const png = await pdf.embedPng(bytes);
        const page = pdf.addPage([pageItem.pdfWidthPt, pageItem.pdfHeightPt]);
        page.drawImage(png, { x: 0, y: 0, width: pageItem.pdfWidthPt, height: pageItem.pdfHeightPt });
      }
      const pdfBytes = await pdf.save();
      downloadBlob(
        new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
        items.length === 1 ? 'polaroid-single.pdf' : 'polaroid-a4-sheet.pdf'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create PDF.');
    }
  };

  const downloadImages = async () => {
    if (pages.length === 0) return;
    if (pages.length === 1) {
      downloadBlob(pages[0].blob, items.length === 1 ? 'polaroid-single.png' : 'polaroid-a4-page-1.png');
      return;
    }
    const zip = new JSZip();
    pages.forEach((p) => {
      zip.file(`polaroid-a4-page-${p.pageNumber}.png`, p.blob);
    });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, 'polaroid-a4-pages.zip');
  };

  const isSingleMode = items.length === 1;
  const pageCount = items.length > 0 ? Math.ceil(items.length / 4) : 0;

  return (
    <ToolLayout
      title="Polaroid"
      summary="Upload 1 photo for a perfectly fitted Polaroid frame, or 2+ photos arranged 4 per printable A4 page."
    >
      <StepSection step={1} title="Add photos & optional captions">
        <DropZone
          multiple
          accept="image/*"
          label="Drop 1 or more photos here (JPG, PNG, HEIC)"
          onFiles={addFiles}
        />

        {items.length > 0 && (
          <div className="mt-4 space-y-3">
            <p className="m-0 text-sm font-bold text-[var(--tb-ink-muted)]">
              {isSingleMode
                ? '1 photo → 1 fitted Polaroid frame (sized to match your photo, no 2×2 empty grid)'
                : `${items.length} photos → ${pageCount} A4 ${pageCount === 1 ? 'page' : 'pages'} (4 Polaroids per page, white room on all sides)`}
            </p>
            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border-2 border-[var(--tb-border)] bg-[var(--tb-surface)]"
                >
                  <img
                    src={item.thumbUrl}
                    alt={`Photo ${idx + 1}`}
                    className="w-20 h-20 object-cover rounded-lg border border-[var(--tb-border)] shrink-0 bg-white"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold mb-1 truncate">
                      {idx + 1}. {item.file.name}
                    </div>
                    <input
                      type="text"
                      value={item.caption}
                      onChange={(e) => updateCaption(item.id, e.target.value)}
                      placeholder="Optional caption below photo..."
                      aria-label={`Caption for photo ${idx + 1}`}
                      maxLength={80}
                      className="sketch-input text-base"
                    />
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move photo ${idx + 1} earlier`}
                      className="sketch-btn px-3"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === items.length - 1}
                      aria-label={`Move photo ${idx + 1} later`}
                      className="sketch-btn px-3"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="sketch-btn px-3"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </StepSection>

      <StepSection step={2} title="Frame options">
        <div className="space-y-4 max-w-2xl">
          <div>
            <div className="font-bold mb-2">Caption font</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setFontStyle('hand'); clearPages(); }}
                className={`sketch-btn ${fontStyle === 'hand' ? 'sketch-btn-primary' : ''}`}
              >
                Handwritten (Patrick Hand)
              </button>
              <button
                type="button"
                onClick={() => { setFontStyle('clean'); clearPages(); }}
                className={`sketch-btn ${fontStyle === 'clean' ? 'sketch-btn-primary' : ''}`}
              >
                Clean print
              </button>
            </div>
          </div>

          <div>
            <div className="font-bold mb-2">Photo fit inside frame</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setFitMode('cover'); clearPages(); }}
                className={`sketch-btn ${fitMode === 'cover' ? 'sketch-btn-primary' : ''}`}
              >
                Fill frame (neat crop)
              </button>
              <button
                type="button"
                onClick={() => { setFitMode('contain'); clearPages(); }}
                className={`sketch-btn ${fitMode === 'contain' ? 'sketch-btn-primary' : ''}`}
              >
                Show full photo
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 font-bold min-h-[48px] cursor-pointer">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => { setShowCutGuides(e.target.checked); clearPages(); }}
                className="w-5 h-5"
              />
              Show faint cut guides
            </label>
            <label className="inline-flex items-center gap-2 font-bold min-h-[48px] cursor-pointer">
              <input
                type="checkbox"
                checked={showShadow}
                onChange={(e) => { setShowShadow(e.target.checked); clearPages(); }}
                className="w-5 h-5"
              />
              Soft frame shadow
            </label>
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title={isSingleMode ? 'Create & download Polaroid' : 'Create & download A4 sheets'}>
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress
              progress={progress}
              label={isSingleMode ? 'Fitting Polaroid frame...' : 'Arranging Polaroids on A4 pages...'}
              onCancel={() => { cancelledRef.current = true; setProgress(null); }}
            />
          </div>
        )}
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <button
          type="button"
          onClick={generatePages}
          disabled={items.length === 0 || progress !== null}
          className="sketch-btn sketch-btn-primary"
        >
          {isSingleMode ? 'Create Polaroid' : `Create Polaroid ${pageCount > 1 ? 'pages' : 'page'}`}
        </button>

        {pages.length > 0 && (
          <div className="mt-5 space-y-4">
            <SuccessBanner
              message={
                isSingleMode
                  ? 'Ready! Fitted single Polaroid created.'
                  : `Ready! ${pages.length} printable A4 ${pages.length === 1 ? 'page' : 'pages'} created.`
              }
            />
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={downloadPdf} className="sketch-btn sketch-btn-primary">
                <FileText className="w-5 h-5" aria-hidden="true" />
                {isSingleMode ? 'Download Print-Ready PDF' : 'Download Print-Ready A4 PDF'}
              </button>
              <button type="button" onClick={downloadImages} className="sketch-btn">
                <Download className="w-5 h-5" aria-hidden="true" />
                {isSingleMode
                  ? 'Download Polaroid PNG'
                  : pages.length === 1
                    ? 'Download A4 PNG'
                    : 'Download All PNGs (ZIP)'}
              </button>
            </div>

            <div className={isSingleMode ? 'pt-2 max-w-sm mx-auto' : 'grid sm:grid-cols-2 gap-4 pt-2'}>
              {pages.map((p) => (
                <figure key={p.pageNumber} className="m-0 space-y-1">
                  <figcaption className="text-sm font-bold text-[var(--tb-ink-muted)]">
                    {isSingleMode ? 'Fitted single Polaroid' : `A4 Page ${p.pageNumber} of ${pages.length}`}
                  </figcaption>
                  <img
                    src={p.url}
                    alt={isSingleMode ? 'Fitted Polaroid preview' : `Polaroid A4 page ${p.pageNumber}`}
                    className="w-full rounded-xl border-2 border-[var(--tb-border)] bg-white"
                  />
                </figure>
              ))}
            </div>
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
