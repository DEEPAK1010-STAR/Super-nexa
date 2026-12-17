import React, { useEffect, useState } from 'react';
import { Camera, Calculator, Layers, Menu, Mic, Radio, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { SidebarTab } from '../types';
import { getVolumeState, NEXA_VOLUME_EVENT, VolumeState } from '../utils/audioControl';
import { getVoiceSettings, NEXA_VOICE_SETTINGS_EVENT, VoiceSettingsState } from '../utils/voiceSettings';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  onMenuToggle: () => void;
  onOpenSidebarTab: (tab: SidebarTab) => void;
  onOpenLive: () => void;
  onOpenCamera: () => void;
  onOpenSystemControl: () => void;
  formulaCount: number;
  planCount: number;
  isConnected: boolean;
  serverTimeOffsetMs: number;
}

const Header: React.FC<HeaderProps> = React.memo(({
  onMenuToggle,
  onOpenSidebarTab,
  onOpenLive,
  onOpenCamera,
  onOpenSystemControl,
  formulaCount,
  planCount,
  isConnected,
  serverTimeOffsetMs,
}) => {
  const [now, setNow] = useState(() => new Date(Date.now() + serverTimeOffsetMs));
  const [volumeState, setVolumeState] = useState<VolumeState>(() => getVolumeState());
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettingsState>(() => getVoiceSettings());

  useEffect(() => {
    const onVol = (ev: Event) => {
      const detail = (ev as CustomEvent<VolumeState>).detail;
      if (detail) setVolumeState(detail);
    };
    const onVoice = (ev: Event) => {
      const detail = (ev as CustomEvent<VoiceSettingsState>).detail;
      if (detail) setVoiceSettings(detail);
    };
    window.addEventListener(NEXA_VOLUME_EVENT, onVol);
    window.addEventListener(NEXA_VOICE_SETTINGS_EVENT, onVoice);
    return () => {
      window.removeEventListener(NEXA_VOLUME_EVENT, onVol);
      window.removeEventListener(NEXA_VOICE_SETTINGS_EVENT, onVoice);
    };
  }, []);

  useEffect(() => {
    const tick = () => setNow(new Date(Date.now() + serverTimeOffsetMs));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [serverTimeOffsetMs]);

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const dateString = now.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <header className="h-16 flex items-center justify-between gap-4 px-4 sm:px-6 bg-[#0d0d12]/90 backdrop-blur-xl sticky top-0 z-50 border-b border-white/10 shrink-0">
      {/* Zone 1: Menu + Brand */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuToggle}
          data-nexa-target="header-menu"
          className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/5 transition-colors shrink-0"
          title="Toggle Workspace Sidebar"
          aria-label="Toggle Sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
            <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L3 7V17L12 22L21 17V7L12 2Z" className="stroke-blue-500" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="2.4" className="fill-white" />
            </svg>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              SUPER NEXA
            </span>
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-neutral-400 whitespace-nowrap">
              <span className={`inline-flex items-center gap-1.5 font-medium ${isConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isConnected ? (
                  <Wifi className="w-3 h-3" />
                ) : (
                  <WifiOff className="w-3 h-3" />
                )}
                <span>{isConnected ? 'Live Connected' : 'Reconnecting'}</span>
              </span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span className="font-mono tabular-nums text-neutral-300">
                {dateString} · {timeString}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Zone 2: Live Mobile Time & Quick Workspace Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="sm:hidden flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-mono tabular-nums text-neutral-200 whitespace-nowrap">
          <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          <span>{timeString}</span>
        </div>

        <button
          onClick={() => onOpenSidebarTab('formulas')}
          data-nexa-target="header-formulas"
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-300 hover:text-white hover:bg-white/5 border border-white/10 transition-colors whitespace-nowrap shrink-0"
          title="Open Formula Studio"
        >
          <Calculator className="w-3.5 h-3.5 text-blue-400" />
          <span>Formulas</span>
          <span className="font-mono tabular-nums text-blue-400">({formulaCount})</span>
        </button>

        <button
          onClick={() => onOpenSidebarTab('plans')}
          data-nexa-target="header-plans"
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-300 hover:text-white hover:bg-white/5 border border-white/10 transition-colors whitespace-nowrap shrink-0"
          title="Open Plans & Roadmaps"
        >
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          <span>Plans</span>
          <span className="font-mono tabular-nums text-indigo-400">({planCount})</span>
        </button>

        <button
          onClick={onOpenSystemControl}
          data-nexa-target="header-system-control"
          className="p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold text-neutral-300 hover:text-white hover:bg-white/5 border border-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          title="System Settings, Volume, Voice-First & PC Control Hub"
        >
          {volumeState.muted ? (
            <VolumeX className="w-4 h-4 text-orange-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          )}
          <span className="hidden lg:inline">Settings</span>
          <span className="hidden sm:inline font-mono tabular-nums text-[11px] text-neutral-400">
            {volumeState.muted ? '0%' : `${volumeState.volume}%`}
          </span>
          {voiceSettings.voiceFirstMode && (
            <span
              className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-[10px] font-bold text-cyan-300"
              title={`Voice-First Mode Active (${voiceSettings.silenceThreshold}% silence threshold)`}
            >
              <Mic className="w-2.5 h-2.5" />
            </span>
          )}
        </button>

        <button
          onClick={onOpenCamera}
          data-nexa-target="header-camera"
          className="p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold text-neutral-300 hover:text-white hover:bg-white/5 border border-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          title="Open Camera"
        >
          <Camera className="w-4 h-4 text-neutral-300" />
          <span className="hidden lg:inline">Camera</span>
        </button>

        <PWAInstallButton />

        <button
          onClick={onOpenLive}
          data-nexa-target="header-live-talk"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors shadow-sm whitespace-nowrap shrink-0"
          title="Start Live Voice & Video Conversation"
        >
          <Radio className="w-3.5 h-3.5" />
          <span>Live Talk</span>
        </button>
      </div>
    </header>
  );
});

export default Header;
