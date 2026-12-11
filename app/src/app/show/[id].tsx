import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrassShield } from '@/components/motifs';
import { FadeInRise } from '@/components/motion';
import {
  ArtFormPlaceholder,
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  MapMarker,
  OpenSplitBar,
  SectionHeader,
  Skeleton,
  Text,
  type IconName,
} from '@/components/ui';
import { MAP_STYLE } from '@/features/customer/mapStyle';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGES } from '@/lib/languages';
import { openDirections } from '@/lib/links';
import { useSearchPoint } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { useSaved, useShow, useStory } from '@/lib/queries';
import { colors, radius, shadow, spacing, type ColorToken } from '@/lib/theme';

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

  return (
    <View style={styles.safe}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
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
          <View style={[styles.heroBar, { top: insets.top + spacing.sm }]}>
            <IconButton
              icon="arrow-left"
              variant="onDark"
              accessibilityLabel="Back"
              onPress={() => router.back()}
            />
            <IconButton
              icon={saved ? 'heart' : 'heart-outline'}
              variant="onDark"
              accessibilityLabel={saved ? t('detail.saved') : t('detail.save')}
              onPress={() => {
                haptic.press();
                toggle.mutate({ id: s.id, save: !saved });
              }}
            />
          </View>
          {s.deal_active && <Badge kind="deal" style={styles.dealBadge} />}
        </View>

        <View style={styles.body}>
          <FadeInRise>
            <View style={{ gap: spacing.sm }}>
              <Text variant="eyebrow" color="vermilion">
                {s.art_form_name}
              </Text>
              <Text variant="h1">{s.title}</Text>
              <View style={styles.inline}>
                {s.artist.verified && <BrassShield size={20} />}
                <Text variant="bodyStrong" style={{ flexShrink: 1 }}>
                  {s.artist.troupe_name}
                </Text>
                {s.artist.verified && <Badge kind="verified" />}
              </View>
              {s.artist.rating != null && (
                <View style={styles.inline}>
                  <Icon name="star" size={18} color="turmeric" />
                  <Text variant="bodyStrong">{s.artist.rating.toFixed(1)}</Text>
                  <Text variant="caption" color="muted">
                    {t('detail.reviews', { count: s.artist.reviews })}
                  </Text>
                </View>
              )}
            </View>
          </FadeInRise>

          <Card>
            <InfoRow icon="calendar-clock" label={t('detail.when')}>
              {`${formatShowTime(s.starts_at, t)} · ${t('show.minutes', { count: s.duration_min })}`}
            </InfoRow>
            <InfoRow icon="map-marker-outline" label={t('detail.venue')}>
              {[s.venue.name, s.venue.address].filter(Boolean).join(', ')}
              {s.distance_km != null ? ` · ${t('show.km', { km: s.distance_km })}` : ''}
            </InfoRow>
            <InfoRow
              icon="seat-outline"
              label={t('booking.seats')}
              color={soldOut || scarce ? 'vermilion' : 'ink'}>
              {soldOut ? t('detail.soldOut') : t('detail.seatsLive', { count: s.seats_left })}
            </InfoRow>
          </Card>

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
          <Button
            label={t('detail.directions')}
            icon="directions"
            variant="secondary"
            fullWidth
            onPress={() => openDirections(s.venue.lat, s.venue.lng)}
          />

          {s.description && (
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title={t('detail.about')} border={false} />
              <Text variant="body" color="body">
                {s.description}
              </Text>
            </View>
          )}

          {story.data && story.data.sections.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <SectionHeader eyebrow={t('story.storyMode')} title={t('detail.whatYoullSee')} />
              {story.data.sections.map((sec, i) => (
                <View key={sec.id} style={styles.storyRow}>
                  <View style={styles.storyNum}>
                    <Text variant="label" color="paper">
                      {i + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="title">{sec.title}</Text>
                    <Text variant="caption" color="body" numberOfLines={2}>
                      {sec.text}
                    </Text>
                  </View>
                </View>
              ))}
              {s.story_languages.length > 0 && (
                <View style={[styles.inline, { flexWrap: 'wrap' }]}>
                  <Icon name="headphones" size={18} color="brass" />
                  <Text variant="caption" color="body">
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

          {s.accessibility_notes && (
            <Card tone="sand" raised={false}>
              <View style={styles.inline}>
                <Icon name="human-cane" size={20} color="brassDark" />
                <Text variant="title">{t('detail.accessibility')}</Text>
              </View>
              <Text variant="body" color="body" style={{ marginTop: spacing.xs }}>
                {s.accessibility_notes}
              </Text>
            </Card>
          )}

          <Card>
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
          </Card>
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <View style={styles.inline}>
            <Text variant="h1">{formatINR(s.effective_price)}</Text>
            {s.deal_active && (
              <Text variant="caption" color="muted" style={{ textDecorationLine: 'line-through' }}>
                {formatINR(s.price)}
              </Text>
            )}
          </View>
          <Text variant="caption" color="body">
            {t('show.perPerson')}
          </Text>
        </View>
        <Button
          label={soldOut ? t('detail.soldOut') : t('detail.book')}
          icon="ticket-outline"
          size="lg"
          disabled={soldOut}
          onPress={() => router.push(`/book/${s.id}`)}
        />
      </View>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  color = 'ink',
  children,
}: {
  icon: IconName;
  label: string;
  color?: ColorToken;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.infoRow}>
      <Icon name={icon} size={22} color="vermilion" />
      <View style={{ flex: 1 }}>
        <Text variant="caption" color="muted">
          {label}
        </Text>
        <Text variant="bodyStrong" color={color}>
          {children}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  hero: { width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.sand },
  heroBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dealBadge: { position: 'absolute', right: spacing.md, bottom: spacing.md },
  body: { padding: spacing.md, gap: spacing.lg },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  mapBox: {
    height: 160,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  storyRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  storyNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 4,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    ...shadow.raised,
  },
});
