import React, { useEffect, useRef, useState } from 'react';
import { Music, Loader2, Download, X } from 'lucide-react';
import { getVolumeState, NEXA_VOLUME_EVENT, VolumeState } from '../utils/audioControl';

interface MusicGeneratorProps {
  onClose: () => void;
  initialPrompt?: string;
  initialLyrics?: string;
  autoStart?: boolean;
}

export const MusicGenerator: React.FC<MusicGeneratorProps> = ({
  onClose,
  initialPrompt = '',
  initialLyrics = '',
  autoStart = false,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasAutoStartedRef = useRef(false);
  const [prompt, setPrompt] = useState(() =>
    initialLyrics ? `${initialPrompt}\n\nLyrics:\n${initialLyrics}`.trim() : initialPrompt
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState<string | null>(initialLyrics || null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const applyVol = (v: VolumeState) => {
      if (audioRef.current) {
        audioRef.current.volume = v.muted ? 0 : v.volume / 100;
        audioRef.current.muted = v.muted;
      }
    };
    applyVol(getVolumeState());
    const onVol = (ev: Event) => {
      const detail = (ev as CustomEvent<VolumeState>).detail;
      if (detail) applyVol(detail);
    };
    window.addEventListener(NEXA_VOLUME_EVENT, onVol);
    return () => window.removeEventListener(NEXA_VOLUME_EVENT, onVol);
  }, [audioUrl]);

  const generateMusic = async (overridePrompt?: string) => {
    const targetPrompt = (overridePrompt ?? prompt).trim();
    if (!targetPrompt) return;

    setIsGenerating(true);
    setError(null);
    setAudioUrl(null);
    setLyrics(initialLyrics || null);

    try {
      const res = await fetch('/api/music/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: targetPrompt }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.error || 'Failed to resonate music.';
        if (msg.includes('Requested entity was not found')) {
          setError('Sonic Architect requires a paid API key. Please select one in Settings > Secrets.');
        } else {
          setError(msg);
        }
        return;
      }

      const { audio: audioBase64, mimeType = 'audio/wav', lyrics: receivedLyrics } = await res.json();

      if (!audioBase64) {
        setError('No audio data received from the neural core.');
        return;
      }

      const binary = atob(audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const url = URL.createObjectURL(blob);

      setAudioUrl(url);
      setLyrics(receivedLyrics || initialLyrics || null);
    } catch (err: any) {
      if (err?.toString().includes('Requested entity was not found')) {
        setError('Sonic Architect requires a paid API key. Please select one in Settings > Secrets.');
      } else {
        setError(err?.message || 'Failed to resonate music.');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    if (autoStart && prompt.trim() && !hasAutoStartedRef.current) {
      hasAutoStartedRef.current = true;
      generateMusic(prompt);
    }
  }, [autoStart, prompt]);

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/90 backdrop-blur-xl p-4 animate-in fade-in duration-500">
      <div className="relative w-full max-w-2xl bg-[#0a0a0a] border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
        <div className="absolute top-4 right-4 z-10">
          <button
            onClick={onClose}
            data-nexa-target="music-close-button"
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-600/20 rounded-2xl">
              <Music className="text-blue-400" size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Sonic Architect ✨</h2>
              <p className="text-neutral-500 text-[10px] font-bold uppercase tracking-widest">Create & play soulful songs from your prompts</p>
            </div>
          </div>

          <div className="space-y-4">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              data-nexa-target="music-prompt-input"
              placeholder="Describe the song, mood, or paste lyrics... (e.g., 'A soulful Hindi ballad about lost frequencies with a cinematic orchestral track')"
              className="w-full h-32 bg-white/5 border border-white/10 rounded-2xl p-4 text-white placeholder-neutral-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none text-sm"
            />

            <button
              onClick={() => generateMusic()}
              disabled={isGenerating || !prompt.trim()}
              data-nexa-target="music-generate-button"
              className={`w-full py-4 rounded-2xl font-black uppercase tracking-[0.2em] text-xs transition-all flex items-center justify-center gap-3 ${
                isGenerating || !prompt.trim()
                  ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-500 shadow-lg shadow-blue-900/20'
              }`}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  Composing & Producing Track...
                </>
              ) : (
                <>
                  <Music size={18} />
                  Generate & Play Song 🌊
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="p-4 bg-red-900/20 border border-red-500/20 rounded-2xl text-red-400 text-[10px] font-bold uppercase tracking-widest text-center">
              {error}
            </div>
          )}

          {(audioUrl || lyrics) && (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
              {audioUrl && (
                <div className="p-6 bg-white/5 border border-white/10 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-blue-400 text-[10px] font-black uppercase tracking-widest">Master Track Ready</span>
                    <a href={audioUrl} download="super-nexa-track.wav" className="p-2 text-neutral-400 hover:text-white transition-all">
                      <Download size={18} />
                    </a>
                  </div>
                  <audio ref={audioRef} src={audioUrl} controls autoPlay className="w-full h-10 accent-blue-500" />
                </div>
              )}

              {lyrics && (
                <div className="p-6 bg-white/5 border border-white/10 rounded-2xl space-y-3">
                  <span className="text-blue-400 text-[10px] font-black uppercase tracking-widest">Song Lyrics</span>
                  <div className="max-h-40 overflow-y-auto custom-scrollbar text-neutral-300 text-sm leading-relaxed whitespace-pre-wrap font-serif italic">
                    {lyrics}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 bg-white/5 border-t border-white/10 text-center">
          <p className="text-[8px] font-black text-neutral-600 uppercase tracking-[0.4em]">Architected by Deepak Patil • Lyria Neural Engine</p>
        </div>
      </div>
    </div>
  );
};
