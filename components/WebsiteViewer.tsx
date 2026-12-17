import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Disc3,
  ExternalLink,
  FastForward,
  Globe,
  Maximize2,
  Minimize2,
  Monitor,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Rewind,
  RotateCcw,
  RotateCw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getDisplayHost,
  MusicTrackCandidate,
  NEXA_PLATFORM_SEARCH_EVENT,
  NEXA_WEBSITE_EVENT,
  NEXA_WEBSITE_TAB_EVENT,
  setWebsiteAudioPlayingState,
  WebsiteControlAction,
  WebsiteInfo,
  WebsiteTabCommand,
} from '../utils/website';
import { getYouTubeDuckFactor, NEXA_STOP_ALL_EVENT, NEXA_YOUTUBE_DUCK_EVENT } from '../utils/youtube';
import {
  adjustMasterVolume,
  getVolumeState,
  NEXA_VOLUME_EVENT,
  VolumeState,
} from '../utils/audioControl';

interface WebsiteViewerProps {
  site: WebsiteInfo;
  autoPlay?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
  onClose?: () => void;
  onDelete?: () => void;
}

const ZOOM_STEPS = [0.5, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.25, 2.5];

interface ViewerTab {
  id: string;
  history: WebsiteInfo[];
  historyIndex: number;
  renderMode: 'iframe' | 'reader';
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function buildSpotifyDeepLink(site: WebsiteInfo, fallbackQuery?: string): string {
  const urls = [site.externalUrl, site.finalUrl, site.url].filter(Boolean) as string[];
  for (const u of urls) {
    const match = u.match(/open\.spotify\.com\/(track|album|playlist|artist)\/([a-zA-Z0-9]+)/i);
    if (match) {
      return `spotify:${match[1].toLowerCase()}:${match[2]}`;
    }
    const searchMatch = decodeURIComponent(u).match(/open\.spotify\.com\/search\/(.+)/i);
    if (searchMatch?.[1]) {
      return `spotify:search:${encodeURIComponent(searchMatch[1])}`;
    }
  }
  if (fallbackQuery?.trim()) {
    return `spotify:search:${encodeURIComponent(fallbackQuery.trim())}`;
  }
  return site.appUriScheme || 'spotify:';
}

export const WebsiteViewer: React.FC<WebsiteViewerProps> = ({
  site,
  autoPlay = false,
  compact = false,
  fullWidth = false,
  onClose,
  onDelete,
}) => {
  const instanceId = useId();
  const fullscreenShellRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wasNativeFsRef = useRef<boolean>(false);

  const [shouldAutoPlay, setShouldAutoPlay] = useState(Boolean(autoPlay));
  const [tabs, setTabs] = useState<ViewerTab[]>(() => [
    {
      id: `tab-${Date.now()}`,
      history: [site],
      historyIndex: 0,
      renderMode: site.iframeEmbeddable ? 'iframe' : 'reader',
    },
  ]);
  const [activeTabIndex, setActiveTabIndex] = useState(0);

  const activeTab = tabs[activeTabIndex] || tabs[0];
  const history = activeTab.history;
  const historyIndex = activeTab.historyIndex;
  const renderMode = activeTab.renderMode;
  const currentSite = history[historyIndex] || site;

  const setRenderMode = (
    updater: 'iframe' | 'reader' | ((prev: 'iframe' | 'reader') => 'iframe' | 'reader')
  ) => {
    setTabs((prev) =>
      prev.map((tab, idx) =>
        idx === activeTabIndex
          ? { ...tab, renderMode: typeof updater === 'function' ? updater(tab.renderMode) : updater }
          : tab
      )
    );
  };

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isStopped, setIsStopped] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [viewMode, setViewMode] = useState<'normal' | 'small' | 'fullscreen'>('normal');
  const [zoom, setZoom] = useState(1);
  const [addressInput, setAddressInput] = useState(currentSite.finalUrl || currentSite.url);
  const [platformQuery, setPlatformQuery] = useState('');

  const tracks: MusicTrackCandidate[] = currentSite.tracks || [];
  const playableAudioTracks = useMemo(
    () => tracks.filter((t) => Boolean(t.previewUrl)),
    [tracks]
  );

  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | undefined>(
    currentSite.audioPreviewUrl || playableAudioTracks[0]?.previewUrl
  );
  const [activeTrackLabel, setActiveTrackLabel] = useState<string>(
    currentSite.trackTitle
      ? `${currentSite.trackTitle}${currentSite.trackArtist ? ` — ${currentSite.trackArtist}` : ''}`
      : ''
  );
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(() => getVolumeState().muted);

  useEffect(() => {
    setAddressInput(currentSite.finalUrl || currentSite.url);
    const firstAudio =
      currentSite.audioPreviewUrl ||
      (currentSite.tracks || []).find((t) => Boolean(t.previewUrl))?.previewUrl;
    setActiveAudioUrl(firstAudio);
    setActiveTrackIndex(0);
    setAudioCurrentTime(0);
    setAudioDuration(0);
    setIsAudioPlaying(false);
    setActiveTrackLabel(
      currentSite.trackTitle
        ? `${currentSite.trackTitle}${currentSite.trackArtist ? ` — ${currentSite.trackArtist}` : ''}`
        : ''
    );
  }, [currentSite]);

  useEffect(() => {
    if (autoPlay) {
      setShouldAutoPlay(true);
    }
  }, [autoPlay]);

  useEffect(() => {
    setWebsiteAudioPlayingState(instanceId, Boolean(activeAudioUrl && isAudioPlaying && !isStopped));
    return () => {
      setWebsiteAudioPlayingState(instanceId, false);
    };
  }, [instanceId, activeAudioUrl, isAudioPlaying, isStopped]);

  useEffect(() => {
    const applyVol = (v: VolumeState, duck = getYouTubeDuckFactor() ?? 1) => {
      setIsMuted(v.muted);
      if (audioRef.current) {
        audioRef.current.volume = v.muted ? 0 : Math.max(0, Math.min(1, (v.volume / 100) * duck));
        audioRef.current.muted = v.muted;
      }
    };
    applyVol(getVolumeState());
    const onVol = (ev: Event) => {
      const detail = (ev as CustomEvent<VolumeState>).detail;
      if (detail) applyVol(detail);
    };
    const onDuck = (ev: Event) => {
      const detail = (ev as CustomEvent<{ factor: number | null }>).detail;
      const nextDuck = typeof detail?.factor === 'number' ? detail.factor : 1;
      applyVol(getVolumeState(), nextDuck);
    };
    window.addEventListener(NEXA_VOLUME_EVENT, onVol);
    window.addEventListener(NEXA_YOUTUBE_DUCK_EVENT, onDuck);
    return () => {
      window.removeEventListener(NEXA_VOLUME_EVENT, onVol);
      window.removeEventListener(NEXA_YOUTUBE_DUCK_EVENT, onDuck);
    };
  }, [activeAudioUrl]);

  // Escape, +/-/0 Zoom keys & native fullscreen exit handling
  useEffect(() => {
    if (viewMode !== 'fullscreen') {
      wasNativeFsRef.current = false;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitFullscreenMode();
      } else if (e.key === '=' || e.key === '+') {
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        handleZoomOut();
      } else if (e.key === '0') {
        handleZoomReset();
      }
    };
    const onFsChange = () => {
      if (document.fullscreenElement) {
        wasNativeFsRef.current = true;
      } else if (wasNativeFsRef.current && viewMode === 'fullscreen') {
        wasNativeFsRef.current = false;
        setViewMode('normal');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [viewMode]);

  const enterFullscreenMode = () => {
    wasNativeFsRef.current = false;
    setViewMode('fullscreen');
    setTimeout(() => {
      try {
        if (fullscreenShellRef.current && fullscreenShellRef.current.requestFullscreen) {
          fullscreenShellRef.current
            .requestFullscreen()
            .then(() => {
              wasNativeFsRef.current = true;
            })
            .catch(() => {
              // Fullscreen CSS overlay fills the viewport cleanly inside sandboxes
            });
        }
      } catch {
        // graceful fallback
      }
    }, 60);
  };

  const exitFullscreenMode = () => {
    wasNativeFsRef.current = false;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
    setViewMode('normal');
  };

  const handleZoomIn = () => {
    setZoom((z) => ZOOM_STEPS.find((s) => s > z) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  };
  const handleZoomOut = () => {
    setZoom((z) => [...ZOOM_STEPS].reverse().find((s) => s < z) ?? ZOOM_STEPS[0]);
  };
  const handleZoomReset = () => setZoom(1);

  const handleAudioPlay = () => {
    setIsStopped(false);
    setShouldAutoPlay(true);
    audioRef.current?.play().catch(() => {});
  };

  const handleAudioPause = () => {
    audioRef.current?.pause();
  };

  const handleAudioRestart = () => {
    setIsStopped(false);
    setShouldAutoPlay(true);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  };

  const handleAudioSeekRelative = (deltaSec: number) => {
    if (!audioRef.current) return;
    const dur = audioRef.current.duration || 30;
    const next = Math.max(0, Math.min(dur, audioRef.current.currentTime + deltaSec));
    audioRef.current.currentTime = next;
    setAudioCurrentTime(next);
  };

  const handleAudioSeekTo = (targetSec: number) => {
    if (!audioRef.current) return;
    const dur = audioRef.current.duration || 30;
    const next = Math.max(0, Math.min(dur, targetSec));
    audioRef.current.currentTime = next;
    setAudioCurrentTime(next);
  };

  const handlePlayTrack = (track: MusicTrackCandidate, idx: number) => {
    setIsStopped(false);
    setShouldAutoPlay(true);
    setActiveTrackIndex(idx);
    setActiveTrackLabel(`${track.title}${track.artist ? ` — ${track.artist}` : ''}`);
    if (track.previewUrl) {
      setActiveAudioUrl(track.previewUrl);
      setTimeout(() => audioRef.current?.play().catch(() => {}), 100);
    }
  };

  const handleSelectRelativeTrack = (delta: number) => {
    if (playableAudioTracks.length === 0) return;
    const wrapped = (activeTrackIndex + delta + playableAudioTracks.length) % playableAudioTracks.length;
    const target = playableAudioTracks[wrapped];
    if (target) handlePlayTrack(target, wrapped);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    adjustMasterVolume({ type: nextMuted ? 'mute' : 'unmute' });
    if (audioRef.current) audioRef.current.muted = nextMuted;
  };

  const navigateTo = async (target: string, isUrl = true, inNewTab = false) => {
    const clean = target.trim();
    if (!clean) return;
    setIsLoading(true);
    setLoadError(null);
    setIsStopped(false);

    try {
      const res = await fetch('/api/website/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isUrl ? { url: clean } : { query: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.site) {
        throw new Error(data?.error || 'Could not open this website');
      }
      const nextSite: WebsiteInfo = data.site;
      setShouldAutoPlay(true);
      if (inNewTab) {
        const newTab: ViewerTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          history: [nextSite],
          historyIndex: 0,
          renderMode: nextSite.iframeEmbeddable ? 'iframe' : 'reader',
        };
        setTabs((prev) => {
          const next = [...prev, newTab];
          setActiveTabIndex(next.length - 1);
          return next;
        });
      } else {
        setTabs((prev) =>
          prev.map((tab, idx) => {
            if (idx !== activeTabIndex) return tab;
            const truncated = tab.history.slice(0, tab.historyIndex + 1);
            const nextHist = [...truncated, nextSite];
            return {
              ...tab,
              history: nextHist,
              historyIndex: nextHist.length - 1,
              renderMode: nextSite.iframeEmbeddable ? 'iframe' : 'reader',
            };
          })
        );
      }
      setFrameKey((k) => k + 1);
    } catch (err: any) {
      setLoadError(err?.message || 'Website could not be loaded');
    } finally {
      setIsLoading(false);
    }
  };

  const openGoogleNewTab = () => {
    const googleBlank: WebsiteInfo = {
      url: 'https://www.google.com',
      finalUrl: 'https://www.google.com',
      title: 'Google Search',
      description: 'Type any query in the search bar above or ask Super Nexa to write & search on Google.',
      siteName: 'google.com',
      favicon: 'https://www.google.com/s2/favicons?domain=google.com&sz=64',
      iframeEmbeddable: false,
      platformId: 'google',
      platformName: 'Google Search',
      searchUrlTemplate: 'https://www.google.com/search?q={q}',
      sections: [],
      links: [
        { text: 'Google Home', url: 'https://www.google.com' },
        { text: 'Google News', url: 'https://news.google.com' },
        { text: 'Gmail', url: 'https://mail.google.com' },
      ],
    };
    setTabs((prev) => {
      const next = [
        ...prev,
        {
          id: `tab-${Date.now()}`,
          history: [googleBlank],
          historyIndex: 0,
          renderMode: 'reader' as const,
        },
      ];
      setActiveTabIndex(next.length - 1);
      return next;
    });
  };

  const closeTabAt = (idxToClose: number) => {
    if (tabs.length <= 1) {
      handleDelete();
      return;
    }
    setTabs((prev) => {
      const next = prev.filter((_, idx) => idx !== idxToClose);
      setActiveTabIndex((curr) => (curr >= next.length ? next.length - 1 : curr > idxToClose ? curr - 1 : curr));
      return next;
    });
  };

  const runPlatformSearch = (q: string) => {
    const cleanQ = q.trim();
    if (!cleanQ) return;
    setPlatformQuery(cleanQ);
    if (currentSite.searchUrlTemplate) {
      const searchUrl = currentSite.searchUrlTemplate.replace('{q}', encodeURIComponent(cleanQ));
      navigateTo(searchUrl, true);
    } else {
      navigateTo(cleanQ, false);
    }
  };

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = addressInput.trim();
    if (!val) return;
    const looksLikeUrl = /^https?:\/\//i.test(val) || /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(val);
    navigateTo(val, looksLikeUrl);
  };

  const handleBack = () => {
    if (historyIndex > 0) {
      const idx = historyIndex - 1;
      setTabs((prev) =>
        prev.map((tab, tIdx) =>
          tIdx === activeTabIndex
            ? {
                ...tab,
                historyIndex: idx,
                renderMode: tab.history[idx].iframeEmbeddable ? 'iframe' : 'reader',
              }
            : tab
        )
      );
      setFrameKey((k) => k + 1);
      setIsStopped(false);
    }
  };

  const handleForward = () => {
    if (historyIndex < history.length - 1) {
      const idx = historyIndex + 1;
      setTabs((prev) =>
        prev.map((tab, tIdx) =>
          tIdx === activeTabIndex
            ? {
                ...tab,
                historyIndex: idx,
                renderMode: tab.history[idx].iframeEmbeddable ? 'iframe' : 'reader',
              }
            : tab
        )
      );
      setFrameKey((k) => k + 1);
      setIsStopped(false);
    }
  };

  const handleReload = () => {
    setIsStopped(false);
    setFrameKey((k) => k + 1);
    navigateTo(currentSite.finalUrl || currentSite.url, true);
  };

  const handleStop = () => {
    setIsStopped(true);
    setIsLoading(false);
    setShouldAutoPlay(false);
    setIsAudioPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (viewMode !== 'normal') exitFullscreenMode();
  };

  const handleDelete = () => {
    handleStop();
    if (onDelete) onDelete();
    else if (onClose) onClose();
  };

  const handlersRef = useRef({
    enterFullscreenMode,
    exitFullscreenMode,
    setViewMode,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
    handleStop,
    handleDelete,
    runPlatformSearch,
    handleAudioPlay,
    handleAudioPause,
    handleAudioRestart,
    handleAudioSeekRelative,
    handleAudioSeekTo,
    handleSelectRelativeTrack,
    handleToggleMute,
    isMuted,
  });
  handlersRef.current = {
    enterFullscreenMode,
    exitFullscreenMode,
    setViewMode,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
    handleStop,
    handleDelete,
    runPlatformSearch,
    handleAudioPlay,
    handleAudioPause,
    handleAudioRestart,
    handleAudioSeekRelative,
    handleAudioSeekTo,
    handleSelectRelativeTrack,
    handleToggleMute,
    isMuted,
  };

  useEffect(() => {
    const onStopAll = () => {
      handlersRef.current.handleStop();
    };
    const onWebsiteControl = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action: WebsiteControlAction; seconds?: number }>).detail;
      const action = detail?.action;
      if (!action) return;
      switch (action) {
        case 'play':
          handlersRef.current.handleAudioPlay();
          break;
        case 'pause':
          handlersRef.current.handleAudioPause();
          break;
        case 'stop':
          handlersRef.current.handleStop();
          break;
        case 'restart':
          handlersRef.current.handleAudioRestart();
          break;
        case 'next':
          handlersRef.current.handleSelectRelativeTrack(1);
          break;
        case 'prev':
          handlersRef.current.handleSelectRelativeTrack(-1);
          break;
        case 'seek_forward':
          handlersRef.current.handleAudioSeekRelative(detail?.seconds || 10);
          break;
        case 'seek_backward':
          handlersRef.current.handleAudioSeekRelative(-(detail?.seconds || 10));
          break;
        case 'seek_to':
          if (typeof detail?.seconds === 'number') {
            handlersRef.current.handleAudioSeekTo(detail.seconds);
          }
          break;
        case 'mute':
          if (!handlersRef.current.isMuted) handlersRef.current.handleToggleMute();
          break;
        case 'unmute':
          if (handlersRef.current.isMuted) handlersRef.current.handleToggleMute();
          break;
        case 'fullscreen':
          handlersRef.current.enterFullscreenMode();
          break;
        case 'small_screen':
          handlersRef.current.setViewMode('small');
          break;
        case 'normal_screen':
          handlersRef.current.exitFullscreenMode();
          break;
        case 'zoom_in':
          handlersRef.current.handleZoomIn();
          break;
        case 'zoom_out':
          handlersRef.current.handleZoomOut();
          break;
        case 'zoom_reset':
          handlersRef.current.handleZoomReset();
          break;
        case 'delete':
        case 'close':
          handlersRef.current.handleDelete();
          break;
      }
    };
    const onPlatformSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<{ query: string; platformId?: string }>).detail;
      if (detail?.query) {
        handlersRef.current.runPlatformSearch(detail.query);
      }
    };
    const onWebsiteTab = (ev: Event) => {
      const detail = (ev as CustomEvent<WebsiteTabCommand>).detail;
      if (!detail) return;
      if (detail.type === 'open_tab' && detail.site) {
        setShouldAutoPlay(true);
        setTabs((prev) => {
          const next = [
            ...prev,
            {
              id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              history: [detail.site],
              historyIndex: 0,
              renderMode: (detail.site.iframeEmbeddable ? 'iframe' : 'reader') as 'iframe' | 'reader',
            },
          ];
          setActiveTabIndex(next.length - 1);
          return next;
        });
      } else if (detail.type === 'switch_tab') {
        setTabs((prev) => {
          const targetIdx = Math.max(0, Math.min(prev.length - 1, detail.index));
          setActiveTabIndex(targetIdx);
          return prev;
        });
      } else if (detail.type === 'close_tab') {
        setTabs((prev) => {
          if (prev.length <= 1) return prev;
          const idxToRemove = typeof detail.index === 'number' ? detail.index : prev.length - 1;
          const next = prev.filter((_, i) => i !== idxToRemove);
          setActiveTabIndex((curr) => (curr >= next.length ? next.length - 1 : curr));
          return next;
        });
      }
    };
    window.addEventListener(NEXA_STOP_ALL_EVENT, onStopAll);
    window.addEventListener(NEXA_WEBSITE_EVENT, onWebsiteControl);
    window.addEventListener(NEXA_PLATFORM_SEARCH_EVENT, onPlatformSearch);
    window.addEventListener(NEXA_WEBSITE_TAB_EVENT, onWebsiteTab);
    return () => {
      window.removeEventListener(NEXA_STOP_ALL_EVENT, onStopAll);
      window.removeEventListener(NEXA_WEBSITE_EVENT, onWebsiteControl);
      window.removeEventListener(NEXA_PLATFORM_SEARCH_EVENT, onPlatformSearch);
      window.removeEventListener(NEXA_WEBSITE_TAB_EVENT, onWebsiteTab);
    };
  }, []);

  const targetHref = currentSite.externalUrl || currentSite.finalUrl || currentSite.url;
  const frameSrc = currentSite.finalUrl || currentSite.url;
  const host = getDisplayHost(targetHref);
  const isSpotify = currentSite.platformId === 'spotify';
  const spotifyDeepUri = isSpotify
    ? buildSpotifyDeepLink(currentSite, platformQuery)
    : currentSite.appUriScheme;
  const spotifyEmbedSrc =
    currentSite.spotifyEmbedUrl ||
    tracks.find((t) => Boolean(t.spotifyEmbedUrl))?.spotifyEmbedUrl;

  const renderCard = (mode: 'normal' | 'small' | 'fullscreen') => {
    const isFs = mode === 'fullscreen';
    const isSmall = mode === 'small';

    return (
      <div
        ref={isFs ? fullscreenShellRef : undefined}
        className={
          isFs
            ? 'fixed inset-0 z-[150] bg-[#08090e] flex flex-col overflow-hidden'
            : isSmall
            ? 'fixed bottom-4 right-4 z-[140] w-[330px] sm:w-[410px] rounded-2xl border border-blue-500/35 bg-[#0c0d14]/95 backdrop-blur-xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]'
            : fullWidth
            ? 'w-full rounded-2xl border border-blue-500/25 bg-[#0c0d14] overflow-hidden shadow-2xl flex flex-col'
            : 'my-4 rounded-2xl border border-blue-500/25 bg-[#0c0d14] overflow-hidden shadow-2xl max-w-2xl flex flex-col'
        }
      >
        {/* Multi-Tab Strip */}
        <div className="flex items-center gap-1 px-2.5 pt-2 pb-1.5 bg-[#090a10] border-b border-white/10 overflow-x-auto custom-scrollbar shrink-0">
          {tabs.map((tab, idx) => {
            const tabSite = tab.history[tab.historyIndex] || tab.history[0];
            const isTabActive = idx === activeTabIndex;
            return (
              <div
                key={tab.id}
                className={`group flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border text-[11px] font-semibold max-w-[175px] shrink-0 transition-all cursor-pointer ${
                  isTabActive
                    ? 'bg-blue-600/25 border-blue-500/40 text-white'
                    : 'bg-white/[0.03] border-white/5 text-neutral-400 hover:text-white hover:bg-white/[0.07]'
                }`}
                onClick={() => setActiveTabIndex(idx)}
              >
                {tabSite?.favicon ? (
                  <img src={tabSite.favicon} alt="" className="w-3.5 h-3.5 rounded shrink-0" referrerPolicy="no-referrer" />
                ) : (
                  <Globe className="w-3 h-3 text-blue-400 shrink-0" />
                )}
                <span className="truncate">{tabSite?.platformName || tabSite?.title || 'Tab'}</span>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTabAt(idx);
                    }}
                    className="p-0.5 rounded hover:bg-white/15 text-neutral-400 hover:text-white"
                    title="Close tab"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            data-nexa-target="website-new-tab-button"
            onClick={openGoogleNewTab}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-blue-600/25 border border-white/10 text-[10px] font-bold text-neutral-300 hover:text-white shrink-0 transition-all"
            title="Open New Google Tab"
          >
            <Plus className="w-3 h-3" />
            <span>New Tab</span>
          </button>
        </div>

        {/* Top Browser Title Bar */}
        <div
          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 shrink-0 ${
            isSpotify
              ? 'bg-gradient-to-r from-emerald-950/50 via-neutral-900 to-neutral-900'
              : 'bg-gradient-to-r from-blue-950/40 via-neutral-900 to-neutral-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {currentSite.favicon ? (
              <img
                src={currentSite.favicon}
                alt=""
                className="w-5 h-5 rounded shrink-0 bg-white/10 object-contain"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-6 h-6 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shrink-0">
                <Globe className="w-3.5 h-3.5 text-blue-400" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {currentSite.title || host}
              </p>
              <p className="text-[10px] text-neutral-400 truncate">
                {host} •{' '}
                <span className={renderMode === 'iframe' || spotifyEmbedSrc ? 'text-emerald-400' : 'text-blue-400'}>
                  {isSpotify
                    ? spotifyEmbedSrc
                      ? 'Spotify Player + Open Spotify'
                      : 'Spotify Music Discovery'
                    : renderMode === 'iframe'
                    ? 'Live Interactive Frame'
                    : 'Interactive Web View'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-nexa-target="website-smallscreen"
              onClick={() => (isSmall ? setViewMode('normal') : setViewMode('small'))}
              className={`p-1.5 rounded-lg border transition-all ${
                isSmall
                  ? 'bg-blue-600/25 border-blue-500/40 text-blue-300'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
              }`}
              title={isSmall ? 'Restore Normal Size' : 'Small Screen Mini-Browser'}
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-nexa-target="website-fullscreen"
              onClick={() => (isFs ? exitFullscreenMode() : enterFullscreenMode())}
              className={`p-1.5 rounded-lg border transition-all ${
                isFs
                  ? 'bg-blue-600/25 border-blue-500/40 text-blue-300'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
              }`}
              title={isFs ? 'Exit Full Screen' : 'Full Screen'}
            >
              {isFs ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            {spotifyDeepUri && (
              <a
                href={spotifyDeepUri}
                data-nexa-target="website-open-app"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold uppercase tracking-wider transition-all"
                title={`Launch ${currentSite.platformName || 'Desktop'} App`}
              >
                <Disc3 className="w-3 h-3" />
                {!isSmall && <span className="hidden sm:inline">App</span>}
              </a>
            )}

            <a
              href={targetHref}
              target="_blank"
              rel="noopener noreferrer"
              data-nexa-target={isSpotify ? 'open-spotify-button' : 'website-open-external'}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-white text-[10px] font-bold uppercase tracking-wider transition-all ${
                isSpotify
                  ? 'bg-[#1DB954] hover:bg-[#1ed760] text-black font-extrabold'
                  : 'bg-blue-600 hover:bg-blue-500'
              }`}
              title={isSpotify ? 'Open Spotify in real browser tab' : 'Open website in real browser tab'}
            >
              {!isSmall && (
                <span>
                  {isSpotify
                    ? 'Open Spotify'
                    : currentSite.platformId === 'google'
                    ? 'Google.com'
                    : currentSite.platformName
                    ? `Open ${currentSite.platformName}`
                    : 'Open Tab'}
                </span>
              )}
              <ExternalLink className="w-3 h-3" />
            </a>

            {(onDelete || onClose) && (
              <button
                type="button"
                data-nexa-target="website-delete"
                onClick={handleDelete}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/30 text-neutral-400 hover:text-red-300 border border-white/10 hover:border-red-500/40 transition-all"
                title="Close / Delete website viewer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation + Address + Zoom Bar */}
        <div className="px-2.5 py-2 bg-[#12131c] border-b border-white/5 flex flex-wrap items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-nexa-target="website-back"
              onClick={handleBack}
              disabled={historyIndex <= 0}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-neutral-300 border border-white/10"
              title="Back Page"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-nexa-target="website-forward"
              onClick={handleForward}
              disabled={historyIndex >= history.length - 1}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-neutral-300 border border-white/10"
              title="Forward Page"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-nexa-target="website-reload"
              onClick={handleReload}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10"
              title="Reload page"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              data-nexa-target="website-stop"
              onClick={handleStop}
              disabled={isStopped}
              className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 disabled:opacity-35 text-red-300 border border-red-500/30"
              title="Stop playback & view"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          </div>

          <form onSubmit={handleAddressSubmit} className="flex-1 min-w-[130px]">
            <input
              type="text"
              data-nexa-target="website-address-input"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder="Enter URL or website name..."
              className="w-full bg-black/50 border border-white/10 focus:border-blue-500/50 rounded-lg px-2.5 py-1 text-[11px] text-neutral-200 font-mono outline-none"
            />
          </form>

          {/* Switch Mode + Zoom Out/In */}
          <div className="flex items-center gap-1">
            {currentSite.iframeEmbeddable && (
              <button
                type="button"
                data-nexa-target="website-mode-toggle"
                onClick={() => setRenderMode((m) => (m === 'iframe' ? 'reader' : 'iframe'))}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-neutral-300 hover:text-white"
                title={renderMode === 'iframe' ? 'Switch to Interactive Reader' : 'Try Live Embed Frame'}
              >
                {renderMode === 'iframe' ? (
                  <>
                    <BookOpen className="w-3 h-3 text-blue-400" />
                    {!isSmall && <span>Reader</span>}
                  </>
                ) : (
                  <>
                    <Monitor className="w-3 h-3 text-emerald-400" />
                    {!isSmall && <span>Embed</span>}
                  </>
                )}
              </button>
            )}

            <div className="flex items-center gap-0.5 bg-white/5 rounded-lg border border-white/10 p-0.5">
              <button
                type="button"
                data-nexa-target="website-zoom-out"
                onClick={handleZoomOut}
                disabled={zoom <= ZOOM_STEPS[0]}
                className="p-1 rounded text-neutral-300 hover:text-white disabled:opacity-35"
                title="Zoom Out (down to 50%)"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-nexa-target="website-zoom-reset"
                onClick={handleZoomReset}
                className="px-1 text-[10px] font-mono font-bold text-blue-300"
                title="Reset zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                data-nexa-target="website-zoom-in"
                onClick={handleZoomIn}
                disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                className="p-1 rounded text-neutral-300 hover:text-white disabled:opacity-35"
                title="Zoom In (up to 250%)"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Dedicated Platform Search Bar */}
        {currentSite.searchUrlTemplate && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runPlatformSearch(platformQuery);
            }}
            className="px-3 py-2 bg-[#0e111a] border-b border-white/5 flex items-center gap-1.5 shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <input
              type="text"
              data-nexa-target="website-search-input"
              value={platformQuery}
              onChange={(e) => setPlatformQuery(e.target.value)}
              placeholder={`Search songs, shows, or content on ${currentSite.platformName || host}...`}
              className="flex-1 bg-black/50 border border-white/10 focus:border-blue-500/50 rounded-lg px-2.5 py-1 text-[11px] text-white placeholder-neutral-500 outline-none"
            />
            <button
              type="submit"
              data-nexa-target="website-search-button"
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 transition-colors"
            >
              Search
            </button>
          </form>
        )}

        {/* Native Audio Preview Transport Bar (Direct Audio Preview, Zero YouTube) */}
        {activeAudioUrl && !isStopped && (
          <div className="px-3 py-2 bg-gradient-to-r from-emerald-950/50 via-[#0f1614] to-neutral-900 border-b border-emerald-500/20 space-y-1.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Music className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-200 truncate">
                    {activeTrackLabel || currentSite.title}
                  </p>
                  <p className="text-[9px] text-emerald-400/80 uppercase tracking-wider">
                    Official 30s Audio Preview • {formatClock(audioCurrentTime)} / {formatClock(audioDuration || 30)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  data-nexa-target={isAudioPlaying ? 'website-pause' : 'website-play'}
                  onClick={isAudioPlaying ? handleAudioPause : handleAudioPlay}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold"
                >
                  {isAudioPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                  <span>{isAudioPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  data-nexa-target="website-rerun"
                  onClick={handleAudioRestart}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10"
                  title="Restart preview"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  data-nexa-target="website-seek-backward"
                  onClick={() => handleAudioSeekRelative(-10)}
                  className="px-1.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10 text-[10px] font-bold"
                  title="Back 10 seconds"
                >
                  <Rewind className="w-3 h-3 inline mr-0.5" />
                  10s
                </button>
                <button
                  type="button"
                  data-nexa-target="website-seek-forward"
                  onClick={() => handleAudioSeekRelative(10)}
                  className="px-1.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10 text-[10px] font-bold"
                  title="Forward 10 seconds"
                >
                  10s
                  <FastForward className="w-3 h-3 inline ml-0.5" />
                </button>
                {playableAudioTracks.length > 1 && (
                  <>
                    <button
                      type="button"
                      data-nexa-target="website-prev"
                      onClick={() => handleSelectRelativeTrack(-1)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10"
                      title="Previous track"
                    >
                      <SkipBack className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      data-nexa-target="website-next"
                      onClick={() => handleSelectRelativeTrack(1)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10"
                      title="Next track"
                    >
                      <SkipForward className="w-3 h-3" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  data-nexa-target="website-mute"
                  onClick={handleToggleMute}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-3 h-3 text-red-400" /> : <Volume2 className="w-3 h-3" />}
                </button>
              </div>
            </div>

            <audio
              ref={audioRef}
              src={activeAudioUrl}
              autoPlay={shouldAutoPlay}
              onPlay={() => setIsAudioPlaying(true)}
              onPause={() => setIsAudioPlaying(false)}
              onEnded={() => setIsAudioPlaying(false)}
              onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 30)}
              onTimeUpdate={(e) => setAudioCurrentTime(e.currentTarget.currentTime)}
              className="hidden"
            />
          </div>
        )}

        {/* Viewport Content */}
        <div
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              if (e.deltaY < 0) handleZoomIn();
              else handleZoomOut();
            }
          }}
          className={`relative w-full bg-[#0a0b10] overflow-auto custom-scrollbar ${
            isFs
              ? 'flex-1 min-h-0'
              : isSmall
              ? 'h-[280px]'
              : compact
              ? 'h-[320px]'
              : fullWidth
              ? 'h-[480px] sm:h-[540px]'
              : 'h-[400px] sm:h-[450px]'
          }`}
        >
          {zoom !== 1 && !isStopped && !loadError && (
            <div className="sticky top-2 right-2 z-20 float-right mr-2 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[10px] font-mono text-blue-300 pointer-events-none">
              Zoom {Math.round(zoom * 100)}%
            </div>
          )}

          {isStopped ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Globe className="w-10 h-10 text-neutral-600" />
              <p className="text-xs text-neutral-400">Website view & audio preview stopped.</p>
              <button
                type="button"
                onClick={() => setIsStopped(false)}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
              >
                Reload View
              </button>
            </div>
          ) : loadError ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-xs text-amber-300">{loadError}</p>
              <a
                href={targetHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Open {host} in New Tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : renderMode === 'iframe' ? (
            <div className="w-full h-full flex items-center justify-center overflow-auto">
              <div
                className="w-full h-full origin-center transition-transform duration-200"
                style={{
                  transform: `scale(${zoom})`,
                }}
              >
                <iframe
                  key={`${frameSrc}-${frameKey}`}
                  src={frameSrc}
                  title={currentSite.title || host}
                  className="w-full h-full border-0 bg-white"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          ) : (
            <div
              className="p-4 sm:p-5 space-y-4 origin-top-left transition-transform duration-200"
              style={
                zoom < 1
                  ? { width: '100%', transform: `scale(${zoom})`, transformOrigin: 'top center' }
                  : zoom > 1
                  ? { width: `${100 / zoom}%`, transform: `scale(${zoom})`, transformOrigin: 'top left' }
                  : undefined
              }
            >
              {/* Dedicated Spotify Card + Official Spotify Embed + Direct "Open Spotify" Launcher */}
              {isSpotify && (
                <div className="rounded-2xl border border-[#1DB954]/40 bg-gradient-to-br from-[#1DB954]/15 via-[#0c1410] to-[#0a0b10] p-4 space-y-3 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#1DB954] text-black flex items-center justify-center shrink-0 shadow-lg shadow-[#1DB954]/25">
                        <Disc3 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-white truncate">Spotify</p>
                        <p className="text-[11px] text-emerald-300/90 truncate">
                          Open in Spotify Web / Desktop App for full ad-free or logged-in playback
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={targetHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-nexa-target="open-spotify-button"
                        className="px-3.5 py-2 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-black text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-lg shadow-[#1DB954]/25 transition-all"
                      >
                        <span>Open Spotify</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      {spotifyDeepUri && (
                        <a
                          href={spotifyDeepUri}
                          className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all"
                          title="Launch Spotify Desktop / Mobile App"
                        >
                          <Disc3 className="w-3.5 h-3.5 text-[#1DB954]" />
                          <span>Spotify App</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {spotifyEmbedSrc && (
                    <iframe
                      key={spotifyEmbedSrc}
                      src={spotifyEmbedSrc}
                      title={currentSite.title || 'Spotify Player'}
                      className="w-full h-[152px] rounded-xl border-0 bg-black/40"
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                      loading="lazy"
                    />
                  )}
                </div>
              )}

              {!isSpotify && currentSite.image && (
                <img
                  src={currentSite.image}
                  alt={currentSite.title}
                  className="w-full max-h-48 object-cover rounded-xl border border-white/10"
                  referrerPolicy="no-referrer"
                />
              )}

              <div className="space-y-2 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug">
                    {currentSite.title || host}
                  </h3>
                  {currentSite.platformName && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-300">
                      {currentSite.platformName}
                    </span>
                  )}
                </div>
                {currentSite.description && (
                  <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                    {currentSite.description}
                  </p>
                )}
                {currentSite.drmNotice && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-200">{currentSite.drmNotice}</span>
                    <a
                      href={targetHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Open {currentSite.platformName || host}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {/* Matched Music Tracks with Preview Playback & Direct Platform Links */}
              {tracks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Matched Tracks & Instant Audio Previews ({tracks.length})
                  </p>
                  <div className="space-y-2">
                    {tracks.map((tr, idx) => {
                      const isActiveTrack =
                        activeAudioUrl && tr.previewUrl === activeAudioUrl;
                      return (
                        <div
                          key={idx}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                            isActiveTrack
                              ? 'bg-emerald-600/15 border-emerald-500/40'
                              : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {tr.artwork ? (
                              <img
                                src={tr.artwork}
                                alt={tr.title}
                                className="w-10 h-10 rounded-lg object-cover shrink-0 bg-neutral-900"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-emerald-600/20 flex items-center justify-center shrink-0">
                                <Music className="w-4 h-4 text-emerald-400" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">{tr.title}</p>
                              <p className="text-[10px] text-neutral-400 truncate">
                                {tr.artist}{tr.album ? ` • ${tr.album}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {tr.previewUrl && (
                              <button
                                type="button"
                                onClick={() => handlePlayTrack(tr, idx)}
                                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                                  isActiveTrack && isAudioPlaying
                                    ? 'bg-emerald-500 text-black'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                }`}
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>{isActiveTrack && isAudioPlaying ? 'Playing' : 'Preview'}</span>
                              </button>
                            )}
                            {(tr.spotifyUrl || isSpotify) && (
                              <a
                                href={
                                  tr.spotifyUrl ||
                                  `https://open.spotify.com/search/${encodeURIComponent(`${tr.title} ${tr.artist}`)}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#1DB954]/20 hover:bg-[#1DB954]/35 border border-[#1DB954]/40 text-emerald-300 text-[10px] font-bold"
                                title="Open in Spotify"
                              >
                                <span>Spotify</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {tr.appleUrl && (
                              <a
                                href={tr.appleUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300"
                                title="Open track externally"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {currentSite.sections && currentSite.sections.length > 0 ? (
                <div className="space-y-2.5">
                  {currentSite.sections.map((sec, idx) => {
                    if (sec.tag === 'h1' || sec.tag === 'h2') {
                      return (
                        <h4 key={idx} className="text-sm font-bold text-blue-300 pt-2">
                          {sec.text}
                        </h4>
                      );
                    }
                    if (sec.tag === 'h3') {
                      return (
                        <h5 key={idx} className="text-xs font-bold text-neutral-200 pt-1">
                          {sec.text}
                        </h5>
                      );
                    }
                    if (sec.tag === 'li') {
                      return (
                        <p key={idx} className="text-xs text-neutral-300 pl-3 border-l border-blue-500/30">
                          {sec.text}
                        </p>
                      );
                    }
                    return (
                      <p key={idx} className="text-xs sm:text-[13px] text-neutral-300 leading-relaxed">
                        {sec.text}
                      </p>
                    );
                  })}
                </div>
              ) : tracks.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  Interactive view loaded. Use the Search bar above or Quick Links below.
                </p>
              ) : null}

              {currentSite.links && currentSite.links.length > 0 && (
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    Links & Search Results (Open Current or New Tab)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {currentSite.links.slice(0, 18).map((lnk, idx) => (
                      <div key={idx} className="inline-flex items-center rounded-lg bg-white/5 border border-white/10 overflow-hidden max-w-[260px]">
                        <button
                          type="button"
                          onClick={() => navigateTo(lnk.url, true, false)}
                          className="px-2.5 py-1 hover:bg-blue-600/25 text-[11px] text-blue-300 hover:text-white transition-all truncate"
                          title={`Open ${lnk.url}`}
                        >
                          {lnk.text || getDisplayHost(lnk.url)}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo(lnk.url, true, true)}
                          className="px-1.5 py-1 border-l border-white/10 hover:bg-white/10 text-[10px] text-neutral-400 hover:text-white shrink-0"
                          title="Open in New Nexa Tab"
                        >
                          +
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (viewMode === 'fullscreen' || viewMode === 'small') {
    return (
      <>
        <div className={`${fullWidth ? 'w-full' : 'my-3 max-w-2xl'} px-4 py-3 rounded-2xl border border-blue-500/20 bg-white/[0.03] flex items-center justify-between gap-3`}>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{currentSite.title || host}</p>
            <p className="text-[10px] text-neutral-400">
              {viewMode === 'fullscreen' ? 'Open in Full Screen' : 'Open in Small Screen Mini-Browser'}
            </p>
          </div>
          <button
            type="button"
            onClick={exitFullscreenMode}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold uppercase tracking-wider shrink-0"
          >
            Dock Back Here
          </button>
        </div>
        {typeof document !== 'undefined' && createPortal(renderCard(viewMode), document.body)}
      </>
    );
  }

  return renderCard('normal');
};

export default WebsiteViewer;
