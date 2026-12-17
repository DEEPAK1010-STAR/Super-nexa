import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FastForward,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Rewind,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  adjustMasterVolume,
  getVolumeState,
  NEXA_VOLUME_EVENT,
  VolumeState,
} from '../utils/audioControl';
import {
  YouTubeVideoInfo,
  YouTubeControlEventDetail,
  NEXA_YOUTUBE_EVENT,
  NEXA_STOP_ALL_EVENT,
  NEXA_YOUTUBE_DUCK_EVENT,
  buildYouTubeEmbedUrl,
  dispatchYouTubeControl,
  getLatestYouTubeInstanceId,
  getYouTubeDuckFactor,
  setLatestYouTubeInstanceId,
  setYouTubePlayingState,
} from '../utils/youtube';

interface YouTubePlayerProps {
  video: YouTubeVideoInfo;
  alternates?: YouTubeVideoInfo[];
  autoPlay?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
  onClose?: () => void;
  onDelete?: () => void;
}

const ZOOM_STEPS = [0.5, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.25, 2.5];

export const YouTubePlayer: React.FC<YouTubePlayerProps> = ({
  video,
  alternates = [],
  autoPlay = true,
  compact = false,
  fullWidth = false,
  onClose,
  onDelete,
}) => {
  const instanceId = useId();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const fullscreenShellRef = useRef<HTMLDivElement | null>(null);

  const allCandidates = useMemo(() => {
    return [video, ...alternates].filter(
      (item, idx, arr) => item?.videoId && arr.findIndex((x) => x.videoId === item.videoId) === idx
    );
  }, [video, alternates]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [playbackState, setPlaybackState] = useState<'playing' | 'paused' | 'stopped'>(
    autoPlay ? 'playing' : 'stopped'
  );
  const [isMuted, setIsMuted] = useState(() => getVolumeState().muted);
  const [volume, setVolume] = useState(() => getVolumeState().volume);
  const [showMatches, setShowMatches] = useState(false);
  const [embedGeneration, setEmbedGeneration] = useState(0);
  const [viewMode, setViewMode] = useState<'normal' | 'small' | 'fullscreen'>('normal');
  const [zoom, setZoom] = useState<number>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const currentTimeRef = useRef<number>(0);
  const lastYtDeliveryRef = useRef<number>(0);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const wasNativeFsRef = useRef<boolean>(false);

  const [duckFactor, setDuckFactor] = useState<number>(() => getYouTubeDuckFactor() ?? 1);
  const volumeRef = useRef<number>(volume);
  const isMutedRef = useRef<boolean>(isMuted);
  const duckFactorRef = useRef<number>(duckFactor);
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  duckFactorRef.current = duckFactor;

  const currentVideo = allCandidates[selectedIndex] || video;
  const embedSrc = buildYouTubeEmbedUrl(currentVideo.videoId, playbackState === 'playing', isMuted);

  const sendYTCommand = (func: string, args: unknown[] = []) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {
      // ignore cross-origin postMessage errors
    }
  };

  const applyEffectiveVolume = (
    vol = volumeRef.current,
    muted = isMutedRef.current,
    duck = duckFactorRef.current
  ) => {
    if (muted || vol <= 0) {
      sendYTCommand('setVolume', [0]);
      sendYTCommand('mute');
      return;
    }
    const rawEffective = Math.round(vol * duck);
    const effectiveVol =
      duck < 0.99
        ? Math.max(6, Math.min(100, rawEffective))
        : Math.max(0, Math.min(100, rawEffective));
    sendYTCommand('unMute');
    sendYTCommand('setVolume', [effectiveVol]);
  };

  useEffect(() => {
    const onVolumeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<VolumeState>).detail;
      if (!detail) return;
      volumeRef.current = detail.volume;
      isMutedRef.current = detail.muted;
      setVolume(detail.volume);
      setIsMuted(detail.muted);
      applyEffectiveVolume(detail.volume, detail.muted, duckFactorRef.current);
    };
    const onDuckEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ factor: number | null }>).detail;
      const nextDuck = typeof detail?.factor === 'number' ? detail.factor : 1;
      duckFactorRef.current = nextDuck;
      setDuckFactor(nextDuck);
      applyEffectiveVolume(volumeRef.current, isMutedRef.current, nextDuck);
      if (nextDuck >= 0.99) {
        setTimeout(() => {
          if (duckFactorRef.current >= 0.99) {
            applyEffectiveVolume(volumeRef.current, isMutedRef.current, 1);
          }
        }, 250);
      }
    };
    window.addEventListener(NEXA_VOLUME_EVENT, onVolumeEvent);
    window.addEventListener(NEXA_YOUTUBE_DUCK_EVENT, onDuckEvent);
    return () => {
      window.removeEventListener(NEXA_VOLUME_EVENT, onVolumeEvent);
      window.removeEventListener(NEXA_YOUTUBE_DUCK_EVENT, onDuckEvent);
      setYouTubePlayingState(instanceId, false);
    };
  }, [instanceId]);

  // Keep shared global playing state in sync across Chat & Live views
  useEffect(() => {
    setYouTubePlayingState(instanceId, playbackState === 'playing');
  }, [instanceId, playbackState]);

  // Re-apply effective ducked volume as the YouTube embed boots asynchronously after load
  useEffect(() => {
    if (playbackState !== 'playing') return;
    const timers = [350, 900, 1800].map((delay) =>
      setTimeout(() => {
        try {
          iframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'listening', id: instanceId, channel: 'widget' }),
            '*'
          );
        } catch {
          // ignore
        }
        applyEffectiveVolume();
      }, delay)
    );
    return () => timers.forEach(clearTimeout);
  }, [playbackState, currentVideo.videoId, embedGeneration, instanceId]);

  // Track playback position from YouTube iframe infoDelivery events + 1s fallback clock
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string' || !ev.origin.includes('youtube')) return;
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed?.event === 'onReady' || parsed?.event === 'initialDelivery') {
          applyEffectiveVolume();
        }
        if (
          parsed?.event === 'infoDelivery' &&
          parsed?.info &&
          typeof parsed.info.currentTime === 'number'
        ) {
          currentTimeRef.current = parsed.info.currentTime;
          lastYtDeliveryRef.current = Date.now();
          setCurrentTimeSec(Math.floor(parsed.info.currentTime));
        }
      } catch {
        // ignore non-JSON postMessages
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (playbackState !== 'playing') return;
    const ticker = setInterval(() => {
      if (Date.now() - lastYtDeliveryRef.current > 2200) {
        currentTimeRef.current += 1;
        setCurrentTimeSec(Math.floor(currentTimeRef.current));
      }
    }, 1000);
    return () => clearInterval(ticker);
  }, [playbackState]);

  useEffect(() => {
    currentTimeRef.current = 0;
    setCurrentTimeSec(0);
  }, [currentVideo.videoId]);

  // Register as active YouTube player ONLY when actually playing (never when stopped/inactive)
  useEffect(() => {
    if (autoPlay) {
      setLatestYouTubeInstanceId(instanceId);
      dispatchYouTubeControl({ action: 'stop', exceptInstanceId: instanceId });
    }
    return () => {
      if (getLatestYouTubeInstanceId() === instanceId) {
        setLatestYouTubeInstanceId(null);
      }
    };
  }, [instanceId, autoPlay]);

  // Escape & native fullscreen exit handling (race-free via wasNativeFsRef)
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
    setZoom((z) => {
      const next = ZOOM_STEPS.find((step) => step > z);
      return next ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
    });
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const prev = [...ZOOM_STEPS].reverse().find((step) => step < z);
      return prev ?? ZOOM_STEPS[0];
    });
  };

  const handleZoomReset = () => setZoom(1);

  const stopThisPlayerOnly = () => {
    sendYTCommand('stopVideo');
    sendYTCommand('pauseVideo');
    setPlaybackState('stopped');
    if (viewMode !== 'normal') {
      exitFullscreenMode();
    }
    if (getLatestYouTubeInstanceId() === instanceId) {
      setLatestYouTubeInstanceId(null);
    }
  };

  const handlePlay = () => {
    setLatestYouTubeInstanceId(instanceId);
    dispatchYouTubeControl({ action: 'stop', exceptInstanceId: instanceId });
    if (playbackState === 'stopped') {
      setEmbedGeneration((g) => g + 1);
      setPlaybackState('playing');
    } else {
      sendYTCommand('playVideo');
      setPlaybackState('playing');
    }
  };

  const handlePause = () => {
    sendYTCommand('pauseVideo');
    setPlaybackState('paused');
  };

  const handleStop = () => {
    stopThisPlayerOnly();
    // Stop all sides everywhere so nothing keeps playing in the background
    dispatchYouTubeControl({ action: 'stop_all' });
  };

  const handleRestart = () => {
    setLatestYouTubeInstanceId(instanceId);
    dispatchYouTubeControl({ action: 'stop', exceptInstanceId: instanceId });
    currentTimeRef.current = 0;
    setCurrentTimeSec(0);
    if (playbackState === 'stopped') {
      setEmbedGeneration((g) => g + 1);
      setPlaybackState('playing');
    } else {
      sendYTCommand('seekTo', [0, true]);
      sendYTCommand('playVideo');
      setPlaybackState('playing');
    }
  };

  const handleSeekRelative = (deltaSeconds: number) => {
    const nextSec = Math.max(0, Math.round(currentTimeRef.current + deltaSeconds));
    currentTimeRef.current = nextSec;
    setCurrentTimeSec(nextSec);
    if (playbackState === 'stopped') {
      setLatestYouTubeInstanceId(instanceId);
      dispatchYouTubeControl({ action: 'stop', exceptInstanceId: instanceId });
      setEmbedGeneration((g) => g + 1);
      setPlaybackState('playing');
      setTimeout(() => {
        sendYTCommand('seekTo', [nextSec, true]);
        sendYTCommand('playVideo');
      }, 950);
    } else {
      sendYTCommand('seekTo', [nextSec, true]);
      sendYTCommand('playVideo');
      setPlaybackState('playing');
    }
    const mins = Math.floor(nextSec / 60);
    const secs = String(nextSec % 60).padStart(2, '0');
    setStatusNotice(`Seeked to ${mins}:${secs}`);
    setTimeout(() => setStatusNotice(null), 2200);
  };

  const handleSeekTo = (targetSeconds: number) => {
    const nextSec = Math.max(0, Math.round(targetSeconds));
    currentTimeRef.current = nextSec;
    setCurrentTimeSec(nextSec);
    if (playbackState === 'stopped') {
      setLatestYouTubeInstanceId(instanceId);
      dispatchYouTubeControl({ action: 'stop', exceptInstanceId: instanceId });
      setEmbedGeneration((g) => g + 1);
      setPlaybackState('playing');
      setTimeout(() => {
        sendYTCommand('seekTo', [nextSec, true]);
        sendYTCommand('playVideo');
      }, 950);
    } else {
      sendYTCommand('seekTo', [nextSec, true]);
      sendYTCommand('playVideo');
    }
  };

  const handleSkipAd = () => {
    const resumeAt = Math.max(0, Math.round(currentTimeRef.current));
    sendYTCommand('seekTo', [resumeAt, true]);
    sendYTCommand('playVideo');
    setEmbedGeneration((g) => g + 1);
    setPlaybackState('playing');
    setTimeout(() => {
      if (resumeAt > 0) sendYTCommand('seekTo', [resumeAt, true]);
      sendYTCommand('playVideo');
    }, 950);
    setStatusNotice('Refreshed stream past pre-roll (cross-origin YouTube iframes require clicking Skip inside the frame if a mid-roll ad appears).');
    setTimeout(() => setStatusNotice(null), 4200);
  };

  const handleToggleMute = () => {
    const next = adjustMasterVolume({ type: 'toggle_mute' });
    volumeRef.current = next.volume;
    isMutedRef.current = next.muted;
    setIsMuted(next.muted);
    setVolume(next.volume);
    applyEffectiveVolume(next.volume, next.muted, duckFactorRef.current);
  };

  const handleVolumeStep = (delta: number) => {
    const next = adjustMasterVolume(
      delta >= 0 ? { type: 'increase', step: delta } : { type: 'decrease', step: Math.abs(delta) }
    );
    volumeRef.current = next.volume;
    isMutedRef.current = next.muted;
    setVolume(next.volume);
    setIsMuted(next.muted);
    applyEffectiveVolume(next.volume, next.muted, duckFactorRef.current);
  };

  const handleSwitchIndex = (idx: number) => {
    if (allCandidates.length === 0) return;
    const wrapped = ((idx % allCandidates.length) + allCandidates.length) % allCandidates.length;
    setLatestYouTubeInstanceId(instanceId);
    dispatchYouTubeControl({ action: 'stop', exceptInstanceId: instanceId });
    setSelectedIndex(wrapped);
    setEmbedGeneration((g) => g + 1);
    setPlaybackState('playing');
  };

  const handleDelete = () => {
    stopThisPlayerOnly();
    if (onDelete) {
      onDelete();
    } else if (onClose) {
      onClose();
    }
  };

  const handlersRef = useRef({
    stopThisPlayerOnly,
    handlePlay,
    handlePause,
    handleRestart,
    handleSeekRelative,
    handleSeekTo,
    handleSkipAd,
    handleToggleMute,
    handleSwitchIndex,
    handleDelete,
    enterFullscreenMode,
    exitFullscreenMode,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
    setViewMode,
    selectedIndex,
    isMuted,
  });
  handlersRef.current = {
    stopThisPlayerOnly,
    handlePlay,
    handlePause,
    handleRestart,
    handleSeekRelative,
    handleSeekTo,
    handleSkipAd,
    handleToggleMute,
    handleSwitchIndex,
    handleDelete,
    enterFullscreenMode,
    exitFullscreenMode,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
    setViewMode,
    selectedIndex,
    isMuted,
  };

  // Listen once on mount for voice/text/global control commands (never misses events during re-renders)
  useEffect(() => {
    const onStopAll = () => {
      handlersRef.current.stopThisPlayerOnly();
    };

    const onControl = (ev: Event) => {
      const detail = (ev as CustomEvent<YouTubeControlEventDetail>).detail;
      if (!detail) return;

      // Global stop stops EVERY side (foreground & background)
      if (
        detail.action === 'stop_all' ||
        (detail.action === 'stop' && !detail.targetInstanceId && !detail.exceptInstanceId)
      ) {
        handlersRef.current.stopThisPlayerOnly();
        return;
      }

      // When another player starts playing, completely stop (unmount) this iframe so 2 sides never play
      if (detail.exceptInstanceId) {
        if (detail.exceptInstanceId !== instanceId) {
          handlersRef.current.stopThisPlayerOnly();
        }
        return;
      }

      const isTargeted =
        detail.targetInstanceId === instanceId ||
        (!detail.targetInstanceId && getLatestYouTubeInstanceId() === instanceId);

      if (!isTargeted) return;

      switch (detail.action) {
        case 'play':
          handlersRef.current.handlePlay();
          break;
        case 'pause':
          handlersRef.current.handlePause();
          break;
        case 'stop':
          handlersRef.current.stopThisPlayerOnly();
          break;
        case 'restart':
          handlersRef.current.handleRestart();
          break;
        case 'mute':
          sendYTCommand('mute');
          setIsMuted(true);
          break;
        case 'unmute':
          sendYTCommand('unMute');
          setIsMuted(false);
          break;
        case 'switch':
        case 'next':
          handlersRef.current.handleSwitchIndex(
            typeof detail.index === 'number' ? detail.index : handlersRef.current.selectedIndex + 1
          );
          break;
        case 'prev':
          handlersRef.current.handleSwitchIndex(handlersRef.current.selectedIndex - 1);
          break;
        case 'delete':
          handlersRef.current.handleDelete();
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
        case 'seek_forward':
          handlersRef.current.handleSeekRelative(Math.abs(typeof detail.seconds === 'number' ? detail.seconds : 120));
          break;
        case 'seek_backward':
          handlersRef.current.handleSeekRelative(-Math.abs(typeof detail.seconds === 'number' ? detail.seconds : 120));
          break;
        case 'seek_to':
          handlersRef.current.handleSeekTo(typeof detail.seconds === 'number' ? detail.seconds : 0);
          break;
        case 'skip_ad':
          handlersRef.current.handleSkipAd();
          break;
      }
    };

    window.addEventListener(NEXA_STOP_ALL_EVENT, onStopAll);
    window.addEventListener(NEXA_YOUTUBE_EVENT, onControl);
    return () => {
      window.removeEventListener(NEXA_STOP_ALL_EVENT, onStopAll);
      window.removeEventListener(NEXA_YOUTUBE_EVENT, onControl);
    };
  }, [instanceId]);

  const thumbUrl =
    currentVideo.thumbnail || `https://i.ytimg.com/vi/${currentVideo.videoId}/hqdefault.jpg`;

  const renderCard = (mode: 'normal' | 'small' | 'fullscreen') => {
    const isFs = mode === 'fullscreen';
    const isSmall = mode === 'small';

    return (
      <div
        ref={isFs ? fullscreenShellRef : undefined}
        className={
          isFs
            ? 'fixed inset-0 z-[150] bg-[#07070b] flex flex-col overflow-hidden'
            : isSmall
            ? 'fixed bottom-4 right-4 z-[140] w-[320px] sm:w-[390px] rounded-2xl border border-red-500/35 bg-[#0e0e14]/95 backdrop-blur-xl shadow-2xl overflow-hidden'
            : fullWidth
            ? 'w-full rounded-2xl border border-red-500/20 bg-[#0e0e12] overflow-hidden shadow-2xl'
            : 'my-4 rounded-2xl border border-red-500/20 bg-[#0e0e12] overflow-hidden shadow-2xl max-w-2xl'
        }
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-gradient-to-r from-red-950/40 via-neutral-900 to-neutral-900 border-b border-white/5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                playbackState === 'playing'
                  ? 'bg-red-600/25 border-red-500/40 text-red-400'
                  : 'bg-neutral-800 border-white/10 text-neutral-400'
              }`}
            >
              {playbackState === 'playing' ? (
                <Play className="w-3.5 h-3.5 fill-current" />
              ) : playbackState === 'paused' ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Square className="w-3 h-3 fill-current" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {currentVideo.title || 'YouTube Video'}
              </p>
              <p className="text-[10px] text-neutral-400 truncate">
                {currentVideo.channel ? currentVideo.channel : 'YouTube'}
                {currentVideo.duration ? ` • ${currentVideo.duration}` : ''}
                {' • '}
                <span
                  className={
                    playbackState === 'playing'
                      ? 'text-green-400 font-semibold'
                      : playbackState === 'paused'
                      ? 'text-amber-400 font-semibold'
                      : 'text-neutral-500 font-semibold'
                  }
                >
                  {playbackState === 'playing'
                    ? 'Playing'
                    : playbackState === 'paused'
                    ? 'Paused'
                    : 'Stopped'}
                </span>
                {playbackState === 'playing' && duckFactor < 0.99 && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[9px] font-bold">
                    Voice Duck {Math.round(duckFactor * 100)}%
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isFs && (
              <div className="flex items-center gap-0.5 bg-white/5 rounded-lg border border-white/10 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={zoom <= ZOOM_STEPS[0]}
                  className="p-1 rounded text-neutral-300 hover:text-white disabled:opacity-35"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomReset}
                  className="px-1.5 text-[10px] font-mono font-bold text-blue-300 hover:text-white"
                  title="Reset zoom to 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                  className="p-1 rounded text-neutral-300 hover:text-white disabled:opacity-35"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Small Screen / Normal Toggle */}
            <button
              type="button"
              data-nexa-target="youtube-smallscreen"
              onClick={() => (isSmall ? setViewMode('normal') : setViewMode('small'))}
              className={`p-1.5 rounded-lg border text-[10px] font-bold transition-all ${
                isSmall
                  ? 'bg-blue-600/25 border-blue-500/40 text-blue-300'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
              }`}
              title={isSmall ? 'Restore Normal Size' : 'Small Screen (Mini Player)'}
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>

            {/* Fullscreen / Exit Fullscreen */}
            <button
              type="button"
              data-nexa-target="youtube-fullscreen"
              onClick={() => (isFs ? exitFullscreenMode() : enterFullscreenMode())}
              className={`p-1.5 rounded-lg border text-[10px] font-bold transition-all ${
                isFs
                  ? 'bg-blue-600/25 border-blue-500/40 text-blue-300'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300 hover:text-white'
              }`}
              title={isFs ? 'Exit Full Screen' : 'Full Screen (with Zoom)'}
            >
              {isFs ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <a
              href={currentVideo.url}
              target="_blank"
              rel="noopener noreferrer"
              data-nexa-target="youtube-open-yt"
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider transition-all shadow-lg shadow-red-600/20"
              title="Open directly on YouTube"
            >
              {!isSmall && <span className="hidden sm:inline">Open YT</span>}
              <ExternalLink className="w-3 h-3" />
            </a>

            {(onDelete || onClose) && (
              <button
                type="button"
                data-nexa-target="youtube-delete"
                onClick={handleDelete}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-red-600/30 text-neutral-400 hover:text-red-300 border border-white/10 hover:border-red-500/40 text-[10px] font-bold uppercase tracking-wider transition-all"
                title="Delete video"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Player Viewport (supports Zoom Out 50% and Zoom In 250% in both Normal and Maximized Fullscreen) */}
        <div
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey || isFs) {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                if (e.deltaY < 0) handleZoomIn();
                else if (e.deltaY > 0) handleZoomOut();
              }
            }
          }}
          className={`relative w-full bg-black overflow-hidden flex items-center justify-center ${
            isFs ? 'flex-1 min-h-0' : compact && !isSmall ? 'aspect-video max-h-64' : 'aspect-video'
          }`}
        >
          {zoom !== 1 && (
            <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-mono font-bold text-blue-300 pointer-events-none">
              Zoom {Math.round(zoom * 100)}%
            </div>
          )}
          <div
            className="w-full h-full transition-transform duration-200 ease-out"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            {playbackState !== 'stopped' ? (
              <iframe
                ref={iframeRef}
                key={`${currentVideo.videoId}-${embedGeneration}`}
                src={embedSrc}
                title={currentVideo.title || 'YouTube Video Player'}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                onLoad={() => {
                  try {
                    iframeRef.current?.contentWindow?.postMessage(
                      JSON.stringify({ event: 'listening', id: instanceId, channel: 'widget' }),
                      '*'
                    );
                  } catch {
                    // ignore
                  }
                  const st = getVolumeState();
                  volumeRef.current = st.volume;
                  isMutedRef.current = st.muted;
                  applyEffectiveVolume(st.volume, st.muted, duckFactorRef.current);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={handlePlay}
                className="w-full h-full relative group flex items-center justify-center bg-neutral-950"
              >
                <img
                  src={thumbUrl}
                  alt={currentVideo.title}
                  className="w-full h-full object-cover opacity-55 group-hover:opacity-80 transition-opacity"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-2">
                  <div className="w-12 h-12 rounded-full bg-red-600 group-hover:bg-red-500 text-white flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/95 bg-black/70 px-3 py-1 rounded-full border border-white/10">
                    Stopped • Click to Play
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Full Interactive Controls Bar */}
        <div className="px-3 py-2 bg-[#121218] border-t border-white/5 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {playbackState === 'playing' ? (
              <button
                type="button"
                data-nexa-target="youtube-pause"
                onClick={handlePause}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider transition-all"
                title="Pause video"
              >
                <Pause className="w-3.5 h-3.5" />
                {!isSmall && <span>Pause</span>}
              </button>
            ) : (
              <button
                type="button"
                data-nexa-target="youtube-play"
                onClick={handlePlay}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider transition-all"
                title="Play / Resume video"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {!isSmall && <span>{playbackState === 'paused' ? 'Resume' : 'Play'}</span>}
              </button>
            )}

            <button
              type="button"
              data-nexa-target="youtube-stop"
              onClick={handleStop}
              disabled={playbackState === 'stopped'}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 disabled:opacity-40 text-red-300 border border-red-500/30 text-[10px] font-bold uppercase tracking-wider transition-all"
              title="Stop video"
            >
              <Square className="w-3 h-3 fill-current" />
              {!isSmall && <span>Stop</span>}
            </button>

            <button
              type="button"
              data-nexa-target="youtube-rerun"
              onClick={handleRestart}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 text-[10px] font-bold uppercase tracking-wider transition-all"
              title="Restart / Rerun video"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {!isSmall && <span className="hidden sm:inline">Rerun</span>}
            </button>

            {/* Seek Backward / Forward + Skip Ad */}
            <div className="flex items-center gap-0.5 bg-white/5 rounded-lg border border-white/10 p-0.5">
              <button
                type="button"
                data-nexa-target="youtube-seek-backward"
                onClick={() => handleSeekRelative(-120)}
                className="flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-bold text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                title="Go 2 minutes backward"
              >
                <Rewind className="w-3 h-3" />
                <span>2m</span>
              </button>
              <span className="px-1 text-[10px] font-mono text-neutral-400 tabular-nums" title="Estimated playback time">
                {Math.floor(currentTimeSec / 60)}:{String(currentTimeSec % 60).padStart(2, '0')}
              </span>
              <button
                type="button"
                data-nexa-target="youtube-seek-forward"
                onClick={() => handleSeekRelative(120)}
                className="flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-bold text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                title="Go 2 minutes forward"
              >
                <span>2m</span>
                <FastForward className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              data-nexa-target="youtube-skip-ad"
              onClick={handleSkipAd}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider transition-all"
              title="Skip pre-roll ad / refresh player at current timestamp"
            >
              <SkipForward className="w-3 h-3" />
              {!isSmall && <span>Skip Ad</span>}
            </button>

            <div className="flex items-center gap-0.5 bg-white/5 rounded-lg border border-white/10 p-0.5">
              <button
                type="button"
                data-nexa-target="youtube-mute"
                onClick={handleToggleMute}
                className={`p-1 rounded transition-colors ${
                  isMuted ? 'text-orange-300 bg-orange-500/20' : 'text-neutral-300 hover:text-white'
                }`}
                title={isMuted ? 'Unmute video' : 'Mute video'}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                data-nexa-target="youtube-vol-down"
                onClick={() => handleVolumeStep(-15)}
                className="p-1 rounded text-neutral-300 hover:text-white transition-colors"
                title="Decrease volume"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="px-1 text-[10px] font-mono font-bold text-emerald-300" title="Volume level">
                {isMuted ? '0%' : `${volume}%`}
              </span>
              <button
                type="button"
                data-nexa-target="youtube-vol-up"
                onClick={() => handleVolumeStep(15)}
                className="p-1 rounded text-neutral-300 hover:text-white transition-colors"
                title="Increase volume"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-0.5 bg-white/5 rounded-lg border border-white/10 p-0.5">
              <button
                type="button"
                data-nexa-target="youtube-zoom-out"
                onClick={handleZoomOut}
                disabled={zoom <= ZOOM_STEPS[0]}
                className="p-1 rounded text-neutral-300 hover:text-white disabled:opacity-35 transition-colors"
                title="Zoom out"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-nexa-target="youtube-zoom-reset"
                onClick={handleZoomReset}
                className="px-1.5 text-[10px] font-mono font-bold text-blue-300 hover:text-white"
                title="Reset zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                data-nexa-target="youtube-zoom-in"
                onClick={handleZoomIn}
                disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                className="p-1 rounded text-neutral-300 hover:text-white disabled:opacity-35 transition-colors"
                title="Zoom in"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
          </div>

          {allCandidates.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-nexa-target="youtube-prev"
                onClick={() => handleSwitchIndex(selectedIndex - 1)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 transition-all"
                title="Previous matched video"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              {!isSmall && (
                <button
                  type="button"
                  data-nexa-target="youtube-switch"
                  onClick={() => setShowMatches((s) => !s)}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 text-[10px] font-bold uppercase tracking-wider transition-all"
                  title="Switch video from matches"
                >
                  <span>Switch ({selectedIndex + 1}/{allCandidates.length})</span>
                  {showMatches ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              )}
              <button
                type="button"
                data-nexa-target="youtube-next"
                onClick={() => handleSwitchIndex(selectedIndex + 1)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 transition-all"
                title="Next matched video"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {statusNotice && (
          <div className="px-3 py-1.5 bg-blue-950/50 border-t border-blue-500/20 text-[10px] text-blue-200">
            {statusNotice}
          </div>
        )}

        {/* Expandable Switcher Playlist */}
        {showMatches && allCandidates.length > 1 && !isSmall && (
          <div className="border-t border-white/5 bg-black/50 p-2 space-y-1 max-h-48 overflow-y-auto custom-scrollbar shrink-0">
            {allCandidates.map((cand, idx) => (
              <button
                key={cand.videoId}
                type="button"
                onClick={() => {
                  handleSwitchIndex(idx);
                  setShowMatches(false);
                }}
                className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-all ${
                  idx === selectedIndex
                    ? 'bg-red-600/20 border border-red-500/30 text-white'
                    : 'hover:bg-white/5 text-neutral-400 hover:text-white border border-transparent'
                }`}
              >
                <img
                  src={cand.thumbnail || `https://i.ytimg.com/vi/${cand.videoId}/default.jpg`}
                  alt={cand.title}
                  className="w-12 h-8 object-cover rounded-md shrink-0 bg-neutral-900"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold truncate">{cand.title}</p>
                  <p className="text-[9px] text-neutral-500 truncate">
                    {cand.channel || 'YouTube'}
                    {cand.duration ? ` • ${cand.duration}` : ''}
                  </p>
                </div>
                {idx === selectedIndex && (
                  <span className="text-[9px] font-black uppercase tracking-wider text-red-400 shrink-0">
                    Active
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (viewMode === 'fullscreen' || viewMode === 'small') {
    return (
      <>
        <div className={`${fullWidth ? 'w-full' : 'my-3 max-w-2xl'} px-4 py-3 rounded-2xl border border-red-500/20 bg-white/[0.03] flex items-center justify-between gap-3`}>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{currentVideo.title}</p>
            <p className="text-[10px] text-neutral-400">
              {viewMode === 'fullscreen' ? 'Playing in Full Screen' : 'Playing in Small Screen Mini-Player'}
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

export default YouTubePlayer;
