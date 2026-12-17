export interface OnlinePlatform {
  id: string;
  name: string;
  aliases: string[];
  homeUrl: string;
  searchUrlTemplate?: string;
  appUriScheme?: string;
  category: 'ott' | 'music' | 'social' | 'productivity' | 'search' | 'knowledge';
  description: string;
  accentColor: string;
  quickLinks: Array<{ label: string; url: string }>;
  drmNotice?: string;
}

export const ONLINE_PLATFORMS: OnlinePlatform[] = [
  {
    id: 'spotify',
    name: 'Spotify',
    aliases: ['spotify', 'spotify app', 'spotify web'],
    homeUrl: 'https://open.spotify.com',
    searchUrlTemplate: 'https://open.spotify.com/search/{q}',
    appUriScheme: 'spotify:',
    category: 'music',
    description: 'Search songs, albums, playlists & podcasts with interactive Spotify embeds & previews.',
    accentColor: 'from-emerald-600/30 via-green-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Spotify Web Player', url: 'https://open.spotify.com' },
      { label: 'Search Music', url: 'https://open.spotify.com/search' },
      { label: 'Trending Hits', url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M' },
    ],
  },
  {
    id: 'jiosaavn',
    name: 'JioSaavn',
    aliases: ['jiosaavn', 'jio saavn', 'saavn'],
    homeUrl: 'https://www.jiosaavn.com',
    searchUrlTemplate: 'https://www.jiosaavn.com/search/{q}',
    category: 'music',
    description: 'Bollywood, Punjabi, Indie, and international music streaming.',
    accentColor: 'from-teal-600/30 via-emerald-950/30 to-neutral-900',
    quickLinks: [
      { label: 'JioSaavn Home', url: 'https://www.jiosaavn.com' },
      { label: 'Top Charts', url: 'https://www.jiosaavn.com/charts' },
    ],
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    aliases: ['soundcloud', 'sound cloud'],
    homeUrl: 'https://soundcloud.com',
    searchUrlTemplate: 'https://soundcloud.com/search?q={q}',
    category: 'music',
    description: 'Discover remixes, indie artists, DJ sets, and original tracks.',
    accentColor: 'from-orange-600/30 via-amber-950/30 to-neutral-900',
    quickLinks: [
      { label: 'SoundCloud Discover', url: 'https://soundcloud.com/discover' },
      { label: 'Charts', url: 'https://soundcloud.com/charts/top' },
    ],
  },
  {
    id: 'applemusic',
    name: 'Apple Music',
    aliases: ['apple music', 'applemusic', 'itunes'],
    homeUrl: 'https://music.apple.com',
    searchUrlTemplate: 'https://music.apple.com/us/search?term={q}',
    category: 'music',
    description: 'Stream global charts, spatial audio tracks, and curated playlists.',
    accentColor: 'from-rose-600/30 via-pink-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Listen Now', url: 'https://music.apple.com' },
      { label: 'Browse Charts', url: 'https://music.apple.com/us/browse' },
    ],
  },
  {
    id: 'youtubemusic',
    name: 'YouTube Music',
    aliases: ['youtube music', 'yt music', 'ytmusic'],
    homeUrl: 'https://music.youtube.com',
    searchUrlTemplate: 'https://music.youtube.com/search?q={q}',
    category: 'music',
    description: 'Official albums, music videos, live performances, and mixes.',
    accentColor: 'from-red-600/30 via-rose-950/30 to-neutral-900',
    quickLinks: [
      { label: 'YT Music Home', url: 'https://music.youtube.com' },
      { label: 'Charts', url: 'https://music.youtube.com/charts' },
    ],
  },
  {
    id: 'gaana',
    name: 'Gaana',
    aliases: ['gaana', 'gaana.com'],
    homeUrl: 'https://gaana.com',
    searchUrlTemplate: 'https://gaana.com/search/{q}',
    category: 'music',
    description: 'Hindi, Bollywood, regional songs, and podcasts.',
    accentColor: 'from-red-500/30 via-orange-950/30 to-neutral-900',
    quickLinks: [{ label: 'Gaana Home', url: 'https://gaana.com' }],
  },
  {
    id: 'sonyliv',
    name: 'SonyLIV',
    aliases: ['sonyliv', 'sony liv', 'sony live', 'sonylive', 'sony'],
    homeUrl: 'https://www.sonyliv.com',
    searchUrlTemplate: 'https://www.sonyliv.com/search?q={q}',
    category: 'ott',
    description: 'Watch live cricket & sports, Sony TV shows (TMKOC, CID, KBC, Shark Tank), movies, and SonyLIV Originals.',
    accentColor: 'from-blue-600/30 via-indigo-900/30 to-neutral-900',
    quickLinks: [
      { label: 'SonyLIV Home', url: 'https://www.sonyliv.com' },
      { label: 'Live Sports', url: 'https://www.sonyliv.com/sports' },
      { label: 'TV Shows', url: 'https://www.sonyliv.com/shows' },
      { label: 'Movies', url: 'https://www.sonyliv.com/movies' },
      { label: 'Originals', url: 'https://www.sonyliv.com/originals' },
    ],
    drmNotice: 'Streaming OTT platforms require Widevine DRM & account cookies; click "Open Tab" for full HD video playback or browse links below.',
  },
  {
    id: 'hotstar',
    name: 'JioHotstar',
    aliases: ['hotstar', 'jiohotstar', 'jio hotstar', 'disney+ hotstar', 'disney plus hotstar'],
    homeUrl: 'https://www.hotstar.com/in',
    searchUrlTemplate: 'https://www.hotstar.com/in/explore?search_query={q}',
    category: 'ott',
    description: 'Live cricket, Star serials, Hotstar Specials, Disney+ & HBO hits.',
    accentColor: 'from-sky-600/30 via-blue-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Hotstar Home', url: 'https://www.hotstar.com/in' },
      { label: 'Sports', url: 'https://www.hotstar.com/in/sports' },
      { label: 'Movies', url: 'https://www.hotstar.com/in/movies' },
      { label: 'Shows', url: 'https://www.hotstar.com/in/shows' },
    ],
    drmNotice: 'Streaming OTT platforms require Widevine DRM & login; use "Open Tab" for full video playback.',
  },
  {
    id: 'netflix',
    name: 'Netflix',
    aliases: ['netflix'],
    homeUrl: 'https://www.netflix.com',
    searchUrlTemplate: 'https://www.netflix.com/search?q={q}',
    category: 'ott',
    description: 'Stream Netflix Originals, anime, series, and global cinema.',
    accentColor: 'from-red-600/30 via-neutral-900 to-neutral-950',
    quickLinks: [
      { label: 'Netflix Home', url: 'https://www.netflix.com' },
      { label: 'Browse', url: 'https://www.netflix.com/browse' },
      { label: 'New & Popular', url: 'https://www.netflix.com/latest' },
    ],
    drmNotice: 'Netflix requires Widevine DRM & login; click "Open Tab" to stream directly.',
  },
  {
    id: 'primevideo',
    name: 'Prime Video',
    aliases: ['primevideo', 'prime video', 'amazon prime', 'amazon prime video'],
    homeUrl: 'https://www.primevideo.com',
    searchUrlTemplate: 'https://www.primevideo.com/search/ref=atv_nb_sr?phrase={q}',
    category: 'ott',
    description: 'Amazon Originals, regional blockbusters, live sports, and channels.',
    accentColor: 'from-cyan-600/30 via-slate-900 to-neutral-950',
    quickLinks: [
      { label: 'Prime Video Home', url: 'https://www.primevideo.com' },
      { label: 'Movies', url: 'https://www.primevideo.com/storefront/movie' },
      { label: 'TV Shows', url: 'https://www.primevideo.com/storefront/tv' },
    ],
    drmNotice: 'Prime Video requires Widevine DRM & Amazon sign-in; click "Open Tab" for playback.',
  },
  {
    id: 'zee5',
    name: 'ZEE5',
    aliases: ['zee5', 'zee 5', 'zeefive'],
    homeUrl: 'https://www.zee5.com',
    searchUrlTemplate: 'https://www.zee5.com/search?q={q}',
    category: 'ott',
    description: 'Hindi & regional movies, Zee TV shows, news, and ZEE5 Originals.',
    accentColor: 'from-purple-600/30 via-fuchsia-950/30 to-neutral-900',
    quickLinks: [
      { label: 'ZEE5 Home', url: 'https://www.zee5.com' },
      { label: 'TV Shows', url: 'https://www.zee5.com/tv-shows' },
      { label: 'Movies', url: 'https://www.zee5.com/movies' },
      { label: 'Live TV', url: 'https://www.zee5.com/live-tv' },
    ],
    drmNotice: 'ZEE5 video playback uses browser DRM; open in tab for full streaming.',
  },
  {
    id: 'jiocinema',
    name: 'JioCinema',
    aliases: ['jiocinema', 'jio cinema'],
    homeUrl: 'https://www.jiocinema.com',
    searchUrlTemplate: 'https://www.jiocinema.com/search/{q}',
    category: 'ott',
    description: 'Live IPL, sports, Colors TV, Peacock & Paramount+ shows, and movies.',
    accentColor: 'from-pink-600/30 via-rose-950/30 to-neutral-900',
    quickLinks: [
      { label: 'JioCinema Home', url: 'https://www.jiocinema.com' },
      { label: 'Sports', url: 'https://www.jiocinema.com/sports' },
      { label: 'Movies', url: 'https://www.jiocinema.com/movies' },
    ],
  },
  {
    id: 'mxplayer',
    name: 'Amazon MX Player',
    aliases: ['mxplayer', 'mx player'],
    homeUrl: 'https://www.mxplayer.in',
    searchUrlTemplate: 'https://www.mxplayer.in/search?q={q}',
    category: 'ott',
    description: 'Free ad-supported web series, K-dramas, dubbed movies, and music videos.',
    accentColor: 'from-blue-500/30 via-sky-950/30 to-neutral-900',
    quickLinks: [
      { label: 'MX Player Home', url: 'https://www.mxplayer.in' },
      { label: 'Web Shows', url: 'https://www.mxplayer.in/web-series' },
      { label: 'Movies', url: 'https://www.mxplayer.in/movies' },
    ],
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    aliases: ['crunchyroll', 'crunchy roll'],
    homeUrl: 'https://www.crunchyroll.com',
    searchUrlTemplate: 'https://www.crunchyroll.com/search?q={q}',
    category: 'ott',
    description: 'Official anime simulcasts, dubbed episodes, and anime movies.',
    accentColor: 'from-orange-500/30 via-amber-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Crunchyroll Home', url: 'https://www.crunchyroll.com' },
      { label: 'Popular Anime', url: 'https://www.crunchyroll.com/videos/popular' },
    ],
  },
  {
    id: 'twitch',
    name: 'Twitch',
    aliases: ['twitch'],
    homeUrl: 'https://www.twitch.tv',
    searchUrlTemplate: 'https://www.twitch.tv/search?term={q}',
    category: 'ott',
    description: 'Live gaming streams, esports tournaments, and IRL broadcasts.',
    accentColor: 'from-violet-600/30 via-purple-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Twitch Home', url: 'https://www.twitch.tv' },
      { label: 'Directory', url: 'https://www.twitch.tv/directory' },
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Web',
    aliases: ['whatsapp', 'whatsapp web'],
    homeUrl: 'https://web.whatsapp.com',
    appUriScheme: 'whatsapp:',
    category: 'social',
    description: 'Desktop & web messaging synced with WhatsApp.',
    accentColor: 'from-green-600/30 via-emerald-950/30 to-neutral-900',
    quickLinks: [{ label: 'Open WhatsApp Web', url: 'https://web.whatsapp.com' }],
  },
  {
    id: 'discord',
    name: 'Discord',
    aliases: ['discord'],
    homeUrl: 'https://discord.com/app',
    appUriScheme: 'discord:',
    category: 'social',
    description: 'Voice channels, servers, communities, and desktop messaging.',
    accentColor: 'from-indigo-600/30 via-violet-950/30 to-neutral-900',
    quickLinks: [{ label: 'Open Discord Web', url: 'https://discord.com/app' }],
  },
  {
    id: 'telegram',
    name: 'Telegram Web',
    aliases: ['telegram', 'telegram web'],
    homeUrl: 'https://web.telegram.org',
    appUriScheme: 'tg:',
    category: 'social',
    description: 'Fast cloud messaging, channels, and file sharing.',
    accentColor: 'from-sky-500/30 via-blue-950/30 to-neutral-900',
    quickLinks: [{ label: 'Open Telegram Web', url: 'https://web.telegram.org' }],
  },
  {
    id: 'google',
    name: 'Google Search',
    aliases: ['google', 'google search', 'google.com', 'search google'],
    homeUrl: 'https://www.google.com',
    searchUrlTemplate: 'https://www.google.com/search?q={q}',
    category: 'search',
    description: 'Live Google Web Search with real synthesized answers & clickable search results.',
    accentColor: 'from-blue-600/30 via-sky-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Google Home', url: 'https://www.google.com' },
      { label: 'Google News', url: 'https://news.google.com' },
      { label: 'Google Scholar', url: 'https://scholar.google.com' },
    ],
  },
  {
    id: 'vscode',
    name: 'VS Code Web',
    aliases: ['vscode.dev', 'vscode web', 'vs code web', 'visual studio code web'],
    homeUrl: 'https://vscode.dev',
    appUriScheme: 'vscode:',
    category: 'productivity',
    description: 'Interactive Visual Studio Code editor right in browser tabs or Desktop VS Code.',
    accentColor: 'from-sky-600/30 via-blue-950/30 to-neutral-900',
    quickLinks: [
      { label: 'Open VS Code Web', url: 'https://vscode.dev' },
      { label: 'Launch Desktop VS Code', url: 'vscode:' },
    ],
  },
  {
    id: 'gmail',
    name: 'Gmail',
    aliases: ['gmail', 'google mail'],
    homeUrl: 'https://mail.google.com',
    appUriScheme: 'mailto:',
    category: 'productivity',
    description: 'Google Email inbox and workspace mail.',
    accentColor: 'from-red-500/25 via-blue-950/25 to-neutral-900',
    quickLinks: [
      { label: 'Open Gmail Inbox', url: 'https://mail.google.com' },
      { label: 'Compose Email', url: 'https://mail.google.com/mail/?view=cm&fs=1' },
    ],
  },
  {
    id: 'outlook',
    name: 'Outlook Mail',
    aliases: ['outlook', 'outlook mail', 'hotmail'],
    homeUrl: 'https://outlook.live.com/mail/',
    appUriScheme: 'mailto:',
    category: 'productivity',
    description: 'Microsoft Outlook email inbox and composer.',
    accentColor: 'from-blue-500/30 via-indigo-950/30 to-neutral-900',
    quickLinks: [{ label: 'Open Outlook', url: 'https://outlook.live.com/mail/' }],
  },
  {
    id: 'googlemeet',
    name: 'Google Meet',
    aliases: ['google meet', 'gmeet', 'meet'],
    homeUrl: 'https://meet.google.com',
    category: 'social',
    description: 'Start or join instant HD video calls and meetings.',
    accentColor: 'from-teal-500/30 via-emerald-950/30 to-neutral-900',
    quickLinks: [{ label: 'Start New Meeting', url: 'https://meet.google.com/new' }],
  },
  {
    id: 'github',
    name: 'GitHub',
    aliases: ['github'],
    homeUrl: 'https://github.com',
    searchUrlTemplate: 'https://github.com/search?q={q}',
    category: 'productivity',
    description: 'Code repositories, issues, pull requests, and open-source software.',
    accentColor: 'from-slate-600/30 via-neutral-900 to-neutral-950',
    quickLinks: [
      { label: 'GitHub Home', url: 'https://github.com' },
      { label: 'Trending', url: 'https://github.com/trending' },
    ],
  },
  {
    id: 'canva',
    name: 'Canva',
    aliases: ['canva'],
    homeUrl: 'https://www.canva.com',
    category: 'productivity',
    description: 'Graphic design, presentations, thumbnails, and posters.',
    accentColor: 'from-cyan-500/30 via-teal-950/30 to-neutral-900',
    quickLinks: [{ label: 'Open Canva', url: 'https://www.canva.com' }],
  },
  {
    id: 'notion',
    name: 'Notion',
    aliases: ['notion'],
    homeUrl: 'https://www.notion.so',
    category: 'productivity',
    description: 'Notes, wikis, tasks, and workspace databases.',
    accentColor: 'from-stone-600/30 via-neutral-900 to-neutral-950',
    quickLinks: [{ label: 'Open Notion', url: 'https://www.notion.so' }],
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    aliases: ['wikipedia', 'wiki'],
    homeUrl: 'https://en.wikipedia.org/wiki/Main_Page',
    searchUrlTemplate: 'https://en.wikipedia.org/wiki/Special:Search?search={q}',
    category: 'knowledge',
    description: 'Free online encyclopedia across millions of topics.',
    accentColor: 'from-neutral-600/30 via-slate-900 to-neutral-950',
    quickLinks: [
      { label: 'Main Page', url: 'https://en.wikipedia.org/wiki/Main_Page' },
      { label: 'Featured', url: 'https://en.wikipedia.org/wiki/Wikipedia:Featured_articles' },
    ],
  },
];

const GENERIC_NON_SONG_WORDS = new Set([
  'music',
  'song',
  'songs',
  'track',
  'tracks',
  'audio',
  'playlist',
  'something',
  'anything',
  'it',
  'this',
  'that',
  'app',
  'spotify',
  'web',
  'player',
]);

/**
 * Strict guard: Spotify must NEVER interfere or auto-trigger unless the user explicitly
 * asks to play a particular song on/in Spotify (e.g., "play Kesariya in spotify",
 * "play in the spotify Believer", "play Tum Hi Ho song on spotify").
 */
export function isExplicitSpotifySongRequest(input: string): { matched: boolean; songQuery?: string } {
  const clean = input.trim();
  if (!clean || !/\bspotify\b/i.test(clean)) {
    return { matched: false };
  }

  // Require an explicit play/listen/stream intent
  const hasPlayVerb = /\b(?:play|listen(?:\s+to)?|stream)\b/i.test(clean);
  if (!hasPlayVerb) {
    return { matched: false };
  }

  const normalizeSongCandidate = (raw?: string): string => {
    if (!raw) return '';
    return raw
      .replace(/^(?:the\s+)?(?:particular\s+)?(?:song|track|music)\s+(?:named|called|titled)?\s*/i, '')
      .replace(/\s+(?:song|track|music)$/i, '')
      .replace(/^["']+|["']+$/g, '')
      .replace(/[.!?]+$/, '')
      .trim();
  };

  // Pattern A: "play <song> in/on [the] spotify"
  const songBeforeSpotify = clean.match(
    /^(?:please\s+|hey\s+|nexa\s+|super\s+nexa\s+)?(?:can\s+you\s+)?(?:play|listen(?:\s+to)?|stream)\s+(.+?)\s+(?:on|in)\s+(?:the\s+)?spotify(?:\s+app)?[.!?\s]*$/i
  );
  if (songBeforeSpotify?.[1]) {
    const candidate = normalizeSongCandidate(songBeforeSpotify[1]);
    if (candidate && !GENERIC_NON_SONG_WORDS.has(candidate.toLowerCase())) {
      return { matched: true, songQuery: candidate };
    }
  }

  // Pattern B: "play in/on [the] spotify <song>" or "spotify play <song>"
  const songAfterSpotify =
    clean.match(
      /^(?:please\s+|hey\s+|nexa\s+|super\s+nexa\s+)?(?:can\s+you\s+)?(?:play|listen(?:\s+to)?|stream)\s+(?:on|in)\s+(?:the\s+)?spotify(?:\s+app)?\s+(?:the\s+)?(.+?)[.!?\s]*$/i
    ) ||
    clean.match(
      /^(?:please\s+|hey\s+|nexa\s+|super\s+nexa\s+)?(?:on|in)?\s*(?:the\s+)?spotify\s+(?:play|listen(?:\s+to)?|stream)\s+(.+?)[.!?\s]*$/i
    ) ||
    clean.match(
      /^(?:please\s+|hey\s+|nexa\s+|super\s+nexa\s+)?(?:open|search)\s+(?:the\s+)?spotify\s+(?:and|to)\s+play\s+(.+?)[.!?\s]*$/i
    );

  if (songAfterSpotify?.[1]) {
    const candidate = normalizeSongCandidate(songAfterSpotify[1]);
    if (candidate && !GENERIC_NON_SONG_WORDS.has(candidate.toLowerCase())) {
      return { matched: true, songQuery: candidate };
    }
  }

  return { matched: false };
}

export function findMatchingPlatform(input: string): { platform: OnlinePlatform; searchQuery?: string } | null {
  const clean = input.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  // Explicit Spotify song check first — handles "play in the spotify <song>" & "play <song> in spotify"
  const spotifyExplicit = isExplicitSpotifySongRequest(clean);
  if (spotifyExplicit.matched && spotifyExplicit.songQuery) {
    const spotifyPlat = ONLINE_PLATFORMS.find((p) => p.id === 'spotify');
    if (spotifyPlat) {
      return { platform: spotifyPlat, searchQuery: spotifyExplicit.songQuery };
    }
  }

  // Pattern 1: "<something> on/in/via <platform>"
  const onMatch = clean.match(
    /^(?:please\s+|hey\s+|nexa\s+)?(?:open|watch|play|search|stream|find|show|listen(?:\s+to)?|write|put)?\s*(.+?)\s+(?:on|in|via|at)\s+([a-z0-9 +.-]+)[.!?\s]*$/i
  );
  if (onMatch) {
    const item = onMatch[1].replace(/\b(?:song|track|music|video|show|movie)\b$/i, '').trim() || onMatch[1].trim();
    const targetName = onMatch[2].trim().toLowerCase().replace(/\s+/g, '');
    for (const platform of ONLINE_PLATFORMS) {
      if (platform.id === 'spotify' && !spotifyExplicit.matched) continue;
      const matched = platform.aliases.some(
        (a) => a.replace(/\s+/g, '') === targetName || targetName.includes(a.replace(/\s+/g, ''))
      );
      if (matched) {
        return { platform, searchQuery: item };
      }
    }
  }

  // Pattern 2: "search google for <q>" / "open google and search <q>"
  const platForMatch = clean.match(
    /^(?:please\s+|hey\s+|nexa\s+)?(?:open|search|find|play|write(?:\s+on)?)\s+([a-z0-9 +.-]+?)\s+(?:for|about|and\s+(?:search|play|write|type|find)|to\s+(?:search|find))\s+(.+)[.!?\s]*$/i
  );
  if (platForMatch) {
    const targetName = platForMatch[1].trim().toLowerCase().replace(/\s+/g, '');
    const item = platForMatch[2].trim();
    for (const platform of ONLINE_PLATFORMS) {
      if (platform.id === 'spotify' && !spotifyExplicit.matched) continue;
      const matched = platform.aliases.some(
        (a) => a.replace(/\s+/g, '') === targetName || targetName.includes(a.replace(/\s+/g, ''))
      );
      if (matched) {
        return { platform, searchQuery: item };
      }
    }
  }

  // Pattern 2B: "google <query>" / "search google <query>"
  const directGoogleMatch = clean.match(/^(?:please\s+|hey\s+|nexa\s+)?(?:search\s+)?google\s+(.+)[.!?\s]*$/i);
  if (directGoogleMatch?.[1] && !/^(?:search|home|tab|dot\s*com)$/i.test(directGoogleMatch[1].trim())) {
    const googlePlat = ONLINE_PLATFORMS.find((p) => p.id === 'google');
    if (googlePlat) {
      return {
        platform: googlePlat,
        searchQuery: directGoogleMatch[1].replace(/^(?:for|about)\s+/i, '').trim(),
      };
    }
  }

  // Pattern 3: Direct alias / domain match (never auto-trigger Spotify here without an explicit song)
  const normalizedNoSpace = lower
    .replace(/^(?:open|visit|browse|launch|show|load)\s+/i, '')
    .replace(/[^a-z0-9]/g, '');
  for (const platform of ONLINE_PLATFORMS) {
    if (platform.id === 'spotify') continue;
    for (const alias of platform.aliases) {
      const aliasCompact = alias.replace(/[^a-z0-9]/g, '');
      const homeHost = platform.homeUrl.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
      if (normalizedNoSpace === aliasCompact || lower.includes(homeHost)) {
        return { platform };
      }
    }
  }

  return null;
}

export function buildPlatformTargetUrl(platform: OnlinePlatform, searchQuery?: string): string {
  if (searchQuery && platform.searchUrlTemplate) {
    return platform.searchUrlTemplate.replace('{q}', encodeURIComponent(searchQuery));
  }
  return platform.homeUrl;
}
