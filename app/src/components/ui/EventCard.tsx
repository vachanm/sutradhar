import { Image, type ImageSource } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtFormIcon, BrassShield } from '@/components/motifs';
import { formatINR } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';

import { ArtFormPlaceholder } from './ArtFormPlaceholder';
import { Badge } from './Badge';
import { Card } from './Card';
import { Icon } from './Icon';
import { Text } from './Text';

export type EventCardProps = {
  title: string;
  troupe: string;
  artForm: string;
  artFormLabel: string;
  /** Our photo; omit to show the illustrated art-form placeholder. */
  image?: ImageSource | number;
  artFormIcon?: string;
  when: string;
  venue: string;
  distanceKm?: number;
  price: number;
  dealPrice?: number;
  seatsLeft: number;
  seatsTotal: number;
  verified?: boolean;
  onPress?: () => void;
  variant?: 'large' | 'compact';
};

export function EventCard(p: EventCardProps) {
  const { t } = useTranslation();
  const scarce = p.seatsLeft > 0 && p.seatsLeft / p.seatsTotal <= 0.25;
  const seatsText = scarce
    ? t('show.onlyLeft', { count: p.seatsLeft })
    : t('show.seatsLeft', { count: p.seatsLeft });
  const place =
    p.distanceKm != null ? `${p.venue} · ${t('show.km', { km: p.distanceKm })}` : p.venue;
  const a11y = `${p.title}, ${p.troupe}, ${p.when}, ${place}, ${formatINR(p.dealPrice ?? p.price)}, ${seatsText}`;

  const price = (
    <View style={styles.priceRow}>
      <Text variant="h2" style={styles.price}>
        {formatINR(p.dealPrice ?? p.price)}
      </Text>
      {p.dealPrice != null && (
        <Text variant="caption" color="muted" style={styles.strike}>
          {formatINR(p.price)}
        </Text>
      )}
    </View>
  );
  const seats = (
    <View style={styles.seats}>
      <Icon name="seat-outline" size={16} color={scarce ? 'vermilion' : 'body'} />
      <Text variant="label" color={scarce ? 'vermilion' : 'body'}>
        {seatsText}
      </Text>
    </View>
  );

  if (p.variant === 'compact') {
    return (
      <Card onPress={p.onPress} padded={false} accessibilityLabel={a11y}>
        <View style={styles.compact}>
          {p.image ? (
            <Image source={p.image} style={styles.thumb} contentFit="cover" transition={200} />
          ) : (
            <ArtFormPlaceholder artForm={p.artForm} iconSlug={p.artFormIcon} style={styles.thumb} />
          )}
          <View style={styles.compactBody}>
            <Text variant="title" numberOfLines={2}>
              {p.title}
            </Text>
            <Text variant="caption" color="body" numberOfLines={1}>
              {p.when}
            </Text>
            <View style={styles.footer}>
              {price}
              {seats}
            </View>
          </View>
        </View>
      </Card>
    );
  }

  return (
    <Card onPress={p.onPress} padded={false} accessibilityLabel={a11y}>
      <View>
        {p.image ? (
          <Image source={p.image} style={styles.hero} contentFit="cover" transition={200} />
        ) : (
          <ArtFormPlaceholder artForm={p.artForm} iconSlug={p.artFormIcon} style={styles.hero} />
        )}
        <View style={styles.artPill}>
          <ArtFormIcon slug={p.artFormIcon ?? p.artForm} size={16} color={colors.paper} />
          <Text variant="label" color="paper" numberOfLines={1}>
            {p.artFormLabel}
          </Text>
        </View>
        {p.dealPrice != null && <Badge kind="deal" style={styles.dealBadge} />}
      </View>
      <View style={styles.body}>
        <Text variant="h2" numberOfLines={2}>
          {p.title}
        </Text>
        <View style={styles.troupe}>
          {p.verified && <BrassShield size={18} />}
          <Text variant="caption" color="body" numberOfLines={1} style={{ flexShrink: 1 }}>
            {p.troupe}
          </Text>
        </View>
        <View style={styles.meta}>
          <Icon name="clock-outline" size={17} color="vermilion" />
          <Text variant="label" numberOfLines={1}>
            {p.when}
          </Text>
        </View>
        <View style={styles.meta}>
          <Icon name="map-marker-outline" size={17} color="vermilion" />
          <Text variant="label" color="body" numberOfLines={1} style={{ flexShrink: 1 }}>
            {place}
          </Text>
        </View>
        <View style={[styles.footer, styles.footerLarge]}>
          {price}
          {seats}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.sand },
  artPill: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(31,22,18,0.78)',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dealBadge: { position: 'absolute', right: spacing.sm, top: spacing.sm },
  body: { padding: spacing.md, gap: 6 },
  troupe: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  footerLarge: {
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  price: { fontSize: 22 },
  strike: { textDecorationLine: 'line-through' },
  seats: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  compact: { flexDirection: 'row' },
  thumb: { width: 104, alignSelf: 'stretch', minHeight: 104, backgroundColor: colors.sand },
  compactBody: { flex: 1, padding: spacing.sm + 4, gap: 4 },
});
