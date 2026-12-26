import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';

export type SectionKind = 'paragraph' | 'entries' | 'skills' | 'bullets';
export type SectionSlot = 'full' | 'left' | 'right';
export type LayoutMode = 'single' | 'two-column';
export type ResumeDensity = 'compact' | 'normal';

export interface ResumeEntry {
  id: string;
  title: string;
  date: string;
  subtitle: string;
  meta: string;
  bullets: string;
}

export interface SkillRow {
  id: string;
  label: string;
  value: string;
}

export interface ResumeSection {
  id: string;
  kind: SectionKind;
  title: string;
  slot: SectionSlot;
  text: string;
  entries: ResumeEntry[];
  skills: SkillRow[];
  bullets: string;
}

export interface ResumeHeader {
  name: string;
  contactLine1: string;
  contactLine2: string;
}

export interface ResumeData {
  header: ResumeHeader;
  layoutMode: LayoutMode;
  density: ResumeDensity;
  sections: ResumeSection[];
}

export interface ResumeMetrics {
  marginX: number;
  marginTop: number;
  marginBottom: number;
  nameSize: number;
  contactSize: number;
  contactGap: number;
  headingSize: number;
  bodySize: number;
  lineHeight: number;
  sectionGapTop: number;
  ruleGapBelow: number;
  entryGap: number;
  bulletIndent: number;
  bulletTextOffset: number;
  bulletRadius: number;
  bulletGap: number;
  skillGap: number;
  skillMinColW: number;
  skillMaxColW: number;
}

export const RESUME_METRICS: Record<ResumeDensity, ResumeMetrics> = {
  compact: {
    marginX: 28,
    marginTop: 28,
    marginBottom: 24,
    nameSize: 15.5,
    contactSize: 8.9,
    contactGap: 12,
    headingSize: 9.8,
    bodySize: 9.2,
    lineHeight: 11.7,
    sectionGapTop: 10.5,
    ruleGapBelow: 10.5,
    entryGap: 6.2,
    bulletIndent: 11,
    bulletTextOffset: 8,
    bulletRadius: 1.55,
    bulletGap: 2.2,
    skillGap: 1.8,
    skillMinColW: 96,
    skillMaxColW: 150,
  },
  normal: {
    marginX: 34,
    marginTop: 32,
    marginBottom: 28,
    nameSize: 16.5,
    contactSize: 9.4,
    contactGap: 13,
    headingSize: 10.4,
    bodySize: 9.6,
    lineHeight: 12.8,
    sectionGapTop: 12.5,
    ruleGapBelow: 11.5,
    entryGap: 7.5,
    bulletIndent: 12,
    bulletTextOffset: 8.5,
    bulletRadius: 1.65,
    bulletGap: 2.8,
    skillGap: 2.4,
    skillMinColW: 102,
    skillMaxColW: 160,
  },
};

export const DEFAULT_RESUME_DATA: ResumeData = {
  header: {
    name: 'Yakshit Ranga',
    contactLine1: '',
    contactLine2: 'linkedin.com/in/yakshit-ranga | github.com/yakshitranga',
  },
  layoutMode: 'single',
  density: 'compact',
  sections: [
    {
      id: 'sec-objective',
      kind: 'paragraph',
      title: 'Career Objective',
      slot: 'full',
      text: 'Write a brief 1–2 sentence objective summarizing your target role, core strengths, and the impact you want to make.',
      entries: [],
      skills: [],
      bullets: '',
    },
    {
      id: 'sec-education',
      kind: 'entries',
      title: 'Education',
      slot: 'full',
      text: '',
      entries: [
        {
          id: 'edu-1',
          title: 'Degree / Program Name (Specialization)',
          date: 'Start Year - Present',
          subtitle: 'University or College Name, City',
          meta: 'CGPA: X.XX / 10',
          bullets: '',
        },
        {
          id: 'edu-2',
          title: 'Senior Secondary Education (Class XII)',
          date: 'Year',
          subtitle: 'School Name, City',
          meta: 'XX%',
          bullets: '',
        },
        {
          id: 'edu-3',
          title: 'Secondary Education (Class X)',
          date: 'Year',
          subtitle: 'School Name, City',
          meta: 'XX%',
          bullets: '',
        },
      ],
      skills: [],
      bullets: '',
    },
    {
      id: 'sec-internship',
      kind: 'entries',
      title: 'Experience / Internship',
      slot: 'left',
      text: '',
      entries: [
        {
          id: 'int-1',
          title: 'Role Title - Team or Track',
          date: 'Month Year - Present',
          subtitle: 'Company or Organization',
          meta: 'Remote / City',
          bullets: [
            'Describe a key responsibility, feature, or workflow you owned.',
            'Add a tool, method, or measurable result you achieved.',
          ].join('\n'),
        },
        {
          id: 'int-2',
          title: 'Previous Role or Internship',
          date: 'Month Year - Month Year',
          subtitle: 'Company or Organization',
          meta: 'Remote / City',
          bullets: [
            'Explain what you built, analyzed, or improved during the role.',
            'Mention teamwork, documentation, or measurable impact.',
          ].join('\n'),
        },
      ],
      skills: [],
      bullets: '',
    },
    {
      id: 'sec-projects',
      kind: 'entries',
      title: 'Projects',
      slot: 'left',
      text: '',
      entries: [
        {
          id: 'proj-1',
          title: 'Project Title One',
          date: 'Month Year',
          subtitle: '',
          meta: '',
          bullets: [
            'Summarize what the project does and the problem it solves.',
            'Highlight the tech stack or approach and the final result.',
          ].join('\n'),
        },
        {
          id: 'proj-2',
          title: 'Project Title Two',
          date: 'Month Year',
          subtitle: '',
          meta: '',
          bullets: [
            'Describe the core feature or system you designed and built.',
            'Share the outcome, users reached, or performance gain.',
          ].join('\n'),
        },
      ],
      skills: [],
      bullets: '',
    },
    {
      id: 'sec-skills',
      kind: 'skills',
      title: 'Skills',
      slot: 'right',
      text: '',
      entries: [],
      skills: [
        { id: 'sk-1', label: 'Technical Skills', value: 'Language 1, Language 2, Language 3' },
        { id: 'sk-2', label: 'Frameworks / Tools', value: 'Tool 1, Tool 2, Tool 3' },
        { id: 'sk-3', label: 'Design / Other', value: 'Skill A, Skill B, Skill C' },
      ],
      bullets: '',
    },
    {
      id: 'sec-certifications',
      kind: 'bullets',
      title: 'Certifications',
      slot: 'right',
      text: '',
      entries: [],
      skills: [],
      bullets: [
        'Certification Name — Issuing Organization',
        'Second Certification or Course Title',
      ].join('\n'),
    },
    {
      id: 'sec-extracurricular',
      kind: 'bullets',
      title: 'Extra-Curricular Activities',
      slot: 'right',
      text: '',
      entries: [],
      skills: [],
      bullets: [
        'Position or Role, Club or Organization',
        'Volunteer Work, Event, or Community Role',
      ].join('\n'),
    },
  ],
};

export function createEmptyEntry(id: string): ResumeEntry {
  return {
    id,
    title: '',
    date: '',
    subtitle: '',
    meta: '',
    bullets: '',
  };
}

export function createEmptySkillRow(id: string): SkillRow {
  return { id, label: '', value: '' };
}

export function createSectionPreset(
  kind: SectionKind,
  title: string,
  slot: SectionSlot,
  id: string
): ResumeSection {
  return {
    id,
    kind,
    title,
    slot,
    text: kind === 'paragraph' ? 'Write a concise summary or objective here.' : '',
    entries:
      kind === 'entries'
        ? [
            {
              id: `${id}-e1`,
              title: 'Role, Degree, or Project Name',
              date: 'Year - Present',
              subtitle: 'Organization or Institution',
              meta: 'Location or Score',
              bullets: 'Add a key accomplishment or responsibility.\nAdd a second measurable result.',
            },
          ]
        : [],
    skills:
      kind === 'skills'
        ? [{ id: `${id}-s1`, label: 'Category', value: 'Skill 1, Skill 2, Skill 3' }]
        : [],
    bullets: kind === 'bullets' ? 'First item or achievement\nSecond item or achievement' : '',
  };
}

export function safeWinAnsi(str: string): string {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, '--')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\t/g, '  ')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export function parseBulletsText(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim().replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);
}

export function isSectionVisible(section: ResumeSection): boolean {
  if (section.title.trim()) return true;
  if (section.kind === 'paragraph') return Boolean(section.text.trim());
  if (section.kind === 'bullets') return parseBulletsText(section.bullets).length > 0;
  if (section.kind === 'skills') {
    return section.skills.some((r) => r.label.trim() || r.value.trim());
  }
  return section.entries.some(
    (e) => e.title.trim() || e.date.trim() || e.subtitle.trim() || e.meta.trim() || e.bullets.trim()
  );
}

export interface GroupedResumeSections {
  fullTop: ResumeSection[];
  left: ResumeSection[];
  right: ResumeSection[];
  fullBottom: ResumeSection[];
}

export function groupResumeSections(
  sections: ResumeSection[],
  layoutMode: LayoutMode
): GroupedResumeSections {
  const visible = sections.filter(isSectionVisible);
  if (layoutMode === 'single') {
    return { fullTop: visible, left: [], right: [], fullBottom: [] };
  }
  const fullTop: ResumeSection[] = [];
  const left: ResumeSection[] = [];
  const right: ResumeSection[] = [];
  const fullBottom: ResumeSection[] = [];
  let seenTwoCol = false;
  for (const s of visible) {
    if (s.slot === 'left') {
      seenTwoCol = true;
      left.push(s);
    } else if (s.slot === 'right') {
      seenTwoCol = true;
      right.push(s);
    } else if (!seenTwoCol) {
      fullTop.push(s);
    } else {
      fullBottom.push(s);
    }
  }
  return { fullTop, left, right, fullBottom };
}

export function buildResumeFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'resume'}-resume.pdf`;
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  measure: (candidate: string) => number
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Guard against a single unbreakable token wider than the column
      if (measure(word) > maxWidth && word.length > 1) {
        let part = '';
        for (const ch of word) {
          if (part && measure(part + ch) > maxWidth) {
            lines.push(part);
            part = ch;
          } else {
            part += ch;
          }
        }
        current = part;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function formatSectionCount(section: ResumeSection): string {
  if (section.kind === 'paragraph') {
    const words = section.text.trim().split(/\s+/).filter(Boolean).length;
    return `${words} ${words === 1 ? 'word' : 'words'}`;
  }
  if (section.kind === 'entries') {
    const n = section.entries.length;
    return `${n} ${n === 1 ? 'entry' : 'entries'}`;
  }
  if (section.kind === 'skills') {
    const n = section.skills.length;
    return `${n} ${n === 1 ? 'row' : 'rows'}`;
  }
  const n = parseBulletsText(section.bullets).length;
  return `${n} ${n === 1 ? 'bullet' : 'bullets'}`;
}

export async function generateResumePdfBytes(data: ResumeData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);

  const pageW = 595.28; // A4
  const pageH = 841.89;
  const m = RESUME_METRICS[data.density];
  const fullW = pageW - m.marginX * 2;
  const colGap = 18;
  const leftW = Math.round((fullW - colGap) * 0.61);
  const rightW = fullW - colGap - leftW;
  const leftX = m.marginX;
  const rightX = m.marginX + leftW + colGap;

  const black = rgb(0, 0, 0);

  let page: PDFPage = doc.addPage([pageW, pageH]);
  let cursorY = pageH - m.marginTop;

  const startNewPage = () => {
    page = doc.addPage([pageW, pageH]);
    cursorY = pageH - m.marginTop;
  };

  const ensureSpace = (needed: number, allowPageBreak: boolean, yRef: { y: number }) => {
    if (allowPageBreak && yRef.y - needed < m.marginBottom) {
      startNewPage();
      yRef.y = cursorY;
    }
  };

  const drawBulletLines = (
    items: string[],
    xBase: number,
    maxW: number,
    yRef: { y: number },
    allowPageBreak: boolean
  ) => {
    const textX = xBase + m.bulletIndent + m.bulletTextOffset;
    const availW = Math.max(40, maxW - m.bulletIndent - m.bulletTextOffset);
    for (let i = 0; i < items.length; i++) {
      const clean = safeWinAnsi(items[i]);
      const lines = wrapTextLines(clean, availW, (c) => regular.widthOfTextAtSize(c, m.bodySize));
      for (let li = 0; li < lines.length; li++) {
        ensureSpace(m.lineHeight, allowPageBreak, yRef);
        if (li === 0) {
          page.drawCircle({
            x: xBase + m.bulletIndent,
            y: yRef.y + m.bodySize * 0.3,
            size: m.bulletRadius,
            color: black,
          });
        }
        page.drawText(lines[li], {
          x: textX,
          y: yRef.y,
          size: m.bodySize,
          font: regular,
          color: black,
        });
        yRef.y -= m.lineHeight;
      }
      if (i < items.length - 1) {
        yRef.y -= m.bulletGap;
      }
    }
  };

  const drawSplitRow = (
    leftText: string,
    rightText: string,
    leftFont: PDFFont,
    rightFont: PDFFont,
    fontSize: number,
    xBase: number,
    maxW: number,
    yRef: { y: number },
    allowPageBreak: boolean
  ) => {
    const lClean = safeWinAnsi(leftText.trim());
    const rClean = safeWinAnsi(rightText.trim());
    if (!lClean && !rClean) return;

    const rightWText = rClean ? rightFont.widthOfTextAtSize(rClean, fontSize) : 0;
    const gap = rClean && lClean ? 8 : 0;
    const leftAvailW = Math.max(40, maxW - rightWText - gap);
    const leftLines = lClean
      ? wrapTextLines(lClean, leftAvailW, (c) => leftFont.widthOfTextAtSize(c, fontSize))
      : [''];

    for (let i = 0; i < leftLines.length; i++) {
      ensureSpace(m.lineHeight, allowPageBreak, yRef);
      if (leftLines[i]) {
        page.drawText(leftLines[i], {
          x: xBase,
          y: yRef.y,
          size: fontSize,
          font: leftFont,
          color: black,
        });
      }
      if (i === 0 && rClean) {
        page.drawText(rClean, {
          x: xBase + maxW - rightWText,
          y: yRef.y,
          size: fontSize,
          font: rightFont,
          color: black,
        });
      }
      yRef.y -= m.lineHeight;
    }
  };

  const drawSectionAt = (
    sec: ResumeSection,
    xBase: number,
    maxW: number,
    startY: number,
    allowPageBreak: boolean
  ): number => {
    const yRef = { y: startY - m.sectionGapTop };
    const heading = safeWinAnsi(sec.title.trim()).toUpperCase();

    ensureSpace(m.headingSize + m.ruleGapBelow + m.lineHeight, allowPageBreak, yRef);

    if (heading) {
      page.drawText(heading, {
        x: xBase,
        y: yRef.y,
        size: m.headingSize,
        font: bold,
        color: black,
      });
      yRef.y -= 3.2;
      page.drawLine({
        start: { x: xBase, y: yRef.y },
        end: { x: xBase + maxW, y: yRef.y },
        thickness: 0.65,
        color: black,
      });
      yRef.y -= m.ruleGapBelow;
    }

    if (sec.kind === 'paragraph') {
      const paragraphs = sec.text.replace(/\r\n/g, '\n').split('\n');
      for (const p of paragraphs) {
        const clean = safeWinAnsi(p).trim();
        if (!clean) {
          yRef.y -= m.bodySize * 0.45;
          continue;
        }
        const lines = wrapTextLines(clean, maxW, (c) => regular.widthOfTextAtSize(c, m.bodySize));
        for (const line of lines) {
          ensureSpace(m.lineHeight, allowPageBreak, yRef);
          page.drawText(line, { x: xBase, y: yRef.y, size: m.bodySize, font: regular, color: black });
          yRef.y -= m.lineHeight;
        }
      }
    } else if (sec.kind === 'bullets') {
      const items = parseBulletsText(sec.bullets);
      if (items.length > 0) drawBulletLines(items, xBase, maxW, yRef, allowPageBreak);
    } else if (sec.kind === 'skills') {
      const rows = sec.skills.filter((r) => r.label.trim() || r.value.trim());
      if (rows.length > 0 && maxW < 280) {
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const lbl = safeWinAnsi(row.label.trim());
          const val = safeWinAnsi(row.value.trim());
          const prefix = lbl ? `${lbl}: ` : '';
          const full = `${prefix}${val}`;
          const boldExtra = prefix
            ? Math.max(0, bold.widthOfTextAtSize(prefix, m.bodySize) - regular.widthOfTextAtSize(prefix, m.bodySize))
            : 0;
          const lines = wrapTextLines(full, Math.max(40, maxW - boldExtra), (c) =>
            regular.widthOfTextAtSize(c, m.bodySize)
          );
          for (let li = 0; li < lines.length; li++) {
            ensureSpace(m.lineHeight, allowPageBreak, yRef);
            if (li === 0 && prefix && lines[0].startsWith(prefix)) {
              const pW = bold.widthOfTextAtSize(prefix, m.bodySize);
              page.drawText(prefix, { x: xBase, y: yRef.y, size: m.bodySize, font: bold, color: black });
              page.drawText(lines[0].slice(prefix.length), {
                x: xBase + pW,
                y: yRef.y,
                size: m.bodySize,
                font: regular,
                color: black,
              });
            } else {
              page.drawText(lines[li], { x: xBase, y: yRef.y, size: m.bodySize, font: regular, color: black });
            }
            yRef.y -= m.lineHeight;
          }
          if (i < rows.length - 1) yRef.y -= m.skillGap;
        }
      } else if (rows.length > 0) {
        const maxLabelW = rows.reduce((mx, r) => {
          const w = bold.widthOfTextAtSize(safeWinAnsi(r.label.trim()), m.bodySize);
          return Math.max(mx, w);
        }, 0);
        const cap = maxW < 280 ? Math.min(m.skillMaxColW, maxW * 0.42) : m.skillMaxColW;
        const labelColW = Math.max(Math.min(m.skillMinColW, cap), Math.min(cap, maxLabelW + 18));
        const valX = xBase + labelColW;
        const valMaxW = Math.max(40, maxW - labelColW);

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const lbl = safeWinAnsi(row.label.trim());
          const valLines = wrapTextLines(
            safeWinAnsi(row.value.trim()),
            valMaxW,
            (c) => regular.widthOfTextAtSize(c, m.bodySize)
          );
          const count = Math.max(1, valLines.length);
          for (let li = 0; li < count; li++) {
            ensureSpace(m.lineHeight, allowPageBreak, yRef);
            if (li === 0 && lbl) {
              const lblLines = wrapTextLines(lbl, labelColW - 8, (c) => bold.widthOfTextAtSize(c, m.bodySize));
              page.drawText(lblLines[0] ?? lbl, {
                x: xBase,
                y: yRef.y,
                size: m.bodySize,
                font: bold,
                color: black,
              });
            }
            if (valLines[li]) {
              page.drawText(valLines[li], {
                x: valX,
                y: yRef.y,
                size: m.bodySize,
                font: regular,
                color: black,
              });
            }
            yRef.y -= m.lineHeight;
          }
          if (i < rows.length - 1) {
            yRef.y -= m.skillGap;
          }
        }
      }
    } else if (sec.kind === 'entries') {
      const entries = sec.entries.filter(
        (e) => e.title.trim() || e.date.trim() || e.subtitle.trim() || e.meta.trim() || e.bullets.trim()
      );
      for (let ei = 0; ei < entries.length; ei++) {
        const entry = entries[ei];
        ensureSpace(m.lineHeight * 1.5, allowPageBreak, yRef);

        if (entry.title.trim() || entry.date.trim()) {
          drawSplitRow(entry.title, entry.date, bold, regular, m.bodySize, xBase, maxW, yRef, allowPageBreak);
        }
        if (entry.subtitle.trim() || entry.meta.trim()) {
          drawSplitRow(entry.subtitle, entry.meta, regular, italic, m.bodySize, xBase, maxW, yRef, allowPageBreak);
        }

        const items = parseBulletsText(entry.bullets);
        if (items.length > 0) {
          yRef.y -= 2.2;
          drawBulletLines(items, xBase, maxW, yRef, allowPageBreak);
        }

        if (ei < entries.length - 1) {
          yRef.y -= m.entryGap;
        }
      }
    }

    return yRef.y;
  };

  // Centered monochrome academic header (exact reference match)
  const displayName = safeWinAnsi(data.header.name.trim() || 'Your Name').toUpperCase();
  const nameW = bold.widthOfTextAtSize(displayName, m.nameSize);
  page.drawText(displayName, {
    x: (pageW - nameW) / 2,
    y: cursorY - m.nameSize * 0.72,
    size: m.nameSize,
    font: bold,
    color: black,
  });
  cursorY -= m.nameSize * 0.72 + 12.5;

  for (const rawLine of [data.header.contactLine1, data.header.contactLine2]) {
    const clean = safeWinAnsi(rawLine.trim());
    if (!clean) continue;
    const wrapped = wrapTextLines(clean, fullW, (c) => regular.widthOfTextAtSize(c, m.contactSize));
    for (const line of wrapped) {
      const lw = regular.widthOfTextAtSize(line, m.contactSize);
      page.drawText(line, {
        x: (pageW - lw) / 2,
        y: cursorY,
        size: m.contactSize,
        font: regular,
        color: black,
      });
      cursorY -= m.contactGap;
    }
  }

  // Slight extra breathing room before first heading rule
  cursorY -= 1;

  const grouped = groupResumeSections(data.sections, data.layoutMode);

  if (data.layoutMode === 'single') {
    for (const sec of grouped.fullTop) {
      cursorY = drawSectionAt(sec, m.marginX, fullW, cursorY, true);
    }
  } else {
    for (const sec of grouped.fullTop) {
      cursorY = drawSectionAt(sec, m.marginX, fullW, cursorY, true);
    }

    if (grouped.left.length > 0 || grouped.right.length > 0) {
      const bandTopY = cursorY;
      let leftY = bandTopY;
      let rightY = bandTopY;

      for (const sec of grouped.left) {
        leftY = drawSectionAt(sec, leftX, leftW, leftY, false);
      }
      for (const sec of grouped.right) {
        rightY = drawSectionAt(sec, rightX, rightW, rightY, false);
      }

      if (grouped.left.length > 0 && grouped.right.length > 0) {
        const bottomY = Math.max(m.marginBottom, Math.min(leftY, rightY));
        const dividerX = m.marginX + leftW + colGap / 2;
        page.drawLine({
          start: { x: dividerX, y: bandTopY - m.sectionGapTop },
          end: { x: dividerX, y: bottomY + 4 },
          thickness: 0.45,
          color: rgb(0.55, 0.55, 0.55),
        });
      }

      cursorY = Math.min(leftY, rightY) - 2;
    }

    for (const sec of grouped.fullBottom) {
      cursorY = drawSectionAt(sec, m.marginX, fullW, cursorY, true);
    }
  }

  return doc.save();
}
