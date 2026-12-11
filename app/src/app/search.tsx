import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  EmptyState,
  EventCard,
  Icon,
  IconButton,
  SkeletonEventCard,
  useToast,
} from '@/components/ui';
import { formatShowTime } from '@/lib/datetime';
import { useSearchPoint } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { useShows } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';

export default function Search() {
  const { t } = useTranslation();
  const toast = useToast();
  const at = useSearchPoint();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const results = useShows({ q: q.length >= 2 ? q : undefined, when: 'upcoming', limit: 50 }, at);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          variant="plain"
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
        <View style={styles.box}>
          <Icon name="magnify" size={22} color="muted" />
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            placeholder={t('explore.searchPlaceholder')}
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={styles.input}
            accessibilityLabel={t('search.title')}
          />
        </View>
        <IconButton
          icon="microphone"
          variant="primary"
          accessibilityLabel={t('agent.talk')}
          onPress={() => toast.show({ message: t('search.voiceSoon'), icon: 'microphone' })}
        />
      </View>
      <FlatList
        data={results.data ?? []}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        renderItem={({ item: s }) => (
          <EventCard
            variant="compact"
            title={s.title}
            troupe={s.artist.troupe_name}
            artForm={s.art_form}
            artFormIcon={s.art_form_icon}
            artFormLabel={s.art_form_name}
            image={mediaSource(s.media[0])}
            when={formatShowTime(s.starts_at, t)}
            venue={s.venue.name}
            price={s.price}
            dealPrice={s.deal_price ?? undefined}
            seatsLeft={s.seats_left}
            seatsTotal={s.seats_total}
            onPress={() => router.push(`/show/${s.id}`)}
          />
        )}
        ListEmptyComponent={
          results.isLoading ? (
            <SkeletonEventCard />
          ) : q.length >= 2 ? (
            <EmptyState body={t('search.empty')} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  box: {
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
  },
  input: {
    flex: 1,
    fontSize: 17,
    color: colors.ink,
    fontFamily: 'DMSans_400Regular',
    minHeight: 44,
  },
  list: { padding: spacing.md, paddingBottom: spacing.xxl },
});
