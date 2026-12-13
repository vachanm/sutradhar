import {
  AudioQuality,
  createAudioPlayer,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type AudioPlayer,
  type RecordingOptions,
} from 'expo-audio';
import { useCallback, useEffect, useState } from 'react';

import { currentLanguage } from '@/i18n';
import type { LanguageCode } from '@/lib/languages';

import { ApiError, apiPost, apiUpload } from './api';
import { config } from './config';

/** Small mono AAC: speech only, tiny uploads on slow networks (~4 KB/s). */
export const VOICE_RECORDING: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};

export const MAX_RECORDING_MS = 25_000;

// --- playback (one voice at a time) ---------------------------------------------------

let current: AudioPlayer | null = null;
let currentEnd: (() => void) | null = null;

export function stopPlayback() {
  if (current) {
    try {
      current.pause();
      current.remove();
    } catch {
      // already released
    }
  }
  current = null;
  const end = currentEnd;
  currentEnd = null;
  end?.();
}

export function absoluteUrl(url: string) {
  return url.startsWith('http') ? url : `${config.apiUrl}${url}`;
}

/** Play a reply; onEnd fires when it finishes or is stopped. */
export function playUrl(url: string, onEnd?: () => void) {
  stopPlayback();
  const player = createAudioPlayer({ uri: absoluteUrl(url) });
  current = player;
  currentEnd = onEnd ?? null;
  player.addListener('playbackStatusUpdate', (s) => {
    if (s.didJustFinish && current === player) stopPlayback();
  });
  player.play();
}

// --- recording -------------------------------------------------------------------------

/** Tap-to-start / tap-to-stop recorder. stop() returns the local file URI. */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(VOICE_RECORDING);
  const [recording, setRecording] = useState(false);

  const start = useCallback(async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) throw new ApiError('mic_denied', 'Microphone permission denied');
    stopPlayback();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  }, [recorder]);

  const stop = useCallback(async (): Promise<string | null> => {
    if (!recorder.isRecording) {
      setRecording(false);
      return null;
    }
    await recorder.stop();
    setRecording(false);
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    return recorder.uri;
  }, [recorder]);

  return { start, stop, recording };
}

export function uploadVoice<T>(path: string, uri: string, fields: Record<string, string> = {}) {
  return apiUpload<T>(path, { uri, name: 'speech.m4a', type: 'audio/m4a' }, fields, 90_000);
}

// --- read-aloud ------------------------------------------------------------------------

const ttsCache = new Map<string, string>();

export type SpeakState = 'idle' | 'loading' | 'playing';

/** Speak any text in the app language (server caches the audio). */
export function useSpeaker() {
  const [state, setState] = useState<SpeakState>('idle');
  useEffect(() => () => stopPlayback(), []);

  const speak = useCallback(async (text: string, language = currentLanguage()) => {
    const key = `${language}|${text}`;
    try {
      setState('loading');
      let url = ttsCache.get(key);
      if (!url) {
        url = (await apiPost<{ url: string }>('/voice/tts', { text, language })).url;
        ttsCache.set(key, url);
      }
      setState('playing');
      playUrl(url, () => setState('idle'));
    } catch {
      setState('idle');
    }
  }, []);

  const toggle = useCallback(
    (text: string, language?: LanguageCode) => {
      if (state !== 'idle') {
        stopPlayback();
        setState('idle');
      } else speak(text, language);
    },
    [speak, state],
  );

  return { state, speak, toggle };
}
