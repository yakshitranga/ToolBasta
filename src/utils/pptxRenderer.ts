import JSZip from 'jszip';
import type { PdfTextItem } from './pdfTextLayer';

const EMU_PER_INCH = 914400;
const PT_PER_INCH = 72;

interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface TransformBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  flipH: boolean;
  flipV: boolean;
}

interface LevelStyleDef {
  defSizePt?: number;
  defBold?: boolean;
  defItalic?: boolean;
  defColor?: RgbColor;
  defAlign?: string;
  defFont?: string;
  marLPx?: number;
  indentPx?: number;
  buChar?: string | null;
  buAutoNum?: string | null;
  buNone?: boolean;
  buColor?: RgbColor | null;
  buSzPct?: number | null;
  spaceAfterPt?: number;
  spaceBeforePt?: number;
  lineSpcPct?: number;
}

interface PlaceholderInfo {
  type?: string;
  idx?: string;
  box?: TransformBox;
  defSizePt?: number;
  defBold?: boolean;
  defColor?: RgbColor;
  defAlign?: string;
  levels?: Record<number, LevelStyleDef>;
}

interface ThemeData {
  colors: Record<string, RgbColor>;
  majorFont: string;
  minorFont: string;
  clrMap?: Record<string, string>;
  bgFillStyles?: Element[];
}

interface MasterTxStyles {
  titleStyle: Record<number, LevelStyleDef>;
  bodyStyle: Record<number, LevelStyleDef>;
  otherStyle: Record<number, LevelStyleDef>;
}

function getKids(parent: Element | null | undefined, localName: string): Element[] {
  if (!parent) return [];
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) out.push(child);
  }
  return out;
}

function getKid(parent: Element | null | undefined, localName: string): Element | null {
  if (!parent) return null;
  for (let i = 0; i < parent.children.length; i++) {
    if (parent.children[i].localName === localName) return parent.children[i];
  }
  return null;
}

function findAll(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  const walk = (node: Element) => {
    for (let i = 0; i < node.children.length; i++) {
      const ch = node.children[i];
      if (ch.localName === localName) out.push(ch);
      walk(ch);
    }
  };
  walk(parent);
  return out;
}

function findFirst(parent: Element | null | undefined, localName: string): Element | null {
  if (!parent) return null;
  for (let i = 0; i < parent.children.length; i++) {
    const ch = parent.children[i];
    if (ch.localName === localName) return ch;
    const nested = findFirst(ch, localName);
    if (nested) return nested;
  }
  return null;
}

function attr(el: Element | null | undefined, name: string): string | null {
  if (!el) return null;
  return el.getAttribute(name);
}

function attrNS(el: Element | null | undefined, localName: string): string | null {
  if (!el) return null;
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i];
    if (
      (a.localName === localName && (a.prefix === 'r' || a.namespaceURI?.includes('relationships'))) ||
      a.name === `r:${localName}`
    ) {
      return a.value;
    }
  }
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i];
    if (a.localName === localName || a.name === localName) return a.value;
  }
  return null;
}

function parseHexColor(hex: string | null, alpha = 1): RgbColor | null {
  if (!hex) return null;
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b, a: alpha };
  }
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b, a: alpha };
  }
  return null;
}

function rgbToCss(c: RgbColor): string {
  const r = Math.max(0, Math.min(255, Math.round(c.r)));
  const g = Math.max(0, Math.min(255, Math.round(c.g)));
  const b = Math.max(0, Math.min(255, Math.round(c.b)));
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, c.a))})`;
}

function rgbToHsl(c: RgbColor): [number, number, number] {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number, a: number): RgbColor {
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v, a };
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: hue2rgb(p, q, h + 1 / 3) * 255,
    g: hue2rgb(p, q, h) * 255,
    b: hue2rgb(p, q, h - 1 / 3) * 255,
    a,
  };
}

function applyColorModifiers(base: RgbColor, el: Element): RgbColor {
  let c: RgbColor = { ...base };
  const lumMod = getKid(el, 'lumMod');
  const lumOff = getKid(el, 'lumOff');
  const satMod = getKid(el, 'satMod');
  const satOff = getKid(el, 'satOff');
  const hueMod = getKid(el, 'hueMod');
  const tint = getKid(el, 'tint');
  const shade = getKid(el, 'shade');
  const alpha = getKid(el, 'alpha');
  const alphaMod = getKid(el, 'alphaMod');

  if (lumMod || lumOff || satMod || satOff || hueMod) {
    const [h, s, l] = rgbToHsl(c);
    let nh = h;
    let ns = s;
    let nl = l;
    if (hueMod) nh = (nh * (Number(attr(hueMod, 'val') ?? 100000) / 100000)) % 1;
    if (satMod) ns *= Number(attr(satMod, 'val') ?? 100000) / 100000;
    if (satOff) ns += Number(attr(satOff, 'val') ?? 0) / 100000;
    if (lumMod) nl *= Number(attr(lumMod, 'val') ?? 100000) / 100000;
    if (lumOff) nl += Number(attr(lumOff, 'val') ?? 0) / 100000;
    c = hslToRgb(nh, Math.max(0, Math.min(1, ns)), Math.max(0, Math.min(1, nl)), c.a);
  }
  if (tint) {
    const t = Number(attr(tint, 'val') ?? 100000) / 100000;
    c = { r: c.r + (255 - c.r) * (1 - t), g: c.g + (255 - c.g) * (1 - t), b: c.b + (255 - c.b) * (1 - t), a: c.a };
  }
  if (shade) {
    const s = Number(attr(shade, 'val') ?? 100000) / 100000;
    c = { r: c.r * s, g: c.g * s, b: c.b * s, a: c.a };
  }
  if (alpha) {
    c.a = (Number(attr(alpha, 'val') ?? 100000) / 100000) * c.a;
  }
  if (alphaMod) {
    c.a = (Number(attr(alphaMod, 'val') ?? 100000) / 100000) * c.a;
  }
  return c;
}

const DEFAULT_THEME: ThemeData = {
  colors: {
    dk1: { r: 17, g: 24, b: 39, a: 1 },
    lt1: { r: 255, g: 255, b: 255, a: 1 },
    dk2: { r: 31, g: 73, b: 125, a: 1 },
    lt2: { r: 238, g: 236, b: 225, a: 1 },
    tx1: { r: 17, g: 24, b: 39, a: 1 },
    bg1: { r: 255, g: 255, b: 255, a: 1 },
    tx2: { r: 31, g: 73, b: 125, a: 1 },
    bg2: { r: 238, g: 236, b: 225, a: 1 },
    accent1: { r: 68, g: 114, b: 196, a: 1 },
    accent2: { r: 237, g: 125, b: 49, a: 1 },
    accent3: { r: 165, g: 165, b: 165, a: 1 },
    accent4: { r: 255, g: 192, b: 0, a: 1 },
    accent5: { r: 91, g: 155, b: 213, a: 1 },
    accent6: { r: 112, g: 173, b: 71, a: 1 },
    hlink: { r: 5, g: 99, b: 193, a: 1 },
    folHlink: { r: 149, g: 79, b: 114, a: 1 },
  },
  majorFont: 'Calibri, Arial, sans-serif',
  minorFont: 'Calibri, Arial, sans-serif',
};

const PRESET_COLORS: Record<string, string> = {
  black: '000000',
  white: 'FFFFFF',
  red: 'FF0000',
  green: '008000',
  blue: '0000FF',
  yellow: 'FFFF00',
  cyan: '00FFFF',
  magenta: 'FF00FF',
  gray: '808080',
  grey: '808080',
  darkGray: 'A9A9A9',
  lightGray: 'D3D3D3',
  orange: 'FFA500',
  purple: '800080',
  navy: '000080',
  teal: '008080',
  maroon: '800000',
  silver: 'C0C0C0',
  gold: 'FFD700',
  pink: 'FFC0CB',
  brown: 'A52A2A',
};

function resolveZipPath(baseFile: string, target: string): string {
  const cleaned = target.replace(/\\/g, '/');
  if (cleaned.startsWith('/')) return cleaned.slice(1);
  const parts = baseFile.replace(/\\/g, '/').split('/').slice(0, -1);
  for (const seg of cleaned.split('/')) {
    if (seg === '.' || !seg) continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

/**
 * Case-insensitive zip entry lookup so real-world decks with mixed casing
 * (e.g. PPT/Slides/Slide1.xml or ppt/media/Image1.PNG) never silently drop slides, themes, or images.
 */
function findZipEntryCI(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const exact = zip.file(path);
  if (exact) return exact;
  const targetLower = path.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  for (const name of Object.keys(zip.files)) {
    if (name.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase() === targetLower) {
      return zip.file(name);
    }
  }
  return null;
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

async function readXml(zip: JSZip, path: string): Promise<Document | null> {
  const f = findZipEntryCI(zip, path);
  if (!f) return null;
  const text = stripBom(await f.async('string'));
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return null;
  return doc;
}

async function readRels(zip: JSZip, partPath: string): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
  const norm = partPath.replace(/\\/g, '/');
  const slashIdx = norm.lastIndexOf('/');
  const dir = slashIdx >= 0 ? norm.slice(0, slashIdx) : '';
  const file = slashIdx >= 0 ? norm.slice(slashIdx + 1) : norm;
  const relPath = dir ? `${dir}/_rels/${file}.rels` : `_rels/${file}.rels`;
  const doc = await readXml(zip, relPath);
  if (!doc) return map;
  for (const rel of findAll(doc.documentElement, 'Relationship')) {
    const id = attr(rel, 'Id');
    const target = attr(rel, 'Target');
    const type = attr(rel, 'Type') ?? '';
    const mode = attr(rel, 'TargetMode');
    if (id && target && mode !== 'External') {
      map.set(id, { target: resolveZipPath(norm, target), type });
    }
  }
  return map;
}

export function mapOfficeFont(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '"Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif';
  // Already a CSS font-family fallback stack — sanitize stray unbalanced quotes and return as-is
  if (trimmed.includes(',')) {
    const parts = trimmed
      .split(',')
      .map((p) => p.trim().replace(/["'\\]/g, '').trim())
      .filter(Boolean)
      .map((p) => (p.includes(' ') ? `"${p}"` : p));
    return parts.length > 0 ? parts.join(', ') : '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
  }
  const f = trimmed.replace(/["'\\]/g, '').trim();
  if (!f) return '"Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif';
  const low = f.toLowerCase();
  if (low === 'calibri' || low === 'aptos' || low === 'carlito') {
    return 'Calibri, Carlito, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  }
  if (low === 'cambria' || low === 'caladea' || low === 'georgia') {
    return `"${f}", Caladea, Georgia, "Liberation Serif", serif`;
  }
  if (low === 'times new roman') {
    return '"Times New Roman", "Liberation Serif", Georgia, serif';
  }
  if (low === 'consolas' || low === 'courier new') {
    return `"${f}", "Liberation Mono", monospace`;
  }
  if (low === 'arial' || low === 'helvetica' || low === 'segoe ui' || low === 'roboto' || low === 'lato' || low === 'open sans' || low === 'poppins' || low === 'montserrat') {
    return `"${f}", "Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif`;
  }
  return `"${f}", "Segoe UI", Arial, sans-serif`;
}

async function loadTheme(zip: JSZip, themePath: string): Promise<ThemeData> {
  const doc = await readXml(zip, themePath);
  if (!doc) return DEFAULT_THEME;
  const colors: Record<string, RgbColor> = { ...DEFAULT_THEME.colors };
  const clrScheme = findFirst(doc.documentElement, 'clrScheme');
  if (clrScheme) {
    for (let i = 0; i < clrScheme.children.length; i++) {
      const entry = clrScheme.children[i];
      const name = entry.localName;
      const srgb = getKid(entry, 'srgbClr');
      const sys = getKid(entry, 'sysClr');
      const parsed = srgb
        ? parseHexColor(attr(srgb, 'val'))
        : sys
          ? parseHexColor(attr(sys, 'lastClr') ?? attr(sys, 'val'))
          : null;
      if (parsed) colors[name] = parsed;
    }
    colors.bg1 = colors.lt1;
    colors.tx1 = colors.dk1;
    colors.bg2 = colors.lt2;
    colors.tx2 = colors.dk2;
  }
  const majorLatin = findFirst(findFirst(doc.documentElement, 'majorFont'), 'latin');
  const minorLatin = findFirst(findFirst(doc.documentElement, 'minorFont'), 'latin');
  const bgFillLst = findFirst(doc.documentElement, 'bgFillStyleLst');
  const bgFillStyles = bgFillLst ? Array.from(bgFillLst.children) : [];
  return {
    colors,
    majorFont: mapOfficeFont(attr(majorLatin, 'typeface')),
    minorFont: mapOfficeFont(attr(minorLatin, 'typeface')),
    bgFillStyles,
  };
}

/**
 * Apply <p:clrMap> or <a:overrideClrMapping> so dark themes (e.g. bg1="dk1" tx1="lt1")
 * render crisp light text on dark backgrounds instead of invisible black-on-black.
 */
function applyColorMap(base: ThemeData, clrMapEl: Element | null | undefined): ThemeData {
  if (!clrMapEl) return base;
  const keys = ['bg1', 'tx1', 'bg2', 'tx2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
  const nextColors: Record<string, RgbColor> = { ...base.colors };
  const nextMap: Record<string, string> = { ...(base.clrMap ?? {}) };
  let changed = false;
  for (const k of keys) {
    const mapped = attr(clrMapEl, k);
    if (mapped && base.colors[mapped]) {
      nextColors[k] = base.colors[mapped];
      nextMap[k] = mapped;
      changed = true;
    }
  }
  return changed ? { ...base, colors: nextColors, clrMap: nextMap } : base;
}

function applyThemeOverride(base: ThemeData, overrideDoc: Document | null): ThemeData {
  if (!overrideDoc) return base;
  const colors = { ...base.colors };
  const clrScheme = findFirst(overrideDoc.documentElement, 'clrScheme');
  if (clrScheme) {
    for (let i = 0; i < clrScheme.children.length; i++) {
      const entry = clrScheme.children[i];
      const name = entry.localName;
      const srgb = getKid(entry, 'srgbClr');
      const sys = getKid(entry, 'sysClr');
      const parsed = srgb
        ? parseHexColor(attr(srgb, 'val'))
        : sys
          ? parseHexColor(attr(sys, 'lastClr') ?? attr(sys, 'val'))
          : null;
      if (parsed) colors[name] = parsed;
    }
  }
  const majorLatin = findFirst(findFirst(overrideDoc.documentElement, 'majorFont'), 'latin');
  const minorLatin = findFirst(findFirst(overrideDoc.documentElement, 'minorFont'), 'latin');
  const out: ThemeData = {
    colors,
    majorFont: attr(majorLatin, 'typeface') ? mapOfficeFont(attr(majorLatin, 'typeface')) : base.majorFont,
    minorFont: attr(minorLatin, 'typeface') ? mapOfficeFont(attr(minorLatin, 'typeface')) : base.minorFont,
    clrMap: base.clrMap,
  };
  // Re-apply existing clrMap onto overridden base palette
  if (base.clrMap) {
    for (const [k, target] of Object.entries(base.clrMap)) {
      if (out.colors[target]) out.colors[k] = out.colors[target];
    }
  } else {
    out.colors.bg1 = out.colors.lt1;
    out.colors.tx1 = out.colors.dk1;
    out.colors.bg2 = out.colors.lt2;
    out.colors.tx2 = out.colors.dk2;
  }
  return out;
}

function resolveColor(parent: Element | null | undefined, theme: ThemeData): RgbColor | null {
  if (!parent) return null;
  const srgb = getKid(parent, 'srgbClr');
  if (srgb) {
    const base = parseHexColor(attr(srgb, 'val'));
    return base ? applyColorModifiers(base, srgb) : null;
  }
  const scheme = getKid(parent, 'schemeClr');
  if (scheme) {
    const key = attr(scheme, 'val') ?? '';
    const base = theme.colors[key];
    return base ? applyColorModifiers(base, scheme) : null;
  }
  const prst = getKid(parent, 'prstClr');
  if (prst) {
    const name = attr(prst, 'val') ?? '';
    const base = parseHexColor(PRESET_COLORS[name] ?? null);
    return base ? applyColorModifiers(base, prst) : null;
  }
  const sys = getKid(parent, 'sysClr');
  if (sys) {
    const base = parseHexColor(attr(sys, 'lastClr') ?? attr(sys, 'val'));
    return base ? applyColorModifiers(base, sys) : null;
  }
  return null;
}

function parseXfrm(xfrm: Element | null | undefined): TransformBox | null {
  if (!xfrm) return null;
  const off = getKid(xfrm, 'off');
  const ext = getKid(xfrm, 'ext');
  if (!off || !ext) return null;
  return {
    x: Number(attr(off, 'x') ?? 0),
    y: Number(attr(off, 'y') ?? 0),
    w: Number(attr(ext, 'cx') ?? 0),
    h: Number(attr(ext, 'cy') ?? 0),
    rot: (Number(attr(xfrm, 'rot') ?? 0) / 60000) * (Math.PI / 180),
    flipH: attr(xfrm, 'flipH') === '1',
    flipV: attr(xfrm, 'flipV') === '1',
  };
}

function parseLevelStyle(lvlEl: Element | null, theme: ThemeData, emuToPx: number): LevelStyleDef {
  if (!lvlEl) return {};
  const defRPr = getKid(lvlEl, 'defRPr');
  const szRaw = attr(defRPr, 'sz');
  const bRaw = attr(defRPr, 'b');
  const iRaw = attr(defRPr, 'i');
  const latin = getKid(defRPr, 'latin');
  const buCharEl = getKid(lvlEl, 'buChar');
  const buAutoEl = getKid(lvlEl, 'buAutoNum');
  const buClrEl = getKid(lvlEl, 'buClr');
  const buSzPctEl = getKid(lvlEl, 'buSzPct');
  const spcAft = getKid(lvlEl, 'spcAft');
  const spcBef = getKid(lvlEl, 'spcBef');
  const lnSpc = getKid(lvlEl, 'lnSpc');
  const marLRaw = attr(lvlEl, 'marL');
  const indentRaw = attr(lvlEl, 'indent');

  return {
    defSizePt: szRaw ? Number(szRaw) / 100 : undefined,
    defBold: bRaw === '1' ? true : bRaw === '0' ? false : undefined,
    defItalic: iRaw === '1' ? true : iRaw === '0' ? false : undefined,
    defColor: resolveColor(getKid(defRPr, 'solidFill'), theme) ?? undefined,
    defAlign: attr(lvlEl, 'algn') ?? undefined,
    defFont: attr(latin, 'typeface') ?? undefined,
    marLPx: marLRaw !== null ? Number(marLRaw) * emuToPx : undefined,
    indentPx: indentRaw !== null ? Number(indentRaw) * emuToPx : undefined,
    buChar: buCharEl ? (attr(buCharEl, 'char') ?? '•') : undefined,
    buAutoNum: buAutoEl ? (attr(buAutoEl, 'type') ?? 'arabicPeriod') : undefined,
    buNone: Boolean(getKid(lvlEl, 'buNone')) || undefined,
    buColor: buClrEl ? resolveColor(buClrEl, theme) : undefined,
    buSzPct: buSzPctEl ? Number(attr(buSzPctEl, 'val') ?? 100000) / 100000 : undefined,
    spaceAfterPt: getKid(spcAft, 'spcPts') ? Number(attr(getKid(spcAft, 'spcPts'), 'val') ?? 0) / 100 : undefined,
    spaceBeforePt: getKid(spcBef, 'spcPts') ? Number(attr(getKid(spcBef, 'spcPts'), 'val') ?? 0) / 100 : undefined,
    lineSpcPct: getKid(lnSpc, 'spcPct') ? Number(attr(getKid(lnSpc, 'spcPct'), 'val') ?? 115000) / 100000 : undefined,
  };
}

function parseListLevels(container: Element | null | undefined, theme: ThemeData, emuToPx: number): Record<number, LevelStyleDef> {
  const levels: Record<number, LevelStyleDef> = {};
  if (!container) return levels;
  const defPPr = getKid(container, 'defPPr');
  if (defPPr) levels[-1] = parseLevelStyle(defPPr, theme, emuToPx);
  for (let i = 1; i <= 9; i++) {
    const el = getKid(container, `lvl${i}pPr`);
    if (el) levels[i - 1] = parseLevelStyle(el, theme, emuToPx);
  }
  return levels;
}

function mergeLevelStyles(...defs: Array<LevelStyleDef | undefined>): LevelStyleDef {
  const out: LevelStyleDef = {};
  for (const d of defs) {
    if (!d) continue;
    if (d.defSizePt !== undefined) out.defSizePt = d.defSizePt;
    if (d.defBold !== undefined) out.defBold = d.defBold;
    if (d.defItalic !== undefined) out.defItalic = d.defItalic;
    if (d.defColor !== undefined) out.defColor = d.defColor;
    if (d.defAlign !== undefined) out.defAlign = d.defAlign;
    if (d.defFont !== undefined) out.defFont = d.defFont;
    if (d.marLPx !== undefined) out.marLPx = d.marLPx;
    if (d.indentPx !== undefined) out.indentPx = d.indentPx;
    if (d.buNone) {
      out.buNone = true;
      out.buChar = null;
      out.buAutoNum = null;
    } else {
      if (d.buChar !== undefined) {
        out.buChar = d.buChar;
        out.buAutoNum = null;
        out.buNone = false;
      }
      if (d.buAutoNum !== undefined) {
        out.buAutoNum = d.buAutoNum;
        out.buChar = null;
        out.buNone = false;
      }
    }
    if (d.buColor !== undefined) out.buColor = d.buColor;
    if (d.buSzPct !== undefined) out.buSzPct = d.buSzPct;
    if (d.spaceAfterPt !== undefined) out.spaceAfterPt = d.spaceAfterPt;
    if (d.spaceBeforePt !== undefined) out.spaceBeforePt = d.spaceBeforePt;
    if (d.lineSpcPct !== undefined) out.lineSpcPct = d.lineSpcPct;
  }
  return out;
}

function parseMasterTxStyles(masterDoc: Document | null, theme: ThemeData, emuToPx: number): MasterTxStyles {
  const txStyles = masterDoc ? findFirst(masterDoc.documentElement, 'txStyles') : null;
  return {
    titleStyle: parseListLevels(getKid(txStyles, 'titleStyle'), theme, emuToPx),
    bodyStyle: parseListLevels(getKid(txStyles, 'bodyStyle'), theme, emuToPx),
    otherStyle: parseListLevels(getKid(txStyles, 'otherStyle'), theme, emuToPx),
  };
}

function getPlaceholderKey(sp: Element): { type?: string; idx?: string } {
  const nv =
    getKid(sp, 'nvSpPr') ??
    getKid(sp, 'nvPicPr') ??
    getKid(sp, 'nvCxnSpPr') ??
    getKid(sp, 'nvGraphicFramePr');
  const ph = findFirst(nv, 'ph');
  if (!ph) return {};
  return { type: attr(ph, 'type') ?? undefined, idx: attr(ph, 'idx') ?? undefined };
}

/**
 * Returns true if an OOXML node's <p:cNvPr> carries hidden="1" / hidden="true".
 * PowerPoint, Google Slides, and Canva mark hidden layers/draft text this way.
 */
export function isNodeHidden(node: Element): boolean {
  const nv =
    getKid(node, 'nvSpPr') ??
    getKid(node, 'nvPicPr') ??
    getKid(node, 'nvCxnSpPr') ??
    getKid(node, 'nvGrpSpPr') ??
    getKid(node, 'nvGraphicFramePr');
  const cNvPr = nv ? getKid(nv, 'cNvPr') : null;
  if (!cNvPr) return false;
  const h = attr(cNvPr, 'hidden');
  return h === '1' || h === 'true';
}

/**
 * Resolve PowerPoint dynamic field text (<a:fld>).
 * Always replace `slidenum` placeholders (including literal "‹#›" or "<#>") with the actual slide number.
 */
export function resolveFieldText(fldType: string | null, rawText: string, slideNum?: number): string {
  if (fldType && fldType.toLowerCase() === 'slidenum' && slideNum !== undefined) {
    return String(slideNum);
  }
  return rawText;
}

const GENERIC_PLACEHOLDER_TEXT = /^(click to edit|click icon to add|footer|header|date|‹#›|<#>|#)$/i;

/**
 * Decide whether a placeholder's text on a Master/Layout layer should render on a slide.
 * - Content placeholders (title, body, obj, pic, etc.) NEVER render template prompt text.
 * - Header/footer/date/slide-number placeholders only render if NOT overridden on the slide,
 *   NOT hidden via <p:hf>, and NOT generic template prompt text.
 */
export function shouldRenderMasterPlaceholderText(
  phType: string | undefined,
  textContent: string,
  slideHasSamePlaceholder: boolean,
  hfHidden?: { hdr?: boolean; ftr?: boolean; dt?: boolean; sldNum?: boolean }
): boolean {
  if (slideHasSamePlaceholder) return false;
  const t = (phType ?? '').toLowerCase();
  if (t !== 'hdr' && t !== 'ftr' && t !== 'dt' && t !== 'sldnum') return false;
  if (t === 'hdr' && hfHidden?.hdr) return false;
  if (t === 'ftr' && hfHidden?.ftr) return false;
  if (t === 'dt' && hfHidden?.dt) return false;
  if (t === 'sldnum' && hfHidden?.sldNum) return false;
  const clean = textContent.trim();
  if (!clean) return false;
  if (t === 'sldnum') return true;
  if (GENERIC_PLACEHOLDER_TEXT.test(clean)) return false;
  return true;
}

/**
 * Ensure embedded SVG XML has xmlns and explicit width/height when a viewBox is present
 * so headless Chromium and Safari decode it with non-zero naturalWidth.
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  let svg = rawSvg.trim();
  if (!/<svg\b/i.test(svg)) return svg;
  if (!/<svg\b[^>]*\bxmlns=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const openTagMatch = svg.match(/<svg\b[^>]*>/i);
  if (openTagMatch) {
    const openTag = openTagMatch[0];
    const hasW = /\bwidth\s*=/i.test(openTag);
    const hasH = /\bheight\s*=/i.test(openTag);
    const vbMatch = openTag.match(/\bviewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
    if (vbMatch && (!hasW || !hasH)) {
      const additions = `${hasW ? '' : ` width="${vbMatch[1]}"`}${hasH ? '' : ` height="${vbMatch[2]}"`}`;
      svg = svg.replace(openTag, openTag.replace(/<svg\b/i, `<svg${additions}`));
    }
  }
  return svg;
}

function collectPlaceholders(root: Element | null, theme: ThemeData, emuToPx: number): PlaceholderInfo[] {
  if (!root) return [];
  const spTree = findFirst(root, 'spTree');
  if (!spTree) return [];
  const infos: PlaceholderInfo[] = [];
  for (const child of Array.from(spTree.children)) {
    const tag = child.localName;
    if (tag !== 'sp' && tag !== 'pic' && tag !== 'graphicFrame') continue;
    const key = getPlaceholderKey(child);
    if (!key.type && !key.idx) continue;
    const xfrm =
      tag === 'graphicFrame'
        ? getKid(child, 'xfrm')
        : getKid(getKid(child, 'spPr'), 'xfrm');
    const box = parseXfrm(xfrm) ?? undefined;
    const lstStyle = getKid(getKid(child, 'txBody'), 'lstStyle');
    const levels = parseListLevels(lstStyle, theme, emuToPx);
    const lvl1 = levels[0] ?? levels[-1];
    infos.push({
      ...key,
      box,
      defSizePt: lvl1?.defSizePt,
      defBold: lvl1?.defBold,
      defColor: lvl1?.defColor,
      defAlign: lvl1?.defAlign,
      levels,
    });
  }
  return infos;
}

function matchPlaceholder(key: { type?: string; idx?: string }, list: PlaceholderInfo[]): PlaceholderInfo | undefined {
  if (!key.type && !key.idx) return undefined;
  return (
    list.find((p) => key.idx && p.idx === key.idx) ||
    list.find((p) => key.type && p.type === key.type) ||
    undefined
  );
}

export function sniffImageMime(bytes: Uint8Array, path = ''): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  if (bytes.length >= 4) {
    const head = String.fromCharCode(...Array.from(bytes.slice(0, Math.min(80, bytes.length)))).trimStart();
    if (head.startsWith('<svg') || head.startsWith('<?xml')) {
      return 'image/svg+xml';
    }
  }
  return guessMime(path);
}

function guessMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'application/octet-stream';
}

function arrayBufferToDataUrl(data: ArrayBuffer, mime: string): string {
  const bytes = new Uint8Array(data);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function decodeImageUrl(src: string, timeoutMs = 5000): Promise<HTMLImageElement> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        rej(new Error('Image timeout'));
      }
    }, timeoutMs);
    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        res();
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        rej(new Error('Image decode failed'));
      }
    };
    img.src = src;
  });
  return img;
}

async function loadImageFromZip(
  zip: JSZip,
  path: string,
  cache: Map<string, HTMLImageElement | null>
): Promise<HTMLImageElement | null> {
  const key = path.toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;
  const f = findZipEntryCI(zip, path);
  if (!f) {
    cache.set(key, null);
    return null;
  }
  const lower = path.toLowerCase();
  if (lower.endsWith('.emf') || lower.endsWith('.wmf') || lower.endsWith('.tif') || lower.endsWith('.tiff')) {
    cache.set(key, null);
    return null;
  }
  let url = '';
  try {
    let data = await f.async('arraybuffer');
    let mime = sniffImageMime(new Uint8Array(data), path);
    if (mime === 'image/svg+xml') {
      const cleaned = sanitizeSvgMarkup(new TextDecoder('utf-8').decode(data));
      data = new TextEncoder().encode(cleaned).buffer;
    }
    const blob = new Blob([data], { type: mime });
    url = URL.createObjectURL(blob);
    let img: HTMLImageElement;
    try {
      img = await decodeImageUrl(url, 5000);
    } finally {
      URL.revokeObjectURL(url);
      url = '';
    }
    cache.set(key, img);
    return img;
  } catch {
    if (url) URL.revokeObjectURL(url);
    try {
      let data = await f.async('arraybuffer');
      const mime = sniffImageMime(new Uint8Array(data), path);
      if (mime === 'image/svg+xml') {
        const cleaned = sanitizeSvgMarkup(new TextDecoder('utf-8').decode(data));
        data = new TextEncoder().encode(cleaned).buffer;
      }
      if (mime !== 'application/octet-stream') {
        const img = await decodeImageUrl(arrayBufferToDataUrl(data, mime), 4000);
        cache.set(key, img);
        return img;
      }
    } catch {
      // ignore fallback error
    }
    cache.set(key, null);
    return null;
  }
}

async function resolveBlipImage(
  blip: Element | null | undefined,
  rels: Map<string, { target: string; type: string }>,
  zip: JSZip,
  imgCache: Map<string, HTMLImageElement | null>
): Promise<HTMLImageElement | null> {
  if (!blip) return null;
  const rId = attrNS(blip, 'embed');
  const rel = rId ? rels.get(rId) : undefined;
  if (rel) {
    const img = await loadImageFromZip(zip, rel.target, imgCache);
    if (img) return img;
  }
  // Fallback to <asvg:svgBlip r:embed="..."/> inside <a:extLst> (modern Office 365 / Canva icons)
  const svgBlip = findFirst(blip, 'svgBlip');
  const svgRid = svgBlip ? attrNS(svgBlip, 'embed') : null;
  const svgRel = svgRid ? rels.get(svgRid) : undefined;
  if (svgRel) {
    return loadImageFromZip(zip, svgRel.target, imgCache);
  }
  return null;
}

function getBlipSrcRect(
  blipFill: Element | null | undefined,
  img: HTMLImageElement
): { sx: number; sy: number; sw: number; sh: number } {
  const srcRect = getKid(blipFill, 'srcRect');
  const lFrac = Math.max(0, Math.min(0.49, Number(attr(srcRect, 'l') ?? 0) / 100000));
  const tFrac = Math.max(0, Math.min(0.49, Number(attr(srcRect, 't') ?? 0) / 100000));
  const rFrac = Math.max(0, Math.min(0.49, Number(attr(srcRect, 'r') ?? 0) / 100000));
  const bFrac = Math.max(0, Math.min(0.49, Number(attr(srcRect, 'b') ?? 0) / 100000));
  return {
    sx: lFrac * img.naturalWidth,
    sy: tFrac * img.naturalHeight,
    sw: Math.max(1, img.naturalWidth * (1 - lFrac - rFrac)),
    sh: Math.max(1, img.naturalHeight * (1 - tFrac - bFrac)),
  };
}

function makeCanvasGradient(
  ctx: CanvasRenderingContext2D,
  gradFill: Element,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemeData
): CanvasGradient | null {
  const gsLst = getKid(gradFill, 'gsLst');
  if (!gsLst) return null;
  const stops = getKids(gsLst, 'gs')
    .map((gs) => ({
      pos: Math.max(0, Math.min(1, Number(attr(gs, 'pos') ?? 0) / 100000)),
      color: resolveColor(gs, theme),
    }))
    .filter((s): s is { pos: number; color: RgbColor } => s.color !== null)
    .sort((a, b) => a.pos - b.pos);
  if (stops.length === 0) return null;

  const pathEl = getKid(gradFill, 'path');
  if (pathEl) {
    const fillToRect = getKid(pathEl, 'fillToRect');
    const l = Number(attr(fillToRect, 'l') ?? 50000) / 100000;
    const t = Number(attr(fillToRect, 't') ?? 50000) / 100000;
    const r = Number(attr(fillToRect, 'r') ?? 50000) / 100000;
    const b = Number(attr(fillToRect, 'b') ?? 50000) / 100000;
    const cx = x + w * (l + (1 - l - r) / 2);
    const cy = y + h * (t + (1 - t - b) / 2);
    const outerR = Math.max(1, Math.hypot(Math.max(cx - x, x + w - cx), Math.max(cy - y, y + h - cy)));
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, outerR);
    for (const s of stops) {
      grad.addColorStop(s.pos, rgbToCss(s.color));
    }
    return grad;
  }

  const lin = getKid(gradFill, 'lin');
  const angDeg = lin ? Number(attr(lin, 'ang') ?? 0) / 60000 : 90;
  const rad = (angDeg * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const len = Math.hypot(w, h) / 2;
  const dx = Math.cos(rad) * len;
  const dy = Math.sin(rad) * len;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  for (const s of stops) {
    grad.addColorStop(s.pos, rgbToCss(s.color));
  }
  return grad;
}

function getRoundRectRadius(prstGeom: Element | null, w: number, h: number): number {
  const avLst = getKid(prstGeom, 'avLst');
  const adj = avLst ? getKids(avLst, 'gd').find((gd) => (attr(gd, 'name') ?? 'adj') === 'adj') : null;
  const fmla = adj ? attr(adj, 'fmla') ?? '' : '';
  const m = fmla.match(/val\s+(-?\d+)/);
  const ratio = m ? Math.max(0, Math.min(50000, Number(m[1]))) / 100000 : 0.16667;
  return Math.min(Math.abs(w), Math.abs(h)) * ratio;
}

function traceCustomGeometry(ctx: CanvasRenderingContext2D, custGeom: Element, x: number, y: number, w: number, h: number) {
  const pathLst = getKid(custGeom, 'pathLst');
  if (!pathLst) return false;
  const paths = getKids(pathLst, 'path');
  if (paths.length === 0) return false;

  ctx.beginPath();
  for (const p of paths) {
    const pw = Number(attr(p, 'w') ?? 0) || 1;
    const ph = Number(attr(p, 'h') ?? 0) || 1;
    const sx = w / pw;
    const sy = h / ph;

    for (let i = 0; i < p.children.length; i++) {
      const cmd = p.children[i];
      if (cmd.localName === 'moveTo') {
        const pt = getKid(cmd, 'pt');
        if (pt) ctx.moveTo(x + Number(attr(pt, 'x') ?? 0) * sx, y + Number(attr(pt, 'y') ?? 0) * sy);
      } else if (cmd.localName === 'lnTo') {
        const pt = getKid(cmd, 'pt');
        if (pt) ctx.lineTo(x + Number(attr(pt, 'x') ?? 0) * sx, y + Number(attr(pt, 'y') ?? 0) * sy);
      } else if (cmd.localName === 'cubicBezTo') {
        const pts = getKids(cmd, 'pt');
        if (pts.length >= 3) {
          ctx.bezierCurveTo(
            x + Number(attr(pts[0], 'x') ?? 0) * sx,
            y + Number(attr(pts[0], 'y') ?? 0) * sy,
            x + Number(attr(pts[1], 'x') ?? 0) * sx,
            y + Number(attr(pts[1], 'y') ?? 0) * sy,
            x + Number(attr(pts[2], 'x') ?? 0) * sx,
            y + Number(attr(pts[2], 'y') ?? 0) * sy
          );
        }
      } else if (cmd.localName === 'quadBezTo') {
        const pts = getKids(cmd, 'pt');
        if (pts.length >= 2) {
          ctx.quadraticCurveTo(
            x + Number(attr(pts[0], 'x') ?? 0) * sx,
            y + Number(attr(pts[0], 'y') ?? 0) * sy,
            x + Number(attr(pts[1], 'x') ?? 0) * sx,
            y + Number(attr(pts[1], 'y') ?? 0) * sy
          );
        }
      } else if (cmd.localName === 'close') {
        ctx.closePath();
      }
    }
  }
  return true;
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  prst: string,
  x: number,
  y: number,
  w: number,
  h: number,
  prstGeom?: Element | null,
  custGeom?: Element | null
) {
  if (custGeom && traceCustomGeometry(ctx, custGeom, x, y, w, h)) return;

  ctx.beginPath();
  if (prst === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
  } else if (prst === 'roundRect') {
    const r = getRoundRectRadius(prstGeom ?? null, w, h);
    ctx.roundRect(x, y, w, h, Math.max(0, r));
  } else if (prst === 'round1Rect') {
    const r = getRoundRectRadius(prstGeom ?? null, w, h);
    ctx.roundRect(x, y, w, h, [0, r, 0, 0]);
  } else if (prst === 'round2SameRect') {
    const r = getRoundRectRadius(prstGeom ?? null, w, h);
    ctx.roundRect(x, y, w, h, [r, r, 0, 0]);
  } else if (prst === 'snip1Rect') {
    const s = Math.min(w, h) * 0.18;
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - s, y);
    ctx.lineTo(x + w, y + s);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'triangle' || prst === 'isoscelesTriangle') {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'rtTriangle') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'diamond') {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
  } else if (prst === 'parallelogram') {
    const s = w * 0.2;
    ctx.moveTo(x + s, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - s, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'trapezoid') {
    const s = w * 0.2;
    ctx.moveTo(x + s, y);
    ctx.lineTo(x + w - s, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'pentagon' || prst === 'homePlate') {
    const s = Math.min(w * 0.35, h * 0.5);
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - s, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - s, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'chevron') {
    const s = Math.min(w * 0.35, h * 0.5);
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - s, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - s, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + s, y + h / 2);
    ctx.closePath();
  } else if (prst === 'hexagon') {
    const s = Math.min(w * 0.25, h * 0.5);
    ctx.moveTo(x + s, y);
    ctx.lineTo(x + w - s, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - s, y + h);
    ctx.lineTo(x + s, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
  } else if (prst === 'plus') {
    const t = Math.min(w, h) * 0.33;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const ht = t / 2;
    ctx.moveTo(cx - ht, y);
    ctx.lineTo(cx + ht, y);
    ctx.lineTo(cx + ht, cy - ht);
    ctx.lineTo(x + w, cy - ht);
    ctx.lineTo(x + w, cy + ht);
    ctx.lineTo(cx + ht, cy + ht);
    ctx.lineTo(cx + ht, y + h);
    ctx.lineTo(cx - ht, y + h);
    ctx.lineTo(cx - ht, cy + ht);
    ctx.lineTo(x, cy + ht);
    ctx.lineTo(x, cy - ht);
    ctx.lineTo(cx - ht, cy - ht);
    ctx.closePath();
  } else if (prst === 'star5') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rxOuter = w / 2;
    const ryOuter = h / 2;
    const rxInner = rxOuter * 0.382;
    const ryInner = ryOuter * 0.382;
    for (let k = 0; k < 10; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / 5;
      const px = cx + Math.cos(ang) * (k % 2 === 0 ? rxOuter : rxInner);
      const py = cy + Math.sin(ang) * (k % 2 === 0 ? ryOuter : ryInner);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (prst === 'donut') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.ellipse(cx, cy, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy, Math.abs(w / 4), Math.abs(h / 4), 0, 0, Math.PI * 2, true);
  } else if (prst === 'rightArrow') {
    const head = Math.min(w * 0.35, h * 0.9);
    ctx.moveTo(x, y + h * 0.25);
    ctx.lineTo(x + w - head, y + h * 0.25);
    ctx.lineTo(x + w - head, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - head, y + h);
    ctx.lineTo(x + w - head, y + h * 0.75);
    ctx.lineTo(x, y + h * 0.75);
    ctx.closePath();
  } else if (prst === 'leftArrow') {
    const head = Math.min(w * 0.35, h * 0.9);
    ctx.moveTo(x + w, y + h * 0.25);
    ctx.lineTo(x + head, y + h * 0.25);
    ctx.lineTo(x + head, y);
    ctx.lineTo(x, y + h / 2);
    ctx.lineTo(x + head, y + h);
    ctx.lineTo(x + head, y + h * 0.75);
    ctx.lineTo(x + w, y + h * 0.75);
    ctx.closePath();
  } else if (prst === 'upArrow') {
    const head = Math.min(h * 0.35, w * 0.9);
    ctx.moveTo(x + w * 0.25, y + h);
    ctx.lineTo(x + w * 0.25, y + head);
    ctx.lineTo(x, y + head);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w, y + head);
    ctx.lineTo(x + w * 0.75, y + head);
    ctx.lineTo(x + w * 0.75, y + h);
    ctx.closePath();
  } else if (prst === 'downArrow') {
    const head = Math.min(h * 0.35, w * 0.9);
    ctx.moveTo(x + w * 0.25, y);
    ctx.lineTo(x + w * 0.25, y + h - head);
    ctx.lineTo(x, y + h - head);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x + w, y + h - head);
    ctx.lineTo(x + w * 0.75, y + h - head);
    ctx.lineTo(x + w * 0.75, y);
    ctx.closePath();
  } else if (prst === 'leftRightArrow') {
    const head = Math.min(w * 0.25, h * 0.9);
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + head, y);
    ctx.lineTo(x + head, y + h * 0.25);
    ctx.lineTo(x + w - head, y + h * 0.25);
    ctx.lineTo(x + w - head, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - head, y + h);
    ctx.lineTo(x + w - head, y + h * 0.75);
    ctx.lineTo(x + head, y + h * 0.75);
    ctx.lineTo(x + head, y + h);
    ctx.closePath();
  } else if (prst === 'line' || prst === 'straightConnector1') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
  } else if (prst === 'lineInv') {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
  } else if (prst === 'bentConnector2') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
  } else if (prst === 'bentConnector3') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x + w, y + h);
  } else if (prst === 'curvedConnector2') {
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + h);
  } else if (prst === 'curvedConnector3') {
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + w / 2, y, x + w / 2, y + h, x + w, y + h);
  } else if (prst === 'wedgeRectCallout' || prst === 'wedgeRoundRectCallout') {
    const r = prst === 'wedgeRoundRectCallout' ? Math.min(w, h) * 0.12 : 0;
    const bodyH = h * 0.8;
    ctx.roundRect(x, y, w, bodyH, r);
    ctx.moveTo(x + w * 0.3, y + bodyH);
    ctx.lineTo(x + w * 0.2, y + h);
    ctx.lineTo(x + w * 0.45, y + bodyH);
  } else if (prst === 'octagon') {
    const c = Math.min(w, h) * 0.29;
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
    ctx.closePath();
  } else if (prst === 'star4' || prst === 'star6' || prst === 'star8') {
    const points = prst === 'star4' ? 4 : prst === 'star6' ? 6 : 8;
    const innerFrac = prst === 'star4' ? 0.3 : prst === 'star6' ? 0.5 : 0.45;
    const cx = x + w / 2;
    const cy = y + h / 2;
    for (let k = 0; k < points * 2; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / points;
      const frac = k % 2 === 0 ? 1 : innerFrac;
      const px = cx + Math.cos(ang) * (w / 2) * frac;
      const py = cy + Math.sin(ang) * (h / 2) * frac;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (prst === 'round2DiagRect') {
    const r = getRoundRectRadius(prstGeom ?? null, w, h);
    ctx.roundRect(x, y, w, h, [r, 0, r, 0]);
  } else if (prst === 'snip2SameRect') {
    const s = Math.min(w, h) * 0.18;
    ctx.moveTo(x + s, y);
    ctx.lineTo(x + w - s, y);
    ctx.lineTo(x + w, y + s);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + s);
    ctx.closePath();
  } else if (prst === 'snipRoundRect') {
    const s = Math.min(w, h) * 0.18;
    ctx.roundRect(x, y, w, h, [s, 0, 0, 0]);
  } else if (prst === 'notchedRightArrow') {
    const head = Math.min(w * 0.35, h * 0.9);
    const notch = Math.min(w * 0.14, h * 0.28);
    ctx.moveTo(x, y + h * 0.25);
    ctx.lineTo(x + w - head, y + h * 0.25);
    ctx.lineTo(x + w - head, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - head, y + h);
    ctx.lineTo(x + w - head, y + h * 0.75);
    ctx.lineTo(x, y + h * 0.75);
    ctx.lineTo(x + notch, y + h / 2);
    ctx.closePath();
  } else if (prst === 'foldedCorner') {
    const s = Math.min(w, h) * 0.2;
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - s);
    ctx.lineTo(x + w - s, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'can') {
    const ry = Math.min(h * 0.16, w * 0.25);
    ctx.ellipse(x + w / 2, y + ry, w / 2, ry, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(x + w, y + h - ry);
    ctx.ellipse(x + w / 2, y + h - ry, w / 2, ry, 0, 0, Math.PI);
    ctx.closePath();
  } else if (prst === 'flowChartTerminator') {
    ctx.roundRect(x, y, w, h, Math.min(w, h) / 2);
  } else if (prst === 'flowChartDecision') {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
  } else if (prst === 'flowChartDocument') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h * 0.84);
    ctx.bezierCurveTo(x + w * 0.7, y + h * 0.7, x + w * 0.3, y + h * 1.02, x, y + h * 0.86);
    ctx.closePath();
  } else if (prst === 'pie' || prst === 'chord') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (prst === 'pie') ctx.moveTo(cx, cy);
    ctx.ellipse(cx, cy, Math.abs(w / 2), Math.abs(h / 2), 0, -Math.PI / 2, Math.PI);
    ctx.closePath();
  } else if (prst === 'cloud') {
    ctx.moveTo(x + w * 0.25, y + h * 0.75);
    ctx.bezierCurveTo(x, y + h * 0.72, x, y + h * 0.38, x + w * 0.22, y + h * 0.34);
    ctx.bezierCurveTo(x + w * 0.24, y + h * 0.12, x + w * 0.56, y + h * 0.08, x + w * 0.64, y + h * 0.28);
    ctx.bezierCurveTo(x + w * 0.92, y + h * 0.22, x + w, y + h * 0.55, x + w * 0.84, y + h * 0.72);
    ctx.bezierCurveTo(x + w * 0.78, y + h * 0.92, x + w * 0.38, y + h * 0.92, x + w * 0.25, y + h * 0.75);
    ctx.closePath();
  } else if (prst === 'heart') {
    const cx = x + w / 2;
    ctx.moveTo(cx, y + h * 0.92);
    ctx.bezierCurveTo(x + w * 0.02, y + h * 0.62, x + w * 0.02, y + h * 0.1, cx, y + h * 0.3);
    ctx.bezierCurveTo(x + w * 0.98, y + h * 0.1, x + w * 0.98, y + h * 0.62, cx, y + h * 0.92);
    ctx.closePath();
  } else {
    ctx.rect(x, y, w, h);
  }
}

function getLineDash(lnEl: Element | null | undefined, widthPx: number): number[] {
  const dash = attr(getKid(lnEl, 'prstDash'), 'val') ?? 'solid';
  const u = Math.max(1, widthPx);
  switch (dash) {
    case 'dot':
    case 'sysDot':
      return [u * 1.2, u * 2.2];
    case 'dash':
    case 'sysDash':
      return [u * 4, u * 2.5];
    case 'lgDash':
      return [u * 7, u * 3];
    case 'dashDot':
    case 'sysDashDot':
      return [u * 4, u * 2, u * 1.2, u * 2];
    default:
      return [];
  }
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  type: string,
  color: string,
  lineW: number
) {
  if (!type || type === 'none') return;
  const len = Math.max(8, lineW * 4.2);
  const halfW = len * 0.48;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, lineW);
  if (type === 'oval') {
    ctx.beginPath();
    ctx.arc(-len * 0.35, 0, len * 0.32, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-len * 0.5, -halfW * 0.7);
    ctx.lineTo(-len, 0);
    ctx.lineTo(-len * 0.5, halfW * 0.7);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(-len, -halfW);
    ctx.lineTo(0, 0);
    ctx.lineTo(-len, halfW);
    ctx.stroke();
  } else {
    // triangle / stealth
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-len, -halfW);
    if (type === 'stealth') ctx.lineTo(-len * 0.72, 0);
    ctx.lineTo(-len, halfW);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function toRoman(num: number): string {
  const table: Array<[number, string]> = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
    [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
    [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ];
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function formatBulletNumber(type: string, n: number): string {
  const idx = Math.max(1, Math.floor(n));
  const alpha = (offset: number) => String.fromCharCode(offset + ((idx - 1) % 26));
  switch (type) {
    case 'arabicParenR':
      return `${idx})`;
    case 'arabicParenBoth':
      return `(${idx})`;
    case 'arabicPlain':
      return `${idx}`;
    case 'alphaLcPeriod':
      return `${alpha(97)}.`;
    case 'alphaLcParenR':
      return `${alpha(97)})`;
    case 'alphaUcPeriod':
      return `${alpha(65)}.`;
    case 'alphaUcParenR':
      return `${alpha(65)})`;
    case 'romanLcPeriod':
      return `${toRoman(idx)}.`;
    case 'romanUcPeriod':
      return `${toRoman(idx).toUpperCase()}.`;
    default:
      return `${idx}.`;
  }
}

function applyOuterShadow(ctx: CanvasRenderingContext2D, spPr: Element | null, emuToPx: number, theme: ThemeData) {
  const eff = getKid(spPr, 'effectLst');
  const shdw = eff ? getKid(eff, 'outerShdw') : null;
  if (!shdw) return;
  const col = resolveColor(shdw, theme);
  if (!col) return;
  const blur = Number(attr(shdw, 'blurRad') ?? 38100) * emuToPx;
  const dist = Number(attr(shdw, 'dist') ?? 38100) * emuToPx;
  const dirRad = (Number(attr(shdw, 'dir') ?? 2700000) / 60000) * (Math.PI / 180);
  ctx.shadowColor = rgbToCss(col);
  ctx.shadowBlur = Math.max(0, Math.min(24, blur));
  ctx.shadowOffsetX = Math.cos(dirRad) * dist;
  ctx.shadowOffsetY = Math.sin(dirRad) * dist;
}

function clearShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

interface TextRunSpan {
  text: string;
  fontSizePx: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike?: boolean;
  baseline?: number;
  fontFamily: string;
  color: string;
}

export function computeAutoFitScale(totalH: number, innerH: number, minScale = 0.55): number {
  if (totalH <= innerH || totalH <= 0 || innerH <= 0) return 1;
  return Math.max(minScale, Math.min(1, Math.sqrt(innerH / totalH) * 0.96));
}

export function computeNiceAxisMax(maxVal: number): number {
  if (!Number.isFinite(maxVal) || maxVal <= 0) return 10;
  const exp = Math.floor(Math.log10(maxVal));
  const frac = maxVal / Math.pow(10, exp);
  let niceFrac = 10;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  return niceFrac * Math.pow(10, exp);
}

interface TextBodyOverrides {
  lIns?: number;
  rIns?: number;
  tIns?: number;
  bIns?: number;
  anchor?: string;
  defBold?: boolean;
  defColor?: RgbColor;
  defSizePt?: number;
  masterLevels?: Record<number, LevelStyleDef>;
  measureOnly?: boolean;
  autofitScaleOverride?: number;
  textCollector?: PdfTextItem[];
  pxToPt?: number;
  slideHPt?: number;
}

interface EdgeBorder {
  color: string;
  widthPx: number;
  dash: number[];
  none?: boolean;
}

interface TableBandStyle {
  fill?: RgbColor | null;
  txBold?: boolean;
  txColor?: RgbColor | null;
  left?: EdgeBorder | null;
  right?: EdgeBorder | null;
  top?: EdgeBorder | null;
  bottom?: EdgeBorder | null;
  insideH?: EdgeBorder | null;
  insideV?: EdgeBorder | null;
}

type TableStyleDef = Record<string, TableBandStyle>;

function parseEdgeBorder(lnEl: Element | null | undefined, emuToPx: number, theme: ThemeData): EdgeBorder | null {
  if (!lnEl) return null;
  if (getKid(lnEl, 'noFill')) return { color: 'transparent', widthPx: 0, dash: [], none: true };
  const rawW = attr(lnEl, 'w');
  if (rawW === '0') return { color: 'transparent', widthPx: 0, dash: [], none: true };
  const solid = getKid(lnEl, 'solidFill');
  if (!solid) return null;
  const c = resolveColor(solid, theme);
  if (!c) return null;
  const widthPx = Math.max(0.75, (Number(rawW ?? 12700) || 12700) * emuToPx);
  return { color: rgbToCss(c), widthPx, dash: getLineDash(lnEl, widthPx) };
}

async function loadTableStyles(
  zip: JSZip,
  tableStylesPath: string,
  emuToPx: number,
  theme: ThemeData
): Promise<Map<string, TableStyleDef>> {
  const map = new Map<string, TableStyleDef>();
  const doc = await readXml(zip, tableStylesPath);
  if (!doc) return map;

  const parseStylePart = (partEl: Element | null): TableBandStyle | null => {
    if (!partEl) return null;
    const tcTx = getKid(partEl, 'tcTxStyle');
    const tcStyle = getKid(partEl, 'tcStyle');
    const fillEl = getKid(tcStyle, 'fill');
    const fill = fillEl ? resolveColor(getKid(fillEl, 'solidFill'), theme) : null;
    const tcBdr = getKid(tcStyle, 'tcBdr');

    let txBold: boolean | undefined;
    if (tcTx) {
      const b = attr(tcTx, 'b');
      if (b === 'on' || b === '1') txBold = true;
      else if (b === 'off' || b === '0') txBold = false;
    }
    const txColor = tcTx ? resolveColor(tcTx, theme) : null;

    const getBdr = (name: string) => parseEdgeBorder(getKid(getKid(tcBdr, name), 'ln'), emuToPx, theme);

    return {
      fill,
      txBold,
      txColor,
      left: getBdr('left'),
      right: getBdr('right'),
      top: getBdr('top'),
      bottom: getBdr('bottom'),
      insideH: getBdr('insideH'),
      insideV: getBdr('insideV'),
    };
  };

  for (const ts of getKids(doc.documentElement, 'tblStyle')) {
    const id = attr(ts, 'styleId');
    if (!id) continue;
    const def: TableStyleDef = {};
    for (const partName of ['wholeTbl', 'band1H', 'band2H', 'band1V', 'band2V', 'firstRow', 'lastRow', 'firstCol', 'lastCol']) {
      const parsed = parseStylePart(getKid(ts, partName));
      if (parsed) def[partName] = parsed;
    }
    map.set(id, def);
  }
  return map;
}

function drawTextBody(
  ctx: CanvasRenderingContext2D,
  txBody: Element,
  x: number,
  y: number,
  w: number,
  h: number,
  emuToPx: number,
  ptToPx: number,
  theme: ThemeData,
  phDef?: PlaceholderInfo,
  overrides?: TextBodyOverrides,
  slideNum?: number
): number {
  const bodyPr = getKid(txBody, 'bodyPr');
  const lIns = overrides?.lIns ?? (Number(attr(bodyPr, 'lIns') ?? 91440) || 0) * emuToPx;
  const rIns = overrides?.rIns ?? (Number(attr(bodyPr, 'rIns') ?? 91440) || 0) * emuToPx;
  const tIns = overrides?.tIns ?? (Number(attr(bodyPr, 'tIns') ?? 45720) || 0) * emuToPx;
  const bIns = overrides?.bIns ?? (Number(attr(bodyPr, 'bIns') ?? 45720) || 0) * emuToPx;
  const anchor = overrides?.anchor ?? attr(bodyPr, 'anchor') ?? 't';
  const wrapAttr = attr(bodyPr, 'wrap');
  const allowWrap = wrapAttr !== 'none';

  // Honor PowerPoint normAutofit shrinking (explicit fontScale OR auto-shrink when overflowing)
  const normAutofit = getKid(bodyPr, 'normAutofit');
  const explicitFontScale = normAutofit && attr(normAutofit, 'fontScale') !== null
    ? Number(attr(normAutofit, 'fontScale')) / 100000
    : null;
  const fontScale = overrides?.autofitScaleOverride ?? explicitFontScale ?? 1;
  const lnSpcReduction = normAutofit ? Number(attr(normAutofit, 'lnSpcReduction') ?? 0) / 100000 : 0;

  const innerW = Math.max(8, w - lIns - rIns);
  const innerH = Math.max(8, h - tIns - bIns);

  const paragraphs = getKids(txBody, 'p');
  if (paragraphs.length === 0) return tIns + bIns;

  const localLevels = parseListLevels(getKid(txBody, 'lstStyle'), theme, emuToPx);
  const isTitle = phDef?.type === 'title' || phDef?.type === 'ctrTitle';
  const fallbackPt = overrides?.defSizePt ?? phDef?.defSizePt ?? (isTitle ? 32 : 18);
  const fallbackColor = overrides?.defColor ?? phDef?.defColor ?? theme.colors.tx1 ?? { r: 17, g: 24, b: 39, a: 1 };
  const fallbackBold = overrides?.defBold ?? Boolean(phDef?.defBold);

  interface LaidLine {
    spans: TextRunSpan[];
    width: number;
    height: number;
    align: string;
    spaceAfter: number;
    spaceBefore: number;
    leftIndent: number;
  }

  const allLines: LaidLine[] = [];
  const autoNumCounters: Record<number, number> = {};

  for (const p of paragraphs) {
    const pPr = getKid(p, 'pPr');
    const lvl = Math.max(0, Math.min(8, Number(attr(pPr, 'lvl') ?? 0) || 0));
    const inheritedLvl = mergeLevelStyles(
      overrides?.masterLevels?.[-1],
      overrides?.masterLevels?.[lvl],
      phDef?.levels?.[-1],
      phDef?.levels?.[lvl],
      localLevels[-1],
      localLevels[lvl]
    );
    const pLvl = parseLevelStyle(pPr, theme, emuToPx);
    const effLvl = mergeLevelStyles(inheritedLvl, pLvl);

    const align = attr(pPr, 'algn') ?? effLvl.defAlign ?? (phDef?.type === 'ctrTitle' ? 'ctr' : 'l');
    const defRPr = getKid(pPr, 'defRPr');

    const pSpaceAfterPt = effLvl.spaceAfterPt ?? 0;
    const pSpaceBeforePt = effLvl.spaceBeforePt ?? 0;
    const rawLineSpcPct = effLvl.lineSpcPct ?? 1.15;
    const lineSpcPct = Math.max(0.85, rawLineSpcPct * (1 - lnSpcReduction));

    const defaultPt = (effLvl.defSizePt ?? fallbackPt) * fontScale;
    const defaultColor = overrides?.defColor ?? effLvl.defColor ?? fallbackColor;
    const defaultBold = effLvl.defBold ?? fallbackBold;
    const defaultItalic = effLvl.defItalic ?? false;

    const marLPx = effLvl.marLPx ?? 0;
    const indentPx = effLvl.indentPx ?? 0;
    const firstLineIndent = Math.max(0, marLPx + indentPx);
    const wrapLineIndent = Math.max(0, marLPx);

    const hasBuNone = Boolean(effLvl.buNone);
    let bulletText = '';
    if (!hasBuNone && effLvl.buAutoNum) {
      const buAutoEl = getKid(pPr, 'buAutoNum');
      const startAt = Number(attr(buAutoEl, 'startAt') ?? 1) || 1;
      autoNumCounters[lvl] = autoNumCounters[lvl] !== undefined ? autoNumCounters[lvl] + 1 : startAt;
      bulletText = `${formatBulletNumber(effLvl.buAutoNum, autoNumCounters[lvl])} `;
    } else if (!hasBuNone && effLvl.buChar) {
      bulletText = `${effLvl.buChar} `;
      delete autoNumCounters[lvl];
    } else {
      delete autoNumCounters[lvl];
    }

    const runs: TextRunSpan[] = [];
    const rawChildren = Array.from(p.children);
    let addedBullet = false;

    const makeSpan = (text: string, rPr: Element | null, isBullet = false): TextRunSpan => {
      const szRaw = attr(rPr, 'sz') ?? attr(defRPr, 'sz');
      const basePt = szRaw ? Number(szRaw) / 100 * fontScale : defaultPt;
      const buScale = isBullet && effLvl.buSzPct ? effLvl.buSzPct : 1;
      const fontSizePx = Math.max(6.5, basePt * buScale * ptToPx);
      const bAttr = attr(rPr, 'b');
      const bold = bAttr === '1' || (bAttr === null && (attr(defRPr, 'b') === '1' || (attr(defRPr, 'b') === null && defaultBold)));
      const iAttr = attr(rPr, 'i');
      const italic = iAttr === '1' || (iAttr === null && (attr(defRPr, 'i') === '1' || (attr(defRPr, 'i') === null && defaultItalic)));
      const underline = Boolean(attr(rPr, 'u') && attr(rPr, 'u') !== 'none');
      const strikeAttr = attr(rPr, 'strike') ?? attr(defRPr, 'strike');
      const strike = Boolean(strikeAttr && strikeAttr !== 'noStrike');
      const baselineRaw = attr(rPr, 'baseline') ?? attr(defRPr, 'baseline');
      const baseline = baselineRaw ? Number(baselineRaw) / 100000 : 0;
      const capAttr = attr(rPr, 'cap') ?? attr(defRPr, 'cap');
      const transformedText = capAttr === 'all' ? text.toUpperCase() : text;
      const subSupScale = Math.abs(baseline) > 0.05 ? 0.68 : 1;
      const latin = getKid(rPr, 'latin') ?? getKid(defRPr, 'latin');
      const explicitTypeface = attr(latin, 'typeface') ?? effLvl.defFont;
      const fontFamily = !explicitTypeface
        ? (isTitle ? theme.majorFont : theme.minorFont)
        : explicitTypeface === '+mj-lt'
          ? theme.majorFont
          : explicitTypeface === '+mn-lt'
            ? theme.minorFont
            : mapOfficeFont(explicitTypeface);
      const fillCol = isBullet && effLvl.buColor
        ? effLvl.buColor
        : resolveColor(getKid(rPr, 'solidFill'), theme) ??
          resolveColor(getKid(defRPr, 'solidFill'), theme) ??
          defaultColor;
      return {
        text: transformedText,
        fontSizePx: Math.max(5.5, fontSizePx * subSupScale),
        bold: isBullet ? false : bold,
        italic: isBullet ? false : italic,
        underline: isBullet ? false : underline,
        strike: isBullet ? false : strike,
        baseline: isBullet ? 0 : baseline,
        fontFamily,
        color: rgbToCss(fillCol),
      };
    };

    for (const ch of rawChildren) {
      if (ch.localName === 'r' || ch.localName === 'fld') {
        let t = getKid(ch, 't')?.textContent ?? '';
        if (ch.localName === 'fld') {
          t = resolveFieldText(attr(ch, 'type'), t, slideNum);
        }
        // Normalize soft vertical tab line breaks
        t = t.replace(/\x0b/g, '\n');
        if (!t) continue;
        const rPr = getKid(ch, 'rPr');
        if (bulletText && !addedBullet) {
          runs.push(makeSpan(bulletText, rPr, true));
          addedBullet = true;
        }
        runs.push(makeSpan(t, rPr));
      } else if (ch.localName === 'br') {
        runs.push(makeSpan('\n', getKid(ch, 'rPr')));
      }
    }

    if (runs.length === 0) {
      const hEmpty = defaultPt * ptToPx * 0.72;
      allLines.push({
        spans: [],
        width: 0,
        height: hEmpty,
        align,
        spaceAfter: pSpaceAfterPt * ptToPx,
        spaceBefore: pSpaceBeforePt * ptToPx,
        leftIndent: 0,
      });
      continue;
    }

    const tokens: TextRunSpan[] = [];
    for (const r of runs) {
      const parts = r.text.split(/(\n|\s+)/);
      for (const part of parts) {
        if (!part) continue;
        tokens.push({ ...r, text: part });
      }
    }

    let cur: TextRunSpan[] = [];
    let curW = 0;
    let isFirstLineInPara = true;

    const flushLine = (spaceAfter = 0) => {
      while (cur.length > 0 && /^\s+$/.test(cur[cur.length - 1].text)) {
        cur.pop();
      }
      ctx.save();
      let wSum = 0;
      let maxF = 0;
      for (const sp of cur) {
        ctx.font = `${sp.italic ? 'italic ' : ''}${sp.bold ? 'bold ' : ''}${sp.fontSizePx}px ${sp.fontFamily}`;
        wSum += ctx.measureText(sp.text).width;
        if (sp.fontSizePx > maxF) maxF = sp.fontSizePx;
      }
      ctx.restore();
      const leftIndent = align === 'l' || align === 'just' ? (isFirstLineInPara ? firstLineIndent : wrapLineIndent) : 0;
      allLines.push({
        spans: cur,
        width: wSum,
        height: (maxF || defaultPt * ptToPx) * lineSpcPct,
        align,
        spaceAfter,
        spaceBefore: isFirstLineInPara ? pSpaceBeforePt * ptToPx : 0,
        leftIndent,
      });
      isFirstLineInPara = false;
      cur = [];
      curW = 0;
    };

    for (const tok of tokens) {
      if (tok.text === '\n') {
        flushLine(0);
        continue;
      }
      ctx.font = `${tok.italic ? 'italic ' : ''}${tok.bold ? 'bold ' : ''}${tok.fontSizePx}px ${tok.fontFamily}`;
      const tw = ctx.measureText(tok.text).width;
      const availW = Math.max(8, innerW - (align === 'l' || align === 'just' ? (isFirstLineInPara ? firstLineIndent : wrapLineIndent) : 0));

      if (allowWrap && cur.length > 0 && !/^\s+$/.test(tok.text) && curW + tw > availW) {
        flushLine(0);
      }
      if (cur.length === 0 && /^\s+$/.test(tok.text)) continue;

      if (allowWrap && !/^\s+$/.test(tok.text) && tw > availW && tok.text.length > 1) {
        let chunk = '';
        let chunkW = 0;
        for (const ch of tok.text) {
          const cw = ctx.measureText(ch).width;
          if (chunk && chunkW + cw > availW) {
            cur.push({ ...tok, text: chunk });
            curW += chunkW;
            flushLine(0);
            chunk = ch;
            chunkW = cw;
          } else {
            chunk += ch;
            chunkW += cw;
          }
        }
        if (chunk) {
          cur.push({ ...tok, text: chunk });
          curW += chunkW;
        }
        continue;
      }

      cur.push(tok);
      curW += tw;
    }
    if (cur.length > 0) flushLine(pSpaceAfterPt * ptToPx);
  }

  const totalH = allLines.reduce((s, l) => s + l.spaceBefore + l.height + l.spaceAfter, 0);
  if (overrides?.measureOnly) {
    return totalH + tIns + bIns;
  }

  // If <a:normAutofit/> is present without an explicit fontScale and content overflows innerH, auto-shrink & re-render once
  if (normAutofit && explicitFontScale === null && overrides?.autofitScaleOverride === undefined && totalH > innerH * 1.04) {
    const autoScale = computeAutoFitScale(totalH, innerH, 0.55);
    if (autoScale < 0.96) {
      return drawTextBody(
        ctx,
        txBody,
        x,
        y,
        w,
        h,
        emuToPx,
        ptToPx,
        theme,
        phDef,
        { ...overrides, autofitScaleOverride: autoScale },
        slideNum
      );
    }
  }

  let cursorY = y + tIns;
  if (anchor === 'ctr') cursorY = y + tIns + Math.max(0, (innerH - totalH) / 2);
  else if (anchor === 'b') cursorY = y + h - bIns - totalH;

  const collector = overrides?.textCollector;
  const pxToPt = overrides?.pxToPt ?? 1;
  const slideHPt = overrides?.slideHPt ?? 0;

  for (const line of allLines) {
    cursorY += line.spaceBefore;
    let cursorX = x + lIns + line.leftIndent;
    if (line.align === 'ctr') cursorX = x + lIns + (innerW - line.width) / 2;
    else if (line.align === 'r') cursorX = x + w - rIns - line.width;

    const baselineY = cursorY + line.height * 0.78;
    const lineStartX = cursorX;
    let lineText = '';
    let lineMaxFontPx = 0;

    for (const sp of line.spans) {
      const yShift = sp.baseline ? -sp.baseline * sp.fontSizePx * 0.95 : 0;
      const drawY = baselineY + yShift;
      ctx.font = `${sp.italic ? 'italic ' : ''}${sp.bold ? 'bold ' : ''}${sp.fontSizePx}px ${sp.fontFamily}`;
      ctx.fillStyle = sp.color;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText(sp.text, cursorX, drawY);
      const sw = ctx.measureText(sp.text).width;
      if (sp.underline) {
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(1, sp.fontSizePx * 0.06);
        ctx.beginPath();
        ctx.moveTo(cursorX, drawY + 2);
        ctx.lineTo(cursorX + sw, drawY + 2);
        ctx.stroke();
      }
      if (sp.strike) {
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(1, sp.fontSizePx * 0.06);
        ctx.beginPath();
        ctx.moveTo(cursorX, drawY - sp.fontSizePx * 0.3);
        ctx.lineTo(cursorX + sw, drawY - sp.fontSizePx * 0.3);
        ctx.stroke();
      }
      lineText += sp.text;
      if (sp.fontSizePx > lineMaxFontPx) lineMaxFontPx = sp.fontSizePx;
      cursorX += sw;
    }

    if (collector && lineText.trim() && slideHPt > 0) {
      const m = ctx.getTransform();
      const tx = m.a * lineStartX + m.c * baselineY + m.e;
      const ty = m.b * lineStartX + m.d * baselineY + m.f;
      const scaleX = Math.hypot(m.a, m.b) || 1;
      const scaleY = Math.hypot(m.c, m.d) || 1;
      collector.push({
        text: lineText.trim(),
        xPt: tx * pxToPt,
        yPt: slideHPt - ty * pxToPt,
        widthPt: line.width * scaleX * pxToPt,
        fontSizePt: (lineMaxFontPx || fallbackPt * ptToPx) * scaleY * pxToPt,
      });
    }

    cursorY += line.height + line.spaceAfter;
  }

  return totalH + tIns + bIns;
}

async function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgEl: Element | null,
  rels: Map<string, { target: string; type: string }>,
  zip: JSZip,
  imgCache: Map<string, HTMLImageElement | null>,
  width: number,
  height: number,
  theme: ThemeData
): Promise<boolean> {
  if (!bgEl) return false;
  const bgPr = getKid(bgEl, 'bgPr');
  if (bgPr) {
    const solid = getKid(bgPr, 'solidFill');
    if (solid) {
      const c = resolveColor(solid, theme);
      if (c) {
        ctx.fillStyle = rgbToCss(c);
        ctx.fillRect(0, 0, width, height);
        return true;
      }
    }
    const grad = getKid(bgPr, 'gradFill');
    if (grad) {
      const g = makeCanvasGradient(ctx, grad, 0, 0, width, height, theme);
      if (g) {
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
        return true;
      }
    }
    const blipFill = getKid(bgPr, 'blipFill');
    if (blipFill) {
      const blip = getKid(blipFill, 'blip');
      const img = await resolveBlipImage(blip, rels, zip, imgCache);
      if (img) {
        const { sx, sy, sw, sh } = getBlipSrcRect(blipFill, img);
        const tileEl = getKid(blipFill, 'tile');
        const alphaFix = getKid(blip, 'alphaModFix');
        ctx.save();
        if (alphaFix) {
          ctx.globalAlpha = Math.max(0, Math.min(1, Number(attr(alphaFix, 'amt') ?? 100000) / 100000));
        }
        if (tileEl) {
          const pat = ctx.createPattern(img, 'repeat');
          if (pat) {
            ctx.fillStyle = pat;
            ctx.fillRect(0, 0, width, height);
          } else {
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
          }
        } else {
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
        }
        ctx.restore();
        return true;
      }
    }
  }
  const bgRef = getKid(bgEl, 'bgRef');
  if (bgRef) {
    const idx = Number(attr(bgRef, 'idx') ?? 0);
    const refColor = resolveColor(bgRef, theme);
    // idx 1001..1006 points into theme.xml <a:fmtScheme><a:bgFillStyleLst>
    if (idx >= 1001 && theme.bgFillStyles && theme.bgFillStyles[idx - 1001]) {
      const styleNode = theme.bgFillStyles[idx - 1001];
      const overrideTheme: ThemeData = refColor
        ? { ...theme, colors: { ...theme.colors, phClr: refColor } }
        : theme;
      if (styleNode.localName === 'gradFill') {
        const g = makeCanvasGradient(ctx, styleNode, 0, 0, width, height, overrideTheme);
        if (g) {
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
          return true;
        }
      } else if (styleNode.localName === 'solidFill') {
        const c = resolveColor(styleNode, overrideTheme);
        if (c) {
          ctx.fillStyle = rgbToCss(c);
          ctx.fillRect(0, 0, width, height);
          return true;
        }
      }
    }
    if (refColor) {
      ctx.fillStyle = rgbToCss(refColor);
      ctx.fillRect(0, 0, width, height);
      return true;
    }
  }
  return false;
}

interface ParsedChartSeries {
  name: string;
  categories: string[];
  values: number[];
  color: string;
}

function readChartStringList(el: Element | null | undefined): string[] {
  if (!el) return [];
  const strCache = findFirst(el, 'strCache') ?? findFirst(el, 'numCache');
  if (!strCache) return [];
  const pts = getKids(strCache, 'pt').sort((a, b) => Number(attr(a, 'idx') ?? 0) - Number(attr(b, 'idx') ?? 0));
  return pts.map((p) => getKid(p, 'v')?.textContent?.trim() ?? '');
}

function readChartNumList(el: Element | null | undefined): number[] {
  if (!el) return [];
  const numCache = findFirst(el, 'numCache');
  if (!numCache) return [];
  const pts = getKids(numCache, 'pt').sort((a, b) => Number(attr(a, 'idx') ?? 0) - Number(attr(b, 'idx') ?? 0));
  return pts.map((p) => {
    const n = Number(getKid(p, 'v')?.textContent?.trim() ?? '0');
    return Number.isFinite(n) ? n : 0;
  });
}

/**
 * Render embedded OOXML charts (ppt/charts/chartN.xml):
 * column/vertical bar, horizontal bar, line, pie, and doughnut charts.
 */
async function drawPptxChart(
  ctx: CanvasRenderingContext2D,
  chartDoc: Document,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemeData,
  textOpts?: { textCollector?: PdfTextItem[]; pxToPt?: number; slideHPt?: number }
): Promise<void> {
  const root = chartDoc.documentElement;
  const plotArea = findFirst(root, 'plotArea');
  if (!plotArea || w < 40 || h < 40) return;

  const paletteKeys = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
  const getSeriesColor = (ser: Element, idx: number): string => {
    const spPr = getKid(ser, 'spPr');
    const explicitFill = resolveColor(getKid(spPr, 'solidFill'), theme) ?? resolveColor(getKid(getKid(spPr, 'ln'), 'solidFill'), theme);
    if (explicitFill) return rgbToCss(explicitFill);
    const key = paletteKeys[idx % paletteKeys.length];
    return rgbToCss(theme.colors[key] ?? { r: 68, g: 114, b: 196, a: 1 });
  };

  const titleEl = findFirst(getKid(root, 'chart'), 'title');
  const chartTitle = titleEl
    ? findAll(titleEl, 't').map((t) => t.textContent ?? '').join('').trim()
    : '';

  const barChart = getKid(plotArea, 'barChart');
  const lineChart = getKid(plotArea, 'lineChart');
  const pieChart = getKid(plotArea, 'pieChart');
  const doughnutChart = getKid(plotArea, 'doughnutChart');
  const targetChart = barChart ?? lineChart ?? pieChart ?? doughnutChart;
  if (!targetChart) return;

  const isHorizBar = Boolean(barChart && attr(getKid(barChart, 'barDir'), 'val') === 'bar');
  const isPie = Boolean(pieChart || doughnutChart);
  const isDoughnut = Boolean(doughnutChart);

  const series: ParsedChartSeries[] = getKids(targetChart, 'ser').map((ser, si) => {
    const tx = getKid(ser, 'tx');
    const name =
      readChartStringList(tx)[0] ??
      getKid(tx, 'v')?.textContent?.trim() ??
      `Series ${si + 1}`;
    const categories = readChartStringList(getKid(ser, 'cat'));
    const values = readChartNumList(getKid(ser, 'val'));
    return { name, categories, values, color: getSeriesColor(ser, si) };
  });
  if (series.length === 0 || series.every((s) => s.values.length === 0)) return;

  const categories = series[0].categories.length > 0
    ? series[0].categories
    : Array.from({ length: Math.max(...series.map((s) => s.values.length)) }, (_, i) => `${i + 1}`);

  const collector = textOpts?.textCollector;
  const pxToPt = textOpts?.pxToPt ?? 1;
  const slideHPt = textOpts?.slideHPt ?? 0;
  const drawText = (text: string, tx: number, ty: number, font: string, color: string, align: CanvasTextAlign, fontPx: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx, ty);
    if (collector && text.trim() && slideHPt > 0) {
      const tw = ctx.measureText(text).width;
      const leftX = align === 'center' ? tx - tw / 2 : align === 'right' ? tx - tw : tx;
      const baselineY = ty + fontPx * 0.35;
      const m = ctx.getTransform();
      const px = m.a * leftX + m.c * baselineY + m.e;
      const py = m.b * leftX + m.d * baselineY + m.f;
      const scaleX = Math.hypot(m.a, m.b) || 1;
      const scaleY = Math.hypot(m.c, m.d) || 1;
      collector.push({
        text: text.trim(),
        xPt: px * pxToPt,
        yPt: slideHPt - py * pxToPt,
        widthPt: tw * scaleX * pxToPt,
        fontSizePt: fontPx * scaleY * pxToPt,
      });
    }
  };

  const textCol = rgbToCss(theme.colors.tx1 ?? { r: 30, g: 41, b: 59, a: 1 });
  const mutedCol = rgbToCss({ ...(theme.colors.tx1 ?? { r: 71, g: 85, b: 105, a: 1 }), a: 0.72 });
  const gridCol = rgbToCss({ ...(theme.colors.tx1 ?? { r: 100, g: 116, b: 139, a: 1 }), a: 0.16 });
  const fontFam = theme.minorFont;

  const pad = Math.min(24, w * 0.04, h * 0.05);
  let topY = y + pad;
  if (chartTitle) {
    const tSize = Math.max(14, Math.min(28, h * 0.068));
    drawText(chartTitle, x + w / 2, topY + tSize * 0.5, `bold ${tSize}px ${fontFam}`, textCol, 'center', tSize);
    topY += tSize + 14;
  }

  const showLegend = Boolean(findFirst(getKid(root, 'chart'), 'legend')) || series.length > 1 || isPie;
  const legendH = showLegend ? Math.max(24, Math.min(38, h * 0.09)) : 0;
  const bottomY = y + h - pad - legendH;
  const availH = Math.max(40, bottomY - topY);
  const availW = Math.max(40, w - pad * 2);

  if (isPie) {
    const s = series[0];
    const total = s.values.reduce((acc, v) => acc + Math.max(0, v), 0) || 1;
    const cx = x + w / 2;
    const cy = topY + availH / 2;
    const outerR = Math.max(20, Math.min(availW, availH) * 0.42);
    const innerR = isDoughnut ? outerR * 0.54 : 0;

    let ang = -Math.PI / 2;
    for (let i = 0; i < s.values.length; i++) {
      const val = Math.max(0, s.values[i]);
      const sweep = (val / total) * Math.PI * 2;
      const col = rgbToCss(theme.colors[paletteKeys[i % paletteKeys.length]] ?? { r: 68, g: 114, b: 196, a: 1 });
      ctx.beginPath();
      if (innerR > 0) {
        ctx.arc(cx, cy, outerR, ang, ang + sweep);
        ctx.arc(cx, cy, innerR, ang + sweep, ang, true);
      } else {
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, outerR, ang, ang + sweep);
      }
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = rgbToCss(theme.colors.bg1 ?? { r: 255, g: 255, b: 255, a: 1 });
      ctx.lineWidth = 2;
      ctx.stroke();

      if (sweep > 0.28) {
        const mid = ang + sweep / 2;
        const lr = innerR > 0 ? (innerR + outerR) / 2 : outerR * 0.62;
        const pct = `${Math.round((val / total) * 100)}%`;
        const fs = Math.max(11, Math.min(18, outerR * 0.14));
        drawText(pct, cx + Math.cos(mid) * lr, cy + Math.sin(mid) * lr, `bold ${fs}px ${fontFam}`, '#ffffff', 'center', fs);
      }
      ang += sweep;
    }

    if (showLegend) {
      const fs = Math.max(11, Math.min(16, h * 0.036));
      const itemW = Math.min(180, availW / Math.max(1, categories.length));
      const startX = x + w / 2 - (itemW * categories.length) / 2;
      const ly = y + h - pad - legendH * 0.45;
      for (let i = 0; i < categories.length; i++) {
        const lx = startX + i * itemW + 8;
        const col = rgbToCss(theme.colors[paletteKeys[i % paletteKeys.length]] ?? { r: 68, g: 114, b: 196, a: 1 });
        ctx.fillStyle = col;
        ctx.fillRect(lx, ly - 5, 11, 11);
        drawText(categories[i], lx + 16, ly, `${fs}px ${fontFam}`, textCol, 'left', fs);
      }
    }
    return;
  }

  // Cartesian charts (bar / col / line)
  const allVals = series.flatMap((s) => s.values);
  const maxVal = computeNiceAxisMax(Math.max(0, ...allVals));
  const fs = Math.max(11, Math.min(16, h * 0.036));
  const leftAxisW = isHorizBar ? Math.min(150, w * 0.24) : Math.max(46, fs * 3.4);
  const plotX = x + pad + leftAxisW;
  const plotW = Math.max(40, w - pad * 2 - leftAxisW - 10);
  const plotY = topY + 10;
  const plotH = Math.max(40, bottomY - plotY - fs - 14);
  const ticks = 5;

  if (isHorizBar) {
    for (let t = 0; t <= ticks; t++) {
      const tx = plotX + (plotW * t) / ticks;
      ctx.strokeStyle = gridCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx, plotY);
      ctx.lineTo(tx, plotY + plotH);
      ctx.stroke();
      const label = `${Math.round((maxVal * t) / ticks)}`;
      drawText(label, tx, plotY + plotH + fs * 0.85, `${fs}px ${fontFam}`, mutedCol, 'center', fs);
    }
    const bandH = plotH / Math.max(1, categories.length);
    const groupH = bandH * 0.72;
    const barH = groupH / series.length;
    for (let ci = 0; ci < categories.length; ci++) {
      const cy = plotY + ci * bandH;
      drawText(categories[ci], plotX - 10, cy + bandH / 2, `${fs}px ${fontFam}`, textCol, 'right', fs);
      for (let si = 0; si < series.length; si++) {
        const val = Math.max(0, series[si].values[ci] ?? 0);
        const bw = (val / maxVal) * plotW;
        ctx.fillStyle = series[si].color;
        ctx.fillRect(plotX, cy + (bandH - groupH) / 2 + si * barH, bw, Math.max(2, barH - 2));
      }
    }
  } else {
    for (let t = 0; t <= ticks; t++) {
      const ty = plotY + plotH - (plotH * t) / ticks;
      ctx.strokeStyle = gridCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotX, ty);
      ctx.lineTo(plotX + plotW, ty);
      ctx.stroke();
      const label = `${Math.round((maxVal * t) / ticks)}`;
      drawText(label, plotX - 10, ty, `${fs}px ${fontFam}`, mutedCol, 'right', fs);
    }

    const bandW = plotW / Math.max(1, categories.length);
    for (let ci = 0; ci < categories.length; ci++) {
      drawText(categories[ci], plotX + (ci + 0.5) * bandW, plotY + plotH + fs * 0.9, `${fs}px ${fontFam}`, textCol, 'center', fs);
    }

    if (lineChart) {
      for (let si = 0; si < series.length; si++) {
        const s = series[si];
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.max(2.5, w * 0.004);
        ctx.beginPath();
        for (let ci = 0; ci < categories.length; ci++) {
          const val = Math.max(0, s.values[ci] ?? 0);
          const px = plotX + (ci + 0.5) * bandW;
          const py = plotY + plotH - (val / maxVal) * plotH;
          if (ci === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.fillStyle = s.color;
        for (let ci = 0; ci < categories.length; ci++) {
          const val = Math.max(0, s.values[ci] ?? 0);
          const px = plotX + (ci + 0.5) * bandW;
          const py = plotY + plotH - (val / maxVal) * plotH;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(4, w * 0.007), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      const groupW = bandW * 0.68;
      const barW = groupW / series.length;
      for (let ci = 0; ci < categories.length; ci++) {
        const gx = plotX + ci * bandW + (bandW - groupW) / 2;
        for (let si = 0; si < series.length; si++) {
          const val = Math.max(0, series[si].values[ci] ?? 0);
          const bh = (val / maxVal) * plotH;
          ctx.fillStyle = series[si].color;
          ctx.fillRect(gx + si * barW, plotY + plotH - bh, Math.max(3, barW - 3), bh);
        }
      }
    }
  }

  if (showLegend && series.length > 0) {
    const itemW = Math.min(180, availW / series.length);
    const startX = x + w / 2 - (itemW * series.length) / 2;
    const ly = y + h - pad - legendH * 0.45;
    for (let si = 0; si < series.length; si++) {
      const lx = startX + si * itemW + 8;
      ctx.fillStyle = series[si].color;
      ctx.fillRect(lx, ly - 5, 11, 11);
      drawText(series[si].name, lx + 16, ly, `${fs}px ${fontFam}`, textCol, 'left', fs);
    }
  }
}

function getStyleMasterLevels(phType: string | undefined, masterTxStyles?: MasterTxStyles): Record<number, LevelStyleDef> | undefined {
  if (!masterTxStyles) return undefined;
  if (phType === 'title' || phType === 'ctrTitle') return masterTxStyles.titleStyle;
  if (phType === 'body' || phType === 'subTitle' || phType === 'obj') return masterTxStyles.bodyStyle;
  return masterTxStyles.otherStyle;
}

const RENDERABLE_PPT_TAGS = new Set(['sp', 'cxnSp', 'pic', 'grpSp', 'graphicFrame', 'AlternateContent']);

function hasRenderablePptChild(el: Element | null): boolean {
  if (!el) return false;
  return Array.from(el.children).some((c) => RENDERABLE_PPT_TAGS.has(c.localName));
}

interface LayerContext {
  isMasterOrLayout: boolean;
  slidePhTypes?: Set<string>;
  slidePhIdxs?: Set<string>;
  hfHidden?: { hdr?: boolean; ftr?: boolean; dt?: boolean; sldNum?: boolean };
}

async function renderNodeList(
  ctx: CanvasRenderingContext2D,
  parent: Element,
  rels: Map<string, { target: string; type: string }>,
  zip: JSZip,
  imgCache: Map<string, HTMLImageElement | null>,
  emuToPx: number,
  ptToPx: number,
  theme: ThemeData,
  placeholders: PlaceholderInfo[],
  layerCtx: LayerContext,
  tableStyles: Map<string, TableStyleDef>,
  masterTxStyles: MasterTxStyles | undefined,
  slideNum: number,
  textOpts?: { textCollector?: PdfTextItem[]; pxToPt?: number; slideHPt?: number }
) {
  for (let i = 0; i < parent.children.length; i++) {
    const node = parent.children[i];
    const tag = node.localName;

    // Skip hidden shapes/pictures/groups marked hidden="1" in PowerPoint/Slides/Canva
    if (isNodeHidden(node)) continue;

    // Support OOXML <mc:AlternateContent>: pick mc:Choice only if it contains renderable OOXML tags
    if (tag === 'AlternateContent') {
      const fallback = getKid(node, 'Fallback');
      const choice = getKid(node, 'Choice');
      const pick = hasRenderablePptChild(choice) ? choice : hasRenderablePptChild(fallback) ? fallback : choice ?? fallback;
      if (pick) {
        await renderNodeList(
          ctx,
          pick,
          rels,
          zip,
          imgCache,
          emuToPx,
          ptToPx,
          theme,
          placeholders,
          layerCtx,
          tableStyles,
          masterTxStyles,
          slideNum,
          textOpts
        );
      }
      continue;
    }

    if (tag === 'sp' || tag === 'cxnSp') {
      const phKey = tag === 'sp' ? getPlaceholderKey(node) : {};
      const phMatch = matchPlaceholder(phKey, placeholders);
      let suppressPlaceholderText = false;
      if (layerCtx.isMasterOrLayout && (phKey.type || phKey.idx)) {
        const tx = getKid(node, 'txBody');
        const rawText = tx ? findAll(tx, 't').map((t) => t.textContent ?? '').join(' ').trim() : '';
        const slideHasSame = Boolean(
          (phKey.type && layerCtx.slidePhTypes?.has(phKey.type.toLowerCase())) ||
          (phKey.idx && layerCtx.slidePhIdxs?.has(phKey.idx))
        );
        const allowText = shouldRenderMasterPlaceholderText(phKey.type, rawText, slideHasSame, layerCtx.hfHidden);
        const spPr = getKid(node, 'spPr');
        const hasFill = Boolean(spPr && (getKid(spPr, 'solidFill') || getKid(spPr, 'gradFill') || getKid(spPr, 'blipFill')));
        if (!allowText && !hasFill) continue;
        suppressPlaceholderText = !allowText;
      }

      const spPr = getKid(node, 'spPr');
      const box = parseXfrm(getKid(spPr, 'xfrm')) ?? phMatch?.box;
      if (!box || (box.w <= 0 && box.h <= 0)) continue;

      const x = box.x * emuToPx;
      const y = box.y * emuToPx;
      const w = box.w * emuToPx;
      const h = box.h * emuToPx;

      ctx.save();
      if (box.rot || box.flipH || box.flipV) {
        ctx.translate(x + w / 2, y + h / 2);
        if (box.rot) ctx.rotate(box.rot);
        if (box.flipH || box.flipV) ctx.scale(box.flipH ? -1 : 1, box.flipV ? -1 : 1);
        ctx.translate(-(x + w / 2), -(y + h / 2));
      }

      const prstGeom = getKid(spPr, 'prstGeom');
      const custGeom = getKid(spPr, 'custGeom');
      const prst = attr(prstGeom, 'prst') ?? (tag === 'cxnSp' ? 'straightConnector1' : 'rect');
      const styleEl = getKid(node, 'style');

      if (tag === 'sp') {
        const solidFill = getKid(spPr, 'solidFill');
        const gradFill = getKid(spPr, 'gradFill');
        const blipFill = getKid(spPr, 'blipFill');
        const noFill = Boolean(getKid(spPr, 'noFill'));

        let fillApplied = false;
        applyOuterShadow(ctx, spPr, emuToPx, theme);
        if (!noFill && solidFill) {
          const c = resolveColor(solidFill, theme);
          if (c) {
            traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
            ctx.fillStyle = rgbToCss(c);
            ctx.fill();
            fillApplied = true;
          }
        } else if (!noFill && gradFill) {
          const g = makeCanvasGradient(ctx, gradFill, x, y, w, h, theme);
          if (g) {
            traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
            ctx.fillStyle = g;
            ctx.fill();
            fillApplied = true;
          }
        } else if (!noFill && blipFill) {
          clearShadow(ctx);
          const blip = getKid(blipFill, 'blip');
          const img = await resolveBlipImage(blip, rels, zip, imgCache);
          if (img) {
            const { sx, sy, sw, sh } = getBlipSrcRect(blipFill, img);
            ctx.save();
            traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
            ctx.clip();
            const alphaFix = getKid(blip, 'alphaModFix');
            if (alphaFix) {
              ctx.globalAlpha = Math.max(0, Math.min(1, Number(attr(alphaFix, 'amt') ?? 100000) / 100000));
            }
            ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
            ctx.restore();
            fillApplied = true;
          }
        }

        // style fillRef fallback
        if (!noFill && !fillApplied) {
          const fillRef = getKid(styleEl, 'fillRef');
          if (fillRef && Number(attr(fillRef, 'idx') ?? 0) > 0) {
            const c = resolveColor(fillRef, theme);
            if (c) {
              traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
              ctx.fillStyle = rgbToCss(c);
              ctx.fill();
            }
          }
        }
        clearShadow(ctx);
      }

      // Line / border (explicit spPr > ln or style > lnRef fallback)
      const ln = getKid(spPr, 'ln');
      let strokeCol: RgbColor | null = null;
      let strokeW = 1.5;
      let dash: number[] = [];
      let noLine = false;

      if (ln) {
        if (getKid(ln, 'noFill') || attr(ln, 'w') === '0') {
          noLine = true;
        } else {
          strokeCol = resolveColor(getKid(ln, 'solidFill'), theme);
          strokeW = Math.max(0.75, (Number(attr(ln, 'w') ?? 12700) || 12700) * emuToPx);
          dash = getLineDash(ln, strokeW);
        }
      }
      if (!noLine && !strokeCol) {
        const lnRef = getKid(styleEl, 'lnRef');
        if (lnRef && Number(attr(lnRef, 'idx') ?? 0) > 0) {
          strokeCol = resolveColor(lnRef, theme);
          strokeW = Math.max(0.75, (Number(attr(ln, 'w') ?? 12700) || 12700) * emuToPx);
        }
      }
      if (!noLine && strokeCol) {
        traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
        ctx.strokeStyle = rgbToCss(strokeCol);
        ctx.lineWidth = strokeW;
        ctx.setLineDash(dash);
        ctx.stroke();
        ctx.setLineDash([]);

        // Connector arrowheads
        if (tag === 'cxnSp' || prst === 'line' || prst === 'straightConnector1' || prst === 'lineInv') {
          const headEnd = getKid(ln, 'headEnd');
          const tailEnd = getKid(ln, 'tailEnd');
          const headType = attr(headEnd, 'type') ?? '';
          const tailType = attr(tailEnd, 'type') ?? '';
          const startX = prst === 'lineInv' ? x : x;
          const startY = prst === 'lineInv' ? y + h : y;
          const endX = x + w;
          const endY = prst === 'lineInv' ? y : y + h;
          const ang = Math.atan2(endY - startY, endX - startX);
          if (headType && headType !== 'none') {
            drawArrowhead(ctx, startX, startY, ang + Math.PI, headType, rgbToCss(strokeCol), strokeW);
          }
          if (tailType && tailType !== 'none') {
            drawArrowhead(ctx, endX, endY, ang, tailType, rgbToCss(strokeCol), strokeW);
          }
        }
      }

      if (tag === 'sp' && !suppressPlaceholderText) {
        const txBody = getKid(node, 'txBody');
        if (txBody) {
          // Shape text default color via <p:style><a:fontRef> (e.g. white text inside dark colored shapes)
          const fontRef = getKid(styleEl, 'fontRef');
          const fontRefColor = resolveColor(fontRef, theme) ?? undefined;
          const phType = phMatch?.type ?? phKey.type;
          drawTextBody(
            ctx,
            txBody,
            x,
            y,
            w,
            h,
            emuToPx,
            ptToPx,
            theme,
            phMatch ?? { type: phKey.type },
            {
              defColor: fontRefColor,
              masterLevels: getStyleMasterLevels(phType, masterTxStyles),
              ...textOpts,
            },
            slideNum
          );
        }
      }
      ctx.restore();
    } else if (tag === 'pic') {
      const phKey = getPlaceholderKey(node);
      const phMatch = matchPlaceholder(phKey, placeholders);
      const blipFill = getKid(node, 'blipFill');
      const blip = getKid(blipFill, 'blip');
      const img = await resolveBlipImage(blip, rels, zip, imgCache);
      if (!img) continue;
      const spPr = getKid(node, 'spPr');
      const box = parseXfrm(getKid(spPr, 'xfrm')) ?? phMatch?.box;
      if (!box || box.w <= 0 || box.h <= 0) continue;

      const x = box.x * emuToPx;
      const y = box.y * emuToPx;
      const w = box.w * emuToPx;
      const h = box.h * emuToPx;

      const { sx, sy, sw, sh } = getBlipSrcRect(blipFill, img);

      ctx.save();
      if (box.rot || box.flipH || box.flipV) {
        ctx.translate(x + w / 2, y + h / 2);
        if (box.rot) ctx.rotate(box.rot);
        if (box.flipH || box.flipV) ctx.scale(box.flipH ? -1 : 1, box.flipV ? -1 : 1);
        ctx.translate(-(x + w / 2), -(y + h / 2));
      }

      const prstGeom = getKid(spPr, 'prstGeom');
      const custGeom = getKid(spPr, 'custGeom');
      const prst = attr(prstGeom, 'prst') ?? 'rect';

      applyOuterShadow(ctx, spPr, emuToPx, theme);
      if (prst !== 'rect' || custGeom) {
        ctx.save();
        traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
        ctx.clip();
        const alphaFix = getKid(blip, 'alphaModFix');
        if (alphaFix) {
          ctx.globalAlpha = Math.max(0, Math.min(1, Number(attr(alphaFix, 'amt') ?? 100000) / 100000));
        }
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
        ctx.restore();
      } else {
        const alphaFix = getKid(blip, 'alphaModFix');
        if (alphaFix) {
          ctx.globalAlpha = Math.max(0, Math.min(1, Number(attr(alphaFix, 'amt') ?? 100000) / 100000));
        }
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
      }
      ctx.globalAlpha = 1;
      clearShadow(ctx);

      const ln = getKid(spPr, 'ln');
      if (ln && !getKid(ln, 'noFill') && attr(ln, 'w') !== '0') {
        const lnCol = resolveColor(getKid(ln, 'solidFill'), theme);
        if (lnCol) {
          const lnW = Math.max(0.75, (Number(attr(ln, 'w') ?? 12700) || 12700) * emuToPx);
          traceShapePath(ctx, prst, x, y, w, h, prstGeom, custGeom);
          ctx.strokeStyle = rgbToCss(lnCol);
          ctx.lineWidth = lnW;
          ctx.setLineDash(getLineDash(ln, lnW));
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      ctx.restore();
    } else if (tag === 'grpSp') {
      const xfrm = getKid(getKid(node, 'grpSpPr'), 'xfrm');
      const outer = parseXfrm(xfrm);
      const chOff = getKid(xfrm, 'chOff');
      const chExt = getKid(xfrm, 'chExt');
      if (outer && chOff && chExt) {
        const cox = Number(attr(chOff, 'x') ?? 0);
        const coy = Number(attr(chOff, 'y') ?? 0);
        const cew = Number(attr(chExt, 'cx') ?? 0);
        const ceh = Number(attr(chExt, 'cy') ?? 0);
        const ow = outer.w * emuToPx;
        const oh = outer.h * emuToPx;
        const sx = cew > 0 && outer.w > 0 ? outer.w / cew : 1;
        const sy = ceh > 0 && outer.h > 0 ? outer.h / ceh : 1;
        ctx.save();
        ctx.translate(outer.x * emuToPx, outer.y * emuToPx);
        if (outer.rot || outer.flipH || outer.flipV) {
          ctx.translate(ow / 2, oh / 2);
          if (outer.rot) ctx.rotate(outer.rot);
          if (outer.flipH || outer.flipV) ctx.scale(outer.flipH ? -1 : 1, outer.flipV ? -1 : 1);
          ctx.translate(-ow / 2, -oh / 2);
        }
        ctx.scale(sx, sy);
        ctx.translate(-cox * emuToPx, -coy * emuToPx);
        await renderNodeList(ctx, node, rels, zip, imgCache, emuToPx, ptToPx, theme, placeholders, layerCtx, tableStyles, masterTxStyles, slideNum, textOpts);
        ctx.restore();
      } else {
        await renderNodeList(ctx, node, rels, zip, imgCache, emuToPx, ptToPx, theme, placeholders, layerCtx, tableStyles, masterTxStyles, slideNum, textOpts);
      }
    } else if (tag === 'graphicFrame') {
      const tbl = findFirst(node, 'tbl');
      const box = parseXfrm(getKid(node, 'xfrm'));
      if (tbl && box) {
        const tblPr = getKid(tbl, 'tblPr');
        const styleId = getKid(tblPr, 'tableStyleId')?.textContent?.trim() ?? '';
        const tblStyle = styleId ? tableStyles.get(styleId) : undefined;
        const tblSolidBg = tblPr ? resolveColor(getKid(tblPr, 'solidFill'), theme) : null;
        const firstRowOn = attr(tblPr, 'firstRow') === '1';
        const lastRowOn = attr(tblPr, 'lastRow') === '1';
        const firstColOn = attr(tblPr, 'firstCol') === '1';
        const lastColOn = attr(tblPr, 'lastCol') === '1';
        const bandRowOn = attr(tblPr, 'bandRow') === '1';
        const bandColOn = attr(tblPr, 'bandCol') === '1';

        const rawCols = getKids(getKid(tbl, 'tblGrid'), 'gridCol').map((gc) => Number(attr(gc, 'w') ?? 0));
        const rows = getKids(tbl, 'tr');
        const colCount = Math.max(1, rawCols.length || (rows[0] ? getKids(rows[0], 'tc').length : 1));
        const rawColSum = rawCols.reduce((a, b) => a + b, 0);
        const colScale = rawColSum > 0 && box.w > 0 ? box.w / rawColSum : 1;
        const colWidthsPx =
          rawCols.length === colCount
            ? rawCols.map((cw) => cw * colScale * emuToPx)
            : Array.from({ length: colCount }, () => (box.w * emuToPx) / colCount);
        const colOffsetsPx: number[] = [];
        let accX = box.x * emuToPx;
        for (let ci = 0; ci < colCount; ci++) {
          colOffsetsPx.push(accX);
          accX += colWidthsPx[ci];
        }

        const rowHeightsPx = rows.map((tr) => Math.max(18, (Number(attr(tr, 'h') ?? 370840) || 370840) * emuToPx));
        const numRows = rows.length;

        if (tblSolidBg) {
          ctx.fillStyle = rgbToCss(tblSolidBg);
          ctx.fillRect(box.x * emuToPx, box.y * emuToPx, box.w * emuToPx, box.h * emuToPx);
        }

        const getCellBandStyles = (ri: number, ci: number): TableBandStyle[] => {
          if (!tblStyle) return [];
          const list: TableBandStyle[] = [];
          if (tblStyle.wholeTbl) list.push(tblStyle.wholeTbl);
          if (bandRowOn && (!firstRowOn || ri > 0) && (!lastRowOn || ri < numRows - 1)) {
            const bandIdx = firstRowOn ? ri - 1 : ri;
            const b = bandIdx % 2 === 0 ? tblStyle.band1H : tblStyle.band2H;
            if (b) list.push(b);
          }
          if (bandColOn && (!firstColOn || ci > 0) && (!lastColOn || ci < colCount - 1)) {
            const bandIdx = firstColOn ? ci - 1 : ci;
            const b = bandIdx % 2 === 0 ? tblStyle.band1V : tblStyle.band2V;
            if (b) list.push(b);
          }
          if (firstColOn && ci === 0 && tblStyle.firstCol) list.push(tblStyle.firstCol);
          if (lastColOn && ci === colCount - 1 && tblStyle.lastCol) list.push(tblStyle.lastCol);
          if (firstRowOn && ri === 0 && tblStyle.firstRow) list.push(tblStyle.firstRow);
          if (lastRowOn && ri === numRows - 1 && tblStyle.lastRow) list.push(tblStyle.lastRow);
          return list;
        };

        for (let ri = 0; ri < numRows; ri++) {
          const cells = getKids(rows[ri], 'tc');
          for (let ci = 0; ci < cells.length; ci++) {
            const tc = cells[ci];
            if (attr(tc, 'hMerge') === '1' || attr(tc, 'vMerge') === '1') continue;
            const rowSpan = Math.max(1, Number(attr(tc, 'rowSpan') ?? 1) || 1);
            if (rowSpan > 1) continue;
            const gridSpan = Math.max(1, Number(attr(tc, 'gridSpan') ?? 1) || 1);
            let spanW = 0;
            for (let k = ci; k < Math.min(colCount, ci + gridSpan); k++) spanW += colWidthsPx[k];
            const tcPr = getKid(tc, 'tcPr');
            const txBody = getKid(tc, 'txBody');
            if (!txBody) continue;
            const lIns = (Number(attr(tcPr, 'marL') ?? 91440) || 0) * emuToPx;
            const rIns = (Number(attr(tcPr, 'marR') ?? 91440) || 0) * emuToPx;
            const tIns = (Number(attr(tcPr, 'marT') ?? 45720) || 0) * emuToPx;
            const bIns = (Number(attr(tcPr, 'marB') ?? 45720) || 0) * emuToPx;
            const needed = drawTextBody(
              ctx,
              txBody,
              0,
              0,
              spanW,
              rowHeightsPx[ri],
              emuToPx,
              ptToPx,
              theme,
              { defSizePt: 14 },
              { lIns, rIns, tIns, bIns, measureOnly: true },
              slideNum
            );
            if (needed > rowHeightsPx[ri]) rowHeightsPx[ri] = needed;
          }
        }

        const rowOffsetsPx: number[] = [];
        let accY = box.y * emuToPx;
        for (let ri = 0; ri < numRows; ri++) {
          rowOffsetsPx.push(accY);
          accY += rowHeightsPx[ri];
        }

        for (let ri = 0; ri < numRows; ri++) {
          const cells = getKids(rows[ri], 'tc');
          for (let ci = 0; ci < cells.length; ci++) {
            const tc = cells[ci];
            if (attr(tc, 'hMerge') === '1' || attr(tc, 'vMerge') === '1') continue;
            const gridSpan = Math.max(1, Number(attr(tc, 'gridSpan') ?? 1) || 1);
            const rowSpan = Math.max(1, Number(attr(tc, 'rowSpan') ?? 1) || 1);

            const cx = colOffsetsPx[Math.min(ci, colCount - 1)];
            const cy = rowOffsetsPx[ri];
            let cw = 0;
            for (let k = ci; k < Math.min(colCount, ci + gridSpan); k++) cw += colWidthsPx[k];
            let ch = 0;
            for (let k = ri; k < Math.min(numRows, ri + rowSpan); k++) ch += rowHeightsPx[k];

            const tcPr = getKid(tc, 'tcPr');
            const styles = getCellBandStyles(ri, ci);
            const noFill = Boolean(getKid(tcPr, 'noFill'));

            if (!noFill) {
              const gradFill = getKid(tcPr, 'gradFill');
              const grad = gradFill ? makeCanvasGradient(ctx, gradFill, cx, cy, cw, ch, theme) : null;
              if (grad) {
                ctx.fillStyle = grad;
                ctx.fillRect(cx, cy, cw, ch);
              } else {
                let bgCol = resolveColor(getKid(tcPr, 'solidFill'), theme);
                if (!bgCol) {
                  for (let s = styles.length - 1; s >= 0; s--) {
                    if (styles[s].fill) {
                      bgCol = styles[s].fill!;
                      break;
                    }
                  }
                }
                if (bgCol) {
                  ctx.fillStyle = rgbToCss(bgCol);
                  ctx.fillRect(cx, cy, cw, ch);
                }
              }
            }

            const resolveBorder = (
              edgeName: 'lnL' | 'lnR' | 'lnT' | 'lnB',
              styleEdge: 'left' | 'right' | 'top' | 'bottom',
              insideEdge: 'insideV' | 'insideH',
              isOuter: boolean
            ): EdgeBorder => {
              const explicit = parseEdgeBorder(getKid(tcPr, edgeName), emuToPx, theme);
              if (explicit) return explicit;
              for (let s = styles.length - 1; s >= 0; s--) {
                const candidate = isOuter ? styles[s][styleEdge] : (styles[s][insideEdge] ?? styles[s][styleEdge]);
                if (candidate) return candidate;
              }
              return { color: 'rgba(148,163,184,0.55)', widthPx: 1, dash: [] };
            };

            const drawLine = (b: EdgeBorder, x1: number, y1: number, x2: number, y2: number) => {
              if (b.none || b.widthPx <= 0) return;
              ctx.strokeStyle = b.color;
              ctx.lineWidth = b.widthPx;
              ctx.setLineDash(b.dash);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.setLineDash([]);
            };

            drawLine(resolveBorder('lnL', 'left', 'insideV', ci === 0), cx, cy, cx, cy + ch);
            drawLine(resolveBorder('lnR', 'right', 'insideV', ci + gridSpan >= colCount), cx + cw, cy, cx + cw, cy + ch);
            drawLine(resolveBorder('lnT', 'top', 'insideH', ri === 0), cx, cy, cx + cw, cy);
            drawLine(resolveBorder('lnB', 'bottom', 'insideH', ri + rowSpan >= numRows), cx, cy + ch, cx + cw, cy + ch);

            const txBody = getKid(tc, 'txBody');
            if (txBody) {
              let styleBold: boolean | undefined;
              let styleTxColor: RgbColor | null = null;
              for (const st of styles) {
                if (st.txBold !== undefined) styleBold = st.txBold;
                if (st.txColor) styleTxColor = st.txColor;
              }
              const lIns = (Number(attr(tcPr, 'marL') ?? 91440) || 0) * emuToPx;
              const rIns = (Number(attr(tcPr, 'marR') ?? 91440) || 0) * emuToPx;
              const tIns = (Number(attr(tcPr, 'marT') ?? 45720) || 0) * emuToPx;
              const bIns = (Number(attr(tcPr, 'marB') ?? 45720) || 0) * emuToPx;
              const anchor = attr(tcPr, 'anchor') ?? 't';
              drawTextBody(
                ctx,
                txBody,
                cx,
                cy,
                cw,
                ch,
                emuToPx,
                ptToPx,
                theme,
                { defSizePt: 14 },
                {
                  lIns,
                  rIns,
                  tIns,
                  bIns,
                  anchor,
                  defBold: styleBold,
                  defColor: styleTxColor ?? undefined,
                  ...textOpts,
                },
                slideNum
              );
            }
          }
        }
      } else if (box) {
        // Check for embedded Chart (<c:chart r:id="..."/>)
        const chartRef = findFirst(node, 'chart');
        const chartRid = chartRef ? attrNS(chartRef, 'id') : null;
        const chartRel = chartRid ? rels.get(chartRid) : undefined;
        if (chartRel) {
          const chartDoc = await readXml(zip, chartRel.target);
          if (chartDoc) {
            await drawPptxChart(
              ctx,
              chartDoc,
              box.x * emuToPx,
              box.y * emuToPx,
              box.w * emuToPx,
              box.h * emuToPx,
              theme,
              textOpts
            );
          }
          continue;
        }

        // Check for SmartArt diagram (<dgm:relIds r:dm="..."/>) via pre-computed ppt/diagrams/drawingN.xml
        const relIds = findFirst(node, 'relIds');
        if (relIds) {
          const dmRid = attrNS(relIds, 'dm');
          const dmRel = dmRid ? rels.get(dmRid) : undefined;
          let drawingPath = '';
          if (dmRel) {
            const matchNum = dmRel.target.match(/data(\d+)\.xml$/i);
            if (matchNum) drawingPath = `ppt/diagrams/drawing${matchNum[1]}.xml`;
          }
          if (drawingPath) {
            const drawingDoc = await readXml(zip, drawingPath);
            const spTree = drawingDoc ? findFirst(drawingDoc.documentElement, 'spTree') : null;
            if (spTree) {
              const diagRels = await readRels(zip, drawingPath);
              ctx.save();
              ctx.translate(box.x * emuToPx, box.y * emuToPx);
              await renderNodeList(
                ctx,
                spTree,
                diagRels,
                zip,
                imgCache,
                emuToPx,
                ptToPx,
                theme,
                [],
                { isMasterOrLayout: false },
                tableStyles,
                masterTxStyles,
                slideNum,
                textOpts
              );
              ctx.restore();
            }
          }
        }
      }
    }
  }
}

export interface RenderedSlide {
  canvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
  textItems: PdfTextItem[];
}

export async function renderPptxToCanvases(
  buffer: ArrayBuffer,
  onProgress?: (pct: number) => void,
  shouldCancel?: () => boolean
): Promise<RenderedSlide[]> {
  if (buffer.byteLength >= 4) {
    const h = new Uint8Array(buffer, 0, 4);
    if (h[0] === 0xd0 && h[1] === 0xcf && h[2] === 0x11 && h[3] === 0xe0) {
      throw new Error('Old .ppt files are not supported. Open it in PowerPoint and save as .pptx first.');
    }
    if (!(h[0] === 0x50 && h[1] === 0x4b)) {
      throw new Error('This file is not a valid .pptx presentation.');
    }
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Could not read this .pptx file. It may be corrupted or password-protected.');
  }

  const presDoc = await readXml(zip, 'ppt/presentation.xml');
  if (!presDoc) throw new Error('Invalid .pptx file (missing presentation.xml).');

  const sldSz = findFirst(presDoc.documentElement, 'sldSz');
  const slideW = Number(attr(sldSz, 'cx') ?? 12192000) || 12192000;
  const slideH = Number(attr(sldSz, 'cy') ?? 6858000) || 6858000;

  const widthPt = (slideW / EMU_PER_INCH) * PT_PER_INCH;
  const heightPt = (slideH / EMU_PER_INCH) * PT_PER_INCH;

  const targetWidthPx = 2000;
  const emuToPx = targetWidthPx / slideW;
  const targetHeightPx = Math.round(slideH * emuToPx);
  const ptToPx = (EMU_PER_INCH / PT_PER_INCH) * emuToPx;

  const presRels = await readRels(zip, 'ppt/presentation.xml');
  const sldIdLst = findFirst(presDoc.documentElement, 'sldIdLst');
  let slidePaths: string[] = [];
  if (sldIdLst) {
    for (const sldId of getKids(sldIdLst, 'sldId')) {
      const rId = attrNS(sldId, 'id');
      const rel = rId ? presRels.get(rId) : undefined;
      if (rel) slidePaths.push(rel.target);
    }
  }
  if (slidePaths.length === 0) {
    slidePaths = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => parseInt(a.match(/\d+/)![0], 10) - parseInt(b.match(/\d+/)![0], 10));
  }
  if (slidePaths.length === 0) throw new Error('No slides found in this presentation.');

  const themeEntry =
    Array.from(presRels.values()).find((r) => r.type.includes('/theme') && !r.type.includes('themeOverride'))?.target ??
    'ppt/theme/theme1.xml';
  const tableStylesEntry =
    Array.from(presRels.values()).find((r) => r.type.includes('tableStyles'))?.target ?? 'ppt/tableStyles.xml';

  const defaultTheme = await loadTheme(zip, themeEntry);
  const defaultTableStyles = await loadTableStyles(zip, tableStylesEntry, emuToPx, defaultTheme);
  const pxToPt = widthPt / targetWidthPx;
  const imgCache = new Map<string, HTMLImageElement | null>();

  // Pre-filter hidden slides (show="0") only if at least one visible slide exists
  const loadedSlides: Array<{ doc: Document; path: string; hidden: boolean }> = [];
  for (const sp of slidePaths) {
    const d = await readXml(zip, sp);
    if (!d) continue;
    loadedSlides.push({ doc: d, path: sp, hidden: attr(d.documentElement, 'show') === '0' });
  }
  const visibleSlides = loadedSlides.some((s) => !s.hidden) ? loadedSlides.filter((s) => !s.hidden) : loadedSlides;
  if (visibleSlides.length === 0) throw new Error('No readable slides found.');

  const rendered: RenderedSlide[] = [];

  for (let i = 0; i < visibleSlides.length; i++) {
    if (shouldCancel?.()) break;
    const { doc: slideDoc, path: slidePath } = visibleSlides[i];

    const slideRels = await readRels(zip, slidePath);
    const layoutPath = Array.from(slideRels.values()).find((r) => r.type.includes('slideLayout'))?.target;
    const layoutDoc = layoutPath ? await readXml(zip, layoutPath) : null;
    const layoutRels = layoutPath ? await readRels(zip, layoutPath) : new Map();

    const masterPath = Array.from(layoutRels.values()).find((r) => r.type.includes('slideMaster'))?.target;
    const masterDoc = masterPath ? await readXml(zip, masterPath) : null;
    const masterRels = masterPath ? await readRels(zip, masterPath) : new Map();

    const masterThemePath = Array.from(masterRels.values()).find(
      (r) => r.type.includes('/theme') && !r.type.includes('themeOverride')
    )?.target;
    let theme = masterThemePath ? await loadTheme(zip, masterThemePath) : defaultTheme;

    // Apply master clrMap (essential for dark themes!)
    const masterClrMap = masterDoc ? getKid(masterDoc.documentElement, 'clrMap') : null;
    theme = applyColorMap(theme, masterClrMap);

    // Apply layout/slide clrMapOvr overrideClrMapping
    const layoutClrOvr = layoutDoc ? getKid(getKid(layoutDoc.documentElement, 'clrMapOvr'), 'overrideClrMapping') : null;
    theme = applyColorMap(theme, layoutClrOvr);
    const slideClrOvr = getKid(getKid(slideDoc.documentElement, 'clrMapOvr'), 'overrideClrMapping');
    theme = applyColorMap(theme, slideClrOvr);

    // Apply layout/slide themeOverride if present
    const layoutOvrPath = Array.from(layoutRels.values()).find((r) => r.type.includes('themeOverride'))?.target;
    if (layoutOvrPath) theme = applyThemeOverride(theme, await readXml(zip, layoutOvrPath));
    const slideOvrPath = Array.from(slideRels.values()).find((r) => r.type.includes('themeOverride'))?.target;
    if (slideOvrPath) theme = applyThemeOverride(theme, await readXml(zip, slideOvrPath));

    const tableStyles =
      masterThemePath || masterClrMap || slideClrOvr || slideOvrPath
        ? await loadTableStyles(zip, tableStylesEntry, emuToPx, theme)
        : defaultTableStyles;

    const canvas = document.createElement('canvas');
    canvas.width = targetWidthPx;
    canvas.height = targetHeightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable.');

    // Default slide canvas background follows mapped theme bg1 (falls back to white)
    const defaultBg = theme.colors.bg1 ?? { r: 255, g: 255, b: 255, a: 1 };
    ctx.fillStyle = rgbToCss(defaultBg);
    ctx.fillRect(0, 0, targetWidthPx, targetHeightPx);

    // 1. Background inheritance: slide -> layout -> master
    const slideBg = findFirst(slideDoc.documentElement, 'bg');
    const layoutBg = layoutDoc ? findFirst(layoutDoc.documentElement, 'bg') : null;
    const masterBg = masterDoc ? findFirst(masterDoc.documentElement, 'bg') : null;

    let bgDone = false;
    if (slideBg) bgDone = await drawBackground(ctx, slideBg, slideRels, zip, imgCache, targetWidthPx, targetHeightPx, theme);
    if (!bgDone && layoutBg) bgDone = await drawBackground(ctx, layoutBg, layoutRels, zip, imgCache, targetWidthPx, targetHeightPx, theme);
    if (!bgDone && masterBg) bgDone = await drawBackground(ctx, masterBg, masterRels, zip, imgCache, targetWidthPx, targetHeightPx, theme);

    const masterTxStyles = parseMasterTxStyles(masterDoc, theme, emuToPx);
    const masterPh = masterDoc ? collectPlaceholders(masterDoc.documentElement, theme, emuToPx) : [];
    const layoutPh = layoutDoc ? collectPlaceholders(layoutDoc.documentElement, theme, emuToPx) : [];
    const allPh = [...layoutPh, ...masterPh];

    const showMasterOnLayout = !layoutDoc || attr(layoutDoc.documentElement, 'showMasterSp') !== '0';
    const showMasterOnSlide = attr(slideDoc.documentElement, 'showMasterSp') !== '0';

    const textItems: PdfTextItem[] = [];
    const textOpts = { textCollector: textItems, pxToPt, slideHPt: heightPt };

    // Collect placeholder keys & <p:hf> visibility flags so master/layout layers NEVER duplicate slide text
    const slideSpTree = findFirst(slideDoc.documentElement, 'spTree');
    const slidePhTypes = new Set<string>();
    const slidePhIdxs = new Set<string>();
    if (slideSpTree) {
      for (const ch of Array.from(slideSpTree.children)) {
        if (isNodeHidden(ch)) continue;
        const pk = getPlaceholderKey(ch);
        if (pk.type) slidePhTypes.add(pk.type.toLowerCase());
        if (pk.idx) slidePhIdxs.add(pk.idx);
      }
    }
    const masterHf = masterDoc ? getKid(masterDoc.documentElement, 'hf') : null;
    const layoutHf = layoutDoc ? getKid(layoutDoc.documentElement, 'hf') : null;
    const readHfFlag = (name: string) =>
      attr(layoutHf, name) === '0' || (attr(layoutHf, name) === null && attr(masterHf, name) === '0');
    const hfHidden = {
      hdr: readHfFlag('hdr'),
      ftr: readHfFlag('ftr'),
      dt: readHfFlag('dt'),
      sldNum: readHfFlag('sldNum'),
    };
    const layoutPhTypes = new Set<string>(
      layoutPh.map((p) => (p.type ?? '').toLowerCase()).filter(Boolean)
    );
    const layoutPhIdxs = new Set<string>(
      layoutPh.map((p) => p.idx ?? '').filter(Boolean)
    );

    // 2. Render master decorative shapes (suppressing any placeholder overridden by layout/slide)
    if (showMasterOnLayout && showMasterOnSlide) {
      const masterSpTree = masterDoc ? findFirst(masterDoc.documentElement, 'spTree') : null;
      if (masterSpTree) {
        await renderNodeList(
          ctx,
          masterSpTree,
          masterRels,
          zip,
          imgCache,
          emuToPx,
          ptToPx,
          theme,
          [],
          {
            isMasterOrLayout: true,
            slidePhTypes: new Set([...slidePhTypes, ...layoutPhTypes]),
            slidePhIdxs: new Set([...slidePhIdxs, ...layoutPhIdxs]),
            hfHidden,
          },
          tableStyles,
          masterTxStyles,
          i + 1,
          textOpts
        );
      }
    }

    // 3. Render layout decorative shapes (suppressing any placeholder overridden by slide)
    if (showMasterOnSlide) {
      const layoutSpTree = layoutDoc ? findFirst(layoutDoc.documentElement, 'spTree') : null;
      if (layoutSpTree) {
        await renderNodeList(
          ctx,
          layoutSpTree,
          layoutRels,
          zip,
          imgCache,
          emuToPx,
          ptToPx,
          theme,
          masterPh,
          {
            isMasterOrLayout: true,
            slidePhTypes,
            slidePhIdxs,
            hfHidden,
          },
          tableStyles,
          masterTxStyles,
          i + 1,
          textOpts
        );
      }
    }

    // 4. Render actual slide content
    if (slideSpTree) {
      await renderNodeList(
        ctx,
        slideSpTree,
        slideRels,
        zip,
        imgCache,
        emuToPx,
        ptToPx,
        theme,
        allPh,
        { isMasterOrLayout: false },
        tableStyles,
        masterTxStyles,
        i + 1,
        textOpts
      );
    }

    rendered.push({ canvas, widthPt, heightPt, textItems });
    onProgress?.(Math.round(((i + 1) / visibleSlides.length) * 90));
  }

  return rendered;
}
