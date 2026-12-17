import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  FileAudio,
  FileDown,
  Loader2,
  Mic,
  Send,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { embedTextsForVault, loadVaultItems, saveVaultItems, VaultItem } from '../utils/knowledgeVault';
import { downloadMarkdownAsPdf } from '../utils/pdfExport';

interface AudioTranscribeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendToChat?: (text: string) => void;
}

interface TranscribeResult {
  transcript: string;
  summary: string;
  keyPoints: string[];
  actionItems: string[];
  keyTerms: string[];
}

export const AudioTranscribeModal: React.FC<AudioTranscribeModalProps> = ({
  isOpen,
  onClose,
  onSendToChat,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [sourceLabel, setSourceLabel] = useState('');
  const [result, setResult] = useState<TranscribeResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedToVault, setSavedToVault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const cleanupRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    if (!isOpen && isRecording) {
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      cleanupRecording();
    }
    return () => {
      if (!isOpen) cleanupRecording();
    };
  }, [isOpen, isRecording]);

  if (!isOpen) return null;

  const submitAudioBase64 = async (audioBase64: string, mimeType: string, label: string) => {
    setIsTranscribing(true);
    setError(null);
    setSourceLabel(label);
    setSavedToVault(false);

    try {
      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          summarize: true,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not transcribe audio.');
        return;
      }

      setResult({
        transcript: String(data?.transcript || ''),
        summary: String(data?.summary || ''),
        keyPoints: Array.isArray(data?.keyPoints) ? data.keyPoints : [],
        actionItems: Array.isArray(data?.actionItems) ? data.actionItems : [],
        keyTerms: Array.isArray(data?.keyTerms) ? data.keyTerms : [],
      });
    } catch (err: any) {
      setError(err?.message || 'Audio transcription failed.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleStartRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      setRecordingSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const recordedBlob = new Blob(chunksRef.current, { type: mimeType });
        cleanupRecording();
        if (recordedBlob.size === 0) return;

        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
          void submitAudioBase64(base64, mimeType.split(';')[0], 'Live Microphone Recording');
        };
        reader.readAsDataURL(recordedBlob);
      };

      recorder.start(400);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      setError(err?.message || 'Microphone access was denied or unavailable.');
      cleanupRecording();
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecording();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
      void submitAudioBase64(base64, file.type || 'audio/mp3', file.name);
    };
    reader.onerror = () => setError(`Failed to read ${file.name}.`);
    reader.readAsDataURL(file);
  };

  const buildNotesMarkdown = (res: TranscribeResult): string => {
    const sections: string[] = [];
    if (res.summary) sections.push(`## Summary\n${res.summary}`);
    if (res.keyPoints.length > 0) {
      sections.push(`## Key Takeaways\n${res.keyPoints.map((p) => `- ${p}`).join('\n')}`);
    }
    if (res.actionItems.length > 0) {
      sections.push(`## Action Items\n${res.actionItems.map((a) => `- [ ] ${a}`).join('\n')}`);
    }
    if (res.keyTerms.length > 0) {
      sections.push(`## Key Terms & Formulas\n${res.keyTerms.join(', ')}`);
    }
    if (res.transcript) {
      sections.push(`## Full Transcript\n${res.transcript}`);
    }
    return sections.join('\n\n');
  };

  const handleSaveToVault = async () => {
    if (!result) return;
    const md = buildNotesMarkdown(result);
    const title = `Audio Notes: ${sourceLabel || new Date().toLocaleDateString()}`;
    let embedding: number[] | undefined;
    try {
      const embs = await embedTextsForVault([`${title}\n\n${md.slice(0, 6000)}`]);
      embedding = embs[0];
    } catch {
      // Save without embedding if quota throttled
    }
    const nextItem: VaultItem = {
      id: `vault-audio-${Date.now()}`,
      title,
      content: md.slice(0, 18000),
      sourceType: 'audio',
      embedding,
      createdAt: Date.now(),
    };
    const existing = loadVaultItems();
    saveVaultItems([nextItem, ...existing]);
    setSavedToVault(true);
  };

  const handleDownloadPdf = async () => {
    if (!result) return;
    await downloadMarkdownAsPdf({
      title: `SUPER NEXA | ${sourceLabel || 'LECTURE & MEETING NOTES'}`,
      content: buildNotesMarkdown(result),
      filename: `nexa-audio-notes-${Date.now()}.pdf`,
    });
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0b1018] border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0f1623]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
              <FileAudio className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Lecture & Meeting Audio Notes
              </h2>
              <p className="text-[11px] text-neutral-400">
                Record live or upload audio for clean transcripts, key terms & action items
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Audio Transcriber"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Capture Controls */}
        <div className="p-5 border-b border-white/10 bg-[#0d131f] flex flex-wrap items-center gap-3">
          {isRecording ? (
            <button
              type="button"
              onClick={handleStopRecording}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="tabular-nums">Stop Recording ({formatDuration(recordingSeconds)})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartRecording}
              disabled={isTranscribing}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Record Live Audio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording || isTranscribing}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-50 text-neutral-200 text-xs font-bold cursor-pointer"
          >
            <Upload className="w-4 h-4 text-amber-300" />
            <span>Upload MP3 / WAV / M4A</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac"
            onChange={handleFileUpload}
            className="hidden"
          />

          {sourceLabel && (
            <span className="text-xs text-neutral-400 ml-auto truncate max-w-[240px]">
              Source: <strong className="text-neutral-200">{sourceLabel}</strong>
            </span>
          )}
        </div>

        {error && (
          <div className="mx-5 mt-4 px-3.5 py-2.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 bg-[#070a10] space-y-4">
          {isTranscribing ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-amber-300">
              <Loader2 className="w-8 h-8 animate-spin" />
              <p className="text-xs font-bold uppercase tracking-wider">
                Transcribing speech & extracting action notes...
              </p>
            </div>
          ) : result ? (
            <>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(buildNotesMarkdown(result));
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-neutral-200 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Notes'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveToVault()}
                  disabled={savedToVault}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 text-xs font-bold cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{savedToVault ? 'Saved in Vault' : 'Save to Vault'}</span>
                </button>
                {onSendToChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onSendToChat(
                        `Create an interactive quiz and flashcards from these transcribed lecture notes:\n\n${buildNotesMarkdown(result).slice(0, 6000)}`
                      );
                      onClose();
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Quiz in Chat</span>
                  </button>
                )}
              </div>

              {result.summary && (
                <div className="rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Summary</p>
                  <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">{result.summary}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.keyPoints.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Key Points</p>
                    <ul className="space-y-1.5 text-xs text-neutral-200 list-disc pl-4">
                      {result.keyPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.actionItems.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Action Items</p>
                    <ul className="space-y-1.5 text-xs text-neutral-200 list-disc pl-4">
                      {result.actionItems.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {result.keyTerms.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">Key Terms & Concepts</p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.keyTerms.map((term, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-neutral-200"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Full Transcript</p>
                <p className="text-xs text-neutral-300 whitespace-pre-wrap leading-relaxed">{result.transcript}</p>
              </div>
            </>
          ) : (
            <div className="py-16 text-center space-y-2 text-neutral-500">
              <FileAudio className="w-10 h-10 mx-auto text-neutral-700" />
              <p className="text-sm font-semibold text-neutral-300">No audio processed yet</p>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                Click Record Live Audio or upload a lecture/meeting file to extract structured notes, key terms, and quizzes.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
