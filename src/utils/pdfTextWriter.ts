import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

function sanitizeWinAnsi(str: string): string {
  // Standard Helvetica font supports WinAnsi/Latin-1; replace unsupported characters safely
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, '--')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\t/g, '  ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export async function createPdfFromTextLines(
  text: string,
  options: { fontSize?: number; title?: string } = {}
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontSize = options.fontSize ?? 11;
  const lineHeight = fontSize * 1.45;
  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  if (options.title) {
    page.drawText(sanitizeWinAnsi(options.title), {
      x: margin,
      y,
      size: 18,
      font: bold,
      color: rgb(0.1, 0.1, 0.1),
    });
    y -= 32;
  }

  const rawParagraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const para of rawParagraphs) {
    const clean = sanitizeWinAnsi(para);
    if (!clean.trim()) {
      y -= lineHeight * 0.6;
      if (y < margin) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      continue;
    }

    const words = clean.split(' ');
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        line = candidate;
      } else {
        if (y < margin) {
          page = doc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }
        page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
        y -= lineHeight;
        line = word;
      }
    }
    if (line) {
      if (y < margin) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
      y -= lineHeight;
    }
  }

  return doc.save();
}
