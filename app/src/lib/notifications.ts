import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { currentLanguage } from '@/i18n';

import { apiGet, apiPost } from './api';
import { useAuth } from './auth';
import { useSearchPoint } from './location';

export type AppNotification = {
  id: string;
  kind:
    | 'agent'
    | 'deal'
    | 'booking'
    | 'reminder'
    | 'payment'
    | 'summary'
    | 'cancel'
    | 'info'
    | 'tip'
    | 'review';
  title: string;
  body: string | null;
  data: { url?: string; [k: string]: unknown };
  language: string | null;
  read_at: string | null;
  created_at: string;
};
type Inbox = { unread: number; items: AppNotification[] };

const INSTALL_KEY = 'sutradhar.install-id';
const POLL_MS = 20_000;

// Show notifications while the app is open too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Remote push needs a development build on Android (not in Expo Go since SDK 53). */
export const remotePushPossible = !(
  Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient
);

async function installId(): Promise<string> {
  let id = await AsyncStorage.getItem(INSTALL_KEY);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    await AsyncStorage.setItem(INSTALL_KEY, id);
  }
  return id;
}

async function permissionAndChannel(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Sutradhar',
      // eslint-disable-next-line import/namespace -- re-exported enum the rule can't follow
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#C0391A',
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function expoToken(): Promise<string | null> {
  if (!remotePushPossible || Platform.OS === 'web') return null;
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
  if (!projectId) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return null;
  }
}

let pushToken: string | null = null;

/** Tell the backend about this phone: push token (if any), language and browsing place. */
export async function registerDevice(at: { lat: number; lng: number }) {
  if (Platform.OS === 'web') return;
  const allowed = await permissionAndChannel().catch(() => false);
  if (allowed && !pushToken) pushToken = await expoToken();
  await apiPost('/me/devices', {
    install_id: await installId(),
    expo_token: pushToken,
    platform: Platform.OS,
    language: currentLanguage(),
    lat: at.lat,
    lng: at.lng,
  }).catch(() => {});
}

export function openNotification(n: Pick<AppNotification, 'data'>) {
  const url = n.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) router.push(url as Href);
}

export function useInbox(enabled = true) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiGet<Inbox>('/notifications'),
    refetchInterval: POLL_MS,
    enabled,
  });
}

/**
 * Mounted once at the root while signed in:
 * - registers the phone (and again when the place changes or the app comes back),
 * - polls the inbox; anything new becomes a phone notification (local notifications work in
 *   Expo Go; with a development build the server's push arrives instead),
 * - opens the right screen when a notification is tapped.
 */
export function useNotificationsRuntime() {
  const token = useAuth((s) => s.token);
  const at = useSearchPoint();
  const qc = useQueryClient();
  const inbox = useInbox(!!token);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!token) return;
    registerDevice(at);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        registerDevice(at);
        qc.invalidateQueries({ queryKey: ['notifications'] });
      }
    });
    return () => sub.remove();
  }, [token, at.lat, at.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const items = inbox.data?.items;
    if (!items) return;
    if (seen.current === null) {
      seen.current = new Set(items.map((n) => n.id)); // don't replay the backlog on start
      return;
    }
    for (const n of items) {
      if (seen.current.has(n.id)) continue;
      seen.current.add(n.id);
      if (n.read_at || (pushToken && remotePushPossible)) continue; // the server pushed it
      Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body ?? '', data: { ...n.data, notification_id: n.id } },
        trigger: null,
      }).catch(() => {});
      qc.invalidateQueries({ queryKey: ['agent-actions'] });
      qc.invalidateQueries({ queryKey: ['shows'] });
    }
  }, [inbox.data, qc]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const data = r.notification.request.content.data as AppNotification['data'];
      openNotification({ data });
      const id = data?.notification_id;
      if (typeof id === 'string') apiPost('/notifications/read', { ids: [id] }).catch(() => {});
    });
    return () => sub.remove();
  }, []);
}
