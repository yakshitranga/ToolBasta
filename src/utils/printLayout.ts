/**
 * Pure layout & pagination helpers for printable Collage and Polaroid sheets.
 */

export interface PaperSize {
  id: string;
  label: string;
  /** Canvas width in pixels (at ~200 DPI for print presets). */
  width: number;
  /** Canvas height in pixels (at ~200 DPI for print presets). */
  height: number;
  /** Exact PDF page width in points (72 pt/in), when printable. */
  pdfWidthPt?: number;
  /** Exact PDF page height in points (72 pt/in), when printable. */
  pdfHeightPt?: number;
  /** Outer margin in pixels when used for fixed-paper collage. */
  margin?: number;
}

export const PAPER_SIZES: PaperSize[] = [
  { id: 'auto', label: 'Auto grid (square tiles)', width: 0, height: 0 },
  { id: 'a4-portrait', label: 'A4 Portrait (210 × 297 mm)', width: 1654, height: 2339, pdfWidthPt: 595.28, pdfHeightPt: 841.89, margin: 64 },
  { id: 'a4-landscape', label: 'A4 Landscape (297 × 210 mm)', width: 2339, height: 1654, pdfWidthPt: 841.89, pdfHeightPt: 595.28, margin: 64 },
  { id: 'letter-portrait', label: 'US Letter Portrait (8.5 × 11 in)', width: 1700, height: 2200, pdfWidthPt: 612, pdfHeightPt: 792, margin: 64 },
  { id: 'letter-landscape', label: 'US Letter Landscape (11 × 8.5 in)', width: 2200, height: 1700, pdfWidthPt: 792, pdfHeightPt: 612, margin: 64 },
  { id: 'square', label: 'Square (1:1)', width: 1600, height: 1600, pdfWidthPt: 576, pdfHeightPt: 576, margin: 48 },
  { id: 'photo-4x6-portrait', label: '4 × 6 in Photo (Portrait)', width: 1200, height: 1800, pdfWidthPt: 288, pdfHeightPt: 432, margin: 36 },
  { id: 'photo-4x6-landscape', label: '4 × 6 in Photo (Landscape)', width: 1800, height: 1200, pdfWidthPt: 432, pdfHeightPt: 288, margin: 36 },
  { id: 'phone-9x16', label: 'Phone Wallpaper (9:16)', width: 1080, height: 1920, margin: 32 },
];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CollageLayout {
  canvasWidth: number;
  canvasHeight: number;
  cells: Rect[];
}

export function computeCollageLayout(
  count: number,
  cols: number,
  gap: number,
  paper: PaperSize
): CollageLayout {
  const safeCount = Math.max(0, Math.floor(count));
  const safeCols = Math.max(1, Math.min(cols, safeCount || cols));
  const rows = safeCount > 0 ? Math.ceil(safeCount / safeCols) : 1;

  if (paper.id === 'auto' || paper.width <= 0 || paper.height <= 0) {
    const cell = 420;
    const canvasWidth = safeCols * cell + (safeCols + 1) * gap;
    const canvasHeight = rows * cell + (rows + 1) * gap;
    const cells: Rect[] = [];
    for (let i = 0; i < safeCount; i++) {
      const col = i % safeCols;
      const row = Math.floor(i / safeCols);
      cells.push({
        x: gap + col * (cell + gap),
        y: gap + row * (cell + gap),
        width: cell,
        height: cell,
      });
    }
    return { canvasWidth, canvasHeight, cells };
  }

  // Scale gap sensibly relative to the paper resolution so slider values feel natural on 200 DPI sheets
  const scaledGap = Math.max(0, Math.round(gap * 1.5));
  const margin = Math.max(paper.margin ?? 48, scaledGap);
  const availW = Math.max(100, paper.width - margin * 2 - scaledGap * (safeCols - 1));
  const availH = Math.max(100, paper.height - margin * 2 - scaledGap * (rows - 1));
  const cellW = availW / safeCols;
  const cellH = availH / rows;

  const cells: Rect[] = [];
  for (let i = 0; i < safeCount; i++) {
    const col = i % safeCols;
    const row = Math.floor(i / safeCols);
    // Center the last incomplete row horizontally so it looks balanced on the page
    const itemsInRow = row === rows - 1 ? safeCount - row * safeCols : safeCols;
    const rowTotalW = itemsInRow * cellW + (itemsInRow - 1) * scaledGap;
    const rowStartX = (paper.width - rowTotalW) / 2;
    cells.push({
      x: rowStartX + col * (cellW + scaledGap),
      y: margin + row * (cellH + scaledGap),
      width: cellW,
      height: cellH,
    });
  }

  return {
    canvasWidth: paper.width,
    canvasHeight: paper.height,
    cells,
  };
}

export interface PolaroidSlot {
  card: Rect;
  photo: Rect;
  captionBox: Rect;
}

export interface PolaroidPageLayout {
  pageWidth: number;
  pageHeight: number;
  pdfWidthPt: number;
  pdfHeightPt: number;
  slots: PolaroidSlot[];
}

/**
 * Computes a classic 4-up A4 Polaroid layout (2 × 2) at 200 DPI (1654 × 2339 px).
 * Equal white room is preserved around all outer page edges and between cards,
 * with generous white borders around each photo and a taller bottom chin for captions.
 */
export function computePolaroidA4Layout(): PolaroidPageLayout {
  const pageWidth = 1654; // 210 mm at 200 DPI
  const pageHeight = 2339; // 297 mm at 200 DPI
  const pdfWidthPt = 595.28; // 210 mm in PDF points
  const pdfHeightPt = 841.89; // 297 mm in PDF points

  // Equal outer margin and center gap leaving comfortable white room on all sides
  const outerX = 110; // ~14 mm left & right
  const outerY = 128; // ~16.2 mm top & bottom
  const gapX = 96; // ~12.2 mm between columns
  const gapY = 112; // ~14.2 mm between rows

  const cardW = (pageWidth - outerX * 2 - gapX) / 2; // ~669 px (~85 mm)
  const cardH = (pageHeight - outerY * 2 - gapY) / 2; // ~985 px (~125 mm)

  // Inside each Polaroid card: crisp white frame + thicker bottom caption area
  const sidePad = Math.round(cardW * 0.068); // ~45 px
  const topPad = Math.round(cardW * 0.068); // ~45 px
  const bottomChin = Math.round(cardH * 0.215); // ~212 px for caption / writing
  const photoW = cardW - sidePad * 2;
  const photoH = cardH - topPad - bottomChin;

  const slots: PolaroidSlot[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const cx = outerX + col * (cardW + gapX);
      const cy = outerY + row * (cardH + gapY);
      slots.push({
        card: { x: cx, y: cy, width: cardW, height: cardH },
        photo: { x: cx + sidePad, y: cy + topPad, width: photoW, height: photoH },
        captionBox: {
          x: cx + sidePad,
          y: cy + topPad + photoH + 10,
          width: photoW,
          height: bottomChin - 20,
        },
      });
    }
  }

  return {
    pageWidth,
    pageHeight,
    pdfWidthPt,
    pdfHeightPt,
    slots,
  };
}

/**
 * Computes a single fitted Polaroid card sized aptly to one photo's own aspect ratio
 * (instead of placing 1 lonely photo inside a 4-up A4 grid).
 */
export function computeSinglePolaroidLayout(
  naturalWidth: number,
  naturalHeight: number,
  fitMode: 'cover' | 'contain' = 'cover'
): PolaroidPageLayout {
  const safeW = Math.max(1, naturalWidth || 1000);
  const safeH = Math.max(1, naturalHeight || 1000);
  const rawAspect = safeW / safeH;

  // Keep classic Polaroid feel: gently clamp extreme panoramas/strips in cover mode,
  // or preserve the exact photo shape inside sensible bounds in contain mode.
  const photoAspect =
    fitMode === 'cover'
      ? Math.max(0.68, Math.min(1.45, rawAspect))
      : Math.max(0.55, Math.min(1.75, rawAspect));

  const photoW = photoAspect >= 1 ? 1120 : Math.round(1080 * Math.min(1, Math.max(0.76, photoAspect)));
  const photoH = Math.round(photoW / photoAspect);

  const sidePad = Math.round(photoW * 0.068);
  const topPad = Math.round(photoW * 0.068);
  const bottomChin = Math.round(Math.max(photoW, photoH) * 0.22);

  const cardW = photoW + sidePad * 2;
  const cardH = photoH + topPad + bottomChin;

  // Slim balanced white canvas breathing room around the single Polaroid card
  const outerPad = Math.round(cardW * 0.045);
  const pageWidth = cardW + outerPad * 2;
  const pageHeight = cardH + outerPad * 2;

  // Convert 200 DPI pixels to exact PDF points (72 pt/in)
  const pxToPt = 72 / 200;

  return {
    pageWidth,
    pageHeight,
    pdfWidthPt: Number((pageWidth * pxToPt).toFixed(2)),
    pdfHeightPt: Number((pageHeight * pxToPt).toFixed(2)),
    slots: [
      {
        card: { x: outerPad, y: outerPad, width: cardW, height: cardH },
        photo: { x: outerPad + sidePad, y: outerPad + topPad, width: photoW, height: photoH },
        captionBox: {
          x: outerPad + sidePad,
          y: outerPad + topPad + photoH + 12,
          width: photoW,
          height: bottomChin - 24,
        },
      },
    ],
  };
}

/**
 * Split any list of items into fixed-size pages (e.g., 4 photos per A4 Polaroid page).
 */
export function chunkIntoPages<T>(items: T[], perPage = 4): T[][] {
  const size = Math.max(1, Math.floor(perPage));
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    pages.push(items.slice(i, i + size));
  }
  return pages;
}
