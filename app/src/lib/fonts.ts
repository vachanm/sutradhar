import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { NotoSansBengali_400Regular } from '@expo-google-fonts/noto-sans-bengali/400Regular';
import { NotoSansBengali_700Bold } from '@expo-google-fonts/noto-sans-bengali/700Bold';
import { NotoSansDevanagari_400Regular } from '@expo-google-fonts/noto-sans-devanagari/400Regular';
import { NotoSansDevanagari_700Bold } from '@expo-google-fonts/noto-sans-devanagari/700Bold';
import { NotoSansGujarati_400Regular } from '@expo-google-fonts/noto-sans-gujarati/400Regular';
import { NotoSansGujarati_700Bold } from '@expo-google-fonts/noto-sans-gujarati/700Bold';
import { NotoSansGurmukhi_400Regular } from '@expo-google-fonts/noto-sans-gurmukhi/400Regular';
import { NotoSansGurmukhi_700Bold } from '@expo-google-fonts/noto-sans-gurmukhi/700Bold';
import { NotoSansKannada_400Regular } from '@expo-google-fonts/noto-sans-kannada/400Regular';
import { NotoSansKannada_700Bold } from '@expo-google-fonts/noto-sans-kannada/700Bold';
import { NotoSansMalayalam_400Regular } from '@expo-google-fonts/noto-sans-malayalam/400Regular';
import { NotoSansMalayalam_700Bold } from '@expo-google-fonts/noto-sans-malayalam/700Bold';
import { NotoSansOriya_400Regular } from '@expo-google-fonts/noto-sans-oriya/400Regular';
import { NotoSansOriya_700Bold } from '@expo-google-fonts/noto-sans-oriya/700Bold';
import { NotoSansTamil_400Regular } from '@expo-google-fonts/noto-sans-tamil/400Regular';
import { NotoSansTamil_700Bold } from '@expo-google-fonts/noto-sans-tamil/700Bold';
import { NotoSansTelugu_400Regular } from '@expo-google-fonts/noto-sans-telugu/400Regular';
import { NotoSansTelugu_700Bold } from '@expo-google-fonts/noto-sans-telugu/700Bold';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Font from 'expo-font';
import { useSyncExternalStore } from 'react';

import type { IndicScript, Script } from './script';

/** Loaded before the splash hides: Latin UI + display fonts and the icon font. */
export const coreFonts = {
  Fraunces_600SemiBold,
  Fraunces_700Bold,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
  ...MaterialCommunityIcons.font,
};

const indicFonts: Record<IndicScript, { family: string; regular: number; bold: number }> = {
  devanagari: {
    family: 'NotoSansDevanagari',
    regular: NotoSansDevanagari_400Regular,
    bold: NotoSansDevanagari_700Bold,
  },
  bengali: {
    family: 'NotoSansBengali',
    regular: NotoSansBengali_400Regular,
    bold: NotoSansBengali_700Bold,
  },
  gurmukhi: {
    family: 'NotoSansGurmukhi',
    regular: NotoSansGurmukhi_400Regular,
    bold: NotoSansGurmukhi_700Bold,
  },
  gujarati: {
    family: 'NotoSansGujarati',
    regular: NotoSansGujarati_400Regular,
    bold: NotoSansGujarati_700Bold,
  },
  odia: { family: 'NotoSansOriya', regular: NotoSansOriya_400Regular, bold: NotoSansOriya_700Bold },
  tamil: {
    family: 'NotoSansTamil',
    regular: NotoSansTamil_400Regular,
    bold: NotoSansTamil_700Bold,
  },
  telugu: {
    family: 'NotoSansTelugu',
    regular: NotoSansTelugu_400Regular,
    bold: NotoSansTelugu_700Bold,
  },
  kannada: {
    family: 'NotoSansKannada',
    regular: NotoSansKannada_400Regular,
    bold: NotoSansKannada_700Bold,
  },
  malayalam: {
    family: 'NotoSansMalayalam',
    regular: NotoSansMalayalam_400Regular,
    bold: NotoSansMalayalam_700Bold,
  },
};

// --- lazy Indic font loading -------------------------------------------------
// Each Indic script is ~200–450 KB. We load the user's language first and the
// rest in the background; until a script is loaded, text in it uses the
// phone's built-in font (Android ships Noto for all these scripts).

let loaded = new Set<IndicScript>();
const pending = new Map<IndicScript, Promise<void>>();
const listeners = new Set<() => void>();

function emit() {
  loaded = new Set(loaded); // new identity for useSyncExternalStore
  listeners.forEach((l) => l());
}

export function loadScriptFonts(script: Script): Promise<void> {
  if (script === 'latin' || loaded.has(script)) return Promise.resolve();
  const existing = pending.get(script);
  if (existing) return existing;
  const f = indicFonts[script];
  const p = Font.loadAsync({
    [`${f.family}_400Regular`]: f.regular,
    [`${f.family}_700Bold`]: f.bold,
  })
    .then(() => {
      loaded.add(script);
      emit();
    })
    .catch(() => {
      // Keep using the system font; try again next time it is requested.
    })
    .finally(() => pending.delete(script));
  pending.set(script, p);
  return p;
}

/** Load every Indic script, one after another, without blocking the UI. */
export async function loadAllScriptFontsInBackground(): Promise<void> {
  for (const s of Object.keys(indicFonts) as IndicScript[]) await loadScriptFonts(s);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useLoadedScripts(): ReadonlySet<IndicScript> {
  return useSyncExternalStore(
    subscribe,
    () => loaded,
    () => loaded,
  );
}

// --- family resolution ------------------------------------------------------

export type FontRole = 'display' | 'ui';
export type FontWeight = 'regular' | 'medium' | 'bold';

/**
 * Returns the fontFamily for a script/role/weight, or undefined to fall back
 * to the system font (Indic script not loaded yet).
 */
export function fontFamilyFor(
  script: Script,
  role: FontRole,
  weight: FontWeight,
  loadedScripts: ReadonlySet<IndicScript>,
): string | undefined {
  if (script === 'latin') {
    if (role === 'display') return weight === 'bold' ? 'Fraunces_700Bold' : 'Fraunces_600SemiBold';
    return { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' }[
      weight
    ];
  }
  if (!loadedScripts.has(script)) return undefined;
  const bold = role === 'display' || weight !== 'regular';
  return `${indicFonts[script].family}_${bold ? '700Bold' : '400Regular'}`;
}
