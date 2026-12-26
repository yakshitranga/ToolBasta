import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Mic, Square } from 'lucide-react';
import { NoticeBox, StepSection, SuccessBanner, ToolLayout } from '../../components/SketchPrimitives';
import { MicPermissionPrompt, MicStatus } from '../../components/MicPermissionPrompt';
import { downloadText } from '../../utils/fileHelpers';

interface SpeechRecEvent {
  results: ArrayLike<{ 0: { transcript: string } }>;
}

interface SpeechRecErrorEvent {
  error?: string;
}

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecEvent) => void) | null;
  onerror: ((e: SpeechRecErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function friendlySpeechError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Turn ON the microphone switch above and allow Microphone access in your browser address bar, then tap Start listening.';
    case 'audio-capture':
      return 'No working microphone sound was detected. Check that your headset/mic is plugged in and unmuted, then try again.';
    case 'no-speech':
      return 'No speech was heard. Flip the microphone switch ON, watch the live level bar move when you speak, and try again.';
    case 'network':
      return 'Built-in browser speech recognition needs internet access on this device. You can use the offline Voice Recorder instead.';
    case 'aborted':
      return '';
    default:
      return code ? `Speech recognition stopped (${code}). Please try again.` : 'Could not start speech recognition. Please try again.';
  }
}

export default function SmartStt() {
  const Ctor =
    typeof window !== 'undefined'
      ? (window as unknown as { SpeechRecognition?: new () => SpeechRecLike; webkitSpeechRecognition?: new () => SpeechRecLike }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecLike }).webkitSpeechRecognition
      : undefined;

  const [micStatus, setMicStatus] = useState<MicStatus>('off');
  const [enableSignal, setEnableSignal] = useState(0);
  const [lang, setLang] = useState('en-US');
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const baseTextRef = useRef('');

  useEffect(() => {
    return () => {
      try { recRef.current?.stop(); } catch { /* ignore */ }
      recRef.current = null;
    };
  }, []);

  const start = async () => {
    if (!Ctor) return;
    setError('');
    if (micStatus !== 'on') {
      setEnableSignal((n) => n + 1);
    }
    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      baseTextRef.current = text.trim() ? `${text.trim()} ` : '';
      rec.onresult = (e) => {
        let session = '';
        for (let i = 0; i < e.results.length; i++) session += e.results[i][0].transcript + ' ';
        setText((baseTextRef.current + session).trim());
      };
      rec.onerror = (e) => {
        const msg = friendlySpeechError(e?.error);
        if (msg) setError(msg);
        setListening(false);
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setError('Flip the microphone switch ON above, allow access when asked, and tap Start listening.');
      setListening(false);
    }
  };

  const stop = () => {
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setListening(false);
  };

  return (
    <ToolLayout title="Speech to Text" summary="Turn on your microphone, speak clearly, and watch your words appear on the page.">
      {!Ctor && (
        <NoticeBox tone="error">
          This browser does not include built-in speech recognition. Try Chrome, Edge, or Safari — or use the offline Voice Recorder tool.
        </NoticeBox>
      )}
      <StepSection step={1} title="Turn on microphone & pick language">
        <div className="space-y-3">
          <MicPermissionPrompt
            forceEnableSignal={enableSignal}
            onReady={() => setError('')}
            onStatusChange={setMicStatus}
          />
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="sketch-input max-w-xs" aria-label="Speech language">
            <option value="en-US">English (US)</option>
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">Hindi (India)</option>
            <option value="en-GB">English (UK)</option>
          </select>
        </div>
      </StepSection>

      <StepSection step={2} title="Dictate">
        <div className="flex flex-wrap gap-2">
          {!listening ? (
            <button type="button" onClick={start} disabled={!Ctor} className="sketch-btn sketch-btn-primary">
              <Mic className="w-5 h-5" aria-hidden="true" />
              {micStatus === 'on' ? 'Start listening' : 'Turn ON mic & listen'}
            </button>
          ) : (
            <button type="button" onClick={stop} className="sketch-btn">
              <Square className="w-5 h-5 text-[var(--tb-danger)]" aria-hidden="true" /> Stop listening
            </button>
          )}
          {text && !listening && (
            <button type="button" onClick={() => setText('')} className="sketch-btn">Clear</button>
          )}
        </div>
        {listening && <p className="mt-2 mb-0 font-bold text-[var(--tb-accent)]">Listening… speak clearly into your microphone.</p>}
        {error && <div className="mt-3"><NoticeBox tone="error">{error}</NoticeBox></div>}
      </StepSection>

      <StepSection step={3} title="Your transcript">
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="sketch-input" placeholder="Spoken words will appear here..." aria-label="Transcript" />
        <div className="flex flex-wrap gap-2 mt-3">
          <button type="button" disabled={!text} className="sketch-btn sketch-btn-primary" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            <Copy className="w-5 h-5" aria-hidden="true" /> Copy text
          </button>
          <button type="button" disabled={!text} className="sketch-btn" onClick={() => downloadText(text, 'transcript.txt')}>
            <Download className="w-5 h-5" aria-hidden="true" /> Download .txt
          </button>
        </div>
        {copied && <div className="mt-3"><SuccessBanner message="Copied transcript!" /></div>}
      </StepSection>
    </ToolLayout>
  );
}
