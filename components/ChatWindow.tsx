import React, { useState, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { ExamQuizData, Message } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { formatMathMarkdown } from '../utils/mathFormat';
import { YouTubePlayer } from './YouTubePlayer';
import { WebsiteViewer } from './WebsiteViewer';
import { ActionCard } from './ActionCard';
import { ExamQuizCard } from './ExamQuizCard';
import {
  buildCsvOrJsonChartPreviewHtml,
  buildSvgPreviewHtml,
  downloadCodeFiles,
  downloadSvgAsPng,
  downloadTextFile,
  inferFilenameFromCode,
} from '../utils/actionHub';
import {
  downloadHtmlAsPdf,
  downloadMarkdownAsPdf,
  downloadTableElementAsPdf,
  isHtmlDocumentContent,
} from '../utils/pdfExport';
import {
  dispatchYouTubeDuck,
  extractYouTubeSearchQuery,
  extractYouTubeVideoId,
  isAnyYouTubePlaying,
  isYouTubeUrl,
  NEXA_STOP_ALL_EVENT,
  YouTubeVideoInfo,
} from '../utils/youtube';
import { WebsiteInfo } from '../utils/website';
import { getVolumeState, NEXA_VOLUME_EVENT, VolumeState } from '../utils/audioControl';

interface ChatWindowProps {
  messages: Message[];
  loadingPhase?: string;
  onDeleteYouTube?: (messageId: string, partIndex: number) => void;
  onDeleteWebsite?: (messageId: string, partIndex: number) => void;
  onComposeSong?: (prompt: string, lyrics?: string, autoStart?: boolean) => void;
  onUpdateExamQuiz?: (messageId: string, partIndex: number, updatedQuiz: ExamQuizData) => void;
  onAskFollowUp?: (prompt: string) => void;
  onOpenPodcastForText?: (text: string) => void;
  autoPlayMessageId?: string | null;
  suppressYouTubeAutoPlay?: boolean;
}

const decodeAudioData = async (
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> => {
  const bytesPerFrame = 2 * numChannels;
  const alignedBytes = data.byteLength - (data.byteLength % bytesPerFrame);
  if (alignedBytes <= 0) return ctx.createBuffer(numChannels, 1, sampleRate);
  
  const frameCount = alignedBytes / bytesPerFrame;
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, alignedBytes / 2);
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
};

const decodeBase64 = (base64: string) => {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
};

const audioBufferToWav = (buffer: AudioBuffer) => {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const bufferLength = buffer.length;
  const dataSize = bufferLength * blockAlign;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;
  const arrayBuffer = new ArrayBuffer(totalSize);
  const view = new DataView(arrayBuffer);
  
  const writeString = (offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, totalSize - 8, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const offset = 44;
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < bufferLength; i++) {
    const sample = Math.max(-1, Math.min(1, channelData[i]));
    view.setInt16(offset + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' });
};

const VoiceButton: React.FC<{ content: string }> = ({ content }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const isStoppingRef = useRef<boolean>(false);
  const [lastAudioBuffer, setLastAudioBuffer] = useState<AudioBuffer | null>(null);
  const audioSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const stopPlayback = () => {
    isStoppingRef.current = true;
    audioSourcesRef.current.forEach(source => {
      try { source.stop(); } catch (e) {}
    });
    audioSourcesRef.current = [];
    setIsPlaying(false);
    dispatchYouTubeDuck(null);
  };

  React.useEffect(() => {
    // Pre-initialize AudioContext to reduce latency
    const initAudio = () => {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
    };

    const onVolumeChange = (ev: Event) => {
      const detail = (ev as CustomEvent<VolumeState>).detail;
      if (detail && gainNodeRef.current) {
        gainNodeRef.current.gain.value = detail.muted ? 0 : detail.volume / 100;
      }
    };
    
    window.addEventListener('mousedown', initAudio, { once: true });
    window.addEventListener('touchstart', initAudio, { once: true });
    window.addEventListener(NEXA_STOP_ALL_EVENT, stopPlayback);
    window.addEventListener(NEXA_VOLUME_EVENT, onVolumeChange);
    
    return () => {
      window.removeEventListener('mousedown', initAudio);
      window.removeEventListener('touchstart', initAudio);
      window.removeEventListener(NEXA_STOP_ALL_EVENT, stopPlayback);
      window.removeEventListener(NEXA_VOLUME_EVENT, onVolumeChange);
    };
  }, []);

  const handleSpeak = async () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }

    setIsGenerating(true);
    isStoppingRef.current = false;
    nextStartTimeRef.current = 0;
    
    const maxRetries = 2;
    let attempt = 0;

    const performSpeak = async () => {
      try {
        const cleanContent = content.replace(/[#*`_~|]/g, '').replace(/\[.*?\]/g, '').replace(/\$/g, '').trim();
        
        if (!cleanContent) throw new Error("Voice energy low: Nothing to speak.");

        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        
        if (audioCtxRef.current.state === 'suspended') {
          await audioCtxRef.current.resume();
        }

        const ttsRes = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanContent, voiceName: 'Charon' }),
        });

        if (!ttsRes.ok) {
          const errData = await ttsRes.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to synthesize voice');
        }

        const { audio: base64Audio } = await ttsRes.json();
        if (!base64Audio) throw new Error("No audio data received from neural core.");

        const audioBuffer = await decodeAudioData(
          decodeBase64(base64Audio),
          audioCtxRef.current,
          24000,
          1
        );

        setLastAudioBuffer(audioBuffer);

        if (!gainNodeRef.current || gainNodeRef.current.context !== audioCtxRef.current) {
          gainNodeRef.current = audioCtxRef.current.createGain();
          gainNodeRef.current.connect(audioCtxRef.current.destination);
        }
        const volState = getVolumeState();
        gainNodeRef.current.gain.value = volState.muted ? 0 : volState.volume / 100;

        const source = audioCtxRef.current.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gainNodeRef.current);
        
        if (isAnyYouTubePlaying()) {
          dispatchYouTubeDuck(0.12);
        }
        source.start(0);
        setIsPlaying(true);
        setIsGenerating(false);
        
        audioSourcesRef.current.push(source);
        source.onended = () => {
          setIsPlaying(false);
          audioSourcesRef.current = audioSourcesRef.current.filter(s => s !== source);
          dispatchYouTubeDuck(null);
        };

      } catch (err: any) {
        if (attempt < maxRetries && (err.toString().includes("CANCELLED") || err.toString().includes("INTERNAL"))) {
          attempt++;
          console.warn(`Soulful Voice Error (attempt ${attempt}). Retrying...`);
          await new Promise(resolve => setTimeout(resolve, 1000));
          return performSpeak();
        }
        console.error('Soulful Voice Error:', err);
        setIsPlaying(false);
      } finally {
        setIsGenerating(false);
      }
    };

    await performSpeak();
  };

  const handleDownload = () => {
    if (!lastAudioBuffer) return;
    const blob = audioBufferToWav(lastAudioBuffer);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexa-soul-voice.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleSpeak}
        disabled={isGenerating}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all border ${
          isPlaying 
            ? 'bg-red-500/20 border-red-500/50 text-red-400' 
            : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-400 border-neutral-700/50'
        } text-[10px] font-bold uppercase tracking-wider`}
        title="Listen to Nexa"
      >
        {isGenerating ? (
          <><div className="w-3 h-3 border-2 border-white/20 border-t-white rounded-full animate-spin"></div> Sensing</>
        ) : isPlaying ? (
          <><svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg> Stop</>
        ) : (
          <><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg> Listen</>
        )}
      </button>

      {lastAudioBuffer && (
        <button
          onClick={handleDownload}
          className="p-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 transition-all"
          title="Download Voice (WAV)"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
        </button>
      )}
    </div>
  );
};

const PDFButton: React.FC<{ content: string }> = ({ content }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [savedPdf, setSavedPdf] = useState(false);

  const handlePDF = async () => {
    setIsGenerating(true);
    try {
      await downloadMarkdownAsPdf({
        title: 'SUPER NEXA | SOULFUL INSIGHT',
        content,
        filename: 'nexa-soul-insight.pdf',
      });
      setSavedPdf(true);
      setTimeout(() => setSavedPdf(false), 2000);
    } catch (err) {
      console.error('PDF Generation Error:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePDF}
      disabled={isGenerating}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-neutral-700/50 transition-all text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
      title="Download as PDF"
    >
      {isGenerating ? (
        <div className="w-3 h-3 border-2 border-neutral-400/20 border-t-neutral-400 rounded-full animate-spin"></div>
      ) : (
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      )}
      {savedPdf ? 'Saved PDF' : 'PDF'}
    </button>
  );
};

const TableDownloadButton: React.FC<{ tableRef: React.RefObject<HTMLTableElement> }> = ({ tableRef }) => {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownload = async () => {
    if (!tableRef.current) return;
    setIsGenerating(true);
    try {
      await downloadTableElementAsPdf(tableRef.current, `nexa-timetable-${Date.now()}.pdf`);
    } catch (err) {
      console.error('Table Download Error:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={isGenerating}
      className="flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-all text-[9px] font-black uppercase tracking-widest shadow-lg shadow-blue-600/20 mb-2 cursor-pointer"
    >
      {isGenerating ? (
        <div className="w-3 h-3 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
      ) : (
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      )}
      Download Timetable
    </button>
  );
};

const CopyButton: React.FC<{ content: string; label?: string; dataTarget?: string }> = ({ content, label, dataTarget }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      data-nexa-target={dataTarget}
      className={`${label ? 'flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors text-neutral-300 hover:text-white border border-neutral-700/50' : 'absolute top-2 right-2 p-1.5 rounded-md bg-neutral-800/80 hover:bg-neutral-700 text-neutral-400 hover:text-white transition-all border border-neutral-700/50 opacity-0 group-hover/code:opacity-100 z-10'} flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider cursor-pointer`}
    >
      {copied ? (
        <><svg className="w-3.5 h-3.5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>Copied</>
      ) : (
        <><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>{label || 'Copy'}</>
      )}
    </button>
  );
};

const CodeBlockCard: React.FC<{ lang: string; codeString: string; children: React.ReactNode }> = ({
  lang,
  codeString,
  children,
}) => {
  const [downloaded, setDownloaded] = useState(false);
  const [pdfState, setPdfState] = useState<'idle' | 'converting' | 'done'>('idle');
  const [showVisualPreview, setShowVisualPreview] = useState(false);

  const inferredFilename = inferFilenameFromCode(codeString, lang);
  const isHtmlBlock =
    /^(?:html?|xhtml)$/i.test((lang || '').trim()) ||
    /\.(?:html?|xhtml)$/i.test(inferredFilename) ||
    isHtmlDocumentContent(codeString);
  const isSvgBlock =
    /^(?:svg)$/i.test((lang || '').trim()) ||
    /\.svg$/i.test(inferredFilename) ||
    /<svg\b[^>]*>[\s\S]*<\/svg>/i.test(codeString);
  const isCsvBlock = /^(?:csv)$/i.test((lang || '').trim()) || /\.csv$/i.test(inferredFilename);
  const isJsonBlock = /^(?:json)$/i.test((lang || '').trim()) || /\.json$/i.test(inferredFilename);

  const inlinePreviewHtml = React.useMemo(() => {
    if (isSvgBlock) return buildSvgPreviewHtml(codeString);
    if (isCsvBlock) return buildCsvOrJsonChartPreviewHtml(codeString, 'csv');
    if (isJsonBlock) return buildCsvOrJsonChartPreviewHtml(codeString, 'json');
    return null;
  }, [codeString, isSvgBlock, isCsvBlock, isJsonBlock]);

  const handleDownloadFile = () => {
    downloadCodeFiles([{ filename: inferredFilename, code: codeString }]);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  const handleDownloadHtmlPdf = async () => {
    if (pdfState === 'converting') return;
    setPdfState('converting');
    try {
      await downloadHtmlAsPdf({ html: codeString, filename: inferredFilename });
      setPdfState('done');
      setTimeout(() => setPdfState('idle'), 2200);
    } catch (err) {
      console.error('HTML to PDF export error:', err);
      setPdfState('idle');
    }
  };

  const handleConnectVSCode = () => {
    navigator.clipboard?.writeText(codeString).catch(() => {});
  };

  return (
    <div className="relative group/code my-6 rounded-2xl border border-neutral-800/50 bg-[#0a0a0a] overflow-hidden shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#1a1a1a] border-b border-neutral-800/50">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/40"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/40"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/40"></div>
          </div>
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-500 ml-2">{lang}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {inlinePreviewHtml && (
            <button
              type="button"
              onClick={() => setShowVisualPreview((prev) => !prev)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                showVisualPreview
                  ? 'bg-emerald-600/30 border-emerald-500/50 text-emerald-200'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
              }`}
            >
              {showVisualPreview ? 'Show Code' : isSvgBlock ? 'Preview SVG' : 'Preview Chart'}
            </button>
          )}
          {isSvgBlock && (
            <button
              type="button"
              onClick={() => void downloadSvgAsPng(codeString, inferredFilename)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider text-emerald-300 hover:text-white transition-all cursor-pointer"
              title="Export SVG to PNG"
            >
              PNG
            </button>
          )}
          <CopyButton content={codeString} label="Copy Code" dataTarget="vscode-copy-button" />
          {isHtmlBlock && (
            <button
              type="button"
              onClick={handleDownloadHtmlPdf}
              disabled={pdfState === 'converting'}
              data-nexa-target="html-pdf-button"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 text-[10px] font-bold uppercase tracking-wider text-rose-200 hover:text-white transition-all cursor-pointer disabled:opacity-60"
              title="Convert this HTML into PDF with exact content & download"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              {pdfState === 'converting' ? 'Converting...' : pdfState === 'done' ? 'PDF Saved' : 'Download PDF'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadFile}
            data-nexa-target="vscode-save-button"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider text-emerald-300 hover:text-white transition-all cursor-pointer"
            title="Download file directly"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {downloaded ? 'Downloaded' : 'Download Files'}
          </button>
          <a
            href="vscode:"
            onClick={handleConnectVSCode}
            data-nexa-target="vscode-open-button"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/30 text-[10px] font-bold uppercase tracking-wider text-sky-300 hover:text-white transition-all"
            title="Connect to VS Code on Desktop"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            Connect to VS Code
          </a>
        </div>
      </div>
      {showVisualPreview && inlinePreviewHtml ? (
        <div className="p-3 bg-[#090d14]">
          <iframe
            title={`Preview ${inferredFilename}`}
            srcDoc={inlinePreviewHtml}
            sandbox=""
            className="w-full h-[320px] rounded-xl border border-white/10 bg-[#090d14]"
          />
        </div>
      ) : (
        <pre className="p-5 overflow-x-auto font-mono text-[13px] leading-relaxed custom-scrollbar">{children}</pre>
      )}
    </div>
  );
};

const HtmlFileCard: React.FC<{ htmlFile: { name: string; content: string } }> = ({ htmlFile }) => {
  const [pdfStatus, setPdfStatus] = useState<'idle' | 'converting' | 'done' | 'error'>('idle');
  const [showSource, setShowSource] = useState(false);

  const lineCount = htmlFile.content.split(/\r?\n/).length;
  const sizeKb = Math.max(1, Math.round(new Blob([htmlFile.content]).size / 1024));

  const handleConvertPdf = async () => {
    if (pdfStatus === 'converting') return;
    setPdfStatus('converting');
    try {
      await downloadHtmlAsPdf({ html: htmlFile.content, filename: htmlFile.name });
      setPdfStatus('done');
      setTimeout(() => setPdfStatus('idle'), 2400);
    } catch (err) {
      console.error('HTML file to PDF failed:', err);
      setPdfStatus('error');
      setTimeout(() => setPdfStatus('idle'), 2600);
    }
  };

  return (
    <div className="my-3 rounded-2xl border border-rose-500/25 bg-[#10121a] overflow-hidden shadow-xl max-w-xl">
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-rose-600/15 via-indigo-950/25 to-transparent border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-white truncate">{htmlFile.name}</p>
          <p className="text-[11px] text-neutral-400 tabular-nums">
            HTML Document · {lineCount} lines · {sizeKb} KB
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleConvertPdf}
            disabled={pdfStatus === 'converting'}
            data-nexa-target="html-file-convert-pdf"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {pdfStatus === 'converting'
              ? 'Converting PDF...'
              : pdfStatus === 'done'
              ? 'PDF Downloaded'
              : pdfStatus === 'error'
              ? 'Retry PDF'
              : 'Convert to PDF'}
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(htmlFile.name || 'document.html', htmlFile.content, 'text/html;charset=utf-8')}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            HTML
          </button>
          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            {showSource ? 'Hide Source' : 'View Source'}
          </button>
        </div>
      </div>
      {showSource && (
        <pre className="p-3.5 max-h-64 overflow-auto font-mono text-[11.5px] leading-relaxed text-sky-100 bg-[#07090f] custom-scrollbar">
          {htmlFile.content}
        </pre>
      )}
    </div>
  );
};

const ImageDisplay: React.FC<{ data: string }> = ({ data }) => {
  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${data}`;
    link.download = `nexa-art.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="relative group/image my-6 rounded-2xl overflow-hidden border border-neutral-800 bg-black shadow-2xl max-w-xl animate-in zoom-in-95 duration-500">
      <img src={`data:image/png;base64,${data}`} alt="Vision" className="w-full h-auto" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover/image:opacity-100 transition-opacity flex items-end justify-end p-4">
        <button
          onClick={handleDownload}
          className="px-4 py-2 bg-white text-black rounded-xl text-xs font-black uppercase tracking-wider shadow-xl hover:scale-105 transition-transform flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          Capture Art
        </button>
      </div>
    </div>
  );
};

const extractTextFromChildren = (children: React.ReactNode): string => {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(extractTextFromChildren).join('');
  if (React.isValidElement(children)) {
    return extractTextFromChildren((children.props as any)?.children);
  }
  return '';
};

const MarkdownTable: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const tableRef = useRef<HTMLTableElement>(null);
  return (
    <div className="my-6 overflow-x-auto">
      <TableDownloadButton tableRef={tableRef} />
      <table ref={tableRef} className="min-w-full border-collapse border border-neutral-800 bg-neutral-900/50 rounded-xl overflow-hidden">
        {children}
      </table>
    </div>
  );
};

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

interface ChatMessageItemProps {
  message: Message;
  loadingPhase?: string;
  inlinePlayer?: { loading: boolean; error?: string; video?: YouTubeVideoInfo; alternates?: YouTubeVideoInfo[] };
  inlineWebsite?: { loading: boolean; error?: string; site?: WebsiteInfo };
  autoPlayMessageId: string | null;
  suppressYouTubeAutoPlay: boolean;
  onPlayYouTubeLink: (messageId: string, href: string, label?: string) => void;
  onOpenWebsiteLink: (messageId: string, href: string) => void;
  onClearInlinePlayer: (messageId: string) => void;
  onClearInlineWebsite: (messageId: string) => void;
  onDeleteYouTube?: (messageId: string, partIndex: number) => void;
  onDeleteWebsite?: (messageId: string, partIndex: number) => void;
  onUpdateExamQuiz?: (messageId: string, partIndex: number, updatedQuiz: ExamQuizData) => void;
  onAskFollowUp?: (prompt: string) => void;
  onOpenPodcastForText?: (text: string) => void;
}

const ChatMessageItem: React.FC<ChatMessageItemProps> = React.memo(({
  message,
  loadingPhase,
  inlinePlayer,
  inlineWebsite,
  autoPlayMessageId,
  suppressYouTubeAutoPlay,
  onPlayYouTubeLink,
  onOpenWebsiteLink,
  onClearInlinePlayer,
  onClearInlineWebsite,
  onDeleteYouTube,
  onDeleteWebsite,
  onUpdateExamQuiz,
  onAskFollowUp,
  onOpenPodcastForText,
}) => {
  const textContent = message.parts.map(p => p.text || '').join('');
  const hasMediaOrCard = message.parts.some(p => Boolean(p.youtube || p.website || p.actionCard || p.examQuiz || p.image));
  const isActivelyGenerating = Boolean(message.isGenerating);
  const isWaitingForFirstToken = isActivelyGenerating && !textContent.trim() && !hasMediaOrCard;

  const markdownComponents = React.useMemo(() => ({
    p({children}: any) { return <p className="mb-4 last:mb-0">{children}</p>; },
    a({ href, children, ...props }: any) {
      if (href && isYouTubeUrl(href)) {
        const linkLabel = extractTextFromChildren(children);
        return (
          <span className="inline-flex items-center gap-1.5 flex-wrap align-middle">
            <button
              type="button"
              onClick={() => onPlayYouTubeLink(message.id, href, linkLabel)}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 hover:text-white border border-red-500/30 text-xs font-semibold transition-all cursor-pointer"
              title="Play this YouTube video right here"
            >
              <svg className="w-3.5 h-3.5 text-red-400 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
              <span>{children}</span>
            </button>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-neutral-400 hover:text-blue-400 underline underline-offset-2"
              title="Open in new YouTube tab"
              {...props}
            >
              ↗
            </a>
          </span>
        );
      }
      if (href && /^https?:\/\//i.test(href)) {
        return (
          <span className="inline-flex items-center gap-1.5 flex-wrap align-middle">
            <button
              type="button"
              onClick={() => onOpenWebsiteLink(message.id, href)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 hover:text-white border border-blue-500/30 text-xs font-semibold transition-all cursor-pointer"
              title="Open website inside Super Nexa"
            >
              <span>{children}</span>
            </button>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-neutral-400 hover:text-blue-400 underline underline-offset-2"
              title="Open in new browser tab"
              {...props}
            >
              ↗
            </a>
          </span>
        );
      }
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:text-blue-300 underline underline-offset-4"
          {...props}
        >
          {children}
        </a>
      );
    },
    table({children}: any) {
      return <MarkdownTable>{children}</MarkdownTable>;
    },
    th({children}: any) { return <th className="border border-neutral-800 bg-neutral-800/50 px-4 py-3 text-left text-[11px] font-black uppercase tracking-widest text-blue-400">{children}</th>; },
    td({children}: any) { return <td className="border border-neutral-800 px-4 py-3 text-[13px] text-neutral-300">{children}</td>; },
    code({children, className, ...props}: any) {
      return <code className="bg-neutral-800/80 px-1.5 py-0.5 rounded text-xs text-blue-300 font-mono" {...props}>{children}</code>;
    },
    pre({children}: any) {
      const childArray = React.Children.toArray(children);
      const codeChild: any = childArray[0];
      const className = codeChild?.props?.className || '';
      const lang = className.replace('language-', '') || 'code';
      const isPdf = className.includes('language-pdf');
      
      const codeString = React.Children.toArray(codeChild?.props?.children || []).join('');
      
      if (isPdf) {
        return (
          <div className="my-6 p-6 border border-neutral-800 rounded-2xl bg-[#0f0f0f] flex flex-col items-center justify-center gap-4 shadow-2xl">
            <div className="text-sm font-medium text-neutral-300">Your PDF document is ready</div>
            <PDFButton content={codeString} />
          </div>
        );
      }

      return <CodeBlockCard lang={lang} codeString={codeString}>{children}</CodeBlockCard>;
    }
  }), [message.id, onPlayYouTubeLink, onOpenWebsiteLink]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.3,
        ease: [0.23, 1, 0.32, 1],
        opacity: { duration: 0.25 }
      }}
      className={`group/msg w-full py-4 sm:py-8 transition-colors border-b border-neutral-800/10 ${
        message.role === 'assistant' ? 'bg-white/[0.02]' : ''
      }`}
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6 flex gap-3 sm:gap-6">
        <motion.div
          initial={{ scale: 0.85 }}
          animate={{ scale: 1 }}
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex-shrink-0 flex items-center justify-center mt-0.5 relative ${
            message.role === 'assistant'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-neutral-800 text-neutral-400'
          }`}
        >
          {message.role === 'assistant' && isActivelyGenerating && (
            <span className="absolute -inset-0.5 rounded-lg bg-blue-400/35 animate-ping pointer-events-none" />
          )}
          {message.role === 'assistant' ? (
            <svg className="w-5 h-5 relative z-10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71L12 2z" /></svg>
          ) : (
            <span className="text-[10px] font-black">YOU</span>
          )}
        </motion.div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1.5 gap-3">
            <div className="flex items-center gap-2.5">
              <span className={`text-[11px] font-bold uppercase tracking-widest ${message.role === 'assistant' ? 'text-blue-400' : 'text-neutral-500'}`}>
                {message.role === 'assistant' ? 'SUPER NEXA' : 'HUMAN'}
              </span>
              {message.role === 'assistant' && isActivelyGenerating && (
                <span
                  aria-hidden="true"
                  className="relative flex h-2 w-2"
                >
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-400" />
                </span>
              )}
            </div>
            {message.role === 'assistant' && !isActivelyGenerating && (
              <div className="flex items-center gap-2 opacity-0 group-hover/msg:opacity-100 transition-all">
                <VoiceButton content={textContent} />
                {onOpenPodcastForText && textContent.trim().length > 20 && (
                  <button
                    type="button"
                    onClick={() => onOpenPodcastForText(textContent)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-indigo-300 hover:text-white border border-neutral-700/50 transition-all text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                    title="Convert this response to a 2-speaker study podcast"
                  >
                    Podcast
                  </button>
                )}
                <PDFButton content={textContent} />
                <CopyButton content={textContent} label="Resonate" />
              </div>
            )}
          </div>
          <div className="prose prose-neutral prose-invert max-w-none message-content leading-relaxed text-neutral-300/90">
            {isWaitingForFirstToken ? (
              <div className="flex items-center gap-3 py-1.5 text-neutral-300">
                <span className="relative flex h-3.5 w-3.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-60" />
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.85)]" />
                </span>
                <span className="text-sm text-blue-300/90 font-medium">
                  {loadingPhase || 'Thinking & writing response...'}
                </span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 nexa-writing-dot-1" />
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 nexa-writing-dot-2" />
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 nexa-writing-dot-3" />
                </span>
              </div>
            ) : (
              message.parts.map((part, i) => {
                const isLastPart = i === message.parts.length - 1;
                const showLiveCursor = isActivelyGenerating && isLastPart;
                return (
                  <div key={i}>
                    {part.text && (
                      <div className={showLiveCursor ? 'typing-effect' : ''}>
                        <ReactMarkdown
                          remarkPlugins={REMARK_PLUGINS}
                          rehypePlugins={REHYPE_PLUGINS}
                          components={markdownComponents}
                        >
                          {formatMathMarkdown(part.text)}
                        </ReactMarkdown>
                      </div>
                    )}
                    {part.youtube && (
                      <YouTubePlayer
                        video={part.youtube}
                        alternates={part.youtubeAlternates}
                        autoPlay={!suppressYouTubeAutoPlay && message.id === autoPlayMessageId}
                        onDelete={onDeleteYouTube ? () => onDeleteYouTube(message.id, i) : undefined}
                      />
                    )}
                    {part.website && (
                      <WebsiteViewer
                        site={part.website}
                        autoPlay={!suppressYouTubeAutoPlay && message.id === autoPlayMessageId}
                        onDelete={onDeleteWebsite ? () => onDeleteWebsite(message.id, i) : undefined}
                      />
                    )}
                    {part.actionCard && <ActionCard card={part.actionCard} />}
                    {part.examQuiz && (
                      <ExamQuizCard
                        quiz={part.examQuiz}
                        onUpdateQuiz={
                          onUpdateExamQuiz
                            ? (updatedQuiz) => onUpdateExamQuiz(message.id, i, updatedQuiz)
                            : undefined
                        }
                        onAskFollowUp={onAskFollowUp}
                      />
                    )}
                    {part.htmlFile && <HtmlFileCard htmlFile={part.htmlFile} />}
                    {part.image && <ImageDisplay data={part.image} />}
                  </div>
                );
              })
            )}
          </div>
          {inlinePlayer && (
            <div className="mt-3">
              {inlinePlayer.loading && (
                <div className="flex items-center gap-2 text-xs text-red-300 bg-red-950/30 border border-red-500/20 rounded-xl px-4 py-3">
                  <div className="w-3.5 h-3.5 border-2 border-red-400/30 border-t-red-400 rounded-full animate-spin" />
                  <span>Loading YouTube player...</span>
                </div>
              )}
              {inlinePlayer.error && (
                <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-500/20 rounded-xl px-4 py-3">
                  {inlinePlayer.error}
                </div>
              )}
              {inlinePlayer.video && (
                <YouTubePlayer
                  video={inlinePlayer.video}
                  alternates={inlinePlayer.alternates}
                  autoPlay={!suppressYouTubeAutoPlay}
                  onClose={() => onClearInlinePlayer(message.id)}
                />
              )}
            </div>
          )}
          {inlineWebsite && (
            <div className="mt-3">
              {inlineWebsite.loading && (
                <div className="flex items-center gap-2 text-xs text-blue-300 bg-blue-950/30 border border-blue-500/20 rounded-xl px-4 py-3">
                  <div className="w-3.5 h-3.5 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin" />
                  <span>Opening website inside Super Nexa...</span>
                </div>
              )}
              {inlineWebsite.error && (
                <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-500/20 rounded-xl px-4 py-3">
                  {inlineWebsite.error}
                </div>
              )}
              {inlineWebsite.site && (
                <WebsiteViewer
                  site={inlineWebsite.site}
                  autoPlay
                  onClose={() => onClearInlineWebsite(message.id)}
                />
              )}
            </div>
          )}

          {message.sources && message.sources.length > 0 && (
            <div className="mt-8 flex flex-col gap-3 pt-6 border-t border-neutral-800/30">
              <div className="text-[10px] font-black text-neutral-500 uppercase tracking-[0.2em] mb-1">Neural Citations</div>
              <div className="flex flex-wrap gap-2">
                {message.sources.map((source, idx) => {
                  const isYtSource = source.uri && isYouTubeUrl(source.uri);
                  return (
                    <div key={idx} className="flex items-center gap-1">
                      {isYtSource && source.uri ? (
                        <button
                          type="button"
                          onClick={() => onPlayYouTubeLink(message.id, source.uri!, source.title)}
                          className="flex items-center gap-1 text-[11px] bg-red-600/20 hover:bg-red-600/35 text-red-300 hover:text-white px-2.5 py-2 rounded-xl border border-red-500/30 transition-all"
                          title="Play in Super Nexa"
                        >
                          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                          <span className="font-bold">Play</span>
                        </button>
                      ) : source.uri ? (
                        <button
                          type="button"
                          onClick={() => onOpenWebsiteLink(message.id, source.uri!)}
                          className="flex items-center gap-1 text-[11px] bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 hover:text-white px-2.5 py-2 rounded-xl border border-blue-500/30 transition-all"
                          title="Open inside Super Nexa"
                        >
                          <span className="font-bold">Open</span>
                        </button>
                      ) : null}
                      <a
                        href={source.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group/source flex items-center gap-2 text-[11px] bg-white/[0.03] hover:bg-white/[0.08] text-neutral-400 hover:text-blue-400 px-3.5 py-2 rounded-xl border border-white/[0.05] hover:border-blue-500/30 transition-all duration-300 shadow-lg hover:shadow-blue-500/5"
                      >
                        <svg className="w-3.5 h-3.5 opacity-40 group-hover/source:opacity-100 transition-opacity" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.172 13.828a4 4 0 015.656 0l4-4a4 4 0 11-5.656-5.656l-1.102 1.101" />
                        </svg>
                        <span className="max-w-[200px] truncate font-medium">{source.title || 'Source'}</span>
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
});

const ChatWindow: React.FC<ChatWindowProps> = React.memo(({
  messages,
  loadingPhase,
  onDeleteYouTube,
  onDeleteWebsite,
  onComposeSong,
  onUpdateExamQuiz,
  onAskFollowUp,
  onOpenPodcastForText,
  autoPlayMessageId = null,
  suppressYouTubeAutoPlay = false,
}) => {
  const [inlinePlayers, setInlinePlayers] = useState<
    Record<string, { loading: boolean; error?: string; video?: YouTubeVideoInfo; alternates?: YouTubeVideoInfo[] }>
  >({});
  const [inlineWebsites, setInlineWebsites] = useState<
    Record<string, { loading: boolean; error?: string; site?: WebsiteInfo }>
  >({});

  const handleOpenWebsiteLink = React.useCallback(async (messageId: string, href: string) => {
    setInlineWebsites((prev) => ({
      ...prev,
      [messageId]: { loading: true },
    }));
    try {
      const response = await fetch('/api/website/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: href }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.site) {
        setInlineWebsites((prev) => ({
          ...prev,
          [messageId]: { loading: false, site: data.site },
        }));
        return;
      }
      setInlineWebsites((prev) => ({
        ...prev,
        [messageId]: { loading: false, error: data?.error || 'Could not open website preview here.' },
      }));
    } catch {
      setInlineWebsites((prev) => ({
        ...prev,
        [messageId]: { loading: false, error: 'Could not reach website preview service.' },
      }));
    }
  }, []);

  const handlePlayYouTubeLink = React.useCallback(async (messageId: string, href: string, label?: string) => {
    setInlinePlayers((prev) => ({
      ...prev,
      [messageId]: { loading: true },
    }));

    try {
      const searchQueryFromUrl = extractYouTubeSearchQuery(href);
      const fallbackQuery = searchQueryFromUrl || (label && !label.startsWith('http') ? label : '') || '';
      const response = await fetch('/api/youtube/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: href,
          query: fallbackQuery,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data?.video?.videoId) {
          setInlinePlayers((prev) => ({
            ...prev,
            [messageId]: {
              loading: false,
              video: data.video,
              alternates: data.alternates || [],
            },
          }));
          return;
        }
      }

      // Direct fallback if URL already has a valid videoId
      const directId = extractYouTubeVideoId(href);
      if (directId) {
        setInlinePlayers((prev) => ({
          ...prev,
          [messageId]: {
            loading: false,
            video: {
              videoId: directId,
              title: label || 'YouTube Video',
              url: `https://www.youtube.com/watch?v=${directId}`,
              embedUrl: `https://www.youtube.com/embed/${directId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
            },
          },
        }));
        return;
      }

      setInlinePlayers((prev) => ({
        ...prev,
        [messageId]: { loading: false, error: 'Unable to load embedded video. Try opening YouTube directly.' },
      }));
    } catch {
      const directId = extractYouTubeVideoId(href);
      if (directId) {
        setInlinePlayers((prev) => ({
          ...prev,
          [messageId]: {
            loading: false,
            video: {
              videoId: directId,
              title: label || 'YouTube Video',
              url: `https://www.youtube.com/watch?v=${directId}`,
              embedUrl: `https://www.youtube.com/embed/${directId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
            },
          },
        }));
      } else {
        setInlinePlayers((prev) => ({
          ...prev,
          [messageId]: { loading: false, error: 'Could not reach YouTube player service.' },
        }));
      }
    }
  }, []);

  const handleClearInlinePlayer = React.useCallback((messageId: string) => {
    setInlinePlayers((prev) => {
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }, []);

  const handleClearInlineWebsite = React.useCallback((messageId: string) => {
    setInlineWebsites((prev) => {
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }, []);

  return (
    <div className="w-full flex flex-col">
      <AnimatePresence initial={false}>
        {messages.map((message) => {
          const isWaiting = Boolean(
            message.isGenerating &&
            !message.parts.some(p => (p.text && p.text.trim().length > 0) || p.youtube || p.website || p.actionCard || p.examQuiz || p.image)
          );
          return (
            <ChatMessageItem
              key={message.id}
              message={message}
              loadingPhase={isWaiting ? loadingPhase : undefined}
              inlinePlayer={inlinePlayers[message.id]}
              inlineWebsite={inlineWebsites[message.id]}
              autoPlayMessageId={autoPlayMessageId}
              suppressYouTubeAutoPlay={suppressYouTubeAutoPlay}
              onPlayYouTubeLink={handlePlayYouTubeLink}
              onOpenWebsiteLink={handleOpenWebsiteLink}
              onClearInlinePlayer={handleClearInlinePlayer}
              onClearInlineWebsite={handleClearInlineWebsite}
              onDeleteYouTube={onDeleteYouTube}
              onDeleteWebsite={onDeleteWebsite}
              onUpdateExamQuiz={onUpdateExamQuiz}
              onAskFollowUp={onAskFollowUp}
              onOpenPodcastForText={onOpenPodcastForText}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
});

export default ChatWindow;