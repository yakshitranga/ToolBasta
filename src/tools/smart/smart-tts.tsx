import React, { useEffect, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { NoticeBox, StepSection, ToolLayout } from '../../components/SketchPrimitives';

export default function SmartTts() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [text, setText] = useState('Welcome to ToolBasta. Every tool runs privately in your browser.');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');
  const [rate, setRate] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supported) return;
    const load = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      window.speechSynthesis.cancel();
    };
  }, [supported]);

  const speak = () => {
    if (!supported || !text.trim()) return;
    setError('');
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    const chosen = voices.find((v) => v.name === voiceName);
    if (chosen) {
      u.voice = chosen;
      u.lang = chosen.lang;
    }
    u.onstart = () => { setSpeaking(true); setPaused(false); };
    u.onend = () => { setSpeaking(false); setPaused(false); };
    u.onerror = (e) => {
      setSpeaking(false);
      setPaused(false);
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        setError('Could not play speech on this device. Try picking a different voice.');
      }
    };
    window.speechSynthesis.speak(u);
  };

  const togglePause = () => {
    if (!supported || !speaking) return;
    if (paused) {
      window.speechSynthesis.resume();
      setPaused(false);
    } else {
      window.speechSynthesis.pause();
      setPaused(true);
    }
  };

  const stop = () => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  };

  return (
    <ToolLayout title="Text to Speech" summary="Have your device read any pasted text out loud clearly.">
      {!supported && <NoticeBox tone="error">This browser does not support reading text aloud.</NoticeBox>}
      <StepSection step={1} title="Add text">
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} className="sketch-input" aria-label="Text to read aloud" />
      </StepSection>

      <StepSection step={2} title="Voice and speed">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="font-bold">
            Voice
            <select value={voiceName} onChange={(e) => setVoiceName(e.target.value)} className="sketch-input mt-1">
              <option value="">Default device voice</option>
              {voices.map((v, idx) => <option key={`${v.name}-${idx}`} value={v.name}>{v.name} ({v.lang})</option>)}
            </select>
          </label>
          <label className="font-bold">Speed: {rate.toFixed(1)}×<input type="range" min={0.6} max={1.8} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full min-h-[48px]" /></label>
        </div>
        {supported && voices.length === 0 && (
          <p className="mt-2 mb-0 text-sm text-[var(--tb-ink-muted)]">Using your device’s default voice (some browsers list extra voices after the first tap).</p>
        )}
      </StepSection>

      <StepSection step={3} title="Play">
        {error && <div className="mb-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={speak} disabled={!supported || !text.trim()} className="sketch-btn sketch-btn-primary">
            <Volume2 className="w-5 h-5" aria-hidden="true" /> Read aloud
          </button>
          <button type="button" onClick={togglePause} disabled={!supported || !speaking} className="sketch-btn">
            {paused ? <Play className="w-5 h-5" aria-hidden="true" /> : <Pause className="w-5 h-5" aria-hidden="true" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" onClick={stop} disabled={!supported || !speaking} className="sketch-btn">
            <Square className="w-5 h-5" aria-hidden="true" /> Stop
          </button>
        </div>
        {speaking && <p className="mt-3 mb-0 font-bold text-[var(--tb-accent)]">{paused ? 'Paused.' : 'Reading aloud…'}</p>}
      </StepSection>
    </ToolLayout>
  );
}
