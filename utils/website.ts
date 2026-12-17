export interface WebsiteLink {
  text: string;
  url: string;
}

export interface MusicTrackCandidate {
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  previewUrl?: string;
  spotifyUrl?: string;
  spotifyEmbedUrl?: string;
  appleUrl?: string;
  durationSec?: number;
}

export interface WebsiteInfo {
  url: string;
  finalUrl: string;
  title: string;
  description?: string;
  siteName?: string;
  favicon?: string;
  image?: string;
  iframeEmbeddable: boolean;
  platformId?: string;
  platformName?: string;
  drmNotice?: string;
  searchUrlTemplate?: string;
  appUriScheme?: string;
  externalUrl?: string;
  spotifyEmbedUrl?: string;
  audioPreviewUrl?: string;
  trackTitle?: string;
  trackArtist?: string;
  tracks?: MusicTrackCandidate[];
  sections: Array<{
    tag: 'h1' | 'h2' | 'h3' | 'p' | 'li';
    text: string;
  }>;
  links: WebsiteLink[];
  fetchedAt?: number;
}

export const NEXA_WEBSITE_EVENT = 'nexa:website-control';
export const NEXA_PLATFORM_SEARCH_EVENT = 'nexa:platform-search';
export const NEXA_WEBSITE_TAB_EVENT = 'nexa:website-tab';
export const NEXA_WEBSITE_AUDIO_PLAYING_EVENT = 'nexa:website-audio-playing';

const playingWebsiteAudioInstances = new Set<string>();

export function isAnyWebsiteAudioPlaying(): boolean {
  return playingWebsiteAudioInstances.size > 0;
}

export function setWebsiteAudioPlayingState(instanceId: string, isPlaying: boolean) {
  const prevPlaying = playingWebsiteAudioInstances.size > 0;
  if (isPlaying) {
    playingWebsiteAudioInstances.add(instanceId);
  } else {
    playingWebsiteAudioInstances.delete(instanceId);
  }
  const nowPlaying = playingWebsiteAudioInstances.size > 0;
  if (prevPlaying !== nowPlaying && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ playing: boolean }>(NEXA_WEBSITE_AUDIO_PLAYING_EVENT, {
        detail: { playing: nowPlaying },
      })
    );
  }
}

export type WebsiteControlAction =
  | 'fullscreen'
  | 'small_screen'
  | 'normal_screen'
  | 'zoom_in'
  | 'zoom_out'
  | 'zoom_reset'
  | 'play'
  | 'pause'
  | 'stop'
  | 'restart'
  | 'next'
  | 'prev'
  | 'seek_forward'
  | 'seek_backward'
  | 'seek_to'
  | 'mute'
  | 'unmute'
  | 'delete'
  | 'close';

export type WebsiteTabCommand =
  | { type: 'open_tab'; site: WebsiteInfo }
  | { type: 'switch_tab'; index: number }
  | { type: 'close_tab'; index?: number };

export function dispatchWebsiteControl(action: WebsiteControlAction, seconds?: number) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NEXA_WEBSITE_EVENT, { detail: { action, seconds } }));
  }
}

export function dispatchPlatformSearch(query: string, platformId?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(NEXA_PLATFORM_SEARCH_EVENT, { detail: { query, platformId } })
    );
  }
}

export function dispatchWebsiteTab(cmd: WebsiteTabCommand) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<WebsiteTabCommand>(NEXA_WEBSITE_TAB_EVENT, { detail: cmd }));
  }
}

export function normalizeWebsiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.toString();
    } catch {
      return null;
    }
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed)) {
    try {
      const parsed = new URL(`https://${trimmed}`);
      return parsed.toString();
    } catch {
      return null;
    }
  }
  return null;
}

export function getDisplayHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}
