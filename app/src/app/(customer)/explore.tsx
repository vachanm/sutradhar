import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import {
  BottomSheet,
  Button,
  EmptyState,
  EventCard,
  GuideCard,
  Icon,
  IconButton,
  SectionHeader,
  Segmented,
  SkeletonEventCard,
  Text,
} from '@/components/ui';
import {
  DEFAULT_FILTERS,
  activeFilterCount,
  toQuery,
  type ExploreFilters,
} from '@/features/customer/filters';
import { FiltersSheet } from '@/features/customer/FiltersSheet';
import { LocationSheet } from '@/features/customer/LocationSheet';
import { ShowsMap } from '@/features/customer/ShowsMap';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { LANGUAGES } from '@/lib/languages';
import { useLocationStore, useSearchPoint } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { INTERESTS, useOnboarding } from '@/lib/onboarding';
import { useGuides, useShows } from '@/lib/queries';
import { colors, radius, shadow, spacing } from '@/lib/theme';
import type { Show } from '@/lib/types';

const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.native ?? code;

export default function Explore() {
  const { t } = useTranslation();
  const at = useSearchPoint();
  const gps = useLocationStore((s) => s.source === 'gps');
  const interests = useOnboarding((s) => s.interests);
  const [mode, setMode] = useState<'list' | 'map'>('list');
  const [filters, setFilters] = useState<ExploreFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [preview, setPreview] = useState<Show[] | null>(null);
  const filtered = activeFilterCount(filters) > 0;

  // Art forms the user said they enjoy float to the top.
  const liked = useMemo(
    () =>
      new Set<string>(
        INTERESTS.filter((i) => interests.includes(i.key)).flatMap((i) => i.artForms),
      ),
    [interests],
  );
  const byInterest = (list: Show[] = []) =>
    [...list].sort((a, b) => Number(!liked.has(a.art_form)) - Number(!liked.has(b.art_form)));

  const tonight = useShows({ when: 'tonight', radius_km: 150 }, at);
  const weekend = useShows({ when: 'weekend' }, at);
  const deals = useShows({ deals: true }, at);
  const guides = useGuides({ lat: at.lat, lng: at.lng, radius_km: 60 });
  const results = useShows({ ...toQuery(filters), limit: 100 }, at);

  const refreshing = tonight.isRefetching || weekend.isRefetching || results.isRefetching;
  const refresh = () => {
    tonight.refetch();
    weekend.refetch();
    deals.refetch();
    guides.refetch();
    results.refetch();
  };

  const card = (s: Show, variant: 'large' | 'compact' = 'large') => (
    <EventCard
      variant={variant}
      title={s.title}
      troupe={s.artist.troupe_name}
      artForm={s.art_form}
      artFormIcon={s.art_form_icon}
      artFormLabel={s.art_form_name}
      image={mediaSource(s.media[0])}
      when={formatShowTime(s.starts_at, t)}
      venue={s.venue.area ? `${s.venue.name}, ${s.venue.area}` : s.venue.name}
      distanceKm={s.distance_km ?? undefined}
      price={s.price}
      dealPrice={s.deal_price ?? undefined}
      seatsLeft={s.seats_left}
      seatsTotal={s.seats_total}
      verified={s.artist.verified}
      onPress={() => router.push(`/show/${s.id}`)}
    />
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => setLocationOpen(true)}
          accessibilityRole="button"
          style={styles.locChip}
          hitSlop={6}>
          <Icon name={gps ? 'crosshairs-gps' : 'map-marker'} size={20} color="vermilion" />
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {at.label ? t('explore.near', { place: at.label }) : t('explore.nearMe')}
          </Text>
          <Icon name="chevron-down" size={20} color="muted" />
        </Pressable>
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            setPreview(null);
          }}
          options={[
            { value: 'list', label: t('explore.list'), icon: 'view-agenda-outline' },
            { value: 'map', label: t('explore.map'), icon: 'map-outline' },
          ]}
        />
      </View>
      <View style={styles.searchRow}>
        <Pressable
          onPress={() => router.push('/search')}
          accessibilityRole="search"
          style={styles.search}>
          <Icon name="magnify" size={22} color="muted" />
          <Text variant="body" color="muted" numberOfLines={1} style={{ flex: 1 }}>
            {t('explore.searchPlaceholder')}
          </Text>
        </Pressable>
        <View>
          <IconButton
            icon="tune-variant"
            variant={filtered ? 'ink' : 'soft'}
            accessibilityLabel={t('filters.title')}
            onPress={() => setFiltersOpen(true)}
          />
          {filtered && (
            <View style={styles.badge}>
              <Text variant="eyebrow" color="ink" style={{ fontSize: 11, lineHeight: 13 }}>
                {activeFilterCount(filters)}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );

  const sections = (
    <ScrollView
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.vermilion]} />
      }>
      <SectionHeader eyebrow={t('show.tonight')} title={t('explore.tonightNear')} />
      {tonight.isLoading ? (
        <SkeletonEventCard />
      ) : tonight.isError ? (
        <EmptyState
          title={friendlyError(tonight.error, t)}
          body=" "
          action={{ label: t('common.retry'), icon: 'refresh', onPress: refresh }}
        />
      ) : (tonight.data ?? []).length === 0 ? (
        <Text variant="body" color="body">
          {t('explore.noTonight')}
        </Text>
      ) : (
        byInterest(tonight.data).map((s, i) => (
          <FadeInRise key={s.id} index={i}>
            {card(s)}
          </FadeInRise>
        ))
      )}

      {(weekend.data ?? []).length > 0 && (
        <>
          <SectionHeader eyebrow={t('filters.weekend')} title={t('explore.weekend')} />
          <FlatList
            horizontal
            data={byInterest(weekend.data)}
            keyExtractor={(s) => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
            renderItem={({ item }) => <View style={styles.hItem}>{card(item, 'compact')}</View>}
          />
        </>
      )}

      {(deals.data ?? []).length > 0 && (
        <>
          <SectionHeader eyebrow={t('badge.deal')} title={t('explore.deals')} />
          <FlatList
            horizontal
            data={deals.data}
            keyExtractor={(s) => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
            renderItem={({ item }) => <View style={styles.hItem}>{card(item, 'compact')}</View>}
          />
        </>
      )}

      {(guides.data ?? []).length > 0 && (
        <>
          <SectionHeader eyebrow={t('guide.speaks')} title={t('explore.guides')} />
          <FlatList
            horizontal
            data={guides.data}
            keyExtractor={(g) => g.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
            renderItem={({ item: g }) => (
              <View style={styles.hItem}>
                <GuideCard
                  name={g.name}
                  area={g.areas.join(', ')}
                  languages={g.languages.map(languageName)}
                  ratePerHour={g.rate_hour}
                />
              </View>
            )}
          />
        </>
      )}
    </ScrollView>
  );

  const filteredList = (
    <FlatList
      data={results.data ?? []}
      keyExtractor={(s) => s.id}
      contentContainerStyle={styles.scroll}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListHeaderComponent={
        <View style={styles.resultsHead}>
          <Text variant="title">{t('explore.results', { count: results.data?.length ?? 0 })}</Text>
          <Button
            label={t('explore.clear')}
            variant="ghost"
            icon="close"
            onPress={() => setFilters(DEFAULT_FILTERS)}
          />
        </View>
      }
      renderItem={({ item, index }) => <FadeInRise index={index}>{card(item)}</FadeInRise>}
      ListEmptyComponent={
        results.isLoading ? <SkeletonEventCard /> : <EmptyState body={t('search.empty')} />
      }
    />
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {header}
      <View style={{ flex: 1 }}>
        {mode === 'map' ? (
          <>
            <ShowsMap
              key={`${at.lat},${at.lng}`}
              shows={results.data ?? []}
              center={at}
              showsUserLocation={gps}
              selectedVenueId={preview?.[0]?.venue.id}
              onSelect={setPreview}
            />
            <BottomSheet visible={!!preview} onClose={() => setPreview(null)} modal={false}>
              {preview && (
                <>
                  <Text variant="h2" numberOfLines={1}>
                    {preview[0].venue.name}
                  </Text>
                  <ScrollView
                    style={{ maxHeight: 320 }}
                    contentContainerStyle={{ gap: spacing.sm }}>
                    {preview.map((s) => (
                      <View key={s.id}>{card(s, 'compact')}</View>
                    ))}
                  </ScrollView>
                  {preview.length === 1 && (
                    <Button
                      label={t('explore.view')}
                      icon="arrow-right"
                      size="lg"
                      fullWidth
                      onPress={() => router.push(`/show/${preview[0].id}`)}
                    />
                  )}
                </>
              )}
            </BottomSheet>
          </>
        ) : filtered ? (
          filteredList
        ) : (
          sections
        )}
      </View>
      <FiltersSheet
        visible={filtersOpen}
        value={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(f) => {
          setFilters(f);
          setFiltersOpen(false);
        }}
      />
      <LocationSheet visible={locationOpen} onClose={() => setLocationOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    zIndex: 2,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  locChip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    ...shadow.card,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.turmeric,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  hList: { gap: spacing.md, paddingRight: spacing.md },
  hItem: { width: 310 },
  resultsHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
});
