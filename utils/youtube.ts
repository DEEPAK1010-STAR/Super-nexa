export interface YouTubeVideoInfo {
  videoId: string;
  title: string;
  channel?: string;
  duration?: string;
  thumbnail?: string;
  url: string;
  embedUrl: string;
  query?: string;
}

export type YouTubeControlAction =
  | 'play'
  | 'pause'
  | 'stop'
  | 'restart'
  | 'switch'
  | 'next'
  | 'prev'
  | 'mute'
  | 'unmute'
  | 'delete'
  | 'stop_all'
  | 'fullscreen'
  | 'small_screen'
  | 'normal_screen'
  | 'zoom_in'
  | 'zoom_out'
  | 'zoom_reset'
  | 'seek_forward'
  | 'seek_backward'
  | 'seek_to'
  | 'skip_ad';

export interface YouTubeControlEventDetail {
  action: YouTubeControlAction;
  targetInstanceId?: string;
  exceptInstanceId?: string;
  index?: number;
  seconds?: number;
}

export const NEXA_YOUTUBE_EVENT = 'nexa:youtube-control';
export const NEXA_STOP_ALL_EVENT = 'nexa:stop-all';
export const NEXA_YOUTUBE_DUCK_EVENT = 'nexa:youtube-duck';
export const NEXA_YOUTUBE_PLAYING_EVENT = 'nexa:youtube-playing';

// Tracks the most recently active/mounted YouTube player instance ID
let latestYouTubeInstanceId: string | null = null;
// Tracks all currently playing YouTube instance IDs across ChatWindow and LiveConversation
const playingYouTubeInstances = new Set<string>();
// Optional multiplicative volume factor (0..1) applied temporarily when speaking/responding
let youtubeDuckFactor: number | null = null;

export function setLatestYouTubeInstanceId(id: string | null) {
  latestYouTubeInstanceId = id;
}

export function getLatestYouTubeInstanceId(): string | null {
  return latestYouTubeInstanceId;
}

export function isAnyYouTubePlaying(): boolean {
  return playingYouTubeInstances.size > 0;
}

export function setYouTubePlayingState(instanceId: string, isPlaying: boolean) {
  const prevPlaying = playingYouTubeInstances.size > 0;
  if (isPlaying) {
    playingYouTubeInstances.add(instanceId);
  } else {
    playingYouTubeInstances.delete(instanceId);
  }
  const nowPlaying = playingYouTubeInstances.size > 0;
  if (prevPlaying !== nowPlaying && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ playing: boolean }>(NEXA_YOUTUBE_PLAYING_EVENT, {
        detail: { playing: nowPlaying },
      })
    );
  }
}

export function getYouTubeDuckFactor(): number | null {
  return youtubeDuckFactor;
}

export function dispatchYouTubeDuck(factor: number | null) {
  const normalized =
    typeof factor === 'number' && Number.isFinite(factor)
      ? Math.max(0, Math.min(1, factor))
      : null;
  if (youtubeDuckFactor === normalized) return;
  youtubeDuckFactor = normalized;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ factor: number | null }>(NEXA_YOUTUBE_DUCK_EVENT, {
        detail: { factor: normalized },
      })
    );
  }
}

export function dispatchYouTubeControl(detail: YouTubeControlEventDetail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<YouTubeControlEventDetail>(NEXA_YOUTUBE_EVENT, { detail }));
  }
}

export function dispatchStopAll() {
  if (typeof window !== 'undefined') {
    latestYouTubeInstanceId = null;
    playingYouTubeInstances.clear();
    window.dispatchEvent(
      new CustomEvent<{ playing: boolean }>(NEXA_YOUTUBE_PLAYING_EVENT, {
        detail: { playing: false },
      })
    );
    dispatchYouTubeDuck(null);
    window.dispatchEvent(new CustomEvent(NEXA_STOP_ALL_EVENT));
    dispatchYouTubeControl({ action: 'stop_all' });
  }
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function isYouTubeUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com'
    );
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        ['embed', 'shorts', 'live', 'v'].includes(segments[0]) &&
        YOUTUBE_ID_REGEX.test(segments[1])
      ) {
        return segments[1];
      }
    }
  } catch {
    // Fallback regex if partial URL
    const match = rawUrl.match(
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
    if (match && YOUTUBE_ID_REGEX.test(match[1])) {
      return match[1];
    }
  }
  return null;
}

export function extractYouTubeSearchQuery(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.searchParams.get('search_query') || parsed.searchParams.get('q') || null;
  } catch {
    return null;
  }
}

export function extractAllYouTubeUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s)\]"'<>]+/gi
  );
  return matches ? Array.from(new Set(matches)) : [];
}

export function buildYouTubeEmbedUrl(videoId: string, autoPlay = true, muted = false): string {
  const params = new URLSearchParams({
    autoplay: autoPlay ? '1' : '0',
    mute: muted ? '1' : '0',
    enablejsapi: '1',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function isYouTubeRequestedOrNeeded(userText: string): boolean {
  const clean = (userText || '').trim();
  if (!clean) return false;

  // Direct YouTube URL pasted by the user
  if (extractAllYouTubeUrls(clean).length > 0) {
    return true;
  }

  // If the user explicitly asks for another streaming/music platform (without mentioning YouTube), don't hijack with YouTube
  const mentionsOtherPlatform = /\b(spotify|jiosaavn|saavn|soundcloud|apple\s*music|netflix|hotstar|jiohotstar|prime\s*video|sonyliv|zee5|jiocinema|crunchyroll)\b/i.test(
    clean
  );
  const mentionsYouTube = /\b(youtube|yt)\b/i.test(clean);
  if (mentionsOtherPlatform && !mentionsYouTube) {
    return false;
  }

  // If the user is only asking to stop/pause/delete/control playback, don't search/embed a new video
  if (
    /^(?:please\s+|hey\s+|nexa\s+|super\s+nexa\s+)?(?:stop|pause|delete|remove|clear|close|dismiss|mute|unmute|skip|band\s+karo|roko)\b/i.test(
      clean
    )
  ) {
    return false;
  }

  // If the user mentions YouTube/YT explicitly with play/watch/open/search/video/song/tutorial/link intent (or "on/from youtube")
  if (
    mentionsYouTube &&
    (/\b(play|watch|open|listen|search|find|show|give|suggest|recommend|run|switch|link|video|videos|song|songs|music|tutorial|tutorials|lecture|lectures|trailer|channel|stream|need|want|chahiye|dikhao|sunao|chalao|batao)\b/i.test(
      clean
    ) ||
      /\b(on|in|from|via|par|pe)\s+(youtube|yt)\b/i.test(clean))
  ) {
    return true;
  }

  // Writing/composing lyrics, code, essays, quizzes, or asking conversational preference questions ("favorite song") should NOT trigger YouTube
  const isCreativeOrConversationalAsk =
    /\b(write|compose|create|draft|generate|lyrics|poem|rap|code|html|pdf|quiz|mcq|mcqs|questions?|pyq|pyqs|explain|define|what\s+is\s+your\s+fav(?:ou?rite)?|tell\s+me\s+your\s+fav(?:ou?rite)?)\b/i.test(
      clean
    );
  if (isCreativeOrConversationalAsk && !/\b(video|videos|youtube|yt|tutorial\s+video|watch|lecture)\b/i.test(clean)) {
    return false;
  }

  // Explicit request to play/watch/stream/find a video, song, trailer, or video tutorial
  const hasMediaVerb =
    /\b(play|watch|listen|stream|run|show\s+me|give\s+me|find\s+me|suggest|recommend|need|want|sunao|dikhao|chalao|lagao)\b/i.test(
      clean
    );
  const hasVideoOrSongNoun =
    /\b(video|videos|music\s*video|mv|song|songs|track|gaana|gana|trailer|podcast|video\s+tutorial|video\s+lecture|yt|youtube)\b/i.test(
      clean
    );

  return hasMediaVerb && hasVideoOrSongNoun;
}

const NON_COMMAND_STOP_IDIOMS =
  /\b(?:don'?t\s+stop|do\s+not\s+stop|never\s+stop|can'?t\s+stop|cannot\s+stop|won'?t\s+stop|bus\s+stop|pit\s+stop|full\s+stop|truck\s+stop|non\s*-?\s*stop|stop\s+talking|stop\s+speaking|stop\s+chatting)\b/i;

const EXPLICIT_MEDIA_TARGET_NOUN =
  /\b(?:video|videos|youtube|yt|music|song|songs|track|audio|player|playback|media|stream|gaana|gana|spotify|website|tab|all|everything)\b/i;

export function isValidSpokenMediaControlCommand(
  spokenPhrase: string,
  action: YouTubeControlAction
): boolean {
  const phrase = (spokenPhrase || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s:.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!phrase) return false;

  const hasMediaTarget = EXPLICIT_MEDIA_TARGET_NOUN.test(phrase);
  const words = phrase.split(' ').filter(Boolean);

  if (
    (action === 'stop' || action === 'stop_all' || action === 'pause' || action === 'delete') &&
    NON_COMMAND_STOP_IDIOMS.test(phrase) &&
    !hasMediaTarget
  ) {
    return false;
  }

  switch (action) {
    case 'stop':
    case 'stop_all': {
      const hasStopVerb =
        /\b(?:stop|halt|end|close|quit|shut\s*(?:off|down)|turn\s*off|band\s*kar(?:o|do|de)?|roko|rok\s*(?:do|de)?|khatam)\b/i.test(
          phrase
        );
      if (!hasStopVerb) return false;
      if (words.length >= 5 && !hasMediaTarget) return false;
      if (words.length <= 4 && !hasMediaTarget) {
        return /^(?:hey\s+|ok\s+|okay\s+|please\s+|nexa\s+|super\s+nexa\s+|abhi\s+|just\s+)?(?:stop|halt|end|close|quit|band\s*kar(?:o|do|de)?|roko)(?:\s+(?:it|this|that|all|everything|now|karo|do|de|please|plz|bhai|bro))?$/i.test(
          phrase
        );
      }
      return true;
    }

    case 'pause': {
      const hasPauseVerb =
        /\b(?:pause|freeze|hold\s*(?:on|the\s+(?:video|song|music|youtube))|roko|rok\s*(?:do|de)?)\b/i.test(
          phrase
        );
      if (!hasPauseVerb) return false;
      if (words.length >= 5 && !hasMediaTarget) return false;
      if (words.length <= 4 && !hasMediaTarget) {
        return /^(?:hey\s+|ok\s+|okay\s+|please\s+|nexa\s+|super\s+nexa\s+|just\s+)?(?:pause|roko)(?:\s+(?:it|this|that|now|karo|do|de|please|plz))?$/i.test(
          phrase
        );
      }
      return true;
    }

    case 'delete': {
      const hasDeleteVerb =
        /\b(?:delete|remove|clear|dismiss|close|hatao|hata\s*(?:do|de)?)\b/i.test(phrase);
      if (!hasDeleteVerb) return false;
      if (words.length >= 5 && !hasMediaTarget) return false;
      if (words.length <= 4 && !hasMediaTarget) {
        return /^(?:hey\s+|ok\s+|okay\s+|please\s+|nexa\s+|super\s+nexa\s+)?(?:delete|remove|close|dismiss|hatao)(?:\s+(?:it|this|that|now|karo|do|please))?$/i.test(
          phrase
        );
      }
      return true;
    }

    case 'play': {
      if (/\b(?:don'?t|do\s+not|never)\s+(?:play|resume|start)\b/i.test(phrase)) return false;
      const hasPlayVerb = /\b(?:play|resume|unpause|continue|start|chalu|chalao)\b/i.test(phrase);
      if (!hasPlayVerb) return false;
      if (words.length >= 5 && !hasMediaTarget) return false;
      return true;
    }

    case 'restart':
      return /\b(?:restart|replay|rerun|re-run|play\s+again|start\s+over|from\s+(?:the\s+)?(?:start|beginning)|dobara|phir\s+se)\b/i.test(
        phrase
      );

    case 'switch':
    case 'next':
    case 'prev':
      return /\b(?:next|prev|previous|switch|change|another|other|agla|pichla|badlo|dusra)\b/i.test(
        phrase
      );

    case 'mute':
      return (
        !/\bunmute\b/i.test(phrase) &&
        /\b(?:mute|silence|silent|awaz\s*band|sound\s*off)\b/i.test(phrase)
      );

    case 'unmute':
      return /\b(?:unmute|sound\s*on|awaz\s*chalu)\b/i.test(phrase);

    case 'skip_ad':
      return /\b(?:skip(?:\s+(?:the\s+)?ads?)?|ad\s+skip|hatao\s+ad)\b/i.test(phrase);

    case 'seek_forward':
    case 'seek_backward':
    case 'seek_to':
      return /\b(?:forward|ahead|skip|fast\s*forward|back|backward|rewind|seek|jump|go\s+(?:to|\d+)|min|mins|minute|minutes|sec|secs|second|seconds|aage|peeche|piche)\b/i.test(
        phrase
      );

    case 'fullscreen':
    case 'small_screen':
    case 'normal_screen':
    case 'zoom_in':
    case 'zoom_out':
    case 'zoom_reset':
      return /\b(?:full\s*screen|fullscreen|maximize|small\s*screen|mini\s*player|mini|compact|normal\s*screen|exit\s*full\s*screen|restore|zoom|bigger|smaller|reset)\b/i.test(
        phrase
      );

    default:
      return false;
  }
}

export function isValidSpokenPlayCommand(spokenPhrase: string): boolean {
  const phrase = (spokenPhrase || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s:.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!phrase) return false;
  if (/\b(?:don'?t|do\s+not|never|not|stop|pause)\s+(?:play|watch|open)\b/i.test(phrase)) {
    return false;
  }
  return /\b(?:play|watch|open|listen|search|find|put\s+on|switch\s+to|chalao|lagao|sunao|dikhao|baja|youtube|yt|song|video|music|track|gaana|gana)\b/i.test(
    phrase
  );
}


