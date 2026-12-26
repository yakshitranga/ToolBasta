import React, { useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import { DropZone, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { loadImageFromFile } from '../../utils/fileHelpers';

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return { r, g, b };
}

function rgbToHsl(r: number, g: number, b: number) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
      case gn: h = (bn - rn) / d + 2; break;
      default: h = (rn - gn) / d + 4;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export default function DataColorPicker() {
  const [hex, setHex] = useState('#235789');
  const [hasImage, setHasImage] = useState(false);
  const [copied, setCopied] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const hslStr = `hsl(${h}, ${s}%, ${l}%)`;

  const handleImage = async (files: File[]) => {
    const file = files[0];
    if (!file || !canvasRef.current) return;
    const img = await loadImageFromFile(file);
    const maxW = 560;
    const scale = Math.min(1, maxW / img.naturalWidth);
    const c = canvasRef.current;
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    ctx?.drawImage(img, 0, 0, c.width, c.height);
    setHasImage(true);
  };

  const pickPixel = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * c.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * c.height);
    const data = c.getContext('2d')?.getImageData(x, y, 1, 1).data;
    if (!data) return;
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    setHex(`#${toHex(data[0])}${toHex(data[1])}${toHex(data[2])}`);
  };

  const copy = async (val: string) => {
    await navigator.clipboard.writeText(val);
    setCopied(val);
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <ToolLayout title="Colour Picker" summary="Pick a colour from the wheel or click any pixel inside a picture.">
      <StepSection step={1} title="Pick colour or drop a picture">
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <label htmlFor="cp-input" className="font-bold">Colour wheel</label>
          <input id="cp-input" type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="w-20 h-12 rounded-xl border-2 border-[var(--tb-border)] cursor-pointer" />
        </div>
        <DropZone accept="image/*" label="Or drop a picture to pick a colour from it" onFiles={handleImage} />
      </StepSection>

      <StepSection step={2} title="Click picture pixel">
        <canvas
          ref={canvasRef}
          onClick={pickPixel}
          className={`max-w-full rounded-xl border-2 border-[var(--tb-border)] cursor-crosshair ${hasImage ? 'block' : 'hidden'}`}
        />
        {!hasImage && <p className="m-0 text-[var(--tb-ink-muted)]">Add a picture above, or use the colour wheel.</p>}
      </StepSection>

      <StepSection step={3} title="Colour codes">
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <div className="w-20 h-20 rounded-xl border-2 border-[var(--tb-border)]" style={{ backgroundColor: hex }} />
          <div className="space-y-2">
            {[hex.toUpperCase(), rgbStr, hslStr].map((code) => (
              <div key={code} className="flex items-center gap-2">
                <code className="font-mono font-bold">{code}</code>
                <button type="button" className="sketch-btn px-3" aria-label={`Copy ${code}`} onClick={() => copy(code)}>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
        {copied && <SuccessBanner message={`Copied ${copied}`} />}
      </StepSection>
    </ToolLayout>
  );
}
