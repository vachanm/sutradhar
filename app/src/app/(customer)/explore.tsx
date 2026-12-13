import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtFormIcon } from '@/components/motifs';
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
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { ShowsMap } from '@/features/customer/ShowsMap';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { LANGUAGES } from '@/lib/languages';
import { useLocationStore, useSearchPoint } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { INTERESTS, useOnboarding } from '@/lib/onboarding';
import { useArtForms, useGuides, useShows } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';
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
  const artForms = useArtForms();
  const { width } = useWindowDimensions();
  const featureW = Math.min(width - spacing.md * 2 - 28, 380);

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

  const card = (s: Show, variant: 'large' | 'poster' | 'compact' = 'large') => (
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
          <View style={styles.locPin}>
            <Icon name={gps ? 'crosshairs-gps' : 'map-marker'} size={18} color="vermilion" />
          </View>
          <View style={{ flexShrink: 1 }}>
            <View style={styles.inline}>
              <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                {at.label ?? t('explore.nearMe')}
              </Text>
              <Icon name="chevron-down" size={20} color="ink" />
            </View>
            <Text variant="caption" color="muted" numberOfLines={1}>
              {gps ? t('explore.nearMe') : t('explore.changePlace')}
            </Text>
          </View>
        </Pressable>
        <NotificationBell />
        <IconButton
          icon={mode === 'list' ? 'map-outline' : 'view-agenda-outline'}
          variant="soft"
          size={44}
          accessibilityLabel={mode === 'list' ? t('explore.map') : t('explore.list')}
          onPress={() => {
            setMode(mode === 'list' ? 'map' : 'list');
            setPreview(null);
          }}
        />
      </View>
      <View style={styles.searchRow}>
        <Pressable
          onPress={() => router.push('/search')}
          accessibilityRole="search"
          style={styles.search}>
          <Icon name="magnify" size={22} color="body" />
          <Text variant="body" color="muted" numberOfLines={1} style={{ flex: 1 }}>
            {t('explore.searchPlaceholder')}
          </Text>
        </Pressable>
        <View>
          <IconButton
            icon="tune-variant"
            variant={filtered ? 'ink' : 'soft'}
            size={48}
            accessibilityLabel={t('filters.title')}
            onPress={() => setFiltersOpen(true)}
            style={{ borderRadius: radius.md }}
          />
          {filtered && (
            <View style={styles.badge}>
              <Text variant="eyebrow" color="white" style={{ fontSize: 11, lineHeight: 13 }}>
                {activeFilterCount(filters)}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );

  const categories = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.cats}>
      {[
        { slug: '', name: t('explore.all'), icon: 'all' },
        ...(artForms.data ?? []).filter((f) => f.upcoming_shows > 0),
      ].map((f) => {
        const on = (filters.artForm ?? '') === f.slug;
        return (
          <Pressable
            key={f.slug || 'all'}
            onPress={() => setFilters((x) => ({ ...x, artForm: f.slug || undefined }))}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={styles.cat}>
            <View style={[styles.catDisc, on && styles.catDiscOn]}>
              {f.slug ? (
                <ArtFormIcon
                  slug={f.icon || f.slug}
                  size={28}
                  color={on ? colors.white : colors.ink}
                />
              ) : (
                <Icon name="view-grid-outline" size={26} color={on ? 'white' : 'ink'} />
              )}
            </View>
            <Text
              variant="caption"
              weight={on ? 'bold' : 'medium'}
              color={on ? 'ink' : 'body'}
              numberOfLines={2}
              align="center"
              style={{ fontSize: 12, lineHeight: 15 }}>
              {f.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const sections = (
    <ScrollView
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.vermilion]} />
      }>
      {categories}

      <View style={styles.pad}>
        <SectionHeader title={t('explore.tonightNear')} subtitle={t('explore.tonightSub')} />
      </View>
      {tonight.isLoading ? (
        <View style={styles.pad}>
          <SkeletonEventCard />
        </View>
      ) : tonight.isError ? (
        <EmptyState
          title={friendlyError(tonight.error, t)}
          body=" "
          action={{ label: t('common.retry'), icon: 'refresh', onPress: refresh }}
        />
      ) : (tonight.data ?? []).length === 0 ? (
        <View style={[styles.pad, styles.note]}>
          <Icon name="weather-night" size={22} color="muted" />
          <Text variant="body" color="body" style={{ flex: 1 }}>
            {t('explore.noTonight')}
          </Text>
        </View>
      ) : (
        <FlatList
          horizontal
          data={byInterest(tonight.data)}
          keyExtractor={(s) => s.id}
          showsHorizontalScrollIndicator={false}
          snapToInterval={featureW + spacing.md}
          decelerationRate="fast"
          contentContainerStyle={styles.hList}
          renderItem={({ item, index }) => (
            <FadeInRise index={index} style={{ width: featureW }}>
              {card(item)}
            </FadeInRise>
          )}
        />
      )}

      {(weekend.data ?? []).length > 0 && (
        <>
          <View style={styles.pad}>
            <SectionHeader
              title={t('explore.weekend')}
              action={{
                label: t('common.seeAll'),
                onPress: () => setFilters({ ...DEFAULT_FILTERS, when: 'weekend' }),
              }}
            />
          </View>
          <FlatList
            horizontal
            data={byInterest(weekend.data)}
            keyExtractor={(s) => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
            renderItem={({ item }) => <View style={styles.poster}>{card(item, 'poster')}</View>}
          />
        </>
      )}

      {(deals.data ?? []).length > 0 && (
        <View style={styles.dealBand}>
          <View style={styles.pad}>
            <SectionHeader title={t('explore.deals')} subtitle={t('explore.dealsSub')} />
          </View>
          <FlatList
            horizontal
            data={deals.data}
            keyExtractor={(s) => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
            renderItem={({ item }) => <View style={styles.poster}>{card(item, 'poster')}</View>}
          />
        </View>
      )}

      <View style={styles.pad}>
        <Pressable
          onPress={() => router.push('/request/new')}
          accessibilityRole="button"
          style={styles.promo}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="h2" color="white">
              {t('request.promoTitle')}
            </Text>
            <Text variant="caption" color="onDark">
              {t('request.promoBody')}
            </Text>
          </View>
          <View style={styles.promoBtn}>
            <Icon name="arrow-right" size={22} color="ink" />
          </View>
        </Pressable>
      </View>

      {(guides.data ?? []).length > 0 && (
        <>
          <View style={styles.pad}>
            <SectionHeader
              title={t('explore.guides')}
              subtitle={t('explore.guidesSub')}
              action={{ label: t('common.seeAll'), onPress: () => router.push('/guides') }}
            />
          </View>
          <FlatList
            horizontal
            data={guides.data}
            keyExtractor={(g) => g.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
            renderItem={({ item: g }) => (
              <View style={styles.guide}>
                <GuideCard
                  name={g.name}
                  area={g.areas.join(', ')}
                  languages={g.languages.map(languageName)}
                  ratePerHour={g.rate_hour}
                  onPress={() => router.push(`/guide/${g.id}`)}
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
      contentContainerStyle={styles.listPad}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm + 4 }} />}
      ListHeaderComponent={
        <View style={styles.resultsHead}>
          <Text variant="title">{t('explore.results', { count: results.data?.length ?? 0 })}</Text>
          <Button
            label={t('explore.clear')}
            variant="secondary"
            size="sm"
            iconRight="close"
            onPress={() => setFilters(DEFAULT_FILTERS)}
          />
        </View>
      }
      renderItem={({ item, index }) => (
        <FadeInRise index={index}>{card(item, 'compact')}</FadeInRise>
      )}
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
  safe: { flex: 1, backgroundColor: colors.card },
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm + 4,
    gap: spacing.sm + 4,
    backgroundColor: colors.card,
    zIndex: 2,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  locChip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  locPin: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.vermilionTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { gap: spacing.md, paddingBottom: spacing.xxl, backgroundColor: colors.paper },
  pad: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cats: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.card,
  },
  cat: { width: 76, alignItems: 'center', gap: 6 },
  catDisc: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catDiscOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  hList: { gap: spacing.md, paddingHorizontal: spacing.md },
  poster: { width: 156 },
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
  },
  promoBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.turmeric,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guide: { width: 260 },
  dealBand: {
    backgroundColor: colors.vermilionTint,
    paddingBottom: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
    marginVertical: spacing.sm,
  },
  listPad: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
    backgroundColor: colors.paper,
    flexGrow: 1,
  },
  resultsHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
});
