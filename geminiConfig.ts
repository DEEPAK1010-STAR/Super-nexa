/**
 * Standard model constants for Super Nexa server-side Gemini endpoints.
 */
export const GEMINI_MODELS = {
  TEXT: 'gemini-4-hydrogen',
  COMPLEX: 'gemini-4-neon',
  LITE: 'gemini-3.5-flash-lite',
  FLASH_IMAGE: 'gemini-3.1-flash-lite-image',
  LIVE: 'gemini-4-live',
  TTS: 'gemini-3.8-flash-lite-tts',
  PODCAST_TTS: 'gemini-3.8-flash-tts',
  TRANSCRIBE: 'gemini-3.5-transcribe',
  EMBEDDING: 'gemini-embedding-2',
  MUSIC: 'lyria-3-pro-preview',
} as const;
