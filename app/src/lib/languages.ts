import type { Script } from './script';

/**
 * UI languages = the languages Sarvam supports end to end
 * (saaras:v4 speech-to-text AND bulbul:v4-flash text-to-speech), so every
 * language a user can read in the app is one they can also speak and hear.
 */
export const LANGUAGES = [
  { code: 'en', native: 'English', english: 'English', script: 'latin', sarvam: 'en-IN' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi', script: 'devanagari', sarvam: 'hi-IN' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali', script: 'bengali', sarvam: 'bn-IN' },
  { code: 'mr', native: 'मराठी', english: 'Marathi', script: 'devanagari', sarvam: 'mr-IN' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', script: 'tamil', sarvam: 'ta-IN' },
  { code: 'te', native: 'తెలుగు', english: 'Telugu', script: 'telugu', sarvam: 'te-IN' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', script: 'kannada', sarvam: 'kn-IN' },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam', script: 'malayalam', sarvam: 'ml-IN' },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati', script: 'gujarati', sarvam: 'gu-IN' },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi', script: 'gurmukhi', sarvam: 'pa-IN' },
  { code: 'or', native: 'ଓଡ଼ିଆ', english: 'Odia', script: 'odia', sarvam: 'od-IN' },
] as const satisfies readonly {
  code: string;
  native: string;
  english: string;
  script: Script;
  sarvam: string;
}[];

export type LanguageCode = (typeof LANGUAGES)[number]['code'];
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as LanguageCode[];

export function isLanguageCode(v: unknown): v is LanguageCode {
  return typeof v === 'string' && (LANGUAGE_CODES as string[]).includes(v);
}

export function languageInfo(code: LanguageCode): Language {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}
