import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Headphones,
  Loader2,
  Mic2,
  RefreshCcw,
  X,
} from 'lucide-react';

interface PodcastLine {
  speaker: string;
  text: string;
  tone?: string;
}

interface PodcastStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialContent?: string;
}

const PODCAST_STYLES = [
  'Engaging Educational Deep Dive',
  'Quick Exam Revision',
  'Friendly Story & Analogy',
  'Debate & Counterpoints',
];

const PODCAST_LANGUAGES = ['English', 'Hinglish', 'Hindi'];

function base64ToWavBlob(base64Audio: string): Blob {
  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Check for RIFF/WAVE header (0x52 0x49 0x46 0x46)
  const isRiffWav =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;

  if (isRiffWav) {
    return new Blob([bytes], { type: 'audio/wav' });
  }

  // Fallback: wrap raw 24kHz mono 16-bit PCM into a valid 44-byte RIFF/WAVE container
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = bytes.byteLength;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  new Uint8Array(wavBuffer, 44).set(bytes);
  return new Blob([wavBuffer], { type: 'audio/wav' });
}

export const PodcastStudioModal: React.FC<PodcastStudioModalProps> = ({
  isOpen,
  onClose,
  initialContent = '',
}) => {
  const [topicOrContent, setTopicOrContent] = useState(initialContent);
  const [style, setStyle] = useState(PODCAST_STYLES[0]);
  const [language, setLanguage] = useState(PODCAST_LANGUAGES[0]);
  const [isGenerating, setIsGenerating] = useState(false);

  const [title, setTitle] = useState('');
  const [script, setScript] = useState<PodcastLine[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOpen && initialContent) {
      setTopicOrContent(initialContent);
      setError(null);
    }
  }, [isOpen, initialContent]);

  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const revokePreviousAudio = () => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setAudioUrl(null);
  };

  const handleGenerate = async () => {
    if (!topicOrContent.trim() || isGenerating) return;
    setIsGenerating(true);
    setError(null);
    revokePreviousAudio();

    try {
      const res = await fetch('/api/podcast/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicOrContent: topicOrContent.trim(),
          style,
          language,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not generate two-speaker podcast.');
        return;
      }

      if (!data?.audio) {
        setError('Podcast audio payload was empty.');
        return;
      }

      const wavBlob = base64ToWavBlob(data.audio);
      const url = URL.createObjectURL(wavBlob);
      activeUrlRef.current = url;

      setTitle(String(data?.title || 'Super Nexa Audio Briefing'));
      setScript(Array.isArray(data?.script) ? data.script : []);
      setAudioUrl(url);
    } catch (err: any) {
      setError(err?.message || 'Podcast generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadWav = () => {
    if (!audioUrl) return;
    const a = document.createElement('a');
    a.href = audioUrl;
    const safeTitle = (title || 'nexa-podcast')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    a.download = `${safeTitle || 'nexa-podcast'}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyScript = async () => {
    if (!script.length) return;
    const formatted = `${title}\n\n${script.map((l) => `${l.speaker}: ${l.text}`).join('\n')}`;
    await navigator.clipboard?.writeText(formatted).catch(() => {});
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0b1018] border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0f1623]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-400/30 flex items-center justify-center">
              <Headphones className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Two-Speaker Podcast & Revision Audio
              </h2>
              <p className="text-[11px] text-neutral-400">
                Convert any topic, formula sheet, or study notes into an Alex & Sam audio dialogue
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Podcast Studio"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Controls */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-white/10 p-5 space-y-4 overflow-y-auto custom-scrollbar max-h-[45vh] lg:max-h-none">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Topic or Study Notes
              </label>
              <textarea
                value={topicOrContent}
                onChange={(e) => setTopicOrContent(e.target.value)}
                rows={6}
                placeholder="Paste a chapter summary, JEE formulas, history notes, or any topic (e.g. 'Electrostatics Gauss Law & Applications')..."
                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder-neutral-500 outline-none focus:border-indigo-500/60 resize-none leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Conversation Format
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {PODCAST_STYLES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setStyle(item)}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold text-left transition-colors cursor-pointer ${
                      style === item
                        ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                        : 'bg-white/[0.03] border-white/10 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Spoken Language
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PODCAST_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      language === lang
                        ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-200'
                        : 'bg-white/[0.03] border-white/10 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || !topicOrContent.trim()}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Synthesizing 2-Speaker Podcast...</span>
                </>
              ) : (
                <>
                  <Mic2 className="w-4 h-4" />
                  <span>{audioUrl ? 'Regenerate Podcast' : 'Create Audio Briefing'}</span>
                </>
              )}
            </button>

            {error && (
              <div className="px-3 py-2.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200">
                {error}
              </div>
            )}
          </div>

          {/* Player & Dialogue Transcript */}
          <div className="lg:col-span-7 p-5 flex flex-col overflow-y-auto custom-scrollbar bg-[#070a10] space-y-4">
            {audioUrl ? (
              <>
                <div className="rounded-2xl border border-indigo-500/30 bg-[#0f1623] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                        Alex (Host) & Sam (Explainer)
                      </p>
                      <h3 className="text-sm font-bold text-white">{title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-neutral-200 cursor-pointer"
                      >
                        {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedScript ? 'Copied' : 'Copy Script'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadWav}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download WAV</span>
                      </button>
                    </div>
                  </div>

                  <audio controls src={audioUrl} autoPlay className="w-full h-10" />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Dialogue Transcript ({script.length} turns)
                    </span>
                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={isGenerating}
                      className="text-[11px] text-indigo-300 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCcw className="w-3 h-3" />
                      <span>New Take</span>
                    </button>
                  </div>
                  {script.map((line, idx) => {
                    const isSam = line.speaker === 'Sam';
                    return (
                      <div
                        key={idx}
                        className={`rounded-xl px-3.5 py-2.5 border text-xs leading-relaxed ${
                          isSam
                            ? 'bg-emerald-950/20 border-emerald-500/20 text-neutral-200'
                            : 'bg-indigo-950/25 border-indigo-500/20 text-neutral-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-0.5">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isSam ? 'text-emerald-300' : 'text-indigo-300'
                            }`}
                          >
                            {line.speaker}
                          </span>
                          {line.tone && <span className="text-[10px] text-neutral-500">· {line.tone}</span>}
                        </div>
                        <p>{line.text}</p>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-neutral-500 space-y-2">
                <Headphones className="w-10 h-10 text-neutral-700" />
                <p className="text-sm font-semibold text-neutral-300">Ready to produce your audio briefing</p>
                <p className="text-xs text-neutral-500 max-w-sm">
                  Paste any topic or click the Podcast button on any Super Nexa answer to generate a two-speaker study session.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
