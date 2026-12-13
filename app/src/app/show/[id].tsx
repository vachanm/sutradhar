import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrassShield } from '@/components/motifs';
import { FadeInRise } from '@/components/motion';
import {
  ArtFormPlaceholder,
  Badge,
  Button,
  EmptyState,
  Icon,
  IconButton,
  MapMarker,
  OpenSplitBar,
  Scrim,
  Skeleton,
  Text,
  type IconName,
} from '@/components/ui';
import { MAP_STYLE } from '@/features/customer/mapStyle';
import { ReportSheet } from '@/features/customer/ReportSheet';
import { apiGet } from '@/lib/api';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGES } from '@/lib/languages';
import { openDirections } from '@/lib/links';
import { useSearchPoint } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { useSaved, useShow, useStory } from '@/lib/queries';
import { colors, radius, shadow, spacing } from '@/lib/theme';
import type { Review } from '@/lib/types';

export default function ShowDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const at = useSearchPoint();
  const show = useShow(id, at);
  const s = show.data;
  const story = useStory(s?.art_form);
  const { ids: savedIds, toggle } = useSaved();
  const saved = !!s && savedIds.has(s.id);
  const [reportOpen, setReportOpen] = useState(false);
  const reviews = useQuery({
    queryKey: ['reviews', s?.artist.id],
    queryFn: () =>
      apiGet<{ rating: number | null; count: number; items: Review[] }>(
        `/artists/${s!.artist.id}/reviews?limit=3`,
      ),
    enabled: !!s,
  });

  if (show.isLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <Skeleton height={260} radius={0} />
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton width="80%" height={28} />
          <Skeleton width="50%" />
          <Skeleton height={120} />
        </View>
      </SafeAreaView>
    );
  }
  if (!s) {
    return (
      <SafeAreaView style={[styles.safe, { justifyContent: 'center' }]}>
        <EmptyState
          title={friendlyError(show.error, t)}
          body=" "
          action={{ label: t('common.retry'), icon: 'refresh', onPress: () => show.refetch() }}
        />
      </SafeAreaView>
    );
  }

  const image = mediaSource(s.media[0]);
  const soldOut = s.seats_left === 0;
  const scarce = !soldOut && s.seats_left / s.seats_total <= 0.25;
  const artistShare = Math.round((s.effective_price * s.split.artist_percent) / 100);
  const villageShare = Math.round((s.effective_price * s.split.village_percent) / 100);

  const sold = s.seats_total - s.seats_left;
  return (
    <View style={styles.safe}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        showsVerticalScrollIndicator={false}>
        <View>
          {image ? (
            <Image source={image} style={styles.hero} contentFit="cover" transition={250} />
          ) : (
            <ArtFormPlaceholder
              artForm={s.art_form}
              iconSlug={s.art_form_icon}
              style={styles.hero}
            />
          )}
          <Scrim from={0.35} to={0} style={{ bottom: '60%' }} />
          <View style={[styles.heroBar, { top: insets.top + spacing.sm }]}>
            <IconButton
              icon="arrow-left"
              variant="glass"
              size={44}
              accessibilityLabel={t('common.back')}
              onPress={() => router.back()}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <IconButton
                icon="flag-outline"
                variant="glass"
                size={44}
                accessibilityLabel={t('report.title')}
                onPress={() => setReportOpen(true)}
              />
              <IconButton
                icon={saved ? 'heart' : 'heart-outline'}
                variant="glass"
                size={44}
                accessibilityLabel={saved ? t('detail.saved') : t('detail.save')}
                onPress={() => {
                  haptic.press();
                  toggle.mutate({ id: s.id, save: !saved });
                }}
              />
            </View>
          </View>
        </View>

        <View style={styles.sheet}>
          <FadeInRise>
            <View style={{ gap: spacing.sm }}>
              <View style={styles.pills}>
                <Pill icon="drama-masks" label={s.art_form_name} />
                <Pill icon="timer-outline" label={t('show.minutes', { count: s.duration_min })} />
                {s.family_friendly && (
                  <Pill icon="human-male-female-child" label={t('filters.family')} />
                )}
                {s.deal_active && <Badge kind="deal" />}
              </View>
              <Text variant="display">{s.title}</Text>
              <View style={styles.troupe}>
                <View style={styles.troupeAvatar}>
                  <Text variant="bodyStrong" color="white">
                    {s.artist.troupe_name.slice(0, 1)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.inline}>
                    <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {s.artist.troupe_name}
                    </Text>
                    {s.artist.verified && <BrassShield size={16} />}
                  </View>
                  {s.artist.rating != null ? (
                    <View style={styles.inline}>
                      <Icon name="star" size={15} color="turmeric" />
                      <Text variant="label" weight="bold">
                        {s.artist.rating.toFixed(1)}
                      </Text>
                      <Text variant="caption" color="muted">
                        {t('detail.reviews', { count: s.artist.reviews })}
                      </Text>
                    </View>
                  ) : (
                    s.artist.verified && (
                      <Text variant="caption" color="brassDark">
                        {t('badge.verified')}
                      </Text>
                    )
                  )}
                </View>
              </View>
            </View>
          </FadeInRise>

          <View style={styles.rule} />

          <View style={{ gap: spacing.md }}>
            <InfoRow icon="calendar-blank-outline" label={formatShowTime(s.starts_at, t)}>
              {t('show.minutes', { count: s.duration_min })}
            </InfoRow>
            <InfoRow
              icon="map-marker-outline"
              label={s.venue.name}
              action={{
                label: t('detail.directions'),
                onPress: () => openDirections(s.venue.lat, s.venue.lng),
              }}>
              {[s.venue.address, s.distance_km != null ? t('show.km', { km: s.distance_km }) : null]
                .filter(Boolean)
                .join(' · ')}
            </InfoRow>
            <View style={styles.infoRow}>
              <View style={styles.infoIcon}>
                <Icon name="seat-outline" size={20} color="ink" />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text variant="bodyStrong" color={soldOut || scarce ? 'vermilion' : 'ink'}>
                  {soldOut ? t('detail.soldOut') : t('detail.seatsLive', { count: s.seats_left })}
                </Text>
                <View style={styles.meter}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${Math.round((sold / Math.max(1, s.seats_total)) * 100)}%`,
                        backgroundColor: scarce || soldOut ? colors.vermilion : colors.turmeric,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          </View>

          {s.description && (
            <View style={styles.section}>
              <Text variant="h2">{t('detail.about')}</Text>
              <Text variant="body" color="body">
                {s.description}
              </Text>
            </View>
          )}

          {story.data && story.data.sections.length > 0 && (
            <View style={styles.section}>
              <Text variant="h2">{t('detail.whatYoullSee')}</Text>
              <View>
                {story.data.sections.map((sec, i) => (
                  <View key={sec.id} style={styles.storyRow}>
                    <View style={styles.storyRail}>
                      <View style={styles.storyNum}>
                        <Text variant="label" weight="bold" color="white">
                          {i + 1}
                        </Text>
                      </View>
                      {i < story.data.sections.length - 1 && <View style={styles.storyLine} />}
                    </View>
                    <View style={{ flex: 1, paddingBottom: spacing.md }}>
                      <Text variant="title">{sec.title}</Text>
                      <Text variant="caption" color="body" numberOfLines={2}>
                        {sec.text}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
              {s.story_languages.length > 0 && (
                <View style={styles.storyLangs}>
                  <Icon name="headphones" size={18} color="vermilion" />
                  <Text variant="label" color="body">
                    {t('detail.storyIn')}
                  </Text>
                  {s.story_languages.map((c) => (
                    <Badge
                      key={c}
                      kind="neutral"
                      label={LANGUAGES.find((l) => l.code === c)?.native ?? c}
                    />
                  ))}
                </View>
              )}
            </View>
          )}

          <Button
            label={t('story.listen')}
            icon="headphones"
            showIcon
            variant="outline"
            fullWidth
            onPress={() => router.push(`/story/${s.id}`)}
          />

          {(reviews.data?.items.length ?? 0) > 0 && (
            <View style={styles.section}>
              <View style={styles.inline}>
                <Text variant="h2" style={{ flex: 1 }}>
                  {t('after.reviews')}
                </Text>
                <Icon name="star" size={18} color="turmeric" />
                <Text variant="bodyStrong">{reviews.data?.rating?.toFixed(1)}</Text>
                <Text variant="caption" color="muted">{`(${reviews.data?.count})`}</Text>
              </View>
              {reviews.data?.items.map((rv, i) => (
                <View key={i} style={styles.review}>
                  <View style={styles.inline}>
                    <Text variant="bodyStrong" style={{ flex: 1 }}>
                      {rv.name}
                    </Text>
                    <Text variant="label" color="brassDark">
                      {'★'.repeat(rv.rating)}
                    </Text>
                  </View>
                  {rv.text ? (
                    <Text variant="body" color="body">
                      {rv.text}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}

          <View style={styles.section}>
            <Text variant="h2">{t('detail.venue')}</Text>
            <View style={styles.mapCard}>
              <View style={styles.mapBox}>
                <MapView
                  provider={PROVIDER_GOOGLE}
                  style={StyleSheet.absoluteFill}
                  liteMode
                  customMapStyle={MAP_STYLE}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  pitchEnabled={false}
                  rotateEnabled={false}
                  toolbarEnabled={false}
                  initialRegion={{
                    latitude: s.venue.lat,
                    longitude: s.venue.lng,
                    latitudeDelta: 0.03,
                    longitudeDelta: 0.03,
                  }}>
                  <Marker
                    coordinate={{ latitude: s.venue.lat, longitude: s.venue.lng }}
                    anchor={{ x: 0.5, y: 1 }}>
                    <MapMarker artForm={s.art_form_icon} />
                  </Marker>
                </MapView>
              </View>
              <View style={styles.mapFoot}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {s.venue.name}
                  </Text>
                  <Text variant="caption" color="muted" numberOfLines={2}>
                    {s.venue.address}
                  </Text>
                </View>
                <Button
                  label={t('detail.directions')}
                  variant="secondary"
                  size="sm"
                  icon="directions"
                  showIcon
                  onPress={() => openDirections(s.venue.lat, s.venue.lng)}
                />
              </View>
            </View>
          </View>

          {s.accessibility_notes && (
            <View style={styles.note}>
              <Icon name="human-cane" size={22} color="brassDark" />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="title">{t('detail.accessibility')}</Text>
                <Text variant="body" color="body">
                  {s.accessibility_notes}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.splitCard}>
            <OpenSplitBar
              segments={[
                { label: t('price.artists'), amount: artistShare },
                { label: t('price.villageFund'), amount: villageShare },
                {
                  label: t('price.platform'),
                  amount: s.effective_price - artistShare - villageShare,
                },
              ]}
            />
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm + 2 }]}>
        <View style={{ flex: 1 }}>
          <View style={styles.inline}>
            <Text variant="h1">{formatINR(s.effective_price)}</Text>
            {s.deal_active && (
              <Text variant="caption" color="muted" style={{ textDecorationLine: 'line-through' }}>
                {formatINR(s.price)}
              </Text>
            )}
          </View>
          <Text variant="caption" color="muted">
            {t('show.perPerson')}
          </Text>
        </View>
        <Button
          label={soldOut ? t('detail.soldOut') : t('detail.book')}
          size="lg"
          disabled={soldOut}
          style={{ minWidth: 168 }}
          onPress={() => router.push(`/book/${s.id}`)}
        />
      </View>
      <ReportSheet showId={s.id} visible={reportOpen} onClose={() => setReportOpen(false)} />
    </View>
  );
}

function Pill({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.pill}>
      <Icon name={icon} size={14} color="body" />
      <Text variant="label" color="body">
        {label}
      </Text>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  action,
  children,
}: {
  icon: IconName;
  label: string;
  action?: { label: string; onPress: () => void };
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Icon name={icon} size={20} color="ink" />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {children ? (
          <Text variant="caption" color="muted" numberOfLines={2}>
            {children}
          </Text>
        ) : null}
      </View>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={10} accessibilityRole="button">
          <Text variant="label" weight="bold" color="vermilion">
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  hero: { width: '100%', aspectRatio: 1, maxHeight: 420, backgroundColor: colors.ink },
  heroBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sheet: {
    marginTop: -radius.xl,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  troupe: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  troupeAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rule: { height: 1, backgroundColor: colors.hairline },
  infoRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  infoIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meter: { height: 6, borderRadius: 3, backgroundColor: colors.sand, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 3 },
  section: { gap: spacing.sm + 4 },
  storyRow: { flexDirection: 'row', gap: spacing.md },
  storyRail: { alignItems: 'center', width: 28 },
  storyNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyLine: { flex: 1, width: 2, backgroundColor: colors.hairline, marginVertical: 4 },
  storyLangs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm + 4,
    borderRadius: radius.md,
    backgroundColor: colors.vermilionTint,
  },
  mapCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  mapBox: { height: 150, backgroundColor: colors.sand },
  mapFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  review: { gap: 2, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.paper },
  note: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.turmericTint,
  },
  splitCard: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 4,
    backgroundColor: colors.card,
    ...shadow.bar,
  },
});
