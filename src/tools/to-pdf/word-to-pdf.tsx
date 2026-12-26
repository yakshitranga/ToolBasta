import React, { useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import mammoth from 'mammoth';
import { Download, Printer } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';
import { convertCssRectToInset, fixDataUrlMime, renderElementPagesToPdf } from '../../utils/htmlToPdfHelper';

function isLegacyOleFile(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 4) return false;
  const b = new Uint8Array(buf, 0, 4);
  return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
}

function isZipHeader(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 4) return false;
  const b = new Uint8Array(buf, 0, 4);
  return b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (v) => {
        window.clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Race double requestAnimationFrame against a short timer because mobile WebViews
 * and clipped iframes can throttle rAF callbacks.
 */
async function waitNextFrames(win: Window, maxMs = 120): Promise<void> {
  await Promise.race([
    new Promise<void>((resolve) => {
      try {
        win.requestAnimationFrame(() => win.requestAnimationFrame(() => resolve()));
      } catch {
        resolve();
      }
    }),
    new Promise<void>((resolve) => window.setTimeout(resolve, maxMs)),
  ]);
}

/**
 * Wait until all embedded images (both <img> and VML <svg><image>) inside the isolated
 * Word iframe are loaded/decoded, repairing any missing/octet-stream MIME types emitted
 * by docx-preview's case-sensitive [Content_Types].xml lookup.
 */
async function waitForWordAssets(doc: Document): Promise<void> {
  // Repair missing MIME types BEFORE waiting for load/decode
  doc.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const rawSrc = img.getAttribute('src') || '';
    if (rawSrc) {
      const fixed = fixDataUrlMime(rawSrc);
      if (fixed !== rawSrc) img.setAttribute('src', fixed);
    }
  });
  doc.querySelectorAll('image').forEach((svgImg) => {
    const rawHref = svgImg.getAttribute('href') || svgImg.getAttribute('xlink:href') || '';
    if (rawHref) {
      const fixed = fixDataUrlMime(rawHref);
      if (fixed !== rawHref) {
        svgImg.removeAttribute('xlink:href');
        svgImg.setAttribute('href', fixed);
      }
    }
  });

  const imgs = Array.from(doc.querySelectorAll<HTMLImageElement>('img'));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          window.setTimeout(done, 2500);
        });
      }
      if (img.naturalWidth > 0 && typeof img.decode === 'function') {
        try {
          await Promise.race([
            img.decode(),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
          ]);
        } catch {
          // ignore decode error on inline svg/broken image
        }
      }
    })
  );
}

/**
 * Mount an isolated same-origin iframe inside a clipped in-viewport wrapper
 * (NO opacity: 0, NO left: -12000px — avoids Chrome/Android rAF & load throttling).
 * App styles, Tailwind Preflight, A+ scaling, and dark mode can never touch Word layouts.
 */
async function createIsolatedWordFrame(): Promise<{ wrapper: HTMLDivElement; iframe: HTMLIFrameElement; doc: Document }> {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('aria-hidden', 'true');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '0';
  wrapper.style.top = '0';
  wrapper.style.width = '1px';
  wrapper.style.height = '1px';
  wrapper.style.overflow = 'hidden';
  wrapper.style.pointerEvents = 'none';
  wrapper.style.zIndex = '-1';

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.style.width = '1400px';
  iframe.style.height = '1800px';
  iframe.style.border = '0';
  iframe.style.background = '#ffffff';

  wrapper.appendChild(iframe);

  const loaded = new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        window.clearInterval(poll);
        window.clearTimeout(timer);
        resolve();
      }
    };
    iframe.addEventListener('load', finish, { once: true });
    const poll = window.setInterval(() => {
      try {
        if (iframe.contentDocument?.readyState === 'complete' && iframe.contentDocument.body) {
          finish();
        }
      } catch {
        // ignore cross-origin race
      }
    }, 40);
    const timer = window.setTimeout(finish, 1500);
  });

  iframe.srcdoc =
    '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#ffffff;color:#000000;}</style></head><body></body></html>';
  document.body.appendChild(wrapper);
  await loaded;

  const doc = iframe.contentDocument;
  if (!doc || !doc.body) {
    wrapper.remove();
    throw new Error('Could not initialize isolated Word renderer.');
  }
  return { wrapper, iframe, doc };
}

/**
 * Clean up docx-preview output inside the isolated iframe:
 * - Remove outer grey wrapper/shadow so captured PDF pages have pure white edges.
 * - Allow overflowing sections to expand instead of silently clipping bottom content.
 * - Provide clean font fallbacks so Word docs don't balloon on devices missing Office fonts.
 */
function prepareWordPagesForPdf(doc: Document, isFallbackHtml = false): void {
  const cleanStyle = doc.createElement('style');
  cleanStyle.textContent = isFallbackHtml
    ? `
      html, body { margin: 0; padding: 0; background: #ffffff; color: #111827; font-family: "Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif; font-size: 11pt; line-height: 1.45; }
      section.docx { width: 816px; min-height: 1056px; padding: 72px; box-sizing: border-box; background: #ffffff; overflow: visible; }
      section.docx h1 { font-size: 20pt; margin: 0 0 10px; line-height: 1.25; }
      section.docx h2 { font-size: 15pt; margin: 16px 0 8px; line-height: 1.3; }
      section.docx h3 { font-size: 12.5pt; margin: 14px 0 6px; line-height: 1.3; }
      section.docx p { margin: 0 0 8px; }
      section.docx ul, section.docx ol { margin: 4px 0 10px; padding-left: 24px; }
      section.docx img { max-width: 100%; height: auto; }
      section.docx table { width: 100%; border-collapse: collapse; border-spacing: 0; margin: 10px 0; }
      section.docx td, section.docx th { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; box-sizing: border-box; }
      @page { size: auto; margin: 0; }
    `
    : `
      html, body { margin: 0; padding: 0; background: #ffffff; color: #000000; }
      .docx-wrapper { background: #ffffff !important; padding: 0 !important; margin: 0 !important; display: block !important; align-items: flex-start !important; }
      .docx-wrapper > section.docx { margin: 0 !important; box-shadow: none !important; overflow: visible !important; }
      section.docx { position: relative; box-sizing: border-box; background: #ffffff; overflow: visible !important; font-family: Calibri, "Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif; }
      section.docx img { max-width: none; }
      section.docx table { border-collapse: collapse; border-spacing: 0; }
      section.docx td, section.docx th { box-sizing: border-box; }
      @media print {
        html, body, .docx-wrapper { background: #ffffff !important; margin: 0 !important; padding: 0 !important; }
        section.docx { page-break-after: always; break-after: page; margin: 0 !important; box-shadow: none !important; }
        section.docx:last-child { page-break-after: auto; break-after: auto; }
      }
      @page { size: auto; margin: 0; }
    `;
  doc.head.appendChild(cleanStyle);

  const sections = Array.from(doc.querySelectorAll<HTMLElement>('section.docx'));
  const win = doc.defaultView || window;
  for (const sec of sections) {
    sec.style.margin = '0';
    sec.style.boxShadow = 'none';
    sec.style.overflow = 'visible';
    if (!sec.style.position || sec.style.position === 'static') {
      sec.style.position = 'relative';
    }
    sec.style.boxSizing = 'border-box';

    // Ensure headers & footers keep clean clearance and never collide with body text
    const cs = win.getComputedStyle(sec);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const secW = sec.getBoundingClientRect().width || sec.offsetWidth || 816;
    const contentW = Math.max(120, secW - padL - padR);

    // Clamp non-floating images that genuinely overflow the page's printable content width
    sec.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
      const clip = img.style.clipPath;
      if (clip && /^rect\(/i.test(clip.trim())) {
        img.style.clipPath = convertCssRectToInset(clip);
      }
      const pos = win.getComputedStyle(img).position;
      if (pos === 'absolute' || pos === 'fixed') return;
      const inHeaderFooter = Boolean(img.closest('header, footer'));
      const maxW = inHeaderFooter ? secW - 16 : contentW;
      const r = img.getBoundingClientRect();
      if (r.width > maxW + 4 && !img.closest('svg')) {
        const aspect = r.height > 0 ? r.height / r.width : 0;
        img.style.width = `${Math.floor(maxW)}px`;
        img.style.height = aspect > 0 ? `${Math.round(maxW * aspect)}px` : 'auto';
        img.style.maxWidth = '100%';
      }
    });

    // Ensure header/footer stay contained visually inside top/bottom bands
    sec.querySelectorAll<HTMLElement>(':scope > header, :scope > footer').forEach((hf) => {
      hf.style.boxSizing = 'border-box';
      hf.style.position = 'relative';
      hf.style.zIndex = '2';
    });
  }

  // Only relax fixed-height table rows that actually clip wrapped lines
  doc.querySelectorAll<HTMLTableRowElement>('section.docx table tr').forEach((tr) => {
    if (tr.style.height && tr.style.height !== 'auto' && tr.scrollHeight > tr.clientHeight + 2) {
      tr.style.minHeight = tr.style.height;
      tr.style.height = 'auto';
    }
  });
}

async function renderWordIntoFrame(
  buf: ArrayBuffer,
  doc: Document,
  onStatus: (label: string, pct: number) => void,
  shouldCancel: () => boolean
): Promise<boolean> {
  let usedFallback = false;
  onStatus('Parsing Word document...', 26);

  try {
    // Always clear before rendering to guarantee zero duplicate DOM trees
    doc.body.innerHTML = '';
    // ignoreFonts: true avoids decoding heavy embedded .odttf fonts that stall browsers.
    // ignoreLastRenderedPageBreak: false preserves Word's page breaks, first-page headers, and footers.
    // renderAltChunks: false prevents nested iframes that can hang mobile WebViews.
    await withTimeout(
      renderAsync(buf.slice(0), doc.body, doc.head, {
        inWrapper: true,
        ignoreWidth: false,
        ignoreHeight: false,
        ignoreFonts: true,
        breakPages: true,
        ignoreLastRenderedPageBreak: false,
        useBase64URL: true,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
        renderEndnotes: true,
        renderAltChunks: false,
        debug: false,
        experimental: false,
      }),
      20000,
      'Word layout parser timed out'
    );
    if (!doc.querySelector('section.docx')) {
      throw new Error('No pages produced by primary layout engine');
    }
  } catch (err) {
    if (shouldCancel()) throw new Error('Cancelled');
    console.warn('Primary docx-preview failed, using mammoth fallback:', err);
    usedFallback = true;
    onStatus('Using compatibility mode...', 30);
    doc.body.innerHTML = '';
    const result = await withTimeout(
      mammoth.convertToHtml({ arrayBuffer: buf.slice(0) }),
      15000,
      'Compatibility converter timed out'
    );
    const sec = doc.createElement('section');
    sec.className = 'docx';
    sec.innerHTML = result.value || '<p></p>';
    doc.body.appendChild(sec);
  }

  if (shouldCancel()) throw new Error('Cancelled');
  onStatus('Preparing pages...', 34);
  prepareWordPagesForPdf(doc, usedFallback);
  onStatus('Loading images...', 38);
  await waitForWordAssets(doc);
  if (shouldCancel()) throw new Error('Cancelled');
  await waitNextFrames(doc.defaultView || window, 120);
  return usedFallback;
}

export default function WordToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [statusLabel, setStatusLabel] = useState('Rendering pages...');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const cancelRef = useRef(false);

  const validateAndRead = async (target: File, onReadPct: (pct: number) => void): Promise<ArrayBuffer> => {
    const buf = await readFileAsArrayBuffer(target, onReadPct);
    if (isLegacyOleFile(buf)) {
      throw new Error('Old .doc files are not supported. Open it in Word and save as .docx first.');
    }
    if (!isZipHeader(buf)) {
      throw new Error('This file is not a valid .docx Word document.');
    }
    return buf;
  };

  const run = async () => {
    if (!file) return;
    cancelRef.current = false;
    setProgress(5);
    setStatusLabel('Reading Word file...');
    setError('');
    setDone('');

    let wrapper: HTMLDivElement | null = null;
    try {
      const buf = await validateAndRead(file, (pct) => {
        if (!cancelRef.current) setProgress(Math.round(5 + pct * 0.13));
      });
      if (cancelRef.current) return;

      setProgress(20);
      setStatusLabel('Preparing layout engine...');
      const frame = await createIsolatedWordFrame();
      wrapper = frame.wrapper;
      const doc = frame.doc;

      const usedFallback = await renderWordIntoFrame(
        buf,
        doc,
        (label, pct) => {
          if (!cancelRef.current) {
            setStatusLabel(label);
            setProgress(pct);
          }
        },
        () => cancelRef.current
      );

      if (cancelRef.current) return;
      setStatusLabel('Rendering PDF pages...');
      setProgress(42);

      const bytes = await renderElementPagesToPdf(doc.body, 'section.docx', {
        preferNative: true,
        paginateSections: true,
        preservePageSize: true,
        shouldCancel: () => cancelRef.current,
        onProgress: (pct) => {
          if (!cancelRef.current) setProgress(Math.round(42 + pct * 0.56));
        },
      });
      if (cancelRef.current) return;

      setStatusLabel('Saving PDF...');
      setProgress(99);
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}.pdf`);
      setDone(
        usedFallback
          ? 'PDF downloaded using compatibility layout with selectable text.'
          : 'PDF downloaded with original layout and selectable text.'
      );
    } catch (e) {
      if (e instanceof Error && e.message === 'Cancelled') {
        setError('Conversion cancelled.');
      } else {
        const msg = e instanceof Error && e.message ? e.message : 'Could not convert this .docx file.';
        setError(msg);
      }
    } finally {
      if (wrapper && wrapper.parentNode) {
        wrapper.parentNode.removeChild(wrapper);
      }
      setProgress(null);
    }
  };

  const runVectorPrint = async () => {
    if (!file) return;
    cancelRef.current = false;
    setProgress(5);
    setStatusLabel('Reading Word file...');
    setError('');
    setDone('');

    let wrapper: HTMLDivElement | null = null;
    try {
      const buf = await validateAndRead(file, (pct) => {
        if (!cancelRef.current) setProgress(Math.round(5 + pct * 0.15));
      });
      if (cancelRef.current) return;

      setProgress(22);
      setStatusLabel('Preparing vector print view...');
      const frame = await createIsolatedWordFrame();
      wrapper = frame.wrapper;
      const iframe = frame.iframe;
      const doc = frame.doc;

      await renderWordIntoFrame(
        buf,
        doc,
        (label, pct) => {
          if (!cancelRef.current) {
            setStatusLabel(label);
            setProgress(pct);
          }
        },
        () => cancelRef.current
      );
      if (cancelRef.current) return;

      setProgress(95);
      const printWin = iframe.contentWindow;
      if (!printWin || typeof printWin.print !== 'function') {
        throw new Error('Vector print is not available on this device. Use Convert to PDF instead.');
      }
      doc.title = stripExtension(file.name);
      printWin.focus();
      printWin.print();
      setDone('Opened system print view. Choose "Save as PDF" for crisp vector text.');

      // Keep the iframe briefly while the OS print dialog initializes
      const toRemove = wrapper;
      wrapper = null;
      window.setTimeout(() => {
        if (toRemove.parentNode) toRemove.parentNode.removeChild(toRemove);
      }, 60_000);
    } catch (e) {
      if (e instanceof Error && e.message === 'Cancelled') {
        setError('Cancelled.');
      } else {
        setError(e instanceof Error && e.message ? e.message : 'Could not open vector print view.');
      }
    } finally {
      if (wrapper && wrapper.parentNode) {
        wrapper.parentNode.removeChild(wrapper);
      }
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Word to PDF" summary="Convert .docx preserving fonts, lists, tables, image positions, and page layout.">
      <StepSection step={1} title="Add Word file">
        <DropZone
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          label="Drop a .docx file"
          onFiles={(fs) => {
            setFile(fs[0] ?? null);
            setDone('');
            setError('');
          }}
        />
        {file && <FileSummaryList files={[file]} onRemove={() => setFile(null)} />}
      </StepSection>

      <StepSection step={2} title="Convert">
        {progress !== null && (
          <div className="mb-3">
            <PencilProgress
              progress={progress}
              label={statusLabel}
              onCancel={() => {
                cancelRef.current = true;
              }}
            />
          </div>
        )}
        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
            <Download className="w-5 h-5" aria-hidden="true" />
            Convert to PDF
          </button>
          <button type="button" onClick={runVectorPrint} disabled={!file || progress !== null} className="sketch-btn">
            <Printer className="w-5 h-5" aria-hidden="true" />
            Print / Vector PDF
          </button>
        </div>
        <p className="text-sm text-[var(--tb-ink-muted)] mt-2.5 mb-0">
          For very large docs or crisp vector fonts, choose Print / Vector PDF and select Save as PDF.
        </p>
      </StepSection>

      <StepSection step={3} title="Result">
        {done ? <SuccessBanner message={done} /> : <p className="m-0 text-[var(--tb-ink-muted)]">PDF downloads automatically.</p>}
      </StepSection>
    </ToolLayout>
  );
}
