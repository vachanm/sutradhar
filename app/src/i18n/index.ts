import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { loadScriptFonts } from '@/lib/fonts';
import { isLanguageCode, languageInfo, type LanguageCode } from '@/lib/languages';

import bn from './bn.json';
import en from './en.json';
import gu from './gu.json';
import hi from './hi.json';
import kn from './kn.json';
import ml from './ml.json';
import mr from './mr.json';
import or from './or.json';
import pa from './pa.json';
import ta from './ta.json';
import te from './te.json';

export const resources = {
  en: { translation: en },
  hi: { translation: hi },
  bn: { translation: bn },
  mr: { translation: mr },
  ta: { translation: ta },
  te: { translation: te },
  kn: { translation: kn },
  ml: { translation: ml },
  gu: { translation: gu },
  pa: { translation: pa },
  or: { translation: or },
} satisfies Record<LanguageCode, { translation: object }>;

function deviceLanguage(): LanguageCode {
  const code = getLocales()[0]?.languageCode;
  return isLanguageCode(code) ? code : 'en';
}

// eslint-disable-next-line import/no-named-as-default-member
i18n.use(initReactI18next).init({
  resources,
  lng: deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export function currentLanguage(): LanguageCode {
  return isLanguageCode(i18n.language) ? i18n.language : 'en';
}

const LANG_KEY = 'sutradhar.lang';
const languageListeners = new Set<(code: LanguageCode) => void>();
export function onLanguageChange(fn: (code: LanguageCode) => void) {
  languageListeners.add(fn);
  return () => languageListeners.delete(fn);
}

/** Re-apply the language the user picked last time (call before hiding the splash). */
export async function restoreLanguage(): Promise<void> {
  const saved = await AsyncStorage.getItem(LANG_KEY).catch(() => null);
  if (isLanguageCode(saved) && saved !== i18n.language) {
    // eslint-disable-next-line import/no-named-as-default-member
    await i18n.changeLanguage(saved);
  }
}

/** Switch UI language, remember it, and make sure its script font is loaded. */
export async function setLanguage(code: LanguageCode): Promise<void> {
  AsyncStorage.setItem(LANG_KEY, code).catch(() => {});
  languageListeners.forEach((l) => l(code));
  await loadScriptFonts(languageInfo(code).script);
  // eslint-disable-next-line import/no-named-as-default-member
  await i18n.changeLanguage(code);
}

export default i18n;
