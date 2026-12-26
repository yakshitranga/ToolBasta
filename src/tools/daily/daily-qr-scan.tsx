import React, { useState } from 'react';
import jsQR from 'jsqr';
import { Copy } from 'lucide-react';
import { DropZone, NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { loadImageFromFile } from '../../utils/fileHelpers';

export default function DailyQrScan() {
  const [result, setResult] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError('');
    setResult('');
    try {
      const img = await loadImageFromFile(file);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is unavailable.');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (!code) {
        setError('No QR code was found in that picture. Try a clearer, straighter photo.');
        return;
      }
      setResult(code.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not scan that picture.');
    }
  };

  const copyResult = async () => {
    await navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ToolLayout title="QR Scanner" summary="Read the text or link hidden inside any QR picture.">
      <StepSection step={1} title="Add QR picture">
        <DropZone accept="image/*" label="Drop a picture with a QR code here" hint="JPG, PNG, or WEBP" onFiles={handleFile} />
      </StepSection>

      <StepSection step={2} title="Automatic check">
        <p className="m-0 text-[var(--tb-ink-muted)]">
          As soon as you add a picture, ToolBasta checks it right inside your browser. No camera permission needed.
        </p>
      </StepSection>

      <StepSection step={3} title="Get result">
        {error && <NoticeBox tone="error">{error}</NoticeBox>}
        {result ? (
          <div className="space-y-3">
            <label htmlFor="qr-result" className="block font-bold">
              What the QR code says
            </label>
            <textarea id="qr-result" readOnly rows={4} value={result} className="sketch-input" />
            <button type="button" onClick={copyResult} className="sketch-btn sketch-btn-primary">
              <Copy className="w-5 h-5" aria-hidden="true" />
              Copy text
            </button>
            {copied && <SuccessBanner message="Copied to your clipboard." />}
          </div>
        ) : (
          !error && <p className="m-0 text-[var(--tb-ink-muted)]">Your scanned result will appear here.</p>
        )}
      </StepSection>
    </ToolLayout>
  );
}
