import html2canvas from 'html2canvas';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { drawInvisibleTextLayer, PdfTextItem, registerFontOnPage } from './pdfTextLayer';

const A4_W_PT = 595.28;
const A4_H_PT = 841.89;
const PX_TO_PT = 72 / 96;

interface DomBoxRect {
  leftPx: number;
  topPx: number;
  widthPx: number;
  heightPx: number;
}

interface DomTextRect extends DomBoxRect {
  text: string;
  fontSizePx: number;
  spaceBefore?: boolean;
  spaceAfter?: boolean;
}

/**
 * Strip illegal XML 1.0 control characters (e.g. \x0b vertical tab, \x0c form feed)
 * that real Word documents sometimes contain and that break SVG <foreignObject> XML parsing.
 */
export function stripInvalidXmlChars(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ');
}

/**
 * Remove @font-face rules referencing external or blob: URLs because SVG image contexts
 * cannot fetch subresources outside inline data: URIs.
 */
export function stripNonDataFontFaces(cssText: string): string {
  return cssText.replace(/@font-face\s*\{[^}]*\}/gi, (block) => {
    const urls = Array.from(block.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)).map((m) => m[2].trim());
    if (urls.length === 0) return block;
    const allInlineData = urls.every((u) => /^data:/i.test(u));
    return allInlineData ? block : '';
  });
}

/**
 * Convert CSS `clip-path: rect(top% right% bottom% left%)` (emitted by docx-preview for cropped images)
 * into universally supported `inset(top% rightInset% bottomInset% left%)`.
 */
export function convertCssRectToInset(clipPath: string): string {
  const m = clipPath.trim().match(/^rect\(\s*([-\d.]+)%\s+([-\d.]+)%\s+([-\d.]+)%\s+([-\d.]+)%\s*\)$/i);
  if (!m) return clipPath;
  const top = parseFloat(m[1]);
  const right = parseFloat(m[2]);
  const bottom = parseFloat(m[3]);
  const left = parseFloat(m[4]);
  if (![top, right, bottom, left].every(Number.isFinite)) return clipPath;
  const rInset = Math.max(0, Math.min(100, 100 - right));
  const bInset = Math.max(0, Math.min(100, 100 - bottom));
  return `inset(${top.toFixed(2)}% ${rInset.toFixed(2)}% ${bInset.toFixed(2)}% ${left.toFixed(2)}%)`;
}

/**
 * Sniff image MIME from a base64-encoded data URL when docx-preview's case-sensitive
 * [Content_Types].xml lookup emits `data:;base64,...` or `data:application/octet-stream;base64,...`.
 */
export function fixDataUrlMime(src: string): string {
  const match = src.match(/^data:([^;,]*)(;base64,)(.+)$/is);
  if (!match) return src;
  const mime = match[1].trim().toLowerCase();
  if (mime && mime !== 'application/octet-stream') return src;
  const b64Head = match[3].replace(/\s+/g, '').slice(0, 64);
  if (b64Head.startsWith('iVBORw0KGgo')) return `data:image/png;base64,${match[3]}`;
  if (b64Head.startsWith('/9j/')) return `data:image/jpeg;base64,${match[3]}`;
  if (b64Head.startsWith('R0lGOD')) return `data:image/gif;base64,${match[3]}`;
  if (b64Head.startsWith('UklGR')) return `data:image/webp;base64,${match[3]}`;
  if (b64Head.startsWith('Qk')) return `data:image/bmp;base64,${match[3]}`;
  if (b64Head.startsWith('PHN2Zy') || b64Head.startsWith('PD94bWw')) return `data:image/svg+xml;base64,${match[3]}`;
  return src;
}

/**
 * Half-open interval membership check so text lines sitting right on a page-slice
 * boundary are NEVER emitted twice across adjacent PDF pages.
 */
export function isMidYInSlice(
  midY: number,
  sliceTopPx: number,
  sliceBottomPx: number,
  isLastSlice: boolean
): boolean {
  if (midY < sliceTopPx) return false;
  return isLastSlice ? midY <= sliceBottomPx : midY < sliceBottomPx;
}

/**
 * Compute smart vertical page slice ranges for a tall continuous document canvas so
 * long Word sections without explicit page breaks split cleanly into standard PDF pages
 * instead of collapsing into one giant page or slicing through the middle of a line/image.
 */
export function computeSmartPageSlices(
  totalHeightPx: number,
  pageHeightPx: number,
  avoidRects: Array<{ topPx: number; bottomPx: number }>,
  padTopPx = 0,
  padBottomPx = 0
): Array<{ startPx: number; endPx: number; padTopPx: number }> {
  const safeTotal = Math.max(1, Math.ceil(totalHeightPx));
  const safePageH = Math.max(100, pageHeightPx);

  if (safeTotal <= safePageH * 1.06) {
    return [{ startPx: 0, endPx: safeTotal, padTopPx: 0 }];
  }

  const slices: Array<{ startPx: number; endPx: number; padTopPx: number }> = [];
  let cursor = 0;

  while (cursor < safeTotal - 2) {
    const isFirst = slices.length === 0;
    const curPadTop = isFirst ? 0 : Math.min(padTopPx, safePageH * 0.14);
    const curPadBottom = Math.min(padBottomPx, safePageH * 0.14);
    const maxContentH = Math.max(
      safePageH * 0.55,
      safePageH - curPadTop - (isFirst ? Math.min(curPadBottom, safePageH * 0.06) : curPadBottom)
    );
    let targetEnd = cursor + maxContentH;

    if (targetEnd >= safeTotal) {
      slices.push({ startPx: cursor, endPx: safeTotal, padTopPx: curPadTop });
      break;
    }

    // Snap upward out of ANY intersecting text line or image inside the bottom window.
    // Loop generously (up to 40 passes) so tightly spaced wrapped lines never exhaust passes mid-glyph!
    const minEnd = cursor + maxContentH * 0.68;
    for (let pass = 0; pass < 40; pass++) {
      let lowestCut = targetEnd;
      for (const r of avoidRects) {
        if (r.topPx < targetEnd && r.bottomPx > targetEnd && r.topPx > minEnd) {
          lowestCut = Math.min(lowestCut, Math.floor(r.topPx) - 1);
        }
      }
      if (lowestCut === targetEnd) break;
      targetEnd = Math.max(minEnd, lowestCut);
      if (targetEnd <= minEnd) break;
    }

    const endPx = Math.max(cursor + 24, Math.min(safeTotal, Math.round(targetEnd)));
    slices.push({ startPx: cursor, endPx, padTopPx: curPadTop });
    cursor = endPx;
  }

  return slices;
}

/**
 * Parse a CSS length string (pt, px, in, mm, cm) into CSS pixels.
 */
function parseCssLengthToPx(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = value.trim().match(/^([\d.]+)\s*(px|pt|in|mm|cm)?$/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = (m[2] || 'px').toLowerCase();
  if (unit === 'pt') return n * (96 / 72);
  if (unit === 'in') return n * 96;
  if (unit === 'mm') return n * (96 / 25.4);
  if (unit === 'cm') return n * (96 / 2.54);
  return n;
}

function isElementChainVisible(el: Element, root: Element, win: Window): boolean {
  let cur: Element | null = el;
  while (cur) {
    const tag = cur.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript') return false;
    const style = win.getComputedStyle(cur);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    if (cur === root) break;
    cur = cur.parentElement;
  }
  return true;
}

/**
 * Walk every visible text node inside `root` and extract per-line bounding rectangles
 * relative to `root`'s top-left corner using Range.getClientRects().
 */
function extractDomTextRects(root: HTMLElement, excludeEls?: Element[]): DomTextRect[] {
  const doc = root.ownerDocument || document;
  const win = doc.defaultView || window;
  const rootRect = root.getBoundingClientRect();
  if (rootRect.width <= 0 || rootRect.height <= 0) return [];

  const out: DomTextRect[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();

  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent) continue;
    if (excludeEls && excludeEls.some((ex) => ex.contains(parent))) continue;
    if (!isElementChainVisible(parent, root, win)) continue;
    const style = win.getComputedStyle(parent);

    const raw = node.textContent ?? '';
    if (!raw.trim()) continue;
    const fontSizePx = parseFloat(style.fontSize) || 14;

    range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
    if (rects.length === 0) continue;

    if (rects.length === 1) {
      const r = rects[0];
      out.push({
        text: raw.replace(/\s+/g, ' ').trim(),
        leftPx: r.left - rootRect.left,
        topPx: r.top - rootRect.top,
        widthPx: r.width,
        heightPx: r.height,
        fontSizePx,
        spaceBefore: /^\s/.test(raw),
        spaceAfter: /\s$/.test(raw),
      });
      continue;
    }

    const wordRegex = /\S+/g;
    let match: RegExpExecArray | null;
    const lines: Array<{ top: number; bottom: number; left: number; right: number; words: string[] }> = [];
    while ((match = wordRegex.exec(raw))) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const wRects = Array.from(range.getClientRects()).filter((r) => r.width > 0.3 && r.height > 0.3);
      if (wRects.length === 0) continue;
      const wr = wRects[0];
      const existing = lines.find((ln) => Math.abs(ln.top - wr.top) < fontSizePx * 0.6);
      if (existing) {
        existing.left = Math.min(existing.left, wr.left);
        existing.right = Math.max(existing.right, wr.right);
        existing.bottom = Math.max(existing.bottom, wr.bottom);
        existing.words.push(match[0]);
      } else {
        lines.push({
          top: wr.top,
          bottom: wr.bottom,
          left: wr.left,
          right: wr.right,
          words: [match[0]],
        });
      }
    }

    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      out.push({
        text: ln.words.join(' '),
        leftPx: ln.left - rootRect.left,
        topPx: ln.top - rootRect.top,
        widthPx: Math.max(1, ln.right - ln.left),
        heightPx: Math.max(1, ln.bottom - ln.top),
        fontSizePx,
        spaceBefore: li === 0 ? /^\s/.test(raw) : false,
        spaceAfter: li === lines.length - 1 ? /\s$/.test(raw) : false,
      });
    }
  }

  out.sort((a, b) => {
    if (Math.abs(a.topPx - b.topPx) < Math.min(a.fontSizePx, b.fontSizePx) * 0.5) {
      return a.leftPx - b.leftPx;
    }
    return a.topPx - b.topPx;
  });

  const merged: DomTextRect[] = [];
  for (const r of out) {
    const prev = merged[merged.length - 1];
    const sameLine =
      prev &&
      Math.abs((prev.topPx + prev.heightPx / 2) - (r.topPx + r.heightPx / 2)) <
        Math.max(prev.fontSizePx, r.fontSizePx) * 0.55;
    const gap = prev ? r.leftPx - (prev.leftPx + prev.widthPx) : Infinity;
    const refSize = prev ? Math.max(prev.fontSizePx, r.fontSizePx) : r.fontSizePx;

    if (prev && sameLine && gap >= -refSize * 0.3 && gap <= refSize * 0.9) {
      const needsSpace =
        Boolean(prev.spaceAfter) ||
        Boolean(r.spaceBefore) ||
        (gap > refSize * 0.08 &&
          !prev.text.endsWith(' ') &&
          !r.text.startsWith(' ') &&
          !/^[.,;:!?)\]]/.test(r.text));
      const sep = needsSpace ? ' ' : '';
      const newRight = Math.max(prev.leftPx + prev.widthPx, r.leftPx + r.widthPx);
      prev.text = `${prev.text}${sep}${r.text}`;
      prev.topPx = Math.min(prev.topPx, r.topPx);
      prev.heightPx = Math.max(prev.heightPx, r.heightPx);
      prev.widthPx = newRight - prev.leftPx;
      prev.fontSizePx = Math.max(prev.fontSizePx, r.fontSizePx);
      prev.spaceAfter = r.spaceAfter;
    } else {
      merged.push({ ...r });
    }
  }

  return merged;
}

function extractAvoidBreakRects(root: HTMLElement, textRects: DomTextRect[]): Array<{ topPx: number; bottomPx: number }> {
  const rootRect = root.getBoundingClientRect();
  // Exact line boxes (tiny +1px pad) so adjacent wrapped lines keep real whitespace gaps between them
  const out: Array<{ topPx: number; bottomPx: number }> = textRects.map((t) => ({
    topPx: t.topPx - 1,
    bottomPx: t.topPx + t.heightPx + 1,
  }));

  root.querySelectorAll<HTMLElement>('img, svg').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      out.push({
        topPx: r.top - rootRect.top - 2,
        bottomPx: r.bottom - rootRect.top + 2,
      });
    }
  });
  return out;
}

function rectsToPdfItems(
  rects: DomTextRect[],
  sliceTopPx: number,
  sliceBottomPx: number,
  padTopPx: number,
  scaleX: number,
  scaleY: number,
  pageHPt: number,
  isLastSlice = true
): PdfTextItem[] {
  const items: PdfTextItem[] = [];
  for (const r of rects) {
    const midY = r.topPx + r.heightPx / 2;
    if (!isMidYInSlice(midY, sliceTopPx, sliceBottomPx, isLastSlice)) continue;
    const xPt = r.leftPx * scaleX;
    const topFromSlicePt = (r.topPx - sliceTopPx + padTopPx) * scaleY;
    const hPt = r.heightPx * scaleY;
    const baselineY = pageHPt - (topFromSlicePt + hPt * 0.8);
    items.push({
      text: r.text,
      xPt,
      yPt: baselineY,
      widthPt: r.widthPx * scaleX,
      fontSizePt: r.fontSizePx * scaleY,
    });
  }
  return items;
}

/**
 * Fetch a non-data URL with a strict abort timeout so broken external image refs
 * inside Word/HTML documents never stall PDF export.
 */
async function fetchAsDataUrlWithTimeout(src: string, timeoutMs = 3000): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(src, { signal: controller.signal });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function canvasHasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(4, Math.floor((w * h) / 4000) * 4);
    for (let i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Convert non-data: <img> and <svg><image> URLs to inline data: URLs, repair missing MIME types,
 * normalize clip-path: rect(...) to inset(...), and downscale oversized embedded photos safely
 * while preserving PNG/WebP transparency so logos & signatures NEVER turn black.
 */
async function inlineAndOptimizeImagesForForeignObject(
  originalRoot: HTMLElement,
  cloneRoot: HTMLElement
): Promise<void> {
  const origImgs = Array.from(originalRoot.querySelectorAll<HTMLImageElement>('img'));
  const cloneImgs = Array.from(cloneRoot.querySelectorAll<HTMLImageElement>('img'));
  const count = Math.min(origImgs.length, cloneImgs.length);

  for (let i = 0; i < count; i++) {
    const orig = origImgs[i];
    const cloned = cloneImgs[i];

    // Normalize docx-preview clip-path: rect(...) -> inset(...) for full browser compatibility
    const rawClip = cloned.style.clipPath || (cloned.style as unknown as { webkitClipPath?: string }).webkitClipPath || '';
    if (/^rect\(/i.test(rawClip.trim())) {
      cloned.style.clipPath = convertCssRectToInset(rawClip);
    }

    const rawSrc = cloned.getAttribute('src') || orig.currentSrc || orig.src || '';
    if (!rawSrc) {
      cloned.remove();
      continue;
    }
    const src = fixDataUrlMime(rawSrc);
    if (src !== rawSrc) {
      cloned.setAttribute('src', src);
    }

    // Remove genuinely broken non-SVG images so they never taint or stall SVG foreignObject
    if (orig.complete && orig.naturalWidth === 0 && !/^data:image\/svg\+xml/i.test(src)) {
      cloned.remove();
      continue;
    }

    const dispRect = orig.getBoundingClientRect();
    const targetMaxW = dispRect.width > 0 ? Math.max(320, Math.round(dispRect.width * 2.5)) : 1600;
    const targetMaxH = dispRect.height > 0 ? Math.max(320, Math.round(dispRect.height * 2.5)) : 1600;
    const isData = /^data:/i.test(src);
    const isSvg = /^data:image\/svg\+xml/i.test(src) || /\.svg(\?|$)/i.test(src);
    const needsResize =
      !isSvg &&
      orig.complete &&
      orig.naturalWidth > 0 &&
      orig.naturalHeight > 0 &&
      (orig.naturalWidth > targetMaxW * 1.25 || orig.naturalHeight > targetMaxH * 1.25 || src.length > 350_000);

    if (isData && !needsResize) continue;

    if (!isSvg && orig.complete && orig.naturalWidth > 0 && orig.naturalHeight > 0) {
      try {
        const ratio = Math.min(1, targetMaxW / orig.naturalWidth, targetMaxH / orig.naturalHeight);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(orig.naturalWidth * ratio));
        c.height = Math.max(1, Math.round(orig.naturalHeight * ratio));
        const cx = c.getContext('2d');
        if (cx) {
          cx.clearRect(0, 0, c.width, c.height);
          cx.drawImage(orig, 0, 0, c.width, c.height);
          const hasAlpha =
            /^data:image\/(png|gif|webp)/i.test(src) && canvasHasTransparency(cx, c.width, c.height);
          if (hasAlpha) {
            cloned.setAttribute('src', c.toDataURL('image/png'));
          } else {
            // Paint solid white before JPEG export so any edge alpha never turns black
            const opaque = document.createElement('canvas');
            opaque.width = c.width;
            opaque.height = c.height;
            const octx = opaque.getContext('2d');
            if (octx) {
              octx.fillStyle = '#ffffff';
              octx.fillRect(0, 0, opaque.width, opaque.height);
              octx.drawImage(c, 0, 0);
              cloned.setAttribute('src', opaque.toDataURL('image/jpeg', 0.92));
              opaque.width = 0;
              opaque.height = 0;
            } else {
              cloned.setAttribute('src', c.toDataURL('image/png'));
            }
          }
          c.width = 0;
          c.height = 0;
          continue;
        }
      } catch {
        // fall through to fetch if canvas draw fails
      }
    }

    if (!isData) {
      // Only fetch local blob: or same-origin URLs to avoid CORS hangs
      if (/^blob:/i.test(src) || src.startsWith('/') || src.startsWith(window.location.origin)) {
        const dataUrl = await fetchAsDataUrlWithTimeout(src, 3000);
        if (dataUrl) {
          cloned.setAttribute('src', fixDataUrlMime(dataUrl));
          continue;
        }
      }
      // Remove unreachable external image so SVG doesn't stall or taint
      cloned.remove();
    }
  }

  // Also inline VML / SVG <image href="..."> references emitted by docx-preview
  const svgImages = Array.from(cloneRoot.querySelectorAll('image'));
  for (const svgImg of svgImages) {
    const hrefAttr = svgImg.getAttribute('href');
    const xlinkHref = svgImg.getAttribute('xlink:href');
    const rawHref = hrefAttr || xlinkHref || '';
    if (!rawHref) continue;
    let nextHref = fixDataUrlMime(rawHref);
    if (!/^data:/i.test(nextHref)) {
      if (/^blob:/i.test(nextHref) || nextHref.startsWith('/') || nextHref.startsWith(window.location.origin)) {
        const dataUrl = await fetchAsDataUrlWithTimeout(nextHref, 3000);
        nextHref = dataUrl ? fixDataUrlMime(dataUrl) : '';
      } else {
        nextHref = '';
      }
    }
    if (!nextHref) {
      svgImg.remove();
      continue;
    }
    if (xlinkHref && !hrefAttr) {
      svgImg.removeAttribute('xlink:href');
    }
    svgImg.setAttribute('href', nextHref);
  }
}

async function drawSvgToFreshCanvas(
  svgUrl: string,
  widthPx: number,
  heightPx: number,
  effScale: number,
  timeoutMs = 8000
): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('SVG foreignObject render timed out'));
      }
    }, timeoutMs);
    im.decoding = 'sync';
    im.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(im);
      }
    };
    im.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        reject(new Error('SVG foreignObject image failed'));
      }
    };
    im.src = svgUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(widthPx * effScale));
  canvas.height = Math.max(1, Math.round(heightPx * effScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(effScale, effScale);
  ctx.drawImage(img, 0, 0, widthPx, heightPx);
  // Confirm untainted so toDataURL('image/jpeg') succeeds
  ctx.getImageData(0, 0, 1, 1);
  return canvas;
}

interface PreparedForeignObject {
  safeStyles: string;
  bodyHtml: string;
  widthPx: number;
  heightPx: number;
}

async function prepareForeignObjectContent(
  el: HTMLElement,
  widthPx: number,
  heightPx: number
): Promise<PreparedForeignObject> {
  const doc = el.ownerDocument || document;
  const rawStyles = Array.from(doc.querySelectorAll('style'))
    .map((s) => s.textContent || '')
    .join('\n');
  const safeStyles = stripInvalidXmlChars(stripNonDataFontFaces(rawStyles)).replace(/\]\]>/g, ']]&gt;');

  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('style, script, iframe').forEach((n) => n.remove());
  await inlineAndOptimizeImagesForForeignObject(el, clone);

  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  clone.style.position = 'relative';
  clone.style.left = '0';
  clone.style.top = '0';
  clone.style.zIndex = 'auto';
  clone.style.visibility = 'visible';
  clone.style.margin = '0';
  clone.style.boxShadow = 'none';
  clone.style.width = `${widthPx}px`;
  clone.style.minHeight = `${heightPx}px`;
  clone.style.height = `${heightPx}px`;
  clone.style.overflow = 'visible';
  if (!clone.style.background && !clone.style.backgroundColor) {
    clone.style.background = '#ffffff';
  }

  const serializer = new XMLSerializer();
  const bodyHtml = stripInvalidXmlChars(serializer.serializeToString(clone));
  return { safeStyles, bodyHtml, widthPx, heightPx };
}

async function rasterizePreparedSvgRegion(
  prepared: PreparedForeignObject,
  offsetYPx: number,
  regionHeightPx: number,
  scale: number
): Promise<HTMLCanvasElement> {
  const safeH = Math.max(1, Math.ceil(regionHeightPx));
  const { widthPx, heightPx, safeStyles, bodyHtml } = prepared;
  const translateCss = offsetYPx > 0 ? `transform:translateY(-${offsetYPx}px);` : '';

  const svgMarkup =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${safeH}" viewBox="0 0 ${widthPx} ${safeH}">` +
    `<foreignObject x="0" y="0" width="100%" height="100%">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;background:#ffffff;color:#000000;width:${widthPx}px;height:${safeH}px;overflow:hidden;">` +
    `<style><![CDATA[${safeStyles}]]></style>` +
    `<div style="width:${widthPx}px;height:${heightPx}px;${translateCss}">` +
    bodyHtml +
    `</div>` +
    `</div>` +
    `</foreignObject>` +
    `</svg>`;

  const maxCanvasDim = 8192;
  const effScale = Math.min(scale, maxCanvasDim / Math.max(1, widthPx), maxCanvasDim / Math.max(1, safeH));

  // Primary: data:image/svg+xml URI (untainted in Chromium & Safari)
  try {
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
    return await drawSvgToFreshCanvas(dataUrl, widthPx, safeH, effScale);
  } catch {
    // Secondary: blob: URL on a brand-new untainted canvas (Firefox / huge SVGs)
    const blobUrl = URL.createObjectURL(new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      return await drawSvgToFreshCanvas(blobUrl, widthPx, safeH, effScale);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }
}

interface HeaderFooterStamp {
  canvas: HTMLCanvasElement;
  textRects: DomTextRect[];
  heightPx: number;
}

async function appendCanvasSlicesToPdf(
  pdf: PDFDocument,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
  canvas: HTMLCanvasElement,
  slices: Array<{ startPx: number; endPx: number; padTopPx: number }>,
  textRects: DomTextRect[],
  wPx: number,
  hPx: number,
  wPt: number,
  pageHPt: number,
  singlePageHPx: number,
  headerStamp?: HeaderFooterStamp | null,
  footerStamp?: HeaderFooterStamp | null
): Promise<void> {
  const pxToCanvasY = canvas.height / hPx;
  for (let sIdx = 0; sIdx < slices.length; sIdx++) {
    const sl = slices[sIdx];
    const isLast = sIdx === slices.length - 1;
    if (slices.length === 1 && !headerStamp && !footerStamp) {
      const jpgData = canvas.toDataURL('image/jpeg', 0.94);
      const img = await pdf.embedJpg(jpgData);
      const page = pdf.addPage([wPt, pageHPt]);
      page.drawImage(img, { x: 0, y: 0, width: wPt, height: pageHPt });

      if (wPx > 0 && hPx > 0 && textRects.length > 0) {
        const fontKey = registerFontOnPage(page, font);
        const scaleX = wPt / wPx;
        const scaleY = pageHPt / hPx;
        drawInvisibleTextLayer(
          page,
          font,
          fontKey,
          rectsToPdfItems(textRects, -10, hPx + 10, 0, scaleX, scaleY, pageHPt, true)
        );
      }
    } else {
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = Math.max(1, Math.round(singlePageHPx * (canvas.width / wPx)));
      const sctx = sliceCanvas.getContext('2d');
      if (!sctx) continue;
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);

      const scaleCanvas = sliceCanvas.height / singlePageHPx;
      const sy = Math.max(0, Math.round(sl.startPx * pxToCanvasY));
      const sh = Math.max(1, Math.min(canvas.height - sy, Math.round((sl.endPx - sl.startPx) * pxToCanvasY)));
      const destY = Math.round(sl.padTopPx * scaleCanvas);
      const maxFooterReserve = footerStamp ? Math.round(footerStamp.heightPx * scaleCanvas) : 0;
      const destH = Math.max(1, Math.min(sliceCanvas.height - destY - maxFooterReserve, sh));
      sctx.drawImage(canvas, 0, sy, canvas.width, Math.min(sh, destH), 0, destY, sliceCanvas.width, destH);

      const scaleX = wPt / wPx;
      const scaleY = pageHPt / singlePageHPx;
      const pageItems: PdfTextItem[] = rectsToPdfItems(
        textRects,
        sl.startPx,
        sl.endPx,
        sl.padTopPx,
        scaleX,
        scaleY,
        pageHPt,
        isLast
      );

      // Stamp repeating header at top of every slice cleanly
      if (headerStamp && headerStamp.canvas.width > 0 && headerStamp.canvas.height > 0) {
        const hDrawH = Math.min(sliceCanvas.height, Math.max(1, Math.round(headerStamp.heightPx * scaleCanvas)));
        sctx.drawImage(headerStamp.canvas, 0, 0, sliceCanvas.width, hDrawH);
        for (const hr of headerStamp.textRects) {
          pageItems.push({
            text: hr.text,
            xPt: hr.leftPx * scaleX,
            yPt: pageHPt - (hr.topPx + hr.heightPx * 0.8) * scaleY,
            widthPt: hr.widthPx * scaleX,
            fontSizePt: hr.fontSizePx * scaleY,
          });
        }
      }

      // Stamp repeating footer at bottom of every slice cleanly
      if (footerStamp && footerStamp.canvas.width > 0 && footerStamp.canvas.height > 0) {
        const fDrawH = Math.min(sliceCanvas.height, Math.max(1, Math.round(footerStamp.heightPx * scaleCanvas)));
        const fy = Math.max(0, sliceCanvas.height - fDrawH);
        const fTopDom = Math.max(0, singlePageHPx - footerStamp.heightPx);
        sctx.drawImage(footerStamp.canvas, 0, fy, sliceCanvas.width, fDrawH);
        for (const fr of footerStamp.textRects) {
          pageItems.push({
            text: fr.text,
            xPt: fr.leftPx * scaleX,
            yPt: pageHPt - (fTopDom + fr.topPx + fr.heightPx * 0.8) * scaleY,
            widthPt: fr.widthPx * scaleX,
            fontSizePt: fr.fontSizePx * scaleY,
          });
        }
      }

      const jpgData = sliceCanvas.toDataURL('image/jpeg', 0.94);
      const img = await pdf.embedJpg(jpgData);
      const page = pdf.addPage([wPt, pageHPt]);
      page.drawImage(img, { x: 0, y: 0, width: wPt, height: pageHPt });

      if (pageItems.length > 0) {
        const fontKey = registerFontOnPage(page, font);
        drawInvisibleTextLayer(page, font, fontKey, pageItems);
      }
      sliceCanvas.width = 0;
      sliceCanvas.height = 0;
    }
  }
}

export interface RenderPdfOptions {
  landscape?: boolean;
  preferNative?: boolean;
  /** Split tall Word sections without explicit page breaks into proper Letter/A4 pages */
  paginateSections?: boolean;
  /** Preserve physical page dimensions in pt (e.g. US Letter 612x792pt vs A4 595x842pt) */
  preservePageSize?: boolean;
  shouldCancel?: () => boolean;
  onProgress?: (pct: number) => void;
}

export async function renderElementPagesToPdf(
  container: HTMLElement,
  pageSelectors?: string,
  onProgressOrOpts?: ((pct: number) => void) | RenderPdfOptions
): Promise<Uint8Array> {
  const opts: RenderPdfOptions =
    typeof onProgressOrOpts === 'function' ? { onProgress: onProgressOrOpts } : (onProgressOrOpts ?? {});
  const onProgress = opts.onProgress;

  const isInIframe = container.ownerDocument !== document;
  if (!isInIframe) {
    container.classList.add('tb-pdf-host');
  }
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  onProgress?.(10);

  try {
    if (pageSelectors) {
      const nodes = Array.from(container.querySelectorAll<HTMLElement>(pageSelectors));
      if (nodes.length > 0) {
        for (let idx = 0; idx < nodes.length; idx++) {
          if (opts.shouldCancel?.()) {
            throw new Error('Cancelled');
          }
          const el = nodes[idx];
          const win = el.ownerDocument?.defaultView || window;
          const computed = win.getComputedStyle(el);
          const elRect = el.getBoundingClientRect();
          const directHeader = Array.from(el.children).find((c) => c.tagName.toLowerCase() === 'header') as HTMLElement | undefined;
          const directFooter = Array.from(el.children).find((c) => c.tagName.toLowerCase() === 'footer') as HTMLElement | undefined;

          const wPx = Math.ceil(elRect.width || el.offsetWidth) || 794;
          const measuredH = Math.ceil(Math.max(elRect.height || el.offsetHeight, el.scrollHeight)) || 1123;
          const declaredPageHPx = parseCssLengthToPx(el.style.minHeight) ?? parseCssLengthToPx(computed.minHeight);
          const hPx = measuredH;

          // Compute target physical PDF page dimensions BEFORE rasterizing so tall sections can render page-by-page
          const isWide = opts.landscape || wPx > (declaredPageHPx ?? hPx) * 1.15;
          const wPt = opts.preservePageSize ? wPx * PX_TO_PT : isWide ? A4_H_PT : A4_W_PT;
          const basePageHPx =
            opts.paginateSections && declaredPageHPx && declaredPageHPx > 200
              ? declaredPageHPx
              : opts.paginateSections
                ? (wPx * (isWide ? A4_W_PT : A4_H_PT)) / (isWide ? A4_H_PT : A4_W_PT)
                : hPx;

          const hasBandContent = (band: HTMLElement | undefined): band is HTMLElement =>
            Boolean(band && (band.textContent?.trim() || band.querySelector('img, svg, table')));
          const activeHeader = hasBandContent(directHeader) ? directHeader : undefined;
          const activeFooter = hasBandContent(directFooter) ? directFooter : undefined;

          const willMultiSlice = Boolean(opts.paginateSections && hPx > basePageHPx * 1.06);
          const hfToRepeat: HTMLElement[] = [];
          if (willMultiSlice && activeHeader) hfToRepeat.push(activeHeader);
          if (willMultiSlice && activeFooter) hfToRepeat.push(activeFooter);

          // Capture header & footer once into reusable band canvases before hiding them from body slices
          let headerStamp: HeaderFooterStamp | null = null;
          let footerStamp: HeaderFooterStamp | null = null;
          const restoreDisplay: Array<{ el: HTMLElement; visibility: string }> = [];

          const captureBand = async (bandEl: HTMLElement, isFooter: boolean): Promise<HeaderFooterStamp | null> => {
            const bRect = bandEl.getBoundingClientRect();
            const padTopPxBand = isFooter
              ? 6
              : Math.max(10, Math.min(28, Math.round((parseCssLengthToPx(computed.paddingTop) ?? 40) * 0.35)));
            const padBotPxBand = isFooter
              ? Math.max(10, Math.min(28, Math.round((parseCssLengthToPx(computed.paddingBottom) ?? 40) * 0.35)))
              : 6;
            const innerBandH = Math.ceil(Math.max(bRect.height, bandEl.scrollHeight));
            const bandH = Math.max(24, Math.min(Math.round(basePageHPx * 0.22), innerBandH + padTopPxBand + padBotPxBand));
            const bandTextRects = extractDomTextRects(bandEl);
            const bandDoc = el.ownerDocument || document;
            // Preserve the parent section tag & class so `section.docx > header/footer` CSS rules still apply
            const holder = bandDoc.createElement(el.tagName.toLowerCase());
            if (el.className) holder.className = el.className;
            holder.style.display = 'block';
            holder.style.width = `${wPx}px`;
            holder.style.minHeight = '0';
            holder.style.height = `${bandH}px`;
            holder.style.margin = '0';
            holder.style.paddingLeft = computed.paddingLeft;
            holder.style.paddingRight = computed.paddingRight;
            holder.style.paddingTop = `${padTopPxBand}px`;
            holder.style.paddingBottom = `${padBotPxBand}px`;
            holder.style.boxSizing = 'border-box';
            holder.style.boxShadow = 'none';
            holder.style.background = '#ffffff';
            holder.style.fontFamily = computed.fontFamily;
            holder.style.fontSize = computed.fontSize;
            holder.style.color = computed.color;
            holder.style.lineHeight = computed.lineHeight;
            holder.style.direction = computed.direction;
            holder.style.overflow = 'hidden';
            holder.style.position = 'fixed';
            holder.style.left = '-10000px';
            holder.style.top = '0';
            holder.style.zIndex = 'auto';
            holder.style.visibility = 'visible';
            holder.style.pointerEvents = 'none';
            const clonedBand = bandEl.cloneNode(true) as HTMLElement;
            clonedBand.style.margin = '0';
            clonedBand.style.minHeight = '0';
            clonedBand.style.position = 'relative';
            clonedBand.style.left = 'auto';
            clonedBand.style.top = 'auto';
            clonedBand.style.zIndex = '1';
            clonedBand.style.visibility = 'visible';
            holder.appendChild(clonedBand);
            bandDoc.body.appendChild(holder);
            try {
              const offsetTopInHolder = clonedBand.getBoundingClientRect().top - holder.getBoundingClientRect().top;
              const offsetLeftInHolder = clonedBand.getBoundingClientRect().left - holder.getBoundingClientRect().left;
              const prepBand = await prepareForeignObjectContent(holder, wPx, bandH);
              const bandCanvas = await rasterizePreparedSvgRegion(prepBand, 0, bandH, 2);
              const adjRects = bandTextRects.map((tr) => ({
                ...tr,
                leftPx: tr.leftPx + offsetLeftInHolder,
                topPx: tr.topPx + offsetTopInHolder,
              }));
              return { canvas: bandCanvas, textRects: adjRects, heightPx: bandH };
            } catch {
              return null;
            } finally {
              holder.remove();
            }
          };

          if (willMultiSlice && activeHeader) {
            headerStamp = await captureBand(activeHeader, false);
          }
          if (willMultiSlice && activeFooter) {
            footerStamp = await captureBand(activeFooter, true);
          }
          for (const hf of hfToRepeat) {
            restoreDisplay.push({ el: hf, visibility: hf.style.visibility });
            hf.style.visibility = 'hidden';
          }

          const textRects = extractDomTextRects(el, hfToRepeat.length > 0 ? hfToRepeat : undefined);
          const avoidRects = extractAvoidBreakRects(el, textRects);

          const padTopPx = headerStamp
            ? Math.min(Math.round(basePageHPx * 0.22), headerStamp.heightPx + 8)
            : Math.min(72, Math.max(24, parseCssLengthToPx(computed.paddingTop) ?? 36));
          const padBottomPx = footerStamp
            ? Math.min(Math.round(basePageHPx * 0.22), footerStamp.heightPx + 8)
            : Math.min(72, Math.max(24, parseCssLengthToPx(computed.paddingBottom) ?? 36));

          const slices = opts.paginateSections
            ? computeSmartPageSlices(hPx, basePageHPx, avoidRects, padTopPx, padBottomPx)
            : [{ startPx: 0, endPx: hPx, padTopPx: 0 }];

          const singlePageHPx = slices.length > 1 ? basePageHPx : hPx;
          const pageHPt = (singlePageHPx / wPx) * wPt;

          const runHtml2Canvas = () =>
            html2canvas(el, {
              scale: 2,
              backgroundColor: '#ffffff',
              useCORS: true,
              allowTaint: false,
              logging: false,
              scrollX: 0,
              scrollY: 0,
              x: 0,
              y: 0,
              width: wPx,
              height: hPx,
              windowWidth: Math.max(wPx, el.ownerDocument?.documentElement?.scrollWidth || wPx),
              windowHeight: Math.max(hPx, el.ownerDocument?.documentElement?.scrollHeight || hPx),
            });

          try {
            let usedPerSliceNative = false;
            if (opts.preferNative) {
              try {
                const prepared = await prepareForeignObjectContent(el, wPx, hPx);
                // Render page-sized regions directly so very tall Word documents stay well under mobile canvas limits
                if (slices.length > 1 && hPx > 2600) {
                  for (let sIdx = 0; sIdx < slices.length; sIdx++) {
                    if (opts.shouldCancel?.()) throw new Error('Cancelled');
                    const sl = slices[sIdx];
                    const isLast = sIdx === slices.length - 1;
                    const sliceContentH = Math.max(1, sl.endPx - sl.startPx);
                    const regionCanvas = await rasterizePreparedSvgRegion(prepared, sl.startPx, sliceContentH, 2);

                    const sliceCanvas = document.createElement('canvas');
                    sliceCanvas.width = regionCanvas.width;
                    sliceCanvas.height = Math.max(1, Math.round(singlePageHPx * (regionCanvas.width / wPx)));
                    const sctx = sliceCanvas.getContext('2d');
                    if (sctx) {
                      sctx.fillStyle = '#ffffff';
                      sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
                      const scaleCanvas = sliceCanvas.height / singlePageHPx;
                      const destY = Math.round(sl.padTopPx * scaleCanvas);
                      const footerReserve = footerStamp ? Math.round(footerStamp.heightPx * scaleCanvas) : 0;
                      const destH = Math.max(1, Math.min(sliceCanvas.height - destY - footerReserve, regionCanvas.height));
                      sctx.drawImage(regionCanvas, 0, 0, regionCanvas.width, destH, 0, destY, sliceCanvas.width, destH);

                      const scaleX = wPt / wPx;
                      const scaleY = pageHPt / singlePageHPx;
                      const pageItems: PdfTextItem[] = rectsToPdfItems(
                        textRects,
                        sl.startPx,
                        sl.endPx,
                        sl.padTopPx,
                        scaleX,
                        scaleY,
                        pageHPt,
                        isLast
                      );

                      if (headerStamp && headerStamp.canvas.width > 0 && headerStamp.canvas.height > 0) {
                        const hDrawH = Math.min(sliceCanvas.height, Math.max(1, Math.round(headerStamp.heightPx * scaleCanvas)));
                        sctx.drawImage(headerStamp.canvas, 0, 0, sliceCanvas.width, hDrawH);
                        for (const hr of headerStamp.textRects) {
                          pageItems.push({
                            text: hr.text,
                            xPt: hr.leftPx * scaleX,
                            yPt: pageHPt - (hr.topPx + hr.heightPx * 0.8) * scaleY,
                            widthPt: hr.widthPx * scaleX,
                            fontSizePt: hr.fontSizePx * scaleY,
                          });
                        }
                      }

                      if (footerStamp && footerStamp.canvas.width > 0 && footerStamp.canvas.height > 0) {
                        const fDrawH = Math.min(sliceCanvas.height, Math.max(1, Math.round(footerStamp.heightPx * scaleCanvas)));
                        const fy = Math.max(0, sliceCanvas.height - fDrawH);
                        const fTopDom = Math.max(0, singlePageHPx - footerStamp.heightPx);
                        sctx.drawImage(footerStamp.canvas, 0, fy, sliceCanvas.width, fDrawH);
                        for (const fr of footerStamp.textRects) {
                          pageItems.push({
                            text: fr.text,
                            xPt: fr.leftPx * scaleX,
                            yPt: pageHPt - (fTopDom + fr.topPx + fr.heightPx * 0.8) * scaleY,
                            widthPt: fr.widthPx * scaleX,
                            fontSizePt: fr.fontSizePx * scaleY,
                          });
                        }
                      }

                      const jpgData = sliceCanvas.toDataURL('image/jpeg', 0.94);
                      const img = await pdf.embedJpg(jpgData);
                      const page = pdf.addPage([wPt, pageHPt]);
                      page.drawImage(img, { x: 0, y: 0, width: wPt, height: pageHPt });

                      if (pageItems.length > 0) {
                        const fontKey = registerFontOnPage(page, font);
                        drawInvisibleTextLayer(page, font, fontKey, pageItems);
                      }
                    }
                    regionCanvas.width = 0;
                    regionCanvas.height = 0;
                    sliceCanvas.width = 0;
                    sliceCanvas.height = 0;
                    const basePct = 15 + (idx / nodes.length) * 80;
                    const slicePct = ((sIdx + 1) / slices.length) * (80 / nodes.length);
                    onProgress?.(Math.round(basePct + slicePct));
                  }
                  usedPerSliceNative = true;
                } else {
                  const canvas = await rasterizePreparedSvgRegion(prepared, 0, hPx, 2);
                  await appendCanvasSlicesToPdf(
                    pdf,
                    font,
                    canvas,
                    slices,
                    textRects,
                    wPx,
                    hPx,
                    wPt,
                    pageHPt,
                    singlePageHPx,
                    headerStamp,
                    footerStamp
                  );
                  canvas.width = 0;
                  canvas.height = 0;
                  usedPerSliceNative = true;
                }
              } catch (err) {
                if (err instanceof Error && err.message === 'Cancelled') throw err;
                console.warn('Native foreignObject render failed, falling back to html2canvas:', err);
              }
            }

            if (!usedPerSliceNative) {
              if (opts.shouldCancel?.()) throw new Error('Cancelled');
              const canvas = await runHtml2Canvas();
              await appendCanvasSlicesToPdf(
                pdf,
                font,
                canvas,
                slices,
                textRects,
                wPx,
                hPx,
                wPt,
                pageHPt,
                singlePageHPx,
                headerStamp,
                footerStamp
              );
              canvas.width = 0;
              canvas.height = 0;
            }
          } finally {
            for (const r of restoreDisplay) {
              r.el.style.visibility = r.visibility;
            }
            if (headerStamp) {
              headerStamp.canvas.width = 0;
              headerStamp.canvas.height = 0;
            }
            if (footerStamp) {
              footerStamp.canvas.width = 0;
              footerStamp.canvas.height = 0;
            }
          }

          onProgress?.(Math.round(15 + ((idx + 1) / nodes.length) * 80));
        }
        onProgress?.(98);
        return pdf.save();
      }
    }

    const pageWPt = opts.landscape ? A4_H_PT : A4_W_PT;
    const pageHPt = opts.landscape ? A4_W_PT : A4_H_PT;
    const elRect = container.getBoundingClientRect();
    const textRects = extractDomTextRects(container);

    const canvas = await html2canvas(container, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    onProgress?.(55);
    const pageHeightPx = Math.floor((canvas.width * pageHPt) / pageWPt);
    const totalPages = Math.max(1, Math.ceil(canvas.height / pageHeightPx));
    const domPerCanvas = elRect.width > 0 ? elRect.width / canvas.width : 0.5;

    for (let i = 0; i < totalPages; i++) {
      const sy = i * pageHeightPx;
      const sh = Math.min(pageHeightPx, canvas.height - sy);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = pageHeightPx;
      const ctx = slice.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);

      const jpgData = slice.toDataURL('image/jpeg', 0.92);
      const img = await pdf.embedJpg(jpgData);
      const page = pdf.addPage([pageWPt, pageHPt]);
      page.drawImage(img, { x: 0, y: 0, width: pageWPt, height: pageHPt });

      if (elRect.width > 0 && textRects.length > 0) {
        const fontKey = registerFontOnPage(page, font);
        const sliceTopDom = sy * domPerCanvas;
        const sliceBottomDom = (sy + pageHeightPx) * domPerCanvas;
        const scaleX = pageWPt / elRect.width;
        const scaleY = pageHPt / (pageHeightPx * domPerCanvas);
        drawInvisibleTextLayer(
          page,
          font,
          fontKey,
          rectsToPdfItems(textRects, sliceTopDom, sliceBottomDom, 0, scaleX, scaleY, pageHPt)
        );
      }

      onProgress?.(Math.round(55 + ((i + 1) / totalPages) * 40));
    }

    onProgress?.(98);
    return pdf.save();
  } finally {
    if (!isInIframe) {
      container.classList.remove('tb-pdf-host');
    }
  }
}
