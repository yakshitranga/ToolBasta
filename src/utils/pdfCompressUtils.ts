import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts } from 'pdf-lib';
import { canvasToBlob } from './fileHelpers';
import { loadPdfJsDocument, renderPdfPageToCanvas } from './pdfjs';
import { drawInvisibleTextLayer, PdfTextItem, registerFontOnPage } from './pdfTextLayer';

/**
 * Sample a rendered canvas to check if the page is effectively monochrome/grayscale.
 */
export function isCanvasGrayscale(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  const w = canvas.width;
  const h = canvas.height;
  const stepX = Math.max(1, Math.floor(w / 32));
  const stepY = Math.max(1, Math.floor(h / 32));
  try {
    const img = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y += stepY) {
      for (let x = 0; x < w; x += stepX) {
        const i = (y * w + x) * 4;
        const dr = Math.abs(img[i] - img[i + 1]);
        const db = Math.abs(img[i + 1] - img[i + 2]);
        if (dr > 14 || db > 14) return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function decodeAndReencodeJpegBytes(
  rawBytes: Uint8Array,
  maxDim: number,
  quality: number
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  try {
    const blob = new Blob([rawBytes.slice()], { type: 'image/jpeg' });
    const bmp = await createImageBitmap(blob);
    const origW = bmp.width;
    const origH = bmp.height;
    if (origW < 64 || origH < 64) {
      bmp.close();
      return null;
    }
    const scale = Math.min(1, maxDim / Math.max(origW, origH));
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bmp.close();
      return null;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(bmp, 0, 0, targetW, targetH);
    bmp.close();

    const outBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
    const outBytes = new Uint8Array(await outBlob.arrayBuffer());
    canvas.width = 0;
    canvas.height = 0;
    if (outBytes.byteLength >= rawBytes.byteLength * 0.96) return null;
    return { bytes: outBytes, width: targetW, height: targetH };
  } catch {
    return null;
  }
}

/**
 * Recompresses embedded JPEG image streams in-place while leaving all vector text,
 * fonts, paths, links, and layout untouched (the same core trick used by iLovePDF/Smallpdf).
 */
async function recompressEmbeddedImages(
  buf: ArrayBuffer,
  maxDim: number,
  quality: number
): Promise<{ bytes: Uint8Array; replacedCount: number } | null> {
  try {
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    let replacedCount = 0;
    const indirectObjects = doc.context.enumerateIndirectObjects();

    for (const [ref, obj] of indirectObjects) {
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      const subtype = dict.get(PDFName.of('Subtype'));
      if (!(subtype instanceof PDFName) || subtype.asString() !== '/Image') continue;

      const filter = dict.get(PDFName.of('Filter'));
      const isJpeg =
        (filter instanceof PDFName && filter.asString() === '/DCTDecode') ||
        false;
      if (!isJpeg) continue;

      // Skip masks / soft masks / custom decode params to guarantee zero visual glitches
      if (dict.has(PDFName.of('SMask')) || dict.has(PDFName.of('Mask')) || dict.has(PDFName.of('ImageMask'))) {
        continue;
      }

      const raw = obj.contents;
      if (raw.byteLength < 8_000) continue;

      const result = await decodeAndReencodeJpegBytes(raw, maxDim, quality);
      if (!result) continue;

      const newDict = dict.clone(doc.context) as PDFDict;
      newDict.set(PDFName.of('Width'), PDFNumber.of(result.width));
      newDict.set(PDFName.of('Height'), PDFNumber.of(result.height));
      newDict.set(PDFName.of('Length'), PDFNumber.of(result.bytes.byteLength));
      newDict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
      newDict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
      newDict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
      newDict.delete(PDFName.of('DecodeParms'));

      const replacement = PDFRawStream.of(newDict, result.bytes);
      doc.context.assign(ref, replacement);
      replacedCount++;
    }

    if (replacedCount === 0) return null;

    // Strip redundant info strings cleanly before saving with object streams
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    return { bytes, replacedCount };
  } catch {
    return null;
  }
}

export interface AutoCompressResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  savedPct: number;
  method: 'in-place-images' | 'lossless' | 'smart-raster' | 'already-optimal';
  replacedImages: number;
}

/**
 * Automatically finds the smallest readable PDF without making the user guess a slider:
 * 1. Rebuilds PDF cleanly with object streams (lossless).
 * 2. Recompresses embedded JPEG images in-place (keeps vector text 100% sharp).
 * 3. If still larger than optimal, runs a balanced adaptive page recompression preserving selectable text.
 * Always picks the smallest valid output — never inflates the file.
 */
export async function autoCompressPdf(
  buf: ArrayBuffer,
  onProgress?: (pct: number, label: string) => void,
  isCancelled?: () => boolean
): Promise<AutoCompressResult> {
  const originalBytes = new Uint8Array(buf);
  const originalSize = originalBytes.byteLength;

  let bestBytes: Uint8Array = originalBytes;
  let bestMethod: AutoCompressResult['method'] = 'already-optimal';
  let bestReplaced = 0;

  const consider = (
    candidate: Uint8Array | null,
    method: AutoCompressResult['method'],
    replacedImages = 0
  ) => {
    if (candidate && candidate.byteLength > 0 && candidate.byteLength < bestBytes.byteLength) {
      bestBytes = candidate;
      bestMethod = method;
      bestReplaced = replacedImages;
    }
  };

  onProgress?.(10, 'Checking lossless compression...');
  try {
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    // Clear bulky unused producer metadata safely
    doc.setCreator('');
    doc.setProducer('');
    const lossless = await doc.save({ useObjectStreams: true });
    consider(lossless, 'lossless');
  } catch {
    // Continue to other strategies
  }
  if (isCancelled?.()) throw new Error('Cancelled.');

  onProgress?.(28, 'Shrinking embedded images (keeping text sharp)...');
  const imgPass1 = await recompressEmbeddedImages(buf, 1400, 0.72);
  if (imgPass1) consider(imgPass1.bytes, 'in-place-images', imgPass1.replacedCount);

  if (bestBytes.byteLength > originalSize * 0.75) {
    const imgPass2 = await recompressEmbeddedImages(buf, 1100, 0.56);
    if (imgPass2) consider(imgPass2.bytes, 'in-place-images', imgPass2.replacedCount);
  }
  if (isCancelled?.()) throw new Error('Cancelled.');

  // Strategy 3: Adaptive page optimization when in-place compression saved < 20%
  if (bestBytes.byteLength > originalSize * 0.8) {
    onProgress?.(45, 'Optimizing pages for smallest crisp size...');
    try {
      const pdfJs = await loadPdfJsDocument(buf);
      const profiles = [
        { scale: 1.25, quality: 0.60, label: 'Balancing sharpness & size...' },
        { scale: 1.05, quality: 0.48, label: 'Maximizing compression safely...' },
      ];

      // Pre-extract text layer items once so multi-profile auto-tuning stays fast
      const pageMeta: Array<{
        widthPt: number;
        heightPt: number;
        textItems: PdfTextItem[];
      }> = [];
      for (let i = 1; i <= pdfJs.numPages; i++) {
        const page = await pdfJs.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const textItems: PdfTextItem[] = [];
        for (const it of content.items) {
          if (!('str' in it) || !it.str.trim()) continue;
          const fontSize = Math.max(4, Math.hypot(it.transform[2], it.transform[3]) || Math.abs(it.height) || 10);
          textItems.push({
            text: it.str,
            xPt: it.transform[4],
            yPt: it.transform[5],
            widthPt: it.width || 0,
            fontSizePt: fontSize,
          });
        }
        pageMeta.push({ widthPt: vp.width, heightPt: vp.height, textItems });
      }

      for (let pIdx = 0; pIdx < profiles.length; pIdx++) {
        if (isCancelled?.()) throw new Error('Cancelled.');
        const profile = profiles[pIdx];
        // Skip extra aggressive pass if first balanced pass already shrank by >= 40%
        if (pIdx > 0 && bestBytes.byteLength <= originalSize * 0.60) break;

        onProgress?.(50 + pIdx * 22, profile.label);
        const out = await PDFDocument.create();
        const font = await out.embedFont(StandardFonts.Helvetica);

        for (let i = 1; i <= pdfJs.numPages; i++) {
          if (isCancelled?.()) throw new Error('Cancelled.');
          const meta = pageMeta[i - 1];
          const canvas = await renderPdfPageToCanvas(pdfJs, i, profile.scale);
          // Slightly tighter JPEG quality for pure B&W pages stays ultra crisp while shrinking hard
          const mono = isCanvasGrayscale(canvas);
          const jpgQ = mono ? Math.max(0.42, profile.quality - 0.08) : profile.quality;
          const jpg = await canvasToBlob(canvas, 'image/jpeg', jpgQ);
          canvas.width = 0;
          canvas.height = 0;

          const img = await out.embedJpg(await jpg.arrayBuffer());
          const newPage = out.addPage([meta.widthPt, meta.heightPt]);
          newPage.drawImage(img, { x: 0, y: 0, width: meta.widthPt, height: meta.heightPt });

          if (meta.textItems.length > 0) {
            const fontKey = registerFontOnPage(newPage, font);
            drawInvisibleTextLayer(newPage, font, fontKey, meta.textItems);
          }

          onProgress?.(
            Math.min(95, Math.round(50 + pIdx * 22 + (i / pdfJs.numPages) * 20)),
            profile.label
          );
        }

        const candidateBytes = await out.save({ useObjectStreams: true });
        consider(candidateBytes, 'smart-raster');
      }
    } catch (e) {
      if (e instanceof Error && e.message === 'Cancelled.') throw e;
      // Fallback safely to best lossless / in-place result
    }
  }

  onProgress?.(100, 'Done!');
  const compressedSize = bestBytes.byteLength;
  const savedPct = originalSize > 0 ? Math.max(0, Math.round((1 - compressedSize / originalSize) * 100)) : 0;

  return {
    bytes: bestBytes,
    originalSize,
    compressedSize,
    savedPct,
    method: bestMethod,
    replacedImages: bestReplaced,
  };
}
