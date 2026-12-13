import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { ArtFormIcon } from '@/components/motifs';
import { FadeInRise, PressableScale } from '@/components/motion';
import { Badge, EmptyState, Icon, Segmented, Skeleton, Text } from '@/components/ui';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { formatEventWhen } from '@/features/private/format';
import { statusOf } from '@/features/private/status';
import { apiGet } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { colors, radius, shadow, spacing } from '@/lib/theme';
import type { InboxItem } from '@/lib/types';

type Box = 'new' | 'active' | 'past';

/** Private booking requests and contracts (CLAUDE.md §5.2). */
export default function Inbox() {
  const { t } = useTranslation();
  const [box, setBox] = useState<Box>('new');
  const list = useQuery({
    queryKey: ['inbox', box],
    queryFn: () => apiGet<InboxItem[]>(`/artist/requests?box=${box}`),
  });
  const items = list.data ?? [];
  const readAloud =
    box === 'new'
      ? t('read.inbox', { count: items.length })
      : t('read.inboxActive', { count: items.length });

  return (
    <ArtistScreen title={t('inbox.title')} readAloud={readAloud}>
      <View style={styles.tabs}>
        <Segmented
          value={box}
          onChange={setBox}
          options={[
            { value: 'new', label: t('inbox.tabNew') },
            { value: 'active', label: t('inbox.tabActive') },
            { value: 'past', label: t('inbox.tabPast') },
          ]}
        />
      </View>
      {list.isLoading ? (
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton height={150} />
          <Skeleton height={150} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching}
              onRefresh={() => {
                list.refetch();
              }}
              colors={[colors.vermilion]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="email-open-outline"
              title={t(box === 'new' ? 'inbox.emptyNew' : 'inbox.empty')}
              body={t('inbox.emptyBody')}
            />
          }
          renderItem={({ item: r, index }) => {
            const st = statusOf(r);
            return (
              <FadeInRise index={Math.min(index, 6)}>
                <PressableScale
                  onPress={() => router.push(`/inbox/${r.id}`)}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.organisation ?? r.event_type}, ${r.event_date}`}
                  style={styles.card}>
                  <View style={styles.top}>
                    <View style={styles.disc}>
                      <ArtFormIcon
                        slug={r.art_form_icon ?? 'theatre'}
                        size={24}
                        color={colors.ink}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="title" numberOfLines={1}>
                        {r.organisation ?? r.event_type}
                      </Text>
                      <Text variant="caption" color="body" numberOfLines={1}>
                        {[r.event_type, r.art_form_name].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Badge kind={st.kind} label={t(st.key)} />
                  </View>
                  <View style={styles.facts}>
                    <Fact
                      icon="calendar-month-outline"
                      text={formatEventWhen(r.event_date, r.start_time, t)}
                    />
                    {r.audience_size ? (
                      <Fact
                        icon="account-group-outline"
                        text={t('request.people', { count: r.audience_size })}
                      />
                    ) : null}
                    {r.location_text ? (
                      <Fact icon="map-marker-outline" text={r.location_text} />
                    ) : null}
                  </View>
                  <View style={styles.money}>
                    <Text variant="caption" color="muted">
                      {r.fee ? t('contract.fee') : t('request.budget')}
                    </Text>
                    <Text variant="h1">{formatINR(r.fee ?? r.budget ?? 0)}</Text>
                    {r.amount_due > 0 && (
                      <Text variant="label" weight="bold" color="vermilion">
                        {t('inbox.due', { amount: formatINR(r.amount_due) })}
                      </Text>
                    )}
                  </View>
                </PressableScale>
              </FadeInRise>
            );
          }}
        />
      )}
    </ArtistScreen>
  );
}

function Fact({ icon, text }: { icon: React.ComponentProps<typeof Icon>['name']; text: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={18} color="brass" />
      <Text variant="body" numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 },
  card: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    gap: spacing.sm + 4,
    ...shadow.card,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  disc: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: { gap: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  money: { borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: spacing.sm },
});
