import JSZip from 'jszip';
import { readFileAsArrayBuffer } from './fileHelpers';

const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const P_NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

const REL_ATTR_NAMES = new Set(['id', 'embed', 'link', 'dm', 'lo', 'qs', 'cs', 'blip', 'pict']);

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
  wdp: 'image/vnd.ms-photo',
  xml: 'application/xml',
  rels: 'application/vnd.openxmlformats-package.relationships+xml',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function stripBom(xml: string): string {
  return xml.charCodeAt(0) === 0xfeff ? xml.slice(1) : xml;
}

function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(stripBom(xml), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Malformed XML inside Office file.');
  }
  return doc;
}

function serializeXml(doc: Document): string {
  const out = new XMLSerializer().serializeToString(doc);
  return out.startsWith('<?xml') ? out : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n${out}`;
}

function ensureXmlnsR(doc: Document): void {
  const root = doc.documentElement;
  if (!root.hasAttribute('xmlns:r')) {
    root.setAttribute('xmlns:r', R_NS);
  }
}

function getPrefixFor(el: Element, nsUri: string, fallback: string): string {
  if (el.namespaceURI === nsUri) return el.prefix ? `${el.prefix}:` : '';
  for (const attr of Array.from(el.attributes)) {
    if (attr.name.startsWith('xmlns:') && attr.value === nsUri) {
      return `${attr.name.slice(6)}:`;
    }
  }
  return fallback;
}

function resolveZipPath(baseFilePath: string, target: string): string {
  const clean = target.replace(/\\/g, '/');
  if (clean.startsWith('/')) return clean.slice(1);
  const parts = baseFilePath.split('/').slice(0, -1);
  for (const seg of clean.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

function relativeZipPath(fromFilePath: string, toFilePath: string): string {
  const fromParts = fromFilePath.split('/').slice(0, -1);
  const toParts = toFilePath.split('/');
  let i = 0;
  while (i < fromParts.length && i < toParts.length && fromParts[i] === toParts[i]) i++;
  const ups = fromParts.slice(i).map(() => '..');
  return [...ups, ...toParts.slice(i)].join('/');
}

function relsPathFor(partPath: string): string {
  const idx = partPath.lastIndexOf('/');
  if (idx === -1) return `_rels/${partPath}.rels`;
  return `${partPath.slice(0, idx)}/_rels/${partPath.slice(idx + 1)}.rels`;
}

function getFileName(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

function getDirName(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function getExt(path: string): string {
  const name = getFileName(path);
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function splitNameExt(name: string): [string, string] {
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return [name, ''];
  return [name.slice(0, idx), name.slice(idx)];
}

function findMaxRId(relsDoc: Document): number {
  let max = 0;
  const rels = Array.from(relsDoc.getElementsByTagNameNS(REL_NS, 'Relationship'));
  const all = rels.length > 0 ? rels : Array.from(relsDoc.getElementsByTagName('Relationship'));
  for (const el of all) {
    const m = /^rId(\d+)$/i.exec(el.getAttribute('Id') ?? '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

function ensureContentTypeDefault(ctDoc: Document, ext: string, contentType?: string) {
  const lower = ext.toLowerCase();
  if (!lower) return;
  const resolved = contentType ?? MIME_BY_EXT[lower];
  if (!resolved) return;
  const root = ctDoc.documentElement;
  const ns = root.namespaceURI || CT_NS;
  const prefix = getEffectiveRelationshipPrefix(ctDoc);
  const existing = Array.from(root.getElementsByTagName('Default')).concat(
    Array.from(root.getElementsByTagNameNS(CT_NS, 'Default'))
  );
  if (existing.some((el) => (el.getAttribute('Extension') ?? '').toLowerCase() === lower)) return;
  const node = ctDoc.createElementNS(ns, `${prefix}Default`);
  node.setAttribute('Extension', lower);
  node.setAttribute('ContentType', resolved);
  root.appendChild(node);
}

function getOverrideContentType(ctDoc: Document, partPath: string): string | undefined {
  const norm = `/${partPath.replace(/^\/+/, '')}`;
  const nodes = Array.from(ctDoc.documentElement.getElementsByTagName('Override')).concat(
    Array.from(ctDoc.documentElement.getElementsByTagNameNS(CT_NS, 'Override'))
  );
  for (const n of nodes) {
    if ((n.getAttribute('PartName') ?? '').toLowerCase() === norm.toLowerCase()) {
      return n.getAttribute('ContentType') ?? undefined;
    }
  }
  return undefined;
}

function ensureContentTypeOverride(ctDoc: Document, partPath: string, contentType: string) {
  const norm = `/${partPath.replace(/^\/+/, '')}`;
  const root = ctDoc.documentElement;
  const ns = root.namespaceURI || CT_NS;
  const prefix = getEffectiveRelationshipPrefix(ctDoc);
  const existing = Array.from(root.getElementsByTagName('Override')).concat(
    Array.from(root.getElementsByTagNameNS(CT_NS, 'Override'))
  );
  if (existing.some((n) => (n.getAttribute('PartName') ?? '').toLowerCase() === norm.toLowerCase())) return;
  const node = ctDoc.createElementNS(ns, `${prefix}Override`);
  node.setAttribute('PartName', norm);
  node.setAttribute('ContentType', contentType);
  root.appendChild(node);
}

function getRelationships(relsDoc: Document): Element[] {
  const a = Array.from(relsDoc.getElementsByTagNameNS(REL_NS, 'Relationship'));
  return a.length > 0 ? a : Array.from(relsDoc.getElementsByTagName('Relationship'));
}

function createRelationship(
  relsDoc: Document,
  id: string,
  type: string,
  target: string,
  external = false
): Element {
  const root = relsDoc.documentElement;
  const ns = root.namespaceURI || REL_NS;
  const prefix = root.prefix ? `${root.prefix}:` : '';
  const el = relsDoc.createElementNS(ns, `${prefix}Relationship`);
  el.setAttribute('Id', id);
  el.setAttribute('Type', type);
  el.setAttribute('Target', target);
  if (external) el.setAttribute('TargetMode', 'External');
  root.appendChild(el);
  return el;
}

function sanitizeContentTypes(ctDoc: Document, zip: JSZip): void {
  const root = ctDoc.documentElement;
  const zipPathsByLower = new Map<string, string>();
  for (const [k, obj] of Object.entries(zip.files)) {
    if (!obj.dir) zipPathsByLower.set(k.toLowerCase(), k);
  }

  const seenDefaults = new Set<string>();
  const seenOverrides = new Set<string>();

  for (const child of Array.from(root.children)) {
    if (child.localName === 'Default') {
      const ext = (child.getAttribute('Extension') ?? '').toLowerCase();
      if (!ext || seenDefaults.has(ext)) {
        root.removeChild(child);
      } else {
        seenDefaults.add(ext);
        child.setAttribute('Extension', ext);
      }
    } else if (child.localName === 'Override') {
      const rawPart = (child.getAttribute('PartName') ?? '').replace(/^\/+/, '');
      const realPath = zipPathsByLower.get(rawPart.toLowerCase());
      if (!realPath || seenOverrides.has(realPath.toLowerCase())) {
        root.removeChild(child);
      } else {
        seenOverrides.add(realPath.toLowerCase());
        child.setAttribute('PartName', `/${realPath}`);
      }
    }
  }
}

function stripDanglingRelRefs(doc: Document, removedIds: Set<string>): void {
  if (removedIds.size === 0) return;
  const toRemove: Element[] = [];
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el === doc.documentElement) continue;
    for (const attr of Array.from(el.attributes)) {
      const isRelAttr = attr.namespaceURI === R_NS || attr.name.startsWith('r:');
      if (isRelAttr && REL_ATTR_NAMES.has(attr.localName) && removedIds.has(attr.value)) {
        toRemove.push(el);
        break;
      }
    }
  }
  for (const el of toRemove) {
    el.parentNode?.removeChild(el);
  }
}

function getEffectiveRelationshipPrefix(ctDoc: Document): string {
  const root = ctDoc.documentElement;
  return root.prefix ? `${root.prefix}:` : '';
}

function getChildrenByLocalName(el: Element, localName: string): Element[] {
  return Array.from(el.children).filter((c) => c.localName === localName);
}

function findFirstByLocalName(root: Document | Element, localName: string): Element | null {
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) return all[i];
  }
  return null;
}

function remapDocxNodeRefs(node: Node, relMap: Map<string, string>, nextId: () => number) {
  if (node.nodeType !== 1) return;
  const el = node as Element;

  // Remap r:id, r:embed, r:link, etc.
  for (const attr of Array.from(el.attributes)) {
    const isRelNs = attr.namespaceURI === R_NS || attr.name.startsWith('r:');
    if (isRelNs && REL_ATTR_NAMES.has(attr.localName)) {
      const mapped = relMap.get(attr.value);
      if (mapped) attr.value = mapped;
    }
  }

  // Ensure drawing IDs stay unique across merged Word files
  if (el.localName === 'docPr' || el.localName === 'cNvPr') {
    if (el.hasAttribute('id') && /^\d+$/.test(el.getAttribute('id') ?? '')) {
      el.setAttribute('id', String(nextId()));
    }
  }

  for (const child of Array.from(el.childNodes)) {
    remapDocxNodeRefs(child, relMap, nextId);
  }
}

export async function mergeDocxFiles(
  files: File[],
  onProgress?: (pct: number) => void,
  isCancelled?: () => boolean
): Promise<Blob> {
  if (files.length < 2) throw new Error('Pick at least 2 Word (.docx) files to merge.');
  onProgress?.(5);

  const baseBuf = await readFileAsArrayBuffer(files[0]);
  const baseZip = await JSZip.loadAsync(baseBuf);

  const docEntry = baseZip.file('word/document.xml');
  if (!docEntry) throw new Error(`"${files[0].name}" is not a valid .docx file.`);

  const baseDoc = parseXml(await docEntry.async('text'));
  const baseBody = findFirstByLocalName(baseDoc, 'body');
  if (!baseBody) throw new Error(`"${files[0].name}" is missing document body XML.`);

  const baseRelsPath = 'word/_rels/document.xml.rels';
  const baseRelsEntry = baseZip.file(baseRelsPath);
  const baseRelsDoc = baseRelsEntry
    ? parseXml(await baseRelsEntry.async('text'))
    : parseXml(`<Relationships xmlns="${REL_NS}"></Relationships>`);

  const baseCtEntry = baseZip.file('[Content_Types].xml');
  if (!baseCtEntry) throw new Error(`"${files[0].name}" is missing [Content_Types].xml.`);
  const baseCtDoc = parseXml(await baseCtEntry.async('text'));

  const baseStylesEntry = baseZip.file('word/styles.xml');
  const baseStylesDoc = baseStylesEntry ? parseXml(await baseStylesEntry.async('text')) : null;
  const existingStyleIds = new Set<string>();
  if (baseStylesDoc) {
    for (const s of getChildrenByLocalName(baseStylesDoc.documentElement, 'style')) {
      const sid = s.getAttribute('w:styleId') ?? s.getAttributeNS(W_NS, 'styleId');
      if (sid) existingStyleIds.add(sid);
    }
  }

  let nextRelNum = findMaxRId(baseRelsDoc) + 1;
  let nextDocPrId = 10000;
  const allocRelId = () => `rId${nextRelNum++}`;
  const allocDocPrId = () => ++nextDocPrId;

  // Scan base document for highest existing docPr id
  const scanIds = (el: Element) => {
    if ((el.localName === 'docPr' || el.localName === 'cNvPr') && /^\d+$/.test(el.getAttribute('id') ?? '')) {
      nextDocPrId = Math.max(nextDocPrId, Number(el.getAttribute('id')) + 1);
    }
    for (const c of Array.from(el.children)) scanIds(c);
  };
  scanIds(baseBody);

  // Locate trailing sectPr of base document so appended content sits before it
  const baseSectPr = Array.from(baseBody.children).find((c) => c.localName === 'sectPr') ?? null;

  for (let i = 1; i < files.length; i++) {
    if (isCancelled?.()) throw new Error('Cancelled.');
    onProgress?.(Math.round(10 + (i / files.length) * 75));

    const srcBuf = await readFileAsArrayBuffer(files[i]);
    const srcZip = await JSZip.loadAsync(srcBuf);
    const srcDocEntry = srcZip.file('word/document.xml');
    if (!srcDocEntry) throw new Error(`"${files[i].name}" is not a valid .docx file.`);

    const srcDoc = parseXml(await srcDocEntry.async('text'));
    const srcBody = findFirstByLocalName(srcDoc, 'body');
    if (!srcBody) continue;

    const srcRelsEntry = srcZip.file('word/_rels/document.xml.rels');
    const srcRelsDoc = srcRelsEntry ? parseXml(await srcRelsEntry.async('text')) : null;
    const srcCtEntry = srcZip.file('[Content_Types].xml');
    const srcCtDoc = srcCtEntry ? parseXml(await srcCtEntry.async('text')) : null;

    // Import missing style definitions so headings/custom styles stay exact
    if (baseStylesDoc) {
      const srcStylesEntry = srcZip.file('word/styles.xml');
      if (srcStylesEntry) {
        const srcStylesDoc = parseXml(await srcStylesEntry.async('text'));
        for (const st of getChildrenByLocalName(srcStylesDoc.documentElement, 'style')) {
          const sid = st.getAttribute('w:styleId') ?? st.getAttributeNS(W_NS, 'styleId');
          if (sid && !existingStyleIds.has(sid)) {
            existingStyleIds.add(sid);
            baseStylesDoc.documentElement.appendChild(baseStylesDoc.importNode(st, true));
          }
        }
      }
    }

    // Copy relationships (media, drawings, hyperlinks, etc.) and build old->new rId map
    const relMap = new Map<string, string>();
    if (srcRelsDoc) {
      for (const rel of getRelationships(srcRelsDoc)) {
        const oldId = rel.getAttribute('Id') ?? '';
        const type = rel.getAttribute('Type') ?? '';
        const target = rel.getAttribute('Target') ?? '';
        const isExt = (rel.getAttribute('TargetMode') ?? '').toLowerCase() === 'external';
        if (!oldId || !type || !target) continue;

        // Skip document-level singletons that base doc already owns
        if (
          !isExt &&
          /\/(styles|settings|webSettings|fontTable|theme|numbering|footnotes|endnotes|comments)$/i.test(type)
        ) {
          continue;
        }

        if (isExt) {
          const newId = allocRelId();
          createRelationship(baseRelsDoc, newId, type, target, true);
          relMap.set(oldId, newId);
          continue;
        }

        const srcTargetPath = resolveZipPath('word/document.xml', target);
        const srcTargetFile = srcZip.file(srcTargetPath);
        if (!srcTargetFile) continue;

        const dir = getDirName(srcTargetPath);
        const [stem, extDot] = splitNameExt(getFileName(srcTargetPath));
        const destPath = `${dir}/m${i}_${stem}${extDot}`;
        baseZip.file(destPath, await srcTargetFile.async('uint8array'));

        const ext = getExt(destPath);
        const overrideCt = srcCtDoc ? getOverrideContentType(srcCtDoc, srcTargetPath) : undefined;
        if (overrideCt) {
          ensureContentTypeOverride(baseCtDoc, destPath, overrideCt);
        } else if (ext) {
          ensureContentTypeDefault(baseCtDoc, ext);
        }

        // If the copied part is XML with its own rels (e.g., chart), copy its rels & referenced assets
        const subRelsPath = relsPathFor(srcTargetPath);
        const subRelsFile = srcZip.file(subRelsPath);
        if (subRelsFile) {
          const subRelsDoc = parseXml(await subRelsFile.async('text'));
          for (const sr of getRelationships(subRelsDoc)) {
            const st = sr.getAttribute('Target') ?? '';
            const sExt = (sr.getAttribute('TargetMode') ?? '').toLowerCase() === 'external';
            if (!st || sExt) continue;
            const sPath = resolveZipPath(srcTargetPath, st);
            const sFile = srcZip.file(sPath);
            if (!sFile) continue;
            const [sStem, sDot] = splitNameExt(getFileName(sPath));
            const sDest = `${getDirName(sPath)}/m${i}_${sStem}${sDot}`;
            baseZip.file(sDest, await sFile.async('uint8array'));
            sr.setAttribute('Target', relativeZipPath(destPath, sDest));
            const sCt = srcCtDoc ? getOverrideContentType(srcCtDoc, sPath) : undefined;
            if (sCt) ensureContentTypeOverride(baseCtDoc, sDest, sCt);
            else ensureContentTypeDefault(baseCtDoc, getExt(sDest));
          }
          baseZip.file(relsPathFor(destPath), serializeXml(subRelsDoc));
        }

        const newId = allocRelId();
        createRelationship(baseRelsDoc, newId, type, relativeZipPath('word/document.xml', destPath));
        relMap.set(oldId, newId);
      }
    }

    // Insert page break before each appended Word document
    const breakP = baseDoc.createElementNS(W_NS, 'w:p');
    const breakR = baseDoc.createElementNS(W_NS, 'w:r');
    const breakBr = baseDoc.createElementNS(W_NS, 'w:br');
    breakBr.setAttributeNS(W_NS, 'w:type', 'page');
    breakR.appendChild(breakBr);
    breakP.appendChild(breakR);
    baseBody.insertBefore(breakP, baseSectPr);

    // Import all body children except trailing sectPr
    for (const child of Array.from(srcBody.children)) {
      if (child.localName === 'sectPr') continue;
      const imported = baseDoc.importNode(child, true);
      remapDocxNodeRefs(imported, relMap, allocDocPrId);
      baseBody.insertBefore(imported, baseSectPr);
    }
  }

  baseZip.file('word/document.xml', serializeXml(baseDoc));
  baseZip.file(baseRelsPath, serializeXml(baseRelsDoc));
  baseZip.file('[Content_Types].xml', serializeXml(baseCtDoc));
  if (baseStylesDoc) baseZip.file('word/styles.xml', serializeXml(baseStylesDoc));

  onProgress?.(92);
  const blob = await baseZip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  onProgress?.(100);
  return blob;
}

export interface PptMergeResult {
  blob: Blob;
  slideCount: number;
  sizeMismatch: boolean;
}

function findZipFileCI(zip: JSZip, targetPath: string): { path: string; file: JSZip.JSZipObject } | null {
  const direct = zip.file(targetPath);
  if (direct) return { path: targetPath, file: direct };
  const lower = targetPath.toLowerCase();
  for (const [k, obj] of Object.entries(zip.files)) {
    if (!obj.dir && k.toLowerCase() === lower) {
      return { path: k, file: obj };
    }
  }
  return null;
}

function collectUsedUintIds(doc: Document, localNames: Set<string>, out: Set<number>): void {
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (localNames.has(el.localName)) {
      const val = Number(el.getAttribute('id') ?? '');
      if (Number.isFinite(val) && val > 0) out.add(val);
    }
  }
}

function updatePptAppXmlSlideCount(appDoc: Document, slideCount: number): void {
  const slidesEl = findFirstByLocalName(appDoc, 'Slides');
  if (slidesEl) slidesEl.textContent = String(slideCount);

  // Safely align HeadingPairs "Slide Titles" + TitlesOfParts ONLY when structure is strictly canonical
  const headingPairs = findFirstByLocalName(appDoc, 'HeadingPairs');
  const titlesOfParts = findFirstByLocalName(appDoc, 'TitlesOfParts');
  if (!headingPairs || !titlesOfParts) return;

  const hpVec = findFirstByLocalName(headingPairs, 'vector');
  const tpVec = findFirstByLocalName(titlesOfParts, 'vector');
  if (!hpVec || !tpVec) return;

  const variants = getChildrenByLocalName(hpVec, 'variant');
  if (variants.length % 2 !== 0) return;

  const parts = Array.from(tpVec.children);
  if (parts.some((p) => p.localName !== 'lpstr')) return;

  let slideTitlesCountIdx = -1;
  let offsetBeforeSlides = 0;
  let oldSlideTitlesCount = 0;
  let sumCounts = 0;

  for (let i = 0; i + 1 < variants.length; i += 2) {
    const label = (findFirstByLocalName(variants[i], 'lpstr')?.textContent ?? '').trim();
    const countEl = findFirstByLocalName(variants[i + 1], 'i4');
    const c = Number(countEl?.textContent ?? '');
    if (!Number.isInteger(c) || c < 0) return;
    if (label === 'Slide Titles') {
      slideTitlesCountIdx = i + 1;
      oldSlideTitlesCount = c;
    } else if (slideTitlesCountIdx < 0) {
      offsetBeforeSlides += c;
    }
    sumCounts += c;
  }

  if (slideTitlesCountIdx < 0 || sumCounts !== parts.length) return;

  const countEl = findFirstByLocalName(variants[slideTitlesCountIdx], 'i4');
  if (countEl) countEl.textContent = String(slideCount);

  const sampleLpstr = parts[0];
  const vtNs = sampleLpstr?.namespaceURI || tpVec.namespaceURI || 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes';
  const vtTag = sampleLpstr?.tagName || (tpVec.prefix ? `${tpVec.prefix}:lpstr` : 'vt:lpstr');
  // Ensure xmlns:vt is declared when using a vt: prefix
  if (vtTag.includes(':')) {
    const pref = vtTag.split(':')[0];
    if (!appDoc.documentElement.hasAttribute(`xmlns:${pref}`) && !tpVec.hasAttribute(`xmlns:${pref}`)) {
      tpVec.setAttribute(`xmlns:${pref}`, vtNs);
    }
  }

  const keepBefore = parts.slice(0, offsetBeforeSlides);
  const keepAfter = parts.slice(offsetBeforeSlides + oldSlideTitlesCount);

  while (tpVec.firstChild) tpVec.removeChild(tpVec.firstChild);
  for (const el of keepBefore) tpVec.appendChild(el);
  for (let s = 1; s <= slideCount; s++) {
    const item = appDoc.createElementNS(vtNs, vtTag);
    item.textContent = `Slide ${s}`;
    tpVec.appendChild(item);
  }
  for (const el of keepAfter) tpVec.appendChild(el);
  tpVec.setAttribute('size', String(keepBefore.length + slideCount + keepAfter.length));
}

function getRelAttr(el: Element): string {
  return el.getAttributeNS(R_NS, 'id') || el.getAttribute('r:id') || '';
}

function regenerateCreationIds(doc: Document, seed: () => number): void {
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === 'creationId' && el.hasAttribute('val')) {
      el.setAttribute('val', String(seed()));
    }
  }
}

export async function mergePptxFiles(
  files: File[],
  onProgress?: (pct: number) => void,
  isCancelled?: () => boolean
): Promise<PptMergeResult> {
  if (files.length < 2) throw new Error('Pick at least 2 PowerPoint (.pptx) files to merge.');
  onProgress?.(5);

  const baseZip = await JSZip.loadAsync(await readFileAsArrayBuffer(files[0]));
  const presEntry = findZipFileCI(baseZip, 'ppt/presentation.xml');
  if (!presEntry) throw new Error(`"${files[0].name}" is not a valid .pptx file.`);

  const basePresDoc = parseXml(await presEntry.file.async('text'));
  const basePresRelsPath = 'ppt/_rels/presentation.xml.rels';
  const basePresRelsEntry = findZipFileCI(baseZip, basePresRelsPath);
  if (!basePresRelsEntry) throw new Error(`"${files[0].name}" is missing presentation relationships.`);
  const basePresRelsDoc = parseXml(await basePresRelsEntry.file.async('text'));

  const baseCtEntry = findZipFileCI(baseZip, '[Content_Types].xml');
  if (!baseCtEntry) throw new Error(`"${files[0].name}" is missing [Content_Types].xml.`);
  const baseCtDoc = parseXml(await baseCtEntry.file.async('text'));

  // Ensure XML declaration / default Content Types exist
  ensureContentTypeDefault(baseCtDoc, 'xml', 'application/xml');
  ensureContentTypeDefault(baseCtDoc, 'rels', 'application/vnd.openxmlformats-package.relationships+xml');

  const pPrefix = getPrefixFor(basePresDoc.documentElement, P_NS, 'p:');
  const pNs = basePresDoc.documentElement.namespaceURI || P_NS;

  const sldIdLst =
    findFirstByLocalName(basePresDoc, 'sldIdLst') ??
    (() => {
      const node = basePresDoc.createElementNS(pNs, `${pPrefix}sldIdLst`);
      basePresDoc.documentElement.appendChild(node);
      return node;
    })();

  let sldMasterIdLst = findFirstByLocalName(basePresDoc, 'sldMasterIdLst');
  if (!sldMasterIdLst) {
    sldMasterIdLst = basePresDoc.createElementNS(pNs, `${pPrefix}sldMasterIdLst`);
    basePresDoc.documentElement.insertBefore(sldMasterIdLst, sldIdLst);
  }

  // Ensure xmlns:r is declared on root presentation element for strict XML parsers
  ensureXmlnsR(basePresDoc);

  const baseSldSz = findFirstByLocalName(basePresDoc, 'sldSz');
  const baseCx = baseSldSz?.getAttribute('cx') ?? '';
  const baseCy = baseSldSz?.getAttribute('cy') ?? '';
  let sizeMismatch = false;

  // Collect ALL existing numeric IDs across base presentation & base slideMasters so zero collisions can occur
  const usedHighIds = new Set<number>();
  collectUsedUintIds(basePresDoc, new Set(['sldMasterId']), usedHighIds);
  for (const [zipPath, obj] of Object.entries(baseZip.files)) {
    if (!obj.dir && /^ppt\/slidemasters\/[^/]+\.xml$/i.test(zipPath)) {
      const mDoc = parseXml(await obj.async('text'));
      collectUsedUintIds(mDoc, new Set(['sldLayoutId']), usedHighIds);
    }
  }

  let nextRelNum = findMaxRId(basePresRelsDoc) + 1;
  let nextSldId = 256;
  let nextHighId = 2147483648;
  for (const id of usedHighIds) {
    if (id >= nextHighId && id < 4294900000) nextHighId = id + 1;
  }
  let nextCreationId = 1000000000 + Math.floor(Math.random() * 500000000);
  let seq = 100;

  const allocHighId = (): string => {
    while (usedHighIds.has(nextHighId)) nextHighId++;
    usedHighIds.add(nextHighId);
    return String(nextHighId++);
  };
  const allocCreationId = (): number => ++nextCreationId;

  for (const el of getChildrenByLocalName(sldIdLst, 'sldId')) {
    const id = Number(el.getAttribute('id') ?? '0');
    if (Number.isFinite(id) && id >= nextSldId) nextSldId = id + 1;
  }

  let totalSlides = getChildrenByLocalName(sldIdLst, 'sldId').length;

  for (let i = 1; i < files.length; i++) {
    if (isCancelled?.()) throw new Error('Cancelled.');
    onProgress?.(Math.round(10 + (i / files.length) * 75));

    const srcZip = await JSZip.loadAsync(await readFileAsArrayBuffer(files[i]));
    const srcPresEntry = findZipFileCI(srcZip, 'ppt/presentation.xml');
    const srcPresRelsEntry = findZipFileCI(srcZip, 'ppt/_rels/presentation.xml.rels');
    const srcCtEntry = findZipFileCI(srcZip, '[Content_Types].xml');
    if (!srcPresEntry || !srcPresRelsEntry || !srcCtEntry) {
      throw new Error(`"${files[i].name}" is not a valid .pptx file.`);
    }

    const srcPresDoc = parseXml(await srcPresEntry.file.async('text'));
    const srcPresRelsDoc = parseXml(await srcPresRelsEntry.file.async('text'));
    const srcCtDoc = parseXml(await srcCtEntry.file.async('text'));

    const srcSldSz = findFirstByLocalName(srcPresDoc, 'sldSz');
    if (baseCx && baseCy && srcSldSz) {
      if (srcSldSz.getAttribute('cx') !== baseCx || srcSldSz.getAttribute('cy') !== baseCy) {
        sizeMismatch = true;
      }
    }

    const srcPresRelById = new Map<string, Element>();
    for (const r of getRelationships(srcPresRelsDoc)) {
      const id = r.getAttribute('Id');
      if (id) srcPresRelById.set(id, r);
    }

    // Per-deck cache mapping lowercase original part path -> cloned destination path (breaks master<->layout cycles)
    const clonedPathMap = new Map<string, string>();
    const clonedMasters = new Set<string>();

    const allocDestPath = (srcPath: string): string => {
      const dir = getDirName(srcPath);
      const [stem, extDot] = splitNameExt(getFileName(srcPath));
      const cleanStem = stem.replace(/[^\w-]/g, '_');
      return `${dir}/${cleanStem}_m${i}_${++seq}${extDot}`;
    };

    const clonePart = async (rawSrcPath: string): Promise<string | null> => {
      const found = findZipFileCI(srcZip, rawSrcPath);
      if (!found) return null;
      const srcPath = found.path;
      const key = srcPath.toLowerCase();

      const existing = clonedPathMap.get(key);
      if (existing) return existing;

      const destPath = allocDestPath(srcPath);
      clonedPathMap.set(key, destPath);

      const ext = getExt(srcPath);
      const isXml = ext === 'xml';
      const overrideCt = getOverrideContentType(srcCtDoc, srcPath);

      const isMaster = /^ppt\/slidemasters\/[^/]+\.xml$/i.test(srcPath);
      const isSlide = /^ppt\/slides\/[^/]+\.xml$/i.test(srcPath);
      if (isMaster) clonedMasters.add(destPath);

      if (!isXml) {
        baseZip.file(destPath, await found.file.async('uint8array'));
        if (overrideCt) ensureContentTypeOverride(baseCtDoc, destPath, overrideCt);
        else ensureContentTypeDefault(baseCtDoc, ext);
        return destPath;
      }

      const xmlText = await found.file.async('text');
      const partDoc = parseXml(xmlText);
      const keptRelIds = new Set<string>();
      const removedRelIds = new Set<string>();

      // Copy & rewrite companion .rels recursively
      const srcRelsFound = findZipFileCI(srcZip, relsPathFor(srcPath));
      if (srcRelsFound) {
        const partRelsDoc = parseXml(await srcRelsFound.file.async('text'));
        const toRemove: Element[] = [];
        const seenRelIds = new Set<string>();
        for (const rel of getRelationships(partRelsDoc)) {
          const rid = rel.getAttribute('Id') ?? '';
          const type = rel.getAttribute('Type') ?? '';
          const target = rel.getAttribute('Target') ?? '';
          const isExt = (rel.getAttribute('TargetMode') ?? '').toLowerCase() === 'external';
          if (rid && seenRelIds.has(rid)) {
            toRemove.push(rel);
            continue;
          }
          if (rid) seenRelIds.add(rid);

          if (!target || isExt) {
            if (rid) keptRelIds.add(rid);
            continue;
          }

          // Skip speaker notes / comments / handoutMaster (and clean any XML refs below).
          // Keep tags intact because slides/masters reference them via <p:custDataLst><p:tags r:id="..."/>.
          if (/\/(notesSlide|notesMaster|comments|commentAuthors|handoutMaster)$/i.test(type)) {
            if (rid) removedRelIds.add(rid);
            toRemove.push(rel);
            continue;
          }

          const targetSrcPath = resolveZipPath(srcPath, target);
          const targetDestPath = await clonePart(targetSrcPath);
          if (!targetDestPath) {
            if (rid) removedRelIds.add(rid);
            toRemove.push(rel);
            continue;
          }
          rel.setAttribute('Target', relativeZipPath(destPath, targetDestPath));
          if (rid) keptRelIds.add(rid);
        }
        for (const rem of toRemove) {
          rem.parentNode?.removeChild(rem);
        }
        baseZip.file(relsPathFor(destPath), serializeXml(partRelsDoc));
      }

      // Remove any XML elements referencing stripped/missing relationship IDs so PowerPoint sees zero dangling refs
      if (removedRelIds.size > 0) {
        stripDanglingRelRefs(partDoc, removedRelIds);
      }

      // CRITICAL for Microsoft PowerPoint: every <p:sldLayoutId id="..."> across ALL masters
      // in the presentation MUST be globally unique, and every r:id must exist in this master's .rels
      if (isMaster) {
        ensureXmlnsR(partDoc);
        const layoutIdLst = findFirstByLocalName(partDoc, 'sldLayoutIdLst');
        if (layoutIdLst) {
          for (const lid of getChildrenByLocalName(layoutIdLst, 'sldLayoutId')) {
            const rid = getRelAttr(lid);
            if (rid && !keptRelIds.has(rid)) {
              lid.parentNode?.removeChild(lid);
              continue;
            }
            lid.setAttribute('id', allocHighId());
          }
        }
      }

      // Avoid duplicate p14:creationId values across cloned slides and masters
      if (isMaster || isSlide) {
        ensureXmlnsR(partDoc);
        regenerateCreationIds(partDoc, allocCreationId);
      }

      baseZip.file(destPath, serializeXml(partDoc));
      if (overrideCt) ensureContentTypeOverride(baseCtDoc, destPath, overrideCt);
      else ensureContentTypeDefault(baseCtDoc, ext);
      return destPath;
    };

    const srcSldIdLst = findFirstByLocalName(srcPresDoc, 'sldIdLst');
    if (!srcSldIdLst) continue;

    for (const sldIdEl of getChildrenByLocalName(srcSldIdLst, 'sldId')) {
      const oldRId = getRelAttr(sldIdEl);
      const rel = srcPresRelById.get(oldRId);
      if (!rel) continue;
      const target = rel.getAttribute('Target') ?? '';
      const slideSrcPath = resolveZipPath('ppt/presentation.xml', target);
      const slideDestPath = await clonePart(slideSrcPath);
      if (!slideDestPath) continue;

      const newRId = `rId${nextRelNum++}`;
      createRelationship(
        basePresRelsDoc,
        newRId,
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide',
        relativeZipPath('ppt/presentation.xml', slideDestPath)
      );

      const newSldEl = basePresDoc.createElementNS(pNs, `${pPrefix}sldId`);
      newSldEl.setAttribute('id', String(nextSldId++));
      newSldEl.setAttributeNS(R_NS, 'r:id', newRId);
      sldIdLst.appendChild(newSldEl);
      totalSlides++;
    }

    // Register every newly cloned slideMaster inside base presentation.xml <p:sldMasterIdLst>
    for (const masterDestPath of clonedMasters) {
      const masterRId = `rId${nextRelNum++}`;
      createRelationship(
        basePresRelsDoc,
        masterRId,
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster',
        relativeZipPath('ppt/presentation.xml', masterDestPath)
      );
      const mEl = basePresDoc.createElementNS(pNs, `${pPrefix}sldMasterId`);
      mEl.setAttribute('id', allocHighId());
      mEl.setAttributeNS(R_NS, 'r:id', masterRId);
      sldMasterIdLst.appendChild(mEl);
    }
  }

  // Keep docProps/app.xml slide metadata aligned with merged slide count
  const appXmlEntry = findZipFileCI(baseZip, 'docProps/app.xml');
  if (appXmlEntry) {
    try {
      const appDoc = parseXml(await appXmlEntry.file.async('text'));
      updatePptAppXmlSlideCount(appDoc, totalSlides);
      baseZip.file(appXmlEntry.path, serializeXml(appDoc));
    } catch {
      // Non-fatal metadata update
    }
  }

  // Final pass: remove duplicate/orphaned Content_Types entries and match exact zip entry casing
  sanitizeContentTypes(baseCtDoc, baseZip);

  baseZip.file(presEntry.path, serializeXml(basePresDoc));
  baseZip.file(basePresRelsEntry.path, serializeXml(basePresRelsDoc));
  baseZip.file(baseCtEntry.path, serializeXml(baseCtDoc));

  onProgress?.(92);
  const blob = await baseZip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  onProgress?.(100);
  return { blob, slideCount: totalSlides, sizeMismatch };
}
