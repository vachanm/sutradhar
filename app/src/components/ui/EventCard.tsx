import { Image, type ImageSource } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtFormIcon, BrassShield } from '@/components/motifs';
import { PressableScale } from '@/components/motion';
import { formatINR } from '@/lib/format';
import { colors, radius, shadow, spacing } from '@/lib/theme';

import { ArtFormPlaceholder } from './ArtFormPlaceholder';
import { Badge } from './Badge';
import { Icon } from './Icon';
import { Scrim } from './Scrim';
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
  /**
   * large = feature card (photo with title over it), poster = tall carousel card,
   * compact = list row (thumbnail + details).
   */
  variant?: 'large' | 'poster' | 'compact';
};

export function EventCard(p: EventCardProps) {
  const { t } = useTranslation();
  const scarce = p.seatsLeft > 0 && p.seatsLeft / p.seatsTotal <= 0.25;
  const soldOut = p.seatsLeft <= 0;
  const seatsText = soldOut
    ? t('detail.soldOut')
    : scarce
      ? t('show.onlyLeft', { count: p.seatsLeft })
      : t('show.seatsLeft', { count: p.seatsLeft });
  const place =
    p.distanceKm != null ? `${p.venue} · ${t('show.km', { km: p.distanceKm })}` : p.venue;
  const a11y = `${p.title}, ${p.troupe}, ${p.when}, ${place}, ${formatINR(p.dealPrice ?? p.price)}, ${seatsText}`;

  const media = (style: object) =>
    p.image ? (
      <Image source={p.image} style={style} contentFit="cover" transition={200} />
    ) : (
      <ArtFormPlaceholder artForm={p.artForm} iconSlug={p.artFormIcon} style={style} />
    );

  const price = (big?: boolean) => (
    <View style={styles.priceRow}>
      <Text variant={big ? 'title' : 'bodyStrong'}>{formatINR(p.dealPrice ?? p.price)}</Text>
      {p.dealPrice != null && (
        <Text variant="caption" color="muted" style={styles.strike}>
          {formatINR(p.price)}
        </Text>
      )}
    </View>
  );

  if (p.variant === 'poster') {
    return (
      <PressableScale onPress={p.onPress} accessibilityRole="button" accessibilityLabel={a11y}>
        <View style={styles.posterMedia}>
          {media(styles.fill)}
          <Scrim from={0} to={0.75} style={{ top: '55%' }} />
          {p.dealPrice != null && <Badge kind="deal" style={styles.cornerBadge} />}
          <View style={styles.posterWhen}>
            <Text variant="label" weight="bold" color="white" numberOfLines={1}>
              {p.when}
            </Text>
          </View>
        </View>
        <View style={styles.posterBody}>
          <Text variant="title" numberOfLines={2}>
            {p.title}
          </Text>
          <Text variant="caption" color="muted" numberOfLines={1}>
            {p.venue}
          </Text>
          {price()}
        </View>
      </PressableScale>
    );
  }

  if (p.variant === 'compact') {
    return (
      <PressableScale
        onPress={p.onPress}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        scaleTo={0.98}
        style={styles.row}>
        <View style={styles.thumb}>
          {media(styles.fill)}
          {p.dealPrice != null && (
            <View style={styles.thumbDeal}>
              <Icon name="lightning-bolt" size={12} color="white" />
            </View>
          )}
        </View>
        <View style={styles.rowBody}>
          <Text variant="eyebrow" color="vermilion" numberOfLines={1}>
            {p.artFormLabel}
          </Text>
          <Text variant="title" numberOfLines={2}>
            {p.title}
          </Text>
          <Text variant="caption" color="body" numberOfLines={1}>
            {p.when}
          </Text>
          <View style={styles.rowFoot}>
            {price()}
            <Text
              variant="caption"
              weight={scarce ? 'bold' : undefined}
              color={scarce || soldOut ? 'vermilion' : 'muted'}
              numberOfLines={1}>
              {seatsText}
            </Text>
          </View>
        </View>
      </PressableScale>
    );
  }

  // large: editorial feature card
  return (
    <PressableScale
      onPress={p.onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      scaleTo={0.98}>
      <View style={styles.featureMedia}>
        {media(styles.fill)}
        <Scrim from={0.05} to={0.85} />
        <View style={styles.featureTop}>
          <View style={styles.glassPill}>
            <ArtFormIcon slug={p.artFormIcon ?? p.artForm} size={14} color={colors.white} />
            <Text variant="label" weight="bold" color="white" numberOfLines={1}>
              {p.artFormLabel}
            </Text>
          </View>
          {p.dealPrice != null && <Badge kind="deal" />}
        </View>
        <View style={styles.featureBottom}>
          <Text variant="label" weight="bold" color="turmeric" numberOfLines={1}>
            {p.when}
          </Text>
          <Text variant="h1" color="white" numberOfLines={2}>
            {p.title}
          </Text>
          <View style={styles.inline}>
            {p.verified && <BrassShield size={15} />}
            <Text
              variant="caption"
              color="white"
              numberOfLines={1}
              style={{ opacity: 0.9, flexShrink: 1 }}>
              {p.troupe}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.featureFoot}>
        <View style={[styles.inline, { flex: 1 }]}>
          <Icon name="map-marker-outline" size={16} color="muted" />
          <Text variant="caption" color="body" numberOfLines={1} style={{ flexShrink: 1 }}>
            {place}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {price(true)}
          <Text
            variant="caption"
            weight={scarce ? 'bold' : undefined}
            color={scarce || soldOut ? 'vermilion' : 'muted'}>
            {seatsText}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%', backgroundColor: colors.sand },
  // feature
  featureMedia: {
    aspectRatio: 4 / 3,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  featureTop: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  glassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(20,12,8,0.5)',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  featureBottom: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    gap: 2,
  },
  featureFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingHorizontal: 2,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  strike: { textDecorationLine: 'line-through' },
  // poster
  posterMedia: {
    aspectRatio: 3 / 4,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  posterWhen: { position: 'absolute', left: spacing.sm + 2, right: spacing.sm, bottom: spacing.sm },
  cornerBadge: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  posterBody: { paddingTop: spacing.sm, gap: 2 },
  // row
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.sm + 2,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    ...shadow.card,
  },
  thumb: {
    width: 92,
    height: 116,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  thumbDeal: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 3, justifyContent: 'center' },
  rowFoot: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 4,
  },
});
