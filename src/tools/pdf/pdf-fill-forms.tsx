import React, { useState } from 'react';
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField } from 'pdf-lib';
import { Download } from 'lucide-react';
import { DropZone, FileSummaryList, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { PdfThumbStrip, usePdfThumbnails } from '../../components/PdfPagePreviews';
import { downloadBlob, readFileAsArrayBuffer, stripExtension } from '../../utils/fileHelpers';

interface FieldDescriptor {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  value: string | boolean;
  options?: string[];
}

export default function PdfFillForms() {
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<FieldDescriptor[]>([]);
  const [flatten, setFlatten] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const { thumbs, pageCount, progress } = usePdfThumbnails(file);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    setDone('');
    setFields([]);
    try {
      const doc = await PDFDocument.load(await readFileAsArrayBuffer(f));
      const form = doc.getForm();
      const rawFields = form.getFields();
      const list: FieldDescriptor[] = [];
      for (const rf of rawFields) {
        if (rf instanceof PDFTextField) {
          list.push({ name: rf.getName(), kind: 'text', value: rf.getText() ?? '' });
        } else if (rf instanceof PDFCheckBox) {
          list.push({ name: rf.getName(), kind: 'checkbox', value: rf.isChecked() });
        } else if (rf instanceof PDFDropdown) {
          list.push({ name: rf.getName(), kind: 'dropdown', value: rf.getSelected()[0] ?? '', options: rf.getOptions() });
        }
      }
      setFile(f);
      setFields(list);
      if (list.length === 0) setError('This PDF does not contain fillable form fields.');
    } catch {
      setError('Could not read form fields in that PDF.');
    }
  };

  const save = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await readFileAsArrayBuffer(file));
    const form = doc.getForm();
    for (const f of fields) {
      try {
        if (f.kind === 'text') form.getTextField(f.name).setText(String(f.value));
        else if (f.kind === 'checkbox') {
          const cb = form.getCheckBox(f.name);
          if (f.value) cb.check(); else cb.uncheck();
        } else if (f.kind === 'dropdown' && f.value) {
          form.getDropdown(f.name).select(String(f.value));
        }
      } catch {
        // skip read-only field
      }
    }
    if (flatten) form.flatten();
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.slice()], { type: 'application/pdf' }), `${stripExtension(file.name)}-filled.pdf`);
    setDone('Saved filled PDF form.');
  };

  return (
    <ToolLayout title="Fill PDF Forms" summary="Fill in interactive text boxes, checkboxes, and dropdowns inside a PDF form.">
      <StepSection step={1} title="Add PDF form">
        <DropZone accept="application/pdf,.pdf" label="Drop a fillable PDF form here" onFiles={load} />
        {file && <FileSummaryList files={[file]} onRemove={() => { setFile(null); setFields([]); setDone(''); setError(''); }} />}
        <PdfThumbStrip thumbs={thumbs} pageCount={pageCount} progress={progress} label="Form pages" />
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={2} title="Fill fields">
        {fields.length === 0 ? (
          <p className="m-0 text-[var(--tb-ink-muted)]">Form boxes will appear here after you pick a fillable PDF.</p>
        ) : (
          <div className="space-y-4">
            {fields.map((field, idx) => (
              <div key={field.name}>
                {field.kind === 'checkbox' ? (
                  <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(field.value)}
                      onChange={(e) => setFields((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.checked } : x)))}
                      className="w-5 h-5"
                    />
                    {field.name}
                  </label>
                ) : field.kind === 'dropdown' ? (
                  <label className="block font-bold">
                    {field.name}
                    <select
                      value={String(field.value)}
                      onChange={(e) => setFields((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                      className="sketch-input mt-1"
                    >
                      <option value="">— Choose —</option>
                      {field.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </label>
                ) : (
                  <label className="block font-bold">
                    {field.name}
                    <input
                      value={String(field.value)}
                      onChange={(e) => setFields((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                      className="sketch-input mt-1"
                    />
                  </label>
                )}
              </div>
            ))}
            <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer pt-2">
              <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} className="w-5 h-5" />
              Lock answers so they cannot be edited later
            </label>
          </div>
        )}
      </StepSection>

      <StepSection step={3} title="Download filled PDF">
        <button type="button" onClick={save} disabled={!file || fields.length === 0} className="sketch-btn sketch-btn-primary">
          <Download className="w-5 h-5" aria-hidden="true" />
          Download filled PDF
        </button>
        {done && <div className="mt-3"><SuccessBanner message={done} /></div>}
      </StepSection>
    </ToolLayout>
  );
}
