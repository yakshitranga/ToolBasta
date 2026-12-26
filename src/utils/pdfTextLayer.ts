import {
  beginText,
  endText,
  moveText,
  PDFFont,
  PDFPage,
  PDFHexString,
  popGraphicsState,
  pushGraphicsState,
  setFontAndSize,
  setTextRenderingMode,
  TextRenderingMode,
  PDFOperator,
  PDFOperatorNames,
  PDFNumber,
} from 'pdf-lib';

export interface PdfTextItem {
  text: string;
  /** Left edge in PDF points from page left */
  xPt: number;
  /** Baseline Y in PDF points from page bottom */
  yPt: number;
  /** Target width in PDF points (used for horizontal scaling so mouse selection aligns exactly) */
  widthPt: number;
  /** Font size in PDF points */
  fontSizePt: number;
}

/**
 * Strip characters unsupported by StandardFonts WinAnsi encoding so pdf-lib never throws
 * while preserving normal punctuation, letters, numbers, and common symbols.
 */
function sanitizeForWinAnsi(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u20b9/g, 'Rs.')
    .replace(/[^\x20-\x7e\xa1-\xff]/g, ' ');
}

/**
 * Deduplicate overlapping invisible text items (e.g. from hidden/cloned layers or slice boundaries)
 * so copy-paste and PDF text extraction never return duplicate text.
 */
export function dedupePdfTextItems(items: PdfTextItem[]): PdfTextItem[] {
  const kept: PdfTextItem[] = [];
  for (const item of items) {
    const clean = sanitizeForWinAnsi(item.text).replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const size = Math.max(2, Math.min(200, item.fontSizePt));
    const isDup = kept.some((k) => {
      if (k.text !== clean) return false;
      const xTol = Math.max(3, Math.max(k.fontSizePt, size) * 0.55);
      const yTol = Math.max(3, Math.max(k.fontSizePt, size) * 0.65);
      return Math.abs(k.xPt - item.xPt) <= xTol && Math.abs(k.yPt - item.yPt) <= yTol;
    });
    if (!isDup) {
      kept.push({ ...item, text: clean, fontSizePt: size });
    }
  }
  return kept;
}

/**
 * Stamp an invisible, universally selectable, copyable, and searchable text layer (PDF Tr=3)
 * onto a pdf-lib page right over a rasterized image/canvas so visual layout stays 100% intact.
 */
export function drawInvisibleTextLayer(
  page: PDFPage,
  font: PDFFont,
  fontKey: string,
  items: PdfTextItem[]
): void {
  if (items.length === 0) return;

  const uniqueItems = dedupePdfTextItems(items);
  if (uniqueItems.length === 0) return;

  const ops: PDFOperator[] = [
    pushGraphicsState(),
    setTextRenderingMode(TextRenderingMode.Invisible),
  ];

  let drawn = 0;
  for (const item of uniqueItems) {
    const clean = item.text;
    const size = item.fontSizePt;
    let naturalW = 0;
    try {
      naturalW = font.widthOfTextAtSize(clean, size);
    } catch {
      continue;
    }
    if (!Number.isFinite(naturalW) || naturalW <= 0) continue;

    // Horizontal scale percentage (Tz) so drag-selection aligns precisely with the painted glyphs
    const tz = item.widthPt > 0 ? Math.max(25, Math.min(400, (item.widthPt / naturalW) * 100)) : 100;

    let encoded: PDFHexString;
    try {
      encoded = font.encodeText(clean);
    } catch {
      continue;
    }

    ops.push(
      beginText(),
      setFontAndSize(fontKey, size),
      PDFOperator.of(PDFOperatorNames.SetTextHorizontalScaling, [PDFNumber.of(Number(tz.toFixed(2)))]),
      moveText(Number(item.xPt.toFixed(2)), Number(item.yPt.toFixed(2))),
      PDFOperator.of(PDFOperatorNames.ShowText, [encoded]),
      endText()
    );
    drawn++;
  }

  ops.push(popGraphicsState());
  if (drawn > 0) {
    page.pushOperators(...ops);
  }
}

/**
 * Ensure the font resource is registered on the page's Resources/Font dict and return its resource key.
 */
export function registerFontOnPage(page: PDFPage, font: PDFFont): string {
  page.setFont(font);
  const fk = (page as unknown as { fontKey?: { asString?: () => string; encodedName?: string; toString(): string } }).fontKey;
  if (fk) {
    const raw = typeof fk.asString === 'function' ? fk.asString() : fk.encodedName ?? fk.toString();
    return raw.replace(/^\//, '');
  }
  return font.name || 'Helvetica';
}
