import React, { useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  BatteryCharging,
  Bell,
  Camera,
  Clipboard,
  ExternalLink,
  FolderOpen,
  Laptop,
  MapPin,
  Maximize2,
  Mic,
  Minus,
  Monitor,
  Moon,
  Plus,
  Send,
  ShieldCheck,
  Sun,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_SILENCE_THRESHOLD,
  getSilenceThresholdLabel,
  getVoiceSettings,
  MAX_SILENCE_THRESHOLD,
  MIN_SILENCE_THRESHOLD,
  NEXA_VOICE_SETTINGS_EVENT,
  resetVoiceSettings,
  updateVoiceSettings,
  VoiceSettingsState,
} from '../utils/voiceSettings';
import {
  adjustMasterVolume,
  getVolumeState,
  NEXA_VOLUME_EVENT,
  VolumeState,
} from '../utils/audioControl';
import {
  DESKTOP_PROTOCOL_APPS,
  DeviceDiagnostics,
  dispatchSystemControl,
  getDeviceDiagnostics,
  launchDesktopProtocol,
  LocalFileEntry,
  pickLocalFilesWithPermission,
  readClipboardWithPermission,
  requestDesktopNotificationPermission,
  requestGeolocationPermission,
  WorkspaceTarget,
} from '../utils/computerControl';
import {
  buildPlatformTargetUrl,
  OnlinePlatform,
  ONLINE_PLATFORMS,
} from '../utils/platforms';

interface SystemControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  brightness: number;
  onChangeBrightness: (value: number) => void;
  onOpenPlatformInViewer: (url: string, label: string) => void;
  onWorkspaceAction: (action: 'open' | 'close', target: WorkspaceTarget) => void;
  onSendPCDataToChat?: (text: string, imageBase64?: string) => void;
  initialTab?: 'device' | 'platforms' | 'permissions';
}

export const SystemControlModal: React.FC<SystemControlModalProps> = ({
  isOpen,
  onClose,
  brightness,
  onChangeBrightness,
  onOpenPlatformInViewer,
  onWorkspaceAction,
  onSendPCDataToChat,
  initialTab = 'device',
}) => {
  const [activeTab, setActiveTab] = useState<'device' | 'platforms' | 'permissions'>(initialTab);
  const [volumeState, setVolumeState] = useState<VolumeState>(() => getVolumeState());
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettingsState>(() => getVoiceSettings());
  const [diagnostics, setDiagnostics] = useState<DeviceDiagnostics | null>(null);
  const [platformSearch, setPlatformSearch] = useState('');

  // Screen capture state
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);

  // Zero-install browser permission states
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [pickedFiles, setPickedFiles] = useState<LocalFileEntry[]>([]);
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [locationInfo, setLocationInfo] = useState<string | null>(null);
  const [clipboardText, setClipboardText] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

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
    if (!isOpen) return;
    getDeviceDiagnostics().then(setDiagnostics);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      screenStream?.getTracks().forEach((t) => t.stop());
    };
  }, [screenStream]);

  if (!isOpen) return null;

  const handleStartScreenPreview = async () => {
    setScreenError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      setScreenStream(stream);
      setPermissionNotice('Screen capture permission granted.');
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenStream(null);
      });
    } catch (err: any) {
      setScreenError(err?.message || 'Screen share permission cancelled or unavailable.');
    }
  };

  const handleStopScreenPreview = () => {
    screenStream?.getTracks().forEach((t) => t.stop());
    setScreenStream(null);
  };

  const handleAnalyzeScreenFrame = async () => {
    if (!screenStream || !onSendPCDataToChat) return;
    const videoEl = document.createElement('video');
    videoEl.srcObject = screenStream;
    videoEl.muted = true;
    await videoEl.play().catch(() => {});
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth || 1280;
    canvas.height = videoEl.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const base64 = canvas.toDataURL('image/png').split(',')[1];
    onClose();
    onSendPCDataToChat('Analyze my current PC screen capture and help me with what is shown.', base64);
  };

  const handlePickFiles = async () => {
    setPermissionNotice(null);
    const res = await pickLocalFilesWithPermission();
    if (res.ok && res.files.length > 0) {
      setPickedFiles(res.files);
      setPermissionNotice(`Granted access to ${res.files.length} file(s) from your PC.`);
    } else if (res.error) {
      setPermissionNotice(res.error);
    }
  };

  const handleEnableNotifications = async () => {
    const res = await requestDesktopNotificationPermission();
    setNotifStatus(res.status);
    setPermissionNotice(res.message);
  };

  const handleReadClipboard = async () => {
    const res = await readClipboardWithPermission();
    if (res.ok) {
      setClipboardText(res.text || '(Clipboard is empty)');
      setPermissionNotice('Clipboard read permission granted.');
    } else {
      setPermissionNotice(res.error || 'Could not read clipboard.');
    }
  };

  const handleRequestLocation = async () => {
    const res = await requestGeolocationPermission();
    if (res.ok && res.coords) {
      setLocationInfo(
        `${res.coords.latitude.toFixed(4)}, ${res.coords.longitude.toFixed(4)} (±${res.coords.accuracy}m)`
      );
      setPermissionNotice('Location permission granted.');
    } else {
      setPermissionNotice(res.error || 'Location permission denied.');
    }
  };

  const handleRequestCameraMic = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      s.getTracks().forEach((t) => t.stop());
      setPermissionNotice('Camera & Microphone permissions granted.');
    } catch (err: any) {
      setPermissionNotice(err?.message || 'Camera/Microphone permission cancelled.');
    }
  };

  const handlePlatformClick = (plat: OnlinePlatform) => {
    const url = buildPlatformTargetUrl(plat, platformSearch.trim() || undefined);
    onClose();
    onOpenPlatformInViewer(url, plat.name);
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 backdrop-blur-xl p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0b0d14] border border-blue-500/30 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-blue-950/50 via-[#0f1320] to-[#0b0d14] border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <Laptop className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                System Settings &amp; PC Permission Hub
              </h2>
              <p className="text-[11px] text-neutral-400">
                Master Audio, Voice-First Threshold, Apps, Platforms &amp; Zero-Install PC Permissions
              </p>
            </div>
          </div>

          <button
            type="button"
            data-nexa-target="system-control-close"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
            title="Close Control Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-white/5 bg-[#0e1019] shrink-0 overflow-x-auto">
          {[
            { id: 'device', label: 'Audio, Screen & Apps', icon: Volume2 },
            { id: 'platforms', label: 'Spotify, SonyLIV & Platforms', icon: Tv },
            { id: 'permissions', label: 'PC Access & Permissions', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-nexa-target={`system-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25'
                    : 'bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-6">
          {activeTab === 'device' && (
            <>
              {/* Master Volume & Visual Brightness */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {volumeState.muted ? (
                        <VolumeX className="w-4 h-4 text-orange-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-blue-400" />
                      )}
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Master Audio Volume
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-blue-300">
                      {volumeState.muted ? 'Muted' : `${volumeState.volume}%`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVolumeState(adjustMasterVolume({ type: 'decrease', step: 10 }))}
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200"
                      title="Decrease Volume"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={volumeState.muted ? 0 : volumeState.volume}
                      onChange={(e) => setVolumeState(adjustMasterVolume({ type: 'set', volume: Number(e.target.value) }))}
                      className="flex-1 accent-blue-500 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setVolumeState(adjustMasterVolume({ type: 'increase', step: 10 }))}
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200"
                      title="Increase Volume"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setVolumeState(adjustMasterVolume({ type: volumeState.muted ? 'unmute' : 'mute' }))
                      }
                      className={`px-3 py-2 rounded-xl border text-[11px] font-bold ${
                        volumeState.muted
                          ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                          : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                      }`}
                    >
                      {volumeState.muted ? 'Unmute' : 'Mute'}
                    </button>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Controls YouTube, Spotify previews, Voice Read-Aloud, Live Talk audio, and Sonic Architect.
                  </p>
                </div>

                {/* Display Brightness */}
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {brightness < 85 ? (
                        <Moon className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Sun className="w-4 h-4 text-amber-300" />
                      )}
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Workspace Brightness
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-amber-300">{brightness}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeBrightness(Math.max(40, brightness - 15))}
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="range"
                      min={40}
                      max={120}
                      value={brightness}
                      onChange={(e) => onChangeBrightness(Number(e.target.value))}
                      className="flex-1 accent-amber-400 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => onChangeBrightness(Math.min(120, brightness + 15))}
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeBrightness(100)}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-neutral-300"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => dispatchSystemControl({ type: 'app_fullscreen', enabled: !document.fullscreenElement })}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-[11px] font-bold text-blue-300"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Toggle App Fullscreen</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Voice-First Mode & Speech-to-Text Silence Threshold */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 mt-0.5 transition-colors ${
                        voiceSettings.voiceFirstMode
                          ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                          : 'bg-white/5 border-white/10 text-neutral-400'
                      }`}
                    >
                      <Mic className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white uppercase tracking-wider">
                          Voice-First Mode
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                            voiceSettings.voiceFirstMode
                              ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300'
                              : 'bg-white/5 border-white/10 text-neutral-400'
                          }`}
                        >
                          {voiceSettings.voiceFirstMode ? 'Active' : 'Off'}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                        Enforces an adjustable speech-to-text silence threshold so background noise, speaker bleed, or stray trigger words do not interrupt or stop ongoing media.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={voiceSettings.voiceFirstMode}
                    aria-label="Toggle Voice-First Mode"
                    data-nexa-target="voice-first-toggle"
                    onClick={() =>
                      setVoiceSettings(updateVoiceSettings({ voiceFirstMode: !voiceSettings.voiceFirstMode }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus:outline-none ${
                      voiceSettings.voiceFirstMode
                        ? 'bg-cyan-600 border-cyan-400/60'
                        : 'bg-white/10 border-white/15'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                        voiceSettings.voiceFirstMode ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Speech-to-Text Silence Threshold Slider */}
                <div
                  className={`p-3.5 rounded-xl border transition-all space-y-3 ${
                    voiceSettings.voiceFirstMode
                      ? 'bg-cyan-950/20 border-cyan-500/30'
                      : 'bg-black/30 border-white/5 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-white">
                        Speech-to-Text Silence Threshold
                      </span>
                      <span className="block text-[10px] text-neutral-400">
                        {voiceSettings.voiceFirstMode
                          ? `${getSilenceThresholdLabel(voiceSettings.silenceThreshold)} — higher values ignore louder ambient noise & media bleed`
                          : 'Enable Voice-First Mode above to adjust the silence threshold'}
                      </span>
                    </div>
                    <span
                      data-nexa-target="silence-threshold-value"
                      className="text-xs font-mono font-bold text-cyan-300 shrink-0"
                    >
                      {voiceSettings.silenceThreshold}%
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!voiceSettings.voiceFirstMode}
                      onClick={() =>
                        setVoiceSettings(
                          updateVoiceSettings({
                            silenceThreshold: voiceSettings.silenceThreshold - 5,
                          })
                        )
                      }
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 text-neutral-200"
                      title="Decrease Silence Threshold"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="range"
                      min={MIN_SILENCE_THRESHOLD}
                      max={MAX_SILENCE_THRESHOLD}
                      step={1}
                      disabled={!voiceSettings.voiceFirstMode}
                      value={voiceSettings.silenceThreshold}
                      data-nexa-target="silence-threshold-slider"
                      aria-label="Speech-to-text silence threshold"
                      onChange={(e) =>
                        setVoiceSettings(
                          updateVoiceSettings({ silenceThreshold: Number(e.target.value) })
                        )
                      }
                      className="flex-1 accent-cyan-400 cursor-pointer disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      disabled={!voiceSettings.voiceFirstMode}
                      onClick={() =>
                        setVoiceSettings(
                          updateVoiceSettings({
                            silenceThreshold: voiceSettings.silenceThreshold + 5,
                          })
                        )
                      }
                      className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 text-neutral-200"
                      title="Increase Silence Threshold"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!voiceSettings.voiceFirstMode}
                      onClick={() => setVoiceSettings(resetVoiceSettings())}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 text-[11px] font-bold text-neutral-300"
                      title={`Reset to ${DEFAULT_SILENCE_THRESHOLD}%`}
                    >
                      Reset
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Quiet (20%)', value: 20 },
                        { label: 'Balanced (40%)', value: 40 },
                        { label: 'Media Safe (65%)', value: 65 },
                        { label: 'Strict (85%)', value: 85 },
                      ].map((preset) => {
                        const isSelected = voiceSettings.silenceThreshold === preset.value;
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            disabled={!voiceSettings.voiceFirstMode}
                            onClick={() =>
                              setVoiceSettings(updateVoiceSettings({ silenceThreshold: preset.value }))
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSelected && voiceSettings.voiceFirstMode
                                ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                                : 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Workspace Apps & Features Launcher */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center gap-2">
                  <AppWindow className="w-4 h-4 text-blue-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Open / Close Any Nexa Feature
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {[
                    { target: 'live' as WorkspaceTarget, label: 'Live Talk', action: 'open' as const },
                    { target: 'camera' as WorkspaceTarget, label: 'Camera', action: 'open' as const },
                    { target: 'music' as WorkspaceTarget, label: 'Music Studio', action: 'open' as const },
                    { target: 'image' as WorkspaceTarget, label: 'Image Studio', action: 'open' as const },
                    { target: 'formulas' as WorkspaceTarget, label: 'Formula Studio', action: 'open' as const },
                    { target: 'plans' as WorkspaceTarget, label: 'Plans Studio', action: 'open' as const },
                    { target: 'new_chat' as WorkspaceTarget, label: 'New Session', action: 'open' as const },
                    { target: 'stop_all' as WorkspaceTarget, label: 'Stop All Media', action: 'close' as const },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        onClose();
                        onWorkspaceAction(item.action, item.target);
                      }}
                      className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-blue-600/20 border border-white/10 hover:border-blue-500/40 text-xs font-semibold text-neutral-200 hover:text-white transition-all text-left"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Screen Capture + Hardware Telemetry */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Monitor className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Computer Screen Share
                      </span>
                    </div>
                    {screenStream ? (
                      <div className="flex items-center gap-1.5">
                        {onSendPCDataToChat && (
                          <button
                            type="button"
                            onClick={handleAnalyzeScreenFrame}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold"
                          >
                            Analyze Screen
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleStopScreenPreview}
                          className="px-2.5 py-1 rounded-lg bg-red-600/20 border border-red-500/40 text-red-300 text-[11px] font-bold"
                        >
                          Stop
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-nexa-target="request-screen-share"
                        onClick={handleStartScreenPreview}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold"
                      >
                        Ask Screen Permission
                      </button>
                    )}
                  </div>
                  {screenStream ? (
                    <video
                      autoPlay
                      playsInline
                      muted
                      ref={(el) => {
                        if (el && el.srcObject !== screenStream) {
                          el.srcObject = screenStream;
                        }
                      }}
                      className="w-full h-36 object-contain rounded-xl bg-black border border-white/10"
                    />
                  ) : (
                    <p className="text-[11px] text-neutral-400">
                      Click to grant browser Screen Capture permission — share your desktop, any window, or tab directly with Super Nexa.
                    </p>
                  )}
                  {screenError && <p className="text-[11px] text-amber-300">{screenError}</p>}
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Live Computer Diagnostics
                    </span>
                  </div>
                  {diagnostics ? (
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                        <span className="text-neutral-500 block">System / OS</span>
                        <span className="text-white font-semibold">{diagnostics.platform}</span>
                      </div>
                      <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                        <span className="text-neutral-500 block">Browser</span>
                        <span className="text-white font-semibold">{diagnostics.userAgentSummary}</span>
                      </div>
                      <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                        <span className="text-neutral-500 block">CPU / Memory</span>
                        <span className="text-white font-semibold">
                          {diagnostics.cpuCores} cores • {diagnostics.memoryGb}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-black/40 border border-white/5">
                        <span className="text-neutral-500 block">Display / Net</span>
                        <span className="text-white font-semibold">
                          {diagnostics.screenResolution} • {diagnostics.online ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      {typeof diagnostics.batteryLevel === 'number' && (
                        <div className="col-span-2 p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between">
                          <span className="text-neutral-400 flex items-center gap-1.5">
                            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                            Battery Status
                          </span>
                          <span className="text-emerald-300 font-mono font-bold">
                            {diagnostics.batteryLevel}% {diagnostics.batteryCharging ? '(Charging)' : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-neutral-500">Reading device sensors...</p>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'platforms' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={platformSearch}
                  onChange={(e) => setPlatformSearch(e.target.value)}
                  placeholder="Type a song, artist, show, or movie (e.g. Kesariya, Arijit Singh, TMKOC, IPL) before clicking a platform..."
                  className="flex-1 bg-black/50 border border-white/10 focus:border-blue-500/50 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-neutral-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {ONLINE_PLATFORMS.map((plat) => {
                  const targetUrl = buildPlatformTargetUrl(plat, platformSearch.trim() || undefined);
                  return (
                    <div
                      key={plat.id}
                      className={`p-3.5 rounded-2xl border border-white/10 bg-gradient-to-br ${plat.accentColor} flex flex-col justify-between gap-3`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-white">{plat.name}</span>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-black/40 text-neutral-300 border border-white/10">
                            {plat.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-300 mt-1.5 line-clamp-2">
                          {plat.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePlatformClick(plat)}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition-all"
                        >
                          Open in Nexa
                        </button>
                        <a
                          href={targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-neutral-200 hover:text-white transition-all"
                          title={`Launch ${plat.name} directly in browser tab`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'permissions' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/30 space-y-1.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Direct Permission-Based PC Access (No Bridge or Scripts Needed)
                  </h3>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Super Nexa accesses your computer cleanly using your browser&apos;s built-in permission prompts—no background bridge, terminal commands, or downloads needed.
                </p>
              </div>

              {permissionNotice && (
                <div className="px-3.5 py-2.5 rounded-xl bg-blue-950/35 border border-blue-500/30 text-xs text-blue-200">
                  {permissionNotice}
                </div>
              )}

              {/* Permission Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={handleStartScreenPreview}
                  className="p-4 rounded-2xl bg-white/[0.03] hover:bg-blue-600/15 border border-white/10 hover:border-blue-500/40 text-left space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <Monitor className="w-4 h-4 text-emerald-400" />
                    <span className="text-[10px] font-bold uppercase text-emerald-300">
                      {screenStream ? 'Active' : 'Ask Access'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">PC Screen & Windows</p>
                  <p className="text-[11px] text-neutral-400">Share your desktop or any running app window.</p>
                </button>

                <button
                  type="button"
                  onClick={handlePickFiles}
                  className="p-4 rounded-2xl bg-white/[0.03] hover:bg-blue-600/15 border border-white/10 hover:border-blue-500/40 text-left space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <FolderOpen className="w-4 h-4 text-blue-400" />
                    <span className="text-[10px] font-bold uppercase text-blue-300">Select Files</span>
                  </div>
                  <p className="text-xs font-bold text-white">PC Files & Documents</p>
                  <p className="text-[11px] text-neutral-400">Grant permission to read local files into Super Nexa.</p>
                </button>

                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="p-4 rounded-2xl bg-white/[0.03] hover:bg-blue-600/15 border border-white/10 hover:border-blue-500/40 text-left space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <Bell className="w-4 h-4 text-amber-400" />
                    <span className="text-[10px] font-bold uppercase text-amber-300">{notifStatus}</span>
                  </div>
                  <p className="text-xs font-bold text-white">Desktop Notifications</p>
                  <p className="text-[11px] text-neutral-400">Send native PC alerts & reminders to your OS tray.</p>
                </button>

                <button
                  type="button"
                  onClick={handleRequestCameraMic}
                  className="p-4 rounded-2xl bg-white/[0.03] hover:bg-blue-600/15 border border-white/10 hover:border-blue-500/40 text-left space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <Camera className="w-4 h-4 text-purple-400" />
                    <span className="text-[10px] font-bold uppercase text-purple-300">Ask Access</span>
                  </div>
                  <p className="text-xs font-bold text-white">Camera & Microphone</p>
                  <p className="text-[11px] text-neutral-400">Live Talk voice and camera visual sensing.</p>
                </button>

                <button
                  type="button"
                  onClick={handleReadClipboard}
                  className="p-4 rounded-2xl bg-white/[0.03] hover:bg-blue-600/15 border border-white/10 hover:border-blue-500/40 text-left space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <Clipboard className="w-4 h-4 text-cyan-400" />
                    <span className="text-[10px] font-bold uppercase text-cyan-300">Ask Read</span>
                  </div>
                  <p className="text-xs font-bold text-white">PC Clipboard</p>
                  <p className="text-[11px] text-neutral-400">
                    {clipboardText ? `Latest: ${clipboardText.slice(0, 32)}...` : 'Read copied text from your computer.'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={handleRequestLocation}
                  className="p-4 rounded-2xl bg-white/[0.03] hover:bg-blue-600/15 border border-white/10 hover:border-blue-500/40 text-left space-y-1.5 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <MapPin className="w-4 h-4 text-rose-400" />
                    <span className="text-[10px] font-bold uppercase text-rose-300">
                      {locationInfo ? 'Allowed' : 'Ask Access'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">Device Location</p>
                  <p className="text-[11px] text-neutral-400">
                    {locationInfo || 'Access local coordinates for weather & time context.'}
                  </p>
                </button>
              </div>

              {/* Picked Local Files Preview + Send to Chat */}
              {pickedFiles.length > 0 && (
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Accessed PC Files ({pickedFiles.length})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pickedFiles.map((f, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{f.name}</p>
                          <p className="text-[10px] text-neutral-400">
                            {(f.size / 1024).toFixed(1)} KB • {f.type}
                          </p>
                        </div>
                        {onSendPCDataToChat && (f.textPreview || f.dataUrl) && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              if (f.dataUrl) {
                                onSendPCDataToChat(`Analyze this file from my PC: ${f.name}`, f.dataUrl.split(',')[1]);
                              } else if (f.textPreview) {
                                onSendPCDataToChat(`Here is the file **${f.name}** from my PC:\n\`\`\`\n${f.textPreview}\n\`\`\`\nPlease analyze it.`);
                              }
                            }}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold shrink-0"
                          >
                            <Send className="w-3 h-3" />
                            <span>Send to Chat</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Productivity & Communication Quick Access */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div>
                  <span className="text-xs font-bold text-white uppercase tracking-wider block">
                    VS Code, Messaging, Email, Calls & Google Quick Access
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    Launch directly in a new tab or open inside Super Nexa&apos;s multi-tab browser.
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = launchDesktopProtocol('vscode');
                      setPermissionNotice(res.message);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/35 text-xs font-bold text-sky-200 hover:text-white transition-all"
                  >
                    Open Desktop VS Code
                  </button>
                  <a
                    href="https://vscode.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-sky-600/20 border border-white/10 text-xs font-semibold text-neutral-200 hover:text-white transition-all"
                  >
                    VS Code Web
                  </a>
                  <a
                    href="https://mail.google.com/mail/?view=cm&fs=1"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/35 text-xs font-bold text-rose-200 hover:text-white transition-all"
                  >
                    Compose Gmail
                  </a>
                  <a
                    href="https://web.whatsapp.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-xs font-bold text-emerald-200 hover:text-white transition-all"
                  >
                    WhatsApp Web
                  </a>
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/35 text-xs font-bold text-indigo-200 hover:text-white transition-all"
                  >
                    Google Meet Call
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenPlatformInViewer('https://www.google.com', 'Google Search')}
                    className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/35 text-xs font-bold text-blue-200 hover:text-white transition-all"
                  >
                    Google Search Tab
                  </button>
                </div>
              </div>

              {/* Direct Native Desktop App Launchers (via browser protocol prompt) */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                <div>
                  <span className="text-xs font-bold text-white uppercase tracking-wider block">
                    Launch Desktop Apps via Browser Permission Prompt
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    Clicking asks your browser directly to open the installed app on Windows/macOS.
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DESKTOP_PROTOCOL_APPS.map((app) => (
                    <button
                      key={app.key}
                      type="button"
                      onClick={() => {
                        const res = launchDesktopProtocol(app.key);
                        setPermissionNotice(res.message);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-blue-600/20 border border-white/10 hover:border-blue-500/40 text-xs font-semibold text-neutral-200 hover:text-white transition-all"
                    >
                      {app.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SystemControlModal;
