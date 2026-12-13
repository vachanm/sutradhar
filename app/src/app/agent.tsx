import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import { Button, Card, Icon, IconButton, MicButton, Text } from '@/components/ui';
import { AgentCardView } from '@/features/agent/AgentCards';
import { useAgentConversation, useAgentVoice } from '@/features/agent/useAgentVoice';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { apiGet } from '@/lib/api';
import { colors, radius, spacing } from '@/lib/theme';
import type { AgentCard, AgentTurn } from '@/lib/types';
import { stopPlayback } from '@/lib/voice';

type Msg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  english?: string;
  cards?: AgentCard[];
  audio?: string | null;
};

type SessionResp = {
  session_id: string | null;
  messages: { role: 'user' | 'assistant'; text: string; cards: AgentCard[]; at: string }[];
};

let seq = 0;
const nextId = () => `m${seq++}`;

/** Talk to Sutradhar (CLAUDE.md §5.3): tap, speak, see what it heard, hear the reply. */
export default function AgentScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { listen } = useLocalSearchParams<{ listen?: string }>();
  const [turns, setTurns] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const listRef = useRef<ComponentRef<typeof FlatList<Msg>>>(null);
  const autoStarted = useRef(false);

  const history = useQuery({
    queryKey: ['agent-session'],
    queryFn: () => apiGet<SessionResp>('/agent/session'),
    staleTime: Infinity,
  });
  const earlier = useMemo<Msg[]>(
    () =>
      (history.data?.messages ?? []).map((m) => ({
        id: nextId(),
        role: m.role,
        text: m.text,
        cards: m.cards,
      })),
    [history.data],
  );
  const msgs = [...earlier, ...turns];

  const onResult = (res: AgentTurn, typed?: string) => {
    setTurns((ts) => [
      ...ts,
      {
        id: nextId(),
        role: 'user',
        text: res.transcript?.original ?? typed ?? '',
        english: res.transcript?.english,
      },
      {
        id: nextId(),
        role: 'assistant',
        text: res.reply.text,
        cards: res.cards,
        audio: res.reply.audio_url,
      },
    ]);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    // A new draft waiting for a yes: open its full details; the agent keeps listening there.
    const waiting = res.cards.find(
      (c) => c.type === 'approval' && c.action.status === 'waiting' && c.action.show_id,
    );
    if (waiting?.type === 'approval') {
      setTimeout(() => router.push(`/manage/${waiting.action.show_id}?agent=1`), 600);
    }
  };

  const voice = useAgentVoice(onResult);
  const { state, error, pendingUri } = voice;

  // Continue the conversation from the last 30 minutes, if there is one.
  const historySession = history.data?.session_id;
  useEffect(() => {
    const conv = useAgentConversation.getState();
    if (historySession && !conv.sessionId) conv.set({ sessionId: historySession });
  }, [historySession]);

  const sendText = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    voice.sendText(text);
  };

  // Opened from a mic button: start listening straight away.
  useEffect(() => {
    if (listen && !autoStarted.current) {
      autoStarted.current = true;
      voice.startListening();
    }
    return () => stopPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ArtistScreen title={t('agent.talk')} mic={false}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={msgs}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <Card tone="sand" raised={false}>
              <View style={styles.row}>
                <Icon name="lightbulb-on-outline" size={24} color="brass" />
                <Text variant="body" color="body" style={{ flex: 1 }}>
                  {t('agent.hint')}
                </Text>
              </View>
            </Card>
          }
          renderItem={({ item: m }) => (
            <FadeInRise>
              {m.role === 'user' ? (
                <View style={styles.userBubble}>
                  <Text variant="caption" color="muted">
                    {t('agent.heard')}
                  </Text>
                  <Text variant="body">{m.text}</Text>
                  {m.english && m.english !== m.text ? (
                    <Text variant="caption" color="muted">
                      {m.english}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <View style={{ gap: spacing.sm }}>
                  <View style={styles.botBubble}>
                    <Text variant="body" color="paper" style={{ flex: 1 }}>
                      {m.text}
                    </Text>
                    {m.audio ? (
                      <IconButton
                        icon="volume-high"
                        variant="onDark"
                        size={44}
                        accessibilityLabel={t('agent.readAloud')}
                        onPress={() => voice.replay(m.audio!)}
                      />
                    ) : null}
                  </View>
                  {(m.cards ?? []).map((c, i) => (
                    <AgentCardView key={`${m.id}-${i}`} card={c} />
                  ))}
                </View>
              )}
            </FadeInRise>
          )}
        />

        <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.md }]}>
          {error && (
            <View style={styles.error} accessibilityRole="alert">
              <Icon name={pendingUri ? 'wifi-off' : 'alert-circle'} size={20} color="error" />
              <Text variant="body" color="error" style={{ flex: 1 }}>
                {error}
              </Text>
              {pendingUri && (
                <Button
                  label={t('common.retry')}
                  icon="refresh"
                  variant="ghost"
                  onPress={voice.retry}
                />
              )}
            </View>
          )}
          {typing ? (
            <View style={styles.typeRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={t('agent.typeHere')}
                placeholderTextColor={colors.muted}
                style={styles.input}
                onSubmitEditing={sendText}
                returnKeyType="send"
                autoFocus
                accessibilityLabel={t('agent.typeHere')}
              />
              <IconButton
                icon="send"
                variant="primary"
                accessibilityLabel={t('agent.send')}
                onPress={sendText}
              />
              <IconButton
                icon="microphone"
                accessibilityLabel={t('agent.talk')}
                onPress={() => setTyping(false)}
              />
            </View>
          ) : (
            <>
              <MicButton state={state} onPress={voice.onMic} />
              <Button
                label={t('agent.typeInstead')}
                icon="keyboard-outline"
                variant="ghost"
                onPress={() => setTyping(true)}
                style={{ alignSelf: 'center' }}
              />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </ArtistScreen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.lg,
    borderBottomRightRadius: 4,
    padding: spacing.md,
    gap: 2,
  },
  botBubble: {
    alignSelf: 'flex-start',
    maxWidth: '92%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    borderBottomLeftRadius: 4,
    padding: spacing.md,
  },
  panel: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: spacing.xs,
    alignItems: 'stretch',
  },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing.md,
    fontSize: 17,
    color: colors.ink,
    fontFamily: 'DMSans_400Regular',
  },
});
