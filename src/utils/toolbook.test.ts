import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAge,
  calculateCgpa,
  calculateEmi,
  calculateGst,
  convertCase,
  convertUnit,
  countTextStats,
  generatePassword,
} from './calculators';
import { formatBytes, formatDuration, formatRangeSummary, parsePageRanges } from './fileHelpers';
import { applyAllGrammarFixes, applyGrammarFix, checkGrammar, summarizeText } from './smartUtils';
import { applyNoiseGate, applySoftGain } from './audioUtils';
import {
  applyEdgeSharpen,
  clampMemeYPercent,
  computeAspectFitSize,
  computeMemeTextBlockY,
  removeBackgroundFloodFill,
  wrapCanvasText,
} from './imageUtils';
import { chunkIntoPages, computeCollageLayout, computePolaroidA4Layout, computeSinglePolaroidLayout, PAPER_SIZES } from './printLayout';
import {
  computeSmartPageSlices,
  convertCssRectToInset,
  fixDataUrlMime,
  isMidYInSlice,
  stripInvalidXmlChars,
  stripNonDataFontFaces,
} from './htmlToPdfHelper';
import {
  computeAutoFitScale,
  computeNiceAxisMax,
  formatBulletNumber,
  mapOfficeFont,
  resolveFieldText,
  sanitizeSvgMarkup,
  shouldRenderMasterPlaceholderText,
  sniffImageMime,
} from './pptxRenderer';
import { dedupePdfTextItems } from './pdfTextLayer';
import {
  buildResumeFilename,
  DEFAULT_RESUME_DATA,
  generateResumePdfBytes,
  groupResumeSections,
  parseBulletsText,
  wrapTextLines,
} from './resumeLayout';
import { PDFDocument } from 'pdf-lib';

test('parsePageRanges parses single pages, ranges, and deduplicates', () => {
  assert.deepEqual(parsePageRanges('1, 3-5, 4', 10), [1, 3, 4, 5]);
  assert.throws(() => parsePageRanges('0-2', 5));
  assert.throws(() => parsePageRanges('1-9', 5));
});

test('formatBytes and formatDuration format clearly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatDuration(3661), '1:01:01');
});

test('calculateEmi handles positive and zero interest rates', () => {
  const zero = calculateEmi(12000, 0, 12);
  assert.equal(zero.monthlyEmi, 1000);
  assert.equal(zero.totalInterest, 0);

  const loan = calculateEmi(100000, 12, 12);
  assert.ok(loan.monthlyEmi > 8884 && loan.monthlyEmi < 8886);
  assert.ok(loan.totalInterest > 6600);
});

test('calculateGst adds and removes GST symmetrically', () => {
  const added = calculateGst(1000, 18, 'add');
  assert.equal(added.gstAmount, 180);
  assert.equal(added.totalAmount, 1180);

  const removed = calculateGst(1180, 18, 'remove');
  assert.equal(Math.round(removed.baseAmount), 1000);
  assert.equal(Math.round(removed.gstAmount), 180);
});

test('calculateAge computes years, months, days accurately', () => {
  const age = calculateAge(new Date(2000, 0, 1), new Date(2026, 0, 1));
  assert.equal(age.years, 26);
  assert.equal(age.months, 0);
  assert.equal(age.days, 0);
  assert.equal(age.nextBirthdayDays, 0);
});

test('word counter, case converter, cgpa, units, password', () => {
  const stats = countTextStats('Hello world. How are you?\n\nFine!');
  assert.equal(stats.words, 6);
  assert.equal(stats.sentences, 3);
  assert.equal(stats.paragraphs, 2);

  assert.equal(convertCase('hello world test', 'camel'), 'helloWorldTest');
  assert.equal(convertCase('Hello World', 'snake'), 'hello_world');

  const cgpa = calculateCgpa([
    { credits: 4, gradePoint: 9 },
    { credits: 2, gradePoint: 6 },
  ]);
  assert.equal(cgpa.cgpa, 8);
  assert.equal(cgpa.totalCredits, 6);

  assert.equal(Math.round(convertUnit('temperature', 0, 'c', 'f')), 32);
  assert.equal(Math.round(convertUnit('length', 1, 'km', 'm')), 1000);

  const pw = generatePassword(20, { upper: true, lower: true, numbers: true, symbols: true });
  assert.equal(pw.length, 20);
});

test('smart offline helpers summarize, detect all mistakes, and apply fixes', () => {
  const summary = summarizeText(
    'ToolBasta runs in your browser. Privacy is the top priority for every user. Your files stay on your own device forever. Simple tools help families every day.',
    2
  );
  assert.ok(summary.includes('ToolBasta runs in your browser.'));

  const sample = 'i went to teh park with teh dog .hello';
  const issues = checkGrammar(sample);
  assert.ok(issues.length >= 5);
  const fixedAll = applyAllGrammarFixes(sample, issues);
  assert.equal(fixedAll, 'I went to the park with the dog. Hello');

  const firstOnly = applyGrammarFix(sample, issues[0]);
  assert.ok(firstOnly.startsWith('I went'));
});

test('audio DSP helpers soften noise and limit boosted peaks without clipping', () => {
  const quiet = new Float32Array(12000).fill(0.002);
  const gated = applyNoiseGate(quiet, 0.05, 44100);
  assert.ok(Math.abs(gated[gated.length - 1]) < 0.001);

  const loud = new Float32Array([0.5, 1.0, -1.0]);
  const boosted = applySoftGain(loud, 2.0);
  assert.ok(boosted[1] > 0.85 && boosted[1] < 1.0);
  assert.ok(boosted[2] < -0.85 && boosted[2] > -1.0);
});

test('image helpers preserve aspect ratio, remove corner background, keep borders, and wrap text', () => {
  const fit = computeAspectFitSize(3000, 1500, 2, 4096);
  assert.equal(fit.width, 4096);
  assert.equal(fit.height, 2048);

  // 4x4 white border with red 2x2 center
  const w = 4;
  const h = 4;
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const isCenter = x >= 1 && x <= 2 && y >= 1 && y <= 2;
      pixels[i] = isCenter ? 220 : 255;
      pixels[i + 1] = isCenter ? 20 : 255;
      pixels[i + 2] = isCenter ? 20 : 255;
      pixels[i + 3] = 255;
    }
  }
  removeBackgroundFloodFill(pixels, w, h, 20);
  assert.equal(pixels[3], 0); // top-left corner removed
  assert.equal(pixels[(1 * w + 1) * 4 + 3], 255); // red center preserved

  // Protect mask & interior white subject preservation (5x5: white outer, black outline ring, white inside!)
  const sw = 5;
  const sh = 5;
  const subject = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const isRing = (x === 1 || x === 3 || y === 1 || y === 3) && x >= 1 && x <= 3 && y >= 1 && y <= 3;
      const val = isRing ? 20 : 255;
      subject[i] = val; subject[i + 1] = val; subject[i + 2] = val; subject[i + 3] = 255;
    }
  }
  removeBackgroundFloodFill(subject, sw, sh, 20);
  assert.equal(subject[3], 0); // outer white removed
  assert.equal(subject[(2 * sw + 2) * 4 + 3], 255); // enclosed white inside subject MUST remain intact!

  // Explicit protectMask keeps a corner pixel even if it matches the background
  const guarded = new Uint8ClampedArray(w * h * 4).fill(255);
  const mask = new Uint8Array(w * h);
  mask[5] = 1;
  removeBackgroundFloodFill(guarded, w, h, 20, mask);
  assert.equal(guarded[5 * 4 + 3], 255);

  const sharp = applyEdgeSharpen(new Uint8ClampedArray(w * h * 4).fill(120), w, h);
  assert.equal(sharp[3], 120); // border alpha preserved (not 0)

  const lines = wrapCanvasText((s) => s.length * 10, 'hello world from toolbasta', 120);
  assert.ok(lines.length >= 2);
});

test('print layout helpers compute collage paper sizes and equally spaced A4 Polaroid 4-up pages', () => {
  const a4 = PAPER_SIZES.find((p) => p.id === 'a4-portrait')!;
  const auto = PAPER_SIZES.find((p) => p.id === 'auto')!;

  const autoLayout = computeCollageLayout(3, 2, 16, auto);
  assert.equal(autoLayout.cells.length, 3);
  assert.equal(autoLayout.canvasWidth, 2 * 420 + 3 * 16);

  const a4Layout = computeCollageLayout(3, 2, 16, a4);
  assert.equal(a4Layout.canvasWidth, 1654);
  assert.equal(a4Layout.canvasHeight, 2339);
  assert.equal(a4Layout.cells.length, 3);
  // Third item on incomplete row is horizontally centered
  const lastCellCenter = a4Layout.cells[2].x + a4Layout.cells[2].width / 2;
  assert.ok(Math.abs(lastCellCenter - a4Layout.canvasWidth / 2) < 1);

  const pol = computePolaroidA4Layout();
  assert.equal(pol.slots.length, 4);
  const [tl, tr, bl, br] = pol.slots;
  // Equal outer white margins left/right and top/bottom
  const leftMargin = tl.card.x;
  const rightMargin = pol.pageWidth - (tr.card.x + tr.card.width);
  const topMargin = tl.card.y;
  const bottomMargin = pol.pageHeight - (bl.card.y + bl.card.height);
  assert.ok(Math.abs(leftMargin - rightMargin) < 1);
  assert.ok(Math.abs(topMargin - bottomMargin) < 1);
  assert.ok(leftMargin > 80 && topMargin > 80);
  // No overlap between cards
  assert.ok(tl.card.x + tl.card.width < tr.card.x);
  assert.ok(tl.card.y + tl.card.height < bl.card.y);
  assert.ok(br.captionBox.height > 150);

  // Pagination: 5 photos -> 2 A4 pages (4 + 1)
  const pages = chunkIntoPages([1, 2, 3, 4, 5], 4);
  assert.deepEqual(pages, [[1, 2, 3, 4], [5]]);
});

test('Word SVG sanitizer and smart multi-page slicer protect lines and strip unsafe font urls', () => {
  assert.equal(stripInvalidXmlChars('Hello\x0bWorld\x0c!'), 'Hello World !');
  const css =
    '@font-face { font-family: "Ext"; src: url(blob:https://example/123); } ' +
    '@font-face { font-family: "Inline"; src: url(data:font/woff2;base64,AAA); } ' +
    'p { color: black; }';
  const cleaned = stripNonDataFontFaces(css);
  assert.ok(!cleaned.includes('blob:'));
  assert.ok(cleaned.includes('data:font/woff2'));
  assert.ok(cleaned.includes('p { color: black; }'));

  // Single short page stays 1 slice
  const single = computeSmartPageSlices(1050, 1056, []);
  assert.equal(single.length, 1);

  // Tall continuous section snaps upward above a line crossing the boundary
  const multi = computeSmartPageSlices(2400, 1000, [{ topPx: 985, bottomPx: 1015 }], 40, 40);
  assert.ok(multi.length >= 3);
  assert.equal(multi[0].startPx, 0);
  assert.ok(multi[0].endPx <= 985, `Expected break above 985, got ${multi[0].endPx}`);
  assert.equal(multi[1].startPx, multi[0].endPx);
  assert.equal(multi[multi.length - 1].endPx, 2400);
});

test('PPT auto-number formatter handles arabic, alpha, and roman list styles', () => {
  assert.equal(formatBulletNumber('arabicPeriod', 3), '3.');
  assert.equal(formatBulletNumber('arabicParenR', 2), '2)');
  assert.equal(formatBulletNumber('alphaLcPeriod', 1), 'a.');
  assert.equal(formatBulletNumber('alphaUcPeriod', 4), 'D.');
  assert.equal(formatBulletNumber('romanLcPeriod', 4), 'iv.');
  assert.equal(formatBulletNumber('romanUcPeriod', 9), 'IX.');
});

test('PPT image MIME sniffer, chart axis scaler, and normAutofit shrinker', () => {
  assert.equal(sniffImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'img.bin'), 'image/png');
  assert.equal(sniffImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'photo.dat'), 'image/jpeg');
  assert.equal(sniffImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), 'anim.bin'), 'image/gif');
  assert.equal(sniffImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]), 'x.bin'), 'image/webp');
  assert.equal(sniffImageMime(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'v.bin'), 'image/svg+xml');

  assert.equal(computeNiceAxisMax(0), 10);
  assert.equal(computeNiceAxisMax(42), 50);
  assert.equal(computeNiceAxisMax(18), 20);
  assert.equal(computeNiceAxisMax(740), 1000);

  assert.equal(computeAutoFitScale(100, 120), 1);
  const shrunk = computeAutoFitScale(200, 100);
  assert.ok(shrunk >= 0.55 && shrunk < 0.75, `Expected ~0.68, got ${shrunk}`);
  assert.equal(computeAutoFitScale(1000, 100, 0.55), 0.55);
});

test('classic academic resume helpers wrap, group, and generate a 1-page A4 PDF', async () => {
  assert.equal(buildResumeFilename('Yakshit Ranga'), 'yakshit-ranga-resume.pdf');
  assert.deepEqual(parseBulletsText('- First line\n* Second line\n• Third line\n\nFourth'), [
    'First line',
    'Second line',
    'Third line',
    'Fourth',
  ]);
  const wrapped = wrapTextLines('alpha beta gamma delta', 120, (s) => s.length * 10);
  assert.ok(wrapped.length >= 2);

  const grouped2 = groupResumeSections(DEFAULT_RESUME_DATA.sections, 'two-column');
  assert.equal(grouped2.fullTop.length, 2);
  assert.ok(grouped2.left.length >= 2);
  assert.ok(grouped2.right.length >= 2);

  const pdfBytes = await generateResumePdfBytes(DEFAULT_RESUME_DATA);
  assert.ok(pdfBytes.byteLength > 1000);
  const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
  assert.equal(header, '%PDF-');

  const parsed = await PDFDocument.load(pdfBytes);
  assert.equal(parsed.getPageCount(), 1);
  const { width, height } = parsed.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.28) < 1 && Math.abs(height - 841.89) < 1);

  // Privacy check: default template retains ONLY name, LinkedIn, and GitHub
  assert.equal(DEFAULT_RESUME_DATA.header.name, 'Yakshit Ranga');
  assert.equal(DEFAULT_RESUME_DATA.header.contactLine1, '');
  assert.equal(
    DEFAULT_RESUME_DATA.header.contactLine2,
    'linkedin.com/in/yakshit-ranga | github.com/yakshitranga'
  );
  const serialized = JSON.stringify(DEFAULT_RESUME_DATA);
  assert.ok(!serialized.includes('yakshit.ranga@gmail.com'));
  assert.ok(!serialized.includes('95603'));
  assert.ok(!serialized.includes('NIET'));
  assert.ok(!serialized.includes('Infosys'));
});

test('single-photo Polaroid sizing adapts to photo aspect ratio and exact 200 DPI PDF points', () => {
  const land = computeSinglePolaroidLayout(1600, 1000, 'cover');
  assert.equal(land.slots.length, 1);
  assert.ok(land.pageWidth > land.pageHeight, 'Landscape photo should produce a wider-than-tall Polaroid canvas');
  assert.ok(land.slots[0].photo.width > land.slots[0].photo.height);
  assert.ok(Math.abs(land.pdfWidthPt - land.pageWidth * (72 / 200)) < 0.05);
  assert.ok(Math.abs(land.pdfHeightPt - land.pageHeight * (72 / 200)) < 0.05);

  const port = computeSinglePolaroidLayout(900, 1600, 'cover');
  assert.equal(port.slots.length, 1);
  assert.ok(port.pageHeight > port.pageWidth, 'Portrait photo should produce a taller Polaroid canvas');
  assert.ok(port.slots[0].photo.height > port.slots[0].photo.width);

  // Extreme panorama clamped gently in cover mode, wider in contain mode
  const panoCover = computeSinglePolaroidLayout(3000, 1000, 'cover');
  const panoContain = computeSinglePolaroidLayout(3000, 1000, 'contain');
  const coverAspect = panoCover.slots[0].photo.width / panoCover.slots[0].photo.height;
  const containAspect = panoContain.slots[0].photo.width / panoContain.slots[0].photo.height;
  assert.ok(Math.abs(coverAspect - 1.45) < 0.02);
  assert.ok(Math.abs(containAspect - 1.75) < 0.02);
});

test('formatRangeSummary compacts sorted, duplicate, and empty page lists', () => {
  assert.equal(formatRangeSummary([1, 2, 3, 5, 7, 8]), '1-3, 5, 7-8');
  assert.equal(formatRangeSummary([8, 2, 1, 2, 3, 0, -4]), '1-3, 8');
  assert.equal(formatRangeSummary([4]), '4');
  assert.equal(formatRangeSummary([]), '');
});

test('dedupePdfTextItems eliminates duplicate overlapping lines while keeping distinct copies', () => {
  const deduped = dedupePdfTextItems([
    { text: 'Hello   World', xPt: 50, yPt: 700, widthPt: 80, fontSizePt: 12 },
    { text: 'Hello World', xPt: 51, yPt: 701, widthPt: 80, fontSizePt: 12 },
    { text: 'Hello World', xPt: 50, yPt: 650, widthPt: 80, fontSizePt: 12 },
    { text: '   ', xPt: 50, yPt: 600, widthPt: 10, fontSizePt: 12 },
  ]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].yPt, 700);
  assert.equal(deduped[1].yPt, 650);
});

test('Word clip-path, MIME sniffer, and half-open slice membership helpers work accurately', () => {
  assert.equal(convertCssRectToInset('rect(10% 80% 90% 5%)'), 'inset(10.00% 20.00% 10.00% 5.00%)');
  assert.equal(convertCssRectToInset('inset(10% 20%)'), 'inset(10% 20%)');

  assert.equal(
    fixDataUrlMime('data:;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'),
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
  );
  assert.equal(
    fixDataUrlMime('data:application/octet-stream;base64,/9j/4AAQSkZJRg=='),
    'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
  );
  assert.equal(
    fixDataUrlMime('data:image/png;base64,iVBORw0KGgo='),
    'data:image/png;base64,iVBORw0KGgo='
  );

  // Exact boundary belongs to slice 2, NEVER both slice 1 and slice 2
  assert.equal(isMidYInSlice(1000, 0, 1000, false), false);
  assert.equal(isMidYInSlice(1000, 1000, 2000, false), true);
  assert.equal(isMidYInSlice(2000, 1000, 2000, true), true);
});

test('PPTX field resolution, master placeholder suppression, and SVG sanitizer prevent duplicates & broken images', () => {
  assert.equal(resolveFieldText('slidenum', '‹#›', 3), '3');
  assert.equal(resolveFieldText('slidenum', '<#>', 7), '7');
  assert.equal(resolveFieldText('slidenum', '', 2), '2');
  assert.equal(resolveFieldText('datetime', '2026-12-25', 2), '2026-12-25');

  // Master content placeholders NEVER render template prompt text
  assert.equal(shouldRenderMasterPlaceholderText('title', 'Click to edit Master title style', false), false);
  assert.equal(shouldRenderMasterPlaceholderText('body', 'Some body text', false), false);
  // Master footer suppressed when slide defines its own OR when hf hides it OR when generic prompt text
  assert.equal(shouldRenderMasterPlaceholderText('ftr', 'Acme Confidential', true), false);
  assert.equal(shouldRenderMasterPlaceholderText('ftr', 'Acme Confidential', false, { ftr: true }), false);
  assert.equal(shouldRenderMasterPlaceholderText('ftr', 'Footer', false), false);
  assert.equal(shouldRenderMasterPlaceholderText('ftr', 'Acme Confidential', false), true);
  assert.equal(shouldRenderMasterPlaceholderText('sldNum', '‹#›', false), true);
  assert.equal(shouldRenderMasterPlaceholderText('sldNum', '‹#›', true), false);

  const fixedSvg = sanitizeSvgMarkup('<svg viewBox="0 0 120 80"><rect width="120" height="80"/></svg>');
  assert.ok(fixedSvg.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(fixedSvg.includes('width="120"'));
  assert.ok(fixedSvg.includes('height="80"'));
});

test('mapOfficeFont is idempotent and never emits unbalanced quotes for Canvas2D', () => {
  const inputs = [
    undefined,
    '',
    'Calibri',
    'Times New Roman',
    'Custom Corp Sans',
    'Weird "Quoted" Font',
    '"Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif',
  ];
  for (const inp of inputs) {
    const once = mapOfficeFont(inp);
    const twice = mapOfficeFont(once);
    const quotes = (once.match(/"/g) || []).length;
    assert.equal(quotes % 2, 0, `Unbalanced quotes in "${once}" for input ${String(inp)}`);
    assert.equal(twice, once, `mapOfficeFont should be idempotent for ${String(inp)}`);
  }
});

test('meme text vertical positioning clamps safely and keeps multi-line blocks inside bounds', () => {
  assert.equal(clampMemeYPercent(-25), 0);
  assert.equal(clampMemeYPercent(145), 100);
  assert.equal(clampMemeYPercent(42.6), 43);
  assert.equal(clampMemeYPercent(Number.NaN), 0);

  // Canvas 600px tall, 2 lines @ 50px = 100px block, 12px padding -> minY=12, maxY=488
  assert.equal(computeMemeTextBlockY(0, 600, 2, 50, 12), 12);
  assert.equal(computeMemeTextBlockY(50, 600, 2, 50, 12), 250);
  assert.equal(computeMemeTextBlockY(100, 600, 2, 50, 12), 488);
});

