import { isAnyYouTubePlaying } from './youtube';

export const NEXA_VOICE_SETTINGS_EVENT = 'nexa:voice-settings';
const STORAGE_KEY_VOICE_SETTINGS = 'nexa_voice_settings_v1';

export const DEFAULT_SILENCE_THRESHOLD = 40; // 5..95 (%)
export const MIN_SILENCE_THRESHOLD = 5;
export const MAX_SILENCE_THRESHOLD = 95;

export interface VoiceSettingsState {
  voiceFirstMode: boolean;
  silenceThreshold: number; // 5..95 (%)
}

function clampThreshold(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SILENCE_THRESHOLD;
  return Math.max(MIN_SILENCE_THRESHOLD, Math.min(MAX_SILENCE_THRESHOLD, Math.round(num)));
}

let currentVoiceSettings: VoiceSettingsState = (() => {
  if (typeof window === 'undefined') {
    return { voiceFirstMode: false, silenceThreshold: DEFAULT_SILENCE_THRESHOLD };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VOICE_SETTINGS);
    if (!raw) {
      return { voiceFirstMode: false, silenceThreshold: DEFAULT_SILENCE_THRESHOLD };
    }
    const parsed = JSON.parse(raw);
    return {
      voiceFirstMode: Boolean(parsed?.voiceFirstMode),
      silenceThreshold: clampThreshold(parsed?.silenceThreshold),
    };
  } catch {
    return { voiceFirstMode: false, silenceThreshold: DEFAULT_SILENCE_THRESHOLD };
  }
})();

export function getVoiceSettings(): VoiceSettingsState {
  return { ...currentVoiceSettings };
}

function persistAndBroadcast(next: VoiceSettingsState) {
  currentVoiceSettings = next;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_SETTINGS, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<VoiceSettingsState>(NEXA_VOICE_SETTINGS_EVENT, { detail: next }));
  }
}

export function updateVoiceSettings(partial: Partial<VoiceSettingsState>): VoiceSettingsState {
  const next: VoiceSettingsState = {
    voiceFirstMode:
      typeof partial.voiceFirstMode === 'boolean'
        ? partial.voiceFirstMode
        : currentVoiceSettings.voiceFirstMode,
    silenceThreshold:
      partial.silenceThreshold !== undefined
        ? clampThreshold(partial.silenceThreshold)
        : currentVoiceSettings.silenceThreshold,
  };
  persistAndBroadcast(next);
  return { ...next };
}

export function resetVoiceSettings(): VoiceSettingsState {
  const next: VoiceSettingsState = {
    voiceFirstMode: currentVoiceSettings.voiceFirstMode,
    silenceThreshold: DEFAULT_SILENCE_THRESHOLD,
  };
  persistAndBroadcast(next);
  return { ...next };
}

/**
 * Converts user-facing silence threshold (5..95%) into an audio RMS amplitude gate.
 * Higher threshold requires louder, clearer direct speech before STT/VAD triggers,
 * preventing background noise or speaker bleed from interrupting ongoing media.
 */
export function silenceThresholdToRms(threshold: number, mediaPlaying = false): number {
  const clamped = clampThreshold(threshold);
  const ratio = clamped / 100;
  const baseRms = 0.006 + ratio * 0.064; // ~0.009 at 5% .. ~0.067 at 95%
  if (!mediaPlaying) return baseRms;
  const mediaFloor = 0.014 + ratio * 0.066; // ~0.017 at 5% .. ~0.077 at 95%
  return Math.max(baseRms, mediaFloor);
}

export function getSilenceThresholdLabel(threshold: number): string {
  const t = clampThreshold(threshold);
  if (t < 25) return 'Sensitive (Quiet Room)';
  if (t <= 50) return 'Balanced';
  if (t <= 75) return 'Strict (Media Safe)';
  return 'High Noise Shield';
}

export function isMediaStopTriggerText(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  return /^(?:please\s+|hey\s+|nexa\s+|super\s+nexa\s+)?(?:stop(?:\s+(?:everything|anything|all|it(?:\s+all)?|now|the\s+video|video|youtube|yt|spotify|website|music|audio|player|playback|track|stream|show|generating|speaking))?|pause(?:\s+(?:the\s+|this\s+|current\s+)?(?:yt|youtube|spotify|website|video|song|music|player|track|stream)?)?|hold|mute|shut\s*up|silence|band\s+karo(?:\s+sab)?|sab\s+band\s+karo|roko|(?:delete|remove|clear|close|dismiss)\s+(?:the\s+|this\s+|last\s+|latest\s+|current\s+)?(?:(?:yt|youtube|spotify|website|music)\s*)?(?:video|player|song|track))[.!?\s]*$/i.test(
    clean
  );
}

export function isOngoingMediaPlaying(): boolean {
  if (isAnyYouTubePlaying()) return true;
  if (typeof document === 'undefined') return false;
  const mediaEls = Array.from(document.querySelectorAll('audio, video')) as HTMLMediaElement[];
  return mediaEls.some((el) => !el.paused && !el.ended && el.readyState >= 2);
}

const NEXA_WAKE_WORD_RE =
  /(?:^|[\s,.'"-?!])(?:(?:hey|ok|okay|hi|hello|yo|oye|bhai|sun|suno|super)\s+)?(?:nexa|neksa|neksha|nexaa|nexsa|naxa|nixa|niksha|nexia|nexer|nexar|naksha|neck\s*sa|next\s*a|neck\s*sir|nex\s*a)(?:$|[\s,.'"-?!])|नेक्सा|नेकसा|नक्सा/i;

export function hasNexaWakeWord(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  return NEXA_WAKE_WORD_RE.test(clean);
}

export function stripNexaWakeWordPrefix(text: string): string {
  return (text || '')
    .replace(
      /^\s*(?:(?:hey|ok|okay|hi|hello|yo|oye|bhai|sun|suno|super)\s+)?(?:nexa|neksa|neksha|nexaa|nexsa|naxa|nixa|niksha|nexia|nexer|nexar|naksha|neck\s*sa|next\s*a|neck\s*sir|nex\s*a|नेक्सा|नेकसा|नक्सा)[\s,:-]*/i,
      ''
    )
    .trim();
}

