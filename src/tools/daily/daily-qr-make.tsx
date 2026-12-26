import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import { StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { canvasToBlob, downloadBlob } from '../../utils/fileHelpers';

export default function DailyQrMake() {
  const [text, setText] = useState('https://toolbasta.local');
  const [size, setSize] = useState(320);
  const [fg, setFg] = useState('#22262b');
  const [bg, setBg] = useState('#ffffff');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!text.trim()) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      setError('');
      return;
    }
    QRCode.toCanvas(
      canvas,
      text,
      { width: size, margin: 2, color: { dark: fg, light: bg } },
      (err) => {
        if (err) setError('Could not draw a QR code for that text. Try making it shorter.');
        else setError('');
      }
    );
  }, [text, size, fg, bg]);

  const handleDownload = async () => {
    if (!canvasRef.current || !text.trim()) return;
    const blob = await canvasToBlob(canvasRef.current, 'image/png', 1);
    downloadBlob(blob, 'qr-code.png');
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <ToolLayout title="QR Maker" summary="Turn any web link, phone number, or note into a scannable QR picture.">
      <StepSection step={1} title="Add text or link">
        <label htmlFor="qr-input" className="block font-bold mb-2">
          Text, website link, or Wi-Fi note
        </label>
        <textarea
          id="qr-input"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="sketch-input"
          placeholder="Type a link or message..."
        />
      </StepSection>

      <StepSection step={2} title="Pick option">
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="qr-size" className="block font-bold mb-1">
              Picture size: {size} px
            </label>
            <input
              id="qr-size"
              type="range"
              min={180}
              max={640}
              step={20}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full min-h-[48px]"
            />
          </div>
          <div>
            <label htmlFor="qr-fg" className="block font-bold mb-1">
              Square colour
            </label>
            <input id="qr-fg" type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="sketch-input p-1 cursor-pointer" />
          </div>
          <div>
            <label htmlFor="qr-bg" className="block font-bold mb-1">
              Background colour
            </label>
            <input id="qr-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="sketch-input p-1 cursor-pointer" />
          </div>
        </div>
      </StepSection>

      <StepSection step={3} title="Get result">
        {error && <p role="alert" className="text-[var(--tb-danger)] font-bold">{error}</p>}
        <div className="flex flex-col items-center gap-4">
          <canvas ref={canvasRef} data-testid="qr-canvas" className="border-2 border-[var(--tb-border)] rounded-xl bg-white max-w-full h-auto" />
          <button type="button" onClick={handleDownload} disabled={!text.trim() || Boolean(error)} className="sketch-btn sketch-btn-primary">
            <Download className="w-5 h-5" aria-hidden="true" />
            Download QR PNG
          </button>
          {saved && <SuccessBanner message="Saved qr-code.png to your device." />}
        </div>
      </StepSection>
    </ToolLayout>
  );
}
