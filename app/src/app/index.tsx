import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KolamPattern, Lamp } from '@/components/motifs';
import { FadeInRise } from '@/components/motion';
import {
  Badge,
  Button,
  EmptyState,
  EventCard,
  IconButton,
  SectionHeader,
  SkeletonEventCard,
  Text,
} from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { mediaSource } from '@/lib/media';
import { colors, radius, spacing } from '@/lib/theme';
import type { Show } from '@/lib/types';

/** Phase 2 home: signed-in list of seeded shows. The real Home (map, sections) is Phase 3. */
export default function Home() {
  const { t } = useTranslation();
  const lang = currentLanguage();
  const { hydrated, token, profile, signOut } = useAuth();

  const shows = useQuery({
    queryKey: ['shows', 'upcoming', lang],
    queryFn: () => apiGet<Show[]>(`/shows?when=upcoming&lang=${lang}`),
    enabled: !!token,
  });

  if (!hydrated) return null;
  if (!token) return <Redirect href="/sign-in" />;

  const header = (
    <View style={{ gap: spacing.lg, marginBottom: spacing.md }}>
      <View style={styles.hero}>
        <KolamPattern color={colors.turmeric} opacity={0.12} size={30} />
        <View style={styles.heroRow}>
          <Lamp size={56} />
          <View style={{ flex: 1 }}>
            <Pressable
              onLongPress={() => {
                haptic.confirm();
                router.push('/dev/gallery');
              }}
              delayLongPress={600}
              accessibilityHint="Long-press for developer tools">
              <Text variant="h1" color="paper">
                Sutradhar
              </Text>
            </Pressable>
            <Text variant="caption" color="onDark" numberOfLines={1}>
              {profile?.name ?? profile?.phone}
            </Text>
          </View>
          <IconButton
            icon="logout"
            variant="onDark"
            accessibilityLabel={t('auth.signOut')}
            onPress={signOut}
          />
        </View>
      </View>
      <SectionHeader eyebrow={t('show.tonight')} title={t('shows.upcoming')} />
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={shows.data ?? []}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        initialNumToRender={4}
        windowSize={7}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={shows.isRefetching}
            onRefresh={() => {
              shows.refetch();
            }}
            colors={[colors.vermilion]}
            tintColor={colors.vermilion}
          />
        }
        renderItem={({ item, index }) => (
          <FadeInRise index={index}>
            <EventCard
              title={item.title}
              troupe={item.artist.troupe_name}
              artForm={item.art_form}
              artFormIcon={item.art_form_icon}
              artFormLabel={item.art_form_name}
              image={mediaSource(item.media[0])}
              when={formatShowTime(item.starts_at, t)}
              venue={item.venue.area ? `${item.venue.name}, ${item.venue.area}` : item.venue.name}
              distanceKm={item.distance_km ?? undefined}
              price={item.price}
              dealPrice={item.deal_price ?? undefined}
              seatsLeft={item.seats_left}
              seatsTotal={item.seats_total}
              verified={item.artist.verified}
            />
          </FadeInRise>
        )}
        ListEmptyComponent={
          shows.isLoading ? (
            <View style={{ gap: spacing.md }}>
              <SkeletonEventCard />
              <SkeletonEventCard />
            </View>
          ) : shows.isError ? (
            <EmptyState
              title={friendlyError(shows.error, t)}
              body=" "
              action={{ label: t('common.retry'), icon: 'refresh', onPress: () => shows.refetch() }}
            />
          ) : (
            <EmptyState />
          )
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <Badge kind="testMode" />
            <Button
              label="Connection & demo reset"
              icon="tools"
              variant="ghost"
              onPress={() => router.push('/dev/status')}
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  list: { padding: spacing.md, paddingBottom: spacing.xxl },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.md,
    overflow: 'hidden',
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  footer: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl },
});
