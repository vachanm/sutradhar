import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, IconButton, MicButton, Text, useToast } from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { apiGet, apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing } from '@/lib/theme';
import type { AgentTurn, PendingAction } from '@/lib/types';

import { useAgentVoice } from './useAgentVoice';

/**
 * Sutradhar docked at the bottom of a screen: the waiting approval for this show with big
 * Yes / No, the agent's last reply, and the mic, so the artist can say "haan" right here.
 */
export function AgentDock({
  showId,
  onClose,
  onExecuted,
}: {
  showId: string;
  onClose: () => void;
  onExecuted?: (a: PendingAction) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const actions = useQuery({
    queryKey: ['agent-actions', currentLanguage()],
    queryFn: () => apiGet<PendingAction[]>(`/agent/actions?language=${currentLanguage()}`),
    refetchInterval: 10_000,
  });
  const waiting = (actions.data ?? []).find((a) => a.show_id === showId);

  const onResult = (res: AgentTurn) => {
    const done = res.cards.find((c) => c.type === 'approval' && c.action.status === 'executed');
    if (done?.type === 'approval') onExecuted?.(done.action);
  };
  const voice = useAgentVoice(onResult);

  const decide = async (approve: boolean) => {
    if (!waiting) return;
    setBusy(true);
    try {
      const out = await apiPost<PendingAction>(`/agent/actions/${waiting.id}/decide`, {
        approve,
        language: currentLanguage(),
      });
      if (out.status === 'executed') {
        haptic.confirm();
        onExecuted?.(out);
      } else if (out.status === 'failed') {
        toast.show({ message: t('errors.generic'), icon: 'alert' });
      }
      qc.invalidateQueries();
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const last = voice.last;
  return (
    <View style={[styles.dock, { paddingBottom: insets.bottom + spacing.md }]}>
      <View style={styles.head}>
        <Icon name="account-voice" size={22} color="turmeric" />
        <Text variant="bodyStrong" color="paper" style={{ flex: 1 }}>
          {t('agent.talk')}
        </Text>
        <IconButton
          icon="close"
          variant="onDark"
          size={44}
          accessibilityLabel={t('common.close')}
          onPress={onClose}
        />
      </View>

      {last?.heard ? (
        <Text variant="caption" color="onDark" numberOfLines={2}>
          {`${t('agent.heard')}: ${last.heard}`}
        </Text>
      ) : null}
      {last?.reply ? (
        <View style={styles.replyRow}>
          <Text variant="body" color="paper" style={{ flex: 1 }} numberOfLines={4}>
            {last.reply}
          </Text>
          {last.audio ? (
            <IconButton
              icon="volume-high"
              variant="onDark"
              size={44}
              accessibilityLabel={t('agent.readAloud')}
              onPress={() => voice.replay(last.audio!)}
            />
          ) : null}
        </View>
      ) : null}

      {voice.error ? (
        <View style={styles.replyRow} accessibilityRole="alert">
          <Icon name={voice.pendingUri ? 'wifi-off' : 'alert-circle'} size={20} color="turmeric" />
          <Text variant="body" color="turmeric" style={{ flex: 1 }}>
            {voice.error}
          </Text>
          {voice.pendingUri ? (
            <Button
              label={t('common.retry')}
              icon="refresh"
              variant="ghost"
              onPress={voice.retry}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.controls}>
        <MicButton state={voice.state} onPress={voice.onMic} size={76} showLabel={false} />
        {waiting ? (
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text variant="caption" color="onDark">
              {t('agent.sayYes')}
            </Text>
            <View style={styles.yesNo}>
              <Button
                label={t('common.yes')}
                icon="check"
                size="lg"
                loading={busy}
                onPress={() => decide(true)}
                style={{ flex: 1 }}
              />
              <Button
                label={t('common.no')}
                icon="close"
                size="lg"
                variant="secondary"
                disabled={busy}
                onPress={() => decide(false)}
                style={{ flex: 1, backgroundColor: colors.card }}
              />
            </View>
          </View>
        ) : (
          <Text variant="body" color="onDark" style={{ flex: 1 }}>
            {t('agent.tapToSpeak')}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    backgroundColor: colors.ink,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  yesNo: { flexDirection: 'row', gap: spacing.sm },
});
