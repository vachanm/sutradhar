import { useRef, useState } from 'react';

import { MAX_RECORDING_MS, uploadVoice, useVoiceRecorder } from '@/lib/voice';

export type VoiceInputState = 'idle' | 'listening' | 'thinking';

/** Tap to speak, tap to stop → upload to `path` → onResult. Used by voice-filled forms. */
export function useVoiceInput<T>(
  path: string,
  onResult: (res: T) => void,
  onError: (e: unknown) => void,
) {
  const rec = useVoiceRecorder();
  const [state, setState] = useState<VoiceInputState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fieldsRef = useRef<Record<string, string>>({});

  const finish = async () => {
    if (timer.current) clearTimeout(timer.current);
    const uri = await rec.stop();
    if (!uri) {
      setState('idle');
      return;
    }
    setState('thinking');
    try {
      onResult(await uploadVoice<T>(path, uri, fieldsRef.current));
    } catch (e) {
      onError(e);
    } finally {
      setState('idle');
    }
  };

  const toggle = async (fields: Record<string, string> = {}) => {
    if (state === 'listening') return finish();
    if (state !== 'idle') return;
    try {
      fieldsRef.current = fields;
      await rec.start();
      setState('listening');
      timer.current = setTimeout(finish, MAX_RECORDING_MS);
    } catch (e) {
      onError(e);
    }
  };

  return { state, toggle };
}
