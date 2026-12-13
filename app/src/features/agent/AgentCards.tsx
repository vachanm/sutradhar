import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Badge, Card, Icon, SeatsRing, Text } from '@/components/ui';
import { FairPriceCard } from '@/features/artist/FairPriceCard';
import { formatShowTime } from '@/lib/datetime';
import { formatINR } from '@/lib/format';
import { spacing } from '@/lib/theme';
import type { AgentCard } from '@/lib/types';

import { ApprovalCard } from './ApprovalCard';

/** Visual cards the agent attaches to a reply. */
export function AgentCardView({ card }: { card: AgentCard }) {
  const { t } = useTranslation();
  switch (card.type) {
    case 'approval':
      return <ApprovalCard action={card.action} />;
    case 'show': {
      const s = card.show;
      return (
        <Card onPress={() => router.push(`/manage/${s.id}`)} accessibilityLabel={s.title}>
          <View style={styles.row}>
            {s.status === 'draft' ? (
              <Icon name="file-document-edit-outline" size={40} color="brass" />
            ) : (
              <SeatsRing sold={s.seats_sold} total={s.seats_total} size={72} stroke={7} />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="title" numberOfLines={1}>
                {s.title}
              </Text>
              <Text variant="caption" color="body">
                {`${formatShowTime(s.starts_at, t)} · ${s.venue.name}`}
              </Text>
              <View style={styles.row}>
                <Badge
                  kind={s.status === 'draft' ? 'neutral' : 'success'}
                  label={s.status === 'draft' ? t('artist.draft') : t('manage.live')}
                />
                <Text variant="bodyStrong">{`${s.seats_total} · ${formatINR(s.effective_price)}`}</Text>
              </View>
            </View>
          </View>
        </Card>
      );
    }
    case 'earnings':
      return (
        <Card onPress={() => router.push('/earnings')}>
          <Text variant="eyebrow" color="vermilion">
            {t('earnings.yourShare')}
          </Text>
          <Text variant="number">{formatINR(card.totals.earned)}</Text>
          <Text variant="caption" color="body">
            {`${t('earnings.balance')}: ${formatINR(card.balance)}`}
          </Text>
        </Card>
      );
    case 'request': {
      const r = card.request;
      return (
        <Card
          onPress={() => router.push(`/inbox/${r.id}`)}
          accessibilityLabel={r.organisation ?? r.event_type}>
          <View style={styles.row}>
            <Icon name="email-outline" size={32} color="brass" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="title" numberOfLines={1}>
                {r.organisation ?? r.event_type}
              </Text>
              <Text variant="caption" color="body" numberOfLines={1}>
                {`${r.event_type} · ${r.event_date}`}
              </Text>
            </View>
            <Text variant="title">{formatINR(r.fee ?? r.budget ?? 0)}</Text>
          </View>
        </Card>
      );
    }
    case 'price':
      return <FairPriceCard suggestion={card.suggestion} onPick={() => {}} />;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
