import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

import type { MicState } from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { ApiError, apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import type { AgentTurn } from '@/lib/types';
import {
  MAX_RECORDING_MS,
  playUrl,
  stopPlayback,
  uploadVoice,
  useVoiceRecorder,
} from '@/lib/voice';

/** One conversation shared by every screen, so the agent keeps listening as you move around. */
type AgentConversation = {
  sessionId?: string;
  /** The agent's latest spoken reply and what it heard, for docked panels. */
  last?: { heard?: string; reply: string; audio: string | null };
  set: (p: Partial<Omit<AgentConversation, 'set'>>) => void;
};

export const useAgentConversation = create<AgentConversation>((set) => ({
  set: (p) => set(p),
}));

/**
 * Tap the mic, speak, hear the reply: the voice turn state machine used by the Talk screen
 * and the agent dock on other screens.
 */
export function useAgentVoice(onResult?: (res: AgentTurn, typed?: string) => void) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const rec = useVoiceRecorder();
  const conv = useAgentConversation();
  const [state, setState] = useState<MicState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const handle = (res: AgentTurn, typed?: string) => {
    useAgentConversation.getState().set({
      sessionId: res.session_id,
      last: {
        heard: res.transcript?.original ?? typed,
        reply: res.reply.text,
        audio: res.reply.audio_url,
      },
    });
    setPendingUri(null);
    setError(null);
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['my-shows'] });
    qc.invalidateQueries({ queryKey: ['managed-show'] });
    qc.invalidateQueries({ queryKey: ['agent-actions'] });
    qc.invalidateQueries({ queryKey: ['shows'] });
    if (res.cards.some((c) => c.type === 'approval' && c.action.status === 'executed')) {
      haptic.confirm();
    }
    if (res.reply.audio_url) {
      setState('speaking');
      playUrl(res.reply.audio_url, () => setState('idle'));
    } else setState('idle');
    onResult?.(res, typed);
  };

  const fail = (e: unknown, uri?: string) => {
    setState('idle');
    haptic.error();
    if (e instanceof ApiError && e.code === 'network' && uri) {
      setPendingUri(uri);
      setError(t('offline.willSend'));
    } else if (e instanceof ApiError && e.code === 'mic_denied') {
      setError(t('agent.micDenied'));
    } else setError(friendlyError(e, t));
  };

  const send = async (uri: string) => {
    setState('thinking');
    try {
      handle(
        await uploadVoice<AgentTurn>('/agent/voice', uri, {
          language: currentLanguage(),
          session_id: useAgentConversation.getState().sessionId ?? '',
        }),
      );
    } catch (e) {
      fail(e, uri);
    }
  };

  const stopAndSend = async () => {
    if (timer.current) clearTimeout(timer.current);
    const uri = await rec.stop();
    if (uri) await send(uri);
    else setState('idle');
  };

  const startListening = async () => {
    try {
      await rec.start();
      setError(null);
      haptic.press();
      setState('listening');
      timer.current = setTimeout(stopAndSend, MAX_RECORDING_MS);
    } catch (e) {
      fail(e);
    }
  };

  const onMic = () => {
    if (state === 'idle') startListening();
    else if (state === 'listening') stopAndSend();
    else if (state === 'speaking') {
      stopPlayback();
      startListening();
    }
  };

  const sendText = async (text: string) => {
    setError(null);
    setState('thinking');
    try {
      handle(
        await apiPost<AgentTurn>('/agent/turn', {
          text,
          language: currentLanguage(),
          session_id: useAgentConversation.getState().sessionId,
        }),
        text,
      );
    } catch (e) {
      fail(e);
    }
  };

  /** Show 'speaking' while replaying a reply. */
  const replay = (url: string) => {
    setState('speaking');
    playUrl(url, () => setState('idle'));
  };

  return {
    state,
    error,
    pendingUri,
    onMic,
    startListening,
    sendText,
    replay,
    retry: () => pendingUri && send(pendingUri),
    sessionId: conv.sessionId,
    last: conv.last,
  };
}
