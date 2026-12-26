import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Download } from 'lucide-react';
import { NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob } from '../../utils/fileHelpers';

const FORMATS = [
  { id: 'CODE128', label: 'CODE128 (Letters & numbers)' },
  { id: 'EAN13', label: 'EAN-13 (12 or 13 digits)' },
  { id: 'UPC', label: 'UPC-A (11 or 12 digits)' },
  { id: 'CODE39', label: 'CODE39 (Uppercase & digits)' },
];

export default function DailyBarcode() {
  const [value, setValue] = useState('123456789012');
  const [format, setFormat] = useState('CODE128');
  const [showText, setShowText] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value.trim()) {
      setError('');
      return;
    }
    try {
      JsBarcode(canvas, value.trim(), {
        format,
        displayValue: showText,
        background: '#ffffff',
        lineColor: '#111827',
        width: 2.5,
        height: 90,
        margin: 16,
        fontSize: 18,
      });
      setError('');
    } catch {
      setError(`"${value}" does not match ${format}. Try CODE128 or check the number of digits.`);
    }
  }, [value, format, showText]);

  const handleDownload = async () => {
    if (!canvasRef.current || error || !value.trim()) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png', 1);
    downloadBlob(blob, `barcode-${format.toLowerCase()}.png`);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <ToolLayout title="Barcode Maker" summary="Create crisp printable barcodes for products, books, or labels.">
      <StepSection step={1} title="Enter code">
        <label htmlFor="bc-value" className="block font-bold mb-2">
          Barcode number or text
        </label>
        <input id="bc-value" value={value} onChange={(e) => setValue(e.target.value)} className="sketch-input" />
      </StepSection>

      <StepSection step={2} title="Pick option">
        <div className="grid sm:grid-cols-2 gap-4 items-end">
          <div>
            <label htmlFor="bc-format" className="block font-bold mb-2">
              Barcode style
            </label>
            <select id="bc-format" value={format} onChange={(e) => setFormat(e.target.value)} className="sketch-input">
              {FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-3 min-h-[48px] font-bold cursor-pointer">
            <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} className="w-5 h-5" />
            Show text below bars
          </label>
        </div>
      </StepSection>

      <StepSection step={3} title="Get result">
        {error ? (
          <NoticeBox tone="error">{error}</NoticeBox>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <canvas ref={canvasRef} className="border-2 border-[var(--tb-border)] rounded-xl bg-white max-w-full h-auto" />
            <button type="button" onClick={handleDownload} disabled={!value.trim()} className="sketch-btn sketch-btn-primary">
              <Download className="w-5 h-5" aria-hidden="true" />
              Download PNG
            </button>
            {saved && <SuccessBanner message="Saved barcode PNG." />}
          </div>
        )}
      </StepSection>
    </ToolLayout>
  );
}
