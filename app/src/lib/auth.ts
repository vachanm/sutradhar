import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { onLanguageChange } from '@/i18n';

import { api, apiGet, apiPost, setApiToken, setOnUnauthorized } from './api';
import { queryClient } from './query';
import type { Profile } from './types';

const TOKEN_KEY = 'sutradhar.token';
const PROFILE_KEY = 'sutradhar.profile';

// SecureStore is native-only; fall back to AsyncStorage on web.
const secure = {
  get: (k: string) =>
    Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k),
  set: (k: string, v: string) =>
    Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v),
  del: (k: string) =>
    Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k),
};

type AuthState = {
  hydrated: boolean;
  token: string | null;
  profile: Profile | null;
  hydrate: () => Promise<void>;
  requestCode: (phone: string) => Promise<{ phone: string; demo_code?: string }>;
  verifyCode: (phone: string, code: string) => Promise<Profile>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<Profile | null>;
  updateProfile: (patch: { name?: string; language?: string }) => Promise<void>;
};

export const useAuth = create<AuthState>((set, get) => ({
  hydrated: false,
  token: null,
  profile: null,

  hydrate: async () => {
    if (get().hydrated) return;
    const [token, profileJson] = await Promise.all([
      secure.get(TOKEN_KEY).catch(() => null),
      AsyncStorage.getItem(PROFILE_KEY).catch(() => null),
    ]);
    setApiToken(token);
    set({
      hydrated: true,
      token,
      profile: token && profileJson ? (JSON.parse(profileJson) as Profile) : null,
    });
  },

  requestCode: (phone) => apiPost('/auth/otp/request', { phone }),

  verifyCode: async (phone, code) => {
    const res = await apiPost<{ token: string; profile: Profile }>('/auth/otp/verify', {
      phone,
      code,
    });
    await secure.set(TOKEN_KEY, res.token);
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(res.profile));
    setApiToken(res.token);
    set({ token: res.token, profile: res.profile });
    return res.profile;
  },

  refreshProfile: async () => {
    if (!get().token) return null;
    const profile = await apiGet<Profile>('/me');
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    set({ profile });
    return profile;
  },

  updateProfile: async (patch) => {
    if (!get().token) return;
    const profile = await api<Profile>('/me', { method: 'PATCH', body: patch });
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    set({ profile: { ...get().profile, ...profile } });
  },

  signOut: async () => {
    await Promise.all([secure.del(TOKEN_KEY), AsyncStorage.removeItem(PROFILE_KEY)]);
    setApiToken(null);
    queryClient.clear();
    set({ token: null, profile: null });
  },
}));

// Keep the profile's language in step with the UI (the agent speaks it).
onLanguageChange((code) => {
  useAuth
    .getState()
    .updateProfile({ language: code })
    .catch(() => {});
});

// Expired or revoked session → back to sign-in.
setOnUnauthorized(() => {
  if (useAuth.getState().token) useAuth.getState().signOut();
});
