import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, PencilProgress, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';
import { renderElementPagesToPdf } from '../../utils/htmlToPdfHelper';

function xlsxRgbToHex(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const clean = val.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{8}$/.test(clean)) return `#${clean.slice(2)}`;
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean}`;
  return null;
}

export default function ExcelToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const run = async () => {
    if (!file) return;
    setProgress(5);
    setError('');
    setDone('');
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-10000px';
    host.style.top = '0';
    host.style.width = '1122px';
    host.style.padding = '24px';
    host.style.background = '#ffffff';
    host.style.color = '#111827';
    host.style.fontFamily = 'Arial, sans-serif';
    document.body.appendChild(host);
    try {
      const wb = XLSX.read(await readFileAsArrayBuffer(file), { type: 'array', cellStyles: true, cellDates: true });
      let wideSheet = false;

      for (const name of wb.SheetNames) {
        const sheet = wb.Sheets[name];
        const ref = sheet['!ref'];
        if (!ref) continue;
        const range = XLSX.utils.decode_range(ref);
        const colCount = range.e.c - range.s.c + 1;
        if (colCount >= 6) wideSheet = true;

        const merges = sheet['!merges'] ?? [];
        const covered = new Set<string>();
        const spanMap = new Map<string, { rs: number; cs: number }>();

        for (const m of merges) {
          spanMap.set(`${m.s.r},${m.s.c}`, { rs: m.e.r - m.s.r + 1, cs: m.e.c - m.s.c + 1 });
          for (let r = m.s.r; r <= m.e.r; r++) {
            for (let c = m.s.c; c <= m.e.c; c++) {
              if (r !== m.s.r || c !== m.s.c) covered.add(`${r},${c}`);
            }
          }
        }

        const section = document.createElement('div');
        section.className = 'sheet-page';
        section.style.padding = '20px';
        section.style.marginBottom = '28px';
        section.style.background = '#ffffff';
        section.style.boxSizing = 'border-box';

        const h = document.createElement('h2');
        h.textContent = name;
        h.style.margin = '0 0 12px 0';
        h.style.fontSize = '18px';
        h.style.fontWeight = '700';
        h.style.color = '#0f172a';
        section.appendChild(h);

        const table = document.createElement('table');
        table.style.width = '100%';
        table.style.borderCollapse = 'collapse';
        table.style.tableLayout = 'fixed';
        table.style.fontSize = colCount > 9 ? '10px' : '12px';

        // Compute proportional column widths from !cols or content lengths
        const cols = sheet['!cols'] ?? [];
        const rawColW: number[] = [];
        for (let c = range.s.c; c <= range.e.c; c++) {
          const info = cols[c];
          if (info?.wpx) rawColW.push(Math.max(40, info.wpx));
          else if (info?.wch) rawColW.push(Math.max(40, Math.round(info.wch * 8.5)));
          else {
            let maxLen = 6;
            for (let r = range.s.r; r <= Math.min(range.e.r, range.s.r + 40); r++) {
              const cell = sheet[XLSX.utils.encode_cell({ r, c })];
              const s = cell?.w ?? (cell?.v != null ? String(cell.v) : '');
              maxLen = Math.max(maxLen, s.length);
            }
            rawColW.push(Math.max(48, Math.min(260, maxLen * 8 + 16)));
          }
        }
        const totalW = rawColW.reduce((a, b) => a + b, 0) || 1;
        const cg = document.createElement('colgroup');
        for (const w of rawColW) {
          const colEl = document.createElement('col');
          colEl.style.width = `${((w / totalW) * 100).toFixed(2)}%`;
          cg.appendChild(colEl);
        }
        table.appendChild(cg);

        const rowInfos = sheet['!rows'] ?? [];
        for (let r = range.s.r; r <= range.e.r; r++) {
          const tr = document.createElement('tr');
          const rh = rowInfos[r]?.hpx;
          if (rh) tr.style.height = `${Math.max(20, rh)}px`;

          const rowDefaultBg = r === range.s.r ? '#e2e8f0' : (r - range.s.r) % 2 === 0 ? '#f8fafc' : '#ffffff';
          tr.style.background = rowDefaultBg;

          for (let c = range.s.c; c <= range.e.c; c++) {
            const key = `${r},${c}`;
            if (covered.has(key)) continue;
            const cell = sheet[XLSX.utils.encode_cell({ r, c })];
            const td = document.createElement(r === range.s.r ? 'th' : 'td');
            const span = spanMap.get(key);
            if (span) {
              if (span.rs > 1) td.rowSpan = span.rs;
              if (span.cs > 1) td.colSpan = span.cs;
            }
            const formatted = cell?.w ?? (cell?.v != null ? String(cell.v) : '');
            td.textContent = formatted;
            td.style.border = '1px solid #cbd5e1';
            td.style.padding = '6px 8px';
            td.style.wordBreak = 'break-word';
            td.style.overflowWrap = 'anywhere';
            td.style.verticalAlign = 'middle';
            td.style.textAlign = cell?.t === 'n' ? 'right' : 'left';

            const styleObj = cell?.s as {
              fill?: { fgColor?: { rgb?: string } };
              font?: { bold?: boolean; italic?: boolean; color?: { rgb?: string } };
              alignment?: { horizontal?: string; vertical?: string };
            } | undefined;
            if (styleObj?.fill?.fgColor?.rgb) {
              const bg = xlsxRgbToHex(styleObj.fill.fgColor.rgb);
              if (bg && bg.toLowerCase() !== '#000000') td.style.background = bg;
            }
            if (styleObj?.font?.bold) td.style.fontWeight = '700';
            if (styleObj?.font?.italic) td.style.fontStyle = 'italic';
            if (styleObj?.font?.color?.rgb) {
              const fg = xlsxRgbToHex(styleObj.font.color.rgb);
              if (fg) td.style.color = fg;
            }
            if (styleObj?.alignment?.horizontal) {
              td.style.textAlign = styleObj.alignment.horizontal;
            }
            tr.appendChild(td);
          }
          table.appendChild(tr);
        }

        section.appendChild(table);
        host.appendChild(section);
      }

      const bytes = await renderElementPagesToPdf(host, '.sheet-page', {
        landscape: wideSheet,
        onProgress: setProgress,
      });
      downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}.pdf`);
      setDone('PDF downloaded with selectable text.');
    } catch {
      setError('Could not convert this spreadsheet.');
    } finally {
      document.body.removeChild(host);
      setProgress(null);
    }
  };

  return (
    <ToolLayout title="Excel to PDF" summary="Convert Excel sheets and CSV files to PDF keeping tables, merges, and copyable text.">
      <StepSection step={1} title="Add spreadsheet">
        <DropZone accept=".xlsx,.xls,.csv" label="Drop an Excel or CSV file" onFiles={(fs) => { setFile(fs[0] ?? null); setDone(''); setError(''); }} />
        {file && <FileSummaryList files={[file]} onRemove={() => setFile(null)} />}
      </StepSection>

      <StepSection step={2} title="Convert">
        {progress !== null && <div className="mb-3"><PencilProgress progress={progress} label="Rendering sheets..." /></div>}
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <button type="button" onClick={run} disabled={!file || progress !== null} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Convert to PDF
        </button>
      </StepSection>

      <StepSection step={3} title="Result">
        {done ? <SuccessBanner message={done} /> : <p className="m-0 text-[var(--tb-ink-muted)]">Wide sheets auto-switch to landscape and all cell text stays copyable.</p>}
      </StepSection>
    </ToolLayout>
  );
}
