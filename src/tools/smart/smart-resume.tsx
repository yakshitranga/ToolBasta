import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Columns2,
  Download,
  GripVertical,
  Plus,
  Printer,
  RotateCcw,
  Rows3,
  Trash2,
} from 'lucide-react';
import { NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob } from '../../utils/fileHelpers';
import {
  buildResumeFilename,
  createEmptyEntry,
  createEmptySkillRow,
  createSectionPreset,
  DEFAULT_RESUME_DATA,
  formatSectionCount,
  generateResumePdfBytes,
  groupResumeSections,
  LayoutMode,
  parseBulletsText,
  ResumeData,
  ResumeDensity,
  ResumeEntry,
  ResumeSection,
  SectionKind,
  SectionSlot,
  SkillRow,
} from '../../utils/resumeLayout';

const SECTION_KIND_LABELS: Record<SectionKind, string> = {
  entries: 'Entries',
  paragraph: 'Paragraph',
  skills: 'Skills grid',
  bullets: 'Bullet list',
};

const QUICK_PRESETS: Array<{ label: string; title: string; kind: SectionKind; slot: SectionSlot }> = [
  { label: 'Experience', title: 'Experience', kind: 'entries', slot: 'left' },
  { label: 'Education', title: 'Education', kind: 'entries', slot: 'full' },
  { label: 'Projects', title: 'Projects', kind: 'entries', slot: 'left' },
  { label: 'Skills', title: 'Skills', kind: 'skills', slot: 'right' },
  { label: 'Certifications', title: 'Certifications', kind: 'bullets', slot: 'right' },
  { label: 'Achievements', title: 'Achievements', kind: 'bullets', slot: 'right' },
  { label: 'Languages', title: 'Languages', kind: 'paragraph', slot: 'right' },
];

let uidSeq = 100;
const nextUid = (prefix = 'id') => `${prefix}-${++uidSeq}`;

function cloneDefaultResume(): ResumeData {
  return {
    header: { ...DEFAULT_RESUME_DATA.header },
    layoutMode: DEFAULT_RESUME_DATA.layoutMode,
    density: DEFAULT_RESUME_DATA.density,
    sections: DEFAULT_RESUME_DATA.sections.map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({ ...e })),
      skills: s.skills.map((r) => ({ ...r })),
    })),
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintHtml(data: ResumeData): string {
  const grouped = groupResumeSections(data.sections, data.layoutMode);
  const compact = data.density === 'compact';

  const renderSection = (sec: ResumeSection): string => {
    const heading = sec.title.trim()
      ? `<h2>${escapeHtml(sec.title.trim().toUpperCase())}</h2>`
      : '';
    let body = '';
    if (sec.kind === 'paragraph') {
      const paras = sec.text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((p) => p.trim())
        .filter(Boolean);
      body = paras.map((p) => `<p class="para">${escapeHtml(p)}</p>`).join('');
    } else if (sec.kind === 'bullets') {
      const items = parseBulletsText(sec.bullets);
      if (items.length > 0) {
        body = `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;
      }
    } else if (sec.kind === 'skills') {
      const rows = sec.skills.filter((r) => r.label.trim() || r.value.trim());
      if (rows.length > 0) {
        body = `<table class="skills">${rows
          .map(
            (r) =>
              `<tr><td class="sk-lbl">${escapeHtml(r.label.trim())}</td><td class="sk-val">${escapeHtml(
                r.value.trim()
              )}</td></tr>`
          )
          .join('')}</table>`;
      }
    } else {
      const entries = sec.entries.filter(
        (e) => e.title.trim() || e.date.trim() || e.subtitle.trim() || e.meta.trim() || e.bullets.trim()
      );
      body = entries
        .map((e) => {
          const items = parseBulletsText(e.bullets);
          const row1 =
            e.title.trim() || e.date.trim()
              ? `<div class="row"><span class="e-title">${escapeHtml(e.title.trim())}</span><span class="e-date">${escapeHtml(e.date.trim())}</span></div>`
              : '';
          const row2 =
            e.subtitle.trim() || e.meta.trim()
              ? `<div class="row"><span class="e-sub">${escapeHtml(e.subtitle.trim())}</span><span class="e-meta">${escapeHtml(e.meta.trim())}</span></div>`
              : '';
          const list = items.length > 0 ? `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>` : '';
          return `<div class="entry">${row1}${row2}${list}</div>`;
        })
        .join('');
    }
    return `<section>${heading}${body}</section>`;
  };

  const mainHtml =
    data.layoutMode === 'single'
      ? grouped.fullTop.map(renderSection).join('')
      : `${grouped.fullTop.map(renderSection).join('')}
         ${
           grouped.left.length > 0 || grouped.right.length > 0
             ? `<div class="two-col">
                  <div class="col-left">${grouped.left.map(renderSection).join('')}</div>
                  <div class="col-right">${grouped.right.map(renderSection).join('')}</div>
                </div>`
             : ''
         }
         ${grouped.fullBottom.map(renderSection).join('')}`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(data.header.name.trim() || 'Resume')}</title>
<style>
  @page { size: A4; margin: ${compact ? '10mm 10mm 9mm' : '11.5mm 12mm 10mm'}; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #000;
    font-family: "Latin Modern Roman", "CMU Serif", "Liberation Serif", "Nimbus Roman", "Times New Roman", Times, Georgia, serif;
    font-size: ${compact ? '9.2pt' : '9.7pt'};
    line-height: ${compact ? '1.28' : '1.34'};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  header { text-align: center; margin-bottom: ${compact ? '8pt' : '10pt'}; }
  h1 {
    margin: 0 0 2.5pt;
    font-size: ${compact ? '15.5pt' : '16.5pt'};
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    line-height: 1.15;
  }
  .contact { font-size: ${compact ? '8.9pt' : '9.3pt'}; line-height: 1.32; }
  section { margin-top: ${compact ? '8.5pt' : '10.5pt'}; break-inside: avoid-page; }
  h2 {
    margin: 0 0 3.5pt;
    font-size: ${compact ? '9.8pt' : '10.4pt'};
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    border-bottom: 0.75pt solid #000;
    padding-bottom: 1.5pt;
  }
  .para { margin: 0; }
  .entry { margin-bottom: ${compact ? '5.5pt' : '6.8pt'}; break-inside: avoid; }
  .entry:last-child { margin-bottom: 0; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 10pt; }
  .e-title { font-weight: 700; }
  .e-date { white-space: nowrap; flex-shrink: 0; }
  .e-sub { font-weight: 400; }
  .e-meta { font-style: italic; white-space: nowrap; flex-shrink: 0; }
  ul { margin: 1.5pt 0 0; padding-left: 15pt; list-style-type: disc; }
  li { margin: ${compact ? '1.3pt 0' : '1.8pt 0'}; }
  table.skills { width: 100%; border-collapse: collapse; }
  table.skills td { padding: ${compact ? '0.8pt 0' : '1.2pt 0'}; vertical-align: top; }
  td.sk-lbl { font-weight: 700; width: 28%; padding-right: 10pt; white-space: nowrap; }
  .two-col { display: grid; grid-template-columns: 1.56fr 1fr; gap: 14pt; align-items: start; }
  .col-right { border-left: 0.5pt solid #888; padding-left: 12pt; }
  .col-right table.skills, .col-right table.skills tbody, .col-right table.skills tr, .col-right table.skills td { display: block; width: auto; }
  .col-right table.skills td { display: inline; padding: 0; white-space: normal; }
  .col-right table.skills td.sk-lbl::after { content: ": "; }
  .col-right table.skills tr { margin-bottom: ${compact ? '2pt' : '2.5pt'}; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(data.header.name.trim() || 'Your Name')}</h1>
    ${data.header.contactLine1.trim() ? `<div class="contact">${escapeHtml(data.header.contactLine1.trim())}</div>` : ''}
    ${data.header.contactLine2.trim() ? `<div class="contact">${escapeHtml(data.header.contactLine2.trim())}</div>` : ''}
  </header>
  ${mainHtml}
</body>
</html>`;
}

export default function SmartResume() {
  const [data, setData] = useState<ResumeData>(cloneDefaultResume);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [downloading, setDownloading] = useState(false);
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  const grouped = useMemo(
    () => groupResumeSections(data.sections, data.layoutMode),
    [data.sections, data.layoutMode]
  );

  const hasVisibleContent =
    grouped.fullTop.length > 0 ||
    grouped.left.length > 0 ||
    grouped.right.length > 0 ||
    grouped.fullBottom.length > 0;

  const updateHeader = (patch: Partial<ResumeData['header']>) => {
    setData((prev) => ({ ...prev, header: { ...prev.header, ...patch } }));
    setDone('');
  };

  const updateSection = (id: string, patch: Partial<ResumeSection>) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    setDone('');
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const setAllExpanded = (expanded: boolean) => {
    const next: Record<string, boolean> = {};
    if (expanded) {
      for (const s of data.sections) next[s.id] = true;
    }
    setExpandedIds(next);
  };

  const moveSection = (from: number, to: number) => {
    if (to < 0 || to >= data.sections.length || from === to) return;
    setData((prev) => {
      const next = [...prev.sections];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...prev, sections: next };
    });
    setDone('');
  };

  const removeSection = (id: string) => {
    setData((prev) => ({ ...prev, sections: prev.sections.filter((s) => s.id !== id) }));
    setDone('');
  };

  const addSection = (kind: SectionKind, title: string, slot?: SectionSlot) => {
    const id = nextUid('sec');
    const resolvedSlot = slot ?? (data.layoutMode === 'two-column' ? 'left' : 'full');
    const created = createSectionPreset(kind, title, resolvedSlot, id);
    setData((prev) => ({ ...prev, sections: [...prev.sections, created] }));
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
    setDone('');
  };

  const updateEntry = (secId: string, entryId: string, patch: Partial<ResumeEntry>) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId
          ? { ...s, entries: s.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e)) }
          : s
      ),
    }));
    setDone('');
  };

  const addEntry = (secId: string) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId ? { ...s, entries: [...s.entries, createEmptyEntry(nextUid('ent'))] } : s
      ),
    }));
    setDone('');
  };

  const moveEntry = (secId: string, from: number, to: number) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => {
        if (s.id !== secId || to < 0 || to >= s.entries.length) return s;
        const next = [...s.entries];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return { ...s, entries: next };
      }),
    }));
    setDone('');
  };

  const removeEntry = (secId: string, entryId: string) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId ? { ...s, entries: s.entries.filter((e) => e.id !== entryId) } : s
      ),
    }));
    setDone('');
  };

  const updateSkill = (secId: string, skillId: string, patch: Partial<SkillRow>) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId
          ? { ...s, skills: s.skills.map((r) => (r.id === skillId ? { ...r, ...patch } : r)) }
          : s
      ),
    }));
    setDone('');
  };

  const addSkill = (secId: string) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId ? { ...s, skills: [...s.skills, createEmptySkillRow(nextUid('sk'))] } : s
      ),
    }));
    setDone('');
  };

  const removeSkill = (secId: string, skillId: string) => {
    setData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId ? { ...s, skills: s.skills.filter((r) => r.id !== skillId) } : s
      ),
    }));
    setDone('');
  };

  const handleReset = () => {
    setData(cloneDefaultResume());
    setExpandedIds({});
    setError('');
    setDone('');
  };

  const handleDownloadPdf = async () => {
    setError('');
    setDone('');
    setDownloading(true);
    try {
      const bytes = await generateResumePdfBytes(data);
      const filename = buildResumeFilename(data.header.name);
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), filename);
      setDone(`Downloaded ${filename}`);
    } catch {
      setError('Could not generate the resume PDF. Please check your text and try again.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintPdf = () => {
    setError('');
    try {
      const iframe = printFrameRef.current;
      if (!iframe) throw new Error('Print frame unavailable.');
      iframe.srcdoc = buildPrintHtml(data);
      iframe.onload = () => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      };
    } catch {
      setError('Could not open the print dialog. Use Download Resume PDF instead.');
    }
  };

  const anyExpanded = data.sections.some((s) => expandedIds[s.id]);

  return (
    <ToolLayout
      title="Resume Builder"
      summary="Classic monochrome academic A4 resume with centered header, crisp rules, right-aligned dates, and full section control."
    >
      <StepSection step={1} title="Header & layout">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm font-bold sm:col-span-2">
            Full name
            <input
              value={data.header.name}
              onChange={(e) => updateHeader({ name: e.target.value })}
              placeholder="Your full name"
              className="sketch-input sketch-input-sm mt-1 text-base"
            />
          </label>
          <label className="block text-sm font-bold">
            Contact line 1 (phone | city)
            <input
              value={data.header.contactLine1}
              onChange={(e) => updateHeader({ contactLine1: e.target.value })}
              placeholder="+91-00000-00000 | City, Country"
              className="sketch-input sketch-input-sm mt-1 text-sm"
            />
          </label>
          <label className="block text-sm font-bold">
            Contact line 2 (email | links)
            <input
              value={data.header.contactLine2}
              onChange={(e) => updateHeader({ contactLine2: e.target.value })}
              placeholder="you@example.com | linkedin.com/in/you | github.com/you"
              className="sketch-input sketch-input-sm mt-1 text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-[var(--tb-border)]/20">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[var(--tb-ink-muted)]">Layout:</span>
            {([
              { id: 'single', label: 'Classic 1-column', Icon: Rows3 },
              { id: 'two-column', label: '2 columns', Icon: Columns2 },
            ] as Array<{ id: LayoutMode; label: string; Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }>).map(
              ({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setData((prev) => ({ ...prev, layoutMode: id }))}
                  className={`sketch-btn sketch-btn-sm ${data.layoutMode === id ? 'sketch-btn-primary' : ''}`}
                >
                  <Icon className="w-4 h-4" aria-hidden={true} />
                  {label}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[var(--tb-ink-muted)]">Spacing:</span>
            {([
              { id: 'compact', label: 'Compact' },
              { id: 'normal', label: 'Standard' },
            ] as Array<{ id: ResumeDensity; label: string }>).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setData((prev) => ({ ...prev, density: id }))}
                className={`sketch-btn sketch-btn-sm ${data.density === id ? 'sketch-btn-primary' : ''}`}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleReset}
              className="sketch-btn sketch-btn-sm"
              title="Reset resume back to the clean template"
            >
              <RotateCcw className="w-4 h-4" aria-hidden={true} />
              Reset template
            </button>
          </div>
        </div>
      </StepSection>

      <StepSection step={2} title="Sections (click to edit, drag or use arrows to reorder)">
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="m-0 text-sm text-[var(--tb-ink-muted)] min-w-0">
            {data.sections.length} sections — reorder freely or add custom ones below.
          </p>
          <button
            type="button"
            onClick={() => setAllExpanded(!anyExpanded)}
            className="sketch-btn sketch-btn-sm shrink-0"
          >
            {anyExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        </div>

        <div className="space-y-2">
          {data.sections.map((sec, idx) => {
            const isOpen = Boolean(expandedIds[sec.id]);
            return (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== idx) moveSection(dragIndex, idx);
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`rounded-xl border-2 bg-[var(--tb-paper-soft)] transition-all ${
                  dragOverIndex === idx && dragIndex !== idx
                    ? 'border-[var(--tb-accent)] ring-2 ring-[var(--tb-accent)]/30'
                    : 'border-[var(--tb-border)]'
                } ${dragIndex === idx ? 'opacity-60' : ''}`}
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2">
                  <span
                    className="cursor-grab active:cursor-grabbing text-[var(--tb-ink-muted)] p-0.5 shrink-0"
                    title="Drag to reorder"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleExpand(sec.id)}
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Edit'} ${sec.title || 'section'}`}
                    className="sketch-btn sketch-btn-icon-sm shrink-0"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  <input
                    value={sec.title}
                    onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                    placeholder="Section heading"
                    aria-label={`Heading for section ${idx + 1}`}
                    className="sketch-input sketch-input-sm font-bold flex-1 min-w-[140px]"
                  />

                  <select
                    value={sec.kind}
                    onChange={(e) => updateSection(sec.id, { kind: e.target.value as SectionKind })}
                    aria-label={`Type for ${sec.title || 'section'}`}
                    className="sketch-input sketch-input-sm sketch-select-inline text-xs font-bold"
                  >
                    {(Object.keys(SECTION_KIND_LABELS) as SectionKind[]).map((k) => (
                      <option key={k} value={k}>
                        {SECTION_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>

                  <span className="text-xs font-bold text-[var(--tb-ink-muted)] tabular-nums px-1 hidden lg:inline whitespace-nowrap shrink-0">
                    {formatSectionCount(sec)}
                  </span>

                  {data.layoutMode === 'two-column' && (
                    <div
                      className="flex items-center gap-1 shrink-0"
                      role="group"
                      aria-label={`Column for ${sec.title || 'section'}`}
                    >
                      {(['full', 'left', 'right'] as SectionSlot[]).map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => updateSection(sec.id, { slot })}
                          className={`px-2 py-1 text-xs font-bold rounded-lg border-2 border-[var(--tb-border)] cursor-pointer transition-colors ${
                            sec.slot === slot
                              ? 'bg-[var(--tb-accent)] text-[var(--tb-accent-ink)]'
                              : 'bg-[var(--tb-paper-card)] text-[var(--tb-ink)] hover:bg-[var(--tb-paper-soft)]'
                          }`}
                        >
                          {slot === 'full' ? 'Full' : slot === 'left' ? 'Left' : 'Right'}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveSection(idx, idx - 1)}
                      disabled={idx === 0}
                      aria-label={`Move ${sec.title || 'section'} up`}
                      title="Move up"
                      className="sketch-btn sketch-btn-icon-sm"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(idx, idx + 1)}
                      disabled={idx === data.sections.length - 1}
                      aria-label={`Move ${sec.title || 'section'} down`}
                      title="Move down"
                      className="sketch-btn sketch-btn-icon-sm"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(sec.id)}
                      disabled={data.sections.length <= 1}
                      aria-label={`Remove ${sec.title || 'section'}`}
                      title="Remove section"
                      className="sketch-btn sketch-btn-icon-sm text-[var(--tb-danger)]"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-3 pb-3 pt-1 border-t border-[var(--tb-border)]/20 space-y-2.5">
                    {sec.kind === 'paragraph' && (
                      <textarea
                        rows={3}
                        value={sec.text}
                        onChange={(e) => updateSection(sec.id, { text: e.target.value })}
                        placeholder="Write a concise objective or summary paragraph..."
                        aria-label={`Text for ${sec.title || 'section'}`}
                        className="sketch-input sketch-input-sm leading-snug"
                      />
                    )}

                    {sec.kind === 'bullets' && (
                      <div className="space-y-1">
                        <textarea
                          rows={4}
                          value={sec.bullets}
                          onChange={(e) => updateSection(sec.id, { bullets: e.target.value })}
                          placeholder="One bullet item per line..."
                          aria-label={`Bullets for ${sec.title || 'section'}`}
                          className="sketch-input sketch-input-sm leading-snug"
                        />
                        <p className="m-0 text-xs text-[var(--tb-ink-muted)]">
                          Put each bullet point on its own line.
                        </p>
                      </div>
                    )}

                    {sec.kind === 'skills' && (
                      <div className="space-y-2">
                        {sec.skills.map((row) => (
                          <div key={row.id} className="grid sm:grid-cols-[200px_1fr_auto] items-center gap-2">
                            <input
                              value={row.label}
                              onChange={(e) => updateSkill(sec.id, row.id, { label: e.target.value })}
                              placeholder="Category (bold)"
                              aria-label="Skill category label"
                              className="sketch-input sketch-input-sm font-bold"
                            />
                            <input
                              value={row.value}
                              onChange={(e) => updateSkill(sec.id, row.id, { value: e.target.value })}
                              placeholder="Skill 1, Skill 2, Skill 3..."
                              aria-label="Skills list"
                              className="sketch-input sketch-input-sm"
                            />
                            <button
                              type="button"
                              onClick={() => removeSkill(sec.id, row.id)}
                              aria-label={`Remove ${row.label || 'skill row'}`}
                              className="sketch-btn sketch-btn-icon-sm text-[var(--tb-danger)] justify-self-end"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addSkill(sec.id)}
                          className="sketch-btn sketch-btn-sm"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Add skill row
                        </button>
                      </div>
                    )}

                    {sec.kind === 'entries' && (
                      <div className="space-y-2.5">
                        {sec.entries.map((entry, eIdx) => (
                          <div
                            key={entry.id}
                            className="rounded-lg border border-[var(--tb-border)]/60 bg-[var(--tb-paper-card)] p-2.5 space-y-2"
                          >
                            <div className="grid sm:grid-cols-[1fr_180px] gap-2">
                              <input
                                value={entry.title}
                                onChange={(e) => updateEntry(sec.id, entry.id, { title: e.target.value })}
                                placeholder="Title / Degree / Role (bold)"
                                aria-label={`Title for entry ${eIdx + 1} in ${sec.title || 'section'}`}
                                className="sketch-input sketch-input-sm font-bold"
                              />
                              <input
                                value={entry.date}
                                onChange={(e) => updateEntry(sec.id, entry.id, { date: e.target.value })}
                                placeholder="Date (right)"
                                aria-label={`Date for entry ${eIdx + 1} in ${sec.title || 'section'}`}
                                className="sketch-input sketch-input-sm"
                              />
                            </div>

                            <div className="grid sm:grid-cols-[1fr_180px] gap-2">
                              <input
                                value={entry.subtitle}
                                onChange={(e) => updateEntry(sec.id, entry.id, { subtitle: e.target.value })}
                                placeholder="School / Company (optional)"
                                aria-label={`Subtitle for entry ${eIdx + 1} in ${sec.title || 'section'}`}
                                className="sketch-input sketch-input-sm"
                              />
                              <input
                                value={entry.meta}
                                onChange={(e) => updateEntry(sec.id, entry.id, { meta: e.target.value })}
                                placeholder="CGPA / % / Remote (italic)"
                                aria-label={`Score or location for entry ${eIdx + 1} in ${sec.title || 'section'}`}
                                className="sketch-input sketch-input-sm italic"
                              />
                            </div>

                            <textarea
                              rows={2}
                              value={entry.bullets}
                              onChange={(e) => updateEntry(sec.id, entry.id, { bullets: e.target.value })}
                              placeholder="Bullet points (one per line, optional)"
                              aria-label={`Bullets for entry ${eIdx + 1} in ${sec.title || 'section'}`}
                              className="sketch-input sketch-input-sm leading-snug"
                            />

                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => moveEntry(sec.id, eIdx, eIdx - 1)}
                                disabled={eIdx === 0}
                                aria-label={`Move entry ${eIdx + 1} up`}
                                className="sketch-btn sketch-btn-icon-sm"
                              >
                                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveEntry(sec.id, eIdx, eIdx + 1)}
                                disabled={eIdx === sec.entries.length - 1}
                                aria-label={`Move entry ${eIdx + 1} down`}
                                className="sketch-btn sketch-btn-icon-sm"
                              >
                                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeEntry(sec.id, entry.id)}
                                aria-label={`Remove entry ${entry.title || eIdx + 1}`}
                                className="sketch-btn sketch-btn-sm text-[var(--tb-danger)]"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addEntry(sec.id)}
                          className="sketch-btn sketch-btn-sm"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Add entry
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-[var(--tb-border)]/20">
          <button
            type="button"
            onClick={() => addSection('entries', 'New Section')}
            className="sketch-btn sketch-btn-sm sketch-btn-primary"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add section
          </button>
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => addSection(preset.kind, preset.title, preset.slot)}
              className="sketch-btn sketch-btn-sm"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      </StepSection>

      <StepSection step={3} title="Live A4 preview & download">
        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || !data.header.name.trim() || !hasVisibleContent}
            className="sketch-btn sketch-btn-primary"
          >
            <Download className="w-5 h-5" aria-hidden="true" />
            {downloading ? 'Creating PDF...' : 'Download Resume PDF'}
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={!data.header.name.trim() || !hasVisibleContent}
            className="sketch-btn"
          >
            <Printer className="w-5 h-5" aria-hidden="true" />
            Print / Save PDF
          </button>
        </div>

        {error && (
          <div className="mb-3">
            <NoticeBox tone="error">{error}</NoticeBox>
          </div>
        )}
        {done && (
          <div className="mb-3">
            <SuccessBanner message={done} />
          </div>
        )}

        {/* Exact classic monochrome A4 paper preview */}
        <div className="overflow-x-auto pb-2">
          <article
            aria-label="Resume live preview"
            data-testid="resume-preview-sheet"
            className={`tb-resume-sheet scroll-mt-24 mx-auto bg-white text-black border border-neutral-300 shadow-[0_6px_24px_rgba(0,0,0,0.12)] w-full max-w-[794px] ${
              data.density === 'compact' ? 'px-7 sm:px-9 py-7 sm:py-8 text-[12.2px] leading-[1.28]' : 'px-8 sm:px-11 py-8 sm:py-9 text-[12.8px] leading-[1.34]'
            }`}
          >
            <header className={`text-center ${data.density === 'compact' ? 'mb-3' : 'mb-4'}`}>
              <h3
                className={`m-0 font-bold uppercase tracking-[0.03em] text-black leading-tight ${
                  data.density === 'compact' ? 'text-[20.5px]' : 'text-[22px]'
                }`}
              >
                {data.header.name.trim() || 'Your Name'}
              </h3>
              {data.header.contactLine1.trim() && (
                <p className="m-0 mt-1 text-[11.6px] leading-[1.35] text-black">
                  {data.header.contactLine1}
                </p>
              )}
              {data.header.contactLine2.trim() && (
                <p className="m-0 text-[11.6px] leading-[1.35] text-black">
                  {data.header.contactLine2}
                </p>
              )}
            </header>

            {data.layoutMode === 'single' ? (
              <div className={data.density === 'compact' ? 'space-y-2.5' : 'space-y-3.5'}>
                {grouped.fullTop.map((sec) => (
                  <ClassicPreviewSection key={sec.id} section={sec} compact={data.density === 'compact'} />
                ))}
              </div>
            ) : (
              <div className={data.density === 'compact' ? 'space-y-2.5' : 'space-y-3.5'}>
                {grouped.fullTop.map((sec) => (
                  <ClassicPreviewSection key={sec.id} section={sec} compact={data.density === 'compact'} />
                ))}
                {(grouped.left.length > 0 || grouped.right.length > 0) && (
                  <div className="grid grid-cols-[1.56fr_1fr] gap-4 items-start">
                    <div className={data.density === 'compact' ? 'space-y-2.5' : 'space-y-3.5'}>
                      {grouped.left.map((sec) => (
                        <ClassicPreviewSection key={sec.id} section={sec} compact={data.density === 'compact'} />
                      ))}
                    </div>
                    <div
                      className={`border-l border-neutral-400 pl-3.5 ${
                        data.density === 'compact' ? 'space-y-2.5' : 'space-y-3.5'
                      }`}
                    >
                      {grouped.right.map((sec) => (
                        <ClassicPreviewSection key={sec.id} section={sec} compact={data.density === 'compact'} narrow />
                      ))}
                    </div>
                  </div>
                )}
                {grouped.fullBottom.map((sec) => (
                  <ClassicPreviewSection key={sec.id} section={sec} compact={data.density === 'compact'} />
                ))}
              </div>
            )}
          </article>
        </div>

        <iframe
          ref={printFrameRef}
          title="Resume print frame"
          className="hidden"
          aria-hidden="true"
        />
      </StepSection>
    </ToolLayout>
  );
}

function ClassicPreviewSection({
  section,
  compact,
  narrow = false,
}: {
  section: ResumeSection;
  compact: boolean;
  narrow?: boolean;
}) {
  const bullets = section.kind === 'bullets' ? parseBulletsText(section.bullets) : [];
  const skillRows =
    section.kind === 'skills'
      ? section.skills.filter((r) => r.label.trim() || r.value.trim())
      : [];
  const entries =
    section.kind === 'entries'
      ? section.entries.filter(
          (e) => e.title.trim() || e.date.trim() || e.subtitle.trim() || e.meta.trim() || e.bullets.trim()
        )
      : [];
  const paragraphs =
    section.kind === 'paragraph'
      ? section.text
          .replace(/\r\n/g, '\n')
          .split('\n')
          .map((p) => p.trim())
          .filter(Boolean)
      : [];

  return (
    <section>
      {section.title.trim() && (
        <div
          className={`font-bold uppercase tracking-[0.02em] text-black border-b border-black pb-[2px] ${
            compact ? 'text-[11.8px] mb-1.5' : 'text-[12.5px] mb-2'
          }`}
        >
          {section.title}
        </div>
      )}

      {section.kind === 'paragraph' && (
        <div className="space-y-1 text-black">
          {paragraphs.map((p, i) => (
            <p key={i} className="m-0">
              {p}
            </p>
          ))}
        </div>
      )}

      {section.kind === 'bullets' && bullets.length > 0 && (
        <ul className={`m-0 pl-5 list-disc text-black ${compact ? 'space-y-[2px]' : 'space-y-1'}`}>
          {bullets.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}

      {section.kind === 'skills' && skillRows.length > 0 && (
        narrow ? (
          <div className={`text-black ${compact ? 'space-y-1' : 'space-y-1.5'}`}>
            {skillRows.map((row) => (
              <div key={row.id}>
                {row.label.trim() && <span className="font-bold">{row.label}: </span>}
                <span>{row.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <table className="w-full border-collapse text-black">
            <tbody>
              {skillRows.map((row) => (
                <tr key={row.id}>
                  <td className={`font-bold align-top pr-3 whitespace-nowrap w-[178px] ${compact ? 'py-[1px]' : 'py-[2px]'}`}>
                    {row.label}
                  </td>
                  <td className={`align-top ${compact ? 'py-[1px]' : 'py-[2px]'}`}>{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}

      {section.kind === 'entries' && entries.length > 0 && (
        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
          {entries.map((entry) => {
            const items = parseBulletsText(entry.bullets);
            return (
              <div key={entry.id}>
                {(entry.title.trim() || entry.date.trim()) && (
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-bold text-black">{entry.title}</span>
                    {entry.date.trim() && (
                      <span className="whitespace-nowrap shrink-0 text-black">{entry.date}</span>
                    )}
                  </div>
                )}
                {(entry.subtitle.trim() || entry.meta.trim()) && (
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-black">{entry.subtitle}</span>
                    {entry.meta.trim() && (
                      <span className="italic whitespace-nowrap shrink-0 text-black">{entry.meta}</span>
                    )}
                  </div>
                )}
                {items.length > 0 && (
                  <ul className={`m-0 mt-0.5 pl-5 list-disc text-black ${compact ? 'space-y-[2px]' : 'space-y-1'}`}>
                    {items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
