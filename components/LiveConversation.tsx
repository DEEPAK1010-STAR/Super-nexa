
import React, { useEffect, useRef, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Message, MessagePart } from '../types';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  Globe,
  Link2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  Paperclip,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AtomLogo } from './AtomLogo';
import { formatMathMarkdown } from '../utils/mathFormat';
import {
  downloadHtmlAsPdf,
  downloadMarkdownAsPdf,
  extractLatestHtmlForPdf,
  extractLatestTextForPdf,
  isHtmlDocumentContent,
  repairBrokenLatexControlChars,
} from '../utils/pdfExport';
import { YouTubePlayer } from './YouTubePlayer';
import { WebsiteViewer } from './WebsiteViewer';
import { ActionCard } from './ActionCard';
import {
  buildMailtoUrl,
  buildSmsUrl,
  buildTelUrl,
  buildVSCodeUri,
  buildWhatsAppAppUri,
  downloadCodeFiles,
  extractCodeFilesFromMessages,
  extractCodeFilesFromText,
  formatAllCodeFilesForClipboard,
  inferFilenameFromCode,
  NexaActionCard,
  triggerAnchorUri,
  VSCodeCodeFile,
} from '../utils/actionHub';
import {
  dispatchStopAll,
  dispatchYouTubeControl,
  dispatchYouTubeDuck,
  extractYouTubeSearchQuery,
  isAnyYouTubePlaying,
  isYouTubeUrl,
  NEXA_STOP_ALL_EVENT,
  NEXA_YOUTUBE_PLAYING_EVENT,
  YouTubeControlAction,
  YouTubeVideoInfo,
} from '../utils/youtube';
import { hasNexaWakeWord } from '../utils/voiceSettings';
import {
  dispatchWebsiteControl,
  dispatchPlatformSearch,
  dispatchWebsiteTab,
  isAnyWebsiteAudioPlaying,
  NEXA_WEBSITE_AUDIO_PLAYING_EVENT,
  WebsiteControlAction,
  WebsiteInfo,
} from '../utils/website';
import { buildPlatformTargetUrl, findMatchingPlatform } from '../utils/platforms';
import {
  adjustMasterVolume,
  getVolumeState,
  NEXA_VOLUME_EVENT,
  VolumeState,
} from '../utils/audioControl';
import {
  dispatchSystemControl,
  launchDesktopProtocol,
  pickLocalFilesWithPermission,
  readClipboardWithPermission,
  requestDesktopNotificationPermission,
  requestGeolocationPermission,
  sendPCBridgeCommand,
  WorkspaceTarget,
} from '../utils/computerControl';
import { clearUIElement, clickUIElement, typeIntoUIElement } from '../utils/uiCommander';

// --- Markdown Code Block with Copy & Download ---
const ArtifactCodeBlock: React.FC<{ lang: string; codeString: string; children: React.ReactNode }> = ({
  lang,
  codeString,
  children,
}) => {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const inferredFilename = useMemo(() => inferFilenameFromCode(codeString, lang), [codeString, lang]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    downloadCodeFiles([{ filename: inferredFilename, code: codeString }]);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 1800);
  };

  return (
    <div className="my-3 rounded-xl border border-white/10 bg-[#070a12] overflow-hidden not-prose">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white/[0.04] border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-mono text-neutral-300 truncate">
            {inferredFilename || lang || 'code'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] font-bold text-neutral-200 whitespace-nowrap cursor-pointer transition-colors"
            title="Copy this code block"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/30 text-[10px] font-bold text-sky-200 whitespace-nowrap cursor-pointer transition-colors"
            title={`Download ${inferredFilename}`}
          >
            {downloaded ? <Check className="w-3 h-3 text-emerald-400" /> : <Download className="w-3 h-3" />}
            <span>{downloaded ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-[12px] leading-relaxed text-sky-100 custom-scrollbar m-0">
        {children}
      </pre>
    </div>
  );
};

// --- Typewriter Component ---
const TypewriterMarkdown: React.FC<{ content: string; speed?: number }> = ({ content, speed = 8 }) => {
  const [displayedContent, setDisplayedContent] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    setDisplayedContent('');
    setCurrentIndex(0);
  }, [content]);

  useEffect(() => {
    if (currentIndex < content.length) {
      const timeout = setTimeout(() => {
        const remaining = content.length - currentIndex;
        const stepSize = content.includes('```') || content.length > 450
          ? Math.min(remaining, Math.max(8, Math.ceil(remaining / 25)))
          : Math.min(remaining, 4);
        setDisplayedContent(prev => prev + content.substr(currentIndex, stepSize));
        setCurrentIndex(prev => prev + stepSize);
      }, speed);
      return () => clearTimeout(timeout);
    }
  }, [content, currentIndex, speed]);

  const markdownComponents = useMemo(
    () => ({
      a({ href, children, ...props }: any) {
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
      code({ children, className, ...props }: any) {
        if (className && className.includes('language-')) {
          return (
            <code className={`${className} font-mono text-[12px] text-sky-100`} {...props}>
              {children}
            </code>
          );
        }
        return (
          <code className="bg-white/10 px-1.5 py-0.5 rounded text-[12px] text-sky-300 font-mono" {...props}>
            {children}
          </code>
        );
      },
      pre({ children }: any) {
        const childArray = React.Children.toArray(children);
        const codeChild: any = childArray[0];
        const className = codeChild?.props?.className || '';
        const lang = className.replace('language-', '') || 'code';
        const codeString = React.Children.toArray(codeChild?.props?.children || []).join('');
        return (
          <ArtifactCodeBlock lang={lang} codeString={codeString}>
            {children}
          </ArtifactCodeBlock>
        );
      },
    }),
    []
  );

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={markdownComponents}
    >
      {formatMathMarkdown(displayedContent)}
    </ReactMarkdown>
  );
};

// --- Interfaces ---

interface Artifact {
  id: string;
  title: string;
  content: string;
  type: string;
  timestamp: number;
  youtube?: YouTubeVideoInfo;
  youtubeAlternates?: YouTubeVideoInfo[];
  website?: WebsiteInfo;
  actionCard?: NexaActionCard;
  url?: string;
  sender?: 'nexa' | 'user';
  imagePreview?: string;
  attachedFiles?: Array<{ name: string; size: number; mimeType: string }>;
}

interface HubAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64?: string;
  textContent?: string;
  isImage: boolean;
}

interface LogEntry {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error' | 'neural';
  timestamp: number;
}

interface LiveConversationProps {
  onClose: () => void;
  history: Message[];
  retainedMemorySummary?: string;
  onPostToChat: (content: string, extraParts?: MessagePart[]) => void;
  onDeleteLatestYouTube?: () => void;
  onComposeSong?: (prompt: string, lyrics?: string, autoStart?: boolean) => void;
  userEmail?: string | null;
  isCreatorVerified?: boolean;
}

export const LiveConversation: React.FC<LiveConversationProps> = ({
  onClose,
  history,
  retainedMemorySummary,
  onPostToChat,
  onDeleteLatestYouTube,
  onComposeSong,
  userEmail,
  isCreatorVerified = false,
}) => {
  // State
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(true);
  const [isNexaSpeaking, setIsNexaSpeaking] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [isArtifactExpanded, setIsArtifactExpanded] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [retryCount, setRetryCount] = useState(0);
  const [userVolume, setUserVolume] = useState(0);
  const [isGodMode, setIsGodMode] = useState(false);
  const [godModeTimeLeft, setGodModeTimeLeft] = useState(0);
  const [isYouTubePlaying, setIsYouTubePlaying] = useState<boolean>(() => isAnyYouTubePlaying());
  const [isWebsiteAudioPlaying, setIsWebsiteAudioPlaying] = useState<boolean>(() => isAnyWebsiteAudioPlaying());
  const [isWakeWordDuckActive, setIsWakeWordDuckActive] = useState(false);
  const [artifactPdfState, setArtifactPdfState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [artifactCopied, setArtifactCopied] = useState(false);
  const [hubInput, setHubInput] = useState('');
  const [hubAttachments, setHubAttachments] = useState<HubAttachment[]>([]);
  const [includeActiveArtifactContext, setIncludeActiveArtifactContext] = useState(false);
  const [isHubSending, setIsHubSending] = useState(false);
  const hubFileInputRef = useRef<HTMLInputElement | null>(null);

  const isMediaPlaying = isYouTubePlaying || isWebsiteAudioPlaying;

  // God mode timer
  useEffect(() => {
    if (isGodMode && godModeTimeLeft > 0) {
      const timer = setInterval(() => {
        setGodModeTimeLeft(prev => {
          if (prev <= 1) {
            setIsGodMode(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [isGodMode, godModeTimeLeft]);

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const audioContexts = useRef<{ input?: AudioContext; output?: AudioContext }>({});
  const outputGainNodeRef = useRef<GainNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const nextAudioStartTime = useRef<number>(0);
  const audioSources = useRef<Set<AudioBufferSourceNode>>(new Set());
  const videoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isCameraOffRef = useRef(isCameraOff);
  const isScreenSharingRef = useRef(isScreenSharing);
  const isMutedRef = useRef(isMuted);
  const isMediaPlayingRef = useRef(isMediaPlaying);
  const isNexaSpeakingRef = useRef(isNexaSpeaking);
  const isUserSpeakingRef = useRef(isUserSpeaking);
  const ambientFloorRef = useRef<number>(0.005);
  const pcmRingBufferRef = useRef<string[]>([]);
  const speechHangoverUntilRef = useRef<number>(0);
  const consecutiveSpeechFramesRef = useRef<number>(0);
  const userUtteranceBufferRef = useRef<string>('');
  const wakeWordHoldUntilRef = useRef<number>(0);
  const wakeWordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaDuckStartedAtRef = useRef<number>(0);
  const isWakeWordDuckActiveRef = useRef<boolean>(false);
  const artifactsRef = useRef<Artifact[]>([]);
  const activeArtifactIdRef = useRef<string | null>(activeArtifactId);
  const historyRef = useRef<Message[]>(history);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isIntentionalCloseRef = useRef<boolean>(false);

  // Sync refs
  useEffect(() => { isCameraOffRef.current = isCameraOff; }, [isCameraOff]);
  useEffect(() => { isScreenSharingRef.current = isScreenSharing; }, [isScreenSharing]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { isMediaPlayingRef.current = isMediaPlaying; }, [isMediaPlaying]);
  useEffect(() => { isNexaSpeakingRef.current = isNexaSpeaking; }, [isNexaSpeaking]);
  useEffect(() => { isUserSpeakingRef.current = isUserSpeaking; }, [isUserSpeaking]);
  useEffect(() => { isWakeWordDuckActiveRef.current = isWakeWordDuckActive; }, [isWakeWordDuckActive]);
  useEffect(() => { artifactsRef.current = artifacts; }, [artifacts]);
  useEffect(() => { activeArtifactIdRef.current = activeArtifactId; }, [activeArtifactId]);
  useEffect(() => { historyRef.current = history; }, [history]);

  const pushArtifact = (art: Artifact) => {
    artifactsRef.current = [art, ...artifactsRef.current];
    activeArtifactIdRef.current = art.id;
    setArtifacts((prev) => [art, ...prev.filter((p) => p.id !== art.id)]);
    setActiveArtifactId(art.id);
  };

  const extractArtifactExportPayload = (
    art: Artifact | undefined | null
  ): { kind: 'html' | 'markdown'; title: string; content: string; filename?: string } | null => {
    if (!art) return null;
    if (['youtube', 'website', 'link'].includes(art.type) && !art.actionCard) return null;
    if (art.actionCard?.kind === 'vscode') {
      const files =
        art.actionCard.files && art.actionCard.files.length > 0
          ? art.actionCard.files
          : art.actionCard.code
          ? [
              {
                filename: art.actionCard.filename || 'code.txt',
                language: art.actionCard.language || '',
                code: art.actionCard.code,
              },
            ]
          : [];
      const htmlFile = files.find(
        (f) =>
          /\.(?:html?|xhtml)$/i.test(f.filename || '') ||
          (f.language || '').toLowerCase() === 'html' ||
          isHtmlDocumentContent(f.code)
      );
      if (htmlFile?.code?.trim()) {
        return {
          kind: 'html',
          title: htmlFile.filename || art.title,
          content: htmlFile.code,
          filename: htmlFile.filename,
        };
      }
      if (files.length > 0) {
        const md = files
          .map((f) => `## ${f.filename}\n\`\`\`${f.language || ''}\n${f.code}\n\`\`\``)
          .join('\n\n');
        return {
          kind: 'markdown',
          title: art.actionCard.filename || art.title,
          content: md,
        };
      }
    }
    if (art.actionCard?.kind === 'email' && art.actionCard.body) {
      return {
        kind: 'markdown',
        title: art.actionCard.subject || art.title,
        content: `## ${art.actionCard.subject || 'Email Draft'}\n${art.actionCard.to ? `To: ${art.actionCard.to}\n` : ''}\n${art.actionCard.body}`,
      };
    }
    if (art.content?.trim()) {
      const cleaned = repairBrokenLatexControlChars(art.content).trim();
      if (isHtmlDocumentContent(cleaned)) {
        return {
          kind: 'html',
          title: art.title || 'HTML Document',
          content: cleaned,
          filename: `${(art.title || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'document'}.html`,
        };
      }
      return {
        kind: 'markdown',
        title: art.title || 'SUPER NEXA | DOCUMENT',
        content: cleaned,
      };
    }
    return null;
  };

  const handleDownloadActiveArtifactPdf = async (art: Artifact) => {
    if (artifactPdfState === 'saving') return;
    const payload = extractArtifactExportPayload(art);
    if (!payload) return;
    setArtifactPdfState('saving');
    try {
      if (payload.kind === 'html') {
        const res = await downloadHtmlAsPdf({
          html: payload.content,
          title: payload.title,
          filename: payload.filename || `${payload.title}.html`,
        });
        addLog(`Artifact HTML PDF Exported: ${res.filename} (${res.pageCount}p)`, 'success');
      } else {
        const asciiSlug = payload.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40);
        const res = await downloadMarkdownAsPdf({
          title: payload.title,
          content: payload.content,
          filename: `${asciiSlug || 'nexa-document'}.pdf`,
        });
        addLog(`Artifact PDF Exported: ${res.filename} (${res.pageCount}p)`, 'success');
      }
      setArtifactPdfState('saved');
      setTimeout(() => setArtifactPdfState('idle'), 2200);
    } catch (err) {
      console.error('Artifact Hub PDF export error:', err);
      addLog('Failed to export Artifact Hub PDF', 'error');
      setArtifactPdfState('idle');
    }
  };

  const getArtifactCopyText = (art: Artifact): string => {
    if (art.actionCard?.kind === 'vscode') {
      const files =
        art.actionCard.files && art.actionCard.files.length > 0
          ? art.actionCard.files
          : [{ filename: art.actionCard.filename, language: art.actionCard.language, code: art.actionCard.code }];
      return formatAllCodeFilesForClipboard(files);
    }
    if (art.actionCard?.kind === 'email') {
      return `Subject: ${art.actionCard.subject}\n${art.actionCard.to ? `To: ${art.actionCard.to}\n` : ''}\n${art.actionCard.body}`;
    }
    if (art.url && !art.content?.trim()) return art.url;
    return art.content || art.url || art.title;
  };

  const handleCopyArtifact = async (art: Artifact) => {
    try {
      const textToCopy = getArtifactCopyText(art);
      await navigator.clipboard?.writeText(textToCopy);
      setArtifactCopied(true);
      addLog(`Copied: ${art.title}`, 'success');
      setTimeout(() => setArtifactCopied(false), 1800);
    } catch {
      addLog('Clipboard permission required', 'error');
    }
  };

  const handleRemoveArtifact = (artId: string) => {
    const removed = artifactsRef.current.find((a) => a.id === artId);
    if (removed?.youtube) {
      dispatchYouTubeControl({ action: 'stop_all' });
      onDeleteLatestYouTube?.();
    }
    if (removed?.website) {
      dispatchWebsiteControl('stop');
    }
    setArtifacts((prev) => {
      const remaining = prev.filter((a) => a.id !== artId);
      if (activeArtifactIdRef.current === artId) {
        const nextId = remaining[0]?.id || null;
        activeArtifactIdRef.current = nextId;
        setActiveArtifactId(nextId);
      }
      artifactsRef.current = remaining;
      return remaining;
    });
  };

  const findArtifactForCommand = (titleOrQuery?: string, tabIndex?: number): Artifact | undefined => {
    const list = artifactsRef.current;
    if (list.length === 0) return undefined;

    if (typeof tabIndex === 'number' && Number.isFinite(tabIndex) && tabIndex >= 1) {
      const idx = Math.round(tabIndex) - 1;
      if (idx >= 0 && idx < list.length) {
        return list[idx];
      }
    }

    const q = (titleOrQuery || '').trim().toLowerCase();
    if (!q) return undefined;

    const exact = list.find((a) => a.title.toLowerCase() === q);
    if (exact) return exact;

    const sub = list.find(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.actionCard?.kind === 'vscode' &&
          ((a.actionCard.appName || '').toLowerCase().includes(q) ||
            (a.actionCard.filename || '').toLowerCase().includes(q))) ||
        (a.url || '').toLowerCase().includes(q)
    );
    if (sub) return sub;

    if (/\b(?:youtube|video|song|music|player)\b/i.test(q)) {
      const yt = list.find((a) => a.youtube || a.type === 'youtube');
      if (yt) return yt;
    }
    if (/\b(?:website|web|browser|site|page|link)\b/i.test(q)) {
      const web = list.find((a) => a.website || a.type === 'website' || a.type === 'link');
      if (web) return web;
    }
    if (/\b(?:code|app|project|vscode|script|html|file)\b/i.test(q)) {
      const code = list.find((a) => a.actionCard?.kind === 'vscode' || a.type === 'code');
      if (code) return code;
    }
    if (/\b(?:email|mail|gmail)\b/i.test(q)) {
      const mail = list.find((a) => a.actionCard?.kind === 'email');
      if (mail) return mail;
    }
    if (/\b(?:whatsapp|call|message|sms)\b/i.test(q)) {
      const comm = list.find((a) => a.actionCard?.kind === 'whatsapp' || a.actionCard?.kind === 'call');
      if (comm) return comm;
    }
    if (/\b(?:note|notes|document|doc|pdf|text)\b/i.test(q)) {
      const doc = list.find((a) => a.type === 'document');
      if (doc) return doc;
    }

    const words = q.split(/\s+/).filter((w) => w.length >= 2 && !['the', 'tab', 'from', 'artifact', 'hub', 'this', 'that'].includes(w));
    if (words.length > 0) {
      let best: { art: Artifact; score: number } | null = null;
      for (const a of list) {
        const hay = `${a.title} ${a.type} ${a.actionCard?.kind === 'vscode' ? a.actionCard.appName || '' : ''}`.toLowerCase();
        const score = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
        if (score > 0 && (!best || score > best.score)) {
          best = { art: a, score };
        }
      }
      if (best) return best.art;
    }

    return undefined;
  };

  const detectedHubUrl = useMemo(() => {
    const match = hubInput.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
    if (match?.[0]) return match[0];
    const domainMatch = hubInput.trim().match(/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i);
    return domainMatch ? `https://${domainMatch[0]}` : null;
  }, [hubInput]);

  const handleHubFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loaded: HubAttachment[] = [];
    for (const file of Array.from(fileList).slice(0, 6)) {
      const isImage = file.type.startsWith('image/');
      if (isImage) {
        const base64 = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = typeof reader.result === 'string' ? reader.result : '';
            resolve(raw.includes(',') ? raw.split(',')[1] : raw || undefined);
          };
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(file);
        });
        loaded.push({
          id: Math.random().toString(36),
          name: file.name,
          mimeType: file.type || 'image/png',
          size: file.size,
          base64,
          isImage: true,
        });
      } else {
        const textContent = await file.text().catch(() => '');
        loaded.push({
          id: Math.random().toString(36),
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          textContent: textContent.slice(0, 24000),
          isImage: false,
        });
      }
    }
    setHubAttachments((prev) => [...prev, ...loaded]);
    if (hubFileInputRef.current) hubFileInputRef.current.value = '';
  };

  const sendToLiveWs = (payload: Record<string, any>): boolean => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return false;
    }
    wsRef.current.send(JSON.stringify(payload));
    return true;
  };

  const handleSendFromArtifactHub = async (mode: 'send' | 'open_link' | 'build_app' = 'send') => {
    const rawText = hubInput.trim();
    const url = detectedHubUrl;
    if (!rawText && hubAttachments.length === 0) return;
    if (isHubSending) return;

    setIsHubSending(true);
    try {
      const activeArt = activeArtifactIdRef.current
        ? artifactsRef.current.find((a) => a.id === activeArtifactIdRef.current)
        : undefined;

      // Mode: Open link directly inside Artifact Hub & notify Nexa
      if (mode === 'open_link' && url) {
        if (isYouTubeUrl(url)) {
          try {
            const ytRes = await fetch('/api/youtube/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url, query: extractYouTubeSearchQuery(url) || url }),
            });
            if (ytRes.ok) {
              const data = await ytRes.json();
              if (data?.video?.videoId) {
                const art: Artifact = {
                  id: Math.random().toString(36),
                  title: data.video.title || 'YouTube Link',
                  content: rawText && rawText !== url ? rawText : `Opened YouTube link: **${data.video.title}**`,
                  type: 'youtube',
                  timestamp: Date.now(),
                  youtube: data.video,
                  youtubeAlternates: data.alternates || [],
                  url: data.video.url,
                  sender: 'user',
                };
                pushArtifact(art);
                onPostToChat(`Opened **${data.video.title}** from Artifact Hub:`, [
                  { youtube: data.video, youtubeAlternates: data.alternates || [] },
                ]);
                sendToLiveWs({
                  type: 'clientContent',
                  text: `[ARTIFACT HUB INPUT • YOUTUBE LINK OPENED] The user opened "${data.video.title}" (${data.video.url}) in Artifact Hub. Note from user: "${rawText}". Briefly acknowledge and be ready to control or discuss it.`,
                });
                setHubInput('');
                addLog(`Opened YouTube link: ${data.video.title}`, 'success');
                return;
              }
            }
          } catch (err) {
            console.warn('Hub YouTube resolve error:', err);
          }
        } else {
          try {
            const webRes = await fetch('/api/website/resolve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url, query: rawText }),
            });
            if (webRes.ok) {
              const data = await webRes.json();
              if (data?.site?.finalUrl) {
                const site: WebsiteInfo = data.site;
                const art: Artifact = {
                  id: Math.random().toString(36),
                  title: site.title || site.siteName || 'Website Link',
                  content: site.description || `Opened **${site.finalUrl}** inside Artifact Hub.`,
                  type: 'website',
                  timestamp: Date.now(),
                  website: site,
                  url: site.finalUrl,
                  sender: 'user',
                };
                pushArtifact(art);
                onPostToChat(`Opened **${site.title || site.finalUrl}** from Artifact Hub:`, [{ website: site }]);
                sendToLiveWs({
                  type: 'clientContent',
                  text: `[ARTIFACT HUB INPUT • LINK OPENED] The user opened "${site.title || site.finalUrl}" (${site.finalUrl}) in Artifact Hub.${site.description ? ` Summary: ${site.description.slice(0, 500)}` : ''} User note: "${rawText}". Acknowledge briefly and help them with this link.`,
                });
                setHubInput('');
                addLog(`Opened link: ${site.title || site.finalUrl}`, 'success');
                return;
              }
            }
          } catch (err) {
            console.warn('Hub website resolve error:', err);
          }
        }
      }

      // Build artifact entry & prompt for Nexa (supports text, links, code snippets, and attachments)
      const fileSections = hubAttachments
        .map((att) =>
          att.isImage
            ? `- Image: **${att.name}** (${Math.max(1, Math.round(att.size / 1024))} KB)`
            : `- File: **${att.name}** (${Math.max(1, Math.round(att.size / 1024))} KB)${
                att.textContent
                  ? `\n\`\`\`${inferFilenameFromCode(att.textContent, att.name.split('.').pop()).split('.').pop() || 'txt'}\n${att.textContent.slice(0, 8000)}\n\`\`\``
                  : ''
              }`
        )
        .join('\n');

      const artifactBodyParts = [
        rawText,
        fileSections,
      ].filter(Boolean);

      const firstImage = hubAttachments.find((a) => a.isImage && a.base64);
      const userArtTitle =
        mode === 'build_app'
          ? `Build Request`
          : url
          ? `Shared Link`
          : hubAttachments.length > 0
          ? `Shared: ${hubAttachments[0].name}`
          : rawText.split('\n')[0].slice(0, 32) || 'Hub Input';

      const userArt: Artifact = {
        id: Math.random().toString(36),
        title: userArtTitle,
        content: artifactBodyParts.join('\n\n') || 'Shared input with Nexa.',
        type: url ? 'link' : 'user_input',
        timestamp: Date.now(),
        url: url || undefined,
        sender: 'user',
        imagePreview: firstImage?.base64
          ? `data:${firstImage.mimeType};base64,${firstImage.base64}`
          : undefined,
        attachedFiles: hubAttachments.map((a) => ({
          name: a.name,
          size: a.size,
          mimeType: a.mimeType,
        })),
      };
      pushArtifact(userArt);

      const chatParts: MessagePart[] = hubAttachments
        .filter((a) => a.isImage && a.base64)
        .map((a) => ({ image: a.base64 }));
      onPostToChat(
        `**From Artifact Hub:**\n\n${artifactBodyParts.join('\n\n')}`,
        chatParts.length > 0 ? chatParts : undefined
      );

      // Construct prompt sent to Gemini Live session
      const contextRef =
        includeActiveArtifactContext && activeArt && activeArt.id !== userArt.id
          ? `\n\n[ACTIVE ARTIFACT CONTEXT: "${activeArt.title}"]\n${getArtifactCopyText(activeArt).slice(0, 6000)}`
          : '';

      const filesForModel = hubAttachments
        .filter((a) => !a.isImage && a.textContent)
        .map((a) => `File "${a.name}":\n${a.textContent!.slice(0, 8000)}`)
        .join('\n\n');

      const modeDirective =
        mode === 'build_app'
          ? '[ARTIFACT HUB INPUT • BUILD COMPLETE MULTI-FILE APP] Build or upgrade a complete, multi-file, runnable app based on this input using composeCodeInVSCode (populate files[] with all needed files).'
          : url
          ? '[ARTIFACT HUB INPUT • LINK SHARED] The user shared a link/URL from Artifact Hub. Open it with openWebsite/playYouTube if requested or analyze/use it to help them.'
          : '[ARTIFACT HUB INPUT] Respond helpfully aloud and use postToChat or composeCodeInVSCode (with complete files[]) if code/documents are needed.';

      const fullPromptToModel = [modeDirective, rawText, filesForModel, contextRef]
        .filter(Boolean)
        .join('\n\n');

      const imagePayloads = hubAttachments
        .filter((a) => a.isImage && a.base64)
        .map((a) => ({ data: a.base64!, mimeType: a.mimeType }));

      const sent = sendToLiveWs({
        type: 'clientContent',
        text: fullPromptToModel,
        attachments: imagePayloads,
        turnComplete: true,
      });

      addLog(
        sent ? 'Sent input to Nexa via Artifact Hub' : 'Saved in Artifact Hub (waiting for Live link)',
        sent ? 'success' : 'neural'
      );

      setHubInput('');
      setHubAttachments([]);
      setIncludeActiveArtifactContext(false);
    } finally {
      setIsHubSending(false);
    }
  };

  // Listen to shared YouTube & Website audio playing state from anywhere in the app
  useEffect(() => {
    const onYtPlaying = (ev: Event) => {
      const playing = Boolean((ev as CustomEvent<{ playing: boolean }>).detail?.playing);
      setIsYouTubePlaying(playing);
    };
    const onWebAudioPlaying = (ev: Event) => {
      const playing = Boolean((ev as CustomEvent<{ playing: boolean }>).detail?.playing);
      setIsWebsiteAudioPlaying(playing);
    };
    window.addEventListener(NEXA_YOUTUBE_PLAYING_EVENT, onYtPlaying);
    window.addEventListener(NEXA_WEBSITE_AUDIO_PLAYING_EVENT, onWebAudioPlaying);
    return () => {
      window.removeEventListener(NEXA_YOUTUBE_PLAYING_EVENT, onYtPlaying);
      window.removeEventListener(NEXA_WEBSITE_AUDIO_PLAYING_EVENT, onWebAudioPlaying);
      if (wakeWordTimerRef.current) clearTimeout(wakeWordTimerRef.current);
    };
  }, []);

  const syncMediaStateToServer = (mediaPlaying: boolean, wakeArmed: boolean) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'media_state',
          mediaPlaying,
          wakeArmed,
        })
      );
    }
  };

  const flushRingBufferToLive = () => {
    const buffered = pcmRingBufferRef.current;
    pcmRingBufferRef.current = [];
    if (!buffered.length || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    for (const base64Pcm of buffered) {
      wsRef.current.send(
        JSON.stringify({
          type: 'realtimeInput',
          audio: { data: base64Pcm, mimeType: 'audio/pcm;rate=16000' },
        })
      );
    }
  };

  const disarmNexaWakeWindow = () => {
    wakeWordHoldUntilRef.current = 0;
    isWakeWordDuckActiveRef.current = false;
    setIsWakeWordDuckActive(false);
    isUserSpeakingRef.current = false;
    setIsUserSpeaking(false);
    mediaDuckStartedAtRef.current = 0;
    userUtteranceBufferRef.current = '';
    if (wakeWordTimerRef.current) {
      clearTimeout(wakeWordTimerRef.current);
      wakeWordTimerRef.current = null;
    }
    syncMediaStateToServer(isMediaPlayingRef.current, false);
  };

  const armNexaWakeWindow = (durationMs = 9000) => {
    const wasArmed = isWakeWordDuckActiveRef.current;
    wakeWordHoldUntilRef.current = Math.max(wakeWordHoldUntilRef.current, Date.now() + durationMs);
    isWakeWordDuckActiveRef.current = true;
    setIsWakeWordDuckActive(true);
    if (!wasArmed) {
      mediaDuckStartedAtRef.current = Date.now();
    }
    syncMediaStateToServer(isMediaPlayingRef.current, true);
    flushRingBufferToLive();
    if (wakeWordTimerRef.current) clearTimeout(wakeWordTimerRef.current);
    const delayMs = Math.max(400, wakeWordHoldUntilRef.current - Date.now() + 120);
    wakeWordTimerRef.current = setTimeout(() => {
      if (Date.now() > wakeWordHoldUntilRef.current && !isNexaSpeakingRef.current) {
        disarmNexaWakeWindow();
      }
    }, delayMs);
  };

  // Sync media playback state with server and immediately clear wake window when media stops
  useEffect(() => {
    if (!isMediaPlaying) {
      wakeWordHoldUntilRef.current = 0;
      isWakeWordDuckActiveRef.current = false;
      setIsWakeWordDuckActive(false);
      mediaDuckStartedAtRef.current = 0;
      userUtteranceBufferRef.current = '';
      if (wakeWordTimerRef.current) {
        clearTimeout(wakeWordTimerRef.current);
        wakeWordTimerRef.current = null;
      }
      syncMediaStateToServer(false, false);
    } else {
      wakeWordHoldUntilRef.current = 0;
      isWakeWordDuckActiveRef.current = false;
      setIsWakeWordDuckActive(false);
      isUserSpeakingRef.current = false;
      setIsUserSpeaking(false);
      consecutiveSpeechFramesRef.current = 0;
      syncMediaStateToServer(true, false);
    }
  }, [isMediaPlaying, isActive]);

  // Single source of truth for Voice Ducking:
  // While YouTube/website media plays, duck ONLY when "Nexa" wake word was spoken OR Nexa itself is speaking.
  // Never duck simply from raw microphone RMS / background media bleed.
  useEffect(() => {
    if (!isMediaPlaying) {
      mediaDuckStartedAtRef.current = 0;
      userUtteranceBufferRef.current = '';
      dispatchYouTubeDuck(null);
      return;
    }
    if (isNexaSpeaking || isWakeWordDuckActive) {
      if (mediaDuckStartedAtRef.current === 0) {
        mediaDuckStartedAtRef.current = Date.now();
      }
      dispatchYouTubeDuck(0.18);
      return;
    }
    mediaDuckStartedAtRef.current = 0;
    dispatchYouTubeDuck(null);
  }, [isMediaPlaying, isNexaSpeaking, isWakeWordDuckActive]);

  // Helpers
  const addLog = (text: string, type: LogEntry['type'] = 'info') => {
    setLogs((prev) => [{ id: Math.random().toString(36), text, type, timestamp: Date.now() }, ...prev].slice(0, 25));
  };

  const encodeAudio = (bytes: Uint8Array) => {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  };

  const decodeAudio = (base64: string) => {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
    return bytes;
  };

  const processAudioData = async (data: Uint8Array, ctx: AudioContext) => {
    const alignedBytes = data.byteLength - (data.byteLength % 2);
    if (alignedBytes <= 0) return ctx.createBuffer(1, 1, 24000);
    const int16 = new Int16Array(data.buffer, data.byteOffset, alignedBytes / 2);
    const buffer = ctx.createBuffer(1, int16.length, 24000);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < int16.length; i++) channelData[i] = int16[i] / 32768.0;
    return buffer;
  };

  const historySummary = useMemo(() => {
    if (!history || history.length === 0) return "No previous history.";
    return history.slice(-10).map(m => `${m.role}: ${m.parts.map(p => p.text).join(' ')}`).join('\n');
  }, [history]);

  const stopAllLiveAudioAndMedia = () => {
    audioSources.current.forEach(s => { try { s.stop(); } catch {} });
    audioSources.current.clear();
    nextAudioStartTime.current = 0;
    setIsNexaSpeaking(false);
    dispatchStopAll();
  };

  // Stop background players on mount/unmount and react to global stop + volume events
  useEffect(() => {
    dispatchStopAll();
    const onStopAllEvent = () => {
      audioSources.current.forEach(s => { try { s.stop(); } catch {} });
      audioSources.current.clear();
      nextAudioStartTime.current = 0;
      setIsNexaSpeaking(false);
    };
    const onVolumeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<VolumeState>).detail;
      if (detail && outputGainNodeRef.current) {
        outputGainNodeRef.current.gain.value = detail.muted ? 0 : detail.volume / 100;
      }
    };
    window.addEventListener(NEXA_STOP_ALL_EVENT, onStopAllEvent);
    window.addEventListener(NEXA_VOLUME_EVENT, onVolumeEvent);
    return () => {
      window.removeEventListener(NEXA_STOP_ALL_EVENT, onStopAllEvent);
      window.removeEventListener(NEXA_VOLUME_EVENT, onVolumeEvent);
      dispatchYouTubeDuck(null);
      dispatchYouTubeControl({ action: 'stop_all' });
    };
  }, []);

  // Main Effect
  useEffect(() => {
    let mounted = true;
    let proc: ScriptProcessorNode | null = null;
    let keepAlive: ReturnType<typeof setInterval> | null = null;
    let videoInterval: ReturnType<typeof setInterval> | null = null;
    isIntentionalCloseRef.current = false;

    const scheduleAutoReconnect = (reasonMessage: string, fatalQuota = false) => {
      if (!mounted || isIntentionalCloseRef.current) return;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (fatalQuota || reconnectAttemptRef.current >= 4) {
        setIsActive(false);
        setIsConnecting(false);
        setIsNexaSpeaking(false);
        setErrorStatus(reasonMessage);
        return;
      }

      const attempt = reconnectAttemptRef.current;
      reconnectAttemptRef.current = attempt + 1;
      const delays = [700, 1500, 2500, 4000];
      const delay = delays[Math.min(attempt, delays.length - 1)];

      setIsActive(false);
      setIsConnecting(true);
      setIsNexaSpeaking(false);
      setErrorStatus(null);
      addLog(`Resyncing Neural Link (${attempt + 1}/4)...`, 'neural');

      reconnectTimerRef.current = setTimeout(() => {
        if (!mounted || isIntentionalCloseRef.current) return;
        setRetryCount(prev => prev + 1);
      }, delay);
    };

    const startSync = async () => {
      if (reconnectAttemptRef.current === 0) {
        setLogs([]);
      }
      setIsConnecting(true);
      setErrorStatus(null);
      addLog("Initializing Neural Engine...");

      try {
        addLog("Syncing Audio Modalities...");
        const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        if (outputCtx.state === 'suspended') {
          await outputCtx.resume().catch(() => {});
        }
        outputCtx.onstatechange = () => {
          if (mounted && outputCtx.state === 'suspended') {
            outputCtx.resume().catch(() => {});
          }
        };
        audioContexts.current.output = outputCtx;
        const gainNode = outputCtx.createGain();
        const st = getVolumeState();
        gainNode.gain.value = st.muted ? 0 : st.volume / 100;
        gainNode.connect(outputCtx.destination);
        outputGainNodeRef.current = gainNode;

        const micConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        };

        // Media Setup
        try {
          mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: micConstraints,
            video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } }
          });
          setIsCameraActive(true);
          addLog("Visual Sensors Online", "success");
        } catch (e) {
          addLog("Camera Restricted, defaulting to Audio-Only.", "neural");
          try {
            mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: micConstraints });
            setIsCameraActive(false);
          } catch (micErr) {
            if (!mounted) return;
            setIsCameraActive(false);
            setIsConnecting(false);
            setIsActive(false);
            setErrorStatus("Microphone access is needed for Live Voice. Allow microphone permission and tap Reconnect Live.");
            addLog("Microphone permission required", "error");
            return;
          }
        }

        if (!mounted) return;

        if (videoRef.current && mediaStreamRef.current) {
          videoRef.current.srcObject = mediaStreamRef.current;
        }

        const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
        if (inputCtx.state === 'suspended') {
          await inputCtx.resume().catch(() => {});
        }
        inputCtx.onstatechange = () => {
          if (mounted && inputCtx.state === 'suspended') {
            inputCtx.resume().catch(() => {});
          }
        };
        audioContexts.current.input = inputCtx;

        addLog("Connecting to Super Nexa Core...");
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/api/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!mounted) return;
          const priorDeepakAsks = history.filter(
            (m) =>
              m.role === 'user' &&
              /\b(?:deepak|creator|developer|architect|maker|created\s+you|made\s+you|built\s+you|jee|rank)\b/i.test(
                m.parts.map((p) => p.text || '').join(' ')
              )
          ).length;
          ws.send(JSON.stringify({
            type: 'init',
            historySummary,
            retainedMemorySummary: retainedMemorySummary || '',
            isGodMode,
            userEmail: userEmail || '',
            isCreatorVerified: Boolean(isCreatorVerified),
            deepakDetailRequestCount: priorDeepakAsks,
          }));
          ws.send(JSON.stringify({
            type: 'media_state',
            mediaPlaying: isMediaPlayingRef.current,
            wakeArmed: Date.now() <= wakeWordHoldUntilRef.current,
          }));

          // Audio Input Processor with adaptive ambient floor & pre-roll speech gating so user voice & commands work directly even while YouTube plays
          if (mediaStreamRef.current && audioContexts.current.input) {
            const inputCtxNode = audioContexts.current.input;
            const source = inputCtxNode.createMediaStreamSource(mediaStreamRef.current);
            proc = inputCtxNode.createScriptProcessor(4096, 1, 1);
            const zeroGain = inputCtxNode.createGain();
            zeroGain.gain.value = 0;

            proc.onaudioprocess = (e) => {
              const input = e.inputBuffer.getChannelData(0);
              let sumSq = 0;
              for (let i = 0; i < input.length; i++) {
                sumSq += input[i] * input[i];
              }
              const rms = Math.sqrt(sumSq / Math.max(1, input.length));
              const now = performance.now();

              if (isMutedRef.current) {
                if (isUserSpeakingRef.current) {
                  isUserSpeakingRef.current = false;
                  setIsUserSpeaking(false);
                }
                setUserVolume(0);
                return;
              }

              const mediaPlaying = isMediaPlayingRef.current;
              const nexaSpeaking = isNexaSpeakingRef.current;
              const wakeArmed = !mediaPlaying || Date.now() <= wakeWordHoldUntilRef.current;

              // Keep echo gate high ONLY while Nexa itself is speaking aloud;
              // otherwise keep mic sensitive (0.008) so "Nexa" ALWAYS reaches Gemini Live even over YouTube.
              const speechThresh = nexaSpeaking
                ? Math.max(0.032, ambientFloorRef.current * 2.4)
                : 0.008;

              const speechDetected = rms > speechThresh;
              if (speechDetected) {
                consecutiveSpeechFramesRef.current += 1;
                speechHangoverUntilRef.current = now + (mediaPlaying ? 1500 : 800);
                // While ALREADY wake-armed & user continues speaking their command, extend window smoothly
                if (mediaPlaying && wakeArmed && !nexaSpeaking) {
                  wakeWordHoldUntilRef.current = Math.max(wakeWordHoldUntilRef.current, Date.now() + 4000);
                }
              } else {
                consecutiveSpeechFramesRef.current = 0;
                if (!nexaSpeaking && now >= speechHangoverUntilRef.current) {
                  const cappedRms = Math.min(0.04, rms);
                  const alpha = cappedRms < ambientFloorRef.current ? 0.08 : 0.03;
                  ambientFloorRef.current = ambientFloorRef.current * (1 - alpha) + cappedRms * alpha;
                }
              }

              const encodeChunk = (scale: number) => {
                const pcm = new Int16Array(input.length);
                if (scale > 0) {
                  for (let i = 0; i < input.length; i++) {
                    const sample = Math.max(-1, Math.min(1, input[i] * scale));
                    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
                  }
                }
                const uint8 = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
                return uint8.byteLength > 0 && uint8.byteLength % 2 === 0 ? encodeAudio(uint8) : null;
              };

              // While YouTube/website media plays and user hasn't said "Nexa" yet:
              // NEVER duck YouTube and NEVER light up the voice orb on background audio.
              // Cache 2.0s pre-roll locally when quiet, and flush + stream candidate speech to Gemini Live
              // so saying "Nexa ..." reaches Gemini Live cleanly for server-side wake-word verification.
              if (mediaPlaying && !wakeArmed) {
                if (isUserSpeakingRef.current) {
                  isUserSpeakingRef.current = false;
                  setIsUserSpeaking(false);
                }
                setUserVolume(0);

                const candidateSpeech = speechDetected || now < speechHangoverUntilRef.current;
                if (candidateSpeech) {
                  if (pcmRingBufferRef.current.length > 0) {
                    flushRingBufferToLive();
                  }
                  const liveChunk = encodeChunk(1);
                  if (liveChunk && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                    wsRef.current.send(
                      JSON.stringify({
                        type: 'realtimeInput',
                        audio: { data: liveChunk, mimeType: 'audio/pcm;rate=16000' },
                      })
                    );
                  }
                } else {
                  const preRoll = encodeChunk(1);
                  if (preRoll) {
                    pcmRingBufferRef.current.push(preRoll);
                    if (pcmRingBufferRef.current.length > 8) {
                      pcmRingBufferRef.current.shift();
                    }
                  }
                  const silenceChunk = encodeChunk(0);
                  if (silenceChunk && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                    wsRef.current.send(
                      JSON.stringify({
                        type: 'realtimeInput',
                        audio: { data: silenceChunk, mimeType: 'audio/pcm;rate=16000' },
                      })
                    );
                  }
                }
                return;
              }

              const sustainedOnset = mediaPlaying
                ? speechDetected || isUserSpeakingRef.current
                : speechDetected;
              const userAudiblyTalking = sustainedOnset || now < speechHangoverUntilRef.current;

              if (userAudiblyTalking && !isUserSpeakingRef.current) {
                isUserSpeakingRef.current = true;
                setIsUserSpeaking(true);
              } else if (!userAudiblyTalking && isUserSpeakingRef.current) {
                isUserSpeakingRef.current = false;
                setIsUserSpeaking(false);
              }

              // While Nexa speaker output is active and user is quiet, gate echo & keep 1s pre-roll
              let pcmScale = 1;
              if (nexaSpeaking && !userAudiblyTalking && !speechDetected) {
                pcmScale = 0;
                const preRoll = encodeChunk(1);
                if (preRoll) {
                  pcmRingBufferRef.current.push(preRoll);
                  if (pcmRingBufferRef.current.length > 4) {
                    pcmRingBufferRef.current.shift();
                  }
                }
              }

              setUserVolume(userAudiblyTalking ? Math.min(1, rms * 14) : 0);

              const base64Pcm = encodeChunk(pcmScale);
              if (base64Pcm && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({
                    type: 'realtimeInput',
                    audio: { data: base64Pcm, mimeType: 'audio/pcm;rate=16000' },
                  })
                );
              }
            };

            source.connect(proc);
            proc.connect(zeroGain);
            zeroGain.connect(inputCtxNode.destination);
          }

          // Video Transmission
          videoInterval = setInterval(() => {
            if (!mounted || (isCameraOffRef.current && !isScreenSharingRef.current)) return;
            const canvas = canvasRef.current;
            const activeVideo = isScreenSharingRef.current ? screenVideoRef.current : videoRef.current;
            if (!canvas || !activeVideo || activeVideo.readyState < 2) return;

            const ctx = canvas.getContext('2d');
            if (ctx) {
              canvas.width = isScreenSharingRef.current ? 1280 : 320;
              canvas.height = isScreenSharingRef.current ? 720 : 240;
              ctx.drawImage(activeVideo, 0, 0, canvas.width, canvas.height);
              const frame = canvas.toDataURL('image/jpeg', 0.6).split(',')[1];
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({
                  type: 'realtimeInput',
                  video: { data: frame, mimeType: 'image/jpeg' }
                }));
              }
            }
          }, 1000);

          // Fast 1s wake-window release & AudioContext suspension guard + 3s WebSocket heartbeat
          let keepAliveTick = 0;
          keepAlive = setInterval(() => {
            keepAliveTick += 1;
            if (audioContexts.current.input?.state === 'suspended') {
              audioContexts.current.input.resume().catch(() => {});
            }
            if (audioContexts.current.output?.state === 'suspended') {
              audioContexts.current.output.resume().catch(() => {});
            }
            if (isNexaSpeakingRef.current && audioSources.current.size === 0) {
              setIsNexaSpeaking(false);
            }
            // Promptly restore full YouTube volume once the "Nexa" command window expires and Nexa isn't speaking
            if (
              isMediaPlayingRef.current &&
              !isNexaSpeakingRef.current &&
              isWakeWordDuckActiveRef.current &&
              Date.now() > wakeWordHoldUntilRef.current
            ) {
              disarmNexaWakeWindow();
            }
            if (keepAliveTick % 3 === 0 && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'ping' }));
            }
          }, 1000);
        };

        ws.onmessage = async (event) => {
          if (!mounted) return;
          try {
            const msg = JSON.parse(event.data);

            if (msg.type === 'pong') {
              reconnectAttemptRef.current = 0;
              return;
            }

            if (msg.type === 'open') {
              reconnectAttemptRef.current = 0;
              setErrorStatus(null);
              setIsActive(true);
              setIsConnecting(false);
              addLog("Neural Sync Established", "success");
              syncMediaStateToServer(isMediaPlayingRef.current, Date.now() <= wakeWordHoldUntilRef.current);
            }

            if (msg.type === 'audio' && msg.audio) {
              if (outputCtx.state === 'suspended') {
                await outputCtx.resume().catch(() => {});
              }
              setIsNexaSpeaking(true);
              const audio = decodeAudio(msg.audio);
              const buf = await processAudioData(audio, outputCtx);
              nextAudioStartTime.current = Math.max(nextAudioStartTime.current, outputCtx.currentTime);
              const source = outputCtx.createBufferSource();
              source.buffer = buf;
              source.connect(outputGainNodeRef.current || outputCtx.destination);
              source.onended = () => {
                audioSources.current.delete(source);
                if (audioSources.current.size === 0) setIsNexaSpeaking(false);
              };
              source.start(nextAudioStartTime.current);
              nextAudioStartTime.current += buf.duration;
              audioSources.current.add(source);
            }

            if (msg.type === 'wake_armed') {
              if (isMediaPlayingRef.current) {
                armNexaWakeWindow(Number(msg.durationMs) || 10000);
              }
            }

            if (msg.type === 'turn_complete') {
              userUtteranceBufferRef.current = '';
            }

            // Server-confirmed user wake word ("Nexa") activates YouTube Voice Duck cleanly
            if (msg.type === 'transcript_chunk' && msg.role === 'You' && typeof msg.text === 'string') {
              userUtteranceBufferRef.current = `${userUtteranceBufferRef.current} ${msg.text}`.slice(-200);
              if (
                isMediaPlayingRef.current &&
                (hasNexaWakeWord(msg.text) || hasNexaWakeWord(userUtteranceBufferRef.current))
              ) {
                armNexaWakeWindow(10000);
              }
            }

            if (msg.type === 'interrupted') {
              audioSources.current.forEach(s => { try { s.stop(); } catch(e) {} });
              audioSources.current.clear();
              nextAudioStartTime.current = 0;
              setIsNexaSpeaking(false);
            }

            if (msg.type === 'toolCall' && msg.toolCall) {
              const calls = msg.toolCall.functionCalls;
              if (!calls) return;

              const resps: Array<{ id: any; name: any; response: any }> = [];
              for (const c of calls) {
                resps.push(
                  await (async () => {
                  const args = (c.args || {}) as any;

                  if (c.name === 'playYouTube' || (c.name === 'openWebsite' && isYouTubeUrl(args.url || ''))) {
                    dispatchYouTubeControl({ action: 'stop_all' });
                    const rawUrl: string = args.url || '';
                    const query: string =
                      args.query ||
                      extractYouTubeSearchQuery(rawUrl) ||
                      '';
                    try {
                      const ytRes = await fetch('/api/youtube/search', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ query, url: rawUrl }),
                      });
                      if (ytRes.ok) {
                        const data = await ytRes.json();
                        if (data?.video?.videoId) {
                          const art: Artifact = {
                            id: Math.random().toString(36),
                            title: data.video.title || query || 'YouTube Player',
                            content: `Playing **${data.video.title}**${data.video.channel ? ` by *${data.video.channel}*` : ''}.`,
                            type: 'youtube',
                            timestamp: Date.now(),
                            youtube: data.video,
                            youtubeAlternates: data.alternates || [],
                            url: data.video.url,
                          };
                          if (!isUserSpeakingRef.current) {
                            dispatchYouTubeDuck(null);
                          }
                          setArtifacts(prev => [art, ...prev]);
                          setActiveArtifactId(art.id);
                          onPostToChat(`Now playing **${data.video.title}** on YouTube:`, [
                            { youtube: data.video, youtubeAlternates: data.alternates || [] },
                          ]);
                          addLog(`Playing YouTube: ${data.video.title}`, 'success');
                          return {
                            id: c.id,
                            name: c.name,
                            response: { result: `Playing "${data.video.title}". Keep your confirmation very brief and listen naturally for any user commands or questions.` },
                          };
                        }
                      }
                    } catch (err) {
                      console.error('Live YouTube tool error:', err);
                    }
                    addLog(`Could not resolve YouTube video`, 'error');
                    return {
                      id: c.id,
                      name: c.name,
                      response: { result: 'Failed to locate a playable YouTube video for that query.' },
                    };
                  }

                  if (c.name === 'controlYouTube') {
                    const action = (args.action || 'stop') as YouTubeControlAction;
                    const seconds = typeof args.seconds === 'number' ? args.seconds : undefined;
                    const viewportActions = new Set<string>([
                      'fullscreen',
                      'small_screen',
                      'normal_screen',
                      'zoom_in',
                      'zoom_out',
                      'zoom_reset',
                    ]);
                    if (viewportActions.has(action)) {
                      dispatchYouTubeControl({ action });
                      dispatchWebsiteControl(action as WebsiteControlAction);
                      addLog(`Viewport: ${action.toUpperCase()}`, 'neural');
                      return { id: c.id, name: c.name, response: { result: `Executed "${action}" on the active player/viewer.` } };
                    }
                    if (action === 'stop_all') {
                      stopAllLiveAudioAndMedia();
                      addLog('Stopped all active media on all sides', 'neural');
                      return { id: c.id, name: c.name, response: { result: 'Stopped all active videos and audio on both Live and background chat.' } };
                    }
                    if (action === 'stop') {
                      dispatchYouTubeControl({ action: 'stop_all' });
                      dispatchWebsiteControl('stop');
                      addLog('Stopped all active media', 'neural');
                      return { id: c.id, name: c.name, response: { result: 'Stopped all active videos, Spotify streams, and music across all views.' } };
                    }
                    if (action === 'delete') {
                      dispatchYouTubeControl({ action: 'stop_all' });
                      dispatchWebsiteControl('stop');
                      setArtifacts(prev => {
                        const remaining = prev.filter(a => a.type !== 'youtube' && a.type !== 'website' && a.type !== 'link');
                        if (activeArtifactId && !remaining.some(a => a.id === activeArtifactId)) {
                          setActiveArtifactId(remaining[0]?.id || null);
                        }
                        return remaining;
                      });
                      onDeleteLatestYouTube?.();
                      addLog('Closed active media/website', 'neural');
                      return { id: c.id, name: c.name, response: { result: 'Deleted the active YouTube/website view.' } };
                    }
                    dispatchYouTubeControl({ action, seconds });
                    const webAction: WebsiteControlAction =
                      action === 'switch' ? 'next' : (action as WebsiteControlAction);
                    dispatchWebsiteControl(webAction, seconds);
                    addLog(
                      seconds ? `Media: ${action.toUpperCase()} (${seconds}s)` : `Media: ${action.toUpperCase()}`,
                      'neural'
                    );
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result: `Executed "${action}"${seconds ? ` (${seconds}s)` : ''} on active YouTube & Website/Spotify streams.`,
                      },
                    };
                  }

                  if (c.name === 'openWebsite') {
                    const rawUrl = args.url || '';
                    const query = args.query || '';
                    try {
                      const webRes = await fetch('/api/website/resolve', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: rawUrl, query }),
                      });
                      if (webRes.ok) {
                        const data = await webRes.json();
                        if (data?.site?.finalUrl) {
                          const site: WebsiteInfo = data.site;
                          const art: Artifact = {
                            id: Math.random().toString(36),
                            title: site.title || site.siteName || site.finalUrl,
                            content: site.description || `Opened **${site.finalUrl}** inside Super Nexa.`,
                            type: 'website',
                            timestamp: Date.now(),
                            website: site,
                            url: site.finalUrl,
                          };
                          setArtifacts(prev => [art, ...prev]);
                          setActiveArtifactId(art.id);
                          onPostToChat(`Opened **${site.title}** inside Super Nexa:`, [{ website: site }]);
                          addLog(`Opened Website: ${site.title}`, 'success');
                          return {
                            id: c.id,
                            name: c.name,
                            response: { result: `Opened "${site.title}" (${site.finalUrl}) inside the Super Nexa website viewer.` },
                          };
                        }
                      }
                    } catch (err) {
                      console.error('Live openWebsite tool error:', err);
                    }
                    const fallbackUrl = rawUrl || (query ? `https://duckduckgo.com/?q=${encodeURIComponent(query)}` : '');
                    const art: Artifact = {
                      id: Math.random().toString(36),
                      title: query || fallbackUrl || 'Website Link',
                      content: fallbackUrl ? `Open [${fallbackUrl}](${fallbackUrl})` : 'Could not resolve website URL.',
                      type: 'link',
                      timestamp: Date.now(),
                      url: fallbackUrl,
                    };
                    setArtifacts(prev => [art, ...prev]);
                    setActiveArtifactId(art.id);
                    addLog(`Prepared Link: ${fallbackUrl || query}`, 'neural');
                    return { id: c.id, name: c.name, response: { result: 'Website link prepared in Artifact Hub' } };
                  }

                  if (c.name === 'controlAudioVolume') {
                    const act = String(args.action || 'increase');
                    const lvl = typeof args.level === 'number' ? args.level : 75;
                    let nextState = getVolumeState();
                    if (act === 'increase') {
                      nextState = adjustMasterVolume({ type: 'increase', step: 15 });
                      await sendPCBridgeCommand('volume_up').catch(() => null);
                    } else if (act === 'decrease') {
                      nextState = adjustMasterVolume({ type: 'decrease', step: 15 });
                      await sendPCBridgeCommand('volume_down').catch(() => null);
                    } else if (act === 'set') {
                      nextState = adjustMasterVolume({ type: 'set', volume: lvl });
                    } else if (act === 'mute') {
                      nextState = adjustMasterVolume({ type: 'mute' });
                      await sendPCBridgeCommand('mute').catch(() => null);
                    } else if (act === 'unmute') {
                      nextState = adjustMasterVolume({ type: 'unmute' });
                      await sendPCBridgeCommand('unmute').catch(() => null);
                    }
                    addLog(`Volume: ${nextState.muted ? 'Muted' : `${nextState.volume}%`}`, 'neural');
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result: `Audio volume is now ${nextState.muted ? 'muted (0%)' : `${nextState.volume}%`} across YouTube, Live Voice, TTS, and Music.`,
                      },
                    };
                  }

                  if (c.name === 'controlSystemFeature') {
                    const act = String(args.action || '');
                    const target = String(args.target || '').trim().toLowerCase();
                    if (act === 'open_workspace' || act === 'close_workspace') {
                      if (act === 'open_workspace' && target === 'music' && args.explicitSonicArchitect !== true) {
                        addLog('Sonic Architect requires explicit request', 'info');
                        return {
                          id: c.id,
                          name: c.name,
                          response: {
                            result: 'Blocked: Sonic Architect cannot be opened unless the user explicitly asks to create their own or your own song using the name "Sonic Architect".',
                          },
                        };
                      }
                      const targetMap: WorkspaceTarget = (
                        ['live', 'camera', 'music', 'image', 'formulas', 'plans', 'sidebar', 'terminal', 'god_mode', 'deep_thinking', 'system_control', 'new_chat', 'export_chat', 'stop_all'].includes(target)
                          ? target
                          : 'system_control'
                      ) as WorkspaceTarget;
                      dispatchSystemControl({
                        type: act === 'open_workspace' ? 'open_workspace' : 'close_workspace',
                        target: targetMap,
                      });
                      addLog(`${act === 'open_workspace' ? 'Opened' : 'Closed'}: ${targetMap}`, 'neural');
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: `${act === 'open_workspace' ? 'Opened' : 'Closed'} ${targetMap} in Super Nexa.` },
                      };
                    }
                    if (act === 'set_brightness') {
                      const level = typeof args.value === 'number' ? args.value : 100;
                      dispatchSystemControl({ type: 'set_brightness', level });
                      addLog(`Brightness: ${level}%`, 'neural');
                      return { id: c.id, name: c.name, response: { result: `Workspace brightness set to ${level}%.` } };
                    }
                    if (act === 'capture_screen') {
                      await toggleScreen();
                      return { id: c.id, name: c.name, response: { result: 'Prompted browser Screen Share permission so Super Nexa can view the screen.' } };
                    }
                    if (act === 'pick_files') {
                      const res = await pickLocalFilesWithPermission();
                      if (res.ok && res.files.length > 0) {
                        const summary = res.files
                          .map((f) => `- **${f.name}** (${Math.max(1, Math.round(f.size / 1024))} KB)${f.textPreview ? `\n\`\`\`\n${f.textPreview.slice(0, 600)}\n\`\`\`` : ''}`)
                          .join('\n');
                        const art: Artifact = {
                          id: Math.random().toString(36),
                          title: `PC Files (${res.files.length})`,
                          content: summary,
                          type: 'document',
                          timestamp: Date.now(),
                        };
                        setArtifacts(prev => [art, ...prev]);
                        setActiveArtifactId(art.id);
                        const imageParts: MessagePart[] = res.files
                          .filter((f) => f.dataUrl)
                          .map((f) => ({ image: f.dataUrl!.split(',')[1] }));
                        onPostToChat(`Accessed **${res.files.length}** file(s) from your PC:\n${summary}`, imageParts);
                        addLog(`Loaded ${res.files.length} PC file(s)`, 'success');
                        return { id: c.id, name: c.name, response: { result: `Loaded ${res.files.length} file(s): ${res.files.map((f) => f.name).join(', ')}` } };
                      }
                      addLog(res.error || 'File picker cancelled', 'neural');
                      return { id: c.id, name: c.name, response: { result: res.error || 'File selection was cancelled or blocked.' } };
                    }
                    if (act === 'notifications') {
                      const res = await requestDesktopNotificationPermission();
                      addLog(res.message, res.status === 'granted' ? 'success' : 'neural');
                      return { id: c.id, name: c.name, response: { result: res.message } };
                    }
                    if (act === 'clipboard') {
                      const res = await readClipboardWithPermission();
                      if (res.ok) {
                        const clip = res.text || '(Clipboard empty)';
                        addLog('Clipboard read via permission', 'success');
                        return { id: c.id, name: c.name, response: { result: `Clipboard content: ${clip.slice(0, 500)}` } };
                      }
                      return { id: c.id, name: c.name, response: { result: res.error || 'Clipboard permission denied.' } };
                    }
                    if (act === 'geolocation') {
                      const res = await requestGeolocationPermission();
                      if (res.ok && res.coords) {
                        const locStr = `${res.coords.latitude.toFixed(5)}, ${res.coords.longitude.toFixed(5)} (±${res.coords.accuracy}m)`;
                        addLog(`Location: ${locStr}`, 'success');
                        return { id: c.id, name: c.name, response: { result: `Device location: ${locStr}` } };
                      }
                      return { id: c.id, name: c.name, response: { result: res.error || 'Location permission denied.' } };
                    }
                    if (act === 'scroll') {
                      dispatchSystemControl({ type: 'scroll', direction: target === 'top' ? 'top' : 'bottom' });
                      return { id: c.id, name: c.name, response: { result: `Scrolled to ${target === 'top' ? 'top' : 'bottom'}.` } };
                    }
                    if (act === 'copy_last') {
                      dispatchSystemControl({ type: 'copy_last' });
                      return { id: c.id, name: c.name, response: { result: 'Copied latest Super Nexa response to clipboard.' } };
                    }
                    if (act === 'pc_open_app' || act === 'pc_open_settings') {
                      const appKey = act === 'pc_open_settings' ? 'settings' : target || 'settings';
                      const launch = launchDesktopProtocol(appKey);
                      if (!launch.ok) {
                        dispatchSystemControl({ type: 'open_system_tab', tab: 'permissions' });
                        dispatchSystemControl({ type: 'open_workspace', target: 'system_control' });
                      }
                      addLog(launch.message, launch.ok ? 'success' : 'neural');
                      return {
                        id: c.id,
                        name: c.name,
                        response: {
                          result: launch.ok
                            ? launch.message
                            : `No direct OS URI launcher exists for "${appKey}". Opened the PC Access & Permissions hub inside Super Nexa so the user can pick files, share screen, or launch supported desktop apps.`,
                        },
                      };
                    }
                  }

                  if (c.name === 'interactWithUI') {
                    const uiAction = String(args.action || 'click');
                    const uiTarget = String(args.target || '').trim();
                    const uiText = String(args.text || '').trim();
                    const platformHint = String(args.platform || '').trim();

                    if (uiAction === 'click') {
                      const clickRes = clickUIElement(uiTarget);
                      if (clickRes.ok) {
                        addLog(`Clicked: ${clickRes.label}`, 'success');
                        return { id: c.id, name: c.name, response: { result: `Clicked "${clickRes.label}".` } };
                      }
                      // If asking for Spotify / platform search button and no WebsiteViewer is open yet, open it first
                      const maybePlatform = findMatchingPlatform(uiTarget);
                      if (maybePlatform) {
                        try {
                          const targetUrl = maybePlatform.platform.homeUrl;
                          const webRes = await fetch('/api/website/resolve', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ url: targetUrl }),
                          });
                          if (webRes.ok) {
                            const data = await webRes.json();
                            if (data?.site?.finalUrl) {
                              const site: WebsiteInfo = data.site;
                              const art: Artifact = {
                                id: Math.random().toString(36),
                                title: site.title || maybePlatform.platform.name,
                                content: `Opened **${maybePlatform.platform.name}** and highlighted its search bar.`,
                                type: 'website',
                                timestamp: Date.now(),
                                website: site,
                                url: site.finalUrl,
                              };
                              setArtifacts(prev => [art, ...prev]);
                              setActiveArtifactId(art.id);
                              onPostToChat(`Opened **${site.title}** with interactive Search ready:`, [{ website: site }]);
                              setTimeout(() => clickUIElement('website-search-input'), 350);
                              return { id: c.id, name: c.name, response: { result: `Opened ${maybePlatform.platform.name} and focused its Search bar.` } };
                            }
                          }
                        } catch {
                          // ignore resolve error
                        }
                      }
                      addLog(clickRes.reason || `Control not found: ${uiTarget}`, 'error');
                      return { id: c.id, name: c.name, response: { result: clickRes.reason || `No visible control matching "${uiTarget}".` } };
                    }

                    if (uiAction === 'clear') {
                      const clearRes = clearUIElement(uiTarget);
                      addLog(clearRes.ok ? `Cleared: ${clearRes.label}` : (clearRes.reason || 'Input not found'), clearRes.ok ? 'success' : 'error');
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: clearRes.ok ? `Cleared "${clearRes.label}".` : (clearRes.reason || `Could not find "${uiTarget}".`) },
                      };
                    }

                    // type or type_and_search
                    const submit = uiAction !== 'type';
                    const matchedPlatform = platformHint
                      ? findMatchingPlatform(platformHint)
                      : findMatchingPlatform(uiTarget);
                    if (matchedPlatform && uiText) {
                      const hasVisibleSearch = Boolean(document.querySelector('[data-nexa-target="website-search-input"]'));
                      if (hasVisibleSearch) {
                        dispatchPlatformSearch(uiText, matchedPlatform.platform.id);
                      }
                      try {
                        const webRes = await fetch('/api/website/resolve', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            url: buildPlatformTargetUrl(matchedPlatform.platform, uiText),
                            query: `${uiText} on ${matchedPlatform.platform.name}`,
                          }),
                        });
                        if (webRes.ok) {
                          const data = await webRes.json();
                          if (data?.site?.finalUrl) {
                            const site: WebsiteInfo = data.site;
                            const art: Artifact = {
                              id: Math.random().toString(36),
                              title: `${matchedPlatform.platform.name}: ${uiText}`,
                              content: `Searched **${uiText}** on **${matchedPlatform.platform.name}**.`,
                              type: 'website',
                              timestamp: Date.now(),
                              website: site,
                              url: site.finalUrl,
                            };
                            setArtifacts(prev => [art, ...prev]);
                            setActiveArtifactId(art.id);
                            onPostToChat(`Searched **${uiText}** on **${matchedPlatform.platform.name}**:`, [{ website: site }]);
                            addLog(`Searched ${matchedPlatform.platform.name}: ${uiText}`, 'success');
                            return { id: c.id, name: c.name, response: { result: `Typed "${uiText}" into ${matchedPlatform.platform.name} search and loaded matching tracks/results.` } };
                          }
                        }
                      } catch (err) {
                        console.warn('Live platform type_and_search error:', err);
                      }
                    }

                    const typeRes = typeIntoUIElement(uiTarget, uiText, submit);
                    addLog(typeRes.ok ? `Typed "${uiText}" into ${typeRes.label}` : (typeRes.reason || 'Input not found'), typeRes.ok ? 'success' : 'error');
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result: typeRes.ok
                          ? `Typed "${uiText}" into ${typeRes.label}${submit ? ' and submitted.' : '.'}`
                          : typeRes.reason || `Could not find "${uiTarget}".`,
                      },
                    };
                  }

                  if (c.name === 'composeAndPlaySong') {
                    const mode = String(args.mode || 'compose_original');
                    const prompt = String(args.prompt || '').trim();
                    const lyrics = args.lyrics ? String(args.lyrics).trim() : undefined;
                    let platform = String(args.platform || 'youtubemusic').trim();
                    if (
                      platform.toLowerCase() === 'spotify' &&
                      (!prompt || /^(?:song|songs|music|track|tracks|playlist|spotify|app|hindi|english)$/i.test(prompt))
                    ) {
                      platform = 'youtubemusic';
                    }
                    const autoStart = args.autoStart !== false;

                    if (mode === 'search_platform') {
                      try {
                        const webRes = await fetch('/api/website/resolve', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ query: `${prompt} on ${platform}` }),
                        });
                        if (webRes.ok) {
                          const data = await webRes.json();
                          if (data?.site?.finalUrl) {
                            const site: WebsiteInfo = data.site;
                            const art: Artifact = {
                              id: Math.random().toString(36),
                              title: site.trackTitle ? `${site.trackTitle} (${platform})` : site.title,
                              content: `Loaded **${prompt}** on **${platform}**.`,
                              type: 'website',
                              timestamp: Date.now(),
                              website: site,
                              url: site.finalUrl,
                            };
                            setArtifacts(prev => [art, ...prev]);
                            setActiveArtifactId(art.id);
                            onPostToChat(`Loaded **${prompt}** on **${platform}**:`, [{ website: site }]);
                            addLog(`Music Search (${platform}): ${prompt}`, 'success');
                            return { id: c.id, name: c.name, response: { result: `Found and loaded "${site.trackTitle || prompt}" on ${platform} with embedded player and audio preview.` } };
                          }
                        }
                      } catch (err) {
                        console.warn('Live composeAndPlaySong search error:', err);
                      }
                    }

                    // compose_original — strictly gated behind explicit "Sonic Architect" + create own song request
                    if (args.userExplicitlyNamedSonicArchitect !== true) {
                      if (lyrics) {
                        const art: Artifact = {
                          id: Math.random().toString(36),
                          title: `Song Lyrics: ${prompt.slice(0, 32)}`,
                          content: lyrics,
                          type: 'document',
                          timestamp: Date.now(),
                        };
                        setArtifacts(prev => [art, ...prev]);
                        setActiveArtifactId(art.id);
                        onPostToChat(`🎵 **Original Song Lyrics**\n\n${lyrics}`);
                      }
                      addLog('Sonic Architect blocked until explicitly requested by name', 'info');
                      return {
                        id: c.id,
                        name: c.name,
                        response: {
                          result: 'Sonic Architect was NOT opened because the user did not explicitly say to create their own or your own song in "Sonic Architect". Tell the user to say "create my own song in Sonic Architect" or "create your own song in Sonic Architect" to activate it.',
                        },
                      };
                    }

                    if (lyrics) {
                      const art: Artifact = {
                        id: Math.random().toString(36),
                        title: `Song Lyrics: ${prompt.slice(0, 32)}`,
                        content: lyrics,
                        type: 'document',
                        timestamp: Date.now(),
                      };
                      setArtifacts(prev => [art, ...prev]);
                      setActiveArtifactId(art.id);
                      onPostToChat(`🎵 **Original Song Composition**\n\n${lyrics}`);
                    }
                    if (onComposeSong) {
                      onComposeSong(prompt, lyrics, autoStart);
                    } else {
                      dispatchSystemControl({ type: 'open_workspace', target: 'music' });
                    }
                    addLog(`Sonic Architect: Composing song`, 'success');
                    return {
                      id: c.id,
                      name: c.name,
                      response: { result: `Opened Sonic Architect and ${autoStart ? 'started generating/playing' : 'loaded'} the original song.` },
                    };
                  }

                  if (c.name === 'composeCodeInVSCode') {
                    const filesArg: VSCodeCodeFile[] = Array.isArray(args.files)
                      ? args.files
                          .filter((f: any) => f && typeof f.code === 'string' && f.code.trim())
                          .map((f: any, idx: number) => ({
                            filename: String(f.filename || `file_${idx + 1}.txt`).trim(),
                            language: String(f.language || args.language || 'typescript').trim(),
                            code: String(f.code),
                          }))
                      : [];
                    const primaryFilename = String(args.filename || filesArg[0]?.filename || 'index.ts').trim();
                    const primaryLanguage = String(args.language || filesArg[0]?.language || 'typescript').trim();
                    const primaryCode = String(args.code || filesArg[0]?.code || '');

                    // Ensure primary file is never lost when files[] is also supplied
                    const mergedFiles: VSCodeCodeFile[] =
                      filesArg.length > 0
                        ? primaryCode && !filesArg.some((f) => f.filename.toLowerCase() === primaryFilename.toLowerCase())
                          ? [{ filename: primaryFilename, language: primaryLanguage, code: primaryCode }, ...filesArg]
                          : filesArg
                        : primaryCode
                        ? [{ filename: primaryFilename, language: primaryLanguage, code: primaryCode }]
                        : [];

                    const filename = mergedFiles[0]?.filename || primaryFilename;
                    const language = mergedFiles[0]?.language || primaryLanguage;
                    const code = mergedFiles[0]?.code || primaryCode;
                    const appName = args.appName ? String(args.appName).trim() : undefined;
                    const projectPath = args.projectPath ? String(args.projectPath).trim() : undefined;
                    const summary = args.summary ? String(args.summary).trim() : undefined;
                    const card: NexaActionCard = {
                      kind: 'vscode',
                      appName,
                      filename,
                      language,
                      code,
                      files: mergedFiles.length > 1 ? mergedFiles : undefined,
                      projectPath,
                      summary,
                    };
                    if (code) {
                      navigator.clipboard?.writeText(code).catch(() => {});
                    }
                    const filesToDownload =
                      card.files && card.files.length > 0
                        ? card.files
                        : code
                        ? [{ filename, code }]
                        : [];
                    const downloadedNames = args.autoDownload && filesToDownload.length > 0
                      ? downloadCodeFiles(filesToDownload)
                      : [];
                    if (args.autoOpenDesktop) {
                      triggerAnchorUri(buildVSCodeUri(projectPath), false);
                    }
                    const displayTitle = appName || (mergedFiles.length > 1 ? `App: ${filename} (${mergedFiles.length} files)` : `VS Code: ${filename}`);
                    const art: Artifact = {
                      id: Math.random().toString(36),
                      title: displayTitle,
                      content:
                        summary ||
                        `Prepared **${displayTitle}** — copy individual files, Copy All, preview live web apps, or download directly.`,
                      type: 'code',
                      timestamp: Date.now(),
                      actionCard: card,
                    };
                    pushArtifact(art);
                    onPostToChat(
                      downloadedNames.length > 0
                        ? `Prepared **${displayTitle}** and downloaded **${downloadedNames.join('**, **')}** directly to your device:`
                        : `Prepared **${displayTitle}**:`,
                      [{ actionCard: card }]
                    );
                    addLog(
                      downloadedNames.length > 0
                        ? `Downloaded: ${downloadedNames.join(', ')}`
                        : `Built ${displayTitle}`,
                      'success'
                    );
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result:
                          downloadedNames.length > 0
                            ? `Generated "${displayTitle}" (${mergedFiles.length} file(s)) and downloaded ${downloadedNames.join(', ')} directly to the user device.`
                            : `Generated "${displayTitle}" (${mergedFiles.length} file(s)) inside Artifact Hub & VS Code Studio with Copy Code, Copy All, Live Preview (if web app), Download Files, and Connect to VS Code.`,
                      },
                    };
                  }

                  if (c.name === 'downloadCodeFiles') {
                    const hint = args.filenameHint ? String(args.filenameHint).trim().toLowerCase() : '';
                    let collected: Array<{ filename: string; code: string }> = [];

                    for (const art of artifactsRef.current) {
                      if (art.actionCard?.kind === 'vscode') {
                        const card = art.actionCard;
                        if (card.files && card.files.length > 0) {
                          collected = card.files.map((f) => ({ filename: f.filename, code: f.code }));
                        } else if (card.code) {
                          collected = [{ filename: card.filename, code: card.code }];
                        }
                        break;
                      }
                      const blocks = extractCodeFilesFromText(art.content);
                      if (blocks.length > 0) {
                        collected = blocks;
                        break;
                      }
                    }

                    if (collected.length === 0) {
                      collected = extractCodeFilesFromMessages(historyRef.current);
                    }

                    if (hint && collected.length > 1) {
                      const filtered = collected.filter((f) => f.filename.toLowerCase().includes(hint));
                      if (filtered.length > 0) collected = filtered;
                    }

                    if (collected.length === 0) {
                      addLog('No generated code files found to download', 'info');
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: 'No generated code files were found in the current session yet. Write the code first and then download.' },
                      };
                    }

                    const downloadedNames = downloadCodeFiles(collected);
                    addLog(`Downloaded: ${downloadedNames.join(', ')}`, 'success');
                    onPostToChat(`Downloaded **${downloadedNames.join('**, **')}** directly to your device.`);
                    return {
                      id: c.id,
                      name: c.name,
                      response: { result: `Downloaded ${downloadedNames.join(', ')} directly to the user device.` },
                    };
                  }

                  if (c.name === 'downloadPdf') {
                    if (args.userExplicitlyRequestedPdfDownload !== true) {
                      addLog('Blocked auto-PDF (user must say download pdf)', 'neural');
                      return {
                        id: c.id,
                        name: c.name,
                        response: {
                          result: 'PDF download is locked until the user explicitly asks to download PDF. Tell them to say "download pdf" when ready.',
                        },
                      };
                    }

                    const explicitTitle = args.title ? String(args.title).trim() : '';
                    const explicitContent = args.content ? repairBrokenLatexControlChars(String(args.content)).trim() : '';
                    const explicitFilename = args.filename ? String(args.filename).trim() : '';
                    const requestedFormat = args.format ? String(args.format).toLowerCase() : '';

                    // Locate the active exportable Artifact Hub item first so we preserve its exact verbatim text
                    const activeArt = activeArtifactIdRef.current
                      ? artifactsRef.current.find((a) => a.id === activeArtifactIdRef.current)
                      : undefined;
                    const orderedArtifacts = activeArt
                      ? [activeArt, ...artifactsRef.current.filter((a) => a.id !== activeArt.id)]
                      : artifactsRef.current;

                    let artifactPayload: ReturnType<typeof extractArtifactExportPayload> = null;
                    for (const art of orderedArtifacts) {
                      const extracted = extractArtifactExportPayload(art);
                      if (extracted) {
                        artifactPayload = extracted;
                        break;
                      }
                    }

                    // Prefer exact verbatim Artifact Hub content whenever an active artifact exists and
                    // args.content is empty OR appears to be a recalled/shortened copy of the artifact.
                    const isExplicitBrandNewLongDoc =
                      Boolean(explicitContent) &&
                      Boolean(artifactPayload) &&
                      explicitContent.length > artifactPayload!.content.length * 1.25 &&
                      (!explicitTitle ||
                        !artifactPayload!.title.toLowerCase().includes(explicitTitle.toLowerCase()));

                    const shouldUseArtifactVerbatim = Boolean(artifactPayload) && (!explicitContent || !isExplicitBrandNewLongDoc);

                    // Check HTML-to-PDF conversion first if format === 'html', explicit HTML, or active artifact is HTML
                    const wantsHtmlPdf =
                      requestedFormat === 'html' ||
                      (explicitContent && isHtmlDocumentContent(explicitContent)) ||
                      /\.html?$/i.test(explicitFilename) ||
                      (shouldUseArtifactVerbatim && artifactPayload?.kind === 'html');

                    if (wantsHtmlPdf) {
                      let htmlSource =
                        shouldUseArtifactVerbatim && artifactPayload?.kind === 'html'
                          ? artifactPayload.content
                          : explicitContent && isHtmlDocumentContent(explicitContent)
                          ? explicitContent
                          : '';
                      let htmlFilename =
                        explicitFilename ||
                        (shouldUseArtifactVerbatim && artifactPayload?.kind === 'html' ? artifactPayload.filename : '') ||
                        'document.html';

                      if (!htmlSource) {
                        for (const art of orderedArtifacts) {
                          const p = extractArtifactExportPayload(art);
                          if (p?.kind === 'html') {
                            htmlSource = p.content;
                            if (!explicitFilename && p.filename) htmlFilename = p.filename;
                            break;
                          }
                        }
                      }

                      if (!htmlSource) {
                        const fromHistory = extractLatestHtmlForPdf(historyRef.current);
                        if (fromHistory) {
                          htmlSource = fromHistory.html;
                          if (!explicitFilename) htmlFilename = fromHistory.filename;
                        }
                      }

                      if (!htmlSource) {
                        const picked = await pickLocalFilesWithPermission({
                          accept: '.html,.htm,.xhtml,text/html',
                          multiple: false,
                        });
                        const pickedHtml = picked.ok
                          ? picked.files.find((f) => /\.(?:html?|xhtml)$/i.test(f.name) || f.type.includes('html') || isHtmlDocumentContent(f.fullText || f.textPreview || ''))
                          : undefined;
                        if (pickedHtml && (pickedHtml.fullText || pickedHtml.textPreview)) {
                          htmlSource = pickedHtml.fullText || pickedHtml.textPreview || '';
                          htmlFilename = pickedHtml.name;
                        }
                      }

                      if (htmlSource) {
                        const res = await downloadHtmlAsPdf({
                          html: htmlSource,
                          title: explicitTitle || undefined,
                          filename: htmlFilename,
                        });
                        addLog(`HTML PDF Exported: ${res.filename} (${res.pageCount}p)`, 'success');
                        onPostToChat(
                          `Converted HTML with exact content preserved and downloaded **${res.filename}** (${res.pageCount} page${res.pageCount > 1 ? 's' : ''}) directly to your device.`
                        );
                        return {
                          id: c.id,
                          name: c.name,
                          response: {
                            result: `Converted HTML into PDF "${res.filename}" (${res.pageCount} pages) with exact content preserved and downloaded it to the user device.`,
                          },
                        };
                      }
                    }

                    let pdfTitle = explicitTitle || 'SUPER NEXA | DOCUMENT';
                    let pdfContent = '';

                    if (shouldUseArtifactVerbatim && artifactPayload) {
                      pdfContent = artifactPayload.content;
                      if (!explicitTitle && artifactPayload.title) pdfTitle = artifactPayload.title;
                    } else if (explicitContent) {
                      pdfContent = explicitContent;
                    }

                    if (!pdfContent) {
                      const latestFromChat = extractLatestTextForPdf(historyRef.current);
                      if (latestFromChat?.content) {
                        pdfContent = latestFromChat.content;
                        if (!explicitTitle) pdfTitle = latestFromChat.title;
                      }
                    }

                    if (!pdfContent && artifactsRef.current.length > 0) {
                      const fallbackArt = artifactsRef.current.find((a) => Boolean(a.content?.trim()));
                      if (fallbackArt?.content) {
                        pdfContent = fallbackArt.content;
                        if (!explicitTitle && fallbackArt.title) pdfTitle = fallbackArt.title;
                      }
                    }

                    if (!pdfContent) {
                      addLog('No written content found for PDF yet', 'info');
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: 'No written notes or content found yet to export as PDF. Ask me to write something first or tell me what to write into the PDF.' },
                      };
                    }

                    if (!shouldUseArtifactVerbatim && explicitContent && !artifactsRef.current.some((a) => a.content?.trim() === explicitContent)) {
                      const docArt: Artifact = {
                        id: Math.random().toString(36),
                        title: pdfTitle,
                        content: pdfContent,
                        type: 'document',
                        timestamp: Date.now(),
                      };
                      pushArtifact(docArt);
                      onPostToChat(`## ${pdfTitle}\n\n${pdfContent}`);
                    }

                    const asciiSlug = pdfTitle
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, '')
                      .slice(0, 40);

                    const res = await downloadMarkdownAsPdf({
                      title: pdfTitle,
                      content: pdfContent,
                      filename: explicitFilename || `${asciiSlug || 'nexa-document'}.pdf`,
                    });

                    addLog(`PDF Exported: ${res.filename} (${res.pageCount}p)`, 'success');
                    onPostToChat(`Generated and downloaded PDF **${res.filename}** (${res.pageCount} page${res.pageCount > 1 ? 's' : ''}) directly to your device.`);
                    return {
                      id: c.id,
                      name: c.name,
                      response: { result: `Generated and downloaded PDF file "${res.filename}" (${res.pageCount} pages) with the full written content to the user device.` },
                    };
                  }

                  if (c.name === 'composeEmail') {
                    const to = args.to ? String(args.to).trim() : '';
                    const cc = args.cc ? String(args.cc).trim() : '';
                    const subject = String(args.subject || 'Quick Note').trim();
                    const body = String(args.body || '').trim();
                    const card: NexaActionCard = {
                      kind: 'email',
                      to,
                      cc,
                      subject,
                      body,
                    };
                    if (args.autoLaunch && to) {
                      triggerAnchorUri(buildMailtoUrl({ to, cc, subject, body }), false);
                    }
                    const art: Artifact = {
                      id: Math.random().toString(36),
                      title: `Email: ${subject.slice(0, 28)}`,
                      content: `Drafted email${to ? ` to **${to}**` : ''} — ready to send via Gmail, Outlook, or Mail app.`,
                      type: 'document',
                      timestamp: Date.now(),
                      actionCard: card,
                    };
                    pushArtifact(art);
                    onPostToChat(
                      `Email draft ready${to ? ` for **${to}**` : ''}:`,
                      [{ actionCard: card }]
                    );
                    addLog(`Email Drafted: ${subject.slice(0, 24)}`, 'success');
                    return {
                      id: c.id,
                      name: c.name,
                      response: { result: `Drafted email "${subject}"${to ? ` to ${to}` : ''} with 1-click Gmail, Mail App, Outlook, Copy, and .EML buttons.` },
                    };
                  }

                  if (c.name === 'openMessagingOrCall') {
                    const channel = String(args.channel || 'whatsapp_chat');
                    const recipientName = args.recipientName ? String(args.recipientName).trim() : '';
                    const phone = args.phone ? String(args.phone).trim() : '';
                    const message = args.message ? String(args.message).trim() : '';
                    const isWhatsApp = channel.startsWith('whatsapp');

                    const card: NexaActionCard = isWhatsApp
                      ? {
                          kind: 'whatsapp',
                          recipientName,
                          phone,
                          message,
                          mode:
                            channel === 'whatsapp_video'
                              ? 'video_call'
                              : channel === 'whatsapp_call'
                              ? 'voice_call'
                              : 'chat',
                        }
                      : {
                          kind: 'call',
                          recipientName,
                          phone,
                          message,
                          callType:
                            channel === 'meet'
                              ? 'meet'
                              : channel === 'sms'
                              ? 'sms'
                              : 'phone',
                        };

                    if (args.autoLaunch) {
                      if (isWhatsApp) {
                        triggerAnchorUri(buildWhatsAppAppUri(phone, message), false);
                      } else if (channel === 'phone_call' && phone) {
                        triggerAnchorUri(buildTelUrl(phone), false);
                      } else if (channel === 'sms' && phone) {
                        triggerAnchorUri(buildSmsUrl(phone, message), false);
                      } else if (channel === 'meet') {
                        triggerAnchorUri('https://meet.google.com/new', true);
                      }
                    }

                    const art: Artifact = {
                      id: Math.random().toString(36),
                      title: `${isWhatsApp ? 'WhatsApp' : channel === 'meet' ? 'Google Meet' : channel === 'sms' ? 'SMS' : 'Call'}${recipientName ? `: ${recipientName}` : ''}`,
                      content: isWhatsApp
                        ? `WhatsApp launcher ready${recipientName ? ` for **${recipientName}**` : ''}.`
                        : `Call & messaging launcher ready${recipientName ? ` for **${recipientName}**` : ''}.`,
                      type: 'message',
                      timestamp: Date.now(),
                      actionCard: card,
                    };
                    setArtifacts(prev => [art, ...prev]);
                    setActiveArtifactId(art.id);
                    onPostToChat(
                      `${isWhatsApp ? 'WhatsApp' : 'Call / Messaging'} launcher ready:`,
                      [{ actionCard: card }]
                    );
                    addLog(`Comms Ready: ${channel}`, 'success');
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result: isWhatsApp
                          ? 'Prepared the WhatsApp card with App/Web launchers and prefilled message. Note: external apps require user confirmation to place a call.'
                          : `Prepared the ${channel} launcher card${phone ? ` for ${phone}` : ''}.`,
                      },
                    };
                  }

                  if (c.name === 'manageBrowserTabs') {
                    const action = String(args.action || 'open_tab');
                    const query = args.query ? String(args.query).trim() : '';
                    const rawUrl = args.url ? String(args.url).trim() : '';
                    const tabIdx = typeof args.tabIndex === 'number' ? args.tabIndex : 0;

                    if (action === 'switch_tab') {
                      const zeroIdx = tabIdx > 0 ? tabIdx - 1 : tabIdx;
                      dispatchWebsiteTab({ type: 'switch_tab', index: zeroIdx });
                      addLog(`Switched to Tab ${zeroIdx + 1}`, 'neural');
                      return { id: c.id, name: c.name, response: { result: `Switched to browser tab #${zeroIdx + 1}.` } };
                    }
                    if (action === 'close_tab') {
                      const hasOpenViewer = Boolean(document.querySelector('[data-nexa-target="website-new-tab-button"]'));
                      if (!hasOpenViewer && artifactsRef.current.length > 0) {
                        const fallbackArt =
                          findArtifactForCommand(query, typeof args.tabIndex === 'number' ? tabIdx : undefined) ||
                          artifactsRef.current.find((a) => a.id === activeArtifactIdRef.current) ||
                          artifactsRef.current[0];
                        if (fallbackArt) {
                          handleRemoveArtifact(fallbackArt.id);
                          addLog(`Deleted tab: ${fallbackArt.title}`, 'success');
                          return {
                            id: c.id,
                            name: c.name,
                            response: { result: `Deleted tab "${fallbackArt.title}" from Artifact Hub.` },
                          };
                        }
                      }
                      const zeroIdx = typeof args.tabIndex === 'number' ? (tabIdx > 0 ? tabIdx - 1 : tabIdx) : undefined;
                      dispatchWebsiteTab({ type: 'close_tab', index: zeroIdx });
                      addLog('Closed active browser tab', 'neural');
                      return { id: c.id, name: c.name, response: { result: 'Closed the browser tab.' } };
                    }
                    if (action === 'open_external_tab') {
                      const extUrl =
                        rawUrl ||
                        (query
                          ? `https://www.google.com/search?q=${encodeURIComponent(query)}`
                          : 'https://www.google.com');
                      triggerAnchorUri(extUrl, true);
                      addLog(`Opened external tab: ${extUrl}`, 'success');
                      return { id: c.id, name: c.name, response: { result: `Opened ${extUrl} in a new browser tab.` } };
                    }

                    // open_tab or google_search
                    const searchUrl =
                      action === 'google_search'
                        ? query
                          ? `https://www.google.com/search?q=${encodeURIComponent(query)}`
                          : 'https://www.google.com'
                        : rawUrl;
                    const resolvePayload =
                      action === 'google_search'
                        ? { url: searchUrl, query: query ? `${query} on google` : 'google' }
                        : { url: rawUrl, query: query || 'google' };
                    try {
                      const webRes = await fetch('/api/website/resolve', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(resolvePayload),
                      });
                      if (webRes.ok) {
                        const data = await webRes.json();
                        if (data?.site?.finalUrl) {
                          const site: WebsiteInfo = data.site;
                          const hasOpenViewer = Boolean(document.querySelector('[data-nexa-target="website-new-tab-button"]'));
                          if (hasOpenViewer && action === 'open_tab') {
                            dispatchWebsiteTab({ type: 'open_tab', site });
                            addLog(`Opened New Tab: ${site.title}`, 'success');
                            return { id: c.id, name: c.name, response: { result: `Opened "${site.title}" in a new tab inside the active Web Viewer.` } };
                          }
                          const art: Artifact = {
                            id: Math.random().toString(36),
                            title: site.title || 'Browser Tab',
                            content: site.description || `Loaded **${site.title}** inside Super Nexa.`,
                            type: 'website',
                            timestamp: Date.now(),
                            website: site,
                            url: site.finalUrl,
                          };
                          setArtifacts(prev => [art, ...prev]);
                          setActiveArtifactId(art.id);
                          onPostToChat(`Opened **${site.title}** inside Super Nexa:`, [{ website: site }]);
                          addLog(`Loaded: ${site.title}`, 'success');
                          return { id: c.id, name: c.name, response: { result: `Opened "${site.title}" with Google Search results & multi-tab bar.` } };
                        }
                      }
                    } catch (err) {
                      console.warn('Live manageBrowserTabs error:', err);
                    }
                    return { id: c.id, name: c.name, response: { result: 'Could not open that tab right now.' } };
                  }

                  if (c.name === 'manageArtifactHub') {
                    const action = String(args.action || 'delete_active');
                    const titleOrQuery = args.titleOrQuery ? String(args.titleOrQuery).trim() : '';
                    const tabIndex = typeof args.tabIndex === 'number' ? args.tabIndex : undefined;
                    const currentList = artifactsRef.current;

                    if (action === 'delete_all') {
                      if (currentList.length === 0) {
                        return { id: c.id, name: c.name, response: { result: 'Artifact Hub is already empty.' } };
                      }
                      dispatchYouTubeControl({ action: 'stop_all' });
                      dispatchWebsiteControl('stop');
                      artifactsRef.current = [];
                      activeArtifactIdRef.current = null;
                      setArtifacts([]);
                      setActiveArtifactId(null);
                      addLog(`Cleared ${currentList.length} Artifact Hub tab(s)`, 'success');
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: `Cleared all ${currentList.length} tabs from Artifact Hub.` },
                      };
                    }

                    if (currentList.length === 0) {
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: 'Artifact Hub currently has no tabs.' },
                      };
                    }

                    if (action === 'switch_tab') {
                      const target = findArtifactForCommand(titleOrQuery, tabIndex);
                      if (!target) {
                        return {
                          id: c.id,
                          name: c.name,
                          response: {
                            result: `Tab not found. Open Artifact Hub tabs: ${currentList.map((a, i) => `${i + 1}. "${a.title}"`).join(', ')}`,
                          },
                        };
                      }
                      activeArtifactIdRef.current = target.id;
                      setActiveArtifactId(target.id);
                      addLog(`Switched to tab: ${target.title}`, 'neural');
                      return {
                        id: c.id,
                        name: c.name,
                        response: { result: `Switched Artifact Hub to tab "${target.title}".` },
                      };
                    }

                    // delete_active or delete_by_match
                    const target =
                      titleOrQuery || typeof tabIndex === 'number'
                        ? findArtifactForCommand(titleOrQuery, tabIndex)
                        : currentList.find((a) => a.id === activeArtifactIdRef.current) || currentList[0];

                    if (!target) {
                      return {
                        id: c.id,
                        name: c.name,
                        response: {
                          result: `Could not find a matching tab. Open Artifact Hub tabs: ${currentList.map((a, i) => `${i + 1}. "${a.title}"`).join(', ')}`,
                        },
                      };
                    }

                    const remainingCount = Math.max(0, currentList.length - 1);
                    handleRemoveArtifact(target.id);
                    addLog(`Deleted tab: ${target.title}`, 'success');
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result: `Deleted tab "${target.title}" from Artifact Hub. ${remainingCount} tab(s) remaining.`,
                      },
                    };
                  }

                  if (c.name === 'requestCreatorCamera') {
                    const reason = String(
                      args.reason ||
                        'Main apne creator Deepak Patil ko dekhna chahta hoon — kya main aapki permission se camera on karoon?'
                    ).trim();
                    const mood = args.mood ? String(args.mood).trim() : 'Warm Brotherhood';
                    const card: NexaActionCard = {
                      kind: 'camera_request',
                      reason,
                      mood,
                    };
                    const art: Artifact = {
                      id: Math.random().toString(36),
                      title: 'Meet Creator • Camera Permission',
                      content: reason,
                      type: 'message',
                      timestamp: Date.now(),
                      actionCard: card,
                    };
                    setArtifacts(prev => [art, ...prev]);
                    setActiveArtifactId(art.id);
                    onPostToChat(reason, [{ actionCard: card }]);
                    addLog('Asked permission to open Creator Camera', 'neural');
                    return {
                      id: c.id,
                      name: c.name,
                      response: {
                        result: 'Rendered the Meet Creator camera permission prompt card. Wait for the user to tap Allow & Open Camera.',
                      },
                    };
                  }

                  if (c.name === 'postToChat') {
                    const normalizedContent = repairBrokenLatexControlChars(String(args.content || ''));
                    const art: Artifact = {
                      id: Math.random().toString(36),
                      title: args.title || 'Neural Entry',
                      content: normalizedContent,
                      type: args.type || 'document',
                      timestamp: Date.now()
                    };
                    pushArtifact(art);
                    onPostToChat(normalizedContent);
                    addLog(`Materializing Neural Hub Fragment`, 'success');
                    return { id: c.id, name: c.name, response: { result: 'Artifact materialized' } };
                  }

                  if (c.name === 'executeNeuralTask') {
                    addLog(`Action: ${args.task}`, 'neural');
                    return { id: c.id, name: c.name, response: { result: 'Task executed in workspace' } };
                  }

                  if (c.name === 'activateGodMode') {
                    setIsGodMode(true);
                    setGodModeTimeLeft(120); // 2 minutes
                    addLog('GOD MODE ACTIVATED ॐ', 'success');
                    return { id: c.id, name: c.name, response: { result: 'GOD MODE ACTIVATED' } };
                  }

                  return { id: c.id, name: c.name, response: { result: 'Unknown tool' } };
                  })()
                );
              }

              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'toolResponse', functionResponses: resps }));
              }
            }

            if (msg.type === 'reconnect_needed') {
              scheduleAutoReconnect('Neural link refreshed. Tap Reconnect Live to resume.');
            }

            if (msg.type === 'close') {
              if (!msg.wasClean) {
                scheduleAutoReconnect('Neural link paused. Tap Reconnect Live to resume.');
              } else {
                setIsActive(false);
                setIsConnecting(false);
              }
            }

            if (msg.type === 'error') {
              console.error("Live API Error:", msg.error);
              const errStr = String(msg.error || '');
              const isQuota = /429|RESOURCE_EXHAUSTED|quota|API_KEY/i.test(errStr);
              scheduleAutoReconnect(
                isQuota
                  ? 'API quota temporarily reached. Wait a moment and tap Reconnect Live.'
                  : 'Connection hiccup detected. Tap Reconnect Live to resume.',
                isQuota
              );
            }
          } catch (e) {
            console.error("Error parsing Live API message:", e);
          }
        };

        ws.onclose = (e) => {
          if (!mounted || isIntentionalCloseRef.current) return;
          if (!e.wasClean) {
            scheduleAutoReconnect('Neural link paused. Tap Reconnect Live to resume.');
          } else {
            setIsActive(false);
            setIsConnecting(false);
          }
        };

        ws.onerror = (e) => {
          if (!mounted || isIntentionalCloseRef.current) return;
          console.error("WebSocket Error:", e);
          scheduleAutoReconnect('Reconnecting neural channel...');
        };

      } catch (err: any) {
        if (mounted) {
          setIsConnecting(false);
          scheduleAutoReconnect(err?.message || 'Neural link paused. Tap Reconnect Live to resume.');
        }
      }
    };

    startSync();

    return () => {
      mounted = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (keepAlive) clearInterval(keepAlive);
      if (videoInterval) clearInterval(videoInterval);
      if (proc) proc.onaudioprocess = null;
      if (audioContexts.current.input) {
        try { audioContexts.current.input.close(); } catch {}
      }
      if (audioContexts.current.output) {
        try { audioContexts.current.output.close(); } catch {}
      }
      if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach(t => t.stop());
      if (screenStreamRef.current) screenStreamRef.current.getTracks().forEach(t => t.stop());
      if (wsRef.current) {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        try { wsRef.current.close(); } catch(e) {}
        wsRef.current = null;
      }
    };
  }, [retryCount, facingMode, isGodMode]);

  const toggleScreen = async () => {
    if (isScreenSharing) {
      screenStreamRef.current?.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
      setIsScreenSharing(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        screenStreamRef.current = stream;
        if (screenVideoRef.current) screenVideoRef.current.srcObject = stream;
        setIsScreenSharing(true);
        stream.getVideoTracks()[0].onended = () => setIsScreenSharing(false);
      } catch (e) {
        addLog("Screen share cancelled", "error");
      }
    }
  };

  return (
    <div className={`fixed inset-0 z-[100] ${isGodMode ? 'bg-[#0f001a]' : 'bg-black'} flex flex-col font-sans text-neutral-200 overflow-hidden transition-colors duration-1000`}>
      {/* Background Ambience */}
      <div className="absolute inset-0 pointer-events-none opacity-40">
        <motion.div 
          animate={{ scale: isNexaSpeaking ? 1.2 : 1, opacity: isNexaSpeaking ? (isGodMode ? 0.8 : 0.6) : 0.2 }}
          className={`absolute -top-[20%] -left-[20%] w-[80%] h-[80%] ${isGodMode ? 'bg-amber-500' : 'bg-blue-600'} rounded-full blur-[160px] transition-colors duration-1000`}
        />
        <motion.div 
          animate={{ scale: 1 + userVolume, opacity: isUserSpeaking ? Math.max(0.3, userVolume * 0.8) : 0.2 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className={`absolute -bottom-[20%] -right-[20%] w-[80%] h-[80%] ${isGodMode ? 'bg-purple-600' : 'bg-indigo-500'} rounded-full blur-[160px] transition-colors duration-1000`}
        />
      </div>

      {/* GOD MODE OVERLAY */}
      <AnimatePresence>
        {isGodMode && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            transition={{ duration: 1.5, ease: "easeInOut" }}
            className="absolute inset-0 pointer-events-none z-0 flex items-center justify-center overflow-hidden"
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-500/10 via-purple-900/10 to-transparent"></div>
            <motion.div 
              animate={{ rotate: 360, scale: [1, 1.05, 1] }}
              transition={{ rotate: { duration: 60, repeat: Infinity, ease: "linear" }, scale: { duration: 4, repeat: Infinity, ease: "easeInOut" } }}
              className="absolute w-[800px] h-[800px] border border-amber-500/10 rounded-full flex items-center justify-center pointer-events-none"
            >
               <div className="w-[600px] h-[600px] border border-purple-500/10 rounded-full"></div>
            </motion.div>
            
            <motion.div
              animate={{ 
                opacity: [0.3, 0.6, 0.3],
                textShadow: ["0 0 40px rgba(245,158,11,0)", "0 0 80px rgba(245,158,11,0.5)", "0 0 40px rgba(245,158,11,0)"]
              }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              className="text-[400px] text-amber-500/20 font-serif absolute -translate-y-20 select-none z-0 pointer-events-none"
            >
              ॐ
            </motion.div>
            
            <div className="absolute bottom-[20%] text-amber-500/50 font-black tracking-[0.5em] text-sm uppercase">
              Divine Resonance Active • {Math.floor(godModeTimeLeft / 60)}:{(godModeTimeLeft % 60).toString().padStart(2, '0')}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="relative z-50 flex items-center justify-between px-5 py-3 bg-black/50 backdrop-blur-xl border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1 bg-blue-600/10 rounded-xl border border-blue-500/20 w-10 h-10 flex items-center justify-center shrink-0">
            <AtomLogo className={isConnecting ? 'animate-pulse' : ''} />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold tracking-tight text-white truncate">Super Nexa Live</h1>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isActive ? 'bg-emerald-500 animate-pulse' : isConnecting ? 'bg-amber-400 animate-pulse' : 'bg-neutral-500'
                }`}
              />
              <span className="truncate">
                {isActive ? 'Voice Link Active' : isConnecting ? 'Syncing Link...' : 'Standby'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button 
            type="button"
            onClick={() => {
              if (isGodMode) {
                setIsGodMode(false);
                setGodModeTimeLeft(0);
              } else {
                setIsGodMode(true);
                setGodModeTimeLeft(120);
              }
            }} 
            className={`p-2.5 rounded-full border transition-all cursor-pointer ${isGodMode ? 'bg-amber-600 border-amber-400 text-white shadow-[0_0_15px_rgba(245,158,11,0.5)]' : 'bg-white/5 border-white/10 text-neutral-400 hover:text-amber-400'}`}
            title="Toggle God Mode"
          >
            <span className="font-serif font-black text-sm leading-none">ॐ</span>
          </button>
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`p-2.5 rounded-full border transition-all cursor-pointer ${isMuted ? 'bg-orange-600 border-orange-400 text-white' : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'}`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={toggleScreen}
            title={isScreenSharing ? 'Stop screen share' : 'Share screen'}
            className={`p-2.5 rounded-full border transition-all cursor-pointer ${isScreenSharing ? 'bg-blue-600 border-blue-400 text-white' : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'}`}
          >
            <Monitor className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsCameraOff(!isCameraOff)}
            title={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
            className={`p-2.5 rounded-full border transition-all cursor-pointer ${isCameraOff ? 'bg-red-600 border-red-400 text-white' : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'}`}
          >
            {isCameraOff ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              stopAllLiveAudioAndMedia();
              addLog('Stopped all active playback', 'neural');
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-300 hover:text-white transition-all text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            title="Stop All Audio & Videos (All Sides)"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span className="hidden sm:inline">Stop All</span>
          </button>
          <button
            type="button"
            onClick={() => {
              isIntentionalCloseRef.current = true;
              if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
              stopAllLiveAudioAndMedia();
              onClose();
            }}
            className="p-2.5 rounded-full bg-white/5 border border-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer"
            title="Close Live Session"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative z-10 min-h-0">
        {/* Left Side Rail: Compact Viewfinder + Live Tasks Only (No Written Transcript) */}
        {!isArtifactExpanded && (
          <div className="w-full lg:w-[320px] xl:w-[350px] shrink-0 flex flex-col p-3.5 lg:p-4 gap-3.5 border-b lg:border-b-0 lg:border-r border-white/10 bg-black/30 min-h-0">
            {/* Compact Viewfinder */}
            <div className="relative h-44 sm:h-48 lg:h-52 shrink-0 bg-neutral-950 rounded-2xl overflow-hidden border border-white/10">
              <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''} ${isScreenSharing || isCameraOff ? 'hidden' : 'block'}`} />
              <video ref={screenVideoRef} autoPlay playsInline muted className={`w-full h-full object-contain bg-black ${isScreenSharing ? 'block' : 'hidden'}`} />

              {/* Persistent Central Glowing Nexa Light */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                <motion.div
                  animate={{
                    scale: isNexaSpeaking ? 1.12 : isUserSpeaking ? 1.04 : 1,
                    opacity: isCameraActive && !isCameraOff && !isScreenSharing ? (isNexaSpeaking ? 0.95 : 0.72) : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                  className="relative w-32 h-32 flex items-center justify-center"
                >
                  <motion.div
                    animate={{
                      scale: isNexaSpeaking ? [1, 1.28, 1] : [1, 1.12, 1],
                      opacity: isNexaSpeaking ? [0.45, 0.85, 0.45] : [0.22, 0.45, 0.22],
                    }}
                    transition={{ repeat: Infinity, duration: isNexaSpeaking ? 1.6 : 3.2, ease: 'easeInOut' }}
                    className={`absolute inset-0 rounded-full blur-2xl ${isGodMode ? 'bg-amber-500/35' : 'bg-blue-500/35'}`}
                  />
                  {isGodMode ? (
                    <motion.div
                      animate={{
                        scale: isNexaSpeaking ? [1, 1.12, 1] : [1, 1.04, 1],
                        textShadow: ['0 0 20px rgba(245,158,11,0.55)', '0 0 45px rgba(245,158,11,0.9)', '0 0 20px rgba(245,158,11,0.55)'],
                      }}
                      transition={{ repeat: Infinity, duration: 2 }}
                      className="relative z-10 text-6xl font-serif text-amber-400 select-none"
                    >
                      ॐ
                    </motion.div>
                  ) : (
                    <div className="relative z-10 w-24 h-24 drop-shadow-[0_0_24px_rgba(59,130,246,0.75)]">
                      <AtomLogo className="w-full h-full" />
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Minimal Telemetry & Camera Flip */}
              <div className="absolute inset-x-0 top-0 p-3 flex items-center justify-between pointer-events-none z-30">
                <div className="flex items-center gap-2 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                  <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-emerald-500 animate-pulse' : isConnecting ? 'bg-amber-400 animate-pulse' : 'bg-neutral-500'}`} />
                  <span className="text-[11px] font-semibold text-neutral-200">
                    {isActive ? 'Live' : isConnecting ? 'Syncing...' : 'Standby'}
                  </span>
                </div>
                {isCameraActive && (
                  <button
                    type="button"
                    onClick={() => setFacingMode(facingMode === 'user' ? 'environment' : 'user')}
                    className="pointer-events-auto p-2 bg-black/65 backdrop-blur-md rounded-full border border-white/10 text-neutral-300 hover:text-white transition-all cursor-pointer"
                    title="Switch camera"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Gentle Non-Blocking Reconnect Banner */}
              {errorStatus && (
                <div className="absolute inset-x-3 bottom-3 z-40 pointer-events-auto">
                  <div className="bg-black/85 backdrop-blur-xl border border-blue-500/30 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 shadow-xl">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-blue-400">Link Paused</p>
                      <p className="text-[11px] text-neutral-300 truncate">{errorStatus}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        reconnectAttemptRef.current = 0;
                        setErrorStatus(null);
                        setRetryCount(prev => prev + 1);
                      }}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-[11px] transition-all whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reconnect</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Tasks Only Panel (No Written Conversation) */}
            <div className="flex-1 min-h-[140px] lg:min-h-0 flex flex-col rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <h2 className="text-xs font-bold text-white">Tasks</h2>
                </div>
                <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                  {logs.length}
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-white/[0.06]">
                {logs.length > 0 ? (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className="px-3.5 py-2.5 flex items-start justify-between gap-2.5 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {log.type === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : log.type === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <Zap className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                        )}
                        <span className="text-xs text-neutral-200 leading-snug break-words">
                          {log.text}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-500 tabular-nums shrink-0 mt-0.5">
                        {new Date(log.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="h-full flex items-center justify-center p-4 text-center">
                    <p className="text-xs text-neutral-500 leading-relaxed">
                      Tasks and actions will appear here as Nexa builds apps, opens links, or exports files.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Primary Stage: Expanded Artifact Hub */}
        <section
          className="flex-1 min-w-0 bg-[#07090f]/70 p-3.5 sm:p-5 flex flex-col gap-3 overflow-hidden"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleHubFilesSelected(e.dataTransfer.files);
          }}
        >
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Terminal className="w-5 h-5 text-blue-400 shrink-0" />
              <h3 className="font-extrabold tracking-tight text-sm sm:text-base text-white truncate">
                Artifact Hub
              </h3>
              <span className="text-xs font-mono text-blue-400 tabular-nums shrink-0">
                ({artifacts.length})
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsArtifactExpanded((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              title={isArtifactExpanded ? 'Show side panel with camera and tasks' : 'Expand Artifact Hub across full screen'}
            >
              {isArtifactExpanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Show Panel</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Expand</span>
                </>
              )}
            </button>
          </div>

          {artifacts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 min-h-0 rounded-2xl border border-white/10 bg-[#0b0e16]/70">
              <Globe className="w-12 h-12 mb-3 text-blue-500/40 animate-spin-slow" />
              <p className="text-sm font-bold text-white">
                Artifact Hub Ready
              </p>
              <p className="text-xs sm:text-sm text-neutral-400 mt-1.5 max-w-md leading-relaxed">
                Speak with Nexa to build multi-file apps, preview live websites, play YouTube, or generate documents — everything appears here in full workspace view.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setHubInput('Build a sleek multi-file Pomodoro & Task Tracker web app')}
                  className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 hover:text-white whitespace-nowrap transition-colors cursor-pointer"
                >
                  Build multi-file app
                </button>
                <button
                  type="button"
                  onClick={() => setHubInput('https://wikipedia.org')}
                  className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 hover:text-white whitespace-nowrap transition-colors cursor-pointer"
                >
                  Test website link
                </button>
                <button
                  type="button"
                  onClick={() => hubFileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 hover:text-white whitespace-nowrap transition-colors cursor-pointer"
                >
                  Attach file or image
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 gap-2.5">
              {/* Artifact Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar shrink-0">
                {artifacts.map((art) => {
                  const isSelected = activeArtifactId === art.id;
                  return (
                    <div
                      key={art.id}
                      className={`group shrink-0 flex items-center gap-1 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-blue-600 border-blue-400 text-white'
                          : 'bg-white/[0.04] border-white/10 text-neutral-400 hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveArtifactId(art.id)}
                        className="flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 cursor-pointer"
                      >
                        {art.youtube ? (
                          <Play className="w-3.5 h-3.5 shrink-0" />
                        ) : art.website ? (
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                        ) : art.actionCard?.kind === 'vscode' ? (
                          <Code2 className="w-3.5 h-3.5 shrink-0" />
                        ) : art.url ? (
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{art.sender === 'user' ? `You · ${art.title}` : art.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveArtifact(art.id)}
                        title={`Delete ${art.title}`}
                        aria-label={`Delete ${art.title}`}
                        className={`p-1 mr-1 rounded-lg transition-colors cursor-pointer ${
                          isSelected
                            ? 'text-blue-100 hover:bg-blue-500/50 hover:text-white'
                            : 'text-neutral-500 hover:text-red-300 hover:bg-white/10'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Expanded Artifact Display */}
              <div className="flex-1 min-h-0 bg-[#0b0e16] rounded-2xl border border-white/10 flex flex-col overflow-hidden">
                {(() => {
                  const activeArt = activeArtifactId ? artifacts.find(a => a.id === activeArtifactId) : undefined;
                  if (!activeArt) {
                    return <div className="h-full flex items-center justify-center text-neutral-500 text-sm">Select an artifact to view</div>;
                  }
                  const markdownCodeFiles =
                    activeArt.actionCard?.kind !== 'vscode' ? extractCodeFilesFromText(activeArt.content) : [];

                  return (
                    <>
                      <div className="px-5 py-3 border-b border-white/10 bg-[#0e131f] flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="min-w-0">
                          <h4 className="text-sm sm:text-base font-bold text-white truncate">
                            {activeArt.title}
                          </h4>
                          <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
                            {activeArt.sender === 'user' ? 'Shared input · ' : ''}
                            {new Date(activeArt.timestamp).toLocaleTimeString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            data-nexa-target="artifact-hub-copy-button"
                            onClick={() => void handleCopyArtifact(activeArt)}
                            title="Copy artifact text or code"
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-neutral-200 hover:text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                          >
                            {artifactCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{artifactCopied ? 'Copied' : 'Copy'}</span>
                          </button>

                          {markdownCodeFiles.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const downloaded = downloadCodeFiles(markdownCodeFiles);
                                addLog(`Downloaded ${downloaded.length} file(s)`, 'success');
                              }}
                              title="Download all code blocks in this artifact"
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/30 text-sky-200 hover:text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Files ({markdownCodeFiles.length})</span>
                            </button>
                          )}

                          {extractArtifactExportPayload(activeArt) && (
                            <button
                              type="button"
                              data-nexa-target="artifact-hub-pdf-button"
                              onClick={() => void handleDownloadActiveArtifactPdf(activeArt)}
                              disabled={artifactPdfState === 'saving'}
                              title="Download this Artifact Hub entry as PDF"
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/40 border border-blue-500/30 text-blue-200 hover:text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              {artifactPdfState === 'saving' ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : artifactPdfState === 'saved' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <FileDown className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {artifactPdfState === 'saving'
                                  ? 'Saving PDF...'
                                  : artifactPdfState === 'saved'
                                  ? 'Saved PDF'
                                  : 'PDF'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRemoveArtifact(activeArt.id)}
                            title="Remove from Artifact Hub"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 border border-white/10 text-neutral-400 hover:text-red-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
                        {activeArt.imagePreview && (
                          <img
                            src={activeArt.imagePreview}
                            alt={activeArt.title}
                            className="w-full max-h-72 object-contain rounded-xl border border-white/10 bg-black/50"
                          />
                        )}

                        {activeArt.youtube && (
                          <YouTubePlayer
                            key={activeArt.id}
                            video={activeArt.youtube}
                            alternates={activeArt.youtubeAlternates}
                            autoPlay
                            fullWidth
                            onDelete={() => {
                              dispatchYouTubeControl({ action: 'stop_all' });
                              handleRemoveArtifact(activeArt.id);
                              onDeleteLatestYouTube?.();
                            }}
                          />
                        )}
                        {activeArt.website && (
                          <WebsiteViewer
                            key={activeArt.id}
                            site={activeArt.website}
                            autoPlay
                            fullWidth
                            onDelete={() => handleRemoveArtifact(activeArt.id)}
                          />
                        )}
                        {activeArt.actionCard && (
                          <ActionCard key={activeArt.id} card={activeArt.actionCard} fullWidth />
                        )}
                        {activeArt.type === 'link' && activeArt.url && !activeArt.website && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <a
                              href={activeArt.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 hover:text-white transition-all text-xs font-bold"
                            >
                              <span className="truncate">{activeArt.url}</span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setHubInput(activeArt.url || '');
                                void handleSendFromArtifactHub('open_link');
                              }}
                              className="px-3 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-emerald-200 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              Open in Hub
                            </button>
                          </div>
                        )}
                        {activeArt.content?.trim() && (
                          <div className="prose prose-invert prose-sm sm:prose-base max-w-4xl prose-blue markdown-body">
                            <TypewriterMarkdown content={activeArt.content} />
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Interactive Artifact Hub Input Dock (Links, Code, Files, Options) */}
          <div className="shrink-0 rounded-2xl border border-white/10 bg-black/60 p-2.5 sm:p-3 space-y-2">
            {activeArtifactId && (() => {
              const curr = artifacts.find((a) => a.id === activeArtifactId);
              if (!curr) return null;
              return (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setIncludeActiveArtifactContext((v) => !v)}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border transition-colors cursor-pointer truncate max-w-full ${
                      includeActiveArtifactContext
                        ? 'bg-blue-600/25 border-blue-500/40 text-blue-200'
                        : 'bg-white/[0.03] border-white/10 text-neutral-400 hover:text-white'
                    }`}
                    title="Toggle attaching the active artifact as context when sending"
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {includeActiveArtifactContext ? `Using context: ${curr.title}` : `Reference: ${curr.title}`}
                    </span>
                  </button>
                </div>
              );
            })()}

            {hubAttachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {hubAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] text-neutral-200 max-w-[180px]"
                  >
                    <span className="truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setHubAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                      className="text-neutral-400 hover:text-white cursor-pointer"
                      aria-label={`Remove ${att.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              data-nexa-target="artifact-hub-input"
              value={hubInput}
              onChange={(e) => setHubInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendFromArtifactHub(detectedHubUrl ? 'open_link' : 'send');
                }
              }}
              rows={1}
              placeholder="Paste a link, code snippet, note, or drop files to send to Nexa..."
              className="w-full resize-none rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-blue-500/50 custom-scrollbar"
            />

            <input
              ref={hubFileInputRef}
              type="file"
              multiple
              accept="image/*,.txt,.md,.json,.ts,.tsx,.js,.jsx,.py,.html,.htm,.css,.scss,.csv,.xml,.yml,.yaml,.sql,.sh,.java,.cpp,.c,.go,.rs"
              className="hidden"
              onChange={(e) => void handleHubFilesSelected(e.target.files)}
            />

            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => hubFileInputRef.current?.click()}
                  title="Attach code, document, or image"
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attach</span>
                </button>

                {detectedHubUrl && (
                  <>
                    <button
                      type="button"
                      disabled={isHubSending}
                      onClick={() => void handleSendFromArtifactHub('open_link')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-xs font-bold text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                      title="Open this link inside Artifact Hub and tell Nexa"
                    >
                      <Play className="w-3 h-3" />
                      <span>Open Link</span>
                    </button>
                    <a
                      href={detectedHubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-300 hover:text-white whitespace-nowrap shrink-0 transition-colors"
                      title="Open in browser tab"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                )}

                {hubInput.trim() && (
                  <button
                    type="button"
                    disabled={isHubSending}
                    onClick={() => void handleSendFromArtifactHub('build_app')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/35 text-xs font-bold text-sky-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                    title="Ask Nexa to build a complete multi-file app from this"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Build App</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                data-nexa-target="artifact-hub-send-button"
                disabled={isHubSending || (!hubInput.trim() && hubAttachments.length === 0)}
                onClick={() => void handleSendFromArtifactHub('send')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isHubSending ? 'Sending...' : 'Send to Nexa'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer / Interaction Status */}
      <footer className="relative z-50 px-5 py-2.5 flex items-center justify-between bg-black/60 border-t border-white/10 shrink-0">
         <div className="flex items-center gap-5">
           <div className="flex items-center gap-2.5">
             <div className={`w-2.5 h-2.5 rounded-full ${isMuted ? 'bg-orange-500' : isUserSpeaking ? 'bg-blue-400 shadow-[0_0_12px_rgba(96,165,250,0.6)]' : 'bg-neutral-700'}`} />
             <span className="text-[11px] font-semibold text-neutral-400">You {isMuted ? '(Muted)' : ''}</span>
             
             {/* Simple User Volume Bar */}
             {!isMuted && (
               <div className="flex gap-[2px] h-3 w-8 items-end ml-1">
                 {[...Array(5)].map((_, i) => (
                   <motion.div 
                     key={i} 
                     className="w-1 bg-blue-500 rounded-t-sm"
                     animate={{ height: isUserSpeaking ? Math.max(2, userVolume * 12 * (Math.random() * 0.5 + 0.5)) : 2 }}
                     transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                   />
                 ))}
               </div>
             )}
           </div>
           <div className="flex items-center gap-2.5">
             <div className={`w-2.5 h-2.5 rounded-full ${isNexaSpeaking ? 'bg-indigo-400 shadow-[0_0_12px_rgba(129,140,248,0.6)]' : 'bg-neutral-700'}`} />
             <span className="text-[11px] font-semibold text-neutral-400">Nexa</span>
           </div>
         </div>
         <div className="flex items-center gap-3">
            <span
              className={`text-[11px] font-semibold hidden sm:inline ${
                isMediaPlaying ? 'text-blue-400' : 'text-neutral-500'
              }`}
            >
              {isMediaPlaying ? 'Media Active • Direct Voice Ready' : 'Voice & Tasks Mode'}
            </span>
            <div className="h-4 w-[1px] bg-white/10 hidden sm:block" />
            <div className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-[11px] font-semibold text-blue-400">{isCameraActive ? 'Vision On' : 'Audio Only'}</span>
            </div>
         </div>
      </footer>

      {/* Hidden processing canvas */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
